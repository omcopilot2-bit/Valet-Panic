import assert from 'node:assert/strict';
import './sim/globals.mjs';
const THREE = await import('three');
const { G, cars } = await import('../state.js');
const { stepRivalCar } = await import('../rival.js');

const { newNav } = await import('../rivalnav.js');
const { buildPlan, routeAround, clearanceFn } = await import('../autodrive.js');

// Use the same gear-aware plans as rival.js. Waypoint indices belonged to the old driver.
function makeCar(id, x, z, yaw, path, speed = 3.4) {
  return {
    id, x, z, yaw, vx: 0, vz: 0, speed: 0, root: new THREE.Group(),
    rivalDrive: { kind: 'park', plan: buildPlan({x,z}, routeAround({x,z}, path, G.colliders), { clear: clearanceFn(G.colliders) }), nav: newNav(),
      goal: path.at(-1), age: 0, speed },
  };
}

G.colliders = [];
cars.clear();
const turningCar = makeCar('turning', 0, 0, 0, [{ x: 30, z: 0 }]);
cars.add(turningCar);
for (let i = 0; i < 120; i++) {
  const oldX = turningCar.x, oldZ = turningCar.z;
  const oldYaw = turningCar.yaw;
  stepRivalCar(turningCar, 1 / 60);
  const dx = turningCar.x - oldX, dz = turningCar.z - oldZ;
  const yawChange = Math.atan2(
    Math.sin(turningCar.yaw - oldYaw),
    Math.cos(turningCar.yaw - oldYaw),
  );
  assert.ok(Math.abs(yawChange) <= 3.2 / 60 + 1e-6, 'rival steering turns gradually');
  assert.ok(Math.hypot(dx,dz) <= 3.4 / 60 + 1e-6, 'rival turns without teleporting');
}
assert.ok(turningCar.x > 3 && Math.abs(turningCar.yaw - Math.PI / 2) < 0.25,
  'rival turns toward its waypoint and travels along the approach');

cars.clear();
const reverseCar = makeCar('reverse', 0, 0, Math.PI, [
  { x: 0, z: 3, yaw: Math.PI }, { x: 0, z: -20, yaw: Math.PI },
]);
cars.add(reverseCar);
assert.equal(reverseCar.rivalDrive.plan.segs[0].gear, -1);
let furthest = 0;
for (let i = 0; i < 200; i++) {
  stepRivalCar(reverseCar, 1 / 60);
  furthest = Math.max(furthest, reverseCar.z);
  assert.ok(Math.cos(reverseCar.yaw) < -0.99, 'reverse segment preserves facing');
}
assert.ok(furthest > 2.8 && reverseCar.z < 0, 'rival backs to the gear change then drives forward');
assert.equal(reverseCar.rivalDrive.plan.si, 1);

const wraparoundCar = makeCar('wraparound', 0, 0, Math.PI - 0.01, [{ x: -0.3, z: -10 }]);
cars.clear();
cars.add(wraparoundCar);
stepRivalCar(wraparoundCar, 1 / 60);
const yawChange = Math.atan2(
  Math.sin(wraparoundCar.yaw - (Math.PI - 0.01)),
  Math.cos(wraparoundCar.yaw - (Math.PI - 0.01)),
);
assert.ok(Math.abs(yawChange) < 0.1, 'rival takes the short turn across the angle boundary');

G.colliders = [{ x: 5, z: 0, r: 0.65 }];
const squeezingCar = makeCar('squeezing', 0, 0, Math.PI / 2, [{ x: 10, z: 0 }]);
cars.clear();
cars.add(squeezingCar);
let detour = 0;
for (let i = 0; i < 140; ++i) {
  stepRivalCar(squeezingCar, 1 / 60);
  detour = Math.max(detour, Math.abs(squeezingCar.z));
  assert.ok(Math.hypot(squeezingCar.x - 5, squeezingCar.z) > 1.2, 'route avoids the obstacle');
}
assert.ok(detour > 1 && squeezingCar.x > 5, 'rival replans around a blocked waypoint');
G.colliders = [];
console.log('rival steering checks passed');
