// Shows who is in the room and the tank each player picked.
import { portrait } from "./tank-select.js";

const title = (id) => id[0].toUpperCase() + id.slice(1);
// "seats" adds the host's bot buttons: { add(team), remove(id) }.
function button(text, onclick) {
  const b = document.createElement("button");
  b.textContent = text;
  b.onclick = onclick;
  return b;
}
function card(player, isLocal, seats, team, level) {
  const box = document.createElement("div"),
    name = document.createElement("b"),
    tank = document.createElement("span"),
    traits = document.createElement("small");
  box.className = "seat " + (isLocal ? "ally" : "foe");
  if (player) {
    const art = document.createElement("canvas");
    art.width = 330;
    art.height = 420;
    if (!player.choosing) portrait(art, player.classId, isLocal, player.paint);
    else box.classList.add("choosing");
    box.append(art);
    name.textContent = player.name;
    tank.textContent =
      player.choosing ? "Choosing…" : title(player.classId) + (player.bot && level ? " · " + title(level) + " bot" : "");
    traits.textContent = player.choosing ? "" : DuelKit.classes[player.classId].traits.join(" · ");
  } else {
    box.classList.add("empty");
    name.textContent = "Open seat";
    tank.textContent = "Waiting for a player";
  }
  box.append(name, tank, traits);
  if (seats && player?.bot)
    box.append(button("Remove", () => seats.remove(player.id)));
  if (seats && !player) box.append(button("Add bot", () => seats.add(team)));
  return box;
}
export function showMatchup(box, players, selfId, size, seats, level) {
  const self = players.find((p) => p.id === selfId),
    ours = [self, ...players.filter((p) => p !== self && p.team === self.team)],
    theirs = players.filter((p) => p.team !== self.team);
  const stamp = JSON.stringify([
    selfId, size,
    !!seats,
    level,
    ...[ours, theirs].map((team) => team.map((p) => [p.id, p.name, p.classId, p.choosing, p.bot, p.paint])),
  ]);
  if (box.dataset.stamp === stamp) return;
  box.dataset.stamp = stamp;
  const versus = document.createElement("i");
  versus.textContent = "VS";
  const side = (team, isLocal) => {
    const number = isLocal ? self.team : 1 - self.team;
    const column = document.createElement("div");
    column.className = "side";
    for (let i = 0; i < size; i++) column.append(card(team[i], isLocal, seats, number, level));
    return column;
  };
  box.classList.remove("everyone");
  box.classList.toggle("teams", size > 1);
  box.replaceChildren(side(ours, true), versus, side(theirs, false));
}
// Free-for-all's waiting room: everyone who is in, then the next open seat.
export function showLineup(box, players, selfId, size, seats, level) {
  const stamp = JSON.stringify([
    "ffa",
    !!seats,
    level,
    ...players.map((p) => [p.id, p.name, p.classId, p.choosing, p.bot, p.paint]),
  ]);
  if (box.dataset.stamp === stamp) return;
  box.dataset.stamp = stamp;
  box.classList.add("teams", "everyone");
  const side = document.createElement("div");
  side.className = "side";
  side.append(...players.map((p) => card(p, p.id === selfId, seats, p.team, level)));
  if (players.length < size) side.append(card(null, false, seats));
  box.replaceChildren(side);
}
