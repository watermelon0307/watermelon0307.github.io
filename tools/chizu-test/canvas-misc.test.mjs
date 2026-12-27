// 使用端會碰到的事：自訂節點的生命週期、畫壞的節點、暫時標示、外部改動、換設定、小地圖與縮放列、拿掉畫布之後不留東西。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { board, frames, still, calls, forget, node, selection, at, drag, click, dragFrom } from './canvas-kit.test.mjs';

let open, stop, done;
before(async () => { await new Promise((ready) => { done = withBrowser(async (b) => { open = b.open; ready(); await new Promise((r) => { stop = r; }); }); }); });
after(async () => { stop(); await done; });

const VIEW = { x: 720, y: 450, zoom: 1 };                 // 世界座標＝畫面座標
const box = (id, x, y, more = {}) => ({ id, type: 'shape', x, y, w: 120, h: 80, data: { shape: 'round', text: id }, ...more });
const doc = (nodes = [], edges = [], view = VIEW) => ({ nodes, edges, view });

test('renderNode：重複呼叫同一個元素、狀態會更新、拿掉時呼叫清理、換種類會給乾淨的元素', async () => {
  const setup = `window.seen = []; opt.renderNode = (n, el, ctx) => {
    if (n.type === 'shape') return false;
    seen.push([n.id, ctx.selected, ctx.editing, Math.round(n.w)]);
    if (!el.dataset.made) { el.dataset.made = '1'; el.innerHTML = '<b></b><button type="button">按我</button>'; el.querySelector('button').onclick = () => log.push(['press', n.id]); }
    el.querySelector('b').textContent = n.data.name;
    return () => log.push(['gone', n.id]);
  };`;
  const page = await board(open, { setup, doc: doc([{ id: 'k', type: 'card', x: 300, y: 300, w: 200, h: 100, data: { name: '卡片' } }, box('s', 600, 300)]) });
  const last = () => page.evaluate(() => window.seen.at(-1));
  assert.deepEqual(await last(), ['k', false, false, 200]);
  await click(page, 320, 380);
  assert.deepEqual(await last(), ['k', true, false, 200], '選到之後重畫');
  await page.locator('.cv-node[data-id="k"] button').click();
  assert.equal((await calls(page, 'press')).length, 1, '節點裡的按鈕照常能按');
  await page.evaluate(() => window.s.update('k', { 'data.name': '改了', w: 260 })); await frames(page);
  assert.deepEqual(await last(), ['k', true, false, 260]);
  assert.equal(await page.locator('.cv-node[data-id="k"] b').textContent(), '改了');
  assert.equal(await page.locator('.cv-node[data-id="k"] button').count(), 1, '沒有重複建立');
  assert.match(await page.locator('.cv-node[data-id="s"]').innerHTML(), /<path/, '回傳 false 的用內建畫法');
  await page.evaluate(() => window.s.update('k', { type: 'shape', data: { shape: 'ellipse', text: '' } })); await frames(page);
  assert.equal(await page.locator('.cv-node[data-id="k"] button').count(), 0);
  await page.evaluate(() => window.s.update('k', { type: 'card', data: { name: '回來' } })); await frames(page);
  await page.evaluate(() => window.s.remove(['k'])); await frames(page);
  assert.ok((await calls(page, 'gone')).length >= 1);
  assert.deepEqual(page.errors, []);
});

test('一個節點畫壞了只影響自己；資料修好就恢復', async () => {
  const page = await board(open, { setup: "opt.nodeTypes = { note: { label: '筆記', render(n, el) { if (n.data.bad) throw new Error('壞資料'); el.textContent = '好：' + n.data.title; } } };", doc: doc([{ id: 'a', type: 'note', x: 100, y: 100, w: 200, h: 80, data: { title: '甲', bad: true } }, { id: 'b', type: 'note', x: 400, y: 100, w: 200, h: 80, data: { title: '乙' } }]) });
  const text = (id) => page.locator(`.cv-node[data-id="${id}"]`).textContent();
  assert.match(await text('a'), /甲（這個節點畫不出來）/); assert.equal(await text('b'), '好：乙');
  await page.evaluate(() => window.s.update('a', { 'data.bad': null })); await frames(page);
  assert.equal(await text('a'), '好：甲');
  await drag(page, [500, 140], [500, 300], { keys: ['Control'] });
  assert.equal((await node(page, 'b')).y, 260);
});

test('不認得的種類、缺欄位的文件：照樣打得開，並回報修了什麼', async () => {
  const page = await board(open, { doc: { nodes: [{ id: 'a', type: 'future', x: 100, y: 100, data: { title: '新版的東西' } }, { id: 'a', x: 5 }, { x: 'abc', y: null, type: 'text' }, null, { id: 'p', type: 'text', x: 0, y: 0, parentId: 'nope', groupId: 'p' }], edges: [{ id: 'e', from: { node: 'a' }, to: { node: '沒有這個' } }, { id: 'f', from: { node: 'a' }, to: { x: 9, y: 9 } }] } });
  const got = await page.evaluate(() => ({ doc: window.s.getDoc(), problems: window.s.problems }));
  assert.ok(got.doc.nodes.every((n) => n.id && Number.isFinite(n.x) && Number.isFinite(n.w)));
  assert.equal(new Set(got.doc.nodes.map((n) => n.id)).size, got.doc.nodes.length, 'id 不重複');
  assert.deepEqual(got.doc.edges.map((e) => e.id), ['e', 'f'], '節點可能晚一點才同步進來，線先留著');
  assert.ok(got.problems.every((p) => p.kind && p.why), JSON.stringify(got.problems));
  assert.ok(got.problems.some((p) => p.id === 'e' && /節點不存在/.test(p.why)) && got.problems.some((p) => /重複/.test(p.why)) && got.problems.some((p) => /上層|群組/.test(p.why)));
  assert.match(await page.locator('.cv-node[data-id="a"]').textContent(), /新版的東西/);
  assert.deepEqual(page.errors, []);
});

test('mark：執行進度、搜尋結果的暫時標示，不會寫進文件', async () => {
  const page = await board(open, { doc: doc([box('a', 100, 100), box('b', 400, 100), box('c', 700, 100)], [{ id: 'e', from: { node: 'a' }, to: { node: 'b' }, kind: 'curve', arrow: 'end' }]) });
  const before = await page.evaluate(() => JSON.stringify(window.s.getDoc()));
  await page.evaluate(() => window.s.mark({ a: { color: 'ok' }, e: { color: 'ok' } }, { dimOthers: true })); await frames(page, 3);
  const look = () => page.evaluate(() => ['a', 'b', 'c'].map((id) => { const c = document.querySelector(`.cv-node[data-id="${id}"]`).classList; return (c.contains('is-marked') ? 'M' : '') + (c.contains('is-dim') ? 'D' : ''); }));
  assert.deepEqual(await look(), ['M', 'D', 'D']);
  assert.equal(await page.evaluate(() => JSON.stringify(window.s.getDoc())), before);
  await page.evaluate(() => window.s.mark(null)); await frames(page, 3);
  assert.deepEqual(await look(), ['', '', '']);
  assert.equal((await calls(page, 'change')).length, 0);
});

test('外部同步進來的改動：不觸發 onChange、回傳反向；拖曳中刪掉正在拖的節點也不會壞', async () => {
  const page = await board(open, { doc: doc([box('a', 100, 100), box('b', 400, 100)]) });
  const back = await page.evaluate(() => window.s.apply([{ op: 'set', kind: 'node', id: 'a', value: { x: 150 } }]));
  assert.equal(back[0].value.x, 100);
  assert.equal((await calls(page, 'change')).length, 0);
  // 拖 b 的時候，別台裝置搬了 a、改了 b 的字
  const up = await drag(page, [460, 140], [460, 340], { keys: ['Control'], hold: true });
  await page.evaluate(() => window.s.apply([{ op: 'set', kind: 'node', id: 'a', value: { x: 180 } }, { op: 'set', kind: 'node', id: 'b', value: { 'data.text': '別人改的' } }])); await frames(page);
  await up();
  const b = await node(page, 'b');
  assert.deepEqual([b.y, b.data.text, (await node(page, 'a')).x], [300, '別人改的', 180]);
  await forget(page);
  const up2 = await drag(page, [460, 340], [600, 340], { hold: true });
  await page.evaluate(() => window.s.apply([{ op: 'del', kind: 'node', id: 'b' }])); await frames(page);
  await up2();
  assert.equal(await node(page, 'b') ?? null, null);
  assert.equal((await calls(page, 'change')).length, 0);
  assert.deepEqual((await selection(page)).ids, []);
  await click(page, 240, 140);
  assert.deepEqual((await selection(page)).ids, ['a'], '之後照常能用');
  assert.deepEqual(page.errors, []);
});

test('setDoc：換一份文件時保留還在的選取與視野；keepView:false 用新文件的視野', async () => {
  const page = await board(open, { doc: doc([box('a', 100, 100), box('b', 400, 100)]) });
  await page.evaluate(() => { window.s.select(['a', 'b']); window.s.setView({ x: 500, y: 300, zoom: 1.5 }); });
  await page.evaluate((d) => window.s.setDoc(d), doc([box('a', 100, 200), box('c', 900, 100)])); await frames(page);
  assert.deepEqual((await selection(page)).ids, ['a']);
  assert.deepEqual(await page.evaluate(() => window.s.view), { x: 500, y: 300, zoom: 1.5 });
  assert.equal(await page.locator('.cv-node[data-id="b"]').count(), 0);
  await page.evaluate((d) => window.s.setDoc(d, { keepView: false }), doc([box('a', 100, 200)], [], { x: 1, y: 2, zoom: 0.5 })); await frames(page);
  assert.deepEqual(await page.evaluate(() => window.s.view), { x: 1, y: 2, zoom: 0.5 });
  assert.equal((await calls(page, 'change')).length, 0);
});

test('沒有給視野就自動看全部；host 一開始沒有大小，展開後才對位', async () => {
  const page = await board(open, { css: '#host{display:none}', doc: { nodes: [box('a', 5000, 5000), box('b', 6000, 5600)], edges: [] } });
  // 至少經過一次鏡頭的靜止間隔再顯示，避免只驗到在同一幀打開的情況。
  await page.waitForTimeout(240);
  await frames(page);
  await page.evaluate(() => { document.getElementById('host').style.display = 'block'; });
  // 顯示原本隱藏的容器後，尺寸觀察和分幀掛載可能晚於鏡頭靜止。
  await page.locator('.cv-node').nth(1).waitFor({state:'visible'});
  await still(page);
  const c = await page.evaluate(() => { const b = window.s.contentBox(), p = window.s.toScreen(b.x, b.y), q = window.s.toScreen(b.x + b.w, b.y + b.h); return [p.x, p.y, q.x, q.y]; });
  assert.ok(c[0] >= 0 && c[1] >= 0 && c[2] <= 1440 && c[3] <= 900, c.join());
  assert.equal(await page.locator('.cv-node').count(), 2);
});

test('隱藏分頁先保存視角、指定節點、替換文件，展開後各自對位', async () => {
  for (const use of ['saved', 'set', 'fit', 'replace']) {
    const saved = { x: 5060, y: 5040, zoom: 1.25 };
    const page = await board(open, {
      css: '#host{display:none}', doc: doc([box('a', 5000, 5000), box('b', 6000, 5600)], [], saved),
      setup: "opt.onView = (v) => log.push(['view', v])"
    });
    await page.evaluate((use) => {
      if (use === 'set') window.s.setView({ x: 6060, y: 5640, zoom: 0.75 });
      if (use === 'fit') window.s.fit(['b'], { maxZoom: 0.85 });
      if (use === 'replace') window.s.setDoc({ nodes: [window.s.node('b')], edges: [] }, { keepView: false });
    }, use);
    await page.waitForTimeout(240);
    await frames(page);
    assert.equal((await calls(page, 'view')).length, 0, use);
    await page.evaluate(() => { document.getElementById('host').style.display = 'block'; });
    await page.locator('.cv-node').first().waitFor();
    await still(page);
    const zoom = { set: 0.75, fit: 0.85, replace: 1 }[use];
    assert.deepEqual(await page.evaluate(() => window.s.view), use === 'saved' ? saved : { x: 6060, y: 5640, zoom }, use);
    await page.context().close();
  }
});

test('setOptions：中途改成唯讀會存下打到一半的字，之後不能改；再改回來就恢復', async () => {
  const page = await board(open, { doc: doc([{ id: 'n', type: 'sticky', x: 300, y: 300, w: 180, h: 180, data: { text: '' } }]) });
  await click(page, 390, 390, { clickCount: 2 }); await page.keyboard.type('半句');
  await page.evaluate(() => window.s.setOptions({ readOnly: true })); await frames(page);
  assert.equal((await node(page, 'n')).data.text, '半句');
  await forget(page);
  await drag(page, [390, 390], [500, 500]);
  assert.equal((await node(page, 'n')).x, 300);
  assert.equal((await calls(page, 'change')).length, 0);
  await page.evaluate(() => { window.s.setOptions({ readOnly: false, grid: { type: 'lines', size: 40 }, theme: { '--accent-2': '#0000ff' } }); }); await frames(page);
  assert.equal(await page.locator('.cv-grid.is-lines').count(), 1);
  assert.equal(await page.evaluate(() => getComputedStyle(window.s.el).getPropertyValue('--accent-2').trim()), '#0000ff');
  await drag(page, [390, 390], [500, 500], { keys: ['Control'] });
  assert.equal((await calls(page, 'change')).length, 1);
});

test('小地圖：點哪裡就到哪裡、拖著框走；沒有內容時不會壞', async () => {
  const page = await board(open, { doc: doc([box('a', 0, 0), box('b', 4000, 3000)], [], { x: 60, y: 40, zoom: 1 }) });
  await page.evaluate(() => { window.map = window.s.minimap(); }); await still(page);
  const m = await page.locator('.cv-map').boundingBox();
  assert.ok(m.x + m.width <= 1440 && m.y + m.height <= 900 && m.width > 100);
  const v = await page.locator('.cv-map-view').boundingBox();
  assert.ok(v.x < m.x + m.width / 2 && v.y < m.y + m.height / 2, '框在左上');
  await page.mouse.click(m.x + m.width - 14, m.y + m.height - 14); await still(page);
  let w = await page.evaluate(() => window.s.view);
  assert.ok(w.x > 3000 && w.y > 2200, JSON.stringify(w));
  await dragFrom(page, { x: m.x + m.width / 2, y: m.y + m.height / 2 }, -30, -30); await still(page);
  const x = await page.evaluate(() => window.s.view);
  assert.ok(x.x < w.x && x.y < w.y);
  await page.evaluate(() => window.s.setDoc({ nodes: [], edges: [] })); await frames(page, 4);
  assert.deepEqual((await selection(page)).ids, [], '在小地圖上點不會選到底下的東西');
  assert.deepEqual(page.errors, []);
});

test('縮放列：放大、縮小、100%、看全部；捲到看不到內容時出現「回到內容」', async () => {
  const page = await board(open, { doc: doc([box('a', 660, 410)]) });
  await page.evaluate(() => window.s.zoomBar()); await frames(page);
  const zoom = () => page.evaluate(() => window.s.view.zoom), btn = (name) => page.getByRole('button', { name });
  await btn(/放大/).click(); await still(page); assert.equal(await zoom(), 1.25);
  await btn(/縮小/).click(); await still(page); await btn(/縮小/).click(); await still(page); assert.equal(await zoom(), 0.8);
  assert.equal(await page.locator('.cv-back').isVisible(), false);
  await page.evaluate(() => window.s.setView({ x: 90000, y: 0 })); await still(page); await frames(page, 4);
  await page.locator('.cv-back').waitFor({ state: 'visible' });
  await page.locator('.cv-back').click(); await still(page);
  assert.equal(await page.evaluate(() => window.s.seesContent()), true);
  await page.locator('.cv-back').waitFor({ state: 'hidden' });
});

test('工具列放在別的地方也行；給 insets 後「看全部」會避開被擋住的邊', async () => {
  const page = await board(open, { css: '#bar{position:fixed;left:0;top:0;z-index:9}', doc: doc([box('a', 0, 0, { w: 2000, h: 1000 })]), options: { insets: { left: 400, top: 60 } } });
  await page.evaluate(() => { const bar = document.createElement('div'); bar.id = 'bar'; document.body.append(bar); window.s.zoomBar({ parent: bar }); window.s.fit(); }); await still(page);
  const p = await at(page, 0, 0), q = await at(page, 2000, 1000);
  assert.ok(p.x >= 400 && p.y >= 60 && q.x <= 1440 && q.y <= 900, JSON.stringify([p, q]));
  assert.equal(await page.locator('#bar .cv-zoom').count(), 1);
});

test('從縮放過的容器裡（CSS transform）也點得準', async () => {
  const page = await board(open, { css: '#host{transform:scale(.5);transform-origin:0 0}', doc: doc([box('a', 200, 200), box('b', 600, 500)]) });
  await page.mouse.click(330, 270); await frames(page);
  assert.deepEqual((await selection(page)).ids, ['b']);
  await page.mouse.move(330, 270); await page.mouse.down(); await page.keyboard.down('Control'); await page.mouse.move(380, 270, { steps: 6 }); await frames(page); await page.mouse.up(); await page.keyboard.up('Control'); await frames(page);
  assert.equal((await node(page, 'b')).x, 700);
});

test('destroy：元素、監聽、動畫、小地圖都拿掉；打到一半的字先存', async () => {
  const page = await board(open, { doc: doc([{ id: 'n', type: 'sticky', x: 300, y: 300, w: 180, h: 180, data: { text: '' } }]) });
  await page.evaluate(() => { window.s.minimap(); window.s.zoomBar(); });
  await click(page, 390, 390, { clickCount: 2 }); await page.keyboard.type('最後一句');
  const left = await page.evaluate(async () => {
    const s = window.s; let ran = 0; s.destroy(); s.destroy();
    const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { ran++; return raf(f); };
    window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('scroll')); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' })); document.documentElement.dataset.mode = 'dark';
    await new Promise((r) => setTimeout(r, 200)); window.requestAnimationFrame = raf;
    return { kids: document.getElementById('host').childElementCount, ran };
  });
  assert.deepEqual(left, { kids: 0, ran: 0 });
  assert.equal((await calls(page, 'change')).at(-1)[1][0].value['data.text'], '最後一句');
  assert.deepEqual(page.errors, []);
});

test('同一頁兩張畫布互不干擾', async () => {
  const page = await board(open, { css: '#host{right:50%}#two{position:fixed;top:0;bottom:0;right:0;width:50%}', doc: doc([box('a', 300, 300)], [], { x: 360, y: 450, zoom: 1 }) });
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'two'; document.body.append(d); window.t = window.createSurface(d, { doc: { nodes: [{ id: 'a', type: 'shape', x: 300, y: 300, w: 120, h: 80, data: { shape: 'rect' } }], edges: [], view: { x: 360, y: 450, zoom: 1 } } }); }); await frames(page, 3);
  await click(page, 360, 340); await page.keyboard.press('Delete'); await frames(page);
  assert.deepEqual(await page.evaluate(() => [window.s.getDoc().nodes.length, window.t.getDoc().nodes.length]), [0, 1]);
});

test('調整到 0 大小、NaN、超大座標都擋得住', async () => {
  const page = await board(open, { doc: doc([box('a', 100, 100)]) });
  await page.evaluate(() => { const s = window.s; s.update('a', { w: NaN, h: -5, x: Infinity }); s.setView({ x: NaN, y: 1, zoom: 0 }); s.zoomTo(1e9, { ms: 0 }); s.zoomTo(-3, { ms: 0 }); s.add({ type: 'text', x: 1e9, y: -1e9, data: { text: '很遠' } }); }); await frames(page, 3);
  const r = await page.evaluate(() => ({ v: window.s.view, n: window.s.getDoc().nodes }));
  assert.ok(Number.isFinite(r.v.x) && Number.isFinite(r.v.zoom) && r.v.zoom >= 0.01 && r.v.zoom <= 8, JSON.stringify(r.v));
  assert.ok(r.n.every((n) => [n.x, n.y, n.w, n.h].every(Number.isFinite) && n.w > 0 && n.h > 0), JSON.stringify(r.n));
  await page.evaluate(() => { window.s.fit(); }); await still(page);
  assert.deepEqual(page.errors, []);
});
