import { glow, discharge } from "./common.js";
import {
  BORE,
  clamp,
  drawTreads,
  ease,
  eventFor,
  hatch,
  kick,
  muzzleFlash,
  OUTLINE,
  plate,
  roundedHex,
  STEEL,
  STEEL_DARK,
  STEEL_LIGHT,
  teamPaint,
} from "./common.js";
const RECHARGE = DuelKit.demo.grenade.recharge,
  HANDOFF = 115,
  CHAMBER = 520;
const modeColor = (p) => (p.grenadeMode === "magnetic" ? "#c97be8" : "#70d9ef");
export function drawTesla(ctx, p, s) {
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    { body, dark, light } = teamPaint(ctx, p, s);
  drawTreads(ctx, p, { ...s, color: body, dark });
  drawWeapon(ctx, p, s, x, y);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  roundedHex(ctx, 29);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Coils on each side light up with the shot bonus.
  const charge = p.ampUntil > s.serverTime ? p.capacitorAmp / DuelKit.demo.capacitor.max : 0;
  for (const side of [-1, 1]) {
    plate(ctx, -12, side * 18 - 4, 24, 8, 3, dark);
    ctx.fillStyle = "#bff4ff";
    ctx.globalAlpha = 0.35 + 0.65 * charge;
    for (let k = -8; k < 10; k += 6) ctx.fillRect(k, side * 18 - 2.5, 3, 5);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = "#ecf7fb";
  ctx.fillRect(20, -8, 3, 16);
  hatch(ctx, 8, dark, light);
  ctx.restore();
  drawLauncher(ctx, p, s, x, y);
  const launch = eventFor(s.events, "grenade_launch", p.id, s.time, 220);
  if (launch) {
    const q = (s.time - launch.start) / 220;
    const tint = launch.mode === "magnetic" ? "#bb54ef" : "#00b9ef";
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.angle);
    ctx.translate(-9, 0);
    ctx.globalAlpha *= 1 - q;
    glow(ctx, 0, 0, 26, tint, 0.85);
    discharge(ctx, 10 + 36 * q, launch.start, tint, 11);
    ctx.restore();
  }
  if (s.serverTime < p.capacitorUntil) drawCap(ctx, p, s, x, y);
  if (s.serverTime < p.breakdownUntil) drawGround(ctx, p, s, x, y);
}
function drawWeapon(ctx, p, s, x, y) {
  const t = s.time;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  const shot = eventFor(s.events, "shot", p.id, t, 130);
  ctx.translate(-4 * kick(shot, t, 130), 0);
  muzzleFlash(ctx, shot, t, 72, 0, 13, "#70d9ef");
  const gold = STEEL,
    goldDark = OUTLINE,
    goldLight = STEEL_LIGHT,
    metal = STEEL_DARK,
    metalDark = BORE;
  ctx.fillStyle = metalDark;
  ctx.strokeStyle = goldDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-9, -13, 27, 26, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = gold;
  ctx.strokeStyle = goldDark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(5, -16, 10, 32, 4);
  ctx.fill();
  ctx.stroke();
  const rotorX = 13,
    spin = t * 0.008,
    rotorR = 18;
  ctx.strokeStyle = goldDark;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(rotorX, 0, 8, rotorR, 0, 0, Math.PI);
  ctx.stroke();
  for (let k = 0; k < 4; k++) {
    const a = spin + (k * Math.PI) / 2,
      oy = Math.sin(a) * rotorR,
      ox = Math.cos(a) * 4.5;
    if (oy >= 0) continue;
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * (-oy / rotorR);
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.roundRect(rotorX + ox - 4.5, oy - 3, 9, 6, 2.5);
    ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = metal;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(47, 0);
  ctx.stroke();
  ctx.strokeStyle = goldLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.lineTo(48, 0);
  ctx.stroke();
  for (const px of [28, 39]) {
    ctx.fillStyle = gold;
    ctx.strokeStyle = goldDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px - 3, -8, 6, 16, 2);
    ctx.fill();
    ctx.stroke();
  }
  const plateX = 54,
    L = 17,
    T = 6,
    gap = 7;
  ctx.strokeStyle = metalDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(45, 0);
  ctx.lineTo(49, -gap - 4);
  ctx.lineTo(plateX, -gap - 4);
  ctx.moveTo(45, 0);
  ctx.lineTo(49, gap + 4);
  ctx.lineTo(plateX, gap + 4);
  ctx.stroke();
  ctx.fillStyle = gold;
  ctx.strokeStyle = goldDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(plateX, -gap - T, L, T, 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(plateX, gap, L, T, 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(190,202,208,.78)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(plateX + 3, -gap - 0.5);
  ctx.lineTo(plateX + L - 3, -gap - 0.5);
  ctx.moveTo(plateX + 3, gap + 0.5);
  ctx.lineTo(plateX + L - 3, gap + 0.5);
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(rotorX, 0, 8, rotorR, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(190,202,208,.62)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(rotorX - 1, 0, 6, 15, 0, Math.PI * 1.08, Math.PI * 1.72);
  ctx.stroke();
  for (let k = 0; k < 4; k++) {
    const a = spin + (k * Math.PI) / 2,
      oy = Math.sin(a) * rotorR,
      ox = Math.cos(a) * 4.5;
    if (oy < 0) continue;
    ctx.save();
    ctx.globalAlpha = 0.72 + 0.28 * (oy / rotorR);
    ctx.fillStyle = goldLight;
    ctx.strokeStyle = goldDark;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rotorX + ox - 4.5, oy - 3, 9, 6, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  const mid = plateX + L * 0.55,
    b1 = Math.sin(t * 0.041) * 3.5,
    b2 = Math.cos(t * 0.033) * 3;
  ctx.strokeStyle = "rgba(80,205,235,.22)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(mid, -gap);
  ctx.lineTo(mid - 3, -2 + b1);
  ctx.lineTo(mid + 3, 2 + b2);
  ctx.lineTo(mid, gap);
  ctx.stroke();
  ctx.strokeStyle = "rgba(225,253,255,.98)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function drawLauncher(ctx, p, s, x, y) {
  const { time, events } = s;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  const lx = -31,
    bx = lx + 22,
    br = 6.8;
  ctx.fillStyle = BORE;
  ctx.strokeStyle = STEEL;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(lx - 9, -8, 22, 16, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = STEEL;
  ctx.strokeStyle = OUTLINE;
  ctx.beginPath();
  ctx.roundRect(lx + 7, -8, 20, 16, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#626d72";
  ctx.beginPath();
  ctx.roundRect(lx + 10, -5.5, 12, 11, 4.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx, 0, br + 1.5, 0, Math.PI * 2);
  ctx.fillStyle = STEEL;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx, 0, br, 0, Math.PI * 2);
  ctx.fillStyle = OUTLINE;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + 1.2, 0.8, br - 1.5, 0, Math.PI * 2);
  ctx.fillStyle = BORE;
  ctx.fill();
  const ev = eventFor(events, "grenade_launch", p.id, time, 800),
    launchAge = ev ? time - ev.start : 9999,
    launching = !!ev && launchAge < HANDOFF;
  let loading = false,
    seated = false,
    rechargeLoading = false,
    gx = bx,
    sc = 1,
    alpha = 1;
  if (launching) {
    gx = bx + ease(launchAge / HANDOFF) * 10;
  } else {
    const loadAge = ev ? time - (ev.start + HANDOFF) : 9999;
    loading = p.grenadeCharges > 0 && loadAge >= 0 && loadAge < CHAMBER;
    seated = p.grenadeCharges > 0 && loadAge >= CHAMBER;
    rechargeLoading = p.grenadeCharges === 0 && p.grenadeRechargeAt > 0;
    if (loading) {
      const q = ease(loadAge / CHAMBER);
      gx = bx - 15 + 15 * q;
      sc = 0.72 + 0.28 * q;
      alpha = 0.55 + 0.45 * q;
    } else if (rechargeLoading) {
      const remain = Math.max(0, p.grenadeRechargeAt - s.serverTime),
        rp = clamp(1 - remain / RECHARGE, 0, 1),
        ap = ease(clamp(rp / 0.35, 0, 1)),
        seat = ease(clamp((rp - 0.55) / 0.45, 0, 1));
      gx = bx - 16 + 16 * seat;
      sc = 0.55 + 0.45 * ap;
      alpha = 0.12 + 0.88 * ap;
    }
  }
  if (launching || loading || seated || rechargeLoading) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (!launching || launchAge / HANDOFF < 0.58) {
      ctx.beginPath();
      ctx.arc(bx, 0, br - 0.7, 0, Math.PI * 2);
      ctx.clip();
    }
    ctx.translate(gx, 0);
    ctx.scale(sc, sc);
    ctx.fillStyle = "#3b4449";
    ctx.strokeStyle = BORE;
    ctx.lineWidth = 1.4 / sc;
    ctx.beginPath();
    ctx.roundRect(-7.5, -4.5, 11, 9, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.2, 0, 4.3, -Math.PI / 2, Math.PI / 2);
    ctx.fillStyle = modeColor(p);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(2.8, -1.5, 1.25, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(225,248,252,.55)";
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(bx - 2.1, -2.1, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(125,137,143,.28)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx, 0, br + 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const cap = 2,
    spacing = 7;
  for (let i = 0; i < cap; i++) {
    const dx = lx - 3 + i * spacing;
    ctx.beginPath();
    ctx.arc(dx, 0, 2.7, 0, Math.PI * 2);
    ctx.fillStyle = OUTLINE;
    ctx.fill();
    if (i < p.grenadeCharges) {
      ctx.beginPath();
      ctx.arc(dx, 0, 2.55, 0, Math.PI * 2);
      ctx.fillStyle = modeColor(p);
      ctx.fill();
    } else if (i === p.grenadeCharges && p.grenadeRechargeAt) {
      const rp = clamp(
        1 - (p.grenadeRechargeAt - s.serverTime) / RECHARGE,
        0,
        1,
      );
      ctx.globalAlpha = 0.12 + 0.88 * ease(rp);
      ctx.beginPath();
      ctx.arc(dx, 0, 2.55, 0, Math.PI * 2);
      ctx.fillStyle = modeColor(p);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}
function drawCap(ctx, p, s, x, y) {
  const t = s.time;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.bodyAngle || 0);
  for (const side of [-1, 1]) {
    glow(ctx, 0, side * 41, 29, "#00baff", 0.8);
    ctx.save();
    ctx.translate(0, side * 41);
    discharge(ctx, 23, Math.floor(t / 55), "#00baff", 3, true);
    ctx.restore();
  }
  const off = 41,
    len = 34,
    th = 7,
    ult = s.serverTime < p.breakdownUntil;
  ctx.fillStyle = "#68777e";
  ctx.strokeStyle = "#414b50";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-len / 2, -off - th / 2, len, th, 3);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-len / 2, off - th / 2, len, th, 3);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(200,245,255,.78)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-12, -off + 4);
  ctx.lineTo(12, -off + 4);
  ctx.moveTo(-12, off - 4);
  ctx.lineTo(12, off - 4);
  ctx.stroke();
  if (ult) {
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = "#d9a52f";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(-len / 2 - 1, -off - th / 2 - 1, len + 2, th + 2, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-len / 2 - 1, off - th / 2 - 1, len + 2, th + 2, 4);
    ctx.stroke();
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-len / 2, -off - th / 2, len, th, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-len / 2, off - th / 2, len, th, 3);
    ctx.stroke();
    ctx.restore();
  }
  const spin = t * 0.0038;
  for (let k = 0; k < 3; k++) {
    const ph = spin + (k * Math.PI * 2) / 3,
      q = Math.sin(ph) * 12,
      b = Math.cos(ph) * 13;
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = "#55cbe9";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(q, -off + 5);
    ctx.quadraticCurveTo(q + b, 0, q, off - 5);
    ctx.stroke();
    ctx.globalAlpha = 0.58;
    ctx.strokeStyle = "#dffaff";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(q, -off + 5);
    ctx.lineTo(q + b * 0.55, -off * 0.35);
    ctx.lineTo(q - b * 0.28, 0);
    ctx.lineTo(q + b * 0.5, off * 0.35);
    ctx.lineTo(q, off - 5);
    ctx.stroke();
  }
  ctx.restore();
}
function drawGround(ctx, p, s, x, y) {
  const t = s.time;
  ctx.save();
  ctx.translate(x, y);
  for (let k = 0; k < 10; k++) {
    const seed = k * 2.17,
      phase = (t * 0.0022 + seed) % 1,
      a = seed * 2.4,
      r = 35 + phase * 75;
    ctx.globalAlpha = 0.9 * (1 - phase);
    ctx.strokeStyle = "#dffaff";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
    ctx.lineTo(Math.cos(a + 0.12) * r * 0.65, Math.sin(a + 0.12) * r * 0.65);
    ctx.lineTo(Math.cos(a - 0.08) * r, Math.sin(a - 0.08) * r);
    ctx.stroke();
    ctx.globalAlpha = 0.3 * (1 - phase);
    ctx.strokeStyle = "#55cbe9";
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.restore();
}
