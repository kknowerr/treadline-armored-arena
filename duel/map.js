// Shared arena geometry. Coordinates are world units and the two spawns mirror across x=2500.
const DuelMap = (() => {
  const kit =
    typeof module !== "undefined" ? require("./loadouts.js") : DuelKit;
  const frame = ({ x, y, w, h }) => [
    [x - 25, y - 25, w + 50, 25],
    [x - 25, y + h, w + 50, 25],
    [x - 25, y, 25, h],
    [x + w, y, 25, h],
  ];
  const yard = { bounds: { x: 1500, y: 1850, w: 2000, h: 1300 } };
  yard.walls = frame(yard.bounds);
  for (const [x, y, w, h] of [
    [1940, 2200, 200, 70],
    [2260, 2080, 75, 260],
    [1700, 2420, 90, 160],
  ]) {
    for (const left of new Set([x, 5000 - x - w]))
      for (const top of new Set([y, 5000 - y - h]))
        yard.walls.push([left, top, w, h]);
  }
  // Tall grass hides a tank from anyone outside the same patch. The patches
  // mirror across both axes, like the walls.
  yard.grass = [];
  for (const [x, y, w, h] of [
    [2390, 1890, 220, 160],
    [1550, 1950, 230, 170],
  ])
    for (const left of new Set([x, 5000 - x - w]))
      for (const top of new Set([y, 5000 - y - h]))
        yard.grass.push([left, top, w, h]);
  // Training ground: an open lane around the target, with cover on both sides.
  const range = {
    bounds: { x: 1300, y: 1700, w: 2700, h: 1600 },
    target: { x: 2850, y: 2500 },
  };
  range.walls = [
    ...frame(range.bounds),
    [2250, 1960, 260, 70],
    [3050, 1920, 75, 260],
    [1700, 2100, 90, 160],
    [2300, 2850, 75, 260],
    [2700, 2960, 260, 70],
    [1750, 2800, 200, 70],
  ];
  range.grass = [
    [1880, 2290, 230, 160],
    [2360, 2600, 230, 160],
  ];
  // Free-for-all: a wider arena, with spawns spread around it.
  const mirrored = (boxes) =>
    boxes.flatMap(([x, y, w, h]) =>
      [...new Set([x, 5000 - x - w])].flatMap((left) =>
        [...new Set([y, 5000 - y - h])].map((top) => [left, top, w, h]),
      ),
    );
  const field = { bounds: { x: 900, y: 1400, w: 3200, h: 2200 } };
  field.walls = [
    ...frame(field.bounds),
    ...mirrored([
      [1250, 1720, 240, 70],
      [1650, 1950, 75, 260],
      [2080, 1600, 75, 240],
      [1200, 2180, 90, 180],
      [1960, 2270, 220, 70],
      [1520, 2430, 75, 140],
      [2380, 2030, 240, 70],
      [2440, 2440, 120, 120],
    ]),
  ];
  field.grass = mirrored([
    [1500, 1480, 240, 170],
    [2390, 1720, 220, 170],
    [1000, 2410, 180, 180],
    [1780, 2420, 180, 160],
  ]);
  field.spawns = mirrored([
    [1020, 1520, 0, 0],
    [1900, 1500, 0, 0],
    [1040, 2060, 0, 0],
    [1860, 2060, 0, 0],
  ]).map(([x, y]) => ({ x, y }));
  const maps = { yard, range, field };
  // Cover is cut into segments that break one at a time: [x, y, w, h, number].
  // The border has no number and can't be damaged.
  const { hp: HP, size: SIZE } = kit.demo.wall;
  for (const m of Object.values(maps)) {
    m.blocks = [];
    for (const [x, y, w, h] of m.walls.slice(4)) {
      const cols = Math.max(1, Math.floor(w / SIZE)),
        rows = Math.max(1, Math.floor(h / SIZE));
      for (let row = 0; row < rows; row++)
        for (let col = 0; col < cols; col++)
          m.blocks.push([
            x + (w * col) / cols,
            y + (h * row) / rows,
            w / cols,
            h / rows,
            m.blocks.length,
          ]);
    }
    m.border = m.walls.slice(0, 4);
    m.walls = [...m.border, ...m.blocks];
  }
  // A room's own walls: the health of every segment, and what still stands.
  function freshWalls(name) {
    const m = maps[name] || maps.yard;
    return { map: m, hp: m.blocks.map(() => HP), standing: m.walls, stages: "" };
  }
  // 0 intact, 1 cracked, 2 crumbling, 3 gone.
  const stageOf = (hp) => (hp <= 0 ? 3 : hp <= HP / 3 ? 2 : hp <= (2 * HP) / 3 ? 1 : 0);
  // Returns whether the segment still stands.
  function wear(walls, block, amount) {
    const before = stageOf(walls.hp[block]);
    walls.hp[block] -= amount;
    const stage = stageOf(walls.hp[block]);
    if (stage !== before) walls.stages = walls.hp.map(stageOf).join("");
    if (stage === 3) stand(walls, (i) => walls.hp[i] > 0);
    return stage < 3;
  }
  function mend(walls, block) {
    walls.hp[block] = HP;
    walls.stages = walls.hp.map(stageOf).join("");
    stand(walls, (i) => walls.hp[i] > 0);
  }
  function stand(walls, up) {
    const { border, blocks } = walls.map;
    walls.standing = [...border, ...blocks.filter(([, , , , i]) => up(i))];
  }
  // The browser rebuilds a room's walls from the stages the host sends.
  function wallsFrom(name, stages) {
    const walls = freshWalls(name);
    if (stages) {
      walls.stages = stages;
      stand(walls, (i) => stages[i] !== "3");
    }
    return walls;
  }
  // The host runs rooms on different maps, so each tick and action picks one.
  function use(name, walls) {
    map.name = Object.hasOwn(maps, name) ? name : "yard";
    map.bounds = maps[map.name].bounds;
    map.blocks = maps[map.name].blocks;
    map.walls = walls?.standing || maps[map.name].walls;
    map.stages = walls?.stages || "";
    map.grass = maps[map.name].grass;
    map.target = maps[map.name].target;
    map.spawns = maps[map.name].spawns;
  }
  function inside(x, y, r = 30) {
    const { bounds } = map;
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
      !map.walls.some(
        ([a, b, w, h]) =>
          x > a - r && x < a + w + r && y > b - r && y < b + h + r,
      )
    );
  }
  const patch = (p) =>
    map.grass.find(
      ([x, y, w, h]) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h,
    );
  // Tanks that are almost touching always see each other.
  function hidden(p, viewer) {
    const cover = patch(p);
    return (
      !!cover &&
      cover !== patch(viewer) &&
      Math.hypot(p.x - viewer.x, p.y - viewer.y) > 100
    );
  }
  function slide(p, x, y, r = 30) {
    if (clear(x, p.y, r)) p.x = x;
    if (clear(p.x, y, r)) p.y = y;
  }
  const crosses = (wall, x, y, ex, ey) => !!surface([wall], x, y, ex, ey);
  // First surface touched by a segment, with its normal and block number.
  const hit = (x, y, ex, ey) => surface(map.walls, x, y, ex, ey);
  function surface(walls, x, y, ex, ey) {
    let best = null;
    for (const [a, b, w, h, block] of walls) {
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
        block,
        t,
        x: x + dx * t,
        y: y + dy * t,
        nx: tx >= ty ? -Math.sign(dx) : 0,
        ny: tx < ty ? -Math.sign(dy) : 0,
      };
    }
    return best;
  }
  const map = {
    use,
    inside,
    clear,
    hidden,
    slide,
    hit,
    crosses,
    freshWalls,
    wallsFrom,
    wear,
    mend,
  };
  use("yard");
  return map;
})();
if (typeof module !== "undefined") module.exports = DuelMap;
