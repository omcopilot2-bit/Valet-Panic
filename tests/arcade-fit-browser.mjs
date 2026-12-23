import assert from 'node:assert/strict';
import {launchTest} from './browser-fixture.mjs';
const {browser,close,url}=await launchTest();
try{
  for(const touch of [true,false]){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:{width:844,height:390}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(process.env.MOBILE_PREVIEW || url);
    await page.waitForFunction(()=>document.querySelector('#startRush:enabled'));
    await page.evaluate(async()=>{
      window.core=await import('/core.js');
      window.state=await import('/state.js');
      const {startRush}=await import('/shifts.js');
      const {closePerkPicker}=await import('/shifts-world.js');
      window.startVenue=level=>{startRush({level,sceneLab:true});closePerkPicker();state.rush.rival.think=100;};
      startVenue(3);
    });
    await page.waitForFunction(()=>core.camera.isPerspectiveCamera);
    for(const [width,height] of (touch?[[780,360],[844,390],[640,360],[568,320],[915,412],[960,360],[1024,768],[390,844],[320,568]]:[[1280,720],[1440,900],[1100,680],[1920,810]])){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>Math.abs(core.camera.aspect-innerWidth/innerHeight)<.001);
      await page.waitForTimeout(240);
      const info=await page.evaluate(()=>{
        const points=state.slots.map(s=>core.worldToScreen(s.x,s.z,0));
        const hud=document.querySelector('.hud').getBoundingClientRect();
        const front=core.worldToScreen(14.25,8.4,0);
        const edge=core.worldToScreen(15.3,9,0);
        return {visible:points.filter(p=>p.x>0&&p.x<innerWidth&&p.y>hud.bottom&&p.y<innerHeight).length,
          front:Math.round(innerWidth-front.x),margin:Math.round(innerWidth-edge.x),bottom:Math.round(innerHeight-front.y)};
      });
      console.log(width,height,info);
      if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/lot'+width+'.png'});
      if(width>height){
        assert.equal(info.visible,8);
        assert.ok(info.front>0 && info.bottom>0);
        const failed=await page.evaluate(()=>{
          const missed=[];
          const hud=document.querySelector('.hud').getBoundingClientRect();
          for(let level=1;level<=10;level++){
            startVenue(level);
            for(const s of state.slots){
              const p=core.worldToScreen(s.x,s.z,0);
              if(p.x<0||p.x>innerWidth||p.y<hud.bottom||p.y>innerHeight)missed.push([level,s.id]);
            }
          }
          startVenue(3);
          return missed;
        });
        assert.deepEqual(failed,[]);
      }
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await close()}
