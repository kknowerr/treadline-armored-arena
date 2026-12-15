// Flamer: the flame stream and its Heat, Scorch, Heat Vent, Thermite Slug and
// Meltdown.
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { heal } = require("./match-stats.cjs");
const { STEP } = require("./motion.js");
const Hive = require("./hive.cjs");
const { grounded } = require("./lodestone.cjs");
const { flame: FLAME, heat: HEAT, scorch: SCORCH, flameTwists: TWIST, vent: VENT, thermite: SLUG, meltdown: MELT } =
  Kit.demo;

const foes = (r, p) => [...r.players.values()].filter((t) => t.alive && t.team !== p.team);
const angleTo = (p, o) => Math.atan2(o.y - p.y, o.x - p.x);
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// Whether something "d" away at angle "a" sits in the cone, allowing for its size.
const inCone = (p, a, d, size) => off(a, p.angle) <= FLAME.half + Math.atan2(size, Math.max(d, 1));

// One Scorch stack for every half second in the stream, up to four.
function scorch(o, by, now, stacks = 0) {
  if (!(o.scorchUntil > now)) o.scorch = 0;
  if (now - (o.flameTouchAt || 0) > 250) o.scorchStepAt = now;
  if (stacks) o.scorch = Math.min(SCORCH.max, o.scorch + stacks);
  else {
    o.flameTouchAt = now;
    if (now - o.scorchStepAt >= SCORCH.every) {
      o.scorchStepAt = now;
      o.scorch = Math.min(SCORCH.max, o.scorch + 1);
      if (Kit.has(by, "hermes")) {
        by.hermesStacks = by.hermesUntil > now ? by.hermesStacks + 1 : 1;
        by.hermesUntil = now + Kit.demo.hermes.time;
      }
    }
  }
  o.scorchUntil = Math.max(o.scorchUntil || 0, now + SCORCH.time);
  o.scorchBy = by.id;
}

// One flame tick, in place of a round. "gap" is the time since the last one.
function flame(r, p, now, gap, hitBy, emit) {
  if (p.overheatUntil > now) return;
  const melting = p.meltdownUntil > now;
  p.heat = Math.min(melting ? HEAT.max - 1 : HEAT.max, (p.heat || 0) + (HEAT.gain * gap) / 1000);
  if (p.heat >= HEAT.max) {
    p.overheatUntil = now + HEAT.lock;
    emit(r, { type: "overheat", id: p.id, x: p.x, y: p.y });
  }
  p.flameAt = now;
  const amount = Kit.damage(p),
    cos = Math.cos(p.angle),
    sin = Math.sin(p.angle);
  // Cover and Rock Walls stop the stream. It wears at the wall in front.
  const wall = arena.hit(p.x, p.y, p.x + cos * FLAME.range, p.y + sin * FLAME.range);
  if (wall) Walls.round(r, { classId: "flamer", kind: "flame", damage: amount, x: wall.x, y: wall.y }, wall);
  for (const o of foes(r, p)) {
    const d = Math.hypot(o.x - p.x, o.y - p.y),
      a = angleTo(p, o);
    if (d > FLAME.range + 30 || !inCone(p, a, d, 30) || arena.hit(p.x, p.y, o.x, o.y)) continue;
    o.litUntil = now + TWIST.reveal;
    // Aegis Shield blocks it from the front.
    if (o.shieldUntil > now && Math.cos(o.angle - a - Math.PI) > Kit.shieldCos(o)) continue;
    let k = d <= FLAME.full ? 1 : 1 - (1 - FLAME.far) * Math.min(1, (d - FLAME.full) / (FLAME.range - FLAME.full));
    // Thermal shock: flame on a tank at full Cold clears it for a burst of damage.
    if (o.cold >= Kit.demo.cold.max && o.coldUntil > now) {
      o.cold = 0;
      o.coldUntil = 0;
      o.shockUntil = now + TWIST.shockTime;
      o.shockBy = p.id;
      emit(r, { type: "thermalShock", id: o.id, x: o.x, y: o.y });
    }
    if (o.shockUntil > now && o.shockBy === p.id) k *= 1 + TWIST.shock;
    const dealt = hitBy(p, false)(r, o, amount * k, o.x, o.y, false, { pen: Kit.penetration(p, now) });
    if (dealt && Kit.has(p, "draining")) heal(p, p, Math.round(dealt * Kit.demo.draining.share));
    scorch(o, p, now);
  }
  Hive.arc(r, p, p.angle, FLAME.range, FLAME.half, amount, emit, now, false);
  // Enemy oil catches fire and burns whoever is on it, its Flanker too.
  for (const f of r.fields) {
    if (f.mode !== "oil" || r.players.get(f.owner)?.team === p.team || f.litBy === p.id) continue;
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d > FLAME.range + f.radius || !inCone(p, angleTo(p, f), d, f.radius) || arena.hit(p.x, p.y, f.x, f.y)) continue;
    f.burning = now;
    f.end = Math.max(f.end, now + TWIST.oil);
    f.litBy = p.id;
    emit(r, { type: "ignite", id: f.owner, x: f.x, y: f.y });
  }
}

function use(r, p, m, now, hitBy, emit) {
  const spec = Object.values(Kit.classes.flamer.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.flamer[1];
  if (m.type === "heatvent") vent(r, p, now, hitBy, emit);
  else if (m.type === "thermite") {
    (r.picks ||= []).push({
      id: randomUUID(),
      kind: "slug",
      owner: p.id,
      x: p.x + Math.cos(p.angle) * 44,
      y: p.y + Math.sin(p.angle) * 44,
      angle: p.angle,
      travel: 0,
      born: now,
    });
    emit(r, { type: "ability", name: "thermite", id: p.id, x: p.x, y: p.y });
  } else if (ult) {
    p.matchStats.ultimates++;
    p.meltdownUntil = now + (MELT.time * Kit.duration(p));
    p.meltNext = now;
    p.overheatUntil = 0;
    emit(r, { type: "ability", name: "meltdown", id: p.id, x: p.x, y: p.y });
  } else return;
  p.cooldowns[m.type] = now + Kit.abilityCooldown(p, spec[2]);
}

// Heat Vent: a ring of fire that scales with Heat and pushes tanks away.
function vent(r, p, now, hitBy, emit) {
  const damage = VENT.base + VENT.perHeat * (p.heat || 0);
  for (const o of foes(r, p)) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > (VENT.radius * Kit.reach(p)) + 30 || arena.hit(p.x, p.y, o.x, o.y)) continue;
    const a = d > 1 ? angleTo(p, o) : p.angle,
      slammed = push(o, a, (VENT.push * Kit.reach(p)));
    hitBy(p)(r, o, damage + (slammed ? VENT.slam : 0), o.x, o.y, true, { ult: false });
    if (p.heat >= 50) r.training?.signal("hotVent");
    if (slammed) emit(r, { type: "slammed", id: o.id, x: o.x, y: o.y });
  }
  Hive.zone(r, p, p.x, p.y, (VENT.radius * Kit.reach(p)), damage, emit, now);
  p.heat = 0;
  p.overheatUntil = 0;
  emit(r, { type: "vent", id: p.id, x: p.x, y: p.y, radius: (VENT.radius * Kit.reach(p)) });
}
// Moves a tank up to "distance" along "a". True when cover stops it early.
function push(o, a, distance) {
  // A Lodestone, or a braced Juggernaut, is Grounded.
  if (o.airUntil > Date.now() || grounded(o)) return false;
  const steps = Math.ceil(distance / 8);
  for (let i = 0; i < steps; i++) {
    const x = o.x + Math.cos(a) * (distance / steps),
      y = o.y + Math.sin(a) * (distance / steps);
    if (!arena.clear(x, y, 30, o.id)) return true;
    o.x = x;
    o.y = y;
  }
  return false;
}

// Thermite slugs fly slowly and stick to the first cover or tank.
function stepSlug(r, k, owner, now, hitBy, emit) {
  if (k.stuck) {
    const o = k.on && r.players.get(k.on);
    if (k.on) {
      if (!o?.alive) return false;
      k.x = o.x;
      k.y = o.y;
      if (now >= k.nextBurn) {
        k.nextBurn += SLUG.burn / SLUG.ticks;
        k.burns++;
        hitBy(owner)(r, o, SLUG.damage / SLUG.ticks, o.x, o.y, false, { pen: Kit.penetration(owner, now) });
        o.scorchUntil = Math.max(o.scorchUntil || 0, now + SCORCH.time);
      }
      return k.burns < SLUG.ticks;
    }
    if (now < k.meltAt) return true;
    if (k.rock) Walls.hurtRock(r, k.rock, Infinity);
    Walls.crater(r, k, SLUG.crater, 0);
    emit(r, { type: "explosion", x: k.x, y: k.y, radius: SLUG.crater, melt: true });
    return false;
  }
  const d = SLUG.speed * STEP,
    ex = k.x + Math.cos(k.angle) * d,
    ey = k.y + Math.sin(k.angle) * d,
    wall = arena.hit(k.x, k.y, ex, ey);
  let first = wall ? wall.t : Infinity,
    target = null;
  for (const o of foes(r, owner)) {
    const t = Math.max(0, Math.min(1, ((o.x - k.x) * (ex - k.x) + (o.y - k.y) * (ey - k.y)) / (d * d))),
      gap = Math.hypot(k.x + (ex - k.x) * t - o.x, k.y + (ey - k.y) * t - o.y);
    if (gap < (SLUG.radius * Kit.reach(owner)) + 30 && t < first) {
      first = t;
      target = o;
    }
  }
  if (target) {
    k.stuck = true;
    k.on = target.id;
    k.nextBurn = now;
    k.burns = 0;
    scorch(target, owner, now, SCORCH.max);
    emit(r, { type: "stuck", id: target.id, x: target.x, y: target.y });
    return true;
  }
  if (wall) {
    k.stuck = true;
    k.x = wall.x;
    k.y = wall.y;
    k.meltAt = now + SLUG.fuse;
    if (arena.isRock(wall.block)) k.rock = wall.block;
    emit(r, { type: "stuck", x: wall.x, y: wall.y });
    return true;
  }
  k.x = ex;
  k.y = ey;
  k.travel += d;
  // Spent at full reach without touching anything.
  if (k.travel >= (SLUG.range * Kit.reach(owner))) {
    emit(r, { type: "fizzle", x: k.x, y: k.y });
    return false;
  }
  return true;
}

// Heat drains when idle. Meltdown burns around the tank and ends in a blast.
function stepPlayer(r, p, now, hitBy, emit) {
  if (p.classId !== "flamer") return;
  if (p.heat > 0 && now - (p.flameAt || 0) > HEAT.idle) p.heat = Math.max(0, p.heat - HEAT.drain * STEP);
  if (!p.alive) return;
  if (p.meltdownUntil > now) {
    if (now >= p.meltNext) {
      p.meltNext += 250;
      for (const o of foes(r, p))
        if (Math.hypot(o.x - p.x, o.y - p.y) <= (MELT.radius * Kit.reach(p)) + 30) hitBy(p)(r, o, MELT.dps / 4, o.x, o.y, false, { ult: true });
      Hive.zone(r, p, p.x, p.y, (MELT.radius * Kit.reach(p)), MELT.dps / 4, emit, now);
      if (Math.round((p.meltNext - p.meltdownUntil) / 250) % 2 === 0) Walls.melt(r, p, (MELT.radius * Kit.reach(p)), MELT.wear, MELT.rockWear);
    }
  } else if (p.meltdownUntil && now >= p.meltdownUntil) {
    p.meltdownUntil = 0;
    for (const o of foes(r, p)) {
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d <= (MELT.blast * Kit.reach(p)) + 30 && !arena.hit(p.x, p.y, o.x, o.y)) hitBy(p)(r, o, MELT.damage, p.x, p.y, true, { ult: true });
    }
    Hive.zone(r, p, p.x, p.y, (MELT.blast * Kit.reach(p)), MELT.damage, emit, now);
    Walls.crater(r, p, MELT.crater);
    emit(r, { type: "explosion", x: p.x, y: p.y, radius: (MELT.blast * Kit.reach(p)), melt: true });
  }
}

module.exports = { flame, use, stepSlug, stepPlayer, scorch, push };
