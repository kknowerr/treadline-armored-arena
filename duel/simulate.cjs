// Adapted from Kai's seeded combat simulator (PR #23).
const Kit = require("./loadouts.js");
const Combat = require("./combat.cjs");
const Bots = require("./bots.cjs");
const { parseArgs } = require("node:util");
const { fork, execFileSync } = require("node:child_process");
const fs = require("node:fs");

function options(args) {
  const { values: v } = parseArgs({ args, options: {
    duels: { type: "string", default: "100" }, seed: { type: "string", default: "20261213" },
    workers: { type: "string", default: "3" }, modes: { type: "string", default: "1v1,2v2" },
    "include-retired": { type: "boolean" }, write: { type: "boolean" },
  }});
  const duels = Number(v.duels), seed = Number(v.seed), workers = Number(v.workers);
  const modes = [...new Set(v.modes.split(","))];
  if (![duels, seed, workers].every(Number.isSafeInteger) || workers < 1 || workers > 3 ||
      duels < 1 || seed < 0 || seed > 0xffffffff || modes.some(m => !["1v1","2v2"].includes(m)))
    throw Error("Use positive --duels, unsigned 32-bit --seed, --workers 1–3 and --modes 1v1,2v2");
  if (v.write && !modes.includes("1v1")) throw Error("--write requires 1v1 data");
  const ids = Object.keys(Kit.classes).filter(id => v["include-retired"] || Kit.pickable(id));
  return { duels, seed, workers, modes, ids, write: !!v.write };
}

function random(initial) {
  let state = initial >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
function loadout(classId, credits, rng) {
  const p = { classId, items: [] };
  for (const id of shuffle(Object.keys(Kit.store), rng)) {
    if (Kit.restriction(p, id) || Kit.price(p, id) > credits) continue;
    credits -= Kit.price(p, id);
    const parent = Kit.parentItem(p, id);
    if (parent) p.items.splice(p.items.indexOf(parent), 1);
    p.items.push(id);
  }
  return p.items;
}

// Schedule before sharding. Each mirrored pair swaps sides with the same builds.
function* schedule({ ids, seed, duels, modes }) {
  const rng = random(seed);
  const pairs = ids.flatMap((a,i) => ids.slice(i+1).map(b => [a,b]));
  for (let i = 0; i < duels; i += 2) {
    const k = (i / 2) % pairs.length;
    if (!k) shuffle(pairs, rng);
    const tanks = pairs[k], fightSeed = Math.floor(rng() * 2 ** 32);
    const budget = [0,6,16,27][Math.floor(rng()*4)];
    const builds = tanks.map(id => loadout(id, budget, rng));
    const partner = ids[Math.floor(rng()*ids.length)];
    const buyer = Math.floor(rng()*2);
    const eligible = Object.keys(Kit.store).filter(id =>
      !Kit.restriction({classId:tanks[buyer],items:[]}, id));
    const item = eligible[Math.floor(rng()*eligible.length)];
    for (let side = 0; side < 2 && i+side < duels; side++) {
      const order = [side,1-side];
      yield { index:i+side, seed:fightSeed, tanks:order.map(j => tanks[j]),
        builds:order.map(j => builds[j]), buyer:buyer ^ side, item, partner, modes };
    }
  }
}

function fight(classes, builds, seed) {
  const originalClock = Date.now, originalRandom = Math.random;
  let now = 1000000000;
  Date.now = () => now;
  Math.random = random(seed);
  try {
    const teamSize = classes.length / 2;
    const players = classes.map((id,i) => {
      const p = Combat.makePlayer(null,id,i%2,Math.floor(i/2),teamSize,"yard");
      p.id = "seat-" + i;
      return p;
    });
    const room = { players:new Map(players.map(p => [p.id,p])), map:"yard",
      mode:"duel", started:true, teamSize, snapshotSeq:0 };
    Combat.resetRound(room,true);
    players.forEach((p,i) => {
      p.bot = true;
      p.botLevel = "hard";
      p.items = [...(builds[i] || [])];
      p.hp = p.maxHp = Kit.health(p);
    });
    for (let tick=0; room.phase==="fight" && tick<7200; tick++) {
      now = room.startsAt + Math.round(tick * 1000 / 60);
      Bots.step(room,now);
      Combat.tick(room,now);
    }
    return room.winner;
  } finally {
    Date.now = originalClock;
    Math.random = originalRandom;
  }
}

function trial(job, play = fight) {
  const { index, seed, tanks, builds, buyer, item, partner, modes } = job;
  const result = { index, tanks };
  if (modes.includes("1v1")) {
    result.duel = play(tanks, builds, seed);
    result.buyer = buyer;
    result.item = item;
    result.control = builds.every(b => !b.length) ? result.duel : play(tanks, [], seed);
    result.equipped = play(tanks, tanks.map((_,i) => i === buyer ? [item] : []), seed);
  }
  if (modes.includes("2v2")) result.team = play([...tanks, partner, partner], [], seed);
  return result;
}

function worker(config, slot) {
  return new Promise((resolve,reject) => {
    const child = fork(__filename, ["worker"], { stdio:["ignore","inherit","inherit","ipc"] });
    const results = [];
    child.on("error",reject);
    child.on("message",batch => results.push(...batch));
    child.on("close",code => code === 0 ? resolve(results) : reject(Error("Worker failed: "+code)));
    child.send({config,slot});
  });
}

async function main(config) {
  const batches = await Promise.all(Array.from({length:config.workers},(_,i) => worker(config,i)));
  const results = batches.flat().sort((a,b) => a.index-b.index);
  if (results.length !== config.duels || results.some((r,i) => i !== r.index)) throw Error("Incomplete results");
  const report = require("./summarize-sim.cjs")(results,config);
  if (config.write) {
    if (config.ids.some(id => report.tanks[id]?.duel == null)) throw Error("Increase --duels to cover the roster");
    const git = (...args) => execFileSync("git",args,{cwd:__dirname,encoding:"utf8"}).trim();
    // A shared source archive can be run without a Git checkout.
    if (fs.existsSync(__dirname+"/../.git")) {
      report.build = git("rev-parse","--short","HEAD");
      report.date = git("show","-s","--format=%cs","HEAD");
    } else {
      report.build = "local archive";
      report.date = new Date().toISOString().slice(0,10);
    }
    const path = __dirname + "/sim-data.json";
    fs.writeFileSync(path+"."+process.pid,JSON.stringify(report,null,1)+"\n");
    fs.renameSync(path+"."+process.pid,path);
  }
  console.log(JSON.stringify(report,null,1));
}
if (require.main === module) {
  if (process.send && process.argv[2] === "worker") {
    process.once("message",({config,slot}) => {
      require("node:os").setPriority(0,19);
      let batch = [];
      for (const job of schedule(config)) {
        if (job.index % config.workers !== slot) continue;
        batch.push(trial(job));
        if (batch.length === 100) { process.send(batch); batch = []; }
      }
      process.send(batch, () => process.disconnect());
    });
  } else main(options(process.argv.slice(2))).catch(err => { console.error(err); process.exitCode=1; });
}
module.exports = { options, schedule, trial };
