// Scroll container, bubbles, typing indicator, and collapsible tool pills.
//
// Extends the chatbot-basic message-list with one new piece: tool-call pills
// render inline above the assistant bubble, one per tool invocation, as a
// `<details>` element so the user can expand to see the input the model sent
// and the result the tool returned.
//
// Why `<details>` instead of shadcn `<Collapsible>`: zero extra code, no
// keyboard handlers to wire, no portal/popover machinery. Reach for
// `<Collapsible>` only if you need controlled open state across siblings.

import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useEffect, useMemo, useRef } from 'react';

import { cn } from '@/lib/utils';

import type { ChatMessage, ToolCallTrace } from './types';

interface MessageListProps {
  messages: ChatMessage[];
  isLoading: boolean;
  className?: string;
}

export function MessageList({ messages, isLoading, className }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // Only auto-scroll if the user was already near the bottom; otherwise
    // they're reading an older message and yanking them down feels hostile.
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (nearBottom) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isLoading]);

  return (
    <div
      ref={scrollRef}
      className={cn('flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4', className)}
    >
      {messages.map((m) => (
        <MessageGroup key={m.id} message={m} />
      ))}
      {isLoading && <TypingIndicator />}
    </div>
  );
}

function MessageGroup({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="max-w-[80%] self-end whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-4 py-2.5 text-sm text-white">
        {message.content}
      </div>
    );
  }
  // Assistant: tool traces first (above the bubble — they're the "I did X
  // before answering" line), then the markdown reply.
  return (
    <div className="flex max-w-[88%] flex-col items-start gap-2 self-start">
      {message.toolCalls && message.toolCalls.length > 0 && (
        <ToolTrace calls={message.toolCalls} />
      )}
      <MarkdownBubble content={message.content} />
    </div>
  );
}

function MarkdownBubble({ content }: { content: string }) {
  const html = useMemo(() => {
    const raw = marked.parse(content, { async: false, breaks: true, gfm: true });
    return DOMPurify.sanitize(raw);
  }, [content]);

  return (
    <div
      className="chatbot-md max-w-full rounded-2xl rounded-bl-sm border border-neutral-200 bg-white px-4 py-2.5 text-sm leading-relaxed text-neutral-900"
      // Sanitized via DOMPurify above.
      dangerouslySetInnerHTML={% raw %}{{ __html: html }}{% endraw %}
    />
  );
}

// ─── Tool trace pills ──────────────────────────────────────────────────

function ToolTrace({ calls }: { calls: ToolCallTrace[] }) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      {calls.map((c) => (
        <ToolPill key={c.toolCallId} call={c} />
      ))}
    </div>
  );
}

function ToolPill({ call }: { call: ToolCallTrace }) {
  const duration = `${(call.durationMs / 1000).toFixed(1)}s`;
  const inputPreview = useMemo(() => formatToolInput(call.input), [call.input]);
  const resultPreview = useMemo(() => formatResultPreview(call.result), [call.result]);

  return (
    <details
      className={cn(
        'group rounded-md border bg-white font-mono text-[11px]',
        call.status === 'error'
          ? 'border-red-200 text-red-700'
          : 'border-neutral-200 text-neutral-500',
      )}
    >
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 transition-colors hover:text-neutral-900',
          // Hide the default disclosure triangle across browsers.
          '[&::-webkit-details-marker]:hidden',
        )}
      >
        <span aria-hidden className="text-[13px] leading-none">
          🔧
        </span>
        <span className="font-medium text-neutral-900">{call.name}</span>
        <span className="opacity-70">{duration}</span>
        <span
          className={cn(
            'ml-auto rounded px-1.5 py-0.5 text-[10px]',
            call.status === 'error'
              ? 'bg-red-50 text-red-700'
              : 'bg-neutral-100 text-neutral-500',
          )}
        >
          {call.status === 'error' ? 'error' : 'done'}
        </span>
      </summary>
      <div className="border-t border-neutral-200 px-2.5 py-2">
        {inputPreview && (
          <pre className="mb-2 whitespace-pre-wrap break-words rounded bg-neutral-50 p-2 text-neutral-900">
            {inputPreview}
          </pre>
        )}
        <pre className="whitespace-pre-wrap break-words text-neutral-900">
          {resultPreview}
        </pre>
      </div>
    </details>
  );
}

/**
 * One-line input preview for the pill's expanded view. If the input has a
 * `sql` field, show it raw (most common case). Otherwise stringify the
 * whole record. Empty inputs return "" so the pre block stays hidden.
 */
function formatToolInput(input: Record<string, unknown>): string {
  if (Object.keys(input).length === 0) return '';
  if (typeof input.sql === 'string') return input.sql;
  try {
    return JSON.stringify(input, null, 2);
  } catch {
    return '';
  }
}

/**
 * Trim a tool result to "first 5 rows + N more" for inline display.
 * Falls back to the raw string for non-JSON outputs (e.g. error messages).
 */
function formatResultPreview(result: string): string {
  // Fast path: short non-JSON results render verbatim.
  if (result.length < 400 && !result.startsWith('{')) return result;
  try {
    const parsed = JSON.parse(result) as {
      columns?: unknown;
      rows?: unknown;
      numRows?: unknown;
    };
    if (Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) {
      const cols = parsed.columns as string[];
      const rows = parsed.rows as unknown[][];
      const head = rows.slice(0, 5);
      const more = rows.length - head.length;
      const headerLine = cols.join('  |  ');
      const sep = cols.map((c) => '-'.repeat(c.length)).join('--+--');
      const rowLines = head.map((r) => cols.map((_, i) => formatCell(r[i])).join('  |  '));
      const moreLine = more > 0 ? `\n… +${more.toString()} more row${more === 1 ? '' : 's'}` : '';
      return [headerLine, sep, ...rowLines].join('\n') + moreLine;
    }
  } catch {
    // Not JSON — fall through.
  }
  return result.length > 800 ? `${result.slice(0, 800)}\n…` : result;
}

/** Stringify a single cell value safely (no `[object Object]` surprises). */
function formatCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return '';
  }
}

// ─── Typing indicator ──────────────────────────────────────────────────

const TYPING_DOT_DELAYS = [
  'h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:0ms]',
  'h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:150ms]',
  'h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400 [animation-delay:300ms]',
];

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 self-start py-1">
      {TYPING_DOT_DELAYS.map((cls, i) => (
        <span key={i} className={cls} />
      ))}
    </div>
  );
}
