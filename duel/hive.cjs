// Hive: gun drones that circle the tank, Recall Screen and the Swarm.
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const { STEP, unseen } = require("./motion.js");
const { drone: DRONE, screen: SCREEN, swarm: SWARM } = Kit.demo;

const foes = (r, p) => [...r.players.values()].filter((t) => t.alive && t.team !== p.team);
const mine = (r, p) => (r.hive || []).filter((d) => d.kind === "drone" && d.owner === p.id);

// Relay: a team sees what any of its tanks or Hive drones can see.
function drones(r, team) {
  return (r.hive || []).filter((d) => d.kind === "drone" && d.team === team);
}
function spotted(r, team, t, fields, now) {
  return drones(r, team).some(
    (d) => Math.hypot(t.x - d.x, t.y - d.y) < DRONE.sight && !unseen(t, d, fields, now),
  );
}
function teamSees(r, team, t, now) {
  return (
    [...r.players.values()].some((v) => v.alive && v.team === team && !unseen(t, v, r.fields, now)) ||
    spotted(r, team, t, r.fields, now)
  );
}

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.hive.abilities).find((a) => a[1] === m.type);
  if (!spec) return;
  const ult = m.type === Kit.ultimates.hive[1];
  if (m.type === "launch") {
    if (!(p.launchCharges > 0) || mine(r, p).length >= DRONE.max) return;
    p.launchCharges--;
    if (!p.launchRechargeAt) p.launchRechargeAt = now + Kit.abilityCooldown(p, DRONE.recharge);
    p.cooldowns.launch = p.launchCharges ? 0 : p.launchRechargeAt;
    (r.hive ||= []).push({
      id: randomUUID().slice(0, 8),
      kind: "drone",
      owner: p.id,
      team: p.team,
      life: p.life,
      x: p.x + Math.cos(p.angle) * 40,
      y: p.y + Math.sin(p.angle) * 40,
      hp: DRONE.hp,
      maxHp: DRONE.hp,
      nextShot: now + DRONE.every,
      born: now,
    });
    emit(r, { type: "ability", name: "launch", id: p.id, x: p.x, y: p.y });
    return;
  }
  if ((p.cooldowns[m.type] || 0) > now) return;
  if (m.type === "recall") {
    if (!mine(r, p).length) return;
    p.screenUntil = now + (SCREEN.time * Kit.duration(p));
    emit(r, { type: "ability", name: "recall", id: p.id, x: p.x, y: p.y });
  } else if (ult) {
    // Three micro-drones for each drone still out, and none without one.
    const from = mine(r, p);
    if (!from.length) return;
    const count = from.length * SWARM.perDrone;
    p.matchStats.ultimates++;
    r.hive = (r.hive || []).filter((d) => !from.includes(d));
    for (let i = 0; i < count; i++) {
      const o = from[i % from.length],
        a = p.angle + ((i - (count - 1) / 2) * 0.5);
      r.hive.push({
        id: randomUUID().slice(0, 8),
        kind: "micro",
        owner: p.id,
        team: p.team,
        life: p.life,
        x: o.x + Math.cos(a) * 12,
        y: o.y + Math.sin(a) * 12,
        angle: a,
        born: now,
      });
    }
    p.screenUntil = 0;
    emit(r, { type: "ability", name: "swarm", id: p.id, x: p.x, y: p.y });
  } else return;
  p.cooldowns[m.type] = now + Kit.abilityCooldown(p, spec[2]);
}

// Charges come back one at a time.
function stepPlayer(r, p, now) {
  if (p.classId !== "hive") return;
  if (p.launchCharges < DRONE.charges && p.launchRechargeAt && now >= p.launchRechargeAt) {
    p.launchCharges++;
    p.launchRechargeAt = p.launchCharges < DRONE.charges ? now + Kit.abilityCooldown(p, DRONE.recharge) : 0;
  }
  p.cooldowns.launch = p.launchCharges ? 0 : p.launchRechargeAt;
}

function step(r, now, hitBy, emit) {
  if (!r.hive?.length) return;
  const slots = new Map();
  r.hive = r.hive.filter((d) => {
    const owner = r.players.get(d.owner);
    if (!owner?.alive || owner.life !== d.life) return false;
    if (d.kind === "micro") return stepMicro(r, d, owner, now, hitBy, emit);
    const i = slots.get(owner.id) || 0;
    slots.set(owner.id, i + 1);
    return stepDrone(r, d, owner, i, now, hitBy, emit);
  });
}
// Drones fly over cover but never settle inside it: if the orbit spot is in
// cover, they wait at the nearest clear spot along the same line.
function perch(owner, a, orbit) {
  const cos = Math.cos(a),
    sin = Math.sin(a);
  for (const k of [1, 0.8, 1.2, 0.6, 1.4, 0.45, 1.6, 0.3]) {
    const x = owner.x + cos * orbit * k,
      y = owner.y + sin * orbit * k;
    if (arena.clear(x, y, DRONE.radius)) return { x, y };
  }
  return { x: owner.x, y: owner.y };
}
function stepDrone(r, d, owner, slot, now, hitBy, emit) {
  const screen = owner.screenUntil > now,
    spec = screen ? SCREEN : DRONE,
    a = (now / 1000) * spec.spin + (slot * Math.PI * 2) / DRONE.max,
    { x: gx, y: gy } = perch(owner, a, (spec.orbit * Kit.reach(owner))),
    dist = Math.hypot(gx - d.x, gy - d.y),
    reach = (screen ? 900 : DRONE.speed + Kit.speed(owner, now)) * STEP;
  if (dist <= reach) {
    d.x = gx;
    d.y = gy;
  } else {
    d.x += ((gx - d.x) / dist) * reach;
    d.y += ((gy - d.y) / dist) * reach;
  }
  d.screen = screen;
  if (screen || now < d.nextShot || !arena.clear(d.x, d.y, DRONE.radius)) return true;
  // Fires at the Hive's last target, or the nearest enemy the team can see.
  const ok = (t) =>
    Math.hypot(t.x - d.x, t.y - d.y) < DRONE.range &&
    t.spawnProtectedUntil <= now &&
    !arena.hit(d.x, d.y, t.x, t.y) &&
    teamSees(r, owner.team, t, now);
  const list = foes(r, owner).filter(ok),
    target =
      list.find((t) => t.id === owner.droneTarget) ||
      list.sort((x, y) => Math.hypot(x.x - d.x, x.y - d.y) - Math.hypot(y.x - d.x, y.y - d.y))[0];
  if (!target) return true;
  d.nextShot = now + DRONE.every;
  hitBy(owner)(r, target, DRONE.damage, target.x, target.y);
  emit(r, { type: "droneShot", id: d.id, x: d.x, y: d.y, tx: target.x, ty: target.y });
  return true;
}
function stepMicro(r, d, owner, now, hitBy, emit) {
  if (now - d.born > (SWARM.life * Kit.duration(owner))) return false;
  const target = foes(r, owner)
    .filter((t) => Math.hypot(t.x - d.x, t.y - d.y) < (SWARM.range * Kit.reach(owner)) && teamSees(r, owner.team, t, now))
    .sort((x, y) => Math.hypot(x.x - d.x, x.y - d.y) - Math.hypot(y.x - d.x, y.y - d.y))[0];
  if (target) {
    const want = Math.atan2(target.y - d.y, target.x - d.x),
      off = Math.atan2(Math.sin(want - d.angle), Math.cos(want - d.angle));
    d.angle += Math.max(-SWARM.turn, Math.min(SWARM.turn, off));
  }
  const step = SWARM.speed * STEP,
    ex = d.x + Math.cos(d.angle) * step,
    ey = d.y + Math.sin(d.angle) * step,
    wall = arena.hit(d.x, d.y, ex, ey);
  for (const t of foes(r, owner))
    if (Math.hypot(t.x - ex, t.y - ey) < SWARM.radius + 30) {
      hitBy(owner)(r, t, SWARM.damage, ex, ey, true);
      emit(r, { type: "explosion", x: ex, y: ey, radius: 26 });
      return false;
    }
  if (wall) {
    emit(r, { type: "explosion", x: wall.x, y: wall.y, radius: 22 });
    return false;
  }
  d.x = ex;
  d.y = ey;
  return true;
}

// Anything that hits a drone hurts it, during Recall Screen too.
function hurt(r, d, amount, emit, now = Date.now()) {
  // A Mirage's Decoy bursts at the first hit.
  if (d.kind === "decoy") {
    r.decoys = (r.decoys || []).filter((x) => x !== d);
    emit?.(r, { type: "decoyPop", id: d.id, owner: d.owner, x: d.x, y: d.y });
    return;
  }
  d.hp -= amount;
  if (d.hp > 0) return;
  r.hive = r.hive.filter((x) => x !== d);
  emit?.(r, { type: "droneDown", x: d.x, y: d.y });
}
// Drones that rounds from "p" can hit, with their size. A Mirage's Decoys
// stand in the way like drones and burst at the first hit.
const targets = (r, p) => [
  ...(r.hive || []).filter((d) => d.kind === "drone" && d.team !== p.team),
  ...(r.decoys || []).filter((d) => d.team !== p.team),
];
const size = (r, d, now = Date.now()) =>
  d.kind === "decoy" ? Kit.demo.decoy.radius : r.players.get(d.owner)?.screenUntil > now ? SCREEN.radius : DRONE.radius;

// Hurts the enemy drones a blast, swing or beam from "p" reaches. "inside"
// says whether a drone, allowing for its size, is in the area.
function area(r, p, amount, inside, emit, now = Date.now(), ability = true) {
  let hit = 0;
  for (const d of targets(r, p))
    if (inside(d, size(r, d, now))) {
      hurt(r, d, amount * (ability ? Kit.abilityPower(p) : 1), emit, now);
      hit++;
    }
  return hit;
}
const zone = (r, p, x, y, radius, amount, emit, now) =>
  area(r, p, amount, (d, s) => Math.hypot(d.x - x, d.y - y) <= radius + s, emit, now);
const arc = (r, p, angle, reach, half, amount, emit, now, ability = true) =>
  area(
    r,
    p,
    amount,
    (d, s) => {
      const dist = Math.hypot(d.x - p.x, d.y - p.y),
        a = Math.atan2(d.y - p.y, d.x - p.x) - angle;
      return (
        dist <= reach + s &&
        Math.cos(a) >= Math.cos(Math.min(Math.PI, half + Math.atan2(s, Math.max(dist, 1)))) &&
        !arena.hit(p.x, p.y, d.x, d.y)
      );
    },
    emit,
    now, ability,
  );
const line = (r, p, angle, range, width, amount, emit, now) =>
  area(
    r,
    p,
    amount,
    (d, s) => {
      const along = (d.x - p.x) * Math.cos(angle) + (d.y - p.y) * Math.sin(angle),
        side = Math.abs((d.y - p.y) * Math.cos(angle) - (d.x - p.x) * Math.sin(angle));
      return along > 0 && along <= range && side <= width + s;
    },
    emit,
    now,
  );

module.exports = { mine, use, step, stepPlayer, hurt, targets, size, spotted, teamSees, zone, arc, line, perch };
