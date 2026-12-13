// Mountaineer's hull, its Rock Wall boulders, the Ice-a-Rang, Ice³ icicles
// and the frost on tanks that carry Cold.
import { barrel, glow, clamp, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";
import { drawPlate } from "./warden.js";
import { drawRampart } from "./sapper.js";

const ICE = "#bff0ff",
  ICE_DARK = "#5fb6d9",
  ROPE = "#c9a46a";

export function drawMountaineer(ctx, p, s, { body, dark, light }, rect) {
  const shot = s.events.findLast((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 160),
    back = 5 * kick(shot, s.time, 160);
  // Burst rifle with a finned, frosted muzzle brake.
  barrel(ctx, 14 - back, 0, 44, 8);
  rect(55 - back, -6, 10, 12, 2, STEEL_DARK);
  ctx.fillStyle = ICE;
  ctx.fillRect(58 - back, -4.5, 2, 9);
  ctx.fillRect(61.5 - back, -4.5, 1.5, 9);
  muzzleFlash(ctx, shot, s.time, 68 - back, 0, 13);
  // Crampon spikes along both sides.
  ctx.fillStyle = STEEL_DARK;
  for (const side of [-1, 1])
    for (const x of [-18, -6, 6]) {
      ctx.beginPath();
      ctx.moveTo(x - 4, side * 20);
      ctx.lineTo(x, side * 26);
      ctx.lineTo(x + 4, side * 20);
      ctx.fill();
    }
  // A squat, angular hull like a rock face.
  shape(ctx, [[-26, -15], [-12, -21], [12, -19], [24, -9], [24, 9], [12, 19], [-12, 21], [-26, 15]], body);
  shape(ctx, [[-22, -11], [-8, -16], [2, -9], [-14, -4]], dark);
  shape(ctx, [[-22, 11], [-8, 16], [2, 9], [-14, 4]], dark);
  shape(ctx, [[8, -10], [20, -6], [20, 6], [8, 10]], light);
  // Coiled rope on the back deck.
  ctx.strokeStyle = ROPE;
  ctx.lineWidth = 2.5;
  for (const r of [7, 4]) {
    ctx.beginPath();
    ctx.arc(-17, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The ice pick rides on the turret, unless it is in the air.
  const thrown = (s.picks || []).some((k) => k.owner === p.id && k.kind === "pick");
  if (!thrown) {
    ctx.save();
    ctx.translate(2, -6);
    ctx.rotate(-0.5);
    pick(ctx, 0.8);
    ctx.restore();
  }
  rect(-4, -7, 16, 14, 4, STEEL);
  hatch(ctx, -2, dark, light);
}

// A pick: haft, head and a pale blade. Drawn around its middle.
function pick(ctx, scale = 1) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = "#6b4b2e";
  ctx.fillRect(-14, -2, 26, 4);
  ctx.fillStyle = STEEL;
  ctx.fillRect(10, -9, 5, 18);
  ctx.fillStyle = ICE;
  ctx.beginPath();
  ctx.moveTo(15, -9);
  ctx.lineTo(24, -13);
  ctx.lineTo(15, -4);
  ctx.fill();
  ctx.fillStyle = ICE_DARK;
  ctx.beginPath();
  ctx.moveTo(10, 9);
  ctx.lineTo(4, 14);
  ctx.lineTo(10, 4);
  ctx.fill();
  ctx.restore();
}

// Stable phases keep snow continuous at any frame rate, without a particle pool.
function snow(ctx, time, count, width, height) {
  ctx.save();
  ctx.fillStyle = "#eefeff";
  for (let i = 0; i < count; i++) {
    const phase = (i * 0.618 + time / (1150 + (i % 7) * 180)) % 1;
    const x = ((i * 0.38197) % 1 - 0.5) * width + Math.sin(time / 320 + i) * 6;
    const y = (phase - 0.5) * height;
    ctx.globalAlpha = 0.88 * Math.sin(phase * Math.PI);
    ctx.beginPath();
    ctx.arc(x, y, 0.9 + (i % 4) * 0.37, 0, 2 * Math.PI);
    ctx.fill();
    if (i % 5 === 0) {
      ctx.fillRect(x - 3.5, y - 0.5, 7, 1);
      ctx.fillRect(x - 0.5, y - 3.5, 1, 7);
    }
  }
  ctx.restore();
}

function frostArc(ctx, radius, angle, span) {
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = (i + 1) / 7;
    ctx.strokeStyle = i === 5 ? "#ffffff" : "#72dcff";
    ctx.lineWidth = 1 + i * 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, radius, angle - span * (6 - i) / 6, angle - span * (5 - i) / 6);
    ctx.stroke();
  }
  ctx.restore();
}

// Flying picks spin and trail frost. Icicles are long shards.
export function drawPicks(ctx, s) {
  for (const k of s.picks || []) {
    const x = k.x - s.camera.x,
      y = k.y - s.camera.y;
    ctx.save();
    ctx.translate(x, y);
    if (k.kind === "pick") {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = ICE;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const spin = s.reducedMotion ? 0 : s.time / 45;
      if (!s.reducedMotion) {
        frostArc(ctx, 26, spin, 2.3);
        frostArc(ctx, 21, spin + Math.PI, 1.9);
        snow(ctx, s.time, 10, 59, 58);
      }
      ctx.rotate(spin);
      ctx.shadowColor = ICE;
      ctx.shadowBlur = 10;
      pick(ctx, 1.25);
    } else {
      ctx.rotate(k.angle);
      glow(ctx, -10, 0, 20, "#66d8ff", 0.75);
      ctx.fillStyle = "#a7f1ff99";
      ctx.beginPath();
      ctx.moveTo(-60, 0);
      ctx.lineTo(-8, -4);
      ctx.lineTo(-8, 4);
      ctx.fill();
      shard(ctx, 1);
    }
    ctx.restore();
  }
}
function shard(ctx, scale) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.shadowColor = ICE;
  ctx.shadowBlur = 8;
  ctx.fillStyle = ICE;
  ctx.strokeStyle = ICE_DARK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-6, -6);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-4, -1, 18, 2);
  ctx.restore();
}

// Ice³ icicles circling the hull, at the same angles the host uses.
export function drawOrbit(ctx, p, s) {
  if (!(p.iceUntil > s.serverTime) || !p.icicles) return;
  const { ice } = DuelKit.demo,
    x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    left = (p.iceUntil - s.serverTime) / ice.time;
  ctx.save();
  ctx.strokeStyle = "rgba(191,240,255,.5)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.arc(x, y, ice.orbit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let slot = ice.count - p.icicles; slot < ice.count; slot++) {
    const a = (s.serverTime / 1000) * 3 + (slot * Math.PI * 2) / ice.count;
    ctx.save();
    ctx.translate(x, y);
    if (!s.reducedMotion) frostArc(ctx, ice.orbit, a, 1.18);
    ctx.translate(Math.cos(a) * ice.orbit, Math.sin(a) * ice.orbit);
    glow(ctx, 0, 0, 21, "#45cbff", 0.65);
    ctx.rotate(a + Math.PI / 2);
    shard(ctx, 1.15);
    ctx.restore();
  }
  if (!s.reducedMotion) {
    ctx.translate(x, y);
    snow(ctx, s.time, s.touch ? 18 : 33, 150, 154);
  }
  ctx.restore();
}

// Frost creeps over a tank with each Cold stack.
export function drawFrost(ctx, p, s) {
  if (!(p.coldUntil > s.serverTime) || !p.cold) return;
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    fade = clamp((p.coldUntil - s.serverTime) / 600, 0, 1);
  ctx.save();
  ctx.globalAlpha = (0.18 + 0.12 * p.cold) * fade;
  ctx.fillStyle = ICE;
  ctx.beginPath();
  ctx.arc(x, y, 34 + 4 * p.cold, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.85 * fade;
  ctx.strokeStyle = "#e8fbff";
  ctx.lineWidth = 1.6;
  // More crystals for each stack.
  for (let i = 0; i < 4 * p.cold; i++) {
    const a = i * 2.4 + p.cold,
      r = 22 + ((i * 7) % 14),
      cx = x + Math.cos(a) * r,
      cy = y + Math.sin(a) * r,
      size = 3 + p.cold;
    for (let k = 0; k < 3; k++) {
      const b = (k * Math.PI) / 3 + a;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(b) * size, cy - Math.sin(b) * size);
      ctx.lineTo(cx + Math.cos(b) * size, cy + Math.sin(b) * size);
      ctx.stroke();
    }
  }
  // Pips under the health bar show the stack count.
  ctx.globalAlpha = fade;
  for (let i = 0; i < DuelKit.demo.cold.max; i++) {
    ctx.fillStyle = i < p.cold ? ICE_DARK : "rgba(40,40,40,.25)";
    ctx.beginPath();
    ctx.arc(x - 12 + i * 12, y + 46, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Rock Wall boulders crack as they lose health and settle into dust at the end.
// Bulkhead plates and Ramparts share the list.
export function drawRocks(ctx, camera, rocks, serverTime) {
  for (const k of rocks || []) {
    if (k.kind === "bulkhead" || k.kind === "rampart") {
      const rise = clamp((serverTime - (k.born ?? serverTime)) / 200, 0, 1),
        sink = clamp((k.end - serverTime) / 400, 0, 1);
      (k.kind === "bulkhead" ? drawPlate : drawRampart)(ctx, k, k.x - camera.x, k.y - camera.y, (k.s / 2) * (0.6 + 0.4 * rise), 0.4 + 0.6 * sink);
      continue;
    }
    const x = k.x - camera.x,
      y = k.y - camera.y,
      rise = clamp((serverTime - (k.end - DuelKit.demo.rock.time)) / 200, 0, 1),
      sink = clamp((k.end - serverTime) / 400, 0, 1),
      size = (k.s / 2) * rise * (0.6 + 0.4 * sink),
      seed = parseInt(k.id.slice(0, 6), 16) || 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = 0.4 + 0.6 * sink;
    ctx.fillStyle = "rgba(40,45,40,.25)";
    ctx.beginPath();
    ctx.ellipse(3, 5, size + 3, size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        r = size * (1.02 + 0.16 * Math.sin(seed + i * 1.7));
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = "#8a8170";
    ctx.fill();
    ctx.strokeStyle = "#4f483c";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#a99f8b";
    ctx.beginPath();
    ctx.ellipse(-size * 0.25, -size * 0.3, size * 0.45, size * 0.3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Snow on top.
    ctx.fillStyle = "#f2f7f8";
    ctx.beginPath();
    ctx.ellipse(-size * 0.1, -size * 0.55, size * 0.5, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    if (rise < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - rise;
      ctx.fillStyle = ICE;
      for (let i = 0; i < 6; i++) {
        const a = seed + i * 2.4;
        ctx.fillRect(Math.cos(a) * 27 * rise, Math.sin(a) * 28 * rise - 10 * rise, 3, 3);
      }
      ctx.restore();
    }
    const damage = 1 - k.hp / k.maxHp;
    ctx.strokeStyle = "#2f2a22";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < Math.ceil(damage * 4); i++) {
      const a = seed + i * 2.1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * size * 0.5, Math.sin(a) * size * 0.5);
      ctx.lineTo(Math.cos(a + 0.4) * size * 0.95, Math.sin(a + 0.4) * size * 0.95);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// An EMP pulse ring, growing from where it was set off.
export function drawPulse(ctx, f, s) {
  const { grow, radius } = DuelKit.demo.emp,
    t = clamp((s.serverTime - f.born) / grow, 0, 1),
    x = f.x - s.camera.x,
    y = f.y - s.camera.y;
  ctx.save();
  ctx.globalAlpha = 1 - t * 0.7;
  ctx.strokeStyle = "#8fd6ff";
  ctx.lineWidth = 6 * (1 - t) + 2;
  ctx.beginPath();
  ctx.arc(x, y, radius * t, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.12 * (1 - t);
  ctx.fillStyle = "#8fd6ff";
  ctx.fill();
  ctx.restore();
}
