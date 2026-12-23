// 別人傳回來的東西不能直接相信：只留題目裡真的有的選項、合理的長度與檔案。純函式。
import { isAsked, isMany, isPick, isBlank } from './fill/logic.mjs';
const text = (s, n) => (typeof s === 'string' || typeof s === 'number' ? String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n) : '');
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : undefined);
// 只有這些型別原樣留著；網頁與 SVG 打開時會執行程式，一律當成一般檔案，只能下載
const SAFE = /^(image\/(png|jpeg|gif|webp|heic|heif|avif)|application\/(pdf|zip|msword|vnd\.[\w.+-]+)|text\/(plain|csv)|audio\/[\w.+-]+|video\/[\w.+-]+)$/;
function file(f, q) {
  const m = /^data:([\w.+/-]*)(?:;[\w=.+-]+)*;base64,([A-Za-z0-9+/=]+)$/.exec(f?.data || ''); if (!m) return null; const mime = SAFE.test(m[1]) ? m[1] : 'application/octet-stream', size = Math.floor((m[2].length * 3) / 4);
  return size > (q.mb || 10) * 1.4 * 1048576 ? null : { name: text(f.name, 120).replace(/[\\/]/g, '_') || '檔案', mime, size, data: `data:${mime};base64,${m[2]}` };
}
const pick = (q) => { const ids = new Set((q.options || []).map((o) => o.id)); return (x) => (typeof x === 'string' && ids.has(x) ? x : q.other && x && typeof x === 'object' ? { other: text(x.other, 200) } : null); };
export function cleanAnswer(q, v) {
  if (isBlank(v)) return undefined;
  if (isPick(q)) { const l = [].concat(v).map(pick(q)).filter(Boolean); return isMany(q) ? (l.length ? l.slice(0, 200) : undefined) : l[0]; }
  switch (q.type) {
    case 'short': return text(v, 1000) || undefined; case 'long': return text(v, 20000) || undefined;
    case 'number': case 'rating': case 'scale': case 'slider': return num(v);
    case 'rank': { const ids = new Set((q.options || []).map((o) => o.id)), l = [...new Set([].concat(v))].filter((x) => ids.has(x)); return l.length ? l : undefined; }
    case 'matrix': { const cols = new Set((q.cols || []).map((c) => c.id)), out = {}; for (const r of q.rows || []) { const l = [].concat(v[r.id] ?? []).filter((x) => cols.has(x)); if (l.length) out[r.id] = q.many ? l : l[0]; } return Object.keys(out).length ? out : undefined; }
    case 'date': return /^(\d{4}-\d{2}-\d{2})?(T?\d{2}:\d{2})?$/.test(String(v)) ? String(v) : undefined;
    case 'file': { const l = (Array.isArray(v) ? v : []).slice(0, q.max || 1).map((f) => file(f, q)).filter(Boolean); return l.length ? l : undefined; }
    case 'sign': { if (v.typed) return { lines: [], typed: text(v.typed, 60) }; const ok = (n) => typeof n === 'number' && n >= -50 && n < 5000, l = (Array.isArray(v.lines) ? v.lines : []).filter((x) => Array.isArray(x) && x.length > 1 && x.length < 8000 && x.every(ok)).slice(0, 400); return l.length && ok(v.w) && ok(v.h) && v.w > 20 && v.h > 20 ? { w: v.w, h: v.h, lines: l } : undefined; }
    default: return undefined;
  }
}
/** 整份：計算題不收對方算好的，由自己這邊重算 */
export function cleanAnswers(form, a = {}) { const out = {}; for (const q of form.questions || []) { const v = isAsked(q) ? cleanAnswer(q, a?.[q.id]) : undefined; if (v !== undefined) out[q.id] = v; } return out; }
/** 傳回來的一包：格式不對回 null */
export function cleanParcel(p) { if (!p || typeof p !== 'object' || p.v !== 1 || typeof p.f !== 'string' || typeof p.a !== 'object') return null; const t = Date.parse(p.at); return { f: p.f, r: /^[\w-]{6,40}$/.test(p.r || '') ? p.r : null, at: isFinite(t) && t < Date.now() + 864e5 && t > 1.6e12 ? new Date(t).toISOString() : new Date().toISOString(), ms: Math.max(0, Math.min(864e5, num(p.ms) || 0)), a: p.a }; }
