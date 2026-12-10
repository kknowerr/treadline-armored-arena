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
    if (distance(charge, other) < 150) hit(r, other, 115);
    emit(r, { type: "explosion", ...{ x: charge.x, y: charge.y } });
    r.fields.splice(r.fields.indexOf(charge), 1);
    return;
  }
  if ((p.cooldowns[m.type] || 0) > now) return;
  p.cooldowns[m.type] = now + spec[2];
  switch (m.type) {
    case "melee":
      if (
        distance(p, other) < 145 &&
        Math.cos(Math.atan2(other.y - p.y, other.x - p.x) - p.angle) > 0.15
      )
        hit(r, other, 105);
      break;
    case "frenzy":
      p.frenzyUntil = now + 5000;
      break;
    case "oil":
      p.rushUntil = now + 2200;
      p.oilStamp = 0;
      break;
    case "hop":
      p.airUntil = now + 800;
      p.landing = true;
      break;
    case "rail":
      r.bullets.push({
        id: randomUUID(),
        owner: p.id,
        classId: p.classId,
        kind: "rail",
        x: p.x,
        y: p.y,
        angle: p.angle,
        vx: 1400 * Math.cos(p.angle),
        vy: 1400 * Math.sin(p.angle),
        travel: 0,
        damage: 125,
        born: now,
        life: 1100,
      });
      break;
    case "mine":
      zone(r, p, "mine", 130, 10000, now, 175);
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
      const x = p.x,
        y = p.y;
      for (let d = 16; d <= 240; d += 16) {
        const nx = Math.max(30, Math.min(4970, x + d * Math.cos(p.angle))),
          ny = Math.max(30, Math.min(4970, y + d * Math.sin(p.angle)));
        if (Math.hypot(nx - other.x, ny - other.y) < 60) break;
        p.x = nx;
        p.y = ny;
      }
      break;
    }
    case "bulwark":
      p.shieldUntil = now + 2600;
      break;
    case "station":
      zone(r, p, "station", 145, 5000, now);
      break;
  }
  emit(r, {
    type: "ability",
    name: m.type,
    id: p.id,
    x: p.x,
    y: p.y,
    angle: p.angle,
  });
}
function stepPlayer(r, p, now, hit, emit) {
  if (p.rushUntil > now && now >= p.oilStamp) {
    zone(r, p, "oil", 52, 2000, now, -28);
    p.oilStamp = now + 160;
  }
  if (p.landing && now >= p.airUntil) {
    p.landing = false;
    const other = [...r.players.values()].find((o) => o !== p);
    if (other && distance(p, other) < 140) hit(r, other, 85);
    emit(r, { type: "explosion", x: p.x, y: p.y, radius: 140 });
  }
}
function stepField(r, f, p, o, now, hit) {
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
    if (f.mode === "mine" && now - f.born > 450) {
      o.slowUntil = now + 2100;
      hit(r, o, 50);
      f.end = now;
    }
  }
}
module.exports = { use, stepPlayer, stepField };
