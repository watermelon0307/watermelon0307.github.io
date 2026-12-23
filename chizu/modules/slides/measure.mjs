// 估算文字會排成幾行、多高（純函式）。畫面、匯出的 .pptx、測試都用同一套數字，字的大小才會到處一樣，也不用等瀏覽器排版。
// 中日韓一個字就是 1em，誤差只來自英數字，所以抓寬一點點就夠準。
import { inlineTokens } from '../../fmt/blocks.mjs';

// 半形字的寬度（千分之一 em），從空白排到 ~
const ASCII = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const WIDE = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u2014\u2026\u2018-\u201D]/;
const NO_START = /[，。、！？：；）」』】》〉…—％%,.!?:;)\]}’”·～]/, NO_END = /[（「『【《〈(\[{‘“]/;
const FACE = { noto: 1.06, system: 1.04, serif: 0.98, round: 1.02, hand: 1.0, mono: 0 };

/** 一個字多寬（em） */
export function charWidth(ch, { font = 'noto', weight = 400 } = {}) {
  const c = ch.codePointAt(0);
  if (WIDE.test(ch) || c > 0x1f000) return 1;
  if (font === 'mono') return 0.6;
  const w = (ASCII[c - 32] ?? 560) / 1000;
  return w * (FACE[font] || 1.04) * (weight >= 700 ? 1.07 : weight >= 600 ? 1.04 : 1);
}
export const textWidth = (text, size, o) => [...String(text)].reduce((n, ch) => n + charWidth(ch, o), 0) * size;

/** 看得到的字：去掉 **粗體** 這類記號 */
const plainCache = new Map();
export function plain(md) {
  const s = String(md ?? ''); if (!/[\\*~=`$[<#(%^@]|https?:/.test(s)) return s;
  if (!plainCache.has(s)) { if (plainCache.size > 4000) plainCache.clear(); plainCache.set(s, inlineTokens(s).map((t) => t.text || (t.t === 'br' ? '\n' : '')).join('')); }
  return plainCache.get(s);
}

/** 一段字排進 width（px）會變成幾行。回傳每一行的寬度，行數就是長度 */
export function wrap(text, width, size, o = {}) {
  const track = (o.track || 0) * size, max = Math.max(size, width), out = [];
  for (const para of plain(text).split('\n')) {
    let line = 0, word = 0, tail = '';
    const flushWord = () => { if (!word) return; if (line + word > max && line > 0) { out.push(line); line = 0; } while (word > max) { out.push(max); word -= max; } line += word; word = 0; };
    for (const ch of para) {
      const w = charWidth(ch, o) * size + track;
      if (ch === ' ') { flushWord(); if (line > 0) line += w; tail = ch; continue; }
      if (WIDE.test(ch) || ch.codePointAt(0) > 0x1f000) {
        flushWord();
        // 標點不能在行首、上引號不能在行尾：擠到下一行時會多帶走一個字
        if (line + w > max + 0.5 && line > 0) { const carry = NO_START.test(ch) ? size : NO_END.test(tail) ? size : 0; out.push(line - carry); line = carry; }
        line += w;
      } else { word += w; }
      tail = ch;
    }
    flushWord(); out.push(line);
  }
  return out;
}
const SEG = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null, TAIL = /^[的了嗎呢吧著過們地得]/;
// 斷詞會把「早餐店」切成「早餐／店」：後面只有一個字、又不是常放在開頭的字，就當它跟前面是一起的
const HEAD = /^[我你他她它這那在把和與跟是要也不沒就讓給從到用被為再都還有一兩三]/, one = (next) => { if (!SEG || HEAD.test(next)) return false; const [w] = SEG.segment(next); return w.segment.length === 1 && WIDE.test(w.segment); };
/** 標題折成兩三行時斷在哪：先找標點後面，再找詞和詞中間，不把一個詞切成兩半。回傳字的位置；不用管的回 null */
export function cuts(text, width, size, o = {}) {
  const t = String(text ?? ''); if (plain(t) !== t || t.includes('\n')) return null; const rows = wrap(t, width, size, o).length; if (rows < 2 || rows > 3) return null;
  const spots = [], len = (a, b) => textWidth(t.slice(a, b).trim(), 1, o) + (o.track || 0) * (b - a), max = width / size; let at = 0;
  for (const w of SEG ? [...SEG.segment(t)].map((x) => x.segment) : t.match(/[^，。；：！？—～]*[，。；：！？—～]?/g).filter(Boolean)) { at += w.length; const next = t.slice(at); if (at >= t.length || NO_START.test(next[0]) || NO_END.test(t[at - 1])) continue; if (/[，。；：！？—～]\s*$/.test(t.slice(0, at))) spots.push([at, 0]); else if (!TAIL.test(next) && next[0] !== ' ') spots.push([at, one(next) ? 5 : 3]); }
  let best = null; const tryAt = (list) => { const marks = [0, ...list.map((x) => x[0]), t.length], ws = marks.slice(1).map((b, i) => len(marks[i], b)), top = Math.max(...ws), cost = top + list.reduce((n, x) => n + x[1], 0) + (top - Math.min(...ws)) * 0.15; if (top <= max && (!best || cost < best.cost)) best = { cost, at: list.map((x) => x[0]) }; };
  spots.forEach((a, i) => { if (rows === 2) tryAt([a]); else spots.slice(i + 1).forEach((b) => tryAt([a, b])); }); return best?.at || null;
}
/** 照上面說的地方斷開 */
export const cutText = (p, glue = '\n') => (p.cut ? [0, ...p.cut].map((a, i) => p.t.slice(a, p.cut[i] ?? undefined).trim()).join(glue) : p.t);
export const lineCount = (text, width, size, o) => wrap(text, width, size, o).length;

/** 好幾段字疊起來多高。paras：[{ t, k（字級倍率）, in（縮排 em）, gap（段前距離 em）, weight }] */
export function paraHeight(paras, width, size, { line = 1.5, font, weight, track } = {}) {
  let h = 0;
  paras.forEach((p, i) => { const s = size * (p.k || 1), w = width - (p.in || 0) * size; h += lineCount(p.t || ' ', w, s, { font: p.font || font, weight: p.weight || weight, track }) * s * (p.line || line) + (i ? (p.gap || 0) * size : 0); });
  return h;
}

const STEPS = [1, 0.93, 0.87, 0.81, 0.76, 0.7, 0.65];
/** 找一個放得下的字級。只在放不下時一階一階縮小，整份的字才會大小一致。over：縮到底了還是放不下 */
export function fit(paras, { w, h, size, min = 0.65, ...o }) {
  const list = typeof paras === 'string' ? [{ t: paras }] : paras; let used = 0, s = size;
  for (const r of STEPS) { if (r < min - 0.001) break; s = size * r; used = paraHeight(list, w, s, o); if (used <= h + 1) return { size: round(s), h: used, over: false, r }; }
  return { size: round(s), h: used, over: true, r: s / size, fill: used / Math.max(1, h) };
}
const round = (n) => Math.round(n * 2) / 2;
