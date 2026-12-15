// Decisions only. The crew uses the same movement, ammunition and cooldowns as players.
const map = require('./map.js')
const gap = (a,b) => Math.hypot(b.x-a.x,b.y-a.y)
const angle = (a,b) => Math.atan2(b.y-a.y,b.x-a.x)
const memory = new WeakMap() // keep target references out of the shared rig snapshot

function plan(r,p,base,buildings,enemy,open,bumper) {
  const z=r.control, h=z.rig, dir=z.side?-1:1
  if(!memory.has(h)) memory.set(h,{})
  const mind=memory.get(h)
  // Enter through the middle of the gate before turning to engage a side turret.
  const road={x:base.x-dir*215,y:base.y}
  const approaching=(road.x-p.x)*dir>12
  const hit=approaching && map.hit(p.x,p.y,road.x,road.y)
  const barrier=hit && r.rocks.find(o=>o.kind==='barricade'&&o.hp>0&&hit.block==='r'+o.id)
  const visible=buildings.filter(open)
  const turret=o=>!o.core && !(o.hacked>z.elapsed)
  if(!visible.includes(mind.lock)||!turret(mind.lock))
    mind.lock=visible.find(turret)||visible.find(o=>o.core)||visible[0]
  const structure=mind.lock
  const objective=barrier||structure
  const target=objective && gap(p,objective)<(barrier?1250:950) ? objective : enemy||objective

  let desired=approaching ? road : structure||base
  if(h.stuck>=12 && !barrier){
    mind.reverse=z.elapsed+24
    h.stuck=0
  }
  const reversing=mind.reverse>z.elapsed
  if(approaching && hit && !barrier && !reversing){
    if(!mind.detour || z.elapsed>=mind.retry || gap(p,mind.detour)<36){
      mind.detour=require('./bots.cjs').waypoint(p,road)
      mind.retry=z.elapsed+36
    }
    desired=mind.detour
  }
  const diff=angle(p,desired)-h.a
  const delta=Math.atan2(Math.sin(diff),Math.cos(diff))
  const stop=bumper ? (desired.core?156:120) : 230
  let gas=0
  if(reversing) gas=-.8
  else if(Math.abs(delta)<.85){
    if(approaching) gas=Math.min(1,gap(p,road)/75)
    else if(gap(p,desired)>stop) gas=bumper?1:Math.max(.2,Math.min(1,(gap(p,desired)-stop)/65))
  }
  return {target,structure,delta,gas,turn:reversing?0:Math.max(-1,Math.min(1,delta*5))}
}

function aim(p,target,speed,open) {
  const t=Math.min(.55,Math.max(0,gap(p,target)-62)/speed)
  const dx=target.x-target.fromX, dy=target.y-target.fromY
  // Ignore teleport and dash discontinuities. Never lead into a wall.
  if(Math.hypot(dx,dy)<=8){
    const lead={x:target.x+dx*60*t,y:target.y+dy*60*t}
    if(open(lead)) return angle(p,lead)
  }
  return angle(p,target)
}

function incoming(r,p) {
  let soonest=Infinity, threat
  function check(b,a,speed,limit) {
    const dx=p.x-b.x,dy=p.y-b.y
    if(dx*dx+dy*dy>limit*limit || !speed) return
    const c=Math.cos(a),s=Math.sin(a),forward=dx*c+dy*s
    if(forward<=0 || Math.abs(dx*s-dy*c)>75 || forward/speed>=soonest) return
    if(map.hit(b.x,b.y,p.x,p.y)) return
    soonest=forward/speed
    threat=b
  }
  for(const b of r.bullets)
    if(b.owner!==p.id && r.players.get(b.owner)?.team!==p.team)
      check(b,b.angle,Math.hypot(b.vx,b.vy),430)
  for(const s of r.control.shots)
    if([3,5,7,8].includes(s.kind)) check(s,s.a,s.speed,390)
  return threat
}

// Spread out across the road. Short-range kits close in, long-range kits kite.
function defend(p,mule,h,reach) {
  const distance=Math.min(480,reach*.78)
  const side=p.lane%2?1:-1
  const offsets=p.lane===2 ? [0,.25,-.25] : [side*1.05,side*.55,side*.25,side*.14,0,-side*.55]
  for(const offset of offsets){
    const a=h.a+offset
    const q={x:mule.x+Math.cos(a)*distance,y:mule.y+Math.sin(a)*distance}
    if(map.clear(q.x,q.y,32,p.id)&&!map.hit(mule.x,mule.y,q.x,q.y)) return q
  }
  if(gap(p,mule)<reach && !map.hit(p.x,p.y,mule.x,mule.y)) return p
  return mule
}

module.exports={plan,aim,incoming,defend}
