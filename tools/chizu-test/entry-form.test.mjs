// 資料庫的「表單」視圖：選欄位、順序、說明、必填，填完一筆再填一筆；開成可以分享的表單時，別人填的進同一個資料庫，原本的欄位不動。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { asksOf, startOf, readAnswers } from '../../chizu/views/ask.mjs';

const FIELDS = [
  { id: 'title', name: '書名', type: 'text', main: true }, { id: 'w', name: '作者', type: 'text' }, { id: 's', name: '狀態', type: 'status', options: [{ id: 'want', name: '想讀' }, { id: 'done', name: '讀完', done: true }] }, { id: 'k', name: '類型', type: 'multi', options: [{ id: 'a', name: '小說' }, { id: 'b', name: '工具書' }] },
  { id: 'p', name: '價格', type: 'currency', min: 0 }, { id: 'd', name: '買的那天', type: 'date', def: 'today' }, { id: 'o', name: '有電子書', type: 'check' }, { id: 't', name: '標籤', type: 'tags' }, { id: 'n', name: '心得', type: 'longtext' }, { id: 'f', name: '一年花', type: 'formula', formula: '1' }, { id: 'v', name: '票數', type: 'vote' }, { id: 'h', name: '藏起來的', type: 'text', hidden: true }
];
const source = { fields: FIELDS, items: [], get: () => null, field: (id) => FIELDS.find((f) => f.id === id) };

test('要填哪些：名稱在最前面，會自己算的和藏起來的不問；說明、必填照視圖的設定', () => {
  assert.deepEqual(asksOf(source, {}).map((a) => a.id), ['title', 'w', 's', 'k', 'p', 'd', 'o', 't', 'n']);
  const a = asksOf(source, { show: ['p', 'f', 'w', '不見的'], opts: { ask: { w: { need: true, desc: '寫全名' }, title: { need: false } } } }); assert.deepEqual(a.map((x) => [x.id, x.need, x.desc]), [['title', false, ''], ['p', false, ''], ['w', true, '寫全名']]);
  assert.equal(asksOf({ ...source, fields: FIELDS.map((f) => (f.id === 'w' ? { ...f, required: true } : f)) }, { opts: { ask: { w: { need: false } } } }).find((x) => x.id === 'w').need, true, '資料庫設成必填的關不掉');
});
test('填的東西：先帶預設值，打的字轉成值，沒填的和轉不過來的說清楚', () => {
  const asks = asksOf(source, { opts: { ask: { w: { need: true } } } }); assert.deepEqual(startOf(asks, '2026-05-01', { w: '王' , 亂: 1 }), { s: 'want', d: '2026-05-01', w: '王' });
  const bad = readAnswers(source, asks, { p: '很貴' }).bad; assert.deepEqual(Object.keys(bad).sort(), ['p', 'title', 'w']); assert.equal(bad.w, '這一欄要填'); assert.match(bad.p, /數字|金額/);
  assert.match(readAnswers(source, asks, { title: 'A', w: 'B', p: '-3' }).bad.p, /0/, '範圍外的也說');
  assert.deepEqual(readAnswers(source, asks, { title: ' 書 ', w: '王', p: '1,200', s: null, o: false, k: ['a'] }), { values: { title: '書', w: '王', s: null, k: ['a'], p: 1200, o: false }, bad: {} }, '清掉的欄位是空的，不是又跑回預設值');
});

const ready = (page) => page.waitForFunction(() => document.documentElement.dataset.ready !== undefined);
const seed = (page, patch = {}) => page.evaluate(async ({ FIELDS, patch }) => {
  const { store, ready } = await import('/chizu/core/store.mjs'), { collectionSource, defaultView } = await import('/chizu/views/index.mjs'); await ready;
  const c = store.create('collection', { title: '我的書單', titleName: '書名', fields: FIELDS.filter((f) => !f.main), views: [] }), s = collectionSource(c.id), form = { ...defaultView(s, 'form', { id: 'v_form' }), ...patch }; store.update(c.id, { views: [defaultView(s, 'table', { id: 'v_table' }), form] });
  (await import('/chizu/core/router.mjs')).go(`#/database/${c.id}?v=v_form`); return c.id;
}, { FIELDS, patch });
const rows = (page, cid) => page.evaluate(async (cid) => (await import('/chizu/core/store.mjs')).store.all('record').filter((r) => r.collectionId === cid).map((r) => ({ title: r.title, ...r.props, from: r.answer?.form })), cid);
const clean = (page) => assert.deepEqual(page.errors.filter((e) => !/Failed to load resource/.test(String(e))), []);

test('填一筆、再填一筆；沒填的會說；調整欄位、順序、必填之後照新的來', { timeout: 90000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/' }); await ready(page); const cid = await seed(page), box = (id) => page.locator(`[data-ask="${id}"]`); await box('title').waitFor();
  assert.equal(await page.locator('.vw-tools button').count(), 1, '搜尋、篩選、排序對表單沒有用，不放'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('button', { name: '存成一筆' }).click(); assert.equal(await box('title').locator('[role=alert]').innerText(), '這一欄要填'); assert.equal((await rows(page, cid)).length, 0);
  await box('title').locator('input').fill('鹿港小城'); assert.equal(await box('title').locator('[role=alert]').count(), 0); await box('k').getByText('小說').click(); await box('k').getByText('工具書').click(); await box('p').locator('input').fill('420'); await box('o').getByRole('switch').click(); await box('n').locator('textarea').fill('很好看');
  await page.locator('[role=tab]', { hasText: '表格' }).click(); await page.locator('[role=tab]', { hasText: '表單' }).click(); assert.equal(await box('title').locator('input').inputValue(), '鹿港小城', '換個視圖再回來，填到一半的還在');
  await page.getByRole('button', { name: '存成一筆' }).click(); await page.getByText('存好了').waitFor(); const [one] = await rows(page, cid), today = await page.evaluate(async () => (await import('/chizu/core/time.mjs')).today()); assert.deepEqual([one.title, one.s, one.k, one.p, one.o, one.n, one.d], ['鹿港小城', 'want', ['a', 'b'], 420, true, '很好看', today]);
  await page.keyboard.press('Enter'); await box('title').locator('input').waitFor(); assert.equal(await box('title').locator('input').inputValue(), '', '再填一筆是空的');
  await page.getByRole('button', { name: '調整表單' }).click(); await page.getByLabel('表單的標題').locator('input').fill('買書登記'); await page.getByLabel('「作者」的說明').fill('寫全名'); await page.getByRole('switch', { name: '「作者」必填' }).click();
  await page.getByLabel('「價格」更多').click(); await page.getByRole('menuitem', { name: '往上移' }).click(); await page.getByLabel('「心得」更多').click(); await page.getByRole('menuitem', { name: '不用填這一欄' }).last().click(); assert.equal(await page.locator('.vw-en-off').innerText(), '心得'); await page.getByRole('button', { name: '好了' }).click();
  assert.equal(await page.locator('.vw-en-h h2').innerText(), '買書登記'); assert.deepEqual(await page.locator('[data-ask]').evaluateAll((l) => l.map((x) => x.dataset.ask)), ['title', 'w', 's', 'p', 'k', 'd', 'o', 't']); assert.match(await box('w').innerText(), /作者必填\s*寫全名/);
  await box('title').locator('input').fill('第二本'); await page.keyboard.press('Control+Enter'); assert.equal(await box('w').locator('[role=alert]').innerText(), '這一欄要填'); await box('w').locator('input').fill('林'); await page.keyboard.press('Control+Enter'); await page.getByText('這次填了 2 筆').waitFor(); assert.equal((await rows(page, cid)).length, 2);
  await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.undo()); await page.getByText('這一筆收回了').waitFor(); assert.equal((await rows(page, cid)).length, 1); clean(page);
}, { timeout: 85000 }));

test('開成可以分享的表單：回覆進同一個資料庫，名稱和欄位設定都不動；刪掉表單，資料庫還在', { timeout: 90000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/' }); await ready(page); const cid = await seed(page), col = () => page.evaluate(async (cid) => { const c = (await import('/chizu/core/store.mjs')).store.peek(cid); return { title: c.title, fields: c.fields, gone: !!c.deletedAt }; }, cid), was = await col();
  await page.evaluate(async (cid) => (await import('/chizu/views/index.mjs')).collectionSource(cid).create({ title: '本來就有的' }), cid); await page.getByRole('button', { name: '給別人填' }).click(); await page.getByText('會直接加進「我的書單」').waitFor(); await page.getByRole('button', { name: '開成表單' }).click(); await page.waitForFunction(() => /#\/forms\/[^/]+\/share/.test(location.hash)); await page.locator('.fz-into').waitFor();
  const fid = await page.evaluate(() => location.hash.split('/')[2]), form = await page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.peek(id), fid); assert.deepEqual(form.questions.map((q) => [q.id, q.type]), [['title', 'short'], ['w', 'short'], ['s', 'single'], ['k', 'multi'], ['p', 'number'], ['d', 'date'], ['o', 'single'], ['t', 'short'], ['n', 'long']]); assert.equal(form.questions[0].required, true);
  assert.ok(!(await page.evaluate(async (id) => JSON.stringify((await import('/chizu/modules/forms/send.mjs')).outForm((await import('/chizu/core/store.mjs')).store.peek(id))), fid)).includes(cid), '傳出去的表單裡沒有資料庫的編號');
  await page.evaluate(async (id) => { const { take } = await import('/chizu/modules/forms/model.mjs'); await take(id, { a: { title: '別人推薦的', w: '陳', s: 'done', k: ['b'], p: 300, o: 'yes', t: '老師推薦、必讀' }, r: 'r1' }); }, fid);
  const got = (await rows(page, cid)).find((r) => r.title === '別人推薦的'); assert.deepEqual([got.w, got.s, got.k, got.p, got.o, got.t, got.from, got.f_at], ['陳', 'done', ['b'], 300, true, ['老師推薦', '必讀'], fid, undefined]); assert.deepEqual(await col(), was, '資料庫的名稱、欄位都跟原本一樣');
  const seen = await page.evaluate(async (id) => { const { rowsOf } = await import('/chizu/modules/forms/model.mjs'), { store } = await import('/chizu/core/store.mjs'); return rowsOf(store.peek(id)).map((r) => [r.answers.title, r.answers.o, r.answers.t]); }, fid); assert.deepEqual(seen, [['別人推薦的', 'yes', '老師推薦、必讀']], '回覆只算這份表單收到的');
  // 在表單裡多問一題：資料庫多一欄，其他的照舊
  await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'), { newQuestion, take } = await import('/chizu/modules/forms/model.mjs'), f = store.peek(id); store.update(id, { questions: [...f.questions, newQuestion('short', { id: 'qwhy', title: '為什麼推薦' })] }); await take(id, { a: { title: '再一本', qwhy: '好笑' }, r: 'r2' }); }, fid);
  const now = await col(); assert.equal(now.title, '我的書單'); assert.deepEqual(now.fields.slice(0, was.fields.length), was.fields); assert.deepEqual(now.fields.slice(was.fields.length).map((f) => [f.id, f.name]), [['qwhy', '為什麼推薦']]);
  await page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.remove(id), fid); assert.equal((await col()).gone, false); assert.equal((await rows(page, cid)).length, 3); clean(page);
}, { timeout: 85000 }));

test('用說的：替資料庫開表單，欄位和必填照說的；同一頁再叫一次不會多一頁', { timeout: 60000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/' }); await ready(page); const cid = await seed(page);
  const r = await page.evaluate(async (cid) => {
    const { store } = await import('/chizu/core/store.mjs'), T = await import('/chizu/modules/forms/tools.mjs'); store.update(cid, { views: [] }); const hit = async (t) => { const m = await T.matchEntry(t); return m ? (m.args.share ? '分享' : m.args.database === cid) : null; };
    const said = Object.fromEntries(await Promise.all(['幫我的書單做一張表單', '打開我的書單的表單', '把『我的書單』開成表單給大家填', '用表單填我的書單', '做一份表單問大家我的書單好不好', '我的書單裡有幾本', '做一張報名表單'].map(async (t) => [t, await hit(t)]))), a = await T.entryForm({ database: '我的書單', fields: ['價格', '作者'], required: ['作者'] }), b = await T.entryForm({ database: '我的書單' }), views = store.peek(cid).views; let no = ''; try { await T.entryForm({ database: '我的書單', fields: ['一年花'] }); } catch (e) { no = e.message; }
    return { said, open: a.open === b.open, types: views.map((v) => v.type), show: views[1].show, need: views[1].opts.ask, no };
  }, cid);
  assert.deepEqual(r.said, { '幫我的書單做一張表單': true, '打開我的書單的表單': true, '把『我的書單』開成表單給大家填': '分享', '用表單填我的書單': true, '做一份表單問大家我的書單好不好': null, '我的書單裡有幾本': null, '做一張報名表單': null });
  assert.deepEqual([r.open, r.types, r.show, r.need], [true, ['table', 'form'], ['p', 'w'], { w: { need: true } }], '原本沒存過視圖的，表格也還在'); assert.match(r.no, /自己算出來/); clean(page);
}, { timeout: 55000 }));
