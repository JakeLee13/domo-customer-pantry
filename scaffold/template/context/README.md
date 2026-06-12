# `context/` — engagement context

This folder holds the **situational-awareness map** of the customer's Domo instance — what data they have, what dashboards exist, who shares what. Reference templates for the instance survey live at [`~/work/agent-docs/explore-instance-draft/1-explore-the-instance.md`](../../../agent-docs/explore-instance-draft/1-explore-the-instance.md).

## File contract

Fixed file names so any agent (Claude Code locally, embedded harness via CE proxy) knows what to read on cold pickup. Section templates for each file live in the explore-instance-draft reference.

| File | What it covers |
|---|---|
| `README.md` | Engagement brief — customer decision, scope, open questions |
| `instance-overview.md` | Counts (datasets/dataflows/pages/apps/users), notable entities |
| `datasets.md` | Top datasets, schemas, sample queries, impact analysis |
| `cards.md` | Pages + cards, KPI definitions, layouts |
| `dataflows.md` | Inventory, execution history, transformation logic upstream |
| `users.md` | Headcount, power users, groups, identity |
| `ai-services.md` | Available models, Recall, embeddings |
| `automation.md` | Existing notebooks (only if the engagement involves Python on Domo Automation) |
| `raw/` | **Gitignored.** CSV exports, PII fixtures, screenshots — never committed |

## Posture

This folder is the *durable memory* of the engagement. When you (or a future agent) come back to this project after weeks away, you read `context/` first. It is not optional documentation — it is what makes the engagement portable.

## Why each file has an `## Observations` section

Every file should include an `## Observations` section, even when nothing's surprising ("nothing surprising; instance is well-organized"). That field catches the things-that-bite-later — stale datasets owned by ex-employees, cards built on broken beast modes, users with admin access who shouldn't have it.
