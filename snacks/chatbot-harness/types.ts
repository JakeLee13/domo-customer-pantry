/**
 * Wire + harness types for chatbot-harness.
 *
 * Aligned with chat-debugger/types.ts — the DomoAI* shapes are identical so
 * the debugger panel works without any adapter. ContextBlock is the same
 * interface the system-prompt builder and debugger both expect.
 */

// ─── Domo AI wire types ────────────────────────────────────────────────

export interface TextBlock {
  type: 'TEXT';
  text: string;
}

export interface ToolUseRequestBlock {
  type: 'TOOL_USE_REQUEST';
  name: string;
  toolInput: Record<string, unknown>;
  toolCallId: string;
}

export interface ToolUseResultBlock {
  type: 'TOOL_USE_RESULT';
  toolCallId: string;
  content: TextBlock[];
}

export type ContentBlock = TextBlock | ToolUseRequestBlock | ToolUseResultBlock;

export interface ChatMessage {
  role: 'USER' | 'ASSISTANT';
  content: ContentBlock[];
}

export interface DomoAIRequest {
  model: string;
  system: TextBlock[];
  input: ChatMessage[];
  tools?: ToolDefinition[];
  toolChoice?: { type: 'AUTO'; allowParallelToolCalls: boolean };
  maxTokens?: number;
}

export interface DomoAIResponse {
  content: ContentBlock[];
}

// ─── Tool registry types ───────────────────────────────────────────────

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export type ToolHandler = (input: Record<string, unknown>) => Promise<string>;

export interface ToolEntry {
  definition: ToolDefinition;
  handler: ToolHandler;
}

// ─── System prompt / context types ────────────────────────────────────

/**
 * A named segment of the model-facing system prompt. Used by the
 * chat-debugger panel to label and highlight each section.
 */
export interface ContextBlock {
  id: string;
  label: string;
  content: string;
  /** UTF-8 byte count — filled by assembleBlocks(). */
  bytes: number;
  /** Optional file:line reference for the debugger. */
  source?: string;
}

// ─── Planner types ─────────────────────────────────────────────────────

export interface PlanStep {
  step: number;
  description: string;
  /** Tool names expected to be called in this step. */
  tools: string[];
}

/**
 * The structured plan produced by the planner phase.
 * Advisory — the worker can deviate. Used by the judge to check completion.
 */
export interface RunPlan {
  blueprint: string;
  steps: PlanStep[];
  /** Planner's estimate; runner uses 2× as the round budget cap. */
  estimatedRounds: number;
  notes?: string;
}

// ─── Runner types ──────────────────────────────────────────────────────

export type RunEvent =
  | { type: 'round_start'; round: number }
  | { type: 'tool_call'; name: string; input: Record<string, unknown>; toolCallId: string }
  | { type: 'tool_done'; name: string; toolCallId: string; durationMs: number; isError: boolean }
  | { type: 'text'; text: string }
  | { type: 'done'; rounds: number };

export interface RunOptions {
  system: string | (() => string);
  initialUser?: string;
  messages?: ChatMessage[];
  /** Defaults to 10. Overridden by 2× plan.estimatedRounds when a plan is present. */
  maxRounds?: number;
  /** Pass true to skip the planning phase regardless of needsPlanning(). */
  skipPlanning?: boolean;
  onEvent?: (e: RunEvent) => void;
  signal?: AbortSignal;
}

export interface RunResult {
  finalText: string;
  messages: ChatMessage[];
  rounds: number;
  /** Names of every tool called across all rounds, in invocation order. */
  toolsCalled: string[];
}

// ─── Judge types ───────────────────────────────────────────────────────

export interface JudgmentResult {
  passed: boolean;
  issues: string[];
  corrections: string[];
  needsRework: boolean;
}

// ─── Trace bus types (re-exported from chat-debugger shape) ───────────

export interface ToolCallTrace {
  name: string;
  toolCallId: string;
  input: Record<string, unknown>;
  result: string;
  durationMs: number;
  status: 'ok' | 'error';
}

// ─── Hook types ────────────────────────────────────────────────────────

/** UI-facing message — one bubble in the thread. */
export interface HarnessMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: Date;
  toolCalls?: ToolCallTrace[];
}

export interface UseHarnessOptions {
  /**
   * System prompt string or factory. Factory form is called on every send,
   * enabling scope-aware prompts that vary based on current app state.
   */
  systemPrompt: string | (() => string);
  model?: string;
  greeting?: string;
  /**
   * Optional context injected into every user turn for the model only —
   * the UI bubble stays verbatim. Useful for scope envelopes, preloaded
   * report text, or the current user's identity.
   */
  contextPreamble?: () => string;
  /** Defaults to 10. */
  maxRounds?: number;
  /**
   * Complexity threshold override. Pass false to always skip planning;
   * pass true to always plan. Omit to use the default needsPlanning() heuristic.
   */
  planning?: boolean;
  /**
   * Pre-seed the message thread. When provided and non-empty, these messages
   * replace the greeting as the initial state — used to restore a persisted
   * AppDB thread on mount.
   *
   * The canonical pattern: resolve the AppDB thread first, then pass its
   * payload here. The hook initializes correctly in one render rather than
   * requiring a post-mount state patch.
   *
   *   const thread = useChatThread({ ... });
   *   const harness = useHarness({
   *     systemPrompt,
   *     initialMessages: thread.isFetched ? (thread.thread?.payload ?? []) : undefined,
   *   });
   */
  initialMessages?: HarnessMessage[];
}

export interface UseHarnessReturn {
  messages: HarnessMessage[];
  isLoading: boolean;
  error: Error | null;
  send: (text: string) => Promise<void>;
  abort: () => void;
  reset: () => void;
}
