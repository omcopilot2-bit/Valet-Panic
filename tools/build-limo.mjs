// Extend only the passenger compartment. Keep the kit's wheel, bumper and light geometry intact.
import fs from 'node:fs';
const src = fs.readFileSync('assets/vehicles/sedan.glb');
const header = src.readUInt32LE(12);
const doc = JSON.parse(src.toString('utf8',20,20+header));
const binary = src.subarray(28+header);
const extension = .64;
for(const node of doc.nodes){
  if(node.name.startsWith('wheel-')){
    node.translation[2]+=Math.sign(node.translation[2])*extension;
  }else if(node.name==='body'){
    const positions=doc.accessors[doc.meshes[node.mesh].primitives[0].attributes.POSITION];
    const view=doc.bufferViews[positions.bufferView];
    if(positions.componentType!==5126 || positions.type!=='VEC3')throw Error('Unexpected sedan mesh');
    for(let i=0;i<positions.count;i++){
      const z=(view.byteOffset||0)+(positions.byteOffset||0)+(view.byteStride||12)*i+8;
      const v=binary.readFloatLE(z);
      binary.writeFloatLE(v+Math.sign(v)*extension,z);
    }
    positions.min[2]-=extension;
    positions.max[2]+=extension;
  }
}
doc.asset.generator='Valet Panic / stretch conversion of Kenney Car Kit sedan';
const json=Buffer.from(JSON.stringify(doc));
const padded=Buffer.alloc((json.length+3)&~3,32);
json.copy(padded);
const result=Buffer.concat([src.subarray(0,20),padded,src.subarray(20+header)]);
result.writeUInt32LE(result.length,8);
result.writeUInt32LE(padded.length,12);
fs.writeFileSync('assets/vehicles/limousine.glb',result);
