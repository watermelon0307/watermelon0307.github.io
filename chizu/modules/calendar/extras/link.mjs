// 把日程放進連結：資料都在網址裡，不經過任何伺服器。別人傳來的一律當成不可信，長度和格式都檢查過才用。
import { isoToZoned } from '../../../cal/tz.mjs';
import { forOthers } from '../../../cal/share.mjs';

const b64 = (s) => { const b = new TextEncoder().encode(s); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
export const linkTo = (key, data, page = '#/calendar') => `${location.origin}${location.pathname}${page}?${key}=${b64(JSON.stringify(data))}`;
export function unpack(s) { if (!s || s.length > 12000) throw new Error('這個連結太長或不完整。'); try { const d = JSON.parse(un64(s)); if (d && typeof d === 'object') return d; } catch { /* 下面一起說 */ } throw new Error('這個連結不完整，請對方重新傳一次。'); }
export const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n) : '');
// 時間點或日期，不是就回 null
export const when = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/.test(v) && isoToZoned(v, 'Asia/Taipei') ? v : null);
// 設成「只有我」的只放時間
export const packEvent = (x) => { const o = forOthers(x); return { t: o.event.title, s: o.startAt, e: o.endAt, p: o.event.location || undefined, u: o.event.url || undefined, z: o.event.timezone || undefined, r: o.event.recurrence || undefined }; };
export function eventFrom(d) { const s = when(d.s), e = when(d.e) || s; if (!s || !str(d.t)) throw new Error('這個連結裡沒有日程。'); const rule = d.r && typeof d.r === 'object' && ['daily', 'weekly', 'monthly', 'yearly'].includes(d.r.freq) ? d.r : null; return { title: str(d.t), startAt: s, endAt: e < s ? s : e, allDay: s.length === 10, location: str(d.p) || null, url: /^https?:\/\//i.test(d.u) ? str(d.u, 1000) : null, timezone: str(d.z, 60) || null, recurrence: rule }; }
