// Juggernaut: rams, Plow, Brace and Stampede. Momentum itself is in
// motion.js, so the browser predicts it, and its twin shotgun in ballistics.cjs.
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Walls = require("./walls.cjs");
const { shove, grounded } = require("./lodestone.cjs");
const { heal } = require("./match-stats.cjs");
const { momentum: MOM, plow: PLOW, brace: BRACE, stampede: STAMPEDE } = Kit.demo;

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.juggernaut.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.juggernaut[1];
  if (m.type === "plow") p.plowReady = now + (PLOW.ready * Kit.duration(p));
  else if (m.type === "brace") {
    if (p.stampeding) return;
    p.braceUntil = now + BRACE.time * Kit.duration(p);
    p.braceRelease = true;
    p.momentum = 0;
    p.dashTicks = 0;
  } else if (ult) {
    p.matchStats.ultimates++;
    p.stampedeUntil = now + (STAMPEDE.time * Kit.duration(p));
    p.stampeding = true;
    p.braceUntil = 0;
    p.braceRelease = false;
    p.momentum = 1;
  } else return;
  emit(r, { type: "ability", name: m.type, id: p.id, x: p.x, y: p.y, angle: p.bodyAngle });
  p.cooldowns[m.type] = now + Kit.abilityCooldown(p, spec[2]);
}

// Before a Juggernaut moves: a Stampede shakes off stuns and snares, and a
// stun stops it dead.
function beforeMove(p, now) {
  if (p.classId !== "juggernaut") return;
  if (p.stampeding) p.stunnedUntil = p.snaredUntil = p.slowUntil = 0;
  else if (p.stunnedUntil > now) p.momentum = 0;
  p.driveSpeed = p.alive ? Kit.speed(p, now) : 0;
  p.momentumBefore = p.momentum || 0;
}

function release(p) {
  p.plowTarget = null;
  p.plowUntil = 0;
}

// After every tank has moved: rams, the Plow carry, Brace and Stampede.
function step(r, now, hitBy, emit) {
  for (const p of r.players.values()) {
    if (p.classId !== "juggernaut") continue;
    if (!p.alive) {
      release(p);
      p.stampeding = false;
      continue;
    }
    if (p.stampeding && now >= p.stampedeUntil) p.stampeding = false;
    // Brace patches the hull up a little while it holds.
    if (p.braceUntil > now) {
      p.braceHeal = (p.braceHeal || 0) + (BRACE.heal * 1000) / 60 / BRACE.time;
      const whole = Math.floor(p.braceHeal);
      if (whole) heal(p, p, whole);
      p.braceHeal -= whole;
    }
    if (p.braceRelease && now >= p.braceUntil) {
      p.braceRelease = false;
      p.momentum = 1;
    }
    const a = p.bodyAngle,
      cos = Math.cos(a),
      sin = Math.sin(a),
      driving = p.driveSpeed > 0 && Math.hypot(p.input?.x || 0, p.input?.y || 0) > 0;
    if (p.stampeding) carve(r, p, now, cos, sin);
    if (driving) ram(r, p, now, cos, sin, hitBy, emit);
    if (p.plowTarget) carry(r, p, now, cos, sin, driving, emit);
  }
}

// A Stampede breaks the cover it drives into.
function carve(r, p, now, cos, sin) {
  if (now < (p.carveAt || 0)) return;
  const ahead = { x: p.x + cos * 40, y: p.y + sin * 40 };
  if (arena.clear(ahead.x, ahead.y, 30, p.id) && arena.clear(p.x, p.y, 30, p.id)) return;
  p.carveAt = now + 80;
  Walls.crater(r, ahead, STAMPEDE.carve);
  Walls.crater(r, p, STAMPEDE.carve);
}

// Driving into an enemy tank deals damage by speed and knocks it back.
function ram(r, p, now, cos, sin, hitBy, emit) {
  p.rams = p.rams || {};
  const reach = MOM.reach * (p.stampeding || p.plowReady > now ? Kit.reach(p) : 1);
  // A Decoy bursts when rammed.
  for (const d of [...(r.decoys || [])])
    if (d.team !== p.team && gap(p, d) < reach) {
      require("./mirage.cjs").burst(r, d, emit, now);
    }
  for (const o of r.players.values()) {
    if (!o.alive || o.team === p.team || o.id === p.plowTarget) continue;
    // The Mule's hull is longer than a tank, so measure to its surface.
    const d = o.mule ? Math.min(gap(p, o), require("./motion.js").muleGap(o, p.x, p.y) + 30) : gap(p, o);
    if (d > reach || (o.x - p.x) * cos + (o.y - p.y) * sin < Math.min(d, gap(p, o)) * 0.5) continue;
    if (now - (p.rams[o.id] || 0) < MOM.rest) continue;
    p.rams[o.id] = now;
    const damage = p.stampeding ? STAMPEDE.ram : Math.round(MOM.ram * p.driveSpeed);
    hitBy(p, p.stampeding || p.plowReady > now)(r, o, damage, o.x, o.y);
    emit(r, { type: "ram", id: o.id, by: p.id, x: (p.x + o.x) / 2, y: (p.y + o.y) / 2, angle: p.bodyAngle });
    if (!p.stampeding) p.momentum = Math.max(p.momentum || 0, p.momentumBefore * 0.5);
    if (p.plowReady > now && !grounded(o, now) && o.alive) {
      p.plowReady = 0;
      p.plowTarget = o.id;
      p.plowUntil = now + (PLOW.carry * Kit.duration(p));
      p.plowAngle = p.bodyAngle;
      emit(r, { type: "plowed", id: o.id, by: p.id, x: o.x, y: o.y });
      continue;
    }
    if (o.alive) shove(r, o, Math.atan2(o.y - p.y, o.x - p.x), MOM.knock);
  }
}

// Plow keeps the pinned tank on the Juggernaut's nose until it stops, and
// cover in the way stuns the tank and breaks.
function carry(r, p, now, cos, sin, driving, emit) {
  const o = r.players.get(p.plowTarget);
  // Turning away, more than a gentle steer, lets the tank go.
  const turned = Math.abs(Math.atan2(Math.sin(p.bodyAngle - p.plowAngle), Math.cos(p.bodyAngle - p.plowAngle)));
  if (!o?.alive || now >= p.plowUntil || !driving || grounded(o, now) || turned > PLOW.steer) return release(p);
  p.plowAngle = p.bodyAngle;
  const x = p.x + cos * (MOM.reach + 6),
    y = p.y + sin * (MOM.reach + 6);
  if (!arena.clear(x, y, 30, o.id) || !arena.inside(x, y)) {
    o.stunnedUntil = Math.max(o.stunnedUntil || 0, now + (PLOW.stun * Kit.duration(p)));
    o.dashTicks = 0;
    Walls.crater(r, { x: x + cos * 30, y: y + sin * 30 }, PLOW.crater);
    emit(r, { type: "slammed", id: o.id, x: o.x, y: o.y });
    return release(p);
  }
  o.x = x;
  o.y = y;
  o.dashTicks = o.hopTicks = 0;
  o.snaredUntil = Math.max(o.snaredUntil || 0, now + 150);
}

module.exports = { use, step, beforeMove };
