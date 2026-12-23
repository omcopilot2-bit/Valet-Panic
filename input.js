import { touchDown } from './haptics.js';
import { useTrick } from './club.js';
// Keyboard, mouse and touch input, plus peeking at parked cars.
import { peekCar } from './cars.js';
import { firstInput, track } from './analytics.js';
import { canUseAction, parkCar, retrieveCar } from './classic.js';
import { PEEK_DWELL } from './config.js';
import { keyName } from './keymap.js';
import { $, audio, camera, canvas, pointer, raycaster, ui } from './core.js';
import { bindTitle, setPaused } from './menus.js';
import * as platform from './platform.js';
import { activePet, petThePet, tapPetAt } from './people.js';
import { honk, releaseHorn } from './shifts-world.js';
import { cars, G, keys, layout, openJobs, routeTarget, rush, touchInput } from './state.js';

// Peeking: mouse = hover for a moment, touch/pen = press and hold. A quick click/tap selects the car.
let peekTimerId = 0, peekArmed = null, peekFired = false;
let walkPointer = null, steerPointer = null, steerStartValue = 0, steerLastAngle = null, steerAccumulatedAngle = 0;
const mobileControlsElement = $('#mobileControls');

/* ---------- steering style: the wheel or left / right buttons, chosen in the pause menu ---------- */
const STEER_KEY = 'valetSteer';
let steerMode = (() => {
  try { return localStorage.getItem(STEER_KEY) === 'wheel' ? 'wheel' : 'buttons'; }
  catch { return 'buttons'; }
})();
document.body.dataset.steer = steerMode;
const steerHeld = { left: false, right: false };
export const getSteerMode = () => steerMode;
export function setSteerMode(mode) {
  track('steering', { layout: mode });
  steerMode = mode === 'buttons' ? 'buttons' : 'wheel';
  document.body.dataset.steer = steerMode;
  try { localStorage.setItem(STEER_KEY, steerMode); } catch (e) { /* storage unavailable */ }
  resetSteering();
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function resetWalk() {
  walkPointer = null;
  $('#walkStick')?.classList.remove('is-held');
  touchInput.walkX = 0;
  touchInput.walkY = 0;
  const knob = $('#walkKnob');
  if (knob) knob.style.transform = 'translate(0px, 0px)';
}

function resetSteering() {
  steerPointer = null;
  touchInput.steer = 0;
  touchInput.steerTarget = 0;
  steerLastAngle = null;
  steerAccumulatedAngle = 0;
  steerHeld.left = false;
  steerHeld.right = false;
  document.querySelectorAll('.steer-btn.is-held').forEach((b) => b.classList.remove('is-held'));
  const wheel = $('#steeringWheel');
  if (wheel) wheel.style.transform = 'rotate(0deg)';
  const control = $('#steerControl');
  if (control) {
    control.classList.remove('is-turning');
    control.setAttribute('aria-valuenow', '0');
  }
}

function resetPedals() {
  document.querySelectorAll('.pedal.is-held').forEach(b=>b.classList.remove('is-held'));
  touchInput.gas = false;
  touchInput.brake = false;
  touchInput.reverse = false;
}

export function updateMobileControls() {
  const control = mobileControlsElement;
  if (!control) return;

  let state = 'hidden';
  if (G.running && !G.paused && !rush.picking) {
    if (G.mode === 'rush' && rush.pl) state = rush.pl.mode === 'foot' ? 'walking' : 'driving';
    else if (G.mode === 'classic' && G.activeCar) state = 'driving';
  }

  if (control.dataset.state !== state) {
    if (control.dataset.state === 'walking') resetWalk();
    if (control.dataset.state === 'driving') { resetSteering(); resetPedals(); }
    control.dataset.state = state;
  }
  const actionButton = $('#honkBtn');
  if (actionButton) {
    const companion = state === 'walking' && G.mode === 'rush' ? activePet() : null;
    const callingCompanion = Boolean(companion);
    const actionUnavailable = state === 'walking' && G.mode === 'rush' && !callingCompanion;
    const actionMode = callingCompanion ? `companion:${companion.id}` : actionUnavailable ? 'none' : 'horn';
    if (actionButton.hidden !== actionUnavailable) actionButton.hidden = actionUnavailable;
    if (companion) {
      const wait=companion.petCd || 0;
      if(wait>0 || actionButton.dataset.resting!=='false'){
        companion.chargeMax=wait>0 ? Math.max(wait,companion.chargeMax||0) : 0;
        const charge=wait>0?Math.round(100*(1-wait/companion.chargeMax)):100;
        actionButton.style.setProperty('--charge',charge+'%');
        actionButton.dataset.resting=String(wait>0);
      }
    } else if(actionButton.dataset.resting) delete actionButton.dataset.resting;
    if (actionButton.dataset.actionMode !== actionMode) {
      actionButton.dataset.actionMode = actionMode;
      const hornIcon = actionButton.querySelector('img');
      const companionIcon = actionButton.querySelector('.mobile-companion-icon');
      if (hornIcon) hornIcon.hidden = callingCompanion || actionUnavailable;
      if (companionIcon) {
        companionIcon.hidden = !callingCompanion;
        companionIcon.textContent = companion?.icon || '🐾';
      }
      actionButton.classList.toggle('companion-call', callingCompanion);
      actionButton.title = callingCompanion ? `Call ${companion.name}` : actionUnavailable ? '' : 'Hold to honk';
      actionButton.setAttribute('aria-label', callingCompanion ? `Call ${companion.name}` : actionUnavailable ? '' : 'Honk');
    }
  }
  const available = state !== 'hidden' && canUseAction();
  control.classList.toggle('has-action', available);
  if (available) {
    const label = state === 'walking' ? 'ENTER' : G.activeCar?.delivering ? 'RETURN' : 'PARK';
    const action = $('#parkBtn');
    if (action.textContent !== label) action.textContent = label;
  }
}

function carAt(e) {
  const r = canvas.getBoundingClientRect();
  pointer.x = (e.clientX - r.left) / r.width * 2 - 1;
  pointer.y = -(e.clientY - r.top) / r.height * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  // Only parked cars are raycast targets (tags and fake shadows opt out of raycasting).
  const targets = [...cars].filter((c) => c.parked && c.slot).map((c) => c.root);
  const hit = raycaster.intersectObjects(targets, true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !o.userData.gameCar) o = o.parent;
  return o ? o.userData.gameCar : null;
}

function armPeek(car) {
  if (peekArmed === car) return;
  cancelPeek();
  if (!car) return;
  peekArmed = car;
  peekTimerId = setTimeout(() => { peekTimerId = 0; peekFired = true; peekCar(car); }, PEEK_DWELL * 1000);
}

export function cancelPeek() {
  clearTimeout(peekTimerId);
  peekTimerId = 0;
  peekArmed = null;
}

// Keys physically held down. When the results card appears, the ones still held are ignored until released, so a player who is
// still mashing Space as the clock hits zero cannot skip the card by accident. A deliberate fresh press works instantly.
const down = new Set();
const heldAtEnd = new Set();
export function armResultsKeys() { heldAtEnd.clear(); down.forEach((c) => heldAtEnd.add(c)); }

// Show ZQSD instead of WASD on a French layout (Chromium only; elsewhere the label stays WASD).
function labelMoveKeys() {
  try {
    if (!navigator.keyboard || !navigator.keyboard.getLayoutMap) return;
    navigator.keyboard.getLayoutMap().then((m) => {
      if (m.get('KeyW') !== 'z') return;
      layout.move = 'ZQSD';
      document.querySelectorAll('.hero-foot').forEach((el) => { el.textContent = el.textContent.replace('WASD', 'ZQSD'); });
      const w = document.querySelector('.instruction .key');
      if (w) w.textContent = 'Z';
    }).catch(() => {});
  } catch (e) { /* optional */ }
}

function switchJob() {
  if (!G.running || G.paused || rush.picking || G.mode !== 'rush' || G.activeCar || ui.routeBtn.hidden) return;
  const jobs = openJobs();
  if (jobs.length < 2) return;
  rush.route = jobs[(jobs.indexOf(routeTarget()) + 1) % jobs.length];
  rush.hudT = 0;
  track('route_switch', { job: rush.route === rush.waiting ? 'park' : 'return' });
}

export function addControls() {
  ui.routeBtn.addEventListener('click', switchJob);
  labelMoveKeys();
  window.addEventListener('blur', () => down.clear());
  window.addEventListener('keydown', (e) => {
    if (!e.repeat) {
      audio.unlock();
      if (ui.overlay.classList.contains('title') && !G.running) audio.menuMusic();
    }
    const k = keyName(e);
    if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && rush.club?.ready) {
      const action = { KeyQ:'whistle', KeyX:'peel', KeyB:'coffee' }[e.code];
      if (action) useTrick(action);
    }
    if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target?.matches?.('input,textarea,[contenteditable]')) switchJob();
    down.add(e.code);
    // Rush end screen: Space / Enter restarts instantly.
    if (G.mode === 'rush' && G.phase === 'over' && (e.code === 'Space' || e.key === 'Enter')
        && !e.repeat && !heldAtEnd.has(e.code) && !platform.adBusy()
        && !ui.overlay.classList.contains('hide') && !ui.overlay.classList.contains('title')
        && ui.hero.querySelector('.scorecard') && !document.activeElement?.closest('button,summary')) {
      e.preventDefault();
      audio.ensure();
      ui.hero.querySelector('#next, #again')?.click();
      return;
    }
    // Menus: let Space / Enter activate the focused button normally (and never "park" from a menu).
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    if (onButton && (!G.running || G.paused) && (e.code === 'Space' || e.key === 'Enter')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (G.running && !G.paused && !rush.picking && /^(Key[WASDEH]|Arrow.+|Space)$/.test(e.code)) firstInput('keyboard');
    keys.add(k);
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) parkCar(); }
    else if (k === 'e' && !e.repeat) parkCar();
    if (k === 'h' && !e.repeat) honk();
    if (k === 'f' && !e.repeat && G.mode === 'rush' && G.running && !G.paused) petThePet();
    if (k === 'p') setPaused(!G.paused);
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Meta') keys.clear();   // macOS swallows the keyup of letters while Cmd is held: never leave a key stuck
    if (keyName(e) === 'h') releaseHorn();
    keys.delete(keyName(e));
    down.delete(e.code);
    heldAtEnd.delete(e.code);
  });
  const releaseInputs = () => {
    down.clear();
    heldAtEnd.clear();
    keys.clear();
    releaseHorn();
    resetWalk();
    resetSteering();
    resetPedals();
  };
  window.addEventListener('blur', releaseInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });
  // Resume Web Audio directly from the first trusted touch/click. iOS may
  // suspend or interrupt AudioContext outside the page, and the game should
  // recover as soon as the player interacts again.
  // Delegate once: shop cards, rewards and pause actions are rebuilt on demand.
  window.addEventListener('pointerdown', e => {
    audio.unlock();
    window.focus();
    if (!G.running && ui.overlay.classList.contains('title')) audio.menuMusic();
    const button = e.target.closest?.('button,summary,[role="button"]');
    if (!button || button.matches(':disabled,[aria-disabled=true]') ||
        button.closest('#mobileControls,#tricks')) return;
    if (e.pointerType === 'touch' && button.id !== 'hapticsToggle') touchDown();
  }, true);
  window.addEventListener('click', e => {
    const button = e.target.closest?.('button,summary,[role="button"]');
    if (!button || button.matches(':disabled,[aria-disabled=true]') ||
        button.closest('#mobileControls,#tricks') || button === ui.soundBtn) return;
    audio.buttonSound(button.matches('#startRush,#resume,#dailyPlay,#next,#again'));
  }, true);
  // Older iOS Safari versions may not dispatch Pointer Events consistently.
  window.addEventListener('touchstart', () => audio.unlock(), { capture: true, passive: true });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (G.phase !== 'pickup' || G.paused) { cancelPeek(); return; }
    armPeek(carAt(e));
  });
  canvas.addEventListener('pointerleave', cancelPeek);

  canvas.addEventListener('pointerdown', (e) => {
    if (G.mode === 'rush' && G.running && !G.paused && tapPetAt(e.clientX, e.clientY)) return;
    if (G.phase !== 'pickup' || G.paused) return;
    const car = carAt(e);
    if (!car) return;
    if (e.pointerType === 'mouse') { cancelPeek(); retrieveCar(car); return; }
    peekFired = false;
    armPeek(car);
  });
  const release = (e) => {
    if (e.pointerType === 'mouse') return;
    const car = peekArmed, fired = peekFired;
    cancelPeek();
    peekFired = false;
    if (!fired && car && G.phase === 'pickup' && !G.paused && e.type === 'pointerup') retrieveCar(car);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const mobileControls = mobileControlsElement;
  mobileControls.addEventListener('pointerdown', e => {
    if (!G.running || G.paused || rush.picking) return;
    firstInput(e.pointerType || 'touch');
    if (e.pointerType === 'touch' && e.target.closest('button,#walkStick,#steerControl')) touchDown();
    if (e.target.closest('button:not(#honkBtn)')) audio.buttonSound();
  }, true);
  mobileControls.addEventListener('contextmenu', (e) => e.preventDefault());

  const walkStick = $('#walkStick');
  const walkKnob = $('#walkKnob');
  const moveWithStick = (e) => {
    if (walkPointer !== e.pointerId || mobileControls.dataset.state !== 'walking') return;
    const rect = walkStick.getBoundingClientRect();
    const radius = Math.max(1, (rect.width - walkKnob.offsetWidth) / 2 - 2);
    let x = (e.clientX - (rect.left + rect.width / 2)) / radius;
    let y = (e.clientY - (rect.top + rect.height / 2)) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    touchInput.walkX = x;
    touchInput.walkY = y;
    walkKnob.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
  };
  walkStick.addEventListener('pointerdown', (e) => {
    if (mobileControls.dataset.state !== 'walking' || walkPointer !== null) return;
    e.preventDefault();
    walkPointer = e.pointerId;
    walkStick.classList.add('is-held');
    walkStick.setPointerCapture(e.pointerId);
    moveWithStick(e);
  });
  walkStick.addEventListener('pointermove', moveWithStick);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((event) => {
    walkStick.addEventListener(event, (e) => { if (walkPointer === e.pointerId) resetWalk(); });
  });

  const steerControl = $('#steerControl');
  const steeringWheel = $('#steeringWheel');
  const moveSteering = (e) => {
    if (steerPointer !== e.pointerId || mobileControls.dataset.state !== 'driving') return;
    const rect = steerControl.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < rect.width * 0.2) {
      steerLastAngle = null;
      return;
    }
    const angle = Math.atan2(dy, dx);
    if (steerLastAngle !== null) {
      let delta = angle - steerLastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      else if (delta < -Math.PI) delta += Math.PI * 2;
      steerAccumulatedAngle += delta;
    }
    steerLastAngle = angle;
    touchInput.steerTarget = clamp(steerStartValue - steerAccumulatedAngle / (Math.PI * 4 / 3), -1, 1);
    steeringWheel.style.transform = `rotate(${-touchInput.steerTarget * 270}deg)`;
    steerControl.setAttribute('aria-valuenow', String(Math.round(touchInput.steerTarget * 100)));
  };
  steerControl.addEventListener('pointerdown', (e) => {
    if (mobileControls.dataset.state !== 'driving') return;
    e.preventDefault();
    if (steerPointer !== null) return;
    steerPointer = e.pointerId;
    steerControl.classList.add('is-turning');
    steerStartValue = touchInput.steer;
    steerAccumulatedAngle = 0;
    steerLastAngle = null;
    steerControl.setPointerCapture(e.pointerId);
    moveSteering(e);
  });
  steerControl.addEventListener('pointermove', moveSteering);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((event) => {
    steerControl.addEventListener(event, (e) => {
      if (steerPointer !== e.pointerId) return;
      steerPointer = null;
      steerLastAngle = null;
      touchInput.steerTarget = 0;
      steerControl.classList.remove('is-turning');
      steeringWheel.style.transform = 'rotate(0deg)';
      steerControl.setAttribute('aria-valuenow', '0');
    });
  });

  const bindPedal = (button, pedal) => {
    let pointerId = null;
    const release = (e) => {
      if (pointerId !== null && e.pointerId !== pointerId) return;
      pointerId = null;
      touchInput[pedal] = false;
      button.classList.remove('is-held');
    };
    button.addEventListener('pointerdown', (e) => {
      if (mobileControls.dataset.state !== 'driving') return;
      e.preventDefault();
      pointerId = e.pointerId;
      button.setPointerCapture(e.pointerId);
      document.querySelectorAll('.pedal.is-held').forEach(b=>b.classList.remove('is-held'));
      button.classList.add('is-held');
      touchInput.gas = pedal === 'gas';
      touchInput.brake = pedal === 'brake';
      touchInput.reverse = pedal === 'reverse';
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((event) => button.addEventListener(event, release));
  };
  bindPedal($('#gasBtn'), 'gas');
  bindPedal($('#brakeBtn'), 'brake');
  bindPedal($('#reverseBtn'), 'reverse');

  // Button steering: hold ◀ / ▶ (both at once cancel out). drive() eases the car into the turn, just like the wheel.
  document.body.dataset.steer = steerMode;
  const bindSteerButton = (selector, side) => {
    const btn = $(selector);
    if (!btn) return;
    let pointerId = null;
    const apply = () => { touchInput.steerTarget = (steerHeld.left ? 1 : 0) - (steerHeld.right ? 1 : 0); };
    btn.addEventListener('pointerdown', (e) => {
      if (mobileControls.dataset.state !== 'driving') return;
      e.preventDefault();
      pointerId = e.pointerId;
      btn.setPointerCapture(e.pointerId);
      steerHeld[side] = true;
      btn.classList.add('is-held');
      apply();
    });
    const release = (e) => {
      if (pointerId !== null && e.pointerId !== pointerId) return;
      pointerId = null;
      steerHeld[side] = false;
      btn.classList.remove('is-held');
      apply();
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => btn.addEventListener(ev, release));
  };
  bindSteerButton('#steerLeftBtn', 'left');
  bindSteerButton('#steerRightBtn', 'right');
  $('#parkBtn').addEventListener('click', () => {
    if (canUseAction()) parkCar();
  });
  const actionButton = $('#honkBtn');
  if (actionButton) {
    let actionPointer = null, actionIsCompanionCall = false;
    const releaseAction = (e) => {
      if (actionPointer !== e.pointerId) return;
      actionPointer = null;
      actionButton.classList.remove('is-held');
      if (!actionIsCompanionCall) releaseHorn();
    };
    actionButton.addEventListener('pointerdown', (e) => {
      const state = mobileControls.dataset.state;
      if (state !== 'driving' && state !== 'walking') return;
      e.preventDefault();
      actionPointer = e.pointerId;
      actionButton.setPointerCapture(e.pointerId);
      actionIsCompanionCall = state === 'walking' && G.mode === 'rush' && Boolean(activePet());
      if (state === 'walking' && G.mode === 'rush' && !actionIsCompanionCall) return;
      actionButton.classList.add('is-held');
      if (actionIsCompanionCall) petThePet();
      else honk();
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((event) => actionButton.addEventListener(event, releaseAction));
  }

  bindTitle();

  ui.soundBtn.addEventListener('click', () => {
    G.soundOn = !G.soundOn;
    renderSoundButton();
    try { localStorage.setItem('valetMute', G.soundOn ? '0' : '1'); } catch (e) { /* ignore */ }
    audio.setEnabled(G.soundOn && !G.platformMuted);
    if (G.soundOn && !G.platformMuted) {
      audio.buttonSound(true);
      if (!G.running && document.body.classList.contains('menu')) audio.menuMusic();
    }
  });

}

export function renderSoundButton() {
  const enabled = G.soundOn && !G.platformMuted;
  ui.soundBtn.disabled = G.platformMuted;
  ui.soundBtn.textContent = enabled ? '♫' : '♪';
  ui.soundBtn.style.color = enabled ? '#e9c477' : '';
  ui.soundBtn.title = G.platformMuted ? 'Muted by platform settings' : enabled ? 'Mute sound' : 'Enable sound';
  ui.soundBtn.setAttribute('aria-label', G.platformMuted ? 'Sound muted by platform settings' : enabled ? 'Mute sound' : 'Enable sound');
  ui.soundBtn.setAttribute('aria-pressed', String(enabled));
}
