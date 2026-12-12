// Distance rings around the training target, for checking damage at range.
function drawRange(ctx, target) {
  ctx.fillStyle = "#7f8f93";
  ctx.font = "14px 'Black Ops One', system-ui";
  ctx.textAlign = "center";
  for (const distance of [200, 400, 600, 900, 1200]) {
    ctx.beginPath();
    ctx.arc(target.x, target.y, distance, Math.PI * 0.8, Math.PI * 1.2);
    ctx.stroke();
    ctx.fillText(distance, target.x - distance, target.y - 8);
  }
}
// Painted markings stay beneath the tracks, grass and destructible cover.
function paintDistrict(ctx, x, y, w, h) {
  const id = DuelMap.name;
  ctx.save();
  if (id === "foundry") {
    ctx.fillStyle = "#52677438";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#a96e3099";
    ctx.lineWidth = 12;
    ctx.beginPath();
    for (const rail of [2310, 2690])
      for (let i = x + 15; i < x + w - 30; i += 42) {
        ctx.moveTo(i, rail - 13);
        ctx.lineTo(i + 20, rail + 13);
      }
    ctx.stroke();
    ctx.strokeStyle = "#67798266";
    ctx.lineWidth = 3;
    for (const dx of [-54, -38, 38, 54]) ctx.strokeRect(2500 + dx, y, 1, h);
  } else if (id === "badlands") {
    ctx.fillStyle = "#e9bb7966";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#b186532e";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (const { cover: c } of DuelMap.shapes) {
      const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      for (const r of [22, 48, 78]) {
        ctx.moveTo(cx + c.w / 2 + r, cy);
        ctx.ellipse(cx, cy, c.w / 2 + r, c.h / 2 + r * 0.8, 0, 0, Math.PI * 2);
      }
    }
    ctx.stroke();
  } else if (id === "crossroads") {
    ctx.fillStyle = "#65958932";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#eff5ed66";
    ctx.fillRect(x, 2410, w, 180);
    ctx.fillRect(2410, y, 180, h);
    ctx.strokeStyle = "#567c7880";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(2500, 2500, 182, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([25, 20]);
    ctx.strokeRect(2410, y, 180, h);
  }
  ctx.restore();
}
function drawLanes(ctx, x, w) {
  for (const cy of [2350, 2650]) {
    ctx.setLineDash([18, 22]);
    ctx.beginPath();
    ctx.moveTo(x + 50, cy);
    ctx.lineTo(x + w - 50, cy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(2500, 2500, 95, 0, Math.PI * 2);
  ctx.stroke();
  if (DuelMap.spawns) return;
  for (const side of [0, 1]) {
    const sx = DuelMap.spawnPoint(DuelMap.name, side, 1, 0).x;
    ctx.strokeStyle = "#a5b3b5";
    ctx.strokeRect(sx - 62, 2438, 124, 124);
  }
}
// Repeatable scatter, so cracks and rubble stay put between frames.
const noise = (seed) => {
  const n = Math.sin(seed * 127.1) * 43758.5453;
  return n - Math.floor(n);
};
// The outline of a wall after damage. Broken edges are rounded off, and the
// wall's own corners stay square.
function outline({ cover: { x, y, cols, rows, cw, ch }, gone }) {
  const path = new Path2D();
  if (!gone) {
    path.rect(x, y, cols * cw, rows * ch);
    return path;
  }
  const solid = (c, r) =>
      c >= 0 && r >= 0 && c < cols && r < rows && !gone[r * cols + c],
    wide = cols + 1,
    // Open edges, clockwise around the solid pieces: start corner to end corners.
    from = new Map(),
    edge = (a, b) => from.set(a, [...(from.get(a) || []), b]);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (!solid(c, r)) continue;
      const a = r * wide + c;
      if (!solid(c, r - 1)) edge(a, a + 1);
      if (!solid(c + 1, r)) edge(a + 1, a + 1 + wide);
      if (!solid(c, r + 1)) edge(a + 1 + wide, a + wide);
      if (!solid(c - 1, r)) edge(a + wide, a);
    }
  const spot = (a) => [x + (a % wide) * cw, y + Math.floor(a / wide) * ch],
    corners = new Set([0, cols, rows * wide, rows * wide + cols]),
    half = (a, b) => {
      const [ax, ay] = spot(a),
        [bx, by] = spot(b);
      return [(ax + bx) / 2, (ay + by) / 2];
    },
    // Where two pieces only touch at a corner, turning right keeps them apart.
    right = new Map([[1, wide], [wide, -1], [-1, -wide], [-wide, 1]]),
    take = (a, step) => {
      const ends = from.get(a),
        at = Math.max(0, ends.indexOf(a + right.get(step)));
      const [end] = ends.splice(at, 1);
      if (!ends.length) from.delete(a);
      return end;
    };
  while (from.size) {
    const first = from.keys().next().value,
      second = take(first, 1);
    let a = first,
      b = second;
    path.moveTo(...half(a, b));
    do {
      const next = b === first && !from.has(b) ? second : take(b, b - a);
      if (corners.has(b)) path.lineTo(...spot(b));
      if (next - b === b - a || corners.has(b)) path.lineTo(...half(b, next));
      else path.quadraticCurveTo(...spot(b), ...half(b, next));
      [a, b] = [b, next];
    } while (a !== first || b !== second);
    path.closePath();
  }
  return path;
}
// Each wall's drawing, worked out again only when a piece breaks off.
const looks = new WeakMap();
function lookOf(shape) {
  if (looks.has(shape)) return looks.get(shape);
  const { cover, gone } = shape,
    { id, x, y, w, h, cols, rows, cw, ch } = cover,
    look = {
      body: outline(shape),
      top: new Path2D(),
      foot: new Path2D(),
      bolts: new Path2D(),
      rubble: new Path2D(),
    };
  for (let c = 0; c < cols; c++) {
    if (!gone?.[c]) look.top.rect(x + c * cw, y + 3, cw + 0.5, 3);
    if (!gone?.[(rows - 1) * cols + c])
      look.foot.rect(x + c * cw, y + h - 7, cw + 0.5, 7);
  }
  for (const [c, left] of [[0, x + 5], [cols - 1, x + w - 18]])
    if (!gone?.[(rows - 1) * cols + c]) look.bolts.rect(left, y + h - 9, 13, 4);
  gone?.forEach((broken, i) => {
    const seed = id * 997 + i;
    if (!broken || noise(seed) < 0.6) return;
    const size = 2 + 5 * noise(seed + 0.3);
    look.rubble.rect(
      x + ((i % cols) + noise(seed + 0.5)) * cw - size / 2,
      y + (Math.floor(i / cols) + noise(seed + 0.7)) * ch - size / 2,
      size,
      size * 0.8,
    );
  });
  looks.set(shape, look);
  return look;
}
function drawWalls(ctx) {
  const all = DuelMap.shapes.map(lookOf),
    border = DuelMap.walls.slice(0, 4);
  ctx.fillStyle = "#929fa1";
  for (const { rubble } of all) ctx.fill(rubble);
  ctx.fillStyle = "#899697";
  for (const [a, b, w, h] of border) ctx.fillRect(a + 3, b + 5, w, h);
  ctx.translate(3, 5);
  for (const { body } of all) ctx.fill(body);
  ctx.translate(-3, -5);
  for (const [a, b, w, h] of border) {
    ctx.fillStyle = "#48585c";
    ctx.fillRect(a, b, w, h);
    ctx.fillStyle = "#839298";
    ctx.fillRect(a + 3, b + 3, w - 6, h - 10);
    ctx.fillStyle = "#bdc9ca";
    ctx.fillRect(a + 4, b + 3, w - 8, 3);
  }
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#48585c";
  for (const { body, top, foot, bolts } of all) {
    for (const [color, part] of [
      ["#839298", body],
      ["#bdc9ca", top],
      ["#48585c", foot],
      ["#d5b574", bolts],
    ]) {
      ctx.fillStyle = color;
      ctx.fill(part);
    }
    ctx.stroke(body);
  }
}
// Use the simulation rectangles for both views so the drawn cover matches collisions.
export function drawYard(ctx, camera) {
  const { x, y, w, h } = DuelMap.bounds;
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  ctx.fillStyle = "#9aa5a7";
  ctx.fillRect(x - 1800, y - 1500, w + 3600, 1500);
  ctx.fillRect(x - 1800, y + h, w + 3600, 1500);
  ctx.fillRect(x - 1800, y, 1800, h);
  ctx.fillRect(x + w, y, 1800, h);
  ctx.strokeStyle = "#b3bdbe";
  ctx.lineWidth = 3;
  if (DuelMap.target) drawRange(ctx, DuelMap.target);
  else {
    paintDistrict(ctx, x, y, w, h);
    drawLanes(ctx, x, w);
  }
  ctx.fillStyle = "#b9c9a4";
  for (const [a, b, width, height] of DuelMap.grass) {
    ctx.beginPath();
    ctx.roundRect(a, b, width, height, 18);
    ctx.fill();
  }
  drawWalls(ctx);
  ctx.restore();
}
// Teleporter pads. Each pair shares a colour, a dotted line joins them on the
// minimap, and the rims flash in the last two seconds before the pairs change.
let portalTime = 0;
export function drawPortals(ctx, camera, elapsed, time) {
  portalTime = elapsed;
  const { radius } = DuelKit.demo.portal;
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  for (const pad of DuelMap.portals(elapsed)) {
    const soon = pad.changesIn < 2000 && Math.floor(time / 150) % 2;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.fillStyle = "#59646a";
    ctx.beginPath();
    ctx.arc(0, 0, radius + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pad.color;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = soon ? "#fff" : pad.color;
    ctx.lineWidth = 4;
    ctx.stroke();
    // A swirl that turns toward the partner pad.
    ctx.rotate(Math.atan2(pad.partner.y - pad.y, pad.partner.x - pad.x));
    ctx.lineWidth = 3;
    ctx.strokeStyle = pad.color;
    for (let k = 0; k < 3; k++) {
      const turn = time / 400 + (k * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.6, turn, turn + 1.3);
      ctx.stroke();
    }
    ctx.fillStyle = "#ecf7fb";
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(2, -8);
    ctx.lineTo(2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
// Blades go over the tanks, so you can see yourself standing in the grass.
export function drawGrass(ctx, camera) {
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  ctx.lineCap = "round";
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.75;
  for (const [shade, color] of ["#6f8f57", "#88a76b"].entries()) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [a, b, width, height] of DuelMap.grass)
      for (let row = 0; row * 20 + 24 <= height; row++)
        for (let col = 0; col * 18 + 16 <= width; col++) {
          if ((row + col) % 2 !== shade) continue;
          const jitter = ((row * 7 + col * 13) % 9) - 4,
            x = a + 10 + col * 18 + jitter,
            y = b + 22 + row * 20;
          for (const lean of [-6, 1, 7]) {
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x, y - 10, x + lean, y - 17 + Math.abs(lean));
          }
        }
    ctx.stroke();
  }
  ctx.restore();
}
// Shared by the minimap and the Orbital Strike map. Opponents show only in sight.
function drawMap(ctx, w, local, players, drones) {
  const bounds = DuelMap.bounds,
    scale = w / bounds.w,
    h = bounds.h * scale,
    size = Math.max(1, w / 420);
  ctx.fillStyle = "#21343cea";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#cedcdb";
  ctx.strokeRect(0, 0, w, h);
  for (const [color, boxes] of [
    ["#55754a", DuelMap.grass],
    ["#73878b", DuelMap.walls],
  ]) {
    ctx.fillStyle = color;
    for (const [a, b, width, height] of boxes)
      ctx.fillRect(
        (a - bounds.x) * scale,
        (b - bounds.y) * scale,
        Math.max(1, width * scale),
        Math.max(1, height * scale),
      );
  }
  function marker(p, color, r) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(
      (p.x - bounds.x) * scale,
      (p.y - bounds.y) * scale,
      r,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.lineWidth = Math.max(1, size);
  ctx.setLineDash([3 * size, 3 * size]);
  for (const pad of DuelMap.portals(portalTime)) {
    marker(pad, pad.color, 3 * size);
    ctx.strokeStyle = pad.color;
    ctx.beginPath();
    ctx.moveTo((pad.x - bounds.x) * scale, (pad.y - bounds.y) * scale);
    ctx.lineTo((pad.partner.x - bounds.x) * scale, (pad.partner.y - bounds.y) * scale);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const d of drones) marker(d, "#f1bd60", 2 * size);
  for (const p of players)
    if (
      p.alive &&
      (p.team === local.team || !DuelMap.hit(local.x, local.y, p.x, p.y))
    )
      marker(
        p,
        p.id === local.id
          ? "#50cdff"
          : p.team === local.team
            ? "#2c8fc4"
            : "#ff867b",
        3.3 * size,
      );
  return scale;
}
// "between" puts the map between the two health bars, clear of touch buttons.
export function drawRadar(ctx, local, players, drones, ping, now, between, storm, top) {
  const bounds = DuelMap.bounds,
    w = between ? 130 : Math.min(170, innerWidth * 0.29);
  ctx.save();
  if (between) ctx.translate((innerWidth - w) / 2, 14);
  else ctx.translate(innerWidth - w - 15, top);
  const scale = drawMap(ctx, w, local, players, drones);
  if (storm) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, bounds.h * scale);
    ctx.clip();
    ctx.translate(-bounds.x * scale, -bounds.y * scale);
    ctx.scale(scale, scale);
    stormShape(ctx, storm, "#a45be080", 2 / scale);
    ctx.restore();
  }
  if (ping?.until > now) {
    const x = (ping.x - bounds.x) * scale,
      y = (ping.y - bounds.y) * scale;
    ctx.strokeStyle = "#67fbff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 4 + (now % 600) / 100, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
// Tints everything outside the safe circle.
function stormShape(ctx, storm, fill, width) {
  const { x, y, w, h } = DuelMap.bounds;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.rect(x - 1800, y - 1500, w + 3600, h + 3000);
  ctx.moveTo(storm.x + storm.r, storm.y);
  ctx.arc(storm.x, storm.y, storm.r, 0, Math.PI * 2);
  ctx.fill("evenodd");
  ctx.strokeStyle = "#c08bf2";
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(storm.x, storm.y, storm.r, 0, Math.PI * 2);
  ctx.stroke();
}
export function drawStorm(ctx, camera, storm, now, zoom) {
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  stormShape(
    ctx,
    storm,
    "rgba(92,38,140," + (0.36 + 0.04 * Math.sin(now / 260)) + ")",
    7 / zoom,
  );
  // Where the circle will stop before it closes.
  const { hold } = DuelKit.demo.storm;
  if (storm.r > hold) {
    ctx.strokeStyle = "#7b3fb0";
    ctx.lineWidth = 2 / zoom;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(storm.x, storm.y, hold, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
// Numbered rings are queued shots. The plain ring follows the cursor.
export function drawStrikeMarks(ctx, camera, zoom, local, fields, cursor, now) {
  const { radius } = DuelKit.demo.orbital;
  function ring(p, label, fill) {
    const x = p.x - camera.x,
      y = p.y - camera.y;
    ctx.strokeStyle = ctx.fillStyle = "#c2551f";
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.globalAlpha = fill;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    // Labels keep their size on screen.
    ctx.font = 18 / zoom + "px 'Black Ops One', system-ui";
    ctx.textAlign = "center";
    ctx.fillText(label, x, y + 6 / zoom);
  }
  ctx.save();
  let waiting = 0;
  for (const f of fields)
    if (f.mode === "orbital" && f.owner === local.id && f.born > now)
      ring(f, ++waiting, 0.15);
  if (cursor) ring(cursor, "", 0.1);
  ctx.restore();
}
