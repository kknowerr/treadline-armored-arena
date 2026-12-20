// Waiting room portraits share the arena renderer.
import { drawPlayerTank } from "./renderers/index.js";

export function portrait(canvas, classId, isLocal = true, paint) {
  const ctx = canvas.getContext("2d");
  ctx.scale(canvas.width / 110, canvas.width / 110);
  drawPlayerTank(
    ctx,
    {
      x: 55,
      // A long barrel needs more room above the tank.
      y: classId === "tracker" ? 90 : 76,
      bodyAngle: -Math.PI / 2,
      angle: -Math.PI / 2 + 0.3,
      classId,
      paint,
      hp: 1,
      maxHp: 1,
      grenadeMode: "magnetic",
      grenadeCharges: 2,
    },
    {
      camera: { x: 0, y: 0 },
      time: 0,
      serverTime: Date.now(),
      keys: {},
      isLocal,
      portrait: true,
      events: [],
    },
  );
}
