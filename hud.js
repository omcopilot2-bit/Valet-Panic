// The Shifts HUD: score, duel count, guest / tutorial banner and the urgent-guest card. Pure reads of the shared state, refreshed ~10x a second.
import { rivalBadge } from './uniforms.js';
import { duelPoints, roundRule } from './replay.js';
import { quirkLine } from './cars.js';
import { COLOR_NAMES, SPECIALS, HANDOFF, HANDOFF_ANGLE, HANDOFF_YAW, PARK_ANGLE, angleDifference } from './config.js';
import { colorHex, ui, parkRadius, parkSpeed, parkYaw } from './core.js';
import { cars, G, layout, openJobs, routeTarget, rivalScore, rush, tutorial } from './state.js';

const MODEL_NAMES = { 'sedan.glb': 'sedan', 'suv-luxury.glb': 'luxury SUV', 'sedan-sports.glb': 'sports sedan', 'hatchback-sports.glb': 'sports hatchback', 'taxi.glb': 'taxi' };

function carsStillHere() {
  let n = 0;
  for (const c of cars) if (!c.leaving && !(c.handoffT > 0)) n++;
  return n;
}

const TUTORIAL_TEXT = {
  key: ['FIRST CAR', 'Run to the keys', () => layout.move + ' / arrows to move. Get close to hop in.'],
  park: ['PARK · GOLD RING', null, 'W to drive · A / D to turn. Ease off inside the ring.'],
  transition: ['PARKED · +1', 'Next up · Bay 07', 'A different guest is ready to leave.'],
  call: ['GUEST WAITING', 'Run to Bay 07', 'Follow the bell to the other car.'],
  deliver: ['RETURN · GREEN RING', 'Drive to PICK-UP →', 'Back out with S + A. Face right, then hold W.'],
  done: ['RETURNED · +1', 'Rival incoming!', 'Race to the next keys. Each park and return scores one point.'],
};
const TOUCH_HINT = {
  key: 'DRAG TO RUN', park: 'GAS + STEER · GOLD RING', call: 'DRAG TO RUN', deliver: 'REVERSE · THEN DRIVE RIGHT',
};

const completed = { key: 0, park: 1, transition: 2, call: 2, deliver: 3, done: 4 };

// Only replace the current instruction near the destination. Use the
// same distance, speed and angle tests as auto-park and hand-off.
export function approachCue(car) {
  const returning = car.delivering;
  const goal = returning ? HANDOFF : car.slot;
  if (!goal) return null;
  const d = Math.hypot(car.x - goal.x, car.z - goal.z);
  const radius = parkRadius();
  if (d > radius * 1.2) return null;
  const speed = Math.abs(car.speed);
  if (speed > parkSpeed() * 0.7) return 'Ease off the gas';
  const inPosition = returning ? d <= radius * 0.6 || (d <= radius && speed < 0.4)
    : d <= radius * (tutorial.on ? 0.85 : 0.6);
  if (!inPosition) return 'Aim for the centre';
  const angle = angleDifference(car.yaw, returning ? HANDOFF_YAW : parkYaw(goal));
  if (angle > (returning ? HANDOFF_ANGLE : PARK_ANGLE)) {
    if (tutorial.on && d <= radius * 0.85) return 'Let go to line up';
    if (returning) return 'Point the nose right';
    return speed < 0.5 ? 'Hold still to line up' : 'Stop to line up';
  }
  return returning ? 'Returning…' : 'Parking…';
}

export function updateRushHUD() {
  const target = rush.scoreTarget;
  const beaten = target && G.score > target;
  ui.scoreLabel.textContent = target ? (beaten ? 'BEAT LAST' : 'BEAT ' + target) : 'SHIFT SCORE';
  ui.scoreLabel.dataset.beaten = beaten ? 'yes' : '';
  ui.brief.dataset.job = tutorial.on ? String(completed[tutorial.step] ?? 0) : '';
  ui.brief.dataset.ready = '';
  ui.score.textContent = String(G.score).padStart(3, '0');
  ui.streak.textContent = '×' + rush.mult;
  ui.streak.classList.toggle('hot', rush.mult >= 3);
  const you = duelPoints(rush, rush.series), rvN = rivalScore();
  if (rush.daily) {
    ui.scoreLabel.textContent = 'DAILY JOBS';
    ui.score.textContent = you + '/' + rush.daily.target;
    ui.scoreLabel.dataset.beaten = you >= rush.daily.target && you > rvN ? 'yes' : '';
  }
  ui.lives.textContent = tutorial.on && !rush.opening ? '–' : rush.sceneLab ? `LAB ${you}–${rvN}` : `${you}–${rvN}${you === rvN ? '' : you > rvN ? ' ▲' : ' ▼'}`; // campaign duel score; show the same score while testing
  ui.lives.style.color = tutorial.on || rush.sceneLab || you === rvN ? '' : you > rvN ? 'var(--mint)' : 'var(--coral)';
  ui.step.textContent = rush.daily ? 'DAILY · Beat the rival with ' + rush.daily.target + '+ jobs' : rush.sceneLab ? `SCENE LAB · ${rush.lv.name}` : `${rush.debugRun ? 'TEST · ' : ''}SHIFT ${rush.shiftNo || rush.lv.id} · ${rush.lv.name}${rush.lv.challengeName ? ` · ${rush.lv.challengeName}` : ''}${rush.stats.perks.length ? ' ' + rush.stats.perks.join('') : ''}`;
  ui.bar.style.width = (tutorial.on || rush.sceneLab ? 0 : Math.min(100, rush.elapsed / rush.lv.secs * 100)) + '%';
  const timeLabel = document.getElementById('timeLabel');
  const club=rush.club;
  const face=document.getElementById('rivalFace');
  const name=club?.name || 'Benny';
  if(face && face.dataset.name!==name){
    face.dataset.name=name;
    face.innerHTML=rivalBadge(name);
  }
  const wave=club?.wave;
  const warning=wave?.phase==='warning', waveLive=wave?.phase==='live';
  const comboLabel=document.getElementById('comboLabel');
  if(comboLabel) comboLabel.textContent='COMBO';
  const duelLabel=document.getElementById('duelLabel');
  if(duelLabel) duelLabel.textContent=club && !tutorial.on ? 'YOU–'+club.name.toUpperCase() : 'YOU–RIVAL';
  if (timeLabel) timeLabel.textContent = club?.extra ? 'TIEBREAK' : club?.panic ? 'PANIC' : rush.sceneLab || rush.debugRun ? 'TEST' : 'TIME';
  ui.brief.dataset.mode = 'arrival';
  ui.jarFill.style.width = (rush.meter * 100) + '%';
  ui.jarLabel.textContent = rush.chain > 0 ? `CHAIN ${rush.chain}` : '';
  ui.jar.style.visibility = rush.chain > 0 && !tutorial.on ? '' : 'hidden';

  ui.title.textContent = '';
  const pl = rush.pl;
  const bayName = (sl) => String(sl ? sl.id : 0).padStart(2, '0');
  if (G.activeCar && G.activeCar.delivering) {
    const dc = G.activeCar.call;
    ui.callLabel.textContent = 'RETURN TO GUEST' + (dc && !tutorial.on ? ` · ${Math.max(0, Math.ceil(dc.left))}s` : '');
    ui.callMain.textContent = 'Drive to pick-up →';
  } else if (G.activeCar && G.activeCar.slot) {
    const nx = rush.nextSlot && !rush.nextSlot.car ? ' → ' + String(rush.nextSlot.id).padStart(2, '0') : '';
    ui.callLabel.textContent = G.activeCar.vipActive ? `⭐ VIP · DOUBLE SCORE · ${Math.ceil(G.vipLeft)}s` : 'PARK FAST · KEEP THE COMBO';
    ui.callMain.textContent = `Park in bay ${bayName(G.activeCar.slot)}${nx}`;
  } else {
    // The actual job and any alternative are filled below from the same route as the arrow.
    ui.callLabel.textContent = 'ON FOOT · NEXT GUEST COMING';
    if(tutorial.on || rush.sceneLab || !routeTarget()) ui.callMain.textContent='Hang tight…';
  }
  if (rush.sceneLab) {
    ui.callLabel.textContent += ' · SCENE LAB';
  } else if (!tutorial.on) {
    const left = Math.max(0, rush.guestTotal - rush.arrived) + carsStillHere();
    ui.callLabel.textContent += ` · ${left} CAR${left === 1 ? '' : 'S'} LEFT`;
  }
  let text = `Roll into the glowing ring. It parks itself.${quirkLine(G.activeCar)}`;
  const fx = [];
  if (club?.event) fx.push(club.event.label+' '+Math.ceil(club.event.duration-club.event.age)+'s');
  if (G.activeCar?.secret) fx.push(G.activeCar.secret.name+' · '+G.activeCar.secret.tip);
  if (rush.nitro > 0) fx.push(`⚡ NITRO ${Math.ceil(rush.nitro)}s · hold W`);
  if (rush.boost > 0) fx.push(`💰 ×2 SCORE ${Math.ceil(rush.boost)}s`);
  if (rush.coffee > 0) fx.push(`☕ COFFEE ${Math.ceil(rush.coffee)}s`);
  if (rush.wedding > 0) fx.push(`💒 WEDDING +30% ${Math.ceil(rush.wedding)}s`);
  if (fx.length) text = fx.join(' · ');
  else if (G.activeCar && G.activeCar.delivering) text = 'Back out and drive into the green PICK-UP ring. Stop inside and it hands over (or press Space).';
  else if (pl && pl.mode === 'foot') text = rush.near ? '👉 Stay next to the car to hop in (or press E).' : 'You are on foot: follow the arrow to the 🔑 / 🔔 car.';
  ui.text.textContent = text;

  if (rush.reverseCar && G.activeCar === rush.reverseCar) {
    const ready = Math.cos(G.activeCar.yaw) > 0.75;
    const touch = document.body.dataset.touch === 'true';
    ui.callLabel.textContent = 'REVERSE LESSON · BAY 01';
    ui.callMain.textContent = ready ? 'Reverse into the ring ↑' : 'Face the exit ↓';
    ui.text.textContent = ready ? 'Back up to the gold ring. Alignment help is on.' : 'Turn right while rolling. Point the nose down.';
    if (touch) ui.callLabel.textContent = ready ? 'BAY 01 · HOLD REVERSE' : 'BAY 01 · GAS + RIGHT';
  }
  const jobs = !tutorial.on && pl?.mode === 'foot' && !rush.sceneLab ? openJobs() : [];
  const rv = rush.rival;
  const selected = routeTarget();
  const rule = roundRule(rush.series);
  let job='wait';
  if(G.activeCar) job=G.activeCar.delivering?'pickup':'park';
  else if((selected && selected===rush.waiting) || rush.previewKeys || (tutorial.on && tutorial.step==='key')) job='keys';
  else if(selected || (tutorial.on && tutorial.step==='call')) job='bell';
  if(rush.sceneLab && selected && !G.activeCar){
    ui.callLabel.textContent='SCENE LAB · RUN TO CAR';
    ui.callMain.textContent=selected===rush.waiting?'Keys':'Bay '+bayName(selected.slot);
  }
  ui.brief.dataset.route=job;
  if(job==='bell' && selected?.color!=null)ui.brief.style.setProperty('--vehicle',colorHex(selected));
  else ui.brief.style.setProperty('--vehicle','transparent');
  ui.brief.dataset.choice=jobs.length>1?'yes':'';
  const remaining=job==='keys'?rush.waiting?.waitLeft:job==='bell'?selected?.call?.left:G.activeCar?.call?.left;
  ui.brief.dataset.urgent=!tutorial.on && remaining<=6 ? 'yes' : '';
  ui.routeBtn.hidden = jobs.length < 2;
  if (jobs.length) {
    const challenge = rv?.target?.car;
    const parking = selected === rush.waiting;
    const seconds = Math.ceil(parking ? selected.waitLeft : selected.call.left);
    const label = parking ? 'Keys' : 'Bay ' + bayName(selected.slot);
    const intent = challenge === rush.waiting && challenge ? 'RIVAL → KEYS'
      : jobs.includes(challenge) ? 'RIVAL → BAY ' + bayName(challenge.slot) : '';
    ui.callLabel.textContent = jobs.length > 1
      ? (intent || 'CHOOSE A JOB') + (document.body.dataset.touch === 'true' ? ' · TAP TO SWITCH' : ' · F TO SWITCH')
      : intent || (rv?.state === 'drive' ? 'RIVAL DRIVING · YOUR MOVE' : 'RUN TO THE CAR');
    const points = parking ? rule.park : rule.deliver;
    if (jobs.length > 1) {
      const other = jobs[(jobs.indexOf(selected)+1)%jobs.length];
      const alt = other === rush.waiting ? 'Keys' : 'Bay ' + bayName(other.slot);
      const altPoints = other === rush.waiting ? rule.park : rule.deliver;
      const primary=label+(rush.series?' +'+points:' '+seconds+'s');
      const secondary=alt+(rush.series?' +'+altPoints:' '+Math.ceil(other===rush.waiting?other.waitLeft:other.call.left)+'s');
      if(ui.callMain.textContent!==primary+secondary){
        ui.callMain.textContent=primary;
        const alternate=document.createElement('span');
        alternate.className='alternate';
        alternate.textContent=secondary;
        ui.callMain.appendChild(alternate);
        ui.routeBtn.setAttribute('aria-label','Switch from '+primary+' to '+secondary);
      }
    } else ui.callMain.textContent = label + ' · ' + seconds + 's' + (rush.series ? ' · +' + points : '');
  } else if (rv && !tutorial.on && !rush.sceneLab && !G.activeCar && rv.state === 'drive') {
    ui.callLabel.textContent = rv.car?.rivalDrive?.kind === 'deliver' ? 'RIVAL RETURNING' : 'RIVAL PARKING';
    const nextKeys = rush.inbound || rush.queued.length || rush.arrived < rush.guestTotal;
    const lastReturn = !nextKeys && rv.car?.rivalDrive?.kind === 'deliver' && ![...cars].some(c=>c.parked);
    ui.callMain.textContent = nextKeys ? 'Head to drop-off' : lastReturn ? 'Final return' : 'Watch for a bell';
  }
  // During the last guest's stay there may be no other keys to collect.
  if (!tutorial.on && !rush.sceneLab && !G.activeCar && !rush.waiting && !rush.inbound &&
      !rush.calls.length && rush.arrived >= rush.guestTotal && rv?.state !== 'drive' && !rush.club?.extra) {
    let next = null;
    for (const c of cars) {
      if (c.parked && !c.called && !c.leaving && (!next || (c.stayLeft || 0) < next.stayLeft)) next = c;
    }
    if (next?.stayLeft > 0 && next.stayLeft >= (next.leaveIn || 0)) {
      ui.callLabel.textContent = 'NEXT RETURN · BAY ' + bayName(next.slot);
      ui.callMain.textContent = 'Bell in ' + Math.ceil(next.stayLeft) + 's';
    }
  }
  if (rush.doneT != null) {
    ui.callLabel.textContent = 'FINAL DUEL SCORE';
    ui.callMain.textContent = 'You ' + you + ' – ' + rvN + ' Rival';
  }
  if (rv?.state === 'walk' && G.activeCar && !G.activeCar.vipActive && !G.activeCar.delivering && !tutorial.on && !rush.reverseLesson && rv.stun <= 0 &&
      Math.hypot(G.activeCar.x-rv.x, G.activeCar.z-rv.z)<6 && !approachCue(G.activeCar)) {
    ui.callLabel.textContent = document.body.dataset.touch === 'true' ? 'HONK TO SLOW RIVAL' : 'H · HONK TO SLOW RIVAL';
  }
  if (rush.series && jobs.length < 2) ui.callLabel.textContent = 'R' + (rush.series.rounds+1) + ' · ' + rule.title.toUpperCase() + ' · ' + ui.callLabel.textContent;
  if (rush.series || rush.practice) {
    const series = rush.series;
    ui.step.textContent = series ? 'ROUND ' + (series.rounds + 1) + '/3 · ' + series.wins + '–' + series.losses : 'PRACTICE · SLOW RIVAL';
  }
  if (tutorial.on && TUTORIAL_TEXT[tutorial.step]) {
    const [label, main, rawBody] = TUTORIAL_TEXT[tutorial.step];
    const body = typeof rawBody === 'function' ? rawBody() : rawBody;
    const touch = document.body.dataset.touch === 'true';
    ui.callLabel.textContent = touch && TOUCH_HINT[tutorial.step] || label;
    if (tutorial.step === 'deliver' && G.activeCar) {
      const facingRight = Math.sin(G.activeCar.yaw) > 0.8;
      ui.callLabel.textContent = facingRight ? (touch ? 'GAS · GREEN RING' : 'RETURN · GREEN RING')
        : (touch ? 'REVERSE + STEER LEFT' : 'BACK OUT · S + A');
    }
    if (tutorial.step === 'done' && !rush.opening) {
      ui.callMain.textContent = 'Practice complete!';
      ui.text.textContent = 'Time for your first duel.';
      return;
    }
    if (tutorial.step === 'key' && rush.opening) {
      ui.callLabel.textContent = touch ? 'DRAG TO RUN · AIM FOR 2–0' : 'FIRST JOB';
    }
    ui.callMain.textContent = main || `Drive to bay ${bayName(G.activeCar && G.activeCar.slot)}`;
    ui.text.textContent = touch && TOUCH_HINT[tutorial.step] ? 'Get close to enter. Stop in the ring to finish.' : body;
    if (tutorial.step === 'key' && rush.opening) ui.text.textContent = (touch ? 'Drag' : layout.move) + ' to run. Park and return for a 2–0 lead.';
  }
  const cue = G.activeCar && approachCue(G.activeCar);
  if (cue) {
    ui.callMain.textContent = cue;
    ui.brief.dataset.ready = cue === 'Parking…' || cue === 'Returning…' ? 'yes' : '';
    if (tutorial.on) ui.callLabel.textContent = G.activeCar.delivering ? 'RETURN · GREEN RING' : 'PARK · GOLD RING';
    if (tutorial.on) ui.text.textContent = G.activeCar.delivering ? 'The green ring is the pickup point.' : 'Stay inside the gold ring.';
  }
  if (tutorial.on && ['key','park','call','deliver'].includes(tutorial.step)) {
    ui.callLabel.textContent = (completed[tutorial.step]+1) + '/4 · ' + ui.callLabel.textContent;
  }
  if(club?.extra) {
    ui.callLabel.textContent='SUDDEN DEATH · FIRST PARK WINS';
    if(rush.waiting) ui.callMain.textContent='Race for the keys!';
    else if(rv?.car) ui.callMain.textContent=club.name+' has the keys!';
  }
  else if(club?.panic) ui.callLabel.textContent='PANIC TIME · '+ui.callLabel.textContent;
  else if(club && !tutorial.on && !rush.reverseLesson && !G.activeCar && !rush.waiting && !jobs.length && !rv?.car) {
    ui.callLabel.textContent=club.name.toUpperCase()+' · '+club.style.toUpperCase();
    ui.callMain.textContent=club.ready?'Trick ready!':club.clean+'/3 clean jobs for a trick';
  }
  const firstRace = !G.activeCar && (rush.previewKeys || !!rush.waiting?.firstRace);
  document.getElementById('duelPanel').classList.toggle('first-race', firstRace);
  if (rush.previewKeys && !G.activeCar && !jobs.length) {
    ui.callLabel.textContent = 'YOU LEAD ' + you + '–' + rvN + ' · BEAT BENNY';
    ui.callMain.textContent = '← Run left now!';
  }
  // Use the existing two-line brief even in short landscape viewports.
  // The route and close-range driving cues always keep the larger line.
  if (warning || waveLive) {
    const seconds = Math.max(1, Math.ceil(wave.left));
    const remaining = Math.max(0, wave.goal - wave.jobs);
    const goal = remaining + (remaining === 1 ? ' JOB' : ' JOBS') + ' · +50 SCORE';
    ui.callLabel.textContent = warning ? 'RUSH IN ' + seconds + 's · ' + goal
      : remaining ? 'RUSH ' + seconds + 's · ' + goal
      : wave.left > wave.rewardUntil ? '✓ +50 SCORE · +1 DUEL JOB'
      : '✓ +50 SCORE · ×2 TIPS ' + seconds + 's';
    ui.brief.style.setProperty('--wave-time', Math.max(0,wave.left)/(warning ? 3 : wave.duration));
    if (!G.activeCar && !jobs.length && !rv?.car) {
      ui.callMain.textContent = rush.inbound || rush.queued.length ? 'Head to drop-off' : 'Watch for a bell';
    }
  }
  if (firstRace && rush.waiting?.firstRace && jobs.length===1 && !waveLive && !warning) {
    ui.callLabel.textContent = rv?.target ? 'RIVAL · BENNY IS RUNNING' : 'YOU LEAD ' + you + '–' + rvN;
    ui.callMain.textContent = 'Beat Benny to the keys!';
  } else if(!warning && !waveLive && !tutorial.on && !rush.series && jobs.length===1 && !rv?.target?.car && !club?.extra && !club?.panic){
    ui.callLabel.textContent=job==='keys'?'RUN TO DROP-OFF':'RUN TO THE BELL';
  }
  ui.routeBtn.title=jobs.length>1?'Switch job (F)':'';
  ui.brief.dataset.info = warning || waveLive ? '' : tutorial.on || (rush.reverseCar && G.activeCar === rush.reverseCar) || fx.length ? '1' : '';

  // The most urgent guest's banner: colour swatch + countdown, so the car is easy to find.
  const live = rush.calls.filter((k) => k.state !== 'rival');   // calls the rival is delivering are not yours to chase
  const urgent = live.length ? live.reduce((a, b) => (b.left < a.left ? b : a)) : null;
  if (urgent && jobs.length < 2 && (!G.activeCar || G.activeCar===urgent.car)) {
    const c = urgent.car;
    const who = `<span class="swatch" style="background:${colorHex(c)}"></span>The ${COLOR_NAMES[c.colorIndex].toLowerCase()} ${MODEL_NAMES[c.file] || 'car'}${c.special ? ' ' + SPECIALS[c.special].icon : ''}`;
    if (ui.owner.dataset.k !== who) { ui.owner.dataset.k = who; ui.owner.innerHTML = who; }
    const more = live.length > 1 ? ` · +${live.length - 1} more waiting` : '';
    ui.plate.textContent = tutorial.on ? 'RETURN THEIR CAR' : `RETURN THEIR CAR · ${Math.max(0, Math.ceil(urgent.left))}s${more}`;
    ui.pickup.classList.add('show');
  } else {
    ui.pickup.classList.remove('show');
  }
}
