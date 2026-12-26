// 計時。狀態存在設定的 focus.now：關掉分頁、重新整理、換一個分頁都接得回來；時間用時刻相減，手機睡著也不會變慢。
// 一段：{ id, kind:'focus'|'break'|'over', minutes（0＝往上數）, acc 已經過的毫秒, from 這次從何時開始（暫停時是 null）, began, taskId, title, round, endAt }
import { signal, effect } from '../../core/lib.mjs';
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { dismiss } from '../../core/remind.mjs';
import { shortId } from '../../core/id.mjs';
import { toISO, today, dateOf, fmtDuration } from '../../core/time.mjs';
import { isTaskOpen, byUrgency } from '../../core/agenda.mjs';

const KEY = 'focus.now', put = (v) => settings.set(KEY, v || undefined);
export const tick = signal(Date.now());
export const now = () => settings.get(KEY, null);
export const prefs = () => ({ minutes: 25, rest: 5, long: 15, every: 4, auto: false, goal: 0, ...settings.get('focus.prefs', {}), ...(settings.get('focus.minutes') && { minutes: settings.get('focus.minutes') }) });
export const setPrefs = ({ minutes, ...p }) => { if (minutes) settings.set('focus.minutes', minutes); if (Object.keys(p).length) settings.set('focus.prefs', { ...settings.peek('focus.prefs', {}), ...p }); };
export const passed = (r, t = Date.now()) => Math.max(0, (r.acc || 0) + (r.from ? t - r.from : 0));
export const leftOf = (r, t = Date.now()) => (r.minutes ? r.minutes * 60000 - passed(r, t) : 0);
export const isRunning = (r = now()) => !!r && r.kind !== 'over';
// 還沒做完的全部待辦，急的在前
export const todo = () => store.all('task', { archived: false }).filter(isTaskOpen).sort(byUrgency);
export const nameOf = (r) => r?.title || (r?.taskId && store.peek(r.taskId) && titleOf(store.peek(r.taskId))) || '';

// 已經按了下一步，時間到的提醒卡就不用留著
const hush = (r) => { if (r) dismiss('focus:' + r.id); };
export function start({ minutes = prefs().minutes, taskId = null, title = '', round, habitId } = {}) {
  const old = settings.peek(KEY); hush(old); if (isRunning(old)) finish(old, { quiet: true });
  const t = Date.now(), last = settings.peek('focus.round', {}); put({ id: shortId(), kind: 'focus', minutes, acc: 0, from: t, began: t, taskId, title, ...(habitId && { habitId }), round: round || (last.day === today() ? last.n : 0) + 1 });
}
export function rest(minutes) { const t = Date.now(), o = settings.peek(KEY), p = prefs(), n = o?.round || 0; hush(o); put({ id: shortId(), kind: 'break', minutes: minutes || (n && n % p.every === 0 ? p.long : p.rest), acc: 0, from: t, began: t, taskId: o?.taskId || null, title: o?.title || '', ...(o?.habitId && { habitId: o.habitId }), round: n }); }
export const pause = () => { const r = settings.peek(KEY); if (r?.from) put({ ...r, acc: passed(r), from: null }); };
export const resume = () => { const r = settings.peek(KEY); if (r && !r.from && r.kind !== 'over') put({ ...r, from: Date.now() }); };
export const more = (m) => { const r = settings.peek(KEY); if (r?.minutes) put({ ...r, minutes: r.minutes + m }); };
export const patch = (p) => { const r = settings.peek(KEY); if (r) put({ ...r, ...p }); };
export const clear = () => { hush(settings.peek(KEY)); put(null); };

/** 記成一筆專注。做的是待辦時，也算進那件事花的時間 */
export function logSession({ id, startAt, endAt, minutes, taskId, title = '', category, type = 'focus', habitId }) {
  const t = taskId && store.peek(taskId); return store.tx(`專注 ${fmtDuration(minutes)}`, () => { const s = store.create('session', { ...(id && { id }), type, startAt, endAt, minutes, taskId: t ? taskId : null, projectId: t?.projectId || null, category: category || t?.category || null, title: t && title === titleOf(t) ? '' : title, ...(habitId && { habitId }) }); if (t) store.update(taskId, { spentMinutes: (t.spentMinutes || 0) + minutes }, { keepTime: true }); return s; });
}
/** 從習慣島開始的計時：做了幾分鐘就加幾分鐘 */
const toHabit = async (s) => { const h = s.habitId && store.peek(s.habitId); if (!h || h.deletedAt || h.link) return; const m = await import('../habits/data.mjs'); m.addOn(h.id, dateOf(s.startAt), s.minutes); };
export function dropSession(id) { const s = store.peek(id), t = s?.taskId && store.peek(s.taskId); store.tx('刪掉一筆專注', () => { store.remove([id]); if (t) store.update(t.id, { spentMinutes: Math.max(0, (t.spentMinutes || 0) - s.minutes) }, { keepTime: true }); }); }
export function editSession(id, p) { const s = store.peek(id), t = s?.taskId && store.peek(s.taskId), d = p.minutes != null ? p.minutes - s.minutes : 0; store.tx('改一筆專注', () => { store.update(id, { ...p, ...(p.minutes != null && { endAt: toISO(new Date(Date.parse(s.startAt) + p.minutes * 60000)) }) }); if (t && d) store.update(t.id, { spentMinutes: Math.max(0, (t.spentMinutes || 0) + d) }, { keepTime: true }); }); }

/** 這一段結束。時間到了自己結束，或提早按「到這裡」。不到一分鐘的不留 */
export function finish(r = settings.peek(KEY), { quiet, auto } = {}) {
  if (!r || r.kind === 'over') return null; const ms = r.minutes ? Math.min(passed(r), r.minutes * 60000) : passed(r), end = auto && r.from ? r.from + (r.minutes * 60000 - (r.acc || 0)) : Date.now(), min = Math.round(ms / 60000);
  if (r.kind === 'break') { put(quiet ? null : { ...r, kind: 'over', was: 'break', from: null, endAt: end }); return null; }
  const sid = 'session_f' + r.id; let s = null;
  if (ms >= 60000 && !store.has(sid)) s = logSession({ id: sid, startAt: toISO(new Date(r.began)), endAt: toISO(new Date(end)), minutes: min, taskId: r.taskId, title: r.title, habitId: r.habitId });
  if (ms >= 60000) settings.set('focus.round', { day: today(), n: r.round });
  put(quiet || ms < 60000 ? null : { ...r, kind: 'over', was: 'focus', from: null, took: min, sid, endAt: end }); if (s?.habitId) toHabit(s).catch(() => {}); return s;
}
export function discard() { put(null); }

// 每半秒看一次；兩個分頁同時開著時用鎖，只會有一頁記帳
let timer = 0, base = null;
async function look() {
  const t = Date.now(), r = settings.peek(KEY); tick.value = t; if (!r?.from || !r.minutes || leftOf(r, t) > 0) return;
  const done = () => { const c = settings.peek(KEY); if (c?.id === r.id && c.from && leftOf(c) <= 0) { finish(c, { auto: true }); if (prefs().auto && Date.now() - settings.peek(KEY)?.endAt < 60000) { if (r.kind === 'focus') rest(); else start({ taskId: r.taskId, title: r.title, habitId: r.habitId }); } } };
  if (navigator.locks) await navigator.locks.request('chizu-focus', done); else done();
}
const show = (r) => { const mark = r && isRunning(r); if (mark) { base ??= document.title; document.title = `${clock(r)} ${r.kind === 'break' ? '休息' : nameOf(r) || '專注'}`; } else if (base != null) { document.title = '芝芝'; base = null; } };
export const clock = (r, t = Date.now()) => { const s = Math.max(0, r.minutes ? Math.ceil(leftOf(r, t) / 1000) : Math.floor(passed(r, t) / 1000)), h = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0'); return (h ? h + ':' + p(Math.floor(s / 60) % 60) : p(Math.floor(s / 60))) + ':' + p(s % 60); };
let on = false;
export function boot() { if (on) return; on = true; ready.then(() => { effect(() => { const r = now(); clearInterval(timer); if (r?.from) { look(); timer = setInterval(() => { look(); show(settings.peek(KEY)); }, 500); } show(r); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); }); }

/** 時間到的提醒：畫面關著也會響 */
export function focusReminders({ from, to }) {
  const r = settings.peek(KEY), at = r?.kind === 'over' ? r.endAt : r?.from && r.minutes ? r.from + r.minutes * 60000 - (r.acc || 0) : 0; if (!at || at < from || at > to) return [];
  const focus = (r.was || r.kind) === 'focus'; return [{ key: 'focus:' + r.id, at, title: focus ? '這一段做完了' : '休息結束', body: focus ? [nameOf(r), fmtDuration(r.minutes)].filter(Boolean).join('・') : nameOf(r) ? `回來做「${nameOf(r)}」` : '準備好就開始下一段', icon: focus ? 'timer' : 'coffee', tone: 'strawberry', open: '#/focus', urgent: true, actions: focus ? [{ id: 'rest', label: '休息一下', run: () => rest() }, { id: 'more', label: '再一段', run: () => start({ taskId: r.taskId, title: r.title, habitId: r.habitId }) }] : [{ id: 'go', label: '開始下一段', run: () => start({ taskId: r.taskId, title: r.title, habitId: r.habitId }) }] }];
}
