// 參考板（桌面）：放圖、貼上、拖進來、調整、裁切、排緊、分類、取色、匯出匯入
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const go = (page, hash) => page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), hash);
/** 在頁面裡畫一張圖，回傳可以交給選檔視窗的檔案 */
const picture = async (page, name, w, h, colors) => ({ name, mimeType: 'image/png', buffer: Buffer.from(await page.evaluate(([W, H, list]) => { const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'); list.forEach((f, i) => { g.fillStyle = f; g.fillRect(0, (H / list.length) * i, W, H / list.length + 1); }); return c.toDataURL('image/png').split(',')[1]; }, [w, h, colors]), 'base64') });
const doc = (page) => page.evaluate(() => { const s = window.__board; s.flush(); return JSON.parse(JSON.stringify(s.obj?.doc || { nodes: [] })); });
const count = (page, n) => page.waitForFunction((k) => window.__board?.pictures.length === k, n);
const overlapping = (list) => list.some((a, i) => list.some((b, k) => k > i && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1));

test('桌面：從空的板子到排好、分類、取色、存檔', { timeout: 240000 }, () => withBrowser(async ({ open, url }) => {
  const page = await open({ size: 'desktop' });
  await go(page, '#/board/new');
  await page.waitForSelector('.rb-first');
  assert.equal(await page.evaluate(() => window.__board.obj), null, '還沒放東西就不留空板子');

  // 選檔
  const files = [await picture(page, '夕陽.png', 900, 600, ['#d9583c', '#f2a35e']), await picture(page, '海.png', 600, 900, ['#2d6fb3', '#1c3f73']), await picture(page, '草地.png', 800, 800, ['#4f9a48', '#8cc46a']), await picture(page, '夜.png', 700, 500, ['#15161c', '#23252e'])];
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.rb-first .is-primary')]);
  await chooser.setFiles(files);
  await count(page, 4);
  await page.waitForFunction(() => /#\/board\/board_/.test(location.hash));
  const first = (await doc(page)).nodes[0];
  assert.deepEqual([first.data.nw, first.data.nh, first.data.alt], [900, 600, '夕陽']);
  assert.equal(await page.evaluate((id) => import('/chizu/core/blobs.mjs').then((m) => m.blobs.blob(id)).then((b) => b.size), first.data.blobId), files[0].buffer.length, '存的是原檔');

  // 貼上、從網頁拖進來、拿不到的網址
  await page.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 300, height: 200 }); c.getContext('2d').fillRect(0, 0, 300, 200); const b = await new Promise((ok) => c.toBlob(ok)), dt = new DataTransfer(); dt.items.add(new File([b], 'image.png', { type: 'image/png' })); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  await count(page, 5);
  const drop = (html) => page.evaluate((h) => { const dt = new DataTransfer(), el = window.__board.surface.el, r = el.getBoundingClientRect(), at = { clientX: r.left + 200, clientY: r.top + 200, dataTransfer: dt, bubbles: true, cancelable: true }; dt.setData('text/html', h); for (const k of ['dragenter', 'dragover', 'drop']) el.dispatchEvent(new DragEvent(k, at)); }, html);
  await drop(`<a href="https://example.com/art/1"><img src="${url}/chizu/icons/icon-192.png" alt="芝芝的圖示"></a>`);
  await count(page, 6);
  assert.equal((await doc(page)).nodes.find((n) => n.data.alt === '芝芝的圖示').data.from, 'https://example.com/art/1', '記得從哪個網頁來');
  await drop('<img src="http://127.0.0.1:9/no.png">');
  await page.waitForSelector('text=複製圖片');

  // 調整：拉一次滑桿只算一步
  await page.evaluate(() => { const s = window.__board; s.surface.select([s.pictures[0].id]); });
  await page.click('.rb-tool:has-text("調整")');
  const slide = page.locator('.rb-knob input[aria-label="亮度"]'), box = await slide.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 5 }); await page.mouse.up();
  assert.ok((await doc(page)).nodes[0].data.adj.light > 15);
  await page.click('.rb-top [aria-label="復原"]');
  assert.equal((await doc(page)).nodes[0].data.adj ?? null, null, '按一次就回到原本');
  await page.click('.rb-panel [aria-label="色階簡化"] button:has-text("3")');
  await page.waitForFunction(() => /rb-steps-3/.test(getComputedStyle(document.querySelector('.cv-image-clip')).filter));
  await page.click('.rb-panel [aria-label="關閉"]');

  // 翻轉、裁切成方的
  await page.click('.rb-tool:has-text("翻轉")');
  await page.click('.rb-tool:has-text("裁切")');
  await page.click('.rb-pick button:has-text("1:1")');
  await page.click('.rb-done:has-text("完成")');
  const cut = (await doc(page)).nodes[0];
  assert.equal(cut.data.flipX, true); assert.ok(Math.abs(cut.w / cut.h - 1) < 0.01 && cut.data.crop.w < 0.7, '裁成方的');

  // 取色、色卡、色票
  await page.evaluate(() => { const s = window.__board; s.surface.select([s.pictures[1].id]); });
  await page.click('.rb-tool:has-text("顏色")');
  await page.waitForSelector('.rb-hexes li');
  const hexes = await page.locator('.rb-hexes b').allTextContents();
  assert.ok(hexes.includes('#2D6FB3') && hexes.includes('#1C3F73'), hexes.join());
  await page.click('.cz-btn:has-text("存成色票")');
  await page.click('.cz-btn:has-text("做成色卡")');
  assert.deepEqual((await doc(page)).nodes.at(-1).data.colors, hexes);
  assert.equal(await page.evaluate(() => import('/chizu/core/settings.mjs').then((m) => m.settings.get('color.palettes').length)), 1);

  // 排緊、分類（先看，不要就完全沒變）
  await page.evaluate(() => window.__board.surface.clear());
  await page.click('.rb-tool:has-text("排緊")');
  await page.click('.rb-arr button:has-text("一樣寬")');
  await page.keyboard.press('Escape');
  const packed = await doc(page), only = (d) => d.nodes.filter((n) => n.type === 'image');
  assert.equal(overlapping(packed.nodes), false, '圖和色卡都不疊在一起'); assert.equal(new Set(only(packed).map((n) => Math.round(n.w))).size, 1);
  const tidy = async (answer) => { await page.click('.rb-tool:has-text("排緊")'); await page.click('.rb-arr button:has-text("主色")'); await page.waitForSelector('.rb-done:has-text("就這樣")'); await page.click(`.rb-done:has-text("${answer}")`); await page.waitForTimeout(500); };
  await tidy('不要');
  assert.deepEqual((await doc(page)).nodes, packed.nodes, '說不要就完全回到原本');
  await tidy('就這樣');
  const sorted = await doc(page), frames = sorted.nodes.filter((n) => n.type === 'frame');
  assert.ok(frames.length >= 3 && only(sorted).every((n) => frames.some((f) => f.id === n.parentId)), frames.map((f) => f.data.title).join());

  // 匯出、專案檔往返
  const save = async (fn) => { const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate((f) => import('/chizu/modules/board/out.mjs').then((m) => m[f](window.__board)), fn)]); const chunks = []; for await (const c of await d.createReadStream()) chunks.push(c); return { name: d.suggestedFilename(), bytes: Buffer.concat(chunks) }; };
  const png = await save('savePNG'), pdf = await save('savePDF'), project = await save('saveProject');
  assert.ok(/\.png$/.test(png.name) && png.bytes.length > 5000); assert.equal(pdf.bytes.subarray(0, 5).toString(), '%PDF-'); assert.ok(/\.chizuref$/.test(project.name));
  const back = await page.evaluate(async (b64) => { const { readProject } = await import('/chizu/modules/board/out.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), o = await readProject(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); return { nodes: o.doc.nodes, size: (await blobs.blob(o.doc.nodes.find((n) => n.data.alt === '夕陽').data.blobId)).size, same: o.id === window.__board.obj.id }; }, project.bytes.toString('base64'));
  assert.equal(back.same, false); assert.equal(back.size, files[0].buffer.length, '原圖一個位元組都沒少');
  assert.deepEqual(back.nodes.map((n) => [n.id, n.x, n.y, n.w]), sorted.nodes.map((n) => [n.id, n.x, n.y, n.w]));

  // 所有板子
  await go(page, '#/board/all');
  await page.waitForFunction(() => document.querySelectorAll('.rb-tile').length === 2);
  assert.deepEqual(page.errors.filter((e) => !/127\.0\.0\.1:9|ERR_|Failed to load/.test(e)), []);
}));
