// 流程室與芝芝的工具：打字長出圖、改圖文字跟著變、Tab／Enter 長節點、手動排過不被搬走、匯入貼上、工具可復原。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const S = (page, fn, a) => page.evaluate(`(${fn})(window.__canvas, ${JSON.stringify(a ?? null)})`);
const real = (page) => page.errors.filter((e) => !/editor\/|404|Failed to load/.test(e));
const texts = (page) => S(page, (s) => s.surface.getDoc().nodes.map((n) => n.data.text).filter(Boolean));
const pick = async (page, t) => { const id = await S(page, (s, t) => s.surface.getDoc().nodes.find((n) => n.data.text === t).id, t); await S(page, (s, id) => { s.surface.select([id]); s.surface.focus(); }, id); };

test('流程室：打字就有圖，Tab 長下一個、Enter 長同層，文字跟著變，重新打開還在', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/flowroom' }); await page.waitForSelector('.fr-in textarea');
  assert.equal(await page.locator('.fr-in .is-primary').isDisabled(), true); await page.fill('.fr-in textarea', '登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試'); await page.click('.fr-in .is-primary'); await page.waitForSelector('.fr-ta'); await page.waitForFunction(() => window.__canvas?.surface);
  assert.deepEqual((await texts(page)).sort(), ['登入', '重試', '首頁', '驗證'].sort());
  await pick(page, '首頁'); await page.keyboard.press('Tab'); await page.keyboard.type('登出'); await page.keyboard.press('Enter'); await page.waitForTimeout(80); await page.keyboard.press('Enter'); await page.keyboard.type('設定'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const v = await page.inputValue('.fr-ta'); assert.match(v, /首頁 → 登出/); assert.match(v, /首頁 → 設定/); assert.match(v, /錯誤 → 重試/);
  await page.click('.fr-ta'); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter'); await page.keyboard.type('重試'); await page.keyboard.press('Tab'); await page.keyboard.type('登入'); await page.waitForTimeout(500);
  assert.equal(await S(page, (s) => { const d = s.surface.getDoc(), id = (t) => d.nodes.find((n) => n.data.text === t).id; return d.edges.some((e) => e.from.node === id('重試') && e.to.node === id('登入')); }), true);
  // 自己搬過位置之後，再打字也不會被排回去
  const was = await S(page, (s) => { const n = s.surface.getDoc().nodes.find((x) => x.data.text === '設定'); s.surface.commit([{ op: 'set', kind: 'node', id: n.id, value: { x: n.x + 260 } }], '移動'); return n.x + 260; }); await page.waitForSelector('text=排整齊'); await page.click('.fr-ta'); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter'); await page.keyboard.type('設定 → 關於'); await page.waitForTimeout(500);
  assert.equal(await S(page, (s) => s.surface.getDoc().nodes.find((x) => x.data.text === '設定').x), was);
  await page.click('.fr-text [role=tab]:has-text("Mermaid")'); assert.match(await page.inputValue('.fr-ta'), /^flowchart TB/); await page.waitForTimeout(700); await page.reload(); await page.waitForSelector('.fr-ta'); assert.match(await page.inputValue('.fr-ta'), /關於/); assert.deepEqual(real(page), []);
}));

test('手機的流程室：上面圖下面字，新長出來的不會跑出畫面，沒有左右捲動', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/flowroom' }); await page.waitForSelector('.fr-in textarea'); await page.tap('.fr-eg button:has-text("循序圖")'); await page.tap('.fr-in .is-primary'); await page.waitForFunction(() => window.__canvas?.surface); await page.tap('[aria-label="打開文字"]'); await page.waitForSelector('.fr-ta'); assert.match(await page.inputValue('.fr-ta'), /^sequenceDiagram/);
  const [a, b] = [await page.locator('.fr-board').boundingBox(), await page.locator('.fr-text').boundingBox()]; assert.ok(a.y + a.height <= b.y + 1 && b.y + b.height <= 845); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); assert.deepEqual(real(page), []);
}));

test('芝芝的工具：畫流程圖、放東西、整理先給預覽、每一步都能復原', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/canvas' }); await page.waitForSelector('.cnv-start');
  const r = await page.evaluate(async () => {
    const { runTool } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), { snapshot, versionsOf } = await import('/chizu/core/versions.mjs'), out = {}, doc = (id) => store.peek(id).doc, yes = { source: 'ai', confirm: async (i) => { if (i.tool.name === 'organize_canvas') out.preview ||= i.preview; return true; } };
    const f = await runTool('draw_flowchart', { title: '請假', steps: ['填單', { text: '主管同意嗎', next: [{ label: '同意', to: '登記' }, { label: '不同意', to: '填單' }] }, '登記'] }, yes); out.flow = { mode: store.peek(f.ids[0]).mode, texts: doc(f.ids[0]).nodes.map((n) => n.data.text + '/' + n.data.shape), labels: doc(f.ids[0]).edges.map((e) => e.label), open: f.open.startsWith('#/flowroom/') };
    const c = await runTool('create_canvas', { title: '點子', items: ['甲', '乙', '丙'] }, yes), id = c.ids[0], task = store.create('task', { title: '買紙' }), secret = store.create('note', { title: '密碼', secret: true });
    const a = await runTool('add_to_canvas', { canvas: id, notes: ['丁'], objects: [task.id, secret.id], diagram: 'A → B' }, yes); out.added = doc(id).nodes.map((n) => n.type).sort(); out.secret = doc(id).nodes.some((n) => n.ref === secret.id);
    store.update(id, { doc: { ...doc(id), nodes: [...doc(id).nodes, { id: 'hand', type: 'sticky', x: 2000, y: 0, w: 100, h: 100, z: 99, data: { text: '手動' }, style: {} }] } }, { undo: false }); store.undoStep(a.undoId); out.undone = doc(id).nodes.map((n) => n.data.text);
    store.update(id, { doc: { ...doc(id), nodes: doc(id).nodes.map((n, i) => ({ ...n, x: i * 37, y: (i % 2) * 11 })) } }, { undo: false }); await runTool('organize_canvas', { canvas: id, how: 'grid' }, yes); const n = doc(id).nodes; out.clash = n.some((p, i) => n.some((q, k) => k > i && p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h)); out.versions = (await versionsOf(id)).length;
    out.mermaid = (await runTool('export_canvas', { canvas: f.ids[0], format: 'mermaid' }, yes)).data.text; out.bad = await runTool('draw_flowchart', { text: '' }, yes).catch((e) => e.message); out.none = await runTool('organize_canvas', { canvas: 'nope' }, yes).catch((e) => e.message);
    const h = store.create('canvas', { title: '家裡', mode: 'free', doc: { nodes: [{ id: 'a', type: 'shape', x: 0, y: 0, w: 120, h: 60, z: 1, data: { shape: 'rect', text: '備忘' }, style: {} }, { id: 'b', type: 'ref', ref: secret.id, x: 0, y: 200, w: 240, h: 80, z: 2, data: {}, style: {} }], edges: [{ id: 'e', from: { node: 'a' }, to: { node: 'b' }, kind: 'elbow', arrow: 'end', label: '' }] } }), peek = () => runTool('export_canvas', { canvas: h.id, format: 'mermaid' }, yes); out.hidden = (await peek()).data.text; store.update(h.id, { secret: true }); out.locked = await peek().catch((e) => e.message); return out;
  });
  assert.deepEqual(r.flow, { mode: 'flow', texts: ['填單/pill', '主管同意嗎/diamond', '登記/round'], labels: ['', '同意', '不同意'], open: true }); assert.deepEqual(r.added, ['ref', 'shape', 'shape', 'sticky', 'sticky', 'sticky', 'sticky']); assert.equal(r.secret, false, '私密的不給模型放');
  assert.deepEqual(r.undone, ['甲', '乙', '丙', '手動'], '復原只收回這一次放的'); assert.equal(r.clash, false); assert.ok(r.versions >= 2); assert.match(r.mermaid, /flowchart TB[\s\S]+同意/); assert.match(JSON.stringify(r.preview), /排成格子/); assert.match(r.hidden, /備忘[\s\S]*上鎖的內容/); assert.doesNotMatch(r.hidden, /密碼/); assert.match(r.locked, /不給芝芝看/); assert.match(r.bad, /步驟/); assert.match(r.none, /^沒有「nope」這張畫布。現在有：.*請假/, '指了名卻沒有這一張：不猜，說出現在有哪些'); assert.deepEqual(real(page), []);
}));

test('貼上與拖進來：Mermaid 變成圖、網址變成卡片、白板檔照樣長出來；危險的網址點不開', async () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/canvas' }); await page.waitForSelector('.cnv-start'); await page.click('.cnv-start:has(.is-blank)'); await page.waitForFunction(() => window.__canvas?.surface);
  await page.evaluate(async () => { const { dropInto } = await import('/chizu/modules/canvas/import.mjs'), s = window.__canvas, t = (text) => ({ files: [], text }); await dropInto(s, t('graph TD\nA[開始] --> B[結束]'), { x: 0, y: 0 }); await dropInto(s, t('https://example.com/page'), { x: 500, y: 0 }); await dropInto(s, t('兩行\n文字'), { x: 0, y: 400 }); await dropInto(s, { files: [new File([JSON.stringify({ type: 'excalidraw', elements: [{ id: 'r', type: 'rectangle', x: 0, y: 0, width: 90, height: 40 }] })], 'a.excalidraw')], text: '' }, { x: 0, y: 700 }); await dropInto(s, { files: [new File([JSON.stringify({ app: 'chizu.canvas', title: 'x', doc: { nodes: [{ id: 'q', type: 'web', x: 0, y: 0, w: 320, h: 140, data: { url: 'javascript:window.hacked=1', title: '壞' } }], edges: [] } })], 'x.json')], text: '' }, { x: 800, y: 700 }); });
  assert.deepEqual(await S(page, (s) => s.surface.getDoc().nodes.map((n) => n.type).sort()), ['shape', 'shape', 'shape', 'text', 'web', 'web']); assert.equal(await S(page, (s) => s.surface.getDoc().edges.length), 1); assert.equal(await page.locator('.cnv-web a[href^="javascript"]').count(), 0); assert.equal(await page.locator('.cnv-web a[href="https://example.com/page"]').count(), 1); assert.deepEqual(real(page), []);
}));
