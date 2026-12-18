// All time in this mode runs on the host's 60 Hz simulation clock. A solo
// tank adds 20 units per tick, so both scoring and ties are exact integers.
const arena = require("./map.js");
const Yard = require("./yard.cjs");
const layout = (r) => arena.zoneLayout(r.map);
const scrapyard = (r) => r.mode === "scrapyard";
const unit = 1200;
const empty = () => [
  [0, 0],
  [0, 0],
];
const spawnDelay = (ticks) => Math.min(15, 5 + Math.floor(ticks / 3600)) * 60;
function start(r) {
  r.control = {
    elapsed: 0,
    scores: empty(),
    states: [3, 3],
    rates: [0, 0],
    ot: false,
    levels: [1, 0, 1, 0],
    waiting: [],
  };
  r.walls = arena.freshWalls(r.map);
  arena.setGates(r.walls, r.control.levels, layout(r));
  if (scrapyard(r)) Yard.start(r);
}
function death(r, p, by) {
  if (scrapyard(r)) {
    Yard.loss(r, p);
    p.grabbed = false;
  }
  p.deaths++;
  // Scrapyard pays a flat 6 credits per round instead of per kill or death.
  if (!scrapyard(r)) p.credits++;
  p.respawnAt = r.control.elapsed + (!scrapyard(r) ? spawnDelay(r.control.elapsed) : Yard.respawnDelay(r.control));
  if (by && by.team !== p.team) {
    by.kills++;
    if (!scrapyard(r)) by.credits += 2;
    // Scrapyard: a kill heals the killer, 25% of max health (10% for the Mule).
    else if (by.alive) by.hp = Math.min(by.maxHp, by.hp + Math.round(by.maxHp * (by.mule ? 0.1 : 0.25)));
  }
}
function environment(r, now) {
  const z = r.control, map = layout(r);
  const tanks = [...r.players.values()].filter((p) => p.alive);
  for (const [i, [x, y, w, h]] of map.gates.entries()) {
    const phase = (z.elapsed + 480 * (i % 2)) % 960;
    const rise = !z.ot && phase < 480;
    z.waiting[i] =
      rise &&
      tanks.some(
        (p) =>
          Math.hypot(
            p.x - Math.max(x, Math.min(p.x, x + w)),
            p.y - Math.max(y, Math.min(p.y, y + h)),
          ) < 36,
      );
    z.levels[i] = Math.max(
      0,
      Math.min(1, z.levels[i] + (rise && !z.waiting[i] ? 1 : -1) / 66),
    );
    if (z.levels[i] < 1e-9) z.levels[i] = 0;
  }
  arena.setGates(r.walls, z.levels, map);
  arena.use(r.map, r.walls);
  r.fields = r.fields.filter((f) => !f.vent);
  map.vents.forEach(({ x, y }, i) => {
    const phase = (z.elapsed + 480 * (i % 2)) % 960;
    if (phase < 360)
      r.fields.push({
        id: "vent" + i,
        vent: true,
        mode: "smoke",
        x,
        y,
        radius: 100,
        born: now - (phase * 1000) / 60,
        end: now + ((360 - phase) * 1000) / 60,
      });
  });
}
function restore(r, p, respawn) {
  const { items, credits, kills, deaths, matchStats } = p;
  // Two seconds of spawn protection, as in free-for-all. Attacking ends it.
  const spawnProtectedUntil = (r.combatTime ?? Date.now()) + SPAWN_GUARD;
  respawn(p, { items, credits, kills, deaths, matchStats, spawnProtectedUntil }, r.map);
}
const SPAWN_GUARD = 2000;
function overtime(r, respawn) {
  const z = r.control;
  Object.assign(z, {
    ot: true,
    scores: [[0], [0]],
    states: [3],
    rates: [0],
    levels: [0, 0, 0, 0],
    waiting: [],
    finish: null,
  });
  for (const key of [
    "fields",
    "grenades",
    "missiles",
    "bullets",
    "picks",
    "rocks",
    "hive",
    "trips",
    "trails",
    "decoys",
  ])
    r[key] = [];
  r.walls = arena.freshWalls(r.map);
  arena.use(r.map, r.walls);
  for (const p of r.players.values()) restore(r, p, respawn);
}
function step(r, respawn) {
  if (scrapyard(r)) return Yard.step(r, respawn);
  const z = r.control, map = layout(r);
  z.elapsed++;
  const sites = z.ot ? [map.shops[1]] : map.points;
  const goal = z.ot ? 10 : 50;
  for (const [i, point] of sites.entries()) {
    const count = [0, 0], occupants = [];
    for (const p of r.players.values()) {
      if (
        p.alive &&
        Math.hypot(p.x - point.x, p.y - point.y) <=
          (z.ot ? map.centerRadius : map.radius)
      ) {
        count[p.team]++;
        occupants.push(p);
      }
    }
    const side = count[0] ? (count[1] ? 2 : 0) : count[1] ? 1 : 3;
    z.states[i] = side;
    z.rates[i] = 0;
    if (side > 1 || z.scores[side][i] >= goal) continue;
    for (const p of occupants) p.matchStats.scoringTicks++;
    const gain = 20 + 3 * (count[side] - 1);
    z.rates[i] = gain / 20;
    z.scores[side][i] = Math.min(
      goal,
      (Math.round(z.scores[side][i] * unit) + gain) / unit,
    );
  }
  const done = z.scores.map((pair) => pair.every((value) => value >= goal));
  if (done[0] && done[1]) return overtime(r, respawn);
  if (done.some(Boolean)) {
    z.finish ??= z.elapsed + (z.ot ? 0 : 30);
    if (z.elapsed >= z.finish) {
      r.winner = done[0] ? 0 : 1;
      r.phase = "finished";
      for (const p of r.players.values()) {
        p.ready = false;
        p.queue.length = 0;
      }
      return;
    }
  }
  for (const p of r.players.values()) {
    if (!p.alive && p.respawnAt <= z.elapsed) restore(r, p, respawn);
  }
}
module.exports = { start, death, environment, step };
