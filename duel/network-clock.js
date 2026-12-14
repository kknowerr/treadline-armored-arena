// Interpolate on server timestamps. A slow packet should not change tank speed.
export function networkClock() {
  let last, origin, drawnAt, cursor = -Infinity;
  const clock = {
    delay: 50, jitter: 0,
    sample(arrival, stamp) {
      const offset = arrival - stamp;
      const gap = last && stamp - last.stamp;
      if (!last || gap < 0 || gap > 300 || arrival - last.arrival > 300) {
        origin = offset;
        cursor = -Infinity;
        clock.delay = 50;
        clock.jitter = 0;
      } else if (gap > 0) {
        const variation = Math.abs(arrival - last.arrival - gap);
        clock.jitter += (Math.min(variation, 100) - clock.jitter) / 10;
        // Follow the fastest recent delivery, letting the baseline drift slowly.
        origin = Math.min(origin + 0.15, offset);
        const target = Math.min(85, 35 + 2 * clock.jitter);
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
