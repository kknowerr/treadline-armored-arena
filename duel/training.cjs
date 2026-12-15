// Solo practice against one server-driven tank. It is an ordinary second
// player, so every weapon, ability and item works exactly as in a duel.
const arena = require("./map.js");
const Kit = require("./loadouts.js");
const { makePlayer, respawn, action, killOwned } = require("./combat.cjs");
const { unseen } = require("./motion.js");
const drills = require("./drills.js");
const BURST = 3000;
const meter = () => ({ total: 0, opening: 0, hits: 0, first: 0, last: 0 });
const isTank = (id) => Kit.pickable(id);

function start(r, player) {
  const target = makePlayer(null, "soldier", 1);
  target.bot = true;
  target.name = "Target";
  r.players.set(target.id, target);
  const view = {
    completed: [...(player.ws?.contact?.drills || [])],
    lesson: drills[player.classId]?.goal,
    moves: false,
    fires: false,
    noCooldowns: false,
    dealt: meter(),
    taken: meter(),
    destroyed: 0,
    killTime: 0,
  };
  let lifeStart = 0;
  r.training = {
    view,
    target,
    player,
    direction: 1,
    signal(event, landed = true) {
      const run = view.drill;
      if (!run || run.status !== "active") return;
      const spec = drills[run.id];
      if (event !== spec.event && event !== "objective") return;
      run.tries++;
      if (landed) run.hits++;
      if (run.hits >= run.goal) {
        run.status = "passed";
        if (!view.completed.includes(run.id)) view.completed.push(run.id);
        run.saved = require("./contacts.cjs").completeDrill(player.ws,run.id);
      } else if (spec.attempts && run.tries >= spec.attempts) run.status = "retry";
    },
    // Called for every hit. A destroyed tank is repaired on the spot.
    record(p, damage, now) {
      const m = p === target ? view.dealt : view.taken;
      if (now - m.last > BURST) Object.assign(m, meter(), { first: now, opening: damage });
      m.total += damage;
      m.hits++;
      m.last = now;
      if (p === target && !lifeStart) lifeStart = now;
      if (p.hp > 0) return;
      p.hp = p.maxHp;
      p.burnUntil = p.burnStacks = 0;
      if (p !== target) return;
      view.destroyed++;
      view.killTime = now - lifeStart;
      lifeStart = 0;
    },
    clear() {
      lifeStart = view.destroyed = view.killTime = 0;
      view.dealt = meter();
      view.taken = meter();
    },
  };
}
function rebuild(r, p, keep) {
  killOwned(r, p.id);
  respawn(p, { items: p.items.filter((id) => Kit.fits(p.classId, id)), ...keep });
  r.training.clear();
}
function toggleItem(p, id) {
  if (!Object.hasOwn(Kit.store, id) || !Kit.fits(p.classId, id)) return;
  const on = !Kit.has(p, id);
  // Upgrades replace their base item, and one ammo type fits at a time.
  const replaced = [
    id,
    Kit.store[id][5],
    ...(["logistics", "domination"].includes(id) ? ["logistics", "domination"] : []),
    ...Object.keys(Kit.store).filter((other) => Kit.store[other][5] === id),
    { hesh: "shrapnel", shrapnel: "hesh" }[id],
  ];
  p.items = p.items.filter((item) => !replaced.includes(item));
  if (on) p.items.push(id);
  p.hp = p.maxHp = Kit.health(p);
}
function clearScene(r) {
  for (const key of ["fields","grenades","missiles","bullets","picks","rocks","trips","panes","decoys","hive","trails","rockEvents"]) r[key] = [];
  r.walls = null;
  arena.use(r.map,null);
}
function startDrill(r) {
  const { player:p, target, view } = r.training;
  const id = p.classId, spec = drills[id];
  if (!spec) return;
  clearScene(r);
  const x = spec.wall ? 2870 : 2350, y = spec.wall ? 2070 : 2500;
  const place = (tank,x,angle) => rebuild(r,tank,{ x,y,spawnX:x,spawnY:y,angle,bodyAngle:angle,items:[] });
  target.classId = "soldier";
  place(p,x,0);
  place(target,x+spec.range,Math.PI);
  if (spec.wall) Object.assign(target,{pol:"red",polBy:p.id,polUntil:Date.now()+60000});
  r.training.direction = 1;
  Object.assign(view,{
    fires:!!spec.fires,moves:!!spec.moves,noCooldowns:id==="scout",
    drill:{id,title:spec.title,status:"active",hits:0,tries:0,goal:spec.count||1,limit:spec.attempts}
  });
}
function command(r, p, m) {
  const t = r.training;
  if (!t || !r.started || p !== t.player) return;
  if (m.drill === true) return startDrill(r);
  if (t.view.drill) {
    if (m.free !== true && !isTank(m.tank)) return;
    delete t.view.drill;
    Object.assign(t.view,{moves:false,fires:false,noCooldowns:false});
    m = {tank:m.tank,reset:true};
  }
  if (isTank(m.tank)) {
    t.view.lesson = drills[m.tank]?.goal;
    p.classId = m.tank;
    rebuild(r, p, { x: p.x, y: p.y });
  }
  if (isTank(m.target)) {
    t.target.classId = m.target;
    rebuild(r, t.target);
  }
  if (typeof m.item === "string") toggleItem(p, m.item);
  if (m.clearItems === true) {
    p.items = [];
    p.hp = p.maxHp = Kit.health(p);
  }
  for (const key of ["moves", "fires", "noCooldowns"])
    if (typeof m[key] === "boolean") t.view[key] = m[key];
  if (m.reset === true) {
    clearScene(r);
    rebuild(r, p);
    rebuild(r, t.target);
  }
}
// Runs before each combat tick.
function step(r, now) {
  const t = r.training;
  if (!t) return;
  const { target, player, view } = t;
  arena.use(r.map, r.walls);
  if (view.drill?.status === "active") {
    const spec = drills[view.drill.id];
    if (spec.check?.(t, now)) t.signal("objective");
  }
  if (view.noCooldowns) {
    // Items that trigger by themselves keep their normal timing.
    const { era, aps } = player.cooldowns;
    player.cooldowns = { ...(era && { era }), ...(aps && { aps }) };
    player.lastCut = player.lastShield = 0;
    player.lastCapacitor = player.lastBreakdown = 0;
    player.grenadeCharges = Math.max(2, player.grenadeCharges);
    player.launchCharges = Math.max(Kit.demo.drone.charges, player.launchCharges || 0);
    player.heat = 0;
    player.overheatUntil = 0;
  }
  const dx = target.spawnX - target.x,
    dy = target.spawnY - target.y;
  if (dy > 220) t.direction = 1;
  if (dy < -220) t.direction = -1;
  const angle = Math.atan2(player.y - target.y, player.x - target.x);
  const fire =
    view.fires &&
    !unseen(player, target, r.fields, now) &&
    !arena.hit(target.x, target.y, player.x, player.y);
  target.queue = [
    {
      seq: target.lastProcessedInput + 1,
      x: Math.abs(dx) > 20 ? Math.sign(dx) : 0,
      y: view.moves ? t.direction : Math.abs(dy) > 20 ? Math.sign(dy) : 0,
      angle,
      fire,
    },
  ];
  if (fire && target.classId === "artillery")
    action(r, target, { type: "rocket", angle, life: target.life }, now);
}
module.exports = { start, command, step };
