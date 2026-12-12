// Hive's carrier hull, its gun drones, Recall Screen and Swarm micro-drones.
import { barrel, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";

const AMBER = "#f3b33d",
  AMBER_DARK = "#b7791f";

export function drawHive(ctx, p, s, { body, dark, light }, rect) {
  const shot = s.events.findLast((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 120),
    back = 3 * kick(shot, s.time, 120);
  // A short light cannon.
  barrel(ctx, 12 - back, 0, 36, 6);
  rect(44 - back, -4.5, 6, 9, 2, STEEL_DARK);
  muzzleFlash(ctx, shot, s.time, 52 - back, 0, 9);
  // A wide six-sided carrier deck.
  shape(ctx, [[-28, -12], [-16, -22], [14, -22], [26, -10], [26, 10], [14, 22], [-16, 22], [-28, 12]], body);
  shape(ctx, [[14, -18], [24, -9], [24, 9], [14, 18]], light);
  // Launch bays: a honeycomb of cells on the rear deck, lit while drones are home.
  const home = Math.max(0, DuelKit.demo.drone.max - (s.hive || []).filter((d) => d.owner === p.id && d.kind === "drone").length);
  for (let i = 0; i < 3; i++) {
    const cx = -15,
      cy = (i - 1) * 12;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) ctx.lineTo(cx + Math.cos((k * Math.PI) / 3) * 6.5, cy + Math.sin((k * Math.PI) / 3) * 6.5);
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.fillStyle = i < home ? AMBER : "rgba(20,20,20,.45)";
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Antenna mast for the relay.
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 12);
  ctx.lineTo(-2, 20);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(-2, 20, 2.5, 0, Math.PI * 2);
  ctx.fill();
  rect(-2, -7, 14, 14, 4, STEEL);
  hatch(ctx, 0, dark, light);
}

// A small rotor drone, team-coloured, with a health ring when hurt.
function drone(ctx, d, color, time) {
  ctx.fillStyle = "rgba(30,35,40,.22)";
  ctx.beginPath();
  ctx.ellipse(3, 6, 14, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 2.5;
  for (const a of [0.8, 2.35, 3.9, 5.5]) {
    const x = Math.cos(a) * 11,
      y = Math.sin(a) * 11;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time / 25 + a);
    ctx.fillStyle = "rgba(200,210,215,.55)";
    ctx.fillRect(-6, -1, 12, 2);
    ctx.restore();
  }
  ctx.fillStyle = color;
  ctx.strokeStyle = "#1d2a30";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
}
// A small health bar under each gun drone, so it reads as a target.
function droneBar(ctx, d) {
  const w = 26,
    left = Math.max(0, Math.min(1, d.hp / d.maxHp));
  ctx.fillStyle = "rgba(20,25,30,.7)";
  ctx.fillRect(-w / 2 - 1, 21, w + 2, 5);
  ctx.fillStyle = left > 0.5 ? "#4fc46f" : left > 0.25 ? "#e3b341" : "#e0574f";
  ctx.fillRect(-w / 2, 22, w * left, 3);
}
// A micro-drone: a glowing dart.
function micro(ctx, d, color) {
  ctx.rotate(d.angle || 0);
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-6, -5);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.fillRect(-9, -1.5, 5, 3);
}

export function drawDrones(ctx, s) {
  for (const d of s.hive || []) {
    const color = s.ally(d.owner) ? "#2aa7df" : "#d95f59";
    ctx.save();
    ctx.translate(d.x - s.camera.x, d.y - s.camera.y);
    if (d.kind === "micro") micro(ctx, d, color);
    else {
      if (d.screen) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = "#ffe3a0";
        ctx.beginPath();
        ctx.arc(0, 0, DuelKit.demo.screen.radius + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.scale(1.3, 1.3);
      drone(ctx, d, color, s.time);
      ctx.restore();
      droneBar(ctx, d);
    }
    ctx.restore();
  }
}

// Recall Screen: a faint spinning ring the drones ride on.
export function drawScreen(ctx, p, s) {
  if (!(p.screenUntil > s.serverTime)) return;
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y;
  ctx.save();
  ctx.strokeStyle = AMBER;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -s.time / 8;
  ctx.beginPath();
  ctx.arc(x, y, DuelKit.demo.screen.orbit, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
export { AMBER, AMBER_DARK };
