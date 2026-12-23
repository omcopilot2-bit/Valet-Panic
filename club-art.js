// Tiny original 3D props. Bake each static model to a single vertex-colour draw.
import * as THREE from 'three';
import { mergeGeometries } from './assets/utils/BufferGeometryUtils.js';

export { fleet } from './fleet.js';

const cache=new Map();
export function prop(id) {
  if(cache.has(id)) return cache.get(id).clone();
  const parts=[];
  function piece(shape,color,x,y,z,w,h,d,rz=0) {
    const base=shape==='ball'?new THREE.SphereGeometry(0.5,10,7):
      shape==='cone'?new THREE.ConeGeometry(0.5,1,9):new THREE.BoxGeometry();
    const g=base.toNonIndexed();
    base.dispose();
    g.deleteAttribute('uv');
    g.scale(w,h,d).rotateZ(rz).translate(x,y,z);
    const rgb=new THREE.Color(color), n=g.attributes.position.count;
    const data=new Float32Array(n*3);
    for(let i=0;i<n;i++) rgb.toArray(data,3*i);
    g.setAttribute('color',new THREE.BufferAttribute(data,3));
    parts.push(g);
  }
  const ink=0x102038, gold=0xffc522, red=0xff3354, mint=0x43ffe3, white=0xfff5df;
  const sides=[-1,1];
  if(id==='case'){
    piece('box',ink,0,.83,0,.39,.24,.09);
    piece('box',0xff5683,0,.44,0,.94,.75,.45);
    for(const s of sides){
      piece('box',gold,s*.29,.44,0,.09,.79,.48);
      piece('ball',ink,s*.31,.08,0,.16,.16,.16);
    }
    piece('box',white,0,.48,.23,.28,.15,.04,.24);
  }else if(id==='peel'){
    for(const s of sides) piece('box',gold,s*.28,.17,0,.65,.18,.35,-s*.35);
    piece('box',0xffdf40,0,.3,0,.18,.6,.19,.13);
    piece('box',ink,-.04,.62,0,.18,.09,.2);
    piece('box',gold,0,.1,.36,.25,.14,.54);
  }else if(id==='sundae'){
    piece('cone',0xd98938,0,.27,0,.58,.72,.58,Math.PI);
    for(const s of sides) piece('ball',s>0?mint:0xff83b2,.16*s,.69,0,.51,.5,.52);
    piece('ball',white,0,.94,0,.48,.43,.5);
    piece('ball',red,0,1.19,0,.17,.17,.17);
  }else throw Error('Unknown prop '+id);
  const mesh=new THREE.Mesh(mergeGeometries(parts,false),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,emissive:0x19140b}));
  parts.forEach(g=>g.dispose());
  mesh.name='club-'+id;
  cache.set(id,mesh);
  return mesh.clone();
}
