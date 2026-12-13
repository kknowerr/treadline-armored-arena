import { fireRound, targetPoint, trajectory } from "./menu-shots.js";
// Cache the detailed terrain. Animate the sky and foreground independently.
import { play } from "./sound.js";
let animation, pointer, fireVista;
// Capture before a menu control opens a dialog or switches screens.
// Each resize replaces the drawing callback, never the event listener.
document.addEventListener("click", event => {
  if (event.button === 0 && $("scenery").getClientRects().length) fireVista?.(event);
}, true);
document.addEventListener("pointermove", e => {
  if (e.pointerType !== "touch") pointer = { x: e.clientX, y: e.clientY };
});
import { size, hash, noise, line, dot, halo, ring } from "./tank-art.js";
const { abs, min, max } = Math;
const $ = (id) => document.getElementById(id);
export function paintVista() {
  cancelAnimationFrame(animation);
  let [c, w, h] = size($("vista"));
  if (!w || !h) return;
  const narrow = w <= 950,
    phone = w <= 620;
  const base = phone ? $("patches").offsetTop - 18 : h * (narrow ? 0.73 : 0.795);
  const x0 = phone ? 0.37 * w : 0.19 * w,
    y0 = phone ? base - 64 : h * 0.475,
    s = phone ? 0.45 : min(w / (narrow ? 1850 : 1440), h / 660);
  const anchor = phone ? 0.257 : narrow ? 0.098 : 0.131;
  function poly(color, ...a) {
    c.beginPath();
    c.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function rect(x, y, width, height, fill) {
    c.fillStyle = fill;
    c.fillRect(x, y, width, height);
  }
  function gradient(x, y, a, b, ...stops) {
    const g = c.createLinearGradient(x, y, a, b);
    for (const [k, v] of stops) g.addColorStop(k, v);
    return g;
  }
  const sky = gradient(
    0,
    0,
    0,
    h,
    [0, "#0c1622"],
    [0.23, "#1c3347"],
    [0.47, "#546674"],
    [0.65, "#c08c6a"],
    [1, "#08141e"],
  );
  const background = c;
  // Overscan the sky so the moving edges never enter the viewport.
  const [clouds, width] = size($("clouds"));
  c = clouds;
  for (let i = 0; i < 77; i++) {
    const x = width * hash(i + 412),
      y = hash(i + 13) * h * 0.49 + h * 0.07,
      r = (0.03 + hash(i + 48) * 0.18) * w,
      t = (2 + hash(i + 84) * 20) * s;
    const verts = [];
    for (let j = -24; j <= 24; j++) {
      const a = j / 24;
      verts.push(
        x + a * r,
        y - a * 10 - (1 - a * a) * t * (0.3 + noise(j * 0.3, i) + 0.22 * hash(j * i)),
      );
    }
    poly(y / h > 0.41 ? "#ffbd8526" : "#13213447", ...verts);
  }
  // Keep terrain and foreground shading above the moving cloud layer.
  [c] = size($("ridge"));
  function pine(x, y, r, color, seed) {
    const a = [x, y - r];
    for (let i = 1; i <= 8; i++) {
      const k = i / 9,
        d = k * r * 0.24 * (0.65 + hash(seed + i) * 0.6);
      a.push(x + d, y - r + r * k, x + d * 0.29, y - r + r * k - r * 0.035);
    }
    a.push(x + 1, y);
    for (let i = 8; i >= 1; i--) {
      const k = i / 9,
        d = k * r * 0.24 * (0.75 + hash(30 + seed + i) * 0.45);
      a.push(x - d * 0.25, y - r + r * k - 0.035 * r, x - d, y - r + r * k);
    }
    poly(color, ...a);
  }
  for (let j = 0; j < 5; j++) {
    const color = ["#755e5e", "#534b53", "#343b47", "#202f3e", "#132432"][j],
      z = 55 + 22 * j;
    const edge = (x) =>
      (phone ? base - 58 + j * 22 : h * ((narrow ? 0.51 : 0.59) + j * 0.068)) +
      s *
        ((noise(x / 174, 8 + j) - 0.5) * z * 2 +
          (noise(x / 49, 20 + j) - 0.5) * z * 0.43 +
          (noise(x / 11, j + 17) - 0.5) * 12) -
      h * 0.15 * (abs(x / w - 0.5) * 2) ** 4;
    const ridge = [-1, h];
    for (let x = -1; x < w + 4; x += 2) {
      const y = edge(x);
      ridge.push(x, y + hash(x + j) * 3);
      if (j >= 2 && hash(x + 433) > 0.29)
        pine(x, y + 6, (8 + hash(x + 609) ** 3 * (j - 1) * 15) * s, color, x);
    }
    poly(color, ...ridge, w, h);
    if (j < 3) halo(c, x0, y0, min(h * 0.32, w * 0.29), ["#ffb27354", "#fd995d48", "#f28b4a32"][j]);
  }
  {
    c.save();
    c.translate(w * anchor, base);
    c.scale(s, s);
    c.rotate(-0.092);
    // Original hangar illustration, backlit against the distant ridge.
    const edge = "#cf8955",
      hull = "#0b1621",
      metal = "#162431";
    poly(hull, -152, -70, -120, -80, 92, -80, 160, -48, 151, -25, 117, -2, -118, -2, -159, -29);
    poly("#060e16", -151, -51, 153, -51, 147, -30, 113, -5, -119, -5, -153, -30);
    for (let j = -5; j <= 5; j++) {
      const x = j * 27,
        y = abs(j) === 5 ? -36 : -22;
      dot(c, x, y, 15, metal);
      ring(c, x, y, 14, "#29333a", 1);
      dot(c, x, y, 11, hull);
      dot(c, x, y, 6, metal);
      dot(c, x, y, 3, "#0a121a");
    }
    poly(metal, -168, -71, -32, -78, 84, -80, 158, -49, 137, -49, 89, -61, -164, -55);
    poly("#080f16", -162, -57, 147, -56, 125, -30, -146, -30);
    for (let j = 0; j < 7; j++) {
      const x = -148 + j * 39;
      poly("#12202c", x, -54, x + 37, -54, x + 33, -34, x - 1, -34);
      line(c, x + 2, -53, x + 36, -53, "#2c3841", 1);
    }
    line(c, -163, -72, 85, -80, "#825d45", 1.6);
    line(c, 85, -80, 157, -50, edge, 1.4);
    rect(-92, -86, 139, 10, hull);
    poly(hull, -121, -120, -62, -123, -38, -135, 35, -135, 90, -106, 69, -83, -102, -82);
    poly(metal, -112, -117, -54, -119, -34, -131, 28, -131, 65, -110, -18, -114, -57, -109, -108, -107);
    poly("#34353a", 24, -134, 35, -134, 90, -106, 74, -103);
    line(c, -38, -135, 35, -135, edge, 1.6);
    line(c, 35, -135, 90, -106, "#ffbd68", 2);
    for (let j = 0; j < 3; j++)
      poly("#df8d41", -62 + j * 10, -106, -56 + j * 10, -106, -63 + j * 10, -93, -69 + j * 10, -93);
    rect(-37, -144, 40, 10, hull);
    rect(-32, -149, 31, 6, hull);
    line(c, -32, -149, 0, -149, edge, 1);
    rect(14, -145, 12, 11, hull);
    rect(-99, -126, 12, 6, hull);
    line(c, -91, -123, -94, -218, hull, 1.8);
    line(c, -76, -122, -89, -186, hull, 1.4);
    poly("#a44528", -94, -216, -111, -212, -145, -217, -132, -207, -151, -197, -118, -193, -94, -196);
    poly("#ec7944", -94, -216, -111, -212, -145, -217, -132, -207, -108, -211, -94, -207);
    rect(128, -51, 11, 4, "#ffd795");
    halo(c, 135, -49, 30, "#ff9e466b");
    c.restore();
  }
  const ground = [0, h];
  for (let x = 0; x <= w + 4; x += 3) {
    const u = x / w,
      offset =
        u < anchor + (160 * s) / w
          ? (u - anchor) * -0.092 * w
          : -14 * s + min(1, (u - anchor - (160 * s) / w) * 7) * h * 0.179;
    let y = base + offset + (noise(x / 32, 4) - 0.5) * 14 + hash(x + 33) * 6;
    if (u > (phone ? 0.6 : 0.32)) y = h * 0.94 + h * 0.09 * noise(x / 98, 7) - h * 0.16 * u ** 5;
    ground.push(x, y);
    if (u > 0.21 && hash(x + 27) > 0.72)
      for (let i = 0; i < 4; i++)
        line(c, x, y + 8, x + hash(27 * i + x) * 18 - 11, y - 23 * hash(x * i + 33), "#0a131c", 1.4);
  }
  poly("#09121c", ...ground, w, h);
  for (let i = 0; i < 320; i++) {
    const x = hash(i * 9) * w * 0.35,
      y = base + hash(i + 67) * h * 0.24 + max(0, x - 0.183 * w) * 0.55;
    poly("#61718321", x, y, x + 22 * hash(i + 92), y - 4, x + 8, y + 1);
  }
  const mask = gradient(
    0,
    0,
    w,
    0,
    [0, "#08111b31"],
    [0.16, "#08111b00"],
    [0.245, "#08111b16"],
    [0.36, "#0b1521df"],
    [0.51, "#0c1622fb"],
    [0.7, "#0e1a29c7"],
    [1, "#0b1724aa"],
  );
  if (!phone) rect(0, 0, w, h, mask);
  if (phone)
    rect(
      0,
      0,
      w,
      h,
      gradient(
        0,
        base - 350,
        0,
        base + 65,
        [0, "#0a1420bb"],
        [0.5, "#0a1420c9"],
        [0.76, "#0b182022"],
        [1, "#08101b00"],
      ),
    );
  else if (narrow) rect(0, 0, w, h, "#07121c34");
  rect(
    0,
    0,
    w,
    h,
    gradient(0, 0, 0, h, [0, "#07121a45"], [0.3, "#0c172000"], [0.76, "#0b121a00"], [1, "#080f17e5"]),
  );
  const [front] = size($("weather"));
  let last = -Infinity, lastSky = -Infinity, tilt = -0.109, lastStrike = -1;
  const started = performance.now();
  const shots = [];
  // Same pivot as gunFrame, transformed into viewport coordinates.
  const bearing = target => {
    const box = front.canvas.getBoundingClientRect();
    const x = box.left + w * anchor + (61 * Math.cos(0.092) - 109 * Math.sin(0.092)) * s;
    const y = box.top + base - (61 * Math.sin(0.092) + 109 * Math.cos(0.092)) * s;
    return trajectory({ x, y }, 234 * s, target);
  };
  let barrelScale = 1;
  // This illustration is a local toy. Never send a match input from the menu.
  fireVista = event => {
    const now = performance.now();
    if (shots.length >= 12) shots.shift();
    const calm = $("motion").checked;
    const target = targetPoint(event), path = bearing(target);
    if (!calm) {
      tilt = path.angle + 0.092;
      barrelScale = path.length / (234 * s);
    }
    shots.push({ at: now, angle: tilt, length: barrelScale * 234 });
    fireRound(path, target, event, calm);
    play("cannon");
    cancelAnimationFrame(animation);
    last = -Infinity;
    animate(now);
  };
  function animate(now) {
    if (!$("scenery").getClientRects().length) return;
    const calm = $("motion").checked;
    if (!calm) animation = requestAnimationFrame(animate);
    if (!calm && now - last < 32) return;
    last = now;
    const t = calm ? 0 : (now - started) / 1000;
    const cycle = t % 96, night = (1 - Math.cos(t * Math.PI / 48)) / 2;
    const storm = Math.max(0, Math.min(1, (cycle - 21) / 8, (58 - cycle) / 9));
    if (now - lastSky > 100) {
      lastSky = now;
      c = background;
      rect(0, 0, w, h, sky);
      const sy = y0 + h * 0.48 * night;
      halo(c, x0, sy, min(h * 0.445, w * 0.25), "#ff7143e6");
      halo(c, x0, sy, min(h * 0.28, w * 0.24), "#ffb85ebb");
      dot(c, x0, sy, s * 68, "#ffedbd");
      halo(c, x0, sy, 110 * s, "#fffbb7a0");
      rect(0, 0, w, h, "rgba(4,14,37," + night * 0.88 + ")");
      for (let i = 0; i < w * 0.16; i++)
        dot(c, hash(i) * w, hash(i + 560) * h * 0.4, 0.28 + hash(i + 3) * 0.76, "#c4e4fa78");
      const streak = (cycle - 67) / 1.6;
      if (streak > 0 && streak < 1) {
        const x = w * (0.32 - 0.28 * streak), y = h * (0.07 + 0.23 * streak);
        line(c, x, y, x + 55, y - 23, "#d4fcffab", 1.5);
        halo(c, x, y, 12, "#ffffffd0");
      }
      for (const strike of [32, 46]) {
        const age = cycle - strike;
        if (age < 0 || age > 0.6) continue;
        const beat = Math.floor(t / 96) * 96 + strike;
        if (beat !== lastStrike) { play("thunder"); lastStrike = beat; }
        c.save();
        c.globalAlpha = Math.exp(-age * 6);
        let x = w * (strike === 32 ? 0.27 : 0.14);
        halo(c, x, 0, h * 0.52, "#abc9ffc0");
        for (let i = 0; i < 14; i++) {
          const next = x + (hash(i + strike) - 0.55) * 45;
          line(c, x, i * h / 26, next, (i + 1) * h / 26, "#dcf0ff", 2);
          x = next;
        }
        c.restore();
      }
    }
    c = front;
    c.clearRect(0, 0, w, h);
    while (shots.length && now - shots[0].at >= (calm ? 120 : 850)) shots.shift();
    const age = shots.length ? max(0, now - shots.at(-1).at) : Infinity;
    if (!calm && age > 120) {
      if (pointer) {
        const delta = bearing(pointer).angle + 0.092 - tilt;
        tilt += Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.24;
      }
      barrelScale += (1 - barrelScale) * 0.25;
    }
    const recoil = calm ? 0 : 17 * min(1, age / 30) * max(0, 1 - age / 280) ** 2;
    drawBarrel(recoil);
    for (const shot of shots) drawShot(shot, max(0, now - shot.at), calm);
    if (calm && shots.length) animation = requestAnimationFrame(animate);
    if (night) rect(0, 0, w, h, "rgba(5,16,38," + night * 0.39 + ")");
    if (storm) {
      c.save();
      c.globalAlpha = storm;
      c.beginPath();
      for (let i = 1; i < min(300, w / 5); i++) {
        const y = (hash(i) * h + t * (420 + 440 * hash(i + 10))) % (h + 25);
        const x = hash(i + 26) * (w + h * 0.2) - y * 0.2;
        c.moveTo(x, y);
        c.lineTo(x - 3, y + 15);
      }
      c.strokeStyle = "#bcdafa56";
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }
  }
  function gunFrame(angle) {
    c.save();
    c.translate(w * anchor, base);
    c.scale(s, s);
    c.rotate(-0.092);
    c.translate(61, -109);
    c.rotate(angle);
  }
  function drawShot(shot, age, calm) {
    gunFrame(shot.angle);
    c.translate(shot.length, 0);
    const flash = max(0, 1 - age / 120);
    if (flash) {
      c.globalAlpha = flash;
      halo(c, 10, 0, calm ? 19 : 86, "#ff9a36e6");
      if (!calm) {
        poly("#ffa22c", 0, -6, 30, -20, 23, -7, 75, 0, 26, 7, 34, 18, 0, 6);
        poly("#fffac4", 0, -5, 19, -10, 48, 0, 19, 10, 0, 5);
      }
    }
    if (!calm) {
      // Leave smoke at the firing angle even as the turret follows the cursor.
      const t = age / 850;
      c.globalAlpha = (1 - t) ** 2;
      for (let i = 1; i <= 10; i++) {
        const dx = hash(i) * 110, dy = hash(i + 10) * 86 - 43;
        dot(c, 6 + t * dx, t * dy - 30 * t, 5 + t * 22, "#e2d4bc5a");
        dot(c, t * (dx + 52), dy * t * 2 + 42 * t * t, 2.2, "#ffb14e");
      }
    }
    c.restore();
  }
  function drawBarrel(recoil) {
    const hull = "#0b1621";
    gunFrame(tilt);
    c.scale(barrelScale, 1);
    c.translate(-recoil, 0);
    poly(hull, 0, -9, 46, -9, 54, -6, 209, -6, 209, 6, 55, 6, 45, 10, 0, 10);
    rect(197, -9, 37, 18, hull);
    rect(109, -8, 20, 16, hull);
    line(c, 52, -6, 197, -6, "#efac67", 1.5);
    line(c, 197, -9, 234, -9, "#ffcd83", 1.5);
    line(c, 79, -3, 180, -3, "#3c3d3e", 1.2);
    c.restore();
  }
  animate(started);
  const dust = document.querySelector(".dust");
  if (dust.children.length) return;
  for (let i = 0; i < 40; i++) {
    const mote = document.createElement("i"),
      r = 0.7 + hash(88 + i) * 2.1,
      duration = 16 + hash(i) * 14;
    Object.assign(mote.style, {
      left: hash(i + 74) * 32 + "%",
      top: 70 + hash(i + 42) * 38 + "%",
      width: r + "px",
      height: r + "px",
      animationDuration: duration + "s",
      animationDelay: -hash(i + 49) * duration + "s",
    });
    mote.style.setProperty("--drift", (hash(i + 12) * 90 - 25) + "px");
    dust.append(mote);
  }
}
