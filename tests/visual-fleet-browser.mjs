import {launchTest} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';

const {browser,url,close}=await launchTest();
const out=process.env.SNAPS;
if(out) mkdirSync(out,{recursive:true});
try {
  for(const [id,width,height] of [['m',844,390],['d',1280,720],['s',568,320],['p',390,844]]){
    const page=await browser.newPage({viewport:{width,height},isMobile:id!=='d',hasTouch:id!=='d',
      reducedMotion:id==='s'?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text())});
    const snap=async tag=>{if(out)await page.screenshot({path:out+'/cast-'+id+tag+'.jpg',quality:93})};
    await page.goto(url);
    await page.waitForSelector('#startRush:enabled');
    await page.evaluate(async()=>{
      window.state=await import('/state.js');
      window.sh=await import('/shifts.js');
      window.core=await import('/core.js');
      window.carsAPI=await import('/cars.js');
      window.actors=await import('/people.js');
      window.light=await import('/car-visuals.js');
      window.intro=await import('/shifts-world.js');
      await carsAPI.prepareFleet(1,Infinity);
    });
    const lights=new Set();
    for(const level of (id==='m'||id==='d'?[1,2,3,4,5,6,7,8,9,10]:[2,8,9])){
      await page.evaluate(n=>sh.startRush({level:n}),level);
      if(level===2){
        await page.waitForSelector('.rival-badge',{timeout:4000});
        await page.waitForTimeout(420);
        await snap('intro');
      }
      await page.evaluate(()=>{
        intro.closePerkPicker();
        state.rush.rival.think=60;
        actors.spawnFigure('guest',2,6);
      });
      await page.waitForFunction(()=>state.rush.elapsed>1.7,null,{timeout:12000});
      const result=await page.evaluate(()=>{
        const {pl,rival}=state.rush;
        return {sizes:[pl.fig,rival.fig].map(f=>[f.r,f.root.scale.x]),
          shadow:core.scene.getObjectByName('car-contact-shadows').count,
          drawn:[...state.cars].filter(c=>c.root.parent===core.scene).length,
          valid:[...state.cars].every(c=>c.footprint.x>0&&c.footprint.z>0),
          sky:light.skyLight.value.join(','),calls:core.renderer.info.render.calls};
      });
      assert.deepEqual(errors,[]);
      assert.deepEqual(result.sizes,[[.3,1.46],[.3,1.46]]);
      assert.equal(result.shadow,result.drawn);
      assert.ok(result.valid);
      lights.add(result.sky);
      console.log(id,level,result.calls);
      await snap(level);
    }
    assert.equal(lights.size,id==='m'||id==='d'?10:3);
    const checks=await page.evaluate(async()=>{
      const fx=await import('/fx.js');
      const car=[...state.cars][0];
      const powers=[];
      for(const power of [0,1,2]){
        const mock={braking:power===2,lampPower:{}};
        light.updateCarLamps(mock,power?mock:null);
        powers.push(mock.lampPower.value);
      }
      for(let i=0;i<40;i++)fx.tirePrint(car,0,1,9);
      fx.updateFx(.02);
      const marks=core.scene.getObjectByName('tire-prints');
      const count=marks?.count||0;
      fx.updateFx(.9);
      return {powers,count,remaining:marks?.count||0};
    });
    assert.deepEqual(checks.powers,[0,1,2]);
    assert.equal(checks.remaining,0);
    if(id==='s')assert.equal(checks.count,0);
    assert.ok(checks.count<=40);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {await close()}
