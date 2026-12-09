// The browser and the optional multiplayer host run the same fixed-step simulation.
const Arena = (() => {
  const SIZE = 5000, STEP = 1000 / 60, TRAIL_LIFE = 15000, PITCH = 11;
  const TAU = Math.PI * 2;
  const depots = [[2500,2500], [1050,1050], [3950,1050], [1050,3950], [3950,3950]];
  const classes = {
    vanguard: {name:'Tank',role:'Frontline',code:'VG–01',color:'#9ba575',hp:500,speed:240,damage:18,rate:210,
      desc:'An armored brawler built to close the gap and hold the line.',e:'Devastating Cut',r:'Aegis Shield',ec:3000,rc:5000,
      eHelp:'Sweep a blade across your front arc.',rHelp:'Block incoming fire from the front.'},
    wraith: {name:'Wraith',role:'Skirmisher',code:'WR–02',color:'#819ca4',hp:150,speed:310,damage:13,rate:145,
      desc:'A fast twin-gun scout that hunts exposed flanks and repairs on the move.',e:'Overdrive',r:'Field Repair',ec:7000,rc:10000,
      eHelp:'Double your firing speed for 2.4 seconds.',rHelp:'Restore 35 hull integrity immediately.'},
    bastion: {name:'Bastion',role:'Artillery',code:'BS–03',color:'#b28a69',hp:285,speed:168,damage:43,rate:540,
      desc:'A heavy gun platform with a close-range salvo and reinforced armor.',e:'Canister Salvo',r:'Fortify',ec:5000,rc:8500,
      eHelp:'Fire a fan of seven canister rounds.',rHelp:'Reduce incoming damage by 65% for 3 seconds.'}
  };
  const botTiers = {
    superEasy: {label:'Super Easy', hp:60, speed:64, damage:3, rate:1800, reaction:900, range:260, spread:.85, salvage:45, xp:20},
    easy: {label:'Easy', hp:125, speed:98, damage:7, rate:950, reaction:550, range:360, spread:.46, salvage:90, xp:40},
    medium: {label:'Medium', hp:240, speed:150, damage:12, rate:540, reaction:260, range:480, spread:.20, salvage:160, xp:80}
  };
  const XP_PER_LEVEL=100;
  const items = [
    {id:'ap',name:'Piercing Core',category:'Weapon',price:220,icon:'ammo',desc:'+18% shell damage per rank.'},
    {id:'feed',name:'Rapid Loader',category:'Weapon',price:260,icon:'loader',desc:'Shorten the firing interval by 10% per rank.'},
    {id:'siphon',name:'Siphon Rounds',category:'Weapon',price:320,icon:'siphon',desc:'Recover 5% of shell damage dealt per rank.'},
    {id:'plate',name:'Composite Plate',category:'Armor',price:200,icon:'armor',desc:'+45 maximum and current hull per rank.'},
    {id:'seal',name:'Repair Matrix',category:'Armor',price:240,icon:'repair',desc:'Regenerate 2 extra hull per second per rank.'},
    {id:'liner',name:'Spall Liner',category:'Armor',price:300,icon:'shield',desc:'Reduce incoming damage by 7% per rank.'},
    {id:'gear',name:'Drive Train',category:'Utility',price:200,icon:'drive',desc:'+9% movement speed per rank.'},
    {id:'relay',name:'Pulse Relay',category:'Utility',price:280,icon:'pulse',desc:'Shorten new ability cooldowns by 9% per rank.'},
    {id:'dash',name:'Boost Injector',category:'Utility',price:240,icon:'boost',desc:'Extend boost distance by 15% per rank.'}
  ];
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const angleDiff=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const nearestDepot=t=>depots.some(([x,y])=>Math.hypot(t.x-x,t.y-y)<185);
  const rank=(t,id)=>t.items[id]||0;
  const maxHP=t=>(botTiers[t.tier]?.hp??classes[t.type].hp)+rank(t,'plate')*45;
  const price=(item,level)=>item.price*(level+1);
  const emptyInput=()=>({x:0,y:0,angle:0,fire:false});
  function makeTank(id,type,bot){
    const [cx,cy]=depots[bot?1+Math.floor(Math.random()*4):0];
    const a=Math.random()*TAU,d=bot?320+Math.random()*560:Math.random()*80;
    return {id,type,bot,x:cx+Math.cos(a)*d,y:cy+Math.sin(a)*d,angle:a,base:a,phase:0,carry:0,items:{},hp:classes[type].hp,
      credits:400,xp:0,kills:0,dead:0,e:0,r:0,boost:0,shot:0,dashEnd:0,dashAngle:0,eEnd:0,rEnd:0,cutHit:false,cutAngle:0,
      guided:false,lastMissile:-1100,lastHit:-10000,input:emptyInput(),waypoint:null,nextThink:0,shotAt:-5000};
  }
  function create(){
    const w={time:0,tanks:{},bullets:[],missiles:[],effects:[],marks:[],boxes:[],seq:0,bulletId:0};
    for(let i=0;i<12;i++){
      const t=add(w,'bot'+i,'vanguard',true);
      const tier=['superEasy','easy','medium'][i%3];
      const angle=i*Math.PI/6+.12,radius={superEasy:380,easy:670,medium:985}[tier];
      t.tier=tier;t.hp=maxHP(t);
      t.homeX=t.x=2500+Math.cos(angle)*radius;
      t.homeY=t.y=2500+Math.sin(angle)*radius;
    }
    for(let i=0;i<90;i++){
      const a=i*2.39996, d=220+(i%7)*61;
      w.boxes.push({id:i,x:i<18?2500+Math.cos(a)*d:100+Math.random()*4800,y:i<18?2500+Math.sin(a)*d:100+Math.random()*4800,hp:55,dead:0});
    }
    return w;
  }
  function add(w,id,type,bot=false){
    const t=makeTank(id,classes[type]?type:'vanguard',bot);
    if(bot){t.tier='superEasy';t.homeX=t.x;t.homeY=t.y;t.hp=maxHP(t);}
    w.tanks[id]=t;return t;
  }
  function buy(t,id){
    const item=items.find(it=>it.id===id);
    if(!item||t.dead||!nearestDepot(t))return 'Return to a supply depot.';
    const level=rank(t,id),cost=price(item,level);
    if(level>=3)return 'Maximum rank reached.';
    if(!level&&Object.keys(t.items).length>=4)return 'All four equipment slots are filled.';
    if(t.credits<cost)return 'Insufficient salvage.';
    t.credits-=cost;t.items[id]=level+1;if(id==='plate')t.hp+=45;
    return '';
  }
  function fire(w,t,angle,damage){
    w.bullets.push({id:++w.bulletId,owner:t.id,x:t.x+Math.cos(angle)*53,y:t.y+Math.sin(angle)*53,angle,damage,life:1.45});
    t.shotAt=w.time;
  }
  function ability(w,t,key,angle=t.angle){
    if(t.dead)return;
    if(key==='guided'){t.guided=!t.guided;return;}
    if(key==='missile'){
      if(w.time-t.lastMissile<1100||t.rEnd>w.time)return;
      t.lastMissile=w.time;
      w.missiles.push({owner:t.id,x:t.x+8*Math.cos(angle)+40*Math.sin(angle),
        y:t.y+8*Math.sin(angle)-40*Math.cos(angle),angle,guided:t.guided,born:w.time,travel:0});
      return;
    }
    if(!['boost','e','r'].includes(key)||t[key]>w.time)return;
    const c=classes[t.type],cd=1-.09*rank(t,'relay');
    if(key==='boost'){t.boost=w.time+5000*cd;t.dashEnd=w.time+500;t.dashAngle=angle;return;}
    t[key]=w.time+(key==='e'?c.ec:c.rc)*cd;
    if(key==='e'){
      if(t.type==='vanguard'){t.cutHit=false;t.cutAngle=t.angle;t.eEnd=w.time+760;}
      if(t.type==='wraith')t.eEnd=w.time+2400;
      if(t.type==='bastion')for(let i=-3;i<=3;i++)fire(w,t,t.angle+i*.13,20*(1+.18*rank(t,'ap')));
    } else {
      if(t.type==='wraith')t.hp=Math.min(maxHP(t),t.hp+35);
      else t.rEnd=w.time+(t.type==='bastion'?3000:1940);
    }
  }
  function hit(w,t,attacker,damage,from){
    if(t.rEnd>w.time){
      if(t.type==='vanguard'&&Math.abs(angleDiff(t.angle,from))<1.25)return;
      if(t.type==='bastion')damage*=.35;
    }
    damage*=1-.07*rank(t,'liner');const dealt=Math.min(t.hp,damage);
    w.effects.push({type:'damage',x:t.x,y:t.y,born:w.time,amount:Math.round(dealt)});
    t.lastHit=w.time;t.hp=Math.max(0,t.hp-damage);
    if(!t.hp){
      t.dead=w.time+3200;t.input=emptyInput();
      if(attacker){
        const bounty=botTiers[t.tier];
        attacker.credits+=bounty?.salvage??160;
        attacker.xp+=bounty?.xp??0;
        attacker.kills++;
        if(bounty&&!attacker.bot)w.effects.push({type:'bounty',owner:attacker.id,x:t.x,y:t.y,born:w.time,salvage:bounty.salvage,xp:bounty.xp});
      }
    }
    return dealt;
  }
  function breakBox(w,b,t,damage){
    b.hp-=damage;if(b.hp<=0){b.dead=w.time+10000;if(t)t.credits+=75;}
  }
  function ai(w,t){
    if(w.time<t.nextThink)return;
    const profile=botTiers[t.tier];
    t.nextThink=w.time+profile.reaction;
    let enemy=null,range=profile.range;
    for(const other of Object.values(w.tanks)){
      if(other.bot||other.dead||nearestDepot(other)||Math.hypot(other.x-t.homeX,other.y-t.homeY)>profile.range+150)continue;
      const d=distance(t,other);if(d<range){enemy=other;range=d;}
    }
    if(!t.waypoint||distance(t,t.waypoint)<60||Math.random()<.013){
      t.waypoint={x:t.homeX+(Math.random()-.5)*180,y:t.homeY+(Math.random()-.5)*180};
    }
    const goal=enemy||t.waypoint,a=Math.atan2(goal.y-t.y,goal.x-t.x);
    let dir=a;
    if(enemy&&range<200&&t.tier==='superEasy')dir=a+Math.PI;
    if(enemy&&range<280&&t.tier==='medium')dir=a+Math.PI*.5;
    t.input={x:Math.cos(dir),y:Math.sin(dir),angle:a+(enemy?(Math.random()-.5)*profile.spread:0),fire:!!enemy};
    if(t.tier==='medium'&&enemy&&range<125)ability(w,t,'e');
    if(t.tier==='medium'&&enemy&&t.hp<maxHP(t)*.45)ability(w,t,'r');
  }
  function move(w,t,dt){
    const oldX=t.x,oldY=t.y,oldBase=t.base;
    const inp=t.input,c=botTiers[t.tier]??classes[t.type],dashing=t.dashEnd>w.time;
    const a=dashing?t.dashAngle:Math.atan2(inp.y,inp.x);
    if(dashing||inp.x||inp.y){
      const f=clamp((t.dashEnd-w.time)/500,0,1);
      const speed=dashing?3600*f*(1-f)*(1+.15*rank(t,'dash')):c.speed*(1+.09*rank(t,'gear'));
      t.x=clamp(t.x+Math.cos(a)*speed*dt,38,SIZE-38);t.y=clamp(t.y+Math.sin(a)*speed*dt,38,SIZE-38);
      t.base+=angleDiff(t.base,a)*Math.min(1,dt*11);
    }
    t.angle=inp.angle;
    const dx=t.x-oldX,dy=t.y-oldY,dist=Math.hypot(dx,dy);
    if(dist){
      t.phase+=(dx*Math.cos(t.base)+dy*Math.sin(t.base));
      for(let s=PITCH-t.carry;s<=dist;s+=PITCH){
        const f=s/dist;
        w.marks.push({id:++w.seq,x:oldX+dx*f,y:oldY+dy*f,a:oldBase+angleDiff(oldBase,t.base)*f,born:w.time});
      }
      t.carry=(t.carry+dist)%PITCH;
    }
    const cutting=t.type==='vanguard'&&t.eEnd>w.time;
    if(cutting&&!t.cutHit&&t.eEnd-w.time<=284){
      t.cutHit=true;
      const inArc=p=>distance(t,p)<136&&Math.abs(angleDiff(t.cutAngle,Math.atan2(p.y-t.y,p.x-t.x)))<1.65;
      for(const other of Object.values(w.tanks))if(other!==t&&!(t.bot&&other.bot)&&!other.dead&&inArc(other))hit(w,other,t,68,t.cutAngle+Math.PI);
      for(const b of w.boxes)if(!b.dead&&inArc(b))breakBox(w,b,t,68);
    }
    if(inp.fire&&t.rEnd<=w.time&&!cutting&&t.shot<=w.time){
      fire(w,t,t.angle,c.damage*(1+.18*rank(t,'ap')));
      t.shot=w.time+c.rate*(1-.1*rank(t,'feed'))*(t.type==='wraith'&&t.eEnd>w.time?.5:1);
    }
  }
  function advanceMissiles(w,dt){
    const targets=Object.values(w.tanks);
    w.missiles=w.missiles.filter(m=>{
      const enemies=targets.filter(t=>t.id!==m.owner&&!t.dead);
      if(m.guided&&enemies.length){
        const target=enemies.reduce((a,b)=>distance(a,m)<distance(b,m)?a:b);
        const turn=angleDiff(m.angle,Math.atan2(target.y-m.y,target.x-m.x));
        m.angle+=clamp(turn,-2.25*dt,2.25*dt);
      }
      const age=clamp((w.time-m.born)/(m.guided?850:150),0,1);
      const start=m.guided?10.5:66,top=m.guided?375:285;
      const step=(start+(top-start)*(1-(1-age)**3))*dt;
      m.x+=Math.cos(m.angle)*step;m.y+=Math.sin(m.angle)*step;m.travel+=step;
      if(m.travel<620&&!enemies.some(t=>distance(m,t)<43)&&!w.boxes.some(b=>!b.dead&&distance(m,b)<24))return true;
      const owner=w.tanks[m.owner];
      w.effects.push({type:'explosion',x:m.x,y:m.y,born:w.time});
      for(const t of enemies){
        const d=Math.max(0,distance(t,m)-30);
        if(d<=68)hit(w,t,owner,Math.round(85*(1-.5*Math.log1p(9*d/68)/Math.log(10))),Math.atan2(m.y-t.y,m.x-t.x));
      }
      for(const b of w.boxes)if(!b.dead&&distance(b,m)<=75)breakBox(w,b,owner,85);
      return false;
    });
  }
  function step(w){
    const dt=STEP/1000;w.time+=STEP;
    for(const t of Object.values(w.tanks)){
      if(t.dead){
        if(t.dead>w.time)continue;
        const next=makeTank(t.id,t.type,t.bot);
        Object.assign(t,next,{items:t.items,credits:t.credits,xp:t.xp,kills:t.kills});
        if(t.bot){t.x=t.homeX;t.y=t.homeY;}
        t.hp=maxHP(t);
      }
      if(t.bot)ai(w,t);
      t.hp=Math.min(maxHP(t),t.hp+dt*((w.time-t.lastHit>4500?3:0)+2*rank(t,'seal')));
      move(w,t,dt);
    }
    advanceMissiles(w,dt);
    w.effects=w.effects.filter(e=>w.time-e.born<700);
    for(const b of w.bullets){
      b.x+=Math.cos(b.angle)*700*dt;b.y+=Math.sin(b.angle)*700*dt;b.life-=dt;
      const owner=w.tanks[b.owner];
      for(const t of Object.values(w.tanks)){
        if(t.id===b.owner||t.dead||(owner?.bot&&t.bot))continue;
        if(t.rEnd>w.time&&t.type==='vanguard'){
          const dx=b.x-t.x,dy=b.y-t.y,c=Math.cos(t.angle),s=Math.sin(t.angle);
          const front=dx*c+dy*s,side=dy*c-dx*s;
          if(front>=88&&front<=116&&Math.abs(side)<=64){
            w.effects.push({type:'shield',x:b.x,y:b.y,born:w.time});b.life=0;break;
          }
        }
        if(distance(t,b)>30)continue;
        const damage=hit(w,t,owner,b.damage,b.angle+Math.PI)||0;
        if(owner&&!owner.dead)owner.hp=Math.min(maxHP(owner),owner.hp+damage*.05*rank(owner,'siphon'));
        b.life=0;break;
      }
      if(b.life>0)for(const box of w.boxes)if(!box.dead&&distance(box,b)<22){breakBox(w,box,owner,b.damage);b.life=0;break;}
    }
    w.bullets=w.bullets.filter(b=>b.life>0&&b.x>=0&&b.y>=0&&b.x<=SIZE&&b.y<=SIZE);
    let expired=0;while(expired<w.marks.length&&w.time-w.marks[expired].born>=TRAIL_LIFE)expired++;
    if(expired)w.marks.splice(0,expired);
    for(const b of w.boxes)if(b.dead&&b.dead<=w.time){b.dead=0;b.hp=55;}
  }
  return {SIZE,STEP,TRAIL_LIFE,XP_PER_LEVEL,botTiers,depots,classes,items,create,add,step,buy,ability,maxHP,price,nearestDepot,emptyInput,angleDiff,clamp};
})();
if(typeof module!=='undefined')module.exports=Arena;
