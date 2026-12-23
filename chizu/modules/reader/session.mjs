// 閱讀時段：真的在讀才算（畫面開著、最近有翻頁）。滿一分鐘開始記，中間離開不到十分鐘算同一段。
import { store } from '../../core/store.mjs';
import { nowISO, toISO, toDate, dateOf } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
const IDLE = 4 * 60000, JOIN = 10 * 60000, TICK = 15000;

export function trackReading(bookId) {
  let last = Date.now(), beat = Date.now(), seconds = 0, unsaved = 0, id = null;
  const open = () => { const near = store.where('session', (s) => s.type === 'read' && s.bookId === bookId && s.endAt && Date.now() - toDate(s.endAt) < JOIN && toDate(s.endAt) <= Date.now()).sort((a, b) => (a.endAt < b.endAt ? 1 : -1))[0]; return near || null; };
  function save() {
    if (!unsaved) return; const b = store.peek(bookId); if (!b) return; const s = id ? store.peek(id) : open();
    if (!s && seconds < 60) return; const quiet = { undo: false, keepTime: true, label: '記下閱讀時間' }, add = unsaved; unsaved = 0;
    if (s && !s.deletedAt) { id = s.id; const sec = (s.seconds ?? (s.minutes || 0) * 60) + add; store.update(s.id, { endAt: nowISO(), seconds: sec, minutes: Math.max(1, Math.round(sec / 60)) }, quiet); }
    else id = store.create('session', { type: 'read', title: `讀《${titleOf(b)}》`, bookId, startAt: toISO(new Date(Date.now() - add * 1000)), endAt: nowISO(), seconds: add, minutes: Math.max(1, Math.round(add / 60)), category: 'study' }, quiet).id;
    store.update(bookId, { seconds: (b.seconds || 0) + add }, quiet);
  }
  function tick() { const now = Date.now(), gap = Math.min(now - beat, TICK * 2); beat = now; if (document.visibilityState !== 'visible' || now - last > IDLE) return; seconds += gap / 1000; unsaved += gap / 1000; if (unsaved >= 30) { unsaved = Math.round(unsaved); save(); } }
  const timer = setInterval(tick, TICK), leave = () => { if (document.visibilityState === 'hidden') { tick(); unsaved = Math.round(unsaved); save(); } else beat = Date.now(); };
  document.addEventListener('visibilitychange', leave);
  return { touch() { last = Date.now(); }, end() { tick(); clearInterval(timer); document.removeEventListener('visibilitychange', leave); unsaved = Math.round(unsaved); save(); }, seconds: () => seconds };
}
export const readings = () => store.where('session', (s) => s.type === 'read' && !!s.startAt && Number.isFinite(+s.minutes));
export const secondsOf = (s) => s.seconds ?? (s.minutes || 0) * 60;
export function byDay() { const m = new Map(); for (const s of readings()) { const d = dateOf(s.startAt); m.set(d, (m.get(d) || 0) + secondsOf(s) / 60); } return m; }
export function byBook() { const m = new Map(); for (const s of readings()) if (s.bookId) m.set(s.bookId, (m.get(s.bookId) || 0) + secondsOf(s) / 60); return m; }
