# Domo Customer Pantry — Setup Guide

> **This file is the onboarding agent prompt.** Drop it at the root of the customer's workspace and tell them to open Claude Code and say: "Read customer-pantry-setup.md and get me set up."
>
> The agent will run through this file top to bottom, execute each step, and land the customer at a published Domo app in under 10 minutes.
>
> **For the agent running this file:** execute each step in order. Ask the user only when a value is genuinely unknown (their Domo instance subdomain, their dev token). Everything else can be inferred or defaulted. Bias toward action.

---

## What this sets up

1. **Prerequisites** — Node 22, pnpm, the Domo Go CLI, jq
2. **Workspace** — a clean `~/domo-workspace/` folder with `.env`, `.mcp.json`, `.claude/` wired
3. **MCP servers** — Domo's 5 hosted AI toolkits wired into Claude Code via `.mcp.json`
4. **Skills** — Domo vibe-rules and pantry skills auto-loaded into every session
5. **Starter app** — scaffold rendered, installed, built, and **published to Domo as a live card**

---

## Step 0 — Confirm creds (the only user input needed)

Before doing anything else, confirm:

```
What is your Domo instance subdomain?
(e.g. if you log in at acme.domo.com, the subdomain is "acme")

Where is your developer token?
Generate one at: https://<your-subdomain>.domo.com/admin/security/accesstokens
→ "Create new access token" → full scopes → name it "claude-code"
```

Once you have both values, create `.env` at the workspace root:

```bash
mkdir -p ~/domo-workspace
cat > ~/domo-workspace/.env <<EOF
DOMO_INSTANCE=<subdomain>
DOMO_TOKEN=<dev-token>
EOF
chmod 600 ~/domo-workspace/.env
```

Verify the token works:

```bash
set -a; source ~/domo-workspace/.env; set +a
curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/api/content/v2/users/me" | jq '{id, displayName}'
```

You should see your real name. `401 Unauthorized` = wrong token — regenerate it.

---

## Step 1 — Install prerequisites

Check what's already there:

```bash
echo "node:   $(node --version 2>/dev/null || echo MISSING)"
echo "pnpm:   $(pnpm --version 2>/dev/null || echo MISSING)"
echo "jq:     $(jq --version 2>/dev/null || echo MISSING)"
echo "domo:   $(domo --version 2>/dev/null | head -1 || echo MISSING)"
```

Install anything missing:

### Node 22 (via nvm)
```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.4/install.sh | bash
# close + reopen terminal, then:
nvm install 22 && nvm use 22
```

### pnpm
```bash
npm install -g pnpm@latest
```

### jq
```bash
# macOS with Homebrew:
brew install jq
# or: https://jqlang.github.io/jq/download/
```

### Domo CLI (Go binary — the official one)
```bash
curl -fsSL https://app.domo.com/domo-cli/install.sh | bash
domo --version   # should print: domo version 0.10.0 or higher
```

### Authenticate the Domo CLI
```bash
set -a; source ~/domo-workspace/.env; set +a
domo auth login $DOMO_INSTANCE.domo.com --browser
# browser opens → sign in → come back to terminal
domo auth whoami   # confirm it shows your user
```

---

## Step 2 — Wire the workspace

Clone the customer pantry and set up the workspace structure:

```bash
cd ~/domo-workspace

# Clone the pantry (skills, scaffold, snacks)
git clone https://github.com/jakelee13/domo-customer-pantry.git pantry

# Create workspace folders
mkdir -p apps agent-docs

# Wire Claude Code config
mkdir -p .claude
cp pantry/claude-settings.json .claude/settings.json

# Wire skills — pantry skills + Domo vibe-rules auto-load every session
mkdir -p .claude/skills
ln -sfn ~/domo-workspace/pantry/skills .claude/skills/pantry
ln -sfn ~/domo-workspace/pantry/.claude/skills/domo-vibe-rules .claude/skills/domo-vibe-rules

# Wire MCP — fill in your DOMO_INSTANCE + DOMO_TOKEN
bash pantry/scripts/setup-mcp.sh .env
```

Verify MCP wired correctly:

```bash
cat .mcp.json | jq 'keys'
# should print: ["domo-app-layout", "domo-app-studio-content", "domo-basic", "domo-code-engine", "domo-magic-etl"]
```

**Restart Claude Code now** so it picks up the new MCP servers and skills.

---

## Step 3 — Write the workspace CLAUDE.md

Write this file at `~/domo-workspace/CLAUDE.md` — it's what the agent reads on every session start:

```bash
cat > ~/domo-workspace/CLAUDE.md << 'HEREDOC'
# Domo workspace

This is a Domo development workspace. Auth, MCP, and skills are pre-wired.

## Credentials

- `~/domo-workspace/.env` — `DOMO_INSTANCE` + `DOMO_TOKEN`
- Load before any shell curl: `set -a; source ~/domo-workspace/.env; set +a`

## Hitting Domo from the shell

Auth header for all curl calls:
```
-H "X-DOMO-Developer-Token: $DOMO_TOKEN"
```
Base URL: `https://$DOMO_INSTANCE.domo.com`

Three surfaces:
| Surface | Reachable from shell? | Auth |
|---|---|---|
| Product API | Yes | `X-DOMO-Developer-Token` |
| App Framework API | No — iframe only | ryuu.js handles it |
| MCP toolkits | Via Claude Code | auto from `.mcp.json` |

Common Product API endpoints:
- `/api/content/v2/users/me` — current user
- `/api/content/v1/cards?limit=20` — cards
- `/api/data/v3/datasources?limit=20` — datasets
- `/api/ai/v1/assistant/mcp/toolkits/DOMO_BASIC_MCP` — MCP (POST only)

## MCP tools (use these before curl)

- **domo-basic** — `SearchTool`, `DomoSqlQueryTool`, `FileSetQueryTool`
- **domo-magic-etl** — list/get/create/update/run dataflows
- **domo-code-engine** — author Code Engine packages
- **domo-app-layout** — App Studio layout, views, themes
- **domo-app-studio-content** — App Studio cards, DML, content

Order of operations: MCP first → shell curl → in-app ryuu.js.
Shell curl is the universal fallback for anything MCP doesn't cover.

## Apps

Apps live in `~/domo-workspace/apps/<slug>/`.
Bootstrap a new app: `copier copy ~/domo-workspace/pantry/scaffold/app/ ~/domo-workspace/apps/<slug>/`
Publish: `cd apps/<slug> && pnpm publish:domo`

## Invariants

- `.env` is gitignored everywhere. Never commit it.
- `.mcp.json` is gitignored — regenerate with `bash pantry/scripts/setup-mcp.sh .env`
- Workspace root is not a git repo. Each app under `apps/` has its own `.git`.
HEREDOC
```

---

## Step 4 — Scaffold and publish the starter app

This is the 0→live-card step. One scaffold + one publish = a running Domo app.

### 4a. Scaffold

```bash
cd ~/domo-workspace

copier copy pantry/scaffold/app/ apps/starter-demo \
  --data project_name="Starter Demo" \
  --data project_slug="starter-demo" \
  --data description="First app — built with the Domo Customer Pantry" \
  --data domo_app_id="" \
  --data customer="" \
  --defaults --trust
```

### 4b. Wire the project .env

```bash
cd apps/starter-demo

cat > .env <<EOF
DOMO_INSTANCE=$(grep ^DOMO_INSTANCE ~/domo-workspace/.env | cut -d= -f2-)
DOMO_DEVELOPER_TOKEN=$(grep ^DOMO_TOKEN ~/domo-workspace/.env | cut -d= -f2-)
EOF
chmod 600 .env
```

### 4c. Install + gate check

```bash
pnpm install
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Cold install: 60–120s. All four gates should pass on a fresh scaffold.

### 4d. Publish

```bash
pnpm publish:domo
```

This runs: typecheck → lint → test → build → validate manifest → `domo app publish`.

Expected last line:
```
Design can be found at https://<instance>.domo.com/assetlibrary?designId=<UUID>
```

### 4e. Create a live card

```bash
set -a; source ~/domo-workspace/.env; set +a
UUID=$(jq -r '.id' public/manifest.json)

INSTANCE_JSON=$(curl -s -X POST \
  "https://$DOMO_INSTANCE.domo.com/api/apps/v1/instances?temporary=true" \
  -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"designId\":\"$UUID\",\"designVersion\":\"0.1.0\",\"id\":null}")

INSTANCE_ID=$(echo "$INSTANCE_JSON" | jq -r '.instance.id')

# Save proxyId back to manifest (needed for local dev)
jq --arg pid "$INSTANCE_ID" '.proxyId = $pid' public/manifest.json > public/manifest.json.tmp \
  && mv public/manifest.json.tmp public/manifest.json

CARD_ID=$(curl -s -X POST \
  "https://$DOMO_INSTANCE.domo.com/api/apps/v1/instances/$INSTANCE_ID/cards?pageId=-100000&cardTitle=Starter+Demo&fullpage=false" \
  -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  -H "Content-Type: application/json" \
  | jq -r '.cardId')

echo ""
echo "Live card: https://$DOMO_INSTANCE.domo.com/kpis/details/$CARD_ID"
```

Open the URL. The starter app is live in your Domo instance.

---

## Step 5 — One-time Code Engine wiring

The starter app ships with an `apiProxy` Code Engine function that lets it call any Domo Product API endpoint from inside the iframe (CORS blocks direct calls). Wire it once in the Domo UI:

1. Open the live card
2. Card settings (gear icon) → **Wiring**
3. Find `apiProxy` → select the `apiProxy` Code Engine package
4. Save

The status indicator in the top-right of the starter app will show green dots for `ryuu`, `manifest`, and `apiProxy` when everything is wired.

---

## What you now have

```
~/domo-workspace/
├── .env                    ← DOMO_INSTANCE + DOMO_TOKEN (gitignored)
├── .mcp.json               ← 5 Domo MCP servers wired (gitignored)
├── CLAUDE.md               ← workspace agent context
├── .claude/
│   ├── settings.json       ← Claude Code permission allowlist
│   └── skills/
│       ├── pantry → pantry/skills/     ← search, sql, dataflow, card, sharing skills
│       └── domo-vibe-rules/            ← Domo app build rules + gotchas
├── pantry/                 ← scaffold, snacks, skills, tools
└── apps/
    └── starter-demo/       ← your live Domo app (published)
```

**Five MCP tools the agent can use right now (just ask in plain language):**
- "Search for datasets named X" → `SearchTool`
- "Query the orders dataset for revenue by region" → `DomoSqlQueryTool`
- "List my dataflows" → `domo_magic_etl_list_dataflows`
- "Look up the schema for dataset <uuid>" → `domo_dataset_schema_lookup`
- "Create a Code Engine package that does X" → `code_engine_package_creation`

**What to do next:**
- Local dev server: `cd apps/starter-demo && pnpm dev` (proxies real Domo data)
- Add a chatbot: copy `pantry/snacks/chatbot-basic/` into `apps/starter-demo/src/components/snacks/`
- Build a new app: `copier copy pantry/scaffold/app/ apps/<your-app-name>/`
- Ask Claude Code: "What datasets do I have?" or "Help me build a dashboard that shows..."

---

## Shell auth reference

For any curl call against your Domo instance:

```bash
set -a; source ~/domo-workspace/.env; set +a

# Pattern
curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/<endpoint>" | jq .

# Common endpoints
# Current user
curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/api/content/v2/users/me" | jq '{id,displayName}'

# List datasets (first 20)
curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/api/data/v3/datasources?limit=20" | jq '[.[] | {id,name}]'

# List cards (first 20)
curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/api/content/v1/cards?limit=20" | jq '[.[] | {id,title}]'

# Search
curl -s -H "X-DOMO-Developer-Token: $DOMO_TOKEN" \
  "https://$DOMO_INSTANCE.domo.com/api/search/v1/query?term=revenue&entityType=DATASET" | jq .
```
