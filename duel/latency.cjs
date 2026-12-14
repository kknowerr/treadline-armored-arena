// Server-only history. Never accept a shot timestamp or target from a client.
const { randomBytes } = require("node:crypto");
const arena = require("./map.js");
const history = new WeakMap();
const probes = new WeakMap();
const MAX_MS = 65;

// A render hitch can deliver several samples together. Consuming one per
// tick at exactly the producer rate otherwise keeps that backlog forever.
function enqueue(queue, input, batchSize = 1) {
  queue.push(input);
  // A slow frame can legitimately contain several fixed steps.
  if (queue.length > Math.max(3, batchSize)) {
    // Keep a dash and the first sample of a fire press with its original aim.
    const stale = queue.findIndex((s, i) => {
      const next = queue[i + 1];
      return next && !Number.isFinite(s.dash) && (!s.fire || queue[i - 1]?.fire) &&
        s.x === next.x && s.y === next.y && s.fire === next.fire;
    });
    if (stale >= 0) queue.splice(stale, 1);
  }
  if (queue.length > 12) queue.shift();
}

function probe(ws) {
  const nonce = randomBytes(8);
  probes.set(ws, { nonce, at: performance.now() });
  ws.ping(nonce);
}

function acknowledge(ws, data) {
  const pending = probes.get(ws);
  if (!pending || !pending.nonce.equals(data)) return false;
  probes.delete(ws);
  const elapsed = performance.now() - pending.at;
  if (elapsed < 1000)
    ws.roundTrip = ws.roundTrip == null ? elapsed : 0.7 * ws.roundTrip + 0.3 * elapsed;
  return true;
}

function record(p, now) {
  if (!p.alive) return history.delete(p);
  const trail = history.get(p) || [];
  const last = trail.at(-1);
  // A blink, swap, respawn or pause breaks continuity.
  if (last && (last.life !== p.life || last.side !== p.wingSide ||
      now - last.time > 50 || now < last.time || Math.hypot(last.x - p.x, last.y - p.y) > 20))
    trail.length = 0;
  trail.push({ time: now, x: p.x, y: p.y, life: p.life, side: p.wingSide });
  if (trail.length > 7) trail.shift();
  history.set(p, trail);
}

function lookback(p) {
  return p.bot ? 0 : Math.min(MAX_MS, Math.max(0, (p.ws?.roundTrip || 0) / 2));
}

// Use one historical position, never a larger hitbox or a swept trail.
// Preserve current cover and never interpolate across a discontinuity.
function position(p, now, ms) {
  const trail = history.get(p);
  if (!trail || ms < 4 || !p.alive || p.spawnProtectedUntil > now) return p;
  const at = now - Math.min(MAX_MS, ms);
  let after = { time: now, x: p.x, y: p.y };
  for (let i = trail.length - 1; i >= 0; i--) {
    const before = trail[i];
    if (before.life !== p.life || before.side !== p.wingSide ||
        after.time - before.time > 50 || Math.hypot(before.x - after.x, before.y - after.y) > 20) return p;
    if (before.time <= at) {
      const f = (at - before.time) / Math.max(1, after.time - before.time);
      const x = before.x + (after.x - before.x) * f, y = before.y + (after.y - before.y) * f;
      if (Math.hypot(p.x - x, p.y - y) > 24 || arena.hit(x, y, p.x, p.y)) return p;
      return { x, y };
    }
    after = before;
  }
  return p;
}
module.exports = { enqueue, probe, acknowledge, record, lookback, position };
