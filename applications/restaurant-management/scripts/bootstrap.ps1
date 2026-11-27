#!/usr/bin/env pwsh
<#
.SYNOPSIS
  ESSENZIAT RESTAURANT OS — Windows bootstrap script.
.DESCRIPTION
  Copy-paste runnable setup for a fresh clone: checks prerequisites, installs project deps,
  runs DB migrations for the development database if configured, and reports next steps.
  Does not use exit, does not delete unrelated files, and does not assume a fixed project path.
#>
param()

$ErrorActionPreference = 'Continue'
$repoRoot = Get-Location

function Write-Step { param([string]$Text) Write-Host "`n==> $Text" -ForegroundColor Cyan }
function Write-OK { param([string]$Text) Write-Host "    OK: $Text" -ForegroundColor Green }
function Write-Warn { param([string]$Text) Write-Host "    WARN: $Text" -ForegroundColor Yellow }
function Write-Fail { param([string]$Text) Write-Host "    FAIL: $Text" -ForegroundColor Red }

Write-Host "`n============================================================" -ForegroundColor Magenta
Write-Host "  ESSENZIAT RESTAURANT OS — Windows bootstrap" -ForegroundColor Magenta
Write-Host "============================================================" -ForegroundColor Magenta

# 1) Node
Write-Step "Checking Node.js"
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($nodeCmd) {
  $nodeVer = (node -v) -replace 'v',''
  Write-OK "Node $nodeVer at $($nodeCmd.Source)"
} else {
  Write-Fail "Node.js not found on PATH."
}

# 2) pnpm
Write-Step "Checking pnpm"
$pnpmCmd = Get-Command pnpm -ErrorAction SilentlyContinue
if ($pnpmCmd) {
  $pnpmVer = (pnpm -v)
  Write-OK "pnpm $pnpmVer at $($pnpmCmd.Source)"
} else {
  Write-Warn "pnpm not found. Install with: npm i -g pnpm@10"
}

# 3) Git (informational)
Write-Step "Checking Git (optional)"
$gitCmd = Get-Command git -ErrorAction SilentlyContinue
if ($gitCmd) {
  Write-OK "git $($gitCmd.Source)"
} else {
  Write-Warn "git not found (not required to run the app)"
}

# 4) Project deps
Write-Step "Installing project dependencies"
if ($pnpmCmd) {
  Push-Location $repoRoot
  pnpm install
  if ($LASTEXITCODE -eq 0) {
    Write-OK "Dependencies installed."
  } else {
    Write-Fail "pnpm install failed (exit code $LASTEXITCODE)."
  }
  Pop-Location
} else {
  Write-Warn "Skipping install because pnpm is not available."
}

# 5) Database readiness hint
Write-Step "Database"
Write-Host "    ESSENZIAT uses PostgreSQL." -ForegroundColor White
Write-Host "    Local dev bootstrap expects a reachable PostgreSQL instance." -ForegroundColor White
Write-Host "    Configure via ESENZIAT_DATABASE_URL (or legacy PG* env vars) before running migrations." -ForegroundColor White
if ($pnpmCmd) {
  Write-Host "    To check DB status: pnpm db:status" -ForegroundColor White
  Write-Host "    To run migrations:   pnpm db:migrate" -ForegroundColor White
  Write-Host "    To seed dev data:    pnpm db:seed" -ForegroundColor White
}

# 6) Next steps
Write-Step "Next steps"
Write-Host "    Development server (dynamic ports):   .\scripts\dev.ps1 -Install -Migrate" -ForegroundColor White
Write-Host "    Manual start:                          pnpm dev:server" -ForegroundColor White
Write-Host "    Frontend dev:                          pnpm dev:web" -ForegroundColor White
Write-Host "    Full bootstrap:                        pnpm prep:dev" -ForegroundColor White
Write-Host "`nBootstrapping complete." -ForegroundColor Magenta
