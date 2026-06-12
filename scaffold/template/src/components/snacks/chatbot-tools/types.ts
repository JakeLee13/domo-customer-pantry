// Wire + UI types for chatbot-tools. Extends the chatbot-basic shape with
// the tool-use content blocks the `/messages/tools` endpoint emits.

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
}

export interface UseChatOptions {
  systemPrompt?: string;
  model?: string;
  greeting?: string;
  /** Tools advertised on every request. Pass [] to disable tool use. */
  tools?: ToolDefinition[];
  /** Tool name → handler. Called when the model emits a TOOL_USE_REQUEST. */
  toolHandlers?: Record<string, ToolHandler>;
  /**
   * Extra context prepended to each user turn (e.g. a scope envelope,
   * cohort preload, or the current account id). The UI bubble stays
   * verbatim; only what the model sees is prefixed.
   */
  contextPreamble?: () => string;
}

export interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: Error | null;
  send: (text: string) => Promise<void>;
  reset: () => void;
}

// ─── Tool registry shapes ──────────────────────────────────────────────

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type ToolHandler = (input: Record<string, unknown>) => Promise<string>;

// ─── Domo AI wire types ────────────────────────────────────────────────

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
