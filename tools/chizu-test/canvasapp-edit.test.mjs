// 畫布編輯：真的用滑鼠、鍵盤操作一輪。寫字、畫、連線、復原、重新打開、兩個視窗同步、資料卡、匯出匯入、播放、時間軸。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from './browser.mjs';

const S = (page, fn, a) => page.evaluate(`(${fn})(window.__canvas, ${JSON.stringify(a ?? null)})`);
const go = (page, h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);
const opened = async (page) => { await page.waitForSelector('.cnv-host .cv-surface, .cnv-host.cv-surface'); await page.waitForFunction(() => window.__canvas?.surface); await page.waitForTimeout(150); };
const real = (page) => page.errors.filter((e) => !/editor\/|404|Failed to load/.test(e));

test('從空白開始：寫字、形狀、手繪、連線、復原，重新整理後都還在', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/canvas' });
  await page.click('.cnv-start:has(.is-blank)'); await opened(page);
  const box = await page.locator('.cnv-host').boundingBox(), at = (x, y) => [box.x + x, box.y + y];
  await page.mouse.dblclick(...at(300, 200)); await page.keyboard.type('第一個想法'); await page.keyboard.press('Escape');
  await page.click('.cnv-main [aria-label="便利貼"]'); await page.mouse.click(...at(560, 260)); await page.waitForTimeout(120); await page.keyboard.type('買牛奶'); await page.keyboard.press('Escape');
  await page.click('.cnv-main [aria-label="形狀"]'); await page.click('.cnv-shapes [title="菱形"], .cnv-shapes button:has-text("菱形")'); await page.waitForSelector('.cnv-shapes', { state: 'detached' }); await page.mouse.move(...at(800, 180)); await page.mouse.down(); await page.mouse.move(...at(960, 300), { steps: 6 }); await page.mouse.up(); await page.keyboard.press('Escape');
  await page.click('.cnv-main [aria-label="筆"]'); await page.mouse.move(...at(300, 480)); await page.mouse.down(); for (let i = 1; i < 14; i++) await page.mouse.move(...at(300 + i * 14, 480 + Math.sin(i) * 22)); await page.mouse.up();
  await page.click('.cnv-main [aria-label="連線"]'); const ids = await S(page, (s) => Object.fromEntries(s.surface.getDoc().nodes.map((n) => [n.type, n.id]))); assert.deepEqual(Object.keys(ids).sort(), ['ink', 'shape', 'sticky', 'text']);
  await page.mouse.move(...at(560, 260)); await page.mouse.down(); await page.mouse.move(...at(880, 240), { steps: 8 }); await page.mouse.up(); await page.keyboard.press('Escape');
  const doc = await S(page, (s) => s.surface.getDoc()), sticky = doc.nodes.find((n) => n.type === 'sticky'); assert.equal(sticky.data.text, '買牛奶'); assert.equal(doc.nodes.find((n) => n.type === 'text').data.text, '第一個想法'); assert.equal(doc.edges.length, 1); assert.equal(doc.edges[0].from.node, ids.sticky); assert.equal(doc.edges[0].to.node, ids.shape);
  assert.ok(doc.nodes.every((n) => n.born > 0), '每個物件都有出現的時間');
  await page.keyboard.press('Control+z'); assert.equal(await S(page, (s) => s.surface.getDoc().edges.length), 0); await page.keyboard.press('Control+Shift+z'); assert.equal(await S(page, (s) => s.surface.getDoc().edges.length), 1);
  await page.waitForTimeout(700); await page.reload(); await opened(page); const again = await S(page, (s) => ({ n: s.surface.getDoc().nodes.length, e: s.surface.getDoc().edges.length })); assert.deepEqual(again, { n: 4, e: 1 });
  await go(page, '#/canvas'); await page.waitForSelector('.cnv-item'); assert.equal(await page.locator('.cnv-item svg g').count() > 3, true, '清單有真的縮圖'); assert.deepEqual(real(page), []);
}));

test('資料卡是同一份：在畫布上勾掉待辦就真的完成；兩個視窗開同一張會即時同步', async () => withBrowser(async ({ open, url }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/canvas' }); await page.waitForSelector('.cnv-start');
  const id = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), t = store.create('task', { title: '寄出合約', status: 'todo' }), n = store.create('note', { title: '會議重點' }), l = await import('/chizu/modules/canvas/list.mjs'); window.t = t.id; window.n = n.id; const o = l.createCanvas({ title: '一起看' }); await store.flush(); return o.id; });
  await go(page, '#/canvas/' + id); await opened(page); const two = await page.context().newPage(); two.setDefaultTimeout(15000); await two.goto(url + '/chizu/#/canvas/' + id); await opened(two);
  await page.waitForFunction(() => window.__canvas.peers.value > 0); assert.equal(await page.locator('.cnv-peers').innerText(), '2 個視窗');
  await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); window.__canvas.putRef(store.peek(window.t)); window.__canvas.linkTo([window.__canvas.surface.getDoc().nodes[0].id], window.n); });
  await page.click('.cnv-ref [role="checkbox"], .cnv-ref .cz-check'); assert.equal(await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.peek(window.t).status), 'done');
  await two.waitForSelector('.cnv-ref.is-done'); assert.equal(await page.locator('.cnv-badges button').count(), 1); assert.ok((await page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.peek(id).links || [], id)) !== null);
  // 兩邊同時改不同的東西，都要留著
  await Promise.all([S(page, (s) => { s.put({ type: 'sticky', w: 160, h: 160, data: { text: '甲' } }, { at: { x: 600, y: 0 } }); }), S(two, (s) => { s.put({ type: 'sticky', w: 160, h: 160, data: { text: '乙' } }, { at: { x: 600, y: 400 } }); })]); await page.waitForTimeout(1200);
  const texts = (p) => S(p, (s) => s.surface.getDoc().nodes.map((n) => n.data.text).filter(Boolean).sort().join('')); assert.equal(await texts(page), '乙甲'); assert.equal(await texts(two), '乙甲');
  await two.close(); assert.deepEqual(real(page), []);
}));

test('匯出的檔案打得開：PNG、SVG、PDF、專案檔；專案檔匯回來一樣，壞檔有白話訊息', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/canvas/new?start=storyboard' }); await opened(page);
  await page.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 80, height: 45 }); c.getContext('2d').fillRect(0, 0, 80, 45); const b = await new Promise((r) => c.toBlob(r)), s = window.__canvas, shot = s.surface.getDoc().nodes.find((n) => n.type === 'shot'); await s.setPicture(shot.id, new File([b], '黑.png', { type: 'image/png' })); });
  await page.click('.cnv-top [aria-label="分享、匯出"]');
  const save = async (label) => { if (label) await page.click(`.cnv-ex button:has-text("${label}")`); const [d] = await Promise.all([page.waitForEvent('download'), page.click('.cnv-ex .is-primary')]); return { name: d.suggestedFilename(), body: readFileSync(await d.path()) }; }, again = async () => { await page.waitForSelector('.cnv-ex', { state: 'detached' }); await page.click('.cnv-top [aria-label="分享、匯出"]'); };
  const png = await save(); assert.equal(png.name, '分鏡.png'); assert.equal(png.body.subarray(1, 4).toString(), 'PNG'); await again();
  const svg = await save('SVG'); assert.match(svg.body.toString().slice(0, 400), /<svg/); assert.match(svg.body.toString(), /data:image\/png/); await again();
  const pdf = await save('PDF'); assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-'); assert.match(pdf.body.toString('latin1'), /\/Count 1 /); await again();
  const json = await save('專案檔'), got = JSON.parse(json.body); assert.equal(got.app, 'chizu.canvas'); assert.equal(Object.keys(got.files).length, 1);
  const back = await page.evaluate(async (text) => { const { readFile } = await import('/chizu/modules/canvas/import.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), r = await readFile(new File([text], '分鏡.chizu.json')), shot = r.doc.nodes.find((n) => n.data.blobId), size = (await blobs.blob(shot.data.blobId))?.size, bad = await readFile(new File(['{oops'], '壞的.json')).catch((e) => e.message); return { n: r.doc.nodes.length, title: r.title, size, bad }; }, json.body.toString());
  assert.equal(back.n, got.doc.nodes.length); assert.equal(back.title, '分鏡'); assert.ok(back.size > 50); assert.match(back.bad, /壞掉|白板/); assert.deepEqual(real(page), []);
}));

test('播放外框、時間軸重播、記住的位置、圖層鎖定和找字', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/canvas/new?start=affinity' }); await opened(page); const nodes = await S(page, (s) => s.surface.getDoc().nodes.length);
  await page.click('.cnv-top [aria-label="播放"]'); await page.waitForSelector('.cnv-present'); assert.match(await page.locator('.cnv-present-b span').innerText(), /^1／4$/); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100); assert.match(await page.locator('.cnv-present-b span').innerText(), /^2／4$/); await page.keyboard.press('Escape'); await page.waitForSelector('.cnv-present', { state: 'detached' });
  await page.click('.cnv-top [aria-label="更多"]'); await page.click('text=重播畫的過程'); await page.waitForSelector('.cnv-tl'); await page.locator('.cnv-tl input[type=range]').fill('3'); await page.waitForTimeout(250); const seen = await page.locator('.cnv-tl .cv-node:visible').count(); assert.ok(seen >= 3 && seen < nodes, '只看得到前三步：' + seen); await page.click('.cnv-tl [aria-label="離開時間軸"]');
  assert.equal(await S(page, (s) => s.surface.getDoc().nodes.filter((n) => n.hidden).length), 0, '重播不會動到原本的畫布');
  await page.click('.cnv-top [aria-label="更多"]'); await page.click('text=找畫布上的字'); await page.fill('.cnv-find input', '希望'); await page.waitForTimeout(200); assert.match(await page.locator('.cnv-find .cnv-hint').innerText(), /找到 1 個/); await page.click('.cnv-side [role=tab]:has-text("位置")'); await page.click('.cnv-marks > .cz-btn'); assert.equal(await page.locator('.cnv-marks .cnv-lay').count(), 1);
  await page.click('.cnv-side [role=tab]:has-text("圖層")'); await page.locator('.cnv-lay [aria-label="鎖定"]').first().click(); assert.equal(await S(page, (s) => s.surface.getDoc().nodes.filter((n) => n.locked).length) > 0, true); assert.deepEqual(real(page), []);
}));
