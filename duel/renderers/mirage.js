// Mirage's sleek hull and scattergun, its Fade shimmer, Ambush and Decoys.
import { barrel, clamp, hatch, kick, muzzleFlash, shape, STEEL, STEEL_DARK } from "./common.js";

const VEIL = "#b28cff";

export function drawMirage(ctx, p, s, { body, dark, light }, rect) {
  const shot = s.events.findLast((e) => e.type === "shot" && e.id === p.id && s.time - e.start < 120),
    back = 3 * kick(shot, s.time, 120),
    primed = p.ambushShots > 0 && p.ambushShotsUntil > s.serverTime;
  // A short, wide scattergun with a flared muzzle.
  barrel(ctx, 10 - back, 0, 26, 10);
  shape(ctx, [[34 - back, -7], [42 - back, -9], [42 - back, 9], [34 - back, 7]], STEEL_DARK);
  muzzleFlash(ctx, shot, s.time, 46 - back, 0, 11, primed ? VEIL : "#ffc061");
  // A low, swept hull with angled side skirts.
  shape(ctx, [[-27, -15], [-12, -21], [14, -19], [26, -6], [26, 6], [14, 19], [-12, 21], [-27, 15]], body);
  shape(ctx, [[14, -14], [22, -5], [22, 5], [14, 14]], light);
  // Mirror panels down the flanks catch the light.
  for (const side of [-1, 1]) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-20, side * 15);
    ctx.lineTo(8, side * 16);
    ctx.lineTo(4, side * 11);
    ctx.lineTo(-18, side * 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = VEIL;
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(s.time / 300 + side);
    ctx.fillRect(-14, side * 13 - 1, 16, 2);
    ctx.globalAlpha = 1;
  }
  rect(-6, -8, 15, 16, 5, STEEL);
  hatch(ctx, -2, dark, light);
  // Ambush's charged shots show as pips on the deck.
  if (primed)
    for (let i = 0; i < p.ambushShots; i++) {
      ctx.fillStyle = VEIL;
      ctx.beginPath();
      ctx.arc(-20 + i * 6, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
}

// How a fading Mirage is drawn: faint to its own team, a heat-haze shimmer to
// enemies who catch it moving. Returns false when nothing else should show.
export function veil(ctx, p, s) {
  const hidden = p.fadeUntil > s.serverTime || p.ambushUntil > s.serverTime;
  if (!hidden) return true;
  if (s.isLocal) {
    ctx.globalAlpha = 0.4;
    return true;
  }
  ctx.globalAlpha = 0.14 + 0.06 * Math.sin(s.time / 60);
  ctx.translate(Math.sin(s.time / 47) * 2, Math.cos(s.time / 53) * 2);
  return false;
}

// A soft ring where Fade or Ambush starts, and a puff where a Decoy bursts.
export function drawMirageEvent(ctx, e, age, s) {
  const x = e.x - s.camera.x,
    y = e.y - s.camera.y;
  if (e.type === "decoyPop" && age < 450) {
    const t = age / 450;
    ctx.save();
    ctx.globalAlpha = 0.8 * (1 - t);
    ctx.strokeStyle = VEIL;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x, y, (e.radius || 110) * (1 - (1 - t) ** 3) * (1 - i * 0.12), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

// Your own Decoys carry a label so you know which is which.
export function drawDecoyTag(ctx, p, s) {
  if (!p.decoy || !s.isLocal) return;
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y;
  ctx.save();
  ctx.font = "11px 'Black Ops One', sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = VEIL;
  ctx.globalAlpha = clamp(0.6 + 0.4 * Math.sin(s.time / 150), 0, 1);
  ctx.fillText("DECOY", x, y + 52);
  ctx.restore();
}
