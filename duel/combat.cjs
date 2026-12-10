const Ballistics = require("./ballistics.cjs");
const arena = require("./map.js");
const crypto = require("node:crypto");
const { move, startDash, dashStep, STEP } = require("./motion.js");
const Kit = require("./loadouts.js"),
  Special = require("./specials.cjs");
const CLASS = Kit.classes,
  WINS = 5,
  COUNTDOWN = 3000;
const DEMO = Kit.demo;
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
    dashTicks: p.dashTicks,
    dashAngle: p.dashAngle,
    volleyAt: p.volleyAt,
    volleyEnd: p.volleyEnd,
    siegeReadyAt: p.siegeReadyAt,
    siegeRounds: p.siegeRounds,
    siegeEnd: p.siegeEnd,
    airUntil: p.airUntil,
    rushUntil: p.rushUntil,
    slowUntil: p.slowUntil,
    stationBuff: p.stationBuff,
    plateSlowUntil: p.plateSlowUntil,
    breachUntil: p.breachUntil,
    seekingUntil: p.seekingUntil,
    incendiaryUntil: p.incendiaryUntil,
    firepowerStart: p.firepowerStart,
    firepowerUntil: p.firepowerUntil,
    miniSpin: p.miniSpin || 0,
    burnStacks: p.burnStacks || 0,
    burnUntil: p.burnUntil || 0,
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
function snapshot(r, now = Date.now()) {
  const state = {
    type: "state",
    serverTime: now,
    seq: ++r.snapshotSeq,
    started: r.started,
    phase: r.phase || "fight",
    round: r.round || 1,
    winner: r.winner,
    startsAt: r.startsAt || 0,
    players: [...r.players.values()].map(playerPublic),
    bullets: r.bullets,
    missiles: r.missiles,
    grenades: r.grenades,

    drones: r.drones || [],
    mode: r.mode,
    map: r.map,
    training: r.training?.view,
  };
  for (const p of r.players.values()) {
    if (p.ws?.readyState !== 1 || p.ws.bufferedAmount >= 65536) continue;
    const fields = r.fields.filter(
      (f) =>
        f.owner === p.id ||
        (f.mode === "mine" ? now - f.born < 1000 : f.born <= now),
    );
    p.ws.send(
      JSON.stringify({
        ...state,
        fields,
        ping: p.ping?.until > now ? p.ping : null,
      }),
    );
  }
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
    breachUntil: 0,
    dashTicks: 0,
    dashAngle: 0,
    seekingUntil: 0,
    plateSlowUntil: 0,
    plateHits: 0,
    tracerAt: 0,
    ping: null,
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
    incendiaryUntil: 0,
    firepowerStart: 0,
    firepowerUntil: 0,
    miniSpin: 0,
    miniLastShot: 0,
    burnStacks: 0,
    burnUntil: 0,
    burnTick: 0,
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
function applyDamage(r, p, amount, x, y, blast = false) {
  const now = Date.now();
  if (
    !p.alive ||
    r.phase === "buy" ||
    r.phase === "finished" ||
    now < p.spawnProtectedUntil
  )
    return;
  if (blast && Kit.has(p, "era") && !(p.cooldowns.era > now)) {
    amount *= 0.5;
    p.cooldowns.era = now + 8000;
  }
  amount = Math.max(
    1,
    Math.round(
      amount *
        (p.classId === "enforcer" && p.hp < p.maxHp / 3 ? 0.85 : 1) *
        (p.siegeReadyAt ? DEMO.orbital.guard : 1) *
        (Kit.has(p, "weave") ? 0.86 : 1) *
        (Kit.has(p, "fortress") ? 0.9 : 1),
    ),
  );
  if (p.classId === "tesla" && now < p.capacitorUntil)
    amount = Math.round(amount * 0.65);
  const damage = Math.min(p.hp, amount);
  p.hp -= damage;
  broadcast(r, { type: "damage", id: p.id, amount, x: x ?? p.x, y: y ?? p.y });
  if (r.training) {
    r.training.record(p, damage, now);
    return damage;
  }
  if (p.hp <= 0) {
    p.alive = false;
    p.cutAt = 0;
    p.queue.length = 0;
    const winner = enemy(r, p);
    winner.wins++;
    for (const tank of [winner, p])
      tank.credits += Kit.roundCredits(r.round || 1);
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
  r.startsAt = Date.now() + COUNTDOWN;
  r.round = fresh ? 1 : (r.round || 1) + 1;
  r.winner = null;
  for (const key of ["fields", "grenades", "missiles", "bullets"]) r[key] = [];
  for (const p of r.players.values()) {
    respawn(p, {
      credits: fresh ? 0 : p.credits,
      wins: fresh ? 0 : p.wins,
      items: fresh ? [] : p.items,
    });
  }
}
// Rebuilds a tank at its spawn. "keep" overrides the fresh values.
function respawn(p, keep) {
  Object.assign(p, makePlayer(p.ws, p.classId, p.spawnX > 2500 ? 1 : 0), {
    id: p.id,
    token: p.token,
    life: p.life + 1,
    lastProcessedInput: p.lastProcessedInput,
    ...keep,
  });
  p.maxHp = p.hp = Kit.health(p);
  p.landing = false;
  p.oilHit = p.oilStamp = p.cutAt = 0;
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
    if (!Object.hasOwn(Kit.store, m.item) || Kit.restriction(p, m.item)) return;
    const cost = Kit.store[m.item][2];
    if (p.credits < cost) return;
    p.credits -= cost;
    const parent = Kit.store[m.item][5];
    if (parent) p.items = p.items.filter((id) => id !== parent);
    p.items.push(m.item);
  }
  if (m.type === "tank" && Object.hasOwn(CLASS, m.classId)) {
    p.classId = m.classId;
    // Refund equipment the new tank cannot use.
    for (const id of p.items.filter((id) => !Kit.fits(p.classId, id))) {
      p.items = p.items.filter((item) => item !== id);
      p.credits += Kit.store[id][2];
    }
  }
  if (m.type === "ready") {
    p.ready = true;
    if ([...r.players.values()].every((t) => t.ready))
      resetRound(r, r.phase === "finished");
  }
}

function dash(p, angle, now) {
  if (startDash(p, angle, now) && Kit.has(p, "patch"))
    p.hp = Math.min(p.maxHp, p.hp + 4);
}
function action(r, p, m, now = Date.now()) {
  arena.use(r.map);
  if (
    !r.started ||
    (r.phase && r.phase !== "fight") ||
    now < r.startsAt ||
    !p.alive ||
    p.stunnedUntil > now ||
    m.life !== p.life
  )
    return;
  if (Number.isFinite(m.angle)) p.angle = m.angle;
  if (p.blitzEnd > now) return;
  if (p.classId === "artillery") {
    if (m.type === "strike") return Special.queueStrike(r, p, m, now);
    if (m.type === "siege" && p.siegeReadyAt) {
      // Ignore an accidental double tap right after opening the map.
      if (now >= p.siegeReadyAt - DEMO.orbital.deploy + 400)
        Special.packUp(p, now);
      return;
    }
    if (p.siegeReadyAt || p.volleyEnd > now) return;
    if (m.type === "rocket") m = { ...m, type: "shoot" };
  }
  if (m.type === "seeking" || m.type === "gatling") {
    if (!Kit.has(p, m.type) || p.cooldowns[m.type] > now) return;
    if (m.type === "seeking") {
      p.seekingUntil = now + 3000;
      p.cooldowns.seeking = now + 32000;
    } else {
      Special.zone(r, p, "gatling", 520, 5000, now);
      p.cooldowns.gatling = now + 25000;
    }
    return;
  }
  const ult = Kit.ultimates[p.classId];
  if (m.type === ult[1]) {
    if (p.cooldowns[m.type] > now) return;
    if (Kit.has(p, "reserve"))
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.08));
    if (["breach", "flashover", "railgun"].includes(m.type)) {
      p.cooldowns[m.type] = now + Kit.ultCooldown(p, ult[2]);
      if (m.type === "flashover") {
        Special.zone(r, p, "firestorm", 175, 3200, now);
        p.rushUntil = Math.max(p.rushUntil, now + 2000);
      } else if (m.type === "railgun") {
        Special.fireRail(r, p, enemy(r, p), applyDamage, broadcast);
      } else p.breachUntil = now + 4000;
      broadcast(r, { type: "ability", name: m.type, id: p.id, x: p.x, y: p.y });
      return;
    }
  }
  if (m.type === "dash") {
    dash(p, p.angle, now);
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
    Ballistics.shoot(r, p, now);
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
        muzzle: { x: p.x, y: p.y },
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
    if (
      m.type === "breakdown" &&
      now - p.lastBreakdown >= Kit.ultCooldown(p, 24000)
    ) {
      p.lastBreakdown = now;
      p.cooldowns.breakdown = now + Kit.ultCooldown(p, 24000);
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
// Aegis Shield stops missiles that arrive from the front.
const shielded = (p, m, now) =>
  p.shieldUntil > now &&
  Math.cos(Math.atan2(m.y - p.y, m.x - p.x) - p.angle) > 0.4;
function tick(r, now) {
  if ((r.phase && r.phase !== "fight") || now < r.startsAt) return;
  arena.use(r.map);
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
      arena.slide(
        d,
        d.x + ((x - d.x) / dist) * 80 * dt,
        d.y + ((y - d.y) / dist) * 80 * dt,
        18,
      );
    }
    if (near && dist < 45 && now > (d.nextHit || 0)) {
      applyDamage(r, target, 8);
      d.nextHit = now + 900;
    }
  }

  for (const p of r.players.values()) {
    if (p.alive && p.burnUntil > now && now - (p.burnTick || 0) >= 500) {
      p.burnTick = now;
      applyDamage(r, p, 6, p.x, p.y);
    }
    if (p.alive && p.classId === "gunner") {
      // Stop firing while stunned or when inputs stop arriving.
      const active = p.firepowerUntil > now,
        firing =
          active &&
          p.input?.fire &&
          p.stunnedUntil <= now &&
          now - (p.inputAt || 0) < 150;
      p.miniSpin = clamp((p.miniSpin || 0) + (firing ? 0.085 : -0.045), 0, 1);
      if (
        firing &&
        now - p.firepowerStart >= 900 &&
        p.miniSpin > 0.72 &&
        now - (p.miniLastShot || 0) >= 48
      ) {
        p.miniLastShot = now;
        Ballistics.minigun(r, p, now);
        broadcast(r, { type: "minigun_shot", id: p.id });
      }
    }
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
    const input = p.queue.shift();
    if (input && Number.isFinite(input.dash)) dash(p, input.dash, now);
    // Dashes advance with inputs so the browser can predict them exactly.
    // A silent connection still finishes its dash.
    if (input || now - (p.inputAt || 0) > 150) dashStep(p, enemy(r, p), now);
    if (p.alive) Special.stepPlayer(r, p, now, applyDamage, broadcast);
    if (input && p.alive) {
      p.lastProcessedInput = input.seq;
      p.input = input;
      p.inputAt = now;
      if (p.blitzEnd > now || p.stunnedUntil > now) continue;
      move(
        p,
        input,
        p.airUntil > now ? null : enemy(r, p),
        Kit.speed(p, now),
        p.airUntil > now,
      );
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
  Ballistics.step(r, now, applyDamage, broadcast);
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
      const turn = m.mini ? DEMO.miniMissile.turn : 0.075;
      m.angle += clamp(d, -turn, turn);
      const t = clamp((now - m.born) / 850, 0, 1);
      m.speed = 21 + (750 - 21) * (1 - Math.pow(1 - t, 3));
    } else {
      const t = clamp((now - m.born) / 150, 0, 1);
      m.speed = 132 + (570 - 132) * (1 - Math.pow(1 - t, 3));
    }
    if (m.mini) m.speed = DEMO.miniMissile.speed;
    const step = m.speed * dt;
    const origin = m.muzzle || m;
    const wall = arena.hit(
      origin.x,
      origin.y,
      m.x + Math.cos(m.angle) * step,
      m.y + Math.sin(m.angle) * step,
    );
    delete m.muzzle;
    if (Ballistics.intercept(r, o, m.x, m.y, now, broadcast) || wall) {
      if (wall)
        broadcast(r, { type: "explosion", x: wall.x, y: wall.y, radius: 40 });
      r.missiles.splice(i, 1);
      continue;
    }
    m.x += Math.cos(m.angle) * step;
    m.y += Math.sin(m.angle) * step;
    m.travel += step;
    if (o && o.alive && Math.hypot(m.x - o.x, m.y - o.y) <= 43) {
      if (!shielded(o, m, now))
        applyDamage(
          r,
          o,
          m.mini ? DEMO.miniMissile.damage : 85,
          m.x,
          m.y,
          true,
        );
      broadcast(r, {
        type: "explosion",
        x: m.x,
        y: m.y,
        radius: m.mini ? 30 : DEMO.missile.radius,
      });
      r.missiles.splice(i, 1);
      continue;
    }
    if (m.mini ? now - m.born >= DEMO.miniMissile.life : m.travel >= DEMO.missile.range) {
      if (!m.mini && o?.alive && !shielded(o, m, now)) {
        const dist = Math.max(0, Math.hypot(m.x - o.x, m.y - o.y) - 30);
        if (dist <= DEMO.missile.radius)
          applyDamage(
            r,
            o,
            85 *
              (1 -
                (0.5 * Math.log1p((9 * dist) / DEMO.missile.radius)) /
                  Math.log(10)),
            m.x,
            m.y,
            true,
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
        applyDamage(r, target, 100, f.x, f.y, true);
        const angle = Math.atan2(target.y - f.y, target.x - f.x);
        arena.slide(
          target,
          target.x + 95 * Math.cos(angle),
          target.y + 95 * Math.sin(angle),
        );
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
        o.dashTicks = 0;
        const nx = dist > 1 ? dx / dist : 1,
          ny = dist > 1 ? dy / dist : 0,
          tx = -ny,
          ty = nx,
          str = 1 - clamp(dist / f.radius, 0, 1);
        arena.slide(
          o,
          o.x + tx * (162 + 108 * str) * dt - nx * (84 + 144 * str) * dt,
          o.y + ty * (162 + 108 * str) * dt - ny * (84 + 144 * str) * dt,
        );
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
module.exports = {
  snapshot,
  roomCode,
  makePlayer,
  action,
  tick,
  primaryDamage: Ballistics.primaryDamage,
  shopAction,
  resetRound,
  respawn,
  killOwned,
};
