# {{project_name}}

{{description}}

Built from the unified [`pantry/scaffold/app/`](../../pantry/scaffold/app/) scaffold — **Vite + React 18 + Tailwind + TypeScript strict**, deployed as a Domo Custom App via `domo app publish` (Go CLI). See [cookbook `starter/3-publish-to-domo.md`](../../pantry/cookbooks/starter/3-publish-to-domo.md) for the publish flow.

## Prerequisites (one-time, system-wide)

If you haven't already done these on this machine, walk
[`pantry/cookbooks/starter/`](../../pantry/cookbooks/starter/). Two
specifically need to be in place before `pnpm publish:domo` will work:

1. **Go-based `domo` CLI** (replaces the legacy Node-based Ryuu CLI):
   ```bash
   curl -fsSL https://app.domo.com/domo-cli/install.sh | bash
   ```
   Full guide: [`pantry/agent-docs/what-is-the-domo-go-cli.md`](../../pantry/agent-docs/what-is-the-domo-go-cli.md).
2. **Claude Code `domo@domo-product` plugin** (gives this project all
   Domo MCP servers + `domo:*` skills): `/plugin marketplace add domo-domosapiens/domo-product-claude-plugins`
   then `/plugin` → install. Full guide: [`pantry/agent-docs/what-is-mcp-and-the-domo-plugin.md`](../../pantry/agent-docs/what-is-mcp-and-the-domo-plugin.md).

## Quick start

```bash
pnpm install
cp .env.example .env                 # fill in DOMO_INSTANCE + DOMO_DEVELOPER_TOKEN

# Bootstrap (one-time per project — seeds manifest.id so the dev proxy can resolve):
domo auth login <instance>.domo.com --browser   # browser OAuth (recommended)
pnpm publish:domo                    # runs full gate chain + first publish; the Go CLI writes
                                     # the generated design id back to public/manifest.json
                                     # (see cookbook starter/3-publish-to-domo.md)

pnpm dev                             # Vite at :5173. ryuu-proxy middleware proxies real Domo data via
                                     # your domo auth login session. TS + ESLint errors overlay in browser.
```

From then on: edit, save, `pnpm dev` shows real data, push to `main` to deploy via CI (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)). No more publish-per-change cycle.

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Vite dev server at :5173 with HMR + ryuu-proxy real-data middleware + in-browser TS/ESLint overlay |
| `pnpm build` | Production build → `dist/` (chunked ESM with vendor split) |
| `pnpm preview` | Serve the built `dist/` locally |
| `pnpm typecheck` | `tsc --noEmit` (strict + 6 flags) |
| `pnpm lint` | `eslint .` against the flat config |
| `pnpm format` | `prettier --write .` |
| `pnpm test` | Vitest run (one-shot for CI) |
| `pnpm test:watch` | Vitest watch mode |
| `pnpm validate:manifest` | Pre-publish manifest validator |
| `pnpm publish:domo` | typecheck → lint → test → build → manifest validate → `cd dist && domo app publish` (Go CLI; bootstrap + emergency path; default is CI deploy on push to main) |

## Project structure

```
{{project_slug}}/
├── public/
│   ├── manifest.json       ← Domo app metadata (id, packageMapping, manifest.ignore)
│   └── thumbnail.png       ← shows in Domo's app store
├── src/
│   ├── main.tsx            ← React entry, mounts <App /> in QueryClientProvider
│   ├── App.tsx             ← top-level component (six-card explainer; wipe on first feature)
│   ├── lib/
│   │   ├── api-proxy.ts    ← shim over Domo.codeEngine('apiProxy', ...) for import-surface stability
│   │   └── query-client.ts ← TanStack Query configuration
│   └── styles/globals.css  ← Tailwind base + design-token CSS custom properties
├── setupProxy.ts           ← @domoinc/ryuu-proxy Vite middleware (dev-only; uses `domo auth login` session)
├── scripts/
│   └── validate-manifest.mjs
├── agent-docs/             ← project-specific design docs (not bundled)
│   └── code-engine-functions.js  ← source of apiProxy CE function (uploaded separately)
├── notebooks/              ← empty by default; Python notebooks for Domo Automation
├── code-engine/            ← empty by default; custom CE functions beyond apiProxy
└── context/                ← engagement context (cookbook 2-project step 1 fills in)
```

## Architecture

A lean **Vite + React + Tailwind** app. Ships with TanStack Query for server-state caching, no Redux, no Router beyond what hello-world needs — a project on day 1 isn't a project on day 30, and we'd rather add than strip.

When the app grows beyond a single view:

- **Adding routes** — `pnpm add react-router-dom`, wrap `<App />` in `<HashRouter>` (path routing doesn't work inside Domo's iframe)
- **Cross-component state** — first try lifting it into the closest common ancestor with `useState`; reach for Zustand at ~3 components, RTK only when state machines justify it
- **Charts** — `pnpm add recharts`; RevRadar's chart components are a strong reference if a similar shape is needed
- **Forms** — `pnpm add react-hook-form zod`; one schema validates the form *and* parses the API response

Every Product API call goes through a single `apiProxy` Code Engine function (declared in `manifest.json`'s `packageMapping`). One CE function, any of Domo's 1,290+ Product API endpoints. See [`code-engine/README.md`](code-engine/README.md) for the full pattern.

## Engineering bar

This scaffold ships the 10 commitments wired up from line 1 (config files below are the canonical source of truth):

- TypeScript strict + 6 extra flags ([tsconfig.json](tsconfig.json))
- ESLint 9 flat config — correctness + type-checked rules ([eslint.config.mjs](eslint.config.mjs))
- Prettier with `prettier-plugin-tailwindcss` ([.prettierrc.json](.prettierrc.json))
- Vitest with one passing test ([src/App.test.tsx](src/App.test.tsx))
- Lefthook pre-commit + pre-push ([lefthook.yml](lefthook.yml))
- GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) — `gates` job on every PR, `deploy` job on push to `main` (via `DomoApps/domoapps-publish-action@v3`)
- `pnpm publish:domo` runs all gates + manifest validation before deploy
- `vite-plugin-checker` surfaces TS + ESLint errors in the browser during `pnpm dev` so the same rules CI enforces also feedback during local edit

CI failures block merge. `publish:domo` failures block deploy. Repo secrets `DOMO_ACCESS_TOKEN` + `DOMO_INSTANCE` drive the CI deploy. The bar is enforced in code, not policy.

## The Vite config is load-bearing

Three settings in [`vite.config.ts`](vite.config.ts) are non-default and required for the bundle to land in Domo's iframe correctly:

1. **`build.rollupOptions.output` — chunked ESM with `manualChunks` vendor split.** React + react-dom go in `vendor`; `@reduxjs/toolkit` + `react-redux` in `redux`; app code in `index`. All three are content-hashed (`assets/[name]-[hash].js`) so vendor chunks cache across deploys — code-only re-publishes re-download ~5 KB instead of the full ~230 KB. This matches the DomoApps official template; see alignment.md §4 for why pantry's earlier IIFE shape was dropped.
2. **`define: { 'process.env.NODE_ENV': ..., 'process.env': '{}' }`** — `@domoinc/toolkit` and `ryuu.js` reference `process.env` at build time. Without these defines, the bundle crashes with `ReferenceError: process is not defined`. The `NODE_ENV` define separately ensures React ships the production bundle (~40 KB savings).
3. **`base: './'`** — Domo serves the bundle from a UUID-based path inside the iframe; asset URLs must be relative.

If you ever fork this scaffold, do not change those three.

## Customer context

{% if customer %}**Customer:** {{customer}}{% else %}_Set `customer:` in copier-answers.yml to populate this section._{% endif %}

See [CLAUDE.md](CLAUDE.md) for stack details, invariants, and per-customer gotchas. The engagement-level [context/](context/) folder (cookbook `2-project` step 1) holds the instance survey: datasets, cards, dataflows, users, AI services.
