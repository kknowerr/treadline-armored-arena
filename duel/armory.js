export function showArmory(state, self, send) {
  const panel = document.getElementById("armory");
  if (!state.started || state.phase === "fight") {
    panel.hidden = true;
    panel.dataset.stamp = "";
    return;
  }
  const other = state.players.find((p) => p.team !== self.team),
    finished = state.phase === "finished",
    waiting = state.players.filter((p) => !p.ready).length;
  const stamp = JSON.stringify([
    state.round,
    state.phase,
    self.wins,
    self.credits,
    self.lossStreak,
    self.items,
    self.classId,
    self.ready,
    other?.wins,
    waiting,
  ]);
  if (!panel.hidden && panel.dataset.stamp === stamp) return;
  panel.hidden = false;
  panel.dataset.stamp = stamp;
  const won = self.team === state.winner;
  document.getElementById("result").textContent =
    (finished ? "Match" : "Round " + state.round) + (won ? " won" : " lost");
  document.getElementById("balance").textContent =
    self.wins +
    " – " +
    (other?.wins || 0) +
    "  ·  " +
    self.credits +
    " credits  ·  +" +
    DuelKit.roundCredits(state.round, self.lossStreak) +
    " this round" +
    (self.lossStreak >= 2 ? " (1 extra for losing in a row)" : "") +
    (finished
      ? ""
      : "  ·  next round pays " + DuelKit.roundCredits(state.round + 1));
  document.getElementById("tankLabel").textContent = finished
    ? "Tank for the next match"
    : "Tank for the next round";
  document.getElementById("tanks").replaceChildren(
    ...Object.entries(DuelKit.classes).map(([id, c]) => {
      const b = document.createElement("button");
      b.textContent = id[0].toUpperCase() + id.slice(1) + " · " + c.hp + " HP";
      b.dataset.tank = id;
      b.disabled = self.ready;
      b.setAttribute("aria-pressed", id === self.classId);
      b.onclick = () =>
        send({ type: "tank", classId: id, round: state.round });
      return b;
    }),
  );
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
    ? `Waiting for ${waiting === 1 ? "one player" : waiting + " players"}…`
    : finished
      ? "Play another match"
      : "Ready for next round";
  ready.onclick = () => send({ type: "ready", round: state.round });
}
