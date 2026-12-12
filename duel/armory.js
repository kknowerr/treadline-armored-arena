import { matchReport, showBoard } from "./board.js";

export function showArmory(state, self, send, destroyedBy) {
  const panel = document.getElementById("armory"),
    ffa = state.mode === "ffa",
    // Free-for-all opens the shop while your tank is out.
    out = ffa && state.phase === "fight" && !self.alive;
  if (!state.started || (state.phase === "fight" && !out)) {
    panel.hidden = true;
    panel.dataset.stamp = "";
    return;
  }
  const other = state.players.find((p) => p.team !== self.team),
    finished = state.phase === "finished",
    waiting = state.players.filter((p) => !p.ready).length,
    seconds = ffa
      ? Math.max(
          0,
          Math.ceil(
            ((finished ? state.rematchAt : self.respawnAt) - state.serverTime) /
              1000,
          ),
        )
      : 0;
  const report = document.getElementById("finalReport");
  report.hidden = !finished;
  if (finished) matchReport(report, state.players, self, true);
  document.getElementById("standings").hidden = !ffa || finished;
  if (ffa && !finished)
    showBoard(
      document.getElementById("standings"),
      state.players,
      self,
      finished ? undefined : 4,
    );
  const stamp = JSON.stringify([
    state.round,
    state.phase,
    self.wins,
    self.credits,
    self.lossStreak,
    self.items,
    self.classId,
    self.ready,
    self.kills,
    // Free-for-all changes constantly. Redrawing then would swallow clicks.
    ...(ffa ? [] : [other?.wins, waiting]),
  ]);
  const countdown = () => {
    if (finished && self.ready)
      document.getElementById("ready").textContent = "Waiting for the others…";
    if (finished)
      document.getElementById("balance").textContent =
        `Next match in ${seconds}s, or once everyone is ready. Equipment and credits start over.`;
    if (out)
      document.getElementById("ready").textContent =
        (self.ready ? "Returning" : "Return to the fight") +
        (seconds ? ` in ${seconds}s` : "");
  };
  if (!panel.hidden && panel.dataset.stamp === stamp) {
    if (ffa) countdown();
    return;
  }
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
  if (ffa) {
    const { killPay, deathPay, kills } = DuelKit.demo.ffa;
    document.getElementById("result").textContent = finished
      ? won ? "Victory" : "Match complete"
      : destroyedBy
        ? "Destroyed by " + destroyedBy
        : "Destroyed";
    document.getElementById("balance").textContent = `${self.credits} ${self.credits === 1 ? "credit" : "credits"}  ·  +${killPay} per kill, +${deathPay} when destroyed  ·  first to ${kills} kills wins`;
  }
  document.getElementById("tankLabel").textContent = finished
    ? "Tank for the next match"
    : ffa
      ? "Return in this tank"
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
      for (const [id, [name, tier, listed, desc]] of items) {
        const price = DuelKit.price(self, id);
        const b = document.createElement("button");
        b.dataset.tier = tier;
        b.dataset.item = id;
        const reason = DuelKit.restriction(self, id);
        b.disabled = self.ready || self.credits < price || !!reason;
        for (const [tag, text] of [
          ["small", "Tier " + tier + (price < listed ? " · upgrade" : "")],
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
  if (out) ready.disabled = self.ready;
  if (ffa) countdown();
  ready.onclick = () => send({ type: "ready", round: state.round });
}
