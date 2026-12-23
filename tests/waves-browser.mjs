import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
const {browser,url,close}=await launchTest();
try {
  for(const [width,height,touch] of [[568,320,true],[780,360,true],[390,844,true],[1280,720,false]]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:{width,height}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const wait=f=>page.waitForFunction(f,null,{timeout:7500});
    await page.goto(process.env.MOBILE_PREVIEW || url);
    await wait(()=>!document.querySelector('#startRush').disabled);
    await page.evaluate(async()=>{
      window.S=await import('/state.js');
      window.sh=await import('/shifts.js');
      window.core=await import('/core.js');
      window.menu=await import('/menus.js');
      sh.startRush({level:1});
      S.rush.rival.think=60;
      S.rush.club.wave.left=1;
    });
    await wait(()=>document.querySelector('#callLabel').innerText.startsWith('RUSH IN'));
    await wait(()=>document.body.dataset.wave==='live' && S.rush.waiting);
    await page.waitForTimeout(500);
    if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/panic'+width+'.png'});
    assert.match(await page.innerText('#callLabel'),/RUSH \d+s · 1 JOB · \+50 SCORE/);
    assert.equal(await page.innerText('#comboLabel'),'COMBO');
    assert.equal(await page.innerText('#scoreLabel'),'SHIFT SCORE');
    assert.match(await page.innerText('#streak'),/×\d/);
    assert.ok(await page.locator('#callLabel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const before=await page.evaluate(()=>{
      menu.setPaused(true);
      return S.rush.club.wave.left;
    });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>S.rush.club.wave.left),before);
    await page.evaluate(()=>{
      menu.setPaused(false);
      const c=S.rush.waiting;
      Object.assign(S.rush.pl,{x:c.x,z:c.z+1.2});
    });
    await wait(()=>S.G.activeCar);
    await page.evaluate(()=>{
      const c=S.G.activeCar;
      Object.assign(c,{x:c.slot.x,z:c.slot.z,yaw:core.parkYaw(c.slot),vx:0,vz:0,speed:0});
    });
    await wait(()=>S.rush.club.wave.wins===1 && document.querySelector('#callLabel').textContent.includes('✓ +50 SCORE · +1 DUEL JOB'));
    assert.ok(await page.evaluate(()=>S.G.score>=70 && S.rush.parked===1));
    await page.evaluate(()=>S.rush.club.wave.left=.05);
    await wait(()=>document.body.dataset.wave==='rest' && !document.querySelector('#callLabel').textContent.includes('+50'));
    await page.evaluate(()=>sh.endRush());
    await wait(()=>document.querySelector('.scorecard')?.textContent.includes('Panic Wave'));
    await page.evaluate(()=>sh.startRush({daily:true}));
    await wait(()=>!document.body.dataset.wave && !S.rush.club);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(width,'warning, timed bonus, pause/resume, rest, results and daily reset passed');
  }
}finally{await close()}
