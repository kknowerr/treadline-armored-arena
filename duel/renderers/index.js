import { drawWreck, GUNS } from "./effects.js";
import { glow, eventFor, ease, discharge } from "./common.js";
import { drawSpecial } from "./special.js";
import { drawSoldier } from "./soldier.js";
import { drawTesla } from "./tesla.js";
import { drawProjectileSet } from "./projectiles.js";
import { drawPicks, drawOrbit, drawFrost } from "./mountaineer.js";
import { drawDrones, drawScreen } from "./hive.js";
import { drawStream, drawHeatState, drawSlug } from "./flamer.js";
import { drawBeam, drawTether, drawOverhaul } from "./warden.js";
import { drawBunker, drawTrips } from "./sapper.js";
import { drawMagneticWake, drawPolarityMark, drawPolarity, pulseDuration } from "./lodestone.js";
import { drawLance, drawLens, drawPanes } from "./lancer.js";
import { veil, drawMirageEvent, drawDecoyTag } from "./mirage.js";
import { drawJuggernautState, drawRam } from "./juggernaut.js";
export { drawRocks } from "./mountaineer.js";
export { drawStuckCharges, drawSmoke } from "./projectiles.js";
import { flashAlpha, EDGE_MS } from "./effects.js";
export { hitEdge, FLASH_MS } from "./effects.js";
export {
  stepEffects,
  resetEffects,
  drawLowEffects,
  drawHighEffects,
} from "./effects.js";
// Cache both soft lights once. Fade the sprite instead of rebuilding gradients.
const lights = [];
function hitLight(shield) {
  const slot = shield ? 1 : 0;
  if (lights[slot]) return lights[slot];
  const tile = document.createElement("canvas");
  tile.width = tile.height = 92;
  const c = tile.getContext("2d");
  const light = c.createRadialGradient(46, 46, 6, 46, 46, 46);
  const rgb = shield ? "150,240,255" : "255,255,255";
  light.addColorStop(0, "rgb(" + rgb + ")");
  light.addColorStop(1, "rgba(" + rgb + ",0)");
  c.fillStyle = light;
  c.fillRect(0, 0, 92, 92);
  lights[slot] = tile;
  return tile;
}

export function drawHitFlashes(ctx, hits, s) {
  for (const [id, hit] of hits) {
    const age = s.time - hit.start;
    if (age >= EDGE_MS) hits.delete(id);
    const alpha = flashAlpha(age);
    if (!alpha) continue;
    const p = s.players.find(p => p.id === id && p.alive && !p.hidden);
    if (!p) continue;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= alpha;
    ctx.drawImage(hitLight(hit.shield), p.x - s.camera.x - 46, p.y - s.camera.y - 46);
    ctx.restore();
  }
}
export function drawPlayerTank(ctx, p, s) {
  if (!s.portrait) {
    drawStream(ctx, p, s);
    drawTether(ctx, p, s);
    drawBunker(ctx, p, s);
    drawLance(ctx, p, s);
  }
  ctx.save();
  // Your own tank stays faintly visible to you while Saboflage runs, and so
  // does your own Decoy.
  if (s.isLocal && (p.cloakUntil > s.serverTime || p.decoy)) ctx.globalAlpha = p.decoy ? 0.6 : 0.4;
  // A fading Mirage is a faint shimmer to enemies, with no name or health bar.
  const shown = s.portrait || veil(ctx, p, s);
  if (!s.portrait && shown) {
    if (!(p.airUntil > s.serverTime || p.vaultUntil > s.serverTime)) {
      ctx.save();
      ctx.translate(p.x - s.camera.x + 4, p.y - s.camera.y + 7);
      ctx.rotate(p.bodyAngle || 0);
      ctx.fillStyle = "#0e20364d";
      ctx.beginPath();
      ctx.roundRect(-34, -31, 68, 62, 11);
      ctx.fill();
      ctx.restore();
    }
    drawMagneticWake(ctx, p, s);
    drawWake(ctx, p, s);
  }
  (p.classId === "tesla"
    ? drawTesla
    : p.classId === "soldier"
      ? drawSoldier
      : drawSpecial)(ctx, p, s);
  ctx.restore();
  if (s.portrait || !shown) return;
  drawOrbit(ctx, p, s);
  drawFrost(ctx, p, s);
  drawScreen(ctx, p, s);
  drawHeatState(ctx, p, s);
  drawBeam(ctx, p, s);
  drawPolarityMark(ctx, p, s);
  drawLens(ctx, p, s);
  drawJuggernautState(ctx, p, s);
  drawDecoyTag(ctx, p, s);
  const x = p.x - s.camera.x,
    y = p.y - s.camera.y,
    col = s.isLocal ? "#2aa7df" : "#d95f59";
  // An item shield is a pale ring. Fix Er' Up shows small green crosses.
  if (p.barrierHp > 0) {
    ctx.save();
    ctx.strokeStyle = "#7fd3ff";
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(s.time / 120);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 47, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (p.fixUntil > s.serverTime) {
    ctx.save();
    ctx.fillStyle = "#4fc46f";
    for (let i = 0; i < 3; i++) {
      const t = (s.time / 900 + i / 3) % 1,
        cx = x + Math.cos(i * 2.1) * 26,
        cy = y - 10 - 30 * t;
      ctx.globalAlpha = Math.sin(Math.PI * t);
      ctx.fillRect(cx - 5, cy - 1.5, 10, 3);
      ctx.fillRect(cx - 1.5, cy - 5, 3, 10);
    }
    ctx.restore();
  }
  // EMP: crackling sparks around a disabled tank.
  if (p.empUntil > s.serverTime) {
    ctx.save();
    ctx.strokeStyle = "#8fd6ff";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = s.time / 70 + i * 1.6;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30);
      ctx.lineTo(x + Math.cos(a + 0.2) * 40, y + Math.sin(a + 0.2) * 36);
      ctx.lineTo(x + Math.cos(a + 0.35) * 33, y + Math.sin(a + 0.35) * 42);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Just back in the arena, and safe until it attacks.
  if (p.spawnProtectedUntil > s.serverTime) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(s.time / 90);
    ctx.beginPath();
    ctx.arc(x, y, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const aura = p.breachUntil > s.serverTime ? "#d67039" : null;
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
  if (p.snaredUntil > s.serverTime)
    drawMark(ctx, x, y, s.time, p.snaredUntil > s.serverTime);
  ctx.save();
  if (s.touch) {
    ctx.translate(x, y - 42);
    ctx.scale(0.86, 0.86);
    ctx.translate(-x, 42 - y);
  }
  ctx.fillStyle = "#0e1c2bed";
  ctx.beginPath();
  const burning = Math.max(0, (p.burnUntil || 0) - s.serverTime);
  const lift = p.burnStacks || burning ? 10 : 0;
  ctx.roundRect(x - 42, y - 84 - lift, 84, 42 + lift, 5);
  ctx.fill();
  ctx.fillStyle = "#41515c";
  ctx.fillRect(x - 35, y - 51, 70, 6);
  ctx.fillStyle = s.isLocal ? "#55d0ff" : "#ff7763";
  ctx.fillRect(x - 35, y - 51, 70 * Math.max(0, Math.min(1, p.hp / p.maxHp)), 6);
  ctx.fillStyle = "#0e1c2b99";
  for (let i = 1; i < 5; i++) ctx.fillRect(x - 35 + i * 14, y - 51, 1, 6);
  if (p.bonusHp) {
    ctx.fillStyle = "#e8b23a";
    ctx.fillRect(x - 35, y - 44, (70 * p.bonusHp) / DuelKit.demo.supply.health, 3);
  }
  if (p.barrierHp) {
    ctx.fillStyle = "#7fd3ff";
    ctx.fillRect(x - 35, y - 47, (70 * p.barrierHp) / DuelKit.demo.reserve.shield, 3);
  }
  if (p.guardHp) {
    ctx.fillStyle = "#c9d3d6";
    ctx.fillRect(x - 35, y - 41, (70 * p.guardHp) / DuelKit.demo.slam.guard, 3);
  }
  ctx.textAlign = "center";
  ctx.font = "700 15px 'Barlow Condensed', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(p.name, x, y - 70 - lift, 76);
  if (p.supporter) {
    ctx.fillStyle = "#ffd36b";
    ctx.fillText("★", x - Math.min(38, ctx.measureText(p.name).width / 2) - 10, y - 70 - lift);
  }
  ctx.font = "700 11px Barlow, sans-serif";
  ctx.fillStyle = s.isLocal ? "#84deff" : "#ffa18d";
  ctx.fillText(p.classId.toUpperCase(), x, y - 55 - lift, 78);
  if (lift) drawHeat(ctx, x - 35, y - 61, p.burnStacks, burning);
  ctx.restore();
}
export function drawBouncePoint(ctx, x, y) {
  ctx.save();
  glow(ctx, x, y, 18, "#41ffc7", 0.9);
  ctx.fillStyle = "#c1ffeb";
  ctx.strokeStyle = "#113438";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Only the Tracker receives this outline. Keep the scan above cover and smoke.
export function drawScan(ctx, scan, scene) {
  const { camera } = scene;
  if (scan?.until > scene.serverTime) {
    ctx.save();
    ctx.translate(scan.x - camera.x, scan.y - camera.y);
    const age = DuelKit.demo.mark.time - (scan.until - scene.serverTime);
    const pulse = scene.reducedMotion ? 0 : 1 - ease(age / 330);
    ctx.save();
    ctx.rotate(pulse * Math.PI / 4);
    const r = 41 + pulse * 24;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(r - 13, r);
      ctx.lineTo(r, r);
      ctx.lineTo(r, r - 13);
      ctx.strokeStyle = "#401637";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = pulse > 0.1 ? "#ffffff" : "#ff69ac";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
    ctx.rotate(scan.bodyAngle || 0);
    ctx.beginPath();
    ctx.roundRect(-32, -28, 64, 56, 9);
    ctx.rotate(scan.angle - (scan.bodyAngle || 0));
    ctx.moveTo(12, 0);
    ctx.arc(0, 0, 12, 0, 2 * Math.PI);
    ctx.moveTo(12, 0);
    ctx.lineTo(48, 0);
    for (const [width, color] of [[5, "#39152c"], [2.5, "#ff94cf"]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.restore();
  }
}
// Turning brackets around a marked tank. They lock shut while it is snared.
function drawMark(ctx, x, y, time, snared) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(snared ? Math.PI / 4 : time / 900);
  ctx.strokeStyle = "#e64a8b";
  ctx.lineWidth = snared ? 6 : 3.5;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.arc(0, 0, snared ? 43 : 50, -0.45, 0.45);
    ctx.moveTo(snared ? 36 : 43, 0);
    ctx.lineTo(snared ? 50 : 57, 0);
    ctx.stroke();
  }
  ctx.restore();
}
// Separate the next ignition's buildup from the active burn countdown.
function drawHeat(ctx, x, y, stacks, burning) {
  const { hits, time } = DuelKit.demo.burn;
  const step = 70 / hits;
  for (let i = 0; i < hits; i++) {
    ctx.fillStyle = i >= stacks ? "#693629" : stacks >= hits - 2 ? "#ff492c" : "#ff962d";
    ctx.fillRect(x + i * step, y, step - 1, 6);
    if (i < stacks) {
      ctx.fillStyle = "#ffe799";
      ctx.fillRect(x + i * step, y, step - 1, 2);
    }
  }
  if (burning) {
    ctx.fillStyle = "#ffb72e";
    ctx.fillRect(x, y + 7, 70 * Math.min(1, burning / time), 2);
  }
}
const teamColor = (s, id) => (s.ally(id) ? "#2aa7df" : "#d95f59");
// Fading hull afterimages and a launch ring make each dash read at a glance.
let dashGhosts = [];
const dashing = new Map();
export function drawDashes(ctx, s) {
  for (const id of dashing.keys())
    if (!s.players.some(p => p.id === id)) dashing.delete(id);
  for (const p of s.players) {
    const active = p.alive && p.dashTicks > 0;
    if (active) {
      const ghost = { x: p.x, y: p.y, angle: p.dashAngle, at: s.time };
      ghost.color = teamColor(s, p.id);
      const last = dashing.get(p.id);
      ghost.launch = !last;
      // Sample by distance so high refresh rates don't stack opaque ghosts.
      if (!last || Math.hypot(last.x - p.x, last.y - p.y) >= 10) {
        dashGhosts.push(ghost);
        dashing.set(p.id, ghost);
      }
    } else dashing.delete(p.id);
  }
  dashGhosts = dashGhosts.filter((g) => s.time - g.at < 320);
  for (const g of dashGhosts) {
    const left = 1 - ease((s.time - g.at) / 320);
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
export function drawProjectilesAndFields(ctx, s) {
  drawProjectileSet(ctx, s);
  const picks = s.picks || [];
  drawPicks(ctx, { ...s, picks: picks.filter((k) => k.kind !== "slug") });
  for (const k of picks) if (k.kind === "slug") drawSlug(ctx, k, s);
  drawDrones(ctx, s);
  drawTrips(ctx, s);
  drawPanes(ctx, s);
}
// Both players see where a Scout left, the path it took and where it landed.
function drawBlink(ctx, e, t, s) {
  const x = e.from.x - s.camera.x,
    y = e.from.y - s.camera.y,
    endX = e.x - s.camera.x,
    endY = e.y - s.camera.y,
    left = 1 - t;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = teamColor(s, e.id);
  if (!s.reducedMotion) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(endY - y, endX - x));
    const length = Math.hypot(endX - x, endY - y);
    for (let i = -3; i <= 3; i++) {
      const u = Math.min(1, t * 1.8 + Math.abs(i) * 0.05);
      ctx.globalAlpha = 0.8 * (1 - u);
      ctx.strokeStyle = i % 2 ? "#b5fbff" : "#c9a1ff";
      ctx.lineWidth = i === 0 ? 4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(length * u, 6 * i);
      ctx.lineTo(length, 9 * i);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = 0.6 * left ** 3;
      ctx.strokeStyle = "#befaff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(length * (i + t) / 4, 0, 7, 30 * left, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 0.3 * left;
  ctx.lineWidth = 34 * left;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.globalAlpha = 0.45 * left;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = left;
  ctx.lineWidth = 5;
  for (const [cx, cy, r] of [
    [x, y, 46 * left],
    [endX, endY, 30 + 50 * t],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
// The hit circle can sit inside the drawn gun. Walk back along the
// incoming line to the outermost face of the displayed hull or barrel.
export function sparkOrigin(e, target) {
  if (!target) return e;
  const dx = -Math.cos(e.incoming), dy = -Math.sin(e.incoming);
  const side = e.sparkSide ??= Math.max(-28, Math.min(28,
    (e.y - target.y) * dx - (e.x - target.x) * dy));
  function edge(angle, length, width) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const forward = dx * c + dy * s, across = dy * c - dx * s;
    let near = 0, far = Infinity;
    for (const [pos, speed, extent] of [[-side * across, forward, length], [side * forward, across, width]]) {
      if (Math.abs(speed) < 1e-6) {
        if (Math.abs(pos) > extent) return 0;
        continue;
      }
      const mid = -pos / speed, half = extent / Math.abs(speed);
      near = Math.max(near, mid - half);
      far = Math.min(far, mid + half);
    }
    return far >= near ? far : 0;
  }
  const gun = GUNS[target.classId];
  const tip = dx * Math.cos(target.angle) + dy * Math.sin(target.angle) > 0
    ? edge(target.angle, gun?.muzzle ?? 58, (gun?.tubes ?? 0) + 10) : 0;
  const reach = Math.max(edge(target.bodyAngle || 0, 35, 32), tip) + 2;
  return { x: target.x + dx * reach - dy * side, y: target.y + dy * reach + dx * side };
}

// Seed once per impact. Successive hits vary slightly without jittering
// between frames or moving the point of contact.
export function drawSparkFan(ctx, e, age, camera, reduced, target) {
  if (!Number.isFinite(e.incoming) || age < 0 || age >= 145) return;
  const { x, y } = sparkOrigin(e, target);
  const u = reduced ? 0 : age / 145;
  const seed = reduced ? 0 : (e.sparkSeed ??= Math.random() * Math.PI * 2);
  const color = e.shield ? "#68eaff" : e.amount >= 40 ? "#ffce61" : "#f2fcff";
  ctx.save();
  ctx.translate(x - camera.x, y - camera.y);
  ctx.rotate(e.incoming + Math.PI + 0.14 * Math.sin(seed));
  ctx.globalAlpha *= Math.min(1, (145 - age) / 90);
  for (let j = -2; j <= 2; j++) {
    const length = 11 + 3 * Math.cos(seed + j * 2.4);
    ctx.save();
    ctx.rotate(j * 0.5 + 0.06 * Math.sin(seed + j * 3));
    ctx.fillStyle = j % 2 && !e.shield ? "#ffb74c" : color;
    ctx.beginPath();
    ctx.moveTo(u * length, 0);
    ctx.lineTo(length, u - 1);
    ctx.lineTo(length, 1 - u);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawCombatEvents(ctx, events, s) {
  for (const e of events) {
    const age = s.time - e.start;
    // A socket event can arrive after the browser stamped this animation frame.
    if (age < 0) continue;
    if (e.type === "death" && Number.isFinite(e.x)) drawWreck(ctx, e, age, s);
    if (age < 600 && (e.type === "vent" || e.melt)) {
      const q = age / 600;
      ctx.save();
      ctx.translate(e.x - s.camera.x, e.y - s.camera.y);
      ctx.globalAlpha = 1 - q;
      glow(ctx, 0, 0, e.radius, "#ff6012", 0.55);
      const r = e.radius * (1 - (1 - q) ** 3);
      ctx.strokeStyle = "#ff771a";
      ctx.lineWidth = 9 - 7 * q;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.stroke();
      discharge(ctx, r, e.start, "#ffb13a", 30);
      ctx.restore();
    }
    if (e.type === "pulled" && age < DuelKit.demo.slam.pull) {
      const target = s.players.find(p => p.id === e.id);
      if (target) {
        ctx.save();
        ctx.globalAlpha = 1 - age / DuelKit.demo.slam.pull;
        ctx.strokeStyle = "#76efff";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(e.x - s.camera.x, e.y - s.camera.y);
        ctx.lineTo(target.x - s.camera.x, target.y - s.camera.y);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Hit-direction marker: a red arc on your own tank, on the side the hit
    // landed. It uses only the impact point, so it never reveals a hidden shooter.
    if (e.type === "damage" && e.id === s.localId && age < 900) {
      const me = s.players.find((p) => p.id === e.id);
      const dx = e.x - me?.x, dy = e.y - me?.y;
      if (me && Math.hypot(dx, dy) > 4) {
        const angle = Math.atan2(dy, dx), width = Math.min(0.9, 0.35 + e.amount / 120);
        ctx.save();
        ctx.translate(me.x - s.camera.x, me.y - s.camera.y);
        ctx.globalAlpha = Math.min(1, (900 - age) / 300);
        ctx.lineCap = "round";
        ctx.lineWidth = 9;
        ctx.strokeStyle = "#0b1218";
        ctx.beginPath();
        ctx.arc(0, 0, 64, angle - width / 2, angle + width / 2);
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.strokeStyle = e.shield ? "#68eaff" : "#ef5f4f";
        ctx.stroke();
        ctx.rotate(angle);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(78, 0);
        ctx.lineTo(69, -6);
        ctx.lineTo(69, 6);
        ctx.fill();
        ctx.restore();
      }
    }
    if (e.type === "damage" && age < 620) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (620 - age) / 200);
      ctx.font = "15px 'Black Ops One', sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#753328";
      const x = e.x - s.camera.x,
        y = e.y - s.camera.y - 82 - age * 0.06;
      ctx.strokeText("−" + e.amount, x, y);
      ctx.fillText("−" + e.amount, x, y);
      ctx.restore();
    }
    if (e.type === "dodge" && age < 620) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (620 - age) / 200);
      ctx.font = "14px 'Black Ops One', sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#1f6f4c";
      const x = e.x - s.camera.x,
        y = e.y - s.camera.y + 62 + age * 0.04,
        text = e.full ? "Dodged" : "Half damage";
      ctx.strokeText(text, x, y);
      ctx.fillText(text, x, y);
      ctx.restore();
    }
    if (e.type === "ability" && e.name === "blink" && age < 800)
      drawBlink(ctx, e, age / 800, s);
    if (e.type === "ability" && ["attract", "repel", "flip"].includes(e.name) && age < pulseDuration(e.name))
      drawPolarity(ctx, e, age / pulseDuration(e.name), s);
    if (e.type === "decoyPop") drawMirageEvent(ctx, e, age, s);
    if (e.type === "ram" || e.type === "plowed") drawRam(ctx, e, age, s);
    if (e.type === "ability" && e.name === "overhaul" && age < 700)
      drawOverhaul(ctx, e, age / 700, s);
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
    if (e.type === "explosion" && age < 420) {
      if (e.effect === "charge" && !s.reducedMotion) {
        const q = ease(age / 420);
        ctx.save();
        ctx.translate(e.x - s.camera.x, e.y - s.camera.y);
        ctx.globalAlpha = 1 - q;
        glow(ctx, 0, 0, e.radius, "#ff5626", 0.85);
        for (let i = 0; i < 16; i++) {
          ctx.rotate(Math.PI / 8);
          const reach = e.radius * (0.47 + 0.5 * Math.sqrt(q)) * (0.86 + 0.14 * Math.sin(i * 5));
          ctx.fillStyle = i % 2 ? "#ff7a28" : "#ffdb6c";
          ctx.beginPath();
          ctx.moveTo(12, -10);
          ctx.lineTo(reach, 0);
          ctx.lineTo(12, 10);
          ctx.fill();
          ctx.fillStyle = "#422b34";
          ctx.fillRect(reach, -3, 6, 5);
        }
        discharge(ctx, e.radius * Math.sqrt(q), e.start, "#fff2c0", 22);
        ctx.restore();
      }
      // A flash, then a shockwave that stops at the blast radius.
      const t = Math.max(0, age) / 420,
        size = e.radius || 65,
        reach = size * (1 - (1 - t) ** 3);
      ctx.save();
      ctx.translate(e.x - s.camera.x, e.y - s.camera.y);
      for (const [radius, color, alpha] of [
        [size * 0.62 * (1 - t * 0.5), "#f08a35", 0.6],
        [size * 0.36 * (1 - t), "#fff3c9", 0.95],
      ]) {
        ctx.globalAlpha = alpha * (1 - t) ** 1.5;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = "#d9a52f";
      ctx.lineWidth = 2 + 6 * (1 - t);
      ctx.beginPath();
      ctx.arc(0, 0, reach, 0, Math.PI * 2);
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

export const accents = {
  soldier: "#ffbb25", tesla: "#a376ff", enforcer: "#ff3e91",
  flanker: "#00f5ce", artillery: "#ff641b", scout: "#bbff29",
  gunner: "#585d64", tracker: "#22ed56", mountaineer: "#83e6ff",
  hive: "#fcff00", flamer: "#e40a27", warden: "#6effaa",
  lodestone: "#ff384e", lancer: "#336dff", juggernaut: "#ed54ff",
  sapper: "#d58e48", mirage: "#b28cff",
};

const travel = new Map();
export function drawWake(ctx, p, s) {
  const now = s.serverTime, color = accents[p.classId];
  if (!color || p.cloakUntil > now) return;
  const active = p.vaultBoostUntil > now || p.screenUntil > now ||
    p.meltdownUntil > now || p.tetherUntil > now || p.bunkerUntil > now ||
    p.lensUntil > now || p.prismUntil > now || p.hermesUntil > now ||
    p.breachUntil > now || p.capacitorUntil > now ||
    p.frenzyUntil > now || p.blitzEnd > now || p.rushUntil > now ||
    p.siegeEnd > now || p.firepowerUntil > now || p.dashTicks > 0;
  const shot = eventFor(s.events, "shot", p.id, s.time, 180);
  const blink = p.classId === "scout" && s.events.find(e =>
    e.type === "ability" && e.name === "blink" && e.id === p.id && s.time - e.start < 350);
  const power = active ? 1 : blink ? 1 - (s.time - blink.start) / 350 :
    shot ? 0.55 * (1 - (s.time - shot.start) / 180) : 0;
  ctx.save();
  ctx.translate(p.x - s.camera.x, p.y - s.camera.y);
  ctx.rotate(p.bodyAngle || 0);
  const opposite = p.classId === "lodestone" ? "#247bff" : color;
  const phase = s.reducedMotion ? 0 : s.time * 0.002;
  const intensity = 0.62 + power * 0.38;
  ctx.save();
  ctx.rotate(phase);
  if (opposite === color) glow(ctx, 0, 0, 72, color, intensity);
  else {
    glow(ctx, 0, 24, 56, color, intensity);
    glow(ctx, 0, -24, 56, opposite, intensity);
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha *= intensity;
  ctx.rotate(phase);
  const segments = p.classId === "artillery" ? 4 : 8;
  for (let i = 0; i < segments; i++) {
    const start = i * Math.PI * 2 / segments;
    ctx.beginPath();
    ctx.arc(0, 0, 43 + power * 4 + Math.sin(phase * 2), start, start + 3.6 / segments);
    ctx.strokeStyle = i < segments / 2 ? color : opposite;
    ctx.lineWidth = 2 + power;
    ctx.stroke();
  }
  ctx.restore();
  const prev = travel.get(p.id);
  const moved = prev && p.trackTravel > prev.distance ? s.time : prev?.moved ?? -Infinity;
  travel.set(p.id, { distance: p.trackTravel, moved });
  const fade = Math.max(0, 1 - (s.time - moved) / 240);
  if (fade > 0 && !(p.airUntil > now)) {
    for (const side of [-1, 1]) {
      const y = side * 22;
      for (let i = 0; i < 7; i++) {
        const q = ((p.trackTravel || 0) / 84 + i / 7) % 1;
        if (q * 84 > (p.trackTravel || 0)) continue;
        ctx.globalAlpha = fade * (1 - q) * (0.16 + power * 0.52);
        ctx.fillStyle = side > 0 ? color : opposite;
        ctx.fillRect(-30 - q * 84, y - 5, 4, 10);
        if (power) ctx.fillRect(-32 - q * 90, y + side * (10 + i), 15 * power, 2);
      }
    }
  }
  ctx.restore();
}
