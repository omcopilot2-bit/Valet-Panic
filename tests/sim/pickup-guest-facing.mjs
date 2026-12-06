import assert from 'node:assert/strict';
import './globals.mjs';

const THREE = await import('three');
const core = await import('../../core.js');
const config = await import('../../config.js');
const state = await import('../../state.js');
const world = await import('../../world.js');
const people = await import('../../people.js');
const shifts = await import('../../shifts.js');

for (const file of config.MODEL_FILES) {
  const model = new THREE.Group();
  model.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
  core.modelCache.set(file, model);
}
state.G.colliders = world.buildWorld(core.scene, state.slots);

for (const level of [1, 3, 6, 10]) {
  shifts.startRush({ level, sceneLab: true });
  state.rush.elapsed = 30;
  const car = [...state.cars].find((candidate) => candidate.parked);
  car.leaveIn = 0;
  shifts.updateRush(1 / 30);

  const guest = state.rush.calls[0]?.guest;
  assert.ok(guest, `level ${level} should start the pickup guest call`);
  for (let i = 0; i < 240 && guest.path; i++) people.updateFigures(1 / 30);
  for (let i = 0; i < 30; i++) people.updateFigures(1 / 30);

  assert.equal(guest.anim, 'wave', `level ${level} guest should wave while waiting`);
  const dx = config.HANDOFF.x - guest.root.position.x;
  const dz = config.HANDOFF.z - guest.root.position.z;
  const facingX = Math.sin(guest.root.rotation.y);
  const facingZ = Math.cos(guest.root.rotation.y);
  assert.ok((facingX * dx + facingZ * dz) / Math.hypot(dx, dz) > 0.98,
    `level ${level} guest should face the pickup ring`);
}

console.log('pickup guest facing checks passed');
