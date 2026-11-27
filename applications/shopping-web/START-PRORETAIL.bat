@echo off
setlocal
cd /d "%~dp0"

echo ==========================================
echo          PRORETAIL LOCAL STARTER
echo ==========================================

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js is not installed or not in PATH.
  echo Install Node.js 20.19+ or 22.12+ and reopen this file.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm is not available in PATH.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo First run: installing project dependencies...
  call npm install
  if errorlevel 1 (
    echo ERROR: Dependency installation failed. Check internet and npm output.
    pause
    exit /b 1
  )
)

start "" "http://127.0.0.1:5173/"
call npm run dev
pause
