// PDF 的文字：一頁有哪些字、每個字在頁面上的位置、搜尋。座標一律是頁面座標（點，左下角是 0, 0）。
import { foldSame, around } from '../reader/logic.mjs';
const CJK = /[\u2e80-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uff60]/;
export const cjk = (c) => CJK.test(c || '');
/** 兩行接起來：中文直接接，英文補一個空白，行尾斷字的連字號拿掉 */
export const joinLines = (t) => String(t).replace(/([a-z])-\s*\n\s*(?=[a-z])/g, '$1').replace(/([^\n])\s*\n\s*(?=([^\n]))/g, (m, a, b) => (cjk(a) || cjk(b) ? a : a + ' ')).replace(/[ \t\u00a0]+/g, ' ');

const cache = new WeakMap();
/** 第 n 頁 → { text, parts, at }。text 是接好的一整串，at 記著每個字屬於哪一段的第幾個 */
export function pageText(doc, n) { let m = cache.get(doc); if (!m) cache.set(doc, m = new Map()); if (!m.has(n)) { const job = read(doc, n); m.set(n, job); job.catch(() => m.delete(n)); } return m.get(n); }
async function read(doc, n) {
  const page = await doc.getPage(n), c = await page.getTextContent(), parts = [], at = [], first = []; let text = '', brk = false, was = 0;
  const put = (s, p, k) => { text += s; for (let z = 0; z < s.length; z++) at.push(p, k); };
  for (const it of c.items) {
    if (it.str) {
      const p = parts.push(shapeOf(it, c.styles[it.fontName] || {})) - 1, b = it.str.trimStart()[0]; if (b && brk) { brk = false; const a = text.at(-1); if (a && was && Math.abs(Math.log(parts[p].size / was)) > .14) put('\n', -1, 0); else if (a === '-' && /[a-z]/.test(b) && /[a-z]/.test(text.at(-2) || '')) { text = text.slice(0, -1); at.length -= 2; } else if (a && a !== ' ' && !cjk(a) && !cjk(b)) put(' ', -1, 0); }
      first[p] = text.length; for (let k = 0; k < it.str.length; k++) { const ch = it.str[k], v = ch.charCodeAt(0); if (/\s/.test(ch)) { if (text && text.at(-1) !== ' ') put(' ', p, k); } else put((v >= 0x2e80 && v < 0x2fe0) || (v >= 0xf900 && v < 0xfb07) ? ch.normalize('NFKC') : ch, p, k); }
    }
    if (it.str?.trim()) was = parts.at(-1).size;                                    // 字級變了就是標題和內文的交界，念的時候要分開
    if (it.hasEOL) { brk = true; if (parts.length) parts.at(-1).eol = true; }
  }
  return { text, parts, at, first };
}
function shapeOf(it, s) {
  const [a, b, c, d, x, y] = it.transform, size = Math.hypot(c, d) || Math.hypot(a, b) || 10, len = Math.hypot(a, b) || 1, fix = (v, lo, hi, def) => (v >= lo && v <= hi ? v : def);
  return { str: it.str, x, y, ux: a / len, uy: b / len, vx: c / size, vy: d / size, size, len: s.vertical ? it.height : it.width, up: fix(s.ascent, .6, 1.05, .86), down: fix(s.descent, -.35, -.05, -.18), vertical: !!s.vertical, font: s.fontFamily || '', name: it.fontName };
}
// pdf.js 只給一整段的寬度，裡面每個字的寬度照字的種類估
const wide = (ch) => (cjk(ch) ? 1 : /[ilj.,'|!:;()[\]ftr ]/.test(ch) ? .32 : /[mwMW@%]/.test(ch) ? .85 : /[A-Z]/.test(ch) ? .68 : .53);
function advOf(p) { if (p.adv) return p.adv; let s = 0; const a = [0]; for (const ch of p.str.split('')) a.push(s += wide(ch)); return (p.adv = a.map((v) => v / (s || 1))); }
function boxOf(p, a, b) {
  const v = advOf(p), t0 = v[a] * p.len, t1 = v[b] * p.len; if (p.vertical) return [p.x - p.size / 2, p.y - t1, p.x + p.size / 2, p.y - t0];
  const xs = [], ys = []; for (const t of [t0, t1]) for (const h of [p.down * p.size, p.up * p.size]) { xs.push(p.x + p.ux * t + p.vx * h); ys.push(p.y + p.uy * t + p.vy * h); } return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
const r2 = (v) => Math.round(v * 100) / 100;
/** 同一行的小塊接成一條，不會一個字一格 */
export function joinQuads(list) {
  const out = []; for (const q of list) { if (q[2] - q[0] < .2 || q[3] - q[1] < .2) continue; const l = out.at(-1), h = l && Math.min(l[3] - l[1], q[3] - q[1]); if (l && Math.min(l[3], q[3]) - Math.max(l[1], q[1]) > h * .55 && q[0] < l[2] + h * 1.2 && q[2] > l[0] - h * 1.2) { l[0] = Math.min(l[0], q[0]); l[1] = Math.min(l[1], q[1]); l[2] = Math.max(l[2], q[2]); l[3] = Math.max(l[3], q[3]); } else out.push([...q]); }
  return out.map((q) => q.map(r2));
}
export function quadsOf(t, from, to) {
  const out = []; let p = -1, a = 0, b = 0; const push = () => { if (p >= 0) out.push(boxOf(t.parts[p], a, b)); };
  for (let i = from; i < to; i++) { const q = t.at[i * 2], k = t.at[i * 2 + 1]; if (q < 0) continue; if (q === p) b = Math.max(b, k + 1); else { push(); p = q; a = k; b = k + 1; } } push(); return joinQuads(out);
}
export const topOf = (quads) => (quads?.length ? r2(Math.max(...quads.map((q) => q[3]))) : 0);
/** 離這一點最近的字 → 第幾個（拖螢光筆用）。太遠就是 -1 */
export function nearest(t, x, y, far = 40) {
  let best = -1, min = 1e9; t.parts.forEach((p, i) => { if (!p.str.trim()) return; const b = p.box ||= boxOf(p, 0, p.str.length), dx = Math.max(b[0] - x, 0, x - b[2]), dy = Math.max(b[1] - y, 0, y - b[3]), d = dx + dy * 3; if (d < min) { min = d; best = i; } }); if (best < 0 || min > far * 3) return -1;
  const p = t.parts[best], v = advOf(p), f = p.vertical ? (p.y - y) / p.len : ((x - p.x) * p.ux + (y - p.y) * p.uy) / p.len; let k = 0; while (k < p.str.length && (v[k] + v[k + 1]) / 2 < f) k++; let i = t.first[best]; while (i * 2 < t.at.length && t.at[i * 2] === best && t.at[i * 2 + 1] < k) i++; return i;
}

const folded = new WeakMap(), foldedOf = (t, fold) => { const key = fold ? 'f' : 'p', m = folded.get(t) || {}; folded.set(t, m); return (m[key] ??= foldSame(t.text, fold)); };
export function searchPage(t, q, { fold, max = 500 } = {}) { const key = foldSame(joinLines(q).trim(), fold), f = foldedOf(t, fold), hits = []; let total = 0; if (key) for (let i = f.indexOf(key); i >= 0; i = f.indexOf(key, i + key.length)) { total++; if (hits.length < max) { const quads = quadsOf(t, i, i + key.length); hits.push({ from: i, to: i + key.length, ...around(t.text, i, i + key.length), quads, top: topOf(quads) }); } } return { total, hits }; }
/** 整份找。每找幾頁就讓開一下，畫面不會卡住；signal 可以停 */
export async function searchDoc(doc, q, { fold, max = 500, signal, onPage } = {}) {
  const hits = []; let total = 0; for (let n = 1; n <= doc.numPages; n++) { if (signal?.aborted) break; let r; try { r = searchPage(await pageText(doc, n), q, { fold, max: max - hits.length }); } catch { continue; } total += r.total; for (const h of r.hits) hits.push({ page: n, ...h }); if (n % 12 === 0) { onPage?.(n, hits, total); await new Promise((ok) => setTimeout(ok)); } } return { hits, total };
}
export async function findInPdf(blob, q, { max = 50, password } = {}) { const { openPdf } = await import('../files/pdf.mjs'), { doc, close } = await openPdf(blob, { password }); try { const { foldText } = await import('../../core/find.mjs'); return await searchDoc(doc, q, { fold: foldText, max }); } finally { close(); } }
