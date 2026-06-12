# `agent-docs/`

Project-specific documentation that exists **outside the bundle**. Read by Claude Code agents and human contributors; not shipped to Domo at publish time.

## What lives here

- **Design specs** — feature plans, architecture docs, schema references that explain *why* code is the way it is.
- **Research notes** — findings from spikes, third-party API exploration, customer interviews.
- **Anything else** the project's authors want a future agent to read before changing the code.

CE function source lives in [`../code-engine/`](../code-engine/), not here.

## What does NOT live here

- Source code (`src/`)
- Static assets shipped with the app (`public/`)
- Build configuration (root)
- Per-developer Claude Code config (`.claude/` is local-only, gitignored)

## Convention

If a doc explains *how to think about* this codebase, it goes in `agent-docs/`. If it explains *how to use* the deployed app, it goes in the project `README.md`. CLAUDE.md is the index — it points at agent-docs for deep dives.

## Why this directory matters

Without it, design context lives in the heads of the engineers who built the project. When that person leaves the engagement (or when Claude opens the codebase fresh), the *why* is gone — only the *what* remains in the code. `agent-docs/` is the durable record of decisions that aren't obvious from reading the code itself.
