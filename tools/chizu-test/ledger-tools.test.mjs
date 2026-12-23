// 芝芝用的記帳工具：一句話、查詢、報告、預算、固定收支、帳戶、分帳、訂閱、收據，都叫得動、講得清楚、改得回來。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const CLOCK = `(()=>{const R=Date,off=R.parse('2026-12-23T10:00:00+08:00')-R.now();class D extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}globalThis.Date=D})()`;
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/ledger', init: CLOCK }); await page.waitForSelector('.lg-keys');
  const run = (name, args = {}) => page.evaluate(async ([n, a]) => { const { runTool } = await import('/chizu/core/registry.mjs'); try { const r = await runTool(n, a, { confirm: async () => true }); return { say: r.message, data: r.data, ids: r.ids, open: r.open }; } catch (e) { return { bad: e.message }; } }, [name, args]), peek = (id) => page.evaluate(async (i) => (await import('/chizu/core/store.mjs')).store.peek(i), id);

  await test('記帳、查詢、報告、改、刪', async () => {
    const a = await run('log_expense', { text: '午餐 120、捷運 25、昨天全聯 860、薪水 42000' }); assert.match(a.say, /4 筆/); assert.equal(a.ids.length, 4); assert.match((await run('list_expenses', { text: '全聯' })).say, /1 筆[\s\S]*860/); const r = await run('expense_report', { month: '2026-12' }); assert.match(r.say, /1,005/); assert.match(r.say, /日用|餐飲/);
    assert.match((await run('update_expense', { title: '午餐', new_amount: 150 })).say, /150/); assert.equal((await peek(a.ids[0])).amount, 150); assert.match((await run('delete_expense', { title: '捷運' })).say, /捷運/); assert.ok((await peek(a.ids[1])).deletedAt); assert.ok((await run('delete_expense', { title: '沒有這筆' })).bad);
    const b = await run('log_expense', { items: [{ title: '拉麵', amount: 980, currency: 'JPY' }, { title: '咖啡', amount: 65, account: '國泰卡' }] }); assert.equal(b.ids.length, 2); assert.equal((await peek(b.ids[0])).currency, 'JPY'); assert.ok((await run('log_expense', { text: '天氣真好' })).bad);
  });
  await test('預算、固定收支、帳戶', async () => {
    assert.match((await run('set_budget', { amount: 20000 })).say, /20,000/); assert.match((await run('expense_report', {})).say, /預算/); assert.match((await run('add_bill', { title: '房租', amount: 9500, cycle: 'month', next: '2026-12-28' })).say, /房租/); assert.match((await run('add_bill', { title: '電話費', amount: 499, next: '2026-12-23' })).say, /電話費/);
    const due = await run('upcoming_bills', {}); assert.match(due.say, /房租/); assert.match(due.say, /電話費/); assert.match((await run('confirm_bill', { title: '電話費' })).say, /電話費/); assert.doesNotMatch((await run('upcoming_bills', { days: 5 })).say, /電話費/); await run('log_expense', { text: '提款 3000' }); assert.match((await run('set_balance', { account: '現金', amount: 5000 })).say, /5,000/); assert.match((await run('list_accounts')).say, /現金/);
  });
  await test('分帳與結清、訂閱、收據', async () => {
    await run('log_expense', { text: '火鍋 1200 跟小安平分' }); assert.match((await run('who_owes')).say, /小安[\s\S]*600/); await run('settle_up', { person: '小安' }); assert.doesNotMatch((await run('who_owes')).say, /600/);
    assert.match((await run('add_subscription', { title: 'Netflix', amount: 390, next: '2026-12-27' })).say, /Netflix/); assert.match((await run('update_subscription', { title: 'netflix', amount: 450 })).say, /450/); assert.match((await run('list_subscriptions')).say, /450/); assert.match((await run('upcoming_bills', { days: 7 })).say, /Netflix/); assert.match((await run('remove_subscription', { title: 'Netflix' })).say, /Netflix/); assert.ok((await run('remove_subscription', { title: 'Netflix' })).bad);
    const s = await run('scan_receipt', { text: '巷口早餐店\n2026/12/20\n蛋餅 35\n大冰奶 40\n總計 75', log: true }); assert.match(s.say, /75/); assert.equal((await peek(s.ids[1])).amount, 75); assert.match((await run('list_receipts')).say, /1 張/);
  });
  await test('沒有連 AI 也聽得懂：一句話交給對的工具，不是記帳的不搶', async () => {
    await run('add_subscription', { title: 'Spotify', amount: 149, next: '2026-12-30' }); await run('add_bill', { title: '房租', amount: 9800 }); assert.deepEqual(await page.evaluate(async () => { const { bills } = await import('/chizu/modules/ledger/data.mjs'); return bills().filter((b) => b.title === '房租').map((b) => [b.amount, b.next]); }), [[9800, '2026-12-28']], '同一筆固定收支改金額，不會多一筆');
    const want = { '下午茶 120 元': 'log_expense', '這週花了多少錢': 'expense_report', '誰欠我錢': 'who_owes', '每個月預算 20000': 'set_budget', '房租每個月 9500': 'add_bill', '房租漲到 9900': 'add_bill', '房租付了 9500': 'confirm_bill', 'Disney+ 每個月 270': 'add_subscription', 'Spotify 漲到 169': 'update_subscription', 'Spotify 取消了': 'update_subscription', '想取消 Spotify': 'update_subscription', '接下來有哪些要繳': 'upcoming_bills', '把剛剛那筆改成 130': 'update_expense' }, others = ['體重 62', '公車 307', '買牛奶', '提醒我繳電話費 499', '會議取消了'];
    const got = await page.evaluate(async (l) => { const { plan } = await import('/chizu/ai/rules.mjs'), o = {}; for (const s of l) o[s] = (await plan(s))?.[0]?.tool?.name || ''; return o; }, [...Object.keys(want), ...others]); assert.deepEqual(Object.fromEntries(Object.keys(want).map((s) => [s, got[s]])), want); for (const s of others) assert.doesNotMatch(got[s], /expense|bill|subscription|budget|owes/, s);
  });
  await test('清掉範例只清範例：自己加的訂閱、改過的預算還在，也不會留一本空的訂閱簿', async () => {
    const got = await page.evaluate(async () => {
      const { addSamples, removeSamples, samplesOf } = await import('/chizu/core/samples.mjs'), S = await import('/chizu/modules/subs/data.mjs'), D = await import('/chizu/modules/ledger/data.mjs'), { store } = await import('/chizu/core/store.mjs'), { today } = await import('/chizu/core/time.mjs'), month = today().slice(0, 7), out = {};
      store.remove([...store.all('collection').filter((c) => c.system === 'subs').map((c) => c.id), 'budget-main']); await addSamples(); out.with = S.subs().length; removeSamples(); out.left = [samplesOf().length, S.subs().length, store.all('collection').filter((c) => c.system === 'subs').length];
      await addSamples(); S.saveSub({ title: '自己的', amount: 100 }); D.setBudget(month, { total: 5000 }); removeSamples(); out.mine = S.subs().map((s) => s.title); out.budget = D.budgetOf(month).total; out.flag = samplesOf().length;
      const other = store.create('collection', { title: '訂閱簿', system: 'subs' }); store.create('record', { collectionId: other.id, title: '別台裝置的', props: { amount: 50, cycle: 'month' } }); out.both = S.subs().map((s) => s.title).sort(); return out;
    }); assert.ok(got.with > 3); assert.deepEqual(got.left, [0, 0, 0]); assert.deepEqual([got.mine, got.budget, got.flag], [['自己的'], 5000, 0]); assert.deepEqual(got.both, ['自己的', '別台裝置的'].sort());
  });
  await test('沒有錯誤', () => assert.deepEqual(page.errors.filter((e) => !/(?:模組「|沒有放成功 )(?!ledger|receipts|subs)|404/.test(e)), []));
});
