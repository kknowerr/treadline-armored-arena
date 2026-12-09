const field=document.getElementById('field'),ctx=field.getContext('2d');
const camera={x:0,y:0};
const clamp=Arena.clamp;
// Gold shell artwork from the original tank prototype.
function drawGoldBullet(b){

    const sx=b.x-camera.x;
    const sy=b.y-camera.y;


    ctx.save();

    ctx.translate(sx,sy);
    ctx.rotate(b.angle);


    // Trail
    ctx.save();

    ctx.globalAlpha=0.20;
    ctx.strokeStyle="#d59b28";
    ctx.lineWidth=3.5;
    ctx.lineCap="round";

    ctx.beginPath();
    ctx.moveTo(-15,0);
    ctx.lineTo(-6,0);
    ctx.stroke();

    ctx.restore();


    // Outline
    ctx.beginPath();

    ctx.ellipse(
        0,0,
        11.5,7.5,
        0,
        0,
        Math.PI*2
    );

    ctx.fillStyle="#a86e18";
    ctx.fill();


    // Main
    ctx.beginPath();

    ctx.ellipse(
        0,0,
        9,5.7,
        0,
        0,
        Math.PI*2
    );

    ctx.fillStyle="#e0ad3c";
    ctx.fill();


    // Center
    ctx.beginPath();

    ctx.ellipse(
        1,0,
        5.8,3.5,
        0,
        0,
        Math.PI*2
    );

    ctx.fillStyle="#f1c65b";
    ctx.fill();


    // Highlight
    ctx.beginPath();

    ctx.ellipse(
        1.5,-2,
        3.8,1.3,
        0,
        0,
        Math.PI*2
    );

    ctx.fillStyle=
        "rgba(255,238,175,.75)";

    ctx.fill();


    ctx.restore();
}


const markTiles=Array.from({length:4},(_,variant)=>{
  const tile=document.createElement('canvas');tile.width=12;tile.height=66;
  const g=tile.getContext('2d');
  for(const cy of [11,55]){
    g.fillStyle='#535341';g.globalAlpha=.30;g.fillRect(1,cy-8,9,16);g.globalAlpha=.83;
    for(const side of [-1,1]){
      g.beginPath();g.moveTo(1,cy+side*7);g.lineTo(5,cy+side*8);g.lineTo(8,cy+side*2);g.lineTo(4,cy+side);g.closePath();g.fill();
      g.fillRect(3+variant%2,cy+side*9,2,1);
    }
    g.fillStyle='#434637';g.fillRect(8,cy-1,2,2);
    // Small voids leave the soil visible between the raised rubber lugs.
    g.clearRect(2+variant,cy-5,1.4,1.2);g.clearRect(4,cy+4+variant%2,1,1);
  }
  return tile;
});
function box(x,y,w,h,r,fill){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
}
const art=tankArtwork(ctx,camera),exhaust=[],ghosts=[];
let lastGhost=-1000;
let lastExhaust=-1000;
const smokeBursts=[],observedShots=new Map();
function resetFieldEffects(){smokeBursts.length=0;observedShots.clear();exhaust.length=0;ghosts.length=0;lastGhost=lastExhaust=-1000;}
function drawBarrelSmoke(w){
  for(const [id,t] of Object.entries(w.tanks)){
    if(t.dead){observedShots.delete(id);continue;}
    const previous=observedShots.get(id),age=w.time-t.shotAt;
    if(age<0||t.shotAt<0||age>850||previous===t.shotAt||age<Arena.classes[t.type].rate+45)continue;
    observedShots.set(id,t.shotAt);
    for(let i=0;i<7;i++){
      const a=t.angle+(Math.random()-.5)*1.5,d=8+Math.random()*20;
      smokeBursts.push({x:t.x-Math.cos(t.angle)*27,y:t.y-Math.sin(t.angle)*27,vx:-Math.cos(a)*d,vy:-Math.sin(a)*d-8,born:w.time,radius:2+Math.random()*3});
    }
  }
  for(let i=smokeBursts.length-1;i>=0;i--){
    const puff=smokeBursts[i],age=(w.time-puff.born)/700;if(age>=1){smokeBursts.splice(i,1);continue;}
    ctx.beginPath();ctx.arc(puff.x-camera.x+puff.vx*age,puff.y-camera.y+puff.vy*age,puff.radius+age*6,0,Math.PI*2);
    ctx.fillStyle='rgba(93,99,86,'+(.16*(1-age))+')';ctx.fill();
  }
}
function drawArena(w,id){
  const me=w.tanks[id];if(!me)return;
  const width=innerWidth,height=innerHeight;
  camera.x=clamp(me.x-width/2,0,Math.max(0,Arena.SIZE-width));camera.y=clamp(me.y-height/2,0,Math.max(0,Arena.SIZE-height));
  const visible=(x,y,margin=90)=>x>=camera.x-margin&&y>=camera.y-margin&&x<=camera.x+width+margin&&y<=camera.y+height+margin;
  ctx.save();ctx.translate(-camera.x,-camera.y);ctx.fillStyle='#ddd';ctx.fillRect(camera.x,camera.y,width,height);
  ctx.strokeStyle='#c8c8c8';ctx.lineWidth=1;ctx.beginPath();
  for(let x=Math.floor(camera.x/50)*50;x<=camera.x+width;x+=50){ctx.moveTo(x,camera.y);ctx.lineTo(x,camera.y+height);}
  for(let y=Math.floor(camera.y/50)*50;y<=camera.y+height;y+=50){ctx.moveTo(camera.x,y);ctx.lineTo(camera.x+width,y);}
  ctx.stroke();ctx.strokeStyle='#aaa';ctx.lineWidth=6;ctx.strokeRect(0,0,Arena.SIZE,Arena.SIZE);
  for(const [x,y] of Arena.depots){
    if(!visible(x,y,240))continue;
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#2aa7df0a';ctx.fillRect(-139,-139,278,278);ctx.strokeStyle='#879ca6';ctx.lineWidth=2;ctx.setLineDash([14,9]);ctx.strokeRect(-139,-139,278,278);ctx.setLineDash([]);
    ctx.textAlign='center';ctx.fillStyle='#697a82';ctx.font='bold 13px ui-monospace, monospace';ctx.fillText('SUPPLY DEPOT  /  B',0,120);
    ctx.beginPath();ctx.arc(0,0,185,0,Math.PI*2);ctx.strokeStyle='#81949c55';ctx.stroke();ctx.restore();
  }
  for(const m of w.marks){
    if(!visible(m.x,m.y,42))continue;
    ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.a);ctx.globalAlpha=.29*clamp(1-(w.time-m.born)/Arena.TRAIL_LIFE,0,1);ctx.drawImage(markTiles[m.id%markTiles.length],-6,-33);ctx.restore();
  }
  for(const b of w.boxes){
    if(b.dead||!visible(b.x,b.y))continue;ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.id*.53);
    box(-15,-12,36,34,3,'#69624455');box(-17,-17,34,34,3,'#514a30');box(-15,-15,30,30,2,b.hp<55?'#ab8655':'#c6a15c');
    ctx.strokeStyle='#8c703f';ctx.lineWidth=3;ctx.strokeRect(-11,-11,22,22);ctx.beginPath();ctx.moveTo(-10,-10);ctx.lineTo(10,10);ctx.moveTo(10,-10);ctx.lineTo(-10,10);ctx.stroke();
    ctx.fillStyle='#e6cc88';ctx.fillRect(-16,-15,32,3);ctx.restore();
  }
  ctx.restore();
  if(w.time-lastGhost>=35){
    lastGhost=w.time;
    for(const t of Object.values(w.tanks)){
      if(!t.dead&&t.dashEnd>w.time&&visible(t.x,t.y))ghosts.push({pose:{...t},born:w.time});
    }
  }
  for(let i=ghosts.length-1;i>=0;i--){
    const g=ghosts[i],age=w.time-g.born;
    if(age>=300){ghosts.splice(i,1);continue;}
    art.drawTank(g.pose,g.pose.id===id,w.time,.22*(1-age/300));
  }
  for(const t of Object.values(w.tanks)){
    if(t.dead||!visible(t.x,t.y))continue;
    art.drawTank(t,t.id===id,w.time);
    if(t.bot&&Arena.botTiers[t.tier]){
      ctx.save();ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.lineWidth=3;
      ctx.strokeStyle='#fff';ctx.fillStyle='#433e3e';
      const label=Arena.botTiers[t.tier].label;
      ctx.strokeText(label,t.x-camera.x,t.y-camera.y-54);
      ctx.fillText(label,t.x-camera.x,t.y-camera.y-54);ctx.restore();
    }
    if(t.type==='vanguard'){
      art.drawAegis(t,w.time,t.id===id);
      if(t.eEnd>w.time)art.drawCut(t,w.time);
    }
  }
  drawMissilesAndImpacts(w);
  drawBarrelSmoke(w);
  for(const b of w.bullets)if(visible(b.x,b.y))drawGoldBullet(b);
  if(!me.dead){
    // Anchor the sight to the actual player position, including at map edges.
    ctx.save();ctx.translate(me.x-camera.x,me.y-camera.y);ctx.rotate(Math.atan2(aimY,aimX));
    ctx.beginPath();ctx.arc(0,0,3,0,2*Math.PI);
    ctx.moveTo(65,-4);ctx.lineTo(70,0);ctx.lineTo(65,4);
    ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke();
    ctx.lineWidth=1.4;ctx.strokeStyle='#164f68';ctx.stroke();ctx.restore();
  }
  drawRadar(w,me);
}
function drawRadar(w,me){
  const r=document.getElementById('radar').getContext('2d'),s=144/Arena.SIZE;
  r.fillStyle='#eee';r.fillRect(0,0,144,144);r.strokeStyle='#ccc';r.lineWidth=1;
  for(let n=0;n<=144;n+=24){r.beginPath();r.moveTo(n,0);r.lineTo(n,144);r.moveTo(0,n);r.lineTo(144,n);r.stroke();}
  for(const [x,y] of Arena.depots){r.strokeStyle='#7597a7';r.strokeRect(x*s-3,y*s-3,6,6);}
  for(const t of Object.values(w.tanks))if(!t.dead&&t!==me&&Math.hypot(t.x-me.x,t.y-me.y)<650){r.fillStyle='#d95f59';r.fillRect(t.x*s-1,t.y*s-1,2,2);}
  r.fillStyle='#2aa7df';r.beginPath();r.arc(me.x*s,me.y*s,3,0,Math.PI*2);r.fill();
}

function drawMissilesAndImpacts(w){
  const emit=w.time-lastExhaust>=30;
  if(emit)lastExhaust=w.time;
  for(const m of w.missiles){
    if(emit)exhaust.push({x:m.x-Math.cos(m.angle)*16,y:m.y-Math.sin(m.angle)*16,born:w.time,fire:Math.random()<.55});
  }
  for(let i=exhaust.length-1;i>=0;i--){
    const p=exhaust[i],q=(w.time-p.born)/260;
    if(q>=1){exhaust.splice(i,1);continue;}
    ctx.save();ctx.globalAlpha=(1-q)*(p.fire?.72:.2);ctx.fillStyle=p.fire?'#e0ad3c':'#626a6e';
    ctx.beginPath();ctx.arc(p.x-camera.x,p.y-camera.y,3+2*q,0,2*Math.PI);ctx.fill();ctx.restore();
  }
  for(const m of w.missiles){
    ctx.save();ctx.translate(m.x-camera.x,m.y-camera.y);ctx.rotate(m.angle);art.drawMissileSpriteLocal();ctx.restore();
  }
  for(const e of w.effects){
    const life=e.type==='shield'?220:e.type==='explosion'?430:700,q=(w.time-e.born)/life;
    if(q<0||q>=1||(e.type==='bounty'&&e.owner!==myId))continue;
    ctx.save();ctx.translate(e.x-camera.x,e.y-camera.y);ctx.globalAlpha=1-q;
    if(e.type==='bounty'){
      ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.fillStyle='#10546b';
      ctx.fillText('+'+e.salvage+' salvage · +'+e.xp+' XP',0,-55-24*q);
    }else if(e.type==='damage'){
      ctx.font='bold 18px Arial';ctx.fillStyle='#7a4d10';ctx.fillText('−'+e.amount,0,-40*q);
    }else{
      const shield=e.type==='shield',r=(shield?4:10)+(shield?16:58)*(1-(1-q)**3);
      ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);
      if(!shield){ctx.fillStyle='rgba(224,173,60,.28)';ctx.fill();}
      ctx.strokeStyle=shield?'#73dcf5':'#a86e18';ctx.lineWidth=1+(shield?2:5)*(1-q);ctx.stroke();
    }
    ctx.restore();
  }
}
