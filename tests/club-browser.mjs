import { launchTest } from './browser-fixture.mjs';
import assert from 'node:assert/strict';
const {browser,close,url}=await launchTest();
try {
  for(const touch of [true,false]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:touch?{width:390,height:844}:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.setDefaultTimeout(12000);
    const snap=async name=>{if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/club-'+name+touch+'.png'});};
    await page.goto(url+'/?debug');
    const ready=()=>page.waitForFunction(()=>window.__valet && !document.querySelector('#startRush').disabled);
    await ready();
    await page.evaluate(async()=>{
      const {clubJob,startChaos}=await import('/club.js');
      const {fleet}=await import('/club-art.js');
      __valet.startRush({level:1});
      for(let i=0;i<3;i++)clubJob({crashesAtEntry:0,secret:fleet[0]});
      startChaos('cases');
    });
    await page.locator('#tricks').waitFor();
    await page.waitForTimeout(450);
    await snap('tray');
    if(!touch && process.env.SNAPS){
      const {x,y,width,height}=await page.locator('#tricks').boundingBox();
      await page.screenshot({path:process.env.SNAPS+'/tricks.png',clip:{x:x-22,y:y-12,width:width+44,height:height+28}});
    }
    if(touch){
      await page.setViewportSize({width:844,height:390});
      await page.waitForTimeout(350);
      await snap('wide');
    }
    if(touch)await page.locator('[data-trick="coffee"]').tap();
    else await page.keyboard.press('b');
    await page.waitForFunction(()=>__valet.rush.coffee>0 && document.querySelector('#tricks').hidden);
    if(touch)await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>{__valet.rush.parked=1;__valet.rush.rival.parked=1;__valet.seconds=18;});
    await page.waitForFunction(()=>document.body.dataset.finale==='panic');
    await page.evaluate(()=>__valet.seconds=.01);
    await page.waitForFunction(()=>document.body.dataset.finale==='extra');
    await snap('extra');
    await page.evaluate(()=>__valet.endRush());
    await page.locator('#garageResult').click();
    await page.locator('#garageBack').waitFor();
    await page.waitForTimeout(380);
    await snap('garage');
    assert.equal(await page.locator('.garage-car.found').count(),1);
    await page.locator('#garageBack').click();
    await page.reload();
    await ready();
    assert.deepEqual(await page.evaluate(()=>__valet.save.garage),['comet']);
    await page.locator('#garage').click();
    await page.locator('#garageBack').waitFor();
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(touch?'Touch':'Desktop','trick, panic, sudden death, garage and reload passed');
  }
} finally {await close();}
