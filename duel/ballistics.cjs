const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const { STEP } = require("./motion.js");
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const curves = {
  soldier: [240, 660, 0.5],
  tesla: [220, 560, 0.53],
  enforcer: [180, 480, 0.66],
  flanker: [140, 360, 0.78],
  scout: [380, 650, 0.16],
  gunner: [290, 650, 0.43],
};
function primaryDamage(base, travel, cls = "soldier", kind = "shell") {
  const [start, span, loss] = curves[cls] || curves.soldier;
  const range = kind === "fragment" ? 0.32 : kind === "hesh" ? 0.8 : 1;
  return Math.round(
    base * (1 - loss * clamp((travel / range - start) / span, 0, 1)),
  );
}
function shoot(r, p, now, from = p, turret = false) {
  const c = Kit.classes[p.classId],
    rocket = !turret && p.classId === "artillery";
  const a = from.angle,
    cos = Math.cos(a),
    sin = Math.sin(a);
  const offset = !turret && p.classId === "gunner" ? p.barrel * 12 : 0;
  const muzzle = turret ? 15 : rocket ? Kit.demo.rocket.muzzle : 60;
  const speed = turret
    ? 1350
    : c.bulletSpeed * (Kit.has(p, "velocity") ? 1.11 : 1);
  const tracer = !turret && Kit.has(p, "tracer") && !(p.tracerAt > now);
  if (tracer) p.tracerAt = now + 7000;
  r.bullets.push({
    id: randomUUID(),
    owner: p.id,
    classId: p.classId,
    x: from.x + cos * muzzle - sin * offset,
    y: from.y + sin * muzzle + cos * offset,
    muzzle: { x: from.x, y: from.y },
    angle: a,
    travel: 0,
    vx: cos * speed,
    vy: sin * speed,
    damage: Kit.damage(p) * (turret ? 0.3 : 1),
    kind: turret
      ? "turret"
      : rocket
        ? "rocket"
        : Kit.has(p, "hesh")
          ? "hesh"
          : Kit.has(p, "shrapnel")
            ? "shrapnel"
            : "shell",
    born: now,
    life: 1800,
    tracer,
    seeking: !turret && !rocket && p.seekingUntil > now,
    capacitor: !turret && p.classId === "tesla" && p.capacitorUntil > now,
    breach: !turret && p.breachUntil > now,
    deadeye: !turret && p.deadeyeUntil > now,
    incendiary: !turret && p.classId === "gunner" && p.incendiaryUntil > now,
  });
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
    vx: Math.cos(a) * 912,
    vy: Math.sin(a) * 912,
    damage: 2,
    kind: "minigun",
    born: now,
    life: 1300,
    miniGun: true,
  });
}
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
    const foe = [...r.players.values()].find((p) => p !== owner && p.alive);
    const rocket = b.kind === "rocket",
      explosive = rocket || b.kind === "hesh" || b.breach;
    let speed = Math.hypot(b.vx, b.vy);
    if (rocket) speed = Math.min(852, speed + 13.2);
    if (b.seeking && foe && Math.hypot(foe.x - b.x, foe.y - b.y) < 650) {
      const da = Math.atan2(foe.y - b.y, foe.x - b.x) - b.angle;
      const delta = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(delta) < 0.24) b.angle += clamp(delta, -0.048, 0.048);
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
    const consider = (obj, radius) => {
      const t = intersect(x, y, dx, dy, obj, radius);
      if (t < first) {
        first = t;
        target = obj;
      }
    };
    if (foe) consider(foe, 37);
    for (const d of r.drones || []) consider(d, 18);
    for (const f of r.fields)
      if (f.mode === "mine" && f.owner !== owner.id && f.end > now)
        consider(f, 16);
    const t = Math.min(1, first);
    b.x = x + dx * t;
    b.y = y + dy * t;
    b.travel += distance * t;
    if (rocket && intercept(r, foe, b.x, b.y, now, emit)) continue;
    const surface = Number.isFinite(first);
    if (!surface && !(rocket && b.travel >= Kit.demo.rocket.range - 0.01)) {
      r.bullets.push(b);
      continue;
    }
    const ping = b.tracer && target && target.mode !== "mine";
    if (ping) owner.ping = { x: target.x, y: target.y, until: now + 2500 };
    function damage(entity, amount, blast = false) {
      if (entity === foe) {
        const armor = b.deadeye ? 0 : Kit.armor(foe) * (1 - Kit.pen(owner));
        const dealt = hit(
          r,
          foe,
          amount * (1 - armor),
          b.x,
          b.y,
          blast,
        );
        if (dealt && owner.frenzyUntil > now)
          owner.hp = Math.min(owner.maxHp, owner.hp + Math.round(dealt * 0.25));
        if (dealt && b.incendiary) {
          foe.burnStacks = (foe.burnStacks || 0) + 1;
          if (foe.burnStacks >= 8) {
            foe.burnStacks = 0;
            foe.burnUntil = now + 4000;
            foe.burnTick = now;
            emit(r, { type: "ignite", id: foe.id, x: foe.x, y: foe.y });
          }
        }
        if (
          dealt &&
          Kit.has(owner, "apt") &&
          !["fragment", "turret"].includes(b.kind)
        ) {
          owner.plateHits = (owner.plateHits || 0) + 1;
          if (
            owner.plateHits >=
            Math.max(2, Math.round(900 / Kit.classes[owner.classId].fireRate))
          ) {
            owner.plateHits = 0;
            foe.plateSlowUntil = now + 2000;
          }
        }
      } else {
        entity.hp -= amount;
        if (entity.hp <= 0) {
          if (entity.mode === "mine")
            r.fields = r.fields.filter((f) => f !== entity);
          else {
            r.drones = r.drones.filter((d) => d !== entity);
            owner.credits++;
          }
        }
      }
    }
    const amount = primaryDamage(
      (b.damage + (b.capacitor ? 4 : 0)) * (b.deadeye ? 1.45 : 1),
      b.travel,
      b.classId,
      b.kind,
    );
    if (explosive) {
      const radius = rocket ? Kit.demo.rocket.radius : b.breach ? 80 : 64;
      for (const obj of [
        foe,
        ...(r.drones || []),
        ...r.fields.filter((f) => f.mode === "mine" && f.owner !== b.owner),
      ].filter(Boolean)) {
        const d = Math.max(
          0,
          Math.hypot(b.x - obj.x, b.y - obj.y) - (obj === foe ? 30 : 16),
        );
        if (
          d > radius ||
          (obj !== target &&
            arena.hit(
              b.x - (wall && !target ? Math.cos(b.angle) * 0.1 : 0),
              b.y - (wall && !target ? Math.sin(b.angle) * 0.1 : 0),
              obj.x,
              obj.y,
            ))
        )
          continue;
        const direct = obj === target;
        const n = rocket
          ? direct
            ? b.damage
            : (b.damage * (58 - (40 * d) / radius)) / 74
          : amount *
            (b.breach ? 1.3 : 1.12) *
            (direct ? 1 : 0.75 * (1 - d / radius));
        if (n > 0) damage(obj, n, true);
      }
      emit(r, { type: "explosion", x: b.x, y: b.y, radius });
      continue;
    }
    if (
      target === foe &&
      foe &&
      foe.shieldUntil > now &&
      Math.cos(foe.angle - b.angle - Math.PI) > 0.4
    )
      continue;
    if (target) damage(target, amount);
    if (target === foe && b.capacitor && b.kind === "shell" && !b.banked) {
      b.vx *= -1;
      b.vy *= -1;
      b.angle = Math.atan2(b.vy, b.vx);
      b.x += b.vx * STEP * 2;
      b.y += b.vy * STEP * 2;
      b.banked = true;
      r.bullets.push(b);
    } else if (b.kind === "shrapnel") {
      const spread = wall && !target ? Math.atan2(wall.ny, wall.nx) : b.angle;
      for (const offset of [-0.44, 0, 0.44]) {
        const angle = spread + offset,
          c = Math.cos(angle),
          s = Math.sin(angle);
        r.bullets.push({
          ...b,
          id: randomUUID(),
          kind: "fragment",
          angle,
          x: b.x + c * 2,
          y: b.y + s * 2,
          vx: c * 960,
          vy: s * 960,
          damage: b.damage * 0.23,
          travel: 0,
          life: 180,
          born: now,
          tracer: false,
          seeking: false,
          banked: true,
        });
      }
    } else if (!target && wall && !b.banked && b.kind === "shell") {
      if (wall.nx) b.vx *= -1;
      if (wall.ny) b.vy *= -1;
      b.angle = Math.atan2(b.vy, b.vx);
      b.x += wall.nx * 0.15;
      b.y += wall.ny * 0.15;
      b.banked = true;
      r.bullets.push(b);
    }
  }
}
module.exports = { shoot, minigun, step, intercept, primaryDamage };
