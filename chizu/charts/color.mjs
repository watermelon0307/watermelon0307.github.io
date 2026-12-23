// 圖表用色：八格類別色盤、深淺梯度、疊色與對比計算。純函式。
//
// 色盤是算出來的，不是看順眼挑的：依序相鄰、頭尾相接、任意連續三格，在一般視覺與紅綠色覺差異下都分得開，
// 所以主題可以從任何一格開始輪（見 rotate），散布圖前三組也安全。改任何一個色碼都要重跑 tools/chizu-test/charts.test.mjs 的色盤檢查。
// 十二套主題的底色都驗過：只有淺色底的起司黃低於 3:1（2.1–2.2:1，再深就不是起司了），所以每張圖都有圖例或標籤，外加表格檢視。

export const SLOTS = ['cheese', 'taro', 'matcha', 'strawberry', 'sea', 'caramel', 'mint', 'cocoa'];
export const PALETTE = {
  light: ['#e4a30f', '#8c76c6', '#759238', '#e66389', '#2379b9', '#ca6f00', '#0aa290', '#8e472b'],
  dark: ['#c69515', '#9c88d8', '#688636', '#d35f88', '#3d88cb', '#e68010', '#3bb1a1', '#b3646a']
};
export const SLOT_NAME = { cheese: '起司黃', taro: '芋泥紫', matcha: '抹茶綠', strawberry: '草莓粉', sea: '海鹽藍', caramel: '焦糖橘', mint: '薄荷青', cocoa: '可可棕' };
// 「其他」和當背景的線：看得出是灰的，不搶任何一格的身分
export const MUTE = { light: '#b3a899', dark: '#7d7266' };

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const unit = (x) => Math.max(0, Math.min(1, x));

// #rgb、#rrggbb、rgb()、rgba() → [r, g, b, a]（0–1）；其他寫法回傳 null，由瀏覽器端換算
export function parseColor(s) {
  const v = String(s || '').trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(v);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = [0, 2, 4, 6].map((i) => (i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1));
    return n;
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/i.exec(v);
  return m ? [m[1] / 255, m[2] / 255, m[3] / 255, m[4] === undefined ? 1 : m[4] / (m[5] ? 100 : 1)] : null;
}
export const toHex = (c) => '#' + c.slice(0, 3).map((x) => Math.round(unit(x) * 255).toString(16).padStart(2, '0')).join('');

export function toLab([r, g, b]) {
  const [R, G, B] = [toLin(r), toLin(g), toLin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function labToLin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
export function toLch(c) { const [L, a, b] = toLab(c); return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]; }
// 超出螢幕色域時只降彩度，不動明度與色相，不然梯度會變色
export function fromLch(L, C, H) {
  const h = (H * Math.PI) / 180;
  for (let c = C; ; c -= 0.004) {
    const lin = labToLin([L, Math.max(0, c) * Math.cos(h), Math.max(0, c) * Math.sin(h)]);
    if (c <= 0 || lin.every((x) => x >= -0.001 && x <= 1.001)) return lin.map((x) => toSrgb(unit(x)));
  }
}

const lum = (c) => 0.2126 * toLin(c[0]) + 0.7152 * toLin(c[1]) + 0.0722 * toLin(c[2]);
export function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
export const over = (top, under, alpha = top[3] ?? 1) => [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha));
export const mix = (a, b, t) => { const p = toLab(a), q = toLab(b); return labToLin(p.map((v, i) => v + (q[i] - v) * t)).map((x) => toSrgb(unit(x))); };

const COCOA = '#302c28', CREAM = '#fffaf0';
// 壓在色塊上的字：深字有 4.5:1 就用深字；中間色調深字會糊在一起，改用淺字（那時淺字的 APCA 都有 58 以上）
export const inkOn = (bg) => (lum(bg) >= 0.305 ? COCOA : CREAM);
export const isDark = (surface) => toLch(surface)[0] < 0.6;

// 使用者自己挑的粉彩色拿來畫細線會看不見：同一個色相加深（深色底則提亮）到看得清楚為止
export function readable(c, surface, need = 2.2) {
  if (contrast(c, surface) >= need) return toHex(c);
  const [L, C, H] = toLch(c), dir = isDark(surface) ? 1 : -1;
  let out = c;
  for (let i = 1; i <= 40 && contrast(out, surface) < need; i++) out = fromLch(unit(L + dir * i * 0.02), C < 0.02 ? C : Math.max(C, Math.min(0.13, C + i * 0.006)), H);
  return toHex(out);
}

// 主題色最接近哪一格就從那格開始輪；順序不變，所以安全性不變。灰階主題維持從起司黃開始。
// 一律拿淺色那組來比，同一個主題的白天和晚上才會是同一個色系；可可棕是配角，不當起點
export function startSlot(accent) {
  if (!accent) return 0;
  const [, C, H] = toLch(accent);
  if (C < 0.035) return 0;
  const gap = (hex) => { const d = Math.abs(toLch(parseColor(hex))[2] - H); return Math.min(d, 360 - d); };
  return PALETTE.light.slice(0, 7).map((hex, i) => [gap(hex), i]).sort((a, b) => a[0] - b[0])[0][1];
}
export const rotate = (tone, start = 0) => PALETTE[tone].map((_, i) => PALETTE[tone][(i + start) % 8]);

const at = (stops, t) => { const x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)); return stops[i] + (stops[i + 1] - stops[i]) * (x - i); };

// 熱力梯度：黃色系像起司越烤越深（奶油 → 金黃 → 焦糖 → 焦褐），其他主題維持單一色相。深色底反過來，越多越亮
export function heatRamp(color, tone, n = 5) {
  const [, C, H] = toLch(parseColor(color)), warm = H > 55 && H < 110;
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 1 : i / (n - 1);
    if (tone === 'dark') return toHex(fromLch(at([0.37, 0.48, 0.6, 0.73, 0.87], t), C * at([0.42, 0.68, 0.92, 1, 0.95], t), warm ? at([62, 68, 76, 83, 89], t) : H));
    return toHex(fromLch(at([0.935, 0.865, 0.775, 0.655, 0.51], t), C * at([0.42, 0.78, 1.02, 0.98, 0.78], t), warm ? at([93, 88, 80, 66, 52], t) : H));
  });
}

// 有順序的類別（漏斗階段、大小級距）：同色系一階一階變，每階至少差 0.06 的明度，最淺（深色底是最暗）那格也有 2:1
export function orderedRamp(color, tone, n) {
  const [, C, H] = toLch(parseColor(color)), warm = H > 55 && H < 110, dark = tone === 'dark', span = Math.max(dark ? 0.3 : 0.317, (n - 1) * 0.0628), start = dark ? 0.52 + span : 0.757;
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.4 : i / (n - 1);
    return toHex(fromLch(start - span * t, C * at(dark ? [0.95, 0.95, 0.78] : [1, 0.95, 0.72], t), warm ? at(dark ? [88, 74, 58] : [80, 64, 48], t) : H));
  });
}
