export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
export function ease(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}
export function roundedHex(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 6 + (i * Math.PI) / 3,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
export function eventFor(events, type, id, time, maxAge = 1000) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type === type && e.id === id && time - e.start < maxAge) return e;
  }
  return null;
}
// Shared metal and armor palette.
export const OUTLINE = "#344652",
  STEEL = "#637681",
  STEEL_LIGHT = "#8fa1aa",
  STEEL_DARK = "#4c575c",
  BORE = "#20272b";
// The hangar lights its enlarged sprite after compositing. In combat light
// the armor directly so weapon effects can extend beyond the hull.
export function teamPaint(ctx, p, s) {
  const paint = s.isLocal
    ? { body: "#2aa7df", dark: "#146386", light: "#7fd0ef" }
    : { body: "#da625d", dark: "#983c38", light: "#f0a5a0" };
  const finish = p.paint && DuelKit.paints[p.paint];
  if (finish) {
    paint.body = finish.band;
    paint.light = finish.shine;
  }
  if (s.portrait) return paint;
  const a = 1.13 - p.angle;
  const dx = 32 * Math.cos(a), dy = 32 * Math.sin(a);
  const enamel = ctx.createLinearGradient(-dx, -dy, dx, dy);
  enamel.addColorStop(0, s.isLocal ? "#bef5ff" : "#ffd6b5");
  enamel.addColorStop(0.26, s.isLocal ? "#52c9ff" : "#ff8d72");
  if (finish) {
    enamel.addColorStop(0.36, finish.band);
    enamel.addColorStop(0.42, finish.shine);
    enamel.addColorStop(0.46, finish.band);
    enamel.addColorStop(0.72, finish.band);
    enamel.addColorStop(0.82, s.isLocal ? "#2aa7df" : "#da625d");
  } else enamel.addColorStop(0.55, paint.body);
  enamel.addColorStop(1, paint.dark);
  paint.body = enamel;
  return paint;
}
function finish(ctx, color) {
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
}
export function plate(ctx, x, y, w, h, r, color) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  finish(ctx, color);
}
export function shape(ctx, points, color) {
  ctx.beginPath();
  ctx.lineJoin = "round";
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  finish(ctx, color);
}
// A barrel with a lit top edge and a dark bore at the muzzle.
export function barrel(ctx, x, y, length, width, color = STEEL) {
  plate(ctx, x, y - width / 2, length, width, 3, color);
  ctx.fillStyle = "rgba(255,255,255,.22)";
  ctx.fillRect(x + 2, y - width / 2 + 2, length - 4, Math.max(1.5, width / 6));
  ctx.fillStyle = BORE;
  ctx.fillRect(x + length - 2.5, y - width / 4, 2.5, width / 2);
}
export function hatch(ctx, x, dark, light) {
  plate(ctx, x - 10, -9, 20, 18, 5, dark);
  ctx.strokeStyle = light;
  ctx.globalAlpha *= 0.6;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, 0, 4.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha /= 0.6;
}
// Kicks back fast and settles slowly, from 1 down to 0.
export function kick(shot, time, length) {
  if (!shot) return 0;
  const t = clamp((time - shot.start) / length, 0, 1);
  // Fast compression, then a damped return to battery. Both slopes
  // meet at zero at peak travel, even on slow heavy guns.
  if (t < 0.15) return 1 - (1 - t / 0.15) ** 3;
  const u = (t - 0.15) / 0.85;
  return (1 - u) ** 3 * (1 + 3 * u);
}
export function muzzleFlash(ctx, shot, time, x, y, size, color = "#ffb443") {
  const age = shot ? Math.max(0, time - shot.start) : Infinity;
  if (age > 75) return;
  const left = 1 - age / 75;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= left;
  glow(ctx, 0, 0, size * 2, color, 0.8);
  discharge(ctx, size * (2 - left), shot.start, color, 9);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  for (const [scale, fill, alpha] of [
    [1, color, 0.75],
    [0.55, "#fff6d8", 1],
  ]) {
    const r = size * scale * (0.6 + 0.4 * left);
    ctx.globalAlpha = alpha * left;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const [a, d] of [
      [-1.5, 0.45],
      [-0.75, 0.3],
      [-0.5, 0.85],
      [-0.2, 0.45],
      [0, 1.5],
      [0.2, 0.45],
      [0.5, 0.85],
      [0.75, 0.3],
      [1.5, 0.45],
    ])
      ctx.lineTo(Math.cos(a) * d * r, Math.sin(a) * d * r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
// The area a melee swing has just covered: solid at the blade, faint behind it.
export function sweep(ctx, from, to, inner, outer, color, alpha) {
  const parts = 14,
    step = (to - from) / parts;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < parts; i++) {
    ctx.globalAlpha = alpha * ((i + 1) / parts) ** 2;
    ctx.beginPath();
    ctx.arc(0, 0, outer, from + i * step, from + (i + 1) * step);
    ctx.arc(0, 0, inner, from + (i + 1) * step, from + i * step, true);
    ctx.fill();
  }
  ctx.restore();
}
export function drawTreads(
  ctx,
  p,
  { camera, time, isLocal, keys, color, dark },
) {
  const x = p.x - camera.x,
    y = p.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.bodyAngle || 0);
  const trackLength = 66,
    trackHeight = 17,
    trackRadius = trackHeight / 2,
    straightStart = -trackLength / 2 + trackRadius,
    straightEnd = trackLength / 2 - trackRadius,
    straightLength = straightEnd - straightStart,
    trackYs = [-30, 13];
  const scroll = p.trackTravel || 0;
  for (const trackY of trackYs) {
    ctx.beginPath();
    ctx.roundRect(
      -trackLength / 2,
      trackY,
      trackLength,
      trackHeight,
      trackRadius,
    );
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(
      -trackLength / 2 + 4,
      trackY + 4,
      trackLength - 8,
      trackHeight - 8,
      (trackHeight - 8) / 2,
    );
    ctx.fillStyle = isLocal ? "#218fbd" : "rgba(150,55,52,.55)";
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(
      -trackLength / 2 + 2,
      trackY + 2,
      trackLength - 4,
      trackHeight - 4,
      (trackHeight - 4) / 2,
    );
    ctx.clip();
    const spacing = 13,
      phase = ((scroll % spacing) + spacing) % spacing;
    for (
      let lx = straightStart - spacing + phase;
      lx <= straightEnd + spacing;
      lx += spacing
    ) {
      const dist = Math.abs(lx),
        fadeStart = straightLength / 2 - 5;
      let edge = 1;
      if (dist > fadeStart) edge = clamp(1 - (dist - fadeStart) / 7, 0, 1);
      if (!edge) continue;
      const opacity = ctx.globalAlpha;
      ctx.globalAlpha = opacity * edge;
      ctx.strokeStyle = isLocal
        ? "rgba(16,103,145,.72)"
        : "rgba(115,42,40,.72)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lx, trackY + 3.5);
      ctx.lineTo(lx, trackY + trackHeight - 3.5);
      ctx.stroke();
      ctx.strokeStyle = isLocal
        ? "rgba(112,207,236,.35)"
        : "rgba(245,160,155,.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx + 1.4, trackY + 5);
      ctx.lineTo(lx + 1.4, trackY + trackHeight - 5);
      ctx.stroke();
      ctx.globalAlpha = opacity;
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.roundRect(-21, -18, 42, 36, 11);
  ctx.fillStyle = isLocal ? "#2498c9" : "#c9524d";
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

// Local canvas coordinates. Keep the soft edge visible on the pale yard.
export function glow(ctx, x, y, radius, color, strength) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, color + "00");
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export function discharge(ctx, radius, phase, color, count, electric = false) {
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    ctx.rotate(2 * Math.PI / count);
    const r = radius * (0.82 + 0.17 * Math.sin(i * 17 + phase));
    ctx.beginPath();
    ctx.moveTo(electric ? 0 : r * 0.7, 0);
    if (electric) {
      for (let j = 1; j < 6; j++)
        ctx.lineTo(r * j / 6, r * 0.13 * Math.sin(j * 21 + i + phase));
    }
    ctx.lineTo(r, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = electric ? 4 : 3;
    ctx.stroke();
    ctx.strokeStyle = "#fffbea";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

// A short pressure ripple follows the flash. Anchor it to the recoiling muzzle.
export function muzzleWake(ctx, shot, s, x, size) {
  if (!shot || s.reducedMotion) return;
  const t = (s.time - shot.start) / 165;
  if (t < 0 || t >= 1) return;
  ctx.save();
  // Two pressure arcs expand quickly and coast apart as the wake fades.
  const spread = 1 - (1 - t) ** 2;
  ctx.translate(x + size * spread, 0);
  ctx.globalAlpha *= (1 - t) ** 2;
  ctx.strokeStyle = "#ffdf93";
  ctx.lineWidth = 2.5 - 1.5 * t;
  ctx.beginPath();
  const rx = size * (0.2 + spread / 2), ry = size * (0.45 + spread);
  ctx.ellipse(0, 0, rx, ry, 0, 0.32, Math.PI - 0.32);
  ctx.moveTo(-rx * Math.cos(0.32), -ry * Math.sin(0.32));
  ctx.ellipse(0, 0, rx, ry, 0, Math.PI + 0.32, 2 * Math.PI - 0.32);
  ctx.stroke();
  ctx.restore();
}
