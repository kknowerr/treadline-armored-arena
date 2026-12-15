// Lodestone: polarity marks, Attract, Repel and Polar Flip. Its rounds are
// ordinary shells that carry a colour, in ballistics.cjs.
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const { unseen, openSpot } = require("./motion.js");
const { polarity: POL } = Kit.demo;

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// Grounded: nothing moves the Scrapyard Mule, a Lodestone, or a Juggernaut in Brace or Stampede.
const grounded = (o, now = Date.now()) =>
  !!o.mule || o.classId === "lodestone" || o.braceUntil > now || !!o.stampeding;

// Drives a tank "distance" along "a" in small steps until cover or a tank
// stops it. Returns whether it hit something.
function shove(r, o, a, distance, now = Date.now()) {
  if (grounded(o, now) || o.airUntil > now) return false;
  const steps = Math.ceil(distance / 8),
    others = [...r.players.values()].filter((t) => t.alive && t !== o);
  for (let i = 0; i < steps; i++) {
    const x = o.x + Math.cos(a) * (distance / steps),
      y = o.y + Math.sin(a) * (distance / steps);
    if (!arena.clear(x, y, 30, o.id) || others.some((t) => Math.hypot(t.x - x, t.y - y) < 58)) return true;
    o.x = x;
    o.y = y;
  }
  return false;
}

// Marks this round's target. The colour alternates with every round fired.
function mark(o, by, color, now) {
  o.pol = color;
  o.polBy = by.id;
  o.polUntil = now + POL.time;
}
const marked = (o, p, now, color) => o.alive && o.polBy === p.id && o.polUntil > now && (!color || o.pol === color);
const foes = (r, p) => [...r.players.values()].filter((t) => t.alive && t.team !== p.team);

function travel(o, type, angle, distance, now, caster = false) {
  if (!distance || o.polarMove?.type === "flip") return;
  if (type !== "flip" && (grounded(o, now) || o.airUntil > now)) return;
  o.dashTicks = 0;
  o.polarMove = { type, angle, distance, start: now, x: o.x, y: o.y, caster };
}

// A swap passes over cover like the old teleport. Pulls and pushes sweep
// every step against current cover and hulls, even on a late server tick.
function advance(r, now, emit, hitBy) {
  const landed = [];
  for (const o of r.players.values()) {
    const m = o.polarMove;
    if (!m || !o.alive) continue;
    const next = Kit.polarPoint(m, now);
    if (m.type === "flip") {
      // A curved swap can bow outside the map even with two legal endpoints.
      const { x, y, w, h } = arena.bounds;
      o.x = Math.max(x + 30, Math.min(x + w - 30, next.x));
      o.y = Math.max(y + 30, Math.min(y + h - 30, next.y));
      if (next.done) landed.push(o);
    } else {
      const stopped = grounded(o, now) || o.airUntil > now;
      const distance = m.distance * (next.u - (m.progress || 0));
      m.progress = next.u;
      const blocked = !stopped && shove(r, o, m.angle, distance, now);
      if (blocked && m.type === "attract") r.training?.signal("pullBlocked");
      if (blocked && m.type === "repel") {
        o.stunnedUntil = Math.max(o.stunnedUntil || 0, now + POL.stun);
        emit(r, { type: "slammed", id: o.id, x: o.x, y: o.y });
      }
      if (stopped || blocked || next.done) o.polarMove = null;
    }
  }
  // Place both participants before resolving any secondary marks.
  const casters = [];
  for (const o of landed) {
    if (o.polarMove.caster) casters.push(o);
    o.polarMove = null;
    const others = [...r.players.values()].filter(t => t !== o && t.alive);
    if (!arena.clear(o.x, o.y, 30, o.id) || others.some(t => gap(t, o) < 58))
      Object.assign(o, openSpot(o.x, o.y, others));
  }
  for (const p of casters) {
    attract(r, p, now, emit, hitBy(p));
    repel(r, p, now, emit);
  }
}

function attract(r, p, now, emit, hit) {
  let any = false;
  for (const o of foes(r, p)) {
    if (!marked(o, p, now, "red") || gap(p, o) > (POL.range * Kit.reach(p))) continue;
    o.polUntil = 0;
    any = true;
    const d = gap(p, o);
    travel(o, "attract", Math.atan2(p.y - o.y, p.x - o.x), Math.max(0, Math.min((POL.pull * Kit.reach(p)), d - 70)), now);
    hit(r, o, POL.damage, o.x, o.y);
    emit(r, { type: "attracted", id: o.id, by: p.id, x: o.x, y: o.y });
  }
  return any;
}
function repel(r, p, now, emit) {
  let any = false;
  for (const o of foes(r, p)) {
    if (!marked(o, p, now, "blue") || gap(p, o) > (POL.near * Kit.reach(p))) continue;
    o.polUntil = 0;
    any = true;
    const a = gap(p, o) > 1 ? Math.atan2(o.y - p.y, o.x - p.x) : p.angle;
    travel(o, "repel", a, (POL.push * Kit.reach(p)), now);
    require("./ability-items.cjs").contact(p, o, now);
    o.repelSlowUntil = now + (POL.slowTime * Kit.duration(p));
    emit(r, { type: "repelled", id: o.id, by: p.id, x: o.x, y: o.y });
  }
  return any;
}

const canFlip = (o, p, now, r) =>
  o && o.team !== p.team && marked(o, p, now) && gap(p, o) <= (POL.flip * Kit.reach(p)) && !unseen(o, p, r.fields, now);

function use(r, p, { type }, now) {
  if (p.polarMove || p.polarCast || (p.cooldowns[type] || 0) > now) return;
  let target;
  if (type === "flip") {
    // Lock the aimed tank, then check it again at release.
    const aim = (o) => off(Math.atan2(o.y - p.y, o.x - p.x), p.angle);
    target = foes(r, p).filter(o => canFlip(o, p, now, r)).sort((a,b) => aim(a) - aim(b))[0];
    if (!target) return;
  } else {
    if (type !== "attract" && type !== "repel") return;
    const pull = type === "attract";
    if (!foes(r,p).some(o => marked(o,p,now,pull ? "red" : "blue") && gap(p,o) <= (pull ? (POL.range * Kit.reach(p)) : (POL.near * Kit.reach(p))))) return;
  }
  p.polarCast = { type, target: target?.id, until: now + POL.windup };
}

function step(r, p, now, emit, hit) {
  const m = p.polarCast;
  if (!p.alive || p.stunnedUntil > now || p.empUntil > now) {
    p.polarCast = null;
    return;
  }
  if (now < m.until) return;
  p.polarCast = null;
  const spec = Object.values(Kit.classes.lodestone.abilities).find((a) => a[1] === m.type);
  const ult = m.type === Kit.ultimates.lodestone[1];
  if (m.type === "attract") {
    if (!attract(r, p, now, emit, hit)) return;
    emit(r, { type: "ability", name: "attract", id: p.id, x: p.x, y: p.y });
  } else if (m.type === "repel") {
    if (!repel(r, p, now, emit)) return;
    emit(r, { type: "ability", name: "repel", id: p.id, x: p.x, y: p.y });
  } else if (ult) {
    const o = r.players.get(m.target);
    if (!canFlip(o, p, now, r)) return;
    p.matchStats.ultimates++;
    const angle = Math.atan2(o.y - p.y, o.x - p.x);
    emit(r, { type: "ability", name: "flip", id: p.id, x: p.x, y: p.y, tx: o.x, ty: o.y });
    if (!grounded(o, now) && o.polarMove?.type !== "flip") {
      require("./ability-items.cjs").contact(p, o, now);
      const distance = gap(p, o);
      travel(p, "flip", angle, distance, now, true);
      travel(o, "flip", angle + Math.PI, distance, now);
    } else {
      attract(r, p, now, emit, hit);
      repel(r, p, now, emit);
    }
  } else return;
  // Preserve the normal interval between button presses.
  p.cooldowns[m.type] = m.until - POL.windup + Kit.abilityCooldown(p, spec[2]);
  return m.type;
}

module.exports = { use, step, advance, mark, shove, grounded, marked };
