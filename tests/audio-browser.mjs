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
    a.musicStart(1);
    const prior=!a.levels;
    if(!prior)a.play('open');
    a.musicSet(.36,96);
    await wait(1200);
    a.play(prior?'good':'keys');await wait(650);
    a.play(prior?'good':'enter');
    for(let i=0;i<65;i++){
      a.engine(Math.min(5,i*.12),'sedan.glb');
      if(i===28)a.play(prior?'vip':'bell');
      await wait(40);
    }
    a.engine(null);a.play('perfect',2);
    await wait(920);a.play('waveReady');
    await wait(800);a.play('waveGo');a.musicSet(.94,130);
    await wait(1100);if(!prior)a.play('rival');
    await wait(900);a.play('slip');
    await wait(750);a.play('chain',5);
    await wait(920);a.play(prior?'good':'returned');
    await wait(700);a.musicStop(.38);if(!prior)a.play('win');
    await wait(1450);
    if(!prior)a.play('loss');
    await wait(1300);
    const count=blocks.length;
    a.setEnabled(false);await wait(350);
    a.play('perfect');await wait(380);
    const peak=list=>list.reduce((v,b)=>b.reduce((m,x)=>Math.max(m,Math.abs(x)),v),0);
    const mix=blocks.slice(0,count);
    const rms=Math.sqrt(mix.reduce((s,b)=>b.reduce((v,x)=>v+x*x,s),0)/(count*2048));
    window.pcm=mix;
    return {peak:peak(mix),rms,mute:peak(blocks.slice(-5)),count,sr:ctx.sampleRate};
  });
  console.log(stats);
  assert.ok(stats.peak<1 && stats.rms>.005 && stats.mute<.0001);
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
  if(process.env.BASELINE) process.exitCode=0;
  else {
  await page.goto(url);
  await page.tap('#startRush:enabled');
  await page.waitForSelector('#pauseBtn:visible');
  await page.tap('#pauseBtn');
  const slider=page.locator('[data-mix=music]');
  await slider.fill('35',{timeout:4000});
  await page.tap('#resume');
  await page.reload();
  await page.waitForSelector('#startRush:enabled');
  assert.equal(await page.evaluate(async()=>(await import('/core.js')).audio.levels.music),35);
  assert.deepEqual(errors,[]);
  await page.evaluate(async()=>{
    const {audio}=await import('/core.js');
    for(let i=1;i<=10;i++){
      audio.musicStart(i);
      audio.musicSet(.95,132);
      await new Promise(r=>setTimeout(r,400));
      audio.musicStop(.06);
    }
  });
  assert.deepEqual(errors,[]);
  console.log('Ten venue starts, samples, mix, mute and persisted pause controls passed');
  }
} finally {await close()}

