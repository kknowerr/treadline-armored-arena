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
      (p.id === local.id || !DuelMap.hit(local.x, local.y, p.x, p.y))
    )
      marker(p, p.id === local.id ? "#50cdff" : "#ff867b", 3.3 * size);
  return scale;
}
// "between" puts the map between the two health bars, clear of touch buttons.
export function drawRadar(ctx, local, players, drones, ping, now, between) {
  const bounds = DuelMap.bounds,
    w = between ? 130 : Math.min(170, innerWidth * 0.29);
  ctx.save();
  if (between) ctx.translate((innerWidth - w) / 2, 14);
  else ctx.translate(innerWidth - w - 15, 72);
  const scale = drawMap(ctx, w, local, players, drones);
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
// Numbered rings are queued shots. Solid circles are shots about to land.
// "beside" leaves room for the text at the side of the map, not above it.
export function drawStrikeMap(
  canvas,
  local,
  players,
  drones,
  fields,
  cursor,
  now,
  beside,
) {
  const bounds = DuelMap.bounds,
    w = Math.min(
      innerWidth - (beside ? 230 : 70),
      ((innerHeight - (beside ? 40 : 210)) * bounds.w) / bounds.h,
    ),
    h = (w * bounds.h) / bounds.w,
    ratio = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const scale = drawMap(ctx, w, local, players, drones);
  const radius = DuelKit.demo.orbital.radius * scale;
  function ring(p, label, fill) {
    const x = (p.x - bounds.x) * scale,
      y = (p.y - bounds.y) * scale;
    ctx.strokeStyle = ctx.fillStyle = "#ffb27a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.globalAlpha = fill;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.font = "bold 15px system-ui";
    ctx.textAlign = "center";
    ctx.fillText(label, x, y + 5);
  }
  let waiting = 0;
  for (const f of fields)
    if (f.mode === "orbital" && f.owner === local.id) {
      if (f.born > now) ring(f, ++waiting, 0.15);
      else ring(f, "", 0.45);
    }
  if (cursor) ring(cursor, "", 0.08);
}
