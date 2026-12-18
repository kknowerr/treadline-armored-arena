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
const modes = ["1v1 Duel", "2v2 Team Duel", "3v3 Team Duel", "Free-for-all", "Relay Hunt", "Training", "Control Zones", "Scrapyard", "4v4 Team Duel", "5v5 Team Duel", "6v6 Team Duel", "FFA 16"];
function modeBadge(n) {
  const wrap = (art) =>
    '<svg viewBox="0 0 64 52" aria-hidden="true" fill="currentColor" stroke-linejoin="round" stroke-linecap="round">' +
    art +
    "</svg>";
  const mirror = (art) => '<g transform="translate(64 0) scale(-1 1)">' + art + "</g>";
  if (n === 11) return modeBadge(3);
  if (n >= 8) {
    const dots = Array.from({length:n-4},(_,i) =>
      '<circle cx="'+(i%2?18:7)+'" cy="'+(14+Math.floor(i/2)*12)+'" r="4.4"/>').join("");
    return wrap(dots+mirror(dots)+'<path d="M31 6h2v40h-2z"/>');
  }
  // Scrapyard: a gear behind a wrench.
  if (n === 7) return wrap('<g fill="none" stroke="currentColor" stroke-width="4"><circle cx="32" cy="26" r="12"/><path d="M32 6v6M32 40v6M12 26h6M46 26h6M18 12l4 4M42 36l4 4M18 40l4-4M42 16l4-4"/></g><circle cx="32" cy="26" r="5"/>');
  if (n === 6) return wrap('<path d="M32 3v46M11 26h42" stroke="currentColor" stroke-width="3"/><circle cx="32" cy="26" r="16" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="32" cy="26" r="7"/>');
  if (n < 3) {
    const sword =
      '<path d="M2-2.65H24L31 0 24 2.65H2ZM-2-6H1V6H-2ZM-10-1.7H-3V1.7H-10Z"/><circle cx="-10" r="2.45"/>';
    if (n === 0) {
      const single = '<g transform="translate(16 39) rotate(-45) scale(1.54 1.32)">' + sword + "</g>";
      return wrap(
        single +
          '<path d="M20 8 52 40" fill="none" stroke="var(--badgeBg)" stroke-width="11"/>' +
          mirror(single),
      );
    }
    let side = "";
    for (let j = 0; j <= n; j++)
      side +=
        '<g transform="translate(11 ' +
        (30.7 + (j - n / 2) * 14.2) +
        ') rotate(-28) scale(1.11 .82)">' +
        sword +
        "</g>";
    return wrap(
      side +
        mirror(
          side.replaceAll(
            "<path d=",
            '<path stroke="var(--badgeBg)" stroke-width="2.6" paint-order="stroke" d=',
          ),
        ),
    );
  }
  if (n === 3) {
    const tank = (x, y, a) =>
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      a +
      ') scale(.78)"><rect x="-9" y="-10" width="18" height="4" rx="1.5"/><rect x="-9" y="6" width="18" height="4" rx="1.5"/><rect x="-7" y="-5" width="14" height="10" rx="3"/><path d="M6-1.8H16V1.8H6Z"/></g>';
    return wrap(
      '<g stroke="currentColor" stroke-width="2.6" fill="none"><path d="M2 11V2H11M53 2H62V11M2 41V50H11M53 50H62V41"/><path d="M4 32Q13 29 20 40M44 40Q51 29 60 32" stroke-dasharray="2 4" opacity=".7"/></g>' +
        tank(14, 14, 33) +
        tank(32, 43, -90) +
        tank(50, 14, 147),
    );
  }
  if (n === 4)
    return wrap(
      '<g stroke="currentColor" stroke-width="4" fill="none"><path d="M21 8Q9 19 21 30M13 2Q-3 19 13 36M43 8Q55 19 43 30M51 2Q67 19 51 36M22 49 32 19 42 49M26 40H38"/></g><circle cx="32" cy="19" r="6"/>',
    );
  return wrap(
    '<g transform="translate(5 6) rotate(-9 7 20)"><rect width="14" height="42" rx="1.5" stroke="currentColor" stroke-width="3" fill="none"/><path d="M14 7H7M14 14H10M14 21H7M14 28H10M14 35H7" fill="none" stroke="currentColor" stroke-width="2.5"/></g><g transform="translate(30 3)"><path d="M1 0H23L30 7H7V46H1ZM0 24H30L23 31H0Z"/><rect x="-3" y="21" width="15" height="13" rx="2"/><path d="M3 11H5M3 16H5M3 38H5M3 43H5" stroke="var(--badgeBg)" stroke-width="1.5"/><circle cx="4.5" cy="27.5" r="2.5" fill="var(--badgeBg)"/></g>',
  );
}

const rules = ["duel", "2v2", "3v3", "ffa", "relay", "training", "zones", "scrapyard", "4v4", "5v5", "6v6", "ffa16"];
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
    hoverTimer,
    hovered = null;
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
    else paintVista();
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
        type === kit.ultimates[id][1] ? (modeUlt({ classId: id }) ? "mode" : "ultimate") : slot;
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
    c.font = "bold 10px Courier New";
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

  function drawFrame(now) {
    if (!ctx || !R) return;
    const u = reduced() && !force ? 2.2 : Math.max(0, Math.min((now - start) / 1000, 2.2));
    drawTile(cards.get(active).querySelector("canvas"), active, u);
    renderModel({ id: active, c: ctx, W, H, R, cx, cy, u });
  }
  for (const n of DuelKit.winTargets) $("winTarget").add(new Option(n, n));
  let aiming = 0;
  document.addEventListener("pointermove", e => {
    if (reduced() || e.pointerType === "touch" || $("library").hidden ||
        performance.now() - start < 2200 || !ctx || aiming) return;
    aiming = requestAnimationFrame(() => {
      aiming = 0;
      const box = $("model").getBoundingClientRect();
      if (!box.width || $("library").hidden) return;
      const aim = Math.atan2(e.clientY - box.top - cy, e.clientX - box.left - cx);
      renderModel({ id: active, c: ctx, W, H, R, cx, cy, u: 2.2, aim });
    });
  });
  function selectMode(n) {
    $("matchLength").hidden = n === 3 || (n >= 5 && n <= 7) || n === 11;
    const b = $("mode");
    b.value = rules[n];
    b.innerHTML = modeBadge(n) + "<span>" + modes[n] + "</span>" + svg("down");
    b.setAttribute("aria-label", "Game mode, " + modes[n]);
    $("action").textContent = n === 7 ? "Play Tier 1" : n === 6 ? "Choose team size" : n === 5 ? "Start training" : n < 2 ? "Choose arena" : "Create room";
  }
  // Preview the same collision boxes the server uses, without changing the
  // active map. The room host chooses once, before sending the create request.
  function arenaPicker() {
    const teams = $("mode").value === "2v2" ? 2 : 1;
    modal(modes[teams - 1], "Choose arena",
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
    for (const [key, name] of Object.entries(themeNames)) {
      const button = document.createElement("button");
      button.value = key;
      const p = palettes[key];
      const colors = p ? [p.base, p.grass, p.light] : ["#c8cfd1", "#829979", "#718692"];
      const swatch = document.createElement("span");
      swatch.style.background = "linear-gradient(115deg," + colors[0] + " 40%," +
        colors[1] + " 40% 70%," + colors[2] + " 70%)";
      button.append(swatch, name);
      button.onclick = () => {
        settings.setTheme(key);
        showTheme(key);
      };
      themes.append(button);
    }
    showTheme(settings.prefs.theme);
    select(choice);
    cards.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    $("hostArena").onclick = () => {
      $("mode").dataset.arena = choice;
      panel.close();
      enter("create", selected);
    };
  }
  function modePicker() {
    modal("Hangar", "Game mode", '<div id="choices"></div>');
    $("choices").classList.add("modeList");
    // Keep the protocol order stable while grouping related sizes together.
    [0,1,2,8,9,10,3,11,6,4,7,5].forEach(i => {
      const name = modes[i];
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", rules[i] === $("mode").value);
      b.innerHTML = modeBadge(i) + "<span>" + name + "</span>";
      b.onclick = () => {
        selectMode(i);
        panel.close();
      };
      $("choices").append(b);
    });
    $("choices").querySelector("[aria-pressed=true]").focus({ preventScroll: true });
  }
  function card(id, inGrid = false) {
    const b = document.createElement("button"),
      cv = document.createElement("canvas");
    b.className = "tank";
    b.dataset.id = id;
    cv.width = 300;
    cv.height = 182;
    b.append(cv, title(id));
    drawTile(cv, id);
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
    if (active !== id && cards.has(active)) drawTile(cards.get(active).querySelector("canvas"), active);
    active = id;
    const p = { classId: id, items: [] };
    $("role").textContent = roles[id];
    $("title").textContent = title(id);
    $("line").innerHTML = tanks[id].traits.map((word) => "<span>" + word + "</span>").join(" <b>·</b> ");
    $("armor").textContent = Math.round(100 * kit.armor(p, 0)) + "%";
    $("speed").textContent = kit.speed(p, 0);
    $("health").textContent = kit.health(p);
    $("simLink").hash = id;
    $("model").setAttribute("aria-label", title(id) + " introduction");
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
      h.parentNode.clientWidth -
      (innerWidth <= 950 ? 0 : document.querySelector(".stats").offsetWidth + 22);
    if (h.offsetWidth > width)
      h.style.fontSize =
        ((parseFloat(getComputedStyle(h).fontSize) * width) / h.offsetWidth) * 0.98 + "px";
  }
  function pick(id) {
    clearTimeout(hoverTimer);
    selected = id;
    for (let [key, b] of cards) b.setAttribute("aria-pressed", key === id);
    if (!$("library").hidden) show(id);
  }
  function page(info) {
    clearTimeout(hoverTimer);
    cancelAnimationFrame(frame);
    hovered = null;
    $("library").hidden = !info;
    $("scenery").hidden = info;
    for (const b of [$("home"), $("intel")]) {
      const active = (b === $("intel")) === info;
      b.classList.toggle("active", active);
      if (active) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    history.replaceState(null, "", info ? "#tank-info" : location.pathname + location.search);
    if (info) {
      resizeStage();
      pick(selected);
    } else paintVista();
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
    $("friendsDialog").showModal();
  };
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
    else if (["duel", "2v2"].includes($("mode").value)) arenaPicker();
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
    if (!$("scenery").hidden && !$("menuScreens").hidden && !$("setup").hidden) paintVista();
  }).observe($("scenery"));
  document.fonts.ready.then(fitTitle);
  // Route only roster-owned IDs to the guide, never query text.
  const requested = new URLSearchParams(location.search).get("practice");
  const practice = ids.find(id => id === requested);
  const fromGuide = !resuming && !$("code").value && kit.pickable(practice);
  page(fromGuide || location.hash === "#tank-info");
  if ($("code").value && !resuming) $("openJoin").click();
  else if (fromGuide) {
    pick(practice);
    ability(practice);
  }
  return selection;
}
