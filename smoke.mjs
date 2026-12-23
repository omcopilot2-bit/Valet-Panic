// Browser-free checks of the data and the pure logic: level definitions, unlock chain, XP curve, duel star thresholds,
// save merging and every rival route. It does not play the game.   Run:  node tests/smoke.mjs
import assert from 'node:assert/strict';
import { angleDifference, BOUNDS, CONE_ALLEY_ROAD, duelGoals, duelStars, DROPOFF, HANDOFF, HANDOFF_ANGLE, HANDOFF_YAW, LEVELS, PARKED_HALF, PARKING_LAYOUTS, PARKING_TYPES, PARK_ANGLE, SLOT_LAYOUTS, SLOT_POSITIONS } from './config.js';
import { ENGINE_PROFILES, engineRpm, gearForSpeed } from './audio.js';
import { buildPlan, clearanceFn, routeAround, stepDrive } from './autodrive.js';
import { approachPoint, coneAlleyArrivalRoute, coneAlleyExitRoute, deliverRoute, footRoute, parkRoute } from './routes.js';
import { keyName } from './keymap.js';
import { dailyPlan, tomorrowPlan } from './daily.js';
import { recordDaily, recordEndlessShift, addBond, addCoins, addXp, equipCompanion, equippedCompanion, isLevelUnlocked, levelInfo, loadFromPlatform, purchaseCompanion, recordLevel, save, xpToNext } from './progress.js';
import { bondTier, calculateCoinReward, COMPANIONS } from './economy.js';
import { MODEL_FILES } from './config.js';

const localStore = new Map();
globalThis.localStorage = {
  getItem: (key) => localStore.has(key) ? localStore.get(key) : null,
  setItem: (key, value) => localStore.set(key, String(value)),
  removeItem: (key) => localStore.delete(key),
};

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const inBounds = (p) => p.x >= BOUNDS.minX && p.x <= BOUNDS.maxX && p.z >= BOUNDS.minZ && p.z <= BOUNDS.maxZ;
// A point is inside a parked car's box if it is within PARKED_HALF of a bay centre.
const insideBay = (p, ignore) => SLOT_POSITIONS.some(([x, z], i) => i !== ignore && Math.abs(p.x - x) < PARKED_HALF.x && Math.abs(p.z - z) < PARKED_HALF.z);

test('levels are numbered 1..N with sane fields', () => {
  LEVELS.forEach((lv, i) => {
    assert.equal(lv.id, i + 1);
    assert.ok(lv.secs > 0 && lv.guests > 0 && lv.diff >= 1, `shift ${lv.id}`);
    assert.deepEqual(lv.bays, SLOT_POSITIONS.map((_, bay) => bay), `all eight bays are available in shift ${lv.id}`);
    assert.ok(lv.grip > 0 && lv.grip <= 1, `grip of shift ${lv.id}`);
    assert.equal(lv.cart, null, `shift ${lv.id} has no luggage-cart obstruction`);
  });
  assert.equal(new Set(Object.values(PARKING_LAYOUTS).map((layout) => layout.map((p) => p.join(',')).join('|'))).size, LEVELS.length, 'every shift has its own physical stall arrangement');
  assert.ok(Object.values(PARKING_TYPES).some((kind) => kind.includes('60')), 'the campaign includes angled stalls');
  assert.ok(Object.values(PARKING_TYPES).some((kind) => kind.includes('island')), 'the campaign includes landscaped median layouts');
  for (const lv of LEVELS) {
    const layout = PARKING_LAYOUTS[lv.id];
    assert.equal(layout.length, SLOT_POSITIONS.length, `shift ${lv.id} has a centre for each stall`);
    const pilot = SLOT_LAYOUTS[lv.id];
    const placed = SLOT_POSITIONS.map(([x, z], i) => pilot
      ? [pilot[i].x, pilot[i].z]
      : [x + layout[i][0], z + layout[i][1]]);
    placed.forEach(([x, z]) => assert.ok(x > BOUNDS.minX + 2 && x < BOUNDS.maxX - 2 && z > BOUNDS.minZ + 1.8 && z < BOUNDS.maxZ - 1.8, `shift ${lv.id} stall remains on the lot`));
    for (let a = 0; a < placed.length; a++) for (let b = a + 1; b < placed.length; b++) {
      assert.ok(Math.hypot(placed[a][0] - placed[b][0], placed[a][1] - placed[b][1]) > 3.6, `shift ${lv.id} stalls do not overlap`);
    }
  }
});

test('each car model has a distinct engine profile', () => {
  const profiles = MODEL_FILES.map((model) => ENGINE_PROFILES[model]);
  assert.ok(profiles.every(Boolean), 'every vehicle has an engine profile');
  assert.equal(new Set(profiles.map((p) => `${p.cyl}/${p.idle}/${p.redline}/${p.pulseMs}/${p.lp}/${p.drive}`)).size, MODEL_FILES.length);
  assert.ok(profiles.every((p) => p.shiftSpeeds.length === 2 && p.redline > p.idle), 'all models have three forward gears');
});

test('engine shifts up twice and does not hunt around a shift point', () => {
  const profile = ENGINE_PROFILES['sedan.glb'];
  const { shiftSpeeds } = profile;
  assert.equal(gearForSpeed(0, shiftSpeeds), 0);
  assert.equal(gearForSpeed(shiftSpeeds[0], shiftSpeeds), 1);
  assert.equal(gearForSpeed(shiftSpeeds[0] - 0.05, shiftSpeeds, 1), 1, 'hysteresis prevents gear hunting');
  assert.equal(gearForSpeed(shiftSpeeds[0] - 0.2, shiftSpeeds, 1), 0);
  assert.equal(gearForSpeed(shiftSpeeds[1], shiftSpeeds, 1), 2);
  assert.ok(engineRpm(shiftSpeeds[0] - 0.01, profile, 0) - engineRpm(shiftSpeeds[0] + 0.01, profile, 1) > 40,
    'the first upshift drops engine pitch audibly');
  assert.ok(engineRpm(shiftSpeeds[1] - 0.01, profile, 1) - engineRpm(shiftSpeeds[1] + 0.01, profile, 2) > 40,
    'the second upshift drops engine pitch audibly');
  assert.ok(engineRpm(shiftSpeeds[1] + 0.4, profile, 2) > engineRpm(shiftSpeeds[1], profile, 2),
    'engine pitch rises again after each shift');
  for (const model of MODEL_FILES) {
    const modelProfile = ENGINE_PROFILES[model];
    modelProfile.shiftSpeeds.forEach((speed, gear) => {
      assert.ok(engineRpm(speed - 0.01, modelProfile, gear) - engineRpm(speed + 0.01, modelProfile, gear + 1) > 40,
        `${model} has a clear pitch drop at shift ${gear + 1}`);
    });
  }
});

test('parking and hand-offs require the correct facing', () => {
  assert.ok(angleDifference(Math.PI + 0.1, Math.PI) < PARK_ANGLE, 'slight bay alignment error is accepted');
  assert.ok(angleDifference(0, Math.PI) > PARK_ANGLE, 'opposite bay direction is rejected');
  assert.ok(angleDifference(HANDOFF_YAW + HANDOFF_ANGLE + 0.01, HANDOFF_YAW) > HANDOFF_ANGLE, 'misaligned hand-off is rejected');
  assert.ok(angleDifference(HANDOFF_YAW - Math.PI * 2, HANDOFF_YAW) < HANDOFF_ANGLE, 'wrapped heading is handled');
});

test('pilot layouts have real bay positions and level-aware rival routes', () => {
  for (const levelId of [3, 5, 6]) {
    const layout = SLOT_LAYOUTS[levelId];
    assert.equal(layout.length, 8, `shift ${levelId} keeps eight bays`);
    layout.forEach((bay, i) => {
      assert.ok(bay.x >= BOUNDS.minX + 2 && bay.x <= BOUNDS.maxX - 2, `shift ${levelId} bay ${i + 1} is horizontally reachable`);
      assert.ok(bay.z >= BOUNDS.minZ + 1.5 && bay.z <= BOUNDS.maxZ - 2, `shift ${levelId} bay ${i + 1} is vertically reachable`);
      const slot = { id: i + 1, ...bay, layoutYaw: bay.yaw };
      for (const route of [parkRoute(slot, bay.yaw), deliverRoute(slot, bay.yaw)]) {
        route.forEach((point) => {
          assert.ok(inBounds(point), `shift ${levelId} route point is in bounds`);
        });
      }
      const approach = approachPoint('deliver', { slot });
      assert.ok(inBounds(approach), `shift ${levelId} bay ${i + 1} has a reachable foot approach`);
    });
  }
  assert.notEqual(SLOT_LAYOUTS[3][0].x, SLOT_LAYOUTS[5][0].x, 'casino and opera use distinct geometry');
  assert.notEqual(SLOT_LAYOUTS[5][0].z, SLOT_LAYOUTS[6][0].z, 'opera and airport use distinct geometry');
  const casino = SLOT_LAYOUTS[3];
  assert.ok(casino.every((bay) => Math.hypot(bay.x, bay.z - 0.2) > 4.4),
    'casino bays keep clear of the centre fountain');
  for (let a = 0; a < casino.length; a++) for (let b = a + 1; b < casino.length; b++) {
    const first = casino[a], second = casino[b];
    const dx = first.x - second.x, dz = first.z - second.z;
    assert.ok(Math.hypot(dx, dz) >= 3.9, `casino bays ${a + 1} and ${b + 1} have practical bumper clearance`);
  }
  const airport = SLOT_LAYOUTS[6];
  assert.ok(airport.slice(0, 4).every((bay) => bay.z <= -5),
    'airport top row uses a real rear kerb line');
  assert.ok(airport.slice(4).every((bay) => bay.z >= 5),
    'airport bottom row uses a real front kerb line');
});

test('Cone Alley arrivals and departures use the outside road loop', () => {
  const arrival = coneAlleyArrivalRoute();
  assert.deepEqual(arrival[0], { x: -CONE_ALLEY_ROAD.rightX, z: CONE_ALLEY_ROAD.arrivalStartZ, yaw: 0 });
  assert.ok(arrival[0].x < -14, 'Cone Alley arrivals begin on the left frontage road');
  assert.ok(arrival[0].z < DROPOFF.z, 'Cone Alley arrivals drive down the frontage road before turning into drop-off');
  assert.equal(arrival[1].x, arrival[0].x, 'Cone Alley arrivals stay on the road until the drop-off approach');
  assert.deepEqual(arrival.at(-1), { x: DROPOFF.x, z: DROPOFF.z, yaw: Math.PI / 2 });

  const exit = coneAlleyExitRoute();
  assert.deepEqual(exit[0], { x: HANDOFF.x, z: CONE_ALLEY_ROAD.exitJoinZ });
  assert.deepEqual(exit[1], { x: CONE_ALLEY_ROAD.rightX, z: CONE_ALLEY_ROAD.exitJoinZ });
  assert.deepEqual(exit.at(-1), { x: CONE_ALLEY_ROAD.rightX, z: CONE_ALLEY_ROAD.exitZ });
  assert.ok(exit.at(-1).z > exit[1].z, 'departing cars turn down the right-side road after joining it');
});

test('duel goals are strictly increasing and stars follow the margin', () => {
  for (const lv of LEVELS) {
    const [a, b, c] = duelGoals(lv);
    assert.equal(a, 1);
    assert.ok(a < b && b < c, `goals of shift ${lv.id}: ${a}/${b}/${c}`);
    assert.equal(duelStars(lv, 0), 0, 'a tie is not a win');
    assert.equal(duelStars(lv, a), 1);
    assert.equal(duelStars(lv, b), 2);
    assert.equal(duelStars(lv, c), 3);
  }
});

test('unlock chain: a shift needs a win in the one before', () => {
  assert.ok(isLevelUnlocked(1));
  assert.ok(!isLevelUnlocked(2));
  recordLevel(LEVELS[0], 100, 0);
  assert.ok(!isLevelUnlocked(2), 'zero stars must not unlock');
  recordLevel(LEVELS[0], 100, 1);
  assert.ok(isLevelUnlocked(2));
  assert.ok(!isLevelUnlocked(3));
  assert.equal(save.levels[1].stars, 1);
  recordLevel(LEVELS[0], 50, 0);
  assert.equal(save.levels[1].stars, 1, 'a worse run never lowers the stars');
  assert.equal(save.levels[1].best, 100, 'nor the best score');
});

test('XP curve: levels rise monotonically', () => {
  let last = 0;
  for (let l = 1; l <= 30; l++) { const x = xpToNext(l); assert.ok(x > last); last = x; }
  assert.equal(levelInfo(0).level, 1);
  assert.ok(levelInfo(100000).level >= 30);
});

test('every rival route stays in bounds and out of other bays', () => {
  const yaws = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  SLOT_POSITIONS.forEach(([x, z], i) => {
    const slot = { id: i + 1, x, z };
    for (const yaw of yaws) {
      for (const route of [parkRoute(slot, yaw), deliverRoute(slot, yaw)]) {
        route.forEach((p, k) => {
          assert.ok(inBounds(p), `bay ${i + 1} node ${k} out of bounds: ${p.x},${p.z}`);
          assert.ok(!insideBay(p, i), `bay ${i + 1} node ${k} inside another bay: ${p.x},${p.z}`);
        });
      }
    }
    assert.ok(inBounds(approachPoint('deliver', { x, z, slot })), `approach to bay ${i + 1}`);
  });
  const last = deliverRoute({ x: 3.05, z: -4.55 }, 0).at(-1);
  assert.equal(last.x, HANDOFF.x);
  assert.equal(last.z, HANDOFF.z);
});

test('foot routes never end somewhere else', () => {
  const pts = [{ x: -6, z: 7.5 }, { x: 9, z: -2 }, { x: HANDOFF.x, z: HANDOFF.z }, { x: -9, z: -3 }];
  for (const a of pts) for (const b of pts) {
    const r = footRoute(a, b);
    assert.deepEqual(r.at(-1), [b.x, b.z]);
    r.forEach(([x, z]) => assert.ok(inBounds({ x, z })));
  }
});

test('movement keys follow the physical key, so AZERTY gets ZQSD', () => {
  assert.equal(keyName({ code: 'KeyW', key: 'z' }), 'w', 'AZERTY: the key in the W position');
  assert.equal(keyName({ code: 'KeyA', key: 'q' }), 'a');
  assert.equal(keyName({ code: 'KeyW', key: 'w' }), 'w', 'QWERTY unchanged');
  assert.equal(keyName({ code: 'KeyZ', key: 'w' }), 'w', 'the letter on the key still works');
  assert.equal(keyName({ code: 'ArrowUp', key: 'ArrowUp' }), 'ArrowUp');
  assert.equal(keyName({ code: 'KeyE', key: 'E' }), 'e');
  assert.equal(keyName({ code: 'KeyH', key: 'h' }), 'h');
});

test('platform save is authoritative and logged-in accounts ignore stale local data', () => {
  const local = { xp: 1000, levels: { 1: { stars: 3, best: 900 } } };
  localStorage.setItem('valetSave2', JSON.stringify(local));
  const account = { xp: 120, levels: { 1: { stars: 1, best: 240 } } };
  const loaded = loadFromPlatform(JSON.stringify(account), false);
  assert.deepEqual(loaded, { hasPlatformSave: true, migratedLegacySave: false });
  assert.equal(save.xp, 120);
  assert.equal(save.levels[1].best, 240);
  loadFromPlatform(null, false);
  assert.equal(save.xp, 0, 'a new account must not inherit another local save');
});

test('legacy local progress migrates only for a guest without platform data', () => {
  const migrated = loadFromPlatform(null, true);
  assert.deepEqual(migrated, { hasPlatformSave: false, migratedLegacySave: true });
  assert.equal(save.xp, 1000);
  assert.equal(save.levels[1].stars, 3);
});

test('bonus XP from a rewarded ad adds the run XP a second time', () => {
  const p0 = save.xp;
  const first = addXp(120);
  const bonus = addXp(first.gained);
  assert.equal(save.xp, p0 + 240);
  assert.equal(bonus.gained, 120);
});

test('shift coins reward service, star tiers, clean runs, perfect parking and one-time first clears', () => {
  assert.deepEqual(calculateCoinReward({ parked: 10, delivered: 10, stars: 3, crashes: 0, guestsLost: 0, keysLost: 0, perfects: 15, cleared: true, firstClear: true }), {
    parked: 40, handoffs: 60, stars: 45, clean: 15, perfect: 20, firstClear: 50, total: 230,
  });
  assert.equal(calculateCoinReward({ parked: 2, delivered: 1, stars: 1, crashes: 1 }).total, 24, 'partial runs earn service coins but no clean-shift bonus');
  assert.equal(calculateCoinReward({ parked: 10, stars: 3, cleared: false, firstClear: true }).firstClear, 0, 'a first-clear reward requires finishing the shift');
  assert.deepEqual(COMPANIONS.map((pet) => pet.price), [200, 700, 700, 1200, 2200]);
  assert.equal(new Set(COMPANIONS.map((pet) => pet.id)).size, COMPANIONS.length, 'every shop companion has a unique save id');
});

test('daily dates, first wins, replays, missed days and career margins', () => {
  const now = Date.UTC(2026,11,31,23,59,59,999);
  const plan = dailyPlan(now);
  assert.deepEqual(tomorrowPlan(now),dailyPlan(now+1));
  assert.equal(new Set(plan.bays).size,5);
  assert.notEqual(plan.bays[0],tomorrowPlan(now).bays[0]);
  loadFromPlatform(JSON.stringify({levels:{1:{stars:1,best:90}}}));
  assert.equal(save.career.nextShift,2);
  recordLevel(LEVELS[0],80,2,3);
  recordLevel(LEVELS[0],100,1,1);
  assert.equal(save.levels[1].bestMargin,3);
  assert.equal(save.levels[1].best,100);
  recordEndlessShift(11,50,0,{margin:-1});
  recordEndlessShift(11,90,0,{margin:-3});
  assert.equal(save.endless[11].bestMargin,-1);
  assert.equal(recordDaily(plan,plan.target-1,0).coins,0);
  assert.equal(recordDaily(plan,5,5).coins,0);
  assert.equal(recordDaily(plan,6,4).coins,25);
  assert.equal(recordDaily(plan,7,2).coins,0);
  assert.equal(recordDaily(plan,1,3).wonToday,true);
  assert.equal(save.daily[plan.date].bestMargin,5);
  assert.equal(recordDaily(dailyPlan(now+86400000*8),6,3).coins,25);
  assert.equal(save.coins,50);
  assert.equal(save.career.nextShift,2);
  const win = n => calculateCoinReward({parked:n,delivered:n,stars:1,cleared:true,firstClear:true,crashes:0,keysLost:0,guestsLost:0}).total;
  assert.ok(win(2)+10 < COMPANIONS[0].price && win(2)+win(3)+10 >= COMPANIONS[0].price);
});

test('coin wallet saves, rejects unaffordable / duplicate purchases and equips owned companions', () => {
  loadFromPlatform(JSON.stringify({ coins: 199, ownedCompanions: ['pip', 'unknown'], equippedCompanion: 'pip' }), false);
  assert.equal(save.coins, 199);
  assert.deepEqual(save.ownedCompanions, ['pip'], 'unknown saved catalog ids are discarded');
  assert.equal(equippedCompanion().id, 'pip');
  assert.equal(purchaseCompanion('scout').reason, 'funds');
  assert.equal(save.coins, 199, 'an unsuccessful purchase never charges the wallet');
  addCoins(1);
  assert.equal(purchaseCompanion('scout').ok, true);
  assert.equal(save.coins, 0);
  assert.equal(purchaseCompanion('scout').reason, 'owned');
  assert.equal(equipCompanion('scout'), true);
  assert.equal(equippedCompanion().id, 'scout');
  assert.equal(equipCompanion('orbit'), false, 'unowned companions cannot be equipped');
  loadFromPlatform(JSON.stringify(save), false);
  assert.equal(save.coins, 0);
  assert.deepEqual(save.ownedCompanions, ['pip', 'scout']);
  assert.equal(equippedCompanion().id, 'scout');
});

/* ---------- the AI driver (autodrive.js): whole drives, simulated frame by frame ---------- */
// The default lot: props plus a parked car in every bay except the one the car is working with.
const lotProps = () => {
  const o = [];
  for (const z of [-2.3, 4.2]) for (const x of [-13.55, 13.55]) o.push({ x, z, r: 1.15, halfX: 0.8, halfZ: 0.8 });
  for (let z = -7; z <= -3.8; z += 1.6) for (const x of [-12.3, 12.3]) o.push({ x, z, r: 0.26 });
  return o;
};
// How far the car's two body circles (r 0.7) sink into parked cars or props at this moment.
function overlap(c, others, props) {
  let worst = 0;
  for (const off of [-0.7, 0.7]) {
    const px = c.x + Math.sin(c.yaw) * off, pz = c.z + Math.cos(c.yaw) * off;
    for (const [x, z] of others) {
      const qx = Math.max(x - PARKED_HALF.x, Math.min(px, x + PARKED_HALF.x)), qz = Math.max(z - PARKED_HALF.z, Math.min(pz, z + PARKED_HALF.z));
      worst = Math.max(worst, 0.7 - Math.hypot(px - qx, pz - qz));
    }
    for (const o of props) {
      const qx = Math.max(o.x - (o.halfX ?? 0), Math.min(px, o.x + (o.halfX ?? 0))), qz = Math.max(o.z - (o.halfZ ?? 0), Math.min(pz, o.z + (o.halfZ ?? 0)));
      worst = Math.max(worst, 0.7 + (o.halfX === undefined ? o.r : 0) - Math.hypot(px - qx, pz - qz));
    }
  }
  return worst;
}
function simulate(start, route, skip, options = {}) {
  const props = lotProps(), others = SLOT_POSITIONS.filter((_, i) => i !== skip);
  const obstacles = [...props, ...others.map(([x, z]) => ({ x, z, r: 1.0, ...(options.box ? { halfX: PARKED_HALF.x, halfZ: PARKED_HALF.z } : {}) }))];
  const car = { x: start.x, z: start.z, yaw: start.yaw, vx: 0, vz: 0, speed: 0 };
  const plan = buildPlan(car, routeAround(car, route, obstacles), { clear: clearanceFn(obstacles), flow: options.flow });
  let t = 0, worst = 0, state = 'driving';
  while (t < 40 && state !== 'done') { state = stepDrive(car, plan, 1 / 60, { maxSpeed: 4.4 }); t += 1 / 60; worst = Math.max(worst, overlap(car, others, props)); }
  return { car, done: state === 'done', t, worst };
}
const P = Math.PI;

test('the AI finishes every drive into a bay, nose-in and reversing in, without touching a parked car', () => {
  SLOT_POSITIONS.forEach(([x, z], i) => {
    for (const yaw of [P, 0]) {
      const route = parkRoute({ x, z }, yaw), end = route[route.length - 1];
      const r = simulate({ x: DROPOFF.x, z: DROPOFF.z, yaw: P / 2 }, route, i);
      assert.ok(r.done, `bay ${i + 1} (yaw ${yaw}) finishes`);
      assert.ok(Math.hypot(r.car.x - end.x, r.car.z - end.z) < 0.3, `bay ${i + 1} (yaw ${yaw}) stops in the bay`);
      assert.ok(Math.abs(angleDifference(r.car.yaw, yaw)) < 0.45, `bay ${i + 1} (yaw ${yaw}) ends lined up with the bay`);
      assert.ok(r.worst < 0.05, `bay ${i + 1} (yaw ${yaw}) clips something by ${r.worst.toFixed(2)}`);
    }
  });
});

test('the AI backs out of a bay and rolls into the pick-up ring facing the right way', () => {
  SLOT_POSITIONS.forEach(([x, z], i) => {
    for (const yaw of [P, 0]) {
      const r = simulate({ x, z, yaw }, deliverRoute({ x, z }, yaw), i);
      assert.ok(r.done, `bay ${i + 1} (yaw ${yaw}) finishes`);
      assert.ok(Math.hypot(r.car.x - HANDOFF.x, r.car.z - HANDOFF.z) < 0.3, `bay ${i + 1} (yaw ${yaw}) stops in the ring`);
      assert.ok(r.worst < 0.05, `bay ${i + 1} (yaw ${yaw}) clips something by ${r.worst.toFixed(2)}`);
    }
  });
});

test('a car arriving from the left stops on the drop-off ring; the AI never runs off the end of its route', () => {
  const r = simulate({ x: -16.3, z: DROPOFF.z, yaw: P / 2 }, [{ x: DROPOFF.x, z: DROPOFF.z }], -1);
  assert.ok(r.done && Math.hypot(r.car.x - DROPOFF.x, r.car.z - DROPOFF.z) < 0.3);
  const stray = simulate({ x: 0, z: 5, yaw: P / 2 }, [{ x: 4, z: 5 }, { x: 4, z: 8 }], -1);   // a path that ends away from where the nose points
  assert.ok(stray.done, 'it still ends the route');
});

test('cars leaving the lot go round props (the back lane runs into a planter) and drive off the right edge', () => {
  SLOT_POSITIONS.forEach(([x, z], i) => {
    const lane = z < 0 ? -1.72 : 7.6, zr = Math.min(lane, z + 4.4);
    const nodes = [{ x, z: zr, rev: true }, { x: x - Math.max(0.9, Math.min(2.2, x + 11)), z: zr, rev: true }];
    if (zr < lane - 0.3) nodes.push({ x: x + 3, z: lane });
    nodes.push({ x: 17, z: lane });
    const r = simulate({ x, z, yaw: P }, nodes, i, { flow: true, box: true });
    assert.ok(r.done && r.car.x > 14, `bay ${i + 1} leaves`);
    assert.ok(r.worst < 0.05, `bay ${i + 1} clips something by ${r.worst.toFixed(2)}`);
  });
});

test('the AI brakes for something in its way and never drives through it', () => {
  const car = { x: 0, z: 5, yaw: P / 2, vx: 0, vz: 0, speed: 0 };
  const plan = buildPlan(car, [{ x: 12, z: 5 }], {});
  let stoppedAt = null;
  for (let t = 0; t < 600; t++) {
    const state = stepDrive(car, plan, 1 / 60, { maxSpeed: 4.4, blocked: (x) => x > 6 });   // a wall at x = 6
    if (state === 'blocked' && plan.v < 0.01) { stoppedAt = car.x; break; }
  }
  assert.ok(stoppedAt !== null && stoppedAt < 6, 'it stops short of the wall');
});

test('the AI crawls past a person standing in its way instead of getting stuck, but still waits for another car', () => {
  const run = (options) => {
    const car = { x: 0, z: 5, yaw: P / 2, vx: 0, vz: 0, speed: 0 };
    const plan = buildPlan(car, [{ x: 12, z: 5 }], {});
    let state = 'driving', t = 0, slowest = Infinity;
    while (state !== 'done' && t < 20) { state = stepDrive(car, plan, 1 / 60, { maxSpeed: 4.4, ...options }); t += 1 / 60; if (car.x > 5.5 && car.x < 8) slowest = Math.min(slowest, plan.v); }
    return { done: state === 'done', t, slowest };
  };
  const crowd = run({ slow: (x) => x > 5 && x < 8 });             // a valet standing beside the aisle
  assert.ok(crowd.done, 'it gets through');
  assert.ok(crowd.slowest > 0.3, 'and never stops dead for a person');
  const wall = run({ blocked: (x) => x > 8 });                    // another car parked across the lane
  assert.ok(!wall.done, 'a car in the way still stops it');
});

test('a replayed shift pays only newly earned star coins, and bad numbers never leak NaN', () => {
  assert.equal(calculateCoinReward({ parked: 5, stars: 3, prevStars: 0 }).stars, 45);
  assert.equal(calculateCoinReward({ parked: 5, stars: 3, prevStars: 3 }).stars, 0, 'same stars again pays no star coins');
  assert.equal(calculateCoinReward({ parked: 5, stars: 3, prevStars: 1 }).stars, 35);
  const bad = calculateCoinReward({ parked: NaN, delivered: 'x', stars: undefined, perfects: Infinity });
  assert.ok(Number.isFinite(bad.total) && bad.total >= 0);
});

test('every companion has a sound and voice lines for each game event', () => {
  for (const pet of COMPANIONS) {
    assert.ok(pet.sfx, `${pet.id} needs a sound`);
    for (const ev of ['perfect', 'bump', 'hand', 'rival', 'combo', 'win', 'lose', 'pet', 'idle']) assert.ok(Array.isArray(pet.voice && pet.voice[ev]) && pet.voice[ev].length, `${pet.id} needs ${ev} lines`);
  }
});

test('companion bond is kept per owned companion, sanitised on load, and unlocks perks by tier', () => {
  loadFromPlatform(JSON.stringify({ coins: 0, ownedCompanions: ['scout'], equippedCompanion: 'scout', petBond: { scout: 4, pip: 9, ghost: 3, miso: 'x' } }), false);
  assert.deepEqual(save.petBond, { scout: 4 }, 'bond survives only for owned companions');
  assert.deepEqual(addBond('scout', 1), { before: 4, after: 5 });
  assert.equal(addBond('pip', 1), null, 'no bond with a companion you do not own');
  assert.deepEqual([0, 4, 5, 14, 15, 30].map(bondTier), [0, 0, 1, 1, 2, 3]);
});

console.log(`\n${n} checks passed`);
