// Shared arena geometry. Coordinates are world units and the two spawns mirror across x=2500.
const DuelMap = (() => {
  const bounds = { x: 1500, y: 1850, w: 2000, h: 1300 };
  const walls = [
    [1475, 1825, 2050, 25],
    [1475, 3150, 2050, 25],
    [1475, 1850, 25, 1300],
    [3500, 1850, 25, 1300],
  ];
  for (const [x, y, w, h] of [
    [1940, 2200, 200, 70],
    [2260, 2080, 75, 260],
    [1700, 2420, 90, 160],
  ]) {
    for (const left of new Set([x, 5000 - x - w]))
      for (const top of new Set([y, 5000 - y - h]))
        walls.push([left, top, w, h]);
  }
  function inside(x, y, r = 30) {
    return (
      x >= bounds.x + r &&
      x <= bounds.x + bounds.w - r &&
      y >= bounds.y + r &&
      y <= bounds.y + bounds.h - r
    );
  }
  function clear(x, y, r = 30) {
    return (
      inside(x, y, r) &&
      !walls.some(
        ([a, b, w, h]) =>
          x > a - r && x < a + w + r && y > b - r && y < b + h + r,
      )
    );
  }
  function slide(p, x, y, r = 30) {
    if (clear(x, p.y, r)) p.x = x;
    if (clear(p.x, y, r)) p.y = y;
  }
  // First surface touched by a segment, with its normal for reflection.
  function hit(x, y, ex, ey) {
    let best = null;
    for (const [a, b, w, h] of walls) {
      const dx = ex - x,
        dy = ey - y;
      if ((!dx && (x < a || x > a + w)) || (!dy && (y < b || y > b + h)))
        continue;
      const tx1 = dx ? (a - x) / dx : -Infinity,
        tx2 = dx ? (a + w - x) / dx : Infinity;
      const ty1 = dy ? (b - y) / dy : -Infinity,
        ty2 = dy ? (b + h - y) / dy : Infinity;
      const tx = Math.min(tx1, tx2),
        ty = Math.min(ty1, ty2),
        t = Math.max(0, tx, ty);
      if (
        t > 1 ||
        t > Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2)) ||
        (best && t >= best.t)
      )
        continue;
      best = {
        t,
        x: x + dx * t,
        y: y + dy * t,
        nx: tx >= ty ? -Math.sign(dx) : 0,
        ny: tx < ty ? -Math.sign(dy) : 0,
      };
    }
    return best;
  }
  return { bounds, walls, inside, clear, slide, hit };
})();
if (typeof module !== "undefined") module.exports = DuelMap;
