import {
  drawPlayerTank,
  drawProjectilesAndFields,
  drawCombatEvents,
} from "./renderers/index.js";

const $ = (id) => document.getElementById(id),
  field = $("field"),
  ctx = field.getContext("2d");
const query = new URLSearchParams(location.search),
  keys = {},
  camera = { x: 0, y: 0 };
let ws,
  selected = "soldier",
  seat = JSON.parse(sessionStorage.getItem("treadline-seat") || "null");
if (query.has("room") && seat?.code !== query.get("room").toUpperCase())
  seat = null;
$("code").value = (query.get("room") || "").toUpperCase().slice(0, 4);
let started = false,
  lifecycleBusy = false,
  predicted = null,
  latest = null,
  frames = [],
  events = [];
let pending = [],
  outbox = [],
  seq = 0,
  aim = 0,
  aimX = 36,
  aimY = 0,
  fire = false,
  lastShot = -Infinity;
let previous = performance.now(),
  debt = 0,
  smoothX = 0,
  smoothY = 0,
  ping = 0,
  retry = 400;
const send = (m) => {
  if (ws?.readyState !== WebSocket.OPEN || ws.bufferedAmount > 65536)
    return false;
  ws.send(JSON.stringify(m));
  return true;
};
function stopInput() {
  for (const key of Object.keys(keys)) delete keys[key];
  fire = false;
  outbox = [];
  pending = [];
  debt = 0;
}
function showGame(active) {
  if (active !== started) {
    stopInput();
    frames = [];
    events = [];
    smoothX = smoothY = 0;
  }
  started = active;
  field.hidden = $("hud").hidden = !active;
  $("lobby").hidden = active;
  if (!active && document.pointerLockElement === field)
    document.exitPointerLock();
  $("setup").hidden = !!seat;
  $("waiting").hidden = !seat;
}
function buttons() {
  const disabled = ws?.readyState !== WebSocket.OPEN || lifecycleBusy;
  $("create").disabled = $("join").disabled = disabled;
}
function forget() {
  seat = null;
  sessionStorage.removeItem("treadline-seat");
  predicted = latest = null;
  frames = [];
  events = [];
  seq = 0;
  showGame(false);
}
function connect() {
  ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/play",
  );
  ws.onopen = () => {
    retry = 400;
    $("net").textContent = "Connected";
    lifecycleBusy = !!seat;
    buttons();
    if (seat) send({ type: "resume", code: seat.code, token: seat.token });
    else $("status").textContent = "";
  };
  ws.onclose = () => {
    stopInput();
    showGame(false);
    buttons();
    $("net").textContent = "Reconnecting…";
    $("status").textContent = seat
      ? "Connection interrupted. Rejoining your room…"
      : "Connecting to the game server…";
    setTimeout(connect, retry);
    retry = Math.min(4000, retry * 2);
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data),
      now = performance.now();
    if (m.type === "pong") {
      ping = Math.round(now - m.sent);
      $("stats").textContent =
        "Room " + (seat?.code || "") + " · " + ping + " ms";
      return;
    }
    if (m.type === "error") {
      if (lifecycleBusy && seat) forget();
      lifecycleBusy = false;
      buttons();
      $("status").textContent = m.detail;
      return;
    }
    if (m.type === "joined") {
      seat = { id: m.id, code: m.code, token: m.token };
      sessionStorage.setItem("treadline-seat", JSON.stringify(seat));
      lifecycleBusy = false;
      buttons();
      showGame(false);
      $("roomName").textContent = m.code;
      const link = new URL(location.href);
      link.search = "";
      link.searchParams.set("room", m.code);
      $("invite").value = link.href;
      $("status").textContent = "Waiting for the second player…";
      return;
    }
    if (m.type === "waiting") {
      showGame(false);
      $("status").textContent = m.detail;
      return;
    }
    if (!seat) return;
    if (m.type === "state") {
      updateState(m, now);
      return;
    }
    if (started && !(m.type === "shot" && m.id === seat.id))
      events.push({ ...m, start: now });
  };
}
function speed(p, serverTime) {
  return serverTime < p.breakdownUntil ? 276 : 240;
}
function updateState(m, now) {
  const self = m.players.find((p) => p.id === seat.id);
  if (!self) return;
  const reset =
    !started ||
    !predicted ||
    self.life !== predicted.life ||
    self.alive !== predicted.alive;
  showGame(m.started);
  if (reset) {
    stopInput();
    seq = Math.max(seq, self.lastProcessedInput);
    smoothX = smoothY = 0;
    aim = self.angle;
    aimX = 36 * Math.cos(aim);
    aimY = 36 * Math.sin(aim);
  }
  pending = pending.filter((i) => i.seq > self.lastProcessedInput);
  const next = { ...self },
    other = m.players.find((p) => p.id !== seat.id);
  for (const i of pending) move(next, i, other, speed(next, m.serverTime));
  if (!reset) {
    smoothX += predicted.x - next.x;
    smoothY += predicted.y - next.y;
  }
  if (Math.hypot(smoothX, smoothY) > 90) smoothX = smoothY = 0;
  predicted = next;
  latest = { ...m, arrival: now };
  frames.push(latest);
  if (frames.length > 10) frames.shift();
  $("meLabel").textContent =
    "YOU · " +
    self.classId.toUpperCase() +
    "   " +
    self.hp +
    " / " +
    self.maxHp;
  $("meHp").max = self.maxHp;
  $("meHp").value = self.hp;
  if (other) {
    $("foeLabel").textContent =
      other.classId.toUpperCase() + "   " + other.hp + " / " + other.maxHp;
    $("foeHp").max = other.maxHp;
    $("foeHp").value = other.hp;
  }
}
function enter(type) {
  const code = $("code").value.trim().toUpperCase();
  if (type === "join" && !/^[A-Z0-9]{4}$/.test(code)) {
    $("status").textContent = "Enter a four-character room code.";
    return;
  }
  lifecycleBusy = send({ type, code, classId: selected });
  buttons();
}
$("create").onclick = () => enter("create");
$("joinForm").onsubmit = (e) => {
  e.preventDefault();
  enter("join");
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("invite").value);
    $("status").textContent = "Invite link copied.";
  } catch {
    $("invite").select();
    $("status").textContent = "Copy the selected link.";
  }
};
function leave() {
  send({ type: "leave" });
  forget();
  $("status").textContent = "";
  buttons();
}
$("leaveWait").onclick = $("leaveGame").onclick = leave;
for (const button of document.querySelectorAll("[data-class]")) {
  button.onclick = () => {
    selected = button.dataset.class;
    for (const b of document.querySelectorAll("[data-class]"))
      b.setAttribute("aria-pressed", b === button);
  };
  const c = button.querySelector("canvas");
  drawPlayerTank(
    c.getContext("2d"),
    {
      x: 72,
      y: 64,
      bodyAngle: -0.2,
      angle: -0.2,
      classId: button.dataset.class,
      hp: 500,
      maxHp: 500,
      lastMissile: 0,
      grenadeMode: "magnetic",
      grenadeCharges: 2,
    },
    {
      camera: { x: 0, y: 0 },
      time: 0,
      serverTime: Date.now(),
      keys: {},
      isLocal: true,
      events: [],
    },
  );
}
const serverNow = (now) => latest.serverTime + now - latest.arrival;
function act(type, extra = {}) {
  if (started && predicted?.alive)
    send({ type, life: predicted.life, angle: aim, ...extra });
}
field.oncontextmenu = (e) => e.preventDefault();
field.onmousedown = (e) => {
  if (!started || !predicted?.alive) return;
  if (document.pointerLockElement !== field)
    try {
      field.requestPointerLock?.()?.catch(() => {});
    } catch {}
  if (e.button === 0) fire = true;
  if (e.button === 2) {
    if (predicted.classId === "soldier") act("missile");
    else
      act("grenade", {
        x: predicted.x + 360 * Math.cos(aim),
        y: predicted.y + 360 * Math.sin(aim),
      });
  }
};
field.onmousemove = (e) => {
  if (!started) return;
  if (document.pointerLockElement === field) {
    const x = aimX + e.movementX,
      y = aimY + e.movementY,
      l = Math.hypot(x, y);
    if (l < 0.01) return;
    const scale = Math.min(1, 36 / l);
    aimX = x * scale;
    aimY = y * scale;
    aim = Math.atan2(y, x);
  } else if (predicted) {
    aim = Math.atan2(
      e.clientY - (predicted.y - camera.y),
      e.clientX - (predicted.x - camera.x),
    );
    aimX = 36 * Math.cos(aim);
    aimY = 36 * Math.sin(aim);
  }
};
addEventListener("mouseup", () => {
  fire = false;
});
addEventListener("blur", stopInput);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopInput();
});
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== field) fire = false;
});
addEventListener("keydown", (e) => {
  if (!started || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (e.repeat || !predicted?.alive) return;
  if (predicted.classId === "soldier") {
    if (k === "e") act("cut");
    if (k === "r") act("shield");
    if (k === "y") act("guided", { value: !predicted.guided });
  } else {
    if (k === "e") act("capacitor");
    if (k === "r") act("breakdown");
    if (k === "q")
      act("grenadeMode", {
        value: predicted.grenadeMode === "magnetic" ? "electric" : "magnetic",
      });
  }
});
addEventListener("keyup", (e) => {
  delete keys[e.key.toLowerCase()];
});
function inputStep(now) {
  if (!predicted.alive || pending.length >= 120) return;
  const i = {
    seq: ++seq,
    x: (keys.d ? 1 : 0) - (keys.a ? 1 : 0),
    y: (keys.s ? 1 : 0) - (keys.w ? 1 : 0),
    angle: aim,
    fire,
  };
  move(
    predicted,
    i,
    latest.players.find((p) => p.id !== seat.id),
    speed(predicted, serverNow(now)),
  );
  pending.push(i);
  outbox.push(i);
  if (
    outbox.length >= 2 &&
    send({ type: "inputs", samples: outbox.slice(-8), life: predicted.life })
  )
    outbox = [];
  if (
    fire &&
    now - lastShot >= (predicted.classId === "soldier" ? 210 : 115) &&
    serverNow(now) >= predicted.shieldUntil
  ) {
    lastShot = now;
    events.push({ type: "shot", id: seat.id, start: now });
  }
}
function blended(a, b, q) {
  if (!a || a.life !== b.life || a.alive !== b.alive) return b;
  const result = { ...b, x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q };
  if (Number.isFinite(b.trackTravel))
    result.trackTravel = a.trackTravel + (b.trackTravel - a.trackTravel) * q;
  for (const k of ["angle", "bodyAngle"])
    if (Number.isFinite(a[k]) && Number.isFinite(b[k]))
      result[k] =
        a[k] + Math.atan2(Math.sin(b[k] - a[k]), Math.cos(b[k] - a[k])) * q;
  return result;
}
function render(now, elapsed) {
  const drawTime = now - 85;
  const end = frames.find((f) => f.arrival >= drawTime) || latest,
    begin = frames[Math.max(0, frames.indexOf(end) - 1)] || end;
  const q = Math.max(
    0,
    Math.min(
      1,
      (drawTime - begin.arrival) / Math.max(1, end.arrival - begin.arrival),
    ),
  );
  const interp = (key) =>
    end[key].map((b) =>
      blended(
        begin[key].find((a) => a.id === b.id),
        b,
        q,
      ),
    );
  const decay = Math.exp(-elapsed / 55);
  smoothX *= decay;
  smoothY *= decay;
  const local = {
    ...predicted,
    x: predicted.x + smoothX,
    y: predicted.y + smoothY,
    angle: aim,
  };
  camera.x = Math.max(0, Math.min(5000 - innerWidth, local.x - innerWidth / 2));
  camera.y = Math.max(
    0,
    Math.min(5000 - innerHeight, local.y - innerHeight / 2),
  );
  ctx.fillStyle = "#ddd";
  ctx.fillRect(0, 0, innerWidth, innerHeight);
  ctx.beginPath();
  ctx.strokeStyle = "#c8c8c8";
  ctx.lineWidth = 1;
  for (let x = -camera.x % 50; x < innerWidth; x += 50) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, innerHeight);
  }
  for (let y = -camera.y % 50; y < innerHeight; y += 50) {
    ctx.moveTo(0, y);
    ctx.lineTo(innerWidth, y);
  }
  ctx.stroke();
  const players = interp("players").map((p) => (p.id === seat.id ? local : p));
  const scene = {
    camera,
    time: now,
    serverTime: serverNow(now),
    keys,
    events,
    players,
  };
  drawProjectilesAndFields(ctx, {
    ...scene,
    bullets: interp("bullets"),
    missiles: interp("missiles"),
    grenades: interp("grenades"),
    fields: end.fields,
  });
  for (const p of players)
    if (p.alive)
      drawPlayerTank(ctx, p, { ...scene, isLocal: p.id === seat.id });
  drawCombatEvents(ctx, events, scene);
  events = events.filter((e) => now - e.start < 1500);
  $("controls").textContent =
    local.classId === "soldier"
      ? "WASD move · Click fire · RMB missile · E cut · R shield · Y guidance"
      : "WASD move · Click fire · RMB salvo · Q grenade mode · E capacitor · R breakdown";
  $("respawn").hidden = local.alive;
  if (!local.alive)
    $("respawn").textContent =
      "Respawn in " +
      Math.max(1, Math.ceil((local.respawnAt - scene.serverTime) / 1000)) +
      "s";
}
function resize() {
  const scale = Math.min(devicePixelRatio || 1, 2);
  field.width = innerWidth * scale;
  field.height = innerHeight * scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
resize();
addEventListener("resize", resize);
setInterval(() => send({ type: "ping", sent: performance.now() }), 1500);
function frame(now) {
  const elapsed = Math.min(100, now - previous);
  previous = now;
  if (started && predicted && latest) {
    debt += elapsed;
    while (debt >= 1000 / 60) {
      inputStep(now);
      debt -= 1000 / 60;
    }
    render(now, elapsed);
  }
  requestAnimationFrame(frame);
}
connect();
requestAnimationFrame(frame);
