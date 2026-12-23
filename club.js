import { pulse } from './haptics.js';
import { createWave, advanceWave, stopWave, inWave, waveJob } from './panic-wave.js';
import { G, rush, tutorial, rivalScore } from './state.js';
import { audio, bubble, popScore, scene, toast, worldToScreen } from './core.js';
import { save, persist } from './progress.js';
import { specialFor } from './fleet.js';
import { prop } from './club-art.js';
import { track } from './analytics.js';
import { reduceMotion } from './config.js';
import { rig } from './world.js';

const rivals = [
  ['Benny','Show-off','Watch and learn!','I was warming up!','My shoes are too shiny.'],
  ['Rocky','Key chaser','Fast hands!','Hey, my keys!','That was my good shoe!'],
  ['Sofia','Return specialist','Right on time.','Nice move. My turn.','I planned that.'],
  ['Max','Sprinter','Catch me!','How did you do that?!','Who put that there?!'],
  ['Ace','All-rounder','Too smooth.','Game on.','That stays between us.']
];
const events = ['cases','blackout','wedding','convoy'];
export function newClub(shift, enabled) {
  const [name,style,claim,lost,prank] = rivals[(shift-1)%rivals.length];
  return enabled ? {name,style,claim,lost,prank, chatAt:0, clean:0, ready:false, peel:null,
    wave:createWave(shift), panic:false, extra:false, event:null, finds:[], next:save.levels[shift]?.best ? Math.floor(Math.random()*2) : (shift-1)%events.length,
    intro:shift===1?13:24, bonus:0} : null;
}
export function rivalLine(kind, at) {
  const c=rush.club;
  if (!c || (kind!=='prank' && c.chatAt>rush.elapsed) || tutorial.on) return;
  c.chatAt=rush.elapsed+7;
  bubble(c.name+' · '+c[kind],at.x,at.z,2.15);
}
export function secretArrival() {
  const c=rush.club;
  if (!c || tutorial.on || c.extra || rush.arrived%5!==1) return null;
  return specialFor(rush.shiftNo, Math.floor(rush.arrived/5));
}
export function clubJob(car, perfect=false) {
  const c=rush.club;
  if (!c || c.extra || (tutorial.on && !rush.opening)) return 0;
  const clean=rush.stats.crashes===car.crashesAtEntry;
  if (!c.ready) {
    c.clean=clean ? c.clean+1 : 0;
    if (c.clean>=3) {
      c.ready=true;
      track('trick_ready');
    }
  }
  const secret=car.secret;
  if (secret && !rush.debugRun && !rush.sceneLab && !save.garage.includes(secret.id)) {
    save.garage.push(secret.id);
    persist();
    c.finds.push(secret);
    track('garage_discovery',{car:secret.id});
    toast(secret.icon+' '+secret.name+' added to Crazy Garage!');
  }
  return waveJob() + (secret?.id==='royal' && perfect ? 50 : 0);
}
export function clubTip(base,car) {
  if (car.secret?.id==='sundae' && car.crashesAtEntry===rush.stats.crashes) base*=2;
  return inWave() || rush.club?.event?.kind==='blackout' ? base*2 : base;
}

function clearEvent(c) {
  const e=c?.event;
  if (!e) return;
  for (const item of e.items) scene.remove(item);
  if (e.light) {
    rig.hemi.intensity=e.light[0];
    rig.moon.intensity=e.light[1];
  }
  c.event=null;
}
export function cleanClub() {
  stopWave();
  document.body.dataset.wave='';
  const c=rush.club;
  clearEvent(c);
  if (c?.peel) { scene.remove(c.peel); c.peel=null; }
  document.body.dataset.finale='';
  const tray=document.getElementById('tricks');
  if (tray) tray.hidden=true;
}
export function startChaos(kind) {
  const c=rush.club;
  if (!c || tutorial.on || c.event || c.panic || ['live','warning','rest'].includes(c.wave.phase)) return;
  if (kind !== 'cases' && kind !== 'blackout') return;
  const event=c.event={kind,before:c.bonus,age:0,items:[],duration:15};
  const add=id=>{const item=prop(id); event.items.push(item); scene.add(item);return item;};
  if (kind==='cases') {
    event.label='Lost bags';
    for (const [x,z] of [[-6,4.8],[0,5.8],[6,4.8]]) add('case').position.set(x,0,z);
    toast('Lost luggage · Collect pink bags for +15 points each');
  } else {
    event.label='Night shift · ×2 tips';
    if(rig.hemi && rig.moon) {
      event.light=[rig.hemi.intensity,rig.moon.intensity];
      rig.hemi.intensity*=.34;
      rig.moon.intensity*=.22;
    }
    toast('Lights out · Double tips for 15 seconds!');
  }
  audio.play('vip');
  track('chaos_start',{kind});
}
function bonus(value,point) {
  G.score+=value;
  rush.club.bonus+=value;
  const p=worldToScreen(point.x,point.z,1.1);
  popScore('+'+value+' PTS',p.x,p.y,'#62ffd6');
  audio.play('good');
}
function stepChaos(c,dt) {
  const e=c.event;
  if(!e) return;
  e.age+=dt;
  const actor=G.activeCar || rush.pl;
  const near=(p,r)=>Math.hypot(actor.x-p.x,actor.z-p.z)<r;
  e.items.forEach((item,i)=>{
    const p=item.position;
    if(item.visible) {
      p.x=[-6,0,6][i]+Math.sin(e.age*.85+i)*1.3;
      if(!reduceMotion) item.rotation.y=e.age*1.8;
      if(near(p,G.activeCar?1.65:1.1)){
        item.visible=false;
        bonus(15,p);
      }
    }
  });
  if(e.age>=e.duration || (e.kind==='cases' && e.items.every(item=>!item.visible))) {
    track('chaos_end',{kind:e.kind,points:c.bonus-e.before});
    clearEvent(c);
  }
}

export function useTrick(action) {
  const c=rush.club, rv=rush.rival;
  if(!c?.ready || !rv || G.mode!=='rush' || !G.running || G.paused || rush.picking || tutorial.on || G.activeCar || c.extra || rush.doneT!=null) return;
  if(action==='whistle') {
    if(rv.state!=='walk' || rv.stun>0) { toast('Whistle when '+c.name+' is running'); return; }
    rv.stun=1.65;
    audio.play('whistle');
    rivalLine('prank',rv);
  } else if(action==='coffee') {
    rush.coffee=Math.max(6,rush.coffee);
    toast('Coffee rush · Sprint for 6 seconds!');
  } else if(action==='peel') {
    if(c.peel) { toast('One banana at a time!'); return; }
    c.peel=prop('peel');
    c.peel.position.set(rush.pl.x,.07,rush.pl.z);
    scene.add(c.peel);
    c.peelT=14;
    toast('Banana planted · Lure '+c.name+' over it!');
  } else return;
  c.ready=false;
  c.clean=0;
  if(action!=='whistle') audio.play('power');
  audio.buttonSound();
  pulse('success');
  track('trick_used',{action});
}
export function bindTricks() {
  const tray=document.getElementById('tricks');
  if(!tray) return;
  // A secondary touch does not reliably generate a click while the stick is held.
  tray.addEventListener('pointerdown',event=>{
    const btn=event.target.closest('[data-trick]');
    if(!btn || event.button!==0 || event.pointerType==='mouse') return;
    event.preventDefault();
    useTrick(btn.dataset.trick);
  });
  tray.addEventListener('click',event=>{
    // Retain mouse and keyboard activation without replaying a touch tap.
    if(event.detail && (event.pointerType==='touch' || event.pointerType==='pen' || event.sourceCapabilities?.firesTouchEvents)) return;
    const btn=event.target.closest('[data-trick]');
    if(btn){useTrick(btn.dataset.trick);btn.blur();}
  });
  tray.addEventListener('contextmenu',event=>event.preventDefault());
}
export function renderClub() {
  const c=rush.club;
  const active=G.running && G.mode==='rush' && !rush.picking && !G.paused && !tutorial.on && c;
  const tray=document.getElementById('tricks');
  if(tray) tray.hidden=!(active && c.ready && !G.activeCar && !c.extra && rush.doneT==null);
  const phase=active && !c.extra && rush.doneT==null ? c.wave.phase : '';
  if(document.body.dataset.wave!==phase) document.body.dataset.wave=phase;
  const finale=active && c.panic ? (c.extra?'extra':'panic'):'';
  if(document.body.dataset.finale!==finale) document.body.dataset.finale=finale;
}
export function stepClub(dt) {
  const c=rush.club;
  if(!c || tutorial.on || c.extra || rush.doneT!=null) return;
  const rv=rush.rival;
  if(c.peel){
    c.peelT-=dt;
    const p=c.peel.position;
    if(rv.state==='walk' && Math.hypot(rv.x-p.x,rv.z-p.z)<1.15) {
      rv.stun=2.2;
      if(rv.fig) rv.fig.slip=1;
      rivalLine('prank',rv);
      audio.play('slip');
      c.peelT=0;
    }
    if(c.peelT<=0){scene.remove(c.peel);c.peel=null;}
  }
  const close=Math.abs(rush.parked+rush.delivered-rivalScore())<=2;
  if(!c.panic && G.seconds<=20 && close){
    clearEvent(c);
    c.panic=true;
    toast('PANIC TIME · Every job counts!');
    track('panic_time');
    audio.play('vip');
  }
  advanceWave(dt);
  const waveBusy=['warning','live','rest'].includes(c.wave.phase);
  if(!waveBusy && !c.panic && !rush.reverseLesson && !rush.sceneLab && !c.event && G.seconds>25){
    c.intro-=dt;
    if(c.intro<=0 && rush.calls.length<2 && (!rush.closingNoted || (rush.shiftNo===1 && c.next===0))){
      const kind=events[c.next++ % events.length];
      c.intro=48+Math.random()*16;
      if(kind==='convoy' && rush.guestTotal-rush.arrived<3) startChaos('cases');
      else if(kind==='cases' || kind==='blackout') startChaos(kind);
      else {c.party=kind; rush.eventIn=0;}
    }
  }
  stepChaos(c,dt);
}
