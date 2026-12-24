const { randomUUID } = require("node:crypto");
const { heal } = require("./match-stats.cjs");
const Kit = require("./loadouts.js");
const Walls = require("./walls.cjs");
const arena = require("./map.js");
const { STEP, unseen } = require("./motion.js");
const Hive = require("./hive.cjs");
const Lodestone = require("./lodestone.cjs");
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const curves = {
  soldier: [240, 660, 0.5],
  tesla: [220, 560, 0.53],
  enforcer: [180, 480, 0.264],
  flanker: [140, 360, 0.78],
  scout: [300, 500, 0.4],
  gunner: [220, 520, 0.6],
  // Tracker gains damage with distance instead of losing it.
  tracker: [200, 840, -0.20],
  hive: [220, 560, 0.5],
  sapper: [200, 400, 0.3],
  // Shotgun pellets lose damage quickly with distance.
  mirage: [180, 200, 0.45],
  juggernaut: [140, 190, 0.5],
};
function primaryDamage(base, travel, cls = "soldier", kind = "shell") {
  const [start, span, loss] = curves[cls] || curves.soldier;
  if (kind === "hesh" && loss > 0) return base;
  const range = kind === "fragment" ? 0.32 : 1;
  const amount = base * (1 - loss * clamp((travel / range - start) / span, 0, 1));
  // Preserve the fractional burst damage until armor is applied.
  return cls === "mountaineer" ? amount : Math.round(amount);
}
// "bonus" multiplies the damage, for a Mirage's Ambush and Opener.
const Latency = require("./latency.cjs");
const rewinds = new WeakMap();
function shoot(r, p, now, from = p, turret = false, bonus = 1, fadeShot = false) {
  const c = Kit.classes[p.classId],
    rocket = !turret && p.classId === "artillery";
  const a = from.angle,
    cos = Math.cos(a),
    sin = Math.sin(a);
  const offset = turret ? 0 : p.classId === "gunner" ? p.barrel * 12 : p.classId === "juggernaut" ? p.barrel * 9 : 0;
  const muzzle = turret ? 15 : rocket ? Kit.demo.rocket.muzzle : 60;
  const speed = turret
    ? 1350
    : c.bulletSpeed *
      (Kit.has(p, "velocity") ? 1.2 : 1) *
      (Kit.has(p, "draining") ? 1 + Kit.demo.draining.velocity : 1);
  const tracer = from === p && !turret && Kit.has(p, "tracer") && !(p.tracerAt > now);
  if (tracer) p.tracerAt = now + 7000;
  const amp = !turret && p.ampUntil > now ? p.capacitorAmp : 0;
  // Lodestone's rounds are red and blue in turn.
  if (!turret && p.classId === "lodestone") p.polarity = p.polarity === "red" ? "blue" : "red";
  const bounces = from === p && !turret && p.bounceReady,
    { ricochet } = Kit.demo;
  if (bounces) p.bounceReady = false;
  const marked = from === p && !turret && p.markUntil > now;
  if (marked) p.markUntil = 0;
  // A shotgun fires a fan of pellets that drop after a short flight.
  const pellets = !turret && Kit.demo.pellets[p.classId],
    count = pellets ? pellets.count : 1,
    fan = (i) => (pellets ? pellets.spread * (i / (count - 1) - 0.5) + (Math.random() - 0.5) * 0.03 : 0);
  for (let i = 0; i < count; i++) {
    const pa = a + fan(i),
      pcos = Math.cos(pa),
      psin = Math.sin(pa);
    r.bullets.push({
      id: randomUUID(),
      owner: p.id,
      classId: p.classId,
      x: from.x + cos * muzzle - sin * offset,
      y: from.y + sin * muzzle + cos * offset,
      muzzle: { x: from.x, y: from.y },
      angle: pa,
      travel: 0,
      vx: pcos * speed * (bounces ? ricochet.speed : 1),
      vy: psin * speed * (bounces ? ricochet.speed : 1),
      damage: Kit.damage(p) * (turret ? 0.3 : 1 + amp) * (bounces ? 1 + ricochet.bonus : 1) * bonus,
      kind: turret
        ? "turret"
        : rocket
          ? "rocket"
          : Kit.has(p, "hesh")
            ? "hesh"
            : "shell",
      shrapnel: !turret && Kit.has(p, "shrapnel"),
      born: now,
      // Sapper's rivets drop after a short flight, twice as far in its Bunker.
      life: bounces
        ? ricochet.time
        : pellets
          ? (1000 * pellets.range) / speed
        : !turret && p.classId === "sapper"
          ? (1000 * Kit.demo.rivet.range * (p.bunkerUntil > now ? Kit.demo.bunker.reach : 1)) / speed
          : 1800,
      // Counts bounces, and "turn" is where the last one happened.
      ...(fadeShot && { opener:true }),
      ...(marked && i === 0 && { marked: true }),
      ...(bounces && { bounces: 0, turn: null }),
      tracer,
      seeking: !turret && !rocket && p.seekingUntil > now,
      capacitor: amp > 0,
      breach: !turret && p.breachUntil > now,
      incendiary: !turret && p.classId === "gunner" && p.incendiaryUntil > now,
      pol: !turret && p.classId === "lodestone" ? p.polarity : undefined,
      pellet: !!pellets,
    });
    const b = r.bullets.at(-1);
    if (from === p && b.kind === "shell" && !b.breach && !b.seeking && !bounces) {
      const ms = Latency.lookback(p);
      if (ms >= 4) rewinds.set(b, ms);
    }
  }
}
// Gunner's Unnecessary Firepower minigun round.
function minigun(r, p, now) {
  const a = p.angle + (Math.random() - 0.5) * 0.075;
  r.bullets.push({
    id: randomUUID(),
    owner: p.id,
    classId: "gunner",
    x: p.x + Math.cos(p.angle) * 47,
    y: p.y + Math.sin(p.angle) * 47,
    muzzle: { x: p.x, y: p.y },
    angle: a,
    travel: 0,
    vx: Math.cos(a) * 1000,
    vy: Math.sin(a) * 1000,
    damage: 2,
    kind: "minigun",
    born: now,
    life: 1300,
    miniGun: true,
  });
}
// Living tanks on the other team. Nothing a tank does can hurt its own team.
function enemies(r, p) {
  return [...r.players.values()].filter((t) => t.alive && t.team !== p.team);
}
const nearest = (tanks, from) =>
  tanks.reduce(
    (best, t) =>
      !best ||
      Math.hypot(t.x - from.x, t.y - from.y) <
        Math.hypot(best.x - from.x, best.y - from.y)
        ? t
        : best,
    null,
  );
// Segment versus a circle, returning the first intersection as a fraction of the tick.
function intersect(x, y, dx, dy, obj, radius) {
  const length = Math.hypot(dx, dy);
  if (!length) return Infinity;
  const rx = obj.x - x,
    ry = obj.y - y;
  const along = (rx * dx + ry * dy) / length,
    lateral = (rx * dy - ry * dx) / length;
  if (Math.abs(lateral) > radius) return Infinity;
  const half = Math.sqrt(radius * radius - lateral * lateral);
  const t = Math.max(0, along - half) / length;
  return along + half >= 0 && t <= 1 ? t : Infinity;
}
const hostile = (r, f, p) => r.players.get(f.owner)?.team !== p.team;
function intercept(r, o, x, y, now, emit) {
  if (
    !o?.alive ||
    !Kit.has(o, "aps") ||
    o.cooldowns.aps > now ||
    Math.hypot(o.x - x, o.y - y) > 115 ||
    arena.hit(o.x, o.y, x, y)
  )
    return false;
  o.cooldowns.aps = now + 12000;
  emit(r, { type: "explosion", x, y, radius: 25 });
  return true;
}
function step(r, now, hit, emit) {
  const flying = r.bullets;
  r.bullets = [];
  for (const b of flying) {
    if (r.phase && r.phase !== "fight") break;
    const owner = r.players.get(b.owner);
    if (!owner?.alive || now - b.born >= b.life) continue;
    const foes = enemies(r, owner);
    const rocket = b.kind === "rocket",
      explosive = rocket || b.kind === "hesh" || b.breach;
    let speed = Math.hypot(b.vx, b.vy);
    if (rocket) speed = Math.min(852, speed + 13.2);
    const { seeking } = Kit.demo;
    if (b.seeking) {
      const [delta] = foes
        .filter(
          (foe) =>
            !unseen(foe, owner, r.fields, now) &&
            Math.hypot(foe.x - b.x, foe.y - b.y) < seeking.range,
        )
        .map((foe) => {
          const da = Math.atan2(foe.y - b.y, foe.x - b.x) - b.angle;
          return Math.atan2(Math.sin(da), Math.cos(da));
        })
        .filter((da) => Math.abs(da) < seeking.cone)
        .sort((x, y) => Math.abs(x) - Math.abs(y));
      if (delta !== undefined)
        b.angle += clamp(delta, -seeking.turn, seeking.turn);
    }
    b.vx = Math.cos(b.angle) * speed;
    b.vy = Math.sin(b.angle) * speed;
    const x = b.muzzle?.x ?? b.x,
      y = b.muzzle?.y ?? b.y;
    const distance = rocket
      ? Math.min(speed * STEP, Kit.demo.rocket.range - b.travel)
      : speed * STEP;
    const dx = b.x - x + Math.cos(b.angle) * distance,
      dy = b.y - y + Math.sin(b.angle) * distance;
    delete b.muzzle;
    const wall = arena.hit(x, y, x + dx, y + dy);
    let first = wall?.t ?? Infinity,
      target = null;
    const consider = (obj, radius, pos = obj) => {
      const t = intersect(x, y, dx, dy, pos, radius);
      if (t < first) {
        first = t;
        target = obj;
      }
    };
    // Fade out compensation over the first 150 ms of flight. Rockets,
    // splash, homing shots, autonomous fire and ricochets stay in real time.
    const ms = (rewinds.get(b) || 0) * Math.max(0, 1 - (now - b.born) / 150);
    for (const foe of foes) {
      const pos = ms ? Latency.position(foe, now, ms) : foe;
      // The Mule's hull is wider than a tank. Rounds hit it at its edge.
      consider(foe, foe.mule ? 60 : 37, pos !== foe && arena.hit(x, y, foe.x, foe.y) ? foe : pos);
    }
    for (const d of r.drones || []) consider(d, 18);
    for (const d of Hive.targets(r, owner)) consider(d, Hive.size(r, d, now));
    const yard = r.mode === "scrapyard" ? require("./yard.cjs").structures(r, owner) : [];
    for (const u of yard) consider(u, u.core ? 88 : 52);
    // Mines can't be shot: rounds pass over them.
    const t = Math.min(1, first);
    b.x = x + dx * t;
    b.y = y + dy * t;
    b.travel += distance * t;
    if (rocket && foes.some((foe) => intercept(r, foe, b.x, b.y, now, emit)))
      continue;
    // Active Protection also stops one gun round every 12s.
    if (target && ["shell", "hesh"].includes(b.kind) && foes.includes(target) && Kit.has(target, "aps") && (target.cooldowns.apsRound || 0) <= now) {
      target.cooldowns.apsRound = now + 12000;
      emit(r, { type: "explosion", x: b.x, y: b.y, radius: 18 });
      continue;
    }
    const surface = Number.isFinite(first);
    if (!surface && !(rocket && b.travel >= Kit.demo.rocket.range - 0.01)) {
      r.bullets.push(b);
      continue;
    }
    if (b.bounces !== undefined && wall && !target) {
      Walls.round(r, b, wall);
      if (wall.nx) b.angle = Math.PI - b.angle;
      else b.angle = -b.angle;
      // Just off the surface, so the next step doesn't touch it again.
      b.x += wall.nx * 0.5;
      b.y += wall.ny * 0.5;
      b.bounces++;
      b.turn = { x: b.x, y: b.y };
      r.bullets.push(b);
      continue;
    }
    const ping = b.tracer && target && target.mode !== "mine";
    if (ping) owner.ping = { x: target.x, y: target.y, until: now + 2500 };
    function damage(entity, amount, blast = false) {
      if (yard.includes(entity)) return require("./yard.cjs").strike(r, entity, amount);
      // Rivets tear through drones.
      if (owner.classId === "sapper" && !foes.includes(entity)) amount *= Kit.demo.rivet.deployables;
      if (entity.kind === "drone" || entity.kind === "decoy") return Hive.hurt(r, entity, amount, emit, now);
      if (foes.includes(entity)) {
        const foe = entity,
          { mark } = Kit.demo,
          gun = !["fragment", "turret", "minigun"].includes(b.kind),
          marked = b.marked && entity === target;
        // A rear hit travels in the direction the victim is looking.
        if (gun && !blast && owner.classId === "flanker" && Math.cos(b.angle - foe.angle) > 1e-6)
          amount *= 1 + Kit.demo.wing.rear;
        if (marked) amount += mark.damage * Kit.abilityPower(owner);
        // A weak spot from Advanced Plate Targeting, on the side facing this round.
        const { apt } = Kit.demo;
        if (gun && entity === target && foe.weakUntil > now && Math.cos(b.angle - foe.weakAngle) > Math.cos(apt.cone))
          amount *= 1 + apt.bonus;
        const dealt = hit(
          r,
          foe,
          amount,
          b.x,
          b.y,
          blast,
          { now, ability: b.miniGun, pen: Kit.penetration(owner, now), by: owner, incoming: !blast && ["shell", "minigun", "turret"].includes(b.kind) ? b.angle : undefined, ult: b.breach || b.miniGun },
        );
        if (dealt && b.opener) r.training?.signal("openerHit");
        if (dealt && marked) {
          require("./ability-items.cjs").contact(owner, foe, now, Math.min(dealt, mark.damage * Kit.abilityPower(owner)));
          owner.scan = { id: foe.id, life: foe.life, until: now + mark.time * Kit.duration(owner) };
          if (!foe.mule) {
            foe.snaredUntil = now + mark.snare * Kit.duration(owner);
            foe.dashTicks = 0;
            emit(r, { type: "snare", id: foe.id, x: foe.x, y: foe.y });
          }
        }
        if (dealt && owner.classId === "hive") owner.droneTarget = foe.id;
        if (dealt && b.pol) Lodestone.mark(foe, owner, b.pol, now);
        if (dealt && gun && Kit.has(owner, "draining"))
          heal(owner, owner, Math.round(dealt * Kit.demo.draining.share));
        if (dealt && b.shrapnel && b.travel <= Kit.demo.shrapnel.range)
          foe.shrapnelSlowUntil = now + Kit.demo.shrapnel.time;
        if (dealt && owner.frenzyUntil > now)
          heal(owner,owner,Math.round(dealt * Kit.lifesteal(owner)));
        if (dealt && b.incendiary) {
          foe.burnStacks = (foe.burnStacks || 0) + 1;
          foe.burnStackAt = now;
          const { hits, time } = Kit.demo.burn;
          if (foe.burnStacks >= hits) {
            foe.burnStacks = 0;
            // Hitting a burning tank extends the fire without skipping a tick.
            if (!(foe.burnUntil > now)) foe.burnTick = now;
            foe.burnUntil = now + time * Kit.duration(owner);
            foe.burnBy = owner.id;
            emit(r, { type: "ignite", id: foe.id, x: foe.x, y: foe.y });
          }
        }
        const direct = dealt && !["fragment", "turret"].includes(b.kind);
        if (direct && Kit.has(owner, "hermes")) {
          owner.hermesStacks =
            owner.hermesUntil > now ? owner.hermesStacks + 1 : 1;
          owner.hermesUntil = now + Kit.demo.hermes.time;
        }
        if (direct && gun && entity === target && Kit.has(owner, "apt")) {
          if (owner.plateTarget !== foe.id || owner.plateLife !== foe.life ||
              Math.cos(owner.plateAngle - b.angle) <= Math.cos(Kit.demo.apt.cone)) {
            owner.plateHits = 0;
          }
          if (!owner.plateHits) {
            owner.plateTarget = foe.id;
            owner.plateLife = foe.life;
            owner.plateAngle = b.angle;
          }
          owner.plateHits++;
          if (
            owner.plateHits >=
            Math.max(2, Math.round(900 / Kit.classes[owner.classId].fireRate))
          ) {
            owner.plateHits = 0;
            foe.weakUntil = now + Kit.demo.apt.time;
            foe.weakAngle = b.angle;
            emit(r, { type: "weak", id: foe.id, x: foe.x, y: foe.y, angle: b.angle });
          }
        }
      } else {
        entity.hp -= amount;
        if (entity.hp <= 0) {
          if (entity.mode === "mine")
            r.fields = r.fields.filter((f) => f !== entity);
          else {
            r.drones = r.drones.filter((d) => d !== entity);
            owner.credits += 1;
          }
        }
      }
    }
    const atWall = wall && !target;
    const amount = primaryDamage(
      b.damage,
      b.travel,
      b.classId,
      b.kind,
    );
    if (explosive) {
      const radius = rocket ? Kit.demo.rocket.radius : b.breach ? 80 : 64;
      for (const obj of [
        ...foes,
        ...(r.drones || []),
        ...Hive.targets(r, owner),
      ]) {
        const d = Math.max(
          0,
          Math.hypot(b.x - obj.x, b.y - obj.y) - (foes.includes(obj) ? 30 : 16),
        );
        const blocked =
          obj !== target &&
          arena.hit(
            b.x - (wall && !target ? Math.cos(b.angle) * 0.1 : 0),
            b.y - (wall && !target ? Math.sin(b.angle) * 0.1 : 0),
            obj.x,
            obj.y,
          );
        // HESH reaches through cover up to "thin" thick, at "through" strength.
        const { thin, through } = Kit.demo.heshBlast,
          past = blocked && b.kind === "hesh" && {
            x: b.x + Math.cos(b.angle) * thin,
            y: b.y + Math.sin(b.angle) * thin,
          },
          seeps = past && arena.clear(past.x, past.y, 1) && !arena.hit(past.x, past.y, obj.x, obj.y);
        if (d > radius || (blocked && !seeps)) continue;
        const direct = obj === target;
        const n = rocket
          ? direct
            ? b.damage
            : (b.damage * (58 - (40 * d) / radius)) / 74
          : amount *
            (b.breach ? 1.3 : 1.13) *
            (direct ? 1 : 0.75 * (1 - d / radius)) *
            (blocked ? Kit.demo.heshBlast.through : 1);
        if (n > 0) damage(obj, n, true);
      }
      // After the damage above, so a wall still shields whoever is behind it.
      Walls.round(r, b, atWall && wall);
      emit(r, { type: "explosion", x: b.x, y: b.y, radius });
      continue;
    }
    if (
      foes.includes(target) &&
      target.shieldUntil > now &&
      Math.cos(target.angle - b.angle - Math.PI) > Kit.shieldCos(target)
    )
      continue;
    if (target) damage(target, amount);
    if (atWall) Walls.round(r, b, wall);
    // Rounds never ricochet: they stop at the first tank or wall they touch.
  }
}
module.exports = {
  shoot,
  minigun,
  step,
  intercept,
  primaryDamage,
  enemies,
  nearest,
};
