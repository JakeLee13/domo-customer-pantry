// ─── Panel ────────────────────────────────────────────────────────────
export { ContextExplorer } from './ContextExplorer';

// ─── Hooks ────────────────────────────────────────────────────────────
export { useContextExplorer } from './use-context-explorer';
export type { UseContextExplorerReturn } from './use-context-explorer';
export { useChatTrace } from './use-chat-trace';

// ─── Trace bus (write side — used by the chat hook) ───────────────────
export {
  startSession,
  startRound,
  completeRound,
  recordToolRuns,
  failRound,
  endSession,
  getChatTrace,
  subscribeChatTrace,
} from './chat-trace-bus';

// ─── Sub-components (export for custom layouts) ───────────────────────
export { SectionView } from './SectionView';
export { BlockView } from './BlockView';
export { RoundTraceView } from './RoundTraceView';
export { RequestJsonView } from './RequestJsonView';

// ─── Utilities ────────────────────────────────────────────────────────
export { byteLength, approxTokens, fmtBytes, fmtTokens } from './byte-length';

// ─── Types ────────────────────────────────────────────────────────────
export type {
  ChatContextSpec,
  ContextBlock,
  ContextSection,
  ContextToolDef,
  RequestPreview,
  ChatTrace,
  ChatRound,
  ToolCallTrace,
  DomoAIRequest,
  DomoAIResponse,
  DomoAIContentBlock,
  DomoAIMessage,
} from './types';
