const {driveMule}=require('./motion.js')
const map=require('./map.js')
const all=r=>[...r.players.values()],gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y),angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x)
const crew=r=>all(r).find(p=>!p.bot)
const bases=[{x:800,y:2500},{x:4200,y:2500}]
const prices=[[20,30,25],[15,25,20],[20,20,15],[6,10,8]]
const empty=()=>[0,0,0]
const home=(p)=>Math.abs(p.x-bases[p.team].x)<=225&&Math.abs(p.y-2500)<=310
function place(z,n){
 const inLane=n.k>0&&Math.random()<.75
 for(let tries=0;tries<300;tries++){
 const [l,t,w,h]=map.scrapyard.corridors[Math.random()<.5?0:1]
 const x=Math.round(inLane?l+Math.random()*w:660+3680*Math.random())
 const y=Math.round(inLane?t+60+Math.random()*(h-120):1450+2100*Math.random()),q={x,y}
 if(!inLane&&n.k&&map.scrapyard.corridors.some(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h))continue
  if(!map.clear(x,y,65)||bases.some(b=>gap(b,q)<505)||z.nodes.some(o=>o!==n&&gap(o,q)<165))continue
 if(map.scrapyard.gates.some(([l,t,w,h])=>x>l-75&&x<l+w+75&&y>t-75&&y<t+h+75))continue
 Object.assign(n,{x,y,ready:0,progress:0,carrier:null})
 return
 }
 n.ready=z.elapsed+1
}
function start(r){
 r.blue=null
 const z=r.control
 Object.assign(z,{stage:'gather',left:7200,bank:[[20,2,5],[20,2,5]],nodes:[],damage:[0,0],events:[],drops:[]})
 for(const p of all(r)){p.mule=false;p.cargo=empty();p.returning=false;p.task=null;p.repair=0;p.salvageUnits=0;p.pendingCredits=0}
}
function goal(r,p){
 const z=r.control
 if(z.rig)return r.players.get(z.rig.id)
 const b=bases[p.team],loaded=p.cargo.some(Boolean)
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
// Use fortieths of a credit so mixed loads and half drops carry forward.
const units=([s,c,i])=>3*s+15*c+20*i
function payout(p,f=1){
 const old=p.salvageUnits||0
 return Math.round((old+units(p.cargo)*f)/40)-Math.round(old/40)
}
function deposit(z,p,f=1){
 const earned=payout(p,f)
 p.salvageUnits=(p.salvageUnits||0)+units(p.cargo)*f
 p.credits+=earned
 p.pendingCredits=0
 if(f===1)z.events.push({x:p.x,y:p.y,t:z.elapsed,label:earned?'BANKED +'+earned+' CR':'BANKED'})
 p.cargo.forEach((v,i)=>{z.bank[p.team][i]+=v*f;p.cargo[i]-=v*f})
}
function loss(r,p){
 const z=r.control
 if(z.stage!=='gather'||!p.cargo.some(Boolean))return
 deposit(z,p,.5)
 z.drops.push({x:p.x,y:p.y,cargo:p.cargo,born:z.elapsed})
 p.cargo=empty()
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
 if(++n.progress>=[1,180,480][n.k]){
 z.events.push({x:n.x,y:n.y,k:n.k,t:z.elapsed,label:['+5 SCREWS','+1 CIRCUIT','+2 INGOTS'][n.k]})
 p.cargo[n.k]+=[5,1,2][n.k];n.progress=0;n.carrier=null
 n.ready=z.elapsed+[2400,2400,240][n.k]
 }
 }
 rally(z)
 for(const p of alive)p.pendingCredits=payout(p)
 if(--z.left<=0){z.crew=all(r).filter(p=>!p.team&&p.bot).map(p=>p.name.replace(/^Bot /,""));z.plan=preset(z.bank[0]);z.stage='build';z.left=2700}
}
function preset(b){
 let f=[b[0]>=75?1:b[0]>=70?2:0,b[0]>=65?1:0,b[0]>=55?0:2,b[1]>=10?1:b[1]>=6?0:-1]
 if(b[0]<50)f[2]=-1
 if(b[0]<35)f[1]=-1
 return {fit:f,up:[5,10,15].map(c=>b[2]>=c),seat:1}
}
function build(r,p,m){
 const z=r.control
 if(!z||z.stage!=='build'||p.bot)return
 const {fit,up,seat}=m,b=z.bank[0]
 if(!Array.isArray(fit)||fit.length!==4||!fit.every((x,i)=>Number.isInteger(x)&&x>=(i?-1:0)&&x<3)||!Array.isArray(up)||up.length!==3||!up.every(x=>typeof x==='boolean')||![0,1,2].includes(seat))return
 const costs=fit.map((j,i)=>prices[i][j]||0)
 if(costs[0]+costs[1]+costs[2]>b[0]||costs[3]>b[1]||up.filter(Boolean).length*5>b[2])return
 r.blue={fit,up,seat};if(m.type!=="saveFit")launch(r,0)
}
function launch(r,side){
 const z=r.control,{respawn}=require('./combat.cjs')
 const q=side?preset(z.bank[1]):r.blue||preset(z.bank[0])
 map.setRocks(r.walls,[])
 const riders=all(r).filter(p=>p.team===side),m=riders[0]
 const names=riders.slice(1).map(p=>p.name);names.splice(q.seat,0,m.name)
 for(let k of ['bullets','fields','grenades','missiles','picks','hive','rocks','trips','panes','decoys','trails'])r[k]=[]
 for(let p of all(r)){
 if(!side)p.saved={classId:p.classId,items:p.items,credits:p.credits}
 p.classId=p===m?'soldier':p.saved.classId
 respawn(p,p===m?{}:p.saved,r.map);p.mule=false;p.grabbed=false;p.ramReady=0;p.muleTouch=false;p.toss=null;p.cargo=empty();p.input=null
 if(p.team===side&&p!==m){p.alive=false;p.respawnAt=1e9}
 }
 Object.assign(m,{mule:true,x:bases[side].x,y:2500,hp:1440+144*q.up[0],maxHp:1440+144*q.up[0],angle:side?Math.PI:0})
 Object.assign(z,{stage:side?'defend':'attack',left:2700,side,shots:[],pads:[],guns:[0,1].map(i=>({x:bases[1-side].x,y:2500+(i?220:-220),cd:i*40})),rig:{...q,names,id:m.id,a:m.angle,v:0,gun:m.angle,shield:0,energy:1,active:false,last:-100,nose:0,arm:0,jet:0,rear:0,front:0}})
 z.focus=null;z.events=[]
 for(const u of z.guns)Object.assign(u,{x:u.x+(side?155:-155),hp:900,max:900,a:side?0:Math.PI})
 z.core={...bases[1-side],hp:4000,max:4000,core:true}
 r.startsAt=Date.now()+2500
 for(const p of all(r))p.spawnProtectedUntil=r.startsAt+1000
}
function fire(z,p,a,speed,dmg,kind){
 z.shots.push({x:p.x,y:p.y,a,speed,dmg,kind,life:100})
}
function step(r,respawn){
 let z=r.control;z.elapsed++
 if(z.stage==='gather')gather(r)
 else if(z.rig)assault(r)
 for(let p of all(r))if(!p.mule&&!p.alive&&p.respawnAt<=z.elapsed){respawn(p,{items:p.items,credits:p.credits,kills:p.kills,deaths:p.deaths,matchStats:p.matchStats,spawnProtectedUntil:r.combatTime+1000},r.map)}
}
function grab(r,p,h,foes,seat,now,damage){
 const x=Math.cos(h.a),y=Math.sin(h.a)
 const ahead=o=>(o.x-p.x)*x+(o.y-p.y)*y
 const lined=o=>!o.toss&&Math.abs((o.x-p.x)*y-(o.y-p.y)*x)<46&&ahead(o)>0&&ahead(o)<=320&&o.spawnProtectedUntil<=now&&!map.hit(p.x,p.y,o.x,o.y)
 const trigger=seat===0?h.trigger:!h.claw&&foes.some(lined)
 if(!h.claw&&trigger&&!h.front){h.front=300;h.claw={age:0};h.arm=0}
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
 if(!held?.alive){if(!h.arm)h.claw=null;return}
 const d=105+215*h.arm
 let X=p.x+x*d,Y=p.y+y*d
 if(elapsed<21){X=held.x+(X-held.x)*.4;Y=held.y+(Y-held.y)*.4}
 const blocked=map.hit(held.x,held.y,X,Y)||!map.clear(X,Y,30,held.id)
 if(!blocked){held.x=X;held.y=Y}
 if(blocked||trigger||elapsed>=111){
 held.grabbed=false;h.claw=null;h.arm=0
 if(!blocked){
 damage(r,held,85,held.x,held.y,false,{by:p,incoming:h.a,now})
 for(let i=0;i<20;i++)map.slide(held,held.x+x*10,held.y+y*10)
 }
 }
}

function ram(r,p,h,foes,damage,ox,oy){
 const z=r.control,now=r.combatTime,dx=p.x-ox,dy=p.y-oy
 const c=Math.cos(h.a),s=Math.sin(h.a)
 for(const o of foes){
   const x=o.x-p.x,y=o.y-p.y,along=x*c+y*s,lateral=y*c-x*s
   const contact=Math.hypot(Math.max(0,Math.abs(along)-66),Math.max(0,Math.abs(lateral)-41))<=30
   const fresh=contact&&!o.muleTouch
   o.muleTouch=contact
   if(!fresh||o.grabbed||o.hopTicks>0||o.spawnProtectedUntil>now||o.ramReady>z.elapsed||
      dx*x+dy*y<=0||map.hit(p.x,p.y,o.x,o.y))continue
   o.ramReady=z.elapsed+120
   damage(r,o,h.fit[1]===0?100:70,o.x,o.y,false,{by:p,incoming:angle(p,o),now})
   z.events.push({x:o.x,y:o.y,a:angle(p,o),t:z.elapsed,big:true})
   if(!o.alive)continue
   const side=lateral<0?-1:1
   o.toss={end:z.elapsed+30,x:-s*side,y:c*side}
   o.stunnedUntil=Math.max(o.stunnedUntil,now+500)
   o.dashTicks=0;o.polarMove=null;o.input=null;o.queue.length=0
 }
}
function land(r){
 for(const o of all(r)){
   const q=o.toss
   if(!q)continue
   const left=q.end-r.control.elapsed
   if(left>0&&o.alive){
     const d=6.5*(left/30)
     map.slide(o,o.x+q.x*d,o.y+q.y*d)
   }else{
     o.toss=null
     if(o.alive)r.control.events.push({x:o.x,y:o.y,a:0,t:r.control.elapsed,landing:true})
   }
 }
}

function assault(r){
 land(r)
 const z=r.control,h=z.rig,p=r.players.get(h.id),base=bases[1-z.side],now=r.combatTime
 const {applyDamage}=require('./combat.cjs')
 const end=()=>{z.reason=z.damage[z.side]>=5800?'Base destroyed':p.hp<=0?'Mule destroyed':'Time expired';z.stage='break';z.left=180}
 if(!p.alive)return end();z.left--
 const input=p.input||{},aim=input.angle||0,seat=p.bot?-1:h.seat
 let [top,front,rear,shield]=h.fit
 const foes=all(r).filter(o=>o.team!==p.team&&o.alive).sort((u,v)=>gap(p,u)-gap(p,v))
 z.events=z.events.filter(e=>z.elapsed-e.t<24)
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
 const turn=seat===0?(input.x||0):Math.max(-1,Math.min(1,delta*5))

 let gas=seat===0?-(input.y||0):(!structure||gap(p,structure)>530)&&Math.abs(delta)<1.1?.95:0
 for(let k of ['front','rear','nose'])if(h[k]>0)h[k]--
 const ox=p.x,oy=p.y
 driveMule(p,h,turn,gas)
 ram(r,p,h,foes,applyDamage,ox,oy)
 h.stuck=gas&&Math.hypot(p.x-p.fromX,p.y-p.fromY)<.4?(h.stuck||0)+1:0

 h.gun=seat===1?aim:auto;p.angle=h.gun
 const incoming=r.bullets.filter(b=>b.owner!==p.id&&gap(p,b)<430&&Math.cos(angle(b,p)-b.angle)>.87).concat(z.shots.filter(s=>(s.kind===3||s.kind===5)&&gap(p,s)<390)).sort((a,b)=>gap(p,a)-gap(p,b))[0]
 const danger=incoming||enemy||structure
 h.shield=seat===2?aim:danger?angle(p,danger):h.a
 if(h.energy<.012)h.empty=true
 if(h.energy>.35)h.empty=false
 if(incoming||danger&&gap(p,danger)<380)h.guard=z.elapsed+16
 h.active=shield>=0&&!h.empty&&(seat===2?!!input.fire:h.guard>z.elapsed)
  h.energy=Math.max(0,Math.min(1,h.energy+(h.active?-[.25,.42,.3][shield]:.18)/60))
 if(z.elapsed-h.last>=[5,33,66][top]&&(seat===1?input.fire:!!target)){
 h.last=z.elapsed;h.barrel=-(h.barrel||1)
 const muzzle={x:p.x+62*Math.cos(h.gun)-(top===1?h.barrel*11:0)*Math.sin(h.gun),y:p.y+62*Math.sin(h.gun)+(top===1?h.barrel*11:0)*Math.cos(h.gun)}
 if(!open(muzzle))Object.assign(muzzle,{x:p.x,y:p.y})
 for(let offset of top===2?[-.15,0,.15]:[0])fire(z,muzzle,h.gun+offset,[1350,1650,950][top],[24,215,125][top],top)
 }
 if(front===1&&!h.nose){for(let f of [-.06,.06])fire(z,p,h.a+f,1100,27,4);h.nose=33}
 if(front===2)grab(r,p,h,foes,seat,now,applyDamage)
 const behind=foes.some(o=>gap(p,o)<450&&Math.cos(angle(p,o)-h.a)<-.4)
 const useRear=[gap(p,base)>1200&&Math.abs(delta)<.25&&gas>0,behind,behind||!!incoming&&h.energy<.3][rear]
 if(rear>=0&&!h.rear&&(seat===2?h.trigger:useRear)){
 h.rear=300
 if(!rear)h.jet=50
 else z.pads.push({x:p.x-75*Math.cos(h.a),y:p.y-75*Math.sin(h.a),fog:rear===2,ttl:rear===2?210:600})
 }
  h.trigger=false
 z.pads=z.pads.filter(s=>{
 if(!s.fog)for(let o of foes)if(gap(o,s)<55){o.snaredUntil=now+1100;return false}
 else {}
 if(s.fog&&s.ttl===210)r.fields.push({id:'mist'+z.elapsed,owner:p.id,mode:'smoke',x:s.x,y:s.y,radius:195,born:now,end:now+3500})
 return --s.ttl>0})
 for(let u of z.guns)if(u.hp>0&&(u.a=angle(u,p),--u.cd)<=0&&gap(u,p)<790&&!map.hit(u.x,u.y,p.x,p.y)){fire(z,u,angle(u,p),760,48,3);u.cd=72}
 const core=z.core
 if(core.hp>0&&gap(core,p)<790&&open(core)){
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
 z.shots=z.shots.filter(s=>{
 if(s.kind===2){
 const lock=foes.concat(buildings).filter(o=>o.hp>0&&Math.cos(angle(s,o)-s.a)>.93).sort((a,b)=>gap(s,a)-gap(s,b))[0]
 if(lock)s.a+=Math.sin(angle(s,lock)-s.a)*.08
 }
 const spark=(burst=false)=>z.events.push({x:s.x,y:s.y,t:z.elapsed,a:s.a,energy:s.kind===5,big:s.kind===5||s.kind===1||s.kind===2,burst})
 const X=s.x+Math.cos(s.a)*s.speed/60,Y=s.y+Math.sin(s.a)*s.speed/60
 if(--s.life<=0)return false;if(map.hit(s.x,s.y,X,Y)){spark();return false}
 s.x=X;s.y=Y
 if(s.kind===3||s.kind===5){if(gap(s,p)<57){applyDamage(r,p,s.dmg,X,Y,false,{incoming:s.a,now});spark();return false}}
 else {
 for(const o of foes)if(o.alive&&gap(s,o)<33){applyDamage(r,o,s.dmg*.5,X,Y,false,{by:p,incoming:s.a,now});spark();return false}
 for(const u of buildings)if(u.hp>0&&gap(s,u)<(u.core?88:52)){
 const tenths=Math.min(Math.round(u.hp*10),s.dmg*3);u.hp=(Math.round(u.hp*10)-tenths)/10;z.damage[z.side]=(Math.round(z.damage[z.side]*10)+tenths)/10;u.hit=z.elapsed;spark(!u.hp);return false
 }
 }
 return true})
 if(!p.alive||!z.left||z.damage[z.side]>=5800)end()
}
function pause(r){
 let z=r.control
 if(z.stage==='result')return true
 if(!['break','build'].includes(z.stage))return false
 if(--z.left<=0){
 if(z.stage==='build')launch(r,0)
 else if(!z.side)launch(r,1)
 else z.stage='result'
 }
 return true
}
module.exports={loss,start,step,pause,goal,build,preset}
