// 計畫工具真正做的事。使用者、芝芝、流程都走這裡；定義在 module.mjs。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, isDate, fmtShort, fmtRelDay, fmtDuration, timeOf, weekday, WEEK } from '../../core/time.mjs';
import { live, isOpen } from '../tasks/logic.mjs';
import { has } from '../../core/find.mjs';
import { periodOf, rangeOf, nameOf, isLevel, spanText } from './periods.mjs';
import { createGoal, newKR, findGoal, goalsIn, goalOf, goals } from './goals.mjs';
import { draftLocal, measureFor } from './smart.mjs';
import { propose, applyRows as split, canSplit } from './breakdown.mjs';
import { pickThree, weekPlans, applyPlan, setWeek, focusOf, nextWeek, weekRoom } from './week.mjs';
import { draftDay, applyDay, easyPlan, applyRows, SIZES } from './day.mjs';
import { quota, applyQuota, sayQuota, placeQuota } from './back.mjs';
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

export const run = {
  create_goal(a) {
    if (!a.title?.trim()) throw new Error('要做到什麼？例如「三個月內考過日檢 N3」。');
    const level = isLevel(a.level) && a.level !== 'day' ? a.level : a.due ? levelFor(a.due) : null, d = draftLocal(a.title, { level: level || 'quarter' }), lv = level || (d.due > rangeOf('quarter', periodOf('quarter')).to ? 'year' : 'quarter'), due = isDate(a.due) ? a.due : d.due, parent = a.parent ? goalFrom(a.parent) : null;
    const krs = (a.key_results || []).filter((k) => k?.title && +k.target > 0).map((k) => newKR({ title: k.title, target: +k.target, unit: k.unit || '' })), way = a.per_week ? { measure: { by: 'habit', perWeek: a.per_week } } : a.target > 0 ? { measure: { by: 'number', start: 0, current: 0, target: +a.target, unit: a.unit || '', log: [] } } : d.ways[0];
    const g = store.tx('新增目標', () => {
      let m = measureFor(way, due); if (!krs.length && m.by === 'habit') m = { ...m, habitId: store.create('habit', { title: d.title, schedule: m.perWeek >= 7 ? { type: 'daily' } : { type: 'weekly', times: m.perWeek }, target: 1, unit: '次' }).id };
      return createGoal({ title: d.title, why: a.why || '', level: lv, period: periodOf(lv, due < today() ? today() : due), due, parentId: parent?.id || null, ...(krs.length ? { method: 'okr', keyResults: krs } : { method: 'smart', measure: m }) });
    });
    return { message: `目標定好了：${titleOf(g)}，${fmtShort(due)} 前。接著可以拆成幾步。`, data: { id: g.id, title: g.title, due, level: lv }, ids: [g.id], open: '#/planner/goal/' + g.id };
  },
  async break_down_goal(a, ctx) {
    const g = goalFrom(a.goal), into = a.into || (canSplit(g) ? 'goals' : 'tasks'), { rows } = await propose(g, into, { signal: ctx?.signal }), ids = split(g, rows, { source: ctx?.source });
    return { message: `${quote(titleOf(g))}拆成 ${ids.length} ${into === 'goals' ? '段' : '步'}了：${rows.slice(0, 4).map((r) => r.title).join('、')}${rows.length > 4 ? '…' : ''}。`, data: rows.map((r) => ({ title: r.title, when: r.when })), ids, open: '#/planner/goal/' + g.id };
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
    const b = a.text ? await readBack(a.text) : a; if (!b.deadline || !b.hours) return { message: '還要知道什麼時候要好、一共要幾小時。幫你打開來填。', open: `#/planner/back?title=${encodeURIComponent(b.title || '')}${b.deadline ? '&due=' + b.deadline : ''}${b.hours ? '&hours=' + b.hours : ''}` };
    if (b.deadline < today()) throw new Error('截止日已經過了，換一個日期。'); const q = quota({ minutes: b.hours * 60, deadline: b.deadline, perDay: b.per_day ? b.per_day * 60 : null }), head = sayQuota(q, b.title), data = { fits: q.fits, short: q.short, later: q.later, days: placeQuota(q).map((x) => `${x.date} ${timeOf(x.startAt)} ${fmtDuration(x.minutes)}`) };
    if (b.dry || !data.days.length) return { message: head + (q.short && q.later ? `延到 ${fmtShort(q.later)} 就排得下。` : ''), data };
    const r = await applyQuota(q, { title: b.title, deadline: b.deadline }); return { message: `${head}排進 ${r.ids.length} 個時間塊了。${q.short && q.later ? `延到 ${fmtShort(q.later)} 才排得完。` : ''}`, data, ids: [r.taskId, ...r.ids], open: '#/tasks/' + r.taskId, undo: r.undo };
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
// 「倒推 期末報告 12/31 要 10 小時」→ 事情、日期、幾小時
async function readBack(text) {
  const { parseWhen } = await import('../../nl/index.mjs'), { nlContext } = await import('../../ai/rules.mjs'), h = /(\d+(?:\.\d+)?)\s*(?:個)?\s*(?:小時|鐘頭|hr?s?)/i.exec(text), rest = h ? text.replace(h[0], ' ') : text, w = parseWhen(rest, nlContext()), cut = w?.span ? rest.slice(0, w.span[0]) + ' ' + rest.slice(w.span[1]) : rest;
  return { title: cut.replace(/(?:要|需要|大概|大約|一共|總共|之?前|截止|交)(?=\s|$)|[，,。]/g, ' ').replace(/\s+/g, ' ').trim(), deadline: w?.date || null, hours: h ? +h[1] : null };
}
export const summary = () => { const now = periodOf('week', today()); return { week: spanText(rangeOf('week', now)), room: weekRoom(now).reduce((n, d) => n + d.room, 0), goals: goalsIn('quarter', periodOf('quarter')).map((g) => titleOf(goalOf(g.id))) }; };
