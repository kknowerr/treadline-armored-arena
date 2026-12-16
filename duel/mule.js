import * as Art from "./renderers/common.js"
export function drawRig(g,p,s,z){
 if(!z?.rig||p.hidden)return
 const h=p.drive||z.rig,x=p.x-s.camera.x,y=p.y-s.camera.y,a=p.drive?.a??p.bodyAngle??h.a,gun=h.seat===1&&!z.side?p.angle:h.gun,def=!!z.side,travel=p.trackTravel||0,fit=h.fit,mod=fit[0]+1,t=z.elapsed/60,lastFire=h.last/60,side=h.barrel||1,jet=h.jet,nose=h.nose/60,arm=h.arm,phase=1,live=true,swapAt=0,tau=Math.PI*2
function box(x,y,w,h,f,r=0){g.fillStyle=f;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function line(x,y,X,Y,f,w=1){g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=f;g.lineWidth=w;g.stroke()}
function ring(x,y,r,f,w=1,a=0,b=tau){g.beginPath();g.arc(x,y,r,a,b);g.strokeStyle=f;g.lineWidth=w;g.stroke()}
function label(s,x,y,f='#dbe7ec',size=13){g.textAlign='center';g.fillStyle=f;g.font='bold '+size+'px monospace';g.fillText(s,x,y)}
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
function fittings(body,dark,light){
 let {plate,shape}=Art
 for(let j of [-1,1]){
 if(fit[1]===0){shape(g,[[59,0],[58,27*j],[71,26*j],[78,0]],dark);line(74,0,68,23*j,light,2);line(69,0,64,23*j,body,4)}
 if(fit[1]===1){plate(g,54,22*j-6,22,12,3,dark);plate(g,73,22*j-3,19,6,2,'#889ca4');if(nose>.41)box(92,22*j-2,9,4,'#ffda74')}
 if(!fit[2]){plate(g,-81,21*j-8,22,16,4,dark);plate(g,-86,21*j-7,8,14,2,'#718998');box(-84,21*j-5,3,10,'#ffb34c');for(let k of [-77,-73,-69])box(k,21*j-5,2,10,'#718998');if(jet>0)shape(g,[[-87,21*j-5],[-116,21*j],[-87,21*j+5]],'#ffc65c')}
 if(fit[2]===2){plate(g,-79,16*j-8,19,16,4,'#586976');box(-76,16*j-7,4,14,'#ecddbb');box(-81,16*j-5,4,10,'#1c2c32')}
 }
 if(fit[1]===2){
 let L=76+244*arm
 if(arm>0){
 plate(g,58,-8,L-58,16,3,'#243541');box(60,-4,L-60,8,'#a9cad8')
 for(let i=90;i<L-8;i+=36)box(i,-8,6,16,'#546373')
 }
 plate(g,56,-13,17,26,4,dark)
 for(let j of [-1,1]){
 g.save();g.translate(L,12*j);g.scale(1,j)
 g.rotate(arm>.02?-.35:.22)
 shape(g,[[-7,-6],[8,-6],[arm>0?31:9,12],[arm>0?38:8,4],[arm>0?39:15,20],[1,18],[-7,8]],'#ffbd50')
 ring(0,0,4,'#20303b',4);g.restore()
 }
 }
 if(fit[2]===1){plate(g,-87,-21,26,42,4,'#384850');for(let j of [-12,0,12]){plate(g,-84,j-4,20,8,2,'#172835');box(-80,j-1,10,2,'#ffb63a')}}
 if(fit[3]>=0){
 const f=['#6ce6fe','#cda0ff','#a3ef96'][fit[3]]
 g.save();g.translate(-43,0);ring(0,0,4,'#102130',9);ring(0,0,8,f,1.5)
 if(!fit[3])ring(0,1,4,f,2,-2.85,-.29)
 if(fit[3]===1)ring(0,0,3.5,f,2)
 if(fit[3]===2)for(let j of [-1,1])line(-4,2*j,4,2*j,f,1.6)
 g.restore()}
}
const armLength=()=>86+72*Math.sin(Math.PI*clamp(arm/.8,0,1))
function moduleArt(body,dark,light){
 const {plate,shape}=Art
 const mount=(r,f)=>{g.beginPath();g.arc(0,0,r,0,tau);g.fillStyle=f;g.fill()}
 mount(27,'#172934');mount(24,'#758d9a');mount(21,'#243b49')
 for(let i=0;i<12;i++){g.rotate(tau/12);box(21,-1.5,3,3,i%3?'#c3d3db':light,1)}
 g.rotate(gun-a)
 plate(g,-14,-14,28,28,5,'#455e6b')
 for(let j of [-1,1])plate(g,-17,j*10-2,34,4,1,'#a7bfca')
 if(!mod){box(-6,-2,12,4,light);box(-2,-6,4,12,light);return}
 let q=phase?1:clamp((t-swapAt)/.32,0,1),kick=live?clamp(1-(t-lastFire)*6,0,1):0
 g.globalAlpha=q;g.translate(0,-19*(1-q)**2)
 if(mod===1){
 plate(g,10,-9,54,18,4,'#20313b')
 for(let j=0;j<5;j++){
 let f=Math.sin(t*(kick?38:4)+j*tau/5)
 box(15,6*f-1.4,48,2.8,f>0?'#91aab8':'#556b7b')}
 for(let i of [22,43,60]){plate(g,i,-10,6,20,2,'#516570');box(i+1,-8,2,16,'#b7c7ce')}
 for(let j of [-1,1]){plate(g,-18,16*j-6,27,12,3,dark);for(let i=-14;i<7;i+=5)box(i,16*j-3,3,6,'#e8ae54')}
 plate(g,-21,-13,41,26,6,body);plate(g,-14,-8,19,16,3,dark)
 for(let i=-10;i<3;i+=4)box(i,-5,2,10,light)
 if(kick>.6)box(67,-3,18*kick,6,'#ffdd85',2)
 }else if(mod===2){
 for(let j of [-1,1]){
 g.save();g.translate(j===side?-8*kick:0,j*11)
 Art.barrel(g,10,0,52,13);plate(g,53,-8,15,16,2,'#344956');box(59,-7,4,14,'#92a6ae')
 if(j===side&&kick>.3){
 g.save();g.globalAlpha=kick;g.shadowColor='#ff7823';g.shadowBlur=20
 shape(g,[[68,-7],[89,-19],[85,-6],[143,0],[85,6],[89,19],[68,7]],'#ff982d')
 box(68,-4,55*kick,8,'#fff8c4',4);g.restore()
 }
 g.restore()}
 shape(g,[[-27,-14],[-17,-23],[17,-23],[27,-13],[27,13],[17,23],[-17,23],[-27,14]],body)
 for(let j of [-1,1])plate(g,-16,j*16-3,29,6,2,dark)
 Art.hatch(g,-4,dark,light);box(15,-9,4,18,'#e4fbff')
 }else{
 plate(g,-23,-14,48,28,5,dark)
 for(let j of [-1,1]){
 g.save();g.translate(0,j*15);plate(g,-25,-12,54,24,4,body);plate(g,-20,-9,43,18,3,'#253946')
 for(let k of [-5,5]){box(-16,k-3,36,6,'#b6c8ce',2);shape(g,[[16,k-4],[26,k],[16,k+4]],'#ff884d')}
 for(let i of [-11,6])plate(g,i,-10,5,20,1,'#647986')
 g.restore()}
 box(-14,-2,29,4,light)
 }
}
function rig(z){
 const {plate,shape,hatch,teamPaint,barrel}=Art
 g.save();g.translate(x,y);g.scale(z,z);g.rotate(a)
 let {body,dark,light}=teamPaint(g,{angle:a},{isLocal:!def,events:[]})
 const speed=Math.min(1,Math.abs(h.v)/240),lean=(h.steer||0)*speed
 const bounce=s.reducedMotion?0:Math.sin(travel*.095)*speed
 box(-69,-37,138,84,'#050b1099',18)
 for(let j of [-1,1])for(let i of [-1,1]){
 g.save();g.translate(i*42,j*(33+bounce*i*.85)+lean*1.2)
 if(i>0)g.rotate((h.steer||0)*.31)
 plate(g,-23,-11,46,22,7,'#1c2933')
 for(let k=0;k<8;k++){let l=((k*5-travel%5+5)%40)-20;box(l,-9,3,18,'#50606b',1);box(l,-6,3,12,'#384850')}
 plate(g,-21,-4,42,8,3,dark);box(-17,-2,34,2,light);g.restore()}
 if(!s.reducedMotion)g.translate(-3*(h.pitch||0)+bounce*.55,-2*lean)
 shape(g,[[-68,-20],[-59,-30],[46,-30],[67,-16],[67,16],[46,30],[-59,30],[-68,20]],body)
 for(let j of [-1,1]){
 plate(g,-51,j*25-4,94,8,3,dark);box(-46,j*25-2,83,2,light)
 plate(g,53,j*15-4,10,8,2,'#ffefbb');box(-66,j*14-4,6,8,h.braking?'#fff5c3':h.v<0?'#d0f4ff':'#ff664d')
 if(h.braking){g.save();g.shadowBlur=13;g.shadowColor='#ff3017';box(-68,j*14-5,5,10,'#ff3816',2);g.restore()}
 }
 plate(g,-59,-18,32,36,6,dark);for(let k=-12;k<=12;k+=6)box(-54,k-1,22,3,'#a4eeff',1)
 shape(g,[[24,-18],[40,-18],[52,-10],[52,10],[40,18],[24,18]],'#192f40')
 box(30,-14,5,28,light);box(39,-10,3,20,'#5c879d')
 fittings(body,dark,light);moduleArt(body,dark,light);g.restore()
}

 g.save();rig(1)
 if(h.active){let color=['#6ce6fe','#cda0ff','#a3ef96'][fit[3]]
 if(fit[3]===1)ring(x,y,80,color,3)
 else for(let dir of fit[3]===2?[a,a+Math.PI]:[h.shield]){let d=fit[3]===2?.85:1.13;ring(x,y,80,color,4,dir-d,dir+d)}}
 h.names.forEach((n,i)=>{let u=x+(1-i)*(def?-89:89),f=def?'#ff968a':['#ffc35a','#56e3ee','#b7a0ff'][i]
 line(x+40*(1-i)*Math.cos(a),y+40*(1-i)*Math.sin(a),u,y-90,f)
 box(u-43,y-105,86,20,'#101d28',4);label(n.replace(/^Bot /,'').slice(0,11),u,y-91,f,12)})
 g.restore()
}
import {salvage} from "./control.js"
const badges=salvage.map(([name,f,path])=>'<svg aria-label="'+name+'" width="24" height="24" viewBox="0 0 32 32" fill="none" stroke="'+f+'" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="'+path+'"/></svg>')
// Server values go into innerHTML below, so escape them first.
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const clock=sec=>Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
function cellLine(z,p){
 const c=z.cell
 if(!c)return ''
 if(c.state==='wait')return 'POWER CELL IN '+clock(Math.ceil(c.in/60))
 if(c.state==='live')return 'POWER CELL ONLINE · CENTER'
 if(c.state==='carried')return c.carrier===p.id?'CARRYING THE CELL · RETURN TO BASE':'POWER CELL TAKEN'
 if(c.state==='banked')return (c.team===p.team?'YOUR TEAM':'ENEMY')+' BANKED THE CELL'
 return 'POWER CELL LOST'
}
function inventory(v,b,sec,p,z){
 const fmt=n=>Math.floor(n*100)/100
 return '<div style="display:flex;align-items:center;gap:12px;font:12px/1.25 var(--font)"><div style="color:'+(sec<=20?'#ff9b68':'#ffcf80')+'">ROUND '+esc(z.round||1)+'/'+esc(z.rounds||1)+'<br><strong style="font-size:17px">'+esc(clock(sec))+'</strong></div><div style="text-align:right;font-size:10px;line-height:18px">CARGO<br><span style="color:#8ba5b8">BANK</span></div>'+salvage.map(([name,f],i)=>'<div style="display:flex;align-items:center;gap:5px;border-left:1px solid #344955;padding-left:9px">'+badges[i]+'<div style="text-align:left;color:'+f+'">'+esc(fmt(v[i]))+' '+name+'<br><span style="color:#b6c8d7">'+esc(fmt(b[i]))+'</span></div></div>').join('')+'<div style="border-left:1px solid #344955;padding-left:10px;color:#ffcf80">'+esc(p.credits)+' CR<br><span style="font-size:10px;color:#acf5dd">+6 PER ROUND</span></div></div>'
  +'<div style="font-size:11px;color:#ffe681">'+esc(cellLine(z,p))+(z.teleport?' &nbsp;·&nbsp; <span style="color:#c7a2ff">TELEPORTER ONLINE</span>':'')+'</div>'+(sec<=20?'BANK AT BLUE DEPOT BEFORE TIME EXPIRES':'')
}
const HW={flux:'GRAVITATIONAL FLUX',hshsb:'HSHSB',backdoor:'INFINITE BACKDOOR'}
function parts(h){
 if(!h.parts)return ''
 return Object.entries({tracks:'TRACKS',gun:'WEAPON',arm:'ATTACHMENT'}).map(([k,n])=>{
  const q=h.parts[k]
  return q.down?'<span style="color:#ff7a63">'+n+' DOWN '+Math.ceil(q.down/60)+'s</span>':'<span style="color:#9fe9c4">'+n+' '+Math.round(100*q.hp/300)+'%</span>'
 }).join(' &nbsp; ')+(h.hw?' &nbsp; <span style="color:#ffe681">'+HW[h.hw]+(h.hwCd>0?' '+Math.ceil(h.hwCd/60)+'s':' READY')+'</span>':'')
}
function rounds(z){
 return (z.history||[]).map(e=>'R'+e.round+' &nbsp; '+esc(e.damage[0])+' / '+esc(e.damage[1])).join('<br>')
}
const phaseArt={
 shop:['ARMING','REARM AND REFIT','Spend your credits. Upgrades persist.','#ffbc58','M5 10H27V26H5ZM10 10V6H22V10M5 17H27M14 15H18V20H14Z'],
 gather:['GATHERING','SECURE THE SCRAPYARD','Control the center. Extract and bank materials.','#70d7bd','M4 12L16 5L28 12V24L16 29L4 24ZM4 12L16 19L28 12M16 19V29'],
 build:['ASSEMBLY','BUILD YOUR WAR MACHINE','Allocate salvage to the Mule and base defenses.','#ffbc58','M5 11H27V23H5ZM8 7H24V11M8 23V27M24 23V27M16 11V4'],
 attack:['ASSAULT','BREAK THE ENEMY LINE','Escort the Mule. Destroy enemy turrets and reactor.','#ff806a','M4 16H25M18 9L25 16L18 23M7 8H12M7 24H12'],
 defend:['DEFENSE','HOLD THE LINE','Intercept the Mule. Protect your reactor.','#83c9f5','M16 3L27 8V17Q26 24 16 29Q6 24 5 17V8ZM10 16L14 20L22 11']
}
let intro,introTimer
function clearIntro(){clearTimeout(introTimer);intro?.remove();intro=null}
function phaseIntro(z){
 clearIntro()
 const art=phaseArt[z.stage]
 if(!art||z.stage==='shop'&&z.round<2)return
 const [title,order,objective,color,path]=art
 intro=document.createElement('div');intro.className='yard-phase-intro'
 intro.style.setProperty('--phase-color',color)
 if(document.getElementById('motion')?.checked)intro.classList.add('still')
 intro.setAttribute('role','status')
 intro.innerHTML='<div class="yard-phase-plate"><div class="yard-phase-kicker">TREADLINE / SCRAPYARD &nbsp; // &nbsp; ROUND '+esc(z.round||1)+'</div><svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+path+'"/></svg><div class="yard-phase-title">'+title+'</div><div class="yard-phase-order">'+order+'</div><div class="yard-phase-objective">'+objective+'</div><div class="yard-phase-timer"></div></div>'
 document.body.append(intro)
 introTimer=setTimeout(clearIntro,3200)
}
let panel,frame,prev
export function yardUI(z,p,send){
 if(!z){clearIntro();frame?.remove();frame=null;panel?.remove();panel=null;prev=null;return}
 if(!panel){
 panel=document.createElement('div')
 document.body.append(panel)
 window.addEventListener('message',e=>{if(frame&&e.source===frame.contentWindow&&['saveFit','assemble'].includes(e.data.type))send(e.data)})
 }
 const stage=z.stage,b=z.bank[0],mine=p.rider&&z.rig?.crew?z.rig.crew.indexOf(p.id):-1,h=z.rig&&mine>=0?{...z.rig,seat:mine}:z.rig,sec=Math.ceil(z.left/60),score=esc(z.damage.join('   /   '))
 if(stage!==prev){
 prev=stage
 phaseIntro(z)
 document.querySelectorAll('dialog[open]').forEach(d=>d.close())
 frame?.remove();frame=null
 panel.style.cssText='position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;color:#eefaff;background:#0a161ef2;font:13px/1.6 var(--font);text-align:center;padding:6px 16px;border:1px solid #496476;border-radius:7px;box-shadow:0 5px 15px #03091255;pointer-events:none;max-width:70vw'
 if(stage==='build'){
 if(document.pointerLockElement)document.exitPointerLock();frame=document.createElement('iframe');frame.src='/garage.html';frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:#101920;z-index:99999';document.body.append(frame)
 }
 if(stage==='result'||stage==='break')panel.style.cssText+=';top:40%;padding:30px;font-size:21px;pointer-events:auto'
 }
 if(frame){frame.contentWindow.postMessage({bank:b,plan:z.plan,names:z.crew,name:p.name,left:z.left,hw:z.hardware?.[0]||null,round:z.round,rounds:z.rounds},location.origin);return}
 let msg
 if(stage==='gather')msg=inventory(p.cargo||[0,0,0],b,sec,p,z)
 else if(stage==='shop')msg='ROUND '+esc(z.round)+' / '+esc(z.rounds)+' &nbsp; BUY PHASE &nbsp; '+esc(clock(sec))+'<br><span style="font-size:11px">'+esc(p.credits)+' CR · Open the shop to buy items. They stay for the whole match.</span>'
 else if(stage==='break')msg=esc(z.reason)+'<br>BASE DAMAGE &nbsp; '+score+'<br>'+(z.side?(z.round<z.rounds?'Round '+esc(z.round+1)+' buy phase':'Results'):'Defend the blue core')+' in '+sec
 else if(stage==='result')msg=(z.damage[0]===z.damage[1]?'DRAW':z.damage[0]>z.damage[1]?'VICTORY':'DEFEAT')+'<br>BASE DAMAGE &nbsp; '+score+'<br><span style="font-size:14px">'+rounds(z)+'</span><br><a href="/" style="color:#ffbd58">Return to hangar</a>'
 else if(!z.side&&!p.mule&&!p.rider)msg='ESCORT THE MULE &nbsp; '+esc(sec)+'s &nbsp; BLUE '+esc(z.damage[0])+' / RED '+esc(z.damage[1])+'<br>Shoot turrets and the reactor · Stay close to repair its parts faster<br><span style="font-size:11px">'+parts(h)+'</span>'
 else msg=(z.side?'DEFEND BLUE':'DESTROY RED BASE →')+' &nbsp; '+esc(sec)+'s &nbsp; BLUE '+esc(z.damage[0])+' / RED '+esc(z.damage[1])+'<br>'+(z.side?'Defend the reactor · Shoot the tracks, weapon or attachment to disable them':(matchMedia('(pointer: coarse)').matches?['DRIVER · Left stick','GUNNER · Right stick','SYSTEMS · Right stick for shield']:['DRIVER'+(h.fit[1]===2?' · Fire throws, dash pins':''),'GUNNER · Hold to fire',h.fit[3]<0?'SYSTEMS · No shield':'SYSTEMS · Hold to shield'])[h.seat]+' · '+esc(Math.ceil(p.hp))+' HP'+(h.fit[3]>=0?' · Shield '+esc(Math.round(100*h.energy))+'%':''))+'<br><span style="font-size:11px">'+parts(h)+'</span>'
 if(panel.dataset.msg!==msg){panel.innerHTML=msg;panel.dataset.msg=msg}
}
