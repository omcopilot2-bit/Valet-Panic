// Draw directly in the 31 × 22 lot's world coordinates. The four locations
// share one texture slot. All paint is decorative and leaves bay geometry alone.
import * as THREE from 'three';

export function districtSurface(id) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width/31,canvas.height/22);
  ctx.translate(15.5,12);
  let seed = id * 139;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function fill(color,x,y,w,h) {
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  }
  function path(points) {
    ctx.beginPath();
    points.forEach(([x,y],i)=> i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  }
  function polygon(color,...points) {
    path(points);
    ctx.fillStyle=color;
    ctx.fill();
  }
  function line(color,width,...points) {
    path(points);
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.stroke();
  }
  function pool(x,y,r,color) {
    const glow=ctx.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);
    glow.addColorStop(1,'transparent');
    fill(glow,x-r,y-r,2*r,2*r);
  }
  function text(str,x,y,size,color,font='Arial') {
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillStyle=color;
    ctx.font='bold '+size+'px '+font;
    ctx.fillText(str,x,y);
  }
  function slabs(colors,grout,w,h) {
    fill(grout,-16,-12,32,22);
    for(let j=-12;j<10;j+=h) for(let i=-16;i<16;i+=w) {
      fill(colors[Math.floor(rand()*colors.length)],i,j,w-.034,h-.034);
      fill('#ffffff13',i,j,w-.034,.04);
    }
  }
  function stripes(x,y,count) {
    fill('#222c33',x,y,count*.65+.35,.47);
    for(let i=0;i<count;i++){
      const p=x+.035+i*.65;
      polygon('#ffae19',[p,y+.47],[p+.31,y],[p+.65,y],[p+.34,y+.47]);
    }
  }

  function worksite() {
    slabs(['#636871','#676c72','#646a72','#6b6f76'],'#514d49',4,3);
    // Open truss shadow, cast from the crane beyond the service road.
    ctx.save();
    ctx.translate(-15,3);
    ctx.rotate(-.48);
    for(const y of [0,1.18]) fill('#20213737',0,y,26,.14);
    for(let i=0;i<13;i++) line('#20213732',.12,[i*2,1.18],[i*2+1,.14],[i*2+2,1.18]);
    ctx.restore();
    for(const side of [-1,1]){
      ctx.save(); ctx.scale(side,1);
      for(const y of [-7.6,-3.1,1.1]) {
        ctx.save();ctx.translate(14.75,y);ctx.rotate(Math.PI/2);stripes(0,0,5);ctx.restore();
      }
      // Rubber scuffs turn in from the actual side-road openings.
      for(const r of [3.8,5.08]){
        ctx.strokeStyle='#241d191b';ctx.lineWidth=.23;
        ctx.beginPath();ctx.arc(9,10,r,-1.55,-.33);ctx.stroke();
      }
      for(const y of [5.08,7.38]) line('#f3bd53',.09,[15,y],[8.4,y],[7.9,y+.25]);
      for(let i=0;i<4;i++)fill('#fff0c47a',14.05-i*.34,5.38,.14,1.7);
      ctx.restore();
    }
    for(const [x,y] of [[-6.2,3.8],[6.2,4.4]]){
      pool(x-.12,y,.94,'#130f0adb');
      for(const sign of [-1,1]) fill('#ffad20',x-.62,y+sign*.58,1.24,.08);
    }
    stripes(-14.5,8.66,44);
    const ink='#262e32';
    stripes(-6.05,6.28,4); stripes(3.1,6.28,4);
    text('WORK ZONE',0,6.55,.81,ink);
    // Hard hat stencil.
    ctx.fillStyle='#fbb323';ctx.beginPath();ctx.arc(0,5.66,.74,Math.PI,2*Math.PI);ctx.fill();
    fill('#fbb323',-.93,5.69,1.86,.17);
    for(const x of [-.21,.14])fill('#876238',x,4.9,.07,.52);
    for(const x of [-1.84,1.84])line(ink,.08,[x,5.86],[x,5.28],[x+Math.sign(x)*2.6,5.28]);
  }

  function terminal() {
    slabs(['#8696a2','#8799a5','#8a9aa3'],'#65788a',4,3);
    const navy='#153452', gold='#ffbd34', white='#dcebf4';
    // Central transfer lane between the mouths of the two parking rows.
    fill('#364f64',-15,.75-1.74,30,3.48);
    for(const side of [-1,1]) {
      const color=side<0?gold:'#50ddba';
      const x=side*12.29;
      fill(navy,x-2.49,-1.49,4.98,4.48);
      for(const y of [-1.51,2.98]) fill(color,x-2.49,y,4.98,.12);
      for(const y of [-.97,2.39])fill(white,-9.75,y,19.5,.08);
      ctx.save();ctx.scale(side,1);
      for(let i=0;i<7;i++)fill('#b0cfde',2.7+i*.98,.69,.49,.105);
      for(let i=0;i<3;i++) {
        const p=8.2+i*.53;
        line(color,.15,[p,.22],[p+.36,.75],[p,1.28]);
      }
      for(const y of [-7.5,3.64]) {
        fill(navy,14.24,y,.5,5.65);
        for(let i=0;i<8;i++)fill(color,14.24,y+i*.71,.5,.38);
      }
      for(let i=0;i<12;i++)fill('#e8f0f0',2.5+i*.63,8.56,.36,.64);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(0,.73);ctx.rotate(.7);
    for(const s of [-1,1]){
      ctx.save();ctx.scale(s,1);
      polygon(white,[-.01,-1.47],[.13,-1.22],[.15,-.51],[1.36,.28],[1.36,.54],[.14,.14],[.09,.93],[.48,1.23],[.48,1.38],[0,1.27]);
      ctx.restore();
    }
    ctx.restore();
    fill(navy,-2.12,8.45,4.24,.86);text('T E R M I N A L   6',0,8.9,.41,white);
  }

  function piazza() {
    const stones=['#89544b','#90594c','#935c4f','#8d574e','#985e4e'];
    fill('#804f47',-16,-12,32,22);
    // Overlapping arcs of individual wedge-shaped terracotta setts.
    for(let j=0;j<14;j++)for(let i=-4;i<=4;i++){
      const x=i*4+(j%2)*2,y=-11+j*1.83;
      for(let row=0;row<5;row++){
        const r=1+row*.39;
        for(let k=0;k<10;k++){
          const a=-2.38+k*.162,b=a+.15;
          const pt=(t,d)=>[x+Math.cos(t)*d,y+Math.sin(t)*d];
          polygon(stones[Math.floor(rand()*5)],pt(a,r),pt(a,r+.361),pt(b,r+.361),pt(b,r));
        }
      }
    }
    // The middle courses carry the traffic. Tone down the grout there.
    fill('#84665d44',-14,-7,28,11);
    const jade='#1a514c',cream='#ecd699';
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      fill(jade,14.07,-10,.67,20);
      for(let y=-10;y<10;y+=.78) polygon(cream,[14.4,y],[14.64,y+.35],[14.4,y+.7],[14.16,y+.35]);
      for(const z of [-4.6,1.4,7.3]){
        for(let i=0;i<38;i++)pool(14+rand()*3-1.8,z+rand()*3-1.5,.55+rand(), '#37152e27');
      }
      ctx.restore();
    }
    fill(jade,-15,8.82,30,.59);
    for(let x=-15;x<15;x+=.75)polygon(cream,[x,9.12],[x+.35,8.9],[x+.7,9.12],[x+.35,9.34]);
    ctx.save();ctx.translate(0,6.22);
    for(const s of [-1,1]){
      ctx.save();ctx.scale(s,1);
      for(let i=0;i<5;i++){
        const x=2.45+i*.92;
        polygon(jade,[x-.42,0],[x,-.33],[x+.42,0],[x,.33]);
        polygon(cream,[x-.23,0],[x,-.17],[x+.23,0],[x,.17]);
      }
      ctx.restore();
    }
    for(let i=0;i<12;i++){
      ctx.rotate(Math.PI/6);
      polygon(cream,[0,0],[.87,-.47],[2,0],[.87,.47]);
      polygon(i%2?jade:'#b55832',[.19,0],[.9,-.37],[1.79,0],[.9,.37]);
      polygon('#ffdd86',[.6,0],[1.2,-.11],[1.61,0],[1.2,.11]);
    }
    ctx.restore();
  }

  function skyline() {
    slabs(['#202349','#212343','#1d203f'],'#10132d',4,2);
    for(const s of [-1,1]){
      ctx.save();ctx.scale(s,1);
      const neon=s<0?'#fc609d':'#5fe4ff';
      for(const z of [-5,-2,1,4,7]) pool(14.64,z,4.7,neon+'65');
      for(let i=0;i<3;i++){
        line(neon+'ae',.047,[14.36-i*.16,-9],[14.36-i*.16,7.18-i*.2],[12.55-i*.16,9-i*.2],[.15,9-i*.2]);
      }
      for(let j=0;j<10;j++)fill(neon,14.45,j*1.5-7.5,.23,.69);
      for(let j=0;j<3;j++)line(neon+'99',.046,[4.8+j*.3,7.4],[5.6+j*.3,6.58],[6.6+j*.27,6.58]);
      ctx.restore();
    }
    // Sunset and city silhouette inlaid in the south apron.
    pool(0,6.4,4,'#8141e575');
    for(let i=0;i<14;i++){
      const y=i*.21-1.4,w=Math.sqrt(Math.max(0,2.25-y*y));
      fill(['#ffce73','#ff9768','#ff667c','#da53bb'][Math.floor(i/4)],-w,6.26+y,w*2,.196-i*.006);
    }
    for(let i=-11;i<=11;i++){
      const x=i*.35,h=.23+rand()*.95+(i===1 ? .88 : 0);
      fill('#090e2d',x-.176,7.55-h,.36,h);
      fill('#a582d6',x-.176,7.55-h,.36,.038);
      for(let k=.16;k<h;k+=.17)if(rand()>.36)fill('#ffce7a',x-.1,7.55-k,.074,.07);
    }
    text('M I D N I G H T',0,7.98,.46,'#ffdb9d');
  }

  ({4:worksite,6:terminal,7:piazza,10:skyline})[id]();
  for(let i=0;i<16000;i++) fill(i%2?'#ffffff0c':'#0000000e',rand()*31-15.5,rand()*22-12,.036,.036);
  for(const s of [-1,1]){
    for(const z of [-2.3,4.2])pool(s*13.55,z,1.85,'#0c1021ae');
    for(const z of [-7,-5.4,-3.8])pool(s*12.3,z,.65,'#19142191');
  }
  const map=new THREE.CanvasTexture(canvas);
  map.name='district-'+id;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
