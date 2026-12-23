// Tight-space brain for the rival. Pure maths (no scene, no DOM), so it can be simulated in node.
//   planEscape: a small hybrid A* over (x, z, heading) that mixes forward and reverse arcs, using the real vehicle collision profile.
//   driveRival: follows the current plan, watches for lack of progress, replans, and as a last resort eases through moving traffic.
import { stepDrive } from './autodrive.js';
import { autoEnterDistance, doorDistance, carBodiesOverlapAt, carPathHitsCircle, bodyOffsets, CAR_BODY_RADIUS, circleVsCollider } from './collision.js';
import { BOUNDS } from './config.js';

const STEP = 0.6;                       // length of one search move
const RADIUS = 1.7;                     // turning radius the search assumes (the car can do tighter when slow)
const CELL = 0.4, HEADINGS = 24;
const MAX_NODES = 900;                  // per attempt: keeps a replan to a few milliseconds
const MARGINS = [0.08, 0.0];            // try with breathing room first, then squeeze

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// How deep the car body at this pose sinks into anything solid (0 = clear).
function depthAt(x, z, yaw, world, margin, start) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let worst = 0;
  for (const off of bodyOffsets(start)) {
    const px = x + fx * off, pz = z + fz * off;
    for (const p of world.props) {
      if (p.disabled) continue;
      const hit = circleVsCollider(px, pz, CAR_BODY_RADIUS + margin, p);
      if (hit && hit.depth > worst) worst = hit.depth;
    }
    for (const o of world.cars) {
      const ox = Math.sin(o.yaw), oz = Math.cos(o.yaw);
      for (const oo of bodyOffsets(o)) {
        const d = CAR_BODY_RADIUS * 2 + margin - Math.hypot(px - o.x - ox * oo, pz - o.z - oz * oo);
        if (d > worst) worst = d;
      }
    }
  }
  return worst;
}

function push(heap, n) {
  let i = heap.push(n) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p].f <= n.f) break;
    heap[i] = heap[p]; i = p;
  }
  heap[i] = n;
}
function pop(heap) {
  const top = heap[0], last = heap.pop();
  if (heap.length) {
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
      if (heap[c].f >= last.f) break;
      heap[i] = heap[c]; i = c;
    }
    heap[i] = last;
  }
  return top;
}

// Recovery for a blocked runner. Search for any reachable boarding position,
// rather than repeatedly heading for the same door on the wrong side of a car.
export function footDetour(start, car, blocked) {
  const step = 0.22; // smaller than the gap between a parked box and boarding range
  const heap = [{ x:start.x, z:start.z, i:0, j:0, cost:0, f:0, parent:null }];
  const seen = new Map([[0,0]]);
  for (let count=0; heap.length && count<3000; count++) {
    const node = pop(heap);
    if (node.cost > seen.get(node.i*512+node.j)) continue;
    if (doorDistance(car,node.x,node.z) < autoEnterDistance) {
      const path = [];
      let lastDir;
      for (let n=node; n.parent; n=n.parent) {
        // Keep bends and the destination, skipping straight intermediate steps.
        if (n.dir !== lastDir) path.push([n.x,n.z]);
        lastDir = n.dir;
      }
      return path.reverse();
    }
    for (let di=-1;di<=1;di++) for (let dj=-1;dj<=1;dj++) {
      if (!di && !dj) continue;
      const i=node.i+di, j=node.j+dj, key=i*512+j;
      const cost=node.cost+step*(di && dj ? Math.SQRT2 : 1);
      if (cost >= (seen.get(key) ?? Infinity)) continue;
      const x=start.x+i*step, z=start.z+j*step;
      if (x<BOUNDS.minX || x>BOUNDS.maxX || z<BOUNDS.minZ || z>BOUNDS.maxZ) continue;
      if (blocked(x,z) || blocked((x+node.x)/2,(z+node.z)/2)) continue;
      seen.set(key,cost);
      push(heap,{x,z,i,j,cost,dir:di*3+dj,parent:node,f:cost+1.25*doorDistance(car,x,z)});
    }
  }
  return null;
}

// Walking distance to the goal round the solids (a cheap flood fill): it stops the search wasting time in dead ends.
function distanceField(goal, world) {
  const S = 0.5, W = Math.round((BOUNDS.maxX - BOUNDS.minX) / S) + 1, H = Math.round((BOUNDS.maxZ - BOUNDS.minZ) / S) + 1;
  const dist = new Float64Array(W * H).fill(Infinity);   // 64-bit: rounding in 32-bit made the flood fill revisit cells
  const cell = (x, z) => Math.round((z - BOUNDS.minZ) / S) * W + Math.round((x - BOUNDS.minX) / S);
  const solid = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = BOUNDS.minX + i * S, z = BOUNDS.minZ + j * S;
    solid[j * W + i] = world.props.some((p) => !p.disabled && circleVsCollider(x, z, 0.65, p))
      || world.cars.some((o) => bodyOffsets(o).some((k) => Math.hypot(x - o.x - Math.sin(o.yaw) * k, z - o.z - Math.cos(o.yaw) * k) < 1.25)) ? 1 : 0;
  }
  const heap = [], start = cell(goal.x, goal.z);
  dist[start] = 0; push(heap, { f: 0, c: start });
  while (heap.length) {
    const { f, c } = pop(heap);
    if (f > dist[c]) continue;
    const i = c % W, j = (c / W) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const a = i + di, b = j + dj;
      if ((!di && !dj) || a < 0 || b < 0 || a >= W || b >= H) continue;
      const n = b * W + a, d = f + (di && dj ? 0.707 : 0.5) * (solid[n] ? 4 : 1);   // solids are costly, not forbidden
      if (d < dist[n]) { dist[n] = d; push(heap, { f: d, c: n }); }
    }
  }
  return (x, z) => dist[cell(x, z)];
}

function search(start, goal, fullWorld, margin, field) {
  // Only the cars close to a pose can touch it, so the others are skipped (this is most of the speed).
  const buckets = new Map();
  const worldAt = (x, z) => {
    const k = (Math.round(x / 2) + 100) * 1000 + Math.round(z / 2);
    let w = buckets.get(k);
    if (!w) { const cx = Math.round(x / 2) * 2, cz = Math.round(z / 2) * 2; w = { props: fullWorld.props.filter((p) => Math.hypot(p.x - cx, p.z - cz) < 5), cars: fullWorld.cars.filter((o) => Math.hypot(o.x - cx, o.z - cz) < 5) }; buckets.set(k, w); }
    return w;
  };
  // If it already overlaps something, it may move as long as it does not sink any deeper (so it can always back out).
  const allow = depthAt(start.x, start.z, start.yaw, fullWorld, margin, start) + 0.001;
  const h = (x, z, yaw) => Math.max(field(x, z), Math.hypot(goal.x - x, goal.z - z)) + Math.abs(wrap(goal.yaw - yaw)) * 0.8;
  const key = (x, z, yaw) => `${Math.round(x / CELL)},${Math.round(z / CELL)},${((Math.round(yaw / (Math.PI * 2) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS}`;
  const first = { x: start.x, z: start.z, yaw: start.yaw, gear: 0, g: 0, f: h(start.x, start.z, start.yaw), parent: null };
  const heap = [first], seen = new Map([[key(start.x, start.z, start.yaw), 0]]);
  const dyaw = STEP / RADIUS;
  let near = null, nearH = h(start.x, start.z, start.yaw) - 1.2;   // fallback: the best partial move found
  for (let count = 0; heap.length && count < MAX_NODES; count++) {
    const n = pop(heap);
    if (n.parent && Math.hypot(goal.x - n.x, goal.z - n.z) < goal.tol && Math.abs(wrap(goal.yaw - n.yaw)) < goal.yawTol) return { found: n };
    const left = (n.f - n.g) / 2;              // the estimate to the goal (f = g + 2h)
    if (n.parent && left < nearH) { near = n; nearH = left; }
    for (const gear of [1, -1]) {
      for (const turn of [0, -1, 1]) {
        const yaw = wrap(n.yaw + turn * dyaw);
        const mid = n.yaw + turn * dyaw * 0.5;
        const x = n.x + Math.sin(mid) * STEP * gear, z = n.z + Math.cos(mid) * STEP * gear;
        if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) continue;
        // Reversing, turning and changing gear cost a little extra, so it prefers a clean forward line when one exists.
        const g = n.g + STEP * (gear < 0 ? 1.15 : 1) + (turn ? 0.05 : 0) + (n.gear && n.gear !== gear ? 0.9 : 0);
        const k = key(x, z, yaw);
        if (g >= (seen.get(k) ?? Infinity)) continue;
        const mx = (n.x + x) / 2, mz = (n.z + z) / 2;
        if (depthAt(x, z, yaw, worldAt(x, z), margin, start) > allow || depthAt(mx, mz, mid, worldAt(mx, mz), margin, start) > allow) continue;
        seen.set(k, g);
        push(heap, { x, z, yaw, gear, g, f: g + h(x, z, yaw) * 2, parent: n });
      }
    }
  }
  return { partial: near };
}

// Turns the search result into the same plan shape stepDrive() already follows (no re-smoothing: the arcs are already drivable).
function toPlan(end) {
  const nodes = [];
  for (let n = end; n; n = n.parent) nodes.push(n);
  nodes.reverse();
  const segs = [];
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1], b = nodes[i];
    let s = segs[segs.length - 1];
    if (!s || s.gear !== b.gear) { s = { gear: b.gear, pts: [{ x: a.x, z: a.z }], cum: [0] }; segs.push(s); }
    for (let k = 1; k <= 3; k++) {
      const p = { x: a.x + (b.x - a.x) * k / 3, z: a.z + (b.z - a.z) * k / 3 };
      const q = s.pts[s.pts.length - 1];
      s.cum.push(s.cum[s.cum.length - 1] + Math.hypot(p.x - q.x, p.z - q.z));
      s.pts.push(p);
    }
  }
  return { segs, si: 0, k: 0, v: 0, steer: 0, pause: 0, waitT: 0, flow: false, done: segs.length === 0 };
}

export function planEscape(car, goal, world) {
  const field = distanceField(goal, world);
  let fallback = null;
  for (const margin of MARGINS) {
    const { found, partial } = search(car, goal, world, margin, field);
    if (found) return toPlan(found);
    fallback = partial || fallback;
  }
  // No full route within the budget: drive the most promising first part, then plan again from there.
  return fallback ? { ...toPlan(fallback), partial: true } : null;
}

// Is something solid on the stretch of the PLAN just ahead? (Checking the path, not a straight line, so a curve is never a false alarm.)
function pathBlocked(car, plan, others, solids) {
  const seg = plan.segs[plan.si];
  if (!seg) return false;
  const reach = 0.5 + plan.v * 0.3;
  const from = plan.k;
  for (let i = from + 1; i < seg.pts.length && seg.cum[i] - seg.cum[from] <= reach; i += 2) {
    const p = seg.pts[i], q = seg.pts[i - 1];
    const yaw = Math.atan2((p.x - q.x) * seg.gear, (p.z - q.z) * seg.gear);
    for (const o of others) {
      // only count it if moving there brings the two cars closer (so pulling away from a touching car is allowed)
      if (carBodiesOverlapAt(p.x, p.z, yaw, o, o.x, o.z, o.yaw, 0.02, bodyOffsets(car))
        && Math.hypot(p.x - o.x, p.z - o.z) < Math.hypot(car.x - o.x, car.z - o.z)) return true;
    }
    if (carPathHitsCircle({ x: p.x, z: p.z, yaw, bodyOffsets:car.bodyOffsets }, p.x, p.z, yaw, solids, -0.02)) return true;
  }
  return false;
}

export function newNav() { return { stallT: 0, cool: 0, ghostT: 0, tries: 0 }; }

// One frame. nav = newNav(); drive = { plan }. world = { props, cars } where cars are all OTHER cars.
// options: goal { x, z, yaw, tol, yawTol }, plus anything stepDrive takes (maxSpeed, driver, slow, fx).
// Test the actual step, including the nose and tail during turns. If the
// player is already touching us, allow retreat without deepening contact.
function playerClearance(car, player, x, z, yaw) {
  let nearest = Infinity;
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const px = Math.sin(player.yaw), pz = Math.cos(player.yaw);
  for (const a of bodyOffsets(car)) for (const b of bodyOffsets(player)) {
    const dx = x + sx*a - player.x - px*b, dz = z + sz*a - player.z - pz*b;
    nearest = Math.min(nearest, dx*dx + dz*dz);
  }
  return nearest;
}

export function driveRival(car, drive, nav, world, dt, options) {
  const { goal, ...opts } = options;
  nav.cool = Math.max(0, nav.cool - dt);
  nav.ghostT = Math.max(0, nav.ghostT - dt);
  // Recovery may bypass background traffic, never the player.
  const player = world.player;
  const others = nav.ghostT > 0 ? (player ? [player] : []) : world.cars;
  if (player) {
    const floor = Math.min((2*CAR_BODY_RADIUS + .045)**2,
      playerClearance(car,player,car.x,car.z,car.yaw));
    opts.canMove = (x,z,yaw) => playerClearance(car,player,x,z,yaw) >= floor;
  }
  const blocked = () => pathBlocked(car, drive.plan, others, nav.ghostT > 0 ? [] : world.props);
  const x0 = car.x, z0 = car.z;
  const state = stepDrive(car, drive.plan, dt, { ...opts, blocked });
  if (state === 'done') {
    if (!drive.plan.partial) return state;
    const next = planEscape(car, goal, world);
    if (!next) return state;
    next.v = 0;
    drive.plan = next;
    return 'driving';
  }

  // Stall = hardly moving, whatever the reason (blocked, wedged, circling a point it cannot reach).
  const moved = Math.hypot(car.x - x0, car.z - z0) / Math.max(dt, 1e-4);
  nav.stallT = moved < 0.35 ? nav.stallT + dt : Math.max(0, nav.stallT - dt * 2);

  // Blocked ahead: look for another way at once. The timers live in `nav`, so a new plan does not reset them.
  if ((state === 'blocked' || nav.stallT > 0.3) && !nav.cool) {
    const plan = planEscape(car, goal, world);
    nav.cool = 0.45;
    nav.tries++;
    if (plan) { plan.v = Math.min(drive.plan.v, 1); drive.plan = plan; }
    else nav.ghostT = 1.2;                     // boxed in completely: squeeze through
  }
  if (nav.stallT > 0.9 || nav.tries > 6) { nav.ghostT = 1.4; nav.stallT = 0; nav.tries = 0; }
  return state;
}
