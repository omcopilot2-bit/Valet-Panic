import assert from 'node:assert/strict';
import './globals.mjs';
import * as THREE from 'three';
import { G, rush, slots, keys, cars } from '../../state.js';
import { updateRushHUD } from '../../hud.js';
import { ui, modelCache, scene } from '../../core.js';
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
import { advanceWave, waveJob } from '../../panic-wave.js';
import { clubTip, startChaos } from '../../club.js';

for(let level=1; level<=10;level++){
  run(level);
  const w=rush.club.wave;
  until(()=>w.phase==='warning',50);
  assert.equal(w.number,1);
  assert.equal(w.left,3);
  assert.ok(!rush.reverseLesson);
  until(()=>w.phase==='live',3.2);
  const jobsAtStart=rush.arrived;
  const time=w.left;
  G.paused=true;
  advanceWave(12);
  assert.equal(w.left,time);
  G.paused=false;
  startChaos('blackout');
  assert.equal(rush.club.event,null);
  assert.equal(clubTip(17,{}),34);
  for(let i=1;i<=w.goal+1;i++){
    updateRushHUD();
    const left=w.goal-i+1;
    assert.ok(ui.callLabel.textContent.includes(left ? left+(left===1?' JOB ·':' JOBS ·') : '✓ +50 SCORE · +1 DUEL JOB'));
    assert.equal(ui.streak.textContent,'×'+rush.mult);
    assert.equal(ui.scoreLabel.textContent,'SHIFT SCORE');
    assert.equal(waveJob(),i===w.goal?50:0);
  }
  assert.equal(w.wins,1);
  let peak=0,maxCalls=0;
  while(w.phase==='live'){
    assert.ok(rush.elapsed<90,'Wave clock did not finish');
    for(let i=1;i<rush.queued.length;i++){
      const a=rush.queued[i-1],b=rush.queued[i];
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2.8,'Overlapping queued vehicles in '+level);
    }
    peak=Math.max(peak,[...cars].filter(c=>c.called || c.arriving || c.queued || c.waiting || c.rivalDrive).length);
    maxCalls=Math.max(maxCalls,rush.calls.length);
    updateRush(1/30);
    updateFigures(1/30);
  }
  console.log('Venue',level,'wave',time,'arrivals',rush.arrived-jobsAtStart,'peak',peak,'bells',maxCalls);
  assert.ok(peak>=2);
  assert.ok(maxCalls<=w.calls);
  assert.equal(w.phase,'rest');
  assert.equal(clubTip(17,{}),17);
  assert.equal(waveJob(),0);
  const count=rush.arrived;
  for(let i=0;i<120;i++){updateRush(1/30);updateFigures(1/30);}
  assert.equal(rush.arrived,count);
  assert.equal(w.phase,'rest');
  endRush();
}
for(const options of [{daily:true},{practice:true},{tutorial:true},{series:{rounds:0,wins:0,losses:0}}]){
  run(1,options);
  assert.equal(rush.club,null);
}
run(1,{tutorial:true,opening:true});
advanceWave(30);
assert.equal(rush.club.wave.number,0);
run(10);
const w=rush.club.wave;
rush.doubleBell=false;
for(let i=1;i<=3;i++){
  advanceWave(40);
  assert.equal(w.phase,'warning');
  advanceWave(3);
  assert.equal(w.number,i);
  advanceWave(w.duration);
  advanceWave(6);
}
assert.equal(w.phase,'done');
run(2);
G.seconds=29;
advanceWave(20);
assert.equal(rush.club.wave.phase,'done');
console.log('Protected modes, three-wave cap, reward, rest and endgame guard passed');
