// A quick visit must not start a hidden 3D renderer. Returning should use the
// same warm window. Observe the real actor requests and render loop on loopback.
import assert from 'node:assert/strict';
import { withAngel } from './angel-fixture.mjs';

await withAngel(async page => {
  let actors = 0;
  page.on('request', r => { if (/\/bluu\/actor-[a-f0-9]{12}\.js$/.test(r.url())) actors++; });
  const open = async () => {
    await page.evaluate(() => WarmthOS.nav('Bluu.html'));
    await page.waitForFunction(() => !document.querySelector('.wos-moving') &&
      document.querySelector('.wos-win.top[data-page="Bluu"] iframe')
        ?.contentDocument?.querySelector('#bw-app')?.contentWindow?.Stage?.watching);
    return page.frames().find(f => f.url().includes('/bluu/index.html'));
  };
  const home = () => page.waitForFunction(() => WarmthOS.depth === 0 && !document.querySelector('.wos-moving'));
  const scene = await open();
  const initial = await page.evaluate(() => {
    const frame = document.querySelector('.wos-win.top iframe').contentDocument.getElementById('bw-app').contentWindow;
    const { timeOrigin } = frame.performance;
    const active = !!frame.Stage.initialized;
    const early = frame.performance.now() < 850;
    WarmthOS.back();
    return { timeOrigin, active, early };
  });
  await home();
  // Wait past the deferred startup deadline, not just the end of the transition.
  await scene.waitForFunction(() => performance.now() > 950 && BluuShell.covered && !Stage.loading && !Stage.running);
  assert.equal(await scene.evaluate(() => !!Stage.initialized), initial.active);
  if (initial.early) assert.equal(actors, 0);
  assert.equal(await open(), scene);
  await scene.waitForFunction(() => !BluuShell.covered && Stage.ok && Stage.visible(), null, {timeout:45000});
  assert.equal(await scene.evaluate(() => performance.timeOrigin), initial.timeOrigin);
  assert.equal(actors, 1);
  await page.evaluate(() => WarmthOS.back());
  await home();
  await scene.waitForFunction(() => BluuShell.covered && !Stage.running);
  console.log('Bluu renderer paused and resumed, actor downloads:', actors);
}, { width: 390, height: 844 }, undefined, { mobileTouch: true });
