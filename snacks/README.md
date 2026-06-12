# Pantry snacks

Curated, copy-and-tweak React components for Domo apps. Each snack is a
small folder of TypeScript + Tailwind that you copy into your project's
`src/components/snacks/`, then edit freely. Snacks honor the
[pantry styling guide](../cookbooks/style-guide/pantry-styling-guide.md)
and the [react-best-practices skill](../skills/react-best-practices/).

Snacks are **not** a dependency. They are reference UI you take ownership
of. When you copy one, it is yours — change it.

## Library

| Snack | What it does | Path |
|---|---|---|
| [chatbot-basic](chatbot-basic/) | Bare-bones Domo AI chat hook + UI. One round-trip against `/domo/ai/v1/messages/chat`. No tools, no agent loop. **Use when:** the model answers over data loaded at mount time. | [`chatbot-basic/`](chatbot-basic/) |
| [chatbot-tools](chatbot-tools/) | Tool-aware chat — `/messages/tools` endpoint, two-call loop (up to 5 rounds), schema-typed tool registry, `query_dataset` + `send_email` pre-wired as iframe vs. Code Engine examples. | [`chatbot-tools/`](chatbot-tools/) |
| [chatbot-rag](chatbot-rag/) | Retrieval-augmented chat. Every turn queries a Domo Recall vector index for top-K chunks, folds them into the system prompt as `[N]` citations. One AI round-trip. Pairs with the `indexer.md` recipe. | [`chatbot-rag/`](chatbot-rag/) |
| [chat-debugger](chat-debugger/) | Dev-mode panel for inspecting live model-facing context. Three columns: building blocks → tool-loop rounds → wire JSON. Toggle with `⌘⇧E`. Zero host coupling — drop in next to any chat app. | [`chat-debugger/`](chat-debugger/) |
| [chat-thread](chat-thread/) | AppDB-backed conversation thread — persistence, resume, and history for any chat app. | [`chat-thread/`](chat-thread/) |
| [chatbot-harness](chatbot-harness/) | Planner/worker/judge agent harness — optional planning phase, Tier-1 compression, heuristic + plan-completion verification, per-send abort. **Use when:** 10+ tool rounds, multi-step tasks, write operations that need output verification. | [`chatbot-harness/`](chatbot-harness/) |
| [copy-text](copy-text/) | `copyText()` helper + `<CopyButton />` — works around Domo's iframe Permissions-Policy that silently blocks `navigator.clipboard.writeText` (uses `execCommand('copy')` with a hidden-textarea selection). | [`copy-text/`](copy-text/) |
| [dataset-refresh-banner](dataset-refresh-banner/) | `<DatasetRefreshBanner />` + `useDatasetRefresh()` — suppresses App Studio's hard-reload-on-data-update and surfaces a dismissible "fresh data available" banner with an opt-in `onRefresh` callback (e.g. invalidate TanStack Query). | [`dataset-refresh-banner/`](dataset-refresh-banner/) |
| [smart-link](smart-link/) | `<SmartLink />` + `openLink()` — makes plain left-click on external links actually open from inside the Domo App Studio iframe (the browser silently drops them otherwise). | [`smart-link/`](smart-link/) |
| [user-info](user-info/) | `useCurrentUser()` hook + display chip with the multi-endpoint, multi-field-name fallback we keep rewriting on every project. | [`user-info/`](user-info/) |

## How to use a snack

```bash
cp -r pantry/snacks/<name> <your-project>/src/components/snacks/<name>
```

Then import:

```ts
import { Chatbot } from '@/components/snacks/chatbot-basic';
import { CurrentUserChip } from '@/components/snacks/user-info';
```

The pantry scaffold ships with both snacks pre-copied into
[`scaffold/app/template/src/components/snacks/`](../scaffold/app/template/src/components/snacks/),
so a fresh `copier copy` lands with a working landing page that
showcases them.

## Conventions

- One folder per snack. Plain `README.md` at the root (no `SNACK.md`
  frontmatter — snacks aren't loaded by the agent, they're copied by
  humans).
- Each snack works standalone after `cp -r`. No cross-snack imports.
- Snacks may import from the scaffold's `@/lib/utils` (the `cn` helper)
  and `@/components/ui/*` (shadcn primitives). They may not invent their
  own primitive library.
- Heavy comments where the *why* is non-obvious (the why of two-call
  tool loops, the why of multi-endpoint user fallbacks). Zero comments
  where the code self-narrates.

## Graduating a new snack

When a project invents UI worth sharing — observed across two
engagements, expected across a third — copy it back here with a commit
message naming the source project. Same rule as skills and tools.
