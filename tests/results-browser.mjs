// Force only the outcome at the scoring boundary. Run against source or an unpacked release.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { launchTest } from './browser-fixture.mjs';
const {browser,close,url}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  for (const touch of [false,true]) {
    const sizes=touch?[[568,320],[844,390],[320,568],[390,844],[768,1024]]:[[1280,720],[1024,600]];
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:{width:sizes[0][0],height:sizes[0][1]},reducedMotion:touch?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.url().includes('/venue-')&&!r.ok()) errors.push(r.url())});
    await page.goto(url);
    await page.waitForSelector('#startRush:enabled');
    const frame=()=>page.evaluate(async()=>(await import('/core.js')).renderer.info.render.frame);
    for (const [mode,margin] of [['win',5],['loss',-1],['draw',0],['daily',5],['practice',-1]]) {
      await page.evaluate(async([mode,m])=>{
        const {rush,G}=await import('/state.js');
        const {startRush,endRush}=await import('/shifts.js');
        startRush({level:1,daily:mode==='daily',practice:mode==='practice'});
        rush.parked=2+m;
        rush.rival.parked=2;
        G.score=165;
        endRush(true);
      },[mode,margin]);
      await page.waitForSelector('.scorecard');
      await page.waitForTimeout(touch?350:950);
      const frozen=await frame();
      const action=['win','practice'].includes(mode)?'#next':'#again';
      if (mode==='win') assert.equal(await page.locator('.stars .on').count(),3);
      if (mode==='loss') assert.match(await page.innerText('#again'),/Rematch/);
      if (mode==='draw') assert.match(await page.innerText('.scorecard h1'),/Dead heat/);
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await page.waitForTimeout(100);
        const metrics=await page.evaluate(sel=>{
          const el=document.querySelector(sel);
          const {x,y,width:w,height:h}=el.getBoundingClientRect();
          const overlay=document.querySelector('#overlay');
          return {x,y,w,h,hit:el.contains(document.elementFromPoint(x+w/2,y+h/2)),spill:overlay.scrollWidth-overlay.clientWidth,
            animated:document.querySelector('.scorecard').getAnimations({subtree:true}).length};
        },action);
        const {x,y,w,h,hit,spill,animated}=metrics;
        if(process.env.SNAPS && [568,390,1280,844].includes(width)) await page.screenshot({path:process.env.SNAPS+'/p8-'+mode+width+'.jpg',quality:90});
        assert.ok(x>=0&&x+w<=width&&y>=0&&y+h<=height&&h>=44&&hit&&spill<=1,JSON.stringify({mode,width,metrics}));
        if(touch) assert.equal(animated,0);
      }
      assert.equal(await frame(),frozen,'results should suspend WebGL');
      if(mode==='win'){
        await page.click('summary');
        await page.waitForSelector('.breakdown');
        await page.click('summary');
      }
      if(touch) await page.tap(action); else await page.click(action);
      await page.waitForFunction(async n=>(await import('/core.js')).renderer.info.render.frame>n,frozen,{timeout:5000});
      console.log(mode,touch?'touch':'desktop',sizes.length,'layouts, idle frames 0, resumed');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {await close()}

