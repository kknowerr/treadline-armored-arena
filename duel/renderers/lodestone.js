// Lodestone's magnet hull, polarity marks and the Attract, Repel and Polar
// Flip effects.
import { glow, barrel, clamp, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";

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
  ctx.fillStyle = "#0e192b";
  ctx.beginPath();
  ctx.arc(x + 34, y - 34, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 15px system-ui";
  ctx.textAlign = "center";
  ctx.fillText(p.pol === "red" ? "+" : "−", x + 34, y - 29);
  ctx.restore();
}

// Chevrons travel with the wave, so direction is readable without colour.
function wave(ctx, t, out, range, still) {
  const color = out ? BLUE : RED;
  const radius = 42 + (range - 42) * (out ? t : 1 - t);
  ctx.save();
  ctx.globalAlpha = 0.85 * (1 - t * t);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.save();
    ctx.translate(radius, 0);
    if (!out) ctx.rotate(Math.PI);
    if (!still) glow(ctx, 0, 0, 19, color, 0.8);
    ctx.strokeStyle = "#efffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(2, 0);
    ctx.lineTo(-6, 6);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawPolarity(ctx, e, t, s) {
  const { range, near } = DuelKit.demo.polarity;
  ctx.save();
  ctx.translate(e.x - s.camera.x, e.y - s.camera.y);
  if (e.name === "flip" && e.tx !== undefined) {
    const dx = e.tx - e.x, dy = e.ty - e.y, length = Math.hypot(dx, dy);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.globalAlpha = 1 - t * t;
    for (const side of [-1, 1]) {
      ctx.save();
      if (side === 1) {
        ctx.translate(length, 0);
        ctx.rotate(Math.PI);
      }
      const color = side === 1 ? RED : BLUE;
      const arc = Math.min(88, length * 0.32);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(length / 2, arc, length, 0);
      ctx.stroke();
      const u = s.reducedMotion ? 0.5 : t;
      glow(ctx, length * u, 2 * arc * u * (1 - u), 24, color, 1);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(length * u, 2 * arc * u * (1 - u), 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 40 + t * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const out = e.name === "repel";
    wave(ctx, t, out, out ? near : range, s.reducedMotion);
  }
  ctx.restore();
}
export { RED, BLUE };
