#!/usr/bin/env pwsh
<#
.SYNOPSIS
  ESSENZIAT RESTAURANT OS — Windows launch wrapper.
.DESCRIPTION
  Checks Node + pnpm, runs install and (optionally) migrations, sets ESENZIAT_ENV, and
  starts the server dev process. Displays the dynamically assigned URL once the server is up.
  Does NOT use fixed ports and does NOT kill unrelated processes.
#>
param(
  [switch]$Install,
  [switch]$Migrate,
  [switch]$AutoMigrate,
  [switch]$Help
)

$ErrorActionPreference = 'Continue'

function Write-Log { param([string]$Message) Write-Host "[esenziat] $Message" -ForegroundColor Green }
function Write-Fatal { param([string]$Message) Write-Host "[esenziat] $Message" -ForegroundColor Red; $global:ESSENZIAT_LAUNCH_FAILED = $true }

if ($Help) {
  Write-Log "ESSENZIAT RESTAURANT OS — Windows development launcher"
  Write-Log "Usage:  .\scripts\dev.ps1 [-Install] [-Migrate] [-AutoMigrate] [-Help]"
  Write-Log "  -Install     Run pnpm install before starting"
  Write-Log "  -Migrate     Run DB migrations before starting"
  Write-Log "  -AutoMigrate Set ESENZIAT_AUTO_MIGRATE=1 (same effect as -Migrate at runtime)"
  Write-Log "  -Help        Show this help"
  Write-Log ""
  Write-Log "Environment variables:"
  Write-Log "  ESENZIAT_AUTO_MIGRATE=1   Auto-run DB migrations on startup"
  Write-Log "  ESENZIAT_START_CMD=<cmd>  Override server start command"
  Write-Log "  NODE_ENV=development      Default for local dev"
  exit 0
}

$cwd = Get-Location
Write-Log "Working directory: $cwd"

# Node check
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Fatal "Node.js not found on PATH. Install Node 18/20/22/24."
  exit 1
}
$nodeVer = (node -v) -replace 'v', ''
Write-Log "Node version: $nodeVer"

# pnpm check
$pnpm = Get-Command pnpm -ErrorAction SilentlyContinue
if (-not $pnpm) {
  Write-Fatal "pnpm not found on PATH. Install it (npm i -g pnpm@10) then rerun with -Install, or run pnpm install manually."
  exit 1
}
Write-Log "pnpm found: $($pnpm.Source)"

$env:NODE_ENV = if ($env:NODE_ENV) { $env:NODE_ENV } else { 'development' }
if ($AutoMigrate) { $env:ESENZIAT_AUTO_MIGRATE = '1' }
if ($Migrate) { $env:ESENZIAT_RUN_MIGRATIONS = '1' }

if ($Install) {
  Write-Log "Running pnpm install..."
  pnpm install
  if ($LASTEXITCODE -ne 0) {
    Write-Fatal "pnpm install failed (exit $LASTEXITCODE)"
    exit 1
  }
} else {
  if (Test-Path (Join-Path $cwd 'node_modules')) {
    Write-Log "node_modules present; skipping install."
  } else {
    Write-Fatal "No node_modules and -Install not specified. Run: .\scripts\dev.ps1 -Install"
    exit 1
  }
}

Write-Log "Starting server with: pnpm dev:server"
$p = Start-Process -FilePath 'pnpm' -ArgumentList 'dev:server' -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $env:TEMP 'esenziat-server-stdout.log') -RedirectStandardError (Join-Path $env:TEMP 'esenziat-server-stderr.log')
Write-Log "Server process started (PID $($p.Id)). Tail logs at:"
Write-Log "  stdout: $(Join-Path $env:TEMP 'esenziat-server-stdout.log')"
Write-Log "  stderr: $(Join-Path $env:TEMP 'esenziat-server-stderr.log')"
Write-Log "The server prints the dynamically assigned URL when ready."

# Keep the launcher alive briefly so the user sees its own status; do not block forever
Start-Sleep -Seconds 1
exit 0
