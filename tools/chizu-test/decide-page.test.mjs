// 決策盤走一遍：轉盤指到的就是結果、清單會存起來、從打分到回頭看。跑法：node --test tools/chizu-test/decide-page.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/decide' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !tools.has('pick_random'); i++) await new Promise((r) => setTimeout(r, 100)); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const all = (k) => page.evaluate((k) => import('/chizu/core/store.mjs').then((m) => m.store.all(k)), k), go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h);

test('轉盤：指針停的那一格就是寫出來的結果，而且會記下來', async () => {
  await page.getByLabel('轉一下').click(); await page.waitForSelector('.dc-got strong', { timeout: 8000 }); const r = await page.evaluate(() => { const box = document.querySelector('.dc-disc svg').getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height * 0.2, hit = document.elementsFromPoint(x, y).map((e) => e.closest('.dc-disc svg g g')).find(Boolean); return { said: document.querySelector('.dc-got strong').textContent, at: hit?.querySelector('text').textContent }; }); assert.equal(r.at, r.said); const [l] = await all('picklist'); assert.equal(l.log[0].result, r.said); assert.deepEqual(await overflow(page), []);
});
test('改選項、貼上好幾行、抽兩個都不重複；淘汰賽比完只剩一個', async () => {
  await page.getByLabel('選項 1').fill('火鍋'); await page.getByText('抽籤', { exact: true }).click(); await page.getByRole('group', { name: '抽幾個' }).getByLabel('增加').click(); await page.getByRole('button', { name: '抽 2 個' }).click(); await page.waitForSelector('.dc-got strong', { timeout: 8000 }); const names = (await page.locator('.dc-got strong').innerText()).split('、'); assert.equal(new Set(names).size, 2); assert.ok((await all('picklist'))[0].items.some((o) => o.name === '火鍋'));
  await page.getByText('淘汰賽', { exact: true }).click(); for (let i = 0; i < 5; i++) await page.locator('.dc-duel > div button').first().click(); await page.waitForSelector('.dc-rank'); assert.ok((await page.locator('.dc-got strong').innerText()).length > 0);
});
test('決策室：打分後看得到哪一項會改變結果，決定後到了日子可以回頭看', async () => {
  const id = await page.evaluate(async () => { const { tools, runTool } = await import('/chizu/core/registry.mjs'), hit = await tools.get('start_decision').match('幫我想清楚暑假要去實習還是修課'); const r = await runTool('start_decision', { ...hit.args, criteria: [{ name: '發展', weight: 4 }, { name: '壓力', weight: 2 }] }, { source: 'user' }); return r.ids[0]; }); let d = (await all('decision')).find((x) => x.id === id); assert.equal(d.options.length, 2);
  await go(`#/decide/${id}/score`); await page.waitForSelector('.dc-scores'); const rows = page.locator('.dc-scores section > div'); for (const [i, n] of [5, 2, 1, 5].entries()) await rows.nth(i).getByRole('radio').nth(n - 1).click(); await page.getByRole('button', { name: /下一步/ }).click(); await page.waitForSelector('.dc-strip'); assert.match(await page.locator('.dc-sens > p').first().innerText(), /最關鍵的是「壓力」：如果看得更重，就會變成「修課」/); assert.deepEqual(await overflow(page), []);
  await go(`#/decide/${id}/decide`); await page.locator('.dc-pick button').first().click(); await page.getByPlaceholder(/現在的心情/).fill('不要後悔'); await page.locator('.dc-body').getByText('一個月', { exact: true }).click(); await page.getByRole('button', { name: '決定了' }).click(); await page.waitForSelector('.dc-done'); await go(`#/decide/${id}/review`); await page.waitForSelector('.dc-review'); assert.ok(!(await page.locator('.dc-review').innerText()).includes('不要後悔'), '還沒到日子，信先不給看');
  await page.evaluate((i) => import('/chizu/core/store.mjs').then((m) => m.store.update(i, { reviewAt: '2026-01-01' })), id); await page.locator('blockquote').waitFor(); await page.getByRole('radio', { name: /比想的好/ }).click(); await page.getByRole('button', { name: '記下來' }).click(); d = (await all('decision')).find((x) => x.id === id); assert.equal(d.state, 'reviewed'); assert.equal(d.review.result, 'better');
});
test('用說的抽：選項、數字、骰子、硬幣都聽得懂，不夠抽會說明', async () => {
  const say = (t) => page.evaluate(async (t) => { const { tools, runTool } = await import('/chizu/core/registry.mjs'), hit = await tools.get('pick_random').match(t); if (!hit) return null; try { return (await runTool('pick_random', hit.args, { source: 'user' })).message; } catch (e) { return '錯：' + e.message; } }, t);
  assert.ok(['拉麵', '便當'].includes(await say('從拉麵、便當選一個'))); assert.match(await say('丟硬幣'), /^[正反]面$/); assert.match(await say('擲兩顆骰子'), /^\d、\d，加起來 \d+$/); assert.equal((await say('抽 2 個：小安、阿哲、Mina')).split('、').length, 2); const n = (await say('1到10抽3個數字')).split('、').map(Number); assert.equal(new Set(n).size, 3); assert.ok(n.every((x) => x >= 1 && x <= 10)); assert.match(await say('1到3抽5個數字'), /只有 3 個/); assert.equal(await say('今天天氣如何'), null); assert.deepEqual(page.errors, []);
});
