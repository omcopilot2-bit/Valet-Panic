import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';
import { dailyPlan } from '../daily.js';

const {browser,close,url} = await launchTest();
try {
  for (const touch of [true,false]) {
    const page = await browser.newPage({hasTouch:touch,isMobile:touch,viewport:touch ? {width:390,height:844} : {width:1080,height:740}});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if (m.type()==='error' || m.text().includes('Could not apply companion')) errors.push(m.location().url + m.text());});
    const now=Date.UTC(2026,11,18,23,59,59);
    const today=dailyPlan(now), tomorrow=dailyPlan(now+1000);
    await page.addInitScript(t=>{window.now=t; Date.now=()=>window.now;},now);
    const ready=()=>page.waitForFunction(()=>window.__valet && document.querySelector('#dailyPlay:enabled'));
    const click=sel=>touch?page.locator(sel).tap({timeout:6000}):page.locator(sel).click({timeout:6000});
    const snap=async name=>{await page.waitForTimeout(450); if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/'+name+touch+'.png'});};
    const save=()=>page.evaluate(()=>__valet.save);
    const finish=async (jobs,rival,delivered=0)=>{
      await page.evaluate(([j,r,d])=>{
        const v=__valet;
        v.rush.parked=j-d;
        v.rush.delivered=d;
        v.rush.rival.parked=r;
        v.rush.rival.delivered=0;
        v.endRush(true);
      },[jobs,rival,delivered]);
      await page.waitForSelector('.scorecard',{timeout:5000});
    };
    await page.goto(url+'/?debug');
    await ready();
    assert.match(await page.innerText('#petGoal'),/Scout.*200/);
    await click('#dailyPlay');
    await page.waitForFunction(()=>__valet.rush.waiting);
    assert.equal(await page.evaluate(()=>__valet.rush.waiting.slot.id),today.bays[0]);
    await snap('dailyHUD');
    await finish(today.target,today.target);
    assert.equal((await save()).coins,0);
    await click('#again');
    await finish(today.target,1);
    await snap('dailyResult');
    assert.equal((await save()).coins,25);
    await page.reload();
    await ready();
    assert.match(await page.innerText('#dailyPlay'),/Replay/);
    await click('#dailyPlay');
    await page.evaluate(()=>{ window.now+=1000; });
    await finish(6,2,2);
    assert.equal((await save()).coins,25);
    assert.equal((await save()).daily[today.date].best,6);
    assert.match(await page.innerText('#again'),/Play today/);
    await click('#again');
    assert.deepEqual(await page.evaluate(()=>__valet.rush.daily),tomorrow);
    await finish(6,1,2);
    assert.equal((await save()).coins,50);
    assert.deepEqual((await save()).levels,{});
    await click('#mainMenu');
    await page.evaluate(()=>{window.now+=86400000; window.dispatchEvent(new Event('focus'));});
    assert.ok((await page.innerText('#dailyPlay')).includes(dailyPlan(now+86401000).name));
    await page.evaluate(()=>__valet.startRush({level:1}));
    await finish(4,2,2);
    await click('#next');
    await click('.recommended');
    await finish(6,2,3);
    await click('#shopPet');
    await click('#pet_scout');
    await click('#petBack');
    await page.reload();
    await ready();
    assert.equal((await save()).equippedCompanion,'scout');
    assert.match(await page.innerText('#startRush'),/3/);
    await click('#startRush');
    await click('.recommended');
    assert.equal(await page.evaluate(()=>__valet.rush.shiftNo),3);
    await finish(4,2,2);
    assert.equal((await save()).petBond.scout,2);
    await click('#dailyPlay');
    await finish(2,1);
    assert.equal((await save()).petBond.scout,2);
    await click('#mainMenu');
    await page.reload();
    await ready();
    assert.equal((await save()).career.nextShift,4);
    assert.equal((await save()).petBond.scout,2);
    assert.deepEqual(errors,[]);
    console.log(touch?'Touch':'Desktop','daily challenge, rollover, resume and adoption passed');
    await page.close();
  }
  const account = await browser.newPage();
  await account.addInitScript(()=>{
    const key = () => 'scope-' + (sessionStorage.user || 'first');
    window.CrazyGames = {SDK:{
      init:async()=>{},
      user:{getUser:async()=>({username:key()}),addAuthListener:fn=>{ window.changeUser=fn; }},
      data:{getItem:()=>sessionStorage.getItem(key()),setItem:(_,raw)=>sessionStorage.setItem(key(),raw)},
      game:{}
    }};
  });
  await account.goto(url+'/?sdk&debug');
  const ready=()=>account.waitForFunction(()=>window.changeUser && document.querySelector('#dailyPlay:enabled'));
  await ready();
  await account.click('#dailyPlay');
  await account.evaluate(()=>{__valet.rush.parked=5; __valet.endRush(true);});
  const change=async user=>{
    await Promise.all([account.waitForNavigation(),account.evaluate(name=>{ sessionStorage.user=name; changeUser(); },user)]);
    await ready();
    return account.evaluate(()=>__valet.save.coins);
  };
  assert.equal(await change('second'),0);
  assert.equal(await change('first'),25);
  assert.match(await account.innerText('#dailyPlay'),/Replay/);
  console.log('Mock SDK sign-out and account switch passed');
} finally {await close();}
