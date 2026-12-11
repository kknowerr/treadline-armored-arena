// Breaks cover. Each room keeps the health of its own wall segments, and the
// border never breaks. How much each weapon does is in loadouts.js, under wall.
const arena = require("./map.js");
const { wall: SPEC } = require("./loadouts.js").demo;

// Damages one segment. "block" comes from arena.hit, and is undefined for the
// border.
function strike(r, block, amount, emit) {
  if (block === undefined || !(amount > 0)) return;
  r.walls ||= arena.freshWalls(r.map);
  if (!(r.walls.hp[block] > 0)) return;
  const standing = arena.wear(r.walls, block, amount);
  arena.use(r.map, r.walls);
  if (standing) return;
  emit(r, { type: "wall", block });
  if (r.mode === "ffa")
    (r.walls.fallen ||= new Map()).set(block, Date.now() + SPEC.regrow);
}
// Brings broken segments back, once no tank is in the way.
function regrow(r, now) {
  for (const [block, at] of r.walls?.fallen || []) {
    if (now < at) continue;
    const [x, y, w, h] = arena.blocks[block];
    const occupied = [...r.players.values()].some(
      (p) =>
        p.alive && p.x > x - 45 && p.x < x + w + 45 && p.y > y - 45 && p.y < y + h + 45,
    );
    if (occupied) continue;
    r.walls.fallen.delete(block);
    arena.mend(r.walls, block);
    arena.use(r.map, r.walls);
  }
}
// Everything within "radius" that passes "test", hardest near the middle.
function area(r, at, radius, amount, emit, { direct, flat, test = () => true } = {}) {
  for (const [x, y, w, h, block] of [...arena.walls]) {
    if (block === undefined) continue;
    const px = Math.max(x, Math.min(x + w, at.x)),
      py = Math.max(y, Math.min(y + h, at.y)),
      d = Math.hypot(px - at.x, py - at.y);
    if (d >= radius || !test(px, py)) continue;
    const share = flat || block === direct ? 1 : (1 - d / radius) * SPEC.splash;
    strike(r, block, amount * share, emit);
  }
}
// A sweep in front of a tank, from a sword or a hammer.
function sweep(r, p, angle, reach, halfAngle, amount, emit) {
  area(r, p, reach, amount, emit, {
    flat: true,
    test: (x, y) =>
      Math.cos(Math.atan2(y - p.y, x - p.x) - angle) >= Math.cos(halfAngle),
  });
}
// A beam that passes through every wall on its way.
function beam(r, p, angle, range, amount, emit) {
  const end = [p.x + Math.cos(angle) * range, p.y + Math.sin(angle) * range];
  for (const wall of [...arena.walls])
    if (wall[4] !== undefined && arena.crosses(wall, p.x, p.y, ...end))
      strike(r, wall[4], amount, emit);
}
// What a gun round does to the segment it stops at.
function round(r, b, block, radius, emit) {
  const { guns, rounds } = SPEC,
    type = b.breach ? "breach" : b.kind,
    amount = b.damage * (rounds[type] ?? guns[b.classId]);
  if (radius) area(r, b, radius, amount, emit, { direct: block });
  else strike(r, block, amount, emit);
}
module.exports = { regrow, strike, area, sweep, beam, round };
