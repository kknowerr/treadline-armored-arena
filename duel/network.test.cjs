const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { WebSocket } = require("ws");
const {
  makePlayer,
  action,
  tick,
  shopAction,
  primaryDamage,
  resetRound,
  pause,
  unpause,
} = require("./combat.cjs");
const { move } = require("./motion.js");
const arena = require("./map.js");

test("authoritative primary damage falls off to a bounded floor", () => {
  assert.deepEqual(
    [0, 240, 570, 900, 1400].map((d) => primaryDamage(18, d)),
    [18, 18, 14, 9, 9],
  );
});

test("collision and movement are shared; shot damage and respawn stay authoritative", () => {
  const a = makePlayer(null, "soldier", 0),
    b = makePlayer(null, "tesla", 1);
  const r = {
    started: true,
    round: 1,
    phase: "fight",
    players: new Map([
      [a.id, a],
      [b.id, b],
    ]),
    bullets: [],
    missiles: [],
    fields: [],
    grenades: [],
  };
  b.x = a.x + 61;
  move(a, { x: 1, y: 0, angle: 0 }, b, 240);
  assert.equal(a.x, a.spawnX);
  b.x = a.x + 155;
  b.hp = 10;
  a.queue.push({ seq: 1, x: 0, y: 0, angle: 0, fire: true });
  action(r, b, { type: "shoot", angle: Math.PI, life: b.life });
  const now = Date.now();
  for (let i = 0; i < 25; i++) tick(r, now + i * 17);
  assert.equal(a.lastProcessedInput, 1);
  assert.equal(b.alive, false);
  assert.equal(r.phase, "buy");
  // Both players earn the same amount.
  assert.equal(a.credits, 2);
  assert.equal(b.credits, 2);
  shopAction(r, b, { type: "buy", item: "fortress", round: 1 });
  assert.equal(b.items.length, 0);
  for (let i = 0; i < 2; i++) {
    shopAction(r, a, { type: "buy", item: "sleeve", round: 1 });
    assert.equal(a.credits, 0);
  }
  for (const p of [a, b]) shopAction(r, p, { type: "ready", round: 1 });
  assert.equal(r.round, 2);
  assert.equal(r.phase, "fight");
  assert.deepEqual(a.items, ["sleeve"]);
  assert.equal(b.life, 2);
  assert.equal(b.hp, b.maxHp);
  action(r, b, { type: "grenade", life: 1, x: a.x, y: a.y });
  assert.equal(r.grenades.length, 0);
});

test(
  "two seats, spectator rejection, reconnect, and explicit room cleanup",
  { timeout: 10000 },
  async (t) => {
    const proc = spawn(process.execPath, [require.resolve("./host.cjs")], {
      env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const clients = [];
    t.after(() => {
      for (const ws of clients) ws.terminate();
      proc.kill();
    });
    const [log] = await once(proc.stdout, "data"),
      port = String(log).match(/localhost:(\d+)/)[1];
    async function connect() {
      const ws = new WebSocket("ws://127.0.0.1:" + port + "/play");
      clients.push(ws);
      await once(ws, "open");
      return ws;
    }
    function request(ws, packet, type) {
      return new Promise((resolve) => {
        const handle = (raw) => {
          const m = JSON.parse(raw);
          if (m.type === type) {
            ws.off("message", handle);
            resolve(m);
          }
        };
        ws.on("message", handle);
        ws.send(JSON.stringify(packet));
      });
    }
    const a = await connect(),
      b = await connect(),
      c = await connect();
    const host = await request(
      a,
      { type: "create", classId: "soldier", winTarget: 30, name: "  Ace\u202e\n  of   tanks and more " },
      "joined",
    );
    const guest = await request(
      b,
      { type: "join", code: host.code, classId: "tesla" },
      "joined",
    );
    const { players, winTarget } = await request(a, { type: "ping", sent: 1 }, "state");
    assert.equal(winTarget, 30);
    assert.deepEqual(
      players.map((p) => p.name),
      ["Ace of tanks and", "Player"],
    );
    assert.match(
      (await request(c, { type: "join", code: host.code }, "error")).detail,
      /taken/,
    );
    b.terminate();
    await once(b, "close");
    const resumed = await request(
      c,
      { type: "resume", code: guest.code, token: guest.token },
      "joined",
    );
    assert.equal(resumed.id, guest.id);
    c.send(JSON.stringify({ type: "leave" }));
    a.send(JSON.stringify({ type: "leave" }));
    await request(a, { type: "ping", sent: 1 }, "pong");
    await request(c, { type: "ping", sent: 1 }, "pong");
    assert.match(
      (await request(c, { type: "join", code: guest.code }, "error")).detail,
      /not found/,
    );
  },
);

test("each new chassis has a working kit and server-owned ability cooldowns", () => {
  const Kit = require("./loadouts.js");
  for (const id of ["flanker", "scout", "gunner", "tracker"]) {
    const p = makePlayer(null, id, 0),
      o = makePlayer(null, "soldier", 1);
    const r = {
      round: 1,
      phase: "fight",
      started: true,
      players: new Map([
        [p.id, p],
        [o.id, o],
      ]),
      bullets: [],
      missiles: [],
      grenades: [],
      fields: [],
    };
    o.x = p.x + 110;
    for (const spec of Object.values(Kit.classes[id].abilities)) {
      action(r, p, { type: spec[1], angle: 0, life: p.life, range: 100 });
      assert(p.cooldowns[spec[1]] > Date.now(), spec[1]);
    }
    assert.equal(p.hp, Kit.classes[id].hp);
    if (id === "scout") {
      const now = Date.now();
      action(r, p, { type: "charge", life: p.life }, now);
      assert.equal(o.hp, o.maxHp);
      for (let i = 1; i <= 45; i++) tick(r, now + (i * 1000) / 60);
      assert(o.hp < o.maxHp);
    }
    if (id === "gunner") {
      assert(p.incendiaryUntil > Date.now());
      assert(p.firepowerUntil > Date.now());
      assert.equal(r.fields[0].mode, "station");
    }
    if (id === "flanker") {
      tick(r, Date.now() + 10);
      assert(p.wing && p.wing.until > Date.now());
      assert.equal(p.wingSide, 1);
    }
  }
});

test("Relay drones pay once for rocket splash; a rematch resets both builds", () => {
  const a = makePlayer(null, "artillery", 0),
    b = makePlayer(null, "enforcer", 1);
  const r = {
    started: true,
    mode: "relay",
    players: new Map([
      [a.id, a],
      [b.id, b],
    ]),
  };
  resetRound(r, true);
  r.startsAt = 0;
  assert.equal(r.drones.length, 2);
  for (const d of r.drones) {
    d.x = a.x + 12;
    d.y = a.y;
    d.hp = 55; // weak enough for one rocket; the test checks the splash pays once
  }
  action(r, a, { type: "rocket", life: a.life, angle: 0 });
  tick(r, Date.now());
  assert.equal(a.credits, 2);
  assert.equal(r.drones.length, 0);
  tick(r, Date.now());
  assert.equal(a.credits, 2);
  r.phase = "buy";
  a.credits = 10;
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round });
  assert.equal(a.credits, 10);
  assert(!a.items.includes("fortress"));
  a.credits++;
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round });
  for (const p of [a, b]) shopAction(r, p, { type: "ready", round: r.round });
  assert.equal(a.hp, Math.round(480 * 1.22));
  r.startsAt = 0;
  assert.equal(a.credits, 0);
  a.wins = 4;
  b.hp = 1;
  b.x = a.x + 70;
  action(r, a, { type: "rocket", life: a.life, angle: 0 });
  tick(r, Date.now());
  assert.equal(r.phase, "finished");
  for (const p of [a, b]) shopAction(r, p, { type: "ready", round: r.round });
  assert.equal(r.round, 1);
  assert.equal(a.wins, 0);
  assert.equal(a.hp, 480);
  assert.deepEqual(a.items, []);
  assert.equal(a.credits, 0);
});

test("Enforcer stages the demo hammer and Artillery deploys the four-shot mortar", () => {
  const a = makePlayer(null, "enforcer", 0),
    b = makePlayer(null, "artillery", 1);
  const r = {
    started: true,
    players: new Map([
      [a.id, a],
      [b.id, b],
    ]),
  };
  resetRound(r, true);
  r.startsAt = 0;
  const now = Date.now();
  const use = (p, type, age, extra = {}) =>
    action(r, p, { type, life: p.life, angle: 0, ...extra }, now + age);
  b.x = a.x + 150;
  use(a, "hammer", 0);
  assert(a.hammerReadied);
  // Pressing again before the hammer is ready does nothing.
  use(a, "hammer", 540);
  tick(r, now + 560);
  assert.equal(b.hp, b.maxHp);
  assert(a.hammerReadied);
  use(a, "hammer", 565);
  tick(r, now + 590);
  // Artillery's 6% armor class takes 70 down to 66.
  assert.equal(b.hp, b.maxHp - 66);
  assert(b.stunnedUntil > now + 1000);
  use(a, "frenzy", 600);
  assert.equal(a.frenzyUntil, now + 4600);
  use(a, "blitz", 620);
  assert.equal(a.blitzStart, now + 1220);
  tick(r, now + 1690);
  assert(a.hammerEmpowered);

  use(b, "mine", 1700);
  assert.equal(r.fields[0].mode, "mine");
  assert.equal(r.fields[0].x, b.x);
  use(b, "volley", 1800);
  for (let i = 0; i < 4; i++) tick(r, now + 2300 + i * 75);
  assert.equal(r.missiles.filter((m) => m.mini).length, 4);

  use(b, "siege", 3500);
  use(b, "rocket", 4000);
  // Targets can be queued anywhere on the map while the mortar deploys.
  for (let i = 0; i < 6; i++) use(b, "strike", 4000, { x: a.x, y: a.y });
  assert.equal(r.fields.filter((f) => f.mode === "orbital").length, 4);
  r.fields = r.fields.filter((f) => f.mode === "orbital");
  // The map closes with the last shot, and the tank is free right away.
  assert.equal(b.siegeReadyAt, 0);
  assert(b.cooldowns.siege > now + 4000);
  const hp = a.hp;
  tick(r, now + 4899);
  assert.equal(a.hp, hp);
  tick(r, now + 4900);
  // Enforcer's 9% armor class takes 100 down to 91.
  assert.equal(hp - a.hp, 91);
  tick(r, now + 6500);
  assert(!r.fields.some((f) => f.mode === "orbital"));
});

function duel(aClass = "soldier", bClass = "artillery") {
  const a = makePlayer(null, aClass, 0),
    b = makePlayer(null, bClass, 1);
  const r = {
    started: true,
    snapshotSeq: 0,
    players: new Map([
      [a.id, a],
      [b.id, b],
    ]),
  };
  resetRound(r, true);
  r.startsAt = 0;
  const start = Date.now();
  const use = (p, type, age = 0, angle = 0) =>
    action(r, p, { type, life: p.life, angle }, start + age);
  const advance = (from, steps) => {
    for (let i = 0; i < steps; i++) tick(r, start + from + (i * 1000) / 60);
  };
  // Scout's railgun: swap it in, click once it's up, and let the shot land.
  const rail = (p, age = 0, angle = 0) => {
    const { swap, delay } = require("./loadouts.js").demo.rail;
    use(p, "railgun", age, angle);
    use(p, "shoot", age + swap, angle);
    tick(r, start + age + swap + delay);
  };
  return { r, a, b, start, use, advance, rail };
}

test("cover blocks movement and stops shells without a ricochet; hop clears a barrier", () => {
  const { a, b, r, use, advance } = duel("flanker");
  a.x = 1980;
  a.y = 2300;
  move(a, { x: 0, y: -1, angle: -Math.PI / 2 }, b, 285);
  assert.equal(a.y, 2300);
  require("./motion.js").startHop(a, a.x, a.y - 340, [b]);
  advance(200, 50);
  assert(a.y < 2170);
  assert.equal(a.hopTicks, 0);
  // Fire between the two mirrored south/north concrete blocks.
  a.y = 2500;
  use(a, "shoot", 1000, -Math.PI / 2);
  advance(1000, 12);
  assert.equal(r.bullets.length, 0);
  advance(1200, 36);
  assert.equal(r.bullets.length, 0);
  assert.equal(b.hp, b.maxHp);
});

test("mine visibility is per seat, and rounds pass over a mine without destroying it or pinging", () => {
  const { snapshot } = require("./combat.cjs");
  const { a, b, r, use, advance, start } = duel("enforcer", "artillery");
  const wire = (p) =>
    (p.ws = {
      readyState: 1,
      bufferedAmount: 0,
      send(msg) {
        this.last = JSON.parse(msg);
      },
    });
  const aw = wire(a),
    bw = wire(b);
  b.x = a.x + 190;
  use(b, "mine");
  b.y += 280;
  snapshot(r, start + 1999);
  assert.equal(aw.last.fields.length, 1);
  snapshot(r, start + 2001);
  assert.equal(aw.last.fields.length, 0);
  assert.equal(bw.last.fields.length, 1);
  a.items = ["tracer"];
  use(a, "shoot", 1100);
  advance(1100, 12);
  // Mines can't be shot.
  assert.equal(r.fields.length, 1);
  assert.equal(a.ping, null);
  b.x = a.x + 150;
  b.y = a.y;
  use(a, "shoot", 8200);
  advance(8200, 6);
  assert(a.ping.until > start + 10600);
  snapshot(r, start + 8500);
  assert(aw.last.ping);
  assert.equal(bw.last.ping, null);
  snapshot(r, a.ping.until);
  assert.equal(aw.last.ping, null);
});

test("shop enforces prerequisites, prices, ammo exclusivity and active-item ownership", () => {
  const { a, b, r, use, advance, start } = duel();
  r.phase = "buy";
  a.credits = 40;
  b.credits = 20;
  const buy = (p, item) =>
    shopAction(r, p, { type: "buy", round: r.round, item });
  buy(a, "apt");
  assert.equal(a.credits, 40);
  buy(a, "caliber");
  buy(a, "apt");
  buy(a, "caliber");
  assert.deepEqual(a.items, ["apt"]);
  // The upgrade costs 7 less the 2 already paid for Enhanced Caliber.
  assert.equal(a.credits, 33);
  buy(a, "shrapnel");
  buy(a, "hesh");
  buy(b, "hesh");
  assert(!a.items.includes("hesh"));
  assert.equal(b.credits, 20);
  buy(a, "gatling");
  buy(a, "seeking");
  r.phase = "fight";
  use(b, "gatling");
  assert.equal(r.fields.length, 0);
  b.x = a.x + 240;
  use(a, "gatling");
  use(a, "gatling", 1);
  use(a, "seeking");
  advance(10, 1);
  assert.equal(r.fields.length, 1);
  assert.equal(r.bullets[0].kind, "turret");
  assert.equal(a.cooldowns.gatling, start + 25000);
  use(a, "shoot", 40);
  assert(r.bullets.some((p) => p.seeking));
  advance(40, 16);
  assert(b.hp < b.maxHp);
  assert.equal(a.cooldowns.seeking, start + 22000);
});

test("each chassis has an ultimate; the new class effects change actual combat", () => {
  const Kit = require("./loadouts.js");
  for (const id of Object.keys(Kit.classes)) {
    const { a, b, r, use, start, advance } = duel(id, "soldier");
    const type = Kit.ultimates[id][1];
    a.items = ["immersion", "reserve"];
    a.hp -= 100;
    if (id === "hive") use(a, "launch");
    b.x = a.x + 145;
    // Polar Flip needs a marked enemy.
    if (id === "lodestone") Object.assign(b, { pol: "red", polBy: a.id, polUntil: start + 9000 });
    use(a, type);
    if (id === "lodestone") {
      assert(!a.barrierHp);
      tick(r, start + Kit.demo.polarity.windup);
    }
    const hp = a.hp;
    assert.equal(a.barrierHp, Kit.demo.reserve.shield);
    use(a, type, id === "lodestone" ? Kit.demo.polarity.windup + 1 : 1);
    assert.equal(a.hp, hp);
    if (id === "artillery") {
      assert.equal(a.siegeRounds, 4);
      continue;
    }
    assert.equal(
      a.cooldowns[type],
      start + Kit.ultCooldown(a, Kit.ultimates[id][2]),
    );
    if (id === "gunner") assert(a.firepowerUntil > start);
    if (id === "soldier") {
      advance(10, Kit.demo.slam.ticks + 2);
      assert(r.fields.some((f) => f.mode === "slam"));
      assert.equal(a.guardHp, Kit.demo.slam.guard);
    }
    if (id === "flanker") {
      b.x = a.x + 70;
      advance(10, 1);
      assert.equal(b.maxHp - b.hp, 11);
      assert(r.fields.every((f) => f.mode === "oil" && f.burning));
    }
  }
});

test("shrapnel hits harder and slows up close, HESH splashes, and small blasts leave ERA ready", () => {
  const Kit = require("./loadouts.js");
  const { a, b, r, use, advance, start } = duel("soldier", "gunner");
  a.x = 2150;
  a.y = 2500;
  b.y = a.y;
  b.x = a.x + 300;
  a.items = ["shrapnel"];
  use(a, "shoot", 0);
  advance(0, 30);
  assert.equal(b.maxHp - b.hp, Math.round(Math.round(18 * 1.10) * 0.85));
  assert(Kit.speed(b, start + 500) < Kit.classes.gunner.speed);
  assert(!(Kit.speed(b, start + 1600) < Kit.classes.gunner.speed));
  b.hp = b.maxHp;
  a.x = 2150;
  a.y = 2500;
  b.x = a.x + 170;
  b.y = a.y;
  r.drones = [
    { id: "drone", hp: 55, x: b.x, y: b.y + 46, homeY: b.y, side: 1 },
  ];
  a.items = ["hesh"];
  b.items = ["era"];
  use(a, "shoot", 500);
  advance(500, 10);
  assert(b.hp < b.maxHp && !b.cooldowns.era);
  assert(r.drones[0].hp < 55);
  r.drones=[];
  const hp = b.hp;
  b.items = ["aps"];
  // Active Protection stops one missile of the volley. The other three land.
  a.classId = "artillery";
  use(a, "volley", 1500);
  advance(1500, 200);
  assert.equal(r.missiles.length, 0);
  assert(b.cooldowns.aps > Date.now());
  assert.equal(hp - b.hp, 3 * 23);
});

test("Soldier has no missile launcher", () => {
  const Kit = require("./loadouts.js");
  const { a, r, use } = duel("soldier", "scout");
  use(a, "missile");
  use(a, "guided");
  assert.equal(r.missiles.length, 0);
  const { secondary, mode } = Kit.classes.soldier.abilities;
  assert.equal(secondary ?? mode, undefined);
});

test("Gunner incendiary rounds ignite after ten hits and the minigun spins up", () => {
  const { a, b, r, use, advance, start } = duel("gunner", "soldier");
  a.x = 2150;
  a.y = 2500;
  b.x = a.x + 170;
  b.y = a.y;
  use(a, "incendiary");
  assert(a.incendiaryUntil > Date.now());
  for (let i = 0; i < 10; i++) {
    assert.equal(b.burnStacks || 0, i);
    assert(!(b.burnUntil > 0));
    use(a, "shoot", i * 200);
    advance(i * 200, 12);
  }
  assert(b.burnUntil > Date.now());
  assert.equal(b.burnStacks, 0);
  const hp = b.hp;
  advance(1700, 70);
  assert(b.hp <= hp - 10);
  r.bullets = [];
  use(a, "firepower", 3000);
  assert(a.firepowerUntil > Date.now() + 3000);
  const hold = (from, steps) => {
    for (let i = 0; i < steps; i++) {
      const t = start + from + (i * 1000) / 60;
      a.queue.push({ seq: i, fire: true, angle: 0, x: 0, y: 0 });
      tick(r, t);
    }
  };
  // With the main barrels quiet, minigun rounds alone never add to the fire.
  a.lastShot = start + 60000;
  const beforeMinigun = b.hp;
  hold(3000, 90);
  assert(b.hp < beforeMinigun);
  assert(a.incendiaryUntil > start + 3000);
  // The cooldown starts when the rounds run out.
  assert.equal(a.cooldowns.incendiary, a.incendiaryUntil + 9000);
  assert.equal(b.burnStacks, 0);
  a.lastShot = 0;
  assert(a.miniSpin > 0.72);
  assert(a.miniLastShot >= a.firepowerStart + 900);
  // A stunned or silent Gunner stops shooting even with fire last held.
  a.stunnedUntil = start + 5000;
  advance(4600, 10);
  const last = a.miniLastShot;
  advance(4800, 20);
  assert.equal(a.miniLastShot, last);
});

test("Scout blinks through cover but never lands inside it", () => {
  const arena = require("./map.js");
  const { a, use } = duel("scout", "soldier");
  a.x = 2225;
  a.y = 2200;
  use(a, "blink");
  assert.equal(a.x, 2465);
  const b = duel("scout", "soldier");
  b.a.x = 1905;
  b.a.y = 2235;
  b.use(b.a, "blink");
  // This block is too wide to clear, so the tank stays on open ground.
  assert(b.a.x < 1915 && arena.clear(b.a.x, b.a.y));
});

test("on touch the railgun fires when the finger lifts, aimed where it let go", async () => {
  const { railTap } = await import("./rail-tap.js");
  const t = railTap();
  // Without the railgun, the aim stick holds the trigger as before.
  assert.equal(t.press(false), false);
  assert.equal(t.release(), false);
  assert.equal(t.take(true), false);
  // Pressing never fires. Lifting fires once.
  assert.equal(t.press(true), true);
  assert.equal(t.take(true), false);
  assert.equal(t.release(), true);
  assert.equal(t.take(true), true);
  assert.equal(t.take(true), false);
  // A tap during the swap-in waits for the gun, then fires once.
  t.press(true);
  t.release();
  assert.equal(t.take(true, false), false);
  assert.equal(t.take(true, true), true);
  // A cancelled touch, or a gun that is gone, never fires.
  t.press(true);
  t.release(true);
  assert.equal(t.take(true), false);
  t.press(true);
  t.release();
  assert.equal(t.take(false), false);
  assert.equal(t.take(true), false);
  t.press(true);
  t.reset();
  assert.equal(t.release(), false);

  // One fire sample on release, after aiming while held, hits along that aim.
  const { a, b, r, use, start } = duel("scout", "gunner");
  a.x = 2200;
  b.x = 2400;
  a.y = b.y = 2200;
  use(a, "railgun", 0, 0);
  a.queue.push({ seq: 1, x: 0, y: 0, angle: 0, fire: true });
  tick(r, start + 1017);
  assert(a.railFireAt > 0);
  a.queue.push({ seq: 2, x: 0, y: 0, angle: 0, fire: false });
  tick(r, start + 1150);
  assert.equal(b.maxHp - b.hp, 125);
  assert.equal(a.railUntil, 0);
});

test("railgun swaps in for 1s, then fires 0.1s after a click along the aim and pierces cover for 125", () => {
  for (const [angle, damage] of [
    [0, 125],
    [0.5, 0],
    [Math.PI, 0],
  ]) {
    const { a, b, r, use, advance, start } = duel("scout", "gunner");
    a.x = 2200;
    b.x = 2400;
    a.y = b.y = 2200;
    use(a, "railgun", 0, angle);
    // Still swapping: a click does nothing, and the gun is stowed.
    r.bullets = [];
    use(a, "shoot", 500, angle);
    assert.equal(r.bullets.length, 0);
    assert.equal(a.railFireAt, 0);
    use(a, "shoot", 1000, angle);
    tick(r, start + 1050);
    assert.equal(b.maxHp - b.hp, 0);
    tick(r, start + 1100);
    assert.equal(b.maxHp - b.hp, damage);
    // One shot per swap, and the ultimate is on cooldown.
    use(a, "railgun", 1200, 0);
    assert.equal(a.railUntil, 0);
  }
  // The shot must be taken within 5s of the swap finishing.
  const { a, b, r, use, start } = duel("scout", "gunner");
  a.x = 2200;
  b.x = 2400;
  a.y = b.y = 2200;
  use(a, "railgun", 0, 0);
  use(a, "shoot", 6100, 0);
  tick(r, start + 6300);
  assert.equal(b.hp, b.maxHp);
});

test("Aegis Shield stops missiles from the front but not from behind", () => {
  for (const [facing, blocked] of [
    [Math.PI, true],
    [0, false],
  ]) {
    const { a, b, r, use, advance } = duel("artillery", "soldier");
    b.x = a.x + 300;
    use(a, "volley");
    advance(0, 36);
    use(b, "shield", 600, facing);
    advance(600, 100);
    assert.equal(r.missiles.length, 0);
    assert.equal(b.maxHp - b.hp, blocked ? 0 : 25 + 27 + 29 + 31);
  }
});

test("steady movement dodges mini missiles for fast tanks and at range", () => {
  for (const [tank, gap, dodged, movingEarly = 0] of [
    ["scout", 200, false], // The shorter windup catches even Scout up close.
    ["scout", 400, true],
    ["soldier", 400, false],
    // Preserve the original dodge checks with the same 500ms of movement.
    ["scout", 200, true, 250],
    ["soldier", 400, true, 250],
    ["soldier", 200, false],
  ]) {
    const { a, b, r, use, start } = duel("artillery", tank);
    a.x = 2400;
    b.x = a.x + gap;
    a.y = b.y = 3100;
    use(a, "volley", movingEarly);
    for (let i = 0; i < 220; i++) {
      b.queue.push({ seq: i + 1, x: 0, y: -1, angle: 0, fire: false });
      a.angle = Math.atan2(b.y - a.y, b.x - a.x);
      tick(r, start + (i * 1000) / 60);
    }
    assert.equal(r.missiles.length, 0);
    assert.equal(b.hp === b.maxHp, dodged, tank + " at " + gap);
  }
});

test("nobody can act or move until the round countdown ends", () => {
  const { a, b, r, start, use } = duel("scout", "soldier");
  resetRound(r);
  const from = a.x;
  assert(r.startsAt >= start + 3000);
  use(a, "railgun", 1000);
  a.queue.push({ seq: 1, x: -1, y: 0, angle: 0, fire: true });
  tick(r, start + 1000);
  assert.equal(b.hp, b.maxHp);
  assert.equal(a.x, from);
  tick(r, r.startsAt);
  assert(a.x < from);
  action(r, a, { type: "railgun", angle: 0, life: a.life }, r.startsAt + 5000);
  action(r, a, { type: "shoot", angle: 0, life: a.life }, r.startsAt + 6000);
  tick(r, r.startsAt + 6100);
  assert.equal(b.maxHp - b.hp, 125);
});

test("grass hides a tank from the opponent's snapshot and from homing weapons", () => {
  const { snapshot } = require("./combat.cjs");
  const arena = require("./map.js");
  const { a, b, r, use, advance, start } = duel("soldier", "scout");
  const wire = (p) =>
    (p.ws = {
      readyState: 1,
      bufferedAmount: 0,
      send(msg) {
        this.last = JSON.parse(msg);
      },
    });
  const aw = wire(a),
    bw = wire(b);
  const seen = (w, p) => {
    snapshot(r, start);
    return w.last.players.find((q) => q.id === p.id);
  };
  arena.use("yard");
  for (const [x, y, w, h] of arena.grass)
    assert(arena.clear(x + w / 2, y + h / 2));
  assert.equal(seen(aw, b).x, b.x);
  Object.assign(b, { x: 2500, y: 1970 });
  Object.assign(a, { x: 2500, y: 2350 });
  assert.equal(seen(aw, b).hidden, true);
  assert.equal(seen(aw, b).x, null);
  assert.equal(seen(bw, b).x, 2500);
  assert.equal(seen(bw, a).x, 2500);
  // Guided rounds cannot track a hidden tank.
  a.items = ["seeking"];
  use(a, "seeking");
  use(a, "shoot", 1, -Math.PI / 2 - 0.4);
  advance(1, 12);
  assert.equal(r.bullets[0].angle, -Math.PI / 2 - 0.4);
  // Entering the same patch or almost touching reveals the tank.
  Object.assign(a, { x: 2400, y: 1900 });
  assert.equal(seen(aw, b).x, 2500);
  Object.assign(a, { x: 2500, y: 2060 });
  assert.equal(seen(aw, b).x, 2500);
});

test("guided rounds curve onto a target well off the aim line", () => {
  for (const [items, hits] of [
    [["seeking"], true],
    [[], false],
  ]) {
    const { a, b, use, advance } = duel("soldier", "scout");
    b.x = a.x + 500;
    a.items = items;
    use(a, "seeking");
    use(a, "shoot", 1, 0.5);
    advance(1, 60);
    assert.equal(b.hp < b.maxHp, hits);
  }
});

test("HESH ignores falloff and plate targeting pushes armor below zero", () => {
  const Kit = require("./loadouts.js");
  const shot = (items, distance) => {
    const { a, b, use, advance } = duel("soldier", "scout");
    a.x = 1850;
    b.x = a.x + distance;
    a.items = items;
    use(a, "shoot");
    advance(0, 60);
    return b.maxHp - b.hp;
  };
  assert.equal(shot(["hesh"], 900), shot(["hesh"], 150));
  assert(shot([], 900) < shot([], 150));
  assert.equal(shot(["apt"], 150), Math.round(18 * 1.15));
  const { a, b } = duel("soldier", "scout");
  a.items = ["apt"];
  assert.equal(Kit.penetration(a).toFixed(4), "0.1500");
  // No tank has penetration of its own.
  for (const classId of Object.keys(Kit.classes))
    assert.equal(Kit.penetration({ classId, items: [] }), 0);
});

test("armor class sources multiply together and never reach immunity", () => {
  const Kit = require("./loadouts.js");
  const { b } = duel("soldier", "gunner");
  const left = (...shares) => shares.reduce((n, share) => n * (1 - share), 1);
  const near = (actual, expected) => assert(Math.abs(actual - expected) < 1e-9);
  b.items = ["fidelity", "fortress"];
  near(Kit.armor(b), 1 - left(0.15, 0.07, 0.05));
  b.classId = "tesla";
  b.items = ["bulwarkPlate", "fortress"];
  near(Kit.armor(b), 1 - left(0.05, 0.15, 0.05));
  b.capacitorUntil = 10;
  near(Kit.armor(b, 5), 1 - left(0.05, 0.15, 0.05, 0.25));
  near(Kit.armor(b, 11), 1 - left(0.05, 0.15, 0.05));
});

test("Capacitor Mode turns damage taken into stronger shots, then fades", () => {
  const { a, b, r, use, advance, start } = duel("soldier", "tesla");
  b.x = a.x + 190;
  use(b, "capacitor");
  assert.equal(b.capacitorUntil, start + 3000);
  assert.equal(b.ampUntil, start + 5000);
  const shot = (age) => {
    use(b, "shoot", age, Math.PI / 2);
    return r.bullets.at(-1).damage;
  };
  const base = shot(1);
  use(a, "cut", 2);
  advance(463, 1);
  // Tesla's own 5% armor leaves 114 of 120. The capacitor takes a quarter off.
  assert.equal(b.maxHp - b.hp, 85);
  assert.equal(b.capacitorAmp.toFixed(4), (114 * 0.0019).toFixed(4));
  assert.equal(shot(600).toFixed(4), (base * (1 + 114 * 0.0019)).toFixed(4));
  assert(shot(4900) > base);
  assert.equal(shot(5100), base);
  b.lastBreakdown = 0;
  b.grenadeCharges = 0;
  b.grenadeRechargeAt = start + 9000;
  use(b, "breakdown", 6000);
  assert.equal(b.capacitorAmp, 0);
  assert.equal(b.breakdownUntil, start + 11000);
  assert.equal(b.capacitorUntil, start + 11000);
  // The ultimate leaves grenades to recharge as usual.
  assert.equal(b.grenadeCharges, 0);
  assert.equal(b.grenadeRechargeAt, start + 9000);
});

test("a well-timed dash cancels or halves mini missile damage", () => {
  for (const [age, expected] of [
    [100, 0],
    [500, 12],
    [900, 25],
  ]) {
    const { a, b, r, advance } = duel("artillery", "soldier");
    b.x = a.x + 200;
    const now = Date.now();
    b.dashAt = now - age;
    r.missiles.push({
      id: "m",
      owner: a.id,
      angle: 0,
      speed: 300,
      mini: true,
      x: b.x - 40,
      y: b.y,
      born: now,
    });
    tick(r, now);
    assert.equal(r.missiles.length, 0);
    assert.equal(b.maxHp - b.hp, expected);
  }
});

test("a triggered mine shows its blast to both players", () => {
  const { a, b, r, use, advance } = duel("artillery", "soldier");
  const sent = [];
  for (const p of [a, b])
    p.ws = { readyState: 1, bufferedAmount: 0, send: (m) => sent.push([p, JSON.parse(m)]) };
  b.x = a.x + 400;
  use(a, "mine");
  b.x = a.x + 70;
  advance(700, 2);
  assert.equal(b.maxHp - b.hp, Math.round(95 * 0.92));
  const blasts = sent.filter(([, m]) => m.type === "explosion");
  assert.deepEqual(blasts.map(([p]) => p.id).sort(), [a.id, b.id].sort());
  assert.equal(blasts[0][1].radius, 118);
});

test("a remote charge fades for the opponent and blink tells both players its path", () => {
  const { snapshot } = require("./combat.cjs");
  const { a, b, r, use, start } = duel("scout", "soldier");
  const seen = [];
  b.ws = {
    readyState: 1,
    bufferedAmount: 0,
    send: (msg) => seen.push(JSON.parse(msg)),
  };
  use(a, "charge");
  snapshot(r, start + 1900);
  assert.equal(seen.at(-1).fields.length, 1);
  snapshot(r, start + 2100);
  assert.equal(seen.at(-1).fields.length, 0);
  assert.equal(r.fields.length, 1);
  const x = a.x;
  use(a, "blink");
  const blink = seen.find((m) => m.name === "blink");
  assert.equal(blink.from.x, x);
  assert.equal(blink.x, a.x);
  assert(a.x > x);
});

test("main guns hit their DPS targets in the 60 Hz simulation", () => {
  const Kit = require("./loadouts.js");
  const targets = {
    soldier: 91,
    tesla: 82,
    enforcer: 64,
    flanker: 110,
    scout: 103,
    gunner: 105,
  };
  for (const [id, target] of Object.entries(targets)) {
    const { r, a, b, start } = duel(id, "scout");
    b.maxHp = b.hp = 1e6;
    // Isolate the main gun from autonomous partner fire.
    if (id === "flanker") a.empUntil = start + 21000;
    const first = [];
    for (let i = 0; i < 1200; i++) {
      b.x = a.x + 110;
      b.y = a.y;
      a.queue.push({ seq: i + 1, x: 0, y: 0, angle: 0, fire: true });
      const hp = b.hp,
        now = start + (i * 1000) / 60;
      tick(r, now);
      if (b.hp < hp) first.push([now, hp - b.hp]);
    }
    const time = first.at(-1)[0] - first[0][0],
      total = first.slice(1).reduce((sum, [, damage]) => sum + damage, 0);
    const dps = (total * 1000) / time / (1 - Kit.armor(b, start));
    assert(Math.abs(dps - target) < 3, id + " " + dps);
  }
});

test("Enforcer keeps more damage at range and heals more as health drops", () => {
  const Kit = require("./loadouts.js");
  // Falloff used to cost 66% at long range. It now costs 60% less than that.
  assert.equal(primaryDamage(100, 5000, "enforcer"), 74);
  const { r, a, b, start, advance } = duel("enforcer", "soldier");
  assert.equal(Kit.lifesteal(a), 0.15);
  a.hp = 1;
  assert.equal(Kit.lifesteal(a), 0.4);
  a.hp = (a.maxHp + 1) / 2;
  assert(Math.abs(Kit.lifesteal(a) - 0.275) < 1e-9);
  // Healing still needs Frenzy.
  for (const frenzy of [false, true]) {
    a.hp = 1;
    a.frenzyUntil = frenzy ? start + 60000 : 0;
    b.x = a.x + 110;
    b.hp = b.maxHp;
    a.lastShot = 0;
    const from = frenzy ? 5000 : 0;
    action(r, a, { type: "shoot", life: a.life, angle: 0 }, start + from);
    advance(from, 6);
    assert.equal(a.hp, 1 + (frenzy ? Math.round((b.maxHp - b.hp) * 0.4) : 0));
  }
});

test("hop lands on the aimed point, steers in the air and never ends in cover", () => {
  const { hopTarget, hopStep, startHop } = require("./motion.js");
  const { r, a, b, start, advance } = duel("flanker", "soldier");
  a.x = 2000;
  a.y = 2500;
  const hop = (x, y) => {
    a.cooldowns = {};
    startHop(a, x, y, [b]);
    const path = [];
    while (a.hopTicks) {
      a.queue.push({ seq: ++a.lastProcessedInput, x: 0, y: 0, angle: 0 });
      advance(path.length * 17, 1);
      path.push(a.x);
    }
    return path;
  };
  assert.equal(hop(2200, 2480).length, 48);
  assert(Math.hypot(a.x - 2200, a.y - 2480) < 1e-6);
  hop(9000, 2480);
  assert(Math.abs(a.x - 2540) < 1e-6);
  // Aimed at a wall, it picks the closest open ground.
  Object.assign(a, { x: 2040, y: 2400 });
  const spot = hopTarget(a, 2040, 2235, b);
  hop(2040, 2235);
  assert(arena.clear(a.x, a.y));
  assert(Math.hypot(a.x - spot.x, a.y - spot.y) < 1e-6);
  // Holding a movement key shifts the landing point.
  const p = { alive: true, x: 2000, y: 2500, hopTicks: 0 };
  startHop(p, 2200, 2500, b);
  while (p.hopTicks) hopStep(p, { x: 0, y: 1 }, b);
  assert(Math.abs(p.y - 2620) < 1e-6);
});

test("Flashover lights every oil spot on the map, and only your own", () => {
  const { r, a, b, start, use, advance } = duel("flanker", "flanker");
  const oil = (owner, x) => ({
    id: owner + x,
    owner,
    mode: "oil",
    x,
    y: 2000,
    radius: 52,
    born: start,
    end: start + 2000,
    lastTick: 0,
  });
  r.fields.push(oil(a.id, 1700), oil(a.id, 3200), oil(b.id, 2500));
  use(a, "flashover");
  assert.deepEqual(
    r.fields.slice(0, 3).map((f) => !!f.burning),
    [true, true, false],
  );
  Object.assign(b, { x: 3200, y: 2000 });
  b.hp = b.maxHp;
  advance(10, 240);
  const burned = b.maxHp - b.hp;
  assert(burned >= 170 && burned <= 192, String(burned));
  advance(4100, 1);
  assert(!r.fields.some((f) => f.x === 3200));
});

test("a remote charge sticks to a nearby tank and its fuse leaves time to react", () => {
  const { r, a, b, start, use, advance } = duel("scout", "soldier");
  const charge = (range, age = 0) =>
    action(r, a, { type: "charge", life: a.life, angle: 0, range }, start + age);
  Object.assign(b, { x: a.x + 340, y: a.y });
  charge(185);
  assert.equal(r.fields[0].stuck, undefined);
  r.fields = [];
  a.cooldowns = {};
  // Inside the blast circle is close enough.
  charge(215);
  assert.equal(r.fields[0].stuck, b.id);
  b.y += 200;
  advance(10, 1);
  assert.equal(r.fields[0].y, b.y);
  charge(0, 100);
  // Pressing again cannot restart or skip the fuse.
  charge(0, 400);
  advance(110, 40);
  assert.equal(b.hp, b.maxHp);
  advance(800, 2);
  // 115 damage, less the 8% armor class Soldier starts with.
  assert.equal(b.maxHp - b.hp, 106);
  assert.equal(r.fields.length, 0);
  // Grass hides a tank even with a charge on it. The carrier always sees it.
  const [gx, gy] = arena.grass[0];
  Object.assign(b, { x: gx + 60, y: gy + 60 });
  r.fields = [{ id: "c", owner: a.id, mode: "charge", stuck: b.id, x: b.x, y: b.y, radius: 150, born: start, end: start + 14000 }];
  const seen = {};
  for (const p of [a, b])
    p.ws = { readyState: 1, bufferedAmount: 0, send: (m) => (seen[p.id] = JSON.parse(m)) };
  require("./combat.cjs").snapshot(r, start + 9000);
  assert(seen[a.id].players.find((p) => p.id === b.id).hidden);
  assert.equal(seen[a.id].fields[0].mode, "charge");
  assert.equal(seen[b.id].fields.length, 1);
});

test("the electric grenade field deals 48 damage per second", () => {
  const Kit = require("./loadouts.js");
  assert.equal(Kit.demo.grenade.electricDamage * 4, 48);
});

test("Devastating Cut reaches 239.4 units", () => {
  for (const [gap, hits] of [
    [239, true],
    [240, false],
  ]) {
    const { a, b, use, advance } = duel("soldier", "flanker");
    b.x = a.x + gap;
    use(a, "cut");
    advance(470, 1);
    assert.equal(b.hp < b.maxHp, hits);
  }
});

test("every tank has three distinct descriptors for the lobby", () => {
  const Kit = require("./loadouts.js");
  for (const [id, c] of Object.entries(Kit.classes)) {
    assert.equal(new Set(c.traits).size, 3, id);
    assert.equal(c.traits.length, 3, id);
    for (const trait of c.traits) assert.match(trait, /^[A-Z0-9][A-Z0-9 -]*$/, id);
  }
});

test("every ability on the HUD has a description", () => {
  const Kit = require("./loadouts.js");
  assert(Kit.classes.gunner.hp < Kit.classes.enforcer.hp);
  for (const c of Object.values(Kit.classes))
    for (const [name, type] of Object.values(c.abilities))
      assert(Kit.describe[type], name);
});

test("a dash launches fast, covers its distance and matches browser prediction", () => {
  const Kit = require("./loadouts.js");
  const { startDash, dashStep } = require("./motion.js");
  for (const id of Object.keys(Kit.classes)) {
    const { a, b, r, start } = duel(id, "soldier");
    b.x = 3300;
    b.y = 3000;
    const guess = { ...a, cooldowns: {} },
      from = a.x;
    const { distance, ticks } = Kit.classes[id].dash;
    let firstStep;
    for (let i = 0; i < ticks + 2; i++) {
      const at = start + (i * 1000) / 60;
      const input = { seq: i + 1, x: -1, y: 0, angle: 2, fire: false };
      if (!i) input.dash = 0;
      a.queue.push({ ...input });
      tick(r, at);
      if (!i) {
        firstStep = a.x - from;
        startDash(guess, 0, at);
      }
      dashStep(guess, b, at);
      move(guess, input, b, Kit.speed(guess, at));
      assert(Math.abs(guess.x - a.x) < 1e-9);
      if (i === ticks - 2) assert(a.x - from > distance * 0.95);
    }
    assert(firstStep > (1.8 * distance) / ticks);
    // A tank that stores two dashes still has one left.
    if (Kit.dashStore(a) > 1) assert.equal(Kit.dashesReady(a, start + 500), 1);
    else assert(a.cooldowns.dash > start + 4000);
  }
});

test("Scout keeps full damage up close and 60% at long range", () => {
  assert.equal(primaryDamage(13, 300, "scout"), 13);
  assert.equal(primaryDamage(13, 800, "scout"), 8);
  assert.equal(primaryDamage(13, 1500, "scout"), 8);
});

test("Gunner damage falls off harder with range than before", () => {
  assert.equal(primaryDamage(14, 200, "gunner"), 14);
  assert(primaryDamage(14, 600, "gunner") <= 8);
  assert.equal(primaryDamage(14, 1200, "gunner"), 6);
});

test("the page links to files by build so cached scripts cannot go stale", async (t) => {
  const proc = spawn(process.execPath, [require.resolve("./host.cjs")], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => proc.kill());
  const [log] = await once(proc.stdout, "data");
  const base =
    "http://127.0.0.1:" + String(log).match(/localhost:(\d+)/)[1] + "/";
  const page = await (await fetch(base)).text();
  const links = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  // The manifest keeps one address so an installed app always finds it.
  links.splice(links.indexOf("manifest.webmanifest"), 1);
  assert.equal(links.length, 8);
  const font = await fetch(base + links.find((l) => l.endsWith(".ttf")));
  assert.equal(font.headers.get("content-type"), "font/ttf");
  // Phones open the game as an app and cannot zoom the page by accident.
  assert.match(page, /maximum-scale=1,user-scalable=no/);
  const manifest = await fetch(base + "manifest.webmanifest");
  assert.match(manifest.headers.get("content-type"), /manifest\+json/);
  assert.equal((await manifest.json()).display, "fullscreen");
  for (const link of links) {
    assert.match(link, /^v\/[0-9a-f]{12}\//);
    assert.equal((await fetch(base + link)).status, 200);
  }
  const style = links.find((l) => l.endsWith("/style.css")),
    nested = style.replace(/[^/]+$/, "renderers/index.js");
  assert.equal((await fetch(base + nested)).status, 200);
  for (const file of ["armory-icons.js", "hangar.js", "selection.js", "tank-art.js", "vista.js", "night-ops.css",
    "fonts/Barlow500.ttf", "fonts/Barlow700.ttf", "fonts/BarlowCondensed700.ttf"]) {
    const response = await fetch(base + style.replace(/[^/]+$/, file));
    assert.equal(response.status, 200, file);
  }
  for (const id of ["playerName", "track", "lock", "reveal", "joinForm", "social", "settings", "skills"])
    assert.equal(page.split('id="' + id + '"').length, 2, id);

  assert.equal((await fetch(base + nested.replace("renderers/index", "touch"))).status, 200);
  assert.equal((await fetch(base + nested.replace("renderers/index", "renderers/themes"))).status, 200);
  assert.equal((await fetch(base + style.replace(/[^/]+$/, "host.cjs"))).status, 404);
});

test("Artillery has the tuned hull, speed, rocket splash and volley cooldown", () => {
  const kit = require("./loadouts.js");
  const { a, use, start } = duel("artillery", "soldier");
  assert.equal(a.maxHp, 480);
  assert.equal(kit.speed(a, start), 225);
  assert.equal(kit.demo.rocket.radius, 110.4);
  use(a, "volley");
  assert.equal(a.cooldowns.volley, start + 9000);
});

test("a deployed Artillery gains 50% armor class, and packs up by choice or timeout", () => {
  const { a, b, r, use, start } = duel("artillery", "soldier");
  b.x = a.x + 200;
  const shotBy = (age) => {
    const hp = a.hp;
    b.lastShot = 0;
    use(b, "shoot", age, Math.PI);
    for (let i = 0; i < 12; i++) tick(r, start + age + i * 17);
    return hp - a.hp;
  };
  const normal = shotBy(0);
  use(a, "siege", 300);
  // Deploying halves what gets past Artillery's own 6%.
  assert.equal(normal, Math.round(18 * 0.94));
  assert.equal(shotBy(400), Math.round(18 * 0.94 * 0.5));
  const strike = (x, y) =>
    action(r, a, { type: "strike", life: a.life, x, y }, start + 700);
  strike(-900, 9000);
  assert.equal(r.fields.length, 1);
  assert.deepEqual([r.fields[0].x, r.fields[0].y], [1500, 3150]);
  assert.equal(r.fields[0].end - r.fields[0].born, 500);
  strike("2500", 2500);
  assert.equal(r.fields.length, 1);
  use(a, "siege", 800);
  tick(r, start + 820);
  assert.equal(a.siegeReadyAt, 0);
  // Shots that were already placed still land.
  assert.equal(r.fields.length, 1);
  assert.equal(a.cooldowns.siege, start + 20800);
  a.cooldowns.siege = 0;
  use(a, "siege", 1000);
  tick(r, start + 9800);
  assert(a.siegeReadyAt);
  tick(r, start + 9900);
  assert.equal(a.siegeReadyAt, 0);
});

test("players can switch tanks between rounds and later rounds pay more", () => {
  const Kit = require("./loadouts.js");
  const { a, b, r } = duel("soldier", "scout");
  const tank = (classId) =>
    shopAction(r, a, { type: "tank", classId, round: r.round });
  tank("gunner");
  assert.equal(a.classId, "soldier");
  r.phase = "buy";
  a.items = ["hesh", "sleeve"];
  a.credits = 1;
  tank("toString");
  assert.equal(a.classId, "soldier");
  tank("artillery");
  assert.equal(a.classId, "artillery");
  assert.deepEqual(a.items, ["sleeve"]);
  assert.equal(a.credits, 1 + Kit.store.hesh[2]);
  for (const p of [a, b]) shopAction(r, p, { type: "ready", round: r.round });
  assert.equal(r.phase, "fight");
  assert.equal(a.maxHp, Kit.classes.artillery.hp);
  assert.equal(b.classId, "scout");
  assert.deepEqual([1, 2, 3, 8].map((n) => Kit.roundCredits(n)), [2, 3, 4, 9]);
});

test("training starts alone, repairs tanks, and swaps tanks and items freely", () => {
  const Training = require("./training.cjs");
  const Kit = require("./loadouts.js");
  const arena = require("./map.js");
  const p = makePlayer(null, "scout", 0);
  const r = {
    started: true,
    mode: "training",
    map: "range",
    phase: "fight",
    round: 1,
    players: new Map([[p.id, p]]),
    bullets: [],
    missiles: [],
    grenades: [],
    fields: [],
  };
  Training.start(r, p);
  const { target, view } = r.training;
  const start = Date.now();
  const send = (m) => Training.command(r, p, m);
  const run = (from, steps) => {
    for (let i = 0; i < steps; i++) {
      const at = start + from + (i * 1000) / 60;
      Training.step(r, at);
      tick(r, at);
    }
  };
  assert(arena.clear(p.x, p.y) && arena.clear(target.x, target.y));

  // Destroying the target counts and repairs it without ending the round.
  target.hp = 100;
  const railShot = (at) => {
    action(r, p, { type: "railgun", angle: 0, life: p.life }, start + at);
    action(r, p, { type: "shoot", angle: 0, life: p.life }, start + at + 1000);
    tick(r, start + at + 1100);
  };
  railShot(0);
  assert.equal(view.destroyed, 1);
  assert.equal(target.hp, target.maxHp);
  assert.equal(r.phase, "fight");
  assert.equal(p.credits, 0);

  // Cooldowns apply until they are switched off.
  action(r, p, { type: "railgun", angle: 0, life: p.life }, start + 1200);
  assert.equal(p.railUntil, 0);
  send({ noCooldowns: true });
  run(1220, 1);
  railShot(1300);
  assert.equal(target.maxHp - target.hp, 125);

  send({ item: "plating" });
  assert.equal(p.hp, Kit.classes.scout.hp + 85);
  send({ item: "hesh" });
  send({ item: "shrapnel" });
  send({ item: "nope" });
  send({ item: "toString" });
  assert.deepEqual(p.items, ["plating", "shrapnel"]);
  send({ tank: "artillery" });
  assert.equal(p.classId, "artillery");
  assert.deepEqual(p.items, ["plating"]);
  send({ item: "plating" });
  assert.deepEqual(p.items, []);

  send({ target: "enforcer", moves: true });
  assert.equal(target.maxHp, 550);
  const ys = [];
  for (let i = 0; i < 6; i++) {
    run(100 + i * 1000, 60);
    ys.push(target.y);
  }
  assert(Math.max(...ys) - Math.min(...ys) > 150);
  send({ moves: false, fires: true });
  run(7000, 240);
  assert(view.taken.total > 0);
  Training.command(r, target, { target: "scout" });
  assert.equal(target.classId, "enforcer");
  send({ reset: true });
  assert.equal(view.taken.total, 0);
  assert.equal(target.y, 2500);
  arena.use("yard");
});

test(
  "a training room starts with one player and closes when they leave",
  { timeout: 10000 },
  async (t) => {
    const proc = spawn(process.execPath, [require.resolve("./host.cjs")], {
      env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const clients = [];
    t.after(() => {
      for (const ws of clients) ws.terminate();
      proc.kill();
    });
    const [log] = await once(proc.stdout, "data"),
      port = String(log).match(/localhost:(\d+)/)[1];
    const connect = async () => {
      const ws = new WebSocket("ws://127.0.0.1:" + port + "/play");
      clients.push(ws);
      await once(ws, "open");
      return ws;
    };
    const next = (ws, type) =>
      new Promise((resolve) => {
        const handle = (raw) => {
          const m = JSON.parse(raw);
          if (m.type !== type) return;
          ws.off("message", handle);
          resolve(m);
        };
        ws.on("message", handle);
      });
    const a = await connect(),
      b = await connect();
    const joined = next(a, "joined"),
      state = next(a, "state");
    a.send(JSON.stringify({ type: "create", mode: "training" }));
    const { code, id: me } = await joined,
      first = await state;
    assert(first.started && first.training);
    assert.equal(first.map, "range");
    assert.equal(first.players.length, 2);
    const join = async () => {
      const error = next(b, "error");
      b.send(JSON.stringify({ type: "join", code }));
      return (await error).detail;
    };
    assert.match(await join(), /taken/);
    // A stick can point anywhere. Values past the edge are dropped.
    const mine = (m) => m.players.find((p) => p.id === me);
    const from = mine(first),
      stick = { x: 0.6, y: -0.8, angle: 0, fire: false };
    a.send(
      JSON.stringify({
        type: "inputs",
        life: from.life,
        samples: [
          { ...stick, seq: 1 },
          { ...stick, seq: 2, x: 5 },
          { ...stick, seq: 3, y: "1" },
          { ...stick, seq: 4 },
        ],
      }),
    );
    let to;
    do to = mine(await next(a, "state"));
    while (to.lastProcessedInput < 4);
    // Two accepted steps at normal speed, in the stick's exact direction.
    const step = (2 * 240) / 60;
    assert(Math.abs(to.x - from.x - 0.6 * step) < 1e-6);
    assert(Math.abs(to.y - from.y + 0.8 * step) < 1e-6);
    a.send(JSON.stringify({ type: "leave" }));
    const pong = next(a, "pong");
    a.send(JSON.stringify({ type: "ping", sent: 1 }));
    await pong;
    assert.match(await join(), /not found/);
  },
);

test("diagnostics distinguish update stalls from frame stalls and retire old peaks", async () => {
  const {gapHistory} = await import("./network-clock.js");
  const h = gapHistory();
  h.frame(0); h.update(0);
  for (let n=1; n<=50; n++) h.frame(n*20);
  h.update(35);
  assert.deepEqual(h.read(1000).at(-1),{updates:965,frames:20});
  h.update(1050);
  h.frame(1160);
  assert.deepEqual(h.read(1160).at(-1),{updates:1015,frames:160});
  let rows;
  for (let i=0;i<12;i++) {
    for (let tick=1;tick<=40;tick++) {
      const now = 1160 + i*1000 + tick*25;
      h.frame(now); h.update(now);
    }
    rows = h.read(2160 + i*1000);
  }
  assert.equal(rows.length,12);
  assert(rows.every(row=>row.updates<150 && row.frames===25));
  assert.deepEqual(gapHistory().read(90000),[{updates:0,frames:0}]);
});

test("a duel keeps its own walls while a training room is running", () => {
  const { a, r, start } = duel("soldier", "scout");
  r.map = "yard";
  const other = duel("soldier", "scout").r;
  other.map = "range";
  // Clear of the teleporter pads near the corners.
  a.x = 1600;
  a.y = 2500;
  for (let i = 0; i < 60; i++) {
    tick(other, start + i * 17);
    a.queue.push({ seq: i + 1, x: -1, y: 0, angle: 0, fire: false });
    tick(r, start + i * 17);
  }
  // The yard ends at x=1500. The training map would allow x=1330.
  assert(a.x >= 1530 && a.x < 1540);
});

test("a player who keeps losing earns one extra credit a round", () => {
  const { a, b, r, start } = duel();
  const paid = [];
  // Player a loses four rounds, wins the fifth, then loses again.
  for (const [i, loser] of [a, a, a, a, b, a].entries()) {
    const winner = loser === a ? b : a;
    winner.wins = 0;
    const before = [a.credits, b.credits];
    r.startsAt = 0;
    loser.hp = 1;
    loser.burnUntil = start + 1e6;
    tick(r, start + i * 1000);
    assert.equal(r.phase, "buy");
    paid.push([a.credits - before[0], b.credits - before[1]]);
    for (const p of [a, b]) shopAction(r, p, { type: "ready", round: r.round });
  }
  assert.deepEqual(paid, [[2, 2], [4, 3], [5, 4], [6, 5], [6, 6], [7, 7]]);
});

test("item upgrades, primary modifiers and dash healing", () => {
  const Kit = require("./loadouts.js");
  const { a, r, start } = duel();
  const base = Kit.damage(a);
  a.items = ["caliber", "shrapnel"];
  assert.equal(Kit.damage(a), base * 1.10);
  assert(Math.abs(Kit.penetration(a) - 0.06) < 1e-12);
  a.items = ["sprint", "patch"];
  assert.equal(Kit.price(a, "smash"), 3);
  a.hp -= 50;
  a.queue.push({ seq: 1, x: 0, y: 0, angle: 0, fire: false, dash: 0 });
  tick(r, start);
  assert.equal(a.hp, a.maxHp - 50 + Math.round(a.maxHp * 0.02));
});

test("smoke and Saboflage hide a tank until the rules reveal it", () => {
  const { unseen } = require("./motion.js");
  const { snapshot } = require("./combat.cjs");
  const { a, b, r, use, advance, start } = duel("scout", "soldier");
  let seen;
  b.ws = {
    readyState: 1,
    bufferedAmount: 0,
    send: (raw) => {
      const m = JSON.parse(raw);
      if (m.type === "state") seen = m.players.find((p) => p.id === a.id);
    },
  };
  const look = (age) => (snapshot(r, start + age), seen);
  const hides = (p, viewer, age) => unseen(p, viewer, r.fields, start + age);
  use(a, "smoke");
  assert.equal(r.fields.length, 0);
  a.items = ["smoke", "saboflage"];
  b.x = a.x + 400;
  use(a, "smoke");
  assert.equal(look(100).hidden, true);
  assert.equal(seen.x, null);
  // Walking into the cloud shows the tank, and leaving it does too.
  b.x = a.x + 150;
  assert(!look(200).hidden);
  b.x = a.x + 400;
  a.y += 180;
  assert(!look(300).hidden);
  a.y -= 180;
  // Shots still pass through it.
  use(a, "shoot", 400);
  advance(400, 25);
  assert(b.hp < b.maxHp);
  assert(!hides(a, b, 3000));
  assert.equal(a.cooldowns.smoke, start + 11200);
  use(a, "smoke", 9999);
  use(a, "smoke", 11199);
  assert.equal(r.fields.filter((f) => f.born > start + 100).length, 0);

  use(a, "saboflage", 4000);
  assert(look(4100).hidden);
  b.x = a.x + 299;
  assert(!look(4200).hidden);
  b.x = a.x + 301;
  assert(look(4300).hidden);
  assert(!hides(a, b, 8001));
  // Firing keeps it. Getting hit ends it.
  use(a, "shoot", 4400);
  assert(look(4400).hidden);
  use(b, "shoot", 4500, Math.PI);
  advance(4500, 20);
  assert(a.hp < a.maxHp);
  assert(!look(4900).hidden);
});

test("Hermes Rounds stack speed per hit, cap at 15% and expire together", () => {
  const Kit = require("./loadouts.js");
  const { a, b, r, use, advance, start } = duel("soldier", "gunner");
  a.items = ["hermes"];
  b.x = a.x + 150;
  const bonus = (age) =>
    Math.round((Kit.speed(a, start + age) / 240 - 1) * 1e4) / 1e4;
  for (let i = 0; i < 3; i++) {
    use(a, "shoot", i * 300);
    advance(i * 300, 10);
  }
  assert.equal(a.hermesStacks, 3);
  assert.equal(bonus(1000), 0.03);
  a.hermesStacks = 45;
  assert.equal(bonus(1000), 0.15);
  assert.equal(bonus(3800), 0);
  use(a, "shoot", 4000);
  advance(4000, 10);
  assert.equal(a.hermesStacks, 1);
});

test("dash items change distance, stored dashes and contact", () => {
  const Kit = require("./loadouts.js");
  const { startDash } = require("./motion.js");
  const dashFrom = (items, gap) => {
    const { a, b, r, start } = duel("soldier", "gunner");
    a.items = items;
    a.y = b.y = 2480;
    a.x = 2300;
    b.x = a.x + gap;
    const x = a.x;
    a.queue.push({ seq: 1, x: 0, y: 0, angle: 0, fire: false, dash: 0 });
    for (let i = 0; i < 30; i++) {
      tick(r, start + i * 17);
      a.queue.push({ seq: i + 2, x: 0, y: 0, angle: 0, fire: false });
    }
    return { a, b, moved: a.x - x };
  };
  assert(Math.abs(dashFrom([], 700).moved - 330) < 1);
  assert(Math.abs(dashFrom(["sprint"], 700).moved - 379.5) < 1);
  const stopped = dashFrom(["sprint"], 200);
  assert(stopped.moved <= 141);
  assert.equal(stopped.b.hp, stopped.b.maxHp);
  const through = dashFrom(["smash"], 200);
  assert(Math.abs(through.moved - 379.5) < 1);
  // Damage lands once, after armor.
  assert.equal(through.b.maxHp - through.b.hp, Math.round(40 * 0.85));

  const p = makePlayer(null, "soldier", 0),
    full = 5000;
  assert.equal(Kit.dashCooldown({ ...p, items: ["drive"] }), full * 0.9);
  p.items = ["double"];
  const wait = full * 0.87;
  const dash = (now) => {
    const ok = startDash(p, 0, now);
    p.dashTicks = 0;
    return ok;
  };
  const t = 1e6;
  assert.equal(Kit.dashesReady(p, t), 2);
  assert(dash(t));
  assert.equal(Kit.dashesReady(p, t + 500), 1);
  assert(dash(t + 500));
  assert(!dash(t + 1000));
  assert.equal(Kit.dashesReady(p, t + 1000), 0);
  assert.equal(Kit.dashesReady(p, t + wait), 1);
  assert.equal(Kit.dashesReady(p, t + 2 * wait - 1), 1);
  assert.equal(Kit.dashesReady(p, t + 2 * wait), 2);
  // A second press during a dash doesn't waste the stored one.
  assert(startDash(p, 0, t + 1e5));
  assert(!startDash(p, 0, t + 1e5 + 50));
});

test("a rushing Flanker drives through tanks, and nobody gets stuck inside", () => {
  const { a, b, r, use, start } = duel("flanker", "soldier");
  a.y = b.y = 2480;
  a.x = 2300;
  b.x = 2400;
  const drive = (from, steps, x) => {
    for (let i = 0; i < steps; i++) {
      a.queue.push({ seq: ++a.seq, x, y: 0, angle: 0, fire: false });
      tick(r, start + from + (i * 1000) / 60);
    }
  };
  a.seq = 0;
  drive(0, 30, 1);
  assert(a.x <= 2340);
  use(a, "flashover", 600);
  drive(600, 30, 1);
  assert(a.x > 2460);
  // The rush ends while the tanks overlap: only driving apart works.
  a.rushUntil = 0;
  a.x = b.x + 20;
  drive(1200, 5, -1);
  assert.equal(a.x, b.x + 20);
  drive(1300, 30, 1);
  assert(a.x > b.x + 60);
});

test("Blitzkrieg locks on to a visible tank in range and a dash can shake it", () => {
  const rush = (setup, input = () => ({})) => {
    const { a, b, r, use, start } = duel("enforcer", "soldier");
    a.x = 2300;
    b.x = 2550;
    a.y = b.y = 2480;
    setup(a, b, r, start);
    // The turret points away from the target.
    use(a, "blitz", 0, 1);
    const locked = a.blitzLock === b.id;
    for (let i = 0; i < 75; i++) {
      b.queue.push({ seq: i + 1, x: 0, y: 0, angle: 0, fire: false, ...input(i) });
      tick(r, start + (i * 1000) / 60);
    }
    return { locked, hit: b.hp < b.maxHp };
  };
  const drive = () => ({ y: 1 });
  assert.deepEqual(rush(() => {}), { locked: true, hit: true });
  assert.deepEqual(rush(() => {}, drive), { locked: true, hit: true });
  assert.deepEqual(
    rush(() => {}, (i) => ({ y: 1, ...(i === 38 && { dash: Math.PI / 2 }) })),
    { locked: true, hit: false },
  );
  // Out of range, in smoke or behind cover: it rushes straight along the aim.
  for (const setup of [
    (a, b) => (b.x = a.x + 440),
    (a, b, r, start) =>
      r.fields.push({ mode: "smoke", x: b.x, y: b.y, radius: 170, end: start + 9e3 }),
    (a, b) => {
      const [x, y, w, h] = arena.walls.find(([, , w, h]) => w > h && w < 400);
      Object.assign(a, { x: x + w / 2, y: y - 60 });
      Object.assign(b, { x: x + w / 2, y: y + h + 60 });
    },
  ])
    assert.deepEqual(rush(setup), { locked: false, hit: false });
});

test("ultimates unlock five seconds into a round", () => {
  const Kit = require("./loadouts.js");
  const { a, b, r, start } = duel("scout", "soldier");
  r.startsAt = start;
  const fire = (age) =>
    action(r, a, { type: "railgun", life: a.life, angle: 0 }, start + age);
  fire(4999);
  assert.equal(a.railUntil, 0);
  fire(5000);
  action(r, a, { type: "shoot", life: a.life, angle: 0 }, start + 6000);
  tick(r, start + 6100);
  assert.equal(b.hp, b.maxHp - 125);
  assert.equal(a.cooldowns.railgun, start + 5000 + 14000);
  assert(!Kit.ultLocked(0, start));
});

test("the storm starts after three minutes, closes in and always ends the round", () => {
  const Kit = require("./loadouts.js");
  const at = 1e6,
    radius = (s) => Kit.storm(at, at + s * 1000)?.r;
  assert.equal(radius(179.9), undefined);
  assert.deepEqual([180, 202.5, 225, 240, 247.5, 255, 300].map(radius), [
    1200, 675, 150, 150, 75, 0, 0,
  ]);
  assert.equal(Kit.storm(0, at), null);

  const setup = () => {
    const d = duel("soldier", "enforcer");
    d.r.startsAt = d.start;
    d.a.x = 2465;
    d.b.x = 2535;
    d.a.y = d.b.y = 2500;
    return d;
  };
  const run = ({ r, start }, from, to) => {
    for (let t = from * 1000; t <= to * 1000 && r.phase === "fight"; t += 100)
      tick(r, start + t);
  };
  // Only the tank outside is hurt, and armor doesn't help.
  let d = setup();
  d.b.x = 3300;
  run(d, 170, 179.9);
  assert.equal(d.b.hp, d.b.maxHp);
  run(d, 180, 225);
  assert.equal(d.a.hp, d.a.maxHp);
  assert.equal(d.r.phase, "buy");
  assert.equal(d.r.winner, d.a.team);

  // Two tanks that wait it out: the larger share of health left wins.
  for (const [hurt, winner] of [["a", "b"], ["b", "a"]]) {
    d = setup();
    d[hurt].hp = 5;
    d[winner].hp = 6;
    d[hurt].maxHp = d[winner].maxHp = 500;
    run(d, 239, 300);
    assert.equal(d.r.phase, "buy");
    assert.equal(d.r.winner, d[winner].team);
    assert(d[winner].alive);
  }

  // A disconnect stops the clock.
  d = setup();
  pause(d.r, d.start + 100000);
  pause(d.r, d.start + 110000);
  unpause(d.r, d.start + 125000);
  assert.equal(d.r.startsAt, d.start + 25000);
  unpause(d.r, d.start + 130000);
  assert.equal(d.r.startsAt, d.start + 25000);
});

test("burning deals 20 damage per second for four seconds, even when extended", () => {
  for (const [extend, total] of [[0, 80], [2250, 120]]) {
    const { a, b, r, start } = duel("gunner", "scout");
    r.started = true;
    a.y = b.y = 2480;
    b.x = a.x + 120;
    const ignite = (t) => {
      b.burnStacks = 9;
      b.burnStackAt = start + t;
      r.bullets.push({
        id: String(t), owner: a.id, classId: "gunner", x: a.x + 60, y: a.y,
        muzzle: { x: a.x, y: a.y }, angle: 0, travel: 0, vx: 1500, vy: 0,
        damage: 0, born: start + t, life: 1300, incendiary: true,
      });
    };
    const burnt = [];
    const real = b.hp;
    ignite(0);
    let lit = false;
    for (let t = 0; t <= 9000; t += 1000 / 60) {
      if (extend && !lit && t >= extend) ignite(t), (lit = true);
      const before = b.hp;
      tick(r, start + t);
      if (before - b.hp >= 5) burnt.push(before - b.hp);
    }
    assert(real > b.hp);
    const each = Math.round(10 * (1 - require("./loadouts.js").armor(b)));
    assert.deepEqual(burnt, Array(total / 10).fill(each));
  }
});

test("built-up Incendiary hits fade once the hits stop", () => {
  const { b, r, start } = duel("gunner", "scout");
  const { fade, decay } = require("./loadouts.js").demo.burn;
  Object.assign(b, { burnStacks: 6, burnStackAt: start });
  tick(r, start + fade - 50);
  assert.equal(b.burnStacks, 6);
  for (let t = fade; t <= fade + 6 * decay + 100; t += 1000 / 60) tick(r, start + t);
  assert.equal(b.burnStacks, 0);
  assert(!(b.burnUntil > start));
});

// A started room with the given classes on each team.
function teams(ours, theirs) {
  const size = ours.length,
    r = {
      started: true, mode: "duel", teamSize: size, round: 1, phase: "fight",
      startsAt: 0, players: new Map(), snapshotSeq: 0,
      bullets: [], missiles: [], fields: [], grenades: [],
    };
  const all = [ours, theirs].map((list, team) =>
    list.map((id, lane) => {
      const p = makePlayer(null, id, team, lane, size);
      r.players.set(p.id, p);
      return p;
    }),
  );
  return { r, us: all[0], them: all[1], start: Date.now() };
}

test("a team round ends when one side is wiped out and pays every player", () => {
  const { applyDamage } = require("./combat.cjs");
  const { r, us, them } = teams(["soldier", "tesla", "scout"], ["gunner", "flanker", "enforcer"]);
  // Teammates start in separate, open places.
  for (const p of [...us, ...them]) assert(arena.clear(p.x, p.y));
  assert.deepEqual(us.map((p) => p.y), [2350, 2500, 2650]);
  const kill = (p) => applyDamage(r, p, 9999, 0, 0, false, { pierce: true });
  kill(them[0]);
  kill(us[0]);
  kill(them[1]);
  assert.equal(r.phase, "fight");
  kill(them[2]);
  assert.equal(r.phase, "buy");
  assert.equal(r.winner, 0);
  // Winners count the round even if they were destroyed.
  assert.deepEqual(us.map((p) => [p.wins, p.credits, p.lossStreak]), Array(3).fill([1, 2, 0]));
  assert.deepEqual(them.map((p) => [p.wins, p.credits, p.lossStreak]), Array(3).fill([0, 2, 1]));
  const ready = (p) => shopAction(r, p, { type: "ready", round: 1 });
  [...us, ...them].slice(1).forEach(ready);
  assert.equal(r.round, 1);
  ready(us[0]);
  assert.equal(r.round, 2);
  assert([...us, ...them].every((p) => p.alive && p.hp === p.maxHp));
  assert.deepEqual(us.map((p) => p.y), [2350, 2500, 2650]);
});

test("no weapon or ability hurts a teammate, and area attacks hit every enemy", () => {
  const Kit = require("./loadouts.js");
  const orbital = (r, p, now) =>
    r.fields.push({ id: "o", owner: p.id, mode: "orbital", radius: 150, x: 2650, y: 2480, born: now - 10, end: now });
  // Class, ability, the follow-up, and how many of two enemies it can hit.
  const cases = [
    ["soldier", "shoot", 1], ["tesla", "shoot", 1], ["gunner", "shoot", 1],
    ["artillery", "rocket", 2], ["artillery", "volley", 1], ["artillery", orbital, 2],
    ["soldier", "cut", 2], ["scout", "railgun", 2], ["enforcer", "hammer", 2],
    ["enforcer", "blitz", 1], ["flanker", "shoot", 1], ["scout", "charge", 2],
    ["tesla", "grenade", 2],
  ];
  for (const [id, what, most] of cases) {
    const { r, us, them, start } = teams([id, "soldier"], ["soldier", "soldier"]);
    const [me, mate] = us;
    Object.assign(me, { x: 2530, y: 2480, grenadeMode: "electric" });
    Object.assign(mate, { x: 2610, y: 2480 });
    Object.assign(them[0], { x: 2690, y: 2450 });
    Object.assign(them[1], { x: 2690, y: 2520 });
    // The beam is narrow, so its targets stand one behind the other.
    if (what === "railgun") Object.assign(them[1], { x: 2780, y: 2480 });
    const act = (at, extra) =>
      action(r, me, { type: what, life: me.life, angle: 0, x: 2650, y: 2480, range: 120, ...extra }, start + at);
    if (typeof what === "function") what(r, me, start);
    else act(0);
    for (let t = 0; t < 2500; t += 1000 / 60) {
      if (t > 900 && t < 917 && ["hammer", "charge"].includes(what)) act(t);
      // The railgun fires on a click once it has swapped in.
      if (t > 1000 && t < 1017 && what === "railgun") act(t, { type: "shoot" });
      tick(r, start + t);
    }
    const label = id + " " + (what.name || what);
    assert.equal(mate.hp, mate.maxHp, label + " hurt a teammate");
    const hit = them.filter((p) => p.hp < p.maxHp).length;
    assert(hit >= 1 && hit <= 2, label + " hit " + hit);
    if (most === 2) assert.equal(hit, 2, label + " should hit both enemies");
  }
  // Teammates block each other like any tank, and share a field station.
  const { r, us, start } = teams(["gunner", "scout"], ["soldier", "soldier"]);
  us[1].x = us[0].x;
  us[1].y = us[0].y + 61;
  us[1].hp = us[0].hp = 100;
  move(us[1], { x: 0, y: -1, angle: 0 }, us[0], 240);
  assert.equal(us[1].y, us[0].y + 61);
  action(r, us[0], { type: "station", life: us[0].life, angle: 0 }, start);
  for (let t = 0; t <= 1000; t += 1000 / 60) tick(r, start + t);
  assert.equal(us[1].hp, us[0].hp);
  assert(us[1].hp > 115);
  assert(Kit.interval(us[1], start + 1000) < Kit.interval({ ...us[1], stationBuff: 0 }, start + 1000));
});

test("teammates are always visible, and a destroyed player sees what a teammate sees", () => {
  const { snapshot } = require("./combat.cjs");
  const { r, us, them, start } = teams(["soldier", "soldier"], ["soldier", "soldier"]);
  const wire = (p) => (p.ws = { readyState: 1, bufferedAmount: 0, send: (m) => (p.last = JSON.parse(m)) });
  us.forEach(wire);
  const [gx, gy, gw, gh] = arena.grass[0];
  const hide = (p) => Object.assign(p, { x: gx + gw / 2, y: gy + gh / 2 });
  hide(them[0]);
  hide(us[1]);
  snapshot(r, start);
  const seen = (p, q) => !p.last.players.find((t) => t.id === q.id).hidden;
  assert(seen(us[0], us[1]));
  assert(!seen(us[0], them[0]));
  assert(seen(us[1], them[0]));
  us[0].alive = false;
  snapshot(r, start);
  assert(seen(us[0], them[0]));
});

test("every duel layout has symmetric, navigable flanks, clear spawns and portal exits", () => {
  const { portal } = require("./loadouts.js").demo;
  for (const [name, layout] of Object.entries(arena.arenas)) {
    arena.use(name);
    assert(arena.clear(2500, 2500, 90), name);
    for (const boxes of [layout.walls.slice(4), layout.grass]) {
      for (const [x, y, w, h] of boxes) {
        assert(boxes.some(([a, b, c, d]) => a === 5000 - x - w && y === b && w === c && h === d), name);
      }
    }
    // Flood fill from the storm center at tank radius, without using portals.
    const visited = new Set(["2500,2500"]), queue = [[2500, 2500]];
    for (const [x, y] of queue) {
      for (const [a, b] of [[x + 20, y], [x - 20, y], [x, y + 20], [x, y - 20]]) {
        const key = a + "," + b;
        if (visited.has(key) || !arena.clear(a, b, 32)) continue;
        visited.add(key);
        queue.push([a, b]);
      }
    }
    function reachable(x, y, radius = 32) {
      assert(arena.clear(x, y, radius), name + " blocked at " + [x, y]);
      assert(queue.some(([a, b]) => Math.hypot(x - a, y - b) < 25), name + " unreachable at " + [x, y]);
    }
    for (const size of [1, 2])
      for (const side of [0, 1])
        for (let lane = 0; lane < size; lane++) {
          const { x, y } = arena.spawnPoint(name, side, size, lane);
          reachable(x, y, 60);
        }
    for (const [x, y, w, h] of arena.grass) reachable(x + w / 2, y + h / 2);
    assert.equal(arena.pads.length, 4);
    for (const { x, y } of arena.pads) {
      reachable(x, y, portal.radius);
      const angle = Math.atan2(2500 - y, 2500 - x);
      reachable(x + portal.exit * Math.cos(angle), y + portal.exit * Math.sin(angle));
    }
    assert.deepEqual(arena.wallsFrom(name, "").standing, arena.walls);
  }
  arena.use("yard");
});

test("shuffle holds each arena for the match and cycles all four without adjacent repeats", () => {
  const { r, a } = duel();
  r.rotation = [];
  r.map = arena.nextArena(r);
  const first = r.map, names = [];
  for (let match = 0; match < 12; match++) {
    resetRound(r, true);
    assert.notEqual(r.map, names.at(-1));
    names.push(r.map);
    assert.equal(a.x, 2500 - arena.arenas[r.map].spawn);
    resetRound(r);
    assert.equal(r.map, names.at(-1));
    assert.equal(r.walls, null);
  }
  assert.equal(first, names[0]);
  for (let i = 0; i < names.length; i += 4)
    assert.equal(new Set(names.slice(i, i + 4)).size, 4);
});

test("the host chooses the arena for both sides and other modes retain their maps", { timeout: 15000 }, async (t) => {
  const { open, join } = await liveHost(t);
  for (const [mode, map, expected] of [
    ["duel", "foundry", "foundry"], ["2v2", "badlands", "badlands"],
    ["duel", "crossroads", "crossroads"], ["duel", "field", "yard"],
    ["duel", "constructor", "yard"], ["3v3", "crossroads", "yard"],
    ["relay", "foundry", "yard"], ["ffa", "badlands", "field"],
  ]) {
    const host = await open();
    host.send({ type: "create", mode, map, classId: "soldier" });
    await host.until((c) => c.state);
    assert.equal(host.state.map, expected);
    const clients = [host];
    if (mode === "duel" || mode === "2v2") {
      const count = mode === "duel" ? 2 : 4;
      while (clients.length < count) clients.push(await join(host.joined.code));
      for (const client of clients) {
        await client.until((c) => c.state?.started);
        assert.equal(client.state.map, expected);
        const p = client.state.players.find((p) => p.id === client.joined.id);
        assert.equal(Math.abs(p.x - 2500), arena.arenas[expected].spawn);
      }
    }
    for (const c of clients) c.send({ type: "leave" });
  }
});

// Runs a host on a free port and opens players on it.
async function liveHost(t, extraEnv = {}) {
  const proc = spawn(process.execPath, [require.resolve("./host.cjs")], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1", TREADLINE_FRIENDS_FILE: require("node:path").join(require("node:os").tmpdir(), "treadline-team-test.json"), ...extraEnv },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const clients = [];
  t.after(() => {
    for (const c of clients) c.ws.terminate();
    proc.kill();
  });
  const [log] = await once(proc.stdout, "data"),
    port = String(log).match(/localhost:(\d+)/)[1];
  async function open() {
    const ws = new WebSocket("ws://127.0.0.1:" + port + "/play"),
      c = { ws, log: [] };
    clients.push(c);
    ws.on("message", (raw) => {
      const m = JSON.parse(raw);
      c[m.type] = m;
    });
    await once(ws, "open");
    c.send = (m) => ws.send(JSON.stringify(m));
    c.until = async (check) => {
      for (let i = 0; i < 400 && !check(c); i++) await new Promise((ok) => setTimeout(ok, 10));
      assert(check(c), String(check));
    };
    return c;
  }
  const join = async (code) => {
    const c = await open();
    c.send({ type: "join", code, classId: "scout" });
    await c.until((c) => c.joined);
    return c;
  };
  return { open, join };
}
test("friend names, requests, invitation delivery and offline status stay consistent", async t => {
  const {open,join} = await liveHost(t,{...leagueFiles(t), TREADLINE_UPLOAD_MBPS:"8"});
  const a = await open(), b = await open(), outsider = await open();
  for (const [c,letter,name] of [[a,"a","Alpha"],[b,"b","Bravo"],[outsider,"c","Charlie"]]) {
    c.send({type:"identify",secret:letter.repeat(32)});
    c.send({type:"accountCreate",name});
    await c.until(x=>x.contacts?.account===name);
  }
  async function notify(c,type,q,match) {
    c.socialStatus = null;
    c.send({type,id:q.contacts.id});
    await c.until(x=>match.test(x.socialStatus?.detail || ""));
  }
  await notify(a,"friendRequest",b,/sent/);
  await b.until(c=>c.contacts.requestNames?.[a.contacts.id]==="Alpha");
  await notify(a,"friendRequest",b,/pending/);
  await notify(b,"friendRequest",a,/Select Accept/);
  assert(!a.contacts.friends.length);
  await notify(b,"friendAccept",a,/added/);
  await a.until(c=>c.contacts.friends[0]?.account==="Bravo");
  assert.deepEqual(Object.keys(a.contacts.friends[0]).sort(),["account","id","online"]);
  assert.equal(b.contacts.requests.length,0);
  assert.equal(outsider.contacts.friends.length,0);
  await notify(a,"friendInvite",b,/room before/);
  a.send({type:"create",mode:"duel"});
  await a.until(c=>c.joined);
  await notify(a,"friendInvite",outsider,/accepted/);
  assert(!outsider.friendInvite);
  await notify(a,"friendInvite",b,/sent to Bravo/);
  await b.until(c=>c.friendInvite);
  assert.deepEqual(b.friendInvite,{type:"friendInvite",account:"Alpha",id:a.contacts.id,code:a.joined.code});
  const guest = await join(a.joined.code);
  await notify(a,"friendInvite",b,/full or private/);
  guest.send({type:"leave"});
  await a.until(c=>c.state.players.length===1);
  a.send({type:"leave"});
  a.joined = null;
  a.send({type:"queueRanked",teamSize:1});
  await a.until(c=>c.joined?.ranked);
  await notify(a,"friendInvite",b,/full or private/);
  a.send({type:"leave"});
  a.joined = null;
  a.send({type:"create",mode:"6v6"});
  await a.until(c=>c.joined);
  b.ws.close();
  await a.until(c=>c.contacts.friends[0]?.online===false);
  await notify(a,"friendInvite",b,/offline/);
  await notify(a,"friendRemove",b,/removed/);
  await a.until(c=>!c.contacts.friends.length);
});

test("a failed friend-list save leaves both contact lists unchanged", async t => {
  const env = leagueFiles(t);
  const {open} = await liveHost(t,env);
  const a = await open(), b = await open();
  for (const [c,id] of [[a,"a"],[b,"b"]]) {
    c.send({type:"identify",secret:id.repeat(32)});
    await c.until(x=>x.contacts);
  }
  // The temporary filename being a directory reliably prevents the test write.
  require("node:fs").mkdirSync(env.TREADLINE_FRIENDS_FILE+".tmp");
  a.send({type:"friendRequest",id:b.contacts.id});
  await a.until(c=>c.socialStatus?.detail.includes("Could not save"));
  b.contacts = null;
  b.send({type:"friendRefresh"});
  await b.until(c=>c.contacts);
  assert.deepEqual(b.contacts.requests,[]);
  assert.deepEqual(a.contacts.friends,[]);
});

test("a 2v2 room fills both teams, survives a leaver and seats a late joiner", { timeout: 15000 }, async (t) => {
  const { open, join } = await liveHost(t);
  const a = await open();
  a.send({ type: "create", mode: "2v2", classId: "soldier" });
  await a.until((c) => c.joined);
  const { code } = a.joined;
  const team = (c) => c.state.players.find((p) => p.id === c.joined.id).team;
  const b = await join(code);
  await a.until((c) => c.state?.players.length === 2);
  await b.until((c) => c.state?.players.length === 2);
  assert.deepEqual([team(a), team(b)], [0, 1]);
  assert.equal(a.state.started, false);
  // Friends can move to the same side before the match starts.
  b.send({ type: "team" });
  await b.until((c) => team(c) === 0);
  const c = await join(code),
    d = await join(code);
  await Promise.all([a, b, c, d].map((client) => client.until((peer) => peer.state?.started)));
  assert.deepEqual([a, b, c, d].map(team), [0, 0, 1, 1]);
  assert.equal(new Set(a.state.players.map((p) => p.x + "," + p.y)).size, 4);
  const extra = await open();
  extra.send({ type: "join", code });
  await extra.until((c) => /taken/.test(c.error?.detail));
  // One player leaves: the match goes on, and a newcomer waits for next round.
  d.send({ type: "leave" });
  await a.until((c) => c.state.started && c.state.players.length === 3);
  assert.equal(a.state.round, 1);
  const e = await join(code);
  await e.until((c) => c.state?.started);
  const late = e.state.players.find((p) => p.id === e.joined.id);
  assert.deepEqual([late.team, late.alive, late.credits], [1, false, 0]);
  // The only living tank on team 1 leaves, so team 0 takes the round.
  c.send({ type: "leave" });
  await a.until((c) => c.state.phase === "buy");
  assert.equal(a.state.winner, 0);
  // Only the buyer receives a receipt. The host accepts a refund before ready.
  const round = a.state.round;
  a.send({ type: "buy", item: "sleeve", round });
  await a.until((client) => client.state.purchases?.sleeve === 2);
  await b.until((client) => client.state.players.some((p) => p.items.includes("sleeve")));
  assert.deepEqual(b.state.purchases, {});
  a.send({ type: "refund", item: "sleeve", round });
  await a.until((client) => !client.state.purchases.sleeve);
  assert.equal(a.state.players.find((p) => p.id === a.joined.id).credits, 2);
  // With a whole team gone, the match stops.
  e.send({ type: "leave" });
  await a.until((c) => !c.state.started && !c.state.live);
});

// A free-for-all in progress, without a network.
function brawl(classes) {
  const r = {
    started: true,
    live: true,
    mode: "ffa",
    map: "field",
    teamSize: 1,
    round: 1,
    phase: "fight",
    snapshotSeq: 0,
    players: new Map(),
    bullets: [],
    missiles: [],
    fields: [],
    grenades: [],
  };
  const tanks = classes.map((classId, i) => {
    const p = makePlayer({ readyState: 1, bufferedAmount: 0, send() {} }, classId, i);
    r.players.set(p.id, p);
    return p;
  });
  resetRound(r, true);
  return { r, tanks };
}

test("free-for-all pays and scores kills, and tanks come back with their gear", () => {
  const { applyDamage } = require("./combat.cjs"),
    { ffa } = require("./loadouts.js").demo;
  const { r, tanks } = brawl(["soldier", "scout", "tesla"]),
    [a, b, c] = tanks;
  arena.use("field");
  assert.equal(new Set(tanks.map((p) => p.x + "," + p.y)).size, 3);
  for (const p of tanks) assert(arena.clear(p.x, p.y));
  for (const s of arena.spawns) assert(arena.clear(s.x, s.y, 40), JSON.stringify(s));
  const now = Math.max(Date.now(), r.startsAt) + 5000;
  for (const p of tanks) p.spawnProtectedUntil = 0;
  const kill = (p, by) => applyDamage(r, p, 9999, 0, 0, false, { pierce: true, by });
  b.cooldowns.railgun = now + 60000;
  kill(b, a);
  assert.deepEqual([a.kills, a.credits, b.deaths, b.credits], [1, ffa.killPay, 1, ffa.deathPay]);
  assert.equal(r.phase, "fight");
  // The shop is open only to the tank that is out.
  a.credits = b.credits = 2;
  for (const p of [a, b]) shopAction(r, p, { type: "buy", item: "treads", round: 1 });
  assert.deepEqual([a.items, b.items], [[], ["treads"]]);
  shopAction(r, b, { type: "ready", round: 1 });
  tick(r, b.respawnAt - 1);
  assert.equal(b.alive, false);
  tick(r, b.respawnAt + 1);
  assert.equal(b.alive, true);
  assert.deepEqual([b.items, b.deaths, b.hp], [["treads"], 1, b.maxHp]);
  assert.deepEqual(b.purchases, {});
  assert(b.cooldowns.railgun > now);
  assert(Math.hypot(b.x - a.x, b.y - a.y) > 600);
  // Nobody scores for a tank that destroys itself.
  kill(c, c);
  assert.deepEqual([c.kills, c.deaths], [0, 1]);
  a.kills = ffa.kills - 1;
  b.spawnProtectedUntil = 0;
  kill(b, a);
  assert.equal(r.phase, "finished");
  assert.equal(r.winner, a.team);
  tick(r, r.rematchAt + 1);
  assert.equal(r.phase, "fight");
  assert(tanks.every((p) => p.alive && !p.kills && !p.credits && !p.items.length));
});

test("a new free-for-all tank is safe until it attacks, and the clock ends the match", () => {
  const { applyDamage } = require("./combat.cjs"),
    { ffa } = require("./loadouts.js").demo;
  const { r, tanks } = brawl(["soldier", "scout"]),
    [a, b] = tanks;
  const real = Date.now;
  try {
    const at = r.startsAt + 100;
    Date.now = () => at;
    applyDamage(r, a, 50);
    assert.equal(a.hp, a.maxHp);
    action(r, a, { type: "shoot", life: a.life, angle: 0 }, at);
    applyDamage(r, a, 50);
    assert(a.hp < a.maxHp);
  } finally {
    Date.now = real;
  }
  b.kills = 2;
  tick(r, r.startsAt + ffa.time + 1);
  assert.deepEqual([r.phase, r.winner], ["finished", b.team]);
});

test("free-for-all sends only what is near and visible", () => {
  const { snapshot } = require("./combat.cjs");
  const { r, tanks } = brawl(["soldier", "scout"]),
    [a, b] = tanks;
  let sent;
  a.ws.send = (m) => (sent = JSON.parse(m));
  Object.assign(a, { x: 1000, y: 1500 });
  Object.assign(b, { x: 3900, y: 3400 });
  snapshot(r);
  const far = sent.players.find((p) => p.id === b.id);
  assert.equal(far.hidden, true);
  assert.equal(far.x, undefined);
  assert.equal(far.name, b.name);
  Object.assign(b, { x: 1150, y: 1500 });
  snapshot(r);
  assert.equal(sent.players.find((p) => p.id === b.id).x, 1150);
});

test("bots fight a whole match with every kind of tank and obey the rules", () => {
  const Bots = require("./bots.cjs"),
    Kit = require("./loadouts.js"),
    real = Date.now;
  let clock = real();
  Date.now = () => clock;
  try {
    const { r, tanks } = brawl(Object.keys(Kit.classes));
    const used = new Set();
    for (const p of tanks) {
      p.bot = true;
      p.ws = null;
    }
    tanks[0].ws = {
      readyState: 1,
      bufferedAmount: 0,
      send(raw) {
        const m = JSON.parse(raw);
        if (m.type !== "state") used.add(m.name || m.type);
      },
    };
    for (let i = 0; i < 60 * 480 && r.phase === "fight"; i++) {
      clock += 1000 / 60;
      Bots.step(r, clock);
      tick(r, clock);
      for (const p of tanks)
        if (p.alive && !p.hopTicks) assert(arena.inside(p.x, p.y, 29));
    }
    const kills = tanks.reduce((sum, p) => sum + p.kills, 0);
    assert(kills >= 15, "kills: " + kills);
    assert(tanks.some((p) => p.items.length));
    assert(used.size >= 12, [...used].join());
  } finally {
    Date.now = real;
  }
});

test("bots check the last visible bush entrance without tracking a concealed tank", () => {
  const Bots = require("./bots.cjs");
  const { r, a, b, start } = duel("soldier", "scout");
  r.map = "yard";
  Object.assign(a, { bot: true, x: 2100, y: 1970 });
  Object.assign(b, { x: 2370, y: 1970 });
  Bots.step(r, start);
  a.mind.thinkAt = start + 1;
  b.x = 2380;
  Bots.step(r, start + 1);
  assert.equal(a.mind.target, b);
  b.x = 2400;
  Bots.step(r, start + 18);
  assert.equal(a.mind.target, null);
  assert.deepEqual(a.mind.seen, { x: 2430, y: 1970, bush: true });
  b.x = 2600;
  Bots.step(r, start + 200);
  assert.equal(a.mind.seen.x, 2430);
  assert.equal(a.queue[0].fire, false);
  assert(a.queue[0].x > 0);
  assert(!a.mind.tracks.has(b.id));
});

test("a strafing bot turns back into grass when it can keep its line of fire", () => {
  const Bots = require("./bots.cjs");
  const { r, a, b, start } = duel("soldier", "scout");
  r.map = "yard";
  Object.assign(a, { bot: true, x: 2500, y: 2030 });
  Object.assign(b, { x: 2860, y: 2030 });
  Bots.step(r, start);
  Object.assign(a.mind, { thinkAt: start, strafe: 1, strafeUntil: Infinity });
  Bots.step(r, start + 17);
  assert(a.queue[0].y < 0);
  assert(arena.hidden(a, b));
});

test("bots route around temporary rocks, owners can cross, and removal reopens the route", () => {
  const { waypoint } = require("./bots.cjs");
  const { a, b, r, start } = duel("mountaineer", "soldier");
  r.map = "yard";
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2450, y: 2500 });
  action(r, a, { type: "rockwall", angle: 0, range: 150, life: a.life }, start);
  assert(r.rocks.length);
  assert.equal(waypoint(a, b), b);
  const around = waypoint(b, a);
  assert.notEqual(around.y, a.y);
  assert(arena.clear(around.x, around.y, 32, b.id));
  r.rocks = [];
  require("./walls.cjs").syncRocks(r);
  assert.equal(waypoint(b, a), a);
});

test("a hurt Mountaineer bot disengages behind its wall and uses the pick through it", t => {
  t.mock.method(Math, "random", () => 0.1);
  const Bots = require("./bots.cjs");
  const { a, b, r, start } = duel("mountaineer", "soldier");
  r.map = "yard";
  Object.assign(a, { bot: true, hp: 100, x: 2150, y: 2500 });
  Object.assign(b, { x: 2450, y: 2500 });
  action(r, a, { type: "rockwall", angle: 0, range: 150, life: a.life }, start);
  Bots.step(r, start);
  Bots.step(r, start + 200);
  Bots.step(r, start + 700);
  assert.equal(a.queue[0].fire, false);
  assert(a.queue[0].x < 0);
  assert(r.picks.some(k => k.kind === "pick" && k.owner === a.id));
});

test("bots don't react to a tank they can't see", () => {
  const Bots = require("./bots.cjs");
  const { r, tanks } = brawl(["soldier", "scout"]),
    [bot, foe] = tanks;
  bot.bot = true;
  Object.assign(bot, { x: 1000, y: 1500 });
  Object.assign(foe, { x: 1300, y: 1500, cloakUntil: Infinity });
  foe.x = 1350;
  const at = r.startsAt + 1;
  for (let i = 0; i < 60; i++) Bots.step(r, at + i * 17);
  assert.equal(bot.mind.target, null);
  assert.equal(bot.queue[0].fire, false);
  foe.cloakUntil = 0;
  for (let i = 60; i < 120; i++) Bots.step(r, at + i * 17);
  assert.equal(bot.mind.target, foe);
});

test("the host fills a 2v2 with bots and a friend can take one over", { timeout: 15000 }, async (t) => {
  const { open, join } = await liveHost(t);
  const a = await open();
  a.send({ type: "create", mode: "2v2", classId: "soldier" });
  await a.until((c) => c.state);
  const { code } = a.joined,
    bots = () => a.state.players.filter((p) => p.bot);
  const b = await join(code);
  await b.until((c) => c.state?.players.length === 2);
  assert.equal(b.state.host, a.joined.id);
  // Only the host controls bots.
  b.send({ type: "bot", fill: true });
  a.send({ type: "bot", add: true, team: 0 });
  await a.until((c) => c.state.players.length === 3);
  assert.deepEqual(bots().map((p) => p.team), [0]);
  a.send({ type: "bot", remove: bots()[0].id });
  await a.until((c) => c.state.players.length === 2);
  assert.equal(a.state.started, false);
  // Only the host sets the level, and it must be a real one.
  assert.equal(a.state.botLevel, "normal");
  b.send({ type: "bot", level: "easy" });
  a.send({ type: "bot", level: "toString" });
  a.send({ type: "bot", level: "hard" });
  await a.until((c) => c.state.botLevel !== "normal");
  assert.equal(a.state.botLevel, "hard");
  a.send({ type: "bot", remove: b.joined.id });
  a.send({ type: "bot", fill: true });
  await a.until((c) => c.state.started);
  assert.deepEqual(a.state.players.map((p) => p.team).sort(), [0, 0, 1, 1]);
  const c = await join(code);
  await c.until((c) => c.state?.started);
  assert.equal(c.state.players.length, 4);
  assert.equal(c.state.players.filter((p) => p.bot).length, 1);
  const d = await join(code),
    e = await open();
  e.send({ type: "join", code });
  await e.until((c) => /taken/.test(c.error?.detail));
  await d.until((c) => c.state && !c.state.players.some((p) => p.bot));
});

test("the host starts a free-for-all, and it keeps going as people come and go", { timeout: 15000 }, async (t) => {
  const { open, join } = await liveHost(t);
  const a = await open();
  a.send({ type: "create", mode: "ffa", classId: "soldier" });
  await a.until((c) => c.state);
  a.send({ type: "start" });
  const b = await join(a.joined.code);
  await a.until((c) => c.state.players.length === 2);
  b.send({ type: "start" });
  a.send({ type: "bot", add: true });
  await a.until((c) => c.state.players.length === 3);
  assert.equal(a.state.started, false);
  a.send({ type: "start" });
  await a.until((c) => c.state.started);
  assert.equal(a.state.map, "field");
  const late = await join(a.joined.code);
  await late.until((c) => c.state?.players.find((p) => p.id === c.joined.id).alive);
  assert.equal(new Set(a.state.players.map((p) => p.team)).size, a.state.players.length);
  b.ws.close();
  late.send({ type: "leave" });
  await a.until((c) => c.state.players.length === 3);
  assert.equal(a.state.started, true);
});

test("match records count effective healing and damage and survive the buy phase", () => {
  const {applyDamage} = require("./combat.cjs");
  const {heal,publicStats} = require("./match-stats.cjs");
  const a=makePlayer(null,"gunner",0), b=makePlayer(null,"scout",1);
  const r={started:true,phase:"fight",round:1,players:new Map([[a.id,a],[b.id,b]])};
  a.hp-=4;
  heal(a,a,20); heal(a,a,20);
  b.hp=10;
  applyDamage(r,b,500,0,0,false,{by:a});
  assert.equal(a.kills,1); assert.equal(b.deaths,1);
  assert.equal(a.matchStats.dealt,10); assert.equal(b.matchStats.taken,10);
  assert.equal(a.matchStats.healed,4);
  a.matchStats.ticks=120;
  assert.equal(publicStats(a).dps,5);
  resetRound(r);
  assert.equal(a.kills,1);assert.equal(a.matchStats.healed,4);
  resetRound(r,true);
  assert.equal(a.kills,0);assert.equal(b.matchStats.taken,0);
});

test("Reckless Hammer keeps its reach and 75 degree arc after Blitzkrieg, but stuns longer", () => {
  for (const empowered of [false, true])
    for (const [gap, degrees, hits] of [
      [245, 0, true],
      [247, 0, false],
      [150, 37, true],
      [150, 38, false],
    ]) {
      const { a, b, use, advance, start } = duel("enforcer", "soldier");
      const at = (degrees * Math.PI) / 180;
      b.x = a.x + gap * Math.cos(at);
      b.y = a.y + gap * Math.sin(at);
      a.hammerReadied = true;
      a.hammerReadyAt = 0;
      a.hammerEmpowered = empowered;
      use(a, "hammer");
      advance(20, 1);
      assert.equal(b.hp < b.maxHp, hits, [empowered, gap, degrees].join());
      if (hits) assert.equal(b.stunnedUntil, start + 20 + (empowered ? 1400 : 800));
    }
});

test("Incendiary Rounds don't slow the Gunner's fire", () => {
  const Kit = require("./loadouts.js"),
    p = makePlayer(null, "gunner", 0);
  const before = Kit.interval(p, 1000);
  p.incendiaryUntil = 5000;
  assert.equal(Kit.interval(p, 1000), before);
});

test("only kills made by an ultimate count toward Ultimate Abuser", () => {
  const kills = (aClass, act) => {
    const d = duel(aClass, "soldier");
    d.b.x = d.a.x + 150;
    d.b.y = d.a.y;
    d.b.hp = 1;
    act(d);
    assert.equal(d.b.alive, false, aClass);
    return d.a.matchStats.ultKills;
  };
  const firing = (setup) => (d) => {
    setup?.(d);
    d.use(d.a, "shoot", 10);
    d.advance(10, 30);
  };
  assert.equal(kills("scout", firing()), 0);
  assert.equal(kills("scout", ({ a, rail }) => rail(a)), 1);
  assert.equal(kills("soldier", ({ a, b, use, advance }) => ((b.x = a.x + 300), use(a, "slam"), advance(0, 40))), 1);
  assert.equal(kills("tesla", firing()), 0);
  assert.equal(
    kills("tesla", firing(({ a, start }) => (a.breakdownUntil = start + 60000))),
    1,
  );
});

test("a bot's level changes how soon it fires, and stays through a new round", () => {
  const Bots = require("./bots.cjs");
  const firstShot = (level) => {
    const { r, tanks } = brawl(["soldier", "scout"]),
      [bot, foe] = tanks;
    Object.assign(bot, { bot: true, botLevel: level, x: 1000, y: 1500, angle: 0 });
    Object.assign(foe, { x: 1300, y: 1500, spawnProtectedUntil: 0 });
    for (let i = 0; i < 200; i++) {
      Bots.step(r, r.startsAt + 1 + i * 17);
      if (bot.queue[0].fire) return i * 17;
    }
    return Infinity;
  };
  const [easy, normal, hard] = ["easy", "normal", "hard"].map(firstShot);
  assert(hard >= 200 && hard < normal && normal < easy, [hard, normal, easy].join());
  const r = { players: new Map(), botLevel: "hard", mode: "duel", teamSize: 1 };
  const bot = Bots.makeBot(r, 0);
  r.players.set(bot.id, bot);
  resetRound(r, true);
  assert.equal(bot.botLevel, "hard");
});

// How many pieces of a room's cover are gone.
const missing = (r) =>
  (r.walls?.shapes || []).reduce(
    (n, { gone }) => n + (gone ? gone.reduce((a, b) => a + b, 0) : 0),
    0,
  );

test("guns chip at cover, explosives carve holes, and the border holds", () => {
  const Kit = require("./loadouts.js"),
    Walls = require("./walls.cjs");
  // Pieces gone after two seconds of fire at one spot.
  const dug = {};
  for (const id of Object.keys(Kit.classes)) {
    const { a, b, r, start } = duel(id, "soldier");
    r.map = "yard";
    arena.use("yard");
    const { x, y, h } = arena.shapes.find((s) => s.cover.h > 200).cover;
    for (let i = 0; i < 120; i++) {
      Object.assign(a, { x: x - 100, y: y + h / 2 });
      Object.assign(b, { x: 3300, y: 1950 });
      action(r, a, { type: "shoot", life: a.life, angle: 0 }, start + i * 17);
      tick(r, start + i * 17);
    }
    dug[id] = missing(r);
    // Cover in other rooms is untouched.
    arena.use("yard");
    assert(arena.shapes.every((s) => !s.gone));
  }
  assert(dug.artillery > 20, JSON.stringify(dug));
  assert(dug.enforcer > dug.soldier && dug.soldier > 0, JSON.stringify(dug));
  assert.deepEqual([dug.scout, dug.tesla, dug.gunner, dug.flanker], [2, 2, 0, 4]);

  const r = { map: "yard", players: new Map() };
  arena.use("yard");
  const { id, x, y, w, h } = arena.shapes.find((s) => s.cover.h > 200).cover,
    middle = y + h / 2,
    through = () => !arena.hit(x - 5, middle, x + w - 0.01, middle);
  Walls.crater(r, { x, y: middle }, 40);
  assert(r.walls.shapes[id].gone);
  assert(!through());
  // Only the spot that was hit is missing.
  assert(arena.hit(x - 5, y + 20, x + w, y + 20).x < x + 1);
  Walls.crater(r, { x: x + 40, y: middle }, 60);
  assert(through());
  for (let at = x - 30; at <= x + w + 30; at += 5) assert(arena.clear(at, middle));
  // The browser rebuilds the same walls from what the host sends.
  const copy = arena.wallsFrom("yard", r.walls.code);
  assert.deepEqual(copy.standing, r.walls.standing);
  Walls.crater(r, { x, y: y + 20 }, 20);
  const next = arena.wallsFrom("yard", r.walls.code, copy);
  assert.deepEqual(next.standing, r.walls.standing);
  assert(arena.broken(copy, next)[0].length > 2);
  assert.equal(arena.broken(next, arena.wallsFrom("yard", "", next)).length, 0);

  const border = arena.walls.slice(0, 4);
  Walls.crater(r, { x: 1500, y: 2500 }, 200);
  assert.equal(arena.hit(1600, 2500, 1400, 2500).block, undefined);
  assert.deepEqual(arena.walls.slice(0, 4), border);

  const room = duel("soldier", "scout").r;
  room.walls = r.walls;
  resetRound(room);
  assert.equal(missing(room), 0);
});

test("the Railgun bores through cover, and the hammer and sword dent it", () => {
  const Walls = require("./walls.cjs"),
    r = { map: "yard", players: new Map() };
  arena.use("yard");
  const { x, y, w, h } = arena.shapes.find((s) => s.cover.h > 200).cover,
    p = { x: x - 100, y: y + h / 2 },
    through = () => !arena.hit(x - 5, p.y, x + w - 0.01, p.y);
  Walls.beam(r, p, 0, 1800, 14);
  assert(through());
  assert(!arena.clear(x + w / 2, p.y));
  for (const swing of ["slash", "smash"]) {
    r.walls = null;
    arena.use("yard");
    Walls[swing](r, p, 0, 216, 0.6, swing === "slash" ? 12 : 46);
    assert(missing(r) > 10, swing);
    assert(!through(), swing);
    // Nothing behind the tank is touched.
    assert(r.walls.shapes.every((s) => !s.gone || s.cover.x > p.x));
  }
});

test("broken cover returns in free-for-all, but not on top of a tank", () => {
  const Walls = require("./walls.cjs"),
    { regrow } = require("./loadouts.js").demo.wall;
  const { r, tanks } = brawl(["soldier", "scout"]),
    [a] = tanks;
  arena.use("field");
  const { x, y, w, h } = arena.shapes[0].cover;
  Walls.crater(r, { x: x + w / 2, y: y + h / 2 }, 60);
  const lost = missing(r);
  assert(lost > 50);
  Object.assign(a, { x: x + w / 2, y: y + h / 2 });
  const back = Date.now() + regrow + 50;
  Walls.regrow(r, back);
  assert.equal(missing(r), lost);
  a.x -= 400;
  Walls.regrow(r, back);
  assert.equal(missing(r), 0);
  assert.equal(r.walls.code, "");
});

test("a remote charge destroys a tank below 20% health, whatever its armor", () => {
  const blast = (share) => {
    const { a, b, r, start } = duel("scout", "enforcer");
    b.items = ["weave", "bulwarkPlate", "fortress", "era"];
    b.maxHp = 1000;
    b.hp = 1000 * share;
    Object.assign(b, { x: a.x + 200, y: a.y });
    action(r, a, { type: "charge", life: a.life, angle: 0, range: 200 }, start);
    action(r, a, { type: "charge", life: a.life, angle: 0 }, start + 100);
    for (let i = 0; i < 70; i++) tick(r, start + 100 + i * 17);
    return b.alive;
  };
  assert.equal(blast(0.21), true);
  assert.equal(blast(0.19), false);
});

test("bots spend their credits and change tanks when one keeps losing", () => {
  const { shop } = require("./bot-shop.cjs"),
    Kit = require("./loadouts.js");
  let swaps = 0;
  for (let i = 0; i < 60; i++) {
    const { a, b, r } = duel("soldier", "artillery");
    Object.assign(b, { bot: true, botLevel: "hard", credits: 0 });
    for (let round = 1; round <= 3; round++) {
      Object.assign(r, { phase: "buy", winner: 0, round });
      a.ready = b.ready = false;
      b.credits += Kit.roundCredits(round);
      const before = b.credits,
        had = b.items.length;
      shop(r, b);
      assert.equal(b.ready, true);
      assert(b.credits >= 0);
      if (round === 1) assert(b.credits < before && b.items.length > had);
      assert(b.items.every((id) => Kit.fits(b.classId, id)));
    }
    if (b.classId !== "artillery") swaps++;
  }
  assert(swaps > 35, "swaps: " + swaps);
});

test("a remote charge does not stick to a tank through cover", () => {
  const { r, a, b } = duel("scout", "soldier"),
    throwAt = (range) => {
      r.fields = [];
      a.cooldowns = {};
      action(r, a, { type: "charge", life: a.life, angle: 0, range });
      return r.fields[0].stuck;
    };
  arena.use(r.map, r.walls);
  const { x, y, w, h } = arena.shapes.find((s) => s.cover.h > 200).cover;
  Object.assign(a, { x: x - 60, y: y + h / 2 });
  Object.assign(b, { x: x + w + 60, y: a.y });
  // Landing short of the wall, then beyond it beside the tank.
  assert.equal(throwAt(20), undefined);
  assert.equal(throwAt(190), undefined);
  // A hole in the wall lets it through.
  require("./walls.cjs").crater(r, { x: x + w / 2, y: a.y }, 60);
  assert.equal(throwAt(190), b.id);
  // It can't be thrown farther than its range.
  throwAt(9999);
  assert(Math.abs(r.fields[0].x - a.x) <= 310);
});

test("Tracker hits harder with distance, and the bouncing round turns corners", () => {
  const Kit = require("./loadouts.js"),
    { primaryDamage } = require("./ballistics.cjs");
  assert.equal(primaryDamage(62, 0, "tracker"), 62);
  assert.equal(primaryDamage(62, 900, "tracker"), 75);
  assert.equal(primaryDamage(62, 1040, "tracker"), 78);
  assert.equal(primaryDamage(62, 3000, "tracker"), 78);
  assert.equal(primaryDamage(62, 1040, "tracker", "hesh"), 78);
  assert.equal(Math.round((1000 * Kit.classes.tracker.damage) / Kit.classes.tracker.fireRate), 65);

  const { a, b, r, use, advance } = duel("tracker", "soldier");
  arena.use(r.map, r.walls);
  // Fired at the top border, it comes back down onto a tank beside it.
  Object.assign(a, { x: 2420, y: 2500 });
  Object.assign(b, { x: 2580, y: 2500 });
  const up = Math.atan2(-(2500 - 1850), 80);
  use(a, "shoot", 0, up);
  advance(0, 60);
  assert.equal(b.hp, b.maxHp);
  assert.equal(r.bullets.length, 0);
  use(a, "ricochet", 1000);
  assert.equal(a.bounceReady, true);
  use(a, "shoot", 1000, up);
  assert.equal(a.bounceReady, false);
  advance(1000, 60);
  // 52 x 1.25 x the full 25% range bonus, less Soldier's 8% armor class.
  assert.equal(b.maxHp - b.hp, Math.round(Math.round(52 * 1.25 * 1.25) * 0.92));
  // It flies at 60% speed and is gone after two seconds.
  Object.assign(b, { x: 3300, y: 1950 });
  use(a, "ricochet", 12000);
  use(a, "shoot", 12000, 0.4);
  const round = r.bullets[0];
  assert.equal(Math.round(Math.hypot(round.vx, round.vy)), Math.round(Kit.classes.tracker.bulletSpeed * 0.6));
  advance(12000, 55);
  assert(round.bounces >= 1, String(round.bounces));
  assert(arena.inside(round.x, round.y, 0));
  advance(13000, 20);
  assert.equal(r.bullets.length, 1);
  advance(13334, 45);
  assert.equal(r.bullets.length, 0);
});

test("Mark spends its four-second window on the first shot, hit or miss", () => {
  const Kit = require("./loadouts.js"),
    { startDash } = require("./motion.js");
  const { a, b, r, use, advance, start } = duel("tracker", "soldier");
  Object.assign(a, { x: 2420, y: 2500 });
  Object.assign(b, { x: 2580, y: 2500 });
  const shot = (age) => {
    const hp = b.hp;
    use(a, "shoot", age, 0);
    advance(age, 10);
    return hp - b.hp;
  };
  const plain = shot(0);
  use(a, "mark", 900);
  assert.equal(a.scan, null);
  assert.equal(a.markUntil, start + 4900);
  assert.equal(shot(1800), Math.round((52 + 40) * 0.92));
  assert.equal(a.scan.id, b.id);
  assert.equal(a.markUntil, 0);
  const now = start + 1900;
  assert(b.snaredUntil > now);
  assert.equal(Kit.speed(b, now), 0);
  assert.equal(startDash(b, 0, now), false);
  assert(Kit.speed(b, b.snaredUntil + 1) > 0);
  assert.equal(shot(2700), plain);
  use(a, "mark", 11000);
  assert.equal(shot(15000), plain);
  use(a, "mark", 21000);
  use(a, "shoot", 21100, Math.PI / 2);
  assert.equal(a.markUntil, 0);
  use(a, "mark", 21900);
  assert.equal(shot(22000), plain);
  assert.equal(a.scan, null);
  assert.equal(a.cooldowns.mark, start + 21000 + 10000);
});

test("Supply Drop warns, crushes cover, hurts enemies and supplies a teammate", () => {
  const Kit = require("./loadouts.js"),
    { supply } = Kit.demo;
  const { a, b, r, start } = duel("tracker", "soldier");
  arena.use(r.map, r.walls);
  const { x, y, w, h } = arena.shapes.find((s) => s.cover.h > 200).cover;
  Object.assign(a, { x: x - 200, y: y + h / 2 });
  Object.assign(b, { x: x + w + 50, y: y + h / 2 });
  action(r, a, { type: "supply", life: a.life, angle: 0, range: 200 + w / 2 }, start);
  const run = (from, to) => {
    for (let t = from; t < to; t += 1000 / 60) tick(r, start + t);
  };
  run(0, supply.fall - 50);
  assert.equal(b.hp, b.maxHp);
  assert(!arena.clear(x + w / 2, y + h / 2));
  run(supply.fall - 50, supply.fall + 50);
  assert.equal(b.maxHp - b.hp, Math.round(supply.damage * 0.92));
  arena.use(r.map, r.walls);
  assert(arena.clear(x + w / 2, y + h / 2));
  // Enemies can't take it.
  Object.assign(b, { x: x + w / 2, y: y + h / 2 });
  run(1000, 1100);
  assert.equal(b.bonusHp, 0);
  assert.equal(r.fields.length, 1);
  Object.assign(b, { x: 3300, y: 3000 });
  Object.assign(a, { x: x + w / 2, y: y + h / 2 });
  run(1100, 1200);
  assert.equal(r.fields.length, 0);
  assert.equal(a.bonusHp, 75);
  const speed = Kit.speed(a, start + 1200);
  assert(Math.abs(speed / Kit.classes.tracker.speed - 1.1) < 1e-9);
  // The extra health takes damage first.
  Object.assign(b, { x: a.x + 120, y: a.y });
  action(r, b, { type: "shoot", life: b.life, angle: Math.PI }, start + 1300);
  run(1300, 1400);
  assert(a.bonusHp < 100 && a.bonusHp > 0);
  assert.equal(a.hp, a.maxHp);
  run(1400, 1200 + supply.boost + 100);
  assert.equal(a.bonusHp, 0);
  assert.equal(Kit.speed(a, start + 1200 + supply.boost + 100), Kit.classes.tracker.speed);
});

test("Soldier keeps firing while Aegis Shield is up", () => {
  const { a, r, use } = duel("soldier", "gunner");
  use(a, "shield", 0, 0);
  assert(a.shieldUntil > 0);
  use(a, "shoot", 100, 0);
  assert.equal(r.bullets.length, 1);
});

test("with a password set, only signed-in browsers get the game", async (t) => {
  const secret = "test-" + Math.random().toString(36).slice(2);
  const proc = spawn(process.execPath, [require.resolve("./host.cjs")], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1", TREADLINE_PASSWORD: secret },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => proc.kill());
  const [log] = await once(proc.stdout, "data");
  const base = "http://127.0.0.1:" + String(log).match(/localhost:(\d+)/)[1] + "/";
  const socket = (headers) =>
    new Promise((done) => {
      const ws = new WebSocket(base.replace("http", "ws") + "play", { headers });
      ws.on("open", () => (ws.close(), done(true)));
      ws.on("error", () => done(false));
    });
  assert.equal(await (await fetch(base + "healthz")).text(), "ready");
  const gate = await fetch(base + "?room=ABCD");
  assert.equal(gate.status, 401);
  const form = await gate.text();
  assert.match(form, /name="password"/);
  assert.match(form, /value="\/\?room=ABCD"/);
  assert(!form.includes(secret));
  assert.equal((await fetch(base + "client.js")).status, 401);
  assert.equal((await fetch(base + "loadouts.js")).status, 401);
  assert.equal(await socket({}), false);

  const post = (password, next = "/?room=ABCD") =>
    fetch(base + "login", {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password, next }),
    });
  const wrong = await post("nope");
  assert.equal(wrong.status, 403);
  assert.equal(wrong.headers.get("set-cookie"), null);
  const right = await post(secret);
  assert.equal(right.status, 303);
  assert.equal(right.headers.get("location"), "/?room=ABCD");
  const cookie = right.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert(!cookie.includes(secret));
  const pass = { cookie: cookie.split(";")[0] };
  assert.equal((await fetch(base, { headers: pass })).status, 200);
  assert.equal((await fetch(base + "client.js", { headers: pass })).status, 200);
  assert.equal(await socket(pass), true);
  assert.equal(await socket({ cookie: "treadline_session=forged" }), false);
  // A sign-in never sends anyone to another site.
  assert.equal((await post(secret, "//example.com")).headers.get("location"), "/");
});

test("Crushing Slam lands over cover, builds an arena and pulls an enemy back once", () => {
  const Kit = require("./loadouts.js"),
    { slam } = Kit.demo;
  const { a, b, r, start } = duel("soldier", "gunner");
  arena.use(r.map, r.walls);
  const { x, y, w, h } = arena.shapes.find((s) => s.cover.h > 200).cover;
  Object.assign(a, { x: x - 90, y: y + h / 2 });
  Object.assign(b, { x: x + w + 120, y: y + h / 2 });
  const spot = { x: x + w + 100, y: y + h / 2 };
  assert(Math.hypot(spot.x - a.x, spot.y - a.y) <= slam.range);
  action(r, a, { type: "slam", life: a.life, angle: 0, ...spot }, start);
  const run = (from, to, input) => {
    for (let t = from; t < to; t += 1000 / 60) {
      if (input) b.queue.push({ seq: (b.seq = (b.seq || 0) + 1), ...input });
      tick(r, start + t);
    }
  };
  run(0, 40 * (1000 / 60));
  assert(a.x > x + w);
  assert.equal(b.maxHp - b.hp, Math.round(slam.damage * 0.85));
  const f = r.fields.find((f) => f.mode === "slam");
  assert.equal(f.radius, slam.arena);
  assert.equal(a.guardHp, slam.guard);
  const now = start + 700;
  assert(Math.abs(Kit.speed(a, now) / Kit.classes.soldier.speed - 1.2) < 1e-9);
  // Guard health takes damage before the hull.
  const hull = a.hp;
  Object.assign(b, { x: a.x + 150, y: a.y });
  action(r, b, { type: "shoot", life: b.life, angle: Math.PI }, start + 700);
  run(700, 800);
  assert(a.guardHp < slam.guard);
  assert.equal(a.hp, hull);
  // Driving out the first time throws the gunner back to the flag. It drives
  // whichever way is open ground.
  const [dx, dy] = [[1, 0], [0, 1], [0, -1], [-1, 0]].find(([dx, dy]) =>
    [0, 40, 80, 120, 160].every((k) =>
      arena.clear(f.x + dx * (slam.arena - 5 + k), f.y + dy * (slam.arena - 5 + k)),
    ),
  );
  const edge = () => Object.assign(b, { x: f.x + dx * (slam.arena - 5), y: f.y + dy * (slam.arena - 5) });
  const out = { x: dx, y: dy, angle: 0, fire: false };
  edge();
  run(800, 1600, out);
  assert.equal(f.held[b.id], "pulled");
  assert(Math.hypot(b.x - f.x, b.y - f.y) < slam.arena);
  // The second time it is let go.
  edge();
  run(1600, 2600, out);
  assert.equal(f.held[b.id], "free");
  assert(Math.hypot(b.x - f.x, b.y - f.y) > slam.arena);
  // Outside the arena, or once it ends, the Soldier loses the boost.
  const over = f.end - start + 50;
  run(2600, over);
  assert.equal(a.guardHp, 0);
  assert.equal(r.fields.length, 0);
  assert.equal(Kit.speed(a, start + over), Kit.classes.soldier.speed);
});

test("teleporter pads pair up, change pairs every 15s and move tanks between them", () => {
  const { portal } = require("./loadouts.js").demo;
  const { a, r, start } = duel("soldier", "scout");
  r.startsAt = start;
  arena.use("yard");
  for (const pad of arena.pads) assert(arena.clear(pad.x, pad.y, portal.radius));
  const pairs = (elapsed) =>
    arena.portals(elapsed).map((pad) => arena.pads.findIndex((p) => p.x === pad.partner.x && p.y === pad.partner.y));
  assert.deepEqual(pairs(0), [1, 0, 3, 2]);
  assert.deepEqual(pairs(portal.cycle), [2, 3, 0, 1]);
  assert.deepEqual(pairs(2 * portal.cycle), [3, 2, 1, 0]);
  assert.deepEqual(pairs(3 * portal.cycle), [1, 0, 3, 2]);
  // Partners always share a colour, and the two pairs differ.
  const now = arena.portals(0);
  assert.equal(now[0].color, now[1].color);
  assert.notEqual(now[0].color, now[2].color);

  const [from, to] = arena.pads;
  Object.assign(a, { x: from.x, y: from.y });
  tick(r, start + 100);
  assert(Math.hypot(a.x - to.x, a.y - to.y) <= portal.exit + 1);
  assert(Math.hypot(a.x - to.x, a.y - to.y) > portal.reach);
  // Back on a pad straight away, nothing happens until the rest ends.
  Object.assign(a, { x: to.x, y: to.y });
  tick(r, start + 200);
  assert.equal(a.x, to.x);
  tick(r, start + 100 + portal.rest);
  assert(Math.hypot(a.x - from.x, a.y - from.y) <= portal.exit + 1);
  // The training ground has none.
  arena.use("range");
  assert.equal(arena.portals(0).length, 0);
  arena.use("yard");
});

test("spectators follow one tank's view, read all-chat and can't act", { timeout: 10000 }, async (t) => {
  const proc = spawn(process.execPath, [require.resolve("./host.cjs")], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const clients = [];
  t.after(() => {
    for (const ws of clients) ws.terminate();
    proc.kill();
  });
  const [log] = await once(proc.stdout, "data"),
    port = String(log).match(/localhost:(\d+)/)[1];
  const connect = async () => {
    const ws = new WebSocket("ws://127.0.0.1:" + port + "/play");
    clients.push(ws);
    await once(ws, "open");
    return ws;
  };
  const next = (ws, test) =>
    new Promise((resolve) => {
      const handle = (raw) => {
        const m = JSON.parse(raw);
        if (!test(m)) return;
        ws.off("message", handle);
        resolve(m);
      };
      ws.on("message", handle);
    });
  const a = await connect(),
    b = await connect(),
    c = await connect();
  let joined = next(a, (m) => m.type === "joined");
  a.send(JSON.stringify({ type: "create", name: "Ann", classId: "tesla" }));
  const { code, id: ann } = await joined;
  joined = next(b, (m) => m.type === "joined");
  b.send(JSON.stringify({ type: "join", code, name: "Bo", classId: "scout" }));
  const { id: bo } = await joined;
  joined = next(c, (m) => m.type === "joined");
  c.send(JSON.stringify({ type: "watch", code, name: "Cy" }));
  const watching = await joined;
  assert.equal(watching.spectator, true);
  assert.equal(watching.token, undefined);
  const view = await next(c, (m) => m.type === "state" && m.spectating);
  assert([ann, bo].includes(view.spectating.follow));
  assert.equal(view.spectators, 1);
  // The players' own snapshots still have no spectating view.
  const own = await next(a, (m) => m.type === "state");
  assert.equal(own.spectating, undefined);
  // Switching follows the other tank.
  const before = view.spectating.follow;
  c.send(JSON.stringify({ type: "follow", step: 1 }));
  const switched = await next(c, (m) => m.type === "state" && m.spectating.follow !== before);
  assert.notEqual(switched.spectating.follow, before);
  // Chat reaches players and spectators, with markup left as text.
  const heard = [next(b, (m) => m.type === "chat"), next(c, (m) => m.type === "chat")];
  a.send(JSON.stringify({ type: "chat", text: "  gg <b>wp</b>\u0007 " }));
  for (const m of await Promise.all(heard)) {
    assert.equal(m.text, "gg <b>wp</b>");
    assert.equal(m.name, "Ann");
  }
  const fromWatcher = next(a, (m) => m.type === "chat" && m.name === "Cy");
  c.send(JSON.stringify({ type: "chat", text: "nice", team: true }));
  const said = await fromWatcher;
  assert.equal(said.spectator, true);
  assert.equal(said.team, false);
  // A spectator's game messages do nothing.
  c.send(JSON.stringify({ type: "vote", kind: "resign" }));
  c.send(JSON.stringify({ type: "buy", item: "sleeve", round: 1 }));
  const later = await next(a, (m) => m.type === "state");
  assert.equal(later.vote, null);
  assert.equal(later.players.length, 2);
});

test("pause votes need both sides, resignations end the match, chat has limits", () => {
  const Tools = require("./match-tools.cjs"),
    { resign } = require("./combat.cjs");
  const socket = () => ({ readyState: 1, bufferedAmount: 0, sent: [], send(m) { this.sent.push(JSON.parse(m)); } });
  const room = (size) => {
    const r = { live: true, phase: "fight", startsAt: 0, mode: size > 1 ? "duel" : "duel", teamSize: size, players: new Map() };
    for (let team = 0; team < 2; team++)
      for (let lane = 0; lane < size; lane++) {
        const p = makePlayer(socket(), "soldier", team, lane, size);
        r.players.set(p.id, p);
      }
    return r;
  };
  const log = [];
  const effects = {
    paused: () => log.push("paused"),
    resumed: () => log.push("resumed"),
    resigned: (r, team) => (log.push("resigned " + team), resign(r, team)),
    notice: (r, m) => log.push(m.kind + (m.passed ? " passed" : " failed")),
  };
  // 1v1: one player asks to pause, and only the other's yes pauses.
  let r = room(1);
  const [a, b] = r.players.values();
  Tools.vote(r, a, { type: "vote", kind: "pause" }, 1000, effects);
  assert(r.vote && !r.held);
  Tools.vote(r, b, { type: "vote", yes: true }, 2000, effects);
  assert(r.held && log.includes("paused"));
  assert.equal(r.heldView.until, 2000 + Tools.VOTE.pause);
  Tools.vote(r, b, { type: "vote", kind: "resume" }, 3000, effects);
  Tools.vote(r, a, { type: "vote", yes: true }, 3500, effects);
  assert(!r.held && log.includes("resumed"));
  // A vote nobody answers runs out, and the caller has to wait to ask again.
  Tools.vote(r, a, { type: "vote", kind: "pause" }, 30000, effects);
  Tools.settle(r, 30000 + Tools.VOTE.time, effects);
  assert(!r.vote && log.includes("pause failed"));
  Tools.vote(r, a, { type: "vote", kind: "pause" }, 30000 + Tools.VOTE.time + 1, effects);
  assert(!r.vote);
  // A pause ends by itself.
  Tools.vote(r, a, { type: "vote", kind: "pause" }, 100000, effects);
  Tools.vote(r, b, { type: "vote", yes: true }, 100000, effects);
  assert(r.held);
  Tools.settle(r, 100000 + Tools.VOTE.pause, effects);
  assert(!r.held);
  // Each team gets two pauses a match.
  Tools.vote(r, a, { type: "vote", kind: "pause" }, 200000, effects);
  assert(!r.vote);
  // Alone on a team, resigning needs nobody else.
  Tools.vote(r, a, { type: "vote", kind: "resign" }, 300000, effects);
  assert.equal(r.phase, "finished");
  assert.equal(r.winner, 1);
  assert.equal(b.wins, 5);

  // 3v3: a resignation needs most of the team that resigns.
  r = room(3);
  const team0 = [...r.players.values()].filter((p) => p.team === 0),
    team1 = [...r.players.values()].filter((p) => p.team === 1);
  Tools.vote(r, team0[0], { type: "vote", kind: "resign" }, 1000, effects);
  assert.deepEqual(r.voteView.voters.sort(), team0.map((p) => p.id).sort());
  Tools.vote(r, team1[0], { type: "vote", yes: true }, 1100, effects);
  assert.equal(r.phase, "fight");
  Tools.vote(r, team0[1], { type: "vote", yes: true }, 1200, effects);
  assert.equal(r.phase, "finished");
  assert.equal(r.winner, 1);
  // Bots don't vote.
  r = room(3);
  for (const p of r.players.values()) if (p.team === 1 && p.lane) p.bot = true;
  const [first, , , other] = r.players.values();
  Tools.vote(r, first, { type: "vote", kind: "pause" }, 1000, effects);
  Tools.vote(r, [...r.players.values()][1], { type: "vote", yes: true }, 1100, effects);
  assert(!r.held);
  Tools.vote(r, other, { type: "vote", yes: true }, 1200, effects);
  assert(r.held);

  // Team chat stays on the team. Floods are cut off.
  r = room(3);
  const [x, y, , z] = r.players.values();
  Tools.chat(r, x, { text: "push left", team: true }, 0);
  assert.equal(y.ws.sent.at(-1).text, "push left");
  assert.equal(z.ws.sent.length, 0);
  for (let i = 0; i < 6; i++) Tools.chat(r, x, { text: "spam " + i }, 10 + i);
  // Five messages in 10s, counting the team message.
  assert.equal(z.ws.sent.filter((m) => !m.system).length, 4);
  assert.equal(x.ws.sent.at(-1).system, true);
  Tools.chat(r, x, { text: "x".repeat(500) }, 20000);
  assert.equal(z.ws.sent.at(-1).text.length, Tools.CHAT.length);
});

test("new items: EMP, Fix Er' Up, item shields, Draining Rounds, weak spots and Assault Turbine", () => {
  const Kit = require("./loadouts.js");
  const { applyDamage } = require("./combat.cjs");
  let { a, b, r, use, advance, start } = duel("soldier", "enforcer");
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2350, y: 2500 });
  a.items = ["emp"];
  use(a, "emp");
  advance(10, 30);
  assert(b.empUntil > start + 2000);
  assert.equal(a.cooldowns.emp, start + Kit.demo.emp.cooldown);
  // Abilities don't work, the gun does.
  use(b, "frenzy", 600);
  assert(!(b.frenzyUntil > 0));
  assert(Kit.speed(b, start + 600) < Kit.classes.enforcer.speed * 0.81);
  use(b, "shoot", 700, Math.PI);
  assert(r.bullets.some((x) => x.owner === b.id));
  r.bullets = [];
  use(b, "frenzy", 3000);
  assert(b.frenzyUntil > start + 3000);
  // Frenzy's cooldown starts when it ends.
  assert.equal(b.cooldowns.frenzy, start + 3000 + 4000 + 8000);

  ({ a, b, r, use, advance, start } = duel("soldier", "enforcer"));
  Object.assign(b, { x: 4000, y: 4000 });
  a.items = ["fixer"];
  a.hp = 300;
  use(a, "fixer");
  advance(10, 60);
  assert(a.hp >= 314 && a.hp <= 318);
  applyDamage(r, a, 10);
  const after = a.hp;
  advance(1100, 60);
  assert.equal(a.hp, after);

  // Item shields soak damage before the hull, and don't stack.
  ({ a, b, r, use, advance, start } = duel("soldier", "enforcer"));
  a.barrierHp = 50;
  a.barrierUntil = Date.now() + 5000;
  applyDamage(r, a, 30, a.x, a.y, false, { pierce: true });
  assert.equal(a.hp, a.maxHp);
  assert.equal(a.barrierHp, 20);

  ({ a, b, r, use, advance, start } = duel("gunner", "soldier"));
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2320, y: 2500 });
  a.items = ["draining"];
  a.hp = 100;
  use(a, "shoot");
  advance(0, 20);
  assert(a.hp > 100);

  // A weak spot only counts for rounds arriving on its side.
  ({ a, b, r, use, advance, start } = duel("soldier", "scout"));
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2320, y: 2500 });
  b.weakUntil = Date.now() + 3000;
  b.weakAngle = 0;
  use(a, "shoot");
  advance(0, 20);
  assert.equal(b.maxHp - b.hp, Math.round(18 * 1.2));
  b.hp = b.maxHp;
  b.weakAngle = Math.PI;
  use(a, "shoot", 1000);
  advance(1000, 20);
  assert.equal(b.maxHp - b.hp, 18);

  ({ a, b, r } = duel("flanker", "soldier"));
  a.items = ["turbine"];
  for (let i = 0; i < 25; i++) applyDamage(r, b, 12, b.x, b.y, false, { by: a, pierce: true });
  assert(a.assaultUntil > Date.now());
  assert.equal(Kit.penetration(a, Date.now()).toFixed(2), "0.08");
});

test("Blitzkrieg chases a locked target out of range until it loses sight of it", () => {
  const { a, b, r, use, advance, start } = duel("enforcer", "scout");
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2500, y: 2500 });
  use(a, "blitz");
  assert.equal(a.blitzLock, b.id);
  // The target drives away: the rush still reaches it.
  for (let i = 0; i < 120 && b.hp === b.maxHp; i++) {
    b.x += 4;
    tick(r, start + (i * 1000) / 60);
  }
  assert(b.hp < b.maxHp);
});

test("Mountaineer weaves independently aimed icicles through all three burst shots", () => {
  const { a, b, r, start, use } = duel("mountaineer", "soldier");
  Object.assign(a, { x: 2000, y: 2500, angle: 0 });
  Object.assign(b, { x: 2900, y: 2500 });
  use(a, "ice");
  use(a, "shoot");
  const { gap } = require("./loadouts.js").demo.burst;
  for (let i = 0; i < 3; i++) {
    const angle = (i % 2 ? -1 : 1) * Math.PI / 2;
    use(a, "icicle", i * gap + 1, angle);
    assert.equal(a.icicles, 2 - i);
    assert.equal(r.picks.at(-1).angle, angle);
    assert.equal(a.angle, 0);
    tick(r, start + (i + 1) * gap);
  }
  use(a, "icicle", 3 * gap + 1);
  assert.equal(r.picks.length, 3);
  assert.deepEqual(r.bullets.map(b => b.angle), [0, 0, 0]);
  assert.equal(a.lastShot, start);
});

test("Mountaineer: bursts, the Ice-a-Rang both ways, Rock Wall and Ice³ Cold", () => {
  const Kit = require("./loadouts.js"),
    arena = require("./map.js");
  let { a, b, r, use, advance, start } = duel("mountaineer", "soldier");
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2450, y: 2500 });
  // One trigger pull fires three rounds.
  use(a, "shoot");
  advance(0, 30);
  assert.equal(b.maxHp - b.hp, 3 * Math.round(17.86 * 0.92));
  b.hp = b.maxHp;
  // The pick hits on the way out and again on the way back.
  use(a, "icerang", 1000);
  advance(1000, 120);
  assert.equal(b.maxHp - b.hp, Math.round(70 * 0.92) + Math.round(55 * 0.92));
  assert.equal(r.picks.length, 0);
  b.hp = b.maxHp;
  // Rock Wall blocks tanks and rounds, including its own.
  action(r, a, { type: "rockwall", life: a.life, angle: 0, range: 150 }, start + 3000);
  assert.equal(r.rocks.length, Kit.demo.rock.count);
  assert(r.rocks.every((k) => Math.abs(k.x - 2300) < 1));
  assert(arena.hit(a.x, a.y, b.x, b.y));
  assert(!arena.hit(a.x, a.y, b.x, b.y, "sight"));
  let view;
  a.ws = { readyState: 1, bufferedAmount: 0, send(raw) { view = JSON.parse(raw); } };
  require("./combat.cjs").snapshot(r, start + 3000);
  assert(!view.players.find(p => p.id === b.id).hidden);
  a.ws = null;
  use(a, "shoot", 3100);
  advance(3100, 30);
  assert.equal(b.hp, b.maxHp);
  assert(r.rocks.some((k) => k.hp < k.maxHp));
  const from = b.x;
  for (let i = 0; i < 60; i++) {
    b.queue.push({ seq: i, x: -1, y: 0, angle: Math.PI });
    tick(r, start + 3700 + (i * 1000) / 60);
  }
  assert(b.x >= 2300 + Kit.demo.rock.size / 2 + 29);
  assert(b.x < from);
  // Its own wall: Mountaineer hops over it and speeds up.
  Object.assign(b, { x: 2450, y: 2700 });
  const vaults = new Set();
  for (let i = 0; i < 70; i++) {
    a.queue.push({ seq: 100 + i, x: 1, y: 0, angle: 0 });
    tick(r, start + 4800 + (i * 1000) / 60);
    if (a.vaultUntil) vaults.add(a.vaultUntil);
  }
  assert.equal(vaults.size, 1);
  assert(a.x > 2340);
  assert(a.vaultBoostUntil > start + 4800);
  // The pick flies straight through a Rock Wall.
  assert(!arena.hit(2250, 2500, 2350, 2500, false));
  assert(arena.hit(2250, 2500, 2350, 2500));
  // Rocks crumble when their time is up.
  advance(3000 + Kit.demo.rock.time + 100, 1);
  assert.equal(r.rocks.length, 0);
  assert(!arena.hit(2250, 2500, 2350, 2500));

  ({ a, b, r, use, advance, start } = duel("mountaineer", "soldier"));
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2450, y: 2400 });
  use(a, "icicle");
  assert.equal(r.picks?.length || 0, 0);
  use(a, "ice");
  assert.equal(a.icicles, 3);
  assert.equal(a.cooldowns.ice, start + Kit.ultimates.mountaineer[2]);
  for (let i = 0; i < 3; i++) {
    action(r, a, { type: "icicle", life: a.life, angle: 0, x: b.x, y: b.y }, start + 100 + i * 600);
    advance(100 + i * 600, 30);
  }
  assert.equal(b.maxHp - b.hp, 3 * Math.round(40 * 0.92));
  assert.equal(b.cold, 3);
  assert(Math.abs(Kit.speed(b, start + 2000) / Kit.classes.soldier.speed - 0.7) < 1e-9);
  assert(Math.abs(Kit.interval(b, start + 2000) / Kit.classes.soldier.fireRate - 1 / 0.82) < 1e-9);
  assert.equal(a.icicles, 0);
  // Cold wears off.
  assert.equal(Kit.speed(b, start + 9000), Kit.classes.soldier.speed);
});

test("Hive: drones launch on charges, fire at the target, screen rounds and split into a Swarm", (t) => {
  const Kit = require("./loadouts.js");
  // The host's clock follows the simulated time, so a slow run gives the same result.
  const real = Date.now;
  let clock = 1e12;
  Date.now = () => clock;
  t.after(() => (Date.now = real));
  const game = duel("hive", "soldier"),
    { a, b, r, start } = game,
    use = (p, type, age = 0, angle = 0) => {
      clock = start + age;
      return game.use(p, type, age, angle);
    },
    advance = (from, steps) => {
      for (let i = 0; i < steps; i++) {
        clock = start + from + (i * 1000) / 60;
        tick(r, clock);
      }
    };
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2150, y: 2500 });
  Object.assign(b, { x: 2450, y: 2500 });
  use(a, "swarm");
  assert(!a.cooldowns.swarm);
  assert.equal(a.matchStats.ultimates, 0);
  for (let i = 0; i < 4; i++) use(a, "launch", i * 10);
  assert.equal(r.hive.length, Kit.demo.drone.max);
  assert.equal(a.launchCharges, 0);
  assert.equal(a.cooldowns.launch, start + Kit.demo.drone.recharge);
  // Drones circle the Hive and shoot the soldier: 6 damage each half second.
  advance(0, 150);
  assert(r.hive.every((d) => Math.abs(Math.hypot(d.x - a.x, d.y - a.y) - Kit.demo.drone.orbit) < 1));
  const dealt = b.maxHp - b.hp;
  assert(dealt >= 7 * 6 && dealt <= 15 * 6, "drone damage " + dealt);
  // Rounds can destroy a drone.
  // The soldier fires straight down at the drone on top, which is between it and the Hive.
  for (const x of r.hive) x.hp = 10;
  for (let i = 0; i < 6 && r.hive.length === 3; i++) {
    const top = r.hive.reduce((m, x) => (x.y < m.y ? x : m));
    Object.assign(b, { x: top.x, y: top.y - 100 });
    use(b, "shoot", 2600 + i * 400, Math.PI / 2);
    advance(2600 + i * 400, 12);
  }
  for (const x of r.hive) x.hp = x.maxHp;
  assert.equal(r.hive.length, 2);
  // Recall Screen: drones hug the hull and intercept rounds and remain destructible.
  Object.assign(b, { x: 2450, y: 2500 });
  use(a, "recall", 6000);
  assert(a.screenUntil > start + 6000);
  advance(6000, 30);
  assert(r.hive.every((x) => Math.abs(Math.hypot(x.x - a.x, x.y - a.y) - Kit.demo.screen.orbit) < 1));
  // Swarm: drones become nine micro-drones that home in for 22 each.
  b.hp = b.maxHp;
  b.angle = 0;
  use(a, "swarm", 9200);
  assert.equal(r.hive.filter((x) => x.kind === "micro").length, (2 * Kit.demo.swarm.perDrone));
  assert.equal(r.hive.filter((x) => x.kind === "drone").length, 0);
  advance(9200, 120);
  assert.equal(b.maxHp - b.hp, (2 * Kit.demo.swarm.perDrone) * Math.round(22 * 0.92));
  assert.equal(r.hive.length, 0);
  // Charges come back one at a time.
  advance(12000, 1);
  assert.equal(a.launchCharges, 2);
});

test("Relay: Hive drones share vision of a tank in grass", () => {
  const Hive = require("./hive.cjs"),
    arena = require("./map.js");
  const { a, b, r, start } = duel("hive", "soldier");
  arena.use(r.map, r.walls);
  // Put the soldier in grass, far from the Hive.
  const [x, y, w, h] = arena.grass[0];
  Object.assign(b, { x: x + w / 2, y: y + h / 2 });
  Object.assign(a, { x: x + w / 2, y: y + h + 300 });
  assert(!Hive.teamSees(r, a.team, b, start));
  // Its drone just outside the grass, close enough to see in.
  r.hive = [{ id: "d", kind: "drone", owner: a.id, team: a.team, life: a.life, x: b.x, y: b.y + 95, hp: 40, maxHp: 40 }];
  assert(Hive.teamSees(r, a.team, b, start));
});

test("Flamer: the stream, Heat, Scorch, Heat Vent, Thermite Slug and Meltdown", () => {
  const Kit = require("./loadouts.js"),
    { heal } = require("./match-stats.cjs");
  const { a, b, r, use, advance, start } = duel("flamer", "enforcer");
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2300, y: 2500, angle: 0 });
  Object.assign(b, { x: 2400, y: 2500 });
  const hold = (from, steps) => {
    for (let i = 0; i < steps; i++) {
      a.queue.push({ seq: a.lastProcessedInput + 1, x: 0, y: 0, angle: 0, fire: true });
      tick(r, start + from + (i * 1000) / 60);
    }
  };
  // Flamer stores two dashes.
  assert.equal(Kit.dashStore(a), 2);
  assert.equal(Kit.dashStore(b), 1);
  // Point blank: 10 a tick, every 0.1s, less Enforcer armor.
  hold(0, 60);
  const close = b.maxHp - b.hp;
  assert(close >= 80 && close <= 100, "close " + close);
  assert(Math.abs(a.heat - 25) < 3, "heat " + a.heat);
  assert(b.scorch >= 1);
  // Half damage at the end of its reach, and nothing past it.
  b.hp = b.maxHp;
  b.x = 2300 + Kit.demo.flame.range;
  hold(1000, 60);
  assert(b.maxHp - b.hp < close * 0.6);
  b.hp = b.maxHp;
  b.x = 2300 + Kit.demo.flame.range + 60;
  hold(2000, 30);
  assert.equal(b.hp, b.maxHp);
  // Overheat at 100 Heat stops the stream, and Running Hot adds armor.
  a.heat = 99;
  b.x = 2400;
  hold(3000, 6);
  assert(a.overheatUntil > start + 3000);
  assert(Kit.armor(a, start + 3100) > Kit.classes.flamer.armor + 0.09);
  b.hp = b.maxHp;
  hold(3100, 30);
  assert.equal(b.hp, b.maxHp);
  // Scorch: four stacks cut healing by 48%.
  b.scorch = 4;
  b.scorchUntil = Date.now() + 2000;
  b.hp = 100;
  heal(b, b, 100);
  assert.equal(b.hp, 152);
  // Heat Vent scales with Heat and pushes.
  b.hp = b.maxHp;
  a.heat = 50;
  a.overheatUntil = 0;
  use(a, "heatvent", 5000);
  assert.equal(b.maxHp - b.hp, Math.round((40 + 52.5) * 0.91));
  assert.equal(b.x, 2520);
  assert.equal(a.heat, 0);
  // Thermite Slug sticks to the tank: 90 over 1.5s and four Scorch stacks.
  b.hp = b.maxHp;
  use(a, "thermite", 6000);
  advance(6000, 90);
  assert.equal(b.scorch, 4);
  advance(7500, 60);
  assert(Math.abs(b.maxHp - b.hp - 90 * 0.91) < 4);
  assert.equal(b.scorch, 3);
  // Meltdown: the stream never overheats, and it ends in a blast.
  b.hp = b.maxHp;
  b.x = 2450;
  use(a, "meltdown", 9000);
  a.heat = 90;
  hold(9000, 120);
  assert.equal(a.overheatUntil, 0);
  assert(Kit.speed(a, start + 9500) < Kit.classes.flamer.speed);
  const before = b.hp;
  advance(11000, 300);
  assert(before - b.hp >= Math.round(100 * 0.91) + 4 * 7, "aura and blast " + (before - b.hp));
  assert.equal(a.meltdownUntil, 0);
});

test("Flamer twists: thermal shock, lit smoke, enemy oil, Aegis and Rock Walls", () => {
  const Kit = require("./loadouts.js"),
    { unseen } = require("./motion.js"),
    Special = require("./specials.cjs");
  let { a, b, r, use, advance, start } = duel("flamer", "mountaineer");
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2300, y: 2500, angle: 0 });
  Object.assign(b, { x: 2400, y: 2500 });
  // Three Cold stacks: the stream clears them for 25% more damage.
  b.cold = 3;
  b.coldUntil = start + 5000;
  use(a, "shoot", 0);
  assert.equal(b.cold, 0);
  assert(b.shockUntil > start);
  assert.equal(b.maxHp - b.hp, Math.round(10 * 1.25 * 0.95));
  // A tank in smoke shows while the stream touches it.
  b.x = 2450;
  const smoke = Special.zone(r, b, "smoke", 170, 3000, start + 100);
  const c = { x: 1800, y: 2500, team: 0 };
  assert(unseen(b, c, r.fields, start + 200));
  use(a, "shoot", 200);
  assert(!unseen(b, c, r.fields, start + 250));
  r.fields = r.fields.filter((f) => f !== smoke);
  // Rock Walls stop it.
  b.hp = b.maxHp;
  action(r, b, { type: "rockwall", life: b.life, angle: Math.PI, range: 100 }, start + 300);
  assert(r.rocks.length);
  use(a, "shoot", 400);
  assert.equal(b.hp, b.maxHp);
  // Aegis Shield blocks it from the front.
  ({ a, b, r, use, advance, start } = duel("flamer", "soldier"));
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2300, y: 2500, angle: 0 });
  Object.assign(b, { x: 2400, y: 2500, angle: Math.PI });
  use(b, "shield", 0, Math.PI);
  use(a, "shoot", 50);
  assert.equal(b.hp, b.maxHp);
  // Enemy Flanker oil catches fire and burns the Flanker.
  ({ a, b, r, use, advance, start } = duel("flamer", "flanker"));
  r.startsAt = start - 60000;
  Object.assign(a, { x: 2300, y: 2500, angle: 0 });
  Object.assign(b, { x: 2420, y: 2500 });
  const oil = Special.zone(r, b, "oil", Kit.demo.oil.radius, 2000, start);
  use(a, "shoot", 10);
  assert.equal(oil.litBy, a.id);
  const hp = b.hp;
  a.x = 1900;
  advance(500, 30);
  assert(b.hp < hp - 20);
  assert.equal(a.hp, a.maxHp);
});

// A room with any tanks, each [class, team]. Fire is held for the tanks given
// to "advance".
function squad(list) {
  const tanks = list.map(([c, team], i) => makePlayer(null, c, team, 0, 1));
  const r = { started: true, snapshotSeq: 0, players: new Map(tanks.map((p) => [p.id, p])) };
  resetRound(r, true);
  const start = Date.now();
  r.startsAt = start - 60000;
  const use = (p, type, age = 0, extra = {}) => action(r, p, { type, life: p.life, angle: p.angle, ...extra }, start + age);
  const advance = (from, steps, ...firing) => {
    for (let i = 0; i < steps; i++) {
      for (const f of firing) f.queue.push({ seq: f.lastProcessedInput + 1, x: 0, y: 0, angle: f.angle, fire: true });
      tick(r, start + from + (i * 1000) / 60);
    }
  };
  return { r, tanks, start, use, advance };
}

test("Warden: the beam heals a teammate or drains an enemy; Tether, Bulkhead and Overhaul", () => {
  const Kit = require("./loadouts.js");
  const { r, tanks: [w, mate, foe], start, use, advance } = squad([["warden", 0], ["soldier", 0], ["gunner", 1]]);
  Object.assign(w, { x: 2000, y: 2500, angle: 0 });
  Object.assign(mate, { x: 2150, y: 2500 });
  Object.assign(foe, { x: 2700, y: 2700 });
  // 72 a second to the teammate, and a quarter of that back to the Warden.
  mate.hp = 200;
  w.hp = 400;
  advance(0, 60, w);
  assert.equal(w.beamTarget, mate.id);
  assert(Math.abs(mate.hp - 272) < 1e-6);
  assert(w.hp >= 410 && w.hp <= 420);
  // Scorch cuts the healing.
  mate.hp = 200;
  Object.assign(mate, { scorch: 4, scorchUntil: start + 9000 });
  advance(1000, 60, w);
  assert(Math.abs(mate.hp - 200 - 72 * 0.52) < 1e-6);
  mate.scorchUntil = 0;
  // Against an enemy it drains 30 a second, less armor.
  Object.assign(mate, { x: 2000, y: 2900 });
  Object.assign(foe, { x: 2150, y: 2500 });
  advance(2000, 60, w);
  assert.equal(w.beamTarget, foe.id);
  assert.equal(foe.maxHp - foe.hp, Math.round(3 * (1 - Kit.classes.gunner.armor)) * 10);
  // Out of reach, the beam lets go.
  foe.x = 2400;
  advance(3000, 10, w);
  assert.equal(w.beamTarget, null);
  // Tether: the Warden takes 30% of its teammate's damage.
  Object.assign(mate, { x: 2000, y: 2700 });
  w.angle = Math.PI / 2;
  use(w, "tether", 4000);
  assert.equal(w.tetherTo, mate.id);
  w.hp = w.maxHp;
  mate.hp = mate.maxHp;
  foe.angle = Math.atan2(mate.y - foe.y, mate.x - foe.x);
  advance(4000, 40, foe);
  const share = (w.maxHp - w.hp) / (w.maxHp - w.hp + mate.maxHp - mate.hp);
  assert(share > 0.22 && share < 0.38, String(share));
  // Bulkhead: three 250-health plates ahead.
  w.angle = 0;
  foe.x = 2700;
  use(w, "bulkhead", 5000);
  const plates = r.rocks.filter((k) => k.kind === "bulkhead");
  assert.equal(plates.length, 3);
  assert(plates.every((k) => k.hp === 250 && k.end === start + 5000 + 8000));
  // Overhaul heals 180 and clears what hurts and holds.
  Object.assign(mate, { hp: 100, burnUntil: start + 9000, stunnedUntil: start + 9000, cold: 3, coldUntil: start + 9000, slowUntil: start + 9000 });
  use(w, "overhaul", 5100);
  assert.equal(mate.hp, 280);
  assert(!mate.burnUntil && !mate.stunnedUntil && !mate.cold && !mate.slowUntil);
  assert(w.cooldowns.overhaul > start + 5100);
});

test("Sapper: short rivets, Bunker, Rampart, Tripwire and Salvage", () => {
  const Kit = require("./loadouts.js");
  const { r, tanks: [s, foe], start, use, advance } = squad([["sapper", 0], ["soldier", 1]]);
  Object.assign(s, { x: 2000, y: 2500, angle: 0 });
  Object.assign(foe, { x: 2250, y: 2500, angle: Math.PI });
  advance(0, 60, s);
  assert(foe.maxHp - foe.hp > 80);
  // Rivets drop before 500.
  foe.hp = foe.maxHp;
  foe.x = 2500;
  advance(1000, 60, s);
  assert.equal(foe.hp, foe.maxHp);
  // Bunker: rooted, 40% more armor class, and rivets reach twice as far.
  use(s, "bunker", 2000);
  advance(2000, 60, s);
  assert(foe.hp < foe.maxHp);
  assert.equal(Kit.speed(s, start + 2100), 0);
  assert(Kit.armor(s, start + 2100) > 0.4);
  s.bunkerUntil = 0;
  // Rampart: up to three, the oldest goes first.
  for (let i = 0; i < 4; i++) {
    s.angle = (i * Math.PI) / 2 + Math.PI / 2;
    s.cooldowns.rampart = 0;
    use(s, "rampart", 3000 + i * 10);
  }
  const ramparts = r.rocks.filter((k) => k.kind === "rampart");
  assert.equal(ramparts.length, 3);
  // Rivets do double damage to it: 24 a rivet.
  assert(!ramparts.some((k) => k.y > s.y + 50));
  const block = ramparts.find((k) => k.x < s.x - 50);
  s.angle = Math.atan2(block.y - s.y, block.x - s.x);
  foe.x = 3000;
  advance(4000, 13, s);
  assert.equal(block.hp, Kit.demo.rampart.hp - 2 * 28);
  // Salvage: a wall broken nearby takes 3s off Rampart.
  s.cooldowns.rampart = start + 14000;
  require("./walls.cjs").hurtRock(r, "r" + block.id, 1000);
  advance(4300, 1);
  assert.equal(s.cooldowns.rampart, start + 11000);
  // Tripwire: an enemy crossing it is slowed and seen.
  s.angle = 0;
  use(s, "tripwire", 41000, { range: 200 });
  assert.equal(r.trips.length, 1);
  Object.assign(foe, { x: 2200, y: 2300 });
  for (let i = 0; i < 60; i++) {
    foe.y += 5;
    tick(r, start + 41100 + i * 16);
  }
  assert(foe.tripUntil > start + 42000);
  assert.equal(foe.revealTeam, s.team);
  assert(Math.abs(Kit.speed(foe, start + 42000) - Kit.classes.soldier.speed * 0.7) < 1);
});

// Holds fire for "steps" ticks from "from" ms.
function holdFire(r, p, start, from, steps) {
  for (let i = 0; i < steps; i++) {
    p.queue.push({ seq: p.lastProcessedInput + 1, x: 0, y: 0, angle: p.angle, fire: true });
    tick(r, start + from + (i * 1000) / 60);
  }
}

test("Lodestone: invalid targets, EMP and death interrupt charging", () => {
  const { a, b, r, use, start } = duel("lodestone", "soldier");
  Object.assign(a, { x: 2000, y: 2500 });
  Object.assign(b, { x: 2400, y: 2500, pol: "red", polBy: a.id, polUntil: start + 5000 });
  use(a, "flip", 100);
  assert(a.polarCast);
  b.x = 2800;
  tick(r, start + 350);
  assert(!a.polarCast && !a.cooldowns.flip);
  assert.equal(a.x, 2000);
  b.x = 2400;
  use(a, "attract", 400);
  assert(a.polarCast);
  a.empUntil = start + 600;
  tick(r, start + 500);
  assert(!a.polarCast);
  use(a, "attract", 700);
  assert(a.polarCast);
  require("./combat.cjs").applyDamage(r, a, 9999, 0, 0, false, { pierce: true, by: b });
  assert(!a.polarCast);
  tick(r, start + 950);
  assert.equal(b.x, 2400);
});

test("Lodestone: Repel stops and stuns at contact with cover", () => {
  const { a, b, r, use, start } = duel("lodestone", "soldier");
  Object.assign(a, { x: 2800, y: 2500 });
  Object.assign(b, { x: 3050, y: 2500, pol: "blue", polBy: a.id, polUntil: start + 5000 });
  use(a, "repel");
  tick(r, start + 250);
  tick(r, start + 350);
  assert(b.x > 3050 && !b.stunnedUntil);
  tick(r, start + 450);
  assert(!b.polarMove);
  assert(arena.clear(b.x, b.y));
  assert(!arena.clear(b.x + 9, b.y));
  assert.equal(b.stunnedUntil, start + 1050);
});

test("Lodestone: Flip consumes the mark on landing, then drags the target", () => {
  const { a, b, r, use, start } = duel("lodestone", "soldier");
  Object.assign(a, { x: 2000, y: 2500 });
  Object.assign(b, { x: 2400, y: 2500, pol: "red", polBy: a.id, polUntil: start + 5000 });
  use(a, "flip");
  tick(r, start + 250);
  tick(r, start + 649);
  assert(b.polUntil && b.hp === b.maxHp);
  tick(r, start + 650);
  assert.equal(b.polUntil, 0);
  assert.equal(b.polarMove.type, "attract");
  assert.equal(Math.round(b.x), 2000);
  tick(r, start + 800);
  assert.equal(Math.round(b.x), 2100);
  tick(r, start + 950);
  assert.equal(Math.round(b.x), 2200);
});

test("Lodestone: rounds mark red and blue, Attract pulls, Repel pushes, Polar Flip swaps, Grounded holds", () => {
  const { a, b, r, use, start } = duel("lodestone", "soldier");
  Object.assign(a, { x: 2000, y: 2500, angle: 0 });
  Object.assign(b, { x: 2400, y: 2500 });
  holdFire(r, a, start, 0, 60);
  assert(b.hp < b.maxHp);
  assert(["red", "blue"].includes(b.pol));
  assert.equal(b.polBy, a.id);
  Object.assign(b, { pol: "red", polUntil: start + 5000 });
  // Isolate the pull from the last round still in flight.
  r.bullets = [];
  const beforePull = b.hp;
  use(a, "attract", 1000);
  use(a, "flip", 1100);
  use(a, "attract", 1200);
  tick(r, start + 1249);
  assert.equal(b.hp, beforePull);
  assert.equal(b.x, 2400);
  tick(r, start + 1250);
  assert.equal(beforePull - b.hp, 23);
  assert.equal(b.x, 2400);
  tick(r, start + 1400);
  assert.equal(Math.round(b.x), 2300);
  tick(r, start + 1550);
  assert.equal(Math.round(b.x), 2200);
  Object.assign(b, { pol: "blue", polUntil: start + 5000 });
  use(a, "repel", 1600);
  tick(r, start + 1849);
  assert.equal(Math.round(b.x), 2200);
  tick(r, start + 1850);
  assert.equal(b.repelSlowUntil, start + 2550);
  assert.equal(Math.round(b.x), 2200);
  tick(r, start + 2000);
  assert.equal(Math.round(b.x), 2325);
  tick(r, start + 2150);
  assert.equal(Math.round(b.x), 2450);
  // Unmarked, Attract does nothing and keeps its cooldown.
  a.cooldowns = {};
  b.polUntil = 0;
  use(a, "attract", 2200);
  assert(!a.polarCast);
  assert(!(a.cooldowns.attract > start));
  Object.assign(b, { x: 2500, pol: "red", polUntil: start + 9000 });
  use(a, "flip", 2300);
  tick(r, start + 2549);
  assert.equal(a.x, 2000);
  tick(r, start + 2550);
  assert.equal(a.x, 2000);
  tick(r, start + 2750);
  assert.equal(Math.round(a.x), 2250);
  assert.equal(Math.round(b.x), 2250);
  assert(a.y - b.y > 60);
  tick(r, start + 2950);
  assert(!a.polarMove && !b.polarMove);
  assert.equal(Math.round(a.x), 2500);
  // Polar Flip's follow-up Attract reaches 450, so at 500 apart it stays put.
  assert.equal(Math.round(b.x), 2000);
  // Grounded: Heat Vent can't push a Lodestone.
  const Flamer = require("./flamer.cjs");
  const x = a.x;
  assert.equal(Flamer.push(a, 0, 200), false);
  assert.equal(a.x, x);
});

test("Lancer: the beam ramps up, overheats, Focus Lens reaches farther, Light Pane stays at the cursor", () => {
  const { a, b, r, use, start } = duel("lancer", "soldier");
  Object.assign(a, { x: 2000, y: 2500, angle: 0 });
  Object.assign(b, { x: 2400, y: 2500 });
  holdFire(r, a, start, 0, 60);
  const first = b.maxHp - b.hp;
  b.hp = b.maxHp;
  holdFire(r, a, start, 1000, 60);
  b.hp = b.maxHp;
  holdFire(r, a, start, 2000, 60);
  const ramped = b.maxHp - b.hp;
  assert(first < 60 && ramped > 90, `${first} then ${ramped}`);
  b.hp = b.maxHp;
  holdFire(r, a, start, 3000, 200);
  assert(a.lanceOffUntil > start);
  b.hp = b.maxHp;
  b.x = 2650;
  holdFire(r, a, start, 8000, 30);
  assert.equal(b.hp, b.maxHp);
  use(a, "lens", 9000);
  holdFire(r, a, start, 9000, 30);
  assert(b.hp < b.maxHp);
  a.cooldowns = {};
  action(r, a, { type: "pane", range: 90, angle: Math.PI / 2, life: a.life }, start + 15000);
  assert.equal(a.cooldowns.pane, start + 25000);
  assert.equal(r.panes[0].y, a.y + 90);
  assert(!a.dashTicks);
  assert(arena.clear(r.panes[0].x, r.panes[0].y));
  tick(r, start + 19000);
  assert.equal(r.panes.length, 0);
});

test("Light Pane keeps the ramp time, boosts crossing Prism rays and increases wall damage", () => {
  const { a, b, r, start } = duel("lancer", "soldier");
  const L = require("./lancer.cjs");
  Object.assign(a, { x: 2000, y: 2500, angle: 0 });
  Object.assign(b, { x: 2400, y: 2500 });
  action(r, a, { type: "pane", range: 900, angle: 0, life: a.life }, start);
  const pane = r.panes[0];
  assert.equal(pane.x, 2150);
  let amount;
  const fire = ms => L.beam(r, a, start + ms, 100, () => (room, target, damage) => { amount = damage; }, () => {});
  fire(0);
  assert.equal(amount, 4);
  for (let i = 100; i <= 2500; i += 100) fire(i);
  assert.equal(amount, 13.75);
  pane.y += 51;
  fire(2600);
  assert.equal(amount, 11);
  pane.y -= 51;
  a.prismUntil = start + 2800;
  fire(2700);
  assert.equal(amount, 13.75);
  assert(a.lanceHits.every(h => h.enhanced));
  b.x = 2100;
  fire(2800);
  assert(!a.lanceHits[0].enhanced);
  b.x = 2400;
  r.rocks = [{ id: "test", x: 2300, y: 2500, owner: b.id, s: 50, hp: 100 }];
  require("./walls.cjs").syncRocks(r);
  fire(2900);
  assert.equal(r.rocks[0].hp, 94.8);
  fire(4000);
  assert.equal(r.rocks[0].hp, 90.8);
});

test("Hive drones orbit wide and anything hurts them, Recall Screen included", () => {
  const Hive = require("./hive.cjs");
  const { a, b, r, use, start, advance } = duel("hive", "soldier");
  Object.assign(a, { x: 2000, y: 2500 });
  Object.assign(b, { x: 2300, y: 2500 });
  use(a, "launch", 0);
  advance(0, 120);
  const d = r.hive.find((x) => x.kind === "drone");
  const { drone, screen } = require("./loadouts.js").demo;
  assert.equal(d.hp, 60);
  assert.equal(d.maxHp, 60);
  assert.equal(drone.spin, 0.88);
  assert.equal(screen.spin, 4);
  assert(Math.abs(Math.hypot(d.x - a.x, d.y - a.y) - 160) < 2);
  a.screenUntil = start + 99999;
  Hive.hurt(r, d, 10, null, start + 2000);
  assert.equal(d.hp, d.maxHp - 10);
  // A Soldier's cut reaches it.
  Object.assign(b, { x: d.x + 60, y: d.y });
  assert.equal(Hive.arc(r, b, Math.PI, 120, 0.8, 120, null, start + 2000), 1);
  assert(!r.hive.includes(d));
});

test("Hive drones take aimed, splash, electric field and melee damage even in Recall Screen", () => {
  for (const screen of [false, true]) {
    for (const [id, attack] of [["soldier", "shoot"], ["artillery", "rocket"], ["soldier", "cut"], ["enforcer", "hammer"], ["tesla", "electric"], ["flamer", "shoot"]]) {
      const { a, b, r, start, use, advance } = duel("hive", id);
      Object.assign(a, { x: 2260, y: 2500 });
      use(a, "launch");
      if (screen) use(a, "recall");
      const drone = r.hive[0];
      Object.assign(drone, { x: 2220, y: 2500, hp: 1 });
      Object.assign(b, { x: 2120, y: 2500 });
      // Set the swing at its damage frame so orbit position is identical for both modes.
      if (attack === "hammer") Object.assign(b, { hammerHitAt: start, hammerAngle: 0 });
      else if (attack === "cut") Object.assign(b, { cutAt: start, cutAngle: 0 });
      else if (attack === "electric") r.fields.push({ owner: b.id, mode: attack, x: drone.x, y: drone.y, radius: 118, lastTick: 0, end: start + 3000 });
      else use(b, attack);
      advance(0, 14);
      assert(!r.hive.includes(drone), id + " " + attack + " screen=" + screen);
    }
  }
});

test("Mirage: a 5-pellet scattergun, Fade until it fires or shimmers, Opener, Ambush, and a Decoy that bursts when hit", () => {
  const { snapshot } = require("./combat.cjs");
  const Hive = require("./hive.cjs");
  const { a, b, r, use, start, advance } = duel("mirage", "soldier");
  Object.assign(a, { x: 2000, y: 2500, angle: 0, bodyAngle: 0 });
  Object.assign(b, { x: 2150, y: 2500 });
  const wire = (p) => (p.ws = { readyState: 1, bufferedAmount: 0, send(msg) { this.last = JSON.parse(msg); } });
  const view = wire(b);
  const seen = (at) => (snapshot(r, at), !view.last.players.find((p) => p.id === a.id).hidden);
  use(a, "shoot", 0);
  assert.equal(r.bullets.length, 5);
  assert(r.bullets.every((x) => x.damage === 10 && x.pellet));
  advance(0, 20);
  assert(b.hp < b.maxHp - 30);
  // Fade hides a still Mirage, but not one moving faster than half speed or lit by flames.
  use(a, "fade", 1000);
  assert.equal(seen(start + 1100), false);
  a.pace = 200;
  assert.equal(seen(start + 1100), true);
  a.pace = 0;
  a.litUntil = start + 1200;
  assert.equal(seen(start + 1100), true);
  a.litUntil = 0;
  // The first shot from stealth gets the Opener bonus and ends Fade.
  r.bullets = [];
  use(a, "shoot", 1200);
  assert.equal(r.bullets[0].damage, 10 * 1.4);
  assert.equal(seen(start + 1300), true);
  r.bullets = [];
  use(a, "shoot", 1700);
  assert.equal(r.bullets[0].damage, 10);
  // Ambush: fully hidden, shimmer or not, then three shots deal 60% more.
  use(a, "ambush", 2000);
  a.pace = 300;
  assert.equal(seen(start + 2100), false);
  r.bullets = [];
  use(a, "shoot", 2200);
  assert.equal(r.bullets[0].damage, 10 * 1.25 * 1.6);
  assert.equal(a.ambushShots, 2);
  r.bullets = [];
  use(a, "shoot", 2700);
  assert.equal(r.bullets[0].damage, 10 * 1.6);
  // A Decoy drives on the way the hull faces, looks like the tank and bursts at a hit.
  b.y = 3000;
  use(a, "decoy", 3000);
  assert.equal(r.decoys.length, 1);
  advance(3000, 30);
  const d = r.decoys[0];
  assert(d.x - a.x > 120, `${d.x - a.x}`);
  snapshot(r, start + 3500);
  assert.equal(view.last.decoys.length, 1);
  assert.equal(view.last.decoys[0].owner, a.id);
  const hp = a.hp;
  Hive.hurt(r, Hive.targets(r, b).find((x) => x.kind === "decoy"), 10, null);
  assert.equal(r.decoys.length, 0);
  assert.equal(a.hp, hp);
  // Unhit, it bursts after 3s.
  a.cooldowns = {};
  use(a, "decoy", 5000);
  advance(5000, 10);
  assert.equal(r.decoys.length, 1);
  advance(8100, 2);
  assert.equal(r.decoys.length, 0);
});

test("Juggernaut: Momentum, rams by speed, no fire at speed, Plow into cover, Brace and Stampede", () => {
  const Kit = require("./loadouts.js");
  const Flamer = require("./flamer.cjs");
  const { a, b, r, use, start } = duel("juggernaut", "soldier");
  const drive = (from, steps, x = 1, y = 0) => {
    for (let i = 0; i < steps; i++) {
      a.queue.push({ seq: a.lastProcessedInput + 1, x, y, angle: a.angle });
      tick(r, start + from + (i * 1000) / 60);
    }
  };
  Object.assign(a, { x: 1900, y: 2500, angle: 0, bodyAngle: 0 });
  Object.assign(b, { x: 3400, y: 3000 });
  drive(0, 60);
  assert.equal(Math.round(Kit.speed(a, start + 1000)), 267);
  drive(1000, 31);
  assert.equal(a.momentum, 1);
  assert.equal(Kit.speed(a, start + 2200), 300);
  // Too fast to fire.
  use(a, "shoot", 2200);
  assert.equal(r.bullets.length, 0);
  // A sharp turn loses it.
  drive(2300, 1, 0, 1);
  assert(a.momentum < 0.05);
  // A ram at full speed: 0.4 × 300, less armor, and a knock back.
  Object.assign(a, { x: 2000, y: 2500, angle: 0, bodyAngle: 0, momentum: 1 });
  Object.assign(b, { x: 2072, y: 2500 });
  drive(3000, 1);
  assert.equal(b.maxHp - b.hp, Math.round(120 * (1 - Kit.armor(b))));
  assert(b.x > 2150);
  assert(a.momentum >= 0.5);
  // Plow pins the next tank rammed and carries it into cover: stunned, and the cover breaks.
  b.hp = b.maxHp;
  Object.assign(a, { x: 2050, y: 2150, angle: 0, bodyAngle: 0, momentum: 1 });
  Object.assign(b, { x: 2122, y: 2150 });
  a.cooldowns = {};
  use(a, "plow", 4000);
  drive(4000, 1);
  assert.equal(a.plowTarget, b.id);
  drive(4020, 40);
  assert.equal(a.plowTarget, null);
  assert(b.stunnedUntil > start + 4300);
  assert(r.walls?.code);
  // Brace: rooted, 30% less damage, and nothing can push it.
  use(a, "brace", 5000);
  assert.equal(Kit.speed(a, start + 5100), 0);
  const { applyDamage } = require("./combat.cjs");
  const before = a.hp;
  a.spawnProtectedUntil = 0;
  applyDamage(r, a, 100, a.x, a.y);
  assert.equal(Math.round(before - a.hp), Math.round(100 * 0.7 * (1 - Kit.armor(a))));
  assert.equal(Flamer.push(a, 0, 200), false);
  // Stampede: top speed through cover, which breaks, and no stuns.
  Object.assign(a, { x: 1500, y: 2700, braceUntil: 0, braceRelease: false });
  a.cooldowns = {};
  use(a, "stampede", 6000);
  a.stunnedUntil = start + 9000;
  const code = r.walls.code;
  Object.assign(a, { x: 2200, y: 2780 });
  drive(6000, 50);
  assert(a.x > 2400, `${a.x}`);
  assert.notEqual(r.walls.code, code);
  assert.equal(a.stunnedUntil, 0);
});

test(
  "Night Ops reserves seats, restores a pending pick and starts on the last lock",
  { timeout: 15000 },
  async (t) => {
    const { open } = await liveHost(t);
    const a = await open(),
      b = await open();
    a.send({ type: "create", choose: true, classId: "soldier" });
    await a.until((c) => c.joined);
    const { code } = a.joined;
    b.send({ type: "join", code, choose: true });
    await b.until((c) => c.state?.players.length === 2);
    assert.equal(b.state.live, false);
    assert(b.state.players.every((p) => p.choosing));
    a.send({ type: "selectTank", classId: "flamer" });
    await b.until((c) => c.state.players.some((p) => p.classId === "flamer" && !p.choosing));
    assert.equal(b.state.started, false);
    // A lock-in can be taken back until the match starts, then made again.
    a.send({ type: "unlockTank" });
    await b.until((c) => c.state.players.find((p) => p.id === a.joined.id).choosing);
    a.send({ type: "selectTank", classId: "flamer" });
    await b.until((c) => c.state.players.some((p) => p.classId === "flamer" && !p.choosing));
    b.ws.close();
    await once(b.ws, "close");
    const c = await open();
    c.send({ type: "resume", code, token: b.joined.token });
    await c.until((s) => s.state?.players.some((p) => p.id === b.joined.id && p.choosing));
    c.send({ type: "selectTank", classId: "unknown" });
    c.send({ type: "selectTank", classId: "warden" });
    await a.until((s) => s.state.started);
    assert.deepEqual(
      a.state.players.map((p) => p.classId),
      ["flamer", "warden"],
    );
    assert(a.state.startsAt > a.state.serverTime);
    assert(a.state.players.every((p) => !p.choosing));
    // Once the match is on, a lock-in can't be taken back.
    a.send({ type: "unlockTank" });
    const seq = a.state.seq;
    a.send({ type: "selectTank", classId: "tracker" });
    await a.until((s) => s.state.seq > seq + 1);
    assert.equal(a.state.players.find((p) => p.id === a.joined.id).classId, "flamer");
  },
);

test("free-for-all hosts wait for tank picks, then explicitly start", { timeout: 15000 }, async (t) => {
  const { open } = await liveHost(t);
  const host = await open(),
    guest = await open();
  host.send({ type: "create", mode: "ffa", choose: true });
  await host.until((c) => c.joined);
  guest.send({ type: "join", code: host.joined.code, choose: true });
  await host.until((c) => c.state?.players.length === 2);
  host.send({ type: "selectTank", classId: "hive" });
  host.send({ type: "start" });
  host.send({ type: "bot", add: true });
  await host.until((c) => c.state.players.length === 3);
  assert.equal(host.state.live, false);
  assert(host.state.players.some((p) => p.choosing));
  guest.send({ type: "selectTank", classId: "unknown" });
  guest.send({ type: "selectTank", classId: "tracker" });
  await host.until((c) => c.state.players.every((p) => !p.choosing));
  assert.equal(host.state.started, false);
  host.send({ type: "start" });
  await guest.until((c) => c.state?.started);
  assert.equal(guest.state.players.find((p) => p.id === guest.joined.id).classId, "tracker");
});

test("refunds reverse current purchases and upgrades only until the next round", () => {
  const { a, b, r } = duel();
  const send = (type, item) => shopAction(r, a, { type, item, round: r.round });
  r.phase = "buy";
  a.credits = 10;
  send("buy", "caliber");
  send("buy", "apt");
  assert.equal(a.credits, 3);
  send("refund", "caliber");
  assert.equal(a.credits, 3);
  send("ready");
  send("refund", "apt");
  assert.equal(a.credits, 3);
  send("edit");
  send("refund", "apt");
  send("refund", "apt");
  assert.deepEqual(a.items, ["caliber"]);
  assert.equal(a.credits, 8);
  send("refund", "caliber");
  assert.equal(a.credits, 10);
  send("buy", "caliber");
  send("ready");
  shopAction(r, b, { type: "ready", round: r.round });
  assert.equal(r.phase, "fight");
  assert.deepEqual(a.purchases, {});
  r.phase = "buy";
  send("buy", "apt");
  shopAction(r, a, { type: "refund", item: "apt", round: r.round - 1 });
  assert.equal(a.credits, 3);
  send("refund", "apt");
  send("refund", "caliber");
  assert.equal(a.credits, 8);
  assert.deepEqual(a.items, ["caliber"]);
});

test("switching tanks automatically refunds incompatible gear only once", () => {
  const { a, r } = duel();
  r.phase = "buy";
  a.credits = 8;
  shopAction(r, a, { type: "buy", item: "hesh", round: r.round });
  assert.equal(a.credits, 0);
  shopAction(r, a, { type: "tank", classId: "artillery", round: r.round });
  shopAction(r, a, { type: "refund", item: "hesh", round: r.round });
  assert.equal(a.credits, 8);
  assert.deepEqual(a.items, []);
  assert.deepEqual(a.purchases, {});
});

test("APS blocks a gun round every 12 seconds independently of missile protection", () => {
  const { a, b, use, advance, start } = duel("soldier", "soldier");
  b.x = a.x + 160;
  b.items = ["aps"];
  b.cooldowns.aps = start + 5000;
  use(a, "shoot");
  advance(0, 15);
  assert.equal(b.hp, b.maxHp);
  assert.equal(b.cooldowns.aps, start + 5000);
  assert(b.cooldowns.apsRound >= start + 12000 && b.cooldowns.apsRound < start + 12250);
  use(a, "shoot", 500);
  advance(500, 15);
  assert(b.hp < b.maxHp);
  const hp = b.hp;
  use(a, "shoot", 12500);
  advance(12500, 15);
  assert.equal(b.hp, hp);
});

test("Artillery launches four missiles after 250ms and recovers at 850ms", () => {
  const { a, r, use, start } = duel("artillery", "soldier");
  use(a, "volley");
  assert.equal(a.volleyEnd, start + 850);
  tick(r, start + 249);
  assert.equal(r.missiles.length, 0);
  for (let i = 0; i < 4; i++) {
    tick(r, start + 250 + 75 * i);
    assert.equal(r.missiles.length, i + 1);
  }
});

test("every tank and item has a distinct armory insignia", async () => {
  const { classes, store } = require("./loadouts.js");
  const { tankMarks, itemMarks } = await import("./armory-icons.js");
  const seen = new Set();
  for (const [catalog, marks] of [[classes, tankMarks], [store, itemMarks]]) {
    assert.deepEqual(Object.keys(marks).sort(), Object.keys(catalog).sort());
    for (const [id, paths] of Object.entries(marks)) {
      assert.equal(paths.length, 2, id);
      assert(!seen.has(paths.join(" ")), id);
      seen.add(paths.join(" "));
    }
  }
});

test("Flanker swaps hulls without healing or resetting cooldowns and can direct its wing", () => {
  const { r, a, b, use, start, advance } = duel("flanker");
  Object.assign(a, { x: 2440, y: 2500, hp: 111 });
  Object.assign(b, { x: 3020, y: 2500 });
  advance(0, 1);
  const w = a.wing, life = a.life;
  assert(w && !r.players.has(w.id));
  const pos = p => [p.x, p.y];
  const first = pos(a), second = pos(w);
  use(a, "relay", 1);
  assert.deepEqual(pos(a), second);
  assert.deepEqual(pos(w), first);
  assert.equal(a.life, life);
  assert.equal(a.hp, 111);
  use(a, "relay", 3000);
  assert.deepEqual(pos(a), second);
  use(a, "relay", 3001);
  assert.deepEqual(pos(a), first);
  action(r, a, { type: "pincer", life, angle: 0, x: 2680, y: 2500 }, start + 3010);
  assert.deepEqual(w.goal, { x: 2680, y: 2500 });
  assert.equal(w.until, start + 7010);
  assert.equal(a.cooldowns.pincer, start + 9010);
  advance(3020, 70);
  assert(Math.hypot(w.x - 2680, w.y - 2500) < 10);
  Object.assign(b, { x: w.x, y: w.y });
  use(a, "relay", 6100);
  assert.deepEqual(pos(a), first);
  assert(!a.cooldowns.relay);
  resetRound(r, true);
  assert.equal(a.wing, null);
});

test("Flanker rear bonus uses the enemy turret, excluding exactly sideways hits", () => {
  for (const [angle, damage] of [[0, 14], [Math.PI / 2, 11], [-Math.PI / 2, 11], [Math.PI, 11]]) {
    const { a, b, use, advance } = duel("flanker", "scout");
    Object.assign(a, { x: 2440, y: 2500 });
    Object.assign(b, { x: 2550, y: 2500, angle });
    use(a, "shoot");
    advance(0, 5);
    assert.equal(b.maxHp - b.hp, damage, String(angle));
  }
});

test("Flanker wing respects cloaking and Easy reaction time, and credits the pilot", () => {
  const { a, b, r, start, advance } = duel("flanker", "scout");
  Object.assign(a, { x: 2420, y: 2500, angle: 0 });
  Object.assign(b, { x: 2820, y: 2500, cloakUntil: start + 1200 });
  advance(0, 110);
  assert.equal(r.bullets.length, 0);
  assert.equal(b.hp, b.maxHp);
  for (let i = 110; i < 180 && !r.bullets.length; i++) advance(i * 1000 / 60, 1);
  assert(a.wing.fireAt > start + 2000);
  assert.equal(r.bullets[0]?.owner, a.id);
});

test("Hive shots animate even when the drone ID has no matching player", async () => {
  const { stepEffects, drawHighEffects, resetEffects } = await import("./renderers/effects.js");
  resetEffects();
  const scene = {
    camera: { x: 0, y: 0 }, time: 1000, players: [], missiles: [], bullets: [],
    events: [{ type: "droneShot", id: "drone", x: 0, y: 0, tx: 200, ty: 0 }],
  };
  const heads = [];
  const noop = () => {};
  const ctx = { save: noop, restore: noop, translate: noop, beginPath: noop, moveTo: noop,
    lineTo: noop, stroke: noop, fill: noop, arc: x => heads.push(x) };
  stepEffects(scene);
  drawHighEffects(ctx, scene);
  scene.time += 30;
  stepEffects(scene);
  drawHighEffects(ctx, scene);
  assert(heads[0] > 0 && heads[0] < heads[1] && heads[1] <= 200);
  scene.time += 100;
  stepEffects(scene);
  drawHighEffects(ctx, scene);
  assert.equal(heads.length, 2);
  resetEffects();
});

test("adaptive timeline shrinks on stable links, cushions jitter and never runs backwards", async () => {
  const { networkClock } = await import("./network-clock.js");
  const c = networkClock();
  let cursor = -Infinity;
  for (let i = 0; i < 150; i++) {
    const at = i * 1000 / 30 + (i >= 100 && i % 2 ? 29 : 0);
    c.sample(at, 100000 + i * 1000 / 30);
    const t = c.drawTime(at);
    assert(t >= cursor && t <= 100000 + i * 1000 / 30);
    cursor = t;
    if (i === 99) assert(c.delay >= 35 && c.delay < 36);
  }
  assert(c.delay > 70 && c.delay <= 85);
  c.sample(9000, 200000);
  assert.equal(c.drawTime(9000), 199950);
});

test("only a server probe can establish bounded latency compensation", () => {
  const L = require("./latency.cjs");
  let nonce;
  const ws = { ping: data => nonce = data };
  L.probe(ws);
  assert.equal(L.acknowledge(ws, Buffer.from("bogus")), false);
  assert.equal(L.acknowledge(ws, nonce), true);
  assert.equal(L.acknowledge(ws, nonce), false);
  ws.roundTrip = 500;
  assert.equal(L.lookback({ ws }), 65);
  assert.equal(L.lookback({ bot: true, ws }), 0);
  assert.equal(L.lookback({}), 0);
});

test("server history interpolates movement and rejects swaps, respawns, stale and discontinuous positions", () => {
  const L = require("./latency.cjs");
  const { b, start } = duel();
  Object.assign(b, { x: 2450, y: 2500 });
  for (let i = 0; i <= 5; i++) {
    b.x = 2450 + i * 4;
    L.record(b, start + i * 16);
  }
  assert.equal(L.position(b, start + 80, 40).x, 2460);
  assert.equal(L.position(b, start + 300, 60), b);
  b.wingSide = 1;
  assert.equal(L.position(b, start + 80, 40), b);
  b.wingSide = 0;
  b.x += 120;
  assert.equal(L.position(b, start + 80, 40), b);
  b.x -= 120;
  b.life++;
  assert.equal(L.position(b, start + 80, 40), b);
});

test("measured delay helps direct rounds and instant Scout shots, client timestamps do not", () => {
  const L = require("./latency.cjs");
  for (const type of ["shoot", "railgun"]) for (const lag of [0, 120]) {
    const { a, b, r, start, advance } = duel("scout", "scout");
    Object.assign(a, { x: 2400, y: 2500, ws: { roundTrip: lag } });
    Object.assign(b, { x: 2490, y: 2544 });
    for (let i = 4; i >= 0; i--) {
      b.y = 2544 - 4 * i;
      L.record(b, start - 16 * i);
    }
    if (type === "railgun") {
      // Swap in, then click so the shot lands at "start".
      action(r, a, { type, life: a.life, angle: 0 }, start - 1100);
      action(r, a, { type: "shoot", life: a.life, angle: 0, sent: start - 500, ping: 500 }, start - 100);
    } else action(r, a, { type, life: a.life, angle: 0, sent: start - 500, ping: 500 }, start);
    advance(0, 2);
    assert.equal(b.hp < b.maxHp, lag > 0, type + " " + lag);
  }
});

test("a wall hides an enemy from a team's view and minimap unless a teammate can see it", () => {
  const { snapshot } = require("./combat.cjs");
  const { r, us, them, start } = teams(["soldier", "soldier"], ["scout"]);
  arena.use(r.map, r.walls);
  const [x, y, w, h] = arena.walls.find(([, , w, h]) => w > 150 && h < 120 && h > 30);
  const eye = us[0], mate = us[1], foe = them[0];
  Object.assign(eye, { x: x + w / 2, y: y - 60 });
  Object.assign(foe, { x: x + w / 2, y: y + h + 60 });
  Object.assign(mate, { x: x - 400, y: y - 400 });
  eye.ws = { readyState: 1, bufferedAmount: 0, send(msg) { this.last = JSON.parse(msg); } };
  const shown = (at) => (snapshot(r, at), !eye.ws.last.players.find((p) => p.id === foe.id).hidden);
  Object.assign(mate, { x: eye.x + 10, y: eye.y - 80 });
  assert.equal(shown(start + 1000), false);
  // A short grace after being seen keeps tanks from flickering at corners.
  Object.assign(foe, { x: x + w + 80, y: y + h / 2 });
  assert.equal(shown(start + 2000), true);
  Object.assign(foe, { x: x + w / 2, y: y + h + 60 });
  assert.equal(shown(start + 2100), true);
  assert.equal(shown(start + 2400), false);
  // Anyone on the team with a clear line shows it to everyone.
  Object.assign(mate, { x: x + w / 2, y: y + h + 210 });
  assert(arena.clear(mate.x, mate.y, 30));
  assert.equal(shown(start + 3000), true);
});

test("Hive drones settle outside cover and deal 6 a shot", () => {
  const Hive = require("./hive.cjs");
  const Kit = require("./loadouts.js");
  assert.equal(Kit.demo.drone.damage, 6);
  const [x, y, w, h] = arena.walls.find(([, , w, h]) => w > 150 && h > 30);
  const owner = { x: x + w / 2, y: y - 40 };
  for (let a = 0; a < Math.PI * 2; a += 0.2) {
    const spot = Hive.perch(owner, a, Kit.demo.drone.orbit);
    const inWall = !arena.clear(spot.x, spot.y, Kit.demo.drone.radius);
    // Only when every spot along the line is blocked may it fall back.
    if (inWall) assert.equal(Math.round(Math.hypot(spot.x - owner.x, spot.y - owner.y)), Kit.demo.drone.orbit);
  }
  // Straight down from just above the wall, the orbit spot is in the wall: the drone waits outside it.
  const down = Hive.perch(owner, Math.PI / 2, Kit.demo.drone.orbit);
  assert(arena.clear(down.x, down.y, Kit.demo.drone.radius));
});

test("Brace heals 40 over 2s and adds 50% gun damage while it holds", () => {
  const Kit = require("./loadouts.js");
  const { a, b, r, use, advance, start } = duel("juggernaut", "soldier");
  Object.assign(a, { x: 2000, y: 2500, angle: 0, hp: 300 });
  Object.assign(b, { x: 2200, y: 2500 });
  use(a, "brace", 0);
  advance(0, 125);
  assert(Math.abs(a.hp - 340) <= 1, String(a.hp));
  r.bullets = [];
  use(a, "shoot", 2100);
  assert(r.bullets.every((x) => x.damage === Kit.classes.juggernaut.damage));
  a.lastShot = 0;
  a.braceUntil = start + 9000;
  r.bullets = [];
  use(a, "shoot", 3000);
  assert(r.bullets.length && r.bullets.every((x) => x.damage === Kit.classes.juggernaut.damage * Kit.demo.brace.gun));
});

test("Pincer reaches 860, and the partner hunts for 5s after a Pincer or a switch", () => {
  const Flanker = require("./flanker.cjs");
  const Kit = require("./loadouts.js");
  assert.equal(Kit.demo.wing.range, 860);
  const { a, r, start } = duel("flanker", "soldier");
  Object.assign(a, { x: 2000, y: 2500, angle: 0 });
  assert(Flanker.order(r, a, { type: "pincer" }, start));
  assert.equal(a.wing.chaseUntil, start + Kit.demo.wing.hold + Kit.demo.wing.chase);
  assert(Math.hypot(a.wing.goal.x - a.x, a.wing.goal.y - a.y) > 500);
  a.wing.until = 0;
  if (Flanker.order(r, a, { type: "relay" }, start + 6000))
    assert.equal(a.wing.chaseUntil, start + 6000 + Kit.demo.wing.chase);
});

test("retired tanks can't be picked, switched to or given to bots", () => {
  const Kit = require("./loadouts.js"), Bots = require("./bots.cjs");
  const { shopAction } = require("./combat.cjs");
  assert.deepEqual(Kit.retired, ["mirage", "sapper"]);
  assert(!Kit.pickable("toString") && Kit.pickable("soldier"));
  for (const id of ["sapper","mirage"]) assert(!Kit.pickable(id) && !Kit.tankIds.includes(id) && Kit.classes[id]);
  const pool = { players:new Map(), botLevel:"hard" };
  for (let i = 0; i < 40; i++) {
    const bot = Bots.makeBot(pool,i % 2);
    assert(!["sapper","mirage"].includes(bot.classId));
    if (pool.players.size < 16) pool.players.set(bot.id,bot);
  }
  const { a, r } = duel("soldier","scout");
  r.phase = "finished";
  for (const id of ["sapper","mirage"]) {
    shopAction(r,a,{type:"tank",classId:id,round:r.round});
    assert.equal(a.classId,"soldier");
  }
});

test("Sapper resists damage only near their own live Rampart, once per hit", () => {
  const { a,b,r,start,use } = duel("sapper","soldier");
  const { applyDamage } = require("./combat.cjs");
  Object.assign(a,{x:2400,y:2500});
  use(a,"rampart");
  const k = r.rocks[0];
  assert.equal(k.hp,360);
  assert.equal(a.cooldowns.rampart,start+7000);
  function hit() {
    a.hp=a.maxHp;
    applyDamage(r,a,100,b.x,b.y,false,{by:b,now:start+1});
    return a.maxHp-a.hp;
  }
  a.x=k.x-120;
  assert.equal(hit(),83);
  a.x--;
  assert.equal(hit(),92);
  a.x++;
  k.owner=b.id;
  assert.equal(hit(),92);
  k.owner=a.id;
  r.rocks.push({...k});
  assert.equal(hit(),83);
  k.hp=0;
  r.rocks[1].end=start;
  assert.equal(hit(),92);
});

test("Decoy bursts once on hit or expiry and respects the 110-unit boundary", () => {
  const Hive = require("./hive.cjs"), Mirage = require("./mirage.cjs");
  for (const expired of [true,false]) {
    const { a,b,r,start,use } = duel("mirage","soldier");
    use(a,"decoy");
    const d=r.decoys[0];
    Object.assign(b,{x:d.x+110,y:d.y});
    const outside=makePlayer(null,"soldier",1);
    Object.assign(outside,{x:d.x+111,y:d.y});
    r.players.set(outside.id,outside);
    if (expired) Mirage.step(r,start+3000);
    else Hive.hurt(r,d,1,null,start+1);
    Hive.hurt(r,d,1,null,start+3001);
    assert.equal(b.maxHp-b.hp,55);
    assert.equal(outside.hp,outside.maxHp);
    assert.equal(a.hp,a.maxHp);
    assert.equal(r.decoys.length,0);
  }
});

test("Saturation applies on follow-up blasts per enemy, caps and expires", (t) => {
  const { applyDamage } = require("./combat.cjs");
  const { a, b, r } = duel("artillery", "soldier");
  const other = makePlayer(null, "soldier", 1);
  const real = Date.now;
  let clock = real();
  Date.now = () => clock;
  t.after(() => (Date.now = real));
  function hit(target, blast = true) {
    const hp = target.hp;
    applyDamage(r, target, 50, target.x, target.y, blast, { by: a, pierce: true });
    return hp - target.hp;
  }
  assert.equal(hit(b), 50);
  assert.equal(hit(other), 50);
  clock += 2999;
  assert.deepEqual([hit(b), hit(b), hit(b), hit(b)], [54, 58, 62, 65]);
  assert.equal(hit(b), 65);
  clock += 1000;
  assert.equal(hit(b, false), 50);
  clock += 2000;
  assert.equal(hit(b), 50);
});

test("arena balance keeps base shots and adjusts abilities", () => {
  const Kit = require("./loadouts.js");
  const { a, use, start } = duel("soldier");
  use(a, "cut");
  use(a, "shield", 600);
  assert.equal(a.cooldowns.cut, start + 6500);
  assert.equal(a.cooldowns.shield, start + 11600);
  assert.equal(Kit.classes.tracker.damage, 52);
  assert.equal(Kit.classes.tracker.abilities.second[2], 10000);
  assert.equal(Kit.classes.gunner.damage, 14);
  assert.equal(Kit.classes.tesla.hp, 470);
  assert.equal(Kit.demo.grenade.recharge, 8000);
  assert.equal(Kit.demo.capacitor.max, 0.25);
  assert.equal(Kit.demo.brace.gun, 2);
  assert.equal(Kit.demo.polarity.near, Kit.demo.polarity.range);
  assert.equal(Kit.classes.mountaineer.damage, 17.86);
  const g = duel("gunner");
  g.a.hp -= 100;
  g.use(g.a, "station");
  tick(g.r, g.start + 250);
  assert(Math.abs(g.a.matchStats.healed - 5.4) < 0.001);
  g.use(g.a, "firepower", 500);
  assert.equal(g.a.firepowerUntil, g.start + 6500);
});

test("Scorch fades in steps and Repel slows by a quarter until expiry", () => {
  const Kit = require("./loadouts.js");
  const { b, r, start } = duel("flamer", "soldier");
  Object.assign(b, { scorch: 4, scorchUntil: start + 2500, repelSlowUntil: start + 700 });
  assert.equal(Kit.speed(b, start + 699), Kit.speed(b, start + 700) * 0.75);
  for (let i = 1; i <= 4; i++) {
    tick(r, start + i * 625);
    assert.equal(b.scorch, 4 - i);
  }
});

test("Saturation markers stay private in a shared snapshot and clear on respawn", () => {
  const { snapshot } = require("./combat.cjs");
  const { r, us, them, start } = teams(["artillery", "soldier"], ["scout"]);
  const [art, ally] = us, [enemy] = them;
  r.phase = "buy";
  for (const p of us) p.ws = { readyState: 1, bufferedAmount: 0, send(msg) {
    this.enemy = JSON.parse(msg).players.find((o) => o.id === enemy.id);
  }};
  enemy.items = ["sleeve"];
  art.saturation.set(enemy, { stacks: 2, until: start + 3000, life: enemy.life });
  snapshot(r, start);
  assert.equal(art.ws.enemy.saturationStacks, 2);
  assert.equal(ally.ws.enemy.saturationStacks, undefined);
  assert.deepEqual(ally.ws.enemy.items, ["sleeve"]);
  enemy.life++;
  snapshot(r, start + 1);
  assert.equal(art.ws.enemy.saturationStacks, undefined);
});

test("account menu only copies public codes and clears the key after timeout, hiding or disconnect", async () => {
  const {friends} = await import("./social.js");
  const nodes = {}, sent = [], handlers = {}, copied = [];
  const secret = "a".repeat(32), id = "c".repeat(12);
  const node = id => nodes[id] ||= {
    value:"", hidden:true, textContent:"", replaceChildren(){}, setAttribute(){}, select(){},
    click(){this.onclick();}, addEventListener(name,fn){this[name]=fn;},
  };
  let hide;
  // Keep the fake credentials, DOM and clipboard in a separate context.
  const ui = require("node:vm").runInNewContext("("+friends.toString()+")(send)",{
    localStorage:{duelIdentity:secret}, send:m=>sent.push(m),
    document:{getElementById:node,hidden:true,addEventListener:(key,fn)=>handlers[key]=fn},
    window:{addEventListener:(key,fn)=>handlers[key]=fn},
    navigator:{clipboard:{writeText:async text=>copied.push(text)}},
    setTimeout(fn,ms){assert.equal(ms,30000);hide=fn;return 1;},
    clearTimeout(){hide=null;},
  });
  ui.receive({type:"contacts",id,account:"One",friends:[],requests:[]});
  for (const clear of [()=>hide(), handlers.visibilitychange, handlers.pagehide, node("friendsDialog").close, ui.disconnected]) {
    node("showPilotKey").click();
    assert.equal(node("pilotKey").value,secret);
    await node("copyFriendCode").onclick();
    assert.equal(copied.at(-1),id);
    clear();
    assert(node("pilotKey").hidden && node("pilotKey").value === "");
    assert.equal(hide,null);
  }
  const paste = text=>node("friendCode").onpaste({preventDefault(){},clipboardData:{getData:()=>text}});
  paste(secret);
  node("requestFriend").click();
  node("restoreKey").value = id;
  node("restorePilot").click();
  assert.equal(sent.length,0);
  paste("  ABCDEF012345  ");
  node("requestFriend").click();
  assert.equal(sent[0].id,"abcdef012345");
  node("restoreKey").value = secret;
  node("restoreKey").onkeydown({key:"Enter",preventDefault(){}});
  assert.equal(sent[1].type,"accountRestore");
  assert.equal(node("restoreKey").value,"");
});

test("private pilot keys restore callsigns and friends after restart without saving the key", t => {
  const fs = require("node:fs"), path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pilot-test-"));
  const file = path.join(dir, "friends.json");
  const prior = process.env.TREADLINE_FRIENDS_FILE;
  process.env.TREADLINE_FRIENDS_FILE = file;
  const mod = require.resolve("./contacts.cjs"), old = require.cache[mod];
  const reload = () => { delete require.cache[mod]; return require(mod); };
  t.after(() => {
    if (prior == null) delete process.env.TREADLINE_FRIENDS_FILE;
    else process.env.TREADLINE_FRIENDS_FILE = prior;
    if (old) require.cache[mod] = old;
    else delete require.cache[mod];
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const socket = () => ({ readyState: 1, send(raw) { this.last = JSON.parse(raw); } });
  const one = socket(), two = socket(), key = "ab".repeat(16);
  let accounts = reload();
  accounts.handle(one, { type: "identify", secret: key });
  accounts.handle(two, { type: "identify", secret: "cd".repeat(16) });
  accounts.handle(one, { type: "friendRequest", id: two.contact.id });
  accounts.handle(two, { type: "friendAccept", id: one.contact.id });
  accounts.handle(one, { type: "accountCreate", name: "Pilot_1" });
  accounts.handle(two, { type: "accountCreate", name: "pilot_1" });
  assert.match(two.last.detail, /taken/);
  assert(!fs.readFileSync(file, "utf8").includes(key));
  accounts = reload();
  const restored = socket();
  accounts.handle(restored, { type: "accountRestore", key: one.contact.id });
  assert.equal(restored.last.type, "accountStatus");
  accounts.handle(restored, { type: "accountRestore", key });
  assert.equal(restored.last.type, "accountRestored");
  accounts.handle(restored, { type: "identify", secret: key });
  assert.equal(restored.last.account, "Pilot_1");
  assert.equal(accounts.callsign(restored, "Guest"), "Pilot_1");
  assert.notEqual(accounts.callsign(socket(), "Pilot_1"), "Pilot_1");
  assert.equal(restored.last.friends[0].id, two.contact.id);
});

test("Mark reveals only the struck tank privately through cover for five seconds", () => {
  const { r, us, them, start } = teams(["tracker", "soldier"], ["soldier", "tesla"]);
  const [p, mate] = us;
  Object.assign(p, { x: 2170, y: 2220 });
  Object.assign(mate, { x: 2180, y: 2150 });
  Object.assign(them[0], { x: 2410, y: 2220 });
  Object.assign(them[1], { x: 2900, y: 2490 });
  for (const o of [...us, ...them]) o.ws = { readyState: 1, bufferedAmount: 0, send: raw => o.view = JSON.parse(raw) };
  action(r, p, { type: "mark", life: p.life, angle: Math.PI }, start);
  const { snapshot } = require("./combat.cjs");
  snapshot(r, start + 1);
  assert(p.view.players.find(o => o.id === them[0].id).hidden);
  assert(!p.view.outline);
  assert.equal(p.view.markUntil, start + 4000);
  assert(!mate.view.markUntil);
  Object.assign(p, { x: 2420, y: 2500 });
  Object.assign(them[0], { x: 2580, y: 2500 });
  action(r, p, { type: "shoot", life: p.life, angle: 0 }, start + 3990);
  for (let i = 0; i < 10; i++) tick(r, start + 3990 + i * 1000 / 60);
  assert(p.scan.until > start + 9000 && p.scan.until < start + 9200);
  Object.assign(p, { x: 2170, y: 2220 });
  Object.assign(them[0], { x: 2410, y: 2220 });
  snapshot(r, p.scan.until - 1);
  assert(p.view.players.find(o => o.id === them[0].id).hidden);
  assert.equal(p.view.outline.x, 2410);
  assert.equal(p.view.outline.hp, undefined);
  assert(!mate.view.outline && !them[0].view.outline);
  snapshot(r, p.scan.until);
  assert(!p.view.outline);
});

test("Scout auto-detonates once at recharge and cannot stack devices", () => {
  for (const late of [false, true]) {
    const { r, a, b, start, use, advance } = duel("scout", "soldier");
    Object.assign(a, { x: 2400, y: 2500 });
    Object.assign(b, { x: 2600, y: 2500 });
    const blasts = [];
    a.ws = {
      readyState: 1, bufferedAmount: 0,
      send(raw) {
        const event = JSON.parse(raw);
        if (event.type === "explosion" && event.effect === "charge") blasts.push(event);
      },
    };
    use(a, "charge");
    const cd = a.cooldowns.charge - start;
    if (late) use(a, "charge", cd - 100);
    advance(cd - 1, 1);
    assert.equal(b.hp, b.maxHp);
    advance(cd, 2);
    assert.equal(b.maxHp - b.hp, 106);
    assert.equal(blasts.length, 1);
    assert.equal(blasts[0].radius, require("./loadouts.js").demo.charge.radius);
    use(a, "charge", cd + 25);
    assert.equal(r.fields.filter(f => f.mode === "charge").length, 1);
  }
});

test("match length controls normal wins and surrender, and Gunner uses the new cooldowns", () => {
  const { checkRound, resign } = require("./combat.cjs");
  for (const winTarget of require("./loadouts.js").winTargets) {
    const { a, b, r } = duel();
    r.winTarget = winTarget;
    a.wins = winTarget - 2;
    b.alive = false;
    checkRound(r);
    assert.equal(r.phase, "buy");
    r.phase = "fight";
    checkRound(r);
    assert.equal(r.phase, "finished");
    r.phase = "fight";
    r.live = true;
    resign(r, a.team);
    assert.equal(b.wins, winTarget);
  }
  const { a, use, start } = duel("gunner");
  use(a, "station");
  use(a, "firepower");
  assert.equal(a.cooldowns.station - start, 18000);
  assert.equal(a.cooldowns.firepower - start, 30000);
});

function switchyard() {
  const {r,a,b}=duel("soldier","soldier");
  Object.assign(r,{mode:"zones",teamSize:3,map:"switchyard",live:true});
  resetRound(r,true);
  r.startsAt=0;
  const advance=n=>{for(let i=0;i<n;i++)tick(r,100000+r.control.elapsed*1000/60)};
  return {r,a,b,z:r.control,advance};
}

test("Switchyard hosts 3 to 5 tanks per team with unique spawns", {timeout:15000},async t=>{
  const {open}=await liveHost(t);
  for(const size of [3,4,5,6]){
    const c=await open();
    c.send({type:"create",mode:"zones",teamSize:size,classId:"soldier"});
    await c.until(x=>x.joined);
    c.send({type:"bot",fill:true});
    await c.until(x=>x.state?.started);
    const m=c.state;
    assert.equal(m.map,"switchyard");
    assert.equal(m.teamSize,size===6?3:size);
    assert.deepEqual(m.control.scores,[[0,0],[0,0]]);
    assert.equal(m.players.length,2*m.teamSize);
    for (const team of [0,1])assert.equal(m.players.filter(p=>p.team===team).length,m.teamSize);
    assert.equal(new Set(m.players.filter(p=>p.team===0).map(p=>p.x+","+p.y)).size,m.teamSize);
  }
});
test("Control Zones banks independent caps, freezes at 99 and rewards splitting",()=>{
  const {r,a,b,z,advance}=switchyard();
  const [north,south]=arena.control.points;
  Object.assign(a,north);
  const mate=makePlayer(null,"soldier",0);
  r.players.set(mate.id,mate);
  Object.assign(mate,north,{x:north.x+90});
  advance(60);
  assert.equal(z.scores[0][0],1.15);
  assert.equal(a.matchStats.scoringTicks,60);
  assert.equal(mate.matchStats.scoringTicks,60);
  Object.assign(mate,south);
  advance(60);
  assert.deepEqual(z.scores[0],[2.15,1]);
  z.scores[0]=[50,49];
  Object.assign(b,south,{x:south.x+90});
  advance(120);
  assert.deepEqual(z.scores[0],[50,49]);
  assert.equal(a.matchStats.scoringTicks,120);
  assert.equal(mate.matchStats.scoringTicks,120);
  assert.equal(b.matchStats.scoringTicks,0);
  assert.equal(z.states[1],2);
  Object.assign(b,north);
  Object.assign(a,arena.control.shops[0]);
  advance(60);
  assert.deepEqual(z.scores,[[50,50],[1,0]]);
  advance(30);
  assert.equal(r.winner,0);
  assert.equal(r.phase,"finished");
});
test("Control Zones shared shops, kill pay, persistent gear and capped respawns",()=>{
  const {r,a,b,z,advance}=switchyard();
  const {applyDamage}=require("./combat.cjs");
  advance(1);
  a.credits=20;
  const buy=()=>shopAction(r,a,{type:"buy",life:a.life,round:r.round,item:"treads"});
  Object.assign(a,arena.control.points[0]);
  buy();
  assert.equal(a.items.length,0);
  for(const pad of arena.control.shops)assert.ok(arena.atShop({...pad,alive:true},false));
  Object.assign(a,arena.control.shops[1]);
  buy();
  assert.deepEqual(a.items,["treads"]);
  const paid=a.credits;
  applyDamage(r,a,10000,0,0,false,{by:b});
  assert.equal(a.credits,paid+1);
  assert.equal(b.credits,2);
  assert.equal(a.respawnAt-z.elapsed,300);
  advance(179);
  assert.equal(a.alive,false);
  advance(120);
  assert.equal(a.alive,false);
  advance(1);
  assert.ok(a.alive);
  assert.deepEqual(a.items,["treads"]);
  assert.equal(a.deaths,1);
  assert.equal(a.spawnProtectedUntil-r.combatTime,2000,"zone respawns get a 2 s spawn guard");
  applyDamage(r,a,50,0,0,false,{by:b,now:r.combatTime+500});
  assert.equal(a.hp,a.maxHp);
  z.elapsed=60*60*14;
  applyDamage(r,a,10000,0,0,false,{by:b});
  assert.equal(a.respawnAt-z.elapsed,900);
});
test("Switchyard photo finish resets both teams and closes the middle shop",()=>{
  const {r,a,b,z,advance}=switchyard();
  z.scores=[[49.75,50],[50,49.5]];
  Object.assign(a,arena.control.points[0]);
  Object.assign(b,arena.control.points[1]);
  a.items=["treads"];
  advance(30);
  assert.equal(z.ot,true);
  assert.equal(a.x,a.spawnX);
  assert.equal(b.x,b.spawnX);
  assert.deepEqual(a.items,["treads"]);
  assert.deepEqual(z.levels,[0,0,0,0]);
  Object.assign(a,arena.control.shops[1]);
  assert.equal(arena.atShop(a,true),false);
  advance(600);
  assert.equal(r.winner,0);
});
test("Switchyard lifts wait for tank clearance, cycle collision and emit smoke",()=>{
  const {a,r,z,advance}=switchyard();
  const [x,y,w,h]=arena.control.gates[1];
  Object.assign(a,{x:x+w/2,y:y+h/2});
  advance(500);
  assert.equal(z.waiting[1],true);
  assert.ok(arena.clear(a.x,a.y));
  Object.assign(a,arena.control.shops[0]);
  advance(70);
  assert.equal(arena.clear(x+w/2,y+h/2),false);
  assert.equal(r.fields.filter(f=>f.vent).length,2);
  assert.equal(z.levels[0],0);
});

test("combat events received after the frame timestamp wait for the next frame", async (t) => {
  globalThis.DuelKit = require("./loadouts.js");
  t.after(() => { delete globalThis.DuelKit; });
  const { drawCombatEvents } = await import("./renderers/index.js");
  const events = [{ type: "grenade_detonate", start: 1100, x: 0, y: 0 }];
  const radii = [], noop = () => {};
  const ctx = { save: noop, restore: noop, beginPath: noop, stroke: noop,
    arc: (x, y, radius) => radii.push(radius) };
  const s = { camera: { x: 0, y: 0 }, time: 1000 };
  drawCombatEvents(ctx, events, s);
  assert.deepEqual(radii, []);
  s.time = 1100;
  drawCombatEvents(ctx, events, s);
  assert.deepEqual(radii, [8]);
});

test("Each active tank has a distinct, finite wreck animation that expires", async () => {
  const { drawWreck } = await import("./renderers/effects.js");
  const ids = require("./loadouts.js").tankIds;
  const paths = new Set();
  for (const classId of ids) {
    const calls = [];
    const ctx = new Proxy({}, {
      get(_, key) {
        return (...args) => {
          assert(args.every(Number.isFinite), classId + " " + String(key));
          calls.push([key, ...args]);
          if (key === "createRadialGradient") return { addColorStop() {} };
        };
      },
    });
    const event = { classId, x: 90, y: 60, angle: 0 };
    const scene = { camera: { x: 10, y: 20 } };
    drawWreck(ctx, event, 400, scene);
    assert(calls.length > 0, classId);
    paths.add(JSON.stringify(calls));
    calls.length = 0;
    drawWreck(ctx, event, 950, scene);
    assert.equal(calls.length, 0);
  }
  assert.equal(paths.size, ids.length);
});

test("input bursts shed stale repeats, preserving turns, fire taps, dash and the newest aim", () => {
  const { enqueue } = require("./latency.cjs");
  const queue = [];
  const add = (seq, extra) => enqueue(queue, { seq, x: 1, y: 0, fire: false, angle: seq / 10, ...extra });
  for (let i = 1; i <= 8; i++) add(i);
  assert.deepEqual(queue.map(i => i.seq), [6, 7, 8]);
  add(9, { fire: true });
  add(10, { dash: 0 });
  add(11, { x: -1 });
  assert.deepEqual(queue.map(i => i.seq), [8, 9, 10, 11]);
  assert.equal(queue[1].angle, 0.9);
  assert.equal(queue[2].dash, 0);
  for (let i = 12; i <= 40; i++) add(i, { x: i % 2 ? -1 : 1 });
  assert.equal(queue.length, 12);
  assert.equal(queue.at(-1).seq, 40);
});

test("queued input compression never advances combat more than once per tick", () => {
  const { enqueue } = require("./latency.cjs");
  const { r, a, start } = duel();
  Object.assign(a, { x: 2000, y: 2500 });
  for (let seq = 1; seq <= 8; seq++) enqueue(a.queue, { seq, x: 1, y: 0, angle: 0 });
  tick(r, start);
  assert.equal(a.x, 2004);
  assert.equal(a.lastProcessedInput, 6);
  tick(r, start + 17);
  tick(r, start + 34);
  assert.equal(a.lastProcessedInput, 8);
  assert.equal(a.x, 2012);
});

test("a duplicate tab moves the live seat once without forfeiting or consuming upload", async t => {
  const host = await liveHost(t, {...leagueFiles(t),TREADLINE_UPLOAD_MBPS:"1"});
  const first = await host.open();
  const identity = {type:"identify",secret:"e".repeat(32)};
  first.send(identity);
  first.send({type:"accountCreate",name:"OnePilot"});
  first.send({type:"queueRanked",teamSize:1});
  await first.until(c=>c.joined);
  first.send({type:"bot",fill:true});
  first.send({type:"selectTank",classId:"tracker"});
  await first.until(c=>c.state?.started);
  const closed = once(first.ws,"close");
  const next = await host.open();
  next.send(identity);
  next.send({type:"resume",code:first.joined.code,token:first.joined.token});
  await next.until(c=>c.state?.started);
  const [code] = await closed;
  assert.equal(code,4001);
  assert.equal(next.joined.id,first.joined.id);
  const seq = next.state.seq;
  await next.until(c=>c.state.seq>seq);
  assert.equal(next.state.phase,"fight");
  assert.equal(next.rating.profile.history.length,0);
});

test("reconnect retries back off, coalesce and stop for a transferred seat", async () => {
  const {reconnectLoop,readSeat} = await import("./reconnect.js");
  for (const raw of [null,"{","true",'{"code":"ABCD","id":"a"}','{"code":42}'])
    assert.equal(readSeat(raw),null);
  const seat = {code:"ABCD",id:"a",token:"b",ranked:true};
  assert.deepEqual(readSeat(JSON.stringify(seat)),seat);
  assert.deepEqual(readSeat(JSON.stringify({...seat,spectator:true})),
    {code:"ABCD",id:"a",spectator:true});
  const timers = new Map();
  let attempts = 0;
  const loop = reconnectLoop(()=>attempts++,{
    setTimeout(fn,delay){timers.set(delay,fn);return delay;},
    clearTimeout(id){timers.delete(id);},
  });
  for (const delay of [400,800,1600,3200,4000,4000]) {
    assert(loop.closed(1006));
    assert.deepEqual([...timers.keys()],[delay]);
    const scheduled = timers.get(delay);
    loop.retry();
    scheduled();
    assert.equal(timers.size,0);
  }
  assert.equal(attempts,6);
  loop.connected();
  loop.closed(1000);
  assert(timers.has(400));
  assert.equal(loop.closed(4001),false);
  loop.retry();
  assert.equal(attempts,6);
  assert.equal(timers.size,0);
});

test("snapshot gate rejects duplicates and late states and resets on rejoin", async () => {
  const { snapshotGate } = await import("./network-clock.js");
  const accept = snapshotGate();
  assert.deepEqual([1, 2, 4, 3, 4, NaN, 5].map(accept), [true, true, true, false, false, false, true]);
  assert(snapshotGate()(1));
});

test("first visible flight starts at the muzzle and never rewinds a previously hidden or turning shot", async () => {
  const { firstFlight, launchLength } = await import("./network-clock.js");
  const b = Object.freeze({ x: 150, y: 20, angle: 0, born: 1030, travel: 50 });
  assert.equal(firstFlight(b, 1000, 1040, 1005), null);
  const start = b.born - 1000 / 60;
  for (let i = 0; i <= 12; i++) {
    const shot = firstFlight(b, 1000, 1040, start + (1040 - start) * i / 12);
    assert(Math.abs(shot.x - (100 + 50 * i / 12)) < 1e-8);
    assert.equal(shot.y, 20);
  }
  for (const other of [{...b, born: 999}, {...b, turn: {x:120,y:20}}, {...b, seeking:true}])
    assert.equal(firstFlight(other, 1000, 1040, 1015), other);
  assert.equal(firstFlight(b, 1000, 1200, 1030), b);
  assert(launchLength(0, 1500, 25) > 0);
  assert.equal(launchLength(20, 1500, 3), 3);
  assert(launchLength(95, 1500, 1000) <= 25);
  assert.equal(launchLength(100, 1500, 25), 0);
});

test("remote movement eases reversals within the server segment and ignores hidden history", async () => {
  const { movementShare } = await import("./network-clock.js");
  const tank = x => ({ x, y: 0, life: 1, alive: true });
  const share = (l, r, q) => movementShare(l, tank(0), tank(10), r, q, 33, 33, 33);
  assert.equal(share(tank(-10), tank(20), .3), .3);
  assert(share(tank(0), tank(20), .3) < .3);
  assert(share(tank(-10), tank(0), .7) > .7);
  assert.equal(share({hidden:true}, {...tank(0), life:2}, .3), .3);
  for (const l of [-80, -10, 0, 10]) for (const r of [-10, 0, 10, 90]) {
    let last = 0;
    for (let i = 0; i <= 100; i++) {
      const value = share(tank(l), tank(r), i / 100);
      assert(value >= last && value <= 1);
      last = value;
    }
    assert.equal(last, 1);
  }
});

test("remote playback learns repeated bursts, drains after recovery and forgets stalls", async () => {
  const { networkClock } = await import("./network-clock.js");
  const clock = networkClock();
  let i = 0, arrival = 0, previous = -Infinity;
  // Ordered WebSocket delivery. Every twelfth snapshot is 40ms late,
  // holding the following packet with it. Render at 120 Hz.
  for (let frame = 0; frame < 1200; frame++) {
    const now = frame * 1000 / 120;
    while (true) {
      const stamp = i * 1000 / 30;
      const next = Math.max(arrival, stamp + (i < 150 && i % 12 === 6 ? 40 : 0));
      if (next > now) break;
      clock.sample(next, stamp);
      arrival = next;
      i++;
    }
    const cursor = clock.drawTime(now);
    assert(cursor >= previous && cursor <= (i - 1) * 1000 / 30);
    if (frame >= 240 && frame < 600) assert(cursor - previous > 4);
    previous = cursor;
  }
  assert(clock.delay >= 35 && clock.delay < 36);
  clock.sample(12000, 12000);
  clock.sample(12033, 12033);
  assert(clock.delay < 50);
});

test("remote playback eases jitter corrections without extrapolating past the last update", async () => {
  const { networkClock } = await import("./network-clock.js");
  const clock = networkClock();
  clock.sample(0, 10000);
  clock.sample(33, 10033);
  const first = clock.drawTime(48);
  clock.sample(64, 10066);
  const second = clock.drawTime(64);
  assert(second - first >= 14.39 && second - first <= 17.61);
  assert.equal(clock.drawTime(64), second);
  assert.equal(clock.drawTime(300), 10066);
  clock.sample(700, 10700);
  assert.equal(clock.drawTime(700), 10650);
});

test("a slow frame retains all its fixed steps without accelerating the tank", () => {
  const { enqueue } = require("./latency.cjs");
  const { r, a, start } = duel();
  Object.assign(a, { x: 2000, y: 2500 });
  for (let frame = 0; frame < 5; frame++) {
    for (let i = 0; i < 4; i++)
      enqueue(a.queue, { seq: frame * 4 + i + 1, x: 1, y: 0, angle: 0 }, 4);
    assert.equal(a.queue.length, 4);
    for (let i = 0; i < 4; i++) tick(r, start + (frame * 4 + i) * 1000 / 60);
  }
  assert.equal(a.x, 2080);
  assert.equal(a.lastProcessedInput, 20);
});

test("Polar Flip keeps both moving hitboxes inside the arena beside the top edge", () => {
  const { a, b, r, start, use } = duel("lodestone", "soldier");
  const y = arena.bounds.y + 30;
  Object.assign(a, { x: 2050, y });
  Object.assign(b, { x: 2550, y, pol: "red", polBy: a.id, polUntil: start + 5000 });
  use(a, "flip");
  for (let ms = 250; ms <= 650; ms += 20) {
    tick(r, start + ms);
    for (const p of [a, b]) assert(arena.inside(p.x, p.y, 30), p.classId + " at " + ms);
  }
  assert.equal(Math.round(a.x), 2550);
  assert.equal(Math.round(b.x), 2050);
});

test("driving and dashing pass through allies but stop at enemy hulls", () => {
  for (const dash of [false, true]) for (const ally of [true, false]) {
    const { a, b, r, start } = duel();
    Object.assign(a, { x: 2000, y: 2500 });
    Object.assign(b, { x: 2080, y: 2500 });
    if (ally) b.team = a.team;
    for (let i = 0; i < 42; i++) {
      a.queue.push({ seq: i + 1, angle: 0, dash: dash && !i ? 0 : undefined, x: dash ? 0 : 1, y: 0 });
      tick(r, start + i * 1000 / 60);
    }
    assert(ally ? a.x > b.x : a.x <= b.x - 60);
  }
});

test("MVP rewards each mode's priorities and breaks ties consistently", async () => {
  const { matchMvp } = await import("./board.js");
  const a = {id:"a",team:0,kills:2,deaths:2,matchStats:{dealt:1000,healed:500}};
  const b = {id:"b",team:1,kills:10,deaths:2,matchStats:{dealt:400,scoringTicks:300}};
  const pick = (mode, winner, players = [a,b]) => matchMvp({mode,winner,players});
  assert.equal(pick("duel",0),a);
  assert.equal(pick("ffa",1),b);
  assert.equal(pick("zones",1),b);
  const c = {...a,id:"c",deaths:1};
  assert.equal(pick("duel",0,[a,c]),c);
  assert.equal(pick("duel",0,[{...a,id:"z"},a]),a);
});

test("map cover buffs leave HESH and deployed cover damage intact", () => {
  const Walls = require("./walls.cjs"), { meltdown, pane } = require("./loadouts.js").demo;
  arena.use("yard");
  const cover = arena.shapes.find(s => s.cover.h > 200).cover;
  const [x, y] = arena.middle(cover, 0);
  const hit = (kind, classId = "gunner") => {
    const r = { map: "yard" };
    Walls.round(r, { kind, classId, damage: 10 }, { x, y, block: cover.id });
    return r.walls.worn[cover.id][0];
  };
  assert(Math.abs(hit("shell") - 4.05) < 1e-5);
  assert(Math.abs(hit("shell", "soldier") - 8.1) < 1e-5);
  assert.equal(hit("minigun"), 32);
  assert.equal(hit("hesh"), 13);
  assert.equal(pane.wall, 1.6);
  const rock = { id: "one", x, y, s: 30, hp: 100 };
  const r = { map: "yard", rocks: [rock] };
  Walls.round(r, { kind: "minigun", damage: 10 }, { block: "rone" });
  assert.equal(rock.hp, 76);
  Walls.melt(r, { x, y }, meltdown.radius, meltdown.wear, meltdown.rockWear);
  assert.equal(rock.hp, 66);
  assert.equal(r.walls.worn[cover.id][0], 15);
});

test("only the attacker gets a confirmed hit and shield feedback reflects absorption", () => {
  const { a, b, r } = duel();
  const messages = [];
  for (const p of [a,b]) p.ws = { readyState: 1, bufferedAmount: 0, send: json => messages.push(JSON.parse(json)) };
  b.barrierHp = 10;
  for (let i = 0; i < 2; i++)
    require("./combat.cjs").applyDamage(r, b, 20, b.x, b.y, false, { by: a, pierce: true, incoming: -0.75 });
  assert.deepEqual(messages.filter(m => m.type === "damage").map(m => m.incoming),
    [-0.75, undefined, -0.75, undefined]);
  assert.deepEqual(messages.filter(m => m.type === "damage").map(m => [!!m.confirmed, m.shield]),
    [[true,true],[false,true],[true,false],[false,false]]);
});

test("only direct bullets send the spark direction, including horizontal shots", () => {
  for (const [kind, direct] of [["shell", true], ["minigun", true], ["turret", true],
    ["rocket", false], ["hesh", false], ["breach", false]]) {
    const { a, b, r, start } = duel(kind === "rocket" ? "artillery" : "soldier", "soldier");
    Object.assign(a, { x: 2000, y: 2500 });
    Object.assign(b, { x: 2200, y: 2500 });
    const messages = [];
    a.ws = { readyState: 1, bufferedAmount: 0, send: json => messages.push(JSON.parse(json)) };
    r.bullets = [{ owner: a.id, classId: a.classId, kind: kind === "breach" ? "shell" : kind,
      breach: kind === "breach", x: 2159, y: 2500, vx: 900, vy: 0, angle: 0, travel: 99,
      born: start, life: 1000, damage: 20 }];
    tick(r, start + 17);
    const hit = messages.find(m => m.type === "damage" && m.confirmed);
    assert(hit, kind);
    assert.equal(hit.incoming, direct ? 0 : undefined, kind);
  }
});

test("spark fan clears the visible muzzle and returns to the hull when it turns away", async t => {
  globalThis.DuelKit = require("./loadouts.js");
  t.after(() => { delete globalThis.DuelKit; });
  const { sparkOrigin, drawSparkFan } = await import("./renderers/index.js");
  const target = { x: 100, y: 100, classId: "soldier", angle: Math.PI, bodyAngle: 0 };
  const hit = { x: 63, y: 100, incoming: 0 };
  assert.equal(sparkOrigin(hit, target).x, 38);
  target.angle = 0;
  assert.equal(sparkOrigin(hit, target).x, 63);
  assert.equal(sparkOrigin({x:100, y:63, incoming:Math.PI/2},target).y,66);
  drawSparkFan(null, { confirmed: true }, 20, {}, false, target);
});

test("hit feedback fades in screen space without camera offsets", async () => {
  const { hitEdge, flashAlpha, EDGE_MS, FLASH_MS } = await import("./renderers/effects.js");
  const hit = { start: 1000 };
  assert.equal(hitEdge(undefined, 1050), 0);
  assert.equal(hitEdge(hit, 999), 0);
  assert.equal(hitEdge(hit, 1000 + EDGE_MS), 0);
  assert.equal(hitEdge(hit, 1000), 0.25);
  assert.equal(hitEdge(hit, 1000 + EDGE_MS / 2), 0.125);
  assert.equal(flashAlpha(0), 0.32);
  assert(flashAlpha(0) > flashAlpha(FLASH_MS / 2));
  assert.equal(flashAlpha(FLASH_MS), 0);
});

test("ability upgrades credit either parent, refund the correct tier and never stack", () => {
  const Kit = require("./loadouts.js");
  assert.equal(Kit.store.patch[4], "Sustain");
  assert(!Kit.store.vent && Kit.store.reserve);
  for (const mid of [false, true]) {
    const { a, r } = duel();
    r.phase = "buy";
    a.credits = 16;
    const send = (item, type = "buy") => shopAction(r, a, { type, item, round: r.round });
    send("domination");
    assert.deepEqual(a.items, []);
    send("rearm");
    assert.equal(Kit.abilityPower(a), 1.1);
    if (mid) send("logistics");
    send("domination");
    send("rearm");
    assert.equal(a.credits, 8);
    assert.deepEqual(a.items, ["domination"]);
    assert.equal(Kit.abilityPower(a), 1.41);
    send("domination", "refund");
    assert.equal(Kit.abilityPower(a), mid ? 1.23 : 1.1);
    assert.equal(a.credits, mid ? 11 : 14);
    send("hydro");
    assert.equal(Kit.abilityCooldown(a, 10000), 8600);
    send("immersion");
    assert.equal(Kit.ultCooldown(a, 10000), 7600);
    assert(!a.items.includes("hydro"));
  }
});

test("Soldier range, damage and timing apply to direct abilities only", () => {
  const Kit = require("./loadouts.js");
  const { a, b, use, advance, start, r } = duel("soldier", "scout");
  Object.assign(a, { x: 2300, y: 2500 });
  Object.assign(b, { x: 2560, y: 2500 });
  const base = Kit.damage(a);
  a.items = ["rangeBoost", "rearm", "dynamic", "hydro", "goop", "feedback"];
  assert.equal(Kit.damage(a), base);
  use(a, "cut");
  advance(0, 32);
  assert.equal(b.maxHp - b.hp, 132);
  assert(b.goopUntil > start + 2400);
  assert(a.feedbackUntil > start + 1900);
  use(a, "shield", 700);
  assert.equal(a.cooldowns.shield, start + 700 + 9460);
  assert.equal(a.shieldUntil, start + 700 + 3480);
  assert(Kit.shieldCos(a) < 0.4);
  use(a, "slam", 1000);
  assert.equal(Math.round(a.hopX - a.x), 336);
  advance(1000, 40);
  const flag = r.fields.find(f => f.mode === "slam");
  assert.equal(flag.radius, 275 * 1.12);
  assert.equal(flag.end - flag.born, 5800);
});

test("Tesla grenade range, radius, recharge and duration scale together", () => {
  const { a, r, start } = duel("tesla");
  a.items = ["rangeBoost", "dynamic", "immersion"];
  a.grenadeMode = "electric";
  action(r, a, { type: "grenade", life: a.life, x: a.x + 900, y: a.y }, start);
  assert.equal(a.grenadeRechargeAt, start + 6080);
  assert(Math.abs(r.grenades[0].targetX - a.x - 694.4) < 1e-6);
  tick(r, start + 700);
  const field = r.fields.find(f => f.mode === "electric");
  assert(Math.abs(field.radius - 132.16) < 1e-6);
  assert.equal(field.end - field.born, 3480);
});

test("Goop refreshes, Feedback locks, Nanites require over 100 and expire independently", () => {
  const { contact, step } = require("./ability-items.cjs");
  const { heal } = require("./match-stats.cjs");
  const { applyDamage } = require("./combat.cjs");
  const { a, b, r, start } = duel();
  a.items = ["nanites", "feedback", "goop"];
  contact(a, b, start, 100);
  assert(!b.naniteUntil);
  contact(a, b, start + 1000);
  assert.equal(b.goopUntil, start + 3000);
  assert.equal(a.feedbackUntil, start + 1500);
  contact(a, b, start + 5000, 1);
  assert(!b.naniteUntil);
  assert.equal(a.feedbackUntil, start + 6500);
  contact(a, b, start + 5100, 100);
  assert.equal(b.naniteUntil, start + 8600);
  const before = b.hp;
  step(r, b, start + 8600, applyDamage);
  assert.equal(before - b.hp, 31.5);
  heal(b, b, 20);
  assert.equal(before - b.hp, 21.5);
  contact(a, b, start + 17599, 120);
  assert.equal(b.naniteUntil, start + 8600);
  contact(a, b, start + 17600, 120);
  assert.equal(b.naniteUntil, start + 21100);
});

test("Advanced Plate Targeting builds on one side, then exposes that side to direct shots", () => {
  const { a, b, use, advance } = duel("soldier", "scout");
  const Kit = require("./loadouts.js");
  a.items = ["apt"];
  Object.assign(b, { x: 2500, y: 2500 });
  let age = 0;
  const shoot = (side) => {
    Object.assign(a, { x: b.x - side * 150, y: b.y });
    const before = b.hp;
    use(a, "shoot", age, side === 1 ? 0 : Math.PI);
    advance(age, 12);
    age += Kit.classes.soldier.fireRate + 5;
    return before - b.hp;
  };
  const plain = shoot(1);
  assert.equal(shoot(-1), plain);
  assert(!b.weakUntil);
  const required = Math.max(2, Math.round(900 / Kit.classes.soldier.fireRate));
  for (let i = 1; i < required; i++) shoot(-1);
  assert(b.weakUntil);
  assert.equal(shoot(1), plain);
  assert(shoot(-1) > plain);
});

test("primary rounds ignore ability items while repeated small ability hits carry the bonus", () => {
  const { a, b, r, use, advance } = duel("soldier", "scout");
  const { applyDamage } = require("./combat.cjs");
  a.items = ["goop", "feedback", "rearm", "nanites"];
  Object.assign(a, { x: 2300, y: 2500 });
  Object.assign(b, { x: 2450, y: 2500 });
  use(a, "shoot");
  advance(0, 12);
  assert.equal(b.maxHp - b.hp, 18);
  assert(!a.feedbackUntil && !b.goopUntil && !b.naniteProgress);
  const before = b.hp;
  for (let i = 0; i < 5; i++) applyDamage(r, b, 2, b.x, b.y, false, { by: a, ability: true });
  assert.equal(before - b.hp, 11);
});

test("Scrapyard Mule resists forced movement and hard stops but takes damage and marks", () => {
  for (const role of ["enforcer", "tracker", "soldier", "lodestone"]) {
    const { a, b, r, use, advance, start } = duel(role, "soldier");
    Object.assign(a, { x: 2420, y: 2500, angle: 0 });
    Object.assign(b, { x: 2580, y: 2500, mule: true });
    if (role === "enforcer") {
      use(a, "hammer");
      use(a, "hammer", 565);
      tick(r, start + 590);
    } else if (role === "tracker") {
      use(a, "mark");
      use(a, "shoot", 900);
      advance(900, 10);
      assert.equal(a.scan?.id, b.id);
    } else if (role === "soldier") {
      r.fields.push({ mode: "orbital", owner: a.id, x: 2540, y: 2500, radius: 120, end: start });
      tick(r, start + 1);
    } else {
      const magnet = require("./lodestone.cjs");
      magnet.shove(r, b, 0, 60, start);
      magnet.mark(b, a, "red", start);
      use(a, "attract");
      advance(0, 30);
      assert(!b.polarMove);
    }
    assert(b.hp < b.maxHp, role);
    assert.deepEqual([b.x, b.y, b.stunnedUntil, b.snaredUntil], [2580, 2500, 0, 0], role);
  }
});

test("the Mule resists magnetic fields, swaps, Heat Vent and Plow", () => {
  for (const role of ["tesla","lodestone","flamer","juggernaut"]) {
    const { a,b,r,start,use,advance } = duel(role,"soldier");
    Object.assign(a,{x:2250,y:2500,angle:0,bodyAngle:0});
    Object.assign(b,{x:2400,y:2500,mule:true});
    if (role === "tesla") {
      r.fields.push({mode:"magnetic",owner:a.id,x:2380,y:2500,radius:160,born:start,end:start+1500});
      advance(0,10);
      assert(!b.magneticUntil);
    } else if (role === "lodestone") {
      require("./lodestone.cjs").mark(b,a,"red",start);
      use(a,"flip");
      advance(0,50);
      assert(!b.polarMove && !a.polarMove);
      assert.equal(a.x,2250);
      assert(b.hp < b.maxHp);
    } else if (role === "flamer") {
      use(a,"heatvent");
      assert(b.hp < b.maxHp);
    } else {
      use(a,"plow");
      for(let i=0;i<48;i++) {
        a.queue.push({seq:i+1,x:1,y:0,angle:0});
        tick(r,start+i*1000/60);
      }
      assert(b.hp < b.maxHp);
      assert(!a.plowTarget);
    }
    assert.deepEqual([b.x,b.y,b.stunnedUntil,b.snaredUntil],[2400,2500,0,0],role);
  }
});

// Scrapyard: friends crew the blue team together, bots fill the rest and play red.
test("Scrapyard friends join the blue crew before and during a match on Foundry, and Control Zones stays unchanged", {timeout:15000}, async t => {
  const {open}=await liveHost(t);
  const c=await open();
  c.send({type:"create",mode:"scrapyard",teamSize:5,classId:"soldier"});
  await c.until(x=>x.joined);
  const friend=await open();
  friend.send({type:"join",code:c.joined.code,classId:"scout"});
  await friend.until(x=>x.joined);
  friend.send({type:"team"});
  await friend.until(x=>x.error);
  assert.match(friend.error.detail,/blue/);
  c.send({type:"bot",fill:true});
  await c.until(x=>x.state?.started);
  const m=c.state;
  assert.equal(m.mode,"scrapyard");
  assert.equal(m.map,"scrapyard");
  assert.equal(m.teamSize,3);
  assert.equal(m.players.length,6);
  assert.equal(m.control.stage,"gather");
  const humans=m.players.filter(p=>!p.bot);
  assert.equal(humans.length,2);
  assert(humans.every(p=>p.team===0));
  const late=await open();
  late.send({type:"join",code:c.joined.code,classId:"soldier"});
  await late.until(x=>x.joined);
  await c.until(x=>x.state?.players.filter(p=>!p.bot).length===3);
  assert(c.state.players.filter(p=>!p.bot).every(p=>p.team===0));
  const extra=await open();
  extra.send({type:"join",code:c.joined.code,classId:"soldier"});
  await extra.until(x=>x.error);
  assert.match(extra.error.detail,/full/);
  const zones=await open();
  zones.send({type:"create",mode:"zones",teamSize:3,classId:"soldier"});
  await zones.until(x=>x.joined);
  zones.send({type:"bot",fill:true});
  await zones.until(x=>x.state?.started);
  assert.equal(zones.state.map,"switchyard");
  assert.equal(zones.state.control.stage,undefined);
  assert.deepEqual(zones.state.control.scores,[[0,0],[0,0]]);
});

test("a Scrapyard match with bots runs three rounds of gather, assemble, both assaults, then a result", {timeout:120000}, () => {
  const Bots=require("./bots.cjs"), Yard=require("./yard.cjs"), real=Date.now;
  let clock=real();
  Date.now=()=>clock;
  try {
    const human=makePlayer(null,"soldier",0,0,3,"scrapyard");
    const r={started:true,live:true,snapshotSeq:0,mode:"scrapyard",map:"scrapyard",teamSize:3,botLevel:"normal",players:new Map([[human.id,human]])};
    for (const [team,lane] of [[0,1],[0,2],[1,0],[1,1],[1,2]]) {
      const bot=Bots.makeBot(r,team);
      Object.assign(bot,{lane,teamSize:3});
      r.players.set(bot.id,bot);
    }
    resetRound(r,true);
    for (const p of r.players.values()) Object.assign(p,arena.spawnPoint("scrapyard",p.team,3,p.lane));
    const seen=new Set();
    for (let i=0;i<60*1100 && r.control.stage!=="result";i++) {
      clock+=1000/60;
      seen.add(r.control.stage);
      if (Yard.pause(r)) continue;
      Bots.step(r,clock);
      tick(r,clock);
    }
    for (const stage of ["shop","gather","build","attack","break","defend"]) assert.ok(seen.has(stage),stage);
    assert.equal(r.control.stage,"result");
    assert.equal(r.control.history.length,3);
    assert.equal(human.credits,12);
    assert.ok(r.control.bank[0].some(v=>v>0)||r.control.bank[1].some(v=>v>0));
  } finally {
    Date.now=real;
    arena.use("yard");
  }
});

test("Rocket Thrusters cross cover for 400 units with no steering, blast or cooldown scaling", () => {
  const Kit = require("./loadouts.js");
  const { a, b, r, use, start, advance } = duel("soldier", "scout");
  assert.equal(Kit.store.thrusters[4], "Utility");
  assert.equal(Kit.store.thrusters[1], 2);
  assert.equal(Kit.price(a, "thrusters"), 5);
  Object.assign(a, { x: 1980, y: 2300 });
  Object.assign(b, { x: 2060, y: 1900 });
  assert(!arena.clear(1980, 2240));
  use(a, "thrusters");
  assert(!a.hopTicks);
  a.items = ["thrusters", "rangeBoost", "immersion", "dynamic"];
  action(r, a, { type: "thrusters", angle: -Math.PI / 2, range: 12, life: a.life }, start);
  assert.equal(a.cooldowns.thrusters, start + 20000);
  assert.equal(a.hopTicks, 48);
  assert.equal(a.airUntil, start + 800);
  a.queue.push({ seq: 1, x: 1, y: 0, angle: 0 });
  advance(0, 48);
  assert(!a.thrusting && !a.hopTicks);
  assert.equal(a.x, 1980);
  assert.equal(a.y, 1900);
  assert.equal(b.hp, b.maxHp);
  assert.equal(r.fields.length, 0);
  use(a, "thrusters", 19999);
  assert(!a.hopTicks);
  use(a, "thrusters", 20000, Math.PI / 2);
  assert.equal(a.hopTicks, 48);
});

test("Thrusters respect movement locks and stop short of an occupied destination", () => {
  const { a, b, use, start, advance } = duel();
  Object.assign(a, { x: 2200, y: 2500, items: ["thrusters"], snaredUntil: start + 500 });
  Object.assign(b, { x: 2600, y: 2500 });
  use(a, "thrusters");
  assert(!a.cooldowns.thrusters);
  use(a, "thrusters", 501);
  advance(501, 48);
  assert.equal(a.x, 2538);
  assert.equal(a.y, 2500);
  assert.equal(b.hp, b.maxHp);
});

test("ERA gates hits before armor and recharges exactly eight seconds later", () => {
  const { applyDamage } = require("./combat.cjs");
  const { a, b, r, start } = duel("soldier", "soldier");
  b.items = ["era"];
  const hit = (amount, age, blast = false) => {
    const hp = b.hp;
    applyDamage(r, b, amount, a.x, a.y, blast, { now:start + age, by:a });
    return hp - b.hp;
  };
  assert.equal(hit(20,0),18);
  assert.equal(hit(39,1,true),36);
  assert(!b.cooldowns.era);
  assert.equal(hit(40,2),11);
  assert.equal(b.cooldowns.era,start+8002);
  assert.equal(hit(100,8001,true),92);
  assert.equal(hit(100,8002,true),28);
});

test("Sprint Drive and Smash & Dash double their speed bonus at half hull health", () => {
  const Kit = require("./loadouts.js");
  const { a, start } = duel();
  const base = Kit.speed(a,start);
  for (const id of ["sprint","smash"]) {
    a.items = [id];
    a.hp = a.maxHp / 2 + 1;
    assert.equal(Kit.speed(a,start),base*1.06);
    a.hp--;
    a.barrierHp = 80;
    assert.equal(Kit.speed(a,start),base*1.12);
    a.hp--;
    assert.equal(Kit.speed(a,start),base*1.12);
  }
});

test("Artillery mines a remembered bush entrance without a visible enemy", t => {
  const Bots = require("./bots.cjs");
  const {r,a,b,start} = duel("artillery","soldier");
  const old = Math.random;
  t.after(() => { Math.random = old; });
  Math.random = () => 0.25;
  Object.assign(a,{bot:true,x:2380,y:1970});
  Object.assign(b,{x:4000,y:2500});
  Bots.step(r,start);
  assert.equal(r.fields.length,0);
  Object.assign(a.mind,{seen:{x:2430,y:1970,bush:true},thinkAt:start});
  Bots.step(r,start+200);
  assert.equal(a.mind.target,null);
  assert.equal(r.fields[0]?.mode,"mine");
  assert.equal(r.fields[0].x,a.x);
});

test("guide launch opens each matching drill and ordinary Training stays in free practice", async t => {
  const Kit = require("./loadouts.js");
  const {open} = await liveHost(t,{TREADLINE_UPLOAD_MBPS:"1"});
  const c = await open();
  // Retired tanks keep their guides for when they return.
  assert.deepEqual(Object.keys(Kit.drillGuide).filter(Kit.pickable).sort(),[...Kit.tankIds].sort());
  for (const id of Kit.tankIds) {
    const lesson = Kit.drillGuide[id];
    assert(lesson.steps.length > 0);
    for (const slot of lesson.steps)
      assert(["fire","right"].includes(slot) || Kit.classes[id].abilities[slot],id+" "+slot);
    c.joined = c.state = null;
    c.send({type:"create",mode:"training",classId:id,drill:true});
    await c.until(x=>x.joined && x.state?.players.some(p=>p.id===x.joined.id));
    const view = c.state.training;
    assert.equal(view.drill.id,id);
    assert.equal(view.drill.title,lesson.title);
    assert.equal(view.lesson,lesson.goal);
    assert.equal(view.drill.status,"active");
    assert.equal(view.drill.hits,0);
    assert(!view.drill.event && !view.drill.check);
    c.send({type:"leave"});
  }
  c.joined = c.state = null;
  c.send({type:"create",mode:"training",classId:"soldier"});
  await c.until(x=>x.joined && x.state?.players.some(p=>p.id===x.joined.id));
  assert(!c.state.training.drill);
  c.send({type:"leave"});
  c.joined = c.state = null;
  c.send({type:"create",mode:"duel",classId:"soldier",drill:true});
  await c.until(x=>x.joined && x.state?.players.some(p=>p.id===x.joined.id));
  assert(!c.state.training);
  assert(!c.state.started);
});

test("training lessons can be completed with normal inputs for every available class", async t => {
  const Training = require("./training.cjs"), Kit = require("./loadouts.js");
  const first = {soldier:"cut",tesla:"capacitor",enforcer:"hammer",flanker:"pincer",
    artillery:"volley",scout:"railgun",gunner:"incendiary",tracker:"mark",mountaineer:"icerang",
    hive:"launch",warden:"bulkhead",sapper:"rampart",lodestone:"attract",lancer:"lens",
    mirage:"fade",juggernaut:"plow"};
  for (const id of Kit.tankIds) await t.test(id, () => {
    const p=makePlayer(null,id,0);
    const r={started:true,mode:"training",phase:"fight",map:"range",players:new Map([[p.id,p]]),
      fields:[],grenades:[],bullets:[],missiles:[],round:1};
    Training.start(r,p);
    const {view,target}=r.training;
    const send = m => Training.command(r,p,m);
    send({drill:true});
    assert.equal(view.drill.status,"active");
    send({item:"plating",noCooldowns:true,moves:false});
    assert.deepEqual(p.items,[]);
    const start=Date.now();
    for (let i=0;i<380 && view.drill.status==="active";i++) {
      const now=start+i*1000/60;
      const angle=Math.atan2(target.y-p.y,target.x-p.x);
      const press=type=>action(r,p,{type,angle,life:p.life},now);
      Training.step(r,now);
      if (!i && first[id]) press(first[id]);
      if (id==="enforcer" && i===36) press("hammer");
      if (id==="flanker" && i===42) press("relay");
      if (id==="scout") {
        if (i && i%90===0) press("railgun");
        if (i%90===66) press("shoot");
      }
      if (id==="flamer" && p.heat>=55) press("heatvent");
      if (["tracker","lancer","gunner","flamer","mirage"].includes(id)) press("shoot");
      if (id==="juggernaut") p.queue.push({seq:i+1,x:1,y:0,angle:0});
      tick(r,now);
    }
    assert.equal(view.drill.status,"passed",JSON.stringify(view.drill));
    assert.deepEqual(view.completed,[id]);
    send({drill:true});
    assert.equal(view.drill.hits,0);
    send({free:true});
    assert(!view.drill && !view.fires && !view.moves && !view.noCooldowns);
  });
});

test("Scout drill counts misses, stops after five shots and resets on retry", () => {
  const Training = require("./training.cjs");
  const p = makePlayer(null,"scout",0);
  const r = {started:true,mode:"training",phase:"fight",map:"range",players:new Map([[p.id,p]]),round:1};
  Training.start(r,p);
  const retry = () => Training.command(r,p,{drill:true});
  retry();
  const {view} = r.training;
  const start = Date.now();
  for (let i=0; i<5; i++) {
    const now = start+i*1800;
    Training.step(r,now);
    action(r,p,{type:"railgun",angle:Math.PI,life:p.life},now);
    action(r,p,{type:"shoot",angle:Math.PI,life:p.life},now+1100);
    tick(r,now+1220);
  }
  assert.equal(view.drill.tries,5);
  assert.equal(view.drill.status,"retry");
  assert.equal(view.drill.hits,0);
  assert.deepEqual(view.completed,[]);
  retry();
  assert.equal(view.drill.tries,0);
  assert.equal(view.drill.status,"active");
});

test("pilot drill progress survives a restart and stays private to each account", t => {
  const fs = require("node:fs"), path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"tl-pilots-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  const env = {...process.env,TREADLINE_FRIENDS_FILE:path.join(dir,"pilots.json")};
  const run = code => require("node:child_process").execFileSync(process.execPath,["-e",`
    const assert=require("node:assert/strict"), contacts=require("./contacts.cjs");
    function connect(c) {
      const ws={send(){}};
      contacts.handle(ws,{type:"identify",secret:c.repeat(32)});
      return ws;
    }
    const a=connect("a"), b=connect("b");
    ${code}
  `],{cwd:__dirname,env});
  run(`
    assert(!contacts.completeDrill(a,"scout"));
    contacts.handle(a,{type:"accountCreate",name:"RangeOne"});
    contacts.handle(b,{type:"accountCreate",name:"RangeTwo"});
    assert(contacts.completeDrill(a,"scout"));
    assert(contacts.completeDrill(a,"scout"));
    assert(contacts.completeDrill(b,"tracker"));
  `);
  run(`
    assert.deepEqual(a.contact.drills,["scout"]);
    assert.deepEqual(b.contact.drills,["tracker"]);
  `);
});

test("large room options fill every seat and keep the original modes separate", {timeout:20000}, async t => {
  const {open} = await liveHost(t);
  for (const [mode,count,map] of [["4v4",8,"depot"],["5v5",10,"depot"],["6v6",12,"depot"],["ffa16",16,"freight"],["ffa",8,"field"]]) {
    const c = await open();
    c.send({type:"create",mode,classId:"soldier"});
    await c.until(x=>x.state);
    c.send({type:"bot",fill:true});
    await c.until(x=>x.state.players.length===count);
    if (mode.startsWith("ffa")) c.send({type:"start"});
    await c.until(x=>x.state.started);
    assert.equal(c.state.map,map);
    assert.equal(c.state.players.filter(p=>p.bot).length,count-1);
    assert.equal(new Set(c.state.players.map(p=>p.team)).size,mode.startsWith("ffa")?count:2);
    c.send({type:"leave"});
  }
});

test("Depot lanes and Freight spawn points are clear and separated", () => {
  for (const map of ["depot","freight"]) {
    arena.use(map);
    for (const n of [4,5,6]) {
      const spawns=map==="freight"?arena.spawns:[0,1].flatMap(team=>Array.from({length:n},(_,i)=>arena.spawnPoint(map,team,n,i)));
      assert(spawns.length>=(map==="freight"?16:n*2));
      for (const p of spawns) {
        assert(arena.clear(p.x,p.y,40),JSON.stringify(p));
        for (const q of spawns) if (q!==p) assert(Math.hypot(q.x-p.x,q.y-p.y)>100);
      }
    }
  }
  arena.use("yard");
});

test("Freight takes 25 kills or ten minutes and sends all 16 scoreboard entries", t => {
  const {snapshot,applyDamage}=require("./combat.cjs");
  const {r,tanks}=brawl(Array(16).fill("soldier"));
  r.map="freight";
  resetRound(r,true);
  const [a,b]=tanks;
  let bytes=0;
  for(const p of tanks) p.ws.send=raw=>{bytes+=Buffer.byteLength(raw)};
  for(let i=0;i<6;i++) snapshot(r);
  bytes=0;
  const timings=[];
  for(let i=0;i<25;i++) {
    const start=performance.now();
    snapshot(r);
    timings.push(performance.now()-start);
  }
  const median=timings.sort((a,b)=>a-b)[12];
  t.diagnostic("Static 16-client Freight spawn, median snapshot "+median.toFixed(2)+" ms, "+Math.round(bytes*30/25/16/1000)+" kB/s per client at 30 Hz");
  assert(median<4,"Median snapshot took "+median+" ms");
  a.ws.send=raw=>{a.state=JSON.parse(raw)};
  snapshot(r);
  assert.equal(a.state.players.length,16);
  assert(a.state.players.some(p=>p.hidden && p.x===undefined));
  const now=r.startsAt+480001;
  tick(r,now);
  assert.equal(r.phase,"fight");
  a.kills=24;
  applyDamage(r,b,9999,b.x,b.y,false,{by:a,now});
  assert.equal(r.phase,"finished");
  assert.equal(a.kills,25);
  resetRound(r,true);
  tick(r,r.startsAt+600001);
  assert.equal(r.phase,"finished");
});

test("large room snapshots restore public defaults without revealing hidden positions", () => {
  const Kit = require("./loadouts.js"), { snapshot } = require("./combat.cjs");
  const {r,tanks} = brawl(Kit.tankIds.slice(0,16));
  const packets = new Map();
  for (const p of tanks) p.ws.send = raw => packets.set(p,JSON.parse(raw).players.find(q=>q.id===p.id));
  snapshot(r);
  const original = new Map(packets);
  r.map="freight";
  snapshot(r);
  for (const p of tanks) assert.deepEqual(Kit.expandPilot(packets.get(p)),original.get(p));
  const hidden = {id:"out",hidden:true,kills:2,matchStats:original.get(tanks[0]).matchStats};
  assert.deepEqual(Kit.expandPilot(Kit.packPilot(hidden)),hidden);
});

test("pilot paints persist across restarts, reject forged grants and stay private", async t => {
  const env = leagueFiles(t), first = await liveHost(t,env);
  const client = await first.open();
  const identify = {type:"identify",secret:"d".repeat(32)};
  client.send(identify);
  client.send({type:"equipPaint",paint:"frost"});
  await client.until(c => c.accountStatus?.detail.includes("Sign in"));
  client.send({type:"accountCreate",name:"FrostPilot",supporter:true,ownedPaints:["brass"]});
  await client.until(c => c.contacts?.account);
  assert.deepEqual(client.contacts.ownedPaints,["factory","frost"]);
  assert.equal(client.contacts.supporter,false);
  client.send({type:"equipPaint",paint:"brass",supporter:true});
  await client.until(c => c.accountStatus?.detail.includes("collection"));
  client.send({type:"equipPaint",paint:"frost"});
  await client.until(c => c.contacts.paint === "frost");
  const second = await liveHost(t,env), restored = await second.open();
  restored.send(identify);
  await restored.until(c => c.contacts?.paint === "frost");
  restored.send({type:"create",mode:"6v6",paint:"brass",supporter:true});
  await restored.until(c => c.joined);
  restored.send({type:"equipPaint",paint:"factory"});
  await restored.until(c => c.accountStatus?.detail.includes("hangar"));
  const observer = await second.join(restored.joined.code);
  await observer.until(c => c.state?.players.length === 2);
  const row = observer.state.players.find(p => p.id === restored.joined.id);
  assert.equal(row.paint,"frost");
  assert(!row.supporter && !row.ownedPaints && !row.verifier);
  assert(!observer.state.players.find(p => p.id === observer.joined.id).paint);
});

test("saved supporter and owned finishes are validated before public display", async t => {
  const env = leagueFiles(t), secret = "e".repeat(32);
  const verifier = require("node:crypto").createHash("sha256").update(secret).digest("hex");
  require("node:fs").writeFileSync(env.TREADLINE_FRIENDS_FILE,JSON.stringify([{
    id:verifier.slice(0,12),verifier,account:"GoldPilot",supporter:true,
    ownedPaints:["brass","brass","unknown"],paint:"unknown",friends:[],requests:[],
  }]));
  const host = await liveHost(t,env), a = await host.open();
  a.send({type:"identify",secret});
  await a.until(c => c.contacts?.supporter);
  assert.equal(a.contacts.paint,"factory");
  assert.deepEqual(a.contacts.ownedPaints,["factory","frost","brass"]);
  a.send({type:"equipPaint",paint:"brass"});
  await a.until(c => c.contacts.paint === "brass");
  a.send({type:"create",mode:"ffa16"});
  await a.until(c => c.joined);
  a.send({type:"bot",add:true});
  a.send({type:"start"});
  await a.until(c => c.state?.started);
  const [pilot, bot] = a.state.players;
  assert.equal(pilot.paint,"brass");
  assert.equal(pilot.supporter,true);
  assert(!bot.supporter && !bot.paint);
  assert(!JSON.stringify(a.state).includes("ownedPaints"));
});

function leagueFiles(t) {
  const fs = require("node:fs"), path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"tl-league-"));
  t.after(() => fs.rmSync(dir,{recursive:true,force:true}));
  return {TREADLINE_FRIENDS_FILE:path.join(dir,"pilots.json"),TREADLINE_RATINGS_FILE:path.join(dir,"ratings.json")};
}
test("Elo is team based, counts bots at 1000 and keeps fifty unique matches", t => {
  const {delta,open} = require("./ratings.cjs");
  assert.equal(delta(1000,1000,true),16);
  assert.equal(delta(1000,1000,false),-16);
  assert.equal(delta(1400,1000,true),3);
  const file = leagueFiles(t).TREADLINE_RATINGS_FILE;
  const store = open(file);
  const {a,b,r} = duel("tracker","tesla");
  a.pilotId="alpha";
  b.pilotId="beta";
  Object.assign(r,{ranked:true,phase:"finished",winner:1,teamSize:2,map:"yard"});
  for(const team of [0,1]) {
    const bot=makePlayer(null,"scout",team);
    bot.bot=true;
    r.players.set(bot.id,bot);
  }
  for(let i=0;i<54;i++) {
    r.settled=false;
    a.matchStats.dealt=i;
    store.settle(r,"victory");
    store.settle(r,"victory");
    if (!i) assert.equal(store.profile("alpha").elo,984);
  }
  const fresh = open(file);
  const left=fresh.profile("alpha"), right=fresh.profile("beta");
  assert.equal(left.elo+right.elo,2000);
  assert.equal(left.history.length,50);
  assert.equal(left.history[49].damage,4);
  assert.deepEqual(left.history[0].opponents,["tesla","scout"]);
  assert.equal(left.history[0].id,right.history[0].id);
});

test("ranked queue requires accounts, survives reconnects, refuses spectators and leaves early exits unrated", {timeout:20000}, async t => {
  const env = leagueFiles(t);
  const host = await liveHost(t,env);
  const guest=await host.open();
  const queue={type:"queueRanked",teamSize:1};
  guest.send(queue);
  await guest.until(c=>c.error?.detail.includes("Sign in"));
  const keys=["a".repeat(32),"b".repeat(32)];
  async function login(h,i,create=false) {
    const c=await h.open();
    c.send({type:"identify",secret:keys[i]});
    if(create)c.send({type:"accountCreate",name:"League"+i});
    await c.until(x=>x.rating?.profile);
    return c;
  }
  let a=await login(host,0,true), b=await login(host,1,true);
  for (let i=0;i<3;i++) {
    for(const c of [a,b]) {
      c.joined=null;
      c.state=null;
      c.rating=null;
      c.send(queue);
      await c.until(x=>x.joined);
      c.send({type:"selectTank",classId:c===a?"soldier":"tracker"});
    }
    await a.until(x=>x.state?.started);
    assert.equal(a.joined.code,b.joined.code);
    assert(a.state.ranked);
    if(!i) {
      // Nobody can watch a ranked match, even with its code.
      guest.send({type:"watch",code:a.joined.code});
      await guest.until(c=>c.error?.detail.includes("can't be watched"));
      const {code,token}=a.joined;
      a.ws.close();
      await once(a.ws,"close");
      a=await login(host,0);
      a.send({type:"resume",code,token});
      await a.until(x=>x.state?.started);
      a.rating=null;
    }
    // Leaving or resigning before anyone wins a round rates nobody.
    if(i===1) b.send({type:"leave"});
    else a.send({type:"vote",kind:"resign"});
    for(const c of [a,b]) {
      if (c===b && i===1) continue;
      await c.until(x=>x.rating?.detail?.includes("unrated"));
      assert.equal(c.rating.profile.history.length,0);
      assert.equal(c.rating.profile.elo,1000);
      c.send({type:"leave"});
    }
  }
});

test("ranked 2v2 reserves one seat per pilot and leaves a bot-filled match unrated", {timeout:15000}, async t => {
  const {open}=await liveHost(t,leagueFiles(t));
  const a=await open(), twin=await open(), visitor=await open();
  const key="c".repeat(32);
  const queue={type:"queueRanked",teamSize:2};
  a.send({type:"identify",secret:key});
  a.send({type:"accountCreate",name:"DuoPilot"});
  a.send(queue);
  await a.until(x=>x.joined);
  twin.send({type:"identify",secret:key});
  twin.send(queue);
  await twin.until(x=>x.error?.detail.includes("already"));
  visitor.send({type:"join",code:a.joined.code});
  await visitor.until(x=>x.error?.detail.includes("ranked"));
  a.send({type:"bot",fill:true,level:"easy"});
  a.send({type:"selectTank",classId:"scout"});
  await a.until(x=>x.state?.started);
  assert.equal(a.state.botLevel,"hard");
  assert.equal(a.state.players.filter(p=>p.bot).length,3);
  a.rating=null;
  a.send({type:"leave"});
  await a.until(c=>c.rating?.detail?.includes("bots"));
  assert.equal(a.rating.profile.elo,1000);
  assert.equal(a.rating.profile.history.length,0);
});

test("ranked results need a decided round, no bots and fresh opponents", t => {
  const Ratings=require("./ratings.cjs");
  const store=Ratings.open(leagueFiles(t).TREADLINE_RATINGS_FILE);
  const {r,a,b}=duel("soldier","scout");
  a.pilotId="main";
  b.pilotId="alt";
  Object.assign(r,{ranked:true,live:true,phase:"fight",winTarget:5,map:"yard",teamSize:1});
  // A leave before anyone has won a round is marked unrated.
  Ratings.markEarlyExit(r);
  assert.match(store.unrated(r),/before the first round/);
  delete r.unrated;
  a.wins=1;
  Ratings.markEarlyExit(r);
  assert.equal(store.unrated(r),"");
  // The same pilots can only be rated a few times a day.
  Object.assign(r,{phase:"finished",winner:0});
  for (let i=0;i<Ratings.repeatLimit;i++) {
    r.settled=false;
    assert.equal(store.unrated(r),"");
    store.settle(r,"victory");
  }
  assert.match(store.unrated(r),/these pilots/);
  assert.match(store.unrated(r,Date.now()+25*3600e3),/^$/);
  // Any bot in the room makes it unrated.
  const bot=makePlayer(null,"scout",1);
  bot.bot=true;
  r.players.set(bot.id,bot);
  assert.match(store.unrated(r,Date.now()+25*3600e3),/bots/);
});

test("a hidden tank's abilities aren't sent to players who can't see it", () => {
  const { a, b, r, use } = duel("scout", "soldier");
  const seen = [];
  b.ws = { readyState: 1, bufferedAmount: 0, send: (msg) => seen.push(JSON.parse(msg)) };
  a.ws = { readyState: 1, bufferedAmount: 0, send: () => {} };
  use(a, "blink");
  assert(seen.some((m) => m.type === "ability" && m.name === "blink"));
  seen.length = 0;
  // Far out of sight, a cast reaches the caster but not the opponent.
  a.x = b.x + 2500;
  a.cooldowns = {};
  use(a, "blink", 1000);
  assert(!seen.some((m) => m.type === "ability"));
});

test("damage on a tank goes only to players who can see it, and the attacker always hears the hit", () => {
  const { applyDamage } = require("./combat.cjs");
  const { r, us, them, start } = teams(["soldier"], ["soldier", "soldier"]);
  r.mode = "ffa";
  const [shooter] = us, [target, watcher] = them;
  const heard = new Map();
  for (const p of [shooter, target, watcher]) {
    heard.set(p, []);
    p.ws = { readyState: 1, bufferedAmount: 0, send: (msg) => heard.get(p).push(JSON.parse(msg)) };
  }
  Object.assign(shooter, { x: 2000, y: 2500 });
  Object.assign(target, { x: 2200, y: 2500 });
  // Close by, the watcher sees the hit tank and its damage.
  Object.assign(watcher, { x: 2100, y: 2400 });
  applyDamage(r, target, 5, target.x, target.y, false, { by: shooter, pierce: true, now: start });
  assert(heard.get(watcher).some((m) => m.type === "damage" && m.id === target.id));
  for (const list of heard.values()) list.length = 0;
  // Far off screen, the watcher hears nothing, so no position leaks.
  Object.assign(watcher, { x: 2200 + 2500, y: 2500 });
  applyDamage(r, target, 5, target.x, target.y, false, { by: shooter, pierce: true, now: start + 10 });
  assert(!heard.get(watcher).some((m) => m.type === "damage"));
  assert(heard.get(shooter).some((m) => m.type === "damage" && m.confirmed));
  assert(heard.get(target).some((m) => m.type === "damage" && m.id === target.id));
});

test("a refused buy gets a reply with the reason", () => {
  const { r, a } = duel();
  const sent = [];
  a.ws = { readyState: 1, bufferedAmount: 0, send: (msg) => sent.push(JSON.parse(msg)) };
  r.phase = "buy";
  a.credits = 0;
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round });
  assert.deepEqual(sent.at(-1), { type: "buyDenied", item: "fortress", reason: "Not enough credits." });
  a.credits = 99;
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round + 1 });
  assert.equal(sent.at(-1).type, "buyDenied");
  assert.match(sent.at(-1).reason, /closed/);
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round });
  assert.equal(sent.at(-1).type, "purchased");
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round });
  assert.deepEqual(sent.at(-1), { type: "buyDenied", item: "fortress", reason: "Equipped" });
  // Other shop messages and bad items still get no reply.
  const count = sent.length;
  shopAction(r, a, { type: "buy", item: "nope", round: r.round });
  shopAction(r, a, { type: "ready", round: r.round + 1 });
  assert.equal(sent.length, count);
});

test("a lone lobby closes after its time runs out and each network holds a few open rooms", {timeout:15000}, async t => {
  const {open}=await liveHost(t,{TREADLINE_LOBBY_MINUTES:"0.02",TREADLINE_LOBBIES_PER_ADDRESS:"2"});
  const a=await open(), b=await open(), c=await open();
  a.send({type:"create",mode:"duel"});
  b.send({type:"create",mode:"duel"});
  await a.until(x=>x.joined);
  await b.until(x=>x.joined);
  c.send({type:"create",mode:"duel"});
  await c.until(x=>x.error?.detail.includes("Too many open rooms"));
  await a.until(x=>x.error?.roomClosed);
  assert.match(a.error.detail,/without a match/);
  await b.until(x=>x.error?.roomClosed);
  // The pilot can start again right away.
  a.joined=null;
  a.send({type:"create",mode:"duel"});
  await a.until(x=>x.joined);
});

test("a winning hit settles ranked play before disconnect, once and privately", t => {
  const {applyDamage,snapshot,checkRound}=require("./combat.cjs");
  const ratings=require("./ratings.cjs").open(leagueFiles(t).TREADLINE_RATINGS_FILE);
  const {r,a,b,start}=duel("soldier","scout");
  Object.assign(r,{ranked:true,live:true,winTarget:1,map:"yard",teamSize:1,onVictory:ratings.settle});
  a.pilotId="winner";
  b.pilotId="loser";
  applyDamage(r,b,9999,b.x,b.y,false,{by:a,now:start});
  assert(r.settled);
  checkRound(r);
  assert.equal(ratings.profile(a.pilotId).history.length,1);
  assert.equal(ratings.profile(a.pilotId).history[0].damage,b.maxHp);
  const capture=()=>({readyState:1,bufferedAmount:0,send(data){this.last=JSON.parse(data)}});
  a.ws=capture(); b.ws=capture();
  a.rankResult={elo:1016,delta:16};
  r.spectators=[{follow:a.id,ws:capture()}];
  snapshot(r);
  assert.equal(a.ws.last.rankResult.elo,1016);
  assert(!b.ws.last.rankResult && !r.spectators[0].ws.last.rankResult);
});

test("host upload slots span rooms, cover spectators and never displace a bot on rejection", async t => {
  const {open} = await liveHost(t, {TREADLINE_UPLOAD_MBPS:"3.9"});
  const a = await open(), b = await open(), viewer = await open(), guest = await open();
  a.send({type:"create",mode:"ffa16"});
  await a.until(c => c.state?.lobby);
  assert.deepEqual(a.state.lobby, {limit:3,free:2,reconnecting:[]});
  const code = a.joined.code;
  a.send({type:"bot",fill:true});
  await a.until(c => c.state.players.length === 16);
  assert.equal(a.state.lobby.free,2);
  b.send({type:"create",mode:"6v6"});
  await b.until(c => c.state?.lobby.free === 1);
  viewer.send({type:"watch",code});
  await viewer.until(c => c.state?.lobby.free === 0);
  for (const type of ["join","watch","create"]) {
    guest.error = null;
    guest.send({type,code,mode:"duel"});
    await guest.until(c => c.error?.detail.includes("upload limit"));
    assert(!guest.joined);
  }
  viewer.send({type:"leave"});
  await a.until(c => c.state.lobby.free === 1 && !c.state.spectators);
  assert.equal(a.state.players.filter(p => p.bot).length,15);
  guest.send({type:"join",code});
  await guest.until(c => c.state?.lobby.free === 0);
  assert.equal(guest.state.players.filter(p => p.bot).length,14);
  a.send({type:"start"});
  await guest.until(c => c.state.started);
  assert.equal(guest.state.lobby,undefined);
  viewer.error = null;
  viewer.send({type:"join",code});
  await viewer.until(c => c.error?.detail.includes("upload limit"));
  b.send({type:"leave"});
  // Synchronize with the server after leaving the other room.
  b.send({type:"ping",sent:123});
  await b.until(c => c.pong?.sent === 123);
  viewer.send({type:"join",code});
  await viewer.until(c => c.state?.started);
  assert.equal(viewer.state.players.filter(p => p.bot).length,13);
});

test("ranked seats survive a full upload budget and report a pending reconnect", async t => {
  const {open} = await liveHost(t, {...leagueFiles(t), TREADLINE_UPLOAD_MBPS:"2"});
  const a = await open(), b = await open(), extra = await open();
  for (const [client,letter] of [[a,"a"],[b,"b"],[extra,"c"]]) {
    client.send({type:"identify",secret:letter.repeat(32)});
    client.send({type:"accountCreate",name:"Pilot_"+letter});
    client.send({type:"queueRanked",teamSize:1});
    await client.until(c => c.joined || c.error);
  }
  assert(a.joined.ranked && b.joined.ranked);
  assert.equal(a.joined.code,b.joined.code);
  assert.match(extra.error.detail,/upload limit/);
  a.send({type:"selectTank",classId:"scout"});
  b.ws.terminate();
  await a.until(c => c.state?.lobby?.reconnecting.includes(b.joined.id));
  assert.equal(a.state.lobby.free,0);
  const returning = await open();
  returning.send({type:"identify",secret:"b".repeat(32)});
  returning.send({type:"resume",code:b.joined.code,token:b.joined.token});
  await returning.until(c => c.joined?.ranked && c.state?.lobby);
  assert.equal(returning.joined.id,b.joined.id);
  assert.deepEqual(returning.state.lobby.reconnecting,[]);
  returning.send({type:"selectTank",classId:"soldier"});
  await a.until(c => c.state.started);
  assert(!a.state.lobby);
});

test("spectators regain a view when the pilot or bot they follow leaves Depot", async t => {
  const {open,join} = await liveHost(t,{TREADLINE_UPLOAD_MBPS:"invalid"});
  const a = await open(), viewer = await open();
  a.send({type:"create",mode:"6v6"});
  await a.until(c => c.state);
  assert.equal(a.state.lobby.limit,16);
  const code = a.joined.code;
  const b = await join(code);
  viewer.send({type:"watch",code});
  await viewer.until(c => c.state?.spectating.follow === a.joined.id);
  a.send({type:"leave"});
  await viewer.until(c => c.state.spectating.follow === b.joined.id);
  b.send({type:"bot",add:true});
  await viewer.until(c => c.state.players.length === 2);
  viewer.send({type:"follow",step:1});
  await viewer.until(c => c.state.spectating.follow !== b.joined.id);
  b.send({type:"bot",remove:viewer.state.spectating.follow});
  await viewer.until(c => c.state.players.length === 1 && c.state.spectating.follow === b.joined.id);
  b.send({type:"leave"});
  await viewer.until(c => c.error?.roomClosed);
  viewer.send({type:"create",mode:"ffa16"});
  await viewer.until(c => c.joined && !c.joined.spectator && c.state?.map === "freight");
});

test("orbital wide view is optional, reversible, frame-rate independent and respects reduced motion", async () => {
  const {orbitalScale} = await import("./orbital-camera.js");
  assert.equal(orbitalScale(1,false,16,false),1);
  const halfway = orbitalScale(1,true,80,false);
  assert(halfway < 1 && halfway > 0.8);
  assert(Math.abs(orbitalScale(halfway,true,80,false)-orbitalScale(1,true,160,false)) < 1e-10);
  assert(orbitalScale(halfway,false,16,false)>halfway);
  assert.equal(orbitalScale(1,true,0,true),0.8);
  assert.equal(orbitalScale(0.8,false,0,true),1);
});

test("F3 distinguishes zero ping from an unanswered or stale probe", async () => {
  const {pingLabel} = await import("./network-clock.js");
  assert.equal(pingLabel(null,50),"Measuring ping…");
  assert.equal(pingLabel({ms:0,at:10},10),"Ping 0 ms");
  assert.equal(pingLabel({ms:63,at:100},4600),"Ping 63 ms");
  assert.equal(pingLabel({ms:63,at:100},4601),"Ping delayed");
});

test("tank page shows live Bouncing Round values only for Tracker", () => {
  const node = () => ({dataset:{}, append(){}, add(){}, replaceChildren(){},
    addEventListener(type,fn){this.change=fn;}});
  const elements = {};
  const document = {createElement:node, getElementById:id=>elements[id] ||= node()};
  const source = require("node:fs").readFileSync(require.resolve("./tanks.js"),"utf8");
  require("node:vm").runInNewContext(source, {
    document, DuelKit:require("./loadouts.js"), Option:class {}, location:{hash:"#tracker"},
    history:{replaceState(){}}, fetch:()=>new Promise(()=>{}),
  });
  assert.equal(elements.bankShot.hidden,false);
  assert.match(elements.bankStats.textContent,/60% speed.*\+25% damage.*2s.*8s/);
  elements.tank.value = "soldier";
  elements.tank.change();
  assert.equal(elements.bankShot.hidden,true);
});

test("lookalike guest names can't pose as accounts and friend requests are capped", t => {
  const fs = require("node:fs"), path = require("node:path");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pilot-test-"));
  const prior = process.env.TREADLINE_FRIENDS_FILE;
  process.env.TREADLINE_FRIENDS_FILE = path.join(dir, "friends.json");
  const mod = require.resolve("./contacts.cjs"), old = require.cache[mod];
  delete require.cache[mod];
  const accounts = require(mod);
  t.after(() => {
    if (prior == null) delete process.env.TREADLINE_FRIENDS_FILE;
    else process.env.TREADLINE_FRIENDS_FILE = prior;
    if (old) require.cache[mod] = old;
    else delete require.cache[mod];
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const socket = (address = "198.51.100.1") => ({ readyState: 1, address, send(raw) {
    this.last = JSON.parse(raw);
    if (this.last.type === "socialStatus") this.status = this.last.detail;
  } });
  const owner = socket();
  accounts.handle(owner, { type: "identify", secret: "ef".repeat(16) });
  accounts.handle(owner, { type: "accountCreate", name: "Treadmod57" });
  for (const fake of ["Trеadmod57", "TREADM0D57", "Treadmod57 ", "Tréadmod57"])
    assert.notEqual(accounts.callsign(socket(), fake), fake, fake);
  assert.equal(accounts.callsign(socket(), "Treadmid"), "Treadmid");
  const twin = socket();
  accounts.handle(twin, { type: "identify", secret: "aa".repeat(16) });
  accounts.handle(twin, { type: "accountCreate", name: "TreadmodS7" });
  assert.match(twin.last.detail, /taken/);
  // One network can only send a few requests in a short time.
  const sent = [];
  for (let i = 0; i < 14; i++) {
    const spammer = socket("203.0.113.9");
    accounts.handle(spammer, { type: "identify", secret: (i + 10).toString(16).padStart(2, "0").repeat(16) });
    accounts.handle(spammer, { type: "friendRequest", id: owner.contact.id });
    sent.push(spammer.status);
  }
  assert.equal(sent.filter((d) => /sent/.test(d)).length, 10);
  assert.match(sent.at(-1), /Too many friend requests/);
  assert.equal(owner.contact.requests.size, 10);
});

test("hidden duel opponents send no cooldowns, motion or credits", () => {
  const { snapshot } = require("./combat.cjs");
  const { a, b, r, start } = duel("scout", "soldier");
  const seen = [];
  b.ws = { readyState: 1, bufferedAmount: 0, send: (msg) => seen.push(JSON.parse(msg)) };
  a.x = b.x + 2500;
  a.cooldowns = { blink: start + 5000 };
  snapshot(r, start + 1000);
  const row = seen.at(-1).players.find((p) => p.id === a.id);
  assert(row.hidden);
  assert.equal(row.x, null);
  for (const key of ["cooldowns", "pace", "barrel", "credits"]) assert.equal(row[key], undefined, key);
  assert(Number.isFinite(row.hp));
});

test("wrong room codes are limited per address", { timeout: 15000 }, async t => {
  const { open } = await liveHost(t, { TREADLINE_CODE_MISSES: "3" });
  const host = await open(), scanner = await open();
  host.send({ type: "create", mode: "duel" });
  await host.until((c) => c.joined);
  for (const code of ["ZZZ2", "ZZZ3", "ZZZ4"]) {
    scanner.error = null;
    scanner.send({ type: "watch", code });
    await scanner.until((c) => c.error?.detail.includes("not found"));
  }
  scanner.error = null;
  // Once over the limit even a real code is refused.
  scanner.send({ type: "watch", code: host.joined.code });
  await scanner.until((c) => c.error?.detail.includes("Too many wrong room codes"));
  scanner.error = null;
  scanner.send({ type: "join", code: host.joined.code });
  await scanner.until((c) => c.error?.detail.includes("Too many wrong room codes"));
});

test("Relay Hunt bots hunt the relay drones when no enemy is in sight", () => {
  const Bots = require("./bots.cjs"),
    real = Date.now;
  let clock = real();
  Date.now = () => clock;
  try {
    const a = makePlayer(null, "soldier", 0),
      b = makePlayer(null, "gunner", 1);
    a.bot = b.bot = true;
    const r = { started: true, live: true, mode: "relay", players: new Map([[a.id, a], [b.id, b]]) };
    resetRound(r, true);
    r.startsAt = 0;
    // The enemy sits far away and out of the fight, so only drones remain.
    b.alive = false;
    const startCredits = a.credits;
    for (let i = 0; i < 60 * 40 && r.drones.length; i++) {
      clock += 1000 / 60;
      Bots.step(r, clock);
      tick(r, clock);
    }
    assert.equal(r.drones.length, 0, "bot cleared the relay drones");
    assert.ok(a.credits > startCredits);
  } finally {
    Date.now = real;
  }
});

test("Field Shield carries partial match costs and resets stripes at each tier", async () => {
  const { progress, fieldShield } = await import("./mastery.js");
  let cost = 0;
  for (let rank = 1; rank <= 30; rank++) {
    const games = Math.ceil(cost / 5);
    assert.equal(progress(games).rank, rank);
    if (games) assert.equal(progress(games - 1).rank, rank - 1);
    assert.equal(fieldShield(rank).paths.length, (rank - 1) % 5);
    cost += rank + 4;
  }
  assert.equal(fieldShield(progress(6).rank).label, "Bronze 5");
  assert.equal(fieldShield(progress(7).rank).label, "Silver 6");
  assert.equal(fieldShield(progress(111).rank).label, "Topaz 30");
  assert.equal(progress(10000).rank, 30);
});

test("mastery counts only completed matches and credits the most played tank once", () => {
  const {trackMastery, finishMastery} = require("./contacts.cjs");
  const ws = {readyState:1,send(){}};
  ws.contact = {socket:ws};
  const p = {alive:true,ws,classId:"scout"};
  const r = {phase:"fight",started:true,startsAt:100,players:new Map([[1,p]])};
  trackMastery(r,0);
  for (const key of ["training","held"]) {
    r[key] = true;
    trackMastery(r,101);
    r[key] = false;
  }
  for (const key of ["mule","bot","rider"]) {
    p[key] = true;
    trackMastery(r,101);
    p[key] = false;
  }
  p.classId = "soldier";
  trackMastery(r,102);
  trackMastery(r,103);
  p.classId = "scout";
  trackMastery(r,104);
  r.phase = "buy";
  finishMastery(r);
  assert.equal(ws.contact.mastery, undefined);
  r.phase = "finished";
  finishMastery(r);
  finishMastery(r);
  assert.deepEqual(ws.contact.mastery,{soldier:1});
  r.phase = "fight";
  trackMastery(r,105);
  r.control = {stage:"result"};
  finishMastery(r);
  assert.deepEqual(ws.contact.mastery,{soldier:1,scout:1});
});

test("local movement fills 120 Hz frames without extrapolating or smoothing teleports", async () => {
  const { stepRemainder } = await import("./network-clock.js");
  for (let frame = 0; frame < 120; frame++) {
    const tick = 1 + Math.floor(frame / 2);
    const debt = (frame % 2) * 1000 / 120;
    assert.equal(tick * 4 - 4 * stepRemainder(debt, 4, 0), frame * 2);
  }
  assert.equal(stepRemainder(0, 100, 0), 0);
  assert.equal(stepRemainder(25, 4, 0), 0);
});

test("repeated deep delivery gaps get bounded extra playback time and recover", async () => {
  const { networkClock } = await import("./network-clock.js");
  const clock = networkClock();
  let i = 0, arrival = 0, previous = -Infinity;
  for (let frame = 0; frame < 1800; frame++) {
    const now = frame * 1000 / 120;
    while (true) {
      const stamp = i * 1000 / 30;
      const next = Math.max(arrival, stamp + (i < 300 && i % 12 === 6 ? 70 : 0));
      if (next > now) break;
      clock.sample(next, stamp);
      arrival = next;
      i++;
    }
    const t = clock.drawTime(now);
    assert(t >= previous && t <= (i - 1) * 1000 / 30);
    if (i <= 30) assert(clock.delay <= 85);
    if (frame >= 240 && frame < 1200) assert(t > previous);
    assert(clock.delay <= 115);
    previous = t;
  }
  assert(clock.delay < 36);
});

test("opening camera reaches the original combat range on desktop and touch", async () => {
  const { deploymentZoom } = await import("./orbital-camera.js");
  for (const base of [1, 0.609375, 0.5]) {
    const wide = deploymentZoom(base, 0.3, 3000, false);
    const halfway = deploymentZoom(base, 0.3, 500, false);
    assert(wide < halfway && halfway < base);
    assert.equal(deploymentZoom(base, 0.3, 0, false), base);
    assert.equal(deploymentZoom(base, 0.3, -120, false), base);
    assert.equal(deploymentZoom(base, 0.3, 800, true), base);
    assert.equal(deploymentZoom(base, base, 800, false), base);
  }
});

test("desktop camera restores 1x after countdown and resize without changing touch", async () => {
  const { combatZoom, deploymentZoom } = await import("./orbital-camera.js");
  for (const [w, h] of [[2560, 1440], [1920, 1080], [3440, 1440], [1280, 1024], [1024, 640]]) {
    const base = combatZoom(w, h, false);
    const zoom = deploymentZoom(base, 0.6, -1, false);
    assert.equal(zoom, base);
    assert.equal(zoom, 1);
    assert.equal(deploymentZoom(base, 0.6, 0, false), 1);
  }
  assert.equal(combatZoom(1024, 640, false), 1);
  assert.equal(combatZoom(844, 390, true), 390 / 640);
  assert.equal(combatZoom(2560, 1440, true), 1);
});

test("held steering recovers after focus returns without repeating burst actions", async () => {
  const { acceptKey } = await import("./steering-keys.js");
  for (const slot of ["up", "down", "left", "right"]) {
    assert.equal(acceptKey(slot, true, false), false);
    assert.equal(acceptKey(slot, true, true), true);
  }
  for (const slot of ["secondary", "fire", "dash", "mode", "autofire"]) {
    assert.equal(acceptKey(slot, true, true), false);
    assert.equal(acceptKey(slot, false, true), true);
  }
});

test("Mountaineer mode key launches a single icicle while Ice³ is active", async () => {
  const { mountaineerKey, acceptKey } = await import("./steering-keys.js");
  const pilot = { iceUntil: 6000, icicles: 3 };
  assert.equal(mountaineerKey("mode", pilot, 1), "icicle");
  assert.equal(mountaineerKey("secondary", pilot, 1), null);
  assert.equal(mountaineerKey("fire", pilot, 1), "fire");
  assert.equal(acceptKey("mode", true, true), false);
  assert.equal(mountaineerKey("mode", pilot, 6000), "mode");
  assert.equal(mountaineerKey("mode", { ...pilot, icicles: 0 }, 1), "mode");
});

test("UI sounds play one at a time, and a general sound yields to a specific one", async () => {
  globalThis.addEventListener ??= () => {};
  const { cutsLast, UI_RANK } = await import("./sound.js");
  const at = (name, when) => ({ rank: UI_RANK[name], at: when });
  // Nothing playing: anything starts.
  assert(cutsLast(UI_RANK.hover, null, 0));
  // A newer sound of the same or higher rank cuts the old one at once.
  assert(cutsLast(UI_RANK.open, at("menu", 1000), 1001));
  assert(cutsLast(UI_RANK.menu, at("menu", 1000), 1001));
  assert(cutsLast(UI_RANK.failure, at("open", 1000), 1001));
  // A press right after the open it caused stays quiet; later it cuts.
  assert(!cutsLast(UI_RANK.menu, at("open", 1000), 1010));
  assert(cutsLast(UI_RANK.menu, at("open", 1000), 1100));
  // Hover never talks over a press, a success or a failure that just started.
  assert(!cutsLast(UI_RANK.hover, at("success", 1000), 1200));
  assert(cutsLast(UI_RANK.hover, at("success", 1000), 1300));
  for (const name of ["hover", "menu", "open", "close", "success", "failure"]) assert(name in UI_RANK, name);
});

test("selection sounds follow the volume setting alone, and the volume preview is not a kill", () => {
  const fs = require("node:fs"), path = require("node:path");
  const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
  assert.doesNotMatch(read("selection.js"), /cueSound|menuSound === "on"/);
  assert.doesNotMatch(read("index.html"), /id="sound"/);
  assert.doesNotMatch(read("settings.js"), /volume"\)\.onchange = \(\) => play\("kill"\)/);
  const sound = read("sound.js");
  for (const name of ["hover", "open", "close", "failure"]) assert.match(sound, new RegExp("sounds\\." + name + " ="), name);
  // Every sound, UI or not, checks the volume before it plays.
  assert.match(sound, /export function play\(name\) \{\n  if \(!volume/);
  assert.match(sound, /export function purchaseSound\(price\) \{\n  if \(!volume/);
});

test("a nearby death pulses the screen edge without moving the camera", async () => {
  const { deathPulse, DEATH_PULSE_MS, DEATH_PULSE_RANGE } = await import("./renderers/effects.js");
  const me = { id: "me", x: 0, y: 0 },
    near = { type: "death", id: "foe", x: 100, y: 0, start: 1000 };
  assert(deathPulse([near], me, 1000) > 0);
  assert(deathPulse([near], me, 1000) > deathPulse([{ ...near, x: 400 }], me, 1000));
  assert.equal(deathPulse([near], me, 1000 + DEATH_PULSE_MS), 0);
  assert.equal(deathPulse([near], me, 999), 0);
  assert.equal(deathPulse([{ ...near, x: DEATH_PULSE_RANGE }], me, 1000), 0);
  // A hidden enemy's death has no position, and your own death has its own card.
  assert.equal(deathPulse([{ type: "death", id: "foe", start: 1000 }], me, 1000), 0);
  assert.equal(deathPulse([{ ...near, id: "me" }], me, 1000), 0);
  assert.equal(deathPulse([{ ...near, type: "damage" }], me, 1000), 0);
  assert.equal(deathPulse([near], null, 1000), 0);
});

test("shared barrel recoil peaks once and returns smoothly at every shot length", async () => {
  const { kick } = await import("./renderers/common.js");
  for (const length of [90, 120, 220, 420]) {
    const sample = fraction => kick({ start: 0 }, fraction * length, length);
    assert.equal(sample(0), 0);
    assert.equal(sample(.15), 1);
    assert.equal(sample(1), 0);
    assert.equal(sample(1.5), 0);
    for (let i = 1; i <= 100; i++) {
      const delta = sample(i / 100) - sample((i - 1) / 100);
      assert(i <= 15 ? delta >= 0 : delta <= 0);
    }
  }
});

test("rocket flames travel consistently across frame rates and survive offscreen culling", async () => {
  const { stepEffects, resetEffects, drawHighEffects } = await import("./renderers/effects.js");
  function sample(interval) {
    resetEffects();
    const scene = { time: 0, events: [], players: [], bullets: [], missiles: [],
      camera: { x: 1000, y: 0 }, viewWidth: 400, viewHeight: 300 };
    stepEffects(scene);
    scene.time = 33;
    scene.missiles.push({ x: 200, y: 100, angle: 0 });
    stepEffects(scene);
    scene.missiles.length = 0;
    while (scene.time < 93) {
      scene.time += interval;
      stepEffects(scene);
    }
    const dots = [];
    const ctx = { save() {}, restore() {}, translate() {}, beginPath() {}, fill() {},
      arc(x) { dots.push(x); } };
    drawHighEffects(ctx, scene);
    assert.equal(dots.length, 0);
    scene.camera.x = 0;
    drawHighEffects(ctx, scene);
    assert.equal(dots.length, 1);
    resetEffects();
    return dots[0];
  }
  const x = sample(60);
  assert(x < 182 && Math.abs(sample(10) - x) < 1e-9);
});

test("Random Item Duel forces 1v1 best of five and deals both seats on the selected map", async t => {
  const { open, join } = await liveHost(t);
  const host = await open();
  host.send({ type: "create", mode: "random", classId: "soldier", winTarget: 100,
    teamSize: 5, map: "badlands" });
  await host.until(c => c.joined);
  const guest = await join(host.joined.code);
  for (const client of [host, guest]) {
    await client.until(c => c.state?.started);
    const { mode, winTarget, teamSize, map, players } = client.state;
    assert.equal(mode, "random");
    assert.equal(winTarget, 3);
    assert.equal(teamSize, 1);
    assert.equal(map, "badlands");
    assert.equal(players.length, 2);
    assert.equal(players.find(p => p.id === client.joined.id).items.length, 2);
  }
});

test("Random Item Duel replaces both items, blocks shopping and resets on rematch", () => {
  const kit = require("./loadouts.js"), { checkRound } = require("./combat.cjs");
  for (const winners of ["AAA", "ABAA", "ABABB"]) {
    const { a, b, r } = duel("flamer", "juggernaut");
    Object.assign(r, { mode: "random", winTarget: 3 });
    resetRound(r, true);
    const submit = (p, type, extra) => shopAction(r, p, { type, round: r.round, ...extra });
    for (const [i, winner] of [...winners].entries()) {
      assert.equal(r.round, i + 1);
      assert.equal(r.phase, "fight");
      for (const p of [a, b]) {
        assert.equal(p.items.length, 2);
        assert.equal(new Set(p.items).size, 2);
        assert.equal(p.hp, kit.health(p));
        for (const id of p.items) {
          assert.equal(kit.store[id][1], [1, 1, 2, 2, 3][i]);
          assert(kit.fits(p.classId, id));
        }
      }
      (winner === "A" ? b : a).alive = false;
      checkRound(r);
      assert.equal(r.phase, i === winners.length - 1 ? "finished" : "buy");
      assert.equal(a.credits + b.credits, 0);
      const previous = a.items;
      const gear = [...previous];
      a.credits = 50;
      const item = ["treads", "drive", "fidelity"].find(id => !kit.restriction(a, id));
      assert(item);
      submit(a, "buy", { item });
      submit(a, "refund", { item: gear[0] });
      submit(a, "tank", { classId: "artillery" });
      assert.equal(a.credits, 50);
      a.credits = 0;
      submit(a, "ready");
      if (r.phase === "buy") {
        submit(a, "edit");
        assert(!a.ready);
        submit(a, "ready");
      } else assert.equal(Math.max(a.wins, b.wins), 3);
      assert.deepEqual(a.items, gear);
      submit(b, "ready");
      assert.notEqual(a.items, previous);
    }
    assert.equal(r.round, 1);
    assert.equal(a.wins + b.wins, 0);
    assert(a.items.every(id => kit.store[id][1] === 1));
  }
});
