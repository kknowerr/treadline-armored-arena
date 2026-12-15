// Server-only range scenarios. Distances are centre to centre. The client
// receives instructions and counters, never the predicates that award credit.
const drills = {
  soldier: { title:"Devastating Cut", goal:"Land a sword sweep.", range:190, event:"cutHit" },
  tesla: { title:"Capacitor", goal:"Absorb fire in Capacitor Mode to build charge.", range:350, fires:true,
    check:({player:p}) => p.capacitorAmp > 0 },
  enforcer: { title:"Hammer timing", goal:"Ready your hammer, then swing to stun the target.", range:130,
    check:({target:t},now) => t.stunnedUntil > now },
  flanker: { title:"Switch", goal:"Order a Pincer, then swap with your partner.", range:450,
    event:"flankSwap" },
  artillery: { title:"Volley", goal:"Connect three mini missiles.", range:370, event:"missileHit", count:3 },
  scout: { title:"Railgun", goal:"Hit the moving target three times in five shots.", range:550,
    moves:true, count:3, attempts:5, event:"railResult" },
  gunner: { title:"Ignition", goal:"Set the target on fire with Incendiary Rounds.", range:250, event:"ignite" },
  tracker: { title:"Mark", goal:"Arm Mark and land a direct hit.", range:380, event:"snare" },
  mountaineer: { title:"Ice-a-Rang", goal:"Hit on the way out and on the return.", range:220, event:"pickHit", count:2 },
  hive: { title:"Launch", goal:"Launch a drone and let it land three hits.", range:250, event:"droneShot", count:3 },
  flamer: { title:"Heat Vent", goal:"Build at least 50 heat and vent into the target.", range:145, event:"hotVent" },
  warden: { title:"Bulkhead", goal:"Catch enemy fire with a Bulkhead.", range:430, fires:true, event:"bulkhead" },
  sapper: { title:"Rampart", goal:"Use your Rampart to block a shot.", range:400, fires:true, event:"rampart" },
  lodestone: { title:"Attract", goal:"Pull the red target against the wall.", range:300, wall:true, event:"pullBlocked" },
  lancer: { title:"Focus Lens", goal:"Hit the target beyond normal beam range.", range:640,
    check:({player:p,target:t},now) => p.lensUntil > now && t.hp < t.maxHp &&
      Math.hypot(t.x-p.x,t.y-p.y) > 520 && p.lanceRamp > 0 },
  mirage: { title:"Opener", goal:"Land a shot from Fade.", range:190, event:"openerHit" },
  juggernaut: { title:"Plow", goal:"Activate Plow and pin the target.", range:540, event:"plowed" },
};
module.exports = drills;
