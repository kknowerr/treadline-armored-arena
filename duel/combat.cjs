const { freshStats, heal, publicStats } = require("./match-stats.cjs");
const Latency = require("./latency.cjs");
const Flanker = require("./flanker.cjs");
const Ballistics = require("./ballistics.cjs");
const arena = require("./map.js");
const Control = require("./control.cjs");
const crypto = require("node:crypto");
const { move, startDash, dashStep, thrusterTarget, hopStep, unseen, obstacles, STEP } = require("./motion.js");
const Kit = require("./loadouts.js"),
  Special = require("./specials.cjs"),
  Walls = require("./walls.cjs");
const { enemies, nearest } = Ballistics;
const CLASS = Kit.classes,
  COUNTDOWN = 3000,
  INTRO = 3000;
const AbilityItems = require("./ability-items.cjs");
const DEMO = Kit.demo;
const Mountain = require("./mountaineer.cjs");
const Hive = require("./hive.cjs");
const Flamer = require("./flamer.cjs");
const Warden = require("./warden.cjs");
const Sapper = require("./sapper.cjs");
const Lodestone = require("./lodestone.cjs");
const Lancer = require("./lancer.cjs");
const Mirage = require("./mirage.cjs");
const Juggernaut = require("./juggernaut.cjs");
const CRATERS = DEMO.wall.craters;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const broadcast = (r, o, confirmTo, incoming) => {
  if (r.training?.view?.drill && ["ignite","snare","pickHit","droneShot","plowed"].includes(o.type))
    r.training.signal(o.type);
  if (r.training && o.type === "ability" && o.name === "relay" && r.training.player.cooldowns.pincer)
    r.training.signal("flankSwap");
  const msg = JSON.stringify(o);
  // An ability shows where its tank is, and a damage event shows where the hit
  // tank is, so players who can't see that tank don't hear about it at all.
  // The attacker still gets their confirmed hit.
  const subject = o.type === "ability" || o.type === "damage" ? r.players.get(o.id) : null,
    now = subject && (r.combatTime || Date.now()),
    pub = subject && new Map([[subject, playerPublic(subject)]]);
  if (subject) arena.use(r.map, r.walls);
  for (const p of r.players.values())
    if (p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) {
      if (subject && p !== subject && p !== confirmTo && (r.mode === "ffa" || p.team !== subject.team) &&
        seenBy(r, p, subject, now, pub).hidden) continue;
      p.ws.send(p === confirmTo ? JSON.stringify({ ...o, confirmed: true, incoming }) : msg);
    }
};
function roomCode() {
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}
function playerPublic(p) {
  return {tossEnd:p.toss?.end,mule:p.mule,rider:p.rider,cargo:p.cargo,pendingCredits:p.pendingCredits,grabbed:p.grabbed,
    id: p.id,
    name: p.name,
    paint: p.paint,
    supporter: p.supporter,
    team: p.team,
    classId: p.classId,
    choosing: p.choosing || undefined,
    lossStreak: p.lossStreak,
    credits: p.credits,
    bot: p.bot,
    wins: p.wins,
    kills: p.kills,
    deaths: p.deaths,
    matchStats: publicStats(p),
    ready: p.ready,
    items: p.items,
    cooldowns: p.cooldowns,
    frenzyUntil: p.frenzyUntil,
    cloakUntil: p.cloakUntil,
    hermesStacks: p.hermesStacks,
    hermesUntil: p.hermesUntil,
    hammerReadied: p.hammerReadied,
    hammerReadyAt: p.hammerReadyAt,
    hammerEmpowered: p.hammerEmpowered,
    blitzStart: p.blitzStart,
    blitzEnd: p.blitzEnd,
    blitzLock: p.blitzLock,
    stunnedUntil: p.stunnedUntil,
    snaredUntil: p.snaredUntil,
    bounceReady: p.bounceReady,
    supplyUntil: p.supplyUntil,
    bonusHp: p.bonusHp,
    guardHp: p.guardHp,
    barrierHp: p.barrierHp,
    barrierUntil: p.barrierUntil,
    iceUntil: p.iceUntil,
    icicles: p.icicles,
    cold: p.cold,
    coldUntil: p.coldUntil,
    vaultUntil: p.vaultUntil,
    vaultBoostUntil: p.vaultBoostUntil,
    launchCharges: p.launchCharges,
    launchRechargeAt: p.launchRechargeAt,
    screenUntil: p.screenUntil,
    heat: Math.round(p.heat || 0),
    overheatUntil: p.overheatUntil,
    flameAt: p.flameAt,
    scorch: p.scorchUntil > Date.now() ? p.scorch : 0,
    scorchUntil: p.scorchUntil,
    shockUntil: p.shockUntil,
    litUntil: p.litUntil,
    meltdownUntil: p.meltdownUntil,
    beamTarget: p.beamTarget,
    beamDrone: p.beamDrone,
    beamAt: p.beamAt,
    tetherTo: p.tetherTo,
    tetherUntil: p.tetherUntil,
    bunkerUntil: p.bunkerUntil,
    repelSlowUntil: p.repelSlowUntil,
    tripUntil: p.tripUntil,
    pol: p.polUntil > Date.now() ? p.pol : null,
    polarMove: p.polarMove || undefined,
    polarCast: p.polarCast ? { type: p.polarCast.type, until: p.polarCast.until } : undefined,
    polarity: p.classId === "lodestone" ? p.polarity : undefined,
    polBy: p.polBy,
    polUntil: p.polUntil,
    lanceAt: p.lanceAt,
    lanceHits: p.lanceHits,
    lanceRamp: p.lanceRamp,
    lanceOffUntil: p.lanceOffUntil,
    lensUntil: p.lensUntil,
    prismUntil: p.prismUntil,
    fadeUntil: p.fadeUntil,
    ambushUntil: p.ambushUntil,
    ambushShots: p.ambushShotsUntil > Date.now() ? p.ambushShots : 0,
    ambushShotsUntil: p.ambushShotsUntil,
    pace: Math.round(p.pace || 0),
    momentum: p.momentum,
    plowReady: p.plowReady,
    plowTarget: p.plowTarget,
    braceUntil: p.braceUntil,
    stampedeUntil: p.stampedeUntil,
    stampeding: p.stampeding,
    empUntil: p.empUntil,
    fixUntil: p.fixUntil,
    assaultUntil: p.assaultUntil,
    shrapnelSlowUntil: p.shrapnelSlowUntil,
    goopUntil: p.goopUntil, feedbackUntil: p.feedbackUntil, naniteUntil: p.naniteUntil,
    weakUntil: p.weakUntil,
    weakAngle: p.weakAngle,
    slamUntil: p.slamUntil,
    slamX: p.slamX,
    slamY: p.slamY,
    electricUntil: p.electricUntil,
    dashTicks: p.dashTicks,
    dashAngle: p.dashAngle,
    volleyAt: p.volleyAt,
    volleyEnd: p.volleyEnd,
    siegeReadyAt: p.siegeReadyAt,
    siegeRounds: p.siegeRounds,
    siegeEnd: p.siegeEnd,
    airUntil: p.airUntil,
    thrusting: p.thrusting,
    hopTicks: p.hopTicks,
    hopX: p.hopX,
    hopY: p.hopY,
    rushUntil: p.rushUntil,
    slowUntil: p.slowUntil,
    stationBuff: p.stationBuff,
    breachUntil: p.breachUntil,
    wingSide: p.classId === "flanker" ? p.wingSide : undefined,
    seekingUntil: p.seekingUntil,
    incendiaryUntil: p.incendiaryUntil,
    firepowerStart: p.firepowerStart,
    firepowerUntil: p.firepowerUntil,
    railReadyAt: p.railReadyAt || 0,
    railUntil: p.railUntil || 0,
    railFireAt: p.railFireAt || 0,
    miniSpin: p.miniSpin || 0, miniAngle:p.miniAngle,
    burnUntil: p.burnUntil || 0,
    burnStacks: p.burnStacks || 0,
    barrel: p.barrel,
    x: p.x,
    y: p.y,
    angle: p.angle,
    bodyAngle: p.bodyAngle,
    trackTravel: p.trackTravel || 0,
    hp: p.hp,
    maxHp: p.maxHp,
    alive: p.alive,
    respawnAt: p.respawnAt,
    spawnProtectedUntil: p.spawnProtectedUntil,
    shieldUntil: p.shieldUntil,
    capacitorUntil: p.capacitorUntil,
    breakdownUntil: p.breakdownUntil,
    capacitorAmp: p.capacitorAmp,
    ampUntil: p.ampUntil,
    grenadeMode: p.grenadeMode,
    grenadeCharges: p.grenadeCharges,
    grenadeRechargeAt: p.grenadeRechargeAt,
    life: p.life,
    lastProcessedInput: p.lastProcessedInput,
  };
}
// Grass, smoke and Saboflage hide a tank for real: its position never reaches
// the opponent's browser.
const tanks = (r) => [...r.players.values()];
const connected = (p) => p.bot || p.ws?.readyState === 1;
// The player who has been here longest runs the waiting room.
const hostOf = (r) => tanks(r).find((p) => !p.bot);
const others = (r, p) => tanks(r).filter((t) => t !== p);
// A destroyed tank watches through its first living teammate.
const eyes = (r, p) =>
  p.alive ? p : tanks(r).find((t) => t.alive && t.team === p.team) || p;
// In free-for-all, nothing farther away than this is sent: it is off screen.
const FAR = 1700;
const near = (r, viewer, o) =>
  (r.mode !== "ffa" && r.map !== "depot") ||
  viewer.siegeReadyAt > 0 ||
  Math.hypot(o.x - viewer.x, o.y - viewer.y) < FAR;
// Hive drones and a tripped Tripwire show a tank to the other team.
const revealed = (r, viewer, p, now) =>
  Hive.spotted(r, viewer.team, p, r.fields, now) || (p.revealUntil > now && p.revealTeam === viewer.team);
// Line of sight: a tank behind cover is hidden from a team unless one of its
// tanks can see the target's middle or either side of its hull. A short grace
// keeps a tank from flickering at a corner.
const SIGHT_GRACE = 250;
function inSight(r, viewer, p, now) {
  const eyes = r.mode === "ffa" ? [viewer] : [...r.players.values()].filter((o) => o.alive && o.team === viewer.team);
  const clear = eyes.some((o) => {
    const a = Math.atan2(p.y - o.y, p.x - o.x),
      sx = -Math.sin(a),
      sy = Math.cos(a);
    return [0, -24, 24].some((k) => !arena.hit(o.x, o.y, p.x + sx * k, p.y + sy * k, "sight"));
  });
  r.sight ||= new Map();
  const key = (r.mode === "ffa" ? viewer.id : viewer.team) + ":" + p.id;
  if (clear) r.sight.set(key, now);
  return clear || now - (r.sight.get(key) || 0) < SIGHT_GRACE;
}
// Only the attacking player sees their Saturation stacks.
function seenBy(r, viewer, p, now, pub) {
  const base = pub?.get(p) || playerPublic(p);
  const mark = viewer.saturation?.get(p);
  const state = mark?.until > now && mark.life === p.life
    ? { ...base, saturationStacks: mark.stacks } : base;
  if (r.mode === "ffa" && p !== viewer) {
    if (
      p.alive &&
      near(r, viewer, p) &&
      ((!unseen(p, viewer, r.fields, now) && inSight(r, viewer, p, now)) || revealed(r, viewer, p, now))
    )
      return state;
    // Just enough for the scoreboard.
    const { id, name, bot, team, classId, kills, deaths, alive, life, ready } =
      state;
    return {
      id,
      name,
      paint: state.paint,
      supporter: state.supporter,
      bot,
      team,
      classId,
      kills,
      deaths,
      alive,
      life,
      ready,
      choosing: state.choosing,
      matchStats: state.matchStats,
      hidden: true,
    };
  }
  if (
    p.team === viewer.team ||
    !p.alive ||
    (r.phase && r.phase !== "fight") ||
    (near(r, viewer, p) && !unseen(p, viewer, r.fields, now) && inSight(r, viewer, p, now)) ||
    revealed(r, viewer, p, now)
  )
    return state;
  // Keep what the HUD and scoreboard show (health, items, score). Drop the
  // timers and motion that would tell a script what a hidden tank is doing.
  const { cooldowns, pace, barrel, credits, pendingCredits, slamX, slamY, heat, dashAngle, polarMove,
    beamTarget, tetherTo, lastProcessedInput, ...shown } = state;
  return {
    ...shown,
    hidden: true,
    x: null,
    y: null,
    angle: 0,
    bodyAngle: 0,
    trackTravel: 0,
    dashTicks: 0,
    hopTicks: 0,
    hopX: null,
    hopY: null,
  };
}
// A Mirage's Decoy goes out looking like the tank itself.
const decoyPublic = ({ id, owner, team, x, y, angle, bodyAngle, trackTravel }) => ({ id, owner, team, x, y, angle, bodyAngle, trackTravel });
function snapshot(r, now = Date.now(), lobby) {
  arena.use(r.map, r.walls);
  const { shown, fade } = DEMO.conceal;
  const state = {
    type: "state",
    lobby,
    serverTime: now,
    seq: ++r.snapshotSeq,
    started: r.started,
    phase: r.phase || "fight",
    round: r.round || 1,
    winTarget: r.winTarget || 5,
    ranked: r.ranked || undefined,
    winner: r.winner,
    resigned: r.resigned ?? null,
    startsAt: r.startsAt || 0,
    bullets: r.bullets,
    missiles: r.missiles,
    grenades: r.grenades,
    picks: r.picks || [],
    hive: (r.hive || []).map(({ id, kind, owner, team, x, y, hp, maxHp, angle, screen }) => ({ id, kind, owner, team, x, y, hp, maxHp, angle, screen })),
    rocks: (r.rocks || []).map(({ id, kind, owner, x, y, s, hp, maxHp, born, end }) => ({ id, kind, owner, x, y, s, hp: Math.round(hp), maxHp, born, end })),
    panes: r.panes || [],
    decoys: (r.decoys || []).map(decoyPublic),
    trips: (r.trips || []).map(({ id, owner, team, ax, ay, bx, by, born, end }) => ({ id, owner, team, ax, ay, bx, by, born, end })),

    drones: r.drones || [],
    mode: r.mode,
    control: r.control,
    teamSize: r.teamSize || 1,
    live: !!r.live,
    host: hostOf(r)?.id,
    botLevel: r.botLevel,
    rematchAt: r.rematchAt,
    map: r.map,
    // Which pieces of cover are gone, or empty while all of it stands.
    walls: r.walls?.code || "",
    training: r.training?.view,
    vote: r.voteView || null,
    held: r.heldView || null,
    spectators: (r.spectators || []).length,
  };
  // Spectators see through the tank they follow, as its own player would.
  const views = [
    ...[...r.players.values()].map((p) => [p, p.ws, null]),
    ...(r.spectators || []).map((s) => [r.players.get(s.follow), s.ws, { follow: s.follow }]),
  ];
  // Build each tank's public state once, not once per viewer: in an 8-player
  // free-for-all this was 64 large objects every snapshot.
  const pub = new Map(tanks(r).map((q) => [q, playerPublic(q)]));
  const compact = r.map === "freight" || r.map === "depot";
  const packed = new Map();
  function encode(row) {
    // A hidden FFA row has only scoreboard fields. Never reuse one
    // viewer's private marks or a visible hull for another viewer.
    const key = row.hidden && r.mode === "ffa" ? row.id : row;
    if (!packed.has(key)) packed.set(key, Kit.packPilot(row));
    return packed.get(key);
  }
  for (const [p, ws, spectating] of views) {
    if (!p || ws?.readyState !== 1 || ws.bufferedAmount >= 65536) continue;
    const viewer = eyes(r, p),
      players = tanks(r).map((q) => seenBy(r, viewer, q, now, pub)),
      ours = (id) => r.players.get(id)?.team === p.team;
    const target = !spectating && p.alive && p.scan?.until > now && r.players.get(p.scan.id);
    const outline = target?.alive && target.life === p.scan.life && target.team !== p.team
      ? { x: target.x, y: target.y, bodyAngle: target.bodyAngle, angle: target.angle, until: p.scan.until }
      : undefined;
    const fields = r.fields.filter(
      (f) =>
        (near(r, viewer, f) || (r.map === "depot" && ours(f.owner))) &&
        // Only Scout tracks its device when the carrier is behind cover.
        ((f.mode === "charge" && f.owner === p.id && !spectating) ||
          (ours(f.owner) &&
            !players.some((o) => o.id === f.stuck && o.hidden)) ||
          (f.stuck && ours(f.stuck)) ||
          (f.boomAt && !f.stuck) ||
          (["mine", "charge"].includes(f.mode)
            ? !f.stuck && now - f.born < shown + fade
            : f.born <= now)),
    );
    ws.send(
      JSON.stringify({
        ...state,
        ...(!spectating && p.alive && p.markUntil > now && { markUntil: p.markUntil }),
        outline,
        wings: tanks(r).filter(o => o.alive && o.classId === "flanker" && o.wing &&
          near(r, viewer, o.wing) && (o.team === viewer.team ||
            (!(o.cloakUntil > now) && !unseen(o.wing, viewer, r.fields, now))))
          .map(o => Flanker.view(o, viewer, now)),
        ...(!spectating && p.rankResult && {rankResult:p.rankResult}),
        ...(shopping(r, p) && { purchases: p.purchases }),
        ...(spectating && { spectating }),
        ...((r.mode === "ffa" || r.map === "depot") && {
          bullets: r.bullets.filter((b) => near(r, viewer, b)),
          missiles: r.missiles.filter((m) => near(r, viewer, m)),
          grenades: r.grenades.filter((g) => near(r, viewer, g)),
          picks: (r.picks || []).filter((k) => near(r, viewer, k)),
          decoys: (r.decoys || []).filter((d) => near(r, viewer, d)).map(decoyPublic),
          hive: (r.hive || []).filter((d) => near(r, viewer, d)).map(({ id, kind, owner, team, x, y, hp, maxHp, angle, screen }) => ({ id, kind, owner, team, x, y, hp, maxHp, angle, screen })),
        }),
        players: compact ? players.map(encode) : players,
        fields,
        ping: !spectating && p.ping?.until > now ? p.ping : null,
      }),
    );
  }
}
function makePlayer(ws, classId, team, lane = 0, teamSize = 1, map = "yard") {
  const c = CLASS[classId],
    a = team ? Math.PI : 0;
  return {
    team,
    lane,
    teamSize,
    saturation: classId === "artillery" ? new WeakMap() : null,
    id: crypto.randomUUID(),
    token: crypto.randomUUID(),
    queue: [],
    life: 1,
    name: "Player",
    credits: 0,
    wins: 0,
    kills: 0,
    deaths: 0,
    matchStats: freshStats(),
    lossStreak: 0,
    ready: false,
    items: [],
    purchases: {},
    replacedItems: {},
    cooldowns: {},
    airUntil: 0,
    thrusting: false,
    hopTicks: 0,
    hopX: 0,
    hopY: 0,
    flameUntil: 0,
    rushUntil: 0,
    slowUntil: 0,
    frenzyUntil: 0,
    cloakUntil: 0,
    hermesStacks: 0,
    hermesUntil: 0,
    dashTouch: new Set(),
    dashHits: new Set(),
    breachUntil: 0,
    wing: null,
    wingSide: 0,
    dashTicks: 0,
    dashAngle: 0,
    seekingUntil: 0,
    plateHits: 0, plateTarget: null, abilityRemainders: null,
    goopUntil: 0, feedbackUntil: 0, feedbackReady: 0,
    naniteUntil: 0, naniteReady: 0, naniteTick: Infinity, naniteProgress: null,
    tracerAt: 0,
    ping: null,
    hammerReadied: false,
    hammerEmpowered: false,
    hammerHitAt: 0,
    hammerSwingUntil: 0,
    blitzStart: 0,
    blitzEnd: 0,
    blitzLock: null,
    stunnedUntil: 0,
    snaredUntil: 0,
    bounceReady: false,
    markUntil: 0,
    scan: null,
    supplyUntil: 0,
    // Extra health from a supply crate. It takes damage first.
    bonusHp: 0,
    // Extra health inside the Soldier's own Crushing Slam arena.
    guardHp: 0,
    barrierHp: 0,
    barrierUntil: 0,
    iceUntil: 0,
    icicles: 0,
    cold: 0,
    coldUntil: 0,
    vaultUntil: 0,
    onRockWall: false,
    vaultBoostUntil: 0,
    burstLeft: 0,
    burstAt: 0,
    launchCharges: Kit.demo.drone.charges,
    launchRechargeAt: 0,
    screenUntil: 0,
    droneTarget: null,
    heat: 0,
    overheatUntil: 0,
    flameAt: 0,
    scorch: 0,
    scorchUntil: 0,
    scorchStepAt: 0,
    flameTouchAt: 0,
    shockUntil: 0,
    litUntil: 0,
    meltdownUntil: 0,
    meltNext: 0,
    beamTarget: null,
    beamAt: 0,
    tetherTo: null,
    tetherUntil: 0,
    bunkerUntil: 0,
    repelSlowUntil: 0,
    tripUntil: 0,
    revealUntil: 0,
    revealTeam: null,
    polarMove: null,
    polarCast: null,
    polarity: "blue",
    pol: null,
    polBy: null,
    polUntil: 0,
    lanceAt: 0,
    lanceSince: 0,
    lanceHits: null,
    lanceRamp: 0,
    lanceTarget: null,
    lanceHitAt: 0,
    rampFrom: 0,
    lanceOffUntil: 0,
    lensUntil: 0,
    prismUntil: 0,
    fadeUntil: 0,
    ambushUntil: 0,
    ambushShots: 0,
    ambushShotsUntil: 0,
    openerSpent: false,
    pace: 0,
    momentum: 0,
    plowReady: 0,
    plowTarget: null,
    plowUntil: 0,
    braceUntil: 0,
    braceRelease: false,
    stampedeUntil: 0,
    stampeding: false,
    rams: null,
    carveAt: 0,
    empUntil: 0,
    fixUntil: 0,
    assaultUntil: 0,
    assaultDealt: 0,
    assaultAt: 0,
    shrapnelSlowUntil: 0,
    weakUntil: 0,
    weakAngle: 0,
    slamUntil: 0,
    slamX: 0,
    slamY: 0,
    volleyRounds: 0,
    volleyEnd: 0,
    siegeReadyAt: 0,
    siegeEnd: 0,
    siegeRounds: 0,
    magneticUntil: 0,
    electricUntil: 0,
    stationBuff: 0,
    incendiaryUntil: 0,
    firepowerStart: 0,
    firepowerUntil: 0,
    railReadyAt: 0,
    railUntil: 0,
    railFireAt: 0,
    miniSpin: 0, miniAngle:0,
    miniLastShot: 0,
    burnStacks: 0,
    burnUntil: 0,
    burnTick: 0,
    burnBy: null,
    barrel: 1,
    ws,
    classId,
    ...arena.spawnPoint(map, team, teamSize, lane),
    angle: a,
    bodyAngle: a,
    hp: c.hp,
    maxHp: c.hp,
    alive: true,
    respawnAt: 0,
    spawnProtectedUntil: 0,
    input: { up: false, down: false, left: false, right: false, seq: 0 },
    lastProcessedInput: 0,
    lastShot: 0,
    lastCut: 0,
    lastShield: 0,
    lastCapacitor: 0,
    lastBreakdown: 0,
    shieldUntil: 0,
    capacitorUntil: 0,
    breakdownUntil: 0,
    capacitorAmp: 0,
    ampUntil: 0,
    dashAt: 0,
    grenadeMode: "magnetic",
    grenadeCharges: 2,
    grenadeRechargeAt: 0,
  };
}
function killOwned(r, id) {
  r.bullets = r.bullets.filter((x) => x.owner !== id);
  r.missiles = r.missiles.filter((x) => x.owner !== id);
  r.grenades = r.grenades.filter((x) => x.owner !== id);
  r.fields = r.fields.filter((x) => x.owner !== id);
}
// Armor class applies to all damage. "pen" comes from the shooter's primary
// weapon, and a piercing hit skips armor entirely. "ult" marks damage from an
// ultimate, so the match report can count the kills it makes.
function applyDamage(
  r,
  p,
  amount,
  x,
  y,
  blast = false,
  { pen = 0, pierce = false, by = null, incoming, ult = false, ability = false, nanite = false, execution = false, now = Date.now() } = {},
) {
  if (
    !p.alive ||
    r.phase === "buy" ||
    r.phase === "finished" ||
    now < p.spawnProtectedUntil
  )
    return;
  if(p.mule&&r.control?.rig){
    const h=r.control.rig,a=Number.isFinite(incoming)?incoming+Math.PI:Math.atan2(y-p.y,x-p.x),f=Math.cos(a-h.a)
    if(h.active&&[Math.cos(a-h.shield)>.43,true,Math.abs(f)>.66][h.fit[3]])return
    if(h.fit[1]===0&&f>.55&&!h.parts?.arm.down)amount*=.5
    // A ram impact leaves the hull exposed for two seconds.
    if(h.exposed>r.control.elapsed)amount*=1.25
    require("./yard.cjs").wear(r.control,amount,f)
  }
  // Preserve fractional bonuses across rapid hits without changing default rounding.
  const power = ability && by ? Kit.abilityPower(by) : 1;
  if (power !== 1) {
    const carry = p.abilityRemainders ??= new Map();
    const boosted = amount * power + (carry.get(by.id) || 0);
    amount = Math.round(boosted);
    carry.set(by.id, boosted - amount);
  }
  // Count one blast on the original target, before any Tether redistribution.
  if (blast && by?.saturation && by.team !== p.team && !p.sharing) {
    const { bonus, cap, duration } = DEMO.saturation;
    const mark = by.saturation.get(p);
    const stacks = mark?.until > now && mark.life === p.life ? mark.stacks : 0;
    amount *= 1 + Math.min(DEMO.saturation.maximum, stacks * bonus);
    by.saturation.set(p, { stacks: Math.min(cap, stacks + 1), until: now + duration, life: p.life });
  }
  // A Warden's Tether moves part of the damage onto the Warden.
  const warden = !p.sharing && Warden.tetheredBy(r, p, now);
  if (warden) {
    const moved = amount * DEMO.tether.share;
    amount -= moved;
    warden.sharing = true;
    applyDamage(r, warden, moved, warden.x, warden.y, blast, { pen, pierce, by, ult });
    warden.sharing = false;
  }
  // Brace takes a share off everything.
  if (p.braceUntil > now) amount *= 1 - DEMO.brace.cut;
  if (!execution && amount >= DEMO.era.minimum && Kit.has(p, "era") && !(p.cooldowns.era > now)) {
    amount *= 1 - DEMO.era.reduction;
    p.cooldowns.era = now + DEMO.era.cooldown;
  }
  const taken = (armor) => amount * (pierce ? 1 : 1 - armor + pen);
  if (p.capacitorUntil > now) {
    const { max, perPoint, breakdownPerPoint } = DEMO.capacitor,
      without = Kit.armor({ ...p, capacitorUntil: 0 }, now);
    p.capacitorAmp = Math.min(max, p.capacitorAmp + taken(without) * (p.breakdownUntil > now ? breakdownPerPoint : perPoint));
  }
  if (!nanite) amount = Math.max(1, Math.round(taken(Kit.armor(p, now, r.rocks))));
  // Arena guard goes first, then item shields, then supply health, then the hull.
  const guarded = Math.min(p.guardHp, amount),
    shielded = Math.min(p.barrierHp, amount - guarded),
    supplied = Math.min(p.bonusHp, amount - guarded - shielded),
    absorbed = guarded + shielded + supplied,
    damage = absorbed + Math.min(p.hp, amount - absorbed);
  p.guardHp -= guarded;
  p.barrierHp -= shielded;
  p.bonusHp -= supplied;
  p.fixUntil = 0;
  // Assault Turbine counts damage dealt within a few seconds.
  if (by && by.team !== p.team && Kit.has(by, "turbine")) {
    const { dealt, window, time } = DEMO.assault;
    if (now - by.assaultAt > window) by.assaultDealt = 0;
    if (!by.assaultDealt) by.assaultAt = now;
    by.assaultDealt += damage;
    if (by.assaultDealt >= dealt) {
      by.assaultDealt = 0;
      by.assaultUntil = now + time;
    }
  }
  p.hp -= damage - absorbed;
  p.matchStats.taken += damage;
  if (ability && damage) AbilityItems.contact(by, p, now, damage);
  if (by && by.team !== p.team) by.matchStats.dealt += damage;
  p.cloakUntil = 0;
  broadcast(r, { type: "damage", id: p.id, shield: guarded + shielded > 0, amount, x: x ?? p.x, y: y ?? p.y },
    by?.team !== p.team ? by : undefined, incoming);
  if (r.training) {
    r.training.record(p, damage, now);
    return damage;
  }
  if (p.hp <= 0) {
    p.alive = false;
    p.polarMove = null;
    p.polarCast = null;
    p.cutAt = 0;
    p.queue.length = 0;
    broadcast(r, { type: "death", id: p.id, by: by?.id });
    // Dielectric Breakdown deals no damage itself, so any kill during it counts.
    if (by && by.team !== p.team && (ult || by.breakdownUntil > now))
      by.matchStats.ultKills++;
    if (r.control) Control.death(r,p,by);
    else if (r.mode === "ffa") scoreKill(r, p, by, now);
    else {
      p.deaths++;
      if (by && by.team !== p.team) by.kills++;
      checkRound(r);
    }
  }
  return damage;
}
// Damage dealt by this tank, so free-for-all can credit the kill.
const hitBy =
  (owner, ability = true) =>
  (r, p, amount, x, y, blast, options) =>
    applyDamage(r, p, amount, x, y, blast, { ability, now: r.combatTime, ...options, by: owner });
function scoreKill(r, p, by, now) {
  const { kills, killPay, deathPay } = Kit.ffaRules(r);
  p.deaths++;
  p.credits += deathPay;
  leaveField(p, now);
  if (!by || by === p) return;
  by.kills++;
  by.credits += killPay;
  if (by.kills >= kills) finishFfa(r, now);
}
// Takes a tank out of the arena until its player is ready to come back.
function leaveField(p, now) {
  p.alive = p.ready = false;
  p.cutAt = p.hp = p.queue.length = 0;
  p.respawnAt = now + DEMO.ffa.respawn;
}
function finishFfa(r, now) {
  r.phase = "finished";
  r.winner = Kit.standings(tanks(r))[0].team;
  r.rematchAt = now + DEMO.ffa.rematch;
  for (const p of tanks(r)) {
    p.ready = false;
    p.queue.length = 0;
  }
}
// The open spawn farthest from any living tank.
function openSpawn(r) {
  const living = tanks(r).filter((t) => t.alive),
    room = (s) =>
      Math.min(9999, ...living.map((t) => Math.hypot(t.x - s.x, t.y - s.y)));
  return arena.spawns
    .map((s) => ({ ...s, room: room(s) + Math.random() }))
    .sort((a, b) => b.room - a.room)[0];
}
function enterField(r, p, now, keep) {
  arena.use(r.map, r.walls);
  p.alive = false;
  const { x, y } = openSpawn(r),
    angle = Math.atan2(2500 - y, 2500 - x);
  respawn(p, {
    ...keep,
    x,
    y,
    spawnX: x,
    spawnY: y,
    angle,
    bodyAngle: angle,
    spawnProtectedUntil: now + DEMO.ffa.protect,
  });
}
// Runs the free-for-all clock and brings destroyed tanks back.
function stepFfa(r, now) {
  if (r.phase === "finished") {
    if (now >= r.rematchAt) resetRound(r, true);
    return;
  }
  if (now >= r.startsAt + Kit.ffaRules(r).time) return finishFfa(r, now);
  for (const p of tanks(r)) {
    const { respawn: wait, idle } = DEMO.ffa,
      due = p.ready ? p.respawnAt : p.respawnAt + idle - wait;
    if (p.alive || !connected(p) || now < due) continue;
    // Cooldowns carry over, so being destroyed never refreshes an ultimate.
    const { credits, items, kills, deaths, cooldowns, matchStats } = p;
    enterField(r, p, now, { credits, items, kills, deaths, cooldowns, matchStats });
  }
}
// A round lasts until one team has no tanks left.
function checkRound(r) {
  if (r.control) return;
  if (r.phase && r.phase !== "fight") return;
  const alive = new Set(tanks(r).filter((p) => p.alive).map((p) => p.team));
  if (alive.size !== 1) return;
  [r.winner] = alive;
  r.phase = "buy";
  for (const p of tanks(r)) {
    const won = p.team === r.winner;
    if (won && ++p.wins >= (r.winTarget || 5)) r.phase = "finished";
    p.lossStreak = won ? 0 : p.lossStreak + 1;
    if (r.mode !== "random") p.credits += Kit.roundCredits(r.round || 1, p.lossStreak);
    p.ready = false;
    p.queue.length = 0;
  }
  if (r.phase === "finished") r.onVictory?.(r, "victory");
}
// A team that resigns loses the match on the spot.
function resign(r, team) {
  if (!r.live || r.mode === "ffa" || r.phase === "finished") return;
  r.winner = 1 - team;
  r.phase = "finished";
  r.resigned = team;
  for (const p of tanks(r)) {
    if (p.team === r.winner) p.wins = r.winTarget || 5;
    p.ready = false;
    p.queue.length = 0;
  }
}
// Roll only when the server starts a round. Tank selection, reconnects and
// ready toggles cannot reroll gear. Upgrades are granted at their full tier.
function randomPair(classId, round) {
  const tier = Kit.randomTier(round), items = [];
  const pool = Object.keys(Kit.store).filter(id => Kit.store[id][1] === tier);
  while (items.length < 2) {
    const choices = pool.filter(id => !Kit.restriction({ classId, items }, id, true));
    if (!choices.length) throw new Error("Missing compatible random duel items");
    items.push(choices[Math.floor(Math.random() * choices.length)]);
  }
  return items;
}
function resetRound(r, fresh = false) {
  if (fresh && r.rotation && r.rotationStarted) r.map = arena.nextArena(r);
  if (fresh && r.rotation) r.rotationStarted = true;
  r.drones =
    r.mode === "relay"
      ? [-1, 1].map((side, i) => ({
          id: i,
          x: 2500,
          y: 2500 + side * 160,
          side,
          // Sturdy enough that a bot can't clear both before you reach them.
          hp: 110,
          maxHp: 110,
          homeY: 2500 + side * 160,
        }))
      : [];
  r.phase = "fight";
  // A new match first shows who is playing which tank.
  // A rematch with the same pilots in the same tanks skips the intro.
  const lineup = [...r.players.values()].map((p) => p.id + ":" + p.classId).sort().join(",");
  const intro = fresh && r.mode !== "ffa" && lineup !== r.introLineup;
  if (fresh) r.introLineup = lineup;
  r.startsAt =
    Date.now() + COUNTDOWN + (intro ? INTRO : 0);
  r.pausedAt = r.stormTick = 0;
  r.resigned = null;
  r.round = fresh ? 1 : (r.round || 1) + 1;
  r.winner = null;
  for (const key of ["fields", "grenades", "missiles", "bullets", "picks", "rocks", "hive", "trips", "panes", "decoys"]) r[key] = [];
  r.walls = null;
  if (r.mode === "zones" || r.mode === "scrapyard") Control.start(r);
  if (r.mode === "ffa") {
    r.rematchAt = 0;
    for (const p of tanks(r)) p.alive = false;
    for (const p of tanks(r)) enterField(r, p, r.startsAt);
    return;
  }
  for (const p of r.players.values()) {
    respawn(p, {
      credits: fresh ? 0 : p.credits,
      wins: fresh ? 0 : p.wins,
      kills: fresh ? 0 : p.kills, deaths: fresh ? 0 : p.deaths,
      matchStats: fresh ? freshStats() : p.matchStats,
      lossStreak: fresh ? 0 : p.lossStreak,
      items: r.mode === "random" ? randomPair(p.classId, r.round) : fresh ? [] : p.items,
    }, r.map);
    if(r.mode==="scrapyard")p.spawnProtectedUntil=r.startsAt+1000;
  }
}
// Rebuilds a tank at its spawn. "keep" overrides the fresh values.
function respawn(p, keep, map) {
  Object.assign(p, makePlayer(p.ws, p.classId, p.team, p.lane, p.teamSize, map), {
    id: p.id,
    token: p.token,
    name: p.name,
    life: p.life + 1,
    lastProcessedInput: p.lastProcessedInput,
    ...keep,
  });
  p.maxHp = p.hp = Kit.health(p);
  p.landing = false;
  p.oilHit = p.oilStamp = p.cutAt = 0;
}
// Free-for-all players shop while their tank is out.
const shopping = (r, p) =>
  (r.control && r.phase === "fight" && (r.control.stage === "shop" || arena.atShop(p,r.control.ot,arena.zoneLayout(r.map)))) ||
  r.phase === "buy" || (r.mode === "ffa" && r.phase === "fight" && !p.alive);
function shopAction(r, p, m) {
  // A refused buy gets a reply, so the player hears and sees that it failed.
  const deny = (reason) => {
    if (m.type === "buy" && typeof m.item === "string" && p.ws?.readyState === 1)
      p.ws.send(JSON.stringify({ type: "buyDenied", item: m.item, reason }));
  };
  const closed = "The shop is closed right now.";
  if (r.mode === "random" && (m.type === "buy" || m.type === "refund")) return deny(closed);
  if (r.ranked && r.phase === "finished") return deny(closed);
  if(r.control?.stage&&!["gather","shop"].includes(r.control.stage))return deny(closed);
  if (r.control && r.phase==="fight" &&
      (m.type!=="buy" || m.life!==p.life || !r.control.elapsed)) return deny(closed);
  if (
    !r.started ||
    m.round !== r.round ||
    !(r.phase === "finished" || shopping(r, p))
  )
    return deny(closed);
  if (m.type === "edit" && shopping(r, p)) p.ready = false;
  if (p.ready) return deny("You're marked ready. Edit your loadout to buy.");
  // Receipts live for one shop visit. Respawning clears them, even in FFA.
  if (m.type === "refund" && shopping(r, p)) {
    const id = m.item;
    if (!p.items.includes(id) || !Object.hasOwn(p.purchases, id)) return;
    const parent = p.replacedItems[id] || Kit.store[id][5];
    delete p.replacedItems[id];
    p.items = p.items.filter((item) => item !== id);
    if (parent) p.items.push(parent);
    p.credits += p.purchases[id];
    delete p.purchases[id];
  }
  if (m.type === "buy" && shopping(r, p)) {
    if (typeof m.item !== "string" || !Object.hasOwn(Kit.store, m.item)) return;
    const blocked = Kit.restriction(p, m.item);
    if (blocked) return deny(blocked);
    const paid = Kit.price(p, m.item);
    if (p.credits < paid) return deny("Not enough credits.");
    p.credits -= paid;
    p.purchases[m.item] = paid;
    const parent = Kit.parentItem(p, m.item);
    if (parent) {
      p.replacedItems[m.item] = parent;
      p.items = p.items.filter((id) => id !== parent);
    }
    p.items.push(m.item);
    if (r.control) {
      const before=p.maxHp;
      p.maxHp=Kit.health(p);
      p.hp=Math.min(p.maxHp,p.hp+Math.max(0,p.maxHp-before));
    }
    if (p.ws?.readyState === 1) p.ws.send(JSON.stringify({ type: "purchased", item: m.item, credits: p.credits, paid }));
  }
  if (m.type === "tank" && Kit.pickable(m.classId)) {
    p.classId = m.classId;
    if (r.mode === "random") return; // Previous gear expires on respawn.
    // Refund equipment the new tank cannot use.
    for (const id of p.items.filter((id) => !Kit.fits(p.classId, id))) {
      p.items = p.items.filter((item) => item !== id);
      p.credits += Kit.store[id][2];
      delete p.purchases[id];
      const parent = Kit.store[id][5];
      if (parent) delete p.purchases[parent];
    }
  }
  if (m.type === "ready") {
    p.ready = true;
    checkReady(r);
  }
}
function checkReady(r) {
  if (r.ranked && r.phase === "finished") return;
  const here = tanks(r).filter((t) => r.mode !== "ffa" || connected(t));
  if (["buy", "finished"].includes(r.phase) && here.every((t) => t.ready))
    resetRound(r, r.phase === "finished");
}

// A bonus that is still running carries over when the capacitor restarts.
function chargeCapacitor(p, time, now) {
  if (p.ampUntil <= now) p.capacitorAmp = 0;
  p.capacitorUntil = now + time;
  p.ampUntil = p.capacitorUntil + DEMO.capacitor.linger;
}
// Item shields don't stack: a new one tops up the old one.
function shieldUp(p, amount, time, now) {
  p.barrierHp = Math.max(p.barrierHp, amount);
  p.barrierUntil = Math.max(p.barrierUntil, now + time);
}
function dash(p, angle, now) {
  if (!startDash(p, angle, now)) return;
  p.dashHits.clear();
  if (Kit.has(p, "patch")) heal(p, p, Math.round(p.maxHp * DEMO.patch.share));
}
function action(r, p, m, now = Date.now()) {if(p.toss||p.mule||p.grabbed&&m.type!=="shoot")return;
  r.combatTime = now;
  arena.use(r.map, r.walls);
  if (
    !r.started ||
    (r.phase && r.phase !== "fight") ||
    now < r.startsAt ||
    !p.alive ||
    p.stunnedUntil > now ||
    m.life !== p.life
  )
    return;
  // An icicle has its own aim. Never redirect a scheduled burst round.
  if (Number.isFinite(m.angle) && m.type !== "icicle") p.angle = m.angle;
  // Attacking ends spawn protection. Dashing away does not.
  if (r.mode !== "scrapyard" && m.type !== "dash" && m.type !== "thrusters") p.spawnProtectedUntil = 0;
  if (p.thrusting && m.type !== "shoot") return;
  if (p.blitzEnd > now) return;
  // Mid-hop over its own wall, Mountaineer can only dash.
  if (p.vaultUntil > now && m.type !== "dash") return;
  // An EMP leaves only the gun and the dash.
  if (p.empUntil > now && !["shoot", "dash"].includes(m.type)) return;
  if (p.classId === "artillery") {
    if (m.type === "strike") return Special.queueStrike(r, p, m, now);
    if (m.type === "siege" && p.siegeReadyAt) {
      // Ignore an accidental double tap right after opening the map.
      if (now >= p.siegeReadyAt - DEMO.orbital.deploy + 400)
        Special.packUp(p, now);
      return;
    }
    if (p.siegeReadyAt || p.volleyEnd > now) return;
    if (m.type === "rocket") m = { ...m, type: "shoot" };
  }
  if (Kit.actives.includes(m.type)) {
    if (!Kit.has(p, m.type) || p.cooldowns[m.type] > now) return;
    if (m.type === "thrusters") {
      if (p.hopTicks || p.dashTicks || p.polarMove || p.stampeding || p.braceUntil > now ||
          p.snaredUntil > now || p.magneticUntil > now || p.airUntil > now) return;
      const spot = thrusterTarget(p, p.angle, others(r, p));
      if (!spot) return;
      p.hopX = spot.x;
      p.hopY = spot.y;
      p.thrusting = true;
      p.hopTicks = DEMO.hop.ticks;
      p.airUntil = now + p.hopTicks * STEP * 1000;
      p.cooldowns.thrusters = now + DEMO.thrusters.cooldown;
    } else if (m.type === "seeking") {
      p.seekingUntil = now + 3000;
      p.cooldowns.seeking = now + DEMO.seeking.cooldown;
    } else if (m.type === "emp") {
      const { radius, grow, cooldown } = DEMO.emp;
      Special.zone(r, p, "emp", radius, grow + 100, now).hit = {};
      p.cooldowns.emp = now + cooldown;
      broadcast(r, { type: "emp", id: p.id, x: p.x, y: p.y });
    } else if (m.type === "fixer") {
      p.fixUntil = now + DEMO.fixer.time;
      p.fixNext = now;
      p.cooldowns.fixer = now + DEMO.fixer.cooldown;
    } else if (m.type === "smoke") {
      const { radius, time, cooldown } = DEMO.smoke;
      Special.zone(r, p, "smoke", radius, time, now);
      p.cooldowns.smoke = now + cooldown;
    } else if (m.type === "saboflage") {
      p.cloakUntil = now + DEMO.saboflage.time;
      p.cooldowns.saboflage = now + DEMO.saboflage.cooldown;
    } else {
      Special.zone(r, p, "gatling", 520, 5000, now);
      p.cooldowns.gatling = now + 25000;
    }
    return;
  }
  const ult = Kit.ultimates[p.classId];
  if (m.type === ult[1]) {
    if (p.cooldowns[m.type] > now || Kit.ultLocked(r.startsAt, now)) return;
    // Swarm needs a drone out.
    if (m.type === "swarm" && !Hive.mine(r, p).length) return;
    // Polar Flip grants Reserve only when its delayed swap resolves.
    if (m.type !== "flip" && Kit.has(p, "reserve")) shieldUp(p, DEMO.reserve.shield, DEMO.reserve.time, now);
    if (["flashover", "railgun"].includes(m.type)) {
      p.matchStats.ultimates++;
      p.cooldowns[m.type] = now + Kit.ultCooldown(p, ult[2]);
      if (m.type === "flashover") {
        Special.igniteOil(r, p, now);
        p.rushUntil = Math.max(p.rushUntil, now + 2000 * Kit.duration(p));
      } else {
        // Swap to the railgun: it's ready after "swap", for one shot within "window".
        const { swap, window } = Kit.demo.rail;
        p.railReadyAt = now + swap;
        p.railUntil = now + swap + window * Kit.duration(p);
      }
      broadcast(r, { type: "ability", name: m.type, id: p.id, x: p.x, y: p.y });
      return;
    }
  }
  if (m.type === "dash") {
    dash(p, p.angle, now);
    return;
  }

  // With the railgun up, a click fires it after a short delay; the gun is stowed.
  if (m.type === "shoot" && p.railUntil > now) {
    if (now >= p.railReadyAt && !p.railFireAt) {
      p.railFireAt = now + Kit.demo.rail.delay;
      broadcast(r, { type: "railCharge", id: p.id, x: p.x, y: p.y, angle: p.angle });
    }
    return;
  }
  const gap = Kit.interval(p, now),
    late = now - p.lastShot - gap;
  if (
    m.type === "shoot" &&
    now >= p.hammerSwingUntil &&
    !p.cutAt &&
    late >= 0
  ) {
    // Shots wait for the next simulation step. Carrying that wait over keeps
    // the true rate of fire, so small fire-rate bonuses count.
    if (p.classId === "lancer") {
      if (p.lanceOffUntil > now) return;
      p.lastShot = late < 25 ? now - late : now;
      Lancer.beam(r, p, now, gap, hitBy, broadcast);
      return;
    }
    if (p.classId === "warden") {
      p.lastShot = late < 25 ? now - late : now;
      Warden.beam(r, p, now, hitBy, broadcast);
      return;
    }
    if (p.classId === "flamer") {
      if (p.overheatUntil > now) return;
      const since = Math.min(gap * 2, now - p.lastShot);
      p.lastShot = late < 25 ? now - late : now;
      Flamer.flame(r, p, now, since, hitBy, broadcast);
      return;
    }
    // Juggernaut can't fire while it goes too fast.
    if (Kit.tooFast(p, now)) return;
    p.lastShot = late < 25 ? now - late : now;
    p.barrel *= -1;
    const fadeShot = r.training && p.fadeUntil > now;
    Ballistics.shoot(
      r, p, now, p, false,
      p.classId === "mirage" ? Mirage.shotBonus(p, now) : p.braceUntil > now ? Kit.demo.brace.gun : 1,
      fadeShot,
    );
    broadcast(r, { type: "shot", id: p.id });
    if (p.classId === "mountaineer") {
      p.burstLeft = DEMO.burst.rounds - 1;
      p.burstAt = now + DEMO.burst.gap;
    }
    return;
  }
  if (p.classId === "soldier") {
    const cooldown = (slot) => Kit.abilityCooldown(p, CLASS.soldier.abilities[slot][2]);
    if (m.type === "cut" && now - p.lastCut >= cooldown("first")) {
      p.lastCut = now;
      p.cooldowns.cut = now + cooldown("first");
      broadcast(r, { type: "cut", id: p.id, angle: p.angle });
      p.cutAt = now + 460;
      p.cutAngle = p.angle;
      return;
    }
    if (m.type === "shield" && now - p.lastShield >= cooldown("second")) {
      p.lastShield = now;
      p.cooldowns.shield = now + cooldown("second");
      p.shieldUntil = now + DEMO.shield.time * Kit.duration(p);
      broadcast(r, { type: "shield", id: p.id, duration: DEMO.shield.time * Kit.duration(p) });
      return;
    }
    if (m.type === "slam") Special.use(r, p, m, now, hitBy(p), broadcast);
  } else if (p.classId === "tesla") {
    if (m.type === "grenadeMode") {
      p.grenadeMode = m.value === "electric" ? "electric" : "magnetic";
      return;
    }
    if (
      m.type === "grenade" &&
      p.grenadeCharges > 0 &&
      Number.isFinite(m.x) &&
      Number.isFinite(m.y) &&
      Math.abs(m.x) < 10000 &&
      Math.abs(m.y) < 10000
    ) {
      p.grenadeCharges--;
      if (!p.grenadeRechargeAt) p.grenadeRechargeAt = now + Kit.abilityCooldown(p, DEMO.grenade.recharge);
      const tx = Number(m.x),
        ty = Number(m.y),
        dx = tx - p.x,
        dy = ty - p.y,
        dist = Math.max(1, Math.hypot(dx, dy)),
        d = Math.min((DEMO.grenade.range * Kit.reach(p)), dist),
        flight = 330 + 290 * (d / (DEMO.grenade.range * Kit.reach(p)));
      r.grenades.push({
        id: crypto.randomUUID(),
        owner: p.id,
        mode: p.grenadeMode,
        startX: p.x,
        startY: p.y,
        targetX: p.x + (dx / dist) * d,
        targetY: p.y + (dy / dist) * d,
        x: p.x,
        y: p.y,
        born: now,
        flightTime: flight,
        progress: 0,
      });
      broadcast(r, { type: "grenade_launch", id: p.id, mode: p.grenadeMode });
      return;
    }
    if (m.type === "capacitor" && now - p.lastCapacitor >= Kit.abilityCooldown(p, 7000)) {
      p.lastCapacitor = now;
      p.cooldowns.capacitor = now + Kit.abilityCooldown(p, 7000);
      chargeCapacitor(p, DEMO.capacitor.time * Kit.duration(p), now);
      broadcast(r, { type: "capacitor", id: p.id, until: p.capacitorUntil });
      return;
    }
    if (
      m.type === "breakdown" &&
      now - p.lastBreakdown >= Kit.ultCooldown(p, 24000)
    ) {
      p.matchStats.ultimates++;
      p.lastBreakdown = now;
      p.cooldowns.breakdown = now + Kit.ultCooldown(p, 24000);
      p.breakdownUntil = now + DEMO.capacitor.breakdown * Kit.duration(p);
      chargeCapacitor(p, DEMO.capacitor.breakdown * Kit.duration(p), now);
      p.cooldowns.capacitor = p.capacitorUntil;
      broadcast(r, { type: "breakdown", id: p.id, until: p.breakdownUntil });
      return;
    }
  } else if (p.classId === "mountaineer") Mountain.use(r, p, m, now, broadcast);
  else if (p.classId === "warden") Warden.use(r, p, m, now, broadcast);
  else if (p.classId === "sapper") Sapper.use(r, p, m, now, broadcast);
  else if (p.classId === "lodestone") Lodestone.use(r, p, m, now);
  else if (p.classId === "lancer") Lancer.use(r, p, m, now, broadcast);
  else if (p.classId === "mirage") Mirage.use(r, p, m, now, broadcast);
  else if (p.classId === "juggernaut") Juggernaut.use(r, p, m, now, broadcast);
  else if (p.classId === "hive") Hive.use(r, p, m, now, broadcast);
  else if (p.classId === "flamer") Flamer.use(r, p, m, now, hitBy, broadcast);
  else Special.use(r, p, m, now, hitBy(p), broadcast);
}
// A tank on a pad comes out beside its partner pad, facing the same way.
function teleport(r, p, now) {
  const { reach, exit, rest } = DEMO.portal;
  if (now < r.startsAt || now < (p.portReadyAt || 0) || p.airUntil > now || p.hopTicks > 0) return;
  const pad = arena.portals(now - r.startsAt).find((pad) => Math.hypot(p.x - pad.x, p.y - pad.y) < reach);
  if (!pad) return;
  const to = pad.partner,
    { x, y, w, h } = arena.bounds,
    angle = Math.atan2(y + h / 2 - to.y, x + w / 2 - to.x),
    out = { x: to.x + exit * Math.cos(angle), y: to.y + exit * Math.sin(angle) },
    spot = arena.clear(out.x, out.y) ? out : to;
  broadcast(r, { type: "teleport", id: p.id, x: p.x, y: p.y, toX: spot.x, toY: spot.y, color: pad.color });
  p.x = spot.x;
  p.y = spot.y;
  p.dashTicks = 0;
  p.portReadyAt = now + rest;
}
// Aegis Shield stops missiles that arrive from the front.
const shielded = (p, m, now) =>
  p.shieldUntil > now &&
  Math.cos(Math.atan2(m.y - p.y, m.x - p.x) - p.angle) > Kit.shieldCos(p);
// Every tank takes the same storm damage, ignoring armor. If it would destroy
// several at once, the one with the smallest share of its health left goes first.
function stepStorm(r, now) {
  const storm = r.training || r.control || r.mode === "ffa" ? null : Kit.storm(r.startsAt, now),
    { tick } = DEMO.storm;
  if (!storm || now - (r.stormTick || 0) < tick) return;
  r.stormTick = now;
  const from = (p) => Math.hypot(p.x - storm.x, p.y - storm.y);
  const caught = [...r.players.values()]
    .filter((p) => p.alive && Kit.outside(p, storm))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || from(b) - from(a));
  for (const p of caught)
    applyDamage(r, p, (storm.dps * tick) / 1000, p.x, p.y, false, {
      pierce: true,
    });
}
// The clock stops while a seat is empty, so a reconnect costs no round time.
function pause(r, now) {
  r.started = false;
  r.pausedAt ||= now;
}
function unpause(r, now) {
  if (r.pausedAt && r.startsAt) r.startsAt += now - r.pausedAt;
  r.pausedAt = 0;
}
function tick(r, now) {
  r.combatTime = now;
  if (r.mode === "ffa") stepFfa(r, now);
  if ((r.phase && r.phase !== "fight") || now < r.startsAt) return;
  arena.use(r.map, r.walls);
  if(r.control) Control.environment(r,now);
  Walls.regrow(r, now);
  const dt = STEP;
  for (const p of tanks(r)) if (p.alive) p.matchStats.ticks++;
  for (const d of r.drones || []) {
    const target = [...r.players.values()]
      .filter((p) => p.alive)
      .sort(
        (a, b) =>
          Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y),
      )[0];
    const near = target && Math.hypot(target.x - d.x, target.y - d.y) < 310;
    const x = near ? target.x : 2500 + 90 * Math.sin(now / 1800 + d.side),
      y = near ? target.y : d.homeY;
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist > 15) {
      arena.slide(
        d,
        d.x + ((x - d.x) / dist) * 80 * dt,
        d.y + ((y - d.y) / dist) * 80 * dt,
        18,
      );
    }
    if (near && dist < 45 && now > (d.nextHit || 0)) {
      applyDamage(r, target, 8);
      d.nextHit = now + 900;
    }
  }

  for (const p of tanks(r)) if (p.naniteTick <= now) AbilityItems.step(r, p, now, applyDamage);
  Lodestone.advance(r, now, broadcast, hitBy);
  for (const p of r.players.values()) {
    if (p.polarCast) {
      const released = Lodestone.step(r, p, now, broadcast, hitBy(p));
      if (released === "flip" && Kit.has(p, "reserve"))
        shieldUp(p, DEMO.reserve.shield, DEMO.reserve.time, now);
    }
    if (p.bonusHp && now >= p.supplyUntil) p.bonusHp = 0;
    if (p.barrierHp && now >= p.barrierUntil) p.barrierHp = 0;
    // Fix Er' Up repairs in steps of a quarter second.
    if (p.alive && p.fixUntil > now && now >= p.fixNext) {
      heal(p, p, DEMO.fixer.rate / 4);
      p.fixNext = now + 250;
    }
    const burn = DEMO.burn,
      burnAt = (p.burnTick || 0) + burn.tick;
    // Each Scorch stack occupies one quarter of the remaining cooling window.
    if (p.scorch > 0) {
      const { time, max } = DEMO.scorch;
      const remaining = Math.max(0, p.scorchUntil - now);
      p.scorch = Math.min(p.scorch, Math.ceil(remaining * max / time));
    }
    // Built-up Incendiary hits dissipate when the hits stop.
    if (p.burnStacks > 0 && now - (p.burnStackAt || 0) > burn.fade) {
      p.burnStacks--;
      p.burnStackAt = now - burn.fade + burn.decay;
    }
    if (p.alive && burnAt <= Math.min(now, p.burnUntil || 0)) {
      // Stepping by the interval keeps the rate exact between simulation steps.
      p.burnTick = now - burnAt < 100 ? burnAt : now;
      const burner = r.players.get(p.burnBy);
      const dealt = hitBy(burner, false)(r, p, burn.damage, p.x, p.y);
      if (dealt) AbilityItems.contact(burner, p, now, dealt);
    }
    if (p.alive && p.classId === "gunner") {
      // Stop firing while stunned or when inputs stop arriving.
      const active = p.firepowerUntil > now,
        firing =
          active &&
          p.input?.fire &&
          p.stunnedUntil <= now &&
          now - (p.inputAt || 0) < 150;
      p.miniSpin = clamp((p.miniSpin || 0) + (firing ? 0.085 : -0.045), 0, 1);
      p.miniAngle += p.miniSpin * STEP * 20;
      if (
        firing &&
        now - p.firepowerStart >= 900 &&
        p.miniSpin > 0.72 &&
        now - (p.miniLastShot || 0) >= 48
      ) {
        p.miniLastShot = now;
        Ballistics.minigun(r, p, now);
        broadcast(r, { type: "minigun_shot", id: p.id });
      }
    }
    if (p.cutAt && now >= p.cutAt) {
      p.cutAt = 0;
      for (const o of p.alive ? enemies(r, p) : []) {
        const a = Math.atan2(o.y - p.y, o.x - p.x) - p.cutAngle;
        if (
          Math.hypot(o.x - p.x, o.y - p.y) <= DEMO.cut.reach * Kit.reach(p) &&
          Math.cos(a) >= Math.cos(DEMO.cut.halfAngle * Kit.reach(p))
        )
        {
          hitBy(p)(r, o, 120);
          r.training?.signal("cutHit");
        }
      }
      if (p.alive) Hive.arc(r, p, p.cutAngle, DEMO.cut.reach * Kit.reach(p), DEMO.cut.halfAngle * Kit.reach(p), 120, broadcast, now);
      if (p.alive)
        Walls.slash(
          r,
          p,
          p.cutAngle,
          DEMO.cut.reach * Kit.reach(p),
          DEMO.cut.halfAngle * Kit.reach(p),
          CRATERS.cut,
        );
    }
  }
  for (const p of r.players.values()) {
    p.fromX = p.x;
    p.fromY = p.y;
    p.driveSpeed = 0;
  }
  for (const p of r.players.values()) {
    const input = p.queue.shift();
    if(p.mule){if(input){p.input=input;p.lastProcessedInput=input.seq;if(Number.isFinite(input.dash))r.control.rig.trigger=true}continue}
    // A pilot in another Mule seat steers that seat from inside.
    if(p.rider){if(input){p.input=input;p.lastProcessedInput=input.seq;if(Number.isFinite(input.dash))p.riderTrigger=true}continue}
    if(p.toss){if(input)p.lastProcessedInput=input.seq;continue}
    if(p.grabbed&&input){input.x=input.y=0;delete input.dash}
    if (input && Number.isFinite(input.dash)) dash(p, input.dash, now);
    // Dashes advance with inputs so the browser can predict them exactly.
    // A silent connection still finishes its dash.
    if (input || now - (p.inputAt || 0) > 150) {
      dashStep(p, others(r, p), now);
      // Smash & Dash hits each enemy once per dash.
      for (const t of p.dashTouch)
        if (t.team !== p.team && !p.dashHits.has(t)) {
          p.dashHits.add(t);
          // Ramming someone is an attack, so it ends your spawn protection.
          if (r.mode !== "scrapyard") p.spawnProtectedUntil = 0;
          hitBy(p, false)(r, t, DEMO.smash.damage);
          shieldUp(p, DEMO.smash.shield, DEMO.smash.time, now);
        }
      p.dashTouch.clear();
    }
    // Thruster flight advances even when input packets arrive late.
    if (p.thrusting || input || now - (p.inputAt || 0) > 150) {
      const thrust = p.thrusting;
      hopStep(p, input || { x: 0, y: 0 }, others(r, p));
      if (thrust) p.airUntil = now + p.hopTicks * STEP * 1000;
    }
    if (p.landing) p.airUntil = now + p.hopTicks * STEP * 1000;
    if (p.railFireAt && now >= p.railFireAt) {
      p.railFireAt = 0;
      p.railUntil = 0;
      if (p.alive) Special.fireRail(r, p, hitBy(p), broadcast, now);
    }
    if (p.alive) Special.stepPlayer(r, p, now, hitBy(p), broadcast);
    Hive.stepPlayer(r, p, now);
    Warden.stepPlayer(r, p, now);
    Flamer.stepPlayer(r, p, now, hitBy, broadcast);
    Mountain.stepPlayer(r, p, now, () => {
      Ballistics.shoot(r, p, now);
      broadcast(r, { type: "shot", id: p.id });
    });
    if (input && p.alive) {
      p.lastProcessedInput = input.seq;
      p.input = input;
      p.inputAt = now;
      Juggernaut.beforeMove(p, now);
      if (p.blitzEnd > now || p.stunnedUntil > now) continue;
      // A hop moves the tank by itself, toward its landing point.
      if (p.polarMove) p.angle = input.angle;
      else if (!p.hopTicks) {
        const previousTravel = p.trackTravel || 0;
        move(p, input, obstacles(p, others(r, p), now), Kit.speed(p, now));
        const speed = Math.round(((p.trackTravel || 0) - previousTravel) / STEP);
        p.matchStats.peak = Math.max(p.matchStats.peak, speed);
      }
      if (input.fire && p.classId !== "artillery")
        action(r, p, { type: "shoot", life: p.life, angle: input.angle }, now);
    }
    if (p.alive && !p.polarMove) teleport(r, p, now);
    if (p.classId === "tesla") {
      if (p.grenadeCharges < 2 && p.grenadeRechargeAt && now >= p.grenadeRechargeAt) {
        p.grenadeCharges++;
        p.grenadeRechargeAt = p.grenadeCharges < 2 ? now + Kit.abilityCooldown(p, DEMO.grenade.recharge) : 0;
      }
    }
  }
  // How fast each tank has been going, smoothed over about "pace" ms: a
  // Mirage that creeps along in short bursts stays under half speed.
  for (const p of r.players.values()) {
    const now = Math.hypot(p.x - p.fromX, p.y - p.fromY) / STEP;
    p.pace = (p.pace || 0) + (Math.min(now, 1000) - (p.pace || 0)) * Math.min(1, (STEP * 1000) / DEMO.fade.pace);
  }
  for (const p of r.players.values())
    if (p.alive && p.classId === "flanker") Flanker.step(r, p, now);
  Juggernaut.step(r, now, hitBy, broadcast);
  Mirage.step(r, now, broadcast);
  stepStorm(r, now);
  for (const p of r.players.values()) Latency.record(p, now);
  Ballistics.step(r, now, applyDamage, broadcast);
  Mountain.step(r, now, hitBy, broadcast);
  Hive.step(r, now, hitBy, broadcast);
  Sapper.step(r, now, broadcast);
  Lancer.step(r, now);
  Walls.expireRocks(r, now);
  for (const e of r.rockEvents?.splice(0) || []) {
    Sapper.salvage(r, e, now);
    broadcast(r, e);
  }
  for (let i = r.missiles.length - 1; i >= 0; i--) {
    const m = r.missiles[i],
      owner = r.players.get(m.owner);
    if (!owner?.alive) {
      r.missiles.splice(i, 1);
      continue;
    }
    const foes = enemies(r, owner),
      o = nearest(
        foes.filter((t) => !unseen(t, owner, r.fields, now)),
        m,
      );
    if (o) {
      const desired = Math.atan2(o.y - m.y, o.x - m.x);
      const d = Math.atan2(
        Math.sin(desired - m.angle),
        Math.cos(desired - m.angle),
      );
      const { turn } = DEMO.miniMissile;
      m.angle += clamp(d, -turn, turn);
    }
    const step = m.speed * dt;
    const origin = m.muzzle || m;
    const wall = arena.hit(
      origin.x,
      origin.y,
      m.x + Math.cos(m.angle) * step,
      m.y + Math.sin(m.angle) * step,
    );
    delete m.muzzle;
    if (
      foes.some((t) =>
        Ballistics.intercept(r, t, m.x, m.y, now, broadcast),
      ) ||
      wall
    ) {
      if (wall)
        broadcast(r, { type: "explosion", x: wall.x, y: wall.y, radius: 40 });
      if (wall) Walls.crater(r, wall, CRATERS.missile);
      r.missiles.splice(i, 1);
      continue;
    }
    m.x += Math.cos(m.angle) * step;
    m.y += Math.sin(m.angle) * step;
    const struck = nearest(foes, m);
    if (struck && Math.hypot(m.x - struck.x, m.y - struck.y) <= 43) {
      if (!shielded(struck, m, now)) {
        const { damage, dodge, graze } = DEMO.miniMissile,
          since = now - struck.dashAt,
          half = since <= graze;
        if (half)
          broadcast(r, {
            type: "dodge",
            x: struck.x,
            y: struck.y,
            full: since <= dodge,
          });
        if (since > dodge) {
          r.training?.signal("missileHit");
          hitBy(owner)(
            r,
            struck,
            half ? damage / 2 : damage,
            m.x,
            m.y,
            true,
          );
        }
      }
      broadcast(r, {
        type: "explosion",
        x: m.x,
        y: m.y,
        radius: 30,
      });
      Hive.zone(r, owner, m.x, m.y, 30, DEMO.miniMissile.damage, broadcast, now);
      r.missiles.splice(i, 1);
      continue;
    }
    // A missile that meets a drone bursts on it.
    if (Hive.zone(r, owner, m.x, m.y, 12, DEMO.miniMissile.damage, broadcast, now)) {
      broadcast(r, { type: "explosion", x: m.x, y: m.y, radius: 30 });
      r.missiles.splice(i, 1);
      continue;
    }
    if (now - m.born >= DEMO.miniMissile.life * Kit.reach(owner)) {
      broadcast(r, {
        type: "explosion",
        x: m.x,
        y: m.y,
        radius: 30,
      });
      r.missiles.splice(i, 1);
    }
  }
  for (let i = r.grenades.length - 1; i >= 0; i--) {
    const g = r.grenades[i];
    const thrower = r.players.get(g.owner);
    if (!thrower?.alive) {
      r.grenades.splice(i, 1);
      continue;
    }
    const t = clamp((now - g.born) / g.flightTime, 0, 1);
    g.progress = t;
    g.x = g.startX + (g.targetX - g.startX) * t;
    g.y = g.startY + (g.targetY - g.startY) * t;
    if (t >= 1) {
      r.fields.push({
        id: crypto.randomUUID(),
        owner: g.owner,
        mode: g.mode,
        x: g.targetX,
        y: g.targetY,
        radius:
          g.mode === "magnetic"
            ? DEMO.grenade.magneticRadius * Kit.reach(thrower)
            : DEMO.grenade.electricRadius * Kit.reach(thrower),
        born: now,
        end: now + (g.mode === "magnetic" ? DEMO.grenade.magneticTime : 3000) * Kit.duration(thrower),
        lastTick: 0,
      });
      broadcast(r, {
        type: "grenade_detonate",
        mode: g.mode,
        x: g.targetX,
        y: g.targetY,
      });
      r.grenades.splice(i, 1);
    }
  }
  for (let i = r.fields.length - 1; i >= 0; i--) {
    const f = r.fields[i];
    if (f.vent) continue;
    if (f.mode === "orbital" && now >= f.end) {
      const owner = r.players.get(f.owner);
      for (const target of owner ? enemies(r, owner) : []) {
        if (Math.hypot(target.x - f.x, target.y - f.y) > f.radius + 30)
          continue;
        hitBy(owner)(r, target, 100, f.x, f.y, true, { ult: true });
        if (target.mule) continue; // Orbital damage still lands.
        const angle = Math.atan2(target.y - f.y, target.x - f.x);
        arena.slide(
          target,
          target.x + 95 * Math.cos(angle),
          target.y + 95 * Math.sin(angle),
        );
      }
      if (owner) Hive.zone(r, owner, f.x, f.y, f.radius, 100, broadcast, now);
      Walls.crater(r, f, CRATERS.orbital);
      broadcast(r, { type: "explosion", x: f.x, y: f.y, radius: f.radius });
    }
    if (now >= f.end || !r.players.get(f.owner)?.alive) {
      r.fields.splice(i, 1);
      continue;
    }
    const owner = r.players.get(f.owner);
    if (!["magnetic", "electric"].includes(f.mode)) {
      // Oil that a Flamer set alight burns that Flamer's enemies instead.
      const by = (f.mode === "oil" && f.litBy && r.players.get(f.litBy)?.alive && r.players.get(f.litBy)) || owner;
      Special.stepField(r, f, by, now, hitBy(by), broadcast);
      continue;
    }
    const shocks = f.mode === "electric" && now - f.lastTick >= 250;
    if (shocks) {
      f.lastTick = now;
      Hive.zone(r, owner, f.x, f.y, f.radius, DEMO.grenade.electricDamage, broadcast, now);
    }
    for (const o of enemies(r, owner)) {
      if (o.airUntil > now || (f.mode === "magnetic" && Lodestone.grounded(o))) continue;
      const dx = o.x - f.x,
        dy = o.y - f.y,
        dist = Math.hypot(dx, dy);
      if (dist > f.radius + 30) continue;
      if (f.mode === "magnetic") {
        AbilityItems.contact(owner, o, now);
        o.magneticUntil = now + 40;
        o.dashTicks = 0;
        const nx = dist > 1 ? dx / dist : 1,
          ny = dist > 1 ? dy / dist : 0,
          tx = -ny,
          ty = nx,
          str = 1 - clamp(dist / f.radius, 0, 1);
        arena.slide(
          o,
          o.x + tx * (162 + 108 * str) * dt - nx * (84 + 144 * str) * dt,
          o.y + ty * (162 + 108 * str) * dt - ny * (84 + 144 * str) * dt,
        );
      } else {
        o.electricUntil = now + 40;
        if (shocks) {
          hitBy(owner)(r, o, DEMO.grenade.electricDamage, o.x, o.y);
        }
      }
    }
  }
  if (r.control) Control.step(r,respawn);
}
module.exports = {
  snapshot,
  roomCode,
  makePlayer,
  action,
  tick,
  primaryDamage: Ballistics.primaryDamage,
  shopAction,
  resetRound,
  pause,
  unpause,
  respawn,
  killOwned,
  applyDamage,
  checkRound,
  checkReady,
  resign,
  leaveField,
  connected,
  hostOf,
};
