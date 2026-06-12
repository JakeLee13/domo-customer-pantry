// chatbot-rag — useChat hook. Tool-aware shape (mirrors chatbot-tools) with
// a built-in `searchKnowledgeBase` tool that does hybrid retrieval against
// a Recall index. The model decides when to search; the handler returns
// numbered chunks that get surfaced both in the prompt (via `[N]` citations)
// and in the UI (via the tool pill's source-row expansion).

import { useCallback, useMemo, useRef, useState } from 'react';
import Domo from 'ryuu.js';

import { createSearchKnowledgeBaseTool } from './tools/search-knowledge-base';
import type {
  ChatMessage,
  DomoAIMessage,
  DomoAIRequest,
  DomoAIResponse,
  RetrievalHandler,
  Source,
  ToolCallTrace,
  ToolDefinition,
  ToolHandler,
  ToolUseRequestContent,
  UseChatOptions,
  UseChatReturn,
} from './types';

const DEFAULT_MODEL = 'domo.domo_ai.domogpt-medium-v2.1';
const DEFAULT_SYSTEM_PROMPT = [
  'You are a helpful assistant with access to a searchable knowledge base.',
  'When the user asks about specific content, history, people, or topics that',
  "may live in the corpus, call `searchKnowledgeBase` first and cite chunks as [N].",
  "Do not invent — if retrieved chunks don't answer the question, say so.",
].join(' ');
const DEFAULT_GREETING = "Hi, I can search your knowledge base. Ask me anything.";

// Conversation history window per request. Five matches the other chatbot
// snacks — enough context, predictable payload size.
const MAX_HISTORY = 5;
// Tool-loop cap. RAG normally finishes in 1–2 rounds; the cap exists to
// bound cost when a confused model keeps re-searching.
const MAX_TOOL_ROUNDS = 5;

export function useChat(options: UseChatOptions): UseChatReturn {
  const systemPrompt = options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT;
  const model = options.model ?? DEFAULT_MODEL;
  const greeting = options.greeting ?? DEFAULT_GREETING;

  // Build the built-in retrieval tool once per useChat lifecycle (or when
  // its inputs change). Memoized to avoid recreating it on every render.
  const indexId = options.indexId;
  const topK = options.topK ?? 5;
  const filter = options.filter;
  const namespace = options.namespace;
  const overFetch = options.overFetch;
  const keywordCorpus = options.keywordCorpus;
  const recallPrefix = options.recallPrefix;

  const searchTool = useMemo(
    () =>
      createSearchKnowledgeBaseTool({
        indexId,
        defaultTopK: topK,
        ...(filter ? { filter } : {}),
        ...(namespace ? { namespace } : {}),
        ...(overFetch ? { overFetch } : {}),
        ...(keywordCorpus ? { keywordCorpus } : {}),
        ...(recallPrefix ? { recallPrefix } : {}),
      }),
    [indexId, topK, filter, namespace, overFetch, keywordCorpus, recallPrefix],
  );

  const extraTools = options.extraTools;
  const extraToolHandlers = options.extraToolHandlers;
  const contextPreamble = options.contextPreamble;

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { id: 0, role: 'assistant', content: greeting, createdAt: new Date() },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Per-arg refs keep `send` a stable callback across renders.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;
  const systemPromptRef = useRef(systemPrompt);
  systemPromptRef.current = systemPrompt;
  const modelRef = useRef(model);
  modelRef.current = model;
  const searchToolRef = useRef(searchTool);
  searchToolRef.current = searchTool;
  const extraToolsRef = useRef(extraTools);
  extraToolsRef.current = extraTools;
  const extraToolHandlersRef = useRef(extraToolHandlers);
  extraToolHandlersRef.current = extraToolHandlers;
  const contextPreambleRef = useRef(contextPreamble);
  contextPreambleRef.current = contextPreamble;

  const reset = useCallback(() => {
    setMessages([{ id: 0, role: 'assistant', content: greeting, createdAt: new Date() }]);
    setError(null);
  }, [greeting]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoadingRef.current) return;

    // The preamble lets callers inject scope (e.g. "Active deal: OPP123")
    // into what the model sees without polluting the UI bubble.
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
        searchTool: searchToolRef.current,
        extraTools: extraToolsRef.current,
        extraToolHandlers: extraToolHandlersRef.current,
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

interface BuiltSearchTool {
  definition: ToolDefinition;
  handler: RetrievalHandler;
}

interface RunArgs {
  model: string;
  systemPrompt: string;
  searchTool: BuiltSearchTool;
  extraTools: ToolDefinition[] | undefined;
  extraToolHandlers: Record<string, ToolHandler> | undefined;
  history: ChatMessage[];
}

interface RunResult {
  text: string;
  toolCalls: ToolCallTrace[];
}

/**
 * Drive the tool loop. Same shape as chatbot-tools — N rounds, each round
 * posts to /messages/tools, executes any TOOL_USE_REQUEST blocks in
 * parallel, appends results, posts again. The searchKnowledgeBase tool
 * carries `sources` through to the trace so the UI pill can render them.
 */
async function runToolLoop(args: RunArgs): Promise<RunResult> {
  const tools: ToolDefinition[] = [args.searchTool.definition, ...(args.extraTools ?? [])];

  const initialInput: DomoAIMessage[] = args.history.map((m) => ({
    role: m.role === 'user' ? 'USER' : 'ASSISTANT',
    content: [{ type: 'TEXT', text: m.content }],
  }));

  const accumulatedTraces: ToolCallTrace[] = [];
  let input: DomoAIMessage[] = initialInput;
  let lastText = '';

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    // First round uses bare AUTO; follow-up rounds add `name: null` to
    // match what rev-radar and toolshed send (mirrored exactly so diffs
    // are easy to spot if the shape changes server-side).
    const toolChoice =
      round === 0
        ? { type: 'AUTO' as const, allowParallelToolCalls: true }
        : { type: 'AUTO' as const, name: null, allowParallelToolCalls: true };

    const payload: DomoAIRequest = {
      model: args.model,
      system: [{ type: 'TEXT', text: args.systemPrompt }],
      input,
      tools,
      toolChoice,
    };

    // F38 workaround: iframe `/domo/ai/v1/messages/tools` returns 500 on
    // `domo.domo.com` apps. The Product API mirror at `/api/ai/v1/messages/tools`
    // returns 200 with the same payload, so we route through `apiProxy` CE
    // (`codeengine.sendRequest` server-side with auth injected). Swap back to
    // `Domo.post('/domo/ai/v1/messages/tools', payload)` when Domo fixes the
    // iframe route. Requires the `apiProxy` CE function deployed + wired —
    // pantry scaffold ships this by default.
    let response: DomoAIResponse;
    try {
      const raw = await Domo.codeEngine<string>('apiProxy', {
        method: 'POST',
        path: 'api/ai/v1/messages/tools',
        body: JSON.stringify(payload),
        contentType: 'application/json',
      });
      // apiProxy returns the upstream response body as a JSON string.
      response = (typeof raw === 'string' ? JSON.parse(raw) : raw) as DomoAIResponse;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `apiProxy → api/ai/v1/messages/tools failed (round ${(round + 1).toString()}/${MAX_TOOL_ROUNDS.toString()}): ${msg}`,
      );
    }

    const textBlock = response.content.find(
      (c): c is { type: 'TEXT'; text: string } => c.type === 'TEXT',
    );
    if (textBlock?.text) lastText = textBlock.text;

    const toolUses = response.content.filter(
      (c): c is ToolUseRequestContent => c.type === 'TOOL_USE_REQUEST',
    );
    if (toolUses.length === 0) {
      return {
        text: lastText || "I didn't get a usable response. Try again.",
        toolCalls: accumulatedTraces,
      };
    }

    const results = await Promise.all(
      toolUses.map((tu) => executeTool(tu, args)),
    );
    accumulatedTraces.push(...results);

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

  return {
    text:
      lastText ||
      `Reached the ${MAX_TOOL_ROUNDS.toString()}-tool-round cap without a final answer. Try rephrasing.`,
    toolCalls: accumulatedTraces,
  };
}

/**
 * Run one tool use request. Splits the searchKnowledgeBase path (which
 * surfaces structured sources) from the generic toolHandler path.
 */
async function executeTool(
  tu: ToolUseRequestContent,
  args: RunArgs,
): Promise<ToolCallTrace> {
  const t0 = performance.now();
  const trace = (extras: Partial<ToolCallTrace>): ToolCallTrace => ({
    name: tu.name,
    toolCallId: tu.toolCallId,
    input: tu.toolInput,
    result: '',
    durationMs: performance.now() - t0,
    status: 'ok',
    ...extras,
  });

  // Built-in retrieval tool — special-case so the UI sees structured sources.
  if (tu.name === 'searchKnowledgeBase') {
    try {
      const { text, sources } = await args.searchTool.handler(tu.toolInput);
      return trace({
        result: text,
        ...(sources.length > 0 ? { sources } : {}),
        // Handler reports its own errors via the result string (preferred —
        // model self-corrects). We only flag 'error' when it threw.
        status: 'ok',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return trace({ result: `Error: ${msg}`, status: 'error' });
    }
  }

  // Generic tool — dispatch to extraToolHandlers.
  const handler = args.extraToolHandlers?.[tu.name];
  if (!handler) {
    return trace({ result: `Error: unknown tool "${tu.name}".`, status: 'error' });
  }
  try {
    const result = await handler(tu.toolInput);
    return trace({ result, status: 'ok' });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return trace({ result: `Error: ${msg}`, status: 'error' });
  }
}

// Re-export Source type for downstream consumers (e.g. pill UI).
export type { Source };
