// On-screen controls, only for phones and tablets: a movement stick, an aim stick
// that fires while held, and a button per ability. Dragging an ability button
// aims it. Letting go casts it, and dragging back to the middle cancels.
const $ = (id) => document.getElementById(id);
// True when touch is the main input. Laptops with touchscreens keep the mouse.
const MOBILE = matchMedia("(pointer: coarse)").matches;
const RADIUS = 52,
  DEAD = 0.22;
// Simple line icons, drawn in a 24-unit box.
const icons = {
  motor:'M6 9l6-6 6 6M6 15l6 6 6-6M12 3v18',
  wheel:'M12 2a10 10 0 1 0 .1 0M3 10h18M12 10v11M9 10a3 3 0 0 0 6 0',
  claws:'M10 21v-8L4 9V3l4 4M14 21v-8l6-4V3l-4 4M9 16h6',
  twins:'M5 20V6l2-3 2 3v14zM15 20V6l2-3 2 3v14zM3 16h18',
  plateHull:'M2 7l10-4 10 4v10l-10 4-10-4zM6 9l6-2 6 2M6 14l6-2 6 2',
  sights:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v7m0 8v7M1 12h7m8 0h7',
  gatling:'M3 20L18 5M8 21L21 8M2 15L15 2M8 10l6 6M13 5l6 6',
  salvo:'M9 15V7l3-5 3 5v8H9l-5 3 5-9M15 9l5 9-5-3M12 18v4',
  cycleFire:'M20 10A8 8 0 0 0 5 7L3 4m2 3h5M4 14a8 8 0 0 0 15 3l2 3m-2-3h-5',
  arcWall:'M2 14Q12 0 22 14M5 17q7-10 14 0M12 19v-3',
  bubble:'M2 18a10 12 0 0 1 20 0zM6 14q1-5 5-6',
  splitWall:'M3 8q9-10 18 0M3 16q9 10 18 0M8 12h8',
  thrusters:'M4 14l8-11 8 11-8-4zM7 16l5-2 5 2M12 18v4',
  snarePad:'M3 18l2-7h14l2 7zM12 11V4M5 8L3 5m16 3 2-3M9 15h6',
  fogBank:'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 0 1 0 8zM9 14h6',

  cut: "M4 20 18 6l2-4-4 2L4 16zM3 15l6 6",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z",
  slam: "M12 3v9M8 8l4 4 4-4M3 20c3-3 15-3 18 0M5 16l-2-2M19 16l2-2",
  grenade: "M12 9a6 6 0 1 0 .1 0zM12 9V5h5M15 3v4",
  capacitor: "M9 4v16M15 4v16M2 12h7M15 12h7",
  breakdown: "M13 2 5 13h6l-1 9 9-12h-6z",
  grenadeMode: "M5 9a8 8 0 0 1 14-2M19 3v4h-4M19 15a8 8 0 0 1-14 2M5 21v-4h4",
  hammer: "M5 4h14v7H5zM12 11v10",
  frenzy: "M12 3c4 5 6 7 6 11a6 6 0 0 1-12 0c0-2 1-4 3-5 0 2 1 3 2 3 1-3 1-6 1-9z",
  blitz: "M3 6l6 6-6 6M10 6l6 6-6 6M17 6l5 6-5 6",
  relay: "M3 7h17l-4-4M21 17H4l4 4",
  pincer: "M3 20V9l5-5M3 4h5v5M21 20V9l-5-5M21 4h-5v5",
  flashover: "M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3",
  mine: "M12 7a5 5 0 1 0 .1 0zM12 2v5M12 17v5M2 12h5M17 12h5",
  volley: "M4 6h9l4 2M4 11h12l4 1M4 16h9l4 2",
  siege: "M12 4a8 8 0 1 0 .1 0zM12 1v7M12 16v7M1 12h7M16 12h7",
  charge: "M5 9h14v11H5zM12 9V5l4-2M9 13v3M15 13v3",
  blink: "M4 12h4M10 12h3M15 5l6 7-6 7",
  railgun: "M2 12h20M5 8v8M10 6v12M15 8v8",
  incendiary: "M3 14h10l5 3-5 3H3zM13 3c3 3 4 5 2 8-3 0-4-3-2-8z",
  firepower: "M3 7h18M3 12h18M3 17h18M7 5v14",
  station: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  seeking: "M3 18c8 0 6-12 14-12M13 2l5 4-5 4",
  gatling: "M4 11h9v8H4zM13 13h8M13 17h8M8 11V6",
  ricochet: "M3 20 9 6l6 10 6-12M16 4h5v5",
  mark: "M12 5a7 7 0 1 0 .1 0zM12 2v6M12 16v6M2 12h6M16 12h6",
  supply: "M4 11h16v10H4zM4 15h16M12 11v10M4 8c2-7 14-7 16 0M4 8l4 3M20 8l-4 3",
  smoke: "M6 18a4 4 0 0 1-1-8 5 5 0 0 1 9-3 4 4 0 0 1 5 5 3 3 0 0 1-1 6z",
  saboflage: "M2 12c5-7 15-7 20 0-5 7-15 7-20 0zM4 20 20 4",
  emp: "M12 9a3 3 0 1 0 .1 0zM6 6a8 8 0 0 0 0 12M18 6a8 8 0 0 1 0 12M3 3a12 12 0 0 0 0 18M21 3a12 12 0 0 1 0 18",
  fixer: "M14 4a5 5 0 0 0-6 6L3 15l3 3 5-5a5 5 0 0 0 6-6l-3 3-3-3z",
  thrusters: "M3 15V7L7 2l4 5v8H3Zm10 0V7l4-5 4 5v8h-8ZM7 18v4m10-4v4",
  dash: "M4 7h9M2 12h9M4 17h9M14 5l7 7-7 7",
  icerang: "M5 19 17 7M13 3l6 2 2 6M17 7l3-5M7 21c-3-2-4-6-2-9",
  rockwall: "M2 20l3-7 4 2 3-8 4 6 3-3 3 10z",
  ice: "M12 2v20M3 7l18 10M3 17 21 7M9 3l3 3 3-3M9 21l3-3 3 3",
  icicle: "M4 4l16 4-12 12zM8 8l6 2",
  launch: "M12 3l7 4v8l-7 4-7-4V7zM12 8v6M9 11h6",
  recall: "M12 4a8 8 0 1 0 8 8M20 4v6h-6M12 9a3 3 0 1 0 .1 0z",
  swarm: "M4 6l3 2-3 2zM11 4l3 2-3 2zM17 8l3 2-3 2zM6 14l3 2-3 2zM13 15l3 2-3 2z",
  heatvent: "M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3",
  thermite: "M3 12h10l4-4v8l-4-4M19 9c2 1 2 5 0 6",
  meltdown: "M12 2c3 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-7z",
  tether: "M6 12a3 3 0 1 0 .1 0zM18 12a3 3 0 1 0 .1 0zM9 12h6",
  bulkhead: "M3 8h5v10H3zM9.5 8h5v10h-5zM16 8h5v10h-5zM3 6h18",
  overhaul: "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z",
  rampart: "M4 9h16v11H4zM4 9l2-4h12l2 4M8 13h8",
  tripwire: "M4 6v14M20 6v14M4 12h16M2 6h4M18 6h4",
  bunker: "M3 18a9 9 0 0 1 18 0zM8 14h8M12 9v5",
  attract: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM12 20v-2",
  repel: "M12 2v6M12 16v6M2 12h6M16 12h6M5 5l3 3M16 16l3 3M5 19l3-3M16 8l3-3",
  flip: "M4 8h13l-3-3M20 16H7l3 3",
  lens: "M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
  pane: "M9 5l6-3v17l-6 3zM2 12h20M16 10l6-3M16 14l6 3",
  prism: "M12 3 4 19h16zM2 12h6M16 9l6-3M16 12h6M16 15l6 3",
  decoy: "M4 9h9v8H4zM11 7h9v8h-9zM13 11h5",
  fade: "M3 12c3-5 15-5 18 0M3 12c3 5 15 5 18 0M4 20 20 4",
  ambush: "M12 3v4M12 17v4M3 12h4M17 12h4M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
  plow: "M3 18h12l6-12M15 18l4-2M6 14h7M9 10h6",
  brace: "M5 4h14v6c0 6-4 9-7 10-3-1-7-4-7-10zM12 8v8",
  stampede: "M2 12h4M2 7h3M2 17h3M8 6h8l5 6-5 6H8z",
};
export const captions = {
  cut: "Cut",
  shield: "Shield",
  slam: "Slam",
  grenade: "Grenade",
  capacitor: "Capacitor",
  breakdown: "Breakdown",
  grenadeMode: "Mode",
  hammer: "Hammer",
  frenzy: "Frenzy",
  blitz: "Blitz",
  relay: "Switch",
  pincer: "Pincer",
  flashover: "Flashover",
  mine: "Mine",
  volley: "Missiles",
  siege: "Orbital",
  charge: "Charge",
  blink: "Blink",
  railgun: "Railgun",
  incendiary: "Incendiary",
  firepower: "Minigun",
  station: "Station",
  seeking: "Guided",
  gatling: "Turret",
  ricochet: "Bounce",
  mark: "Mark",
  supply: "Supply",
  smoke: "Smoke",
  saboflage: "Cloak",
  emp: "EMP",
  fixer: "Repair",
  thrusters: "Hop",
  dash: "Dash",
  icerang: "Ice pick",
  rockwall: "Rock wall",
  ice: "Ice³",
  icicle: "Icicle",
  launch: "Drone",
  recall: "Screen",
  swarm: "Swarm",
  heatvent: "Vent",
  thermite: "Thermite",
  meltdown: "Meltdown",
  tether: "Tether",
  bulkhead: "Bulkhead",
  overhaul: "Overhaul",
  rampart: "Rampart",
  tripwire: "Tripwire",
  bunker: "Bunker",
  attract: "Attract",
  repel: "Repel",
  flip: "Polar Flip",
  lens: "Lens",
  pane: "Light Pane",
  prism: "Prism",
  decoy: "Decoy",
  fade: "Fade",
  ambush: "Ambush",
  plow: "Plow",
  brace: "Brace",
  stampede: "Stampede",
};
export function icon(type) {
  const ns = "http://www.w3.org/2000/svg",
    svg = document.createElementNS(ns, "svg"),
    path = document.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  path.setAttribute("d", icons[type] || icons.siege);
  svg.append(path);
  return svg;
}
// Reports drags from a centre as a direction and a 0 to 1 strength.
function track(element, { start, change, finish }) {
  let pointer = null,
    centre = null;
  const read = (e) => {
    const dx = e.clientX - centre.x,
      dy = e.clientY - centre.y,
      length = Math.hypot(dx, dy),
      pull = Math.min(1, length / RADIUS);
    return { pull, angle: Math.atan2(dy, dx), dx, dy, length };
  };
  element.onpointerdown = (e) => {
    if (pointer !== null) return;
    // Stops the browser from also sending mouse events for this touch.
    e.preventDefault();
    pointer = e.pointerId;
    element.setPointerCapture(pointer);
    centre = start(e);
    change(read(e));
  };
  element.onpointermove = (e) => {
    if (e.pointerId === pointer) change(read(e));
  };
  const end = (e, cancelled) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    finish(cancelled);
  };
  element.onpointerup = (e) => end(e, false);
  element.onpointercancel = (e) => end(e, true);
  element.oncontextmenu = (e) => e.preventDefault();
  return () => {
    if (pointer === null) return;
    pointer = null;
    finish(true);
  };
}
const middle = (element) => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};
function tilt(stick, { pull, angle }) {
  stick.firstElementChild.style.transform = `translate(${Math.cos(angle) * pull * RADIUS}px, ${Math.sin(angle) * pull * RADIUS}px)`;
}

// Fullscreen needs a tap to allow it. iPhones have no fullscreen for web pages,
// so the menu explains how to open the game from the Home Screen there.
const standalone = () =>
  navigator.standalone || matchMedia("(display-mode: fullscreen)").matches;
export async function goFullscreen() {
  if (document.fullscreenElement || standalone()) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await screen.orientation.lock("landscape");
  } catch {}
}
export function setupTouch({ press, release, aimAt }) {
  const layer = $("touch"),
    moveZone = $("touchMove"),
    moveStick = $("moveStick"),
    aimStick = $("aimStick"),
    pad = $("touchButtons");
  const touch = { on: MOBILE, move: null };
  document.body.classList.toggle("touch", MOBILE);
  $("homeScreenTip").hidden =
    !MOBILE || document.fullscreenEnabled || standalone();
  // Friend invites and reconnects start a match without going through the menu,
  // so the first touch in a match asks for fullscreen too, once per visit.
  let asked = false;
  if (MOBILE)
    addEventListener("pointerup", () => {
      if (layer.hidden || asked) return;
      asked = true;
      goFullscreen();
    });
  // Safari ignores the page's zoom limit, so stop pinches here.
  if (MOBILE)
    for (const type of ["gesturestart", "gesturechange", "dblclick"])
      document.addEventListener(type, (e) => e.preventDefault(), {
        passive: false,
      });

  const rest = (stick) => {
    stick.classList.remove("held");
    stick.firstElementChild.style.transform = "";
  };
  // The movement stick appears under the thumb.
  const dropMove = track(moveZone, {
    start(e) {
      const box = moveZone.getBoundingClientRect();
      moveStick.style.left = e.clientX - box.left + "px";
      moveStick.style.top = e.clientY - box.top + "px";
      moveStick.classList.add("held");
      return { x: e.clientX, y: e.clientY };
    },
    change(drag) {
      tilt(moveStick, drag);
      touch.move =
        drag.pull < DEAD
          ? null
          : { x: Math.cos(drag.angle), y: Math.sin(drag.angle) };
    },
    finish() {
      touch.move = null;
      moveStick.style.left = moveStick.style.top = "";
      rest(moveStick);
    },
  });
  const dropAim = track(aimStick, {
    start() {
      aimStick.classList.add("held");
      press("fire", "touch");
      return middle(aimStick);
    },
    change(drag) {
      tilt(aimStick, drag);
      if (drag.pull >= DEAD) aimAt(drag.angle);
    },
    finish(cancelled) {
      release("fire", "touch", cancelled);
      rest(aimStick);
    },
  });

  function button(spec) {
    const b = document.createElement("button"),
      caption = document.createElement("span"),
      wait = document.createElement("b");
    b.type = "button";
    b.className = "ability " + spec.kind;
    b.dataset.type = spec.type;
    b.setAttribute("aria-label", spec.name);
    caption.textContent = captions[spec.type] || spec.name;
    b.append(icon(spec.type), caption, wait);
    const token = "touch:" + spec.slot;
    let dragged = false,
      centred = false;
    const drop = track(b, {
      start() {
        dragged = centred = false;
        b.classList.add("held");
        press(spec.slot, token);
        return middle(b);
      },
      change({ length, angle }) {
        centred = length < 16;
        if (centred && !dragged) return;
        dragged = true;
        b.classList.toggle("cancel", centred);
        if (!centred && spec.slot !== "dash")
          aimAt(angle, Math.min(1, (length - 16) / 74));
      },
      finish(cancelled) {
        b.classList.remove("held", "cancel");
        const tapped = spec.tap && !dragged;
        release(spec.slot, token, cancelled || tapped || (dragged && centred));
        if (tapped && !cancelled) spec.tap();
      },
    });
    return { b, wait, caption, spec, drop, until: 0, total: 1 };
  }
  let buttons = [],
    stamp = "";
  // Buttons fan out around the aim stick, dash nearest the bottom edge.
  // Each spot is an angle and a distance from the middle of the stick.
  const spots = {
    main: [[217, 120], [186, 120], [155, 120], [124, 120], [93, 114]],
    extra: [[196, 186], [176, 186], [156, 186], [136, 186]],
  };
  function place() {
    const used = { main: 0, extra: 0 };
    for (const { b, spec } of buttons) {
      const group = spec.kind === "item" ? "extra" : "main",
        [angle, reach] = spots[group][used[group]++],
        turn = (angle * Math.PI) / 180;
      b.style.left = Math.cos(turn) * reach + "px";
      b.style.top = -Math.sin(turn) * reach + "px";
    }
  }
  return Object.assign(touch, {
    reset() {
      touch.move = null;
    },
    update(visible, specs, now) {
      if (!touch.on) return;
      // Upright phones show a "turn your phone" notice instead.
      visible &&= innerWidth > innerHeight;
      // A hidden layer gets no "finger lifted" event, so let go here.
      if (!visible && !layer.hidden)
        for (const drop of [dropMove, dropAim, ...buttons.map((b) => b.drop)])
          drop();
      layer.hidden = !visible;
      if (!visible) return;
      const next = specs.map((s) => s.slot + s.type).join();
      if (next !== stamp) {
        stamp = next;
        for (const { drop } of buttons) drop();
        buttons = specs.map(button);
        pad.replaceChildren(...buttons.map(({ b }) => b));
        place();
      }
      buttons.forEach((entry, i) => {
        const { until, badge, active, caption, tone } = specs[i],
          left = Math.max(0, until - now);
        if (Math.abs(entry.until - until) > 50) {
          entry.until = until;
          entry.total = Math.max(1, left);
        }
        const text = left ? Math.ceil(left / 1000) : (badge ?? "");
        if (entry.wait.textContent !== String(text))
          entry.wait.textContent = text;
        if (caption && entry.caption.textContent !== caption) {
          entry.caption.textContent = caption;
          entry.b.dataset.tone = tone;
        }
        entry.b.classList.toggle("cooling", left > 0);
        entry.b.classList.toggle("active", !!active);
        entry.b.style.setProperty(
          "--left",
          Math.round((360 * left) / entry.total) + "deg",
        );
      });
    },
  });
}
