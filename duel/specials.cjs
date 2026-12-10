const arena = require("./map.js");
const Ballistics = require("./ballistics.cjs");
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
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
    charge.end = now;
    if (distance(charge, other) < 150) hit(r, other, 115,charge.x,charge.y,true);
    emit(r, { type: "explosion", ...{ x: charge.x, y: charge.y } });
    r.fields.splice(r.fields.indexOf(charge), 1);
    return;
  }
  if (m.type === "hammer" && !p.hammerReadied) {
    if ((p.cooldowns.hammer || 0) <= now) {
      p.hammerReadied = true;
      p.hammerReadyAt = now + 280;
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
      p.blitzAngle = p.angle;
      p.blitzHit = false;
      p.dashTicks = 0;
      break;
    case "oil":
      p.rushUntil = now + 2200;
      p.oilStamp = 0;
      break;
    case "hop":
      p.takeoff = { x: p.x, y: p.y };
      p.airUntil = now + 800;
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
      p.siegeQueue = [];
      p.lastMortar = 0;
      p.dashTicks = 0;
      // The demo starts this cooldown after undeploying.
      p.cooldowns.siege = 0;
      break;
    case "charge":
      zone(
        r,
        p,
        "charge",
        150,
        14000,
        now,
        Math.min(390, Number.isFinite(m.range) ? Math.max(0, m.range) : 350),
      );
      break;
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
  });
}
// Artillery picks targets on the arena map. Shots fire in order once deployed.
function queueStrike(p, m, now) {
  if (
    !p.siegeReadyAt ||
    now >= p.siegeEnd ||
    p.siegeQueue.length >= p.siegeRounds ||
    !Number.isFinite(m.x) ||
    !Number.isFinite(m.y)
  )
    return;
  const { x, y, w, h } = arena.bounds;
  p.siegeQueue.push({
    x: Math.max(x, Math.min(x + w, m.x)),
    y: Math.max(y, Math.min(y + h, m.y)),
  });
}
function packUp(p, now) {
  p.siegeQueue = [];
  p.siegeEnd = Math.min(p.siegeEnd, now);
}
function stepSiege(r, p, now) {
  const spec = Kit.demo.orbital;
  if (
    p.siegeQueue.length &&
    now >= p.siegeReadyAt &&
    now - p.lastMortar >= spec.spacing &&
    !(p.stunnedUntil > now)
  ) {
    Object.assign(
      zone(r, p, "orbital", spec.radius, 900, now),
      p.siegeQueue.shift(),
    );
    p.lastMortar = now;
    if (--p.siegeRounds === 0) p.siegeEnd = now + 900 + 760;
  }
  if (now >= p.siegeEnd && !p.siegeQueue.length) {
    p.siegeEnd = p.siegeReadyAt = p.siegeRounds = 0;
    p.cooldowns.siege = now + Kit.ultCooldown(p, 26000);
  }
}

function stepPlayer(r, p, now, hit, emit) {
  const other = [...r.players.values()].find((o) => o !== p);
  if (p.railAt) {
    const spec = Kit.demo.rail;
    if (p.stunnedUntil > now) p.railAt = 0;
    else if (now < p.railAt - spec.lock) p.railAngle = p.angle;
    else if (now >= p.railAt) {
      p.railAt = 0;
      const dx = other.x - p.x,
        dy = other.y - p.y,
        cos = Math.cos(p.railAngle),
        sin = Math.sin(p.railAngle);
      const along = dx * cos + dy * sin;
      emit(r, {
        type: "rail",
        id: p.id,
        x: p.x,
        y: p.y,
        angle: p.railAngle,
      });
      // The beam ignores cover, armor and falloff.
      if (
        other.alive &&
        along > 0 &&
        along <= spec.range &&
        Math.abs(dy * cos - dx * sin) <= 30 + spec.width / 2
      )
        hit(r, other, spec.damage);
    }
  }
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
      speed: 450,
      guided: true,
      mini: true,
      muzzle: { x: p.x, y: p.y },
      x: p.x + Math.cos(p.angle) * 45 - Math.sin(p.angle) * offset,
      y: p.y + Math.sin(p.angle) * 45 + Math.cos(p.angle) * offset,
      born: now,
      travel: 0,
    });
    p.volleyAt += 105;
    p.volleyRounds--;
  }
  if (p.siegeReadyAt) stepSiege(r, p, now);
  if (p.rushUntil > now && now >= p.oilStamp) {
    zone(r, p, "oil", 52, 2000, now, -28);
    p.oilStamp = now + 160;
  }
  if (p.landing && now >= p.airUntil) {
    p.landing = false;
    if (!arena.clear(p.x, p.y)) Object.assign(p, p.takeoff);
    p.takeoff = null;
    if (other && distance(p, other) < 140) hit(r, other, 85);
    emit(r, { type: "explosion", x: p.x, y: p.y, radius: 140 });
  }
}
function stepField(r, f, p, o, now, hit) {
  if (f.mode === "gatling") {
    if (distance(f, o) <= f.radius && !arena.hit(f.x, f.y, o.x, o.y)) {
      f.angle = Math.atan2(o.y - f.y, o.x - f.x);
      if (now - f.lastTick >= 180) {
        Ballistics.shoot(r, p, now, f, true);
        f.lastTick = now;
      }
    }
    return;
  }
  if (f.mode === "firestorm") {
    if (distance(f, o) <= f.radius + 25 && now - f.lastTick >= 400) {
      hit(r, o, 19);
      f.lastTick = now;
    }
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
        hit(r, o, 6);
        o.oilHit = now;
      }
    }
    if (
      f.mode === "mine" &&
      now - f.born >= 650 &&
      distance(f, o) <= Kit.demo.mine.trigger + 30
    ) {
      hit(r, o, 82, f.x, f.y, true);
      f.end = now;
    }
  }
}
module.exports = { zone, use, stepPlayer, stepField, queueStrike, packUp };
