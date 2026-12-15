// Paired item comparison from Kai's PR #23. Count draws as half a win.
const score = (winner, side) => winner == null ? 0.5 : Number(winner === side);
function add(table, key, value) {
  const stat = table[key] ||= { total:0, n:0 };
  stat.n++;
  stat.total += value;
}
const percent = stat => stat ? Math.round(1000 * stat.total / stat.n) / 10 : null;
const rates = table => Object.entries(table).map(([id,s]) => [id,percent(s)]);
module.exports = function summarize(rows,{seed,modes}) {
  const raw = {}, items = {};
  for (const r of rows) {
    r.tanks.forEach((id,side) => {
      const t = raw[id] ||= {vs:{},items:{}};
      if ("team" in r) add(t,"team",score(r.team,side));
      if (!("duel" in r)) return;
      const win = score(r.duel,side);
      add(t,"duel",win);
      add(t.vs,r.tanks[1-side],win);
      if (r.buyer === side) {
        const delta = score(r.equipped,side) - score(r.control,side);
        add(t.items,r.item,delta);
        add(items,r.item,delta);
      }
    });
  }
  const tanks = {};
  for (const [id,t] of Object.entries(raw)) {
    const sorted = rates(t.items).sort((a,b) => b[1]-a[1]);
    tanks[id] = {duel:percent(t.duel), team:percent(t.team), vs:Object.fromEntries(rates(t.vs)),
      best:sorted.filter(x => x[1]>0).slice(0,5), worst:sorted.filter(x => x[1]<0).reverse().slice(0,5),
      samples:{duel:t.duel?.n || 0, team:t.team?.n || 0}};
  }
  return {seed,modes,duels:rows.length,
    note:"Hard bots on Yard. Mirrored 1v1 builds use 0, 6, 16 or 27 credits. 2v2 uses a shared partner without items. Timeouts count as half a win.",
    itemNote:"Paired change in win rate with just this item versus an empty loadout, using the same seed.",
    tanks, items:Object.fromEntries(rates(items).map(([id,delta]) => [id,{delta,pairs:items[id].n}]))};
};
