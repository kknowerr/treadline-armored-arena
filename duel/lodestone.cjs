// Lodestone: polarity marks, Attract, Repel and Polar Flip. Its rounds are
// ordinary shells that carry a colour, in ballistics.cjs.
const Kit = require("./loadouts.js");
const arena = require("./map.js");
const { unseen } = require("./motion.js");
const { polarity: POL } = Kit.demo;

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// Grounded: nothing moves a Lodestone, or a Juggernaut in Brace or Stampede.
const grounded = (o, now = Date.now()) =>
  o.classId === "lodestone" || o.braceUntil > now || !!o.stampeding;

// Drives a tank "distance" along "a" in small steps until cover or a tank
// stops it. Returns whether it hit something.
function shove(r, o, a, distance) {
  if (grounded(o) || o.airUntil > Date.now()) return false;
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

function attract(r, p, now, emit, hit) {
  let any = false;
  for (const o of foes(r, p)) {
    if (!marked(o, p, now, "red") || gap(p, o) > POL.range) continue;
    o.polUntil = 0;
    any = true;
    const d = gap(p, o);
    shove(r, o, Math.atan2(p.y - o.y, p.x - o.x), Math.max(0, Math.min(POL.pull, d - 70)));
    hit(r, o, POL.damage, o.x, o.y);
    emit(r, { type: "attracted", id: o.id, by: p.id, x: o.x, y: o.y });
  }
  return any;
}
function repel(r, p, now, emit) {
  let any = false;
  for (const o of foes(r, p)) {
    if (!marked(o, p, now, "blue") || gap(p, o) > POL.near) continue;
    o.polUntil = 0;
    any = true;
    const a = gap(p, o) > 1 ? Math.atan2(o.y - p.y, o.x - p.x) : p.angle;
    if (shove(r, o, a, POL.push) && !grounded(o)) {
      o.stunnedUntil = Math.max(o.stunnedUntil || 0, now + POL.stun);
      emit(r, { type: "slammed", id: o.id, x: o.x, y: o.y });
    }
    o.repelSlowUntil = now + POL.slowTime;
    emit(r, { type: "repelled", id: o.id, by: p.id, x: o.x, y: o.y });
  }
  return any;
}

const canFlip = (o, p, now, r) =>
  o && o.team !== p.team && marked(o, p, now) && gap(p, o) <= POL.flip && !unseen(o, p, r.fields, now);

function use(r, p, { type }, now) {
  if (p.polarCast || (p.cooldowns[type] || 0) > now) return;
  let target;
  if (type === "flip") {
    // Lock the aimed tank, then check it again at release.
    const aim = (o) => off(Math.atan2(o.y - p.y, o.x - p.x), p.angle);
    target = foes(r, p).filter(o => canFlip(o, p, now, r)).sort((a,b) => aim(a) - aim(b))[0];
    if (!target) return;
  } else {
    if (type !== "attract" && type !== "repel") return;
    const pull = type === "attract";
    if (!foes(r,p).some(o => marked(o,p,now,pull ? "red" : "blue") && gap(p,o) <= (pull ? POL.range : POL.near))) return;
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
    const from = { x: p.x, y: p.y };
    emit(r, { type: "ability", name: "flip", id: p.id, x: p.x, y: p.y, tx: o.x, ty: o.y });
    if (!grounded(o)) {
      p.x = o.x;
      p.y = o.y;
      o.x = from.x;
      o.y = from.y;
      p.dashTicks = o.dashTicks = 0;
    }
    attract(r, p, now, emit, hit);
    repel(r, p, now, emit);
  } else return;
  // Preserve the normal interval between button presses.
  p.cooldowns[m.type] = m.until - POL.windup + (ult ? Kit.ultCooldown(p, spec[2]) : spec[2]);
  return m.type;
}

module.exports = { use, step, mark, shove, grounded, marked };
