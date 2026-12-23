const { createHash, scrypt, scryptSync, timingSafeEqual } = require("node:crypto");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { WebSocketServer } = require("ws");
const {
  snapshot: sendSnapshot,
  roomCode,
  makePlayer,
  action,
  tick,
  killOwned,
  shopAction,
  resetRound,
  resign,
  pause,
  unpause,
  respawn,
  checkRound,
  checkReady,
  leaveField,
  connected,
  hostOf,
} = require("./combat.cjs");
const Latency = require("./latency.cjs");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Training = require("./training.cjs");
const Bots = require("./bots.cjs");
const contacts = require("./contacts.cjs");
const Tools = require("./match-tools.cjs");
const Yard = require("./yard.cjs");
const rooms = new Map(),
  grace = 30000;
// Freight measures about 126 kB/s per recipient before compression. Budget
// one Mbps per stream across all rooms, including reserved reconnect seats.
const upload = Number(process.env.TREADLINE_UPLOAD_MBPS);
const streamLimit = Number.isFinite(upload) && upload > 0 ? Math.max(1, Math.floor(upload)) : 16;
function streamsLeft() {
  let free = streamLimit;
  for (const room of rooms.values()) {
    free -= room.spectators?.length || 0;
    for (const p of room.players.values()) if (!p.bot) free--;
  }
  return Math.max(0, free);
}
// A room that never starts would hold a stream forever, so a lone pilot's
// lobby closes after a while and each network can hold only a few at once.
const lobbyLife = Number(process.env.TREADLINE_LOBBY_MINUTES) * 60000 || 10 * 60000,
  lobbiesPerAddress = Number(process.env.TREADLINE_LOBBIES_PER_ADDRESS) || 6;
const humans = (room) => [...room.players.values()].filter((p) => !p.bot);
function openLobbies(address) {
  let count = 0;
  for (const room of rooms.values())
    if (!room.everLive && humans(room).some((p) => p.ws?.address === address)) count++;
  return count;
}
function expireLobbies(now) {
  for (const room of rooms.values()) {
    if (room.live) room.everLive = true;
    if (room.everLive || humans(room).length > 1 || now - (room.createdAt || now) < lobbyLife) continue;
    rooms.delete(room.code);
    const detail = "Room closed after " + Math.round(lobbyLife / 60000) + " minutes without a match.";
    for (const p of humans(room)) send(p.ws, { type: "error", roomClosed: true, detail });
    for (const s of room.spectators || []) send(s.ws, { type: "error", roomClosed: true, detail });
    room.spectators = [];
  }
}
const fullMessage = "Host upload limit reached (" + streamLimit + " connections). Try again when someone leaves.";
function snapshot(room, now) {
  contacts.finishMastery(room);
  // A removed bot or departing pilot must not leave a spectator with no view.
  for (const s of room.spectators || [])
    if (!room.players.has(s.follow)) Tools.follow(room, s, 0);
  // Only send lobby information while waiting, never on the combat hot path.
  const lobby = room.started || room.held ? undefined : {
    limit: streamLimit, free: streamsLeft(),
    reconnecting: seated(room).filter(p => !connected(p)).map(p => p.id),
  };
  sendSnapshot(room, now, lobby);
}
const assets = new Set([
  "index.html",
  "garage.html",
  "mule.js",
  "client.js",
  "reconnect.js",
  "network-clock.js",
  "orbital-camera.js",
  "motion.js",
  "map.js",
  "renderers/arena.js",
  "renderers/themes.js",
  "loadouts.js",
  "settings.js",
  "armory.js",
  "control.js",
  "armory-icons.js",
  "training.js",
  "tanks.html",
  "tanks.js",
  "sim-data.json",
  "tank-select.js",
  "hangar.js",
  "mastery.js",
  "selection.js",
  "tank-art.js",
  "vista.js",
  "night-ops.css",
  "fonts/Barlow-OFL.txt",
  "fonts/Barlow500.ttf",
  "fonts/Barlow700.ttf",
  "fonts/BarlowCondensed700.ttf",
  "touch.js",
  "rail-tap.js",
  "steering-keys.js",
  "skills.js",
  "matchup.js",
  "board.js",
  "sound.js",
  "manifest.webmanifest",
  "social.js",
  "match-tools.js",
  "style.css",
  "fonts/BlackOpsOne-Regular.ttf",
  "fonts/OFL.txt",
  ...["common", "special", "soldier", "tesla", "mountaineer", "hive", "flamer", "warden", "sapper", "lodestone", "lancer", "mirage", "juggernaut", "projectiles", "effects", "index"].map(
    (n) => "renderers/" + n + ".js",
  ),
]);
// An optional password for the whole game. It comes from TREADLINE_PASSWORD
// or the file named by TREADLINE_PASSWORD_FILE, never from the checkout, and
// only the host ever sees it. With neither set, the game is open.
function loadPassword() {
  if (process.env.TREADLINE_PASSWORD) return process.env.TREADLINE_PASSWORD;
  const file = process.env.TREADLINE_PASSWORD_FILE;
  if (!file) return "";
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch (error) {
    if (error.code === "ENOENT") return "";
    throw error;
  }
}
const password = loadPassword();
// The session cookie is a slow key derived from the password, so it survives
// restarts and stops working as soon as the password changes. A sign-in
// derives the same key from what was typed and compares the two.
const keyOf = (text) => scryptSync(text, "treadline session", 32).toString("hex");
const session = password && keyOf(password);
const COOKIE = "treadline_session";
// Compares in constant time. Texts of different lengths never match.
const sameText = (a, b) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
function signedIn(req) {
  if (!password) return true;
  const cookies = (req.headers.cookie || "").split(";").map((c) => c.trim());
  const mine = cookies.find((c) => c.startsWith(COOKIE + "="));
  return !!mine && sameText(mine.slice(COOKIE.length + 1), session);
}
// Only paths on this site can follow a sign-in.
const returnPath = (raw) =>
  typeof raw === "string" && /^\/(?![/\\])/.test(raw) ? raw : "/";
const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
function signInPage(res, next, wrong) {
  res.writeHead(wrong ? 403 : 401, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Treadline</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#1f2b27;font:16px system-ui,sans-serif;color:#22302b}
form{background:#f4ecd2;border:3px solid #c99a3c;border-radius:10px;padding:28px 30px;width:min(300px,80vw);display:grid;gap:12px}
h1{margin:0;font-size:24px;letter-spacing:.04em}
input,button{font:inherit;padding:10px;border-radius:6px;border:2px solid #6d6a58}
button{background:#2f8f5b;color:#fff;border-color:#226a43;font-weight:700;cursor:pointer}
p{margin:0;color:#a33b32;font-size:14px}
</style></head><body>
<form method="post" action="/login">
<h1>TREADLINE</h1>
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" autofocus required />
<input type="hidden" name="next" value="${escapeHtml(next)}" />
${wrong ? "<p>That password is not right.</p>" : ""}
<button type="submit">Enter</button>
</form></body></html>`);
}
// Hashing a guess is slow on purpose, so it runs off the game loop, one
// guess at a time per address and only a few at once overall.
const signInTries = limiter(10, 60000), hashing = new Set();
let hashesRunning = 0;
function login(req, res) {
  const address = clientAddress(req);
  let body = "";
  req.setEncoding("utf8");
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 2048) req.destroy();
  });
  req.on("end", () => {
    const form = new URLSearchParams(body),
      next = returnPath(form.get("next"));
    if (hashing.has(address) || hashesRunning >= 4 || !signInTries(address))
      return setTimeout(() => signInPage(res, next, true), 1000);
    hashing.add(address);
    hashesRunning++;
    scrypt(form.get("password") || "", "treadline session", 32, (error, key) => {
      hashing.delete(address);
      hashesRunning--;
      if (error || !sameText(key.toString("hex"), session))
        // Each wrong guess waits a second, which keeps guessing slow.
        return setTimeout(() => signInPage(res, next, true), 1000);
      signedInReply(req, res, next);
    });
  });
}
function signedInReply(req, res, next) {
    const secure =
      req.headers["x-forwarded-proto"] === "https" || /"https"/.test(req.headers["cf-visitor"] || "");
    res.writeHead(303, {
      Location: next,
      "Set-Cookie":
        `${COOKIE}=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` +
        (secure ? "; Secure" : ""),
      "Cache-Control": "no-store",
    });
    res.end();
}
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
  if (password && name === "login" && req.method === "POST") return login(req, res);
  if (!signedIn(req)) {
    if (name === "index.html" || name === "login") return signInPage(res, returnPath(req.url), false);
    res.writeHead(401);
    return res.end();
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
          : name.endsWith(".json")
            ? "application/json"
          : name.endsWith(".ttf")
            ? "font/ttf"
            : name.endsWith(".txt")
              ? "text/plain"
              : "text/html",
    // The font never changes, and its folder is named after the build.
    "Cache-Control": name.endsWith(".ttf") ? "max-age=604800" : "no-cache",
  });
  if (name === "index.html") {
    const page = fs.readFileSync(path.join(__dirname, name), "utf8");
    const prefix = "v/" + buildId() + "/";
    return res.end(
      page.replace(/(src|href)="(?=[\w/-]+\.(?:js|css|ttf|html)")/g, `$1="${prefix}`),
    );
  }
  fs.createReadStream(path.join(__dirname, name)).pipe(res);
});
const sockets = new WebSocketServer({
  server,
  path: "/play",
  maxPayload: 4096,
  verifyClient: ({ req }) => signedIn(req),
  // Snapshots repeat most of the last one, so compression saves nearly all of
  // the upload that larger rooms need.
  perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 3 } },
});
const send = (ws, m) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
};
// Ranked rooms are opt-in. A pilot can hold one ranked seat, including
// during the ordinary reconnect grace period.
const Ratings = require("./ratings.cjs");
let ratings;
try { ratings = Ratings.open(); }
catch (e) { console.error("Ranked queue unavailable:",e.message); }
function profile(ws, detail) {
  if (!ws?.contact?.account) return;
  send(ws,{ type:"rating", profile:ratings?.profile(ws.contact.id), detail });
}
function settleRanked(room,reason) {
  if (!room.ranked || room.settled || room.phase !== "finished") return;
  const unrated = ratings?.unrated(room);
  if (unrated) {
    room.settled = true;
    for (const p of seated(room)) profile(p.ws, unrated);
    return;
  }
  try {
    const pilots = ratings.settle(room,reason);
    for (const p of pilots) {
      const {elo,history} = ratings.profile(p.pilotId);
      p.rankResult = {elo,delta:history[0].delta};
      profile(p.ws);
    }
  } catch (e) {
    room.settled=true;
    console.error("Could not save ranked result:",e.message);
    for (const p of seated(room)) profile(p.ws,"Result could not be saved. Ratings unchanged.");
  }
}
// What a passed vote does to the room.
const effects = {
  paused(room) {
    refresh(room);
  },
  resumed(room) {
    refresh(room);
  },
  resigned(room, team) {
    Ratings.markEarlyExit(room);
    resign(room, team);
    settleRanked(room,"resigned");
  },
  notice(room, result) {
    const m = { type: "voted", ...result };
    for (const p of room.players.values()) send(p.ws, m);
    for (const s of room.spectators || []) send(s.ws, m);
  },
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
const seated = (room) => [...room.players.values()];
const teamOf = (room, team) => seated(room).filter((p) => p.team === team);
const seats = (room) =>
  room.mode === "ffa" ? Kit.ffaRules(room).seats : 2 * room.teamSize;
// A duel starts once every seat is taken. It then carries on short-handed for
// as long as both teams have someone, and waits while anyone is disconnected.
// Free-for-all starts when the host says so, needs only two tanks and never
// waits for anyone who disconnects.
function refresh(room) {
  if (room.ranked && room.phase === "finished") {
    room.started = room.live = true;
    return;
  }
  if (room.mode === "ffa") {
    if (seated(room).length < 2) room.live = false;
    const here = seated(room).filter(connected);
    room.started =
      room.live && here.length >= 2 && here.some((p) => !p.bot) && !room.held;
    if (room.started) unpause(room, Date.now());
    else pause(room, Date.now());
    return;
  }
  const manned = [0, 1].every((team) => teamOf(room, team).length);
  if (!manned) room.live = false;
  else if (!room.live && (!room.ranked || seated(room).every(connected)) && seated(room).length === seats(room) && !seated(room).some((p) => p.choosing)) {
    room.live = true;
    if (room.mode !== "training") resetRound(room, true);
  }
  room.started = room.live && seated(room).every(connected) && !room.held;
  if (room.started) unpause(room, Date.now());
  else pause(room, Date.now());
}
// Puts a player in a team's first open place.
function seat(room, player, team) {
  const taken = teamOf(room, team).map((p) => p.lane);
  player.team = team;
  player.teamSize = room.teamSize;
  player.lane = Array.from({length:room.teamSize},(_,i)=>i).find((lane) => !taken.includes(lane));
}
// Someone who fills a seat during a match plays from the next round, with the
// credits their team has been paid so far.
function joinLate(room, player) {
  if (room.mode === "ffa") {
    leaveField(player, 0);
    player.ready = true;
    return;
  }
  if (room.mode === "scrapyard") {
    // A late crew member starts with the round credits paid so far and
    // rolls out at base on the next tick.
    player.credits = 6 * ((room.control?.round || 1) - 1);
    player.alive = false;
    player.respawnAt = 0;
    return;
  }
  const mate = teamOf(room, player.team).find((p) => p !== player);
  player.wins = mate.wins;
  player.lossStreak = mate.lossStreak;
  const paid = room.round - (room.phase === "fight" ? 1 : 0);
  for (let round = 1; round <= paid; round++)
    player.credits += Kit.roundCredits(round);
  player.alive = false;
  player.hp = 0;
}
// An open team seat, or the smaller team's. Everyone in free-for-all is a team.
function openTeam(room) {
  if (room.mode === "ffa")
    return [...Array(seats(room)).keys()].find((id) => !teamOf(room, id).length);
  return teamOf(room, 1).length < teamOf(room, 0).length ? 1 : 0;
}
// Lets the host fill empty seats with bots before the match starts.
function botCommand(room, player, m) {
  if (
    room.live ||
    player !== hostOf(room) ||
    room.mode === "training"
  )
    return;
  if (m.type === "start") {
    if (room.mode !== "ffa" || seated(room).length < 2 || seated(room).some((p) => p.choosing)) return;
    room.live = true;
    resetRound(room, true);
  }
  if (!room.ranked && Object.hasOwn(Bots.LEVELS, m.level)) {
    room.botLevel = m.level;
    for (const p of seated(room)) if (p.bot) p.botLevel = m.level;
  }
  const bot = room.players.get(m.remove);
  if (bot?.bot) room.players.delete(bot.id);
  const add = m.fill === true ? seats(room) : m.add === true ? 1 : 0;
  for (let i = 0; i < add && seated(room).length < seats(room); i++) {
    const chosen =
        room.mode !== "ffa" &&
        [0, 1].includes(m.team) &&
        teamOf(room, m.team).length < room.teamSize,
      team = chosen ? m.team : openTeam(room),
      tank = Bots.makeBot(room, team);
    seat(room, tank, team);
    respawn(tank, {}, room.map);
    room.players.set(tank.id, tank);
  }
  refresh(room);
  snapshot(room);
}
// Someone who joins a full room takes over a bot: its tank, team and credits.
// A destroyed bot goes first, so nobody has to take over in the middle of a
// fight if they can avoid it.
function takeOver(room, ws, m) {
  const bots = (room.mode === "scrapyard" ? teamOf(room, 0) : seated(room)).filter((p) => p.bot),
    player = bots.find((p) => !p.alive) || bots[0];
  player.bot = false;
  player.ws = ws;
  player.mind = null;
  player.ready = false;
  player.name = contacts.callsign(ws, playerName(m.name));
  if (Kit.pickable(m.classId) && !player.alive) {
    // Through the shop's own rules, so unusable equipment is refunded.
    shopAction(room, player, {
      type: "tank",
      classId: m.classId,
      round: room.round,
    });
  }
  return player;
}
function tellWaiting(room, detail) {
  for (const p of seated(room)) {
    p.queue.length = 0;
    send(p.ws, { type: "waiting", detail });
  }
}
function detach(room, player) {
  if (room.ranked && room.live && room.phase !== "finished") {
    room.held = room.vote = null;
    Ratings.markEarlyExit(room);
    resign(room,player.team);
    settleRanked(room,"forfeit");
  }
  room.players.delete(player.id);
  killOwned(room, player.id);
  if (!seated(room).some((p) => !p.bot)) {
    rooms.delete(room.code);
    for (const s of room.spectators || [])
      send(s.ws, { type: "error", roomClosed: true, detail: "Everyone left, so the room closed." });
    room.spectators = [];
  }
  refresh(room);
  if (room.live) {
    if (room.mode !== "ffa") checkRound(room);
    checkReady(room);
  }
  if (!room.started)
    tellWaiting(
      room,
      room.live
        ? "A player disconnected. Holding their seat for 30 seconds."
        : room.ranked ? "Seat open. Waiting for another ranked pilot."
          : "Seat open. Share the room link to play again.",
    );
}
// The tunnel connects from this machine, so behind it the visitor's address
// comes from Cloudflare's header. Direct connections use the socket address.
function clientAddress(req) {
  const direct = req?.socket?.remoteAddress || "";
  const forwarded = req?.headers?.["cf-connecting-ip"];
  const local = /^(::1|127\.|::ffff:127\.)/.test(direct);
  return local && typeof forwarded === "string" && forwarded ? forwarded.trim().slice(0, 64) : direct;
}
// Simple per-address counters: at most `limit` events per `window`.
function limiter(limit, window) {
  const seen = new Map();
  return (key, now = Date.now()) => {
    const recent = (seen.get(key) || []).filter((t) => now - t < window);
    if (recent.length >= limit) {
      seen.set(key, recent);
      return false;
    }
    recent.push(now);
    seen.set(key, recent);
    if (seen.size > 5000) for (const [k, v] of seen) if (!v.some((t) => now - t < window)) seen.delete(k);
    return true;
  };
}
// Room codes are short, so wrong guesses are limited per address.
const codeMisses = (() => {
  const seen = new Map(), limit = Number(process.env.TREADLINE_CODE_MISSES) || 12, window = 60000;
  const recent = (key, now) => (seen.get(key) || []).filter((t) => now - t < window);
  return {
    blocked: (key, now = Date.now()) => recent(key, now).length >= limit,
    add(key, now = Date.now()) {
      seen.set(key, [...recent(key, now), now]);
      if (seen.size > 5000) for (const [k] of seen) if (!recent(k, now).length) seen.delete(k);
    },
  };
})();
const guessMessage = "Too many wrong room codes. Wait a minute and try again.";
const accountLimit = limiter(Number(process.env.TREADLINE_ACCOUNTS_PER_DAY) || 5, 24 * 60 * 60 * 1000);
sockets.on("connection", (ws, req) => {
  let room, player, watcher;
  ws.address = clientAddress(req);
  ws.alive = true;
  ws.on("error", () => {});
  Latency.probe(ws);
  ws.on("pong", (data) => {
    if (Latency.acknowledge(ws, data)) ws.alive = true;
  });
  ws.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    // An expired lobby lets its pilot create or join another room.
    if (player && rooms.get(room.code) !== room) player = room = null;
    if (m.type === "friendInvite" && player && !streamsLeft())
      return send(ws, {type:"socialStatus", detail:fullMessage});
    if (m.type === "accountCreate" && !ws.contact?.account && !player &&
        /^[a-zA-Z0-9_-]{3,16}$/.test(String(m.name ?? "").trim()) && !accountLimit(ws.address))
      return send(ws, { type: "accountStatus", detail: "Too many new accounts from this network today. Try again tomorrow." });
    if (contacts.handle(ws, m, player ? room : null)) {
      if (["identify","accountCreate","friendRefresh"].includes(m.type)) profile(ws);
      return;
    }
    const error = (detail) => send(ws, { type: "error", detail });
    if (m.type === "ping") return send(ws, { type: "pong", sent: m.sent, ...timing });
    // Scrapyard pilots crew the blue team together. Red is always bots.
    if (m.type === "team" && room?.mode === "scrapyard") return error("Scrapyard crews stay on blue.");
    // The last pilot can close a room while a spectator is still online.
    if (watcher && rooms.get(room.code) !== room) watcher = room = null;
    if (watcher) {
      if (m.type === "leave") {
        Tools.unwatch(room, ws);
        watcher = room = null;
      } else if (m.type === "follow" && [-1, 1].includes(m.step)) {
        Tools.follow(room, watcher, m.step);
        snapshot(room);
      } else if (m.type === "chat") Tools.chat(room, watcher, m);
      return;
    }
    if (!player && m.type === "watch") {
      if (codeMisses.blocked(ws.address)) return error(guessMessage);
      room = rooms.get(String(m.code).toUpperCase());
      if (!room) {
        codeMisses.add(ws.address);
        return error("Room not found. Check the code.");
      }
      if (!streamsLeft()) return error(fullMessage);
      const result = Tools.watch(room, ws, { ...m, name: m.name ? contacts.callsign(ws, playerName(m.name)) : "" });
      if (typeof result === "string") {
        room = null;
        return error(result);
      }
      watcher = result;
      send(ws, { type: "joined", spectator: true, id: watcher.follow, code: room.code });
      snapshot(room);
      return;
    }
    if (!player) {
      const ranked = m.type === "queueRanked";
      if (ranked) {
        if (!ratings) return error("Ranked is unavailable.");
        if (!ws.contact?.account) return error("Sign in to queue for ranked.");
        if (![1,2].includes(m.teamSize)) return error("Ranked supports 1v1 or 2v2.");
        const pending = [...rooms.values()].filter(q => q.ranked && q.phase !== "finished");
        if (pending.some(q => seated(q).some(p => p.pilotId === ws.contact.id)))
          return error("You already have a ranked seat.");
        const match = pending.find(q => !q.live && q.teamSize === m.teamSize &&
          seated(q).length < seats(q) && seated(q).every(connected));
        // Pair only by team size. Use identical settings for every queue entry.
        m = {type:match ? "join" : "create",code:match?.code,mode:m.teamSize===2?"2v2":"duel",
          map:"random",classId:m.classId,choose:true,botLevel:"hard",winTarget:5};
      }
      if (!["create", "join", "resume"].includes(m.type)) return;
      // A resume already owns a stream. Check before creating a room or
      // replacing a bot so rejected clients cannot change the roster.
      if (m.type !== "resume" && !streamsLeft()) return error(fullMessage);
      if (m.type === "create") {
        if (openLobbies(ws.address) >= lobbiesPerAddress)
          return error("Too many open rooms from your network. Start or leave one first.");
        let code;
        do {
          code = roomCode();
        } while (rooms.has(code));
        const largeTeam = ["4v4","5v5","6v6"].includes(m.mode) ? Number(m.mode[0]) : 0;
        room = {
          code,
          ranked,
          onVictory: ranked ? settleRanked : undefined,
          players: new Map(),
          started: false,
          live: false,
          teamSize: largeTeam || (m.mode === "scrapyard" ? 3 : m.mode === "zones" ? ([3,4,5].includes(m.teamSize) ? m.teamSize : 3) : m.mode === "2v2" ? 2 : m.mode === "3v3" ? 3 : 1),
          mode: m.mode === "ffa16" ? "ffa" : ["zones", "scrapyard", "relay", "training", "ffa", "random"].includes(m.mode) ? m.mode : "duel",
          botLevel: Object.hasOwn(Bots.LEVELS, m.botLevel) ? m.botLevel : "normal",
          map: largeTeam ? "depot" : m.mode === "ffa16" ? "freight" : m.mode === "scrapyard" ? "scrapyard" : m.mode === "zones" ? "switchyard" : m.mode === "training" ? "range" : m.mode === "ffa" ? "field" : "yard",
          winTarget: m.mode === "random" ? 3 : Kit.winTargets.includes(m.winTarget) ? m.winTarget : 5,
          round: 1,
          phase: "fight",
          bullets: [],
          missiles: [],
          grenades: [],
          fields: [],
          snapshotSeq: 0,
          createdAt: Date.now(),
        };
        if (["duel", "random"].includes(room.mode) && room.teamSize <= 2 && typeof m.map === "string") {
          if (m.map === "random") {
            room.rotation = [];
            room.map = arena.nextArena(room);
          } else if (Object.hasOwn(arena.arenas, m.map)) room.map = m.map;
        }
        rooms.set(code, room);
      } else {
        if (codeMisses.blocked(ws.address)) return error(guessMessage);
        room = rooms.get(String(m.code).toUpperCase());
        if (!room) codeMisses.add(ws.address);
      }
      if (!room)
        return error("Room not found. Create a new room or check the code.");
      if (room.ranked && !ranked && m.type !== "resume")
        return error("Join ranked from Friends · Account.");
      if (m.type === "resume") {
        player = [...room.players.values()].find((p) => p.token === m.token);
        if (!player) return error("Your seat expired. Join the room again.");
        if (room.ranked && (!ws.contact?.account || ws.contact.id !== player.pilotId)) {
          player = null;
          return error("Sign in with the pilot who reserved this seat.");
        }
        const previous = player.ws;
        player.ws = ws;
        // A duplicated tab can inherit the same session. Tell the old tab
        // to stand down instead of repeatedly reclaiming this live seat.
        if (previous && previous !== ws) previous.close(4001, "Seat moved to another tab");
      } else if (room.mode === "scrapyard" && m.type === "join" && !teamOf(room, 0).some((p) => p.bot) && teamOf(room, 0).length >= room.teamSize) {
        return error("This Scrapyard crew is full.");
      } else if (room.players.size >= seats(room) && room.live) {
        if (room.training || !seated(room).some((p) => p.bot))
          return error("Every seat in this room is taken.");
        player = takeOver(room, ws, m);
      } else {
        const crew = room.mode === "scrapyard";
        if (room.players.size >= seats(room) || (crew && teamOf(room, 0).length >= room.teamSize)) {
          const bot = (crew ? teamOf(room, 0) : seated(room)).findLast((p) => p.bot);
          if (!bot) return error("Every seat in this room is taken.");
          room.players.delete(bot.id);
        }
        // New players fill the smaller team. In Scrapyard they join the blue crew.
        const team = crew ? 0 : openTeam(room);
        player = makePlayer(
          ws,
          Kit.pickable(m.classId)
            ? m.classId
            : "soldier",
          team,
        );
        seat(room, player, team);
        respawn(player, {}, room.map);
        // Reserve a real seat while the hangar is open. Clients that already
        // picked a tank and players joining a live match enter as before.
        player.choosing = m.choose === true && !room.live && room.mode !== "training";
        player.name = contacts.callsign(ws, playerName(m.name));
        if (ranked) player.pilotId = ws.contact.id;
        room.players.set(player.id, player);
        if (room.mode === "training") Training.start(room, player);
        if (room.live) joinLate(room, player);
      }
      if (m.type !== "resume") contacts.outfit(ws, player);
      player.queue.length = 0;
      player.expires = 0;
      send(ws, {
        type: "joined",
        id: player.id,
        code: room.code,
        token: player.token,
        ranked: room.ranked || undefined,
      });
      refresh(room);
      if (m.type === "create" && room.mode === "training" && m.drill === true)
        Training.command(room, player, {drill:true});
      if (ws.contact) contacts.handle(ws, { type: "friendRefresh" }, room);
      snapshot(room);
      return;
    }
    if (player.ws !== ws) return;
    if (["assemble", "saveFit"].includes(m.type)) {
      if (room.mode === "scrapyard") Yard.build(room, player, m);
      return;
    }
    // Scrapyard has no ready-up at the end: the host can start a new match
    // from the results panel, with the same crew.
    if (m.type === "yardAgain") {
      if (room.mode === "scrapyard" && room.control?.stage === "result" && player === hostOf(room)) {
        resetRound(room, true);
        refresh(room);
      }
      return;
    }
    if (m.type === "leave") {
      detach(room, player);
      player = null;
      room = null;
      return;
    }
    if (m.type === "selectTank") {
      if (room.live || room.mode === "training" || !player.choosing) return;
      if (!Kit.pickable(m.classId)) return;
      player.classId = m.classId;
      player.choosing = false;
      respawn(player, {}, room.map);
      refresh(room);
      snapshot(room);
      return;
    }
    // Take back a lock-in while the match hasn't started.
    if (m.type === "unlockTank") {
      if (room.live || room.mode === "training" || player.choosing || player.bot) return;
      player.choosing = true;
      refresh(room);
      snapshot(room);
      return;
    }
    if (room.ranked && (m.type === "team" || room.phase === "finished")) return;
    if (m.type === "team") {
      const team = 1 - player.team;
      if (
        room.live ||
        room.mode === "ffa" ||
        teamOf(room, team).length >= room.teamSize
      )
        return;
      seat(room, player, team);
      snapshot(room);
      return;
    }
    if (["bot", "start"].includes(m.type)) {
      botCommand(room, player, m);
      return;
    }
    if (["buy", "refund", "edit", "ready", "tank"].includes(m.type)) {
      shopAction(room, player, m);
      return;
    }
    if (m.type === "training") {
      Training.command(room, player, m);
      return;
    }
    if (m.type === "chat") {
      Tools.chat(room, player, m);
      return;
    }
    if (m.type === "vote") {
      Tools.vote(room, player, m, Date.now(), effects);
      snapshot(room);
      return;
    }
    if (room.phase !== "fight" || Date.now() < room.startsAt) return;
    if (!room.started || m.life !== player.life || !(player.alive || player.rider)) return;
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
        Latency.enqueue(player.queue, {
          seq: i.seq,
          x: i.x,
          y: i.y,
          angle: i.angle,
          fire: i.fire === true,
          dash: Number.isFinite(i.dash) ? i.dash : undefined,
        }, m.samples.length);
      }
    } else if (m.type !== "shoot") action(room, player, m);
  });
  ws.on("close", () => {
    contacts.disconnect(ws);
    if (watcher) Tools.unwatch(room, ws);
    if (!player || player.ws !== ws) return;
    player.ws = null;
    // A held seat pauses the match. Three holds in 10 minutes is the limit,
    // so a losing player can't stall forever by dropping and resuming.
    const wall = Date.now();
    player.drops = (player.drops || []).filter((t) => wall - t < 600000);
    if (room.live) player.drops.push(wall);
    player.expires = wall + (room.live && player.drops.length > 3 ? 0 : grace);
    if (room.mode === "ffa" && player.alive) {
      // Nobody gets a kill for a dropped connection.
      leaveField(player, 0);
      player.ready = true;
    }
    refresh(room);
    if (!room.started)
      tellWaiting(
        room,
        "A player disconnected. Holding their seat for 30 seconds.",
      );
  });
});
const timing = { hz: 0, tickMs: 0 };
let measureAt = performance.now(), ticks = 0, peak = 0;
let then = performance.now(),
  debt = 0,
  frame = 0,
  lastSweep = 0;
setInterval(() => {
  const now = performance.now(),
    wall = Date.now();
  debt += Math.min(100, now - then);
  then = now;
  const due = new Set();
  while (debt >= 1000 / 60) {
    const began = performance.now();
    debt -= 1000 / 60;
    frame++;
    for (const room of rooms.values()) {
      for (const p of room.players.values())
        if (!p.ws && p.expires <= wall) detach(room, p);
      if (room.vote || room.held) Tools.settle(room, wall, effects);
      if (room.started && !(room.mode === "scrapyard" && room.control && Yard.pause(room))) {
        Training.step(room, wall);
        Bots.step(room, wall);
        contacts.trackMastery(room, wall);
        tick(room, wall);
        contacts.finishMastery(room);
      }
      if (frame % (room.started || room.held ? 2 : 60) === 0) due.add(room);
    }
    ticks++;
    peak = Math.max(peak, performance.now() - began);
  }
  if (wall - lastSweep >= 1000) expireLobbies(lastSweep = wall);
  // When catching up, only transmit the final state of this batch.
  for (const room of due) snapshot(room, wall);
  if (now - measureAt >= 1000) {
    timing.hz = Math.round(ticks * 1000 / (now - measureAt));
    timing.tickMs = Math.round(peak * 100) / 100;
    ticks = peak = 0;
    measureAt = now;
  }
}, 8);
setInterval(() => {
  for (const socket of sockets.clients) {
    if (!socket.alive) {
      socket.terminate();
      continue;
    }
    socket.alive = false;
    Latency.probe(socket);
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
