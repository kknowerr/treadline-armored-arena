// Additional scale relative to the existing whole-arena view.
export function orbitalScale(scale, wide, elapsed, reduced) {
  const target = wide ? 0.8 : 1;
  if (reduced || Math.abs(scale - target) < 0.001) return target;
  return target + (scale - target) * Math.exp(-elapsed / 125);
}

// Sample the opening shot from the match clock. Never carry an intro scale
// into live play, even if the last countdown frame was skipped.
export function deploymentZoom(base, fit, remaining, reduced) {
  if (reduced || !(remaining > 0)) return base;
  const t = Math.min(1, remaining / 1000);
  return base - Math.min(base * 0.2, Math.max(0, base - fit)) * t * t * (3 - 2 * t);
}

// Limit desktop visibility in world units while preserving the viewport aspect ratio.
export function combatZoom(width, height, touch) {
  if (touch) return Math.max(0.5, Math.min(1, Math.min(width, height) / 640));
  return Math.max(1, width / 1440, height / 900);
}
