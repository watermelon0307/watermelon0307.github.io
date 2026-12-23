// 一筆資料的欄位種類不對時（同步到一半、別的程式改過、別人的匯出檔），換回說得通的值，畫面才不會因為一筆壞掉就整頁打不開。
// 只看「種類對不對」，不猜內容；沒有問題的原樣回傳（同一個物件）。只改記憶體裡的，使用者真的改到那一筆才會寫回去。
import { isDate, ymd } from './time.mjs';

const plainObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const goodMoment = (v) => (typeof v === 'string' || typeof v === 'number') && !Number.isNaN(new Date(v).getTime());
// 存「哪一天」的欄位（時刻一律叫 …At）。生日可能只有月日，格式不同的不動，只處理「長得像日期但沒有那一天」
const DAYS = ['date', 'day', 'daily', 'due', 'start', 'next', 'until', 'birthday', 'warrantyUntil', 'returnUntil'], ONLY_TEXT = new Set(['date', 'day', 'daily', 'due']);
const LOOKS = /^\d{4}-\d{2}-\d{2}/;
// 清單裡空的一項沒有意義，拿掉就好；試算表的空列這類空的也有位置，不動
const SEATS = new Set(['rows', 'cells', 'cols', 'grid', 'values', 'data', 'widths', 'heights', 'blocks']);   // blocks 由筆記自己認出來，會問要不要修復
// 沒有就不成立的時刻：看不懂時用建立的時間代替，東西才找得到、改得回來
const MUST = { event: ['startAt'], session: ['startAt'] };
const MUST_DAY = { journal: 'date', expense: 'date', countdown: 'date' };

export function mend(o, def) {
  let out = null; const set = (k, v) => { out ||= { ...o }; out[k] = v; };
  if (!goodMoment(o.createdAt)) set('createdAt', goodMoment(o.updatedAt) ? o.updatedAt : new Date(0).toISOString()); const born = out?.createdAt ?? o.createdAt; if (!goodMoment(o.updatedAt)) set('updatedAt', born);
  if (o.title != null && typeof o.title !== 'string') set('title', typeof o.title === 'object' ? '' : String(o.title));
  if (o.tags != null && !(Array.isArray(o.tags) && o.tags.every((t) => typeof t === 'string'))) set('tags', (Array.isArray(o.tags) ? o.tags : typeof o.tags === 'string' ? o.tags.split(/[\s,，、#]+/) : []).filter((t) => typeof t === 'string' && t));
  if (o.links != null && !(Array.isArray(o.links) && o.links.every((l) => l?.to))) set('links', (Array.isArray(o.links) ? o.links : []).filter((l) => l?.to));
  // 舊版存的、少了後來才有的欄位：補上預設值；該是清單的存成 null 也一樣（筆記的 blocks 例外，封存和上鎖時本來就是空的）
  if (def) for (const k in def) if ((o[k] === undefined && def[k] !== undefined) || (o[k] === null && Array.isArray(def[k]) && !SEATS.has(k))) set(k, def[k]);
  for (const k in o) {
    const v = o[k]; if (v == null || k === 'createdAt' || k === 'updatedAt') continue;
    if (k.endsWith('At') && k.length > 2 && typeof v !== 'object' && v !== '' && typeof v !== 'boolean' && !goodMoment(v)) { set(k, null); continue; }
    const d = def?.[k]; if (d == null || k === 'title' || k === 'tags' || k === 'links') continue;
    if (Array.isArray(d)) { if (!Array.isArray(v)) set(k, []); else if (!SEATS.has(k) && v.some((x) => x == null)) set(k, v.filter((x) => x != null)); } else if (Array.isArray(v)) set(k, d);
    else if (plainObj(d)) { if (!plainObj(v)) set(k, d); }
    else if (typeof d === 'string') { if (typeof v === 'number') set(k, String(v)); else if (typeof v === 'object') set(k, d); }
    else if (typeof d === 'number') { if (typeof v !== 'number' && typeof v !== 'boolean') { const n = typeof v === 'string' && v.trim() ? +v : NaN; set(k, Number.isFinite(n) ? n : d); } else if (Number.isNaN(v)) set(k, d); }
  }
  for (const k of DAYS) {
    const v = o[k]; if (v == null || v === '') continue;
    if (typeof v === 'object') set(k, null); else if (typeof v !== 'string') { if (ONLY_TEXT.has(k)) set(k, goodMoment(v) && v > 1e11 ? ymd(new Date(v)) : null); }
    else if (LOOKS.test(v) && !isDate(v.slice(0, 10))) set(k, null); else if (ONLY_TEXT.has(k) && !LOOKS.test(v) && /^(?:date|due)$/.test(k) && !/^[\d\s\-/~–.:年月日]+$/.test(v)) set(k, null);
  }
  for (const k of MUST[o.kind] || []) if (!goodMoment((out || o)[k])) set(k, born);
  const md = MUST_DAY[o.kind], now = out || o; if (md && !now[md] && !(o.kind === 'countdown' && (now.lunar || now.festival))) set(md, ymd(new Date(born)));
  if (o.kind === 'event') { const s = (out || o).startAt, e = (out || o).endAt; if (!goodMoment(e) || new Date(e) < new Date(s)) set('endAt', s); }
  return out || o;
}
