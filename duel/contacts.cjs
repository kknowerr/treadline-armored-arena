// Browser-held secret identifies a player across reconnects. Only the short public code is shared.
const { createHash } = require("node:crypto");
const fs = require("node:fs"),
  path = require("node:path");
const Kit = require("./loadouts.js");
const file =
  process.env.TREADLINE_FRIENDS_FILE ||
  path.join(__dirname, "..", ".treadline-friends.json");
// Ownership comes only from the saved pilot record. Never accept inventory
// or supporter status from a browser, including during account creation.
function appearance(p) {
  if (!p?.account) return {};
  const extra = Array.isArray(p.ownedPaints) ? p.ownedPaints : [];
  const ownedPaints = Object.keys(Kit.paints).filter(id =>
    id === "factory" || id === "frost" || extra.includes(id));
  return {
    supporter: p.supporter === true,
    ownedPaints,
    paint: ownedPaints.includes(p.paint) ? p.paint : "factory",
  };
}
const players = new Map(
  (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []).map(
    (p) => [
      p.id,
      { ...appearance(p), id: p.id, drills: p.drills || [], mastery: p.mastery || {}, account: p.account, verifier: p.verifier, friends: new Set(p.friends), requests: new Set(p.requests) },
    ],
  ),
);
function save() {
  const requestedBy = new Set(
    [...players.values()].flatMap((p) => [...p.requests]),
  );
  const data = [...players.values()]
    .filter((p) => p.account || p.friends.size || p.requests.size || requestedBy.has(p.id))
    .map((p) => ({
      id: p.id,
      ...appearance(p), account: p.account, verifier: p.verifier, drills: p.drills || [], mastery: p.mastery || {},
      friends: [...p.friends],
      requests: [...p.requests],
    }));
  try {
    fs.writeFileSync(file + ".tmp", JSON.stringify(data), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
    return true;
  } catch (e) {
    console.error("Could not save friends:", e.message);
  }
}

// A pilot holds at most this many requests, and each network can send only
// a few in a short time, so throwaway identities can't flood anyone.
const requestCap = 30;
const requestLimit = (() => {
  const seen = new Map(), limit = 10, window = 10 * 60000;
  return (key, now = Date.now()) => {
    const recent = (seen.get(key) || []).filter((t) => now - t < window);
    if (recent.length >= limit) return false;
    seen.set(key, [...recent, now]);
    if (seen.size > 5000) for (const [k, v] of seen) if (!v.some((t) => now - t < window)) seen.delete(k);
    return true;
  };
})();
const send = (p, m) => {
  if (p?.socket?.readyState === 1) p.socket.send(JSON.stringify(m));
};
function sync(p) {
  send(p, {
    type: "contacts",
    mastery: p.mastery || {},
    ...appearance(p),
    account: p.account,
    id: p.id,
    friends: [...p.friends].map((id) => ({
      id,
      account: players.get(id)?.account,
      online: players.get(id)?.socket?.readyState === 1,
    })),
    requests: [...p.requests],
    requestNames: Object.fromEntries([...p.requests].map(id => [id, players.get(id)?.account])),
  });
}
// Whether an invited friend would get a seat, perhaps a bot's.
function canJoin(room) {
  const seated = [...room.players.values()];
  if (room.training || room.ranked) return false;
  // Scrapyard friends join the blue crew, in an open seat or a bot's.
  if (room.mode === "scrapyard")
    return seated.filter((p) => p.team === 0 && !p.bot).length < room.teamSize;
  if (seated.some((p) => p.bot)) return true;
  return room.mode === "ffa"
    ? seated.length < Kit.ffaRules(room).seats
    : seated.length < 2 * room.teamSize;
}
function handle(ws, m, room) {
  // A private 128-bit key authenticates the account. The public friend code
  // is only its prefix after hashing. Never write the key into the roster.
  const reply = detail => ws.send(JSON.stringify({ type: "accountStatus", detail }));
  if (m.type === "equipPaint") {
    const p = ws.contact;
    if (!p?.account || p.socket !== ws || room) {
      reply("Sign in and return to the hangar to change paint.");
      return true;
    }
    if (!appearance(p).ownedPaints.includes(m.paint)) {
      reply("That paint is not in your collection.");
      return true;
    }
    const previous = p.paint;
    p.paint = m.paint;
    if (!save()) {
      p.paint = previous;
      reply("Could not save paint. Your previous finish is still equipped.");
    } else {
      sync(p);
      reply(Kit.paints[p.paint].name + " equipped.");
    }
    return true;
  }
  if (m.type === "accountRestore") {
    const digest = typeof m.key === "string" && /^[a-f0-9]{32}$/.test(m.key)
      ? createHash("sha256").update(m.key).digest("hex") : "";
    const found = players.get(digest.slice(0, 12));
    if (!room && found?.account && found.verifier === digest)
      ws.send(JSON.stringify({ type: "accountRestored" }));
    else reply(room ? "Leave your room first." : "That sign-in key was not recognized.");
    return true;
  }
  if (m.type === "accountCreate") {
    const p = ws.contact;
    if (!p || p.socket !== ws || room || p.account) {
      reply("Return to the hangar and reconnect before creating an account.");
      return true;
    }
    const name = typeof m.name === "string" ? m.name.trim() : "";
    if (!/^[a-zA-Z0-9_-]{3,16}$/.test(name)) {
      reply("Use 3–16 letters, digits, underscores or hyphens.");
      return true;
    }
    if ([...players.values()].some(q => q.account && skeleton(q.account) === skeleton(name))) {
      reply("That callsign is taken.");
      return true;
    }
    p.account = name;
    p.verifier = ws.identityHash;
    if (!save()) {
      delete p.account;
      delete p.verifier;
      reply("Unable to save the account. Try again later.");
    } else {
      sync(p);
      for (const id of p.friends) sync(players.get(id));
      reply("Account created. Save your private sign-in key in a password manager.");
    }
    return true;
  }
  if (m.type === "identify") {
    if (
      ws.contact ||
      typeof m.secret !== "string" ||
      !/^[a-f0-9]{32}$/.test(m.secret)
    )
      return true;
    ws.identityHash = createHash("sha256").update(m.secret).digest("hex");
    const id = ws.identityHash.slice(0, 12);
    let p = players.get(id);
    if (!p) {
      p = { id, friends: new Set(), requests: new Set() };
      players.set(id, p);
    }
    if (p.verifier && p.verifier !== ws.identityHash) return true;
    ws.contact = p;
    p.socket = ws;
    sync(p);
    for (const f of p.friends) sync(players.get(f));
    return true;
  }
  if (m.type === "friendRefresh") {
    if (ws.contact) sync(ws.contact);
    return true;
  }
  if (
    !["friendRequest", "friendAccept", "friendRemove", "friendInvite"].includes(
      m.type,
    )
  )
    return false;
  const p = ws.contact,
    q = players.get(String(m.id).trim().toLowerCase());
  const notice = detail => ws.send(JSON.stringify({type:"socialStatus", detail}));
  if (!p || p.socket !== ws) {
    notice("Use the most recently connected tab to manage friends.");
    return true;
  }
  if (!q || q === p) {
    notice("No player found for that code.");
    return true;
  }
  if (m.type === "friendInvite") {
    if (!p.friends.has(q.id)) notice("Only accepted friends can receive invites.");
    else if (!room) notice("Create or join a room before inviting a friend.");
    else if (!canJoin(room)) notice("This room is full or private.");
    else if (q.socket?.readyState !== 1) notice("That friend is offline.");
    else if ([...room.players.values()].some(other => other.ws?.contact === q))
      notice("That friend is already in this room.");
    else {
      send(q, {type:"friendInvite", id:p.id, account:p.account, code:room.code});
      notice("Invite sent to " + (q.account || q.id) + ".");
    }
    return true;
  }
  const before = [p,q].map(player => ({
    friends:new Set(player.friends), requests:new Set(player.requests),
  }));
  let detail;
  if (m.type === "friendRequest") {
    if (p.friends.has(q.id)) detail = "You are already friends.";
    else if (p.requests.has(q.id)) detail = "You already have a request from this pilot. Select Accept.";
    else if (q.requests.has(p.id)) detail = "Friend request already pending.";
    if (detail) {
      notice(detail);
      return true;
    }
    if (q.requests.size >= requestCap) {
      notice("This pilot has too many pending requests. Ask them to clear some.");
      return true;
    }
    if (!requestLimit(ws.address || p.id)) {
      notice("Too many friend requests. Wait a few minutes and try again.");
      return true;
    }
    q.requests.add(p.id);
    detail = "Friend request sent.";
  } else if (m.type === "friendAccept") {
    if (!p.requests.delete(q.id)) {
      notice("This request is no longer available.");
      return true;
    }
    q.requests.delete(p.id);
    p.friends.add(q.id);
    q.friends.add(p.id);
    detail = "Friend added.";
  } else {
    detail = p.friends.has(q.id) ? "Friend removed." : "Request dismissed.";
    p.friends.delete(q.id);
    q.friends.delete(p.id);
    p.requests.delete(q.id);
    q.requests.delete(p.id);
  }
  if (!save()) {
    Object.assign(p,before[0]);
    Object.assign(q,before[1]);
    notice("Could not save your friend list. Please try again.");
    return true;
  }
  notice(detail);
  sync(p);
  sync(q);
  return true;
}
function disconnect(ws) {
  const p = ws.contact;
  if (p?.socket !== ws) return;
  p.socket = null;
  for (const f of p.friends) sync(players.get(f));
}
// Letters from other scripts that look like Latin ones, so a guest can't pose
// as an account by swapping one in (Cyrillic "е" for "e", zero for "o").
const lookalikes = {
  "а":"a","в":"b","е":"e","ё":"e","к":"k","м":"m","н":"h","о":"o","р":"p","с":"c","т":"t","у":"y","х":"x",
  "і":"i","ї":"i","ј":"j","ѕ":"s","һ":"h","ԁ":"d","ӏ":"l","ԛ":"q","ԝ":"w",
  "α":"a","β":"b","ε":"e","η":"n","ι":"i","κ":"k","ν":"v","ο":"o","ρ":"p","τ":"t","υ":"u","χ":"x","ω":"w",
  "ı":"i","ł":"l","ø":"o","đ":"d","ß":"ss","0":"o","1":"l","i":"l","|":"l","5":"s","$":"s","@":"a",
};
function skeleton(name) {
  return [...String(name).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()]
    .map((c) => lookalikes[c] ?? c).join("").replace(/rn/g, "m").replace(/vv/g, "w")
    .replace(/[^a-z0-9]/g, "");
}
function callsign(ws, guest) {
  if (ws.contact?.account) return ws.contact.account;
  const shape = skeleton(guest);
  const taken = !!shape && [...players.values()].some(p => p.account && skeleton(p.account) === shape);
  return taken ? "Guest " + guest.slice(0, 10) : guest;
}
function completeDrill(ws, id) {
  const p = ws?.contact;
  if (!p?.account || !Kit.pickable(id)) return false;
  p.drills ||= [];
  if (p.drills.includes(id)) return true;
  p.drills.push(id);
  if (save()) return true;
  p.drills.pop();
  return false;
}
function outfit(ws, player) {
  const {paint, supporter} = appearance(ws.contact);
  player.paint = paint === "factory" ? undefined : paint;
  player.supporter = supporter || undefined;
}
// Keep participation off the player snapshot. One completed match awards
// one tank per pilot, even when the player swaps tanks between rounds.
const participation = new WeakMap();
function trackMastery(room, now) {
  if (room.training || room.mode === "training" || room.phase !== "fight" ||
      room.held || !room.started || now < room.startsAt) return;
  for (const player of room.players.values()) {
    const pilot = player.ws?.contact;
    if (!pilot || pilot.socket !== player.ws || player.bot || !player.alive ||
        player.rider || player.mule || !Kit.pickable(player.classId)) continue;
    let counts = participation.get(player);
    if (!counts || counts.pilot !== pilot) {
      counts = { pilot, ticks: new Map() };
      participation.set(player, counts);
    }
    const id = player.classId;
    counts.ticks.set(id, (counts.ticks.get(id) || 0) + 1);
  }
}
function finishMastery(room) {
  if (room.phase !== "finished" && room.control?.stage !== "result") return;
  let dirty = false;
  for (const player of room.players.values()) {
    const counts = participation.get(player);
    if (!counts) continue;
    participation.delete(player);
    const {pilot, ticks} = counts;
    const [id] = [...ticks].sort((a,b) => b[1] - a[1])[0];
    pilot.mastery ||= {};
    pilot.mastery[id] = (pilot.mastery[id] || 0) + 1;
    send(pilot, {type: "mastery", mastery: pilot.mastery});
    if (pilot.account) dirty = true;
  }
  if (dirty) save();
}
module.exports = { trackMastery, finishMastery, outfit, handle, disconnect, callsign, completeDrill, skeleton };
