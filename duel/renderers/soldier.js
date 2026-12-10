import { drawTreads, eventFor, clamp } from "./common.js";
export function drawSoldier(ctx, p, s) {
  const { camera, time, isLocal, keys, events } = s,
    x = p.x - camera.x,
    y = p.y - camera.y,
    col = isLocal ? "#2aa7df" : "#d95f59",
    dark = isLocal ? "#187ba7" : "#a94440";
  drawTreads(ctx, p, { camera, time, isLocal, keys, color: col, dark });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  const shot = eventFor(events, "shot", p.id, time, 160),
    recoil = shot
      ? Math.sin(clamp((time - shot.start) / 160, 0, 1) * Math.PI) * 5
      : 0;
  ctx.fillStyle = "#777";
  ctx.fillRect(-recoil, -11, 55, 22);
  ctx.strokeStyle = "#555";
  ctx.lineWidth = 3;
  ctx.strokeRect(-recoil, -11, 55, 22);
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = col;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.rotate(p.angle);
  ctx.beginPath();
  ctx.arc(20, 0, 4, 0, Math.PI * 2);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.restore();
  if (s.serverTime < p.shieldUntil) drawShield(ctx, p, s, x, y);
  const cut = eventFor(events, "cut", p.id, time, 900);
  if (cut) drawCut(ctx, p, s, x, y, cut);
}
function drawShield(ctx, p, s, x, y) {
  const t = s.time,
    remaining = p.shieldUntil - s.serverTime,
    deploy = clamp((1940 - remaining) / 220, 0, 1),
    fade = clamp(remaining / 220, 0, 1),
    a = Math.min(deploy, fade);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = a;
  ctx.fillStyle = "#187ba7";
  ctx.strokeStyle = "#105d82";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-10, -11, 20, 22, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#59656a";
  ctx.beginPath();
  ctx.roundRect(-6, -8, 14, 16, 5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(7, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#68777e";
  ctx.fill();
  ctx.fillStyle = "#bfefff";
  ctx.beginPath();
  ctx.arc(9, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.18 * a;
  ctx.strokeStyle = "#8bdcf5";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(
    x + Math.cos(p.angle) * 45,
    y + Math.sin(p.angle) * 45,
    43,
    p.angle - Math.PI / 2,
    p.angle + Math.PI / 2,
  );
  ctx.stroke();
  ctx.globalAlpha = 0.62 * a;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}
function drawCut(ctx, p, s, x, y, e) {
  const age = s.time - e.start,
    prep = clamp(age / 360, 0, 1),
    slash = clamp((age - 360) / 330, 0, 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(e.angle ?? p.angle);
  if (age < 360) {
    ctx.globalAlpha = 0.22 + 0.38 * prep;
    ctx.fillStyle = "#dffaff";
    ctx.beginPath();
    ctx.arc(54, 0, 2.5 + 4 * prep, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(190,240,255,.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(48, -5);
    ctx.lineTo(58, 0);
    ctx.lineTo(48, 5);
    ctx.stroke();
  } else {
    const halfAngle = DuelKit.demo.cut.halfAngle;
    ctx.globalAlpha = 1 - slash * 0.75;
    ctx.strokeStyle = "#bfefff";
    ctx.lineWidth = 10 - 4 * slash;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      DuelKit.demo.cut.reach - 30,
      -halfAngle,
      -halfAngle + 2 * halfAngle * slash,
    );
    ctx.stroke();
    ctx.globalAlpha = 0.16 * (1 - slash);
    ctx.lineWidth = 23;
    ctx.stroke();
  }
  ctx.restore();
}
