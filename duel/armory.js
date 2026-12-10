export function showArmory(state, self, send) {
  const panel = document.getElementById("armory");
  if (!state.started || state.phase === "fight") {
    panel.hidden = true;
    panel.dataset.stamp = "";
    return;
  }
  const other = state.players.find((p) => p.id !== self.id),
    finished = state.phase === "finished";
  const stamp = JSON.stringify([
    state.round,
    state.phase,
    self.wins,
    self.credits,
    self.items,
    self.ready,
    other?.ready,
  ]);
  if (!panel.hidden && panel.dataset.stamp === stamp) return;
  panel.hidden = false;
  panel.dataset.stamp = stamp;
  const won = self.id === state.winner;
  document.getElementById("result").textContent =
    (finished ? "Match" : "Round " + state.round) + (won ? " won" : " lost");
  document.getElementById("balance").textContent =
    self.wins +
    " – " +
    (other?.wins || 0) +
    "  ·  " +
    self.credits +
    " credits  ·  +" +
    (won ? 3 : 1) +
    " this round";
  const shelf = document.getElementById("shelf");
  shelf.replaceChildren();
  if (!finished)
    for (const [id, [name, tier, price, desc]] of Object.entries(
      DuelKit.store,
    )) {
      const b = document.createElement("button");
      b.dataset.tier = tier;
      b.dataset.item = id;
      b.disabled =
        self.ready || self.credits < price || self.items.includes(id);
      b.innerHTML =
        "<small>" +
        tier +
        "</small><b>" +
        name +
        "</b><span>" +
        desc +
        "</span><strong>" +
        (self.items.includes(id) ? "Equipped" : price + " credits") +
        "</strong>";
      b.onclick = () => send({ type: "buy", item: id, round: state.round });
      shelf.append(b);
    }
  const ready = document.getElementById("ready");
  ready.disabled = self.ready;
  ready.textContent = self.ready
    ? "Waiting for opponent…"
    : finished
      ? "Play another match"
      : "Ready for next round";
  ready.onclick = () => send({ type: "ready", round: state.round });
}
