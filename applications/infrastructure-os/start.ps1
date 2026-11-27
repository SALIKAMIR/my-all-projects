# Start ESSENZIAT (Windows PowerShell)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host 'ESSENZIAT Construction & Infrastructure OS' -ForegroundColor Cyan
Write-Host '------------------------------------------'

# Node
try {
  $node = (node --version).Trim()
} catch {
  Write-Host 'Node.js is not installed. Install Node 20.11 or newer from https://nodejs.org and re-run.' -ForegroundColor Red
  exit 1
}
$major = [int]($node.TrimStart('v').Split('.')[0])
if ($major -lt 20) {
  Write-Host "Node $node is too old. Install Node 20.11 or newer." -ForegroundColor Red
  exit 1
}
Write-Host "Node $node" -ForegroundColor Green

try {
  npm --version | Out-Null
} catch {
  Write-Host 'npm was not found on PATH.' -ForegroundColor Red
  exit 1
}

# Environment
if (-not (Test-Path '.env')) {
  if (Test-Path 'config/env.example') {
    Copy-Item 'config/env.example' '.env'
    Write-Host 'Created .env from config/env.example' -ForegroundColor Yellow
  } else {
    Write-Host 'Warning: config/env.example is missing; defaults will be used.' -ForegroundColor Yellow
  }
}

# Dependencies
if (-not (Test-Path 'node_modules')) {
  Write-Host 'Installing dependencies (first run)...' -ForegroundColor Yellow
  npm install
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'npm install failed. See the output above.' -ForegroundColor Red
    exit 1
  }
}

# Database
if (-not (Test-Path '.data/pglite')) {
  Write-Host 'Preparing the local database...' -ForegroundColor Yellow
  npm run db:migrate
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'Database migration failed. If .data/pglite is corrupt, move it aside and re-run.' -ForegroundColor Red
    exit 1
  }
  npm run db:seed
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'Seeding failed. See the output above.' -ForegroundColor Red
    exit 1
  }
}

# Port check
$port = 4000
if ($env:PORT -and [int]$env:PORT -gt 0) { $port = [int]$env:PORT }
$listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
if ($listener) {
  Write-Host "Port $port is already in use. Stop the other process or set PORT to a free port." -ForegroundColor Red
  exit 1
}

Write-Host ''
Write-Host 'Starting API and web server...' -ForegroundColor Cyan
Write-Host 'Open http://localhost:5173 in your browser.' -ForegroundColor Green
Write-Host 'There is no sign-in; the local workspace opens directly.' -ForegroundColor DarkGray
Write-Host ''

npm run dev
