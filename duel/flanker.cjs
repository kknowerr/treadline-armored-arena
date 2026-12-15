// The wing is a remote hull. Only the pilot occupies a seat, takes hits,
// owns items and scores kills. Never put the wing in the collision list.
const arena = require("./map.js");
const Kit = require("./loadouts.js");
const { move, hopTarget, unseen } = require("./motion.js");
const { enemies, nearest, shoot } = require("./ballistics.cjs");
const spec = Kit.demo.wing;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function ensure(r, p) {
  if (p.wing) return p.wing;
  for (let i = 0; i < 12; i++) {
    const a = p.angle + Math.PI / 2 + i * Math.PI / 6;
    const x = p.x + 96 * Math.cos(a), y = p.y + 96 * Math.sin(a);
    if (!arena.clear(x, y, 30) || arena.hit(p.x, p.y, x, y)) continue;
    if ([...r.players.values()].some(t => t.alive && gap(t, {x,y}) < 62)) continue;
    return p.wing = {
      id: "wing-" + p.id, team: p.team, classId: "flanker", alive: true,
      x, y, angle: p.angle, bodyAngle: a, trackTravel: 0, thinkAt: 0, fireAt: 0,
    };
  }
}

function order(r, p, m, now) {
  const w = ensure(r, p);
  if (!w) return false;
  if (m.type === "pincer") {
    const d = Number.isFinite(m.range) ? Math.max(0, Math.min(m.range, (spec.range * Kit.reach(p)))) : (spec.range * Kit.reach(p));
    const x = Number.isFinite(m.x) ? m.x : p.x + d * Math.cos(p.angle);
    const y = Number.isFinite(m.y) ? m.y : p.y + d * Math.sin(p.angle);
    w.goal = hopTarget(p, x, y, [], (spec.range * Kit.reach(p)));
    w.until = now + (spec.hold * Kit.duration(p));
    w.chaseUntil = w.until + spec.chase;
  } else {
    if (p.dashTicks || !arena.clear(w.x, w.y, 30, p.id) ||
        [...r.players.values()].some(t => t !== p && t.alive && gap(t, w) < 60)) return false;
    for (const key of ["x", "y", "bodyAngle", "trackTravel"]) [p[key], w[key]] = [w[key], p[key]];
    p.wingSide ^= 1;
    w.until = 0;
    w.target = null;
    w.chaseUntil = now + spec.chase;
  }
  w.thinkAt = 0;
  return true;
}

function step(r, p, now) {
  const w = ensure(r, p);
  if (!w || p.spawnProtectedUntil > now || p.empUntil > now || p.stunnedUntil > now || p.cloakUntil > now) return;
  // Bots import combat for action handling. Resolve their navigation at runtime.
  const { LEVELS: { easy }, waypoint } = require("./bots.cjs");
  // After a Pincer or a switch the wing hunts for a while, and looks farther.
  const chasing = !(w.until > now) && w.chaseUntil > now;
  const visible = t => t?.alive && t.team !== p.team && gap(w, t) < (chasing ? 900 : 550) &&
    !(t.spawnProtectedUntil > now) && !unseen(t, w, r.fields, now) && !arena.hit(w.x, w.y, t.x, t.y);
  if (now >= w.thinkAt) {
    w.thinkAt = now + easy.think;
    const t = nearest(enemies(r, p).filter(visible), w);
    if (w.target !== t?.id) w.reactAt = now + easy.reaction;
    w.target = t?.id;
    w.error = (Math.random() * 2 - 1) * easy.sway[0];
    // Split off perpendicular to the pilot's attack unless explicitly ordered.
    let goal = w.goal;
    if (chasing && t) {
      // Drive at the target and hold about 170 units off it.
      const d = gap(w, t), keep = Math.min(d, 170);
      goal = { x: t.x + (w.x - t.x) * keep / Math.max(d, 1), y: t.y + (w.y - t.y) * keep / Math.max(d, 1) };
    } else if (!(w.until > now)) {
      const split = t && gap(w, p) < 480 && gap(t, p) < 510;
      const a = split ? Math.atan2(t.y - p.y, t.x - p.x) : p.angle;
      const side = (w.y - p.y) * Math.cos(a) - (w.x - p.x) * Math.sin(a) < 0 ? -1 : 1;
      const offset = (split ? 185 : 105) * side, anchor = split ? t : p;
      goal = hopTarget(anchor, anchor.x - offset * Math.sin(a), anchor.y + offset * Math.cos(a), [], 200);
    }
    w.next = waypoint(w, goal);
  }
  const t = r.players.get(w.target);
  if (!visible(t)) w.target = null;
  else if (now >= w.reactAt) {
    const aim = Math.atan2(t.y - w.y, t.x - w.x) + w.error;
    const delta = Math.atan2(Math.sin(aim - w.angle), Math.cos(aim - w.angle));
    w.angle += Math.max(-easy.turn, Math.min(easy.turn, delta));
    if (Math.abs(delta) < 0.12 && now >= w.fireAt) {
      shoot(r, p, now, w, false, spec.damage);
      w.fireAt = now + spec.cadence;
    }
  }
  if (w.next && gap(w, w.next) > 8)
    move(w, { x: w.next.x - w.x, y: w.next.y - w.y, angle: w.angle }, [], Kit.classes.flanker.speed);
}

function view(p, viewer, now) {
  const { id, x, y, angle, bodyAngle, trackTravel } = p.wing;
  return { id, x, y, angle, bodyAngle, trackTravel, paint: p.paint, owner: p.id, team: p.team, wingSide: p.wingSide,
    goal: viewer.id === p.id && p.wing.until > now ? p.wing.goal : undefined };
}
module.exports = { order, step, view };
