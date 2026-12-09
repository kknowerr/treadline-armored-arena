const crypto = require("node:crypto");
const { move, STEP } = require("./motion.js");
const RESPAWN_MS = 5000,
  SPAWN_PROTECTION_MS = 1200;
const CLASS = {
  soldier: { hp: 500, speed: 240, fireRate: 210, damage: 18, bulletSpeed: 600 },
  tesla: { hp: 500, speed: 240, fireRate: 115, damage: 9, bulletSpeed: 780 },
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const broadcast = (r, o) => {
  const msg = JSON.stringify(o);
  for (const p of r.players.values())
    if (p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(msg);
};
function roomCode() {
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}
function playerPublic(p) {
  return {
    id: p.id,
    classId: p.classId,
    x: p.x,
    y: p.y,
    angle: p.angle,
    bodyAngle: p.bodyAngle,
    trackTravel: p.trackTravel || 0,
    hp: p.hp,
    maxHp: p.maxHp,
    alive: p.alive,
    respawnAt: p.respawnAt,
    spawnProtectedUntil: p.spawnProtectedUntil,
    guided: p.guided,
    shieldUntil: p.shieldUntil,
    capacitorUntil: p.capacitorUntil,
    breakdownUntil: p.breakdownUntil,
    grenadeMode: p.grenadeMode,
    grenadeCharges: p.grenadeCharges,
    grenadeRechargeAt: p.grenadeRechargeAt,
    lastMissile: p.lastMissile,
    life: p.life,
    lastProcessedInput: p.lastProcessedInput,
  };
}
function snapshot(r) {
  broadcast(r, {
    type: "state",
    serverTime: Date.now(),
    seq: ++r.snapshotSeq,
    started: r.started,
    players: [...r.players.values()].map(playerPublic),
    bullets: r.bullets,
    missiles: r.missiles,
    grenades: r.grenades,
    fields: r.fields,
  });
}
function makePlayer(ws, classId, slot) {
  const c = CLASS[classId],
    x = 2500 + (slot ? 350 : -350),
    a = slot ? Math.PI : 0;
  return {
    id: crypto.randomUUID(),
    token: crypto.randomUUID(),
    queue: [],
    life: 1,
    ws,
    classId,
    x,
    y: 2500,
    spawnX: x,
    spawnY: 2500,
    angle: a,
    bodyAngle: a,
    hp: c.hp,
    maxHp: c.hp,
    alive: true,
    respawnAt: 0,
    spawnProtectedUntil: 0,
    input: { up: false, down: false, left: false, right: false, seq: 0 },
    lastProcessedInput: 0,
    lastShot: 0,
    lastMissile: 0,
    lastCut: 0,
    lastShield: 0,
    lastCapacitor: 0,
    lastBreakdown: 0,
    guided: false,
    shieldUntil: 0,
    capacitorUntil: 0,
    breakdownUntil: 0,
    grenadeMode: "magnetic",
    grenadeCharges: 2,
    grenadeRechargeAt: 0,
  };
}
function enemy(r, p) {
  return [...r.players.values()].find((q) => q.id !== p.id);
}
function killOwned(r, id) {
  r.bullets = r.bullets.filter((x) => x.owner !== id);
  r.missiles = r.missiles.filter((x) => x.owner !== id);
  r.grenades = r.grenades.filter((x) => x.owner !== id);
  r.fields = r.fields.filter((x) => x.owner !== id);
}
function applyDamage(r, p, amount, x, y) {
  const now = Date.now();
  if (!p.alive || now < p.spawnProtectedUntil) return;
  if (p.classId === "tesla" && now < p.capacitorUntil)
    amount = Math.round(amount * 0.65);
  p.hp = Math.max(0, p.hp - amount);
  broadcast(r, { type: "damage", id: p.id, amount, x: x ?? p.x, y: y ?? p.y });
  if (p.hp <= 0) {
    p.alive = false;
    p.cutAt = 0;
    p.queue.length = 0;
    p.respawnAt = now + RESPAWN_MS;
    p.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      seq: p.input.seq,
    };
    p.shieldUntil = p.capacitorUntil = p.breakdownUntil = 0;
    p.guided = false;
    broadcast(r, { type: "death", id: p.id, respawnAt: p.respawnAt });
  }
}
function respawn(r, p, now) {
  const cfg = CLASS[p.classId];
  p.life++;
  p.queue.length = 0;
  p.alive = true;
  p.hp = cfg.hp;
  p.x = p.spawnX;
  p.y = p.spawnY;
  p.angle = p.bodyAngle = p.spawnX < 2500 ? 0 : Math.PI;
  p.respawnAt = 0;
  p.spawnProtectedUntil = now + SPAWN_PROTECTION_MS;
  p.shieldUntil = p.capacitorUntil = p.breakdownUntil = 0;
  p.guided = false;
  p.lastShot =
    p.lastMissile =
    p.lastCut =
    p.lastShield =
    p.lastCapacitor =
    p.lastBreakdown =
      0;
  if (p.classId === "tesla") {
    p.grenadeCharges = 2;
    p.grenadeRechargeAt = 0;
    p.grenadeMode = "magnetic";
  }
  broadcast(r, {
    type: "respawn",
    id: p.id,
    x: p.x,
    y: p.y,
    hp: p.hp,
    protectedUntil: p.spawnProtectedUntil,
  });
}
function action(r, p, m) {
  if (!r.started || !p.alive || m.life !== p.life) return;
  const now = Date.now(),
    cfg = CLASS[p.classId];
  if (Number.isFinite(m.angle)) p.angle = m.angle;
  if (
    m.type === "shoot" &&
    now >= p.shieldUntil &&
    now - p.lastShot >= cfg.fireRate
  ) {
    p.lastShot = now;
    r.bullets.push({
      id: crypto.randomUUID(),
      owner: p.id,
      classId: p.classId,
      x: p.x + Math.cos(p.angle) * 60,
      y: p.y + Math.sin(p.angle) * 60,
      angle: p.angle,
      travel: 0,
      vx: Math.cos(p.angle) * cfg.bulletSpeed,
      vy: Math.sin(p.angle) * cfg.bulletSpeed,
      damage: cfg.damage,
      born: now,
      life: 1800,
      capacitor: p.classId === "tesla" && now < p.capacitorUntil,
      ricochets: p.classId === "tesla" && now < p.capacitorUntil ? 1 : 0,
    });
    broadcast(r, { type: "shot", id: p.id });
    return;
  }
  if (p.classId === "soldier") {
    if (m.type === "guided") {
      p.guided = !!m.value;
      return;
    }
    if (
      m.type === "missile" &&
      now - p.lastMissile >= 1100 &&
      now >= p.shieldUntil
    ) {
      p.lastMissile = now;
      r.missiles.push({
        id: crypto.randomUUID(),
        owner: p.id,
        x: p.x + Math.cos(p.angle) * 45,
        y: p.y + Math.sin(p.angle) * 45,
        angle: p.angle,
        speed: p.guided ? 30 : 132,
        guided: p.guided,
        born: now,
        travel: 0,
      });
      broadcast(r, { type: "missile_launch", id: p.id, guided: p.guided });
      return;
    }
    if (m.type === "cut" && now - p.lastCut >= 3000) {
      p.lastCut = now;
      broadcast(r, { type: "cut", id: p.id, angle: p.angle });
      p.cutAt = now + 460;
      p.cutAngle = p.angle;
      return;
    }
    if (m.type === "shield" && now - p.lastShield >= 5000) {
      p.lastShield = now;
      p.shieldUntil = now + 1940;
      broadcast(r, { type: "shield", id: p.id, duration: 1940 });
      return;
    }
  } else {
    if (m.type === "grenadeMode") {
      p.grenadeMode = m.value === "electric" ? "electric" : "magnetic";
      return;
    }
    if (
      m.type === "grenade" &&
      p.grenadeCharges > 0 &&
      Number.isFinite(m.x) &&
      Number.isFinite(m.y) &&
      Math.abs(m.x) < 10000 &&
      Math.abs(m.y) < 10000
    ) {
      p.grenadeCharges--;
      if (!p.grenadeRechargeAt) p.grenadeRechargeAt = now + 4200;
      const tx = Number(m.x),
        ty = Number(m.y),
        dx = tx - p.x,
        dy = ty - p.y,
        dist = Math.max(1, Math.hypot(dx, dy)),
        d = Math.min(430, dist),
        flight = 500 + 320 * (d / 430);
      r.grenades.push({
        id: crypto.randomUUID(),
        owner: p.id,
        mode: p.grenadeMode,
        startX: p.x,
        startY: p.y,
        targetX: p.x + (dx / dist) * d,
        targetY: p.y + (dy / dist) * d,
        x: p.x,
        y: p.y,
        born: now,
        flightTime: flight,
        progress: 0,
      });
      broadcast(r, { type: "grenade_launch", id: p.id, mode: p.grenadeMode });
      return;
    }
    if (m.type === "capacitor" && now - p.lastCapacitor >= 7000) {
      p.lastCapacitor = now;
      p.capacitorUntil = now + 3200;
      broadcast(r, { type: "capacitor", id: p.id, until: p.capacitorUntil });
      return;
    }
    if (m.type === "breakdown" && now - p.lastBreakdown >= 24000) {
      p.lastBreakdown = now;
      p.breakdownUntil = now + 8500;
      p.capacitorUntil = p.breakdownUntil;
      p.grenadeCharges = 3;
      p.grenadeRechargeAt = 0;
      broadcast(r, { type: "breakdown", id: p.id, until: p.breakdownUntil });
      return;
    }
  }
}
function tick(r, now) {
  const dt = STEP;
  for (const p of r.players.values()) {
    if (p.cutAt && now >= p.cutAt) {
      p.cutAt = 0;
      const o = enemy(r, p);
      if (p.alive && o?.alive && Math.hypot(o.x - p.x, o.y - p.y) <= 166) {
        const a = Math.atan2(o.y - p.y, o.x - p.x) - p.cutAngle;
        if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) <= Math.PI / 2)
          applyDamage(r, o, 120);
      }
    }
  }
  for (const p of r.players.values()) {
    if (!p.alive && p.respawnAt && now >= p.respawnAt) respawn(r, p, now);
    const input = p.queue.shift();
    if (input && p.alive) {
      move(
        p,
        input,
        enemy(r, p),
        CLASS[p.classId].speed * (now < p.breakdownUntil ? 1.15 : 1),
      );
      p.lastProcessedInput = input.seq;
      if (input.fire)
        action(r, p, { type: "shoot", life: p.life, angle: input.angle });
    }
    if (p.classId === "tesla") {
      const cap = now < p.breakdownUntil ? 3 : 2;
      if (
        p.grenadeCharges < cap &&
        p.grenadeRechargeAt &&
        now >= p.grenadeRechargeAt
      ) {
        p.grenadeCharges++;
        p.grenadeRechargeAt = p.grenadeCharges < cap ? now + 4200 : 0;
      }
      if (now >= p.breakdownUntil && p.grenadeCharges > 2) p.grenadeCharges = 2;
    }
  }
  for (let i = r.bullets.length - 1; i >= 0; i--) {
    const b = r.bullets[i];
    b.travel += Math.hypot(b.vx, b.vy) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (now - b.born >= b.life) {
      r.bullets.splice(i, 1);
      continue;
    }
    const owner = r.players.get(b.owner),
      o = owner && enemy(r, owner);
    if (!owner?.alive) {
      r.bullets.splice(i, 1);
      continue;
    }
    if (o && o.alive && Math.hypot(b.x - o.x, b.y - o.y) <= 37) {
      const facing = o.angle - b.angle - Math.PI;
      if (now < o.shieldUntil && Math.cos(facing) > 0.4) {
        r.bullets.splice(i, 1);
        continue;
      }
      applyDamage(
        r,
        o,
        primaryDamage(b.damage + (b.capacitor ? 4 : 0), b.travel),
        b.x,
        b.y,
      );
      if (b.ricochets > 0) {
        b.ricochets = 0;
        b.vx *= -1;
        b.vy *= -1;
        b.angle = Math.atan2(b.vy, b.vx);
        b.x += b.vx * dt * 2;
        b.y += b.vy * dt * 2;
      } else r.bullets.splice(i, 1);
    }
  }
  for (let i = r.missiles.length - 1; i >= 0; i--) {
    const m = r.missiles[i],
      owner = r.players.get(m.owner),
      o = owner && enemy(r, owner);
    if (!owner?.alive) {
      r.missiles.splice(i, 1);
      continue;
    }
    if (m.guided && o && o.alive) {
      const desired = Math.atan2(o.y - m.y, o.x - m.x);
      let d = Math.atan2(
        Math.sin(desired - m.angle),
        Math.cos(desired - m.angle),
      );
      m.angle += clamp(d, -0.075, 0.075);
      const t = clamp((now - m.born) / 850, 0, 1);
      m.speed = 21 + (750 - 21) * (1 - Math.pow(1 - t, 3));
    } else {
      const t = clamp((now - m.born) / 150, 0, 1);
      m.speed = 132 + (570 - 132) * (1 - Math.pow(1 - t, 3));
    }
    const step = m.speed * dt;
    m.x += Math.cos(m.angle) * step;
    m.y += Math.sin(m.angle) * step;
    m.travel += step;
    if (o && o.alive && Math.hypot(m.x - o.x, m.y - o.y) <= 43) {
      applyDamage(r, o, 85, m.x, m.y);
      broadcast(r, { type: "explosion", x: m.x, y: m.y, radius: 68 });
      r.missiles.splice(i, 1);
      continue;
    }
    if (m.travel >= 620) {
      broadcast(r, { type: "explosion", x: m.x, y: m.y, radius: 68 });
      r.missiles.splice(i, 1);
    }
  }
  for (let i = r.grenades.length - 1; i >= 0; i--) {
    const g = r.grenades[i];
    if (!r.players.get(g.owner)?.alive) {
      r.grenades.splice(i, 1);
      continue;
    }
    const t = clamp((now - g.born) / g.flightTime, 0, 1);
    g.progress = t;
    g.x = g.startX + (g.targetX - g.startX) * t;
    g.y = g.startY + (g.targetY - g.startY) * t;
    if (t >= 1) {
      r.fields.push({
        id: crypto.randomUUID(),
        owner: g.owner,
        mode: g.mode,
        x: g.targetX,
        y: g.targetY,
        radius: g.mode === "magnetic" ? 158 : 100,
        born: now,
        end: now + (g.mode === "magnetic" ? 1250 : 3000),
        lastTick: 0,
      });
      broadcast(r, {
        type: "grenade_detonate",
        mode: g.mode,
        x: g.targetX,
        y: g.targetY,
      });
      r.grenades.splice(i, 1);
    }
  }
  for (let i = r.fields.length - 1; i >= 0; i--) {
    const f = r.fields[i];
    if (now >= f.end || !r.players.get(f.owner)?.alive) {
      r.fields.splice(i, 1);
      continue;
    }
    const owner = r.players.get(f.owner),
      o = owner && enemy(r, owner);
    if (!o || !o.alive) continue;
    const dx = o.x - f.x,
      dy = o.y - f.y,
      dist = Math.hypot(dx, dy);
    if (dist <= f.radius + 30) {
      if (f.mode === "magnetic") {
        const nx = dist > 1 ? dx / dist : 1,
          ny = dist > 1 ? dy / dist : 0,
          tx = -ny,
          ty = nx,
          str = 1 - clamp(dist / f.radius, 0, 1);
        o.x += tx * (162 + 108 * str) * dt - nx * (84 + 144 * str) * dt;
        o.y += ty * (162 + 108 * str) * dt - ny * (84 + 144 * str) * dt;
      } else if (now - f.lastTick >= 250) {
        f.lastTick = now;
        applyDamage(r, o, 8, o.x, o.y);
      }
    }
  }
}
// Provisional primary-fire curve; shared default until the balance pass.
function primaryDamage(base, travel) {
  return Math.round(base * (1 - 0.5 * clamp((travel - 240) / 660, 0, 1)));
}
module.exports = {
  snapshot,
  roomCode,
  makePlayer,
  action,
  tick,
  primaryDamage,
  killOwned,
};
