import { useCallback, useRef, useState } from 'react';
import Domo from 'ryuu.js';

import type {
  ChatMessage,
  DomoAIMessage,
  DomoAIRequest,
  DomoAIResponse,
  ToolCallTrace,
  ToolDefinition,
  ToolHandler,
  ToolUseRequestContent,
  UseChatOptions,
  UseChatReturn,
} from './types';

const DEFAULT_MODEL = 'domo.domo_ai.domogpt-medium-v2.1';
const DEFAULT_SYSTEM_PROMPT = 'You are a helpful assistant inside a Domo app. Be concise.';
const DEFAULT_GREETING = "Hi, I'm your friendly AI assistant. Ask me anything.";

// Conversation history window sent to the model on each turn. Five turns
// matches chatbot-basic and rev-radar/deal-chat — enough context, predictable
// payload size.
const MAX_HISTORY = 5;
// Hard cap on the tool-call loop. Five rounds covers iterative refinement
// (e.g. agent fixes a SQL error and retries) without giving a confused model
// an infinite loop budget.
const MAX_TOOL_ROUNDS = 5;

export function useChat(options: UseChatOptions = {}): UseChatReturn {
  const systemPrompt = options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;
  const model = options.model ?? DEFAULT_MODEL;
  const greeting = options.greeting ?? DEFAULT_GREETING;
  const tools = options.tools;
  const toolHandlers = options.toolHandlers;
  const contextPreamble = options.contextPreamble;

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { id: 0, role: 'assistant', content: greeting, createdAt: new Date() },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Ref mirrors so `send` stays a stable callback across renders. Without
  // these, every state change recreates `send` and cascades re-renders into
  // the composer — matters more when tools/preamble change frequently.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;
  const systemPromptRef = useRef(systemPrompt);
  systemPromptRef.current = systemPrompt;
  const modelRef = useRef(model);
  modelRef.current = model;
  const toolsRef = useRef(tools);
  toolsRef.current = tools;
  const toolHandlersRef = useRef(toolHandlers);
  toolHandlersRef.current = toolHandlers;
  const contextPreambleRef = useRef(contextPreamble);
  contextPreambleRef.current = contextPreamble;

  const reset = useCallback(() => {
    setMessages([{ id: 0, role: 'assistant', content: greeting, createdAt: new Date() }]);
    setError(null);
  }, [greeting]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoadingRef.current) return;

    // Optionally prepend scope/preload context to what the model sees while
    // keeping the user bubble verbatim.
    const preamble = contextPreambleRef.current?.() ?? '';
    const messageForModel = preamble ? `${preamble}\n\n${trimmed}` : trimmed;

    const userMessage: ChatMessage = {
      id: Date.now(),
      role: 'user',
      content: trimmed,
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);
    setError(null);

    try {
      const { text: assistantText, toolCalls } = await runToolLoop({
        model: modelRef.current,
        systemPrompt: systemPromptRef.current,
        tools: toolsRef.current,
        toolHandlers: toolHandlersRef.current,
        // History sent to the model excludes the synthetic greeting (id===0)
        // and replaces the user turn's `content` with the preamble-prefixed
        // copy so the model sees scope. The UI bubble stays verbatim.
        history: [
          ...messagesRef.current.filter((m) => m.id !== 0),
          { ...userMessage, content: messageForModel },
        ].slice(-MAX_HISTORY),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: assistantText,
          createdAt: new Date(),
          ...(toolCalls.length > 0 ? { toolCalls } : {}),
        },
      ]);
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Chat request failed');
      setError(e);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          content: `Something went wrong: ${e.message}`,
          createdAt: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { messages, isLoading, error, send, reset };
}

// ─── Tool loop ─────────────────────────────────────────────────────────

interface RunArgs {
  model: string;
  systemPrompt: string;
  tools: ToolDefinition[] | undefined;
  toolHandlers: Record<string, ToolHandler> | undefined;
  history: ChatMessage[];
}

interface RunResult {
  text: string;
  toolCalls: ToolCallTrace[];
}

/**
 * Drive the two-call (or N-call) tool loop. Returns the final assistant text
 * plus a list of every tool invoked across the rounds, in invocation order.
 */
async function runToolLoop(args: RunArgs): Promise<RunResult> {
  // Initial input: the windowed history as USER/ASSISTANT TEXT blocks.
  const initialInput: DomoAIMessage[] = args.history.map((m) => ({
    role: m.role === 'user' ? 'USER' : 'ASSISTANT',
    content: [{ type: 'TEXT', text: m.content }],
  }));

  const accumulatedTraces: ToolCallTrace[] = [];
  let input: DomoAIMessage[] = initialInput;
  let lastText = '';

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    // toolChoice shape diverges by round: first round uses bare AUTO; follow-up
    // rounds add an explicit `name: null` to match what rev-radar and toolshed
    // both send. Mirrored exactly so future shape diffs are easy to spot.
    const toolChoice =
      round === 0
        ? { type: 'AUTO' as const, allowParallelToolCalls: true }
        : { type: 'AUTO' as const, name: null, allowParallelToolCalls: true };

    const payload: DomoAIRequest = {
      model: args.model,
      system: [{ type: 'TEXT', text: args.systemPrompt }],
      input,
      // Send tools every round so the model can keep using them on follow-ups.
      ...(args.tools && args.tools.length > 0
        ? { tools: args.tools, toolChoice }
        : {}),
    };

    let response: DomoAIResponse;
    try {
      response = await Domo.post<DomoAIResponse>('/domo/ai/v1/messages/tools', payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Domo AI /messages/tools failed (round ${(round + 1).toString()}/${MAX_TOOL_ROUNDS.toString()}): ${msg}`,
      );
    }

    const textBlock = response.content.find(
      (c): c is { type: 'TEXT'; text: string } => c.type === 'TEXT',
    );
    if (textBlock?.text) lastText = textBlock.text;

    const toolUses = response.content.filter(
      (c): c is ToolUseRequestContent => c.type === 'TOOL_USE_REQUEST',
    );

    // No tools requested → we have the final answer.
    if (toolUses.length === 0) {
      return {
        text: lastText || "I didn't get a usable response. Try again.",
        toolCalls: accumulatedTraces,
      };
    }

    // Execute each tool call. Errors get returned to the model as the tool
    // result so it can self-correct (e.g. "invalid column" → model rewrites
    // the SQL).
    const handlers = args.toolHandlers ?? {};
    const results = await Promise.all(
      toolUses.map(async (tu): Promise<ToolCallTrace> => {
        const handler = handlers[tu.name];
        const t0 = performance.now();
        if (!handler) {
          return {
            name: tu.name,
            toolCallId: tu.toolCallId,
            input: tu.toolInput,
            result: `Error: unknown tool "${tu.name}".`,
            durationMs: 0,
            status: 'error',
          };
        }
        try {
          const result = await handler(tu.toolInput);
          return {
            name: tu.name,
            toolCallId: tu.toolCallId,
            input: tu.toolInput,
            result,
            durationMs: performance.now() - t0,
            // The handler can report its own errors inside the result string
            // (preferred — lets the model self-correct). We only mark this
            // trace as 'error' when the handler itself threw.
            status: 'ok',
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return {
            name: tu.name,
            toolCallId: tu.toolCallId,
            input: tu.toolInput,
            result: `Error: ${msg}`,
            durationMs: performance.now() - t0,
            status: 'error',
          };
        }
      }),
    );

    accumulatedTraces.push(...results);

    // Append the assistant's tool request + our tool results to the input
    // for the next round. The assistant's message echoes the full content
    // array (TEXT + TOOL_USE_REQUEST blocks) so the model sees its own
    // reasoning step on the follow-up.
    const assistantToolMsg: DomoAIMessage = {
      role: 'ASSISTANT',
      content: response.content,
    };
    const toolResultMsg: DomoAIMessage = {
      role: 'USER',
      content: results.map((r) => ({
        type: 'TOOL_USE_RESULT' as const,
        toolCallId: r.toolCallId,
        content: [{ type: 'TEXT' as const, text: r.result }],
      })),
    };
    input = [...input, assistantToolMsg, toolResultMsg];
  }

  // Hit the loop cap. Return whatever text we last got plus the trace.
  return {
    text:
      lastText ||
      `Reached the ${MAX_TOOL_ROUNDS.toString()}-tool-round cap without a final answer. Try rephrasing the question.`,
    toolCalls: accumulatedTraces,
  };
}
