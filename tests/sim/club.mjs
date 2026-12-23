import assert from 'node:assert/strict';
import './globals.mjs';
import * as THREE from 'three';
import { G, rush, slots, keys, cars } from '../../state.js';
import { modelCache, scene } from '../../core.js';
import { HANDOFF,HANDOFF_YAW,MODEL_FILES } from '../../config.js';
import { startRush, updateRush, endRush } from '../../shifts.js';
import { closePerkPicker } from '../../shifts-world.js';
import { updateFigures } from '../../people.js';
import { buildWorld } from '../../world.js';
import { save, load } from '../../progress.js';

load();
G.colliders = buildWorld(scene, slots);
for (const file of MODEL_FILES) {
  const mesh = new THREE.Group();
  mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial()));
  modelCache.set(file, mesh);
}
function run(level, opts = {}) {
  keys.clear();
  startRush({level,...opts});
  closePerkPicker();
}
function until(condition, seconds=12) {
  for (let i=0;i<seconds*30 && !condition();++i) {
    updateRush(1/30);
    updateFigures(1/30);
  }
  const c = G.activeCar;
  assert.ok(condition(), 'Timed out ' + condition + ' at ' + [rush.elapsed, c?.x,c?.z,c?.yaw,c?.speed,rush.pl.x,rush.pl.z]);
}
import { clubJob,clubTip,stepClub,useTrick,startChaos,secretArrival } from '../../club.js';
import { makeSecretCar,disposeCar } from '../../cars.js';
import { fleet } from '../../club-art.js';
import { rig,initLights } from '../../world.js';
import { parkYaw } from '../../core.js';

import { carPathBlocked,carPathHitsCircle,doorDistance } from '../../collision.js';
for(const [i,spec] of fleet.entries()){
  run(i+1);
  assert.equal(rush.club.name,['Benny','Rocky','Sofia','Max','Ace'][i%5]);
  rush.arrived=1;
  assert.equal(secretArrival(),spec);
  const car=makeSecretCar(spec);
  if(spec.id==='royal'){
    const sedan={x:0,z:0,yaw:0};
    for(const sign of [-1,1]){
      const post=[{x:0,z:2.05*sign,r:.1}];
      const row=[{...sedan,z:3.15*sign}];
      assert.ok(carPathHitsCircle(car,0,0,0,post));
      assert.ok(!carPathHitsCircle(sedan,0,0,0,post));
      assert.ok(carPathBlocked(car,0,0,0,row));
      assert.ok(!carPathBlocked(sedan,0,0,0,row));
      assert.ok(doorDistance(car,0,sign*2.35)<1.5);
    }
  }
  car.crashesAtEntry=0;
  assert.equal(clubTip(10,car),i===1?20:10);
  assert.equal(clubJob(car,true),i===4?50:0);
  clubJob(car);
  assert.equal(rush.club.finds.length,1);
}
load();
assert.deepEqual(save.garage,fleet.map(c=>c.id));
// Force the next guest to use the stretch body and approach the bay under power.
run(5);
rush.rival.think=120;
rush.doubleBell=false;
for (const car of cars) if (car.parked){
  car.slot.car=null;
  disposeCar(car);
}
rush.nextSlot=slots[1];
rush.arrived=1;
rush.guestTotal=2;
until(()=>rush.waiting);
const limo=rush.waiting;
assert.equal(limo.secret.id,'royal');
Object.assign(rush.pl,{x:limo.x,z:limo.z+1.2});
until(()=>G.activeCar===limo);
const bay=limo.slot, heading=parkYaw(bay);
Object.assign(limo,{x:bay.x-1.8*Math.sin(heading),z:bay.z-1.8*Math.cos(heading),yaw:heading});
keys.add('w');
until(()=>Math.hypot(limo.x-bay.x,limo.z-bay.z)<.8);
keys.clear();
until(()=>limo.parked);
until(()=>rush.calls.some(call=>call.car===limo),30);
Object.assign(rush.pl,{x:limo.x,z:limo.z+1.2});
until(()=>G.activeCar===limo);
const startX=limo.x,startZ=limo.z;
keys.add('s');
until(()=>Math.hypot(limo.x-startX,limo.z-startZ)>.85);
keys.clear();
Object.assign(limo,{x:HANDOFF.x,z:HANDOFF.z,yaw:HANDOFF_YAW,speed:0,vx:0,vz:0});
until(()=>rush.delivered===1);
console.log('Stretch body collisions, powered parking, reverse and return passed');
for(const opts of [{daily:true},{practice:true},{tutorial:true}]){
  run(1,opts);
  assert.equal(rush.club,null);
}
run(1);
const c=rush.club,rv=rush.rival;
const job=()=>clubJob({crashesAtEntry:rush.stats.crashes});
job();job();rush.stats.crashes++;clubJob({crashesAtEntry:0});
assert.equal(c.clean,0);
for(const type of ['whistle','coffee','peel']){
  job();job();job();
  assert.ok(c.ready);
  rv.state='walk';
  rv.stun=0;
  G.paused=true;useTrick(type);G.paused=false;
  assert.ok(c.ready);
  useTrick(type);
  assert.ok(!c.ready);
  if(type==='whistle')assert.equal(rv.stun,1.65);
  if(type==='coffee')assert.equal(rush.coffee,6);
  if(type==='peel'){
    rv.x=rush.pl.x;rv.z=rush.pl.z;
    stepClub(.1);
    assert.equal(rv.stun,2.2);
    assert.equal(c.peel,null);
  }
}
startChaos('cases');
Object.assign(rush.pl,{x:-6,z:4.8});
stepClub(.01);
assert.equal(c.bonus,15);
stepClub(16);
assert.equal(c.event,null);
assert.equal(c.bonus,15);
initLights(scene);
const light=rig.hemi.intensity;
startChaos('blackout');
assert.ok(rig.hemi.intensity<light);
assert.equal(clubTip(20,{}),40);
G.seconds=19;stepClub(.1);
assert.ok(c.panic);
assert.equal(rig.hemi.intensity,light);
for(const player of [true,false]){
  run(2);
  rush.parked=2; rush.rival.parked=2;
  G.seconds=.01;
  updateRush(1/30);
  assert.ok(rush.club.extra);
  assert.equal(cars.size,1);
  const car=rush.waiting;
  if(player){
    Object.assign(rush.pl,{x:car.x,z:car.z+1.1});
    until(()=>G.activeCar===car);
    Object.assign(car,{x:car.slot.x,z:car.slot.z,yaw:parkYaw(car.slot),speed:0});
  }
  until(()=>rush.resultsShown,34);
  assert.equal(rush.parked,player?3:2);
  assert.equal(rush.rival.parked,player?2:3);
}
console.log('Rivals, collection, protected modes, trick charges, hazards, lighting and both sudden-death winners passed');
