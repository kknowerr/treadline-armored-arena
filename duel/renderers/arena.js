// Distance rings around the training target, for checking damage at range.
function drawRange(ctx, target) {
  ctx.fillStyle = "#7f8f93";
  ctx.font = "bold 14px system-ui";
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
  for (const [a, b, width, height] of DuelMap.walls) {
    ctx.fillStyle = "#899697";
    ctx.fillRect(a + 3, b + 5, width, height);
    ctx.fillStyle = "#48585c";
    ctx.fillRect(a, b, width, height);
    ctx.fillStyle = "#839298";
    ctx.fillRect(a + 3, b + 3, width - 6, height - 10);
    ctx.fillStyle = "#bdc9ca";
    ctx.fillRect(a + 4, b + 3, width - 8, 3);
    ctx.fillStyle = "#d5b574";
    for (const corner of [a + 5, a + width - 18])
      ctx.fillRect(corner, b + height - 9, 13, 4);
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
    ctx.font = "bold " + 18 / zoom + "px system-ui";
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
