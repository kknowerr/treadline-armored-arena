const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs/promises");
const http = require("node:http");
const { homedir } = require("node:os");
const path = require("node:path");
const { readLoad, loadPage } = require("./load.cjs");
const { setTimeout: delay } = require("node:timers/promises");

const loopback = "127.0.0.1";
const dashboard = "http://" + loopback + ":47863";
const folder =
  process.env.TREADLINE_HOST_DIR || path.join(homedir(), ".treadline-host");
const keyFile = path.join(folder, "control-key");
const logFile = path.join(folder, "host.log");
const hostnameFile = path.join(folder, "public-hostname");
const tunnelConfig = path.join(folder, "cloudflared.yml");

async function loadPublicUrl() {
  const raw = await fs.readFile(hostnameFile, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return "";
  });
  if (!raw) return "";
  const hostname = raw.trim().toLowerCase();
  const dnsName =
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (hostname.length > 253 || !dnsName.test(hostname))
    throw new Error("Invalid hostname in " + hostnameFile);
  await fs.access(tunnelConfig);
  return "https://" + hostname;
}
const lan = process.argv.includes("--lan");
const statusOnly = process.argv.includes("--status");

function openDashboard() {
  console.log("Treadline Host · " + dashboard);
  const command =
    process.platform === "darwin"
      ? "open"
      : process.platform === "win32"
        ? "explorer.exe"
        : null;
  if (command && !process.env.TREADLINE_NO_BROWSER) {
    const browser = spawn(command, [dashboard], { stdio: "ignore" });
    browser.on("error", () => {});
    browser.unref();
  }
}

async function running() {
  const response = await fetch(dashboard + "/status", {
    signal: AbortSignal.timeout(750),
  }).catch(() => null);
  return response?.ok && response.headers.get("x-treadline-host") === "1";
}

async function toggle() {
  if (statusOnly) {
    if (await running()) openDashboard();
    else console.log("Treadline hosting is off.");
    return;
  }
  const existingKey = await fs.readFile(keyFile, "utf8").catch(() => "");
  // Also recognizes hosts launched by the previous version of this toggle.
  if (existingKey) {
    const result = await fetch(dashboard + "/stop", {
      method: "POST",
      headers: { Authorization: "Bearer " + existingKey.trim() },
      signal: AbortSignal.timeout(1200),
    }).catch(() => null);
    if (result?.ok) {
      console.log((await result.text()).trim());
      return;
    }
  }

  await fs.mkdir(folder, { recursive: true, mode: 0o700 });
  const log = await fs.open(logFile, "a", 0o600);
  const service = spawn(
    process.execPath,
    [__filename, "--serve", ...(lan ? ["--lan"] : [])],
    {
      detached: true,
      windowsHide: true,
      stdio: ["ignore", log.fd, log.fd],
    },
  );
  let failure;
  service.on("error", (error) => {
    failure = error;
  });
  service.unref();
  await log.close();

  for (let attempt = 0; attempt < 40; attempt++) {
    if (failure) throw failure;
    if (await running()) {
      openDashboard();
      console.log(
        "Hosting runs in the background. Open this launcher again to stop it.",
      );
      return;
    }
    if (service.exitCode !== null) break;
    await delay(125);
  }
  throw new Error(
    "Treadline could not start. Open " + logFile + " for details.",
  );
}

function host() {
  const gamePort = Number(process.env.TREADLINE_PORT || 3307);
  const local = "http://" + loopback + ":" + gamePort;
  const token = randomBytes(32).toString("hex");
  const children = new Set();
  let closing = false;
  let retry;
  let retrySeconds = 15;
  let gameReady = false;
  let message = "Starting the game server…";
  let publicUrl = "";
  let namedUrl = "";
  let lanUrls = [];
  let gamePid = 0;
  let tunnelPid = 0;

  function child(executable, args, options = {}) {
    const process = spawn(executable, args, {
      windowsHide: true,
      stdio: ["ignore", "ignore", "inherit"],
      ...options,
    });
    children.add(process);
    process.once("close", () => children.delete(process));
    return process;
  }

  function startTunnel() {
    if (closing) return;
    message = namedUrl
      ? "Connecting the bookmarkable Cloudflare address… The local game is ready."
      : "Requesting a public link from Cloudflare… The local game is ready.";
    let output = "";
    let rateLimited = false;
    let nextUrl = namedUrl;
    let failedToLaunch = false;
    const cloud = child(
      "cloudflared",
      namedUrl
        ? ["tunnel", "--config", tunnelConfig, "--no-autoupdate", "run"]
        : ["tunnel", "--url", local, "--no-autoupdate"],
      {
        stdio: ["ignore", "ignore", "pipe"],
      },
    );
    tunnelPid = cloud.pid || 0;
    cloud.stderr.setEncoding("utf8");
    cloud.stderr.on("data", (chunk) => {
      process.stderr.write(chunk);
      output = (output + chunk).slice(-8192);
      rateLimited ||= /(?:status|HTTP)\s+429/i.test(output);
      nextUrl ||=
        output.match(
          /https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|\|)/i,
        )?.[0] || "";
      if (nextUrl && output.includes("Registered tunnel connection")) {
        publicUrl = nextUrl;
        message = "Public link is ready. Open it before creating a room.";
        retrySeconds = 15;
      }
    });
    cloud.once("error", (error) => {
      console.error(error.message);
      if (error.code === "ENOENT") {
        failedToLaunch = true;
        message =
          "Local game is ready. Install cloudflared, then restart Treadline Host for a public link.";
      }
    });
    cloud.once("close", () => {
      if (closing || failedToLaunch) return;
      publicUrl = "";
      const reason = rateLimited
        ? "Cloudflare rate-limited the public link (HTTP 429)."
        : "The public tunnel disconnected.";
      message =
        reason +
        " The local game is ready. Retrying in " +
        retrySeconds +
        " seconds.";
      console.log(message);
      retry = setTimeout(startTunnel, retrySeconds * 1000);
      retrySeconds = Math.min(300, retrySeconds * 2);
    });
  }

  function stop(code = 0) {
    if (closing) return;
    closing = true;
    process.exitCode = code;
    clearTimeout(retry);
    control.close();
    control.closeIdleConnections();
    for (const instance of children) instance.kill();
  }

  const control = http.createServer((request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Connection", "close");
    if (
      request.method === "POST" &&
      request.url === "/stop" &&
      request.headers.authorization === "Bearer " + token
    ) {
      response.end("Treadline hosting is off.\n", () => stop());
      return;
    }
    if (request.method === "GET" && request.url === "/load") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end(loadPage);
      return;
    }
    if (request.method === "GET" && request.url === "/load.json") {
      readLoad({ game: gamePid, tunnel: tunnelPid }).then(
        (load) => {
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify(load));
        },
        () => response.writeHead(500).end(),
      );
      return;
    }
    if (request.method === "GET" && request.url === "/status") {
      response.setHeader("Content-Type", "application/json");
      response.setHeader("X-Treadline-Host", "1");
      response.end(
        JSON.stringify({ gameReady, local, publicUrl, namedUrl, message }),
      );
      return;
    }
    if (request.method !== "GET" || request.url !== "/") {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("Content-Type", "text/html; charset=utf-8");
    response.end(`<!doctype html><html lang="en"><meta charset="utf-8">
<title>Treadline Host</title><meta name="viewport" content="width=device-width, initial-scale=1">
${publicUrl || (lan && gameReady) ? "" : '<meta http-equiv="refresh" content="4">'}
<style>body{font:16px system-ui;color:#143746;background:#e4edf1;margin:0;padding:24px}main{max-width:570px;margin:8vh auto;background:white;padding:24px 32px;border:1px solid #a0b8c3;border-radius:12px}a{color:#0c6589;overflow-wrap:anywhere}small{display:block;color:#455e68;margin-top:22px}</style>
<main><h1>Treadline Host</h1><p>${message}</p>
${publicUrl ? `<p><a href="${publicUrl}">${publicUrl}</a></p>` : namedUrl ? `<p>Bookmarkable address · ${namedUrl}</p>` : ""}
${gameReady ? `<p><a href="${local}">Open local game</a></p>` : ""}
${lanUrls.map((url) => `<p><a href="${url}">${url}</a></p>`).join("")}
<p><a href="/load">Hardware load</a></p>
<small>You can close this page while hosting. Open the Desktop launcher again to stop hosting.</small>
</main></html>`);
  });

  control.once("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  control.listen(47863, loopback, async () => {
    try {
      let configError;
      if (!lan) {
        try {
          namedUrl = await loadPublicUrl();
        } catch (error) {
          configError = error;
          console.error(error.message);
        }
      }
      await fs.writeFile(keyFile, token + "\n", { mode: 0o600 });
      if (closing) return;
      const game = child(
        process.execPath,
        [path.join(__dirname, "../duel/host.cjs")],
        {
          env: {
            ...process.env,
            HOST: lan ? "0.0.0.0" : loopback,
            PORT: String(gamePort),
            TREADLINE_FRIENDS_FILE: path.join(folder, "friends.json"),
            // The game asks for a password only if this file exists.
            TREADLINE_PASSWORD_FILE: path.join(folder, "password"),
          },
          stdio: ["ignore", "pipe", "inherit"],
        },
      );
      gamePid = game.pid || 0;
      game.on("error", (error) => console.error(error.message));
      game.once("close", () => stop(1));
      game.stdout.setEncoding("utf8");
      game.stdout.on("data", (chunk) => {
        process.stdout.write(chunk);
        if (lan)
          lanUrls.push(...(chunk.match(/http:\/\/(?:\d+\.){3}\d+:\d+/g) || []));
        if (gameReady || closing) return;
        gameReady = true;
        if (lan) message = "Local network game is ready.";
        else if (configError)
          message =
            "Local game is ready. Check the named Cloudflare tunnel files in the host folder.";
        else startTunnel();
      });
      if (process.platform === "darwin") {
        const keepAwake = child("/usr/bin/caffeinate", [
          "-i",
          "-w",
          String(process.pid),
        ]);
        keepAwake.on("error", (error) => console.error(error.message));
      }
    } catch (error) {
      console.error(error.message);
      stop(1);
    }
  });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(signal, () => stop());
}

if (process.argv.includes("--serve")) host();
else
  toggle().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
