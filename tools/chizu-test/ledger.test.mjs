// 收支管理：記一筆、算式、轉帳與餘額、外幣、預算、固定收支、用說的、匯入匯出、AI 預設讀不到。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', L: 'modules/ledger/data.mjs', R: 'core/registry.mjs', T: 'core/time.mjs', P: 'ai/rules.mjs', G: 'core/settings.mjs', X: 'modules/ledger/tools.mjs', C: 'modules/ledger/calc.mjs', I: 'modules/ledger/io.mjs', D: 'modules/ledger/read.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/ledger', seed, more) => {
    const p = await open({ size, path: '/chizu/#/today', clock: '14:00', ...more }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(700);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; return (${fn})({ ...m, a: ${JSON.stringify(a ?? null)} }); })`);
    p.say = (t) => p.S(async ({ P, a }) => { const r = (await P.plan(a))[0]; return r && [r.tool.name, r.args]; }, t); p.all = (kind = 'expense') => p.S(({ S, a }) => S.all(a).map(({ createdAt, updatedAt, rev, ...o }) => o), kind);
    if (seed) p.id = await p.S(seed); await p.evaluate((h) => { location.hash = h; }, hash);
    // 等非同步分頁載入後才量畫面，避免測到前一頁。
    if (hash.startsWith('#/ledger')) await p.waitForSelector('.le');
    return p;
  };
  const wait = (p, ms = 300) => p.waitForTimeout(ms), btn = (p, name, o) => p.getByRole('button', { name, ...o }), key = async (p, s) => { for (const k of s) await p.getByRole('group', { name: '數字鍵' }).getByRole('button', { name: { '+': '加', '×': '乘', '−': '減' }[k] || k, exact: true }).click(); };
  await Promise.all([
    T('記一筆：打字、算式、猜分類、再記一筆；改、復原、刪除', async () => {
      const p = await start(); await btn(p, '記一筆').first().click(); await wait(p, 500); await p.keyboard.type('120+85'); assert.match(await p.locator('.le-amt').textContent(), /= \$205/); await p.getByRole('textbox', { name: '名稱' }).fill('早餐'); assert.equal(await p.getByRole('radio', { name: '餐飲' }).getAttribute('aria-checked'), 'true');
      await btn(p, '再記一筆').click(); await wait(p); let l = await p.all(); assert.deepEqual([l[0].amount, l[0].title, l[0].category, l[0].type], [205, '早餐', 'food', 'out']); await p.keyboard.type('45'); await p.getByRole('radio', { name: '交通' }).click(); await p.keyboard.press('Enter'); await wait(p, 500);
      l = await p.all(); if (l.length < 2) { await btn(p, '記下來').click(); await wait(p, 500); l = await p.all(); } assert.equal(l.length, 2); assert.equal(l[1].category, 'move'); assert.match(await p.locator('.le-sum').textContent(), /\$250/); assert.equal(await p.locator('.le-row').count(), 2);
      await p.locator('.le-row', { hasText: '早餐' }).click(); await wait(p, 500); await p.getByRole('textbox', { name: '金額' }).fill('99'); await btn(p, '儲存', { exact: true }).click(); await wait(p, 500); assert.match(await p.locator('.le-sum').textContent(), /\$144/); await p.keyboard.press('Control+z'); await wait(p); assert.match(await p.locator('.le-sum').textContent(), /\$250/);
      await p.locator('.le-row', { hasText: '早餐' }).click(); await wait(p, 500); await btn(p, '刪除', { exact: true }).click(); await wait(p, 500); assert.equal((await p.all()).length, 1); assert.deepEqual(p.errors, []);
    }),
    T('手機：數字鍵先乘後加、金額是 0 不能記、記到別天、不左右超出', async () => {
      const p = await start('phone'); await btn(p, '記一筆').first().click(); await wait(p, 600); await btn(p, '記下來').click(); assert.equal((await p.all()).length, 0); await key(p, '200+30×2'); assert.match(await p.locator('.le-amt').textContent(), /= \$260/); await btn(p, '刪一個字').click(); await key(p, '3'); assert.match(await p.locator('.le-amt').textContent(), /= \$290/);
      await p.getByRole('radio', { name: '娛樂' }).click(); assert.deepEqual(await overflow(p), []); await btn(p, '記下來').click(); await wait(p, 600); const l = await p.all(); assert.deepEqual([l[0].amount, l[0].category, l[0].title], [290, 'fun', '']); assert.match(await p.locator('.le-row').first().textContent(), /娛樂/);
      for (const h of ['#/ledger/stats', '#/ledger/budget', '#/ledger/fixed']) { await p.evaluate((x) => { location.hash = x; }, h); await wait(p, 600); assert.deepEqual(await overflow(p), [], h); } assert.deepEqual(p.errors, []);
    }),
    T('算式：先乘除、連按符號、小數、退位', async () => {
      const p = await start(), r = await p.S(({ C }) => { const go = (keys) => keys.reduce((s, k) => C.press(s, k), ''); return [C.solve('120+85'), C.solve('200+30×2'), C.solve('100÷4−5'), C.solve(''), C.solve('12+'), go(['1', '+', '×', '3']), go(['.', '5']), go(['1', '.', '.', '2']), go(['0', '0', '7']), C.solve(C.tidy('1,200 * 2')), C.solve('10÷0')]; });
      assert.deepEqual(r.slice(0, 5), [205, 260, 20, null, 12]); assert.equal(r[5], '1×3'); assert.equal(r[6], '0.5'); assert.equal(r[7], '1.2'); assert.equal(r[8], '7'); assert.equal(r[9], 2400); assert.equal(r[10], null);
    }),
    T('帳戶：餘額跟著收支和轉帳走；改成實際的數字會校正；刪掉帳戶帳還在', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { const a = L.saveAcc(null, { title: '現金', type: 'cash', now: 1000 }), b = L.saveAcc(null, { title: '銀行', type: 'bank', now: 5000 }); L.save({ amount: 300, account: a.id, category: 'food' }); L.save({ type: 'in', amount: 800, account: b.id, category: 'pay' }); L.save({ type: 'move', amount: 2000, account: b.id, to: a.id }); return [a.id, b.id]; });
      const bal = () => p.S(({ L, S, a }) => a.map((i) => L.balance(S.get(i))), p.id); assert.deepEqual(await bal(), [2700, 3800]); assert.match(await p.locator('.le-accs').textContent(), /現金\$2,700.*銀行\$3,800/); assert.match(await p.locator('.le-sum').textContent(), /支出\$300/, '轉帳不算支出');
      await p.locator('.le-accs button', { hasText: '現金' }).click(); await wait(p); assert.equal(await p.locator('.le-row').count(), 2); await btn(p, '改帳戶').click(); await wait(p, 500); const box = p.getByRole('textbox', { name: '現在有多少' }); assert.equal(await box.inputValue(), '2700'); await box.fill('2650'); await btn(p, '儲存', { exact: true }).click(); await wait(p, 400); assert.deepEqual(await bal(), [2650, 3800]);
      const before = await p.all();
      assert.equal(before.filter(e=>!e.adjust).length,3);
      assert.deepEqual(before.filter(e=>e.adjust).map(e=>[e.amount,e.type,e.account]),[[50,'move',p.id[0]]]);
      await p.S(({ S, a }) => S.remove(a), p.id[0]); await wait(p); assert.deepEqual((await p.all()).map(e=>e.id),before.map(e=>e.id)); assert.deepEqual(p.errors, []);
    }),
    T('外幣：沒有匯率不亂算；填了就換算；改匯率不動舊帳', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { L.save({ amount: 1000, currency: 'JPY', category: 'shop' }); L.save({ amount: 100, category: 'food' }); }); assert.match(await p.locator('.le-sum').textContent(), /\$100[\s\S]*1 筆外幣還沒設匯率/); const tot = () => p.S(({ L }) => L.total(L.pick({})).out);
      await p.S(({ L }) => { L.setRate('JPY', 0.2); L.save({ amount: 1000, currency: 'JPY', category: 'shop' }); }); assert.equal(await tot(), 500, '沒有存匯率的那筆用現在的'); await p.S(({ L }) => L.setRate('JPY', 0.3)); assert.equal(await tot(), 600, '記的時候已經有匯率的那筆不變'); assert.equal(await p.S(({ L }) => L.fmt(1234.5, 'USD')), 'US$1,234.50');
    }),
    T('預算：還剩多少、一天可以花多少、超過；從發薪日算一個月', async () => {
      const p = await start('desktop', '#/ledger/budget'); await btn(p, '設預算').click(); await wait(p, 500); await p.getByRole('textbox', { name: '一個月多少' }).fill('3100'); await btn(p, '儲存', { exact: true }).click(); await wait(p, 400); await p.S(({ L }) => L.save({ amount: 1700, category: 'food' })); await wait(p); const b = await p.S(({ L, T }) => { const x = L.budgetOf('all'), left = T.diffDays(T.today(), L.monthSpan(L.monthKey())[1]) + 1; return [x.left, Math.round(x.day), Math.round(1400 / left), x.over]; });
      assert.equal(b[0], 1400); assert.equal(b[1], b[2]); assert.equal(b[3], false); assert.match(await p.locator('.le-bud-all').textContent(), /還剩\$1,400/); await p.S(({ L }) => L.save({ amount: 2000, category: 'fun' })); await wait(p); assert.match(await p.locator('.le-bud-all').textContent(), /超過\$600/);
      const s = await p.S(({ L, G }) => { G.set('ledger.first', 5); const r = [L.monthSpan('2026-12'), L.monthKey('2026-12-04'), L.monthKey('2026-12-05'), L.monthSpan('2027-01')]; G.set('ledger.first', undefined); return r; }); assert.deepEqual(s, [['2026-12-05', '2027-01-04'], '2026-11', '2026-12', ['2027-01-05', '2027-02-04']]);
    }),
    T('固定收支：月底、每兩週、共幾期、自動補記不重複、手動確認與跳過', async () => {
      const p = await start('desktop', '#/ledger/fixed'), r = await p.S(({ L }) => { const m = { start: '2026-01-31', every: { unit: 'month', n: 1 } }, w = { start: '2026-12-01', every: { unit: 'week', n: 2 } }; return [[0, 1, 2, 3].map((i) => L.nth(m, i)), L.nth(w, 2), L.after(m, '2026-02-28'), L.after({ ...m, end: '2026-03-01' }, '2026-02-28'), L.nth({ start: '2024-02-29', every: { unit: 'year', n: 1 } }, 1)]; });
      assert.deepEqual(r, [['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'], '2026-12-29', '2026-03-31', null, '2025-02-28']);
      const n = await p.S(({ L, S, T }) => { const D = T.today(), a = L.saveSub(null, { type: 'out', title: '房租', amount: 9800, every: { unit: 'week', n: 1 }, start: T.addDays(D, -14), auto: true }); S.update(a.id, { next: T.addDays(D, -14) }); const x = L.runAuto(), y = L.runAuto(); S.update(a.id, { next: T.addDays(D, -7) }); L.runAuto(); return [x, y, L.pick({ q: '房租' }).length, S.get(a.id).next === T.addDays(D, 7)]; }); assert.deepEqual(n, [3, 0, 3, true]);
      await p.S(({ L, S, T }) => { const b = L.saveSub(null, { type: 'out', title: '健身房', amount: 1188, every: { unit: 'month', n: 1 }, start: T.today(), auto: false, times: 2 }); return b.id; }); await wait(p); const due = p.locator('.le-due > div', { hasText: '健身房' }); await due.getByRole('button', { name: '記下來' }).click(); await wait(p); assert.equal(await p.S(({ L }) => L.pick({ q: '健身房' }).length), 1); assert.match(await p.locator('.le-row', { hasText: '健身房' }).textContent(), /第 1 \/ 2 期/);
      await p.S(({ S, T }) => { const s = S.all('sub').find((x) => x.title === '健身房'); S.update(s.id, { next: T.today() }); }); await wait(p); await due.getByRole('button', { name: '跳過' }).click(); await wait(p); assert.equal(await p.S(({ L }) => L.pick({ q: '健身房' }).length), 1); assert.deepEqual(p.errors, []);
    }),
    T('加固定收支的表單；提醒預設不寫出金額', async () => {
      const p = await start('desktop', '#/ledger/fixed'); await btn(p, '加固定').first().click(); await wait(p, 600); const f = p.locator('.le-form'); await f.getByRole('textbox', { name: '名稱' }).fill('音樂訂閱'); await f.getByRole('textbox', { name: '金額' }).fill('149'); await btn(f, '加進來').click(); await wait(p, 500); const s = (await p.all('sub'))[0]; assert.deepEqual([s.title, s.amount, s.auto, s.every.unit], ['音樂訂閱', 149, true, 'month']); assert.equal(await p.S(({ L }) => L.pick({}).length), 1, '第一次就是今天：馬上記下');
      const l = await p.S(async ({ X, L, T, G }) => { L.saveSub(null, { type: 'out', title: '保險', amount: 5000, every: { unit: 'year', n: 1 }, start: T.addDays(T.today(), 2), auto: false, remind: 1 }); const at = { from: Date.now(), to: Date.now() + 2 * 864e5 }, a = (await X.ledgerReminders(at)).find((x) => /保險/.test(x.title)); G.set('ledger.remind', { amount: true }); const b = (await X.ledgerReminders(at)).find((x) => /保險/.test(x.title)); G.set('ledger.remind', { on: false }); return [a, b.body, (await X.ledgerReminders(at)).length]; }); assert.match(l[0].title, /明天到期/); assert.doesNotMatch(l[0].title + l[0].body, /5,?000/); assert.match(l[1], /5,000/); assert.equal(l[2], 0);
    }),
    T('用說的：各種講法記對；問句、提醒、別的事不亂記', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { L.saveAcc(null, { title: '現金', type: 'cash', now: 0 }); L.saveAcc(null, { title: '玉山銀行', type: 'bank', now: 0 }); L.saveAcc(null, { title: '信用卡', type: 'card', now: 0 }); });
      const l = await p.S(async ({ D, S, T, a }) => a.map((t) => { const x = D.read(t); return x && [x.type, x.title, x.amount, x.category || null, x.account ? S.peek(x.account).title : null, x.to ? S.peek(x.to).title : null, T.diffDays(T.today(), x.date)]; }), ['午餐 120', '昨天計程車 230 用信用卡', '收到薪水 45000', '晚餐花了一千二', '從玉山銀行轉 5000 到現金', '還信用卡 8200', '提款 3000', '三百五十塊買書']);
      assert.deepEqual(l, [['out', '午餐', 120, 'food', null, null, 0], ['out', '計程車', 230, 'move', '信用卡', null, -1], ['in', '薪水', 45000, 'pay', null, null, 0], ['out', '晚餐', 1200, 'food', null, null, 0], ['move', '', 5000, null, '玉山銀行', '現金', 0], ['move', '', 8200, null, '玉山銀行', '信用卡', 0], ['move', '', 3000, null, '玉山銀行', '現金', 0], ['out', '買書', 350, 'study', null, null, 0]]);
      for (const t of ['跑步 30 分鐘', '記得繳電費 1200', '讀書 50 頁', '完成報告 14:00', '明天下午三點看牙醫', '背 20 個單字', '加待辦 買菜 500 元']) assert.notEqual((await p.say(t))?.[0], 'create_expense', t);
      assert.equal((await p.say('午餐 120'))[0], 'create_expense'); assert.equal((await p.say('這個月花多少'))[0], 'list_expenses'); assert.equal((await p.say('每月房租 12000'))[0], 'add_recurring'); assert.equal((await p.say('餐飲預算 5000'))[0], 'set_budget');
      const r = await p.S(async ({ R, L }) => { await R.runTool('create_expense', { amount: 120, title: '午餐' }, { source: 'user' }); const a = await R.runTool('list_expenses', { range: 'today' }, { source: 'user' }); return [a.message, L.pick({})[0].category]; }); assert.match(r[0], /今天花了 \$120/); assert.equal(r[1], 'food');
    }),
    T('AI 預設讀不到也改不了', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { L.save({ amount: 999, title: '秘密花費', category: 'other' }); }), r = await p.S(async ({ R }) => { const l = []; for (const [n, a] of [['list_expenses', {}], ['create_expense', { amount: 1 }], ['set_budget', { amount: 1 }], ['add_recurring', { title: 'x', amount: 1, unit: 'month' }]]) { try { const x = await R.runTool(n, a, { source: 'ai' }); l.push(JSON.stringify(x)); } catch (e) { l.push('擋下：' + e.message); } } return l; }); for (const x of r) assert.match(x, /擋下|不能|關|沒有開/, x); assert.equal((await p.all()).length, 1); assert.doesNotMatch(r.join(), /秘密花費/);
    }),
    T('匯入 CSV：欄位自動配、正負號、看不懂的略過；匯出帶名稱', async () => {
      const p = await start(), r = await p.S(({ I, L }) => { const map = { date: 0, amount: 1, type: -1, cat: 2, title: 3, account: -1, note: -1, currency: -1 }, a = I.toEntries([['2026/12/01', '-120', '餐飲', '午餐'], ['2026-12-05', '45,000', '', '薪水'], ['20261206', '−80', '自己的分類', '貼紙'], ['壞的日期', '10', '', ''], ['2026/12/07', '', '', '沒金額']], map); return [a.out.map((e) => [e.type, e.date, e.amount, L.catOf(e.category, e.type).name, e.title]), a.bad]; });
      assert.deepEqual(r, [[['out', '2026-12-01', 120, '餐飲', '午餐'], ['in', '2026-12-05', 45000, '薪水', '薪水'], ['out', '2026-12-06', 80, '自己的分類', '貼紙']], 2]);
      await p.S(({ L }) => { L.save({ amount: 120, title: '=1+1', category: 'food' }); }); const [d] = await Promise.all([p.waitForEvent('download'), p.S(({ I }) => { I.exportCSV(); })]), { readFileSync } = await import('node:fs'), t = readFileSync(await d.path(), 'utf8'); assert.match(d.suggestedFilename(), /^收支-.*\.csv$/); assert.match(t, /支出,餐飲,'=1\+1,120,TWD/);
    }),
    T('分類：改名、換順序後舊帳還認得；首頁小工具可以遮住金額', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { L.save({ amount: 50, category: 'food', title: '' }); L.save({ amount: 60, category: '自動化寫的', title: '' }); }); await p.S(({ L }) => L.setCats('out', L.cats('out').map((c) => (c.id === 'food' ? { ...c, name: '吃飯' } : c)))); await wait(p); assert.match(await p.locator('.le-main').textContent(), /吃飯[\s\S]*自動化寫的|自動化寫的[\s\S]*吃飯/);
      const w = await p.S(async ({ G }) => { const { month } = await import('/chizu/modules/ledger/widgets.mjs'), a = month.line().text; G.set('ledger.veil', true); const b = month.line().text; G.set('ledger.veil', undefined); return [a, b]; }); assert.match(w[0], /110/); assert.doesNotMatch(w[1], /110/); await btn(p, '找收支').click(); await p.getByRole('searchbox').fill('自動化'); await wait(p); assert.equal(await p.locator('.le-row').count(), 1);
    })
  ].filter(Boolean));
});
