# {{project_name}} — Per-Engagement Claude Code Config

This `.claude/` directory holds the **engagement-specific** Claude Code config:

- `.claude/skills/` — markdown skills scoped to this engagement
- `.claude/CLAUDE.md` — this file (engagement-specific Claude instructions, layered on top of the workspace and project READMEs)

## Skill loading order

Claude Code reads skills in priority order:

1. **`.claude/skills/`** (this directory) — most specific, engagement-only
2. The user-level `~/.claude/skills/` (your personal additions)
3. The team's canonical `pantry/skills/` — mirrored to `~/work/.claude/skills/` for session discovery

Edit team-canonical skills in `pantry/skills/<id>/SKILL.md`, not here. This directory is for skills that *only* apply to {% if customer %}{{customer}}{% else %}this engagement{% endif %}.

## Adding an engagement-specific skill

When you discover a pattern that applies *only* to this engagement (e.g. a beast mode that only makes sense in their data model, a quirk in their auth flow):

1. Create `.claude/skills/<topic>/SKILL.md` here.
2. Document the pattern with concrete examples grounded in their setup.
3. Don't push this skill to `pantry/skills/` unless it generalizes — most won't.

If a skill becomes broadly useful across engagements, propose lifting it: open a PR against `pantry/skills/` with the skill, plus a one-paragraph rationale for why it's general.

## What lives in `~/.claude/` vs. here

`~/.claude/` is your personal config (status line, keybindings, personal slash commands). Don't mirror it here.

This directory is engagement-scoped. When the engagement ends, this directory goes with it.
