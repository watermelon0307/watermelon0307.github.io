// 習慣的規則：哪一天該做、做到了沒、累積多少、通常星期幾做得到。沒有畫面，今日小工具、流程、工具都可以用。
//   wantedOn(h, 日期) 這天該不該做　doneOn(h, 日期) 做到了沒　tap(h, 日期) 打一次卡　setValue(id, 日期, 數字)　addMinutesTo(id, 日期, 分鐘)
//   schedule：{ type:'daily' }　{ type:'weekdays', days:[1–7] }　{ type:'weekly', times }　{ type:'every', interval, from }　{ type:'monthly', times }
//   measure：check 有做就好、count 數量（target＋unit）、time 分鐘（接專注）；avoid＝想少做的，target 是上限（daily 算每天、weekly 每週、monthly 每月）
// 沒做到不扣分、不歸零：累積的天數只會往上加。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, diffDays, weekday, startOfWeek, startOfMonth, endOfMonth, daysOf, dateOf, at, fmtShort, WEEK } from '../../core/time.mjs';

export const measureOf = (h) => h.measure || (/^(分鐘|分|小時|min)/.test(h.unit || '') ? 'time' : h.target > 1 ? 'count' : 'check');
export const targetOf = (h) => (h.avoid ? Math.max(0, h.target ?? 1) : Math.max(1, h.target || 1));
export const unitOf = (h) => (measureOf(h) === 'time' ? '分鐘' : h.unit || '次');
export const valueOn = (h, date = today()) => { const v = h.logs?.[date]; return v === true ? 1 : +v || 0; };
export const skippedOn = (h, date = today()) => !!h.skips?.[date];
export const pausedOn = (h, date = today()) => (h.pauses || []).some((p) => date >= p.from && (!p.to || date <= p.to)) || (!!h.paused && !(h.pauses || []).some((p) => !p.to) && date >= today());
export const live = () => store.all('habit', { archived: false }).slice().sort((a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt < b.createdAt ? -1 : 1));
export const bornOn = (h) => { const first = Object.keys(h.logs || {}).filter((d) => valueOn(h, d) > 0).sort()[0], made = dateOf(h.createdAt); return first && first < made ? first : made; };

// ---------- 這天該不該做、做到了沒 ----------
const typeOf = (h) => h.schedule?.type || 'daily', times = (h) => Math.max(1, h.schedule?.times || 1);
export const periodOf = (h, date) => (typeOf(h) === 'weekly' ? [startOfWeek(date), addDays(startOfWeek(date), 6)] : typeOf(h) === 'monthly' ? [startOfMonth(date), endOfMonth(date)] : [date, date]);
const reached = (h, date) => valueOn(h, date) >= targetOf(h);
// 一段期間裡做到幾天（想少做的：總共幾次）
export const countIn = (h, from, to) => { let n = 0; for (const d in h.logs || {}) if (d >= from && d <= to) n += h.avoid ? valueOn(h, d) : reached(h, d) ? 1 : 0; return n; };
export function doneOn(h, date = today()) { if (!h.avoid) return reached(h, date); const [a, b] = periodOf(h, date); return countIn(h, a, b) <= targetOf(h); }
export function wantedOn(h, date = today()) {
  if (pausedOn(h, date) || skippedOn(h, date)) return false; if (h.avoid) return true; const s = h.schedule || {};
  if (s.type === 'weekdays') return (s.days || []).includes(weekday(date)); if (s.type === 'weekly' || s.type === 'monthly') { const [a, b] = periodOf(h, date); return reached(h, date) || countIn(h, a, b) < times(h); }
  if (s.type === 'every') { if (reached(h, date)) return true; const last = lastDone(h, addDays(date, -1)), n = Math.max(1, s.interval || 2); return last ? diffDays(last, date) >= n : date >= (s.from || dateOf(h.createdAt)); }
  return true;
}
export function lastDone(h, until = today()) { let r = null; for (const d in h.logs || {}) if (d <= until && reached(h, d) && (!r || d > r)) r = d; return r; }
// 今天的狀態：done 做到了、todo 還沒、skip 跳過、paused 暫停、rest 今天不用、over 超過上限
export function stateOf(h, date = today()) { if (pausedOn(h, date)) return 'paused'; if (h.avoid) return doneOn(h, date) ? 'done' : 'over'; if (reached(h, date)) return 'done'; return skippedOn(h, date) ? 'skip' : wantedOn(h, date) ? 'todo' : 'rest'; }
export const dueOn = (date = today()) => live().filter((h) => !h.avoid && ['todo', 'done'].includes(stateOf(h, date)));

// ---------- 寫紀錄 ----------
const put = (h, date, value) => { const logs = { ...h.logs }, skips = { ...h.skips }, v = Math.max(0, Math.round(value * 100) / 100); if (v) logs[date] = v; else delete logs[date]; delete skips[date]; return { logs, skips }; };
export function setValue(id, date, value, { label, ...opts } = {}) { const h = store.peek(id); if (!h || date > today()) return null; return store.update(id, put(h, date, value), { label: label || `「${titleOf(h)}」${fmtShort(date)}`, ...opts }); }
export const stepOf = (h) => h.step || (targetOf(h) >= 1000 ? 100 : targetOf(h) >= 200 ? 50 : targetOf(h) >= 50 ? 10 : targetOf(h) >= 20 ? 5 : 1);
// 點一下：有做就好的切換，數量加一份，想少做的記一次
export function tap(h, date = today()) { const v = valueOn(h, date); return measureOf(h) === 'check' && !h.avoid ? setValue(h.id, date, v ? 0 : 1, { label: v ? `取消「${titleOf(h)}」` : `「${titleOf(h)}」做了` }) : setValue(h.id, date, v + (h.avoid ? 1 : stepOf(h)), { label: `「${titleOf(h)}」加 ${h.avoid ? 1 : stepOf(h)} ${unitOf(h)}` }); }
export function addMinutesTo(id, date, minutes) { const h = store.peek(id); if (!h || h.deletedAt || !minutes) return null; const add = measureOf(h) === 'time' ? minutes : minutes > 0 && !reached(h, date) ? targetOf(h) : 0; return add ? setValue(id, date, valueOn(h, date) + add) : null; }
export function setSkip(id, date, on = true) { const h = store.peek(id), skips = { ...h.skips }; if (on) skips[date] = true; else delete skips[date]; return store.update(id, { skips }, { label: on ? `跳過「${titleOf(h)}」` : `不跳過「${titleOf(h)}」` }); }
export function setPaused(id, on = true) { const h = store.peek(id), T = today(), open = (h.pauses || []).some((p) => !p.to), pauses = on ? (open ? h.pauses : [...(h.pauses || []), { from: T, to: null }]) : (h.pauses || []).map((p) => (p.to ? p : { ...p, to: addDays(T, -1) })).filter((p) => p.to >= p.from); return store.update(id, { paused: on, pauses }, { label: on ? `暫停「${titleOf(h)}」` : `繼續「${titleOf(h)}」` }); }

// ---------- 說成一句話 ----------
export function scheduleText(h) { const s = h.schedule || {}, d = (s.days || []).slice().sort((a, b) => a - b); if (h.avoid) return `${s.type === 'weekly' ? '每週' : s.type === 'monthly' ? '每月' : '每天'}最多 ${targetOf(h)} ${unitOf(h)}`; return s.type === 'weekdays' ? (d.join() === '1,2,3,4,5' ? '平日' : d.join() === '6,7' ? '週末' : d.length === 7 ? '每天' : `每週${d.map((x) => WEEK[x % 7]).join('、')}`) : s.type === 'weekly' ? `每週 ${times(h)} 次` : s.type === 'monthly' ? `每月 ${times(h)} 次` : s.type === 'every' ? (s.interval > 1 ? `每 ${s.interval} 天` : '每天') : '每天'; }
export const goalText = (h) => (h.avoid || measureOf(h) === 'check' ? '' : `${targetOf(h)} ${unitOf(h)}`);
export const describe = (h) => [scheduleText(h), goalText(h)].filter(Boolean).join('・');
export function progressText(h, date = today()) {
  const s = stateOf(h, date), v = valueOn(h, date), m = measureOf(h), [a, b] = periodOf(h, date), n = countIn(h, a, b), per = typeOf(h) === 'weekly' ? '這週' : typeOf(h) === 'monthly' ? '這個月' : '今天';
  if (s === 'paused') return '暫停中'; if (h.avoid) return `${per} ${n}／${targetOf(h)} ${unitOf(h)}`; if (s === 'skip') return '今天跳過'; const more = per === '今天' ? '' : `${per} ${n}／${times(h)} 次`;
  if (s === 'rest') return more ? `${per}夠了` : typeOf(h) === 'every' ? `${diffDays(date, nextWanted(h, date)) === 1 ? '明天' : `${diffDays(date, nextWanted(h, date))} 天後`}再做` : '今天不用'; const own = m === 'check' ? (s === 'done' ? '做了' : '') : `${v}／${targetOf(h)} ${unitOf(h)}`; return [own, more].filter(Boolean).join('・') || '還沒做';
}
export function nextWanted(h, date = today()) { for (let i = 1; i < 60; i++) if (wantedOn(h, addDays(date, i))) return addDays(date, i); return null; }

// ---------- 累積與回顧 ----------
// 做到過幾天。想少做的，算「守住的日子」，今天還沒過完不算
export function grown(h, T = today()) { if (!h.avoid) { let n = 0; for (const d in h.logs || {}) if (d <= T && reached(h, d)) n++; return n; } const from = bornOn(h); return from >= T ? 0 : daysOf(from < addDays(T, -400) ? addDays(T, -400) : from, addDays(T, -1)).filter((d) => !pausedOn(h, d) && doneOn(h, d)).length; }
const STEPS = [1, 4, 10, 25, 60];                                                    // 長大的門檻：剛開始很快就看得到變化
export const levelOf = (n) => STEPS.filter((x) => n >= x).length;                    // 0（還沒開始）–5
export const toNext = (n) => { const x = STEPS.find((s) => s > n); return x ? x - n : null; };
export function yearData(h, year) { const T = today(), a = `${year}-01-01`, b = `${year}-12-31`, out = []; for (const d in h.logs || {}) if (d >= a && d <= b && valueOn(h, d) > 0) out.push({ date: d, value: measureOf(h) === 'check' ? 1 : valueOn(h, d) }); return { data: out.sort((x, y) => (x.date < y.date ? -1 : 1)), from: a, to: b < T ? b : T }; }
// 通常星期幾做得到：看最近 12 週，只算那天本來該做的。資料不到兩週就回 null
export function byWeekday(h, T = today()) {
  const from = [bornOn(h), addDays(T, -83)].sort()[1]; if (diffDays(from, T) < 13) return null; const s = h.schedule || {}, out = Array.from({ length: 7 }, (_, i) => ({ day: i + 1, name: WEEK[(i + 1) % 7], done: 0, of: 0 }));
  for (const d of daysOf(from, T)) { if (pausedOn(h, d) || skippedOn(h, d) || (s.type === 'weekdays' && !(s.days || []).includes(weekday(d))) || (d === T && !reached(h, d))) continue; const w = out[weekday(d) - 1]; w.of++; if (h.avoid ? valueOn(h, d) === 0 : reached(h, d)) w.done++; }
  return out.map((w) => ({ ...w, rate: w.of ? w.done / w.of : null }));
}
export function weekdayText(list) { const l = (list || []).filter((w) => w.of >= 2 && w.rate >= 0.5).sort((a, b) => b.rate - a.rate), top = l.filter((w) => w.rate >= l[0].rate - 0.12).sort((a, b) => a.day - b.day); if (!top.length) return ''; return top.length >= 6 ? '每一天都差不多' : `多半在週${top.map((w) => w.name).join('、')}`; }

// ---------- 提醒 ----------
// 只在該做、還沒做、沒跳過、沒暫停的那天提醒一次；做了就不會響
export function remindersBetween({ from, to }, { log, skip, open } = {}) {
  const out = []; for (const h of live()) for (const r of h.reminders || []) { if (!r.time || h.avoid) continue; for (let d = dateOf(new Date(from)); d <= dateOf(new Date(to)); d = addDays(d, 1)) { const t = +at(d, r.time); if (t < from || t > to || stateOf(h, d) !== 'todo') continue; out.push({ key: `habit-${h.id}-${d}-${r.time}`, at: t, title: titleOf(h), body: h.cue || [progressText(h, d) === '還沒做' ? '' : progressText(h, d)].join(''), icon: h.icon || 'plant', tone: 'matcha', open: '#/habits', actions: measureOf(h) === 'time' ? [{ id: 'go', label: '開始做', run: () => open?.(h) }, { id: 'skip', label: '今天跳過', run: () => skip?.(h, d) }] : [{ id: 'done', label: measureOf(h) === 'check' ? '做了' : `加 ${stepOf(h)} ${unitOf(h)}`, run: () => log?.(h, d) }, { id: 'skip', label: '今天跳過', run: () => skip?.(h, d) }] }); } }
  return out;
}
// 今天想養成的習慣做了幾個
export const todayCount = (date = today()) => { const l = dueOn(date); return { all: l.length, done: l.filter((h) => stateOf(h, date) === 'done').length }; };
