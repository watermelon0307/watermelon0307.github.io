// 收藏館在瀏覽器裡：打名字就收好、按一下加一、說一句話、上網查要先同意
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/collection' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !tools.has('lend_item'); i++) await new Promise((r) => setTimeout(r, 100)); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const go = (h) => page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go(x)), h), item = (t) => page.evaluate(async (t) => { const m = await import('/chizu/modules/collection/data.mjs'), x = m.findSame(t); return x && { id: x.id, part: x.part, state: x.state, at: x.at, score: x.score, lentTo: x.lentTo, doneAt: x.doneAt, startedAt: x.startedAt }; }, t), add = (part, d) => page.evaluate(([p, d]) => import('/chizu/modules/collection/data.mjs').then((m) => m.add(p, d).id), [part, d]), today = () => page.evaluate(() => import('/chizu/core/time.mjs').then((m) => m.today()));
/** 說一句話 → 五個工具裡誰接、帶什麼 */
const say = (text, run) => page.evaluate(async ([text, run]) => { const { tools, runTool } = await import('/chizu/core/registry.mjs'), got = []; for (const n of ['add_to_collection', 'update_progress', 'rate_item', 'list_collection', 'lend_item']) { const m = await tools.get(n).match?.(text, {}); if (m) got.push({ n, ...m }); } got.sort((a, b) => b.score - a.score); if (run && got[0]) await runTool(got[0].n, got[0].args, { source: 'user' }); return got[0] ? { tool: got[0].n, args: got[0].args } : null; }, [text, run]);

test('打名字按一下就收好', async () => {
  await go('#/collection/book'); await page.getByRole('button', { name: '收一件' }).first().click(); await page.locator('#cl-title').fill('挪威的森林'); await page.locator('.cz-sheet .is-primary').last().click();
  await page.waitForFunction(() => import('/chizu/modules/collection/data.mjs').then((m) => !!m.findSame('挪威的森林'))); assert.equal((await item('挪威的森林')).part, 'book');
});
test('追番按一下加一，看到最後一集自動變看完、記下日期', async () => {
  await add('anime', { title: '星降書店', total: 3, at: 1, state: 'doing' }); await go('#/collection'); const plus = page.getByRole('button', { name: '「星降書店」加一集' }).first(); await plus.click(); await page.waitForTimeout(150); assert.equal((await item('星降書店')).at, 2); await plus.click(); await page.waitForTimeout(150);
  const x = await item('星降書店'); assert.deepEqual([x.at, x.state, x.doneAt], [3, 'done', await today()]);
});
test('說一句話就更新：看到第幾集、幾顆星、借給誰', async () => {
  await add('anime', { title: '芙莉蓮', total: 28, state: 'doing' }); await say('芙莉蓮看到第 12 集', true); assert.equal((await item('芙莉蓮')).at, 12); await say('《芙莉蓮》給 4 顆星', true); assert.equal((await item('芙莉蓮')).score, 80); await say('《挪威的森林》借給阿哲', true); assert.equal((await item('挪威的森林')).lentTo, '阿哲');
  const a = await say('把小王子加進書單'); assert.equal(a.tool, 'add_to_collection'); assert.deepEqual([a.args.title, a.args.kind], ['小王子', 'book']); assert.equal((await say('今年看過哪些電影'))?.tool, 'list_collection');
  for (const t of ['明天下午三點開會', '買牛奶', '冰箱裡還有三顆蛋', '提醒我八點看牙醫', '這個月花了多少錢']) assert.equal(await say(t), null, t);
});
test('沒同意之前一個請求都不送；同意後只送名稱，前一家沒有就換下一家', async () => {
  const seen = []; await page.route(/googleapis\.com|openlibrary\.org/, (r) => { const u = r.request().url(); seen.push(u); return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, json: u.includes('openlibrary') ? { docs: [{ title: '小王子', author_name: ['聖修伯里'], first_publish_year: 1943 }] } : {} }); });
  const look = () => page.evaluate(() => import('/chizu/modules/collection/lookup.mjs').then((m) => m.lookup('book', '小王子').then((r) => r, (e) => ({ error: e.message })))); assert.match((await look()).error, /同意/); assert.equal(seen.length, 0);
  await page.evaluate(() => import('/chizu/modules/collection/lookup.mjs').then((m) => m.allow(true))); const r = await look(); assert.equal(r.from, 'Open Library'); assert.deepEqual([r.list[0].title, r.list[0].creator, r.list[0].year], ['小王子', '聖修伯里', 1943]); assert.equal(seen.length, 2); assert.ok(seen.every((u) => [...new URL(u).searchParams.keys()].every((k) => ['q', 'isbn', 'limit', 'maxResults', 'printType', 'fields'].includes(k))), seen.join());
});
test('一百多本、很長的書名也排得好', async () => {
  await page.evaluate(async () => { const m = await import('/chizu/modules/collection/data.mjs'); for (let i = 0; i < 120; i++) m.add('book', { title: i ? `第 ${i} 本書` : '關於那年夏天我們在海邊說過卻始終沒有寫下來的一百二十件小事與其後續', state: 'done' }); }); await go('#/collection/book'); await page.waitForTimeout(700); assert.deepEqual(await overflow(page), []); assert.match(await page.locator('.cz-pb').last().innerText(), /第 119 本書/);
});
test('自己加的架子跟內建的一樣能用；一年的統計數得對', async () => {
  const r = await page.evaluate(async () => { const m = await import('/chizu/modules/collection/data.mjs'), { yearOf } = await import('/chizu/modules/collection/stats.mjs'), s = m.newShelf({ title: '桌遊', unit: '' }), part = s.part || m.shelves().find((x) => x.name === '桌遊').id; m.add(part, { title: '卡坦島', state: 'done', doneAt: '2020-03-01', score: 90 }); const y = yearOf(m.everything(), 2020); return { n: m.itemsOf(part).length, done: y.done.length, march: y.months[2], best: y.best[0]?.title }; }); assert.deepEqual(r, { n: 1, done: 1, march: 1, best: '卡坦島' });
});
test('整段操作沒有丟出錯誤', () => assert.deepEqual(page.errors, []));
