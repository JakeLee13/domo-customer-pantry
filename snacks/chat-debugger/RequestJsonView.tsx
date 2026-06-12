/**
 * Right column of the Chat Debugger — renders the literal request body with
 * optional block-range highlighting, and (in recorded mode) the response body
 * stacked below.
 *
 * Two modes:
 *   • Predicted — host's pre-computed `RequestPreview` with block-id → char-range
 *     mapping. Highlights track block selection in pane 1. No response section.
 *   • Recorded — literal JSON from a live round, plus matching response (or
 *     "awaiting…" while the POST is in flight). No block highlighting.
 *
 * Rendering: one `<pre>` per JSON body, split into three spans (before /
 * highlighted / after) when there's a predicted selection. No syntax
 * highlighter — the JSON is monospaced pre-wrap. Each body has its own scroll.
 */

import { useEffect, useRef } from 'react';

import { approxTokens, byteLength, fmtBytes, fmtTokens } from './byte-length';
import { cn } from './cn';
import type { RequestPreview } from './types';

interface PredictedMode {
  kind: 'predicted';
  request: RequestPreview;
  selectedId: string | null;
}

interface RecordedMode {
  kind: 'recorded';
  requestText: string;
  endpoint: string;
  caption: string;
  /**
   * Pretty-printed response JSON. `undefined` = POST in flight (show placeholder).
   */
  responseText?: string;
  /** Round-level error string, if any. */
  responseError?: string;
}

type RequestJsonViewProps = PredictedMode | RecordedMode;

export function RequestJsonView(props: RequestJsonViewProps) {
  const requestScrollRef = useRef<HTMLDivElement>(null);
  const responseScrollRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLSpanElement>(null);

  const range =
    props.kind === 'predicted' && props.selectedId !== null
      ? (props.request.paths[props.selectedId] ?? null)
      : null;

  const selectedId = props.kind === 'predicted' ? props.selectedId : null;

  // Scroll the highlighted range into view.
  useEffect(() => {
    if (!range) return;
    const mark = markRef.current;
    const scroller = requestScrollRef.current;
    if (!mark || !scroller) return;
    const markRect = mark.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    scroller.scrollTo({
      top: scroller.scrollTop + (markRect.top - scrollerRect.top) - 80,
      behavior: 'smooth',
    });
  }, [range, selectedId]);

  // Reset both scrolls when switching recorded round.
  const recordedKey =
    props.kind === 'recorded' ? props.caption + props.requestText.length.toString() : null;
  useEffect(() => {
    if (recordedKey === null) return;
    if (requestScrollRef.current) requestScrollRef.current.scrollTop = 0;
    if (responseScrollRef.current) responseScrollRef.current.scrollTop = 0;
  }, [recordedKey]);

  const requestText =
    props.kind === 'predicted' ? props.request.requestText : props.requestText;
  const requestBytes =
    props.kind === 'predicted' ? props.request.bytes : byteLength(props.requestText);
  const before = range ? requestText.slice(0, range.start) : requestText;
  const inside = range ? requestText.slice(range.start, range.end) : '';
  const after = range ? requestText.slice(range.end) : '';

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-gray-bg1">
      {/* Column header */}
      <div className="flex shrink-0 items-center gap-3 border-b border-gray-border1 px-4 py-2.5">
        <div className="flex min-w-0 flex-col">
          <span className="text-[11px] font-medium uppercase tracking-wide text-gray-text2">
            {props.kind === 'predicted' ? 'Outgoing request (predicted)' : props.caption}
          </span>
          <span className="truncate font-mono text-[11px] text-gray-text1">
            {props.kind === 'predicted' ? props.request.endpoint : props.endpoint}
          </span>
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-gray-text2">
          {props.kind === 'predicted' && range && (
            <span
              className="rounded bg-amber-100 px-1 py-0.5 text-[9.5px] uppercase tracking-wide text-amber-800"
              title={props.selectedId ?? undefined}
            >
              jumped
            </span>
          )}
          {props.kind === 'recorded' && (
            <span className="rounded bg-indigo-100 px-1 py-0.5 text-[9.5px] uppercase tracking-wide text-indigo-800">
              recorded
            </span>
          )}
        </span>
      </div>

      {/* Request body */}
      <SectionLabel tone="post" label="POST · request" bytes={requestBytes} />
      <div
        ref={requestScrollRef}
        className={cn(
          'scroll-clean min-h-0 overflow-auto px-4 py-3',
          props.kind === 'predicted'
            ? 'flex-1'
            : 'min-h-[40%] flex-1 border-b border-gray-border1',
        )}
      >
        <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-gray-text1">
          <span>{before}</span>
          {range && (
            <span
              ref={markRef}
              className="rounded-sm bg-amber-100/80 px-0.5 outline outline-1 outline-amber-300"
            >
              {inside}
            </span>
          )}
          <span>{after}</span>
        </pre>
      </div>

      {/* Response body — recorded mode only */}
      {props.kind === 'recorded' && (
        <>
          <SectionLabel
            tone="response"
            label="RESPONSE"
            bytes={props.responseText !== undefined ? byteLength(props.responseText) : null}
          />
          <div
            ref={responseScrollRef}
            className="scroll-clean min-h-[30%] flex-1 overflow-auto px-4 py-3"
          >
            {props.responseError ? (
              <pre className="whitespace-pre-wrap break-words rounded-md border border-red-300 bg-red-50 px-3 py-2 font-mono text-[11px] leading-relaxed text-red-800">
                {props.responseError}
              </pre>
            ) : props.responseText !== undefined ? (
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-gray-text1">
                {props.responseText}
              </pre>
            ) : (
              <div className="rounded-md border border-dashed border-gray-border2 bg-gray-bg2 px-3 py-2 text-[11px] italic text-gray-text2">
                Awaiting response…
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Section label strip ──────────────────────────────────────────────

function SectionLabel({
  tone,
  label,
  bytes,
}: {
  tone: 'post' | 'response';
  label: string;
  bytes: number | null;
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 border-b px-4 py-1.5',
        tone === 'post'
          ? 'border-amber-200 bg-amber-50/60'
          : 'border-indigo-200 bg-indigo-50/40',
      )}
    >
      <span
        className={cn(
          'rounded px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider',
          tone === 'post' ? 'bg-amber-100 text-amber-900' : 'bg-indigo-100 text-indigo-900',
        )}
      >
        {label}
      </span>
      {bytes !== null && (
        <span className="ml-auto font-mono text-[10.5px] text-gray-text2">
          <span className="text-gray-text1">{fmtBytes(bytes)}</span>
          <span className="mx-1 opacity-60">·</span>
          <span>{fmtTokens(approxTokens(bytes))}</span>
        </span>
      )}
    </div>
  );
}
