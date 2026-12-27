// 收支的共同帳本、上鎖、加密備份、AI 權限。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const LM = 'modules/ledger/', MODS = { S: 'core/store.mjs', L: LM + 'data.mjs', R: 'core/registry.mjs', T: 'core/time.mjs', G: 'core/settings.mjs', P: 'ai/rules.mjs', X: LM + 'tools.mjs', B: LM + 'split.mjs', K: LM + 'lock.mjs', Y: LM + 'books.mjs', Z: LM + 'safe.mjs' };
await withTestCases(async ({ open }) => {
  const wire = (p) => { p.setDefaultTimeout(6000); p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; return (${fn})({ ...m, a: ${JSON.stringify(a ?? null)} }); })`); p.all = (kind = 'expense') => p.S(({ S, a }) => S.all(a), kind); return p; };
  const start = async (size = 'desktop', hash = '#/ledger', seed) => { const p = wire(await open({ size, path: '/chizu/#/today', clock: '14:00' })); await p.waitForSelector('.cz-page'); await p.waitForTimeout(600); if (seed) p.id = await p.S(seed); await p.evaluate((h) => { location.hash = h; }, hash); if (hash.startsWith('#/ledger')) await p.waitForSelector('.le, .cz-lock'); return p; };
  const wait = (p, ms = 350) => p.waitForTimeout(ms), btn = (p, name, o) => p.getByRole('button', { name, ...o }), page = (p) => p.locator('.cz-pb').first().textContent();
  const TRIP = ({ S }) => { const b = S.create('lbook', { title: '京都', currency: 'TWD', me: 'm1', members: [{ id: 'm1', name: '米米' }, { id: 'm2', name: '小魚' }, { id: 'm3', name: '阿哲' }], count: true }), D = new Date().toLocaleDateString('sv'), X = (title, amount, payer, parts = { m1: 1, m2: 1, m3: 1 }) => S.create('expense', { type: 'out', title, amount, currency: 'TWD', category: 'trip', account: null, date: D, split: { mode: 'even', parts }, payer, bookId: b.id }); X('民宿', 9000, 'm1'); X('晚餐', 3000, 'm2'); X('和菓子', 600, 'm1', { m1: 1, m2: 1 }); return b.id; };

  await Promise.all([
    T('共同帳本：開一本、記一筆、最少次數結清、我的收支只算我那份、可以不算進去', async () => {
      const p = await start('phone', '#/ledger/books'); await btn(p, '開一本').first().click(); await wait(p, 600); const f = p.locator('.le-form'); await f.getByRole('textbox', { name: '名稱' }).fill('家裡'); await f.getByRole('textbox', { name: '我的名字' }).fill('米米'); await f.getByRole('textbox', { name: '第 1 個人' }).fill('媽媽'); assert.deepEqual(await overflow(p), []); await btn(p, '開始記').click(); await wait(p, 700); assert.match(await p.evaluate(() => location.hash), /#\/ledger\/book\//); assert.match(await page(p), /還沒有紀錄/);
      await btn(p, '記一筆').first().click(); await wait(p, 600); for (const k of '400') await p.getByRole('group', { name: '數字鍵' }).getByRole('button', { name: k, exact: true }).click(); await p.getByRole('radio', { name: '日用' }).click(); await btn(p, '記下來').click(); await wait(p, 600); const [e] = await p.all(); assert.ok(e.bookId); assert.equal(Object.keys(e.split.parts).length, 2, '帳本裡預設大家平分'); assert.match(await page(p), /媽媽要給我/); assert.match(await page(p), /\$200/); assert.deepEqual(p.errors, []);
      const q = await start('desktop', '#/ledger', TRIP), r = await q.S(({ B, L, a }) => { const b = B.bookOf(a), { net } = B.balances(L.pick({ book: a }), (e, n) => L.inCur(e, n, 'TWD')); return [Object.fromEntries(net), B.settleUp(net), L.total(L.pick({})).out]; }, q.id); assert.deepEqual(r[0], { m1: 5300, m2: -1300, m3: -4000 }); assert.deepEqual(r[1], [{ from: 'm3', to: 'm1', amount: 4000 }, { from: 'm2', to: 'm1', amount: 1300 }]); assert.equal(r[2], 4300);
      await q.S(({ S, a }) => S.update(a, { count: false }), q.id); assert.equal(await q.S(({ L }) => L.total(L.pick({})).out), 0); assert.match(await q.S(({ L, a }) => L.total(L.pick({ book: a })).n + '', q.id), /3/); assert.deepEqual(q.errors, []);
    }),
    T('共同帳本交換檔案：不含帳戶和收據；兩邊合起來不重複；刪掉的跟著刪；只能看的不能改', async () => {
      const a = await start('desktop', '#/ledger', TRIP), pack = (role) => a.S(({ Y, S, a: x }) => { for (const e of S.all('expense')) if (!e.receipt) S.update(e.id, { receipt: 'blob_x', account: 'account_mine' }); return JSON.stringify(Y.packBook(x[0], x[1])); }, [a.id, role]), f1 = await pack('edit'); assert.doesNotMatch(f1, /blob_x|account_mine|"count"|"guard"/);
      const b = await start('phone', '#/ledger/books'), give = async (p, t) => { await p.evaluate(() => { location.hash = '#/ledger/books'; }); await wait(p, 500); const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn(p, '匯入別人給的').click()]); await fc.setFiles({ name: '帳本.json', mimeType: 'application/json', buffer: Buffer.from(t) }); await wait(p, 700); const ok=btn(p,'確認匯入'); if(await ok.count()){await ok.click();await wait(p,400);} };
      await give(b, f1); await btn(b, /小魚/).click(); await wait(b, 700); assert.equal((await b.all()).length, 3); assert.match(await page(b), /我要給米米[\s\S]*\$1,300/, '匯入的人看到的「我」是小魚'); await b.S(({ S, a }) => { S.create('expense', { type: 'out', title: '車票', amount: 900, currency: 'TWD', category: 'move', account: null, date: new Date().toLocaleDateString('sv'), split: { mode: 'even', parts: { m1: 1, m2: 1, m3: 1 } }, payer: 'm2', bookId: a }); const x = S.all('expense').find((e) => e.title === '和菓子'); S.remove(x.id); }, a.id); await wait(b, 60);
      const f2 = await b.S(({ Y, a }) => JSON.stringify(Y.packBook(a, 'edit')), a.id); await give(a, f2); assert.deepEqual((await a.all()).map((e) => e.title).sort(), ['晚餐', '民宿', '車票'].sort()); assert.equal((await a.all()).find((e) => e.title === '民宿').receipt, 'blob_x', '自己的收據還在'); assert.equal((await a.all('lbook'))[0].me, 'm1'); await give(a, f2); assert.equal((await a.all()).length, 3);
      const c = await start('desktop', '#/ledger/books'); await give(c, await pack('view')); await btn(c, /阿哲/).click(); await wait(c, 700); assert.match(await page(c), /只能看/); assert.equal(await btn(c, '記一筆').count(), 0); assert.equal(await btn(c, '還了').count(), 0); await give(c, '{"a":1}'); assert.match(await c.locator('.cz-toasts, .cz-toast').first().textContent(), /不是共同帳本/);
      const bad = await c.S(({ Y }) => { const x = Y.cleanBook({ app: 'chizu-ledger', role: 'edit', book: { id: 'lbook_1', title: '<img src=x>', members: [{ id: 'a', name: '甲' }, { id: 'b', name: '乙' }] }, list: [{ id: 'expense_ok12', type: 'out', amount: 5, date: '2026-01-02', split: { parts: { a: 1, z: 9 } } }, { id: '../x', type: 'out', amount: 5, date: '2026-01-02', split: { parts: { a: 1 } } }, { id: 'expense_bad1', type: 'out', amount: -5, date: '2026-01-02', split: { parts: { a: 1 } } }] }); return [x.list.length, x.bad, x.list[0].split.parts, /[<>]/.test(x.title)]; }); assert.deepEqual(bad, [1, 2, { a: 1 }, false]); for (const p of [a, b, c]) assert.deepEqual(p.errors, []);
    }),
    T('上鎖：重開要密碼、太好猜的不收、首頁和工具都看不到、還是可以記新的、離開會再鎖', async () => {
      const p = await start('phone', '#/ledger', ({ L, G, S }) => { G.set('home.phone', undefined); return L.save({ title: '秘密晚餐', amount: 4321, category: 'food' }).id; }); assert.deepEqual(await p.S(({ K }) => ['1111', '1234', '12', '9876', '2580'].map((x) => !!K.weak(x))), [true, true, true, true, false]);
      await p.evaluate(() => import('/chizu/modules/ledger/safe.mjs').then((m) => { m.openSafe(); })); await wait(p, 600); await p.getByRole('switch', { name: '上鎖' }).click(); await wait(p, 600); await p.getByRole('textbox', { name: '密碼' }).or(p.locator('.cz-sheet input[type=password]')).first().fill('2580'); await p.locator('.cz-sheet input[type=password]').last().fill('2580'); await btn(p, '設定', { exact: true }).click(); await wait(p, 1500); assert.equal(await p.S(({ K }) => K.lock.value.on), true);
      assert.equal(await p.S(async () => { const { db } = await import('/chizu/core/db.mjs'); return JSON.stringify(await (db.kvGet || (await import('/chizu/core/db.mjs')).kvGet)('ledger.lock')).includes('2580'); }), false, '不存密碼本身'); await p.reload(); wire(p); await p.waitForSelector('.le-gate', { timeout: 30000 }); assert.ok(await p.locator('.le-gate').count()); assert.doesNotMatch(await p.locator('body').textContent(), /秘密晚餐|4,321/); assert.deepEqual(await overflow(p), []);
      const t = await p.S(async ({ X, L, a }) => { const go = async (n, v) => { try { return (await X.ledgerTools.find((x) => x.name === n).run(v)).message; } catch (e) { return '✕' + e.message; } }; return [await go('list_expenses', {}), await go('spending_summary', {}), await go('update_expense', { id: a, amount: 1 }), await go('create_expense', { amount: 50, title: '水' }), L.fmt(100)]; }, p.id); assert.match(t[0], /^✕收支上鎖了/); assert.match(t[1], /^✕/); assert.match(t[2], /^✕/); assert.match(t[3], /^記下|水/); assert.equal(t[4], '$••••');

      const sealed=await p.S(async({X,L,S,a})=>{
        const run=(args,source='user')=>X.ledgerTools.find(x=>x.name===(args.items?'create_expenses':'create_expense')).run(args,{source});
        const row={amount:19,title:'文具',category:'study'};
        const before=S.all('expense').length;
        const choices=[()=>run(row,'ai'),()=>run(row,'flow'),()=>run({...row,account:'銀行'}),()=>run({...row,id:a}),
          ()=>run({items:[row,{...row,bookId:'book'}]}),()=>run({items:[row,{...row,amount:-2}]}),()=>L.save(row)];
        let n=0;
        for(const f of choices){try{await f();}catch{n++;}}
        const changes=S.all('expense').length-before;
        const result=await run({items:[row,{amount:43,type:'in',title:'零用'}]});
        const rows=S.all('expense').filter(e=>e.title==='文具'||e.title==='零用');
        return [n,changes,result,rows.length,rows.every(e=>!e.account&&!e.to&&!e.bookId&&!L.readable(e)),S.get(a).amount];
      },p.id);
      assert.deepEqual(sealed,[7,0,{message:'記下 2 筆收支'},2,true,4321]);
      const pin = p.getByRole('textbox', { name: '密碼' }).or(p.locator('.le-gate input')).first(); await pin.fill('0000'); await btn(p, '打開', { exact: true }).click(); await wait(p, 900); assert.match(await p.locator('.le-gate').textContent(), /密碼不對/); await pin.fill('2580'); await btn(p, '打開', { exact: true }).click(); await wait(p, 1200); assert.equal(await p.locator('.le-gate').count(), 0); assert.match(await page(p), /秘密晚餐/);
      await p.S(({ K }) => K.close()); await wait(p); assert.ok(await p.locator('.le-gate').count()); for (let i = 0; i < 5; i++) await p.S(({ K }) => K.tryPin('5555')); assert.match(await p.S(({ K }) => K.tryPin('2580').then(() => 'in', (e) => e.message)), /等 \d+ 秒再試/, '錯五次要等'); await p.evaluate((id) => { location.hash = '#/ledger/' + id; }, p.id); await wait(p, 600); assert.equal(await p.locator('.le-form, .le-amt').count(), 0, '鎖著不能用網址打開一筆'); assert.deepEqual(p.errors, []);
    }),
    T('首頁小工具上鎖後不露出金額和名稱', async () => {
      const p = await start('desktop', '#/today', ({ L, G }) => { L.save({ title: '秘密晚餐', amount: 4321, category: 'food' }); L.saveSub(null, { type: 'out', title: '祕密房租', amount: 9876, category: 'home', every: { unit: 'month', n: 1 }, start: new Date(Date.now() + 2 * 864e5).toLocaleDateString('sv'), auto: true }); }), W = () => p.evaluate(async () => { const m = await import('/chizu/modules/ledger/widgets.mjs'), { render, html } = await import('/chizu/core/lib.mjs'), out = []; for (const k of ['month', 'recent', 'next', 'fund']) for (const size of ['s', 'm', 'l']) { const d = document.createElement('div'); render(html`<${m[k]} size=${size} />`, d); out.push(d.textContent, JSON.stringify(m[k].line?.() || '')); render(null, d); } return out.join('|'); });
      assert.match(await W(), /秘密晚餐/); await p.S(async ({ K }) => { await K.setPin('2580'); K.close(); }); const t = await W(); assert.doesNotMatch(t, /秘密晚餐|祕密房租|4,321|4321|9,876|9876/); assert.match(t, /上鎖/); assert.deepEqual(p.errors, []);
    }),
    T('單獨鎖一本共同帳本：明細看不到內容，進去要再解一次', async () => {
      const p = await start('desktop', '#/ledger', TRIP);
      await p.S(async ({ K, S, a }) => { await K.setPin('2580'); S.update(a, { guard: true }); }, p.id);
      await wait(p);
      assert.doesNotMatch(await p.locator('.le-day').first().textContent(), /民宿|晚餐/);
      await p.evaluate((id) => { location.hash = '#/ledger/book/' + id; }, p.id);
      const gate = p.locator('.le-gate');
      await gate.waitFor();
      assert.match(await page(p), /這本帳上鎖了/);
      assert.doesNotMatch(await page(p), /民宿|晚餐/);
      await gate.locator('input').fill('2580');
      await btn(p, '打開', { exact: true }).click();
      await gate.waitFor({ state: 'detached' });
      // 解鎖畫面消失時，帳本模組可能還在載入。
      await p.locator('.le-day').first().waitFor();
      assert.match(await page(p), /民宿/);
      assert.deepEqual(p.errors, []);
    }),
    T('加密備份：密碼不對打不開、還原把刪掉的加回來、比較新的不會被蓋掉', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { const a = L.saveAcc(null, { title: '現金', type: 'cash', now: 777 }); return [L.save({ title: '早餐', amount: 55, category: 'food', account: a.id }).id, L.save({ title: '午餐', amount: 120, category: 'food', account: a.id }).id]; });
      const r = await p.S(async ({ Z, S, a }) => { const b = await Z.sealAll('correct horse'), txt = new TextDecoder('latin1').decode(b), leak = /expense|chizu-ledger/.test(txt); let bad = ''; try { await Z.openAll(b, 'wrong password'); } catch (e) { bad = e.message; } S.remove(a[0]); await new Promise((x) => setTimeout(x, 20)); S.update(a[1], { amount: 130 }); const j = await Z.openAll(b, 'correct horse'), n = Z.putAll(j); return { leak, bad, n, gone: !!S.get(a[0])?.deletedAt, keep: S.get(a[1]).amount, list: S.all('expense').length }; }, p.id);
      assert.equal(r.leak, false); assert.ok(r.bad); assert.equal(r.gone, false); assert.equal(r.keep, 130); assert.equal(r.list, 2); await p.evaluate(() => import('/chizu/modules/ledger/safe.mjs').then((m) => { m.openSafe(); })); await wait(p, 500); await btn(p, '做一份備份').click(); await wait(p, 500); const s = p.locator('.cz-sheet').last(); await s.locator('input').first().fill('short'); await btn(s, '加密並存檔').click(); await wait(p); assert.match(await s.textContent(), /至少 8 個字/); await s.locator('input').first().fill('correct horse'); await s.locator('input').last().fill('correct horse'); const [d] = await Promise.all([p.waitForEvent('download'), btn(s, '加密並存檔').click()]); assert.match(d.suggestedFilename(), /^收支備份-.*\.chizu$/); assert.doesNotMatch(readFileSync(await d.path(), 'latin1'), /chizu-ledger/); assert.deepEqual(p.errors, []);
    }),
    T('AI 預設讀不到也改不了；好幾筆用說的先問', async () => {
      const p = await start('desktop', '#/ledger', ({ L }) => { L.save({ title: '咖啡', amount: 85, category: 'drink' }); L.saveSub(null, { as: 'sub', type: 'out', title: 'Netflix', amount: 390, category: 'fun', every: { unit: 'month', n: 1 }, start: new Date(Date.now() + 9 * 864e5).toLocaleDateString('sv'), auto: true }); });
      const r = await p.S(async ({ R, S }) => { const out = {}; for (const [n, a] of [['list_recurring', {}], ['list_expenses', {}], ['refund_expense', { id: S.all('expense')[0].id }], ['add_saving', { goal: 'x', amount: 1 }], ['create_expenses', { items: [{ amount: 1 }] }]]) out[n] = await R.runTool(n, a, { source: 'ai', confirm: async () => null }).then(() => 'ran', (e) => e.name + e.message); return [out, S.all('expense').length]; }); for (const [k, v] of Object.entries(r[0])) assert.notEqual(v, 'ran', k); assert.equal(r[1], 1);
      const say = (t) => p.S(async ({ P, a }) => { const x = (await P.plan(a))[0]; return x && [x.tool.name, x.args]; }, t); assert.deepEqual(await say('早餐 55、昨天計程車 230'), ['create_expenses', { items: [{ amount: 55, title: '早餐', category: 'food', ...((await p.S(({ L }) => L.useAcc())) && {}) }, { amount: 230, title: '計程車', category: 'move', date: await p.S(({ T }) => T.addDays(T.today(), -1)) }] }]); assert.deepEqual(await say('有哪些訂閱'), ['list_recurring', { kind: 'sub' }]); const no = await say('明天早上 9 點開會、下午 3 點看牙'); assert.ok(!no || no[0] !== 'create_expenses', JSON.stringify(no)); assert.deepEqual(p.errors, []);
    })
  ].filter(Boolean));
});
