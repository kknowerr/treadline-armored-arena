// Lancer's emitter hull, its ramping beam, Prism Spread and the Vent Dash trail.
import { clamp, hatch, shape, STEEL, STEEL_DARK } from "./common.js";

const CORE = "#d9f6ff",
  GLOW = "#5fd4ff",
  HOT = "#ff6a3d";

const lit = (p, s) => s.serverTime - (p.lanceAt || 0) < 160 && !(p.lanceOffUntil > s.serverTime);

export function drawLancer(ctx, p, s, { body, dark, light }, rect) {
  // A long, slim emitter with cooling fins.
  ctx.fillStyle = STEEL;
  ctx.fillRect(8, -4, 40, 8);
  for (let i = 0; i < 4; i++) rect(14 + i * 7, -7, 3, 14, 1, STEEL_DARK);
  const on = lit(p, s),
    ramp = clamp(p.lanceRamp || 0, 0, 1),
    hot = p.lanceOffUntil > s.serverTime;
  ctx.fillStyle = hot ? HOT : on ? GLOW : "#7f8b90";
  ctx.beginPath();
  ctx.arc(50, 0, 4 + 2 * (on ? ramp : 0), 0, Math.PI * 2);
  ctx.fill();
  // A narrow wedge hull.
  shape(ctx, [[-28, -18], [14, -20], [24, -8], [24, 8], [14, 20], [-28, 18]], body);
  shape(ctx, [[14, -15], [21, -7], [21, 7], [14, 15]], light);
  // Capacitor cells along the back glow with the ramp.
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = dark;
    ctx.fillRect(-25, -14 + i * 7.5, 12, 5);
    ctx.fillStyle = GLOW;
    ctx.globalAlpha = on && ramp * 4 > i ? 0.9 : 0.15;
    ctx.fillRect(-24, -13 + i * 7.5, 10, 3);
    ctx.globalAlpha = 1;
  }
  rect(-6, -8, 16, 16, 5, STEEL);
  hatch(ctx, -3, dark, light);
}

// The beam, in world space, to where each beam ended. It thickens with the ramp.
export function drawLance(ctx, p, s) {
  if (p.classId !== "lancer" || !lit(p, s) || !p.lanceHits) return;
  const prism = p.prismUntil > s.serverTime,
    ramp = prism ? 1 : clamp(p.lanceRamp || 0, 0, 1),
    n = p.lanceHits.length;
  ctx.save();
  ctx.lineCap = "round";
  p.lanceHits.forEach((h, i) => {
    const a = p.angle + (n > 1 ? (i - (n - 1) / 2) * DuelKit.demo.lance.spread : 0),
      sx = p.x + Math.cos(a) * 50 - s.camera.x,
      sy = p.y + Math.sin(a) * 50 - s.camera.y,
      // Follow the turret between snapshots, at the distance the host found.
      d = Math.max(0, Math.hypot(h.x - p.x, h.y - p.y) - 50),
      tx = sx + Math.cos(a) * d,
      ty = sy + Math.sin(a) * d;
    ctx.strokeStyle = prism ? "#c58bff" : GLOW;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 6 + 8 * ramp;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = CORE;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 1.5 + 2.5 * ramp;
    ctx.stroke();
    if (h.id || d < reachOf(p, s) - 60) {
      ctx.fillStyle = CORE;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(tx, ty, 5 + 4 * ramp + Math.sin(s.time / 40) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.restore();
}
const reachOf = (p, s) => DuelKit.demo.lance.range * (p.lensUntil > s.serverTime ? DuelKit.demo.lance.lensReach : 1);

// Focus Lens: a ring of light round the emitter.
export function drawLens(ctx, p, s) {
  if (!(p.lensUntil > s.serverTime)) return;
  ctx.save();
  ctx.translate(p.x - s.camera.x + Math.cos(p.angle) * 50, p.y - s.camera.y + Math.sin(p.angle) * 50);
  ctx.strokeStyle = GLOW;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10 + Math.sin(s.time / 80) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// The Vent Dash trail: glowing scorch marks that fade.
export function drawTrails(ctx, s) {
  const r = DuelKit.demo.ventDash.radius;
  for (const t of s.trails || []) {
    const left = clamp((t.end - s.serverTime) / DuelKit.demo.ventDash.time, 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.5 * left;
    const g = ctx.createRadialGradient(t.x - s.camera.x, t.y - s.camera.y, 2, t.x - s.camera.x, t.y - s.camera.y, r);
    g.addColorStop(0, "rgba(255,200,90,.9)");
    g.addColorStop(1, "rgba(255,90,40,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(t.x - s.camera.x, t.y - s.camera.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
