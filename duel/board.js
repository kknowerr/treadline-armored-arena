// The free-for-all scoreboard. A short one keeps the leaders and you.
export function showBoard(box, players, self, limit = players.length) {
  const ranked = DuelKit.standings(players).map((p, i) => ({ p, place: i + 1 })),
    shown = ranked.slice(0, limit);
  if (!shown.some(({ p }) => p.id === self.id))
    shown[limit - 1] = ranked.find(({ p }) => p.id === self.id);
  const stamp = JSON.stringify(
    shown.map(({ p, place }) => [place, p.name, p.kills, p.deaths, p.alive]),
  );
  if (box.dataset.stamp === stamp) return;
  box.dataset.stamp = stamp;
  const header = document.createElement("tr");
  for (const text of ["", "Player", "Kills", "Deaths"]) {
    const cell = document.createElement("th");
    cell.textContent = text;
    header.append(cell);
  }
  box.replaceChildren(
    header,
    ...shown.map(({ p, place }) => {
      const row = document.createElement("tr");
      row.className =
        (p.id === self.id ? "you" : "") + (p.alive ? "" : " out");
      for (const text of [place, p.name, p.kills, p.deaths]) {
        const cell = document.createElement("td");
        cell.textContent = text;
        row.append(cell);
      }
      return row;
    }),
  );
}

const honors = [
  ["Sponge", "taken", "damage taken"],
  ["Light Treads", "peak", "units/s top driving speed"],
  ["No Geneva Convention Here", "dps", "damage/s"],
  ["Ultimate Abuser", "ultKills", "ultimate kills"],
  ["Red Cross", "healed", "HP restored"],
  ["Scrapper", "kills", "kills"],
];
const value = (player, key) => player.matchStats?.[key] ?? player[key] ?? 0;
function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
export function matchReport(box, players, self, finished) {
  const sorted = DuelKit.standings(players);
  const data = sorted.map(p => [p.id,p.name,p.team,p.kills,p.deaths,p.matchStats]);
  const stamp = JSON.stringify([self.id,finished,data]);
  if (stamp === box.dataset.stamp) return;
  box.dataset.stamp = stamp;
  const columns = [["Tank",null],["K","kills"],["D","deaths"],["Dealt","dealt"],["Taken","taken"],["DPS","dps"],["Heals","healed"],["Speed","peak"],["Ults","ultimates"],["Ult kills","ultKills"]];
  const table = document.createElement("table");
  const head = table.createTHead().insertRow();
  columns.forEach(([name]) => head.append(element("th",name)));
  const body = table.createTBody();
  for (const p of sorted) {
    const row = body.insertRow();
    row.className = p.id === self.id ? "self" : p.team === self.team ? "ally" : "rival";
    for (const [,key] of columns) row.insertCell().textContent = key ? value(p,key) : p.name + (p.id === self.id ? " · You" : "");
  }
  const scroll = document.createElement("div");
  scroll.className = "tableScroll"; scroll.append(table);
  box.replaceChildren(scroll);
  if (!finished) return;
  const cards = document.createElement("div");
  cards.className = "honors";
  const recognized = new Set();
  function card(title,names,detail) {
    const tile = document.createElement("article");
    tile.append(element("small",title),element("b",names.join(" / ")),element("span",detail));
    cards.append(tile);
  }
  for(const [name,key,unit] of honors) {
    const max = Math.max(0,...sorted.map(p=>value(p,key)));
    if (!max) continue;
    const leaders = sorted.filter(p=>value(p,key)===max);
    leaders.forEach(p=>recognized.add(p.id));
    card(name,leaders.map(p=>p.name),max+" "+unit);
  }
  const rest = sorted.filter(p=>!recognized.has(p.id));
  if (rest.length) card("Garbage Can on Wheels",rest.map(p=>p.name),"No category leads");
  box.append(cards);
}
