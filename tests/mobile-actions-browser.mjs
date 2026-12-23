import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';
const {browser,close,url}=await launchTest();
try {
  const portrait={width:390,height:844}, wide={width:844,height:390};
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:portrait});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.MOBILE_PREVIEW || url);
  const wait=fn=>page.waitForFunction(fn,null,{timeout:4500});
  await wait(()=>!document.querySelector('#startRush').disabled);
  await page.setViewportSize(wide);
  await page.touchscreen.tap(4,150);
  await wait(()=>!!document.fullscreenElement);
  await page.setViewportSize(portrait);
  await wait(()=>!document.fullscreenElement);
  await page.touchscreen.tap(4,160);
  await page.setViewportSize(wide);
  await wait(()=>!!document.fullscreenElement);
  await page.evaluate(()=>document.exitFullscreen());
  await page.touchscreen.tap(4,150);
  assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false);
  console.log('Landscape tap, activated rotation, portrait exit and manual exit passed');
  const session=await page.context().newCDPSession(page);
  const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  async function point(selector,id){
    const b=await page.locator(selector).boundingBox();
    assert.ok(b,selector);
    return {x:b.x+b.width/2,y:b.y+b.height/2,id};
  }
  for(const size of [wide,portrait]){
    await page.setViewportSize(size);
    await page.evaluate(async()=>{
      const {clubJob}=await import('/club.js');
      const {touchInput,rush}=await import('/state.js');
      window.input=touchInput;
      window.testRush=rush;
      const {startRush}=await import('/shifts.js');
      startRush({level:1});
      rush.rival.think=100;
      for(let i=0;i<3;i++)clubJob({crashesAtEntry:0});
    });
    await page.locator('#tricks').waitFor();
    await page.waitForTimeout(400);
    const stick=await point('#walkStick',1);
    const banana=await point('[data-trick="peel"]',2);
    await send('touchStart',stick);
    stick.x+=40;
    await send('touchMove',stick);
    await wait(()=>input.walkX>.5);
    await send('touchStart',stick,banana);
    await wait(()=>testRush.club.peel && input.walkX>.5 && !testRush.club.ready);
    await send('touchEnd',banana);
    await wait(()=>testRush.pl.x>testRush.club.peel.position.x+.25 && input.walkX>.5);
    await send('touchEnd');
    await wait(()=>input.walkX===0);
    console.log('Banana dropped while running, joystick preserved',size.width);
  }
  assert.deepEqual(errors,[]);
}finally{await close()}
