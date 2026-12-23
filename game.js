import { bindTricks, renderClub } from './club.js';
// Entry point: boot sequence, the main update / render loop and quality scaling. The game logic lives in the other modules.
import { arcadeView } from './camera-framing.js';
import { debugEnabled, track, tickActive, diagnostics } from './analytics.js';
import * as THREE from 'three';
import { preload, seedCars, syncCarShadows } from './cars.js';
import { parkCar, start, updateClassic, updateHUD } from './classic.js';
import { DROPOFF, HANDOFF, LEVELS, reduceMotion } from './config.js';
import { addFx, audio, camera, canvas, clock, markAllSlots, renderer, scene, toast, ui, worldToScreen } from './core.js';
import { animateCars, updateFx } from './fx.js';
import { addControls, renderSoundButton, updateMobileControls } from './input.js';
import { addPauseUI, applyCosmetics, setTitleButtons, setTitleLoadError, showLevelSelect, showSceneLab, showTitle, refreshDaily, updateBestLine } from './menus.js';
import { figures, syncFigureShadows, updateFigures } from './people.js';
import * as platform from './platform.js';
import { load as loadSave, loadFromPlatform, save } from './progress.js';
import { offerShiftIntro, updateRushRings } from './shifts-world.js';
import { endRush, startRush, updateRush } from './shifts.js';
import { cars, G, routeTarget, rush, slots, tut, tutorial } from './state.js';
import { buildWorld, initLights } from './world.js';
import { isConstrainedMobile } from './device-profile.js';

const platformExpected = platform.shouldLoadSDK();
const platformReady = platform.initPlatform();
if (platformExpected) document.body.dataset.platform = 'crazygames';
const touchCapable = navigator.maxTouchPoints > 0
  || 'ontouchstart' in window
  || matchMedia('(any-pointer: coarse)').matches;
const constrainedMobile = isConstrainedMobile(renderer.getContext());
document.body.dataset.touch = String(touchCapable);
let saveReady = !platformExpected;
let assetsReady = false, controlsReady = false, firstFrame = false;
const lotMap = document.getElementById('lotMap');
const map = lotMap.getContext('2d');
// Keep hit areas fixed. Only fade the controls that cover a car or the valet.
const touchZones = touchCapable ? Array.from(document.querySelectorAll(
  '#mobileControls button, #walkStick, #steerControl, #tricks button, #tricks > span, #lotMap'
), el => ({el, rect:null, covered:false, faded:false})) : [];
let layoutDirty = true;
if (touchZones.length && window.ResizeObserver) {
  const observer = new ResizeObserver(() => { layoutDirty = true; });
  for (const zone of touchZones) observer.observe(zone.el);
}
const walkZone = touchZones.find(zone => zone.el.id === 'walkStick');
const projected = new THREE.Vector3();
function protectView(actor, goal, w, h) {
  const controls = document.getElementById('mobileControls');
  const layout = controls.dataset.state + controls.className + document.body.dataset.steer
    + document.getElementById('tricks').hidden + lotMap.hidden + document.getElementById('honkBtn').hidden;
  if (layoutDirty || layout !== lastLayout) {
    for (const zone of touchZones) zone.rect = zone.el.getBoundingClientRect();
    lastLayout = layout;
    layoutDirty = false;
  }
  for (const zone of touchZones) zone.covered = false;
  function cover(x,z,halfX,halfZ,height) {
    let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
    for (let i=0;i<8;i++) {
      projected.set(x+(i&1?halfX:-halfX),i&2?height:0,z+(i&4?halfZ:-halfZ)).project(camera);
      const px=(1+projected.x)*w*.5, py=(1-projected.y)*h*.5;
      left=Math.min(left,px); right=Math.max(right,px);
      top=Math.min(top,py); bottom=Math.max(bottom,py);
    }
    for (const zone of touchZones) {
      const r=zone.rect, pad=zone.faded?8:3;
      if (r.width && right+pad>r.left && left-pad<r.right && bottom+pad>r.top && top-pad<r.bottom)
        zone.covered=true;
    }
  }
  if (goal) cover(goal.x,goal.z,1.85,1.85,1);
  for (const f of figures) {
    if (f.poof !== null || (f.role !== 'rival' && f.role !== 'guest')) continue;
    const p = f.root.position;
    if (p.z > 0) cover(p.x,p.z,.48,.48,1.9);
  }
  if (!G.activeCar) cover(actor.x,actor.z,.5,.5,1.7);
  for (const car of cars) {
    if (!car.root.visible || car.root.parent !== scene) continue;
    const s=Math.abs(Math.sin(car.yaw)), c=Math.abs(Math.cos(car.yaw));
    const {x,y,z}=car.footprint;
    cover(car.x,car.z,(x*c+z*s)*.5,(z*c+x*s)*.5,Math.max(1.4,y));
  }
  for (const zone of touchZones) {
    if (zone.faded === zone.covered) continue;
    zone.faded=zone.covered;
    zone.el.classList.toggle('clear-view',zone.faded);
  }
}
let lastLayout = '';
let mapDelay = 0;
function drawMap(actor, goal, driving) {
  map.setTransform(9,0,0,9,160,104);
  map.clearRect(-18,-12,36,24);
  map.lineWidth = 0.24;
  map.strokeStyle = '#79949f';
  map.strokeRect(-15,-9,30,18);
  for (const bay of slots) {
    map.save();
    map.translate(bay.x,bay.z);
    map.rotate(-(bay.yaw || 0));
    map.strokeRect(-1.4,-2,2.8,4);
    map.restore();
  }
  for (const other of cars) {
    if (other === actor || !other.root.visible) continue;
    map.fillStyle = '#a4bac4';
    map.fillRect(other.x-0.7,other.z-0.7,1.4,1.4);
  }
  if (goal) {
    map.strokeStyle = actor.delivering ? '#69f1c0' : '#ffc044';
    map.lineWidth = 0.55;
    map.beginPath();
    map.arc(goal.x,goal.z,1.9,0,2*Math.PI);
    map.stroke();
  }
  const rv = rush.rival;
  if (rv && G.mode === 'rush') {
    const rival = rv.car || rv;
    map.fillStyle = '#62baff';
    map.strokeStyle = '#62baff';
    map.lineWidth = 0.46;
    if (rv.target) {
      map.beginPath();
      map.moveTo(rv.x, rv.z);
      map.lineTo(rv.target.car.x, rv.target.car.z);
      map.stroke();
    }
    map.beginPath();
    map.arc(rival.x, rival.z, 1, 0, Math.PI*2);
    map.fill();
    for (const call of rush.calls) if (call.state === 'waiting') {
      map.fillStyle = '#70ffc5';
      map.beginPath();
      map.arc(call.car.x, call.car.z, 0.85, 0, Math.PI*2);
      map.fill();
    }
    if (rush.waiting) {
      map.fillStyle = '#ffc044';
      map.fillRect(rush.waiting.x-0.8, rush.waiting.z-0.8, 1.6, 1.6);
    }
  }
  map.translate(actor.x,actor.z);
  map.rotate(driving ? -actor.yaw : Math.PI);
  map.beginPath();
  map.moveTo(0,1.7);
  map.lineTo(-1.1,-1);
  map.lineTo(0,-0.6);
  map.lineTo(1.1,-1);
  map.closePath();
  map.fillStyle = '#fff';
  map.fill();
}
const nose = document.getElementById('nose');
const pin = document.getElementById('bayPin');
function updateInk(active, car, goal) {
  document.body.classList.toggle('arcade', !!active);
  nose.hidden = !active || !car;
  pin.hidden = !active || !car || !goal;
  if (nose.hidden) return;
  const p = worldToScreen(car.x, car.z, 0.5);
  const tip = worldToScreen(car.x + Math.sin(car.yaw)*2.05, car.z + Math.cos(car.yaw)*2.05, 0.5);
  nose.style.transform = 'translate('+tip.x+'px,'+tip.y+'px) rotate('+Math.atan2(tip.y-p.y,tip.x-p.x)+'rad)';
  if (!goal) return;
  const label = car.delivering ? 'PICK-UP' : 'BAY ' + String(goal.id).padStart(2,'0');
  if (pin.textContent !== label) pin.textContent = label;
  // Anchor to the projected destination, including angled and staggered bays.
  const spot = worldToScreen(goal.x, goal.z, 0);
  const distance=Math.hypot(spot.x-p.x,spot.y-p.y);
  const edge = worldToScreen(goal.x,goal.z-1.85,0);
  const header = innerWidth<550 || innerHeight>=innerWidth ? 136 : innerHeight<590 ? 80 : 138;
  const below=edge.y<header;
  spot.y = below ? spot.y+Math.abs(edge.y-spot.y)+31 : edge.y;
  pin.classList.toggle('below',below);
  pin.hidden = spot.y < header || spot.y > innerHeight-10 || distance<58 || spot.x < 45 || spot.x > innerWidth-45 || Math.hypot(spot.x-p.x,spot.y-p.y)<75;
  pin.style.transform = 'translate('+spot.x+'px,'+spot.y+'px) translate(-50%,-100%)';
  pin.classList.toggle('returning',!!car.delivering);
}
const destinationMarker = document.getElementById('destinationMarker');

function applyLoadedSave() {
  G.best = save.best;
  G.bestRush = save.bestRush;
  tut.done = save.tut.classic;
  tut.rushDone = save.tut.rush;
  applyCosmetics();
  updateBestLine();
}

function enableTitleWhenReady() {
  if (!assetsReady || !saveReady || controlsReady) return;
  controlsReady = true;
  setTitleButtons(true);
  track('controls_ready');
  platform.loadingComplete();
}

if (!platformExpected) {
  loadSave();
  applyLoadedSave();
}

function update(dt) {
  if (!G.paused) { updateFigures(dt); updateFx(dt); animateCars(dt); }
  if (G.running && !G.paused && G.mode === 'rush') {
    if (!rush.picking) updateRush(dt);   // the perk picker freezes the whole run
  } else if (G.running && !G.paused) {
    updateClassic(dt);
  } else if (!G.running) {
    markAllSlots(false);
  }

  updateRushRings();
  renderClub();
  updateMobileControls();
  const viewWidth = canvas.clientWidth || innerWidth;
  const viewHeight = canvas.clientHeight || innerHeight;
  const car = G.activeCar;
  const actor = G.running && !rush.picking && G.phase !== 'exit'
    ? car || (G.mode === 'rush' && rush.pl?.mode === 'foot' ? rush.pl : null) : null;
  const goal = !actor ? null : car ? (car.delivering ? HANDOFF : car.slot)
    : routeTarget();
  arcadeView(actor, viewWidth/viewHeight, G.paused ? 0 : dt, touchCapable, goal, reduceMotion, viewWidth, !car && !layoutDirty ? walkZone?.rect : null);
  updateInk(actor && !G.paused, car, goal);
  lotMap.hidden = !actor || G.paused || viewWidth / viewHeight >= 1.25;
  if (lotMap.hidden) mapDelay = 0;
  else if ((mapDelay -= dt) <= 0) {
    drawMap(actor, goal, !!car);
    mapDelay = touchCapable ? 1/20 : 0;
  }
  if (touchCapable && actor && !G.paused) protectView(actor,goal,viewWidth,viewHeight);
  G.shake = Math.max(0, G.shake - dt * 1.6);
  G.punch = Math.max(0, G.punch - dt * 3.5);
  if (G.wrongFlash > 0) G.wrongFlash = Math.max(0, G.wrongFlash - dt * 2.5);

  // Keep the destination readable when a portrait screen cannot show the full route.
  const marker = destinationMarker;
  if (goal && !G.paused) {
    const point = worldToScreen(goal.x, goal.z, 0);
    const lateral = (goal.x - actor.x) * camera.matrixWorld.elements[0] + (goal.z - actor.z) * camera.matrixWorld.elements[2];
    const side = point.clipped || point.y < 8 || point.y > viewHeight ? (lateral < 0 ? -1 : 1)
      : point.x < 8 ? -1 : point.x > viewWidth - 8 ? 1 : 0;
    marker.hidden = !side;
    if (side) {
      const label = !car ? (goal === DROPOFF ? 'DROP-OFF' : goal === rush.waiting ? 'KEYS' : 'RETURN') : car.delivering ? 'PICK-UP' : 'BAY ' + String(goal.id).padStart(2, '0');
      const text = side < 0 ? '◀ ' + label : label + ' ▶';
      if (marker.textContent !== text) marker.textContent = text;
      marker.style.left = side < 0 ? '10px' : 'auto';
      marker.style.right = side > 0 ? '10px' : 'auto';
      marker.style.top = Math.round(THREE.MathUtils.clamp(point.y, viewHeight * 0.3, viewHeight * 0.6)) + 'px';
      marker.classList.toggle('returning', !!car?.delivering);
    }
  } else marker.hidden = true;
  if (G.flashEl) G.flashEl.style.opacity = reduceMotion ? '0' : String(G.wrongFlash * 0.55);

  audio.engine(G.running && !G.paused && !rush.picking && G.activeCar && G.phase === 'arrival' ? Math.abs(G.activeCar.speed) : null,
    G.activeCar?.secret?.file || G.activeCar?.file);

  // Music follows the action: more layers and a faster tempo with combo, level and low time.
  if (G.running && !G.paused) {
    if (G.mode === 'rush') {
      audio.musicSet(tutorial.on ? 0.25 : 0.22 + rush.mult * 0.09 + rush.level * 0.02 + (G.seconds < 10 ? 0.15 : 0),
        84 + rush.level * 2 + rush.mult * 2 + (rush.club?.panic ? 18 : rush.club?.wave.phase==='live' ? 24 : 0), 0);
    } else {
      audio.musicSet(0.25 + Math.min(G.streak, 8) * 0.07 + (G.phase === 'pickup' ? 0.15 : 0), 92 + G.shift * 3, 0);
    }
  }
}

/* ---------- quality: weak devices (and slow frame rates) get a lighter renderer ---------- */
let quality = '';
let shadowFrame = 0;
let thermalLimit = false;

let fpsFrames = 0, fpsTime = 0;
let lowFpsDuration = 0, stableFpsDuration = 0;

// Opt-in attribution wraps actual WebGL render submissions, including material groups
// and shadow-map passes; it is off in normal builds to avoid profiling overhead.
const drawAuditEnabled = location.search.toLowerCase().includes('debugdraws')
  || location.search.toLowerCase().includes('drawcalls');
let drawAuditFrame = Object.create(null);
let latestDrawAudit = Object.create(null);
let drawAuditMax = 0;
let drawAuditEl = null;
if (drawAuditEnabled) {
  drawAuditEl = document.createElement('div');
  drawAuditEl.id = 'drawCallAudit';
  drawAuditEl.style.cssText = 'position:fixed;left:8px;bottom:30px;z-index:90;max-width:min(520px,96vw);margin:0;padding:7px 9px;border:1px solid #536b7b;border-radius:7px;background:#07131ddd;color:#d9edf5;font:10px/1.35 ui-monospace,monospace;pointer-events:none;white-space:pre-wrap';
  drawAuditEl.textContent = 'Draw call audit warming up…';
  document.body.append(drawAuditEl);
  const originalRenderBufferDirect = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (renderCamera, renderScene, geometry, material, object, group) {
    const before = renderer.info.render.calls;
    const result = originalRenderBufferDirect.apply(this, arguments);
    const calls = renderer.info.render.calls - before;
    if (calls > 0) {
      let category = 'other';
      for (let node = object; node; node = node.parent) {
        if (node.userData?.drawCategory) { category = node.userData.drawCategory; break; }
        if (node.userData?.gameCar) { category = 'cars'; break; }
      }
      const key = `${renderScene === null ? 'shadow' : 'main'}/${category}`;
      drawAuditFrame[key] = (drawAuditFrame[key] || 0) + calls;
    }
    return result;
  };
}

function setQuality(q) {
  if (q === quality) return;
  quality = q === 'low' ? 'low' : 'high';
  // Keep textures, fog and color grading unchanged. Low
  // removes the expensive dynamic shadow pass; contact-shadow decals remain.
  const size = touchCapable ? (quality === 'low' ? 512 : 1024) : (quality === 'low' ? 1024 : 2048);
  renderer.shadowMap.enabled = quality === 'high';
  moonLight.castShadow = quality === 'high';
  renderer.shadowMap.autoUpdate = !touchCapable;
  renderer.shadowMap.needsUpdate = true;
  shadowFrame = 0;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  moonLight.shadow.mapSize.set(size, size);
  if (moonLight.shadow.map) { moonLight.shadow.map.dispose(); moonLight.shadow.map = null; }
  lowFpsDuration = 0;
  stableFpsDuration = 0;
  resize();
}

function resize() {
  layoutDirty = true;
  const W = canvas.clientWidth || innerWidth, H = canvas.clientHeight || innerHeight;
  // Only the 3D canvas scales. HTML controls and text stay at native resolution.
  const low = quality === 'low';
  const pixelRatioCap = touchCapable
    ? Math.min(thermalLimit ? 1 : low ? 1.2 : 1.5, Math.sqrt((thermalLimit ? 490000 : low ? 640000 : 1100000) / (W * H)))
    : low ? 1.2 : 2;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, pixelRatioCap);
  if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
  renderer.setSize(W, H, false);
  if (!G.running) arcadeView(null,W/H,0,touchCapable);
}

function render() {
  clock.update();
  const raw = clock.getDelta();
  const slow = G.slowT > 0;
  G.slowT = Math.max(0, G.slowT - raw);
  const dt = Math.min(0.05, raw) * (slow ? 0.4 : 1);
  // Use the detected mobile profile at boot; later switches require sustained
  // low FPS or a longer stable period so quality does not oscillate.
  if (G.running && !G.paused && !rush.picking && !document.hidden && raw > 0 && raw < 1) {
    fpsFrames++;
    fpsTime += raw;
    if (fpsTime >= 1) {
      const measuredFps = fpsFrames / fpsTime;
      if (quality === 'high') {
        // A touch device that cannot sustain 45 FPS gets the low-end preset
        // before its frame pacing degrades into frequent long frames. Desktop
        // retains the stricter 30 FPS / 30 second emergency fallback.
        const downgradeFps = touchCapable ? 45 : 30;
        const downgradeTime = touchCapable ? 3 : 30;
        lowFpsDuration = measuredFps < downgradeFps ? lowFpsDuration + fpsTime : 0;
        if (lowFpsDuration >= downgradeTime) setQuality('low');
      } else {
        // One further step for sustained GPU pressure, including devices that
        // already boot without dynamic shadows. Ignore isolated loading spikes.
        if (touchCapable && !thermalLimit) {
          lowFpsDuration = measuredFps < 33 ? lowFpsDuration + fpsTime : 0;
          if (lowFpsDuration >= 4) {
            thermalLimit = true;
            lowFpsDuration = 0;
            resize();
          }
        }
        const recoveryFps = touchCapable ? 54 : 45;
        const recoveryTime = touchCapable ? 30 : 12;
        stableFpsDuration = measuredFps >= recoveryFps ? stableFpsDuration + fpsTime : 0;
        if (stableFpsDuration >= recoveryTime) {
          stableFpsDuration = 0;
          if (thermalLimit) {
            thermalLimit = false;
            resize();
          } else if (!constrainedMobile) setQuality('high');
        }
      }
      fpsFrames = 0;
      fpsTime = 0;
    }
  } else {
    fpsFrames = 0;
    fpsTime = 0;
    lowFpsDuration = 0;
    stableFpsDuration = 0;
  }
  // Schedule the next frame first so a single bad frame never stops the loop, but do not hide repeated failures.
  requestAnimationFrame(render);
  // Opaque menus cover the lot. Keep the first frame, then leave transitions to CSS.
  if (firstFrame && !G.running && !ui.overlay.classList.contains('hide') &&
      (ui.overlay.classList.contains('title') || ui.hero.firstElementChild?.classList.contains('scorecard'))) return;
  let ok = true;
  try { update(dt); } catch (err) { ok = false; reportFrameError(err, 'update'); }
  if (touchCapable && renderer.shadowMap.enabled) {
    const stride = 3;
    renderer.shadowMap.needsUpdate = (++shadowFrame % stride) === 0;
  }
  syncCarShadows();
  syncFigureShadows();
  if (drawAuditEnabled) drawAuditFrame = Object.create(null);
  try { renderer.render(scene, camera); } catch (err) { ok = false; reportFrameError(err, 'render'); }
  if (drawAuditEnabled && drawAuditEl) {
    latestDrawAudit = { total: renderer.info.render.calls, ...drawAuditFrame };
    drawAuditMax = Math.max(drawAuditMax, renderer.info.render.calls);
    window.__valetDrawAudit = latestDrawAudit;
    window.__valetDrawAuditMax = drawAuditMax;
    drawAuditEl.textContent = [`TOTAL              ${String(renderer.info.render.calls).padStart(3)}   MAX ${String(drawAuditMax).padStart(3)}`,
      ...Object.entries(drawAuditFrame)
      .sort((a, b) => b[1] - a[1])
      .map(([category, calls]) => `${category.padEnd(18)} ${String(calls).padStart(3)}`)
    ].join('\n');
  }
  if (ok && !firstFrame) { firstFrame = true; track('first_frame'); }
  if (ok && G.running && !G.paused && !rush.picking && !document.hidden) tickActive(raw);
  if (ok) frameErrors = 0;
}

/* ---------- error handling: log, and after a run of failed frames stop the game and say so ---------- */
const MAX_BAD_FRAMES = 30;   // about half a second of consecutive failures

let frameErrors = 0, errorCardUp = false;

function reportFrameError(err, where) {
  frameErrors++;
  if (frameErrors === 1) track('error', { stage: where });
  if (frameErrors === 1 || frameErrors % 120 === 0) console.error(`Frame ${where} failed (${frameErrors} in a row)`, err);
  if (frameErrors >= MAX_BAD_FRAMES) showErrorCard(err);
}

function showErrorCard(err) {
  if (errorCardUp) return;
  errorCardUp = true;
  platform.gameplayStop();
  G.paused = true;
  const el = document.createElement('div');
  el.setAttribute('role', 'alertdialog');
  el.style.cssText = 'position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:#0a1822cc;font-family:Nunito,system-ui,sans-serif;color:#fff7e6';
  el.innerHTML = '<div style="max-width:380px;padding:24px 28px;border-radius:22px;background:#0a1822;border:2px solid #ffffff30;text-align:center">'
    + '<h2 style="margin:0 0 8px;font:700 26px Fredoka,system-ui,sans-serif">Something went wrong</h2>'
    + '<p style="margin:0 0 18px;color:#a9bdc9">The game stopped. You can return to the title or reload.</p>'
    + '<button data-act="menu" style="margin:4px;padding:12px 20px;border-radius:14px;border:0;background:#ffc247;color:#2a1b00;font:800 16px Nunito,system-ui,sans-serif;cursor:pointer">Back to title</button>'
    + '<button data-act="reload" style="margin:4px;padding:12px 20px;border-radius:14px;border:2px solid #ffffff30;background:transparent;color:#fff7e6;font:800 16px Nunito,system-ui,sans-serif;cursor:pointer">Reload</button></div>';
  el.addEventListener('click', (e) => {
    const act = e.target.dataset && e.target.dataset.act;
    if (act === 'reload') { location.reload(); return; }
    if (act !== 'menu') return;
    el.remove();
    errorCardUp = false;
    frameErrors = 0;
    try { G.running = false; G.paused = false; showTitle(); } catch (e2) { location.reload(); }
  });
  document.body.appendChild(el);
  console.error('Game stopped after repeated frame errors', err);
}

window.addEventListener('unhandledrejection', (e) => console.error('Unhandled promise rejection', e.reason));

renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); track('context_lost'); showErrorCard(new Error('WebGL context lost')); });

const moonLight = initLights(scene);

G.colliders = buildWorld(scene, slots);
for (const object of scene.children) {
  if (!object.userData.drawCategory && (object.isMesh || object.isSprite || object.isInstancedMesh || object.isGroup)) {
    object.userData.drawCategory = 'world';
  }
}

applyCosmetics();

addControls();
bindTricks();

addPauseUI();

addFx();

setQuality(constrainedMobile ? 'low' : 'high');

resize();

renderSoundButton();

platformReady.then(async (ok) => {
  track('sdk_ready', { ok, expected: platformExpected });
  if (ok) {
    platform.onGameSettingsChange((settings) => {
      G.platformMuted = !!(settings && settings.muteAudio === true);
      audio.setEnabled(G.soundOn && !G.platformMuted);
      renderSoundButton();
    });
    const systemInfo = platform.getSystemInfo();
    const deviceType = systemInfo && systemInfo.device && systemInfo.device.type;
    if (deviceType) document.body.dataset.device = deviceType;
    const guest = await platform.isGuestUser();
    loadFromPlatform(undefined, guest);
    platform.onAccountChange(() => {
      G.running = false;
      platform.gameplayStop();
      location.reload();
    });
  } else if (platformExpected) {
    loadSave();
  }
  saveReady = true;
  track('save_ready');
  applyLoadedSave();
  enableTitleWhenReady();
}).catch((err) => {
  console.error('Could not finish platform startup', err);
  if (platformExpected && !platform.isReady()) {
    loadSave();
    applyLoadedSave();
  }
  track('error', { stage: 'save' });
  saveReady = true;
  enableTitleWhenReady();
});

window.focus();

updateBestLine();
window.addEventListener('focus', refreshDaily);
document.addEventListener('visibilitychange', refreshDaily);
setInterval(() => { if (!G.running && !document.hidden) refreshDaily(); }, 5000);

updateHUD();

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

// A rotation may have no transient activation. Arm one retry on the next
// trusted touch release, leaving the original control's pointer events intact.
function bindLandscapeFullscreen() {
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled;
  if (!touchCapable || !request || enabled === false || !matchMedia('(pointer: coarse)').matches) return;
  const landscape = matchMedia('(orientation: landscape)');
  const current = () => document.fullscreenElement || document.webkitFullscreenElement;
  let armed = false, pending = false, owned = false;
  async function enter(fromTouch) {
    if (!armed || pending || !landscape.matches || document.hidden || current()) return;
    if (!fromTouch && navigator.userActivation?.isActive === false) return;
    pending = true;
    armed = false;
    try {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else await request.call(root);
      owned = true;
      if (!landscape.matches) leave();
    } catch {
      armed = !fromTouch && landscape.matches;
    } finally { pending = false; }
  }
  function leave() {
    if (!owned || current() !== root) return;
    owned = false;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) Promise.resolve(exit.call(document)).catch(()=>{});
  }
  function rotate() {
    armed = landscape.matches && !current();
    if (landscape.matches) enter(false);
    else leave();
  }
  function changed() {
    if (!current()) owned = false;
    armed = false; // Respect a manual exit until the next rotation.
  }
  document.addEventListener('fullscreenchange', changed);
  document.addEventListener('webkitfullscreenchange', changed);
  if (landscape.addEventListener) landscape.addEventListener('change', rotate);
  else landscape.addListener(rotate);
  window.addEventListener('pointerup',event=>{
    if (event.isTrusted && event.pointerType==='touch' && event.isPrimary) enter(true);
  }, {capture:true,passive:true});
  rotate();
}
bindLandscapeFullscreen();
document.addEventListener('fullscreenchange', resize);
document.addEventListener('webkitfullscreenchange', resize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

async function loadVehicles() {
  setTitleLoadError('');
  try {
    await preload();
    seedCars(2, false);
    assetsReady = true;
    track('assets_ready');
    enableTitleWhenReady();
  } catch (err) {
    track('boot_failed', { stage: 'vehicles' });
    console.error('Could not load bundled car models', err);
    setTitleLoadError('Retry loading');
    const button = document.getElementById('startRush');
    button.disabled = false;
    button.addEventListener('click', loadVehicles, { once: true });
    toast('Could not load cars. Check your connection and retry.');
  }
}
loadVehicles();

requestAnimationFrame(render);

if (debugEnabled) {
  window.__valet = { diagnostics, rush, slots, cars, startRush, start, parkCar, THREE, tutorial, save, offerShiftIntro, endRush, LEVELS, showLevelSelect, showSceneLab, colliders: () => G.colliders,
    get car() { return G.activeCar; }, get mode() { return G.mode; }, get phase() { return G.phase; },
    get score() { return G.score; }, set score(v) { G.score = v; }, get seconds() { return G.seconds; }, set seconds(v) { G.seconds = v; } };
}
