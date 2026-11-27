#!/usr/bin/env pwsh
<#
.SYNOPSIS
  ESSENZIAT RESTAURANT OS — graceful shutdown helper.
.DESCRIPTION
  Stops only the server/web/Electron/Capacitor processes that were started by this project's
  own launchers. It discovers owned processes by a project marker file and PID files written
  by our launchers; it never kills all Node processes or broad process names.
.NOTES
  This starts from the current repo root unless -RepoRoot is provided.
#>
param(
  [string]$RepoRoot = (Get-Location)
)

$ErrorActionPreference = 'Continue'

$marker = Join-Path $RepoRoot 'run/esenziat.pid'
if (-not (Test-Path $marker)) {
  Write-Host "[esenziat] No project marker found at $marker" -ForegroundColor Yellow
  Write-Host "[esenziat] If you started the server manually, stop it yourself (Ctrl+C in its terminal)." -ForegroundColor Yellow
  exit 0
}

$running = @{}
try {
  $content = Get-Content $marker -Raw
  $content -split "`n" | ForEach-Object {
    $line = $_.Trim()
    if ([string]::IsNullOrWhiteSpace($line)) { return }
    $parts = $line -split '\s+', 2
    if ($parts.Count -ge 2) {
      $running[$parts[0]] = $parts[1]
    }
  }
} catch {
  Write-Host "[esenziat] Could not read marker: $_" -ForegroundColor Red
  exit 1
}

if ($running.Count -eq 0) {
  Write-Host "[esenziat] Marker present but no PID entries." -ForegroundColor Yellow
  Remove-Item $marker -Force -ErrorAction SilentlyContinue
  exit 0
}

$stopped = 0
foreach ($role in $running.Keys) {
  $pid = $running[$role]
  try {
    $proc = Get-Process -Id $pid -ErrorAction SilentlyContinue
    if ($proc) {
      $name = $proc.ProcessName
      Write-Host "[esenziat] Stopping $role (PID $pid, $name)..." -ForegroundColor Yellow
      # graceful then forced
      Stop-Process -Id $pid -Wait -ErrorAction SilentlyContinue
      Start-Sleep -Milliseconds 300
      $proc2 = Get-Process -Id $pid -ErrorAction SilentlyContinue
      if ($proc2) {
        Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
      }
      $stopped++
      Write-Host "[esenziat] Stopped $role (PID $pid)." -ForegroundColor Green
    } else {
      Write-Host "[esenziat] $role PID $pid already gone." -ForegroundColor Gray
    }
  } catch {
    Write-Host "[esenziat] Could not stop $role PID $pid: $_" -ForegroundColor Red
  }
}

Remove-Item $marker -Force -ErrorAction SilentlyContinue
Write-Host "[esenziat] Shutdown complete. Stopped $stopped owned process(es)." -ForegroundColor Green
