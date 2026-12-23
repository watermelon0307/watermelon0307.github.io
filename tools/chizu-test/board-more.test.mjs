// 參考板（桌面其他）：動圖與影片逐格、給芝芝用的工具、小窗、快捷鍵、畫記、閒著收起來
// 時間上限放寬：瀏覽器要跟別的測試排隊，真正跑只要十幾秒
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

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

test('動圖和影片逐格、芝芝的工具、排時間、小窗', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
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

test('桌面：按完按鈕快捷鍵還接得上、畫記可以擦可以復原、閒著會收起來、沒有模型時說清楚', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop' }), id = await seed(page), get = (f) => page.evaluate(f);
  await go(page, '#/board/' + id); await ready(page); await page.waitForTimeout(500);
  await page.click('.rb-tool:has-text("黑白")'); assert.equal(await get(() => window.__board.obj.gray), true);
  await page.keyboard.press('g'); assert.equal(await get(() => window.__board.obj.gray), false, '焦點有回到板子上');
  await get(() => window.__board.surface.select([window.__board.pictures[0].id])); await page.keyboard.press('m'); assert.equal(await get(() => window.__board.pictures[0].data.flipX), true);
  await get(() => window.__board.surface.clear());

  // 畫在圖上的收進那張圖，復原一次就回去，橡皮擦擦得掉
  const marks = () => get(() => window.__board.pictures[0].data.marks?.length || 0), a = await spot(page, 0, 0.2, 0.3), b = await spot(page, 0, 0.8, 0.6);
  const draw = async (from, to) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 10, from.y + ((to.y - from.y) * i) / 10); await page.mouse.up(); await page.waitForTimeout(200); };
  await page.click('.rb-tool:has-text("畫記")'); await draw(a, b); assert.equal(await marks(), 1);
  await page.keyboard.press('Control+z'); assert.equal(await marks(), 0); await page.keyboard.press('Control+Shift+z'); assert.equal(await marks(), 1);
  await page.click('.rb-tool:has-text("箭頭")'); await draw(await spot(page, 0, 0.2, 0.9), await spot(page, 0, 0.7, 0.8)); assert.equal(await marks(), 2);
  assert.equal(await get(() => window.__board.surface.getDoc().nodes.length + window.__board.surface.getDoc().edges.length), 3, '記號在圖裡面，板子上沒有多東西');
  await page.click('.rb-tool:has-text("擦掉")'); await draw(await spot(page, 0, 0.5, 0.2), await spot(page, 0, 0.5, 0.7)); assert.equal(await marks(), 1, '只擦碰到的那一筆');
  await page.click('.rb-done');

  // 移動圖，寫在上面的字跟著走
  const moved = await get(async () => { const s = window.__board, n = s.pictures[1]; s.surface.add({ type: 'text', x: n.x + 20, y: n.y + 20, data: { text: '袖口', autoW: true }, style: { fontSize: 20 } }); await new Promise((r) => setTimeout(r, 200)); const t = () => s.surface.getDoc().nodes.find((x) => x.type === 'text'), was = t().x; s.surface.update(n.id, { x: n.x + 100 }); await new Promise((r) => setTimeout(r, 200)); return t().x - was; });
  assert.equal(moved, 100);
  await get(() => window.__board.surface.clear());

  // 看內容要有會看圖的模型：沒有就說怎麼辦，板子不動
  const was = JSON.stringify(await get(() => window.__board.surface.getDoc())); await page.click('.rb-tool:has-text("排緊")'); await page.click('.rb-arr button:has-text("內容")'); await page.waitForSelector('.cz-toast, [role=dialog], .cz-sheet', { timeout: 240000 });
  console.log('沒有模型時說：' + (await page.locator('.cz-toast, [role=dialog], .cz-sheet').last().textContent()).slice(0, 80)); await page.waitForTimeout(300); assert.equal(JSON.stringify(await get(() => window.__board.surface.getDoc())), was);
  await page.keyboard.press('Escape');

  // 閒著就只剩圖；網址帶 do=practice 直接開始練習
  await page.mouse.move(700, 420); await page.waitForFunction(() => document.querySelector('.rb').classList.contains('is-quiet'), null, { timeout: 240000 });
  await page.mouse.move(720, 430); await page.waitForFunction(() => !document.querySelector('.rb').classList.contains('is-quiet'));
  await go(page, '#/today'); await go(page, `#/board/${id}?do=practice`); await page.waitForSelector('.rb-setup'); await page.keyboard.press('Escape');
  assert.deepEqual(page.errors, []);
}));
