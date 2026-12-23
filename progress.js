import { fleet } from './fleet.js';
// Save data, XP / player level, unlock rules, the local leaderboards.
// Everything lives in one localStorage record so it can be exported or reset in one place.
import { PAINTS, OUTFITS, BAY_THEMES, CONFETTI, HATS, HORNS, LEVELS } from './config.js';
import { COMPANIONS, companionById } from './economy.js';
import { DAILY_COINS } from './daily.js';
import * as platform from './platform.js';

const KEY = 'valetSave2';
export const MAX_PLAYER_LEVEL = 30;

const DEFAULTS = () => ({
  xp: 0,
  coins: 0,
  ownedCompanions: [],
  ownedItems: null,   // locker items bought with coins; null marks a legacy save to migrate
  petBond: {},
  equippedCompanion: null,
  companionsEnabled: true,
  best: 0,            // best Classic night
  bestRush: 0,        // best Rush run
  tut: { classic: false, rush: false, welcomePaid: false },
  equipped: { outfit: 'burgundy', bay: 'classic', confetti: 'party', hat: 'cap', horn: 'classic' },
  topRush: [],        // legacy field, kept so old saves still merge
  levels: {},         // { [levelId]: { stars, best } } campaign progress
  career: { highestShift: 1, bestShift: 0, nextShift: 1 },
  daily: {},
  garage: [],
  endless: {},        // { [shiftNo]: { stars, best, venueId, seed } }
  stats: { runs: 0, parked: 0, delivered: 0, bestMult: 1 },
  runLog: [],         // last 60 finished Shifts, for tuning the star goals from real play
});

function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }

export const save = DEFAULTS();
let debugCompanionId = null;

function merge(target, src) {
  for (const k of Object.keys(target)) {
    if (src && src[k] !== undefined && src[k] !== null) {
      // An empty default object (like `levels`) is a free-form map: take the saved one whole.
      if (target[k] && typeof target[k] === 'object' && !Array.isArray(target[k]) && Object.keys(target[k]).length) merge(target[k], src[k]);
      else target[k] = src[k];
    }
  }
}

function normalizeEconomySave() {
  save.garage = [...new Set(Array.isArray(save.garage) ? save.garage.filter(id => fleet.some(spec=>spec.id===id)) : [])];
  if (!save.daily || typeof save.daily !== 'object' || Array.isArray(save.daily)) save.daily = {};
  save.career.nextShift = nextShiftNumber();
  save.coins = Number.isFinite(Number(save.coins)) ? Math.max(0, Math.floor(Number(save.coins))) : 0;
  const validIds = new Set(COMPANIONS.map((companion) => companion.id));
  save.ownedCompanions = [...new Set((Array.isArray(save.ownedCompanions) ? save.ownedCompanions : []).filter((id) => validIds.has(id)))];
  if (!validIds.has(save.equippedCompanion) || !save.ownedCompanions.includes(save.equippedCompanion)) save.equippedCompanion = null;
  const bond = {};
  for (const id of save.ownedCompanions) {
    const value = Math.floor(Number(save.petBond && save.petBond[id]));
    if (Number.isFinite(value) && value > 0) bond[id] = Math.min(value, 9999);
  }
  save.petBond = bond;
  const all = shopItems();
  const valid = new Set(all.map(({ kind, item }) => `${kind}:${item.id}`));
  if (!Array.isArray(save.ownedItems)) {
    // Older saves treated reaching an item level as ownership. Preserve those unlocks.
    save.ownedItems = all.filter(({ item }) => (item.level || 1) <= playerLevel()).map(({ kind, item }) => `${kind}:${item.id}`);
  }
  save.ownedItems = [...new Set(save.ownedItems.filter((key) => valid.has(key)))];
}

const SHOP_KINDS = [['outfit', OUTFITS], ['bay', BAY_THEMES], ['confetti', CONFETTI], ['hat', HATS], ['horn', HORNS]];
const shopItems = () => SHOP_KINDS.flatMap(([kind, list]) => list.map((item) => ({ kind, item })));
export const itemPrice = (item) => ((item.level || 1) <= 1 ? 0 : (item.level || 1) * 30);
export const isOwned = (kind, item) => (item.level || 1) <= 1 || (save.ownedItems || []).includes(`${kind}:${item.id}`);

function parseSave(raw) {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch (e) {
    console.error('Ignoring invalid saved progress data', e);
    return null;
  }
}

export function load() {
  Object.assign(save, DEFAULTS());
  const data = parseSave(safeGet(KEY));
  if (data) merge(save, data);
  else {
    // First launch of this version: carry over the old single-value keys.
    save.best = +safeGet('valetBest') || 0;
    save.bestRush = +safeGet('valetBestRush') || 0;
    save.tut.classic = safeGet('valetTut') === '1';
    save.tut.rush = safeGet('valetTutRush') === '1';
  }
  normalizeEconomySave();
  return save;
}

// Keep account data out of shared guest storage, even if a platform write fails.
export function persist() {
  normalizeEconomySave();
  const raw = JSON.stringify(save);
  return platform.isReady() ? platform.dataSet(KEY, raw) : safeSet(KEY, raw);
}

// CrazyGames Data is account-scoped and authoritative. Import a legacy browser save only
// for guests with no Data Module save; logged-in accounts must never inherit another
// player's localStorage record on a shared device.
export function loadFromPlatform(raw = platform.dataGet(KEY), allowLegacyGuestMigration = false) {
  Object.assign(save, DEFAULTS());
  const remote = parseSave(raw);
  if (remote) {
    merge(save, remote);
    normalizeEconomySave();
    return { hasPlatformSave: true, migratedLegacySave: false };
  }

  if (allowLegacyGuestMigration) {
    const hasLegacySave = safeGet(KEY) !== null || safeGet('valetBest') !== null
      || safeGet('valetBestRush') !== null || safeGet('valetTut') !== null || safeGet('valetTutRush') !== null;
    if (hasLegacySave) {
      load();
      normalizeEconomySave();
      const saved = platform.dataSet(KEY, JSON.stringify(save));
      if (!saved) safeSet(KEY, JSON.stringify(save));
      return { hasPlatformSave: false, migratedLegacySave: true };
    }
  }

  normalizeEconomySave();
  return { hasPlatformSave: false, migratedLegacySave: false };
}

/* ---------- XP and levels ---------- */
// XP needed to go from level n to n + 1.
export const xpToNext = (level) => 80 + 40 * (level - 1);

export function levelInfo(xp = save.xp) {
  let level = 1, into = xp;
  while (level < MAX_PLAYER_LEVEL && into >= xpToNext(level)) { into -= xpToNext(level); level++; }
  const need = level >= MAX_PLAYER_LEVEL ? 1 : xpToNext(level);
  return { level, into: level >= MAX_PLAYER_LEVEL ? 1 : into, need };
}
export const playerLevel = () => levelInfo().level;

const ALL_ITEMS = [
  ...PAINTS.filter((p) => p.level).map((p) => ({ level: p.level, text: `🎨 ${p.name} car paint`, shop: false })),
  ...OUTFITS.filter((o) => o.level > 1).map((o) => ({ level: o.level, text: `🧥 ${o.name} uniform`, shop: true })),
  ...BAY_THEMES.filter((b) => b.level > 1).map((b) => ({ level: b.level, text: `🅿️ ${b.name} bay lines`, shop: true })),
  ...CONFETTI.filter((c) => c.level > 1).map((c) => ({ level: c.level, text: `🎉 ${c.name} confetti`, shop: true })),
  ...HATS.filter((h) => h.level > 1).map((h) => ({ level: h.level, text: `🎩 ${h.name} hat`, shop: true })),
  ...HORNS.filter((h) => h.level > 1).map((h) => ({ level: h.level, text: `📯 ${h.name} car horn`, shop: true })),
];

// Awards XP and reports which levels and unlocks it triggered.
export function addXp(n) {
  const before = levelInfo().level;
  save.xp += Math.max(0, Math.round(n));
  const after = levelInfo().level;
  const unlocked = ALL_ITEMS.filter((it) => it.level > before && it.level <= after)
    .map((it) => `${it.text} · ${it.shop ? 'now in the Locker shop' : 'unlocked automatically'}`);
  persist();
  return { before, after, unlocked, gained: Math.max(0, Math.round(n)) };
}

export function addCoins(n) {
  const amount = Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 0;
  if (!amount) return save.coins;
  save.coins += amount;
  persist();
  return save.coins;
}

export function purchaseCompanion(id) {
  const companion = companionById(id);
  if (!companion) return { ok: false, reason: 'unknown', coins: save.coins };
  if (save.ownedCompanions.includes(id)) return { ok: false, reason: 'owned', coins: save.coins, companion };
  if (save.coins < companion.price) return { ok: false, reason: 'funds', coins: save.coins, companion };
  save.coins -= companion.price;
  save.ownedCompanions.push(id);
  persist();
  return { ok: true, coins: save.coins, companion };
}

export function equipCompanion(id) {
  if (id !== null && !save.ownedCompanions.includes(id)) return false;
  save.equippedCompanion = id;
  persist();
  return true;
}

export function setCompanionsEnabled(enabled) {
  save.companionsEnabled = Boolean(enabled);
  persist();
  return save.companionsEnabled;
}

export function purchaseItem(kind, id) {
  const item = SHOP_KINDS.find(([itemKind]) => itemKind === kind)?.[1].find((candidate) => candidate.id === id);
  if (!item) return { ok: false, reason: 'unknown' };
  if (isOwned(kind, item)) return { ok: false, reason: 'owned', item };
  if (!isUnlocked(item)) return { ok: false, reason: 'level', item };
  const price = itemPrice(item);
  if (save.coins < price) return { ok: false, reason: 'funds', item, price };
  save.coins -= price;
  save.ownedItems.push(`${kind}:${id}`);
  persist();
  return { ok: true, item, price };
}

export const bondOf = (id) => (save.petBond && save.petBond[id]) || 0;

export function addBond(id, amount = 1) {
  if (!save.ownedCompanions.includes(id)) return null;
  const before = bondOf(id);
  save.petBond[id] = Math.min(9999, before + Math.max(0, Math.floor(Number(amount)) || 0));
  persist();
  return { before, after: save.petBond[id] };
}

export function setDebugCompanion(id) {
  debugCompanionId = companionById(id) ? id : null;
}

export const equippedCompanion = () => save.companionsEnabled ? companionById(debugCompanionId || save.equippedCompanion) : null;

export const isUnlocked = (item) => (item.level || 1) <= playerLevel();

export function equip(kind, id) { save.equipped[kind] = id; persist(); }
export function equippedItem(kind, list) {
  const found = list.find((i) => i.id === save.equipped[kind] && isOwned(kind, i));
  return found || list[0];
}

// Appends one finished run to the playtest log (newest last, capped).
export function logRun(entry) {
  save.runLog.push({ ...entry, at: new Date().toISOString() });
  if (save.runLog.length > 60) save.runLog = save.runLog.slice(-60);
  persist();
}

// Per-shift summary of the log: runs, score range and how often each star goal was reached.
export function runLogSummary() {
  const by = {};
  for (const r of save.runLog) {
    const k = String(r.shift);
    const b = by[k] || (by[k] = { shift: r.shift, runs: 0, min: Infinity, max: 0, sum: 0, wins: 0, star1: 0, star2: 0, star3: 0, cleared: 0 });
    b.runs++; b.min = Math.min(b.min, r.score); b.max = Math.max(b.max, r.score); b.sum += r.score;
    if (r.margin > 0) b.wins++;
    if (r.stars >= 1) b.star1++;
    if (r.stars >= 2) b.star2++;
    if (r.stars >= 3) b.star3++;
    if (r.cleared) b.cleared++;
  }
  return Object.values(by).map((b) => ({ ...b, avg: Math.round(b.sum / b.runs) }));
}

// Hook for a real online leaderboard (CrazyGames / your own backend). Local-only for now.
export function submitScore(/* mode, score */) { /* no-op until a backend exists */ }

/* ---------- campaign shifts ---------- */
export const levelStars = (id) => (save.levels[id] ? save.levels[id].stars : 0);
export const levelBest = (id) => (save.levels[id] ? save.levels[id].best : 0);
export const isLevelUnlocked = (id) => id <= 1 || levelStars(id - 1) >= 1;
export const totalStars = () => LEVELS.reduce((n, l) => n + levelStars(l.id), 0);
export const starsFor = (lv, score) => lv.stars.filter((g) => score >= g).length;
export const isEndlessUnlocked = () => LEVELS.every((lv) => levelStars(lv.id) >= 1);

// Resume the first unfinished authored shift, then continue from the endless high-water mark.
export function nextShiftNumber() {
  const authored = LEVELS.find((lv) => isLevelUnlocked(lv.id) && levelStars(lv.id) < 1);
  if (authored) return authored.id;
  return Math.max(LEVELS.length + 1, save.career.highestShift || LEVELS.length + 1);
}

// Records a finished shift and reports what changed (new stars, a new level unlocked...).
export function recordLevel(lv, score, stars = starsFor(lv, score), margin = null) {
  const prev = save.levels[lv.id] || { stars: 0, best: 0 };
  const info = {
    stars, prevStars: prev.stars, prevBest: prev.best,
    newBest: score > prev.best, firstClear: stars >= 1 && prev.stars === 0,
    unlockedNext: null,
  };
  save.levels[lv.id] = { stars: Math.max(prev.stars, stars), best: Math.max(prev.best, score) };
  save.levels[lv.id].bestMargin = bestMargin(prev, margin);
  const next = LEVELS.find((l) => l.id === lv.id + 1);
  if (info.firstClear && next) info.unlockedNext = next;
  if (stars >= 1) save.career.highestShift = Math.max(save.career.highestShift || 1, lv.id + 1);
  info.best = save.levels[lv.id].best;
  info.bestMargin = save.levels[lv.id].bestMargin;
  persist();
  return info;
}

export function recordEndlessShift(shiftNo, score, stars, meta = {}) {
  const key = String(shiftNo);
  const prev = save.endless[key] || { stars: 0, best: 0 };
  const record = save.endless[key] = {
    stars: Math.max(prev.stars, stars),
    best: Math.max(prev.best, score),
    bestMargin: bestMargin(prev, meta.margin),
    venueId: meta.venueId || prev.venueId || 0,
    seed: meta.seed || prev.seed || 0,
  };
  const info = {
    stars, prevStars: prev.stars, prevBest: prev.best,
    newBest: score > prev.best,
    firstClear: stars >= 1 && prev.stars === 0,
    unlockedNext: stars >= 1 && prev.stars === 0 ? { id: shiftNo + 1, name: 'Endless Service' } : null,
    best: record.best, bestMargin: record.bestMargin,
  };
  if (stars >= 1) save.career.highestShift = Math.max(save.career.highestShift || 1, shiftNo + 1);
  save.career.bestShift = Math.max(save.career.bestShift || 0, shiftNo);
  persist();
  return info;
}

function bestMargin(prev, value) {
  const prior = Number.isInteger(prev.bestMargin) ? prev.bestMargin : null;
  return Number.isInteger(value) ? Math.max(prior ?? value, value) : prior;
}

export function companionGoal() {
  const pet = COMPANIONS.find(p => !save.ownedCompanions.includes(p.id));
  return pet ? { ...pet, left: Math.max(0,pet.price-save.coins) } : null;
}

// Record the day that started the run, including runs that cross midnight.
// Award and record share one write so a reload cannot split them.
export function recordDaily(plan, jobs, rival) {
  const previous = save.daily[plan.date] || {};
  const won = jobs >= plan.target && jobs > rival;
  const coins = won && !previous.won ? DAILY_COINS : 0;
  const result = {
    won: won || previous.won === true,
    best: Math.max(Number(previous.best)||0, jobs),
    bestMargin: bestMargin(previous,jobs-rival),
    attempts: (Number(previous.attempts)||0)+1,
  };
  save.daily[plan.date] = result;
  save.coins += coins;
  const saved = persist();
  return { ...result, saved, wonToday:result.won, won, coins };
}
