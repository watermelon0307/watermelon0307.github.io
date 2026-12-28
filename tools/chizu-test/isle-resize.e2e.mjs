import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

// At 2× the focus island switches between pixel scales 2 and 3 when its
// container crosses 360 CSS pixels. A width update also changes its height.
await withBrowser(async ({ open }) => {
  const p = await open({
    path: '/chizu/#/focus', size: 'phone', dsf: 2,
    init: () => {
      window.isleErrors = [];
      window.addEventListener('error', e => window.isleErrors.push(e.message));
    }
  });
  const sea = p.locator('.fo-view .hi-sea');
  await sea.waitFor();
  for (const [width, scale] of [[390, 2], [410, 3], [350, 2], [402, 3], [390, 2]]) {
    await p.setViewportSize({ width, height: 844 });
    await p.waitForFunction(({ width, scale }) => {
      const el = document.querySelector('.fo-view .hi-sea'), cv = el?.querySelector('canvas');
      if (!cv || innerWidth !== width || !el.clientWidth) return false;
      const k = el.clientWidth < 360 ? 2 : 3;
      return k === scale && cv.height === 156 * k && el.clientHeight === cv.height / 2 &&
        cv.width / 2 >= el.clientWidth && cv.width / 2 - el.clientWidth < k / 2;
    }, { width, scale });
    assert.deepEqual(await overflow(p), []);
  }
  assert.deepEqual(await p.evaluate(() => window.isleErrors), []);
  assert.deepEqual(p.errors, []);
  // 桌面捷徑透過兩層框架開啟專注小島。首畫面量到的寬度會把 3 倍的小島縮成 2 倍。
  await p.goto(new URL('/__chizu_host.html', p.url()).href);
  await p.evaluate(() => {
    const host=document.createElement('iframe');
    host.style.cssText='display:block;width:390px;height:844px;border:0';
    host.srcdoc='<style>body{margin:0}</style><iframe title="小島" style="width:100%;height:844px;border:0" src="/chizu/index.html#/focus"></iframe>';
    document.body.appendChild(host);
  });
  const island = p.frameLocator('iframe').frameLocator('iframe');
  await island.locator('.fo-view .hi-sea canvas[height="312"]').waitFor({timeout:60000});
  const info = await island.locator('.fo-view .hi-sea').evaluate(async el => {
    const win=el.ownerDocument.defaultView;
    await new Promise(done=>win.requestAnimationFrame(()=>win.requestAnimationFrame(done)));
    return [el.clientWidth,el.clientHeight,win.isleErrors];
  });
  assert.ok(info[0]>=240 && info[0]<360);
  assert.equal(info[1],156);
  assert.deepEqual(info[2],[]);
  assert.deepEqual(p.errors, []);
  console.log('✓ 專注小島在手機切換寬度時重算像素與高度，沒有溢出或重複觸發排版');
});
