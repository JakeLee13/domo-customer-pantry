/**
 * Chat Debugger — a dev-mode panel that mirrors the live model-facing context.
 *
 * Three-column layout (slides in from the right, ~1560px wide):
 *
 *   ┌──── 1/3 ──────────┬──── 1/3 ──────────┬──── 1/3 ──────────────┐
 *   │ blocks            │ rounds             │ full JSON              │
 *   │ - branch          │ - one card per     │ - predicted next, or   │
 *   │ - system          │   round (R0..RN)   │ - recorded round:      │
 *   │ - preamble        │ - tool runs        │     POST + RESPONSE    │
 *   │ - tools           │   inline           │                        │
 *   └───────────────────┴────────────────────┴────────────────────────┘
 *
 * The progression is *building blocks → narrative → wire reality*. Click a
 * round in column 2 to load its JSON into column 3. Column 3 defaults to
 * "predicted next" (live preview of the next round's payload); the first real
 * send auto-flips it to round 0's recorded JSON.
 *
 * Minimize: collapses to a 32px vertical strip with totals — the composer
 * underneath becomes reachable. Click the strip to restore.
 *
 * Click any block in pane 1 → highlight in pane 3 (predicted mode only).
 *
 * Wiring (3 steps):
 *   1. Build a `ChatContextSpec` from your scope state (see README).
 *   2. Wire the chat hook to the trace bus (call startSession/startRound/…).
 *   3. Render <ContextExplorer spec={spec} isOpen={...} onClose={...} />
 *      next to your app shell. Use `useContextExplorer()` for toggle state.
 */

import { useEffect, useMemo, useState } from 'react';

import { approxTokens, fmtBytes, fmtTokens } from './byte-length';
import { cn } from './cn';
import type { ChatRound, ChatTrace } from './chat-trace-bus';
import { RequestJsonView } from './RequestJsonView';
import { RoundTraceView } from './RoundTraceView';
import { SectionView } from './SectionView';
import type { ChatContextSpec } from './types';
import { useChatTrace } from './use-chat-trace';

interface ContextExplorerProps {
  spec: ChatContextSpec | null;
  isOpen: boolean;
  isMinimized?: boolean;
  onClose: () => void;
  onMinimize?: () => void;
  onRestore?: () => void;
}

export function ContextExplorer({
  spec,
  isOpen,
  isMinimized = false,
  onClose,
  onMinimize,
  onRestore,
}: ContextExplorerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const trace = useChatTrace();
  const traceSessionId = trace?.sessionId ?? null;

  // 'predicted' = live preview of next round; 'recorded' = a specific past round.
  const [viewMode, setViewMode] = useState<'predicted' | 'recorded'>('predicted');
  const [activeRoundIndex, setActiveRoundIndex] = useState<number | null>(null);
  const [followLatest, setFollowLatest] = useState<boolean>(true);

  // New session → flip to recorded mode, follow-latest on.
  useEffect(() => {
    if (traceSessionId === null) return;
    setViewMode('recorded');
    setFollowLatest(true);
    setActiveRoundIndex(0);
  }, [traceSessionId]);

  // Drop selection when the block id no longer exists in the new spec.
  const knownIds = useMemo(() => collectKnownIds(spec), [spec]);
  useEffect(() => {
    if (selectedId === null) return;
    if (!knownIds.has(selectedId)) setSelectedId(null);
  }, [knownIds, selectedId]);

  // ESC closes (when not minimized).
  useEffect(() => {
    if (!isOpen || isMinimized) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isMinimized, onClose]);

  const hasRequest = spec?.request !== undefined;
  const activeRound: ChatRound | null =
    trace && activeRoundIndex !== null ? (trace.rounds[activeRoundIndex] ?? null) : null;

  if (isOpen && isMinimized) {
    return (
      <MinimizedStrip
        spec={spec}
        trace={trace}
        onRestore={onRestore ?? (() => undefined)}
      />
    );
  }

  return (
    <aside
      aria-label="Chat debugger"
      aria-hidden={!isOpen}
      className={cn(
        'fixed inset-y-0 right-0 z-50 flex flex-col border-l border-gray-border1 bg-gray-bg1 shadow-xl transition-transform duration-200',
        hasRequest ? 'w-[min(1560px,98vw)]' : 'w-[520px] max-w-[100vw]',
        isOpen ? 'translate-x-0' : 'translate-x-full',
      )}
    >
      <Header
        spec={spec}
        onClose={onClose}
        onMinimize={onMinimize}
        canMinimize={Boolean(onMinimize)}
      />

      <div
        className={cn(
          'min-h-0 flex-1',
          hasRequest
            ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]'
            : 'flex',
        )}
      >
        {/* Column 1 — building blocks */}
        <div className="scroll-clean min-h-0 overflow-y-auto border-r border-gray-border1 px-4 py-4">
          {spec === null ? (
            <EmptySpec />
          ) : (
            <div className="flex flex-col gap-3">
              <BranchSummary spec={spec} />
              <SectionView section={spec.system} selectedId={selectedId} onSelect={setSelectedId} />
              <SectionView section={spec.preamble} selectedId={selectedId} onSelect={setSelectedId} />
              <ToolsBlock spec={spec} selectedId={selectedId} onSelect={setSelectedId} />
            </div>
          )}
        </div>

        {/* Columns 2 + 3 — only rendered when there's a request preview */}
        {hasRequest && spec?.request && (
          <>
            {/* Column 2 — rounds (narrative) */}
            <div className="flex min-h-0 flex-col border-r border-gray-border1">
              {trace ? (
                <RoundTraceView
                  trace={trace}
                  activeRoundIndex={activeRoundIndex}
                  onSelectRound={(idx) => {
                    setActiveRoundIndex(idx);
                    setViewMode('recorded');
                  }}
                  followLatest={followLatest}
                  onToggleFollow={setFollowLatest}
                />
              ) : (
                <TraceEmpty />
              )}
            </div>

            {/* Column 3 — full JSON (wire reality) */}
            <div className="flex min-h-0 flex-col">
              <ViewModeToolbar
                viewMode={viewMode}
                hasTrace={trace !== null}
                activeRoundIndex={activeRoundIndex}
                onSelectPredicted={() => {
                  setViewMode('predicted');
                  setFollowLatest(false);
                }}
                onSelectRecorded={() => {
                  if (trace) {
                    setViewMode('recorded');
                    if (activeRoundIndex === null && trace.rounds.length > 0) {
                      setActiveRoundIndex(trace.rounds.length - 1);
                    }
                  }
                }}
              />
              {viewMode === 'predicted' || !activeRound ? (
                <RequestJsonView
                  kind="predicted"
                  request={spec.request}
                  selectedId={selectedId}
                />
              ) : (
                <RequestJsonView
                  kind="recorded"
                  endpoint="POST /domo/ai/v1/messages/tools"
                  caption={`Round ${activeRound.index.toString()} request`}
                  requestText={JSON.stringify(activeRound.request, null, 2)}
                  {...(activeRound.response !== undefined && {
                    responseText: JSON.stringify(activeRound.response, null, 2),
                  })}
                  {...(activeRound.error !== undefined && { responseError: activeRound.error })}
                />
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

// ─── View mode toolbar (top of column 3) ─────────────────────────────

function ViewModeToolbar({
  viewMode,
  hasTrace,
  activeRoundIndex,
  onSelectPredicted,
  onSelectRecorded,
}: {
  viewMode: 'predicted' | 'recorded';
  hasTrace: boolean;
  activeRoundIndex: number | null;
  onSelectPredicted: () => void;
  onSelectRecorded: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-gray-border1 bg-gray-bg2 px-3 py-1.5">
      <span className="text-[10.5px] font-medium uppercase tracking-wide text-gray-text2">
        Showing:
      </span>
      <button
        type="button"
        onClick={onSelectPredicted}
        className={cn(
          'rounded-md px-2 py-0.5 text-[11px] transition-colors',
          viewMode === 'predicted'
            ? 'bg-gray-bg1 text-gray-text1 ring-1 ring-gray-border2'
            : 'text-gray-text2 hover:text-gray-text1',
        )}
      >
        Predicted next
      </button>
      <button
        type="button"
        onClick={onSelectRecorded}
        disabled={!hasTrace}
        className={cn(
          'rounded-md px-2 py-0.5 text-[11px] transition-colors',
          viewMode === 'recorded'
            ? 'bg-gray-bg1 text-gray-text1 ring-1 ring-gray-border2'
            : 'text-gray-text2 hover:text-gray-text1',
          !hasTrace && 'cursor-not-allowed opacity-50 hover:text-gray-text2',
        )}
        title={hasTrace ? '' : 'No chat send recorded yet'}
      >
        Round {activeRoundIndex !== null ? `R${activeRoundIndex.toString()}` : '—'}
      </button>
    </div>
  );
}

// ─── Header (full-size) ───────────────────────────────────────────────

function Header({
  spec,
  onClose,
  onMinimize,
  canMinimize,
}: {
  spec: ChatContextSpec | null;
  onClose: () => void;
  onMinimize: (() => void) | undefined;
  canMinimize: boolean;
}) {
  const totals = useMemo(() => specTotals(spec), [spec]);
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-gray-border1 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="text-[13px] font-semibold text-gray-text1">Chat Debugger</div>
        <div className="font-mono text-[10.5px] text-gray-text2">
          <span className="text-gray-text1">{fmtBytes(totals.bytes)}</span>{' '}
          · {fmtTokens(totals.tokens)} · ⌘⇧E to toggle · esc to close
        </div>
      </div>
      {canMinimize && (
        <button
          type="button"
          onClick={onMinimize}
          className="rounded-md border border-gray-border1 bg-gray-bg1 px-2 py-1 text-[11px] text-gray-text2 transition-colors hover:border-gray-border2 hover:text-gray-text1"
          title="Collapse to strip — chat composer becomes reachable"
        >
          Minimize
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="rounded-md border border-gray-border1 bg-gray-bg1 px-2 py-1 text-[11px] text-gray-text2 transition-colors hover:border-gray-border2 hover:text-gray-text1"
      >
        Close
      </button>
    </header>
  );
}

// ─── Minimized strip ──────────────────────────────────────────────────

function MinimizedStrip({
  spec,
  trace,
  onRestore,
}: {
  spec: ChatContextSpec | null;
  trace: ChatTrace | null;
  onRestore: () => void;
}) {
  const totals = specTotals(spec);
  const inFlight = trace?.inFlight ?? false;
  return (
    <button
      type="button"
      onClick={onRestore}
      title="Restore Chat Debugger"
      className="fixed inset-y-0 right-0 z-50 flex w-8 flex-col items-center justify-between border-l border-gray-border1 bg-gray-bg1 py-3 shadow-xl transition-colors hover:bg-gray-bg2"
    >
      <span className="rotate-180 font-mono text-[10.5px] tracking-wide text-gray-text2 [writing-mode:vertical-rl]">
        Chat Debugger
      </span>
      <span className="rotate-180 font-mono text-[10px] text-gray-text2 [writing-mode:vertical-rl]">
        {fmtBytes(totals.bytes)} · {fmtTokens(totals.tokens)}
      </span>
      {inFlight && (
        <span
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-500"
          aria-label="chat send in flight"
        />
      )}
    </button>
  );
}

// ─── Branch summary + tools ───────────────────────────────────────────

function BranchSummary({ spec }: { spec: ChatContextSpec }) {
  return (
    <div className="rounded-md border border-gray-border1 bg-gray-bg2 px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[11px] font-medium uppercase tracking-wide text-gray-text2">
          Branch
        </span>
        <span className="font-mono text-[10.5px] text-gray-text2">{spec.branch.id}</span>
      </div>
      <div className="mt-0.5 text-[13px] font-semibold text-gray-text1">{spec.branch.label}</div>
      <div className="mt-1.5 text-[11.5px] leading-snug text-gray-text2">{spec.scopeLabel}</div>
    </div>
  );
}

function ToolsBlock({
  spec,
  selectedId,
  onSelect,
}: {
  spec: ChatContextSpec;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (spec.tools.length === 0) return null;
  const estimate = spec.tools.reduce(
    (s, t) => s + t.name.length + t.description.length + 40,
    0,
  );
  return (
    <details open className="rounded-md border border-gray-border1 bg-gray-bg1">
      <summary className="flex cursor-pointer list-none items-center gap-2 border-b border-gray-border1 px-3 py-2 text-[12px] [&::-webkit-details-marker]:hidden">
        <span className="font-semibold text-gray-text1">Tools</span>
        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-gray-text2">
          <span className="text-gray-text1">≈ {fmtBytes(estimate)}</span>
          <span className="opacity-60">·</span>
          <span>
            {spec.tools.length.toString()} {spec.tools.length === 1 ? 'tool' : 'tools'}
          </span>
        </span>
      </summary>
      <div className="flex flex-col gap-1 px-3 py-2">
        {spec.tools.map((t) => {
          const pathId = `tool.${t.name}`;
          const isSelected = selectedId === pathId;
          return (
            <details key={t.name} className="group">
              <summary
                onClick={() => onSelect(pathId)}
                className={cn(
                  'flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-1.5 text-[12px] transition-colors hover:bg-gray-bg2 [&::-webkit-details-marker]:hidden',
                  isSelected && 'bg-amber-50 ring-1 ring-amber-300/70 hover:bg-amber-50',
                )}
              >
                <ToolDot />
                <span
                  className={cn(
                    'font-mono text-[11.5px] font-medium',
                    isSelected ? 'text-amber-900' : 'text-gray-text1',
                  )}
                >
                  {t.name}
                </span>
                {t.parametersHint && (
                  <span className="font-mono text-[10.5px] text-gray-text2">
                    {t.parametersHint}
                  </span>
                )}
              </summary>
              <div className="mb-2 ml-5 mt-1 rounded-md border border-gray-border1 bg-gray-bg2 px-3 py-2 text-[11px] leading-relaxed text-gray-text1">
                {t.description}
              </div>
            </details>
          );
        })}
      </div>
    </details>
  );
}

function ToolDot() {
  return <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gray-border3" aria-hidden="true" />;
}

// ─── Empty states ─────────────────────────────────────────────────────

function EmptySpec() {
  return (
    <div className="flex h-full items-center justify-center px-6 text-center text-[12px] text-gray-text2">
      No context spec yet — the host hasn&rsquo;t produced one. Usually means the cohort is still loading.
    </div>
  );
}

function TraceEmpty() {
  return (
    <div className="flex h-full flex-col bg-gray-bg2">
      <header className="flex shrink-0 items-center gap-3 border-b border-gray-border1 bg-gray-bg1 px-4 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-text1">
          Tool loop
        </span>
        <span className="font-mono text-[10.5px] text-gray-text2">
          no chat send recorded yet
        </span>
      </header>
      <div className="flex flex-1 items-center justify-center px-6 text-center text-[11.5px] italic text-gray-text2">
        Send a message in the chat and watch the rounds materialize here.
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────

function specTotals(spec: ChatContextSpec | null): { bytes: number; tokens: number } {
  if (!spec) return { bytes: 0, tokens: 0 };
  const bytes =
    spec.system.blocks.reduce((s, b) => s + b.bytes, 0) +
    spec.preamble.blocks.reduce((s, b) => s + b.bytes, 0) +
    spec.tools.reduce((s, t) => s + t.name.length + t.description.length + 40, 0);
  return { bytes, tokens: approxTokens(bytes) };
}

function collectKnownIds(spec: ChatContextSpec | null): Set<string> {
  const ids = new Set<string>();
  if (!spec) return ids;
  for (const b of spec.system.blocks) ids.add(b.id);
  for (const b of spec.preamble.blocks) ids.add(b.id);
  for (const t of spec.tools) ids.add(`tool.${t.name}`);
  return ids;
}
