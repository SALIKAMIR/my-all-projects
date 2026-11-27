#!/usr/bin/env bash
# ESSENZIAT RESTAURANT OS
# Dependency + environment check helper.
# Intended to be run during setup/dev bootstrap.

set -euo pipefail

echo "[esenziat] dependency check"

errors=0

# Node
if command -v node >/dev/null 2>&1; then
  echo "[ok] node $(node -v)"
else
  echo "[MISSING] node"
  errors=$((errors + 1))
fi

# pnpm
if command -v pnpm >/dev/null 2>&1; then
  echo "[ok] pnpm $(pnpm -v)"
else
  echo "[MISSING] pnpm (npm i -g pnpm@10)"
  errors=$((errors + 1))
fi

# git
if command -v git >/dev/null 2>&1; then
  echo "[ok] git $(git --version | awk '{print $3}')"
else
  echo "[MISSING] git (optional for this project)"
fi

# PostgreSQL client tooling (nice to have)
if command -v pg_isready >/dev/null 2>&1; then
  echo "[ok] pg_isready available"
else
  echo "[NOTE] pg_isready not on PATH (PostgreSQL still usable if configured via connection string)"
fi

# Node version policy
node_major=$(node -v 2>/dev/null | sed 's/v//' | cut -d. -f1 || true)
if [[ "$node_major" != "18" && "$node_major" != "20" && "$node_major" != "22" && "$node_major" != "24" ]]; then
  echo "[WARN] Node major version $node_major may not be supported (expect 18/20/22/24)"
fi

if [[ "$errors" -gt 0 ]]; then
  echo "[ERROR] $errors mandatory dependency errors"
  exit 1
fi

echo "[ok] dependency check complete"
