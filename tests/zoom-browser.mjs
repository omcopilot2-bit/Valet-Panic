import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  for (const [width,height] of [[568,320],[844,390],[390,844],[1280,720]]) {
    const touch=width<1000;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.setItem('valetArcadeZoom','120'));
    await page.goto(url);
    await page.click('#startRush:enabled');
    await page.evaluate(async()=>{window.state=await import('/state.js');window.core=await import('/core.js')});
    await page.waitForFunction(()=>state.rush.waiting);
    await page.waitForTimeout(1800);
    if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/adaptive-'+width+'.jpg'});
    assert.deepEqual(await page.evaluate(()=>core.audio.levels),{music:90,engine:100,effects:90});
    assert.equal(await page.evaluate(()=>localStorage.getItem('valetArcadeZoom')),null);
    if(width>height)assert.ok(await page.evaluate(()=>state.slots.every(s=>{
      const {x,y}=core.worldToScreen(s.x,s.z,0);
      return x>0 && x<innerWidth && y>48 && y<innerHeight;
    })),'all bays in frame');
    if(touch)assert.ok(await page.evaluate(()=>{
      const c=state.rush.waiting,p=core.worldToScreen(c.x,c.z,.5);
      const b=document.querySelector('#walkStick').getBoundingClientRect();
      return Math.hypot(p.x-b.x-b.width/2,p.y-b.y-b.height/2)>b.width/2;
    }),'objective outside joystick');
    await page.click('#pauseBtn');
    await page.waitForSelector('#resume:visible');
    assert.equal(await page.locator('#arcadeZoom,#resetZoom').count(),0);
    const check=await page.evaluate(async()=>{
      const {arcadeView,overhead}=await import('/camera-framing.js');
      const pos=()=>overhead.position.clone();
      const actor={x:0,z:0};
      const frame=(dt,reduce=false)=>arcadeView(actor,2.1,dt,true,null,reduce,844);
      for(let i=0;i<400;i++)frame(1/60);
      const open=pos();
      actor.x=-10;actor.z=6;
      frame(0);
      const paused=pos().distanceTo(open);
      let maxStep=0;
      for(let i=0;i<180;i++){
        const before=pos();frame(1/60);
        maxStep=Math.max(maxStep,before.distanceTo(pos()));
      }
      const curb=pos();
      // Let the follow settle at the threshold before measuring oscillation.
      actor.z=4.2;
      for(let i=0;i<180;i++)frame(1/60);
      const settled=pos();
      let jitter=0;
      for(let i=0;i<120;i++){
        actor.z=i%2?4.15:4.25;
        frame(1/60);
        jitter=Math.max(jitter,pos().distanceTo(settled));
      }
      if (Math.abs(settled.y-curb.y)>.001) throw Error('Unexpected pullback at curb threshold');
      frame(1/60,true);
      const reduced=pos();actor.z=0;
      for(let i=0;i<120;i++)frame(1/60,true);
      return {paused,maxStep,jitter,travel:curb.distanceTo(open),reduced:reduced.distanceTo(pos())};
    });
    assert.ok(check.paused===0 && check.reduced===0 && check.jitter<.001 && check.travel>.5 && check.maxStep<.12,JSON.stringify(check));
    await page.click('#resume');
    await page.waitForFunction(()=>!state.G.paused);
    assert.deepEqual(errors,[]);
    console.log(width,'adaptive framing, stability, reduced motion and menu passed');
    await page.close();
  }
}finally{await close()}
