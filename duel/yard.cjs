const {driveMule,muleGap}=require('./motion.js')
const map=require('./map.js')
const Walls=require('./walls.cjs')
const all=r=>[...r.players.values()],gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y),angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x)
const bases=[{x:800,y:2500},{x:4200,y:2500}]
const empty=()=>[0,0,0]
const home=(p)=>Math.abs(p.x-bases[p.team].x)<=225&&Math.abs(p.y-2500)<=310
// Kai's Scrapyard rework (2026-12-15). Values marked PLACEHOLDER had no number
// in Kai's doc and wait for his tuning. All times are 60 Hz ticks.
const T={
 rounds:3,          // PLACEHOLDER: rounds per match
 shop:1200,         // 20 s buy phase before gathering, from round 2
 gather:7200,       // 120 s gathering
 build:2700,        // 45 s assembly
 assault:3600,      // 60 s assault and defense (was 45 s)
 pause:180,         // 3 s between phases
 cellAt:3600,       // the power cell spawns 60 s into gathering
 cellChannel:60,    // 1 s to pick the cell up (Jacob halved pickups)
 teleport:2700,     // teleporters open with 45 s of gathering left
 credits:6,         // every player, after each completed round
 muleHp:1680,       // PLACEHOLDER: was 1440 for a 45 s assault
 frameHp:168,       // PLACEHOLDER: Frame upgrade, was +144
 turretHp:1000,     // PLACEHOLDER: was 900
 coreHp:4000,
 partHp:300,        // PLACEHOLDER: health of tracks, weapon and attachment
 partDown:360,      // PLACEHOLDER: 6 s disabled, then back at half health
 grabCd:360,        // grapple cooldown shared by throw and pin (6 s, Kai)
 pinTime:150,       // PLACEHOLDER: 2.5 s pin limit
 slam:150,          // PLACEHOLDER: speed needed for a pinned wall kill
}
// What a base is worth in score, whatever its defenses add.
const WORTH={turret:900,core:4000,total:5800}
const prices=[[20,30,25],[15,25,20],[20,20,15],[6,10,8]]
// Defensive options, priced in [screws, circuits, ingots]. PLACEHOLDER costs and stats.
const DEFENSE={
 guns:[
  {id:'cannon',name:'Heavy cannon',cost:[0,0,0],cd:72,speed:760,dmg:48,kind:3},
  {id:'rapid',name:'Rapid-fire',cost:[15,0,0],cd:14,speed:1000,dmg:14,kind:3},
  {id:'guided',name:'Guided missiles',cost:[20,1,0],cd:120,speed:560,dmg:70,kind:7},
  {id:'disruptor',name:'Disruptor',cost:[10,2,0],cd:90,speed:900,dmg:22,kind:8},
 ],
 plate:{name:'Reactor reinforcement',cost:[0,0,5],bonus:.25},
 shield:{name:'Reactor shielding',cost:[0,3,0],hp:600},
 tracking:{name:'Tracking',cost:[0,2,0],range:950},
 barricades:{name:'Barricades',cost:[10,0,0],hp:500},
}
const HARDWARE=['flux','hshsb','backdoor']
const noDefense=()=>({guns:[0,0],plate:false,shield:false,tracking:false,barricades:false})
function defenseCost(d){
 const c=empty(),add=v=>v.forEach((n,i)=>c[i]+=n)
 d.guns.forEach(g=>add(DEFENSE.guns[g].cost))
 for(const k of ['plate','shield','tracking','barricades'])if(d[k])add(DEFENSE[k].cost)
 return c
}
function fitCost(fit,up){
 const costs=fit.map((j,i)=>prices[i][j]||0)
 return [costs[0]+costs[1]+costs[2],costs[3],up.filter(Boolean).length*5]
}
const within=(c,b)=>c.every((v,i)=>v<=b[i]+1e-9)
const sum=(a,b)=>a.map((v,i)=>v+b[i])
function inRect(x,y,[l,t,w,h]){return x>=l&&x<=l+w&&y>=t&&y<=t+h}
const rect=o=>[o.x,o.y,o.w,o.h]
function place(z,n){
 const L=map.scrapyard
 for(let tries=0;tries<300;tries++){
  // Circuits and ingots sit in the middle. Screws fill the ring around it.
  const area=n.k?L.core:L.ring
  const x=Math.round(area.x+Math.random()*area.w),y=Math.round(area.y+Math.random()*area.h),q={x,y}
  if(!n.k&&inRect(x,y,rect(L.core))&&Math.random()<.7)continue
  if(!map.clear(x,y,65)||bases.some(b=>gap(b,q)<505)||gap(L.cell,q)<140||z.nodes.some(o=>o!==n&&gap(o,q)<165))continue
  if(L.teleporters.some(t=>gap(t.exit,q)<120))continue
  Object.assign(n,{x,y,ready:0,progress:0,carrier:null})
  return
 }
 n.ready=z.elapsed+1
}
function start(r){
 r.blue=null
 const z=r.control
 Object.assign(z,{round:1,rounds:T.rounds,bank:[[20,2,5],[20,2,5]],damage:[0,0],history:[],hardware:[null,null]})
 gatherStart(r)
}
function gatherStart(r){
 const z=r.control
 Object.assign(z,{stage:'gather',left:T.gather,nodes:[],events:[],drops:[],wells:[],dealt:0,rig:null,focus:null,teleport:false,
  cell:{...map.scrapyard.cell,state:'wait',in:T.cellAt,progress:0,carrier:null,team:null},claims:{},roundDamage:z.roundDamage||[0,0]})
 for(const p of all(r)){p.mule=false;p.cargo=empty();p.returning=false;p.task=null;p.repair=0;p.cell=false;p.teleAt=0}
}
// Between rounds: everyone back at base in their own tank, then the buy phase.
function nextRound(r){
 const z=r.control,{respawn}=require('./combat.cjs')
 z.round++
 r.walls=map.freshWalls(r.map);r.rocks=[];map.setRocks(r.walls,[]);map.use(r.map,r.walls)
 for(let k of ['bullets','fields','grenades','missiles','picks','hive','trips','panes','decoys','trails'])r[k]=[]
 for(const p of all(r)){
  const s=p.saved||{classId:p.classId,items:p.items,credits:p.credits}
  p.classId=s.classId
  respawn(p,{items:s.items,credits:s.credits+T.credits,kills:s.kills??p.kills,deaths:s.deaths??p.deaths,matchStats:s.matchStats??p.matchStats},r.map)
  Object.assign(p,map.spawnPoint('scrapyard',p.team,3,p.lane||0))
  p.saved=null
 }
 z.roundDamage=[0,0];z.hardware=[null,null];r.blue=null
 gatherStart(r)
 z.stage='shop';z.left=T.shop
}
function goal(r,p){
 const z=r.control
 if(z.rig)return r.players.get(z.rig.id)
 const b=bases[p.team],loaded=p.cargo.some(Boolean)
 if(p.cell)return b
 const cell=z.cell
 if(cell&&['live','carried'].includes(cell.state)){
  const holder=cell.carrier&&r.players.get(cell.carrier)
  // The nearest bot goes for the cell. Once a mate has it, one bot escorts.
  if(cell.state==='live'||holder?.team!==p.team){
   const mates=all(r).filter(o=>o.team===p.team&&o.alive&&o.bot&&!o.returning)
   const first=mates.sort((u,v)=>gap(u,cell)-gap(v,cell))[0]
   if(first===p&&!loaded)return cell
  }
 }
 if(p.hp<p.maxHp*.4||loaded&&(z.left<1200||p.cargo[0]>=10||p.cargo[1]>=2||p.cargo[2]>=2||p.cargo.filter(Boolean).length>1))p.returning=true
 if(p.returning)return b
 const choices=z.nodes.filter(n=>!n.ready).concat(z.drops)
 const hold=choices.find(n=>n.carrier===p.id)
 if(hold)return hold
 const mates=all(r).filter(o=>o.team===p.team&&o.alive)
 const player=mates.find(o=>!o.bot)
 const escort=mates.find(o=>o.returning&&o.cargo.some(Boolean)&&gap(p,o)<380&&!home(o))
 if(escort&&!loaded&&p.lane===1)return escort
 const focus=z.focus
 if(!focus)return b
 // Take the teleporter out of base once it opens.
 const tp=map.scrapyard.teleporters[p.team]
 if(z.teleport&&!loaded&&gap(p,b)<420&&gap(tp.exit,focus)<gap(p,focus)-500)return tp.pad
 const anchor=player&&p.lane===1&&!home(player)&&gap(player,b)>500?player:focus
 const onRoute=choices.filter(n=>(n.k===0||n.cargo)&&gap(n,p)<580&&gap(n,p)+gap(n,anchor)<gap(p,anchor)+215&&!mates.some(o=>o.lane<p.lane&&o.task===n))
 if(onRoute.length)return onRoute.sort((a,b)=>gap(a,p)-gap(b,p))[0]
 const nearby=choices.filter(n=>gap(anchor,n)<485)
 const taken=n=>mates.some(o=>o!==p&&o.id===n.carrier)
 const available=nearby.filter(n=>!taken(n))
 const cost=n=>gap(n,p)+gap(n,anchor)*.65-(n.cargo?500:n.k===p.lane?180:0)
 if(available.length){
   const sorted=available.sort((a,b)=>cost(a)-cost(b))
   return sorted.find(n=>!mates.some(o=>o.bot&&o.lane<p.lane&&!o.returning&&o.task===n))||sorted[0]
 }
 if(loaded)return b
 const offset={x:anchor.x+(p.team?-1:1)*115,y:anchor.y+(p.lane===1?95:-95)}
 return map.clear(offset.x,offset.y,34)?offset:anchor
}
function rally(z){
 const choices=z.nodes.filter(n=>!n.ready).concat(z.drops)
 if(z.focus&&choices.includes(z.focus)&&z.elapsed<z.nextFocus)return
 const value=n=>choices.reduce((sum,o)=>sum+(gap(n,o)<450?(o.cargo?3:o.k?2:1):0),0)-Math.abs(n.x-2500)/450
 z.focus=choices.sort((a,b)=>value(b)-value(a))[0]
 z.nextFocus=z.elapsed+600
}
// Banking adds to the team's shared materials. Credits come only at round end.
function deposit(z,p,f=1){
 if(f===1)z.events.push({x:p.x,y:p.y,t:z.elapsed,label:'BANKED'})
 p.cargo.forEach((v,i)=>{z.bank[p.team][i]+=v*f;p.cargo[i]-=v*f})
}
function dropCell(z,p){
 if(!p.cell)return
 p.cell=false
 Object.assign(z.cell,{state:'live',x:p.x,y:p.y,carrier:null,progress:0})
 z.events.push({x:p.x,y:p.y,t:z.elapsed,label:'CELL DROPPED',cell:true})
}
function loss(r,p){
 const z=r.control
 if(z.stage!=='gather')return
 dropCell(z,p)
 if(!p.cargo.some(Boolean))return
 deposit(z,p,.5)
 z.drops.push({x:p.x,y:p.y,cargo:p.cargo,born:z.elapsed})
 p.cargo=empty()
}
// Seconds of gathering that have passed this round.
const gathered=z=>z.stage==='gather'?T.gather-z.left:0
function respawnDelay(z){
 if(z.rig)return 420
 return 60*(8+Math.min(3,Math.floor(gathered(z)/1800))) // PLACEHOLDER: 8 s rising to 11 s (was 5 to 7)
}
function powerCell(r,alive){
 const z=r.control,c=z.cell
 if(c.state==='wait'){
  c.in=Math.max(0,z.left-(T.gather-T.cellAt))
  if(!c.in){c.state='live';z.events.push({x:c.x,y:c.y,t:z.elapsed,label:'POWER CELL ONLINE',cell:true})}
  return
 }
 if(c.state==='live'){
  const near=alive.filter(o=>gap(o,c)<60).sort((a,b)=>gap(a,c)-gap(b,c))
  const p=near.find(o=>o.id===c.channel)||near[0]
  if(!p||p.id!==c.channel)c.progress=0
  c.channel=p?.id||null
  if(p&&++c.progress>=T.cellChannel){
   Object.assign(c,{state:'carried',carrier:p.id,progress:0,channel:null});p.cell=true
   z.events.push({x:c.x,y:c.y,t:z.elapsed,label:'CELL TAKEN',cell:true})
  }
  return
 }
 if(c.state==='carried'){
  const p=r.players.get(c.carrier)
  if(!p?.alive||!p.cell){c.state='live';c.carrier=null;return}
  c.x=p.x;c.y=p.y
  if(home(p)){
   p.cell=false
   Object.assign(c,{state:'banked',team:p.team,carrier:null})
   z.hardware[p.team]=p.team?HARDWARE[Math.floor(Math.random()*3)]:HARDWARE[0]
   z.events.push({x:p.x,y:p.y,t:z.elapsed,label:'POWER CELL BANKED',cell:true})
  }
 }
}
function teleporters(r,alive){
 const z=r.control
 z.teleport=z.left<=T.teleport
 if(!z.teleport)return
 for(const p of alive){
  const t=map.scrapyard.teleporters[p.team]
  if(p.mule||gap(p,t.pad)>45||p.teleAt>z.elapsed)continue
  const spot=[[0,0],[0,70],[0,-70],[70,0]].map(([dx,dy])=>({x:t.exit.x+dx,y:t.exit.y+dy})).find(q=>map.clear(q.x,q.y,32)&&!alive.some(o=>o!==p&&gap(o,q)<60))
  if(!spot)continue
  z.events.push({x:p.x,y:p.y,t:z.elapsed,label:'',tele:true})
  p.x=spot.x;p.y=spot.y;p.dashTicks=p.hopTicks=0;p.teleAt=z.elapsed+120
  z.events.push({x:p.x,y:p.y,t:z.elapsed,label:'',tele:true})
 }
}
function gather(r){
 const z=r.control,alive=all(r).filter(p=>p.alive)
 z.events=z.events.filter(e=>z.elapsed-e.t<42)
 if(!z.nodes.length)for(let k of [0,1,2])for(let i=0;i<[8,6,2][k];i++){
 const n={k};place(z,n);z.nodes.push(n)
 }
 for(const p of alive){
 if(home(p)){
 if(p.cargo.some(Boolean))deposit(z,p)
 p.repair=(p.repair||0)+p.maxHp
 p.hp=Math.min(p.maxHp,p.hp+Math.floor(p.repair/300));p.repair%=300
 if(p.hp>=p.maxHp)p.returning=false
 }
 }
 z.drops=z.drops.filter(d=>{
 const p=alive.filter(o=>gap(d,o)<60).sort((a,b)=>gap(a,d)-gap(b,d))[0]
 if(!p)return true
 d.cargo.forEach((v,i)=>p.cargo[i]+=v);return false
 })
 for(const n of z.nodes){
 if(n.ready){if(n.ready>z.elapsed)continue;place(z,n);if(n.ready)continue}
 const near=alive.filter(o=>gap(o,n)<60).sort((a,b)=>gap(a,n)-gap(b,n))
 const p=near.find(o=>o.id===n.carrier)||near[0]
 if(!p||p.id!==n.carrier)n.progress=0
 n.carrier=p?.id
 if(!p)continue
 if(++n.progress>=[1,90,240][n.k]){
 z.events.push({x:n.x,y:n.y,k:n.k,t:z.elapsed,label:['+5 SCREWS','+1 CIRCUIT','+2 INGOTS'][n.k]})
 p.cargo[n.k]+=[5,1,2][n.k];n.progress=0;n.carrier=null
 n.ready=z.elapsed+[2400,2400,240][n.k]
 }
 }
 powerCell(r,alive)
 teleporters(r,alive)
 rally(z)
 if(--z.left<=0){
  if(z.cell.state==='carried'){z.cell.state='lost';for(const p of all(r))p.cell=false}
  if(z.cell.state==='live'||z.cell.state==='wait')z.cell.state='lost'
  z.crew=all(r).filter(p=>!p.team&&p.bot).map(p=>p.name.replace(/^Bot /,""));z.plan=preset(z.bank[0],z.hardware[0]);z.stage='build';z.left=T.build
 }
}
// The bots' fit: the strongest Mule they can afford, then defenses with what is left.
function preset(b,hw=null){
 let f=[b[0]>=75?1:b[0]>=70?2:0,b[0]>=65?1:0,b[0]>=55?0:2,b[1]>=10?1:b[1]>=6?0:-1]
 if(b[0]<50)f[2]=-1
 if(b[0]<35)f[1]=-1
 const up=[5,10,15].map(c=>b[2]>=c)
 const def=noDefense()
 let left=b.map((v,i)=>v-fitCost(f,up)[i])
 const take=(cost,apply)=>{if(within(cost,left)){left=left.map((v,i)=>v-cost[i]);apply()}}
 take(DEFENSE.barricades.cost,()=>def.barricades=true)
 for(const i of [0,1])for(const g of [2,1,3])if(!def.guns[i])take(DEFENSE.guns[g].cost,()=>def.guns[i]=g)
 take(DEFENSE.shield.cost,()=>def.shield=true)
 take(DEFENSE.tracking.cost,()=>def.tracking=true)
 take(DEFENSE.plate.cost,()=>def.plate=true)
 return {fit:f,up,seat:1,def,hw}
}
function validDefense(d){
 return d&&Array.isArray(d.guns)&&d.guns.length===2&&d.guns.every(g=>Number.isInteger(g)&&g>=0&&g<DEFENSE.guns.length)&&
  ['plate','shield','tracking','barricades'].every(k=>typeof d[k]==='boolean')
}
function build(r,p,m){
 const z=r.control
 if(!z||z.stage!=='build'||p.bot||p.team)return
 const {fit,up,seat}=m,b=z.bank[0]
 if(!Array.isArray(fit)||fit.length!==4||!fit.every((x,i)=>Number.isInteger(x)&&x>=(i?-1:0)&&x<3)||!Array.isArray(up)||up.length!==3||!up.every(x=>typeof x==='boolean')||![0,1,2].includes(seat))return
 const def=m.def===undefined?noDefense():m.def
 if(!validDefense(def))return
 const hw=z.hardware[0]?(HARDWARE.includes(m.hw)?m.hw:z.hardware[0]):null
 if(!within(sum(fitCost(fit,up),defenseCost(def)),b))return
 // Only the crew lead, who drives the Mule entity, picks their seat.
 const lead=all(r).find(o=>!o.team&&!o.bot)
 // Every pilot claims a seat. The first claim on a seat keeps it.
 const claims=z.claims||={}
 if(!Object.entries(claims).some(([id,k])=>k===seat&&id!==p.id&&r.players.get(id)?.team===0&&!r.players.get(id)?.bot))claims[p.id]=seat
 r.blue={fit,up,seat:p===lead?seat:r.blue?.seat??z.plan?.seat??seat,def:{...def,guns:def.guns.slice()},hw};if(m.type!=="saveFit")launch(r,0)
}
function launch(r,side){
 const z=r.control,{respawn}=require('./combat.cjs')
 const q=side?preset(z.bank[1],z.hardware[1]):r.blue||preset(z.bank[0],z.hardware[0])
 const guard=side?(r.blue||preset(z.bank[0])).def:preset(z.bank[1]).def
 if(!side)z.hardware[0]=q.hw||z.hardware[0]
 const riders=all(r).filter(p=>p.team===side)
 // Pilots take the seats they claimed, then any free seat. Bots fill the rest.
 // Pilots beyond three seats escort the Mule in their own tanks.
 const pilots=riders.filter(p=>!p.bot),seats=[null,null,null],claims=z.claims||{}
 if(!side){
  const lead=pilots[0]
  if(lead&&!Object.values(claims).includes(q.seat))claims[lead.id]=q.seat
  for(const p of pilots){const k=claims[p.id];if([0,1,2].includes(k)&&!seats[k])seats[k]=p.id}
  for(const p of pilots)if(!seats.includes(p.id)){const k=seats.indexOf(null);if(k>=0)seats[k]=p.id}
 }
 const m=r.players.get(seats[0])||r.players.get(seats.find(Boolean))||riders[0]
 const bots=riders.filter(p=>p.bot&&p!==m)
 const names=seats.map(id=>id?r.players.get(id).name:(bots.shift()?.name||'Bot'))
 const crew=seats
 for(let k of ['bullets','fields','grenades','missiles','picks','hive','rocks','trips','panes','decoys','trails'])r[k]=[]
 for(let p of all(r)){
 if(!side)p.saved={classId:p.classId,items:p.items,credits:p.credits,kills:p.kills,deaths:p.deaths,matchStats:p.matchStats}
 p.classId=p===m?'soldier':p.saved.classId
 respawn(p,p===m?{}:p.saved,r.map);p.mule=false;p.grabbed=false;p.ramReady=0;p.muleTouch=false;p.toss=null;p.cargo=empty();p.cell=false;p.input=null
 p.rider=false
 if(p.team===side&&p!==m&&(p.bot||seats.includes(p.id))){p.alive=false;p.respawnAt=1e9;p.rider=!p.bot}
 }
 const hp=T.muleHp+T.frameHp*q.up[0]
 const part=()=>({hp:T.partHp,down:0})
 Object.assign(m,{mule:true,x:bases[side].x,y:2500,hp,maxHp:hp,angle:side?Math.PI:0})
 Object.assign(z,{stage:side?'defend':'attack',left:T.assault,side,shots:[],pads:[],wells:[],dealt:0,guard,
  guns:[0,1].map(i=>({x:bases[1-side].x,y:2500+(i?220:-220),cd:i*40})),
  rig:{...q,seat:Math.max(0,seats.indexOf(m.id)),crew,names,id:m.id,a:m.angle,v:0,gun:m.angle,shield:0,energy:1,active:false,last:-100,nose:0,arm:0,jet:0,rear:0,front:0,
   parts:{tracks:part(),gun:part(),arm:part()},hw:q.hw||null,hwCd:180,exposed:0}})
 z.focus=null;z.events=[]
 const boost=guard.plate?1+DEFENSE.plate.bonus:1
 z.guns.forEach((u,i)=>{
  const spec=DEFENSE.guns[guard.guns[i]]
  Object.assign(u,{x:u.x+(side?155:-155),hp:T.turretHp*boost,max:T.turretHp*boost,worth:WORTH.turret,a:side?0:Math.PI,
   type:spec.id,range:guard.tracking?DEFENSE.tracking.range:790,lead:guard.tracking,hacked:0})
 })
 z.core={...bases[1-side],hp:T.coreHp*boost,max:T.coreHp*boost,worth:WORTH.core,core:true,
  shield:guard.shield?DEFENSE.shield.hp:0,shieldMax:guard.shield?DEFENSE.shield.hp:0,range:guard.tracking?DEFENSE.tracking.range:790}
 // Barricades close the direct road and narrow both flanks. A ram breaks them.
 r.rocks=guard.barricades?[[3780,2500],[3885,2060],[3885,2940]].map(([x,y],i)=>({id:'bar'+i,kind:'barricade',owner:null,
  x:side?5000-x:x,y,s:90,hp:DEFENSE.barricades.hp,maxHp:DEFENSE.barricades.hp,born:r.combatTime||0,end:1e15})):[]
 map.setRocks(r.walls,r.rocks);map.use(r.map,r.walls)
 r.startsAt=Date.now()+2500
 for(const p of all(r))p.spawnProtectedUntil=r.startsAt+1000
}
function fire(z,p,a,speed,dmg,kind,extra){
 z.shots.push({x:p.x,y:p.y,a,speed,dmg,kind,life:100,...extra})
}
function step(r,respawn){
 let z=r.control;z.elapsed++
 if(z.stage==='gather')gather(r)
 else if(z.rig)assault(r)
 for(let p of all(r))if(!p.mule&&!p.alive&&p.respawnAt<=z.elapsed){respawn(p,{items:p.items,credits:p.credits,kills:p.kills,deaths:p.deaths,matchStats:p.matchStats,spawnProtectedUntil:r.combatTime+1000},r.map)}
}
// Smoke on the line between two points, or around the end point.
function smoked(r,a,b,now=r.combatTime){
 return (r.fields||[]).some(f=>{
  if(f.mode!=='smoke'||f.end<=now)return false
  const dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy||1
  const t=Math.max(0,Math.min(1,((f.x-a.x)*dx+(f.y-a.y)*dy)/L))
  return Math.hypot(a.x+dx*t-f.x,a.y+dy*t-f.y)<f.radius
 })
}
// Damage to one Mule part, by where the hit lands. PLACEHOLDER mapping:
// the front hits the attachment, the sides hit the tracks, the rear hits the weapon.
function wear(z,amount,f){
 const h=z?.rig
 if(!h?.parts||amount<=0)return
 const id=f>.6?(h.fit[1]>=0?'arm':'gun'):f<-.6?'gun':'tracks'
 const part=h.parts[id]
 if(part.down)return
 part.hp=Math.max(0,part.hp-amount)
 if(!part.hp)part.down=T.partDown
}
const works=(h,id)=>!h.parts||!h.parts[id].down
function grab(r,p,h,foes,seat,now,damage,input,pinKey=h.trigger){
 const z=r.control
 const x=Math.cos(h.a),y=Math.sin(h.a)
 const ahead=o=>(o.x-p.x)*x+(o.y-p.y)*y
 const lined=o=>!o.toss&&Math.abs((o.x-p.x)*y-(o.y-p.y)*x)<46&&ahead(o)>0&&ahead(o)<=320&&o.spawnProtectedUntil<=now&&!map.hit(p.x,p.y,o.x,o.y)
 // The driver throws with fire and pins with the dash key. Bots decide alone.
 const fired=!!input.fire&&!h.fireWas;h.fireWas=!!input.fire
 const throwIn=seat===0?fired:false,pinIn=seat===0?pinKey:false
 if(!works(h,'arm')){
  if(h.claw?.id){const o=r.players.get(h.claw.id);if(o)o.grabbed=false}
  h.claw=null;h.arm=0;return
 }
 const launch=seat===0?(throwIn||pinIn):foes.some(lined)
 if(!h.claw&&launch&&!h.front){h.front=T.grabCd;h.claw={age:0};h.arm=0}
 const c=h.claw
 if(!c)return
 c.age++
 if(!c.back){
 h.arm=c.age/15
 const wall=map.hit(p.x,p.y,p.x+x*(76+244*h.arm),p.y+y*(76+244*h.arm))
 if(wall)h.arm=Math.max(0,((76+244*h.arm)*wall.t-76)/244)
 const o=foes.find(o=>lined(o)&&ahead(o)<=76+244*h.arm)
 if(o){
 damage(r,o,65,o.x,o.y,false,{by:p,incoming:h.a,now})
 if(o.alive){c.id=o.id;o.grabbed=true;o.dashTicks=o.hopTicks=0;o.polarMove=null}
 }
 if(o||c.age>=15||wall){c.back=c.age;c.ext=h.arm}
 return
 }
 const held=r.players.get(c.id),elapsed=c.age-c.back
 h.arm=c.ext*Math.max(0,1-elapsed/21)
 if(!held?.alive){if(held)held.grabbed=false;if(!h.arm)h.claw=null;return}
 const d=c.pin?105:105+215*h.arm
 let X=p.x+x*d,Y=p.y+y*d
 if(elapsed<21&&!c.pin){X=held.x+(X-held.x)*.4;Y=held.y+(Y-held.y)*.4}
 const blocked=map.hit(held.x,held.y,X,Y)||!map.clear(X,Y,30,held.id)
 if(!blocked){held.x=X;held.y=Y}
 const release=()=>{held.grabbed=false;h.claw=null;h.arm=0}
 if(c.pin){
  // Pinned to the bumper: a hard enough wall hit is a kill.
  const wall=map.hit(held.x,held.y,held.x+x*45,held.y+y*45)
  if(wall&&Math.abs(h.before||0)>=T.slam){
   release()
   damage(r,held,9999,held.x,held.y,false,{by:p,incoming:h.a,now})
   z.events.push({x:held.x,y:held.y,a:h.a,t:z.elapsed,burst:true,big:true})
   return
  }
  if(c.age-c.pin>=T.pinTime){release();damage(r,held,40,held.x,held.y,false,{by:p,incoming:h.a,now})}
  return
 }
 // Bots pin when a wall is close ahead, and throw otherwise.
 const wallAhead=!!map.hit(p.x,p.y,p.x+x*360,p.y+y*360)
 const autoPin=seat!==0&&elapsed>=21&&wallAhead,autoThrow=seat!==0&&elapsed>=30&&!wallAhead
 if(pinIn||autoPin){c.pin=c.age;return}
 if(blocked||throwIn||autoThrow||elapsed>=111){
  release()
  if(!blocked){
   damage(r,held,50,held.x,held.y,false,{by:p,incoming:h.a,now})
   if(held.alive){
    // Thrown: airborne for 40 ticks, unable to act, carried about 430 units.
    held.toss={end:z.elapsed+40,span:40,speed:21,x,y,air:true}
    held.stunnedUntil=Math.max(held.stunnedUntil||0,now+40*1000/60)
    held.dashTicks=0;held.polarMove=null;held.input=null;if(held.queue)held.queue.length=0
   }
  }
 }
}

function hurt(z,u,dmg){
 // Structures take three tenths of a Mule shot. A shield soaks it first and
 // reinforced health scores less per point, so a base is always worth the same.
 let tenths=Math.round(dmg*3)
 if(u.shield>0){const soak=Math.min(u.shield*10,tenths);u.shield=(u.shield*10-soak)/10;tenths-=soak}
 tenths=Math.min(Math.round(u.hp*10),tenths)
 u.hp=(Math.round(u.hp*10)-tenths)/10
 const score=Math.round(tenths*(u.worth||u.max)/u.max)
 z.damage[z.side]=(Math.round(z.damage[z.side]*10)+score)/10
 z.dealt=(Math.round(z.dealt*10)+score)/10
 if(z.roundDamage)z.roundDamage[z.side]=(Math.round(z.roundDamage[z.side]*10)+score)/10
 u.hit=z.elapsed
 return tenths
}
function ram(r,p,h,foes,damage,ox,oy){
 const z=r.control,now=r.combatTime,dx=p.x-ox,dy=p.y-oy
 const c=Math.cos(h.a),s=Math.sin(h.a)
 const bumper=h.fit[1]===0&&works(h,'arm')
 // Faster rams hit harder: half damage at a crawl, full at top speed.
 const force=.5+.5*Math.min(1.5,Math.abs(h.before||0)/240)
 for(const o of foes){
   const x=o.x-p.x,y=o.y-p.y,along=x*c+y*s,lateral=y*c-x*s
   const contact=Math.hypot(Math.max(0,Math.abs(along)-66),Math.max(0,Math.abs(lateral)-41))<=30
   const fresh=contact&&!o.muleTouch
   o.muleTouch=contact
   if(!fresh||o.grabbed||o.hopTicks>0||o.spawnProtectedUntil>now||o.ramReady>z.elapsed||
      dx*x+dy*y<=0||map.hit(p.x,p.y,o.x,o.y))continue
   o.ramReady=z.elapsed+120
   damage(r,o,Math.round((bumper?100:70)*force),o.x,o.y,false,{by:p,incoming:angle(p,o),now})
   z.events.push({x:o.x,y:o.y,a:angle(p,o),t:z.elapsed,big:true})
   if(!o.alive)continue
   const side=lateral<0?-1:1
   o.toss={end:z.elapsed+30,x:-s*side,y:c*side}
   o.stunnedUntil=Math.max(o.stunnedUntil,now+500)
   o.dashTicks=0;o.polarMove=null;o.input=null;o.queue.length=0
 }
 if(!bumper||Math.abs(h.before||0)<100)return
 // The bumper also hits structures and breaks cover, then leaves the hull exposed.
 for(const u of [...z.guns,z.core])if(u.hp>0&&gap(p,u)<(u.core?88:52)+72&&!(h.ramHit>z.elapsed)){
  // PLACEHOLDER: 0.6 structure health per unit of speed (144 at top speed).
  hurt(z,u,Math.abs(h.before)*.6/.3)
  h.ramHit=z.elapsed+60;h.exposed=z.elapsed+120
  z.events.push({x:u.x,y:u.y,a:h.a,t:z.elapsed,big:true})
 }
 const tip={x:p.x+c*96,y:p.y+s*96}
 if(Math.abs(h.before)>=150&&!map.clear(tip.x,tip.y,26)&&!(h.breakAt>z.elapsed)){
  Walls.crater(r,tip,60,DEFENSE.barricades.hp/2)
  h.breakAt=z.elapsed+20;h.exposed=z.elapsed+120
  z.events.push({x:tip.x,y:tip.y,a:h.a,t:z.elapsed,big:true})
 }
}
// Nothing sits inside the Mule's hull: tanks it drives into are pushed clear.
function shoulder(r,p){
 for(const o of all(r)){
  if(o===p||!o.alive||o.grabbed)continue
  const g=muleGap(p,o.x,o.y)
  if(g>=30)continue
  const a=p.bodyAngle||0,dx=o.x-p.x,dy=o.y-p.y
  const along=dx*Math.cos(a)+dy*Math.sin(a),lateral=dy*Math.cos(a)-dx*Math.sin(a)
  // Out through the nearer side of the hull.
  const out=Math.abs(along)-69>Math.abs(lateral)-42?[Math.cos(a)*Math.sign(along||1),Math.sin(a)*Math.sign(along||1)]:[-Math.sin(a)*Math.sign(lateral||1),Math.cos(a)*Math.sign(lateral||1)]
  const push=30-g+.5
  map.slide(o,o.x+out[0]*push,o.y+out[1]*push)
 }
}
function land(r){
 for(const o of all(r)){
   const q=o.toss
   if(!q)continue
   const left=q.end-r.control.elapsed
   if(left>0&&o.alive){
     const d=(q.speed||6.5)*(left/(q.span||30))
     map.slide(o,o.x+q.x*d,o.y+q.y*d)
   }else{
     o.toss=null
     if(o.alive)r.control.events.push({x:o.x,y:o.y,a:0,t:r.control.elapsed,landing:true})
   }
 }
}
// Power-cell hardware. PLACEHOLDER numbers; each has a tell and a counter.
function hardware(r,p,h,foes,buildings,now){
 const z=r.control
 if(!h.hw)return
 if(h.hwCd>0){h.hwCd--;return}
 if(h.hw==='flux'){
  // Gravitational Flux: a well appears on the nearest enemy. It warns for
  // 0.75 s, then drags tanks inward and swallows turret shots for 2.5 s.
  const o=foes.find(o=>gap(p,o)<600)
  if(!o)return
  z.wells.push({x:o.x,y:o.y,warn:45,ttl:150,radius:260});h.hwCd=720
 }else if(h.hw==='hshsb'){
  // Heat-Seeking Hyper-Sonic Ballistics: six homing rounds. Smoke and cover stop them.
  if(!works(h,'gun')||!foes.concat(buildings).some(o=>gap(p,o)<900))return
  for(let i=0;i<6;i++)fire(z,p,h.gun+(i-2.5)*.35,820,80,6,{life:120,turn:.12})
  h.hwCd=600
 }else if(h.hw==='backdoor'){
  // Infinite Backdoor: hacks the nearest turret for 5 s so it fires on its own side.
  const u=z.guns.filter(u=>u.hp>0&&!(u.hacked>z.elapsed)&&gap(p,u)<900&&!map.hit(p.x,p.y,u.x,u.y)).sort((a,b)=>gap(p,a)-gap(p,b))[0]
  if(!u)return
  u.hacked=z.elapsed+300;h.hwCd=840
  z.events.push({x:u.x,y:u.y,t:z.elapsed,label:'BACKDOOR',hack:true})
 }
}
function wells(r,foes){
 const z=r.control
 z.wells=z.wells.filter(w=>{
  if(w.warn>0){w.warn--;return true}
  for(const o of foes){
   const d=gap(o,w)
   if(d>w.radius||d<8||o.mule)continue
   const pull=1+2.2*(1-d/w.radius)
   map.slide(o,o.x+(w.x-o.x)/d*pull,o.y+(w.y-o.y)/d*pull)
  }
  z.shots=z.shots.filter(s=>![3,5,7,8].includes(s.kind)||gap(s,w)>w.radius*.8)
  return --w.ttl>0
 })
}
function turrets(r,p,h,foes){
 const z=r.control,blind=u=>smoked(r,u,p)
 const aim=(u,speed)=>{
  if(!u.lead)return angle(u,p)
  const t=gap(u,p)/speed,v=h.v||0
  return angle(u,{x:p.x+Math.cos(h.a)*v*t,y:p.y+Math.sin(h.a)*v*t})
 }
 for(let u of z.guns){
  if(u.hp<=0)continue
  const spec=DEFENSE.guns.find(g=>g.id===u.type)||DEFENSE.guns[0]
  if(u.hacked>z.elapsed){
   const o=foes.filter(o=>gap(u,o)<u.range&&!map.hit(u.x,u.y,o.x,o.y)).sort((a,b)=>gap(u,a)-gap(u,b))[0]
   if(o){u.a=angle(u,o);if(--u.cd<=0){fire(z,u,u.a,900,30,9);u.cd=40}}
   continue
  }
  u.a=angle(u,p)
  if(--u.cd>0)continue
  if(gap(u,p)>=u.range||map.hit(u.x,u.y,p.x,p.y)||blind(u))continue
  u.a=aim(u,spec.speed)
  fire(z,u,u.a,spec.speed,spec.dmg,spec.kind,spec.kind===7?{life:140,turn:.06}:{})
  u.cd=spec.cd
 }
 const core=z.core
 if(core.hp>0&&gap(core,p)<core.range&&!map.hit(p.x,p.y,core.x,core.y)&&!blind(core)){
   core.aim=angle(core,p)
   if(core.cd==null)core.cd=36
   if(--core.cd<=0){
     fire(z,core,core.aim,760,64,5)
     core.cd=120
   }
   core.charge=Math.max(0,1-core.cd/36)
 }else{
   core.cd=Math.max(36,(core.cd||36)-1)
   core.charge=0
 }
}
function assault(r){
 land(r)
 const z=r.control,h=z.rig,p=r.players.get(h.id),base=bases[1-z.side],now=r.combatTime
 const {applyDamage}=require('./combat.cjs')
 const end=()=>{
  z.reason=z.dealt>=WORTH.total||![...z.guns,z.core].some(u=>u.hp>0)?'Base destroyed':p.hp<=0?'Mule destroyed':'Time expired'
  z.stage='break';z.left=T.pause
  for(const o of all(r)){o.grabbed=false;o.rider=false}
 }
 if(!p.alive)return end();z.left--
 // Each seat answers to its pilot, or to the autopilot when a bot holds it.
 const pilot=k=>{const id=h.crew?.[k]??(!p.bot&&k===h.seat?p.id:null),o=id&&r.players.get(id);return o&&!o.bot&&(o===p||o.rider)?o:null}
 const pilots=[0,1,2].map(pilot),ins=pilots.map(o=>o?(o.input||{}):null)
 const trig=pilots.map(o=>!!o&&(o===p?h.trigger:o.riderTrigger))
 for(const o of pilots)if(o&&o!==p)o.riderTrigger=false
 const input=ins[0]||{},seat=ins[0]?0:-1
 let [top,front,rear,shield]=h.fit
 const foes=all(r).filter(o=>o.team!==p.team&&o.alive).sort((u,v)=>gap(p,u)-gap(p,v))
 z.events=z.events.filter(e=>z.elapsed-e.t<24)
 // Escorts beside the Mule speed up repairs: 3x with one, 5x with two.
 const escorts=all(r).filter(o=>o.team===p.team&&o!==p&&o.alive&&gap(o,p)<160).length
 for(const part of Object.values(h.parts||{}))if(part.down){part.down=Math.max(0,part.down-1-2*escorts);if(!part.down)part.hp=T.partHp/2}
 const open=o=>!map.hit(p.x,p.y,o.x,o.y)
 const buildings=[...z.guns,z.core].filter(o=>o.hp>0).sort((a,b)=>gap(p,a)-gap(p,b))
 const structure=buildings.find(open),enemy=foes.find(o=>open(o)&&now>=o.spawnProtectedUntil)
 const target=structure&&gap(p,structure)<1250?structure:enemy||structure
 const auto=target?angle(p,target):h.a
 // Stay on the wide center road until the last pair of walls is behind us.
 const dir=z.side?-1:1
 const road={x:p.x+dir*360,y:2500}
 let desired=gap(p,base)>940?road:structure||base
 if(h.stuck>=12||!open(desired)){
   h.detour=require('./bots.cjs').waypoint(p,base)
   h.until=z.elapsed+48;h.stuck=0
 }
 if(h.until>z.elapsed&&gap(p,h.detour)>42)desired=h.detour
   const delta=Math.atan2(Math.sin(angle(p,desired)-h.a),Math.cos(angle(p,desired)-h.a))
 let turn=ins[0]?(input.x||0):Math.max(-1,Math.min(1,delta*5))

 let gas=ins[0]?-(input.y||0):(!structure||gap(p,structure)>530)&&Math.abs(delta)<1.1?.95:0
 if(!works(h,'tracks')){turn=0;gas=0;h.jet=0}
 if(h.slowUntil>z.elapsed)gas*=.5
 for(let k of ['front','rear','nose'])if(h[k]>0)h[k]--
 const ox=p.x,oy=p.y
 h.before=h.v
 driveMule(p,h,turn,gas)
 ram(r,p,h,foes,applyDamage,ox,oy)
 shoulder(r,p)
 h.stuck=gas&&Math.hypot(p.x-p.fromX,p.y-p.fromY)<.4?(h.stuck||0)+1:0

 h.gun=ins[1]?(ins[1].angle||0):auto;p.angle=h.gun
 const incoming=r.bullets.filter(b=>b.owner!==p.id&&gap(p,b)<430&&Math.cos(angle(b,p)-b.angle)>.87).concat(z.shots.filter(s=>[3,5,7,8].includes(s.kind)&&gap(p,s)<390)).sort((a,b)=>gap(p,a)-gap(p,b))[0]
 const danger=incoming||enemy||structure
 h.shield=ins[2]?(ins[2].angle||0):danger?angle(p,danger):h.a
 if(h.energy<.012)h.empty=true
 if(h.energy>.35)h.empty=false
 if(incoming||danger&&gap(p,danger)<380)h.guard=z.elapsed+16
 h.active=shield>=0&&!h.empty&&(ins[2]?!!ins[2].fire:h.guard>z.elapsed)
  h.energy=Math.max(0,Math.min(1,h.energy+(h.active?-[.25,.42,.3][shield]:.18)/60))
 if(works(h,'gun')&&z.elapsed-h.last>=[5,33,66][top]&&(ins[1]?ins[1].fire:!!target)){
 h.last=z.elapsed;h.barrel=-(h.barrel||1)
 const muzzle={x:p.x+62*Math.cos(h.gun)-(top===1?h.barrel*11:0)*Math.sin(h.gun),y:p.y+62*Math.sin(h.gun)+(top===1?h.barrel*11:0)*Math.cos(h.gun)}
 if(!open(muzzle))Object.assign(muzzle,{x:p.x,y:p.y})
 for(let offset of top===2?[-.15,0,.15]:[0])fire(z,muzzle,h.gun+offset,[1350,1650,950][top],[24,215,125][top],top)
 }
 const armOk=works(h,'arm')
 if(armOk&&front===1&&!h.nose){for(let f of [-.06,.06])fire(z,p,h.a+f,1100,27,4);h.nose=33}
 if(front===2)grab(r,p,h,foes,seat,now,applyDamage,input,trig[0])
 hardware(r,p,h,foes,buildings,now)
 const behind=foes.some(o=>gap(p,o)<450&&Math.cos(angle(p,o)-h.a)<-.4)
 const useRear=[gap(p,base)>1200&&Math.abs(delta)<.25&&gas>0,behind,behind||!!incoming&&h.energy<.3][rear]
 if(armOk&&works(h,'tracks')&&rear>=0&&!h.rear&&(ins[2]?trig[2]:useRear)){
 h.rear=300
 if(!rear)h.jet=50
 else z.pads.push({x:p.x-75*Math.cos(h.a),y:p.y-75*Math.sin(h.a),fog:rear===2,ttl:rear===2?210:600})
 }
  h.trigger=false
 z.pads=z.pads.filter(s=>{
 if(!s.fog)for(let o of foes)if(gap(o,s)<55){o.snaredUntil=now+1100;return false}
 if(s.fog&&s.ttl===210)r.fields.push({id:'mist'+z.elapsed,owner:p.id,mode:'smoke',x:s.x,y:s.y,radius:195,born:now,end:now+3500})
 return --s.ttl>0})
 wells(r,foes)
 turrets(r,p,h,foes)
 z.shots=z.shots.filter(s=>{
 if(s.turn){
  // Guided rounds steer toward a target they can see. Smoke breaks the lock.
  const pool=s.kind===7?[p]:foes.concat(buildings)
  const lock=pool.filter(o=>o.hp>0&&Math.cos(angle(s,o)-s.a)>.5&&!smoked(r,s,o)).sort((a,b)=>gap(s,a)-gap(s,b))[0]
  if(lock)s.a+=Math.sin(angle(s,lock)-s.a)*s.turn
 }else if(s.kind===2){
 const lock=foes.concat(buildings).filter(o=>o.hp>0&&Math.cos(angle(s,o)-s.a)>.93&&!smoked(r,s,o)).sort((a,b)=>gap(s,a)-gap(s,b))[0]
 if(lock)s.a+=Math.sin(angle(s,lock)-s.a)*.08
 }
 const spark=(burst=false)=>z.events.push({x:s.x,y:s.y,t:z.elapsed,a:s.a,energy:s.kind===5||s.kind===8,big:s.kind===5||s.kind===1||s.kind===2||s.kind===7,burst})
 const X=s.x+Math.cos(s.a)*s.speed/60,Y=s.y+Math.sin(s.a)*s.speed/60
 if(--s.life<=0)return false
 const wall=map.hit(s.x,s.y,X,Y)
 if(wall){
  if(typeof wall.block==='string'&&wall.block.startsWith('rbar')&&![3,5,7,8,9].includes(s.kind))Walls.hurtRock(r,wall.block,s.dmg*.3)
  spark();return false
 }
 s.x=X;s.y=Y
 if([3,5,7,8].includes(s.kind)){if(gap(s,p)<57){
  applyDamage(r,p,s.dmg,X,Y,false,{incoming:s.a,now})
  if(s.kind===8){h.energy=Math.max(0,h.energy-.35);h.slowUntil=z.elapsed+90}
  spark();return false}}
 else if(s.kind===9){for(const o of foes)if(o.alive&&gap(s,o)<33){applyDamage(r,o,s.dmg,X,Y,false,{by:p,incoming:s.a,now});spark();return false}}
 else {
 for(const o of foes)if(o.alive&&gap(s,o)<33){applyDamage(r,o,s.dmg*.5,X,Y,false,{by:p,incoming:s.a,now});spark();return false}
 for(const u of buildings)if(u.hp>0&&gap(s,u)<(u.core?88:52)){hurt(z,u,s.dmg);spark(!u.hp);return false}
 }
 return true})
 if(!p.alive||!z.left||z.dealt>=WORTH.total||!buildings.some(u=>u.hp>0))end()
}
function pause(r){
 let z=r.control
 if(z.stage==='result')return true
 if(!['break','build','shop'].includes(z.stage))return false
 if(--z.left<=0){
 if(z.stage==='shop'){z.stage='gather';z.left=T.gather}
 else if(z.stage==='build')launch(r,0)
 else if(!z.side)launch(r,1)
 else{
  z.history.push({round:z.round,damage:z.roundDamage.slice()})
  if(z.round<z.rounds)nextRound(r)
  else z.stage='result'
 }
 }
 return true
}
// Live enemy structures an escort's rounds can hit.
function structures(r,owner){
 const z=r.control
 if(!z?.rig||!z.guns||owner.team!==z.side||owner.mule)return []
 return [...z.guns,z.core].filter(u=>u.hp>0)
}
// An escort's round on a structure. PLACEHOLDER: the same 30% a Mule round deals.
function strike(r,u,amount){
 const z=r.control
 if(!z?.rig||u.hp<=0)return 0
 return hurt(z,u,amount)
}
module.exports={structures,strike,loss,start,step,pause,goal,build,preset,wear,respawnDelay,smoked,T,DEFENSE,HARDWARE,WORTH,defenseCost,fitCost}
