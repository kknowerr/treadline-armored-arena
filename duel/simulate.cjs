// A seeded, headless 1v1 simulation using the same bots and combat as the game.
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const Combat = require("./combat.cjs");
const Bots = require("./bots.cjs");
const { observeRound } = require("./combat-metrics.cjs");

const [repsArg = "16", seedArg = "20261213", shardArg = "0", shardsArg = "1"] = process.argv.slice(2);
const [reps, seed, shard, shards] = [repsArg, seedArg, shardArg, shardsArg].map(Number);
if (![reps, seed, shard, shards].every(Number.isSafeInteger) || reps < 2 || reps % 2 ||
    shard < 0 || shards < 1 || shard >= shards)
  throw new Error("Usage: node duel/simulate.cjs [even trials per pairing] [seed] [shard index] [shard count]");

const ids = Object.keys(Kit.classes);
const maps = Object.keys(arena.arenas);
const maxTicks = 60 * 120;
function random(initial) {
  let state = initial >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function fight(classes, map, seed, treatment) {
  const metrics = observeRound();
  const originalClock = Date.now, originalRandom = Math.random;
  let now = 1000000000;
  Date.now = () => now;
  Math.random = random(seed);
  try {
    const players = classes.map((id, side) => Combat.makePlayer(null, id, side, 0, 1, map));
    const room = {
      players: new Map(players.map((p) => [p.id, p])),
      map, mode: "duel", started: true, teamSize: 1, snapshotSeq: 0, metrics,
    };
    Combat.resetRound(room, true);
    for (const p of players) {
      p.bot = true;
      p.botLevel = "hard";
    }
    if (treatment) {
      const buyer = players[treatment.side];
      buyer.items.push(treatment.item);
      buyer.hp = buyer.maxHp = Kit.health(buyer);
    }
    let ticks = 0;
    for (; room.phase === "fight" && ticks < maxTicks; ticks++) {
      now = room.startsAt + Math.round(ticks * 1000 / 60);
      Bots.step(room, now);
      Combat.tick(room, now);
    }
    return {
      winner: room.winner,
      seconds: ticks / 60,
      seats: players.map((p) => ({
        tank: p.classId, retired: !Kit.pickable(p.classId), alive: p.alive,
        items: p.items, hp: p.hp, dealt: p.matchStats.dealt, healed: p.matchStats.healed,
        ...metrics.seat(p),
      })),
    };
  } finally {
    Date.now = originalClock;
    Math.random = originalRandom;
  }
}

let pair = 0;
for (let i = 0; i < ids.length; i++) {
  for (let j = i; j < ids.length; j++, pair++) {
    if (pair % shards !== shard) continue;
    for (let trial = 0; trial < reps; trial++) {
      const classes = trial % 2 ? [ids[j], ids[i]] : [ids[i], ids[j]];
      const map = maps[(pair + Math.floor(trial / 2)) % maps.length];
      const fightSeed = seed + pair * 10007 + Math.floor(trial / 2) * 4999;
      const control = fight(classes, map, fightSeed);
      const side = (trial + Math.floor(trial / 2)) % 2;
      const tank = { classId: classes[side], items: [] };
      const items = Object.keys(Kit.store).filter((id) => !Kit.restriction(tank, id) && !Kit.store[id][5]);
      const selectItem = random(fightSeed ^ (side + 194832));
      const treatment = { side, item: items[Math.floor(selectItem() * items.length)] };
      const equipped = fight(classes, map, fightSeed, treatment);
      console.log(JSON.stringify({ pair, trial, map, seed: fightSeed, control, treatment, equipped }));
    }
  }
}
