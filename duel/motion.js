// Identical fixed-step motion on the host and the predicting browser.
const STEP = 1 / 60;
function move(p, input, other, speed) {
  if (!p.alive) return;
  const length = Math.hypot(input.x, input.y);
  if (!p.blitzEnd) p.angle = input.angle;
  if (!length || !speed) return;
  const step = (speed * STEP) / length;
  const x = Math.max(30, Math.min(4970, p.x + input.x * step));
  const y = Math.max(30, Math.min(4970, p.y + input.y * step));
  const clear = (x, y) =>
    !other?.alive || Math.hypot(x - other.x, y - other.y) >= 60;
  const oldX = p.x,
    oldY = p.y;
  if (clear(x, y)) {
    p.x = x;
    p.y = y;
  } else {
    if (clear(x, p.y)) p.x = x;
    if (clear(p.x, y)) p.y = y;
  }
  p.trackTravel = (p.trackTravel || 0) + Math.hypot(p.x - oldX, p.y - oldY);
  p.bodyAngle = Math.atan2(input.y, input.x);
}
if (typeof module !== "undefined") module.exports = { move, STEP };
