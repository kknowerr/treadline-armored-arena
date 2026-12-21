// Key repeat can restore held movement after a transient focus loss.
// One-shot actions must always wait for a fresh press.
export const isDirection = slot => ["up", "down", "left", "right"].includes(slot);
export function acceptKey(slot, repeat, focused) {
  return !!slot && (!repeat || (focused && isDirection(slot)));
}

// Desktop Ice³ shares the mode key with its follow-up shots.
export function mountaineerKey(slot, pilot, now) {
  if (slot === "secondary") return null;
  if (slot === "mode" && pilot.iceUntil > now && pilot.icicles > 0) return "icicle";
  return slot;
}
