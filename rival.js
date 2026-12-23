import { rivalLine } from './club.js';
// The rival valet: an AI opponent that races you for the same cars. Split out of shifts.js; it only reads and writes the shared `rush` / `cars` state.
import { track } from './analytics.js';
import { buildPlan, clearanceFn, DRIVER, routeAround } from './autodrive.js';
import { HANDOFF, HANDOFF_YAW, PARKED_HALF, PLAYER_RUN_SPEED, RIVAL_RUN_SPEED, reduceMotion } from './config.js';
import { prioritySeconds, roundRule } from './replay.js';
import { autoEnterDistance, autoEnterTime, doorDistance, carPathHitsCircle, circleVsParkingBox, bodyOffsets, CAR_BODY_RADIUS } from './collision.js';
import { driveRival, footDetour, newNav } from './rivalnav.js';
import { audio, bubble, parkYaw, popScore, worldToScreen } from './core.js';
import { ringBurst } from './fx.js';
import { activePet, companionReact, otherPeople, poof, pushFromObstacles, pushFromPeople, spawnFigure, walkTo } from './people.js';
import { approachPoint, deliverRoute, parkRoute } from './routes.js';
import { MIN_STAY, cars, G, rush, slots, tutorial } from './state.js';
import { setCarFrontSteer } from './car-visuals.js';

import { boardCar, clearMark, endCall, handoffSpots, rline, guestDelay } from './shifts.js';
import { updateRushHUD } from './hud.js';

/* ---------- the rival valet: an AI opponent racing you for the same cars ---------- */
// He takes keys at the drop-off and hands cars over at the pick-up, exactly like you. Whoever reaches a car first gets it.
// Every park and every return counts one point; when the shift ends, more points than the rival means you win.
const RIVAL_HOME = { x: -6.2, z: 7.5 };
const RIVAL_LINES = ['Got the keys!', 'My turn!', 'On my way!'];
// His cruise speed is rv.drive x this. The shared driver brakes for bends, reverses and creeps into bays like a person would,
// so a trip takes ~2 s longer than the old fixed-speed slide; raise this to make him quicker, lower it to ease him off.
const RIVAL_PACE = 1.45;
// How the rival drives: quicker off the line, later on the brakes, braver in bends, less creeping into bays.
// Turn rate is raised a little so he can actually hold the faster corner speed without drifting wide.
// Speedy almost all the time: hard on the throttle and brakes, quick hands on the wheel, fast through bends,
// and he only eases off in the last metre before a stop. He still stops dead for another car (an emergency).
const RIVAL_DRIVER = {
  ...DRIVER,
  accel: 11, revAccel: 8, brake: 14, brakeUse: 0.9,   // punchy off the line, brakes late and hard
  latAccel: 9, curveMin: 1.8,                         // fast through bends, never crawls round a corner
  turnRate: 2.2, steerRate: 9, rollSpeed: 1.0,        // quick hands, so he can hold that corner speed
  alignSlow: 0.35, alignMin: 1.6,                     // barely slows while straightening up
  revSpeed: 5, gearPause: 0.03,                       // reverses briskly, near-instant gear changes
  creepBase: 1.2, creepRate: 2.6,                     // full speed until about 1.5 m from the bay / ring
  crawl: 1.6,                                         // eases past people, but briskly
};

// Everything solid he has to steer round: level props, closed bays and every other car.
function obstaclesFor(car) {
  return [
    ...G.colliders.filter((o) => !o.disabled),
    ...slots.filter((s) => s.closed).map((s) => ({ x: s.x, z: s.z, r: Math.hypot(PARKED_HALF.x, PARKED_HALF.z) })),
    ...[...cars].filter((o) => o !== car).map((o) => ({ x: o.x, z: o.z, r: 1.0 })),
  ];
}

// A smooth, drivable plan from where the car is now through the route (see autodrive.js).
function planDrive(car, route) {
  const obstacles = obstaclesFor(car);
  return buildPlan(car, routeAround(car, route, obstacles), { clear: clearanceFn(obstacles) });
}

export function newRival(lv) {
  const d = lv.diff;
  return {
    fig: spawnFigure('rival', RIVAL_HOME.x, RIVAL_HOME.z, 0),
    x: RIVAL_HOME.x, z: RIVAL_HOME.z, state: 'idle',   // idle | walk | drive
    think: 0.6, stun: 0, target: null, path: [], recheck: 0.4,
    walk: RIVAL_RUN_SPEED * (rush.club?.name === 'Max' ? 1.06 : 1),                             // keep AI pace fixed when the player's run speed is tuned
    drive: (3.0 + d * 0.15) * (rush.club?.name === 'Ace' ? 1.04 : 1),                             // driving speed (you top out at 4.4)
    react: Math.max(0.35, 1.6 - d * 0.12),             // seconds he takes to notice a new job
    parked: 0, delivered: 0,
  };
}

const rivalAvail = (t) => (t.kind === 'park' ? rush.waiting === t.car && t.car.waiting : rush.calls.includes(t.call) && t.call.state === 'waiting');

function recoverFootRoute(rv, job) {
  const people = otherPeople(rv.fig);
  const path = footDetour(rv, job.car, (x,z) =>
    pushFromObstacles({x,z}, 0.3) ||
    people.some(p => Math.hypot(p.x-x,p.z-z) < p.r + 0.3));
  return path ?? rivalFootRoute(rv, job);
}

function rivalFootRoute(rv, job) {
  const car = job.car;
  const target = approachPoint(job.kind, car);
  const obstacles = [
    ...G.colliders.filter((o) => !o.disabled),
    ...slots.filter((s) => s.closed && !s.car).map((s) => ({ x: s.x, z: s.z, r: 1.5 })),
    ...[...cars].filter((other) => other !== car).map((other) => ({ x: other.x, z: other.z, r: 1.55 })),
    // Keep the route around the target's center too; omitting it lets a straight path cut through the car.
    { x: car.x, z: car.z, r: 0.65 },
    ...otherPeople(rv.fig).filter((p) => p.fig?.role === 'valet' || p.fig?.role === 'rival').map((p) => ({ x: p.x, z: p.z, r: p.r + 0.2 })),
  ];
  // The nearest side of a car can be sealed by a neighbouring parked car. Try several
  // clear hand-off spots around the target instead of repeatedly routing into one blocked point.
  const candidates = [{ x: target.x, z: target.z }];

  for (const radius of [1.25, 1.55, 1.85]) {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const x = car.x + Math.cos(angle) * radius;
      const z = car.z + Math.sin(angle) * radius;
      if (doorDistance(car,x,z) < autoEnterDistance) candidates.push({ x, z });
    }
  }
  let goal = null, nearest = Infinity;
  for (const candidate of candidates) {
    if (doorDistance(car, candidate.x, candidate.z) >= autoEnterDistance) continue;
    const probe = { x: candidate.x, z: candidate.z };
    if (pushFromObstacles(probe, 0.3) || Math.hypot(probe.x - candidate.x, probe.z - candidate.z) > 0.025) continue;
    if (pushFromPeople(probe, 0.3, rv.fig)) continue;
    const distance = Math.hypot(candidate.x - rv.x, candidate.z - rv.z);
    if (distance < nearest) { goal = { x: candidate.x, z: candidate.z }; nearest = distance; }
  }
  if (goal) return routeAround(rv, [goal], obstacles).map((p) => [p.x, p.z]);
  // Keep the original target as a last resort; the movement loop will retry from its new position.
  return routeAround(rv, [target], obstacles).map((p) => [p.x, p.z]);
}

// Picks the job he can win: the shortest trip, with extra weight for urgent jobs and a small correction
// toward whichever task type he has completed less often, so he doesn't spend the whole shift on returns.
function rivalPickJob(rv) {
  const jobs = [];
  if (rush.waiting && rush.waiting.waiting) jobs.push({ kind: 'park', car: rush.waiting, urgent: rush.waiting.waitLeft < 8 });
  for (const call of rush.calls) if (call.state === 'waiting') jobs.push({ kind: 'deliver', car: call.car, call, urgent: call.left < call.total * 0.4 });
  const pl = rush.pl && rush.pl.mode === 'foot' ? rush.pl : null;   // if you are driving, you are busy
  let best = null, bs = Infinity;
  for (const t of jobs) {
    const a = approachPoint(t.kind, t.car);
    const mine = Math.hypot(a.x - rv.x, a.z - rv.z) / rv.walk;
    const completedGap = (rv.delivered || 0) - (rv.parked || 0);
    const balanceGap = t.kind === 'deliver' ? completedGap : -completedGap;
    const balancePenalty = Math.max(-2.4, Math.min(2.4, balanceGap * 0.8));
    // Commit to a visible route unless there is a substantially better job.
    const preference = prioritySeconds(t, rush.series, rush.lv.id)
      + (rush.club?.name === 'Sofia' && t.kind === 'deliver' ? 0.95 : 0)
      + (rush.club?.name === 'Rocky' && t.kind === 'park' ? 0.95 : 0);
    let s = mine + balancePenalty - (t.urgent ? 1.2 : 0) - preference;
    if (rv.target?.car === t.car) s -= 0.8;
    if (pl) {
      const yours = Math.hypot(a.x - pl.x, a.z - pl.z) / PLAYER_RUN_SPEED;
      if (yours < mine * 0.7) s += 4;                // you would get there first: go for something else
    }
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}

export function updateRival(dt) {
  const rv = rush.rival;
  if (!rv || tutorial.on || rv.state === 'drive') return;
  if (rv.fig.fright?.time > 0) {
    rv.enterT = 0;
    rv.stuckT = 0;
    return;
  }
  if (rv.stun > 0) { rv.stun -= dt; rv.fig.anim = 'idle'; return; }
  if (rv.state === 'idle') {
    rv.fig.anim = 'idle';
    rv.think -= dt;
    if (rv.think > 0) return;
    const best = rivalPickJob(rv);
    if (!best) { rv.think = 0.2; return; }
    rv.enterT = 0;
    rv.target = best;
    rush.hudT = 0;
    track('rival_job', { job: best.kind });
    rv.path = rivalFootRoute(rv, best);
    rv.state = 'walk';
    rv.recheck = 0.4;
    rv.stuckT = 0;
  }
  const t = rv.target;
  if (!t || !rivalAvail(t)) {                       // you got there first (or the guest left): look for something else
    rv.target = null; rv.state = 'idle'; rv.think = rv.react * 0.3; rv.fig.anim = 'idle';
    return;
  }
  // Every so often he re-evaluates: if you are about to beat him to this car, he switches to a better one.
  rv.recheck -= dt;
  if (rv.recheck <= 0) {
    rv.recheck = 0.4;
    const better = rivalPickJob(rv);
    if (better && better !== t && better.car !== t.car) {
      rv.target = better;
      rush.hudT = 0;
      rv.enterT = 0;
      track('rival_switch', { job: better.kind });
      rv.path = rivalFootRoute(rv, better);
      rv.stuckT = 0;
      return;
    }
  }
  const p = rv.path[0];
  const oldX = rv.x, oldZ = rv.z;
  if (p) {
    const dx = p[0] - rv.x, dz = p[1] - rv.z, d = Math.hypot(dx, dz), step = rv.walk * dt;
    if (d <= step) { rv.x = p[0]; rv.z = p[1]; rv.path.shift(); }
    else { rv.x += dx / d * step; rv.z += dz / d * step; rv.fig.yaw = Math.atan2(dx, dz); }
  }
  pushFromObstacles(rv, 0.3);          // the rival never walks through parked cars, props or other people either
  if (pushFromPeople(rv, 0.3, rv.fig)) {
    pushFromObstacles(rv, 0.3);
    rv.recheck = Math.min(rv.recheck, 0.15);
  }
  if (doorDistance(t.car, rv.x, rv.z) < autoEnterDistance) {
    rv.enterT += dt;
    rv.fig.root.position.set(rv.x, 0.02, rv.z);
    rv.fig.anim = 'idle';
    if (rv.enterT > autoEnterTime) rivalTake(t);
    return;
  }
  rv.enterT = 0;
  const moved = Math.hypot(rv.x - oldX, rv.z - oldZ);
  // Sliding or jittering against a bumper can look like movement, even
  // when the runner never gets closer to the next bend.
  const remaining = p ? Math.hypot(p[0]-rv.x,p[1]-rv.z) : Infinity;
  if (p && (rv.waypoint !== p || remaining < rv.bestRemaining - 0.09)) {
    rv.waypoint = p;
    rv.bestRemaining = remaining;
    rv.stuckT = 0;
  } else rv.stuckT += dt;
  if (rv.stuckT > 0.35 || (p && !rv.path.length)) {
    rv.path = recoverFootRoute(rv, t);
    rv.stuckT = 0;
    rv.waypoint = null;
  }
  rv.fig.root.position.set(rv.x, 0.02, rv.z);
  rv.fig.anim = moved > 0.02 ? 'run' : 'idle';

}

// He reached the car first: he hops in and drives it along a fixed route.
function rivalTake(t) {
  const rv = rush.rival, car = t.car, s = car.slot;
  if (rush.route === car) rush.route = null;
  if (rv.fig) { poof(rv.fig); rv.fig = null; }
  rv.state = 'drive';
  rv.car = car;
  rush.hudT = 0;
  track('rival_claim', { job:t.kind });
  rv.target = null;
  clearMark(car);
  if (t.kind === 'park') {
    rush.waiting = null;
    car.waiting = false;
    // Arrival logic still checks lane clearance while the rival is driving.
    rush.spawnIn = rush.exhibition || rush.shiftNo <= 3 ? 2.5 : 4 + rush.lv.gap * 2;
    car.vipActive = false;
    const route = parkRoute(s, parkYaw(s));
    const goal = { x: s.x, z: s.z, yaw: parkYaw(s), tol: 0.5, yawTol: 0.4 };
    car.rivalDrive = { kind: 'park', goal, plan: planDrive(car, route), nav: newNav(), speed: rv.drive * RIVAL_PACE, age: 0, blockedHornCd: 0 };
  } else {
    t.call.state = 'rival';
    t.call.slot = s;
    const route = deliverRoute(s, car.yaw);
    const goal = { x: HANDOFF.x, z: HANDOFF.z, yaw: HANDOFF_YAW, tol: 0.6, yawTol: 0.8 };
    car.rivalDrive = { kind: 'deliver', call: t.call, goal, plan: planDrive(car, route), nav: newNav(), speed: rv.drive * RIVAL_PACE, age: 0, blockedHornCd: 0 };
    if (s) s.car = null;
    car.slot = null;
    car.parked = false;
    car.snap = null;
  }
  if (rush.club) rivalLine('claim',car);
  else bubble(rline(RIVAL_LINES), car.x, car.z, 2.4);
  companionReact(activePet(), 'rival');
}

function playerBlocksRival(car) {
  const playerCar = G.activeCar && G.activeCar !== car ? G.activeCar : null;
  const valet = rush.pl;
  const playerFigure = valet?.mode === 'foot' ? (valet.fig || valet) : null;
  const blockers = [
    playerCar && { x: playerCar.x, z: playerCar.z, radius: 4.5 },
    playerFigure && { x: playerFigure.x, z: playerFigure.z, radius: 2.4 },
  ].filter(Boolean);
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  return blockers.some((p) => {
    const dx = p.x - car.x, dz = p.z - car.z;
    const distance = Math.hypot(dx, dz);
    return distance < p.radius && (distance < 0.01 || (dx * fx + dz * fz) / distance > 0.2);
  });
}

export function stepRivalCar(c, dt) {
  const rd = c.rivalDrive;
  rd.blockedHornCd = Math.max(0, (rd.blockedHornCd || 0) - dt);
  rd.age += dt;
  // Level props and closed bays are solid; every other car is something to drive round (see rivalnav.js).
  const props = [...G.colliders.filter((o) => !o.disabled), ...slots.filter((s) => s.closed).map((s) => ({ x: s.x, z: s.z, r: Math.hypot(PARKED_HALF.x, PARKED_HALF.z) }))];
  const player = G.activeCar !== c ? G.activeCar : null;
  const world = { props, player, cars: [...cars].filter((o) => o !== c) };
  const people = otherPeople(null).filter((p) => p.fig?.role === 'valet' || p.fig?.role === 'rival');
  const nearPerson = (x, z, yaw) => carPathHitsCircle(c, x, z, yaw, people, 0.02);
  const yawBefore = c.yaw;
  const state = driveRival(c, rd, rd.nav, world, dt, { goal: rd.goal, maxSpeed: rd.speed, driver: RIVAL_DRIVER, slow: nearPerson, fx: !reduceMotion });
  if ((state === 'blocked' || rd.nav.stallT > 0.45) && rd.blockedHornCd <= 0 && playerBlocksRival(c)) {
    audio.play('honk', 0, 'beep');
    rd.blockedHornCd = 4;
  }
  c.root.position.set(c.x, 0.045, c.z);
  c.root.rotation.y = c.yaw;
  const turnRate = Math.atan2(Math.sin(c.yaw - yawBefore), Math.cos(c.yaw - yawBefore)) / Math.max(dt, 0.001);
  setCarFrontSteer(c, turnRate * 0.22);
  if (state === 'done' || rd.age > 45) {
    // A parking snap makes the whole bay solid, including during timeout recovery.
    if (player && rd.kind === 'park' && c.slot && bodyOffsets(player).some(d =>
      circleVsParkingBox(player.x + Math.sin(player.yaw)*d, player.z + Math.cos(player.yaw)*d,
        CAR_BODY_RADIUS, c.slot, PARKED_HALF.x, c.secret ? c.secret.length/2 : PARKED_HALF.z))) return;
    const reached = state === 'done' && Math.hypot(c.x-rd.goal.x,c.z-rd.goal.z) <= 1.9;
    finishRivalCar(c, reached);
  }
}

function rivalExit(x, z) {
  const rv = rush.rival;
  rv.x = x; rv.z = z;
  rv.fig = spawnFigure('rival', x, z, 0);
  rv.state = 'idle';
  rv.car = null;
  rv.think = rv.react;
  return rv.fig;
}

function finishRivalCar(c, reached) {
  const rv = rush.rival, rd = c.rivalDrive;
  c.rivalDrive = null;
  if (reached) audio.play('rival');
  track(reached ? 'rival_score' : 'rival_recovery', { job:rd.kind });
  const points = roundRule(rush.series)[rd.kind];
  c.speed = 0; c.vx = 0; c.vz = 0;
  if (rd.kind === 'park') {
    const bay = c.slot;
    c.snap = { x0: c.x, z0: c.z, y0: c.yaw, t: 0 };
    c.parked = true;
    c.stayLeft = MIN_STAY;
    c.tagTimer = 0;
    c.tag.visible = false;
    c.leaveIn = guestDelay();
    c.bump = 0.25;
    bay.car = c;
    if (reached) rv.parked++;
    if (!G.activeCar) ringBurst(bay.x, bay.z, 0xff8a8a);
    const s = worldToScreen(bay.x, bay.z, 1.2);
    popScore(reached ? 'RIVAL PARK +' + points : 'RECOVERY · NO POINT', s.x, s.y, '#ff8a8a');
    rivalExit(bay.x + 1.4, bay.z < 0 ? -2.05 : 3.55);
  } else {
    const call = rd.call;
    c.handoffT = 1.2;                                // waits for the guest, then clears the curb by the front exit lane
    const spots = handoffSpots(c, call.guest);
    boardCar(call.guest, spots.guest);
    if (call.dog) { call.dog.noCollide = true; walkTo(call.dog, [[spots.guest.x, spots.guest.z + 0.5]], 3.8, (f) => poof(f)); }
    if (rush.doorman) { rush.doorman.anim = 'wave'; rush.doorT = 1.3; }
    endCall(call);
    if (reached) rv.delivered++;
    if (!G.activeCar) ringBurst(HANDOFF.x, HANDOFF.z, 0xff8a8a);
    const s = worldToScreen(c.x, c.z, 1.4);
    popScore(reached ? 'RIVAL RETURN +' + points : 'RECOVERY · NO POINT', s.x, s.y, '#ff8a8a');
    c.exitIgnoreFigure = rivalExit(spots.valet.x, spots.valet.z);
  }
  updateRushHUD();
}
