import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const {browser,url,close}=await launchTest();
if(process.env.SNAPS) mkdirSync(process.env.SNAPS,{recursive:true});
try {
  for(const [prefix,width,height] of [['d',1280,720],['m',844,390],['p',390,844],['s',568,320]]) {
    const page=await browser.newPage({viewport:{width,height},isMobile:prefix!=='d',hasTouch:prefix!=='d'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error' && !m.text().includes('404')) errors.push(m.text())});
    await page.goto(url);
    await page.waitForFunction(()=>document.querySelector('#startRush:enabled'));
    await page.evaluate(async()=>{
      window.state=await import('/state.js');
      window.world=await import('/world.js');
      window.core=await import('/core.js');
      const {startRush}=await import('/shifts.js');
      const {closePerkPicker}=await import('/shifts-world.js');
      window.enterLevel=level=>{startRush({level});closePerkPicker();state.rush.rival.think=60;};
    });
    for(const level of [1,2]){
      await page.evaluate(n=>enterLevel(n),level);
      await page.waitForFunction(()=>state.rush.elapsed>=2.5);
      const info=await page.evaluate(()=>{
        const scene=core.scene;
        const paint=scene.getObjectByName('bay-outline-batch');
        const numbers=scene.getObjectByName('bay-number-atlas-batch').geometry.attributes.position;
        const bushes=[];
        scene.traverseVisible(o=>{if(o.name==='planter-bush-instances')bushes.push(o.count)});
        const slots=state.slots.map((s,i)=>{
          const origin=core.worldToScreen(s.x,s.z,0);
          const offset=i*16;
          const m=paint.instanceMatrix.array;
          const aligned=Math.hypot(m[offset+12]-s.x,m[offset+14]-s.z)<.001;
          const upright=Math.abs(numbers.getZ(i*4)-numbers.getZ(i*4+1))<.001 && numbers.getX(i*4)<numbers.getX(i*4+1);
          return {aligned,upright,visible:origin.x>0 && origin.x<innerWidth && origin.y>0 && origin.y<innerHeight};
        });
        return {slots,bushes,texture:world.surf.asphalt.map.image.width,draws:core.renderer.info.render.calls};
      });
      assert.deepEqual(info.bushes,[7,7,7,7]);
      assert.equal(info.texture,1024);
      assert.equal(info.slots.length,8);
      assert.ok(info.slots.every(s=>s.aligned && s.upright && (width<height || s.visible)));
      if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/'+prefix+level+'.jpg',quality:91});
      console.log(width,height,'venue',level,'passed, draw calls',info.draws);
    }
    await page.evaluate(()=>enterLevel(10));
    await page.waitForFunction(()=>state.rush.elapsed>.4);
    await page.evaluate(()=>enterLevel(1));
    await page.waitForFunction(()=>state.rush.elapsed>.4);
    assert.equal(await page.evaluate(()=>world.surf.asphalt.map.image.width),1024);
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await close()}
