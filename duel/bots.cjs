// Computer players for empty seats. A bot is an ordinary tank that sends the
// same inputs a browser would. It only knows what it can see, reacts late and
// aims imperfectly, so it plays by the rules people do.
const arena = require("./map.js");
const Kit = require("./loadouts.js");
const { makePlayer, action } = require("./combat.cjs");
const { shop } = require("./bot-shop.cjs");
const { unseen, blitzTarget } = require("./motion.js");
const { enemies } = require("./ballistics.cjs");
const Hive = require("./hive.cjs");
const Lodestone = require("./lodestone.cjs");

const SIGHT = 1000, // about what fits on a screen
  SHIMMER = 350,
  CELL = 50;
// Difficulty changes only how well a bot plays. Every level has the same tanks,
// damage, credits and view of the arena.
const LEVELS = {
  // reaction: ms before it answers a tank it has just seen
  // think: ms between decisions
  // turn: how far it can swing its aim, in radians per step
  // sway: aim error while tracking, and the extra when it has just seen you
  // lead: how much of your movement it allows for when it shoots
  // dodge, kit: chance to dash a missile, and to use an ability each decision
  // misjudge: how far off its guess of your movement can be, as a share of it
  // jink: chance to change direction when it sees a round coming at it
  easy: { reaction: 800, think: 240, turn: 0.06, sway: [0.2, 0.16], lead: 0.4, dodge: 0.1, kit: 0.3 },
  normal: { reaction: 380, think: 120, turn: 0.14, sway: [0.11, 0.08], lead: 1, dodge: 0.5, kit: 0.6 },
  hard: { reaction: 200, think: 70, turn: 0.22, sway: [0.045, 0.05], lead: 1, dodge: 0.9, kit: 0.95, misjudge: 0.3, jink: 0.35 },
};
const skill = (p) => LEVELS[p.botLevel] || LEVELS.normal;
const NAMES = ["Rusty", "Bolt", "Diesel", "Sprocket", "Gasket", "Turret", "Rivet", "Clutch",
  "Piston", "Torque", "Ratchet", "Flint", "Cinder", "Axle", "Grommet", "Lugnut",
  "Spanner", "Ballast", "Tinder", "Crank", "Welder", "Hatch", "Socket", "Brick"];
// How far from its target each tank likes to fight.
const RANGE = {
  soldier: 360,
  tesla: 400,
  enforcer: 130,
  flanker: 210,
  artillery: 560,
  scout: 620,
  gunner: 430,
  tracker: 720,
  mountaineer: 420,
  hive: 480,
  flamer: 110,
  warden: 150,
  sapper: 290,
  lodestone: 300,
  lancer: 430,
  mirage: 170,
  // Juggernaut drives into its target.
  juggernaut: 0,
};
// Tanks that shoot cover out of the way when someone hides behind it.
const BREAKERS = ["artillery", "enforcer", "soldier"];
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const open = (a, b) => !arena.hit(a.x, a.y, b.x, b.y);
const breakable = (r, a, b) => {
  const block = arena.hit(a.x, a.y, b.x, b.y)?.block;
  if (!arena.isRock(block)) return block !== undefined;
  return r.rocks?.some(k => "r" + k.id === block && k.owner !== a.id && k.team !== a.team);
};

function makeBot(r, team) {
  const bots = [...r.players.values()].filter((p) => p.bot),
    unused = (all, key) => {
      const left = all.filter((v) => !bots.some((b) => b[key] === v));
      return pick(left.length ? left : all);
    },
    bot = makePlayer(null, unused(Kit.tankIds, "classId"), team);
  bot.bot = true;
  bot.botLevel = r.botLevel;
  // Every bot in a room gets its own callsign, even in a full 16-tank room.
  const names = NAMES.map((n) => "Bot " + n), free = names.filter((n) => !bots.some((b) => b.name === n));
  bot.name = free.length ? pick(free) : "Bot " + pick(NAMES) + " " + (bots.length + 1);
  return bot;
}

// --- Finding a way around cover ---
// Whether a hull fits all the way along a straight line.
function drivable(a, b) {
  const steps = Math.ceil(gap(a, b) / 20);
  for (let i = 1; i <= steps; i++)
    if (!arena.clear(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 32, a.id))
      return false;
  return true;
}
// Which walls can block each cell of a map, worked out once.
const grids = new Map();
function gridOf() {
  if (!grids.has(arena.name)) {
    const { x, y, w, h } = arena.bounds,
      cols = Math.floor(w / CELL),
      rows = Math.floor(h / CELL),
      at = (i) => ({
        x: x + ((i % cols) + 0.5) * CELL,
        y: y + (Math.floor(i / cols) + 0.5) * CELL,
      }),
      blockers = Array.from({ length: cols * rows }, (_, i) => {
        const c = at(i);
        return arena.inside(c.x, c.y, 32)
          ? arena.shapes
              .map((s) => s.cover)
              .filter(
                ({ x, y, w, h }) =>
                  c.x > x - 32 && c.x < x + w + 32 && c.y > y - 32 && c.y < y + h + 32,
              )
              .map(({ id }) => id)
          : null;
      });
    grids.set(arena.name, { cols, rows, at, blockers, x, y });
  }
  return grids.get(arena.name);
}
// The next point to drive to on a short route to the goal.
function waypoint(from, goal) {
  if (drivable(from, goal)) return goal;
  const { cols, rows, at, blockers, x, y } = gridOf();
  // Keep the cached terrain grid. Only recheck cells near live deployables,
  // using the same owner exemption as player movement.
  const dynamic = new Set();
  for (const [left, top, width, height, , , owner] of arena.groups) {
    if (!owner || owner === from.id) continue;
    const right = Math.min(cols - 1, Math.floor((left + width + 32 - x) / CELL));
    const bottom = Math.min(rows - 1, Math.floor((top + height + 32 - y) / CELL));
    for (let j = Math.max(0, Math.floor((top - 32 - y) / CELL)); j <= bottom; j++)
      for (let i = Math.max(0, Math.floor((left - 32 - x) / CELL)); i <= right; i++)
        dynamic.add(j * cols + i);
  }
  const free = (i) => {
    if (!blockers[i]) return false;
    if (arena.name !== "switchyard" && !dynamic.has(i) && !blockers[i].length) return true;
    if (blockers[i].some(id => !arena.shapes[id].gone)) return false;
    const point = at(i);
    return arena.clear(point.x, point.y, 32, from.id);
  };
  const cell = (p) => {
    const cx = Math.max(0, Math.min(cols - 1, Math.floor((p.x - x) / CELL))),
      cy = Math.max(0, Math.min(rows - 1, Math.floor((p.y - y) / CELL)));
    let best = -1;
    for (let j = Math.max(0, cy - 2); j <= Math.min(rows - 1, cy + 2); j++)
      for (let i = Math.max(0, cx - 2); i <= Math.min(cols - 1, cx + 2); i++) {
        const c = j * cols + i;
        if (free(c) && (best < 0 || gap(at(c), p) < gap(at(best), p))) best = c;
      }
    return best;
  };
  // Searching from the goal leaves each cell pointing one step closer to it.
  const start = cell(from),
    end = cell(goal);
  if (start < 0 || end < 0) return goal;
  const next = new Int32Array(cols * rows).fill(-1),
    queue = [end];
  next[end] = end;
  for (let k = 0; k < queue.length && next[start] < 0; k++) {
    const c = queue[k],
      cx = c % cols;
    for (const [n, ok] of [
      [c - 1, cx > 0],
      [c + 1, cx < cols - 1],
      [c - cols, c >= cols],
      [c + cols, c < cols * (rows - 1)],
    ])
      if (ok && next[n] < 0 && free(n)) {
        next[n] = c;
        queue.push(n);
      }
  }
  if (next[start] < 0) return goal;
  // Cut corners to the farthest step it can drive straight to.
  let best = at(start);
  for (let c = start, i = 0; i < 40; i++) {
    c = next[c];
    if (!drivable(from, at(c))) break;
    best = at(c);
    if (c === end) break;
  }
  return best;
}
function openPoint() {
  const { x, y, w, h } = arena.bounds;
  for (let i = 0; i < 50; i++) {
    const spot = { x: x + Math.random() * w, y: y + Math.random() * h };
    if (arena.clear(spot.x, spot.y, 40)) return spot;
  }
  return { x: 2500, y: 2500 };
}

// --- Deciding what to do ---
function newMind(p, now) {
  return {
    life: p.life,
    thinkAt: now + Math.random() * skill(p).think,
    strafe: Math.random() < 0.5 ? -1 : 1,
    strafeUntil: 0,
    wobble: Math.random() * 6,
    seen: null, // where it last saw someone
    patrol: null,
    target: null,
    noticed: 0,
    hp: p.hp,
    hurtAt: 0,
    tracks: new Map(),
    dodged: new Set(),
    jinked: new Set(),
    misjudge: 1,
    misjudgeUntil: 0,
    dash: undefined,
    x: p.x,
    y: p.y,
    stuck: 0,
  };
}
// Follows how each visible enemy is moving, so shots can lead it.
function watch(r, p, mind, now) {
  // A Mirage's Decoy looks like the tank itself, so bots fall for it too.
  // A shimmering Mirage is only noticed up close.
  const visible = [...enemies(r, p), ...(r.decoys || []).filter((d) => d.team !== p.team)].filter(
    (t) => t.alive && gap(t, p) < (t.fadeUntil > now ? SHIMMER : SIGHT) && !unseen(t, p, r.fields, now),
  );
  // Once sight is lost, only use the last visible sample and its velocity.
  // Check the entrance to the bush, never the hidden tank's position.
  if (mind.target && !visible.includes(mind.target)) {
    const track = mind.tracks.get(mind.target.id);
    if (track) {
      mind.seen = { x: track.x, y: track.y };
      const speed = Math.hypot(track.vx, track.vy);
      if (speed) {
        const entrance = { x: track.x + CELL * track.vx / speed, y: track.y + CELL * track.vy / speed };
        if (arena.hidden(entrance, p) && arena.clear(entrance.x, entrance.y, 32, p.id))
          mind.seen = { ...entrance, bush: true };
      }
    }
  }
  for (const id of mind.tracks.keys())
    if (!visible.some((t) => t.id === id)) mind.tracks.delete(id);
  for (const t of visible) {
    const track = mind.tracks.get(t.id);
    if (!track) {
      mind.tracks.set(t.id, { x: t.x, y: t.y, vx: 0, vy: 0 });
      continue;
    }
    for (const [pos, v] of [["x", "vx"], ["y", "vy"]]) {
      const speed = Math.max(-500, Math.min(500, (t[pos] - track[pos]) * 60));
      track[v] += (speed - track[v]) * 0.12;
      track[pos] = t[pos];
    }
  }
  return visible;
}
const lead = (mind, t, seconds) => {
  const { vx = 0, vy = 0 } = mind.tracks.get(t.id) || {};
  return { x: t.x + vx * seconds, y: t.y + vy * seconds };
};
function chooseTarget(p, mind, visible, now) {
  const cost = (t) =>
    gap(p, t) +
    250 * (t.hp / t.maxHp) +
    (open(p, t) ? 0 : 350) +
    (t.spawnProtectedUntil > now ? 600 : 0) -
    (t === mind.target ? 150 : 0) - (p.task && gap(t,p.task)<230 ? 240 : 0);
  const target = [...visible].sort((a, b) => cost(a) - cost(b))[0] || null;
  if (target && target !== mind.target) mind.noticed = now;
  mind.target = target;
  if (target) mind.seen = { x: target.x, y: target.y };
}
// Somewhere dangerous that a player could see too.
function hazard(r, p, now) {
  return r.fields.find((f) => {
    const foe = r.players.get(f.owner)?.team !== p.team;
    return (
      foe &&
      gap(f, p) < f.radius + 45 &&
      (f.mode === "orbital" ||
        f.mode === "electric" ||
        (f.mode === "oil" && f.burning) ||
        (f.mode === "charge" && f.boomAt && f.stuck !== p.id) ||
        (f.mode === "mine" && now - f.born < Kit.demo.conceal.shown))
    );
  });
}
function steer(r, p, mind, now) {
  const { target } = mind,
    storm = r.control || r.mode === "ffa" ? null : Kit.storm(r.startsAt, now);
  const danger = hazard(r, p, now);
  if (danger) return toward(danger, p);
  if (storm && Math.hypot(p.x - storm.x, p.y - storm.y) > storm.r - 60)
    return toward(p, waypoint(p, storm));
  if (now > mind.strafeUntil || mind.stuck > 12) {
    mind.strafe *= mind.stuck > 12 || Math.random() < 0.6 ? -1 : 1;
    mind.strafeUntil = now + 500 + Math.random() * 1100;
    mind.stuck = 0;
  }
  if (target && open(p, target)) {
    const d = gap(p, target),
      weak = p.hp < p.maxHp * 0.3 && target.hp > p.hp && p.classId !== "enforcer",
      ideal = RANGE[p.classId] + (weak ? 250 : 0),
      pull = Math.max(-1, Math.min(1, (d - ideal) / 120)),
      // A Juggernaut drives to where its target is going.
      a = p.classId === "juggernaut" ? toward(p, lead(mind, target, Math.min(0.8, d / 400))) : toward(p, target),
      side =
        p.classId === "juggernaut" ? 0 : ["enforcer", "flamer", "mirage"].includes(p.classId) && d > 200 ? 0.35 : 0.85;
    const heading = Math.atan2(
      Math.sin(a) * pull + Math.cos(a) * mind.strafe * side,
      Math.cos(a) * pull - Math.sin(a) * mind.strafe * side,
    );
    // At comfortable range, strafe into concealment or turn back into it
    // before crossing the edge. Never trade away a clear shot or a dodge.
    const step = angle => ({ x: p.x + Math.cos(angle) * CELL, y: p.y + Math.sin(angle) * CELL });
    const ahead = step(heading);
    if (Math.abs(pull) < 1 && !arena.hidden(ahead, target)) {
      const reverse = 2 * a - heading, other = step(reverse);
      if (arena.hidden(other, target) && open(other, target) && drivable(p, other)) {
        mind.strafe *= -1;
        return reverse;
      }
    }
    if (arena.clear(ahead.x, ahead.y, 32, p.id)) return heading;
    mind.strafeUntil = 0;
    if (pull > 0.2) return toward(p, waypoint(p, target));
    return heading;
  }
  // Nobody to fight: go where someone last was, then look around.
  if (mind.seen && gap(p, mind.seen) < (mind.seen.bush ? CELL : 90)) mind.seen = null;
  if (!mind.patrol || gap(p, mind.patrol) < 90 || mind.stuck > 12)
    mind.patrol =
      r.mode !== "ffa" && !mind.patrol
        ? { x: 5000 - p.spawnX, y: p.spawnY }
        : openPoint();
  // A hurt Mountaineer uses its screen to disengage instead of instantly
  // vaulting back into the line of fire.
  if (target && p.classId === "mountaineer" && p.hp < p.maxHp * 0.45) {
    const block = arena.hit(p.x, p.y, target.x, target.y)?.block;
    if (r.rocks?.some(k => k.owner === p.id && "r" + k.id === block)) {
      const away = toward(target, p);
      if (arena.clear(p.x + CELL * Math.cos(away), p.y + CELL * Math.sin(away), 32, p.id))
        return away;
    }
  }
  const goal = target || mind.seen || mind.patrol;
  return toward(p, waypoint(p, goal));
}
const ready = (p, key, now) => (p.cooldowns[key] || 0) <= now;
function dodge(r, p, mind, now) {
  if (!ready(p, "dash", now)) return;
  for (const m of r.missiles) {
    if (r.players.get(m.owner)?.team === p.team || mind.dodged.has(m.id)) continue;
    const d = gap(m, p);
    if (d > m.speed * 0.3 || Math.cos(toward(m, p) - m.angle) < 0.8) continue;
    mind.dodged.add(m.id);
    if (Math.random() < skill(p).dodge) mind.dash = m.angle + (Math.PI / 2) * mind.strafe;
    return;
  }
}
// A player who sees a round coming often swerves the other way.
function jink(r, p, mind, now) {
  const chance = skill(p).jink || 0;
  if (!chance) return;
  for (const b of r.bullets) {
    if (mind.jinked.has(b.id) || r.players.get(b.owner)?.team === p.team) continue;
    const speed = Math.hypot(b.vx, b.vy),
      d = gap(b, p);
    if (!speed || d > speed * 0.45 || d < 60 || Math.cos(toward(b, p) - b.angle) < 0.97) continue;
    mind.jinked.add(b.id);
    if (mind.jinked.size > 200) mind.jinked.clear();
    if (Math.random() < chance) {
      mind.strafe *= -1;
      mind.strafeUntil = now + 400 + Math.random() * 600;
    }
    return;
  }
}
// Mines drop at the hull. Cover remembered bush entrances and narrow
// crossings when passing through them, without consulting hidden enemies.
function mineSite(r, p, entrance) {
  const reach = Kit.demo.mine.trigger;
  if (r.fields.some(f => f.mode === "mine" && f.owner === p.id && gap(f,p) < 2 * reach)) return false;
  if (entrance?.bush && gap(p,entrance) <= reach) return true;
  const blocked = (x,y) => !arena.clear(p.x+x, p.y+y, 30, p.id);
  for (const [x,y] of [[reach,0],[0,reach]]) {
    if (blocked(x,y) && blocked(-x,-y) && !blocked(-y,x) && !blocked(y,-x)) return true;
  }
  return false;
}
// Abilities and items. "use" sends the same message a key press would.
function useKit(r, p, mind, now, aim) {
  const t = mind.target,
    d = t ? gap(p, t) : Infinity,
    clear = t && open(p, t) && now - mind.noticed > skill(p).reaction,
    hurt = now - mind.hurtAt < 600,
    low = p.hp < p.maxHp * 0.45,
    ult = Kit.ultimates[p.classId][1],
    use = (type, extra) => action(r, p, { type, life: p.life, angle: aim, ...extra }, now),
    can = (type) => ready(p, type, now) && (type !== ult || !Kit.ultLocked(r.startsAt, now));
  if (!t) return;
  const item = (id) => Kit.has(p, id) && ready(p, id, now);
  if (item("smoke") && low && hurt) return use("smoke");
  if (item("saboflage") && ((low && hurt) || (d > 450 && clear))) return use("saboflage");
  if (item("seeking") && clear && d < 800) return use("seeking");
  if (item("gatling") && clear && d < 480) return use("gatling");
  if (item("emp") && clear && d < Kit.demo.emp.radius - 20) return use("emp");
  if (item("fixer") && low && !hurt) return use("fixer");
  // Dash out of a losing fight, or into one at close range.
  if (clear && ready(p, "dash", now)) {
    if (low && hurt && d < 320 && p.classId !== "enforcer")
      mind.dash = toward(t, p) + 0.6 * mind.strafe;
    else if (["enforcer", "flanker", "flamer", "mirage", "juggernaut"].includes(p.classId) && d > (["flamer", "mirage"].includes(p.classId) ? 250 : 380) && d < 700)
      mind.dash = toward(p, t);
  }
  switch (p.classId) {
    case "soldier":
      if (can("cut") && clear && d < Kit.demo.cut.reach - 15) return use("cut");
      if (can("slam") && clear && d < Kit.demo.slam.range + 60) return use("slam", lead(mind, t, 0.5));
      if (can("shield") && clear && low && hurt) return use("shield");
      break;
    case "tesla": {
      if (can("breakdown") && clear && d < 480) return use("breakdown");
      if (can("capacitor") && hurt && clear) return use("capacitor");
      if (p.grenadeCharges > 0 && d < Kit.demo.grenade.range && now > (mind.throwAt || 0)) {
        const mode = d < 320 ? "electric" : "magnetic";
        if (p.grenadeMode !== mode) use("grenadeMode", { value: mode });
        mind.throwAt = now + 1500;
        return use("grenade", lead(mind, t, 0.45));
      }
      break;
    }
    case "enforcer":
      if (p.hammerReadied) {
        if (now >= p.hammerReadyAt && clear && d < Kit.demo.hammer.reach) return use("hammer");
      } else if (can("hammer") && d < 420) return use("hammer");
      if (can("blitz") && clear && d > 170 && blitzTarget(p, [t], r.fields, now))
        return use("blitz");
      if (can("frenzy") && clear && d < 380) return use("frenzy");
      break;
    case "flanker": {
      if (can("flashover") && clear && d < 200) return use("flashover");
      if (can("relay") && hurt && p.wing && gap(p.wing, t) > d + 90) return use("relay");
      if (can("pincer") && clear && d < 400)
        return use("pincer", { x: t.x - Math.sin(aim) * 180, y: t.y + Math.cos(aim) * 180 });
      break;
    }
    case "artillery":
      if (can("mine") && d < 380) return use("mine");
      if (can("volley") && clear && d < 620) return use("volley");
      if (can("siege") && d > 420 && !hurt) {
        mind.strikeAt = 0;
        return use("siege");
      }
      break;
    case "scout": {
      const charge = r.fields.find((f) => f.mode === "charge" && f.owner === p.id);
      if (charge) {
        if (!charge.boomAt && now - charge.born > 250 && gap(charge, t) < charge.radius)
          return use("charge");
      } else if (can("charge") && clear && d < Kit.demo.charge.range)
        return use("charge", { range: d });
      if (can("blink") && low && hurt && d < 420) return use("blink", { angle: toward(t, p) });
      if (
        can("railgun") &&
        clear &&
        Math.abs(Math.sin(turnTo(aim, toward(p, t)))) * d < 45
      )
        return use("railgun");
      break;
    }
    case "tracker":
      if (can("supply") && low && hurt) return use("supply", { range: 0 });
      if (can("supply") && clear && d < Kit.demo.supply.range) {
        const spot = lead(mind, t, 0.8);
        return use("supply", { angle: toward(p, spot), range: gap(p, spot) });
      }
      if (clear && can("mark")) return use("mark");
      if (can("ricochet") && d < 900) return use("ricochet");
      break;
    case "mountaineer": {
      if (p.iceUntil > now && p.icicles && clear && now > (mind.icicleAt || 0)) {
        mind.icicleAt = now + 450;
        return use("icicle", lead(mind, t, 0.35));
      }
      if (can("ice") && clear && d < 650) return use("ice");
      // The returning pick can cross temporary rocks. Bullets and icicles cannot.
      if (can("icerang") && now - mind.noticed > skill(p).reaction &&
          d < Kit.demo.icerang.range + 40 && !arena.hit(p.x, p.y, t.x, t.y, false))
        return use("icerang", { angle: toward(p, t) });
      // A wall between it and the enemy when hurt, or to cut off a charge.
      if (clear && can("rockwall") && (low && hurt ? d < 600 : d < 260))
        return use("rockwall", { angle: toward(p, t), range: Math.min(d / 2, Kit.demo.rock.range) });
      break;
    }
    case "hive": {
      const drones = (r.hive || []).filter((x) => x.owner === p.id && x.kind === "drone").length;
      if (p.launchCharges > 0 && drones < Kit.demo.drone.max) return use("launch");
      if (can("swarm") && clear && drones >= 2 && d < 700) return use("swarm");
      if (can("recall") && drones && hurt && d < 600) return use("recall");
      break;
    }
    case "warden": {
      const mates = [...r.players.values()].filter((o) => o.alive && o.team === p.team && gap(p, o) <= Kit.demo.overhaul.radius),
        hurtMates = mates.filter((o) => o.hp < o.maxHp * 0.5 || o.stunnedUntil > now || o.burnUntil > now || o.coldUntil > now);
      if (can("overhaul") && (hurtMates.length >= 2 || (hurtMates.length && low))) return use("overhaul");
      const buddy = mates.filter((o) => o !== p && o.hp < o.maxHp * 0.7 && gap(p, o) <= Kit.demo.tether.range)[0];
      if (can("tether") && buddy && d < 700)
        return use("tether", { angle: toward(p, buddy) });
      if (can("bulkhead") && clear && hurt && d > 200 && d < 600) return use("bulkhead");
      break;
    }
    case "sapper":
      if (can("bunker") && clear && d > 160 && d < 2 * Kit.demo.rivet.range - 60) return use("bunker");
      if (can("tripwire") && t && d < 700 && d > 150) return use("tripwire", { range: Math.min(d / 2, Kit.demo.tripwire.range) });
      if (can("rampart") && clear && hurt && d > 160 && d < 600) return use("rampart");
      break;
    case "lodestone": {
      const mine = (c) => enemies(r, p).filter((o) => Lodestone.marked(o, p, now, c));
      if (can("flip") && clear && Lodestone.marked(t, p, now) && d > 250 && d < Kit.demo.polarity.flip && !low)
        return use("flip", { angle: toward(p, t) });
      if (can("repel") && mine("blue").some((o) => gap(p, o) < Kit.demo.polarity.near - 20)) return use("repel");
      if (can("attract") && mine("red").some((o) => gap(p, o) > 330 && gap(p, o) < Kit.demo.polarity.range) && !low)
        return use("attract");
      break;
    }
    case "lancer":
      if (can("prism") && clear && d < Kit.demo.lance.range && enemies(r, p).length > 1) return use("prism");
      if (can("prism") && clear && d < Kit.demo.lance.range - 60 && t.hp < t.maxHp * 0.6) return use("prism");
      if (can("lens") && clear && d > Kit.demo.lance.range - 40 && d < Kit.demo.lance.range * Kit.demo.lance.lensReach)
        return use("lens");
      if (can("pane") && clear && d < Kit.demo.lance.range) return use("pane", { angle: toward(p, t), range: d / 2 });
      break;
    case "mirage":
      if (can("ambush") && clear && d > 260 && d < 750 && !low) return use("ambush");
      if (can("fade") && ((low && hurt) || (clear && d > 300 && d < 700))) return use("fade");
      if (can("decoy") && (hurt || (clear && d < 500))) return use("decoy");
      break;
    case "juggernaut":
      if (can("stampede") && clear && d < 650) return use("stampede");
      if (can("plow") && clear && d > 120 && d < 450) return use("plow");
      if (can("brace") && hurt && low && d < 400) return use("brace");
      break;
    case "flamer":
      if (can("meltdown") && clear && d < 320) return use("meltdown");
      if (can("heatvent") && d < Kit.demo.vent.radius + 20 && p.heat > 45) return use("heatvent");
      if (can("thermite") && clear && d < Kit.demo.thermite.range) return use("thermite");
      break;
    case "gunner":
      if (can("firepower") && clear && d < 520) return use("firepower");
      if (can("incendiary") && clear && d < 700) return use("incendiary");
      if (can("station") && clear && (low || hurt)) return use("station");
      break;
  }
}
// Orbital Strike: shells the target, and leaves when there is nobody to hit.
function shell(r, p, mind, now) {
  if (now < p.siegeReadyAt || now < (mind.strikeAt || 0)) return;
  const t = mind.target;
  if (!t) {
    if (now > p.siegeReadyAt + 2500)
      action(r, p, { type: "siege", life: p.life }, now);
    return;
  }
  const spot = lead(mind, t, 0.5),
    miss = () => (Math.random() - 0.5) * 130;
  mind.strikeAt = now + Kit.demo.orbital.spacing + 150;
  action(r, p, { type: "strike", life: p.life, x: spot.x + miss(), y: spot.y + miss() }, now);
}
function drive(r, p, now) {
  if (p.mind?.life !== p.life) p.mind = newMind(p, now);
  const mind = p.mind,
    { reaction, think, turn, sway: [least, extra], lead: leads, kit } = skill(p),
    visible = watch(r, p, mind, now);
  if (p.hp < mind.hp) mind.hurtAt = now;
  mind.hp = p.hp;
  if (mind.target && !visible.includes(mind.target)) mind.target = null;

  const t = mind.target,
    d = t ? gap(p, t) : 0,
    // A Warden turns its beam on a hurt teammate unless an enemy is in reach.
    mate = p.classId === "warden" ? patient(r, p, t, now) : null,
    // Drones first: the Hive's own, or any that come close.
    pest = (!mate && t ? drone(r, p, t, now) : null) || (!mate ? relayDrone(r, p, t, now) : null),
    artillery = p.classId === "artillery",
    // Beams and flames land at once, so there is nothing to lead.
    speed = p.firepowerUntil > now ? 1000 : Kit.classes[p.classId].bulletSpeed || Infinity,
    spot = mate || pest || (t && lead(mind, t, leads * mind.misjudge * Math.min(1.1, d / speed))),
    steady = Math.max(0, 1 - (now - mind.noticed) / 2500),
    // The aim sways across the target and settles the longer it tracks it.
    sway = Math.sin(now / 310 + mind.wobble) + 0.6 * Math.sin(now / 127 + 2 * mind.wobble),
    error = (least + extra * steady) * sway,
    wanted = spot ? toward(p, spot) + error : (mind.heading ?? p.angle);
  const aim = p.angle + Math.max(-turn, Math.min(turn, turnTo(p.angle, wanted)));
  // It shoots when it thinks it is on target, sway and all.
  const onTarget = !!spot && Math.abs(turnTo(aim, wanted)) < Math.atan2(pest ? 26 : 40, Math.max(gap(p, mate || pest || t || p), 1)) + 0.03;
  const fire = mate
    ? onTarget && gap(p, mate) < Kit.demo.beam.range + 20 && open(p, mate)
    : pest
    ? onTarget && now - mind.noticed > reaction
    : !!t &&
    now - mind.noticed > reaction &&
    t.spawnProtectedUntil <= now &&
    onTarget &&
    d < reach(p, now) &&
    (open(p, t) || (BREAKERS.includes(p.classId) && breakable(r, p, t))) &&
    // A hidden Mirage waits until it is close.
    !(p.classId === "mirage" && (p.fadeUntil > now || p.ambushUntil > now) && d > 200);

  if (now >= mind.thinkAt) {
    mind.thinkAt = now + think;
    mind.stuck = gap(p, mind) < think / 15 && mind.heading !== null ? mind.stuck + 3 : 0;
    mind.x = p.x;
    mind.y = p.y;
    const entrance = mind.seen;
    chooseTarget(p, mind, visible, now);
    if(r.mode!=="scrapyard")mind.heading = steer(r, p, mind, now);
    if (r.control) {
      let dest;
      if (r.mode === "scrapyard") {
        dest = require("./yard.cjs").goal(r,p,reach(p,now));
        p.task = r.control.rig ? null : dest;
      } else {
        const scores = r.control.scores[p.team];
        let index = p.lane % 2;
        if (scores[index] >= 50) index = 1-index;
        const goal = r.control.ot ? arena.control.shops[1] : arena.control.points[index];
        dest = {x:goal.x+(p.team?55:-55),y:goal.y+((p.lane>>1)-1)*78};
      }
      mind.heading = gap(p,dest)<32 ? null : toward(p,waypoint(p,dest));
    }
    // Relay Hunt: with no enemy in sight, go after the nearest relay drone.
    else if (r.mode === "relay" && !mind.target && r.drones?.length) {
      const prey = [...r.drones].sort((a, b) => gap(p, a) - gap(p, b))[0];
      mind.heading = gap(p, prey) < 160 ? null : toward(p, waypoint(p, prey));
    }
    else if (mate && gap(p, mate) > 120) mind.heading = toward(p, waypoint(p, mate));
    // With nobody to heal, a Warden keeps close to the nearest teammate.
    else if (p.classId === "warden" && !mate) {
      const buddy = [...r.players.values()]
        .filter((o) => o !== p && o.alive && o.team === p.team)
        .sort((a, b) => gap(p, a) - gap(p, b))[0];
      if (buddy && gap(p, buddy) > 220) mind.heading = toward(p, waypoint(p, buddy));
    }
    // A Plow carry drives straight on, into whatever cover is ahead.
    if (p.plowTarget) mind.heading = p.bodyAngle;
    dodge(r, p, mind, now);
    if(!r.control?.nodes?.some(n=>n.carrier===p.id))jink(r, p, mind, now);
    // Like a player, its read of your movement is never quite right.
    if (now > mind.misjudgeUntil) {
      const m = skill(p).misjudge || 0;
      mind.misjudge = 1 + (Math.random() * 2 - 1) * m;
      mind.misjudgeUntil = now + 600 + Math.random() * 900;
    }
    if (p.siegeReadyAt) shell(r, p, mind, now);
    else if (Math.random() < kit) {
      if (artillery && ready(p, "mine", now) && mineSite(r, p, entrance))
        action(r, p, { type: "mine", life: p.life, angle: aim }, now);
      else useKit(r, p, mind, now, aim);
    }
  }
  // A hidden Mirage creeps in short bursts so it doesn't shimmer.
  const creep = (r.control && mind.heading===null) || (r.mode === "relay" && !t && mind.heading===null) || p.fadeUntil > now && (!t || d > 220) && (now / 150) % 5 >= 2;
  p.queue = [
    {
      seq: p.lastProcessedInput + 1,
      x: creep ? 0 : Math.cos(mind.heading || 0),
      y: creep ? 0 : Math.sin(mind.heading || 0),
      angle: aim,
      fire,
      dash: mind.dash,
    },
  ];
  mind.dash = undefined;
  if (fire && artillery && !p.siegeReadyAt)
    action(r, p, { type: "rocket", angle: aim, life: p.life }, now);
}
// How close the target must be before the bot fires.
function reach(p, now) {
  if (p.classId === "artillery") return Kit.demo.rocket.range;
  if (p.classId === "flamer") return flameReach(p, now);
  if (p.classId === "warden") return Kit.demo.beam.range + 20;
  if (p.classId === "sapper") return Kit.demo.rivet.range * (p.bunkerUntil > now ? Kit.demo.bunker.reach : 1) - 10;
  if (p.classId === "lancer") return Kit.demo.lance.range * (p.lensUntil > now ? Kit.demo.lance.lensReach : 1) - 10;
  if (Kit.demo.pellets[p.classId]) return Kit.demo.pellets[p.classId].range - 20;
  return SIGHT;
}
// An enemy drone worth shooting before its Hive: one of the target's own in
// reach, unless the Hive is nearly dead, or any drone close by.
function drone(r, p, t, now) {
  if (t.classId === "hive" && t.hp < t.maxHp * 0.3) return null;
  const range = Math.min(reach(p, now), 520);
  return (
    Hive.targets(r, p)
      .filter((x) => x.kind === "drone")
      .filter((x) => (x.owner === t.id ? gap(p, x) < range : gap(p, x) < 260) && open(p, x))
      .sort((a, b) => gap(p, a) - gap(p, b))[0] || null
  );
}
// Relay Hunt drones: shoot one that is close, or any in reach when no enemy is.
function relayDrone(r, p, t, now) {
  if (r.mode !== "relay" || !r.drones?.length) return null;
  const range = t ? 300 : Math.min(reach(p, now), 520);
  return r.drones
    .filter((x) => gap(p, x) < range && open(p, x))
    .sort((a, b) => gap(p, a) - gap(p, b))[0] || null;
}
// The most hurt teammate in the open nearby, while no enemy is in beam reach
// or the teammate is in real trouble.
function patient(r, p, t, now) {
  const mate = [...r.players.values()]
    .filter((o) => o.alive && o !== p && o.team === p.team && o.hp < o.maxHp * 0.85 && gap(p, o) < 600 && open(p, o))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (!mate) return null;
  return !t || gap(p, t) > Kit.demo.beam.range + 20 || mate.hp < mate.maxHp * 0.4 ? mate : null;
}
// A Flamer holds its fire until it is close, and near overheating only when it
// is very close, unless Meltdown is on.
const flameReach = (p, now) =>
  p.meltdownUntil > now ? Kit.demo.flame.range + 30 : p.heat > 85 ? 140 : Kit.demo.flame.range - 40;
// Runs before each combat tick.
function step(r, now) {
  if (r.ranked && r.phase === "finished") return;
  if (r.training) return;
  arena.use(r.map, r.walls);
  const bots = [...r.players.values()].filter((p) => p.bot);
  for (const p of bots) {if(p.mule||p.toss)continue;
    if (r.control && r.phase==="fight") {
      if (!p.alive || now<r.startsAt) continue;
      if (p.credits && arena.atShop(p,r.control.ot,arena.zoneLayout(r.map)) && p.lastShopLife!==p.life) {
        shop(r,p);
        p.lastShopLife=p.life;
      }
      drive(r,p,now);
    } else if (r.phase !== "fight" || !p.alive) {
      if (!p.ready) shop(r, p);
    } else if (now >= r.startsAt) drive(r, p, now);
  }
}
module.exports = { makeBot, step, LEVELS, waypoint };
