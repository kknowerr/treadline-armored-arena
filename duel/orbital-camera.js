// Additional scale relative to the existing whole-arena view.
export function orbitalScale(scale, wide, elapsed, reduced) {
  const target = wide ? 0.8 : 1;
  if (reduced || Math.abs(scale - target) < 0.001) return target;
  return target + (scale - target) * Math.exp(-elapsed / 125);
}
