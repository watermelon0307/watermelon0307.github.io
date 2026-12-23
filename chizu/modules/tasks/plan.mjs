// 今天怎麼排：1-3-5、今天很累時減量、過期的重新排。這裡只算出建議，按了才改，而且一步就能復原。
import { store } from '../../core/store.mjs';
import { tasksOn, loadOn, wasDoneOn } from '../../core/agenda.mjs';
import { today, addDays, diffDays, daysOf, dateOf, fmtRelDay, toDate, ymd } from '../../core/time.mjs';
import { nextOccurrence, taskAsEvent } from '../../cal/recur.mjs';
import { live, isOpen, isWaiting, isLate, blockersOf, dayPatch, dayOf } from './logic.mjs';
import { estimateFor, samples } from './estimate.mjs';
import { typeOf } from './steps.mjs';

export const SIZES = [{ id: 'big', max: 1, name: '一件大事', hint: '今天只做成這件也很好' }, { id: 'mid', max: 3, name: '三件中的', hint: '' }, { id: 'small', max: 5, name: '五件小的', hint: '' }];
export const doneFor = (t, date = today()) => t.status === 'done' || wasDoneOn(t, date);
export const minutesFor = (t, list) => t.estimate || estimateFor(t, list).minutes;

// 有多該今天做：過期、今天到期最前面，再看打算哪天、正在做、重要性
export function scoreOf(t, date = today()) {
  const n = t.due ? diffDays(date, t.due) : null, day = t.plannedAt ? dateOf(t.plannedAt) : t.start; let s = 0;
  if (n != null) s += n < 0 ? 60 + Math.min(15, -n) : n === 0 ? 55 : n === 1 ? 32 : n <= 7 ? 20 - n : 2;
  if (day) s += day === date ? 45 : day < date ? 28 : diffDays(date, day) > 1 ? -12 : 0;
  if (t.status === 'doing') s += 20; return s + ({ critical: 30, high: 18, low: -10 }[t.priority] || 0);
}
const ready = (t) => isOpen(t) && !t.someday && !isWaiting(t) && !blockersOf(t).length;
// 可以挑進今天的：照「有多該今天做」排
export const candidates = (date = today()) => live().filter((t) => ready(t) && t.slot?.date !== date && !wasDoneOn(t, date)).map((t) => ({ t, score: scoreOf(t, date) })).sort((a, b) => b.score - a.score || a.t.createdAt.localeCompare(b.t.createdAt)).map((x) => x.t);

// ---------- 1-3-5 ----------
export function slotsOf(date = today()) {
  const out = { big: [], mid: [], small: [] }; for (const t of live()) if (t.slot?.date === date && t.status !== 'cancelled') out[t.slot.size]?.push(t);
  for (const k in out) out[k].sort((a, b) => (a.slot.order || 0) - (b.slot.order || 0)); return out;
}
// 接下來做哪件：先看今天排好的 1-3-5（大事在前），再看其他該做的
export const upNext = (date = today()) => [...Object.values(slotsOf(date)).flat().filter((t) => ready(t) && !doneFor(t, date)), ...candidates(date)];
// 過期的不改期限：它本來就在今天的清單裡，改了就看不出已經晚了
const slotPatch = (t, size, order, date) => ({ slot: { date, size, order }, ...(!isLate(t) && dayOf(t) !== date && t.due !== date && { ...dayPatch(t, date) }) });
export const putSlot = (id, size, date = today(), order) => { const n = slotsOf(date)[size].filter((t) => t.id !== id); return store.tx('排進今天的 1-3-5', () => { const at = order ?? n.length; n.forEach((t, i) => store.update(t.id, { slot: { ...t.slot, order: i < at ? i : i + 1 } })); store.update(id, slotPatch(store.peek(id), size, at, date)); }); };
export const dropSlot = (id) => store.update(id, { slot: null }, { label: '拿出 1-3-5' });
export function suggest135(date = today()) {
  const now = slotsOf(date), hist = samples(), pool = candidates(date).map((t) => ({ t, score: scoreOf(t, date), m: minutesFor(t, hist) })), pick = [], left = () => pool.filter((x) => !pick.some((p) => p.t.id === x.t.id));
  // 沒有日期也不急的，只有在今天東西很少時才拿來補
  const strong = pool.filter((x) => x.score >= 15).length, ok = (x) => x.score >= 15 || strong < 4;
  if (!now.big.length) { const b = left().filter(ok).slice(0, 8).sort((a, c) => c.score + (c.m >= 45 ? 22 : c.m < 20 ? -25 : 0) - (a.score + (a.m >= 45 ? 22 : a.m < 20 ? -25 : 0)))[0]; if (b) pick.push({ t: b.t, size: 'big' }); }
  for (const x of left().filter((y) => ok(y) && y.m >= 20 && y.m <= 150).slice(0, 3 - now.mid.length)) pick.push({ t: x.t, size: 'mid' });
  for (const x of left().filter((y) => ok(y) && y.m <= 30).slice(0, 5 - now.small.length)) pick.push({ t: x.t, size: 'small' });
  return pick;
}
export const applySlots = (picks, date = today(), label = '排好今天的 1-3-5') => store.tx(label, () => { const now = slotsOf(date), n = { big: now.big.length, mid: now.mid.length, small: now.small.length }; for (const p of picks) store.update(p.t.id, slotPatch(store.peek(p.t.id), p.size, n[p.size]++, date)); });

// ---------- 換一天 ----------
// 把要延的事攤到接下來幾天：看那幾天本來就多滿，一天最多三件，來得及的不排到期限後面
export function spread(list, { from = addDays(today(), 1), days = 7, perDay = 3 } = {}) {
  const span = daysOf(from, addDays(from, days - 1)), load = new Map(loadOn(span[0], span.at(-1)).map((d) => [d.date, d.ratio || 0])), used = new Map(span.map((d) => [d, 0])), hist = samples();
  return list.map((t) => {
    const next = t.repeat ? nextOccurrence(taskAsEvent({ ...t, due: t.due || today() }), from) : null; if (next) return { t, to: ymd(toDate(next.startAt)), repeat: true };
    const okDays = span.filter((d) => used.get(d) < perDay && (!t.due || t.due < from || d <= t.due)), best = (okDays.length ? okDays : span).map((d, i) => ({ d, cost: (load.get(d) || 0) + used.get(d) * 0.35 + i * 0.12 })).sort((a, b) => a.cost - b.cost)[0].d;
    used.set(best, used.get(best) + 1); load.set(best, (load.get(best) || 0) + minutesFor(t, hist) / 480); return { t, to: best };
  });
}
// 今天很累：只留必要的，其他換一天。→ [{ t, keep, why, to }]
export function lightPlan(date = today()) {
  const on = tasksOn(date), list = [...on.late, ...on.due, ...on.plan].filter((t) => !t.someday && !isWaiting(t)), must = (t) => (/藥/.test(t.title) ? '跟身體有關' : t.dueTime && t.due === date ? `約好 ${t.dueTime} 前` : (t.due && t.due <= date && ['critical', 'high'].includes(t.priority)) ? (t.due < date ? '過期了，而且重要' : '今天到期，而且重要') : '');
  const rows = list.map((t) => ({ t, why: must(t) })); if (rows.length && !rows.some((r) => r.why)) { const top = [...rows].sort((a, b) => scoreOf(b.t, date) - scoreOf(a.t, date) || (a.t.estimate || 30) - (b.t.estimate || 30))[0]; top.why = '只留這一件就好'; }
  const move = new Map(spread(rows.filter((r) => !r.why).map((r) => r.t), { perDay: 2 }).map((x) => [x.t.id, x])), all = new Map(spread(rows.map((r) => r.t), { perDay: 3 }).map((x) => [x.t.id, x]));
  return rows.map((r) => ({ ...r, keep: !!r.why, to: (move.get(r.t.id) || all.get(r.t.id)).to, repeat: !!r.t.repeat })).sort((a, b) => b.keep - a.keep);
}
export const applyMoves = (rows, label = '換一天做') => store.tx(label, () => { for (const r of rows) { const t = store.peek(r.t.id); if (!t) continue; store.update(t.id, { ...(r.repeat ? { due: r.to } : dayPatch(t, r.to)), ...(t.slot && { slot: null }) }); } });
export const applyLight = (rows) => applyMoves(rows.filter((r) => !r.keep), '今天先做必要的');
// 過期的重新排。to：'today' 都改今天｜'spread' 攤到這幾天｜日期
export function overduePlan(to = 'spread') {
  const late = live().filter((t) => isLate(t) && !t.someday).sort((a, b) => scoreOf(b) - scoreOf(a)); if (to !== 'spread') return late.map((t) => ({ t, to: to === 'today' ? today() : to }));
  return spread(late, { from: today(), days: 5 }).map((r) => (r.repeat ? { ...r, repeat: false, to: today() } : r));
}
export const rowText = (r) => `${r.t.title}：${r.t.due ? fmtRelDay(r.t.due) : '今天'} → ${fmtRelDay(r.to)}`;
export const kindOfWork = (t) => typeOf(t.title);
