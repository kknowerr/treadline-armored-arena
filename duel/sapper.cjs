// Sapper: Rampart, Tripwire, Bunker and Salvage. The rivet gun is an
// ordinary round with a short reach, in ballistics.cjs.
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { rampart: RAMPART, tripwire: TRIP, bunker: BUNKER, salvage: SALVAGE } = Kit.demo;

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.sapper.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.sapper[1];
  if (m.type === "rampart") {
    if (!rampart(r, p, now)) return;
    emit(r, { type: "ability", name: "rampart", id: p.id, x: p.x, y: p.y });
  } else if (m.type === "tripwire") {
    if (!tripwire(r, p, m, now)) return;
    emit(r, { type: "ability", name: "tripwire", id: p.id, x: p.x, y: p.y });
  } else if (ult) {
    p.matchStats.ultimates++;
    p.bunkerUntil = now + BUNKER.time;
    emit(r, { type: "ability", name: "bunker", id: p.id, x: p.x, y: p.y });
  } else return;
  p.cooldowns[m.type] = now + (ult ? Kit.ultCooldown(p, spec[2]) : spec[2]);
}

// One block ahead. A fourth takes the place of the oldest.
function rampart(r, p, now) {
  const x = p.x + Math.cos(p.angle) * RAMPART.range,
    y = p.y + Math.sin(p.angle) * RAMPART.range,
    half = RAMPART.size / 2;
  if (!arena.clear(x, y, half) || [...r.players.values()].some((t) => t.alive && Math.abs(t.x - x) < half + 30 && Math.abs(t.y - y) < half + 30))
    return false;
  const mine = (r.rocks || []).filter((k) => k.kind === "rampart" && k.owner === p.id);
  if (mine.length >= RAMPART.max) r.rocks = r.rocks.filter((k) => k !== mine[0]);
  r.rocks = [...(r.rocks || []), { id: randomUUID().slice(0, 8), kind: "rampart", owner: p.id, team: p.team, x, y, s: RAMPART.size, hp: RAMPART.hp, maxHp: RAMPART.hp, born: now, end: now + RAMPART.time }];
  Walls.syncRocks(r);
  return true;
}

// Two posts across the aim. The laser stops at cover, and a new one replaces
// the old.
function tripwire(r, p, m, now) {
  const want = Number.isFinite(m.range) ? Math.max(80, Math.min(TRIP.range, m.range)) : TRIP.range,
    cx = p.x + Math.cos(p.angle) * want,
    cy = p.y + Math.sin(p.angle) * want;
  if (!arena.clear(cx, cy, 8)) return false;
  const across = p.angle + Math.PI / 2,
    end = (side) => {
      const tx = cx + Math.cos(across) * side * (TRIP.length / 2),
        ty = cy + Math.sin(across) * side * (TRIP.length / 2),
        wall = arena.hit(cx, cy, tx, ty);
      return wall ? { x: cx + (wall.x - cx) * 0.96, y: cy + (wall.y - cy) * 0.96 } : { x: tx, y: ty };
    },
    a = end(-1),
    b = end(1);
  r.trips = (r.trips || []).filter((t) => t.owner !== p.id);
  r.trips.push({ id: randomUUID().slice(0, 8), owner: p.id, team: p.team, ax: a.x, ay: a.y, bx: b.x, by: b.y, born: now, end: now + TRIP.time, seen: {} });
  return true;
}

// Distance from a point to the laser.
function across(t, o) {
  const dx = t.bx - t.ax,
    dy = t.by - t.ay,
    k = Math.max(0, Math.min(1, ((o.x - t.ax) * dx + (o.y - t.ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(t.ax + dx * k - o.x, t.ay + dy * k - o.y);
}

// Enemies crossing a laser are slowed and seen. Each tank trips one laser
// once until the effect wears off.
function step(r, now, emit) {
  if (!r.trips?.length) return;
  r.trips = r.trips.filter((t) => now < t.end && r.players.get(t.owner)?.alive);
  for (const t of r.trips)
    for (const o of r.players.values()) {
      if (!o.alive || o.team === t.team || (t.seen[o.id] || 0) > now || across(t, o) > 30) continue;
      t.seen[o.id] = now + TRIP.effect;
      o.tripUntil = now + TRIP.effect;
      o.revealUntil = now + TRIP.effect;
      o.revealTeam = t.team;
      emit(r, { type: "tripped", id: o.id, x: o.x, y: o.y });
    }
}

// Salvage: a wall destroyed near a Sapper takes time off its Rampart.
function salvage(r, e, now) {
  if (e.type !== "rockBreak") return;
  for (const p of r.players.values())
    if (p.alive && p.classId === "sapper" && gap(p, e) <= SALVAGE.radius && p.cooldowns.rampart > now)
      p.cooldowns.rampart = Math.max(now, p.cooldowns.rampart - SALVAGE.refund);
}

// How far this tank's rounds fly before they drop.
const reach = (p, now) => Kit.demo.rivet.range * (p.bunkerUntil > now ? BUNKER.reach : 1);

module.exports = { use, step, salvage, reach, across };
