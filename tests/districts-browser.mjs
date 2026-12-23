import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launchTest } from './browser-fixture.mjs';

const {browser,url,close}=await launchTest();
const out=process.env.SNAPS;
const night=process.argv.includes('--night');
const levels=night?[3,5,8,9]:[4,6,7,10];
if(out)mkdirSync(out,{recursive:true});
try {
  for(const [id,width,height] of [['m',844,390],['d',1280,720],['s',568,320],['p',390,844]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:id!=='d',isMobile:id!=='d',
      reducedMotion:id==='s'?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error' && !m.text().includes('favicon'))errors.push(m.text())});
    const snap=async tag=>{if(out)await page.screenshot({path:out+'/'+id+tag+'.jpg',quality:92})};
    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector('#startRush:enabled'));
    await page.evaluate(async()=>{
      window.S=await import('/state.js');
      window.sh=await import('/shifts.js');
      window.world=await import('/world.js');
      window.core=await import('/core.js');
      window.venues=await import('/venues.js');
      const {closePerkPicker}=await import('/shifts-world.js');
      window.begin=level=>{sh.startRush({level});closePerkPicker();S.rush.rival.think=60;};
    });
    for(const level of levels){
      await page.evaluate(n=>begin(n),level);
      await page.waitForFunction(()=>S.rush.elapsed>=2.5);
      await snap(level);
      const check=await page.evaluate(()=>{
        const matrix=core.scene.getObjectByName('bay-outline-batch').instanceMatrix.array;
        const visible=S.slots.filter(s=>{
          const p=core.worldToScreen(s.x,s.z,0);
          return p.x>0 && p.x<innerWidth && p.y>0 && p.y<innerHeight;
        }).length;
        const aligned=S.slots.every((s,i)=>Math.hypot(matrix[i*16+12]-s.x,matrix[i*16+14]-s.z)<.001);
        return {map:world.surf.asphalt.map?.name,visible,aligned,draws:core.renderer.info.render.calls};
      });
      if(night){
        const art=await page.evaluate(n=>{
          const get=name=>core.scene.getObjectByName(name);
          return [get('night-inlay-'+n)?.material.map.image.width,!!get('alpine-snow'),!!get('casino-jets')];
        },level);
        assert.deepEqual(art,[1024,level===9 && id!=='s',level===3]);
        if(level===3){
          const version=()=>page.evaluate(()=>core.scene.getObjectByName('casino-jets').instanceMatrix.version);
          const start=await version();
          await page.waitForTimeout(200);
          assert.equal(await version()>start,id!=='s');
        }
      }else assert.equal(check.map,'district-'+level);
      assert.ok(check.aligned);
      if(width>height)assert.equal(check.visible,8);
      if(level===6) {
        const active=await page.evaluate(()=>{
          venues.updateVenue(14.5);
          return !!core.scene.getObjectByName('terminal-flyover')?.visible;
        });
        assert.equal(active,id!=='s');
        await page.waitForTimeout(90);
        await snap('flight');
      }
      // Bring forward the wave to sample gameplay with several simultaneous jobs.
      await page.evaluate(()=>{
        const r=S.rush;
        r.doubleBell=false;
        r.reverseLesson=false;
        r.club.wave.left=.01;
        r.rival.think=0;
      });
      await page.waitForFunction(()=>S.rush.club.wave.phase==='warning');
      await page.evaluate(()=>S.rush.club.wave.left=.01);
      await page.waitForFunction(()=>S.rush.club.wave.phase==='live' && S.rush.club.wave.left<S.rush.club.wave.duration-1.2);
      await snap('wave'+level);
      assert.match(await page.innerText('#callLabel'),/RUSH/);
      console.log(id, level, check);
    }
    if(!night){
      await page.evaluate(()=>{S.rush.parked=8;sh.endRush(true)});
    await page.waitForSelector('.skyline-win');
    assert.equal(await page.locator('.skyline-win h1').evaluate(el=>getComputedStyle(el,'::before').animationName),
      id==='s'?'none':'skyBurst');
    await page.waitForTimeout(580);
    await snap('win');
    }
    await page.evaluate(ns=>{ns.forEach(n=>begin(n));begin(1)},levels);
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(()=>world.surf.asphalt.map.name.startsWith('district-')),false);
    assert.equal(await page.evaluate(()=>['casino-jets','alpine-snow','night-inlay-9'].some(name=>core.scene.getObjectByName(name))),false);
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await close()}
