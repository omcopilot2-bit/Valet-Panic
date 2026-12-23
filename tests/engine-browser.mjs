// Capture the actual post-compressor mix inside a fresh browser context.
// Use the optional extracted ZIP path to check release assets.
import {launchTest} from './browser-fixture.mjs';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {browser,url,close}=await launchTest(process.argv[2]?pathToFileURL(process.argv[2]+'/'):undefined);
try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('response',r=>{if(!r.ok() && r.url().includes('/sounds/'))errors.push(r.url())});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/test-audio',r=>r.fulfill({contentType:'text/html',body:'<button>Start</button>'}));
  await page.goto(url+'/test-audio');
  await page.evaluate(async()=>{
    const {createAudio}=await import('/audio.js');
    window.a=createAudio();
    const connect=DynamicsCompressorNode.prototype.connect;
    window.blocks=[];
    DynamicsCompressorNode.prototype.connect=function(dest){
      const ctx=window.ctx=this.context;
      const tap=ctx.createScriptProcessor(2048,1,1);
      tap.onaudioprocess=e=>blocks.push(e.inputBuffer.getChannelData(0).slice());
      connect.call(this,tap);
      tap.connect(dest);
      return dest;
    };
    document.querySelector('button').onclick=()=>a.unlock();
  });
  await page.tap('button');
  const stats=await page.evaluate(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    await wait(650);
    blocks.length=0;
    // Isolate the engines so a silent bank cannot pass due to music.

    const models=['race','tractor','race-future','limousine','firetruck','truck','delivery','taxi','sedan','suv-luxury','sedan-sports','hatchback-sports'];
    const levels=[];
    for (const name of models) {
      const key=name+'.glb';
      await a.prepareEngine(key);
      const start=blocks.length;
      for(let i=0;i<240;i++){
        const speed=Math.max(0,Math.min(4.6,(i-65)*.09,(228-i)*.125));
        a.engine(speed,key);
        await wait(40);
      }
      a.engine(null);
      await wait(205);
      const data=blocks.slice(start);
      const level=Math.sqrt(data.reduce((s,b)=>b.reduce((v,x)=>v+x*x,s),0)/(data.length*2048));
      levels.push([name,Math.round(level*1000)]);
    }
    window.pcm=blocks.slice();
    const peak=pcm.reduce((v,b)=>b.reduce((m,x)=>Math.max(m,Math.abs(x)),v),0);
    return {levels,peak,count:pcm.length,sr:ctx.sampleRate};
  });
  console.log(stats);
  assert.ok(stats.peak<1 && stats.levels.every(([,n])=>n>10));
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/voices/')).length),12);
  if(process.env.MIX_OUT){
    const wave=Buffer.alloc(44+stats.count*4096);
    wave.write('RIFF');wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);
    wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);
    wave.writeUInt32LE(stats.sr,24);wave.writeUInt32LE(stats.sr*2,28);wave.writeUInt16LE(2,32);
    wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(wave.length-44,40);
    const data=await page.evaluate(()=>{
      let str='';
      for(const b of pcm)str+=String.fromCharCode(...new Uint8Array(Int16Array.from(b,x=>x*32767).buffer));
      return btoa(str);
    });
    Buffer.from(data,'base64').copy(wave,44);
    writeFileSync(process.env.MIX_OUT,wave);
  }

  await page.route('**/voices/race.wav',r=>r.abort());
  assert.ok(await page.evaluate(async()=>{
    const start=blocks.length;
    await a.prepareEngine('race.glb');
    a.engine(1,'race.glb');
    await new Promise(r=>setTimeout(r,500));
    return blocks.slice(start+3).some(b=>b.some(x=>Math.abs(x)>.02));
  }));
  assert.deepEqual(errors,[]);
} finally {await close()}
