// 每日計畫：1-3-5 加上時間塊；今天做不完、今天很累時，把可以動的往後移，並說清楚改了什麼。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { occurrencesOn, taskBlocks, tasksOn, loadOn, editEvent, isTaskOpen } from '../../core/agenda.mjs';
import { today, addDays, nowISO, dateOf, timeOf, fmtShort, diffMinutes } from '../../core/time.mjs';
import { suggest } from '../../cal/index.mjs';
import { slotsOf, suggest135, applySlots, applyMoves, spread, lightPlan, scoreOf, minutesFor, SIZES } from '../tasks/plan.mjs';
import { estimateFor, samples } from '../tasks/estimate.mjs';
import { isWaiting } from '../tasks/logic.mjs';
import { busyList, planOpts, roomOn, setKind, kindOf, energyOf } from './days.mjs';
import { draftOf } from './week.mjs';
import { weekdayName } from './periods.mjs';

export { SIZES, slotsOf };
const SPAN = 10;                                                                     // 往後挪最多看幾天

// ---------- 排好今天 ----------
/**
 * 1-3-5 已經挑的保留，空的位子補上，再替還沒排時間的找空檔。只算不改。
 * → { picks:[{ t, size, isNew }], blocks:[{ id, startAt, endAt, minutes }], failed:[{ t, why }], times:Map(id → 估時) }
 */
export function draftDay(date = today()) {
  const now = slotsOf(date), mine = SIZES.flatMap((s) => now[s.id].filter(isTaskOpen).map((t) => ({ t, size: s.id }))), fresh = suggest135(date).map((p) => ({ ...p, isNew: true })), hist = samples();
  const times = new Map([...mine, ...fresh].map(({ t }) => [t.id, t.estimate ? { minutes: t.estimate, from: 'own' } : estimateFor(t, hist)])), minutes = (p) => times.get(p.t.id).minutes, waits = ({ t }) => !t.plannedAt || dateOf(t.plannedAt) !== date || (date === today() && t.plannedAt < nowISO());
  // 最費力的先占精神好的時段，其他的從早的空檔接著放，不會把整個早上空下來
  const place = (list) => {
    const todo = list.filter(waits), ids = todo.map((p) => p.t.id), opts = planOpts(date, date), hard = todo.filter((p) => energyOf(p.t, p.size) === 'high'), easy = todo.filter((p) => !hard.includes(p)), busy = busyList(date, date, ids);
    const fit = (l, how, held = []) => (l.length ? suggest(l.map(({ t, size }) => ({ ...draftOf(t, hist, size), deadline: undefined, split: false })), [...busy, ...held], { ...opts, maxPerDay: Math.max(0, opts.maxPerDay - held.reduce((n, x) => n + x.minutes, 0)) }).find((p) => p.id === how) : { items: [], failed: [] });
    const a = fit(hard, 'spread'), b = fit(easy, 'pack', a.items.map((x) => ({ id: x.draft.id, title: x.draft.title, startAt: x.startAt, endAt: x.endAt, minutes: x.minutes })));
    return { items: [...a.items, ...b.items], failed: [...a.failed, ...b.failed] };
  };
  // 自己挑好的一定留著；幫忙挑的一件一件試，剩下的時間真的放得下才算，不然看起來永遠做不完
  let picks = [...mine], left = roomOn(date, date, { exclude: mine.map((p) => p.t.id) })[0].room - mine.reduce((n, p) => n + minutes(p), 0);
  for (const p of fresh) { if (minutes(p) > left || place([...picks, p]).failed.some((f) => f.draft.id === p.t.id)) continue; picks.push(p); left -= minutes(p); }
  const plan = place(picks);
  return { picks, times, full: !picks.length && fresh.length > 0, blocks: plan.items.map((x) => ({ id: x.draft.id, startAt: x.startAt, endAt: x.endAt, minutes: x.minutes })), failed: plan.failed.map((f) => ({ t: store.peek(f.draft.id), why: f.why })) };
}
/** 寫進去：一步復原 */
export const applyDay = (d, date = today()) => store.tx('排好今天', () => {
  applySlots(d.picks.filter((p) => p.isNew), date);
  for (const b of d.blocks) store.update(b.id, { plannedAt: b.startAt, estimate: b.minutes });
});

// ---------- 往後移 ----------
const flexible = (o) => o.event.flexibility === 'flexible' && !o.event.locked && !o.allDay && !['done', 'cancelled', 'started'].includes(o.event.status);
const eventDraft = (o) => ({ id: o.key, title: titleOf(o.event), durationMin: diffMinutes(o.startAt, o.endAt), split: false, occ: o });
/** 把彈性行程放到後面幾天的空檔 → { rows, stay } */
function relocate(occs, date, after = 1) {
  if (!occs.length) return { rows: [], stay: [] };
  const from = addDays(date, after), to = addDays(date, SPAN), keys = occs.map((o) => o.key), plan = suggest(occs.map(eventDraft), busyList(from, to, keys), planOpts(from, to))[0], by = new Map(occs.map((o) => [o.key, o]));
  return {
    rows: plan.items.map((x) => { const o = by.get(x.draft.id); return { id: o.key, kind: 'event', occ: o, title: titleOf(o.event), from: timeOf(o.startAt), startAt: x.startAt, endAt: x.endAt, toDay: dateOf(x.startAt), to: `${say(dateOf(x.startAt))} ${timeOf(x.startAt)}` }; }),
    stay: plan.failed.map((f) => ({ title: f.draft.title, why: f.why || '後面幾天找不到空檔' }))
  };
}
const say = (d) => (d === addDays(today(), 1) ? '明天' : d === today() ? '今天' : `${weekdayName(d)} ${fmtShort(d)}`);
/** 往後移到哪一天：休息日不放；本來就滿的、趕不上期限的往後排，一天最多再接 perDay 件 */
function spreadLater(list, date, perDay) {
  const from = addDays(date, 1), to = addDays(date, SPAN), hist = samples(), load = new Map(loadOn(from, to).map((d) => [d.date, d.ratio || 0])), days = roomOn(from, to).filter((d) => d.kind !== 'rest').map((d) => ({ date: d.date, room: d.room, n: 0 }));
  return list.map((t) => {
    if (t.repeat || !days.length) return spread([t], { from })[0]; const m = minutesFor(t, hist), late = (d) => !!t.due && t.due >= from && d.date > t.due;
    const cost = (d, i) => (load.get(d.date) || 0) + d.n * 0.35 + i * 0.12 + (d.n >= perDay ? 2 : 0) + (d.room < m ? 1 : 0) + (late(d) ? 4 : 0), best = days.map((d, i) => ({ d, c: cost(d, i) })).sort((a, b) => a.c - b.c)[0].d;
    best.n++; best.room -= m; return { t, to: best.date };
  });
}
const taskRow = (r) => ({ id: r.t.id, kind: 'task', t: r.t, title: titleOf(r.t), from: r.t.due && r.t.due < today() ? `${fmtShort(r.t.due)} 到期` : '今天', toDay: r.to, to: say(r.to), repeat: r.repeat });

/** 今天做不完：非交不可的、已經排好的先留，其他看還放不放得下，放不下的往後移。固定的行程不動 */
export function overflow(date = today()) {
  const { due, plan, doing, late } = tasksOn(date), hist = samples(), isToday = date === today(), now = nowISO(), picked = (t) => t.slot?.date === date || (t.plannedAt && dateOf(t.plannedAt) === date);
  const list = [...new Set([...late, ...due, ...plan, ...doing.filter(picked)])].filter((t) => !isWaiting(t) && !t.someday), must = (t) => !!t.due && t.due <= date && (!!t.dueTime || ['critical', 'high'].includes(t.priority)), rank = (t) => (must(t) ? 2 : picked(t) ? 1 : 0);
  let room = roomOn(date, date, { exclude: list.map((t) => t.id) })[0].room; const keep = [], move = [];
  for (const t of [...list].sort((a, b) => rank(b) - rank(a) || scoreOf(b, date) - scoreOf(a, date))) { const m = Math.max(5, minutesFor(t, hist) - (t.spentMinutes || 0)); if (must(t) || m <= room) { keep.push(t); room -= m; } else move.push(t); }
  const missed = occurrencesOn(date).filter((o) => flexible(o) && (isToday ? o.endAt <= now : true)), { rows, stay } = relocate(missed, date);
  return { keep, stay, rows: [...spreadLater(move, date, 3).map(taskRow), ...rows] };
}
/** 今天很累：只留最少的，其餘連同彈性行程都挪走，今天改成「少做一點」 */
export function easyPlan(date = today()) {
  const light = lightPlan(date), now = nowISO(), later = occurrencesOn(date).filter((o) => flexible(o) && (date !== today() || o.startAt > now)), { rows, stay } = relocate(later, date);
  return { keep: light.filter((r) => r.keep).map((r) => ({ t: r.t, why: r.why })), stay, rows: [...spreadLater(light.filter((r) => !r.keep).map((r) => r.t), date, 2).map(taskRow), ...rows] };
}
/** 套用挑好的那幾列。easy：順便把今天記成「少做一點」。回傳一個復原函式 */
export function applyRows(rows, { label = '把做不完的往後移', easy, date = today() } = {}) {
  let back = null; const before = store.lastTx;
  store.tx(label, () => {
    applyMoves(rows.filter((r) => r.kind === 'task').map((r) => ({ t: r.t, to: r.toDay, repeat: r.repeat })), label);
    for (const r of rows) if (r.kind === 'event') editEvent(r.occ, { startAt: r.startAt, endAt: r.endAt }, { scope: 'one', label });
  });
  const step = store.lastTx !== before ? store.lastTx : null; if (easy && kindOf(date) === 'normal') back = setKind(date, 'light');
  return store.addUndo(label, () => { if (step) store.undoStep(step); back?.(); });
}

// ---------- 看今天 ----------
/** 今天的時間軸：行程和排好的待辦，照時間排 */
export const axisOf = (date) => [...occurrencesOn(date).filter((o) => !o.allDay && o.event.status !== 'cancelled'), ...taskBlocks(date)].sort((a, b) => a.startAt.localeCompare(b.startAt));
export const allDayOf = (date) => occurrencesOn(date).filter((o) => o.allDay && o.event.status !== 'cancelled');
export const estimateText = (e) => (!e ? '' : e.from === 'own' ? '' : e.from === 'history' ? `照以前做過的 ${e.samples.length} 件估` : '還沒有類似的紀錄，先抓一個大概');
export const placed = (t, date) => (t.plannedAt && dateOf(t.plannedAt) === date ? timeOf(t.plannedAt) : '');
