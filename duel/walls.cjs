// Breaks cover, piece by piece. Each room keeps its own walls, and the border
// never breaks. How much each weapon does is in loadouts.js, under wall.
const arena = require("./map.js");
const { wall: SPEC, rock: ROCK, rivet: RIVET } = require("./loadouts.js").demo;

// Rock Wall boulders have health instead of pieces. Explosives hurt them most.
function syncRocks(r) {
  r.walls ||= arena.freshWalls(r.map);
  arena.setRocks(r.walls, r.rocks || []);
  arena.use(r.map, r.walls);
}
function hurtRock(r, block, amount) {
  const rock = (r.rocks || []).find((k) => "r" + k.id === block);
  if (!rock) return;
  rock.hp -= amount;
  if (rock.hp > 0) return;
  r.rocks = r.rocks.filter((k) => k !== rock);
  syncRocks(r);
  (r.rockEvents ||= []).push({ type: "rockBreak", x: rock.x, y: rock.y });
}
// Rocks crumble when their time is up.
function expireRocks(r, now) {
  if (!r.rocks?.length || !r.rocks.some((k) => now >= k.end)) return;
  r.rocks = r.rocks.filter((k) => now < k.end);
  syncRocks(r);
}
function blastRocks(r, { x, y }, radius, amount) {
  for (const rock of [...(r.rocks || [])])
    if (Math.hypot(rock.x - x, rock.y - y) < radius + rock.s / 2) hurtRock(r, "r" + rock.id, amount);
}

// Damages the pieces of one wall near a point. "force" gives the damage by
// distance from it, and SPEC.tough destroys a piece.
function wear(r, id, x, y, radius, force) {
  r.walls ||= arena.freshWalls(r.map);
  const { cover, gone } = r.walls.shapes[id],
    { cols, rows, cw, ch } = cover,
    worn = ((r.walls.worn ||= [])[id] ||= new Float32Array(cols * rows)),
    out = [];
  const span = (at, size, count) => [
    Math.max(0, Math.floor((at - radius) / size)),
    Math.min(count - 1, Math.floor((at + radius) / size)),
  ];
  const [c0, c1] = span(x - cover.x, cw, cols),
    [r0, r1] = span(y - cover.y, ch, rows);
  for (let row = r0; row <= r1; row++)
    for (let col = c0; col <= c1; col++) {
      const i = row * cols + col;
      if (gone?.[i]) continue;
      const [px, py] = arena.middle(cover, i);
      worn[i] += force(Math.hypot(px - x, py - y), px, py);
      if (worn[i] >= SPEC.tough) out.push(i);
    }
  if (out.length) remove(r, id, out);
}
function remove(r, id, cells) {
  const { cover, gone } = r.walls.shapes[id],
    left = gone ? gone.slice() : new Uint8Array(cover.cols * cover.rows);
  for (const i of cells) left[i] = 1;
  cells.push(...crumbs(cover, left));
  arena.carve(r.walls, id, cells);
  arena.use(r.map, r.walls);
  if (r.mode === "ffa")
    (r.walls.fallen ||= []).push({ id, cells, at: Date.now() + SPEC.regrow });
}
// Bits left hanging that are too small to count as cover.
function crumbs({ cols, rows }, gone) {
  const seen = gone.slice(),
    loose = [];
  for (let i = 0; i < seen.length; i++) {
    if (seen[i]) continue;
    const part = [i];
    seen[i] = 1;
    for (let k = 0; k < part.length; k++) {
      const c = part[k] % cols,
        row = Math.floor(part[k] / cols);
      for (const [n, ok] of [
        [part[k] - 1, c > 0],
        [part[k] + 1, c < cols - 1],
        [part[k] - cols, row > 0],
        [part[k] + cols, row < rows - 1],
      ])
        if (ok && !seen[n]) {
          seen[n] = 1;
          part.push(n);
        }
    }
    if (part.length < SPEC.crumb) loose.push(...part);
  }
  return loose;
}
// Brings broken pieces back, once no tank is near that wall.
function regrow(r, now) {
  if (!r.walls?.fallen?.length || now < r.walls.fallen[0].at) return;
  r.walls.fallen = r.walls.fallen.filter(({ id, cells, at }) => {
    if (now < at) return true;
    const { x, y, w, h } = r.walls.shapes[id].cover;
    for (const p of r.players.values())
      if (p.alive && p.x > x - 45 && p.x < x + w + 45 && p.y > y - 45 && p.y < y + h + 45)
        return true;
    for (const i of cells) r.walls.worn[id][i] = 0;
    arena.carve(r.walls, id, cells, true);
    return false;
  });
  arena.use(r.map, r.walls);
}
// A hole with slightly ragged edges, in every wall it reaches.
function crater(r, { x, y }, radius, rockDamage = ROCK.crater) {
  blastRocks(r, { x, y }, radius, rockDamage);
  for (const { cover } of arena.shapes) {
    const dx = Math.max(cover.x - x, 0, x - cover.x - cover.w),
      dy = Math.max(cover.y - y, 0, y - cover.y - cover.h);
    if (Math.hypot(dx, dy) < radius)
      wear(r, cover.id, x, y, radius, (d) =>
        d < radius * (0.88 + 0.12 * Math.random()) ? SPEC.tough : 0,
      );
  }
}
// Meltdown wears every piece of cover within "radius" by "amount".
function melt(r, { x, y }, radius, amount, rockWear = amount) {
  blastRocks(r, { x, y }, radius, rockWear);
  for (const { cover } of arena.shapes) {
    const dx = Math.max(cover.x - x, 0, x - cover.x - cover.w),
      dy = Math.max(cover.y - y, 0, y - cover.y - cover.h);
    if (Math.hypot(dx, dy) < radius) wear(r, cover.id, x, y, radius, (d) => (d < radius ? amount : 0));
  }
}
// Where rays across a swing first meet a wall.
function reached(p, angle, reach, halfAngle, count) {
  const spots = [];
  for (let i = 0; i < count; i++) {
    const a = angle + halfAngle * ((2 * i) / (count - 1) - 1),
      hit = arena.hit(p.x, p.y, p.x + Math.cos(a) * reach, p.y + Math.sin(a) * reach);
    if (hit?.block !== undefined && !arena.isRock(hit.block)) spots.push({ ...hit, d: hit.t * reach });
  }
  return spots;
}
// A sword peels a strip off everything along its swing.
function slash(r, p, angle, reach, halfAngle, depth) {
  for (const spot of reached(p, angle, reach, halfAngle, 41)) crater(r, spot, depth);
}
// A hammer leaves one big dent where it lands first.
function smash(r, p, angle, reach, halfAngle, radius) {
  const [first] = reached(p, angle, reach, halfAngle, 15).sort((a, b) => a.d - b.d);
  if (first) crater(r, first, radius);
}
// A beam bores a straight tunnel through every wall on its way.
function beam(r, p, angle, range, width) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  for (const rock of [...(r.rocks || [])]) {
    const along = (rock.x - p.x) * cos + (rock.y - p.y) * sin,
      off = Math.abs((rock.y - p.y) * cos - (rock.x - p.x) * sin);
    if (along > 0 && along < range && off < width + rock.s / 2) hurtRock(r, "r" + rock.id, ROCK.crater);
  }
  for (const { cover } of arena.shapes) {
    const { x, y, w, h } = cover;
    wear(r, cover.id, x + w / 2, y + h / 2, Math.max(w, h), (_, px, py) => {
      const along = (px - p.x) * cos + (py - p.y) * sin,
        off = Math.abs((py - p.y) * cos - (px - p.x) * sin);
      return along > 0 && along < range && off < width ? SPEC.tough : 0;
    });
  }
}
// Explosive rounds carve a hole. The rest chip at the wall they stop at.
function round(r, b, wall) {
  const type = b.breach ? "breach" : b.kind,
    { guns, rounds, craters, chip } = SPEC;
  if (craters[type]) return crater(r, wall || b, craters[type], b.damage * ROCK.blast);
  if (!wall || wall.block === undefined) return;
  if (arena.isRock(wall.block)) {
    const explosive = type === "hesh" || type === "breach";
    // Sapper's rivets do double damage to rocks, plates and Ramparts.
    const rivet = b.classId === "sapper" ? RIVET.deployables : 1;
    const scale = explosive ? ROCK.blast : type === "minigun" ? SPEC.minigunRock : Math.max(1, rounds[type] ?? 1);
    if (r.training?.view?.drill && b.owner === r.training.target.id) {
      const k = r.rocks?.find(k => "r"+k.id === wall.block);
      if (k?.owner === r.training.player.id) r.training.signal(k.kind);
    }
    return hurtRock(r, wall.block, b.damage * rivet * scale);
  }
  const amount = b.damage * (rounds[type] ?? guns[b.classId]) * (type === "shell" ? SPEC.shellWear : 1);
  wear(r, wall.block, wall.x, wall.y, chip, (d) =>
    d < 8 ? amount : Math.max(0, (amount * (chip - d)) / (chip - 8)),
  );
}
module.exports = { melt, regrow, crater, slash, smash, beam, round, syncRocks, hurtRock, expireRocks, blastRocks };
