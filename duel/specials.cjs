const Latency = require("./latency.cjs");
const { heal } = require("./match-stats.cjs");
const arena = require("./map.js");
const Ballistics = require("./ballistics.cjs");
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const { startHop, unseen, blitzClear, blitzTarget } = require("./motion.js");
const Walls = require("./walls.cjs");
const Hive = require("./hive.cjs");
const { grounded } = require("./lodestone.cjs");
const CRATERS = Kit.demo.wall.craters;
const { enemies, nearest } = Ballistics;
const others = (r, p) => [...r.players.values()].filter((t) => t !== p);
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
  const charge = r.fields.find((f) => f.owner === p.id && f.mode === "charge");
  if (m.type === "charge" && charge) {
    // The second press lights the fuse. stepField sets it off.
    if (charge.boomAt) return;
    charge.boomAt = Math.min(charge.autoAt || Infinity, now + Kit.demo.charge.fuse);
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
  if (p.snaredUntil > now && ["relay", "blink", "blitz", "slam"].includes(m.type)) return;
  if (m.type === Kit.ultimates[p.classId][1]) p.matchStats.ultimates++;
  p.cooldowns[m.type] =
    now + Kit.abilityCooldown(p, spec[2]);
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
      p.frenzyUntil = now + 4000 * Kit.duration(p);
      p.cooldowns.frenzy += 4000 * Kit.duration(p);
      break;
    case "blitz":
      p.blitzStart = now + Kit.demo.blitz.channel;
      p.blitzEnd = p.blitzStart + Kit.demo.blitz.time;
      {
        const target = blitzTarget(p, enemies(r, p), r.fields, now);
        p.blitzLock = target?.id || null;
        p.blitzAngle = target
          ? Math.atan2(target.y - p.y, target.x - p.x)
          : p.angle;
      }
      p.blitzHit = false;
      p.dashTicks = 0;
      break;
    case "relay":
    case "pincer":
      if (!require("./flanker.cjs").order(r, p, m, now)) {
        delete p.cooldowns[m.type];
        return;
      }
      break;
    case "slam": {
      const { ticks } = Kit.demo.slam, range = Kit.demo.slam.range * Kit.reach(p);
      startHop(
        p,
        Number.isFinite(m.x) ? m.x : p.x + range * Math.cos(p.angle),
        Number.isFinite(m.y) ? m.y : p.y + range * Math.sin(p.angle),
        others(r, p),
        range,
        ticks,
      );
      p.airUntil = now + (p.hopTicks * 1000) / 60;
      p.landing = "slam";
      break;
    }
    case "mine": {
      const mines = r.fields.filter(
        (f) => f.owner === p.id && f.mode === "mine",
      );
      if (mines.length >= 3) r.fields.splice(r.fields.indexOf(mines[0]), 1);
      zone(r, p, "mine", (Kit.demo.mine.radius * Kit.reach(p)), Infinity, now);
      break;
    }
    case "volley":
      p.volleyAt = now + Kit.demo.volley.windup;
      p.volleyRounds = 4;
      p.volleyEnd = p.volleyAt + p.volleyRounds * Kit.demo.volley.interval + Kit.demo.volley.recovery;
      break;
    case "siege":
      p.siegeReadyAt = now + Kit.demo.orbital.deploy;
      p.siegeEnd = p.siegeReadyAt + (Kit.demo.orbital.window * Kit.duration(p));
      p.siegeRounds = Kit.demo.orbital.rounds;
      p.lastMortar = 0;
      p.dashTicks = 0;
      // The demo starts this cooldown after undeploying.
      p.cooldowns.siege = 0;
      break;
    case "charge": {
      const range = Kit.demo.charge.range * Kit.reach(p), radius = Kit.demo.charge.radius * Kit.reach(p);
      const placed = zone(
        r,
        p,
        "charge",
        radius,
        14000,
        now,
        Math.min(range, Number.isFinite(m.range) ? Math.max(0, m.range) : range),
      );
      placed.autoAt = p.cooldowns.charge;
      // Cover between the tank and either the charge or Scout keeps it off.
      const tank = nearest(
        enemies(r, p).filter(
          (t) => !arena.hit(placed.x, placed.y, t.x, t.y) && !arena.hit(p.x, p.y, t.x, t.y),
        ),
        placed,
      );
      if (tank && distance(placed, tank) < radius)
        Object.assign(placed, { stuck: tank.id, x: tank.x, y: tank.y });
      break;
    }
    case "blink": {
      // Land on the farthest open spot in range, passing through cover.
      for (let d = 240 * Kit.reach(p); d >= 8; d -= 8) {
        const x = p.x + d * Math.cos(p.angle),
          y = p.y + d * Math.sin(p.angle);
        if (
          !arena.clear(x, y) ||
          others(r, p).some((t) => t.alive && distance(t, { x, y }) < 60)
        )
          continue;
        p.x = x;
        p.y = y;
        break;
      }
      p.dashTicks = 0;
      break;
    }
    case "ricochet":
      p.bounceReady = true;
      break;
    case "mark":
      p.markUntil = now + (Kit.demo.mark.window * Kit.duration(p));
      break;
    case "supply": {
      const { fall, stay } = Kit.demo.supply, range = Kit.demo.supply.range * Kit.reach(p), radius = Kit.demo.supply.radius * Kit.reach(p),
        { x, y, w, h } = arena.bounds,
        crate = zone(r, p, "supply", radius, fall + stay * Kit.duration(p), now,
          Math.min(range, Number.isFinite(m.range) ? Math.max(0, m.range) : range));
      crate.x = Math.max(x + 35, Math.min(x + w - 35, crate.x));
      crate.y = Math.max(y + 35, Math.min(y + h - 35, crate.y));
      crate.landed = false;
      break;
    }
    case "incendiary":
      p.incendiaryUntil = now + (Kit.demo.incendiary.time * Kit.duration(p));
      p.cooldowns.incendiary += (Kit.demo.incendiary.time * Kit.duration(p));
      break;
    case "firepower":
      p.firepowerStart = now;
      p.firepowerUntil = now + (Kit.demo.firepower.time * Kit.duration(p));
      p.miniSpin = 0;
      p.miniLastShot = now;
      break;
    case "station":
      zone(r, p, "station", 145 * Kit.reach(p), 5000 * Kit.duration(p), now);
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
  Object.assign(zone(r, p, "orbital", spec.radius * Kit.reach(p), spec.impact, at), {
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
// Resolve the release angle immediately, ignoring cover, armor and falloff.
function fireRail(r, p, hit, emit, now) {
  let landed = false;
  const ms = Latency.lookback(p);
  const spec = Kit.demo.rail,
    cos = Math.cos(p.angle),
    sin = Math.sin(p.angle);
  emit(r, { type: "rail", id: p.id, x: p.x, y: p.y, angle: p.angle });
  for (const t of enemies(r, p)) {
    const pos = Latency.position(t, now, ms);
    const dx = pos.x - p.x,
      dy = pos.y - p.y,
      along = dx * cos + dy * sin;
    if (
      along > 0 &&
      along <= (spec.range * Kit.reach(p)) &&
      Math.abs(dy * cos - dx * sin) <= 30 + (spec.width * Kit.reach(p)) / 2
    )
    {
      hit(r, t, spec.damage, t.x, t.y, false, { pierce: true, ult: true });
      landed = true;
    }
  }
  r.training?.signal("railResult",landed);
  Hive.line(r, p, p.angle, (spec.range * Kit.reach(p)), (spec.width * Kit.reach(p)) / 2, spec.damage, emit);
  Walls.beam(r, p, p.angle, (spec.range * Kit.reach(p)), CRATERS.railgun);
}

// Flashover lights every oil spot this tank has on the map, and any it lays
// while the speed boost lasts.
function ignite(f, now, p) {
  f.burning = now;
  f.end = now + Kit.demo.oil.burnTime * Kit.duration(p);
}
function igniteOil(r, p, now) {
  p.flameUntil = now + 2000 * Kit.duration(p);
  zone(r, p, "oil", Kit.demo.oil.radius * Kit.reach(p), 2000 * Kit.duration(p), now);
  for (const f of r.fields)
    if (f.mode === "oil" && f.owner === p.id) ignite(f, now, p);
}

function stepPlayer(r, p, now, hit, emit) {
  if (p.markUntil && now >= p.markUntil) p.markUntil = 0;
  if (p.scan && now >= p.scan.until) p.scan = null;
  if (p.hammerHitAt && now >= p.hammerHitAt) {
    p.hammerHitAt = 0;
    const empowered = p.hammerSwingEmpowered;
    const spec = Kit.demo.hammer;
    for (const t of enemies(r, p)) {
      const angle = Math.atan2(t.y - p.y, t.x - p.x) - p.hammerAngle;
      if (
        distance(p, t) > (spec.reach * Kit.reach(p)) + 30 ||
        Math.cos(angle) < Math.cos((spec.halfAngle * Kit.reach(p)))
      )
        continue;
      hit(r, t, 70, t.x, t.y, false, { ult: empowered });
      if (t.mule) continue;
      t.stunnedUntil = now + (empowered ? 1400 : 800) * Kit.duration(p);
      t.dashTicks = 0;
    }
    Hive.arc(r, p, p.hammerAngle, (spec.reach * Kit.reach(p)), (spec.halfAngle * Kit.reach(p)), 70, emit, now);
    Walls.smash(r, p, p.hammerAngle, (spec.reach * Kit.reach(p)), (spec.halfAngle * Kit.reach(p)), CRATERS.hammer);
  }
  if (p.blitzEnd) {
    const spec = Kit.demo.blitz;
    if (now >= p.blitzEnd) {
      p.blitzStart = p.blitzEnd = 0;
      p.hammerEmpowered = true;
    } else {
      const target = p.blitzLock && r.players.get(p.blitzLock);
      if (target && !p.blitzHit && blitzClear(p, target, r.fields, now)) {
        const aim = Math.atan2(target.y - p.y, target.x - p.x) - p.blitzAngle,
          off = Math.atan2(Math.sin(aim), Math.cos(aim));
        p.blitzAngle += off;
        // Still in sight: the rush goes on until it reaches the target.
        if (now >= p.blitzStart && p.blitzEnd - now < 40)
          p.blitzEnd = Math.min(p.blitzStart + spec.time + spec.chase, p.blitzEnd + 1000 / 60);
      } else if (p.blitzLock) p.blitzLock = null;
      p.angle = p.bodyAngle = p.blitzAngle;
      if (now >= p.blitzStart) {
        const step = ((spec.range * Kit.reach(p)) * 1000) / spec.time / 60;
        arena.slide(
          p,
          p.x + step * Math.cos(p.blitzAngle),
          p.y + step * Math.sin(p.blitzAngle),
        );
        // The rush hits the first enemy it reaches.
        const struck = !p.blitzHit && nearest(enemies(r, p), p);
        if (struck && distance(p, struck) <= 68) {
          p.blitzHit = true;
          hit(r, struck, 125, struck.x, struck.y, false, { ult: true });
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
    p.volleyAt += Kit.demo.volley.interval;
    p.volleyRounds--;
  }
  if (p.siegeReadyAt && now >= p.siegeEnd) packUp(p, now);
  if (p.rushUntil > now && now >= p.oilStamp) {
    const spot = zone(r, p, "oil", Kit.demo.oil.radius * Kit.reach(p), 2000 * Kit.duration(p), now, -28);
    if (p.flameUntil > now) ignite(spot, now, p);
    p.oilStamp = now + 160;
  }
  if (p.guardHp && !Kit.inArena(p, now)) p.guardHp = 0;
  if (p.landing === "slam" && !p.hopTicks) {
    const { damage, time, guard } = Kit.demo.slam;
    const radius = Kit.demo.slam.radius * Kit.reach(p), size = Kit.demo.slam.arena * Kit.reach(p);
    p.landing = false;
    for (const t of enemies(r, p))
      if (distance(p, t) < radius) hit(r, t, damage, p.x, p.y, true, { ult: true });
    Hive.zone(r, p, p.x, p.y, radius, damage, emit, now);
    const f = zone(r, p, "slam", size, time * Kit.duration(p), now);
    // "held" says, for each enemy, whether it is inside, was pulled back or is free.
    f.held = {};
    for (const t of enemies(r, p)) if (distance(f, t) <= size) f.held[t.id] = "in";
    Object.assign(p, { slamUntil: f.end, slamX: f.x, slamY: f.y, guardHp: guard });
    emit(r, { type: "explosion", x: p.x, y: p.y, radius });
  } else if (p.landing && !p.hopTicks) {
    const { damage } = Kit.demo.hop, radius = Kit.demo.hop.radius * Kit.reach(p);
    p.landing = false;
    for (const t of enemies(r, p))
      if (distance(p, t) < radius) hit(r, t, damage);
    Hive.zone(r, p, p.x, p.y, radius, damage, emit, now);
    Walls.crater(r, p, CRATERS.hop);
    emit(r, { type: "explosion", x: p.x, y: p.y, radius });
  }
}
function stepField(r, f, p, now, hit, emit) {
  const foes = enemies(r, p);
  if (f.mode === "emp") {
    const { grow, time } = Kit.demo.emp,
      reach = f.radius * Math.min(1, (now - f.born) / grow);
    for (const o of foes)
      if (!f.hit[o.id] && distance(f, o) <= reach + 30) {
        f.hit[o.id] = true;
        o.empUntil = now + time;
        o.hammerReadied = false;
        o.markUntil = 0;
        o.scan = null;
        o.bounceReady = false;
        emit(r, { type: "emped", id: o.id, x: o.x, y: o.y });
      }
    return;
  }
  if (f.mode === "slam") {
    const { ticks, pull } = Kit.demo.slam;
    for (const o of foes) {
      const inside = distance(f, o) <= f.radius,
        state = f.held[o.id];
      if (inside && !state) f.held[o.id] = "in";
      // A Grounded Lodestone, or a braced Juggernaut, can't be thrown back.
      if (inside || o.hopTicks > 0 || grounded(o) || !["in", "pulled"].includes(state)) continue;
      if (state === "pulled") {
        f.held[o.id] = "free";
        continue;
      }
      // The first escape: thrown back to the flag.
      f.held[o.id] = "pulled";
      startHop(o, f.x, f.y, others(r, o), Infinity, Math.round((pull * 60) / 1000));
      o.airUntil = now + pull;
      emit(r, { type: "pulled", id: o.id, x: f.x, y: f.y });
    }
    return;
  }
  if (f.mode === "gatling") {
    const o = nearest(
      foes.filter(
        (o) =>
          distance(f, o) <= f.radius &&
          !unseen(o, p, r.fields, now) &&
          !arena.hit(f.x, f.y, o.x, o.y),
      ),
      f,
    );
    if (o) {
      f.angle = Math.atan2(o.y - f.y, o.x - f.x);
      if (now - f.lastTick >= 180) {
        Ballistics.shoot(r, p, now, f, true);
        f.lastTick = now;
      }
    }
    return;
  }
  if (f.mode === "charge") {
    const tank = f.stuck && r.players.get(f.stuck);
    if (tank?.alive) Object.assign(f, { x: tank.x, y: tank.y });
    if (now < (f.boomAt || f.autoAt || Infinity)) return;
    const { damage, execute } = Kit.demo.charge, radius = f.radius;
    for (const o of foes)
      if (distance(f, o) < radius) {
        // Finishing off a weak tank ignores its armor.
        if (o.hp < o.maxHp * execute) hit(r, o, o.hp + o.bonusHp, f.x, f.y, false, { pierce: true, execution: true });
        else hit(r, o, damage, f.x, f.y, true);
      }
    Hive.zone(r, p, f.x, f.y, radius, damage, emit, now);
    Walls.crater(r, f, CRATERS.charge);
    emit(r, { type: "explosion", effect: "charge", x: f.x, y: f.y, radius });
    f.end = now;
    f.boomAt = Infinity;
    return;
  }
  if (f.mode === "supply") {
    const { fall, damage, pickup, health, boost } = Kit.demo.supply;
    if (now < f.born + fall) return;
    if (!f.landed) {
      f.landed = true;
      for (const o of foes)
        if (distance(f, o) <= f.radius + 25) hit(r, o, damage, f.x, f.y, true, { ult: true });
      Hive.zone(r, p, f.x, f.y, f.radius, damage, emit, now);
      Walls.crater(r, f, CRATERS.supply);
      emit(r, { type: "explosion", x: f.x, y: f.y, radius: f.radius });
    }
    const taker = nearest(
      [...r.players.values()].filter(
        (t) => t.alive && t.team === p.team && !t.hopTicks && distance(f, t) < pickup * Kit.reach(p),
      ),
      f,
    );
    if (!taker) return;
    taker.bonusHp = health;
    taker.supplyUntil = now + boost * Kit.duration(p);
    f.end = now;
    emit(r, { type: "supplied", id: taker.id, x: f.x, y: f.y });
    return;
  }
  if (f.mode === "station") {
    // Teammates share the field station.
    const heals = now - f.lastTick >= 250;
    if (heals) f.lastTick = now;
    for (const t of r.players.values()) {
      if (!t.alive || t.team !== p.team || distance(f, t) > f.radius) continue;
      t.stationBuff = now + 80;
      if (heals) heal(p, t, Kit.demo.station.heal);
    }
    return;
  }
  const caught = foes.filter(
    (o) => o.airUntil <= now && distance(f, o) <= f.radius + 20,
  );
  if (f.mode === "oil")
    for (const o of caught) {
      o.slowUntil = now + 220;
      if (now - (o.oilHit || 0) >= 250) {
        hit(r, o, f.burning ? Kit.demo.oil.burnDamage : Kit.demo.oil.damage, o.x, o.y, false, {
          ult: !!f.burning,
        });
        o.oilHit = now;
      }
    }
  if (
    f.mode === "mine" &&
    now - f.born >= 650 &&
    caught.some((o) => distance(f, o) <= (Kit.demo.mine.trigger * Kit.reach(p)) + 30)
  ) {
    for (const o of caught) hit(r, o, Kit.demo.mine.damage, f.x, f.y, true);
    Hive.zone(r, p, f.x, f.y, f.radius, Kit.demo.mine.damage, emit, now);
    Walls.crater(r, f, CRATERS.mine);
    emit(r, { type: "explosion", x: f.x, y: f.y, radius: f.radius });
    f.end = now;
  }
}
module.exports = { zone, use, stepPlayer, stepField, queueStrike, packUp, fireRail, igniteOil };
