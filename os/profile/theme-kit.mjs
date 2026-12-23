// 主題共用的小東西：日期、羅馬數字、固定的亂數、條碼、裡面每一塊的外殼。長相由各主題的 css 決定。
import { h, svg, time } from '../social/kit.mjs';

/** 名片的日期；沒有就 null */
export const dateOf = (card) => { const d = new Date(card.at || 0); return card.at && !isNaN(d) ? { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), t: [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')] } : null; };
export const roman = (n) => { let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; };
/** 同一張卡永遠一樣的數字串：編號、條碼用，看不出任何資料 */
export function digits(seed, n = 8) { let a = 2166136261; for (const c of String(seed || 'warmth')) a = Math.imul(a ^ c.codePointAt(0), 16777619) >>> 0; let s = ''; while (s.length < n) { a = Math.imul(a ^ a >>> 13, 1597334677) >>> 0; s += String(a % 1000).padStart(3, '0'); } return s.slice(0, n); }
/** 條碼：純裝飾，w×hh 的直線 */
export function barcode(seed, w = 200, hh = 40, sel = 'svg.tk-bar') { const d = digits(seed, 60); let x = 0, i = 0, path = ''; while (x < w - 4) { const a = 1 + (+d[i % 60] % 3), g = 1 + (+d[(i + 7) % 60] % 3); path += `M${x} 0h${a}v${hh}h-${a}z`; x += a + g; i++; } return svg(sel, { viewBox: `0 0 ${w} ${hh}`, preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: path, fill: 'currentColor' })); }
/** 裡面每一塊：head(b, 第幾塊) 回傳標題的內容；skip 不要的塊 */
export const secs = (p, head, skip = []) => { let n = 0; return p.blocks().filter((b) => !skip.includes(b.key)).map((b) => h('section.pc-b', { key: b.key, data: { b: b.key } }, b.title && h('h3', head ? head(b, n++) : b.title), b.body)); };
/** 帳號前面一定有一個 @ */
export const at = (p) => { const v = p.v('at'); return v ? (/^[@＠]/.test(v) ? v : '@' + v) : ''; };
export const art = (sel, box, ...kids) => svg('svg' + sel, { viewBox: box, 'aria-hidden': 'true', 'data-so': '' }, ...kids);
export const line = (d, o) => svg('path', { d, ...o });
export { time };
