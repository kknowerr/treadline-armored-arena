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
