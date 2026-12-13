// Aggregate one or more JSONL shards from simulate.cjs.
const fs = require("node:fs");
const Kit = require("./loadouts.js");
const trials = process.argv.slice(2).flatMap((file) =>
  fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line)),
);
if (!trials.length) throw new Error("Provide one or more completed simulation shards");
if (new Set(trials.map(({ pair, trial }) => pair + ":" + trial)).size !== trials.length)
  throw new Error("Duplicate trial IDs");

const add = (map, key, create) => {
  if (!map.has(key)) map.set(key, create());
  return map.get(key);
};
const result = (round, side) => round.winner == null ? 0 : Number(round.winner === side);
const percent = (ratio) => (ratio * 100).toFixed(1);
function summarize(rows) {
  const tanks = new Map(), items = new Map();
  let timeouts = 0, equippedTimeouts = 0;
  for (const { control, equipped, treatment } of rows) {
    if (control.winner == null) timeouts++;
    if (equipped.winner == null) equippedTimeouts++;
    const { side, item } = treatment;
    const delta = result(equipped, side) - result(control, side);
    const effect = add(items, item, () => ({ count: 0, controlWins: 0, equippedWins: 0, gained: 0, lost: 0 }));
    effect.count++;
    effect.controlWins += result(control, side);
    effect.equippedWins += result(equipped, side);
    effect.gained += Number(delta > 0);
    effect.lost += Number(delta < 0);
    for (const [side, p] of control.seats.entries()) {
      const opponent = control.seats[1 - side].tank;
      const row = add(tanks, p.tank, () => ({
        rounds: 0, wins: 0, deaths: [], damage: {}, accuracy: {}, opponents: new Map(),
      }));
      const won = result(control, side);
      row.rounds++;
      row.wins += won;
      if (!p.alive) row.deaths.push(control.seconds);
      const matchup = add(row.opponents, opponent, () => ({ rounds: 0, wins: 0, seconds: 0, dealt: 0 }));
      matchup.rounds++;
      matchup.wins += won;
      matchup.seconds += control.seconds;
      matchup.dealt += p.dealt;
      for (const [source, amount] of Object.entries(p.damage))
        row.damage[source] = (row.damage[source] || 0) + amount;
      for (const [source, { fired, hit }] of Object.entries(p.accuracy)) {
        const metric = row.accuracy[source] ||= { fired: 0, hit: 0 };
        metric.fired += fired;
        metric.hit += hit;
      }
    }
  }
  return {
    pairs: rows.length, timeouts, equippedTimeouts,
    tanks: Object.fromEntries([...tanks].map(([id, row]) => {
      row.deaths.sort((a, b) => a - b);
      const k = Math.floor(row.deaths.length / 2);
      const medianDeathSeconds = row.deaths.length
        ? (row.deaths[k] + row.deaths[Math.floor((row.deaths.length - 1) / 2)]) / 2 : null;
      const { deaths, opponents, ...metrics } = row;
      return [id, { ...metrics, deaths: deaths.length, medianDeathSeconds, opponents: Object.fromEntries(opponents) }];
    })),
    items: Object.fromEntries(items),
  };
}

const playable = summarize(trials.filter(({ control }) => control.seats.every((p) => !p.retired)));
const all = summarize(trials);
if (process.env.SIM_JSON === "1") {
  console.log(JSON.stringify({ all, playable }, null, 2));
} else {
  console.log(`${all.pairs} paired trials, ${all.timeouts} control / ${all.equippedTimeouts} equipped timeouts`);
  console.log("Active roster only, including mirrors");
  for (const [id, p] of Object.entries(playable.tanks)) {
    const { fired, hit } = p.accuracy.primary || {};
    const weak = Object.entries(p.opponents).filter(([o]) => o !== id)
      .sort((a, b) => a[1].wins / a[1].rounds - b[1].wins / b[1].rounds)
      .slice(0, 3).map(([o, v]) => `${o} ${v.wins}/${v.rounds}`).join(", ");
    const damage = Object.entries(p.damage).filter(([source]) => source !== "primary")
      .sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([source, amount]) => `${source} ${(amount / p.rounds).toFixed(1)}`).join(", ");
    console.log(id, `${p.wins}/${p.rounds} wins`, fired ? `${percent(hit / fired)}% primary` : "no primary",
      p.medianDeathSeconds?.toFixed(1) ?? "—", "|", weak, "|", damage);
  }
  for (const [id, item] of Object.entries(playable.items).sort((a, b) =>
    (b[1].gained - b[1].lost) / b[1].count - (a[1].gained - a[1].lost) / a[1].count))
    console.log(Kit.store[id][0], percent((item.gained - item.lost) / item.count), "pp", JSON.stringify(item));
}
