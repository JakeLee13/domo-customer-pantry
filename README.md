# Domo Customer Pantry

Get from zero to a **live Domo app in under 10 minutes** with Claude Code.

This repo gives you:
- A React + Vite + Tailwind scaffold pre-wired for Domo
- 5 Domo MCP servers for Claude Code (search, SQL, dataflows, Code Engine, App Studio)
- Agent skills (Domo vibe-rules, smart-sql, data-lineage, sharing, and more)
- Copy-and-tweak UI components (chatbot, user-info, smart-link, dataset-refresh-banner)
- A setup guide that runs as a Claude Code agent prompt

## Prerequisites

- [Claude Code](https://claude.ai/code) installed and open in VS Code
- A Domo instance with admin or developer access
- A Domo developer token (generate at `https://<your-instance>.domo.com/admin/security/accesstokens`)

## Quick start

1. Open VS Code with Claude Code
2. Ask Claude Code:

```
Read this file and get me set up:
https://raw.githubusercontent.com/jakelee13/domo-customer-pantry/main/customer-pantry-setup.md
```

That's it. Claude will install prerequisites, wire MCP, scaffold the starter app, and publish it to your Domo instance.

## What gets set up

```
~/domo-workspace/
├── .env                    ← DOMO_INSTANCE + DOMO_TOKEN
├── .mcp.json               ← 5 Domo MCP servers (generated from .env)
├── CLAUDE.md               ← workspace agent context
├── .claude/
│   ├── settings.json       ← permission allowlist
│   └── skills/             ← Domo vibe-rules + pantry skills
├── pantry/                 ← this repo (scaffold, snacks, skills)
└── apps/
    └── starter-demo/       ← your first live Domo app
```

## What's in the pantry

| Folder | Contents |
|---|---|
| `scaffold/app/` | The app template — `copier copy pantry/scaffold/app/ apps/<name>/` |
| `snacks/` | Drop-in React components: chatbot, user-info, smart-link, dataset-refresh-banner, copy-text |
| `skills/` | Agent markdown skills: smart-sql, data-lineage, sharing, page-app-analysis, email tools |
| `.claude/skills/domo-vibe-rules/` | Domo platform rules and gotchas loaded into every session |
| `.mcp.json.template` | MCP config template — filled in by `scripts/setup-mcp.sh` |
| `claude-settings.json` | Claude Code permission allowlist — copy to `.claude/settings.json` |

## MCP servers

Once wired, Claude Code can operate your Domo instance in plain language:

| Server | What it can do |
|---|---|
| `domo-basic` | Search datasets/cards/dataflows, run SQL, query file sets |
| `domo-magic-etl` | List, create, update, and run Magic ETL dataflows |
| `domo-code-engine` | Author Code Engine packages |
| `domo-app-layout` | Create and update App Studio apps, views, layouts, themes |
| `domo-app-studio-content` | Create KPI cards, DML components, dataset schemas |

## Build a new app

After setup, scaffold any new app with:

```bash
copier copy ~/domo-workspace/pantry/scaffold/app/ ~/domo-workspace/apps/<your-app-name>/
cd ~/domo-workspace/apps/<your-app-name>
pnpm install && pnpm publish:domo
```

## Shell auth reference

```bash
set -a; source ~/domo-workspace/.env; set +a

curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/api/content/v2/users/me" | jq '{id,displayName}'
```
