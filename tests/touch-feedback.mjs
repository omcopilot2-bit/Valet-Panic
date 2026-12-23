import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    window.pulses=[];
    Object.defineProperty(navigator,'vibrate',{configurable:true,value:p=>{pulses.push(p);return true}});
  });
  const start=async()=>{
    await page.tap('#startRush:enabled');
    await page.evaluate(async()=>{window.S=await import('/state.js')});
    await page.waitForFunction(()=>S.rush.waiting);
  };
  await page.goto(url);
  await start();
  assert.deepEqual(await page.evaluate(()=>pulses.splice(0)),[9],'start button');
  const stick=await page.locator('#walkStick').boundingBox();
  assert.ok(stick.width>=136 && stick.x>=30);
  await page.tap('#walkStick');
  assert.deepEqual(await page.evaluate(()=>pulses),[9]);
  await page.evaluate(()=>{
    const {pl,waiting}=S.rush;
    pl.x=waiting.x;pl.z=waiting.z+.95;
  });
  await page.waitForSelector('#gasBtn:visible');
  const gas=await page.locator('#gasBtn').boundingBox();
  assert.ok(gas.width>=80 && gas.height>=76 && 844-gas.x-gas.width>=30);
  await page.evaluate(async()=>{
    const core=await import('/core.js'), c=S.G.activeCar,t=c.slot;
    Object.assign(c,{x:t.x,z:t.z,yaw:core.parkYaw(t),speed:0,vx:0,vz:0});
    (await import('/input.js')).updateMobileControls();
    document.querySelector('#parkBtn').click();
  });
  await page.waitForFunction(()=>S.rush.parked===1);
  assert.deepEqual(await page.evaluate(()=>pulses.at(-1)),[15,38,24]);
  await page.tap('#pauseBtn');
  assert.ok(await page.evaluate(()=>pulses.includes(9)));
  await page.tap('#hapticsToggle');
  assert.equal(await page.getAttribute('#hapticsToggle','aria-pressed'),'false');
  await page.reload();
  await start();
  await page.tap('#walkStick');
  assert.deepEqual(await page.evaluate(()=>pulses),[]);
  await page.tap('#pauseBtn');
  await page.tap('#hapticsToggle');
  assert.deepEqual(await page.evaluate(()=>pulses),[9]);
  await page.tap('#resume');
  await page.evaluate(()=>Object.defineProperty(navigator,'vibrate',{value:()=>{throw Error('blocked')}}));
  await page.tap('#walkStick');
  await page.tap('#pauseBtn');
  assert.deepEqual(errors,[]);
  console.log('Touch sizing, tap, perfect park, stored mute, re-enable and blocked vibration passed');
} finally { await close() }
