const assert=require('node:assert/strict'),C=require('./combat.cjs'),Y=require('./yard.cjs'),map=require('./map.js')
const {T}=Y
const r={players:new Map(),map:'scrapyard',teamSize:3,mode:'scrapyard',started:true,live:true,botLevel:'normal'}
const a=C.makePlayer(null,'soldier',0,0,3,r.map),b=C.makePlayer(null,'soldier',1,0,3,r.map)
for(const p of [a,b])r.players.set(p.id,p)
let z
function fresh(){C.resetRound(r,true);z=r.control;map.use(r.map,r.walls);r.combatTime=r.startsAt}
function step(n=1){while(n--){r.combatTime+=1000/60;Y.step(r,C.respawn)}}
const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
const inRect=(p,o)=>p.x>=o.x&&p.x<=o.x+o.w&&p.y>=o.y&&p.y<=o.y+o.h
fresh()

// Map: compact, every point of interest open, a straight road between bases.
const L=map.scrapyard
assert.equal(L.bounds.h,1500)
for(const v of L.vents)assert.ok(map.clear(v.x,v.y,125))
for(const t of L.teleporters)for(const q of [t.pad,t.exit])assert.ok(map.clear(q.x,q.y,50))
assert.ok(map.clear(L.cell.x,L.cell.y,60))
for(let x=600;x<=4400;x+=10)assert.ok(map.clear(x,2500,46),'road '+x)

// Spawn protection and base repair.
a.hp=100
C.applyDamage(r,a,300,a.x,a.y,false,{now:r.startsAt+999})
assert.equal(a.hp,100)
step(60);assert.equal(a.hp,100+Math.floor(a.maxHp*.2))

// Circuits and ingots in the middle, screws around it.
assert.equal(z.nodes.length,16)
for(const n of z.nodes){
 assert.ok(map.clear(n.x,n.y,30))
 assert.ok(inRect(n,n.k?L.core:L.ring))
 assert.ok(gap(n,L.cell)>=140)
}

// Banking feeds the team bank and pays no credits. Death drops half.
const n=z.nodes.find(n=>n.k===0)
a.x=n.x;a.y=n.y;step();assert.equal(a.cargo[0],5)
a.cargo[1]=1
C.applyDamage(r,a,9999,a.x,a.y,false,{now:r.startsAt+1001})
assert.deepEqual(z.bank[0],[22.5,2.5,5])
assert.deepEqual(z.drops[0].cargo,[2.5,.5,0])
assert.equal(a.credits,0)
assert.equal(b.credits,0)
assert.equal(a.respawnAt-z.elapsed,8*60)
b.x=n.x;b.y=n.y;step();assert.deepEqual(b.cargo,[2.5,.5,0])
b.x=4200;b.y=2500;step();assert.deepEqual(z.bank[1],[22.5,2.5,5]);assert.equal(b.credits,0)
step(8*60);assert.ok(a.alive)
console.log('Map and gathering checks passed')

// Respawns grow from 8 s to 11 s as gathering goes on.
for(const [left,delay] of [[T.gather,8],[T.gather-1800,9],[T.gather-5400,11],[10,11]]){
 z.left=left;assert.equal(Y.respawnDelay(z),delay*60)
}

// Power cell: a countdown, then the exact center at 60 s, a 2 s pickup, and banking.
fresh()
for(const p of [a,b]){p.x=p.team?4200:800;p.y=2500}
z.left=T.gather-10;step();assert.equal(z.cell.state,'wait');assert.equal(z.cell.in,T.cellAt-10)
z.left=T.gather-T.cellAt+1;step();assert.equal(z.cell.state,'wait');step();assert.equal(z.cell.state,'live')
assert.deepEqual([z.cell.x,z.cell.y],[2500,2500])
a.x=2500;a.y=2500;step(T.cellChannel-1);assert.equal(z.cell.state,'live')
step();assert.equal(z.cell.state,'carried');assert.ok(a.cell)
a.x=2300;step();assert.equal(z.cell.x,2300)
C.applyDamage(r,a,9999,a.x,a.y,false,{now:r.combatTime})
assert.equal(z.cell.state,'live');assert.ok(!a.cell);assert.equal(z.cell.x,2300)
b.x=2300;b.y=2500;step(T.cellChannel);assert.equal(z.cell.state,'carried');assert.ok(b.cell)
b.x=4200;step();assert.equal(z.cell.state,'banked');assert.equal(z.cell.team,1)
assert.ok(Y.HARDWARE.includes(z.hardware[1]));assert.equal(z.hardware[0],null)
console.log('Power cell checks passed')

// Teleporters open at 45 s left, only for their own team, one way.
fresh()
const pad=L.teleporters[0]
z.left=T.teleport+2;a.x=pad.pad.x;a.y=pad.pad.y;step();assert.equal(a.x,pad.pad.x)
step(2);assert.deepEqual([a.x,a.y],[pad.exit.x,pad.exit.y])
b.x=pad.pad.x;b.y=pad.pad.y;step();assert.equal(b.x,pad.pad.x)
a.x=pad.exit.x+10;a.y=pad.exit.y;step();assert.equal(a.x,pad.exit.x+10)
console.log('Teleporter checks passed')

// Assembly: shared materials buy offense and defense together.
fresh()
z.bank[0]=[80,10,15];z.left=1;step()
assert.equal(z.stage,'build')
const def={guns:[1,2],plate:true,shield:true,tracking:true,barricades:true}
Y.build(r,a,{type:'assemble',fit:[1,2,-1,-1],seat:0,up:[false,false,false],def})
assert.equal(z.stage,'build','over budget: 75 screws of 80, plus 35 for defenses')
Y.build(r,a,{type:'assemble',fit:[0,-1,-1,-1],seat:0,up:[false,false,false],def})
assert.equal(z.stage,'attack')
assert.deepEqual(r.blue.def,def)
assert.equal(z.left,T.assault)
assert.equal(a.maxHp,T.muleHp)
// The bots' base defends this assault with what they could afford.
assert.equal(z.guns.length,2)
console.log('Assembly checks passed')

// Defense: reinforced structures still score the same in total.
fresh()
z.bank[0]=[80,10,15];z.left=1;step()
Y.build(r,a,{type:'assemble',fit:[0,-1,-1,-1],seat:0,up:[false,false,false]})
// Swap in a reinforced, shielded, tracking base for the red side.
const strong={guns:[0,0],plate:true,shield:true,tracking:false,barricades:false}
for(const u of [...z.guns,z.core]){u.max*=1.25;u.hp=u.max}
z.core.shield=z.core.shieldMax=Y.DEFENSE.shield.hp
r.combatTime=r.startsAt+2000
z.rig.last=1e9;a.x=3500;a.y=2500
z.shots=[{kind:1,x:4100,y:2500,speed:1650,a:0,life:30,dmg:215}];step()
assert.equal(z.core.shield,Y.DEFENSE.shield.hp-64.5);assert.equal(z.damage[0],0)
z.core.shield=0
z.shots=[{kind:1,x:4100,y:2500,speed:1650,a:0,life:30,dmg:215}];step()
assert.equal(z.core.hp,5000-64.5);assert.equal(z.damage[0],51.6)
void strong
console.log('Defense scoring checks passed')

// Base fire: ten cannon rounds from each sentry and six reactor bolts per 12 s.
fresh()
z.bank[0]=[80,10,15];z.left=1;step()
Y.build(r,a,{fit:[0,-1,-1,-1],seat:0,up:[false,false,false]})
for(const u of z.guns){u.type='cannon';u.range=790;u.lead=false}
z.core.range=790;z.core.shield=0
r.rocks=[];map.setRocks(r.walls,[]);map.use(r.map,r.walls)
r.combatTime=r.startsAt+2000
z.rig.last=1e9;a.x=3970;a.y=2500;a.hp=a.maxHp=10000;z.rig.parts=null
b.alive=false;b.respawnAt=1e9
step(120)
const original=C.applyDamage;let raw=0
C.applyDamage=(r,p,amount,...args)=>{if(p===a)raw+=amount;return original(r,p,amount,...args)}
const begin=a.hp
step(720)
assert.equal(raw,112*12);assert.equal(begin-a.hp,20*Math.round(48*.92)+6*Math.round(64*.92))
// Smoke on the Mule blinds every turret and the reactor.
r.fields.push({mode:'smoke',x:a.x,y:a.y,radius:150,born:r.combatTime,end:r.combatTime+1e6})
step(60);raw=0;step(720);assert.equal(raw,0)
r.fields=[]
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
console.log('Base fire, smoke and Mule handling checks passed')

function assault(fit,place=()=>{}){
 fresh();z.bank[0]=[200,20,20];z.left=1;step()
 Y.build(r,a,{fit,seat:0,up:[false,false,false]})
 r.rocks=[];map.setRocks(r.walls,[]);map.use(r.map,r.walls)
 r.combatTime=r.startsAt+2000
 z.rig.last=1e9;z.guns.forEach(u=>u.hp=0);z.core.range=0
 b.alive=true;place()
}
// Ramming: damage grows with speed.
for(const [front,full] of [[-1,70],[0,100]]){
 assault([0,front,-1,-1])
 a.input={x:0,y:-1};b.x=a.x+96;b.y=a.y
 const hp=b.hp
 step()
 assert.equal(hp-b.hp,Math.round(Math.round(full*.5)*.92))
 assert.ok(b.toss);assert.equal(b.toss.end-z.elapsed,30)
 C.action(r,b,{type:'shoot',angle:0,life:b.life},r.combatTime)
 assert.equal(r.bullets.length,0)
 step(30);assert.equal(b.toss,null)
 b.x=a.x+600;step(40);b.y=a.y;b.x=a.x+96;b.ramReady=0
 const before=b.hp;step()
 assert.equal(before-b.hp,Math.round(Math.round(full*Math.min(1.25,.5+.5*z.rig.before/240))*.92))
 C.applyDamage(r,b,9999,b.x,b.y,false,{now:r.combatTime})
 assert.equal(b.respawnAt-z.elapsed,420)
}
console.log('Ramming checks passed')

// Parts: hits from the side stop the tracks for 6 s, then they come back at half.
assault([0,0,-1,-1])
b.alive=false;b.respawnAt=1e9
const side={x:a.x,y:a.y+200}
for(let i=0;i<4;i++)C.applyDamage(r,a,80,side.x,side.y,false,{now:r.combatTime})
assert.equal(z.rig.parts.tracks.down,T.partDown)
assert.equal(z.rig.parts.gun.hp,T.partHp);assert.equal(z.rig.parts.arm.hp,T.partHp)
const x0=a.x;a.input={x:0,y:-1};step(60);assert.equal(a.x,x0)
step(T.partDown-60);assert.equal(z.rig.parts.tracks.down,0);assert.equal(z.rig.parts.tracks.hp,T.partHp/2)
step(30);assert.ok(a.x>x0)
// Front hits wear the attachment, rear hits the weapon. // The bumper halves frontal hits.
C.applyDamage(r,a,2*T.partHp,a.x+200,a.y,false,{now:r.combatTime});assert.equal(z.rig.parts.arm.down,T.partDown)
C.applyDamage(r,a,T.partHp,a.x-200,a.y,false,{now:r.combatTime});assert.equal(z.rig.parts.gun.down,T.partDown)
console.log('Component damage checks passed')

// The bumper breaks cover it hits at speed.
assault([0,0,-1,-1],()=>{a.x=1460;a.y=2200;z.rig.a=a.angle=-Math.PI/2})
const intact=r.walls.code
a.input={x:0,y:-1};step(90)
assert.notEqual(r.walls.code,intact)
console.log('Ram breaks cover checks passed')

// Grapple: fire throws far, the dash key pins, and a pin into a wall kills.
assault([0,2,-1,-1],()=>{b.x=a.x+200;b.y=a.y})
a.input={fire:true};step(15);assert.ok(b.grabbed)
a.input={};step(21)
a.input={fire:true};step();assert.ok(!b.grabbed);assert.ok(b.toss?.air)
const start=b.x;step(40);assert.ok(b.x-start>350,'thrown '+(b.x-start))
assert.equal(z.rig.front,T.grabCd-76)
assault([0,2,-1,-1],()=>{a.x=1480;a.y=2330;z.rig.a=a.angle=-Math.PI/2;b.x=1480;b.y=2160})
z.rig.trigger=true;step(15);assert.ok(b.grabbed)
step(21);z.rig.trigger=true;step();assert.ok(z.rig.claw.pin)
a.input={x:0,y:-1}
for(let i=0;i<T.pinTime&&b.alive;i++)step()
assert.ok(!b.alive,'pinned into the wall')
console.log('Grapple checks passed')

// Hardware: guided salvo, backdoor hack and a gravity well.
assault([0,-1,-1,-1],()=>{z.rig.hw='hshsb';z.rig.hwCd=0;b.x=a.x+500;b.y=a.y})
step();assert.equal(z.shots.filter(s=>s.kind===6).length,6);assert.equal(z.rig.hwCd,600)
assault([0,-1,-1,-1],()=>{z.rig.hw='backdoor';z.rig.hwCd=0;z.guns[0].hp=500;a.x=3980;a.y=2500;b.x=4100;b.y=2650})
step();assert.ok(z.guns[0].hacked>z.elapsed)
assault([0,-1,-1,-1],()=>{z.rig.hw='flux';z.rig.hwCd=0;b.x=a.x+400;b.y=a.y})
step();assert.equal(z.wells.length,1)
const well={...z.wells[0]};b.x=well.x+200;b.y=well.y
step(45);const d0=gap(b,well);step(30);assert.ok(gap(b,well)<d0)
console.log('Hardware checks passed')

// Rounds: 6 credits each, a 20 s buy phase from round 2, three rounds in all.
fresh()
assert.equal(z.round,1)
z.left=1;step();z.left=1;Y.pause(r)
assert.equal(z.stage,'attack')
z.left=1;step();assert.equal(z.stage,'break');z.left=1;Y.pause(r);assert.equal(z.stage,'defend')
z.left=1;step();z.left=1;Y.pause(r)
assert.equal(z.round,2);assert.equal(z.stage,'shop');assert.equal(z.left,T.shop)
assert.equal(a.credits,6);assert.equal(b.credits,6);assert.ok(!a.mule&&!b.mule)
const price=require('./loadouts.js').price(a,'treads')
C.shopAction(r,a,{type:'buy',item:'treads',round:r.round,life:a.life})
assert.equal(a.credits,6-price)
assert.ok(a.items.includes('treads'))
z.left=1;Y.pause(r);assert.equal(z.stage,'gather');assert.equal(z.cell.state,'wait')
for(let round=2;round<=3;round++){
 z.left=1;step();z.left=1;Y.pause(r);z.left=1;step();z.left=1;Y.pause(r);z.left=1;step();z.left=1;Y.pause(r)
 if(round<3){z.left=1;Y.pause(r)}
}
assert.equal(z.stage,'result');assert.equal(z.history.length,3)
assert.ok(a.items.includes('treads'),'items persist')
// Play again from the results panel starts a new match: round 1, fresh bank, no old items.
C.resetRound(r,true);assert.equal(r.control.round,1);assert.notEqual(r.control.stage,'result');assert.deepEqual(r.control.bank[0],[20,2,5]);assert.ok(!a.items.includes('treads'),'new match clears items');z=r.control;map.use(r.map,r.walls);r.combatTime=r.startsAt
console.log('Round checks passed')

// Pilots share the Mule: each takes the seat they claimed and controls it.
{
 const f=C.makePlayer(null,'scout',0,1,3,r.map);f.name='Friend';r.players.set(f.id,f)
 fresh()
 z.bank[0]=[80,10,15];z.left=1;step()
 Y.build(r,f,{type:'saveFit',fit:[0,-1,-1,-1],seat:0,up:[false,false,false]})
 Y.build(r,a,{type:'saveFit',fit:[0,-1,-1,-1],seat:0,up:[false,false,false]})
 assert.equal(z.claims[f.id],0,'the first claim on a seat keeps it');assert.equal(z.claims[a.id],undefined)
 Y.build(r,a,{type:'assemble',fit:[0,-1,-1,-1],seat:1,up:[false,false,false]})
 assert.ok(f.mule&&!a.mule,'the driver carries the Mule')
 assert.deepEqual(z.rig.crew,[f.id,a.id,null])
 assert.ok(a.rider&&!a.alive);assert.equal(z.rig.seat,0)
 r.combatTime=r.startsAt+2000;z.rig.last=-100;z.guns.forEach(u=>u.hp=0);z.core.range=0;b.alive=false;b.respawnAt=1e9
 // The gunner aims and fires from their own input. The driver drives.
 a.input={angle:1.2,fire:true,x:0,y:0};f.input={x:0,y:-1,angle:0}
 const x0=f.x;step(20)
 assert.equal(z.rig.gun,1.2);assert.ok(z.shots.some(s=>s.kind===0));assert.ok(f.x>x0)
 a.input={angle:1.2,fire:false};z.shots=[];z.rig.last=-100;step();assert.equal(z.shots.length,0)
 assert.deepEqual(Y.structures(r,{team:0}).length,1)
 assert.deepEqual(Y.structures(r,{team:1}).length,0)
 const u=z.core,hp=u.hp
 Y.strike(r,u,100);assert.equal(hp-u.hp,30);assert.equal(z.damage[0],30)
 r.players.delete(f.id)
 console.log('Shared Mule crew checks passed')
}

// The Mule's hull is solid: tanks stop at it, and it pushes out any it drives into.
{
 const {move,obstacles,muleGap}=require('./motion.js')
 fresh();z.bank[0]=[80,10,15];z.left=1;step()
 Y.build(r,a,{fit:[0,-1,-1,-1],seat:0,up:[false,false,false]})
 r.combatTime=r.startsAt+2000;z.rig.last=1e9;z.guns.forEach(u=>u.hp=0);z.core.range=0
 a.x=2000;a.y=2500;a.bodyAngle=z.rig.a=0
 for(const ally of [false,true]){
  b.team=ally?0:1;b.alive=true;b.x=2000+69+30+40;b.y=2500
  for(let i=0;i<60;i++)move(b,{x:-1,y:0,angle:Math.PI},obstacles(b,[a],r.combatTime),240)
  assert.ok(muleGap(a,b.x,b.y)>=29.9,'stopped at the hull, ally '+ally)
 }
 b.team=1;b.x=2000;b.y=2500+42+10;step()
 assert.ok(muleGap(a,b.x,b.y)>=29.9,'pushed clear')
 console.log('Mule hull checks passed')
}

// A kill heals the killer: 25% of max health, or 10% for the Mule.
{
 fresh()
 a.hp=100;b.alive=true
 C.applyDamage(r,b,9999,b.x,b.y,false,{by:a,now:r.combatTime+2000})
 assert.ok(!b.alive);assert.equal(a.hp,100+Math.round(a.maxHp*.25))
 console.log('Heal on kill checks passed')
}
