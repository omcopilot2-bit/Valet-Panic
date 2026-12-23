import { pulse } from './haptics.js';
import { inWave, stopWave } from './panic-wave.js';
import { newClub, cleanClub, stepClub, clubJob, clubTip, secretArrival, rivalLine } from './club.js';
// Duel mode (the Shifts campaign): you are the valet on foot. Arrivals, parking, guest calls, hand-offs, combo and the closing-time ending. The HUD lives in hud.js, the results card in results.js, the rival in rival.js.
import * as THREE from 'three';
import { buildPlan, stepDrive } from './autodrive.js';
import { doorDistance, autoEnterDistance, autoEnterTime, bodyOffsets, CAR_BODY_RADIUS, carPathBlocked, carPathHitsCircle, circleVsCollider, circleVsParkingBox, separationNormal } from './collision.js';
import { disposeCar, prepareFleet, makeSecretCar, makeDailyCar, makeRandomCar, placeCar, resetLot, seedCars, updateTags } from './cars.js';
import { parkCar } from './classic.js';
import { angleDifference, BOUNDS, DOOR, dropPath, DROPOFF, duelGoals, exitPath, duelStars, EXIT_LANE_BACK, EXIT_LANE_FRONT, HANDOFF, HANDOFF_ANGLE, HANDOFF_YAW, LEVELS, MAX_LIVES, PARKED_HALF, PLAYER_RUN_SPEED, reduceMotion, RUSH_PERKS, SPECIALS, VIP_WINDOW } from './config.js';
import { applyModeHud, audio, bubble, confetti, formatTime, modelCache, openSlots, parkRadius, parkSpeed, parkYaw, PARK_ANGLE, popScore, toast, ui, worldToScreen } from './core.js';
import { angleToBay, drive, stepExit, stepSnap } from './driving.js';
import { ringBurst } from './fx.js';
import { armResultsKeys, cancelPeek } from './input.js';
import { activePet, companionReact, enterBuilding, guide, otherPeople, poof, pushFromPeople, removeFigure, spawnEquippedCompanion, spawnFigure, walkTo } from './people.js';
import { startAttempt, track } from './analytics.js';
import * as platform from './platform.js';
import { addBond, addCoins, addXp, levelInfo, logRun, persist, recordDaily, recordEndlessShift, recordLevel, save, submitScore } from './progress.js';
import { applyLevelLayout, clearToken, closePerkPicker, collectToken, fireEvent, nearMiss, offerShiftIntro, spawnToken, tokenDelay, tokenTexture, updateLevelProps } from './shifts-world.js';
import { MIN_STAY, tickStays, canRequest, cars, G, hooks, keys, newRushStats, resetPerks, rivalScore, routeTarget, rush, slots, touchInput, tut, tutorial } from './state.js';
import { newRival, stepRivalCar, updateRival } from './rival.js';
import { updateRushHUD } from './hud.js';
import { duelPoints, roundRule, campaignOptions, finishRound, offerPractice } from './replay.js';
import { dailyPlan } from './daily.js';
import { showDailyResults, showExhibition, showShiftResults } from './results.js';
import { coneAlleyArrivalRoute, coneAlleyExitRoute } from './routes.js';
import { generateEndlessShift } from './shift-generator.js';
import { BOND_PERKS, bondTier, calculateCoinReward, COMPANIONS, companionById } from './economy.js';

const rushDrain = () => (1 / Math.max(6, 11 - (rush.level - 1) * 0.5)) * (1 - 0.2 * rush.perks.combo);   // meter empties in 7s, shrinking to 3.5s

export const guestDelay = () => rush.daily ? 10 : rushLeaveDelay() * (0.8 + Math.random() * 0.4);
export const rushLeaveDelay = () => rush.exhibition ? 7 : rush.shiftNo <= 3 ? 12 : Math.min(34, 20 + rush.level * 1.5);         // how long a parked car lingers before its guest returns

const rushTip = (base) => Math.round(base * rush.mult * (rush.boost > 0 ? 2 : 1) * (rush.wedding > 0 ? 1.3 : 1) * (1 + 0.2 * rush.perks.tips));
const DROP_QUEUE_SPACING = 3.85; // One stretch car and one standard car, with space between bumpers.

const keyWait = () => Math.max(22, 36 - (rush.level - 1) * 1.5) * (1 + 0.15 * rush.perks.calm);    // how long a dropped-off car may sit

const callWait = () => Math.max(28, 46 - (rush.level - 1) * 1.5) * (1 + 0.15 * rush.perks.calm);   // how long a guest waits at the curb

G.lastRushOpts = { level: 1 };

hooks.rushHud = updateRushHUD;   // lets shifts-world refresh the HUD without importing this module

// A small mini-goal for every shift. Done = +25 XP on the results screen.
const MINI_GOALS = [
  { text: 'Park 3 cars perfectly', done: (st) => st.perfects >= 3 },
  { text: 'Finish with zero crashes', done: (st) => st.crashes === 0 },
  { text: 'Make 2 quick hand-offs', done: (st) => st.quick >= 2 },
  { text: 'Reach a ×4 combo', done: (st, r) => r.maxMult >= 4 },
];


const LINES = {
  park: ['Nice parking!', 'Smooth!', 'Wow, a pro!', 'Not a scratch!'],
  bad: ['Easy on the paint!', 'Careful!', 'Yikes!', 'My bumper!'],
  hand: ['Thanks, champ!', 'Lovely service!', 'Keep the change!', 'Five stars!'],
};

export const rline = (a) => a[Math.floor(Math.random() * a.length)];

// Midgame ad at a natural break (the results screen), at most every second restart. Silent no-op without the SDK.
let adBreaks = 0;

let skipNextMidgame = false;   // a rewarded video was just watched: never put a midgame ad right behind it

export function withAd(then) {
  if (platform.adBusy()) return;   // an ad is already requested or playing: ignore repeated clicks
  if (skipNextMidgame) { skipNextMidgame = false; then(); return; }
  adBreaks++;
  if (adBreaks % 2 !== 0) { then(); return; }
  platform.midgameAd(() => audio.pause(true), () => { audio.pause(false); then(); });
}

function loseCombo() {
  if (rush.chain > 0) rush.stats.comboLost++;
  rush.chain = 0; rush.mult = 1; rush.meter = 0;
}

// Allocation-free scans over the live car set (these run every frame).
const carBuf = [];
const anyCar = (pred) => { for (const c of cars) if (pred(c)) return true; return false; };

/* ---------- flow ---------- */
// opts: { level } for a campaign shift, { shiftNo, debugRun } for direct debug testing, { sceneLab } for layout sandbox.
export function startRush(opts) {
  if (!modelCache.size) { toast('Loading the car collection…'); return; }
  cleanClub();
  const raw = opts && typeof opts === 'object' && !(opts instanceof Event) ? opts : {};
  const daily = raw.daily ? dailyPlan() : null;
  const o = daily ? { level: 1 } : raw;
  const isTut = !!o.tutorial;
  const opening = isTut && !!o.opening;
  const sceneLab = !!o.sceneLab;
  const debugRun = !!o.debugRun && Number.isInteger(o.shiftNo) && o.shiftNo >= 1 && o.shiftNo <= 9999;
  const shiftNo = debugRun ? o.shiftNo : Number.isInteger(o.shiftNo) && o.shiftNo > LEVELS.length ? o.shiftNo : (LEVELS.find((l) => l.id === o.level)?.id || 1);
  const endless = shiftNo > LEVELS.length && !isTut && !sceneLab;
  const authoredId = Number.isInteger(o.level) ? o.level : shiftNo;
  const baseLevel = isTut ? LEVELS[0] : endless ? generateEndlessShift(shiftNo) : (LEVELS.find((l) => l.id === authoredId) || LEVELS[0]);
  const exhibition = !debugRun && !sceneLab && !isTut && (o.series || o.practice);
  const practice = !!(exhibition && o.practice);
  const series = exhibition && !practice ? o.series : null;
  const lv = daily ? { ...baseLevel, name: daily.name, dailyLayout: daily.layout, secs: 90, guests: daily.bays.length, calls: 2, callsFrom: 1, gap: 0.25 } : exhibition ? { ...baseLevel, guests: 3, secs: 70, gap: 0.25, calls: 1 } : baseLevel;
  const lunch = (shiftNo === 2 && !sceneLab && !exhibition) || !!(series && series.rounds > 0);
  const reverseLesson = shiftNo === 3 && !sceneLab && !series;
  if (!daily && !rush.daily && G.phase === 'over') track(shiftNo === rush.shiftNo ? 'retry' : 'next_shift');
  startAttempt(shiftNo, daily ? 'daily' : practice ? 'warmup' : series ? 'series' : opening ? 'opening' : isTut ? 'practice' : sceneLab ? 'lab' : debugRun ? 'debug' : 'duel', lv.id, isTut);
  document.body.dataset.help = '';
  if ((!isTut || opening) && !sceneLab) G.lastRushOpts = debugRun ? { shiftNo, debugRun: true } : endless ? { shiftNo } : { level: lv.id };
  if (exhibition) G.lastRushOpts = o;
  if (daily) {
    G.lastRushOpts = { daily: true };
    track('daily_start', { date: daily.date, layout: daily.layout, target: daily.target });
  }
  closePerkPicker();
  G.mode = 'rush';
  rush.lv = lv;
  rush.shiftNo = shiftNo;
  applyLevelLayout(lv);
  applyModeHud();
  resetPerks();
  G.score = 0; G.streak = 0; G.sequence = 0; G.shift = 1; G.lives = MAX_LIVES; G.jarLevel = 0; G.wrongThisShift = 0;
  Object.assign(rush, {
    daily, club: newClub(shiftNo, !daily && !exhibition && (!isTut || opening)),
    scoreTarget: !exhibition && !debugRun && !isTut && !sceneLab && Number.isSafeInteger(o.scoreTarget) && o.scoreTarget > 0 ? o.scoreTarget : 0,
    doubleBell: !isTut && !sceneLab && !exhibition && [5,6,9].includes(lv.id),
    targetReached: false, splitOffered: false, route: null,
    exhibition: !!exhibition, practice, series, lunch, reverseLesson, reverseCar: null,
    lv, shiftNo, level: lv.diff, sceneLab, debugRun, opening, previewKeys: false, tutorialRun: isTut && !opening, petFinds: 0, petPets: 0, elapsed: 0, chain: 0, meter: 0, mult: 1, maxMult: 1, parked: 0,
    spawnIn: isTut || exhibition || shiftNo <= 3 ? 0 : 1, nextSlot: null, nitro: 0, boost: 0, tokenIn: 28, hudT: 0, lastTick: -1,
    fullWarned: false, autoT: 0, delivered: 0, calls: [], arrived: 0, guestTotal: sceneLab ? Infinity : isTut && !opening ? 1 : lv.guests, doneT: null, closingNoted: false,
    resultsShown: false,
    waiting: null, inbound: null, queued: [], queueWait: 0, pl: null, near: null, rival: null, stallT: 0,
    picking: false, stats: newRushStats(), endNext: null,
    wedding: 0, vipNext: 0, coffee: 0, perfectStreak: 0, doorT: 0, doorman: null,
    enterT: 0, stillT: 0, lastPark: null,
    eventIn: Infinity,
    mini: shiftNo === 1 || exhibition || isTut || sceneLab || debugRun ? null : (shiftNo - 1) % MINI_GOALS.length,
    perks: Object.fromEntries(RUSH_PERKS.map((p) => [p.key, 0])),
  });
  if (rush.club) prepareFleet(shiftNo,rush.guestTotal+(shiftNo<=3 ? 2 : 0));
  rush.miniText = MINI_GOALS[rush.mini]?.text || '';
  if (rush.scoreTarget) track('score_challenge_start', { target: rush.scoreTarget });
  Object.assign(tutorial, { on: isTut, lastStep: '', idle: 0, step: 'key', spawned: false, doneT: 0, pendingCallCar: null });
  if (isTut) setGuideStep('key');
  resetLot();
  G.seconds = lv.secs;
  G.running = true;
  G.paused = false;
  G.phase = 'arrival';
  G.phaseTimer = 0;
  ui.overlay.classList.add('hide');
  document.body.classList.remove('menu');
  // A few cars are already in the lot, and they drive off on their own (the tutorial lot starts nearly empty).
  if (lunch) seedCars(1, false);
  else if (sceneLab || (!exhibition && shiftNo > 3)) seedCars(Math.min(3, Math.floor(lv.bays.length / 2)), false, 0, rush.doubleBell);
  if (reverseLesson) rush.nextSlot = openSlots()[0];
  if (isTut) {
    const bays = openSlots();
    rush.nextSlot = bays[5];
    // A different guest is already parked beside the lesson's target.
    seedCars(1, false, 0, false, bays[6]);
    tutorial.pendingCallCar = bays[6].car;
  }
  if (!isTut) for (const c of cars) if (c.parked) c.leaveIn = lv.callsFrom + 22 + Math.random() * 10;   // the first guests come back soon, so the lot never jams early
  rush.pl = { mode: 'foot', x: -8.4, z: 7.2, yaw: 0, fig: null };   // you: the valet, on foot
  // Keep an idle valet out of reach of long vehicles swinging into Cone Alley.
  playerExit(lunch ? -5 : isTut ? -6.4 : lv.id === 5 ? -7.2 : lv.id===4 && rush.club ? -7.65 : -8.4, 7.2);
  if (!daily) spawnEquippedCompanion();
  rush.doorman = spawnFigure('doorman', DOOR.x - 1.4, Math.max(DOOR.z + 1.2, -8.2), 0);   // the lobby doorman, who tips his hat after every hand-off
  rush.doorman.buildingRoute = true;   // he stands on the door step, behind the lot boundary, so he must not be pulled back onto the lot
  rush.rival = isTut ? null : newRival(lv); // tutorials teach alone; Scene Lab keeps the rival for full-level playtesting
  if (daily) {
    rush.rival.think = 4;
    rush.rival.react = 2.5;
  } else if (practice) {
    rush.rival.walk *= 0.65;
    rush.rival.drive *= 0.7;
    rush.rival.react += 2;
    rush.rival.think = 5;
  } else if (lunch) rush.rival.think = series ? 2.4 : 5;
  else if (shiftNo === 1 && !isTut && !series && !sceneLab) rush.rival.think = 4;
  updateRushHUD();
  formatTime();
  audio.musicStart(lv.id);
  audio.play('open');
  const announce = () => {
    if (isTut) return;
    if (sceneLab) { toast(`SCENE LAB · ${lv.name} · NO PROGRESS SAVED`); return; }
    if (daily) { toast(daily.name + ' · Beat the rival with ' + daily.target + '+ jobs'); return; }
    if (practice) { toast('Practice · slower rival · no rewards'); return; }
    if (series) { toast('Best of three · Round ' + (series.rounds + 1) + ' · ' + roundRule(series).title); return; }
    if (debugRun) { toast(`DEBUG TEST · SHIFT ${shiftNo} · NO PROGRESS SAVED`); return; }
    if (shiftNo === 1) toast('Beat Benny · Each park and return earns one point.');
  };
  // Shift 1 and the tutorial start at once; every later shift opens with the boon picker, with the clock frozen.
  if (!isTut && !sceneLab && !exhibition && shiftNo >= 2) offerShiftIntro(announce);
  else { platform.gameplayStart(); announce(); }
}

// The first handoff counts. Practice and explicit skips start a clean contest.
export function finishTutorial(skipped) {
  if (!tutorial.on) return;
  tutorial.on = false;
  document.body.dataset.help = '';
  track(skipped ? 'guide_skip' : 'guide_complete');
  tut.rushDone = true;
  save.tut.rush = true;
  persist();
  if (rush.opening && !skipped) {
    rush.rival = newRival(rush.lv);
    rush.rival.think = 6;
    rush.previewKeys = true;
    rush.spawnIn = 0.2;
    rush.meter = 1;
    updateRushHUD();
    return;
  }
  startRush({ level: 1 });
  toast(skipped ? 'Tutorial skipped. Good luck!' : '🎉 Tutorial complete! Here is your first real shift.');
}

export function endRush(cleared = false) {
  if (rush.resultsShown) return;
  rush.resultsShown = true;
  ui.toast.classList.remove('show');
  cleanClub();
  try {
    endRushCore(cleared);
  } catch (error) {
    console.error('Could not build the shift results screen', error);
    showEmergencyShiftResults();
  }
}

function showEmergencyShiftResults() {
  if (!ui.overlay || !ui.hero) return;
  document.body.classList.add('menu');
  ui.overlay.classList.remove('title', 'hide');
  ui.hero.classList.remove('menu-has-back');
  ui.hero.innerHTML = `<div class="hero-eyebrow">SHIFT ${rush.shiftNo} · ${rush.lv?.name || 'VALET SHIFT'}</div>
    <h1>Shift <em>ended.</em></h1>
    <p>The shift is over, but its full results could not be displayed. Your progress has been saved where possible.</p>
    <div class="features"><div class="feature"><b>${G.score}</b>SHIFT SCORE</div>
      <div class="feature"><b>${rush.parked}</b>PARKED</div><div class="feature"><b>${rush.delivered}</b>RETURNED</div></div>
    <button class="play rush" id="emergencyRetry">Try this shift again</button>
    <button class="play ghost" id="emergencyReload">Return to title</button>`;
  ui.hero.querySelector('#emergencyRetry')?.addEventListener('click', () => startRush(G.lastRushOpts || { level: rush.lv?.id || 1 }));
  ui.hero.querySelector('#emergencyReload')?.addEventListener('click', () => location.reload());
}

function endRushCore(cleared = false) {
  G.running = false;
  G.paused = false;
  cancelPeek();
  keys.clear();
  audio.engine(null);
  audio.musicStop(1.2);
  closePerkPicker();
  if (G.pauseOverlay) G.pauseOverlay.classList.add('hide');
  G.phase = 'over';
  platform.gameplayStop();
  clearToken();
  for (const call of [...rush.calls]) endCall(call);
  ui.time.classList.remove('low');

  const lv = rush.lv;
  const debugRun = rush.debugRun;
  const clearBonus = cleared ? 20 + Math.floor(G.seconds) : 0;   // finishing early pays
  G.score += clearBonus;
  const st = rush.stats;
  st.parked = rush.parked;
  st.delivered = rush.delivered;
  // The duel: you win by parking and returning more cars than the rival. Tips still count for the score and the leaderboard.
  const you = duelPoints(rush, rush.series);
  const rvN = rivalScore();
  const margin = you - rvN;
  const dg = duelGoals(lv);
  const stars = duelStars(lv, margin);
  checkScoreTarget(true);
  track('shift_end', { stars, margin, cleared, crashes: st.crashes });
  if (rush.daily) {
    const result = recordDaily(rush.daily, you, rvN);
    track('daily_finish', { date: rush.daily.date, jobs: you, margin, won: result.won, attempt: result.attempts });
    if (result.coins) track('reward_earned', { coins: result.coins, reason: 'daily' });
    armResultsKeys();
    track('results_shown', { daily: true });
    audio.play(result.won ? 'dailyWin' : 'loss');
    showDailyResults(rush.daily, result, you, rvN, () => startRush({ daily: true }));
    return;
  }
  // End exhibitions before any campaign, wallet, leaderboard or companion writes.
  if (rush.exhibition) {
    const campaign = campaignOptions(rush.shiftNo);
    const series = rush.series && finishRound(rush.series, margin);
    const advance = series && !series.done ? { ...campaign, series } : campaign;
    rush.endNext = advance;
    armResultsKeys();
    track('results_shown', { rounds: series?.rounds, done: series?.done });
    const verdict=series?.done ? series.wins-series.losses : margin;
    audio.play(verdict>0 ? 'win' : verdict===0 ? 'draw' : 'loss');
    showExhibition({ series, you, rival: rvN, shift: lv.name }, {
      next: () => startRush(advance),
      again: () => startRush(series ? { ...campaign, series: { wins: 0, losses: 0, rounds: 0 } } : { ...campaign, practice: true }),
    });
    return;
  }
  if (stars >= 3 && !rush.debugRun) platform.happyTime();
  const mini = rush.mini !== null && rush.mini !== undefined ? MINI_GOALS[rush.mini] : null;
  const miniDone = !!mini && mini.done(st, rush);
  let xp = Math.round(G.score / 8) + rush.parked * 3 + rush.delivered * 6 + stars * 30 + (miniDone ? 25 : 0);
  const shiftNo = rush.shiftNo || lv.id;
  const endless = shiftNo > LEVELS.length;
  const info = debugRun
    ? { stars, prevStars: 0, prevBest: 0, newBest: false, firstClear: false, unlockedNext: null, best: 0 }
    : endless
      ? recordEndlessShift(shiftNo, G.score, stars, { venueId: lv.id, seed: lv.seed, margin })
      : recordLevel(lv, G.score, stars, margin);
  if (info.firstClear && shiftNo === LEVELS.length) info.unlockedNext = { id: LEVELS.length + 1, name: 'Endless Service' };
  const coinReward = debugRun || rush.sceneLab || rush.tutorialRun ? null : calculateCoinReward({
    parked: rush.parked,
    delivered: rush.delivered,
    stars,
    prevStars: info.prevStars,
    crashes: st.crashes,
    guestsLost: st.guestsLost,
    keysLost: st.keysLost,
    perfects: st.perfects,
    cleared,
    firstClear: info.firstClear,
  });
  if (coinReward?.total) {
    addCoins(coinReward.total);
    track('reward_earned', { coins: coinReward.total, reason: 'shift', firstClear: info.firstClear });
  }
  if (info.firstClear) xp += 40;
  if (!debugRun) submitScore(endless ? 'endless' : 'shift' + lv.id, G.score);
  const playerLevel = levelInfo().level;
  const prog = debugRun
    ? { gained: 0, before: playerLevel, after: playerLevel, unlocked: [] }
    : addXp(xp);
  if (!debugRun) logRun({
    shift: shiftNo, shiftNo, venueId: lv.id, seed: lv.seed || null, endless, score: G.score, stars, cleared,
    secsLeft: Math.round(G.seconds), secsTotal: lv.secs, parked: rush.parked, delivered: rush.delivered,
    you, rival: rvN, margin,
    crashes: st.crashes, guestsLost: st.guestsLost, keysLost: st.keysLost, maxMult: rush.maxMult,
    boon: st.perks.join(''), miniDone,
  });
  const next = stars < 1 ? null : shiftNo < LEVELS.length
    ? { level: shiftNo + 1, name: LEVELS[shiftNo].name, ...(debugRun ? { debugRun: true, shiftNo: shiftNo + 1 } : {}) }
    : { shiftNo: shiftNo + 1, name: generateEndlessShift(shiftNo + 1).name, ...(debugRun ? { debugRun: true } : {}) };
  rush.endNext = next || G.lastRushOpts;
  armResultsKeys();

  let petCard = null, afford = null;
  if (!debugRun && !rush.sceneLab && !rush.tutorialRun) {
    const equipped = companionById(save.equippedCompanion);
    try {
      const bond = equipped ? addBond(equipped.id, stars ? 2 : 1) : null;
      if (bond) {
        const tier = bondTier(bond.after), lines = equipped.voice?.[stars ? 'win' : 'lose'];
        if (Array.isArray(lines) && lines.length) {
          petCard = { icon: equipped.icon, name: equipped.name, line: lines[Math.floor(Math.random() * lines.length)], gain: bond.after - bond.before, bond: bond.after, tier, perk: BOND_PERKS[tier], tierUp: tier > bondTier(bond.before) };
        }
      }
    } catch (error) {
      console.warn('Could not apply companion shift bond; continuing to results', error);
    }
    afford = COMPANIONS.find((pet) => !save.ownedCompanions.includes(pet.id) && pet.price <= save.coins) || null;
  }
  const allowPractice = !debugRun && !stars && offerPractice(save.runLog, shiftNo);
  const goal = COMPANIONS.filter(p => !save.ownedCompanions.includes(p.id)).sort((a,b) => a.price - b.price)[0];
  track('results_shown', { allowPractice, hasNext: !!next });
  const retryScore = G.score;
  audio.play(stars ? 'win' : margin===0 ? 'draw' : 'loss');
  showShiftResults({ lv, shiftNo, st, mini, miniDone, cleared, clearBonus, you, rvN, margin, dg, stars, info, prog, next, coinReward, coinBalance: save.coins, goal: debugRun ? null : goal, pet: petCard, afford }, {
    next: next ? () => debugRun ? startRush(next) : withAd(() => startRush(next)) : null,
    daily: debugRun ? null : () => startRush({ daily: true }),
    again: () => debugRun ? startRush(G.lastRushOpts) : withAd(() => startRush({ ...G.lastRushOpts, scoreTarget: retryScore })),
    practice: allowPractice ? () => startRush({ ...campaignOptions(shiftNo), practice: true }) : null,
    series: debugRun ? null : () => startRush({ ...campaignOptions(shiftNo), series: { wins: 0, losses: 0, rounds: 0 } }),
    // Optional bonus: watch a video, get this shift's XP a second time. Granted only if the ad finished; XP is never needed to progress.
    reward: debugRun ? null : {
      state: platform.rewardedState(),
      xp: prog.gained,
      claim: (done) => platform.rewardedAd(() => audio.pause(true), (ok, error) => {
        audio.pause(false);
        if (!ok) { done(null, error); return; }
        skipNextMidgame = true;
        audio.play('level');
        done(addXp(prog.gained));
      }),
    },
  });
}

// A guest's car arrives on its own and stops at the drop-off. Nobody drives it but you.
function queueHoldPoint(index) {
  if (rush.lv.id === 4) {
    const road = coneAlleyArrivalRoute()[0];
    return { x: road.x, z: DROPOFF.z - DROP_QUEUE_SPACING * (index + 1), yaw: 0 };
  }
  return { x: DROPOFF.x - (index+1) * DROP_QUEUE_SPACING, z: DROPOFF.z, yaw: Math.PI / 2 };
}

// Opera's outer parallel bays can have a neighbour at the nose and a wall at
// the tail. Prefer the inner spaces for stretch vehicles so they can pull out.
function arrivalBay(free, secret) {
  if (!free.length) return null;
  const inner = secret?.length >= 3.7 && rush.lv.id===5 ? free.filter(b=>Math.abs(b.x)<6) : [];
  const pool = inner.length ? inner : free;
  return pool.includes(rush.nextSlot) ? rush.nextSlot : pool[Math.floor(Math.random()*pool.length)];
}

function rushSpawn(queueing = false) {
  const free = openSlots().filter((s) => !s.car && !anyCar((c) => c.slot === s));   // a bay a car is still driving to counts as taken
  if (!free.length && !queueing) return false;
  const secret = secretArrival();
  const slot = rush.daily ? free.find(s=>s.id===rush.daily.bays[rush.arrived]) : arrivalBay(free,secret);
  const car = secret ? makeSecretCar(secret) : rush.daily ? makeDailyCar(rush.daily, rush.arrived) : makeRandomCar(!tutorial.on && !rush.reverseLesson);
  if (rush.reverseLesson && !rush.arrived) rush.reverseCar = car;
  car.slot = slot;
  car.tag.visible = false;             // no ID tags in this mode
  car.arriving = true;
  if (queueing) {
    car.queueing = true;
    car.queued = true;
    car.queuedVehicle = true;
    car.queuedAtHolding = false;
    rush.queued.push(car);
  } else rush.inbound = car;
  rush.arrived++;
  if (queueing) {
    const index = rush.queued.length - 1;
    const hold = queueHoldPoint(index);
    car.arrivalRoute = [hold];
    car.arrivalRouteIndex = 0;
    // During a wave the previous guest may still be far behind its planned
    // stop. Always join behind the actual tail, including on the north road.
    const tail = rush.queued[index-1];
    if (rush.lv.id === 4) {
      const road = coneAlleyArrivalRoute()[0];
      const startZ = tail ? Math.min(tail.z,hold.z) - DROP_QUEUE_SPACING : road.z;
      placeCar(car, hold.x, startZ, 0);
    } else {
      const startX = tail ? Math.min(tail.x,hold.x) - DROP_QUEUE_SPACING : Math.min(-16.3,hold.x);
      placeCar(car, startX, hold.z, Math.PI / 2);
    }
  } else if (rush.lv.id === 4) {
    const route = coneAlleyArrivalRoute();
    car.arrivalRoute = route;
    car.arrivalRouteIndex = 0;
    car.exitRoute = coneAlleyExitRoute();
    placeCar(car, car.arrivalRoute[0].x, car.arrivalRoute[0].z, car.arrivalRoute[0].yaw);
  } else placeCar(car, tutorial.on || (rush.daily && rush.arrived === 1) ? DROPOFF.x : -16.3, DROPOFF.z, Math.PI / 2);
  const rest = free.filter((s) => s !== slot);
  rush.nextSlot = rush.daily ? rest.find(s => s.id === rush.daily.bays[rush.arrived]) || null : rest.length && rush.arrived < rush.guestTotal ? rest[Math.floor(Math.random() * rest.length)] : null;
  if (tutorial.on) tutorial.spawned = true;
  audio.prepareEngine(car.secret?.file || car.file);
  if (car.vip) audio.play('vip');
  updateRushHUD();
  return true;
}

export function rushParked(car, bay, q, perfect) {
  if (car === rush.reverseCar) {
    rush.reverseCar = null;
    rush.reverseLesson = false;
    track('reverse_complete');
    toast('Reverse park scored! +1');
  }
  const prevMult = rush.mult;
  rush.chain += perfect ? 2 : 1;
  rush.meter = 1;
  rush.mult = 1 + Math.min(7, Math.floor(rush.chain / 3));
  rush.maxMult = Math.max(rush.maxMult, rush.mult);
  if (perfect) {
    rush.stats.perfects++;
    for(const call of rush.calls) if(call.guest) call.guest.cheer=1.15;
    rush.perfectStreak++;
    rush.stats.bestStreak = Math.max(rush.stats.bestStreak, rush.perfectStreak);
  } else rush.perfectStreak = 0;

  let base = 10 + Math.round(q * 10) + (perfect ? 8 : 0) + (car.quirk ? 6 : 0);
  if (car.vipActive) base *= 2;
  if (car.special === 'celeb') base = Math.round(base * 1.8);
  else if (car.special === 'vintage') base = Math.round(base * 1.5);
  const tip = rushTip(clubTip(base,car)) + clubJob(car, perfect);
  G.score += tip;
  rush.parked++;
  pulse(perfect ? 'perfect' : 'success');
  track('park_success', { perfect });
  if (rush.opening && tutorial.on && !save.tut.welcomePaid) {
    save.tut.welcomePaid = true;
    addCoins(10);
    track('reward_earned', { coins: 10, reason: 'welcome' });
    toast('First park! +10 coins saved');
  }
  G.sequence++;

  car.snap = { x0: car.x, z0: car.z, y0: car.yaw, t: 0 };
  car.speed = 0; car.vx = 0; car.vz = 0;
  car.parked = true;
  car.stayLeft = MIN_STAY;
  car.tagTimer = 0;
  car.tag.visible = false;
  car.parkQuality = q;
  car.leaveIn = guestDelay();
  car.bump = 0.25;
  ringBurst(bay.x, bay.z, perfect ? 0xffd34a : 0x9fd8ff);
  bay.car = car;
  G.activeCar = null;
  rush.spawnIn = Math.min(rush.spawnIn, 1.2 + rush.lv.gap);
  rush.autoT = 0;

  const s = worldToScreen(bay.x, bay.z, 1.2);
  popScore(`${perfect ? 'PERFECT ' : ''}+${tip}`, s.x, s.y);
  if (perfect) {
    bubble(rline(LINES.park), bay.x, bay.z, 2.4);
    companionReact(activePet(), rush.mult >= 3 && rush.mult > prevMult ? 'combo' : 'perfect');
    if (rush.stats.perfects % 3 === 0) {   // every third perfect park fills the tip jar
      G.score += 10;
      popScore('SCORE BONUS +10', s.x, s.y - 30, '#ffd34a');
      audio.play('jar');
    }
  }
  if (car.special === 'celeb') popScore('📸 FLASH!', s.x + 46, s.y - 26, '#ffffff');
  if (rush.mult > prevMult) {
    popScore(`COMBO ×${rush.mult}!`, innerWidth / 2, Math.max(150, innerHeight * 0.3), '#6cc8ff');
    audio.play('chain', rush.mult);
    if (!reduceMotion) G.punch = 1;
  } else if (perfect) {
    audio.play('perfect', rush.perfectStreak);
  } else {
    audio.play('good');
  }
  if (perfect) {
    confetti(bay.x, bay.z);
    if (!reduceMotion) G.punch = Math.max(G.punch, 0.6);
  }
  if (tutorial.on) {
    setGuideStep('transition');
    tutorial.bellDelay = .85;
  }
  updateRushHUD();
}

export function rushBump(car) {
  rush.stats.crashes++;
  track('collision');
  if (rush.chain > 0) rush.meter = Math.max(0, rush.meter - (rush.perks.guards ? 0.15 : 0.3));
  const s = worldToScreen(car.x, car.z, 1.4);
  popScore('CRASH', s.x, s.y, '#ff6b5e');
  rush.perfectStreak = 0;
  bubble(rline(LINES.bad), car.x, car.z, 2.2);
  companionReact(activePet(), 'bump');
  if (car.special === 'vintage') { G.score = Math.max(0, G.score - 10); popScore('VINTAGE DAMAGE −10', s.x, s.y - 28, '#ff6b5e'); }
}

/* ---------- you are the valet: on foot, in a car, and guest calls (Rush Hour) ---------- */
function addMark(car, emoji, color) {
  clearMark(car);
  const m = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tokenTexture(emoji, color), transparent: true, toneMapped: false, depthWrite: false,
  }));
  m.scale.set(0.9, 0.9, 1);
  m.position.set(0, car.markHeight || 2.15, 0);
  m.raycast = () => {};
  car.root.add(m);
  car.mark = m;
}

export function clearMark(car) {
  const m = car && car.mark;
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.material.map.dispose();
  m.material.dispose();
  car.mark = null;
}

// The two spots beside a car (left / right of its heading), `dist` from its centre line.
function carSides(car, dist, fwd = 0) {
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), rx = fz, rz = -fx;
  return [
    { x: car.x + rx * dist + fx * fwd, z: car.z + rz * dist + fz * fwd },
    { x: car.x - rx * dist + fx * fwd, z: car.z - rz * dist + fz * fwd },
  ];
}

// Hand-off: the guest boards from the side nearest to them, the valet steps out on the opposite side (never inside the car's body).
export function handoffSpots(car, guestFig) {
  const sides = carSides(car, 1.05, 0.1);
  let gi = 0;
  if (guestFig) {
    const gp = guestFig.root.position;
    gi = Math.hypot(sides[0].x - gp.x, sides[0].z - gp.z) <= Math.hypot(sides[1].x - gp.x, sides[1].z - gp.z) ? 0 : 1;
  }
  const valet = carSides(car, 1.9, -0.2)[1 - gi];
  return { guest: sides[gi], valet };
}

// A guest walks up to the car door and gets in (a quick hop-in, not a vanish at a distance).
export function boardCar(fig, spot) {
  if (!fig) return;
  if (fig.interactionPet) {
    const pet = fig.interactionPet;
    if (pet.socialGuest === fig) {
      pet.socialGuest = null;
      if (pet.action === 'socialPetting' || pet.action === 'guestCuddle') { pet.action = 'happy'; pet.actionTime = 0.35; pet.decisionTime = 0.1; }
    }
    fig.interactionPet = null;
    fig.interactionTime = 0;
    fig.interactionAnimation = null;
  }
  fig.noCollide = true;
  walkTo(fig, [[spot.x, spot.z]], 3.8, (f) => poof(f));
}

// Puts the valet on the ground at (x, z). Used whenever you climb out of a car.
export function playerExit(x, z) {
  const pl = rush.pl;
  if (!pl) return;
  if (tutorial.on && tutorial.step === 'transition') { x = 0; z = 3.5; }
  pl.mode = 'foot';
  pl.x = x; pl.z = z; pl.yaw = 0;
  if (pl.fig) removeFigure(pl.fig);
  pl.fig = spawnFigure('valet', x, z, 0);
  return pl.fig;
}


// WASD / arrows move the valet around the lot (screen directions). Cars, planters and bollards are solid.
function updateFoot(dt) {
  const pl = rush.pl;
  if (!pl || pl.mode !== 'foot') { rush.near = null; rush.enterT = 0; guide.visible = false; return; }
  const kx = THREE.MathUtils.clamp((keys.has('ArrowRight') || keys.has('d') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0) + touchInput.walkX, -1, 1);
  let kz = THREE.MathUtils.clamp((keys.has('ArrowDown') || keys.has('s') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('w') ? 1 : 0) + touchInput.walkY, -1, 1);
  // The handoff angle changes where the valet steps out. A horizontal
  // run on the first race should still reach the curb. Yield to manual steering.
  if ((rush.previewKeys || rush.waiting?.firstRace) && kx < -0.3 &&
      Math.abs(kz) < 0.12 && pl.x > DROPOFF.x + 2.5) {
    const slope = (DROPOFF.z - pl.z) / (pl.x - DROPOFF.x);
    kz = -kx * THREE.MathUtils.clamp(slope, -0.25, 0.25);
  }
  const len = Math.hypot(kx, kz);
  const sp = (rush.nitro > 0 ? 7 : PLAYER_RUN_SPEED) * (rush.coffee > 0 ? 1.35 : 1) * (1 + 0.12 * rush.perks.legs);
  if (len > 0) {
    pl.x += kx / len * sp * dt;
    pl.z += kz / len * sp * dt;
    pl.yaw = Math.atan2(kx, kz);
  }
  const r = 0.3;
  pl.x = THREE.MathUtils.clamp(pl.x, BOUNDS.minX + r, BOUNDS.maxX - r);
  pl.z = THREE.MathUtils.clamp(pl.z, BOUNDS.minZ + r, BOUNDS.maxZ - r);
  for (const c of G.colliders) {
    if (c.disabled) continue;
    const hit = circleVsCollider(pl.x, pl.z, r, c, `player:${c.kind || 'prop'}`);
    if (hit) { pl.x += hit.nx * hit.depth; pl.z += hit.nz * hit.depth; }
  }
  for (const s of slots) {
    if (!s.closed) continue;
    const hit = circleVsParkingBox(pl.x, pl.z, r, s, PARKED_HALF.x, PARKED_HALF.z);
    if (hit) { pl.x += hit.nx * hit.depth; pl.z += hit.nz * hit.depth; }
  }
  for (const car of cars) {
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    for (const off of bodyOffsets(car)) {
      const dx = pl.x - (car.x + fx * off), dz = pl.z - (car.z + fz * off), d = Math.hypot(dx, dz), min = r + CAR_BODY_RADIUS;
      if (d < min) {
        const [nx, nz] = separationNormal(dx, dz, `player:${car.id}`);
        pl.x += nx * (min - d); pl.z += nz * (min - d);
      }
    }
  }
  // other people are solid too: the rival, guests, the dog and the doorman
  pushFromPeople(pl, r, pl.fig);
  pl.x = THREE.MathUtils.clamp(pl.x, BOUNDS.minX + r, BOUNDS.maxX - r);
  pl.z = THREE.MathUtils.clamp(pl.z, BOUNDS.minZ + r, BOUNDS.maxZ - r);
  if (pl.fig) {
    pl.fig.root.position.set(pl.x, 0.02, pl.z);
    pl.fig.yaw = pl.yaw;
    pl.fig.anim = len > 0 ? 'run' : (pl.celebT > 0 ? 'wave' : 'idle');
    if (pl.celebT > 0) pl.celebT -= dt;
  }

  // Which car can you get into right now?
  let near = null, best = 2.0;
  const cand = [];
  if (rush.waiting && rush.waiting.waiting) cand.push(rush.waiting);
  for (const call of rush.calls) if (call.state === 'waiting') cand.push(call.car);
  for (const c of cand) {
    const d = doorDistance(c, pl.x, pl.z);
    if (d < best) { best = d; near = c; }
  }
  if (rush.near !== near) rush.enterT = 0;
  rush.near = near;

  // Run up to the car and you hop in (E / Space still work).
  if (near && best < autoEnterDistance) {
    rush.enterT += dt;
    if (rush.enterT > autoEnterTime) { rush.enterT = 0; guide.visible = false; enterCar(near); return; }
  } else rush.enterT = 0;

  // Guide arrow: points from the valet to the car that needs attention.
  const tgt = routeTarget();
  if (tgt) {
    const gx = tgt.x - pl.x, gz = tgt.z - pl.z, gd = Math.hypot(gx, gz);
    if (gd > 3) {
      guide.visible = true;
      guide.position.set(pl.x + gx / gd * 1.7, 0, pl.z + gz / gd * 1.7);
      guide.rotation.y = Math.atan2(gx, gz);
      guide.children[0].material.color.set(tgt === DROPOFF || tgt === rush.waiting ? 0xffc247 : 0xff8a3d);
    } else guide.visible = false;
  } else guide.visible = false;

  if (rush.token && Math.hypot(pl.x - rush.token.x, pl.z - rush.token.z) < 1.3) collectToken();
}

// E / Space / the Park button while on foot.
export function rushInteract() {
  const pl = rush.pl;
  if (!pl || pl.mode !== 'foot') return;
  const car = rush.near;
  if (!car) { toast('Run next to the 🔑 or 🔔 car, then press E.'); return; }
  enterCar(car);
}

function enterCar(car) {
  const pl = rush.pl;
  if (pl.fig) { pl.fig.catching=true; poof(pl.fig); pl.fig = null; }
  pl.mode = 'drive';
  rush.route = null;
  rush.near = null;
  clearMark(car);
  car.speed = 0; car.vx = 0; car.vz = 0;
  car.crashesAtEntry = rush.stats.crashes;
  const contested = rush.rival?.target?.car === car;
  const choices = Number(!!rush.waiting) + rush.calls.filter(c => c.state === 'waiting').length;
  if (choices > 1) track('job_choice', { choices, contested, job: car === rush.waiting ? 'park' : 'return' });
  track('car_enter', { job: car === rush.waiting ? 'park' : 'return', contested });
  if (contested || car.firstRace && car === rush.waiting) {
    if(contested && rush.rival.fig) rush.rival.fig.disappointed=.55;
    if (contested) rivalLine('lost',rush.rival);
    const s = worldToScreen(car.x, car.z, 1.6);
    popScore(car === rush.waiting ? 'FIRST TO THE KEYS!' : 'FIRST TO THE BELL!', s.x, s.y, '#89ffce');
  }
  if (car === rush.waiting) {
    // A freshly dropped-off car: take it to its bay.
    rush.waiting = null;
    car.waiting = false;
    rush.spawnIn = rush.shiftNo <= 3 || rush.exhibition ? 2.5 : 3 + rush.lv.gap * 2;
    car.vipActive = car.vip;
    G.vipLeft = car.vip ? VIP_WINDOW : 0;
    G.activeCar = car;
    if (tutorial.on) setGuideStep('park');
    if (!tutorial.on) toast(`Park it in bay ${String(car.slot.id).padStart(2, '0')}!`);
  } else {
    // A guest's parked car: back it out yourself and drive it to the pick-up ring.
    const call = car.call;
    const slot = car.slot;
    call.slot = slot;
    if (slot) slot.car = null;
    car.slot = null;
    car.parked = false;
    car.snap = null;
    car.vipActive = false;
    car.tag.visible = false;
    car.guided = false;
    car.delivering = true;
    call.state = 'driving';
    G.activeCar = car;
    if (tutorial.on) setGuideStep('deliver');
    if (!tutorial.on) toast(rush.lv.id===5 ? 'Check both ends · drive to the green PICK-UP ring →' : 'Back it out and drive to the green PICK-UP ring →');
  }
  audio.play('enter');
  updateRushHUD();
}

// The guest's car pulls up to the drop-off on its own; the guest steps out and heads into the lobby.
// Cone Alley: arrivals follow a fixed route at a fixed pace (unchanged). Returns true once the car has stopped at the drop-off.
function stepArrivalRoute(c, dt) {
  let nextX, nextZ, nextYaw = c.yaw, arrived;
  if (c.arrivalRoute && c.arrivalRoute.length) {
    let i = c.arrivalRouteIndex || 0;
    let target = c.arrivalRoute[i];
    let dx = target.x - c.x, dz = target.z - c.z;
    let distance = Math.hypot(dx, dz);
    if (distance < 0.28 && i < c.arrivalRoute.length - 1) {
      target = c.arrivalRoute[++i];
      c.arrivalRouteIndex = i;
      dx = target.x - c.x;
      dz = target.z - c.z;
      distance = Math.hypot(dx, dz);
    }
    const want = target.yaw !== undefined ? target.yaw : distance > 0.05 ? Math.atan2(dx, dz) : c.yaw;
    const diff = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw));
    nextYaw += Math.max(-3 * dt, Math.min(3 * dt, diff));
    const step = Math.min(distance, Math.min(5, 0.8 + distance * 1.6) * dt);
    nextX = distance <= step ? target.x : c.x + dx / distance * step;
    nextZ = distance <= step ? target.z : c.z + dz / distance * step;
    arrived = i === c.arrivalRoute.length - 1 && distance <= step;
  } else {
    const remain = DROPOFF.x - c.x;
    const step = Math.min(5, 0.8 + remain * 1.6) * dt;
    nextX = Math.min(DROPOFF.x, c.x + step);
    nextZ = c.z;
    arrived = nextX >= DROPOFF.x - 0.02;
  }
  const peopleWithRightOfWay = otherPeople(null).filter((p) => p.fig?.role === 'valet' || p.fig?.role === 'rival');
  const carsBlocking = carPathBlocked(c, nextX, nextZ, nextYaw, cars, 0.08);
  const queueBlocking = carsBlocking && carPathBlocked(c, nextX, nextZ, nextYaw, [...cars].filter((other) => other.queuedVehicle), 0.08);
  if (carsBlocking
    || carPathHitsCircle(c, nextX, nextZ, nextYaw, [...G.colliders, ...peopleWithRightOfWay], 0.02)) {
    c.speed = c.vx = c.vz = 0;                 // arrivals wait for active valet traffic to clear (but not forever)
    c.blockT = (c.blockT || 0) + dt;
    if (c.queuedVehicle || queueBlocking || c.blockT < 2.5) return false;
  } else c.blockT = 0;
  const oldX = c.x, oldZ = c.z;
  c.x = nextX; c.z = nextZ; c.yaw = nextYaw;
  c.vx = dt > 0 ? (nextX - oldX) / dt : 0;
  c.vz = dt > 0 ? (nextZ - oldZ) / dt : 0;
  c.speed = Math.hypot(c.vx, c.vz);
  c.root.position.set(c.x, 0.045, c.z);
  c.root.rotation.y = c.yaw;
  return arrived;
}

// Every other venue: the guest rolls in from the left already moving, then eases to a stop on the drop-off ring, like a person
// pulling up. Returns true once the car has stopped there.
function stepArrivalRoll(c, dt) {
  if ((tutorial.on || rush.daily) && c.x === DROPOFF.x) return true;
  if (!c.arrivalPlan) c.arrivalPlan = buildPlan(c, [{ x: DROPOFF.x, z: c.z }], { v0: 4.5 });
  const movers = [...cars].filter((o) => o !== c && !o.parked);
  const people = otherPeople(null).filter((p) => p.fig?.role === 'valet' || p.fig?.role === 'rival');
  const queueMovers = movers.filter((o) => o.queuedVehicle);
  const blocked = (x, z, yaw) => carPathBlocked(c, x, z, yaw, movers, 0.08);
  const queueBlocked = (x, z, yaw) => carPathBlocked(c, x, z, yaw, queueMovers, 0.08);
  const nearPerson = (x, z, yaw) => carPathHitsCircle(c, x, z, yaw, people, 0.02);
  c.arrivalGhostT = Math.max(0, (c.arrivalGhostT || 0) - dt);
  const state = stepDrive(c, c.arrivalPlan, dt, { maxSpeed: 5, blocked: c.arrivalGhostT > 0 && !c.queuedVehicle ? queueBlocked : blocked, slow: nearPerson, fx: !reduceMotion });
  if (state === 'blocked' && !c.queuedVehicle && c.arrivalPlan.waitT > 1.5 && !queueBlocked(c.x, c.z, c.yaw)) c.arrivalGhostT = 1.0;   // queued cars always respect spacing, even during the ordinary arrival fallback
  c.root.position.set(c.x, 0.045, c.z);
  c.root.rotation.y = c.yaw;
  if (state !== 'done') return false;
  c.arrivalPlan = null;
  return true;
}

function stepArrive(c, dt) {
  const arrived = c.arrivalRoute && c.arrivalRoute.length ? stepArrivalRoute(c, dt) : stepArrivalRoll(c, dt);
  if (!arrived) return;
  c.arriving = false;
  c.arrivalRoute = null;
  c.arrivalRouteIndex = 0;
  c.speed = c.vx = c.vz = 0;
  if (c.queueing) {
    c.arriving = false;
    c.queueing = false;
    c.queued = true;
    c.queuedAtHolding = true;
    return;
  }
  c.queuedVehicle = false;
  rush.inbound = null;
  c.firstRace = rush.previewKeys;
  rush.previewKeys = false;
  rush.waiting = c;
  rush.queueWait = 0;
  c.waiting = true;
  c.waitLeft = keyWait();
  addMark(c, 'key', 0xffc247);
  const departures = rush.lv.id === 6;
  const spawnSpot = departures
    ? { x: DROPOFF.x + 0.3, z: DROPOFF.z + 2.8 }   // clear the drop-off ring, then walk around the car's nose
    : { x: DROPOFF.x, z: DROPOFF.z - 2.8 };        // guests step out beyond the ring before heading to the lobby
  const g = spawnFigure('guest', spawnSpot.x, spawnSpot.z, 0);
  walkTo(g, dropPath(), 3.6, enterBuilding);
  // The first two wave arrivals carry a party. Use real guest paths with
  // staggered footsteps and cap the extra pedestrians on small devices.
  if (inWave() && rush.club.wave.parties<2) {
    rush.club.wave.parties++;
    const friend=spawnFigure('guest',spawnSpot.x-.75,spawnSpot.z,0);
    friend.delay=.4;
    walkTo(friend,dropPath(),3.5,enterBuilding);
  }
  if (c.special) bubble(SPECIALS[c.special].line, spawnSpot.x, spawnSpot.z);
  if (!c.vip) audio.play('keys');
  if (rush.lunch && rush.arrived === 1) {
    rush.rival.think = Math.max(rush.rival.think, 1.5);
    // The seeded return and the first pickup become available on the same frame.
    const parked = [...cars].find(canRequest);
    if (parked) startCall(parked);
    track(rush.series ? 'series_choice' : 'lunch_choice');
  } else if (c.secret) toast(c.secret.icon+' '+c.secret.name+' · '+c.secret.tip);
  else if (rush.reverseLesson) toast('Bay 01 · Turn right until your nose faces down, then reverse.');
  else if (!tutorial.on && !inWave()) toast(`Guest dropped off${c.vip ? ' ⭐ VIP' : ''}${c.special ? ' ' + SPECIALS[c.special].icon + ' ' + SPECIALS[c.special].name : ''} → bay ${String(c.slot.id).padStart(2, '0')}. Run to the 🔑 car!`);
  updateRushHUD();
}

// Nobody took the keys in time: the guest drives off annoyed.
function keyExpired() {
  const c = rush.waiting;
  if (!c) return;
  rush.waiting = null;
  c.waiting = false;
  clearMark(c);
  c.slot = null;
  c.leaving = true;
  c.exit = true;
  c.exitLane = EXIT_LANE_FRONT;
  rush.stats.keysLost++;
  companionReact(activePet(), 'bump');
  G.score = Math.max(0, G.score - 15);
  loseCombo();
  rush.spawnIn = 3.0;
  audio.play('bad');
  if (!reduceMotion) { G.shake = 0.4; G.wrongFlash = 0.4; }
  popScore('CAR LEFT  −15', innerWidth / 2, Math.max(150, innerHeight * 0.3), '#ff6b5e');
  toast('😤 Nobody took their keys. The guest drove off. −15 points · combo lost');
}

function arrivalTick(dt) {
  if (rush.reverseLesson && rush.arrived) return;
  const surge=inWave();
  if (surge) rush.spawnIn=Math.min(rush.spawnIn,.35);
  if (rush.waiting) {
    // Build a traffic line gradually when the curb car is left waiting.
    rush.queueWait += dt;
    if (!tutorial.on && rush.queued.length < 4 && rush.arrived < rush.guestTotal && rush.queueWait >= (surge ? 1.1 : 6)) {
      const blocked = anyCar((c) => c !== rush.waiting && !rush.queued.includes(c) && !(c.parked && c.slot)
        && (Math.hypot(c.x - DROPOFF.x, c.z - DROPOFF.z) < 4.2 || Math.hypot(c.x + 16.3, c.z - DROPOFF.z) < 3.5));
      if (!blocked && rushSpawn(true)) rush.queueWait = 0;
    }
    return;
  }
  if (rush.inbound) return;
  if (rush.queued.length) {
    const queued = rush.queued[0];
    if (!queued.queuedAtHolding) return;
    const blocked = anyCar((c) => c !== queued && !rush.queued.includes(c) && !(c.parked && c.slot)
      && (Math.hypot(c.x - DROPOFF.x, c.z - DROPOFF.z) < 4.2 || Math.hypot(c.x + 16.3, c.z - DROPOFF.z) < 3.5));
    if (blocked) return;
    if (!queued.slot) {
      const free = openSlots().filter((s) => !s.car && !anyCar((c) => c !== queued && c.slot === s));
      if (!free.length) return;
      queued.slot = arrivalBay(free,queued.secret);
      const rest = free.filter((s) => s !== queued.slot);
      rush.nextSlot = rest.length && rush.arrived < rush.guestTotal ? rest[Math.floor(Math.random() * rest.length)] : null;
    }
    rush.queued.shift();
    queued.queued = false;
    queued.queuedAtHolding = false;
    queued.arriving = true;
    rush.inbound = queued;
    if (rush.lv.id === 4) {
      queued.arrivalRoute = coneAlleyArrivalRoute().slice(1);
      queued.arrivalRouteIndex = 0;
    } else {
      queued.arrivalRoute = null;
      queued.arrivalPlan = null;
    }
    // Close the gaps in the line while its first car advances to the drop-off.
    rush.queued.forEach((car, index) => {
      const hold = queueHoldPoint(index);
      if (Math.hypot(car.x - hold.x, car.z - hold.z) < 0.3) {
        car.queuedAtHolding = true;
        return;
      }
      car.arriving = true;
      car.queueing = true;
      car.queuedAtHolding = false;
      car.arrivalRoute = [hold];
      car.arrivalRouteIndex = 0;
    });
    return;
  }
  if (rush.arrived >= rush.guestTotal) return;   // everyone has arrived: now it is about emptying the lot
  if (tutorial.on && tutorial.spawned) return;
  if (rush.club?.wave.phase==='rest' && rush.club.wave.left>1) return;
  rush.spawnIn -= dt;
  if (rush.spawnIn > 0) return;
  const hasFree = openSlots().some((s) => !s.car);
  // Don't spawn while any moving car (leaving, driven by you or the rival, being handed over) is near the drop-off or the entry lane.
  const blocked = anyCar((c) => !(c.parked && c.slot) && (Math.hypot(c.x - DROPOFF.x, c.z - DROPOFF.z) < 4.2 || Math.hypot(c.x + 16.3, c.z - DROPOFF.z) < 3.5));
  if (!hasFree && !rush.fullWarned) { rush.fullWarned = true; toast('Lot full! Hang on for a free bay…'); }
  if (hasFree && !blocked && rushSpawn()) rush.fullWarned = false;
  else rush.spawnIn = 0.2;
}

/* ---------- guest calls (several at once from level 3) ---------- */
function startCall(car) {
  if (!canRequest(car)) return;
  track('call_seen');
  const total = callWait();                                     // seconds the guest will wait
  const idx = rush.calls.length;
  const guest = spawnFigure('guest', DOOR.x, DOOR.z - 0.45, 0);   // steps out of the lobby door
  guest.after = 'wave';
  const path = exitPath().map((p) => p.slice());
  for (const p of path.slice(-2)) p[1] -= idx * 0.9;           // later guests queue along the curb instead of overlapping
  walkTo(guest, path, 3.2, (f) => {
    f.yaw = Math.atan2(HANDOFF.x - f.root.position.x, HANDOFF.z - f.root.position.z);
  });
  addMark(car, 'bell', 0xff8a3d);
  car.called = true;
  car.leaveIn = undefined;
  let dog = null;
  if (car.special === 'dog') {
    dog = spawnFigure('dog', DOOR.x + 0.6, DOOR.z - 0.4, 0);
    walkTo(dog, path.map((p) => [p[0] + 0.7, p[1] + 0.25]), 3.2);
  }
  const call = { car, guest, dog, total, left: total, state: 'waiting', holdT: 0, slot: car.slot };
  car.call = call;
  rush.calls.push(call);
  if (!rush.doubleBell || idx === 0) audio.play('bell');
  if (!inWave() && !tutorial.on && G.activeCar) toast(`🔔 A guest wants to leave! Their car is in bay ${String(car.slot.id).padStart(2, '0')}`);
  updateRushHUD();
}

export function endCall(call) {
  if (!call) return;
  clearMark(call.car);
  call.car.call = null;
  const i = rush.calls.indexOf(call);
  if (i >= 0) rush.calls.splice(i, 1);
}

function updateCalls(dt) {
  for (const call of [...rush.calls]) {
    const car = call.car;
    if (!tutorial.on && !(call.guest?.interactionTime > 0)) call.left -= dt;     // a companion petting moment never burns the guest's service timer
    if (call.left <= 0 && call.state !== 'rival') { failCall(call); continue; }   // a call the rival is already delivering is never failed
    if (call.state === 'driving' && G.activeCar === car) {
      const d = Math.hypot(car.x - HANDOFF.x, car.z - HANDOFF.z);
      const aligned = angleDifference(car.yaw, HANDOFF_YAW) <= HANDOFF_ANGLE;
      if (aligned && ((d <= parkRadius() * 0.6 && car.speed <= parkSpeed() * 0.7) || (d <= parkRadius() && car.speed < 0.4))) {
        call.holdT += dt;
        if (call.holdT > 0.3) { deliverCar(); break; }
      } else call.holdT = 0;
    }
  }
}

// Space bar while delivering: hand over instantly if you are inside the ring and slow enough.
export function tryHandoff() {
  const status = handoffStatus();
  if (status === 'none') return;
  if (status === 'distance') { toast('Drive into the green PICK-UP ring first.'); return; }
  if (status === 'speed') { toast('Ease off the throttle before you hand over.'); return; }
  if (status === 'alignment') { toast('Line the car up facing the PICK-UP curb before hand-over.'); return; }
  deliverCar();
}

export function canHandoff() {
  return handoffStatus() === 'ready';
}

function handoffStatus() {
  const car = G.activeCar, call = car && car.call;
  if (!call || call.state !== 'driving') return 'none';
  const d = Math.hypot(car.x - HANDOFF.x, car.z - HANDOFF.z);
  if (d > parkRadius()) return 'distance';
  if (car.speed > parkSpeed()) return 'speed';
  if (angleDifference(car.yaw, HANDOFF_YAW) > HANDOFF_ANGLE) return 'alignment';
  return 'ready';
}

function deliverCar() {
  const car = G.activeCar, call = car && car.call;
  if (!call) return;
  const frac = Math.max(0, call.left / call.total);
  const quick = frac > 0.5;
  const prevMult = rush.mult;
  rush.chain += quick ? 2 : 1;
  rush.meter = 1;
  rush.mult = 1 + Math.min(7, Math.floor(rush.chain / 3));
  rush.maxMult = Math.max(rush.maxMult, rush.mult);
  if (quick) rush.stats.quick++;

  let base = 18 + Math.round(frac * 12) + (car.quirk ? 6 : 0) + (car.vip ? 15 : 0);
  if (car.special === 'celeb') base = Math.round(base * 1.8);
  else if (car.special === 'tourist') base += 12;
  else if (car.special === 'dog') base += 8;
  const tip = rushTip(clubTip(base,car)) + clubJob(car);
  G.score += tip;
  rush.delivered++;
  pulse(quick ? 'perfect' : 'success');
  track('handoff', { quick });
  G.sequence++;

  car.speed = 0; car.vx = 0; car.vz = 0;
  car.delivering = false;
  car.handoffT = 1.2;                      // waits for the guest, then clears the curb by the front exit lane
  G.activeCar = null;
  rush.autoT = 0;

  // People: you climb out on one side, the guest walks over and gets in on the other.
  const guest = call.guest;
  const spots = handoffSpots(car, guest);
  boardCar(guest, spots.guest);
  car.exitIgnoreFigure = playerExit(spots.valet.x, spots.valet.z);

  const s = worldToScreen(car.x, car.z, 1.4);
  popScore(`${quick ? 'QUICK ' : ''}HAND-OFF +${tip}`, s.x, s.y);
  bubble(Math.random() < 0.4 ? 'Left a generous tip under the wiper' : rline(LINES.hand), car.x, car.z, 2.4);
  companionReact(activePet(), 'hand');
  if (rush.pl) rush.pl.celebT = 1.2;
  if (rush.doorman) { rush.doorman.anim = 'wave'; rush.doorT = 1.3; }   // the doorman tips his hat
  if (!tutorial.on) {
    const took = call.total - call.left;
    if (rush.stats.fastest === null || took < rush.stats.fastest) rush.stats.fastest = took;
  }
  if (call.dog) { call.dog.noCollide = true; walkTo(call.dog, [[spots.guest.x, spots.guest.z + 0.5]], 3.8, (f) => poof(f)); }
  if (rush.mult > prevMult) {
    popScore(`COMBO ×${rush.mult}!`, innerWidth / 2, Math.max(150, innerHeight * 0.3), '#6cc8ff');
    if (!reduceMotion) G.punch = 1;
  }
  audio.play('returned', rush.mult > prevMult ? rush.mult : Number(quick));
  if (quick) confetti(car.x, car.z);
  ringBurst(HANDOFF.x, HANDOFF.z, 0x5ee6a8);
  endCall(call);
  if (tutorial.on) { setGuideStep('done'); tutorial.doneT = 1.2; }
  updateRushHUD();
}

function failCall(call) {
  const car = call.car;
  poof(call.guest);
  poof(call.dog);
  const wasDriving = call.state === 'driving' && G.activeCar === car;
  endCall(call);
  rush.stats.guestsLost++;
  companionReact(activePet(), 'bump');
  G.score = Math.max(0, G.score - 20);
  loseCombo();
  audio.play('bad');
  if (!reduceMotion) { G.shake = 0.5; G.wrongFlash = 0.6; }
  popScore('GUEST LEFT  −20', innerWidth / 2, Math.max(150, innerHeight * 0.3), '#ff6b5e');
  toast('😤 The guest gave up waiting. −20 points · combo lost');
  if (wasDriving) {
    // You are thrown out; the car heads for the exit on its own. It uses one of the two clear lanes so it never
    // drives through the parked rows.
    G.activeCar = null;
    car.delivering = false;
    car.leaving = true;
    car.exit = true;
    car.exitLane = car.z < -1.4 ? EXIT_LANE_BACK : EXIT_LANE_FRONT;
    car.exitRoute = car.slot && car.slot.exitRoute ? car.slot.exitRoute : undefined;
    car.exitRouteIndex = 0;
    const sp = carSides(car, 1.9)[0];
    car.exitIgnoreFigure = playerExit(sp.x, sp.z);
  } else {
    car.called = false;
    car.leaveIn = guestDelay();
  }
}

function setGuideStep(step) {
  tutorial.step = step;
  track('guide_step', { step });
}

// Help only during the protected job. Keep steering manual until inside the ring.
function guideDriver(dt) {
  const step = tutorial.step;
  if (tutorial.lastStep !== step) {
    tutorial.lastStep = step;
    tutorial.idle = 0;
    tutorial.bestDistance = Infinity;
    document.body.dataset.help = '';
  }
  const car = G.activeCar;
  const target = car ? (car.delivering ? HANDOFF : car.slot) : rush.waiting || rush.calls[0]?.car;
  if (!target) return;
  const actor = car || rush.pl;
  const d = Math.hypot(actor.x - target.x, actor.z - target.z);
  if (d < tutorial.bestDistance - 0.4) {
    tutorial.bestDistance = d;
    tutorial.idle = 0;
    document.body.dataset.help = '';
  }
  tutorial.idle += dt;
  if (tutorial.idle >= 5 && !document.body.dataset.help) {
    const behind = car && (target.x - car.x) * Math.sin(car.yaw) + (target.z - car.z) * Math.cos(car.yaw) < 0;
    document.body.dataset.help = !car ? 'walk' : behind ? 'reverse' : 'drive';
    track('hint', { step });
  }
  if (!car || d > parkRadius() * 0.85) return;
  if (document.body.dataset.help) document.body.dataset.help = '';
  if (!car.guided) { car.guided = true; track('assist_used', { step }); }
  const brake = Math.exp(-9 * dt);
  car.vx *= brake; car.vz *= brake; car.speed *= brake;
  const yaw = car.delivering ? HANDOFF_YAW : parkYaw(target);
  car.yaw += Math.atan2(Math.sin(yaw - car.yaw), Math.cos(yaw - car.yaw)) * Math.min(1, dt * 6);
  car.root.rotation.y = car.yaw;
}

function checkScoreTarget(final) {
  if (!rush.scoreTarget || rush.targetReached || G.score <= rush.scoreTarget) return;
  rush.targetReached = true;
  track('score_challenge_beat', { target: rush.scoreTarget, score: G.score, final });
  if (!final) toast('You passed your last score of ' + rush.scoreTarget + '!');
}

// A tied campaign shift gets one neutral parking job. Keep the original
// scores and stats and settle rewards once, after the tiebreak.
function startTiebreak(cleared) {
  const c = rush.club;
  const you = rush.parked + rush.delivered;
  if (!c || c.extra || rush.sceneLab || tutorial.on || !you || you !== rivalScore()) return false;
  const { parked, delivered } = rush.rival;
  cleanClub();
  resetLot();
  Object.assign(c,{extra:true, panic:true, ready:false, cleared, seconds:G.seconds, tied:you});
  Object.assign(rush,{queued:[],queueWait:0,route:null,reverseCar:null,reverseLesson:false,
    doubleBell:false, closingNoted:true, splitOffered:true, doneT:null, nextSlot:null,
    doorT:0,doorman:null, lastPark:null, autoT:0, stillT:0,enterT:0,coffee:0,wedding:0,
    rival:newRival(rush.lv), spawnIn:Infinity, tokenIn:Infinity, eventIn:Infinity});
  rush.guestTotal=rush.arrived;
  Object.assign(rush.rival,{parked,delivered,think:1.65});
  rush.pl.fig=null;
  playerExit(DROPOFF.x+3.1,DROPOFF.z+0.6);
  const car=makeRandomCar(false);
  car.tag.visible=false;
  car.slot=openSlots()[5] || openSlots()[0];
  placeCar(car,DROPOFF.x,DROPOFF.z,Math.PI/2);
  rush.waiting=car;
  car.waiting=true;
  car.waitLeft=35;
  addMark(car,'key',0xffc247);
  G.seconds=35;
  track('tiebreak_start',{tied:you});
  toast('Sudden death · First to park wins!');
  audio.play('tiebreak');
  updateRushHUD();
  return true;
}

function finishTiebreak() {
  const c=rush.club;
  track('tiebreak_end',{margin:rush.parked+rush.delivered-rivalScore()});
  G.seconds=c.seconds;
  if(c.cleared) rush.doneT=0;
  endRush(c.cleared);
}

export function updateRush(dt) {
  tickStays(dt);
  if (tutorial.on) guideDriver(dt);
  // Reserve the first Casino car for up to 25 seconds. Never strand an idle player.
  if (rush.reverseLesson && rush.elapsed >= 25) {
    rush.reverseLesson = false;
    if (G.activeCar !== rush.reverseCar) rush.reverseCar = null;
  }
  if (rush.reverseCar && G.activeCar === rush.reverseCar && rush.reverseCar.slot) {
    const c = G.activeCar;
    if (Math.hypot(c.x - c.slot.x, c.z - c.slot.z) < parkRadius() * 0.95) {
      const brake = Math.exp(-9 * dt);
      c.vx *= brake; c.vz *= brake; c.speed *= brake;
      const angle = parkYaw(c.slot) - c.yaw;
      c.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * Math.min(1, dt * 5);
      if (!c.guided) { c.guided = true; track('assist_used', { step: 'reverse' }); }
    }
  }
  G.bumpCd -= dt;
  if (!tutorial.on && rush.doneT == null) {
    rush.elapsed += dt;
    if (!rush.sceneLab) G.seconds -= dt;
  }
  if (rush.nitro > 0) rush.nitro -= dt;
  if (rush.boost > 0) rush.boost -= dt;
  if (rush.coffee > 0) rush.coffee -= dt;
  if (rush.wedding > 0) rush.wedding -= dt;
  G.nearCd -= dt;
  if (rush.doorT > 0) {
    rush.doorT -= dt;
    if (rush.doorT <= 0 && rush.doorman) rush.doorman.anim = 'idle';
  }
  stepSnap(dt);
  updateTags(dt);
  updateLevelProps(dt);
  stepClub(dt);

  if (!rush.sceneLab && G.seconds <= 0) {
    G.seconds=0;
    formatTime();
    if (rush.club?.extra) finishTiebreak();
    else if (!startTiebreak(false)) endRush();
    return;
  }

  // Guided run: after the hand-over, wait a moment and start the real thing.
  if (tutorial.on && tutorial.step === 'done') {
    tutorial.doneT -= dt;
    if (tutorial.doneT <= 0) { finishTutorial(false); return; }
  }
  if (tutorial.on && tutorial.step === 'transition') {
    tutorial.bellDelay -= dt;
    if (tutorial.bellDelay <= 0 && canRequest(tutorial.pendingCallCar)) {
      const car = tutorial.pendingCallCar;
      tutorial.pendingCallCar = null;
      setGuideStep('call');
      startCall(car);
      updateRushHUD();
    }
  }

  // Combo meter drains; let it empty and the chain is lost.
  if (rush.chain > 0 && !tutorial.on) {
    rush.meter -= dt * rushDrain();
    if (rush.meter <= 0) {
      loseCombo();
      popScore('COMBO LOST', innerWidth / 2, Math.max(150, innerHeight * 0.3), '#ff6b5e');
    }
  }

  updateCalls(dt);

  // A dropped-off car cannot wait forever: it blocks the next arrival.
  if (rush.waiting && !tutorial.on) {
    rush.waiting.waitLeft -= dt;
    if (rush.waiting.waitLeft <= 0) keyExpired();
  }

  if (G.activeCar) {
    drive(G.activeCar, dt);
    nearMiss(G.activeCar);

    if (G.activeCar.vipActive) {
      G.vipLeft -= dt;
      if (G.vipLeft <= 0) { G.activeCar.vipActive = false; toast('⭐ The VIP got impatient. No double tip.'); }
    }

    // Auto-park: ease into the middle of the ring, straight and slow, and it parks itself.
    if (G.activeCar && !G.activeCar.snap && !G.activeCar.delivering) {
      const b = G.activeCar.slot;
      const d = Math.hypot(G.activeCar.x - b.x, G.activeCar.z - b.z);
      const ac = G.activeCar;
      const slowEnough = Math.abs(ac.speed) <= parkSpeed() * 0.7;
      if (d <= parkRadius() * (tutorial.on ? 0.85 : 0.6) && slowEnough && angleToBay(ac) <= PARK_ANGLE) {
        rush.autoT += dt;
        if (rush.autoT > 0.3) { rush.autoT = 0; rush.stillT = 0; parkCar(); }
      } else {
        rush.autoT = 0;
        // Safety net: stopped inside the ring but crooked? After a moment the valet straightens the car, so you are never stuck.
        if (d <= parkRadius() * 0.9 && Math.abs(ac.speed) < 0.5) {
          rush.stillT += dt;
          if (rush.stillT > 0.6) {
            const Yb = parkYaw(b);
            const diff = Math.atan2(Math.sin(Yb - ac.yaw), Math.cos(Yb - ac.yaw));
            ac.yaw += diff * Math.min(1, dt * 4);
            ac.root.rotation.y = ac.yaw;
          }
        } else rush.stillT = 0;
      }
    }

    if (G.activeCar && rush.token && Math.hypot(G.activeCar.x - rush.token.x, G.activeCar.z - rush.token.z) < 1.5) collectToken();
  }

  updateFoot(dt);
  if (!rush.reverseLesson) updateRival(dt);
  if (!rush.doubleBell) arrivalTick(dt);

  // Parked cars wait for their guest to come back. When one is ready, the lobby calls for it.
  const closing = !tutorial.on && !rush.sceneLab && rush.arrived >= rush.guestTotal;   // last guest is in: every car gets called back
  // Guests start leaving a little way into the shift, once at least 2 cars are in the lot (whoever parked them: you, the rival or the starting cars).
  let parkedInLot = 0;
  for (const c of cars) if (c.parked && !c.leaving) parkedInLot++;
  let maxCalls = rush.club?.extra ? 0 : closing ? Math.min(2, rush.lv.calls) : (rush.elapsed >= rush.lv.callsFrom + 15 && parkedInLot >= 2) ? (rush.elapsed < 40 ? 1 : Math.min(2, rush.lv.calls)) : 0;
  // Safety net against a frozen shift: if nothing is going on and no guest can arrive (full lot, or just a long dead spell), a guest comes back for their car regardless of the timers above.
  const idle = !tutorial.on && !rush.waiting && !rush.inbound && !G.activeCar && !rush.calls.length && rush.arrived < rush.guestTotal && !anyCar((c) => c.rivalDrive || c.arriving);
  const lotFull = !openSlots().some((s) => !s.car && !anyCar((c) => c.slot === s));
  rush.stallT = idle ? rush.stallT + dt : 0;
  if (idle && !lotFull) rush.spawnIn = Math.min(rush.spawnIn, 0.8);
  const stuck = idle && rush.stallT > (lotFull ? 2 : 4);
  const wave=rush.club?.wave;
  if (inWave()) {
    // Stagger bells so a new route can be read before the next one opens.
    maxCalls=wave.calls;
    if(wave.bellIn<=0 && rush.calls.length<maxCalls) {
      const next=[...cars].find(canRequest);
      if(next) {
        startCall(next);
        wave.bellIn=1.35;
      }
    }
    maxCalls=0; // the wave director owns new calls for this beat
  } else if (wave?.phase==='rest' && !closing && !lotFull) maxCalls=0;
  if (stuck && !closing && !inWave()) maxCalls = Math.max(maxCalls, 1);
  // Two waiting guests on opposite sides of the venue give the player a
  // route decision before a new arrival. Both use normal guest timers.
  if (rush.doubleBell && !rush.calls.length && !G.activeCar && !rush.waiting && !rush.inbound) {
    const ready = [...cars].filter(canRequest).sort((a,b) => a.x-b.x);
    if (ready.length >= 2) {
      startCall(ready[0]);
      startCall(ready.at(-1));
      track('double_bell');
    }
    rush.doubleBell = false;
    rush.spawnIn = 5;
  }
  carBuf.length = 0;
  for (const c of cars) carBuf.push(c);   // a reused snapshot: cars are added and disposed inside the loop
  for (const c of carBuf) {
    if (c.mark) {
      c.mark.position.y = (c.markHeight || 2.15) + Math.sin(performance.now() * 0.005 + c.x) * 0.1;
      c.mark.scale.setScalar(c === rush.near ? 1.25 : 0.9);
      // The 🔑 blinks when its owner is about to give up.
      c.mark.visible = c !== rush.waiting || c.waitLeft > 6 || Math.floor(performance.now() / 180) % 2 === 0;
    }
    if (stuck && c.parked && !c.called && !c.snap && c.leaveIn === undefined) c.leaveIn = 3;
    if (c.arriving) stepArrive(c, dt);
    else if (c.rivalDrive) stepRivalCar(c, dt);
    else if (c.leaving) {
      if (stepExit(c, dt)) disposeCar(c);
    } else if (c.handoffT > 0) {
      // Delivered: the car stands still while the guest climbs in...
      c.handoffT -= dt;
      if (c.handoffT <= 0) {
        // Departures' pickup ring sits on the right curb; let guest cars continue straight
        // out from that curb instead of first crossing the lot to the usual front lane.
        c.leaving = true; c.exit = true;
        c.exitLane = rush.lv.id === 6 ? HANDOFF.z : EXIT_LANE_FRONT;
        c.exitRoute = rush.lv.id === 4 ? coneAlleyExitRoute()
          : c.slot && c.slot.exitRoute ? c.slot.exitRoute : undefined;
        c.exitRouteIndex = 0;
      }
    } else if (c.parked && c.leaveIn !== undefined && !c.snap && !c.called) {
      if ((closing || stuck) && c.leaveIn > 3) c.leaveIn = 3;
      c.leaveIn -= dt;
      if (c.leaveIn <= 0 && rush.calls.length < maxCalls && canRequest(c)) startCall(c);   // stays due until there is room at the curb
    }
  }

  // Recognise the actual two-job window, including bells opened by the wave
  // director or the regular timer. Only generate a new bell at closing.
  if (rush.shiftNo === 1 && !rush.exhibition && !rush.daily && !tutorial.on &&
      !rush.splitOffered && rush.waiting?.waiting && !G.activeCar) {
    if (closing && !rush.calls.length) {
      const ready = [...cars].find(canRequest);
      if (ready) startCall(ready);
    }
    if (rush.calls.some(call => call.state === 'waiting')) {
      rush.splitOffered = true;
      if (rush.rival?.state === 'idle') rush.rival.think = Math.max(rush.rival.think, 2.5);
      track('final_choice', {closing});
    }
  }

  if (rush.club?.extra) {
    if (rush.parked+rush.delivered>rush.club.tied || rivalScore()>rush.club.tied ||
        (!G.activeCar && !rush.waiting && !rush.rival.car)) {
      finishTiebreak();
      return;
    }
  }
  // Closing time: once every guest obligation is finished, only exit animations can remain.
  // A blocked exit route must not keep the result screen from appearing forever.
  if (!tutorial.on) {
    if (!closing && !rush.sceneLab) {
      rush.eventIn -= dt;
      if (rush.eventIn <= 0) { fireEvent(rush.club.party); rush.eventIn = Infinity; }
    }
    if (closing && !rush.closingNoted) { rush.closingNoted = true; toast('🌙 Last guest! Hand every car back to finish the shift.'); }
    const noGuestWork = closing && !rush.waiting && !rush.inbound && !rush.queued.length && !G.activeCar && !rush.calls.length;
    const finished = noGuestWork && [...cars].every(car => car.leaving || car.handoffT > 0);
    if (finished && rush.doneT == null) {
      if (startTiebreak(true)) return;
      // Only exit animation remains. Freeze the clock for the final beat.
      stopWave();
      rush.doneT = 1.25;
      track('jobs_complete', { you: duelPoints(rush,rush.series), rival: rivalScore() });
      toast('Shift complete · ' + duelPoints(rush,rush.series) + '–' + rivalScore());
      audio.play('perfect');
      if (!reduceMotion) G.punch = 1;
      confetti(0, 0);
    }
    if (rush.doneT != null) { rush.doneT -= dt; if (rush.doneT <= 0) { endRush(true); return; } }
  }

  // Power-up lifecycle (none in the guided run).
  if (!tutorial.on && !rush.sceneLab && !rush.daily && !rush.club?.extra) {
    if (rush.token) {
      const t = rush.token;
      t.life -= dt;
      const bob = Math.sin(performance.now() * 0.006);
      t.sprite.position.y = 1.3 + bob * 0.15;
      t.group.visible = t.life > 3 || Math.floor(t.life * 4) % 2 === 0;   // blink when about to vanish
      if (t.life <= 0) { clearToken(); rush.tokenIn = tokenDelay(20, 10); }
    } else {
      rush.tokenIn -= dt;
      if (rush.tokenIn <= 0) spawnToken();
    }
  }

  formatTime();
  const low = G.seconds < 10 && !tutorial.on;
  ui.time.classList.toggle('low', low);
  if (low && Math.ceil(G.seconds) !== rush.lastTick) { rush.lastTick = Math.ceil(G.seconds); audio.play('tick',rush.lastTick); }

  rush.hudT -= dt;
  checkScoreTarget(false);
  if (rush.hudT <= 0) { rush.hudT = 0.1; updateRushHUD(); }
}
