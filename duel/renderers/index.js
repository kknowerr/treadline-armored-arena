import { drawSpecial } from "./special.js";
import { drawSoldier } from "./soldier.js";
import { drawTesla } from "./tesla.js";
import { drawProjectileSet } from "./projectiles.js";
export function drawPlayerTank(ctx, p, s) {
  (p.classId === "tesla"
    ? drawTesla
    : p.classId === "soldier"
      ? drawSoldier
      : drawSpecial)(ctx, p, s);
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    col = s.isLocal ? "#2aa7df" : "#d95f59";
  const aura =
    p.breachUntil > s.serverTime
      ? "#d67039"
      : null;
  if (aura) {
    ctx.save();
    ctx.strokeStyle = aura;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(x, y, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = "rgba(40,40,40,.28)";
  ctx.fillRect(x - 35, y - 51, 70, 7);
  ctx.fillStyle = col;
  ctx.fillRect(x - 35, y - 51, 70 * Math.max(0, p.hp / p.maxHp), 7);
}
const teamColor = (s, id) => (id === s.localId ? "#2aa7df" : "#d95f59");
// Fading hull afterimages and a launch ring make each dash read at a glance.
let dashGhosts = [];
const dashing = new Map();
export function drawDashes(ctx, s) {
  for (const p of s.players) {
    const active = p.alive && p.dashTicks > 0;
    if (active) {
      const ghost = { x: p.x, y: p.y, angle: p.dashAngle, at: s.time };
      ghost.color = teamColor(s, p.id);
      ghost.launch = !dashing.get(p.id);
      dashGhosts.push(ghost);
    }
    dashing.set(p.id, active);
  }
  dashGhosts = dashGhosts.filter((g) => s.time - g.at < 320);
  for (const g of dashGhosts) {
    const left = 1 - (s.time - g.at) / 320;
    ctx.save();
    ctx.translate(g.x - s.camera.x, g.y - s.camera.y);
    ctx.strokeStyle = ctx.fillStyle = g.color;
    if (g.launch) {
      ctx.globalAlpha = 0.8 * left;
      ctx.lineWidth = 5 * left;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + 45 * (1 - left), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.rotate(g.angle);
    ctx.globalAlpha = 0.16 * left;
    ctx.beginPath();
    ctx.roundRect(-30, -24 * left, 56, 48 * left, 10);
    ctx.fill();
    ctx.globalAlpha = 0.5 * left;
    ctx.lineWidth = 3;
    for (const y of [-22, 22]) {
      ctx.beginPath();
      ctx.moveTo(-34, y);
      ctx.lineTo(-8, y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
// Dashed while the Scout can still aim, solid once the shot is locked.
export function drawRailCharges(ctx, s) {
  const spec = DuelKit.demo.rail;
  for (const p of s.players) {
    const left = p.railAt - s.serverTime;
    if (!p.alive || !(left > 0)) continue;
    const locked = left <= spec.lock;
    ctx.save();
    ctx.translate(p.x - s.camera.x, p.y - s.camera.y);
    ctx.rotate(locked ? p.railAngle : p.angle);
    ctx.strokeStyle = teamColor(s, p.id);
    ctx.globalAlpha = locked ? 0.85 : 0.35 + 0.3 * (1 - left / spec.charge);
    ctx.lineWidth = locked ? 4 : 2;
    if (!locked) ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(spec.range, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2 * (1 - left / spec.charge));
    ctx.stroke();
    ctx.restore();
  }
}
export function drawProjectilesAndFields(ctx, s) {
  drawProjectileSet(ctx, s);
}
export function drawCombatEvents(ctx, events, s) {
  for (const e of events) {
    const age = s.time - e.start;
    if (e.type === "damage" && age < 620) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (620 - age) / 200);
      ctx.font = "bold 15px system-ui";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#753328";
      const x = e.x - s.camera.x,
        y = e.y - s.camera.y - 25 - age * 0.06;
      ctx.strokeText("−" + e.amount, x, y);
      ctx.fillText("−" + e.amount, x, y);
      ctx.restore();
    }
    if (e.type === "ability" && e.name === "hammer" && age < 260) {
      ctx.save();
      ctx.translate(e.x - s.camera.x, e.y - s.camera.y);
      ctx.rotate(e.angle);
      ctx.globalAlpha = 1 - age / 260;
      ctx.strokeStyle = "#bf7422";
      ctx.lineWidth = 6;
      ctx.beginPath();
      const halfAngle = DuelKit.demo.hammer.halfAngle;
      ctx.arc(
        0,
        0,
        (e.empowered ? 345 : 165) + age * 0.1,
        -halfAngle,
        halfAngle,
      );
      ctx.stroke();
      ctx.restore();
    }
    if (e.type === "rail" && age < 380) {
      const left = 1 - age / 380,
        spec = DuelKit.demo.rail;
      ctx.save();
      ctx.translate(e.x - s.camera.x, e.y - s.camera.y);
      ctx.rotate(e.angle);
      for (const [color, width] of [
        [teamColor(s, e.id), spec.width],
        ["#fff", spec.width / 3],
      ]) {
        ctx.globalAlpha = left;
        ctx.strokeStyle = color;
        ctx.lineWidth = width * left;
        ctx.beginPath();
        ctx.moveTo(40, 0);
        ctx.lineTo(spec.range, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (e.type === "explosion" && age < 500) {
      ctx.save();
      ctx.globalAlpha = 1 - age / 500;
      ctx.strokeStyle = "#d9a52f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        e.x - s.camera.x,
        e.y - s.camera.y,
        10 + (((e.radius || 65) - 10) * age) / 500,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
    }
    if (e.type === "grenade_detonate" && age < 350) {
      ctx.save();
      ctx.globalAlpha = 1 - age / 350;
      ctx.strokeStyle = e.mode === "magnetic" ? "#c97be8" : "#70d9ef";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(
        e.x - s.camera.x,
        e.y - s.camera.y,
        8 + (65 * age) / 350,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
    }
  }
}
