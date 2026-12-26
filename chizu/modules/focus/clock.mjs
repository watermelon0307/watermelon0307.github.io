// 計時。狀態存在設定的 focus.now：關掉分頁、重新整理、換一個分頁都接得回來；時間用時刻相減，手機睡著也不會變慢。
// 一段：{ id, kind:'focus'|'break'|'over', minutes（0＝往上數）, acc 已經過的毫秒, from 這次從何時開始（暫停時是 null）, began, taskId, title, round, endAt }
// 其他欄位跟著整串走（CARRY）：len 每段多長、restMin 休息多久、auto 自動切換、of／n 共幾段第幾段、flow 時間到繼續數、once 只做一段、free 隨時休息、
//   deep 不顯示時間、steps／at 多階段、room 同步的自習室（lead 是進來之前已經過的，不算自己的）
import { signal, effect } from '../../core/lib.mjs';
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { dismiss } from '../../core/remind.mjs';
import { shortId } from '../../core/id.mjs';
import { toISO, today, dateOf, fmtDuration } from '../../core/time.mjs';
import { isTaskOpen, byUrgency } from '../../core/agenda.mjs';
import { guess } from './acts.mjs';
import { phaseAt } from './hall-time.mjs';
import { reward, unreward } from './pay.mjs';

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
const CARRY = ['mode', 'act', 'len', 'restMin', 'auto', 'of', 'n', 'flow', 'once', 'free', 'deep', 'steps', 'at', 'room', 'habitId'], carry = (o) => Object.fromEntries(CARRY.filter((k) => o?.[k] != null && o[k] !== false).map((k) => [k, o[k]]));
export function start({ minutes = prefs().minutes, taskId = null, title = '', round, ...more } = {}) {
  const old = settings.peek(KEY); hush(old); if (isRunning(old)) finish(old, { quiet: true });
  const t = Date.now(), last = settings.peek('focus.round', {}), task = taskId && store.peek(taskId); put({ id: shortId(), kind: 'focus', minutes, acc: 0, from: t, began: t, taskId, title, ...carry({ len: minutes, ...more, act: more.act || guess(title || (task && titleOf(task)) || '', task?.category) }), round: round || (last.day === today() ? last.n : 0) + 1 });
}
/** 多階段：照順序一段一段做 */
export function startSteps(steps, { restMin, auto = true, mode = 'steps' } = {}) { if (steps.length) start({ ...stepOf(steps[0]), steps, at: 0, restMin, auto, mode }); }
const stepOf = (s) => ({ minutes: s.minutes, title: s.taskId ? '' : s.title || '', taskId: s.taskId || null, act: s.act, habitId: s.habitId });
/** 做完（或休息完）接著要做的那一段；整串都做完了就是 null */
export function nextOf(r = settings.peek(KEY)) {
  if (!r || r.once) return null; if (r.steps) { const s = r.steps[r.at + 1]; return s ? { ...carry(r), ...stepOf(s), len: undefined, at: r.at + 1 } : null; }
  if (r.of && (r.n || 1) >= r.of) return null; const t = r.taskId && store.peek(r.taskId), open = t && !t.deletedAt && isTaskOpen(t); return { ...carry(r), minutes: r.len ?? prefs().minutes, taskId: open ? r.taskId : null, title: r.title, ...(r.of && { n: (r.n || 1) + 1 }) };
}
/** 每幾段休息久一點；自己排的那幾種照排的 */
export const restOf = (r) => { const p = prefs(), n = r?.round || 0; return n && n % p.every === 0 && !r.steps && !r.of ? p.long : r?.restMin || p.rest; };
export function rest(minutes) { const t = Date.now(), o = settings.peek(KEY); hush(o); put({ id: shortId(), kind: 'break', minutes: minutes || restOf(o), acc: 0, from: t, began: t, taskId: o?.taskId || null, title: o?.title || '', ...carry(o), round: o?.round || 0 }); }
/** 休息完、或不想休息了：接下一段 */
export function next() { const r = settings.peek(KEY), n = nextOf(r); if (n) start(n); else clear(); }
/** 進同步的自習室：現在走到哪就從哪開始，自己的時間從進來那一刻算 */
export function joinRoom(room, o = {}) { const old = settings.peek(KEY); hush(old); if (isRunning(old) && !old.room) finish(old, { quiet: true }); const t = Date.now(), p = phaseAt(room, t); put({ id: shortId(), kind: p.kind === 'focus' ? 'focus' : 'break', minutes: p.minutes, acc: p.passed, lead: p.passed, from: t, began: t, taskId: o.taskId || null, title: o.title || '', ...carry({ act: o.act || guess(o.title), mode: 'together', room }), round: p.round }); }
export const pause = () => { const r = settings.peek(KEY); if (r?.from) put({ ...r, acc: passed(r), from: null, off: Date.now() }); };
export const resume = () => {
  const r = settings.peek(KEY); if (!r || r.from || r.kind === 'over') return; const t = Date.now(); if (!r.room) return put({ ...r, from: t, off: null });
  const p = phaseAt(r.room, t); if (p.kind === (r.kind === 'break' ? 'rest' : 'focus') && p.round === r.round) put({ ...r, from: t, off: null, acc: p.passed, lead: (r.lead || 0) + Math.max(0, p.passed - r.acc) }); else { const o = { taskId: r.taskId, title: r.title, act: r.act }; if (r.kind === 'focus') finish({ ...r, from: null }, { quiet: true }); joinRoom(r.room, o); }
};
/** 真的做了多久：扣掉進自習室之前別人已經走過的 */
export const real = (r, t = Date.now()) => Math.max(0, (r.flow || !r.minutes ? passed(r, t) : Math.min(passed(r, t), r.minutes * 60000)) - (r.lead || 0));
export const more = (m) => { const r = settings.peek(KEY); if (r?.minutes) put({ ...r, minutes: r.minutes + m }); };
export const patch = (p) => { const r = settings.peek(KEY); if (r) put({ ...r, ...p }); };
export const clear = () => { hush(settings.peek(KEY)); put(null); };

/** 記成一筆專注。做的是待辦時，也算進那件事花的時間 */
export function logSession({ id, startAt, endAt, minutes, taskId, title = '', category, type = 'focus', habitId, act, mode, note, room }) {
  const t = taskId && store.peek(taskId); return store.tx(`專注 ${fmtDuration(minutes)}`, () => { const s = store.create('session', { ...(id && { id }), type, startAt, endAt, minutes, taskId: t ? taskId : null, projectId: t?.projectId || null, category: category || t?.category || null, title: t && title === titleOf(t) ? '' : title, act: act || guess(title || (t && titleOf(t)) || '', category || t?.category), ...(mode && { mode }), ...(note && { note }), ...(room && { room }), ...(habitId && { habitId }) }); if (t) store.update(taskId, { spentMinutes: (t.spentMinutes || 0) + minutes }, { keepTime: true }); reward(s); return s; });
}
/** 從習慣島開始的計時：做了幾分鐘就加幾分鐘 */
const toHabit = async (s) => { const h = s.habitId && store.peek(s.habitId); if (!h || h.deletedAt || h.link) return; const m = await import('../habits/data.mjs'); m.addOn(h.id, dateOf(s.startAt), s.minutes); };
export function dropSession(id) { const s = store.peek(id), t = s?.taskId && store.peek(s.taskId); store.tx('刪掉一筆專注', () => { store.remove([id]); unreward(s); if (t) store.update(t.id, { spentMinutes: Math.max(0, (t.spentMinutes || 0) - s.minutes) }, { keepTime: true }); }); }
export function editSession(id, p) { const s = store.peek(id), t = s?.taskId && store.peek(s.taskId), d = p.minutes != null ? p.minutes - s.minutes : 0; store.tx('改一筆專注', () => { store.update(id, { ...p, ...((p.minutes != null || p.startAt) && { endAt: toISO(new Date(Date.parse(p.startAt || s.startAt) + (p.minutes ?? s.minutes) * 60000)) }) }); if (d) reward(store.peek(id), true); if (t && d) store.update(t.id, { spentMinutes: Math.max(0, (t.spentMinutes || 0) + d) }, { keepTime: true }); }); }

/** 這一段結束。時間到了自己結束，或提早按「到這裡」。不到一分鐘的不留 */
export function finish(r = settings.peek(KEY), { quiet, auto } = {}) {
  if (!r || r.kind === 'over') return null; const cut = r.minutes && !r.flow, ms = real(r), end = auto && r.from && cut ? r.from + (r.minutes * 60000 - (r.acc || 0)) : r.from ? Date.now() : r.off || Date.now(), min = Math.round(ms / 60000);
  if (r.kind === 'break') { put(quiet ? null : { ...r, kind: 'over', was: 'break', from: null, endAt: end }); return null; }
  const sid = 'session_f' + r.id; let s = null;
  if (ms >= 60000 && !store.has(sid)) s = logSession({ id: sid, startAt: toISO(new Date(r.began)), endAt: toISO(new Date(end)), minutes: min, taskId: r.taskId, title: r.title, habitId: r.habitId, act: r.act, mode: r.mode, room: r.room && (r.room.rid || r.room.id) });
  if (ms >= 60000) settings.set('focus.round', { day: today(), n: r.round });
  if (s && !quiet && prefs().tick && r.taskId && r.minutes && ms >= r.minutes * 60000 - 1000 && !nextOf(r)) import('../../core/agenda.mjs').then((m) => { const t = store.peek(r.taskId); if (t && m.isTaskOpen(t)) m.setTaskDone(r.taskId, true); });
  put(quiet || ms < 60000 ? null : { ...r, kind: 'over', was: 'focus', from: null, took: min, sid, endAt: end }); if (s?.habitId) toHabit(s).catch(() => {}); return s;
}
export function discard() { put(null); }

// 每半秒看一次；兩個分頁同時開著時用鎖，只會有一頁記帳
let timer = 0, base = null;
async function look() {
  const t = Date.now(), r = settings.peek(KEY); tick.value = t; if (!r?.from || !r.minutes || (r.flow && r.kind === 'focus') || leftOf(r, t) > 0) return;
  const done = () => {
    const c = settings.peek(KEY); if (c?.id !== r.id || !c.from || leftOf(c) > 0) return; finish(c, { auto: true }); const o = settings.peek(KEY), just = Date.now() - (o?.endAt ?? Date.now()) < 60000;
    if (c.room) { if (Date.now() - (c.from + c.minutes * 60000 - (c.acc || 0)) < 60000) joinRoom(c.room, { taskId: c.taskId, title: c.title, act: c.act }); return; }
    if (just && (c.auto || prefs().auto)) { if (c.kind === 'break') next(); else if (nextOf(c)) rest(); }
  };
  if (navigator.locks) await navigator.locks.request('chizu-focus', done); else done();
}
const show = (r) => { const mark = r && isRunning(r); if (mark) { base ??= document.title; document.title = `${r.deep ? '' : clock(r) + ' '}${r.kind === 'break' ? '休息' : nameOf(r) || '專注'}`; } else if (base != null) { document.title = '芝芝'; base = null; } };
/** 心流模式過了時間就變成 +03:20 */
export const beyond = (r, t = Date.now()) => !!r.flow && r.kind === 'focus' && r.minutes > 0 && leftOf(r, t) < 0;
export const span = (s) => { const h = Math.floor(s / 3600), p = (n) => String(n).padStart(2, '0'); return (h ? h + ':' + p(Math.floor(s / 60) % 60) : p(Math.floor(s / 60))) + ':' + p(s % 60); };
export const clock = (r, t = Date.now()) => (beyond(r, t) ? '+' + span(Math.floor(-leftOf(r, t) / 1000)) : span(Math.max(0, r.minutes ? Math.ceil(leftOf(r, t) / 1000) : Math.floor(passed(r, t) / 1000))));
let on = false;
export function boot() { if (on) return; on = true; ready.then(() => { effect(() => { const r = now(); clearInterval(timer); const q = !!(r?.from && r.kind === 'focus' && prefs().quiet); if (!!settings.peek('remind.focus') !== q) settings.set('remind.focus', q || undefined); if (r?.from) { look(); timer = setInterval(() => { look(); show(settings.peek(KEY)); }, 500); } show(r); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); }); }

/** 時間到的提醒：畫面關著也會響 */
export function focusReminders({ from, to }) {
  const r = settings.peek(KEY), at = r?.kind === 'over' ? r.endAt : r?.from && r.minutes ? r.from + r.minutes * 60000 - (r.acc || 0) : 0; if (!at || at < from || at > to) return [];
  const focus = (r.was || r.kind) === 'focus', on = nextOf(r), self = r.auto || prefs().auto || r.room, act = (l) => (self ? [] : l); if (focus && r.flow) return r.kind === 'over' ? [] : [{ key: 'focus:' + r.id, at, title: `${fmtDuration(r.minutes)}到了`, body: '想繼續就繼續，時間會往上數', icon: 'infinity', tone: 'strawberry', open: '#/focus' }];
  return [{ key: 'focus:' + r.id, at, title: focus ? '這一段做完了' : '休息結束', body: focus ? [nameOf(r), fmtDuration(r.minutes)].filter(Boolean).join('・') : nameOf(r) ? `回來做「${nameOf(r)}」` : '準備好就開始下一段', icon: focus ? 'timer' : 'coffee', tone: 'strawberry', open: '#/focus', urgent: true, actions: act(focus ? [{ id: 'rest', label: '休息一下', run: () => rest() }, on && { id: 'more', label: '再一段', run: next }].filter(Boolean) : [on && { id: 'go', label: '開始下一段', run: next }].filter(Boolean)) }];
}
