// 推角的日子：生日、入坑日、自己加的活動日。算「還有幾天」、寫進行事曆、從站內角色資料查生日。
//   nextOf('08-24') → { left, at 那一天, years 滿幾年 }；daysOf(p) → 這一位的全部日子；upcoming() → 全部推角，近的在前面
//   行事曆：既有的 /api/life/days。寫進去的編號記在推角的 x.cal，同一天不會寫兩次，改日期會跟著改
import { time } from '../social/kit.mjs';
import { den, people, cpName } from './made.mjs';

const two = (n) => String(n).padStart(2, '0');
/** 各種寫法 → 'MM-DD' 或 'YYYY-MM-DD'；看不懂回空字串 */
export function readDay(t) {
  const s = String(t || '').normalize('NFKC').trim(), m = /^(?:(\d{4})\s*[-/.年]\s*)?(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?$/.exec(s); if (!m) return '';
  const mo = +m[2], d = +m[3]; if (mo < 1 || mo > 12 || d < 1 || d > new Date(2024, mo, 0).getDate()) return ''; return (m[1] ? m[1] + '-' : '') + two(mo) + '-' + two(d);
}
export const sayDay = (k) => { const m = /(\d{2})-(\d{2})$/.exec(k || ''); return m ? +m[1] + ' 月 ' + +m[2] + ' 日' : ''; };
/** 下一次在哪一天。2 月 29 日平年過 28 日（和行事曆一致） */
export function nextOf(key, yearly = true, now = new Date()) {
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(key || ''); if (!m) return null;
  const on = (y) => new Date(y, +m[2] - 1, Math.min(+m[3], new Date(y, +m[2], 0).getDate())), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!yearly && m[1]) { const d = on(+m[1]); return { at: d, left: Math.round((d - today) / 864e5), years: 0 }; }
  let d = on(today.getFullYear()); if (d < today) d = on(today.getFullYear() + 1); return { at: d, left: Math.round((d - today) / 864e5), years: m[1] ? d.getFullYear() - +m[1] : 0 };
}
export const daysSince = (key, now = Date.now()) => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(key || ''); return m ? Math.max(0, Math.round((new Date(time.dayKey(now) + 'T12:00') - new Date(+m[1], (+m[2] || 1) - 1, +m[3] || 1, 12)) / 864e5)) : null; };
export function daysOf(p) {
  const out = [], push = (id, t, date, yearly, kind) => { const n = nextOf(date, yearly); if (n) out.push({ id, t, date, yearly, kind, p, ...n }); };
  push('birth', '生日', readDay(p.birth), true, 'birthday'); if (/^\d{4}-\d{2}-\d{2}$/.test(p.since)) push('since', '入坑', p.since, true, 'anniversary');
  for (const x of p.days) push(x.id, x.n, x.d, !!x.y, 'anniversary'); return out;
}
export const upcoming = (list = people()) => list.filter((p) => !['out'].includes(p.state)).flatMap(daysOf).filter((d) => d.left >= 0).sort((a, b) => a.left - b.left || a.p.born - b.p.born);
export const leftSay = (n) => (n === 0 ? '今天' : n === 1 ? '明天' : '還有 ' + n + ' 天');

// ---------- 行事曆 ----------
const api = (path, o) => window.WOS.api('/api/life/days' + path, o);
const titleOf = (d) => [...(cpName(d.p) + (d.kind === 'birthday' ? '' : ' ' + d.t))].slice(0, 30).join('');   // 生日只寫是誰：行事曆自己會加「的生日」
/** 寫進行事曆；寫過的就更新。回傳寫了幾筆 */
export async function toCalendar(list) {
  let n = 0;
  for (const d of list) {
    const p = people().find((x) => x.id === d.p.id); if (!p) continue; const old = p.cal[d.id], body = { title: titleOf(d), date: d.date, kind: d.kind, yearly: d.yearly };
    if (old?.k && old.d === d.date) continue; let key = old?.k;
    if (key) { try { await api('/' + encodeURIComponent(key), { method: 'PUT', body }); } catch { key = null; } }   // 在行事曆那邊刪掉了：重新加一筆
    if (!key) key = (await api('', { method: 'POST', body })).key;
    await den.put({ id: p.id, 'x.cal': { ...p.cal, [d.id]: { k: key, d: d.date } } }); n++;
  }
  return n;
}
export async function offCalendar(p, id) { const c = p.cal[id]; if (!c) return; try { await api('/' + encodeURIComponent(c.k), { method: 'DELETE' }); } catch { /* 那邊已經沒有了 */ } const next = { ...p.cal }; delete next[id]; await den.put({ id: p.id, 'x.cal': next }); }

// ---------- 站內角色資料 ----------
let roles = null;
/** [{ name, work, birth, cv, alt }]：名字、作品、生日、聲優，沒有圖 */
export const loadRoles = () => (roles ||= fetch(new URL('./data/roles.json', import.meta.url)).then((r) => r.json()).then((l) => l.map(([name, work, birth, cv, alt]) => ({ name, work, birth, cv, alt }))).catch(() => { roles = null; return []; }));
const flat = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s・·.\-_、,，()（）]/g, '');
export function suggest(list, q, n = 6) { const k = flat(q); if (!k) return []; const at = (r) => { const names = [r.name, ...r.alt].map(flat); return names.includes(k) ? 0 : names.some((x) => x.startsWith(k)) ? 1 : names.some((x) => k.length > 1 && x.includes(k)) ? 2 : k.length > 1 && flat(r.work).startsWith(k) ? 3 : 9; }; return list.map((r) => [at(r), r]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]); }
/** 完全同名才算；作品也要對得上（有寫的話）。同名不同人很多，不確定就不帶 */
export function sameRole(list, p) { const k = flat(p.name), w = flat(p.work), hit = list.filter((r) => [r.name, ...r.alt].some((x) => flat(x) === k) && (!w || flat(r.work).includes(w) || w.includes(flat(r.work)))); return hit.length === 1 ? hit[0] : null; }
