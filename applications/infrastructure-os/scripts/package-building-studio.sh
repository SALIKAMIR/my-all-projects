#!/usr/bin/env bash
# Package the Building Studio module into a clean ZIP (bash equivalent of the
# PowerShell script; works in Git Bash on Windows via PowerShell's archiver).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

OUT="$ROOT/building-studio-package.zip"
STAGE="$ROOT/.package-studio"
rm -rf "$STAGE" "$OUT"
mkdir -p "$STAGE/building-studio"

cp -R building-studio/src "$STAGE/building-studio/src"
cp -R building-studio/docs "$STAGE/building-studio/docs"
cp building-studio/README.md building-studio/package.json building-studio/tsconfig.json "$STAGE/building-studio/"

find "$STAGE" -type d -name node_modules -prune -exec rm -rf {} +
find "$STAGE" -type f \( -name '.env*' -o -name '*.log' -o -name '*.map' \) -delete

cat > "$STAGE/BUILDING-STUDIO-DEPENDENCIES.md" <<'MANIFEST'
# Building Studio external dependencies

These are main-application modules the studio imports. They are intentionally
NOT copied into this package so there is a single implementation.

| Import | Purpose |
|---|---|
| `@/lib/api` | Shared HTTP client, query helpers and error envelope handling |
| `@/lib/format` | Indian currency/number/date/quantity formatting |
| `@/lib/navigation` | Re-exports the studio tab list for the app shell |
| `@/lib/types` | Shared domain types |
| `@/components/ui/primitives` | Buttons, inputs, tabs, badges, empty states |
| `@/components/ui/table` | Data table |
| `@/components/ui/overlay` | Modal/Dialog/Confirm |
| `@/components/ui/toast` | Toast notifications |
| `@/components/ProjectPicker` | Project selection |
| `@/store/auth` | Current local user, company and permissions |
| `server/modules/engineering/model-sync.ts` | Authoritative drawing → model sync |

External packages: react, react-dom, react-router-dom, @tanstack/react-query,
three, lucide-react.
MANIFEST

if command -v zip >/dev/null 2>&1; then
  (cd "$STAGE" && zip -qr "$OUT" .)
elif command -v powershell.exe >/dev/null 2>&1; then
  powershell.exe -NoProfile -Command "Compress-Archive -Path '$STAGE\\*' -DestinationPath '$OUT' -Force" >/dev/null
else
  echo "No zip tool available." >&2
  exit 1
fi

rm -rf "$STAGE"
echo "Created $OUT"
ls -lh "$OUT" | awk '{print $5, $9}'
