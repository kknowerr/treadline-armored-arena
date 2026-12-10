// Shared by the simulation, prediction, lobby and buy phase.
const DuelKit = (() => {
  const chassis = (
    hp,
    speed,
    fireRate,
    damage,
    bulletSpeed,
    traits,
    abilities,
  ) => ({ hp, speed, fireRate, damage, bulletSpeed, traits, abilities });
  // The three traits are the descriptors shown under each tank in the lobby.
  const classes = {
    soldier: chassis(500, 240, 210, 18, 1420, ["Versatile", "Shielded", "Burst damage"], {
      first: ["Devastating Cut", "cut", 3000],
      second: ["Aegis Shield", "shield", 5000],
    }),
    tesla: chassis(500, 240, 115, 9, 1560, ["Area control", "Adaptive", "Resilient"], {
      secondary: ["Charged Salvo", "grenade"],
      first: ["Capacitor Mode", "capacitor", 7000],
      second: ["Dielectric Breakdown", "breakdown", 24000],
      mode: ["Grenade mode", "grenadeMode"],
    }),
    enforcer: chassis(620, 215, 470, 31, 1660, ["Brawler", "Stuns", "Self-healing"], {
      first: ["Reckless Hammer", "hammer", 5200],
      second: ["Frenzy", "frenzy", 9000],
      mode: ["Blitzkrieg", "blitz", 22000],
    }),
    flanker: chassis(430, 285, 100, 15, 1200, ["Close range", "Hit and run", "Slows"], {
      first: ["Oil rush", "oil", 9500],
      second: ["Impact hop", "hop", 8000],
    }),
    artillery: chassis(450, 180, 760, 74, 408, ["Siege", "Splash damage", "Traps"], {
      first: ["Proximity Mine", "mine", 4200],
      second: ["Mini Missile Volley", "volley", 11000],
      mode: ["Orbital Strike", "siege", 26000],
    }),
    scout: chassis(375, 310, 95, 13, 1900, ["Long range", "Evasive", "Fragile"], {
      first: ["Remote charge", "charge", 8500],
      second: ["Blink", "blink", 6500],
    }),
    gunner: chassis(550, 170, 125, 14, 1370, ["Sustained fire", "Armored", "Field support"], {
      first: ["Incendiary Rounds", "incendiary", 11000],
      second: ["Field station", "station", 15000],
    }),
  };
  const ultimates = {
    soldier: ["Breach salvos", "breach", 26000],
    flanker: ["Flashover", "flashover", 23000],
    scout: ["Railgun", "railgun", 12000],
    gunner: ["Unnecessary Firepower", "firepower", 26000],
    tesla: classes.tesla.abilities.second,
    artillery: classes.artillery.abilities.mode,
    enforcer: classes.enforcer.abilities.mode,
  };
  for (const [id, spec] of Object.entries(ultimates))
    classes[id].abilities.ultimate = spec;
  // Dash distance, passive.
  const bases = {
    soldier: [330, "Balanced plating"],
    tesla: [330, "Capacitor · damage taken while charged powers up shots"],
    enforcer: [
      330,
      "Last stand · 15% more armor class below one-third health",
    ],
    flanker: [340, "Extended dash"],
    artillery: [330, "Splash payload · rockets damage everything near the blast"],
    scout: [
      280,
      "Long-range ballistics · retain at least 60% shot damage",
    ],
    gunner: [190, "Reinforced hull · 18% armor class"],
  };
  for (const [id, c] of Object.entries(classes)) {
    const demoChassis = ["soldier", "tesla", "artillery", "enforcer"].includes(id);
    c.dash = {
      ticks: demoChassis ? 18 : 15,
      cooldown: demoChassis ? 5000 : 6500,
    };
    [c.dash.distance, c.passive] = bases[id];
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
  const demo = {
    cut: { reach: 328, halfAngle: (105 * Math.PI) / 360 },
    grenade: { range: 620, electricRadius: 118, magneticRadius: 158 },
    hammer: { reach: 180, halfAngle: (50 * Math.PI) / 360 },
    blitz: { range: 360, channel: 600, time: 420 },
    rocket: { range: 760, muzzle: 52, radius: 92 },
    mine: { trigger: 76, radius: 118 },
    // Opponents see a mine or remote charge fully, then watch it fade.
    conceal: { shown: 1000, fade: 1000 },
    seeking: { range: 900, cone: Math.PI / 4, turn: 0.075 },
    rail: { range: 1800, width: 16, damage: 125 },
    // A dash started within "dodge" ms of the hit cancels it, and one started
    // within "graze" ms halves it.
    miniMissile: {
      speed: 300,
      turn: 0.04,
      life: 2200,
      damage: 27,
      dodge: 350,
      graze: 700,
    },
    // "perPoint" is the shot bonus for each point of damage Tesla would have
    // taken without the capacitor. It lasts "linger" ms past the armor.
    capacitor: {
      armor: 0.5,
      time: 3000,
      breakdown: 5000,
      perPoint: 0.0033,
      max: 0.5,
      linger: 2000,
    },
    // "guard" is the armor class Artillery gains while deployed.
    orbital: {
      radius: 125,
      rounds: 4,
      deploy: 900,
      window: 8000,
      spacing: 450,
      impact: 650,
      guard: 0.5,
    },
  };
  // One line per ability for the HUD, keyed by ability type.
  const describe = {
    cut: "Wide sword sweep for 120 damage after a short wind-up",
    shield: "Blocks rounds and missiles from the front for 1.9s",
    breach: "Explosive shells with 30% more damage for 4s",
    grenade: "Throws a grenade that leaves a field where it lands",
    capacitor: "+50% armor class for 3s. Damage taken boosts your shots by up to 50%",
    breakdown: "5s of Capacitor Mode, faster movement and 3 grenades",
    grenadeMode: "Switches fields between pulling and damaging",
    hammer: "Press to ready, press again to swing for 70 damage and a stun",
    frenzy: "Fire faster and heal on hits for 4s",
    blitz: "Charge forward for 125 damage and empower the next hammer",
    oil: "Speed boost for 2.2s that leaves slowing oil behind",
    hop: "Jump over cover and land for 85 damage",
    flashover: "Burning area for 3.2s and a 2s speed boost",
    rocket: "Slow rocket for 74 damage with splash",
    mine: "Hidden mine for 82 damage. Up to 3 at once",
    volley: "Four slow homing missiles, 27 damage each",
    siege: "Opens the map. Place 4 shots for 100 damage each",
    charge: "Place a charge, then press again for 115 damage",
    blink: "Teleport up to 240 units, even through walls",
    railgun: "Instant beam through walls for 125 damage",
    incendiary: "Rounds can set the target on fire for 5.2s",
    station: "Area that heals you and speeds up your fire for 5s",
    firepower: "Minigun for 6.5s. Hold fire to spin it up",
    seeking: "Your shots curve toward targets for 3s",
    gatling: "Deploys a turret for 5s",
  };
  // Name, tier, price, tooltip, category, optional prerequisite.
  const store = {
    treads: ["Light Treads", 1, 2, "+6% movement speed", "Utility"],
    drive: ["Dash Coupler", 2, 4, "Dash recharges 20% faster", "Utility"],
    turbine: [
      "Assault Turbine",
      3,
      12,
      "+10% speed and 14% shorter firing interval",
      "Munitions",
    ],
    fidelity: [
      "Plate Fidelity",
      1,
      2,
      "Increase armor class by 7%",
      "Sustain",
    ],
    plating: ["Hull Plating", 2, 5, "+85 maximum health", "Sustain"],
    weave: ["Reactive Weave", 3, 8, "Increase armor class by 14%", "Sustain"],
    bulwarkPlate: [
      "Bulwark",
      3,
      7,
      "Increase armor class by 20%. +10% health, −5% speed. Replaces Plate Fidelity.",
      "Sustain",
      "fidelity",
    ],
    era: [
      "Explosive Reactive Armor",
      3,
      8,
      "Halve one incoming blast every 8s",
      "Sustain",
    ],
    aps: [
      "Active Protection System",
      3,
      9,
      "Intercept one incoming rocket or missile within 115 units every 12s",
      "Sustain",
    ],
    fortress: [
      "Fortress Hull",
      3,
      12,
      "+200 health. Increase armor class by 10%",
      "Sustain",
    ],
    sleeve: ["Barrel Sleeve", 1, 2, "+8% primary damage", "Munitions"],
    belt: ["Enhanced Belt", 1, 2, "+9% primary rounds per second", "Munitions"],
    caliber: [
      "Enhanced Caliber",
      1,
      2,
      "Increase armor penetration by 5%",
      "Munitions",
    ],
    velocity: [
      "Enhanced Muzzle Velocity",
      1,
      2,
      "+11% gun round speed",
      "Munitions",
    ],
    tracer: [
      "Tracer Rounds",
      2,
      4,
      "Every 7s, a round pings a tank or drone impact for 2.5s",
      "Munitions",
    ],
    shrapnel: [
      "Shrapnel Rounds",
      2,
      5,
      "Shells burst into three short-range fragments on first contact. Cannot combine with HESH.",
      "Munitions",
    ],
    feeder: ["Belt Feeder", 2, 5, "12% shorter firing interval", "Munitions"],
    apt: [
      "Advanced Plate Targeting",
      3,
      7,
      "Increase armor penetration by 13%. Repeated hits slow by 7% for 2s. Replaces Enhanced Caliber.",
      "Munitions",
      "caliber",
    ],
    seeking: [
      "Guided Round System",
      3,
      8,
      "Active · shots curve toward targets within 45° of your aim for 3s · 32s cooldown",
      "Munitions",
    ],
    hesh: [
      "HESH Ordnance",
      3,
      8,
      "Shells burst on contact for +12% damage with splash, and lose no damage at range. Cannot combine with shrapnel.",
      "Munitions",
    ],
    gatling: [
      "Gatling Turret",
      3,
      9,
      "Active · deploy a turret for 5s · 30% gun damage · 25s cooldown",
      "Munitions",
    ],
    core: ["Impact Core", 3, 8, "+25% primary damage", "Munitions"],
    patch: [
      "Field Patch",
      1,
      2,
      "Recover 4 health after using dash",
      "Ability",
    ],
    reserve: [
      "Reserve Cell",
      2,
      5,
      "Recover 8% maximum health when activating your ultimate",
      "Ability",
    ],
    vent: ["Cycle Vent", 3, 8, "Ultimate cooldown is 20% shorter", "Ability"],
  };
  // Both players earn the same amount, and later rounds pay more.
  const roundCredits = (round) => 3 + round;
  const fits = (classId, id) =>
    classId !== "artillery" ||
    !["hesh", "shrapnel", "velocity", "seeking"].includes(id);
  function restriction(p, id) {
    if (has(p, id)) return "Equipped";
    const parent = store[id][5];
    if (parent && !has(p, parent)) return "Requires " + store[parent][0];
    if (
      Object.entries(store).some(
        ([upgrade, it]) => it[5] === id && has(p, upgrade),
      )
    )
      return "Upgraded";
    if (!fits(p.classId, id)) return "Gun rounds only";
    if (
      (id === "hesh" && has(p, "shrapnel")) ||
      (id === "shrapnel" && has(p, "hesh"))
    )
      return "Ammo slot occupied";
    return "";
  }
  // Armor class is the share of damage a tank ignores. Every source adds up.
  // The cap keeps a full build from becoming immune.
  const MAX_ARMOR = 0.8;
  const armor = (p, now = 0) =>
    Math.min(
      MAX_ARMOR,
      classes[p.classId].armor +
        (has(p, "bulwarkPlate") ? 0.2 : has(p, "fidelity") ? 0.07 : 0) +
        (has(p, "weave") ? 0.14 : 0) +
        (has(p, "fortress") ? 0.1 : 0) +
        (p.classId === "enforcer" && p.hp < p.maxHp / 3 ? 0.15 : 0) +
        (p.siegeReadyAt ? demo.orbital.guard : 0) +
        (p.capacitorUntil > now ? demo.capacitor.armor : 0),
    );
  // Only items give penetration. Sources multiply together like Deadlock's
  // shred. The total is then subtracted from armor class, which can go negative
  // and add damage.
  const shred = { caliber: 0.05, apt: 0.13 };
  const penetration = (p) =>
    1 -
    Object.entries(shred).reduce(
      (left, [id, share]) => left * (has(p, id) ? 1 - share : 1),
      1,
    );
  const ultCooldown = (p, ms) => Math.round(ms * (has(p, "vent") ? 0.8 : 1));
  const dashCooldown = (p) =>
    classes[p.classId].dash.cooldown * (has(p, "drive") ? 0.8 : 1);
  const has = (p, id) => p.items?.includes(id);
  function speed(p, now) {
    if (
      p.siegeReadyAt ||
      p.blitzEnd > now ||
      p.stunnedUntil > now ||
      p.dashTicks > 0
    )
      return 0;
    return (
      classes[p.classId].speed *
      (p.classId === "gunner" && now < p.firepowerUntil ? 0.85 : 1) *
      (has(p, "bulwarkPlate") ? 0.95 : 1) *
      (p.plateSlowUntil > now ? 0.93 : 1) *
      (p.electricUntil > now ? 0.62 : 1) *
      (p.hammerReadied ? 1.2 : 1) *
      (has(p, "treads") ? 1.06 : 1) *
      (has(p, "turbine") ? 1.1 : 1) *
      (now < p.breakdownUntil ? 1.15 : 1) *
      (now < p.rushUntil ? 1.8 : 1) *
      (now < p.slowUntil && !(now < p.airUntil) ? 0.48 : 1)
    );
  }
  function interval(p, now) {
    return (
      classes[p.classId].fireRate *
      (has(p, "belt") ? 1 / 1.09 : 1) *
      (has(p, "feeder") ? 0.88 : 1) *
      (has(p, "turbine") ? 0.86 : 1) *
      (now < p.frenzyUntil ? 0.78 : 1) *
      (now < p.stationBuff ? 0.72 : 1) *
      (p.classId === "gunner" && now < p.incendiaryUntil ? 1.18 : 1)
    );
  }
  const damage = (p) =>
    classes[p.classId].damage *
    (has(p, "sleeve") ? 1.08 : 1) *
    (has(p, "core") ? 1.25 : 1);
  const health = (p) =>
    Math.round(
      (classes[p.classId].hp +
        (has(p, "plating") ? 85 : 0) +
        (has(p, "fortress") ? 200 : 0)) *
        (has(p, "bulwarkPlate") ? 1.1 : 1),
    );
  return {
    classes,
    ultimates,
    restriction,
    roundCredits,
    fits,
    armor,
    penetration,
    ultCooldown,
    store,
    describe,
    demo,
    dashCooldown,
    has,
    speed,
    interval,
    damage,
    health,
  };
})();
if (typeof module !== "undefined") module.exports = DuelKit;
