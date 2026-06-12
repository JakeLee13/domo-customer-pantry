# `app/` — the unified Domo Custom App scaffold

The single FDE scaffold. **Vite + React 18 + Tailwind + TypeScript strict**, deployed as a Domo Custom App via `domo app publish` (Go CLI). One copier run, no shape decision, the scaffold tree is the deliverable shape.

## What ships

The scaffold instantiation produces a directory that is **trivially deployable to Domo from day one** — `pnpm install && pnpm publish:domo` lands a hello-world app that proves ryuu.js initializes, the apiProxy CE function is reachable, and the iframe loads correctly.

What's wired up out of the box:

- TypeScript strict + 6 extra flags
- ESLint 9 flat config + Prettier (with `prettier-plugin-tailwindcss`)
- Vitest with one passing test
- Lefthook pre-commit + pre-push
- GitHub Actions CI (typecheck → lint → test → build → validate:manifest)
- `pnpm publish:domo` gate-chain
- `manifest.json` with the universal `apiProxy` packageMapping
- `code-engine/code-engine-functions.js` source for the CE function (uploaded separately to Domo)
- TanStack Query wrapper around `src/lib/api-proxy.ts` for all Product API calls
- Tailwind 3 + design-token CSS custom properties

What's intentionally **empty** (folders exist, content is a single README):

- `notebooks/` — for engagements that ship Python notebooks alongside the app
- `code-engine/` — for engagements that need custom CE functions beyond `apiProxy`
- `agent-docs/` — design specs, research, anything that explains *why*
- `context/` — populated when surveying the customer's instance (reference notes at [`~/work/agent-docs/explore-instance-draft/1-explore-the-instance.md`](../../../agent-docs/explore-instance-draft/1-explore-the-instance.md))

What's **not pre-installed** (canonical-when-needed; document and `pnpm add` on demand):

Recharts, TanStack Table, React Hook Form, Zod, marked + dompurify, date-fns, shadcn/ui, Lucide, Zustand, Redux Toolkit. The scaffold's [CLAUDE.md](template/CLAUDE.md#add-when-needed-not-pre-installed) lists the picks.

## Run via cookbook

This scaffold is invoked by [cookbook `starter` step 2](../../cookbooks/starter/2-app-scaffold.md) for the `_starter-demo`. For a real engagement, run `copier copy` directly — the agent + skills drive the rest. For ad-hoc test runs:

```bash
copier copy pantry/scaffold/app/ /tmp/test-app/
```

## What `_shared/` provides

This scaffold inherits from [`pantry/scaffold/_shared/`](../_shared/) — `tsconfig.base.json`, `eslint.config.base.mjs`, `prettier.config.base.json`, `lefthook.yml`, `.gitignore.base`, `ci.yml.base`, `env.example`, `validate-manifest.mjs`. When those change, instantiate a fresh test project to confirm the scaffold still builds.

## Why one scaffold, not two

Earlier the scaffold branched on `build_tool` (Vite for React, esbuild for the agentic harness). That branch is gone. Reasons:

- Maintaining two stacks doubles the maintenance surface and doubles the cookbook tree.
- The "shape decision" was forced before code got written — usually the wrong moment.
- Adding React to a vanilla-TS scaffold is ~30 minutes; stripping React from a React scaffold is hours. Asymmetric cost.
- The portfolio evidence: gocanvas-formchat (Vite + React + Tailwind) is the modern customer Shape A reference. Rev-radar / inbound-radar are CRA legacy. Toolshed is the only "vanilla TS" project that matters, and it migrates to this scaffold as a follow-up.

When a harness-style engagement comes up (Toolshed-shaped, multi-tool, executor loop), the path is to fork from Toolshed once Toolshed itself has migrated to this scaffold — not to maintain a separate scaffold variant.
