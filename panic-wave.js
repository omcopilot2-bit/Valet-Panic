// Campaign traffic bursts use simulation seconds, so pausing also freezes the warning and reward.
import { G, rush, tutorial } from './state.js';
import { audio, toast } from './core.js';
import { track } from './analytics.js';

const themes = ['Hotel rush','Lunch crowd','Jackpot rush','Crew change','Curtain call',
  'Flight landed','Market rush','VIP convoy','Storm surge','Midnight rush'];

export function createWave(shift) {
  const tier = shift <= 3 ? 1 : shift <= 7 ? 2 : 3;
  return {
    phase:'idle', left:shift===1 ? 7 : shift===2 ? 12 : 16,
    number:0, limit:tier, duration:10+2*tier, goal:tier===1 ? 1 : 2,
    calls:tier===3 ? 3 : 2, jobs:0, wins:0, totalJobs:0, bellIn:0
  };
}

export const inWave = () => rush.club?.wave.phase==='live';

function change(w,phase,seconds) {
  w.phase=phase;
  w.left=seconds;
  rush.hudT=0;
}

export function stopWave() {
  const w=rush.club?.wave;
  if(!w) return;
  if(w.phase==='live') track('wave_end',{wave:w.number,jobs:w.jobs,won:w.jobs>=w.goal});
  change(w,'done',0);
}

export function advanceWave(dt) {
  const club=rush.club;
  const w=club?.wave;
  if(!w || w.phase==='done' || tutorial.on || rush.reverseLesson || rush.doubleBell ||
     rush.sceneLab || rush.picking || G.paused || club.extra || rush.doneT!=null) return;
  if(club.panic || G.seconds<=20) { stopWave(); return; }
  w.left-=dt;
  if(w.phase==='idle'){
    // Fast players can empty the short shifts before the scheduled cue.
    // Warn as the penultimate car is claimed, ahead of the last dispatch.
    const lastDispatch = !w.number && rush.shiftNo<=3 && rush.guestTotal-rush.arrived===1 &&
      !rush.inbound && !rush.waiting && !rush.queued.length;
    if((w.left>0 && !lastDispatch) || club.event || rush.wedding>0) return;
    // Don't create more obligations after closing or during the last sprint.
    if(rush.arrived>=rush.guestTotal || G.seconds<=w.duration+24) { stopWave(); return; }
    w.number++;
    w.jobs=0;
    w.rewardUntil=0;
    change(w,'warning',3);
    // Short shifts need enough new traffic for both valets. Longer ones
    // borrow from the regular queue, preserving their normal workload.
    if(rush.shiftNo<=3) rush.guestTotal+=rush.shiftNo===1 ? 2 : 1;
    const title=themes[rush.lv.id-1] || 'Overtime rush';
    toast(title+' · Park or return for double tips');
    audio.play('waveReady');
    track('wave_warning',{wave:w.number});
  } else if(w.phase==='warning'){
    if(w.left>0) return;
    change(w,'live',w.duration);
    w.bellIn=0;
    w.parties=0;
    audio.play('waveGo');
    track('wave_start',{wave:w.number,duration:w.duration,goal:w.goal});
  } else if(w.phase==='live'){
    w.bellIn-=dt;
    if(w.left>0) return;
    const won=w.jobs>=w.goal;
    track('wave_end',{wave:w.number,jobs:w.jobs,won});
    change(w,'rest',6);
    // Slow new work only. Never cancel an active guest or strand queued cars.
    rush.spawnIn=Math.max(rush.spawnIn,1);
    toast(won?'Rush cleared · +50 score banked!':w.jobs?'Nice save · Double tips banked!':'Rush over · Catch your breath');
    audio.play(won ? 'waveWin' : 'waveEnd');
  } else if(w.phase==='rest' && w.left<=0) {
    change(w,w.number<w.limit?'idle':'done',34);
  }
}

// Called only on a successful player park or handoff. Award immediately so
// even the last job of a shift counts and the flat bonus can't be multiplied.
export function waveJob() {
  if(!inWave()) return 0;
  const w=rush.club.wave;
  w.totalJobs++;
  w.jobs++;
  if(w.jobs!==w.goal) return 0;
  w.wins++;
  w.rewardUntil=w.left-2;
  rush.hudT=0;
  audio.play('power');
  track('wave_cleared',{wave:w.number,secondsLeft:Math.ceil(w.left)});
  return 50;
}
