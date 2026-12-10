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
    p.overdriveUntil > s.serverTime
      ? "#bb8828"
      : p.breachUntil > s.serverTime
        ? "#d67039"
        : p.deadeyeUntil > s.serverTime
          ? "#be4477"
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
