export { Chatbot } from './chatbot';
export { Composer } from './composer';
export { MessageList } from './message-list';
export type {
  ChatMessage,
  ChatRole,
  ToolCallTrace,
  ToolDefinition,
  ToolHandler,
  UseChatOptions,
  UseChatReturn,
} from './types';
export { useChat } from './use-chat';

// Example tools — re-exported so consumers can compose them into their own
// `<Chatbot tools={[...]} />` instances without importing from /tools/*.
export { QUERY_DATASET_TOOL, queryDatasetHandler } from './tools/query-dataset';
export { SEND_EMAIL_TOOL, sendEmailHandler } from './tools/send-email';
