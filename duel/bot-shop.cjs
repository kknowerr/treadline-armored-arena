// How bots spend credits and choose tanks between fights. Everything goes
// through shopAction, so they pay the same prices and follow the same rules.
const Kit = require("./loadouts.js");
const { shopAction } = require("./combat.cjs");

const pick = (list) => list[Math.floor(Math.random() * list.length)];
// What each tank wants, in order. Upgrades follow the item they replace.
const BUILDS = {
  soldier: ["sleeve", "belt", "plating", "seeking", "core", "feeder", "fortress"],
  tesla: ["belt", "fidelity", "feeder", "bulwarkPlate", "hydro", "plating"],
  enforcer: ["fidelity", "treads", "sprint", "plating", "bulwarkPlate", "smash", "fixer", "fortress"],
  flanker: ["treads", "belt", "hermes", "feeder", "saboflage", "turbine", "plating"],
  artillery: ["sleeve", "fidelity", "reserve", "core", "hydro", "fortress"],
  scout: ["sleeve", "smoke", "hesh", "core", "hydro", "treads"],
  gunner: ["fidelity", "belt", "plating", "gatling", "feeder", "draining", "core"],
  tracker: ["sleeve", "belt", "treads", "core", "smoke", "feeder", "hydro"],
  mountaineer: ["belt", "sleeve", "emp", "plating", "feeder", "core", "hydro"],
  hive: ["belt", "caliber", "plating", "hydro", "feeder", "core", "fortress"],
  flamer: ["fidelity", "treads", "sleeve", "plating", "draining", "bulwarkPlate", "core"],
  warden: ["belt", "plating", "hydro", "fortress", "feeder", "core", "fixer"],
  sapper: ["belt", "caliber", "plating", "feeder", "core", "fortress", "hydro"],
  lodestone: ["belt", "hydro", "plating", "feeder", "core", "fortress", "treads"],
  lancer: ["fidelity", "treads", "plating", "hydro", "draining", "bulwarkPlate", "core"],
  mirage: ["belt", "treads", "saboflage", "feeder", "caliber", "core", "plating"],
  juggernaut: ["fidelity", "plating", "treads", "bulwarkPlate", "belt", "fortress", "core"],
};
// Tanks that do well against each tank.
const COUNTERS = {
  soldier: ["tesla", "gunner", "artillery"],
  tesla: ["scout", "enforcer", "artillery"],
  enforcer: ["scout", "tesla", "gunner", "tracker"],
  flanker: ["gunner", "tesla", "enforcer", "mountaineer"],
  artillery: ["flanker", "scout", "enforcer"],
  scout: ["flanker", "enforcer", "soldier"],
  gunner: ["artillery", "scout", "tracker", "mountaineer"],
  tracker: ["flanker", "scout", "enforcer"],
  mountaineer: ["artillery", "tracker", "scout", "flamer"],
  hive: ["flanker", "scout", "artillery", "sapper"],
  flamer: ["enforcer", "flanker", "gunner", "hive"],
  warden: ["flamer", "scout", "tracker"],
  sapper: ["artillery", "tracker", "scout"],
  lodestone: ["artillery", "scout", "tracker"],
  lancer: ["mountaineer", "sapper", "flanker"],
  // Flames and Tripwires show a Mirage. Lodestone can't be moved.
  mirage: ["flamer", "sapper", "hive"],
  juggernaut: ["lodestone", "tracker", "scout"],
};
// swap: chance to change tanks once the current one keeps losing
// plan: whether it counters enemies and saves up for better items
const HABITS = {
  easy: { swap: 0.4, plan: false },
  normal: { swap: 0.65, plan: true },
  hard: { swap: 0.85, plan: true },
};
const threat = (p) => (p.kills || 0) * 200 + (p.matchStats?.dealt || 0);

// Counts how this tank is doing. Two poor results in a row make a bot doubt it,
// and now and then it just fancies a change.
function wantsSwap(r, p, { swap }) {
  const ffa = r.mode === "ffa",
    poor = ffa ? p.kills === (p.killsBefore || 0) : p.team !== r.winner;
  p.killsBefore = p.kills;
  p.poorRun = poor ? (p.poorRun || 0) + 1 : 0;
  return Math.random() < (p.poorRun >= 2 ? swap : 0.12);
}
function chooseTank(r, p, { plan }) {
  const tanks = [...r.players.values()],
    mates = tanks.filter((t) => t !== p && t.team === p.team).map((t) => t.classId),
    [worst] = tanks
      .filter((t) => t.team !== p.team)
      .sort((a, b) => threat(b) - threat(a)),
    fresh = (ids) => ids.filter((id) => Kit.pickable(id) && id !== p.classId && !mates.includes(id)),
    counters = plan && worst ? fresh(COUNTERS[worst.classId]) : [];
  return pick(counters.length ? counters : fresh(Kit.tankIds));
}
function wishlist(r, p, { plan }) {
  const foes = [...r.players.values()].filter((t) => t.team !== p.team),
    every = Object.keys(Kit.store).sort(
      (a, b) => Kit.store[a][1] - Kit.store[b][1] || Kit.store[a][2] - Kit.store[b][2],
    );
  // Easy bots buy whatever they come across.
  if (!plan) return every.sort(() => Math.random() - 0.5);
  const counter = [];
  if (foes.filter((t) => t.classId === "artillery").length * 2 > foes.length)
    counter.push("aps");
  if (foes.some((t) => Kit.armor(t) > 0.25)) counter.push("caliber", "apt");
  const [first, ...rest] = BUILDS[p.classId];
  return [...new Set([first, ...counter, ...rest, ...every])];
}
function buy(r, p, habits) {
  const income =
    r.mode === "ffa" ? Kit.demo.ffa.killPay : Kit.roundCredits((r.round || 1) + 1);
  for (const item of wishlist(r, p, habits)) {
    if (Kit.restriction(p, item)) continue;
    const price = Kit.price(p, item);
    // One more payday covers it, so it keeps its credits.
    if (habits.plan && price > p.credits && price <= p.credits + income && p.items.length >= 2)
      return;
    if (price <= p.credits) shopAction(r, p, { type: "buy", item, life:p.life, round: r.round });
  }
}
// Runs once each time the shop opens for a bot.
function shop(r, p) {
  const habits = HABITS[p.botLevel] || HABITS.normal;
  if (r.phase !== "finished") {
    if (!r.control && wantsSwap(r, p, habits)) {
      const classId = chooseTank(r, p, habits);
      if (classId) shopAction(r, p, { type: "tank", classId, round: r.round });
      p.poorRun = 0;
    }
    if (r.mode !== "random") buy(r, p, habits);
  } else {
    p.poorRun = p.killsBefore = 0;
    if (Math.random() < 0.5)
      shopAction(r, p, { type: "tank", classId: chooseTank(r, p, habits), round: r.round });
  }
  shopAction(r, p, { type: "ready", round: r.round });
}
module.exports = { shop };
