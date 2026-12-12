// Mirage: the Decoy, Fade, Ambush and the Opener bonus. Its scattergun is in
// ballistics.cjs; Fade and Ambush hide it in motion.js.
const { randomUUID } = require("node:crypto");
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const { STEP } = require("./motion.js");
const { decoy: DECOY, fade: FADE, ambush: AMBUSH, opener: OPENER } = Kit.demo;

function use(r, p, m, now, emit) {
  const spec = Object.values(Kit.classes.mirage.abilities).find((a) => a[1] === m.type);
  if (!spec || (p.cooldowns[m.type] || 0) > now) return;
  const ult = m.type === Kit.ultimates.mirage[1];
  if (m.type === "decoy") {
    // A copy of the tank that drives on the way the hull faces.
    r.decoys = r.decoys || [];
    r.decoys.push({
      id: "decoy-" + randomUUID(),
      kind: "decoy",
      owner: p.id,
      team: p.team,
      classId: p.classId,
      x: p.x,
      y: p.y,
      angle: p.angle,
      bodyAngle: p.bodyAngle,
      trackTravel: p.trackTravel || 0,
      hp: p.hp,
      maxHp: p.maxHp,
      alive: true,
      spawnProtectedUntil: 0,
      end: now + DECOY.time,
    });
    emit(r, { type: "ability", name: "decoy", id: p.id, x: p.x, y: p.y });
  } else if (m.type === "fade") {
    p.fadeUntil = now + FADE.time;
    p.openerSpent = false;
  } else if (ult) {
    p.matchStats.ultimates++;
    p.ambushUntil = now + AMBUSH.time;
    p.ambushShots = AMBUSH.shots;
    p.ambushShotsUntil = now + AMBUSH.time + AMBUSH.window;
    p.openerSpent = false;
  } else return;
  p.cooldowns[m.type] = now + (ult ? Kit.ultCooldown(p, spec[2]) : spec[2]);
}

// The damage multiplier for the shot a Mirage is firing now. Firing ends
// Fade and Ambush's invisibility.
function shotBonus(p, now) {
  let bonus = 1;
  const stealth = p.fadeUntil > now || p.ambushUntil > now || p.cloakUntil > now;
  if (stealth && !p.openerSpent) {
    bonus *= 1 + OPENER.bonus;
    p.openerSpent = true;
  }
  if (p.ambushShots > 0 && p.ambushShotsUntil > now) {
    bonus *= 1 + AMBUSH.bonus;
    p.ambushShots--;
  }
  p.fadeUntil = p.ambushUntil = 0;
  return bonus;
}

// Decoys drive straight on at a Mirage's speed and slide along cover.
function step(r, now) {
  if (!r.decoys?.length) return;
  r.decoys = r.decoys.filter((d) => d.end > now && r.players.get(d.owner)?.alive);
  const run = Kit.classes.mirage.speed * STEP,
    tanks = [...r.players.values()].filter((t) => t.alive),
    // Tanks stop a Decoy, as they would the tank, but it can always drive clear.
    free = (d, x, y) =>
      arena.clear(x, y, 30) &&
      !tanks.some((t) => Math.hypot(t.x - x, t.y - y) < 58 && Math.hypot(t.x - x, t.y - y) <= Math.hypot(t.x - d.x, t.y - d.y));
  for (const d of r.decoys) {
    const x = d.x + Math.cos(d.bodyAngle) * run,
      y = d.y + Math.sin(d.bodyAngle) * run,
      ox = d.x,
      oy = d.y;
    if (free(d, x, y)) {
      d.x = x;
      d.y = y;
    } else {
      if (free(d, x, d.y)) d.x = x;
      if (free(d, d.x, y)) d.y = y;
    }
    d.trackTravel += Math.hypot(d.x - ox, d.y - oy);
  }
}

module.exports = { use, step, shotBonus };
