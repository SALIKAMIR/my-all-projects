#!/usr/bin/env pwsh
<#
.SYNOPSIS
  ESSENZIAT RESTAURANT OS — production build + packaging helper.
.DESCRIPTION
  Runs backend build, frontend build, and (when requested) PWA/Electron/Capacitor packaging
  from the repo root. It reports real results and does not hide errors.
#>
param(
  [switch]$Server,
  [switch]$Web,
  [switch]$Pwa,
  [switch]$Electron,
  [switch]$Android,
  [switch]$All
)

$ErrorActionPreference = 'Continue'
$cwd = Get-Location
function RunPnpm { param([string]$Target) Push-Location $cwd; pnpm $Target; Pop-Location }

Write-Host "`n[esenziat] production build`n" -ForegroundColor Magenta

$doServer = $Server -or $All
$doWeb = $Web -or $All
$doPwa = $Pwa -or $All
$doElectron = $Electron -or $All
$doAndroid = $Android -or $All

if (-not $doServer -and -not $doWeb -and -not $doPwa -and -not $doElectron -and -not $doAndroid) {
  $doServer = $true
  $doWeb = $true
  Write-Host "[esenziat] No target specified; defaulting to -Server -Web" -ForegroundColor Yellow
}

if ($doServer) {
  Write-Host "[build] server..." -ForegroundColor Cyan
  RunPnpm 'build:server'
  if ($LASTEXITCODE -eq 0) { Write-Host "[build] server OK" -ForegroundColor Green } else { Write-Host "[build] server FAILED (exit $LASTEXITCODE)" -ForegroundColor Red }
}

if ($doWeb) {
  Write-Host "[build] web..." -ForegroundColor Cyan
  RunPnpm 'build:web'
  if ($LASTEXITCODE -eq 0) { Write-Host "[build] web OK" -ForegroundColor Green } else { Write-Host "[build] web FAILED (exit $LASTEXITCODE)" -ForegroundColor Red }
}

if ($doPwa) {
  Write-Host "[build] PWA manifest/verify..." -ForegroundColor Cyan
  # PWA is validated via the web build + manifest; no separate bundler step here.
  if (Test-Path (Join-Path $cwd 'frontend/dist')) {
    Write-Host "[build] PWA dist present." -ForegroundColor Green
  } else {
    Write-Host "[build] PWA dist missing (run -Web first)." -ForegroundColor Red
  }
}

if ($doElectron) {
  Write-Host "[build] Electron packaging not wired as an automated production step in this bootstrap; placeholder." -ForegroundColor Yellow
}

if ($doAndroid) {
  Write-Host "[build] Android/Capacitor build requires Android SDK + npx cap sync; not auto-run here." -ForegroundColor Yellow
}

Write-Host "`n[esenziat] build report complete." -ForegroundColor Magenta
