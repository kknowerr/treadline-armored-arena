# Supervisor for the Windows host. The "Treadline Host" scheduled task runs
# this at boot. It keeps the PC awake and restarts hosting if it stops,
# unless the "paused" file exists in the host data folder.
$ErrorActionPreference = "Continue"
$repo = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$hostDir = if ($env:TREADLINE_HOST_DIR) { $env:TREADLINE_HOST_DIR } else { Join-Path $env:USERPROFILE ".treadline-host" }
New-Item -ItemType Directory -Force -Path $hostDir | Out-Null
$paused = Join-Path $hostDir "paused"
$log = Join-Path $hostDir "host.log"

Add-Type -Namespace Treadline -Name Power -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll")]
public static extern uint SetThreadExecutionState(uint flags);
'@
# ES_CONTINUOUS | ES_SYSTEM_REQUIRED: block idle sleep while this runs.
[Treadline.Power]::SetThreadExecutionState([uint32]"0x80000001") | Out-Null

$env:TREADLINE_NO_BROWSER = "1"
$env:TREADLINE_HOST_DIR = $hostDir
$delay = 5
while ($true) {
  if (Test-Path $paused) { Start-Sleep -Seconds 10; continue }
  $started = Get-Date
  Add-Content $log "[$started] starting host"
  Push-Location $repo
  & node hosting\toggle.cjs --serve *>> $log
  Pop-Location
  Add-Content $log "[$(Get-Date)] host exited with code $LASTEXITCODE"
  # Back off if it crashes right away, reset after a healthy run.
  if (((Get-Date) - $started).TotalSeconds -gt 120) { $delay = 5 } else { $delay = [Math]::Min(120, $delay * 2) }
  Start-Sleep -Seconds $delay
}
