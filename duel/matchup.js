// Shows who is in the room and the tank each player picked.
import { portrait } from "./tank-select.js";

const title = (id) => id[0].toUpperCase() + id.slice(1);
function card(player, isLocal) {
  const box = document.createElement("div"),
    name = document.createElement("b"),
    tank = document.createElement("span"),
    traits = document.createElement("small");
  box.className = "seat " + (isLocal ? "ally" : "foe");
  if (player) {
    const art = document.createElement("canvas");
    art.width = 330;
    art.height = 420;
    portrait(art, player.classId, isLocal);
    box.append(art);
    name.textContent = player.name;
    tank.textContent = title(player.classId);
    traits.textContent = DuelKit.classes[player.classId].traits.join(" · ");
  } else {
    box.classList.add("empty");
    name.textContent = "Open seat";
    tank.textContent = "Waiting for a player";
  }
  box.append(name, tank, traits);
  return box;
}
export function showMatchup(box, players, selfId, size) {
  const self = players.find((p) => p.id === selfId),
    ours = [self, ...players.filter((p) => p !== self && p.team === self.team)],
    theirs = players.filter((p) => p.team !== self.team);
  const stamp = JSON.stringify([
    size,
    ...[ours, theirs].map((team) => team.map((p) => [p.name, p.classId])),
  ]);
  if (box.dataset.stamp === stamp) return;
  box.dataset.stamp = stamp;
  const versus = document.createElement("i");
  versus.textContent = "VS";
  const side = (team, isLocal) => {
    const column = document.createElement("div");
    column.className = "side";
    for (let i = 0; i < size; i++) column.append(card(team[i], isLocal));
    return column;
  };
  box.classList.toggle("teams", size > 1);
  box.replaceChildren(side(ours, true), versus, side(theirs, false));
}
