import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  for(const [width,height] of [[844,390],[568,320],[390,844],[1280,720]]){
    const touch=width!==1280;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const start=async()=>{
      await page.goto(url);
      await page.click('#startRush:enabled');
      await page.evaluate(async()=>{
        window.S=await import('/state.js');
        window.C=await import('/core.js');
        window.cam=await import('/camera-framing.js');
      });
      await page.waitForFunction(()=>S.rush.waiting);
      await page.waitForTimeout(1900);
    };
    const clearance=()=>page.evaluate(()=>{
      const car=S.rush.waiting;
      const c=Math.abs(Math.cos(car.yaw)),s=Math.abs(Math.sin(car.yaw));
      const halfX=(car.footprint.x*c+car.footprint.z*s)*.5;
      const halfZ=(car.footprint.x*s+car.footprint.z*c)*.5;
      const p=C.worldToScreen(car.x-halfX,car.z+halfZ,0);
      const r=document.querySelector('#walkStick').getBoundingClientRect();
      return Math.max(p.x-r.right,r.top-p.y);
    });
    // Existing players who previously disabled following get the same camera as new players.
    if(width===844) await page.addInitScript(()=>localStorage.setItem('valetAdaptiveFollow','off'));
    await start();
    assert.equal(await page.evaluate(()=>localStorage.getItem('valetAdaptiveFollow')),null);
    const gap=await clearance();
    console.log(width,'drop-off clearance',gap);
    if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/follow-'+width+'.jpg'});
    if(touch) assert.ok(gap>=3,'car should clear stick');
    await page.evaluate(()=>{
      const {pl,waiting}=S.rush;
      pl.x=waiting.x;pl.z=waiting.z+.95;
    });
    await page.waitForFunction(()=>S.G.activeCar);
    await page.click('#pauseBtn');
    const result=await page.evaluate(()=>{
      const {arcadeView,overhead}=cam;
      const frame=(actor,dt,reduce=false)=>arcadeView(actor,2.1,dt,true,null,reduce,844);
      const pos=()=>overhead.position.clone();
      const move=(actor)=>{
        for(let i=0;i<300;i++)frame(actor,1/60);
        const from=pos();
        const next={...actor,x:actor.x+4,z:actor.z+2};
        frame(next,0);
        const freeze=pos().distanceTo(from);
        frame(next,1/60);
        const first=pos().distanceTo(from);
        for(let i=0;i<150;i++) frame(next,1/60);
        const delta=pos().sub(from);
        return freeze===0 && first<.01 && delta.x>.2 && delta.z>.1;
      };
      const walk=move({x:0,z:0});
      const middle=pos();
      for(let i=0;i<300;i++) frame({x:-11,z:6},1/60);
      const atCurb=pos();
      if (atCurb.y/middle.y>1.015 || atCurb.x> -1.3) return false;
      const drive=move({x:-4,z:-2});
      frame({x:0,z:0},1/60,true);
      const still=pos();
      frame({x:5,z:2},1/60,true);
      return walk && drive && still.equals(pos());
    });
    assert.ok(result);
    assert.equal(await page.locator('#adaptiveToggle,#adaptiveHint,#arcadeZoom').count(),0);
    await page.click('#resume');
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await close(); }
