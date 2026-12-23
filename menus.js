import * as haptics from './haptics.js';
import { cleanClub } from './club.js';
import { fleet } from './fleet.js';
// Screens: title, locker, level select, pause, end-card helpers and the title-screen button bindings.
import { resetLot, seedCars } from './cars.js';
import { start } from './classic.js';
import { BAY_THEMES, CONFETTI, HATS, HORNS, levelMods, LEVELS, OUTFITS, PAINTS } from './config.js';
import { $, applyModeHud, audio, modelCache, TITLE_HTML, toast, ui } from './core.js';
import { BOND_PERKS, bondTier, companionById, COMPANIONS } from './economy.js';
import { cancelPeek, getSteerMode, setSteerMode } from './input.js';
import * as platform from './platform.js';
import { DAILY_COINS, dailyPlan, tomorrowPlan, bayNumber } from './daily.js';
import { companionGoal, bondOf, equip, equipCompanion, equippedItem, isEndlessUnlocked, isLevelUnlocked, isOwned, isUnlocked, itemPrice, levelBest, levelInfo, levelStars, nextShiftNumber, purchaseCompanion, purchaseItem, runLogSummary, save, setCompanionsEnabled, setDebugCompanion, totalStars } from './progress.js';
import { applyLevelLayout, releaseHorn } from './shifts-world.js';
import { debugEnabled, diagnostics, track } from './analytics.js';
import { finishTutorial, startRush } from './shifts.js';
import { generateEndlessShift } from './shift-generator.js';
import { G, keys, rush, tut, tutorial } from './state.js';
import { venueName } from './venues.js';
import { setBayTheme } from './world.js';

let titleLoadError = '';

/* ---------- end-screen helpers ---------- */
// "▲ New best" or "N points short of your best" so a run always ends with a target for the next one.
export function deltaLine(sc, prev, record) {
  if (record && prev > 0) return `<p class="delta up">▲ New best! +${sc - prev} points over your old record</p>`;
  if (record) return `<p class="delta up">▲ First record set: ${sc} points</p>`;
  if (!prev) return '<p class="delta">Park a car to put a score on the board.</p>';
  const gap = prev - sc;
  const pct = prev ? Math.round(sc / prev * 100) : 0;
  return `<p class="delta ${gap <= prev * 0.15 ? 'up' : 'down'}">${gap} points short of your best (${pct}%)</p>`;
}

// XP bar (animated after the card is drawn) plus any new unlocks.
export function levelBlock(prog) {
  const li = levelInfo();
  const pre = levelInfo(save.xp - prog.gained);
  const startPct = pre.level === li.level ? Math.round(pre.into / pre.need * 100) : 0;
  const endPct = Math.round(li.into / li.need * 100);
  setTimeout(() => { const f = document.getElementById('xpFill'); if (f) f.style.width = endPct + '%'; }, 80);
  return `<div class="lvl"><b>Level ${li.level}</b> · +${prog.gained} XP${prog.after > prog.before ? ' · LEVEL UP!' : ''}
    <span class="xpbar"><i id="xpFill" style="width:${startPct}%"></i></span>
    ${prog.unlocked.map((t) => `<div class="unlock">🔓 ${t}</div>`).join('')}</div>`;
}

// One piece of advice based on what actually cost the player the most this run.
export function adviceFor(st) {
  const items = [
    { cost: st.guestsLost * 3, text: `${st.guestsLost} guest${st.guestsLost === 1 ? '' : 's'} walked out. Run to 🔔 cars first: they pay more and add more time.` },
    { cost: st.keysLost * 3, text: `${st.keysLost} dropped-off car${st.keysLost === 1 ? '' : 's'} sat too long. Watch the countdown by the 🔑 and get there before it empties.` },
    { cost: st.crashes * 1.5, text: `${st.crashes} crash${st.crashes === 1 ? '' : 'es'} bled your combo meter. Ease off near parked cars, or pick Bumper Guards.` },
    { cost: st.comboLost * 2.5, text: `Your combo dropped ${st.comboLost} time${st.comboLost === 1 ? '' : 's'}. Park again before the meter empties to keep the chain.` },
  ].filter((i) => i.cost > 0).sort((a, b) => b.cost - a.cost);
  if (!items.length && st.parked + st.delivered === 0) return 'Nothing parked this time. Run to the 🔑 car, press E, and drive into the glowing bay.';
  return items.length ? items[0].text : 'A clean run: no crashes, no walk-outs. Try a later shift for a tougher test.';
}

/* ---------- Locker: buy and equip level-unlocked cosmetics ---------- */
export function applyCosmetics() { setBayTheme(equippedItem('bay', BAY_THEMES)); }

const ITEM_ICONS = { hat: { cap: '🧢', tophat: '🎩', beret: '🎨', crown: '👑' }, horn: { classic: '📯', beep: '📢', trumpet: '🎺' } };
const hexCss = (n) => '#' + n.toString(16).padStart(6, '0');

function itemPreview(kind, it) {
  if (kind === 'outfit') return `<span class="pv pv-outfit" style="--a:${hexCss(it.coat)};--b:${hexCss(it.trim)}"></span>`;
  if (kind === 'bay') return `<span class="pv pv-bay" style="--a:${hexCss(it.color)}"></span>`;
  if (kind === 'confetti') return `<span class="pv pv-confetti">${it.colors.map((color, i) => `<i style="background:${color};--i:${i}"></i>`).join('')}</span>`;
  return `<span class="pv pv-emoji">${(ITEM_ICONS[kind] && ITEM_ICONS[kind][it.id]) || '🎁'}</span>`;
}

function showLocker() {
  const li = levelInfo();
  const handlers = { lockBack: showTitle };
  const section = (title, kind, list) => `<section class="locker-section"><h3>${title}</h3><div class="item-grid">${list.map((it) => {
    const owned = isOwned(kind, it);
    const on = owned && equippedItem(kind, list).id === it.id;
    const reached = isUnlocked(it), price = itemPrice(it);
    const id = `lk_${kind}_${it.id}`;
    let state, label, meta;
    if (owned) {
      state = on ? ' on' : '';
      label = on ? (kind === 'horn' ? 'Equipped · Hold' : 'Equipped ✓') : 'Equip';
      meta = it.level > 1 ? 'OWNED' : 'STARTER';
      if (!on || kind === 'horn') handlers[id] = () => {
        if (on) return;
        equip(kind, it.id); applyCosmetics(); showLocker();
      };
    } else if (reached) {
      state = ' buy'; label = `Buy · 🪙 ${price}`; meta = 'UNLOCKED · READY TO BUY';
      handlers[id] = () => {
        const result = purchaseItem(kind, it.id);
        if (!result.ok) {
          toast(result.reason === 'funds' ? `Earn ${price - save.coins} more coins for ${it.name}.` : 'Not available yet.');
          return;
        }
        equip(kind, it.id); applyCosmetics(); audio.play('jar');
        toast(`${it.name} bought and equipped!`);
        updateBestLine(); showLocker();
      };
    } else {
      state = ' locked'; label = `🔒 Level ${it.level}`; meta = `REACH LEVEL ${it.level} TO BUY`;
    }
    const hornPreview = kind === 'horn' ? ` data-horn-preview="${it.id}" title="Hold to preview; release to stop"` : '';
    return `<article class="item-card${state}">${itemPreview(kind, it)}<b class="item-name">${it.name}</b><span class="item-meta">${meta}</span>
      <button class="item-btn" id="${id}"${hornPreview}${state === ' locked' || (on && kind !== 'horn') ? ' disabled' : ''}>${label}</button></article>`;
  }).join('')}</div></section>`;
  const paints = PAINTS.map((paint) => {
    const open = !paint.level || paint.level <= li.level;
    return `<span class="paint-chip${open ? '' : ' off'}"><span class="swatch" style="background:${hexCss(paint.color)}"></span>${open ? '' : `🔒 Lv ${paint.level} · `}${paint.name}</span>`;
  }).join('');
  showCard(`
    <div class="hero-eyebrow">VALET LOCKER · LEVEL ${li.level}</div>
    <h1>Your<br><em>locker.</em></h1>
    <p>Level up to unlock new gear, then buy it with coins from your shifts.</p>
    <div class="wallet-card"><span>YOUR COINS</span><b>🪙 ${save.coins}</b><small>Valet level ${li.level} · ${li.into}/${li.need} XP</small></div>
    <div class="lockers">
      ${section('UNIFORM', 'outfit', OUTFITS)}
      ${section('VALET HAT', 'hat', HATS)}
      ${section('BAY LINES', 'bay', BAY_THEMES)}
      ${section('CONFETTI', 'confetti', CONFETTI)}
      ${section('CAR HORN (press H when driving)', 'horn', HORNS)}
      <section class="locker-section"><h3>CAR PAINTS · APPEAR ON THE LOT AUTOMATICALLY</h3><div class="paint-row">${paints}</div></section>
    </div>
    <button class="play ghost" id="lockerCompanions">🪙 Companion shop</button>
    <button class="play ghost" id="lockBack">Back</button>`, { ...handlers, lockerCompanions: showCompanionShop });
  ui.hero.querySelectorAll('[data-horn-preview]').forEach((button) => {
    const start = (event) => {
      if (button.disabled) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      audio.startHorn(button.dataset.hornPreview);
    };
    const stop = () => audio.stopHorn();
    button.addEventListener('pointerdown', start);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((event) => button.addEventListener(event, stop));
  });
}

export function showCompanionShop() {
  const handlers = { petBack: showTitle };
  const equipped = companionById(save.equippedCompanion);
  const cards = COMPANIONS.map((pet) => {
    const owned = save.ownedCompanions.includes(pet.id);
    const isEquipped = save.equippedCompanion === pet.id;
    const canAfford = save.coins >= pet.price;
    const id = `pet_${pet.id}`;
    const bond = bondOf(pet.id), tier = bondTier(bond);
    handlers[id] = () => {
      if (owned) {
        if (isEquipped) return;
        equipCompanion(pet.id);
        toast(`${pet.name} is coming along!`);
      } else {
        const result = purchaseCompanion(pet.id);
        if (!result.ok) {
          toast(result.reason === 'funds' ? `Earn ${pet.price - save.coins} more coins for ${pet.name}.` : 'That companion is already yours.');
          return;
        }
        equipCompanion(pet.id);
        toast(`${pet.name} joined your valet team!`);
      }
      track('companion_equipped', { pet: pet.id, adopted: !owned });
      updateBestLine();
      showCompanionShop();
    };
    const action = isEquipped ? 'Equipped ✓' : owned ? 'Equip companion' : canAfford ? `Adopt · 🪙 ${pet.price}` : `Need 🪙 ${pet.price - save.coins} more`;
    return `<article class="companion-card${isEquipped ? ' equipped' : ''}">
      <div class="companion-avatar" aria-hidden="true">${pet.icon}</div>
      <div class="companion-copy"><h2>${pet.name}</h2><p>${pet.description} “${pet.voice.perfect[0]}”</p><span class="companion-price">${owned ? `OWNED · 💛 ${bond}${tier ? ` · ${BOND_PERKS[tier]}` : ''}` : `🪙 ${pet.price}`}</span></div>
      <button class="companion-action${isEquipped ? ' selected' : ''}" id="${id}"${isEquipped || (!owned && !canAfford) ? ' disabled' : ''}>${action}</button>
    </article>`;
  }).join('');
  handlers.petToggle = () => {
    const enabled = setCompanionsEnabled(!save.companionsEnabled);
    toast(enabled ? 'Companions will join your next shift.' : 'Companions are turned off.');
    showCompanionShop();
  };
  if (equipped) handlers.petUnequip = () => { equipCompanion(null); updateBestLine(); showCompanionShop(); };
  showCard(`<div class="hero-eyebrow">NOCTURNE VALET CLUB · COMPANIONS</div>
    <h1 style="font-size:clamp(34px,6vw,50px)">Bring a <em>buddy.</em></h1>
    <p>Earn coins from shifts, adopt a companion, then equip it to join your valet team. Press F or tap your buddy to pet it: bond unlocks more tricks, a gold collar and a party hat. You can turn companions off any time.</p>
    <div class="wallet-card"><span>YOUR COINS</span><b>🪙 ${save.coins}</b><small>${save.ownedCompanions.length}/${COMPANIONS.length} companions collected${equipped ? ` · ${equipped.name} ${save.companionsEnabled ? 'equipped' : 'equipped, currently off'}` : ' · No companion equipped'}</small></div>
    <button class="play ghost" id="petToggle" aria-pressed="${save.companionsEnabled}">Companions: ${save.companionsEnabled ? 'ON · Turn off' : 'OFF · Turn on'}</button>
    <div class="companion-shop">${cards}</div>
    ${equipped ? '<button class="play ghost" id="petUnequip">Unequip companion</button>' : ''}
    <button class="play ghost" id="petBack">Back</button>`, handlers);
}

function showCompanionLab() {
  const currentShift = Number($('#debugShiftNo')?.value);
  const defaultShift = Number.isInteger(currentShift) && currentShift >= 1 && currentShift <= 9999 ? currentShift : 1;
  const handlers = { companionLabBack: showTitle };
  const cards = COMPANIONS.map((pet) => {
    const id = `testCompanion_${pet.id}`;
    handlers[id] = () => {
      const shiftNo = Number($('#companionTestShiftNo')?.value);
      if (!Number.isInteger(shiftNo) || shiftNo < 1 || shiftNo > 9999) {
        toast('Enter a shift number from 1 to 9999.');
        return;
      }
      setDebugCompanion(pet.id);
      startRush({ shiftNo, debugRun: true });
    };
    return `<article class="companion-card">
      <div class="companion-avatar" aria-hidden="true">${pet.icon}</div>
      <div class="companion-copy"><h2>${pet.name}</h2><p>${pet.description}</p><span class="companion-price">DEBUG TEST · NO PURCHASE</span></div>
      <button class="companion-action" id="${id}">Test ${pet.name}</button>
    </article>`;
  }).join('');
  showCard(`<div class="hero-eyebrow">DEBUG TOOLS · COMPANION LAB</div>
    <h1 style="font-size:clamp(34px,6vw,50px)">Test a <em>companion.</em></h1>
    <p>Choose any companion and launch a non-saving test shift. It won’t change your coins or shop ownership.</p>
    <div class="debug-shift"><label for="companionTestShiftNo">TEST SHIFT #</label><input id="companionTestShiftNo" type="number" min="1" max="9999" step="1" value="${defaultShift}"></div>
    <div class="companion-shop">${cards}</div>
    <button class="play ghost" id="companionLabBack">Back</button>`, handlers);
}

export function showCard(html, handlers) {
  document.body.classList.add('menu');
  ui.overlay.classList.remove('title');
  ui.hero.innerHTML = html;
  ui.hero.scrollTop = 0;
  ui.overlay.scrollTop = 0;
  // Give the main shop and shift-selection menus a consistent, easy-to-reach back control.
  const backKey = ['garageBack', 'lockBack', 'petBack', 'lvBack', 'sceneLabBack', 'companionLabBack'].find((id) => handlers[id]);
  if (backKey) {
    ui.hero.classList.add('menu-has-back');
    ui.hero.insertAdjacentHTML('afterbegin', '<button class="menu-back" id="menuBack" type="button" aria-label="Go back">← <span>Back</span></button>');
    handlers.menuBack = handlers[backKey];
  } else ui.hero.classList.remove('menu-has-back');
  ui.overlay.classList.remove('hide');
  for (const [id, fn] of Object.entries(handlers)) {
    document.getElementById(id).addEventListener('click', () => { audio.ensure(); fn(); });
  }
}

export function refreshDaily() {
  const now = Date.now();
  const plan = dailyPlan(now);
  const tomorrow = tomorrowPlan(now);
  const record = save.daily[plan.date];
  const ticket = $('#dailyPlay');
  if (ticket) {
    const status = record?.won ? '✓ Replay' : '+' + DAILY_COINS + ' coins';
    const preview = record?.won ? 'Tomorrow · ' + tomorrow.name + ' · ' + tomorrow.target + '+ jobs' :
      'First bay ' + bayNumber(plan.bays[0]) + ' · New course at 00:00 UTC';
    const label = '<b>Daily · ' + plan.name + '<span class="daily-prize">' + status + '</span></b>' +
      '90s · Beat the rival with ' + plan.target + '+ jobs' + (record ? ' · Best ' + record.best : '') +
      '<small>' + preview + '</small>';
    if (ticket.dataset.label !== label) {
      ticket.innerHTML = label;
      ticket.dataset.label = label;
    }
  }
  const retry = document.querySelector('[data-daily-date]');
  if (retry) {
    const changed = retry.dataset.dailyDate !== plan.date;
    retry.textContent = changed ? 'Play today · ' + plan.name : 'Replay daily →';
    const next = changed ? plan : tomorrow;
    $('#dailyNext').textContent = (changed ? 'Now available' : 'Tomorrow at 00:00 UTC') + ' · ' + next.name +
      ' · ' + next.target + '+ jobs · First bay ' + bayNumber(next.bays[0]);
  }
}

export function showGarage() {
  const cards=fleet.map((car,i)=>{
    const owned=save.garage.includes(car.id);
    return '<div class="garage-car'+(owned?' found':'')+'"><span>'+ (owned?car.icon:'?')+'</span><div><b>'+
      (owned?car.name:'Mystery car '+(i+1))+'</b><small>'+
      (owned?car.tip:'Look for the second arrival in Shift '+(i+1))+'</small></div></div>';
  }).join('');
  showCard('<div class="hero-eyebrow">NOCTURNE · VEHICLE COLLECTION</div><h1>Crazy <em>Garage</em></h1>'+
    '<p>Park or return a special car to collect it. '+save.garage.length+' / '+fleet.length+' found.</p>'+
    '<div class="garage-grid">'+cards+'</div><button class="play ghost" id="garageBack">Main menu</button>', {garageBack:showTitle});
}

export function updateBestLine() {
  const garage=$('#garage');
  if (garage) garage.textContent='Crazy Garage · '+save.garage.length+'/'+fleet.length;
  refreshDaily();
  const goal = companionGoal();
  const pet = $('#petGoal');
  if (pet) pet.textContent = goal ? goal.name + (goal.left ? ' · ' + goal.left + ' coins to adopt' : ' · Ready to adopt') : '';
  const el = $('#bestLine');
  if (!el) return;
  const parts = [];
  if (G.best > 0) parts.push(`Memory score ${G.best}`);
  if (totalStars() > 0) parts.push(`Duel ★ ${totalStars()}/${LEVELS.length * 3}`);
  el.textContent = parts.length ? `Best night: ${parts.join(' · ')}` : '';

  const li = levelInfo();
  const prof = $('#profileLine');
  if (prof) {
    prof.innerHTML = `Valet level ${li.level} · ${li.into}/${li.need} XP<span class="xpbar"><i style="width:${Math.round(li.into / li.need * 100)}%"></i></span>`;
  }
  const wallet = $('#walletBalance');
  if (wallet) wallet.textContent = String(save.coins);
}

// Restores the original title screen (used by "Main menu").
export function showTitle() {
  cleanClub();
  rush.club = null;
  setDebugCompanion(null);
  G.running = false;
  G.paused = false;
  G.mode = 'classic';
  rush.sceneLab = false;
  rush.daily = null;
  applyModeHud();
  G.phase = 'arrival';
  tutorial.on = false;
  document.body.dataset.help = '';
  const timeLabel = document.getElementById('timeLabel');
  if (timeLabel) timeLabel.textContent = 'TIME';
  rush.picking = false;
  audio.menuMusic();
  platform.gameplayStop();
  applyLevelLayout(null);
  resetLot();
  seedCars(2, false);
  document.body.classList.add('menu');
  ui.overlay.classList.add('title');
  ui.overlay.classList.remove('hide');
  ui.hero.innerHTML = TITLE_HTML;
  bindTitle();
  updateBestLine();
}

function buildPause() {
  G.pauseOverlay = document.createElement('div');
  G.pauseOverlay.className = 'overlay hide';
  G.pauseOverlay.innerHTML = `<div class="hero"><div class="hero-eyebrow">NOCTURNE HOTEL · ON BREAK</div><h1>Shift <em>paused.</em></h1><p>The guests can wait a moment. Your clock is stopped.</p><button class="play" id="resume">Resume</button><p class="steer-label">STEERING LAYOUT</p><button class="play ghost" id="steerWheel" aria-pressed="false">Steering Wheel</button><button class="play ghost" id="pauseSteerButtons" aria-pressed="false">Steering Buttons ◀ ▶</button><button class="play ghost" id="skipTut" style="display:none">Skip tutorial</button><button class="play ghost" id="pauseSceneLab" style="display:none">Choose another scene</button>${haptics.supported ? '<button class="play ghost" id="hapticsToggle">Haptics</button>' : ''}<fieldset class="mix"><legend>Sound mix</legend>${['music','engine','effects'].map(k=>`<label>${k}<input type="range" min="0" max="100" value="${audio.levels[k]}" data-mix="${k}"><output>${audio.levels[k]}%</output></label>`).join('')}</fieldset><details class="sound-credits"><summary>Sound credits</summary>
        Original arcade motors · Valet Panic. <a href="./assets/sounds/CREDITS.txt" target="_blank" rel="noopener">Sources and licenses</a></details><button class="play ghost" id="pauseMenu">Main menu</button><div class="hero-foot">P OR THE PAUSE BUTTON TO RESUME</div></div>`;
  document.body.appendChild(G.pauseOverlay);
  for (const slider of G.pauseOverlay.querySelectorAll('[data-mix]')) {
    slider.addEventListener('input',()=>{
      audio.setLevel(slider.dataset.mix,slider.valueAsNumber);
      slider.nextElementSibling.value=slider.value+'%';
    });
  }
  const vibration = G.pauseOverlay.querySelector('#hapticsToggle');
  if (vibration) {
    const render = () => {
      vibration.textContent = haptics.enabled ? 'Haptics on' : 'Haptics off';
      vibration.setAttribute('aria-pressed', String(haptics.enabled));
    };
    render();
    vibration.addEventListener('click', () => { haptics.toggleHaptics(); render(); });
  }
  G.pauseOverlay.querySelector('#resume').addEventListener('click', () => setPaused(false));
  G.pauseOverlay.querySelector('#steerWheel').addEventListener('click', () => {
    setSteerMode('wheel');
    renderSteerOptions();
  });
  G.pauseOverlay.querySelector('#pauseSteerButtons').addEventListener('click', () => {
    setSteerMode('buttons');
    renderSteerOptions();
  });
  G.pauseOverlay.querySelector('#pauseMenu').addEventListener('click', () => {
    G.pauseOverlay.classList.add('hide');
    G.paused = false;
    audio.pause(false);
    keys.clear();
    showTitle();
  });
  G.pauseOverlay.querySelector('#pauseSceneLab').addEventListener('click', () => {
    G.pauseOverlay.classList.add('hide');
    G.paused = false;
    audio.pause(false);
    keys.clear();
    showSceneLab();
  });
  G.pauseOverlay.querySelector('#skipTut').addEventListener('click', () => {
    G.pauseOverlay.classList.add('hide');
    G.paused = false;
    audio.pause(false);
    finishTutorial(true);
  });
}

function renderSteerOptions() {
  if (!G.pauseOverlay) return;
  const buttons = getSteerMode() === 'buttons';
  G.pauseOverlay.querySelector('#steerWheel').setAttribute('aria-pressed', String(!buttons));
  G.pauseOverlay.querySelector('#pauseSteerButtons').setAttribute('aria-pressed', String(buttons));
}

export function setPaused(p) {
  if (!G.running || p === G.paused || rush.picking) return;   // the perk picker owns the pause while it is open
  releaseHorn();
  if (p) haptics.stopPulse();
  G.paused = p;
  keys.clear();
  cancelPeek();
  track(p ? 'pause' : 'resume');
  if (p) platform.gameplayStop(); else platform.gameplayStart();
  if (!G.pauseOverlay) buildPause();
  G.pauseOverlay.classList.toggle('hide', !p);
  G.pauseOverlay.querySelector('#skipTut').style.display = tutorial.on ? '' : 'none';
  renderSteerOptions();
  G.pauseOverlay.querySelector('#pauseSceneLab').style.display = rush.sceneLab ? '' : 'none';
  audio.pause(p, true);
}

export function addPauseUI() {
  const b = document.createElement('button');
  b.className = 'sound';
  b.id = 'pauseBtn';
  b.setAttribute('aria-label', 'Pause');
  b.textContent = '❚❚';
  b.style.fontSize = '15px';
  ui.soundBtn.parentNode.insertBefore(b, ui.soundBtn);
  b.addEventListener('click', () => setPaused(true));

  // Tab hidden -> pause. (Window blur no longer pauses, so clicking devtools is fine.)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { setPaused(true); audio.pause(true); }
    else audio.pause(G.paused, true);
  });
}

export function setTitleButtons(savesReady = true) {
  const ready = !titleLoadError && savesReady && modelCache.size > 0;
  const waiting = titleLoadError || 'Loading…';
  const a = $('#start'), b = $('#startRush');
  const log = $('#logBtn');
  const sceneLab = $('#sceneLabBtn');
  const debugShiftPanel = $('#debugShiftPanel');
  const debugShiftGo = $('#debugShiftGo');
  const companionLabBtn = $('#companionLabBtn');
  const debug = debugEnabled;
  if (a) a.textContent = ready ? 'Memory' : waiting;
  const fresh = !tut.rushDone && nextShiftNumber() === 1;
  ui.overlay.classList.toggle('first-visit', fresh && !debug);
  if (b) b.textContent = ready ? (fresh ? 'Play first shift' : 'Continue · Shift ' + nextShiftNumber()) : waiting;
  const desc = ui.overlay.querySelector('.mode-desc');
  if (desc) {
    const n = nextShiftNumber();
    desc.textContent = fresh ? '3 CARS · BEAT THE RIVAL' : (LEVELS[n-1] || generateEndlessShift(n)).name;
  }
  document.querySelectorAll('#start, #dailyPlay, #startRush, #tutorialBtn, #levelsBtn, #locker, #garage, #companions, #logBtn, #sceneLabBtn, #debugShiftGo, #companionLabBtn')
    .forEach((el) => { el.disabled = !ready; });
  if (log) log.hidden = !debug;
  if (sceneLab) sceneLab.hidden = !debug;
  if (debugShiftPanel) debugShiftPanel.hidden = !debug;
  if (companionLabBtn) companionLabBtn.hidden = !debug;
}

export function setTitleLoadError(message) {
  titleLoadError = message;
  setTitleButtons(false);
}

// Continue the campaign ladder, then keep moving forward through generated shifts.
function nextShiftOptions() {
  const shiftNo = nextShiftNumber();
  return shiftNo > LEVELS.length ? { shiftNo } : { level: shiftNo };
}

// Playtest helper: copies every logged run plus a per-shift summary as JSON, so star goals can be tuned from real sessions.
function copyPlaytestLog() {
  const txt = JSON.stringify({ events: diagnostics(), summary: runLogSummary(), runs: save.runLog }, null, 1);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast(`Copied ${save.runLog.length} runs to the clipboard`), () => { window.prompt('Copy the playtest log:', txt); });
  } else window.prompt('Copy the playtest log:', txt);
}

export function bindTitle() {
  setTitleButtons();
  const tools=ui.hero.querySelector('.lab-toggle');
  if(tools && debugEnabled){
    tools.hidden=false;
    tools.addEventListener('click',()=>{
      ui.overlay.scrollTop=ui.overlay.scrollHeight;
      if(document.body.dataset.touch!=='true') $('#debugShiftNo')?.select();
    });
  }
  const on = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('click', fn); };
  on('#start', () => { audio.ensure(); start(); });
  on('#dailyPlay', () => { audio.ensure(); startRush({ daily: true }); });
  on('#startRush', () => {
    if (titleLoadError) return;
    audio.ensure();
    if (tut.rushDone || nextShiftNumber() > 1) {
      track('campaign_resume', { nextShift: nextShiftNumber() });
      startRush(nextShiftOptions());
    }
    else startRush({ tutorial: true, opening: true });
  });
  on('#tutorialBtn', () => { audio.ensure(); startRush({ tutorial: true }); });
  on('#locker', showLocker);
  on('#companions', showCompanionShop);
  on('#garage',showGarage);
  on('#logBtn', copyPlaytestLog);
  on('#levelsBtn', () => { audio.ensure(); showLevelSelect(); });
  on('#sceneLabBtn', () => { audio.ensure(); showSceneLab(); });
  on('#companionLabBtn', () => { audio.ensure(); showCompanionLab(); });
  on('#debugShiftGo', () => {
    const shiftNo = Number($('#debugShiftNo')?.value);
    if (!Number.isInteger(shiftNo) || shiftNo < 1 || shiftNo > 9999) {
      toast('Enter a shift number from 1 to 9999.');
      return;
    }
    audio.ensure();
    startRush({ shiftNo, debugRun: true });
  });
  $('#debugShiftNo')?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') $('#debugShiftGo')?.click();
  });
}

// Unlocked-only campaign selection remains unchanged; the scene lab is an explicit, non-recording test path.
export function showSceneLab() {
  showTitle();
  applyLevelLayout(null);
  const handlers = { sceneLabBack: showTitle };
  const cards = LEVELS.map((lv) => {
    const id = `scene_${lv.id}`;
    handlers[id] = () => startRush({ level: lv.id, sceneLab: true });
    const mods = levelMods(lv).map((m) => `<span class="mod">${m.icon} ${m.name}</span>`).join('');
    return `<button class="lvl-card" id="${id}">
      <b><i>${lv.id}</i>${lv.name}</b>
      <span class="tag">📍 ${venueName(lv.id)} · ${lv.tagline}</span>
      <div class="mods">${mods}</div>
      <div class="meta"><span>Scene &amp; parking layout</span><span>${lv.bays.length} bays</span></div></button>`;
  }).join('');
  showCard(`
    <div class="hero-eyebrow">DEVELOPER PLAYTEST · NO CAMPAIGN PROGRESS</div>
    <h1 style="font-size:clamp(34px,6vw,50px)">Scene <em>lab.</em></h1>
    <p style="font-size:16px">Every venue is available. Test the full shift with the rival valet; runs here do not affect stars, scores, XP, or saves. Pause to return and pick another scene.</p>
    <div class="levels">${cards}</div>
    <button class="play ghost" id="sceneLabBack">Back</button>`, handlers);
}

// Level select: every shift with its stars, best score and what makes it different.
export function showLevelSelect(requestedPage = null) {
  applyLevelLayout(null);
  const handlers = { lvBack: showTitle };
  const nextShift = nextShiftNumber();
  const pageStart = Math.max(1, Math.floor(((requestedPage || nextShift) - 1) / 10) * 10 + 1);
  const pageEnd = pageStart + 9;
  const endlessUnlocked = isEndlessUnlocked();
  const mastery = LEVELS.find(lv => levelStars(lv.id) > 0 && levelStars(lv.id) < 3);
  if (mastery) handlers.mastery = () => startRush({ level: mastery.id });
  if (endlessUnlocked) handlers.endless = () => startRush({ shiftNo: nextShift });
  const cards = Array.from({ length: 10 }, (_, index) => pageStart + index).map((shiftNo) => {
    const authored = shiftNo <= LEVELS.length;
    const lv = authored ? LEVELS.find((item) => item.id === shiftNo) : generateEndlessShift(shiftNo);
    const record = authored ? save.levels[shiftNo] : save.endless[String(shiftNo)];
    const st = authored ? levelStars(shiftNo) : (record?.stars || 0);
    const best = authored ? levelBest(shiftNo) : (record?.best || 0);
    const open = authored ? isLevelUnlocked(shiftNo) : endlessUnlocked && shiftNo <= nextShift;
    const isNext = open && shiftNo === nextShift;
    const id = `shift_${shiftNo}`;
    if (open) handlers[id] = () => startRush(authored ? { level: shiftNo } : { shiftNo });
    const mods = open ? levelMods(lv).map((m) => `<span class="mod">${m.icon} ${m.name}</span>`).join('') : '';
    const lockedText = authored
      ? 'Earn a star on the previous shift to unlock.'
      : endlessUnlocked ? `Clear shift ${shiftNo - 1} to unlock.` : 'Earn a star on every venue to unlock.';
    const detail = open
      ? `${venueName(lv.id)} · ${lv.challengeName ? `${lv.challengeName} · ` : ''}${lv.tagline}`
      : lockedText;
    return `<button class="lvl-card${isNext ? ' next' : ''}" id="${id}"${open ? '' : ' disabled'}>
      <img class="venue-photo" src="./assets/ui/venue-${lv.id}.webp" alt="" loading="lazy">
      <b><i>${shiftNo}</i>${lv.name}</b>
      <span class="tag">${detail}</span>
      <div class="mods">${mods}</div>
      <div class="meta"><span class="st">${[1, 2, 3].map((i) => `<span class="${i <= st ? 'on' : ''}">★</span>`).join('')}</span>
      <span>${open ? (best ? `Best score ${best}${Number.isInteger(record?.bestMargin) ? ' · Best margin ' + (record.bestMargin > 0 ? '+' : '') + record.bestMargin : ''}` : `${lv.secs}s`) : '🔒'}</span></div></button>`;
  }).join('');
  if (pageStart > 1) handlers.shiftsPrev = () => showLevelSelect(pageStart - 10);
  handlers.shiftsNext = () => showLevelSelect(pageStart + 10);
  showCard(`
    <div class="hero-eyebrow">SHIFT PROGRESS · ★ ${totalStars()} / ${LEVELS.length * 3}</div>
    <h1 style="font-size:clamp(34px,6vw,50px)">Pick a <em>shift.</em></h1>
    <p style="font-size:16px">Choose a shift. Earn a star to unlock the next one. New generated shifts continue beyond the first ten.</p>
    <div class="replay-options">
      ${mastery ? '<button id="mastery">Aim for ★★★ · ' + mastery.name + '</button>' : ''}
      ${endlessUnlocked ? '<button id="endless">Endless · Shift ' + nextShift + '</button>' : ''}
    </div>
    <div class="levels">${cards}</div>
    <nav class="shift-pages" aria-label="Shift pages">
      ${pageStart > 1 ? '<button class="shift-page-btn" id="shiftsPrev">← Previous 10</button>' : '<span class="shift-page-spacer"></span>'}
      <span class="shift-page-label">Shifts ${pageStart}–${pageEnd}</span>
      <button class="shift-page-btn" id="shiftsNext">Next 10 →</button>
    </nav>
    <button class="play ghost" id="lvBack">Back</button>`, handlers);
}
