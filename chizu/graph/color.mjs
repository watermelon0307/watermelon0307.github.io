// 顏色計算（純函式）：設計變數讀出來的顏色 → 節點用的八格色、淡底、描邊。
// 品牌的粉彩彼此太接近（芋泥紫和海鹽藍小小一點根本分不出來），所以每一格都從原色調一點彩度、明度與色相：
// 八格兩兩之間，一般視覺 ΔE ≥ 15、紅綠色覺差異 ΔE ≥ 8（tools/chizu-test/graph-color.test.mjs 會照設計變數重算一次）。
// 主題只換變數的值，這裡的調整跟著原色走，不寫死色碼。起司黃排最後：畫面上的黃色主要留給「選到的」。
// 換成什麼主題（包含使用者自己做的）都要守住這兩條：見 palette()。

export const TONES = ['taro', 'matcha', 'strawberry', 'sea', 'caramel', 'mint', 'cocoa', 'cheese'];
export const TONE_NAME = { cheese: '起司黃', taro: '芋泥紫', matcha: '抹茶綠', strawberry: '草莓粉', sea: '海鹽藍', caramel: '焦糖橘', cocoa: '可可棕', mint: '薄荷青' };
// [原色變數, 彩度倍數, 明度增減, 色相旋轉]
const RECIPE = {
  light: { taro: ['taro', 1.2, -0.04, -4], matcha: ['matcha', 1.75, -0.04, 6], strawberry: ['strawberry', 1.2, 0.02, 0], sea: ['sea', 1.3, 0.04, 0], caramel: ['caramel', 1.2, -0.1, 0], mint: ['matcha', 1.1, -0.16, 56], cocoa: ['caramel', 0.9, -0.24, -28], cheese: ['cheese', 1, 0, 0] },
  dark: { taro: ['taro', 1.1, 0.02, -2], matcha: ['matcha', 1.4, -0.14, -6], strawberry: ['strawberry', 1.5, -0.06, 0], sea: ['sea', 1.6, -0.12, 5], caramel: ['caramel', 1.2, -0.02, 0], mint: ['matcha', 1.1, 0.02, 40], cocoa: ['caramel', 0.9, -0.24, -22], cheese: ['cheese', 1, 0.04, 0] }
};
export const BRAND = { cheese: '#ffd66b', caramel: '#e9af63', taro: '#b8a7d9', matcha: '#b4cb95', strawberry: '#eeaab0', sea: '#a3c8de' };
export const BRAND_NIGHT = { ...BRAND, matcha: '#a9c288', strawberry: '#e59aa1', sea: '#92bad2' };        // 晚上的原味（和 css/tokens.css 一致）

const unit = (v) => Math.max(0, Math.min(1, v));
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

// #rgb、#rrggbb、rgb()、rgba()、color(srgb …) → [r, g, b, a]（0–1）；看不懂就回 null
export function parse(value) {
  const s = String(value ?? '').trim(), hex = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (hex) {
    const h = hex[1].length < 5 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    if (h.length !== 6 && h.length !== 8) return null;
    return [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1));
  }
  const fn = /^(rgba?|color)\(\s*(srgb\s+)?([^)]+)\)$/i.exec(s);
  if (!fn || (/^color$/i.test(fn[1]) && !fn[2])) return null;
  const v = fn[3].split(/[\s,/]+/).filter(Boolean), scale = fn[2] ? 1 : 255;
  if (v.length < 3) return null;
  const num = (t, full) => (t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t) / full);
  const out = [num(v[0], scale), num(v[1], scale), num(v[2], scale), v[3] === undefined ? 1 : num(v[3], 1)];
  return out.every((x) => Number.isFinite(x)) ? out : null;
}

export const toHex = (c) => '#' + [0, 1, 2].map((i) => Math.round(unit(c[i]) * 255).toString(16).padStart(2, '0')).join('');
export const css = (c, alpha = 1) => (alpha >= 1 ? toHex(c) : `rgba(${[0, 1, 2].map((i) => Math.round(unit(c[i]) * 255)).join(',')},${Math.round(alpha * 1000) / 1000})`);

export function toLab([r, g, b]) {
  const R = toLin(r), G = toLin(g), B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => unit(toGam(Math.max(0, v))));
}
export const mix = (a, b, t) => { const p = toLab(a), q = toLab(b); return fromLab(p.map((v, i) => v + (q[i] - v) * t)); };
export function shift(c, chroma = 1, light = 0, turn = 0) {
  const [L, a, b] = toLab(c), t = (turn * Math.PI) / 180;
  return fromLab([L + light, (a * Math.cos(t) - b * Math.sin(t)) * chroma, (a * Math.sin(t) + b * Math.cos(t)) * chroma]);
}
export const over = (top, under, alpha = top[3] ?? 1) => [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha));
export const distance = (a, b) => { const p = toLab(a), q = toLab(b); return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const lum = (c) => 0.2126 * toLin(c[0]) + 0.7152 * toLin(c[1]) + 0.0722 * toLin(c[2]);
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const isDark = (c) => toLab(c)[0] < 0.6;

// 紅綠色覺差異的人看到的樣子（Machado 2009，最嚴重的程度；在線性 RGB 上算）
const SEEN = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]]
};
export const seenBy = (kind, c) => { const v = [toLin(c[0]), toLin(c[1]), toLin(c[2])]; return SEEN[kind].map((m) => toGam(unit(m[0] * v[0] + m[1] * v[1] + m[2] * v[2]))); };
const apart = (a, b) => distance(a, b) >= 15 && distance(seenBy('protan', a), seenBy('protan', b)) >= 8 && distance(seenBy('deutan', a), seenBy('deutan', b)) >= 8;
const clash = (list) => { for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) if (!apart(list[i], list[k])) return [i, k]; return null; };

// base：{ cheese, taro, … } 六個原色（已解析）。回傳八格的本色，順序固定
export function palette(base, dark) {
  const recipe = RECIPE[dark ? 'dark' : 'light'], plain = (name) => parse((dark ? BRAND_NIGHT : BRAND)[name]), make = (pick) => TONES.map((name) => { const [from, chroma, light, turn] = recipe[name]; return shift(pick(from), chroma, light, turn); });
  const list = make((name) => base[name] || plain(name)), brand = make(plain);
  // 能照主題就照主題。兩格太像（草莓主題的主色和草莓粉、自訂主題全部調成同一個色系），就把改過的那一格換回原味，兩格都改過就換後面的。
  // 分得出誰是誰比配色重要；最多全部換回原味，原味一定分得出來
  for (let n = 0, hit; n < list.length && (hit = clash(list)); n++) { const [i, k] = hit, j = toHex(list[k]) === toHex(brand[k]) ? i : k; list[j] = brand[j]; }
  return list;
}

// 讓顏色在底色上看得清楚：不夠就往字色靠
export function legible(c, paper, ink, need = 2.2) {
  let out = c;
  for (let t = 0.1; t <= 1 && contrast(out, paper) < need; t += 0.1) out = mix(c, ink, t);
  return out;
}
