#!/usr/bin/env bash
# Materializes .mcp.json from .mcp.json.template + .env
# Run from your workspace root after filling in .env

set -euo pipefail

ENV_FILE="${1:-.env}"

if [ ! -f "$ENV_FILE" ]; then
  echo "error: $ENV_FILE not found — create it first (see .env.example)" >&2
  exit 1
fi

set -a; source "$ENV_FILE"; set +a

if [ -z "${DOMO_INSTANCE:-}" ] || [ -z "${DOMO_TOKEN:-}" ]; then
  echo "error: DOMO_INSTANCE and DOMO_TOKEN must both be set in $ENV_FILE" >&2
  exit 1
fi

TEMPLATE="$(dirname "$0")/../.mcp.json.template"
DEST=".mcp.json"

sed \
  -e "s|\${DOMO_INSTANCE}|$DOMO_INSTANCE|g" \
  -e "s|\${DOMO_TOKEN}|$DOMO_TOKEN|g" \
  "$TEMPLATE" > "$DEST"

echo "Written: $DEST (DOMO_INSTANCE=$DOMO_INSTANCE)"
echo "Restart Claude Code to pick up the new MCP servers."
