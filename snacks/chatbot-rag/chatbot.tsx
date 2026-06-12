// Composed default — drop-in RAG chat. Pass `indexId` and it works.
//
// Customize by:
//   1. Pointing `indexId` at the Recall index your indexer notebook
//      populates (see `indexer.ipynb`).
//   2. Adding a `filter` if the same index is shared across entities (e.g.
//      `{ opportunityId: '<id>' }`).
//   3. Rewriting `systemPrompt` to frame the domain — the model uses it to
//      decide WHEN to call searchKnowledgeBase.

import { cn } from '@/lib/utils';

import { Composer } from './composer';
import { MessageList } from './message-list';
import type { UseChatOptions } from './types';
import { useChat } from './use-chat';

interface ChatbotProps extends UseChatOptions {
  className?: string | undefined;
  placeholder?: string | undefined;
}

export function Chatbot({ className, placeholder, ...chatOptions }: ChatbotProps) {
  const { messages, isLoading, send } = useChat(chatOptions);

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
