// Flamer's hull, its flame stream, Heat, Scorch, Thermite Slugs and Meltdown.
import { glow, clamp, hatch, shape, STEEL, STEEL_DARK } from "./common.js";

const FIRE = "#ff8a3c",
  EMBER = "#ffd36b",
  SOOT = "#3b2a22";

// Whether this tank's stream is lit right now.
const lit = (p, s) =>
  s.serverTime - (p.flameAt || 0) < 160 ||
  (s.isLocal && s.events.some((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 160));

export function drawFlamer(ctx, p, s, { body, dark, light }, rect) {
  const heat = clamp((p.heat || 0) / DuelKit.demo.heat.max, 0, 1);
  // Two fuel tanks on the back deck.
  for (const side of [-1, 1]) {
    rect(-30, side * 13 - 6, 22, 12, 6, "#8a3b26");
    ctx.fillStyle = "rgba(255,255,255,.25)";
    ctx.fillRect(-27, side * 13 - 4, 16, 2);
  }
  // A thick, low hull.
  shape(ctx, [[-22, -21], [16, -21], [26, -12], [26, 12], [16, 21], [-22, 21]], body);
  shape(ctx, [[-18, -17], [10, -17], [10, -9], [-18, -9]], dark);
  shape(ctx, [[-18, 17], [10, 17], [10, 9], [-18, 9]], dark);
  shape(ctx, [[16, -15], [23, -9], [23, 9], [16, 15]], light);
  // The hull glows as Heat rises.
  if (heat > 0.05) {
    ctx.save();
    ctx.globalAlpha = 0.15 + 0.45 * heat;
    ctx.fillStyle = heat > DuelKit.demo.heat.hot / 100 ? "#ff5a1f" : FIRE;
    ctx.fillRect(-16, -6, 30, 12);
    ctx.restore();
  }
  // A short, flared nozzle with a pilot light.
  ctx.fillStyle = STEEL;
  ctx.fillRect(10, -6, 26, 12);
  ctx.fillStyle = STEEL_DARK;
  ctx.beginPath();
  ctx.moveTo(34, -7);
  ctx.lineTo(46, -11);
  ctx.lineTo(46, 11);
  ctx.lineTo(34, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = SOOT;
  ctx.fillRect(44, -8, 3, 16);
  const flick = 0.6 + 0.4 * Math.sin(s.time / 40 + p.x);
  ctx.fillStyle = p.overheatUntil > s.serverTime ? "#9aa3a8" : "#5ab8ff";
  ctx.globalAlpha = flick;
  ctx.beginPath();
  ctx.arc(49, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  rect(-6, -8, 16, 16, 5, STEEL);
  hatch(ctx, -3, dark, light);
  if (heat > 0) {
    for (const y of [-14, 14]) glow(ctx, -23, y, 21, "#ff4711", heat * 0.7);
  }
}

// The stream, drawn in world space so it reaches the first wall.
export function drawStream(ctx, p, s) {
  if (p.classId !== "flamer" || !lit(p, s)) return;
  const { range, half } = DuelKit.demo.flame,
    cos = Math.cos(p.angle),
    sin = Math.sin(p.angle),
    wall = DuelMap.hit(p.x, p.y, p.x + cos * range, p.y + sin * range),
    reach = wall ? Math.max(40, wall.t * range) : range,
    x = p.x - s.camera.x,
    y = p.y - s.camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  const glow = ctx.createLinearGradient(46, 0, reach, 0);
  glow.addColorStop(0, "rgba(90,170,255,.85)");
  glow.addColorStop(0.15, "rgba(255,190,70,.85)");
  glow.addColorStop(0.6, "rgba(240,100,30,.6)");
  glow.addColorStop(1, "rgba(200,60,20,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(46, -5);
  ctx.quadraticCurveTo(reach * 0.6, -Math.tan(half) * reach * 0.9, reach, -Math.tan(half) * reach * 0.7);
  ctx.lineTo(reach, Math.tan(half) * reach * 0.7);
  ctx.quadraticCurveTo(reach * 0.6, Math.tan(half) * reach * 0.9, 46, 5);
  ctx.closePath();
  ctx.fill();
  // Clip the moving layers to the same reach as the stream.
  ctx.clip();
  ctx.save();
  ctx.globalAlpha = 0.76;
  // Work in nozzle coordinates even when the wall is right against the hull.
  const layers = ["#d83916", "#ff6114", "#ffab19", "#ffe765", "#fffbd6"];
  for (const [j, color] of layers.entries()) {
    const length = Math.max(0, reach - 46) * (1 - j * 0.17);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 36; i++) {
        const q = side < 0 ? i / 36 : 1 - i / 36;
        const d = 46 + length * q;
        const phase = d * 0.09 - s.time * 0.019 + side * 3 + j;
        const ripple = 0.78 + 0.18 * Math.sin(phase) + 0.13 * Math.sin(phase * 1.7);
        const width = (4 + q * length * Math.tan(half)) * Math.min(1, (1 - q) * 4);
        ctx.lineTo(d, side * width * ripple);
      }
    }
    ctx.fill();
  }
  ctx.restore();
  // Licks of flame racing along it.
  for (let i = 0; i < 14; i++) {
    const t = ((s.time / 260 + i / 14) % 1),
      d = 46 + t * (reach - 46),
      w = Math.tan(half) * d * Math.sin(i * 2.3 + s.time / 90);
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = i % 3 ? FIRE : EMBER;
    ctx.beginPath();
    ctx.arc(d, w, 4 + 10 * t, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Heat under the health bar, Scorch embers and the Meltdown aura.
export function drawHeatState(ctx, p, s) {
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y;
  if (p.meltdownUntil > s.serverTime) {
    const { radius } = DuelKit.demo.meltdown,
      pulse = 0.5 + 0.5 * Math.sin(s.time / 110);
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, 30, x, y, radius);
    glow.addColorStop(0, "rgba(255,120,30,.28)");
    glow.addColorStop(0.8, "rgba(255,80,20,.12)");
    glow.addColorStop(1, "rgba(255,60,10,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = FIRE;
    ctx.globalAlpha = 0.4 + 0.4 * pulse;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = s.time / 10;
    for (let i = 0; i < 54; i++) {
      const a = i * 2.4 + s.time * 0.00035;
      const q = (s.time / 900 + i * 0.618) % 1;
      ctx.fillStyle = i % 2 ? EMBER : FIRE;
      ctx.globalAlpha = 1 - q;
      ctx.beginPath();
      ctx.arc(x + radius * Math.cos(a), y + radius * Math.sin(a) - 30 * q, 4 - 3 * q, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.globalAlpha = 0.4 + 0.4 * pulse;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (p.classId === "flamer" && (p.heat > 0 || p.overheatUntil > s.serverTime)) {
    const { max, hot } = DuelKit.demo.heat,
      over = p.overheatUntil > s.serverTime;
    ctx.save();
    ctx.fillStyle = "rgba(40,40,40,.28)";
    ctx.fillRect(x - 35, y + 40, 70, 4);
    ctx.fillStyle = over ? (Math.floor(s.time / 120) % 2 ? "#ff3b1f" : "#ffd36b") : p.heat > hot ? "#ff5a1f" : "#f0a040";
    ctx.fillRect(x - 35, y + 40, (70 * Math.min(p.heat || 0, max)) / max, 4);
    ctx.fillStyle = "#ffffffaa";
    ctx.fillRect(x - 35 + (70 * hot) / max, y + 39, 1.5, 6);
    ctx.restore();
  }
  if (p.scorch > 0 && p.scorchUntil > s.serverTime) {
    const fade = clamp((p.scorchUntil - s.serverTime) / 500, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade;
    for (let i = 0; i < 3 * p.scorch; i++) {
      const a = i * 2.1 + s.time / 900,
        r = 18 + ((i * 5) % 14),
        rise = (s.time / 700 + i * 0.37) % 1;
      ctx.fillStyle = i % 2 ? FIRE : EMBER;
      ctx.globalAlpha = fade * (1 - rise);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r - rise * 16, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pips for the stack count, beside where Cold shows its own.
    ctx.globalAlpha = fade;
    for (let i = 0; i < DuelKit.demo.scorch.max; i++) {
      ctx.fillStyle = i < p.scorch ? "#e2551c" : "rgba(40,40,40,.25)";
      ctx.fillRect(x - 21 + i * 11, y + 52, 8, 4);
    }
    ctx.restore();
  }
}

// A glowing thermite slug, flying or stuck and burning.
export function drawSlug(ctx, k, s) {
  ctx.save();
  ctx.translate(k.x - s.camera.x, k.y - s.camera.y);
  ctx.globalCompositeOperation = "lighter";
  const pulse = k.stuck ? 0.6 + 0.4 * Math.sin(s.time / 60) : 1,
    glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
  glow.addColorStop(0, `rgba(255,240,200,${pulse})`);
  glow.addColorStop(0.4, `rgba(255,140,40,${0.7 * pulse})`);
  glow.addColorStop(1, "rgba(255,80,20,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  ctx.rotate(k.angle);
  if (!k.stuck) {
    ctx.fillStyle = "#ff8229ac";
    ctx.fillRect(-36, -2, 32, 4);
  } else if (k.meltAt) {
    const left = clamp((k.meltAt - s.serverTime) / DuelKit.demo.thermite.fuse, 0, 1);
    ctx.strokeStyle = EMBER;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 17, -Math.PI / 2, Math.PI * (2 * left - 0.5));
    ctx.stroke();
  }
  ctx.fillStyle = "#6b6f72";
  ctx.fillRect(-8, -4, 14, 8);
  ctx.fillStyle = EMBER;
  ctx.fillRect(4, -3, 5, 6);
  ctx.restore();
}
