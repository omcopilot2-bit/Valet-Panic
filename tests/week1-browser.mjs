import assert from 'node:assert/strict';
import { launchTest } from './browser-fixture.mjs';
const {browser,close,url} = await launchTest();
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({ hasTouch: touch, isMobile: touch, viewport: touch ? { width:390, height:844 } : { width:1024, height:680 } });
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e); });
    page.on('console', m => { if (m.type() === 'error' && !m.text().startsWith('Could not load bundled') && !m.text().startsWith('Failed to load resource')) console.error(m.text()); });
    if (!touch) await page.route('**/*.glb', route => route.abort());
    await page.goto(url, { waitUntil:'domcontentloaded' });
    const play = page.locator('#startRush');
    if (!touch) {
      await play.filter({ hasText:'Retry loading' }).waitFor();
      await page.unroute('**/*.glb');
      await play.click();
    }
    await page.waitForFunction(() => document.querySelector('#startRush').textContent === 'Play first shift');
    assert.equal(await page.locator('#locker').isVisible(), false);
    if (process.env.SNAPS) await page.screenshot({path: process.env.SNAPS + '/title' + touch + '.png'});
    await page.evaluate(async () => {
      window.state = await import('./state.js');
      window.cfg = await import('./config.js');
      window.core = await import('./core.js');
      window.metrics = await import('./analytics.js');
    });
    if (touch) await play.tap(); else await play.click();
    await page.waitForFunction(() => state.rush.waiting || state.G.activeCar);
    assert.equal(await page.getAttribute('#brief','data-job'),'0');
    assert.match(await page.innerText('#objectiveText'),/2–0/);
    if (!touch) await page.keyboard.press('ArrowLeft');
    if (touch) {
      await page.evaluate(() => {
        const {pl, waiting} = state.rush;
        pl.x = waiting.x; pl.z = waiting.z + 1.72;
      });
      await page.locator('#parkBtn').tap({timeout:5000});
      assert.equal(await page.evaluate(() => state.tutorial.step), 'park');
    }
    await page.evaluate(() => {
      if (!state.G.activeCar) {
        const {pl,waiting} = state.rush;
        pl.x = waiting.x; pl.z = waiting.z + 0.95;
      }
    });
    await page.waitForFunction(() => state.tutorial.step === 'park');
    if (touch) {
      await page.locator('#gasBtn').tap();
      assert.ok(await page.locator('#steerLeftBtn').isVisible());
      for (const [width,height] of [[844,390],[360,640],[390,844]]) {
        await page.setViewportSize({width,height});
        const left = await page.locator('#steerRightBtn').boundingBox();
        const right = await page.locator('#brakeBtn').boundingBox();
        assert.ok(left.x + left.width <= right.x && right.y + right.height <= height, JSON.stringify({left,right}));
      }
    }
    if (process.env.SNAPS) await page.screenshot({path: process.env.SNAPS + '/park' + touch + '.png'});
    for (const job of ['park','deliver']) {
      await page.waitForFunction(s => state.tutorial.step === s, job);
      await page.waitForFunction(n=>document.querySelector('#brief').dataset.job===n,job==='park'?'1':'3');
      await page.evaluate(() => {
        const c = state.G.activeCar;
        const t = c.slot || cfg.HANDOFF;
        Object.assign(c, { x:t.x, z:t.z, yaw:c.slot ? core.parkYaw(t) : cfg.HANDOFF_YAW, speed:0, vx:0, vz:0 });
      });
      if (!touch) await page.keyboard.press('Space');
      else {
        await page.evaluate(async () => {
          const { updateMobileControls } = await import('./input.js');
          updateMobileControls();
          const button = document.querySelector('#parkBtn');
          if (!button.offsetWidth) throw Error('Action hidden');
          button.click();
          if (state.G.activeCar) throw Error('Action did not complete');
        });
      }
      if (job === 'park') {
        await page.waitForFunction(() => state.rush.parked === 1);
        await page.waitForFunction(() => state.rush.calls.length > 0);
        await page.evaluate(() => {
          const {pl,calls} = state.rush;
          const c = calls[0].car;
          if (!state.G.activeCar) { pl.x = c.x + 1.1; pl.z = c.z; }
        });
      }
    }
    await page.waitForFunction(() => state.rush.rival && !state.tutorial.on);
    assert.deepEqual(await page.evaluate(() => [state.rush.parked,state.rush.delivered,state.rush.guestTotal]),[1,1,3]);
    assert.equal(await page.getAttribute('#brief','data-job'),'');
    assert.deepEqual(await page.evaluate(()=>metrics.diagnostics().filter(e=>e.event==='guide_step').map(e=>e.step)),
      ['key','park','transition','call','deliver','done']);
    const events = await page.evaluate(() => metrics.diagnostics().map(e=>e.event));
    console.log(touch ? 'touch' : 'desktop', events.join(','));
    for (const e of ['controls_ready','first_frame','first_input','park_success','reward_earned','handoff','guide_complete','guide_step']) assert.ok(events.includes(e),e);
    await page.reload({ waitUntil:'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#startRush').textContent.startsWith('Continue'));
    assert.ok(await page.locator('#locker').isVisible());
    assert.deepEqual(errors, []);
    await page.close();
  }
  const limited = await browser.newPage({hasTouch:true, viewport:{width: 360,height:640}});
  await limited.addInitScript(() => Object.defineProperty(window,'localStorage',{get(){throw Error('storage denied');}}));
  await limited.route('**/*.glb', route => route.request().url().endsWith('/sedan.glb') ? route.continue() : route.abort());
  await limited.goto(url,{waitUntil:'domcontentloaded'});
  await limited.locator('#startRush').tap();
  await limited.waitForFunction(() => document.querySelector('#mobileControls').dataset.state === 'walking');
  await limited.keyboard.press('p');
  await limited.locator('#steerWheel').tap();
  assert.equal(await limited.getAttribute('body','data-steer'),'wheel');
  await limited.locator('#skipTut').tap();
  assert.ok(await limited.evaluate(async () => !!(await import('./state.js')).rush.rival));
  await limited.close();
  console.log('Storage denied, four missing meshes, steering switch and skip passed');

  // A slow account lookup must hold the title, but optional ad detection must not.
  const sdk = await browser.newPage();
  await sdk.addInitScript(() => {
    window.events = [];
    window.CrazyGames = { SDK: {
      init: async () => {},
      user: { getUser: () => new Promise(resolve => { window.releaseUser = () => resolve(null); }) },
      data: { getItem: () => JSON.stringify({ tut:{rush:true}, levels:{1:{stars:2,best:300}}, career:{highestShift:2} }) },
      ad: { hasAdblock: () => new Promise(() => {}) },
      game: Object.fromEntries(['loadingStart','loadingStop','gameplayStart','gameplayStop'].map(k => [k,()=>events.push(k)])),
    }};
  });
  await sdk.goto(url + '/?sdk', {waitUntil:'domcontentloaded'});
  await sdk.waitForFunction(() => window.releaseUser);
  assert.ok(await sdk.locator('#startRush').isDisabled());
  await sdk.evaluate(() => releaseUser());
  await sdk.locator('#startRush').click();
  await sdk.locator('.perk').first().waitFor();
  assert.deepEqual(await sdk.evaluate(() => events), ['loadingStart','loadingStop']);
  await sdk.locator('.perk').first().click();
  await sdk.keyboard.press('p');
  await sdk.locator('#resume').click();
  assert.deepEqual(await sdk.evaluate(() => events),
    ['loadingStart','loadingStop','gameplayStart','gameplayStop','gameplayStart']);
  await sdk.evaluate(() => document.querySelector('#game').dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  await sdk.locator('[role=alertdialog]').waitFor();
  assert.equal(await sdk.evaluate(() => events.at(-1)), 'gameplayStop');
  console.log('SDK readiness, saved shift, boon selection, pause, resume and context loss passed');
} finally { await close(); }
