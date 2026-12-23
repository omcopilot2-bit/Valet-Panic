import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    localStorage.setItem('valetSave2', JSON.stringify({tut:{rush:true}}));
    window.pulses=[];
    Object.defineProperty(navigator,'vibrate',{value:p=>{if(p)pulses.push(p);return true}});
    const connect=DynamicsCompressorNode.prototype.connect;
    window.peak=0;
    DynamicsCompressorNode.prototype.connect=function(dest){
      const tap=this.context.createScriptProcessor(1024,1,1);
      tap.onaudioprocess=e=>{
        for(const v of e.inputBuffer.getChannelData(0)) peak=Math.max(peak,Math.abs(v));
      };
      connect.call(this,tap);
      tap.connect(dest);
      return connect.call(this,dest);
    };
  });
  const peak=async (ms=300)=>{
    await page.evaluate(()=>window.peak=0);
    await page.waitForTimeout(ms);
    return page.evaluate(()=>window.peak);
  };
  const tap=async sel=>{
    await page.waitForTimeout(180);
    await page.evaluate(()=>pulses.length=0);
    await page.tap(sel,{timeout:4500});
    assert.deepEqual(await page.evaluate(()=>pulses),[9],sel);
  };
  await page.goto(url);
  await page.waitForSelector('#startRush:enabled');
  await tap('#levelsBtn');
  await page.waitForTimeout(500);
  assert.ok(await peak(850)>.002,'music continues beyond click');
  await tap('#menuBack');
  await tap('#startRush');
  await page.waitForFunction(async()=>!!(await import('/state.js')).rush.waiting);
  await tap('#pauseBtn');
  await page.waitForTimeout(500);
  assert.ok(await peak()<.0001,'paused gameplay silent');
  await tap('#steerWheel');
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(()=>peak)>.003,'audible pause setting');
  await page.evaluate(async()=>{(await import('/core.js')).audio.setLevel('effects',0);window.peak=0});
  await tap('#pauseSteerButtons');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>peak),0);
  await tap('#pauseMenu');
  await page.waitForTimeout(500);
  assert.ok(await peak(850)>.002,'lobby music after return');
  assert.deepEqual(errors,[]);
  console.log('Lobby audio, pause silence, independent button mix and haptics passed');
}finally{await close()}
