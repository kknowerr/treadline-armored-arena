const field=document.getElementById('field'),ctx=field.getContext('2d');
const camera={x:0,y:0};
const CUT_LENGTH=108,SHIELD_DEPLOY=220,SHIELD_HOLD=1500,SHIELD_RETRACT=220;
const clamp=Arena.clamp,ease=t=>t*t*(3-2*t);
// Keep the prototype's blade, articulated shield projector and gold shell artwork.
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


function drawSword(
    x,
    y,
    angle,
    alpha=1
){

    const sx=x-camera.x;
    const sy=y-camera.y;


    ctx.save();

    ctx.globalAlpha=alpha;

    ctx.translate(sx,sy);
    ctx.rotate(angle);


    // Hilt
    ctx.fillStyle="#68777e";

    ctx.fillRect(
        24,-7,
        25,14
    );

    ctx.strokeStyle="#4f5960";
    ctx.lineWidth=3;

    ctx.strokeRect(
        24,-7,
        25,14
    );


    // Guard
    ctx.fillStyle="#2aa7df";

    ctx.fillRect(
        43,-15,
        8,30
    );

    ctx.strokeStyle="#187ba7";

    ctx.strokeRect(
        43,-15,
        8,30
    );


    // Aura
    ctx.save();

    ctx.globalAlpha*=0.25;

    ctx.shadowColor=
        "rgba(42,167,223,.8)";

    ctx.shadowBlur=16;


    ctx.beginPath();

    ctx.moveTo(49,-13);
    ctx.lineTo(CUT_LENGTH,-10);
    ctx.lineTo(CUT_LENGTH+26,0);
    ctx.lineTo(CUT_LENGTH,10);
    ctx.lineTo(49,13);

    ctx.closePath();

    ctx.fillStyle="#2aa7df";
    ctx.fill();

    ctx.restore();


    // Blade
    ctx.save();

    ctx.globalAlpha*=0.72;

    ctx.beginPath();

    ctx.moveTo(49,-8);
    ctx.lineTo(CUT_LENGTH,-7);
    ctx.lineTo(CUT_LENGTH+22,0);
    ctx.lineTo(CUT_LENGTH,7);
    ctx.lineTo(49,8);

    ctx.closePath();

    ctx.fillStyle="#2aa7df";
    ctx.fill();

    ctx.strokeStyle="#187ba7";
    ctx.lineWidth=3;
    ctx.stroke();

    ctx.restore();


    // Edge
    ctx.save();

    ctx.globalAlpha*=0.8;

    ctx.strokeStyle=
        "rgba(220,247,255,.95)";

    ctx.lineWidth=2;

    ctx.beginPath();

    ctx.moveTo(55,-2);
    ctx.lineTo(CUT_LENGTH+13,0);

    ctx.stroke();

    ctx.restore();


    ctx.restore();
}


function drawShield(time, player){
    const shieldStart=player.rEnd-1940;
    const shieldActive=player.rEnd>time;

    if(!shieldActive)
        return;


    const elapsed=
        time-shieldStart;

    let extension=1;
    let shieldAlpha=1;


    if(elapsed<SHIELD_DEPLOY){

        const t=
            elapsed/
            SHIELD_DEPLOY;

        extension=ease(t);

        shieldAlpha=
            clamp(
                (t-0.25)/0.75,
                0,
                1
            );
    }


    else if(
        elapsed<
        SHIELD_DEPLOY+
        SHIELD_HOLD
    ){

        extension=1;
        shieldAlpha=1;
    }


    else{

        const t=
            (
                elapsed-
                SHIELD_DEPLOY-
                SHIELD_HOLD
            )/
            SHIELD_RETRACT;

        extension=
            1-ease(t);

        shieldAlpha=
            1-t;
    }


    const sx=
        player.x-camera.x;

    const sy=
        player.y-camera.y;


    const angle=
        player.angle;


    ctx.save();

    ctx.translate(sx,sy);
    ctx.rotate(angle);


    const rearX=-25;
    const rearY=18;

    const elbowX=
        -2+
        20*extension;

    const elbowY=39;

    const frontX=
        76*extension;

    const frontY=
        31*(1-extension);


    ctx.lineCap="round";
    ctx.lineJoin="round";


    // Arm outline
    ctx.beginPath();

    ctx.moveTo(rearX,rearY);

    ctx.quadraticCurveTo(
        -10,43,
        elbowX,elbowY
    );

    ctx.quadraticCurveTo(
        48,39,
        frontX,frontY
    );

    ctx.strokeStyle="#4f5960";
    ctx.lineWidth=16;
    ctx.stroke();


    // Arm body
    ctx.beginPath();

    ctx.moveTo(rearX,rearY);

    ctx.quadraticCurveTo(
        -10,43,
        elbowX,elbowY
    );

    ctx.quadraticCurveTo(
        48,39,
        frontX,frontY
    );

    ctx.strokeStyle="#7b878d";
    ctx.lineWidth=10;
    ctx.stroke();


    // Rear joint
    ctx.beginPath();

    ctx.arc(
        rearX,rearY,
        8,
        0,
        Math.PI*2
    );

    ctx.fillStyle="#727e84";
    ctx.fill();

    ctx.strokeStyle="#4f5960";
    ctx.lineWidth=3;
    ctx.stroke();


    // Elbow
    ctx.beginPath();

    ctx.arc(
        elbowX,elbowY,
        7,
        0,
        Math.PI*2
    );

    ctx.fillStyle="#7b878d";
    ctx.fill();

    ctx.strokeStyle="#4f5960";
    ctx.stroke();


    // Projector
    ctx.beginPath();

    ctx.arc(
        frontX,frontY,
        9,
        0,
        Math.PI*2
    );

    ctx.fillStyle="#6faac2";
    ctx.fill();

    ctx.strokeStyle="#4d7789";
    ctx.stroke();


    // Shield
    if(shieldAlpha>0){

        const shieldX=
            frontX+18;

        const width=18;
        const height=108;


        // Glow
        ctx.save();

        ctx.globalAlpha=
            shieldAlpha*0.18;

        ctx.shadowColor=
            "rgba(80,190,225,.8)";

        ctx.shadowBlur=18;

        ctx.fillStyle=
            "rgba(80,185,220,.4)";

        ctx.fillRect(
            shieldX-6,
            -height/2-6,
            width+12,
            height+12
        );

        ctx.restore();


        // Main
        ctx.save();

        ctx.globalAlpha=
            shieldAlpha*0.70;

        ctx.fillStyle=
            "rgba(42,167,223,.72)";

        ctx.fillRect(
            shieldX,
            -height/2,
            width,
            height
        );

        ctx.strokeStyle=
            "rgba(24,123,167,.95)";

        ctx.lineWidth=4;

        ctx.strokeRect(
            shieldX,
            -height/2,
            width,
            height
        );

        ctx.restore();


        // Inner core
        ctx.save();

        ctx.globalAlpha=
            shieldAlpha*0.85;

        ctx.strokeStyle=
            "rgba(205,242,255,.85)";

        ctx.lineWidth=2;

        ctx.beginPath();

        ctx.moveTo(
            shieldX+
            width/2,
            -height/2+8
        );

        ctx.lineTo(
            shieldX+
            width/2,
            height/2-8
        );

        ctx.stroke();

        ctx.restore();
    }


    ctx.restore();
}


const groundTile=document.createElement('canvas');
groundTile.width=groundTile.height=384;
{
  const g=groundTile.getContext('2d');let seed=1357;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  g.fillStyle='#cac9af';g.fillRect(0,0,384,384);
  for(let i=0;i<12000;i++){g.fillStyle=noise()>.5?'rgba(84,84,54,.10)':'rgba(255,247,213,.23)';g.fillRect(noise()*384,noise()*384,1+noise()*2,1);}
  g.strokeStyle='#6a725a26';g.lineWidth=1;
  for(let n=.5;n<384;n+=64){g.beginPath();g.moveTo(n,0);g.lineTo(n,384);g.moveTo(0,n);g.lineTo(384,n);g.stroke();}
  for(let i=0;i<18;i++){
    let x=noise()*384,y=noise()*384;g.strokeStyle='#817d5d44';g.beginPath();g.moveTo(x,y);
    for(let j=0;j<4;j++){x+=noise()*5;y+=noise()*4-1;g.lineTo(x,y);}g.stroke();
  }
}
const groundPattern=ctx.createPattern(groundTile,'repeat');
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
function path(points,fill,edge){
  ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1.4;ctx.stroke();}
}
function box(x,y,w,h,r,fill){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
}
function drawChassis(t,time,ghost=false){
  const heavy=t.type==='bastion',scout=t.type==='wraith',c=Arena.classes[t.type].color;
  const len=heavy?80:scout?61:71;
  ctx.save();ctx.translate(t.x-camera.x,t.y-camera.y);ctx.rotate(t.base);
  if(!ghost)box(-len/2+3,-26,len,58,7,'#55563e66');
  for(const side of [-1,1]){
    const y=side*22;
    ctx.save();ctx.beginPath();ctx.roundRect(-len/2,y-9,len,18,6);ctx.clip();ctx.fillStyle='#293029';ctx.fillRect(-len/2,y-9,len,18);
    // Shoes curve around the idlers. Their projected pitch compresses at each end.
    const end=6,flat=len-2*end,travel=flat+Math.PI*end;
    const pitch=travel/Math.round(travel/6.4),phase=((t.phase%pitch)+pitch)%pitch;
    for(let s=phase;s<travel;s+=pitch){
      let x,foreshorten=1;
      if(s<Math.PI*end/2){const a=s/end;x=-flat/2-end*Math.cos(a);foreshorten=Math.sin(a);}
      else if(s>Math.PI*end/2+flat){const a=(s-Math.PI*end/2-flat)/end;x=flat/2+end*Math.sin(a);foreshorten=Math.cos(a);}
      else x=-flat/2+s-Math.PI*end/2;
      const width=Math.max(1,4.9*foreshorten);
      ctx.fillStyle='#60675b';ctx.fillRect(x-width/2,y-8,width,16);
      ctx.fillStyle='#929789';ctx.fillRect(x-width/2,y-8,1,15);
      ctx.fillStyle='#42493f';ctx.fillRect(x-width/2+.7,y-5,width*.7,10);
      ctx.fillStyle='#b2b4a1';ctx.fillRect(x-1,y-7,1.7,2);ctx.fillRect(x-1,y+5,1.7,2);
    }ctx.restore();
  }
  path([[-len/2+4,-16],[len/2-7,-19],[len/2,-12],[len/2,12],[len/2-7,19],[-len/2+4,16]],c,'#3d4939');
  for(let i=0;i<5;i++){ctx.fillStyle='#475141';ctx.fillRect(-len/2+7+i*3,-11,1.6,22);}
  ctx.rotate(t.angle-t.base);
  const recoil=clamp(1-(time-t.shotAt)/165,0,1)*5;
  for(const y of scout?[-5,5]:[0]){
    const b=heavy?6:scout?2.5:4;box(8-recoil,y-b,46,b*2,2,'#363e35');ctx.fillStyle='#8b9383';ctx.fillRect(20-recoil,y-b+1,32,b*.8);
    ctx.fillStyle='#b5ac79';ctx.fillRect(41-recoil,y-b,3,b*2);box(48-recoil,y-b-1,8,b*2+2,1,'#424d41');
  }
  const z=scout?.83:heavy?1.13:1;ctx.scale(z,z);
  path([[-19,-12],[-11,-19],[12,-16],[22,-8],[22,8],[12,16],[-12,18],[-21,10]],c,'#3b4535');
  path([[-18,-11],[-10,-17],[10,-14],[16,-10],[-9,-12]],'#c8cbb2');
  box(-11,-6,14,13,5,'#596752');box(-10,-5,12,10,4,'#809075');ctx.fillStyle='#d9ddc4';ctx.fillRect(-1,9,3,6);ctx.fillRect(5,8,3,6);
  ctx.restore();
}
const smokeBursts=[],observedShots=new Map();
function resetFieldEffects(){smokeBursts.length=0;observedShots.clear();}
function drawBarrelSmoke(w){
  for(const [id,t] of Object.entries(w.tanks)){
    if(t.dead){observedShots.delete(id);continue;}
    const previous=observedShots.get(id),age=w.time-t.shotAt;
    if(age<0||t.shotAt<0||age>850||previous===t.shotAt||age<Arena.classes[t.type].rate+45)continue;
    observedShots.set(id,t.shotAt);
    for(let i=0;i<7;i++){
      const a=t.angle+(Math.random()-.5)*1.5,d=8+Math.random()*20;
      smokeBursts.push({x:t.x+Math.cos(t.angle)*52,y:t.y+Math.sin(t.angle)*52,vx:Math.cos(a)*d,vy:Math.sin(a)*d-8,born:w.time,radius:2+Math.random()*3});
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
  ctx.save();ctx.translate(-camera.x,-camera.y);ctx.fillStyle='#737964';ctx.fillRect(camera.x,camera.y,width,height);
  ctx.fillStyle=groundPattern;ctx.fillRect(0,0,Arena.SIZE,Arena.SIZE);
  ctx.strokeStyle='#777d66';ctx.lineWidth=8;ctx.strokeRect(0,0,Arena.SIZE,Arena.SIZE);
  for(const [x,y] of Arena.depots){
    if(!visible(x,y,240))continue;
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#52685414';ctx.fillRect(-139,-139,278,278);ctx.strokeStyle='#758569';ctx.lineWidth=2;ctx.setLineDash([14,9]);ctx.strokeRect(-139,-139,278,278);ctx.setLineDash([]);
    ctx.textAlign='center';ctx.fillStyle='#6f7a5b';ctx.font='bold 13px ui-monospace, monospace';ctx.fillText('SUPPLY DEPOT  /  B',0,120);
    ctx.beginPath();ctx.arc(0,0,185,0,Math.PI*2);ctx.strokeStyle='#78846755';ctx.stroke();ctx.restore();
  }
  for(const m of w.marks){
    if(!visible(m.x,m.y,42))continue;
    ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.a);ctx.globalAlpha=.64*clamp(1-(w.time-m.born)/Arena.TRAIL_LIFE,0,1);ctx.drawImage(markTiles[m.id%markTiles.length],-6,-33);ctx.restore();
  }
  for(const b of w.boxes){
    if(b.dead||!visible(b.x,b.y))continue;ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.id*.53);
    box(-15,-12,36,34,3,'#69624455');box(-17,-17,34,34,3,'#514a30');box(-15,-15,30,30,2,b.hp<55?'#ab8655':'#c6a15c');
    ctx.strokeStyle='#8c703f';ctx.lineWidth=3;ctx.strokeRect(-11,-11,22,22);ctx.beginPath();ctx.moveTo(-10,-10);ctx.lineTo(10,10);ctx.moveTo(10,-10);ctx.lineTo(-10,10);ctx.stroke();
    ctx.fillStyle='#e6cc88';ctx.fillRect(-16,-15,32,3);ctx.restore();
  }
  ctx.restore();
  for(const t of Object.values(w.tanks)){
    if(t.dead||!visible(t.x,t.y))continue;
    if(t.dashEnd>w.time){for(let i=3;i>0;i--){ctx.save();ctx.globalAlpha=.10;drawChassis({...t,x:t.x-Math.cos(t.dashAngle)*i*13,y:t.y-Math.sin(t.dashAngle)*i*13},w.time,true);ctx.restore();}}
    if(t.rEnd>w.time&&t.type==='vanguard')drawShield(w.time,t);
    if(t.rEnd>w.time&&t.type==='bastion'){ctx.beginPath();ctx.arc(t.x-camera.x,t.y-camera.y,48,0,Math.PI*2);ctx.strokeStyle='#ffe4a7';ctx.lineWidth=4;ctx.stroke();}
    drawChassis(t,w.time);
    if(t.eEnd>w.time&&t.type==='vanguard'){
      const age=760-(t.eEnd-w.time);
      const sweep=age<320?ease(age/320):age<440?1:age<620?Math.pow(1-(age-440)/180,3):0;
      drawSword(t.x,t.y,t.cutAngle+Math.PI*sweep,.25+.75*(age>320&&age<620));
    }
    const x=t.x-camera.x,y=t.y-camera.y-43;ctx.fillStyle='#333c30';ctx.fillRect(x-21,y,42,4);ctx.fillStyle=t.id===id?'#bed590':'#bf6850';ctx.fillRect(x-20,y+1,40*t.hp/Arena.maxHP(t),2);
    if(!t.bot&&t.id!==id){ctx.fillStyle='#384431';ctx.textAlign='center';ctx.font='bold 10px monospace';ctx.fillText(Arena.classes[t.type].name.toUpperCase(),x,y-4);}
  }
  drawBarrelSmoke(w);
  for(const b of w.bullets)if(visible(b.x,b.y))drawGoldBullet(b);
  drawRadar(w,me);
}
function drawRadar(w,me){
  const r=document.getElementById('radar').getContext('2d'),s=144/Arena.SIZE;
  r.fillStyle='#2b392d';r.fillRect(0,0,144,144);r.strokeStyle='#475641';r.lineWidth=1;
  for(let n=0;n<=144;n+=24){r.beginPath();r.moveTo(n,0);r.lineTo(n,144);r.moveTo(0,n);r.lineTo(144,n);r.stroke();}
  for(const [x,y] of Arena.depots){r.strokeStyle='#a5b58d';r.strokeRect(x*s-3,y*s-3,6,6);}
  for(const t of Object.values(w.tanks))if(!t.dead&&t!==me&&Math.hypot(t.x-me.x,t.y-me.y)<650){r.fillStyle='#de8969';r.fillRect(t.x*s-1,t.y*s-1,2,2);}
  r.fillStyle='#d4e9a0';r.beginPath();r.arc(me.x*s,me.y*s,3,0,Math.PI*2);r.fill();
}
