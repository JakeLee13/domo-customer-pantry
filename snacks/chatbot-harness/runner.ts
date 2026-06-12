/**
 * Bounded tool-use loop — the worker phase of the planner/worker/judge pipeline.
 *
 * Each round:
 *   1. Optionally compress the conversation (Tier-1: clear old tool-result payloads).
 *   2. Send messages + tool definitions to the AI.
 *   3. Append the assistant turn.
 *   4. If tool calls present: execute all in parallel, append results, loop.
 *   5. If no tool calls: final answer — return.
 *   6. If maxRounds reached: force one bare summary turn (no tools), return.
 *
 * Progress events flow via onEvent callback AND the chat-trace-bus so the
 * chat-debugger panel works out of the box without any extra wiring.
 */

import Domo from 'ryuu.js';

import {
  completeRound,
  endSession,
  failRound,
  recordToolRuns,
  startRound,
  startSession,
} from '../chat-debugger/chat-trace-bus';
import { getEntry, listDefinitions } from './tool-registry';
import type {
  ChatMessage,
  ContentBlock,
  DomoAIRequest,
  DomoAIResponse,
  RunEvent,
  RunOptions,
  RunResult,
  ToolCallTrace,
  ToolUseRequestBlock,
  ToolUseResultBlock,
} from './types';

export const AI_MODEL = 'domo.domo_ai.domogpt-medium-v2.1';

// Tier-1 compaction: above ~80 K tokens, clear old tool-result payloads
// beyond the 5 most recent. The model's reasoning chain (ASSISTANT messages
// + TOOL_USE_REQUEST blocks) is never touched — only raw data from old calls.
const COMPRESSION_TOKEN_THRESHOLD = 80_000;
const KEEP_LAST_TOOL_RESULTS = 5;

const noop = (): void => undefined;

export async function run(opts: RunOptions, plan?: import('./types').RunPlan | null): Promise<RunResult> {
  const resolvedSystem = typeof opts.system === 'function' ? opts.system() : opts.system;

  // Dynamic round budget: 2× planner estimate when a plan is present,
  // otherwise the caller-supplied default (or 10).
  const maxRounds = plan?.estimatedRounds
    ? Math.min(plan.estimatedRounds * 2, 20)
    : (opts.maxRounds ?? 10);

  const emit = opts.onEvent ?? noop;
  const signal = opts.signal;
  const tools = listDefinitions();

  const messages: ChatMessage[] = opts.messages
    ? [...opts.messages]
    : [{ role: 'USER', content: [{ type: 'TEXT', text: opts.initialUser ?? '' }] }];

  if (messages.length === 0) throw new Error('run: either initialUser or messages is required');

  const toolsCalled: string[] = [];

  startSession();

  try {
    for (let round = 1; round <= maxRounds; round++) {
      if (signal?.aborted) throw abortError();

      compressConversation(messages, KEEP_LAST_TOOL_RESULTS);

      const tracePayload: DomoAIRequest = {
        model: AI_MODEL,
        system: [{ type: 'TEXT', text: resolvedSystem }],
        input: messages,
        ...(tools.length > 0
          ? { tools, toolChoice: { type: 'AUTO' as const, allowParallelToolCalls: true } }
          : {}),
      };
      startRound({ index: round - 1, request: tracePayload });
      emit({ type: 'round_start', round });

      let res: DomoAIResponse;
      try {
        res = await raceAbort(
          Domo.post<DomoAIResponse>('/domo/ai/v1/messages/tools', {
            model: AI_MODEL,
            system: [{ type: 'TEXT', text: resolvedSystem }],
            input: messages,
            ...(tools.length > 0
              ? { tools, toolChoice: { type: 'AUTO', allowParallelToolCalls: true } }
              : {}),
          }),
          signal,
        );
      } catch (err) {
        if (isAbortError(err)) {
          failRound({ index: round - 1, error: 'aborted' });
          throw err;
        }
        const msg = err instanceof Error ? err.message : String(err);
        failRound({ index: round - 1, error: msg });
        throw err;
      }

      completeRound({ index: round - 1, response: res });
      messages.push({ role: 'ASSISTANT', content: res.content });

      const toolCalls = res.content.filter(
        (b): b is ToolUseRequestBlock => b.type === 'TOOL_USE_REQUEST',
      );

      for (const block of res.content) {
        if (block.type === 'TEXT' && block.text.trim()) emit({ type: 'text', text: block.text });
      }

      if (toolCalls.length === 0) {
        const finalText = collectText(res.content);
        endSession({ finalText });
        emit({ type: 'done', rounds: round });
        return { finalText, messages, rounds: round, toolsCalled };
      }

      const results = await Promise.all(toolCalls.map((tc) => runTool(tc, emit)));

      for (const tc of toolCalls) toolsCalled.push(tc.name);

      const traces: ToolCallTrace[] = results.map((r, i) => ({
        name: toolCalls[i]?.name ?? '',
        toolCallId: r.toolCallId,
        input: toolCalls[i]?.toolInput ?? {},
        result: r.content.map((c) => c.text).join('\n'),
        durationMs: 0,
        status: r.content[0]?.text.startsWith('ERROR:') ? ('error' as const) : ('ok' as const),
      }));
      recordToolRuns({ index: round - 1, runs: traces });

      messages.push({ role: 'USER', content: results });

      // Force a summary turn when the round cap is reached.
      if (round === maxRounds) {
        if (signal?.aborted) throw abortError();

        messages.push({
          role: 'USER',
          content: [
            {
              type: 'TEXT',
              text: 'You have reached the tool-use round limit. Summarize what you have learned and give your best answer now, without any further tool calls.',
            },
          ],
        });

        const summaryPayload: DomoAIRequest = {
          model: AI_MODEL,
          system: [{ type: 'TEXT', text: resolvedSystem }],
          input: messages,
        };
        startRound({ index: round, request: summaryPayload });

        let final: DomoAIResponse;
        try {
          final = await raceAbort(
            Domo.post<DomoAIResponse>('/domo/ai/v1/messages/tools', {
              model: AI_MODEL,
              system: [{ type: 'TEXT', text: resolvedSystem }],
              input: messages,
            }),
            signal,
          );
        } catch (err) {
          if (isAbortError(err)) {
            failRound({ index: round, error: 'aborted' });
            throw err;
          }
          const msg = err instanceof Error ? err.message : String(err);
          failRound({ index: round, error: msg });
          throw err;
        }

        completeRound({ index: round, response: final });
        messages.push({ role: 'ASSISTANT', content: final.content });

        for (const block of final.content) {
          if (block.type === 'TEXT' && block.text.trim()) emit({ type: 'text', text: block.text });
        }

        const finalText = collectText(final.content);
        endSession({ finalText });
        emit({ type: 'done', rounds: round });
        return { finalText, messages, rounds: round, toolsCalled };
      }
    }
  } catch (err) {
    const msg = isAbortError(err) ? 'aborted' : (err instanceof Error ? err.message : String(err));
    endSession({ error: msg });
    throw err;
  }

  throw new Error('runner: exited loop without returning'); // unreachable
}

// ─── Tool execution ────────────────────────────────────────────────────

async function runTool(
  call: ToolUseRequestBlock,
  emit: (e: RunEvent) => void,
): Promise<ToolUseResultBlock> {
  emit({ type: 'tool_call', name: call.name, input: call.toolInput, toolCallId: call.toolCallId });
  const t0 = performance.now();
  const entry = getEntry(call.name);
  let text: string;
  let isError = false;

  try {
    if (!entry) throw new Error(`unknown tool: ${call.name}`);
    text = await entry.handler(call.toolInput);
  } catch (err) {
    isError = true;
    text = `ERROR: ${err instanceof Error ? err.message : String(err)}`;
  }

  const durationMs = Math.round(performance.now() - t0);
  emit({ type: 'tool_done', name: call.name, toolCallId: call.toolCallId, durationMs, isError });

  return {
    type: 'TOOL_USE_RESULT',
    toolCallId: call.toolCallId,
    content: [{ type: 'TEXT', text }],
  };
}

function collectText(blocks: ContentBlock[]): string {
  return blocks
    .filter((b): b is { type: 'TEXT'; text: string } => b.type === 'TEXT')
    .map((b) => b.text)
    .join('\n')
    .trim();
}

// ─── Abort plumbing ────────────────────────────────────────────────────

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function raceAbort<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (e: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

// ─── Tier-1 compaction ─────────────────────────────────────────────────
//
// Walk backward through the conversation counting TOOL_USE_RESULT blocks.
// Keep the most recent N verbatim; replace older ones with a placeholder.
// Every ASSISTANT message and every TOOL_USE_REQUEST block stays intact —
// the model still sees its prior reasoning and the parameters it passed.

function estimateTokens(messages: ChatMessage[]): number {
  let chars = 0;
  for (const msg of messages) {
    for (const block of msg.content) {
      if (block.type === 'TEXT') {
        chars += block.text.length;
      } else if (block.type === 'TOOL_USE_REQUEST') {
        chars += JSON.stringify(block.toolInput).length + 50;
      } else if (block.type === 'TOOL_USE_RESULT') {
        for (const inner of block.content) chars += inner.text.length;
      }
    }
  }
  return Math.ceil(chars / 4);
}

function compressConversation(messages: ChatMessage[], keepLastResults: number): void {
  if (estimateTokens(messages) < COMPRESSION_TOKEN_THRESHOLD) return;

  let resultCount = 0;
  let clearedCount = 0;

  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.role !== 'USER') continue;
    for (let j = msg.content.length - 1; j >= 0; j--) {
      const block = msg.content[j];
      if (block?.type !== 'TOOL_USE_RESULT') continue;
      resultCount += 1;
      if (resultCount > keepLastResults) {
        block.content = [{ type: 'TEXT', text: '[Old tool result cleared]' }];
        clearedCount += 1;
      }
    }
  }

  if (clearedCount > 0 && import.meta.env.DEV) {
    console.log(`[runner] Compaction cleared ${clearedCount}/${resultCount} tool results.`);
  }
}
