import assert from 'node:assert/strict';
import {launchTest} from './browser-fixture.mjs';
import {pathToFileURL} from 'node:url';
const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  for (const gpu of ['Adreno (TM) 640','Mali-G57 MC2']) {
    const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390},deviceScaleFactor:2.75});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(name=>{
      Object.defineProperty(navigator,'deviceMemory',{value:8});
      Object.defineProperty(navigator,'hardwareConcurrency',{value:8});
      const original=WebGL2RenderingContext.prototype.getParameter;
      WebGL2RenderingContext.prototype.getParameter=function(p){
        return p===0x9246 ? name : original.call(this,p);
      };
    },gpu);
    await page.goto(url);
    await page.tap('#startRush:enabled');
    await page.evaluate(async()=>{
      window.S=await import('/state.js');
      window.core=await import('/core.js');
    });
    await page.waitForFunction(()=>S.rush.waiting);
    assert.deepEqual(await page.evaluate(()=>[core.renderer.shadowMap.enabled,core.renderer.getPixelRatio()]),[false,1.2]);
    await page.evaluate(()=>{
      const {pl,waiting}=S.rush;
      pl.x=waiting.x;pl.z=waiting.z+.95;
    });
    await page.waitForSelector('#brakeBtn:visible');
    const btn=page.locator('#brakeBtn');
    const before=await btn.boundingBox();
    await page.evaluate(()=>{
      const car=S.G.activeCar;
      window.old=[car.x,car.z];
      car.x=9.6;car.z=9;
    });
    await page.waitForSelector('#brakeBtn.clear-view',{timeout:4000});
    await page.waitForTimeout(160);
    assert.deepEqual(await btn.boundingBox(),before);
    assert.ok(await btn.evaluate(el=>Number(getComputedStyle(el).opacity)<.35));
    await btn.tap({timeout:2500});
    await page.evaluate(()=>{const c=S.G.activeCar;[c.x,c.z]=old});
    await page.waitForSelector('#brakeBtn:not(.clear-view)',{timeout:3000});
    // Inject slow frame timing to test the controller, not hardware throughput.
    await page.evaluate(()=>{core.clock.getDelta=()=>.1;});
    await page.waitForFunction(()=>core.renderer.getPixelRatio()===1,null,{timeout:12000});
    assert.deepEqual(await btn.boundingBox(),before);
    assert.deepEqual(errors,[]);
    console.log(gpu,'profile, fade, hit target and recovery passed');
    await page.close();
  }
} finally {await close()}
