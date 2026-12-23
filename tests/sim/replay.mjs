import assert from 'node:assert/strict';
import './globals.mjs';
import * as THREE from 'three';
import { G, rush, slots, keys, cars } from '../../state.js';
import { modelCache, scene } from '../../core.js';
import { MODEL_FILES } from '../../config.js';
import { startRush, updateRush, endRush } from '../../shifts.js';
import { closePerkPicker } from '../../shifts-world.js';
import { updateFigures } from '../../people.js';
import { buildWorld } from '../../world.js';
import { save, load } from '../../progress.js';
import { finishRound, duelPoints, prioritySeconds, offerPractice } from '../../replay.js';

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
for (const pickup of [true,false]) {
  run(2);
  assert.equal(G.seconds,110);
  until(()=>rush.waiting && rush.calls.length === 1);
  assert.equal(rush.guestTotal,5);
  const c = pickup ? rush.waiting : rush.calls[0].car;
  rush.pl.x = c.x; rush.pl.z = c.z + 1.1;
  until(()=>G.activeCar===c);
  assert.equal(!!c.delivering,!pickup);
}
run(3);
assert.equal(G.seconds,150);
until(()=>rush.waiting);
assert.equal(rush.waiting.slot.id,1);
keys.add('a');
until(()=>G.activeCar);
keys.clear();
keys.add('w'); keys.add('d');
until(()=>G.activeCar.yaw < 0.04);
keys.clear();
keys.add('s');
until(()=>rush.parked===1);
keys.clear();
assert.equal(rush.reverseLesson,false);
assert.ok(rush.elapsed < 25);
console.log('Casino first reverse park at',rush.elapsed.toFixed(1),'seconds');
run(3);
until(()=>rush.elapsed >= 26,27);
assert.equal(rush.reverseLesson,false);
until(()=>rush.arrived>1 || rush.rival.target || [...cars].some(c=>c.rivalDrive));
for (const venue of [5,6,9]) {
  run(venue);
  until(()=>rush.calls.length===2,1);
  assert.ok(rush.calls.every(c=>c.state==='waiting'));
  assert.notEqual(rush.calls[0].car,rush.calls[1].car);
  assert.ok(rush.calls[0].car.x*rush.calls[1].car.x<0);
  assert.equal(rush.arrived,0);
  until(()=>rush.arrived>=1,12);
}
const player = { parked:2, delivered:1 };
assert.deepEqual([0,1,2].map(rounds=>duelPoints(player,{rounds})), [3,4,5]);
assert.equal(duelPoints(player,null),3);
const keysJob={kind:'park',car:{}}, bellJob={kind:'deliver',car:{}};
assert.ok(prioritySeconds(keysJob,null,4)>prioritySeconds(bellJob,null,4));
assert.ok(prioritySeconds(keysJob,null,5)<prioritySeconds(bellJob,null,5));
assert.ok(prioritySeconds({kind:'park',car:{vip:true}},null,8)>prioritySeconds(keysJob,null,8));
assert.ok(prioritySeconds(bellJob,{rounds:1},4)>prioritySeconds(keysJob,{rounds:1},4));
run(1);
until(()=>[...cars].some(c=>c.rivalDrive),12);
const stalled = [...cars].find(c=>c.rivalDrive);
stalled.rivalDrive.age=46;
updateRush(1/30);
assert.equal(rush.rival.parked,0);
assert.equal(stalled.rivalDrive,null);
assert.equal(rush.rival.car,null);
run(1);
until(()=>rush.splitOffered,65);
assert.ok(rush.waiting && rush.calls.length===1);
if (rush.rival.state==='idle') {
  assert.ok(rush.rival.think >= 2.5);
  for(let i=0;i<70;i++) updateRush(1/30);
  assert.ok(rush.waiting && rush.calls[0].state==='waiting');
}
// If a timer has already opened a bell, the two-job choice must still register.
run(1);
rush.rival.think=100;
until(()=>rush.waiting);
const {seedCars}=await import('../../cars.js');
const other=slots.find(s=>s!==rush.waiting.slot && !s.car);
seedCars(1,false,0,false,other);
rush.arrived=rush.guestTotal;
other.car.stayLeft=.5;
other.car.leaveIn=0;
for(let i=0;i<12;i++)updateRush(1/30);
assert.equal(rush.calls.length,0);
assert.equal(rush.splitOffered,false);
until(()=>rush.splitOffered,.3);
assert.equal(rush.calls[0].car,other.car);
rush.splitOffered=false;
updateRush(1/30);
assert.equal(rush.splitOffered,true);
assert.equal(rush.calls.length,1);
run(1,{practice:true});
rush.arrived = rush.guestTotal;
updateRush(1/30);
assert.ok(rush.doneT>0);
const stoppedAt=G.seconds;
until(()=>!G.running,1.3);
assert.equal(G.seconds,stoppedAt);
assert.ok(rush.resultsShown);
console.log('Double bells, round scoring, venue priorities and timeout recovery passed');
const before = JSON.stringify(save);
const start = {wins:0,losses:0,rounds:0};
for (const scores of [[1,1],[-1,-1],[1,-1,1],[0,0,0],[-1,0,1]]) {
  let series=start;
  for (const margin of scores) {
    run(2,{series});
    assert.equal(G.seconds,70);
    rush.parked = margin+1;
    rush.rival.parked = 1;
    endRush(true);
    series = finishRound(series,margin);
    if (!series.done) assert.deepEqual(rush.endNext.series,series);
    else assert.deepEqual(rush.endNext,{level:2});
    assert.equal(JSON.stringify(save),before);
  }
  assert.ok(series.done);
}
run(2);
const speed=rush.rival.drive;
run(2,{practice:true});
assert.ok(rush.rival.drive < speed);
rush.parked=3;
endRush(true);
assert.equal(JSON.stringify(save),before);
const fail = {shift:2,stars:0};
assert.ok(offerPractice([fail,fail],2));
assert.ok(!offerPractice([fail,{shift:2,stars:1},fail],2));
console.log('Lunch choices, Casino timeout, win/loss/draw series and practice record isolation passed');
