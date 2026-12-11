const { createHash } = require("node:crypto");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { WebSocketServer } = require("ws");
const {
  snapshot,
  roomCode,
  makePlayer,
  action,
  tick,
  killOwned,
  shopAction,
  resetRound,
  pause,
  unpause,
} = require("./combat.cjs");
const Training = require("./training.cjs");
const contacts = require("./contacts.cjs");
const rooms = new Map(),
  grace = 30000;
const assets = new Set([
  "index.html",
  "client.js",
  "motion.js",
  "map.js",
  "renderers/arena.js",
  "loadouts.js",
  "settings.js",
  "armory.js",
  "training.js",
  "tank-select.js",
  "touch.js",
  "matchup.js",
  "sound.js",
  "manifest.webmanifest",
  "social.js",
  "style.css",
  ...["common", "special", "soldier", "tesla", "projectiles", "effects", "index"].map(
    (n) => "renderers/" + n + ".js",
  ),
]);
// Cloudflare lets browsers keep scripts for hours. The page therefore links to
// a folder named after the current files, so a normal refresh gets every change.
function buildId() {
  const hash = createHash("sha256");
  for (const name of assets)
    hash.update(name + fs.statSync(path.join(__dirname, name)).mtimeMs);
  return hash.digest("hex").slice(0, 12);
}
const server = http.createServer((req, res) => {
  const name =
    req.url
      .split("?")[0]
      .slice(1)
      .replace(/^v\/[0-9a-f]{12}\//, "") || "index.html";
  if (name === "healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("ready");
  }
  if (!assets.has(name)) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    "Content-Type": name.endsWith(".js")
      ? "text/javascript"
      : name.endsWith(".css")
        ? "text/css"
        : name.endsWith(".webmanifest")
          ? "application/manifest+json"
          : "text/html",
    "Cache-Control": "no-cache",
  });
  if (name === "index.html") {
    const page = fs.readFileSync(path.join(__dirname, name), "utf8");
    const prefix = "v/" + buildId() + "/";
    return res.end(
      page.replace(/(src|href)="(?=[\w/]+\.(?:js|css)")/g, `$1="${prefix}`),
    );
  }
  fs.createReadStream(path.join(__dirname, name)).pipe(res);
});
const sockets = new WebSocketServer({
  server,
  path: "/play",
  maxPayload: 4096,
  perMessageDeflate: false,
});
const send = (ws, m) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
};
// Names are shown to the opponent, so keep them short and on one line.
function playerName(raw) {
  const name = String(typeof raw === "string" ? raw : "")
    .normalize("NFC")
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return [...name].slice(0, 16).join("").trim() || "Player";
}
function detach(room, player) {
  room.players.delete(player.id);
  killOwned(room, player.id);
  pause(room, Date.now());
  if (![...room.players.values()].some((p) => !p.bot)) rooms.delete(room.code);
  for (const p of room.players.values()) {
    p.queue.length = 0;
    send(p.ws, {
      type: "waiting",
      detail: "Seat open. Share the room link to play again.",
    });
  }
}
sockets.on("connection", (ws) => {
  let room, player;
  ws.alive = true;
  ws.on("error", () => {});
  ws.on("pong", () => {
    ws.alive = true;
  });
  ws.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (contacts.handle(ws, m, player ? room : null)) return;
    const error = (detail) => send(ws, { type: "error", detail });
    if (m.type === "ping") return send(ws, { type: "pong", sent: m.sent });
    if (!player) {
      if (!["create", "join", "resume"].includes(m.type)) return;
      if (m.type === "create") {
        let code;
        do {
          code = roomCode();
        } while (rooms.has(code));
        room = {
          code,
          players: new Map(),
          started: false,
          mode: ["relay", "training"].includes(m.mode) ? m.mode : "duel",
          map: m.mode === "training" ? "range" : "yard",
          round: 1,
          phase: "fight",
          bullets: [],
          missiles: [],
          grenades: [],
          fields: [],
          snapshotSeq: 0,
        };
        rooms.set(code, room);
      } else room = rooms.get(String(m.code).toUpperCase());
      if (!room)
        return error("Room not found. Create a new room or check the code.");
      if (m.type === "resume") {
        player = [...room.players.values()].find((p) => p.token === m.token);
        if (!player) return error("Your seat expired. Join the room again.");
        const previous = player.ws;
        player.ws = ws;
        if (previous && previous !== ws) previous.close();
      } else {
        if (room.players.size >= 2) return error("Both seats are taken.");
        const slot = [...room.players.values()].some((p) => p.spawnX < 2500)
          ? 1
          : 0;
        player = makePlayer(
          ws,
          Object.hasOwn(require("./loadouts.js").classes, m.classId)
            ? m.classId
            : "soldier",
          slot,
        );
        player.name = playerName(m.name);
        room.players.set(player.id, player);
        if (room.mode === "training") Training.start(room, player);
        else if (room.players.size === 2) resetRound(room, true);
      }
      player.queue.length = 0;
      player.expires = 0;
      send(ws, {
        type: "joined",
        id: player.id,
        code: room.code,
        token: player.token,
      });
      room.started =
        room.players.size === 2 &&
        [...room.players.values()].every(
          (p) => p.bot || p.ws?.readyState === 1,
        );
      if (room.started) unpause(room, Date.now());
      if (ws.contact) contacts.handle(ws, { type: "friendRefresh" }, room);
      snapshot(room);
      return;
    }
    if (player.ws !== ws) return;
    if (m.type === "leave") {
      detach(room, player);
      player = null;
      room = null;
      return;
    }
    if (["buy", "ready", "tank"].includes(m.type)) {
      shopAction(room, player, m);
      return;
    }
    if (m.type === "training") {
      Training.command(room, player, m);
      return;
    }
    if (room.phase !== "fight" || Date.now() < room.startsAt) return;
    if (!room.started || m.life !== player.life || !player.alive) return;
    if (m.type === "inputs") {
      if (!Array.isArray(m.samples) || m.samples.length > 8) return;
      for (const i of m.samples) {
        if (
          !i ||
          !Number.isSafeInteger(i.seq) ||
          i.seq <= (player.queue.at(-1)?.seq ?? player.lastProcessedInput) ||
          !Number.isFinite(i.angle) ||
          // Sticks move in any direction. Speed does not depend on the length.
          ![i.x, i.y].every((n) => Number.isFinite(n) && Math.abs(n) <= 1)
        )
          continue;
        if (player.queue.length >= 12) player.queue.shift();
        player.queue.push({
          seq: i.seq,
          x: i.x,
          y: i.y,
          angle: i.angle,
          fire: i.fire === true,
          dash: Number.isFinite(i.dash) ? i.dash : undefined,
        });
      }
    } else if (m.type !== "shoot") action(room, player, m);
  });
  ws.on("close", () => {
    contacts.disconnect(ws);
    if (!player || player.ws !== ws) return;
    player.ws = null;
    player.expires = Date.now() + grace;
    pause(room, Date.now());
    for (const p of room.players.values()) {
      p.queue.length = 0;
      send(p.ws, {
        type: "waiting",
        detail: "Opponent disconnected. Holding their seat for 30 seconds.",
      });
    }
  });
});
let then = performance.now(),
  debt = 0,
  frame = 0;
setInterval(() => {
  const now = performance.now(),
    wall = Date.now();
  debt += Math.min(100, now - then);
  then = now;
  while (debt >= 1000 / 60) {
    debt -= 1000 / 60;
    frame++;
    for (const room of rooms.values()) {
      for (const p of room.players.values())
        if (!p.ws && p.expires <= wall) detach(room, p);
      if (room.started) {
        Training.step(room, wall);
        tick(room, wall);
      }
      if (frame % (room.started ? 3 : 60) === 0) snapshot(room);
    }
  }
}, 8);
setInterval(() => {
  for (const socket of sockets.clients) {
    if (!socket.alive) {
      socket.terminate();
      continue;
    }
    socket.alive = false;
    socket.ping();
  }
}, 10000).unref();
server.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "0.0.0.0",
  () => {
    const port = server.address().port;
    console.log("Treadline duel: http://localhost:" + port);
    for (const net of Object.values(os.networkInterfaces()).flat())
      if (
        process.env.HOST !== "127.0.0.1" &&
        net?.family === "IPv4" &&
        !net.internal
      )
        console.log("LAN: http://" + net.address + ":" + port);
  },
);
