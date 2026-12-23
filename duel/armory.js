import { insignia, itemMarks, tankMarks } from "./armory-icons.js";
import { matchReport, showBoard } from "./board.js";

export function showArmory(state, self, send, destroyedBy) {
  const panel = document.getElementById("armory"),
    zoneShop = state.control && state.phase==="fight" && document.getElementById("zoneShop").dataset.open==="yes",
    random = state.mode === "random",
    ffa = state.mode === "ffa",
    // Free-for-all opens the shop while your tank is out.
    out = ffa && state.phase === "fight" && !self.alive;
  if (!state.started || (state.phase === "fight" && !out && !zoneShop)) {
    panel.hidden = true;
    panel.dataset.stamp = "";
    return;
  }
  panel.classList.toggle("pilotDown", out);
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
  const enemies = state.phase === "buy" && !ffa
    ? state.players.filter((p) => p.team !== self.team) : [];
  // Keep live purchases independent of the shop redraw so clicks are preserved.
  const gear = document.getElementById("enemyGear");
  const inventory = enemies.map((p) => {
    const names = (p.items || []).map((id) => DuelKit.store[id][0]);
    return (p.name || p.classId) + " · " + (names.join(", ") || "No items");
  }).join("   /   ");
  gear.hidden = !inventory;
  const label = inventory ? "Enemy gear   /   " + inventory : "";
  if (gear.textContent !== label) gear.textContent = label;
  const stamp = JSON.stringify([
    state.round,
    state.phase,
    self.wins,
    self.credits,
    state.purchases,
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
  const $ = (id) => document.getElementById(id);
  if (panel.hidden || finished) {
    // After a free-for-all death, open slim: result, standings and Return.
    // The shop and tank pages wait behind their buttons.
    panel.dataset.page = finished || random ? "tank" : out ? "none" : "shop";
    panel.dataset.selection = "";
    $("receipt").hidden = true;
    panel.querySelector(".card").scrollTop = 0;
  }
  panel.classList.toggle("knockedOut", out);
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
  if (random) {
    $("balance").textContent = self.wins + " – " + (other?.wins || 0) + " · " +
      (finished ? "Random Item Duel · Best of 5" :
        "Next round · 2 new Tier " + DuelKit.randomTier(state.round + 1) + " items after ready-up");
  }
  if (ffa) {
    const { killPay, deathPay, kills } = DuelKit.ffaRules(state);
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
    ...Object.entries(DuelKit.classes).filter(([id]) => DuelKit.pickable(id)).map(([id, c]) => {
      const b = document.createElement("button");
      const label = document.createElement("b"), hp = document.createElement("small");
      label.textContent = id[0].toUpperCase() + id.slice(1);
      hp.textContent = c.hp + " HP";
      b.append(insignia(tankMarks[id]), label, hp);
      b.dataset.tank = id;
      b.disabled = self.ready;
      b.setAttribute("aria-pressed", id === self.classId);
      b.onclick = () =>
        send({ type: "tank", classId: id, round: state.round });
      return b;
    }),
  );
  function page(name) {
    panel.dataset.page = name;
    const shop = name === "shop";
    $("tankPage").hidden = name !== "tank";
    $("shopPage").hidden = !shop;
    $("showTanks").setAttribute("aria-pressed", name === "tank");
    $("showShop").setAttribute("aria-pressed", shop);
    if (!shop) $("receipt").hidden = true;
  }
  $("loadoutPages").hidden = finished || zoneShop || random;
  $("showTanks").textContent = "Tank · " + self.classId[0].toUpperCase() + self.classId.slice(1);
  $("showTanks").prepend(insignia(tankMarks[self.classId]));
  $("showShop").textContent = "Shop · " + self.credits + " cr";
  $("shopCredits").textContent = self.credits + (self.credits === 1 ? " credit" : " credits");
  $("showTanks").onclick = () => page("tank");
  $("showShop").onclick = () => page("shop");
  page(panel.dataset.page);
  if (state.ranked && finished) {
    $("shopPage").hidden = $("tankPage").hidden = true;
    const rank = state.rankResult;
    $("balance").textContent = rank
      ? "Ranked · " + rank.elo + " Elo (" + (rank.delta > 0 ? "+" : "") + rank.delta + ") · History in Friends · Account"
      : "Ranked match complete · Return to the hangar for your rating and history.";
  }
  $("editLoadout").hidden = finished || !self.ready;
  $("editLoadout").onclick = () => send({ type: "edit", round: state.round });
  if (!finished && !random) showShop(panel, state, self, send);
  const ready = document.getElementById("ready");
  ready.hidden = !!state.ranked && finished;
  ready.disabled = self.ready;
  ready.textContent = self.ready
    ? `Waiting for ${waiting === 1 ? "one player" : waiting + " players"}…`
    : finished
      ? "Play another match"
      : "Ready for next round";
  if (out) ready.disabled = self.ready;
  if (ffa) countdown();
  ready.onclick = () => send({ type: "ready", round: state.round });
  if(state.control){
    $("balance").textContent=self.credits+" credits · +2 per kill · +1 per death";
    if(zoneShop){
      $("result").textContent="Switchyard shop";
      ready.textContent="Back to battle";
      ready.onclick=()=>{document.getElementById("zoneShop").dataset.open="";panel.hidden=true;};
    }
  }
}

function showShop(panel, state, self, send) {
  const $ = (id) => document.getElementById(id);
  const shelf = $("shelf"), buy = $("purchase"), refunds = $("refunds");
  const purchases = state.control ? {} : state.purchases || {};
  const store = DuelKit.store;
  function select(id) {
    panel.dataset.selection = id;
    for (const card of shelf.children)
      card.setAttribute("aria-pressed", card.dataset.item === id);
    const [name, tier, , effect, , parent] = store[id];
    const cost = DuelKit.price(self, id);
    const reason = DuelKit.restriction(self, id);
    $("itemName").textContent = name + " · Tier " + tier;
    $("itemEffect").textContent = effect;
    $("itemDetail").dataset.tier = tier;
    $("itemDetail").querySelector(".insignia")?.remove();
    $("itemDetail").prepend(insignia(itemMarks[id]));
    buy.disabled = self.ready || !!reason || cost > self.credits;
    buy.textContent = reason || (cost > self.credits
      ? "Need " + (cost - self.credits) + " more cr"
      : (parent ? "Upgrade" : "Buy") + " · " + cost + " cr");
    buy.onclick = () => {
      buy.disabled = true;
      send({ type: "buy", item: id, round: state.round, life:self.life });
    };
  }
  function browse(category) {
    panel.dataset.category = category;
    for (const button of $("categories").children) {
      button.setAttribute("aria-pressed", button.textContent === category);
      button.onclick = () => browse(button.textContent);
    }
    const items = Object.entries(store)
      .filter(([, item]) => item[4] === category)
      .sort((a, b) => a[1][1] - b[1][1] || a[1][2] - b[1][2]);
    shelf.replaceChildren();
    for (const [id, [name, tier]] of items) {
      const card = document.createElement("button");
      const cost = DuelKit.price(self, id);
      const reason = DuelKit.restriction(self, id);
      card.dataset.item = id;
      card.dataset.tier = tier;
      card.dataset.locked = !!reason || self.credits < cost;
      const label = document.createElement("b"), price = document.createElement("strong");
      label.textContent = name;
      price.textContent = reason === "Equipped" || reason === "Upgraded"
        ? reason : cost + " cr";
      card.append(insignia(itemMarks[id]), label, price);
      card.onclick = () => select(id);
      shelf.append(card);
    }
    const current = items.find(([id]) => id === panel.dataset.selection);
    select((current || items.find(([id]) => !DuelKit.restriction(self, id)) || items[0])[0]);
  }
  browse(panel.dataset.category || "Utility");
  refunds.replaceChildren();
  for (const id of self.items) {
    if (!Object.hasOwn(purchases, id)) continue;
    const undo = document.createElement("button");
    undo.textContent = "Refund " + store[id][0] + " · +" + purchases[id] + " cr";
    undo.prepend(insignia(itemMarks[id]));
    undo.disabled = self.ready;
    undo.onclick = () => {
      undo.disabled = true;
      $("receipt").hidden = true;
      send({ type: "refund", item: id, round: state.round });
    };
    refunds.append(undo);
  }
}
