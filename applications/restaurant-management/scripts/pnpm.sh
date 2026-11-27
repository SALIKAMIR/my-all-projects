#!/usr/bin/env bash
# ESSENZIAT RESTAURANT OS
# POSIX-friendly wrapper for pnpm-based operations when run from Git Bash on Windows.
# Usage examples:
#   ./scripts/pnpm.sh install
#   ./scripts/pnpm.sh db:migrate
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[esenziat] pnpm not found on PATH" >&2
  exit 1
fi

exec pnpm "$@"
