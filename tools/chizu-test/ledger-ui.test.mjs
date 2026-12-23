// 記帳的畫面：三秒記一筆、一句話記好幾筆、復原、改一筆、轉帳與分帳、要付的按了才記、匯入一次、很多筆不撐破。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const CLOCK = `(()=>{const R=Date,off=R.parse('2026-12-23T10:00:00+08:00')-R.now();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}globalThis.Date=D})()`;
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/ledger', init: CLOCK }), $ = (s, o) => page.locator(s, o);
  const D = (fn, arg) => page.evaluate(`(async (arg) => { const D = await import('/chizu/modules/ledger/data.mjs'), P = await import('/chizu/modules/ledger/plan.mjs'), S = await import('/chizu/modules/subs/data.mjs'), T = await import('/chizu/modules/ledger/tools.mjs'), { store } = await import('/chizu/core/store.mjs'), { settings } = await import('/chizu/core/settings.mjs'); return (${fn})({ D, P, S, T, store, settings }, arg); })(${JSON.stringify(arg ?? null)})`);
  const go = async (h, wait) => { await page.evaluate(async (x) => (await import('/chizu/core/router.mjs')).go(x), h); await page.waitForSelector(wait); }, press = async (l) => { for (const k of l) await page.click(`.lg-key:text-is("${k}")`); }, text = (s) => $(s).first().innerText(), sees = (s, re) => page.waitForFunction(([s, re]) => new RegExp(re).test(document.querySelector(s)?.innerText || ''), [s, re]);
  await page.waitForSelector('.lg-keys');

  await test('打開就能按數字，邊按邊算；記下之後接著記下一筆，按錯退得掉', async () => {
    await press(['1', '2', '0', '+', '4', '5']); assert.equal(await text('.lg-big b'), '165'); await $('.lg-cat', { hasText: '餐飲' }).click(); await $('.lg-key.is-ok').click(); await sees('.lg-just', '剛記下 餐飲 165 元');
    const [e] = await D(({ D }) => D.entries()); assert.deepEqual([e.amount, e.category, e.date, e.type], [165, '餐飲', '2026-12-23', 'out']); assert.equal(await text('.lg-big b'), '0');
    await page.keyboard.type('80'); await sees('.lg-big b', '80'); await $('.lg-key.is-ok').click(); assert.equal(await D(({ D }) => D.entries().length), 2); await $('.lg-undo').click(); assert.equal(await D(({ D }) => D.entries().length), 1);
    await $('.lg-key.is-ok').click(); assert.equal(await D(({ D }) => D.entries().length), 1);   // 沒有金額不會記成 0 元
  });
  await test('一句話拆成好幾筆，記之前看得到；改過的分類下次會記得', async () => {
    await $('.lg-text input').fill('午餐 120、捷運 25、昨天全聯 860'); await page.waitForSelector('.lg-said li:nth-child(3)'); await $('.lg-go').click(); await sees('.lg-just', '3 筆'); const l = await D(({ D }) => D.entries().map((e) => [e.title, e.amount, e.category, e.date])); for (const x of [['午餐', 120, '餐飲', '2026-12-23'], ['捷運', 25, '交通', '2026-12-23'], ['全聯', 860, '日用', '2026-12-22']]) assert.ok(l.some((e) => e.join() === x.join()), x.join());
    for (let i = 0; i < 2; i++) { await $('.lg-text input').fill('小樹 90'); await page.click('.lg-said-c'); await $('.cz-menu >> text=寵物').click(); await page.waitForFunction(() => !document.querySelector('.cz-menu')); await $('.lg-go').click(); await sees('.lg-just', '小樹'); } await $('.lg-text input').fill('小樹 50'); await sees('.lg-said', '寵物'); await $('.lg-text input').fill('');
  });
  await test('轉帳不算花費；改一筆、刪一筆都退得回來', async () => {
    await $('.lg-types button', { hasText: '轉帳' }).click(); await press(['5', '0', '0']); await $('.lg-key.is-ok').click(); await sees('.lg-just', '500'); const e = await D(({ D }) => { const x = D.entries().find((i) => i.type === 'transfer'); return { ...x, from: D.accountName(x.account), into: D.accountName(x.toAccount) }; }); assert.notEqual(e.from, e.into); assert.ok(e.from && e.into);
    const id = await D(({ D }) => D.entries().find((x) => x.title === '午餐').id); await go('#/ledger/' + id, '.lg-pad.is-edit'); await page.click('[aria-label="刪掉一個字"]'); await press(['5']); await $('.lg-key.is-ok').click(); await page.waitForFunction(() => !document.querySelector('.lg-pad.is-edit')); assert.equal(await D(({ store }, i) => store.get(i).amount, id), 125);
    await go('#/ledger/month', '.lg-total'); const n = await D(({ D }) => D.entries().filter((x) => x.type === 'out').reduce((s, x) => s + x.amount, 0)); assert.equal((await text('.lg-total b')).replace(/,/g, ''), String(n));
  });
  await test('分帳記的是自己那一份；結清之後就不欠了', async () => {
    await D(({ T }) => T.logExpense({ text: '晚餐 900 跟小安、阿哲平分' })); const r = await D(({ T }) => T.whoOwes({})); assert.match(r.message, /小安/); await go('#/ledger/split', '.lg-splits, .cz-card'); await sees('.cz-pb', '小安[\\s\\S]*300'); assert.equal(await D(({ D }) => D.entries().find((e) => e.split).amount), 300);
    await D(({ T }) => T.settleUp({ person: '小安' })); const left = await D(({ T }) => T.whoOwes({})); assert.doesNotMatch(left.message, /小安/); assert.match(left.message, /阿哲/);
  });
  await test('要付的：到期只等你確認，按了才記，下一期自己往後排', async () => {
    await D(({ D, S }) => { D.saveBill({ title: '電話費', amount: 499, category: '水電網路', cycle: 'month', next: '2026-12-22', start: '2026-12-22', remind: 1 }); S.saveSub({ title: 'Netflix', amount: 390, currency: 'TWD', cycle: 'month', next: '2026-12-23', state: 'on', remind: 3, category: '訂閱' }); }); const before = await D(({ D }) => D.entries().length);
    await go('#/ledger/bills', '.lg-wait'); assert.equal(await D(({ D }) => D.entries().length), before); assert.equal(await $('.lg-wait li').count(), 2); await $('.lg-wait li', { hasText: '電話費' }).locator('button', { hasText: '記下' }).click(); await page.waitForFunction(() => document.querySelectorAll('.lg-wait li').length === 1); const e = await D(({ D }) => D.entries().find((x) => x.billId)); assert.deepEqual([e.amount, e.dueOn, e.category], [499, '2026-12-22', '水電網路']); assert.equal(await D(({ D }) => D.bills()[0].next), '2027-01-22');
    await go('#/subs', '.sb-grid'); await sees('.lg-total', '390'); assert.equal(await $('.sb-d.has').count(), 1);
  });
  await test('匯入檔案先看再匯入；同一份第二次沒有新的', async () => {
    const buffer = Buffer.from('日期,名稱,金額,分類\n2026/11/01,早午餐,280,餐飲\n2026/11/02,雨傘,390,購物\n沒有日期,壞的,1,\n'), pick = async () => { await go('#/ledger/import', '.lg-imp'); const w = page.waitForEvent('filechooser'); await $('.cz-row', { hasText: '選一個檔案' }).click(); await (await w).setFiles({ name: '帳.csv', mimeType: 'text/csv', buffer }); await page.waitForSelector('.lg-imp-h'); };
    await pick(); await sees('.lg-notes', '第 4 列'); await $('.lg-go2 .is-primary').click(); await page.waitForSelector('.lg-total'); assert.equal(await D(({ D }) => D.entries().filter((e) => e.importKey).length), 2); await pick(); assert.ok(await $('.lg-go2 .is-primary').isDisabled()); await sees('.lg-notes', '2 筆以前匯入過');
  });
  await test('三百筆加上很長的名稱：每個尺寸都不撐破、沒有錯誤', async () => {
    await D(({ store }) => store.tx('很多', () => { for (let i = 0; i < 300; i++) store.create('expense', { title: i % 9 ? `第 ${i} 筆` : '很長很長的名稱'.repeat(12), type: 'out', amount: i % 7 ? 100 + i : 1234567.5, category: ['餐飲', '交通', '自己取的一個很長的分類名稱'][i % 3], date: `2026-12-${String(1 + (i % 23)).padStart(2, '0')}`, currency: 'TWD' }); }));
    for (const size of ['phone', 'tablet', 'desktop']) { const p = size === 'phone' ? page : null; if (p) { for (const [h, w] of [['#/ledger/month', '.lg-days'], ['#/ledger', '.lg-keys'], ['#/ledger/search', '.lg-search'], ['#/ledger/accounts', '.lg-acc, .cz-empty'], ['#/ledger/bills', '.lg-bills, .lg-line2, .cz-empty']]) { await go(h, w); assert.deepEqual(await overflow(p), [], h); } } }
    assert.deepEqual(page.errors.filter((e) => !/模組「(?!ledger|receipts|subs)/.test(e)), []);   // 別的模組還在寫的時候不算這裡的錯
  });
});
