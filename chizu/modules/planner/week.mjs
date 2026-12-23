// 每週計畫：上週沒做完的、三件重要的、三種排法。這裡只算，按了才寫進日曆。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, dateOf, fmtShort } from '../../core/time.mjs';
import { suggest } from '../../cal/index.mjs';
import { live, isOpen, isWaiting, blockersOf, dayOf } from '../tasks/logic.mjs';
import { scoreOf, minutesFor } from '../tasks/plan.mjs';
import { samples } from '../tasks/estimate.mjs';
import { rangeOf, periodOf, weekdayName } from './periods.mjs';
import { goals, goalOf } from './goals.mjs';
import { busyList, planOpts, bestStart, energyOf, roomOn } from './days.mjs';

// ---------- 這一週記下的 ----------
const KEEP = 16;
export const weekNote = (week) => settings.get('plan.weeks', {})[week] || { focus: [] };
export function setWeek(week, patch) { settings.set('plan.weeks', (v = {}) => Object.fromEntries(Object.entries({ ...v, [week]: { focus: [], ...v[week], ...patch } }).sort((a, b) => b[0].localeCompare(a[0])).slice(0, KEEP))); }
export const focusOf = (week) => weekNote(week).focus.map((id) => store.get(id)).filter((t) => t && !t.deletedAt);

const can = (t) => isOpen(t) && !t.someday && !isWaiting(t);
/** 這一週之前就該做、到現在還沒做完的 */
export function leftovers(week) { const { from } = rangeOf('week', week); return live().filter((t) => can(t) && dayOf(t) && dayOf(t) < from).sort((a, b) => scoreOf(b) - scoreOf(a)); }
/** 可以挑成重要的：[{ t, why }]，最該做的在前面。picked 裡的做完就輪到的那一件也算，可以一起排 */
export function pool(week, picked = []) {
  const { from, to } = rangeOf('week', week), going = new Set(goals().filter((g) => g.status === 'active').map((g) => g.id)), projects = new Map(store.all('project', { archived: false }).map((p) => [p.id, p]));
  const goalFor = (t) => goalOf(going.has(t.goalId) ? t.goalId : projects.get(t.projectId)?.goalId);
  return live().filter((t) => can(t) && !t.parentId && blockersOf(t).every((b) => picked.includes(b.id))).map((t) => {
    const g = goalFor(t), wait = blockersOf(t)[0], day = t.due || dayOf(t), late = day && day < from, soon = t.due && t.due <= to;
    const why = wait ? `接在「${titleOf(wait)}」後面` : late ? '之前沒做完' : soon ? `${weekdayName(t.due)}到期` : g ? titleOf(g) : dayOf(t) && dayOf(t) <= to ? '打算這週做' : '';
    return { t, goal: g, why, score: scoreOf(t, today()) + (g ? 25 : 0) + (soon ? 15 : 0) + (['high', 'critical'].includes(t.priority) ? 10 : 0) };
  }).sort((a, b) => b.score - a.score || a.t.createdAt.localeCompare(b.t.createdAt));
}
/** 先幫忙挑三件：盡量不要全部來自同一個目標 */
export function pickThree(week) {
  const out = [], used = new Set(), list = pool(week).filter((x) => x.score > 0);
  for (const x of list) { if (out.length === 3) break; const k = x.goal?.id; if (k && used.has(k) && list.some((y) => !out.includes(y) && y !== x && y.goal?.id !== k && y.score > 15)) continue; if (k) used.add(k); out.push(x); }
  return out.map((x) => x.t.id);
}

// ---------- 三種排法 ----------
export const draftOf = (t, hist = samples(), size) => ({ id: t.id, title: titleOf(t), durationMin: Math.max(15, minutesFor(t, hist) - (t.spentMinutes || 0)), deadline: t.due ? dateOf(t.due) : undefined, priority: t.priority, blockedBy: t.blockedBy, fuzzy: bestStart(energyOf(t, size)) });
/** 把這幾件排進這一週的空檔。要排的先從「已經占住的」裡拿掉，才排得到更好的時間 */
export function weekPlans(ids, week, { maxBlock = 120 } = {}) {
  const { from, to } = rangeOf('week', week), first = from > today() ? from : today(); if (first > to || !ids.length) return [];
  // 已經到期的還是要排，只是盡快：當成明天前要做完
  const hist = samples(), soon = addDays(first, 1), drafts = ids.map((id) => store.peek(id)).filter(Boolean).map((t) => draftOf(t, hist)).map((d) => (d.deadline && d.deadline <= first ? { ...d, deadline: soon } : d));
  return suggest(drafts, busyList(first, to, ids), planOpts(first, to, { maxBlock }));
}
/** 選了一種才寫進去 → { ids, undo } */
export async function applyPlan(plan) { const { usePlan } = await import('../calendar/plan/split.mjs'); return usePlan(plan, plan.items.map((x) => x.draft)); }
/** 可用的時間：[{ date, room… }]，今天以前的不算 */
export const weekRoom = (week, o) => { const { from, to } = rangeOf('week', week), first = from > today() ? from : today(); return first > to ? [] : roomOn(first, to, o); };
export const nextWeek = (week) => periodOf('week', addDays(rangeOf('week', week).from, 7));
export const whenText = (t) => (t.due ? `${fmtShort(t.due)} 到期` : dayOf(t) ? `原本 ${fmtShort(dayOf(t))}` : '沒有日期');
