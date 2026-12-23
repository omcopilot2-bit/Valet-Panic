import {launchTest} from './browser-fixture.mjs';
import fs from 'node:fs';
const {browser,url,close}=await launchTest();
try{
for(const shape of process.argv.slice(2)){
 const race=!!process.env.RACE;
 const portrait=shape==='portrait',out=process.env.TEMP+'/vp-'+shape+(race?'-race':'');
 fs.mkdirSync(out,{recursive:true});
 const p=await browser.newPage({viewport:portrait?{width:720,height:1080}:{width:1280,height:720},hasTouch:portrait,deviceScaleFactor:1.5});
 p.on('pageerror',console.error);
 await p.clock.install({time:new Date('2026-12-18T08:00:00Z')});
 await p.addInitScript(()=>{
   const raf=requestAnimationFrame;
   window.requestAnimationFrame=fn=>fn.name==='render'?(window.stepGame=fn,1):raf(fn);
 });
 await p.goto(url+'/?debug');
 await p.waitForFunction(()=>window.stepGame && document.querySelector('#startRush:enabled'));
 await p.clock.pauseAt(new Date('2026-12-18T08:01:00Z'));
 await p.evaluate(async race=>{
   const {clock}=await import('/core.js');
   clock.reset(); stepGame();
   if(race)__valet.startRush({level:1}); else document.querySelector('#startRush').click();
   window.keys=(await import('/state.js')).keys;
 },race);
 const stages=[];
 let stage=0;
 for(let i=0;i<625;i++){
   await p.clock.runFor(40);
   const next=await p.evaluate(([stage,race,i])=>{
     const v=__valet,r=v.rush;
     if(race){ if(i===26) keys.add('d'); if(i===42) keys.clear(); if(i===108) keys.add('a'); if(v.car){keys.clear();keys.add('w')} stepGame();return 0; }
     const ready=[r.waiting,v.car,v.car?.yaw>=2.15,r.parked,r.calls.length,v.car,v.car?.yaw<=1.57,r.delivered,r.rival && r.waiting];
     if(ready[stage])stage++;
     keys.clear();
     for(const k of ['','a','wa','w','','wa','sa','w','','a'][stage])keys.add(k);
     stepGame();
     return stage;
   },[stage,race,i]);
   if(next!==stage){stage=next;stages[stage]=i;console.log(shape,stage,i)}
   if(!process.env.DRY && (!race || (i>=82 && i<134)) && (!stages[8] || i<stages[8]+39))await p.screenshot({type:'jpeg',quality:93,path:out+'/'+String(i).padStart(4,'0')+'.jpg',timeout:6000});
   if(race && i>=165) break;
   if(stages[9] && i>=stages[9]+100)break;
 }
 if(!race && !stages[9]) throw Error('incomplete run '+stages);
 fs.writeFileSync(out+'/stages.json',JSON.stringify(stages));
 await p.close();
}
}finally{await close()}
