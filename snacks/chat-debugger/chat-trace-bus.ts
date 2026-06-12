/**
 * Single-writer / multi-reader trace bus for chat sessions.
 *
 * The chat hook writes (via startSession, startRound, …); the Chat Debugger
 * panel subscribes to watch each round materialize in real time. The bus
 * retains only the most recent session — "watch the latest send", not history.
 *
 * Why a module singleton instead of React context:
 * - The writer lives inside the tool loop (a free async function), not a
 *   component. Threading a dispatch through that path adds plumbing for zero
 *   benefit.
 * - The debugger is one observer; multi-instance is irrelevant.
 * - Zero coupling back to the panel — the hook imports this file, the panel
 *   imports this file, they don't import each other.
 *
 * Immutable snapshot pattern: writers mutate a private `mutable` object, then
 * publish a shallow-frozen clone as `snapshot`. `useSyncExternalStore` in the
 * panel gets the same reference until the next write — required to avoid
 * infinite re-renders on unchanged state.
 */

import type { ChatRound, ChatTrace, DomoAIRequest, DomoAIResponse, ToolCallTrace } from './types';

type Listener = (trace: ChatTrace | null) => void;

let mutable: ChatTrace | null = null;
let snapshot: ChatTrace | null = null;
let nextSessionId = 0;
const listeners = new Set<Listener>();

function publish() {
  snapshot = mutable === null ? null : cloneTrace(mutable);
  for (const fn of listeners) fn(snapshot);
}

function cloneTrace(t: ChatTrace): ChatTrace {
  return {
    ...t,
    rounds: t.rounds.map((r) => ({ ...r, toolRuns: [...r.toolRuns] })),
  };
}

// ─── Read API (used by the panel) ─────────────────────────────────────

export function getChatTrace(): ChatTrace | null {
  return snapshot;
}

export function subscribeChatTrace(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// ─── Write API (used by the chat hook) ────────────────────────────────

export function startSession(): number {
  const id = nextSessionId++;
  mutable = {
    sessionId: id,
    startedAt: Date.now(),
    rounds: [],
    inFlight: true,
  };
  publish();
  return id;
}

export function startRound(args: { index: number; request: DomoAIRequest }) {
  if (!mutable) return;
  mutable.rounds.push({
    index: args.index,
    startedAt: Date.now() - mutable.startedAt,
    request: args.request,
    toolRuns: [],
  });
  publish();
}

export function completeRound(args: { index: number; response: DomoAIResponse }) {
  if (!mutable) return;
  const round = mutable.rounds[args.index];
  if (!round) return;
  round.response = args.response;
  round.durationMs = Date.now() - mutable.startedAt - round.startedAt;
  publish();
}

export function recordToolRuns(args: { index: number; runs: ToolCallTrace[] }) {
  if (!mutable) return;
  const round = mutable.rounds[args.index];
  if (!round) return;
  round.toolRuns = args.runs;
  publish();
}

export function failRound(args: { index: number; error: string }) {
  if (!mutable) return;
  const round = mutable.rounds[args.index];
  if (!round) return;
  round.error = args.error;
  round.durationMs = Date.now() - mutable.startedAt - round.startedAt;
  publish();
}

export function endSession(args: { finalText?: string; error?: string }) {
  if (!mutable) return;
  mutable.inFlight = false;
  mutable.endedAt = Date.now();
  if (args.finalText !== undefined) mutable.finalText = args.finalText;
  if (args.error !== undefined) mutable.error = args.error;
  publish();
}

/** Re-export type so consumers only need one import path. */
export type { ChatRound, ChatTrace };
