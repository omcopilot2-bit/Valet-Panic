// One ground decal per venue, expressed in the same world coordinates as the bays.
// Transparent areas preserve the stone, puddles and normal maps underneath.
import * as THREE from 'three';

export function nightInlay(level) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=768;
  const c=canvas.getContext('2d');
  c.scale(canvas.width/31,canvas.height/22);
  c.translate(15.5,12);
  let seed=417;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const brass='#dbb266', gold='#f6d995';
  function rect(color,x,z,w,h) {
    c.fillStyle=color;c.fillRect(x,z,w,h);
  }
  function path(points) {
    c.beginPath();
    for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);
  }
  function line(color,width,...points) {
    path(points);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function shape(color,...points) {
    path(points);c.fillStyle=color;c.fill();
  }
  function pool(x,z,r,color) {
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    rect(g,x-r,z-r,r*2,r*2);
  }
  function label(str,x,z,size,color,font='Georgia') {
    c.fillStyle=color;c.font='bold '+size+'px '+font;
    c.textAlign='center';c.textBaseline='middle';c.fillText(str,x,z);
  }
  function diamond(x,y,r,color){
    shape(color,[x-r,y],[x,y-r],[x+r,y],[x,y+r]);
  }
  function mirror(fn) {
    for(const side of [-1,1]){
      c.save();c.scale(side,1);fn(side);c.restore();
    }
  }
  function casino(){
    mirror(side=>{
      const neon=side<0?'#fc51ba':'#5fe9ff';
      for(const z of [-6,-2,2,6])pool(13,z,5.5,neon+'57');
      line(neon,.076,[14.4,-8],[14.4,7.6],[12.84,9.16],[4.8,9.16],[4.1,8.46],[3.4,8.46]);
      line(neon+'99',.04,[14.16,-8],[14.16,7.5],[12.74,8.92],[4.9,8.92],[4.2,8.22],[3.4,8.22]);
      for(let j=0;j<8;j++) diamond(5.5+j*.95,8.5,.13,neon);
      for(let j=0;j<3;j++){
        const x=4.1+j*.72;
        diamond(x,.22,.25-j*.04,neon+'bf');
        diamond(x,.22,.15-j*.04,'#24213c');
      }
    });
    // Restrict the roulette mosaic to the fountain footprint and its stone lip.
    pool(0,.2,3.35,'#000018f2');
    c.save();c.translate(0,.2);
    const segment=Math.PI/16;
    for(let j=0;j<32;j++){
      c.rotate(segment);
      const sector=(a,b,color)=>{
        c.beginPath();c.arc(0,0,a,0,segment);c.arc(0,0,b,segment,0,true);
        c.closePath();c.fillStyle=color;c.fill();
      };
      sector(1.74,2.33,brass);
      sector(1.85,2.26,j===0?'#0e8765':j%2?'#b72e56':'#1a1a34');
      rect(gold,1.84,-.02,.43,.04);
      diamond(2.05,.2,.069,gold);
    }
    c.restore();
    // A low marquee is visible even when the facade is behind the HUD.
    rect('#18112dc9',-3.35,7.96,6.7,1.12);
    label('N E O N   P A L A C E',0,8.55,.48,'#fbd698','Arial');
    for(let i=-10;i<=10;i++)for(const z of [8.04,9.01])diamond(i*.31,z,.044,'#ffc074');
  }
  function opera(){
    rect('#10132e55',-15,-9,30,19);
    mirror(()=>{
      for(let i=0;i<3;i++){
        const d=i*.19;
        line(brass,.04,[14.49-d,-9],[14.49-d,8.03-d],[13.45-d,9.07-d],[3.3+d,9.07-d]);
      }
      for(let i=0;i<5;i++){
        line('#dfbc7f91',.033,[2.15,.09+i*.13],[10.9,.09+i*.13],[12.4,-.55+i*.13]);
      }
      for(const [x,y] of [[4.3,.32],[7.37,.57],[10.61,.24]]){
        c.fillStyle=brass;c.beginPath();c.ellipse(x,y,.185,.11,-.38,0,Math.PI*2);c.fill();
        rect(brass,x+.13,y-.63,.047,.64);
      }
      for(const z of [-4.7,.2,6.2])pool(13.8,z,3.4,'#ffc77951');
    });
    // The nearest horizontal bay ends at x=2.325. Leave its paint and plate clear.
    function runner(w,end,color){
      shape(color,[-w,-8.6],[w,-8.6],[w,end-.55],[w-.56,end],[-w+.56,end],[-w,end-.55]);
    }
    runner(2.18,7.88,'#1b0816ac');
    runner(2.10,7.79,'#760d2d');
    runner(2.03,7.72,brass);
    runner(1.96,7.65,'#84102d');
    runner(1.78,7.47,'#ffcc70');
    runner(1.74,7.43,'#be1938');
    for(let i=0;i<145;i++)rect(i%2?'#69142b13':'#ffd3880d',-1.52+i*.021,-7.2,.012,13.8);
    mirror(()=>{
      for(let i=0;i<31;i++)diamond(1.87,-7+i*.46,.075,gold);
      for(let i=0;i<5;i++){
        const x=.62+i*.12;
        line('#ff8e7752',.042,[x,-6.5],[x,3.7-i*.19],[.13,4.28-i*.19]);
      }
    });
    // Lyre and strings woven into the hem.
    c.save();c.translate(0,5.32);
    mirror(()=>{
      c.beginPath();c.moveTo(0,.72);
      c.bezierCurveTo(1.31,.45,.17,-.61,1,-.78);
      c.strokeStyle=gold;c.lineWidth=.115;c.stroke();
      for(let j=1;j<=3;j++)rect(gold,j*.127,-.43,.032,1.01);
      diamond(.95,-.78,.155,gold);
    });
    rect(gold,-.64,-.47,1.28,.075);rect(gold,-.42,.68,.84,.1);
    c.restore();
    label('O P E R A',0,6.71,.48,gold);
    for(let i=-23;i<=23;i++)rect(brass,i*.063,7.8,.032,.1+random()*.09);
  }
  function gala(){
    mirror(()=>{
      for(const z of [-6,-2,2,6])pool(14.5,z,4.25,'#edb37154');
      for(let i=0;i<3;i++){
        const d=i*.19;
        line(brass,.048,[14.55-d,-8],[14.55-d,6.81-d],[12.4-d,8.96-d],[.2,8.96-d]);
      }
      for(const z of [-5.4,-.42,4.82]){
        for(let j=0;j<8;j++)line('#deb97470',.039,[14.18,z],[12.58+Math.sin(j*.43)*.69,z+Math.cos(j*.43)*1.54]);
      }
      for(let i=0;i<4;i++){
        const x=1.9+i*.35;
        line(brass,.059,[x,6.76],[x+.65,6.11],[5.75-i*.32,6.11],[6.73-i*.32,5.13]);
      }
      diamond(5.56,6.93,.18,gold);diamond(5.56,6.93,.105,'#123a32');
    });
    c.save();c.translate(0,5.92);
    shape(brass,[-1.23,-.77],[-.55,-.26],[0,-1.11],[.55,-.26],[1.23,-.77],[.89,.41],[-.89,.41]);
    diamond(0,-.14,.29,'#124137');
    for(const x of [-1.22,0,1.22])diamond(x,x===0?-1.14:-.79,.118,gold);
    rect(gold,-.89,.51,1.78,.105);
    c.restore();
    label('T H E   G A L A',0,7.28,.62,gold);
    for(let i=0;i<65;i++){
      const x=random()*28-14,y=random()*18-9;
      line('#ccbf932d',.025,[x,y],[x+.43,y-.45],[x+.75,y-.55],[x+1.36,y-1.2]);
    }
  }
  function lodge(){
    mirror(()=>{
      for(const z of [-6,-.85,3.72,8.26]){
        pool(14.44,z,4,'#ffb56676');
        for(let i=0;i<48;i++){
          const t=random();
          rect('#fdbb6e30',13.55+random()*.88-t*.32,z+2.5*t,.07+random()*.4,.042);
        }
      }
      for(let i=0;i<250;i++){
        const z=random()*19-10;
        c.fillStyle='#d3ebfca6';c.beginPath();c.ellipse(14.96,z,.43+random()*.32+.38*Math.cos(z*1.6),.25,0,0,Math.PI*2);c.fill();
      }
      for(let j=0;j<2;j++){
        c.beginPath();c.arc(10,12,5.64+j*1.14,-2.66,-1.06);
        c.lineWidth=.21;c.strokeStyle='#03142742';c.stroke();
      }
      line('#bad7e087',.043,[3.15,8.53],[11.5,8.53]);
      for(let j=0;j<7;j++)line('#bad7e09c',.046,[3.6+j*.47,8.25],[3.8+j*.47,8],[4+j*.47,8.25]);
    });
    const ice='#b8dbe8';
    shape(ice,[-2.06,8],[-.39,6.58],[.47,7.5],[1.16,7.21],[2.26,8],[1.14,7.65],[.45,7.89],[-.39,7.19],[-.86,7.75],[-1.12,7.59]);
    label('A L P I N E   L O D G E',0,8.54,.45,ice,'Arial');
  }
  ({3:casino,5:opera,8:gala,9:lodge})[level]();
  for(const x of [-13.55,13.55])for(const z of [-2.3,4.2])pool(x,z,1.6,'#08091da1');
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
