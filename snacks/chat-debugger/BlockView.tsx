/**
 * One ContextBlock row — collapsible, selectable. Selection lights the row
 * amber and signals the adjacent JSON pane to scroll to + highlight the
 * block's character range.
 *
 * Uses a `<details>` for open/close; `<summary>` dispatches selection on
 * click in addition to the native toggle. Two intents on one element is a
 * mild compromise but beats adding a separate button (which gives up
 * keyboard-toggle ergonomics and adds visual noise).
 */

import { useCallback } from 'react';

import { approxTokens, fmtBytes, fmtTokens } from './byte-length';
import { cn } from './cn';
import type { ContextBlock } from './types';

interface BlockViewProps {
  block: ContextBlock;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}

export function BlockView({ block, selectedId, onSelect }: BlockViewProps) {
  const isSelected = selectedId === block.id;

  const handleClick = useCallback(() => {
    onSelect?.(block.id);
  }, [block.id, onSelect]);

  return (
    <details className="group">
      <summary
        onClick={handleClick}
        className={cn(
          'flex cursor-pointer list-none items-center gap-3 rounded-md px-2 py-1.5 text-[12px] transition-colors hover:bg-gray-bg2',
          '[&::-webkit-details-marker]:hidden',
          isSelected && 'bg-amber-50 ring-1 ring-amber-300/70 hover:bg-amber-50',
        )}
      >
        <Chevron />
        <span
          className={cn(
            'truncate font-medium',
            isSelected ? 'text-amber-900' : 'text-gray-text1',
          )}
        >
          {block.label}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-gray-text2">
          {block.truncated && (
            <span
              className="rounded bg-yellow-bg px-1 py-0.5 text-[9.5px] uppercase tracking-wide text-yellow-text"
              title={block.meta ?? 'soft cap hit'}
            >
              trim
            </span>
          )}
          <span>{fmtBytes(block.bytes)}</span>
          <span className="opacity-60">·</span>
          <span>{fmtTokens(approxTokens(block.bytes))}</span>
        </span>
      </summary>
      <div className="mb-2 ml-5 mr-1 mt-1 rounded-md border border-gray-border1 bg-gray-bg2">
        <div className="border-b border-gray-border1 px-2.5 py-1 font-mono text-[10px] text-gray-text2">
          <span className="text-gray-text1">{block.id}</span>
          {block.source && <span> · {block.source}</span>}
          {block.meta && !block.truncated && <span> · {block.meta}</span>}
        </div>
        {block.content.length > 0 ? (
          <pre className="scroll-clean max-h-[420px] overflow-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-[11px] leading-relaxed text-gray-text1">
            {block.content}
          </pre>
        ) : (
          <div className="px-3 py-2 text-[11px] italic text-gray-text2">(empty)</div>
        )}
      </div>
    </details>
  );
}

function Chevron() {
  return (
    <svg
      className="h-3 w-3 shrink-0 text-gray-text2 transition-transform group-open:rotate-90"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 3 8 6 4.5 9" />
    </svg>
  );
}
