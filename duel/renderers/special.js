import { drawTreads } from "./common.js";
export function drawSpecial(ctx, p, s) {
  const blue = s.isLocal,
    body = blue ? "#2aa7df" : "#da625d",
    dark = blue ? "#146386" : "#983c38";
  const heavy = ["gunner", "artillery", "enforcer"].includes(p.classId);
  ctx.save();
  const lift =
    p.airUntil > s.serverTime
      ? 16 * Math.sin((Math.PI * (p.airUntil - s.serverTime)) / 800)
      : 0;
  ctx.translate(0, -lift);
  drawTreads(ctx, p, { ...s, color: body, dark });
  ctx.translate(p.x - s.camera.x, p.y - s.camera.y);
  ctx.rotate(p.angle);
  const rect = (x, y, w, h, r, color) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#344652";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  const tubes = p.classId === "gunner" ? [-12, 12] : [0],
    width = p.classId === "artillery" ? 22 : p.classId === "scout" ? 8 : 14;
  for (const y of tubes) {
    const len = p.classId === "scout" ? 62 : p.classId === "flanker" ? 38 : 53;
    rect(
      7,
      y - width / 2,
      len - (p.classId === "gunner" && Math.sign(y) === p.barrel ? 5 : 0),
      width,
      3,
      "#637681",
    );
  }
  rect(
    -25,
    -(heavy ? 24 : 17),
    heavy ? 53 : 46,
    heavy ? 48 : 34,
    p.classId === "scout" ? 14 : 7,
    body,
  );
  rect(-14, -9, 20, 18, 5, dark);
  ctx.fillStyle = "#ecf7fb";
  ctx.fillRect(11, -9, 4, 18);
  if (p.frenzyUntil > s.serverTime || p.shieldUntil > s.serverTime) {
    ctx.strokeStyle = p.frenzyUntil > s.serverTime ? "#ffac49" : "#71e1ff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 43, -1.35, 1.35);
    ctx.stroke();
  }
  ctx.restore();
}
