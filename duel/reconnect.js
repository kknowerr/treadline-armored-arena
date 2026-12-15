// Only this tab's latest usable seat can be resumed. An invalid, partially
// written or obsolete session must not keep the hangar from loading.
export function readSeat(raw) {
  let seat;
  try { seat = JSON.parse(raw); } catch { return null; }
  if (!seat || typeof seat.code !== "string" || !/^[A-Z0-9]{4}$/.test(seat.code) ||
      typeof seat.id !== "string" || !seat.id) return null;
  if (seat.spectator === true) return {code:seat.code, id:seat.id, spectator:true};
  if (typeof seat.token !== "string" || !seat.token) return null;
  return {code:seat.code, id:seat.id, token:seat.token, ranked:seat.ranked === true};
}

// The browser's online event and a manual retry can race the backoff timer.
// Consume a pending retry exactly once. A moved seat must stay disconnected.
export function reconnectLoop(open, timers = globalThis) {
  let timer = null, delay = 400;
  function cancel() {
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
  }
  function retry() {
    if (timer === null) return;
    cancel();
    open();
  }
  return {
    retry,
    connected() { cancel(); delay = 400; },
    closed(code) {
      cancel();
      if (code === 4001) return false;
      timer = timers.setTimeout(retry, delay);
      delay = Math.min(delay * 2, 4000);
      return true;
    },
  };
}
