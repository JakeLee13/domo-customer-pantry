/**
 * useHarness — React hook for the planner/worker/judge pipeline.
 *
 * Orchestrates three phases per send():
 *   1. Plan   (optional) — one AI call, no tools, produces a RunPlan | null
 *   2. Worker — bounded tool loop with Tier-1 compression + trace-bus writes
 *   3. Judge  — heuristic + plan-completion checks; injects rework prompt if needed
 *
 * The hook surface is intentionally identical to chatbot-tools' useChat():
 *   const { messages, isLoading, send, abort, reset } = useHarness(opts)
 * Consumer code that does not touch planning/judge concerns can upgrade from
 * chatbot-tools to chatbot-harness by swapping the import.
 *
 * ## Skip planning
 *
 * Planning is skipped automatically for short/simple messages via needsPlanning().
 * Force-disable it for an entire hook instance: planning: false in options.
 * Force-enable it: planning: true.
 * Skip on a single send: the per-send AbortController handles mid-flight cancellation;
 * planning skip is a hook-level setting.
 *
 * ## Scope-aware system prompt
 *
 * Pass systemPrompt as a factory function to get a fresh prompt on every send:
 *   systemPrompt: () => assembleBlocks(buildBlocks(currentScope)).system
 * The factory is called once per send, after the user message is set but before
 * planning begins. It is stored in a ref so it never triggers re-renders.
 *
 * ## AppDB / thread persistence
 *
 * Pass initialMessages to restore a persisted thread on mount. The hook seeds
 * from it directly instead of starting with the greeting — no post-mount patch
 * or leaked state setter needed:
 *
 *   const thread = useChatThread({ ... });
 *   const { messages, send } = useHarness({
 *     systemPrompt,
 *     initialMessages: thread.isFetched ? (thread.thread?.payload ?? []) : undefined,
 *   });
 *
 * For persistence, watch messages in a useEffect and call thread.save() when
 * the last message is an assistant turn and isLoading is false.
 *
 * ## Abort
 *
 * Each send() creates a fresh AbortController. Calling abort() cancels the
 * in-flight send at the nearest round boundary. The partial response (if any)
 * is NOT added to the message list — the loading state clears.
 */

import { useCallback, useRef, useState } from 'react';

import { buildReworkPrompt, evaluateResponse } from './judge';
import { formatPlanForWorker, needsPlanning, plan as runPlan } from './planner';
import { run } from './runner';
import type {
  HarnessMessage,
  RunOptions,
  ToolCallTrace,
  UseHarnessOptions,
  UseHarnessReturn,
} from './types';

const DEFAULT_GREETING = "Hi, I'm your AI assistant. Ask me anything.";

// Max corrective tool rounds the runner gets when the judge triggers rework.
const REWORK_MAX_ROUNDS = 2;

export function useHarness(options: UseHarnessOptions): UseHarnessReturn {
  const {
    systemPrompt,
    model: _model,
    greeting = DEFAULT_GREETING,
    contextPreamble,
    maxRounds = 10,
    planning,
    initialMessages,
  } = options;

  const [messages, setMessages] = useState<HarnessMessage[]>(() =>
    initialMessages && initialMessages.length > 0
      ? initialMessages
      : [{ id: 0, role: 'assistant', content: greeting, createdAt: new Date() }],
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Refs mirror mutable values so send/abort are stable callbacks that don't
  // re-create on every state change (prevents cascade re-renders into Composer).
  const systemPromptRef = useRef(systemPrompt);
  systemPromptRef.current = systemPrompt;

  const contextPreambleRef = useRef(contextPreamble);
  contextPreambleRef.current = contextPreamble;

  const maxRoundsRef = useRef(maxRounds);
  maxRoundsRef.current = maxRounds;

  const planningRef = useRef(planning);
  planningRef.current = planning;

  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;

  // Per-send AbortController. Replaced on every new send so abort() always
  // cancels the current in-flight request, not a stale one.
  const controllerRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setMessages([{ id: 0, role: 'assistant', content: greeting, createdAt: new Date() }]);
    setError(null);
  }, [greeting]);

  const abort = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoadingRef.current) return;

    // Fresh controller for this send — previous send's controller is replaced.
    const controller = new AbortController();
    controllerRef.current = controller;
    const signal = controller.signal;

    const preamble = contextPreambleRef.current?.() ?? '';
    const messageForModel = preamble ? `${preamble}\n\n${trimmed}` : trimmed;

    const userMessage: HarnessMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);
    setError(null);

    try {
      const resolvedSystem =
        typeof systemPromptRef.current === 'function'
          ? systemPromptRef.current()
          : systemPromptRef.current;

      // ── Phase 1: Plan (optional) ──────────────────────────────────

      const shouldPlan =
        planningRef.current === true ||
        (planningRef.current !== false && needsPlanning(trimmed));

      const activePlan = shouldPlan
        ? await runPlan(trimmed, resolvedSystem, signal)
        : null;

      if (signal.aborted) return;

      // Inject the plan into the system prompt as an advisory section.
      const workerSystem = activePlan
        ? `${resolvedSystem}\n\n${formatPlanForWorker(activePlan)}`
        : resolvedSystem;

      // ── Phase 2: Worker ───────────────────────────────────────────

      const runOpts: RunOptions = {
        system: workerSystem,
        initialUser: messageForModel,
        maxRounds: maxRoundsRef.current,
        signal,
        onEvent: (e) => {
          // Surface streaming text updates into the thread as the worker runs.
          if (e.type === 'text') {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'assistant' && last.id === STREAMING_ID) {
                return [...prev.slice(0, -1), { ...last, content: e.text }];
              }
              return [
                ...prev,
                { id: STREAMING_ID, role: 'assistant', content: e.text, createdAt: new Date() },
              ];
            });
          }
        },
      };

      const result = await run(runOpts, activePlan);

      if (signal.aborted) return;

      // ── Phase 3: Judge ────────────────────────────────────────────

      const hasToolErrors = result.messages.some((m) =>
        m.content.some(
          (b) =>
            b.type === 'TOOL_USE_RESULT' &&
            b.content.some((c) => c.text.startsWith('ERROR:')),
        ),
      );

      const judgment = evaluateResponse(
        result.finalText,
        result.toolsCalled,
        activePlan,
        hasToolErrors,
      );

      let finalText = result.finalText;
      let toolCalls = collectTraces(result);

      if (judgment.needsRework) {
        // Inject the rework prompt and give the worker a short corrective run.
        const reworkMessages = [
          ...result.messages,
          {
            role: 'USER' as const,
            content: [{ type: 'TEXT' as const, text: buildReworkPrompt(judgment) }],
          },
        ];

        const reworkResult = await run(
          {
            system: workerSystem,
            messages: reworkMessages,
            maxRounds: REWORK_MAX_ROUNDS,
            signal,
          },
          null, // no plan for rework — judge already did the check
        );

        if (!signal.aborted) {
          finalText = reworkResult.finalText;
          toolCalls = [...toolCalls, ...collectTraces(reworkResult)];
        }
      }

      if (signal.aborted) return;

      // Remove any streaming placeholder, then append the final message.
      setMessages((prev) => {
        const withoutStreaming = prev.filter((m) => m.id !== STREAMING_ID);
        return [
          ...withoutStreaming,
          {
            id: Date.now() + 1,
            role: 'assistant',
            content: finalText,
            createdAt: new Date(),
            ...(toolCalls.length > 0 ? { toolCalls } : {}),
          },
        ];
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const e = err instanceof Error ? err : new Error('Harness request failed');
      setError(e);
      setMessages((prev) => {
        const withoutStreaming = prev.filter((m) => m.id !== STREAMING_ID);
        return [
          ...withoutStreaming,
          {
            id: Date.now() + 1,
            role: 'assistant',
            content: `Something went wrong: ${e.message}`,
            createdAt: new Date(),
          },
        ];
      });
    } finally {
      setIsLoading(false);
    }
  }, []); // stable — all mutable deps accessed via refs

  return { messages, isLoading, error, send, abort, reset };
}

// ─── Helpers ───────────────────────────────────────────────────────────

// Sentinel id for the in-flight streaming placeholder message.
const STREAMING_ID = -1;

function collectTraces(result: { messages: import('./types').ChatMessage[] }): ToolCallTrace[] {
  const traces: ToolCallTrace[] = [];
  for (const msg of result.messages) {
    if (msg.role !== 'USER') continue;
    for (const block of msg.content) {
      if (block.type !== 'TOOL_USE_RESULT') continue;
      // Match against the preceding ASSISTANT message's TOOL_USE_REQUEST blocks
      // to get name + input. For now surface what we have from the result block.
      traces.push({
        name: block.toolCallId,
        toolCallId: block.toolCallId,
        input: {},
        result: block.content.map((c) => c.text).join('\n'),
        durationMs: 0,
        status: block.content.some((c) => c.text.startsWith('ERROR:')) ? 'error' : 'ok',
      });
    }
  }
  return traces;
}
