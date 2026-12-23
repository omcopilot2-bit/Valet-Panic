// The end-of-shift results card (stars, goals, breakdown, highlights, next / replay buttons). It only builds HTML from the numbers
// endRush() hands it, and calls back through `go` so it never needs to import the game loop.
import { rivalBadge } from './uniforms.js';
import { DAILY_COINS } from './daily.js';
import { replayTip, roundRule } from './replay.js';
import { generateEndlessShift } from './shift-generator.js';
import { LEVELS } from './config.js';
import { showGarage, refreshDaily, adviceFor, showCard, showCompanionShop, showLevelSelect, showTitle } from './menus.js';
import { save, levelBest, levelInfo } from './progress.js';
import { G, rush } from './state.js';

function duel(you, rival) {
  const name = rush.club?.name || 'Benny';
  return `<div class="duel-line"><div>${rivalBadge('You', you < rival)}YOU</div>
    <strong>${you}</strong><span>–</span><strong>${rival}</strong>
    <div>${rivalBadge(name, rival < you)}${name.toUpperCase()}</div></div>`;
}

function earnings(xp, added = xp) {
  const {level, into, need} = levelInfo();
  const before = levelInfo(save.xp - xp);
  const previous = levelInfo(save.xp - added);
  const fraction = previous.level === level && into ? previous.into / into : 0;
  return `<div class="pay"><b>${level > before.level ? 'Level up · ' : 'Level '}${level}</b>
    <span id="xpTile">+${xp} XP</span></div>
    <span class="xpbar" aria-label="${into} of ${need} XP"><i id="xpFill" style="--previous:${fraction};width:${100*into/need}%"></i></span>
    <div class="pay"><span>${need===into?'Max level':(need-into)+' XP to level '+(level+1)}</span><span>Wallet · ${save.coins}</span></div>`;
}

// Bonus-XP video on the results card. Only shown when ads can run (button), or one explanatory line when an ad blocker is on.
// It never blocks anything: Next / Replay work without it, and remain above the optional offer.
function rewardBlock(rw) {
  if (!rw || !rw.xp) return '';
  if (rw.state === 'ready') return `<button class="play rush reward" id="rewardXp"><span aria-hidden="true">▶</span> Watch a video · bonus +${rw.xp} XP</button><div class="adnote" id="adNote" role="status"></div>`;
  if (rw.state === 'blocked') return '<div class="adnote">An ad blocker is on, so the bonus-XP video is unavailable. Everything else works as normal.</div>';
  if (rw.state === 'unavailable') return '<div class="adnote">Video ads are unavailable for this session. Continue without the bonus, or try again later.</div>';
  return '';
}

function claimReward(rw) {
  const btn = document.getElementById('rewardXp'), note = document.getElementById('adNote');
  if (!btn) return;
  const card = btn.closest('.scorecard');
  btn.disabled = true;
  btn.textContent = 'Loading video…';
  rw.claim((p, error) => {
    if (!card.isConnected) return;
    if (!p) {
      btn.remove();
      if (note) note.textContent = error && error.code === 'adsDisabled'
        ? 'Video ads are disabled for this session. Continue without the bonus.'
        : error && error.code === 'adblock'
          ? 'An ad blocker prevented the video. Everything else works as normal.'
          : 'No video was available. Continue now, or try again later.';
      return;
    }
    btn.remove();
    if (note) note.textContent = `✓ Bonus added: +${p.gained} XP${p.after > p.before ? ' · LEVEL UP!' : ''}`;
    card.querySelector('.lvl').innerHTML = earnings(rw.xp + p.gained, p.gained);
    if (p.unlocked.length) note.textContent += ' · ' + p.unlocked.join(' · ');
  });
}

export function showShiftResults(r, go) {
  const { lv, shiftNo = lv.id, st, mini, miniDone, cleared, clearBonus, you, rvN, margin, dg, stars, info, prog, next, coinReward, coinBalance, pet, afford } = r;
  const lost = st.guestsLost + st.keysLost;
  const goals = [['★ Beat the rival', dg[0]], ['★★ Win by ' + dg[1], dg[1]], ['★★★ Win by ' + dg[2], dg[2]]].map(([t, g]) => `<span class="${margin >= g ? 'hit' : ''}">${t}</span>`).join('');
  const best = shiftNo > LEVELS.length ? info.best : levelBest(lv.id);
  const diff = G.score - rush.scoreTarget;
  const rematch = rush.scoreTarget ? '<p class="delta ' + (diff > 0 ? 'up' : 'down') + '">' +
    (diff === 0 ? 'Matched your last score' : (diff > 0 ? '+' : '') + diff + ' vs last try') + '</p>' : '';
  const retry = !stars && !rush.debugRun ? 'Rematch ' + (rush.club?.name || 'rival') : G.score > 0 && !rush.debugRun ? 'Retry · beat ' + G.score + ' pts' : 'Retry shift';
  const bestNote = rematch || (info.newBest && info.prevBest > 0 ? `<p class="delta up">▲ New best for this shift: +${G.score - info.prevBest} points</p>`
    : stars >= 3 && info.prevBest > G.score ? `<p class="delta down">${info.prevBest - G.score} points short of your best</p>` : '');
  const unlock = info && info.unlockedNext
    ? `<div class="unlock">🔓 Shift ${info.unlockedNext.id} unlocked: ${info.unlockedNext.name}</div>` : '';
  const nextLv = next && (next.level ? LEVELS[next.level - 1] : generateEndlessShift(next.shiftNo));
  const nextLabel = next && !next.level ? `Shift ${next.shiftNo} · ${next.name}` : nextLv ? nextLv.name : '';
  const hl = [];
  if (st.bestStreak >= 2) hl.push(`<span>🎯 Perfect streak: ${st.bestStreak}</span>`);
  if (st.fastest !== null) hl.push(`<span>⚡ Fastest hand-off: ${Math.max(1, Math.round(st.fastest))}s</span>`);
  if (rush.maxMult >= 3) hl.push(`<span>🔥 Best combo ×${rush.maxMult}</span>`);
  if (cleared && !st.crashes) hl.push('<span class="medal">🛡️ Zero crashes</span>');
  if (cleared && !lost) hl.push('<span class="medal">🏅 No guest left behind</span>');
  const highlights = (hl.length ? `<div class="highlights">${hl.join('')}</div>` : '')
    + (mini ? `<div class="unlock">🎯 Mini-goal: ${mini.text} ${miniDone ? '✓ +25 XP' : '✗'}</div>` : '');

  const preview = nextLv?.tagline;
  const goal = r.goal;
  const progress = goal ? Math.min(coinBalance, goal.price) : 0;
  const venue = nextLv?.id || lv.id;
  const firstLoss = margin < 0 && !rush.scoreTarget;
  const seriesLabel = firstLoss ? 'Best of three · Unranked' : 'Best of three';
  const rules = go.series ? '<div class="match-note">Best of three · Double returns in round 2, double parks in 3 · No rewards</div>' : '';
  showCard(`
    <section class="scorecard receipt ${stars?'victory':margin===0?'draw':'defeat'}${shiftNo===10 && stars ? ' skyline-win' : ''}">
      <div class="recap">
      <div class="hero-eyebrow">SHIFT ${shiftNo} · ${lv.name.toUpperCase()}${lv.challengeName ? ' · ' + lv.challengeName : ''}</div>
      <h1>${stars ? 'You <em>win!</em>' : margin === 0 ? 'Dead <em>heat.</em>' : (rush.club?.name || 'Rival') + ' <em>wins.</em>'}</h1>
      ${duel(you,rvN)}
      <div class="stars" aria-label="${stars} of 3 stars">${[1,2,3].map(i => `<span class="${i <= stars ? 'on' : ''}" style="--i:${i}">★</span>`).join('')}</div>
      <div class="result-stats">Score <b>${G.score}</b> · Best ${best}${coinReward ? ' <mark>+' + coinReward.total + ' coins</mark>' : ''}</div>
      ${firstLoss ? '' : bestNote}
      ${!rush.debugRun ? `<div class="lvl">${earnings(prog.gained)}</div>` : ''}
      ${prog.unlocked.length ? `<div class="new-items">${prog.unlocked.length} new locker item${prog.unlocked.length===1?'':'s'} ↓</div>` : ''}
      </div>
      <div class="dispatch">
        <div class="postcard" ${venue ? `style="--venue:url('./assets/ui/venue-${venue}.webp')"` : ''}>
          <small>${next ? (info.unlockedNext ? 'JUST UNLOCKED' : 'UP NEXT') : 'REMATCH'}</small>
          <b>${next ? nextLabel : lv.name}</b>
          ${preview ? `<div class="preview">${preview}</div>` : ''}
        </div>
        ${next ? `<button class="play rush" id="next">Next shift →</button>` : '<button class="play rush" id="again">' + retry + ' →</button>'}
        <div class="result-tip">${replayTip(margin, dg, st)}</div>
        <div class="replay-options">
          ${next ? `<button id="again">${retry}</button>` : ''}
          ${go.practice ? '<button id="practice">Practice · slower rival</button>' : ''}
          ${go.series ? `<button id="series">${seriesLabel}</button>` : ''}
        </div>
        ${firstLoss ? '' : rules}
        <div class="results-nav"><button id="menu">All shifts</button><button id="mainMenu">Main menu</button></div>
      </div>
      <div class="extras">
      ${prog.unlocked.map(t=>`<div class="unlock">${t}</div>`).join('')}
      ${rewardBlock(go.reward)}
      ${rush.club?.extra ? '<div class="delta up">Sudden death · '+(margin===0?'Time expired':'Decided by one park')+'</div>' : ''}
      ${rush.club?.wave.totalJobs ? '<div class="delta up">Panic Wave · '+rush.club.wave.totalJobs+(rush.club.wave.totalJobs===1?' job':' jobs')+' at ×2 tips'+(rush.club.wave.wins?' · +'+(50*rush.club.wave.wins)+' bonus':'')+'</div>' : ''}

      ${goal ? `<div class="pet-progress"><span>${goal.icon} ${goal.name}</span><progress value="${progress}" max="${goal.price}"></progress><span>${afford ? 'Ready to adopt' : (goal.price - progress) + ' coins left'}</span></div>` : ''}
      ${afford ? `<div class="replay-options"><button id="shopPet">Adopt ${afford.name}</button></div>` : ''}
      ${rush.club?.finds.length ? '<button class="daily-ticket" id="garageResult"><b>New in Crazy Garage →</b>'+rush.club.finds.map(c=>c.icon+' '+c.name).join(' · ')+'</button>' : ''}
      ${go.daily ? '<button class="daily-ticket" id="dailyPlay"></button>' : ''}
      <details><summary>Shift breakdown${firstLoss && go.series ? ' & series rules' : ''}</summary>
        ${firstLoss ? bestNote + rules : ''}
        <div class="goals">${goals}</div>
        ${Number.isInteger(info.bestMargin) ? '<div class="result-stats">Best margin ' + (info.bestMargin > 0 ? '+' : '') + info.bestMargin + '</div>' : ''}
        <div class="breakdown">
          <div><b>${rush.parked}</b>PARKED</div><div><b>${rush.delivered}</b>RETURNED</div>
          <div class="${st.crashes ? 'bad' : ''}"><b>${st.crashes}</b>CRASHES</div>
          <div class="${lost ? 'bad' : ''}"><b>${lost}</b>GUESTS LOST</div>
        </div>
        <div class="result-stats">${cleared ? 'Lot cleared · +' + clearBonus + ' points' : 'Time expired'}</div>
        ${coinReward ? `<div class="coin-reward"><b>Wallet · ${coinBalance} coins</b>
        <small>Parking ${coinReward.parked} · Returns ${coinReward.handoffs} · Stars ${coinReward.stars} · Clean ${coinReward.clean} · Perfect ${coinReward.perfect} · First clear ${coinReward.firstClear}</small></div>` : ''}
        ${pet ? `<div class="coin-reward pet-card"><b>${pet.icon} ${pet.name} · +${pet.gain} bond</b><span>“${pet.line}”</span><small>Bond ${pet.bond} ${pet.tier ? pet.perk : ''} ${pet.tierUp ? '· New perk!' : ''}</small></div>` : ''}
        ${highlights}${unlock}
        <div class="advice">${adviceFor(st)}</div>
        </details>
      </div>
    </section>`,
    { ...(go.next ? { next: go.next } : {}), ...(go.reward?.state === 'ready' ? { rewardXp: () => claimReward(go.reward) } : {}),
      ...(go.practice ? { practice: go.practice } : {}), ...(go.series ? { series: go.series } : {}),
      ...(rush.club?.finds.length ? {garageResult:showGarage} : {}), ...(go.daily ? { dailyPlay: go.daily } : {}), again: go.again, ...(afford ? { shopPet: showCompanionShop } : {}), menu: showLevelSelect, mainMenu: showTitle });
  refreshDaily();
}

export function showExhibition({ series, you, rival, shift }, go) {
  const ongoing = series && !series.done;
  const verdict = (a, b) => a === b ? 'Draw' : a > b ? 'You win' : 'Rival wins';
  const margin = series?.done ? series.wins-series.losses : you-rival;
  const title = series?.done ? verdict(series.wins, series.losses) + ' · Series over' : verdict(you, rival);
  showCard(`<section class="scorecard receipt ${margin<0?'defeat':margin>0?'victory':'draw'}">
    <div class="recap">
    <div class="hero-eyebrow">${series ? 'BEST OF THREE · ROUND ' + series.rounds : 'PRACTICE'} · ${shift}</div>
    <h1>${title}</h1>
    ${duel(you,rival)}
    ${series ? `<div class="result-stats">Rounds won · You ${series.wins} – ${series.losses} Rival</div>` : ''}
    </div><div class="dispatch">
    <div class="result-tip">${ongoing ? 'Next round · ' + roundRule(series).title + ' · First to two wins or most wins after three rounds.' : 'Campaign records and wallet unchanged.'}</div>
    <button class="play rush" id="next">${ongoing ? 'Round ' + (series.rounds + 1) : 'Play campaign shift'} →</button>
    <div class="replay-options">${!ongoing ? '<button id="again">' + (series ? 'New series' : 'Practice again') + '</button>' : ''}
    <button id="menu">All shifts</button><button id="mainMenu">Main menu</button></div>
  </div></section>`, { next: go.next, ...(!ongoing ? { again: go.again } : {}), menu: showLevelSelect, mainMenu: showTitle });
}

export function showDailyResults(plan, result, jobs, rival, again) {
  const message = !result.saved ? 'Save unavailable · Session only' : result.coins ? '+' + result.coins + ' coins saved' :
    result.wonToday ? 'Daily reward already collected' : 'First win earns ' + DAILY_COINS + ' coins';
  const tip = jobs < plan.target ? 'Aim for ' + plan.target + '+ jobs. Each park or return counts.' :
    jobs <= rival ? 'Target reached. Finish ahead of the rival to win.' : 'Target cleared. Can you widen the gap?';
  showCard(`<section class="scorecard receipt ${result.won?'victory':'defeat'}">
    <div class="recap">
    <div class="hero-eyebrow">DAILY · ${plan.name} · <span style="white-space:nowrap">${plan.date} UTC</span></div>
    <h1>${result.won ? 'Daily <em>won!</em>' : 'Try <em>again?</em>'}</h1>
    ${duel(jobs,rival)}
    <div class="result-stats">Target ${plan.target}+ · Best ${result.best} jobs · Best margin ${result.bestMargin > 0 ? '+' : ''}${result.bestMargin}</div>
    </div><div class="dispatch">
    <div class="result-tip">${tip}</div>
    <div class="preview">${message} · Wallet ${save.coins}</div>
    <button class="play rush" id="again" data-daily-date="${plan.date}">Replay daily →</button>
    <div class="results-nav"><button id="mainMenu">Main menu</button><button id="shopPet">Companions</button></div>
    <div class="match-note" id="dailyNext"></div>
  </div></section>`, { again, mainMenu: showTitle, shopPet: showCompanionShop });
  refreshDaily();
}
