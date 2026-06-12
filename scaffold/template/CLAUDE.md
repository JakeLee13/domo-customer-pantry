# {{project_name}} — Agent Context

A Domo Custom App: **Vite 6 + React 18 + Tailwind 3 + shadcn/ui + TypeScript strict + RTK + TanStack Query**, deployed via `pnpm publish:domo` (Go CLI) from `dist/`.

## Stack (locked)

| Concern | Choice |
|---|---|
| Language | TypeScript 5.6+ (strict) |
| Build | Vite 6 → `dist/` (chunked ESM, vendor split) |
| Framework | React 18.3 |
| Styling | Tailwind 3 + shadcn/ui. MUI / Ant / Chakra blocked by ESLint. |
| Routing | React Router (HashRouter — iframe) |
| Client state | Redux Toolkit, store at `src/reducers/` |
| Async remote state | TanStack Query wraps every Domo platform read |
| Domo SDK | `ryuu.js` v6 + `@domoinc/toolkit` |
| Dev server | Vite + `@domoinc/ryuu-proxy` middleware |
| Domo CLI | Go binary — `domo app publish`, `domo auth login --browser` |
| Package mgr | pnpm 10 |

## "Who owns this data?" — pick one

| Shape | Use |
|---|---|
| Local to one component | `useState` |
| Shared across components | Redux Toolkit (`src/reducers/`) |
| From Domo (datasets, AppDB, CE, AI) | TanStack Query (`src/lib/query-client.ts`) |

## Picking the right Domo client

| Need | Use |
|---|---|
| Dataset rows | `Domo.get('/data/v1/<alias>?fields=…')` in a TanStack query |
| AppDB state | `@domoinc/toolkit` → `AppDBClient.DocumentsClient` |
| Product API call from iframe | `Domo.codeEngine('apiProxy', input)` — shim at `src/lib/api-proxy.ts` |
| AI service | `@domoinc/toolkit` → `AIClient.text_to_sql`, `AIClient.generate_text` |

## Add when needed (not pre-installed)

Charts → Recharts | Tables → TanStack Table | Forms → React Hook Form | Validation → Zod | Dates → date-fns

Already here: shadcn primitives in `src/components/ui/`, `lucide-react`, `cn()` at `src/lib/utils.ts`.

## Read on cold pickup

1. `src/App.tsx` — landing page (wipe when you build feature 1)
2. `src/lib/api-proxy.ts` — how Product API calls route through Code Engine
3. `public/manifest.json` — app wiring: id, proxyId, datasetsMapping, packageMapping
4. `setupProxy.js` — local dev proxy config

## Invariants

1. **Every Product API call goes through `apiProxy`** declared in `manifest.packageMapping`. Direct CORS from iframe is blocked.
2. **`.env` is never published.** `manifest.ignore` covers it — verified by `pnpm validate:manifest`.
3. **`dist/` is build output.** Vite overwrites it on every build. Publish runs from `dist/`.
4. **Wire CE functions per-card.** After publish, open the card → settings → wiring → select the `apiProxy` Code Engine package.
5. **`manifest.json` `id` and `proxyId` are auto-seeded.** `pnpm publish:domo` writes `id`; the card-create curl writes `proxyId`. Both are required for local dev.

## Key files

- `src/lib/api-proxy.ts` — single Code Engine proxy for Product API calls
- `public/manifest.json` — app metadata and wiring (load-bearing)
- `code-engine/code-engine-functions.js` — apiProxy CE source (not bundled)
- `vite.config.ts` — build config
- `scripts/publish.sh` — publish wrapper (finds Go CLI, syncs design id)
