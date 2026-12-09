// Run with Node.js to host one shared arena. Static files also work as a solo game.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const Arena = require('./arena.js');
const world = Arena.create(), sessions = new Map();
const files = {'/':'index.html','/index.html':'index.html','/app.js':'app.js','/field.js':'field.js','/models.js':'models.js','/arena.js':'arena.js','/style.css':'style.css'};
const port = Number(process.env.PORT || 8080);
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
function remove(s){sessions.delete(s.token);delete world.tanks[s.id];s.stream?.end();}
function packet(s){
  const tanks={};
  for(const [id,t] of Object.entries(world.tanks)){
    const {input,waypoint,nextThink,carry,cutHit,lastHit,...publicTank}=t;tanks[id]=publicTank;
  }
  const data={time:world.time,tanks,boxes:world.boxes,bullets:world.bullets,missiles:world.missiles,effects:world.effects,marks:world.marks.filter(m=>m.id>s.cursor)};
  s.stream.write('data: '+JSON.stringify(data)+'\n\n');s.cursor=world.seq;
}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method==='GET'&&Object.hasOwn(files,url.pathname)){
    const name=files[url.pathname],type=name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html';
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});fs.createReadStream(path.join(__dirname,name)).pipe(res);return;
  }
  if(req.method==='GET'&&url.pathname==='/api/mode')return json(res,200,{mode:'shared'});
  if(req.method==='GET'&&url.pathname==='/api/events'){
    const s=sessions.get(url.searchParams.get('session'));if(!s)return json(res,404,{error:'Session expired.'});
    s.stream?.end();res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});s.stream=res;s.cursor=0;packet(s);
    res.on('close',()=>{if(s.stream===res){s.stream=null;s.lastSeen=Date.now();const t=world.tanks[s.id];if(t)t.input=Arena.emptyInput();}});return;
  }
  if(req.method!=='POST'||!['/api/join','/api/control','/api/leave'].includes(url.pathname))return json(res,404,{error:'Not found.'});
  if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host&&req.headers.origin!=='https://'+req.headers.host)return json(res,403,{error:'Invalid origin.'});
  let body='';
  try{
    for await(const chunk of req){body+=chunk;if(body.length>4096)return json(res,413,{error:'Request too large.'});}
    const data=JSON.parse(body);
    if(url.pathname==='/api/join'){
      if(!Object.hasOwn(Arena.classes,data.type))return json(res,400,{error:'Unknown class.'});
      if(sessions.size>=32)return json(res,409,{error:'Arena full.'});
      const s={id:randomUUID(),token:randomUUID(),cursor:0,lastSeen:Date.now(),stream:null,seq:0};
      sessions.set(s.token,s);Arena.add(world,s.id,data.type);return json(res,200,{id:s.id,token:s.token});
    }
    const s=sessions.get(data.token);if(!s)return json(res,404,{error:'Session expired.'});
    if(url.pathname==='/api/leave'){remove(s);return json(res,200,{});}
    s.lastSeen=Date.now();const t=world.tanks[s.id],i=data.input;
    if(i&&Number.isFinite(i.x)&&Number.isFinite(i.y)&&Number.isFinite(i.angle)&&Number.isSafeInteger(data.seq)&&data.seq>s.seq){
      s.seq=data.seq;t.input={x:Math.sign(i.x),y:Math.sign(i.y),angle:i.angle,fire:i.fire===true};
    }
    if(data.action==='buy'){const error=Arena.buy(t,data.item);return json(res,200,{error});}
    if(data.action==='ability'&&Number.isFinite(data.angle))Arena.ability(world,t,data.key,data.angle);
    return json(res,200,{});
  }catch{return json(res,400,{error:'Invalid request.'});}
});
let previous=performance.now(),debt=0,frame=0;
setInterval(()=>{
  const now=performance.now();debt+=Math.min(100,now-previous);previous=now;
  if(!sessions.size){debt=0;return;}
  while(debt>=Arena.STEP){Arena.step(world);debt-=Arena.STEP;}
  for(const s of sessions.values()){
    if(!s.stream&&Date.now()-s.lastSeen>12000){remove(s);continue;}
    if(Date.now()-s.lastSeen>1200)world.tanks[s.id].input=Arena.emptyInput();
  }
  if(++frame%3===0)for(const s of sessions.values())if(s.stream&&!s.stream.writableNeedDrain)packet(s);
},16);
server.listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Treadline arena listening on port '+server.address().port));
