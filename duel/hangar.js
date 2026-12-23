import { paintShield, progress } from "./mastery.js";
import { paintVista } from "./vista.js";
import { setupSelection } from "./selection.js";
import { size, survey, line, dot, ring, halo, drawTile, renderModel, TAU } from "./tank-art.js";
import { keyName } from "./settings.js";
import { palettes, previewTheme, themeNames } from "./renderers/themes.js";

const { sin, cos, PI, min, max } = Math;
const $ = (id) => document.getElementById(id),
  kit = DuelKit,
  tanks = kit.classes;
const icons = {
  moon: "M21 13A9 9 0 1111 3a7 7 0 0010 10Z",
  sun: "M16 12a4 4 0 11-8 0 4 4 0 018 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  settings:
    "M10 2h4l.7 2.4 2 .9L19 4l2 3.5-1.7 2v4.8l1.7 2-2 3.5-2.4-1.1-2 .9L14 22h-4l-.7-2.4-2-.9-2.3 1.1-2-3.5 1.7-2V9.5L3 7.5 5 4l2.3 1.3 2-.9ZM15.5 12a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0Z",
  replay: "M4 10a8 8 0 11.5 6M4 4v6h6",
  heart: "M12 21 3.4 12A5.4 5.4 0 0112 5.5a5.4 5.4 0 018.6 6.5Z",
  shield: "M12 2 3.8 5v6q0 7 8.2 11 8.2-4 8.2-11V5Z",
  speed: "M3.5 18a10 10 0 1117 0ZM12 14l4-5M6 11l1 .5M11 7v1",
  forward: "M4 12h16m-6-6 6 6-6 6",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z",
  pilot: "M16 7a4 4 0 11-8 0 4 4 0 018 0ZM4 21v-2a8 5 0 0116 0v2Z",
  battle: "M4 3l4 1 11 13-2 2L4 7ZM15 20l5-5M18 18l3 3M3 21l7-7M4 15l5 5M15 8l3-4 3-1-1 4-3 3",
  down: "M5 9l7 7 7-7",
  double: "M4 5l7 7-7 7M13 5l7 7-7 7",
  join: "M13 3h7v18h-7M2 12h13m-5-5 5 5-5 5",
  keyboard: "M2 5h20v14H2ZM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8",
  save: "M12 2v13m-5-5 5 5 5-5M3 16v5h18v-5",
  close: "M5 5l14 14M19 5 5 19",
};
const svg = (n) =>
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[n] +
  '"/></svg>';
document
  .querySelectorAll("#nightOps [data-icon]")
  .forEach((e) => e.insertAdjacentHTML("afterbegin", svg(e.dataset.icon)));
const modes = ["1v1 Duel", "2v2 Team Duel", "3v3 Team Duel", "Free-for-all", "Relay Hunt", "Training", "Control Zones", "Scrapyard", "4v4 Team Duel", "5v5 Team Duel", "6v6 Team Duel", "FFA 16", "Random Item Duel"];
function modeBadge(n) {
  const wrap = (art) =>
    '<svg viewBox="0 0 64 52" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">' +
    art +
    "</svg>";
  if (n === 12)
    return wrap('<rect x="13" y="7" width="38" height="38" rx="6"/>' +
      '<path stroke-width="5" d="M22 16h.1M42 16h.1M32 26h.1M22 36h.1M42 36h.1"/>');
  // 0: 1v1 Duel — Crossed tactical sabers inside a diamond reticle
  if (n === 0)
    return wrap(
      '<polygon points="32,4 56,26 32,48 8,26" opacity="0.32"/>' +
        '<path d="M18 38L44 12M44 12h-8m8 0v8M46 38L20 12M20 12h8m-8 0v8"/>' +
        '<circle cx="32" cy="26" r="3" fill="currentColor" stroke="none"/>',
    );
  // 1, 2, 8, 9, 10: Team Duels (2v2, 3v3, 4v4, 5v5, 6v6) — Symmetric squad pips & tactical divider
  if (n === 1 || n === 2 || (n >= 8 && n <= 10)) {
    const count = n === 1 ? 2 : n === 2 ? 3 : n - 4;
    const pip = (cx, cy, fill = true) =>
      `<polygon points="${cx},${cy - 4.4} ${cx + 4.4},${cy} ${cx},${cy + 4.4} ${cx - 4.4},${cy}" ${fill ? 'fill="currentColor" stroke="none"' : 'stroke-width="2"'}/>`;
    let left = "",
      right = "";
    for (let i = 0; i < count; i++) {
      const col = count > 3 ? i % 2 : 0;
      const rows = count > 3 ? Math.ceil(count / 2) : count;
      const row = count > 3 ? Math.floor(i / 2) : i;
      const cy = 26 + (row - (rows - 1) / 2) * (rows >= 3 ? 13 : 16);
      const lx = count > 3 ? (col === 0 ? 11 : 22) : 16;
      const rx = 64 - lx;
      left += pip(lx, cy, true);
      right += pip(rx, cy, false);
    }
    return wrap(
      '<path d="M32 6v40" stroke-dasharray="3 4" opacity="0.55"/>' +
        '<polygon points="32,20 37,26 32,32 27,26" fill="currentColor" stroke="none" opacity="0.85"/>' +
        left +
        right,
    );
  }
  // 3 & 11: Free-for-all & FFA 16 — Corner lock brackets + converging crosshair
  if (n === 3 || n === 11) {
    const ringExtra =
      n === 11
        ? '<circle cx="32" cy="26" r="15" stroke-dasharray="4 3" opacity="0.65"/><circle cx="32" cy="26" r="5" fill="currentColor" stroke="none"/>'
        : '<circle cx="32" cy="26" r="9"/><circle cx="32" cy="26" r="3" fill="currentColor" stroke="none"/>';
    return wrap(
      '<path d="M8 16V8h8M48 8h8v8M56 36v8h-8M16 44H8v-8"/>' +
        '<path d="M32 5v9M32 38v9M11 26h9M44 26h9" opacity="0.85"/>' +
        ringExtra,
    );
  }
  // 4: Relay Hunt — Signal tower + concentric pulse arcs
  if (n === 4)
    return wrap(
      '<path d="M23 45L32 22l9 23M26 37h12"/>' +
        '<circle cx="32" cy="18" r="3.5" fill="currentColor" stroke="none"/>' +
        '<path d="M22 10a13 13 0 000 16M42 10a13 13 0 010 16M15 5a21 21 0 000 26M49 5a21 21 0 010 26" opacity="0.8"/>',
    );
  // 5: Training — Precision calibration bullseye + range ticks
  if (n === 5)
    return wrap(
      '<circle cx="32" cy="26" r="17" opacity="0.45"/>' +
        '<circle cx="32" cy="26" r="10"/>' +
        '<circle cx="32" cy="26" r="3" fill="currentColor" stroke="none"/>' +
        '<path d="M32 4v6M32 42v6M10 26h6M48 26h6"/>' +
        '<path d="M47 11l5-5M12 41l-5 5" opacity="0.7"/>',
    );
  // 6: Control Zones — Hexagonal capture sector + central beacon
  if (n === 6)
    return wrap(
      '<polygon points="32,5 51,15.5 51,36.5 32,47 13,36.5 13,15.5"/>' +
        '<polygon points="32,14 43,20 43,32 32,38 21,32 21,20" opacity="0.45"/>' +
        '<circle cx="32" cy="26" r="4.2" fill="currentColor" stroke="none"/>',
    );
  // 7: Scrapyard — Heavy gear cog + hex armor core
  return wrap(
    '<path d="M32 6v5M32 41v5M12 26h5M47 26h5M18 12l3.5 3.5M42.5 36.5L46 40M46 12l-3.5 3.5M21.5 36.5L18 40" stroke-width="3.2"/>' +
      '<circle cx="32" cy="26" r="13"/>' +
      '<polygon points="32,19 38,22.5 38,29.5 32,33 26,29.5 26,22.5" fill="currentColor" stroke="none"/>',
  );
}

const rules = ["duel", "2v2", "3v3", "ffa", "relay", "training", "zones", "scrapyard", "4v4", "5v5", "6v6", "ffa16", "random"];
const roles = {
  soldier: "Frontline",
  tesla: "Area control",
  enforcer: "Heavy assault",
  gunner: "Heavy support",
  flamer: "Close assault",
  scout: "Recon",
  artillery: "Siege",
  hive: "Drone carrier",
  flanker: "Skirmisher",
  tracker: "Marksman",
  mountaineer: "Terrain control",
  warden: "Field medic",
  sapper: "Combat engineer",
  lodestone: "Displacement",
  lancer: "Beam specialist",
  mirage: "Infiltrator",
  juggernaut: "Shock assault",
};
const ids = Object.keys(roles).filter((id) => DuelKit.pickable(id)),
  title = (id) => id[0].toUpperCase() + id.slice(1);
const panel = $("panel"),
  track = $("track"),
  cards = new Map();
export function setupHangar({ settings, enter, send, leave, modeUlt, resuming }) {
  let selected = "soldier",
    active = selected,
    activePaint = "factory",
    roleFilter = "all",
    hoverTimer,
    hovered = null;
  if (!kit.paints[activePaint]) activePaint = "factory";
  let mastery = {};
  function shield(node, id) {
    const {rank, hint} = progress(mastery[id]);
    paintShield(node, rank, hint);
  }
  function updateMastery(records) {
    mastery = records || {};
    shield($("hangarShield"), selected);
    shield($("infoShield"), active);
    fitTitle();
  }
  const roleGroups = {
    soldier: "assault",
    enforcer: "assault",
    flamer: "assault",
    juggernaut: "assault",
    gunner: "assault",
    tesla: "control",
    artillery: "control",
    mountaineer: "control",
    sapper: "control",
    lodestone: "control",
    warden: "support",
    hive: "support",
    lancer: "support",
    scout: "recon",
    flanker: "recon",
    tracker: "recon",
    mirage: "recon",
  };
  const reduced = () => $("motion").checked;
  $("motion").checked = localStorage.menuMotion
    ? localStorage.menuMotion === "reduced"
    : matchMedia("(prefers-reduced-motion:reduce)").matches;
  $("hover").checked = localStorage.menuHover !== "off";
  function syncMotion() {
    $("nightOps").classList.toggle("calm", reduced());
    document.body.classList.toggle("calm", reduced());
  }
  syncMotion();
  $("motion").onchange = () => {
    syncMotion();
    localStorage.menuMotion = reduced() ? "reduced" : "full";
    if (!$("library").hidden) intro(selected);
    else { paintVista(); hangarIntro(false); }
  };
  $("hover").onchange = () => {
    localStorage.menuHover = $("hover").checked ? "on" : "off";
  };
  function abilityList(id) {
    const seen = new Set(),
      result = [];
    for (const [slot, [name, type, ms]] of Object.entries(tanks[id].abilities)) {
      if (seen.has(type)) continue;
      seen.add(type);
      const binding =
        type === "icicle" ? "mode" : type === kit.ultimates[id][1] ? (modeUlt({ classId: id }) ? "mode" : "ultimate") : slot;
      const label = document.createElement("span");
      label.textContent = keyName(settings.prefs.binds[binding]);
      result.push({ name, type, ms, key: label.innerHTML });
    }
    return result;
  }
  let ctx, W, H, R, cx, cy;
  function resizeStage() {
    survey($("map"));
    let [c, w, h] = size($("dial"));
    [ctx, W, H] = size($("model"));
    cx = w / 2;
    cy = h / 2;
    R = min(w * 0.325, h * 0.426);
    const ink = "#b9d8ed",
      accent = "#ff914b";
    c.translate(cx, cy);
    halo(c, 0, 0, R * 1.52, "#07131d9a");
    dot(c, 0, 0, R * 0.94, "#172733db");
    ring(c, 0, 0, R, ink + "52");
    ring(c, 0, 0, R * 0.935, ink + "38");
    c.setLineDash([2, 6]);
    ring(c, 0, 0, R * 0.8, ink + "44");
    c.setLineDash([]);
    for (let i = 0; i < 120; i++) {
      let a = (i * TAU) / 120,
        tick = i % 10 === 0 ? 11 : i % 5 === 0 ? 6 : 3;
      let col = i % 30 === 0 ? accent : ink + (i % 5 ? "63" : "a0");
      line(c, R * cos(a), R * sin(a), (R + tick) * cos(a), (R + tick) * sin(a), col, i % 10 ? 1 : 1.8);
    }
    for (let i = 0; i < 4; i++) {
      c.rotate(PI / 2);
      ring(c, 0, 0, R * 0.94, accent, 2, -0.117, 0.117);
      line(c, R * 1.02, 0, R * 1.105, 0, accent, 1.6);
      c.fillStyle = accent;
      c.beginPath();
      c.moveTo(R * 0.86, 0);
      c.lineTo(R * 0.9, -3.6);
      c.lineTo(R * 0.9, 3.6);
      c.fill();
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = '700 10px "Barlow Condensed", sans-serif';
    c.fillStyle = ink + "a5";
    if (R > 115)
      for (let i = 1; i < 8; i += 2)
        c.fillText(
          String(i * 45).padStart(3, "0"),
          R * 1.12 * sin((i * PI) / 4),
          -R * 1.12 * cos((i * PI) / 4),
        );
    if (w > R * 2.8) {
      for (let j of [-1, 1]) {
        const xx = j * (R + 22);
        line(c, xx, 0, j * w * 0.405, 0, ink + "54");
        for (let i = 0; i < 5; i++) line(c, xx + j * i * 4, -3, xx + j * i * 4, 3, ink + "85");
      }
    }
    drawFrame(performance.now());
  }
  let start = 0,
    frame = 0,
    force = false;
  function intro(id, replay = false) {
    start = performance.now();
    force = replay;
    cancelAnimationFrame(frame);
    if (ctx) loop(start);
  }
  function loop(now) {
    drawFrame(now);
    if ((!reduced() || force) && now - start < 2200)
      frame = requestAnimationFrame(loop);
  }

  let hCtx, hW, hH, hR, hCx, hCy;
  function drawDialCanvas(canvas, accent = "#ff9447") {
    const [c, w, h] = size(canvas);
    const cx0 = w / 2, cy0 = h / 2, r0 = min(w * 0.34, h * 0.43);
    if (r0 <= 0) return [cx0, cy0, r0];
    const ink = "#b9d8ed";
    c.translate(cx0, cy0);
    halo(c, 0, 0, r0 * 1.48, "#07131d9a");
    dot(c, 0, 0, r0 * 0.94, "#111e29d4");
    ring(c, 0, 0, r0, ink + "48");
    ring(c, 0, 0, r0 * 0.93, ink + "30");
    c.setLineDash([2, 6]);
    ring(c, 0, 0, r0 * 0.78, ink + "3a");
    c.setLineDash([]);
    for (let i = 0; i < 96; i++) {
      const a = (i * TAU) / 96,
        tick = i % 8 === 0 ? 10 : i % 4 === 0 ? 5 : 2.5,
        col = i % 24 === 0 ? accent : ink + (i % 4 ? "50" : "90");
      line(c, r0 * cos(a), r0 * sin(a), (r0 + tick) * cos(a), (r0 + tick) * sin(a), col, i % 8 ? 1 : 1.6);
    }
    for (let i = 0; i < 4; i++) {
      c.rotate(PI / 2);
      ring(c, 0, 0, r0 * 0.93, accent, 2, -0.11, 0.11);
      line(c, r0 * 1.02, 0, r0 * 1.09, 0, accent, 1.5);
    }
    if (canvas.id === "hangarDial") {
      for (let i = 0; i < 100; i++) {
        const a = i * TAU / 100;
        ring(c, 0, 0, r0 * 1.09, i % 5 ? accent + "88" : accent, i % 5 ? 3 : 6, a, a + 0.036);
      }
    }
    return [cx0, cy0, r0];
  }
  let hStart = 0, hFrame = 0, hForce = false, hHoverAim = null, hHoverUntil = 0;
  function resizeHangarStage() {
    const dial = $("hangarDial"), model = $("hangarModel");
    if (!dial || !model || $("scenery").hidden) return;
    [hCx, hCy, hR] = drawDialCanvas(dial);
    [hCtx, hW, hH] = size(model);
    hangarIntro(false);
  }
  function drawHangarModel(u = 2.2, aimAngle) {
    if (!hCtx || !hR || $("scenery").hidden) return;
    renderModel({ id: selected, c: hCtx, W: hW, H: hH, R: hR, cx: hCx, cy: hCy, u, aim: aimAngle, paint: activePaint });
    const phase = reduced() ? 0 : performance.now() * 0.00012;
    for (let i = 0; i < 4; i++) {
      const a = phase + i * PI / 2;
      ring(hCtx, hCx, hCy, hR * 1.14, "#ff9447", 2, a, a + 0.57);
    }
    const name = $("hangarTankName"), role = $("hangarTankRole");
    if (name && name.textContent !== title(selected)) name.textContent = title(selected);
    if (role && role.textContent !== (roles[selected] || "")) role.textContent = roles[selected] || "";
  }
  function hangarIntro(replay = false) {
    hStart = performance.now();
    hForce = replay;
    cancelAnimationFrame(hFrame);
    if (hCtx && !$("scenery").hidden) hangarLoop(hStart);
  }
  function hangarLoop(now) {
    if ($("scenery").hidden || $("menuScreens").hidden) {
      hFrame = 0;
      return;
    }
    const calm = reduced() && !hForce;
    const elapsed = (now - hStart) / 1000;
    const u = calm ? 2.2 : Math.min(elapsed, 2.2);
    let aimAngle;
    if (u >= 2.2 && !calm) {
      aimAngle = now < hHoverUntil && Number.isFinite(hHoverAim)
        ? hHoverAim
        : -0.58 + 0.28 * Math.sin((elapsed - 2.2) * 0.85);
    }
    drawHangarModel(u, aimAngle);
    if (!calm) hFrame = requestAnimationFrame(hangarLoop);
  }
  function drawPilotBanner() {
    const cv = $("pilotBannerModel");
    if (!cv) return;
    drawTile(cv, selected, 2.2, activePaint);
  }
  function refreshPaintViews() {
    for (const [id, b] of cards) drawTile(b.querySelector("canvas"), id, 2.2, activePaint);
    if (!$("scenery").hidden) hangarIntro(false);
    drawPilotBanner();
    if (!$("library").hidden) drawFrame(performance.now());
    if ($("infoPaintStrip")) {
      for (const btn of $("infoPaintStrip").children)
        btn.setAttribute("aria-pressed", String(btn.dataset.paint === activePaint));
    }
  }
  function buildPaintStrip() {
    const strip = $("infoPaintStrip");
    if (!strip) return;
    strip.replaceChildren();
    for (const [key, finish] of Object.entries(kit.paints)) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.paint = key;
      b.title = finish.name;
      b.setAttribute("aria-label", finish.name + " paint");
      b.setAttribute("aria-pressed", String(key === activePaint));
      b.style.setProperty("--band", finish.band);
      b.style.setProperty("--shine", finish.shine);
      b.onclick = () => {
        activePaint = key;
        try { localStorage.treadlinePreviewPaint = key; } catch {}
        refreshPaintViews();

      };
      strip.append(b);
    }
  }
  buildPaintStrip();
  window.addEventListener("treadline:paint", (e) => {
    if (e.detail && kit.paints[e.detail]) {
      activePaint = e.detail;
      try { localStorage.treadlinePreviewPaint = activePaint; } catch {}
      refreshPaintViews();
    }
  });
  function drawFrame(now) {
    if (!ctx || !R) return;
    const u = reduced() && !force ? 2.2 : Math.max(0, Math.min((now - start) / 1000, 2.2));
    drawTile(cards.get(active).querySelector("canvas"), active, u, activePaint);
    renderModel({ id: active, c: ctx, W, H, R, cx, cy, u, paint: activePaint });
  }
  for (const n of DuelKit.winTargets) $("winTarget").add(new Option(n, n));
  let aiming = 0;
  document.addEventListener("pointermove", e => {
    if (reduced() || e.pointerType === "touch" || aiming) return;
    if (!$("library").hidden && performance.now() - start >= 2200 && ctx) {
      aiming = requestAnimationFrame(() => {
        aiming = 0;
        const box = $("model").getBoundingClientRect();
        if (!box.width || $("library").hidden) return;
        const aim = Math.atan2(e.clientY - box.top - cy, e.clientX - box.left - cx);
        renderModel({ id: active, c: ctx, W, H, R, cx, cy, u: 2.2, aim, paint: activePaint });
      });
    } else if (!$("scenery").hidden && hCtx && hR) {
      aiming = requestAnimationFrame(() => {
        aiming = 0;
        const box = $("hangarModel").getBoundingClientRect();
        if (!box.width || $("scenery").hidden) return;
        hHoverAim = Math.atan2(e.clientY - box.top - hCy, e.clientX - box.left - hCx);
        hHoverUntil = performance.now() + 2600;
        if (!hFrame) drawHangarModel(2.2, hHoverAim);
      });
    }
  });
  const modeUsesWins = (n) => !(n === 3 || (n >= 5 && n <= 7) || n === 11 || n === 12);
  let activeModeIndex = 0;
  function renderModeButton() {
    const n = activeModeIndex;
    const b = $("mode");
    b.value = rules[n];
    const sub = n === 12 ? " · Best of 5" : modeUsesWins(n) ? ` · First to ${$("winTarget").value || 5}` : "";
    b.innerHTML = modeBadge(n) + "<span><b></b></span>" + svg("down");
    const title = b.querySelector("b");
    title.textContent = modes[n];
    if (sub) {
      const target = document.createElement("small");
      target.className = "modeSub";
      target.textContent = sub;
      title.after(target);
    }
    b.setAttribute("aria-label", "Game mode, " + modes[n] + sub);
    $("action").textContent = n === 7 ? "Play Tier 1" : n === 6 ? "Choose team size" : n === 5 ? "Start training" : n < 2 || n === 12 ? "Choose arena" : "Create room";
  }
  function selectMode(n) {
    activeModeIndex = n;
    renderModeButton();
  }
  // Preview the same collision boxes the server uses, without changing the
  // active map. The room host chooses once, before sending the create request.
  function arenaPicker() {
    const teams = $("mode").value === "2v2" ? 2 : 1;
    modal(modes[activeModeIndex], "Choose arena",
      '<div class="themeLabel" id="themeLabel">Map theme <span>Your screen only</span></div>' +
      '<div id="themeOptions" role="group" aria-labelledby="themeLabel"></div>' +
      '<div id="arenaCards" role="group" aria-label="Arena"></div>' +
      '<button class="major" id="hostArena">Create room</button>');
    const cards = $("arenaCards");
    let choice = $("mode").dataset.arena || "yard";
    function select(id) {
      choice = id;
      for (const card of cards.children) card.setAttribute("aria-pressed", card.value === id);
      $("hostArena").textContent = "Create room · " + (DuelMap.arenas[id]?.title || "Shuffle");
    }
    for (const [id, layout] of [...Object.entries(DuelMap.arenas), ["random", null]]) {
      const card = document.createElement("button");
      card.value = id;
      card.onclick = () => {
        card.focus({ preventScroll: true });
        select(id);
      };
      if (layout) {
        const { x, y, w, h } = layout.bounds;
        const boxes = (list, color) => list.map(([a, b, width, height]) =>
          `<rect x="${a}" y="${b}" width="${width}" height="${height}" rx="9" fill="${color}"/>`).join("");
        const dots = (points, color, radius) => points.map((p) =>
          `<circle cx="${p.x}" cy="${p.y}" r="${radius}" fill="${color}" stroke="#102434" stroke-width="12"/>`).join("");
        const spawns = (side) => Array.from({ length: teams }, (_, i) => DuelMap.spawnPoint(id, side, teams, i));
        card.innerHTML = `<div class="arenaPreview"><canvas hidden aria-hidden="true"></canvas>
          <svg aria-hidden="true" viewBox="${x} ${y} ${w} ${h}">
          <g>${boxes(layout.grass, "#508269")}${boxes(layout.walls.slice(4), "#b8c7cf")}</g>
          ${dots(layout.pads, "#eab158", 34)}${dots(spawns(0), "#5ecfff", 55)}${dots(spawns(1), "#ff796e", 55)}
          </svg></div><b>${layout.title}</b><small>${layout.hint}</small>`;
      } else {
        card.innerHTML = "<b>Shuffle</b><small>New arena each rematch · all four before repeats</small>";
      }
      cards.append(card);
    }
    const themes = $("themeOptions");
    function showTheme(key) {
      const palette = palettes[key];
      for (const button of themes.children)
        button.setAttribute("aria-pressed", button.value === key);
      for (const card of cards.children) {
        const canvas = card.querySelector("canvas");
        if (!canvas) continue;
        canvas.hidden = !palette;
        if (palette) previewTheme(canvas, card.value, palette);
      }
    }
    themes.classList.add("themeSwatchGrid");
    buildThemeSwatches(themes, showTheme);
    showTheme(settings.prefs.theme);
    select(choice);
    cards.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    $("hostArena").onclick = () => {
      $("mode").dataset.arena = choice;
      panel.close();
      enter("create", selected);
    };
  }
  function buildThemeSwatches(container, onPick) {
    container.replaceChildren();
    for (const [key, name] of Object.entries(themeNames)) {
      const button = document.createElement("button");
      button.type = "button";
      button.value = key;
      button.setAttribute("aria-pressed", String(key === settings.prefs.theme));
      const p = palettes[key];
      const colors = p ? [p.base, p.grass, p.light] : ["#c8cfd1", "#829979", "#718692"];
      const swatch = document.createElement("span");
      swatch.className = "swatchChip";
      swatch.style.background = `linear-gradient(120deg, ${colors[0]} 0 36%, ${colors[1]} 36% 68%, ${colors[2]} 68% 100%)`;
      const lbl = document.createElement("b");
      lbl.textContent = name;
      button.append(swatch, lbl);
      button.onclick = () => {
        settings.setTheme(key);
        for (const b of container.children)
          b.setAttribute("aria-pressed", String(b.value === key));
        if (onPick) onPick(key);
      };
      container.append(button);
    }
  }
  function modePicker() {
    modal(
      "Hangar",
      "Game mode",
      '<div id="choices" class="modeList"></div>' +
        '<div id="modeWinSection" class="modalSubSection">' +
        '<div class="themeLabel">Match length <span>First to wins</span></div>' +
        '<div id="winTargetPills" class="winPills" role="group" aria-label="First to wins"></div>' +
        "</div>" +
        '<div class="modalSubSection">' +
        '<div class="themeLabel">Map theme <span>Your screen only</span></div>' +
        '<div id="modeThemeOptions" class="themeSwatchGrid" role="group" aria-label="Map theme"></div>' +
        "</div>" +
        '<button type="button" class="major" id="confirmMode">Done</button>',
    );
    const rulesNote = document.createElement("p");
    rulesNote.textContent = "1v1 · First to 3 wins. Two fresh items each round. Tier I in rounds 1–2, Tier II in 3–4, Tier III in 5. No shop.";
    rulesNote.setAttribute("role", "status");
    $("choices").before(rulesNote);
    const syncWinVisibility = () => {
      rulesNote.hidden = activeModeIndex !== 12;
      const sec = $("modeWinSection");
      if (sec) sec.hidden = !modeUsesWins(activeModeIndex);
    };
    [0, 12, 1, 2, 8, 9, 10, 3, 11, 6, 4, 7, 5].forEach((i) => {
      const name = modes[i];
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", String(rules[i] === $("mode").value));
      b.innerHTML = modeBadge(i) + "<span>" + name + "</span>";
      b.onclick = () => {
        selectMode(i);
        for (const btn of $("choices").children) btn.setAttribute("aria-pressed", String(btn === b));
        syncWinVisibility();
      };
      $("choices").append(b);
    });
    const pills = $("winTargetPills");
    const curTarget = String($("winTarget").value || 5);
    for (const n of DuelKit.winTargets) {
      const p = document.createElement("button");
      p.type = "button";
      p.textContent = String(n);
      p.setAttribute("aria-pressed", String(String(n) === curTarget));
      p.onclick = () => {
        $("winTarget").value = String(n);
        for (const x of pills.children) x.setAttribute("aria-pressed", String(x === p));
        renderModeButton();
      };
      pills.append(p);
    }
    syncWinVisibility();
    buildThemeSwatches($("modeThemeOptions"));
    $("confirmMode").onclick = () => panel.close();
    $("choices").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true });
  }
  function card(id, inGrid = false) {
    const b = document.createElement("button"),
      cv = document.createElement("canvas");
    b.className = "tank";
    b.dataset.id = id;
    cv.width = 300;
    cv.height = 182;
    b.append(cv, title(id));
    drawTile(cv, id, 2.2, activePaint);
    b.setAttribute("aria-pressed", id === selected);
    b.onclick = () => {
      if (inGrid) panel.close();
      pick(id);
      if (innerWidth <= 780 && window.scrollY > 32)
        window.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
    };
    if (!inGrid) {
      cards.set(id, b);
      b.onpointerenter = (e) => {
        if (!$("hover").checked || e.pointerType === "touch") return;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
          hovered = id;
          show(id);
        }, 95);
      };
      b.onpointerleave = () => {
        clearTimeout(hoverTimer);
        hovered = null;
        hoverTimer = setTimeout(() => {
          if (!hovered && active !== selected) show(selected);
        }, 130);
      };
      b.onfocus = () => {
        if (b.matches(":focus-visible")) show(id);
      };
      b.onblur = () => {
        if (!hovered && active !== selected) show(selected);
      };
    }
    return b;
  }
  function show(id) {
    if (active !== id && cards.has(active)) drawTile(cards.get(active).querySelector("canvas"), active, 2.2, activePaint);
    active = id;
    shield($("infoShield"), id);
    const p = { classId: id, items: [] };
    $("role").textContent = roles[id];
    $("title").textContent = title(id);
    $("line").innerHTML = tanks[id].traits.map((word) => "<span>" + word + "</span>").join(" <b>·</b> ");
    const hpVal = kit.health(p),
      armorVal = Math.round(100 * kit.armor(p, 0)),
      speedVal = kit.speed(p, 0);
    $("armor").textContent = armorVal + "%";
    $("speed").textContent = speedVal;
    $("health").textContent = hpVal;
    const maxHp = Math.max(...ids.map((k) => kit.health({ classId: k, items: [] })));
    const maxArmor = Math.max(1, ...ids.map((k) => Math.round(100 * kit.armor({ classId: k, items: [] }, 0))));
    const maxSpeed = Math.max(...ids.map((k) => kit.speed({ classId: k, items: [] }, 0)));
    const fillSegs = (el, ratio) => {
      if (!el) return;
      const lit = Math.max(1, Math.round(ratio * 10));
      el.innerHTML = Array.from({ length: 10 }, (_, i) => `<i${i < lit ? ' class="lit"' : ""}></i>`).join("");
    };
    fillSegs($("healthBar"), hpVal / maxHp);
    fillSegs($("armorBar"), armorVal / maxArmor);
    fillSegs($("speedBar"), speedVal / maxSpeed);
    $("simLink").hash = id;
    $("model").setAttribute("aria-label", title(id) + " introduction");
    const inline = $("inlineAbilities");
    if (inline) {
      const k = tanks[id];
      const [pName, ...pRest] = k.passive.split(" · ");
      inline.innerHTML =
        `<div class="abChip passive"><kbd>PASSIVE</kbd><div><b>${pName}</b><span>${pRest.join(" · ")}</span></div></div>` +
        abilityList(id)
          .map(
            ({ name, type, ms, key }) =>
              `<div class="abChip"><kbd>${key}</kbd><div><b>${name}${ms ? ` <em>${ms / 1000}s</em>` : ""}</b><span>${kit.describe[type] || ""}</span></div></div>`,
          )
          .join("");
    }
    for (const [key, b] of cards) b.classList.toggle("peek", key === active && key !== selected);
    fitTitle();
    intro(id);
  }
  function fitTitle() {
    if ($("library").hidden) return;
    const h = $("title");
    h.style.transform = "";
    h.style.width = "max-content";
    h.style.fontSize = "";
    const width =
      Math.max(80, $("infoShield").getBoundingClientRect().left -
        h.getBoundingClientRect().left - 12);
    if (h.offsetWidth > width)
      h.style.fontSize =
        ((parseFloat(getComputedStyle(h).fontSize) * width) / h.offsetWidth) * 0.98 + "px";
  }
  function pick(id) {
    clearTimeout(hoverTimer);
    selected = id;
    shield($("hangarShield"), selected);
    for (let [key, b] of cards) b.setAttribute("aria-pressed", key === id);
    if (!$("library").hidden) show(id);
    if (!$("scenery").hidden) hangarIntro(false);
    drawPilotBanner();
  }
  function page(tab) {
    const mode = tab === true ? "intel" : tab === false ? "home" : tab;
    clearTimeout(hoverTimer);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(hFrame);
    hFrame = 0;
    hovered = null;
    $("library").hidden = mode !== "intel";
    $("scenery").hidden = mode !== "home";
    $("friendsDialog").hidden = mode !== "friends";
    if (mode !== "friends") $("friendsDialog").dispatchEvent(new Event("close"));
    for (const [b, key] of [[$("home"), "home"], [$("intel"), "intel"], [$("friends"), "friends"]]) {
      const isCur = key === mode;
      b.classList.toggle("active", isCur);
      if (isCur) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    const hash = mode === "intel" ? "#tank-info" : mode === "friends" ? "#friends" : location.pathname + location.search;
    history.replaceState(null, "", hash);
    if (mode === "intel") {
      resizeStage();
      pick(selected);
    } else if (mode === "home") {
      paintVista();
      resizeHangarStage();
    } else if (mode === "friends") {
      drawPilotBanner();
    }
    window.scrollTo(0, 0);
  }
  function notes() {
    modal(
      "16 December 2026",
      "Patch notes",
      `
 <div class="row"><b>Scrapyard rebuilt</b><p>Three rounds on a compact yard. Gather a power cell and hardware, build the Mule, then pick a seat: driver, gunner or systems. Friends fill the Mule before escorts.</p></div>
 <div class="row"><b>Cleaner match screen</b><p>The HUD keeps health, timer, minimap and abilities. Everything else lives in the Esc menu under Match, Controls, Video, Audio and Interface.</p></div>
 <div class="row"><b>Mirage and Sapper step out</b><p>Both tanks leave rotation while they get reworked.</p></div>
 <div class="row"><b>Scrapyard · Mule</b><p>Keep driving through pushes, pulls, swaps, stuns and roots. The Mule still takes damage.</p></div>
 <div class="row"><b>Training drills</b><p>Pick a tank in the Training panel and start its drill. Sign in to keep your checkmarks across devices.</p></div>
 <div class="row"><b>Ranked duels</b><p>Open Friends · Account to queue for 1v1 or 2v2. Ratings start at 1000. Matches with bots, matches that end before a round is decided, and a fourth match against the same pilots in a day are unrated. Leaving after a round is decided forfeits it for your team.</p></div>
 <div class="row"><b>Two larger arenas</b><p>Play 4v4, 5v5 or 6v6 on Depot. Race to 25 kills on Freight in FFA 16. Press F3 during a match to see incoming data use.</p></div>
 <div class="row"><b>Artillery · Saturation</b><p>Mines deal 95 damage. Chain blasts within 3s for up to 30% more damage. Watch the four marks under your target.</p></div>
 <div class="row"><b>Defensive gear</b><p>Reactive Armor halves hits of 40 or more every 8s. Sprint Drive and Smash &amp; Dash add 6% movement speed above half health.</p></div>
 <div class="row"><b>Between rounds</b><p>Check enemy gear in the shop. Cancel ready to change your tank or purchases while others are deciding.</p></div>
 <div class="row"><b>Lodestone and Juggernaut</b><p>Both magnetic abilities reach 450. Attract deals 25 damage. Repel slows by 25% for 0.7s. Brace heals 40 and doubles gun damage.</p></div>
 <div class="row"><b>Cooldowns and damage</b><p>Soldier’s Cut reaches 10% less and recharges in 6.5s. Shield takes 11s. Mountaineer’s base gun DPS falls 6%. Tracker’s Mark takes 10s and Bouncing Round lasts 2s at 60% speed. Tesla grenades take 8s and Capacitor caps at +25% damage. Gunner’s station heals 10% less and its minigun lasts 6s. Scorch now fades in stages.</p></div>
 <div class="row"><b>Line of sight</b><p>Enemies behind cover disappear from your screen and minimap until you or a teammate can see them.</p></div>
 <div class="row"><b>Cancel lock-in</b><p>Changed your mind before the match starts? Cancel lock-in in the waiting room and pick again. Your credits now show at the top right of the shop.</p></div>
 <div class="row"><b>New tanks: Mirage and Juggernaut</b><p>Mirage hides with Fade, sends out a Decoy that looks just like it and hits hard out of Ambush. Juggernaut builds speed driving straight, rams for damage, Plows tanks into cover and Stampedes through walls.</p></div>
 <div class="row"><b>Shop refunds</b><p>Switch between Tank and Shop after a round. Choose a card to see what it does. Refund any new purchase before the next round starts.</p></div>
 <div class="row"><b>Balance changes</b><p>Artillery launches its volley sooner. Sapper rivets reach farther, Warden heals more and Juggernaut accelerates faster. Tracker hits less hard, Gunner has less health, and Flanker and Mirage have more. Fade recharges in 9s.</p></div>
 <div class="row"><b>Tank animations</b><p>Tanks have new motion effects. Dashes look smoother, and Flamer, Gunner and Soldier have new animations for their abilities.</p></div>
 <div class="row"><b>Tesla grenades</b><p>Magnetic and electric fields have different effects so you can tell the two modes apart at a glance.</p></div>
 <div class="row"><b>Match honors</b><p>The final scoreboard highlights players for damage, healing, speed and more. Players can earn several honors, and tied players share an award.</p></div>
 <div class="row"><b>Tank Info</b><p>Browse all ${ids.length} tanks, compare their base stats and review each ability before you enter a room.</p></div>
 <button class="secondary" id="seeTanks">Tank Info</button>`,
    );
    $("seeTanks").onclick = () => {
      panel.close();
      page(true);
      $("intel").focus();
    };
  }
  function modal(label, name, body, grid = false) {
    panel.classList.toggle("full", grid);
    $("sheet").innerHTML = '<div class="eyebrow">' + label + "</div><h3>" + name + "</h3>" + body;
    panel.setAttribute("aria-label", name);
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
  }
  function ability(id) {
    const k = tanks[id];
    let html =
      '<div class="row"><b><kbd>Passive</kbd>' +
      k.passive.split(" · ")[0] +
      "</b><p>" +
      k.passive.split(" · ").slice(1).join(" · ") +
      "</p></div>";
    for (const { name, type, ms, key } of abilityList(id)) {
      html +=
        '<div class="row"><b><kbd>' +
        key +
        "</kbd>" +
        name +
        "<span>" +
        (ms ? ms / 1000 + "s" : "") +
        "</span></b><p>" +
        (kit.describe[type] || "") +
        "</p></div>";
    }
    const drill = kit.drillGuide[id];
    // Tank abilities can also be inspected mid-draft. Never create a second room.
    if (drill && !$("setup").hidden && $("flow").hidden) {
      html += '<div class="row"><b>Training · ' + drill.title + '</b><p>' + drill.goal +
        '</p><button class="major" id="practiceTank">Start ' + title(id) + ' drill</button></div>';
    }
    modal(roles[id], title(id), html + '<button id="catalog" class="secondary">All tanks</button>');
    if ($("practiceTank")) $("practiceTank").onclick = () => {
      if (enter("create", id, true)) panel.close();
      else $("practiceTank").textContent = "Connecting… Try again";
    };
    $("catalog").onclick = () => gallery();
  }
  function gallery() {
    modal(ids.length + " chassis", "Tank Info", '<div class="all"></div>', true);
    for (const key of ids) {
      let b = card(key, true);
      b.onclick = () => ability(key);
      panel.querySelector(".all").append(b);
    }
  }
  ids.forEach((id) => track.append(card(id)));
  $("replay").onclick = () => intro(active, true);
  $("heroArt").onpointerenter = (e) => {
    if (
      e.pointerType === "mouse" &&
      $("hover").checked &&
      !reduced()
    )
      intro(active);
  };
  $("home").onclick = () => page(false);
  $("intel").onclick = () => page(true);
  $("notes").onclick = notes;
  $("details").onclick = () => ability(selected);
  for (const control of document.querySelectorAll(".launchRow :is(.entry, .major, .secondary)")) {
    control.addEventListener("pointermove", (event) => {
      if (reduced() || event.pointerType === "touch") return;
      const { left, top } = control.getBoundingClientRect();
      control.style.setProperty("--pointer", (event.clientX - left) + "px " + (event.clientY - top) + "px");
    });
    control.addEventListener("pointerleave", () => control.style.removeProperty("--pointer"));
  }

  $("friends").onclick = () => {
    $("friends").classList.remove("invited");
    page("friends");
  };
  if ($("hangarOpenRanked")) $("hangarOpenRanked").onclick = () => page("friends");
  if ($("hangarInspect")) $("hangarInspect").onclick = () => page("intel");
  const stepChassis = (dir) => {
    const next = ids[(ids.indexOf(selected) + dir + ids.length) % ids.length];
    pick(next);
  };
  if ($("hangarPrev")) $("hangarPrev").onclick = () => stepChassis(-1);
  if ($("hangarNext")) $("hangarNext").onclick = () => stepChassis(1);
  if ($("hangarReplay")) $("hangarReplay").onclick = () => hangarIntro(true);
  if ($("roleFilters")) {
    $("roleFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-filter]");
      if (!btn) return;
      roleFilter = btn.dataset.filter;
      for (const b of $("roleFilters").children)
        b.setAttribute("aria-pressed", String(b === btn));
      let shownCount = 0;
      for (const [id, cBtn] of cards) {
        const vis = roleFilter === "all" || roleGroups[id] === roleFilter;
        cBtn.hidden = !vis;
        if (vis) shownCount++;
      }
      if ($("index")) $("index").textContent = shownCount + " TANKS";
    });
  }
  if ($("index")) $("index").textContent = ids.length + " TANKS";
  window.addEventListener("treadline:closeFriends", () => {
    if (!$("friendsDialog").hidden) page("home");
  });
  $("menuSettings").onclick = settings.open;
  for (const dialog of document.querySelectorAll("#nightOps dialog")) {
    dialog.querySelector(".dismiss").onclick = () => dialog.close();
    dialog.onclick = (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          dialog.close();
      }
    };
  }
  $("openJoin").onclick = () => {
    $("joinName").value = $("playerName").value;
    $("joinDialog").showModal();
    if ($("code").value) $("joinName").select();
    else $("code").select();
  };
  $("joinForm").onsubmit = (e) => {
    e.preventDefault();
    $("joinDialog").close();
    $("playerName").value = $("joinName").value;
    $("playerName").dispatchEvent(new Event("input"));
    enter(e.submitter === $("watch") ? "watch" : "join", selected);
  };
  const selection = setupSelection({
    getPaint: () => activePaint,
    ids,
    card,
    title,
    roles,
    ability,
    abilityList,
    modeBadge,
    modes,
    svg,
    reduced,
    leave,
    lock: (id, training) => {
      selected = id;
      shield($("hangarShield"), selected);
      if (training) return enter("create", id);
      return send({ type: "selectTank", classId: id });
    },
  });
  $("create").onclick = () => {
    if ($("mode").value === "zones") {
      modal("Control Zones","Switchyard",'<p>Earn 50% at each point. Contest to stop the other team. Buy at spawn or in the center.</p><div id="choices"></div>');
      for (const n of [3,4,5]) {
        const b=document.createElement("button");
        b.innerHTML=modeBadge(6)+"<span>"+n+"v"+n+"</span>";
        b.onclick=()=>{ $("mode").dataset.size=n; panel.close();enter("create",selected); };
        $("choices").append(b);
      }
    } else if ($("mode").value === "scrapyard") {
      $("mode").dataset.size = 3;
      enter("create", selected);
    } else if ($("mode").value === "training") selection.train(selected);
    else if (["duel", "2v2", "random"].includes($("mode").value)) arenaPicker();
    else enter("create", selected);
  };
  $("keys").onclick = () =>
    modal(
      "Menu",
      "Controls",
      '<div class="row"><b><kbd>I</kbd> Tank Info</b><p>Browse tanks, compare stats and view abilities. Click or tap a tank to keep it selected.</p></div><div class="row"><b><kbd>←</kbd><kbd>→</kbd> Browse tanks</b><p>In Tank Info, press Space to replay an intro or I to see abilities.</p></div><div class="row"><b><kbd>Enter</kbd> Lock in</b><p>Use the arrow keys in Tank Select, then press Enter to confirm. Press Esc to go back.</p></div>',
    );
  selectMode(0);
  $("mode").onclick = modePicker;
  document.addEventListener("keydown", (e) => {
    if (
      $("menuScreens").hidden ||
      $("setup").hidden ||
      !$("flow").hidden ||
      document.querySelector("dialog[open]") ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target.matches("input,select")
    )
      return;
    if ($("library").hidden) {
      if (e.code === "KeyI") page(true);
      return;
    }
    if (e.key === "Escape") {
      page(false);
      $("home").focus();
      return;
    }
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      const next =
        ids[(ids.indexOf(selected) + (e.key === "ArrowLeft" ? -1 : 1) + ids.length) % ids.length];
      pick(next);
      if (e.target.closest("#track")) cards.get(next).focus({ preventScroll: true });
    } else if (e.code === "KeyI") ability(selected);
    else if (e.code === "Space" && !e.target.matches("button")) {
      e.preventDefault();
      intro(selected, true);
    }
  });

  new ResizeObserver(() => {
    if (!$("library").hidden && !$("menuScreens").hidden) {
      fitTitle();
      resizeStage();
    }
  }).observe($("heroArt"));
  new ResizeObserver(() => {
    if (!$("scenery").hidden && !$("menuScreens").hidden && !$("setup").hidden) {
      paintVista();
      resizeHangarStage();
    }
  }).observe($("scenery"));
  document.fonts.ready.then(fitTitle);
  // Route only roster-owned IDs to the guide, never query text.
  const requested = new URLSearchParams(location.search).get("practice");
  const practice = ids.find(id => id === requested);
  const fromGuide = !resuming && !$("code").value && kit.pickable(practice);
  page(fromGuide || location.hash === "#tank-info" ? "intel" : location.hash === "#friends" ? "friends" : "home");
  if ($("code").value && !resuming) $("openJoin").click();
  else if (fromGuide) {
    pick(practice);
    ability(practice);
  }
  updateMastery({});
  return { ...selection, updateMastery };
}
