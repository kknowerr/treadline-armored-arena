import {
  barrel,
  clamp,
  drawTreads,
  ease,
  eventFor,
  hatch,
  kick,
  muzzleFlash,
  plate,
  shape,
  STEEL,
  STEEL_DARK,
  STEEL_LIGHT,
  sweep,
  teamPaint,
} from "./common.js";
export function drawSoldier(ctx, p, s) {
  const { time, events } = s,
    x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    { body, dark, light } = teamPaint(s.isLocal);
  drawTreads(ctx, p, { ...s, color: body, dark });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  const shot = eventFor(events, "shot", p.id, time, 220),
    back = 7 * kick(shot, time, 220),
    breach = p.breachUntil > s.serverTime;
  barrel(ctx, 7 - back, 0, 48, 16);
  plate(ctx, 46 - back, -10, 11, 20, 3, breach ? "#c96b43" : STEEL_DARK);
  muzzleFlash(ctx, shot, time, 58 - back, 0, breach ? 24 : 17);
  shape(
    ctx,
    [[-26, -17], [-19, -23], [15, -23], [27, -12], [27, 12], [15, 23], [-19, 23], [-26, 17]],
    body,
  );
  for (const side of [-1, 1])
    plate(ctx, -17, side * 17 - 4, 26, 8, 2, dark);
  ctx.fillStyle = "#ecf7fb";
  ctx.fillRect(17, -9, 4, 18);
  hatch(ctx, -4, dark, light);
  ctx.restore();
  if (s.serverTime < p.shieldUntil) drawShield(ctx, p, s, x, y);
  const cut = eventFor(events, "cut", p.id, time, 900);
  if (cut) drawCut(ctx, p, s, x, y, cut);
}
function drawShield(ctx, p, s, x, y) {
  const t = s.time,
    remaining = p.shieldUntil - s.serverTime,
    deploy = clamp((DuelKit.demo.shield.time - remaining) / 220, 0, 1),
    fade = clamp(remaining / 220, 0, 1),
    a = Math.min(deploy, fade);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = a;
  plate(ctx, 10, -7, 12, 14, 4, STEEL);
  ctx.fillStyle = "#bfefff";
  ctx.beginPath();
  ctx.arc(19, 0, 3, 0, Math.PI * 2);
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
function drawBlade(ctx, length) {
  plate(ctx, 22, -4, 14, 8, 3, STEEL_DARK);
  plate(ctx, 35, -11, 6, 22, 2, STEEL);
  shape(ctx, [[41, -6], [length - 24, -5], [length, 0], [length - 24, 5], [41, 6]], "#e6f7fd");
  ctx.strokeStyle = STEEL_LIGHT;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(46, 0);
  ctx.lineTo(length - 18, 0);
  ctx.stroke();
}
// The sword draws back during the wind-up, then sweeps the whole area it hits.
// The host applies damage 460ms in, halfway through the sweep.
function drawCut(ctx, p, s, x, y, e) {
  const { reach, halfAngle } = DuelKit.demo.cut,
    age = Math.max(0, s.time - e.start),
    ready = ease(age / 300),
    slash = ease((age - 350) / 220),
    fade = 1 - ease((age - 570) / 260),
    turn = -halfAngle * 1.15 + 2.15 * halfAngle * slash;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(e.angle ?? p.angle);
  if (age < 350) {
    ctx.globalAlpha = 0.1 + 0.12 * ready;
    ctx.fillStyle = "#bfefff";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, reach * ready, -halfAngle, halfAngle);
    ctx.fill();
    ctx.globalAlpha = ready;
  } else {
    const from = Math.max(-halfAngle, turn - 1.5);
    const to = Math.max(-halfAngle, turn);
    sweep(ctx, from, to, 60, reach, "#bfefff", 0.75 * fade);
    sweep(ctx, from, to, reach - 12, reach, "#ffffff", fade);
    ctx.globalAlpha = fade;
  }
  ctx.rotate(turn);
  drawBlade(ctx, 60 + (reach - 60) * ready);
  ctx.restore();
}
