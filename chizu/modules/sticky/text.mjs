// 一張便利貼上的字：標題、內文、勾選清單、網址；找得下的最大字級（純函式）。
import { wrapText, pieces } from '../../canvas/text.mjs';

// 存的是 [ ] 和 [x]；打字的時候看到的是 ☐ 和 ☑
const CHECK = /^\s*(?:[-*]\s*)?(?:\[( |x|X)?\]|(☐|☑))\s?(.*)$/;
export const URL_RE = /https?:\/\/[^\s<>"'，。、；：！？（）「」]+/g;

/** 內文一行一筆：{ text, check:null|true|false } */
export function linesOf(content) {
  return String(content || '').replace(/\r\n?/g, '\n').split('\n').map((raw) => { const m = CHECK.exec(raw); return m ? { text: m[3], check: m[2] ? m[2] === '☑' : (m[1] || ' ').toLowerCase() === 'x' } : { text: raw, check: null }; });
}
export const toContent = (lines) => lines.map((l) => (l.check === null ? l.text : `[${l.check ? 'x' : ' '}] ${l.text}`)).join('\n');
export const checksOf = (content) => { const l = linesOf(content).filter((x) => x.check !== null); return { all: l.length, done: l.filter((x) => x.check).length }; };
export function toggleLine(content, index) { const l = linesOf(content); if (!l[index] || l[index].check === null) return content; l[index].check = !l[index].check; return toContent(l); }
/** 打字時按「清單」：游標所在那幾行變成可以勾的，再按一次變回一般的字 */
export function toggleChecks(text, from, to = from) {
  const all = text.split('\n'); let at = 0, first = -1, last = 0;
  all.forEach((l, i) => { const end = at + l.length; if (end >= from && first < 0) first = i; if (at <= to) last = i; at = end + 1; });
  const part = all.slice(first, last + 1), on = !part.every((l) => CHECK.test(l)), next = part.map((l) => (on ? (CHECK.test(l) ? l : '☐ ' + l) : l.replace(CHECK, '$3')));
  all.splice(first, part.length, ...next);
  return { text: all.join('\n'), at: all.slice(0, last + 1).join('\n').length };
}
/** 在清單裡按 Enter：接著長下一項；空的那一項就結束清單。回 null 表示照平常換行 */
export function enterIn(text, at) {
  const start = text.lastIndexOf('\n', at - 1) + 1, line = text.slice(start, at), m = CHECK.exec(line); if (!m) return null;
  if (!m[3].trim()) return { text: text.slice(0, start) + text.slice(at), at: start };
  return { text: text.slice(0, at) + '\n☐ ' + text.slice(at), at: at + 3 };
}

// 標題＋內文 ⇄ 編輯框裡的一整段字：原本有標題的，第一行就是標題
const pretty = (t) => linesOf(t).map((l) => (l.check === null ? l.text : `${l.check ? '☑' : '☐'} ${l.text}`)).join('\n');
export const editText = (o) => pretty(o.title ? [o.title, o.content].filter(Boolean).join('\n') : o.content || '');
export function fromEdit(o, text) {
  const t = toContent(linesOf(text)).replace(/\s+$/, '');
  if (!o.title) return { title: o.title || '', content: t };
  const [first, ...rest] = t.split('\n'); return { title: first.trim(), content: rest.join('\n') };
}
export const linksIn = (o) => [...new Set(`${o.title || ''}\n${o.content || ''}`.match(URL_RE) || [])];
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };

const BOX = 1.5;                                             // 勾選框占的寬度（em）
/** 找得下整段字的最大字級。measure(字)＝字級 1 的寬度。回 { size, fits, height } */
export function fitText({ title = '', lines }, w, h, measure, { min = 13, max = 28, lh = 1.4 } = {}) {
  const rows = [...(title ? [{ text: title, check: null, head: true }] : []), ...lines], words = rows.map((r) => pieces(r.text));
  const heightAt = (size) => { let n = 0; for (const r of rows) n += r.text ? wrapText(r.text, Math.max(1, (r.check === null ? w : w - BOX * size) / size), measure).length : 1; return n * size * lh + (title && lines.length ? size * 0.3 : 0); };
  const wide = (size) => rows.every((r, i) => words[i].every((p) => measure(p) * size <= (r.check === null ? w : w - BOX * size) + 0.5));
  if (!rows.some((r) => r.text)) return { size: Math.min(max, 20), fits: true, height: 0 };
  // 一張紙上只有幾個字時不要撐到最大，看起來像在喊
  const few = rows.reduce((n, r) => n + [...r.text].length, 0), top = few <= 4 ? max : Math.min(max, max - Math.min(4, few / 12));
  const ok = (size) => heightAt(size) <= h + 0.5 && wide(size);
  let lo = min, hi = top;
  if (ok(hi)) lo = hi; else for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  let size = Math.max(min, Math.floor(lo * 2) / 2);
  // 最後一行只剩一個字很難看：字小一點點就能收回去的話就小一點
  const lonely = (z) => rows.some((r) => { const l = r.text ? wrapText(r.text, Math.max(1, (r.check === null ? w : w - BOX * z) / z), measure) : []; return l.length > 1 && [...l[l.length - 1].trim()].length < 2; });
  if (lonely(size)) for (let z = size - 0.5; z >= Math.max(min, size * 0.82); z -= 0.5) if (!lonely(z)) { size = z; break; }
  const height = heightAt(size);
  return { size, fits: height <= h + 0.5, height };
}
