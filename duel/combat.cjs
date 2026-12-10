const crypto = require("node:crypto");
const { move, STEP } = require("./motion.js");
const Kit = require("./loadouts.js"),
  Special = require("./specials.cjs");
const CLASS = Kit.classes,
  WINS = 5;
const DEMO = Kit.demo;
const hasDemoBoost = Kit.hasDemoBoost;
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
    hammerReadied: p.hammerReadied,
    hammerReadyAt: p.hammerReadyAt,
    hammerEmpowered: p.hammerEmpowered,
    blitzStart: p.blitzStart,
    blitzEnd: p.blitzEnd,
    stunnedUntil: p.stunnedUntil,
    electricUntil: p.electricUntil,
    dashUntil: p.dashUntil,
    volleyAt: p.volleyAt,
    volleyEnd: p.volleyEnd,
    siegeReadyAt: p.siegeReadyAt,
    siegeRounds: p.siegeRounds,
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
    hammerReadied: false,
    hammerEmpowered: false,
    hammerHitAt: 0,
    hammerSwingUntil: 0,
    blitzStart: 0,
    blitzEnd: 0,
    stunnedUntil: 0,
    volleyRounds: 0,
    volleyEnd: 0,
    siegeReadyAt: 0,
    siegeEnd: 0,
    siegeRounds: 0,
    magneticUntil: 0,
    electricUntil: 0,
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
  const damage = Math.min(p.hp, amount);
  p.hp -= damage;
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
  return damage;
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

function action(r, p, m, now = Date.now()) {
  if (
    !r.started ||
    (r.phase && r.phase !== "fight") ||
    !p.alive ||
    p.stunnedUntil > now ||
    m.life !== p.life
  )
    return;
  const cfg = CLASS[p.classId];
  if (Number.isFinite(m.angle)) p.angle = m.angle;
  if (p.blitzEnd > now) return;
  if (p.classId === "artillery") {
    if (m.type === "rocket" && p.siegeReadyAt)
      return Special.fireOrbital(r, p, m, now);
    if (p.siegeReadyAt || p.volleyEnd > now) return;
    if (m.type === "rocket") m = { ...m, type: "shoot" };
  }
  if (m.type === "dash" && now >= (p.cooldowns.dash || 0)) {
    if (p.magneticUntil > now || p.hammerSwingUntil > now) return;
    p.cooldowns.dash = now + (hasDemoBoost(p) ? DEMO.boost.cooldown : 6500);
    p.dashUntil = now + (hasDemoBoost(p) ? DEMO.boost.time : cfg.dashTime);
    p.dashAngle = p.angle;
    return;
  }

  if (
    m.type === "shoot" &&
    now >= p.hammerSwingUntil &&
    !p.cutAt &&
    (now >= p.shieldUntil || p.classId === "gunner") &&
    now - p.lastShot >= Kit.interval(p, now)
  ) {
    p.lastShot = now;
    p.barrel *= -1;
    const offset = p.classId === "gunner" ? p.barrel * 12 : 0;
    const muzzle = p.classId === "artillery" ? DEMO.rocket.muzzle : 60;
    r.bullets.push({
      id: crypto.randomUUID(),
      owner: p.id,
      classId: p.classId,
      x: p.x + Math.cos(p.angle) * muzzle - Math.sin(p.angle) * offset,
      y: p.y + Math.sin(p.angle) * muzzle + Math.cos(p.angle) * offset,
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
      p.cooldowns.missile = now + 1100;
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
      p.cooldowns.cut = now + 3000;
      broadcast(r, { type: "cut", id: p.id, angle: p.angle });
      p.cutAt = now + 460;
      p.cutAngle = p.angle;
      return;
    }
    if (m.type === "shield" && now - p.lastShield >= 5000) {
      p.lastShield = now;
      p.cooldowns.shield = now + 5000;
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
        d = Math.min(DEMO.grenade.range, dist),
        flight = 500 + 440 * (d / DEMO.grenade.range);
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
      p.cooldowns.capacitor = now + 7000;
      p.capacitorUntil = now + 3200;
      broadcast(r, { type: "capacitor", id: p.id, until: p.capacitorUntil });
      return;
    }
    if (m.type === "breakdown" && now - p.lastBreakdown >= 24000) {
      p.lastBreakdown = now;
      p.cooldowns.breakdown = now + 24000;
      p.breakdownUntil = now + 8500;
      p.capacitorUntil = p.breakdownUntil;
      p.cooldowns.capacitor = p.capacitorUntil;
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
      if (
        p.alive &&
        o?.alive &&
        Math.hypot(o.x - p.x, o.y - p.y) <= DEMO.cut.reach
      ) {
        const a = Math.atan2(o.y - p.y, o.x - p.x) - p.cutAngle;
        if (Math.cos(a) >= Math.cos(DEMO.cut.halfAngle)) applyDamage(r, o, 120);
      }
    }
  }
  for (const p of r.players.values()) {
    if (p.alive && p.stunnedUntil <= now && p.dashUntil > now) {
      const dashSpeed = hasDemoBoost(p) ? DEMO.boost.speed : 720;
      const opponent = enemy(r, p),
        x = clamp(p.x + Math.cos(p.dashAngle) * dashSpeed * STEP, 30, 4970),
        y = clamp(p.y + Math.sin(p.dashAngle) * dashSpeed * STEP, 30, 4970);
      if (!opponent || Math.hypot(x - opponent.x, y - opponent.y) >= 60) {
        p.x = x;
        p.y = y;
      }
    }
    if (p.alive) Special.stepPlayer(r, p, now, applyDamage, broadcast);
    const input = p.queue.shift();
    if (input && p.alive) {
      p.lastProcessedInput = input.seq;
      if (p.blitzEnd > now || p.stunnedUntil > now) continue;
      move(p, input, p.airUntil > now ? null : enemy(r, p), Kit.speed(p, now));
      if (input.fire && p.classId !== "artillery")
        action(r, p, { type: "shoot", life: p.life, angle: input.angle }, now);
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
    if (b.kind === "rocket") {
      const stepSpeed = Math.min(852, Math.hypot(b.vx, b.vy) + 13.2);
      b.vx = Math.cos(b.angle) * stepSpeed;
      b.vy = Math.sin(b.angle) * stepSpeed;
    }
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
    if (
      b.kind === "rocket" &&
      (contact ||
        b.travel >= DEMO.rocket.range ||
        b.x <= 0 ||
        b.y <= 0 ||
        b.x >= 5000 ||
        b.y >= 5000)
    ) {
      const splash = (t) => {
        if (contact && t === target) return b.damage;
        const d = Math.max(
          0,
          Math.hypot(b.x - t.x, b.y - t.y) - (t === o ? 30 : 18),
        );
        return d <= DEMO.rocket.radius
          ? (b.damage / 74) * (58 - (40 * d) / DEMO.rocket.radius)
          : 0;
      };
      if (o?.alive && splash(o)) applyDamage(r, o, splash(o));
      for (const drone of r.drones || []) {
        const damage = splash(drone);
        if (damage) damageDrone(drone, damage);
      }
      broadcast(r, {
        type: "explosion",
        x: b.x,
        y: b.y,
        radius: DEMO.rocket.radius,
      });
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
      const damage = applyDamage(
        r,
        o,
        primaryDamage(b.damage + (b.capacitor ? 4 : 0), b.travel, b.classId) *
          (1 - CLASS[o.classId].armor * (1 - CLASS[owner.classId].pen)),
        b.x,
        b.y,
      );
      if (owner.frenzyUntil > now && damage)
        owner.hp = Math.min(owner.maxHp, owner.hp + Math.round(damage * 0.25));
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
      const turn = m.mini ? 0.085 : 0.075;
      m.angle += clamp(d, -turn, turn);
      const t = clamp((now - m.born) / 850, 0, 1);
      m.speed = 21 + (750 - 21) * (1 - Math.pow(1 - t, 3));
    } else {
      const t = clamp((now - m.born) / 150, 0, 1);
      m.speed = 132 + (570 - 132) * (1 - Math.pow(1 - t, 3));
    }
    if (m.mini) m.speed = 450;
    const step = m.speed * dt;
    m.x += Math.cos(m.angle) * step;
    m.y += Math.sin(m.angle) * step;
    m.travel += step;
    if (o && o.alive && Math.hypot(m.x - o.x, m.y - o.y) <= 43) {
      applyDamage(r, o, m.mini ? 27 : 85, m.x, m.y);
      broadcast(r, {
        type: "explosion",
        x: m.x,
        y: m.y,
        radius: m.mini ? 30 : DEMO.missile.radius,
      });
      r.missiles.splice(i, 1);
      continue;
    }
    if (m.mini ? now - m.born >= 1500 : m.travel >= DEMO.missile.range) {
      if (!m.mini && o?.alive) {
        const dist = Math.max(0, Math.hypot(m.x - o.x, m.y - o.y) - 30);
        if (dist <= DEMO.missile.radius)
          applyDamage(
            r,
            o,
            85 *
              (1 -
                (0.5 * Math.log1p((9 * dist) / DEMO.missile.radius)) /
                  Math.log(10)),
          );
      }
      broadcast(r, {
        type: "explosion",
        x: m.x,
        y: m.y,
        radius: m.mini ? 30 : DEMO.missile.radius,
      });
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
        radius:
          g.mode === "magnetic"
            ? DEMO.grenade.magneticRadius
            : DEMO.grenade.electricRadius,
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
    if (f.mode === "orbital" && now >= f.end) {
      const owner = r.players.get(f.owner);
      const target = owner && enemy(r, owner);
      if (
        target?.alive &&
        Math.hypot(target.x - f.x, target.y - f.y) <= f.radius + 30
      ) {
        applyDamage(r, target, 100);
        const angle = Math.atan2(target.y - f.y, target.x - f.x);
        target.x = clamp(target.x + 95 * Math.cos(angle), 30, 4970);
        target.y = clamp(target.y + 95 * Math.sin(angle), 30, 4970);
      }
      broadcast(r, { type: "explosion", x: f.x, y: f.y, radius: f.radius });
    }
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
        o.magneticUntil = now + 40;
        o.dashUntil = 0;
        const nx = dist > 1 ? dx / dist : 1,
          ny = dist > 1 ? dy / dist : 0,
          tx = -ny,
          ty = nx,
          str = 1 - clamp(dist / f.radius, 0, 1);
        o.x += tx * (162 + 108 * str) * dt - nx * (84 + 144 * str) * dt;
        o.y += ty * (162 + 108 * str) * dt - ny * (84 + 144 * str) * dt;
      } else {
        o.electricUntil = now + 40;
        if (now - f.lastTick >= 250) {
          f.lastTick = now;
          applyDamage(r, o, 8, o.x, o.y);
        }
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
