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
  for (const sx of [2150, 2850]) {
    ctx.strokeStyle = "#a5b3b5";
    ctx.strokeRect(sx - 62, 2438, 124, 124);
  }
}
// Repeatable scatter, so cracks and rubble stay put between frames.
const noise = (seed) => {
  const n = Math.sin(seed * 127.1) * 43758.5453;
  return n - Math.floor(n);
};
// Which sides of each standing segment are open, worked out once per change.
const edges = new WeakMap();
function openSides(walls) {
  if (!edges.has(walls)) {
    const solid = (x, y) =>
      walls.some(([a, b, w, h]) => x > a && x < a + w && y > b && y < b + h);
    edges.set(
      walls,
      walls.map(([a, b, w, h, block]) =>
        block === undefined
          ? [1, 1, 1, 1]
          : [
              !solid(a - 2, b + h / 2),
              !solid(a + w + 2, b + h / 2),
              !solid(a + w / 2, b - 2),
              !solid(a + w / 2, b + h + 2),
            ].map(Number),
      ),
    );
  }
  return edges.get(walls);
}
function drawWalls(ctx) {
  const { walls, blocks, stages } = DuelMap,
    open = openSides(walls);
  for (let i = 0; i < blocks.length; i++)
    if (stages[i] === "3") drawRubble(ctx, blocks[i]);
  ctx.fillStyle = "#899697";
  for (const [a, b, w, h] of walls) ctx.fillRect(a + 3, b + 5, w, h);
  ctx.fillStyle = "#48585c";
  for (const [a, b, w, h] of walls) ctx.fillRect(a, b, w, h);
  for (const [i, [a, b, w, h, block]] of walls.entries()) {
    const [left, right, top, bottom] = open[i],
      stage = Number(stages[block] || 0),
      x = a + 3 * left,
      y = b + 3 * top,
      width = w - 3 * (left + right),
      height = h - 3 * top - 7 * bottom;
    ctx.fillStyle = ["#839298", "#7b898e", "#6d797d"][stage];
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "#bdc9ca";
    if (top) ctx.fillRect(x, y, width, 3);
    ctx.fillStyle = "#d5b574";
    if (bottom && left) ctx.fillRect(a + 5, b + h - 9, 13, 4);
    if (bottom && right) ctx.fillRect(a + w - 18, b + h - 9, 13, 4);
    if (stage) drawCracks(ctx, a, b, w, h, block, stage);
  }
}
// Cracked segments split from the middle. Crumbling ones also lose chunks.
function drawCracks(ctx, a, b, w, h, block, stage) {
  const cx = a + w * (0.35 + 0.3 * noise(block + 1)),
    cy = b + h * (0.35 + 0.3 * noise(block + 2));
  ctx.strokeStyle = "#38474b";
  ctx.lineWidth = stage === 2 ? 3 : 2;
  ctx.beginPath();
  const arms = stage === 2 ? 6 : 3;
  for (let i = 0; i < arms; i++) {
    const angle = ((i + 0.8 * noise(block * 9 + i)) * Math.PI * 2) / arms,
      along = (f, turn) => [
        Math.max(a + 2, Math.min(a + w - 2, cx + Math.cos(angle + turn) * w * f)),
        Math.max(b + 2, Math.min(b + h - 2, cy + Math.sin(angle + turn) * h * f)),
      ];
    ctx.moveTo(cx, cy);
    ctx.lineTo(...along(0.25, 0.4));
    ctx.lineTo(...along(0.6, -0.1));
  }
  ctx.stroke();
  if (stage < 2) return;
  ctx.fillStyle = "#48585c";
  for (let i = 0; i < 4; i++) {
    const size = 7 + 7 * noise(block * 5 + i);
    ctx.fillRect(
      a + 4 + (w - size - 8) * noise(block * 3 + i),
      b + 4 + (h - size - 8) * noise(block * 7 + i),
      size,
      size * 0.8,
    );
  }
}
// Flat debris that tanks drive over.
function drawRubble(ctx, [a, b, w, h, block]) {
  for (let i = 0; i < 8; i++) {
    const size = 4 + 8 * noise(block * 11 + i);
    ctx.fillStyle = i % 2 ? "#a3aeb0" : "#8d999b";
    ctx.fillRect(
      a + (w - size) * noise(block * 13 + i),
      b + (h - size) * noise(block * 17 + i),
      size,
      size * 0.7,
    );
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
  else drawLanes(ctx, x, w);
  ctx.fillStyle = "#b9c9a4";
  for (const [a, b, width, height] of DuelMap.grass) {
    ctx.beginPath();
    ctx.roundRect(a, b, width, height, 18);
    ctx.fill();
  }
  drawWalls(ctx);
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
