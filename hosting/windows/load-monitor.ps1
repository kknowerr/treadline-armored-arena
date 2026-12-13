# A small window that shows how much of this PC the Treadline host uses.
# Open it with "Treadline Load.cmd". Closing the window stops it; hosting
# keeps running. Pass -Once to print one reading instead of opening a window.
param([switch]$Once)
$ErrorActionPreference = "Stop"
$cores = [Environment]::ProcessorCount
$last = @{}
$lastTime = Get-Date

function Get-TreadlineProcesses {
  Get-CimInstance Win32_Process -Filter "Name='node.exe' OR Name='cloudflared.exe'" |
    Where-Object { $_.Name -eq "cloudflared.exe" -or $_.CommandLine -match "toggle\.cjs|host\.cjs" }
}

function Read-Load {
  $now = Get-Date
  $seconds = [Math]::Max(0.5, ($now - $script:lastTime).TotalSeconds)
  $script:lastTime = $now
  $total = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime
  $os = Get-CimInstance Win32_OperatingSystem
  $memTotal = $os.TotalVisibleMemorySize * 1KB
  $memUsed = $memTotal - $os.FreePhysicalMemory * 1KB
  $hostCpu = 0.0; $hostMem = 0; $seen = @{}
  foreach ($p in Get-TreadlineProcesses) {
    $proc = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    $cpuSeconds = $proc.TotalProcessorTime.TotalSeconds
    if ($script:last.ContainsKey($p.ProcessId)) {
      $hostCpu += ($cpuSeconds - $script:last[$p.ProcessId]) / $seconds / $cores * 100
    }
    $seen[$p.ProcessId] = $cpuSeconds
    $hostMem += $proc.WorkingSet64
  }
  $script:last = $seen
  $status = try {
    $s = Invoke-RestMethod -TimeoutSec 1 http://127.0.0.1:47863/status
    if ($s.publicUrl) { "Hosting: online at $($s.publicUrl)" } elseif ($s.gameReady) { "Hosting: game up, public link not connected" } else { "Hosting: starting" }
  } catch { "Hosting: off" }
  [pscustomobject]@{
    PcCpu = [Math]::Round([double]$total)
    HostCpu = [Math]::Round([Math]::Max(0, $hostCpu), 1)
    MemUsedGB = [Math]::Round($memUsed / 1GB, 1)
    MemTotalGB = [Math]::Round($memTotal / 1GB, 1)
    HostMemMB = [Math]::Round($hostMem / 1MB)
    Processes = $seen.Count
    Status = $status
  }
}

if ($Once) { Read-Load | Out-Null; Start-Sleep 2; Read-Load; exit }

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$form = New-Object Windows.Forms.Form
$form.Text = "Treadline load"
$form.ClientSize = New-Object Drawing.Size(380, 250)
$form.FormBorderStyle = "FixedSingle"
$form.MaximizeBox = $false
$form.BackColor = [Drawing.Color]::FromArgb(228, 237, 241)
$form.Font = New-Object Drawing.Font("Segoe UI", 10)

$rows = @{}
$y = 14
foreach ($name in "Treadline CPU", "Whole PC CPU", "Whole PC memory") {
  $label = New-Object Windows.Forms.Label
  $label.SetBounds(14, $y, 350, 20)
  $track = New-Object Windows.Forms.Panel
  $track.SetBounds(14, $y + 22, 350, 16)
  $track.BackColor = [Drawing.Color]::White
  $bar = New-Object Windows.Forms.Panel
  $bar.SetBounds(0, 0, 0, 16)
  $track.Controls.Add($bar)
  $form.Controls.AddRange(@($label, $track))
  $rows[$name] = @{ Label = $label; Bar = $bar }
  $y += 50
}
$verdict = New-Object Windows.Forms.Label
$verdict.SetBounds(14, $y + 2, 350, 20)
$verdict.Font = New-Object Drawing.Font("Segoe UI", 10, [Drawing.FontStyle]::Bold)
$status = New-Object Windows.Forms.Label
$status.SetBounds(14, $y + 24, 350, 40)
$form.Controls.AddRange(@($verdict, $status))

function Set-Row($name, $text, $percent) {
  $row = $rows[$name]
  $row.Label.Text = $text
  $p = [Math]::Min(100, [Math]::Max(0, $percent))
  $row.Bar.Width = [int](350 * $p / 100)
  $row.Bar.BackColor = if ($p -ge 75) { [Drawing.Color]::FromArgb(200, 60, 50) } elseif ($p -ge 40) { [Drawing.Color]::FromArgb(220, 150, 30) } else { [Drawing.Color]::FromArgb(40, 150, 90) }
}

function Update-View {
  $l = Read-Load
  Set-Row "Treadline CPU" "Treadline CPU: $($l.HostCpu)%, memory $($l.HostMemMB) MB" $l.HostCpu
  Set-Row "Whole PC CPU" "Whole PC CPU: $($l.PcCpu)%" $l.PcCpu
  Set-Row "Whole PC memory" "Whole PC memory: $($l.MemUsedGB) of $($l.MemTotalGB) GB" (100 * $l.MemUsedGB / [Math]::Max(0.1, $l.MemTotalGB))
  $verdict.Text = if ($l.HostCpu -ge 50) { "Treadline is using a lot of this PC" } elseif ($l.HostCpu -ge 15) { "Treadline is using a moderate share" } else { "Treadline is light on this PC" }
  $status.Text = $l.Status
}

$timer = New-Object Windows.Forms.Timer
$timer.Interval = 2000
$timer.Add_Tick({ try { Update-View } catch { $status.Text = "Could not read load: $_" } })
$form.Add_Shown({ Update-View; $timer.Start() })
$form.Add_FormClosed({ $timer.Stop() })
[void]$form.ShowDialog()
