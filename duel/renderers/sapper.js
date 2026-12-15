// Sapper's builder hull, its rivet gun, Ramparts, Tripwires and Bunker.
import { barrel, clamp, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";

const HAZARD = "#f2c230",
  LASER = "#ff3b3b",
  SAND = "#c9b27a";

export function drawSapper(ctx, p, s, { body, dark, light }, rect) {
  const shot = s.events.findLast((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 90),
    back = 2.5 * kick(shot, s.time, 90),
    dug = p.bunkerUntil > s.serverTime;
  // Stabiliser legs come out in the Bunker.
  if (dug)
    for (const [ax, ay] of [[-22, -24], [-22, 24], [16, -24], [16, 24]]) {
      ctx.strokeStyle = STEEL_DARK;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ax * 0.6, ay * 0.6);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.fillStyle = STEEL;
      ctx.fillRect(ax - 4, ay - 4, 8, 8);
    }
  // A short, stubby rivet gun with a feed drum.
  barrel(ctx, 10 - back, 0, 28, 9);
  rect(34 - back, -6, 7, 12, 2, STEEL_DARK);
  muzzleFlash(ctx, shot, s.time, 44 - back, 0, 7, "#ffd36b");
  // A boxy hull with a tool rack and hazard trim.
  shape(ctx, [[-27, -21], [18, -21], [25, -14], [25, 14], [18, 21], [-27, 21]], body);
  shape(ctx, [[16, -16], [22, -11], [22, 11], [16, 16]], light);
  ctx.save();
  ctx.beginPath();
  ctx.rect(-27, -21, 6, 42);
  ctx.clip();
  for (let i = -6; i < 8; i++) {
    ctx.fillStyle = i % 2 ? "#2b2b2b" : HAZARD;
    ctx.beginPath();
    ctx.moveTo(-27, i * 7);
    ctx.lineTo(-21, i * 7 - 6);
    ctx.lineTo(-21, i * 7 + 1);
    ctx.lineTo(-27, i * 7 + 7);
    ctx.fill();
  }
  ctx.restore();
  // Spare plates stacked on each side.
  for (const side of [-1, 1]) rect(-16, side * 15 - 4, 22, 8, 2, dark);
  ctx.fillStyle = "#3a2f22";
  ctx.beginPath();
  ctx.arc(-6, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#9a8f80";
  ctx.beginPath();
  ctx.arc(-6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  rect(0, -7, 14, 14, 4, STEEL);
  hatch(ctx, 2, dark, light);
}

// The Bunker: a ring of sandbags round the tank.
export function drawBunker(ctx, p, s) {
  if (DuelKit.fortified(p, s.rocks, s.serverTime)) {
    ctx.save();
    ctx.translate(p.x - s.camera.x, p.y - s.camera.y);
    ctx.strokeStyle = HAZARD;
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.arc(0, 0, 38, -0.34, 0.34);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!(p.bunkerUntil > s.serverTime)) return;
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    left = clamp((p.bunkerUntil - s.serverTime) / 400, 0, 1);
  ctx.save();
  ctx.globalAlpha = left;
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI * 2) / 14;
    ctx.save();
    ctx.translate(x + Math.cos(a) * 46, y + Math.sin(a) * 46);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = SAND;
    ctx.strokeStyle = "#8a7448";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10, -5, 20, 10, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

// A Rampart: a cast block with a sandbag lip, chipped as it is hit.
export function drawRampart(ctx, k, x, y, size, alpha) {
  const h = size;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(30,40,45,.25)";
  ctx.fillRect(-h + 4, -h + 6, h * 2, h * 2);
  ctx.fillStyle = "#a3a59c";
  ctx.strokeStyle = "#5c5e57";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-h, -h, h * 2, h * 2, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(80,82,76,.6)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-h + 6, -h + 6, h * 2 - 12, h * 2 - 12);
  // Sandbags along the top.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = SAND;
    ctx.strokeStyle = "#8a7448";
    ctx.beginPath();
    ctx.roundRect(-h + 3 + i * ((h * 2 - 6) / 3), -h - 3, (h * 2 - 6) / 3 - 1, 9, 4);
    ctx.fill();
    ctx.stroke();
  }
  const damage = 1 - k.hp / k.maxHp,
    seed = parseInt(k.id.slice(0, 6), 16) || 1;
  ctx.strokeStyle = "#3d3f39";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < Math.ceil(damage * 4); i++) {
    const a = seed + i * 2.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * h * 0.2, Math.sin(a) * h * 0.2);
    ctx.lineTo(Math.cos(a + 0.3) * h * 0.9, Math.sin(a + 0.3) * h * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

// Tripwires: two posts and a red laser between them.
export function drawTrips(ctx, s) {
  for (const t of s.trips || []) {
    const fade = clamp((t.end - s.serverTime) / 400, 0, 1) * clamp((s.serverTime - t.born) / 200, 0, 1),
      ax = t.ax - s.camera.x,
      ay = t.ay - s.camera.y,
      bx = t.bx - s.camera.x,
      by = t.by - s.camera.y;
    ctx.save();
    ctx.globalAlpha = fade * (0.55 + 0.25 * Math.sin(s.time / 90));
    ctx.strokeStyle = LASER;
    ctx.lineWidth = 6;
    ctx.globalAlpha *= 0.35;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.globalAlpha = fade * 0.9;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (const [x, y] of [[ax, ay], [bx, by]]) {
      ctx.fillStyle = STEEL_DARK;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.ally(t.owner) ? "#2aa7df" : "#d95f59";
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = LASER;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
