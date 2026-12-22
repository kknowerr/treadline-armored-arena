import { play } from "./sound.js";
import {
  survey,
  size,
  drawTile,
  renderModel,
  fx,
  sprite,
  scaleBy,
  smooth,
  hash,
  line,
  TAU,
} from "./tank-art.js";

const { max, min, PI, cos, sin } = Math;
const $ = (id) => document.getElementById(id),
  kit = DuelKit;
const modeIndex = (m) => m.map === "depot" ? m.teamSize+4 : m.map === "freight" ? 11 : ({ ffa: 3, relay: 4, training: 5, zones: 6, scrapyard: 7 })[m.mode] ?? m.teamSize - 1;
export function setupSelection({
  getPaint = () => localStorage.treadlinePreviewPaint || "factory",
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
  lock,
}) {
  const flow = $("flow"),
    grid = $("choicesGrid"),
    tiles = new Map(),
    reveal = $("reveal");
  let currentMode,
    draftId,
    viewId,
    bayAnimation,
    beat = -1,
    lineup = [],
    rosterStamp = "",
    lockPending = false,
    skip = false;
  let sound = localStorage.menuSound === "on";
  const cueSound = (name) => {
    if (sound) play(name);
  };
  const soundIcon = () =>
    '<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><path d="M3 9h4l5-5v16l-5-5H3Z"/><path d="' +
    (sound ? "M16 8q4 4 0 8M19 4q7 8 0 16" : "M16 9l6 6m-6 0 6-6") +
    '"/></svg>';
  function soundLabel() {
    $("sound").setAttribute("aria-pressed", sound);
    $("sound").innerHTML = soundIcon() + (sound ? "Sound on" : "Sound off");
  }
  $("sound").onclick = () => {
    sound = !sound;
    localStorage.menuSound = sound ? "on" : "off";
    // The page's click handler already plays the press sound.
    soundLabel();
  };
  soundLabel();

  function close() {
    if (flow.hidden) return;
    cancelAnimationFrame(bayAnimation);
    rosterStamp = "";
    lineup = [];
    beat = -1;
    flow.hidden = true;
    reveal.hidden = true;
    document.body.classList.remove("inFlow");
    $("menuScreens").inert = false;
    $("panel").close();
  }
  function modeName(m) {
    if(m.mode==="scrapyard")return "Scrapyard · Crew of 3 · Foundry";
    if(m.mode==="zones")return "Control Zones · "+m.teamSize+"v"+m.teamSize+" · Switchyard";
    if (m.map === "depot") return modes[modeIndex(m)] + " · Depot";
    if (m.map === "freight") return "FFA 16 · Freight";
    const name = (m.ranked ? "Ranked · " : "") + modes[modeIndex(m)];
    return m.mode === "duel" && m.teamSize <= 2 ? name + " · " + DuelMap.arenas[m.map].title : name;
  }
  function open(room, match) {
    const n = modeIndex(room);
    currentMode = n;
    $("menuScreens").inert = true;
    flow.hidden = false;
    flow.scrollTop = 0;
    reveal.hidden = !match;
    flow.classList.toggle("largeMatch", n >= 8);
    flow.classList.toggle("showdown", match);
    flow.classList.toggle("calm", reduced());
    document.body.classList.add("inFlow");
    $("matchMode").innerHTML = modeBadge(n) + modeName(room);
  }
  function roster(m, self) {
    const players = [
      self,
      ...m.players.filter((p) => p !== self && p.team === self.team),
      ...m.players.filter((p) => p.team !== self.team),
    ];
    const stamp = JSON.stringify([
      m.lobby?.reconnecting,
      players.map((p) => [p.id, p.name, p.team, p.classId, p.choosing, p.bot]),
    ]);
    if (stamp === rosterStamp) return;
    if (rosterStamp) cueSound("menu");
    rosterStamp = stamp;
    const wrap = $("squads");
    wrap.replaceChildren();
    flow.classList.toggle("many", players.length > 3);
    flow.style.setProperty("--seats", m.mode === "ffa" ? Math.min(4, players.length) : m.teamSize);
    for (const [i, p] of players.entries()) {
      const enemy = p.team !== self.team;
      if (enemy && players[i - 1]?.team === self.team) {
        const vs = document.createElement("strong");
        vs.textContent = m.mode === "ffa" ? "FFA" : "VS";
        wrap.append(vs);
      }
      const chip = document.createElement("div");
      chip.className = "rosterChip" + (enemy ? " enemy" : "");
      const name = document.createElement("b"),
        label = document.createElement("small");
      name.textContent = p.name;
      label.textContent = m.lobby?.reconnecting.includes(p.id) ? "Rejoining" : p === self ? "You" : p.choosing ? "Picking" : p.bot ? "Bot" : "✓ Locked";
      label.classList.toggle("pending", !!p.choosing);
      if (enemy || (p.choosing && p !== self))
        chip.innerHTML =
          '<svg viewBox="0 0 38 38" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M19 2 34 10 34 28 19 36 4 28 4 10Z"/><path stroke-width="2.4" d="M14 16a5 5 0 1 1 7 4q-2 1-2 4m0 2v2"/></svg>';
      else {
        const cv = document.createElement("canvas");
        cv.width = 300;
        cv.height = 182;
        chip.append(cv);
        drawTile(cv, p === self ? draftId : p.classId, 2.2, p === self ? getPaint() : p.paint);
      }
      chip.append(name, label);
      wrap.append(chip);
    }
  }
  function inspect(id) {
    if (viewId && viewId !== id) drawTile(tiles.get(viewId), viewId, 2.2, getPaint());
    viewId = id;
    const p = { classId: id, items: [] };
    $("kind").textContent = roles[id];
    $("unit").textContent = title(id);
    $("unit").style.fontSize = "";
    if ($("unit").scrollWidth > $("unit").clientWidth)
      $("unit").style.fontSize =
        ((parseFloat(getComputedStyle($("unit")).fontSize) * $("unit").clientWidth) /
          $("unit").scrollWidth) *
          0.96 +
        "px";
    $("attributes").innerHTML = [
      ["heart", kit.health(p), "Health"],
      ["shield", Math.round(kit.armor(p, 0) * 100) + "%", "Armor"],
      ["speed", kit.speed(p, 0), "Speed"],
    ]
      .map(([symbol, n, label]) => '<span title="' + label + '">' + svg(symbol) + n + "</span>")
      .join("");
    $("pickSkills").innerHTML = abilityList(id)
      .map(({ key, name }) => "<span><kbd>" + key + "</kbd>" + name + "</span>")
      .join("");
    playIntro(id);
  }
  function playIntro(id) {
    const t0 = performance.now();
    cancelAnimationFrame(bayAnimation);
    function render(at) {
      const u = reduced() ? 2.2 : min(2.2, Math.max(0, at - t0) / 1000);
      drawTile(tiles.get(id), id, u, getPaint());
      renderModel({ id, c: $("bay").getContext("2d"), W: 900, H: 540, R: 246, cx: 450, cy: 270, u, paint: getPaint() });
      if (u < 2.2) bayAnimation = requestAnimationFrame(render);
    }
    render(t0);
  }
  function selectTank(id) {
    draftId = id;
    for (let b of grid.children) b.setAttribute("aria-pressed", b.dataset.id === id);
    drawTile($("squads").querySelector("canvas"), id, 2.2, getPaint());
    inspect(id);
  }

  function draft(m, self) {
    $("tip").textContent = m.lobby && m.lobby.free === 0
      ? "Host upload full · Bot seats still available"
      : m.ranked ? "Matches with bots are unrated" : "Arrow keys to browse · Enter to lock in";
    if (flow.hidden || !reveal.hidden) {
      close();
      open(m, false);
      draftId = self.classId;
      $("lock").disabled = false;
      lockPending = false;
      $("copyDraft").hidden = currentMode === 5 || !!m.ranked;
      $("copyDraft").textContent = "Room " + $("roomName").textContent + " · Copy invite";
      $("pickStatus").textContent = "";
      roster(m, self);
      selectTank(draftId);
      survey($("topo"));
      grid.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
    } else roster(m, self);
  }
  function train(id) {
    const self = {
      classId: id,
      name: $("playerName").value.trim() || "Player",
      team: 0,
      choosing: true,
    };
    draft({ mode: "training", teamSize: 1, players: [self] }, self);
  }
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i],
      b = card(id, true);
    b.dataset.num = String(i + 1).padStart(2, "0");
    b.onclick = () => selectTank(id);
    tiles.set(id, b.querySelector("canvas"));
    b.onpointerenter = (e) => {
      if (e.pointerType === "touch" || !$("hover").checked) return;
      if (viewId !== id) inspect(id);
      else if (!reduced()) playIntro(id);
    };
    b.onpointerleave = () => {
      if (!flow.hidden && reveal.hidden && viewId !== draftId) inspect(draftId);
    };
    b.onfocus = () => {
      if (b.matches(":focus-visible") && viewId !== id) inspect(id);
    };
    grid.append(b);
  }

  $("stand").onpointerenter = (e) => {
    if (viewId && e.pointerType !== "touch" && $("hover").checked && !reduced())
      playIntro(viewId);
  };
  $("pickSkills").onclick = () => ability(draftId);
  $("lock").onclick = () => {
    if (lock(draftId, currentMode === 5)) {
      $("lock").disabled = true;
      // The success sound waits for the server to confirm the lock.
      lockPending = true;
    } else $("pickStatus").textContent = "Connection interrupted. Try again.";
  };
  // Leaving the room from here takes a second press, so a stray click or
  // Escape doesn't throw everyone out of a friends lobby.
  let leaveArmed = 0;
  $("exitFlow").onclick = () => {
    if (currentMode !== 5 && performance.now() - leaveArmed < 400) return;
    if (currentMode !== 5 && performance.now() - leaveArmed > 2500) {
      leaveArmed = performance.now();
      $("pickStatus").textContent = "Press again to leave the room";
      setTimeout(() => {
        if (performance.now() - leaveArmed >= 2500 && $("pickStatus").textContent.startsWith("Press again"))
          $("pickStatus").textContent = "";
      }, 2600);
      return;
    }
    leaveArmed = 0;
    close();
    if ($("pickStatus").textContent.startsWith("Press again")) $("pickStatus").textContent = "";
    if (currentMode !== 5) leave();
  };
  $("skip").onclick = () => {
    skip = true;
    close();
  };
  $("copyDraft").onclick = async () => {
    try {
      await navigator.clipboard.writeText($("invite").value);
      $("pickStatus").textContent = "Invite copied";
    } catch {
      $("pickStatus").textContent = "Share code " + $("roomName").textContent;
    }
  };
  function fighter(person, index) {
    const delay = [3,11].includes(currentMode) ? 0.06 * index : 0.35 + 0.17 * index + (person.red ? 0.25 : 0);
    const el = document.createElement("div");
    el.className = "fighter";
    el.dataset.tank = title(person.id);
    el.style.setProperty("--delay", delay + "s");
    el.innerHTML =
      '<div class="pilotId"><i></i><strong dir="auto"></strong><small></small></div><canvas width="880" height="610"></canvas>';
    el.querySelector("strong").textContent = person.name;
    el.querySelector("small").textContent = title(person.id);
    el.querySelector("i").textContent = person.self
      ? person.watching
        ? "Watching"
        : "You"
      : [3,11].includes(currentMode)
        ? "Rival"
        : person.red
          ? "Opponent"
          : "Ally";
    $(person.red ? "redTeam" : "blueTeam").append(el);
    return { ...person, delay, canvas: el.querySelector("canvas") };
  }
  function pose({ canvas, id, red, delay, paint }, t) {
    const c = canvas.getContext("2d"),
      age = max(0, t - delay),
      e = reduced() ? 1 : smooth(age / 0.75);
    const a = -0.22 - 0.25 * (1 - e) + (reduced() ? 0 : 0.055 * sin(age * 2.2)),
      k = 6.33 * scaleBy(id);
    c.resetTransform();
    c.clearRect(0, 0, 880, 610);
    c.translate(440, 305);
    c.scale(red ? -k : k, k);
    c.translate(-9 - 16 * (1 - e), 2);
    if (!reduced() && age < 1.3) {
      c.save();
      c.globalAlpha = sin((PI * age) / 1.3);
      fx(c, id, age, 1, a, true);
      c.restore();
    }
    sprite(c, id, t * 1000, a, -0.23, 80 * e, [], paint && paint !== "factory" ? { paint } : {}, !red);
  }
  function reframe() {
    if (flow.hidden) return;
    if (reveal.hidden) {
      survey($("topo"));
      inspect(viewId);
      return;
    }
    survey($("land"));
    size($("embers"));
    const w = $("battle").clientWidth,
      h = $("battle").clientHeight;
    $("split").style.setProperty(
      "--tilt",
      (innerWidth <= 760 && !(innerHeight <= 580 && innerWidth > innerHeight)
        ? PI / 2 - Math.atan((0.08 * h) / w)
        : Math.atan((0.08 * w) / h)) + "rad",
    );
  }
  function sparks(t) {
    let cv = $("embers"),
      c = cv.getContext("2d"),
      w = cv.clientWidth,
      h = cv.clientHeight;
    c.clearRect(0, 0, w, h);
    if (reduced() || t < 0.78 || t > 5.8) return;
    for (let j = 0; j < 95; j++) {
      const k = hash(j + 55),
        u = (t - 0.78) / (1.25 + k * 4),
        a = hash(j + 80) * TAU;
      if (u > 1) continue;
      const d = (1 - (1 - u) ** 3) * w * (0.03 + hash(j + 24) * 0.42);
      const x = w / 2 + cos(a) * d,
        y = h / 2 + sin(a) * d * 0.7 - u * 20;
      c.globalAlpha = (1 - u) ** 2;
      line(
        c,
        x,
        y,
        x + cos(a) * 9 * (1 - u),
        y + sin(a) * 5 * (1 - u),
        j % 2 ? "#ffae47" : "#ffe3a3",
        1 + k * 2,
      );
    }
    c.globalAlpha = 1;
  }
  function cue(step) {
    beat = step;
    const call = $("call");
    if (!reduced()) call.animate(
      [{ opacity: 0, transform: "translateY(7px)" }, { opacity: 1, transform: "none" }],
      { duration: 210, easing: "ease-out" },
    );
    call.textContent = ["Locked in", "Stand by", "Deploying", "3", "2", "1"][step];
    call.classList.toggle("tick", step >= 3);
    for (const [i, b] of [...$("timeBar").children].entries())
      b.classList.toggle("lit", step >= 3 && i < step - 2);

    if (step === 1) cueSound("matchReveal");
    if (step >= 3) cueSound("matchTick");
  }
  // The server owns the clock. Reconnects and spectators use the remaining
  // interval, never a second local countdown. Leave time to see the arena.
  let shownLineup = "";
  function countdown(m, seat, wait) {
    if (m.phase !== "fight" || m.training || m.round !== 1 || wait <= (m.control ? 3000 : 1000)) {
      if (!reveal.hidden) close();
      if (wait <= 0 || m.phase !== "fight") skip = false;
      return false;
    }
    if (skip) return false;
    // A rematch with the same pilots and tanks skips the lineup intro.
    const key = m.mode + "|" + m.players.map((p) => p.id + ":" + p.classId).sort().join(",");
    if (reveal.hidden && key === shownLineup) {
      skip = true;
      return false;
    }
    shownLineup = key;
    const ffa = m.mode === "ffa",
      t = max(0, (ffa ? 3 : 6) - wait / 1000);
    if (reveal.hidden) {
      const self = m.players.find((p) => p.id === seat.id);
      if (!self) return false;
      close();
      open(m, true);
      $("round").textContent = m.mode==="scrapyard" ? "Foundry" : m.mode==="zones" ? "Switchyard" : ffa ? "Free-for-all" : "Round 01";
      $("objective").textContent = m.mode==="scrapyard" ? "Gather materials" : m.mode==="zones" ? "Earn 50% on A and B" : ffa
        ? "First to " + kit.ffaRules(m).kills + " kills"
        : currentMode === 4
          ? "Hunt the relay drones"
          : "First to " + (m.winTarget || 5) + " wins";
      $("split").querySelector("b").textContent = ffa ? "FFA" : "VS";
      $("blueTeam").replaceChildren();
      $("redTeam").replaceChildren();
      flow.classList.toggle("solo", m.players.length === 2);
      flow.classList.toggle("brawl", ffa);
      const players = [self, ...m.players.filter((p) => p !== self)];
      let i = 0,
        j = 0;
      lineup = players.map((p, n) => {
        const red = ffa ? n >= Math.ceil(players.length / 2) : p.team !== self.team;
        return fighter(
          { id: p.classId, name: p.name, paint: p.paint, red, self: p === self, watching: seat.spectator },
          red ? j++ : i++,
        );
      });
      reframe();
    }
    const step = wait <= 3000 ? 6 - Math.ceil(wait / 1000) : t < 0.8 ? 0 : t < 2 ? 1 : 2;
    const first = beat === -1;
    if (step !== beat) cue(step);
    if (first || !reduced()) lineup.forEach((player) => pose(player, t));
    sparks(t);
    return true;
  }
  function reset() {
    skip = false;
    close();
  }
  window.addEventListener("resize", reframe);
  document.fonts.ready.then(reframe);
  document.addEventListener("keydown", (e) => {
    if (flow.hidden || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      // A held Escape repeats; only a fresh press counts.
      if (e.repeat) return;
      $(reveal.hidden ? "exitFlow" : "skip").click();
      return;
    }
    // Enter or Space skips the intro too.
    if (!reveal.hidden && (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") && !e.repeat) {
      e.preventDefault();
      $("skip").click();
      return;
    }
    if (!reveal.hidden || e.altKey || e.metaKey || e.ctrlKey) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (step) {
      e.preventDefault();
      const n = (ids.indexOf(draftId) + step + ids.length) % ids.length;
      grid.children[n].focus();
      selectTank(ids[n]);
    } else if (e.key === "Enter" && grid.contains(e.target)) {
      e.preventDefault();
      selectTank(e.target.dataset.id);
      $("lock").click();
    }
  });
  // The server has taken the lock: play its one success sound.
  function locked() {
    if (lockPending) play("chassis");
    lockPending = false;
  }
  return { train, draft, close, reset, countdown, modeName, locked };
}
