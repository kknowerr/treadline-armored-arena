// Paint the arena studies once per layout and palette. Moving objects and
// breakable panels stay separate from the cached ground.
export const themeNames = {
  default: "Default",
  steel: "Blue Steel",
  pine: "Pine Ridge",
  mesa: "Red Mesa",
  violet: "Violet Hour",
};

export const palettes = {
  steel: {
    edge: "#192e3d",
    base: "#3c5565",
    wall: "#708c9b",
    rim: "#a3bfca",
    grass: "#558579",
    light: "#70e0f4",
    amber: "#ffc06b",
  },
  pine: {
    edge: "#162d2c",
    base: "#425b4c",
    wall: "#748473",
    rim: "#bec3a0",
    grass: "#729f51",
    light: "#b9e595",
    amber: "#f7bd68",
  },
  mesa: {
    edge: "#492f2b",
    base: "#a36c4d",
    wall: "#835342",
    rim: "#dfaa7c",
    grass: "#9d9849",
    light: "#ffc770",
    amber: "#ffe7ac",
  },
  violet: {
    edge: "#211e3e",
    base: "#4b456b",
    wall: "#68638f",
    rim: "#b3acce",
    grass: "#577397",
    light: "#bb9aff",
    amber: "#ff9278",
  },
};
const tau = Math.PI * 2;
function box(c, x, y, w, h, col, r = 0) {
  c.fillStyle = col;
  if (!r) c.fillRect(x, y, w, h);
  else {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
}
function line(c, x, y, u, v, col, l = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.strokeStyle = col;
  c.lineWidth = l;
  c.stroke();
}
function ring(c, x, y, r, col, l = 2, a = 0, b = tau) {
  c.beginPath();
  c.arc(x, y, r, a, b);
  c.strokeStyle = col;
  c.lineWidth = l;
  c.stroke();
}
function mist(c, x, y, r, col) {
  let g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + "00");
  box(c, x - r, y - r, 2 * r, 2 * r, g);
}
function stencil(c, t, x, y, size, col) {
  c.font = size + 'px "Black Ops One", sans-serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = col;
  c.fillText(t, x, y);
}
function landscape(c, p, id, mini = false) {
  const layout = DuelMap.arenas[id] ?? DuelMap;
  const sector =
    id === "switchyard" ? "CZ" : id === "scrapyard" ? "SY" : id === "range"
      ? "TR"
      : id === "field"
        ? "FA"
        : "0" + (Object.keys(DuelMap.arenas).indexOf(id) + 1);
  const { x, y, w, h } = layout.bounds;
  let seed = 123;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  box(c, x, y, w, h, p.edge);
  mist(c, 2430, 2360, w * 0.7, p.base + "ff");
  for (let i = 0; i < 70; i++)
    mist(
      c,
      x + rand() * w,
      y + rand() * h,
      60 + rand() * 320,
      i % 3 ? p.edge + "32" : p.rim + "13",
    );
  for (let i = x; i <= x + w; i += 50)
    for (let j = y; j <= y + h; j += 50) {
      const major = (i - x) % 200 === 0 && (j - y) % 200 === 0;
      box(c, i, j, 50, 50, rand() > 0.5 ? "#e8fcff03" : "#06132704");
      box(c, i, j, 1, 50, p.rim + "24");
      box(c, i, j, 50, 1, p.rim + "24");
      if (major || p === palettes.steel) {
        box(c, i - 4, j, 9, 1.4, p.rim + "68");
        box(c, i, j - 4, 1.4, 9, p.rim + "68");
      }
    }
  // Painted lanes and worn tread prints cut through the ground texture.
  for (const side of [-1, 1]) {
    const ly = 2500 + side * 116;
    c.setLineDash([54, 22]);
    line(c, x, ly, x + w, ly, p.rim + "50", 3);
    c.setLineDash([]);
    line(c, x, ly + side * 7, x + w, ly + side * 7, p.edge + "a0", 2);
    for (let n = 0; n < 3; n++) {
      let a = 2500 + side * (156 + 25 * n);
      for (let d of [-1, 1])
        line(c, a, 2500, a + side * 16, 2500 + d * 24, p.amber + "65", 7);
    }
    c.save();
    c.translate(2500 + side * 440, 2500 - 32 * side);
    c.rotate(-0.32);
    for (let j = -410; j <= 410; j += 10)
      for (let d of [-1, 1]) box(c, j, 20 * d - 7, 5, 14, "#080f1c21");
    c.restore();
  }
  for (let i = 0; i < (mini ? 0 : 26000); i++) {
    let a = x + rand() * w,
      b = y + rand() * h;
    box(
      c,
      a,
      b,
      rand() * 3 + 0.5,
      rand() * 2 + 0.3,
      rand() > 0.5 ? "#ffffff15" : "#00041223",
    );
  }
  // Distinctive terrain motifs stay flat, below playable cover.
  if (p === palettes.steel) {
    for (let dx of [-358, 358])
      for (let dy of [-305, 305]) {
        let a = 2500 + dx,
          b = 2500 + dy;
        box(c, a - 54, b - 12, 108, 24, "#14202a66", 3);
        for (let j = -48; j < 50; j += 7)
          line(c, a + j, b - 8, a + j, b + 8, p.rim + "4a", 3);
      }
  }
  if (p === palettes.pine || p === palettes.mesa) {
    for (let j = 0; j < 23; j++) {
      let a = x + rand() * w,
        b = y + rand() * h;
      for (let n = 0; n < 5; n++) {
        c.beginPath();
        for (let z = 0; z <= 90; z++) {
          let angle = (tau * z) / 90,
            r =
              56 +
              n * 16 +
              11 * Math.cos(4 * angle + j) +
              6 * Math.sin(6 * angle);
          c.lineTo(a + Math.cos(angle) * r * 1.55, b + Math.sin(angle) * r);
        }
        c.strokeStyle = p.rim + "1d";
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
  }
  if (p === palettes.violet) {
    for (let d of [-1, 1]) {
      mist(
        c,
        2500 + 360 * d,
        2300,
        450,
        (d < 0 ? "#ff8368" : "#708bff") + "30",
      );
      for (let j = 0; j < 7; j++)
        line(
          c,
          2500 + d * (240 + j * 15),
          y,
          2500 + d * (600 + j * 15),
          y + h,
          p.light + "12",
          4,
        );
    }
  }
  for (let r of [94, 105])
    ring(c, 2500, 2500, r, p.rim + "60", r === 94 ? 2 : 4);
  for (let j = 0; j < 32; j++) {
    let a = (j * tau) / 32;
    line(
      c,
      2500 + Math.cos(a) * 105,
      2500 + Math.sin(a) * 105,
      2500 + Math.cos(a) * (j % 4 ? 111 : 121),
      2500 + Math.sin(a) * (j % 4 ? 111 : 121),
      p.rim + "78",
      j % 4 ? 2 : 4,
    );
  }
  stencil(c, sector, 2500, 2496, 74, p.rim + "76");
  stencil(c, "SECTOR", 2500, 2534, 16, p.rim + "98");
  for (let side of [-1, 1]) {
    const a = 2500 + side * 640;
    stencil(c, sector, a, 2492, 56, p.rim + "64");
    stencil(c, side < 0 ? "WEST" : "EAST", a, 2526, 15, p.rim + "88");
  }
  for (const [a, b, u, v] of layout.grass) {
    box(c, a, b, u, v, p.edge, 12);
    box(c, a + 2, b + 2, u - 4, v - 4, p.grass + "62", 11);
    c.save();
    c.beginPath();
    c.roundRect(a, b, u, v, 12);
    c.clip();
    for (let j = 0; j < (u * v) / (mini ? 450 : 38); j++) {
      const X = a + rand() * u,
        Y = b + rand() * v,
        h = 6 + rand() * 16;
      c.fillStyle = [p.grass + "d0", p.edge + "aa", p.grass, p.rim + "59"][
        j % 4
      ];
      c.beginPath();
      c.moveTo(X - 4, Y + 4);
      c.lineTo(X + rand() * 17 - 5, Y - h);
      c.lineTo(X + 4, Y);
      c.fill();
    }
    c.restore();
  }
}
function panel(c, p, [a, b, u, v], i) {
  c.save();
  c.translate(a, b);
  if (v > u) {
    c.translate(u, 0);
    c.rotate(Math.PI / 2);
    [u, v] = [v, u];
  }
  c.shadowColor = "#040919a6";
  c.shadowBlur = 13;
  c.shadowOffsetY = 9;
  c.shadowOffsetX = 5;
  box(c, 0, 0, u, v, "#101a24", 5);
  c.shadowColor = "transparent";
  const g = c.createLinearGradient(0, 0, 0, v);
  g.addColorStop(0, p.rim);
  g.addColorStop(0.13, p.wall);
  g.addColorStop(0.92, p.wall);
  g.addColorStop(1, p.edge);
  box(c, 3, 3, u - 6, v - 7, g, 4);
  box(c, 6, 5, u - 12, 2, p.rim);
  for (let j = 0; j < u - 30; j += 64) {
    line(c, j + 10, 8, j + 10, v - 10, "#0f152450", 2);
    for (let d of [11, v - 13]) {
      box(c, j + 14, d, 4, 4, "#07101e90", 2);
      box(c, j + 14, d, 3, 1, p.rim);
    }
  }
  if (i >= 4) {
    box(c, 16, 16, u - 32, v - 32, "#0f19232e", 3);
    box(c, 20, 19, u - 40, 2, p.rim + "70");
    box(c, 0, v * 0.32, 7, v * 0.36, p.light, 2);
    box(c, u - 7, v * 0.32, 7, v * 0.36, p.light, 2);
    mist(c, 0, v / 2, 30, p.light + "58");
    mist(c, u, v / 2, 30, p.light + "58");
    for (let j = 0; j < Math.min(4, (u - 23) / 14); j++)
      line(c, 13 + j * 13, v - 3, 19 + j * 13, v - 12, p.amber, 6);
    if (u > 128)
      stencil(
        c,
        "TL  /  " + String(i - 3).padStart(2, "0"),
        u * 0.5,
        v * 0.51,
        13,
        p.rim + "da",
      );
  }
  c.restore();
}
export function previewTheme(canvas, id, p) {
  const layout = DuelMap.arenas[id],
    { x, y, w, h } = layout.bounds;
  canvas.width = 420;
  canvas.height = Math.round((420 * h) / w);
  const c = canvas.getContext("2d");
  c.scale(canvas.width / w, canvas.height / h);
  c.translate(-x, -y);
  landscape(c, p, id, true);
  layout.walls.slice(4).forEach((wall, i) => panel(c, p, wall, i + 4));
}

let cached;
function build(id, p, drawRange) {
  const {
    bounds: { x, y, w, h },
    walls,
    shapes,
    target,
  } = DuelMap;
  const floor = document.createElement("canvas");
  floor.width = w + 50;
  floor.height = h + 50;
  const c = floor.getContext("2d");
  c.translate(25 - x, 25 - y);
  landscape(c, p, id);
  if (target) {
    c.strokeStyle = "#f5faf566";
    c.lineWidth = 3;
    drawRange(c, target, "#e5edf3");
  }
  walls.slice(0, 4).forEach((wall, i) => panel(c, p, wall, i));
  // A player can change palettes after a wall has broken. Use original panel
  // dimensions here, never the collision rectangles of the remaining pieces.
  const panels = shapes.map(({ cover: { w: u, h: v } }, i) => {
    const tile = document.createElement("canvas");
    tile.width = u + 64;
    tile.height = v + 64;
    panel(tile.getContext("2d"), p, [32, 32, u, v], i + 4);
    return tile;
  });
  return { id, p, floor, panels };
}

export function drawTheme(
  ctx,
  camera,
  width,
  height,
  p,
  time,
  lookOf,
  drawRange,
) {
  const {
    name,
    bounds: { x, y },
    shapes,
  } = DuelMap;
  if (cached?.id !== name || cached.p !== p) cached = build(name, p, drawRange);
  ctx.save();
  box(ctx, 0, 0, width, height, p.edge);
  ctx.translate(-camera.x, -camera.y);
  ctx.drawImage(cached.floor, x - 25, y - 25);
  for (const shape of shapes) {
    const { id, x: a, y: b, w, h } = shape.cover;
    if (
      a + w + 32 < camera.x ||
      a - 32 > camera.x + width ||
      b + h + 32 < camera.y ||
      b - 32 > camera.y + height
    )
      continue;
    const tile = cached.panels[id];
    if (!shape.gone) {
      ctx.drawImage(tile, a - 32, b - 32);
      continue;
    }
    // Clip the original panel to the same remaining cells as the default renderer.
    const { body, rubble } = lookOf(shape);
    ctx.fillStyle = p.wall;
    ctx.fill(rubble);
    ctx.save();
    ctx.clip(body);
    ctx.drawImage(tile, a - 32, b - 32);
    ctx.restore();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#101a24";
    ctx.stroke(body);
  }
  if (time) {
    for (let j = 0; j < 36; j++) {
      const d = (j * 0.618 + time / 28000) % 1;
      const xx = x + ((j * 317.3 + time * 0.008) % DuelMap.bounds.w),
        yy = y + d * DuelMap.bounds.h;
      ctx.globalAlpha = 0.7 * Math.sin(Math.PI * d);
      mist(ctx, xx, yy, 6, p.light + "88");
      box(ctx, xx, yy, 2, 2, p.light);
    }
  }
  ctx.restore();
}

export {box, line, ring, mist, stencil};
