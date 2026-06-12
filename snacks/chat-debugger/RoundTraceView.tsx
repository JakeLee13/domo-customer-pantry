/**
 * Middle column of the Chat Debugger — live trace of the tool loop.
 *
 * Each round is a summary card: round badge, short summary, byte + duration
 * chips, and the tool runs executed before the next round. Full request /
 * response JSON for each round loads into the right column on click.
 *
 * Tool runs stay here (not in the JSON column) because they're the *narrative*
 * between rounds — handler outputs fed into the next request as
 * TOOL_USE_RESULT blocks. The split is: rounds = narrative, JSON = wire
 * reality.
 */

import { useEffect } from 'react';

import { approxTokens, byteLength, fmtBytes, fmtTokens } from './byte-length';
import { cn } from './cn';
import type { ChatRound, ChatTrace, DomoAIContentBlock, ToolCallTrace } from './types';

interface RoundTraceViewProps {
  trace: ChatTrace;
  activeRoundIndex: number | null;
  onSelectRound: (index: number) => void;
  followLatest: boolean;
  onToggleFollow: (next: boolean) => void;
}

export function RoundTraceView({
  trace,
  activeRoundIndex,
  onSelectRound,
  followLatest,
  onToggleFollow,
}: RoundTraceViewProps) {
  // Follow-latest: when on, the active round tracks the highest index as new
  // rounds arrive.
  useEffect(() => {
    if (!followLatest || trace.rounds.length === 0) return;
    const latest = trace.rounds.length - 1;
    if (activeRoundIndex !== latest) onSelectRound(latest);
  }, [followLatest, trace.rounds.length, activeRoundIndex, onSelectRound]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-gray-bg2">
      <header className="flex shrink-0 items-center gap-3 border-b border-gray-border1 bg-gray-bg1 px-4 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-text1">
          Tool loop
        </span>
        <TraceStateBadge trace={trace} />
        <span className="font-mono text-[10.5px] text-gray-text2">
          session #{trace.sessionId.toString()} · {trace.rounds.length.toString()}{' '}
          {trace.rounds.length === 1 ? 'round' : 'rounds'}
        </span>
        <button
          type="button"
          onClick={() => onToggleFollow(!followLatest)}
          className={cn(
            'ml-auto rounded-md border px-2 py-0.5 text-[10.5px] transition-colors',
            followLatest
              ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
              : 'border-gray-border1 bg-gray-bg1 text-gray-text2 hover:border-gray-border2 hover:text-gray-text1',
          )}
          title={
            followLatest
              ? 'Auto-following latest round — click to pin'
              : 'Pinned — click to resume follow-latest'
          }
        >
          {followLatest ? 'Following latest' : 'Follow latest'}
        </button>
      </header>

      <div className="scroll-clean min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {trace.rounds.length === 0 ? (
          <RoundsEmpty />
        ) : (
          <div className="flex flex-col gap-2">
            {trace.rounds.map((round) => (
              <RoundCard
                key={round.index}
                round={round}
                isActive={activeRoundIndex === round.index}
                onSelect={() => {
                  onSelectRound(round.index);
                  onToggleFollow(false);
                }}
              />
            ))}
          </div>
        )}
        {trace.error && (
          <div className="mt-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 font-mono text-[11px] text-red-800">
            session error: {trace.error}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── State chip ────────────────────────────────────────────────────────

function TraceStateBadge({ trace }: { trace: ChatTrace }) {
  if (trace.inFlight) {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-indigo-700">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" />
        live
      </span>
    );
  }
  if (trace.error) {
    return (
      <span className="rounded bg-red-50 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-red-700">
        failed
      </span>
    );
  }
  return (
    <span className="rounded bg-gray-bg2 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-gray-text2">
      done
    </span>
  );
}

// ─── Round card ────────────────────────────────────────────────────────

function RoundCard({
  round,
  isActive,
  onSelect,
}: {
  round: ChatRound;
  isActive: boolean;
  onSelect: () => void;
}) {
  const requestBytes = byteLength(JSON.stringify(round.request));
  const responseBytes = round.response ? byteLength(JSON.stringify(round.response)) : 0;
  const responseSummary = round.response ? summarizeResponse(round.response.content) : null;

  return (
    <div
      className={cn(
        'rounded-md border bg-gray-bg1 transition-colors',
        isActive ? 'border-amber-400 ring-1 ring-amber-300/60' : 'border-gray-border1',
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex w-full items-center gap-3 border-b border-gray-border1 px-3 py-2 text-left"
      >
        <span
          className={cn(
            'inline-flex h-5 min-w-[2.25rem] items-center justify-center rounded px-1.5 font-mono text-[10.5px] font-semibold',
            isActive ? 'bg-amber-100 text-amber-900' : 'bg-gray-bg2 text-gray-text1',
          )}
        >
          R{round.index.toString()}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[12px] font-medium text-gray-text1">
            {roundHeader(round, responseSummary)}
          </span>
          <span className="font-mono text-[10.5px] text-gray-text2">
            POST {fmtBytes(requestBytes)} · {fmtTokens(approxTokens(requestBytes))}
            {round.response && (
              <>
                {' '}· RESP {fmtBytes(responseBytes)} · {fmtTokens(approxTokens(responseBytes))}
              </>
            )}
            {round.durationMs !== undefined && <> · {round.durationMs.toString()} ms</>}
          </span>
        </div>
        {round.error && (
          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-red-700">
            error
          </span>
        )}
        {!round.response && !round.error && (
          <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-indigo-700">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500" />
            waiting
          </span>
        )}
      </button>

      {round.toolRuns.length > 0 && (
        <div className="px-3 py-2.5">
          <ToolRuns runs={round.toolRuns} />
        </div>
      )}
      {round.error && (
        <div className="px-3 pb-3">
          <div className="rounded-md border border-red-300 bg-red-50 px-2.5 py-2 font-mono text-[11px] text-red-800">
            {round.error}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Tool runs (the narrative between rounds) ─────────────────────────

function ToolRuns({ runs }: { runs: ToolCallTrace[] }) {
  return (
    <div className="rounded border border-indigo-200 bg-white/70 px-2 py-1.5">
      <div className="font-mono text-[9.5px] uppercase tracking-wide text-indigo-700">
        tool runs × {runs.length.toString()} · fed into next round
      </div>
      <ul className="mt-1 space-y-1.5">
        {runs.map((r) => (
          <li key={r.toolCallId} className="rounded bg-gray-bg2 px-2 py-1 font-mono text-[11px]">
            <div className="flex items-baseline gap-2">
              <span className="font-semibold text-gray-text1">{r.name}</span>
              <span className="text-[10px] text-gray-text2">{r.durationMs.toFixed(0)} ms</span>
              <span
                className={cn(
                  'ml-auto rounded px-1 py-0.5 text-[9px] uppercase',
                  r.status === 'ok'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-red-100 text-red-800',
                )}
              >
                {r.status}
              </span>
            </div>
            <details className="mt-0.5">
              <summary className="cursor-pointer text-[10px] text-gray-text2 hover:text-gray-text1">
                input + result ({fmtBytes(byteLength(r.result))})
              </summary>
              <div className="mt-1 space-y-1">
                <pre className="rounded bg-gray-bg1 px-2 py-1 text-[10.5px] text-gray-text1">
                  input: {JSON.stringify(r.input)}
                </pre>
                <pre className="max-h-[160px] overflow-auto whitespace-pre-wrap break-words rounded bg-gray-bg1 px-2 py-1 text-[10.5px] text-gray-text1">
                  {r.result}
                </pre>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────

function RoundsEmpty() {
  return (
    <div className="px-2 py-6 text-center text-[11.5px] italic text-gray-text2">
      Waiting for the first round to start…
    </div>
  );
}

interface ResponseSummary {
  textBytes: number;
  toolUseCount: number;
}

function summarizeResponse(content: DomoAIContentBlock[]): ResponseSummary {
  let textBytes = 0;
  let toolUseCount = 0;
  for (const c of content) {
    if (c.type === 'TEXT') textBytes += byteLength(c.text);
    else if (c.type === 'TOOL_USE_REQUEST') toolUseCount += 1;
  }
  return { textBytes, toolUseCount };
}

function roundHeader(round: ChatRound, summary: ResponseSummary | null): string {
  if (round.error) return `Round ${round.index.toString()} · request failed`;
  if (!summary) return `Round ${round.index.toString()} · in flight`;
  const parts: string[] = [];
  if (summary.textBytes > 0) parts.push(`${fmtBytes(summary.textBytes)} text`);
  if (summary.toolUseCount > 0) parts.push(`${summary.toolUseCount.toString()} tool_use`);
  if (parts.length === 0) parts.push('empty response');
  return `Round ${round.index.toString()} · ${parts.join(' + ')}`;
}
