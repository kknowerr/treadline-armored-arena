// Chat, pause and resign votes, and spectators. None of it changes combat
// except a passed vote, which pauses the room or ends the match.
const { randomUUID } = require("node:crypto");

const CHAT = { length: 140, burst: 5, window: 10000 };
// "time" is how long a vote stays open, "pause" the longest a pause lasts and
// "pauses" how many pauses each team may call in one match.
const VOTE = { time: 15000, retry: 20000, pause: 60000, pauses: 2 };
const SPECTATORS = 8;

const humans = (room) =>
  [...room.players.values()].filter((p) => !p.bot && p.ws?.readyState === 1);
const teams = (room) => [...new Set(humans(room).map((p) => p.team))];
const send = (ws, m) => {
  if (ws?.readyState === 1 && ws.bufferedAmount < 65536) ws.send(JSON.stringify(m));
};

// Removes control characters and trims a message to its limit.
function clean(text) {
  return typeof text === "string"
    ? text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").trim().slice(0, CHAT.length)
    : "";
}
// Team chat reaches only teammates. Spectators read and write the all-chat.
function chat(room, from, m, now = Date.now()) {
  const text = clean(m.text);
  if (!text) return;
  from.chatTimes = (from.chatTimes || []).filter((t) => now - t < CHAT.window);
  if (from.chatTimes.length >= CHAT.burst) return send(from.ws, { type: "chat", system: true, text: "Slow down a little." });
  from.chatTimes.push(now);
  const team = m.team === true && !from.spectator && room.mode !== "ffa" && room.teamSize > 1,
    message = {
      type: "chat",
      id: from.id,
      name: from.name,
      spectator: !!from.spectator,
      team,
      text,
    };
  for (const p of room.players.values())
    if (!p.bot && (!team || p.team === from.team)) send(p.ws, message);
  if (!team) for (const s of room.spectators || []) send(s.ws, message);
}

// Who decides a vote. A pause needs a majority of the people on every team, so
// one side can't stop the other. A resignation is up to the team that resigns.
function voters(room, vote) {
  const all = humans(room);
  return vote.kind === "resign" ? all.filter((p) => p.team === vote.team) : all;
}
function tally(room, vote) {
  const people = voters(room, vote);
  if (vote.kind === "resign") {
    const yes = people.filter((p) => vote.yes.has(p.id)).length;
    return { passed: yes * 2 > people.length, failed: (people.length - vote.no.size) * 2 <= people.length };
  }
  const sides = teams(room).map((team) => {
    const side = people.filter((p) => p.team === team),
      yes = side.filter((p) => vote.yes.has(p.id)).length,
      no = side.filter((p) => vote.no.has(p.id)).length;
    return { passed: yes * 2 > side.length, failed: (side.length - no) * 2 <= side.length };
  });
  return { passed: sides.every((s) => s.passed), failed: sides.some((s) => s.failed) };
}
function showVote(room, now) {
  const v = room.vote;
  room.voteView = v && {
    kind: v.kind,
    by: v.by,
    team: v.team,
    endsAt: v.endsAt,
    yes: [...v.yes],
    no: [...v.no],
    voters: voters(room, v).map((p) => p.id),
  };
  room.heldView = room.held && { until: room.held.until, by: room.held.by };
  void now;
}
function canStart(room, p, kind, now) {
  if (room.vote || !room.live || room.mode === "training") return "";
  if (kind === "resume") return room.held ? "ok" : "";
  if (room.held || room.phase === "finished") return "";
  // A team can resign between rounds too, but a pause is for the fight.
  if (kind === "resign" && room.mode === "ffa") return "";
  if (kind === "pause" && (room.phase !== "fight" || now < room.startsAt)) return "";
  if ((p.voteRetryAt || 0) > now) return "";
  if (kind === "pause") {
    room.pausesUsed ||= {};
    if ((room.pausesUsed[p.team] || 0) >= VOTE.pauses) return "";
  }
  return "ok";
}
// { type: "vote", kind } starts a vote, and { type: "vote", yes } answers one.
function vote(room, p, m, now, effects) {
  if (["pause", "resume", "resign"].includes(m.kind)) {
    if (!canStart(room, p, m.kind, now)) return;
    room.vote = { kind: m.kind, by: p.id, team: p.team, endsAt: now + VOTE.time, yes: new Set([p.id]), no: new Set() };
  } else if (room.vote && typeof m.yes === "boolean") {
    if (!voters(room, room.vote).includes(p)) return;
    room.vote.yes.delete(p.id);
    room.vote.no.delete(p.id);
    (m.yes ? room.vote.yes : room.vote.no).add(p.id);
  } else return;
  settle(room, now, effects);
}
// Closes a vote that has passed, failed or run out, and ends a pause on time.
function settle(room, now, effects) {
  const v = room.vote;
  if (v) {
    const { passed, failed } = tally(room, v);
    if (passed) {
      room.vote = null;
      if (v.kind === "pause") {
        room.pausesUsed[v.team] = (room.pausesUsed[v.team] || 0) + 1;
        room.held = { until: now + VOTE.pause, by: v.by };
        effects.paused(room, now);
      } else if (v.kind === "resume") {
        room.held = null;
        effects.resumed(room, now);
      } else effects.resigned(room, v.team);
      effects.notice(room, { kind: v.kind, passed: true });
    } else if (failed || now >= v.endsAt) {
      room.vote = null;
      // Whoever called a vote that failed waits before calling another.
      const by = room.players.get(v.by);
      if (by) by.voteRetryAt = now + VOTE.retry;
      effects.notice(room, { kind: v.kind, passed: false });
    }
  }
  if (room.held && now >= room.held.until) {
    room.held = null;
    effects.resumed(room, now);
  }
  showVote(room, now);
}

// Spectators see the match through one tank's eyes, so they can't tell either
// side what it can't see for itself.
function watch(room, ws, m) {
  if (room.mode === "training") return "Training rooms can't be watched.";
  // A spectator could follow the enemy's view and call out positions.
  if (room.ranked) return "Ranked matches can't be watched.";
  room.spectators ||= [];
  if (room.spectators.length >= SPECTATORS) return "This room already has " + SPECTATORS + " spectators.";
  const s = { id: "watch-" + randomUUID(), ws, name: clean(m.name).slice(0, 18) || "Spectator", spectator: true, follow: null };
  room.spectators.push(s);
  follow(room, s, 0);
  return s;
}
function follow(room, s, step) {
  const tanks = [...room.players.values()].sort((a, b) => a.team - b.team || a.lane - b.lane),
    alive = tanks.filter((p) => p.alive),
    list = alive.length ? alive : tanks;
  if (!list.length) return (s.follow = null);
  const at = list.findIndex((p) => p.id === s.follow);
  s.follow = list[(at < 0 ? 0 : at + step + list.length) % list.length].id;
}
function unwatch(room, ws) {
  room.spectators = (room.spectators || []).filter((s) => s.ws !== ws);
}

module.exports = { chat, vote, settle, watch, follow, unwatch, clean, VOTE, CHAT, SPECTATORS };
