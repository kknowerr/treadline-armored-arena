// Shared by the simulation, prediction, lobby and buy phase.
const DuelKit = (() => {
  const chassis = (
    hp,
    speed,
    fireRate,
    damage,
    bulletSpeed,
    role,
    abilities,
  ) => ({ hp, speed, fireRate, damage, bulletSpeed, role, abilities });
  const classes = {
    soldier: chassis(500, 240, 210, 18, 600, "Balanced assault", {
      secondary: ["Missile", "missile"],
      first: ["Cut", "cut"],
      second: ["Aegis", "shield"],
      mode: ["Guidance", "guided"],
    }),
    tesla: chassis(500, 240, 115, 9, 780, "Electrical control", {
      secondary: ["Salvo", "grenade"],
      first: ["Capacitor", "capacitor"],
      second: ["Breakdown", "breakdown"],
      mode: ["Grenade mode", "grenadeMode"],
    }),
    enforcer: chassis(620, 215, 240, 25, 650, "Heavy brawler", {
      first: ["Ram blade", "melee", 3000],
      second: ["Frenzy", "frenzy", 15000],
    }),
    flanker: chassis(430, 285, 100, 15, 720, "Close-range skirmisher", {
      first: ["Oil rush", "oil", 9500],
      second: ["Impact hop", "hop", 8000],
    }),
    artillery: chassis(450, 180, 890, 76, 395, "Splash damage", {
      first: ["Rail cannon", "rail", 8200],
      second: ["Tether mine", "mine", 10000],
    }),
    scout: chassis(290, 310, 95, 13, 1070, "Mobile glass cannon", {
      first: ["Remote charge", "charge", 8500],
      second: ["Blink", "blink", 6500],
    }),
    gunner: chassis(660, 155, 125, 14, 760, "Armored support", {
      first: ["Bulwark", "bulwark", 9500],
      second: ["Field station", "station", 15000],
    }),
  };
  const bases = {
    soldier: [170, 0.12, "Balanced plating"],
    tesla: [160, 0.08, "Capacitor armor · 35% damage reduction while charged"],
    enforcer: [
      145,
      0.16,
      "Last stand · 15% damage reduction below one-third health",
    ],
    flanker: [260, 0.05, "Extended dash"],
    artillery: [130, 0.38, "Piercing payload"],
    scout: [
      240,
      0.24,
      "Long-range ballistics · retain at least 84% shot damage",
    ],
    gunner: [115, 0.15, "Reinforced hull · can keep firing behind Bulwark"],
  };
  for (const [id, c] of Object.entries(classes)) {
    [c.dashTime, c.pen, c.passive] = bases[id];
    c.armor = {
      enforcer: 0.15,
      gunner: 0.18,
      soldier: 0.08,
      artillery: 0.06,
      tesla: 0.05,
      flanker: 0.04,
      scout: 0,
    }[id];
  }
  const store = {
    sleeve: ["Barrel sleeve", "Common", 2, "+8% primary damage"],
    treads: ["Light treads", "Common", 2, "+6% movement speed"],
    plating: ["Hull plating", "Uncommon", 5, "+85 maximum health"],
    feeder: [
      "Belt feeder",
      "Uncommon",
      5,
      "12% shorter primary firing interval",
    ],
    core: ["Impact core", "Rare", 8, "+25% primary damage"],
    weave: ["Reactive weave", "Rare", 8, "Reduce incoming damage by 14%"],
    turbine: [
      "Assault turbine",
      "Legendary",
      12,
      "+18% speed and 20% shorter firing interval",
    ],
    fortress: [
      "Fortress hull",
      "Legendary",
      12,
      "+200 health and reduce incoming damage by 10%",
    ],
  };
  const has = (p, id) => p.items?.includes(id);
  function speed(p, now) {
    return (
      classes[p.classId].speed *
      (has(p, "treads") ? 1.06 : 1) *
      (has(p, "turbine") ? 1.18 : 1) *
      (now < p.breakdownUntil ? 1.15 : 1) *
      (now < p.rushUntil ? 1.8 : 1) *
      (now < p.slowUntil && !(now < p.airUntil) ? 0.48 : 1)
    );
  }
  function interval(p, now) {
    return (
      classes[p.classId].fireRate *
      (has(p, "feeder") ? 0.88 : 1) *
      (has(p, "turbine") ? 0.8 : 1) *
      (now < p.frenzyUntil ? 0.58 : 1) *
      (now < p.stationBuff ? 0.72 : 1)
    );
  }
  const damage = (p) =>
    classes[p.classId].damage *
    (has(p, "sleeve") ? 1.08 : 1) *
    (has(p, "core") ? 1.25 : 1);
  const health = (p) =>
    classes[p.classId].hp +
    (has(p, "plating") ? 85 : 0) +
    (has(p, "fortress") ? 200 : 0);
  return { classes, store, has, speed, interval, damage, health };
})();
if (typeof module !== "undefined") module.exports = DuelKit;
