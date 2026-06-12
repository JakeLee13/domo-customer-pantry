// Composed default — drop-in chat that ships with both example tools wired.
//
// Customize by:
//   1. Replacing `systemPrompt` with one that names your tools and describes
//      your data.
//   2. Editing `tools/query-dataset.ts` to point at your manifest alias.
//   3. (Optional) Removing `send_email` if you don't need a write tool, or
//      adding more tools by appending to `tools` + `toolHandlers`.

import { cn } from '@/lib/utils';

import { Composer } from './composer';
import { MessageList } from './message-list';
import { QUERY_DATASET_TOOL, queryDatasetHandler } from './tools/query-dataset';
import { SEND_EMAIL_TOOL, sendEmailHandler } from './tools/send-email';
import type { ToolDefinition, ToolHandler, UseChatOptions } from './types';
import { useChat } from './use-chat';

const DEFAULT_TOOLS: ToolDefinition[] = [QUERY_DATASET_TOOL, SEND_EMAIL_TOOL];

const DEFAULT_TOOL_HANDLERS: Record<string, ToolHandler> = {
  query_dataset: queryDatasetHandler,
  send_email: sendEmailHandler,
};

interface ChatbotProps extends UseChatOptions {
  className?: string | undefined;
  placeholder?: string | undefined;
}

export function Chatbot({ className, placeholder, ...chatOptions }: ChatbotProps) {
  const { messages, isLoading, send } = useChat({
    // Defaults applied below — consumer overrides win.
    tools: DEFAULT_TOOLS,
    toolHandlers: DEFAULT_TOOL_HANDLERS,
    ...chatOptions,
  });

  return (
    <div className={cn('flex h-full flex-col overflow-hidden bg-white', className)}>
      <MessageList messages={messages} isLoading={isLoading} />
      <Composer
        onSend={(text) => {
          void send(text);
        }}
        disabled={isLoading}
        placeholder={placeholder}
      />
    </div>
  );
}
