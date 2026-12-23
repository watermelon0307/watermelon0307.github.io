// 匯出：尺寸與倍率、透明底、只匯出選取的、太大時自動降倍率、使用端自己的畫法、錯誤訊息、SVG 是否合格、和畫面像不像。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, frames, still } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const box = (id, x, y, more = {}) => ({ id, type: 'shape', x, y, w: 100, h: 80, data: { shape: 'rect', text: '' }, style: { fill: '#ff0000', stroke: '#ff0000' }, ...more });
const doc = (nodes, edges = []) => ({ nodes, edges, view: { x: 0, y: 0, zoom: 1 } });
/** 匯出 PNG 並讀幾個點的顏色 */
const png = (page, opts = {}, points = []) => page.evaluate(async ([o, pts]) => {
  const r = await window.s.exportPNG(o), im = new Image(); im.src = URL.createObjectURL(r.blob); await im.decode();
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  return { ...r, blob: r.blob.type, real: [im.naturalWidth, im.naturalHeight], at: pts.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]) };
}, [opts, points]);
/** 畫布現在的底色（主題換了也跟著換） */
const paper = (page) => page.evaluate(() => [...getComputedStyle(window.s.el).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number), 255]);
const svg = (page, opts = {}) => page.evaluate(async (o) => { const r = await window.s.exportSVG(o), d = new DOMParser().parseFromString(r.text, 'image/svg+xml'); return { ...r, blob: r.blob.type, bad: d.querySelector('parsererror')?.textContent || null, texts: [...d.querySelectorAll('text')].map((t) => t.textContent).join('｜'), title: d.querySelector('title')?.textContent || null, root: d.documentElement.nodeName, viewBox: d.documentElement.getAttribute('viewBox'), risky: d.querySelectorAll('script,foreignObject').length + [...d.querySelectorAll('*')].filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length }; }, opts);

test('PNG：大小＝（內容＋留白）×倍率；底色是頁面底色，可以改成透明', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0)]) });
  const r = await png(page, { padding: 10, scale: 3 }, [[3, 3], [180, 150]]);
  assert.deepEqual([r.width, r.height, r.real, r.blob, r.scale], [360, 300, [360, 300], 'image/png', 3]);
  assert.deepEqual(r.at, [await paper(page), [255, 0, 0, 255]], '底色和畫面上的畫布一樣');
  const t = await png(page, { padding: 10, transparent: true }, [[3, 3], [120, 100]]);
  assert.deepEqual([t.width, t.at[0][3], t.at[1]], [240, 0, [255, 0, 0, 255]], '預設 2 倍');
  const c = await png(page, { padding: 10, scale: 1, background: '#00ff00' }, [[3, 3]]);
  assert.deepEqual(c.at[0], [0, 255, 0, 255]);
  assert.deepEqual(page.errors, []);
});

test('只匯出選取的：只帶兩端都在裡面的線；隱藏的不匯出；轉過的節點不會被切到', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0), box('b', 300, 0), box('c', 0, 400), box('d', 900, 900, { hidden: true })], [{ id: 'e', from: { node: 'a' }, to: { node: 'b' }, kind: 'straight', arrow: 'none', label: '進來' }, { id: 'f', from: { node: 'a' }, to: { node: 'c' }, kind: 'straight', label: '不要' }]) });
  const all = await svg(page, { padding: 0 });
  assert.deepEqual(all.viewBox.split(' ').map(Number), [0, 0, 400, 480]);
  await page.evaluate(() => window.s.select(['a', 'b']));
  const some = await svg(page, { ids: 'selection', padding: 0 });
  assert.deepEqual([some.width, some.height], [400, 80]);
  assert.match(some.texts, /進來/); assert.doesNotMatch(some.texts, /不要/);
  const one = await svg(page, { ids: ['c'], padding: 0 });
  assert.deepEqual([one.width, one.height], [100, 80]);
  await page.evaluate(() => window.s.update('c', { rot: 90 }));
  const turned = await svg(page, { ids: ['c'], padding: 0 });
  assert.deepEqual([Math.round(turned.width), Math.round(turned.height)], [80, 100]);
});

test('範圍太大：自動降倍率並說明；空的畫布、沒選東西給白話的錯誤', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0), box('b', 60000, 30000)]) });
  const r = await png(page, { scale: 2 });
  assert.ok(r.scale < 0.3 && r.width <= 16000 && r.height <= 16000, JSON.stringify([r.scale, r.width, r.height]));
  assert.match(r.warnings[0], /倍率從 2 倍降到/);
  const fail = (o) => page.evaluate((x) => window.s.exportPNG(x).then(() => null, (e) => [e.message, e.code]), o);
  assert.deepEqual(await fail({ ids: 'selection' }), ['沒有選到可以匯出的東西', 'empty']);
  await page.evaluate(() => window.s.setDoc({ nodes: [], edges: [] }));
  assert.deepEqual(await fail({}), ['畫布是空的，沒有東西可以匯出', 'empty']);
});

const OWN = `opt.nodeTypes = {
  meter: { label: '儀表', w: 200, h: 100, title: (n) => n.data.name, render(n, el) { el.textContent = n.data.name; },
    async draw(n, p, ctx) { await new Promise((r) => setTimeout(r, 20)); p.rect(0, 0, ctx.w, ctx.h, { fill: '#0000ff' }); p.circle(ctx.w / 2, ctx.h / 2, 20, { fill: '#ffffff' }); p.text(n.data.name, 10, 20, { color: '#ffffff', size: 14 }); p.save(); p.save(); } },
  broken: { label: '會壞的', w: 200, h: 100, title: () => '壞掉', draw() { throw new Error('糟了'); } },
  none: { label: '沒寫的', w: 200, h: 100, title: () => '只有標題' }
};`;
test('使用端自己的節點：draw 可以是非同步；忘了 restore、丟例外、沒寫畫法都不會弄壞整張圖', async () => {
  const page = await board(open, { setup: OWN, doc: doc([{ id: 'm', type: 'meter', x: 0, y: 0, w: 200, h: 100, data: { name: '電量 & <好>' } }, { id: 'x', type: 'broken', x: 300, y: 0, w: 200, h: 100 }, { id: 'n', type: 'none', x: 0, y: 200, w: 200, h: 100 }, box('z', 300, 200)]) });
  const r = await png(page, { padding: 0, scale: 1 }, [[5, 90], [100, 50], [350, 240]]);
  assert.deepEqual(r.at, [[0, 0, 255, 255], [255, 255, 255, 255], [255, 0, 0, 255]]);
  assert.deepEqual(r.warnings.sort(), ['「壞掉」畫不出來，改成只有標題的卡片', '「沒寫的」沒有提供匯出的畫法，只畫出標題'].sort());
  const v = await svg(page, { padding: 0, title: '測試 & 圖' });
  assert.equal(v.bad, null); assert.equal(v.root, 'svg'); assert.equal(v.title, '測試 & 圖'); assert.equal(v.risky, 0);
  assert.match(v.texts, /電量 & <好>/); assert.match(v.texts, /只有標題/);
  assert.equal(page.errors.filter((e) => !/糟了/.test(e)).length, 0, page.errors.join('\n'));
});

test('drawNode 選項：回傳 false 就用內建的畫法', async () => {
  const page = await board(open, { setup: "opt.drawNode = (n, p, ctx) => (n.id === 'a' ? p.rect(0, 0, ctx.w, ctx.h, { fill: '#00ff00' }) : false);", doc: doc([box('a', 0, 0), box('b', 200, 0)]) });
  const r = await png(page, { padding: 0, scale: 1 }, [[50, 40], [250, 40]]);
  assert.deepEqual(r.at, [[0, 255, 0, 255], [255, 0, 0, 255]]);
});

test('文字內容裡的標籤、引號、控制字元不會弄壞 SVG；圖片包進檔案裡', async () => {
  const page = await board(open, { setup: "opt.loadImage = () => { const c = document.createElement('canvas'); c.width = 20; c.height = 20; c.getContext('2d').fillRect(0, 0, 20, 20); return new Promise((ok) => c.toBlob(ok)); };", doc: doc([box('a', 0, 0, { data: { shape: 'round', text: '</text><script>alert(1)</script>"\'&\u0001\u000b' } }), { id: 'i', type: 'image', x: 200, y: 0, w: 100, h: 100, data: { blobId: 'q', alt: '方塊' } }]) });
  const v = await svg(page);
  assert.equal(v.bad, null); assert.equal(v.risky, 0);
  assert.match(v.texts.replaceAll('｜', ''), /<\/text><script>alert\(1\)<\/script>/);
  assert.match(v.text, /<image[^>]+href="data:image\/png;base64,/);
  assert.doesNotMatch(v.text, /blob:/);
  assert.deepEqual(v.warnings, []);
});

test('匯出和畫面幾乎一樣（文字換行、箭頭、標籤、便利貼、泳道）', async () => {
  const nodes = [
    { id: 'n', type: 'sticky', x: 20, y: 20, w: 180, h: 180, data: { text: '把星期三的課搬到下午，記得帶 iPad' } },
    { id: 't', type: 'text', x: 240, y: 20, w: 220, h: 60, data: { text: '畫布上的一段文字，寬度固定時會自己換行 with English words' }, style: { fontSize: 16 } },
    { id: 'd', type: 'shape', x: 500, y: 20, w: 150, h: 110, data: { shape: 'diamond', text: '下雨？' }, style: { fill: 'cheese-soft', stroke: 'caramel', strokeWidth: 3 } },
    { id: 'c', type: 'shape', x: 760, y: 20, w: 120, h: 140, data: { shape: 'cylinder', text: '資料庫' } },
    { id: 'l', type: 'shape', x: 20, y: 240, w: 440, h: 220, data: { shape: 'lane', dir: 'row', text: '前台\nAPI 後端' }, style: { fill: 'none' } },
    { id: 'u', type: 'shape', x: 520, y: 240, w: 180, h: 160, data: { shape: 'class', text: '貓\n---\n名字\n年齡\n---\n喵()' } },
    { id: 'r', type: 'shape', x: 780, y: 260, w: 120, h: 80, rot: 20, data: { shape: 'cloud', text: '雲' } }
  ];
  const edges = [{ id: 'e', from: { node: 'd' }, to: { node: 'c' }, kind: 'curve', arrow: 'end', label: '是' }, { id: 'f', from: { node: 'u' }, to: { node: 'r' }, kind: 'elbow', arrow: 'both', color: 'taro', dash: 'dash' }];
  for (const dark of [false, true]) {
    const page = await board(open, { dark, size: { viewport: { width: 940, height: 480 } }, doc: { nodes, edges, view: { x: 470, y: 240, zoom: 1 } } });
    await still(page); await frames(page, 4);
    const shot = (await page.screenshot({ type: 'png' })).toString('base64');
    const diff = await page.evaluate(async (b64) => {
      const s = window.s, a = new Image(); a.src = 'data:image/png;base64,' + b64; await a.decode();
      const b = s.contentBox(), r = await s.exportPNG({ scale: 1, padding: 40 }), im = new Image(); im.src = URL.createObjectURL(r.blob); await im.decode();
      const read = (i, dx, dy) => { const c = document.createElement('canvas'); c.width = 940; c.height = 480; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = getComputedStyle(s.el).backgroundColor; g.fillRect(0, 0, 940, 480); g.drawImage(i, dx, dy); return g.getImageData(0, 0, 940, 480).data; };
      const p = read(a, 0, 0), q = read(im, b.x - 40, b.y - 40); let bad = 0, all = 0;
      for (let i = 0; i < p.length; i += 4) { all++; if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 90) bad++; }
      return { share: bad / all, size: [r.width, r.height], box: b };
    }, shot);
    assert.ok(diff.share < 0.012, `${dark ? '夜間' : '日間'}差異 ${(diff.share * 100).toFixed(2)}%（${JSON.stringify(diff.size)}）`);
  }
});

test('匯出時畫面不會卡住，並回報進度', async () => {
  const many = Array.from({ length: 900 }, (_, i) => box('n' + i, (i % 30) * 130, Math.floor(i / 30) * 110, { data: { shape: ['round', 'diamond', 'cloud'][i % 3], text: '第 ' + i + ' 個' }, style: { fill: 'cheese-soft' } }));
  const page = await board(open, { doc: doc(many) });
  const r = await page.evaluate(async () => {
    const seen = []; let gap = 0, last = performance.now(), on = true;
    const tick = () => { const t = performance.now(); gap = Math.max(gap, t - last); last = t; if (on) setTimeout(tick, 0); }; tick();
    const out = await window.s.exportPNG({ scale: 1, onProgress: (v) => seen.push(v) }); on = false;
    return { n: seen.length, first: seen[0], last: seen.at(-1), up: seen.every((v, i) => !i || v >= seen[i - 1]), gap: Math.round(gap), w: out.width };
  });
  assert.ok(r.up && r.last === 1 && r.w > 3000, JSON.stringify(r));
  assert.ok(r.gap < 700, '最長一次沒回應 ' + r.gap + ' 毫秒');
});
