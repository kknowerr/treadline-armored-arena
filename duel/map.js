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
  // Only these layouts are selectable. A single quadrant defines all four
  // approaches, including equal distances to cover, grass and portal exits.
  const mirrored = (boxes) =>
    boxes.flatMap(([x, y, w, h]) =>
      [...new Set([x, 5000 - x - w])].flatMap((left) =>
        [...new Set([y, 5000 - y - h])].map((top) => [left, top, w, h]),
      ),
    );
  function layout(title, hint, width, height, spawn, pad, cover, grass) {
    const bounds = { x: 2500 - width / 2, y: 2500 - height / 2, w: width, h: height };
    return {
      title, hint, bounds, spawn,
      walls: [...frame(bounds), ...mirrored(cover)],
      grass: mirrored(grass),
      pads: [pad[1], 5000 - pad[1]].flatMap((y) => [pad[0], 5000 - pad[0]].map((x) => ({ x, y }))),
    };
  }
  const arenas = {
    yard: layout("Motor Pool", "Open middle · covered flanks", 2000, 1300, 350, [1610, 2280], [
      [1940, 2200, 200, 70],
      [2260, 2120, 75, 220],
      [1700, 2420, 90, 160],
      [1820, 2010, 220, 65],
    ], [
      [2390, 1890, 220, 160],
      [1550, 1950, 230, 170],
      [1740, 2200, 140, 140],
    ]),
    foundry: layout("Switchback", "Close quarters · winding lanes", 1800, 1200, 480, [1730, 2160], [
      [2210, 2350, 90, 300],
      [1840, 2230, 230, 80],
      [2190, 2020, 80, 200],
      [2410, 2140, 180, 80],
      [1710, 2440, 130, 120],
    ], [
      [2390, 2320, 220, 110],
      [1840, 1980, 210, 160],
      [1660, 2260, 120, 120],
    ]),
    badlands: layout("Proving Ground", "Long sightlines · scattered cover", 2100, 1400, 600, [1590, 2070], [
      [1690, 2420, 95, 160],
      [2070, 2110, 135, 95],
      [2280, 2280, 100, 90],
      [2440, 1930, 120, 90],
    ], [
      [1780, 1940, 200, 130],
      [2110, 2430, 160, 140],
      [1490, 2300, 130, 170],
    ]),
    crossroads: layout("Four Corners", "Four gates · central courtyard", 2000, 1400, 540, [1640, 1950], [
      [2190, 2230, 205, 100],
      [2190, 2330, 100, 80],
      [1800, 2050, 90, 240],
      [2050, 1940, 260, 70],
      [1690, 2460, 135, 80],
    ], [
      [2380, 2060, 240, 120],
      [2000, 2140, 130, 165],
      [2340, 2380, 105, 105],
    ]),
  };
  // Draw without replacement and avoid a repeat across shuffle boundaries.
  function nextArena(room) {
    if (!room.rotation.length) room.rotation = Object.keys(arenas);
    const choices = room.rotation.filter((id) => id !== room.map);
    const id = choices[Math.floor(Math.random() * choices.length)];
    room.rotation.splice(room.rotation.indexOf(id), 1);
    return id;
  }
  const lanes = { 1: [0], 2: [-85, 85], 3: [-150, 0, 150],
    4: [-360,-120,120,360], 5: [-480,-240,0,240,480], 6: [-600,-360,-120,120,360,600] };
  function spawnPoint(name, team, teamSize, lane) {
    if (name==="switchyard" || name==="scrapyard") {
      const pad=zoneLayout(name).west[lane], x=team?5000-pad.x:pad.x, y=pad.y;
      return {x,y,spawnX:x,spawnY:y};
    }
    const offset = (maps[name]?.spawn || arenas.yard.spawn);
    const x = 2500 + (team ? offset : -offset);
    const y = 2500 + lanes[teamSize][lane];
    return { x, y, spawnX: x, spawnY: y };
  }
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
  // Teleporters, in the order top left, top right, bottom left, bottom right.
  field.pads = [
    { x: 1130, y: 1780 },
    { x: 3870, y: 1780 },
    { x: 1130, y: 3220 },
    { x: 3870, y: 3220 },
  ];
  // Two freight yards share a perimeter. The team layout has protected
  // staging lanes. The free-for-all opens the outer ring for respawns.
  const stacks = [
    [1020,1540,290,75], [1430,1780,80,260], [1710,1260,80,280],
    [1910,1870,300,70], [2170,1430,220,80], [2450,1770,100,220],
    [1650,2300,260,80], [2110,2150,75,185], [2420,2420,160,160]
  ];
  const weeds = [[750,1240,210,150],[1300,2170,180,155],[1820,1590,195,160],
    [2210,1970,170,145],[2260,2400,125,200]];
  const depot = layout("Depot", "Wide approaches around the loading bays",4000,2800,1740,[780,1650],
    [...stacks,[1050,1840,80,310],[1190,2350,95,300]],weeds);
  const freight = layout("Freight", "A loop around the container stacks",4000,2800,1740,[780,1650],
    [...stacks,[1000,1960,240,75],[910,2370,75,260]],weeds);
  freight.spawns = mirrored([[650,1250,0,0],[1480,1270,0,0],[1990,2130,0,0],
    [680,2180,0,0],[1260,1790,0,0]]).map(([x,y]) => ({x,y}));
  // Switchyard uses the same world origin as the other arenas.
  const world = ([x,y,...size]) => [1300+x,1700+y,...size];
  const points = coords => coords.map(world).map(([x,y]) => ({x,y}));
  const control = {
    bounds: {x:1300,y:1700,w:2400,h:1600},
    radius:165, centerRadius:205, shopRadius:145,
    points: points([[1200, 350], [1200, 1250]]),
    shops: points([[175, 800], [1200, 800], [2225, 800]]),
    vents: points([[530, 460], [530, 1140], [1870, 460], [1870, 1140]]),
    gates: [[738.5, 318.5, 68, 235], [738.5, 1046.5, 68, 235], [1593.5, 318.5, 68, 235], [1593.5, 1046.5, 68, 235]].map(world),
    walls: mirrored([
      [125, 245, 265, 62],
      [310, 307, 80, 130],
      [495, 105, 74, 180],
      [825, 170, 68, 115],
      [430, 543, 76, 180],
      [626, 640, 176, 60],
      [927, 530, 60, 165],
    ].map(world)),
    grass: mirrored([
      [713, 755, 155, 90],
      [108, 445, 180, 122],
      [553, 240, 170, 122],
      [845, 478, 76, 150],
      [495, 22, 238, 76],
      [962, 59, 142, 88],
    ].map(world)),
    // Every pad sits inside the open lane (y 752-848) between the two pillars
    // at x 430, so driving straight out never snags a corner.
    west:points([[108,770],[108,830],[200,800],[278,770],[278,830]]),
  };
  control.walls.unshift(...frame(control.bounds));
  // Scrapyard: a compact arena built around a contested middle. Bases sit far
  // enough apart that nobody shoots into the center from spawn. A gate of cover
  // in front of each base leaves a direct road plus two covered flanks.
  const scrap = {
    bounds:{x:500,y:1750,w:4000,h:1500},
    radius:165,centerRadius:205,shopRadius:175,
    points:[],
    shops:[{x:800,y:2500},{x:4200,y:2500}],
    vents:[{x:2150,y:2500},{x:2850,y:2500},{x:2500,y:1900},{x:2500,y:3100}],
    gates:[],
    corridors:[],
    // Circuits and ingots spawn here. Screws spread over the wider ring.
    core:{x:1950,y:2080,w:1100,h:840},
    ring:{x:1250,y:1830,w:2500,h:1340},
    cell:{x:2500,y:2500},
    // One-way teleporters: base pad to the exit nearer the middle.
    teleporters:[{pad:{x:620,y:2500},exit:{x:1750,y:2500}},{pad:{x:4380,y:2500},exit:{x:3250,y:2500}}],
    walls:mirrored([
      [1080,2150,70,230],[1280,1950,240,70],[1350,2250,70,130],[1560,2230,190,70],
      [1800,1830,70,190],[2050,2150,220,70],[2250,1980,70,130],[2445,2210,110,60],
      [2000,1750,90,60],
    ]),
    grass:mirrored([[1400,2040,170,120],[1650,1780,180,110],[2250,1780,160,110],[2270,2440,110,120],[870,1830,160,120],[1880,2330,100,110]]),
    west:[{x:750,y:2410},{x:750,y:2590},{x:900,y:2500}],
  };
  scrap.walls.unshift(...frame(scrap.bounds));
  const maps = { ...arenas, range, field, depot, freight, switchyard: control, scrapyard: scrap };
  // The objective layout for a map name. Defaults to the map in use.
  const zoneLayout = (name = map.name) => name === "scrapyard" ? scrap : control;
  function setGates(walls, levels, layout = walls.map === scrap ? scrap : control) {
    const mask = levels.map(v=>Number(v>0)).join("");
    if (walls.mask === mask) return;
    walls.mask = mask;
    walls.gates = layout.gates.filter((_,i)=>levels[i]>0);
    collect(walls);
  }
  function atShop(p, overtime, layout = zoneLayout()) {
    return p.alive && layout.shops.some(({x,y},i)=>
      !(overtime && i===1) && Math.hypot(p.x-x,p.y-y)<=layout.shopRadius);
  }
  // Side to side, then up and down, then corner to corner.
  const PAIRINGS = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ];
  // The pads in use "elapsed" ms into a round, each with its partner and colour.
  function portals(elapsed) {
    const pads = map.pads;
    if (!pads.length) return [];
    const { cycle, colors } = kit.demo.portal,
      round = Math.floor((Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0) / cycle),
      pairs = PAIRINGS[round % PAIRINGS.length];
    return pads.map((pad, i) => {
      const k = pairs.findIndex((pair) => pair.includes(i)),
        partner = pads[pairs[k].find((j) => j !== i)];
      return { ...pad, partner, color: colors[k], changesIn: (round + 1) * cycle - Math.max(0, elapsed || 0) };
    });
  }
  // Cover is a grid of small pieces that can be carved away. "covers" holds each
  // wall's grid. The border has none and can't be damaged.
  const { cell: CELL } = kit.demo.wall;
  for (const m of Object.values(maps)) {
    m.border = m.walls.slice(0, 4);
    m.covers = m.walls.slice(4).map(([x, y, w, h], id) => {
      const cols = Math.round(w / CELL),
        rows = Math.round(h / CELL);
      return { id, x, y, w, h, cols, rows, cw: w / cols, ch: h / rows };
    });
    m.shapes = m.covers.map((cover) => ({ cover, gone: null, rects: null, code: "" }));
  }
  // A room's own walls. Each shape says which pieces of one wall are gone.
  // "code" is the same thing as text, which the host sends to browsers.
  function freshWalls(name) {
    const m = maps[name] || maps.yard;
    return collect({ map: m, shapes: [...m.shapes] });
  }
  // What collisions check: the box around each wall, then its remaining parts.
  function collect(walls) {
    const { border } = walls.map,
      damaged = walls.shapes.some((s) => s.gone);
    walls.groups = [
      ...border,
      ...walls.shapes.map(({ cover: { id, x, y, w, h }, rects }) => [x, y, w, h, id, rects]),
      ...(walls.gates || []),
      ...(walls.rocks || []),
    ];
    walls.standing = walls.groups.flatMap((g) => g[5] || [g]);
    walls.code = damaged ? walls.shapes.map((s) => s.code).join(".") : "";
    return walls;
  }
  const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  function shapeOf(cover, gone) {
    if (!gone?.some(Boolean)) return whole(cover);
    let code = "";
    for (let i = 0; i < gone.length; i += 6) {
      let n = 0;
      for (let k = 0; k < 6; k++) n = n * 2 + (gone[i + k] ? 1 : 0);
      code += DIGITS[n];
    }
    return { cover, gone, rects: boxes(cover, gone), code };
  }
  const whole = (cover) => ({ cover, gone: null, rects: null, code: "" });
  // The standing pieces as few boxes: runs along each row, joined downwards.
  function boxes({ x, y, cols, rows, cw, ch, id }, gone) {
    const done = [];
    let above = new Map();
    for (let row = 0; row < rows; row++) {
      const here = new Map();
      for (let col = 0; col < cols; col++) {
        if (gone[row * cols + col]) continue;
        const from = col;
        while (col + 1 < cols && !gone[row * cols + col + 1]) col++;
        const key = from + "," + col;
        let box = above.get(key);
        if (box) box[3] += ch;
        else {
          box = [x + from * cw, y + row * ch, (col + 1 - from) * cw, ch, id];
          done.push(box);
        }
        here.set(key, box);
      }
      above = here;
    }
    return done;
  }
  // Mountaineer's Rock Walls: boulders that block like cover until they break
  // or crumble. Each is a box whose wall number is "r" and its id, and which
  // its owner can drive over.
  function setRocks(walls, rocks) {
    walls.rocks = rocks.map((k) => [k.x - k.s / 2, k.y - k.s / 2, k.s, k.s, "r" + k.id, null, k.owner, !k.kind]);
    return collect(walls);
  }
  const isRock = (block) => typeof block === "string";
  // The rock this tank's own Rock Wall has under it, if any.
  function onOwnRock(p, r = 30) {
    return (map.groups || []).find((g) => g[6] && g[6] === p.id && near(g, p.x, p.y, r - 4));
  }
  // Takes pieces away from one wall, or puts them back.
  function carve(walls, id, cells, back = false) {
    const { cover, gone } = walls.shapes[id],
      next = gone ? gone.slice() : new Uint8Array(cover.cols * cover.rows);
    for (const i of cells) next[i] = back ? 0 : 1;
    walls.shapes[id] = shapeOf(cover, next);
    collect(walls);
  }
  // The browser rebuilds a room's walls from the host's text. Walls that did not
  // change keep their shape from "before".
  function wallsFrom(name, code, before) {
    const walls = freshWalls(name);
    if (!code) return walls;
    code.split(".").forEach((text, id) => {
      const old = before?.map === walls.map && before.shapes[id],
        { cover } = walls.shapes[id];
      if (!text) return;
      if (old?.code === text) {
        walls.shapes[id] = old;
        return;
      }
      const gone = new Uint8Array(cover.cols * cover.rows);
      for (let i = 0; i < gone.length; i++)
        gone[i] = (DIGITS.indexOf(text[Math.floor(i / 6)]) >> (5 - (i % 6))) & 1;
      walls.shapes[id] = shapeOf(cover, gone);
    });
    return collect(walls);
  }
  const middle = ({ x, y, cols, cw, ch }, i) => [
    x + ((i % cols) + 0.5) * cw,
    y + (Math.floor(i / cols) + 0.5) * ch,
  ];
  // Where pieces broke off between two versions of the same map, by wall.
  function broken(before, after) {
    return after.shapes.flatMap((shape, id) => {
      const old = before.shapes[id];
      if (shape === old || !shape.gone) return [];
      const spots = [];
      shape.gone.forEach((gone, i) => {
        if (gone && !old.gone?.[i]) spots.push(middle(shape.cover, i));
      });
      return spots.length ? [spots] : [];
    });
  }
  // The host runs rooms on different maps, so each tick and action picks one.
  function use(name, walls) {
    map.name = Object.hasOwn(maps, name) ? name : "yard";
    map.bounds = maps[map.name].bounds;
    const current = walls || (maps[map.name].intact ||= freshWalls(map.name));
    map.walls = current.standing;
    map.groups = current.groups;
    map.shapes = current.shapes;
    map.grass = maps[map.name].grass;
    map.target = maps[map.name].target;
    map.spawns = maps[map.name].spawns;
    map.pads = maps[map.name].pads || [];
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
  const near = ([a, b, w, h], x, y, r) =>
    x > a - r && x < a + w + r && y > b - r && y < b + h + r;
  function clear(x, y, r = 30, who) {
    return (
      inside(x, y, r) &&
      !map.groups.some(
        (group) =>
          !(who && group[6] === who) &&
          near(group, x, y, r) &&
          (!group[5] || group[5].some((box) => near(box, x, y, r))),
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
    if (clear(x, p.y, r, p.id)) p.x = x;
    if (clear(p.x, y, r, p.id)) p.y = y;
  }
  // First surface touched by a segment, with its normal and wall number. The
  // border has no number. "rocks" false lets the segment pass Rock Walls.
  function hit(x, y, ex, ey, rocks = true) {
    let best = null;
    const left = Math.min(x,ex), right = Math.max(x,ex),
      top = Math.min(y,ey), bottom = Math.max(y,ey);
    for (const group of map.groups) {
      if (group[0] > right || group[1] > bottom ||
          group[0]+group[2] < left || group[1]+group[3] < top) continue;
      if ((rocks === "sight" && group[7]) || (!rocks && group[6])) continue;
      const found = touch(group, x, y, ex, ey);
      if (!found || (best && found.t >= best.t)) continue;
      if (!group[5]) best = found;
      else
        for (const box of group[5]) {
          const part = touch(box, x, y, ex, ey);
          if (part && (!best || part.t < best.t)) best = part;
        }
    }
    return best;
  }
  function touch([a, b, w, h, block], x, y, ex, ey) {
    const dx = ex - x,
      dy = ey - y;
    if ((!dx && (x < a || x > a + w)) || (!dy && (y < b || y > b + h)))
      return null;
    const tx1 = dx ? (a - x) / dx : -Infinity,
      tx2 = dx ? (a + w - x) / dx : Infinity;
    const ty1 = dy ? (b - y) / dy : -Infinity,
      ty2 = dy ? (b + h - y) / dy : Infinity;
    const tx = Math.min(tx1, tx2),
      ty = Math.min(ty1, ty2),
      t = Math.max(0, tx, ty);
    if (t > 1 || t > Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2)))
      return null;
    return {
      block,
      t,
      x: x + dx * t,
      y: y + dy * t,
      nx: tx >= ty ? -Math.sign(dx) : 0,
      ny: tx < ty ? -Math.sign(dy) : 0,
    };
  }
  const map = {
    control, scrapyard: scrap, zoneLayout, setGates, atShop,
    arenas,
    nextArena,
    spawnPoint,
    use,
    inside,
    clear,
    hidden,
    slide,
    hit,
    freshWalls,
    wallsFrom,
    carve,
    setRocks,
    isRock,
    onOwnRock,
    broken,
    middle,
    portals,
  };
  use("yard");
  return map;
})();
if (typeof module !== "undefined") module.exports = DuelMap;
