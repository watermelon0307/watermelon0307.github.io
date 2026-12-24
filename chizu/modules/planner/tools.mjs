// 計畫工具真正做的事。使用者、芝芝、流程都走這裡；定義在 module.mjs。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, diffDays, isDate, fmtRelDay, fmtDuration, timeOf, weekday, WEEK } from '../../core/time.mjs';
import { live, isOpen } from '../tasks/logic.mjs';
import { has } from '../../core/find.mjs';
import { periodOf, rangeOf, nameOf, isLevel, dayText, toDay } from './periods.mjs';
import { createGoal, newKR, findGoal, goals } from './goals.mjs';
import { draftLocal, measureFor, cleanTitle, dueIn } from './smart.mjs';
import { propose, applyRows as split, canSplit } from './breakdown.mjs';
import { pickThree, weekPlans, applyPlan, setWeek, focusOf, nextWeek } from './week.mjs';
import { draftDay, applyDay, easyPlan, applyRows, SIZES } from './day.mjs';
import { quota, applyQuota, sayQuota, placeQuota } from './back.mjs';
import { workOf, simulate } from './sim.mjs';
import { readBack } from './hear.mjs';
import { saveReview, weekToReview, factsOf, sayFacts } from './review.mjs';

const dayOf = (v, or = today()) => (isDate(v) ? v : or), quote = (s) => `「${s}」`;
const goalFrom = (q) => { const g = findGoal(q); if (!g) throw new Error(goals().length ? `找不到「${q}」這個目標。現在有：${goals().slice(0, 4).map((x) => titleOf(x)).join('、')}。` : '還沒有目標，先建立一個。'); return g; };
const taskFrom = (q) => { const t = store.peek(q); if (t?.kind === 'task') return t; return live().filter(isOpen).find((x) => titleOf(x) === q) || live().filter(isOpen).find((x) => has(titleOf(x), q)); };
const weekFrom = (a) => (a.next ? nextWeek(periodOf('week', today())) : periodOf('week', isDate(a.week) ? a.week : weekday(today()) === 7 ? addDays(today(), 1) : today()));
const PLAN = { spread: '平均分散', pack: '早點做完', weekdays: '只排平日' };

/** 這一週要排的待辦，和挑好的那一種排法 */
function weekWork(a) {
  const week = weekFrom(a), named = (a.tasks || []).map((q) => { const t = taskFrom(q); if (!t) throw new Error(`找不到「${q}」這件待辦。`); return t.id; }), kept = focusOf(week).filter(isOpen).map((t) => t.id), focus = (named.length ? named : kept.length ? kept : pickThree(week)).slice(0, 3), ids = [...new Set([...named, ...focus])];
  if (!ids.length) throw new Error('現在沒有等著做的事可以排。先寫幾件待辦。'); const plans = weekPlans(ids, week); return { week, focus, ids, plan: plans.find((p) => p.id === a.style) || plans[0] };
}
const say = (x) => `週${WEEK[weekday(x.date) % 7]} ${timeOf(x.startAt)} ${x.draft.title}（${fmtDuration(x.minutes)}）`;

// OKR 的底稿：從這一類目標常見的量法拿三個，每週做幾次的換成一共幾次，看得出進度
function draftKRs(d, due) {
  const weeks = Math.max(1, Math.round(diffDays(today(), due) / 7));
  return d.ways.slice(0, 3).map(({ label, measure: m }) => newKR(m.by === 'habit' ? { title: label, target: m.perWeek * weeks, unit: '次' } : m.by === 'number' ? { title: label, target: m.target, unit: m.unit } : { title: /拆成幾步/.test(label) ? '拆出來的步驟都做完' : label, by: 'tasks' }));
}
// OKR 一季一次。這一季剩不到四週，就從下一季開始算
function okrQuarter() { const now = rangeOf('quarter', periodOf('quarter')); return rangeOf('quarter', diffDays(today(), now.to) < 28 ? periodOf('quarter', addDays(now.to, 1)) : periodOf('quarter')).to; }

/** 還沒有這個目標：先定下來，再放一份步驟當底稿。已經有同名的專案，就放進那個專案 */
async function fromScratch(a, ctx) {
  const title = cleanTitle(String(a.goal || '')); if (!title) throw new Error('要拆哪一件事？');
  const due = [a.due, dueIn(a.goal)].find((d) => isDate(d) && d >= today()) || addDays(today(), 30), level = levelFor(due), plan = { title, level, period: periodOf(level, due), start: today(), due }, into = a.into === 'goals' && canSplit(plan) ? 'goals' : 'tasks';
  const { rows, by } = await propose(plan, into, { signal: ctx?.signal }), p = into === 'tasks' ? store.all('project', { archived: false }).find((x) => titleOf(x) === title && x.status !== 'done') : null, inProject = p && (await import('../projects/templates.mjs')).addTasks;
  const ids = store.tx(`拆開「${title}」`, () => {
    if (p) return [p.id, ...inProject(p.id, rows.map((r) => ({ title: r.title, due: r.due, estimate: r.minutes, ...(r.list && { checklist: r.list.map((x) => ({ title: x, completed: false })) }), ...(r.after && { after: r.after.map((k) => rows.find((x) => x.id === k)?.title).filter(Boolean) }) })))];
    const g = createGoal({ ...plan, method: 'smart', measure: { by: 'tasks' } }); return [g.id, ...split(g, rows, { source: ctx?.source })];
  }), names = rows.slice(0, 3).map((r) => r.title).join('、');
  const where = p ? `，放進專案${quote(title)}` : `，${dayText(due)} 前`, draft = by === 'ai' ? '' : '這是常見的步驟，先當底稿，不合的刪掉或改掉都可以。';
  return { message: `${quote(title)}拆成 ${ids.length - 1} ${into === 'goals' ? '段' : '件待辦'}了${where}：${names}${rows.length > 3 ? '…' : ''}。${draft}`, data: rows.map((r) => ({ title: r.title, when: r.when })), ids, open: p ? '#/projects/' + p.id : '#/planner/goal/' + ids[0] };
}
/** 「試算」說的是哪個目標或專案 */
function simTarget(q) {
  if (!q) return {}; const g = findGoal(q); if (g) return { goal: g.id }; const l = store.all('project', { archived: false }), p = l.find((x) => x.id === q || titleOf(x) === q) || l.find((x) => has(titleOf(x), q)); if (p) return { project: p.id };
  throw new Error(`沒有叫「${q}」的目標或專案。`);
}

export const run = {
  create_goal(a) {
    if (!a.title?.trim()) throw new Error('要做到什麼？例如「三個月內考過日檢 N3」。');
    const level = isLevel(a.level) && a.level !== 'day' ? a.level : a.due ? levelFor(a.due) : null, d = draftLocal(a.title, { level: level || 'quarter' }), season = a.okr && !level && !dueIn(a.title), lv = level || (!season && d.due > rangeOf('quarter', periodOf('quarter')).to ? 'year' : 'quarter'), due = isDate(a.due) ? a.due : season ? okrQuarter() : d.due, parent = a.parent ? goalFrom(a.parent) : null;
    const given = (a.key_results || []).filter((k) => k?.title && +k.target > 0).map((k) => newKR({ title: k.title, target: +k.target, unit: k.unit || '' })), krs = given.length || !a.okr ? given : draftKRs(d, due), way = a.per_week ? { measure: { by: 'habit', perWeek: a.per_week } } : a.target > 0 ? { measure: { by: 'number', start: 0, current: 0, target: +a.target, unit: a.unit || '', log: [] } } : d.ways[0];
    const g = store.tx('新增目標', () => {
      let m = measureFor(way, due); if (!krs.length && m.by === 'habit') m = { ...m, habitId: store.create('habit', { title: d.title, schedule: m.perWeek >= 7 ? { type: 'daily' } : { type: 'weekly', times: m.perWeek }, target: 1, unit: '次' }).id };
      return createGoal({ title: d.title, why: a.why || '', level: lv, period: periodOf(lv, due < today() ? today() : due), due, parentId: parent?.id || null, ...(krs.length ? { method: 'okr', keyResults: krs } : { method: 'smart', measure: m }) });
    });
    const okr = krs.length && `${krs.length} 個看得到的結果：${krs.map((k) => (k.unit && !k.title.includes(k.target) ? `${k.title}（一共 ${k.target} ${k.unit}）` : k.title)).join('、')}。${given.length ? '' : '數字是先抓的，點進去就能改。'}`;
    return { message: okr ? `OKR 定好了：${titleOf(g)}，${dayText(due)} 前。${okr}` : `目標定好了：${titleOf(g)}，${dayText(due)} 前。接著可以拆成幾步。`, data: { id: g.id, title: g.title, due, level: lv }, ids: [g.id], open: '#/planner/goal/' + g.id };
  },
  async break_down_goal(a, ctx) {
    if (!findGoal(a.goal)) return fromScratch(a, ctx);
    const g = goalFrom(a.goal), into = a.into || (canSplit(g) ? 'goals' : 'tasks'), { rows } = await propose(g, into, { signal: ctx?.signal }), ids = split(g, rows, { source: ctx?.source });
    return { message: `${quote(titleOf(g))}拆成 ${ids.length} ${into === 'goals' ? '段' : '步'}了：${rows.slice(0, 4).map((r) => (into === 'goals' && r.when ? `${r.when}：${r.title}` : r.title)).join('、')}${rows.length > 4 ? '…' : ''}。`, data: rows.map((r) => ({ title: r.title, when: r.when })), ids, open: '#/planner/goal/' + g.id };
  },
  async plan_week(a) {
    const { week, focus, plan } = weekWork(a), before = focusOf(week).map((t) => t.id), r = plan?.items.length ? await applyPlan(plan) : { ids: [], undo() {} }; setWeek(week, { focus });
    const miss = [...new Set((plan?.failed || []).map((f) => f.draft.title))];
    return { message: `${nameOf('week', week)}排好了（${plan?.name || PLAN.spread}）：${(plan?.items || []).slice(0, 5).map(say).join('；')}。${miss.length ? `${miss.map(quote).join('')}排不下。` : ''}`, data: { week, items: (plan?.items || []).map(say), failed: miss }, ids: r.ids, open: '#/planner/week/' + week, undo: () => { r.undo(); setWeek(week, { focus: before }); } };
  },
  plan_day(a) {
    const date = a.day === '明天' ? addDays(today(), 1) : dayOf(a.date), d = draftDay(date); if (!d.picks.length) return { message: d.full ? `${fmtRelDay(date)}沒有空檔可以排了。` : '現在沒有等著做的事。寫幾件待辦，就能幫你排。', open: '#/planner/day/' + date };
    applyDay(d, date); const at = new Map(d.blocks.map((b) => [b.id, b])), line = d.picks.map(({ t, size }) => `${SIZES.find((s) => s.id === size).name}：${titleOf(t)}${at.has(t.id) ? ` ${timeOf(at.get(t.id).startAt)}` : ''}`);
    return { message: `${fmtRelDay(date)}排好了。${line.slice(0, 4).join('；')}${line.length > 4 ? `，還有 ${line.length - 4} 件` : ''}。`, data: line, ids: d.picks.map((p) => p.t.id), open: '#/planner/day/' + date };
  },
  async backward_plan(a) {
    const b = a.text ? readBack(a.text) : a; if (!b.deadline || !b.hours) return { message: '還要知道什麼時候要好、一共要幾小時。幫你打開來填。', open: `#/planner/back?title=${encodeURIComponent(b.title || '')}${b.deadline ? '&due=' + b.deadline : ''}${b.hours ? '&hours=' + b.hours : ''}` };
    if (b.deadline < today()) throw new Error('截止日已經過了，換一個日期。'); const q = quota({ minutes: b.hours * 60, deadline: b.deadline, perDay: b.per_day ? b.per_day * 60 : null }), head = sayQuota(q, b.title), data = { fits: q.fits, short: q.short, later: q.later, days: placeQuota(q).map((x) => `${x.date} ${timeOf(x.startAt)} ${fmtDuration(x.minutes)}`) };
    if (b.dry || !data.days.length) return { message: head + (q.short && q.later ? `延到${toDay(q.later)} 就排得下。` : ''), data };
    const r = await applyQuota(q, { title: b.title, deadline: b.deadline }); return { message: `${head}排進 ${r.ids.length} 個時間塊了。${q.short && q.later ? `延到${toDay(q.later)} 才排得完。` : ''}`, data, ids: [r.taskId, ...r.ids], open: '#/tasks/' + r.taskId, undo: r.undo };
  },
  simulate_plan(a) {
    const to = simTarget(a.goal), w = workOf(to), { title, items, days } = w.items.length || !(a.hours > 0) ? (a.goal || !(a.hours > 0) ? w : workOf({ hours: a.hours })) : { ...workOf({ hours: a.hours }), title: w.title }, whole = items[0]?.id === 'all';
    if (!items.length) return { message: `${title ? `${quote(title)}底下` : '現在'}沒有還沒做完的待辦可以算。先寫幾件，或告訴我一共要幾小時。`, data: { 件數: 0 }, open: '#/planner/sim' };
    const skip = (a.skip || []).map((q) => items.find((x) => x.id === q || x.title === q) || items.find((x) => has(x.title, q))).filter(Boolean), rest = (a.rest || []).filter((d) => d >= 1 && d <= 7), daily = a.per_day > 0 ? Math.round(a.per_day * 60) : 0, extra = daily ? 0 : a.extra || 0;
    const base = simulate(items, days), now = simulate(items, days, { daily, extra, skip: skip.map((x) => x.id), restDays: rest }), how = [daily && `每天做 ${fmtDuration(daily)}`, extra && `每天${extra > 0 ? '多' : '少'}做 ${fmtDuration(Math.abs(extra))}`, rest.length && `週${rest.map((d) => WEEK[d % 7]).join('、')}休息`, skip.length && `先不做${skip.map((x) => quote(x.title)).join('')}`].filter(Boolean).join('，');
    const early = how && !whole && base.finish && now.finish ? diffDays(now.finish, base.finish) : null, late = now.late.map((id) => items.find((x) => x.id === id).title), guessed = items.filter((x) => x.guessed && !skip.includes(x)).length, what = whole ? `一共 ${fmtDuration(now.minutes)}` : `${title ? quote(title) : ''}還沒做完的 ${items.length - skip.length} 件（一共 ${fmtDuration(now.minutes)}）`;
    const message = [`${how || '照現在每天的空檔'}，${what}${now.finish ? `${now.finish === today() ? '今天' : toDay(now.finish)} 做完` : '兩年內都做不完，每天要多留一點時間'}${early === null ? '' : early > 0 ? `，比現在早 ${early} 天` : early < 0 ? `，比現在晚 ${-early} 天` : '，和現在同一天'}`, late.length && `${late.length} 件會比期限晚：${late.slice(0, 3).map(quote).join('')}${late.length > 3 ? '…' : ''}`, guessed && `有 ${guessed} 件沒寫要多久，是抓的`].filter(Boolean).join('。') + '。';
    const q = new URLSearchParams({ ...to, ...(whole && { hours: a.hours }), ...(daily && { daily }), ...(extra && { extra }), ...(rest.length && { rest: rest.join('') }), ...(skip.length && { skip: skip.map((x) => x.id).join(',') }) }).toString();
    return { message, data: { 做完: now.finish, 現在的步調: base.finish, 早幾天: early, 件數: items.length - skip.length, 一共分鐘: now.minutes, 會晚的: late }, open: '#/planner/sim' + (q ? '?' + q : '') };
  },
  async weekly_review(a) { const week = weekToReview(), f = factsOf(week), n = await saveReview(week, { good: a.good || '', stuck: a.stuck || '', next: a.next || '' }); return { message: `${sayFacts(f)}回顧存成筆記了。`, data: { ...f, done: f.done.map((t) => titleOf(t)) }, ids: [n.id], open: '#/planner/review/' + week }; },
  low_energy_day(a) {
    const date = dayOf(a.date), p = easyPlan(date), undo = applyRows(p.rows, { easy: true, date, label: '今天少做一點' }), keep = p.keep.map((k) => titleOf(k.t));
    return { message: `${p.rows.length ? `挪走 ${p.rows.length} 件。` : ''}${keep.length ? `今天只留${keep.map(quote).join('')}。` : '今天什麼都不用做。'}辛苦了，慢慢來。`, data: { keep, moved: p.rows.map((r) => ({ title: r.title, to: r.to })) }, ids: p.rows.filter((r) => r.kind === 'task').map((r) => r.id), open: '#/planner/day/' + date, undo: () => store.undoStep(undo) };
  }
};
export const look = {
  plan_week(a) { const { plan } = weekWork(a); return (plan?.items || []).map((x) => ({ title: x.draft.title, before: '', after: `週${WEEK[weekday(x.date) % 7]} ${timeOf(x.startAt)}・${fmtDuration(x.minutes)}` })); },
  plan_day(a) { const d = draftDay(a.day === '明天' ? addDays(today(), 1) : dayOf(a.date)), at = new Map(d.blocks.map((b) => [b.id, b])); return d.picks.map(({ t, size }) => ({ title: titleOf(t), before: '', after: SIZES.find((s) => s.id === size).name + (at.has(t.id) ? ' ' + timeOf(at.get(t.id).startAt) : '') })); },
  low_energy_day(a) { const p = easyPlan(dayOf(a.date)); return [...p.keep.map((k) => ({ title: titleOf(k.t), before: '今天', after: '留著' })), ...p.rows.map((r) => ({ title: r.title, before: r.from, after: r.to }))]; }
};
// 截止日落在這一週、這個月、這一季還是更遠
function levelFor(due) { return ['week', 'month', 'quarter'].find((l) => isDate(due) && due <= rangeOf(l, periodOf(l)).to) || 'year'; }
