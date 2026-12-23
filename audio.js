// WebAudio helper: reactive procedural music, model-specific engines, and sampled horn/bump/door/coin effects.
// Everything routes through one master gain, so muting is a single, consistent switch.
// Sample sources and licenses are listed in assets/sounds/CREDITS.txt.
//
// Engine banks are rendered offline. Each car loads one pair of loops on demand.
const SAMPLE_DIR = new URL('./assets/sounds/', import.meta.url);
const SAMPLE_FILES = {
  horn: 'horn.ogg', // Classic horn sample (Ogg Vorbis).
  beepBeepHorn: 'horn%20beep-beep.ogg',
  bumpHeavy: 'bump_heavy.ogg',
  bumpLight: 'bump_light.ogg',
  door: 'door.ogg',
  coins: 'coins.ogg',
};

// cyl/idle/redline/firing/amps: engine layout. jitter/ampJitter: cycle-to-cycle irregularity.
// pulseMs/noise/noiseMs/tick: combustion thump, hiss/rasp and valve/injector clatter.
// res: exhaust resonances [freqHz, ringing 0..1, gain]. lp: muffler cutoff. drive: saturation.
// shiftSpeeds/cutoff/rise: gearbox and live brightness (as before).
export const ENGINE_PROFILES = {
  // Family sedan: smooth, ordinary inline-4
  'sedan.glb': {
    cyl: 4, idle: 800, redline: 6200, jitter: 0.15, ampJitter: 0.08,
    pulseMs: 3.2, noise: 0.22, noiseMs: 1.6, tick: 0.08,
    res: [[150, 0.994, 1], [330, 0.99, 0.7], [700, 0.985, 0.35]], dry: 0.5, lp: 2200, drive: 1.5,
    shiftSpeeds: [1.05, 2.25], cutoff: 900, rise: 170,
  },
  // Luxury SUV: quiet, deep, muffled V6
  'suv-luxury.glb': {
    cyl: 6, idle: 650, redline: 5400, jitter: 0.08, ampJitter: 0.05,
    pulseMs: 4.5, noise: 0.12, noiseMs: 2.2, tick: 0.04,
    res: [[95, 0.996, 1], [210, 0.992, 0.8], [430, 0.985, 0.3]], dry: 0.35, lp: 1300, drive: 1.1,
    shiftSpeeds: [0.95, 2.05], cutoff: 700, rise: 120,
  },
  // Sports sedan: lumpy, burbling V8 with uneven bank amplitudes
  'sedan-sports.glb': {
    cyl: 8, idle: 750, redline: 7200, jitter: 0.3, ampJitter: 0.12,
    amps: [1, 0.65, 0.9, 0.6, 1, 0.65, 0.9, 0.6],
    pulseMs: 3.8, noise: 0.3, noiseMs: 2, tick: 0.06,
    res: [[85, 0.997, 1.2], [170, 0.994, 0.9], [380, 0.99, 0.6], [900, 0.98, 0.35]], dry: 0.45, lp: 2800, drive: 2.0,
    shiftSpeeds: [1.2, 2.7], cutoff: 1500, rise: 240,
  },
  // Hot hatch: high-revving, raspy turbo four with whistle and blow-off
  'hatchback-sports.glb': {
    cyl: 4, idle: 900, redline: 7600, jitter: 0.1, ampJitter: 0.1,
    pulseMs: 2.2, noise: 0.35, noiseMs: 1.2, tick: 0.15,
    res: [[210, 0.993, 1], [480, 0.99, 0.8], [1050, 0.985, 0.6], [2200, 0.97, 0.25]], dry: 0.5, lp: 3600, drive: 2.2,
    turbo: true,
    shiftSpeeds: [1.1, 2.45], cutoff: 1250, rise: 210,
  },
  // Taxi: clattery, lumpy diesel four
  'taxi.glb': {
    cyl: 4, idle: 750, redline: 4800, jitter: 0.35, ampJitter: 0.2,
    pulseMs: 2, noise: 0.9, noiseMs: 1.0, tick: 0.5,
    res: [[130, 0.993, 1], [290, 0.99, 0.8], [600, 0.985, 0.5]], dry: 0.6, lp: 1700, drive: 1.8,
    shiftSpeeds: [1, 2.2], cutoff: 720, rise: 140,
  },
};

// Special cars keep their identity even when a mesh is still streaming.
const base=ENGINE_PROFILES;
Object.assign(base,{
  'race.glb': {...base['hatchback-sports.glb'],cyl:8,idle:3800,redline:17800,turbo:false,
    shiftSpeeds:[1.7,3.25,4.8],cutoff:2100,rise:390,volume:.68},
  'tractor.glb': {...base['taxi.glb'],cyl:2,idle:650,redline:2250,
    shiftSpeeds:[1.7,3.4],cutoff:1320,rise:140,pulseMs:6,tick:.8},
  'race-future.glb': {...base['sedan.glb'],electric:true,idle:1650,redline:8500,
    shiftSpeeds:[],cutoff:1300,rise:195,volume:.68},
  'delivery.glb': {...base['sedan.glb'],cyl:3,idle:920,redline:4600,
    shiftSpeeds:[1.3,2.55],amps:[1,.74,.95],pulseMs:4.6,noise:.38,lp:1150,cutoff:620,rise:115},
  'limousine.glb': {...base['suv-luxury.glb'],cyl:12,idle:560,redline:4900,
    shiftSpeeds:[1.6,3.1],jitter:.025,pulseMs:3.3,lp:900,cutoff:490,rise:80,volume:.96},
  'firetruck.glb': {...base['taxi.glb'],cyl:6,idle:610,redline:2900,
    shiftSpeeds:[1.4,2.9],pulseMs:5.4,drive:2.4,res:[[85,.996,1.5],[240,.993,.9],[550,.987,.5]],cutoff:980,rise:145},
  'truck.glb': {...base['sedan-sports.glb'],idle:660,redline:5100,
    shiftSpeeds:[1.45,3.2],amps:[1,.42,.9,.7],pulseMs:5.7,noise:.42,lp:1560,cutoff:780,rise:150},
});
export const ENGINE_SAMPLES=Object.fromEntries(Object.keys(base).map(key=>[
  key,'./assets/sounds/voices/'+key.replace('.glb','.wav')
]));

export function gearForSpeed(speed, shiftSpeeds, currentGear = 0, hysteresis = 0.18) {
  let gear = Math.max(0, Math.min(shiftSpeeds.length, currentGear));
  while (gear < shiftSpeeds.length && speed >= shiftSpeeds[gear]) gear++;
  while (gear > 0 && speed < shiftSpeeds[gear - 1] - hysteresis) gear--;
  return gear;
}

// Legacy helper kept for compatibility (returned an oscillator frequency, not real RPM).
export function engineRpm(speed, profile, gear) {
  const gearStart = gear > 0 ? profile.shiftSpeeds[gear - 1] : 0;
  const gearEnd = profile.shiftSpeeds[gear] ?? 5.6;
  const gearProgress = Math.max(0, Math.min(1, (Math.min(speed, 5.6) - gearStart) / (gearEnd - gearStart)));
  return (profile.base ?? 70) + gear * (profile.gearStep ?? 55) + gearProgress * (profile.rev ?? 108);
}

// Real engine RPM for a speed/gear: climbs through each gear and drops back after each upshift.
export function engineRevs(speed, profile, gear) {
  const top = profile.redline * 0.92;
  const start = gear > 0 ? profile.shiftSpeeds[gear - 1] : 0;
  const end = profile.shiftSpeeds[gear] ?? 5.6;
  const prog = Math.max(0, Math.min(1, (Math.min(speed, 5.6) - start) / (end - start)));
  const lo = gear === 0 ? profile.idle * 1.15 : top * 0.58;
  return lo + (top - lo) * prog;
}

/* ---------- engine loop renderer (pure JS, no WebAudio needed) ---------- */
const RENDER_SR = 32000;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function resonate(x, f, r, sr) {
  const len = x.length;
  const a1 = 2 * r * Math.cos(2 * Math.PI * f / sr), a2 = -r * r, g = 1 - r;
  const out = new Float32Array(len);
  let y1 = 0, y2 = 0;
  for (let n = 0; n < len * 2; n++) {      // two passes so the loop is seamless
    const i = n % len;
    const y = g * x[i] + a1 * y1 + a2 * y2;
    y2 = y1; y1 = y;
    if (n >= len) out[i] = y;
  }
  return out;
}

function onePoleLow(x, fc, sr) {
  const len = x.length, a = 1 - Math.exp(-2 * Math.PI * fc / sr);
  const out = new Float32Array(len);
  let y = 0;
  for (let n = 0; n < len * 2; n++) {
    const i = n % len;
    y += a * (x[i] - y);
    if (n >= len) out[i] = y;
  }
  return out;
}

// Renders ~1 s of seamlessly looping engine at `rpm` for profile `p`.
export function renderEngineLoop(p, rpm, bright = 1, seed = 1, sr = RENDER_SR) {
  const cycleSec = 120 / rpm;                                   // one 4-stroke cycle = 720 deg
  const cycles = Math.max(2, Math.round(1.1 / cycleSec));
  const len = Math.round(cycleSec * cycles * sr);
  const x = new Float32Array(len);
  const rand = rng(seed);
  const firing = p.firing || Array.from({ length: p.cyl }, (_, k) => k / p.cyl);
  const pulseN = Math.max(8, Math.round(sr * p.pulseMs / 1000));
  const noiseN = Math.max(4, Math.round(sr * p.noiseMs / 1000));
  const tickOff = Math.round(sr * 0.004);

  for (let c = 0; c < cycles; c++) {
    for (let k = 0; k < p.cyl; k++) {
      const jit = (rand() - 0.5) * p.jitter / p.cyl;
      const i0 = Math.floor(((c + firing[k] + jit) / cycles) * len);
      const amp = (p.amps ? p.amps[k % p.amps.length] : 1) * (1 + (rand() - 0.5) * p.ampJitter);
      for (let n = 0; n < pulseN; n++) {                         // combustion thump
        const s = Math.sin(Math.PI * n / pulseN);
        x[(i0 + n) % len] += amp * s * s;
      }
      for (let n = 0; n < noiseN * 5; n++) {                     // exhaust hiss / diesel rasp
        x[(i0 + n) % len] += amp * p.noise * (rand() * 2 - 1) * Math.exp(-n / noiseN);
      }
      const j = (i0 + tickOff) % len;                            // valve / injector tick
      const sign = rand() > 0.5 ? 1 : -1;
      x[j] += amp * p.tick * sign;
      x[(j + 1) % len] -= amp * p.tick * sign;
    }
  }

  const mix = new Float32Array(len);
  for (let i = 0; i < len; i++) mix[i] = x[i] * p.dry;
  for (const [f, r, g] of p.res) {
    const y = resonate(x, f, r, sr);
    for (let i = 0; i < len; i++) mix[i] += y[i] * g * 6;
  }
  let y = onePoleLow(mix, p.lp * bright, sr);
  y = onePoleLow(y, p.lp * bright * 1.6, sr);
  const dc = onePoleLow(y, 35, sr);                              // remove DC / sub-rumble
  let peak = 0;
  for (let i = 0; i < len; i++) {
    y[i] = Math.tanh((y[i] - dc[i]) * p.drive);
    peak = Math.max(peak, Math.abs(y[i]));
  }
  const norm = peak > 0 ? 0.8 / peak : 1;
  for (let i = 0; i < len; i++) y[i] *= norm;
  return y;
}

export function createAudio(initiallyOn = true) {
  let ctx = null;
  let master = null;
  let masterComp = null;
  let paused = false, menuPaused = false, gameBus;
  const levels = {music:90, engine:100, effects:90};
  try {
    const saved = JSON.parse(localStorage.getItem('valetMix1'));
    for (const k of Object.keys(levels)) if (Number.isFinite(saved?.[k]))
      levels[k] = Math.max(0,Math.min(100,saved[k]));
  } catch { /* Session-only preferences */ }
  const channels = {};
  const lastCue = new Map();
  let driveBus, backing;
  function setLevel(k,v) {
    if (!Object.hasOwn(levels,k) || !Number.isFinite(v)) return;
    levels[k] = Math.max(0,Math.min(100,v));
    if (ctx) channels[k].gain.setTargetAtTime(levels[k]/100,ctx.currentTime,.02);
    try { localStorage.setItem('valetMix1',JSON.stringify(levels)); } catch {}
  }
  // Make room for the brief, informative part of each cue.
  function duck(seconds) {
    const t=ctx.currentTime;
    for (const bus of [driveBus,backing]) {
      const p=bus.gain;
      p.cancelScheduledValues(t);
      p.setTargetAtTime(bus===backing ? .48 : .61,t,.018);
      p.setTargetAtTime(1,t+seconds,.12);
    }
  }
  let engineBodyFilter = null;
  let enginePresenceFilter = null;
  let engineFilter = null;
  let engineGain = null;   // shared output level for whichever engine is active
  let engineShiftGain = null;
  let roadGain = null;
  let turboOsc = null;
  let turboGain = null;
  let on = initiallyOn;
  const buffers = {};
  let classicHornGain = 1;
  let heldHorn = null;
  const pending = new Set();
  const retryAfter = new Map();
  let loading = false;
  let engineModel = null;
  let engineGear = 0;
  let lastEngineSpeed = 0;
  let lastEngineTime = 0;
  let load = 0.4;
  let active = null;       // currently sounding engine voice
  const voices = new Map(); // Up to three decoded banks, two looping layers per car.
  let unlockNudgePlayed = false;

  function resumeContext() {
    if (!ctx || (paused && !menuPaused) || ctx.state === 'running') return;
    // iOS Safari can put a context into `interrupted` after an app or audio-focus
    // change. Calling resume for every non-running state lets the next user
    // gesture recover it instead of only handling the initial `suspended` state.
    try {
      const resume = ctx.resume();
      if (resume && typeof resume.catch === 'function') resume.catch(() => {});
    } catch (e) { /* the next trusted gesture will retry */ }
  }

  async function loadSamples() {
    if (loading || !ctx) return;
    loading = true;
    await Promise.all(Object.entries(SAMPLE_FILES).map(async ([key, file]) => {
      try {
        const res = await fetch(new URL(file, SAMPLE_DIR), key === 'horn' ? { cache: 'no-cache' } : undefined);
        if (!res.ok) throw new Error(res.status);
        const data = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(data);
        if (key === 'horn') {
          let peak = 0;
          for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
            const samples = decoded.getChannelData(channel);
            for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
          }
          if (peak < 0.012) throw new Error(`Classic horn OGG is silent or too quiet (peak ${peak.toFixed(4)}).`);
          // Normalize the replacement OGG so its level matches the other horn options.
          classicHornGain = Math.min(12, 0.48 / peak);
        }
        buffers[key] = decoded;
      } catch (e) {
        if (key === 'horn') console.warn('Classic horn sample failed to load; using the synthesized fallback.', e);
      }
    }));
  }

  // Decode one vehicle on demand. The first and second regions are matched
  // mono idle and power loops, shared by two sources without copying PCM.
  async function prepareEngine(key) {
    if (!on || !ctx || !levels.engine || !Object.hasOwn(ENGINE_SAMPLES,key) ||
        voices.has(key) || pending.has(key) || pending.size>=2 ||
        ctx.currentTime<(retryAfter.get(key)||0)) return;
    pending.add(key);
    try {
      const response=await fetch(new URL(ENGINE_SAMPLES[key],import.meta.url));
      if (!response.ok) throw Error('engine unavailable');
      const buf=await ctx.decodeAudioData(await response.arrayBuffer());
      if (Math.abs(buf.duration-5.36)>.01) throw Error('invalid voice bank');
      if (voices.size>=3) voices.delete(voices.keys().next().value);
      voices.set(key,{bufs:[buf,buf]});
    } catch {
      retryAfter.set(key,ctx.currentTime+30);
    } finally { pending.delete(key); }
  }

  // A single short cycle covers network latency and offline sample failures.
  function fallback(key) {
    const p=ENGINE_PROFILES[key];
    const hz=p.electric ? 180 : p.idle*p.cyl/120;
    const cycles=Math.ceil(hz*.23);
    const buf=ctx.createBuffer(1,Math.round(ctx.sampleRate*cycles/hz),ctx.sampleRate);
    const a=buf.getChannelData(0);
    for(let i=0;i<a.length;i++) {
      const t=2*Math.PI*i/a.length*cycles;
      a[i]=.32*Math.sin(t)+.16*Math.sin(2*t)+.065*Math.sin(3*t)+.035*(Math.random()-.5);
    }
    return {bufs:[buf],rpms:[p.idle*1.2],norms:[1],fallback:true};
  }

  function activate(key) {
    const v=voices.get(key) || fallback(key);
    if (!v.fallback) {
      voices.delete(key);
      voices.set(key,v);
    }
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(engineBodyFilter);
    const layers = v.bufs.map((buf,i) => {
      const s = ctx.createBufferSource();
      const g = ctx.createGain();
      s.buffer = buf;
      s.loop = true;
      g.gain.value = 0;
      s.connect(g).connect(out);
      s.loopStart=i===0 ? 0 : 2.44;
      s.loopEnd=i===0 && !v.fallback ? 2.44 : buf.duration;
      s.start(0,s.loopStart+Math.random()*(s.loopEnd-s.loopStart)*.8);
      return { s, g };
    });
    out.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
    return { out, layers, fallback:v.fallback, phase:Math.random()*10, rev:0 };
  }

  function deactivate(a) {
    if (!a) return;
    a.out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    for (const l of a.layers) l.s.stop(ctx.currentTime+.26);
  }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = on ? 1 : 0;
      // Keep the louder music and engine mix from clipping on small speakers.
      masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -7;
      masterComp.knee.value = 10;
      masterComp.ratio.value = 3;
      masterComp.attack.value = 0.004;
      masterComp.release.value = 0.16;
      master.connect(masterComp).connect(ctx.destination);
      gameBus = ctx.createGain();
      gameBus.gain.value = paused ? 0 : 1;
      gameBus.connect(master);
      for (const k of Object.keys(levels)) {
        channels[k]=ctx.createGain();
        channels[k].gain.value=levels[k]/100;
        channels[k].connect(gameBus);
      }
      driveBus=ctx.createGain();
      driveBus.connect(channels.engine);
      backing=ctx.createGain();
      backing.connect(channels.music);

      // Trim low-end rumble and add presence so engines remain clear on small speakers.
      engineBodyFilter = ctx.createBiquadFilter();
      engineBodyFilter.type = 'lowshelf';
      engineBodyFilter.frequency.value = 240;
      engineBodyFilter.gain.value = -3;
      enginePresenceFilter = ctx.createBiquadFilter();
      enginePresenceFilter.type = 'peaking';
      enginePresenceFilter.frequency.value = 1800;
      enginePresenceFilter.Q.value = 0.8;
      enginePresenceFilter.gain.value = .5;

      // engine chain: voice -> tone balance -> filter -> level -> shift cut -> master
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.Q.value = 0.7;
      engineFilter.frequency.value = 2000;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineShiftGain = ctx.createGain();
      engineShiftGain.gain.value = 1;
      engineBodyFilter.connect(enginePresenceFilter).connect(engineFilter);
      engineFilter.connect(engineGain).connect(engineShiftGain).connect(driveBus);

      // road / tyre noise, scales with speed
      const nLen = ctx.sampleRate * 2;
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = nBuf.getChannelData(0);
      let b = 0;
      for (let i = 0; i < nLen; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.3; nd[i] = b; }
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = nBuf;
      nSrc.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 350;
      nFilter.Q.value = 0.6;
      roadGain = ctx.createGain();
      roadGain.gain.value = 0;
      nSrc.connect(nFilter).connect(roadGain).connect(driveBus);
      nSrc.start();

      // turbo whistle (only audible on turbo cars)
      turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 2000;
      turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain).connect(driveBus);
      turboOsc.start();

      loadSamples();

    }
    if (ctx.state !== 'running') resumeContext();
  }

  function unlock() {
    if (!on) return;
    ensure();
    if (!ctx) return;
    resumeContext();
    // iOS Safari versions have historically required a source to be started
    // from the same trusted gesture that resumes Web Audio. Keep it silent and
    // do this only once per AudioContext; it has no audible or gameplay effect.
    if (!unlockNudgePlayed) {
      try {
        const source = ctx.createBufferSource();
        const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
        source.buffer = silent;
        source.connect(master);
        source.start(0);
        unlockNudgePlayed = true;
      } catch (e) { /* resumeContext will retry on the next gesture */ }
    }
  }

  function blip(type, f0, f1, gain, dur, delay = 0, output = channels.effects) {
    if (!ctx || !on) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + Math.min(dur, 0.15));
    g.gain.setValueAtTime(.0001, t);
    g.gain.linearRampToValueAtTime(gain, t+.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(output);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // One-shot sample. Returns false if the sample is not available so callers can fall back.
  function sample(key, gain = 1, rate = 1, delay = 0) {
    const buf = buffers[key];
    if (!ctx || !on || !buf) return false;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    // Keep the latch underneath the engine and reward cues on phone speakers.
    g.gain.value = key === 'door' ? gain * .35 : gain;
    src.connect(g).connect(channels.effects);
    src.start(ctx.currentTime + delay);
    return true;
  }

  function stopHorn() {
    const horn = heldHorn;
    heldHorn = null;
    if (!horn || !ctx) return;
    const t = ctx.currentTime;
    horn.gain.gain.cancelScheduledValues(t);
    const attackProgress = Math.max(0.08, Math.min(1, (t - horn.startedAt) / 0.012));
    horn.gain.gain.setValueAtTime(Math.max(0.0001, horn.level * attackProgress), t);
    horn.gain.gain.linearRampToValueAtTime(0.0001, t + 0.045);
    for (const source of horn.sources) {
      try { source.stop(t + 0.055); } catch (e) { /* source already ended */ }
    }
  }

  function startHorn(style = 'classic') {
    ensure();
    stopHorn();
    if (!ctx || !on) return;

    const t = ctx.currentTime;
    const gain = ctx.createGain();
    const sources = [];
    gain.gain.setValueAtTime(0.0001, t);
    gain.connect(channels.effects);

    const sampleKey = style === 'beep' ? 'beepBeepHorn' : style === 'classic' ? 'horn' : null;
    const buffer = sampleKey && buffers[sampleKey];
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = jitter(1, 0.04);
      gain.gain.linearRampToValueAtTime(style === 'classic' ? classicHornGain : 0.54, t + 0.012);
      source.connect(gain);
      source.start(t);
      sources.push(source);
    } else {
      gain.gain.linearRampToValueAtTime(1, t + 0.012);
      const addTone = (type, frequency, level) => {
        const source = ctx.createOscillator();
        const toneGain = ctx.createGain();
        source.type = type;
        source.frequency.value = frequency;
        toneGain.gain.value = level;
        source.connect(toneGain).connect(gain);
        source.start(t);
        sources.push(source);
      };
      if (style === 'trumpet') {
        addTone('sawtooth', 392, 0.2);
        addTone('sawtooth', 494, 0.16);
        addTone('sawtooth', 587, 0.12);
      } else if (style === 'beep') {
        addTone('square', 440, 0.22);
        addTone('square', 554, 0.18);
      } else {
        addTone('sawtooth', 330, 0.28);
        addTone('sawtooth', 440, 0.2);
      }
    }
    heldHorn = { gain, sources, startedAt: t, level: buffer ? (style === 'classic' ? classicHornGain : 0.54) : 1 };
  }

  // Turbo blow-off: short filtered-noise "pssh" on upshift
  function blowOff() {
    if (!ctx || !on) return;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = buf;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(4200, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
    f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    src.connect(f).connect(g).connect(driveBus);
    src.start(t);
  }

  const jitter = (base, amt = 0.08) => base * (1 + (Math.random() - 0.5) * 2 * amt);

  /* ---------- procedural music ----------
     Venue harmony and rhythm, with density and tempo driven by play. */
  const M = { timer: 0, step: 0, next: 0, running: false, bus: null, noise: null, intensity: 0.2, bpm: 100, key: 0 };
  // Four arrangements share a home key so the valet bell sits inside the score.
  const harmony = [
    [48,55,59,64], [45,52,55,60], [41,48,52,57], [43,50,57,59],
    [50,53,57,60], [40,47,52,55], [46,53,57,62], [43,50,53,59]
  ];
  const changes = [
    [0,1,4,3,0,5,2,7], [1,2,0,3,4,1,2,7],
    [4,7,0,1,4,6,2,7], [5,1,4,7,0,6,2,3]
  ];
  // progression, offbeat delay, lead timbre, answering phrase, filter colour
  const venues = [
    [0,.10,'sine', [2,3,1],1600], [1,.02,'triangle',[1,3,2],2200],
    [2,.22,'sine',[3,2,1],2000], [1,.05,'square',[1,2,3],1050],
    [2,.13,'triangle',[3,1,2],1450], [0,0,'sine',[1,2,1],2400],
    [3,.06,'triangle',[2,1,3],1250], [2,.18,'sine',[2,3,2],2600],
    [3,0,'square',[2,1,2],950], [0,.08,'triangle',[3,2,3],2350]
  ];
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function noiseBuffer() {
    if (M.noise) return M.noise;
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    M.noise = buf;
    return buf;
  }

  function tone(type, midi, t, dur, gain, cutoff = 2400, attack = 0.005) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.value = mtof(midi + M.key);
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f).connect(g).connect(M.bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function hit(t, kind) {
    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(130, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g).connect(M.bus);
      osc.start(t);
      osc.stop(t + 0.22);
      return;
    }
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = noiseBuffer();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' ? 7500 : 1800;
    g.gain.setValueAtTime(kind === 'hat' ? 0.07 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'hat' ? 0.04 : 0.14));
    src.connect(f).connect(g).connect(M.bus);
    src.start(t);
    src.stop(t + 0.18);
  }

  // A short struck tone with a quiet, rapidly decaying upper partial.
  function bells(notes, spacing=.095, level=.095, tail=.42) {
    notes.forEach((m,i)=>{
      const f=mtof(m), delay=i*spacing;
      blip('sine',f,f,level,i===notes.length-1?tail:.25,delay);
      blip('triangle',f*2.01,f*2,level*.22,.105,delay);
    });
  }
  function playStep(s, t) {
    const [path,swing,voice,answer,cutoff] = venues[M.venue];
    const bar = Math.floor(s/16), i=s%16, beat=60/M.bpm;
    const chord=harmony[changes[path][bar%8]];
    const k=M.intensity, quiet=k<.3;
    if (M.lobby) {
      // A soft hotel piano phrase with a delayed answer every other bar.
      if (!i) {
        tone('triangle',chord[0]-12,t,beat*2.5,.17,510,.035);
        for (let j=1;j<4;j++) tone('triangle',chord[j],t+j*.032,beat*3,.075,940,.026);
      }
      if (i===3 || i===7 || i===10 || (i===14 && bar%2===0)) {
        const degree = i===3 ? 2 : i===7 ? 3 : i===10 ? (bar%2 ? 1 : 2) : 1;
        const note = chord[degree]+12;
        tone('sine',note,t,beat*1.35,.105,2100,.012);
        tone('triangle',note+12,t,beat*.26,.016,2700);
      }
      return;
    }
    if (i%2) t+=swing*beat/4;
    if (i===0 || i===8 || (!quiet && i===6) || (k>.72 && i===14)) hit(t,'kick');
    if (!quiet && (i===4 || i===12)) hit(t,'snare');
    if (!quiet && (i%4===2 || (k>.72 && i%4===3))) hit(t,'hat');
    // Split voicings and syncopated bass leave gaps for engine and bell cues.
    if (!i || (!quiet && i===10)) {
      for (let j=1;j<=3;j++) tone('triangle',chord[j],t+j*.012,beat*(i?1:2.8),.073,1100,.024);
    }
    if (!i || i===8 || (!quiet && (i===6 || i===14)))
      tone('triangle',chord[0]-(i===14?5:12),t,beat*.82,.22,620);
    const index=[2,5,9].indexOf(i);
    if (index>=0 && !quiet && (bar%2===0 || k>.65)) {
      const n=chord[answer[(index+Math.floor(bar/8))%3]]+12;
      tone(voice,n,t,beat*.85,voice==='square' ? .04 : .094,cutoff,.008);
      if (index===2) tone('sine',n,t+beat*.46,beat*.6,.024,1800);
    }
    if (k>.8 && (i===3 || i===11)) tone('triangle',chord[2]+12,t,.14,.055,1750);
  }

  function musicTick() {
    if (!ctx || !M.running || paused || !on || !levels.music) return;
    // Never queue a backlog of stale notes after a mobile browser stall.
    if (M.next < ctx.currentTime-.04) M.next=ctx.currentTime+.015;
    while (M.next < ctx.currentTime + 0.16) {
      playStep(M.step, M.next);
      M.next += 60 / M.bpm / 4;
      M.step++;
    }
  }

  return {
    ensure,
    setLevel,
    levels,
    unlock,
    prepareEngine,
    startHorn,
    stopHorn,
    // Music: start() after a user gesture, set() every frame-ish, stop() to fade out.
    buttonSound(primary=false) {
      if (!on || !levels.effects || (paused && !menuPaused) || document.hidden) return;
      ensure();
      if (!ctx) return;
      const now=ctx.currentTime;
      if (now-(lastCue.get('button')??-Infinity)<.045) return;
      lastCue.set('button',now);
      const level=levels.effects/100;
      blip('triangle',460,255,.065*level,.048,0,master);
      blip('sine',primary ? 988 : 740,primary ? 988 : 740,.052*level,primary ? .145 : .082,.009,master);
    },
    menuMusic() {
      if (!on || paused || (M.lobby && M.running)) return;
      this.musicStart('lobby');
    },
    musicStart(venue=1) {
      const lobby = venue === 'lobby';
      if (M.running && lobby !== M.lobby) {
        M.step = 0;
        M.next = ctx.currentTime + .14;
      }
      M.lobby = lobby;
      M.venue = venues[venue-1] ? venue-1 : 0;
      M.key=0;
      M.intensity=.22;
      M.bpm=lobby ? 82 : 90;
      lastCue.clear();
      ensure();
      if (!ctx) return;
      if (!M.bus) {
        M.bus = ctx.createGain();
        M.bus.gain.value = 0;
        M.bus.connect(backing);
      }
      M.bus.gain.cancelScheduledValues(ctx.currentTime);
      M.bus.gain.setTargetAtTime(lobby ? .4 : .48, ctx.currentTime, 0.3);
      if (M.running) return;
      M.running = true;
      M.step = 0;
      M.next = ctx.currentTime + 0.08;
      M.timer = setInterval(musicTick, 40);
    },
    musicSet(intensity, bpm, key = 0) {
      M.intensity = Math.max(0, Math.min(1, intensity));
      M.bpm = Math.max(76, Math.min(142, bpm));
      M.key = key;
    },
    musicStop(fade = 0.6) {
      if (!ctx || !M.running) return;
      M.bus.gain.cancelScheduledValues(ctx.currentTime);
      M.bus.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
      M.running = false;
      clearInterval(M.timer);
    },
    setEnabled(v) {
      on = v;
      if (!on) stopHorn();
      if (ctx) master.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, v ? .04 : .008);
      if (v) unlock();
    },
    // A visible pause menu keeps its UI channel. Ads and background tabs suspend everything.
    pause(p, allowButtons=false) {
      paused=p;
      menuPaused=p && allowButtons;
      if (!ctx) return;
      gameBus.gain.setTargetAtTime(p ? 0 : 1,ctx.currentTime,.008);
      if (p && !menuPaused) ctx.suspend();
      else resumeContext();
    },
    // Pass the car's speed and model while driving, or null to silence the engine.
    engine(speed, model) {
      if (!ctx || !engineGain) return;
      const t = ctx.currentTime;
      if (speed == null || !on || levels.engine===0) {
        if (!active) return;
        deactivate(active);
        active = null;
        engineModel = null;
        engineGain.gain.setTargetAtTime(0, t, 0.1);
        roadGain.gain.setTargetAtTime(0, t, 0.1);
        turboGain.gain.setTargetAtTime(0, t, 0.05);
        engineShiftGain.gain.setTargetAtTime(1, t, 0.05);
        lastEngineSpeed = 0;
        engineGear = 0;
        load = 0.4;
        return;
      }
      const key = Object.hasOwn(ENGINE_PROFILES,model) ? model : 'sedan.glb';
      if (!voices.has(key) && !pending.has(key) && t >= (retryAfter.get(key)||0)) prepareEngine(key);
      const profile = ENGINE_PROFILES[key];
      if (engineModel !== key || (active?.fallback && voices.has(key))) {
        deactivate(active);
        active = activate(key);
        engineModel = key;
        engineGear = gearForSpeed(speed,profile.shiftSpeeds,0);
      }

      // throttle load from acceleration: pushing = loud/bright, coasting = quieter/duller
      const dt = t - lastEngineTime;
      if (dt >= 0 && dt < .016 && speed===lastEngineSpeed) return;
      if (dt > 0.005 && dt < 0.5) {
        const accel = (speed - lastEngineSpeed) / dt;
        const target = Math.max(0.25, Math.min(1, 0.45 + accel * 2.5));
        load += (target - load) * Math.min(1, dt * 6);
      }
      lastEngineTime = t;

      const nextGear = gearForSpeed(speed, profile.shiftSpeeds, engineGear);
      const upshift = nextGear > engineGear;
      engineGear = nextGear;
      const rpm = engineRevs(speed, profile, engineGear);

      if (upshift) {                                    // brief torque cut on each shift
        engineShiftGain.gain.cancelScheduledValues(t);
        engineShiftGain.gain.setValueAtTime(1, t);
        engineShiftGain.gain.linearRampToValueAtTime(0.68, t + 0.045);
        engineShiftGain.gain.linearRampToValueAtTime(1, t + 0.2);
        if (profile.turbo) blowOff();
      }

      // A flywheel smooths parking-speed changes. Limit pitch excursions and
      // bring in the exhaust progressively rather than racing to redline in first.
      const fast=key==='race.glb';
      const travel=Math.min(1,speed/(fast ? 6.3 : 5.6));
      const geared=Math.max(0,(rpm-profile.idle*1.15)/(profile.redline*.92-profile.idle*1.15));
      const targetRev=profile.electric ? travel : .61*travel+.39*geared;
      active.rev+=(targetRev-active.rev)*(1-Math.exp(-Math.min(.1,dt)*(upshift?18:9)));
      const rev=active.rev;
      const mix=Math.min(1,Math.max(0,(rev-.09)*1.35+(load-.45)*.24));
      const drift=1+(.008*Math.sin(t*3.72+active.phase)+.004*Math.sin(t*6.11))*(1-rev)
        +.004*Math.sin(t*1.14+active.phase);
      active.layers.forEach((l,i)=>{
        const base=i===0 ? .97+rev*.51 : fast ? .82+rev*.84 : .75+rev*.56;
        const weight=active.fallback ? .94 : i===0 ? Math.cos(mix*Math.PI/2) : Math.sin(mix*Math.PI/2);
        l.s.playbackRate.setTargetAtTime(base*drift,t,upshift ? .036 : .072);
        l.g.gain.setTargetAtTime(weight,t,.08);
      });
      const norm=rev;
      // Bring up the engine body and some upper harmonics so it reads on phone speakers.
      engineGain.gain.setTargetAtTime((profile.volume ?? 1) * (.175 + norm * .13) * (.55 + .65 * load), t, 0.08);
      engineFilter.frequency.setTargetAtTime(Math.min(1950,profile.cutoff + speed * profile.rise) * (.60 + .50 * load), t, 0.12);
      roadGain.gain.setTargetAtTime(Math.pow(Math.min(speed / 5.6, 1), 1.5) * 0.045, t, 0.15);
      if (profile.turbo) {
        turboOsc.frequency.setTargetAtTime(820 + norm * 950, t, 0.1);
        turboGain.gain.setTargetAtTime(0.005 * load * norm * norm, t, 0.12);
      } else {
        turboGain.gain.setTargetAtTime(0, t, 0.05);
      }
      lastEngineSpeed = speed;
    },
    play(kind, n = 0, style = 'classic') {
      ensure();
      if (!ctx || !on || paused || !levels.effects) return;
      const now=ctx.currentTime;
      if (now-(lastCue.get(kind)??-Infinity)<(kind==='bump' ? .24 : .085)) return;
      lastCue.set(kind,now);
      if (['bell','chain','perfect','returned','waveReady','waveGo','win','dailyWin','draw','loss','tiebreak'].includes(kind))
        duck(kind==='win' ? .55 : .24);
      switch (kind) {
        case 'open': return bells([60,67,72],.08,.07);
        case 'keys': return bells([79,76],.072,.064,.2);
        case 'enter':
          if (!sample('door',.23,jitter(1,.035))) blip('triangle',195,82,.04,.13);
          return;
        case 'bell': return bells([74,81],.17,.118,.62);
        case 'rival': return bells([55,52],.085,.077,.22);
        case 'tiebreak': return bells([60,60,67,74],.11,.11);
        case 'returned':
          sample('door',.12,1.04);
          return bells([67,72,76,n>1?84:n?81:79],.075,.102);
        case 'win':
        case 'dailyWin':
          // Two short brass attacks resolve into a sustained major sixth.
          for (const note of [55,60,64]) {
            const f=mtof(note);
            blip('triangle',f*.985,f,.104,.27,.09);
            blip('triangle',f,f,.08,.19,.285);
          }
          for (const note of [48,55,64,69,72]) {
            const f=mtof(note);
            blip('triangle',f,f,.114,.94,.46);
          }
          return bells(kind==='dailyWin'?[72,76,79,84]:[67,72,76,79],.155,.113,.82);
        case 'draw': return bells([62,67,62],.14,.085);
        case 'loss': return bells([64,60,55,57],.14,.08,.56);
        case 'level': return bells([72,76,79,84],.085,.088,.52);
        case 'waveWin': return bells([67,74,79],.09,.107);
        case 'waveEnd': return bells([62,60],.13,.066);

        case 'honk':
          if (style === 'beep') {
            if (sample('beepBeepHorn', 0.5, jitter(1, 0.04))) return;
            blip('square', 440, 440, 0.03, 0.12);
            return blip('square', 554, 554, 0.03, 0.16, 0.16);
          }
          if (style === 'trumpet') { blip('sawtooth', 392, 392, 0.04, 0.4); blip('sawtooth', 494, 494, 0.035, 0.4, 0.02); return blip('sawtooth', 587, 587, 0.03, 0.45, 0.04); }
          if (sample('horn', classicHornGain, jitter(1, 0.04))) return;
          blip('sawtooth', 330, 300, 0.24, 0.34);
          return blip('sawtooth', 440, 400, 0.2, 0.34, 0.02);
        case 'bump':
          if (sample(Math.random() < 0.5 ? 'bumpHeavy' : 'bumpLight', 0.7, jitter(1, 0.1))) return;
          return blip('triangle', 120, 50, 0.08, 0.2);
        case 'good': // door thunk when a car is parked or handed back
          bells([64,72],.08,.088);
          return sample('door', 0.12, jitter(1.1, 0.05));
        case 'waveReady':
          blip('triangle', 440, 440, .055, .21);
          return blip('triangle', 660, 660, .05, .19, .14);
        case 'waveGo':
          blip('triangle', 440, 660, .055, .18);
          blip('triangle', 660, 880, .05, .18, .11);
          return blip('sine', 880, 1100, .035, .27, .22);
        case 'whistle':
          blip('sine', 950, 1650, 0.036, 0.19);
          return blip('sine', 1570, 1050, 0.033, 0.23, 0.13);
        case 'slip':
          blip('triangle', 370, 750, 0.055, 0.13);
          return blip('triangle', 690, 105, 0.06, 0.31, 0.09);
        case 'vip': return bells([72,76,83],.06,.08);
        case 'chain': {
          const top=[72,74,76,79,81,84][Math.min(5,Math.max(0,n-2))];
          return bells([60,67,top],.072,.102);
        }
        case 'power': // power-up pickup
          blip('square', 500, 1000, 0.03, 0.2);
          return blip('sine', 1000, 1500, 0.05, 0.25, 0.08);
        case 'tick': return blip('triangle',n<=3?760:540,380,n<=3 ? .06:.038,.085);
        case 'perfect':
          sample('door',.11,1.15);
          return bells([67,72,76,n>=3?84:79],.066,.098);
        case 'pet':
          if (style === 'bark') { blip('sawtooth', 420, 180, 0.07, 0.09); return blip('sawtooth', 380, 160, 0.06, 0.09, 0.13); }
          if (style === 'chirp') { blip('sine', 1500, 2300, 0.06, 0.07); return blip('sine', 1800, 2600, 0.05, 0.07, 0.09); }
          if (style === 'meow') return blip('triangle', 520, 780, 0.06, 0.2);
          if (style === 'yip') return blip('square', 760, 520, 0.04, 0.09);
          blip('square', 880, 880, 0.035, 0.05); return blip('square', 1320, 1320, 0.035, 0.05, 0.08);
        case 'jar': // coin clink
          if (sample('coins', 0.32)) return;
          blip('triangle', 1400, 1400, 0.04, 0.1, 0);
          return blip('triangle', 2100, 2100, 0.04, 0.22, 0.07);
        default: // 'bad' (wrong keys / strike): dull metallic knock plus the old descending blip
          sample('bumpLight', 0.23, 0.78);
          return blip('sine', 210, 115, 0.045, 0.18);
      }
    },
  };
}
