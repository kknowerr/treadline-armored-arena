@echo off
setlocal
cd /d "%~dp0.."
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 20 or later and reopen this launcher.
  pause
  exit /b 1
)
if not exist "node_modules\ws\package.json" (
  call npm ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node hosting\toggle.cjs %*
if errorlevel 1 pause
