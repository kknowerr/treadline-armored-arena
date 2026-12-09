export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
export function ease(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}
export function roundedHex(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 6 + (i * Math.PI) / 3,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}
export function eventFor(events, type, id, time, maxAge = 1000) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.type === type && e.id === id && time - e.start < maxAge) return e;
  }
  return null;
}
export function drawTreads(
  ctx,
  p,
  { camera, time, isLocal, keys, color, dark },
) {
  const x = p.x - camera.x,
    y = p.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.bodyAngle || 0);
  const trackLength = 66,
    trackHeight = 17,
    trackRadius = trackHeight / 2,
    straightStart = -trackLength / 2 + trackRadius,
    straightEnd = trackLength / 2 - trackRadius,
    straightLength = straightEnd - straightStart,
    trackYs = [-30, 13];
  const scroll = p.trackTravel || 0;
  for (const trackY of trackYs) {
    ctx.beginPath();
    ctx.roundRect(
      -trackLength / 2,
      trackY,
      trackLength,
      trackHeight,
      trackRadius,
    );
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(
      -trackLength / 2 + 4,
      trackY + 4,
      trackLength - 8,
      trackHeight - 8,
      (trackHeight - 8) / 2,
    );
    ctx.fillStyle = isLocal ? "#218fbd" : "rgba(150,55,52,.55)";
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(
      -trackLength / 2 + 2,
      trackY + 2,
      trackLength - 4,
      trackHeight - 4,
      (trackHeight - 4) / 2,
    );
    ctx.clip();
    const spacing = 13,
      phase = ((scroll % spacing) + spacing) % spacing;
    for (
      let lx = straightStart - spacing + phase;
      lx <= straightEnd + spacing;
      lx += spacing
    ) {
      const dist = Math.abs(lx),
        fadeStart = straightLength / 2 - 5;
      let edge = 1;
      if (dist > fadeStart) edge = clamp(1 - (dist - fadeStart) / 7, 0, 1);
      ctx.save();
      ctx.globalAlpha *= edge;
      ctx.strokeStyle = isLocal
        ? "rgba(16,103,145,.72)"
        : "rgba(115,42,40,.72)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(lx, trackY + 3.5);
      ctx.lineTo(lx, trackY + trackHeight - 3.5);
      ctx.stroke();
      ctx.strokeStyle = isLocal
        ? "rgba(112,207,236,.35)"
        : "rgba(245,160,155,.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx + 1.4, trackY + 5);
      ctx.lineTo(lx + 1.4, trackY + trackHeight - 5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.roundRect(-21, -18, 42, 36, 11);
  ctx.fillStyle = isLocal ? "#2498c9" : "#c9524d";
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}
