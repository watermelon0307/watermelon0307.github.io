// 參考板（手機）：工具自動退開、手指取色、量比例、姿勢練習
// 時間上限放寬：瀏覽器要跟別的測試排隊，真正跑只要十幾秒
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash);
/** 直接放幾張單色的圖上去：上半一色、下半一色 */
const seed = (page) => page.evaluate(async () => {
  const { storePicture, newBoard, addTo } = await import('/chizu/modules/board/data.mjs'), nodes = [];
  for (const [name, a, b, w, h] of [['紅', '#C0392B', '#F5B7B1', 400, 300], ['藍', '#2E5FA3', '#AEC6E8', 300, 400], ['綠', '#3C8D4F', '#BFE3C6', 400, 400]]) {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, w, h / 2); g.fillStyle = b; g.fillRect(0, h / 2, w, h / 2);
    nodes.push(await storePicture(new File([await new Promise((ok) => c.toBlob(ok))], name + '.png', { type: 'image/png' })));
  }
  const o = newBoard({ title: '測試' }); addTo(o.id, nodes); return o.id;
});
const ready = (page) => page.waitForFunction(() => window.__board?.pictures.length >= 3 && document.querySelector('.cv-image img')?.complete);
const spot = (page, i, u, v) => page.evaluate(([k, x, y]) => { const s = window.__board, n = s.pictures[k], r = s.surface.el.getBoundingClientRect(), p = s.surface.toScreen(n.x + n.w * x, n.y + n.h * y); return { x: r.left + p.x, y: r.top + p.y }; }, [i, u, v]);

test('手機：工具會退開、取色、量比例、姿勢練習', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone' }), id = await seed(page);
  await go(page, '#/board/' + id); await ready(page); await page.waitForTimeout(600);
  assert.deepEqual(await overflow(page), []);
  const quiet = () => page.evaluate(() => document.querySelector('.rb').classList.contains('is-quiet'));
  await page.touchscreen.tap(195, 730 - 90); await page.waitForTimeout(400); assert.equal(await quiet(), true, '點空白處就只剩圖');
  await page.touchscreen.tap(195, 730 - 90); await page.waitForTimeout(400); assert.equal(await quiet(), false, '再點一下回來');

  // 手指取色：放大鏡取到的是原圖的顏色
  await page.tap('.rb-tool:has-text("取色")');
  const red = await spot(page, 0, 0.5, 0.25); await page.touchscreen.tap(red.x, red.y); await page.waitForTimeout(700); await page.touchscreen.tap(red.x, red.y);
  await page.waitForSelector('.rb-tray button'); assert.deepEqual(await page.locator('.rb-tray button').allTextContents(), ['#C0392B']);
  await page.tap('.rb-done');

  // 量比例：第二條是第一條的兩倍
  await page.evaluate(() => { window.__board.panel.value = 'measure'; });
  await page.waitForSelector('.is-measure');
  const times = await page.evaluate(async () => {
    const el = document.querySelector('.rb-glass'), at = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    el.setPointerCapture = () => {};
    const line = async (x, a, b) => { at('pointerdown', x, a); await new Promise((r) => setTimeout(r, 30)); at('pointermove', x, (a + b) / 2); at('pointermove', x, b); await new Promise((r) => setTimeout(r, 60)); at('pointerup', x, b); await new Promise((r) => setTimeout(r, 60)); };
    await line(80, 200, 300); await line(220, 200, 400);
    return [...document.querySelectorAll('.rb-rules text')].map((t) => t.textContent);
  });
  assert.deepEqual(times, ['1', '2 倍']);
  await page.tap('.rb-done:has-text("完成")');

  // 姿勢練習：到時間自己換，畫完可以記進時間紀錄
  await page.evaluate(() => import('/chizu/core/settings.mjs').then((m) => m.settings.set('board.practice', { secs: 0, own: 1, many: 3, shuffle: true, gray: true, mirror: true })));
  await page.tap('.rb-tool:has-text("播放")'); await page.tap('text=姿勢練習');
  await page.tap('.rb-setup .is-primary');
  await page.waitForSelector('.rb-time'); await page.waitForSelector('h2:has-text("畫了 3 張")', { timeout: 240000 });
  await page.tap('.cz-btn:has-text("記進時間紀錄")');
  assert.equal(await page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.all('session').filter((o) => o.title === '姿勢練習').length)), 1);
  await page.tap('.cz-btn:has-text("回到板子")'); await page.waitForSelector('.rb-play', { state: 'detached' });
  assert.deepEqual(page.errors, []);
}));
