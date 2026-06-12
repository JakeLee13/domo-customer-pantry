/**
 * Public types for the chat-debugger snack.
 *
 * Split into two groups:
 *   1. Context spec — what the host tells the panel about the model-facing
 *      context (system prompt, preamble, tools, optional request preview).
 *   2. Trace / wire types — what the chat hook writes to the trace bus so the
 *      panel can replay each round.
 *
 * The host implements a `use-context-spec` adapter that converts its own state
 * into a `ChatContextSpec`. The chat hook calls the trace bus write API
 * (`startSession`, `startRound`, …) and the panel subscribes.
 *
 * Nothing in this file is Domo-specific or app-specific.
 */

// ─── Context spec ──────────────────────────────────────────────────────

/** A single named piece of the model-facing context. */
export interface ContextBlock {
  /** Stable id (e.g. "system.role") — React key + snapshot diffing. */
  id: string;
  /** Human-readable label shown in the panel. */
  label: string;
  /** The literal text the model sees. */
  content: string;
  /** UTF-8 byte count. Precomputed by the host so the panel stays cheap. */
  bytes: number;
  /** Optional `file:line` click-through reference. */
  source?: string;
  /** True if a soft byte cap trimmed this block. */
  truncated?: boolean;
  /** Optional caption beside the size (e.g. "cap 8,000 B"). */
  meta?: string;
}

/** A logical section of the context (system prompt, preamble, etc.). */
export interface ContextSection {
  /** Section id (e.g. "system"). React key. */
  id: string;
  /** Display label. */
  label: string;
  /**
   * Block-level decomposition. Always at least one block — hosts that don't
   * decompose may pass a single block containing the whole section.
   */
  blocks: ContextBlock[];
}

/** Tool surfaced on every model round. */
export interface ContextToolDef {
  name: string;
  description: string;
  /** Optional inline parameter hint, e.g. "(account_name)" or "(sql)". */
  parametersHint?: string;
}

/**
 * Optional: the literal request the host would send next, plus a map from
 * block id → highlight range in the pretty-printed JSON.
 */
export interface RequestPreview {
  /** Verb + endpoint, e.g. `POST /domo/ai/v1/messages/tools`. */
  endpoint: string;
  /** Pretty-printed JSON. Stable layout (offsets are content-addressable). */
  requestText: string;
  /** Block id → character range inside `requestText`. */
  paths: Record<string, { start: number; end: number }>;
  /** UTF-8 byte size of `requestText`. */
  bytes: number;
}

/** Everything the panel needs to render one chat turn's context. */
export interface ChatContextSpec {
  /** Active branch / category label. */
  branch: { id: string; label: string; source?: string };
  /** One-line scope description ("1 account selected: Bradley Company, LLC"). */
  scopeLabel: string;
  /** System prompt — required. */
  system: ContextSection;
  /** User-turn preamble — required. */
  preamble: ContextSection;
  /** Tools sent on every round. */
  tools: ContextToolDef[];
  /** Optional: the literal request body the host would send next. */
  request?: RequestPreview;
}

// ─── Domo AI wire types (used by trace bus + panel) ────────────────────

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
  tools?: { name: string; description: string; parameters: Record<string, unknown> }[];
  toolChoice?: {
    type: 'AUTO' | 'REQUIRED' | 'NONE';
    name?: string;
    allowParallelToolCalls?: boolean;
  };
}

export interface DomoAIResponse {
  content: DomoAIContentBlock[];
}

/** Trace of a single tool invocation. */
export interface ToolCallTrace {
  name: string;
  toolCallId: string;
  input: Record<string, unknown>;
  result: string;
  durationMs: number;
  status: 'ok' | 'error';
}

// ─── Trace bus types ───────────────────────────────────────────────────

export interface ChatRound {
  index: number;
  /** Ms since session start when the POST began. */
  startedAt: number;
  durationMs?: number;
  request: DomoAIRequest;
  response?: DomoAIResponse;
  toolRuns: ToolCallTrace[];
  error?: string;
}

export interface ChatTrace {
  sessionId: number;
  startedAt: number;
  endedAt?: number;
  rounds: ChatRound[];
  finalText?: string;
  error?: string;
  inFlight: boolean;
}
