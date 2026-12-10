import { clamp, drawTreads, ease, eventFor } from "./common.js";
export function drawSpecial(ctx, p, s) {
  const blue = s.isLocal,
    body = blue ? "#2aa7df" : "#da625d",
    dark = blue ? "#146386" : "#983c38";
  const heavy = ["gunner", "artillery", "enforcer"].includes(p.classId);
  ctx.save();
  const lift =
    p.airUntil > s.serverTime
      ? 16 * Math.sin((Math.PI * (p.airUntil - s.serverTime)) / 800)
      : 0;
  ctx.translate(0, -lift);
  drawTreads(ctx, p, { ...s, color: body, dark });
  ctx.translate(p.x - s.camera.x, p.y - s.camera.y);
  ctx.rotate(p.angle);
  const rect = (x, y, w, h, r, color) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#344652";
    ctx.lineWidth = 2;
    ctx.stroke();
  };
  if (p.classId === "artillery") {
    drawArtillery(ctx, p, s, body, dark, rect);
    ctx.restore();
    return;
  }
  const tubes = p.classId === "gunner" ? [-12, 12] : [0],
    width = p.classId === "scout" ? 8 : 14;
  for (const y of tubes) {
    const len = p.classId === "scout" ? 62 : p.classId === "flanker" ? 38 : 53;
    rect(
      7,
      y - width / 2,
      len - (p.classId === "gunner" && Math.sign(y) === p.barrel ? 5 : 0),
      width,
      3,
      "#637681",
    );
  }
  rect(
    -25,
    -(heavy ? 24 : 17),
    heavy ? 53 : 46,
    heavy ? 48 : 34,
    p.classId === "scout" ? 14 : 7,
    body,
  );
  rect(-14, -9, 20, 18, 5, dark);
  ctx.fillStyle = "#ecf7fb";
  ctx.fillRect(11, -9, 4, 18);
  if (p.classId === "gunner") drawGunnerEffects(ctx, p, s, rect);
  if (p.frenzyUntil > s.serverTime || p.shieldUntil > s.serverTime) {
    ctx.strokeStyle = p.frenzyUntil > s.serverTime ? "#ffac49" : "#71e1ff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 43, -1.35, 1.35);
    ctx.stroke();
  }
  if (p.classId === "enforcer") drawHammer(ctx, p, s);
  ctx.restore();
}

function drawGunnerEffects(ctx,p,s,rect){
 const now=s.serverTime,hot=now<p.incendiaryUntil;if(hot){ctx.save();ctx.globalAlpha=.3;ctx.strokeStyle="#e58a46";ctx.lineWidth=2;for(const y of[-12,12]){ctx.beginPath();ctx.roundRect(4,y-9,58,18,5);ctx.stroke()}ctx.restore()}
 if(now>=p.firepowerUntil)return;const age=now-p.firepowerStart,h=ease(clamp(age/190,0,1)),mount=ease(clamp((age-150)/220,0,1)),rear=ease(clamp((age-300)/210,0,1)),mid=ease(clamp((age-460)/210,0,1)),front=ease(clamp((age-620)/210,0,1)),muzzle=ease(clamp((age-770)/130,0,1));
 ctx.save();ctx.globalAlpha=h;rect(-10-h*8,-8,8,16,3,"#344652");rect(2+h*8,-8,8,16,3,"#344652");ctx.restore();if(mount<=.01)return;ctx.save();ctx.translate(0,(1-mount)*11);rect(-7,-8,18,16,5,"#4f5960");const spin=s.time*.02*(p.miniSpin||0),r=4.6,e1=13+10*rear,e2=e1+10*mid,e3=e2+10*front;for(let k=0;k<3;k++){const ph=spin+k*Math.PI*2/3,y=Math.sin(ph)*r;ctx.strokeStyle="#59656a";ctx.lineWidth=3.2;ctx.beginPath();ctx.moveTo(11,y);ctx.lineTo(e3,y);ctx.stroke()}if(muzzle>.01){ctx.globalAlpha=muzzle;rect(e3-3,-7,6,14,2.5,"#59656a");for(let k=0;k<3;k++){const ph=spin+k*Math.PI*2/3,y=Math.sin(ph)*r;ctx.fillStyle="#20272b";ctx.beginPath();ctx.roundRect(e3+.2,y-1.25,2.8,2.5,1.1);ctx.fill()}}ctx.restore();
}

function drawArtillery(ctx, p, s, body, dark, rect) {
  ctx.fillStyle = body;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const angle = (i * 2 * Math.PI) / 5;
    const x = 29 * Math.cos(angle),
      y = 29 * Math.sin(angle);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  rect(-8, -9, 19, 18, 6, "#4c575c");
  const now = s.serverTime;
  if (p.siegeReadyAt) {
    const deploy = ease(
      clamp(1 - (p.siegeReadyAt - now) / DuelKit.demo.orbital.deploy, 0, 1),
    );
    rect(-32 * deploy, -16, 52 * deploy + 8, 32, 5, "#52616a");
    rect(-10, -11, 46 * deploy + 4, 22, 5, "#89969a");
    rect(16 * deploy, -6, 15 * deploy + 3, 12, 3, "#c96b43");
  } else if (p.volleyEnd > now) {
    const age = now - (p.volleyEnd - 1480);
    const slide = ease(clamp(age / 300, 0, 1));
    const raise =
      ease(clamp((age - 420) / 340, 0, 1)) *
      ease(clamp((p.volleyEnd - now) / 300, 0, 1));
    if (slide < 1) rect(4 - 18 * slide, -7, 34, 14, 4, "#59656a");
    if (raise > 0.01) {
      ctx.scale(1, raise);
      rect(9, -15, 32, 30, 5, "#59656a");
      for (const x of [15, 29])
        for (const y of [-11, 3]) rect(x, y, 8, 8, 4, "#30383c");
    }
  } else {
    const shot = eventFor(s.events, "shot", p.id, s.time, 190);
    const recoil = shot
      ? 6 * Math.sin((Math.PI * (s.time - shot.start)) / 190)
      : 0;
    rect(4 - recoil, -8, 48, 16, 4, "#59656a");
    rect(26 - recoil, -7, 5, 14, 1, "#c96b43");
  }
}

function drawHammer(ctx, p, s) {
  const swing = s.events.findLast(
    (e) =>
      e.type === "ability" &&
      e.name === "hammer" &&
      e.id === p.id &&
      s.time - e.start < 295,
  );
  const ready = p.hammerReadied
    ? ease(clamp(1 - (p.hammerReadyAt - s.serverTime) / 280, 0, 1))
    : 0;
  const swingAngle = swing
    ? (-Math.PI / 2) * (1 - ease(clamp((s.time - swing.start) / 105, 0, 1)))
    : null;
  ctx.save();
  ctx.rotate(swingAngle ?? Math.PI / 2 - Math.PI * ready);
  const extension = swing ? (swing.empowered ? 150 : 91) : 88 * ready;
  ctx.translate(extension, 0);
  const scale = swing ? 1 : 0.48 + 0.52 * ready;
  ctx.scale(scale, scale);
  ctx.globalAlpha = swing || p.hammerReadied ? 0.88 : 0.5;
  ctx.strokeStyle = "#eaf9ff";
  ctx.fillStyle = p.hammerEmpowered || swing?.empowered ? "#fff1b1" : "#a8def3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-48, -4, 51, 8, 4);
  ctx.roundRect(-3, -17, 35, 34, 6);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (p.blitzEnd > s.serverTime) {
    ctx.strokeStyle = "#c3eef9";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 42 + 6 * Math.sin(s.time / 55), -1.05, 1.05);
    ctx.stroke();
  }
}
