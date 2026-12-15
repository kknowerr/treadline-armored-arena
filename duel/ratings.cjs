// Only the host can create or settle a rated match. No account secrets or
// connection tokens belong in this file or in a player's history.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const folder = process.env.TREADLINE_FRIENDS_FILE
  ? path.dirname(process.env.TREADLINE_FRIENDS_FILE)
  : path.join(require("node:os").homedir(), ".treadline");
const defaultFile = process.env.TREADLINE_RATINGS_FILE || path.join(folder, "ratings.json");
const initial = 1000;
const delta = (mine, theirs, win) =>
  Math.round(32 * (Number(win) - 1 / (1 + 10 ** ((theirs - mine) / 400))));

function open(file = defaultFile) {
  if (process.env.TREADLINE_FRIENDS_FILE && path.resolve(file) === path.resolve(process.env.TREADLINE_FRIENDS_FILE))
    throw Error("Choose separate files for friends and ratings");
  let profiles = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,"utf8")) : {};
  if (!profiles || typeof profiles !== "object" || Array.isArray(profiles) ||
      Object.values(profiles).some(p => !Number.isFinite(p?.elo) || !Array.isArray(p.history)))
    throw Error("Unrecognized ratings file");
  const profile = id => profiles[id] || {elo:initial,history:[]};
  function settle(room, reason) {
    if (!room.ranked || room.settled || room.phase !== "finished") return;
    const seats = [...room.players.values()];
    const pilots = seats.filter(p => !p.bot);
    if (!pilots.length || pilots.some(p => !p.pilotId) ||
        new Set(pilots.map(p => p.pilotId)).size !== pilots.length)
      throw Error("Invalid ranked roster");
    const average = team => {
      const side = seats.filter(p => p.team === team);
      if (!side.length) throw Error("Missing ranked team");
      return side.reduce((sum,p) => sum + (p.bot ? initial : profile(p.pilotId).elo),0)/side.length;
    };
    const change = delta(average(0),average(1),room.winner===0);
    const result = {id:randomUUID(),date:new Date().toISOString(),map:room.map,size:room.teamSize,reason};
    const next = {...profiles};
    for (const p of pilots) {
      const before = profile(p.pilotId), shift = p.team===0 ? change : -change;
      const entry = {...result,win:p.team===room.winner,delta:shift,elo:before.elo+shift,
        tank:p.classId,opponents:seats.filter(q => q.team!==p.team).map(q => q.classId),
        damage:Math.round(p.matchStats.dealt)};
      next[p.pilotId] = {elo:entry.elo,history:[entry,...before.history].slice(0,50)};
    }
    fs.mkdirSync(path.dirname(file),{recursive:true});
    const tmp = file+"."+result.id+".tmp";
    fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:"wx"});
    fs.renameSync(tmp,file);
    profiles=next;
    room.settled=true;
    return pilots;
  }
  return {profile,settle};
}
module.exports = {open,delta};
