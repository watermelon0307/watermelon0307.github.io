// 讀別的小程式：共同週報、回憶冊、挑照片都靠它。每個小程式存什麼由它自己決定，這裡一律寬鬆地讀，缺欄位就略過。
import { MiniStore } from '../store.mjs';

const DAY = 864e5;
/** 開別的小程式的資料來讀（這台裝置有快取，之後只拿變動）。用完就關 */
export async function peek(app, key) { const s = new MiniStore(app.room.id, key); try { await s.open(); return s; } finally { queueMicrotask(() => s.close()); } }
/** 一次讀好幾個；讀不到的當作沒有 */
export async function peeks(app, keys) { const out = {}; await Promise.all(keys.map(async (k) => { try { out[k] = await peek(app, k); } catch { out[k] = null; } })); return out; }

const id = (v) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
/** '2026-12-14T15:20'、'2026-12-14'、'2026-12'、'2026' → 毫秒（當地時間） */
export function whenOf(s) { const m = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?(?:[T ](\d\d):(\d\d))?/.exec(s || ''); return m ? new Date(+m[1], +(m[2] || 1) - 1, +(m[3] || 1), +(m[4] || 12), +(m[5] || 0)).getTime() : 0; }
/** 一個東西裡的照片：{ blob, thumb, w, h } 或 photos:[{ id, w, h }] 都認得 */
export function photosIn(x) {
  const d = x?.data || {}, base = { by: d.by || x.author, at: whenOf(d.taken || d.date || d.day) || x.made, cap: x.title || '' }, out = [];
  if (id(d.blob)) out.push({ ...base, key: d.blob, b: d.blob, th: id(d.thumb), w: +d.w || 0, h: +d.h || 0 });
  for (const p of Array.isArray(d.photos) ? d.photos : Array.isArray(d.pics) ? d.pics : []) { const b = id(p) || id(p?.id) || id(p?.blob) || id(p?.b); if (b) out.push({ ...base, key: b, b, th: id(p?.thumb), w: +p?.w || 0, h: +p?.h || 0, cap: p?.cap || p?.text || base.cap }); }
  return out;
}
const SRC = [['album', '相冊', 'photo', 'album'], ['travel', '旅行手帳', 'photo', 'trip'], ['memory', '共同記憶', 'memory'], ['diary', '交換日記', 'entry'], ['recipes', '共同菜單', 'dish'], ['wish', '願望清單', 'wish'], ['pet', '共同寵物', 'photo']];
/** 這個聊天室裡別的小程式的照片：[{ id, app, name, list }]，新的在前面 */
export async function others(app) {
  const s = await peeks(app, SRC.map((x) => x[0])), out = [];
  for (const [key, name, kind, group] of SRC) {
    const store = s[key]; if (!store) continue; const packs = new Map();
    for (const x of store.list(kind)) { if (x.sealed || x.hidden) continue; const g = group ? x.parent : key; for (const p of photosIn(x)) { if (!packs.has(g)) packs.set(g, []); packs.get(g).push(p); } }
    for (const [g, list] of packs) { const seen = new Set(); out.push({ id: key + g, app: key, name: (group && store.get(g)?.title) || name, list: list.filter((p) => !seen.has(p.b) && seen.add(p.b)).sort((a, b) => b.at - a.at) }); }
  }
  return out.sort((a, b) => (b.list[0]?.at || 0) - (a.list[0]?.at || 0));
}
/** 由文字算出來的固定編號：兩支手機同時新增同一樣東西，會是同一筆 */
export const idFor = (...p) => { const s = p.join('|'), n = [0x811c9dc5, 0x1b873593, 0x9e3779b9, 0x85ebca6b].map((a, k) => { let v = a; for (const c of s) v = Math.imul(v ^ c.codePointAt(0) ^ (k * 131), 16777619) ^ (v >>> 13); return (v >>> 0).toString(16).padStart(8, '0'); }).join(''); return n.slice(0, 8) + '-' + n.slice(8, 12) + '-4' + n.slice(13, 16) + '-a' + n.slice(17, 20) + '-' + n.slice(20, 32); };
export { DAY };
