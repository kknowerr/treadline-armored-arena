// Warden's medic hull, its repair beam, Tether, Bulkhead plates and Overhaul.
import { clamp, hatch, shape, STEEL, STEEL_DARK } from "./common.js";

const MEND = "#5fe08a",
  DRAIN = "#ff7a4d",
  LINK = "#8fe9ff";

// Whether this tank's beam is on right now.
const lit = (p, s) =>
  s.serverTime - (p.beamAt || 0) < 160 ||
  (s.isLocal && s.events.some((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 160));

export function drawWarden(ctx, p, s, { body, dark, light }, rect) {
  // A rounded, heavy hull with side skirts.
  shape(ctx, [[-26, -20], [12, -22], [24, -14], [26, 0], [24, 14], [12, 22], [-26, 20], [-30, 0]], body);
  shape(ctx, [[-22, -17], [8, -18], [8, -11], [-22, -10]], dark);
  shape(ctx, [[-22, 17], [8, 18], [8, 11], [-22, 10]], dark);
  shape(ctx, [[14, -14], [22, -9], [22, 9], [14, 14]], light);
  // A white field-medic panel with a green cross on the back deck.
  rect(-26, -8, 14, 16, 3, "#f2f5f3");
  ctx.fillStyle = MEND;
  ctx.fillRect(-21, -5.5, 4, 11);
  ctx.fillRect(-24.5, -2, 11, 4);
  // The beam emitter: a short arm ending in a dish.
  ctx.fillStyle = STEEL;
  ctx.fillRect(8, -4, 24, 8);
  ctx.fillStyle = STEEL_DARK;
  ctx.beginPath();
  ctx.moveTo(30, -9);
  ctx.quadraticCurveTo(38, 0, 30, 9);
  ctx.lineTo(34, 9);
  ctx.quadraticCurveTo(42, 0, 34, -9);
  ctx.closePath();
  ctx.fill();
  const on = lit(p, s),
    target = on && s.players?.find((o) => o.id === p.beamTarget);
  ctx.fillStyle = !on ? "#7f8b90" : target && target.team !== p.team ? DRAIN : MEND;
  ctx.globalAlpha = on ? 0.7 + 0.3 * Math.sin(s.time / 50) : 1;
  ctx.beginPath();
  ctx.arc(36, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  rect(-6, -8, 16, 16, 5, STEEL);
  hatch(ctx, -3, dark, light);
}

// The beam, in world space, from the dish to the tank it holds.
export function drawBeam(ctx, p, s) {
  if (p.classId !== "warden" || !lit(p, s)) return;
  const target = s.players?.find((o) => o.id === p.beamTarget && o.alive) || (p.beamDrone && { ...p.beamDrone, team: null }),
    sx = p.x + Math.cos(p.angle) * 38 - s.camera.x,
    sy = p.y + Math.sin(p.angle) * 38 - s.camera.y;
  ctx.save();
  if (!target) {
    // Nothing held: a short flicker from the dish.
    ctx.strokeStyle = "rgba(160,220,180,.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(p.angle) * 18, sy + Math.sin(p.angle) * 18);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const friend = target.team === p.team,
    color = friend ? MEND : DRAIN,
    tx = target.x - s.camera.x,
    ty = target.y - s.camera.y,
    wave = Math.sin(s.time / 60);
  ctx.lineCap = "round";
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 3 + wave;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  // A slight wobble along the beam.
  const mx = (sx + tx) / 2 - (ty - sy) * 0.05 * wave,
    my = (sy + ty) / 2 + (tx - sx) * 0.05 * wave;
  ctx.quadraticCurveTo(mx, my, tx, ty);
  ctx.stroke();
  // Pulses travel toward a teammate, and back toward the Warden from an enemy.
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 3; i++) {
    let t = ((s.time / 400 + i / 3) % 1 + 1) % 1;
    if (!friend) t = 1 - t;
    ctx.beginPath();
    ctx.arc(sx + (tx - sx) * t, sy + (ty - sy) * t, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tx, ty, 38 + 3 * wave, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// Tether: a dashed cable between the Warden and its teammate.
export function drawTether(ctx, p, s) {
  if (!(p.tetherUntil > s.serverTime)) return;
  const mate = s.players?.find((o) => o.id === p.tetherTo && o.alive);
  if (!mate) return;
  ctx.save();
  ctx.strokeStyle = LINK;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 7]);
  ctx.lineDashOffset = -s.time / 20;
  ctx.beginPath();
  ctx.moveTo(p.x - s.camera.x, p.y - s.camera.y);
  ctx.lineTo(mate.x - s.camera.x, mate.y - s.camera.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mate.x - s.camera.x, mate.y - s.camera.y, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// A Bulkhead plate: riveted steel with hazard stripes, dented as it is hit.
export function drawPlate(ctx, k, x, y, size, alpha) {
  const h = size;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(30,40,45,.25)";
  ctx.fillRect(-h + 3, -h + 5, h * 2, h * 2);
  ctx.fillStyle = "#7d8a90";
  ctx.strokeStyle = "#3a464c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-h, -h, h * 2, h * 2, 3);
  ctx.fill();
  ctx.stroke();
  // Hazard stripes along the top edge.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-h + 2, -h + 2, h * 2 - 4, h * 0.45);
  ctx.clip();
  for (let i = -4; i < 8; i++) {
    ctx.fillStyle = i % 2 ? "#2b2b2b" : "#f2c230";
    ctx.beginPath();
    ctx.moveTo(-h + i * 8, -h);
    ctx.lineTo(-h + i * 8 + 8, -h);
    ctx.lineTo(-h + i * 8 + 16, -h + h);
    ctx.lineTo(-h + i * 8 + 8, -h + h);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#c7d0d4";
  for (const [px, py] of [[-h + 5, h - 5], [h - 5, h - 5], [-h + 5, 0], [h - 5, 0]]) {
    ctx.beginPath();
    ctx.arc(px, py, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  const damage = 1 - k.hp / k.maxHp,
    seed = parseInt(k.id.slice(0, 6), 16) || 1;
  ctx.fillStyle = "rgba(35,40,42,.55)";
  for (let i = 0; i < Math.ceil(damage * 5); i++) {
    ctx.beginPath();
    ctx.arc(Math.sin(seed + i * 2.3) * h * 0.6, Math.cos(seed + i * 1.7) * h * 0.5 + h * 0.2, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Overhaul: a bright ring that sweeps out from the Warden.
export function drawOverhaul(ctx, e, t, s) {
  const r = DuelKit.demo.overhaul.radius * clamp(t * 1.4, 0, 1),
    x = e.x - s.camera.x,
    y = e.y - s.camera.y;
  ctx.save();
  ctx.globalAlpha = 0.8 * (1 - t);
  ctx.strokeStyle = MEND;
  ctx.lineWidth = 8 * (1 - t) + 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.12 * (1 - t);
  ctx.fillStyle = MEND;
  ctx.fill();
  ctx.restore();
}
export { MEND };
