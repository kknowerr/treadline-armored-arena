// Menu animations use the same tank sprites as the arena.
import { drawPlayerTank } from "./renderers/index.js";
export {
  hash,
  noise,
  line,
  dot,
  halo,
  ring,
  size,
  survey,
  sprite,
  scaleBy,
  drawTile,
  renderModel,
  fx,
  smooth,
  TAU,
};
const { sin, cos, PI, hypot, floor, abs, min, max, sqrt } = Math,
  TAU = 2 * PI;
const clamp = (x) => max(0, min(x, 1)),
  smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
function hash(x) {
  const a = sin(x * 56.145 + 35) * 19437.63;
  return a - floor(a);
}
function noise(x, y) {
  const ix = floor(x),
    iy = floor(y),
    u = smooth(x - ix),
    v = smooth(y - iy),
    h = (x, y) => hash(x + 1007 * y);
  return (
    (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) +
    (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v
  );
}
function line(c, x, y, a, b, col, w = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}
function ring(c, x, y, r, col, w = 1, start = 0, end = TAU) {
  c.beginPath();
  c.arc(x, y, r, start, end);
  c.strokeStyle = col;
  c.lineWidth = w;
  c.stroke();
}
function dot(c, x, y, r, col) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = col;
  c.fill();
}
function halo(c, x, y, r, col) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + "00");
  dot(c, x, y, r, g);
}
function size(canvas) {
  const { width: w, height: h } = canvas.getBoundingClientRect(),
    ratio = min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  let c = canvas.getContext("2d");
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  return [c, w, h];
}
function survey(canvas) {
  const [c, w, h] = size(canvas),
    step = 4,
    rows = Math.ceil(h / step) + 1,
    cols = Math.ceil(w / step) + 1;
  const field = Array.from({ length: rows }, (_, j) =>
    Array.from({ length: cols }, (_, i) => {
      const x = (i * step) / 185,
        y = (j * step) / 185;
      return (
        noise(x - 1.3, y + 4.85) * 27 +
        noise(2 * x + 6, 2 * y) * 11 +
        noise(4 * x, 4 * y) * 3.8 +
        noise(8 * x, 8 * y) * 1.25 +
        noise(16 * x, 16 * y) * 0.37
      );
    }),
  );
  let paths = [new Path2D(), new Path2D()];
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      let x = i * step,
        y = j * step,
        a = field[j][i],
        b = field[j][i + 1],
        d = field[j + 1][i],
        f = field[j + 1][i + 1];
      for (let n = Math.ceil(min(a, b, d, f)); n < max(a, b, d, f); n++) {
        let p = paths[+(n % 5 === 0)],
          on = false;
        function edge(x, y) {
          if (on) p.lineTo(x, y);
          else p.moveTo(x, y);
          on = !on;
        }
        if (a < n !== b < n) edge(x + (step * (n - a)) / (b - a), y);
        if (b < n !== f < n) edge(x + step, y + (step * (n - b)) / (f - b));
        if (f < n !== d < n) edge(x + (step * (n - d)) / (f - d), y + step);
        if (d < n !== a < n) edge(x, y + (step * (n - a)) / (d - a));
      }
    }
  for (let i = 0; i < 2; i++) {
    c.strokeStyle = ["#8eaec222", "#8eaec234"][i];
    c.lineWidth = i ? 1.35 : 0.95;
    c.stroke(paths[i]);
  }
  const grid = "#92b3cc13",
    cross = "#b0ccd64d";
  for (let x = 24; x < w; x += 72) {
    line(c, x, 0, x, h, grid);
    for (let y = 28; y < h; y += 72) {
      if (x === 24) line(c, 0, y, w, y, grid);
      if ((x - 24) % 144 === 0 && (y - 28) % 144 === 0) {
        line(c, x - 4, y, x + 4, y, cross);
        line(c, x, y - 4, x, y + 4, cross);
      }
    }
  }
}
function sprite(c, id, time, angle, base, travel = 0, events = [], extra = {}, isLocal = true) {
  let p = {
    classId: id,
    x: 0,
    y: 0,
    id: 1,
    hp: 1,
    maxHp: 1,
    angle,
    bodyAngle: base,
    trackTravel: travel,
    grenadeMode: "magnetic",
    grenadeCharges: 2,
    polarity: "red",
    ...extra,
  };
  let s = {
    portrait: true,
    isLocal,
    camera: { x: 0, y: 0 },
    time,
    serverTime: time + 20000,
    events,
    keys: {},
  };
  c.save();
  drawPlayerTank(c, p, s);
  c.restore();
}
const scaleBy = (id) =>
  ({
    tracker: 0.76,
    scout: 0.89,
    lancer: 0.86,
    tesla: 0.88,
    artillery: 1.06,
    flanker: 1.09,
    hive: 1.08,
  })[id] || 1;
function drawTile(cv, id, u = 2.2) {
  const c = cv.getContext("2d"),
    z = 1.84 * scaleBy(id);
  c.resetTransform();
  c.clearRect(0, 0, cv.width, cv.height);
  const q = smooth(u / 0.42),
    aim = smooth(u / 0.68) * (1 - smooth((u - 0.68) / 0.64));
  c.translate(132 - 34 * (1 - q), 98 + 12 * (1 - q));
  c.scale(z, z);
  sprite(c, id, u * 1000, -0.47 - 0.28 * aim, -0.47, 32 * (1 - q));
}
const spriteBuffer = document.createElement("canvas");
spriteBuffer.width = spriteBuffer.height = 900;
function renderModel({ id, c, W, H, R, cx, cy, u, aim, shotAge = Infinity }) {
  if (!c || !R) return;

  const arrive = 1 - (1 - clamp(u / 0.64)) ** 4,
    energy = smooth((u - 0.25) / 0.3) * smooth((1.97 - u) / 0.53);

  const color = "#ff8f46",
    k = (R / 75) * scaleBy(id);
  c.clearRect(0, 0, W, H);
  c.save();
  c.translate(cx, cy);
  if (u < 0.94) {
    c.save();
    c.globalAlpha = (1 - u / 0.94) * 0.72;
    ring(c, 0, 0, R * (0.7 + 0.32 * smooth(u / 0.94)), color, 2, 0.2 + u * 4, 3.7 + u * 4);
    ring(c, 0, 0, R * 0.82, color, 2, 4.2 - u * 3, 5.3 - u * 3);
    c.restore();
  }
  let base = -0.58 - 0.21 * (1 - arrive),
    angle = base + 0.36 * (1 - smooth(u / 0.95)) - 0.105 * energy;
  if (Number.isFinite(aim) && u >= 2.2) angle = aim;
  let travel = -(1 - arrive) * 45;
  c.translate((travel - 7) * k * cos(base), (travel - 7) * k * sin(base));
  c.scale(k, k);
  c.globalAlpha = 0.35 + arrive * 0.65;
  if (energy) fx(c, id, u, energy, angle, true);
  const b = spriteBuffer.getContext("2d");
  b.setTransform(5, 0, 0, 5, 450, 450);
  b.clearRect(-90, -90, 180, 180);
  let shots = [],
    extra = {};
  function shot(at, side = 1) {
    if (u >= at) shots.push({ type: "shot", side, id: 1, start: at * 1000 });
  }
  if (id === "gunner") for (let i = 0; i < 6; i++) shot(0.6 + i * 0.137, i % 2 ? -1 : 1);
  if (id === "mountaineer") for (let i = 0; i < 3; i++) shot(0.6 + i * 0.133);
  if (id === "tracker") shot(0.88);
  if (id === "enforcer") {
    extra.hammerEmpowered = energy > 0.3;
    extra.blitzEnd = energy > 0.4 ? 30000 : 0;
  }
  if (id === "lancer" && energy) {
    extra.lanceAt = 20000 + u * 1000;
    extra.lanceRamp = energy;
  }
  if (id === "sapper" && energy) extra.bunkerUntil = 30000;
  if (id === "tesla") {
    extra.ampUntil = 30000;
    extra.capacitorAmp = energy * DuelKit.demo.capacitor.max;
  }
  if (id === "flamer") extra.heat = energy * 98;
  if (id === "juggernaut") extra.momentum = energy;
  if (id === "mirage" && energy > 0.4) Object.assign(extra, { ambushShots: 3, ambushShotsUntil: 1e12 });
  if (id === "artillery" && energy)
    extra.siegeReadyAt = 20000 + 1000 * u + (1 - energy) * DuelKit.demo.orbital.deploy;
  if (shotAge < 450) shot(u - shotAge / 1000);
  sprite(b, id, u * 1000, angle, base, travel, shots, extra);
  b.save();
  b.globalCompositeOperation = "source-atop";
  let grad = b.createLinearGradient(-16, -45, 18, 43);
  grad.addColorStop(0, "#daffff40");
  grad.addColorStop(0.42, "#7ccbff06");
  grad.addColorStop(1, "#00113257");
  b.fillStyle = grad;
  b.fillRect(-90, -90, 180, 180);
  b.restore();
  c.save();
  c.shadowColor = "#000c";
  c.shadowBlur = R * 0.078;
  c.shadowOffsetY = R * 0.07;
  c.drawImage(spriteBuffer, -90, -90, 180, 180);
  c.restore();
  if (shotAge < 240) {
    c.save();
    c.rotate(angle);
    c.globalAlpha = 1 - shotAge / 240;
    const x = 50 + shotAge * 0.8;
    line(c, Math.max(48, x - 30), 0, x, 0, "#ffae48", 4);
    halo(c, x, 0, 14, "#ffde87ff");
    dot(c, x, 0, 3.5, "#fff9d6");
    c.restore();
  }
  if (energy) fx(c, id, u, energy, angle, false);
  c.restore();
}
function fx(c, id, u, e, a, under) {
  const glow = "#66efff",
    ice = "#dafbff",
    hot = "#ff872c",
    gold = "#ffc349";
  c.save();
  c.rotate(a);
  c.globalAlpha = e;
  if (under) {
    for (let j of [-1, 1])
      for (let n = 0; n < 8; n++) {
        let q = (u * 2 + n * 0.117) % 1,
          y = j * (22 + 6 * hash(n)),
          x = -29 - 48 * q;
        c.globalAlpha = e * (1 - q) * 0.43;
        line(c, x, y, x + 10, y, "#9cdeed", 1.1);
      }
    c.globalAlpha = e;
    if (id === "scout") {
      for (let i = 1; i < 4; i++) {
        c.save();
        c.translate(-20 * i * e, 0);
        c.globalAlpha = e * 0.17 * (4 - i);
        sprite(c, "scout", 0, 0, 0);
        c.restore();
      }
    }
    if (id === "mirage") {
      // A decoy peels off to one side while the real tank flickers.
      c.save();
      c.translate(-6 - 30 * e, 34 * e);
      c.globalAlpha = e * 0.32;
      sprite(c, "mirage", u * 1000, 0, 0);
      c.restore();
      c.globalAlpha = e;
    }
    if (id === "juggernaut") {
      // Dust thrown off the treads at full momentum.
      for (let n = 0; n < 10; n++) {
        let q = (u * 1.6 + n * 0.1) % 1,
          j = n % 2 ? 1 : -1;
        c.globalAlpha = e * (1 - q) * 0.5;
        dot(c, -34 - 40 * q, j * (24 + 10 * q * hash(n)), 4 + 6 * q, "#c9a27a");
      }
      c.globalAlpha = e;
    }
    if (id === "flanker" || id === "scout") {
      let col = id === "scout" ? "#b892ff" : hot;
      for (let j of [-1, 1]) {
        halo(c, -31, j * 15, 21, col);
        line(c, -31, j * 15, -31 - 34 * e, j * 15, col, 4);
        line(c, -31, j * 15, -31 - 29 * e, j * 15, ice, 1.8);
      }
    }
    if (id === "sapper") {
      for (let i = 0; i < 12; i++) {
        c.rotate(TAU / 12);
        const x = 34 + 14 * e;
        c.fillStyle = "#414b50";
        c.beginPath();
        c.roundRect(x, -11, 10, 22, 3);
        c.fill();
        c.fillStyle = "#c9b27a";
        c.fillRect(x + 2, -9, 6, 18);
      }
    }
    if (id === "artillery") {
      for (let i = 0; i < 3; i++) {
        let p = (u + i / 3) % 1;
        c.globalAlpha = (1 - p) * e;
        ring(c, 0, 0, 34 + 36 * p, id === "sapper" ? gold : hot, 2.2);
      }
    }
    c.restore();
    return;
  }
  if (id === "soldier") {
    const r = 40;
    ring(c, 32, 0, r, "#40cfff55", 7, -1.5 * e, 1.5 * e);
    ring(c, 32, 0, r, glow, 2, -1.5 * e, 1.5 * e);
    for (let i = -4; i <= 4; i++)
      halo(c, 32 + r * cos(i * 0.34 * e), r * sin(i * 0.34 * e), 11, "#38ddff99");
  }
  if (id === "tesla") {
    for (let j of [-1, 1]) {
      halo(c, 1, 18 * j, 15, glow);
      halo(c, 63, 0, 17, "#31beff99");
      let x = 0,
        y = 18 * j;
      for (let n = 1; n <= 14; n++) {
        let q = n / 14,
          X = 63 * q,
          Y = (18 * (1 - q) + 20 * sin(q * PI) + 9 * (hash(n + floor(u * 16)) - 0.5)) * j;
        line(c, x, y, X, Y, "#2bdcff66", 4);
        line(c, x, y, X, Y, ice, 1.1);
        x = X;
        y = Y;
      }
    }
  }
  if (id === "flamer") {
    for (let i = 0; i < 44; i++) {
      let q = (u * 2 + i * 0.113) % 1;
      let x = 46 + 39 * q * e,
        y = (hash(i) - 0.5) * (5 + q * 25);
      c.globalAlpha = e * (1 - q);
      dot(c, x, y, 6 - q * 4, q > 0.45 ? "#ff5c14" : gold);
    }
    halo(c, 51, 0, 13, "#fff4a5");
  }
  if (id === "hive" || id === "mountaineer" || id === "lodestone") {
    for (let i = 0; i < (id === "lodestone" ? 2 : 3); i++) {
      let b = (i * TAU) / (id === "lodestone" ? 2 : 3) + u * 2,
        r = 30 + 25 * e,
        col = id === "hive" ? gold : id === "mountaineer" ? ice : i ? "#ff5963" : glow;
      ring(c, 0, 0, r, col, 1, b - 0.58, b);
      c.save();
      c.rotate(b);
      c.translate(r, 0);
      halo(c, 0, 0, 12, col + "88");
      if (id === "hive") {
        dot(c, 0, 0, 6, "#193142");
        dot(c, 0, 0, 3, col);
      } else {
        c.fillStyle = col;
        c.fillRect(-2, -5, 4, 10);
      }
      c.restore();
    }
  }
  if (id === "warden") {
    for (let i = 0; i < 12; i++) {
      let b = i * 2.4,
        q = (u + i * 0.37) % 1,
        x = 47 * cos(b),
        y = 47 * sin(b) - 14 * q;
      c.globalAlpha = e * sin(q * PI);
      halo(c, x, y, 11, "#38eb99aa");
      line(c, x - 4, y, x + 4, y, "#52fca5", 2.5);
      line(c, x, y - 4, x, y + 4, "#52fca5", 2.5);
    }
  }
  if (id === "lancer" || id === "tracker") {
    let col = id === "tracker" ? "#ff7151" : "#48fff1";
    for (let j of id === "tracker" ? [0] : [-1, 0, 1]) {
      let x = id === "tracker" ? 81 : 52;
      line(c, x, 0, x + 60 * e, j * 19 * e, col + "88", 3);
      line(c, x, 0, x + 60 * e, j * 19 * e, ice, 1);
      halo(c, x, 0, 10, col);
    }
  }
  if (id === "gunner") {
    for (let j = 0; j < 6; j++) {
      let q = (u - 0.6 - j * 0.137) / 0.5;
      if (q < 0 || q > 1) continue;
      c.save();
      c.globalAlpha = e * (1 - q);
      c.translate(-8 - 33 * q, (j % 2 ? 1 : -1) * (17 + 35 * q));
      c.rotate(q * 9);
      c.fillStyle = gold;
      c.fillRect(-3, -1.3, 6, 2.6);
      c.restore();
    }
  }
  c.restore();
}
