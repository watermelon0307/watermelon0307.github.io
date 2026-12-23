// 真人好友的約定、紀念日、寵物，在這台裝置上留一份：日程總表（index.app.js 的 ywLifeCalAngel）與主畫面小組件只讀這一份，不連網路。
//   存在 localStorage 的 warmth.acct.link.plans：
//     { v:1, u:登入編號, t:什麼時候拿的, d:warmth_link_cal_mine 的結果, rows:我說「會到」的約定，重複的一次一筆、整天的一天一筆 }
//   只有本人說會到、已經確認的才進 rows；還在等確認、候補、不會到、這次不去的都不算。換帳號、登出就不算數（讀的人要比對 u）。
//   寫進去之後別的視窗會收到 storage 事件、自己的視窗收到 warmth:plans，各自重畫。
import { times } from '../mini/calendar-core.mjs';
import { dayKey, fromKey } from '../social/time.mjs';
export const KEY = 'warmth.acct.link.plans';
const DAY = 864e5, L = () => { if (globalThis.WarmthLink) return globalThis.WarmthLink; try { return globalThis.parent?.WarmthLink || null; } catch { return null; } };   // 主畫面在外殼裡，用外殼的那一份
let busy = null, again = false, timer = 0;
/** 上一次為什麼拿不到（link-api 的代碼，空的＝拿到了）：還沒有資料時，畫面才知道要說什麼 */
export const why = { code: '' };
export function read(uid) { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); return j?.v === 1 && (!uid || j.u === uid) ? j : null; } catch { return null; } }
/** cal_mine 的活動 → calendar-core 看得懂的樣子 */
export const event = (e) => ({ id: e.id, room: e.room, title: e.title, state: e.state || '', author: e.author, due: Date.parse(e.due), data: e.data || {}, marks: [] });
export const going = (e) => !e.state && e.answer === 'yes' && !(e.data?.cap && e.seat > e.data.cap);
export function rowsOf(d, now = Date.now()) {
  const rooms = new Map((d.rooms || []).map((r) => [r.id, r])), out = [];
  for (const e of (d.events || []).filter(going)) {
    const r = rooms.get(e.room), note = [r ? (r.peer ? '和' + r.name + '的約定' : '「' + r.name + '」的約定') : '好友的約定', e.stale && '時間改了，還沒再確認', e.data?.place].filter(Boolean).join('，');
    for (const o of times(event(e), now - 45 * DAY, now + 400 * DAY, 60)) {
      if (e.not?.includes(o.key)) continue; const base = { event: e.id, room: e.room, title: e.title, note, ...(e.stale && { stale: true }) };
      if (!o.allDay) { out.push({ ...base, id: o.id, at: o.at, end: o.end }); continue; }
      for (let t = o.at + DAY / 2, n = 0; dayKey(t) <= o.last && n < 31; t += DAY, n++) out.push({ ...base, id: o.id + ':' + n, day: dayKey(t), at: fromKey(dayKey(t)) });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 1500);
}
/** 拿最新的一份。force＝剛剛改過，馬上拿；不然兩分鐘內拿過就不再問。回傳那一份（拿不到就給上次的） */
export function pull(force = false) {
  const l = L(), u = l?.session?.()?.id; if (!u) return Promise.resolve(null);
  if (!force) { const old = read(u); if (old && Date.now() - old.t < 120000) return Promise.resolve(old); }
  if (busy) { again ||= force; return busy; }
  return (busy = l.rpc('cal_mine', {}).then((d) => {
    why.code = ''; if (l.session()?.id !== u) return null;
    const old = read(u), next = { v: 1, u, t: Date.now(), d, rows: rowsOf(d) };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { try { localStorage.removeItem(KEY); } catch { /* 空間滿了：日程總表就少這一段 */ } }
    if (JSON.stringify(old?.rows) !== JSON.stringify(next.rows) || JSON.stringify({ ...old?.d, now: 0 }) !== JSON.stringify({ ...d, now: 0 })) globalThis.dispatchEvent(new CustomEvent('warmth:plans'));
    return next;
  }, (e) => { why.code = e?.code || 'NET'; return read(u); }).finally(() => { busy = null; if (again) { again = false; clearTimeout(timer); timer = setTimeout(() => pull(true), 300); } }));
}
