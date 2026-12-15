// Identical fixed-step motion on the host and the predicting browser.
const terrain = typeof module !== "undefined" ? require("./map.js") : DuelMap;
const dashKit =
  typeof module !== "undefined" ? require("./loadouts.js") : DuelKit;
const STEP = 1 / 60;
// Shared by the authoritative Mule and client input replay. One step is 1/60 s.
function driveMule(p,h,turn,gas){
 const old=h.v,x=p.x,y=p.y
 // The assault chassis keeps steering and driving through hard control.
 if(h.jet>0)h.jet--
 const target=h.jet?405:gas*(240+24*h.up[1])
 const braking=target*old<0||Math.abs(target)<Math.abs(old)
 const limit=braking?18:12
 const change=Math.max(-limit,Math.min(limit,target-old))
 h.acc=(h.acc||0)+(change-(h.acc||0))*(braking?.65:.32)
 h.v=old+Math.sign(change)*Math.min(Math.abs(change),Math.max(0,Math.sign(change)*h.acc))
 if(Math.abs(target-h.v)<.45){h.v=target;h.acc=0}
 h.steer=(h.steer||0)+(turn-(h.steer||0))*(turn?.32:.52)
 if(Math.abs(h.steer)<.005)h.steer=0
 h.a+=h.steer*(150+15*h.up[2])*Math.PI/10800
 const c=Math.cos(h.a),s=Math.sin(h.a)
 terrain.slide(p,x+c*h.v/60,y+s*h.v/60,46)
 const travel=(p.x-x)*c+(p.y-y)*s
 if(Math.abs(travel)<.001&&Math.abs(h.v)>1)h.v=h.acc=0
 h.pitch=(h.pitch||0)*.8+Math.max(-1,Math.min(1,(h.v-old)/15))*.2
 h.braking=braking&&Math.abs(old)>20
 p.bodyAngle=h.a
 p.trackTravel=(p.trackTravel||0)+travel
}

// Whether the viewer can't see this tank: grass, smoke, Saboflage or a
// Mirage's Fade and Ambush. A flame stream lights a Mirage up.
function unseen(p, viewer, fields, now) {
  const { fade } = dashKit.demo,
    shimmer = p.pace > dashKit.classes.mirage.speed * fade.shimmer;
  if (!(p.litUntil > now) && (p.ambushUntil > now || (p.fadeUntil > now && !shimmer))) return true;
  if (
    p.cloakUntil > now &&
    Math.hypot(p.x - viewer.x, p.y - viewer.y) > dashKit.demo.saboflage.reveal
  )
    return true;
  const within = (tank, f, edge) =>
    Math.hypot(tank.x - f.x, tank.y - f.y) <= f.radius + edge;
  // Smoke hides whoever is inside from anyone whose hull is fully outside,
  // unless a flame stream is lighting it up.
  if (
    !(p.litUntil > now) &&
    fields.some(
      (f) =>
        f.mode === "smoke" &&
        f.end > now &&
        within(p, f, 0) &&
        !within(viewer, f, 30),
    )
  )
    return true;
  return terrain.hidden(p, viewer);
}
// Movement takes one tank or a list of them.
const tankList = (tanks) =>
  Array.isArray(tanks) ? tanks : tanks ? [tanks] : [];
// The tanks that block this one. A rushing Flanker drives through tanks, and
// for a moment longer so the end of a rush doesn't catch on a hull.
const RUSH_GRACE = 400;
function obstacles(p, others, now) {
  const rushing = (t) => t.rushUntil + RUSH_GRACE > now;
  // A Juggernaut drives on behind the tank its Plow carries.
  // The Scrapyard Mule is solid to every tank, its own crew's escorts included.
  return rushing(p) ? tankList(others).filter((t) => t.mule) : tankList(others).filter((t) => (p.team == null || t.team !== p.team || t.mule) && !rushing(t) && t.id !== p.plowTarget);
}
// How far a point is outside the Mule's hull, a 138 x 84 box. Negative inside.
const MULE = { half: 69, side: 42 };
function muleGap(t, x, y) {
  const a = t.bodyAngle || 0, dx = x - t.x, dy = y - t.y,
    along = Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) - MULE.half,
    lateral = Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) - MULE.side;
  return along > 0 && lateral > 0 ? Math.hypot(along, lateral) : Math.max(along, lateral);
}
// Whether Blitzkrieg has a clear, visible line to the other tank.
function blitzClear(p, other, fields, now) {
  return (
    !!other?.alive &&
    !other.hidden &&
    !unseen(other, p, fields, now) &&
    !terrain.hit(p.x, p.y, other.x, other.y)
  );
}
const blitzLocks = (p, other, fields, now) =>
  blitzClear(p, other, fields, now) &&
  Math.hypot(other.x - p.x, other.y - p.y) <= dashKit.demo.blitz.lock;
// The enemy Blitzkrieg would lock on to: the one closest to the aim.
function blitzTarget(p, enemies, fields, now, aim = p.angle) {
  const off = (t) => -Math.cos(Math.atan2(t.y - p.y, t.x - p.x) - aim);
  return tankList(enemies)
    .filter((t) => blitzLocks(p, t, fields, now))
    .sort((a, b) => off(a) - off(b))[0];
}
// Overlapping tanks can always drive apart, but never closer together.
function blocked(p, x, y, others) {
  return tankList(others).some((t) => {
    if (!t.alive) return false;
    if (t.mule) {
      const gap = muleGap(t, x, y);
      return gap < 30 && gap <= muleGap(t, p.x, p.y);
    }
    const gap = Math.hypot(x - t.x, y - t.y);
    return gap < 60 && gap <= Math.hypot(p.x - t.x, p.y - t.y);
  });
}
function startDash(p, angle, now) {
  if (
    !p.alive ||
    p.polarMove ||
    p.dashTicks > 0 ||
    (p.cooldowns.dash || 0) > now ||
    [p.stunnedUntil, p.snaredUntil, p.blitzEnd, p.magneticUntil, p.hammerSwingUntil].some(
      (until) => until > now,
    ) ||
    p.siegeReadyAt ||
    p.bunkerUntil > now ||
    p.hopTicks > 0 ||
    p.volleyEnd > now
  )
    return false;
  const cooldown = dashKit.dashCooldown(p);
  p.cooldowns.dash =
    Math.max(now, dashKit.dashFullAt(p)) +
    cooldown * (2 - dashKit.dashStore(p));
  p.dashTicks = dashKit.classes[p.classId].dash.ticks;
  p.dashAngle = angle;
  p.dashAt = now;
  return true;
}
// A dash launches hard and eases out. Steering resumes when it ends.
function dashStep(p, others, now) {
  if (!p.alive || !(p.dashTicks > 0) || p.stunnedUntil > now) return;
  const { ticks } = dashKit.classes[p.classId].dash,
    distance = dashKit.dashDistance(p) * (p.goopUntil > p.dashAt ? 0.95 : 1),
    smash = dashKit.has(p, "smash"),
    wall = smash ? null : obstacles(p, others, now);
  const left = p.dashTicks / ticks,
    next = --p.dashTicks / ticks;
  const reach = distance * (left * left - next * next);
  const parts = Math.ceil(reach / 10);
  const oldX = p.x,
    oldY = p.y;
  for (let i = 0; i < parts; i++) {
    const x = p.x + (Math.cos(p.dashAngle) * reach) / parts,
      y = p.y + (Math.sin(p.dashAngle) * reach) / parts;
    if (blocked(p, x, y, wall)) break;
    terrain.slide(p, x, y);
    // The host turns these contacts into damage.
    if (smash)
      for (const t of tankList(others))
        if (t.alive && Math.hypot(p.x - t.x, p.y - t.y) < 60)
          p.dashTouch?.add(t);
  }
  p.trackTravel = (p.trackTravel || 0) + Math.hypot(p.x - oldX, p.y - oldY);
  p.bodyAngle = p.dashAngle;
}
// The nearest place a tank can stand, so a hop never ends inside cover.
function openSpot(x, y, others) {
  const { bounds } = terrain;
  x = Math.max(bounds.x + 30, Math.min(bounds.x + bounds.w - 30, x));
  y = Math.max(bounds.y + 30, Math.min(bounds.y + bounds.h - 30, y));
  for (let r = 0; r <= 300; r += 10)
    for (let k = 0; k < (r ? 24 : 1); k++) {
      const a = (k * Math.PI) / 12,
        spot = { x: x + r * Math.cos(a), y: y + r * Math.sin(a) };
      if (
        terrain.clear(spot.x, spot.y) &&
        !tankList(others).some(
          (t) => t.alive && Math.hypot(spot.x - t.x, spot.y - t.y) < 62,
        )
      )
        return spot;
    }
  return { x, y };
}
// The launch direction is fixed. Only the landing needs clearance.
function thrusterTarget(p, angle, others) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  for (let d = dashKit.demo.thrusters.range; d > 0; d--) {
    const x = p.x + d * dx, y = p.y + d * dy;
    if (terrain.clear(x, y) && !tankList(others).some(t => t.alive && Math.hypot(t.x - x, t.y - y) < 62))
      return { x, y };
  }
  return null;
}
// Where a hop aimed at this point would come down.
function hopTarget(p, x, y, others, range = dashKit.demo.hop.range) {
  const d = Math.hypot(x - p.x, y - p.y),
    scale = d > range ? range / d : 1;
  return openSpot(p.x + (x - p.x) * scale, p.y + (y - p.y) * scale, others);
}
function startHop(p, x, y, others, range, ticks = dashKit.demo.hop.ticks) {
  const spot = hopTarget(p, x, y, others, range);
  p.hopX = spot.x;
  p.hopY = spot.y;
  p.hopTicks = ticks;
  p.dashTicks = 0;
}
function hopStep(p, input, others) {
  if (!p.alive || !(p.hopTicks > 0)) return;
  const length = Math.hypot(input.x, input.y);
  if (length && !p.thrusting) {
    const step = (dashKit.demo.hop.steer * STEP) / length;
    p.hopX += input.x * step;
    p.hopY += input.y * step;
  }
  p.bodyAngle = Math.atan2(p.hopY - p.y, p.hopX - p.x);
  p.x += (p.hopX - p.x) / p.hopTicks;
  p.y += (p.hopY - p.y) / p.hopTicks;
  if (--p.hopTicks === 0) {
    Object.assign(p, openSpot(p.x, p.y, others));
    if (p.thrusting) p.thrusting = false;
  }
}
// Juggernaut's Momentum: driving straight builds it, turning loses it in
// proportion, and stopping or being stopped loses all of it.
function gather(p, input, length, speed) {
  const { build, turn } = dashKit.demo.momentum;
  if (!length) return (p.momentum = 0);
  const heading = Math.atan2(input.y, input.x),
    bend = Math.abs(Math.atan2(Math.sin(heading - p.bodyAngle), Math.cos(heading - p.bodyAngle)));
  p.momentum = Math.max(0, (p.momentum || 0) * (1 - Math.min(1, bend / turn)));
  if (speed) p.momentum = Math.min(1, p.momentum + (STEP * 1000) / build);
}
function move(p, input, others, speed, airborne = false) {
  if (!p.alive) return;
  const length = Math.hypot(input.x, input.y),
    juggernaut = p.classId === "juggernaut" && !p.stampeding;
  if (!p.blitzEnd) p.angle = input.angle;
  if (juggernaut) gather(p, input, length, speed);
  if (!length || !speed) return;
  const step = (speed * STEP) / length;
  const x = Math.max(30, Math.min(4970, p.x + input.x * step));
  const y = Math.max(30, Math.min(4970, p.y + input.y * step));
  // A Stampede drives through cover; the host breaks it.
  const passable = airborne || p.stampeding ? terrain.inside : (x, y) => terrain.clear(x, y, 30, p.id);
  const clear = (x, y) => !blocked(p, x, y, others);
  const oldX = p.x,
    oldY = p.y;
  if (passable(x, y) && clear(x, y)) {
    p.x = x;
    p.y = y;
  } else {
    if (passable(x, p.y) && clear(x, p.y)) p.x = x;
    if (passable(p.x, y) && clear(p.x, y)) p.y = y;
  }
  const moved = Math.hypot(p.x - oldX, p.y - oldY);
  p.trackTravel = (p.trackTravel || 0) + moved;
  // Stopped by cover or a tank.
  if (juggernaut && moved < speed * STEP * 0.5) p.momentum = 0;
  p.bodyAngle = Math.atan2(input.y, input.x);
}
if (typeof module !== "undefined") 
  module.exports = {
    move, driveMule, muleGap,
    startDash,
    dashStep,
    startHop,
    hopStep,
    openSpot,
    thrusterTarget,
    hopTarget,
    unseen,
    obstacles,
    blitzClear,
    blitzLocks,
    blitzTarget,
    STEP,
  };
