import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { launchTest } from './browser-fixture.mjs';
import { readdirSync } from 'node:fs';
const path=process.argv[2];
assert.ok(path,'Supply extracted ZIP directory');
const files=new Set(readdirSync(path,{recursive:true}).map(n=>n.replaceAll('\\','/')));
const {browser,url,close}=await launchTest(pathToFileURL(path+'/'));
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1280,height:720}});
  const errors=[],loaded=new Set();

  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('response',r=>{
    if(r.url().startsWith('blob:') && r.ok()) return;
    const name=decodeURIComponent(new URL(r.url()).pathname).slice(1)||'index.html';
    if(!files.has(name)||!r.ok()) errors.push(name+' '+r.status());

    loaded.add(name);
  });
  if(!mobile)await page.addInitScript(()=>{
    window.events=[];
    window.CrazyGames={SDK:{init:async()=>{},user:{getUser:async()=>null},
      data:{getItem:k=>sessionStorage[k],setItem:(k,v)=>sessionStorage[k]=v},
      game:Object.fromEntries(['loadingStart','loadingStop','gameplayStart','gameplayStop'].map(k=>[k,()=>events.push(k)])),
      ad:{hasAdblock:async()=>false,requestAd(type,cb){events.push(type);cb.adStarted();cb.adFinished();cb.adFinished()}}
    }};
  });
  await page.goto(url+(mobile?'/':'/?sdk&debug&debugdraws'));
  await page.waitForSelector('#startRush:enabled');
  assert.ok(await page.evaluate(()=>!window.__valet && document.querySelector('#debugShiftPanel').hidden));
  await page.click('#startRush');
  await page.waitForFunction(async() => Boolean((await import('./state.js')).rush.waiting), null, {timeout:6000});
  const cost=await page.evaluate(()=>performance.getEntriesByType('resource').reduce((n,e)=>n+e.encodedBodySize,0));
  assert.ok(cost>0 && cost<20000000);
  const before=await page.evaluate(async()=>{
    const {rush,G}=await import('./state.js');
    const {startRush,endRush}=await import('./shifts.js');
    const {save}=await import('./progress.js');
    if(!G.running)throw Error('Start failed');
    startRush({level:1});
    rush.parked=3;rush.delivered=2;G.score=150;
    endRush(true);
    return save.xp;
  });
  assert.ok(before>0);
  if(!mobile){
    await page.click('#rewardXp',{timeout:5000});
    assert.equal(await page.evaluate(async()=>(await import('./progress.js')).save.xp),before*2);
    assert.equal(await page.innerText('#xpTile'),'+'+(before*2)+' XP');
    assert.equal(await page.locator('#rewardXp').count(),0);
    assert.match(await page.innerText('#adNote'),/Bonus added/);
    assert.ok(await page.evaluate(()=>events.includes('rewarded') && events.includes('gameplayStop')));
  }else assert.equal(await page.locator('#rewardXp').count(),0);
  await page.reload();
  await page.waitForSelector('#startRush:enabled');
  assert.match(await page.innerText('#startRush'),/Shift 2/);
  for(let level=1;level<=10;level++){
    await page.evaluate(async level=>{
      const {startRush}=await import('./shifts.js');
      const {closePerkPicker}=await import('./shifts-world.js');
      startRush({level}); closePerkPicker();
    },level);
    await page.waitForTimeout(360);
  }
  await page.waitForLoadState('networkidle');
  assert.deepEqual(errors,[]);
  console.log(mobile?'Touch':'SDK desktop',cost,'initial resource bytes',loaded.size,'paths checked', [...loaded].filter(n=>n.endsWith('.glb')).length,'GLBs');
  await page.close();
 }
}finally{await close()}
