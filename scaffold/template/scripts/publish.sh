#!/usr/bin/env bash
#
# pnpm publish:domo wrapper — publishes via the Go-based `domo` CLI,
# bypassing the Ryuu `domo` binary that pnpm puts in node_modules/.bin
# (peer dep of @domoinc/ryuu-proxy). Also propagates the design id
# created on first publish back to public/manifest.json, since the Go
# CLI's auto-writeback lands in dist/manifest.json which Vite overwrites
# on every build.

set -euo pipefail

find_go_cli() {
  # Common explicit install locations first
  for cand in /opt/homebrew/bin/domo /usr/local/bin/domo-go; do
    if [ -x "$cand" ] && "$cand" --version 2>&1 | head -1 | grep -q '^domo version'; then
      echo "$cand"
      return 0
    fi
  done
  # Fallback: walk PATH, skip any node_modules/.bin shadow
  local OLD_IFS=$IFS
  IFS=:
  for dir in $PATH; do
    case "$dir" in *node_modules*) continue ;; esac
    if [ -x "$dir/domo" ] && "$dir/domo" --version 2>&1 | head -1 | grep -q '^domo version'; then
      IFS=$OLD_IFS
      echo "$dir/domo"
      return 0
    fi
  done
  IFS=$OLD_IFS
  return 1
}

GO_CLI=$(find_go_cli || true)
if [ -z "$GO_CLI" ]; then
  echo "error: Go-based Domo CLI not found." >&2
  echo "  Install: curl -fsSL https://app.domo.com/domo-cli/install.sh | bash" >&2
  echo "  Guide:   pantry/agent-docs/what-is-the-domo-go-cli.md" >&2
  exit 1
fi

# Publish from dist/. The Go CLI auto-writes the design id back to
# dist/manifest.json on first publish; we propagate it to the source
# at public/manifest.json so it survives the next `pnpm build`.
cd dist
"$GO_CLI" app publish "$@"

DEST_ID=$(jq -r '.id // ""' manifest.json)
SRC_PATH=../public/manifest.json
SRC_ID=$(jq -r '.id // ""' "$SRC_PATH")
if [ -n "$DEST_ID" ] && [ "$DEST_ID" != "$SRC_ID" ]; then
  jq --arg id "$DEST_ID" '.id = $id' "$SRC_PATH" > "$SRC_PATH.tmp" \
    && mv "$SRC_PATH.tmp" "$SRC_PATH"
  echo "Synced design id back to public/manifest.json: $DEST_ID"
fi
