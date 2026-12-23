// 紀念冊：農曆生日、在一起幾天、提醒、說一句話就加好
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

let page, finish; const closed = new Promise((ok) => { finish = ok; });
before(async () => { await new Promise((ready, no) => withBrowser(async (b) => { page = await b.open({ size: 'phone', path: '/chizu/#/keepsake' }); await page.evaluate(async () => { const { tools } = await import('/chizu/core/registry.mjs'); for (let i = 0; i < 100 && !tools.has('add_anniversary'); i++) await new Promise((r) => setTimeout(r, 100)); }); ready(); await closed; }).catch(no)); });
after(() => finish());
const T = '2026-12-23', face = (a, day = T) => page.evaluate(async ([a, day]) => { const m = await import('/chizu/modules/keepsake/data.mjs'), n = m.nextOf(a, day), f = m.faceOf(a, day); return { target: n.target, days: n.days, years: n.years, big: f.big, lead: f.lead, unit: f.unit, line: f.line, today: f.today }; }, [a, day]), lunarOf = (d) => page.evaluate((d) => import('/chizu/modules/keepsake/data.mjs').then((m) => m.lunarFrom(d)), d);

test('農曆生日每年換算成當年的國曆', async () => {
  const lunar = await lunarOf('1950-02-17'); assert.deepEqual([lunar.month, lunar.day], [1, 1]); const f = await face({ type: 'birthday', count: 'next', title: '奶奶', date: '1950-02-17', lunar }); assert.equal(f.target, '2027-02-06', '2027 年的農曆新年'); assert.equal(f.years, 77); assert.equal(f.big, '45');
  const leap = await lunarOf('2020-05-23'); assert.equal(leap.leap, true); const g = await face({ type: 'birthday', count: 'next', title: '閏月出生', date: '2020-05-23', lunar: leap }), back = await lunarOf(g.target); assert.deepEqual([back.month, back.day], [leap.month, leap.day], '沒有閏月的年份，過同一個月的那一天');
});
test('在一起幾天：當天算不算第一天可以選', async () => {
  const a = { type: 'love', count: 'since', title: '在一起', date: '2023-09-08' }; assert.equal((await face(a)).big, '1,202'); assert.equal((await face({ ...a, first: true })).big, '1,203'); const d = await face(a, '2026-09-08'); assert.equal(d.today, true); assert.equal(d.years, 3); assert.equal((await face({ ...a, date: '2027-01-01' })).lead, '還有');
});
test('2 月 29 日出生的，平年也有生日', async () => { const f = await face({ type: 'birthday', count: 'next', title: '閏日', date: '2004-02-29' }); assert.equal(f.years, 23); assert.match(f.target, /^2027-(02-28|03-01)$/); });
test('說一句話就加好，也問得到幾天了', async () => {
  const r = await page.evaluate(async () => { const { tools, runTool } = await import('/chizu/core/registry.mjs'), m = await tools.get('add_anniversary').match('我們在一起的日子是 2023 年 9 月 8 日', {}), out = await runTool('add_anniversary', m.args, { source: 'user' }), q = await tools.get('list_anniversaries').match('在一起幾天了', {}), no = await tools.get('add_anniversary').match('9/8 跟客戶開會', {}); return { args: m.args, ids: out.ids, q: !!q, no }; });
  assert.deepEqual([r.args.title, r.args.date, r.args.type], ['在一起', '2023-09-08', 'love']); assert.equal(r.ids.length, 1); assert.equal(r.q, true); assert.equal(r.no, null);
  await page.evaluate((id) => import('/chizu/core/router.mjs').then((m) => m.go('#/keepsake/' + id)), r.ids[0]); await page.waitForTimeout(900); assert.deepEqual(await overflow(page), []);
});
test('提醒：前幾天和當天各一次，不重複；聯絡人的生日交給聯絡人提醒', async () => {
  const r = await page.evaluate(async () => { const m = await import('/chizu/modules/keepsake/data.mjs'), a = m.save(null, { title: '結婚', date: '2020-03-10', type: 'wedding', remind: [7, 0] }), b = m.save(null, { title: '小安的生日', date: '1995-03-10', type: 'birthday', personId: 'person_x', remind: [0] }), from = +new Date(2027, 1, 25), to = +new Date(2027, 2, 20), list = m.reminders({ from, to }); return { mine: list.filter((x) => x.key.includes(a.id)).map((x) => new Date(x.at).toLocaleDateString('sv')), other: list.filter((x) => x.key.includes(b.id)).length, keys: new Set(list.map((x) => x.key)).size === list.length }; });
  assert.deepEqual(r, { mine: ['2027-03-03', '2027-03-10'], other: 0, keys: true });
});
test('整段操作沒有丟出錯誤', () => assert.deepEqual(page.errors, []));
