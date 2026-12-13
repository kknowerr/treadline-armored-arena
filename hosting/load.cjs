// Hardware load readings for the Treadline Host status page.
const { execFile } = require("node:child_process");
const os = require("node:os");

let lastCpu = cpuTimes();
let lastProc = new Map();
let lastAt = Date.now();

function cpuTimes() {
  let idle = 0;
  let total = 0;
  for (const cpu of os.cpus()) {
    for (const value of Object.values(cpu.times)) total += value;
    idle += cpu.times.idle;
  }
  return { idle, total };
}

// Returns Map(pid -> { cpuSeconds, memory }) for the given process ids.
function readProcesses(pids) {
  return new Promise((resolve) => {
    if (!pids.length) return resolve(new Map());
    const done = (rows) => resolve(new Map(rows.filter((row) => row)));
    if (process.platform === "win32") {
      const script =
        "Get-Process -Id " +
        pids.join(",") +
        " -ErrorAction SilentlyContinue | ForEach-Object { \"$($_.Id) $($_.CPU) $($_.WorkingSet64)\" }";
      execFile(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", script],
        { windowsHide: true, timeout: 5000 },
        (error, stdout = "") =>
          done(
            stdout.split(/\r?\n/).map((line) => {
              const [pid, cpu, mem] = line.trim().split(/\s+/);
              return pid
                ? [Number(pid), { cpuSeconds: Number(cpu) || 0, memory: Number(mem) || 0 }]
                : null;
            }),
          ),
      );
      return;
    }
    execFile(
      "ps",
      ["-o", "pid=,time=,rss=", "-p", pids.join(",")],
      { timeout: 5000 },
      (error, stdout = "") =>
        done(
          stdout.split("\n").map((line) => {
            const [pid, time, rss] = line.trim().split(/\s+/);
            if (!pid) return null;
            const parts = time.replace("-", ":").split(":").map(Number);
            let seconds = 0;
            for (const part of parts) seconds = seconds * 60 + part;
            return [Number(pid), { cpuSeconds: seconds, memory: Number(rss) * 1024 }];
          }),
        ),
    );
  });
}

// named: { label: pid }. CPU percentages are shares of the whole machine.
async function readLoad(named) {
  const now = Date.now();
  const seconds = Math.max(0.001, (now - lastAt) / 1000);
  const cpu = cpuTimes();
  const totalDelta = cpu.total - lastCpu.total;
  const systemCpu = totalDelta > 0 ? 100 * (1 - (cpu.idle - lastCpu.idle) / totalDelta) : 0;
  const cores = os.cpus().length;
  const pids = Object.values(named).filter(Boolean);
  const current = await readProcesses(pids);
  const processes = {};
  for (const [label, pid] of Object.entries(named)) {
    const now = current.get(pid);
    const before = lastProc.get(pid);
    processes[label] = now
      ? {
          cpu: before ? Math.max(0, (100 * (now.cpuSeconds - before.cpuSeconds)) / seconds / cores) : 0,
          memory: now.memory,
        }
      : null;
  }
  lastCpu = cpu;
  lastProc = current;
  lastAt = now;
  return {
    systemCpu,
    cores,
    memoryUsed: os.totalmem() - os.freemem(),
    memoryTotal: os.totalmem(),
    uptime: os.uptime(),
    processes,
  };
}

const loadPage = `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Treadline Host Load</title><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{font:16px system-ui;color:#143746;background:#e4edf1;margin:0;padding:24px}main{max-width:570px;margin:6vh auto;background:white;padding:24px 32px;border:1px solid #a0b8c3;border-radius:12px}
.row{margin:14px 0}.top{display:flex;justify-content:space-between}.bar{height:14px;background:#dbe6eb;border-radius:7px;overflow:hidden;margin-top:4px}.fill{height:100%;background:#2b8a5a;width:0;transition:width .4s}
.warn{background:#c98a12}.bad{background:#c0392b}#verdict{font-weight:600}small{color:#455e68}</style>
<main><h1>Host load</h1><p id="verdict">Reading…</p>
<div id="rows"></div><small id="note">Updates every 2 seconds. CPU is a share of the whole computer.</small></main>
<script>
const mb=(b)=>(b/1048576).toFixed(0)+" MB";
function row(label,pct,text){const cls=pct>80?"bad":pct>50?"warn":"";return '<div class="row"><div class="top"><span>'+label+'</span><span>'+text+'</span></div><div class="bar"><div class="fill '+cls+'" style="width:'+Math.min(100,pct).toFixed(1)+'%"></div></div></div>'}
async function tick(){try{const d=await (await fetch("/load.json",{cache:"no-store"})).json();
const g=d.processes.game,t=d.processes.tunnel,ours=(g?g.cpu:0)+(t?t.cpu:0);
document.getElementById("verdict").textContent=ours<10?"Light. Treadline uses "+ours.toFixed(1)+"% of the CPU.":ours<30?"Moderate. Treadline uses "+ours.toFixed(1)+"% of the CPU.":"Heavy. Treadline uses "+ours.toFixed(1)+"% of the CPU.";
const mem=100*d.memoryUsed/d.memoryTotal;
document.getElementById("rows").innerHTML=
row("Whole computer CPU ("+d.cores+" cores)",d.systemCpu,d.systemCpu.toFixed(1)+"%")+
row("Game server CPU",g?g.cpu:0,g?g.cpu.toFixed(1)+"% · "+mb(g.memory):"not running")+
row("Cloudflare tunnel CPU",t?t.cpu:0,t?t.cpu.toFixed(1)+"% · "+mb(t.memory):"not running")+
row("Whole computer memory",mem,mb(d.memoryUsed)+" of "+mb(d.memoryTotal));}
catch(e){document.getElementById("verdict").textContent="Treadline Host is not responding."}}
tick();setInterval(tick,2000);
</script></html>`;

module.exports = { readLoad, loadPage };
