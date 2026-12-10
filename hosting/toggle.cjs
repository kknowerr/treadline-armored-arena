const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { mkdir, readFile, writeFile } = require("node:fs/promises");
const http = require("node:http");
const { homedir } = require("node:os");
const path = require("node:path");

const loopback = "127.0.0.1";
const controlPort = 47863;
const gamePort = Number(process.env.TREADLINE_PORT || 3307);
const folder = path.join(homedir(), ".treadline-host");
const keyFile = path.join(folder, "control-key");
const lan = process.argv.includes("--lan");
const token = randomBytes(32).toString("hex");
const children = [];
let closing = false;

function run(executable, args, options = {}) {
  const child = spawn(executable, args, { stdio: "inherit", ...options });
  children.push(child);
  child.on("error", (error) => {
    console.error(error.message);
    if (error.code === "ENOENT" && executable === "cloudflared")
      console.error(
        "Install Cloudflare's cloudflared and reopen the launcher.",
      );
    stop(1);
  });
  child.on("exit", () => {
    if (!closing) {
      console.error(executable + " stopped.");
      stop(1);
    }
  });
  return child;
}

function stop(code = 0) {
  if (closing) return;
  closing = true;
  process.exitCode = code;
  control.close();
  for (const child of children) child.kill();
  console.log("Treadline hosting is off.");
}

const control = http.createServer((request, response) => {
  if (
    request.method !== "POST" ||
    request.url !== "/stop" ||
    request.headers.authorization !== "Bearer " + token
  ) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader("Connection", "close");
  response.end("Treadline hosting is off.\n", stop);
});

async function toggleOff() {
  const key = (await readFile(keyFile, "utf8")).trim();
  const result = await fetch(
    "http://" + loopback + ":" + controlPort + "/stop",
    {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(3000),
    },
  );
  if (!result.ok)
    throw new Error("Could not identify the running Treadline host.");
  console.log((await result.text()).trim());
}

async function start() {
  await mkdir(folder, { recursive: true, mode: 0o700 });
  await writeFile(keyFile, token + "\n", { mode: 0o600 });
  const game = run(
    process.execPath,
    [path.join(__dirname, "../duel/host.cjs")],
    {
      env: {
        ...process.env,
        HOST: lan ? "0.0.0.0" : loopback,
        PORT: String(gamePort),
        TREADLINE_FRIENDS_FILE: path.join(folder, "friends.json"),
      },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  game.stdout.on("data", (chunk) => process.stdout.write(chunk));
  // Wait for the actual process to bind before connecting the tunnel.
  game.stdout.once("data", () => {
    if (!lan && !closing)
      run("cloudflared", [
        "tunnel",
        "--url",
        "http://" + loopback + ":" + gamePort,
        "--no-autoupdate",
      ]);
  });
  if (process.platform === "darwin" && !lan) {
    // Keep the host awake while idle. macOS still controls lid-close sleep.
    run("/usr/bin/caffeinate", ["-i", "-w", String(process.pid)]);
  }
  console.log("Hosting started. Run this same launcher again to turn it off.");
  if (!lan)
    console.log("Share the https://…trycloudflare.com link printed below.");
}

control.once("error", (error) => {
  (error.code === "EADDRINUSE" ? toggleOff() : Promise.reject(error)).catch(
    (failure) => {
      console.error(failure.message);
      process.exitCode = 1;
    },
  );
});
control.listen(controlPort, loopback, () =>
  start().catch((error) => {
    console.error(error.message);
    stop(1);
  }),
);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.on(signal, () => stop());
