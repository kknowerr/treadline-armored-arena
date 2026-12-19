import { palettes, drawTheme } from "./themes.js";
// Distance rings around the training target, for checking damage at range.
function drawRange(ctx, target, color = "#7f8f93") {
  ctx.fillStyle = color;
  ctx.font = "14px 'Black Ops One', sans-serif";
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
// A small, repeating slab texture keeps the floor fixed in world space. Only
// build the grain and worn edges when the arena changes.
let deck;
function deckTile() {
  if (deck?.name === DuelMap.name) return deck.tile;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 400;
  const c = tile.getContext("2d", { alpha: false });
  c.fillStyle = { foundry: "#a3acb2", badlands: "#dcc7aa", crossroads: "#adbfbb" }[DuelMap.name] || "#b5bfc4";
  c.fillRect(0, 0, 400, 400);
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * 200, y = (i >> 1) * 200;
    c.fillStyle = i % 3 ? "#16314907" : "#fff8ec09";
    c.fillRect(x, y, 200, 200);
    c.strokeStyle = "#203c501f";
    c.strokeRect(x + 0.5, y + 0.5, 199, 199);
    c.strokeStyle = "#f6faff36";
    c.strokeRect(x + 1.5, y + 1.5, 197, 197);
    for (let j = 1; j < 4; j++) {
      c.fillStyle = "#1430420b";
      c.fillRect(x + j * 50, y, 1, 200);
      c.fillRect(x, y + j * 50, 200, 1);
    }
    for (const a of [7, 190])
      for (const b of [7, 190]) {
        c.fillStyle = "#ffffff55";
        c.fillRect(x + a, y + b + 1, 3, 3);
        c.fillStyle = "#20364a55";
        c.fillRect(x + a, y + b, 3, 3);
      }
  }
  for (let i = 0; i < 4200; i++) {
    c.fillStyle = i % 2 ? "#fff9e521" : "#1c384914";
    c.fillRect(noise(i) * 400, noise(i + 4210) * 400, i % 17 ? 1.5 : 5, 1);
  }
  deck = { name: DuelMap.name, tile };
  return tile;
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
  ctx.save();
  ctx.translate(2500, 2500);
  ctx.fillStyle = "#f5faf566";
  for (let i = 0; i < 32; i++) {
    ctx.fillRect(99, -2, i % 8 ? 5 : 15, 4);
    ctx.rotate(Math.PI / 16);
  }
  ctx.restore();
  if (DuelMap.spawns) return;
  for (const side of [0, 1]) {
    const sx = DuelMap.spawnPoint(DuelMap.name, side, 1, 0).x;
    ctx.save();
    ctx.translate(sx, 2500);
    if (side) ctx.rotate(Math.PI);
    ctx.strokeStyle = "#f6f8ed8c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (const sign of [-1, 1]) {
      ctx.moveTo(-38, sign * 62);
      ctx.lineTo(-62, sign * 62);
      ctx.lineTo(-62, sign * 38);
      for (const notch of [72, 92]) {
        ctx.moveTo(notch, 19 * sign);
        ctx.lineTo(notch + 15, 0);
      }
    }
    ctx.stroke();
    ctx.restore();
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
      seams: new Path2D(),
      top: new Path2D(),
      foot: new Path2D(),
      bolts: new Path2D(),
      rubble: new Path2D(),
    };
  // Skip decoration on breached panels so a seam never bridges a hole.
  if (!gone) {
    const count = Math.ceil(Math.max(w, h) / 88);
    for (let i = 1; i < count; i++) {
      if (w > h) look.seams.rect(x + w * i / count, y + 6, 2, h - 12);
      else look.seams.rect(x + 3, y + h * i / count, w - 6, 2);
    }
    for (let i = 0; i < 3; i++) look.seams.rect(x + 10, y + 13 + i * 5, 18, 2.5);
  }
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
  ctx.fillStyle = "#10253955";
  for (const [a, b, w, h] of border) ctx.fillRect(a + 3, b + 5, w, h);
  ctx.translate(6, 10);
  for (const { body } of all) ctx.fill(body);
  ctx.translate(-6, -10);
  for (const [a, b, w, h] of border) {
    ctx.fillStyle = "#293c4b";
    ctx.fillRect(a, b, w, h);
    ctx.fillStyle = "#627886";
    ctx.fillRect(a + 3, b + 3, w - 6, h - 10);
    ctx.fillStyle = "#cbdae1";
    ctx.fillRect(a + 4, b + 3, w - 8, 3);
  }
  ctx.lineWidth = 4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#293c4b";
  const steel = ctx.createLinearGradient(0, 1850, 0, 3150);
  steel.addColorStop(0, "#718692");
  steel.addColorStop(1, "#485d6b");
  for (const { body, top, foot, bolts, seams } of all) {
    for (const [color, part] of [
      [steel, body],
      ["#30445188", seams],
      ["#cbdae1", top],
      ["#293c4b", foot],
      ["#ffad59", bolts],
    ]) {
      ctx.fillStyle = color;
      ctx.fill(part);
    }
    ctx.stroke(body);
  }
}
// Use the simulation rectangles for both views so the drawn cover matches collisions.
export function drawYard(ctx, camera, width = ctx.canvas.width, height = ctx.canvas.height, theme, time) {
  if (palettes[theme])
    return drawTheme(ctx, camera, width, height, palettes[theme], time, lookOf, drawRange);
  const { x, y, w, h } = DuelMap.bounds;
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  const right = camera.x + width, bottom = camera.y + height;
  if (camera.x < x || camera.y < y || right > x + w || bottom > y + h) {
    ctx.fillStyle = "#394855";
    ctx.fillRect(camera.x, camera.y, width, height);
  }
  const tile = deckTile();
  // Overlap the last pixel to avoid hairlines when the camera pans at fractional zoom.
  for (let a = x; a < Math.min(right, x + w); a += tile.width)
    for (let b = y; b < Math.min(bottom, y + h); b += tile.height) {
      if (a + tile.width < camera.x || b + tile.height < camera.y) continue;
      const tw = Math.min(tile.width, x + w - a), th = Math.min(tile.height, y + h - b);
      ctx.drawImage(tile, 0, 0, tw, th, a, b, tw + 1, th + 1);
    }
  ctx.strokeStyle = "#f5faf566";
  ctx.lineWidth = 3;
  if (DuelMap.target) drawRange(ctx, DuelMap.target);
  else {
    paintDistrict(ctx, x, y, w, h);
    drawLanes(ctx, x, w);
  }
  ctx.fillStyle = "#829979";
  for (const [a, b, width, height] of DuelMap.grass) {
    ctx.beginPath();
    ctx.roundRect(a, b, width, height, 18);
    ctx.fill();
  }
  drawWalls(ctx);
  ctx.restore();
}
// Cover shadows: the floor no one on your team can see, the same area where
// the host hides enemies. Each eye casts a shadow from every wall box; a spot
// is shaded only when it is in every teammate's shadow.
const REACH = 6000;
let shade = null;
function castFrom(eye) {
  const path = new Path2D();
  for (const wall of DuelMap.walls) {
    if (wall[7]) continue; // Mountaineer boulders block movement only, not sight.
    const [a, b, w, h] = wall;
    if (eye.x > a && eye.x < a + w && eye.y > b && eye.y < b + h) continue;
    const c = [[a, b], [a + w, b], [a + w, b + h], [a, b + h]];
    // Outward normals of the edges c0-c1, c1-c2, c2-c3, c3-c0.
    const out = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [c[i], c[(i + 1) % 4]];
      // Only edges facing away from the eye cast the shadow.
      if (out[i][0] * (eye.x - p[0]) + out[i][1] * (eye.y - p[1]) >= 0) continue;
      const far = ([x, y]) => {
        const dx = x - eye.x, dy = y - eye.y, d = Math.hypot(dx, dy) || 1;
        return [x + (dx / d) * REACH, y + (dy / d) * REACH];
      };
      const [fq, fp] = [far(q), far(p)];
      path.moveTo(p[0], p[1]);
      path.lineTo(q[0], q[1]);
      path.lineTo(fq[0], fq[1]);
      path.lineTo(fp[0], fp[1]);
      path.closePath();
    }
  }
  return path;
}
export function drawCoverShadows(ctx, camera, eyes) {
  if (!eyes.length || typeof document === "undefined") return;
  // Each teammate composites a full mask. Rasterize only that translucent
  // layer at half resolution, leaving the playfield and hit geometry intact.
  const width = Math.ceil(ctx.canvas.width / 2), height = Math.ceil(ctx.canvas.height / 2);
  shade ||= document.createElement("canvas");
  if (shade.width !== width || shade.height !== height) {
    shade.width = width;
    shade.height = height;
  }
  const s = shade.getContext("2d");
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = "source-over";
  s.clearRect(0, 0, width, height);
  const m = ctx.getTransform();
  s.scale(width / ctx.canvas.width, height / ctx.canvas.height);
  s.transform(m.a, m.b, m.c, m.d, m.e, m.f);
  s.translate(-camera.x, -camera.y);
  s.fillStyle = "#0b1520";
  eyes.forEach((eye, i) => {
    // Later eyes keep only the shadow they share with the earlier ones.
    s.globalCompositeOperation = i ? "destination-in" : "source-over";
    s.fill(castFrom(eye), "nonzero");
  });
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.34;
  ctx.drawImage(shade, 0, 0, ctx.canvas.width, ctx.canvas.height);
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
    // Bolted hatch rim and painted chevrons, like the lane arrows on the floor.
    ctx.fillStyle = "#2b353b";
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      ctx.fillRect(Math.cos(a) * (radius + 3) - 2, Math.sin(a) * (radius + 3) - 2, 4, 4);
    }
    ctx.strokeStyle = "#ecf7fb";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "square";
    ctx.lineJoin = "miter";
    for (const dx of [-5, 6]) {
      ctx.beginPath();
      ctx.moveTo(dx - 5, -8);
      ctx.lineTo(dx + 3, 0);
      ctx.lineTo(dx - 5, 8);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
// Blades go over the tanks, so you can see yourself standing in the grass.
const foliage = new WeakMap();
export function drawGrass(ctx, camera, time, width, height, theme) {
  const colors = palettes[theme];
  let patches = foliage.get(DuelMap.grass);
  if (!patches) {
    patches = DuelMap.grass.map(([x, y, w, h], index) => {
      // Scattered clumps, not a stamped grid: each tuft gets its own size,
      // blade count and fan, and the edges thin out like real growth.
      const paths = [new Path2D(), new Path2D()];
      const count = Math.round((w * h) / 300);
      for (let i = 0; i < count; i++) {
        const seed = i * 37 + index * 977;
        const a = 6 + noise(seed) * (w - 12), b = 14 + noise(seed + 1) * (h - 16);
        const edge = Math.min(a, w - a, b, h - b);
        if (edge < 14 && noise(seed + 2) > edge / 14) continue;
        const size = 0.6 + noise(seed + 3) * 0.75, blades = 2 + Math.floor(noise(seed + 4) * 4);
        const tilt = (noise(seed + 5) - 0.5) * 0.6;
        const path = paths[noise(seed + 6) > 0.78 ? 1 : 0];
        for (let k = 0; k < blades; k++) {
          const fan = tilt + (k / Math.max(1, blades - 1) - 0.5) * 1.3;
          const len = (9 + noise(seed + 7 + k) * 9) * size;
          path.moveTo(a, b);
          path.quadraticCurveTo(
            a + Math.sin(fan) * len * 0.3, b - len * 0.6,
            a + Math.sin(fan) * len, b - Math.cos(fan) * len,
          );
        }
      }
      return { x, y, w, h, paths };
    });
    foliage.set(DuelMap.grass, patches);
  }
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.78;
  for (const { x, y, w, h, paths } of patches) {
    if (x + w < camera.x || y + h < camera.y || x > camera.x + width || y > camera.y + height) continue;
    ctx.save();
    ctx.translate(x - camera.x, y - camera.y);
    const lean = time ? Math.sin(time / 650 + x / 190 + y / 260) * 0.03 : 0;
    ctx.transform(1, 0, lean, 1, -lean * h / 2, 0);
    ctx.strokeStyle = colors?.grass ?? "#416649";
    ctx.stroke(paths[0]);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = colors?.rim ?? "#b8ce86";
    ctx.stroke(paths[1]);
    ctx.globalAlpha = 0.78;
    ctx.restore();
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
export function drawRadar(ctx, local, players, drones, ping, now, between, storm, top, wing, control) {
  const bounds = DuelMap.bounds,
    w = between ? Math.max(68, Math.min(86, innerHeight * 0.2)) : Math.min(170, innerWidth * 0.29);
  ctx.save();
  if (between) ctx.translate((innerWidth - w) / 2, ["switchyard","scrapyard"].includes(DuelMap.name)?20:14);
  else ctx.translate(innerWidth - w - 15, top);
  const scale = drawMap(ctx, w, local, players, drones);
  if(control&&!control.stage){
    const map=DuelMap.control;
    const ot=control.ot;
    for(const p of ot?[map.shops[1]]:map.points){
      const x=(p.x-bounds.x)*scale,y=(p.y-bounds.y)*scale;
      ctx.beginPath();ctx.arc(x,y,(ot?map.centerRadius:map.radius)*scale,0,2*Math.PI);
      ctx.strokeStyle="#ffcd6c";ctx.lineWidth=1.5;ctx.stroke();
    }
  }else if(control){
    const map=DuelMap.scrapyard;
    if(!control.rig&&control.focus){
      const a=control.focus
      ctx.beginPath();ctx.arc((a.x-bounds.x)*scale,(a.y-bounds.y)*scale,7,0,Math.PI*2);ctx.strokeStyle='#8deeff';ctx.lineWidth=2;ctx.stroke()
    }
    const cell=control.cell
    if(!control.rig&&cell&&['live','carried'].includes(cell.state)){
      ctx.beginPath();ctx.arc((cell.x-bounds.x)*scale,(cell.y-bounds.y)*scale,4.5,0,Math.PI*2);ctx.fillStyle='#ffe681';ctx.fill()
      ctx.strokeStyle='#10202d';ctx.lineWidth=1.5;ctx.stroke()
    }
    for(const p of control.rig?[control.core,...control.guns].filter(u=>u.hp):[...control.nodes,...control.drops,map.shops[0]]){
      const x=(p.x-bounds.x)*scale,y=(p.y-bounds.y)*scale;
      if(p.ready>control.elapsed)continue;
      ctx.beginPath();ctx.arc(x,y,control.rig?p.core?5:3:3,0,2*Math.PI);
      ctx.fillStyle=p.cargo?'#ffe681':p===map.shops[0]?'#56daff':['#ffb452','#4de6dc','#cfa3ff'][p.k]||'#ff7060';ctx.fill()
    }
  }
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
  if (wing) {
    ctx.save();
    ctx.translate((wing.x - bounds.x) * scale, (wing.y - bounds.y) * scale);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#ffe38d";
    ctx.strokeStyle = "#12292e";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeRect(-4, -4, 8, 8);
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
    ctx.font = 18 / zoom + "px 'Black Ops One', sans-serif";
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
