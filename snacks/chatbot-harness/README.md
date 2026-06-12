# chatbot-harness

A planner/worker/judge agent harness for Domo apps. This snack is the execution layer between an LLM and the real world — it decides what the model sees, drives the tool-use loop, compresses the conversation when it grows too large, verifies the output, and corrects it when something went wrong.

If you are coming from `chatbot-tools`, the hook surface is identical (`messages`, `send`, `abort`, `reset`) so upgrading is a file swap, not a rewrite.

---

## Which snack do I pick?

| Snack | Use when | Rounds | Compression | Planner | Judge |
|---|---|:-:|:-:|:-:|:-:|
| **chatbot-basic** | Model answers from context alone — no tools | 1 | — | — | — |
| **chatbot-tools** | Model needs tools to answer; simple queries; ≤5 rounds | ≤5 | — | — | — |
| **chatbot-rag** | Model needs retrieval over a large corpus | 1 | — | — | — |
| **chatbot-harness** ← *this snack* | Multi-step tasks; 10+ tool calls; write operations; you want output verification | ≤20 | Tier-1 | Optional | Always-on |

**The rule of thumb:** reach for chatbot-tools first. Upgrade to chatbot-harness when you hit one of these:
- Queries that need more than 5 rounds to complete (complex analysis, dashboard builds, multi-dataset investigations)
- Write tools where you need to verify the output actually worked
- Conversation histories long enough that token costs become a concern
- Tasks with enough structure that an upfront plan improves coherence

---

## How it works

The harness runs three phases on every `send()`:

```
User message
  │
  ├─ Phase 1: Planner (optional)
  │     needsPlanning(text)?
  │       yes → one AI call, no tools → RunPlan | null
  │       no  → null (zero latency added)
  │
  ├─ Phase 2: Worker
  │     Bounded loop, up to maxRounds (default: 10, or 2× plan estimate)
  │     Each round:
  │       POST /domo/ai/v1/messages/tools
  │       ↓ TOOL_USE_REQUEST blocks? → execute in parallel → append results → loop
  │       ↓ no tool calls → final answer → exit loop
  │     Tier-1 compression at 80K tokens (clear old results, keep reasoning chain)
  │     Forced summary turn if round cap hit
  │     Trace-bus writes on every round → chat-debugger works automatically
  │
  └─ Phase 3: Judge (always runs, nearly free)
        Three heuristic checks: tool errors? short answer? "no results"?
        Plan-completion check: were critical write tools called?
        Passed → done
        Needs rework → inject correction prompt → re-run worker (≤2 rounds)
```

### The Planner

The planner is a single AI call with no tool access. Its job is to look at the user's request and produce a structured plan: a list of high-level steps, the tools expected in each, and an estimated round count.

The plan is **advisory, not a script**. It is injected into the worker's system prompt as an `EXECUTION PLAN` section. The worker can follow it, skip steps, or deviate entirely when the evidence demands it. Two things make the plan worth having even when the worker ignores it:

1. **Dynamic round budget.** Without a plan, every request gets a flat `maxRounds` cap (default 10). With a plan that estimates 4 rounds, the cap becomes 8 — right-sized for the task, not wasteful, not too tight.

2. **Judge integration.** After the worker finishes, the judge checks whether the critical write tools in each plan step were actually called. This catches "ran out of rounds before finishing" — the worker did the analysis but never called `create_card`, the plan said it should.

**Skip logic** keeps planning from adding latency to simple queries. `needsPlanning()` returns false for messages under 15 words with no complexity keywords (`build`, `create`, `analyze`, `dashboard`, etc.). Simple SQL questions skip the planner entirely.

```ts
// Default: auto-detect via needsPlanning() heuristic
useHarness({ systemPrompt, maxRounds: 10 })

// Always skip (good for simple chatbots)
useHarness({ systemPrompt, maxRounds: 10, planning: false })

// Always plan (good for known-complex workflows)
useHarness({ systemPrompt, maxRounds: 15, planning: true })
```

### The Worker

The worker is a bounded loop. Each iteration:

1. Run Tier-1 compression if the conversation is approaching token limits.
2. POST the full conversation + all tool definitions to `/domo/ai/v1/messages/tools`.
3. If the response contains `TOOL_USE_REQUEST` blocks, execute every tool in parallel via `Promise.all()`, append the results as a `USER` turn, loop.
4. If there are no tool calls, the model has its final answer — return.
5. If the round cap is hit, inject a "summarize what you've learned" message and make one final tool-free call.

**Parallel tool execution** matters more than it sounds. When a model requests three `query_dataset` calls in one round, running them sequentially would triple the wall-clock time. `allowParallelToolCalls: true` is set on every request so the model can batch independent calls, and the harness executes all of them concurrently.

**Tier-1 compression** keeps the context window from growing quadratically. Without it, round 10 carries the raw data from every prior tool call — often thousands of tokens of stale query results the model will never reference again. The strategy: walk the conversation backward, keep the 5 most recent `TOOL_USE_RESULT` payloads verbatim, replace older ones with `[Old tool result cleared]`. Every `ASSISTANT` message and every `TOOL_USE_REQUEST` block survives — the model still sees its own reasoning chain and the parameters it passed to each tool. The raw data from old calls is what gets cleared.

The key insight, borrowed from Claude Code's context management: **the model's own reasoning text is a better fact summary than any regex could produce.** When the model wrote "I'll use dataset ec214aa3 for the revenue query, which showed West at $1.2M," that sentence survives compression. The raw `[{region: "West", revenue: 1200000}, ...]` that it came from gets cleared. The model already captured what it needed in its own words.

**Trace-bus writes** happen automatically on every round — `startRound`, `completeRound`, `recordToolRuns`. If you copy the `chat-debugger` snack alongside this one, you get a full request/response/tool inspector at `⌘⇧E` with no additional wiring.

### The Judge

The judge runs after every worker response. It is heuristic-only — no AI call, just string checks and a set diff. Cost when passing: near zero.

Two layers:

**Layer 1 — Heuristic checks.** Three symptoms of silent failure:
- A tool returned `ERROR:` — the model may have ignored it and given a confident-sounding answer anyway
- Less than 20 characters of prose (after stripping charts and tables) — suspiciously terse
- The response contains "no data", "no results", "empty", or "0 rows" — often means a query ran with wrong filter values

**Layer 2 — Plan-completion check.** When a plan was produced, the judge diffs the tools the worker actually called against the critical write tools in each plan step (`create_card`, `create_app_studio_app`, `create_native_dataflow`, `update_page_layout`, `add_card_to_page`, `share_access`, `share_dataset`). Read tools are excluded — the model may have had the data from a prior round. If a critical write tool was planned but never called, the judge flags it.

**When the judge flags issues**, it builds a rework prompt listing what went wrong and what to do about it. That prompt is injected as a `USER` message into the existing conversation thread — the worker sees its own prior response alongside the correction instructions, with up to 2 additional tool rounds to fix the problem. This is cheaper and more coherent than a separate "review" AI call, because the worker's reasoning context is already present.

The empty-results case is particularly valuable: "Run `SELECT DISTINCT` on the filtered columns to discover actual values, then re-query with correct filters." This automatically handles the **numeric-coded columns trap** — a `Stage` column that contains `1, 2, 3, 4` instead of `Closed Won, Pipeline, Prospect`. The model guesses `Stage = 'Closed Won'`, gets 0 rows, the judge triggers, the model runs `SELECT DISTINCT Stage`, finds the actual values, re-queries correctly.

---

## Quick start

```bash
cp -r pantry/snacks/chatbot-harness src/components/snacks/chatbot-harness
cp -r pantry/snacks/chat-debugger   src/components/snacks/chat-debugger
```

```tsx
// 1. Register your tools (side-effect import triggers register() calls)
import '@/components/snacks/chatbot-harness/tools/index';

// 2. Wire the hook
import { useHarness } from '@/components/snacks/chatbot-harness';

function MyAgent() {
  const { messages, isLoading, send, abort } = useHarness({
    systemPrompt: MY_SYSTEM_PROMPT,
    maxRounds: 10,
  });

  return (
    <div className="flex h-full flex-col">
      <MessageList messages={messages} isLoading={isLoading} />
      <Composer onSend={(t) => void send(t)} disabled={isLoading} onAbort={abort} />
    </div>
  );
}
```

The harness shares the `MessageList` and `Composer` components from `chatbot-tools` — they work unchanged.

---

## Building your system prompt

Use `assembleBlocks()` to build a structured prompt. It returns both the wire string and a `ContextBlock[]` for the chat-debugger panel, so every section is visible and byte-counted in the inspector.

```ts
// src/components/snacks/chatbot-harness/my-system-prompt.ts
import { assembleBlocks, BOUNDARY, SAFETY_CHANNEL } from './system-prompt';

const IDENTITY = `You are a sales analyst for Acme Corp.
Answer questions about the pipeline using query_dataset.
Stop as soon as you have enough data to answer.`;

const RULES = `Date filters: use CURRENT_DATE - INTERVAL '30' DAY.
Do not SELECT * from large tables. Prefer narrow WHERE clauses.
If a query returns 0 rows, try one narrower retry before giving up.`;

const OUTPUT = `Respond in plain prose. No # headers.
Use **bold** for key findings. Keep responses under 1,500 characters.`;

export const { system: MY_SYSTEM_PROMPT, blocks: MY_SYSTEM_BLOCKS } = assembleBlocks([
  { id: 'identity', label: 'Identity', content: IDENTITY },
  { id: 'rules',    label: 'Rules',    content: RULES },
  { id: 'output',   label: 'Output',   content: OUTPUT },
  { id: 'safety',   label: 'Safety',   content: SAFETY_CHANNEL },
]);
```

### The BOUNDARY marker

The `BOUNDARY` constant (`'--- Dynamic context follows ---'`) separates static sections from dynamic ones. Static sections are identical across turns — good candidates for prompt caching. Dynamic sections change per turn (injected plan, scope context, preamble data).

```ts
assembleBlocks([
  { id: 'identity', label: 'Identity',        content: IDENTITY },   // static
  { id: 'rules',    label: 'Rules',           content: RULES },      // static
  { id: 'boundary', label: 'Boundary',        content: BOUNDARY },   // marker
  { id: 'context',  label: 'Dynamic context', content: buildContext(scope) }, // dynamic
]);
```

### Scope-aware factory

For prompts that vary with app state — selection size, active filters, current account — pass `systemPrompt` as a factory function. It is called once per `send()` and stored in a ref, so changing the scope between sends never triggers a re-render:

```ts
systemPrompt: () => assembleBlocks(buildBlocks(currentScope)).system
```

See `loss-reporting-agent/src/components/chat-pane/system-prompt.ts` for a full example with 6 scope branches.

---

## Adding tools

Three things per tool: a **definition** the LLM sees, a **handler** that runs when the model picks the tool, and a **registration** call.

```ts
// src/components/snacks/chatbot-harness/tools/query-dataset.ts
import Domo from 'ryuu.js';
import { register } from '../tool-registry';

register({
  definition: {
    name: 'query_dataset',
    description: 'Run SQL against a manifest-mapped dataset alias. Returns rows as JSON.',
    parameters: {
      type: 'object',
      properties: {
        alias: { type: 'string', description: 'The manifest alias to query.' },
        sql:   { type: 'string', description: 'The SQL query to run.' },
      },
      required: ['alias', 'sql'],
    },
  },
  handler: async ({ alias, sql }) => {
    try {
      const rows = await Domo.post(`/sql/v1/${String(alias)}`, { sql: String(sql) });
      return JSON.stringify(rows);
    } catch (err) {
      return `ERROR: ${err instanceof Error ? err.message : String(err)}`;
    }
  },
});
```

```ts
// src/components/snacks/chatbot-harness/tools/index.ts
import './query-dataset';  // side-effect: calls register()
```

**Handler convention: return errors as strings, don't throw.** A returned `"ERROR: column not found"` is fed back to the model as the tool result — it sees the error and can self-correct (rewrite the SQL, try a different column). An unhandled throw has the same end result but loses the self-correction opportunity on that round.

### Two wiring paths

**Path 1 — iframe (for reads against known datasets)**

The dataset alias is declared in `manifest.json` at design time. The model queries it directly through the app iframe — no Code Engine function, no per-card wiring step, lower latency.

```ts
// Manifest:
// "datasetsMapping": [{ "alias": "deals", "dataSetId": "<uuid>", "fields": [...] }]

const rows = await Domo.post(`/sql/v1/deals`, { sql });
// or for full-table reads:
const rows = await Domo.get(`/data/v1/deals`);
```

Use Path 1 when the dataset UUID is known at design time. It is the right default for the vast majority of chatbot tools.

**Path 2 — Code Engine proxy (for actions, or dynamic dataset access)**

Required when: the tool has side effects (sending email, creating a card, triggering a workflow), or the dataset UUID is resolved at runtime by the model rather than declared upfront.

Deploy the universal `apiProxy` CE function (see `pantry/scaffold/app/template/code-engine/`), add a `packageMapping` entry, then:

```ts
const result = await Domo.codeEngine('apiProxy', {
  method: 'post',
  path: 'api/content/v1/cards',
  body: JSON.stringify(payload),
});
```

One CE function, one manifest entry, any Product API endpoint. See `toolshed/src/services/api-proxy.ts` for the full implementation.

---

## AppDB thread persistence

Pass `initialMessages` to restore a persisted thread on mount. The hook seeds from it in the `useState` initializer — no post-mount patch, no leaked state setter, no timing race:

```ts
const thread = useChatThread<HarnessMessage[]>({
  collection: 'my-chat-thread',
  key: userId ? { userId } : null,
  schemaVersion: 1,
});

const { messages, isLoading, send, abort, reset } = useHarness({
  systemPrompt: MY_SYSTEM_PROMPT,
  initialMessages: thread.isFetched ? (thread.thread?.payload ?? []) : undefined,
});

// Persist whenever an assistant message is appended
const prevRef = useRef(messages);
useEffect(() => {
  const prev = prevRef.current;
  prevRef.current = messages;
  if (messages === prev || isLoading) return;
  if (messages[messages.length - 1]?.role === 'assistant') {
    void thread.save(messages);
  }
}, [messages, isLoading, thread]);
```

**Why `initialMessages` and not a `setMessages` escape hatch:** `useState` initializes once. If you try to patch messages after mount via an exposed setter, you get a window where the hook renders with the greeting, then jumps to the loaded thread — a flash of wrong state. With `initialMessages`, the hook either starts with the loaded thread or starts with the greeting. There is no intermediate state.

The one constraint: `useHarness` must not be called until you know whether there are persisted messages. The cleanest approach is to gate the component on `thread.isFetched` with a loading state, then pass `thread.thread?.payload` as `initialMessages`. See the `useAgent` wrapper pattern in `fanatics-chat/src/agent/index.ts` for the full wiring.

---

## Abort

```tsx
const { send, abort, isLoading } = useHarness(opts);

<button onClick={abort} disabled={!isLoading}>Cancel</button>
```

Each `send()` creates a fresh `AbortController`. Calling `abort()` signals it; the runner checks at every round boundary. Because `Domo.post` doesn't accept a signal, the in-flight HTTP call finishes, but its result is discarded and the loading state clears. Cancellation is near-instant at the next round boundary — typically under a second for most tool calls.

---

## Chat debugger integration

Copy the `chat-debugger` snack alongside this one. The harness writes to the trace bus automatically on every round — `startSession`, `startRound`, `completeRound`, `recordToolRuns`, `endSession`. No wiring needed. Toggle the panel with `⌘⇧E`.

The debugger shows: every AI request (system prompt with labeled sections, full tool list, message history), every response, every tool call with input and result, round timing, and byte counts per context block.

---

## Wire protocol

Every round follows this exact sequence. Knowing it makes the chat-debugger readable and debugging straightforward.

```
Round N:

1. Runner POSTs to /domo/ai/v1/messages/tools:
   {
     model: "domo.domo_ai.domogpt-medium-v2.1",
     system: [{ type: "TEXT", text: "..." }],
     input: [ ...prior messages ],
     tools: [ ...all tool definitions ],
     toolChoice: { type: "AUTO", allowParallelToolCalls: true }
   }

2. Model responds with content blocks:
   { content: [
     { type: "TEXT",             text: "Let me query the pipeline table." },
     { type: "TOOL_USE_REQUEST", name: "query_dataset",
       toolCallId: "tu_abc",     toolInput: { alias: "deals", sql: "SELECT ..." } },
     { type: "TOOL_USE_REQUEST", name: "query_dataset",
       toolCallId: "tu_def",     toolInput: { alias: "accounts", sql: "SELECT ..." } }
   ]}

3. Runner appends ASSISTANT turn, runs both tools in parallel via Promise.all().

4. Runner appends USER turn of TOOL_USE_RESULT blocks:
   { role: "USER", content: [
     { type: "TOOL_USE_RESULT", toolCallId: "tu_abc",
       content: [{ type: "TEXT", text: "[{stage: \"Closed Won\", count: 42}]" }] },
     { type: "TOOL_USE_RESULT", toolCallId: "tu_def",
       content: [{ type: "TEXT", text: "[{name: \"Acme\", arr: 120000}]" }] }
   ]}

5. Loop. Next round, the model sees its own reasoning + tool calls + results.
   When it emits zero TOOL_USE_REQUEST blocks, it has its final answer.
```

There is no `TOOL` role. Tool results are `USER` messages with `TOOL_USE_RESULT` blocks. This is the Domo AI endpoint's wire format, distinct from OpenAI's message-role convention.

---

## Bolt-on patterns

These are used in production but intentionally out of scope for the base snack. Each has a reference implementation to read.

**Skill loading** — add a `load_skill` tool whose handler returns bundled markdown runbooks. The model calls it when it needs domain-specific workflow knowledge (e.g., "how to create a Domo card"). For browser-deployed apps, bundle the markdown at build time with Vite's `?raw` import or esbuild's `{ '.md': 'text' }` loader so there's no filesystem read at runtime. Reference: `consumption-triage-agent/src/agent/tools/`.

**Scope-branching prompts** — build a `systemPrompt` factory with multiple branches keyed on selection size or context type. Each branch has its own identity, strategy, tool guidance, and output format. Reference: `loss-reporting-agent/src/components/chat-pane/system-prompt.ts` (6 branches: single-account, comparative-small, group-medium, aggregate-large, cohort, empty).

**Context budget management** — track byte counts per injected section to prevent the preamble from overwhelming the system prompt. Cap per-report injections at a soft limit and truncate with `…`. Reference: `loss-reporting-agent/src/components/chat-pane/context-builder.ts`.

**Multi-agent deep dive** — topologically-sorted parallel agents with fact handoff between waves and a synthesis call at the end. One unified planner decides single-agent vs. multi-agent in a single AI call. Reference: `toolshed/src/engine/deep-dive-executor.ts` and `agent-docs/building-a-domo-harness.md`.

---

## Files

| File | What it does |
|---|---|
| [`types.ts`](types.ts) | All types: wire, hook, planner, judge, system prompt. Aligned with `chat-debugger/types.ts`. |
| [`runner.ts`](runner.ts) | Bounded worker loop. Tier-1 compression, abort plumbing, trace-bus writes, forced summary turn at round cap. |
| [`planner.ts`](planner.ts) | `needsPlanning()` heuristic. `plan()` — one AI call, no tools, returns `RunPlan \| null`. `formatPlanForWorker()` — formats plan for system prompt injection. |
| [`judge.ts`](judge.ts) | `evaluateResponse()` — two-layer check (heuristics + plan diff). `buildReworkPrompt()` — injects correction into the conversation thread. |
| [`system-prompt.ts`](system-prompt.ts) | `assembleBlocks()` — builds wire string + labeled `ContextBlock[]`. `BOUNDARY` marker. Starter block constants. |
| [`tool-registry.ts`](tool-registry.ts) | `register()` / `getEntry()` / `listDefinitions()`. Module-level Map. |
| [`use-harness.ts`](use-harness.ts) | React hook. Orchestrates planner → worker → judge. Per-send `AbortController`. Ref-stable options. Streaming placeholder bubble. `initialMessages` seeding. |
| [`index.ts`](index.ts) | Barrel export. |
