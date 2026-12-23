import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try{
  for(const [width,height] of [[844,390],[568,320],[1280,720],[390,844],[320,568],[960,360],[1024,768]]){
    const touch=width!==1280;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
      reducedMotion:width===568?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const wait=fn=>page.waitForFunction(fn,null,{timeout:10000});
    const snap=async tag=>{
      if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/hud-'+width+'-'+tag+'.jpg',quality:91});
    };
    const check=async tag=>{
      const issues=await page.evaluate(()=>{
        const targets=['#raceHud','#brief','#pauseBtn','#sound','#walkStick','#steerLeftBtn','#steerRightBtn','#gasBtn','#brakeBtn','#reverseBtn','#parkBtn','#honkBtn'];
        const errors=[];
        const rects=[];
        for(const sel of targets){
          const el=document.querySelector(sel);
          if(!el?.offsetWidth||getComputedStyle(el).visibility==='hidden') continue;
          const r=el.getBoundingClientRect();
          if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)errors.push(sel+' edge');
          for(const [other,b] of rects)if(r.right>b.left+1&&r.left<b.right-1&&r.top<b.bottom-1&&r.bottom>b.top+1)errors.push(sel+' overlaps '+other);
          rects.push([sel,r]);
        }
        for(const id of ['callMain','callLabel']){
          const el=document.getElementById(id);
          if(el.scrollWidth>el.clientWidth+1)errors.push(id+' clipped '+el.innerText);
        }
        return errors;
      });
      await snap(tag);
      assert.deepEqual(issues,[],width+' '+tag+' '+issues.join(', '));
    };
    await page.goto(url);
    await page.waitForSelector('#startRush:enabled');
    await page.evaluate(async()=>{
      window.S=await import('/state.js');
      window.sh=await import('/shifts.js');
      window.world=await import('/shifts-world.js');
      window.core=await import('/core.js');
    });
    await page.click('#startRush');
    await wait(()=>S.rush.waiting);
    await page.waitForTimeout(400);
    await check('walk');
    assert.ok(await page.evaluate(async()=>{
      const {guide}=await import('/people.js');
      return guide.children.length===2 && !S.G.paused;
    }));
    await page.evaluate(()=>{
      const {pl,waiting}=S.rush;
      pl.x=waiting.x;pl.z=waiting.z+.95;
    });
    await wait(()=>S.G.activeCar && document.querySelector('#brief').dataset.route==='park');
    await page.waitForTimeout(520);
    await check('drive');
    if(touch){
      const session=await page.context().newCDPSession(page);
      const point=async(sel,id)=>{
        const b=await page.locator(sel).boundingBox();
        return {x:b.x+b.width/2,y:b.y+b.height/2,id};
      };
      const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
      const left=await point('#steerLeftBtn',1);
      const gas=await point('#gasBtn',2);
      await send('touchStart',left);
      await send('touchStart',left,gas);
      assert.ok(await page.evaluate(()=>S.touchInput.gas && S.touchInput.steerTarget!==0 && document.querySelectorAll('.is-held').length>=2));
      await send('touchCancel');
      await wait(()=>!S.touchInput.gas && !S.touchInput.steerTarget && !document.querySelector('.is-held'));
    }
    await page.evaluate(async()=>{
      const c=S.G.activeCar,t=c.slot;
      Object.assign(c,{x:t.x,z:t.z,yaw:core.parkYaw(t),speed:0,vx:0,vz:0});
      (await import('/input.js')).updateMobileControls();
      document.querySelector('#parkBtn').click();
    });
    await wait(()=>S.rush.parked===1);
    await snap('reward');
    await page.evaluate(()=>{sh.startRush({level:2});world.closePerkPicker();S.rush.rival.think=60});
    await page.waitForSelector('#switchJob:visible',{timeout:9000});
    await page.waitForTimeout(420);
    await check('choice');
    await page.click('#switchJob');
    await wait(()=>document.querySelector('#brief').dataset.route==='bell');
    await check('bell');
    assert.deepEqual(errors,[]);
    console.log(width,'passed');
    await page.close();
  }
}finally{await close()}

