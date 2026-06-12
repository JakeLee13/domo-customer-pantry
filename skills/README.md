# `pantry/skills/` — FDE-differentiated skill library

Skills here follow the [Agent Skills spec](https://agentskills.io/specification) — one directory per skill, a `SKILL.md` with `name` + `description` frontmatter, optional `references/` / `assets/` / `scripts/` subdirectories. See [`_standard.md`](_standard.md) for the Pantry-specific layer on top (graduation gate, dual-runtime constraint, ~120-char description ceiling).

For the conceptual frame — what a skill is, how it differs from a tool, why both exist — see [`../README.md` → Vocabulary: tools vs. skills](../README.md#vocabulary-tools-vs-skills).

## What lives here vs. the `domo-product` plugin

Domo **product** skills (cards, dataflows, datasets, app studio, code engine, the `domo` CLI) are owned by the official [`domo-product` plugin](https://github.com/domo-domosapiens/domo-product-claude-plugins) and load into Claude Code under the `domo:*` namespace. Don't duplicate them here.

Pantry skills are the **FDE-differentiated** layer: things the product plugin doesn't cover, or where our customer-engagement use case is meaningfully different (smart-sql profiling, classic-page management, data-lineage tracing, share-bulk operations, email design system, React frontend guidance).

## The skills

| Skill | What it teaches | Paired tool(s) |
|---|---|---|
| [`smart-sql`](smart-sql/SKILL.md) | Profile a dataset (distribution, cardinality, nulls, sentinels) before writing SQL | `eda` (planned), `query_dataset` |
| [`page-app-analysis`](page-app-analysis/SKILL.md) | Classic page card positioning, render interpretation | `analyze_page`, `add_card_to_page`, `remove_card_from_page` |
| [`data-lineage`](data-lineage/SKILL.md) | Upstream sources + downstream consumers | `trace_data_lineage` |
| [`sharing`](sharing/SKILL.md) | Bulk sharing with users/groups | `share_dataset`, `share_access`, `get_access_list` |
| [`send-email-report`](send-email-report/SKILL.md) | When/how to send: recipients, confirmation preview, compose patterns | `send_email` |
| [`email-style-guide`](email-style-guide/SKILL.md) | HTML email design system, 5 variant scaffolds | `send_email` |
| [`react-best-practices`](react-best-practices/SKILL.md) | React + Next.js performance patterns from Vercel Engineering | — (frontend authoring) |
| [`composition-patterns`](composition-patterns/SKILL.md) | React composition: compound components, render props, context | — (frontend authoring) |
| [`web-design-guidelines`](web-design-guidelines/SKILL.md) | UI / accessibility / UX review against modern best practices | — (frontend review) |

## Canonical source — the library shelf

`pantry/skills/` is the **shelf**, not a build-time dependency. Consumers copy from it; consumers do not import from it at runtime.

- **Toolshed** seeded its `internal/toolshed/src/skills/` from here (older snapshot — includes the now-removed Domo product skills) and tweaks freely for its own needs. Improvements that should benefit other projects graduate back into `pantry/skills/` (rule of thumb: 3rd reuse across engagements). See [workspace `CLAUDE.md`](../../CLAUDE.md) for the full library/consumer framing.
- **Claude Code** on your laptop discovers these via `~/work/.claude/skills/` symlinks. Edits to a skill here take effect immediately for any Claude Code session under `~/work/`.
- **Engagement repos** copy the skills they need into their own `src/` at scaffold time. The copy drifts on purpose — engagement-specific tweaks belong in the engagement.

When you change a skill, change it here first. Graduate the change *into* pantry on the consumer's next pass; don't edit the consumer's copy and expect it to flow back.

## Curation principle

Curated, not exhaustive. A skill earns a spot in `pantry/skills/` only after a real tool needs it in production, or it provides differentiated FDE guidance the product plugin doesn't cover. The bar is "we shipped this and it worked," not "Domo has this feature documented somewhere." Formal graduation checklist lives in [`_standard.md`](_standard.md) §4.

## Three skill libraries — what's where, and why

The Domo skill ecosystem now has three layers, each serving a different audience. Cross-link, don't merge:

| Library | Layer | Audience | When to consult |
|---|---|---|---|
| [`domo-product` plugin](https://github.com/domo-domosapiens/domo-product-claude-plugins) (loaded as `domo:*`) | **Canonical product surface** — cards, dataflows, datasets, app studio, code engine, CLI | You (Claude Code) operating Domo entities | Default for any Domo product operation |
| [`pantry/skills/`](.) (this folder) | **FDE-differentiated** — profiling, lineage, classic pages, sharing, email, React frontend | You (Claude Code) and the embedded agent (Toolshed/customer harness via CE proxy) | When the product plugin doesn't cover the case, or our FDE workflow is meaningfully different |
| [`shared/domo-ai-vibe-rules/`](../../shared/domo-ai-vibe-rules/) ([upstream](https://github.com/stahura/domo-ai-vibe-rules)) | **Broad community library** — 51 skills covering full App Framework | You, when working on app authoring outside what the plugin covers | Custom apps, embedding, connectors, themes, AppDB — anywhere `pantry/` and `domo:*` don't have it yet |

Harvest from `domo-ai-vibe-rules/` into `pantry/skills/` *only* when a real tool gets built that needs the knowledge. Otherwise it stays where it is.

## Adding a new skill

See [`_standard.md`](_standard.md) §8 for the full order of operations. Short version:

1. Confirm the graduation gate ([`_standard.md`](_standard.md) §4)
2. Confirm it's not already covered by the `domo-product` plugin or vibe-rules
3. Create `pantry/skills/<skill-id>/SKILL.md` with `name` + `description` frontmatter
4. Move long-tail content into `references/` or `assets/`
5. Register in [`skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts) and [`skill-loader.ts`](../../internal/toolshed/src/context/skill-loader.ts) (in toolshed — that's the consumer)
6. Update the table in this README
