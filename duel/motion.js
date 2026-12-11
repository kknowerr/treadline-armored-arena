// Identical fixed-step motion on the host and the predicting browser.
const terrain = typeof module !== "undefined" ? require("./map.js") : DuelMap;
const dashKit =
  typeof module !== "undefined" ? require("./loadouts.js") : DuelKit;
const STEP = 1 / 60;
// Whether the viewer can't see this tank: grass, smoke or Saboflage.
function unseen(p, viewer, fields, now) {
  if (
    p.cloakUntil > now &&
    Math.hypot(p.x - viewer.x, p.y - viewer.y) > dashKit.demo.saboflage.reveal
  )
    return true;
  const within = (tank, f, edge) =>
    Math.hypot(tank.x - f.x, tank.y - f.y) <= f.radius + edge;
  // Smoke hides whoever is inside from anyone whose hull is fully outside.
  if (
    fields.some(
      (f) =>
        f.mode === "smoke" &&
        f.end > now &&
        within(p, f, 0) &&
        !within(viewer, f, 30),
    )
  )
    return true;
  return terrain.hidden(p, viewer);
}
// The tank that blocks this one. A rushing Flanker drives through tanks, and
// for a moment longer so the end of a rush doesn't catch on a hull.
const RUSH_GRACE = 400;
function obstacle(p, other, now) {
  return [p, other].some((t) => t?.rushUntil + RUSH_GRACE > now) ? null : other;
}
// Whether Blitzkrieg has a clear, visible line to the other tank.
function blitzClear(p, other, fields, now) {
  return (
    !!other?.alive &&
    !other.hidden &&
    !unseen(other, p, fields, now) &&
    !terrain.hit(p.x, p.y, other.x, other.y)
  );
}
const blitzLocks = (p, other, fields, now) =>
  blitzClear(p, other, fields, now) &&
  Math.hypot(other.x - p.x, other.y - p.y) <= dashKit.demo.blitz.lock;
// Overlapping tanks can always drive apart, but never closer together.
function blocked(p, x, y, other) {
  if (!other?.alive) return false;
  const gap = Math.hypot(x - other.x, y - other.y);
  return gap < 60 && gap <= Math.hypot(p.x - other.x, p.y - other.y);
}
function startDash(p, angle, now) {
  if (
    !p.alive ||
    p.dashTicks > 0 ||
    (p.cooldowns.dash || 0) > now ||
    [p.stunnedUntil, p.blitzEnd, p.magneticUntil, p.hammerSwingUntil].some(
      (until) => until > now,
    ) ||
    p.siegeReadyAt ||
    p.hopTicks > 0 ||
    p.volleyEnd > now
  )
    return false;
  const cooldown = dashKit.dashCooldown(p);
  p.cooldowns.dash =
    Math.max(now, dashKit.dashFullAt(p)) +
    cooldown * (2 - dashKit.dashStore(p));
  p.dashTicks = dashKit.classes[p.classId].dash.ticks;
  p.dashAngle = angle;
  p.dashAt = now;
  return true;
}
// A dash launches hard and eases out. Steering resumes when it ends.
function dashStep(p, other, now) {
  if (!p.alive || !(p.dashTicks > 0) || p.stunnedUntil > now) return;
  const { ticks } = dashKit.classes[p.classId].dash,
    distance = dashKit.dashDistance(p),
    smash = dashKit.has(p, "smash"),
    wall = smash ? null : obstacle(p, other, now);
  const left = p.dashTicks / ticks,
    next = --p.dashTicks / ticks;
  const reach = distance * (left * left - next * next);
  const parts = Math.ceil(reach / 10);
  const oldX = p.x,
    oldY = p.y;
  for (let i = 0; i < parts; i++) {
    const x = p.x + (Math.cos(p.dashAngle) * reach) / parts,
      y = p.y + (Math.sin(p.dashAngle) * reach) / parts;
    if (blocked(p, x, y, wall)) break;
    terrain.slide(p, x, y);
    // The host turns this into damage, once per dash.
    if (smash && other?.alive && Math.hypot(p.x - other.x, p.y - other.y) < 60)
      p.dashTouch = true;
  }
  p.trackTravel = (p.trackTravel || 0) + Math.hypot(p.x - oldX, p.y - oldY);
  p.bodyAngle = p.dashAngle;
}
// The nearest place a tank can stand, so a hop never ends inside cover.
function openSpot(x, y, other) {
  const { bounds } = terrain;
  x = Math.max(bounds.x + 30, Math.min(bounds.x + bounds.w - 30, x));
  y = Math.max(bounds.y + 30, Math.min(bounds.y + bounds.h - 30, y));
  for (let r = 0; r <= 300; r += 10)
    for (let k = 0; k < (r ? 24 : 1); k++) {
      const a = (k * Math.PI) / 12,
        spot = { x: x + r * Math.cos(a), y: y + r * Math.sin(a) };
      if (
        terrain.clear(spot.x, spot.y) &&
        (!other?.alive || Math.hypot(spot.x - other.x, spot.y - other.y) >= 62)
      )
        return spot;
    }
  return { x, y };
}
// Where a hop aimed at this point would come down.
function hopTarget(p, x, y, other) {
  const { range } = dashKit.demo.hop,
    d = Math.hypot(x - p.x, y - p.y),
    scale = d > range ? range / d : 1;
  return openSpot(p.x + (x - p.x) * scale, p.y + (y - p.y) * scale, other);
}
function startHop(p, x, y, other) {
  const spot = hopTarget(p, x, y, other);
  p.hopX = spot.x;
  p.hopY = spot.y;
  p.hopTicks = dashKit.demo.hop.ticks;
  p.dashTicks = 0;
}
function hopStep(p, input, other) {
  if (!p.alive || !(p.hopTicks > 0)) return;
  const length = Math.hypot(input.x, input.y);
  if (length) {
    const step = (dashKit.demo.hop.steer * STEP) / length;
    p.hopX += input.x * step;
    p.hopY += input.y * step;
  }
  p.bodyAngle = Math.atan2(p.hopY - p.y, p.hopX - p.x);
  p.x += (p.hopX - p.x) / p.hopTicks;
  p.y += (p.hopY - p.y) / p.hopTicks;
  if (--p.hopTicks === 0) Object.assign(p, openSpot(p.x, p.y, other));
}
function move(p, input, other, speed, airborne = false) {
  if (!p.alive) return;
  const length = Math.hypot(input.x, input.y);
  if (!p.blitzEnd) p.angle = input.angle;
  if (!length || !speed) return;
  const step = (speed * STEP) / length;
  const x = Math.max(30, Math.min(4970, p.x + input.x * step));
  const y = Math.max(30, Math.min(4970, p.y + input.y * step));
  const passable = airborne ? terrain.inside : terrain.clear;
  const clear = (x, y) => !blocked(p, x, y, other);
  const oldX = p.x,
    oldY = p.y;
  if (passable(x, y) && clear(x, y)) {
    p.x = x;
    p.y = y;
  } else {
    if (passable(x, p.y) && clear(x, p.y)) p.x = x;
    if (passable(p.x, y) && clear(p.x, y)) p.y = y;
  }
  p.trackTravel = (p.trackTravel || 0) + Math.hypot(p.x - oldX, p.y - oldY);
  p.bodyAngle = Math.atan2(input.y, input.x);
}
if (typeof module !== "undefined") 
  module.exports = {
    move,
    startDash,
    dashStep,
    startHop,
    hopStep,
    hopTarget,
    unseen,
    obstacle,
    blitzClear,
    blitzLocks,
    STEP,
  };
