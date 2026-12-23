import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';
const {browser,close,url}=await launchTest();
try {
  const page=await browser.newPage({viewport:{width:1128,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('valetCamera','steady'));
  await page.goto(url+'/?debug');
  await page.waitForFunction(()=>window.__valet && document.querySelector('#startRush:enabled'));
  for(const level of [6,1,2,3,4,5,7,8,9,10,6]) {
    const result=await page.evaluate(async level=>{
      const {DROPOFF,HANDOFF}=await import('/config.js');
      const {dropoff,handoff}=await import('/people.js');
      const {arrivalLane}=await import('/world.js');
      const {closePerkPicker,updateRushRings}=await import('/shifts-world.js');
      const {G,rush,slots}=await import('/state.js');
      const {parkRadius}=await import('/core.js');
      __valet.startRush({level,sceneLab:true});
      closePerkPicker();
      G.paused=true;
      rush.calls.push({state:'driving'});
      updateRushRings();
      const aligned=[[dropoff,DROPOFF],[handoff,HANDOFF]].every(([obj,pos])=>{
        const ring=obj.group.children.find(c=>c.material===obj.ringMat);
        if(!ring || !obj.group.visible || !ring.material.map) return false;
        const p=ring.getWorldPosition(new __valet.THREE.Vector3());
        return p.x===pos.x && p.z===pos.z;
      });
      const bay=slots.slice(4).find(s=>!s.car);
      const called=slots[1];
      rush.calls.push({state:'waiting',car:{slot:called}});
      rush.nextSlot=slots[0];
      G.activeCar={slot:bay,delivering:false};
      updateRushRings();
      const parking=!dropoff.group.visible && !handoff.group.visible && bay.glow.visible &&
        slots.filter(s=>s.glow.visible).length===1;
      G.activeCar.delivering=true;
      updateRushRings();
      const returning=handoff.group.visible && !dropoff.group.visible && slots.every(s=>!s.glow.visible);
      G.activeCar=null;
      updateRushRings();
      const onFoot=called.glow.visible && !bay.glow.visible && dropoff.group.visible;
      rush.calls.length=0;
      const p=bay.glow.getWorldPosition(new __valet.THREE.Vector3());
      return {aligned,lane:arrivalLane.visible, bay:parking && returning && onFoot && p.x===bay.x && p.z===bay.z && !!bay.glow.material.map,
        radius:Math.abs(handoff.group.scale.x*1.7-parkRadius())<1e-6};
    },level);
    assert.deepEqual(result,{aligned:true,lane:level!==6,bay:true,radius:true});
    if(process.env.SNAPS && [1,6].includes(level)){
      await page.waitForTimeout(500);
      await page.screenshot({path:process.env.SNAPS+'/rings-'+level+'.png'});
    }
  }
  assert.deepEqual(errors,[]);
  console.log('All 10 venues and return to Departures passed ring alignment and radius checks');
}finally{await close();}
