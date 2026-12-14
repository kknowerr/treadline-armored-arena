// Lancer: the ramping beam, Focus Lens, Light Pane, Prism Spread and Overheat.
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { heal } = require("./match-stats.cjs");
const Hive = require("./hive.cjs");
const { lance: LANCE, pane: PANE } = Kit.demo;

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

// Intersect the finite, unobstructed beam with the pane in its local axes.
function crosses(p, end, pane) {
  const c = Math.cos(pane.angle), s = Math.sin(pane.angle);
  const x = p.x - pane.x, y = p.y - pane.y;
  const dx = end.x - p.x, dy = end.y - p.y;
  const normal = dx * c + dy * s;
  if (Math.abs(normal) < 1e-8) return false;
  const t = -(x * c + y * s) / normal;
  return t >= 0 && t <= 1 && Math.abs((y + t * dy) * c - (x + t * dx) * s) <= PANE.width / 2;
}

// One beam tick, in place of a round.
function beam(r, p, now, gap, hitBy, emit) {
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
    const enhanced = r.panes?.some(k => k.owner === p.id && k.end > now && crosses(p, end, k));
    hits.push({ enhanced, id: o?.id || null, x: Math.round(end.x), y: Math.round(end.y) });
    if (wall) Walls.round(r, { classId: "lancer", kind: "lance", damage: base * (enhanced ? (arena.isRock(wall.block) ? PANE.rock : PANE.wall) : 1), x: wall.x, y: wall.y }, wall);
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
  const ramp = prism ? 1 : Math.min(1, (now - (p.rampFrom ?? now)) / LANCE.ramp);
  for (const h of hits) {
    const o = h.id && r.players.get(h.id);
    if (!o) continue;
    // Aegis Shield blocks it from the front.
    const a = Math.atan2(o.y - p.y, o.x - p.x);
    if (o.shieldUntil > now && Math.cos(o.angle - a - Math.PI) > Kit.shieldCos(o)) continue;
    const top = LANCE.top * (h.enhanced ? PANE.peak : 1);
    const amount = base * (1 + (top - 1) * ramp);
    const dealt = hitBy(p, p.prismUntil > now)(r, o, amount, o.x, o.y, false, { pen: Kit.penetration(p, now) });
    if (dealt && Kit.has(p, "draining")) heal(p, p, Math.round(dealt * Kit.demo.draining.share));
  }
  p.lanceRamp = ramp;
}

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.lancer.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.lancer[1];
  if (m.type === "lens") p.lensUntil = now + (LANCE.lens * Kit.duration(p));
  else if (m.type === "pane") {
    const d = Number.isFinite(m.range) ? Math.max(0, Math.min(PANE.range, m.range)) : PANE.range;
    (r.panes ||= []).push({
      owner: p.id, angle: p.angle, end: now + (PANE.time * Kit.duration(p)),
      x: p.x + d * Math.cos(p.angle), y: p.y + d * Math.sin(p.angle),
    });
  } else if (ult) {
    p.matchStats.ultimates++;
    p.prismUntil = now + (LANCE.prism * Kit.duration(p));
  } else return;
  emit(r, { type: "ability", name: m.type, id: p.id, x: p.x, y: p.y });
  p.cooldowns[m.type] = now + Kit.abilityCooldown(p, spec[2]);
}

function step(r, now) {
  if (r.panes?.length) r.panes = r.panes.filter(k => k.end > now);
}

module.exports = { beam, use, step, trace, reach };
