// Deterministic endless shift contracts built from the ten authored venue layouts.
import { LEVELS } from './config.js';

const GENERATOR_VERSION = 1;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

function hash32(value) {
  let x = value >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VARIATIONS = [
  { id: 'vip-surge', name: 'VIP surge', apply: (lv) => { lv.vipRate = Math.min(0.75, lv.vipRate + 0.25); } },
  { id: 'slick-pavement', name: 'Slick pavement', apply: (lv) => { lv.grip = Math.max(0.4, lv.grip * 0.9); } },
  { id: 'tight-parking', name: 'Tight parking', apply: (lv) => { lv.ringScale = Math.max(0.68, lv.ringScale * 0.88); } },
  { id: 'fast-arrivals', name: 'Fast arrivals', apply: (lv) => { lv.gap = Math.max(0.18, lv.gap - 0.12); } },
  { id: 'busy-curb', name: 'Busy curb', apply: (lv) => { lv.calls = Math.min(3, lv.calls + 1); } },
];

function venueDeck(cycle) {
  const deck = LEVELS.map((venue) => venue.id);
  const shuffle = randomFor(hash32(0x2c1b3c6d ^ Math.imul(cycle + 1, 0x85ebca6b)));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function venueForShift(shiftNo) {
  const endlessIndex = shiftNo - LEVELS.length - 1;
  const cycle = Math.floor(endlessIndex / LEVELS.length);
  const deck = venueDeck(cycle);
  const previous = cycle === 0 ? LEVELS[LEVELS.length - 1].id : venueDeck(cycle - 1)[LEVELS.length - 1];
  if (deck[0] === previous) [deck[0], deck[1]] = [deck[1], deck[0]];
  return deck[endlessIndex % LEVELS.length];
}

/**
 * Builds a repeatable contract for shift 11 and onward. `id` remains the venue ID
 * because layouts and special routes use it; `shiftNo` is the endless progression ID.
 */
export function generateEndlessShift(shiftNo) {
  if (!Number.isInteger(shiftNo) || shiftNo <= LEVELS.length) {
    throw new RangeError(`Endless shift number must be greater than ${LEVELS.length}`);
  }

  const seed = hash32(0x51f15e5d ^ Math.imul(shiftNo, 0x9e3779b1) ^ GENERATOR_VERSION);
  const random = randomFor(seed);
  const template = LEVELS.find((venue) => venue.id === venueForShift(shiftNo));
  const endlessIndex = shiftNo - LEVELS.length;
  const difficulty = Math.min(10, 9 + Math.floor((endlessIndex - 1) / 6));
  const variation = VARIATIONS[Math.floor(random() * VARIATIONS.length)];
  const timeOffset = [-20, -5, 10, 25, 0][Math.floor(random() * 5)];
  const guestCount = Math.min(26, Math.max(15, template.guests) + Math.floor((endlessIndex - 1) / 2));
  const secs = clamp(250 + (guestCount - 15) * 8 + timeOffset, 210, 390);

  const shift = {
    ...template,
    bays: [...template.bays],
    cones: template.cones.map((cone) => [...cone]),
    quirks: [...template.quirks],
    shiftNo,
    venueId: template.id,
    endless: true,
    seed,
    generatorVersion: GENERATOR_VERSION,
    diff: difficulty,
    guests: guestCount,
    secs,
    calls: Math.min(3, Math.max(template.calls, difficulty >= 8 ? 2 : 1)),
    callsFrom: Math.max(4, 9 - (difficulty - 9) * 2 + Math.floor(random() * 4)),
    gap: Math.max(0.18, template.gap - (difficulty - 6) * 0.025 + (random() - 0.5) * 0.12),
    vipRate: Math.min(0.75, template.vipRate + Math.max(0, difficulty - 7) * 0.035),
    challenge: variation.id,
    challengeName: variation.name,
    tagline: `${variation.name} · Endless service`,
  };
  variation.apply(shift);
  return shift;
}
