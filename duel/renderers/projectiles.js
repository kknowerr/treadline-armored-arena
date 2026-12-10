export function drawProjectileSet(ctx, s) {
  const { bullets, missiles, grenades, fields, camera, time } = s;
  for (const f of fields) field(ctx, f, camera, time);
  for (const b of bullets)
    (b.kind === "rocket" ? missile : bullet)(ctx, b, camera);
  for (const m of missiles) missile(ctx, m, camera);
  for (const g of grenades) grenade(ctx, g, camera);
}
function bullet(ctx, b, c) {
  const x = b.x - c.x,
    y = b.y - c.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(b.angle);
  if (b.miniGun) {
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "#d7b35a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(-4, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e1bb57";
    ctx.strokeStyle = "#8c6a1d";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.incendiary && !b.tracer) {
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "#e56f32";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-8, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e47b3f";
    ctx.strokeStyle = "#7e3d26";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffd18b";
    ctx.beginPath();
    ctx.ellipse(3, -1, 4, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (
    b.tracer ||
    b.seeking ||
    b.kind === "fragment" ||
    b.kind === "hesh" ||
    b.deadeye ||
    b.breach
  ) {
    ctx.strokeStyle = b.tracer
      ? "#00d7e1"
      : b.seeking
        ? "#9575cf"
        : b.deadeye
          ? "#db4674"
          : "#d47731";
    ctx.lineWidth = b.kind === "fragment" ? 3 : 5;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(4, 0);
    ctx.stroke();
    ctx.fillStyle = "#fff6d0";
    ctx.fillRect(1, -1, 6, 2);
  } else if (b.classId === "tesla") {
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = "#78d8f2";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-5, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#65cce9";
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e5fbff";
    ctx.beginPath();
    ctx.ellipse(1, 0, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (b.capacitor) {
      ctx.strokeStyle = "#dffaff";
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
  } else {
    ctx.fillStyle = "#d9a52f";
    ctx.strokeStyle = "#9a6c18";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
function missile(ctx, m, c) {
  ctx.save();
  ctx.translate(m.x - c.x, m.y - c.y);
  ctx.rotate(m.angle);
  if (m.mini) ctx.scale(0.65, 0.65);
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
  ctx.fillStyle = m.tracer ? "#00d7e1" : "#d9a52f";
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
function field(ctx, f, c, t) {
  ctx.save();
  ctx.translate(f.x - c.x, f.y - c.y);
  const colors = {
    firestorm: "#d56633",
    gatling: "#547e95",
    station: "#29aa70",
    oil: "#43404b",
    mine: "#d1862c",
    charge: "#ce4951",
  };
  if (colors[f.mode]) {
    ctx.fillStyle = ctx.strokeStyle = colors[f.mode];
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.globalAlpha = 0.13;
    ctx.fill();
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillRect(-6, -6, 12, 12);
    if (f.mode === "gatling") {
      ctx.rotate(f.angle || 0);
      ctx.fillStyle = "#354752";
      ctx.fillRect(-11, -10, 23, 20);
      ctx.fillRect(8, -5, 18, 3);
      ctx.fillRect(8, 2, 18, 3);
    }
    ctx.restore();
    return;
  }
  if (f.mode === "orbital") {
    ctx.strokeStyle = "#a84925";
    ctx.fillStyle = "#e17636";
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.restore();
    return;
  }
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
