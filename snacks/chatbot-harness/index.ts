// ─── Hook ──────────────────────────────────────────────────────────────
export { useHarness } from './use-harness';

// ─── Planner ───────────────────────────────────────────────────────────
export { needsPlanning, plan, formatPlanForWorker } from './planner';

// ─── Runner ────────────────────────────────────────────────────────────
export { run, AI_MODEL } from './runner';

// ─── Judge ─────────────────────────────────────────────────────────────
export { evaluateResponse, buildReworkPrompt } from './judge';

// ─── System prompt ─────────────────────────────────────────────────────
export {
  assembleBlocks,
  BOUNDARY,
  IDENTITY_TEMPLATE,
  RULES_TEMPLATE,
  OUTPUT_TEMPLATE,
  SAFETY_CHANNEL,
} from './system-prompt';

// ─── Tool registry ─────────────────────────────────────────────────────
export { register, getEntry, listDefinitions } from './tool-registry';

// ─── Types ─────────────────────────────────────────────────────────────
export type {
  // Hook
  UseHarnessOptions,
  UseHarnessReturn,
  HarnessMessage,
  // Runner
  RunOptions,
  RunResult,
  RunEvent,
  // Planner
  RunPlan,
  PlanStep,
  // Judge
  JudgmentResult,
  // System prompt
  ContextBlock,
  // Tools
  ToolDefinition,
  ToolHandler,
  ToolEntry,
  // Wire
  ChatMessage,
  ContentBlock,
  TextBlock,
  ToolUseRequestBlock,
  ToolUseResultBlock,
  DomoAIRequest,
  DomoAIResponse,
  ToolCallTrace,
} from './types';
