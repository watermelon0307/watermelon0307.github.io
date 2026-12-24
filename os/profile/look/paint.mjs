// 裝扮的顏色計算：替底色挑得出讀得清楚的字色、把白天的配色換成晚上的。
// 用 OKLCH（跟眼睛看到的明暗一致），進出都是小寫的 #rrggbb。
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = (v) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
export const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c);
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(...x.map((v, i) => v + (y[i] - v) * t)); };
export const lum = (c) => { const [r, g, b] = rgb(c).map((v) => lin(v / 255)); return .2126 * r + .7152 * g + .0722 * b; };
/** WCAG 對比，1–21 */
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** #rrggbb → [明度 0–1, 彩度, 色相] */
export function lch(c) {
  const [r, g, b] = rgb(c).map((v) => lin(v / 255)), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s; const C = Math.hypot(A, B); return [L, C, C < .006 ? 4.45 : Math.atan2(B, A)];   // 灰、白沒有色相：當成霧藍，換成晚上才不會偏黃
}
const raw = (L, C, h) => { const a = Math.cos(h) * C, b = Math.sin(h) * C, l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; };
/** [明度, 彩度, 色相] → #rrggbb；螢幕畫不出來的彩度往回收，不改明度 */
export function of(L, C, h) { L = Math.min(1, Math.max(0, L)); let c = Math.max(0, C), v = raw(L, c, h); while (c > 0 && v.some((x) => x < -.0005 || x > 1.0005)) { c = Math.max(0, c - .004); v = raw(L, c, h); } return hex(...v.map((x) => gam(Math.min(1, Math.max(0, x))) * 255)); }
/** 這個底色上讀得清楚的字色：先試帶一點底色色相的，不夠再往純黑、純白走 */
export function ink(fill) {
  const [, , h] = lch(fill), side = contrast('#000000', fill) >= contrast('#ffffff', fill) ? [of(.29, .03, h), of(.24, .025, h), of(.18, .02, h), '#000000'] : [of(.95, .014, h), of(.98, .006, h), '#ffffff'];
  return side.find((c) => contrast(c, fill) >= 7) || side.find((c) => contrast(c, fill) >= 5.4) || side.at(-1);
}
/** 晚上的樣子：淺的底色收成深的、保留色相；本來就深的只收一點 */
export function night(c) { const [L, C, h] = lch(c), khaki = 1 - .5 * Math.exp(-((h - 1.8) ** 2) / .12);   // 黃色變深會發綠，多收一點
  return L > .62 ? of(.335 + (1 - L) * .3, Math.min(C * .62 + .006, .05) * khaki, h) : of(Math.min(.46, Math.max(.32, L)), Math.min(C, .09), h); }
export const nightLine = (c) => { const [L, C, h] = lch(c); return of(L < .6 ? Math.min(.82, .96 - L * .42) : Math.max(.56, L * .84), Math.min(C, .1), h); };
/** 沒有選線色的時候：從底色往深（或往淺）走一段 */
export const lineOf = (c) => { const [L, C, h] = lch(c); return L > .6 ? of(L - .27, Math.min(C * 1.35 + .012, .12), h) : of(L + .34, Math.min(C + .01, .08), h); };
