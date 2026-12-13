import {
  barrel,
  clamp,
  drawTreads,
  ease,
  eventFor,
  hatch,
  kick,
  muzzleFlash,
  muzzleWake,
  discharge,
  glow,
  plate,
  shape,
  STEEL,
  STEEL_DARK,
  sweep,
  teamPaint,
} from "./common.js";
import { drawMountaineer } from "./mountaineer.js";
import { drawHive } from "./hive.js";
import { drawFlamer } from "./flamer.js";
import { drawWarden } from "./warden.js";
import { drawSapper } from "./sapper.js";
import { drawLodestone } from "./lodestone.js";
import { drawLancer } from "./lancer.js";
import { drawMirage } from "./mirage.js";
import { drawJuggernaut } from "./juggernaut.js";
const hulls = new Map([
  ["mirage", drawMirage],
  ["juggernaut", drawJuggernaut],
  ["lodestone", drawLodestone],
  ["lancer", drawLancer],
  ["warden", drawWarden],
  ["sapper", drawSapper],
  ["hive", drawHive],
  ["flamer", drawFlamer],
  ["mountaineer", drawMountaineer],
  ["enforcer", drawEnforcer],
  ["flanker", drawFlanker],
  ["artillery", drawArtillery],
  ["scout", drawScout],
  ["gunner", drawGunner],
  ["tracker", drawTracker],
]);
export function drawSpecial(ctx, p, s) {
  const paint = teamPaint(ctx, p, s),
    x = p.x - s.camera.x,
    y = p.y - s.camera.y;
  ctx.save();
  const lift =
    p.airUntil > s.serverTime
      ? 16 * Math.sin((Math.PI * (p.airUntil - s.serverTime)) / 800)
      : p.vaultUntil > s.serverTime
        ? 14 * Math.sin((Math.PI * (p.vaultUntil - s.serverTime)) / DuelKit.demo.rock.vault)
        : 0;
  if (lift > 0) {
    ctx.fillStyle = "rgba(40,50,55,.25)";
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 36 - lift * 0.5, 30 - lift * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(0, -lift);
  if (p.frenzyUntil > s.serverTime) drawFrenzyAura(ctx, x, y, s.time);
  drawTreads(ctx, p, { ...s, color: paint.body, dark: paint.dark });
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  const rect = (...box) => plate(ctx, ...box);
  const art = hulls.get(p.classId);
  if (typeof art === "function") art(ctx, p, s, paint, rect);
  if (p.classId === "enforcer") drawHammer(ctx, p, s);
  ctx.restore();
}
// A pulsing glow with embers drifting outward, under the tank.
function drawFrenzyAura(ctx, x, y, time) {
  const pulse = Math.sin(time / 130),
    radius = 92 + 6 * pulse,
    glow = ctx.createRadialGradient(x, y, 18, x, y, radius);
  glow.addColorStop(0, "rgba(255,90,20,.95)");
  glow.addColorStop(0.55, "rgba(255,140,40,.6)");
  glow.addColorStop(1, "rgba(255,170,70,0)");
  ctx.save();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 22; i++) {
    const t = (time / 900 + i * 0.37) % 1,
      angle = i * 2.4 + time / 1600,
      reach = 36 + 54 * t;
    ctx.globalAlpha = Math.sin(Math.PI * t);
    ctx.fillStyle = i % 2 ? "#ff7a2e" : "#ffc25c";
    ctx.beginPath();
    ctx.arc(
      x + Math.cos(angle) * reach,
      y + Math.sin(angle) * reach - 8 * t,
      4.6 - 2.6 * t,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}
const lastShot = (p, s, length = 260) =>
  eventFor(s.events, "shot", p.id, s.time, length);
function bolts(ctx, points, color) {
  ctx.fillStyle = color;
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}
function vents(ctx, x, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const dx of [0, 4]) {
    ctx.moveTo(x + dx, -9);
    ctx.lineTo(x + dx, 9);
  }
  ctx.stroke();
}
function drawEnforcer(ctx, p, s, { body, dark, light }, rect) {
  const shot = lastShot(p, s, 340),
    back = 9 * kick(shot, s.time, 340);
  barrel(ctx, 7 - back, 0, 50, 17);
  rect(48 - back, -11, 11, 22, 3, STEEL_DARK);
  muzzleWake(ctx, shot, s, 60 - back, 24);
  muzzleFlash(ctx, shot, s.time, 60 - back, 0, 22);
  rect(-25, -24, 53, 48, 7, body);
  for (const side of [-1, 1]) rect(-20, side * 20 - 5, 36, 10, 3, dark);
  // A thick front plate sells the brawler role.
  shape(ctx, [[22, -24], [32, -15], [32, 15], [22, 24]], light);
  bolts(ctx, [[26, -14], [26, 14], [-20, -11], [-20, 11]], dark);
  vents(ctx, -19, dark);
  hatch(ctx, -1, dark, light);
}
function drawFlanker(ctx, p, s, { body, dark, light }, rect) {
  // Use only the visible hull and the pilot's own order, never an unseen partner.
  const owner = p.owner ?? p.id;
  const order = s.events.findLast(e => e.id === owner && e.type === "ability" &&
    e.name === "relay" && s.time - e.start < 550);
  if (order) {
    const t = ease((s.time - order.start) / 550);
    ctx.save();
    ctx.globalAlpha *= 1 - t;
    if (!s.reducedMotion) ctx.rotate((p.owner ? -1 : 1) * t * 2.6);
    const color = p.owner ? "#ffe38d" : "#73faff";
    for (let i = 0; i < 3; i++) {
      ctx.rotate(2 * Math.PI / 3);
      const r = p.owner ? 40 + t * 29 : 68 - t * 29;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r, -1.3, 0);
      ctx.stroke();
      shape(ctx, [[r - 7, -2], [r + 7, -2], [r, 10]], color);
    }
    ctx.restore();
  }
  if ((p.goal && Math.hypot(p.goal.x - p.x, p.goal.y - p.y) > 24) || p.rushUntil > s.serverTime) {
    ctx.save();
    const heading = p.goal ? Math.atan2(p.goal.y - p.y, p.goal.x - p.x) : p.bodyAngle;
    ctx.rotate((heading ?? p.angle) - p.angle);
    const hot = !p.goal;
    for (const side of [-1,1]) {
      const y = side * 19;
      const length = s.reducedMotion ? 22 : 22 + 8 * Math.sin(s.time / 47 + side);
      glow(ctx, -31, y, 18, hot ? "#ff670d" : "#ffe38d", 0.85);
      ctx.fillStyle = hot ? "#ff7528" : "#ffe38d";
      ctx.beginPath();
      ctx.moveTo(-23,y-5);
      ctx.lineTo(-30-length,y);
      ctx.lineTo(-23,y+5);
      ctx.fill();
      ctx.fillStyle = "#fffad6";
      ctx.fillRect(-38,y-1.5,16,3);
    }
    ctx.restore();
  }
  const shot = lastShot(p, s, 120),
    back = 4 * kick(shot, s.time, 120);
  for (const y of [-9, 9]) rect(-33, y - 3, 12, 6, 2, STEEL_DARK);
  barrel(ctx, 7 - back, 0, 38, 12);
  muzzleWake(ctx, shot, s, 46 - back, 9);
  muzzleFlash(ctx, shot, s.time, 46 - back, 0, 12);
  shape(
    ctx,
    [[-25, -17], [6, -19], [26, -7], [26, 7], [6, 19], [-25, 17], [-19, 0]],
    body,
  );
  for (const side of [-1, 1])
    shape(ctx, [[-26, side * 13], [-8, side * 15], [-22, side * 24]], dark);
  ctx.strokeStyle = light;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, -13);
  ctx.lineTo(20, -5);
  ctx.moveTo(8, 13);
  ctx.lineTo(20, 5);
  ctx.stroke();
  hatch(ctx, -3, dark, light);
  for (let i = 0; i <= (p.wingSide || 0); i++)
    rect(-17 + i * 5, -8, 3, 16, 1, "#ffe38d");
}
function drawScout(ctx, p, s, { body, dark, light }, rect) {
  const shot = lastShot(p, s, 110),
    back = 4 * kick(shot, s.time, 110),
    rail = eventFor(s.events, "rail", p.id, s.time, 500),
    charge = eventFor(s.events, "railCharge", p.id, s.time, 160),
    now = s.serverTime ?? s.time,
    spec = DuelKit.demo.rail,
    // While the railgun is up, the rifle folds away and twin rails slide out.
    up = p.railUntil > now ? Math.min(1, 1 - (p.railReadyAt - now) / spec.swap) : 0;
  if (up > 0) {
    const ready = p.railReadyAt <= now,
      reach = 30 + 52 * up,
      pulse = ready ? 0.55 + 0.45 * Math.sin(s.time / 70) : up * 0.6;
    for (const y of [-6, 6]) rect(8, y - 2.5, reach, 5, 1.5, STEEL_DARK);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#7fe9ff";
    for (let i = 0; i < 4; i++) if (14 + i * 14 < reach) ctx.fillRect(14 + i * 14, -8, 4, 16);
    ctx.fillRect(10, -1.5, reach - 4, 3);
    ctx.globalAlpha = 1;
    if (charge) {
      ctx.globalAlpha = 1 - (s.time - charge.start) / 160;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(10 + reach, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // A ring tightens around the hull during the swap.
    if (!ready) {
      ctx.strokeStyle = "#7fe9ff";
      ctx.globalAlpha = 0.8 * (1 - up);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + 30 * (1 - up), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  } else {
    barrel(ctx, 7 - back, 0, 62, 8);
    for (const x of [56, 62]) rect(x - back, -6, 3.5, 12, 1, STEEL_DARK);
    muzzleFlash(ctx, shot, s.time, 69 - back, 0, 11);
  }
  if (rail) {
    // Vent sideways from the muzzle as the rails retract.
    if (!s.reducedMotion) {
      const t = clamp((s.time - rail.start) / 500, 0, 1);
      ctx.save();
      ctx.translate(67, 0);
      ctx.globalAlpha = (1 - t) ** 2;
      ctx.lineWidth = 3 - t;
      ctx.strokeStyle = "#caffff";
      ctx.beginPath();
      ctx.ellipse(42 * t, 0, 6 + 18 * t, 8 + 63 * t, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const u = Math.sqrt(t) * (1 - i / 10);
          ctx.globalAlpha = (1 - t) * 0.44;
          ctx.fillStyle = i % 2 ? "#c0edff" : "#f2ffff";
          ctx.beginPath();
          ctx.arc(-24 * u + 5 * Math.cos(i * 4), side * (6 + u * 61), 3 + 9 * t, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    // The barrel stays hot after a rail shot.
    ctx.globalAlpha = 1 - (s.time - rail.start) / 500;
    ctx.fillStyle = "#e9fbff";
    ctx.fillRect(16, -3, 52, 6);
    ctx.globalAlpha = 1;
  }
  rect(-25, -17, 46, 34, 14, body);
  shape(ctx, [[6, -12], [19, -6], [19, 6], [6, 12]], light);
  rect(4, -19, 16, 7, 2, STEEL);
  ctx.fillStyle = "#bff0ff";
  ctx.fillRect(17, -17.5, 3, 4);
  hatch(ctx, -6, dark, light);
  ctx.save();
  ctx.translate(-15, 10);
  ctx.rotate(s.time / 900);
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 6, -0.9, 0.9);
  ctx.moveTo(0, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();
  ctx.restore();
}
// A long rifle with a muzzle brake, bipod and scope on a slim hull.
function drawTracker(ctx, p, s, { body, dark, light }, rect) {
  const shot = lastShot(p, s, 420),
    back = 12 * kick(shot, s.time, 420),
    loaded = p.bounceReady ? "#8ff0c4" : null;
  ctx.strokeStyle = STEEL_DARK;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(34 - back, 0);
    ctx.lineTo(44 - back, side * 11);
  }
  ctx.stroke();
  rect(5 - back, -6, 28, 12, 3, STEEL_DARK);
  barrel(ctx, 20 - back, 0, 60, 6.5);
  rect(76 - back, -6, 11, 12, 2, STEEL_DARK);
  ctx.fillStyle = loaded || "#20282b";
  for (const x of [79, 83]) ctx.fillRect(x - back, -4, 1.8, 8);
  if (loaded) {
    glow(ctx, 87 - back, 0, 15, loaded, 0.9);
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(s.time / 110);
    ctx.fillRect(36 - back, -1.5, 38, 3);
    ctx.globalAlpha = 1;
  }
  muzzleFlash(ctx, shot, s.time, 90 - back, 0, 20);
  shape(ctx, [[-27, -13], [-17, -21], [10, -17], [25, -7], [25, 7], [10, 17], [-17, 21], [-27, 13]], body);
  for (const side of [-1, 1])
    shape(ctx, [[-20, side * 11], [4, side * 9], [-2, side * 16], [-16, side * 18]], dark);
  shape(ctx, [[12, -8], [22, -4], [22, 4], [12, 8]], light);
  // The scope sits beside the breech, with its lens toward the muzzle.
  rect(0, -13.5, 22, 7, 3, STEEL);
  rect(18, -15, 6, 10, 2, STEEL_DARK);
  ctx.fillStyle = "#bff0ff";
  ctx.fillRect(21.5, -13, 2, 6);
  hatch(ctx, -10, dark, light);
}
function drawGunner(ctx, p, s, { body, dark, light }, rect) {
  for (const side of [-1, 1]) {
    const shot = s.events.findLast(
        (e) =>
          e.type === "shot" &&
          e.id === p.id &&
          e.side === side &&
          s.time - e.start < 200,
      ),
      back = 6 * kick(shot, s.time, 200),
      y = side * 12;
    barrel(ctx, 7 - back, y, 53, 14);
    rect(50 - back, y - 8, 7, 16, 2, STEEL_DARK);
    muzzleFlash(
      ctx,
      shot,
      s.time,
      61 - back,
      y,
      14,
      p.incendiaryUntil > s.serverTime ? "#ff7a2e" : undefined,
    );
  }
  rect(-25, -24, 53, 48, 7, body);
  // Ammunition boxes feed each barrel.
  for (const side of [-1, 1]) {
    rect(-21, side * 17 - 6, 20, 12, 3, dark);
    ctx.fillStyle = "#d9a93f";
    for (let x = 2; x < 14; x += 4) ctx.fillRect(x, side * 17 - 3, 2.5, 6);
  }
  hatch(ctx, -4, dark, light);
  ctx.fillStyle = "#ecf7fb";
  ctx.fillRect(20, -9, 4, 18);
  drawGunnerEffects(ctx, p, s, rect);
  const burst = eventFor(s.events, "minigun_shot", p.id, s.time, 80);
  if (burst && p.firepowerUntil > s.serverTime) {
    const fade = 1 - (s.time - burst.start) / 80;
    glow(ctx, 48, 0, 22, "#ffac18", fade);
    ctx.fillStyle = "#fff5ac";
    ctx.fillRect(47, -1.5, 7 + 12 * fade, 3);
  }
}

function drawGunnerEffects(ctx,p,s,rect){
 const now=s.serverTime,hot=now<p.incendiaryUntil;if(hot){ctx.save();ctx.globalAlpha=.3;ctx.strokeStyle="#e58a46";ctx.lineWidth=2;for(const y of[-12,12]){ctx.beginPath();ctx.roundRect(4,y-9,58,18,5);ctx.stroke()}ctx.restore()}
 if(!(now<p.firepowerUntil))return;const age=now-p.firepowerStart,h=ease(clamp(age/190,0,1)),mount=ease(clamp((age-150)/220,0,1)),rear=ease(clamp((age-300)/210,0,1)),mid=ease(clamp((age-460)/210,0,1)),front=ease(clamp((age-620)/210,0,1)),muzzle=ease(clamp((age-770)/130,0,1));
 ctx.save();ctx.globalAlpha=h;rect(-10-h*8,-8,8,16,3,"#344652");rect(2+h*8,-8,8,16,3,"#344652");ctx.restore();if(mount<=.01)return;ctx.save();ctx.translate(0,(1-mount)*11);rect(-7,-8,18,16,5,"#4f5960");const spin=(p.miniAngle||0),r=4.6,e1=13+10*rear,e2=e1+10*mid,e3=e2+10*front;for(let k=0;k<3;k++){const ph=spin+k*Math.PI*2/3,y=Math.sin(ph)*r;ctx.strokeStyle="#59656a";ctx.lineWidth=3.2;ctx.beginPath();ctx.moveTo(11,y);ctx.lineTo(e3,y);ctx.stroke()}if(muzzle>.01){ctx.globalAlpha=muzzle;rect(e3-3,-7,6,14,2.5,"#59656a");for(let k=0;k<3;k++){const ph=spin+k*Math.PI*2/3,y=Math.sin(ph)*r;ctx.fillStyle="#20272b";ctx.beginPath();ctx.roundRect(e3+.2,y-1.25,2.8,2.5,1.1);ctx.fill()}}ctx.restore();
}

function drawArtillery(ctx, p, s, { body, dark, light }, rect) {
  const now = s.serverTime,
    deploy = p.siegeReadyAt
      ? ease(
          clamp(1 - (p.siegeReadyAt - now) / DuelKit.demo.orbital.deploy, 0, 1),
        )
      : 0;
  // Outriggers brace the tank while the mortar is up.
  if (deploy)
    for (const angle of [0.8, 2.3, -0.8, -2.3]) {
      ctx.save();
      ctx.rotate(angle);
      rect(20, -4, 8 + 20 * deploy, 8, 2, STEEL);
      rect(24 + 20 * deploy, -8, 8, 16, 3, STEEL_DARK);
      ctx.restore();
    }
  const corners = (r) =>
    [0, 1, 2, 3, 4].map((i) => [
      r * Math.cos((i * 2 * Math.PI) / 5),
      r * Math.sin((i * 2 * Math.PI) / 5),
    ]);
  shape(ctx, corners(30), body);
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = light;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [x, y] of corners(23)) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.stroke();
  ctx.globalAlpha = 1;
  bolts(ctx, corners(23), dark);
  rect(-13, -11, 24, 22, 6, STEEL_DARK);
  if (p.siegeReadyAt) {
    rect(-32 * deploy, -16, 52 * deploy + 8, 32, 5, "#52616a");
    rect(-10, -11, 46 * deploy + 4, 22, 5, "#89969a");
    rect(16 * deploy, -6, 15 * deploy + 3, 12, 3, "#c96b43");
  } else if (p.volleyEnd > now) {
    const { windup, interval, recovery } = DuelKit.demo.volley;
    const age = now - p.volleyEnd + windup + 4 * interval + recovery;
    const slide = ease(clamp(age / (windup * 0.4), 0, 1));
    const raise =
      ease(clamp((age / windup - 0.55) / 0.45, 0, 1)) *
      ease(clamp((p.volleyEnd - now) / recovery, 0, 1));
    if (slide < 1) rect(4 - 18 * slide, -7, 34, 14, 4, "#59656a");
    if (raise > 0.01) {
      ctx.scale(1, raise);
      rect(9, -15, 32, 30, 5, "#59656a");
      // Each tube empties as its missile leaves.
      const launched = Math.floor((age - windup) / interval) + 1;
      [[15, -11], [15, 3], [29, -11], [29, 3]].forEach(([x, y], i) => {
        rect(x, y, 8, 8, 4, "#30383c");
        if (i < launched) {
          const dt = age - windup - interval * i;
          if (dt < 115) {
            glow(ctx, x + 4, y + 4, 15, "#ffbe52", 1 - dt / 115);
            muzzleFlash(ctx, { start: s.time - dt }, s.time, 42, (i - 1.5) * 7, 10);
          }
          return;
        }
        ctx.fillStyle = "#c96b43";
        ctx.beginPath();
        ctx.arc(x + 4, y + 4, 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  } else {
    const shot = lastShot(p, s, 420),
      back = 11 * kick(shot, s.time, 420);
    barrel(ctx, 4 - back, 0, 48, 16, "#59656a");
    rect(26 - back, -9, 6, 18, 2, "#c96b43");
    rect(44 - back, -10, 8, 20, 2, STEEL_DARK);
    muzzleWake(ctx, shot, s, 53 - back, 29);
    muzzleFlash(ctx, shot, s.time, 53 - back, 0, 24);
  }
}

// The hammer winds up behind the tank, then sweeps the exact area it can hit.
function drawHammer(ctx, p, s) {
  const length = 420,
    swing = s.events.findLast(
      (e) =>
        e.type === "ability" &&
        e.name === "hammer" &&
        e.id === p.id &&
        s.time - e.start < length,
    );
  const ready = p.hammerReadied
    ? ease(clamp(1 - (p.hammerReadyAt - s.serverTime) / DuelKit.demo.hammer.prep, 0, 1))
    : 0;
  const powered = swing ? swing.empowered : p.hammerEmpowered,
    glow = powered ? "#fff1b1" : "#a8def3";
  ctx.save();
  let turn = Math.PI / 2 - Math.PI * ready,
    out = 34 + 54 * ready,
    scale = 0.48 + 0.52 * ready;
  ctx.globalAlpha = p.hammerReadied ? 1 : 0.75;
  if (swing) {
    const { reach, halfAngle } = DuelKit.demo.hammer,
      range = reach,
      age = Math.max(0, s.time - swing.start),
      t = 1 - (1 - clamp(age / 150, 0, 1)) ** 3,
      fade = 1 - ease(clamp((age - 150) / (length - 150), 0, 1));
    // Stay on the angle of the swing even if the player turns.
    ctx.rotate(swing.angle - p.angle);
    turn = -Math.PI / 2 + (Math.PI / 2 + halfAngle) * t;
    sweep(ctx, Math.max(-halfAngle, turn - 1.5), Math.max(-halfAngle, turn), 48, range, glow, 0.7 * fade);
    // Ground fracture radiates at contact. Keep all marks inside the swing sector.
    const hit = clamp((age - 18) / 380, 0, 1);
    if (hit > 0 && !s.reducedMotion) {
      ctx.save();
      ctx.globalAlpha = (1 - hit) ** 1.4;
      ctx.lineCap = "round";
      ctx.strokeStyle = glow;
      ctx.lineWidth = 8 * (1 - hit);
      ctx.beginPath();
      ctx.arc(0, 0, range * (1 - 0.7 * (1 - hit) ** 4), -halfAngle, halfAngle);
      ctx.stroke();
      for (let i = -3; i <= 3; i++) {
        ctx.save();
        ctx.rotate(i * 0.17);
        ctx.beginPath();
        ctx.moveTo(57, 0);
        for (let j = 1; j <= 6; j++) {
          ctx.lineTo(57 + j * 25 * (1 - (1 - hit) ** 4), Math.sin(i*9+j*4)*9);
        }
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#323344";
        ctx.stroke();
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = powered ? "#ffb33c" : "#99eaff";
        ctx.stroke();
        ctx.restore();
      }
      ctx.translate(range * 0.74, 0);
      discharge(ctx, 16 + 65 * hit, swing.start, glow, 14);
      ctx.restore();
    }
    scale = powered ? 1.5 : 1.15;
    out = range - 32 * scale;
    ctx.globalAlpha = fade;
  }
  ctx.rotate(turn);
  const grip = 24;
  plate(ctx, grip, -3.5, Math.max(6, out - grip), 7, 3, STEEL);
  ctx.translate(out, 0);
  ctx.scale(scale, scale);
  if (powered) {
    ctx.save();
    ctx.globalAlpha *= 0.35 + 0.15 * Math.sin(s.time / 70);
    plate(ctx, -8, -25, 40, 50, 10, "#ffd76a");
    ctx.restore();
  }
  plate(ctx, -2, -18, 28, 36, 5, STEEL);
  for (const y of [-21, 14]) plate(ctx, -4, y, 32, 7, 2, STEEL_DARK);
  plate(ctx, 8, -11, 9, 22, 3, glow);
  if (swing || p.hammerReadied) {
    ctx.fillStyle = powered ? "#ffb733" : "#b8efff";
    for (const side of [-1, 1]) ctx.fillRect(-2, side * 20 - 1.5, 28, 3);
    ctx.fillStyle = "#fffdf0";
    ctx.fillRect(11, -9, 3, 18);
  }
  ctx.restore();
  if (p.blitzEnd > s.serverTime) {
    const charging = p.blitzStart > s.serverTime;
    const progress = clamp(1 - (p.blitzStart - s.serverTime) / DuelKit.demo.blitz.channel, 0, 1);
    ctx.save();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(1, side);
      for (let i = 0; i < 4; i++) {
        const t = ((s.reducedMotion ? 0 : s.time / 180) + i / 4) % 1;
        const x = charging ? 96 - t * 62 : 22 - 130 * t;
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.strokeStyle = i % 2 ? "#ffba55" : "#e4faff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, 24 + i * 5);
        ctx.lineTo(x - (charging ? 15 : 65), 28 + i * 5);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.strokeStyle = "#fff2bf";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 46 + 18 * (1 - progress), -1.15 * progress, 1.15 * progress);
    ctx.stroke();
    if (!charging) {
      ctx.fillStyle = "#ffac3866";
      ctx.beginPath();
      ctx.moveTo(-67,-43);
      ctx.lineTo(56,0);
      ctx.lineTo(-67,43);
      ctx.lineTo(12,0);
      ctx.fill();
      const elapsed = s.serverTime - p.blitzStart;
      if (!s.reducedMotion && elapsed < 240) {
        ctx.globalAlpha = 1 - elapsed / 240;
        discharge(ctx, 44 + elapsed / 4, p.blitzStart, "#fff2bf", 16);
      }
    }
    ctx.restore();
  }
}
