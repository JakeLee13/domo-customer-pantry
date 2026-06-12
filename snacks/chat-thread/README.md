# Chat-thread snack

**Add-on snack — no UI.** Persists a single AppDB-backed thread per
arbitrary compound key, generic over your payload shape. Compose with
`chatbot-basic` / `chatbot-tools` / `chatbot-rag` (or any custom chat
hook) to make threads survive a reload.

## What it does

- One AppDB document per key (`{ userId, dealId }`, `{ userId, approvalId }`, etc.).
- Reads + writes routed through TanStack Query — automatic
  refetch-on-key-change, automatic deduplication, no manual loading
  state.
- `save()` decides create-vs-update by reading the freshest cache, not
  the closure-captured `thread` — safe under rapid back-to-back saves.
- Schema-version filter: docs written with a different version read as
  `null`, so a partial UI is never shown for an incompatible payload.

## What it does NOT do

This is the floor, not the ceiling. Bolt on as needed:

- **Listing threads.** This snack is single-thread CRUD by key. If you
  want "all of user X's threads," query AppDB directly with a partial
  filter.
- **Streaming.** The payload is written once per `save()` call. If you
  need token-by-token persistence, debounce `save()` in the consumer.
- **Multi-user sharing.** A thread is whatever the key says it is. To
  scope per-user, include `userId` in the key. To make a thread
  team-shared, don't. The snack has no opinion.
- **Migrations.** Old-schema docs read as `null`. If you need to
  upgrade, write the migration in the consumer and bump
  `schemaVersion`.

## Required peer deps

```bash
pnpm add @domoinc/toolkit @tanstack/react-query
```

The pantry scaffold ships both. Also requires a `<QueryClientProvider>`
in the React tree (the scaffold's `main.tsx` mounts one — confirm
before using).

## Manifest setup (required)

**AppDB collections must be declared in `manifest.json` before the app can
read or write them.** Without this, every read returns
`DA0088: Invalid collection name` — even on the first request, before any
write has occurred.

Add an entry to `collectionsMapping` in `public/manifest.json`:

```json
{
  "collectionsMapping": [
    {
      "name": "your-collection-name",
      "schema": {
        "columns": [
          { "name": "userId", "type": "STRING" },
          { "name": "someOtherKeyField", "type": "STRING" },
          { "name": "schemaVersion", "type": "LONG" },
          { "name": "updatedAt", "type": "STRING" },
          { "name": "payload", "type": "STRING" }
        ]
      },
      "syncEnabled": false
    }
  ]
}
```

Column rules:
- Include every compound key field your `key` object uses (`userId`,
  `dealId`, `approvalId`, etc.) — those get spread onto the document at
  write time and AppDB filters on them.
- Always include the snack's envelope fields: `schemaVersion` (`LONG`),
  `updatedAt` (`STRING`), `payload` (`STRING`).
- `syncEnabled: false` is correct unless you have a specific reason to
  sync the collection to a dataset.

After adding the entry, republish the app. Domo creates the collection on
the first write — you don't need to create it manually in the admin UI.

> **Note:** The "Auto-created on first write" behavior in the AppDB
> collection notes below refers to the *Mongo document collection* being
> initialized on first write **once the manifest entry exists**. The
> manifest declaration is what grants the app permission to touch the
> collection at all.

## Usage

### Composing with `chatbot-basic`

```tsx
import { useChatThread } from '@/components/snacks/chat-thread';
import { useChat, MessageList, Composer } from '@/components/snacks/chatbot-basic';
import type { ChatMessage } from '@/components/snacks/chatbot-basic/types';

interface DealThread {
  messages: ChatMessage[];
}

function DealChat({ userId, dealId }: { userId: string; dealId: string }) {
  const { thread, save, isFetched } = useChatThread<DealThread>({
    collection: 'deal-threads',
    key: userId && dealId ? { userId, dealId } : null,
  });

  const chat = useChat({
    systemPrompt: '…',
    // Optional: hydrate the chat hook from the saved thread once it
    // resolves. Pattern depends on how your chat hook accepts initial
    // state; if it doesn't, lift its `messages` state outside.
  });

  // Persist after each new assistant turn lands.
  useEffect(() => {
    if (!isFetched) return;
    void save({ messages: chat.messages });
  }, [chat.messages, isFetched, save]);

  return (
    <>
      <MessageList messages={chat.messages} isLoading={chat.isLoading} />
      <Composer onSend={(t) => void chat.send(t)} disabled={chat.isLoading} />
    </>
  );
}
```

### Composing with a custom agent loop

```ts
interface TriagePayload {
  system: string;
  messages: AgentMessage[];
  turns: PersistedTurn[];
  plan: string;
  verdict: string;
}

function useTriageThread(approvalId: string | null, userId: string | null) {
  return useChatThread<TriagePayload>({
    collection: 'consumption-triage-threads',
    key: approvalId && userId ? { approvalId, userId } : null,
  });
}
```

The hook returns the same shape regardless of `TPayload`. Save after
each successful agent round; the snack handles create-vs-update.

## API

### `useChatThread<TPayload>(options)`

| Option | Type | Default | Notes |
|---|---|---|---|
| `collection` | `string` | — | AppDB collection name. Auto-created on first write. |
| `key` | `Record<string, string> \| null` | — | Compound key. Pass `null` to disable the query (e.g. before `userId` resolves). |
| `schemaVersion` | `number` | `1` | Reads return `null` if the stored doc's version doesn't match. |

Returns:

| Field | Type | Notes |
|---|---|---|
| `thread` | `ChatThread<TPayload> \| null` | `null` while loading and when no doc exists for the key. Use `isFetched` to distinguish. |
| `isLoading`, `isFetched`, `error` | — | Standard TanStack Query semantics. |
| `save(payload)` | `(p) => Promise<ChatThread<TPayload>>` | Stable callback. Creates or updates depending on cache state. |
| `reset()` | `() => Promise<void>` | Deletes the doc + clears cache. |
| `isSaving`, `saveError`, `isResetting` | — | Mutation states. |

### `ChatThread<TPayload>`

```ts
{ id: string; payload: TPayload; updatedAt: string }
```

The stored doc on AppDB has additional envelope fields
(`schemaVersion`, the key fields spread on top) — those are owned by
the snack, not exposed.

## Schema versions + migrations

When your `TPayload` shape changes in a breaking way, bump
`schemaVersion`. Old docs become invisible (read as `null`), users
re-author from scratch. That's the cheap version.

If you need to preserve old threads:

1. Read the old doc directly (`fetchThread` with the old
   `schemaVersion`) — bypassing the hook.
2. Transform the payload to the new shape.
3. `save()` it back via the hook at the new `schemaVersion`.

Keep the transform logic in the consumer — too engagement-specific to
live in the snack.

## AppDB collection notes

- **Auto-create.** Once declared in `collectionsMapping`, the collection
  comes into being on the first write — no admin UI step needed.
- **PDP defaults.** AppDB collections are instance-wide-readable by
  default. If a thread should be private to its owner, include `userId`
  in the `key` (belt) AND set the collection's owner-only policy in the
  admin UI (suspenders).
- **Document size.** AppDB inherits Mongo's 16 MB ceiling — but Domo's
  practical limit is lower. A single-user multi-round agentic thread
  can easily reach hundreds of KB. Watch the doc size during dev; if it
  grows unbounded, truncate `messages[]` at write time (keep the last N
  turns).

## Files

- [`types.ts`](types.ts) — `ChatThreadOptions`, `ChatThread`, `UseChatThreadResult`
- [`chat-thread.ts`](chat-thread.ts) — AppDB CRUD service (generic over `TPayload`)
- [`use-chat-thread.ts`](use-chat-thread.ts) — TanStack Query wrapper
- [`index.ts`](index.ts) — barrel re-export

## Why this shape

- **One option object** instead of positional booleans — easy to extend
  without breaking changes.
- **Envelope vs payload split.** Consumers don't manage
  `schemaVersion` / `updatedAt`; the snack owns the storage shape, the
  consumer owns the data.
- **`key: null` instead of `enabled: boolean`.** One option, not two.
  Disabled and not-yet-keyed are the same state.
- **Service-level functions are exported.** Most consumers only need
  the hook, but the bare CRUD functions are useful in event handlers
  and effects outside React's render pass.
