import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';
import { pathToFileURL } from 'node:url';

const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try{
  for(const [width,height] of [[1280,720],[844,390],[568,320],[390,844],[320,568],[768,1024],[1024,768],[960,360],[667,375],[1366,768]]){
    const touch=width<1100;
    const reduced=width===568;
    const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,reducedMotion:reduced?'reduce':'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    const click=sel=>touch?page.tap(sel,{timeout:3500}):page.click(sel,{timeout:3500});
    const snap=async name=>{
      if(process.env.SNAPS)await page.screenshot({path:process.env.SNAPS+'/entrance-'+width+name+'.jpg',quality:92});
    };
    await page.goto(url);
    await page.waitForSelector('#startRush:enabled',{timeout:9000});
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('.title img')].map(i=>i.decode()))});
    const inspect=async()=>{
      const bad=await page.evaluate(()=>{
        const buttons=[...document.querySelectorAll('.title button, #sound')].filter(b=>b.offsetWidth>0);
        return buttons.filter(b=>{
          const r=b.getBoundingClientRect();
          return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||
            !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }).map(b=>b.id||b.className);
      });
      assert.deepEqual(bad,[],width+' '+JSON.stringify(bad));
    };
    await inspect();
    assert.equal(await page.locator('#locker').isVisible(),false);
    assert.equal(await page.evaluate(()=>document.querySelector('.hotel-stage').getAnimations({subtree:true}).length>0),!reduced);
    await snap('-new');
    assert.equal(await page.locator('.camera-switch').count(),0);
    await page.evaluate(async()=>{
      const {tut}=await import('/state.js');
      tut.rushDone=true;
      (await import('/menus.js')).showTitle();
    });
    await inspect();
    await snap('-return');
    if([844,1280,390].includes(width)){
      await click('#levelsBtn');
      await page.evaluate(()=>Promise.all([...document.querySelectorAll('.venue-photo')].map(i=>{i.loading='eager';return i.decode()})));
      assert.equal(await page.locator('.venue-photo').count(),10);
      await snap('-shifts');
      await click('#menuBack');
      await click('#locker');
      await click('#menuBack');
      await click('#companions');
      await click('#menuBack');
      await click('#garage');
      await click('#menuBack');
      await inspect();
    }
    await click('#startRush');
    await page.waitForFunction(async()=>(await import('/state.js')).G.running);
    assert.deepEqual(errors,[]);
    console.log(width,height,'passed');
    await page.close();
  }
}finally{await close()}
