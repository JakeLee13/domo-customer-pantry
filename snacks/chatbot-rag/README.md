# Chatbot-rag snack

Tool-aware chat against the Domo AI endpoint, with a built-in `searchKnowledgeBase` tool that does **hybrid retrieval** (semantic + keyword, fused) against a Domo Recall index. The model decides when to search; the snack handles the retrieval and citation surface.

## Which chatbot snack do I pick?

| Snack | Use when | Retrieval | Tools | LOC |
|---|---|:-:|:-:|--:|
| **chatbot-basic** | Q&A fits in the context window | — | — | ~150 |
| **chatbot-tools** | Model needs arbitrary tools (SQL, email, workflows) but no corpus search | — | Yes | ~400 |
| **chatbot-rag** ← *this snack* | The corpus is too big for the context window. Hybrid search (semantic + keyword, RRF-fused) built in. | Recall | `searchKnowledgeBase` + your own | ~500 |
| **chatbot-harness** (planned) | Multi-agent planner/executor/judge; safety-gated long-running loops | Either | Yes + meta | TBD |

All four return the same hook surface — `const { messages, send } = useChat(...)`. Upgrading a project is a `cp -r`, not a refactor.

## What it does

- POSTs to `/domo/ai/v1/messages/tools` with a `searchKnowledgeBase` tool advertised every turn.
- The model decides whether to search. Chit-chat skips retrieval; "what did Trey say in May about pricing?" triggers it.
- When the model calls `searchKnowledgeBase(query, topK)`:
  - **Semantic side** — `POST /domo/recall/v1/indexes/<id>/query` with the model's chosen query (over-fetched: `topK × 3`).
  - **Keyword side** — extracts keywords from the model's query, scores overlap against each over-fetched chunk (or against an optional in-memory corpus if you supplied one).
  - **Fusion** — Reciprocal Rank Fusion (RRF) merges the two rankings, returns top `topK` numbered `[1]…[N]`.
- Result string + numbered chunks come back to the model, which writes the cited answer.
- UI shows a `📚 searchKnowledgeBase · N sources` pill above the bubble. Expand to see fused/semantic/keyword scores + properties + chunk text per source.

## Required peer deps

```bash
pnpm add marked dompurify
pnpm add -D @types/dompurify
```

Same `.chatbot-md` CSS as `chatbot-basic` (see that snack's README for the full block). If `chatbot-basic` is already in the project, the styles carry over.

## Two-step setup

You build the index once (offline). You wire the snack into your app (online). Both are documented:

1. **Build the index — [`indexer.ipynb`](indexer.ipynb)** — a Jupyter notebook for Domo Automation. Walks through every step (auth, dataset load, node design, embedding, upsert, smoke test) with the *why* behind each one. Open in Domo Automation, fill in two ids, run cells top-to-bottom, schedule. The notebook ends by pointing back here.
2. **Wire the snack** — copy this folder into your project and use `<Chatbot indexId="<from-step-1>" />`.

For non-dataset corpora (PDFs, markdown docs, HTML pages), Domo also ships [`domo-vector-cli`](https://github.com/DomoApps/domo-vector-cli) — a Python CLI that chunks + uploads files. Same index endpoint, same snack consumption. The notebook covers the dataset path; the CLI covers the file path.

## Usage

```tsx
import { Chatbot } from '@/components/snacks/chatbot-rag';

<div className="h-[480px] rounded-lg border border-neutral-200">
  <Chatbot
    indexId="revradar-all"
    systemPrompt="You are a deal coach. When the user asks about deal history, call searchKnowledgeBase with a specific query. Cite chunks as [N]."
    greeting="Ask me about this deal's history."
    filter={{ opportunityId: currentOpp.id }}
    topK={5}
  />
</div>
```

For full control, drop the wrapper and compose yourself:

```tsx
import { useChat, MessageList, Composer } from '@/components/snacks/chatbot-rag';

function MyChat({ opportunityId }: { opportunityId: string }) {
  const { messages, isLoading, send } = useChat({
    indexId: 'revradar-all',
    filter: { opportunityId },
    topK: 5,
    systemPrompt: '…',
  });
  return (
    <>
      <MessageList messages={messages} isLoading={isLoading} />
      <Composer onSend={(t) => void send(t)} disabled={isLoading} />
    </>
  );
}
```

## The tool-loop flow

```
USER: "Did Trey push back on pricing in May?"
      |
      v
[POST /domo/ai/v1/messages/tools]   ← tools advertise: searchKnowledgeBase + your extras
      |
      v   model decides to search
      |
ASSISTANT: { content: [
  { type: 'TEXT', text: "Let me check the deal history." },
  { type: 'TOOL_USE_REQUEST', name: 'searchKnowledgeBase', toolCallId: 'tu_abc',
    toolInput: { query: 'Trey pricing pushback May', topK: 5 } }
]}
      |
      v   handler runs hybridSearch:
      |       1. POST /recall/v1/indexes/<id>/query  (semantic, topK*3=15)
      |       2. keyword-overlap rerank against the 15
      |       3. RRF fusion, return top-5 as [1]..[5]
      v
ToolResult: "=== SEARCH RESULTS for "Trey pricing..." (5 chunks) ===
             Use these to answer. Cite chunks inline as [N]...
             [1] (fused=0.024 sem=0.812 kw=0.75 · opportunityId=OPP123, lane=Calls)
             [2025-05-14] Calls | Pricing Call: Trey raised concerns...
             [2] ..."
      |
      v
[POST /domo/ai/v1/messages/tools]   ← second call with tool result
      |
      v   model has the data
      |
ASSISTANT: "Yes — on May 14 [1], Trey raised concerns about the per-seat tier..."
```

If the model wants ANOTHER search (or another tool) after the first result, the loop continues — up to `MAX_TOOL_ROUNDS = 5`.

## Hybrid search — why and how

Pure semantic search misses exact-term anchors ("SOC-2", "Q3 renewal", specific names). Pure keyword search misses paraphrase. Hybrid catches both.

**Default mode** (no `keywordCorpus` supplied):
- Over-fetch from Recall: `topK × overFetch` (default `5 × 3 = 15`).
- Score each result by keyword overlap with the model's query.
- Fuse via RRF: `score = Σ 1/(K + rank_in_ranker)` with `K=60`.

This catches the "embedding placed these close, but the user asked specifically about X" case. Costs no extra API calls.

**True hybrid mode** (supply `keywordCorpus`):
- Same Recall over-fetch on the semantic side.
- Keyword side scores against your provided array (e.g. timeline events in Redux).
- Fusion produces a result set that may include chunks Recall didn't surface at all.

```ts
<Chatbot
  indexId="revradar-all"
  filter={{ opportunityId }}
  keywordCorpus={() => timelineEventsFromRedux.map((e) => ({
    id: e.id,
    content: e.description,
    properties: { lane: e.lane },
  }))}
/>
```

Reference impl: [`internal/rev-radar/src/components/deal-chat/tools/search-interactions.ts`](../../../internal/rev-radar/src/components/deal-chat/tools/search-interactions.ts).

## API

### `useChat(options)`

**Required:**

| Option | Type | Notes |
|---|---|---|
| `indexId` | `string` | Recall index to search. The indexer notebook owns this name. |

**Common:**

| Option | Type | Default |
|---|---|---|
| `systemPrompt` | `string` | Default tells the model to use `searchKnowledgeBase` for content-specific questions |
| `model` | `string` | `"domo.domo_ai.domogpt-medium-v2.1"` |
| `greeting` | `string` | Pre-rendered hint |
| `topK` | `number` | `5` — chunks returned to the model after fusion |
| `filter` | `Record<string, string>` | Recall metadata filter (exact match per key) |
| `namespace` | `string` | Recall namespace |
| `contextPreamble` | `() => string` | Prepended to each user turn for the model only (UI stays verbatim) |

**Advanced:**

| Option | Type | Default |
|---|---|---|
| `overFetch` | `number` | `3` — multiplier for the semantic over-fetch before fusion |
| `keywordCorpus` | `() => KeywordableNode[]` | undefined — supply to run true hybrid against an in-memory corpus |
| `extraTools` | `ToolDefinition[]` | Additional tools beyond `searchKnowledgeBase` |
| `extraToolHandlers` | `Record<string, ToolHandler>` | Handlers for `extraTools` |
| `recallPrefix` | `'/domo/recall/v1' \| '/api/recall/v1'` | Skip the prefix probe — handy for tests |

Returns `{ messages, isLoading, error, send, reset }` — identical to chatbot-basic and chatbot-tools.

### Source type

```ts
interface Source {
  citation: number;        // 1-based, matches the [N] in the answer
  id: string;              // Recall node id
  score: number;           // fused RRF score
  semanticScore?: number;  // cosine similarity from Recall
  keywordScore?: number;   // keyword overlap fraction
  content: string;         // the chunk text the model saw
  properties?: Record<string, string>;
}
```

### Standalone helpers (re-exported)

```ts
import { hybridSearch, queryRecall, createSearchKnowledgeBaseTool } from '@/components/snacks/chatbot-rag';

// Pure hybrid search outside a chat context (e.g. a search-results panel)
const sources = await hybridSearch({
  indexId: 'revradar-all',
  query: 'pricing pushback CTO',
  topK: 5,
  finalTopK: 5,
  filter: { opportunityId: 'OPP123' },
});

// Bind the tool to an arbitrary chatbot-tools instance
const { definition, handler } = createSearchKnowledgeBaseTool({ indexId: 'my-index' });
```

## Wiring requirement — apiProxy CE

This snack routes the AI chat call through the `apiProxy` Code Engine function. **Reason: F38** — the iframe `/domo/ai/v1/messages/tools` endpoint returns 500 on `domo.domo.com` apps as of 2026-05-29. The Product API mirror at `/api/ai/v1/messages/tools` returns 200 with the same payload, so we proxy through CE (`codeengine.sendRequest('post', 'api/ai/v1/messages/tools', payload, ..., 'application/json')`).

The pantry scaffold ships `apiProxy` by default — both the CE source ([`code-engine/code-engine-functions.js`](../../scaffold/app/template/code-engine/code-engine-functions.js)) and the `packageMapping` entry in `public/manifest.json`. In a freshly-scaffolded app the only manual step is **wiring the apiProxy function to the published card in the Domo UI** (one click per card).

If/when Domo fixes the iframe `/messages/tools` route, swap the `Domo.codeEngine(...)` call in [`use-chat.ts`](use-chat.ts) back to `Domo.post('/domo/ai/v1/messages/tools', payload)` — one-line revert.

## What's deferred

- **Cross-encoder re-rank.** One extra call after fusion for a ~5–10% relevance bump on hard queries.
- **Streaming.** Swap `Domo.post` for a fetch against the streaming variant.
- **Persistence / logging.** Wrap `send` in a callback that writes traces to AppDB.
- **Relevance threshold.** Drop chunks below a score cutoff before the model sees them.
- **Quote-aware keyword extraction.** Today, keywords are whitespace-split lowercased tokens. Phrase queries ("Q3 commit") aren't preserved.

## Why this shape

- **Tool-aware, not deterministic.** The model skips retrieval on chit-chat and gets to pick the search query. Both moves raise quality.
- **Hybrid by default, no consumer state required.** Over-fetch + keyword rerank works for any indexed corpus. `keywordCorpus` is the escape hatch for true hybrid.
- **`searchKnowledgeBase` is a built-in tool, not a separate tier.** Composes with `extraTools` so the model can search AND email AND write back, all in one loop.
- **Same hook surface as chatbot-basic and chatbot-tools.** Snack swaps don't break consumer code.
- **`<details>` pill, not Collapsible.** Citations + scores fit in a `<details>` element without any portal/popover machinery.

## Files

- [`types.ts`](types.ts) — `ChatMessage`, `Source` (with semantic+keyword scores), tool + Recall + AI wire types
- [`recall.ts`](recall.ts) — prefix probe + `queryRecall()` + `hybridSearch()` (RRF fusion)
- [`tools/search-knowledge-base.ts`](tools/search-knowledge-base.ts) — built-in retrieval tool factory (definition + handler)
- [`use-chat.ts`](use-chat.ts) — hook + tool loop (mirrors chatbot-tools shape)
- [`message-list.tsx`](message-list.tsx) — bubbles + dual-mode pill (retrieval shows source rows; other tools show raw result)
- [`composer.tsx`](composer.tsx) — input + send button
- [`chatbot.tsx`](chatbot.tsx) — composed default
- [`index.ts`](index.ts) — barrel re-export (snack + standalone helpers)
- [`indexer.ipynb`](indexer.ipynb) — educational walkthrough notebook (Domo Automation)
