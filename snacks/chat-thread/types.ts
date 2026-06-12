// Public types for the chat-thread snack.
//
// The snack is generic over `TPayload` — the consumer's serializable
// shape (messages, turns, whatever). Envelope fields (schemaVersion,
// updatedAt, key) are owned by the snack.

export interface ChatThreadOptions {
  /** AppDB collection name. Auto-created on first write. */
  collection: string;
  /**
   * Compound key for this thread. Pass `null` to disable the query
   * (e.g. before the userId has resolved). Fields are spread onto the
   * stored document so AppDB's filter works without dotted paths.
   */
  key: Record<string, string> | null;
  /**
   * Stored doc's schemaVersion. Reads return null when the on-disk
   * version doesn't match — protects against partially-rendering an
   * incompatible thread. Default 1.
   */
  schemaVersion?: number;
}

export interface ChatThread<TPayload> {
  id: string;
  payload: TPayload;
  updatedAt: string;
}

export interface UseChatThreadResult<TPayload> {
  thread: ChatThread<TPayload> | null;
  isLoading: boolean;
  isFetched: boolean;
  error: Error | null;
  save: (payload: TPayload) => Promise<ChatThread<TPayload>>;
  isSaving: boolean;
  saveError: Error | null;
  reset: () => Promise<void>;
  isResetting: boolean;
}
