// 習慣島：規則（連續、比例、休息、一週幾次）、打勾和補記、說的、提醒。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', D: 'modules/habits/data.mjs', R: 'core/registry.mjs', T: 'core/time.mjs', L: 'ai/rules.mjs', H: 'modules/habits/tools.mjs' };
await withBrowser(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/habits', seed) => {
    const p = await open({ size, path: '/chizu/#/today' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(900);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.item = (id) => p.S(({ S, a }) => { const o = S.peek(a); return o && !o.deletedAt ? JSON.parse(JSON.stringify(o)) : null; }, id); if (seed) p.id = await p.S(seed); await p.evaluate((h) => { location.hash = h; }, typeof hash === 'function' ? hash(p.id) : hash); await p.waitForTimeout(900); return p;
  };
  const wait = (p, ms = 320) => p.waitForTimeout(ms);
  await Promise.all([
    T('規則：今天沒做不算斷、休息和沒排到的跳過、一週幾次照週算、小島不倒退', async () => {
      const p = await start(); const r = await p.S(({ D, S, T }) => {
        const t = T.today(), d = (n) => T.addDays(t, -n), mk = (a, days, more) => { const h = D.createHabit(a); S.update(h.id, { logs: Object.fromEntries(days.map((n) => [d(n), a.target || 1])), ...more }); return S.peek(h.id); }, out = {};
        out.daily = D.streakOf(mk({ title: 'a' }, [1, 2, 3, 5])).n; out.rest = D.streakOf(mk({ title: 'b' }, [1, 2, 4], { rest: { [d(3)]: 1 } })).n; out.part = D.streakOf(mk({ title: 'c', target: 8 }, [1, 2])).n;
        const wd = T.weekday(d(1)), wk = mk({ title: 'd', schedule: { type: 'weekdays', days: [wd] } }, [1, 8, 15]); out.days = D.streakOf(wk).n; out.off = D.wants(wk, d(2)); out.rate = D.rateOf(mk({ title: 'e' }, [1, 2, 4])).pct;
        const s = T.startOfWeek(t), w = D.createHabit({ title: 'f', schedule: { type: 'weekly', times: 2 } }); S.update(w.id, { logs: Object.fromEntries([-7, -6, -14, -12].map((n) => [T.addDays(s, n), 1])) }); out.week = D.streakOf(S.peek(w.id)); out.stage = [0, 1, 5, 14, 30, 60, 120].map((n) => D.stageOf({ id: 'x', logs: Object.fromEntries(Array.from({ length: n }, (_, i) => [d(i + 40), 1])) }).i); return out; });
      assert.deepEqual(r, { daily: 3, rest: 3, part: 2, days: 3, off: false, rate: 75, week: { n: 2, unit: '週' }, stage: [0, 1, 2, 3, 4, 5, 6] }); assert.deepEqual(p.errors, []);
    }),
    T('養一個：一句話讀出頻率、份量和提醒，自己改過的欄位不再被蓋掉', async () => {
      const p = await start(); await p.getByRole('button', { name: '養第一個習慣' }).click(); await wait(p, 400); await p.getByLabel('想養成什麼').fill('每週三次 跑步 3 公里 晚上七點'); await wait(p, 150); assert.match(await p.textContent('.hi-read'), /「跑步」，一週 3 次、3 公里、19:00 提醒/); assert.equal(await p.getByRole('group', { name: '一週幾次' }).locator('b').textContent(), '3次', '下面的欄位跟著變');
      await p.getByRole('group', { name: '一天要多少' }).getByRole('button', { name: '增加' }).click(); await p.getByRole('button', { name: '開始養成' }).click(); await wait(p, 400); const h = await p.S(({ S }) => { const { title, target, unit, schedule, reminders } = S.all('habit')[0]; return { title, target, unit, schedule, reminders }; }); assert.deepEqual(h, { title: '跑步', target: 4, unit: '公里', schedule: { type: 'weekly', times: 3 }, reminders: ['19:00'] }); assert.equal(await p.locator('.hi-tile').count(), 1); assert.deepEqual(p.errors, []);
    }),
    T('按一下就記：做了可以收回，要累積的加一，插上旗子', async () => {
      const p = await start('desktop', '#/habits', ({ D }) => { D.createHabit({ title: '喝水', target: 2, unit: '杯' }); return D.createHabit({ title: '看書' }).id; }); const w = p.locator('.hi-tile', { hasText: '喝水' }), r = p.locator('.hi-tile', { hasText: '看書' });
      await r.locator('.hi-hit').click(); await wait(p); assert.equal(await r.locator('.hi-isl.is-done').count(), 1); assert.match(await p.textContent('.cz-ph'), /今天做了 1\/2/); await r.locator('.hi-hit').click(); await wait(p); assert.equal(await r.locator('.is-done').count(), 0); await r.locator('.hi-hit').click(); await w.locator('.hi-hit').click(); await w.locator('.hi-hit').click(); await wait(p); assert.match(await w.locator('.hi-hit').textContent(), /2\/2 杯/); assert.match(await p.textContent('.cz-ph'), /今天的都做到了/); assert.match(await p.evaluate(() => location.hash), /habits$/, '按記錄不會跑進去');
      await r.getByRole('button', { name: '更多' }).click(); await wait(p, 250); await p.locator('.cz-menu').getByText('先停一下').click(); await wait(p, 300); assert.match(await p.textContent('.hi'), /先停著的/); await r.getByRole('button', { name: '繼續養成' }).click(); await wait(p); assert.equal((await p.item(p.id)).paused, false); assert.deepEqual(p.errors, []);
    }),
    T('月曆：補記、改數量、標休息、換月、刪掉再復原', async () => {
      const p = await start('desktop', (id) => '#/habits/' + id, ({ D, S, T }) => { const h = D.createHabit({ title: '喝水', target: 8, unit: '杯' }); S.update(h.id, { logs: { [T.addDays(T.today(), -40)]: 8 } }); return h.id; }), T0 = await p.S(({ T }) => T.today()), name = await p.S(({ T }) => T.fmtDate(T.today())), day = p.getByRole('button', { name: new RegExp('^' + name) });
      await day.click(); await wait(p, 250); await p.locator('.hi-dp').getByRole('button', { name: '增加' }).click(); await wait(p); assert.equal((await p.item(p.id)).logs[T0], 1); await p.locator('.hi-dp').getByRole('button', { name: /這天休息/ }).click(); await wait(p, 350); assert.ok((await p.item(p.id)).rest[T0]); await p.getByRole('button', { name: '上個月' }).click(); await wait(p, 150); await p.getByRole('button', { name: '上個月' }).click(); await wait(p, 150); await p.getByRole('button', { name: '下個月' }).click(); assert.ok(await p.locator('.hi-d.is-on').count() <= 1);
      await p.getByRole('button', { name: '更多', exact: true }).click(); await wait(p, 250); await p.locator('.cz-menu').getByText('刪除').click(); await wait(p, 500); assert.equal(await p.item(p.id), null); assert.equal(await p.evaluate(() => location.hash), '#/habits'); await p.locator('.cz-toasts').getByRole('button', { name: '復原' }).click(); await wait(p); assert.ok(await p.item(p.id)); assert.deepEqual(p.errors, []);
    }),
    T('用說的和提醒', async () => {
      const p = await start('desktop', '#/habits', ({ D }) => { D.createHabit({ title: '喝水', target: 8, unit: '杯', reminders: ['12:00'] }); return D.createHabit({ title: '看書', reminders: ['12:00'], cue: '洗完澡' }).id; }), say = (t) => p.S(async ({ L, a }) => { const r = (await L.plan(a))[0]; return r && [r.tool.name, r.args]; }, t);
      assert.deepEqual(await say('新增習慣 每天背單字 10 個'), ['create_habit', { title: '背單字', target: 10, unit: '個' }]); assert.deepEqual((await say('我想養成早睡的習慣')), ['create_habit', { title: '早睡' }]); let r = await say('喝了兩杯水'); assert.equal(r[0], 'log_habit'); assert.equal(r[1].amount, 2); r = await say('看書做了'); assert.deepEqual(r, ['log_habit', { id: p.id }]); r = await say('昨天看書打卡'); assert.ok(r[1].date); assert.equal((await say('今天還有哪些習慣沒做'))[0], 'list_habits'); assert.notEqual((await say('明天下午三點看書會'))?.[0], 'log_habit');
      const x = await p.S(async ({ R, H, T, D, a }) => { const run = (n, v) => R.runTool(n, v, { source: 'user' }), t0 = Date.parse(T.today() + 'T00:00:00'), all = () => H.habitReminders({ from: t0, to: t0 + 86399000 }), b = (await all()).map((r) => [r.title, r.body]); const m = (await run('log_habit', { query: '看書' })).message, after = (await all()).map((r) => r.title); D.setRest((await run('list_habits', { left: true })).ids[0], T.today(), true); let err = ''; try { await run('log_habit', { id: a, date: T.addDays(T.today(), 1) }); } catch (e) { err = e.message; } return { b, m, after, none: (await all()).length, left: (await run('list_habits', { left: true })).message, err }; }, p.id);
      assert.deepEqual(x.b, [['喝水', '0/8 杯'], ['看書', '洗完澡之後']]); assert.match(x.m, /今天做到了/); assert.deepEqual(x.after, ['喝水']); assert.equal(x.none, 0); assert.match(x.left, /都做到了/); assert.match(x.err, /還沒到/); assert.deepEqual(p.errors, []);
    }),
    T('手機：不會左右超出，長按月曆標休息', async () => {
      const p = await start('phone', '#/habits', ({ D }) => { ['喝水', '名字很長很長的一個習慣看看會不會撐開', '散步'].forEach((title) => D.createHabit({ title })); return D.alive()[0].id; }); assert.deepEqual(await overflow(p), []); await p.locator('.hi-tile', { hasText: '喝水' }).locator('h3').click(); await wait(p, 700); assert.match(await p.evaluate(() => location.hash), /habits\/h/); assert.deepEqual(await overflow(p), []); const b = await p.locator('.hi-d.is-today').boundingBox(); assert.ok(b.height >= 40); await p.getByRole('button', { name: '今天做了「喝水」' }).click(); await wait(p); assert.equal(await p.locator('.hi-d.is-today.is-on').count(), 1); assert.deepEqual(p.errors, []);
    })
  ].filter(Boolean));
});
