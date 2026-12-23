// 七個顏色名與 CSS 顏色互換：匯出成 HTML、Word 時要有實際色碼，貼上別處的彩色文字時要收斂成這七色。

// text：白底、深色底都讀得清楚的文字色　bg：淺色底　dark：深色模式的底色
export const PALETTE = {
  cheese:     { label: '起司黃', text: '#a87900', bg: '#fff0bf', dark: '#5a4a1c', textDark: '#ffd66b' },
  caramel:    { label: '焦糖橘', text: '#b8671a', bg: '#fbe3c8', dark: '#5c3d20', textDark: '#f0b877' },
  taro:       { label: '芋泥紫', text: '#6f5fb0', bg: '#e7e2f7', dark: '#403a63', textDark: '#c3baf0' },
  matcha:     { label: '抹茶綠', text: '#4f7a35', bg: '#e1efd2', dark: '#354a28', textDark: '#aed492' },
  strawberry: { label: '草莓紅', text: '#c0394f', bg: '#fbdde1', dark: '#5e2c36', textDark: '#f59aaa' },
  sea:        { label: '海鹽藍', text: '#2f709f', bg: '#d8e8f3', dark: '#274558', textDark: '#96c8ea' },
  cocoa:      { label: '可可棕', text: '#7a4f34', bg: '#ecdfd5', dark: '#4a382d', textDark: '#d5b39b' }
};
export const COLOR_NAMES = Object.keys(PALETTE);
export const isColorName = (n) => Object.prototype.hasOwnProperty.call(PALETTE, n);

const NAMED = {
  black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', orange: 'ffa500', purple: '800080',
  pink: 'ffc0cb', brown: 'a52a2a', gray: '808080', grey: '808080', silver: 'c0c0c0', maroon: '800000', navy: '000080', teal: '008080', olive: '808000',
  lime: '00ff00', aqua: '00ffff', cyan: '00ffff', fuchsia: 'ff00ff', magenta: 'ff00ff', gold: 'ffd700', tomato: 'ff6347', crimson: 'dc143c', coral: 'ff7f50',
  salmon: 'fa8072', violet: 'ee82ee', indigo: '4b0082', orchid: 'da70d6', plum: 'dda0dd', khaki: 'f0e68c', chocolate: 'd2691e', sienna: 'a0522d',
  darkred: '8b0000', darkgreen: '006400', darkblue: '00008b', darkorange: 'ff8c00', darkviolet: '9400d3', darkcyan: '008b8b', darkmagenta: '8b008b', darkyellow: '808000', darkgray: 'a9a9a9', darkgrey: 'a9a9a9',
  lightyellow: 'ffffe0', lightgreen: '90ee90', lightblue: 'add8e6', lightpink: 'ffb6c1', lightgray: 'd3d3d3', lightgrey: 'd3d3d3', skyblue: '87ceeb', deepskyblue: '00bfff',
  dodgerblue: '1e90ff', royalblue: '4169e1', steelblue: '4682b4', slateblue: '6a5acd', forestgreen: '228b22', seagreen: '2e8b57', limegreen: '32cd32', hotpink: 'ff69b4', deeppink: 'ff1493', firebrick: 'b22222', orangered: 'ff4500', turquoise: '40e0d0'
};

// CSS 顏色字串 → { r, g, b, a }（0–255、0–1）；看不懂回 null
export function parseColor(css) {
  const s = String(css ?? '').trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'inherit' || s === 'currentcolor' || s === 'auto' || s === 'initial') return null;
  let m = /^#?([0-9a-f]{3,8})$/.exec(NAMED[s] || s);
  if (m && (NAMED[s] || s[0] === '#' || m[1].length === 6)) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) { const v = (x) => Math.min(255, x.endsWith('%') ? parseFloat(x) * 2.55 : +x); return { r: v(m[1]), g: v(m[2]), b: v(m[3]), a: alpha(m[4]) }; }
  m = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(s);
  if (m) return { ...hslToRgb(+m[1] % 360, +m[2] / 100, +m[3] / 100), a: alpha(m[4]) };
  return null;
}
const alpha = (x) => (x === undefined ? 1 : x.endsWith('%') ? parseFloat(x) / 100 : +x);
function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return { r: f(0), g: f(8), b: f(4) };
}
function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

const EXACT = new Map();
for (const [name, p] of Object.entries(PALETTE)) for (const v of [p.text, p.bg, p.dark, p.textDark]) EXACT.set(v, name);

// 任何 CSS 顏色 → 七色之一；黑白灰、幾乎透明的回 null（那是一般文字，不是使用者特意上的顏色）
export function colorName(css) {
  const key = String(css ?? '').trim().toLowerCase();
  if (isColorName(key)) return key;
  if (EXACT.has(key)) return EXACT.get(key);
  const c = parseColor(key);
  if (!c || c.a < 0.12) return null;
  const hex = '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  if (EXACT.has(hex)) return EXACT.get(hex);
  const { h, s, l } = rgbToHsl(c);
  const chroma = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  // 淺色（螢光底）彩度本來就低，門檻放寬；深灰藍那種「幾乎是黑」的字色要當成一般文字
  if (chroma < (l > 0.8 ? 14 : 30) || (l <= 0.8 && s < 0.25) || l < 0.1 || l > 0.975) return null;
  if (key === 'brown') return 'cocoa';
  if (h < 16 || h >= 325) return 'strawberry';
  if (h < 44) return l < 0.42 || s < 0.42 ? 'cocoa' : 'caramel';
  if (h < 68) return 'cheese';
  if (h < 172) return 'matcha';
  if (h < 252) return 'sea';
  return 'taro';
}
