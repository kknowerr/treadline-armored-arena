// Short-lived smoke, flames, sparks and shell casings. All of it is cosmetic
// and drawn only for tanks this browser can see.
import { clamp } from "./common.js";

const LIMIT = 420;
// Where each gun ejects casings and ends, measured from the tank's centre.
const GUNS = {
  soldier: { casing: 8, smoke: 2, muzzle: 60 },
  enforcer: { casing: 10, smoke: 4, muzzle: 62 },
  flanker: { casing: 5, smoke: 1, muzzle: 48 },
  scout: { casing: 6, smoke: 1, muzzle: 70 },
  gunner: { casing: 6, smoke: 1, muzzle: 60, tubes: 12 },
  tracker: { casing: 9, smoke: 3, muzzle: 88 },
  mountaineer: { casing: 6, smoke: 2, muzzle: 66 },
  hive: { casing: 4, smoke: 1, muzzle: 52 },
  sapper: { casing: 3, smoke: 1, muzzle: 44 },
  lodestone: { casing: 5, smoke: 1, muzzle: 50 },
  mirage: { casing: 7, smoke: 3, muzzle: 46 },
  juggernaut: { casing: 6, smoke: 2, muzzle: 40 },
  artillery: { casing: 0, smoke: 6, muzzle: 56 },
};
let particles = [],
  lastStep = 0;
const tanks = new Map(),
  trails = new Map();
const spread = (n) => (Math.random() - 0.5) * 2 * n;

export function resetEffects() {
  particles = [];
  tanks.clear();
  trails.clear();
}
function add(kind, x, y, angle, speed, options) {
  particles.push({
    kind,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    age: 0,
    ...options,
  });
}
function smoke(x, y, angle, speed, size, life, color = "#7d8588", alpha = 0.4) {
  add("smoke", x, y, angle, speed, { size, life, color, alpha });
}
function flame(x, y, angle, speed, size, life = 320) {
  add("flame", x, y, angle, speed, { size, life });
}
function spark(x, y, angle, speed, color = "#ffc65c", life = 260) {
  add("spark", x, y, angle, speed, { color, life });
}
// Turns a point in the tank's own frame into a map position.
function at(p, angle, forward, side) {
  return [
    p.x + Math.cos(angle) * forward - Math.sin(angle) * side,
    p.y + Math.sin(angle) * forward + Math.cos(angle) * side,
  ];
}
function casing(p, size, side, forward = -2) {
  const [x, y] = at(p, p.angle, forward, side * 12);
  add("casing", x, y, p.angle + side * (1.75 + spread(0.3)), 95 + spread(30), {
    size,
    life: 1500,
    turn: Math.random() * 6,
    spin: spread(16),
  });
}
function fired(p, e, s) {
  const gun = GUNS[p.classId];
  if (!gun) return;
  let side = 1,
    offset = 0;
  if (gun.tubes) {
    // The host alternates barrels. Count along between its updates.
    const tank = tanks.get(p.id);
    const fresh = !tank?.side || s.time - tank.shotAt > 400;
    side = fresh ? -(p.barrel || 1) : -tank.side;
    if (tank) Object.assign(tank, { side, shotAt: s.time });
    offset = side * gun.tubes;
  }
  e.side = side;
  if (gun.casing) casing(p, gun.casing, side);
  const [x, y] = at(p, p.angle, gun.muzzle, offset);
  for (let i = 0; i < gun.smoke; i++)
    smoke(x, y, p.angle + spread(0.5), 50 + spread(30), 6 + gun.smoke, 380);
  if (p.classId === "artillery")
    for (let i = 0; i < 7; i++) {
      const [bx, by] = at(p, p.angle, -26, spread(6));
      smoke(bx, by, p.angle + Math.PI + spread(0.5), 120 + spread(50), 13, 620);
    }
}
function burst(e) {
  const size = e.radius || 65,
    count = Math.round(clamp(size / 9, 3, 15));
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    smoke(e.x, e.y, angle, size * (0.5 + Math.random()), size / 4, 750, "#5b6265", 0.42);
    flame(e.x, e.y, angle + 1, size * (0.6 + Math.random()), size / 6, 340);
    spark(e.x, e.y, angle + 2, size * (2 + 2 * Math.random()));
  }
}
// Pieces of wall breaking off. Big holes also throw up dust.
function crumble({ spots }) {
  const every = Math.ceil(spots.length / 14);
  for (let i = 0; i < spots.length; i += every) {
    const [x, y] = spots[i],
      angle = Math.random() * Math.PI * 2;
    spark(x, y, angle, 70 + spread(50), "#c3cccd");
    if (spots.length > 5)
      smoke(x, y, angle, 25 + spread(20), 11, 700, "#7d8a8d", 0.45);
  }
}
function ignite(p, color) {
  for (let i = 0; i < 14; i++) {
    const angle = (i * Math.PI) / 7;
    flame(p.x, p.y, angle, 120 + spread(30), 9, 420);
    spark(p.x, p.y, angle + 0.2, 220 + spread(60), color);
  }
}
function react(e, s) {
  const p = s.players.find((p) => p.id === e.id && p.alive);
  if (e.type === "explosion") burst(e);
  else if (e.type === "wall") crumble(e);
  else if (e.type === "rockBreak") crumble({ spots: Array.from({ length: 8 }, () => [e.x + spread(16), e.y + spread(16)]) });
  else if (e.type === "shatter" || e.type === "pickHit" || e.type === "chilled")
    for (let i = 0; i < 10; i++) spark(e.x, e.y, (i * Math.PI) / 5, 150 + spread(50), "#bff0ff");
  else if (e.type === "teleport")
    for (const [x, y] of [[e.x, e.y], [e.toX, e.toY]])
      for (let i = 0; i < 14; i++) spark(x, y, (i * Math.PI) / 7, 160 + spread(50), e.color);
  else if (e.type === "decoyPop")
    for (let i = 0; i < 12; i++) spark(e.x, e.y, (i * Math.PI) / 6, 130 + spread(40), "#b28cff");
  // Drone IDs never match player IDs.
  else if (e.type === "droneShot") add("beam", e.x, e.y, 0, 0, { tx: e.tx, ty: e.ty, life: 175, still: s.reducedMotion });
  else if (e.type === "droneDown" || e.type === "fizzle")
    for (let i = 0; i < 10; i++) spark(e.x, e.y, (i * Math.PI) / 5, 140 + spread(50), "#f3b33d");
  else if (!p) return;
  else if (e.type === "shot") fired(p, e, s);
  else if (e.type === "minigun_shot") casing(p, 4, Math.random() < 0.5 ? 1 : -1, 4);
  else if (e.type === "ignite") ignite(p, "#ff8a3c");
  else if (e.type === "vent")
    for (let i = 0; i < 28; i++) spark(e.x + Math.cos(i * 0.224) * 40, e.y + Math.sin(i * 0.224) * 40, i * 0.224, 380 + spread(60), i % 2 ? "#ff8a3c" : "#ffd36b");
  else if (e.type === "overheat" || e.type === "thermalShock" || e.type === "stuck" || e.type === "slammed")
    for (let i = 0; i < 12; i++) spark(e.x, e.y, (i * Math.PI) / 6, 170 + spread(50), e.type === "thermalShock" ? "#e8fbff" : "#ff8a3c");
  else if (e.type === "tripped")
    for (let i = 0; i < 10; i++) spark(e.x, e.y, (i * Math.PI) / 5, 160 + spread(40), "#ff3b3b");
  else if (e.type === "ram" || e.type === "plowed")
    for (let i = 0; i < 10; i++) spark(e.x, e.y, (e.angle || 0) + spread(1.2), 200 + spread(60), e.type === "plowed" ? "#ffd36b" : "#ff8a3c");
  else if (e.type === "attracted" || e.type === "repelled")
    for (let i = 0; i < 10; i++) spark(e.x, e.y, (i * Math.PI) / 5, 150 + spread(40), e.type === "attracted" ? "#ff4d4d" : "#4d8dff");
  else if (e.type === "overhauled")
    for (let i = 0; i < 10; i++) spark(e.x, e.y, (i * Math.PI) / 5, 120 + spread(40), "#5fe08a");
  else if (e.type === "emped")
    for (let i = 0; i < 12; i++) spark(p.x, p.y, (i * Math.PI) / 6, 200 + spread(40), "#8fd6ff");
  else if (["marked", "snare", "supplied"].includes(e.type))
    for (let i = 0; i < 12; i++)
      spark(p.x, p.y, (i * Math.PI) / 6, 170 + spread(40), e.type === "supplied" ? "#ffd76a" : "#e64a8b");
  else if (e.type === "ability" && e.name === "incendiary")
    for (const side of [-12, 12])
      for (let i = 0; i < 7; i++) {
        const [x, y] = at(p, p.angle, 56, side);
        flame(x, y, p.angle + spread(0.5), 110 + spread(60), 8, 380);
      }
  else if (e.type === "ability" && e.name === "hammer") {
    const reach = DuelKit.demo.hammer.reach;
    for (let i = 0; i < (e.empowered ? 18 : 10); i++) {
      const angle = e.angle + spread(DuelKit.demo.hammer.halfAngle),
        d = reach * (0.6 + 0.35 * Math.random());
      smoke(
        p.x + Math.cos(angle) * d,
        p.y + Math.sin(angle) * d,
        angle,
        60,
        11,
        520,
        "#8c8778",
      );
    }
  }
}
// Skids when a tank stops, and an engine cough with a lick of flame as it sets off.
function engine(p, s, dt) {
  let tank = tanks.get(p.id);
  const travel = p.trackTravel || 0;
  if (!tank || tank.life !== p.life) {
    tank = { life: p.life, travel, speed: 0, moving: false, since: s.time };
    tanks.set(p.id, tank);
  }
  const speed = clamp(((travel - tank.travel) / dt) * 1000, 0, 900);
  tank.travel = travel;
  tank.speed += (speed - tank.speed) * (1 - Math.exp(-dt / 55));
  const held = s.time - tank.since,
    body = p.bodyAngle || 0,
    airborne = p.airUntil > s.serverTime;
  if (tank.moving ? tank.speed < 25 : tank.speed > 70) {
    tank.moving = !tank.moving;
    tank.since = s.time;
    if (airborne || held < 220) return;
    for (const side of [-21, 21])
      if (tank.moving) {
        const [x, y] = at(p, body, -34, side * 0.6);
        for (let i = 0; i < 4; i++)
          smoke(x, y, body + Math.PI + spread(0.5), 70 + spread(30), 8, 520, "#565d60", 0.45);
        for (let i = 0; i < 2; i++)
          flame(x, y, body + Math.PI + spread(0.25), 90, 5, 200);
      } else
        for (let i = 0; i < 7; i++) {
          // Dust rolls forward and out from under each tread.
          const [x, y] = at(p, body, 34 - i * 10, side * 1.25);
          smoke(x, y, body + Math.sign(side) * (0.5 + Math.random()), 85 + spread(35), 13, 800, "#83898b", 0.5);
        }
  }
}
// Flames that keep going for as long as their cause does.
function sustain(p, s) {
  const now = s.serverTime;
  if (p.burnUntil > now)
    flame(p.x + spread(22), p.y + spread(22), -Math.PI / 2 + spread(0.4), 45, 9, 420);
  if (p.classId === "gunner" && p.incendiaryUntil > now) {
    const [x, y] = at(p, p.angle, 60, Math.random() < 0.5 ? -12 : 12);
    flame(x, y, p.angle + spread(0.5), 45, 4, 180);
  }
  if (p.rushUntil > now || (p.blitzStart <= now && p.blitzEnd > now))
    for (const side of [-10, 10]) {
      const [x, y] = at(p, p.bodyAngle || 0, -34, side);
      flame(x, y, (p.bodyAngle || 0) + Math.PI + spread(0.3), 130, 8, 240);
    }
  else if (p.blitzEnd > now) {
    const [x, y] = at(p, p.bodyAngle || 0, -34, spread(14));
    smoke(x, y, (p.bodyAngle || 0) + Math.PI + spread(0.7), 80, 10, 480);
  }
}
export function stepEffects(s) {
  const dt = clamp(s.time - lastStep, 1, 100);
  lastStep = s.time;
  for (const e of s.events)
    if (!e.shown) {
      e.shown = true;
      react(e, s);
    }
  // A fixed beat keeps the amount of smoke the same on every screen.
  const beat = Math.floor(s.time / 33) !== Math.floor((s.time - dt) / 33);
  for (const p of s.players) {
    if (!p.alive) continue;
    engine(p, s, dt);
    if (beat) sustain(p, s);
  }
  // Forget hidden tanks, so nothing puffs where one comes back into view.
  for (const id of tanks.keys())
    if (!s.players.some((p) => p.id === id && p.alive)) tanks.delete(id);
  if (beat)
    for (const m of [...s.missiles, ...s.bullets.filter((b) => b.kind === "rocket")]) {
      const size = m.mini ? 5 : 8,
        x = m.x - Math.cos(m.angle) * 18,
        y = m.y - Math.sin(m.angle) * 18;
      smoke(x, y, m.angle + Math.PI + spread(0.4), 30, size, 480);
      flame(x, y, m.angle + Math.PI, 40, size * 0.7, 120);
    }
  const drag = Math.exp(-dt / 260);
  for (const q of particles) {
    q.age += dt;
    const step = q.kind === "casing" && q.age > 300 ? 0 : dt / 1000;
    q.x += q.vx * step;
    q.y += q.vy * step;
    if (q.kind === "casing") q.turn += q.spin * step;
    else {
      q.vx *= drag;
      q.vy *= drag;
    }
  }
  particles = particles.filter((q) => q.age < q.life).slice(-LIMIT);
}
const draw = {
  smoke(ctx, q, t) {
    ctx.globalAlpha = q.alpha * (1 - t);
    ctx.fillStyle = q.color;
    ctx.beginPath();
    ctx.arc(q.x, q.y, q.size * (0.5 + t), 0, Math.PI * 2);
    ctx.fill();
  },
  flame(ctx, q, t) {
    const r = q.size * (1 - t * 0.75);
    ctx.globalAlpha = 0.85 * (1 - t);
    ctx.fillStyle = t < 0.35 ? "#ffd071" : "#e8702f";
    ctx.beginPath();
    ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
    ctx.fill();
  },
  // A drone's quick tracer to its target.
  beam(ctx, q, t) {
    const dx = q.tx - q.x, dy = q.ty - q.y;
    const head = q.still ? 1 : Math.min(1, t / 0.72);
    const tail = q.still ? 0 : Math.max(0, (t - 0.28) / 0.72);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 3);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(q.x + dx * tail, q.y + dy * tail);
    ctx.lineTo(q.x + dx * head, q.y + dy * head);
    for (const [width, color] of [[7, "#8f491a99"], [4, "#ffb323"], [1.5, "#fffcd4"]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffdb";
    ctx.beginPath();
    ctx.arc(q.x + dx * head, q.y + dy * head, head === 1 ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
  spark(ctx, q, t) {
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = q.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(q.x - q.vx * 0.04, q.y - q.vy * 0.04);
    ctx.stroke();
  },
  // Casings arc up out of the gun, land, then lie there until they fade.
  casing(ctx, q, t) {
    const lift = q.age < 300 ? Math.sin((q.age / 300) * Math.PI) : 0;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
    ctx.translate(q.x, q.y - lift * 9);
    ctx.rotate(q.turn);
    ctx.scale(1 + lift * 0.3, 1 + lift * 0.3);
    ctx.fillStyle = "#d9a93f";
    ctx.strokeStyle = "#7d5c17";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-q.size / 2, -q.size / 5, q.size, q.size / 2.5, 1);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },
};
// Casings and tread smoke sit under the tanks. Flames and sparks go over them.
function paint(ctx, s, kinds) {
  ctx.save();
  ctx.translate(-s.camera.x, -s.camera.y);
  for (const q of particles)
    if (kinds.includes(q.kind)) draw[q.kind](ctx, q, q.age / q.life);
  ctx.restore();
}
export const drawLowEffects = (ctx, s) => paint(ctx, s, ["smoke", "casing"]);
export const drawHighEffects = (ctx, s) => paint(ctx, s, ["flame", "spark", "beam"]);
