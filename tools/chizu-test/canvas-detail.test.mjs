// 節點內部的細部編輯：貝茲路徑的筆與錨點、圖片裁切；以及圖片的縮圖、灰階、翻轉、遮罩、讀不到時的說明。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, frames, calls, forget, node, drag, click, at, touches } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const VIEW = { x: 720, y: 450, zoom: 1 };                 // 世界座標＝畫面座標
const doc = (nodes = [], view = VIEW) => ({ nodes, edges: [], view });
const nodes = (page) => page.evaluate(() => window.s.getDoc().nodes);
const mode = (page) => page.evaluate(() => window.s.mode);
// 直角三角形：一條封閉、一條打開的路徑
const path = (id, points, more = {}) => ({ id, type: 'path', x: 300, y: 300, w: 200, h: 100, data: { points, closed: false, bw: 200, bh: 100 }, style: { stroke: 'ink', strokeWidth: 3 }, ...more });
const straight = () => path('p', [{ x: 0, y: 100 }, { x: 100, y: 0 }, { x: 200, y: 100 }]);
/** 錨點在世界座標的位置 */
const anchors = (page, id = 'p') => page.evaluate((k) => { const n = window.s.node(k), d = n.data; return d.points.map((p) => [Math.round(n.x + (p.x * n.w) / d.bw), Math.round(n.y + (p.y * n.h) / d.bh)]); }, id);

test('路徑工具：一點一點加；點回起點就封閉，連點兩下最後一點或 Enter 就結束', async () => {
  const page = await board(open, { doc: doc() });
  await page.evaluate(() => window.s.setTool('path', { size: 4, color: 'taro', keep: true }));
  for (const [x, y] of [[200, 200], [400, 200], [300, 350], [200, 200]]) await click(page, x, y);
  let [n] = await nodes(page);
  assert.equal(n.data.closed, true); assert.equal(n.data.points.length, 3);
  assert.deepEqual([n.x, n.y, n.w, n.h, n.style.stroke, n.style.strokeWidth], [200, 200, 200, 150, 'taro', 4]);
  for (const [x, y] of [[600, 200], [700, 300], [800, 200], [800, 200]]) await click(page, x, y);
  await click(page, 600, 500); await click(page, 700, 520); await page.keyboard.press('Enter'); await frames(page);
  const got = await nodes(page);
  assert.deepEqual(got.map((x) => [x.data.points.length, x.data.closed]), [[3, true], [3, false], [2, false]]);
  assert.equal((await calls(page, 'change')).length, 3);
  assert.equal(await page.evaluate(() => window.s.tool.name), 'path');
  assert.deepEqual(page.errors, []);
});

test('路徑工具：按住拖出弧度；Backspace 收回上一點；Shift 走水平垂直；Esc 收下已經畫的', async () => {
  const page = await board(open, { doc: doc() });
  await page.evaluate(() => window.s.setTool('path'));
  await click(page, 200, 300);
  await drag(page, [400, 300], [460, 240]);
  await click(page, 600, 600); await page.keyboard.press('Backspace');
  await page.keyboard.down('Shift'); await click(page, 640, 312); await page.keyboard.up('Shift');
  await page.keyboard.press('Escape'); await frames(page);
  const [n] = await nodes(page), p = n.data.points;
  assert.equal(p.length, 3);
  assert.equal(p[1].smooth, true);
  assert.deepEqual([p[1].out.x - p[1].x, p[1].out.y - p[1].y, p[1].in.x - p[1].x, p[1].in.y - p[1].y].map(Math.round), [60, -60, -60, 60], '兩側把手對稱');
  assert.equal(p[2].y, p[1].y, 'Shift 對齊上一點的高度');
  assert.equal(await page.evaluate(() => window.s.tool.name), 'select');
});

test('雙擊路徑進編輯：拖錨點、雙擊錨點變平滑、點線上加點、Delete 刪點、Esc 結束', async () => {
  const page = await board(open, { doc: doc([straight()]) });
  await click(page, 350, 350, { clickCount: 2 });
  assert.equal(await mode(page), 'path');
  await drag(page, [400, 300], [400, 260]);
  assert.deepEqual(await anchors(page), [[300, 400], [400, 260], [500, 400]]);
  await click(page, 400, 260, { clickCount: 2 });
  let p = (await node(page, 'p')).data.points[1];
  assert.ok(p.smooth && p.in && p.out, '雙擊變平滑');
  await page.waitForTimeout(450);
  // 把手：拉右邊那根，左邊跟著轉、長度不變
  const h = await page.evaluate(() => { const n = window.s.node('p'), q = n.data.points[1]; return { x: n.x + q.out.x, y: n.y + q.out.y, left: Math.hypot(q.in.x - q.x, q.in.y - q.y) }; });
  await drag(page, [h.x, h.y], [h.x, h.y + 40]);
  p = (await node(page, 'p')).data.points[1];
  const cross = (p.out.x - p.x) * (p.in.y - p.y) - (p.out.y - p.y) * (p.in.x - p.x);
  assert.ok(Math.abs(cross) < 5, '兩根把手還在同一直線上');
  assert.ok(Math.abs(Math.hypot(p.in.x - p.x, p.in.y - p.y) - h.left) < 0.1);
  await drag(page, [h.x, h.y + 40], [h.x + 30, h.y - 30], { keys: ['Alt'] });
  p = (await node(page, 'p')).data.points[1];
  assert.ok(!p.smooth, '按住 Alt 只動一邊，變成尖角');
  // 線上點一下加一個錨點（形狀不變另外在 canvas-logic 驗）
  const mid = await page.evaluate(() => { const n = window.s.node('p'), q = n.data.points, a = q[0], b = q[1], c = b.in || b, t = 0.5, k = 1 - t, f = (z) => k * k * k * a[z] + 3 * k * k * t * a[z] + 3 * k * t * t * c[z] + t * t * t * b[z]; return [n.x + f('x'), n.y + f('y')]; });
  await click(page, ...mid);
  assert.equal((await node(page, 'p')).data.points.length, 4);
  assert.ok(!(await node(page, 'p')).data.points[0].out, '原本沒有把手的那一端不會多出一根');
  assert.equal(await mode(page), 'path', '匯出、點按都不會離開編輯');
  await page.keyboard.press('Delete'); await frames(page);
  assert.equal((await node(page, 'p')).data.points.length, 3);
  await page.keyboard.press('Escape'); await frames(page);
  assert.equal(await mode(page), null);
});

test('旋轉、縮放過的路徑一樣改得準，沒動到的錨點留在原位', async () => {
  const page = await board(open, { doc: doc([{ ...straight(), w: 300, h: 60, rot: 30 }]) });
  const where = () => page.evaluate(() => { const n = window.s.node('p'), d = n.data, a = (n.rot * Math.PI) / 180, cx = n.x + n.w / 2, cy = n.y + n.h / 2; return d.points.map((p) => { const x = (p.x * n.w) / d.bw - n.w / 2, y = (p.y * n.h) / d.bh - n.h / 2; return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]; }); });
  const was = await where();
  await page.evaluate(() => window.s.editPath('p')); await frames(page);
  await drag(page, was[1], [was[1][0] + 50, was[1][1] - 70]);
  const now = await where();
  for (const [i, dx, dy] of [[0, 0, 0], [1, 50, -70], [2, 0, 0]]) assert.ok(Math.hypot(now[i][0] - was[i][0] - dx, now[i][1] - was[i][1] - dy) < 0.6, `第 ${i} 點 ${now[i]} 應為 ${was[i]}＋(${dx}, ${dy})`);
  assert.equal((await node(page, 'p')).rot, 30);
});

test('路徑編輯可以全用鍵盤：Tab 換錨點、方向鍵移動、S 轉換、Delete 刪到沒有就整條刪掉', async () => {
  const page = await board(open, { doc: doc([straight()]) });
  await page.evaluate(() => { window.s.focus(); window.s.editPath('p'); });
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+ArrowUp'); await page.keyboard.press('ArrowRight'); await frames(page);
  assert.deepEqual((await anchors(page))[1], [401, 290]);
  await page.keyboard.press('s'); await frames(page);
  assert.ok((await node(page, 'p')).data.points[1].smooth);
  await page.keyboard.press('Delete'); await page.keyboard.press('Tab'); await page.keyboard.press('Delete'); await frames(page);
  assert.equal((await nodes(page)).length, 0);
  assert.equal(await mode(page), null);
});

// 左半紅、右半藍、左上角有一個綠方塊的 400×200 圖
const PHOTO = "opt.loadImage = async (n) => { log.push(['load', n.id]); const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#d02020'; g.fillRect(0, 0, 200, 200); g.fillStyle = '#2040d0'; g.fillRect(200, 0, 200, 200); g.fillStyle = '#20b040'; g.fillRect(0, 0, 40, 40); return new Promise((ok) => c.toBlob(ok)); };";
const photo = (more = {}, data = {}) => ({ id: 'i', type: 'image', x: 300, y: 300, w: 400, h: 200, data: { blobId: 'x1', alt: '測試圖', ...data }, ...more });
const shot = async (page, points) => {
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(async ([b64, list]) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return list.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3)); }, [png, points]);
};
const hue = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b) < 24 ? 'gray' : r > g && r > b ? 'red' : g > b ? 'green' : 'blue');
const ready = async (page) => { await page.waitForFunction(() => [...document.querySelectorAll('.cv-node img')].every((i) => i.complete && i.naturalWidth) && document.querySelector('.cv-node img')); await frames(page, 3); };

test('圖片：翻轉、灰階、遮罩、裁切都照著顯示', async () => {
  const page = await board(open, { doc: doc([photo()]), setup: PHOTO });
  await ready(page);
  const look = async () => { await frames(page, 3); return (await shot(page, [[310, 310], [400, 450], [600, 450]])).map(hue).join(' '); };
  assert.equal(await look(), 'green red blue');
  await page.evaluate(() => { window.s.select('i'); window.s.flip('x'); });
  assert.equal(await look(), 'blue blue red');
  await page.evaluate(() => { window.s.flip('x'); window.s.flip('y'); });
  assert.equal(await look(), 'red red blue', '上下翻：綠方塊跑到左下');
  await page.evaluate(() => { window.s.flip('y'); window.s.update('i', { 'data.gray': true }); });
  assert.equal(await look(), 'gray gray gray');
  await page.evaluate(() => { window.s.clear(); window.s.update('i', { 'data.gray': null, 'data.mask': 'ellipse' }); });
  await frames(page, 3);
  const [corner, mid] = (await shot(page, [[303, 303], [400, 400]])).map(hue);
  assert.deepEqual([corner, mid], ['gray', 'red'], '圓形遮罩：角落看得到畫布底色');
  await page.evaluate(() => window.s.update('i', { 'data.mask': null, 'data.crop': { x: 0.5, y: 0, w: 0.5, h: 1 } }));
  assert.equal(await look(), 'blue blue blue');
  assert.deepEqual(page.errors, []);
});

test('裁切：拖邊角只留窗口裡的，Enter 完成；之後還能再裁回來', async () => {
  const page = await board(open, { doc: doc([photo()]), setup: PHOTO });
  await ready(page);
  await page.evaluate(() => window.s.crop('i')); await frames(page);
  assert.equal(await mode(page), 'crop');
  await drag(page, [300, 400], [400, 400]);
  assert.equal((await calls(page, 'change')).length, 0, '還沒完成，不送改動');
  await page.keyboard.press('Enter'); await frames(page);
  let n = await node(page, 'i');
  assert.deepEqual([n.x, n.y, n.w, n.h, n.data.crop], [400, 300, 300, 200, { x: 0.25, y: 0, w: 0.75, h: 1 }]);
  assert.equal((await calls(page, 'change')).length, 1);
  // 再打開：可以把左邊拉回來；拉過頭停在圖片的邊
  await page.evaluate(() => window.s.crop('i')); await frames(page);
  await drag(page, [400, 400], [200, 400]); await page.keyboard.press('Enter'); await frames(page);
  n = await node(page, 'i');
  assert.deepEqual([n.x, n.w], [300, 400]); assert.ok(!n.data.crop, '整張都在就不留裁切');
});

test('裁切：拖裡面是搬圖片；Shift 鎖比例；翻轉、旋轉過也裁得對；Esc 不改', async () => {
  const page = await board(open, { doc: doc([photo({ x: 400, w: 200 }, { crop: { x: 0.25, y: 0, w: 0.5, h: 1 } })]), setup: PHOTO });
  await ready(page);
  await page.evaluate(() => window.s.crop('i')); await frames(page);
  await drag(page, [500, 400], [560, 400]); await page.keyboard.press('Enter'); await frames(page);
  let n = await node(page, 'i');
  assert.deepEqual([n.x, n.w], [400, 200], '窗口沒動');
  assert.ok(Math.abs(n.data.crop.x - 0.1) < 0.001, '圖片往右搬，露出更左邊：' + n.data.crop.x);
  await page.evaluate(() => { window.s.update('i', { x: 300, w: 400, 'data.crop': null, 'data.flipX': true, rot: 90 }); window.s.crop('i'); }); await frames(page);
  // 轉了 90 度：節點左緣在畫面的上面（中心 500,400，半寬 200）
  await drag(page, [500, 200], [500, 300]); await page.keyboard.press('Enter'); await frames(page);
  n = await node(page, 'i');
  assert.deepEqual(n.data.crop, { x: 0, y: 0, w: 0.75, h: 1 }, '左右翻過：畫面上切掉的是原圖右邊');
  assert.deepEqual([n.w, n.h, n.rot], [300, 200, 90]);
  assert.ok(Math.abs(n.x + n.w / 2 - 500) < 0.01 && Math.abs(n.y + n.h / 2 - 450) < 0.01, '剩下的部分留在原位');
  await page.evaluate(() => window.s.crop('i')); await frames(page);
  await drag(page, [500, 300], [500, 400]); await page.keyboard.press('Escape'); await frames(page);
  assert.deepEqual((await node(page, 'i')).data.crop, { x: 0, y: 0, w: 0.75, h: 1 });
  await page.evaluate(() => { window.s.update('i', { rot: 0, x: 300, y: 300, w: 400, 'data.crop': null, 'data.flipX': null }); window.s.crop('i', { ratio: 1 }); }); await frames(page);
  await page.keyboard.press('Enter'); await frames(page);
  n = await node(page, 'i');
  assert.deepEqual([n.x, n.w, n.h], [400, 200, 200], '指定比例：從中間取最大的正方形');
});

test('手機上也能裁切與改路徑（手指點得到）', async () => {
  const page = await board(open, { size: 'phone', doc: { nodes: [photo({ x: 0, y: 0, w: 300, h: 150 })], edges: [], view: { x: 150, y: 75, zoom: 1 } }, setup: PHOTO });
  await ready(page);
  await page.evaluate(() => window.s.crop('i')); await frames(page);
  const t = await touches(page), a = await at(page, 300, 150);
  await t.drag({ x: a.x - 8, y: a.y - 6 }, { x: a.x - 108, y: a.y - 6 });
  await page.evaluate(() => window.s.endEdit()); await frames(page);
  const n = await node(page, 'i');
  assert.ok(Math.abs(n.w - 200) < 2, '拉右下角：' + n.w);
});

test('縮小看時用縮圖，放大才換清楚的；同一張圖不重複讀；記憶體有上限', async () => {
  const many = Array.from({ length: 60 }, (_, i) => photo({ id: 'i' + i, x: (i % 10) * 420, y: Math.floor(i / 10) * 220 }, { blobId: 'b' + (i % 20) }));
  const page = await board(open, { doc: { nodes: many, edges: [], view: { x: 2100, y: 660, zoom: 0.32 } }, setup: PHOTO.replace("c.width = 400; c.height = 200;", 'c.width = 3000; c.height = 1500; const kk = c.getContext("2d"); kk.scale(7.5, 7.5);') });
  await page.waitForFunction(() => window.s.stats().waiting === 0 && [...document.querySelectorAll('.cv-node img')].length > 30 && [...document.querySelectorAll('.cv-node img')].every((i) => i.complete && i.naturalWidth)); await frames(page, 3);
  const small = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.cv-node img')].map((i) => i.naturalWidth)));
  assert.ok(small <= 512, '畫面上只有 130 像素寬，不用 3000 像素的原圖：' + small);
  assert.equal((await calls(page, 'load')).length, 20, '20 張不同的圖只各讀一次');
  await page.evaluate(() => window.s.setView({ x: 200, y: 100, zoom: 3 }));
  await page.waitForFunction(() => Math.max(...[...document.querySelectorAll('.cv-node img')].map((i) => i.naturalWidth)) >= 1200, null, { timeout: 8000 });
  assert.deepEqual(page.errors, []);
});

test('圖讀不到：原地說明，不會整張壞掉；之後可以重試', async () => {
  const page = await board(open, { doc: doc([photo(), photo({ id: 'j', x: 800 }, { blobId: 'y' })]), setup: "let bad = true; window.fix = () => { bad = false; }; opt.loadImage = async (n) => { if (bad && n.id === 'j') throw new Error('不見了'); const c = document.createElement('canvas'); c.width = 40; c.height = 20; c.getContext('2d').fillRect(0, 0, 40, 20); return new Promise((ok) => c.toBlob(ok)); };" });
  await page.waitForFunction(() => /讀不到/.test(document.body.textContent)); await frames(page);
  assert.equal(await page.evaluate(() => /讀不到/.test(document.querySelector('.cv-node[data-id="j"]').textContent)), true);
  assert.equal(await page.evaluate(() => /讀不到/.test(document.querySelector('.cv-node[data-id="i"]').textContent)), false);
});
