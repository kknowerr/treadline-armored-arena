import { drawPulse } from "./mountaineer.js";
import { glow, discharge } from "./common.js";
import { clamp, ease, OUTLINE, plate, shape, STEEL, STEEL_DARK } from "./common.js";
export function drawProjectileSet(ctx, s) {
  const { bullets, missiles, grenades, fields, camera, time } = s;
  for (const f of fields)
    if (f.mode !== "smoke") field(ctx, carried(f, s), s, fading(f, s));
  for (const b of bullets) {
    if (!s.reducedMotion && b.classId !== "tracker" && !b.pellet && !b.miniGun)
      drawFlightTrail(ctx, camera, b, 0.72, s.ally(b.owner));
    if (b.kind === "rocket") missile(ctx, b, camera, s.ally(b.owner));
    else bullet(ctx, b, camera, s.ally(b.owner));
  }
  for (const m of missiles) missile(ctx, m, camera, s.ally(m.owner));
  for (const g of grenades) grenade(ctx, g, camera);
}
// A stuck charge moves with the tank on screen, not with the last snapshot.
function carried(f, s) {
  const tank = f.stuck && s.players.find((p) => p.id === f.stuck);
  return tank ? { ...f, x: tank.x, y: tank.y } : f;
}
// Drawn over the tanks so a charge on your hull is hard to miss.
export function drawStuckCharges(ctx, s) {
  for (const f of s.fields) {
    if (f.mode !== "charge" || !f.stuck) continue;
    const at = carried(f, s);
    ctx.save();
    ctx.translate(at.x - s.camera.x, at.y - s.camera.y);
    ctx.scale(0.8, 0.8);
    chargeBody(ctx, s.time, f.boomAt ? 90 : 500);
    ctx.restore();
  }
}
// Drawn over everything, because tanks inside can't be seen from outside. It
// turns thin while your own tank is in the same cloud.
export function drawSmoke(ctx, s) {
  const self = s.players.find((p) => p.id === s.localId);
  for (const f of s.fields) {
    const left = f.end - s.serverTime,
      age = s.serverTime - f.born;
    if (f.mode !== "smoke" || left <= 0) continue;
    const inside =
      self && Math.hypot(self.x - f.x, self.y - f.y) <= f.radius + 30;
    const puff = (px, py, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    };
    ctx.save();
    ctx.translate(f.x - s.camera.x, f.y - s.camera.y);
    ctx.globalAlpha = (inside ? 0.16 : 0.9) * Math.min(1, age / 150 + 0.4, left / 250);
    puff(0, 0, f.radius * 0.94, "#a9b1b4");
    for (let i = 0; i < 16; i++) {
      const angle = i * 2.4 + s.time / 5000,
        reach = f.radius * (0.25 + 0.55 * ((i * 0.618) % 1)),
        size = f.radius * (0.22 + 0.05 * Math.sin(s.time / 500 + i));
      puff(
        Math.cos(angle) * reach,
        Math.sin(angle) * reach,
        size,
        ["#bcc3c5", "#9aa3a7", "#c9cfd0"][i % 3],
      );
    }
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#7d878b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}
// Opponents' mines and remote charges fade out shortly after they are placed.
function fading(f, s) {
  if (
    s.ally(f.owner) ||
    f.stuck ||
    f.boomAt ||
    !["mine", "charge"].includes(f.mode)
  )
    return 1;
  const { shown, fade } = DuelKit.demo.conceal;
  return Math.max(0, Math.min(1, 1 - (s.serverTime - f.born - shown) / fade));
}
// Gun rounds use the shooter's team colour: blue for your team, red for the other.
const TEAM = {
  ally: { fill: "#2aa7df", edge: "#17739b", glow: "#9fdcf5" },
  foe: { fill: "#d95f59", edge: "#8f3430", glow: "#f5b0a8" },
};
// Draw in unit coordinates so all rounds on a team share one gradient.
// The trail never extends behind the muzzle or across a ricochet.
const wakes = new Map();
export function drawFlightTrail(ctx, camera, b, opacity, ally = true) {
  const distance = b.turn ? Math.hypot(b.x - b.turn.x, b.y - b.turn.y) : b.travel;
  const length = Math.min(distance, 110, b.vx == null ? distance : Math.hypot(b.vx, b.vy) * 0.049);
  if (!(length > 1)) return;
  const color = b.kind === "rocket" ? "#ffbc57" : ally ? TEAM.ally.glow : TEAM.foe.glow;
  if (!wakes.has(color)) {
    const wake = ctx.createLinearGradient(-1, 0, 0, 0);
    wake.addColorStop(0, color + "00");
    wake.addColorStop(1, color);
    wakes.set(color, wake);
  }
  ctx.save();
  ctx.translate(b.x - camera.x, b.y - camera.y);
  ctx.rotate(b.angle);
  ctx.scale(length, 1);
  ctx.fillStyle = wakes.get(color);
  ctx.globalAlpha *= opacity;
  ctx.fillRect(-1, -1, 1, 2);
  ctx.globalAlpha *= 0.22;
  ctx.fillRect(-1, -4, 1, 8);
  ctx.restore();
}
function bullet(ctx, b, c, ally) {
  const t = ally ? TEAM.ally : TEAM.foe;
  const x = b.x - c.x,
    y = b.y - c.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(b.angle);
  const round = (rx, ry, line) => {
    ctx.fillStyle = t.fill;
    ctx.strokeStyle = t.edge;
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  const trail = (color, width, from, to, alpha = 0.22) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from, 0);
    ctx.lineTo(to, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  if (b.classId === "tracker") {
    const bounce = b.bounces !== undefined;
    const color = bounce ? "#51ffc3" : t.glow;
    const distance = b.turn ? Math.hypot(b.x - b.turn.x, b.y - b.turn.y) : b.travel;
    const length = Math.min(distance ?? 110, bounce ? 72 : 129);
    if (length > 1) {
      const wake = ctx.createLinearGradient(-length, 0, 0, 0);
      wake.addColorStop(0, color + "00");
      wake.addColorStop(1, color);
      trail(wake, 7, -length, 0, 0.52);
      trail(wake, 2, -length, 0, 1);
    }
    if (b.turn && distance < 180) {
      ctx.save();
      ctx.rotate(-b.angle);
      ctx.translate(b.turn.x - b.x, b.turn.y - b.y);
      ctx.globalAlpha = 1 - distance / 180;
      glow(ctx, 0, 0, 26, color, 1);
      discharge(ctx, 9 + distance / 7, b.bounces, color, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
  }
  if (b.pol) {
    const pole = b.pol === "red" ? "#ff6464" : "#5aafff";
    glow(ctx, -6, 0, 18, pole, 0.85);
    trail(pole, 5, -32, 0, 0.75);
    trail("#ffffff", 1.5, -26, 0, 0.88);
  }
  // Electric streak remains visible with special ammo equipped.
  if (b.classId === "tesla") {
    const electric = b.capacitor ? "#fff088" : "#71edff";
    glow(ctx, 0, 0, b.capacitor ? 25 : 17, electric, 0.82);
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.lineTo(-23, -4);
    ctx.lineTo(-25, 3);
    ctx.lineTo(-12, -3);
    ctx.lineTo(-14, 4);
    ctx.lineTo(1, 0);
    ctx.strokeStyle = b.capacitor ? "#ac5720" : "#2146a6";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = electric;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (b.miniGun) {
    glow(ctx, 0, 0, 12, "#ffad18", 0.8);
    trail("#ffbe39", 4, -23, -3, 0.8);
    trail("#fff3ac", 1.5, -19, -2, 1);
    round(4.6, 2.6, 1.5);
  } else if (b.kind === "fragment") {
    trail(t.fill, 3, -14, 2, 0.8);
  } else if (
    b.tracer ||
    b.seeking ||
    b.bounces !== undefined ||
    b.kind === "hesh" ||
    b.breach ||
    b.incendiary
  ) {
    if (b.incendiary) glow(ctx, 0, 0, 19, "#ff6911", 0.9);
    // Effect rounds keep a coloured streak so the effect stays readable.
    trail(
      b.tracer
        ? "#00d7e1"
        : b.seeking
          ? "#9575cf"
          : b.bounces !== undefined
            ? "#2fbf8a"
          : b.incendiary
            ? "#e56f32"
            : "#d47731",
      6,
      -20,
      -6,
      0.55,
    );
    round(10, 6, 2.2);
    ctx.fillStyle = b.incendiary ? "#ffd18b" : t.glow;
    ctx.beginPath();
    ctx.ellipse(3, -1, 4, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.pellet) {
    // Small shotgun pellets with a short streak.
    trail(t.fill, 1.6, -12, -4, 0.45);
    round(5, 3.4, 1.2);
  } else if (b.classId === "mountaineer") {
    // Short, frost-tipped burst rounds.
    trail(t.fill, 2.5, -20, -6, 0.5);
    round(9, 4.5, 1.6);
    ctx.fillStyle = "#bff0ff";
    ctx.fillRect(5, -1, 4, 2);
  } else if (b.classId === "tracker") {
    // A long, thin rifle round with a streak behind it.
    trail(t.fill, 3, -46, -8, 0.4);
    round(13, 4, 1.8);
  } else if (b.classId === "tesla") {
    trail(t.fill, 2.5, -13, -5);
    round(7.5, 4.5, 1.2);
    ctx.fillStyle = t.glow;
    ctx.beginPath();
    ctx.ellipse(1, 0, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (b.capacitor) {
      ctx.strokeStyle = t.glow;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-7, -4);
      ctx.lineTo(-2, -7);
      ctx.lineTo(2, -4);
      ctx.moveTo(-5, 4);
      ctx.lineTo(0, 7);
      ctx.lineTo(5, 4);
      ctx.stroke();
    }
  } else round(10, 6, 2);
  if (b.bounces !== undefined) {
    glow(ctx, 8, 0, 20, "#32ffb1", 0.95);
    ctx.fillStyle = "#edfff6";
    ctx.beginPath();
    ctx.arc(8, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function missile(ctx, m, c, ally) {
  ctx.save();
  ctx.translate(m.x - c.x, m.y - c.y);
  ctx.rotate(m.angle);
  if (m.mini) ctx.scale(0.65, 0.65);
  const jet = 12 + 5 * Math.sin((m.x + m.y) * 0.3);
  glow(ctx, -16, 0, 18, "#ff8d32", 0.9);
  for (const [length, width, color] of [[jet + 10, 4, "#ff8229"], [jet, 2, "#fff8bc"]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-12, -width);
    ctx.lineTo(-12 - length, 0);
    ctx.lineTo(-12, width);
    ctx.fill();
  }
  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = "#666";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-38, 0);
  ctx.lineTo(-16, 0);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#59656a";
  ctx.beginPath();
  ctx.roundRect(-13, -5, 23, 10, 4);
  ctx.fill();
  ctx.fillStyle = m.tracer
    ? "#00d7e1"
    : (ally ? TEAM.ally : TEAM.foe).fill;
  ctx.beginPath();
  ctx.moveTo(10, -5);
  ctx.lineTo(19, 0);
  ctx.lineTo(10, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function grenade(ctx, g, c) {
  const arc = 4 * 112 * g.progress * (1 - g.progress),
    sc =
      (0.48 + 0.52 * Math.min(1, g.progress / 0.16)) * (1 + (arc / 112) * 0.28);
  ctx.save();
  ctx.translate(g.x - c.x, g.y - c.y);
  const tint = g.mode === "magnetic" ? "#a840e6" : "#00aada";
  const dx = g.startX - g.x, dy = g.startY - g.y;
  const tail = Math.min(1, 74 / Math.max(1, Math.hypot(dx, dy)));
  ctx.save();
  ctx.fillStyle = tint;
  for (let i = 10; i > 0; i--) {
    const q = i / 11;
    ctx.globalAlpha = 0.8 * (1 - q);
    ctx.beginPath();
    ctx.arc(dx * tail * q, dy * tail * q, 7 * (1 - q), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  glow(ctx, 0, 0, 19 * sc, tint, 0.9);
  ctx.scale(sc, sc);
  ctx.rotate(g.progress * 7.5);
  ctx.fillStyle = "#3b4449";
  ctx.beginPath();
  ctx.roundRect(-8, -6, 16, 12, 5);
  ctx.fill();
  ctx.fillStyle = g.mode === "magnetic" ? "#c97be8" : "#70d9ef";
  ctx.fillRect(-2, -5, 4, 10);
  ctx.beginPath();
  ctx.arc(7, 0, 4.5, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.restore();
}
const ring = (ctx, r) => {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
};
// A tinted area with a crisp edge at the exact range.
function area(ctx, radius, color, fill = 0.12, edge = 0.6) {
  const visible = ctx.globalAlpha;
  ctx.fillStyle = ctx.strokeStyle = color;
  ring(ctx, radius);
  ctx.globalAlpha = fill * visible;
  ctx.fill();
  ctx.globalAlpha = edge * visible;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = visible;
}
// Rings that travel between two radii and fade at both ends.
function pulse(ctx, from, to, phase, color, width = 3) {
  const visible = ctx.globalAlpha;
  ctx.globalAlpha = 0.6 * visible * Math.sin(phase * Math.PI);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ring(ctx, from + (to - from) * phase);
  ctx.stroke();
  ctx.globalAlpha = visible;
}
// A steady pseudo-random number for each part of a zone, so puddles and flames
// keep their shape from frame to frame.
const noise = (f, k) => {
  const n = Math.sin(f.x * 12.9898 + f.y * 78.233 + k * 37.719) * 43758.5453;
  return n - Math.floor(n);
};
function chargeBody(ctx, t, beat) {
  plate(ctx, -14, -10, 28, 20, 4, STEEL_DARK);
  for (const x of [-11, -3, 5]) plate(ctx, x, -7, 6, 14, 2, "#ce4951");
  ring(ctx, 3.5);
  ctx.fillStyle = t % beat < beat / 2 ? "#fff3c9" : "#7c2a2f";
  ctx.fill();
}
function flames(ctx, f, t, count, alpha) {
  for (let k = 0; k < count; k++) {
    const angle = noise(f, k) * Math.PI * 2 + t * 0.0006,
      d = Math.sqrt(noise(f, k + 50)) * f.radius * 0.95,
      life = (t / 620 + noise(f, k + 90)) % 1,
      size = 21 * Math.sin(life * Math.PI);
    ctx.save();
    ctx.translate(Math.cos(angle) * d, Math.sin(angle) * d - life * 16);
    for (const [scale, color] of [
      [1, "#e8702f"],
      [0.5, "#ffd071"],
    ]) {
      const n = size * scale;
      ctx.globalAlpha = 0.75 * alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -n * 1.5);
      ctx.quadraticCurveTo(n, -n * 0.2, 0, n * 0.6);
      ctx.quadraticCurveTo(-n, -n * 0.2, 0, -n * 1.5);
      ctx.fill();
    }
    ctx.restore();
  }
}
const zones = {
  mine(ctx, f, age, t) {
    const { trigger } = DuelKit.demo.mine,
      armed = clamp(age / 650, 0, 1);
    area(ctx, f.radius, "#d1862c", 0.07, 0.25);
    ctx.save();
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -t * 0.02;
    ctx.strokeStyle = "#d1862c";
    ctx.lineWidth = 2;
    ring(ctx, trigger * ease(armed));
    ctx.stroke();
    ctx.restore();
    if (armed === 1) pulse(ctx, 14, trigger, (t % 1400) / 1400, "#e79a3d");
    ctx.save();
    ctx.rotate(0.3 + (1 - ease(armed)) * Math.PI / 2);
    if (armed < 1) {
      ctx.strokeStyle = "#ffda80";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2 * armed);
      ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {
      ctx.rotate(Math.PI / 3);
      plate(ctx, 9, -3, 4 + 6 * ease(armed), 6, 2, STEEL_DARK);
    }
    ctx.restore();
    ring(ctx, 13);
    ctx.fillStyle = STEEL;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ring(ctx, 5.5);
    ctx.fillStyle = armed < 1 ? "#f0c35a" : t % 700 < 350 ? "#ff5b42" : "#8f2f22";
    ctx.fill();
  },
  charge(ctx, f, age, t) {
    const left = Math.max(0, f.end - f.born - age),
      beat = f.boomAt ? 90 : left < 3000 ? 220 : 800;
    area(ctx, f.radius, "#ce4951", 0.08, 0.5);
    pulse(ctx, 16, f.radius, (t % (beat * 2)) / (beat * 2), "#e0666d");
    chargeBody(ctx, t, beat);
  },
  station(ctx, f, age, t) {
    const total = f.end - f.born,
      left = clamp(1 - age / total, 0, 1),
      open = ease(age / 300),
      visible = ctx.globalAlpha;
    glow(ctx, 0, 0, 56, "#45ffac", open * (0.5 + 0.2 * Math.sin(t / 170)));
    area(ctx, f.radius * open, "#29aa70", 0.12, 0.35);
    for (const shift of [0, 0.5])
      pulse(ctx, 24, f.radius, (t / 1800 + shift) % 1, "#4ccb90", 4);
    // The bright edge runs down with the time left.
    ctx.strokeStyle = "#29aa70";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#43c789";
    for (let k = 0; k < 8; k++) {
      const rise = (t / 1600 + noise(f, k)) % 1,
        angle = noise(f, k + 20) * Math.PI * 2,
        d = (0.3 + 0.6 * noise(f, k + 40)) * f.radius;
      ctx.globalAlpha = visible * 0.9 * Math.sin(rise * Math.PI);
      ctx.save();
      ctx.translate(Math.cos(angle) * d, Math.sin(angle) * d - rise * 26);
      ctx.fillRect(-6, -2, 12, 4);
      ctx.fillRect(-2, -6, 4, 12);
      ctx.restore();
    }
    ctx.globalAlpha = visible;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      plate(ctx, 10, -4, 6 + 10 * open, 8, 2, STEEL);
    }
    plate(ctx, -14, -14, 28, 28, 6, "#ecf7fb");
    ctx.fillStyle = "#29aa70";
    ctx.fillRect(-9, -3, 18, 6);
    ctx.fillRect(-3, -9, 6, 18);
  },
  oil(ctx, f, age, t) {
    const left = clamp((f.end - f.born - age) / 500, 0, 1),
      r = f.radius * (0.55 + 0.45 * ease(age / 220)),
      visible = ctx.globalAlpha;
    const puddle = (scale) => {
      const edge = Array.from({ length: 9 }, (_, k) => {
        const angle = (k * Math.PI * 2) / 9,
          d = r * scale * (0.86 + 0.22 * noise(f, k));
        return [Math.cos(angle) * d, Math.sin(angle) * d];
      });
      // Curves through the midpoints round every corner off.
      ctx.beginPath();
      edge.forEach(([x, y], k) => {
        const [nx, ny] = edge[(k + 1) % 9],
          mid = [(x + nx) / 2, (y + ny) / 2];
        if (k) ctx.quadraticCurveTo(x, y, ...mid);
        else ctx.moveTo(...mid);
      });
      ctx.quadraticCurveTo(...edge[0], (edge[0][0] + edge[1][0]) / 2, (edge[0][1] + edge[1][1]) / 2);
      ctx.closePath();
    };
    ctx.globalAlpha = 0.34 * left * visible;
    ctx.fillStyle = "#2f2c36";
    puddle(1);
    ctx.fill();
    // A slow rainbow sheen, like fuel on water.
    ctx.globalAlpha = 0.22 * left * visible;
    ctx.lineWidth = 3;
    ["#7d6bb0", "#4f9aa8", "#b08a52"].forEach((color, k) => {
      ctx.strokeStyle = color;
      puddle(0.35 + 0.18 * k + 0.04 * Math.sin(t / 400 + k));
      ctx.stroke();
    });
    if (f.burning) {
      ctx.globalAlpha = left * visible;
      area(ctx, f.radius, "#d56633", 0.2, 0.5);
      flames(ctx, f, t, 8, left * visible);
      const ignition = (f.born + age - f.burning) / 410;
      if (ignition >= 0 && ignition < 1) {
        ctx.save();
        ctx.globalAlpha = left * visible * (1 - ignition);
        discharge(ctx, f.radius * ease(ignition), f.born, "#ffda62", 10);
        ctx.restore();
      }
    }
  },
  gatling(ctx, f, age, t) {
    area(ctx, f.radius, "#547e95", 0.06, 0.45);
    for (let k = 0; k < 3; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI * 2) / 3);
      plate(ctx, 8, -3, 14, 6, 2, STEEL_DARK);
      ctx.restore();
    }
    ctx.rotate(f.angle || 0);
    // The turret sets lastTick each time it fires.
    const back = f.lastTick && f.born + age - f.lastTick < 70 ? 3 : 0;
    for (const y of [-6, 2]) plate(ctx, 6 - back, y, 24, 4, 1, STEEL);
    plate(ctx, -13, -11, 24, 22, 5, "#547e95");
  },
  // The Crushing Slam arena: a ring that runs down with the time left, and a
  // flag in the middle that billows in the wind.
  slam(ctx, f, age, t) {
    const total = f.end - f.born,
      left = clamp(1 - age / total, 0, 1),
      open = ease(age / 250),
      color = f.ally ? "#2aa7df" : "#d95f59",
      visible = ctx.globalAlpha;
    if (age < 550) {
      const q = age / 550;
      ctx.save();
      ctx.globalAlpha *= 1 - q;
      discharge(ctx, DuelKit.demo.slam.radius * (1 - (1 - q) ** 3), f.born, color, 30);
      ctx.restore();
    }
    area(ctx, f.radius * open, color, 0.07, 0.5);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.setLineDash([22, 12]);
    ctx.lineDashOffset = t / 40;
    ring(ctx, f.radius * open);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 7;
    ctx.globalAlpha = visible * 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius * open, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = visible;
    // The pole rises out of the ground as the arena opens.
    const rise = ease(age / 400);
    ctx.fillStyle = "#3a3f42";
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    plate(ctx, -2.5, -70 * rise, 5, 70 * rise, 2, STEEL_DARK);
    if (rise === 0) return;
    ctx.save();
    ctx.translate(2, -70 * rise);
    ctx.scale(rise, rise);
    // Fabric, trim and insignia share the same moving folds at the free edge.
    const cloth = (u, v) => {
      const phase = u * 8 - t / 165 + v * 0.45;
      return [u * (58 + Math.cos(phase) * 3),
        v * 34 + u * (4 + 8 * Math.sin(phase) + 2 * Math.sin(2 * phase))];
    };
    const strip = (top, bottom, fill, border) => {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) ctx.lineTo(...cloth(i / 24, top));
      for (let i = 24; i >= 0; i--) ctx.lineTo(...cloth(i / 24, bottom));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (border) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#142939";
        ctx.stroke();
      }
    };
    strip(0, 1, color, true);
    strip(0.83, 0.91, "#ffda86");
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 4.2 : 10;
      ctx.lineTo(...cloth(0.33 + r * Math.cos(a) / 58, 0.43 + r * Math.sin(a) / 34));
    }
    ctx.fillStyle = "#fffde8";
    ctx.fill();
    const folds = ctx.createLinearGradient(0, 0, 58, 0);
    for (let i = 0; i <= 12; i++) {
      const shade = Math.cos(i * 8 / 12 - t / 165);
      folds.addColorStop(i / 12, shade > 0 ? "rgba(255,255,255," + shade * 0.34 + ")" :
        "rgba(0,14,38," + -shade * 0.46 + ")");
    }
    strip(0, 1, folds, false);
    plate(ctx, -5, -4, 6, 7, 2, "#ffe99e");
    ctx.restore();
  },
  // A crate under a parachute. The ring closes as it lands.
  supply(ctx, f, age, t) {
    const { fall, pickup } = DuelKit.demo.supply,
      near = clamp(age / fall, 0, 1),
      visible = ctx.globalAlpha;
    if (near < 1) {
      area(ctx, f.radius, "#d0552a", 0.1 + 0.16 * near, 0.85);
      ctx.strokeStyle = "#a84925";
      ctx.lineWidth = 4;
      ring(ctx, f.radius * (1.5 - 0.95 * near));
      ctx.stroke();
      ctx.globalAlpha = visible * (0.2 + 0.4 * near);
      ctx.fillStyle = "#3a2a24";
      plate(ctx, -20 * near, -20 * near, 40 * near, 40 * near, 4, "#3a2a24");
      ctx.globalAlpha = visible;
      // Sway under the canopy, then settle exactly on the indicated landing point.
      const sway = Math.sin(near * 2 * Math.PI) * (1 - near);
      ctx.translate(42 * sway, -300 * (1 - near) * (1 - 0.27 * near));
      ctx.rotate(-0.24 * sway);
      ctx.strokeStyle = "#ffe7b6";
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(46 * side, -50);
        ctx.lineTo(50 * side, -74 - 18 * Math.sin(near * 12 + side));
        ctx.stroke();
      }
      ctx.strokeStyle = "#6b5a40";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const x of [-36, -14, 14, 36]) {
        ctx.moveTo(x, -52);
        ctx.lineTo(Math.sign(x) * 14, -16);
      }
      ctx.stroke();
      ctx.fillStyle = "#e2a21c";
      ctx.strokeStyle = "#8a5a0c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -52, 38, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      for (const offset of [-20, 0, 20]) {
        ctx.fillStyle = offset ? "#e87928" : "#fff1be";
        ctx.beginPath();
        ctx.moveTo(offset - 7, -52);
        ctx.quadraticCurveTo(offset * 0.6, -84, 0, -89);
        ctx.quadraticCurveTo(offset * 0.6 + 9, -80, offset + 7, -52);
        ctx.fill();
      }
    } else {
      pulse(ctx, 26, pickup, (t / 1400) % 1, "#e8b23a", 4);
      const hit = (age - fall) / 420;
      if (hit < 1) {
        ctx.save();
        ctx.globalAlpha *= 1 - hit;
        discharge(ctx, 32 + 65 * hit, f.born, "#ffe7ab", 18);
        ctx.restore();
        ctx.scale(1 + 0.16 * Math.sin(hit * 2 * Math.PI) * (1 - hit), 1 - 0.24 * Math.sin(hit * 2 * Math.PI) * (1 - hit));
      }
    }
    plate(ctx, -20, -20, 40, 40, 4, "#b98a4a");
    ctx.fillStyle = "#8a6230";
    ctx.fillRect(-18, -9, 36, 4);
    ctx.fillRect(-18, 7, 36, 4);
    ctx.fillStyle = "#f4ecd2";
    ctx.fillRect(-9, -3, 18, 6);
    ctx.fillRect(-3, -9, 6, 18);
  },
  // The closing ring meets the target as the shell lands.
  orbital(ctx, f, age, t) {
    const near = clamp(age / (f.end - f.born), 0, 1);
    area(ctx, f.radius, "#d0552a", 0.1 + 0.16 * near, 0.85);
    // Keep the impact boundary visible while the warning collapses.
    ctx.save();
    ctx.strokeStyle = "#30151c";
    ctx.lineWidth = 6;
    ring(ctx, f.radius);
    ctx.stroke();
    ctx.strokeStyle = "#ffce74";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 6]);
    ring(ctx, f.radius);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = "#a84925";
    ctx.lineWidth = 4;
    ring(ctx, f.radius * (1.5 - 1.42 * near));
    ctx.stroke();
    ctx.save();
    ctx.rotate(t * 0.001);
    ctx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(f.radius - 22, 0);
      ctx.lineTo(f.radius + 12, 0);
      ctx.stroke();
    }
    ctx.restore();
    const drop = (1 - near) * 330;
    ctx.globalAlpha = 0.25 + 0.5 * near;
    ctx.fillStyle = "#3a2a24";
    ctx.beginPath();
    ctx.ellipse(0, 0, 8 + 14 * near, 5 + 9 * near, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.translate(0, -drop);
    const trail = ctx.createLinearGradient(0, -120, 0, -12);
    trail.addColorStop(0, "#ff501000");
    trail.addColorStop(1, "#ff9229ee");
    ctx.fillStyle = trail;
    ctx.beginPath();
    ctx.moveTo(-10, -18);
    ctx.lineTo(0, -120);
    ctx.lineTo(10, -18);
    ctx.fill();
    glow(ctx, 0, -28, 30, "#ffaf30", 0.9);
    shape(ctx, [[-7, -26], [7, -26], [7, -4], [0, 10], [-7, -4]], STEEL_DARK);
    ctx.fillStyle = "#ffb443";
    ctx.fillRect(-4, -40, 8, 12);
  },
};
const zoneArt = new Map(Object.entries(zones));
function field(ctx, f, s, visible) {
  const t = s.time;
  ctx.save();
  ctx.translate(f.x - s.camera.x, f.y - s.camera.y);
  ctx.globalAlpha = visible;
  if (f.mode === "emp") {
    ctx.restore();
    drawPulse(ctx, f, s);
    return;
  }
  const art = zoneArt.get(f.mode);
  if (typeof art === "function") {
    const clock = s.reducedMotion && f.mode === "slam" ? 0 : t;
    art(ctx, { ...f, ally: s.ally(f.owner) }, Math.max(0, s.serverTime - f.born), clock);
    ctx.restore();
    return;
  }

  const magnetic = f.mode === "magnetic";
  const tint = magnetic ? "#ac44ea" : "#00a6dd";
  const age = Math.max(0, s.serverTime - f.born);
  ctx.save();
  if (age < 400) {
    const q = age / 400;
    ctx.save();
    ctx.globalAlpha *= 1 - q;
    glow(ctx, 0, 0, f.radius, tint, 0.95);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 6 - 4 * q;
    ring(ctx, f.radius * (1 - (1 - q) ** 3));
    ctx.stroke();
    discharge(ctx, f.radius * Math.sqrt(q), f.born, tint, 16);
    ctx.restore();
  }
  ctx.globalAlpha *= 0.7;
  ctx.rotate(age * 0.003);
  if (magnetic) {
    discharge(ctx, f.radius * (1 - age % 500 / 500), 0, tint, 12);
  } else {
    discharge(ctx, f.radius * 0.85, Math.floor(age / 85), tint, 5, true);
  }
  ctx.restore();
  if (f.mode === "magnetic") {
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#c97be8";
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "#b96cdb";
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 4; ring++) {
      const base = 20 + (ring * (f.radius - 20)) / 4;
      ctx.beginPath();
      for (let s = 0; s <= 28; s++) {
        const q = s / 28,
          a = t * 0.006 + ring * 1.25 + q * Math.PI * 1.7,
          r = base * (1 - 0.24 * q),
          x = Math.cos(a) * r,
          y = Math.sin(a) * r;
        s ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = "#70d9ef";
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "#8ce9f8";
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let k = 0; k < 10; k++) {
      const a = t * 0.004 + k * 0.63,
        r = 20 + (k % 4) * 18,
        x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      ctx.globalAlpha = 0.82;
      ctx.strokeStyle = "#e8fdff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 5);
      ctx.lineTo(x, y + 5);
      ctx.lineTo(x + 8, y - 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}
