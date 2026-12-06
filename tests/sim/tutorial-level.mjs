import assert from 'node:assert/strict';
import './globals.mjs';

const THREE = await import('three');
const core = await import('../../core.js');
const config = await import('../../config.js');
const state = await import('../../state.js');
const world = await import('../../world.js');
const shifts = await import('../../shifts.js');

for (const file of config.MODEL_FILES) {
  const model = new THREE.Group();
  model.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
  core.modelCache.set(file, model);
}
state.G.colliders = world.buildWorld(core.scene, state.slots);

shifts.startRush({ tutorial: true });

assert.equal(state.rush.lv.name, 'Cone Alley', 'How to Play should use the Cone Alley venue');
assert.equal(state.tutorial.on, true, 'Cone Alley should retain the guided tutorial');
assert.equal(state.rush.guestTotal, 1, 'tutorial should retain its single guided guest');
assert.equal(state.G.colliders.filter((collider) => collider.kind === 'cone').length, 2,
  'tutorial should include Cone Alley traffic cones');

console.log('tutorial uses the Cone Alley level');
