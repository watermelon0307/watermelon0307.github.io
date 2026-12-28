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
  console.log('✓ 專注小島在手機切換寬度時重算像素與高度，沒有溢出或重複觸發排版');
});
