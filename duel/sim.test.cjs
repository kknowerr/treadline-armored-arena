const test = require("node:test");
const assert = require("node:assert/strict");
const { options, schedule, trial } = require("./simulate.cjs");
const summarize = require("./summarize-sim.cjs");
const Kit = require("./loadouts.js");
const config = options(["--duels","20","--seed","42"]);

test("balance scheduler mirrors builds and excludes retired tanks", () => {
  const jobs = [...schedule(config)];
  assert.equal(jobs.length,20);
  for (let i=0;i<20;i+=2) {
    const a=jobs[i], b=jobs[i+1];
    assert.deepEqual(a.tanks,b.tanks.slice().reverse());
    assert.deepEqual(a.builds,b.builds.slice().reverse());
    assert.equal(a.seed,b.seed);
    assert.equal(a.buyer,1-b.buyer);
    assert.equal(a.item,b.item);
    assert([a.partner,...a.tanks].every(id => Kit.pickable(id)));
  }
  assert.deepEqual(options(["--include-retired"]).ids,Object.keys(Kit.classes));
  assert.throws(() => options(["--workers","4"]));
  assert.throws(() => options(["--write","--modes","2v2"]));
});
test("paired scoring preserves a negative effect, ties and both sides", () => {
  const rows = [...schedule(config)].map(job => trial(job, (ids,items) =>
    ids.length===4 ? null : items.flat().length ? 1-job.buyer : job.buyer));
  const report = summarize(rows,config);
  for (const t of Object.values(report.tanks)) assert.equal(t.team,50);
  assert.equal(Object.values(report.items).reduce((n,t) => n+t.pairs,0),20);
  for (const t of Object.values(report.items)) assert.equal(t.delta,-100);
});

test("20 seeded trials are identical across worker counts", {skip:process.env.TREADLINE_SIM_TEST !== "1"}, () => {
  const run = n => require("node:child_process").execFileSync(process.execPath,
    [require.resolve("./simulate.cjs"),"--duels","20","--seed","42","--workers",String(n)]);
  assert.deepEqual(run(1),run(3));
});
