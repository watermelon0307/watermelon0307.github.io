// 計畫和專案的工具：倒推讀得出時數、試算完成日、OKR 有底稿、沒有目標也拆得開、專案的風險自己算、四象限。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const at = (iso) => `{ const R = Date, off = new R('${iso}').getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }`;
const mine = (e) => !/^console (?:Failed to load resource|範例沒有放成功)/.test(e) && !/\/modules\/(?!planner|projects|tasks)/.test(e);
await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/planner', init: at('2026-12-23T09:00:00+08:00') }); await page.waitForSelector('.pl-book');          // 週三早上九點
  await page.evaluate(async () => {
    const I = (p) => import('/chizu/' + p + '.mjs'), [{ store }, { settings }, reg, hear, goals, risk, data] = await Promise.all([I('core/store'), I('core/settings'), I('core/registry'), I('modules/planner/hear'), I('modules/planner/goals'), I('modules/projects/risk'), I('modules/projects/data')]);
    window.T = { store, settings, hear, goals, risk, data, exam: (t) => reg.tools.get('add_exam').match(t), tool: (n, a) => reg.runTool(n, a, { source: 'user', confirm: () => true }) };
    window.task = (title, o = {}) => store.create('task', { title, estimate: 60, ...o }, { undo: false });
    window.clear = () => { store.tx('清空', () => ['task', 'event', 'goal', 'habit', 'project'].forEach((k) => store.all(k).forEach((o) => store.remove(o.id)))); settings.set('plan.prefs', undefined); settings.set('plan.days', undefined); };
  });
  const run = (fn, arg) => page.evaluate(fn, arg);

  await test('倒推：日期、名稱、時數都從句子裡讀出來，排進日曆；記考試的不要搶走', async () => {
    const r = await run(async () => {
      clear(); const said = '從 1 月 20 日倒推準備日文檢定，總共 20 小時', heard = T.hear.hearBack(said), m = await T.tool('backward_plan', heard.args), t = T.store.all('task')[0], ev = T.store.all('event');
      return { heard, message: m.message, task: [t.title, t.due, t.estimate], minutes: ev.reduce((n, e) => n + (new Date(e.endAt) - new Date(e.startAt)) / 6e4, 0), last: ev.map((e) => e.startAt.slice(0, 10)).sort().at(-1), exam: (await Promise.all([said, '往回排 N3 檢定 1/20', '1/20 日文檢定考試'].map(T.exam))).map(Boolean), each: T.hear.hearBack('倒推準備多益，一共二十小時，每天兩小時').args, half: T.hear.readBack('倒推簡報 1/10 一個半小時').hours, days: T.hear.hearBack('從 1 月 20 日往回排日文檢定') };
    });
    assert.deepEqual(r.heard.args, { title: '準備日文檢定', deadline: '2027-01-20', hours: 20 }); assert.ok(!r.heard.ask); assert.deepEqual(r.task, ['準備日文檢定', '2027-01-20', 1200]); assert.equal(r.minutes, 1200); assert.ok(r.last < '2027-01-20'); assert.match(r.message, /排進 \d+ 個時間塊/);
    assert.deepEqual(r.exam, [false, false, true]); assert.deepEqual(r.each, { title: '準備多益', hours: 20, per_day: 2 }); assert.equal(r.half, 1.5); assert.equal(r.days, null, '沒說幾小時的，讓日曆分階段往回排');
  });

  await test('試算完成日：每天固定多久、休息日、只知道總量；頁面打開就是同一個算法', async () => {
    const r = await run(async () => {
      clear(); const none = (await T.tool('simulate_plan', { per_day: 2 })).message; [['寫報告', 180], ['做簡報', 120]].forEach(([t, estimate]) => task(t, { estimate, due: '2026-12-24' }));
      const two = await T.tool('simulate_plan', { per_day: 2 }), rest = await T.tool('simulate_plan', { per_day: 1, rest: [6, 7] }), all = await T.tool('simulate_plan', { hours: 20, per_day: 2 }), g = T.goals.createGoal({ title: '考過多益', level: 'quarter' }); task('背單字', { estimate: 240, goalId: g.id }); const goal = await T.tool('simulate_plan', { goal: '多益', per_day: 2 });
      return { none, two: [two.message, two.data.做完, two.open], rest: rest.data.做完, all: [all.data.做完, all.data.件數], goal: [goal.message, goal.data.做完, goal.open.includes(g.id)], untouched: T.store.all('task').length };
    });
    assert.match(r.none, /沒有還沒做完的待辦/); assert.equal(r.two[1], '2026-12-25', '五小時、每天兩小時：三天'); assert.match(r.two[0], /每天做 2 小時.+還沒做完的 2 件（一共 5 小時）.+12\/25.+1 件會比期限晚/); assert.equal(r.two[2], '#/planner/sim?daily=120');
    assert.equal(r.rest, '2026-12-29', '週末不算'); assert.deepEqual(r.all, ['2027-01-01', 1], '自己說了一共幾小時，就算那個，不管手上的待辦'); assert.match(r.goal[0], /「考過多益」還沒做完的 1 件/); assert.deepEqual(r.goal.slice(1), ['2026-12-24', true]); assert.equal(r.untouched, 3);
    const only = await run(async () => { clear(); return (await T.tool('simulate_plan', { hours: 20, per_day: 2 })); }); assert.equal(only.data.做完, '2027-01-01'); assert.match(only.message, /一共 20 小時/);
    await page.goto(page.url().split('#')[0] + only.open); await page.waitForSelector('.pl-sim'); assert.match(await page.locator('.pl-sim p').innerText(), /1\D+1\D.*做完/); assert.match(await page.locator('.pl-knob header').first().innerText(), /每天做 2 小時/);
    await page.getByRole('tab', { name: '比現在多或少' }).click(); assert.match(await page.locator('.pl-knob header').first().innerText(), /和現在一樣/);
  });

  await test('建立 OKR：一個方向配幾個看得到數字的結果，這一季快過完就從下一季算', async () => {
    const r = await run(async () => { clear(); const m = await T.tool('create_goal', { title: '提升日文能力', okr: true }), g = T.store.peek(m.ids[0]), own = await T.tool('create_goal', { title: '開一家小店', okr: true, key_results: [{ title: '賣出 30 件', target: 30, unit: '件' }] }); return { m: m.message, g: [g.method, g.due, g.level, g.title], krs: g.keyResults.map((k) => [k.title, k.by, k.target > 0]), own: T.store.peek(own.ids[0]).keyResults.map((k) => k.title), ownSaid: own.message }; });
    assert.deepEqual(r.g, ['okr', '2027-03-31', 'quarter', '提升日文能力']); assert.ok(r.krs.length >= 2); assert.ok(r.krs.every(([t, by, n]) => t && (by === 'tasks' || n))); assert.match(r.m, /OKR 定好了：提升日文能力.+點進去就能改/); assert.deepEqual(r.own, ['賣出 30 件']); assert.doesNotMatch(r.ownSaid, /先抓的/);
  });

  await test('還沒有這個目標也拆得開：常見步驟當底稿、有先後、一步復原；有同名專案就放進專案', async () => {
    const r = await run(async () => {
      clear(); const { store } = T, heard = await T.hear.hearSplit('幫我把搬家這件事拆成待辦'), m = await T.tool('break_down_goal', { ...heard.args, due: '2027-01-20' }), made = m.ids.map((id) => store.peek(id)), g = made.find((o) => o.kind === 'goal'), t = made.filter((o) => o.kind === 'task'), pack = t.find((x) => x.title === '打包'), less = t.find((x) => /丟掉/.test(x.title));
      const out = { ask: heard.ask?.map((a) => a.field), args: heard.args, message: m.message, goal: [g.title, g.due], n: t.length, linked: t.every((x) => x.goalId === g.id), due: t.every((x) => x.due <= '2027-01-20'), list: pack.checklist.length > 2, after: (pack.blockedBy || []).includes(less.id) }; store.undo(); out.left = store.all('task').length + store.all('goal').length;
      const other = await T.tool('break_down_goal', { goal: '學會游泳', due: '2027-02-20' }), p = store.create('project', { title: '搬家', start: '2026-12-23' }, { undo: false }), inP = await T.tool('break_down_goal', { goal: '搬家', into: 'tasks' }); task('寫報告');
      const mine = await T.hear.hearSplit('把寫報告拆成待辦'), due = (await T.hear.hearSplit('把一月底前搬家拆成待辦')).args; return { ...out, soon: due, other: [other.ids.length, other.message], inP: [store.all('goal').length, store.all('task').filter((x) => x.projectId === p.id).length > 5, inP.open], mine, note: await T.hear.hearSplit('把這則筆記拆成待辦') };
    });
    assert.deepEqual([r.ask, r.args], [['due'], { goal: '搬家', into: 'tasks' }]); assert.match(r.message, /「搬家」拆成 \d+ 件待辦了.+底稿/); assert.doesNotMatch(r.message, /找不到/); assert.deepEqual(r.goal, ['搬家', '2027-01-20']); assert.ok(r.n >= 7); assert.deepEqual([r.linked, r.due, r.list, r.after, r.left], [true, true, true, true, 0]);
    assert.ok(r.other[0] >= 4); assert.deepEqual(r.inP.slice(0, 2), [1, true], '有同名專案就不另外建目標'); assert.match(r.inP[2], /#\/projects\//); assert.equal(r.mine, null, '已經是待辦的，拆它自己'); assert.deepEqual(r.soon, { goal: '搬家', into: 'tasks', due: '2027-01-31' }); assert.equal(r.note, null);
  });

  await test('專案的風險：過期、卡住、沒人負責、時間不夠都從資料算；沒有資料的不亂講', async () => {
    const r = await run(async () => {
      clear(); const { store } = T, P = (title, o) => store.create('project', { title, start: '2026-12-01', ...o }, { undo: false }).id, a = P('官網改版', { due: '2026-12-28' }), b = P('讀書會', {}), c = P('旅行', { due: '2027-06-30' }), draft = task('設計稿', { projectId: a, due: '2026-12-22', assignee: '小明' });
      task('切版', { projectId: a, blockedBy: [draft.id], due: '2026-12-24', estimate: 1500 }); const build = store.all('task').find((t) => t.title === '切版'); task('上線', { projectId: a, blockedBy: [build.id], due: '2026-12-28' }); task('挑書', { projectId: b }); task('訂機票', { projectId: c, due: '2027-05-01' });
      const ids = (id) => T.risk.risksOf(store.peek(id)).map((x) => x.id), one = await T.tool('project_risks', { project: '官網改版' }), late = await T.tool('project_risks', { about: 'late' }), stuck = await T.tool('project_risks', { about: 'blocked' }), calm = await T.tool('project_risks', { project: '旅行' }), unsure = await T.tool('project_risks', { project: '讀書會', about: 'late' });
      return { a: ids(a), b: ids(b), c: ids(c), one: one.message, open: one.open, late: late.message, stuck: stuck.message, calm: calm.message, unsure: unsure.message, id: a };
    });
    for (const id of ['late', 'stuck', 'key', 'hours', 'nobody']) assert.ok(r.a.includes(id), `要看得出 ${id}：${r.a}`); assert.deepEqual([r.b, r.c], [[], []]);
    assert.match(r.one, /「官網改版」有 \d 個要注意的.+1 件過期.+後面 2 件都不能開始/); assert.equal(r.open, `#/projects/${r.id}/analysis`); assert.match(r.late, /3 個進行中的專案裡，1 個可能來不及：「官網改版」/); assert.match(r.late, /1 個沒寫期限，說不準/); assert.match(r.stuck, /1 個有事情卡住：「官網改版」/); assert.match(r.calm, /看不到風險/); assert.match(r.unsure, /沒有寫期限，說不準/);
    await page.goto(page.url().split('#')[0] + r.open); const box = page.locator('.pj-al.is-risk'); await box.first().waitFor(); assert.ok((await box.count()) >= 3); assert.match(await box.first().innerText(), /過期|沒做完|空檔/);
  });

  await test('四象限：說得出哪一格就放過去，沒有這件就先加上', async () => {
    const r = await run(async () => { clear(); const { quadOf } = await import('/chizu/modules/tasks/matrix.mjs'), q = (t) => quadOf(T.store.all('task').find((x) => x.title === t)); task('整理房間', { priority: 'normal' }); await T.tool('put_in_quadrant', { title: '整理房間', important: true, urgent: false }); await T.tool('put_in_quadrant', { title: '繳電費', important: true, urgent: true }); return [q('整理房間'), q('繳電費'), T.store.all('task').length]; });
    assert.deepEqual(r, ['10', '11', 2]);
  });
  assert.deepEqual(page.errors.filter(mine), []);
});
