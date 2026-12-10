const crypto = require("node:crypto");
const { move, STEP } = require("./motion.js");
const Kit = require("./loadouts.js"),
  Special = require("./specials.cjs");
const CLASS = Kit.classes,
  WINS = 5;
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
    credits: p.credits,
    wins: p.wins,
    ready: p.ready,
    items: p.items,
    cooldowns: p.cooldowns,
    frenzyUntil: p.frenzyUntil,
    airUntil: p.airUntil,
    rushUntil: p.rushUntil,
    slowUntil: p.slowUntil,
    stationBuff: p.stationBuff,
    barrel: p.barrel,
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
    phase: r.phase || "fight",
    round: r.round || 1,
    winner: r.winner,
    players: [...r.players.values()].map(playerPublic),
    bullets: r.bullets,
    missiles: r.missiles,
    grenades: r.grenades,
    fields: r.fields,
    drones: r.drones || [],
    mode: r.mode,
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
    credits: 0,
    wins: 0,
    ready: false,
    items: [],
    cooldowns: {},
    airUntil: 0,
    rushUntil: 0,
    slowUntil: 0,
    frenzyUntil: 0,
    stationBuff: 0,
    barrel: 1,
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
  if (
    !p.alive ||
    r.phase === "buy" ||
    r.phase === "finished" ||
    now < p.spawnProtectedUntil
  )
    return;
  amount = Math.max(
    1,
    Math.round(
      amount *
        (p.classId === "enforcer" && p.hp < p.maxHp / 3 ? 0.85 : 1) *
        (Kit.has(p, "weave") ? 0.86 : 1) *
        (Kit.has(p, "fortress") ? 0.9 : 1),
    ),
  );
  if (p.classId === "tesla" && now < p.capacitorUntil)
    amount = Math.round(amount * 0.65);
  p.hp = Math.max(0, p.hp - amount);
  broadcast(r, { type: "damage", id: p.id, amount, x: x ?? p.x, y: y ?? p.y });
  if (p.hp <= 0) {
    p.alive = false;
    p.cutAt = 0;
    p.queue.length = 0;
    const winner = enemy(r, p);
    winner.wins++;
    winner.credits += 3;
    p.credits += 1;
    r.winner = winner.id;
    r.phase = winner.wins >= WINS ? "finished" : "buy";
    for (const tank of r.players.values()) {
      tank.ready = false;
      tank.queue.length = 0;
    }
    broadcast(r, { type: "death", id: p.id });
  }
}
function resetRound(r, fresh = false) {
  r.drones =
    r.mode === "relay"
      ? [-1, 1].map((side, i) => ({
          id: i,
          x: 2500,
          y: 2500 + side * 160,
          side,
          hp: 55,
          homeY: 2500 + side * 160,
        }))
      : [];
  r.phase = "fight";
  r.round = fresh ? 1 : (r.round || 1) + 1;
  r.winner = null;
  for (const key of ["fields", "grenades", "missiles", "bullets"]) r[key] = [];
  for (const p of r.players.values()) {
    const keep = {
      id: p.id,
      token: p.token,
      life: p.life + 1,
      lastProcessedInput: p.lastProcessedInput,
      credits: fresh ? 0 : p.credits,
      wins: fresh ? 0 : p.wins,
      items: fresh ? [] : p.items,
    };
    Object.assign(
      p,
      makePlayer(p.ws, p.classId, p.spawnX > 2500 ? 1 : 0),
      keep,
    );
    p.maxHp = p.hp = Kit.health(p);
    p.landing = false;
    p.dashUntil = 0;
    p.oilHit = p.oilStamp = p.cutAt = 0;
  }
}
function shopAction(r, p, m) {
  if (
    !r.started ||
    m.round !== r.round ||
    !["buy", "finished"].includes(r.phase) ||
    p.ready
  )
    return;
  if (m.type === "buy" && r.phase === "buy") {
    if (!Object.hasOwn(Kit.store, m.item) || p.items.includes(m.item)) return;
    const cost = Kit.store[m.item][2];
    if (p.credits < cost) return;
    p.credits -= cost;
    p.items.push(m.item);
  }
  if (m.type === "ready") {
    p.ready = true;
    if ([...r.players.values()].every((t) => t.ready))
      resetRound(r, r.phase === "finished");
  }
}

function action(r, p, m) {
  if (
    !r.started ||
    (r.phase && r.phase !== "fight") ||
    !p.alive ||
    m.life !== p.life
  )
    return;
  const now = Date.now(),
    cfg = CLASS[p.classId];
  if (Number.isFinite(m.angle)) p.angle = m.angle;
  if (m.type === "rocket" && p.classId === "artillery")
    m = { ...m, type: "shoot" };
  if (m.type === "dash" && now >= (p.cooldowns.dash || 0)) {
    p.cooldowns.dash = now + 6500;
    p.dashUntil = now + cfg.dashTime;
    p.dashAngle = p.angle;
    return;
  }

  if (
    m.type === "shoot" &&
    (now >= p.shieldUntil || p.classId === "gunner") &&
    now - p.lastShot >= Kit.interval(p, now)
  ) {
    p.lastShot = now;
    p.barrel *= -1;
    const offset = p.classId === "gunner" ? p.barrel * 12 : 0;
    r.bullets.push({
      id: crypto.randomUUID(),
      owner: p.id,
      classId: p.classId,
      x: p.x + Math.cos(p.angle) * 60 - Math.sin(p.angle) * offset,
      y: p.y + Math.sin(p.angle) * 60 + Math.cos(p.angle) * offset,
      angle: p.angle,
      travel: 0,
      muzzle: { x: p.x, y: p.y },
      vx: Math.cos(p.angle) * cfg.bulletSpeed,
      vy: Math.sin(p.angle) * cfg.bulletSpeed,
      damage: Kit.damage(p),
      kind: p.classId === "artillery" ? "rocket" : "shell",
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
  } else if (p.classId === "tesla") {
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
  } else Special.use(r, p, m, now, applyDamage, broadcast);
}
function tick(r, now) {
  if (r.phase && r.phase !== "fight") return;
  const dt = STEP;
  for (const d of r.drones || []) {
    const target = [...r.players.values()]
      .filter((p) => p.alive)
      .sort(
        (a, b) =>
          Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y),
      )[0];
    const near = target && Math.hypot(target.x - d.x, target.y - d.y) < 310;
    const x = near ? target.x : 2500 + 90 * Math.sin(now / 1800 + d.side),
      y = near ? target.y : d.homeY;
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist > 15) {
      d.x += ((x - d.x) / dist) * 80 * dt;
      d.y += ((y - d.y) / dist) * 80 * dt;
    }
    if (near && dist < 45 && now > (d.nextHit || 0)) {
      applyDamage(r, target, 8);
      d.nextHit = now + 900;
    }
  }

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
    if (p.alive && p.dashUntil > now) {
      const opponent = enemy(r, p),
        x = clamp(p.x + Math.cos(p.dashAngle) * 720 * STEP, 30, 4970),
        y = clamp(p.y + Math.sin(p.dashAngle) * 720 * STEP, 30, 4970);
      if (!opponent || Math.hypot(x - opponent.x, y - opponent.y) >= 60) {
        p.x = x;
        p.y = y;
      }
    }
    if (p.alive) Special.stepPlayer(r, p, now, applyDamage, broadcast);
    const input = p.queue.shift();
    if (input && p.alive) {
      move(p, input, p.airUntil > now ? null : enemy(r, p), Kit.speed(p, now));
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
    const oldX = b.muzzle?.x ?? b.x,
      oldY = b.muzzle?.y ?? b.y;
    delete b.muzzle;
    b.travel += Math.hypot(b.vx, b.vy) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (now - b.born >= b.life && b.kind !== "rocket") {
      r.bullets.splice(i, 1);
      continue;
    }
    const owner = r.players.get(b.owner),
      o = owner && enemy(r, owner);
    if (!owner?.alive) {
      r.bullets.splice(i, 1);
      continue;
    }
    const dx = b.x - oldX,
      dy = b.y - oldY;
    const stepLength = Math.hypot(dx, dy) || 1;
    function impact(target, radius) {
      const rx = target.x - oldX,
        ry = target.y - oldY;
      const along = (rx * dx + ry * dy) / stepLength;
      const lateral = Math.abs(rx * dy - ry * dx) / stepLength;
      if (lateral > radius) return Infinity;
      const halfChord = Math.sqrt(radius * radius - lateral * lateral);
      const enter = Math.max(0, along - halfChord);
      return along + halfChord >= 0 && enter <= stepLength ? enter : Infinity;
    }
    let target = o?.alive ? o : null;
    let first = target ? impact(target, 37) : Infinity;
    for (const drone of r.drones || []) {
      const d = impact(drone, 18);
      if (d < first) {
        first = d;
        target = drone;
      }
    }
    const contact = Number.isFinite(first);
    if (contact) {
      b.x = oldX + (dx * first) / stepLength;
      b.y = oldY + (dy * first) / stepLength;
    }
    function damageDrone(drone, damage) {
      drone.hp -= damage;
      if (drone.hp <= 0) {
        owner.credits++;
        r.drones = r.drones.filter((d) => d !== drone);
      }
    }
    if (b.kind === "rocket" && (contact || now - b.born >= b.life)) {
      const splash = (t) => {
        const d = Math.hypot(b.x - t.x, b.y - t.y);
        return d < 125 ? b.damage * (1 - (0.55 * d) / 125) : 0;
      };
      if (o?.alive && splash(o)) applyDamage(r, o, splash(o));
      for (const drone of r.drones || []) {
        const damage = splash(drone);
        if (damage) damageDrone(drone, damage);
      }
      broadcast(r, { type: "explosion", x: b.x, y: b.y, radius: 125 });
      r.bullets.splice(i, 1);
      continue;
    }
    if (contact && target !== o) {
      damageDrone(target, b.damage);
      r.bullets.splice(i, 1);
      continue;
    }
    if (contact && target === o) {
      const facing = o.angle - b.angle - Math.PI;
      if (now < o.shieldUntil && Math.cos(facing) > 0.4) {
        r.bullets.splice(i, 1);
        continue;
      }
      applyDamage(
        r,
        o,
        primaryDamage(b.damage + (b.capacitor ? 4 : 0), b.travel, b.classId) *
          (1 - CLASS[o.classId].armor * (1 - CLASS[owner.classId].pen)),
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
      broadcast(r, { type: "explosion", x: m.x, y: m.y, radius: 98 });
      r.missiles.splice(i, 1);
      continue;
    }
    if (m.travel >= 620) {
      if (o?.alive) {
        const dist = Math.hypot(m.x - o.x, m.y - o.y);
        if (dist < 98)
          applyDamage(r, o, Math.round(85 * (1 - (0.6 * dist) / 98)));
      }
      broadcast(r, { type: "explosion", x: m.x, y: m.y, radius: 98 });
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
    if (!["magnetic", "electric"].includes(f.mode)) {
      Special.stepField(r, f, owner, o, now, applyDamage);
      continue;
    }
    if (o.airUntil > now) continue;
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
function primaryDamage(base, travel, cls) {
  if (cls === "flanker")
    return Math.round(base * (1 - 0.78 * clamp((travel - 140) / 360, 0, 1)));
  if (cls === "scout")
    return Math.round(base * (1 - 0.16 * clamp((travel - 380) / 650, 0, 1)));
  return Math.round(base * (1 - 0.5 * clamp((travel - 240) / 660, 0, 1)));
}
module.exports = {
  snapshot,
  roomCode,
  makePlayer,
  action,
  tick,
  primaryDamage,
  shopAction,
  resetRound,
  killOwned,
};
