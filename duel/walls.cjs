// Breaks cover, piece by piece. Each room keeps its own walls, and the border
// never breaks. How much each weapon does is in loadouts.js, under wall.
const arena = require("./map.js");
const { wall: SPEC } = require("./loadouts.js").demo;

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
function crater(r, { x, y }, radius) {
  for (const { cover } of arena.shapes) {
    const dx = Math.max(cover.x - x, 0, x - cover.x - cover.w),
      dy = Math.max(cover.y - y, 0, y - cover.y - cover.h);
    if (Math.hypot(dx, dy) < radius)
      wear(r, cover.id, x, y, radius, (d) =>
        d < radius * (0.88 + 0.12 * Math.random()) ? SPEC.tough : 0,
      );
  }
}
// Where rays across a swing first meet a wall.
function reached(p, angle, reach, halfAngle, count) {
  const spots = [];
  for (let i = 0; i < count; i++) {
    const a = angle + halfAngle * ((2 * i) / (count - 1) - 1),
      hit = arena.hit(p.x, p.y, p.x + Math.cos(a) * reach, p.y + Math.sin(a) * reach);
    if (hit?.block !== undefined) spots.push({ ...hit, d: hit.t * reach });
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
  if (craters[type]) return crater(r, wall || b, craters[type]);
  if (!wall || wall.block === undefined) return;
  const amount = b.damage * (rounds[type] ?? guns[b.classId]);
  wear(r, wall.block, wall.x, wall.y, chip, (d) =>
    d < 8 ? amount : Math.max(0, (amount * (chip - d)) / (chip - 8)),
  );
}
module.exports = { regrow, crater, slash, smash, beam, round };
