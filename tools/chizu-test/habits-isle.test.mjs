// 習慣島的島嶼那一層：十種養成方式、六座島與島民、佈置、種子、休息、自動記錄、計時、管家、參觀與一起養、足跡。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withTestCases, overflow } from './browser.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn)), H = 'modules/habits/';
const MODS = { S: 'core/store.mjs', X: 'core/settings.mjs', D: H + 'data.mjs', W: H + 'world.mjs', T: 'core/time.mjs', R: 'core/registry.mjs', L: 'core/leaf.mjs', C: H + 'coach.mjs', P: H + 'plans.mjs', V: H + 'visit.mjs', G: H + 'together.mjs', Q: H + 'code.mjs', K: H + 'links.mjs', ST: H + 'stats.mjs', F: 'modules/focus/clock.mjs', A: 'ai/rules.mjs' };
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/habits', seed) => {
    const p = await open({ size, path: '/chizu/#/today' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(900);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.X = m.X.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; m.sleep = (ms) => new Promise((r) => setTimeout(r, ms)); m.grow = (o, days, v) => { const h = m.D.createHabit(o); m.S.update(h.id, { logs: Object.fromEntries(days.map((n) => [m.T.addDays(m.T.today(), -n), v ?? o.target ?? 1])) }); return h.id; }; return (${fn})(m); })`);
    if (seed) p.id = await p.S(seed); await p.evaluate((h) => { location.hash = h; }, typeof hash === 'function' ? hash(p.id) : hash); await p.waitForTimeout(900); return p;
  };
  const wait = (p, ms = 320) => p.waitForTimeout(ms);
  await Promise.all([
    T('規則：島民搬來就不走、島只會長大、階段計畫不重來、戒除只記下來、微習慣算一天', async () => {
      const p = await start(); const r = await p.S(async ({ D, S, W, T, grow, L }) => {
        const t = T.today(), out = {}, id = grow({ title: '看書' }, [...Array(12).keys()]); out.isle = W.isleOf(S.peek(id)); out.come = W.settle().map((f) => f.who).sort(); out.size = [W.sizeOf('study'), W.sizeOf('dawn')]; const lv = W.levelOf(); out.lv = [lv.lv > 1, lv.left > 0];
        S.update(id, { logs: {} }); W.settle(); out.stay = W.folkOn('study').length; S.remove([id]); out.still = W.folkOn('study').length;
        const pl = S.peek(grow({ title: '寫作', plan: { days: 7, start: T.addDays(t, -7) } }, [2, 3, 7])); out.plan = [D.planOf(pl).n, D.planOf(pl).over];
        const q = D.createHabit({ title: '睡前不滑手機', quit: true }); const before = L.leaves(); D.slip(q.id); out.slip = [S.peek(q.id).slips[t], D.doneOn(S.peek(q.id), t), L.leaves() - before]; D.setOn(q.id, t, 1); out.kept = D.doneOn(S.peek(q.id), t);
        const y = D.createHabit({ title: '背單字', target: 10, unit: '個', tiny: '看一個單字' }); D.hitTiny(y.id); out.tiny = [D.doneOn(S.peek(y.id), t), S.peek(y.id).small[t]];
        const a = S.peek(grow({ title: '散步' }, [1, 2, 6, 7])); D.goAway({ from: T.addDays(t, -5), to: T.addDays(t, -3), why: '旅行中' }); out.away = D.streakOf(a).n; return out; });
      assert.deepEqual(r, { isle: 'study', come: ['hedgehog', 'owl'], size: [1, 0], lv: [true, true], stay: 2, still: 2, plan: [3, true], slip: [1, false, 0], kept: true, tiny: [true, 1], away: 4 }); assert.deepEqual(p.errors, []);
    }),
    T('自動記錄：健康、專注、待辦、手帳的數字自己進來，刪掉也會跟著回去', async () => {
      const p = await start(); const r = await p.S(async ({ D, S, T, sleep }) => {
        const t = T.today(), mk = (title, link, target, unit) => D.createHabit({ title, link, target, unit, how: 'value' }).id, w = mk('喝水', 'water', 2000, 'ml'), f = mk('專注', 'focus', 30, '分鐘'), k = mk('待辦', 'tasks', 1, '件'), j = mk('手帳', 'journal', 1, '次'); const v = (id) => D.valOn(S.peek(id), t);
        S.create('health', { type: 'water', date: t, value: 1500 }); S.create('session', { type: 'focus', startAt: T.nowISO(), endAt: T.nowISO(), minutes: 35 }); S.create('task', { title: '買菜', status: 'done', doneAt: T.nowISO() }); const e = S.create('journal', { date: t, mood: 'happy', elements: [] }); await sleep(900);
        const one = [v(w), v(f), v(k), v(j)]; S.remove([e.id]); await sleep(900); return { one, two: v(j), done: D.doneOn(S.peek(f), t) }; });
      assert.deepEqual(r, { one: [1500, 35, 1, 1], two: 0, done: true }); assert.deepEqual(p.errors, []);
    }),
    T('計時：從習慣開始專注，做完的分鐘加回習慣', async () => {
      const p = await start('desktop', '#/habits/list', ({ D }) => D.createHabit({ title: '閱讀', target: 15, unit: '分鐘', how: 'timer' }).id); await p.locator('.hi-hit').click(); await wait(p, 500);
      const r = await p.S(async ({ F, D, S, T, X, a, sleep }) => { const n = F.now(), at = [n.minutes, n.habitId === a, n.title]; X.set('focus.now', { ...n, from: Date.now() - 9 * 60000 }); F.finish(); await sleep(400); return { at, v: D.valOn(S.peek(a), T.today()), kept: S.all('session')[0].minutes }; }, p.id); assert.deepEqual(r, { at: [15, true, '閱讀'], v: 9, kept: 9 }); assert.deepEqual(p.errors, []);
    }),
    T('佈置：從箱子擺上去、方向鍵移動、收起來、種下種子、重新整理還在', async () => {
      const p = await start('desktop', '#/habits?build=1', ({ D, L, W }) => { D.createHabit({ title: '看書' }); L.earn('t', 40, '測試'); W.buyDeco('blossom'); }); const items = () => p.S(({ W }) => W.recOf('study').items.length); const n = await items();
      await p.getByRole('button', { name: '擺「花樹」' }).click(); await wait(p); assert.equal(await items(), n + 1); const u = () => p.S(({ W }) => W.recOf('study').items.at(-1).u), a = await u(); await p.locator('.hi-sea canvas').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await wait(p); assert.ok(await u() > a, '往右移了');
      const b = await p.locator('.hi-sea canvas').boundingBox(), spot = await p.S(async ({ W }) => { const { spot, IH } = await import('/chizu/pixel/isle.mjs'), x = W.recOf('study').items.at(-1), c = document.querySelector('.hi-sea canvas'), w = Math.round((c.width / c.height) * IH), [X, Y] = spot(W.sizeOf('study'), w, x.u, x.v); return [X / w, (Y - 8) / IH]; }); const X = b.x + spot[0] * b.width, Y = b.y + spot[1] * b.height, was = await u(); await p.mouse.move(X, Y); await p.mouse.down(); await p.mouse.move(X - 60, Y, { steps: 6 }); await p.mouse.up(); await wait(p); assert.ok(await u() < was, '拖得動');
      await p.locator('.hi-isle').getByRole('button', { name: '收起來' }).click(); await wait(p); assert.equal(await items(), n); await p.locator('.hi-bag button').first().click(); await wait(p); assert.deepEqual(await p.S(({ W }) => [W.seedsLeft().length, W.recOf('study').items.at(-1).id]), [0, 'seed']); await p.reload(); await p.waitForSelector('.hi-sea canvas'); await wait(p, 600); assert.equal(await items(), n + 1); assert.deepEqual(p.errors, []);
    }),
    T('商店：葉幣不夠換不了，夠了換一個少一次，主題換上去', async () => {
      const p = await start('desktop', '#/habits/shop', ({ D }) => { D.createHabit({ title: '看書' }); }); await p.getByRole('button', { name: /換「石頭」/ }).click(); await wait(p); assert.match(await p.textContent('.cz-toasts'), /葉幣還不夠/); await p.S(({ L }) => { L.earn('t', 40, '測試'); }); await wait(p); await p.getByRole('button', { name: /換「石頭」/ }).click(); await wait(p); assert.deepEqual(await p.S(({ L, W }) => [L.leaves(), W.spare('rock')]), [37, 1]);
      await p.getByRole('tab', { name: '主題' }).click(); await wait(p); await p.getByRole('button', { name: /換「海島藍」/ }).click(); await wait(p); assert.deepEqual(await p.S(({ L, W }) => [L.leaves(), W.land()]), [7, 'ocean']); assert.deepEqual(p.errors, []);
    }),
    T('管家：說想做的事給小計畫，勾好才種下；太重的先列出來，套用前留快照', async () => {
      const p = await start('desktop', '#/habits', ({ grow }) => grow({ title: '喝水', target: 8, unit: '杯' }, [1, 6, 12, 20, 25])); await p.locator('.cz-ph').getByRole('button', { name: '更多' }).click(); await wait(p, 250); await p.locator('.cz-menu').getByText('芝芝管家').click(); await wait(p, 500); await p.getByLabel('想變成什麼樣子').fill('想早點睡'); await p.getByRole('button', { name: '想一個計畫' }).click(); await wait(p); assert.equal(await p.locator('.hi-plan li').count(), 3); assert.equal(await p.S(({ S }) => S.all('habit').length), 1, '還沒按就不會動');
      await p.locator('.hi-plan .cz-ck, .hi-plan [role=checkbox]').first().click(); await p.getByRole('button', { name: '種下這些' }).click(); await wait(p, 500); assert.equal(await p.S(({ S }) => S.all('habit').length), 3);
      const r = await p.S(async ({ C, D, S, a }) => { const l = C.tuneList(), x = l.find((y) => y.h.id === a), was = D.goalOf(S.peek(a)); await C.applyTune([x]); const { versionsOf } = await import('/chizu/core/versions.mjs'); return { was, now: D.goalOf(S.peek(a)), say: [x.from, x.to], v: (await versionsOf(a)).length }; }, p.id); assert.deepEqual(r, { was: 8, now: 5, say: ['8 杯', '5 杯'], v: 1 }); assert.deepEqual(p.errors, []);
    }),
    T('分享：參觀代碼不含習慣名稱，亂寫的代碼讀不進來；一起養交換日期', async () => {
      const p = await start('desktop', '#/habits/visit', ({ grow, W }) => { const id = grow({ title: '偷偷存錢買相機' }, [0, 1, 2]); W.settle(); return id; }); const r = await p.S(({ V, G, Q, W, S, D, T, a }) => {
        const o = V.packIsles(['fluff'], '小雨'), code = Q.toCode('ISLE', o), b = V.readIsles(Q.fromCode(' ' + code.slice(0, 40) + '\n' + code.slice(40), 'ISLE')), err = (f) => { try { f(); return ''; } catch (e) { return e.message; } }; const evil = V.readIsles({ by: '<img src=x>', lv: 1e9, isles: [{ isle: 'dawn', size: 99, theme: 'x', items: [{ id: 'cabin', u: 50, v: 'a' }, { id: '__proto__' }], plants: [{ p: 'zz', s: 99, c: 'red' }], folk: [{ who: 'nobody' }] }] });
        S.update(a, { gid: 'gabcdefgh' }); const c = Q.toCode('PAIR', G.packHabit(S.peek(a), '小雨')), h = G.readHabitCode(c); S.remove([a]); const n = G.join({ ...h, days: [T.today()] }); G.join({ ...h, days: [T.today(), T.addDays(T.today(), -1)] }); return { leak: JSON.stringify(o).includes('存錢'), by: b.by, plants: b.isles[0].plants.length, bad: [err(() => Q.fromCode('你好', 'ISLE')), err(() => Q.fromCode(c, 'ISLE'))], evil: [evil.by, evil.lv, evil.isles[0].size, evil.isles[0].theme, evil.isles[0].items.length, evil.isles[0].items[0].u, evil.isles[0].plants[0].kind, evil.isles[0].folk.length], days: h.days.length, mate: S.peek(n.id).mates.map((m) => [m.name, m.days.length]), one: D.alive().length, code };
      }, p.id); const { code, ...x } = r; assert.deepEqual(x, { leak: false, by: '小雨', plants: 1, bad: ['這不是習慣島的代碼', '這是一起養的代碼'], evil: ['img src=x', 999, 2, 'milk', 1, 1, 'daisy', 0], days: 3, mate: [['小雨', 2]], one: 1 });
      await p.getByRole('button', { name: '貼上代碼' }).click(); await wait(p); await p.getByLabel('代碼').fill(code); await p.getByRole('button', { name: '去參觀' }).click(); await wait(p, 700); assert.match(await p.textContent('.cz-ph'), /小雨的島/); assert.deepEqual(p.errors, []);
    }),
    T('用說的：週報、休息模式、小任務、計畫；小工具和自動化讀同一份', async () => {
      const p = await start('desktop', '#/habits', ({ grow }) => grow({ title: '看書' }, [0, 1, 2])); const say = (t) => p.S(async ({ A, a }) => { const r = (await A.plan(a))[0]; return r && [r.tool.name, r.args]; }, t);
      assert.deepEqual(await say('這週的習慣週報'), ['habit_report', { range: 'week' }]); assert.deepEqual(await say('我感冒了，習慣全部先暫停'), ['rest_habits', { on: true, why: '身體不舒服' }]); assert.equal((await say('換一個小任務'))[0], 'draw_task'); assert.deepEqual(await say('幫我想一個早睡的習慣計畫'), ['plan_habits', { goal: '早睡' }]);
      const r = await p.S(async ({ R, D, S, T, L, a }) => { const run = (n, v) => R.runTool(n, v, { source: 'user' }), rep = await run('habit_report', {}), rest = await run('rest_habits', { on: true, why: '考試' }), on = !!D.awayOn(); S.undoStep(rest.undoId); const off = !!D.awayOn(), n0 = L.leaves(); await run('draw_task', { done: true }); const n1 = L.leaves(); const F = await import('/chizu/flow/index.mjs'), f = F.normalize({ title: 't', nodes: [{ id: 'l', type: 'habits.log', params: { habitId: a } }] }); return { rep: /完成率/.test(rep.message), on, off, leaf: n1 - n0, perms: F.neededPermissions(f) }; }, p.id); assert.deepEqual(r, { rep: true, on: true, off: false, leaf: 2, perms: ['habits.write'] }); assert.deepEqual(p.errors, []);
    }),
    T('每一頁：手機、平板不左右超出，沒有錯誤', async () => {
      for (const size of ['phone', 'tablet']) { const p = await start(size, '#/habits', ({ grow, W }) => { const a = grow({ title: '閱讀', target: 15, unit: '分鐘', how: 'timer', tiny: '讀一頁' }, [...Array(30).keys()]); grow({ title: '睡前不滑手機', quit: true, after: a }, [1, 3]); W.settle(); return a; }); for (const h of ['', '/list', '/' + p.id, '/trail', '/album', '/shop', '/shop?tab=land', '/me', '/folk', '/links', '/visit', '?build=1']) { await p.evaluate((x) => { location.hash = '#/habits' + x; }, h); await wait(p, 450); assert.deepEqual(await overflow(p), [], size + h); } assert.deepEqual(p.errors, []); }
    })
  ].filter(Boolean));
});
