// Full-bleed Night Ops tactical horizon tailored to the 3-zone Hangar.
import { size, hash, noise, line, dot, halo } from "./tank-art.js";
const { abs, min } = Math;
const $ = (id) => document.getElementById(id);

let animation;

export function paintVista() {
  cancelAnimationFrame(animation);
  const vistaEl = $("vista"),
    cloudsEl = $("clouds"),
    ridgeEl = $("ridge"),
    weatherEl = $("weather");
  if (!vistaEl || !cloudsEl || !ridgeEl || !weatherEl) return;
  const [bg, w, h] = size(vistaEl);
  if (!w || !h) return;

  function poly(c, color, ...a) {
    c.beginPath();
    c.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function grad(c, x0, y0, x1, y1, ...stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [k, v] of stops) g.addColorStop(k, v);
    return g;
  }

  // 1. Static deep Night Ops sky + subtle tactical grid on #vista
  const sky = grad(
    bg,
    0,
    0,
    0,
    h,
    [0, "#070c12"],
    [0.36, "#0d1926"],
    [0.68, "#16293b"],
    [0.86, "#1f2b36"],
    [1, "#080d13"],
  );
  bg.fillStyle = sky;
  bg.fillRect(0, 0, w, h);

  // Subtle centered atmospheric spotlight behind the live tank turntable
  halo(bg, w * 0.5, h * 0.48, min(w * 0.42, h * 0.62), "#264e6b44");
  halo(bg, w * 0.5, h * 0.62, min(w * 0.28, h * 0.36), "#ff944718");

  // Subtle crisp stars in upper sky
  const starCount = Math.min(180, Math.floor(w * 0.12));
  for (let i = 0; i < starCount; i++) {
    const sx = hash(i + 11) * w,
      sy = hash(i + 577) * h * 0.45,
      sr = 0.45 + hash(i + 3) * 0.9;
    dot(bg, sx, sy, sr, i % 5 === 0 ? "#ffd9b366" : "#b8dcf555");
  }

  // Faint blueprint grid centered over the hangar stage
  bg.save();
  bg.strokeStyle = "rgba(130, 175, 210, 0.045)";
  bg.lineWidth = 1;
  const step = 64;
  const ox = (w / 2) % step,
    oy = (h / 2) % step;
  bg.beginPath();
  for (let x = ox; x < w; x += step) {
    bg.moveTo(x, 0);
    bg.lineTo(x, h);
  }
  for (let y = oy; y < h; y += step) {
    bg.moveTo(0, y);
    bg.lineTo(w, y);
  }
  bg.stroke();
  bg.restore();

  // 2. Drifting atmospheric clouds (#clouds)
  const [clouds, cw] = size(cloudsEl);
  for (let i = 0; i < 42; i++) {
    const cx = cw * hash(i + 412),
      cy = hash(i + 13) * h * 0.42 + h * 0.06,
      r = (0.04 + hash(i + 48) * 0.16) * w,
      t = (3 + hash(i + 84) * 14) * min(1, w / 1200);
    const verts = [];
    for (let j = -18; j <= 18; j++) {
      const a = j / 18;
      verts.push(
        cx + a * r,
        cy - (1 - a * a) * t * (0.35 + noise(j * 0.3, i) + 0.18 * hash(j * i)),
      );
    }
    poly(clouds, cy / h > 0.34 ? "rgba(255, 166, 102, 0.065)" : "rgba(18, 35, 52, 0.28)", ...verts);
  }

  // 3. Clean panoramic low-horizon mountain & foundry skyline (#ridge)
  const [ridge] = size(ridgeEl);
  const layers = [
    { yBase: 0.72, amp: 46, color: "#152332", freq: 190 },
    { yBase: 0.79, amp: 32, color: "#0f1b28", freq: 130 },
    { yBase: 0.86, amp: 18, color: "#0a121b", freq: 88 },
  ];
  layers.forEach((L, j) => {
    const pts = [-2, h];
    for (let x = -2; x <= w + 4; x += 4) {
      const u = x / w;
      // Gently dip in the center so the middle turntable breathes cleanly
      const bowl = 18 * Math.cos((u - 0.5) * Math.PI);
      const y =
        h * L.yBase +
        bowl +
        (noise(x / L.freq, 12 + j * 7) - 0.5) * L.amp * 2 +
        (noise(x / 38, 30 + j) - 0.5) * 9;
      pts.push(x, y);
    }
    poly(ridge, L.color, ...pts, w + 2, h);
  });

  // Anchor the outer beacons in the exposed gutters even on ultrawide displays.
  const bounds = vistaEl.getBoundingClientRect();
  const layout = document.querySelector(".hangarLayout").getBoundingClientRect();
  const stage = $("hangarStage").getBoundingClientRect();
  const gutter = (w - layout.width) / 2;
  const towers = [];
  const horizon = h * 0.74;
  function tower(x, y, direction, spread) {
    const height = horizon - y;
    const foot = min(17, height / 9);
    halo(ridge, x, y + height / 2, height, "#ff782b45");
    for (const sign of [-1, 1]) {
      line(ridge, x, y, x + sign * foot, horizon, "#08101a", 3);
    }
    for (let j = 0; j < 9; j++) {
      const top = y + height * j / 9;
      const half = foot * j / 9;
      line(ridge, x - half, top, x + half, top, "#09121d", 2);
      line(ridge, x - half, top, x + half + foot / 9, top + height / 9, "#09121d", 1.5);
    }
    ridge.fillStyle = "#09121d";
    ridge.fillRect(x - 8, y, 16, 6);
    towers.push({ x, y, direction, spread });
  }
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : w;
    tower(edge - side * gutter * 0.46, h * 0.46, -side, min(w * 0.15, gutter * 0.6));
    if (stage.width > 260 && w > 760) {
      tower(stage.left - bounds.left + stage.width * (0.5 + side * 0.43),
        h * 0.52, -side, stage.width * 0.44);
    }
  }
  // A low strip of factory roofs and warm windows connects the towers.
  for (let i = 0, x = 0; x < w; i++) {
    const width = 9 + hash(i + 245) * 33;
    const y = horizon - hash(i + 143) * min(60, h * 0.1);
    ridge.fillStyle = "#0a1521";
    ridge.fillRect(x, y, width + 1, h - y);
    ridge.fillStyle = "#ffab5caa";
    for (let j = 3; j < width - 3; j += 6) {
      if (hash(i * 17 + j) > 0.52) ridge.fillRect(x + j, y + 5, 3, 2);
    }
    x += width;
  }

  // Subtle dark side & bottom vignette so left/right panels stay ultra-legible
  ridge.fillStyle = grad(
    ridge,
    0,
    0,
    w,
    0,
    [0, "rgba(6, 11, 17, 0.55)"],
    [0.24, "rgba(6, 11, 17, 0.05)"],
    [0.5, "rgba(6, 11, 17, 0.0)"],
    [0.76, "rgba(6, 11, 17, 0.05)"],
    [1, "rgba(6, 11, 17, 0.55)"],
  );
  ridge.fillRect(0, 0, w, h);
  ridge.fillStyle = grad(
    ridge,
    0,
    0,
    0,
    h,
    [0, "rgba(6, 11, 17, 0.35)"],
    [0.3, "rgba(6, 11, 17, 0)"],
    [0.82, "rgba(6, 11, 17, 0.15)"],
    [1, "rgba(6, 11, 17, 0.78)"],
  );
  ridge.fillRect(0, 0, w, h);

  // 4. Subtle animated atmospheric scan & distant weather (#weather)
  const [front] = size(weatherEl);
  let last = -Infinity;
  const started = performance.now();
  function animate(now) {
    if (!$("scenery").getClientRects().length) return;
    const calm = $("motion").checked;
    if (!calm) animation = requestAnimationFrame(animate);
    if (!calm && now - last < 40) return;
    last = now;
    front.clearRect(0, 0, w, h);
    const t = (now - started) / 1000;
    for (const { x, y, direction, spread } of towers) {
      const aim = x + direction * spread * (0.76 + 0.5 * Math.sin(t * 0.24 + x * 0.01));
      const beam = grad(front, x, y, x, 0, [0, "#c1e2ff78"], [1, "#8bbcff00"]);
      const width = min(100, spread * 0.35 + 14);
      poly(front, beam, x - 2, y, aim - width, 0, aim + width, 0, x + 2, y);
      halo(front, x, y, 16, "#ff742bce");
      dot(front, x, y, 2.2, "#ffda92");
    }
    if (calm) return;
    const cycle = t % 96;
    // Occasional distant shooting star
    const streak = (cycle - 14) / 1.4;
    if (streak > 0 && streak < 1) {
      const sx = w * (0.68 - 0.24 * streak),
        sy = h * (0.08 + 0.18 * streak);
      line(front, sx, sy, sx + 48, sy - 18, "#d4f5ff99", 1.4);
      halo(front, sx, sy, 10, "#ffffffcc");
    }
    // Gentle atmospheric rain band during storm portion of cycle
    const storm = Math.max(0, Math.min(1, (cycle - 34) / 8, (64 - cycle) / 8));
    if (storm > 0.02) {
      front.save();
      front.globalAlpha = storm * 0.38;
      front.beginPath();
      for (let i = 1; i < min(160, w / 8); i++) {
        const y = (hash(i) * h + t * (360 + 300 * hash(i + 10))) % (h + 24);
        const x = hash(i + 26) * (w + h * 0.16) - y * 0.16;
        front.moveTo(x, y);
        front.lineTo(x - 2.5, y + 13);
      }
      front.strokeStyle = "#9ec8ee66";
      front.lineWidth = 1;
      front.stroke();
      front.restore();
    }
  }
  animate(started);

  // 5. Full-width drifting amber embers (.dust)
  const dust = document.querySelector(".dust");
  if (dust) {
    dust.replaceChildren();
    for (let i = 0; i < 108; i++) {
      const mote = document.createElement("i"),
        r = 0.9 + hash(88 + i) * 2.0,
        duration = 14 + hash(i) * 14;
      Object.assign(mote.style, {
        left: i < 60 ? hash(i + 74) * 100 + "%" :
          (i % 2 ? 100 : 0) + (i % 2 ? -1 : 1) * hash(i + 74) * gutter / w * 100 + "%",
        top: 24 + hash(i + 42) * 76 + "%",
        width: r + "px",
        height: r + "px",
        animationDuration: duration + "s",
        animationDelay: -hash(i + 49) * duration + "s",
      });
      mote.style.setProperty("--drift", hash(i + 12) * 90 - 45 + "px");
      dust.append(mote);
    }
  }
}
