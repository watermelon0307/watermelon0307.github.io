// 這一天有什麼：行程、做完的事、照片、地點。都只是列出來，點了才貼進頁面。
import { useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { occurrencesOn, tasksOn } from '../../core/agenda.mjs';
import { timeOf, dateOf } from '../../core/time.mjs';
import { load, allRows, loaded } from '../files/data.mjs';
import { appendText, settle, allPages, photosOf, pageText } from './data.mjs';
import { elId } from './layouts/kit.mjs';

/** 行程和做完的事，照時間排 */
export function factsOf(date) {
  const ev = occurrencesOn(date).filter((o) => !o.event.secret && o.event.status !== 'cancelled').map((o) => ({ id: o.key, kind: 'event', time: o.event.allDay ? '' : timeOf(o.startAt), text: o.event.title || '沒有名字的行程', open: `#/calendar/${date}/${o.event.id}` }));
  const done = tasksOn(date).done.filter((t) => !t.secret).map((t) => ({ id: t.id, kind: 'task', time: t.doneAt && dateOf(t.doneAt) === date ? timeOf(t.doneAt) : '', text: t.title || '沒有名字的待辦', open: '#/tasks/' + t.id }));
  return [...ev.sort((a, b) => a.time.localeCompare(b.time)), ...done.sort((a, b) => a.time.localeCompare(b.time))];
}
export const factLine = (f) => (f.kind === 'event' && f.time ? `${f.time} ${f.text}` : f.text);
export const isPasted = (page, f) => pageText(page).includes(f.text) || (page.elements || []).some((e) => e.t === 'table' && Object.values(e.cells || {}).some((s) => String(s).includes(f.text)));
/** 貼進頁面：行程有時間欄就放對應的鐘點，做完的事有清單就放清單並打勾，其他接在主要那一格後面 */
export function pasteFacts(page, facts) {
  let els = page.elements; const at = () => ({ ...page, elements: els });
  for (const f of facts) {
    const hours = els.find((e) => e.t === 'table' && e.look === 'hours'), h = f.kind === 'event' && hours && f.time && +f.time.slice(0, 2);
    if (h && h >= (hours.from ?? 7) && h <= (hours.to ?? 22)) { const k = `${h},0`, old = hours.cells?.[k], text = `${f.time.slice(3) === '00' ? '' : f.time + ' '}${f.text}`; els = els.map((e) => (e.id === hours.id ? { ...e, cells: { ...e.cells, [k]: old ? `${old}、${text}` : text } } : e)); continue; }
    const list = f.kind === 'task' && els.find((e) => e.t === 'text' && e.role && e.mark && e.mark !== 'num');
    if (list) { const lines = list.text ? list.text.split('\n') : []; els = els.map((e) => (e.id === list.id ? settle({ ...e, text: [...lines, f.text].join('\n'), done: [...(e.done || []), lines.length] }) : e)); } else els = appendText(at(), factLine(f));
  }
  return els;
}

/** 芝芝裡那天的照片（檔案櫃、筆記）。手帳已經用過的不列 */
export function usePhotosOf(date) {
  useEffect(() => { load().catch(() => {}); }, []); const ready = loaded.value, rows = allRows();
  return useMemo(() => { if (!ready) return []; const used = new Set(allPages().flatMap((p) => photosOf(p).map((e) => e.blob))); return rows.filter((r) => r.type === 'image' && dateOf(r.taken || r.at) === date && !used.has(r.id) && !r.owners.some((o) => ['health', 'journal', 'jbook'].includes(o.kind) || store.peek(o.id)?.secret)).slice(0, 24); }, [ready, rows, date]);
}

// ---------- 地點 ----------
const far = (a, b) => { const R = Math.PI / 180, x = (b.lng - a.lng) * R * Math.cos(((a.lat + b.lat) / 2) * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371000; };
export const placesUsed = () => { const m = new Map(); for (const p of allPages().slice(-200)) if (p.place) m.set(p.place, (m.get(p.place) || 0) + 1); for (const p of store.all('place')) if (p.title && !m.has(p.title)) m.set(p.title, 0); return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]); };
/** 問裝置現在在哪裡。只在按了按鈕才問，位置不會送出去，只拿來比對存過的地點 */
export const whereAmI = () => new Promise((ok, no) => {
  if (!navigator.geolocation) return no(new Error('這個瀏覽器不能抓位置，直接打上地名就好。'));
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) }), (e) => no(new Error(e.code === 1 ? '沒有開放位置。到瀏覽器設定裡打開，或直接打上地名。' : '現在抓不到位置，直接打上地名就好。')), { timeout: 12000, maximumAge: 300000 });
});
export const nearPlace = (at) => store.all('place').filter((p) => p.lat != null && p.lng != null).map((p) => [far(at, p), p]).filter((x) => x[0] < 250).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
export { elId };
