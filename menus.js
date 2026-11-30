// Screens: title, locker, level select, pause, end-card helpers and the title-screen button bindings.
import { resetLot, seedCars } from './cars.js';
import { start } from './classic.js';
import { BAY_THEMES, CONFETTI, HATS, HORNS, levelMods, LEVELS, OUTFITS, PAINTS } from './config.js';
import { $, applyModeHud, audio, modelCache, TITLE_HTML, toast, ui } from './core.js';
import { BOND_PERKS, bondTier, COMPANIONS } from './economy.js';
import { cancelPeek, getSteerMode, setSteerMode } from './input.js';
import * as platform from './platform.js';
import { bondOf, equip, equipCompanion, equippedCompanion, equippedItem, isEndlessUnlocked, isLevelUnlocked, isUnlocked, levelBest, levelInfo, levelStars, nextShiftNumber, purchaseCompanion, runLogSummary, save, setDebugCompanion, totalStars } from './progress.js';
import { applyLevelLayout } from './shifts-world.js';
import { finishTutorial, startRush } from './shifts.js';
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

/* ---------- Locker: equip what you unlock ---------- */
export function applyCosmetics() { setBayTheme(equippedItem('bay', BAY_THEMES)); }

function showLocker() {
  const li = levelInfo();
  const handlers = { lockBack: showTitle };
  const row = (title, kind, list) => `<div><h3>${title}</h3><div class="chips">${list.map((it) => {
    const open = isUnlocked(it);
    const on = equippedItem(kind, list).id === it.id;
    const id = `eq_${kind}_${it.id}`;
    if (open) handlers[id] = () => { equip(kind, it.id); applyCosmetics(); if (kind === 'horn') audio.play('honk', 0, it.id); showLocker(); };
    return `<button class="chip${on ? ' on' : ''}" id="${id}"${open ? '' : ' disabled'}>${open ? '' : `🔒 Lv ${it.level} · `}${it.name}${on ? ' ✓' : ''}</button>`;
  }).join('')}</div></div>`;
  const paints = PAINTS.filter((p) => p.level).map((p) => {
    const open = p.level <= li.level;
    return `<span class="chip" style="opacity:${open ? 1 : 0.45};cursor:default"><span class="swatch" style="background:#${p.color.toString(16).padStart(6, '0')}"></span>${open ? '' : `🔒 Lv ${p.level} · `}${p.name}</span>`;
  }).join('');
  showCard(`
    <div class="hero-eyebrow">VALET LOCKER · LEVEL ${li.level}</div>
    <h1>Your<br><em>locker.</em></h1>
    <p>Earn XP from every run to unlock uniforms, bay lines, confetti and new car paints.</p>
    <div class="lockers">
      ${row('UNIFORM', 'outfit', OUTFITS)}
      ${row('BAY LINES', 'bay', BAY_THEMES)}
      ${row('CONFETTI', 'confetti', CONFETTI)}
      ${row('VALET HAT', 'hat', HATS)}
      ${row('CAR HORN (press H when driving)', 'horn', HORNS)}
      <div><h3>CAR PAINTS (appear on the lot automatically)</h3><div class="chips">${paints}</div></div>
    </div>
    <button class="play ghost" id="lockerCompanions">🪙 Companion shop</button>
    <button class="play ghost" id="lockBack">Back</button>`, handlers);
  document.getElementById('lockerCompanions')?.addEventListener('click', () => showCompanionShop());
}

export function showCompanionShop() {
  const handlers = { petBack: showTitle };
  const equipped = equippedCompanion();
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
  if (equipped) handlers.petUnequip = () => { equipCompanion(null); updateBestLine(); showCompanionShop(); };
  showCard(`<div class="hero-eyebrow">NOCTURNE VALET CLUB · COMPANIONS</div>
    <h1 style="font-size:clamp(34px,6vw,50px)">Bring a <em>buddy.</em></h1>
    <p>Earn coins from shifts, adopt a companion, then equip it to follow your valet around the lot. Press F or tap your buddy to pet it: bond unlocks more tricks, a gold collar and a party hat.</p>
    <div class="wallet-card"><span>YOUR COINS</span><b>🪙 ${save.coins}</b><small>${save.ownedCompanions.length}/${COMPANIONS.length} companions collected${equipped ? ` · ${equipped.name} equipped` : ' · No companion equipped'}</small></div>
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
  ui.overlay.classList.remove('hide');
  for (const [id, fn] of Object.entries(handlers)) {
    document.getElementById(id).addEventListener('click', () => { audio.ensure(); fn(); });
  }
}

export function updateBestLine() {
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
  if (wallet) wallet.textContent = `🪙 ${save.coins}`;
}

// Restores the original title screen (used by "Main menu").
export function showTitle() {
  setDebugCompanion(null);
  G.running = false;
  G.paused = false;
  G.mode = 'classic';
  rush.sceneLab = false;
  applyModeHud();
  G.phase = 'arrival';
  tutorial.on = false;
  const timeLabel = document.getElementById('timeLabel');
  if (timeLabel) timeLabel.textContent = 'TIME';
  rush.picking = false;
  audio.musicStop(0.5);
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
  G.pauseOverlay.innerHTML = `<div class="hero"><div class="hero-eyebrow">NOCTURNE HOTEL · ON BREAK</div><h1>Shift <em>paused.</em></h1><p>The guests can wait a moment. Your clock is stopped.</p><button class="play" id="resume">Resume</button><p class="steer-label">STEERING LAYOUT</p><button class="play ghost" id="steerWheel" aria-pressed="false">Steering Wheel</button><button class="play ghost" id="steerButtons" aria-pressed="false">Steering Buttons ◀ ▶</button><button class="play ghost" id="skipTut" style="display:none">Skip tutorial</button><button class="play ghost" id="pauseSceneLab" style="display:none">Choose another scene</button><button class="play ghost" id="pauseMenu">Main menu</button><div class="hero-foot">P OR THE PAUSE BUTTON TO RESUME</div></div>`;
  document.body.appendChild(G.pauseOverlay);
  G.pauseOverlay.querySelector('#resume').addEventListener('click', () => setPaused(false));
  G.pauseOverlay.querySelector('#steerWheel').addEventListener('click', () => {
    setSteerMode('wheel');
    renderSteerOptions();
  });
  G.pauseOverlay.querySelector('#steerButtons').addEventListener('click', () => {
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
  G.pauseOverlay.querySelector('#steerButtons').setAttribute('aria-pressed', String(buttons));
}

export function setPaused(p) {
  if (!G.running || p === G.paused || rush.picking) return;   // the perk picker owns the pause while it is open
  G.paused = p;
  keys.clear();
  cancelPeek();
  if (p) platform.gameplayStop(); else platform.gameplayStart();
  if (!G.pauseOverlay) buildPause();
  G.pauseOverlay.classList.toggle('hide', !p);
  G.pauseOverlay.querySelector('#skipTut').style.display = tutorial.on ? '' : 'none';
  renderSteerOptions();
  G.pauseOverlay.querySelector('#pauseSceneLab').style.display = rush.sceneLab ? '' : 'none';
  audio.pause(p);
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
    else if (!G.paused) audio.pause(false);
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
  const debug = new URLSearchParams(location.search).has('debug');
  if (a) a.textContent = ready ? 'Memory' : waiting;
  if (b) b.textContent = ready ? 'Duel' : waiting;
  document.querySelectorAll('#start, #startRush, #tutorialBtn, #levelsBtn, #locker, #companions, #logBtn, #sceneLabBtn, #debugShiftGo, #companionLabBtn')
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
  if (!save.runLog.length) { toast('No runs logged yet. Play a shift first.'); return; }
  const txt = JSON.stringify({ summary: runLogSummary(), runs: save.runLog }, null, 1);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(() => toast(`Copied ${save.runLog.length} runs to the clipboard`), () => { window.prompt('Copy the playtest log:', txt); });
  } else window.prompt('Copy the playtest log:', txt);
}

export function bindTitle() {
  setTitleButtons();
  const on = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('click', fn); };
  on('#start', () => { audio.ensure(); start(); });
  on('#startRush', () => { audio.ensure(); if (tut.rushDone) startRush(nextShiftOptions()); else startRush({ tutorial: true }); });   // the very first visit is the guided run
  on('#tutorialBtn', () => { audio.ensure(); startRush({ tutorial: true }); });
  on('#locker', showLocker);
  on('#companions', showCompanionShop);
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
export function showLevelSelect() {
  applyLevelLayout(null);
  const handlers = { lvBack: showTitle };
  let highlighted = false;
  const cards = LEVELS.map((lv) => {
    const open = isLevelUnlocked(lv.id);
    const st = levelStars(lv.id);
    const id = `lv_${lv.id}`;
    const isNext = open && st === 0 && !highlighted;
    if (isNext) highlighted = true;
    if (open) handlers[id] = () => startRush({ level: lv.id });
    const mods = open ? levelMods(lv).map((m) => `<span class="mod">${m.icon} ${m.name}</span>`).join('') : '';
    return `<button class="lvl-card${isNext ? ' next' : ''}" id="${id}"${open ? '' : ' disabled'}>
      <b><i>${lv.id}</i>${lv.name}</b>
      <span class="tag">${open ? `📍 ${venueName(lv.id)} · ${lv.tagline}` : 'Earn a star on the previous shift to unlock.'}</span>
      <div class="mods">${mods}</div>
      <div class="meta"><span class="st">${[1, 2, 3].map((i) => `<span class="${i <= st ? 'on' : ''}">★</span>`).join('')}</span>
      <span>${open ? (levelBest(lv.id) ? `Best score ${levelBest(lv.id)}` : lv.secs + 's') : '🔒'}</span></div></button>`;
  }).join('');
  const endlessUnlocked = isEndlessUnlocked();
  const endlessNo = nextShiftNumber();
  if (endlessUnlocked) handlers.endlessCareer = () => startRush({ shiftNo: endlessNo });
  const endlessCard = `<button class="lvl-card${endlessUnlocked ? (endlessNo === nextShiftNumber() ? ' next' : '') : ''}" id="endlessCareer"${endlessUnlocked ? '' : ' disabled'}>
    <b><i>∞</i>Endless Service</b>
    <span class="tag">${endlessUnlocked ? `Shift ${endlessNo} · Generated venue and challenge` : 'Earn a star on every venue to unlock unlimited shifts.'}</span>
    <div class="mods"><span class="mod">♾️ Rotating venues</span><span class="mod">🎲 New shift rules</span></div>
    <div class="meta"><span class="st">∞</span><span>${endlessUnlocked ? `Farthest shift ${save.career.bestShift || '—'}` : '🔒'}</span></div></button>`;
  showCard(`
    <div class="hero-eyebrow">CAMPAIGN + ENDLESS · ★ ${totalStars()} / ${LEVELS.length * 3}</div>
    <h1 style="font-size:clamp(34px,6vw,50px)">Pick a <em>shift.</em></h1>
    <p style="font-size:16px">Beat the rival to earn stars. Clear every venue to unlock an endless sequence of generated shifts.</p>
    <div class="levels">${cards}${endlessCard}</div>
    <button class="play ghost" id="lvBack">Back</button>`, handlers);
}
