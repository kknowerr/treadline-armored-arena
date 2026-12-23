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
    soldier: chassis(470, 240, 198, 18, 1420, ["ALL-ROUNDED", "DEDICATED", "FLAGBEARER"], {
      first: ["Devastating Cut", "cut", 6500],
      second: ["Aegis Shield", "shield", 11000],
    }),
    tesla: chassis(470, 240, 110, 9, 1560, ["CHARGING", "GRENADES", "PARALLEL-PLATED"], {
      secondary: ["Charged Salvo", "grenade"],
      first: ["Capacitor Mode", "capacitor", 7000],
      second: ["Dielectric Breakdown", "breakdown", 24000],
      mode: ["Grenade mode", "grenadeMode"],
    }),
    enforcer: chassis(550, 215, 483, 31, 1660, ["HAMMER TIME", "BULKY", "RUSHDOWN"], {
      first: ["Reckless Hammer", "hammer", 9000],
      second: ["Frenzy", "frenzy", 8000],
      mode: ["Blitzkrieg", "blitz", 22000],
    }),
    flanker: chassis(480, 285, 100, 11, 1200, ["CROSSFIRE", "DUAL CONTROL", "FLASHOVER"], {
      first: ["Switch", "relay", 3000],
      second: ["Pincer", "pincer", 6000],
    }),
    artillery: chassis(480, 225, 760, 74, 408, ["EXPLOSIVE", "BOMBASTIC", "ATMOSPHERIC"], {
      first: ["Proximity Mine", "mine", 4200],
      second: ["Mini Missile Volley", "volley", 9000],
      mode: ["Orbital Strike", "siege", 20000],
    }),
    scout: chassis(375, 310, 97, 10, 1900, ["C4", "ZIPPING", "LIGHT SPEED"], {
      first: ["Remote charge", "charge", 8500],
      second: ["Blink", "blink", 7500],
    }),
    gunner: chassis(480, 200, 133, 14, 1500, ["SELF-SUSTAINING", "FIREPOWER", "UNSTOPPABLE FORCE"], {
      first: ["Incendiary Rounds", "incendiary", 9000],
      second: ["Field station", "station", 18000],
    }),
    tracker: chassis(440, 255, 800, 52, 2300, ["HIGH CALIBER", "TRAPPING", "WELL-PREPARED"], {
      first: ["Bouncing Round", "ricochet", 8000],
      second: ["Mark", "mark", 10000],
    }),
    // Fires three-round bursts: "fireRate" is the time between bursts.
    mountaineer: chassis(465, 232, 600, 17.86, 1450, ["RUGGED", "CHILLING", "BURST"], {
      secondary: ["Icicle", "icicle"],
      first: ["Ice-a-Rang", "icerang", 7000],
      second: ["Rock Wall", "rockwall", 11000],
      mode: ["Ice³", "ice", 24000],
    }),
    // Launches up to three gun drones that follow it and fire at its target.
    hive: chassis(460, 245, 110, 8, 1500, ["LOYAL", "STINGING", "AUTONOMOUS"], {
      first: ["Launch", "launch", 6000],
      second: ["Recall Screen", "recall", 10000],
      mode: ["Swarm", "swarm", 25000],
    }),
    // Hold fire for a flame stream: "fireRate" is the time between flame ticks.
    flamer: chassis(520, 235, 100, 10, 0, ["INTENSE", "BREACHING", "ENTHALPY"], {
      first: ["Heat Vent", "heatvent", 8000],
      second: ["Thermite Slug", "thermite", 11000],
      mode: ["Meltdown", "meltdown", 24000],
    }),
    // Hold fire for a repair beam that locks on: it heals a teammate or drains
    // an enemy. "damage" is each beam tick against an enemy.
    warden: chassis(520, 225, 100, 3, 0, ["SUPPORTING", "ADRENALINE", "LIFESAVER"], {
      first: ["Tether", "tether", 9000],
      second: ["Bulkhead", "bulkhead", 12000],
      mode: ["Overhaul", "overhaul", 25000],
    }),
    // A short-range rivet gun that tears through walls and deployables.
    sapper: chassis(530, 220, 120, 14, 1500, ["FORTIFIED", "HUNKERED", "WALLED OFF"], {
      first: ["Rampart", "rampart", 7000],
      second: ["Tripwire", "tripwire", 10000],
      mode: ["Bunker", "bunker", 26000],
    }),
    // Polarity rounds mark what they hit red or blue, in turn.
    lodestone: chassis(540, 230, 160, 15, 1450, ["MAGNETIC", "POLARIZING", "GROUNDED"], {
      first: ["Attract", "attract", 8000],
      second: ["Repel", "repel", 8000],
      mode: ["Polar Flip", "flip", 24000],
    }),
    // Hold fire for a beam that grows stronger on the same target. "damage" is
    // each tick before the ramp.
    lancer: chassis(480, 235, 100, 4, 0, ["LASER-FOCUSED", "WAVE", "PARTICLE"], {
      first: ["Focus Lens", "lens", 9000],
      second: ["Light Pane", "pane", 10000],
      mode: ["Prism Spread", "prism", 24000],
    }),
    // A scattergun: each shot is several pellets, "damage" apiece.
    mirage: chassis(520, 275, 420, 10, 1500, ["ELUSIVE", "AMBUSHING", "DECEPTIVE"], {
      first: ["Decoy", "decoy", 9000],
      second: ["Fade", "fade", 9000],
      mode: ["Ambush", "ambush", 22000],
    }),
    // A twin shotgun. "speed" is where Momentum starts.
    juggernaut: chassis(640, 200, 400, 8, 1400, ["UNSTOPPABLE", "RAMMING", "BULLDOZING"], {
      first: ["Plow", "plow", 9000],
      second: ["Brace", "brace", 11000],
      mode: ["Stampede", "stampede", 26000],
    }),
  };
  const ultimates = {
    soldier: ["Crushing Slam", "slam", 26000],
    flanker: ["Flashover", "flashover", 23000],
    scout: ["Railgun", "railgun", 14000],
    gunner: ["Unnecessary Firepower", "firepower", 30000],
    tracker: ["Supply Drop", "supply", 24000],
    tesla: classes.tesla.abilities.second,
    artillery: classes.artillery.abilities.mode,
    enforcer: classes.enforcer.abilities.mode,
    mountaineer: classes.mountaineer.abilities.mode,
    hive: classes.hive.abilities.mode,
    flamer: classes.flamer.abilities.mode,
    warden: classes.warden.abilities.mode,
    sapper: classes.sapper.abilities.mode,
    lodestone: classes.lodestone.abilities.mode,
    lancer: classes.lancer.abilities.mode,
    mirage: classes.mirage.abilities.mode,
    juggernaut: classes.juggernaut.abilities.mode,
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
    flanker: [340, "Crossfire · both hulls deal 25% more gun damage from behind the enemy turret"],
    artillery: [330, "Saturation · each blast on the same enemy boosts the next by 8%, up to 30%. Stacks expire after 3s without a blast"],
    scout: [
      280,
      "Long-range ballistics · retain at least 60% shot damage",
    ],
    gunner: [240, "Reinforced hull · 15% armor class"],
    tracker: [330, "Long shot · up to 30% more damage with distance"],
    mountaineer: [330, "Climber · drives over its own Rock Wall in a short hop, 10% faster for 2s after"],
    hive: [330, "Relay · your drones see for you and your team"],
    flamer: [330, "Running Hot · Firing builds Heat, which cools after 0.4s idle. Above 60 grants +10% armor class and at 100 the stream locks for 1.5s. Scorch reduces healing by 12% per stack and fades one stack at a time. Stores two dashes"],
    warden: [330, "Field Medic · healing you give heals you for 25% of it"],
    sapper: [330, "Salvage · walls destroyed within 300 units take 3s off Rampart. Gain 10% resistance within 120 units of your Rampart"],
    lodestone: [330, "Grounded · nothing can push or pull you"],
    lancer: [330, "Overheat · the beam shuts off for 1s after 6s of holding fire"],
    mirage: [330, "Opener · first shot from Fade deals 40% more, other stealth shots open with 25% more"],
    juggernaut: [330, "Momentum · driving straight builds speed from 200 to 300 over 1.5s. Rams deal 0.4 × your speed. You can't fire above 270"],
  };
  for (const [id, c] of Object.entries(classes)) {
    const demoChassis = ["soldier", "tesla", "artillery", "enforcer", "tracker", "mountaineer", "hive", "flamer", "warden", "sapper", "lodestone", "lancer", "mirage", "juggernaut"].includes(id);
    c.dash = {
      ticks: demoChassis ? 18 : 15,
      cooldown: demoChassis ? 5000 : 6500,
    };
    [c.dash.distance, c.passive] = bases[id];
    c.armor = {
      enforcer: 0.09,
      gunner: 0.15,
      soldier: 0.08,
      artillery: 0.06,
      tesla: 0.05,
      flanker: 0.04,
      tracker: 0.04,
      mountaineer: 0.05,
      hive: 0.05,
      flamer: 0.08,
      warden: 0.1,
      sapper: 0.08,
      lodestone: 0.07,
      lancer: 0.06,
      mirage: 0.03,
      juggernaut: 0.12,
      scout: 0,
    }[id];
  }
  // Flamer's two dashes recharge faster than a normal one.
  classes.flamer.dash.cooldown = 3500;
  // Shared by the hangar, tank guide and training HUD. Steps refer to actions,
  // so the drill can display each pilot's current bindings.
  const drillGuide = {
    soldier: { title: "Devastating Cut", goal: "Land a sword sweep.", steps: ["first"] },
    tesla: { title: "Capacitor", goal: "Absorb fire in Capacitor Mode to build charge.", steps: ["first"] },
    enforcer: { title: "Hammer timing", goal: "Ready your hammer, then swing to stun the target.", steps: ["first", "first"] },
    flanker: { title: "Switch", goal: "Order a Pincer, then swap with your partner.", steps: ["second", "first"] },
    artillery: { title: "Volley", goal: "Connect three mini missiles.", steps: ["second"] },
    scout: { title: "Railgun", goal: "Hit the moving target three times in five shots.", steps: ["ultimate", "fire"] },
    gunner: { title: "Ignition", goal: "Set the target on fire with Incendiary Rounds.", steps: ["first", "fire"] },
    tracker: { title: "Mark", goal: "Arm Mark and land a direct hit.", steps: ["second", "fire"] },
    mountaineer: { title: "Ice-a-Rang", goal: "Hit on the way out and on the return.", steps: ["first"] },
    hive: { title: "Launch", goal: "Launch a drone and let it land three hits.", steps: ["first"] },
    flamer: { title: "Heat Vent", goal: "Build at least 50 heat and vent into the target.", steps: ["fire", "first"] },
    warden: { title: "Bulkhead", goal: "Catch enemy fire with a Bulkhead.", steps: ["second"] },
    sapper: { title: "Rampart", goal: "Use your Rampart to block a shot.", steps: ["first"] },
    lodestone: { title: "Attract", goal: "Pull the red target against the wall.", steps: ["first"] },
    lancer: { title: "Focus Lens", goal: "Hit the target beyond normal beam range.", steps: ["first", "fire"] },
    mirage: { title: "Opener", goal: "Land a shot from Fade.", steps: ["second", "fire"] },
    juggernaut: { title: "Plow", goal: "Activate Plow and pin the target.", steps: ["first", "right"] },
  };
  const demo = {
    // Free-for-all: the first to "kills" wins, or whoever leads after "time".
    // A destroyed tank returns after "respawn", or "idle" if its player is
    // still shopping, and can't be hurt for "protect" or until it attacks.
    ffa16: { seats: 16, kills: 25, time: 600000 },
    ffa: {
      seats: 8,
      kills: 15,
      time: 480000,
      respawn: 3000,
      idle: 20000,
      protect: 2000,
      rematch: 25000,
      killPay: 2,
      deathPay: 1,
    },
    // Cover wears away in small pieces about "cell" wide, where it is hit. Guns
    // chip at the pieces within "chip" of the impact, and each takes "tough"
    // damage. Leftover bits smaller than "crumb" pieces fall apart.
    wall: {
      cell: 10,
      tough: 50,
      chip: 18,
      crumb: 6,
      // Free-for-all has no rounds, so broken cover returns after this long.
      regrow: 45000,
      // Share of a round's damage that goes into the wall.
      guns: {
        scout: 0.2,
        tracker: 0.35,
        mountaineer: 0.4,
        hive: 0.3,
        flamer: 0.5,
        warden: 0,
        // Rivets do double the damage to walls a Soldier's shells do.
        sapper: 1.2,
        lodestone: 0.4,
        lancer: 0.4,
        mirage: 0.3,
        juggernaut: 0.6,
        tesla: 0.3,
        gunner: 0.3,
        flanker: 0.3,
        soldier: 0.6,
        enforcer: 1.6,
        artillery: 3,
      },
      // These replace the gun's share.
      shellWear: 1.35,
      minigunRock: 2.4,
      rounds: { minigun: 3.2, fragment: 0.6, hesh: 1.3 },
      // How far from the blast these carve a hole at once. The sword peels this
      // much off along its swing, and the Railgun bores this far to each side.
      craters: {
        railgun: 14,
        cut: 12,
        breach: 18,
        missile: 20,
        rocket: 40,
        hop: 42,
        hammer: 46,
        mine: 60,
        charge: 80,
        supply: 95,
        orbital: 90,
      },
    },
    // Ten Incendiary hits set a tank on fire: 20 damage per second for 4s.
    // Stacks fade one by one after 1.5s without hits. Minigun rounds don’t count.
    // Built-up hits fade: after "fade" ms without one, a hit drops every "decay" ms.
    burn: { hits: 10, time: 4000, tick: 500, damage: 10, fade: 1500, decay: 400 },
    // Ultimates unlock "ultLock" ms into a round. After "time" the storm starts.
    round: { ultLock: 5000, time: 180000 },
    // The circle shrinks from "start" to "hold", waits, then closes. Damage per
    // second outside it begins at "damage" and grows by "ramp" every second.
    storm: {
      x: 2500,
      y: 2500,
      start: 1200,
      hold: 150,
      shrink: 45000,
      wait: 15000,
      close: 15000,
      damage: 10,
      ramp: 1,
      tick: 500,
    },
    cut: { reach: 239.4, halfAngle: (105 * Math.PI) / 360 },
    // Each spent charge comes back after "recharge". A magnetic field lasts "magneticTime".
    grenade: { electricDamage: 12, range: 620, electricRadius: 118, magneticRadius: 158, recharge: 8000, magneticTime: 1000 },
    // "prep" is how long the hammer takes to ready before it can swing.
    hammer: { reach: 216, halfAngle: (75 * Math.PI) / 360, prep: 560 },
    // Blitzkrieg locks on to a tank it can see within "lock". It follows the
    // target freely while channeling and turns up to "turn" per step after that.
    // Once locked, the rush keeps chasing its target for up to "chase" ms more
    // while it can still see it, so driving out of range doesn't escape it.
    blitz: { range: 360, channel: 600, time: 420, lock: 428, turn: 0.04, chase: 900 },
    // Aegis Shield lasts "time", and slows the Soldier by "slow" while up.
    shield: { time: 3000, slow: 0.12 },
    // Incendiary Rounds last "time". Its cooldown starts when they end.
    incendiary: { time: 3500 },
    station: { heal: 5.4 },
    firepower: { time: 6000 },
    // Share of gun damage healed during Frenzy, at full health and at 1 HP.
    lifesteal: { full: 0.15, low: 0.4 },
    // "steer" is how fast movement keys shift the landing point in the air.
    // "chase": ms the wing hunts enemies after a Pincer ends or a switch.
    wing: { range: 860, hold: 4000, damage: 0.8, cadence: 280, rear: 0.25, chase: 5000 },
    hop: { range: 340, radius: 140, ticks: 48, steer: 150, damage: 85 },
    // Soldier leaps up to "range" and lands for "damage" within "radius". The
    // arena around the landing spot lasts "time". Inside it the Soldier gets
    // "speed" and "guard" extra health. An enemy that leaves it is pulled back
    // to the middle over "pull" ms the first time, and let go the second.
    slam: { range: 300, radius: 130, ticks: 36, damage: 110, arena: 275, time: 5000, speed: 0.2, guard: 75, pull: 300 },
    // "rush" is the speed boost while laying oil.
    oil: { rush: 1.4, radius: 52, damage: 6, burnDamage: 12, burnTime: 4000 },
    // A charge attaches to a tank that is inside its blast circle when placed.
    // It destroys anyone below the "execute" share of health outright.
    charge: { range: 200, radius: 150, fuse: 700, damage: 115, execute: 0.2 },
    volley: { windup: 250, interval: 75, recovery: 300 },
    saturation: { bonus: 0.08, cap: 4, maximum: 0.30, duration: 3000 },
    rocket: { range: 760, muzzle: 52, radius: 110.4 },
    mine: { trigger: 76, radius: 118, damage: 95 },
    // The loaded round bounces off cover for "time", with "bonus" more damage,
    // flying at "speed" times the usual round speed.
    ricochet: { time: 2000, bonus: 0.25, speed: 0.6 },
    // The firing window is separate from the reveal that starts on impact.
    mark: { window: 4000, time: 5000, damage: 40, snare: 800 },
    // The crate lands after "fall" and waits "stay" for a teammate to drive
    // within "pickup" of it. The health and speed last "boost".
    supply: {
      range: 650,
      radius: 100,
      fall: 900,
      damage: 140,
      stay: 10000,
      pickup: 70,
      health: 75,
      speed: 0.1,
      boost: 8000,
    },
    // Mountaineer. Each burst fires "rounds" rounds "gap" ms apart.
    burst: { rounds: 3, gap: 70 },
    // The pick flies out "range", fastest in the middle of the way out, then
    // turns toward Mountaineer, turning "turn" a step and speeding up by
    // "accel" a second. Outbound and return passes hit each tank once each.
    icerang: { range: 540, top: 1500, slow: 260, accel: 2600, turn: 0.3, radius: 26, out: 70, back: 55, life: 4500 },
    // Rock Wall: "count" boulders "size" wide, "spacing" apart, across the aim
    // up to "range" away. Each has "hp" and lasts "time". Explosive rounds deal
    // "blast" times their damage, ability blasts "crater". Mountaineer hops over
    // its own boulders in "vault" ms, then drives "boost" faster for "boostTime".
    rock: { range: 260, count: 6, size: 36, spacing: 30, hp: 220, time: 7000, blast: 2.5, crater: 150, vault: 300, boost: 0.1, boostTime: 2000 },
    // Ice³: three icicles orbit for "time" and fire one at a time.
    ice: { time: 6000, count: 3, damage: 40, speed: 1300, radius: 18, orbit: 54, life: 900 },
    // Each Cold stack slows movement by "move" and fire rate by "fire", up to "max".
    cold: { move: 0.1, fire: 0.06, max: 3, time: 5000 },
    // Hive. Up to "max" drones with "hp" circle it "orbit" away and fire at
    // its target within "range": "damage" every "every" ms. Launch holds
    // "charges", one back every "recharge". Drones see within "sight".
    drone: { max: 3, hp: 60, orbit: 160, spin: 0.88, speed: 380, range: 460, damage: 6, every: 500, charges: 3, recharge: 6000, sight: 360, radius: 24 },
    // Recall Screen: drones spin "orbit" away for "time" and block rounds.
    screen: { time: 3000, orbit: 50, spin: 4, radius: 22 },
    // Swarm: each drone still out becomes "perDrone" micro-drones that home on
    // visible enemies for "damage".
    swarm: { perDrone: 3, damage: 22, speed: 560, turn: 0.12, life: 4000, radius: 10, range: 900 },
    // Flamer. The stream reaches "range" in a cone "half" wide each side,
    // full damage to "full" then down to "far" of it at the end of its reach.
    flame: { range: 340, half: (15 * Math.PI) / 180, full: 120, far: 0.5 },
    // Heat rises by "gain" a second while firing and falls by "drain" a second
    // after "idle" ms without firing. At "max" the stream stops for "lock".
    // Above "hot", Running Hot adds "armor".
    heat: { gain: 25, drain: 35, idle: 400, max: 100, lock: 1500, hot: 60, armor: 0.1 },
    // Each "every" ms in the stream adds a Scorch stack, up to "max". Each cuts
    // healing by "cut", up to "cap", until "time" after the last flame tick.
    scorch: { every: 500, max: 4, cut: 0.12, cap: 0.5, time: 2500 },
    // Enemy oil the stream touches burns for "oil" ms. Against 3 Cold stacks
    // the stream clears them and deals "shock" more for "shockTime".
    flameTwists: { oil: 2000, shock: 0.25, shockTime: 1000, reveal: 200 },
    // Heat Vent: "base" plus "perHeat" for each point of Heat within "radius",
    // pushes "push" away, "slam" more if that drives a tank into cover.
    vent: { radius: 190, base: 40, perHeat: 1.05, push: 120, slam: 20 },
    // Thermite Slug flies "speed" up to "range". On cover it melts a
    // "crater" after "fuse". On a tank it burns "damage" over "burn".
    thermite: { speed: 520, range: 380, radius: 12, fuse: 1200, crater: 90, damage: 90, burn: 1500, ticks: 6 },
    // Meltdown: "time" of aura within "radius" for "dps", wearing cover by
    // "wear" every half second. 10% slower. Ends in a "blast" for "damage".
    meltdown: { time: 6000, radius: 220, dps: 30, wear: 15, rockWear: 10, slow: 0.1, blast: 200, damage: 100, crater: 70 },
    // Warden. The beam reaches "range" and locks on to the tank nearest the aim
    // within "cone" radians. It heals a teammate "heal" a second. Field Medic
    // heals the Warden "medic" of the healing it gives.
    beam: { range: 180, cone: 0.5, heal: 72, medic: 0.25, hold: 300 },
    // Tether: a teammate within "range" for "time". The Warden takes "share" of
    // their damage. It snaps beyond "snap".
    tether: { range: 450, time: 5000, share: 0.3, snap: 700 },
    // Bulkhead: "count" plates "size" across, "spacing" apart, "range" ahead.
    bulkhead: { range: 120, count: 3, size: 44, spacing: 44, hp: 250, time: 8000 },
    // Overhaul heals every teammate within "radius" for "heal" and clears burn,
    // slows, stuns, Cold and Scorch.
    overhaul: { radius: 400, heal: 180 },
    // Sapper. Rivets fly "range" and do "deployables" times damage to drones and
    // mines. Rocks, plates and Ramparts take the gun's wall share.
    rivet: { range: 360, deployables: 2 },
    // Rampart: one block "size" across, "range" ahead, up to "max" at a time.
    rampart: { range: 90, size: 50, hp: 360, guard: 0.10, guardRange: 120, time: 20000, max: 3 },
    // Tripwire: two posts "length" apart across the aim, up to "range" ahead.
    // An enemy crossing the laser is slowed by "slow" and seen for "effect".
    tripwire: { range: 220, length: 260, time: 15000, slow: 0.3, effect: 2000 },
    // Bunker: rooted for "time", "armor" more armor class, rivets fly "reach" times as far.
    bunker: { time: 8000, armor: 0.4, reach: 2 },
    // Salvage: a wall destroyed within "radius" takes "refund" ms off Rampart.
    salvage: { radius: 300, refund: 3000 },
    // Lodestone. A polarity mark lasts "time". Attract pulls red-marked tanks
    // within "range" by "pull". Repel pushes blue-marked tanks within "near" by
    // "push", and a tank driven into cover is stunned for "stun". Polar Flip
    // swaps with a marked enemy within "flip".
    polarity: { windup: 250, dragTime: 300, flipTime: 400, time: 5000, range: 450, pull: 200, near: 450, damage: 25, slow: 0.25, slowTime: 700, push: 250, stun: 600, flip: 700 },
    // Lancer. The beam reaches "range" and its damage grows from the base to
    // "top" times it over "ramp" ms on one target. Focus Lens: "lensReach"
    // times the reach and no ramp loss for "lens". Prism Spread: "beams" beams
    // "spread" radians apart at full ramp for "prism". Overheat: after "hold"
    // ms of firing, the beam stops for "cool".
    lance: { range: 520, top: 2.75, ramp: 2500, lens: 3000, lensReach: 1.5, prism: 4000, beams: 3, spread: 0.2, hold: 6000, cool: 1000 },
    pane: { width: 100, range: 150, time: 4000, peak: 1.25, wall: 1.6, rock: 1.3 },
    // Shotguns fire "count" pellets across "spread" radians that drop after "range".
    pellets: {
      mirage: { count: 5, spread: 0.16, range: 380 },
      juggernaut: { count: 4, spread: 0.26, range: 330 },
    },
    // Mirage. A Decoy drives ahead for "time". Fade hides you for up to "time"
    // until you fire, and moving faster than "shimmer" of your speed, averaged
    // over "pace" ms, shows a shimmer. Ambush hides you fully for "time", then "shots" shots within
    // "window" deal "bonus" more. Opener: the first shot from stealth deals "bonus" more.
    decoy: { time: 3000, radius: 34, damage: 60, burst: 110 },
    fade: { time: 4000, shimmer: 0.5, pace: 400 },
    ambush: { time: 3000, shots: 3, bonus: 0.6, window: 3000 },
    opener: { bonus: 0.25, fade: 0.4 },
    // Juggernaut. Momentum builds speed from "min" to "max" over "build" ms of
    // driving straight; a turn of "turn" radians or more loses all of it. A ram
    // deals "ram" × speed and knocks the tank "knock" away, once per tank every
    // "rest" ms, and halves momentum. No firing above "fire" of top speed.
    momentum: { min: 200, max: 300, build: 1500, turn: Math.PI / 2, ram: 0.4, knock: 110, rest: 600, fire: 0.9, reach: 72 },
    // Plow: a ram within "ready" pins the tank and carries it for up to
    // "carry". Driven into cover it's stunned for "stun" and the cover is
    // smashed "crater" wide. Turning more than "steer" radians at once lets go.
    plow: { ready: 5000, carry: 2000, stun: 800, crater: 60, steer: 0.6 },
    // Brace: rooted for "time", taking "cut" less damage.
    // Brace also heals "heal" over its time, and gun damage is "gun" times.
    brace: { time: 2000, cut: 0.3, heal: 40, gun: 2 },
    // Stampede: "time" at top speed through walls, "ram" damage per ram.
    stampede: { time: 4000, ram: 150, carve: 56 },
    // Opponents see a mine or remote charge fully, then watch it fade.
    conceal: { shown: 1000, fade: 1000 },
    smoke: { radius: 170, time: 3000, cooldown: 11200 },
    saboflage: { time: 4000, cooldown: 25000, reveal: 300 },
    hermes: { perHit: 0.01, max: 0.15, time: 3000 },
    // A Smash & Dash hit gives a "shield" that lasts "time".
    smash: { damage: 40, shield: 25, time: 4000 },
    seeking: { range: 900, cone: Math.PI / 4, turn: 0.075, cooldown: 22000 },
    // Shrapnel slows targets hit from within "range".
    shrapnel: { range: 400, slow: 0.15, time: 1000 },
    // Every "hits" gun hits (about 0.9s of fire) opens a weak spot on the side
    // that was hit. Rounds arriving within "cone" of that side deal "bonus" more.
    apt: { time: 3000, bonus: 0.2, cone: Math.PI / 4 },
    // Assault Turbine: "dealt" damage within "window" gives "pen" for "time".
    assault: { dealt: 250, window: 5000, pen: 0.08, time: 4000 },
    era: { minimum: 40, cooldown: 8000, reduction: 0.7 },
    // HESH splash reaches tanks behind cover up to "thin" units thick, at "through" strength.
    heshBlast: { thin: 24, through: 0.5 },
    reserve: { shield: 50, time: 5000 },
    patch: { share: 0.02 },
    draining: { share: 0.15, velocity: 0.08 },
    // The pulse grows to "radius" over "grow" ms.
    emp: { radius: 280, grow: 400, time: 2750, slow: 0.2, cooldown: 25000 },
    thrusters: { range: 400, cooldown: 20000 },
    fixer: { rate: 16, time: 6000, cooldown: 20000 },
    // The beam charges for "windup" ms, where everyone can see it, then fires.
    // Teleporter pads near the corners. The pairs change every "cycle" ms.
    // A tank within "reach" of a pad comes out "exit" units from its partner,
    // toward the middle, and can't use a pad again for "rest" ms.
    portal: { radius: 42, reach: 36, exit: 80, cycle: 15000, rest: 1200, colors: ["#9b5fd6", "#e3a21f"] },
    // Railgun: "swap" ms to bring it up, then "window" ms to take one shot,
    // which fires "delay" ms after you click.
    rail: { range: 1800, width: 16, damage: 125, swap: 1000, window: 5000, delay: 100 },
    // A dash started within "dodge" ms of the hit cancels it, and one started
    // within "graze" ms halves it.
    miniMissile: {
      speed: 375,
      turn: 0.04,
      life: 1760,
      damage: 27,
      dodge: 350,
      graze: 700,
    },
    // "perPoint" is the shot bonus for each point of damage Tesla would have
    // taken without the capacitor. It lasts "linger" ms past the armor.
    capacitor: {
      armor: 0.25,
      time: 3000,
      breakdown: 5000,
      perPoint: 0.0019,
      // Dielectric Breakdown builds the bonus faster.
      breakdownPerPoint: 0.0025,
      max: 0.25,
      linger: 2000,
    },
    // "guard" is the armor class Artillery gains while deployed.
    orbital: {
      radius: 125,
      rounds: 4,
      deploy: 900,
      window: 8000,
      spacing: 450,
      impact: 500,
      guard: 0.5,
    },
  };
  // One line per ability for the HUD, keyed by ability type.
  const describe = {
    cut: "Close sword sweep for 120 damage after a half-second wind-up, within 240 units",
    shield: "Blocks rounds and missiles from the front for 3s. You can still fire, 12% slower",
    slam: "Leap up to 300 units, over cover too, for 110 damage. Makes a 5s arena where you are faster and tougher, and pulls back an enemy who leaves it once",
    grenade: "Throw up to 620 units. Electric field: 118 radius, 12 damage every 0.25s for 3s. Magnetic field: 158 radius, pulls for 1s. Charge recharge 8s",
    capacitor: "+25% armor class for 3s. Damage taken boosts your shots by up to 25%",
    breakdown: "5s of Capacitor Mode that builds shot damage faster, and faster movement",
    grenadeMode: "Switches fields between pulling and damaging",
    hammer: "Press to ready, press again to swing for 70 damage and a 0.8s stun (1.4s when empowered)",
    frenzy: "Fire faster for 4s, cooldown starts after. Hits heal 15% of damage, up to 40% at low health",
    blitz: "Charge for 125 damage. Your next hammer stuns for longer. Locks on to a tank in range and chases it until it breaks line of sight",
    relay: "Take control of your indestructible AI partner. You keep your HP and cooldowns. Only the piloted hull takes hits. Afterwards the partner hunts enemies for 5s",
    pincer: "Send your partner to a point up to 860 units away for 4s. It aims and fires on its own, then hunts enemies for 5s",
    flashover: "Sets all your oil on fire for 4s. 2s speed boost that lays more",
    rocket: "Rocket for 74 damage with a 110-unit splash radius",
    mine: "Hidden mine for 95 damage. Shots pass over it. Up to 3 at once",
    volley: "After 0.25s, fire four homing missiles 75ms apart for 27 damage each",
    siege: "Zooms out over the arena. Place 4 shots that land after 0.5s for 100 damage each",
    charge: "Sticks in line of sight. Trigger again or wait 8.5s for auto-detonation. Deals 115 damage and finishes targets below 20% HP",
    blink: "Teleport up to 240 units, even through walls",
    railgun: "Swap to the railgun (1s), then take one shot within 5s: a beam through walls for 125 damage, 0.1s after you click",
    incendiary: "For 3.5s, every 10 hits set the target on fire. Stacks fade one by one after 1.5s without hits. Minigun rounds don’t count",
    station: "Allies inside heal 5.4 HP every 0.25s and fire faster for 5s",
    firepower: "Minigun for 6s that deals 3.2× damage to map cover. Hold fire to spin it up",
    ricochet: "Your next shot flies slower, bounces off walls for 2s and deals 25% more damage",
    mark: "Fire within 4s. Your first shot spends Mark even on a miss. A direct hit adds 40 damage, immobilizes for 0.8s and reveals that tank to you through walls for 5s",
    supply: "Drops a crate that crushes cover and deals 140 damage. Drive over it for 75 extra health and 10% speed for 8s",
    seeking: "Your shots curve toward targets for 3s",
    icerang: "Throw a spinning ice pick that flies out and curves back. 70 damage out, 55 back, through Rock Walls",
    rockwall: "Raise a wall of 6 boulders for 7s that blocks tanks and rounds but allows sight. You can hop over your own",
    ice: "Three icicles orbit you for 6s. Press the mode key again to fire one: 40 damage and a stack of Cold",
    icicle: "During Ice³, fire an icicle even mid-burst. Each Cold stack slows 10% and fire rate 6%, up to 3",
    launch: "Launch a 60-health drone that circles 160 units out and fires for 6 damage every 0.5s within 460 units. Up to 3, 3 charges. Anything that hits tanks hurts drones",
    recall: "For 3s your drones circle 50 units out and block rounds, taking the damage",
    swarm: "Each drone you have out splits into 3 homing micro-drones, 22 damage each. Needs at least one drone",
    heatvent: "Dump your Heat in a 190-unit ring: 40 damage plus 1.05 per Heat, and a push. More if it drives them into cover",
    thermite: "A slow slug that sticks. On cover it melts a hole after 1.2s, on a tank it burns for 90 and adds 4 Scorch",
    meltdown: "6s aura that burns 30 damage a second and melts map cover for 15 every 0.5s. The stream never overheats. Ends in a 100-damage blast",
    tether: "Link to the teammate nearest your aim for 5s. You take 30% of the damage they take",
    bulkhead: "Drop a wall of 3 plates ahead of you, 250 health each, for 8s",
    overhaul: "Heal every teammate within 400 for 180 and clear burn, slows, stuns, Cold and Scorch",
    rampart: "Place a 360-health wall block ahead of you for 20s. Up to 3 at once",
    tripwire: "Two posts with a laser between them for 15s. An enemy crossing it is slowed 30% and seen for 2s",
    attract: "After 250 ms, deal 25 damage to red-marked enemies within 450 and pull them up to 200 toward you over 300 ms",
    repel: "After 250 ms, push every enemy you've marked blue within 450 up to 250 away over 300 ms and slow them 25% for 0.7s. Into cover, it's stunned for 0.6s",
    flip: "After 250 ms, swap places over 400 ms with a marked enemy within 700, then Attract and Repel every marked enemy at once",
    lens: "For 3s your beam reaches 50% farther and keeps its ramp when you switch targets or lose sight",
    pane: "Place a 100-wide light pane within 150 for 4s. Your beams through it reach +25% peak damage in the same 2.5s, including Prism at full power, and deal +60% to map cover (+30% to deployed walls)",
    prism: "For 4s your beam splits into 3, each at full ramp",
    decoy: "Send out a copy of your tank that drives forward for 3s. Bursts on hit or expiry for 60 damage within 110 units",
    fade: "Invisible for up to 4s, until you fire. Moving faster than half speed shows a shimmer",
    ambush: "Fully invisible for 3s, then your next 3 shots deal 60% more",
    plow: "Your next ram within 5s pins the tank and carries it until you stop. Driven into cover, it's stunned for 0.8s and the cover is smashed",
    brace: "Stop dead for 2s: 30% less damage, heal 40, double gun damage, and nothing can push or pull you. You leave at full speed",
    stampede: "4s at full speed through walls, immune to slows, pulls and stuns. Every ram deals 150",
    bunker: "Dig in for 8s: you can't move, you have 40% more armor class and your rivets reach twice as far",
    gatling: "Deploys a turret for 5s",
    smoke: "3s cloud around you that blocks sight from outside",
    saboflage: "Invisible for 4s, until hit or within 300 units of the enemy",
  };
  // Name, tier, price, tooltip, category, optional prerequisite.
  const store = {
    treads: ["Light Treads", 1, 2, "+6% movement speed", "Utility"],
    drive: ["Dash Coupler", 1, 2, "Dash recharges 10% faster", "Utility"],
    smoke: [
      "Smoke Canisters",
      2,
      5,
      "Active · 3s smoke cloud around you. Tanks outside can't see in · 11.2s cooldown",
      "Utility",
    ],
    hermes: [
      "Hermes Rounds",
      2,
      5,
      "Each gun hit adds 1% movement speed, up to 15% after 15 hits. Lost 3s after your last hit",
      "Utility",
    ],
    sprint: ["Sprint Drive", 2, 4, "Dashes go 15% further and recharge 10% faster. Move 6% faster, rising to 12% at half health or less", "Utility"],
    smash: [
      "Smash & Dash",
      3,
      7,
      "Dashes pass through tanks and deal 40 damage on contact. A hit gives a 25-health shield for 4s. Keeps Sprint Drive's bonuses and replaces it.",
      "Utility",
      "sprint",
    ],
    double: [
      "Double Dash",
      3,
      8,
      "Store two dashes. Dash recharges 13% faster. Replaces Dash Coupler.",
      "Utility",
      "drive",
    ],
    saboflage: [
      "Saboflage",
      3,
      8,
      "Active · invisible for 4s. A hit ends it, and enemies within 300 units still see you · 25s cooldown",
      "Utility",
    ],
    turbine: [
      "Assault Turbine",
      3,
      9,
      "+10% speed and 14% shorter firing interval. Unsustainable Assault: dealing 250 damage within 5s gives 8% armor penetration for 4s",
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
    bulwarkPlate: [
      "Bulwark",
      3,
      7,
      "Increase armor class by 15%. +10% health, −5% speed, −10% dash distance. Replaces Plate Fidelity.",
      "Sustain",
      "fidelity",
    ],
    era: [
      "Explosive Reactive Armor",
      3,
      6,
      "Reduce the next hit of 40+ damage by 70% before armor every 8s. Cannot prevent executions",
      "Sustain",
    ],
    aps: [
      "Active Protection System",
      3,
      6,
      "Intercept one incoming rocket or missile within 115 units every 12s, and one gun round every 12s",
      "Sustain",
    ],
    fortress: [
      "Fortress Hull",
      3,
      11,
      "+22% health. Increase armor class by 5%",
      "Sustain",
    ],
    sleeve: ["Barrel Sleeve", 1, 2, "+8% primary damage", "Munitions"],
    belt: ["Enhanced Belt", 1, 2, "+8% primary rounds per second", "Munitions"],
    caliber: [
      "Enhanced Caliber",
      1,
      2,
      "Adds 6 percentage points of armor penetration to gun hits",
      "Munitions",
    ],
    velocity: [
      "Enhanced Muzzle Velocity",
      1,
      2,
      "+20% gun round speed",
      "Munitions",
    ],
    shrapnel: [
      "Shrapnel Rounds",
      2,
      4,
      "+10% primary damage. Hits within 400 units slow the target 15% for 1s. Cannot combine with HESH.",
      "Munitions",
    ],
    feeder: [
      "Belt Feeder",
      2,
      4,
      "+18% primary rounds per second. Replaces Enhanced Belt.",
      "Munitions",
      "belt",
    ],
    draining: [
      "Draining Rounds",
      2,
      4,
      "Gun hits heal you for 15% of their damage. +8% gun round speed",
      "Munitions",
    ],
    apt: [
      "Advanced Plate Targeting",
      3,
      7,
      "Increase armor penetration by 15%. Repeated hits open a weak spot on that side of the target for 3s, which takes 20% more gun damage. Replaces Enhanced Caliber.",
      "Munitions",
      "caliber",
    ],
    seeking: [
      "Guided Round System",
      3,
      8,
      "Active · shots curve toward targets within 45° of your aim for 3s · 22s cooldown",
      "Munitions",
    ],
    hesh: [
      "HESH Ordnance",
      3,
      8,
      "Shells burst on contact for +17% damage with splash, and lose no damage at range. The blast reaches just past thin cover. Cannot combine with shrapnel.",
      "Munitions",
    ],
    gatling: [
      "Gatling Turret",
      3,
      9,
      "Active · deploy a turret for 5s · 30% gun damage · 25s cooldown",
      "Munitions",
    ],
    core: ["Impact Core", 3, 8, "+28% primary damage", "Munitions"],
    patch: [
      "Field Patch",
      1,
      2,
      "Recover 2% of maximum health after using dash",
      "Sustain",
    ],
    reserve: [
      "Reserve Cell",
      2,
      4,
      "A 50-health shield for 5s when you activate your ultimate",
      "Ability",
    ],
    rearm: ["Rearmament", 1, 2, "+10% direct ability and ultimate damage. Excludes gun enhancements.", "Ability"],
    rangeBoost: ["Range Booster", 1, 2, "+12% direct ability reach and area. Excludes gunfire.", "Ability"],
    goop: ["Goop Arsenal", 1, 2, "Ability effects slow movement 8% and shorten dashes 5% for 2s.", "Ability"],
    hydro: ["Hydro Cooling", 2, 5, "14% shorter ability and ultimate cooldowns.", "Ability"],
    dynamic: ["Dynamic Systems", 2, 5, "16% longer beneficial ability durations. No added windup or return time.", "Ability"],
    feedback: ["Booster Feedback", 2, 4, "Ability hits grant 20% speed for 1.5s, once every 4s.", "Ability"],
    logistics: ["Modern Logistics", 2, 5, "+23% direct ability and ultimate damage. Replaces Rearmament.", "Ability", "rearm"],
    domination: ["Mutually Assured Domination", 3, 8, "+41% direct ability and ultimate damage. Replaces Rearmament or Modern Logistics.", "Ability", "rearm"],
    nanites: ["Nanite Infestation", 3, 7, "Over 100 ability damage on a tank infests it for 3.5s. 9 DPS, 50% less healing and 10% slow. Progress resets after 5s idle. Reapply 9s after expiry.", "Ability"],
    immersion: ["Immersion Cooling", 3, 8, "24% shorter ability and ultimate cooldowns. Replaces Hydro Cooling.", "Ability", "hydro"],
    emp: [
      "EMP",
      2,
      5,
      "Active · a pulse spreads 280 units around you. Enemies it reaches can't use abilities and move 20% slower for 2.75s · 25s cooldown",
      "Utility",
    ],
    thrusters: ["Rocket Thrusters", 2, 5, "Active · Hop 400 units over walls in your aim direction. Stops short if blocked. No landing damage · 20s cooldown", "Utility"],
    fixer: [
      "Fix Er' Up",
      2,
      5,
      "Active · repair 16 health a second for 6s. Taking damage stops it · 20s cooldown",
      "Sustain",
    ],
  };
  // Shop items with their own key.
  const actives = ["seeking", "gatling", "smoke", "saboflage", "emp", "fixer", "thrusters"];
  // An upgrade costs its price minus what the item it replaces cost.
  const parentItem = (p, id) =>
    id === "domination" && has(p, "logistics") ? "logistics" : store[id][5];
  const price = (p, id) => {
    const parent = parentItem(p, id);
    return Math.max(0, store[id][2] - (parent && has(p, parent) ? store[parent][2] : 0));
  };
  // Later rounds pay more. Losing two or more rounds in a row adds a credit.
  const roundCredits = (round, lossStreak = 0) =>
    1 + round + (lossStreak >= 2 ? 1 : 0);
  // Artillery's rockets and the Flamer, Warden and Lancer streams take no gun-round items.
  // HESH would splash once per pellet, so the shotguns don't take it.
  const shotgun = (classId) => ["mirage", "juggernaut"].includes(classId);
  const fits = (classId, id) =>
    (!["artillery", "flamer", "warden", "lancer"].includes(classId) ||
      !["hesh", "shrapnel", "velocity", "seeking"].includes(id)) &&
    !(shotgun(classId) && id === "hesh");
  function restriction(p, id, directGrant = false) {
    if (has(p, id)) return "Equipped";
    const parent = parentItem(p, id);
    if (!directGrant && parent && !has(p, parent)) return "Requires " + store[parent][0];
    if (
      Object.entries(store).some(
        ([upgrade, it]) => it[5] === id && has(p, upgrade),
      )
    )
      return "Upgraded";
    if (!fits(p.classId, id)) return shotgun(p.classId) ? "Not for shotguns" : "Gun rounds only";
    if (
      (id === "hesh" && has(p, "shrapnel")) ||
      (id === "shrapnel" && has(p, "hesh"))
    )
      return "Ammo slot occupied";
    return "";
  }
  // Independent shares combine like Deadlock's resists: 20% and 10% make 28%.
  const combine = (shares) =>
    1 - shares.reduce((left, share) => left * (1 - share), 1);
  // Armor class is the share of damage a tank ignores. Sources combine, so a
  // full build gets close to immunity but never reaches it.
  const fortified = (p, rocks, now) => p.classId === "sapper" && rocks?.some(k =>
    k.kind === "rampart" && k.owner === p.id && k.hp > 0 && k.end > now &&
    Math.hypot(k.x - p.x, k.y - p.y) <= demo.rampart.guardRange);
  const armor = (p, now = 0, rocks) =>
    combine([
      classes[p.classId].armor,
      has(p, "bulwarkPlate") ? 0.15 : has(p, "fidelity") ? 0.07 : 0,
      has(p, "fortress") ? 0.05 : 0,
      p.classId === "enforcer" && p.hp < p.maxHp / 3 ? 0.15 : 0,
      p.siegeReadyAt ? demo.orbital.guard : 0,
      p.capacitorUntil > now ? demo.capacitor.armor : 0,
      p.classId === "flamer" && p.heat > demo.heat.hot ? demo.heat.armor : 0,
      p.bunkerUntil > now ? demo.bunker.armor : 0,
      fortified(p, rocks, now) ? demo.rampart.guard : 0,
    ]);
  // Only items give penetration. The combined total is subtracted from armor
  // class, which can go negative and add damage.
  const penetration = (p, now = 0) =>
    combine([
      has(p, "caliber") ? 0.06 : 0,
      has(p, "apt") ? 0.15 : 0,
      p.assaultUntil > now ? demo.assault.pen : 0,
    ]);
  const lifesteal = (p) => {
    const { full, low } = demo.lifesteal;
    return full + ((low - full) * (p.maxHp - p.hp)) / Math.max(1, p.maxHp - 1);
  };
  const abilityCooldown = (p, ms) => Math.round(ms * (has(p, "immersion") ? 0.76 : has(p, "hydro") ? 0.86 : 1));
  const ultCooldown = abilityCooldown;
  const reach = p => has(p, "rangeBoost") ? 1.12 : 1;
  const duration = p => has(p, "dynamic") ? 1.16 : 1;
  const abilityPower = p => has(p, "domination") ? 1.41 : has(p, "logistics") ? 1.23 : has(p, "rearm") ? 1.10 : 1;
  const shieldCos = p => Math.cos(Math.acos(0.4) * reach(p));
  const dashCooldown = (p) =>
    classes[p.classId].dash.cooldown *
    (has(p, "double") ? 0.87 : has(p, "drive") ? 0.9 : 1) *
    (has(p, "sprint") || has(p, "smash") ? 0.9 : 1);
  const dashDistance = (p) =>
    classes[p.classId].dash.distance *
    (has(p, "sprint") || has(p, "smash") ? 1.15 : 1) *
    (has(p, "bulwarkPlate") ? 0.9 : 1);
  // Dashes recharge one at a time. "cooldowns.dash" is when the next one is
  // ready, so every other stored dash is ready one full cooldown later.
  // Flamer always stores two dashes.
  const dashStore = (p) => (has(p, "double") || p.classId === "flamer" ? 2 : 1);
  const dashFullAt = (p) =>
    (p.cooldowns?.dash || 0) + (dashStore(p) - 1) * dashCooldown(p);
  const dashesReady = (p, now) =>
    (p.cooldowns?.dash || 0) > now
      ? 0
      : Math.max(
          1,
          dashStore(p) - Math.ceil(Math.max(0, dashFullAt(p) - now) / dashCooldown(p)),
        );
  const hermesBonus = (p, now) =>
    p.hermesUntil > now
      ? Math.min(demo.hermes.max, p.hermesStacks * demo.hermes.perHit)
      : 0;
  // The sudden-death circle at this moment, or null before it starts. Rooms
  // without a round start, such as training, never get one.
  function storm(startsAt, now) {
    const s = demo.storm,
      age = now - startsAt - demo.round.time;
    if (!startsAt || age < 0) return null;
    const closing = (age - s.shrink - s.wait) / s.close,
      r =
        closing > 0
          ? s.hold * Math.max(0, 1 - closing)
          : s.start - (s.start - s.hold) * Math.min(1, age / s.shrink);
    return { x: s.x, y: s.y, r, age, dps: s.damage + (s.ramp * age) / 1000 };
  }
  // Free-for-all standings: most kills, then fewest deaths.
  const standings = (players) =>
    [...players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  const ordinal = (n) =>
    n + ((n % 100 > 10 && n % 100 < 14 ? 0 : { 1: "st", 2: "nd", 3: "rd" }[n % 10]) || "th");
  const outside = (p, s) => Math.hypot(p.x - s.x, p.y - s.y) > s.r;
  const ultLocked = (startsAt, now) =>
    startsAt > 0 && now < startsAt + demo.round.ultLock;
  const has = (p, id) => p.items?.includes(id);
  // Whether a Soldier stands inside its own Crushing Slam arena.
  const inArena = (p, now) =>
    p.slamUntil > now && Math.hypot(p.x - p.slamX, p.y - p.slamY) <= demo.slam.arena * reach(p);
  // Juggernaut's speed from its momentum, before anything else changes it.
  const drive = (p) => {
    const { min, max } = demo.momentum;
    return min + (max - min) * clamp01(p.momentum || 0);
  };
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  // Juggernaut can't fire above part of its top speed, or in a Stampede.
  const tooFast = (p, now) =>
    p.classId === "juggernaut" &&
    !(p.braceUntil > now) &&
    (p.stampeding || drive(p) > demo.momentum.fire * demo.momentum.max);
  function speed(p, now) {
    if (p.dashTicks > 0 || p.hopTicks > 0) return 0;
    // A Stampede ignores slows, snares and stuns.
    if (p.stampeding) return demo.momentum.max;
    if (
      p.braceUntil > now ||
      p.siegeReadyAt ||
      p.blitzEnd > now ||
      p.stunnedUntil > now ||
      p.snaredUntil > now ||
      p.bunkerUntil > now ||
      p.dashTicks > 0 ||
      p.hopTicks > 0
    )
      return 0;
    return (
      (p.classId === "juggernaut" ? drive(p) : classes[p.classId].speed) *
      (p.classId === "gunner" && now < p.firepowerUntil ? 0.85 : 1) *
      (has(p, "bulwarkPlate") ? 0.95 : 1) *
      (p.shieldUntil > now ? 1 - demo.shield.slow : 1) *
      (p.goopUntil > now ? 0.92 : 1) *
      (p.naniteUntil > now ? 0.90 : 1) *
      (p.feedbackUntil > now ? 1.20 : 1) *
      (p.electricUntil > now ? 0.62 : 1) *
      (p.empUntil > now ? 1 - demo.emp.slow : 1) *
      (p.shrapnelSlowUntil > now ? 1 - demo.shrapnel.slow : 1) *
      (p.hammerReadied ? 1.12 : 1) *
      (has(p, "treads") ? 1.06 : 1) *
      (has(p, "sprint") || has(p, "smash") ? (p.hp <= p.maxHp / 2 ? 1.12 : 1.06) : 1) *
      (has(p, "turbine") ? 1.1 : 1) *
      (1 + hermesBonus(p, now)) *
      (now < p.breakdownUntil ? 1.15 : 1) *
      (now < p.rushUntil ? demo.oil.rush : 1) *
      (now < p.supplyUntil ? 1 + demo.supply.speed : 1) *
      (inArena(p, now) ? 1 + demo.slam.speed : 1) *
      (p.coldUntil > now ? 1 - demo.cold.move * p.cold : 1) *
      (p.vaultBoostUntil > now ? 1 + demo.rock.boost : 1) *
      (p.meltdownUntil > now ? 1 - demo.meltdown.slow : 1) *
      (p.repelSlowUntil > now ? 1 - demo.polarity.slow : 1) *
      (p.tripUntil > now ? 1 - demo.tripwire.slow : 1) *
      (now < p.slowUntil && !(now < p.airUntil) ? 0.48 : 1)
    );
  }
  function interval(p, now) {
    return (
      classes[p.classId].fireRate *
      (has(p, "feeder") ? 1 / 1.18 : has(p, "belt") ? 1 / 1.08 : 1) *
      (has(p, "turbine") ? 0.86 : 1) *
      (now < p.frenzyUntil ? 0.78 : 1) *
      (p.coldUntil > now ? 1 / (1 - demo.cold.fire * p.cold) : 1) *
      (now < p.stationBuff ? 0.72 : 1)
    );
  }
  const damage = (p) =>
    classes[p.classId].damage *
    (has(p, "sleeve") ? 1.08 : 1) *
    (has(p, "shrapnel") ? 1.10 : 1) *
    (has(p, "core") ? 1.28 : 1);
  const health = (p) =>
    Math.round(
      (classes[p.classId].hp + (has(p, "plating") ? 85 : 0)) *
        (has(p, "bulwarkPlate") ? 1.1 : 1) *
        (has(p, "fortress") ? 1.22 : 1),
    );
  // Both tanks follow the same curve in opposite directions during a swap.
  function polarPoint(m, now) {
    const flip = m.type === "flip";
    const duration = flip ? demo.polarity.flipTime : demo.polarity.dragTime;
    const t = Math.max(0, Math.min(1, (now - m.start) / duration));
    const u = t * t * (3 - 2 * t);
    const arc = flip ? Math.min(88, m.distance * 0.32) * 2 * u * (1 - u) : 0;
    const dx = Math.cos(m.angle), dy = Math.sin(m.angle);
    return {
      x: m.x + dx * m.distance * u - dy * arc,
      y: m.y + dy * m.distance * u + dx * arc,
      u,
      done: t === 1,
    };
  }
  // Stateless wire defaults for large arenas. Only public values are listed.
  // Hidden scoreboard rows have no hull state, so never expand them.
  const hullDefaults = Object.freeze({
    ...Object.fromEntries((
      "lossStreak credits frenzyUntil cloakUntil hermesStacks hermesUntil blitzStart blitzEnd " +
      "stunnedUntil snaredUntil supplyUntil bonusHp guardHp barrierHp barrierUntil iceUntil icicles " +
      "cold coldUntil vaultUntil vaultBoostUntil launchRechargeAt screenUntil heat overheatUntil " +
      "flameAt scorch scorchUntil shockUntil litUntil meltdownUntil beamAt tetherUntil bunkerUntil " +
      "repelSlowUntil tripUntil polUntil lanceAt lanceRamp lanceOffUntil lensUntil prismUntil " +
      "fadeUntil ambushUntil ambushShots ambushShotsUntil pace momentum plowReady braceUntil " +
      "stampedeUntil empUntil fixUntil assaultUntil shrapnelSlowUntil goopUntil feedbackUntil " +
      "naniteUntil weakUntil weakAngle slamUntil slamX slamY electricUntil dashTicks dashAngle " +
      "volleyEnd siegeReadyAt siegeRounds siegeEnd airUntil hopTicks hopX hopY rushUntil slowUntil " +
      "stationBuff breachUntil seekingUntil incendiaryUntil firepowerStart firepowerUntil railReadyAt " +
      "railUntil railFireAt miniSpin miniAngle burnUntil burnStacks angle bodyAngle trackTravel " +
      "respawnAt spawnProtectedUntil shieldUntil capacitorUntil breakdownUntil capacitorAmp ampUntil " +
      "grenadeRechargeAt lastProcessedInput"
    ).split(" ").map(k => [k,0])),
    hammerReadied:false, hammerEmpowered:false, blitzLock:null, bounceReady:false,
    beamTarget:null, tetherTo:null, pol:null, polBy:null, lanceHits:null, plowTarget:null,
    stampeding:false, thrusting:false, barrel:1, grenadeMode:"magnetic", grenadeCharges:2, launchCharges:3,
  });
  const statKeys = ["dealt","taken","healed","peak","ultimates","ultKills","scoringTicks","dps"];
  function packPilot(p) {
    const row = {};
    for (const key in p) {
      if (key === "matchStats") row.stats = statKeys.map(k => p.matchStats[k]);
      else if (p[key] !== hullDefaults[key]) row[key] = p[key];
    }
    return row;
  }
  function expandPilot(row) {
    if (!row.stats) return row;
    const p = row.hidden && !Object.hasOwn(row,"x") ? {...row} : {...hullDefaults,...row};
    p.matchStats = Object.fromEntries(statKeys.map((key,i) => [key,row.stats[i]]));
    delete p.stats;
    return p;
  }
  const largeFfa = { ...demo.ffa, ...demo.ffa16 };
  const ffaRules = room => room.map === "freight" ? largeFfa : demo.ffa;
  const retired = ["mirage", "sapper"];
  const pickable = (id) => typeof id === "string" && Object.hasOwn(classes, id) && !retired.includes(id);
  return {
    polarPoint,
    // Paint only changes the enamel band. Team colors remain on both edges.
    paints: {
      factory: { name: "Factory", band: "#2aa7df", shine: "#7fd0ef" },
      frost: { name: "Polar frost", band: "#c0d4df", shine: "#ffffff" },
      brass: { name: "Burnished brass", band: "#ce8c39", shine: "#ffe9ab" },
      graphite: { name: "Graphite", band: "#465260", shine: "#a5b3c7" },
    },
    randomTier: (round) => round <= 2 ? 1 : round <= 4 ? 2 : 3,
    winTargets: [5, 10, 15, 30, 50, 100],
    classes,
    ffaRules, packPilot, expandPilot,
    retired,
    pickable,
    tankIds: Object.keys(classes).filter(pickable),
    ultimates,
    restriction,
    price,
    roundCredits,
    actives,
    storm,
    standings,
    ordinal,
    outside,
    ultLocked,
    dashDistance,
    dashStore,
    dashFullAt,
    dashesReady,
    hermesBonus,
    fits,
    inArena,
    armor, fortified,
    penetration,
    parentItem, abilityCooldown, reach, duration, abilityPower, shieldCos,
    ultCooldown,
    lifesteal,
    store,
    describe,
    drillGuide,
    demo,
    dashCooldown,
    has,
    speed,
    tooFast,
    drive,
    shotgun,
    interval,
    damage,
    health,
  };
})();
if (typeof module !== "undefined") module.exports = DuelKit;
