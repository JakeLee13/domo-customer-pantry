/**
 * Subscribe the Chat Debugger to the trace bus.
 *
 * Returns the current `ChatTrace` (null when no chat has fired yet) and
 * re-renders on every publish. Uses `useSyncExternalStore` so updates are
 * batched with React's scheduler rather than triggering raw setState.
 */

import { useSyncExternalStore } from 'react';

import { getChatTrace, subscribeChatTrace } from './chat-trace-bus';
import type { ChatTrace } from './types';

export function useChatTrace(): ChatTrace | null {
  return useSyncExternalStore<ChatTrace | null>(
    subscribeChatTrace,
    getChatTrace,
    () => null,
  );
}
