// 顏色：換算、對比、配色、從照片取色。主題工坊、取色器、參考板、素材庫都用這一份。顏色一律用 #rrggbb 字串傳遞。
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const isHex = (s) => /^#[0-9a-f]{6}$/i.test(s || '');
// 使用者打的各種寫法 → #rrggbb；看不懂回 null
export function toHex(s) {
  const t = String(s ?? '').trim(); let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t); if (m) return '#' + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]).toLowerCase();
  m = /^rgba?\(?\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(t); if (m) return hexOf([m[1], m[2], m[3]].map((x) => +x / 255));
  m = /^hsla?\(?\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/i.exec(t); return m ? fromHsl([+m[1], +m[2], +m[3]]) : null;
}
export const hexOf = (c) => '#' + c.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');
export const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export function toHsl(h) { const [r, g, b] = rgbOf(h), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min; if (!d) return [0, 0, Math.round(l * 100)]; const H = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; return [Math.round(H * 60) % 360, Math.round((d / (1 - Math.abs(2 * l - 1))) * 100), Math.round(l * 100)]; }
export function fromHsl([h, s, l]) { s = clamp(s / 100); l = clamp(l / 100); const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return hexOf([f(0), f(8), f(4)]); }

// OKLab：人眼覺得「差多少」和數字一致，調明暗、混色、分群都用它
export function labOf(rgb) { const [r, g, b] = rgb.map(lin), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; }
function rgbFromLab([L, a, b]) { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }
export const toLch = (h) => { const [L, a, b] = labOf(rgbOf(h)); return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]; };
// 超出螢幕能顯示的範圍時只降彩度，色相和明度不變
export function fromLch([L, C, H]) { const r = (H * Math.PI) / 180, at = (c) => rgbFromLab([clamp(L), c * Math.cos(r), c * Math.sin(r)]), ok = (x) => x.every((v) => v > -0.0005 && v < 1.0005); let c = C; if (!ok(at(c))) { let lo = 0, hi = C; for (let i = 0; i < 18; i++) { c = (lo + hi) / 2; if (ok(at(c))) lo = c; else hi = c; } c = lo; } return hexOf(at(c).map((v) => gam(clamp(v)))); }
export const mix = (a, b, t) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)); };
export const lum = (h) => { const [r, g, b] = rgbOf(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const inkOn = (bg, dark = '#2f2822', light = '#ffffff') => (contrast(dark, bg) >= contrast(light, bg) ? dark : light);
// 只動明度，直到放在 bg 上看得清楚
export function readable(c, bg, need = 4.5) { if (contrast(c, bg) >= need) return c; const [L, C, H] = toLch(c), dir = lum(bg) > 0.18 ? -1 : 1; for (let i = 1; i <= 50; i++) { const x = fromLch([clamp(L + (dir * i) / 50), C, H]); if (contrast(x, bg) >= need) return x; } return dir < 0 ? '#000000' : '#ffffff'; }
// 給人看的名字：「淡淡的藍」「深綠」
export function nameOf(h) {
  const [L, C, H] = toLch(h); if (L > 0.985 && C < 0.02) return '白'; if (L < 0.16) return '黑'; if (C < 0.022) return L > 0.86 ? '淺灰' : L > 0.55 ? '灰' : '深灰';
  const hue = [[20, '粉紅'], [42, '紅'], [70, L < 0.6 ? '棕' : '橘'], [104, L < 0.55 ? '橄欖' : '黃'], [130, '黃綠'], [165, '綠'], [200, '青綠'], [232, '青'], [272, '藍'], [305, '紫'], [345, '紫紅'], [361, '粉紅']].find(([a]) => H < a)[1];
  return (L > 0.86 || (L > 0.78 && C < 0.09) ? '淡' : L < 0.42 ? '深' : C < 0.05 ? '灰' : '') + hue;
}

// 一個顏色 → 一整套主題的六個主色（頁面、次層、主色、深色、文字、夜晚的底）
export function themeFrom(base, { soft = 1 } = {}) {
  const [L, C, H] = toLch(base), gray = C < 0.02, c = (v) => (gray ? 0 : v * soft);
  return { paper: fromLch([0.988, Math.min(c(0.012), C), H]), cream: fromLch([0.952, Math.min(c(0.026), C), H]), main: L > 0.7 && L < 0.93 ? base.toLowerCase() : fromLch([L <= 0.7 ? 0.8 : 0.9, gray ? 0 : clamp(C, 0.06, 0.15), H]), rind: fromLch([0.5, gray ? 0 : clamp(C, 0.06, 0.13), H]), ink: fromLch([0.34, c(0.024), H]), night: fromLch([0.165, c(0.014), H]) };
}

// 照片 → 幾個代表色 [{ hex, share }]，由多到少。縮到很小再分群，手機也只要幾十毫秒
export async function colorsOf(src, n = 6) {
  const bmp = src instanceof Blob ? await createImageBitmap(src) : src, k = Math.min(1, 96 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k)), cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h); if (src instanceof Blob) bmp.close?.(); const d = g.getImageData(0, 0, w, h).data, px = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) px.push(labOf([d[i] / 255, d[i + 1] / 255, d[i + 2] / 255])); return cluster(px, n);
}
export function cluster(px, n = 6) {
  if (!px.length) return []; const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 * 1.6 + (a[2] - b[2]) ** 2 * 1.6, mean = [0, 1, 2].map((i) => px.reduce((s, p) => s + p[i], 0) / px.length);
  const at = [px.reduce((m, p) => (far(p, mean) < far(m, mean) ? p : m))], K = Math.min(n + 3, px.length); while (at.length < K) { let best = null, bd = 0; for (const p of px) { const m = Math.min(...at.map((c) => far(p, c))); if (m > bd) { bd = m; best = p; } } if (!best || bd < 0.0004) break; at.push(best); }   // 從最平均的開始，每次挑離大家最遠的：結果固定，不會每次按都不一樣
  let sum = []; for (let t = 0; t < 12; t++) { sum = at.map(() => [0, 0, 0, 0]); for (const p of px) { let j = 0, m = Infinity; at.forEach((c, i) => { const v = far(p, c); if (v < m) { m = v; j = i; } }); const s = sum[j]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; } sum.forEach((s, i) => { if (s[3]) at[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; }); }
  const out = at.map((lab, i) => ({ lab, share: sum[i][3] / px.length })).filter((c) => c.share > 0.004).sort((a, b) => b.share - a.share), keep = [];
  for (const c of out) { const near = keep.find((k) => far(k.lab, c.lab) < 0.0026); if (near) near.share += c.share; else keep.push(c); }
  return keep.slice(0, n).map((c) => ({ hex: hexOf(rgbFromLab(c.lab).map((v) => gam(clamp(v)))), share: c.share }));
}
// 照片的顏色裡最適合當主色的：夠鮮、不太暗，再看占多少
export const leadOf = (list) => list.map((c) => { const [L, C] = toLch(c.hex); return { hex: c.hex, s: Math.min(C, 0.16) * 6 + (L > 0.55 && L < 0.93 ? 0.35 : 0) + Math.sqrt(c.share) * 0.5 }; }).sort((a, b) => b.s - a.s)[0]?.hex || '#ffd66b';

// 一句話 → 顏色（沒有模型時用）。「雨天的咖啡店」→ 灰藍配咖啡
const WORDS = [[/起司|檸檬|奶油|蛋黃|向日葵|蜂蜜|香蕉|鬆餅/, '#ffd66b'], [/櫻|桃花|粉紅|草莓|玫瑰|戀愛|少女|棉花糖|腮紅/, '#f7b4bb'], [/抹茶|森林|樹|草|葉|植物|竹|春天|綠/, '#b9d28a'], [/薰衣草|芋|紫|夢|葡萄|魔法|星雲/, '#c8b8ec'], [/夜|星|宇宙|銀河|月/, '#a9b2f0'], [/海|湖|天空|藍|夏天|水|冰|晴/, '#a4d2ea'], [/薄荷|湖水|青|翡翠/, '#a6dcc4'], [/雨|霧|石|灰|陰天|都市|水泥|貓/, '#b7c4cf'], [/咖啡|可可|巧克力|木|書|復古|皮革|秋|土/, '#d5a87c'], [/夕陽|日落|楓|橘|柿|火|焦糖|南瓜/, '#f3b06a'], [/紅|辣|聖誕|蘋果|過年|喜氣/, '#ee9a90'], [/黑白|極簡|簡單|乾淨|素/, '#d8d6d2']];
export function colorsFromWords(text) { const hit = WORDS.map(([re, c]) => ({ at: text.search(re), c })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.c), soft = /淡|柔|輕|淺|溫柔|清/.test(text) ? 0.7 : /濃|鮮|亮|活潑|熱/.test(text) ? 1.4 : 1; return { base: hit.at(-1) || null, also: hit[0], soft }; }
