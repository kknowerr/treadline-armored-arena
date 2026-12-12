// Lodestone's magnet hull, polarity marks and the Attract, Repel and Polar
// Flip effects.
import { barrel, clamp, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";

const RED = "#ff4d4d",
  BLUE = "#4d8dff";

export function drawLodestone(ctx, p, s, { body, dark, light }, rect) {
  const shot = s.events.findLast((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 110),
    back = 3 * kick(shot, s.time, 110),
    // The colour of the next round.
    next = p.polarity === "red" ? BLUE : RED;
  barrel(ctx, 12 - back, 0, 34, 8);
  rect(42 - back, -5, 6, 10, 2, STEEL_DARK);
  muzzleFlash(ctx, shot, s.time, 50 - back, 0, 8, next);
  // A squat hull with a horseshoe magnet on the back deck.
  shape(ctx, [[-26, -20], [16, -20], [25, -11], [25, 11], [16, 20], [-26, 20]], body);
  shape(ctx, [[15, -15], [22, -9], [22, 9], [15, 15]], light);
  ctx.lineCap = "butt";
  ctx.lineWidth = 7;
  ctx.strokeStyle = STEEL_DARK;
  ctx.beginPath();
  ctx.arc(-14, 0, 11, Math.PI / 2, (Math.PI * 3) / 2, false);
  ctx.stroke();
  for (const [y, color] of [[-11, RED], [11, BLUE]]) {
    ctx.fillStyle = color;
    ctx.fillRect(-14, y - 3.5, 9, 7);
  }
  ctx.fillStyle = dark;
  ctx.fillRect(-26, -3, 6, 6);
  rect(-2, -7, 14, 14, 4, STEEL);
  hatch(ctx, 1, dark, light);
}

// A ring of the mark's colour round a tank a Lodestone has marked.
export function drawPolarityMark(ctx, p, s) {
  if (!p.pol || !(p.polUntil > s.serverTime)) return;
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    left = clamp((p.polUntil - s.serverTime) / 600, 0, 1),
    color = p.pol === "red" ? RED : BLUE;
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.45 * left;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.lineDashOffset = (p.pol === "red" ? 1 : -1) * (s.time / 30);
  ctx.beginPath();
  ctx.arc(x, y, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.font = "bold 13px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(p.pol === "red" ? "+" : "−", x + 34, y - 30);
  ctx.restore();
}

// Field lines: inward for Attract, outward for Repel, both for Polar Flip.
export function drawPolarity(ctx, e, t, s) {
  const x = e.x - s.camera.x,
    y = e.y - s.camera.y,
    out = e.name === "repel",
    radius = (e.name === "attract" ? DuelKit.demo.polarity.range : DuelKit.demo.polarity.near) * (out ? t : 1 - t);
  ctx.save();
  ctx.globalAlpha = 0.7 * (1 - t);
  ctx.strokeStyle = e.name === "attract" ? RED : e.name === "repel" ? BLUE : "#c58bff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(10, radius), 0, Math.PI * 2);
  ctx.stroke();
  if (e.name === "flip" && e.tx !== undefined) {
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(e.tx - s.camera.x, e.ty - s.camera.y);
    ctx.stroke();
  }
  ctx.restore();
}
export { RED, BLUE };
