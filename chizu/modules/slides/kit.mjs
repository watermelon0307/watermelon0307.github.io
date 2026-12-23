// 排版用的小工具：做出文字、色塊、線、圖這些「東西」。版面全部用絕對位置描述，畫面、列印、.pptx、圖片才會長得一樣。
//   文字 { id, k:'text', path（對應內容的哪個欄位）, x, y, w, h, paras:[{ t, lv, mark, in, gap, k }], size, weight, font, color, align, valign, lh, track }
//   形狀 { id, k:'shape', s, x, y, w, h, fill, line, lw, r, rot, op }　線 { id, k:'line', x1, y1, x2, y2, color, lw, a1, a2, dash }
//   圖片 { id, k:'img', path, x, y, w, h, src, fit, fx, fy, r, border }　表格 { k:'table', … }　圖表 { k:'chart', … }
//   deco：裝飾，點不到，匯出時放進母片　ghost：只有編輯時看得到的提示
import { mix, contrast, readable, inkOn, toLch, fromLch, isHex } from '../../core/color.mjs';
import { fit, plain, wrap } from './measure.mjs';

export const rect = (x, y, w, h, fill, o = {}) => ({ k: 'shape', s: o.r ? 'round' : 'rect', x, y, w, h, fill, deco: true, ...o });
export const disc = (cx, cy, d, fill, o = {}) => ({ k: 'shape', s: 'ellipse', x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill, deco: true, ...o });
export const rule = (x1, y1, x2, y2, color, lw = 1, o = {}) => ({ k: 'line', x1, y1, x2, y2, color, lw, deco: true, ...o });
/** 一塊文字。t 是字串或好幾段 */
export const text = (path, t, box, o = {}) => ({ id: path || undefined, k: 'text', path, paras: Array.isArray(t) ? t : [{ t: String(t ?? '') }], lh: 1.5, weight: 400, font: 'body', align: 'left', valign: 'top', ...box, ...o });

/** 會自己縮到放得下的文字；沒有內容時變成編輯用的提示。回傳 { el, h, w（最長的那一行多寬）, over } */
export function fitted(c, path, t, { x, y, w, h, size, ph = '點一下寫字', min = 0.55, ...o }) {
  const font = o.font || 'body', face = c.F[font], opts = { font: face, weight: o.weight || 400, track: o.track || 0, line: o.lh || 1.5 };
  if (!plain(t).trim()) { const hh = size * opts.line; return { el: text(path, '', { x, y, w, h: Math.min(h, hh) }, { size, ...o, ghost: true, ph }), h: hh, w: size * [...ph].length, empty: true }; }
  const got = fit([{ t }], { w, h, size, min, ...opts }), used = Math.min(h, got.h), lines = wrap(t, w, got.size, opts);
  const top = o.valign === 'middle' ? y + (h - used) / 2 : o.valign === 'bottom' ? y + h - used : y;
  return { el: text(path, t, { x, y, w, h }, { ...o, size: got.size, over: got.over, fill: got.fill, shrink: got.r }), h: used, y: top, w: Math.max(...lines), last: lines.at(-1), size: got.size, over: got.over };
}

const SERIES = ['#f2b632', '#7f9fd1', '#e08d79', '#8fb573', '#a68fcf', '#69b3b0'];
/** 主題的顏色加上使用者改的主色 → 一整組顏色。字的顏色都檢查過對比 */
export function paletteOf(T, look = {}) {
  const base = T.colors, accent = isHex(look.accent) ? look.accent.toLowerCase() : base.accent, bg = isHex(look.bg) ? look.bg.toLowerCase() : base.bg, dark = contrast('#ffffff', bg) > 7, flip = dark !== (contrast('#ffffff', base.bg) > 7);
  const ink = flip ? (dark ? '#f6f2ea' : '#2f2a25') : readable(base.ink, bg, 7), sub = flip ? mix(ink, bg, 0.34) : readable(base.sub, bg, 4.5), [L, C, H] = toLch(accent);
  const series = [accent, ...(base.series || SERIES).filter((x) => contrast(x, accent) > 1.12 || Math.abs(toLch(x)[2] - H) > 25)].slice(0, 6);
  return {
    bg, ink, sub, dark, accent, on: inkOn(accent, base.onDark || '#2b2621', '#ffffff'), text: base.text && !look.accent && !look.bg ? base.text : readable(accent, bg, 4.5), faint: contrast(accent, bg) < 2.2, mark: readable(accent, bg, dark ? 3 : 1.7),
    soft: mix(bg, accent, dark ? 0.2 : 0.17), panel: flip || look.bg ? mix(bg, ink, 0.05) : base.panel, line: flip || look.bg ? mix(bg, ink, 0.16) : base.line,
    deep: fromLch([Math.min(L, 0.43), Math.min(C, 0.09), H]), white: dark ? mix(bg, '#ffffff', 0.07) : '#ffffff', series
  };
}
/** 顏色存成名字（ink accent s1…）或 #色碼；存名字的，換主題會跟著換 */
export const colorOf = (C, v, d) => (v === undefined || v === '' ? d : v === null || v === 'none' ? null : isHex(v) ? v : /^s\d$/.test(v) ? C.series[+v[1] - 1] || C.accent : C[v] || d || C.ink);
export const tokenOf = (C, hex) => { if (!hex) return hex; const k = ['ink', 'accent', 'text', 'mark', 'sub', 'soft', 'panel', 'line', 'bg', 'on', 'deep', 'white'].find((x) => C[x] === hex); if (k) return k; const i = C.series.indexOf(hex); return i >= 0 ? 's' + (i + 1) : hex; };
/** 逐項出現用：fn 裡新加的東西都算第 i 組 */
export const each = (out, src, fn) => src.forEach((x, i) => { const at = out.length; fn(x, i); for (let k = at; k < out.length; k++) out[k].g = i; });
/** 疊在顏色上的字用深的還是白的 */
export const over = (fill, C) => inkOn(fill, C.dark ? '#201d19' : C.ink, '#ffffff');
export { mix, readable, inkOn };
