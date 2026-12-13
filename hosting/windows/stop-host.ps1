# Turn hosting off (rollback). The task stays installed but paused until start-host.ps1.
$hostDir = Join-Path $env:USERPROFILE ".treadline-host"
New-Item -ItemType File -Force -Path (Join-Path $hostDir "paused") | Out-Null
$key = Join-Path $hostDir "control-key"
if (Test-Path $key) {
  $token = (Get-Content $key -Raw).Trim()
  try { Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:47863/stop" -Headers @{ Authorization = "Bearer $token" } | Out-Null } catch {}
}
Start-Sleep -Seconds 3
if (Get-Process cloudflared -ErrorAction SilentlyContinue) { Write-Host "Warning: cloudflared still running." } else { Write-Host "Hosting is off." }
