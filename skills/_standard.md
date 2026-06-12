# Pantry Skill Standard

> Status: **stable** as of 2026-05-11. All 9 skills in `pantry/skills/` conform to §1–§3 (file layout, dual-runtime constraint, frontmatter); the §4 graduation gate is the bar for new skills. Reference skills fully graduated through §4 (all 7 criteria including engagement weight and verifier hooks): *(audit pending — most current skills meet 6/7, blocking on §4.1 engagement-citation audit)*.
> Owner: Jake. Updated 2026-05-11.
>
> Mirror of [`pantry/tools/_standard.md`](../tools/_standard.md). Same engineering bar, applied to skills instead of tools. The two documents share idioms — graduation gate, draft-vs-canonical line, opportunistic migration — but the content axes are different because the surface is different. A tool is a function the model invokes; a skill is a recipe the model loads. They fail in different ways and the standard reflects that.

This document is the canonical contract for skills in [`pantry/skills/`](.). It exists for the same reason the tool standard exists: nine skills converged on a working shape by imitation, but no written rule says *which* shape is the shape — so when the next skill (vector DB, groups, PDP, …) gets added, nothing catches drift. The goal is the same Stripe-tier predictability the tool standard targets: a skill author should be able to predict every dimension of a skill from this document, not from reading the previous nine.

## Why a standard, and what it isn't

A skill is a markdown bundle of domain knowledge an agent loads on demand. The agent never sees our directory layout; it sees three things — the **catalog one-liner** (always), the **full body** (after `get_skill_context`), and the **referenced tools** the body teaches. Every other detail is invisible to the model but visible to *us*.

This standard governs the *skill surface*: file shape, frontmatter, body structure, the decisions-vs-facts split, the references/ subdirectory, the graduation gate, and the dual-runtime constraint. It does **not** govern: which tools a skill pairs with (that's the tool's job to surface a useful description), the catalog metadata in [`skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts) (which is harness-side annotation, not part of the skill), or the system-prompt composition logic. Those are separate concerns with separate homes.

## How we got here — what the industry has converged on

Two signals shape this standard. They agree.

**Anthropic's Skills format** ([code.claude.com/docs/en/skills](https://code.claude.com/docs/en/skills)) is the runtime contract. A skill is a directory with a `SKILL.md`, frontmatter required to carry `name` + `description`, body markdown, optional `references/`, `scripts/`, `assets/` subdirectories. Progressive disclosure is the load model: the description is always in context so the model knows the skill exists; the body loads only on activation; resources load only on read. We adopt this format wholesale.

**Agent Skills Specification** ([agentskills.io/specification](https://agentskills.io/specification)) is the open variant. Same shape, slightly more permissive frontmatter, validation tooling. Our skills are byte-compatible with both.

We deliberately **do not** adopt the proprietary `tools:` frontmatter extension introduced in [`domo-product-claude-plugins`](https://github.com/domo-domosapiens/domo-product-claude-plugins) — it's young, not in either spec, and our skills load via two runtimes (Claude Code and esbuild) where unknown frontmatter is at best ignored and at worst breaks. The pairing between a skill and its tool(s) is captured in this README's table and in [`skill-catalog.ts:triggerTools`](../../internal/toolshed/src/context/skill-catalog.ts), not in the skill file.

## 1. File layout

One skill per directory. Directory name is `kebab-case`, mirrors the skill `name`. Layout matches the [Agent Skills spec](https://agentskills.io/specification) — `references/`, `assets/`, `scripts/` are the standard optional subdirectory names.

```
pantry/skills/<skill-id>/
├── SKILL.md           ← required; frontmatter + body
├── references/        ← optional; loaded on demand by file path
│   ├── <subject>.md
│   └── ...
├── assets/            ← optional; templates, JSON the body or a tool consumes
└── scripts/           ← optional; executable helpers (rare for Pantry skills)
```

`pantry/skills/` is the **library shelf**. Consumers (Toolshed, customer harnesses, Claude Code) copy from it; they don't import from it at build time. Each consumer maintains its own working copy and may drift; graduate improvements back into `pantry/skills/` on a deliberate pass (rule of thumb: 3rd reuse across engagements). When you change a skill, change it here first — and accept that the consumer's copy is updated only when someone re-syncs.

A `SKILL.md` has exactly three sections, in this order:

1. **Frontmatter** — the YAML block. See §3.
2. **One-paragraph orientation** — what this skill is for, when the agent should call it. The first ~150 tokens of the body. Treated as a fall-back description when the catalog one-liner isn't enough.
3. **Body** — the recipe. See §5.

There is no other prescribed structure inside the body — markdown sections, tables, code fences as needed. What §5 *does* prescribe is the content axis (decisions, not facts) and the size budget.

## 2. The dual-runtime constraint

This is the hardest constraint and the one most likely to slip. Every SKILL.md feeds two consumers, simultaneously, in two different runtimes:

| Runtime | Loader | When |
|---|---|---|
| **Claude Code on the FDE's laptop** | [`~/work/.claude/skills/`](../../.claude/skills/) symlinks each skill directory in `pantry/skills/` directly; Claude Code discovers SKILL.md by frontmatter | The FDE is authoring a customer dashboard, exploring a Domo instance, debugging a dataflow |
| **Embedded agent via Code Engine proxy** | esbuild text loader inlines each consumer's *own copy* of SKILL.md as a string (e.g. [`internal/toolshed/src/context/skill-loader.ts`](../../internal/toolshed/src/context/skill-loader.ts) imports from toolshed's `src/skills/`); agent calls `get_skill_context("<id>")` at runtime | A shipped Domo app (Toolshed itself, a customer harness app) runs an agent loop against the same Product API |

The Claude Code mount is the only true zero-copy consumer. Embedded-agent consumers maintain their own `src/skills/` (seeded from pantry, drift on purpose); the loader-agnostic rule below applies regardless — the body of a SKILL.md is the same on both runtimes the moment it's synced.

Implications:

- **Skill content is loader-agnostic.** No "in Claude Code, do X; via CE proxy, do Y" branches. The skill describes *the domain*; the loader handles delivery. If you find yourself writing such a branch, the runtime difference belongs in the *tool* (which can do work behind a stable interface), not the skill.
- **Frontmatter is minimal Anthropic-spec.** `name` and `description` only. Do **not** add Claude-Code-specific fields (`paths`, `allowed-tools`, `argument-hint`, `model`, etc.) — those would break or be ignored under esbuild bundling, and they leak runtime concerns into a runtime-agnostic file.
- **Catalog metadata lives outside SKILL.md.** Toolshed-side annotations (`size`, `domain`, `triggerEntities`, `triggerTools`) are part of the harness's catalog ranking, not the skill itself. Keep them in [`skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts). Claude Code doesn't need them; pushing them into frontmatter creates drift between the two consumers.
- **Authoring skills don't go here.** [`internal/toolshed/.claude/skills/`](../../internal/toolshed/.claude/skills/) holds `domo-app` and `domo-gotchas` — those teach the FDE how to *write* Domo app code, and have no runtime equivalent (the agent doesn't write app code at runtime). Keep that split. If a candidate skill exists only to help the FDE in Claude Code, it's an authoring skill and belongs scoped to the project that needs it.

## 3. Frontmatter

```yaml
---
name: <skill-id>
description: <120-char-max one-liner that tells the model when to invoke>
---
```

Two required fields. No others.

**`name`** — kebab-case, matches the directory, lowercase alphanumeric + hyphens, ≤64 chars per [Agent Skills](https://agentskills.io/specification).

**`description`** — 1024-char ceiling per spec, but the practical bar is **~120 chars** because the catalog one-liner ([`skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts)) reuses this text and lives in the system prompt every round. Treat it as a UI for the model:

- **Verb-led** — "Create KPI cards…", "Trace upstream sources…", "Compose HTML email reports…".
- **What the skill teaches**, not what tools it pairs with — the tools surface themselves; the skill exists for the *decisions* between them.
- **Trigger phrasing the model can match** — quote example user phrasings the way a user would phrase them (this is the same rule from the tools standard §3).
- **No "uses get_skill_context" meta-talk.** The model already knows.

**Anti-patterns we've already hit:**
- "Skill for working with cards." — no trigger, no scope, no boundary.
- Restating the body's table of contents.
- Crediting the skill to a runtime ("Claude Code skill for…", "Toolshed skill for…") — same skill, two runtimes; the description must read true in both.

## 4. The graduation gate

A skill earns a place in `pantry/skills/` only after it passes all of these. Until then, it lives in `references/` next to a related skill, or in [`shared/domo-ai-vibe-rules/`](../../shared/domo-ai-vibe-rules/), or as draft notes in `internal/toolshed/agent-docs/`. Promotion is a deliberate act, not a side effect of writing markdown.

| # | Criterion | How to test |
|---|---|---|
| 1 | **Real engagement weight.** Used end-to-end on a customer or internal project, not demo data, not synthetic prompts. | Cite the engagement (`projects/...` link or customer slug). If you can't, it's not graduated. |
| 2 | **Pairs with a graduated tool.** Skill exists *because* a tool needs decision context the tool description can't fit. The paired tool conforms to [`pantry/tools/_standard.md`](../tools/_standard.md) (or is one of the next two on its graduation list). | Look up the tool in `tool-registry.ts`. Confirm it conforms to §1–§7 of the tool standard. |
| 3 | **Verifier hook (write-pairs only).** If the paired tool writes, the tool has a `verify` function in [`tool-registry.ts`](../../internal/toolshed/src/engine/tool-registry.ts). The skill teaches good behavior; the verifier catches the cases where the model failed to learn. | Read the registry entry; confirm `verify` is present and re-fetches/sanity-checks the entity. |
| 4 | **Decisions, not facts.** Body teaches *when* and *why*; raw API references and exhaustive enumerations live in `references/`, not the body. | Diff the body against the paired tool's `description` + `parameters`. If a sentence in the body restates a parameter description, cut it. If a section is a 100-row reference table, move it to `references/`. |
| 5 | **Sized honestly.** The body matches the size declared in [`skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts) (`small` ≤1k tokens, `medium` 1k–3k, `large` 3k–6k). Larger than ~6k means split or move chunks to `references/`. | Token-count the body. If it disagrees with the catalog entry, fix one of them. |
| 6 | **Loader-agnostic content.** No Claude-Code-only frontmatter. No CE-proxy-only language ("when running in Toolshed…"). Both runtimes load it; both audiences read it. | Read the skill assuming you're in Claude Code at `~/work/customers/<x>/`. Read it again assuming you're a Toolshed agent. If anything reads off in either pass, fix it. |
| 7 | **Passes the spec validator.** Frontmatter parses, `name` is kebab-case ≤64 chars and matches the directory, `description` is 1–1024 chars. | Run `skills-ref validate pantry/skills/<id>` ([install](https://github.com/agentskills/agentskills/tree/main/skills-ref): `git clone … && cd skills-ref && uv sync`). Must report no errors. All 9 current skills passed as of 2026-05-11. |

A skill that fails any of these is **draft** — that's a fine state to be in, but the catalog should reflect it. Draft skills go in the table with a `(draft)` suffix, not in the canonical row.

## 5. The body — recipes, not docstrings

The skill body is a recipe. The model reads it once (loaded inline as a tool result), reasons against the user's request, and decides what tool calls to make. The structure that works:

**1. Orientation (≤150 tokens, first paragraph).** What this skill covers, what's *adjacent* but not covered (so the model knows when to call a different skill or no skill). Often the cleanest way to do this is a "When to use" / "When **not** to use" pair.

**2. The workflow.** Numbered or stepwise. The flow the model should follow most of the time. Card-creation's preview-first loop is the canonical example: phase, tool, purpose, safety. If the workflow has gates ("preview is mandatory"), state them as gates, not suggestions — the agent matches imperatives more reliably than tone.

**3. The decisions.** The forks where the model has to choose. Chart-type selection, recipient resolution (`to` vs `groupId`), Magic ETL native tile vs SQL action. Show the criteria (table, decision tree, examples). This is the ≥1k-token chunk that justifies the skill's existence.

**4. The gotchas.** The known-bad-payload patterns the API accepts silently. `conditionalFormats: {}` not `[]`. Override values must be strings. Stringly-typed JSON shapes that need a specific encoding. **One bullet per gotcha.** No long prose explanations — the model has read them.

**5. Cross-references** to `references/` for the long tail (full chart-type catalog, full chart-extras schema, full email-component palette). The body says "for the exhaustive list, see `references/<file>.md`"; the references file is what the model reads when asked something specific.

**What does *not* belong in the body:**
- API endpoint paths, HTTP methods, auth headers — those are tool-handler concerns.
- Per-parameter type signatures — that's the tool's `parameters` schema.
- "Why this matters" preambles longer than two sentences — get to the decisions.
- Marketing-tone framing — this is read by a model, not pitched at a customer.

## 6. The `references/` subdirectory

Long-tail content the body cites but doesn't inline. Loaded by tools (e.g. `web_fetch` against a relative path inside the skill's `references/`) or read on demand by Claude Code.

Example:
- `email-style-guide/references/components.md` — full component palette; body teaches the 5 variant scaffolds.

The generated-from-registry pattern (a script mirrors a Domo product surface — chart types, tile schemas — into a `references/` file checked into the skill) used to live in pantry's card and ETL skills. Those graduated upstream to the `domo-product` plugin's `domo:card-kpi` and `domo:dataflow-build-and-edit` skills. Pantry skills today are FDE-differentiated and don't currently consume a generated registry; the pattern remains valid if a future pantry skill needs it.

Conventions:
- One subject per file. Markdown.
- Generated files declare their generator at the top: `<!-- Generated from <source> on <date> by <script>. Do not edit by hand. -->`.
- Hand-curated files declare their last-verified date the way SKILL.md bodies do.
- The body of SKILL.md links to references with relative paths so both runtimes resolve them: `[full catalog](references/chart-types-full.md)`.

## 7. Catalog registration

Every graduated skill is registered in **two** places, both in the toolshed:

1. [`skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts) — `SkillEntry` with `id`, `description` (≤120 chars), `domain`, `triggerEntities`, `triggerTools`, `size`. The system prompt lists the catalog every round; this is what gets the agent to load the skill at the right time.
2. [`skill-loader.ts`](../../internal/toolshed/src/context/skill-loader.ts) — import + `SKILL_CONTENT` map entry. esbuild's text loader inlines the SKILL.md at build time.

The Claude Code consumer (the symlink mount at `~/work/.claude/skills/`) discovers the skill from frontmatter alone — no registration step. That asymmetry is intentional: Toolshed is a curated harness with explicit registration; Claude Code is a development surface with discovery.

When adding a skill, both registrations land in the same change as the SKILL.md. A skill that exists in `pantry/skills/` but isn't in the catalog is dead code — Toolshed will never load it, even though Claude Code might.

## 8. Adding a new skill — the order of operations

1. **Confirm the gate (§4).** If this is the first time a tool needs decision context that won't fit in its description, you have a candidate. Otherwise it's a tool description improvement, not a new skill.
2. **Write the SKILL.md.** Frontmatter + orientation + workflow + decisions + gotchas + cross-refs.
3. **Move long-tail content to `references/`.** First pass usually has too much in the body.
4. **Pair with a graduated tool.** If the tool isn't graduated, the skill is draft.
5. **Register in `skill-catalog.ts` and `skill-loader.ts`.**
6. **Update [`pantry/skills/README.md`](README.md)** — the table is the human-readable index.
7. **Audit pass.** Read it cold. Does it teach decisions or facts? Does it read true in both runtimes? Is the size honest?

## 9. Migration of existing skills

Same posture as the tools standard: opportunistic migration, not a big-bang sweep. The audit in [`agent-docs/skill-audit.md`](../../internal/toolshed/agent-docs/skill-audit.md) (forthcoming) records each of the existing 9's status against §4. Outcomes per skill:

- **Graduated** — the SKILL.md and its tool pairing meet all six criteria. Keep using; no action.
- **Draft** — fails one or more criteria. Stays in `pantry/skills/` but the catalog shows `(draft)` and the table notes the blockers. Migration happens when the next engagement uses it and the gap matters.
- **Demote** — fails so many criteria that the skill is misleading the model more than helping. Move to `references/` of an adjacent skill, or to `shared/domo-ai-vibe-rules/`, or delete.

The expected outcome of the first audit: most of the 9 are graduated, one or two need `references/` extraction (e.g. email-style-guide's component palette, react-best-practices' vendored rule bodies), zero get demoted. If more than three are draft, the gate (§4) is too tight; revisit.

## 10. Open questions / explicit non-decisions

- **Plugin packaging.** Could publish `pantry/skills/` as a Claude Code plugin via [`marketplace.json`](https://docs.anthropic.com/en/docs/claude-code/plugin-marketplaces). Deferred — distribution is currently internal-only; plugin packaging is a year-2 concern when other Domo FDEs want one-command install.
- **Schema-registry dependency (resolved upstream).** [`domo-schema-registry`](https://github.com/domo-domosapiens/domo-schema-registry) is upstream of Domo card-type catalogs and similar product schemas. Pantry no longer consumes it directly — the `domo-product` plugin's `domo:card-kpi` and ETL skills own that integration. Left here as a marker: if a future pantry skill needs to mirror a Domo product surface, this is the upstream to read from (pure-consumer posture; we don't request schemas or contribute).
- **Cross-skill references.** A skill body referencing another skill's content (e.g. send-email-report referencing email-style-guide for digest layouts, or page-app-analysis referencing data-lineage for trace-the-card flows). Today: don't — each skill stands alone; if both are needed, the model loads both. Revisit when the duplication cost becomes real.
- **Versioning.** Skills are unversioned. When a SKILL.md changes incompatibly with a downstream consumer (a customer harness has bundled v1 and assumes v1 chart types still work), today the answer is "rebuild the harness." A `version:` frontmatter field is the obvious extension; deferred until we feel the pain.

## References

- Anthropic, *Skills (Claude Code)* — [https://code.claude.com/docs/en/skills](https://code.claude.com/docs/en/skills)
- Agent Skills Specification — [https://agentskills.io/specification](https://agentskills.io/specification)
- Pantry tool standard — [`pantry/tools/_standard.md`](../tools/_standard.md)
- Toolshed skill loader — [`internal/toolshed/src/context/skill-loader.ts`](../../internal/toolshed/src/context/skill-loader.ts)
- Toolshed skill catalog — [`internal/toolshed/src/context/skill-catalog.ts`](../../internal/toolshed/src/context/skill-catalog.ts)
- Domo schema registry — [https://github.com/domo-domosapiens/domo-schema-registry](https://github.com/domo-domosapiens/domo-schema-registry)
- Domo AI vibe rules (community fallback) — [`shared/domo-ai-vibe-rules/`](../../shared/domo-ai-vibe-rules/)
