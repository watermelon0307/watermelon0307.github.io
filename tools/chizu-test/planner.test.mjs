// 計畫的規則：目標的進度自己算、照空檔排、排不下直接說差多少、寫進去的都能一步復原。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 固定在 2026/12/23（週三）早上九點，結果才不會跟著真實時間變
const at = (iso) => `{ const R = Date, off = new R('${iso}').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }`;
const mine = (e) => !/\/modules\/(?!planner|spaces)/.test(e) && !/^console (?:Failed to load resource|範例沒有放成功)/.test(e);                 // 只看自己的：別的模組正在改、暫時缺檔時不算
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/planner/day', init: at('2026-12-23T09:00:00+08:00') }); await page.waitForSelector('.pl-book');
  await page.evaluate(async () => {
    const m = (p) => import('/chizu/modules/planner/' + p + '.mjs'), [{ store }, { settings }, agenda, ...l] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/settings.mjs'), import('/chizu/core/agenda.mjs'), ...['smart', 'goals', 'days', 'day', 'week', 'back', 'sim', 'breakdown', 'tools'].map(m)]);
    window.T = { store, settings, agenda, ...Object.fromEntries(['smart', 'goals', 'days', 'day', 'week', 'back', 'sim', 'breakdown', 'tools'].map((n, i) => [n, l[i]])) };
    window.task = (title, o = {}) => store.create('task', { title, estimate: 30, ...o }, { undo: false });
    window.clear = () => { store.tx('清空', () => ['task', 'event', 'goal', 'habit', 'project'].forEach((k) => store.all(k).forEach((o) => store.remove(o.id)))); settings.set('plan.prefs', undefined); settings.set('plan.days', undefined); settings.set('plan.weeks', undefined); };
  });
  const run = (fn, arg) => page.evaluate(fn, arg);

  await test('一句話變成有期限、看得出做到了沒的目標', async () => {
    const said = [['明年六月以前考過日檢 N3', '2027-05-31', '考過日檢 N3'], ['明年 6 月底前存到 10 萬', '2027-06-30', '存到 10 萬'], ['下個月底前讀完 3 本書', '2027-01-31', '讀完 3 本書'], ['3 月 15 日前交出專題', '2027-03-15', '交出專題'], ['我想在明年 6/15 前跑完半馬', '2027-06-15', '跑完半馬'], ['明年上半年學會游泳', '2027-06-30', '學會游泳'], ['考過多益，明年三月前', '2027-02-28', '考過多益'], ['我要在 12 月 31 日以前把房間整理好', '2026-12-31', '把房間整理好'], ['明年春節前整理房間', '2027-02-05', '整理房間'], ['下週五前交報告', '2027-01-01', '交報告'], ['2027/3/1 前完成專題', '2027-03-01', '完成專題'], ['暑假前學會游泳', '2027-06-30', '學會游泳'], ['整理六月的照片', null, '整理六月的照片']];
    assert.deepEqual(await run((l) => l.map(([text]) => { const d = T.smart.draftLocal(text, { level: 'quarter' }); return [text, text.includes('的照片') ? null : d.due, d.title, d.dues.includes(d.due)]; }), said), said.map((x) => [...x, true]));
    const r = await run(() => ({ n3: T.smart.draftLocal('三個月內考過日檢 N3', { level: 'quarter' }), book: T.smart.draftLocal('今年底前讀完 6 本書', { level: 'year' }), run: T.smart.draftLocal('每週運動三次', { level: 'quarter' }) }));
    assert.equal(r.n3.due, '2027-03-23'); assert.match(r.n3.title, /日檢 ?N3/); assert.ok(r.n3.ways.length >= 2);
    assert.equal(r.book.due, '2026-12-31'); assert.deepEqual([r.book.ways[0].measure.target, r.book.ways[0].measure.unit], [6, '本']);
    assert.equal(r.run.ways[0].measure.by, 'habit'); assert.equal(r.run.ways[0].measure.perWeek, 3); assert.equal(r.run.by, 'rule', '離線規則要標明不是芝芝寫的');
  });

  await test('進度照連著的待辦、數字和底下的目標自己算，也看得出會不會晚', async () => {
    const r = await run(() => {
      clear(); const { store, goals: G } = T, g = G.createGoal({ title: '做完網站', level: 'quarter', start: '2026-12-01', due: '2026-12-31', measure: { by: 'tasks' } }), t = [1, 2, 3, 4].map((n) => task('第 ' + n + ' 步', { goalId: g.id }));
      store.update(t[0].id, { status: 'done', doneAt: '2026-12-10T10:00:00+08:00' }); const tasks = G.progressOf(store.peek(g.id)), pace = G.paceOf(store.peek(g.id));
      const kr = G.createGoal({ title: '讀書', level: 'year', keyResults: [G.newKR({ id: 'a', title: '讀 6 本', target: 6, current: 3 }), G.newKR({ id: 'b', title: '寫 2 篇', target: 2, current: 2 })] });
      return { tasks, pace, kr: G.progressOf(store.peek(kr.id)), choices: G.choicesFor(store.peek(g.id), pace).map((c) => c.label || c.title) };
    });
    assert.equal(r.tasks.ratio, 0.25); assert.equal(r.tasks.text, '1 / 4 件'); assert.equal(r.pace.state, 'late'); assert.ok(r.pace.late > 0); assert.ok(r.choices.length >= 2, '慢了要給選擇');
    assert.equal(r.kr.ratio, 0.75); assert.equal(r.kr.text, '1 / 2 個結果');
  });

  await test('關鍵結果看「做完的事」：只有一個時全部都算它的，有兩個時照分好的算', async () => {
    const r = await run(() => {
      clear(); const { store, goals: G } = T, K = (id, title, by) => G.newKR({ id, title, by, target: 10 }), g = G.createGoal({ title: '開一家小店', level: 'quarter', keyResults: [K('a', '準備好店面', 'tasks'), K('b', '賣出 10 件', 'number')] }), t = [1, 2].map((n) => task('準備 ' + n, { goalId: g.id }));
      store.update(t[0].id, { status: 'done', doneAt: '2026-12-22T10:00:00+08:00' }); const now = () => store.peek(g.id), view = (id) => G.krView(now(), now().keyResults.find((k) => k.id === id)).ratio, one = view('a');
      G.setGoal(g.id, { keyResults: [K('a', '準備好店面', 'tasks'), K('c', '找到三個客人', 'tasks')] }); const loose = [view('a'), view('c')]; store.update(t[0].id, { krId: 'c' }); store.update(t[1].id, { krId: 'a' }); return { one, loose, split: [view('a'), view('c')] };
    });
    assert.deepEqual(r, { one: 0.5, loose: [0, 0], split: [0, 1] });
  });

  await test('拆成幾步：照順序的話，前一件做完才輪到下一件；一步就能復原', async () => {
    const r = await run(() => {
      clear(); const { store } = T, g = T.goals.createGoal({ title: '期末報告', level: 'month', due: '2027-01-15' }), p = T.breakdown.proposeLocal(g, 'tasks'), rows = Array.isArray(p) ? p : p.rows, ids = T.breakdown.applyRows(g, rows, { chain: true }), made = ids.map((id) => store.peek(id));
      const out = { n: ids.length, linked: made.every((t) => t.goalId === g.id), chain: made.slice(1).every((t, i) => (t.blockedBy || []).includes(ids[i])), due: made.every((t) => !t.due || t.due <= '2027-01-15') }; store.undo(); return { ...out, left: store.all('task').length };
    });
    assert.ok(r.n >= 3); assert.deepEqual([r.linked, r.chain, r.due, r.left], [true, true, true, 0]);
  });

  await test('從截止日倒推：放得下就攤平，放不下直接說差多少，並算出延到哪天', async () => {
    const r = await run(() => { clear(); const q = (h) => T.back.quota({ minutes: h * 60, deadline: '2026-12-31' }), ok = q(6), no = q(60); return { ok: { fits: ok.fits, sum: ok.days.reduce((n, d) => n + d.minutes, 0), max: Math.max(...ok.days.map((d) => d.minutes)), last: ok.last }, no: { fits: no.fits, short: no.short, later: no.later, over: no.days.filter((d) => d.minutes > d.room).length, say: T.back.sayQuota(no, '期末報告') } }; });
    assert.equal(r.ok.fits, true); assert.equal(r.ok.sum, 360); assert.ok(r.ok.max <= 60, '六小時攤在八天，不該擠在同一天'); assert.equal(r.ok.last, '2026-12-30', '預設提早一天做完');
    assert.equal(r.no.fits, false); assert.ok(r.no.short > 0); assert.ok(r.no.later > '2026-12-31'); assert.equal(r.no.over, 0); assert.match(r.no.say, /差/);
  });

  await test('排今天：避開行程、不排過去的時間、放不下的不硬塞，復原後跟原本一樣', async () => {
    const r = await run(() => {
      clear(); const { store, day } = T; store.create('event', { title: '開會', startAt: '2026-12-23T10:00:00+08:00', endAt: '2026-12-23T12:00:00+08:00' }); for (let i = 0; i < 12; i++) task('事情 ' + i, { due: '2026-12-23', estimate: i ? 60 : 90, priority: i < 2 ? 'high' : 'normal' });
      const before = JSON.stringify(store.all('task').map((t) => [t.id, t.plannedAt, t.slot, t.due])), d = day.draftDay('2026-12-23'); day.applyDay(d, '2026-12-23'); const s = day.slotsOf('2026-12-23'), n = [s.big.length, s.mid.length, s.small.length]; store.undo();
      return { blocks: d.blocks.map((b) => [b.startAt, b.endAt]), minutes: d.blocks.reduce((a, b) => a + b.minutes, 0), n, back: JSON.stringify(store.all('task').map((t) => [t.id, t.plannedAt, t.slot, t.due])) === before };
    });
    assert.ok(r.blocks.length >= 3); assert.ok(r.minutes <= 300, '一天最多五小時'); assert.ok(r.blocks.every(([a, b]) => a >= '2026-12-23T09:00' && (b <= '2026-12-23T10:00:00+08:00' || a >= '2026-12-23T12:00'))); assert.ok(r.n[0] <= 1 && r.n[1] <= 3 && r.n[2] <= 5); assert.equal(r.back, true);
  });

  await test('今天做不完：剛排好的留著，沒排到的才往後移；正在做但不是今天的不算進來', async () => {
    const r = await run(() => {
      clear(); const { store, day } = T; for (let i = 0; i < 9; i++) task('今天的事 ' + i, { due: '2026-12-23', estimate: 60 }); task('做到一半的長期工作', { status: 'doing', estimate: 240, due: '2027-01-20' });
      const d = day.draftDay('2026-12-23'); day.applyDay(d, '2026-12-23'); const o = day.overflow('2026-12-23'), keep = o.keep.map((t) => t.id), picks = d.picks.map((p) => p.t.id), before = store.all('task').map((t) => t.due).join(), undo = day.applyRows(o.rows, { date: '2026-12-23' }), moved = store.all('task').map((t) => t.due).join() !== before; store.undoStep(undo);
      return { all: picks.filter((id) => !keep.includes(id)).length, moved, n: o.rows.length, to: o.rows.every((x) => x.toDay > '2026-12-23'), doing: [...o.keep.map((t) => t.title), ...o.rows.map((x) => x.title)].includes('做到一半的長期工作'), back: store.all('task').map((t) => t.due).join() === before };
    });
    assert.equal(r.all, 0, '剛排好的不該被移走'); assert.ok(r.n >= 3); assert.deepEqual([r.to, r.moved, r.doing, r.back], [true, true, false, true]);
  });

  await test('今天很累：只留最少的，其餘挪走，今天記成少做一點；全部能復原', async () => {
    const r = await run(() => {
      clear(); const { store, day, days } = T; task('交合約', { due: '2026-12-23', dueTime: '18:00', priority: 'critical', estimate: 20 }); for (let i = 0; i < 6; i++) task('平常的事 ' + i, { due: i < 3 ? '2026-12-23' : null, start: '2026-12-23', estimate: 45 });
      store.create('event', { title: '整理房間', startAt: '2026-12-23T15:00:00+08:00', endAt: '2026-12-23T16:00:00+08:00', flexibility: 'flexible' }); store.create('event', { title: '看醫生', startAt: '2026-12-23T16:30:00+08:00', endAt: '2026-12-23T17:00:00+08:00', flexibility: 'fixed' });
      const look = () => JSON.stringify([store.all('task').map((t) => [t.title, t.due, t.start, t.plannedAt]), store.all('event').map((e) => [e.title, e.startAt])]), before = look(), p = day.easyPlan('2026-12-23'), undo = day.applyRows(p.rows, { easy: true, date: '2026-12-23' });
      const out = { keep: p.keep.map((k) => k.t.title), moved: p.rows.map((x) => x.title), fixed: store.all('event').find((e) => e.title === '看醫生').startAt.slice(0, 10), flex: store.all('event').find((e) => e.title === '整理房間').startAt.slice(0, 10), kind: days.kindOf('2026-12-23') }; store.undoStep(undo); return { ...out, back: look() === before, after: days.kindOf('2026-12-23') };
    });
    assert.ok(r.keep.includes('交合約')); assert.ok(r.moved.length >= 4); assert.ok(r.moved.includes('整理房間')); assert.ok(r.flex > '2026-12-23'); assert.equal(r.fixed, '2026-12-23', '約好時間的不能動'); assert.equal(r.kind, 'light'); assert.equal(r.back, true); assert.equal(r.after, 'normal');
  });

  await test('往後移不會挑到休息日；看的不是今天時，也不會移回那天之前', async () => {
    const r = await run(() => { clear(); const { day, days } = T; days.setPrefs({ rest: [4, 6, 7] }); for (let i = 0; i < 6; i++) task('要換天的 ' + i, { due: '2026-12-25', start: '2026-12-25', estimate: 60 }); const to = (d) => day.easyPlan(d).rows.map((x) => x.toDay); return to('2026-12-25'); });
    assert.ok(r.length >= 4); assert.ok(r.every((d) => d > '2026-12-25' && !['2026-12-26', '2026-12-27', '2026-12-31'].includes(d)), r.join());
  });

  await test('連在一起的事可以一起排進同一週，後面的不會排在前面', async () => {
    const r = await run(() => { clear(); const a = task('找資料'), b = task('寫初稿', { blockedBy: [a.id] }), { week } = T, has = (l) => l.some((x) => x.t.id === b.id), plan = week.weekPlans([a.id, b.id], '2026-W53')[0], at = (id) => plan.items.find((x) => x.draft.id === id)?.startAt; return { alone: has(week.pool('2026-W53')), after: has(week.pool('2026-W53', [a.id])), order: at(a.id) < at(b.id) }; });
    assert.deepEqual(r, { alone: false, after: true, order: true });
  });

  await test('上鎖的行程看不到，但那段時間不會被排別的', async () => {
    const r = await run(() => { clear(); const { store, days } = T; store.create('event', { title: '不想讓人知道的事', location: '某個地方', startAt: '2026-12-23T14:00:00+08:00', endAt: '2026-12-23T16:00:00+08:00' }); store.veil((o) => o.kind === 'event'); const l = days.busyList('2026-12-23', '2026-12-23'); store.veil(null); return { at: l.map((o) => o.startAt.slice(11, 16)), text: JSON.stringify(l) }; });
    assert.deepEqual(r.at, ['14:00']); assert.ok(!/不想讓人知道|某個地方/.test(r.text));
  });

  await test('排一週有三種排法，休息日不放東西，選了才寫進日曆', async () => {
    const r = await run(async () => {
      clear(); const { store, days, week } = T; days.setPrefs({ rest: [6, 7] }); const ids = [90, 120, 60, 60, 45].map((m, i) => task('這週的事 ' + i, { estimate: m }).id), plans = week.weekPlans(ids, '2026-W53'), before = store.all('event').length + store.all('task').filter((t) => t.plannedAt).length, r = await week.applyPlan(plans[0]);
      const after = store.all('event').length + store.all('task').filter((t) => t.plannedAt).length; r.undo(); return { n: plans.length, names: plans.map((p) => p.name), dates: [...new Set(plans.flatMap((p) => p.items.map((x) => x.date)))].sort(), before, wrote: after, left: store.all('event').length + store.all('task').filter((t) => t.plannedAt).length };
    });
    assert.equal(r.n, 3); assert.equal(new Set(r.names).size, 3); assert.ok(r.dates.length && r.dates.every((d) => d >= '2026-12-28' && d <= '2027-01-01'), '只能落在週一到週五：' + r.dates); assert.equal(r.before, 0); assert.ok(r.wrote > 0); assert.equal(r.left, 0);
  });

  await test('試算只是試算：多兩小時會提早，少一件事也會，真的資料一點都沒動', async () => {
    const r = await run(() => { clear(); for (let i = 0; i < 14; i++) task('工作 ' + i, { estimate: 120 }); const before = JSON.stringify(T.store.everything()), { items, days } = T.sim.gather(), a = T.sim.simulate(items, days), b = T.sim.simulate(items, days, { extra: 120 }), c = T.sim.simulate(items, days, { skip: items.slice(0, 5).map((x) => x.id) }); return { a: a.finish, b: b.finish, c: c.finish, same: JSON.stringify(T.store.everything()) === before }; });
    assert.ok(r.b < r.a && r.c < r.a, JSON.stringify(r)); assert.equal(r.same, true);
  });

  await test('工具：建立目標、倒推、低負擔的一天都能用說的，也能復原', async () => {
    const r = await run(async () => {
      clear(); const { store, tools } = T, g = await tools.run.create_goal({ title: '三個月內考過日檢 N3' }), b = await tools.run.backward_plan({ title: '期末報告', deadline: '2026-12-31', hours: 6 }), n = store.all('event').length; b.undo && store.undoStep(b.undo); const left = store.all('event').length; let bad = ''; try { await tools.run.create_goal({ title: '' }); } catch (e) { bad = e.message; }
      return { g: g.message, kind: store.peek(g.ids[0]).kind, b: b.message, n, left, bad };
    });
    assert.match(r.g, /目標定好了/); assert.equal(r.kind, 'goal'); assert.ok(r.n > 0); assert.equal(r.left, 0, '倒推要能一次復原'); assert.match(r.bad, /要做到什麼/);
  });
  await test('過程中沒有錯誤', () => assert.deepEqual(page.errors.filter(mine), []));
});
