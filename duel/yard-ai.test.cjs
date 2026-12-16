const test=require('node:test')
const assert=require('node:assert/strict')
const crew=require('./yard-ai.cjs')
const yard=require('./yard.cjs')
const map=require('./map.js')

function road(side=0,rocks=[]){
  const walls=map.freshWalls('scrapyard')
  map.setRocks(walls,rocks)
  map.use('scrapyard',walls)
  const rig={a:side?Math.PI:0,id:'m'}
  const p={x:2500,y:2500,team:side,id:rig.id}
  const r={control:{side,elapsed:10,rig,shots:[]},players:new Map([[p.id,p]]),rocks,bullets:[]}
  const base={x:side?800:4200,y:2500,core:true}
  const open=o=>!map.hit(p.x,p.y,o.x,o.y)
  const plan=(list=[base],bumper=false)=>crew.plan(r,p,base,list,null,open,bumper)
  return {p,r,rig,base,plan}
}

for(const side of [0,1]){
  test('Mule clears the center barricade on side '+side,()=>{
    const bar={kind:'barricade',id:'bar0',s:90,hp:500,x:side?1220:3780,y:2500}
    const {plan,p,rig}=road(side,[bar])
    p.x=side?1700:3300
    rig.stuck=15
    const move=plan()
    assert.equal(move.target,bar)
    assert.ok(move.gas>0 && Math.abs(move.turn)<.01)
  })
  test('Crew enters gate, holds one turret and closes only with bumper on side '+side,()=>{
    const {plan,p,rig,base}=road(side)
    const a={x:side?955:4045,y:2280}, b={...a,y:2720}
    p.x=side?1340:3660
    assert.ok(plan([base,a,b]).gas>0)
    p.x=side?1015:3985
    rig.a=Math.atan2(a.y-p.y,a.x-p.x)
    assert.equal(plan([base,a,b]).target,a)
    assert.equal(plan([b,a,base]).target,a)
    assert.equal(plan([a,b,base]).gas,0)
    assert.ok(plan([a,b,base],true).gas>0)
    assert.equal(plan([b,base]).target,b)
    assert.equal(plan([base]).target,base)
  })
}

test('A stalled driver reverses briefly, then resumes advancing',()=>{
  const {plan,rig,r}=road()
  rig.stuck=12
  assert.ok(plan().gas<0)
  r.control.elapsed+=30
  assert.ok(plan().gas>0)
})

test('Crew leads ordinary motion but ignores teleports and blocked predictions',()=>{
  const p={x:0,y:0},t={x:600,y:0,fromX:600,fromY:-4}
  assert.ok(crew.aim(p,t,950,()=>true)>crew.aim(p,t,1650,()=>true))
  assert.equal(crew.aim(p,t,950,()=>false),0)
  assert.equal(crew.aim(p,{...t,fromY:300},950,()=>true),0)
})

test('Shield ignores allies, misses and outgoing rounds, then faces the earliest impact',()=>{
  const {p,r}=road()
  r.players.set('ally',{team:0})
  const round={x:2300,y:2500,owner:'enemy',angle:0,vx:600,vy:0}
  r.bullets=[{...round,owner:'ally'},{...round,y:2600}]
  r.control.shots=[{x:2600,y:2500,a:0,speed:900,kind:3}]
  assert.equal(crew.incoming(r,p),undefined)
  const quick={x:2800,y:2500,a:Math.PI,speed:1500,kind:5}
  r.bullets.push(round)
  r.control.shots.push(quick)
  assert.equal(crew.incoming(r,p),quick)
})

test('Defenders take separate clear positions within their own reach',()=>{
  const {r,p}=road()
  const goal=(lane,range)=>yard.goal(r,{team:1,lane,x:3050,y:2500},range)
  const a=goal(0,1000),b=goal(1,1000),c=goal(0,220)
  assert.ok(a.y<p.y&&b.y>p.y)
  assert.ok(Math.hypot(c.x-p.x,c.y-p.y)<220 && c.x>p.x)
  for(const q of [a,b,c])assert.ok(map.clear(q.x,q.y,32)&&!map.hit(p.x,p.y,q.x,q.y))
})

test('A loaded bot does not strand the Power Cell or interrupt a teammate channel',()=>{
  const a={id:'a',bot:true,team:0,x:2490,y:2500,alive:true,hp:500,maxHp:500,cargo:[5,0,0]}
  const b={...a,id:'b',x:2650,cargo:[0,0,0]}
  const cell={x:2500,y:2500,state:'live'}
  const r={players:new Map([[a.id,a],[b.id,b]]),control:{cell}}
  assert.equal(yard.goal(r,b),cell)
  cell.channel=b.id
  a.cargo[0]=0
  assert.equal(yard.goal(r,b),cell)
  Object.assign(cell,{channel:null,state:'carried',carrier:a.id})
  assert.equal(yard.goal(r,b),a)
})

test('The selected Mule seat obeys player input while the other seats assist',()=>{
  const combat=require('./combat.cjs')
  const r={players:new Map(),map:'scrapyard',teamSize:3,mode:'scrapyard',started:true,live:true,botLevel:'normal'}
  const p=combat.makePlayer(null,'soldier',0,0,3,r.map)
  r.players.set(p.id,p)
  combat.resetRound(r,true)
  const z=r.control
  z.bank[0]=[200,20,20]
  z.left=1
  r.combatTime=r.startsAt
  yard.step(r,combat.respawn)
  yard.build(r,p,{fit:[0,0,-1,0],seat:0,up:[false,false,false]})
  r.combatTime=r.startsAt+2000
  p.input={x:0,y:1,angle:1.25,fire:false}
  yard.step(r,combat.respawn)
  assert.ok(z.rig.v<0)
  z.rig.seat=1
  z.rig.last=-100
  yard.step(r,combat.respawn)
  assert.equal(z.rig.gun,1.25)
  assert.equal(z.rig.last,-100)
  z.rig.seat=2
  p.input.fire=true
  yard.step(r,combat.respawn)
  assert.equal(z.rig.shield,1.25)
  assert.ok(z.rig.active)
})
