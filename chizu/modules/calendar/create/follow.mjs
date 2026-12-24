// 一句修改 → 日程真的要變的欄位（update_event 的 changes）。
// 有說名字的（「把讀書會改成兩小時」）和接著上一句說的（「改成十點」「地點改在圖書館」「取消它」）都走這裡；後者說的就是剛剛那個日程（ctx.last）。
import { store } from '../../../core/store.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { parseEdit, applyEdit, parseSchedule, skipsHolidays } from '../../../nl/index.mjs';
import { occOf, isSeries } from '../open.mjs';
import { sayDay, localDay, localTime } from './words.mjs';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const FIELDS = ['title', 'location', 'url', 'priority', 'category', 'flexibility', 'recurrence', 'reminders'], names = (l) => l.map((x) => x.title ?? x.name ?? x);
/** 時間、重複、提醒互相牽動的部分交給 nl/apply，這裡只挑出真的不一樣的 */
export function changesOf(o, e, ctx) {
  const was = { ...o.event, startAt: o.startAt, endAt: o.endAt, allDay: o.allDay, note: '' }, now = applyEdit(was, e, { ...ctx, tz: calTz() }); if (!now) return {};
  const out = Object.fromEntries(FIELDS.filter((k) => !same(was[k], now[k])).map((k) => [k, now[k]]));
  for (const k of ['checklist', 'participants']) if (!same(names(was[k] || []), names(now[k] || []))) out[k] = names(now[k]);
  if (e.changes.note !== undefined) out.description = now.note && [o.event.description, now.note].filter(Boolean).join('\n');
  const time = (x) => ({ startAt: x.startAt, endAt: x.endAt, allDay: !!x.allDay }); if (!same(time(was), time(now)) || !Object.keys(out).length) Object.assign(out, time(now));
  return out;
}
// 「改到下午」「改到下週」還差哪一天、幾點：問了再算
export function asksOf(e, fill) {
  const { fuzzy = [], ...sure } = e.changes || {}, picked = {};
  return fuzzy.map((f) => ({ field: 'changes', text: `「${f.phrase}」是${f.field === 'date' ? '哪一天' : '幾點'}？`, type: f.field === 'date' ? 'date' : 'time', options: (f.suggest || []).map((v) => ({ label: f.field === 'date' ? sayDay(v) : v, value: v })), apply: (a, v) => { picked[f.field] = v; Object.assign(a, fill({ ...e, changes: { ...sure, ...picked } })); } }));
}

// ---------- 剛剛那個 ----------
// 上一步做出來（或找到）的東西，第一筆要是日程，不然說的就不是它
function lastOnes(ctx) { const l = [].concat(ctx?.last || []).map((id) => store.peek(id)).filter((x) => x && !x.deletedAt); return l[0]?.kind === 'event' ? l.filter((x) => x.kind === 'event').map((x) => occOf(x)).filter(Boolean).slice(0, 5) : []; }
const MADE = 30 * 60000, justMade = (ev) => Date.now() - Date.parse(ev.createdAt) < MADE, ONCE = /[這那]一?次|單次/;
// 剛建立的重複日程，改的是整串；原本就有的留給工具問動哪幾次
const scopeOf = (o, e, text) => { const s = !isSeries(o.event) ? null : e.scope !== 'one' ? e.scope : ONCE.test(text) ? 'one' : justMade(o.event) ? 'all' : null; return s ? { scope: s } : null; };
const WRONG = /^(?:啊|欸|不對|不是|錯了|說錯了|等等)+[，,\s]*(?:應該)?是(?=.)/;
/** make(o, e, text) → 工具參數；接得到就回 { args, score, ask }，剛剛有好幾個日程時先問是哪一個 */
function follow(text, ctx, ops, make) {
  const list = text.length > 60 || text.includes('\n') ? [] : lastOnes(ctx), said = text.trim().replace(WRONG, '改成');
  const read = (o) => { const e = parseEdit(said, { ...ctx, tz: calTz(), last: { title: titleOf(o.event), date: localDay(o.startAt), start: o.allDay ? null : localTime(o.startAt) } }); return e && ops.includes(e.op) && e.target?.last && !e.target.date && !e.target.start ? e : null; };
  const e = list.length && read(list[0]), fill = (o, edit = read(o)) => { const more = make(o, edit, text); return more && { id: o.event.id, date: o.originalDate, query: titleOf(o.event), ...more }; }, args = e && fill(list[0]); if (!args) return null;
  const which = { field: 'query', text: '說的是哪一個？', options: list.map((o) => ({ label: `${titleOf(o.event)}（${sayDay(localDay(o.startAt))}${o.allDay ? '' : ' ' + localTime(o.startAt)}）`, value: o.key })), apply: (a, v) => { const o = list.find((x) => x.key === v); if (o) Object.assign(a, fill(o)); } };
  const ask = list.length > 1 ? [which] : asksOf(e, (x) => fill(list[0], x)); return { args, score: 0.95, ...(ask.length ? { ask } : null) };
}
export const followUpdate = (text, ctx) => follow(text, ctx, ['move', 'update'], (o, e, s) => ({ changes: changesOf(o, e, ctx), ...scopeOf(o, e, s) }));
// 「國定假日不用」「12/30 不用」「除了明年一月」：剛剛那個重複的日程，哪幾次不要
export function followSkip(text, ctx) {
  const o = text.length > 40 || text.includes('\n') ? null : lastOnes(ctx)[0], ev = o?.event; if (!ev?.recurrence) return null;
  const change = (changes) => ({ args: { id: ev.id, date: o.originalDate, query: titleOf(ev), changes, scope: 'all' }, score: 0.95 }); if (skipsHolidays(text)) return change({ skipHolidays: true });
  const items = parseSchedule(`每天早上九點運動，${text}`, { ...ctx, tz: calTz(), last: null }).items, days = items.length === 1 && !items[0].note ? items[0].exceptionDates.filter((d) => occOf(`${ev.id}@${d}`)) : [];
  return days.length ? change({ exceptionDates: [...new Set([...(ev.exceptionDates || []), ...days])].sort() }) : null;
}
// 「取消」只標成取消、留著紀錄；說「刪掉」，或剛建立的重複日程整串不要了，才是刪掉
const isGone = (o, e, s) => /刪|移除|拿掉|丟掉/.test(s) || (isSeries(o.event) && justMade(o.event) && !ONCE.test(s));
export const followDrop = (text, ctx, gone) => follow(text, ctx, ['cancel'], (o, e, s) => (isGone(o, e, s) !== gone ? null : gone ? scopeOf(o, e, s) || {} : {}));
