import assert from 'node:assert/strict';
import './globals.mjs';

const THREE = await import('three');
const core = await import('../../core.js');
const { G, cars } = await import('../../state.js');
const { MODEL_FILES } = await import('../../config.js');
const { makeRandomCar } = await import('../../cars.js');

G.shift = 3;
for (const file of MODEL_FILES) {
  const model = new THREE.Group();
  model.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
  core.modelCache.set(file, model);
}

const availableColors = core.paintPool();
const counts = new Map(availableColors.map((index) => [index, 0]));
for (let i = 0; i < availableColors.length * 3; i++) {
  const car = makeRandomCar(false);
  counts.set(car.colorIndex, counts.get(car.colorIndex) + 1);
  if (i < availableColors.length) assert.equal(counts.get(car.colorIndex), 1, 'initial cars should use distinct colors');
}

const usages = [...counts.values()];
assert.ok(Math.max(...usages) - Math.min(...usages) <= 1, 'usage should remain balanced as cars are added');
assert.equal(cars.size, availableColors.length * 3);
console.log('car paint variety and balance checks passed');
