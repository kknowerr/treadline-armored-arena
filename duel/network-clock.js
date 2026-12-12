// Interpolate on server timestamps. A slow packet should not change tank speed.
export function networkClock() {
  let last, origin, cursor = -Infinity;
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
      cursor = Math.max(cursor, Math.min(last.stamp, now - origin - clock.delay));
      return cursor;
    },
  };
  return clock;
}
