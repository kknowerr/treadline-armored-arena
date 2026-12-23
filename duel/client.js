import { combatZoom, deploymentZoom, orbitalScale } from "./orbital-camera.js";
import {controlHud,drawControl,drawZoneArrows,drawYardCues} from "./control.js";
import { drawFlightTrail } from "./renderers/projectiles.js";
import { stepRemainder, pingLabel, networkClock, gapHistory, snapshotGate, firstFlight, movementShare, launchLength } from "./network-clock.js";
import { insignia, itemMarks } from "./armory-icons.js";
import {
  drawYard,
  drawCoverShadows,
  drawPortals,
  drawGrass,
  drawRadar,
  drawStorm,
  drawStrikeMarks,
} from "./renderers/arena.js";
import { readSeat, reconnectLoop } from "./reconnect.js";
import { friends } from "./social.js";
import { setupMatchTools } from "./match-tools.js";
import { setupSettings, keyName } from "./settings.js";
import { showArmory } from "./armory.js";
import { setupHangar } from "./hangar.js";
import { setupTouch, goFullscreen } from "./touch.js";
import { acceptKey, isDirection, mountaineerKey } from "./steering-keys.js";
import { railTap } from "./rail-tap.js";
import { setupTraining, toggleTraining, updateTraining } from "./training.js";
import {
  drawPlayerTank,
  drawRocks,
  drawProjectilesAndFields,
  drawCombatEvents,
  drawSparkFan,
  drawScan,
  drawBouncePoint,
  drawDashes,
  stepEffects,
  drawStuckCharges,
  resetEffects,
  drawLowEffects,
  drawHighEffects,
  drawSmoke,
  drawHitFlashes,
  hitEdge,
} from "./renderers/index.js";
import { play, purchaseSound, recentInput } from "./sound.js";
import { deathPulse } from "./renderers/effects.js";
import { showMatchup, showLineup } from "./matchup.js";
import { showSkills } from "./skills.js";
import { renderModel } from "./tank-art.js";
import { matchReport, showBoard, matchMvp, mvpSummary } from "./board.js";

const $ = (id) => document.getElementById(id),
  field = $("field"),
  ctx = field.getContext("2d");
const query = new URLSearchParams(location.search),
  keys = {},
  camera = { x: 0, y: 0 };
let ws,
  seat = readSeat(sessionStorage.getItem("treadline-seat"));
if (query.has("room") && seat?.code !== query.get("room").toUpperCase())
  seat = null;
$("code").value = (query.get("room") || "").toUpperCase().slice(0, 4);
let started = false,
  lifecycleBusy = false,
  predicted = null,
  latest = null,
  frames = [],
  events = [];
const latestHits = new Map();
let pending = [],
  outbox = [],
  seq = 0,
  aim = 0,
  aimX = 36,
  aimY = 0,
  fire = false,
  lastShot = -Infinity,
  // On touch the Railgun fires when the finger lifts off the aim stick.
  rail = railTap(),
  dashQueued = null;
let previous = performance.now(),
  debt = 0,
  motionFrame = null,
  smoothX = 0,
  smoothY = 0,
  ping = null;
let netClock = networkClock(), acceptSnapshot = snapshotGate();
// A pilot in a Scrapyard Mule seat other than the one carrying the Mule.
let riderSeat = -1, riderView = null;
const riding = () => riderSeat >= 0;
const seatRig = (h) => riding() ? { ...h, seat: riderSeat } : h;
let hostHz = 0, tickPeak = 0, lastMeter = 0, painted = 0, received = 0;
const meterEncoder = new TextEncoder();
let receivedBytes = 0, gaps = gapHistory();
const plot = $("gapPlot").getContext("2d");
function resetMeter() {
  gaps = gapHistory();
  lastMeter = performance.now();
  painted = received = receivedBytes = 0;
  $("networkReadout").textContent = pingLabel(ping, lastMeter);
  $("serverGap").textContent = "Updates";
  $("frameGap").textContent = "Frames";
  plot.clearRect(0,0,480,80);
}
function drawGaps(history) {
  plot.clearRect(0,0,480,80);
  plot.fillStyle = "#ffffff55";
  plot.fillRect(0,39,480,2);
  const bar = (x, ms, color) => {
    const height = Math.min(80, Math.round(ms * 0.4));
    plot.fillStyle = color;
    plot.fillRect(x,80-height,14,height);
  };
  history.forEach(({updates,frames},i) => {
    const x = (12-history.length+i) * 40;
    bar(x+3,updates,"#78dfec");
    bar(x+19,frames,"#ffca79");
  });
  const peak = key => Math.max(...history.map(h => h[key]));
  $("serverGap").textContent = "Updates " + peak("updates") + " ms";
  $("frameGap").textContent = "Frames " + peak("frames") + " ms";
}
function networkMeter(now) {
  if ($("networkMeter").hidden || document.hidden) return;
  gaps.frame(now);
  painted++;
  const span = now - lastMeter;
  if (span < 1000) return;
  const rate = count => Math.round(count * 1000 / span);
  drawGaps(gaps.read(now));
  $("networkReadout").textContent = [
    rate(painted) + " FPS  ·  " + rate(received) + " updates/s",
    (receivedBytes / span).toFixed(1) + " kB/s received",
    pingLabel(ping, now) + "  ·  " + netClock.jitter.toFixed(1) + " ms jitter",
    Math.round(netClock.delay) + " ms buffer  ·  " + pending.length + " pending",
    (hostHz || "…") + " Hz host  ·  " + tickPeak.toFixed(2) + " ms peak step",
  ].join("\n");
  painted = received = receivedBytes = 0;
  lastMeter = now;
}
addEventListener("keydown", e => {
  if (e.code !== "F3" || !started || settings.dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  $("showNetwork").click();
}, true);
$("showNetwork").onchange = () => {
  $("networkMeter").hidden = !$("showNetwork").checked;
  if (!$("networkMeter").hidden) {
    resetMeter();
    if (started) probePing();
  }
};
const send = (m) => {
  if (ws?.readyState !== WebSocket.OPEN || ws.bufferedAmount > 65536)
    return false;
  ws.send(JSON.stringify(m));
  return true;
};
let mousePosition = null;
const lastPrint = new Map();
let treadPrints = [];
function drawTrail(players, now) {
  for (const p of players) {
    const last = lastPrint.get(p.id);
    if (
      !last ||
      last.life !== p.life ||
      Math.hypot(last.x - p.x, last.y - p.y) >= 17
    ) {
      lastPrint.set(p.id, { x: p.x, y: p.y, life: p.life });
      if (
        last &&
        last.life === p.life &&
        p.alive &&
        !(p.airUntil > serverNow(now)) &&
        Math.hypot(last.x - p.x, last.y - p.y) < 90
      )
        treadPrints.push({ x: p.x, y: p.y, angle: p.bodyAngle, at: now });
    }
  }
  treadPrints = treadPrints.filter((mark) => now - mark.at < 4500);
  ctx.save();
  ctx.fillStyle = "#233443";
  for (const mark of treadPrints) {
    ctx.save();
    ctx.globalAlpha = 0.28 * (1 - (now - mark.at) / 4500);
    ctx.translate(mark.x - camera.x, mark.y - camera.y);
    ctx.rotate(mark.angle || 0);
    for (const y of [-25, 17]) ctx.fillRect(-3, y, 6, 9);
    ctx.restore();
  }
  ctx.restore();
}
const ffa = () => latest?.mode === "ffa";
let preview = null,
  aimRange = 360,
  aimTrace = null;
const settings = setupSettings(stopInput);
const tools = setupMatchTools({
  send: (m) => send(m),
  seat: () => seat,
  latest: () => latest,
  playing: () => started,
});
const demo = DuelKit.demo;
const touch = setupTouch({
  press: (slot, token) => pressSlot(slot, token),
  release: (slot, token, cancel) => releaseSlot(slot, token, cancel),
  aimAt(angle, reach) {
    if (reach !== undefined && preview?.type === "icicle") {
      preview.angle = angle;
      aimRange = reach * castSize("icicle")[0];
      return;
    }
    aim = angle;
    aimX = 36 * Math.cos(aim);
    aimY = 36 * Math.sin(aim);
    if (reach !== undefined && targeted.includes(preview?.type))
      aimRange = reach * castSize(preview.type)[0];
  },
});
// Phones see about as much of the arena as a computer does.
let baseZoom = 1,
  zoom = 1;
const viewWidth = () => innerWidth / zoom,
  viewHeight = () => innerHeight / zoom;
// Tanks whose ultimate sits on the weapon-mode key, Q by default.
const modeUlt = (p) => ["mountaineer", "hive", "flamer", "warden", "sapper", "lodestone", "lancer", "mirage", "juggernaut"].includes(p.classId);
const targeted = ["grenade", "charge", "pincer", "supply", "slam", "rockwall", "pane", "icicle", "tripwire"];
const castRanges = {
  cut: [demo.cut.reach, 0],
  shield: [0, 50],
  grenade: [demo.grenade.range, 0],
  capacitor: [0, 43],
  breakdown: [0, 50],
  hammer: [demo.hammer.reach + 30, 0],
  blitz: [demo.blitz.range, 0],
  frenzy: [0, 43],
  pincer: [demo.wing.range, 30],
  mine: [0, demo.mine.radius],
  volley: [(demo.miniMissile.speed * demo.miniMissile.life) / 1000, 0],
  siege: [0, 50],
  charge: [demo.charge.range, demo.charge.radius],
  blink: [240, 0],
  incendiary: [0, 50],
  firepower: [0, 50],
  station: [0, 145],
  rocket: [demo.rocket.range + demo.rocket.muzzle, demo.rocket.radius],
  slam: [demo.slam.range, demo.slam.radius],
  flashover: [0, demo.oil.radius],
  railgun: [demo.rail.range, 0],
  seeking: [0, 50],
  gatling: [0, 520],
  smoke: [0, demo.smoke.radius],
  saboflage: [0, 50],
  emp: [0, demo.emp.radius],
  icerang: [demo.icerang.range, 0],
  rockwall: [demo.rock.range, 0],
  ice: [0, demo.ice.orbit],
  icicle: [demo.ice.speed * (demo.ice.life / 1000), 0],
  launch: [0, demo.drone.orbit],
  recall: [0, demo.screen.orbit],
  swarm: [0, demo.swarm.range],
  heatvent: [0, demo.vent.radius],
  thermite: [demo.thermite.range, 0],
  meltdown: [0, demo.meltdown.radius],
  tether: [0, demo.tether.range],
  bulkhead: [demo.bulkhead.range, 0],
  overhaul: [0, demo.overhaul.radius],
  rampart: [demo.rampart.range, 0],
  tripwire: [demo.tripwire.range, 0],
  bunker: [0, 50],
  attract: [0, demo.polarity.range],
  repel: [0, demo.polarity.near],
  flip: [0, demo.polarity.flip],
  lens: [demo.lance.range * demo.lance.lensReach, 0],
  pane: [demo.pane.range, 0],
  prism: [demo.lance.range, 0],
  decoy: [0, 50],
  fade: [0, 50],
  ambush: [0, 50],
  plow: [0, demo.momentum.reach],
  brace: [0, 50],
  stampede: [0, 50],
  thrusters: [demo.thrusters.range, 0],
  fixer: [0, 50],
  ricochet: [0, 50],
  mark: [0, 50],
  supply: [demo.supply.range, demo.supply.radius],
};
function castSize(type) {
  const size = castRanges[type] || [60, 0];
  if (!predicted || ["thrusters", "rocket", "prism", "pane", "lens", "ricochet", "seeking", "smoke", "emp", "gatling"].includes(type)) return size;
  return size.map(n => n * DuelKit.reach(predicted));
}
function sight(type) {
  const [reach, radius] = castSize(type);
  const charge =
    type === "charge" &&
    latest?.fields.find((f) => f.mode === "charge" && f.owner === seat.id);
  return {
    d: charge
      ? 0
      : targeted.includes(type)
        ? Math.min(reach, aimRange)
        : reach,
    r:
      type === "grenade"
        ? predicted.grenadeMode === "magnetic"
          ? demo.grenade.magneticRadius * DuelKit.reach(predicted)
          : demo.grenade.electricRadius * DuelKit.reach(predicted)
        : radius,
    charge,
  };
}
const steering = () =>
  touch.move || {
    x: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
    y: (keys.down ? 1 : 0) - (keys.up ? 1 : 0),
  };
function dashAngle() {
  const { x, y } = steering();
  return settings.prefs.dash === "move" && (x || y) ? Math.atan2(y, x) : aim;
}
const myTeam = () => predicted?.team;
const enemiesIn = (players) => players.filter((p) => p.team !== myTeam());
// The tanks this one can bump into. Hidden ones have no known position.
const tanksAround = (players) =>
  players.filter((p) => p.id !== seat.id && !p.hidden);
// Corner brackets around the tank Blitzkrieg is locked on to.
function drawLock(target, color, now) {
  ctx.save();
  ctx.translate(target.x - camera.x, target.y - camera.y);
  ctx.rotate(now / 700);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  const size = 50 + 3 * Math.sin(now / 90);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, size, (i * Math.PI) / 2 - 0.45, (i * Math.PI) / 2 + 0.45);
    ctx.stroke();
  }
  ctx.restore();
}
function landingMark(spot, color, mobility) {
  ctx.save();
  ctx.translate(spot.x - camera.x, spot.y - camera.y);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 3;
  for (const r of mobility ? [30] : [demo.hop.radius, 30]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.stroke();
  }
  ctx.restore();
}
const lockable = (local, players, fields, time) =>
  blitzTarget(local, enemiesIn(players), fields, time, aim);
function drawSight(local, now) {
  const hammerReady =
    local.hammerReadied && serverNow(now) >= local.hammerReadyAt;
  const type =
    (preview?.type !== "hammer" && preview?.type) ||
    (hammerReady && "hammer") ||
    (fire && local.classId === "artillery" && !local.siegeReadyAt && "rocket") ||
    ((aimTrace?.until || 0) > now && aimTrace.type);
  // The hammer shows its reach only once it can swing.
  if (!type || (type === "hammer" && !hammerReady)) return;
  if (type === "relay") return;
  if (
    type === "blitz" &&
    (local.blitzLock && serverNow(now) < local.blitzEnd
      ? true
      : lockable(local, latest.players, latest.fields, serverNow(now)))
  )
    return;
  const { d, r, charge } = sight(type),
    x = local.x - camera.x,
    y = local.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  const spot = type === "thrusters"
    ? thrusterTarget(local, aim, latest.players.filter(t => t.id !== local.id && !t.hidden)) || local
    : type === "pincer"
    ? hopTarget(local, local.x + d * Math.cos(aim), local.y + d * Math.sin(aim), [], demo.wing.range)
    : charge;
  const castAngle = type === "icicle" ? (preview ? preview.angle ?? aim : aimTrace?.angle ?? aim) : aim;
  ctx.rotate(spot ? Math.atan2(spot.y - local.y, spot.x - local.x) : castAngle);
  let end = spot ? Math.hypot(spot.x - local.x, spot.y - local.y) : d;
  if (type === "rocket") {
    const block = DuelMap.hit(
      local.x,
      local.y,
      local.x + Math.cos(aim) * end,
      local.y + Math.sin(aim) * end,
    );
    if (block) end *= block.t;
  }
  ctx.strokeStyle = settings.prefs.contrast ? "#111" : "#147697";
  ctx.lineWidth = settings.prefs.contrast ? 3 : 2;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(end, 0);
  ctx.stroke();
  ctx.beginPath();
  if (type === "pane") {
    ctx.setLineDash([]);
    ctx.moveTo(end, -demo.pane.width / 2);
    ctx.lineTo(end, demo.pane.width / 2);
  } else if (type === "cut" || type === "hammer") {
    ctx.moveTo(0, 0);
    const halfAngle =
      (type === "hammer" ? demo.hammer.halfAngle : demo.cut.halfAngle) * DuelKit.reach(predicted);
    ctx.arc(0, 0, end, -halfAngle, halfAngle);
    ctx.closePath();
  } else if (type === "bulwark" || type === "shield") {
    const arc = Math.acos(DuelKit.shieldCos(predicted));
    ctx.arc(0, 0, r, -arc, arc);
  } else ctx.arc(end, 0, r || 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  if (end > 450) {
    ctx.save();
    ctx.font = "13px 'Black Ops One', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#173c50";
    ctx.fillText(
      Math.round(end) + " range" + (r ? " · " + r + " blast" : ""),
      x,
      y + 62,
    );
    ctx.restore();
  }
}
// A round that hit a wall between two snapshots goes by way of that wall.
function bounced(a, b, q) {
  const { turn } = b,
    first = Math.hypot(turn.x - a.x, turn.y - a.y),
    second = Math.hypot(b.x - turn.x, b.y - turn.y),
    along = q * (first + second),
    [from, to, share] =
      along < first ? [a, turn, along / (first || 1)] : [turn, b, (along - first) / (second || 1)];
  return {
    ...b,
    x: from.x + (to.x - from.x) * share,
    y: from.y + (to.y - from.y) * share,
    angle: along < first ? a.angle : b.angle,
    turn: along < first ? a.turn : b.turn,
  };
}
// Shows where a loaded Bouncing Round would go, over its first few bounces.
function drawBounces(local) {
  if (!local.bounceReady || !local.alive) return;
  let { x, y } = local,
    firstTurn,
    left = 1300,
    dx = Math.cos(aim),
    dy = Math.sin(aim);
  ctx.save();
  ctx.strokeStyle = settings.prefs.contrast ? "#111" : "#147697";
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.65;
  ctx.setLineDash([4, 9]);
  ctx.beginPath();
  ctx.moveTo(x - camera.x, y - camera.y);
  for (let i = 0; i < 4 && left > 0; i++) {
    const wall = DuelMap.hit(x, y, x + dx * left, y + dy * left);
    if (wall) {
      if (i === 0) firstTurn = wall;
      left *= 1 - wall.t;
      x = wall.x + wall.nx * 0.5;
      y = wall.y + wall.ny * 0.5;
      if (wall.nx) dx = -dx;
      else dy = -dy;
    } else {
      x += dx * left;
      y += dy * left;
      left = 0;
    }
    ctx.lineTo(x - camera.x, y - camera.y);
  }
  ctx.stroke();
  ctx.restore();
  if (firstTurn) drawBouncePoint(ctx, firstTurn.x - camera.x, firstTurn.y - camera.y);
}
// Trackpad aiming hides the pointer, so this shows where the turret points.
function drawReticle(local) {
  if (touch.on || settings.prefs.aim !== "trackpad" || latest.phase !== "fight" ||
    !local.alive || deployed()) return;
  const x = local.x - camera.x + 190 * Math.cos(aim),
    y = local.y - camera.y + 190 * Math.sin(aim);
  ctx.save();
  ctx.lineCap = "round";
  for (const [color, width] of [["#050709", 6], ["#fff", 2.5]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(x + 6 * dx, y + 6 * dy);
      ctx.lineTo(x + 14 * dx, y + 14 * dy);
    }
    ctx.stroke();
  }
  ctx.restore();
}
const social = friends(send);
function stopInput() {
  for (const key of Object.keys(keys)) delete keys[key];
  touch.reset();
  fire = false;
  rail.reset();
  dashQueued = null;
  preview = null;
  aimTrace = null;
  outbox = [];
  pending = [];
  debt = 0;
  motionFrame = null;
}
function scoreboard(open) {
  $("liveReport").hidden = !open;
  $("scoreToggle").setAttribute("aria-expanded", String(open));
  if (open && latest && seat) matchReport($("liveRows"),latest.players,seat,false);
}
$("scoreToggle").onclick = () => scoreboard($("liveReport").hidden);
$("closeBoard").onclick = () => scoreboard(false);
// Escape menu shortcuts. Votes close the menu so the vote bar shows.
$("menuScore").onclick = () => {
  settings.dialog.close();
  scoreboard(true);
};
$("menuChat").onclick = () => {
  settings.dialog.close();
  $("chatOpen").click();
};
for (const id of ["pauseVote", "resumeVote", "resignVote"])
  $(id).addEventListener("click", () => settings.dialog.close());
let peeking = false;
addEventListener("keydown", e => {
  if (e.code !== "Tab" || !started || latest?.phase !== "fight" || settings.dialog.open ||
    !$("training").hidden || !$("strike").hidden || !$("armory").hidden ||
    (document.activeElement !== document.body && document.activeElement !== field && !document.pointerLockElement)) return;
  e.preventDefault();
  if (!e.repeat && $("liveReport").hidden) { peeking = true; scoreboard(true); }
});
function endPeek() { if (peeking) scoreboard(false); peeking = false; }
addEventListener("keyup", e => { if (e.code === "Tab") endPeek(); });
addEventListener("blur", endPeek);
let receiptTimer;
function receipt(id, balance, paid) {
  const [name, tier, listed] = DuelKit.store[id],
    price = paid ?? listed;
  purchaseSound(price);
  const box = $("receipt");
  box.textContent = name + " equipped · −" + price + " credits · " + balance + " left";
  box.prepend(insignia(itemMarks[id]));
  box.dataset.tier = tier;
  box.hidden = false;
  box.getAnimations().forEach(a => a.cancel());
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    box.animate([{transform:"translateY(7px)",opacity:.3},{transform:"translateY(0)",opacity:1}],{duration:200+price*26,easing:"ease-out"});
    box.animate([{boxShadow:"inset 0 0 "+(8+price*3)+"px var(--reward)"},{boxShadow:"inset 0 0 0 transparent"}],{duration:300+price*60});
  }
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(()=>box.hidden=true,2200);
}
// A refused buy: the failure sound, the reason where the receipt shows, and a
// short shake on the shop row (a flash instead under reduced motion).
function buyDenied(id, reason) {
  play("failure");
  const box = $("receipt"), name = DuelKit.store[id]?.[0];
  box.textContent = (name ? name + " · " : "") + (reason || "Purchase refused");
  box.dataset.tier = "denied";
  box.hidden = false;
  box.getAnimations().forEach(a => a.cancel());
  const reduced = $("motion").checked || matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const row of [$("purchase"), document.querySelector('#shelf [aria-pressed="true"]')].filter(Boolean))
    row.animate(reduced
      ? [{ filter: "brightness(1.8)" }, { filter: "none" }]
      : [{ translate: "0 0" }, { translate: "-6px 0" }, { translate: "6px 0" }, { translate: "-4px 0" }, { translate: "0 0" }],
      { duration: 240, easing: "ease-out" });
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(() => box.hidden = true, 2200);
}
document.addEventListener("click",e => {
  const b=e.target.closest("button");
  // Lock plays its own sound once the server confirms it.
  if(b && !b.disabled && !b.dataset.item && b.id !== "lock") play(b.closest("#track, #choicesGrid, #tanks") ? "chassis" : "menu");
});
// Hover: a faint tick when a mouse moves onto a new, live button. Touch has
// no hover, and a locked pointer means the player is driving, not browsing.
document.addEventListener("pointerover", e => {
  if (e.pointerType !== "mouse" || document.pointerLockElement) return;
  const b = e.target.closest?.("button");
  if (b && !b.disabled && !b.contains(e.relatedTarget)) play("hover");
});
// Open and close: menus, dialogs and panels sound when the player opens or
// closes them. One observer covers every way in or out (button, key, Esc).
// Panels that change on their own, such as at round end, stay quiet.
const panels = new Set(["settings", "panel", "joinDialog", "armory", "liveReport", "chatBox", "strike", "training"]);
new MutationObserver(changes => {
  for (const { target, oldValue, attributeName } of changes) {
    if (!panels.has(target.id)) continue;
    const dialog = target.tagName === "DIALOG";
    if (attributeName !== (dialog ? "open" : "hidden")) continue;
    const was = dialog ? oldValue !== null : oldValue === null,
      now = dialog ? target.open : !target.hidden;
    if (was !== now && recentInput()) play(now ? "open" : "close");
  }
}).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true,
  attributeFilter: ["hidden", "open"] });
$("zoneShop").onclick = () => {
  stopInput();
  if(document.pointerLockElement)document.exitPointerLock();
  $("zoneShop").dataset.open="yes";
};
function showGame(active) {
  if(!active){controlHud(null);yardUI(null)}
  if (active !== started) {
    if (active && !$("networkMeter").hidden) resetMeter();
    scoreboard(false);
    $("receipt").hidden=true;
    overview = 0;
    wideStrike = false;
    strikeScale = 1;
    document.body.classList.remove("deployed");
    stopInput();
    frames = [];
    events = [];
    latestHits.clear();
    feed = [];
    smoothX = smoothY = 0;
  }
  started = active;
  if (!active) hideRoundEnd();
  if (!active) $("armory").hidden = $("strike").hidden = $("training").hidden = true;
  field.hidden = $("hud").hidden = !active;
  // Matches draw the touch controls, so the menu has to put them away.
  if (!active) touch.update(false);
  if (active !== $("menuScreens").hidden) {
    menu.reset();
    for (const dialog of document.querySelectorAll("#nightOps dialog[open]")) dialog.close();
  }
  $("menuScreens").hidden = active;
  $("options").hidden = $("tabMatch").hidden = !active;
  if (!active && settings.dialog.open) settings.dialog.close();
  if (!active && document.pointerLockElement === field)
    document.exitPointerLock();
  $("setup").hidden = !!seat;
  $("waiting").hidden = !seat;
  $("home").hidden = $("intel").hidden = $("friends").hidden = !!seat;
}
function buttons() {
  const disabled = ws?.readyState !== WebSocket.OPEN || lifecycleBusy;
  $("create").disabled = $("join").disabled = $("watch").disabled = disabled;
}
function forget() {
  menu.reset();
  seat = null;
  tools.reset();
  document.body.classList.remove("watching");
  $("recovery").hidden = true;
  sessionStorage.removeItem("treadline-seat");
  predicted = latest = null;
  frames = [];
  events = [];
  latestHits.clear();
  seq = 0;
  showGame(false);
}
const reconnect = reconnectLoop(connect);
addEventListener("online", reconnect.retry);
function recovery(moved) {
  $("setup").hidden = $("waiting").hidden = $("home").hidden = $("intel").hidden = $("friends").hidden = true;
  $("recovery").hidden = false;
  $("recoveryRoom").textContent = moved ? "Session moved" : "Room " + seat.code;
  $("recoveryTitle").textContent = moved ? "Playing in another tab" : "Reconnecting…";
  $("recoveryDetail").textContent = moved
    ? "Your match is still open there. You can close this tab or return to the hangar."
    : seat.spectator ? "Trying to restore your spectator view."
      : "Trying to rejoin automatically. The server holds your seat for 30 seconds after a disconnect.";
  $("retryConnection").textContent = moved ? "Return to hangar" : "Retry now";
  $("retryConnection").onclick = moved ? () => location.replace(location.pathname) : reconnect.retry;
  $("retryConnection").disabled = false;
}
function connect() {
  $("retryConnection").disabled = true;
  ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/play",
  );
  ws.onopen = () => {
    reconnect.connected();
    ping = null;
    hostHz = tickPeak = 0;
    probePing();
    social.identify();
    $("net").textContent = "Connected";
    lifecycleBusy = !!seat;
    buttons();
    if (seat?.spectator) send({ type: "watch", code: seat.code, name: $("playerName").value });
    else if (seat) send({ type: "resume", code: seat.code, token: seat.token });
    else $("status").textContent = "";
  };
  ws.onclose = (event) => {
    social.disconnected();
    menu.reset();
    stopInput();
    showGame(false);
    buttons();
    const moved = !reconnect.closed(event.code);
    if (moved) forget();
    $("net").textContent = moved ? "Inactive tab" : "Reconnecting…";
    $("status").textContent = moved || seat ? "" : "Connecting to the game server…";
    if (seat || moved) recovery(moved);
  };
  ws.onmessage = (e) => {
    if (started && !$("networkMeter").hidden && !document.hidden) receivedBytes += meterEncoder.encode(e.data).length;
    const m = JSON.parse(e.data),
      now = performance.now();
    if (m.type === "contacts" || m.type === "mastery") menu.updateMastery(m.mastery);
    if (m.type === "mastery" || social.receive(m, seat)) return;
    if (tools.receive(m)) return;
    if (m.type === "pong") {
      ping = {ms: Math.round(now - m.sent), at: now};
      hostHz = m.hz || 0;
      tickPeak = m.tickMs || 0;
      $("stats").textContent = ping.ms + " ms";
      $("stats").dataset.quality = ping.ms < 70 ? "good" : ping.ms < 140 ? "fair" : "poor";
      $("menuRoom").hidden = !seat?.code;
      $("menuRoom").textContent = "Room " + (seat?.code || "") + " · " + ping.ms + " ms ping";
      return;
    }
    if (m.type === "error") {
      // Only an error that ends the seat leaves tank select. A small refusal,
      // such as a team change Scrapyard doesn't allow, keeps the player there.
      const ending = !seat || lifecycleBusy || m.roomClosed;
      play("failure");
      if (!ending) {
        $("pickStatus").textContent = m.detail;
        $("status").textContent = m.detail;
        buttons();
        return;
      }
      if (seat) forget();
      menu.close();
      lifecycleBusy = false;
      buttons();
      $("status").textContent = m.detail;
      return;
    }
    if (m.type === "joined") {
      $("recovery").hidden = true;
      acceptSnapshot = snapshotGate();
      netClock = networkClock();
      seat = m.spectator
        ? { id: m.id, code: m.code, spectator: true }
        : { id: m.id, code: m.code, token: m.token };
      seat.ranked = !!m.ranked;
      sessionStorage.setItem("treadline-seat", JSON.stringify(seat));
      lifecycleBusy = false;
      buttons();
      showGame(false);
      $("roomName").textContent = m.code;
      const link = new URL(location.href);
      link.search = "";
      link.hash = "";
      link.searchParams.set("room", m.code);
      $("invite").value = link.href;
      $("status").textContent = "";
      return;
    }
    if (m.type === "waiting") {
      showGame(false);
      $("status").textContent = m.detail;
      return;
    }
    if (!seat) return;
    if (m.type === "state") {
      if (m.map === "freight" || m.map === "depot") m.players = m.players.map(DuelKit.expandPilot);
      updateState(m, now);
      return;
    }
    if (m.type === "purchased") { receipt(m.item,m.credits,m.paid); return; }
    if (m.type === "buyDenied") { buyDenied(m.item, m.reason); return; }
    if (started && m.id === seat.id && m.type === "shot") play("cannon");
    if (started && m.id === seat.id && ["ability","breakdown","shield","capacitor","grenade_launch"].includes(m.type)) play("ability");
    // Hurt is for hits on you, hit is for hits you landed.
    if (started && m.type === "damage") {
      if (m.id === seat.id) play("hurt");
      else if (m.confirmed) play("hit");
    }
    if (started && m.type === "death")
      announceDeath(m, now);
    if (started && !(m.type === "shot" && m.id === seat.id)) {
      const event = { ...m, start: now };
      events.push(event);
      if (m.type === "damage") latestHits.set(m.id, event);
    }
  };
}
// In free-for-all the kill sound is for your own kills, and a feed names both.
let feed = [];
function announceDeath(m, now) {
  const tank = (id) => latest?.players.find((p) => p.id === id),
    out = tank(m.id),
    by = tank(m.by);
  // A hidden enemy's death notice carries no usable location. Never look up
  // a later snapshot to backfill it, even if that tank becomes visible.
  if (out?.alive && !out.hidden && Number.isFinite(out.x) && Number.isFinite(out.y))
    Object.assign(m, { x: out.x, y: out.y, angle: out.bodyAngle, classId: out.classId });
  // Remember who got you, so the round card can say it in every mode.
  if (m.id === seat.id)
    destroyedBy = by && by.id !== seat.id
      ? by.name + (by.classId ? " · " + by.classId[0].toUpperCase() + by.classId.slice(1) : "")
      : "";
  // The kill sound is for your own kills in every mode.
  if (!ffa()) {
    if (m.by === seat.id && m.id !== seat.id) play("kill");
    else if (out?.team === myTeam()) play("death");
    return;
  }
  if (m.id === seat.id) play("death");
  else if (m.by === seat.id) play("kill");
  feed.push({ by, out, until: now + 5000 });
}
let destroyedBy = "",
  cover = null;
// Says what bots changed while they shopped: in the shop between rounds, or in
// the feed during free-for-all.
let botNews = [];
function watchBots(m, now) {
  if (m.phase === "fight" && latest?.phase !== "fight") botNews = [];
  for (const p of m.players) {
    const before = p.bot && latest?.players.find((q) => q.id === p.id);
    if (!before || !latest.started) continue;
    const swapped = p.classId !== before.classId,
      tank = p.classId[0].toUpperCase() + p.classId.slice(1),
      bought = (p.items || []).filter((id) => before.items && !before.items.includes(id));
    if (m.mode === "ffa") {
      if (swapped) feed.push({ by: p, text: " switched to " + tank, until: now + 5000 });
      continue;
    }
    if (m.phase !== "buy" || !(swapped || bought.length)) continue;
    let news = botNews.find((n) => n.id === p.id);
    if (!news) botNews.push((news = { id: p.id, name: p.name, bought: [] }));
    if (swapped) news.tank = tank;
    news.bought.push(...bought.map((id) => DuelKit.store[id][0]));
  }
  $("botNews").hidden = m.phase !== "buy" || !botNews.length;
  $("botNews").textContent = botNews
    .map(
      ({ name, tank, bought }) =>
        name +
        (tank ? " switched to " + tank : "") +
        (tank && bought.length ? " and" : "") +
        (bought.length ? " bought " + bought.join(", ") : ""),
    )
    .join("\n");
}
function showFeed(now) {
  feed = feed.filter((f) => f.until > now).slice(-4);
  const stamp = feed.map((f) => f.until).join();
  if ($("feed").dataset.stamp === stamp) return;
  $("feed").dataset.stamp = stamp;
  $("feed").replaceChildren(
    ...feed.map(({ by, out, text }) => {
      const row = document.createElement("div"),
        name = (p) => {
          const b = document.createElement("b");
          b.textContent = p?.name || "Someone";
          b.className = p?.id === seat.id ? "you" : "";
          return b;
        };
      if (text) {
        row.append(name(by), text);
        return row;
      }
      row.append(...(by ? [name(by), " destroyed "] : []), name(out));
      if (!by) row.append(" was destroyed");
      return row;
    }),
  );
}
function speed(p, serverTime) {
  return DuelKit.speed(p, serverTime);
}
// Mirrors how the host applies one input, including dashes.
function simulate(p, input, others, serverTime) {if(p.mule){
    if(p.drive)driveMule(p,p.drive,input.x,-input.y)
    return
  }
  if(p.grabbed||p.tossEnd)return;
  if (p.polarMove) return;
  if (Number.isFinite(input.dash)) startDash(p, input.dash, serverTime);
  dashStep(p, others, serverTime);
  hopStep(p, input, others);
  if (!p.hopTicks)
    move(p, input, obstacles(p, others, serverTime), speed(p, serverTime));
}
// Rebuilds the walls when a piece breaks off, and throws debris from the spot.
function updateCover(m, now) {
  rebuildCover(m, now);
  if(m.control)DuelMap.setGates(cover.walls,m.control.levels);
  // Rock Wall boulders join the walls the browser predicts against.
  const key = (m.rocks || []).map((k) => k.id).join();
  if (cover.rocks !== key) {
    DuelMap.setRocks(cover.walls, m.rocks || []);
    cover.rocks = key;
  }
}
function rebuildCover(m, now) {
  if (cover?.map === m.map && cover.walls.code === m.walls) return;
  const before = cover?.map === m.map && cover.walls,
    walls = DuelMap.wallsFrom(m.map, m.walls, before);
  cover = { map: m.map, walls };
  if (!before || !started) return;
  for (const spots of DuelMap.broken(before, walls)) {
    const [x, y] = spots[spots.length >> 1];
    events.push({ type: "wall", spots, start: now });
    if (spots.length > 5 && predicted && Math.hypot(x - predicted.x, y - predicted.y) < 900)
      play("crumble");
  }
}
import {yardUI,drawRig} from "./mule.js";
function updateState(m, now) {
  if (!acceptSnapshot(m.seq)) return;
  // A spectator sees through whichever tank it follows.
  if (seat.spectator && m.spectating && m.spectating.follow !== seat.id) {
    seat.id = m.spectating.follow;
    predicted = null;
  }
  document.body.classList.toggle("watching", !!seat.spectator);
  const self = m.players.find((p) => p.id === seat.id);
  if (!self) return;
  riderSeat = self.rider && m.control?.rig?.crew ? m.control.rig.crew.indexOf(self.id) : -1;
  if (!riding()) riderView = null;
  if(m.control?.stage)yardUI(m.control,self,send);else yardUI(null);
  // As in the tank art, the viewer's allies are always blue.
  if (m.control && self.team === 1) {
    m.control.scores.reverse();
    m.control.states = m.control.states.map(side => side < 2 ? 1 - side : side);
    m.control.east = true;
  }
  const reset =
    !started ||
    !predicted ||
    self.life !== predicted.life ||
    self.alive !== predicted.alive;
  if (!started || !(m.started || m.held)) showGame(m.started || !!m.held);
  if (!m.started && !m.held) {
    if (self.choosing && !seat.spectator) menu.draft(m, self);
    else {
      menu.locked();
      menu.close();
      showWaiting(m, self);
    }
  }
  updateCover(m, now);
  DuelMap.use(m.map, cover.walls);
  if (reset) {
    returnUntil = latest?.phase === "fight" && m.phase === "fight" &&
      latest.round === m.round && (m.control || m.mode === "ffa") &&
      predicted && !predicted.alive && self.alive ? now + 850 : 0;
    if (self.alive) destroyedBy = "";
    treadPrints = [];
    lastPrint.clear();
    resetEffects();
    motionFrame = null;
    stopInput();
    seq = Math.max(seq, self.lastProcessedInput);
    smoothX = smoothY = 0;
    aim = self.angle;
    aimX = 36 * Math.cos(aim);
    aimY = 36 * Math.sin(aim);
  }
  pending = pending.filter((i) => i.seq > self.lastProcessedInput);
  const next = { ...self, cooldowns: { ...self.cooldowns } },
    others = tanksAround(m.players);
  if(self.mule&&m.control?.rig?.seat===0&&m.control.stage==='attack')next.drive={...m.control.rig}
  // Replay each unacknowledged step at its own simulation time. This lets
  // slows and stuns end mid-replay on a higher-latency connection.
  for (let i = 0; i < pending.length; i++)
    simulate(next, pending[i], others, m.serverTime + (i + 1) * (1000 / 60));
  if (!reset && self.wingSide !== predicted.wingSide) {
    smoothX = smoothY = 0;
    lastPrint.delete(self.id);
    motionFrame = null;
  } else if (!reset) {
    smoothX += predicted.x - next.x;
    smoothY += predicted.y - next.y;
  }
  if (Math.hypot(smoothX, smoothY) > 90) {
    smoothX = smoothY = 0;
    motionFrame = null;
  }
  predicted = next;
  // A fire button held through the intro or countdown starts firing as soon
  // as the round goes live, with no need to release and click again.
  if (m.phase === "fight" && (reset || latest?.phase !== "fight") && !touch.on && !seat.spectator &&
      [...heldButtons].some((code) => settings.action(code) === "fire"))
    fire = true;
  if (m.phase !== "fight" && latest?.phase !== m.phase) {
    stopInput();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  if (m.training && m.training.destroyed > (latest?.training?.destroyed ?? 0))
    play("kill");
  if (m.phase !== "fight" && latest?.phase === "fight")
    showRoundEnd(m, self, now);
  watchBots(m, now);
  if (reset || latest?.phase !== m.phase || now - latest.arrival > 300 || m.serverTime < latest.serverTime)
    frames = [];
  netClock.sample(now, m.serverTime);
  if (started && !$("networkMeter").hidden && !document.hidden) {
    gaps.update(now);
    received++;
  }
  latest = { ...m, arrival: now };
  if (m.phase === "fight" || now >= roundEndUntil) hideRoundEnd();
  controlHud(m,self,settings.prefs.theme,seat.spectator,!touch.on && !settings.action("KeyB"));
  if ($("roundEnd").hidden && !seat.spectator) showArmory(m, self, send, destroyedBy);
  updateTraining(
    m,
    self,
    m.players.find((p) => p.team !== self.team),
    touch.on ? null : settings.prefs.binds,
  );
  setText($("leaveGame"), seat.spectator
    ? "Stop watching"
    : m.training
      ? "Leave training"
      : m.mode === "scrapyard" ? "Leave Scrapyard" : "Leave duel");
  tools.update(m, m.serverTime);
  setText($("trainingToggle"),
    "Training panel" +
    (touch.on ? "" : " · " + keyName(settings.prefs.binds.training)));
  frames.push(latest);
  if (frames.length > 10) frames.shift();
  if (m.started) showBars(m, self);
  if (m.phase !== "fight") scoreboard(false);
  else if (!$("liveReport").hidden) matchReport($("liveRows"),m.players,self,false);
}
// Do not invalidate the HUD layout on every snapshot.
function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}
// One health bar per tank, yours first.
let barsHeight = 36;
function showBars(m, self) {
  const mates = m.players.filter((p) => p.team === self.team && p !== self);
  $("board").hidden = m.mode !== "ffa";
  $("theirs").hidden = m.mode === "ffa";
  if (m.mode === "ffa") showBoard($("board"), m.players, self, 5);
  for (const [box, tanks] of [
    [$("ours"), [self, ...mates]],
    [
      $("theirs"),
      m.mode === "ffa" ? [] : m.players.filter((p) => p.team !== self.team),
    ],
  ]) {
    const resized = box.children.length !== tanks.length;
    while (box.children.length > tanks.length) box.lastChild.remove();
    while (box.children.length < tanks.length) {
      const row = document.createElement("div");
      row.append(
        document.createElement("b"),
        document.createElement("progress"),
      );
      row.firstChild.append(document.createElement("span"), document.createElement("span"));
      box.append(row);
    }
    tanks.forEach((p, i) => {
      const [label, bar] = box.children[i].children;
      box.children[i].classList.toggle("out", !p.alive);
      setText(label.firstChild, p.name + " · " + (p.mule?"MULE":p.classId.toUpperCase()));
      const extra = Math.ceil(p.bonusHp + p.guardHp + p.barrierHp);
      setText(label.lastChild,
        Math.ceil(p.hp) + (extra ? " +" + extra : "") + " / " + Math.round(p.maxHp));
      if (bar.max !== p.maxHp) bar.max = p.maxHp;
      if (bar.value !== p.hp) bar.value = p.hp;
    });
    if (!resized) continue;
    document.body.classList.toggle("teams", m.teamSize > 1);
    barsHeight = $("ours").offsetHeight;
    document.body.style.setProperty("--bars", barsHeight + "px");
  }
}
// The waiting room: who is in, and how many seats are still open.
const hostSeats = {
  add: (team) => send({ type: "bot", add: true, team }),
  remove: (id) => send({ type: "bot", remove: id }),
};
$("botLevel").value = localStorage.duelBots || "normal";
if (!$("botLevel").value) $("botLevel").value = "normal";
$("botLevel").onchange = () => {
  const level = $("botLevel").value;
  try {
    localStorage.duelBots = level;
  } catch {}
  send({ type: "bot", level });
};
function showWaiting(m, self) {
  $("invite").parentElement.hidden = !!m.ranked;
  const size = m.mode === "ffa" ? DuelKit.ffaRules(m).seats : 2 * m.teamSize,
    open = size - m.players.length,
    mine = m.players.filter((p) => p.team === self.team).length,
    isHost = m.host === seat.id && !m.live && !seat.spectator,
    seats = isHost ? hostSeats : null;
  const capacity = $("roomCapacity");
  capacity.hidden = !m.lobby;
  if (m.lobby) {
    const humans = m.players.filter(p => !p.bot).length;
    const bots = m.players.length - humans;
    capacity.textContent = humans + " of " + size + " pilots" + (bots ? " · " + bots + (bots > 1 ? " bots" : " bot") : "");
    if (!m.lobby.free && humans < size) capacity.textContent += " · Server full";
  }
  $("botLevelRow").hidden = !seats || !!m.ranked;
  $("fillBots").hidden = !seats || open < 1;
  // Alone in the room: the bot button is the main action, not the invite link.
  const alone = !!seats && open >= 1 && m.players.every((p) => p.bot || p.id === seat.id);
  $("fillBots").classList.toggle("major", alone);
  $("fillBots").textContent = alone ? "Play vs bots" : "Fill with bots";
  $("copy").classList.toggle("major", !alone);
  $("startMatch").hidden = !isHost || m.mode !== "ffa";
  const picking = m.players.some((p) => p.choosing);
  $("unlockTank").hidden = m.live || seat.spectator || m.mode === "training" || self.choosing;
  $("roomMode").textContent = menu.modeName(m) + (["duel", "relay", "random"].includes(m.mode) ? " · First to " + m.winTarget : "");
  $("startMatch").disabled = m.players.length < 2 || picking;
  if (m.mode === "ffa") {
    showLineup($("lineup"), m.players, seat.id, size, seats, m.botLevel);
    $("switchTeam").hidden = true;
    $("inviteHelp").textContent = m.lobby?.free === 0
      ? "Upload limit reached. Start with two or more tanks, or fill the remaining seats with bots."
      : `Up to ${size} tanks can play. Friends can join with this link at any time, and take over a bot if the room is full.`;
    if (!m.live)
      $("status").textContent = !isHost
        ? "Waiting for the host to start…"
        : m.players.length < 2
          ? m.lobby?.free === 0 ? "Add a bot to start." : "Invite someone or add a bot to start."
          : picking ? "Waiting for tank selections…" : "Start when everyone is in.";
    return;
  }
  showMatchup($("lineup"), m.players, seat.id, m.teamSize, seats, m.botLevel);
  $("switchTeam").hidden =
    m.live ||
    m.ranked || seat.spectator || m.teamSize === 1 || m.mode === "scrapyard" || m.players.length - mine >= m.teamSize;
  $("inviteHelp").textContent =
    (m.teamSize === 1
      ? "Send this link to your opponent. The duel starts when both players lock in."
      : `Send this link to the other players. The match starts when all ${size} players lock in.`) +
    (seats ? " Bots can fill any seat." : "");
  if (m.mode === "scrapyard") $("inviteHelp").textContent = "Invite up to 2 friends to your blue crew. Fill with bots to start. Red is always bots.";
  if (m.ranked) $("inviteHelp").textContent = "Queued for ranked · Waiting for pilots. Filling with hard bots also counts toward Elo.";
  if (!m.live && !open && picking) $("status").textContent = "Waiting for tank selections…";
  if (!m.live && open > 0)
    $("status").textContent =
      open === 1 ? "Waiting for one more player…" : `Waiting for ${open} more players…`;
  if (m.lobby?.reconnecting.length) {
    const names = m.players.filter(p => m.lobby.reconnecting.includes(p.id)).map(p => p.name);
    $("status").textContent = "Waiting for " + names.join(", ") + " to reconnect…";
  } else if (!m.live && open && m.lobby?.free === 0) {
    $("status").textContent = seats
      ? "Host upload is full. Wait for a connection or fill the open seats with bots."
      : "Host upload is full. Waiting for a connection.";
  }
}
// Says how the round went before the shop opens over the arena.
let roundEndUntil = 0;
let ceremonyFrame = 0;
function clearCeremony() {
  cancelAnimationFrame(ceremonyFrame);
  ceremonyFrame = 0;
  $("mvpStage").hidden = true;
  $("roundEnd").classList.remove("spotlight", "toMvp");
}
function matchCeremony(m, now) {
  const player = matchMvp(m);
  if (!player) return;
  const cards = [...$("victoryHonors").querySelectorAll("article")];
  const reduced = $("motion").checked || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const first = 2200, spacing = 480;
  $("victoryHonors").scrollTop = 0;
  cards.forEach((card, i) => card.style.setProperty("--reveal", first + i * spacing + "ms"));
  const reveal = first + cards.length * spacing + 1450;
  roundEndUntil = now + reveal + 4500;
  const stage = $("mvpStage"), end = $("roundEnd");
  const canvas = $("mvpModel"), c = canvas.getContext("2d");
  const accent = {
    mountaineer:"#79e5ff", flamer:"#ff4936", soldier:"#ffcc61", gunner:"#aab9c7",
    scout:"#70ffbe", tracker:"#ff9960", lancer:"#e997ff", enforcer:"#ff686c",
    hive:"#ffda48", artillery:"#ff8844", warden:"#57ffbb", flanker:"#aa93ff",
    lodestone:"#549aff", tesla:"#7d9aff", juggernaut:"#ff9265",
  }[player.classId] || "#ffcb70";
  stage.style.setProperty("--aura", accent);
  $("mvpName").textContent = player.name;
  $("mvpClass").textContent = player.classId;
  $("mvpStats").textContent = mvpSummary(player, m.mode);
  let shown = -1;
  function frame(t) {
    const age = t - now;
    if (end.hidden) return;
    if (age < reveal) {
      const index = Math.floor((age - first) / spacing);
      if (index > shown && cards[index]) {
        shown = index;
        const box = $("victoryHonors");
        const delta = cards[index].getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
        if (delta > 0) box.scrollBy({ top: delta, behavior: reduced ? "instant" : "smooth" });
      }
      if (!reduced && age >= reveal - 340) end.classList.add("toMvp");
    } else {
      if (stage.hidden) {
        end.classList.add("spotlight");
        stage.hidden = false;
      }
      const u = reduced ? 2.2 : (age - reveal) / 1000;
      renderModel({ id: player.classId, c, W: canvas.width, H: canvas.height, R: 322, cx: 550, cy: 295, u: Math.min(u, 2.2), paint: player.paint });
      if (reduced) return;
      // A short burst resolves into drifting embers behind the sprite.
      c.save();
      c.globalCompositeOperation = "destination-over";
      c.translate(550, 295);
      for (let i = 0; i < 74; i++) {
        const age = u - (i % 9) * .15;
        if (age < 0 || age > 3.2) continue;
        const angle = i * 2.4;
        const distance = 130 + (90 + i % 13 * 23) * (1 - Math.exp(-age * 3));
        c.fillStyle = i % 3 ? accent : "#ffda80";
        c.globalAlpha = Math.min(1, age * 5, 3.2 - age);
        c.fillRect(Math.cos(angle) * distance, Math.sin(angle) * distance * .55 - age * 35,
          2 + i % 4, 4 + 24 * Math.exp(-age * 5));
      }
      c.restore();
      if (u >= 4.5) return;
    }
    ceremonyFrame = requestAnimationFrame(frame);
  }
  ceremonyFrame = requestAnimationFrame(frame);
}
function showRoundEnd(m, self, now) {
  clearCeremony();
  const won = m.winner === self.team,
    other = m.players.find((p) => p.team !== self.team),
    finished = m.phase === "finished";
  roundEndUntil = now + (finished ? 4000 : 3000);
  const place = DuelKit.standings(m.players).indexOf(self) + 1;
  $("roundEnd").hidden = false;
  // Free-for-all can end while the shop is open.
  $("armory").hidden = true;
  $("roundEnd").className = won ? "won" : "lost";
  $("roundEnd").classList.toggle("zoneFinal", finished && !m.training);
  $("roundResult").textContent =
    (finished ? "Match" : "Round") + (won ? " won" : " lost");
  $("roundScore").textContent =
    (m.teamSize > 1 ? "Your team" : self.name) +
    "  " +
    self.wins +
    " – " +
    (other?.wins || 0) +
    "  " +
    (m.teamSize > 1 ? "Enemy team" : other?.name || "");
  $("roundPay").textContent = finished
    ? ""
    : m.mode === "random" ? "Next draw · Tier " + DuelKit.randomTier(m.round + 1)
    : "+" + DuelKit.roundCredits(m.round, self.lossStreak) + " credits";
  if (!won && !finished && !self.alive && destroyedBy && m.mode !== "ffa")
    $("roundPay").textContent = "Destroyed by " + destroyedBy + "  ·  " + $("roundPay").textContent;
  if (m.mode === "ffa") {
    $("roundResult").textContent = won ? "You win" : DuelKit.ordinal(place) + " place";
    $("roundScore").textContent =
      (won ? "" : m.players.find((p) => p.team === m.winner)?.name + " wins · ") +
      "You destroyed " + self.kills + " and were destroyed " +
      (self.deaths === 1 ? "once" : self.deaths + " times");
  }
  if(m.control&&!m.control.stage)$("roundScore").textContent=m.control.ot?"Overtime · Center":m.control.scores.map(s=>Math.floor(s[0]+s[1])+"%").join(" – ");
  if (m.control && finished) {
    $("roundResult").textContent = won ? "Victory" : "Defeat";
    $("roundPay").textContent = m.control.stage ? "Scrapyard  /  Foundry" : "Control Zones  /  Switchyard";
  }
  if (finished && !m.control) {
    $("roundPay").textContent = m.mode === "ffa" ? "Free-for-all" :
      m.mode === "random" ? "Random Item Duel" : m.mode === "relay" ? "Relay" : "Duel  /  " + m.teamSize + "v" + m.teamSize;
  }
  $("victoryHonors").hidden = !finished;
  if (finished) matchReport($("victoryHonors"),m.players,self,true);
  if (finished && !m.training) matchCeremony(m, now);
  $("roundSkip").textContent = finished || m.mode === "random" ? "Continue" : "Open shop";
  play(won ? "win" : "lose");
}
function hideRoundEnd() {
  if (!$("roundEnd").hidden) clearCeremony();
  $("roundEnd").hidden = true;
  roundEndUntil = 0;
}
$("roundSkip").onclick = () => (roundEndUntil = 0);
for (const [button,teamSize] of [["queueSolo",1],["queueDuo",2]]) {
  $(button).onclick = () => {
    if (seat || lifecycleBusy || !send({type:"queueRanked",teamSize})) return;
    lifecycleBusy = true;
    buttons();
    window.dispatchEvent(new CustomEvent("treadline:closeFriends"));
  };
}
function enter(type, classId, drill = false) {
  if (seat || lifecycleBusy) return false;
  if (touch.on) goFullscreen();
  const code = $("code").value.trim().toUpperCase();
  if (type !== "create" && !/^[A-Z0-9]{4}$/.test(code)) {
    $("status").textContent = "Enter a four-character room code.";
    return;
  }
  lifecycleBusy = send({
    type,
    code,
    classId,
    choose: true,
    name: $("playerName").value,
    mode: drill ? "training" : $("mode").value,
    drill,
    teamSize: Number($("mode").dataset.size),
    map: $("mode").dataset.arena,
    winTarget: Number($("winTarget").value),
    botLevel: $("botLevel").value,
  });
  buttons();
  return lifecycleBusy;
}
$("playerName").value = localStorage.duelName || "";
$("playerName").oninput = () => {
  try {
    localStorage.duelName = $("playerName").value.trim();
  } catch {}
};
setupTraining(send);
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
  if (!seat?.spectator && latest?.ranked && latest.live && latest.phase !== "finished" &&
      !window.confirm("Leaving now forfeits this ranked match for your team and affects Elo. Leave anyway?")) return;
  settings.dialog.close();
  send({ type: "leave" });
  forget();
  send({ type: "friendRefresh" });
  $("status").textContent = "";
  buttons();
}
// Leaving a live match takes a second press within 3 seconds. Ranked keeps
// its own confirm because it also forfeits.
function twoStep(button) {
  let armed = 0, label = "";
  return () => {
    const live = latest?.live && latest.phase !== "finished" && !seat?.spectator && !latest.ranked;
    // A double-click or double tap is one press: the second must come 0.4 s later.
    const since = performance.now() - armed;
    if (live && since < 400) return;
    if (!live || since < 3000) {
      armed = 0;
      if (label) setText(button, label);
      label = "";
      return leave();
    }
    armed = performance.now();
    label = button.textContent;
    setText(button, "Press again to leave");
    setTimeout(() => {
      if (label && performance.now() - armed >= 3000) {
        setText(button, label);
        label = "";
      }
    }, 3100);
  };
}
$("leaveWait").onclick = leave;
$("leaveGame").onclick = twoStep($("leaveGame"));
$("leaveTurn").onclick = twoStep($("leaveTurn"));
$("leaveMatch").onclick = twoStep($("leaveMatch"));
$("switchTeam").onclick = () => send({ type: "team" });
// Back to Tank Select until the match starts.
$("unlockTank").onclick = () => send({ type: "unlockTank" });
$("fillBots").onclick = () => {
  send({ type: "bot", fill: true });
  // Free-for-all: "Play vs bots" also starts the match, as it does in duels.
  if (latest?.mode === "ffa" && $("fillBots").classList.contains("major") && !$("startMatch").hidden)
    send({ type: "start" });
};
$("startMatch").onclick = () => send({ type: "start" });
const menu = setupHangar({ settings, enter, send, leave, modeUlt, resuming: !!seat });
$("options").hidden = true;
const serverNow = (now) => latest.serverTime + now - latest.arrival;
// Each round opens with a countdown before anyone can move or fire.
const counting = (now) => serverNow(now) < latest.startsAt;
function act(type, extra = {}) {
  if (started && predicted?.alive)
    send({ type, life: predicted.life, angle: aim, ...extra });
}
field.oncontextmenu = (e) => e.preventDefault();
const press = (code) => pressSlot(settings.action(code), code);
function pressSlot(slot, code) {
  if(!$("armory").hidden)return;
  if (seat?.spectator || latest?.held || tools.typing()) return;
  if (
    !started ||
    latest?.phase !== "fight" ||
    settings.dialog.open ||
    !predicted?.alive
  )
    return;
  if (!slot) return;
  if (isDirection(slot)) {
    keys[slot] = true;
    return;
  }
  if (slot === "orbitalZoom") return toggleStrikeZoom();
  if (slot === "autofire") {
    settings.toggleAutofire();
    return;
  }
  if (slot === "training") {
    if (latest.training) toggleTraining();
    return;
  }
  if (slot === "dash") {
    if (counting(performance.now())) return;
    aimAtMouse();
    dashQueued = dashAngle();
    return;
  }
  // While deployed, clicks place Orbital Strike shots instead.
  if (slot === "fire" && predicted.siegeReadyAt) return;
  if (slot === "fire") {
    if (code === "touch" && rail.press(predicted.railUntil > serverNow(performance.now()))) return;
    fire = true;
    return;
  }
  if (!touch.on && predicted.classId === "mountaineer") {
    const action = mountaineerKey(slot, predicted, serverNow(performance.now()));
    if (!action) return;
    if (action === "icicle") {
      if (settings.prefs.aim === "trackpad") aimRange = 360;
      castAimed("icicle");
      return;
    }
  }
  const type =
    DuelKit.actives.includes(slot) && predicted.items.includes(slot)
      ? slot
      : DuelKit.classes[predicted.classId].abilities[slot]?.[1];
  if (!type) return;
  if ((touch.on || settings.prefs.aim === "trackpad") && targeted.includes(type))
    aimRange = 360;
  if (type === "grenadeMode") {
    act(type, {
      value: predicted.grenadeMode === "magnetic" ? "electric" : "magnetic",
    });
    return;
  }
  preview = { code, type };
}
const release = (code) => releaseSlot(settings.action(code), code);
function releaseSlot(slot, code, cancel = false) {
  delete keys[slot];
  if (slot === "fire") {
    fire = false;
    if (code === "touch" && rail.release(cancel)) return;
  }
  if (preview?.code !== code) return;
  const { type, angle } = preview;
  preview = null;
  if (
    cancel ||
    !started ||
    latest?.phase !== "fight" ||
    settings.dialog.open ||
    !predicted?.alive
  )
    return;
  castAimed(type, angle);
}
function castAimed(type, direction) {
  aimAtMouse();
  const d = sight(type).d, angle = direction ?? aim;
  act(type, {
    angle, range: d,
    x: predicted.x + d * Math.cos(angle),
    y: predicted.y + d * Math.sin(angle),
  });
  aimTrace = { type, angle, until: performance.now() + 220 };
}
field.onmousedown = (e) => {
  if (deployed()) {
    if (settings.action("Mouse" + e.button) === "orbitalZoom") return toggleStrikeZoom();
    if (e.button === 0 && !settings.dialog.open)
      act("strike", worldPoint({ x: e.clientX, y: e.clientY }));
    return;
  }
  if (touch.on || settings.dialog.open || latest?.phase !== "fight") return;
  if (
    settings.prefs.aim === "trackpad" &&
    document.pointerLockElement !== field
  )
    try {
      field.requestPointerLock?.()?.catch(() => {});
    } catch {}
  // Keep a chorded secondary click from transferring focus away from play.
  if (e.button === 2) e.preventDefault();
  press("Mouse" + e.button);
};
field.onmousemove = (e) => {
  if (deployed() && !touch.on) strikeCursor = { x: e.clientX, y: e.clientY };
  if (touch.on || !started || settings.dialog.open || latest?.phase !== "fight")
    return;
  if (settings.prefs.aim === "trackpad") {
    const x = aimX + e.movementX,
      y = aimY + e.movementY,
      l = Math.hypot(x, y);
    if (l < 0.01) return;
    const scale = Math.min(1, 36 / l);
    aimX = x * scale;
    aimY = y * scale;
    aim = Math.atan2(y, x);
  } else if (predicted) {
    mousePosition = { x: e.clientX, y: e.clientY };
    aimAtMouse();
  }
};
field.addEventListener(
  "wheel",
  (event) => {
    if (settings.prefs.aim !== "trackpad" || !targeted.includes(preview?.type))
      return;
    event.preventDefault();
    const max = castSize(preview.type)[0];
    aimRange = Math.max(0, Math.min(max, aimRange - event.deltaY));
  },
  { passive: false },
);
function aimAtMouse() {
  if (touch.on || settings.prefs.aim !== "mouse" || !mousePosition || !predicted) return;
  const from = riding() && riderView ? riderView : predicted;
  const dx = mousePosition.x / zoom - (from.x - camera.x);
  const dy = mousePosition.y / zoom - (from.y - camera.y);
  aimRange = Math.hypot(dx, dy);
  if (aimRange > 0) aim = Math.atan2(dy, dx);
  aimX = 36 * Math.cos(aim);
  aimY = 36 * Math.sin(aim);
}
const heldButtons = new Set();
addEventListener("mousedown", (e) => heldButtons.add("Mouse" + e.button), true);
addEventListener("mouseup", (e) => heldButtons.delete("Mouse" + e.button), true);
addEventListener("blur", () => heldButtons.clear());
addEventListener("mouseup", (e) => release("Mouse" + e.button));
addEventListener("blur", stopInput);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopInput();
  else if (!$("networkMeter").hidden) resetMeter();
});
$("autofire").onmousedown = (e) => e.preventDefault();
$("autofire").onclick = () => settings.toggleAutofire();
// While Artillery is deployed the camera pulls back over the whole arena.
let wideStrike = false, strikeScale = 1;
const reduceZoom = matchMedia("(prefers-reduced-motion: reduce)");
function toggleStrikeZoom() {
  if (!deployed() || settings.dialog.open || latest?.held || tools.typing()) return;
  wideStrike = !wideStrike;
  $("strikeZoom").setAttribute("aria-pressed", String(wideStrike));
}
$("strikeZoom").onclick = toggleStrikeZoom;
let overview = 0,
  strikeCursor = null;
const deployed = () => !$("strike").hidden;
function worldPoint({ x, y }) {
  return { x: camera.x + x / zoom, y: camera.y + y / zoom };
}
$("strikeClose").onclick = () => act("siege");
function updateStrike(local, serverTime) {
  const left = local.siegeRounds;
  const open =
    started &&
    latest.phase === "fight" &&
    local.alive &&
    local.siegeReadyAt > 0 &&
    serverTime < local.siegeEnd;
  if (open && !deployed() && document.pointerLockElement)
    document.exitPointerLock();
  if (!open) {
    strikeCursor = null;
    wideStrike = false;
  } else if (!deployed()) {
    strikeScale = 1;
    $("strikeZoom").setAttribute("aria-pressed", "false");
  }
  $("strike").hidden = !open;
  document.body.classList.toggle("deployed", open);
  if (!open) return;
  const zoomLabel = (touch.on ? "" : keyName(settings.prefs.binds.orbitalZoom) + " · ") + "Wide view";
  if ($("strikeZoom").textContent !== zoomLabel) $("strikeZoom").textContent = zoomLabel;
  const wait = local.siegeReadyAt - serverTime;
  $("strikeInfo").textContent =
    (touch.on ? "Tap" : "Click") +
    " to place " +
    left +
    (left === 1 ? " more shot" : " more shots") +
    " · " +
    (wait > 0
      ? "ready in " + (wait / 1000).toFixed(1) + "s"
      : Math.ceil((local.siegeEnd - serverTime) / 1000) + "s left") +
    " · +50% armor class";
}
// Moves the camera between the tank and a view that fits the arena.
function frameCamera(local, elapsed, now) {
  const target = deployed() ? 1 : 0;
  overview += (target - overview) * (1 - Math.exp(-elapsed / 90));
  if (Math.abs(target - overview) < 0.002) overview = target;
  const { x, y, w, h } = DuelMap.bounds,
    margin = touch.on ? 10 : 58,
    fit = Math.min(
      baseZoom,
      innerWidth / (w + 40),
      (innerHeight - 2 * margin) / h,
    );
  const reduced = $("motion").checked || reduceZoom.matches;
  const opening = latest.phase === "fight" && latest.round === 1 &&
    !latest.training && !latest.held && !deployed();
  const remaining = opening ? latest.startsAt - serverNow(now) : 0;
  const normal = deploymentZoom(baseZoom, fit, remaining, reduced);
  strikeScale = orbitalScale(strikeScale, wideStrike && deployed(), elapsed, reduced);
  zoom = (normal + (fit - normal) * overview) * strikeScale;
  // Keep the camera over the arena, with a thin border of the outside, so
  // the screen never fills with empty void near an edge.
  const middle = (tank, lo, extent, size) => {
    const arena = lo + extent / 2;
    if (size > 5000 && strikeScale !== 1) return arena - size / 2;
    const pad = 90, least = lo - pad, most = lo + extent + pad - size;
    if (most < least) return arena - size / 2;
    return Math.max(least, Math.min(most, tank + (arena - tank) * overview - size / 2));
  };
  camera.x = middle(local.x, x, w, viewWidth());
  camera.y = middle(local.y, y, h, viewHeight());
  const scale = field.width / innerWidth;
  ctx.setTransform(scale * zoom, 0, 0, scale * zoom, 0, 0);
}
function updateCountdown(serverTime) {
  const wait = latest.startsAt - serverTime,
    show = latest.phase === "fight" && latest.startsAt > 0 && wait > -700,
    intro = menu.countdown(latest, seat, wait);
  const card = $("countdown");
  const visible = show && !intro;
  if (card.hidden === visible) card.hidden = !visible;
  if (!visible) return;
  const go = wait <= 0;
  const label = wait > 3000 ? "Stand by" : !go ? String(Math.ceil(wait / 1000))
    : !latest.control ? "Fight" : !latest.control.stage ? "Capture"
    : latest.control.rig ? "Assault" : "Gather";
  const call = $("deploymentCall");
  if (call.textContent !== label || card.dataset.start !== String(latest.startsAt)) {
    card.dataset.start = latest.startsAt;
    card.classList.toggle("go", go);
    const draw = latest.mode === "random" && latest.players.find(p => p.id === seat.id);
    $("deploymentMode").textContent = draw
      ? "Round " + latest.round + " / 5 · Tier " + DuelKit.randomTier(latest.round)
      : menu.modeName(latest);
    const gear = $("randomGear");
    gear.hidden = !draw;
    if (draw && gear.dataset.start !== String(latest.startsAt)) {
      gear.dataset.start = latest.startsAt;
      gear.replaceChildren(...draw.items.map(id => {
        const row = document.createElement("div");
        row.append(insignia(itemMarks[id]), DuelKit.store[id][0]);
        return row;
      }));
    }
    call.textContent = label;
    if (latest.control && !go && wait <= 3000) play("matchTick");
    if (!$("motion").checked && !reduceZoom.matches)
      call.animate([{ opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" }], { duration: 180, easing: "ease-out" });
  }
  const calm = $("motion").checked || reduceZoom.matches;
  card.style.opacity = go && !calm ? Math.min(1, (700 + wait) / 280) : 1;
  $("deploymentProgress").style.transform = "scaleX(" +
    (calm ? 1 : Math.min(1, Math.max(0, 1 - wait / 3000))) + ")";
}

let downTicks = 0, returnUntil = 0;
function updateLifeCard(local, watched, now) {
  const card = $("respawn");
  const active = latest.phase === "fight" && !latest.training && !seat.spectator &&
    !local.mule && !riding() && $("armory").hidden && $("roundEnd").hidden;
  const down = active && !local.alive && !ffa();
  const ticks = down && latest.control ? Math.max(0, local.respawnAt - latest.control.elapsed) : 0;
  if (down) {
    if (card.hidden || card.classList.contains("online")) downTicks = Math.max(1, ticks);
    returnUntil = 0;
  }
  const visible = down || (active && local.alive && now < returnUntil);
  if (card.hidden === visible) card.hidden = !visible;
  if (!visible) return;
  const returning = !down;
  const timed = down && !!latest.control;
  const title = returning ? "Back online" : timed ? "Redeploying" : "Tank destroyed";
  const detail = returning ? "" : timed
    ? (destroyedBy ? "Destroyed by " + destroyedBy : "Tank destroyed")
    : watched === local ? "Out this round" : "Watching " + watched.name;
  const clock = timed ? Math.ceil(ticks / 60) + "s" : "";
  if ($("lifeTitle").textContent !== title) {
    card.classList.toggle("online", returning);
    $("signalMark").setAttribute("d", returning ? "M9 18l6 6 12-13" : "M11 11l14 14m0-14L11 25");
    $("lifeTitle").textContent = title;
  }
  if ($("lifeDetail").textContent !== detail) $("lifeDetail").textContent = detail;
  if ($("lifeClock").textContent !== clock) $("lifeClock").textContent = clock;
  const fill = timed ? 1 - Math.min(1, ticks / downTicks) : 1;
  $("lifeProgress").style.transform = "scaleX(" + fill + ")";
}
// Time left in the round, then how long until the storm closes.
let stormSeen = false;
function updateClock(local, serverTime, storm) {
  const { time } = ffa() ? DuelKit.ffaRules(latest) : demo.round,
    { shrink, wait, close } = demo.storm,
    show = latest.phase === "fight" && latest.startsAt > 0 && !latest.training && !latest.control,
    left = storm
      ? shrink + wait + close - storm.age
      : Math.min(time, latest.startsAt + time - serverTime),
    seconds = Math.max(0, Math.ceil(left / 1000)),
    danger = !!storm && local.alive && DuelKit.outside(local, storm),
    [big, small] = $("clock").children;
  $("clock").hidden = !show;
  if (storm && show && !stormSeen) play("storm");
  stormSeen = !!storm && show;
  if (!show) return;
  $("clock").className = danger ? "danger" : storm ? "storm" : left <= 30000 ? "soon" : "";
  setText(big,
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"));
  // Round wins as pips under the clock: yours in blue on the left, theirs in
  // red on the right. Relay Hunt also counts the drones still flying.
  const pips = $("pips"), target = latest.winTarget || 5,
    foe = latest.players.find((p) => p.team !== local.team);
  pips.hidden = ffa() || !foe;
  if (!pips.hidden) {
    const row = (wins, side) => Array.from({ length: target }, (_, i) =>
      `<em class="${side}${i < wins ? " won" : ""}"></em>`).join("");
    const drones = latest.mode === "relay" ? (latest.drones?.length ?? 0) : -1;
    const html = row(local.wins || 0, "ally") + "<u></u>" + row(foe.wins || 0, "foe") +
      (drones >= 0 ? `<small>${drones} ${drones === 1 ? "drone" : "drones"} left</small>` : "");
    if (pips.innerHTML !== html) pips.innerHTML = html;
  }
  setText(small, !storm
    ? ""
    : danger
      ? "Get inside the circle! " + Math.round(storm.dps) + " damage a second"
      : "Sudden death · stay inside the circle");
}
// Abilities that show as running, and when each one ends.
const running = {
  shield: "shieldUntil",
  slam: "slamUntil",
  capacitor: "capacitorUntil",
  breakdown: "breakdownUntil",
  frenzy: "frenzyUntil",
  blitz: "blitzEnd",
  flashover: "rushUntil",
  incendiary: "incendiaryUntil",
  firepower: "firepowerUntil",
  seeking: "seekingUntil",
  saboflage: "cloakUntil",
  fixer: "fixUntil",
  ice: "iceUntil",
  icicle: "iceUntil",
  recall: "screenUntil",
  meltdown: "meltdownUntil",
  tether: "tetherUntil",
  bunker: "bunkerUntil",
  lens: "lensUntil",
  prism: "prismUntil",
  fade: "fadeUntil",
  ambush: "ambushUntil",
  plow: "plowReady",
  brace: "braceUntil",
  stampede: "stampedeUntil",
  railgun: "railUntil",
};
function updateAbilities(local, kit, items, serverTime) {
  const unlock = DuelKit.ultLocked(latest.startsAt, serverTime)
    ? latest.startsAt + demo.round.ultLock
    : 0;
  const ability = (slot, [name, type], kind) => ({
    slot,
    name,
    type,
    kind,
    until: Math.max(
      local.cooldowns?.[type] || 0,
      slot === "ultimate" ? unlock : 0,
    ),
    active:
      (type === "hammer" && local.hammerReadied) ||
      (type === "ricochet" && local.bounceReady) ||
      (type === "mark" && (latest.markUntil > serverTime || latest.outline?.until > serverTime)) ||
      (type === "siege" && local.siegeReadyAt > 0) ||
      local[running[type]] > serverTime,
    badge:
      type === "grenade"
        ? local.grenadeCharges
        : type === "icicle"
          ? local.icicles
        : type === "launch"
          ? local.launchCharges
        : type === "dash" && DuelKit.dashStore(local) > 1
          ? DuelKit.dashesReady(local, serverTime)
          : undefined,
    // One salvo button does both jobs: tap to switch grenades, drag to throw.
    ...(type === "grenade" && {
      tap: () => pressSlot("mode", "touch"),
      caption: local.grenadeMode === "magnetic" ? "Magnetic" : "Electric",
      tone: local.grenadeMode,
    }),
  });
  const ultimate = kit.abilities.ultimate,
    visible =
      latest.phase === "fight" &&
      local.alive &&
      $("strike").hidden &&
      $("training").hidden &&
      !settings.dialog.open;
  if (!touch.on) {
    const desktop = (slot, spec, kind) => {
      const entry = ability(slot, spec, kind);
      entry.key = keyName(
        settings.prefs.binds[slot === "ultimate" && modeUlt(local) ? "mode" : slot],
      );
      // With no grenades left, count down to the next one.
      if (spec[1] === "grenade" && !local.grenadeCharges)
        entry.until = local.grenadeRechargeAt;
      if (spec[1] === "launch" && !local.launchCharges)
        entry.until = local.launchRechargeAt;
      return entry;
    };
    const iceReady = local.classId === "mountaineer" && local.iceUntil > serverTime && local.icicles > 0;
    const order = ["secondary", "first", "second", "mode"];
    showSkills(
      visible,
      [
        desktop("dash", ["Dash", "dash"], "dash"),
        ...order
          .filter((slot) => kit.abilities[slot] && kit.abilities[slot] !== ultimate)
          .filter((slot) => kit.abilities[slot][1] !== "icicle")
          .map((slot) => desktop(slot, kit.abilities[slot], "normal")),
        ...items.map(([slot, spec]) => desktop(slot, spec, "item")),
        iceReady ? desktop("mode", kit.abilities.secondary, "ultimate") : desktop("ultimate", ultimate, "ultimate"),
      ],
      serverTime,
    );
    return;
  }
  touch.update(
    visible,
    [
      ability("dash", ["Dash", "dash"], "dash"),
      ...Object.entries(kit.abilities)
        .filter(([, spec]) => spec !== ultimate && spec[1] !== "grenadeMode")
        .filter(([, spec]) => spec[1] !== "icicle" || local.iceUntil > serverTime)
        .map(([slot, spec]) => ability(slot, spec, "normal")),
      ability("ultimate", ultimate, "ultimate"),
      ...items.map(([slot, spec]) => ability(slot, spec, "item")),
    ],
    serverTime,
  );
}
// Rebuilds the ability list only when something on it changes.
function muleControls(h,now){
 const key=s=>keyName(settings.prefs.binds[s]),specs=[]
 function add(type,name,bind,kind='normal',ticks=0,active=false,badge=''){
   specs.push({slot:'yard'+name,type,name,key:bind,kind,until:ticks?now+ticks*1000/60:0,active,badge})
 }
 const [top,front,rear,shield]=h.fit
 if(h.seat===0){
   add('motor','Drive',key('up')+' / '+key('down'),'dash',0,Math.abs(h.v)>10)
   add('wheel','Steer',key('left')+' / '+key('right'))
   if(front===2)add('claws',h.claw?.id?'Throw':'Grab',key('dash'),'ultimate',h.claw?.id?0:h.front,!!h.claw?.id)
   if(front===1)add('twins','Front guns','AUTO','ultimate',h.nose)
   if(front===0)add('plateHull','Hull','PASSIVE','item')
 }else if(h.seat===1){
   add('sights','Aim','Mouse','dash')
   add(['gatling','twins','salvo'][top],['Minigun','Heavy twin','Missiles'][top],key('fire'),'ultimate',0,fire||settings.prefs.autofire)
   add('cycleFire',settings.prefs.autofire?'Auto on':'Auto off',key('autofire'),'item',0,settings.prefs.autofire)
 }else{
   if(shield>=0)add(['arcWall','bubble','splitWall'][shield],['Aim arc','Dome','Split'][shield],key('fire'),'normal',0,h.active,Math.round(h.energy*100)+'%')
   if(rear>=0)add(['thrusters','snarePad','fogBank'][rear],['Boost','Trap','Smoke'][rear],key('dash'),'ultimate',h.rear,!!h.jet)
   if(!specs.length)add('plateHull','No gear','—')
 }
 if(touch.on){
   showSkills(false)
   touch.update(true,specs.filter(s=>['claws','thrusters','snarePad','fogBank'].includes(s.type)).map(s=>({...s,slot:'dash',caption:s.name})),now)
 }else showSkills(true,specs,now)
}

let controlsStamp = "";
const status = (r) =>
  r.locked ? ` (locked ${r.locked}s)` : r.wait ? ` (${r.wait}s)` : "";
function updateControls(summary, rows) {
  const { autofire, describe, binds } = settings.prefs;
  const label = "Autofire " + (autofire ? "on" : "off"),
    key = touch.on ? "" : keyName(binds.autofire);
  if ($("autofire").textContent !== label + key) {
    const k = document.createElement("kbd");
    k.textContent = key;
    $("autofire").replaceChildren(label, ...(key ? [k] : []));
    $("autofire").setAttribute("aria-pressed", autofire);
  }
  const stamp = JSON.stringify([summary, rows, describe]);
  if (stamp === controlsStamp) return;
  controlsStamp = stamp;
  if (!describe) {
    const title = document.createElement("strong");
    title.textContent = summary;
    $("controls").replaceChildren(title);
    return;
  }
  $("controls").replaceChildren(
    summary,
    ...rows.map((r) => {
      const row = document.createElement("div"),
        name = document.createElement("b");
      name.textContent =
        r.key + " · " + r.name + status(r);
      row.className = r.wait || r.locked ? "cooling" : "";
      row.append(name, r.text ? " — " + r.text : "");
      return row;
    }),
  );
}
let wasLocked = false;
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === field;
  if (
    wasLocked &&
    !locked &&
    started &&
    latest?.phase === "fight" &&
    document.hasFocus() &&
    $("strike").hidden &&
    $("training").hidden &&
    !settings.dialog.open
  )
    settings.open();
  wasLocked = locked;
});
// Enter or Space skips the round result card. Capture runs this before chat.
addEventListener("keydown", (e) => {
  // In the shop or the post-match picker, Enter means Ready, not chat.
  if (!$("armory").hidden && $("roundEnd").hidden && (e.code === "Enter" || e.code === "NumpadEnter") &&
      !e.repeat && !tools.typing() && !settings.dialog.open && !document.activeElement?.matches?.("input, textarea, button")) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!$("ready").hidden && !$("ready").disabled) $("ready").click();
    return;
  }
  if (!$("roundEnd").hidden && (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") &&
      !e.repeat && !tools.typing() && !settings.dialog.open) {
    e.preventDefault();
    e.stopImmediatePropagation();
    $("roundSkip").click();
  }
}, true);
addEventListener("keydown", (e) => {
  if (started && !$("zoneShop").hidden && e.code === "KeyB" &&
      !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !tools.typing() &&
      !settings.dialog.open && !settings.action(e.code)) {
    e.preventDefault();
    if ($("armory").hidden) $("zoneShop").click();
    else $("ready").click();
    return;
  }
  if (
    !started ||
    settings.dialog.open ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    !acceptKey(settings.action(e.code), e.repeat, document.hasFocus())
  )
    return;
  e.preventDefault();
  press(e.code);
});
addEventListener("keyup", (e) => release(e.code));
function flushInputs() {
  if (outbox.length && send({ type: "inputs", samples: outbox.slice(-8), life: predicted.life }))
    outbox = [];
}
function inputStep(now) {
  if(!$("armory").hidden)return;
  if (
    seat?.spectator ||
    latest?.held ||
    tools.typing() ||
    !(predicted.alive || riding()) ||
    latest.phase !== "fight" ||
    settings.dialog.open ||
    counting(now) ||
    pending.length >= 120
  )
    return;
  aimAtMouse();
  const artillery = predicted.classId === "artillery",
    firing = fire || rail.take(predicted.railUntil > serverNow(now), predicted.railReadyAt <= serverNow(now)) || (settings.prefs.autofire&&(riding()?riderSeat===1:!predicted.mule||latest.control.rig.seat===1));
  const i = {
    seq: ++seq,
    ...steering(),
    angle: aim,
    fire: firing,
  };
  if (dashQueued !== null) i.dash = dashQueued;
  dashQueued = null;
  const stepTime = latest.serverTime + (pending.length + 1) * (1000 / 60);
  simulate(predicted, i, tanksAround(latest.players), Math.max(serverNow(now), stepTime));
  pending.push(i);
  outbox.push(i);if(predicted.mule||predicted.tossEnd||riding())return;
  const time = serverNow(now);
  // Rockets are sent one by one. The margin keeps jitter from wasting a shot.
  const busy = artillery && (predicted.siegeReadyAt || predicted.volleyEnd > time);
  if (
    firing &&
    !busy &&
    !DuelKit.tooFast(predicted, time) &&
    !(predicted.railUntil > time) &&
    now - lastShot >= DuelKit.interval(predicted, time) + (artillery ? 40 : 0)
  ) {
    const late = now - lastShot - DuelKit.interval(predicted, time);
    lastShot = late < 25 ? now - late : now;
    if (artillery) {
      flushInputs();
      act("rocket");
    }
    const shot = { type: "shot", id: seat.id, start: now };
    events.push(shot);
    const cls = predicted.classId, speed = DuelKit.classes[cls].bulletSpeed;
    if (!$("motion").checked && speed && !DuelKit.demo.pellets[cls] && !predicted.bounceReady &&
        !(predicted.stunnedUntil > time || predicted.vaultUntil > time ||
          predicted.blitzEnd > time || predicted.hammerSwingUntil > time)) {
      const reach = artillery ? DuelKit.demo.rocket.muzzle : 60;
      const x = predicted.x + smoothX, y = predicted.y + smoothY;
      const dx = Math.cos(aim), dy = Math.sin(aim);
      const side = cls === "gunner" ? -(predicted.barrel || 1) * 12 : 0;
      const mx = x + dx * reach - dy * side, my = y + dy * reach + dx * side;
      const wall = DuelMap.hit(x, y, mx + dx * speed / 60, my + dy * speed / 60);
      const clearance = wall ? wall.t * (reach + speed / 60) - reach : speed / 60;
      if (clearance > 0) shot.launch = { mx, my, angle: aim, speed, clearance,
        seq: i.seq, life: predicted.life, cls };
    }
  }
}
function blended(a, b, q) {
  if (!a || a.life !== b.life || a.wingSide !== b.wingSide || a.alive !== b.alive || a.hidden !== b.hidden)
    return b;
  const result = { ...b, x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q };
  if (Number.isFinite(b.trackTravel))
    result.trackTravel = a.trackTravel + (b.trackTravel - a.trackTravel) * q;
  if (Number.isFinite(a.miniAngle) && Number.isFinite(b.miniAngle))
    result.miniAngle = a.miniAngle + (b.miniAngle - a.miniAngle) * q;
  for (const k of ["angle", "bodyAngle"])
    if (Number.isFinite(a[k]) && Number.isFinite(b[k]))
      result[k] =
        a[k] + Math.atan2(Math.sin(b[k] - a[k]), Math.cos(b[k] - a[k])) * q;
  return result;
}
// Immutable snapshots are reused across display frames. Index busy volleys
// once, keeping the tiny-list path allocation-free.
const entityIndexes = new WeakMap();
const nextSample = new WeakMap();
function snapshotEntity(list, id) {
  if (list.length < 12) return list.find(b => b.id === id);
  let index = entityIndexes.get(list);
  if (!index) {
    index = new Map();
    for (const entity of list) if (!index.has(entity.id)) index.set(entity.id, entity);
    entityIndexes.set(list, index);
  }
  return index.get(id);
}
function render(now, elapsed) {
  const drawTime = netClock.drawTime(now);
  const found = frames.findIndex(f => f.serverTime >= drawTime);
  const index = found < 0 ? frames.length - 1 : found;
  const end = frames[index] || latest, begin = frames[index - 1] || end;
  // Freeze the curve on first use. A packet arriving halfway through a
  // segment must not retroactively change its tangent.
  if (!nextSample.has(end)) nextSample.set(end, frames[index + 1]);
  const before = frames[index - 2], after = nextSample.get(end);
  const q = Math.max(
    0,
    Math.min(
      1,
      (drawTime - begin.serverTime) / Math.max(1, end.serverTime - begin.serverTime),
    ),
  );
  const interp = (key) =>
    end[key].map((b) =>
      blended(
        begin[key] && snapshotEntity(begin[key], b.id),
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
    // Blitzkrieg steers the tank by itself.
    angle: serverNow(now) < predicted.blitzEnd ? predicted.angle : aim,
  };
  if (motionFrame && local.alive) {
    const remaining = stepRemainder(debt, motionFrame.dx, motionFrame.dy);
    local.x -= motionFrame.dx * remaining;
    local.y -= motionFrame.dy * remaining;
  }
  // The host sends no position for a hidden tank.
  const players = end.players.map(b => {
    const a = snapshotEntity(begin.players, b.id);
    if (!a || b.id === seat.id || a.hidden || b.hidden || a.polarMove || b.polarMove ||
        a.dashTicks || b.dashTicks || !a.alive || !b.alive) return blended(a, b, q);
    const share = movementShare(before && snapshotEntity(before.players, b.id), a, b,
      after && snapshotEntity(after.players, b.id), q, end.serverTime - begin.serverTime,
      begin.serverTime - before?.serverTime, after?.serverTime - end.serverTime);
    return blended(a, b, share);
  })
    .filter((p) => !p.hidden)
    .map((p) => {
      if (p.id !== seat.id) return p;
      // Both halves of a swap must use the same interpolation clock.
      if (p.life === local.life && p.alive && local.alive &&
          (p.polarMove || local.polarMove || begin.players.find(a => a.id === p.id)?.polarMove)) {
        local.x = p.x;
        local.y = p.y;
        local.polarMove = p.polarMove;
        smoothX = smoothY = 0;
      }
      local.miniAngle = p.miniAngle;
      return local;
    });
  // A Decoy is drawn as its Mirage, wherever the Mirage really is.
  for (const d of end.decoys ? interp("decoys") : []) {
    const owner = d.owner === seat.id ? local : latest.players.find((p) => p.id === d.owner);
    if (owner)
      players.push({
        ...owner,
        ...d,
        decoy: true,
        alive: true,
        hidden: false,
        fadeUntil: 0,
        ambushUntil: 0,
        cloakUntil: 0,
        dashTicks: 0,
      });
  }
  // Once your tank is destroyed, you watch a teammate until the round ends.
  const wreck = !local.alive && !$("motion").checked && events.findLast(
    e => e.type === "death" && e.id === local.id && now - e.start < 650);
  // A Mule crew pilot watches the Mule.
  const mule = riding() && players.find((p) => p.mule);
  if (mule) riderView = { x: mule.x, y: mule.y };
  const watched = mule ||
    (!local.alive && !wreck &&
      players.find((p) => p.alive && !p.decoy && p.team === local.team)) ||
    local;
  frameCamera(watched, elapsed, now);
  // Camera coordinates also drive mouse aim. Keep feedback in screen space.
  const edge = watched === local && !seat.spectator
    ? hitEdge(latestHits.get(local.id), now) : 0;
  drawYard(ctx, camera, viewWidth(), viewHeight(), settings.prefs.theme, $("motion").checked ? 0 : now);
  drawControl(ctx,camera,latest.control,settings.prefs.theme);
  drawRocks(ctx, camera, end.rocks, serverNow(now));
  drawPortals(ctx, camera, serverNow(now) - latest.startsAt, now);
  // Shade the floor your team can't see, where enemies could be hiding.
  if (settings.prefs.shadows && watched.alive)
    drawCoverShadows(ctx, camera, ffa()
      ? [watched]
      : players.filter((p) => p.alive && !p.decoy && p.team === watched.team));
  drawTrail(players, now);
  const scene = {
    viewWidth: viewWidth(), viewHeight: viewHeight(),
    rocks: end.rocks,
    touch: touch.on,
    reducedMotion: $("motion").checked,
    camera,
    time: now,
    serverTime: serverNow(now),
    keys,
    events,
    players,
    localId: watched.id,
    ally: (id) =>
      latest.players.find((p) => p.id === id)?.team === local.team,
  };
  const bullets = [];
  for (const b of end.bullets) {
    const a = snapshotEntity(begin.bullets, b.id);
    if (!a) {
      const fresh = firstFlight(b, begin.serverTime, end.serverTime, drawTime);
      if (fresh) bullets.push(fresh);
    } else if (b.turn && a.bounces !== b.bounces) {
      bullets.push(bounced(a, b, q));
    } else {
      const sample = blended(a, b, q);
      if (Number.isFinite(a.travel) && Number.isFinite(b.travel))
        sample.travel = a.travel + (b.travel - a.travel) * q;
      bullets.push(sample);
    }
  }
  // Let the last illuminated trail die away at the last known location.
  // No reconstructed projectile can fly through a wall or signal damage.
  if (!scene.reducedMotion && begin !== end && q < 1 && end.serverTime - begin.serverTime <= 100) {
    for (const a of begin.bullets) {
      if (!snapshotEntity(end.bullets, a.id)) drawFlightTrail(ctx, camera, a, 1 - q, scene.ally(a.owner));
    }
  }
  if (!scene.reducedMotion && local.alive && !seat.spectator && !latest.held && latest.phase === "fight") {
    const ack = end.players.find(p => p.id === seat.id)?.lastProcessedInput;
    for (const e of events) {
      const shot = e.launch, age = now - e.start;
      if (!shot || shot.seq <= ack || shot.life !== local.life || shot.cls !== local.classId) continue;
      const length = launchLength(age, shot.speed, shot.clearance);
      if (length > 0) drawFlightTrail(ctx, camera, {
        x: shot.mx + length * Math.cos(shot.angle), y: shot.my + length * Math.sin(shot.angle),
        angle: shot.angle, travel: length, kind: shot.cls === "artillery" ? "rocket" : "shell",
      }, 1 - age / 100);
    }
  }
  const missiles = interp("missiles"),
    picks = end.picks ? interp("picks") : [];
  scene.picks = picks;
  scene.hive = end.hive ? interp("hive") : [];
  scene.trips = end.trips || [];
  scene.panes = end.panes || [];
  scene.bullets = bullets;
  scene.missiles = missiles;
  stepEffects(scene);
  drawProjectilesAndFields(ctx, {
    ...scene,
    grenades: interp("grenades"),
    fields: end.fields.filter((f) => !(f.born > scene.serverTime)),
  });
  drawLowEffects(ctx, scene);
  drawDashes(ctx, scene);
  // The local pilot switches immediately, ahead of interpolated remote movement.
  const wings = (end.wings ? interp("wings") : []).map(w =>
    w.owner === local.id && w.wingSide !== local.wingSide
      ? latest.wings?.find(next => next.owner === local.id) || w : w);
  for (const w of wings) {
    const ally = w.team === local.team, own = w.owner === watched.id;
    const x = w.x - camera.x, y = w.y - camera.y;
    const color = own ? "#ffe38d" : ally ? "#89e3ff" : "#ff9b87";
    if (own && w.goal) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(w.goal.x - camera.x, w.goal.y - camera.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w.goal.x - camera.x, w.goal.y - camera.y, 24, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.82, 0.82);
    ctx.globalAlpha = 0.73;
    drawPlayerTank(ctx, { ...w, classId: "flanker", wingSide: 1 - w.wingSide },
      { ...scene, camera: w, portrait: true, isLocal: ally });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = "#102429";
    ctx.fillRect(-28, -64, 56, 20);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.font = "700 15px 'Barlow Condensed', sans-serif";
    ctx.fillText(own ? "MY AI" : "AI", 0, -49);
    ctx.restore();
  }
  for (const p of players)
    if (p.alive && !p.hidden && p.hopTicks > 0) {
      landingMark({ x: p.hopX, y: p.hopY }, p.team === local.team ? "#147697" : "#c2403a", p.thrusting);
      if (!p.thrusting || scene.reducedMotion) continue;
      ctx.save();
      ctx.translate(p.x - camera.x, p.y - camera.y);
      ctx.rotate(Math.atan2(p.hopY - p.y, p.hopX - p.x));
      const plume = 40 * Math.sin(Math.PI * p.hopTicks / demo.hop.ticks);
      for (const y of [-17, 17]) {
        for (const [length, width, color] of [[plume, 6, "#ff7926"], [plume * 0.6, 3, "#fff4c4"]]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(-24, y - width);
          ctx.lineTo(-32 - length, y);
          ctx.lineTo(-24, y + width);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  // Paint behind the sprite so no spark can overdraw the hull or barrel.
  for (const e of events) {
    if (e.type !== "damage" || !e.confirmed || !Number.isFinite(e.incoming) || now - e.start >= 145) continue;
    const target = players.find(p => !p.decoy && p.id === e.id);
    drawSparkFan(ctx, e, now - e.start, camera, scene.reducedMotion, target);
  }
  for (const p of players)
    if (p.alive)
      if(p.mule)drawRig(ctx,p,scene,latest.control)
      else if(p.tossEnd&&!p.hidden){
        const progress=Math.max(0,Math.min(1,1-(p.tossEnd-latest.control.elapsed)/30))
        const lift=4*progress*(1-progress)
        const X=p.x-camera.x,Y=p.y-camera.y
        ctx.save();ctx.fillStyle='#0d1d2b70';ctx.beginPath();ctx.ellipse(X,Y,33,18,0,0,2*Math.PI);ctx.fill()
        ctx.translate(X,Y-(scene.reducedMotion?12:55)*lift)
        ctx.scale(1+.15*lift,1+.15*lift);ctx.translate(-X,-Y)
        drawPlayerTank(ctx,p,{...scene,isLocal:p.team===local.team})
        ctx.restore()
      }else drawPlayerTank(ctx,p,{...scene,isLocal:p.team===local.team})
  drawHitFlashes(ctx, latestHits, scene);
  // The stored angle is the incoming round's heading. Show the entry side.
  for (const p of players) {
    if (!p.alive || p.hidden || !(p.weakUntil > scene.serverTime)) continue;
    ctx.save();
    ctx.translate(p.x - camera.x, p.y - camera.y);
    ctx.rotate(p.weakAngle + Math.PI);
    ctx.globalAlpha = Math.min(1, (p.weakUntil - scene.serverTime) / 250);
    ctx.beginPath();
    ctx.arc(0, 0, 39, -demo.apt.cone, demo.apt.cone);
    ctx.strokeStyle = "#25151c";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = "#ff633b";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#fff7bc";
    ctx.fillRect(35, -3, 8, 6);
    ctx.restore();
  }
  // Show the local Artillery player's next blast bonus on visible targets.
  for (const p of players) {
    if (!p.alive || p.hidden || !p.saturationStacks) continue;
    ctx.save();
    ctx.translate(p.x - camera.x, p.y - camera.y + 49);
    ctx.fillStyle = "#101923";
    ctx.fillRect(-22, -5, 44, 10);
    for (let i = 0; i < demo.saturation.cap; i++) {
      ctx.fillStyle = i < p.saturationStacks ? "#ffac46" : "#516273";
      ctx.fillRect(-19 + i * 10, -3, 8, 6);
    }
    ctx.restore();
  }
  drawStuckCharges(ctx, { ...scene, fields: end.fields });
  drawHighEffects(ctx, scene);
  for (const p of players) {
    const target =
      p.blitzEnd > scene.serverTime
        ? players.find((o) => o.id === p.blitzLock)
        : p === local && preview?.type === "blitz"
          ? lockable(local, players, end.fields, scene.serverTime)
          : null;
    if (target)
      drawLock(target, p.team === local.team ? "#147697" : "#c2403a", now);
  }
  drawGrass(ctx, camera, scene.reducedMotion ? 0 : now, viewWidth(), viewHeight(), settings.prefs.theme);
  drawSmoke(ctx, { ...scene, fields: end.fields });
  const storm = latest.control || latest.training || ffa()
    ? null
    : DuelKit.storm(latest.phase === "fight" && latest.startsAt, scene.serverTime);
  if (storm) drawStorm(ctx, camera, storm, now, zoom);
  // Private targeting cues sit above smoke, grass and the shadow pass.
  drawScan(ctx, latest.outline, scene);
  for (const f of end.fields) if (f.mode === "charge" && f.owner === seat.id) {
    ctx.save();
    ctx.translate(f.x - camera.x, f.y - camera.y);
    ctx.rotate(Math.PI / 4);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#14232e";
    ctx.strokeRect(-12, -12, 24, 24);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = f.boomAt ? "#ff9853" : "#8cfff5";
    ctx.strokeRect(-12, -12, 24, 24);
    ctx.restore();
  }
  drawCombatEvents(ctx, events, scene);
  if (edge) {
    ctx.save();
    ctx.strokeStyle = "rgba(230,70,50," + edge + ")";
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, viewWidth() - 18, viewHeight() - 18);
    ctx.restore();
  }
  drawZoneArrows(ctx, camera, latest.control, viewWidth(), viewHeight());
  // A nearby death pulses the screen edge. Same cue with reduced motion,
  // since it is a flash and not movement.
  const pulse = deathPulse(events, watched, now);
  if (pulse) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,240,214," + pulse + ")";
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, viewWidth() - 12, viewHeight() - 12);
    ctx.restore();
  }
  drawYardCues(ctx, camera, latest.control, players, local, viewWidth(), viewHeight(), now);
  events = events.filter((e) => now - e.start < 1500);
  drawSight(local, now);
  drawReticle(local);
  drawBounces(local);
  const kit = DuelKit.classes[local.classId],
    remaining = local.cooldowns || {};
  const activeItems = DuelKit.actives
    .filter((id) => local.items.includes(id))
    .map((id) => [id, [DuelKit.store[id][0], id]]);
  const wait = (type) =>
    Math.max(0, Math.ceil(((remaining[type] || 0) - scene.serverTime) / 1000));
  const ultWait =
    DuelKit.ultLocked(latest.startsAt, scene.serverTime) &&
    Math.ceil(
      (latest.startsAt + demo.round.ultLock - scene.serverTime) / 1000,
    );
  const rows = [
    ...Object.entries(kit.abilities).filter(
      ([slot, spec]) => slot === "ultimate" || spec !== kit.abilities.ultimate,
    ),
    ...activeItems,
  ].map(([slot, [name, type]]) => ({
    key: keyName(
      settings.prefs.binds[slot === "ultimate" && modeUlt(local) ? "mode" : slot],
    ),
    name: slot === "ultimate" ? "Ult: " + name : name,
    wait: wait(type),
    locked: slot === "ultimate" && ultWait,
    text: DuelKit.describe[type],
  }));
  if (local.classId === "artillery")
    rows.unshift({
      key: keyName(settings.prefs.binds.fire),
      name: "Rocket",
      wait: 0,
      text: DuelKit.describe.rocket,
    });
  rows.push({
    key: keyName(settings.prefs.binds.dash),
    name:
      DuelKit.dashStore(local) > 1
        ? "Dash ×" + DuelKit.dashesReady(local, scene.serverTime)
        : "Dash",
    wait: wait("dash"),
    text: "Quick burst of speed",
  });
  const foes = enemiesIn(latest.players);
  if(local.mule||riding()){
    const h=seatRig(latest.control.rig)
    updateControls("MULE   /   "+["DRIVER","GUNNER","SYSTEMS"][h.seat],[
     {key:"Top",name:["Minigun","Heavy twin","Missile pod"][h.fit[0]]},
     {key:"Bumper",name:["Hull","Front guns","Grappler"][h.fit[1]]||"Empty",wait:Math.ceil(h.front/60)},
     {key:"Rear",name:["Boosters","Trap layer","Smoke"][h.fit[2]]||"Empty",wait:Math.ceil(h.rear/60)},
     {key:"Shield",name:["Arc","Dome","Split"][h.fit[3]]||"Empty"},
     {key:"Hull",name:"Immune to displacement and stuns"}])
  }else updateControls(
    [
      ...(latest.control ? [latest.control.ot?"Overtime · Center":latest.control.stage?"Scrapyard":"Control Zones",local.credits+" credits"] : latest.training
        ? ["Training"]
        : [
            ffa()
              ? "First to " + DuelKit.ffaRules(latest).kills
              : "Round " + latest.round,
            ffa()
              ? local.kills + (local.kills === 1 ? " kill" : " kills")
              : local.wins + "–" + (foes[0]?.wins || 0),
            latest.mode === "random" ? local.items.map(id => DuelKit.store[id][0]).join(" · ") : local.credits + " credits",
          ]),
      ...(local.hammerReadied
        ? [local.hammerEmpowered ? "Hammer empowered" : "Hammer readied"]
        : []),
      ...(local.stunnedUntil > scene.serverTime ? ["Stunned"] : []),
      ...(local.snaredUntil > scene.serverTime ? ["Snared"] : []),
      ...(local.tripUntil > scene.serverTime ? ["Tripped"] : []),
      ...(local.classId === "lancer" && local.lanceOffUntil > scene.serverTime ? ["Beam overheated"] : []),
      ...(local.fadeUntil > scene.serverTime || local.ambushUntil > scene.serverTime
        ? [local.ambushUntil > scene.serverTime ? "Ambush" : local.pace > DuelKit.classes.mirage.speed * demo.fade.shimmer ? "Shimmering" : "Faded"]
        : []),
      ...(local.ambushShots > 0 && local.ambushShotsUntil > scene.serverTime ? ["Shots +60% ×" + local.ambushShots] : []),
      ...(local.railUntil > scene.serverTime
        ? [local.railReadyAt > scene.serverTime ? "Railgun swapping in…" : "Railgun ready · " + (touch.on ? "tap and release" : "click") + " to fire " + Math.ceil((local.railUntil - scene.serverTime) / 1000) + "s"]
        : []),
      ...(local.classId === "juggernaut"
        ? [
            "Speed " + Math.round(local.stampeding ? demo.momentum.max : DuelKit.drive(local)),
            ...(DuelKit.tooFast(local, scene.serverTime) ? ["Too fast to fire"] : []),
            ...(local.plowReady > scene.serverTime ? ["Plow ready"] : []),
          ]
        : []),
      ...(local.pol && local.polUntil > scene.serverTime ? [local.pol === "red" ? "Marked red" : "Marked blue"] : []),
      ...(DuelKit.inArena(local, scene.serverTime) ? ["In your arena"] : []),
      ...(local.supplyUntil > scene.serverTime
        ? ["Supplied " + Math.ceil((local.supplyUntil - scene.serverTime) / 1000) + "s"]
        : []),
      ...(local.ampUntil > scene.serverTime
        ? ["Shots +" + Math.round(local.capacitorAmp * 100) + "%"]
        : []),
      ...(local.cloakUntil > scene.serverTime
        ? [
            "Saboflage " +
              Math.ceil((local.cloakUntil - scene.serverTime) / 1000) +
              "s",
          ]
        : []),
      ...(DuelKit.hermesBonus(local, scene.serverTime)
        ? [
            "Hermes +" +
              (100 * DuelKit.hermesBonus(local, scene.serverTime)).toFixed(1) +
              "% speed",
          ]
        : []),
      ...(foes.length &&
      local.alive &&
      foes.every(
        (p) =>
          !p.alive ||
          !Number.isFinite(p.x) ||
          unseen(local, p, end.fields, scene.serverTime),
      )
        ? ["Hidden"]
        : []),
    ].join(" · "),
    rows,
  );
  updateCountdown(serverNow(now));
  showFeed(now);
  updateClock(local, scene.serverTime, storm);
  if(local.mule||riding())muleControls(seatRig(latest.control.rig),scene.serverTime);else updateAbilities(local, kit, activeItems, scene.serverTime);
  updateLifeCard(local, watched, now);
  updateStrike(local, scene.serverTime);
  if (deployed())
    drawStrikeMarks(
      ctx,
      camera,
      zoom,
      local,
      end.fields,
      strikeCursor && worldPoint(strikeCursor),
      scene.serverTime,
    );
  // Relay drones: a gold quad-rotor with a health bar and a "+1" coin, so it
  // reads as a prize and not as an enemy pet.
  for (const d of latest.drones || []) {
    ctx.save();
    ctx.translate(d.x - camera.x, d.y - camera.y);
    ctx.save();
    ctx.scale(1, 0.4);
    ctx.beginPath();
    ctx.arc(0, 70, 26, 0, Math.PI * 2);
    ctx.fillStyle = "#0b162055";
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#0e1a23";
    for (const a of [0.785, 2.356, 3.927, 5.498]) {
      const x = Math.cos(a) * 20, y = Math.sin(a) * 20;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(now * 0.03);
      ctx.fillStyle = "#ffe3a3aa";
      ctx.fillRect(-11, -1.5, 22, 3);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#ffbf45";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "#0e1a23";
    ctx.font = "700 12px 'Barlow Condensed', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("+1", 0, 1);
    const full = d.maxHp || 110;
    ctx.fillStyle = "#0e1a23";
    ctx.fillRect(-20, -34, 40, 6);
    ctx.fillStyle = "#ffbf45";
    ctx.fillRect(-19, -33, 38 * Math.max(0, Math.min(1, d.hp / full)), 4);
    ctx.restore();
  }
  // The minimap keeps its size when the arena is zoomed out. The overview
  // already shows everything it would.
  if (deployed()) return;
  ctx.save();
  ctx.scale(1 / zoom, 1 / zoom);
  drawRadar(
    ctx,
    watched,
    players,
    latest.drones || [],
    latest.ping,
    scene.serverTime,
    touch.on,
    storm,
    (ffa() ? $("board").offsetHeight : barsHeight) + 36,
    wings.find(w => w.owner === watched.id),
    latest.control,
  );
  ctx.restore();
}
let sizedFor = "";
function resize() {
  sizedFor = innerWidth + "x" + innerHeight;
  const scale = Math.min(devicePixelRatio || 1, 2);
  field.width = innerWidth * scale;
  field.height = innerHeight * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  baseZoom = combatZoom(innerWidth, innerHeight, touch.on);
}
resize();
addEventListener("resize", resize);
function probePing() {
  send({ type: "ping", sent: performance.now() });
}
setInterval(probePing, 1500);
function frame(now) {
  const elapsed = Math.min(100, now - previous);
  previous = now;
  if (started && predicted && latest) {
    debt += elapsed;
    while (debt >= 1000 / 60) {
      // Interpolate rendered movement, leaving prediction and collision
      // on the same fixed steps as the host.
      const { x, y } = predicted;
      inputStep(now);
      motionFrame = x !== predicted.x || y !== predicted.y
        ? { dx: predicted.x - x, dy: predicted.y - y }
        : null;
      debt -= 1000 / 60;
    }
    // Flush once per frame, even when the pending limit stopped a catch-up
    // batch early. The host still processes at most one sample per tick.
    flushInputs();
    // iPhones can report the old size while the phone is still turning.
    if (sizedFor !== innerWidth + "x" + innerHeight) resize();
    render(now, elapsed);
    networkMeter(now);
  }
  requestAnimationFrame(frame);
}
connect();
requestAnimationFrame(frame);
// The 16-character cap counts code units, so it can cut an emoji in half.
// Drop a broken last piece: a lone surrogate or a trailing joiner.
for (const id of ["playerName", "joinName", "profileName"]) {
  const box = document.getElementById(id);
  box?.addEventListener("input", () => {
    const fixed = box.value.replace(/(?:[\ud800-\udbff]|\u200d|\ufe0f\u200d)+$/u, "").replace(/\u200d+$/, "");
    if (fixed !== box.value) box.value = fixed;
  });
}
