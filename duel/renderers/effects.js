// Short-lived smoke, flames, sparks and shell casings. All of it is cosmetic
// and drawn only for tanks this browser can see.
import { clamp, glow } from "./common.js";

const LIMIT = 420;
// Where each gun ejects casings and ends, measured from the tank's centre.
export const GUNS = {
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

export const EDGE_MS = 160;
export function hitEdge(hit, now) {
  const age = hit ? now - hit.start : -1;
  return age >= 0 && age < EDGE_MS ? 0.25 * (1 - age / EDGE_MS) : 0;
}
// A hit tank flashes white for a moment, so hits read with the sound off.
export const FLASH_MS = 80;
export const flashAlpha = (age) => (age >= 0 && age < FLASH_MS ? 0.32 * (1 - age / FLASH_MS) : 0);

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
  // Your own direct hits get the spark fan instead; every other hit, yours
  // included, throws sparks here.
  if (e.type === "damage" && !(e.confirmed && Number.isFinite(e.incoming)) && !s.reducedMotion && p) {
    const angle = Math.atan2(e.y - p.y, e.x - p.x);
    const count = e.amount >= 40 ? 9 : 4;
    for (let i = 0; i < count; i++)
      spark(e.x, e.y, angle + spread(1.6), 185 + spread(90),
        e.shield ? "#68eaff" : i % 2 ? "#fff2ce" : "#ff9f43", 190);
  } else if (e.type === "explosion") burst(e);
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
  if (beat) {
    for (const m of s.missiles) exhaust(m);
    for (const b of s.bullets) if (b.kind === "rocket") exhaust(b);
  }
  // Integrate exponential drag over the actual frame interval. Compact
  // survivors in place, preserving the newest particles under the cap.
  const drag = Math.exp(-dt / 260), travel = 0.26 * (1 - drag);
  let count = 0;
  for (const q of particles) {
    const previous = q.age;
    q.age += dt;
    if (q.age >= q.life) continue;
    const step = q.kind === "casing"
      ? Math.max(0, Math.min(dt, 300 - previous)) / 1000 : travel;
    q.x += q.vx * step;
    q.y += q.vy * step;
    if (q.kind === "casing") q.turn += q.spin * step;
    else {
      q.vx *= drag;
      q.vy *= drag;
    }
    particles[count++] = q;
  }
  if (count > LIMIT) particles.copyWithin(0, count - LIMIT, count);
  particles.length = Math.min(count, LIMIT);
}
function exhaust(m) {
  const size = m.mini ? 5 : 8,
    x = m.x - Math.cos(m.angle) * 18,
    y = m.y - Math.sin(m.angle) * 18;
  smoke(x, y, m.angle + Math.PI + spread(0.4), 30, size, 480);
  flame(x, y, m.angle + Math.PI, 40, size * 0.7, 120);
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
  const left = s.camera.x - 96, top = s.camera.y - 96;
  const right = s.camera.x + s.viewWidth + 96, bottom = s.camera.y + s.viewHeight + 96;
  for (const q of particles) {
    // Beams can cross the screen even if their origin is outside it.
    if (q.kind !== "beam" && (q.x < left || q.y < top || q.x > right || q.y > bottom)) continue;
    if (kinds.includes(q.kind)) draw[q.kind](ctx, q, q.age / q.life);
  }
  ctx.restore();
}
export const drawLowEffects = (ctx, s) => paint(ctx, s, ["smoke", "casing"]);
export const drawHighEffects = (ctx, s) => paint(ctx, s, ["flame", "spark", "beam"]);

// A short silhouette break, then a class-specific afterimage. The event owns
// its last visible position so the effect cannot follow a respawned tank.
export const wreckColors = {
  soldier: "#68d9ff",
  tesla: "#a8a0ff",
  enforcer: "#ff9b44",
  flanker: "#ffc66a",
  artillery: "#ff9258",
  scout: "#63ffe4",
  gunner: "#ffd267",
  tracker: "#7cf4ae",
  mountaineer: "#b2edff",
  hive: "#ffce52",
  flamer: "#ff642c",
  warden: "#67ffae",
  lodestone: "#78b4ff",
  lancer: "#ef92ff",
  sapper: "#f2c230",
  mirage: "#b28cff",
  juggernaut: "#ff8265",
};
export function drawWreck(c, e, age, s) {
  const color = wreckColors[e.classId];
  if (!color || age < 0 || age >= 950) return;
  const t = age / 950,
    q = 1 - (1 - t) ** 3,
    tau = Math.PI * 2;
  const arc = (r, ink, w, a = 0, b = tau) => {
    c.beginPath();
    c.arc(0, 0, r, a, b);
    c.strokeStyle = ink;
    c.lineWidth = w;
    c.stroke();
  };
  const stroke = (ink, w, ...xy) => {
    c.strokeStyle = ink;
    c.lineWidth = w;
    c.beginPath();
    for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
    c.stroke();
  };
  function repeat(n, fn, offset = 0) {
    for (let i = 0; i < n; i++) {
      c.save();
      c.rotate(offset + (i * tau) / n);
      fn(i);
      c.restore();
    }
  }
  const plate = (x, y, w, h, ink) => {
    c.fillStyle = ink;
    c.fillRect(x - w / 2, y - h / 2, w, h);
  };
  c.save();
  c.translate(e.x - s.camera.x, e.y - s.camera.y);
  c.rotate(e.angle || 0);
  c.globalAlpha = 1 - t * t;
  c.lineCap = "round";
  if (s.reducedMotion) {
    arc(31, color, 2);
    stroke(color, 4, -11, -11, 11, 11);
    stroke(color, 4, 11, -11, -11, 11);
    c.restore();
    return;
  }
  const light = (x, y, r, ink, strength) => glow(c, x, y, r, ink, strength);
  light(0, 0, 40 + q * 74, color, 0.6 * (1 - t));
  // The tread assemblies separate and settle while the smaller fragments spin.
  repeat(2, () => {
    c.translate(-8 * q, 25 + q * 18);
    c.rotate(q * 0.35);
    plate(0, 0, 49, 12, "#101c28");
    for (let j = -2; j <= 2; j++) plate(9 * j, 0, 6, 8, "#455260");
  });
  repeat(
    13,
    (i) => {
      const f = ((i * 7) % 13) / 13,
        d = (41 + f * 65) * q;
      c.translate(d, Math.sin(i * 5) * q * 11);
      c.rotate((i % 2 ? 1 : -1) * t * ((i % 5) + 2));
      plate(0, 0, 13 - 6 * f, 7 - 3 * f, "#18212d");
      plate(0, -2, 10 - 5 * f, 2, color);
    },
    0.14,
  );
  switch (e.classId) {
    case "soldier": // a six-piece Aegis
      repeat(6, () => {
        const d = 31 + q * 38;
        c.translate(d, 0);
        c.rotate(t * 0.36);
        stroke(color, 5, -9, -24, 4, -14, 4, 14, -9, 24);
        stroke("#e8fcff", 2, 0, -11, 0, 11);
      });
      break;
    case "tesla":
      repeat(
        7,
        (i) => {
          const j = Math.sin(i * 47 + t * 29) * 11;
          stroke(color, 5, 0, 0, 28, j, 42, -j, 55, j, 90 * q + 16, -3);
          stroke("#fff", 1.6, 0, 0, 28, j, 42, -j, 55, j, 90 * q + 16, -3);
        },
        t * 0.5,
      );
      break;
    case "enforcer":
      repeat(5, () => stroke(color, 4, 22, 0, 41, 6, 46, -2, 56 + 48 * q, 7), 0.5);
      arc(32 + q * 55, color, 8 * (1 - t));
      break;
    case "flanker":
      repeat(
        2,
        () => {
          c.translate(q * 78, 0);
          c.rotate(t * 2);
          arc(18, color, 3);
          repeat(3, () => plate(0, 15, 12, 5, "#fff1ad"));
        },
        0.42,
      );
      break;
    case "artillery":
      repeat(3, (i) => {
        const u = clamp((t - i * 0.15) * 1.65, 0, 1);
        if (!u) return;
        c.translate(16 + 24 * i, 0);
        light(0, 0, 46, color, 1 - u);
        arc(6 + u * 40, "#ffcc83", 6 * (1 - u) + 0.1);
      });
      break;
    case "scout":
      repeat(
        5,
        (i) => {
          const r = 95 * (1 - q) + 6;
          stroke("#d9ffff", 3, r, 0, r + 28, 0);
          arc(r, color, 4, i * 0.1, i * 0.1 + 0.71);
        },
        q * 2,
      );
      break;
    case "gunner":
      repeat(
        10,
        (i) => {
          const d = (i % 2 ? 50 : 78) * q;
          c.translate(d, 0);
          c.rotate(t * 5);
          plate(0, 0, 18, 6, "#ac6320");
          plate(0, -1, 16, 3, color);
          plate(8, 0, 3, 8, "#ffe7ae");
        },
        q * 0.8,
      );
      break;
    case "tracker":
      arc(26 + 45 * q, color, 2);
      repeat(4, () => stroke(color, 3, 22 + q * 42, 0, 42 + q * 52, 0), q * 0.78);
      stroke("#eafffa", 2, -124 * q, 0, 124 * q, 0);
      break;
    case "mountaineer":
      repeat(
        9,
        (i) => {
          c.translate(q * (i % 2 ? 66 : 87), 0);
          c.rotate(t * 0.85);
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(-18, 0);
          c.lineTo(15, -6);
          c.lineTo(4, 7);
          c.fill();
          stroke("#508bc0", 2, -13, 0, 8, 2);
        },
        0.12,
      );
      break;
    case "hive":
      repeat(
        6,
        () => {
          c.translate(23 + 48 * q, 0);
          c.rotate(t * 2);
          repeat(6, () => stroke(color, 2.5, 12, -7, 12, 7));
          light(0, 0, 10, color, 0.85);
        },
        q * 0.94,
      );
      break;
    case "flamer":
      repeat(
        12,
        (i) => {
          const d = ((i % 3) + 2) * q * 23;
          light(d, 0, 35, color, 1);
          light(d - 6, 0, 18, "#ffeb77", 1 - t);
        },
        t * 2,
      );
      break;
    case "warden":
      repeat(
        5,
        () => {
          c.translate(22 + q * 52, 0);
          c.rotate(-t * 2);
          plate(0, 0, 21, 7, color);
          plate(0, 0, 7, 21, color);
        },
        t * 2,
      );
      break;
    case "lodestone":
      repeat(
        2,
        (i) => {
          const ink = i ? "#ff6f74" : color,
            r = 18 + 65 * Math.sin(t * Math.PI);
          arc(r, ink, 5, -1.24, 1.24);
          light(r, 0, 24, ink, 0.96);
          plate(r, 0, 9, 9, "#fff");
        },
        t * 5,
      );
      break;
    case "lancer":
      repeat(
        3,
        () => {
          stroke(color, 6 * (1 - t), 8, 0, 118 * q, 0);
          stroke("#fff", 1.6, 8, 0, 118 * q, 0);
          arc(41 * q, color, 2, -0.5, 0.5);
        },
        q * 0.7,
      );
      break;
    case "sapper":
      // The last barricade breaks into striped blocks.
      repeat(6, (i) => {
        c.translate(20 + q * (i % 2 ? 42 : 64), 0);
        c.rotate((i % 2 ? 1 : -1) * t * 2);
        plate(0, 0, 24, 14, "#24252a");
        plate(0, 0, 21, 10, "#907956");
        for (let j = -1; j <= 1; j++) stroke(color, 3, 6*j-2, 4, 6*j+2, -4);
      });
      break;
    case "mirage":
      // Three fading images split off into the veil.
      repeat(3, () => {
        c.translate(68*q, 0);
        c.rotate(-t * 2);
        light(0, 0, 32, color, 0.7*(1-t));
        for (let j = -2; j <= 2; j++) {
          const offset = 7 * Math.sin(t * 13 + j);
          plate(offset, 7*j, 38 - 6*Math.abs(j), 4*(1-t), color);
        }
        arc(25, "#efe3ff", 2, t*4, t*4 + Math.PI);
      }, 0.5*t);
      break;
    case "juggernaut":
      repeat(
        4,
        () => {
          c.translate(30 + 42 * q, 0);
          c.rotate(0.55 * q);
          plate(0, 0, 23, 44, "#202b3e");
          plate(0, 0, 18, 38, "#67545a");
          for (let j = -1; j <= 1; j++) stroke(color, 3, -6, j * 10, 6, j * 10 - 4);
        },
        0.76,
      );
      break;
  }
  light(0, 0, 55, "#fff5ce", Math.max(0, 1 - 4 * t));
  c.restore();
}

// A death near the tank you watch pulses the screen's edge pale for a moment,
// so a close kill reads with the sound off. It is drawn in screen space and
// never moves the camera, which also drives mouse aim. Hidden deaths carry no
// position and never pulse. Returns the edge opacity, 0 when nothing shows.
export const DEATH_PULSE_MS = 220,
  DEATH_PULSE_RANGE = 560;
export function deathPulse(events, watched, now) {
  if (!watched || !Number.isFinite(watched.x)) return 0;
  let peak = 0;
  for (const e of events) {
    if (e.type !== "death" || e.id === watched.id || !Number.isFinite(e.x)) continue;
    const age = now - e.start,
      far = Math.hypot(e.x - watched.x, e.y - watched.y) / DEATH_PULSE_RANGE;
    if (age < 0 || age >= DEATH_PULSE_MS || far >= 1) continue;
    peak = Math.max(peak, 0.3 * (1 - age / DEATH_PULSE_MS) * (1 - far / 2));
  }
  return peak;
}
