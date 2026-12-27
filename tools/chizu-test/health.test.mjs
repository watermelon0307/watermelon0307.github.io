// 健康管理：杯子、夜晚、天氣、藥單、看診、趨勢、用說的、提醒不寫出名稱、AI 和搜尋讀不到。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', H: 'modules/health/data.mjs', R: 'core/registry.mjs', T: 'core/time.mjs', L: 'ai/rules.mjs', G: 'core/settings.mjs', X: 'modules/health/tools.mjs', Q: 'core/search.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/health', seed, more) => {
    const p = await open({ size, path: '/chizu/#/today', clock: '14:00', ...more }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(700);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.say = (t) => p.S(async ({ L, a }) => { const r = (await L.plan(a))[0]; return r && [r.tool.name, r.args]; }, t); p.all = (kind = 'health') => p.S(({ S, a }) => S.all(a).map(({ id, kind, createdAt, updatedAt, rev, ...o }) => o), kind);
    if (seed) p.id = await p.S(seed); await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(800); return p;
  };
  const wait = (p, ms = 300) => p.waitForTimeout(ms), btn = (p, name, o) => p.getByRole('button', { name, ...o });
  await Promise.all([
    T('飲水：一杯一杯加、點杯子直接到那裡、減掉、一天只有一筆、可以復原', async () => {
      const p = await start(), ml = () => p.S(({ H, T }) => H.waterOn(T.today())); await btn(p, '一杯', { exact: true }).click(); await btn(p, '一杯', { exact: true }).click(); await wait(p); assert.equal(await ml(), 500); await btn(p, '喝到第 6 杯').click(); await wait(p); assert.equal(await ml(), 1500); assert.equal(await p.locator('.he-cups [aria-pressed=true]').count(), 6);
      await btn(p, '少一杯').click(); await wait(p); assert.equal(await ml(), 1250); const l = (await p.all()).filter((o) => o.type === 'water'); assert.equal(l.length, 1); assert.ok(l[0].log.length); await p.keyboard.press('Control+z'); await wait(p); assert.equal(await ml(), 1500);
    }),
    T('睡眠：照平常的一鍵記、拖兩端改時間、睡得怎樣；心情點天氣、補一句', async () => {
      const p = await start(), z = () => p.S(({ H, T }) => { const o = H.one('sleep', T.today()); return o && [o.start, o.end, o.value, o.q]; }); await btn(p, '記下來').click(); await wait(p); const a = await z(); assert.equal(a[2], await p.S(({ H, a }) => H.sleepSpan(...a), a.slice(0, 2)));
      const g = p.locator('.he-grip').last(), b = await g.boundingBox(); await p.mouse.move(b.x + 22, b.y + 22); await p.mouse.down(); await p.mouse.move(b.x + 72, b.y + 22, { steps: 6 }); await p.mouse.up(); await wait(p); const c = await z(); assert.ok(c[2] > a[2], `${a} → ${c}`); assert.equal(c[0], a[0]);
      await p.getByRole('radio', { name: '睡得好' }).click(); await wait(p); assert.equal((await z())[3], 3); await p.getByRole('radio', { name: '不錯' }).click(); await wait(p); await p.locator('.he-note').fill('出太陽了'); await p.locator('.he-note').blur(); await wait(p); const m = (await p.all()).filter((o) => o.type === 'mood'); assert.equal(m.length, 1); assert.equal(m[0].value, 4); assert.equal(m[0].note, '出太陽了');
      await p.evaluate(() => { location.hash = '#/journal'; }); await wait(p, 900); assert.equal(await p.getByRole('button', { name: '心情：不錯，貼一張臉' }).count(), 1, '手帳看得到那天的心情');
    }),
    T('用藥：新增、待確認、勾了記時間、這次不吃；提醒預設不寫出名稱', async () => {
      const p = await start('desktop', '#/health?med='); await p.getByRole('textbox', { name: '名稱' }).fill('鐵劑'); await p.getByRole('textbox', { name: '份量' }).fill('一顆'); await btn(p, '加進來').click(); await wait(p, 500); const m = (await p.all('med'))[0]; assert.equal(m.title, '鐵劑'); assert.ok(m.times.length);
      await p.S(({ S }) => S.update(S.all('med')[0].id, { times: ['08:00', '21:00'] })); await wait(p); assert.match(await p.locator('.he-med').textContent(), /2 次待確認/); await p.getByRole('checkbox', { name: /08:00/ }).click(); await wait(p); assert.match(await p.locator('.he-med').textContent(), /1 次待確認/); assert.equal((await p.all('med'))[0].logs[await p.S(({ T }) => T.today())]['08:00'], '14:00');
      const r = await p.S(async ({ X, G }) => { const at = { from: Date.now(), to: Date.now() + 864e5 }, a = (await X.healthReminders(at)).filter((x) => x.key.startsWith('med:')); G.set('health.names', true); const b = (await X.healthReminders(at)).filter((x) => x.key.startsWith('med:')); return [a.map((x) => x.title), b[0].title]; }); assert.ok(r[0].length && r[0].every((t) => t === '該用藥了'), JSON.stringify(r)); assert.match(r[1], /鐵劑/);
    }),
    T('看診：新增、排進日程、要問的事可以勾；過了的留著', async () => {
      const p = await start('desktop', '#/health/visits?visit='); const box = p.locator('.he-form'); await box.getByRole('textbox', { name: '看什麼' }).fill('回診'); await box.getByRole('textbox', { name: '在哪裡' }).fill('市立醫院'); await btn(p, '加進來').click(); await wait(p, 600); const v = (await p.all()).filter((o) => o.type === 'visit'); assert.equal(v.length, 1); assert.equal(v[0].title, '回診'); assert.equal(await p.locator('.he-visit').count(), 1);
      await p.S(({ S, T }) => { S.create('health', { type: 'visit', title: '健檢', date: T.addDays(T.today(), -30), time: null }); }); await wait(p); assert.match(await p.locator('.he-visits').textContent(), /看過的[\s\S]*健檢/);
    }),
    T('用說的：各種講法記對；問句、提醒、別的事不亂記', async () => {
      const p = await start('desktop', '#/health', ({ S, T }) => S.create('med', { title: '維他命 D', times: ['08:00'], start: T.addDays(T.today(), -3), logs: {} }).id), name = async (t) => (await p.say(t))?.[0];
      assert.deepEqual(await p.say('喝了一杯水'), ['log_health', { type: 'water', value: 250 }]); assert.deepEqual((await p.say('體重 52.3'))[1], { type: 'weight', value: 52.3 }); const z = (await p.say('昨晚 12 點睡，早上 7 點起'))[1]; assert.equal(z.type, 'sleep'); assert.deepEqual([z.start, z.end], ['00:00', '07:00']); assert.equal((await p.say('今天心情很好'))[1].type, 'mood'); assert.equal((await p.say('血壓 118/76'))[1].low, 76); assert.equal(await name('吃了維他命 D'), 'take_medicine');
      for (const t of ['提醒我喝水', '明天下午三點看牙醫', '睡前讀書 20 分鐘', '買感冒藥']) assert.notEqual(await name(t), 'log_health', t); assert.equal(await name('這週睡多久'), 'read_health');
      const r = await p.S(async ({ R, H, T }) => { const run = (n, a) => R.runTool(n, a, { source: 'user' }); await run('log_health', { type: 'water', value: 300 }); await run('log_health', { type: 'sleep', start: '23:30', end: '07:00' }); await run('take_medicine', {}); let bad = ''; try { await run('log_health', { type: 'weight', value: 5200 }); } catch (e) { bad = e.message; } return [H.waterOn(T.today()), H.one('sleep', T.today()).value, H.waitingDoses(T.today()).length, bad, (await run('read_health', { days: 1 })).message]; }); assert.deepEqual(r.slice(0, 3), [300, 450, 0]); assert.match(r[3], /體重要在/); assert.match(r[4], /飲水[\s\S]*300/);
    }),
    T('AI 預設讀不到也改不了；搜尋不會找出來', async () => {
      const p = await start('desktop', '#/health', ({ S, T }) => { S.create('health', { type: 'ache', what: '秘密頭痛', value: 2, date: T.today() }); S.create('med', { title: '秘密藥', times: ['08:00'], logs: {} }); return ''; });
      const r = await p.S(async ({ R, Q }) => { const l = []; for (const [n, a] of [['read_health', {}], ['log_health', { type: 'water', value: 200 }], ['take_medicine', {}]]) { try { const x = await R.runTool(n, a, { source: 'ai' }); l.push(x?.message || 'ok'); } catch (e) { l.push('擋下'); } } const f = await Q.search('秘密'); return [l, JSON.stringify(f).includes('秘密藥') || JSON.stringify(f).includes('秘密頭痛')]; }); assert.deepEqual(r[0], ['擋下', '擋下', '擋下']); assert.equal(r[1], false); assert.match(await p.locator('.cz-lock').textContent(), /AI 讀不到/);
    }),
    T('趨勢、追蹤哪些、首頁小工具記的是同一筆；手機不左右超出', async () => {
      const p = await start('phone', '#/health', ({ H, T }) => { for (let i = 1; i < 9; i++) { const d = T.addDays(T.today(), -i); H.drink(1000 + i * 100, d); H.setSleep(d, { start: '23:30', end: '07:00' }); H.record('mood', { date: d, value: 1 + (i % 5) }); } return ''; }); assert.deepEqual(await overflow(p), []); await btn(p, '追蹤哪些').click(); await wait(p, 450); await p.getByRole('switch', { name: /體重/ }).click(); await wait(p, 250); await p.keyboard.press('Escape'); await wait(p, 400); assert.equal(await p.locator('.he-row').count(), 0, '體重預設就有，關掉就收起來');
      await p.getByRole('tab', { name: '趨勢' }).click(); await wait(p, 900); assert.deepEqual(await overflow(p), []); assert.equal(await p.locator('.he-chart').count(), 3); assert.equal(await p.locator('.he-sky .ic').count(), 8); await p.getByRole('button', { name: /看多久/ }).click(); await wait(p, 250); await p.locator('.cz-menu').getByText('最近三個月').click(); await wait(p, 500); assert.equal(await p.locator('.he-count li').count(), 5);
      await p.S(({ G }) => G.set('today.show', undefined)); await p.evaluate(() => { location.hash = '#/today'; }); await wait(p, 700); const ok = await p.evaluate(async () => { const { widgets } = await import('/chizu/core/registry.mjs'); return ['day', 'mood', 'water', 'sleep'].every((k) => widgets.has('health.' + k)); }); assert.ok(ok);
    })
  ].filter(Boolean));
});
