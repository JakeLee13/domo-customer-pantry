# chat-debugger

Dev-mode panel for inspecting the live model-facing context in any Domo chat app.

Slides in from the right edge. Three columns: **building blocks → rounds narrative → wire JSON**. Toggle with `⌘⇧E` / `Ctrl+Shift+E`, or add `?explorer=1` to the URL to open on load.

Extracted from `internal/loss-reporting-agent-v2`. Zero host-specific coupling — no Domo types, no app scope shapes, nothing from loss-reporting.

---

## What it shows

| Column | Content |
|---|---|
| **1 — Blocks** | Branch label, system prompt decomposed into named blocks, user-turn preamble decomposed into blocks, tools list. Click any block to select it. |
| **2 — Rounds** | Live trace of the tool loop: one card per round with byte/token counts, duration, tool runs executed between rounds. Click a round to load its JSON into column 3. |
| **3 — JSON** | Two modes: **Predicted next** (live preview of the next round's POST body, with click-to-highlight for block selection) and **Recorded** (the literal POST + RESPONSE from a live round). |

Token estimates use the `bytes / 4` approximation. Byte counts are exact UTF-8.

---

## Installation

Dependencies (already in the pantry scaffold):

```
clsx  tailwind-merge  react
```

Tailwind CSS tokens used by the panel (`gray-bg1`, `gray-bg2`, `gray-border1`, etc.) are defined in the pantry scaffold's `globals.css`. If you're bringing this into a non-pantry project, add those tokens or substitute your own.

---

## Wiring (3 steps)

### 1. Build a `ChatContextSpec` from your state

Write a `use-context-spec.ts` adapter hook. It computes a `ChatContextSpec` from your live scope/filter state. The panel reads it and renders — it knows nothing about what's inside.

```ts
// your-app/use-context-spec.ts
import { useMemo } from 'react';
import { byteLength } from 'pantry/snacks/chat-debugger';
import type { ChatContextSpec, ContextBlock } from 'pantry/snacks/chat-debugger';

export function useContextSpec({ systemPrompt, preamble, tools }): ChatContextSpec {
  return useMemo(() => ({
    branch: { id: 'main', label: 'Main' },
    scopeLabel: 'All accounts',
    system: {
      id: 'system',
      label: 'System prompt',
      blocks: [
        {
          id: 'system.main',
          label: 'System',
          content: systemPrompt,
          bytes: byteLength(systemPrompt),
        },
      ],
    },
    preamble: {
      id: 'preamble',
      label: 'User-turn preamble',
      blocks: preamble.map((p, i) => ({
        id: `preamble.${i.toString()}`,
        label: p.label,
        content: p.content,
        bytes: byteLength(p.content),
      })),
    },
    tools: tools.map((t) => ({ name: t.name, description: t.description })),
  }), [systemPrompt, preamble, tools]);
}
```

For the optional `request` field (enables column 3 predicted-mode highlighting), see `request-preview.ts` in `internal/loss-reporting-agent-v2` for the reference implementation.

### 2. Wire the chat hook to the trace bus

Import the write API from the snack and call it from inside your tool loop:

```ts
import {
  startSession,
  startRound,
  completeRound,
  recordToolRuns,
  failRound,
  endSession,
} from 'pantry/snacks/chat-debugger';

// Inside your send() function:
startSession();
try {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    startRound({ index: round, request: payload });
    const response = await Domo.post('/domo/ai/v1/messages/tools', payload);
    completeRound({ index: round, response });

    // after executing tool handlers:
    recordToolRuns({ index: round, runs: toolResults });
  }
  endSession({ finalText: assistantText });
} catch (err) {
  endSession({ error: String(err) });
}
```

The trace bus is a module singleton — no React context threading needed.

### 3. Render the panel

```tsx
import {
  ContextExplorer,
  useContextExplorer,
} from 'pantry/snacks/chat-debugger';

function App() {
  const explorer = useContextExplorer();      // toggle state + ⌘⇧E keybind
  const spec = useContextSpec({ ... });       // your adapter from step 1

  return (
    <>
      <YourLayout />
      <ContextExplorer
        spec={spec}
        isOpen={explorer.isOpen}
        isMinimized={explorer.isMinimized}
        onClose={explorer.close}
        onMinimize={explorer.minimize}
        onRestore={explorer.restore}
      />
    </>
  );
}
```

---

## API

### `<ContextExplorer />`

| Prop | Type | Required | Description |
|---|---|---|---|
| `spec` | `ChatContextSpec \| null` | Yes | The context spec from your adapter. `null` shows an empty state. |
| `isOpen` | `boolean` | Yes | Whether the panel is visible. |
| `isMinimized` | `boolean` | No | Collapse to a 32px vertical strip. |
| `onClose` | `() => void` | Yes | Called when ESC is pressed or Close is clicked. |
| `onMinimize` | `() => void` | No | Called when Minimize is clicked. If omitted, the button isn't rendered. |
| `onRestore` | `() => void` | No | Called when the minimized strip is clicked. |

### `useContextExplorer()`

Returns `{ isOpen, isMinimized, open, close, toggle, minimize, restore }`. Wires `⌘⇧E` / `Ctrl+Shift+E` automatically.

### Trace bus write API

| Function | When to call |
|---|---|
| `startSession()` | Before the first POST of a new send. Returns the session ID. |
| `startRound({ index, request })` | Before each POST in the tool loop. |
| `completeRound({ index, response })` | After a successful POST. |
| `recordToolRuns({ index, runs })` | After executing tool handlers for a round. |
| `failRound({ index, error })` | When a POST throws. |
| `endSession({ finalText?, error? })` | After the loop returns (or throws). |

### `ChatContextSpec`

```ts
interface ChatContextSpec {
  branch: { id: string; label: string; source?: string };
  scopeLabel: string;
  system: ContextSection;    // { id, label, blocks: ContextBlock[] }
  preamble: ContextSection;
  tools: ContextToolDef[];   // { name, description, parametersHint? }
  request?: RequestPreview;  // optional — enables column 3 JSON highlight
}

interface ContextBlock {
  id: string;       // stable, e.g. 'system.role'
  label: string;
  content: string;  // the literal text the model sees
  bytes: number;    // UTF-8 byte count (use byteLength() from this snack)
  source?: string;  // optional 'file:line' reference
  truncated?: boolean;
  meta?: string;    // small caption, e.g. 'cap 8,000 B'
}
```

---

## What it doesn't do

- No editing — view only. Use Claude Code side-by-side and edit source.
- No snapshots or A/B diff — mirrors live state only.
- No history — shows the current turn's context, not past turns.
- No production gate — wrap in `{import.meta.env.DEV && <ContextExplorer ... />}` to exclude from prod bundles.
