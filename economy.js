// Persistent coin economy and companion catalog. Shift tips remain score; these are wallet coins.
// sfx picks the sound in audio.js ('pet' case); voice lines are keyed by game event.
export const COMPANIONS = [
  { id: 'scout', name: 'Scout', species: 'dog', icon: '🐕', price: 350, description: 'A loyal little hotel hound.', sfx: 'bark', voice: {
    perfect: ['Woof!', 'Arf arf!', '*tail wag*'], bump: ['*whimper*', 'Yip!'], hand: ['Boof!', 'Good service!'], rival: ['Grrr…', 'Grr! Mine!'], combo: ['Zoomies!', 'AWOO!'],
    win: ['Best day ever!', 'Zoomies!'], lose: ['*sad sigh*'], pet: ['*happy pants*', 'Woof!'], idle: ['*pant pant*', 'Ball?'] } },
  { id: 'pip', name: 'Pip', species: 'parrot', icon: '🦜', price: 700, description: 'A bright bird who rides at your shoulder.', sfx: 'chirp', voice: {
    perfect: ['Squawk! Nice!', 'Pretty bird!'], bump: ['Awk! Careful!'], hand: ['Tip! Tip!', 'Thank you!'], rival: ['Cheater!'], combo: ['Combo! Combo!'],
    win: ['Five stars!'], lose: ['Better luck next time'], pet: ['Cheep!', 'Scratch me!'], idle: ['Keys, please!', 'Pieces of eight!'] } },
  { id: 'miso', name: 'Miso', species: 'cat', icon: '🐈', price: 700, description: 'A calm cat who follows at your heel.', sfx: 'meow', voice: {
    perfect: ['Mrrp.', 'Acceptable.'], bump: ['Hsss!', 'Mind the paint.'], hand: ['Purr…'], rival: ['Hiss!'], combo: ['Prrr!'],
    win: ['Purrfect.'], lose: ['…I knew it.'], pet: ['*purr*', 'Mrrow~'], idle: ['*stretch*', 'Meow.'], sleep: ['Zzz…', '💤'] } },
  { id: 'ember', name: 'Ember', species: 'fox', icon: '🦊', price: 1200, description: 'A clever fox with a swishing tail.', sfx: 'yip', voice: {
    perfect: ['Yip yip!', 'Clever!'], bump: ['Yelp!'], hand: ['Kekeke!'], rival: ['Sneaky…'], combo: ['Yip-yip-yip!'],
    win: ['Fox-tastic!'], lose: ['Next time!'], pet: ['*nuzzle*', 'Yip!'], idle: ['*swish*', 'Hehe.'] } },
  { id: 'orbit', name: 'Orbit', species: 'robot', icon: '🤖', price: 2200, description: 'A cheerful valet-assistant drone.', sfx: 'beep', voice: {
    perfect: ['✓ PARKED', 'Beep boop!'], bump: ['⚠ COLLISION'], hand: ['✓ DELIVERED'], rival: ['⚠ RIVAL DETECTED'], combo: ['COMBO ONLINE ⚡'],
    win: ['SHIFT OPTIMAL ★'], lose: ['RECALCULATING…'], pet: ['*whirr*', 'HAPPINESS +1'], idle: ['Scanning…', 'Beep.'] } },
];

export const companionById = (id) => COMPANIONS.find((companion) => companion.id === id) || null;

// Bond: +1 per real shift (+2 on a win), +1 per pat (max 5 a shift).
export const BOND_TIERS = [0, 5, 15, 30];
export const BOND_PERKS = ['', 'More tricks', 'Gold collar', 'Party hat'];
export const bondTier = (bond) => BOND_TIERS.reduce((tier, need, i) => (Number(bond) >= need ? i : tier), 0);

const STAR_COIN_BONUS = [0, 10, 25, 45];
const n = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);

export function calculateCoinReward({ parked = 0, delivered = 0, stars = 0, prevStars = 0, crashes = 0, guestsLost = 0, keysLost = 0, perfects = 0, cleared = false, firstClear = false } = {}) {
  const parkedCoins = n(parked) * 4;
  const handoffCoins = n(delivered) * 6;
  const starCoins = Math.max(0, STAR_COIN_BONUS[Math.min(3, n(stars))] - STAR_COIN_BONUS[Math.min(3, n(prevStars))]);
  const cleanCoins = cleared && n(parked) + n(delivered) > 0 && n(crashes) === 0 && n(guestsLost) === 0 && n(keysLost) === 0 ? 15 : 0;
  const perfectCoins = Math.min(20, n(perfects) * 2);
  const firstClearCoins = cleared && firstClear ? 50 : 0;
  return {
    parked: parkedCoins,
    handoffs: handoffCoins,
    stars: starCoins,
    clean: cleanCoins,
    perfect: perfectCoins,
    firstClear: firstClearCoins,
    total: parkedCoins + handoffCoins + starCoins + cleanCoins + perfectCoins + firstClearCoins,
  };
}
