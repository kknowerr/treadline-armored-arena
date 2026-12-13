// Optional room-local telemetry. Attack objects are never serialized.
function attempt(room, player, source, token = {}) {
  room.metrics?.attempt(player, source, token);
  return token;
}

function observeRound() {
  const attacks = new WeakMap(), seats = new Map();
  const seat = (p) => {
    if (!seats.has(p.id)) seats.set(p.id, { damage: {}, accuracy: {} });
    return seats.get(p.id);
  };
  return {
    seat,
    attempt(player, source, token) {
      const accuracy = seat(player).accuracy;
      const count = accuracy[source] ||= { fired: 0, hit: 0 };
      count.fired++;
      attacks.set(token, { count, hit: false });
    },
    damage(player, source, token, amount) {
      if (!player || amount <= 0) return;
      const damage = seat(player).damage;
      damage[source] = (damage[source] || 0) + amount;
      const attack = token && attacks.get(token);
      if (attack && !attack.hit) {
        attack.hit = true;
        attack.count.hit++;
      }
    },
  };
}
module.exports = { attempt, observeRound };
