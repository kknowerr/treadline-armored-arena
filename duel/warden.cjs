// Warden: the repair beam, Tether, Bulkhead and Overhaul.
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { heal } = require("./match-stats.cjs");
const { unseen } = require("./motion.js");
const Hive = require("./hive.cjs");
const { beam: BEAM, tether: TETHER, bulkhead: PLATE, overhaul: OVERHAUL } = Kit.demo;

const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Field Medic: the Warden gets back a share of the healing it gives others.
function mend(p, o, amount) {
  const restored = heal(p, o, amount);
  if (o !== p && restored > 0) heal(p, p, Math.round(restored * BEAM.medic));
  return restored;
}

// Whether the beam can reach this tank: in range, in the open and, for an
// enemy, in sight.
function reaches(r, p, o, now) {
  return (
    o.alive &&
    o !== p &&
    gap(p, o) <= BEAM.range + 30 &&
    !arena.hit(p.x, p.y, o.x, o.y) &&
    (o.team === p.team || !unseen(o, p, r.fields, now))
  );
}

// One beam tick, in place of a round. It keeps hold of its tank while fire is
// held, or locks on to the tank nearest the aim.
function beam(r, p, now, hitBy, emit) {
  let o = p.beamAt > now - BEAM.hold && r.players.get(p.beamTarget);
  if (!o || !reaches(r, p, o, now)) {
    o = [...r.players.values()]
      .filter((t) => reaches(r, p, t, now))
      .map((t) => {
        const d = gap(p, t);
        return { t, miss: off(Math.atan2(t.y - p.y, t.x - p.x), p.angle) - Math.atan2(30, Math.max(d, 1)) };
      })
      .filter(({ miss }) => miss <= BEAM.cone)
      .sort((a, b) => a.miss - b.miss)[0]?.t;
  }
  p.beamAt = now;
  p.beamTarget = o?.id || null;
  p.beamDrone = null;
  // With no tank to lock on to, it burns the enemy drone nearest the aim.
  if (!o) {
    const d = Hive.targets(r, p)
      .filter((d) => gap(p, d) <= BEAM.range + Hive.size(r, d, now) && !arena.hit(p.x, p.y, d.x, d.y))
      .map((d) => ({ d, miss: off(Math.atan2(d.y - p.y, d.x - p.x), p.angle) - Math.atan2(Hive.size(r, d, now), Math.max(gap(p, d), 1)) }))
      .filter(({ miss }) => miss <= BEAM.cone)
      .sort((a, b) => a.miss - b.miss)[0]?.d;
    if (d) {
      p.beamDrone = { x: Math.round(d.x), y: Math.round(d.y) };
      Hive.hurt(r, d, Kit.damage(p), emit, now);
    }
    return;
  }
  const amount = Kit.damage(p);
  if (o.team === p.team) {
    mend(p, o, (amount * BEAM.heal) / (Kit.classes.warden.damage * (1000 / Kit.classes.warden.fireRate)));
    return;
  }
  // Aegis Shield blocks it from the front.
  const a = Math.atan2(o.y - p.y, o.x - p.x);
  if (o.shieldUntil > now && Math.cos(o.angle - a - Math.PI) > Kit.shieldCos(o)) return;
  const dealt = hitBy(p, false)(r, o, amount, o.x, o.y, false, { pen: Kit.penetration(p, now) });
  if (dealt && Kit.has(p, "draining")) heal(p, p, Math.round(dealt * Kit.demo.draining.share));
}

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.warden.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.warden[1];
  if (m.type === "tether") {
    const mate = [...r.players.values()]
      .filter((t) => t.alive && t !== p && t.team === p.team && gap(p, t) <= (TETHER.range * Kit.reach(p)) && !arena.hit(p.x, p.y, t.x, t.y))
      .sort((a, b) => off(Math.atan2(a.y - p.y, a.x - p.x), p.angle) - off(Math.atan2(b.y - p.y, b.x - p.x), p.angle))[0];
    if (!mate) return;
    p.tetherTo = mate.id;
    p.tetherUntil = now + (TETHER.time * Kit.duration(p));
    emit(r, { type: "ability", name: "tether", id: p.id, x: p.x, y: p.y, to: mate.id });
  } else if (m.type === "bulkhead") {
    if (!plates(r, p, now)) return;
    emit(r, { type: "ability", name: "bulkhead", id: p.id, x: p.x, y: p.y });
  } else if (ult) {
    p.matchStats.ultimates++;
    for (const t of r.players.values()) {
      if (!t.alive || t.team !== p.team || gap(p, t) > (OVERHAUL.radius * Kit.reach(p))) continue;
      cleanse(t);
      mend(p, t, OVERHAUL.heal);
      emit(r, { type: "overhauled", id: t.id, x: t.x, y: t.y });
    }
    emit(r, { type: "ability", name: "overhaul", id: p.id, x: p.x, y: p.y });
  } else return;
  p.cooldowns[m.type] = now + Kit.abilityCooldown(p, spec[2]);
}

// Overhaul clears burn, slows, stuns, Cold and Scorch.
function cleanse(t) {
  t.burnUntil = t.burnStacks = 0;
  t.slowUntil = t.shrapnelSlowUntil = t.electricUntil = t.repelSlowUntil = t.tripUntil = 0;
  t.stunnedUntil = t.snaredUntil = 0;
  t.cold = t.coldUntil = 0;
  t.scorch = t.scorchUntil = 0;
}

// Three plates in a line across the aim, skipping any spot already taken.
function plates(r, p, now) {
  const cx = p.x + Math.cos(p.angle) * (PLATE.range * Kit.reach(p)),
    cy = p.y + Math.sin(p.angle) * (PLATE.range * Kit.reach(p)),
    across = p.angle + Math.PI / 2,
    half = PLATE.size / 2,
    tanks = [...r.players.values()].filter((t) => t.alive),
    placed = [];
  for (let i = 0; i < PLATE.count; i++) {
    const o = (i - (PLATE.count - 1) / 2) * PLATE.spacing,
      x = cx + Math.cos(across) * o,
      y = cy + Math.sin(across) * o;
    if (!arena.clear(x, y, half) || tanks.some((t) => Math.abs(t.x - x) < half + 30 && Math.abs(t.y - y) < half + 30)) continue;
    placed.push({ id: randomUUID().slice(0, 8), kind: "bulkhead", owner: p.id, team: p.team, x, y, s: PLATE.size, hp: PLATE.hp, maxHp: PLATE.hp, born: now, end: now + (PLATE.time * Kit.duration(p)) });
  }
  if (!placed.length) return false;
  r.rocks = [...(r.rocks || []), ...placed];
  Walls.syncRocks(r);
  return true;
}

// The Warden tethered to this tank, if any.
function tetheredBy(r, p, now) {
  for (const w of r.players.values())
    if (w.tetherTo === p.id && w.tetherUntil > now && w.alive && w !== p) return w;
  return null;
}

// Ends a Tether once either tank dies or they drive too far apart.
function stepPlayer(r, p, now) {
  if (p.classId !== "warden" || !(p.tetherUntil > now)) return;
  const mate = r.players.get(p.tetherTo);
  if (!p.alive || !mate?.alive || gap(p, mate) > TETHER.snap * Kit.reach(p)) p.tetherUntil = 0;
}

module.exports = { beam, use, stepPlayer, tetheredBy, cleanse, mend };
