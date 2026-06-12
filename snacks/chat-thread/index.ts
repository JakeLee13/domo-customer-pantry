export type {
  ChatThread,
  ChatThreadOptions,
  UseChatThreadResult,
} from './types';
export { useChatThread } from './use-chat-thread';
// Bare service functions — useful when consumers want CRUD outside a
// React render (e.g. an effect outside the hook, an event handler that
// needs the freshest value, a non-React context).
export {
  createThread,
  deleteThread,
  fetchThread,
  updateThread,
} from './chat-thread';
