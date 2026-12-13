import {
  palettes,
  ring,
  mist,
  box,
  line,
  stencil,
} from "./renderers/themes.js";
const colors = ["#61ddff", "#ff7970"],
  gold = "#ffc165",
  tau = 2 * Math.PI;
const map = DuelMap.control;
export function drawControl(c, camera, z, theme) {
  if (!z) return;
  const t = z.elapsed / 60,
    ot = z.ot,
    score = z.scores;
  const rad = () => (ot ? map.centerRadius : map.radius),
    limit = () => (ot ? 10 : 50);
  const presence = (i) => z.states[i],
    rate = (i) => z.rates[i];
  const gate = (i) => {
    const phase = (t + i * 8) % 16,
      level = z.levels[i];
    return {
      level,
      target: Number(!ot && phase < 8 && !z.waiting[i]),
      warn: !ot && (phase % 8 >= 6 || z.waiting[i]),
    };
  };
  c.save();
  c.translate(-camera.x, -camera.y);
  const g = c;
  map.shops.forEach(({ x, y }, i) => {
    if (i === 1 && ot) return;
    ring(c, x, y, map.shopRadius, gold + "88", 3);
    if (i !== 1) {
      const side = Number((i === 2) !== !!z.east);
      stencil(c, side ? "RED" : "BLUE", x, y - 105, 35, colors[side]);
    }
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    box(g, -55, -55, 110, 110, "#0e1a23", 12);
    g.strokeStyle = gold;
    g.lineWidth = 5;
    g.stroke();
    g.restore();
    stencil(g, "$", x, y + 2, 68, gold);
  });
  function zone([x, y], i) {
    const radius = rad();
    const s = presence(i),
      col = colors[s] || [gold, "#cbdbeb"][s - 2];
    const msg =
      ["BLUE", "RED", "CONTESTED", "OPEN"][s] +
      (s < 2
        ? score[s][i] === limit()
          ? " · FULL"
          : " +" + rate(i).toFixed(2) + (ot ? "x" : "%/s")
        : "");
    c.beginPath();
    c.arc(x, y, radius, 0, tau);
    c.fillStyle = col + "23";
    c.fill();
    ring(c, x, y, radius, col, 6);
    ring(c, x, y, radius - 13, col + "90", 2);
    for (let k = 0; k < 2; k++) {
      const a = k ? Math.PI / 2 : -Math.PI / 2;
      for (let j = 0; j < 25; j++) {
        c.beginPath();
        c.arc(
          x,
          y,
          radius + 16,
          a + ((j + 0.1) * Math.PI) / 25,
          a + ((j + 0.9) * Math.PI) / 25,
        );
        c.lineWidth = 10;
        c.strokeStyle =
          score[k][i] >= (limit() * (j + 0.5)) / 25 ? colors[k] : "#0f1e2b94";
        c.stroke();
      }
    }
    stencil(c, ot ? "OT" : i ? "B" : "A", x, y - 4, 114, col);
    box(c, x - 125, y - 147, 250, 47, "#0b1824ed", 7);
    stencil(c, msg, x, y - 121, 30, col);
  }
  function wall([x, y, h, w], i) {
    const { level, warn, target } = gate(i),
      z = level * level * (3 - 2 * level),
      p = palettes[theme] || palettes.steel;
    const signal = warn
      ? Math.sin(t * 13) > 0
        ? "#fff1b1"
        : "#ff8b34"
      : z > 0
        ? gold
        : "#86bac4";
    c.save();
    c.translate(x + h / 2, y + w / 2);
    c.rotate(((x < 2500 ? 1 : -1) * Math.PI) / 2);
    c.translate(-w / 2, -h / 2);
    box(c, -3, -3, w + 6, h + 6, "#121e28", 8);
    box(c, 1, 1, w - 2, h - 2, "#3b505c", 5);
    for (let a = 12; a < w - 12; a += 14) line(c, a, 6, a, h - 6, "#172633", 5);
    box(c, 4, 16, w - 8, 37, "#070f16", 4);
    const roof = 18 - z * 54,
      face = roof + 32;
    if (z > 0) {
      c.save();
      c.shadowColor = "#040c16bd";
      c.shadowBlur = 15 * z;
      c.shadowOffsetY = 18 * z;
      c.shadowOffsetX = 6 * z;
      box(c, 5, roof, w - 10, 32 + z * 62, "#0c1822", 4);
      c.restore();
      const grad = c.createLinearGradient(0, face, 0, face + 62 * z);
      grad.addColorStop(0, p.wall);
      grad.addColorStop(1, "#142637");
      box(c, 8, face, w - 16, 62 * z, grad);
      for (let a = 15; a < w - 15; a += 35) {
        box(c, a, face, 10, z * 60, "#0c1c28aa");
        box(c, a, face, 2, z * 59, p.rim);
      }
      for (let a = 24; a < w - 26; a += 28)
        line(c, a, face + 56 * z, a + 11, face + 40 * z, gold, 7);
    }
    box(c, 6, roof, w - 12, 32, "#142331", 5);
    box(c, 9, roof + 3, w - 18, 25, z ? p.wall : "#415864", 4);
    box(c, 12, roof + 3, w - 24, 4, p.rim);
    for (const dx of [14, w - 36]) box(c, dx, roof + 10, 22, 13, signal, 2);
    for (const dx of [0, w]) {
      mist(c, dx, 33, 31, signal + "55");
      box(c, dx - 5, 16, 10, 35, signal, 3);
    }
    if (warn || target !== level) {
      const sign =
        (target === 1 && level === 1) || (target === 0 && level > 0) ? 1 : -1;
      for (let a = 66; a < 190; a += 34) {
        let b = roof + 16 + sign * Math.sin(t * 9) * 4;
        line(c, a - 9, b - sign * 5, a, b + sign * 4, signal, 5);
        line(c, a, b + sign * 4, a + 9, b - sign * 5, signal, 5);
      }
    } else {
      box(c, 67, roof + 8, 101, 20, "#1a2a36", 3);
      stencil(c, z ? "RAISED" : "FLUSH", w / 2, roof + 19, 16, "#eff8ff");
    }
    c.restore();
  }

  map.gates.forEach(wall);
  map.vents.forEach(({ x, y }, k) => {
    const phase = (t + (k % 2) * 8) % 16;
    ring(c, x, y, 44, "#0c1922", 12);
    ring(c, x, y, 39, "#99b3c5", 4);
    for (let j = -1; j <= 1; j++)
      line(c, x - 25, y + j * 14, x + 25, y + j * 14, "#112431", 7);

    if (phase > 14) ring(c, x, y, 55 + 6 * Math.sin(8 * t), gold, 5);
  });
  (ot ? [map.shops[1]] : map.points).forEach(({ x, y }, i) => zone([x, y], i));
  c.restore();
}
const rail = document.getElementById("zoneRail");
const button = document.getElementById("zoneShop");
let last;
export function controlHud(m, self, theme, watching, shortcut) {
  const z = m?.control;
  rail.hidden = !z;
  document.body.classList.toggle("zones", !!z);
  button.hidden =
    !z ||
    watching ||
    !m.started ||
    !z.elapsed ||
    m.phase !== "fight" ||
    !DuelMap.atShop(self, z.ot);
  if (button.hidden) button.dataset.open = "";
  if (!z) return;
  button.textContent =
    (shortcut ? "[B] " : "") + "Shop · " + self.credits + " cr";
  const score = z.scores,
    ot = z.ot,
    limit = () => (ot ? 10 : 50),
    presence = (i) => z.states[i];
  const stamp = [
    theme,
    ot,
    score.map((row) => Math.floor(row.reduce((s, v) => s + v, 0))),
    Math.floor(z.elapsed / 60),
    ...score.flat().map((v) => Math.floor(v * 10)),
    ...z.states,
  ].join();
  if (last === stamp) return;
  last = stamp;
  rail.style.setProperty("--link", (palettes[theme] || palettes.steel).light);
  rail.querySelector("time").textContent = [
    Math.floor(z.elapsed / 3600),
    Math.floor(z.elapsed / 60) % 60,
  ]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
  rail.querySelectorAll("article").forEach((a, k) => {
    let total = score[k].reduce((a, b) => a + b, 0);
    const rows = score[k]
      .map((v, i) => {
        const mark = ot ? "OT" : i ? "B" : "A";
        const pct = Math.floor(v * (ot ? 10 : 1));
        const state = presence(i);
        const indicator =
          state === 2
            ? "contested"
            : v === limit()
              ? "full"
              : state === k
                ? "capturing"
                : "";
        return (
          '<div class="track ' +
          indicator +
          '" role="meter" aria-label="' +
          mark +
          '" aria-valuenow="' +
          pct +
          '" aria-valuemin="0" aria-valuemax="' +
          (ot ? 100 : 50) +
          '"><strong>' +
          mark +
          '</strong><i><em style="width:' +
          (v * 100) / limit() +
          '%"></em></i></div>'
        );
      })
      .join("");
    a.innerHTML =
      "<b>" +
      Math.floor(total * (ot ? 10 : 1)) +
      "%</b><div class=tracks>" +
      rows +
      "</div>";
  });
}
