/**
 * A logical context section (system prompt, preamble) — renders its blocks
 * inside a collapsible card with a byte + token totals header.
 */

import { useMemo } from 'react';

import { BlockView } from './BlockView';
import { approxTokens, fmtBytes, fmtTokens } from './byte-length';
import type { ContextSection } from './types';

interface SectionViewProps {
  section: ContextSection;
  defaultOpen?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}

export function SectionView({
  section,
  defaultOpen = true,
  selectedId,
  onSelect,
}: SectionViewProps) {
  const totals = useMemo(() => {
    const bytes = section.blocks.reduce((s, b) => s + b.bytes, 0);
    return { bytes, tokens: approxTokens(bytes) };
  }, [section.blocks]);

  return (
    <details open={defaultOpen} className="rounded-md border border-gray-border1 bg-gray-bg1">
      <summary className="flex cursor-pointer list-none items-center gap-2 border-b border-gray-border1 px-3 py-2 text-[12px] [&::-webkit-details-marker]:hidden">
        <span className="font-semibold text-gray-text1">{section.label}</span>
        <span className="ml-auto flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-gray-text2">
          <span className="text-gray-text1">{fmtBytes(totals.bytes)}</span>
          <span className="opacity-60">·</span>
          <span>{fmtTokens(totals.tokens)}</span>
          <span className="opacity-60">·</span>
          <span>
            {section.blocks.length.toString()}{' '}
            {section.blocks.length === 1 ? 'block' : 'blocks'}
          </span>
        </span>
      </summary>
      <div className="flex flex-col gap-0.5 px-2 py-2">
        {section.blocks.map((b) => (
          <BlockView key={b.id} block={b} selectedId={selectedId} onSelect={onSelect} />
        ))}
      </div>
    </details>
  );
}
