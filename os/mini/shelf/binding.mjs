// 書封：沒有照片的書，照書名選一種館藏精裝：布面、書溝、燙字或貼一張紙標。
//   binding({ title, by, art })  → <svg>，2：3，大小由外面決定；art＝換過第幾種（0 就是照書名選）
//   dye(book)                    → 這本書的布色、燙字色、蝴蝶頁的紙；書背、書口、書後袋的底都跟著它
// 同一本書在每個人的手機上都一樣。只用平塗和細線，不用 id、濾鏡、漸層。
import { svg } from '../../social/kit.mjs';
import { contrast, dice, seedOf } from './poster.mjs';

// 布、暗處（書溝、接縫）、燙字、蝴蝶頁
const CLOTH = [
  ['#7B2E37', '#5B1F28', '#E7CB92', '#E8D8D0'],   /* lint-ok 內容美術 */
  ['#2E4D47', '#1F3732', '#DDD0A8', '#D7DFD8'],   /* lint-ok 內容美術 */
  ['#2C3C5D', '#1D2A46', '#DAC99C', '#D6DCE6'],   /* lint-ok 內容美術 */
  ['#AF4F30', '#883A21', '#F6E7CB', '#F0DDD2'],   /* lint-ok 內容美術 */
  ['#BC9038', '#946D22', '#2B2722', '#EFE5CB'],   /* lint-ok 內容美術 */
  ['#5F6A48', '#474F34', '#F1E8CC', '#E0E3D3'],   /* lint-ok 內容美術 */
  ['#45707D', '#305460', '#F2ECDA', '#D5E1E3'],   /* lint-ok 內容美術 */
  ['#5B4662', '#42314A', '#E6D3AD', '#E1D9E4'],   /* lint-ok 內容美術 */
  ['#686D73', '#4D5257', '#F3F1EA', '#DEE0E1'],   /* lint-ok 內容美術 */
  ['#CBBFA7', '#A89C83', '#6A2D2B', '#EDE7DB'],   /* lint-ok 內容美術 */
  ['#2A2B30', '#1A1B1F', '#D9BA70', '#DAD9D7'],   /* lint-ok 內容美術 */
  ['#C38B84', '#A06B66', '#FCF3E8', '#F2E3DF']    /* lint-ok 內容美術 */
];
const LABEL = '#F4ECDA', TYPE = '#2B2622';   /* lint-ok 內容美術 */
const f1 = (n) => Math.round(n * 10) / 10;
const rect = (x, y, w, h, fill, o = {}) => svg('rect', { x: f1(x), y: f1(y), width: f1(w), height: f1(h), fill, ...o });
const line = (d, stroke, w, o = 1) => svg('path', { d, stroke, 'stroke-width': w, fill: 'none', opacity: o });
const say = (t, x, y, size, fill, o = {}) => svg('text', { x: f1(x), y: f1(y), 'font-size': f1(size), fill, 'text-anchor': 'middle', 'font-weight': o.w || 700, style: o.la ? { fontVariantNumeric: 'lining-nums' } : null, 'font-family': o.la ? 'WarmthLatin, "Cormorant Garamond", Georgia, serif' : '"Songti TC", "Noto Serif TC", Georgia, serif' }, t);

/** 這本書的顏色。有照片封面的，布色跟著照片（data.dye） */
export function dye(b = {}) {
  const d = b.data || b, own = /^#[0-9a-f]{6}$/i.test(d.dye || '') ? d.dye : null, k = CLOTH[(seedOf(b.title || '書') + (+d.art || 0) * 5) % CLOTH.length];
  if (own) { const light = contrast(own, TYPE) > contrast(own, LABEL); return { cloth: own, deep: shade(own, .72), foil: light ? TYPE : LABEL, end: shade(own, 1, .82) }; }
  return { cloth: k[0], deep: k[1], foil: k[2], end: k[3] };
}
/** 調暗（k<1）或往白色靠（w） */
export function shade(c, k, w = 0) { return '#' + [1, 3, 5].map((i) => { const n = parseInt(c.slice(i, i + 2), 16) * k; return Math.round(n + (255 - n) * w).toString(16).padStart(2, '0'); }).join(''); }

// ---------- 字 ----------
const cjk = /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/, stop = /^[，。、：；！？）》」』・—\-,.!?:;)]/;
/** 書名拆成幾行：中文一個字一格，外文照詞；標點不放在行首 */
export function lines(title, per, most) {
  const out = ['']; for (const w of String(title).trim().match(/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|\s+|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+/g) || []) {
    const now = out[out.length - 1], n = wide(now + w); if (n > per && now && !stop.test(w)) { if (out.length === most) { out[most - 1] = now.trimEnd().slice(0, -1) + '…'; return out; } out.push(w.trimStart()); } else out[out.length - 1] = now + w;
  }
  return out.map((t) => t.trim()).filter(Boolean);
}
/** 每行差不多長：最後一行不要只剩一個字 */
function even(title, per, most) { const l = lines(title, per, most); if (l.length < 2 || l[l.length - 1].endsWith('…')) return l; for (let k = Math.max(1, wide(title) / l.length); k < per; k += .5) { const m = lines(title, k, most); if (m.length === l.length && !m[m.length - 1].endsWith('…')) return m; } return l; }
const wide = (t) => [...t].reduce((n, c) => n + (cjk.test(c) ? 1 : c === ' ' ? .3 : /[A-Z0-9MWmw]/.test(c) ? .62 : .5), 0);
/** 排進 w 寬、h 高的框：字放到最大 */
function fit(title, w, h, max, min = 5.2) { for (let s = max; s >= min; s -= .6) { const l = even(title, w / s, 6); if (l.length * s * 1.24 <= h && !l.some((t) => wide(t) * s > w + .5) && !l[l.length - 1].endsWith('…')) return { s, l }; } return { s: min, l: lines(title, w / min, Math.max(1, Math.floor(h / min / 1.24))) }; }
const stack = (title, w, h, max, cx, cy, fill, o) => { const { s, l } = fit(title, w, h, max, o?.min), g = s * 1.24, y0 = cy - (l.length - 1) * g / 2 + s * .36; return l.map((t, i) => say(t, cx, y0 + i * g, s, fill, { la: !cjk.test(t), ...o })); };
/** 直排：一個字一個字往下疊，不靠瀏覽器的直排 */
const upright = (title, cx, top, h, max, fill) => { const c = [...title.replace(/[\s，、：:・—\-]/g, '')], keep = c.length > 11 ? [...c.slice(0, 10), '︙'] : c, s = Math.min(max, h / keep.length / 1.12); return keep.map((t, i) => say(t, cx, top + s * (.88 + i * 1.12), s, fill)); };

// ---------- 六種排法 ----------
const FACES = [
  // 題簽：左上角一條直的紙籤，線裝書的樣子
  (t, by, c) => cjk.test(t) ? [rect(15, 10, 21, 88, LABEL), rect(16.6, 11.6, 17.8, 84.8, 'none', { stroke: TYPE, 'stroke-width': .5 }), upright(t, 25.5, 15.5, 77, 13, TYPE), by && upright(by.split(/[、,/／]/)[0].slice(0, 9), 86, 142 - Math.min(9, [...by.split(/[、,/／]/)[0]].length) * 6.6, Math.min(9, [...by.split(/[、,/／]/)[0]].length) * 6.6, 5.8, c.foil)] : FACES[1](t, by, c),
  // 紙標：上面三分之一貼一張，雙線框
  (t, by, c) => [rect(21, 22, 66, 47, LABEL), rect(23, 24, 62, 43, 'none', { stroke: c.cloth, 'stroke-width': 1.1 }), rect(24.8, 25.8, 58.4, 39.4, 'none', { stroke: c.cloth, 'stroke-width': .4 }), stack(t, 52, 34, 13, 54, 45.4, TYPE), by && stack(by, 60, 9, 6.4, 54, 133, c.foil, { w: 500, min: 4.6 })],
  // 燙金框：整面一圈雙線，書名在正中間
  (t, by, c) => [rect(16, 9, 76, 132, 'none', { stroke: c.foil, 'stroke-width': 1.1 }), rect(18.6, 11.6, 70.8, 126.8, 'none', { stroke: c.foil, 'stroke-width': .4 }), stack(t, 58, 62, 15.5, 54, 66, c.foil), line('M46 111H62', c.foil, .7), by && stack(by, 58, 14, 6.6, 54, 122, c.foil, { w: 500, min: 4.8 })],
  // 半布面：書背是布，封面糊一張印了小圖樣的紙
  (t, by, c, R) => [rect(30, 0, 70, 150, c.end), motif(R, c), rect(29.2, 0, 1, 150, c.deep, { opacity: .55 }), rect(41, 30, 48, 42, LABEL), rect(42.6, 31.6, 44.8, 38.8, 'none', { stroke: c.cloth, 'stroke-width': .7 }), stack(t, 38, 30, 11, 65, by ? 48 : 51, TYPE), by && stack(by, 40, 7, 5, 65, 66, TYPE, { w: 500, min: 4 })],
  // 大字：頭兩個字壓進布裡，下面燙小小的全名
  (t, by, c) => { const a = cjk.test(t) ? [...t.replace(/[^\p{L}\p{N}]/gu, '')].slice(0, 2) : [t.trim()[0]]; return [a.map((x, i) => say(x, 54, (a.length > 1 ? 50 : 72) + i * 48, a.length > 1 ? 46 : 74, c.deep, { la: !cjk.test(x) })), line('M20 124H88', c.foil, .6), stack(t, 66, 14, 7.6, 54, 133.5, c.foil, { min: 4.6 })]; },
  // 書腰：下半部一條紙，書名印在紙上；布上只燙一條細線
  (t, by, c) => [rect(13, 18, 78, .7, c.foil, { opacity: .8 }), rect(13, 20.6, 78, .4, c.foil, { opacity: .8 }), by && stack(by, 66, 14, 6.8, 54, 34, c.foil, { w: 500, min: 4.8 }), rect(0, 86, 100, 46, LABEL), rect(0, 88.4, 100, .6, c.cloth), rect(0, 129, 100, .6, c.cloth), stack(t, 72, 34, 15, 54, 108.6, TYPE)]
];
function motif(R, c) {
  const k = Math.floor(R() * 3), out = []; if (k === 0) for (let y = 6; y < 150; y += 11) for (let x = 36 + (y / 11 & 1) * 5.5; x < 100; x += 11) out.push(`M${f1(x)} ${y}m-1.7 0a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0`);
  if (k === 1) for (let x = 35; x < 100; x += 4.6) out.push(`M${f1(x)} 0V150`);
  if (k === 2) for (let y = 4; y < 154; y += 9) { let d = `M30 ${y}`; for (let x = 30; x < 100; x += 8.75) d += 'q2.2 -4.4 4.375 0t4.375 0'; out.push(d); }
  return svg('path', { d: out.join(''), fill: k ? 'none' : c.cloth, stroke: k ? c.cloth : 'none', 'stroke-width': k === 1 ? .55 : .8, opacity: k ? .5 : .55 });
}
// 布紋：一經一緯的細線，全部的書共用
const WEAVE = (() => { let a = '', b = ''; for (let i = 1.2; i < 150; i += 1.9) a += `M0 ${f1(i)}H100`; for (let i = 1.1; i < 100; i += 1.9) b += `M${f1(i)} 0V150`; return [a, b]; })();

export function binding(b, o = {}) {
  const d = b.data || b, t = String(b.title || '').trim() || '書名', by = String(d.by || '').trim(), sd = seedOf(t) + (+d.art || 0) * 7919, c = dye(b), R = dice(sd), face = FACES[(sd >>> 3) % FACES.length];
  return svg('svg', { class: 'books-cv', viewBox: '0 0 100 150', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', 'data-so': '', key: 'cv' + c.cloth + (sd % 1e6), style: o.size ? { width: o.size + 'px' } : {} },
    rect(0, 0, 100, 150, c.cloth), svg('path', { d: WEAVE[0], stroke: c.deep, 'stroke-width': .5, opacity: .34 }), svg('path', { d: WEAVE[1], stroke: '#FFF', 'stroke-width': .4, opacity: .07 }),   /* lint-ok 內容美術 */
    face(t, by, c, R), rect(0, 0, 5, 150, c.deep, { opacity: .32 }), rect(8.2, 0, 2.2, 150, c.deep, { opacity: .5 }), rect(10.4, 0, .7, 150, '#FFF', { opacity: .12 }));   /* lint-ok 內容美術 */
}
/** 照片封面最有代表性的顏色，書背和蝴蝶頁用 */
export async function dyeOf(src) {
  const im = new Image(); im.src = src; await im.decode(); const n = 24, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n);
  const p = g.getImageData(0, 0, n, n).data, bins = new Map(); for (let i = 0; i < p.length; i += 4) { const k = (p[i] >> 5) << 10 | (p[i + 1] >> 5) << 5 | p[i + 2] >> 5, m = Math.max(p[i], p[i + 1], p[i + 2]), s = m ? (m - Math.min(p[i], p[i + 1], p[i + 2])) / m : 0, b = bins.get(k) || [0, 0, 0, 0, 0]; b[0] += .4 + s + (m > 235 && s < .12 ? -.3 : 0); b[1] += p[i]; b[2] += p[i + 1]; b[3] += p[i + 2]; b[4]++; bins.set(k, b); }
  const b = [...bins.values()].sort((x, y) => y[0] - x[0])[0]; return '#' + [1, 2, 3].map((i) => Math.round(b[i] / b[4]).toString(16).padStart(2, '0')).join('');
}
