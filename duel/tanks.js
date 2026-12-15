// The tank info page: stats and abilities straight from loadouts.js, and the
// latest simulation results from sim-data.json.
const Kit = DuelKit;
const picker = document.getElementById("tank");
const name = (id) => id[0].toUpperCase() + id.slice(1);
function el(tag, props = {}, ...kids) {
  const { dataset, ...rest } = props,
    e = Object.assign(document.createElement(tag), rest);
  Object.assign(e.dataset, dataset || {});
  e.append(...kids);
  return e;
}
for (const id of Kit.tankIds) picker.add(new Option(name(id), id));
const wanted = location.hash.slice(1);
if (Kit.pickable(wanted)) picker.value = wanted;

const KEYS = { first: "E", second: "R", ultimate: "F", secondary: "Right click", mode: "Q" };
const seconds = (ms) => +(ms / 1000).toFixed(2) + "s";
let sim = null;

// The gun's damage per second, from the same numbers the host uses.
function gun(id) {
  const p = { classId: id, items: [] },
    k = Kit.classes[id],
    rounds = id === "mountaineer" ? Kit.demo.burst.rounds : 1,
    dps = Math.round((Kit.damage(p, 0) * rounds * 1000) / Kit.interval(p, 0));
  if (id === "lancer") {
    const l = Kit.demo.lance;
    return [`${dps} → ${Math.round(dps * l.top)}`, `beam DPS, ramping over ${seconds(l.ramp)}`];
  }
  if (id === "warden") return [`${Kit.demo.beam.heal}`, `heal per second · ${dps} damage per second`];
  const pellets = Kit.demo.pellets[id];
  if (pellets)
    return [dps * pellets.count, `gun DPS up close · ${pellets.count} pellets × ${Kit.damage(p, 0)}`];
  return [dps, rounds > 1 ? `gun DPS · ${rounds}-round bursts` : `gun DPS · ${Kit.damage(p, 0)} per round`];
}
function reach(id) {
  const d = Kit.demo;
  return (
    {
      flamer: d.flame.range,
      warden: d.beam.range,
      lancer: d.lance.range,
      sapper: d.rivet.range,
      artillery: d.rocket?.range,
      mirage: d.pellets.mirage.range,
      juggernaut: d.pellets.juggernaut.range,
    }[id] || null
  );
}

function stats(id) {
  const d = Kit.demo,
    k = Kit.classes[id],
    p = { classId: id, items: [] },
    [dps, dpsNote] = gun(id),
    list = [
      [Kit.health ? Kit.health(p) : k.hp, "health"],
      [Math.round(Kit.armor(p, 0) * 100) + "%", "armor class"],
      id === "juggernaut"
        ? [`${d.momentum.min} → ${d.momentum.max}`, "speed with Momentum"]
        : [Kit.speed(p, 0), "speed"],
      [dps, dpsNote],
      [k.bulletSpeed ? k.bulletSpeed : "instant", k.bulletSpeed ? "round speed" : "beam or stream"],
      ...(reach(id) ? [[reach(id), "reach"]] : []),
      [Kit.dashDistance(p), `dash · ${seconds(Kit.dashCooldown(p))} recharge`],
    ];
  return list.map(([v, label]) => el("div", { className: "stat" }, el("b", { textContent: v }), el("span", { textContent: label })));
}

function abilities(id) {
  const k = Kit.classes[id],
    ult = Kit.ultimates[id][1],
    seen = new Set(),
    out = [];
  if (k.passive)
    out.push(el("div", { className: "ability" }, el("header", {}, el("span", { className: "key", textContent: "Passive" }), el("strong", { textContent: k.passive.split(" · ")[0] })), el("div", { textContent: k.passive.split(" · ").slice(1).join(" · ") || "" })));
  for (const [slot, a] of Object.entries(k.abilities)) {
    const [title, type, cooldown] = a;
    if (seen.has(type)) continue;
    seen.add(type);
    const isUlt = type === ult;
    out.push(
      el(
        "div",
        { className: "ability" + (isUlt ? " ult" : "") },
        el(
          "header",
          {},
          el("span", { className: "key", textContent: isUlt ? (KEYS[slot] || "F") + " · Ultimate" : KEYS[slot] || slot }),
          el("strong", { textContent: title }),
          el("span", { className: "cd", textContent: cooldown ? (type === "launch" ? "charge back in " : "cooldown ") + seconds(cooldown) : "" }),
        ),
        el("div", { textContent: Kit.describe[type] || "" }),
      ),
    );
  }
  const drill = Kit.drillGuide[id];
  if (drill) out.push(el("a", {
    className:"practice", href:"/?practice=" + encodeURIComponent(id),
    textContent:"Practice " + name(id) + " · " + drill.title + " →",
  }));
  return out;
}

const bar = (v, bad) => el("span", { className: "bar" + (bad ? " bad" : ""), style: `width:${Math.max(2, v)}px` });
function simulation(id) {
  if (!sim) return [el("p", { className: "note", textContent: "No simulation data yet." })];
  const t = sim.tanks[id];
  if (!t) return [el("p", { className: "note", textContent: "This tank isn't in the latest simulation." })];
  const ranks = Object.entries(sim.tanks).filter(([k]) => Kit.pickable(k)).sort((a, b) => b[1].duel - a[1].duel).map(([k]) => k);
  const vs = Object.entries(t.vs).filter(([k]) => Kit.pickable(k)).sort((a, b) => b[1] - a[1]);
  const items = (title, list, bad) =>
    el(
      "div",
      {},
      el("strong", { textContent: title }),
      el("table", {}, ...list.map(([item, delta]) => el("tr", {}, el("td", { textContent: Kit.store[item]?.[0] || item }), el("td", { className: "n", textContent: (delta > 0 ? "+" : "") + delta + " pts" })))),
    );
  return [
    el(
      "div",
      { className: "stats" },
      el("div", { className: "stat" }, el("b", { textContent: t.duel + "%" }), el("span", { textContent: `1v1 win rate · #${ranks.indexOf(id) + 1} of ${ranks.length}` })),
      el("div", { className: "stat" }, el("b", { textContent: t.team == null ? "–" : t.team + "%" }), el("span", { textContent: "2v2 round win rate" })),
    ),
    el("strong", { textContent: "1v1 against each tank" }),
    el("table", {}, ...vs.map(([foe, v]) => el("tr", {}, el("td", { textContent: name(foe) }), el("td", { className: "n", textContent: v + "%" }), el("td", {}, bar(v, v < 50))))),
    el("h2", { textContent: "Items" }),
    el("div", { className: "items" }, items("Helps most", t.best), items("Helps least", t.worst, true)),
    el("p", { className: "note", textContent: sim.itemNote || "Win rate with the item minus without it, at the same credit budget." }),
    el("p", { className: "note", textContent: `${sim.note} ${sim.duels.toLocaleString()} duels · build ${sim.build} · ${sim.date}` }),
  ];
}

function show() {
  const id = picker.value,
    k = Kit.classes[id];
  history.replaceState(null, "", "#" + id);
  document.getElementById("traits").textContent = (k.traits || []).join(" · ");
  document.getElementById("stats").replaceChildren(...stats(id));
  document.getElementById("abilities").replaceChildren(...abilities(id));
  const bankShot = document.getElementById("bankShot");
  bankShot.hidden = id !== "tracker";
  if (!bankShot.hidden) {
    const { speed, bonus, time } = Kit.demo.ricochet;
    const [, , cooldown] = Kit.classes.tracker.abilities.first;
    document.getElementById("bankStats").textContent =
      "Your next shot travels at " + Math.round(speed * 100) + "% speed with +" +
      Math.round(bonus * 100) + "% damage. It can bounce repeatedly for up to " +
      seconds(time) + " after firing. Base cooldown is " + seconds(cooldown) + ".";
  }
  document.getElementById("sim").replaceChildren(...simulation(id));
}
picker.addEventListener("change", show);
show();
fetch("sim-data.json")
  .then((r) => (r.ok ? r.json() : null))
  .then((data) => {
    sim = data;
    show();
  })
  .catch(() => show());
