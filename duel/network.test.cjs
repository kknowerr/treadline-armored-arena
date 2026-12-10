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
} = require("./combat.cjs");
const { move } = require("./motion.js");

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
  assert.equal(a.credits, 3);
  assert.equal(b.credits, 1);
  shopAction(r, b, { type: "buy", item: "fortress", round: 1 });
  assert.equal(b.items.length, 0);
  shopAction(r, a, { type: "buy", item: "sleeve", round: 1 });
  assert.equal(a.credits, 1);
  shopAction(r, a, { type: "buy", item: "sleeve", round: 1 });
  assert.equal(a.credits, 1);
  for (const p of [a, b]) shopAction(r, p, { type: "ready", round: 1 });
  assert.equal(r.round, 2);
  assert.equal(r.phase, "fight");
  assert.deepEqual(a.items, ["sleeve"]);
  assert.equal(b.life, 2);
  assert.equal(b.hp, 500);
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
      { type: "create", classId: "soldier" },
      "joined",
    );
    const guest = await request(
      b,
      { type: "join", code: host.code, classId: "tesla" },
      "joined",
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
  for (const id of ["flanker", "scout", "gunner"]) {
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
      action(r, p, { type: "charge", life: p.life });
      assert(o.hp < 500);
    }
    if (id === "gunner") {
      assert(p.shieldUntil > Date.now());
      assert.equal(r.fields[0].mode, "station");
    }
    if (id === "flanker") {
      tick(r, Date.now() + 10);
      assert(r.fields.some((f) => f.mode === "oil"));
      assert(p.airUntil > Date.now());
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
  assert.equal(r.drones.length, 2);
  for (const d of r.drones) {
    d.x = a.x + 12;
    d.y = a.y;
  }
  action(r, a, { type: "rocket", life: a.life, angle: 0 });
  tick(r, Date.now());
  assert.equal(a.credits, 2);
  assert.equal(r.drones.length, 0);
  tick(r, Date.now());
  assert.equal(a.credits, 2);
  r.phase = "buy";
  a.credits = 12;
  shopAction(r, a, { type: "buy", item: "fortress", round: r.round });
  for (const p of [a, b]) shopAction(r, p, { type: "ready", round: r.round });
  assert.equal(a.hp, 650);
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
  assert.equal(a.hp, 450);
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
  const now = Date.now();
  const use = (p, type, age, extra = {}) =>
    action(r, p, { type, life: p.life, angle: 0, ...extra }, now + age);
  b.x = a.x + 150;
  use(a, "hammer", 0);
  assert(a.hammerReadied);
  use(a, "hammer", 300);
  tick(r, now + 330);
  assert.equal(b.hp, b.maxHp - 70);
  assert(b.stunnedUntil > now + 1000);
  use(a, "frenzy", 500);
  assert.equal(a.frenzyUntil, now + 4500);
  use(a, "blitz", 520);
  assert.equal(a.blitzStart, now + 1120);
  tick(r, now + 1600);
  assert(a.hammerEmpowered);

  use(b, "mine", 1700);
  assert.equal(r.fields[0].mode, "mine");
  assert.equal(r.fields[0].x, b.x);
  use(b, "volley", 1800);
  for (let i = 0; i < 4; i++) tick(r, now + 2560 + i * 105);
  assert.equal(r.missiles.filter((m) => m.mini).length, 4);

  use(b, "siege", 3500);
  use(b, "rocket", 4000, { range: 100 });
  assert.equal(b.siegeRounds, 4);
  for (let i = 0; i < 4; i++)
    use(b, "rocket", 5000 + i * 650, { angle: Math.PI, range: 150 });
  assert.equal(b.siegeRounds, 0);
  assert.equal(r.fields.filter((f) => f.mode === "orbital").length, 4);
  tick(r, now + 6100);
  assert(a.hp < a.maxHp);
  tick(r, now + 8700);
  assert.equal(b.siegeReadyAt, 0);
  assert(b.cooldowns.siege > now + 8700);
});
