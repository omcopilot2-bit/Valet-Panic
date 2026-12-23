import { launchTest } from './browser-fixture.mjs';
import assert from 'node:assert/strict';
const {browser,close,url}=await launchTest();
try {
  for(const touch of process.env.LONG_DUEL ? [false] : [false,true]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:touch?{width:390,height:844}:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url+'/?debug');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:15000,polling:'raf'});
    const snap=async name=>{if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/duel-'+name+touch+'.png'});};
    const cdp=await page.context().newCDPSession(page);
    let pressing=false;
    const drive=async (...keys)=>{
      if(!touch){
        for(const k of ['w','a','s','d'])if(!keys.includes(k))await page.keyboard.up(k);
        for(const k of keys)await page.keyboard.down(k);
        return;
      }
      const points=[];
      for(const k of keys){
        const id={walk:'walkStick',back:'walkStick',a:'steerLeftBtn',w:'gasBtn',s:'reverseBtn'}[k];
        const b=await page.locator('#'+id).boundingBox();
        assert.ok(b,id);
        points.push({x:b.x+b.width/2,y:b.y+b.height/2,id:points.length});
      }
      if(pressing)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      pressing=!!points.length;
      if(!points.length)return;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
      if(keys.includes('walk')||keys.includes('back')){
        points[0].x-=55;
        if(keys.includes('back')){points[0].x+=110;points[0].y-=55;}
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points});
      }
    };
    try {
      await wait(()=>window.__valet && !document.querySelector('#startRush').disabled);

      await page.locator('#startRush')[touch?'tap':'click']();
      await wait(()=>__valet.rush.waiting);
      if(touch)await page.locator('#sound').tap();
      await drive(touch?'walk':'a');
      await wait(()=>__valet.car);
      await drive('w','a');
      await wait(()=>__valet.car.yaw>=2.11);
      await drive('w');
      await wait(()=>__valet.rush.parked);
      await drive();
      await wait(()=>__valet.rush.calls.length);
      await drive(...(touch?['back']:['w','d']));
      await wait(()=>__valet.car);
      await drive('s','a');
      await wait(()=>__valet.car.yaw<=1.51);
      await drive('w');
      await wait(()=>__valet.rush.delivered);
      await drive();
      await wait(()=>__valet.rush.previewKeys && document.querySelector('#callMain').textContent.includes('Run left'));
      await snap('preview');
      if (process.env.FOLLOW_PREVIEW) {
        await drive(touch?'walk':'a');
        await wait(()=>__valet.car?.secret?.id==='comet');
        await drive();
        assert.equal(await page.evaluate(()=>__valet.rush.previewKeys),false);
        console.log('Won first race following the cue',touch?'on touch':'on keyboard');
      } else {
        await wait(()=>__valet.rush.rival && __valet.rush.waiting);
        await snap('race');
        await wait(()=>__valet.rush.rival.target || __valet.rush.rival.state==='drive');
        await wait(()=>document.querySelector('#callLabel').textContent.includes('RIVAL'));
        await snap('target');
        if(process.env.LONG_DUEL){
          // Deliberately leave the remaining work to the rival to assess quiet periods.
          for(const seconds of [30,60]){
            await page.waitForFunction(s=>__valet.rush.elapsed+__valet.diagnostics().find(e=>e.event==='guide_complete').activeMs/1000>=s || __valet.phase==='over',seconds,{timeout:60000});
            await snap('at'+seconds);
            console.log(seconds,await page.evaluate(()=>[__valet.phase,document.querySelector('#lives').textContent,document.querySelector('#callMain').textContent,__valet.rush.elapsed]));
          }
          console.log(await page.evaluate(()=>__valet.diagnostics().filter(e=>['rival_claim','rival_score','jobs_complete','results_shown','active_60s','final_choice'].includes(e.event)).map(e=>[e.event,e.job,e.activeMs])));
        }
      }
      assert.deepEqual(errors,[]);
    }catch(e){
      await snap('fail');
      console.log(e.message,errors,await page.evaluate(()=>[__valet.tutorial.step,__valet.car?.x,__valet.car?.z,__valet.car?.yaw]));
      process.exitCode=1;
    }
    console.log(touch?'Touch':'Keyboard',await page.evaluate(()=>__valet.diagnostics().filter(e=>['controls_ready','first_input','car_enter','park_success','handoff','guide_complete','rival_job'].includes(e.event)).map(e=>[e.event,e.ms,e.activeMs])));
    await page.close();
  }
} finally {await close();}
