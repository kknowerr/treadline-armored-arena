const { attempt } = require("./combat-metrics.cjs");
// Lancer: the ramping beam, Focus Lens, Vent Dash, Prism Spread and Overheat.
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { heal } = require("./match-stats.cjs");
const Hive = require("./hive.cjs");
const { lance: LANCE, ventDash: VENT } = Kit.demo;

const foes = (r, p) => [...r.players.values()].filter((t) => t.alive && t.team !== p.team);
const reach = (p, now) => LANCE.range * (p.lensUntil > now ? LANCE.lensReach : 1);

// What one beam along "angle" hits first: an enemy tank, cover or nothing.
function trace(r, p, angle, now) {
  const range = reach(p, now),
    cos = Math.cos(angle),
    sin = Math.sin(angle),
    wall = arena.hit(p.x, p.y, p.x + cos * range, p.y + sin * range),
    stop = wall ? wall.t * range : range;
  let best = null,
    first = stop;
  // Enemy drones stand in the way like tanks.
  for (const o of [...foes(r, p), ...Hive.targets(r, p)]) {
    const size = o.kind === "drone" ? Hive.size(r, o, now) : 30,
      along = (o.x - p.x) * cos + (o.y - p.y) * sin,
      side = Math.abs((o.y - p.y) * cos - (o.x - p.x) * sin);
    if (along <= 0 || side > size) continue;
    const at = along - Math.sqrt(size * size - side * side);
    if (at < first) {
      first = at;
      best = o;
    }
  }
  return { o: best, wall: best ? null : wall, end: { x: p.x + cos * first, y: p.y + sin * first } };
}

// One beam tick, in place of a round.
function beam(r, p, now, gap, hitBy, emit) {
  const attack = r.metrics && attempt(r, p, "primary");
  if (p.lanceOffUntil > now) return;
  // Overheat: six seconds of firing shuts the beam off for one.
  if (now - (p.lanceAt || 0) > 300) p.lanceSince = now;
  p.lanceAt = now;
  if (now - p.lanceSince >= LANCE.hold) {
    p.lanceOffUntil = now + LANCE.cool;
    p.lanceSince = now + LANCE.cool;
    emit(r, { type: "overheat", id: p.id, x: p.x, y: p.y });
    return;
  }
  const prism = p.prismUntil > now,
    angles = prism
      ? Array.from({ length: LANCE.beams }, (_, i) => p.angle + (i - (LANCE.beams - 1) / 2) * LANCE.spread)
      : [p.angle],
    base = Kit.damage(p),
    hits = [];
  for (const a of angles) {
    const { o, wall, end } = trace(r, p, a, now);
    if (o?.kind === "drone" || o?.kind === "decoy") {
      // A drone takes the beam at base strength and doesn't build the ramp.
      Hive.hurt(r, o, base, emit, now);
      hits.push({ id: null, drone: true, x: Math.round(end.x), y: Math.round(end.y) });
      continue;
    }
    hits.push({ id: o?.id || null, x: Math.round(end.x), y: Math.round(end.y) });
    if (wall) Walls.round(r, { classId: "lancer", kind: "lance", damage: base, x: wall.x, y: wall.y }, wall);
    if (prism || !o) continue;
    // The ramp starts over on a new target or once the beam lost it, unless
    // Focus Lens is on.
    if (o.id !== p.lanceTarget || now - (p.lanceHitAt || 0) > 250)
      if (!(p.lensUntil > now)) p.rampFrom = now;
    p.lanceTarget = o.id;
    p.lanceHitAt = now;
  }
  p.lanceHits = hits;
  // Losing the target loses the ramp, unless Focus Lens is on.
  if (!prism && !hits[0].id && !(p.lensUntil > now)) {
    p.lanceTarget = null;
    p.rampFrom = now;
  }
  const ramp = prism ? 1 : Math.min(1, (now - (p.rampFrom ?? now)) / LANCE.ramp),
    amount = base * (1 + (LANCE.top - 1) * ramp);
  for (const h of hits) {
    const o = h.id && r.players.get(h.id);
    if (!o) continue;
    // Aegis Shield blocks it from the front.
    const a = Math.atan2(o.y - p.y, o.x - p.x);
    if (o.shieldUntil > now && Math.cos(o.angle - a - Math.PI) > 0.4) continue;
    const dealt = hitBy(p, "primary", attack)(r, o, amount, o.x, o.y, false, { pen: Kit.penetration(p, now) });
    if (dealt && Kit.has(p, "draining")) heal(p, p, Math.round(dealt * Kit.demo.draining.share));
  }
  p.lanceRamp = ramp;
}

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.lancer.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.lancer[1];
  if (m.type === "lens") p.lensUntil = now + LANCE.lens;
  else if (m.type === "ventdash") {
    if (p.dashTicks > 0 || p.stunnedUntil > now || p.snaredUntil > now) return;
    // A short dash: the last part of a full one.
    p.dashTicks = Math.round(Kit.classes.lancer.dash.ticks * VENT.share);
    p.dashAngle = p.angle;
    p.dashAt = now;
    p.ventUntil = now + (p.dashTicks * 1000) / 60;
  } else if (ult) {
    p.matchStats.ultimates++;
    p.prismUntil = now + LANCE.prism;
  } else return;
  emit(r, { type: "ability", name: m.type, id: p.id, x: p.x, y: p.y });
  p.cooldowns[m.type] = now + (ult ? Kit.ultCooldown(p, spec[2]) : spec[2]);
}

// Lays the Vent Dash trail and burns enemies on it.
function step(r, now, hitBy) {
  for (const p of r.players.values())
    if (p.classId === "lancer" && p.alive && p.ventUntil > now)
      (r.trails ||= []).push({ owner: p.id, team: p.team, x: Math.round(p.x), y: Math.round(p.y), end: now + VENT.time });
  if (!r.trails?.length) return;
  r.trails = r.trails.filter((t) => t.end > now);
  if (now - (r.trailTick || 0) < 250) return;
  r.trailTick = now;
  const burnt = new Set();
  for (const t of r.trails) {
    const owner = r.players.get(t.owner);
    if (!owner) continue;
    for (const o of foes(r, owner))
      if (!burnt.has(o.id) && Math.hypot(o.x - t.x, o.y - t.y) < VENT.radius + 30) {
        burnt.add(o.id);
        hitBy(owner, "ventdash")(r, o, VENT.dps / 4, o.x, o.y);
      }
  }
}

module.exports = { beam, use, step, trace, reach };
