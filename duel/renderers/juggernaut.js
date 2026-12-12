// Juggernaut's armoured ram hull and twin shotgun, its Momentum, Plow, Brace
// and Stampede.
import { barrel, clamp, glow, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";

const HOT = "#ff8a3c",
  BRACE = "#9fb6c4";

export function drawJuggernaut(ctx, p, s, { body, dark, light }, rect) {
  const shot = s.events.findLast((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 110),
    back = 2.5 * kick(shot, s.time, 110),
    side = shot ? ((Math.round(shot.start) >> 4) % 2 ? 1 : -1) : 1,
    speed = clamp(p.momentum || 0, 0, 1),
    plow = p.plowReady > s.serverTime || !!p.plowTarget;
  // Twin short shotgun barrels.
  for (const y of [-9, 9]) {
    barrel(ctx, 8 - (y * side > 0 ? back : 0), y, 26, 7);
    rect(32 - (y * side > 0 ? back : 0), y - 4.5, 5, 9, 1.5, STEEL_DARK);
  }
  muzzleFlash(ctx, shot, s.time, 40 - back, 9 * side, 8, "#ffc061");
  // A broad, heavy hull.
  shape(ctx, [[-30, -24], [20, -24], [28, -16], [28, 16], [20, 24], [-30, 24]], body);
  // The ram plate and exhausts face the way the treads drive, not the guns.
  ctx.save();
  ctx.rotate((p.bodyAngle ?? p.angle) - p.angle);
  // The ram plate across the nose, glowing hot at speed and when a Plow is ready.
  ctx.save();
  if (p.stampeding || speed > 0.6) glow(ctx, 34, 0, 26, HOT, 0.25 + 0.35 * speed);
  shape(ctx, [[26, -27], [36, -20], [38, 0], [36, 20], [26, 27], [30, 0]], plow ? "#c9772f" : STEEL_DARK);
  ctx.strokeStyle = plow ? "#ffd36b" : STEEL;
  ctx.lineWidth = 2;
  for (const y of [-16, -6, 6, 16]) {
    ctx.beginPath();
    ctx.moveTo(30, y);
    ctx.lineTo(36, y * 0.9);
    ctx.stroke();
  }
  ctx.restore();
  shape(ctx, [[18, -19], [25, -13], [25, 13], [18, 19]], light);
  // Exhaust stacks at the back flare with momentum.
  for (const y of [-14, 14]) {
    rect(-34, y - 4, 7, 8, 2, STEEL_DARK);
    if (speed > 0.15 || p.stampeding) {
      ctx.fillStyle = HOT;
      ctx.globalAlpha = 0.3 + 0.6 * (p.stampeding ? 1 : speed) * (0.7 + 0.3 * Math.sin(s.time / 40 + y));
      ctx.beginPath();
      ctx.arc(-37, y, 3 + 3 * speed, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
  rect(-10, -10, 18, 20, 5, STEEL);
  hatch(ctx, -3, dark, light);
}

// Around the tank, in world space: Brace plates, the Stampede dust and the
// momentum gauge under your own tank.
export function drawJuggernautState(ctx, p, s) {
  if (p.classId !== "juggernaut") return;
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y;
  ctx.save();
  if (p.braceUntil > s.serverTime) {
    ctx.strokeStyle = BRACE;
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + s.time / 900;
      ctx.beginPath();
      ctx.arc(x, y, 48, a, a + 0.75);
      ctx.stroke();
    }
  }
  if (p.stampeding) {
    ctx.fillStyle = "#b59a72";
    for (let i = 0; i < 6; i++) {
      const t = ((s.time / 260 + i / 6) % 1),
        a = (p.bodyAngle || 0) + Math.PI + (i - 2.5) * 0.25;
      ctx.globalAlpha = 0.45 * (1 - t);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * (30 + 40 * t), y + Math.sin(a) * (30 + 40 * t), 7 + 10 * t, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (s.isLocal && p.id === s.localId) {
    const m = p.stampeding ? 1 : clamp(p.momentum || 0, 0, 1),
      fast = DuelKit.tooFast(p, s.serverTime);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "rgba(40,40,40,.28)";
    ctx.fillRect(x - 35, y + 44, 70, 4);
    ctx.fillStyle = fast ? HOT : "#e8b23a";
    ctx.fillRect(x - 35, y + 44, 70 * m, 4);
    // The mark where the gun stops.
    ctx.fillStyle = "#333";
    ctx.fillRect(x - 35 + 70 * ((DuelKit.demo.momentum.fire * DuelKit.demo.momentum.max - DuelKit.demo.momentum.min) / (DuelKit.demo.momentum.max - DuelKit.demo.momentum.min)), y + 42, 2, 8);
  }
  ctx.restore();
}

// Ram impacts and the Plow pin.
export function drawRam(ctx, e, age, s) {
  if (age > 400) return;
  const t = age / 400,
    x = e.x - s.camera.x,
    y = e.y - s.camera.y;
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = e.type === "plowed" ? "#ffd36b" : HOT;
  ctx.lineWidth = 6 - 4 * t;
  ctx.beginPath();
  ctx.arc(x, y, 12 + 36 * t, (e.angle || 0) - 1.1, (e.angle || 0) + 1.1);
  ctx.stroke();
  ctx.restore();
}
