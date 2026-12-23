import * as THREE from 'three';
// Retire the old switch without touching progress or control preferences.
try { localStorage.removeItem('valetCamera'); localStorage.removeItem('valetArcadeZoom'); localStorage.removeItem('valetAdaptiveFollow'); } catch { /* storage unavailable */ }

// A steep perspective keeps the asphalt map-like while the sides of cars,
// kerbs and buildings retain depth. Steering never rotates the street grid.
export const overhead = new THREE.PerspectiveCamera(39, 1, 0.1, 130);
let focusX = null;
// Smooth the follow independently of Arcade's curb framing.
let followX = 0, followZ = 0, aimX = 0, aimZ = 0;
// The curb view is latched across the whole manoeuvre. No acceleration,
// heading, steering or UI animation feeds into the camera.
let curb = false, blend = 0, clearTime = 0, lead = 0, curbSide = 0, offset = 0;
const atCurb = p => p && p.z > 4.2 && Math.abs(p.x) > 5;
export function arcadeView(actor, aspect, dt, touch = false, goal = null, reduced = false, screenWidth = Infinity, stick = null) {
  const reset = !actor || focusX === null || (overhead.aspect < 1) !== (aspect < 1);
  const adaptive = touch && actor && !reduced;
  const near = atCurb(actor) ? actor : atCurb(goal) ? goal : null;
  if (reset || !adaptive) {
    curb = !!(adaptive && near);
    offset = curbSide = curb ? Math.sign(near.x) : 0;
    blend = Number(curb);
    clearTime = lead = 0;
  } else if (dt > 0) {
    if (near) {
      curbSide = Math.sign(near.x);
      curb = true;
      clearTime = 0;
    } else if (actor.z < 3 || Math.abs(actor.x) < 3.5) {
      clearTime += dt;
      if (clearTime > .55) curb = false;
    } else clearTime = 0;
    // Keep the active curb away from the thumb zone on short phones.
    // Limit lateral speed even if the objective swaps to the opposite side.
    const drift = (curb ? curbSide : 0) - offset;
    offset += THREE.MathUtils.clamp(drift*(1-Math.exp(-2.2*dt)),-dt,dt);
    const rate = curb ? 3.5 : 1.9;
    blend += (Number(curb) - blend) * (1 - Math.exp(-rate * dt));
    if (Math.abs(Number(curb)-blend) < .002) blend = Number(curb);
    // Bias narrow screens slightly toward the destination, easing across job changes.
    const desired = goal ? THREE.MathUtils.clamp((goal.x-actor.x)*.14,-1.4,1.4) : 0;
    lead += (desired-lead)*(1-Math.exp(-2.4*dt));
  }
  const x = actor?.x ?? 0;
  // Blend by shape rather than device or CSS breakpoints. Wide phones can
  // see more of the cars' sides while keeping both rows below the HUD.
  const { clamp, smoothstep } = THREE.MathUtils;
  const landscape = smoothstep(aspect, .85, 1.65);
  const wide = smoothstep(aspect, 1.65, 2.2);
  // Leave more room below the action by the curb. In open space ease in slightly.
  const clearance = touch ? smoothstep(aspect, .9, 1.65) : 0;
  const tilt = (64 - 3 * landscape - 5 * wide - 4 * clearance) * Math.PI / 180;
  overhead.rotation.x = -tilt;
  const width = Math.min(34.3, 16.8 + 23.34 * Math.max(0, aspect - .5));
  const ease = blend*blend*(3-2*blend);
  // Follow keeps cars larger at the curb. Trade the extra pullback for lateral room.
  const frame = adaptive ? clearance * (.012*ease - .024) : 0;
  const span = Math.max(19.45 - 1.65 * wide, width / aspect) * (1 + .085 * clearance + frame);
  const distance = span / (2 * Math.tan(overhead.fov * Math.PI / 360));
  const visibleWidth = span * aspect;
  const halfTravel = Math.max(0, (34.3 - visibleWidth) / 2);
  const target = clamp(x + lead*(1-landscape), -halfTravel, halfTravel);
  // Ignore browser bar resizes when following in portrait. Reset on rotation.
  if (reset) focusX = target;
  if (overhead.aspect !== aspect) {
    overhead.aspect = aspect;
    overhead.updateProjectionMatrix();
  }
  const delta = target - focusX;
  focusX += (delta - clamp(delta,-0.8,0.8)) * (1 - Math.exp(-5 * dt));
  const safe = visibleWidth * 0.33;
  focusX = clamp(clamp(focusX,x-safe,x+safe), -halfTravel, halfTravel);
  const centerZ = -.1 + 1.19 * landscape + .15 * wide + .84 * clearance + .48 * clearance * ease;
  const compact = clearance * (1-smoothstep(screenWidth,560,840));
  const bias = compact * offset * (offset < 0 ? 2.95 : 1.6);
  const baseX = focusX + bias;
  if (reset || reduced) followX = followZ = aimX = aimZ = 0;
  if (actor && !reduced && dt > 0) {
    const gain = .066 + .067 * landscape;
    let dx = clamp((x-baseX) * gain, -1.65, 1.65);
    const dz = clamp((actor.z-centerZ) * (.04 + .038 * landscape), -.42, .52);
    // Compute clearance against the neutral camera, never the last rendered
    // frame. Otherwise the car crossing the stick edge can cause oscillation.
    if (stick?.width && goal?.footprint && goal.x < 0) {
      const c = Math.abs(Math.cos(goal.yaw)), s = Math.abs(Math.sin(goal.yaw));
      const halfX = (goal.footprint.x*c + goal.footprint.z*s)*.5;
      const halfZ = (goal.footprint.x*s + goal.footprint.z*c)*.5;
      const front = goal.z + halfZ - centerZ - dz;
      const depth = distance - front*Math.cos(tilt);
      const pixels = screenWidth / visibleWidth * distance / depth;
      const bottom = screenWidth/(2*aspect) + front*Math.sin(tilt)*pixels;
      if (bottom > stick.top - 16) {
        const limit = goal.x-halfX-baseX - (stick.right+10-screenWidth*.5)/pixels;
        // Protect the player's position when the objective is far off screen.
        const room = Math.min(4.4, Math.max(0,visibleWidth*.36 - (x-baseX)));
        const weight = smoothstep(bottom,stick.top-16,stick.top+10);
        dx += (Math.min(dx,Math.max(-room,limit))-dx)*weight;
      }
    }
    const k = 1-Math.exp(-6*dt);
    aimX += (dx-aimX)*k;
    aimZ += (dz-aimZ)*k;
    followX += clamp((aimX-followX)*k,-3.2*dt,3.2*dt);
    followZ += (aimZ-followZ)*k;
  }
  overhead.position.set(baseX + followX, distance * Math.sin(tilt), centerZ + followZ + distance * Math.cos(tilt));
  overhead.updateMatrixWorld(true);
}
