// A local round trip can legitimately round to zero. Don't display an old
// sample as current if several consecutive probes went unanswered.
export function pingLabel(sample, now) {
  if (!sample) return "Measuring ping…";
  if (now - sample.at > 4500) return "Ping delayed";
  return "Ping " + sample.ms + " ms";
}

// Interpolate on server timestamps. A slow packet should not change tank speed.
export function networkClock() {
  let last, origin, drawnAt, cursor = -Infinity;
  // Time needed to keep the previous snapshot playable until its successor
  // arrives. The second largest in 48 ignores an isolated late delivery.
  const needs = new Float64Array(48);
  // Count separate starvation events, not every packet in a delayed batch.
  const stalls = new Float64Array(48);
  let slot = 0;
  const clock = {
    delay: 50, jitter: 0,
    sample(arrival, stamp) {
      const offset = arrival - stamp;
      const gap = last && stamp - last.stamp;
      if (!last || gap < 0 || gap > 300 || arrival - last.arrival > 300) {
        needs.fill(0);
        stalls.fill(0);
        slot = 0;
        origin = offset;
        cursor = -Infinity;
        clock.delay = 50;
        clock.jitter = 0;
      } else if (gap > 0) {
        const variation = Math.abs(arrival - last.arrival - gap);
        clock.jitter += (Math.min(variation, 100) - clock.jitter) / 10;
        // Follow the fastest recent delivery, letting the baseline drift slowly.
        origin = Math.min(origin + 0.15, offset);
        needs[slot] = arrival - origin - last.stamp;
        stalls[slot] = arrival - last.arrival > 85 ? needs[slot] : 0;
        slot = (slot + 1) % needs.length;
        let peak = 0, tail = 0;
        for (const need of needs) {
          if (need >= peak) {
            tail = peak;
            peak = need;
          } else if (need > tail) tail = need;
        }
        // Extend the usual ceiling only for recurring long gaps. The
        // third largest bounds the extra delay despite isolated outliers.
        let first = 0, second = 0, third = 0;
        if (tail > 85) for (const stall of stalls) {
          if (stall >= first) {
            third = second;
            second = first;
            first = stall;
          } else if (stall >= second) {
            third = second;
            second = stall;
          } else if (stall > third) third = stall;
        }
        const ceiling = Math.min(115, Math.max(85, third + 1));
        const target = Math.min(ceiling, Math.max(35 + 2 * clock.jitter, tail + 1));
        clock.delay += (target - clock.delay) * (target > clock.delay ? 0.45 : 0.08);
      }
      last = { arrival, stamp };
    },
    drawTime(now) {
      const target = Math.min(last.stamp, now - origin - clock.delay);
      const elapsed = now - drawnAt;
      // Ease small changes in buffer depth into the playback speed. A late
      // packet should not freeze the next frame or make a tank leap ahead.
      // After a long stall, resync immediately. Never predict unseen positions.
      if (Number.isFinite(cursor) && elapsed >= 0 && elapsed < 100 && target - cursor < 100) {
        const step = Math.max(elapsed * 0.9, Math.min(elapsed * 1.1, target - cursor));
        cursor = Math.min(last.stamp, cursor + step);
      } else {
        cursor = Math.max(cursor, target);
      }
      drawnAt = now;
      return cursor;
    },
  };
  return clock;
}

// Pure playback helpers. All timestamps below are on the simulation timeline.
// Stay on the straight segment accepted by the server, easing starts, stops
// and reversals without rounding a corner through cover.
export function movementShare(before, a, b, after, q, span, left, right) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (!(d2 > 0) || d2 > 80 ** 2 || span <= 0 || span > 100) return q;
  function tangent(p, base, dt, sign) {
    if (!p || p.hidden || p.life !== base.life || p.wingSide !== base.wingSide ||
        !p.alive || !(dt > 0 && dt <= 100)) return 1;
    const ratio = sign * ((p.x - base.x) * dx + (p.y - base.y) * dy) * span / (dt * d2);
    return ratio > 0 ? 2 * ratio / (1 + ratio) : 0;
  }
  const start = tangent(before, a, left, -1), end = tangent(after, b, right, 1);
  return q + q * (1 - q) * ((1 - q) * (start - 1) - q * (end - 1));
}

// A fresh round has already travelled one or more fixed steps when first seen.
// Reconstruct just that first segment. Never rewind an old round entering view
// or trace backwards through a turn. The first step happens on the birth tick.
export function firstFlight(b, begin, end, time) {
  if (!(b.born >= begin && b.born <= end && end > begin && end - begin <= 100) ||
      b.turn || b.seeking || !(b.travel > 0) || time >= end) return b;
  const start = Math.max(begin, b.born - 1000 / 60);
  if (time < start) return null;
  const travel = b.travel * ((time - start) / (end - start));
  const back = b.travel - travel;
  return { ...b, travel, x: b.x - Math.cos(b.angle) * back, y: b.y - Math.sin(b.angle) * back };
}

// A short-lived local streak joins the muzzle to the first server sample.
// It never creates a predicted entity, generates a hit or survives its input ack.
export function launchLength(age, speed, clearance) {
  if (age < 0 || age >= 100 || !(speed > 0)) return 0;
  return Math.min(clearance, speed / 60 * (1 - Math.exp(-(age + 4) / 18)));
}

// Each join starts a fresh sequence. A future unordered snapshot transport
// can pass complete states through the same gate before applying any changes.
export function snapshotGate() {
  let highest = -1;
  return seq => {
    if (!Number.isSafeInteger(seq) || seq <= highest) return false;
    highest = seq;
    return true;
  };
}

// One bar per meter refresh. Keep gaps between consecutive game updates
// separate from gaps between browser frames. Neither is a packet-loss count.
export function gapHistory() {
  let previousFrame, previousUpdate, framePeak = 0, updatePeak = 0;
  const history = [];
  return {
    frame(now) {
      if (previousFrame != null) framePeak = Math.max(framePeak, now - previousFrame);
      previousFrame = now;
    },
    update(now) {
      if (previousUpdate != null) updatePeak = Math.max(updatePeak, now - previousUpdate);
      previousUpdate = now;
    },
    read(now) {
      // Count an ongoing stall even if a new snapshot hasn't arrived yet.
      const updates = Math.max(updatePeak, now - (previousUpdate ?? now));
      history.push({updates:Math.round(updates), frames:Math.round(framePeak)});
      if (history.length > 12) history.shift();
      updatePeak = framePeak = 0;
      return history;
    },
  };
}


// Remaining fraction of the last predicted step. Only the display trails
// prediction. Never blend a teleport or a large reconciliation across cover.
export function stepRemainder(debt, dx, dy) {
  if (dx * dx + dy * dy > 80 ** 2) return 0;
  return Math.max(0, Math.min(1, 1 - debt / (1000 / 60)));
}
