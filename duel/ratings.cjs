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
// Ranked results only count for a real contest between people. A match that
// ends before anyone wins a round, has a bot in it, or repeats the same
// pilots too often in a day closes without changing anyone's rating.
const repeatLimit = 3, repeatWindow = 24 * 60 * 60 * 1000;
const pairKey = room => [...room.players.values()].filter(p => !p.bot).map(p => p.pilotId).sort().join("|");
// Call before a leave or resignation ends a ranked match.
function markEarlyExit(room) {
  if (room.ranked && room.live && room.phase !== "finished" && ![...room.players.values()].some(p => p.wins > 0))
    room.unrated = "The match ended before the first round was decided, so it is unrated.";
}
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
  // Kept in memory: a restart forgets recent pairings, which only loosens the cap.
  const recentPairs = new Map();
  const recent = (key, now) => (recentPairs.get(key) || []).filter(t => now - t < repeatWindow);
  function unrated(room, now = Date.now()) {
    if ([...room.players.values()].some(p => p.bot)) return "Matches with bots are unrated.";
    if (room.unrated) return room.unrated;
    if (recent(pairKey(room), now).length >= repeatLimit)
      return "You've played these pilots " + repeatLimit + " times today, so this match is unrated.";
    return "";
  }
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
    const key = pairKey(room), now = Date.now();
    recentPairs.set(key, [...recent(key, now), now]);
    return pilots;
  }
  return {profile,settle,unrated};
}
module.exports = {open,delta,markEarlyExit,repeatLimit};
