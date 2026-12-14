const Kit = require("./loadouts.js");

// Trigger from landed effects, never from a cast or the item's own damage.
function contact(by, target, now, damage = 0) {
  if (!by || by.team === target.team || target.spawnProtectedUntil > now) return;
  if (Kit.has(by, "goop")) target.goopUntil = now + 2000;
  if (Kit.has(by, "feedback") && !(by.feedbackReady > now)) {
    by.feedbackUntil = now + 1500;
    by.feedbackReady = now + 4000;
  }
  if (!damage || !Kit.has(by, "nanites") || target.naniteReady > now) return;
  // Each attacker builds independently. An infestation locks the victim.
  const progress = target.naniteProgress ??= new Map();
  const old = progress.get(by.id);
  const total = damage + (old?.expires > now ? old.total : 0);
  if (total <= 100) {
    progress.set(by.id, { total, expires: now + 5000 });
    return;
  }
  progress.clear();
  target.naniteBy = by.id;
  target.naniteUntil = now + 3500;
  target.naniteReady = target.naniteUntil + 9000;
  target.naniteTick = now + 500;
}

function step(r, p, now, applyDamage) {
  while (p.alive && p.naniteTick <= now && p.naniteTick <= p.naniteUntil) {
    p.naniteTick += 500;
    applyDamage(r, p, 4.5, p.x, p.y, false, {
      by: r.players.get(p.naniteBy), nanite: true, pierce: true, now,
    });
  }
}

module.exports = { contact, step };
