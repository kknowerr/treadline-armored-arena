import {
  palettes,
  ring,
  mist,
  box,
  line,
  stencil,
} from "./renderers/themes.js";
const colors = ["#61ddff", "#ff7970"],
  gold = "#ffc165",
  tau = 2 * Math.PI;
export const salvage=[
 ['Screws','#ffbc58','M4 8L8 4L12 4L15 7L15 11L11 15L7 15L4 12ZM8 9L10 11M14 12L27 25L25 28L21 27L10 16M13 21L20 14M16 24L23 17M19 27L26 20'],
 ['Circuits','#4bf3d2','M4 4H23L28 9V28H4ZM12 12H20V20H12ZM16 12V8M12 15H7M20 16H24M16 20V25M8 8H9M23 23H24'],
 ['Ingots','#c5a2ff','M2 18L16 6L27 7L30 15L16 27L2 26ZM2 18L15 19L27 7M15 19L16 27M8 15L18 7']
]
const glyphs=salvage.map(s=>new Path2D(s[2]))
function bevel(c,x,y,w,h,d,fill){
 c.beginPath();c.moveTo(x+d,y);c.lineTo(x+w-d,y);c.lineTo(x+w,y+d);c.lineTo(x+w,y+h-d);c.lineTo(x+w-d,y+h);c.lineTo(x+d,y+h);c.lineTo(x,y+h-d);c.lineTo(x,y+d);c.closePath();c.fillStyle=fill;c.fill()
}
function light(c,x,y,r,f){
 const halo=c.createRadialGradient(x,y,0,x,y,r)
 halo.addColorStop(0,f+'bb');halo.addColorStop(1,f+'00')
 box(c,x-r,y-r,2*r,2*r,halo)
}
function depot(c,i,t,active){
 const f=colors[i],dark='#101c26'
 c.save();c.translate(i?4200:800,2500)
 bevel(c,-225,-310,450,620,42,dark)
 bevel(c,-220,-305,440,610,40,'#566a78')
 bevel(c,-216,-301,432,602,39,'#22313e')
 for(let j=0;j<6;j++)for(let d=0;d<4;d++){
   let x=-196+d*98,y=-282+j*94
   bevel(c,x,y,96,92,6,(j+d)%2?'#334553':'#374956')
   line(c,x+7,y+2,x+90,y+2,'#64737d',1.6)
   for(let v of [9,87])box(c,x+v-2,y+8,4,4,dark)
 }
 for(let j of [-1,1]){
   for(let d of [-1,1]){
     let x=201*j,y=184*d
     bevel(c,x-20,y-95,40,190,10,dark)
     bevel(c,x-16,y-89,32,178,8,'#657989')
     for(let m=-4;m<=4;m++)box(c,x-11,y+m*15-4,22,8,'#2a3b47',2)
     box(c,x-13,y-82,26,7,f);box(c,x-13,y+75,26,7,f)
     light(c,x,y-78,34,f)
   }
   for(let m=-8;m<=8;m++)line(c,m*20-5,j*297,m*20+5,j*283,'#ffb649',7)
   for(let m=-1;m<=1;m++){
     let y=m*39
     c.save();c.translate(207*j,y);c.scale(j,1)
     c.globalAlpha=.6+.35*Math.sin(4*t+m)
     line(c,8,-10,-4,0,f,5);line(c,-4,0,8,10,f,5);c.restore()
   }
   if(active){
     line(c,0,0,155*j,0,dark,15);line(c,155*j,0,155*j,220,dark,15)
     line(c,155*j,0,155*j,-220,dark,15)
     for(let k=-3;k<=3;k++)box(c,155*j-3,((k+3)*60+40*t)%420-210,6,24,f,2)
   }
 }
 if(!active){
   for(let v of [-1,1])for(let j=-1;j<=1;j++){
     let x=104*j,y=218*v
     bevel(c,x-45,y-32,90,64,10,dark)
     for(let k=-3;k<=3;k++)box(c,x+k*10-3,y-22,6,44,'#4c6170',2)
     box(c,x-29,y-27,58,3,f)
   }
   c.save();c.rotate(Math.PI/4);bevel(c,-66,-66,132,132,20,dark);bevel(c,-60,-60,120,120,18,'#385064');c.restore()
   light(c,0,0,91,f);box(c,-11,-39,22,78,'#e3fff7',3);box(c,-39,-11,78,22,'#e3fff7',3)
 }
 c.restore()
}
function loot(c,n,t){
 const {x,y,k}=n,f=n.cargo?'#ffe681':salvage[k][1]
 c.save();c.translate(x,y)
 c.save();c.scale(1,.33);ring(c,0,50,30,'#10202dbb',17);ring(c,0,50,35,f,3);c.restore()
 light(c,0,0,58,f)
 for(let j=0;j<5;j++){
   const q=(t*.6+j*.2+x)%1
   c.globalAlpha=1-q;box(c,Math.sin(j*19+x)*31,12-q*70,3,5,f,1)
 }
 c.globalAlpha=1;c.translate(0,-9+4*Math.sin(t*3+x))
 bevel(c,-26,-26,52,52,10,'#0a1721');bevel(c,-24,-24,48,48,9,f);bevel(c,-22,-22,44,44,8,'#182c39')
 if(n.cargo)stencil(c,'+',0,0,32,f)
 else{
 c.save();c.translate(-18,-18);c.scale(1.125,1.125);c.strokeStyle=f;c.lineWidth=2.2;c.lineJoin=c.lineCap='round';c.stroke(glyphs[k]);c.restore()
 }
 if(n.progress){box(c,-50,-39,100,8,'#0a151f',2);box(c,-50,-39,100*n.progress/[1,90,240][k],8,f,2)}
 c.restore()
}

export function drawControl(c, camera, z, theme) {
  if (!z) return;
  const map = DuelMap.zoneLayout(DuelMap.name);
  const t = z.elapsed / 60,
    ot = z.ot,
    score = z.scores;
  const rad = () => (ot ? map.centerRadius : map.radius),
    limit = () => (ot ? 10 : 50);
  const presence = (i) => z.states[i];
  const gate = (i) => {
    const phase = (t + i * 8) % 16,
      level = z.levels[i];
    return {
      level,
      target: Number(!ot && phase < 8 && !z.waiting[i]),
      warn: !ot && (phase % 8 >= 6 || z.waiting[i]),
    };
  };
  c.save();
  c.translate(-camera.x, -camera.y);
  const g = c;
  if (!z.stage)
  map.shops.forEach(({ x, y }, i) => {
    if (i === 1 && ot) return;
    ring(c, x, y, map.shopRadius, gold + "88", 3);
    if (i !== 1) {
      const side = Number((i === 2) !== !!z.east);
      ring(c, x, y, map.shopRadius - 12, colors[side] + "99", 4);
    }
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    box(g, -55, -55, 110, 110, "#0e1a23", 12);
    g.strokeStyle = gold;
    g.lineWidth = 5;
    g.stroke();
    g.restore();
    stencil(g, "$", x, y + 2, 68, gold);
  });
  function zone([x, y], i) {
    const radius = rad();
    const s = presence(i),
      col = colors[s] || [gold, "#cbdbeb"][s - 2];
    c.beginPath();
    c.arc(x, y, radius, 0, tau);
    c.fillStyle = col + "23";
    c.fill();
    ring(c, x, y, radius, col, 6);
    ring(c, x, y, radius - 13, col + "90", 2);
    for (let k = 0; k < 2; k++) {
      const a = k ? Math.PI / 2 : -Math.PI / 2;
      for (let j = 0; j < 25; j++) {
        c.beginPath();
        c.arc(
          x,
          y,
          radius + 16,
          a + ((j + 0.1) * Math.PI) / 25,
          a + ((j + 0.9) * Math.PI) / 25,
        );
        c.lineWidth = 10;
        c.strokeStyle =
          score[k][i] >= (limit() * (j + 0.5)) / 25 ? colors[k] : "#0f1e2b94";
        c.stroke();
      }
    }
    stencil(c, ot ? "OT" : i ? "B" : "A", x, y - 4, 114, col);
  }
  function wall([x, y, h, w], i) {
    const { level, warn, target } = gate(i),
      z = level * level * (3 - 2 * level),
      p = palettes[theme] || palettes.steel;
    const signal = warn
      ? Math.sin(t * 13) > 0
        ? "#fff1b1"
        : "#ff8b34"
      : z > 0
        ? gold
        : "#86bac4";
    c.save();
    c.translate(x + h / 2, y + w / 2);
    c.rotate(((x < 2500 ? 1 : -1) * Math.PI) / 2);
    c.translate(-w / 2, -h / 2);
    box(c, -3, -3, w + 6, h + 6, "#121e28", 8);
    box(c, 1, 1, w - 2, h - 2, "#3b505c", 5);
    for (let a = 12; a < w - 12; a += 14) line(c, a, 6, a, h - 6, "#172633", 5);
    box(c, 4, 16, w - 8, 37, "#070f16", 4);
    const roof = 18 - z * 54,
      face = roof + 32;
    if (z > 0) {
      c.save();
      c.shadowColor = "#040c16bd";
      c.shadowBlur = 15 * z;
      c.shadowOffsetY = 18 * z;
      c.shadowOffsetX = 6 * z;
      box(c, 5, roof, w - 10, 32 + z * 62, "#0c1822", 4);
      c.restore();
      const grad = c.createLinearGradient(0, face, 0, face + 62 * z);
      grad.addColorStop(0, p.wall);
      grad.addColorStop(1, "#142637");
      box(c, 8, face, w - 16, 62 * z, grad);
      for (let a = 15; a < w - 15; a += 35) {
        box(c, a, face, 10, z * 60, "#0c1c28aa");
        box(c, a, face, 2, z * 59, p.rim);
      }
      for (let a = 24; a < w - 26; a += 28)
        line(c, a, face + 56 * z, a + 11, face + 40 * z, gold, 7);
    }
    box(c, 6, roof, w - 12, 32, "#142331", 5);
    box(c, 9, roof + 3, w - 18, 25, z ? p.wall : "#415864", 4);
    box(c, 12, roof + 3, w - 24, 4, p.rim);
    for (const dx of [14, w - 36]) box(c, dx, roof + 10, 22, 13, signal, 2);
    for (const dx of [0, w]) {
      mist(c, dx, 33, 31, signal + "55");
      box(c, dx - 5, 16, 10, 35, signal, 3);
    }
    if (warn || target !== level) {
      const sign =
        (target === 1 && level === 1) || (target === 0 && level > 0) ? 1 : -1;
      for (let a = 66; a < 190; a += 34) {
        let b = roof + 16 + sign * Math.sin(t * 9) * 4;
        line(c, a - 9, b - sign * 5, a, b + sign * 4, signal, 5);
        line(c, a, b + sign * 4, a + 9, b - sign * 5, signal, 5);
      }
    } else {
      box(c, 67, roof + 8, 101, 20, "#1a2a36", 3);
      for (let a = 0; a < 3; a++) box(c, 86 + a * 25, roof + 13, 14, 10, z ? "#ffbd54" : "#6fe3a8", 2);
    }
    c.restore();
  }

  map.gates.forEach(wall);
  map.vents.forEach(({ x, y }, k) => {
    const phase = (t + (k % 2) * 8) % 16;
    ring(c, x, y, 44, "#0c1922", 12);
    ring(c, x, y, 39, "#99b3c5", 4);
    // A floor grate with many thin slats, so it doesn't read as a menu icon.
    for (let j = -3; j <= 3; j++) {
      const half = Math.sqrt(Math.max(0, 33 * 33 - (j * 9) ** 2));
      line(c, x - half, y + j * 9, x + half, y + j * 9, "#112431", 4);
    }
    // The puff warning is white, not the objective gold.
    if (phase > 14) ring(c, x, y, 55 + 6 * Math.sin(8 * t), "#e8eef2", 5);
  });
  if (!z.stage) (ot ? [map.shops[1]] : map.points).forEach(({ x, y }, i) => zone([x, y], i));
  else {
  const steel='#263a48',ink='#101f2a'
  for(let i=0;i<2;i++)depot(c,i,t,!!z.rig)
  for(const [x,y,w,h] of map.corridors){
    box(c,x,y,w,h,'#31285022')
    for(let j=0;j<w-30;j+=64)for(let d of [y+10,y+h-10])box(c,x+j,d,30,4,'#42355b80')
  }
  if(!z.rig){
    for(const [i,{pad,exit}] of (map.teleporters||[]).entries()){
      const f=colors[i],on=z.teleport
      ring(c,pad.x,pad.y,46,ink,12);ring(c,pad.x,pad.y,42,on?f:'#4a5a66',4)
      if(on){light(c,pad.x,pad.y,70+8*Math.sin(t*5),f);ring(c,exit.x,exit.y,40+6*Math.sin(t*5),f+'88',3)}
      for(let j=0;j<3;j++)line(c,pad.x+(i?18:-18)-j*(i?-12:12),pad.y-10,pad.x+(i?8:-8)-j*(i?-12:12),pad.y,on?f:'#4a5a66',3)
    }
    const cell=z.cell
    if(cell){
      bevel(c,2440,2440,120,120,18,ink);bevel(c,2450,2450,100,100,14,'#263a48')
      if(cell.state==='wait'){stencil(c,String(Math.ceil(cell.in/60)),2500,2500,34,gold)}
      if(['live','carried'].includes(cell.state)){
        const {x,y}=cell,f='#ffe681'
        light(c,x,y,64+8*Math.sin(t*7),f)
        c.save();c.translate(x,y-(cell.state==='carried'?40:0));c.rotate(t*1.4)
        bevel(c,-15,-22,30,44,7,ink);bevel(c,-11,-18,22,36,5,f);box(c,-4,-12,8,24,'#fffbe0',2)
        c.restore()
        if(cell.progress)box(c,x-50,y-60,100*cell.progress/60,8,f,2)
      }
    }
    if(z.focus){
      const {x,y}=z.focus
      for(let j of [-1,1])for(let d of [-1,1])line(c,x+j*38,y+d*9,x+j*30,y,'#8eefff',4)
    }
    for(const n of [...z.nodes,...z.drops])if(!n.ready)loot(c,n,t)
    for(const e of z.events){
      const q=(z.elapsed-e.t)/42,f=salvage[e.k]?.[1]||'#9cffe0'
      c.save();c.translate(e.x,e.y);c.globalAlpha=Math.min(1,3*(1-q))
      for(let j=0;j<9;j++){
        const a=j*tau/9,d=20+70*Math.sqrt(q)
        line(c,d*Math.cos(a),d*Math.sin(a),(d+9)*Math.cos(a),(d+9)*Math.sin(a),f,3)
      }
      bevel(c,-65,-72-q*56,130,24,5,ink);stencil(c,e.label,0,-59-q*56,16,f)
      c.restore()
    }
  }else{
    for(const u of [z.core,...z.guns]){
      const R=u.core?84:47,f=colors[1-z.side]
      c.save();c.translate(u.x,u.y)
      box(c,-R,-R+9,2*R,2*R,'#0a151d80',16)
      bevel(c,-R,-R,2*R,2*R,16,ink)
      if(!u.hp){
        for(let j=0;j<9;j++){c.rotate(2.4);box(c,3+j*3,-7,13,14,'#46525c',3)}
        c.restore();continue
      }
      box(c,-R+5,-R+5,2*R-10,2*R-10,z.elapsed-u.hit<5?'#fff':u.hacked>z.elapsed?'#5b3d86':steel,12)
      if(u.shield>0)ring(c,0,0,R+18,'#8fe7ff'+(u.shield>u.shieldMax/2?'cc':'66'),4)
      for(let j of [-1,1])for(let d of [-1,1])box(c,j*(R-14)-5,d*(R-14)-5,10,10,f,2)
      for(let j of [-1,1]){
        bevel(c,-R+19,j*(R-10)-5,2*R-38,10,3,'#617d8b')
        for(let k=-2;k<=2;k++)box(c,k*10-3,j*(R-10)-4,6,8,'#162432')
      }
      if(u.hp<u.max*.5)for(let j=0;j<6;j++){
        let q=(.55*t+j/6)%1
        c.save();c.globalAlpha=.65*(1-q)
        ring(c,R*.6+Math.sin(j*12)*14,-R*.55-74*q,5+q*10,'#17212c',9+q*17);c.restore()
      }
      if(u.core){
        ring(c,0,0,52,ink,13);ring(c,0,0,49,'#90aaba',2)
        light(c,0,0,72+12*Math.sin(t*6),f)
        for(let j=0;j<4;j++){c.save();c.rotate(j*tau/4+.785);bevel(c,52,-10,33,20,4,ink);box(c,56,-5,20,10,f,3);c.restore()}

        for(let j of [-1,1])for(let k=-4;k<=4;k++)box(c,62*j-7,k*12-3,14,6,ink,1)
        c.save();c.rotate(t*.5)
        for(let j=0;j<6;j++){c.rotate(tau/6);box(c,34,-15,12,30,f,3)}
        c.restore();ring(c,0,0,28+2*Math.sin(5*t),f,6)
        c.shadowColor=f;c.shadowBlur=22;ring(c,0,0,11,'#fff',20);c.shadowBlur=0
        if(u.charge>0){
          const q=u.charge
          c.save();c.rotate(u.aim);c.globalAlpha=.4+.6*q
          light(c,0,0,50+66*q,'#93dcff')
          c.strokeStyle='#b2faff';c.lineWidth=4
          c.beginPath();c.arc(0,0,61,-Math.PI*q,Math.PI*q);c.stroke()
          for(let j=0;j<8;j++){
            const a=j*tau/8+q*1.7,d=83-55*q
            line(c,d*Math.cos(a),d*Math.sin(a),(d+12)*Math.cos(a),(d+12)*Math.sin(a),'#ffffff',3)
          }
          for(let j of [-1,1])line(c,77,14*j,96,0,'#d9fbff',5)
          line(c,100,0,110+q*58,0,'#a9eaff',3)
          c.restore()
        }
      }else{
        c.save();c.rotate(u.a);ring(c,0,0,29,ink,12)
        const kick=Math.max(0,u.cd-65)
        for(let j of [-10,10]){
          box(c,12-kick,j-7,57,14,ink,3);box(c,20-kick,j-4,43,8,'#93adbc',2)
          box(c,55-kick,j-7,11,14,f,2)
          if(kick>3)line(c,66,j,66+kick*4,j,'#ffdb79',8)
        }
        box(c,-28,-24,50,48,'#587181',9);box(c,-20,-16,30,32,ink,6);box(c,0,-12,5,24,f,2)
        for(let j of [-1,1]){bevel(c,-27,j*24-6,42,12,3,'#93a8b6');box(c,-20,j*24-3,25,6,f)}
        for(let j=-2;j<=2;j++)line(c,-16,5*j,-5,5*j,'#718995',2)
        light(c,3,0,22,f);c.restore()
      }
      box(c,-67,-R-19,134,11,ink,3)
      box(c,-65,-R-17,130*u.hp/u.max,7,u.hacked>z.elapsed?'#d7b5ff':f,2);c.restore()
    }
    for(let u of z.pads)if(!u.fog)ring(c,u.x,u.y,40,'#ffbd54',7)
    for(const w of z.wells||[]){
      if(w.warn>0){ring(c,w.x,w.y,w.radius,'#b993ff66',3);continue}
      light(c,w.x,w.y,w.radius*.5,'#8b5cff')
      for(let j=0;j<3;j++)ring(c,w.x,w.y,w.radius*(1-((t*.8+j/3)%1)),'#c6a8ff',3)
    }
    for(const s of z.shots){
      c.save();c.translate(s.x,s.y);c.rotate(s.a)
      if(s.kind===5){
        light(c,0,0,39,'#58dbff')
        line(c,-60,0,0,0,'#2471efa0',12);line(c,-39,0,4,0,'#a5faff',6)
        ring(c,0,0,10,'#51cfff',5);ring(c,0,0,5,'#ffffff',9)
        for(let j of [-1,1])line(c,-16,8*j,-39,12*j,'#77eaff',2)
      }else if(s.kind===1){
        c.globalCompositeOperation='lighter'
        let grad=c.createLinearGradient(-150,0,5,0);grad.addColorStop(0,'#ff480000');grad.addColorStop(.8,'#ff7900aa');grad.addColorStop(1,'#fffbd5')
        c.fillStyle=grad;c.fillRect(-150,-6,155,12)
        c.shadowColor='#ff6b00';c.shadowBlur=18;line(c,-68,0,6,0,'#fff2c1',7)
        c.scale(.4,1);ring(c,-18,0,14,'#ffaf44',3)
      }else if(s.kind>=6){
        const f={6:'#fff09a',7:'#ff563c',8:'#7fb6ff',9:'#c98bff'}[s.kind]
        line(c,-26,0,0,0,f+'88',6);box(c,-8,-4,14,8,f,3)
      }else{line(c,-32,0,0,0,s.kind===3?'#ff563c':'#ffb535',7);line(c,-13,0,2,0,'#fff',4)}
      c.restore()
    }
    for(const e of z.events){
      let q=(z.elapsed-e.t)/24,R=e.burst?143:e.big?66:26
      c.save();c.translate(e.x,e.y);c.globalAlpha=(1-q)**2
      if(e.landing){c.scale(1,.55);ring(c,0,0,30+q*50,'#f8efce',5);c.restore();continue}
      ring(c,0,0,4+R*q,e.energy?'#65deff':'#ffac41',e.big||e.burst?8:3)
      c.rotate(e.a+Math.PI)
      for(let j=-7;j<=7;j++){
        c.save();c.rotate(j*(e.burst?.42:.19))
        let d=R*Math.sqrt(q)*(1+.45*Math.sin(j*73))
        line(c,d,0,d+R*.36,0,j%2?'#fffbd5':e.energy?'#59ceff':'#ff922b',e.big||e.burst?5:2);c.restore()
      }
      c.restore()
    }
  }
  }
  c.restore();
}
const rail = document.getElementById("zoneRail");
const button = document.getElementById("zoneShop");
let last, lastStage;
export function controlHud(m, self, theme, watching, shortcut) {
  const z = m?.control;
  rail.hidden = !z || !!z.stage;
  document.body.classList.toggle("zones", !!z);
  button.hidden =
    !z || (!!z.stage && !["gather","shop"].includes(z.stage)) ||
    watching ||
    !m.started ||
    !z.elapsed ||
    m.phase !== "fight" ||
    !(z.stage === "shop" || DuelMap.atShop(self, z.ot));
  if (button.hidden) button.dataset.open = "";
  // When the buy phase ends, the shop closes and you're back in control.
  // Left open, it held every input through gather and the tank looked frozen.
  if (z?.stage === "gather" && lastStage === "shop") button.dataset.open = "";
  lastStage = z?.stage;
  if (!z) return;
  button.textContent =
    (shortcut ? "[B] " : "") + "Shop · " + self.credits + " cr";
  if(z.stage)return;
  const score = z.scores,
    ot = z.ot,
    limit = () => (ot ? 10 : 50),
    presence = (i) => z.states[i];
  const stamp = [
    theme,
    ot,
    score.map((row) => Math.floor(row.reduce((s, v) => s + v, 0))),
    Math.floor(z.elapsed / 60),
    ...score.flat().map((v) => Math.floor(v * 10)),
    ...z.states,
  ].join();
  if (last === stamp) return;
  last = stamp;
  rail.style.setProperty("--link", (palettes[theme] || palettes.steel).light);
  rail.querySelector("time").textContent = [
    Math.floor(z.elapsed / 3600),
    Math.floor(z.elapsed / 60) % 60,
  ]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
  rail.querySelectorAll("article").forEach((a, k) => {
    let total = score[k].reduce((a, b) => a + b, 0);
    const rows = score[k]
      .map((v, i) => {
        const mark = ot ? "OT" : i ? "B" : "A";
        const pct = Math.floor(v * (ot ? 10 : 1));
        const state = presence(i);
        const indicator =
          state === 2
            ? "contested"
            : v === limit()
              ? "full"
              : state === k
                ? "capturing"
                : "";
        return (
          '<div class="track ' +
          indicator +
          '" role="meter" aria-label="' +
          mark +
          '" aria-valuenow="' +
          pct +
          '" aria-valuemin="0" aria-valuemax="' +
          (ot ? 100 : 50) +
          '"><strong>' +
          mark +
          '</strong><i><em style="width:' +
          (v * 100) / limit() +
          '%"></em></i></div>'
        );
      })
      .join("");
    a.innerHTML =
      "<b>" +
      Math.floor(total * (ot ? 10 : 1)) +
      "%</b><div class=tracks>" +
      rows +
      "</div>";
  });
}
// Edge arrows for zones that are off screen, in the zone's current colour,
// so the way from spawn to A and B is clear without the minimap.
export function drawZoneArrows(c, camera, z, w, h) {
  if (!z || z.stage) return;
  const map = DuelMap.zoneLayout(DuelMap.name),
    points = z.ot ? [map.shops[1]] : map.points,
    pad = 46;
  points.forEach(({ x, y }, i) => {
    const sx = x - camera.x, sy = y - camera.y;
    if (sx > -40 && sx < w + 40 && sy > -40 && sy < h + 40) return;
    const cx = w / 2, cy = h / 2, dx = sx - cx, dy = sy - cy,
      k = Math.min((cx - pad) / Math.abs(dx || 1e-6), (cy - pad) / Math.abs(dy || 1e-6)),
      ax = cx + dx * k, angle = Math.atan2(dy, dx),
      // Keep badges out from under the minimap in the top-right corner.
      ay = ax > w * 0.78 ? Math.max(cy + dy * k, h * 0.27) : cy + dy * k,
      s = z.states[i], col = colors[s] || [gold, "#cbdbeb"][s - 2] || "#cbdbeb";
    c.save();
    c.translate(ax, ay);
    c.beginPath();
    c.arc(0, 0, 22, 0, tau);
    c.fillStyle = "#0b1620e6";
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = col;
    c.stroke();
    c.save();
    c.rotate(angle);
    c.beginPath();
    c.moveTo(34, 0);
    c.lineTo(24, -9);
    c.lineTo(24, 9);
    c.closePath();
    c.fillStyle = col;
    c.fill();
    c.restore();
    c.fillStyle = col;
    c.font = "700 22px 'Barlow Condensed', sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(z.ot ? "OT" : i ? "B" : "A", 0, 1);
    c.restore();
  });
}
// Scrapyard cues: crates on any tank that carries salvage, and, while you
// carry some, a pulsing home depot with an edge arrow when it is off screen.
export function drawYardCues(c, camera, z, players, self, w, h, time) {
  if (!z || !z.stage) return;
  const t = time / 1000;
  c.save();
  c.translate(-camera.x, -camera.y);
  for (const p of players) {
    if (!p.alive || p.hidden || p.mule || !p.cargo?.some?.(Boolean)) continue;
    const kinds = p.cargo.map((v, k) => (v > 0 ? k : -1)).filter((k) => k >= 0);
    kinds.forEach((k, n) => {
      const x = p.x - 18 * (kinds.length - 1) + 36 * n, y = p.y + 50;
      light(c, x, y, 30, salvage[k][1]);
      bevel(c, x - 15, y - 15, 30, 30, 5, "#0a1721");
      bevel(c, x - 13, y - 13, 26, 26, 4, salvage[k][1]);
      box(c, x - 13, y - 1, 26, 3, "#0a172188");
    });
  }
  // A ghost Mule sits on your depot while you gather. It fills in, part by
  // part, as the bank grows, so the base shows what the scrap is for.
  if (z.stage === "gather" && self && z.bank?.[self.team ? 1 : 0]) {
    const team = self.team ? 1 : 0, b = z.bank[team], f = colors[team],
      full = [75, 10, 15], parts = b.map((v, i) => Math.max(0, Math.min(1, v / full[i]))),
      x = team ? 4200 : 800, y = 2500, face = team ? -1 : 1;
    c.save();
    c.translate(x, y);
    c.scale(face, 1);
    c.globalAlpha = 0.9;
    // Treads (screws), hull (circuits glow) and armour plates (ingots).
    for (const side of [-1, 1]) {
      bevel(c, -95, side * 62 - 16, 190, 32, 8, "#0b1620");
      bevel(c, -95, side * 62 - 16, 190 * parts[0], 32, 8, salvage[0][1]);
    }
    bevel(c, -80, -46, 160, 92, 16, "#0b1620");
    c.setLineDash([10, 8]);
    c.lineWidth = 3;
    c.strokeStyle = f;
    c.strokeRect(-80, -46, 160, 92);
    c.setLineDash([]);
    bevel(c, -72, -38, 144 * parts[2], 76, 12, salvage[2][1] + "cc");
    c.beginPath();
    c.arc(10, 0, 26, 0, tau);
    c.fillStyle = "#0b1620";
    c.fill();
    c.globalAlpha = 0.25 + 0.75 * parts[1];
    c.beginPath();
    c.arc(10, 0, 18, 0, tau);
    c.fillStyle = salvage[1][1];
    c.fill();
    c.globalAlpha = 0.9;
    box(c, 10, -7, 90, 14, parts.every((v) => v >= 1) ? f : "#33454f", 4);
    c.restore();
  }
  const loaded = z.stage === "gather" && self?.alive && self.cargo?.some?.(Boolean);
  const home = { x: self?.team ? 4200 : 800, y: 2500 };
  if (loaded) {
    const f = colors[self.team ? 1 : 0], pulse = 0.5 + 0.5 * Math.sin(t * 5);
    c.globalAlpha = 0.35 + 0.4 * pulse;
    ring(c, home.x, home.y, 250 + 30 * pulse, f, 8);
    c.globalAlpha = 1;
    stencil(c, "BRING IT HOME", home.x, home.y - 350, 44, f);
  }
  c.restore();
  if (!loaded) return;
  const sx = home.x - camera.x, sy = home.y - camera.y;
  if (sx > 0 && sx < w && sy > 0 && sy < h) return;
  const cx = w / 2, cy = h / 2, dx = sx - cx, dy = sy - cy, pad = 46,
    k = Math.min((cx - pad) / Math.abs(dx || 1e-6), (cy - pad) / Math.abs(dy || 1e-6)),
    f = colors[self.team ? 1 : 0];
  c.save();
  c.translate(cx + dx * k, cy + dy * k);
  c.beginPath();
  c.arc(0, 0, 22, 0, tau);
  c.fillStyle = "#0b1620e6";
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = f;
  c.stroke();
  c.rotate(Math.atan2(dy, dx));
  c.beginPath();
  c.moveTo(34, 0);
  c.lineTo(24, -9);
  c.lineTo(24, 9);
  c.closePath();
  c.fillStyle = f;
  c.fill();
  c.rotate(-Math.atan2(dy, dx));
  c.font = "700 15px 'Barlow Condensed', sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText("HOME", 0, 1);
  c.restore();
}
