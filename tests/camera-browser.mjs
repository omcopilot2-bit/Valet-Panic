import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';

const {browser,close,url}=await launchTest();
try {
  const page=await browser.newPage({viewport:{width:1100,height:680}});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{ if (m.type()==='error' && !m.text().includes('404')) errors.push(m.text()); });
  await page.goto(url+'/?debug');
  await page.waitForFunction(()=>window.__valet?.diagnostics().some(e=>e.event==='vehicles_settled'&&!e.failed));
  const lampChecks=await page.evaluate(async()=>{
    const {modelCache,renderer}=await import('../core.js');
    const {bindCarLamps,updateCarLamps}=await import('../car-visuals.js');
    const T=window.__valet.THREE;
    const scene=new T.Scene();
    const cam=new T.OrthographicCamera(-1,1,1,-1,0.1,20);
    const target=new T.WebGLRenderTarget(160,160);
    const checks=[];
    for(const [file,model] of modelCache){
      const body=model.clone(true);
      body.traverse(o=>{if(o.isMesh)o.material=o.material.clone();});
      const car={body};
      bindCarLamps(car);
      scene.add(body);
      const read=(side,mode)=>{
        cam.position.set(0,1.3,side*5);
        cam.lookAt(0,0.55,0);
        car.braking=mode===2;
        updateCarLamps(car,mode?car:null);
        renderer.setRenderTarget(target);
        renderer.render(scene,cam);
        const out=new Uint8Array(160*160*4);
        renderer.readRenderTargetPixels(target,0,0,160,160,out);
        renderer.setRenderTarget(null);
        return out;
      };
      function changes(a,b){
        let left=0,right=0;
        for(let i=0;i<a.length;i+=4)if(b[i]-a[i]>20) {
          if((i/4)%160<80)left++;else right++;
        }
        return [left,right];
      }
      const front=read(1,1);
      checks.push({file,head:changes(read(1,0),front),brake:changes(read(-1,1),read(-1,2)),frontOnBrake:changes(front,read(1,2))});
      scene.remove(body);
      body.traverse(o=>{if(o.isMesh)o.material.dispose();});
    }
    target.dispose();
    return checks;
  });
  console.log(lampChecks);
  assert.equal(lampChecks.length,5);
  for(const c of lampChecks) {
    assert.ok([...c.head,...c.brake].every(n=>n>10),c.file);
    assert.deepEqual(c.frontOnBrake,[0,0]);
  }
  await page.locator('#startRush').click();
  await page.waitForFunction(()=>__valet.rush.waiting);
  if(process.env.SNAPS) await page.screenshot({path:process.env.SNAPS+'/drivefoot.png'});
  await page.keyboard.down('a');
  await page.waitForFunction(()=>__valet.car);
  await page.keyboard.up('a');
  await page.evaluate(async()=>{
    window.core=await import('/core.js');
    window.statusData=await import('/state.js');
  });
  const pose=()=>page.evaluate(()=>[...core.camera.matrixWorld.elements,...core.camera.projectionMatrix.elements]);
  const original=await pose();
  const snap=async name=>{if(process.env.SNAPS) await page.screenshot({path:process.env.SNAPS+'/'+name+'.png'});};
  await snap('drive');
  assert.ok(await page.evaluate(()=>!__valet.car.root.getObjectByName('car-lights')));
  for(const [width,height] of [[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>core.camera.isPerspectiveCamera && Math.abs(core.camera.aspect-innerWidth/innerHeight)<0.01);
    assert.equal(await page.evaluate(()=>core.camera.zoom),1);
    const p=await page.evaluate(()=>core.worldToScreen(__valet.car.x,__valet.car.z,0.5));
    assert.ok(p.x>30 && p.x<width-30 && p.y>50 && p.y<height-50,JSON.stringify({width,height,p}));
    if(width >= 844) {
      assert.ok(await page.evaluate(()=>core.camera.position.y < 24.5),'Arcade zoomed closer');
      const visible = await page.evaluate(()=>__valet.slots.every(s=>{
        const p=core.worldToScreen(s.x,s.z,0);
        return p.x>0 && p.x<innerWidth && p.y>0 && p.y<innerHeight;
      }));
      assert.ok(visible,'All eight bays should fit');
      assert.ok(await page.locator('#lotMap').isHidden());
    }
    await snap('drive'+width);
  }
  const beforeDrive=await pose();
  await page.keyboard.down('w');
  await page.waitForFunction(()=>__valet.car.speed>1);
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await page.waitForFunction(()=>__valet.car.lampPower.value===2);
  await page.keyboard.up('s');
  await page.waitForFunction(()=>__valet.car.lampPower.value===1);
  assert.ok(await page.locator('#nose').isVisible());
  assert.ok((await pose()).slice(0,12).every((n,i)=>Math.abs(n-beforeDrive[i])<1e-6));
  await page.keyboard.down('w');
  await page.keyboard.down('a');
  await page.waitForFunction(()=>__valet.car.yaw>2.2,null,{timeout:5000});
  await page.keyboard.up('a');
  await page.keyboard.up('w');
  await snap('turn');
  // On desktop the camera follows position while keeping tilt and projection fixed.
  const turned=await pose();
  assert.deepEqual(turned.slice(0,12),beforeDrive.slice(0,12));
  assert.deepEqual(turned.slice(16),beforeDrive.slice(16));
  assert.equal(turned[13],beforeDrive[13]);
  assert.ok(Math.abs(turned[12]-beforeDrive[12])<=3.31 && Math.abs(turned[14]-beforeDrive[14])<=.95);
  assert.ok(Math.hypot(turned[12]-beforeDrive[12],turned[14]-beforeDrive[14])>.001);
  await page.keyboard.down('s');
  await page.waitForFunction(()=>{const c=__valet.car;return c.vx*Math.sin(c.yaw)+c.vz*Math.cos(c.yaw)<-0.25},null,{timeout:5000});
  await page.keyboard.up('s');
  assert.deepEqual((await pose()).slice(0,12),beforeDrive.slice(0,12));
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{ window.actualBay=__valet.car.slot; __valet.car.slot = [...__valet.slots].at(-1); });
  await page.waitForSelector('#destinationMarker:not([hidden])',{timeout:4000});
  assert.match(await page.innerText('#destinationMarker'),/BAY 08/);
  await page.evaluate(()=>{
    Object.assign(__valet.car,{slot:actualBay,x:actualBay.x,z:actualBay.z,yaw:core.parkYaw(actualBay),vx:0,vz:0,speed:0});
  });
  await page.waitForFunction(()=>!__valet.car && __valet.rush.pl.mode==='foot',null,{timeout:5000});
  assert.ok(await page.evaluate(()=>core.camera.isPerspectiveCamera));
  await page.evaluate(()=>localStorage.setItem('valetCamera','steady'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:1100,height:680});
  await page.reload();
  await page.locator('#startRush').click();
  await page.waitForFunction(()=>__valet.rush.waiting);
  await page.keyboard.down('a');
  await page.waitForFunction(()=>__valet.car);
  await page.keyboard.up('a');
  assert.ok(await page.evaluate(async()=> (await import('/core.js')).camera.isPerspectiveCamera));
  await page.keyboard.press('c');
  assert.equal(await page.evaluate(()=>localStorage.getItem('valetCamera')),null);
  assert.deepEqual(await page.evaluate(async()=> (await import('/core.js')).camera.projectionMatrix.elements),original.slice(16));
  await page.evaluate(()=>localStorage.setItem('valetCamera','rear'));
  await page.reload();
  await page.waitForSelector('#startRush:enabled');
  assert.equal(await page.locator('.camera-switch').count(),0);
  await page.click('#startRush');
  await page.waitForFunction(()=>__valet.rush.waiting);
  await page.click('#pauseBtn');
  await page.waitForSelector('#resume:visible');
  assert.equal(await page.locator('.camera-switch').count(),0);
  await page.click('#resume');
  assert.deepEqual(errors,[]);
  console.log('Arcade only, legacy camera migration and on-car brake input passed');
} finally {await close();}
