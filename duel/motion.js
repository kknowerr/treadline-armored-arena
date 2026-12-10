// Identical fixed-step motion on the host and the predicting browser.
const terrain = typeof module !== "undefined" ? require("./map.js") : DuelMap;
const dashKit =
  typeof module !== "undefined" ? require("./loadouts.js") : DuelKit;
const STEP = 1 / 60;
function startDash(p, angle, now) {
  if (
    !p.alive ||
    (p.cooldowns.dash || 0) > now ||
    [p.stunnedUntil, p.blitzEnd, p.magneticUntil, p.hammerSwingUntil].some(
      (until) => until > now,
    ) ||
    p.siegeReadyAt ||
    p.volleyEnd > now
  )
    return false;
  p.cooldowns.dash = now + dashKit.dashCooldown(p);
  p.dashTicks = dashKit.classes[p.classId].dash.ticks;
  p.dashAngle = angle;
  p.dashAt = now;
  return true;
}
// A dash launches hard and eases out. Steering resumes when it ends.
function dashStep(p, other, now) {
  if (!p.alive || !(p.dashTicks > 0) || p.stunnedUntil > now) return;
  const { distance, ticks } = dashKit.classes[p.classId].dash;
  const left = p.dashTicks / ticks,
    next = --p.dashTicks / ticks;
  const reach = distance * (left * left - next * next);
  const parts = Math.ceil(reach / 10);
  const oldX = p.x,
    oldY = p.y;
  for (let i = 0; i < parts; i++) {
    const x = p.x + (Math.cos(p.dashAngle) * reach) / parts,
      y = p.y + (Math.sin(p.dashAngle) * reach) / parts;
    if (other?.alive) {
      const gap = Math.hypot(x - other.x, y - other.y);
      if (gap < 60 && gap < Math.hypot(p.x - other.x, p.y - other.y)) break;
    }
    terrain.slide(p, x, y);
  }
  p.trackTravel = (p.trackTravel || 0) + Math.hypot(p.x - oldX, p.y - oldY);
  p.bodyAngle = p.dashAngle;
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
  const clear = (x, y) =>
    !other?.alive || Math.hypot(x - other.x, y - other.y) >= 60;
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
  module.exports = { move, startDash, dashStep, STEP };
