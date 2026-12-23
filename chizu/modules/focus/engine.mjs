// 專注的核心：現在正在計時的那一件事。專注（番茄鐘、正計時、先做五分鐘）和時間帳本的手動計時共用，一次只會有一件。
// 只記「什麼時候開始、停了多久」，還剩多少每次都用現在的時刻算：重新整理、鎖屏、關掉再打開都是對的。
// 狀態放在 localStorage 而不是資料庫，同一台裝置的每個視窗才會立刻看到同一份。
//   start({ mode:'pomo'|'up'|'five'|'track', minutes, taskId, projectId, category, title, habitId })
//   pause() resume() finish() → { minutes, session }　complete({ note, done }) 收尾　takeBreak() nextRound() extend(分) goOn()
//   run.value → null 或 { mode, phase, startAt, minutes, pausedAt, paused, round, rounds, … }
//     phase：focus 專注中、ask 時間到（紀錄已經存好，問做了什麼）、break／long 休息中、ready 休息完、等你開始下一輪
import { signal } from '../../core/lib.mjs';
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { route, go } from '../../core/router.mjs';
import { setTaskDone } from '../../core/agenda.mjs';
import { toISO, fmtDuration, ymd } from '../../core/time.mjs';
import { newId } from '../../core/id.mjs';
import { addReminders, alerts, dismiss, hush, checkReminders, toSystem } from '../../core/remind.mjs';
import { show } from '../../core/notify.mjs';
import { setDoing, cheer } from '../../mascot/doing.mjs';
import { addEntry, editEntry, removeEntries, labelOf } from '../time/logic.mjs';
import { addMinutesTo } from '../habits/logic.mjs';
import { bell } from './bell.mjs';

const KEY = 'chizu.focus';
export const prefs = () => ({ minutes: settings.get('focus.minutes', 25), break: settings.get('focus.break', 5), long: settings.get('focus.long', 15), rounds: settings.get('focus.rounds', 4), auto: settings.get('focus.auto', false), bell: settings.get('focus.bell', true), awake: settings.get('focus.awake', true), hush: settings.get('focus.hush', false), ask: settings.get('focus.ask', 0) });
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v?.id && v.startAt ? v : null; } catch { return null; } };
export const run = signal(read());
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function write(v) { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* 存不進去也照樣計時，只是重新整理會不見 */ } adopt(v); return v; }
// 換成這份狀態：畫面、鬧鐘、桌面上的芝芝、分頁標題一起跟上
function adopt(v) { const was = run.peek(); run.value = v; if (!v && was?.noise) import('../noise/player.mjs').then((m) => m.stopNoise()); setDoing('focus', focusing(v)); arm(); title(); if (!v) dismiss('focus'); }
const change = (fn) => { const cur = read() || run.peek(), next = fn(cur); return same(cur, next) ? cur : write(next); };

export const focusing = (r = run.peek()) => !!r && r.phase === 'focus' && r.mode !== 'track' && !r.pausedAt;
export const resting = (r = run.peek()) => !!r && (r.phase === 'break' || r.phase === 'long');
export const elapsed = (r = run.peek(), now = Date.now()) => (r ? Math.max(0, ((r.pausedAt || now) - r.startAt - (r.paused || 0)) / 1000) : 0);
export const leftOf = (r = run.peek(), now = Date.now()) => (r?.minutes ? r.minutes * 60 - elapsed(r, now) : null);
export const endAt = (r = run.peek()) => (r?.minutes && !r.pausedAt && (r.phase === 'focus' || resting(r)) ? r.startAt + (r.paused || 0) + r.minutes * 60000 : null);
export const nameOf = (r = run.peek()) => (!r ? '' : r.title || r.taskId || r.projectId || r.habitId ? labelOf(r) : r.mode === 'track' ? '計時中' : '專注');

// ---------- 開始、暫停 ----------
export function start({ mode = 'pomo', minutes, rounds, taskId = null, projectId = null, category = null, title: name = '', habitId = null } = {}) {
  const cur = read(), p = prefs(), t = taskId && store.peek(taskId); let kept = null; if (cur?.phase === 'focus') kept = record(cur);
  const len = mode === 'up' || mode === 'track' ? null : Math.max(1, Math.round(minutes || (mode === 'five' ? 5 : p.minutes)));
  dispatchEvent(new Event('chizu-focus')); dismiss('focus'); bell.unlock();
  write({ id: newId(), mode, phase: 'focus', startAt: Date.now(), minutes: len, len, pausedAt: null, paused: 0, round: 1, rounds: mode === 'pomo' ? rounds || p.rounds : 1, taskId: t ? t.id : null, projectId: projectId || t?.projectId || null, category: category || t?.category || null, title: name || '', habitId, last: null, got: 0 }); return { run: run.peek(), kept };
}
export const pause = () => change((r) => (r && !r.pausedAt && endable(r) ? { ...r, pausedAt: Date.now() } : r));
export const resume = () => { bell.unlock(); return change((r) => (r?.pausedAt ? { ...r, paused: (r.paused || 0) + Date.now() - r.pausedAt, pausedAt: null } : r)); };
export const toggle = () => (run.peek()?.pausedAt ? resume() : pause());
const endable = (r) => r.phase === 'focus' || resting(r);
export const patch = (p) => change((r) => r && { ...r, ...p });                     // 計時中改「在做什麼」、專案、分類

// ---------- 存成紀錄 ----------
// 同一段再做下去（多做五分鐘、繼續做）是改原本那一筆，不會變成好幾筆。不到一分鐘不記
function record(r, end = Date.now()) {
  const stop = r.pausedAt || end, minutes = Math.round(elapsed({ ...r, pausedAt: stop }) / 60), old = r.last && store.peek(r.last); if (elapsed({ ...r, pausedAt: stop }) < 60) return null;
  const data = { type: r.mode === 'track' ? 'track' : 'focus', mode: r.mode, startAt: toISO(new Date(r.startAt)), endAt: toISO(new Date(stop)), minutes, taskId: r.taskId, projectId: r.projectId, category: r.category, title: r.title || '', habitId: r.habitId };
  return store.tx(`記下 ${minutes} 分鐘`, () => { const s = old && !old.deletedAt ? editEntry(old.id, data) : addEntry(data); if (r.habitId) addMinutesTo(r.habitId, ymd(new Date(r.startAt)), minutes - (r.got || 0)); return s; }, { undo: false });
}
// 按「結束」。專注會停在「剛剛做了什麼」；手動計時直接收起來
// at：忘了停的時候，補說其實是幾點停的（毫秒）
export function finish({ at } = {}) {
  let r = read() || run.peek(); if (!r) return { minutes: 0, session: null }; if (at > r.startAt && at < (r.pausedAt || Date.now()) && r.phase === 'focus') r = { ...r, pausedAt: at, paused: Math.min(r.paused || 0, Math.max(0, at - r.startAt - 60000)) }; if (r.phase !== 'focus') { write(null); return { minutes: r.got || 0, session: store.peek(r.last) || null }; }
  const s = record(r), minutes = s?.minutes || 0; write(!s || r.mode === 'track' ? null : { ...r, phase: 'ask', ended: r.pausedAt || Date.now(), pausedAt: null, endedBy: 'me', last: s.id, got: minutes }); return { minutes, session: s };
}
// 收尾：寫下做了什麼、待辦勾掉。next＝'break' 接著休息，不給就結束
export function complete({ note = '', done = false, next = null } = {}) {
  const r = read() || run.peek(); if (!r) return; const s = store.peek(r.last);
  if (s && note.trim() && note.trim() !== s.note) editEntry(s.id, { note: note.trim() }, { label: '記下做了什麼', undo: false }); if (done && r.taskId && store.peek(r.taskId)?.status !== 'done') setTaskDone(r.taskId, true);
  if (next === 'break') takeBreak(); else write(null);
}
export function discard() { const r = read() || run.peek(); if (!r) return; const s = store.peek(r.last); if (s) { store.tx('不記這一段', () => { removeEntries(s.id); if (r.habitId) addMinutesTo(r.habitId, ymd(new Date(r.startAt)), -(r.got || 0)); }); } write(null); }

// ---------- 接下來 ----------
const longNext = (r) => r.mode === 'pomo' && r.rounds > 1 && r.round >= r.rounds;
export const breakLength = (r = run.peek()) => (r && longNext(r) ? prefs().long : prefs().break);
const rest = (r, from = Date.now()) => ({ ...r, phase: longNext(r) ? 'long' : 'break', startAt: from, minutes: breakLength(r), paused: 0, pausedAt: null });
const again = (r, from = Date.now()) => ({ ...r, mode: r.mode === 'up' ? 'up' : 'pomo', phase: 'focus', round: r.phase === 'long' || r.round >= r.rounds ? 1 : r.round + 1, startAt: from, minutes: r.mode === 'up' ? null : (r.mode !== 'five' && r.len) || prefs().minutes, paused: 0, pausedAt: null, last: null, got: 0 });
export const takeBreak = () => { bell.unlock(); return change((r) => r && rest(r)); };
export const nextRound = () => { bell.unlock(); dismiss('focus'); return change((r) => r && again(r)); };
const back = (r) => (r.phase === 'ask' ? { phase: 'focus', paused: (r.paused || 0) + Math.max(0, Date.now() - r.ended) } : {});
export const extend = (n = 5) => { dismiss('focus'); return change((r) => r && r.minutes && { ...r, ...back(r), minutes: r.phase === 'ask' ? elapsed({ ...r, pausedAt: r.ended }) / 60 + n : r.minutes + n }); };
export const goOn = () => { dismiss('focus'); return change((r) => r && { ...r, ...back(r), mode: 'up', minutes: null }); };

// ---------- 時間到 ----------
export async function check() {
  const r = read(); if (!same(r, run.peek())) adopt(r); if (!r || endAt(r) == null) return; if (endAt(r) > Date.now()) return arm();
  if (document.hidden) await new Promise((ok) => setTimeout(ok, 500));               // 看得到的那個視窗先響
  const turn = async () => { const now = read(); if (now && now.id === r.id && now.phase === r.phase && now.round === r.round && endAt(now) != null && endAt(now) <= Date.now()) { await ready; timeUp(now); } };
  // 好幾個視窗同時到時間：排隊進來，後面的會看到前面已經處理過了，所以只會記一筆、響一次
  if (navigator.locks) await navigator.locks.request('chizu-focus', turn); else await turn();
}
function timeUp(r) {
  const end = endAt(r), late = Date.now() - end > 90000, auto = prefs().auto && !late;       // 隔很久才回來（鎖屏、關機）：照原本結束的時刻記，不要突然大聲響
  if (r.phase === 'focus') { const s = record(r, end), next = { ...r, phase: 'ask', ended: end, endedBy: 'time', last: s?.id || null, got: s?.minutes || 0 }; write(auto && r.mode === 'pomo' ? rest(next) : next); tell({ late, title: r.mode === 'five' ? '五分鐘到了' : `${fmtDuration(r.minutes)}到了`, body: r.mode === 'five' ? '想繼續嗎？停在這裡也可以。' : `${nameOf(r)}，先停一下。`, actions: auto ? [] : r.mode === 'five' ? [{ id: 'on', label: '繼續做', run: goOn }, { id: 'end', label: '到這裡', run: () => complete() }] : [{ id: 'break', label: `休息 ${breakLength(r)} 分鐘`, run: takeBreak }, { id: 'more', label: '再做 5 分鐘', run: () => extend(5) }] }); }
  else { const all = r.phase === 'long', next = { ...r, phase: 'ready', ended: end }; write(auto && !all ? again(r) : next); tell({ late, title: '休息完了', body: all ? '這一組做完了，要再來一組還是收工都好。' : auto ? '開始下一輪。' : '準備好了就開始。', actions: auto && !all ? [] : [{ id: 'next', label: `開始第 ${all ? 1 : r.round + 1} 輪`, run: nextRound }, { id: 'end', label: '今天到這裡', run: () => complete() }] }); }
  checkReminders();
}
// 專注頁開著就只響一聲；在別頁或別的程式才跳提醒
function tell({ late, title: t, body, actions }) {
  const here = !document.hidden && route.peek().id === 'focus'; if (!late && prefs().bell) bell.ring(); if (!late) cheer('happy', { say: t, from: 'remind' }); if (here) return;
  alerts.value = [...alerts.peek().filter((a) => a.key !== 'focus'), { key: 'focus', t: Date.now(), title: t, body, icon: 'timer', tone: 'strawberry', open: '#/focus', actions }]; if (!late && toSystem({ key: 'focus' })) show({ title: t, body, tag: 'cz-focus', url: '#/focus', actions });
}

// ---------- 鬧鐘 ----------
// 背景分頁的計時器會被瀏覽器拖慢到一分鐘一次，放在 worker 裡的不會
let alarm = null, timer = 0, ticking = 0, mine = '', was = '';
function clock() { if (alarm !== null) return alarm; try { alarm = new Worker(URL.createObjectURL(new Blob(['let t;onmessage=e=>{clearTimeout(t);if(e.data>=0)t=setTimeout(()=>postMessage(1),e.data)}'], { type: 'text/javascript' }))); alarm.onmessage = () => check(); } catch { alarm = false; } return alarm; }
function arm() { clearTimeout(timer); const e = endAt(run.peek()), ms = e == null ? -1 : Math.max(0, e - Date.now()) + 20; if (e == null && !alarm) return; clock() && alarm.postMessage(ms); if (ms >= 0) timer = setTimeout(check, Math.min(ms, 3600000)); }
// 分頁標題寫剩幾分鐘：切到別的分頁也看得到。只寫到分鐘，背景分頁慢一點更新也不會錯得離譜
function title() {
  clearInterval(ticking); const paint = () => { const r = run.peek(), l = leftOf(r); if (document.title !== mine) was = document.title; const on = r && !r.pausedAt && (r.phase === 'focus' || resting(r)); mine = on ? `${resting(r) ? '休息' : nameOf(r).slice(0, 14)}・${l == null ? fmtDuration(Math.floor(elapsed(r) / 60)) : `剩 ${Math.max(1, Math.ceil(l / 60))} 分`}` : ''; const next = mine || was; if (next && document.title !== next) document.title = next; };
  paint(); if (run.peek()) ticking = setInterval(paint, 5000);
}
addEventListener('storage', () => { const v = read(); if (!same(v, run.peek())) adopt(v); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); }); addEventListener('focus', () => check());
hush.fn = () => settings.peek('focus.hush', false) && focusing(run.peek());
// 關著的時候也收得到：把結束時間交給提醒的排程（背景推播）。這裡只報未來的，響由上面負責，才不會響兩次
addReminders('focus', (range) => { const asks = stillGoing(range); if (asks.length) return asks; const { to } = range, r = run.peek(), e = endAt(r); return e && e > Date.now() + 2000 && to > Date.now() + 60000 ? [{ key: `focus-${r.id}-${r.phase}-${r.round}-${r.minutes}`, at: e, title: resting(r) ? '休息完了' : `${fmtDuration(r.minutes)}到了`, body: nameOf(r), icon: 'timer', tone: 'strawberry', open: '#/focus' }] : []; });
// 沒有終點的計時（正計時、手動計時）可以選擇隔一陣子問一聲「還在做嗎」。一次計時最多問三次，不會一直追著問
function stillGoing({ from, to }) {
  const r = run.peek(), gap = settings.peek('focus.ask', 0) * 60000; if (!gap || !r || r.phase !== 'focus' || r.minutes || r.pausedAt) return [];
  return [1, 2, 3].map((n) => ({ n, at: r.startAt + (r.paused || 0) + n * gap })).filter((x) => x.at >= from && x.at <= to).map(({ n, at }) => ({ key: `focus-ask-${r.id}-${n}`, at, title: `還在做「${nameOf(r)}」嗎？`, body: `已經 ${fmtDuration((n * gap) / 60000)}了`, icon: 'timer', tone: 'strawberry', open: r.mode === 'track' ? '#/time' : '#/focus', actions: [{ id: 'on', label: '還在做', run: () => {} }, { id: 'end', label: '停下來', run: () => { finish(); } }] }));
}
if (run.peek()) { adopt(run.peek()); check(); }
export const openFocus = () => go('#/focus');
