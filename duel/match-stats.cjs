function freshStats() {
  return { dealt: 0, taken: 0, healed: 0, peak: 0, ultimates: 0, ultKills: 0, scoringTicks: 0, ticks: 0 };
}
const { scorch: SCORCH } = require("./loadouts.js").demo;
// Scorch from the Flamer cuts healing received.
function heal(source, target, amount) {
  if (target.naniteUntil > Date.now()) amount *= 0.5;
  if (target.scorchUntil > Date.now()) amount *= 1 - Math.min(SCORCH.cap, SCORCH.cut * (target.scorch || 0));
  const restored = Math.max(0, Math.min(amount, target.maxHp - target.hp));
  target.hp += restored;
  source.matchStats.healed += restored;
  return restored;
}
function publicStats(p) {
  const { dealt, taken, healed, peak, ultimates, ultKills, ticks } = p.matchStats;
  return { dealt, taken, healed, peak, ultimates, ultKills, scoringTicks: p.matchStats.scoringTicks, dps: Math.round(dealt * 600 / Math.max(1, ticks)) / 10 };
}
module.exports = { freshStats, heal, publicStats };
