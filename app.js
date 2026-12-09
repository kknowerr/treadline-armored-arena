const $=id=>document.getElementById(id);
const symbols={
  vanguard:'<path d="M12 3 21 6v6c0 4-5 7-9 10-4-3-9-6-9-10V6z"/><path d="m7 13 5-5 5 5m-10 4 5-5 5 5"/>',
  wraith:'<path d="m12 4 8 3-7 12-1-7-7 2z"/><path d="m4 18 3-2m0 5 3-3"/>',
  bastion:'<path d="m3 9 9-5 9 5-9 5zM3 13l9 5 9-5M3 17l9 5 9-5"/>',
  ammo:'<path d="m5 16 8-10 6-2-1 6-9 10zM5 13l7 6"/>',
  loader:'<path d="m5 8 7-4 7 4-7 4zM5 12l7 4 7-4M5 16l7 4 7-4"/>',
  siphon:'<path d="m7 17 8-10m-3 0h4v4M4 12v7h7"/>',
  armor:'<path d="M3 7 12 3l9 4v8l-9 6-9-6zM7 9l5-2 5 2v4l-5 4-5-4z"/>',
  repair:'<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  shield:'<path d="M12 3 21 7v6l-9 8-9-8V7zM7 11l4 4 6-7"/>',
  drive:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  pulse:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  boost:'<path d="m5 4 7 8-7 8m7-16 7 8-7 8"/>'
};
function icon(id){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+symbols[id]+'</svg>';}
let selected='vanguard',world=null,myId=null,shared=false,session=null,events=null,seq=0,filter='All',pendingBuy=false;
let shopFeedback='',uiStamp='',shopStamp='',previous=0,accum=0,lastSend=0,noticeUntil=0,connectLost=false;
let previousPacket=null,packetAt=0,packetGap=50;
// A short, tank-relative aim vector keeps small trackpad swipes responsive.
const aimRadius=36;
let aimX=aimRadius,aimY=0,firing=false;
function captureAim(){
  if(document.pointerLockElement===field||!field.requestPointerLock)return;
  try{field.requestPointerLock()?.catch(()=>{});}catch{}
}
function releaseAim(){
  if(document.pointerLockElement===field)document.exitPointerLock();
}
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==field)clearInput();});

const held=new Set(),tapped={};
function resizeCanvas(canvas,width,height){
  const dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return c;
}
function drawModel(){
  const canvas=$('model'),w=260,h=125,c=resizeCanvas(canvas,w,h);
  const a=tankArtwork(c,{x:0,y:0});
  a.drawTank({x:w/2,y:h*.60,angle:-.28,base:-.28,phase:0,type:'vanguard',hp:500,items:{},shotAt:-2000,lastMissile:-2000},true,0);
}
drawModel();
const modeProbe=location.protocol.startsWith('http')?fetch('/api/mode',{signal:AbortSignal.timeout(2400)}).then(r=>r.ok?r.json():null).then(data=>{shared=data?.mode==='shared';if(shared)$('mode').textContent='SHARED ARENA';}).catch(()=>{}):Promise.resolve();
function notice(message,ms=2400){$('notice').textContent=message;noticeUntil=performance.now()+ms;}
async function post(path,data){const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const reply=await res.json();if(!res.ok)throw new Error(reply.error||'Connection failed.');return reply;}
function receive(e){
  const data=JSON.parse(e.data),old=world?.marks||[],last=old.at(-1)?.id||0;
  data.marks=old.filter(m=>data.time-m.born<Arena.TRAIL_LIFE).concat(data.marks.filter(m=>m.id>last));
  previousPacket=world;packetGap=previousPacket?clamp(data.time-previousPacket.time,16,100):50;
  packetAt=performance.now();world=data;connectLost=false;
}
// Blend only the displayed pose. Purchases, hits and trail stamps use the host's state.
function displayedWorld(now){
  if(!session||!previousPacket)return world;
  const mix=clamp((now-packetAt)/packetGap,0,1),tanks={};
  for(const [id,t] of Object.entries(world.tanks)){
    const old=previousPacket.tanks[id];
    if(!old||old.dead||t.dead||Math.hypot(t.x-old.x,t.y-old.y)>140){tanks[id]=t;continue;}
    tanks[id]={...t,x:old.x+(t.x-old.x)*mix,y:old.y+(t.y-old.y)*mix,
      angle:old.angle+Arena.angleDiff(old.angle,t.angle)*mix,base:old.base+Arena.angleDiff(old.base,t.base)*mix,
      phase:old.phase+(t.phase-old.phase)*mix};
  }
  return {...world,tanks};
}
async function deploy(){
  $('deploy').disabled=true;
  try{
    await modeProbe;
    if(shared){
      session=await post('join',{type:selected});myId=session.id;
      events=new EventSource('/api/events?session='+encodeURIComponent(session.token));
      events.onmessage=receive;
      events.onerror=()=>{connectLost=true;clearInput();notice('Arena connection interrupted. Reconnecting…',5000);};
    }else{world=Arena.create();myId='pilot';Arena.add(world,myId,selected);}
    $('garage').hidden=true;$('hud').hidden=false;field.hidden=false;document.body.classList.add('playing');
    aimX=aimRadius;aimY=0;captureAim();
    resizeCanvas(field,innerWidth,innerHeight);previous=performance.now();accum=0;uiStamp='';shopStamp='';shopFeedback='';
    notice('Hunt labeled bots for salvage and XP. B opens the depot. Esc frees the pointer.',4200);
  }catch(error){$('mode').textContent=error.message;}
  finally{$('deploy').disabled=false;}
}
$('deploy').onclick=deploy;
function releaseSession(){
  events?.close();events=null;
  if(session){navigator.sendBeacon('/api/leave',JSON.stringify({token:session.token}));session=null;}
}
function exitArena(){
  releaseAim();releaseSession();world=null;previousPacket=null;myId=null;connectLost=false;clearInput();resetFieldEffects();
  for(const d of [$('shop'),$('leave')])if(d.open)d.close();
  field.hidden=true;$('garage').hidden=false;$('hud').hidden=true;document.body.classList.remove('playing');drawModel();$('deploy').focus();
}
window.addEventListener('pagehide',releaseSession);
window.addEventListener('pageshow',e=>{if(e.persisted&&myId)exitArena();});
$('leaveBtn').onclick=()=>{releaseAim();clearInput();$('leave').showModal();};
$('cancelLeave').onclick=()=>$('leave').close();$('confirmLeave').onclick=exitArena;
function me(){return world?.tanks[myId];}
function clearInput(){held.clear();firing=false;for(const k of Object.keys(tapped))delete tapped[k];}
function getInput(){
  return {x:Number(held.has('d'))-Number(held.has('a')),y:Number(held.has('s'))-Number(held.has('w')),
    angle:Math.atan2(aimY,aimX),fire:firing};
}
function use(key,angle){
  const t=me();if(!t||t.dead||connectLost)return;
  if(session)post('control',{token:session.token,action:'ability',key,angle,seq:++seq,input:getInput()}).catch(()=>notice('Ability input interrupted.'));
  else Arena.ability(world,t,key,angle);
}
function openShop(){if(!me())return;releaseAim();clearInput();shopFeedback='';shopStamp='';$('shop').showModal();renderShop();}
$('shopBtn').onclick=openShop;$('closeShop').onclick=()=>$('shop').close();
$('shop').addEventListener('close',()=>{clearInput();});
addEventListener('keydown',e=>{
  if(!myId)return;const key=e.key.toLowerCase();if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if($('leave').open)return;
  if(key==='b'){e.preventDefault();if($('shop').open)$('shop').close();else openShop();return;}
  if($('shop').open)return;
  if(['w','a','s','d'].includes(key)){
    e.preventDefault();held.add(key);const now=performance.now();
    const angle={w:-Math.PI/2,s:Math.PI/2,a:Math.PI,d:0}[key];
    if(now-(tapped[key]??-Infinity)<=250){use('boost',angle);delete tapped[key];}else tapped[key]=now;
  }
  if(key==='y')use('guided',getInput().angle);
  if(key==='e'||key==='r'){e.preventDefault();use(key,getInput().angle);}
});
addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
field.addEventListener('mousemove',e=>{
  if(!myId||$('shop').open||$('leave').open)return;
  const x=aimX+e.movementX,y=aimY+e.movementY,length=Math.hypot(x,y);
  if(length<.01)return;
  const scale=Math.min(1,aimRadius/length);
  aimX=x*scale;aimY=y*scale;
});
field.addEventListener('contextmenu',e=>e.preventDefault());
field.addEventListener('mousedown',e=>{
  captureAim();
  if(e.button===2)use('missile',getInput().angle);
  if(e.button===0)firing=true;
});
addEventListener('mouseup',()=>{firing=false;});
addEventListener('blur',()=>{releaseAim();clearInput();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();previous=performance.now();});
window.addEventListener('resize',()=>{if(myId)resizeCanvas(field,innerWidth,innerHeight);});
function renderShop(){
  const t=me();if(!t)return;
  const nearby=Arena.nearestDepot(t),count=Object.keys(t.items).length;
  const stamp=JSON.stringify([t.credits,t.items,!!t.dead,nearby,pendingBuy,filter,shopFeedback]);if(stamp===shopStamp)return;shopStamp=stamp;
  $('shopWallet').textContent=t.credits+' SALVAGE';$('slots').textContent=count+' / 4 EQUIPMENT SLOTS';
  $('shopStatus').textContent=shopFeedback||(t.dead?'Requisitions resume after respawn.':nearby?'Depot in range. Equip up to four items and upgrade each to rank III.':'Return to a marked depot to purchase equipment.');
  $('filters').innerHTML=['All','Weapon','Armor','Utility'].map(v=>'<button class="'+(v===filter?'active':'')+'" aria-pressed="'+(v===filter)+'" data-filter="'+v+'">'+v+'</button>').join('');
  $('catalog').innerHTML=Arena.items.filter(i=>filter==='All'||i.category===filter).map(i=>{
    const level=t.items[i.id]||0,cost=Arena.price(i,level),full=level>=3,locked=pendingBuy||full||t.dead||!nearby||t.credits<cost||(!level&&count>=4);
    return '<article class="product"><span class="item-icon">'+icon(i.icon)+'</span><span class="role">'+i.category+(level?' / RANK '+['','I','II','III'][level]:'')+'</span><h3>'+i.name+'</h3><p>'+i.desc+'</p><button data-buy="'+i.id+'" '+(locked?'disabled':'')+'>'+(full?'Max rank':(level?'Upgrade':'Equip')+' · '+cost)+'</button></article>';
  }).join('');
}
$('filters').onclick=e=>{if(e.target.dataset.filter){filter=e.target.dataset.filter;renderShop();}};
$('catalog').onclick=async e=>{
  const id=e.target.dataset.buy,t=me();if(!id||pendingBuy||!t)return;
  pendingBuy=true;renderShop();
  try{
    const error=session?(await post('control',{token:session.token,action:'buy',item:id})).error:Arena.buy(t,id);
    shopFeedback=error||Arena.items.find(i=>i.id===id).name+' equipped.';
  }catch{shopFeedback='Purchase interrupted. Check your loadout.';}
  finally{pendingBuy=false;renderShop();}
};
function updateHud(t,now){
  const c=Arena.classes[t.type],hp=Math.ceil(t.hp),max=Arena.maxHP(t),near=Arena.nearestDepot(t);
  const cooldown=k=>Math.max(0,Math.ceil((t[k]-world.time)/1000));
  const visibleEnemies=Object.values(world.tanks).filter(p=>p.id!==t.id&&!p.dead&&Math.abs(p.x-t.x)<innerWidth/2&&Math.abs(p.y-t.y)<innerHeight/2);
  const target=visibleEnemies.sort((a,b)=>Number(a.bot)-Number(b.bot)||Math.hypot(a.x-t.x,a.y-t.y)-Math.hypot(b.x-t.x,b.y-t.y))[0];
  $('yourHp').textContent='YOU   '+hp+' / '+max;$('yourBar').max=max;$('yourBar').value=hp;
  $('enemyHp').textContent=target?(Arena.botTiers[target.tier]?.label.toUpperCase()??'OPPONENT')+'   '+Math.ceil(target.hp)+' / '+Arena.maxHP(target):'NO OPPONENT IN VIEW';
  $('enemyBar').max=target?Arena.maxHP(target):1;$('enemyBar').value=target?target.hp:0;
  const stamp=[t.id,t.type,t.guided,hp,max,t.kills,t.credits,t.xp,near,...['boost','e','r'].map(cooldown)].join('/');
  if(uiStamp!==stamp){
    uiStamp=stamp;$('pilotName').textContent=c.name;$('hull').textContent=hp+' / '+max+' HP';$('hpBar').style.width=100*hp/max+'%';
    const xp=t.xp??0,step=Arena.XP_PER_LEVEL;
    $('experience').textContent='LV '+(1+Math.floor(xp/step))+' · '+(xp%step)+' / '+step+' XP';
    $('wallet').textContent=t.credits+' SALVAGE';$('kills').textContent=t.kills+' KOs';$('sector').textContent=near?'SUPPLY DEPOT':'OPEN FIELD';
    $('skillHud').innerHTML=[['boost','2×','Boost'],['e','E',c.e],['r','R',c.r]].map(([k,key,label])=>'<div class="skill"><kbd>'+key+'</kbd><b>'+label+'</b><small>'+(cooldown(k)?cooldown(k)+'s':'READY')+'</small></div>').join('')+'<div class="skill"><kbd>RMB</kbd><b>Missile</b><small>Y · '+(t.guided?'GUIDED':'DIRECT')+'</small></div>';
  }
  if(t.dead){notice('Hull lost · Respawning in '+Math.ceil((t.dead-world.time)/1000)+'s',100);}
  else if(now>noticeUntil)$('notice').textContent='';
  if($('shop').open)renderShop();
}
function loop(now){
  const elapsed=Math.min(100,Math.max(0,now-previous));previous=now;
  if(world&&me()){
    const t=me();if(session){
      if(now-lastSend>85&&!connectLost){lastSend=now;post('control',{token:session.token,input:getInput(),seq:++seq}).catch(()=>{});}
    }else{
      t.input=getInput();accum+=elapsed;
      while(accum>=Arena.STEP){Arena.step(world);accum-=Arena.STEP;}
    }
    drawArena(displayedWorld(now),myId);updateHud(t,now);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
