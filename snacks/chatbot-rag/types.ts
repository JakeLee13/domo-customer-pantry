// Wire + UI types for chatbot-rag. Tool-aware shape (mirrors chatbot-tools)
// with a built-in `searchKnowledgeBase` tool that does hybrid retrieval
// against a Domo Recall index.

export type ChatRole = 'user' | 'assistant';

/** UI-facing message — one bubble in the thread. */
export interface ChatMessage {
  id: number;
  role: ChatRole;
  content: string;
  createdAt: Date;
  /** Tool calls executed BEFORE this assistant message was rendered. */
  toolCalls?: ToolCallTrace[];
}

/** A single tool invocation, surfaced as a collapsible pill in the UI. */
export interface ToolCallTrace {
  name: string;
  /** Stable id tying request + result + UI element together. */
  toolCallId: string;
  /** JSON-encoded input the model passed in. */
  input: Record<string, unknown>;
  /** Raw string returned by the tool handler — what the model sees. */
  result: string;
  /** Tool execution wall time in ms. */
  durationMs: number;
  status: 'ok' | 'error';
  /**
   * For retrieval tools, the chunks returned (numbered with `citation`).
   * Drives the expanded source rows in the pill UI without re-parsing the
   * `result` string.
   */
  sources?: Source[];
}

/** One retrieved chunk surfaced as `[N]` in the answer + a row in the pill. */
export interface Source {
  /** 1-based citation number the model is told to cite as `[N]`. */
  citation: number;
  /** Stable id from Recall. */
  id: string;
  /** Fused relevance score after hybrid ranking. */
  score: number;
  /** Cosine similarity from Recall (semantic component). */
  semanticScore?: number;
  /** Keyword overlap score (keyword component). */
  keywordScore?: number;
  /** Raw text the model saw. */
  content: string;
  /** Filterable metadata the model also saw. */
  properties?: Record<string, string>;
}

// ─── useChat options ───────────────────────────────────────────────────

export interface UseChatOptions {
  // ─── Identical to other chatbot snacks ─────────────────────────────
  systemPrompt?: string;
  model?: string;
  greeting?: string;

  // ─── RAG-specific ──────────────────────────────────────────────────
  /** Recall index to search. Required. */
  indexId: string;
  /** Default top-K returned to the model (after fusion). Default 5. */
  topK?: number;
  /** Recall metadata filter applied to every search. Exact-match per key. */
  filter?: Record<string, string>;
  /** Recall namespace, if you partition the index. */
  namespace?: string;
  /**
   * Optional keyword corpus for true hybrid (rev-radar style). When set,
   * keyword scoring runs against this in-memory array instead of the
   * over-fetched Recall result set. Use when you already have the corpus
   * loaded for other reasons (e.g. timeline events in Redux).
   */
  keywordCorpus?: () => KeywordableNode[];

  // ─── Tools (RAG-as-tool is built in; extra tools merge in) ─────────
  /** Extra tools beyond the built-in `searchKnowledgeBase`. */
  extraTools?: ToolDefinition[];
  /** Handlers for `extraTools`. */
  extraToolHandlers?: Record<string, ToolHandler>;
  /**
   * Extra context prepended to each user turn (e.g. "Active deal: OPP123").
   * The UI bubble stays verbatim; only what the model sees is prefixed.
   */
  contextPreamble?: () => string;

  // ─── Knobs you rarely need ─────────────────────────────────────────
  /**
   * Over-fetch multiplier for hybrid mode. Recall returns `topK * overFetch`,
   * we fuse semantic + keyword, then return the top `topK` to the model.
   * Default 3. Higher = better recall, more keyword-rerank work.
   */
  overFetch?: number;
  /** Skip the prefix probe. Defaults to auto-detect (`/domo/recall/v1`). */
  recallPrefix?: '/domo/recall/v1' | '/api/recall/v1';
}

/** Shape expected by the keyword-corpus callable (compatible with `Source`). */
export interface KeywordableNode {
  id: string;
  content: string;
  properties?: Record<string, string>;
}

export interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: Error | null;
  send: (text: string) => Promise<void>;
  reset: () => void;
}

// ─── Tool registry shapes (same as chatbot-tools) ──────────────────────

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type ToolHandler = (input: Record<string, unknown>) => Promise<string>;

/**
 * Sources-aware handler — for retrieval tools that want their numbered
 * chunks surfaced in the pill UI without round-tripping the result string.
 * Returns the model-facing string AND the structured sources for the UI.
 */
export type RetrievalHandler = (input: Record<string, unknown>) => Promise<{
  /** What the model sees. */
  text: string;
  /** What the UI renders in the pill. */
  sources: Source[];
}>;

// ─── Recall wire types ─────────────────────────────────────────────────

export interface RecallQueryPayload {
  input: string;
  topK: number;
  includeMetadata: true;
  filter?: Record<string, string>;
  namespace?: string;
}

export interface RecallMatch {
  score: number;
  node: {
    id: string;
    content: string;
    properties?: Record<string, string>;
  };
}

export interface RecallQueryResponse {
  matches?: RecallMatch[];
  /** Some 4xx errors arrive in the body instead of as an HTTP error. */
  error?: string;
}

// ─── Domo AI wire types (tools endpoint) ───────────────────────────────

export interface TextContent {
  type: 'TEXT';
  text: string;
}

export interface ToolUseRequestContent {
  type: 'TOOL_USE_REQUEST';
  name: string;
  toolInput: Record<string, unknown>;
  toolCallId: string;
}

export interface ToolUseResultContent {
  type: 'TOOL_USE_RESULT';
  toolCallId: string;
  content: { type: 'TEXT'; text: string }[];
}

export type DomoAIContentBlock = TextContent | ToolUseRequestContent | ToolUseResultContent;

export interface DomoAIMessage {
  role: 'USER' | 'ASSISTANT';
  content: DomoAIContentBlock[];
}

export interface DomoAIRequest {
  model: string;
  system: { type: 'TEXT'; text: string }[];
  input: DomoAIMessage[];
  tools?: ToolDefinition[];
  toolChoice?: {
    type: 'AUTO' | 'REQUIRED' | 'NONE';
    name?: string | null;
    allowParallelToolCalls?: boolean;
  };
}

export interface DomoAIResponse {
  content: DomoAIContentBlock[];
}
