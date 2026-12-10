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
  const filter = document.getElementById("category");
  filter.hidden = document.getElementById("categoryLabel").hidden = finished;
  function fillShelf() {
    shelf.replaceChildren();
    for (const category of ["Utility", "Sustain", "Munitions", "Ability"]) {
      if (filter.selectedIndex && category !== filter.value) continue;
      const heading = document.createElement("h3");
      heading.textContent = category;
      shelf.append(heading);
      const items = Object.entries(DuelKit.store)
        .filter(([, it]) => it[4] === category)
        .sort((a, b) => a[1][1] - b[1][1] || a[1][2] - b[1][2]);
      for (const [id, [name, tier, price, desc]] of items) {
        const b = document.createElement("button");
        b.dataset.tier = tier;
        b.dataset.item = id;
        const reason = DuelKit.restriction(self, id);
        b.disabled = self.ready || self.credits < price || !!reason;
        for (const [tag, text] of [
          ["small", "Tier " + tier],
          ["b", name],
          ["span", desc],
          [
            "strong",
            reason && reason !== "Equipped" && reason !== "Upgraded"
              ? price + " credits · " + reason
              : reason || price + " credits",
          ],
        ]) {
          const el = document.createElement(tag);
          el.textContent = text;
          b.append(el);
        }
        b.onclick = () => send({ type: "buy", item: id, round: state.round });
        shelf.append(b);
      }
    }
  }
  filter.onchange = fillShelf;
  if (!finished) fillShelf();
  const ready = document.getElementById("ready");
  ready.disabled = self.ready;
  ready.textContent = self.ready
    ? "Waiting for opponent…"
    : finished
      ? "Play another match"
      : "Ready for next round";
  ready.onclick = () => send({ type: "ready", round: state.round });
}
