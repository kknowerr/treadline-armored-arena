const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { WebSocket } = require("ws");
const { makePlayer, action, tick, primaryDamage } = require("./combat.cjs");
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
  tick(r, b.respawnAt + 1);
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
