// Server-only range scenarios. Distances are centre to centre. Only the server
// gets the targets and predicates that award credit.
const guide = require("./loadouts.js").drillGuide;
const drills = {
  soldier: { ...guide.soldier, range:190, event:"cutHit" },
  tesla: { ...guide.tesla, range:350, fires:true,
    check:({player:p}) => p.capacitorAmp > 0 },
  enforcer: { ...guide.enforcer, range:130,
    check:({target:t},now) => t.stunnedUntil > now },
  flanker: { ...guide.flanker, range:450,
    event:"flankSwap" },
  artillery: { ...guide.artillery, range:370, event:"missileHit", count:3 },
  scout: { ...guide.scout, range:550,
    moves:true, count:3, attempts:5, event:"railResult" },
  gunner: { ...guide.gunner, range:250, event:"ignite" },
  tracker: { ...guide.tracker, range:380, event:"snare" },
  mountaineer: { ...guide.mountaineer, range:220, event:"pickHit", count:2 },
  hive: { ...guide.hive, range:250, event:"droneShot", count:3 },
  flamer: { ...guide.flamer, range:145, event:"hotVent" },
  warden: { ...guide.warden, range:430, fires:true, event:"bulkhead" },
  sapper: { ...guide.sapper, range:400, fires:true, event:"rampart" },
  lodestone: { ...guide.lodestone, range:300, wall:true, event:"pullBlocked" },
  lancer: { ...guide.lancer, range:640,
    check:({player:p,target:t},now) => p.lensUntil > now && t.hp < t.maxHp &&
      Math.hypot(t.x-p.x,t.y-p.y) > 520 && p.lanceRamp > 0 },
  mirage: { ...guide.mirage, range:190, event:"openerHit" },
  juggernaut: { ...guide.juggernaut, range:540, event:"plowed" },
};
module.exports = drills;
