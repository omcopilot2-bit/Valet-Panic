// Exhibition rounds keep their state in memory and cannot advance the campaign.
import { LEVELS } from './config.js';
export const campaignOptions = shift => shift > LEVELS.length ? { shiftNo: shift } : { level: shift };

export function finishRound(series, margin) {
  const wins = series.wins + Number(margin > 0);
  const losses = series.losses + Number(margin < 0);
  const rounds = series.rounds + 1;
  return { wins, losses, rounds, done: wins === 2 || losses === 2 || rounds === 3 };
}

export function offerPractice(log, shift) {
  let losses = 0;
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].shift !== shift) continue;
    if (log[i].stars > 0) break;
    if (++losses === 2) return true;
  }
  return false;
}

export function replayTip(margin, goals, stats) {
  if (margin >= goals[2]) return 'All three stars! Chain perfect parks to raise your best score.';
  const target = goals.find(goal => goal > margin);
  const gap = target - margin;
  const goal = margin < 1 ? 'the win' : goals.indexOf(target) === 1 ? 'two stars' : 'three stars';
  const advice = stats.guestsLost ? 'Go for the shortest bell timer first.'
    : stats.keysLost ? 'Run to drop-off before the keys appear.'
    : stats.crashes ? 'Release the gas before turning into the bay.'
    : 'Honk to slow the running rival.';
  return (margin === -1 ? 'One more job would have tied it.' :
    gap + ' more job' + (gap === 1 ? '' : 's') + ' for ' + goal + '.') + ' ' + advice;
}

// Job points decide the duel. Tips and bonuses never change these totals.
const rules = [
  { park: 1, deliver: 1, title: 'Each job +1' },
  { park: 1, deliver: 2, title: 'Returns +2' },
  { park: 2, deliver: 1, title: 'Parks +2' },
];
export const roundRule = series => rules[series?.rounds] || rules[0];
export function duelPoints(player, series) {
  const rule = roundRule(series);
  return player.parked * rule.park + player.delivered * rule.deliver;
}

// Predictable venue tendencies, independent of the player's score.
const tactics = {
  balanced: { hint: 'Watch the blue route and race for a job or take the other one.' },
  keys: { job: 'park', hint: 'Blue favours new keys. Cut across the lot for returns.' },
  bells: { job: 'deliver', hint: 'Blue favours returns. Take the keys or intercept a bell.' },
  vip: { hint: 'Blue chases VIPs. A regular job counts just as much in the duel.' },
};
export function venueTactic(venue) {
  if ([4,7].includes(venue)) return tactics.keys;
  if ([5,6,9].includes(venue)) return tactics.bells;
  if ([8,10].includes(venue)) return tactics.vip;
  return tactics.balanced;
}
export function prioritySeconds(job, series, venue) {
  if (series) return roundRule(series)[job.kind] === 2 ? 2.5 : 0;
  const tactic = venueTactic(venue);
  if (tactic === tactics.vip) return job.car.vip ? 2 : 0;
  return tactic.job === job.kind ? 1.6 : 0;
}
