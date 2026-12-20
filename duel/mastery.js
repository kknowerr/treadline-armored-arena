const materials = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Topaz"];
const colors = ["#e6a06b", "#ccd7e1", "#f1c25a", "#89d5bf", "#7ccaff", "#ff903a"];

export function fieldShield(rank) {
  const tier = Math.floor((rank - 1) / 5);
  const stripes = (rank - 1) % 5;
  const paths = [];
  for (let i = 0; i < stripes; i++)
    paths.push(`M26 ${51 + (4 - stripes) * 6 + i * 11}l24 9 24-9v5l-24 9-24-9Z`);
  return { label: materials[tier] + " " + rank, color: colors[tier], paths, stripes };
}

export function paintShield(node, rank, hint) {
  const {label, color, paths, stripes} = fieldShield(rank);
  node.title = label + " · " + hint;
  node.setAttribute("aria-label", node.title);
  node.style.color = color;
  const path = (d) => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("d", d);
    return el;
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 116");
  svg.setAttribute("fill", "currentColor");
  const frame = path("M17 5H83L92 14V89L50 112 8 89V14Z");
  frame.setAttribute("fill", "#15222f");
  frame.setAttribute("stroke", "currentColor");
  frame.setAttribute("stroke-width", "3.5");
  const star = path("M0 -21 6 -7 22 -6 10 4 14 20 0 11 -14 20 -10 4 -22 -6 -6 -7Z");
  star.setAttribute("transform", `translate(50 ${51 - stripes * 5}) scale(${1.24 - stripes * .102})`);
  svg.append(frame, star, ...paths.map(path));
  node.replaceChildren(svg);
  if (node.id === "infoShield") node.append(label);
}

// Five units per game. Each successive promotion costs one extra unit.
// Keep the remainder so fractional costs do not get rounded up every rank.
export function progress(games = 0) {
  let units = games * 5, rank = 1;
  while (rank < 30 && units >= rank + 4) {
    units -= rank + 4;
    rank++;
  }
  const remaining = Math.ceil((rank + 4 - units) / 5);
  const next = rank === 30 ? "Maximum mastery" :
    remaining + (remaining === 1 ? " game" : " games") + " to next rank";
  return { rank, hint: games + (games === 1 ? " match" : " matches") + " · " + next };
}
