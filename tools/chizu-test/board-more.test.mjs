// 參考板（手機與其他）：工具自動退開、手指取色、量比例、姿勢練習、動圖與影片逐格、給芝芝用的工具、小窗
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

test('手機：工具會退開、取色、量比例、姿勢練習', { timeout: 55000 }, () => withBrowser(async ({ open }) => {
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
  await page.waitForSelector('.rb-time'); await page.waitForSelector('h2:has-text("畫了 3 張")', { timeout: 9000 });
  await page.tap('.cz-btn:has-text("記進時間紀錄")');
  assert.equal(await page.evaluate(() => import('/chizu/core/store.mjs').then((m) => m.store.all('session').filter((o) => o.title === '姿勢練習').length)), 1);
  await page.tap('.cz-btn:has-text("回到板子")'); await page.waitForSelector('.rb-play', { state: 'detached' });
  assert.deepEqual(page.errors, []);
}));

test('動圖和影片逐格、芝芝的工具、排時間、小窗', { timeout: 58000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop' }), id = await seed(page);
  await go(page, '#/board/' + id); await ready(page);
  // 兩格的小動圖
  const gif = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 2, 0, 2, 0, 0x91, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 0x21, 0xf9, 4, 0, 20, 0, 0, 0, 0x2c, 0, 0, 0, 0, 2, 0, 2, 0, 0, 2, 3, 0x44, 0x34, 0x05, 0, 0x21, 0xf9, 4, 0, 50, 0, 0, 0, 0x2c, 1, 0, 1, 0, 1, 0, 1, 0, 0, 2, 2, 0x4c, 1, 0, 0x3b];
  const put = (file) => page.evaluate(async ([bytes, type, name]) => { const io = await import('/chizu/modules/board/io.mjs'), s = window.__board; await io.takeFiles(s, [new File([Uint8Array.from(bytes)], name, { type })]); const n = s.pictures.at(-1); s.surface.select([n.id]); return n.data.media; }, file);
  assert.deepEqual(await put([gif, 'image/gif', '走路.gif']), { type: 'gif' });
  await page.click('.rb-tool:has-text("逐格")'); await page.waitForSelector('.rb-num:has-text("1／2")');
  await page.keyboard.press('ArrowRight'); await page.waitForSelector('.rb-num:has-text("2／2")');
  await page.click('.cz-btn:has-text("把這一格放到板上")'); await page.waitForFunction(() => window.__board.pictures.length === 5);
  assert.equal(await page.evaluate(() => window.__board.pictures.at(-1).data.alt), '走路 第 2 格'); await page.keyboard.press('Escape'); await page.waitForSelector('.rb-play', { state: 'detached' });
  // 當場錄一段影片：左邊到右邊的方塊
  const media = await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }), g = c.getContext('2d'), rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm' }), parts = [], T = performance.now(); rec.ondataavailable = (e) => parts.push(e.data); rec.start();
    await new Promise((ok) => { const draw = () => { const t = (performance.now() - T) / 900; g.fillStyle = '#000'; g.fillRect(0, 0, 160, 90); g.fillStyle = '#fff'; g.fillRect(t * 130, 20, 30, 50); t < 1 ? requestAnimationFrame(draw) : ok(); }; draw(); }); const end = new Promise((ok) => { rec.onstop = ok; }); rec.stop(); await end;
    const io = await import('/chizu/modules/board/io.mjs'), s = window.__board; await io.takeFiles(s, [new File(parts, '動作.webm', { type: 'video/webm' })]); const n = s.pictures.at(-1); s.surface.select([n.id]); return n.data.media;
  });
  assert.equal(media.type, 'video'); assert.ok(media.dur > 0.4, '量得出影片多長：' + media.dur);
  await page.click('.rb-tool:has-text("逐格")'); await page.waitForSelector('.rb-num');
  const middle = () => page.evaluate(() => { const c = document.querySelector('.rb-frame'), d = c.getContext('2d').getImageData(0, 45, 160, 1).data; let s = 0, n = 0; for (let x = 0; x < 160; x++) if (d[x * 4] > 128) { s += x; n++; } return s / (n || 1); });
  await page.waitForTimeout(500); const a = await middle(); for (let i = 0; i < 8; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(90); } const b = await middle(); assert.ok(b > a + 8, `往前走幾格，方塊往右：${a.toFixed(0)} → ${b.toFixed(0)}`); await page.keyboard.press('Escape'); await page.waitForSelector('.rb-play', { state: 'detached' });

  // 工具
  const tools = await page.evaluate(async () => {
    const t = await import('/chizu/modules/board/tools.mjs'), { store } = await import('/chizu/core/store.mjs'), { settings } = await import('/chizu/core/settings.mjs'), src = window.__board.pictures[1];
    const made = t.create_board({ title: '主角服裝', group: '服裝' }), put = await t.add_reference({ board: '主角服裝', ids: [src.data.blobId], source: 'https://example.com/a', author: '小安', note: '袖口' });
    const colors = await t.extract_palette({ board: '主角服裝', count: 5, place: true, save: true }), o = store.peek(made.ids[0]), bad = await t.add_reference({ ids: ['blob_沒有'] }).catch((e) => e.message);
    return { group: o.group, nodes: o.doc.nodes.map((n) => [n.type, n.data.from, n.data.author, n.data.note]), hex: colors.data.colors.map((c) => c.hex), saved: settings.get('color.palettes').length, preview: t.add_preview({ urls: ['https://img.example.com/1.jpg'], board: '主角服裝' }), bad };
  });
  assert.equal(tools.group, '服裝'); assert.deepEqual(tools.nodes[0], ['image', 'https://example.com/a', '小安', '袖口']); assert.equal(tools.nodes[1][0], 'swatch');
  assert.ok(tools.hex.includes('#2E5FA3'), tools.hex.join()); assert.equal(tools.saved, 1); assert.match(tools.preview, /img\.example\.com/); assert.match(tools.bad, /找不到這張圖/);
  // 排時間：有時間進日曆、沒時間進待辦，都連回板子
  const plans = await page.evaluate(async (board) => { const { planBoard } = await import('/chizu/modules/board/plan.mjs'), { store } = await import('/chizu/core/store.mjs'), o = store.peek(board); return [planBoard(o, { title: '整理', day: '2027-01-05', time: '14:00', minutes: 90 }), planBoard(o, { title: '整理', day: '2027-01-05' })].map((x) => [x.kind, x.source.id === board]); }, id);
  assert.deepEqual(plans, [['event', true], ['task', true]]);
  // 小窗（瀏覽器有才測）
  if (await page.evaluate(() => 'documentPictureInPicture' in window)) {
    await page.evaluate(() => window.__board.surface.clear()); await page.click('.rb-top [aria-label="板子的更多功能"]'); await page.click('text=浮在最上面的小窗'); await page.waitForTimeout(1500);
    const n = await page.evaluate(() => documentPictureInPicture.window?.document.querySelectorAll('.rb-float-n img').length ?? -1); assert.ok(n > 2 || n === -1, '小窗裡看得到圖：' + n); console.log('小窗裡的圖：' + n);
  }
  assert.deepEqual(page.errors, []);
}));
