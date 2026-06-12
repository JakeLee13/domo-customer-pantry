// Scroll container, bubbles, typing indicator, and tool pills.
//
// Same shape as chatbot-tools/message-list.tsx, with one extension: when a
// tool trace carries a `sources` array (the searchKnowledgeBase tool does),
// the expanded pill shows the numbered chunks instead of just the raw
// result string. The model's `[N]` citations in the answer line up with
// those numbered rows.
//
// Why `<details>` instead of shadcn `<Collapsible>`: zero extra code, no
// keyboard handlers to wire, no portal machinery. Reach for `<Collapsible>`
// only if controlled open state across siblings becomes load-bearing.

import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useEffect, useMemo, useRef } from 'react';

import { cn } from '@/lib/utils';

import type { ChatMessage, Source, ToolCallTrace } from './types';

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
    // Only auto-scroll if the user was already near the bottom; yanking
    // them away from an older message they're reading feels hostile.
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
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

// ─── Tool pills ────────────────────────────────────────────────────────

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
  const isRetrieval = call.name === 'searchKnowledgeBase' && call.sources && call.sources.length > 0;
  const icon = isRetrieval ? '📚' : '🔧';
  const duration = `${(call.durationMs / 1000).toFixed(1)}s`;
  const inputPreview = useMemo(() => formatToolInput(call.input), [call.input]);
  const sourceCount = call.sources?.length ?? 0;

  return (
    <details
      className={cn(
        'group w-full rounded-md border bg-white font-mono text-[11px]',
        call.status === 'error'
          ? 'border-red-200 text-red-700'
          : 'border-neutral-200 text-neutral-500',
      )}
    >
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center gap-2 px-2.5 py-1.5 transition-colors hover:text-neutral-900',
          '[&::-webkit-details-marker]:hidden',
        )}
      >
        <span aria-hidden className="text-[13px] leading-none">
          {icon}
        </span>
        <span className="font-medium text-neutral-900">{call.name}</span>
        {isRetrieval && (
          <span className="opacity-70">
            {sourceCount.toString()} {sourceCount === 1 ? 'source' : 'sources'}
          </span>
        )}
        <span className="opacity-70">{duration}</span>
        <span
          className={cn(
            'ml-auto rounded px-1.5 py-0.5 text-[10px]',
            call.status === 'error'
              ? 'bg-red-50 text-red-700'
              : 'bg-neutral-100 text-neutral-500',
          )}
        >
          {call.status === 'error' ? 'error' : isRetrieval ? 'retrieved' : 'done'}
        </span>
      </summary>
      <div className="border-t border-neutral-200 px-2.5 py-2">
        {inputPreview && (
          <pre className="mb-2 whitespace-pre-wrap break-words rounded bg-neutral-50 p-2 text-neutral-900">
            {inputPreview}
          </pre>
        )}
        {isRetrieval && call.sources ? (
          <SourceRows sources={call.sources} />
        ) : (
          <pre className="whitespace-pre-wrap break-words text-neutral-900">
            {formatResultPreview(call.result)}
          </pre>
        )}
      </div>
    </details>
  );
}

function SourceRows({ sources }: { sources: Source[] }) {
  return (
    <div className="flex flex-col gap-2">
      {sources.map((s) => (
        <SourceRow key={s.id} source={s} />
      ))}
    </div>
  );
}

function SourceRow({ source }: { source: Source }) {
  const propsLine = useMemo(() => formatProperties(source.properties), [source.properties]);
  const scoreLine = useMemo(() => formatScoreLine(source), [source]);
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline gap-1.5 text-neutral-900">
        <span className="font-semibold">[{source.citation.toString()}]</span>
        <span className="opacity-70">{scoreLine}</span>
        {propsLine && <span className="truncate opacity-70">· {propsLine}</span>}
      </div>
      <pre className="whitespace-pre-wrap break-words rounded bg-neutral-50 p-2 text-neutral-900">
        {source.content}
      </pre>
    </div>
  );
}

function formatScoreLine(source: Source): string {
  const parts = [`fused ${source.score.toFixed(3)}`];
  if (source.semanticScore !== undefined) parts.push(`sem ${source.semanticScore.toFixed(3)}`);
  if (source.keywordScore !== undefined) parts.push(`kw ${source.keywordScore.toFixed(2)}`);
  return parts.join(' · ');
}

function formatProperties(properties: Record<string, string> | undefined): string {
  if (!properties) return '';
  return Object.entries(properties)
    .filter(([, v]) => v !== '' && v != null)
    .slice(0, 4)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

function formatToolInput(input: Record<string, unknown>): string {
  if (Object.keys(input).length === 0) return '';
  if (typeof input.query === 'string') return input.query;
  if (typeof input.sql === 'string') return input.sql;
  try {
    return JSON.stringify(input, null, 2);
  } catch {
    return '';
  }
}

function formatResultPreview(result: string): string {
  if (result.length < 400 && !result.startsWith('{')) return result;
  return result.length > 800 ? `${result.slice(0, 800)}\n…` : result;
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
