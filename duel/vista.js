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
    if (calm) return;
    const t = (now - started) / 1000;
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
  if (dust && !dust.children.length) {
    for (let i = 0; i < 36; i++) {
      const mote = document.createElement("i"),
        r = 0.9 + hash(88 + i) * 2.0,
        duration = 14 + hash(i) * 14;
      Object.assign(mote.style, {
        left: hash(i + 74) * 98 + "%",
        top: 62 + hash(i + 42) * 38 + "%",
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
