const assert=require('node:assert/strict'),C=require('./combat.cjs'),Y=require('./yard.cjs'),map=require('./map.js')
const r={players:new Map(),map:'scrapyard',teamSize:3,mode:'scrapyard',started:true,live:true,botLevel:'normal'}
const a=C.makePlayer(null,'soldier',0,0,3,r.map),b=C.makePlayer(null,'soldier',1,0,3,r.map)
for(const p of [a,b])r.players.set(p.id,p)
C.resetRound(r,true)
let z=r.control
map.use(r.map,r.walls)
function step(n=1){while(n--){r.combatTime+=1000/60;Y.step(r,C.respawn)}}
r.combatTime=r.startsAt
a.hp=100
C.applyDamage(r,a,300,a.x,a.y,false,{now:r.startsAt+999})
assert.equal(a.hp,100)
step(60);assert.equal(a.hp,100+Math.floor(a.maxHp*.2))
assert.equal(z.nodes.length,16)
for(const n of z.nodes)assert.ok(map.clear(n.x,n.y,30))
for(const v of map.scrapyard.vents)assert.ok(map.clear(v.x,v.y,125))
const n=z.nodes[0]
a.x=n.x;a.y=n.y;step();assert.equal(a.cargo[0],5)
a.cargo[1]=1
C.applyDamage(r,a,9999,a.x,a.y,false,{now:r.startsAt+1001})
assert.deepEqual(z.bank[0],[22.5,2.5,5])
assert.deepEqual(z.drops[0].cargo,[2.5,.5,0])
b.x=n.x;b.y=n.y;step();assert.deepEqual(b.cargo,[2.5,.5,0])
b.x=4200;b.y=2500;step();assert.deepEqual(z.bank[1],[22.5,2.5,5])
step(298);assert.ok(a.alive);assert.equal(a.spawnProtectedUntil,r.combatTime+1000)
z.bank[0]=[80,10,15];z.left=1;step()
Y.build(r,a,{fit:[1,2,-1,-1],seat:0,up:[false,false,false]})
assert.equal(a.spawnProtectedUntil,r.startsAt+1000)
r.combatTime=r.startsAt+2000
b.hp=300;step(60);assert.equal(b.hp,300)
b.x=1080;b.y=2500;a.x=800;a.y=2500
const h=z.rig
assert.equal(h.arm,0)
h.trigger=true;step(15);assert.equal(b.grabbed,true)
step(21);assert.equal(h.arm,0);assert.equal(b.x,905)
h.trigger=true;step();assert.equal(b.grabbed,false);assert.equal(b.x,1105)
assert.equal(h.front,264)
assert.equal(z.damage[0],0)
a.x=4200;step();assert.equal(z.damage[0],0)
a.x=3500;z.shots=[{kind:1,x:4100,y:2500,speed:1650,a:0,life:30,dmg:215}];step()
assert.equal(z.core.hp,3935.5);assert.equal(z.damage[0],64.5);assert.equal(a.maxHp,1440)
C.resetRound(r,true);z=r.control;map.use(r.map,r.walls)
assert.equal(a.mule,false)
for(const load of [[20,0,0],[0,4,0],[0,0,3],[5,1,0],[5,1,0]]){
 a.cargo=load.slice();step()
}
assert.equal(a.credits,6)
assert.deepEqual(z.bank[0],[50,8,8])
a.cargo=[10,0,0];step();assert.equal(a.credits,7)
a.cargo=[10,0,0];step();assert.equal(a.credits,8)
a.cargo=[40,0,0];Y.loss(r,a);assert.equal(a.credits,9)
assert.deepEqual(z.drops[0].cargo,[20,0,0])
console.log('Scrapyard checks passed')
// Ten rounds from each sentry and six reactor bolts every twelve seconds.
z.left=1;step()
Y.build(r,a,{fit:[0,-1,-1,-1],seat:0,up:[false,false,false]})
r.combatTime=r.startsAt+2000
z.rig.last=1e9;a.x=3650;a.y=2500;a.hp=a.maxHp=10000
b.alive=false;b.respawnAt=1e9
step(120)
const original=C.applyDamage;let raw=0
C.applyDamage=(r,p,amount,...args)=>{if(p===a)raw+=amount;return original(r,p,amount,...args)}
const start=a.hp
step(720)
assert.equal(raw,112*12);assert.equal(start-a.hp,20*Math.round(48*.92)+6*Math.round(64*.92))
z.core.hp=0;step(120)
const alone=a.hp;raw=0
step(720)
assert.equal(raw,80*12);assert.equal(alone-a.hp,20*Math.round(48*.92));C.applyDamage=original
assert.ok(!z.core.charge)
const {driveMule}=require('./motion.js')
const chassis={a:0,v:0,up:[false,false,false]},pos={x:2450,y:2500,stunnedUntil:Infinity,snaredUntil:Infinity}
const run=(n,turn,gas)=>{while(n--)driveMule(pos,chassis,turn,gas)}
run(1,1,1);assert.ok(chassis.steer>0&&chassis.steer<1)
assert.ok(chassis.a>0&&pos.x>2450)
run(30,0,1);assert.equal(chassis.v,240)
run(16,0,-1);assert.ok(chassis.v<0)
run(30,0,-1);assert.equal(chassis.v,-240)
run(18,0,0);assert.equal(chassis.v,0)
console.log('Base DPS and Mule handling checks passed')
for(const [front,damage] of [[-1,70],[0,100]]){
 C.resetRound(r,true);z=r.control;map.use(r.map,r.walls)
 z.bank[0]=[80,10,15];z.left=1;step()
 Y.build(r,a,{fit:[0,front,-1,-1],seat:0,up:[false,false,false]})
 r.combatTime=r.startsAt+2000
 z.rig.last=1e9
 a.input={x:0,y:-1};b.x=a.x+96;b.y=a.y
 const hp=b.hp
 step()
 assert.equal(hp-b.hp,Math.round(damage*.92))
 assert.ok(b.toss);assert.equal(b.toss.end-z.elapsed,30)
 assert.ok(z.rig.v>0)
 C.action(r,b,{type:'shoot',angle:0,life:b.life},r.combatTime)
 assert.equal(r.bullets.length,0)
 step(29);assert.ok(b.toss)
 step();assert.equal(b.toss,null);assert.ok(b.y>2570)
 b.x=a.x+300;b.y=a.y;step()
 b.x=a.x+96;step();assert.equal(b.toss,null)
 for(let i=0;i<95;i++){b.x=a.x+80;step()}
 assert.equal(b.toss,null)
 b.x=a.x+180;step();b.x=a.x+96;step();assert.ok(b.toss)
 C.applyDamage(r,b,9999,b.x,b.y,false,{now:r.combatTime})
 assert.equal(b.respawnAt-z.elapsed,420)
}
for(let i=0;i<3;i++){
 C.resetRound(r,true);z=r.control;z.elapsed=i*2400
 C.applyDamage(r,a,9999,a.x,a.y,false,{now:r.startsAt+1200})
 assert.equal(a.respawnAt-z.elapsed,300+i*60)
}
console.log('Ramming and respawn checks passed')
