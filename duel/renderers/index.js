import { drawSoldier } from "./soldier.js";
import { drawTesla } from "./tesla.js";
import { drawProjectileSet } from "./projectiles.js";
export function drawPlayerTank(ctx, p, s) {
  p.classId === "tesla" ? drawTesla(ctx, p, s) : drawSoldier(ctx, p, s);
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    col = s.isLocal ? "#2aa7df" : "#d95f59";
  ctx.fillStyle = "rgba(40,40,40,.28)";
  ctx.fillRect(x - 35, y - 51, 70, 7);
  ctx.fillStyle = col;
  ctx.fillRect(x - 35, y - 51, 70 * Math.max(0, p.hp / p.maxHp), 7);
}
export function drawProjectilesAndFields(ctx, s) {
  drawProjectileSet(ctx, s);
}
export function drawCombatEvents(ctx, events, s) {
  for (const e of events) {
    const age = s.time - e.start;
    if (e.type === "explosion" && age < 500) {
      ctx.save();
      ctx.globalAlpha = 1 - age / 500;
      ctx.strokeStyle = "#d9a52f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        e.x - s.camera.x,
        e.y - s.camera.y,
        10 + (55 * age) / 500,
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
