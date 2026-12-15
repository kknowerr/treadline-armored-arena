// Touch controls for the Scout's Railgun: press the aim stick, drag to aim,
// lift the finger to fire. Holding the stick does not fire, so the beam goes
// where the finger points when it lets go, and a quick tap fires straight ahead.
export function railTap() {
  let held = false,
    queued = false;
  return {
    // True when the press belongs to the Railgun and must not hold the trigger.
    press(railUp) {
      if (!railUp) return false;
      held = true;
      queued = false;
      return true;
    },
    // True when this release ended a Railgun press. A cancelled touch never fires.
    release(cancel = false) {
      if (!held) return false;
      held = false;
      if (!cancel) queued = true;
      return true;
    },
    // Reads the queued shot once. A tap during the swap-in waits until the gun
    // is ready. A shot left over after the Railgun is gone is dropped.
    take(railUp, ready = true) {
      if (!queued || (railUp && !ready)) return false;
      queued = false;
      return railUp;
    },
    holding: () => held,
    reset() {
      held = queued = false;
    },
  };
}
