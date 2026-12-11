const arena = require("./map.js");
const Ballistics = require("./ballistics.cjs");
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const { startHop, unseen, blitzClear, blitzLocks } = require("./motion.js");
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function zone(r, p, mode, radius, duration, now, reach = 0) {
  const x = Math.max(30, Math.min(4970, p.x + reach * Math.cos(p.angle))),
    y = Math.max(30, Math.min(4970, p.y + reach * Math.sin(p.angle)));
  const f = {
    id: randomUUID(),
    owner: p.id,
    mode,
    ...(mode === "mine" ? { hp: 25 } : {}),
    radius,
    born: now,
    end: now + duration,
    x,
    y,
    lastTick: 0,
  };
  r.fields.push(f);
  return f;
}
function use(r, p, m, now, hit, emit) {
  const spec = Object.values(Kit.classes[p.classId].abilities).find(
    (a) => a[1] === m.type && a[2],
  );
  if (!spec) return;
  const other = [...r.players.values()].find((o) => o !== p);
  const charge = r.fields.find((f) => f.owner === p.id && f.mode === "charge");
  if (m.type === "charge" && charge) {
    // The second press lights the fuse. stepField sets it off.
    if (charge.boomAt) return;
    charge.boomAt = now + Kit.demo.charge.fuse;
    charge.end = charge.boomAt + 1000;
    return;
  }
  if (m.type === "hammer" && !p.hammerReadied) {
    if ((p.cooldowns.hammer || 0) <= now) {
      p.hammerReadied = true;
      p.hammerReadyAt = now + Kit.demo.hammer.prep;
    }
    return;
  }
  if (m.type === "hammer" && now < p.hammerReadyAt) return;
  if (p.blitzEnd > now || p.stunnedUntil > now) return;
  if ((p.siegeReadyAt || p.volleyEnd > now) && p.classId === "artillery")
    return;
  if ((p.cooldowns[m.type] || 0) > now) return;
  p.cooldowns[m.type] =
    now +
    (["blitz", "firepower"].includes(m.type)
      ? Kit.ultCooldown(p, spec[2])
      : spec[2]);
  const from = { x: p.x, y: p.y };
  switch (m.type) {
    case "hammer": {
      const empowered = p.hammerEmpowered;
      p.hammerReadied = p.hammerEmpowered = false;
      p.hammerSwingUntil = now + 295;
      p.hammerHitAt = now + 18;
      p.hammerAngle = p.angle;
      p.hammerSwingEmpowered = empowered;
      break;
    }
    case "frenzy":
      p.frenzyUntil = now + 4000;
      break;
    case "blitz":
      p.blitzStart = now + Kit.demo.blitz.channel;
      p.blitzEnd = p.blitzStart + Kit.demo.blitz.time;
      p.blitzLock = blitzLocks(p, other, r.fields, now);
      p.blitzAngle = p.blitzLock
        ? Math.atan2(other.y - p.y, other.x - p.x)
        : p.angle;
      p.blitzHit = false;
      p.dashTicks = 0;
      break;
    case "oil":
      p.rushUntil = now + 2200;
      p.oilStamp = 0;
      break;
    case "hop":
      startHop(
        p,
        Number.isFinite(m.x) ? m.x : p.x + Kit.demo.hop.range * Math.cos(p.angle),
        Number.isFinite(m.y) ? m.y : p.y + Kit.demo.hop.range * Math.sin(p.angle),
        other,
      );
      p.airUntil = now + (p.hopTicks * 1000) / 60;
      p.landing = true;
      break;
    case "mine": {
      const mines = r.fields.filter(
        (f) => f.owner === p.id && f.mode === "mine",
      );
      if (mines.length >= 3) r.fields.splice(r.fields.indexOf(mines[0]), 1);
      zone(r, p, "mine", Kit.demo.mine.radius, Infinity, now);
      break;
    }
    case "volley":
      p.volleyAt = now + 760;
      p.volleyRounds = 4;
      p.volleyEnd = p.volleyAt + 4 * 105 + 300;
      break;
    case "siege":
      p.siegeReadyAt = now + Kit.demo.orbital.deploy;
      p.siegeEnd = p.siegeReadyAt + Kit.demo.orbital.window;
      p.siegeRounds = Kit.demo.orbital.rounds;
      p.lastMortar = 0;
      p.dashTicks = 0;
      // The demo starts this cooldown after undeploying.
      p.cooldowns.siege = 0;
      break;
    case "charge": {
      const { range, radius } = Kit.demo.charge;
      const placed = zone(
        r,
        p,
        "charge",
        radius,
        14000,
        now,
        Math.min(range, Number.isFinite(m.range) ? Math.max(0, m.range) : 350),
      );
      if (other.alive && distance(placed, other) < radius)
        Object.assign(placed, { stuck: other.id, x: other.x, y: other.y });
      break;
    }
    case "blink": {
      // Land on the farthest open spot in range, passing through cover.
      for (let d = 240; d >= 8; d -= 8) {
        const x = p.x + d * Math.cos(p.angle),
          y = p.y + d * Math.sin(p.angle);
        if (!arena.clear(x, y) || Math.hypot(x - other.x, y - other.y) < 60)
          continue;
        p.x = x;
        p.y = y;
        break;
      }
      p.dashTicks = 0;
      break;
    }
    case "incendiary":
      p.incendiaryUntil = now + 5200;
      break;
    case "firepower":
      p.firepowerStart = now;
      p.firepowerUntil = now + 6500;
      p.miniSpin = 0;
      p.miniLastShot = now;
      break;
    case "station":
      zone(r, p, "station", 145, 5000, now);
      break;
  }
  emit(r, {
    type: "ability",
    name: m.type,
    empowered: m.type === "hammer" && p.hammerSwingEmpowered,
    id: p.id,
    x: p.x,
    y: p.y,
    angle: p.angle,
    ...(m.type === "blink" && { from }),
  });
}
// Artillery picks targets from a view of the whole arena. Placed shots land on
// their own schedule, so the tank is free as soon as it packs up.
function queueStrike(r, p, m, now) {
  if (
    !p.siegeReadyAt ||
    now >= p.siegeEnd ||
    !Number.isFinite(m.x) ||
    !Number.isFinite(m.y)
  )
    return;
  const spec = Kit.demo.orbital,
    { x, y, w, h } = arena.bounds,
    at = Math.max(now, p.siegeReadyAt, p.lastMortar + spec.spacing);
  Object.assign(zone(r, p, "orbital", spec.radius, spec.impact, at), {
    x: Math.max(x, Math.min(x + w, m.x)),
    y: Math.max(y, Math.min(y + h, m.y)),
  });
  p.lastMortar = at;
  if (--p.siegeRounds === 0) packUp(p, now);
}
function packUp(p, now) {
  p.siegeEnd = p.siegeReadyAt = p.siegeRounds = 0;
  p.cooldowns.siege = now + Kit.ultCooldown(p, Kit.ultimates.artillery[2]);
}
// The beam is instant and ignores cover, armor and falloff.
function fireRail(r, p, other, hit, emit) {
  const spec = Kit.demo.rail,
    dx = other.x - p.x,
    dy = other.y - p.y,
    cos = Math.cos(p.angle),
    sin = Math.sin(p.angle),
    along = dx * cos + dy * sin;
  emit(r, { type: "rail", id: p.id, x: p.x, y: p.y, angle: p.angle });
  if (
    other.alive &&
    along > 0 &&
    along <= spec.range &&
    Math.abs(dy * cos - dx * sin) <= 30 + spec.width / 2
  )
    hit(r, other, spec.damage, other.x, other.y, false, { pierce: true });
}

// Flashover lights every oil spot this tank has on the map, and any it lays
// while the speed boost lasts.
function ignite(f, now) {
  f.burning = now;
  f.end = now + Kit.demo.oil.burnTime;
}
function igniteOil(r, p, now) {
  p.flameUntil = now + 2000;
  zone(r, p, "oil", Kit.demo.oil.radius, 2000, now);
  for (const f of r.fields)
    if (f.mode === "oil" && f.owner === p.id) ignite(f, now);
}

function stepPlayer(r, p, now, hit, emit) {
  const other = [...r.players.values()].find((o) => o !== p);
  if (p.hammerHitAt && now >= p.hammerHitAt) {
    p.hammerHitAt = 0;
    const empowered = p.hammerSwingEmpowered;
    const spec = Kit.demo.hammer;
    const angle = Math.atan2(other.y - p.y, other.x - p.x) - p.hammerAngle;
    if (
      distance(p, other) <= spec.reach * (empowered ? 2 : 1) + 30 &&
      Math.cos(angle) >= Math.cos(spec.halfAngle)
    ) {
      hit(r, other, 70);
      other.stunnedUntil = now + (empowered ? 1400 : 800);
      other.dashTicks = 0;
    }
  }
  if (p.blitzEnd) {
    const spec = Kit.demo.blitz;
    if (now >= p.blitzEnd) {
      p.blitzStart = p.blitzEnd = 0;
      p.hammerEmpowered = true;
    } else {
      if (p.blitzLock && !p.blitzHit && blitzClear(p, other, r.fields, now)) {
        const aim = Math.atan2(other.y - p.y, other.x - p.x) - p.blitzAngle,
          off = Math.atan2(Math.sin(aim), Math.cos(aim)),
          most = now < p.blitzStart ? Math.PI : spec.turn;
        p.blitzAngle += Math.max(-most, Math.min(most, off));
      }
      p.angle = p.bodyAngle = p.blitzAngle;
      if (now >= p.blitzStart) {
        const step = (spec.range * 1000) / spec.time / 60;
        arena.slide(
          p,
          p.x + step * Math.cos(p.blitzAngle),
          p.y + step * Math.sin(p.blitzAngle),
        );
        if (!p.blitzHit && distance(p, other) <= 68) {
          p.blitzHit = true;
          hit(r, other, 125);
        }
      }
    }
  }
  if (p.volleyRounds && now >= p.volleyAt) {
    const offset = (2.5 - p.volleyRounds) * 7;
    r.missiles.push({
      id: randomUUID(),
      owner: p.id,
      angle: p.angle,
      speed: Kit.demo.miniMissile.speed,
      mini: true,
      muzzle: { x: p.x, y: p.y },
      x: p.x + Math.cos(p.angle) * 45 - Math.sin(p.angle) * offset,
      y: p.y + Math.sin(p.angle) * 45 + Math.cos(p.angle) * offset,
      born: now,
    });
    p.volleyAt += 105;
    p.volleyRounds--;
  }
  if (p.siegeReadyAt && now >= p.siegeEnd) packUp(p, now);
  if (p.rushUntil > now && now >= p.oilStamp) {
    const spot = zone(r, p, "oil", Kit.demo.oil.radius, 2000, now, -28);
    if (p.flameUntil > now) ignite(spot, now);
    p.oilStamp = now + 160;
  }
  if (p.landing && !p.hopTicks) {
    const { radius, damage } = Kit.demo.hop;
    p.landing = false;
    if (other && distance(p, other) < radius) hit(r, other, damage);
    emit(r, { type: "explosion", x: p.x, y: p.y, radius });
  }
}
function stepField(r, f, p, o, now, hit, emit) {
  if (f.mode === "gatling") {
    if (
      distance(f, o) <= f.radius &&
      !unseen(o, p, r.fields, now) &&
      !arena.hit(f.x, f.y, o.x, o.y)
    ) {
      f.angle = Math.atan2(o.y - f.y, o.x - f.x);
      if (now - f.lastTick >= 180) {
        Ballistics.shoot(r, p, now, f, true);
        f.lastTick = now;
      }
    }
    return;
  }
  if (f.mode === "charge") {
    if (f.stuck === o.id) Object.assign(f, { x: o.x, y: o.y });
    if (!f.boomAt || now < f.boomAt) return;
    const { radius, damage } = Kit.demo.charge;
    if (distance(f, o) < radius) hit(r, o, damage, f.x, f.y, true);
    emit(r, { type: "explosion", x: f.x, y: f.y, radius });
    f.end = now;
    f.boomAt = Infinity;
    return;
  }
  if (f.mode === "station") {
    if (distance(f, p) <= f.radius) {
      p.stationBuff = now + 80;
      if (now - f.lastTick >= 250) {
        p.hp = Math.min(p.maxHp, p.hp + 6);
        f.lastTick = now;
      }
    }
  } else if (o.airUntil <= now && distance(f, o) <= f.radius + 20) {
    if (f.mode === "oil") {
      o.slowUntil = now + 220;
      if (now - (o.oilHit || 0) >= 250) {
        hit(r, o, f.burning ? Kit.demo.oil.burnDamage : Kit.demo.oil.damage);
        o.oilHit = now;
      }
    }
    if (
      f.mode === "mine" &&
      now - f.born >= 650 &&
      distance(f, o) <= Kit.demo.mine.trigger + 30
    ) {
      hit(r, o, 82, f.x, f.y, true);
      emit(r, { type: "explosion", x: f.x, y: f.y, radius: f.radius });
      f.end = now;
    }
  }
}
module.exports = { zone, use, stepPlayer, stepField, queueStrike, packUp, fireRail, igniteOil };
