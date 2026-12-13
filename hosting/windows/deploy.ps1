# Deploy the latest master: pull, install, test, restart, check health.
# From the MacBook: ssh <user>@DESKTOP-JES6D54 "powershell -NoProfile -ExecutionPolicy Bypass -File C:\Treadline\hosting\windows\deploy.ps1"
$ErrorActionPreference = "Stop"
Set-Location (Resolve-Path (Join-Path $PSScriptRoot "..\.."))
git fetch origin master
if ($LASTEXITCODE) { throw "git fetch failed" }
if (git status --porcelain --untracked-files=no) { throw "Local edits in the host folder. Deploy stopped." }
git checkout master; git merge --ff-only origin/master
if ($LASTEXITCODE) { throw "master can't fast-forward" }
npm ci; if ($LASTEXITCODE) { throw "npm ci failed" }
npm test; if ($LASTEXITCODE) { throw "Tests failed. The running build is unchanged." }

$hostDir = Join-Path $env:USERPROFILE ".treadline-host"
$token = (Get-Content (Join-Path $hostDir "control-key") -Raw).Trim()
try { Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:47863/stop" -Headers @{ Authorization = "Bearer $token" } | Out-Null } catch {}
# The supervisor restarts the host within a few seconds.
$port = if ($env:TREADLINE_PORT) { $env:TREADLINE_PORT } else { 3307 }
$ok = 0
for ($i = 0; $i -lt 30 -and $ok -lt 5; $i++) {
  Start-Sleep -Seconds 2
  try { if ((Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$port/healthz").Content -eq "ready") { $ok++ } } catch { $ok = 0 }
}
if ($ok -lt 5) { throw "Host did not pass 5 health checks." }
Write-Host "Deployed $(git rev-parse --short HEAD). Health checks passed."
