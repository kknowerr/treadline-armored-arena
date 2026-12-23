import { play, setVolume } from "./sound.js";
import { themeNames, palettes } from "./renderers/themes.js";
const defaults = {
  up: "KeyW",
  down: "KeyS",
  left: "KeyA",
  right: "KeyD",
  fire: "Mouse0",
  secondary: "Mouse2",
  first: "KeyE",
  second: "KeyR",
  mode: "KeyQ",
  ultimate: "KeyF",
  seeking: "Digit1",
  gatling: "Digit2",
  smoke: "Digit3",
  saboflage: "Digit4",
  emp: "Digit5",
  fixer: "Digit6",
  thrusters: "Digit7",
  dash: "Space",
  autofire: "KeyT",
  training: "KeyP",
  orbitalZoom: "KeyZ",
};
const names = {
  up: "Move up",
  down: "Move down",
  left: "Move left",
  right: "Move right",
  fire: "Primary fire",
  secondary: "Secondary weapon",
  first: "First ability",
  second: "Second ability",
  mode: "Weapon mode",
  ultimate: "Ultimate",
  seeking: "Guided Round System",
  gatling: "Gatling Turret",
  smoke: "Smoke Canisters",
  saboflage: "Saboflage",
  emp: "EMP",
  fixer: "Fix Er' Up",
  thrusters: "Rocket Thrusters",
  dash: "Dash",
  autofire: "Autofire on/off",
  training: "Training panel",
  orbitalZoom: "Orbital wide view",
};
export function keyName(k) {
  return (
    { Mouse0: "LMB", Mouse1: "MMB", Mouse2: "RMB", Space: "Space" }[k] ||
    k.replace(/^Key|^Digit/, "")
  );
}
export function setupSettings(clear) {
  const dialog = document.querySelector("#settings"),
    get = (id) => document.getElementById(id);
  let saved = {};
  try {
    saved = JSON.parse(localStorage.duelControls || "{}") || {};
  } catch {}
  const validTheme = (id) => typeof id === "string" && Object.hasOwn(themeNames, id);
  const prefs = {
    theme: validTheme(saved.theme) ? saved.theme : "default",
    aim: saved.aim === "mouse" ? "mouse" : "trackpad",
    dash: saved.dash === "mouse" ? "mouse" : "move",
    contrast: !!saved.contrast,
    // Ability text starts hidden. Older saves stored describe: true by
    // default, so only a choice made since then (hints) turns it on.
    describe: saved.hints === true,
    shadows: saved.shadows !== false,
    autofire: !!saved.autofire,
    volume: Number.isFinite(saved.volume)
      ? Math.max(0, Math.min(100, saved.volume))
      : 60,
    binds: { ...defaults, ...saved.binds },
  };
  const used = new Set(Object.values(saved.binds || {}));
  for (const id of Object.keys(defaults)) {
    if (saved.binds?.[id]) continue;
    let key = defaults[id];
    if (used.has(key))
      key = [
        "KeyG",
        "KeyV",
        "KeyB",
        "KeyT",
        "KeyY",
        "KeyU",
        "KeyJ",
        "KeyK",
        "KeyL",
        "Digit5",
        "Digit6",
        "Digit7",
        "Digit8",
        "Digit9",
      ].find((k) => !used.has(k));
    prefs.binds[id] = key;
    used.add(key);
  }
  let capture = null, captureAt = 0;
  const save = () => {
    try {
      localStorage.duelControls = JSON.stringify({ ...prefs, hints: prefs.describe });
    } catch {}
  };
  const themeSelect = get("mapTheme");
  const themeSwatches = get("settingsThemeOptions");
  for (const [id, name] of Object.entries(themeNames)) themeSelect.add(new Option(name, id));
  function themeColors(id) {
    const p = palettes[id];
    return p ? [p.base, p.grass, p.light] : ["#c8cfd1", "#829979", "#718692"];
  }
  function syncThemeSwatches() {
    if (!themeSwatches) return;
    for (const btn of themeSwatches.children)
      btn.setAttribute("aria-pressed", String(btn.value === prefs.theme));
  }
  if (themeSwatches) {
    themeSwatches.replaceChildren();
    for (const [id, name] of Object.entries(themeNames)) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.value = id;
      const sw = document.createElement("span");
      sw.className = "swatchChip";
      const [c0, c1, c2] = themeColors(id);
      sw.style.background = `linear-gradient(120deg, ${c0} 0 36%, ${c1} 36% 68%, ${c2} 68% 100%)`;
      const lbl = document.createElement("b");
      lbl.textContent = name;
      btn.append(sw, lbl);
      btn.onclick = () => setTheme(id);
      themeSwatches.append(btn);
    }
  }
  function setTheme(id) {
    if (!validTheme(id)) return;
    prefs.theme = themeSelect.value = id;
    syncThemeSwatches();
    save();
  }
  themeSelect.value = prefs.theme;
  syncThemeSwatches();
  themeSelect.onchange = () => setTheme(themeSelect.value);
  function refresh() {
    get("aimMode").value = prefs.aim;
    get("dashMode").value = prefs.dash;
    get("contrast").checked = prefs.contrast;
    get("describe").checked = prefs.describe;
    get("shadows").checked = prefs.shadows;
    get("volume").value = prefs.volume;
    get("volumeText").textContent = prefs.volume ? prefs.volume + "%" : "Off";
    setVolume(prefs.volume);
    document.body.classList.toggle("contrast", prefs.contrast);
    get("bindings").replaceChildren(
      ...Object.entries(names).map(([id, label]) => {
        const b = document.createElement("button");
        const k = document.createElement("kbd");
        k.textContent = capture === id ? "Press a key or click" : keyName(prefs.binds[id]);
        b.className = capture === id ? "capturing" : "";
        b.replaceChildren(label, k);
        b.onclick = () => {
          if (capture === id) return;
          capture = id;
          captureAt = performance.now();
          refresh();
        };
        return b;
      }),
    );
  }
  // Sections. In a match the menu opens on Match; elsewhere on Controls.
  const tabs = [...dialog.querySelectorAll("#menuTabs [data-tab]")];
  let tab = "controls";
  function show(id) {
    tab = id;
    for (const t of tabs) {
      const on = t.dataset.tab === id;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
    }
    for (const pane of dialog.querySelectorAll("[data-pane]"))
      pane.hidden = pane.dataset.pane !== id;
  }
  for (const t of tabs) t.onclick = () => show(t.dataset.tab);
  get("menuTabs").addEventListener("keydown", (e) => {
    if (e.code !== "ArrowLeft" && e.code !== "ArrowRight") return;
    const live = tabs.filter((t) => !t.hidden),
      i = live.findIndex((t) => t.dataset.tab === tab),
      next = live[(i + (e.code === "ArrowRight" ? 1 : live.length - 1)) % live.length];
    show(next.dataset.tab);
    next.focus();
    e.preventDefault();
  });
  function open() {
    if (dialog.open) return;
    clear();
    if (document.pointerLockElement) document.exitPointerLock();
    refresh();
    const inMatch = !get("tabMatch").hidden;
    get("menuHeading").textContent = inMatch ? "Match menu" : "Settings";
    get("closeSettings").textContent = inMatch ? "Resume" : "Done";
    show(inMatch ? "match" : tab === "match" ? "controls" : tab);
    dialog.showModal();
  }
  function bind(code) {
    const other = Object.keys(defaults).find((id) => prefs.binds[id] === code);
    if (other) prefs.binds[other] = prefs.binds[capture];
    prefs.binds[capture] = code;
    capture = null;
    save();
    refresh();
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape") {
        if (!dialog.open && (document.querySelector("#bootIntro[open], #nightOps dialog[open]") ||
            !get("flow").hidden || (!get("library").hidden && !get("menuScreens").hidden))) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (capture) {
          capture = null;
          refresh();
        } else if (dialog.open) dialog.close();
        else open();
        return;
      }
      if (dialog.open && capture) {
        e.preventDefault();
        e.stopImmediatePropagation();
        // Tab and Enter open the scoreboard and chat, so they can't be bound.
        if (!e.repeat && !["Tab", "Enter", "NumpadEnter"].includes(e.code)) bind(e.code);
      }
    },
    true,
  );
  dialog.addEventListener("mousedown", (e) => {
    // A mouse button binds only when pressed on the row that is listening.
    // A click anywhere else cancels, so Done still closes the menu.
    if (capture && !e.target.closest?.("#bindings .capturing")) {
      capture = null;
      refresh();
      return;
    }
    // The click that started listening can't bind itself: ignore the rest
    // of a double-click and anything in the first 0.3 s.
    if (capture && (e.detail > 1 || performance.now() - captureAt < 300)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (capture) {
      e.preventDefault();
      e.stopPropagation();
      bind("Mouse" + e.button);
      const swallow = (ev) => {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      };
      if (e.button === 0) {
        dialog.addEventListener("click", swallow, {
          once: true,
          capture: true,
        });
        window.addEventListener(
          "mouseup",
          () => {
            setTimeout(
              () => dialog.removeEventListener("click", swallow, true),
              0,
            );
          },
          { once: true },
        );
      }
    }
  });
  dialog.oncontextmenu = (e) => e.preventDefault();
  dialog.onclose = () => {
    capture = null;
    clear();
  };
  get("closeSettings").onclick = () => dialog.close();
  get("options").onclick = open;
  get("aimMode").onchange = (e) => {
    prefs.aim = e.target.value;
    save();
  };
  get("dashMode").onchange = (e) => {
    prefs.dash = e.target.value;
    save();
  };
  get("contrast").onchange = (e) => {
    prefs.contrast = e.target.checked;
    save();
    refresh();
  };
  get("shadows").onchange = (e) => {
    prefs.shadows = e.target.checked;
    save();
  };
  get("describe").onchange = (e) => {
    prefs.describe = e.target.checked;
    save();
  };
  get("volume").oninput = (e) => {
    prefs.volume = Number(e.target.value);
    save();
    refresh();
  };
  // Preview the new level with the neutral press tone. The kill sound stays tied
  // to real kills.
  get("volume").onchange = () => play("menu");
  // Reset offers an Undo for 6 s, so a stray click costs nothing.
  let undoBinds = null, undoTimer = 0;
  get("restore").onclick = () => {
    const button = get("restore");
    clearTimeout(undoTimer);
    if (undoBinds) {
      prefs.binds = undoBinds;
      undoBinds = null;
      button.textContent = "Default bindings";
    } else {
      undoBinds = { ...prefs.binds };
      prefs.binds = { ...defaults };
      button.textContent = "Undo reset";
      undoTimer = setTimeout(() => {
        undoBinds = null;
        button.textContent = "Default bindings";
      }, 6000);
    }
    capture = null;
    save();
    refresh();
  };
  refresh();
  show(tab);
  return {
    prefs,
    open,
    dialog,
    setTheme,
    toggleAutofire() {
      prefs.autofire = !prefs.autofire;
      save();
    },
    action: (code) =>
      Object.keys(defaults).find((id) => prefs.binds[id] === code),
  };
}
