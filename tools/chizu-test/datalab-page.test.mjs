// 資料實驗室走一遍：讀檔、一次整理、復原、關掉一步、問問題、存成試算表與資料庫、檔案不見。跑法：node --test tools/chizu-test/datalab-page.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/datalab' }); await page.waitForSelector('.dl-drop', { timeout: 40000 }); await page.getByText('用範例試試').tap(); await page.waitForSelector('.dl-cols', { timeout: 20000 }); ready(); await closed; }).catch(no)); });
after(() => finish());
const L = (fn, arg) => page.evaluate(`(${fn})(window.__lab, ${JSON.stringify(arg ?? null)})`), idle = () => page.waitForFunction(() => !window.__lab.busy.value).then(() => page.waitForTimeout(150)), tab = async (t) => { await page.locator('.cz-seg button', { hasText: t }).first().tap(); await page.waitForTimeout(200); }, now = () => L('(l) => [l.out.value.n, l.steps.length]');

test('讀進來就看得懂；一次整理好，按復原就回來', async () => {
  assert.deepEqual(await now(), [182, 0]); await tab('整理'); await page.getByText(/一次整理好/).tap(); await idle(); const [n, k] = await now(); assert.equal(n, 180); assert.ok(k >= 3);
  await page.getByRole('button', { name: '復原', exact: true }).first().tap(); await idle(); assert.deepEqual(await now(), [182, 0]); await page.getByText(/一次整理好/).tap(); await idle();
});
test('關掉一步就不算那一步，再打開又算；原本的檔案沒有變', async () => {
  const dup = page.locator('.dl-steps li', { hasText: '完全一樣' }).getByRole('switch'), icon = () => page.locator('.dl-steps li', { hasText: '完全一樣' }).evaluate((li) => { const i = li.querySelector('.dl-step > .ic'), s = getComputedStyle(i), ink = document.createElement('i'); ink.style.color = 'var(--ink-3)'; li.append(ink); const want = getComputedStyle(ink).color; ink.remove(); return { dim: s.opacity, soft: s.color === want }; });
  // 步驟前面的圖示是淡的那一階；關掉的那一步連圖示一起變淡（樣式要對得上圖示真正的 class）
  assert.deepEqual(await icon(), { dim: '1', soft: true }); await dup.tap(); await idle(); assert.equal((await now())[0], 182); assert.deepEqual(await icon(), { dim: '0.5', soft: true }, '關掉的步驟，圖示也要變淡'); await dup.tap(); await idle(); assert.equal((await now())[0], 180);
  assert.equal(await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'); return (await (await blobs.blob(store.peek(window.__lab.id).file.blob)).text()).trim().split(/\r?\n/).length; }), 183);
});
test('問一句話，答案和自己加的一樣；聽不懂會說', async () => {
  await tab('問與圖'); await page.locator('.dl-ask input').fill('每個分類的金額總和'); await page.keyboard.press('Enter'); await page.waitForSelector('.dl-say'); const said = await page.locator('.dl-say').first().innerText();
  const [name, sum] = await L("async (l) => { const { rows } = await l.call('page', { steps: l.steps, from: 0, to: 9999 }), i = l.out.value.cols.findIndex((c) => c.name === '分類'), k = l.out.value.cols.findIndex((c) => c.name === '金額'), m = {}; for (const r of rows) m[r[i]] = (m[r[i]] || 0) + (r[k] || 0); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]; }"); assert.ok(said.startsWith(`${name}最高，${sum.toLocaleString('en-US')}`), said); await page.waitForSelector('.dl-ans svg, .dl-ans canvas');
  await page.locator('.dl-ask input').fill('今天天氣如何'); await page.keyboard.press('Enter'); await page.waitForSelector('.dl-miss'); assert.deepEqual(await overflow(page), []);
});
test('存成試算表和資料庫，筆數和內容都對', async () => {
  const save = async (t) => { await page.locator('.cz-btn', { hasText: '存成' }).first().tap(); await page.locator('.cz-menu button, .cz-sheet button', { hasText: t }).first().tap(); }, made = async (kind) => { for (let i = 0; i < 60; i++) { const id = await page.evaluate(async (kind) => { const { store } = await import('/chizu/core/store.mjs'); return store.all(kind).find((o) => /半年/.test(o.title))?.id; }, kind); if (id) return id; await page.waitForTimeout(200); } throw new Error('沒有存出來：' + kind); }; await save('試算表'); const sheet = await made('sheet'); await save('資料庫'); const col = await made('collection');
  const r = await page.evaluate(async ([sheet, col]) => { const { store } = await import('/chizu/core/store.mjs'), { openBook } = await import('/chizu/modules/sheet/model.mjs'), s = openBook(store.peek(sheet)).sheets[0]; return [s.bounds().r2, s.textAt(0, 3), s.textAt(1, 3), store.all('record').length]; }, [sheet, col]); assert.equal(r[0], 180); assert.equal(r[1], '金額'); assert.doesNotMatch(r[2], /\.$/); assert.equal(r[3], 180);
});
test('檔案不在這台裝置時說清楚，步驟還在', async () => {
  const id = await L('(l) => l.id'); await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { go } = await import('/chizu/core/router.mjs'); await blobs.remove(store.peek(id).file.blob); go('#/datalab'); }, id); await page.waitForTimeout(400); await page.evaluate(async (id) => (await import('/chizu/core/router.mjs')).go('#/datalab/' + id), id); await page.getByRole('button', { name: '重新選檔案' }).waitFor({ timeout: 10000 }); assert.ok((await page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.peek(id).steps.length, id)) >= 3); assert.deepEqual(page.errors, []);
});
