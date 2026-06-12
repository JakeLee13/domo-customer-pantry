# Chatbot-tools snack

Tool-aware chat against the Domo AI endpoint. Same shape as `chatbot-basic`, but the assistant can ask to **invoke tools** mid-conversation — SQL against a dataset, sending an email, calling any function you wire up.

## Which chatbot snack do I pick?

| Snack | Use when | Two-call AI? | Tool registry? | LOC |
|---|---|:-:|:-:|--:|
| **chatbot-basic** | One-shot Q&A; the model can answer from the system prompt + context alone. | No | No | ~150 |
| **chatbot-tools** ← *this snack* | The model needs to read data or trigger actions to answer. Schema-typed tools. | Yes (loops up to 5 rounds) | Yes | ~400 |
| **chatbot-rag** | The model needs retrieval over a corpus too big for the context window. Vector index + top-K injection. | No (RAG happens before the chat call) | No (use this snack instead if the model needs to decide *when* to search) | ~350 |
| **chatbot-harness** | Planner/worker/judge; optional planning, Tier-1 compression, heuristic + plan-completion verification. **Use when:** 10+ rounds, multi-step tasks, write operations. | Yes (up to 20 rounds) | Yes + plan-aware judge | ~600 |

Pick the smallest tier that answers the question. **Upgrade by replacing files, not by accreting flags.** The hook surface is intentionally identical across tiers so consumer code that does `const { messages, send } = useChat(...)` keeps working when you swap one snack for another.

## What it does

- POSTs a conversation to `/domo/ai/v1/messages/tools` via `ryuu.js` (model defaults to `domo.domo_ai.domogpt-medium-v2.1`).
- Sends a `tools` array + `toolChoice: AUTO` so the model can ask to invoke any of them.
- When the response contains `TOOL_USE_REQUEST` blocks, executes each handler in parallel, appends the tool result, and POSTs again. Loops up to **5 rounds** before bailing.
- Renders mirrored chat bubbles + a collapsible `<details>` pill per tool call (showing input + result, click to expand).
- Same auto-scroll, markdown rendering, typing indicator as `chatbot-basic`.

Ships with **two example tools** demonstrating the two wiring patterns you'll need: a read tool (`query_dataset`, iframe path) and an action tool (`send_email`, Code Engine path).

## Required peer deps

```bash
pnpm add marked dompurify
pnpm add -D @types/dompurify
```

Same `.chatbot-md` CSS as `chatbot-basic` (see that snack's README for the full block). If you've already got `chatbot-basic` in the project, the styles carry over.

## Usage

```tsx
import { Chatbot } from '@/components/snacks/chatbot-tools';

<div className="h-[480px] rounded-lg border border-neutral-200">
  <Chatbot
    systemPrompt="You are a sales analyst. Use query_dataset to pull data from the deals table when answering."
    greeting="Ask me about your pipeline."
  />
</div>
```

Out of the box this wires `query_dataset` + `send_email`. **Both need consumer-side setup** before they actually work (see "Wiring" below); without it, the tools will return errors that the model relays back to you.

For full control, drop the wrapper and compose yourself:

```tsx
import {
  useChat,
  MessageList,
  Composer,
  QUERY_DATASET_TOOL,
  queryDatasetHandler,
} from '@/components/snacks/chatbot-tools';

function MyChat() {
  const { messages, isLoading, send } = useChat({
    systemPrompt: '…',
    tools: [QUERY_DATASET_TOOL],          // only the read tool
    toolHandlers: { query_dataset: queryDatasetHandler },
    contextPreamble: () => `Active account: ${activeAccountId}`,  // injected per turn
  });
  return (
    <>
      <MessageList messages={messages} isLoading={isLoading} />
      <Composer onSend={(t) => void send(t)} disabled={isLoading} />
    </>
  );
}
```

## Wiring — the two paths

Every tool you add will pick one of two wiring patterns. **Default to the iframe path. Use Code Engine only when you have to.**

### Path 1 — Iframe path (preferred for reads)

Use when: the data lives in a dataset (or AppDB, or current user, or anything Domo exposes at `/domo/*` / `/data/v*` / `/sql/v*`) **and you know the resource at design time**.

How: declare the resource in `public/manifest.json`, then call `Domo.get/post` directly.

```jsonc
// public/manifest.json
{
  "datasetsMapping": [
    {
      "alias": "deals",
      "dataSetId": "<your-uuid>",
      "fields": [
        { "alias": "id",        "columnName": "id" },
        { "alias": "stage",     "columnName": "stage" },
        { "alias": "amount",    "columnName": "amount" }
      ]
    }
  ]
}
```

```ts
// In your tool handler:
await Domo.post('/sql/v1/deals', { sql: 'SELECT stage, COUNT(*) FROM table GROUP BY stage' });
// Or for full-table reads (no SQL):
await Domo.get('/data/v1/deals');
```

**Why preferred:**
- Manifest is the contract — customer can audit exactly which datasets the app reads
- Auto-authed via the iframe session, no dev token to manage
- No CE function to deploy, no per-card wiring step
- Lower latency (one fewer hop)

**Gotchas:**
- `fields` is REQUIRED in `datasetsMapping[].*` entries (publish fails with a Jackson stacktrace otherwise)
- ADDING a manifest alias to a previously-published design triggers a "Mapping has changed" gate that blocks publish — there's currently no force flag. Wire all known aliases on the first publish.

### Path 2 — Code Engine path (required for actions; escape hatch for dynamic reads)

Use when:
- The capability has no iframe equivalent (sending email, triggering a workflow, uploading data, calling an external API).
- **OR** the resource (e.g. dataset UUID) is picked at runtime by the model rather than declared at design time.

How: deploy a CE function, add a `packageMapping` entry to the manifest, wire the CE function to the alias per-card in the Domo UI, then call `Domo.codeEngine`.

```js
// Domo > Workflows > Code Engine > <package> > Add Function
async function sendEmail(to, subject, body) {
  const response = await codeengine.sendRequest('post', 'api/content/v1/notifications/email', {
    recipients: [to], subject, body,
  });
  return JSON.stringify(response ?? { ok: true });
}
```

```jsonc
// public/manifest.json
{
  "packageMapping": [{
    "alias": "sendEmail",
    "parameters": [
      { "alias": "to",      "type": "text", "nullable": false, "isList": false, "children": null },
      { "alias": "subject", "type": "text", "nullable": false, "isList": false, "children": null },
      { "alias": "body",    "type": "text", "nullable": false, "isList": false, "children": null }
    ],
    "output": { "alias": "result", "type": "text", "children": null }
  }]
}
```

```ts
// In your tool handler:
await Domo.codeEngine<string>('sendEmail', { to, subject, body });
```

**The catch:** you have to deploy + wire the CE function per-instance, and the wiring step is a manual UI click. Worth it for actions that have no iframe equivalent. Not worth it for reads where Path 1 works.

**Decision shortcut:**

> *"Could I curl this with my own dev token from a server outside Domo?"* — If yes, it's a Product API call → use Path 2 (CE proxies Product API). If it's `/data/v1/*` or `/sql/v1/*` style stuff that only works in the iframe, use Path 1.

The shipped `query_dataset` tool uses Path 1. The shipped `send_email` tool uses Path 2. Read both files side-by-side — they're 60 LOC each, fully commented.

## How to add a new tool

Three things per tool:

1. **Definition** (LLM-facing schema) — name, description, JSON Schema parameters.
2. **Handler** (the function that runs when the model picks the tool) — takes the input record, returns a string the model sees as the result.
3. **Wire it up** — append to `tools` + `toolHandlers` arrays.

Worked example: a `current_user` tool (Path 1, iframe).

```ts
// snacks/chatbot-tools/tools/current-user.ts
import Domo from 'ryuu.js';
import type { ToolDefinition, ToolHandler } from '../types';

export const CURRENT_USER_TOOL: ToolDefinition = {
  name: 'current_user',
  description:
    'Returns the display name + email + role of the user currently viewing the app. Use this when the user asks "who am I" or when you need to personalize the response.',
  parameters: { type: 'object', properties: {}, required: [] },
};

export const currentUserHandler: ToolHandler = async () => {
  try {
    const u = await Domo.get<{ displayName: string; emailAddress: string; roleName: string }>(
      '/domo/users/v1/currentUser',
    );
    return JSON.stringify({ name: u.displayName, email: u.emailAddress, role: u.roleName });
  } catch (err) {
    return `Error fetching current user: ${err instanceof Error ? err.message : String(err)}`;
  }
};
```

```tsx
// In your <Chatbot /> or useChat() consumer:
import { CURRENT_USER_TOOL, currentUserHandler } from './tools/current-user';

<Chatbot
  tools={[QUERY_DATASET_TOOL, SEND_EMAIL_TOOL, CURRENT_USER_TOOL]}
  toolHandlers={{
    query_dataset: queryDatasetHandler,
    send_email: sendEmailHandler,
    current_user: currentUserHandler,
  }}
/>
```

That's it. The hook handles the rest — when the model picks `current_user`, it runs your handler, returns the result to the model, and renders a `<details>` pill in the thread.

## The two-call shape (for debugging)

```
USER: "How many deals are in Negotiation?"
      |
      v
[POST /domo/ai/v1/messages/tools]
      |
      v   model decides to invoke a tool
      |
ASSISTANT: { content: [
  { type: 'TEXT', text: "Let me query the deals table." },
  { type: 'TOOL_USE_REQUEST', name: 'query_dataset', toolCallId: 'tu_abc',
    toolInput: { sql: "SELECT COUNT(*) FROM table WHERE stage='Negotiation'" } }
]}
      |
      v   the hook runs queryDatasetHandler({sql: ...})
      |
[POST /domo/ai/v1/messages/tools]    ← second call, input array now has:
                                       1. original USER message
                                       2. ASSISTANT (the tool request above)
                                       3. USER { TOOL_USE_RESULT, toolCallId: 'tu_abc',
                                                 content: [{ type:'TEXT', text:'{"rows":[[12]],...}' }] }
      |
      v   model has the data, answers
      |
ASSISTANT: { content: [{ type: 'TEXT', text: "12 deals are in Negotiation." }] }
```

If the model wants ANOTHER tool after seeing the first result, the loop continues — up to `MAX_TOOL_ROUNDS = 5` to avoid runaway. Adjust the cap in `use-chat.ts` if your use case needs more.

## API

### `useChat(options?)`

| Option | Type | Default |
|---|---|---|
| `systemPrompt` | `string` | `"You are a helpful assistant inside a Domo app. Be concise."` |
| `model` | `string` | `"domo.domo_ai.domogpt-medium-v2.1"` |
| `greeting` | `string` | Pre-rendered hint pointing at the AI endpoint |
| `tools` | `ToolDefinition[]` | `undefined` (no tools → behaves like chatbot-basic) |
| `toolHandlers` | `Record<string, ToolHandler>` | `undefined` |
| `contextPreamble` | `() => string` | `undefined` — called on every send, output prepended to user message for the model only (UI bubble stays verbatim) |

Returns `{ messages, isLoading, error, send, reset }` — same shape as `chatbot-basic`'s `useChat`. Consumer code that doesn't touch `tools`/`toolHandlers` can swap snacks without changes.

### `<Chatbot />`

Accepts every `useChat` option plus `className` and `placeholder`. Ships with `query_dataset` + `send_email` pre-wired; pass your own `tools` + `toolHandlers` to override.

### Tool types

```ts
interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;   // JSON Schema
}

type ToolHandler = (input: Record<string, unknown>) => Promise<string>;
```

Handler convention: **return errors as strings, don't throw.** The hook will catch throws and mark the trace as `'error'`, but returning `"Error: column 'foo' not found"` lets the model see the error and self-correct.

## Known issues

- **F38 — `/domo/ai/v1/messages/tools` returns 500.** As of 2026-05-28, the iframe-side endpoint at `<uuid>.domoapps.prod2.domo.com/domo/ai/v1/messages/tools` returns 500 for at least some apps on `domo.domo.com`. The Product API mirror at `/api/ai/v1/messages/tools` returns 200 with the same payload. This snack ships the canonical iframe path — when Domo fixes the routing layer, it'll work without code changes. Workaround until then: route through `apiProxy` CE → `/api/ai/v1/messages/tools` (see `pantry/scaffold/app/template/code-engine/` for the universal apiProxy CE function).

## What's deferred (bolt on later)

- **Streaming.** Swap `Domo.post` for a fetch against the streaming variant and `setMessages` token-by-token.
- **Persistence / logging.** Wrap `send` in a side-effecting callback that writes to AppDB. See `internal/rev-radar/app/src/services/ai-chat-log.ts`.
- **Forced tool invocation.** Pass `toolChoice: { type: 'REQUIRED', name: '<toolName>' }` for "always use X" or for quick-action buttons that force a specific tool.
- **Long-running tools with progress.** The current handler signature is `(input) => Promise<string>`. Extend to `(input, ctx) => Promise<string>` where `ctx.onProgress(msg)` lets the handler stream interim updates into the thread. Reference impl at `internal/rev-radar/src/components/deal-chat/use-deal-chat.ts`.
- **Multi-step tasks, 10+ rounds, output verification.** That's the [`chatbot-harness`](../chatbot-harness/) snack's job, not this one.

## Why this shape

- The hook surface mirrors `chatbot-basic` so swapping snacks doesn't break consumer code.
- The tool registry is a flat `Record<string, ToolHandler>` rather than a class hierarchy. Tools are independent units; no inheritance needed.
- Tool errors return through the result string instead of throwing so the model can self-correct.
- `<details>` for tool pills instead of shadcn `<Collapsible>` — zero extra code, no portal/popover machinery, fine for inline trace UI.
- 5-round loop cap is opinionated. Most workflows finish in 1-2 rounds. The cap exists to bound cost when the model gets confused.

## Files

- [`types.ts`](types.ts) — `ChatMessage`, `ToolCallTrace`, `ToolDefinition`, `ToolHandler`, AI wire types
- [`use-chat.ts`](use-chat.ts) — the hook and the `runToolLoop` driver
- [`message-list.tsx`](message-list.tsx) — scroll container, bubbles, typing dots, collapsible tool pills
- [`composer.tsx`](composer.tsx) — input + send button
- [`chatbot.tsx`](chatbot.tsx) — composed default with both example tools wired
- [`tools/query-dataset.ts`](tools/query-dataset.ts) — Path 1 example (iframe, manifest-mapped SQL)
- [`tools/send-email.ts`](tools/send-email.ts) — Path 2 example (Code Engine action)
- [`index.ts`](index.ts) — barrel re-export
