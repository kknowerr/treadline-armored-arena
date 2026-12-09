// Orthographic cut-metal models. Faces are depth-sorted for the hangar and field silhouettes.
function tankPlate(ctx,w,h,type,technical=false){
  const cfg=Arena.classes[type], heavy=type==='bastion', scout=type==='wraith';
  const scale=Math.min(w/285,h/154),ox=w*.53,oy=h*.61;
  const project=([x,y,z])=>[ox+(-.86*x+.68*y)*scale,oy+(.38*x+.48*y-z)*scale];
  const depth=p=>p[0]*(.68/.86)+p[1]+p[2]*(.38*.68/.86+.48);
  const faces=[];
  function face(points,color,edge='#32392d'){
    faces.push({points,color,edge});
  }
  const palette=heavy?['#99816b','#76614f','#b79c7b']:scout?['#748e94','#526b75','#a0b2aa']:['#8b9870','#627250','#b0b78c'];
  function prism(outline,z0,z1,colors){
    const low=outline.map(([x,y])=>[x,y,z0]),hi=outline.map(([x,y])=>[x,y,z1]);
    for(let i=0;i<low.length;i++){
      const j=(i+1)%low.length;face([low[i],low[j],hi[j],hi[i]],colors[i%2]);
    }
    face(hi,colors[2]);
  }
  function rect(x0,x1,y0,y1,z0,z1,colors){prism([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],z0,z1,colors);}
  function bevel(x0,x1,y0,y1,k){return [[x0+k,y0],[x1-k,y0],[x1,y0+k],[x1,y1-k],[x1-k,y1],[x0+k,y1],[x0,y1-k],[x0,y0+k]];}
  const length=heavy?82:scout?68:76;
  const width=scout?39:47;
  // Continuous track carcasses, road wheels, toothed outer shoes, and hinge pins.
  for(const side of [-1,1]){
    const cy=side*width,outer=cy+12;
    const loop=[[-length+10,0],[length-12,0],[length,9],[length,24],[length-10,32],[-length+9,32],[-length,23],[-length,10]];
    face(loop.map(([x,z])=>[x,outer,z]),'#343c34');
    for(let i=0;i<loop.length;i++){
      const [x,z]=loop[i],[xx,zz]=loop[(i+1)%loop.length];
      face([[x,cy-12,z],[xx,cy-12,zz],[xx,outer,zz],[x,outer,z]],'#50584a');
    }
    for(let i=0;i<6;i++){
      const x=-length+16+i*(length*2-32)/5;
      for(const [rad,col,off] of [[12,'#202822',.5],[9,'#747b64',1],[6,'#4f5a49',1.5],[2.5,'#a6aa91',2]]){
        face(Array.from({length:14},(_,j)=>[x+Math.cos(j*2*Math.PI/14)*rad,outer+off,15+Math.sin(j*2*Math.PI/14)*rad]),col,'#31392f');
      }
    }
    for(let x=-length+7;x<length-6;x+=8){
      rect(x,x+6,cy-12,cy+12,30,34,['#4d5547','#414b40','#7c8371']);
      rect(x,x+5,outer-1,outer+2,0,4,['#41493d','#4c5347','#717965']);
    }
    for(const x of [-length+2,length-3])for(let z=6;z<27;z+=6)rect(x,x+3,cy-10,cy+12,z,z+3,['#555e50','#6e7665','#969d88']);
  }
  prism(bevel(-length+5,length-3,-width+1,width-1,13),17,39,palette);
  prism(bevel(-length+8,length-6,-width+2,width-2,10),38,44,palette);
  // Fender panels and engine louvers.
  for(const side of [-1,1]){
    const y=side*width;
    for(let x=-length+7;x<length-12;x+=27)rect(x,x+23,y-9,y+9,34,37,palette);
    for(const x of [length-16,length-25])rect(x,x+4,y-8,y+8,37,39,['#aaa06d','#a48f56','#d4bd7d']);
  }
  for(let x=-length+13;x<-35;x+=5)rect(x,x+2,-21,21,44,45,['#343e32','#48513e','#57614b']);
  prism(bevel(-39,heavy?41:34,-30,30,11),44,48,['#495641','#4a5844','#6c795c']);
  prism(bevel(-34,heavy?40:29,-28,28,10),48,66,palette);
  prism(bevel(-26,heavy?33:25,-24,24,8),66,69,palette);
  for(const y of scout?[-11,11]:[0]){
    const end=heavy?127:scout?106:116, thick=heavy?8:scout?3.6:5.5;
    function barrel(x0,x1,r,col){
      const ring=x=>Array.from({length:8},(_,i)=>[x,y+Math.cos(i*Math.PI/4)*r,55+Math.sin(i*Math.PI/4)*r]);
      const p=ring(x0),q=ring(x1);
      for(let i=0;i<8;i++)face([p[i],q[i],q[(i+1)%8],p[(i+1)%8]],col[i%4]);
      face(q,col[1]);return q;
    }
    barrel(25,52,thick+4,[palette[0],palette[2],palette[1],palette[0]]);
    barrel(50,end,thick,['#606959','#929885','#454e46','#3a453d']);
    barrel(end-21,end-17,thick+1,['#b7aa70','#b7aa70','#8a794f','#998a61']);
    barrel(end-13,end+2,thick+2,['#626b5b','#838a78','#4b5549','#485145']);
    face(Array.from({length:8},(_,i)=>[end+2.3,y+Math.cos(i*Math.PI/4)*(thick-1),55+Math.sin(i*Math.PI/4)*(thick-1)]),'#18231e',null);
  }
  const hatch=Array.from({length:12},(_,i)=>[-12+12*Math.cos(i*Math.PI/6),3+12*Math.sin(i*Math.PI/6)]);
  prism(hatch,69,72,['#536449','#6c7a5c',palette[0]]);
  rect(-18,-8,1,4,72,74,['#4c5647','#4c5647','#a2a98b']);
  rect(-19,-4,-19,-15,69,73,['#434e42','#4e5a4e','#bed2bf']);
  // Two painted identification stripes on the turret side.
  for(const x of [-12,-3])face([[x,28.2,51],[x+4,28.2,51],[x+9,28.2,63],[x+5,28.2,63]],'#d6d9bc',null);
  ctx.save();
  ctx.fillStyle='rgba(3,12,9,.33)';ctx.beginPath();ctx.ellipse(ox+4*scale,oy+13*scale,101*scale,38*scale,-.08,0,Math.PI*2);ctx.fill();
  // Resolve depth per pixel so the near-side wheels sit cleanly in front of the belt.
  const factor=Math.min(2,Math.max(1.5,devicePixelRatio||1));
  const raster=document.createElement('canvas');
  raster.width=Math.ceil(w*factor);raster.height=Math.ceil(h*factor);
  const surface=raster.getContext('2d'),pixels=surface.createImageData(raster.width,raster.height);
  const depthBuffer=new Float32Array(raster.width*raster.height).fill(-Infinity);
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  for(const f of faces){
    const v=f.points.map(p=>{const [x,y]=project(p);return [x*factor,y*factor,depth(p)];});
    const [a,b,c]=v,det=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
    if(Math.abs(det)<.0001)continue;
    const dzx=((b[2]-a[2])*(c[1]-a[1])-(c[2]-a[2])*(b[1]-a[1]))/det;
    const dzy=((b[0]-a[0])*(c[2]-a[2])-(c[0]-a[0])*(b[2]-a[2]))/det;
    const edges=v.map((p,i)=>{const q=v[(i+1)%v.length],dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy)||1;return [p[0],p[1],-dy/length*Math.sign(det),dx/length*Math.sign(det)];});
    const fill=rgb(f.color),stroke=f.edge?rgb(f.edge):fill;
    const x0=Math.max(0,Math.floor(Math.min(...v.map(p=>p[0])))),x1=Math.min(raster.width-1,Math.ceil(Math.max(...v.map(p=>p[0]))));
    const y0=Math.max(0,Math.floor(Math.min(...v.map(p=>p[1])))),y1=Math.min(raster.height-1,Math.ceil(Math.max(...v.map(p=>p[1]))));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const px=x+.5,py=y+.5,index=y*raster.width+x,z=a[2]+(px-a[0])*dzx+(py-a[1])*dzy;
      if(z<depthBuffer[index]-.001)continue;
      let inside=Infinity;for(const [ex,ey,nx,ny] of edges){inside=Math.min(inside,(px-ex)*nx+(py-ey)*ny);if(inside<0)break;}
      if(inside<0)continue;
      depthBuffer[index]=z;const color=inside<scale*factor*.32?stroke:fill;
      for(let k=0;k<3;k++)pixels.data[index*4+k]=color[k];pixels.data[index*4+3]=255;
    }
  }
  surface.putImageData(pixels,0,0);ctx.drawImage(raster,0,0,w,h);
  ctx.restore();
  if(technical&&w>410){
    ctx.save();ctx.font='10px ui-monospace, monospace';ctx.lineWidth=1;
    function leader(pt,ex,ey,label){
      const p=project(pt),end=[w*ex,h*ey],bend=[end[0]+(end[0]>p[0]?-24:24),end[1]];
      ctx.strokeStyle='#849887';ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...bend);ctx.lineTo(...end);ctx.stroke();
      ctx.fillStyle='#c1cbb6';ctx.fillRect(p[0]-1.6,p[1]-1.6,3.2,3.2);ctx.textAlign=end[0]>p[0]?'right':'left';ctx.fillText(label,end[0],end[1]-6); 
    }
    leader([10,0,70],.89,.19,'TURRET');leader([20,58,8],.83,.83,'TRACK ASSEMBLY');
    ctx.restore();
  }
}
