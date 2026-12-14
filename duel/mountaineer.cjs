// Mountaineer: three-round bursts, the Ice-a-Rang, Rock Wall and Ice³.
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { STEP } = require("./motion.js");
const { enemies } = require("./ballistics.cjs");
const Flamer = require("./flamer.cjs");
const Hive = require("./hive.cjs");
const { burst, icerang: PICK, rock: ROCK, ice: ICE, cold: COLD } = Kit.demo;

function use(r, p, m, now, emit) {
  if (m.type === "icicle") return icicle(r, p, m, now, emit);
  const spec = Object.values(Kit.classes.mountaineer.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.mountaineer[1];
  if (m.type === "icerang") {
    throwPick(r, p, now);
    emit(r, { type: "ability", name: "icerang", id: p.id, x: p.x, y: p.y });
  } else if (m.type === "rockwall") {
    if (!raiseWall(r, p, m, now)) return;
    emit(r, { type: "ability", name: "rockwall", id: p.id, x: p.x, y: p.y });
  } else if (ult) {
    p.matchStats.ultimates++;
    p.iceUntil = now + (ICE.time * Kit.duration(p));
    p.icicles = ICE.count;
    emit(r, { type: "ability", name: "ice", id: p.id, x: p.x, y: p.y });
  } else return;
  p.cooldowns[m.type] = now + Kit.abilityCooldown(p, spec[2]);
}

function throwPick(r, p, now) {
  (r.picks ||= []).push({
    id: randomUUID(),
    kind: "pick",
    owner: p.id,
    x: p.x + Math.cos(p.angle) * 40,
    y: p.y + Math.sin(p.angle) * 40,
    angle: p.angle,
    spin: 0,
    speed: PICK.slow,
    travel: 0,
    back: false,
    born: now,
    hits: [],
  });
}

// Boulders in a line across the aim, skipping any spot already taken.
function raiseWall(r, p, m, now) {
  const want = Number.isFinite(m.range) ? Math.max(90, Math.min((ROCK.range * Kit.reach(p)), m.range)) : (ROCK.range * Kit.reach(p)),
    cx = p.x + Math.cos(p.angle) * want,
    cy = p.y + Math.sin(p.angle) * want,
    across = p.angle + Math.PI / 2,
    half = ROCK.size / 2;
  const tanks = [...r.players.values()].filter((t) => t.alive),
    placed = [];
  for (let i = 0; i < ROCK.count; i++) {
    const off = (i - (ROCK.count - 1) / 2) * ROCK.spacing,
      x = cx + Math.cos(across) * off,
      y = cy + Math.sin(across) * off;
    if (!arena.clear(x, y, half) || tanks.some((t) => Math.abs(t.x - x) < half + 30 && Math.abs(t.y - y) < half + 30)) continue;
    placed.push({ id: randomUUID().slice(0, 8), owner: p.id, team: p.team, x, y, s: ROCK.size, hp: ROCK.hp, maxHp: ROCK.hp, born: now, end: now + (ROCK.time * Kit.duration(p)) });
  }
  if (!placed.length) return false;
  r.rocks = [...(r.rocks || []), ...placed];
  Walls.syncRocks(r);
  return true;
}

function icicle(r, p, m, now, emit) {
  if (!(p.iceUntil > now) || !(p.icicles > 0)) return;
  const slot = ICE.count - p.icicles,
    orbit = orbitAngle(p, slot, now),
    from = { x: p.x + Math.cos(orbit) * ICE.orbit, y: p.y + Math.sin(orbit) * ICE.orbit },
    aim = Number.isFinite(m.x) && Number.isFinite(m.y) ? Math.atan2(m.y - from.y, m.x - from.x) :
      Number.isFinite(m.angle) ? m.angle : p.angle;
  p.icicles--;
  if (!p.icicles) p.iceUntil = now;
  (r.picks ||= []).push({ id: randomUUID(), kind: "icicle", owner: p.id, x: from.x, y: from.y, angle: aim, speed: ICE.speed, born: now });
  emit(r, { type: "icicle", id: p.id, x: from.x, y: from.y });
}
// Where icicle "slot" circles at this moment. The browser uses the same sum.
const orbitAngle = (p, slot, now) => (now / 1000) * 3 + (slot * Math.PI * 2) / ICE.count;

function addCold(o, now) {
  o.cold = o.coldUntil > now ? Math.min(COLD.max, (o.cold || 0) + 1) : 1;
  o.coldUntil = now + COLD.time;
}

// Moves picks and icicles one step.
function step(r, now, hitBy, emit) {
  if (!r.picks?.length) return;
  r.picks = r.picks.filter((k) => {
    const owner = r.players.get(k.owner);
    if (!owner?.alive) return false;
    if (k.kind === "slug") return Flamer.stepSlug(r, k, owner, now, hitBy, emit);
    return k.kind === "pick" ? stepPick(r, k, owner, now, hitBy, emit) : stepIcicle(r, k, owner, now, hitBy, emit);
  });
}
function stepPick(r, k, owner, now, hitBy, emit) {
  if (now - k.born > PICK.life) return false;
  if (!k.back) {
    // Fast in the middle of the way out, slow near both ends.
    k.speed = PICK.slow + (PICK.top - PICK.slow) * Math.sin(Math.PI * Math.min(1, k.travel / (PICK.range * Kit.reach(owner))));
  } else {
    // It swings round slowly in a tight curve, then speeds home.
    const want = Math.atan2(owner.y - k.y, owner.x - k.x),
      off = Math.atan2(Math.sin(want - k.angle), Math.cos(want - k.angle)),
      facing = Math.abs(off) < 0.6;
    k.speed = facing ? Math.min(PICK.top * 1.15, k.speed + PICK.accel * STEP) : PICK.slow;
    k.angle += Math.max(-PICK.turn, Math.min(PICK.turn, off));
  }
  const d = k.speed * STEP,
    ex = k.x + Math.cos(k.angle) * d,
    ey = k.y + Math.sin(k.angle) * d;
  // On the way out cover turns it around. Rock Walls never stop it, and it
  // comes back through anything.
  const wall = !k.back && arena.hit(k.x, k.y, ex, ey, false);
  if (wall) {
    k.x = wall.x - Math.cos(k.angle) * 2;
    k.y = wall.y - Math.sin(k.angle) * 2;
    k.back = true;
    k.hits = [];
  } else {
    k.x = ex;
    k.y = ey;
    k.travel += d;
  }
  k.spin += 0.5;
  for (const o of enemies(r, owner))
    if (!k.hits.includes(o.id) && Math.hypot(o.x - k.x, o.y - k.y) < (PICK.radius * Kit.reach(owner)) + 30) {
      k.hits.push(o.id);
      hitBy(owner)(r, o, k.back ? PICK.back : PICK.out, k.x, k.y);
      emit(r, { type: "pickHit", id: o.id, x: k.x, y: k.y });
    }
  for (const d of Hive.targets(r, owner))
    if (!k.hits.includes(d.id) && Math.hypot(d.x - k.x, d.y - k.y) < (PICK.radius * Kit.reach(owner)) + Hive.size(r, d, now)) {
      k.hits.push(d.id);
      Hive.hurt(r, d, (k.back ? PICK.back : PICK.out) * Kit.abilityPower(owner), emit, now);
    }
  if (!k.back && k.travel >= (PICK.range * Kit.reach(owner))) {
    k.back = true;
    k.hits = [];
  }
  // Caught.
  if (k.back && Math.hypot(owner.x - k.x, owner.y - k.y) < 40) return false;
  return true;
}
function stepIcicle(r, k, owner, now, hitBy, emit) {
  if (now - k.born > (ICE.life * Kit.reach(owner))) return false;
  const d = k.speed * STEP,
    ex = k.x + Math.cos(k.angle) * d,
    ey = k.y + Math.sin(k.angle) * d,
    wall = arena.hit(k.x, k.y, ex, ey);
  let first = wall ? wall.t : Infinity,
    target = null;
  for (const o of enemies(r, owner)) {
    // Closest approach along this step.
    const t = Math.max(0, Math.min(1, ((o.x - k.x) * (ex - k.x) + (o.y - k.y) * (ey - k.y)) / (d * d))),
      gap = Math.hypot(k.x + (ex - k.x) * t - o.x, k.y + (ey - k.y) * t - o.y);
    if (gap < (ICE.radius * Kit.reach(owner)) + 30 && t < first) {
      first = t;
      target = o;
    }
  }
  for (const o of Hive.targets(r, owner)) {
    const t = Math.max(0, Math.min(1, ((o.x - k.x) * (ex - k.x) + (o.y - k.y) * (ey - k.y)) / (d * d))),
      gap = Math.hypot(k.x + (ex - k.x) * t - o.x, k.y + (ey - k.y) * t - o.y);
    if (gap < (ICE.radius * Kit.reach(owner)) + Hive.size(r, o, now) && t < first) {
      first = t;
      target = o;
    }
  }
  // A drone takes the hit; a Decoy bursts.
  if (target?.kind === "drone" || target?.kind === "decoy") {
    Hive.hurt(r, target, ICE.damage * Kit.abilityPower(owner), emit, now);
    return false;
  }
  if (target) {
    hitBy(owner)(r, target, ICE.damage, target.x, target.y);
    addCold(target, now);
    emit(r, { type: "chilled", id: target.id, x: target.x, y: target.y, cold: target.cold });
    return false;
  }
  if (wall) {
    if (arena.isRock(wall.block)) Walls.hurtRock(r, wall.block, ICE.damage);
    emit(r, { type: "shatter", x: wall.x, y: wall.y });
    return false;
  }
  k.x = ex;
  k.y = ey;
  return true;
}

// Bursts, the hop over its own wall and the end of Ice³.
function stepPlayer(r, p, now, shoot) {
  if (p.classId !== "mountaineer") return;
  if (p.burstLeft > 0 && now >= p.burstAt) {
    if (!p.alive || p.stunnedUntil > now || p.vaultUntil > now) p.burstLeft = 0;
    else {
      p.burstLeft--;
      p.burstAt += burst.gap;
      shoot();
    }
  }
  if (p.icicles && !(p.iceUntil > now)) p.icicles = 0;
  // Treat adjacent boulders as one crossing. Slows or a pause on top
  // of the wall must not restart the action lock when the vault expires.
  const touching = p.alive && !!arena.onOwnRock(p);
  if (touching && !p.onRockWall && !(p.vaultUntil > now)) {
    p.vaultUntil = now + ROCK.vault;
    p.vaultBoostUntil = now + ROCK.vault + (ROCK.boostTime * Kit.duration(p));
    p.burstLeft = 0;
  }
  p.onRockWall = touching;
}

module.exports = { use, step, stepPlayer, addCold, orbitAngle };
