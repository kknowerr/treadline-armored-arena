// Lobby tank picker: a wrapping carousel with the chosen tank in the middle.
import { drawPlayerTank } from "./renderers/index.js";

const $ = (id) => document.getElementById(id);
const title = (id) => id[0].toUpperCase() + id.slice(1);
const ids = Object.keys(DuelKit.classes);
const swipeStep = 90;

export function portrait(canvas, classId, isLocal = true) {
  const ctx = canvas.getContext("2d");
  ctx.scale(canvas.width / 110, canvas.width / 110);
  drawPlayerTank(
    ctx,
    {
      x: 55,
      // A long barrel needs more room above the tank.
      y: classId === "tracker" ? 90 : 76,
      bodyAngle: -Math.PI / 2,
      angle: -Math.PI / 2 + 0.3,
      classId,
      hp: 1,
      maxHp: 1,
      grenadeMode: "magnetic",
      grenadeCharges: 2,
    },
    {
      camera: { x: 0, y: 0 },
      time: 0,
      serverTime: Date.now(),
      keys: {},
      isLocal,
      portrait: true,
      events: [],
    },
  );
}

export function setupTankSelect(initial, onSelect) {
  const stage = $("tankSelect"),
    track = $("classes");
  let current = ids.indexOf(initial);

  const cards = ids.map((id) => {
    const card = document.createElement("button"),
      canvas = document.createElement("canvas"),
      name = document.createElement("b");
    card.type = "button";
    card.dataset.class = id;
    card.setAttribute("role", "radio");
    card.setAttribute(
      "aria-label",
      title(id) + ": " + DuelKit.classes[id].traits.join(", "),
    );
    canvas.width = 330;
    canvas.height = 420;
    portrait(canvas, id);
    name.textContent = title(id);
    card.append(canvas, name);
    track.append(card);
    return card;
  });

  // Signed distance from the middle, going the short way around the loop.
  const half = Math.floor(ids.length / 2);
  const offset = (i) =>
    ((i - current + half + ids.length) % ids.length) - half;
  function place(card, at) {
    card.style.setProperty("--at", at);
    card.style.setProperty("--depth", Math.abs(at));
  }
  function layout() {
    cards.forEach((card, i) => {
      const at = offset(i),
        from = Number(card.dataset.at ?? at);
      // A card that loops around enters from the far edge, not across the stage.
      if (Math.abs(at - from) > half) {
        card.style.transition = "none";
        place(card, Math.sign(at) * (half + 1));
        card.getBoundingClientRect();
        card.style.transition = "";
      }
      place(card, at);
      card.dataset.at = at;
      card.setAttribute("aria-checked", at === 0);
      card.tabIndex = at === 0 ? 0 : -1;
    });
  }
  function describe() {
    const id = ids[current],
      c = DuelKit.classes[id];
    $("tankName").textContent = title(id);
    $("tankTraits").replaceChildren(
      ...c.traits.map((trait) => {
        const li = document.createElement("li");
        li.textContent = trait;
        return li;
      }),
    );
    $("tankStats").replaceChildren(
      ...[
        ["Health", c.hp],
        ["Speed", c.speed],
        ["Dash", c.dash.distance],
        ["Armor class", Math.round(c.armor * 100) + "%"],
      ].map(([label, value]) => {
        const row = document.createElement("div"),
          dt = document.createElement("dt"),
          dd = document.createElement("dd");
        dt.textContent = label;
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }),
    );
    $("classInfo").textContent =
      [...new Set(Object.values(c.abilities))].map((a) => a[0]).join(" / ") +
      ". Passive: " +
      c.passive +
      ".";
  }
  function select(i, focus) {
    current = (i + ids.length) % ids.length;
    layout();
    describe();
    if (focus) cards[current].focus({ preventScroll: true });
    onSelect(ids[current]);
  }

  let swiped = false;
  cards.forEach((card, i) => {
    card.onclick = () => {
      if (!swiped) select(i, true);
    };
  });
  $("tankPrev").onclick = () => select(current - 1);
  $("tankNext").onclick = () => select(current + 1);
  track.onkeydown = (e) => {
    const to = {
      ArrowLeft: current - 1,
      ArrowUp: current - 1,
      ArrowRight: current + 1,
      ArrowDown: current + 1,
      Home: 0,
      End: ids.length - 1,
    }[e.key];
    if (to === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    select(to, true);
  };

  let dragX = null;
  track.onpointerdown = (e) => {
    swiped = false;
    dragX = e.button === 0 ? e.clientX : null;
  };
  addEventListener("pointermove", (e) => {
    if (dragX === null) return;
    const moved = e.clientX - dragX;
    if (Math.abs(moved) < swipeStep) return;
    swiped = true;
    dragX = e.clientX;
    select(current - Math.sign(moved));
  });
  for (const end of ["pointerup", "pointercancel"])
    addEventListener(end, () => (dragX = null));

  let wheel = 0,
    lastStep = 0;
  stage.addEventListener(
    "wheel",
    (e) => {
      // Vertical scrolling still moves the page.
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (e.timeStamp - lastStep < 250) return;
      wheel += e.deltaX;
      if (Math.abs(wheel) < 60) return;
      select(current + Math.sign(wheel));
      wheel = 0;
      lastStep = e.timeStamp;
    },
    { passive: false },
  );

  layout();
  describe();
}
