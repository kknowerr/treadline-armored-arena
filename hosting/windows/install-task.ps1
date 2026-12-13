# Run once in an elevated PowerShell. Registers the "Treadline Host" task
# (starts at boot, no login needed) and turns off sleep on AC power.
# It does not start hosting. Use start-host.ps1 for that.
$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "run-host.ps1"
$hostDir = Join-Path $env:USERPROFILE ".treadline-host"
New-Item -ItemType Directory -Force -Path $hostDir | Out-Null
New-Item -ItemType File -Force -Path (Join-Path $hostDir "paused") | Out-Null

$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`"" `
  -WorkingDirectory (Resolve-Path (Join-Path $PSScriptRoot "..\.."))
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\$env:USERNAME" -LogonType S4U -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "Treadline Host" -Action $action -Trigger $trigger `
  -Principal $principal -Settings $settings -Force | Out-Null

powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
Write-Host "Task registered and paused. Sleep on AC is off."

# Desktop shortcut to the hardware load page.
$desktop = [Environment]::GetFolderPath("Desktop")
Set-Content -Path (Join-Path $desktop "Treadline Host Load.url") -Value "[InternetShortcut]`r`nURL=http://127.0.0.1:47863/load"
