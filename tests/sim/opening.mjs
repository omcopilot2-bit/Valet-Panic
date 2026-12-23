import assert from 'node:assert/strict';
import './globals.mjs';
import * as THREE from 'three';
import { G, rush, slots, tutorial, keys, routeTarget, openJobs } from '../../state.js';
import { modelCache, parkYaw, scene } from '../../core.js';
import { approachCue } from '../../hud.js';
import { parkRadius, parkSpeed } from '../../core.js';
import { DROPOFF, HANDOFF, HANDOFF_YAW, MODEL_FILES } from '../../config.js';
import { startRush, updateRush, finishTutorial } from '../../shifts.js';
import { updateFigures } from '../../people.js';
import { buildWorld } from '../../world.js';
import { save, load } from '../../progress.js';
import { tickActive, diagnostics, flush } from '../../analytics.js';

load();
G.colliders = buildWorld(scene, slots);
for (const file of MODEL_FILES) {
  const mesh = new THREE.Group();
  mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial()));
  modelCache.set(file, mesh);
}
function until(condition, seconds = 12) {
  for (let i = 0; i < seconds * 30 && !condition(); ++i) {
    updateRush(1/30);
    updateFigures(1/30);
  }
  const c = G.activeCar;
  assert.ok(condition(), 'Timed out at ' + tutorial.step + ' ' + [c?.x, c?.z, c?.yaw]);
}
function enter(c) {
  rush.pl.x = c.x + (c.parked ? 1.2 : 0);
  rush.pl.z = c.z + (c.parked ? 0 : 1.2);
  until(() => G.activeCar === c);
}
function aim(c, dest, yaw) {
  Object.assign(c, { x:dest.x + 0.6, z:dest.z, yaw:yaw + 1.4, speed:0, vx:0, vz:0 });
  until(() => !G.activeCar);
}
// Drive the protected job with keys alone, without positioning the actor or car.
startRush({tutorial:true, opening:true});
until(() => !!rush.waiting);
function hold(key, done) {
  keys.add(key);
  try { until(done, 7); } finally { keys.delete(key); }
}
hold('a', () => !!G.activeCar);
keys.add('w');
hold('a', () => G.activeCar.yaw >= 2.15);
until(() => rush.parked === 1);
keys.clear();
const fresh = slots[5].car;
until(()=>rush.calls.length>0,1.1);
assert.equal(rush.calls[0].car,slots[6].car);
assert.ok(fresh.stayLeft>7 && !fresh.called);
keys.add('w');
hold('d', () => !!G.activeCar);
keys.clear();
keys.add('s');
hold('a', () => G.activeCar.yaw <= Math.PI/2);
keys.clear();
keys.add('w');
until(() => rush.delivered === 1);
keys.clear();
until(() => !!rush.rival);
assert.equal(save.coins,10);
assert.equal(routeTarget(), DROPOFF);
assert.deepEqual(openJobs(), []);
// React two seconds after the prompt, then follow the preview without teleporting.
for (let i=0; i<60; i++) updateRush(1/30);
assert.equal(routeTarget(), DROPOFF);
hold('a', () => !!rush.waiting);
assert.equal(routeTarget(), rush.waiting);
hold('a', () => !!G.activeCar);
assert.equal(G.activeCar.secret.id,'comet');
assert.equal(rush.previewKeys,false);

// Exercise the same states as a real approach without altering a live car.
const probe = { slot:{x:0, z:0, yaw:0}, x:0, z:0, speed:0, yaw:0 };
assert.equal(approachCue(probe),'Parking…');
probe.speed=parkSpeed();
assert.equal(approachCue(probe),'Ease off the gas');
probe.speed=0;
probe.yaw=Math.PI;
assert.equal(approachCue(probe),'Hold still to line up');
probe.x=parkRadius()*0.9;
assert.equal(approachCue(probe),'Aim for the centre');
probe.x=parkRadius()*2;
assert.equal(approachCue(probe),null);
Object.assign(probe,{delivering:true,x:HANDOFF.x,z:HANDOFF.z});
assert.equal(approachCue(probe),'Point the nose right');
probe.yaw=HANDOFF_YAW;
assert.equal(approachCue(probe),'Returning…');

for (let i = 0; i < 20; ++i) {
  startRush({tutorial:true, opening:true});
  until(() => !!rush.waiting);
  assert.equal(rush.rival, null);
  if (!i) until(() => document.body.dataset.help === 'walk');
  const car = rush.waiting;
  enter(car);
  aim(car, car.slot, parkYaw(car.slot));
  assert.equal(save.coins,10);
  assert.equal(G.seconds,90);
  assert.equal(rush.parked,1);
}
until(() => rush.calls.length === 1);
const car = rush.calls[0].car;
enter(car);
aim(car,HANDOFF,HANDOFF_YAW);
const score = G.score;
until(() => !!rush.rival);
assert.equal(G.score,score);
assert.equal(rush.delivered,1);
assert.equal(rush.parked,1);
assert.equal(rush.guestTotal,3);
assert.ok(save.tut.rush && !tutorial.on);
assert.equal(JSON.parse(localStorage.getItem('valetSave2')).tut.welcomePaid,true);
until(() => rush.arrived === 2);
assert.equal(rush.club.clean,2);
until(() => !!rush.waiting);
assert.equal(rush.waiting.secret.id,'comet');
enter(rush.waiting);
aim(G.activeCar,G.activeCar.slot,parkYaw(G.activeCar.slot));
assert.ok(rush.club.ready);
assert.deepEqual(save.garage,['comet']);
until(() => !G.running, 100);
assert.ok(rush.resultsShown);
assert.equal(rush.club.wave.number,1);
const balance = save.coins;
startRush({tutorial:true});
until(() => !!rush.waiting);
enter(rush.waiting);
aim(G.activeCar, G.activeCar.slot, parkYaw(G.activeCar.slot));
assert.equal(save.coins,balance);
finishTutorial(true);
assert.equal(rush.previewKeys,false);
assert.ok(rush.rival && !tutorial.on);
assert.equal(rush.parked,0);
for (let i=0;i<605;++i) tickActive(1);
flush();
const rewards = diagnostics().filter(row => row.event === 'reward_earned');
assert.deepEqual(rewards.map(row => row.reason), ['welcome','shift']);
assert.equal(rewards[0].coins,10);
assert.equal(rewards[1].coins,balance-10);
for (const name of ['active_60s','active_120s','active_300s','active_600s']) {
  assert.equal(diagnostics().filter(row => row.event === name).length,1,name);
}
console.log('20 restarts, one welcome payment, auto-alignment, handoff, duel, practice, skip and milestones passed');
