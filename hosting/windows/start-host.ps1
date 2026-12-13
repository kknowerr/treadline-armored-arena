# Turn hosting on (cutover). Never run while another computer serves the same tunnel.
$hostDir = Join-Path $env:USERPROFILE ".treadline-host"
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $hostDir "paused")
Start-ScheduledTask -TaskName "Treadline Host"
Write-Host "Hosting starting. Check http://127.0.0.1:47863/status"
