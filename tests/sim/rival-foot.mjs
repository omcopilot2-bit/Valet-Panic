import assert from 'node:assert/strict';
import './globals.mjs';
import * as THREE from 'three';
import { G, rush, slots } from '../../state.js';
import { modelCache, scene } from '../../core.js';
import { MODEL_FILES } from '../../config.js';
import { startRush } from '../../shifts.js';


import { buildWorld } from '../../world.js';
import { load } from '../../progress.js';
import { updateRival } from '../../rival.js';
import { makeRandomCar, placeCar } from '../../cars.js';
import { circleVsParkingBox, doorDistance, autoEnterDistance } from '../../collision.js';
import { PARKED_HALF } from '../../config.js';

load();
G.colliders = buildWorld(scene, slots);
for (const file of MODEL_FILES) {
  const mesh = new THREE.Group();
  mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial()));
  modelCache.set(file, mesh);
}

// The path was clear when the runner set off. Insert a parked car across
// the route and verify the runner finds a real door without phasing through.
let slowest = 0;
for (const hz of [20,30,60]) for (const yaw of [0, Math.PI/2, Math.PI/4]) {
  startRush({level:1});
  const rv=rush.rival, bay=slots[5], target=slots[6];
  function parked(s,angle) {
    const car=makeRandomCar(false);
    placeCar(car,s.x,s.z,angle);
    car.parked=true; car.slot=s;
    s.car=car; s.yaw=angle;
    return car;
  }
  const car=parked(target,Math.PI);
  const call={state:'waiting',left:40,total:40,car};
  rush.calls.push(call);
  Object.assign(rv,{state:'walk',think:0,x:-7,z:bay.z,stuckT:0,enterT:0,recheck:0.4,
    target:{kind:'deliver',car,call},path:[[car.x,car.z]]});
  parked(bay,yaw);
  let widest=0;
  for(let i=0;i<hz*5 && rv.state==='walk';i++){
    const {x,z}=rv;
    const then=performance.now();
    updateRival(1/hz);
    slowest = Math.max(slowest,performance.now()-then);
    widest=Math.max(widest,Math.abs(rv.z-bay.z));
    assert.ok(Math.hypot(rv.x-x,rv.z-z)<=rv.walk/hz*1.42,JSON.stringify({hz,yaw,i,x,z,next:[rv.x,rv.z],bay:[bay.x,bay.z]}));
    const hit=circleVsParkingBox(rv.x,rv.z,0.3,bay,PARKED_HALF.x,PARKED_HALF.z);
    assert.ok(!hit || hit.depth<0.001);
  }
  assert.ok(widest>1);
  assert.equal(rv.state,'drive');
  assert.equal(rv.car,car);
  assert.ok(doorDistance(car,rv.x,rv.z)<autoEnterDistance);
}
console.log('Blocked runner recovered at 3 angles and 3 frame rates. Peak step (ms)',slowest);
