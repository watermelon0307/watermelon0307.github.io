// 版型共用的零件：名字、一格內容、照片、日期章、條碼。每個零件都帶 data-part，編輯時點卡片上哪裡就改哪裡。
import { h, svg } from '../../social/kit.mjs';
import { barText, daysText, hoursText, linkText, spaced } from './words.mjs';

const own = { 'data-no-hans': '' };   // 使用者寫的字，切換簡體時不要動
/** 名字：放到能放的最大。fit＝[最大, 最小, 最多幾行]；直書量的是高度 */
export const title = (k, cls, fit) => h('div', { class: cls, 'data-part': 'title', 'data-big': fit.join(), ...own }, k.name);
export const tallTitle = (k, cls, fit) => h('div.pc-tall', { class: cls, 'data-part': 'title', 'data-big': fit.join(), 'aria-label': k.name, ...own }, tate(k.name));
export const alt = (k, cls, fit) => k.alt && h('div', { class: cls, 'data-part': 'alt', 'data-big': fit?.join(), ...own }, k.alt);
export const line = (k, cls, wrap) => k.line && h('div', { class: cls, 'data-part': 'line', ...own }, wrap ? wrap(k.line) : k.line);
/** 放得很大的那一個字：名字裡第一個真的字，跳過表情和符號 */
export const big = (t) => /[\p{L}\p{N}]/u.exec(t)?.[0] || [...t][0];
/** 照片（彩色）。裁切只用 CSS，格子多大都是同一個焦點 */
export const photo = (k, cls, ...over) => k.photo && h('div.pc-ph', { class: cls, 'data-part': 'photo' }, h('img', { 'data-ph': '', alt: '' }), over);
/** 照片（印成一種墨）：o 見 print.mjs，dark／light 給這個版型的顏色變數 */
export const inked = (k, cls, o, ...over) => k.photo && h('div.pc-ph', { class: cls, 'data-part': 'photo' }, h('canvas', { 'data-print': JSON.stringify(o), 'aria-hidden': 'true' }), over);

/** 好幾個詞：一個詞不拆成兩行，頓號跟著前一個詞走 */
export const words = (list, sep = '、') => list.map((t, i) => h('span.pc-w', t, i < list.length - 1 ? sep : null));
/** 進度的細條 */
export const meter = (v, cls) => (v.of ? h('i.pc-meter', { class: cls, 'aria-hidden': 'true' }, h('i', { style: { width: Math.min(100, Math.max(2, v.n / v.of * 100)) + '%' } })) : null);
/** 對照表：左邊項目、右邊數字，中間點線 */
export const table = (rows, cls) => h('div.pc-rows', { class: cls }, rows.map(([a, b]) => h('div', h('span', a), b && [h('i'), h('span', b)])));
/** 一個欄位的內容。每種版型大多直接用這個，需要別的寫法再自己來 */
export function value(f, o = {}) {
  if (f.k === 'tags' || f.k === 'like' || f.k === 'nope') return words(f.v, o.sep);
  if (f.k === 'bar') return [h('span.pc-bt', f.v.t), ' ', h('span.pc-num', barText(f.v)), o.meter === false ? null : meter(f.v)];
  if (f.k === 'when') return [h('span.pc-w', daysText(f.v.d)), ' ', h('span.pc-w.pc-num', hoursText(f.v.a, f.v.b))];
  if (f.k === 'link') return h('span.pc-link', { 'data-link': f.v.u }, linkText(f.v));
  if (f.k === 'rows') return table(f.v);
  return f.v;
}
/** 小標＋內容 */
export const field = (f, cls, o) => h('div.pc-f', { class: [cls, 'k-' + f.k], 'data-part': 'f:' + f.i }, h('div.pc-l', own, f.l), h('div.pc-v', own, value(f, o)));
/** 短的欄位可以並排：最多 n 個字寬 */
export const brief = (f, n = 9) => (f.k === 'text' || f.k === 'link') && [...String(f.k === 'link' ? linkText(f.v) : f.v)].reduce((s, c) => s + (c > '\u2e80' ? 1 : .55), 0) <= n;

/** 短的欄位併成一排：w(f) 是 1–3 份寬，一排最多三份，順序不變 */
export function pack(fields, w) { const rows = []; let left = 0; for (const f of fields) { const n = w(f); if (n > left) { rows.push([]); left = 3; } rows.at(-1).push(f); left -= n; } return rows; }

/** 圓的日期章：上面用途、中間日期、下面餘溫。日期是這張卡片真的建立的那一天 */
export function stamp(k, size, turn = -9) {
  const t = (y, text, s, o) => svg('text', { x: 50, y, 'text-anchor': 'middle', 'font-size': s, fill: 'currentColor', ...o }, text);
  return h('span.pc-stamp', { style: { width: size + 'px', height: size + 'px', transform: 'rotate(' + turn + 'deg)' }, 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 100 100', width: size, height: size, 'data-so': '' },
    svg('circle', { cx: 50, cy: 50, r: 47.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }), svg('path', { d: 'M6 37H94M6 63H94', stroke: 'currentColor', 'stroke-width': 1.8 }),
    t(28, k.word, 19, { 'font-weight': 700, 'letter-spacing': 2 }), t(56, k.y.slice(2) + '.' + k.m + '.' + k.d, 18, { 'font-family': 'WarmthSans, Futura, sans-serif', 'font-weight': 500 }), t(82, '餘溫', 14, { 'letter-spacing': 3 })));
}

// Code 128：票根上的條碼是真的，內容就是分享碼（掃出來跟卡片下面印的一樣）
const C128 = '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232';
export function bars(text, cls) {
  const codes = [104, ...[...text].map((c) => c.charCodeAt(0) - 32)], sum = codes.reduce((s, c, i) => s + c * (i || 1), 0) % 103; let x = 0, d = '';
  for (const c of [...codes, sum]) [...C128.slice(c * 6, c * 6 + 6)].forEach((w, i) => { if (i % 2 === 0) d += 'M' + x + ' 0h' + w + 'v10h-' + w + 'z'; x += +w; });
  for (const [i, w] of [...'2331112'].entries()) { if (i % 2 === 0) d += 'M' + x + ' 0h' + w + 'v10h-' + w + 'z'; x += +w; }
  return svg('svg.pc-bars', { class: cls, 'data-so': '', viewBox: '0 0 ' + x + ' 10', preserveAspectRatio: 'none', 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': '分享碼 ' + spaced(text) }, svg('path', { d, fill: 'currentColor' }));
}
/** 印章：名字最多四個字，兩個字以上分兩行 */
export const sealText = (name) => { const s = [...name.replace(/[\s\p{P}\p{S}\p{M}\p{C}]/gu, '')].filter((c) => c > '\u2e80'); return s.length ? s.slice(0, 4) : [big(name)]; };
const CN = '〇一二三四五六七八九', digits = (v) => [...String(v)].map((c) => CN[+c]).join('');
/** 十八、二十八、一二〇：直書裡的數字 */
export const cnNum = (v) => { const t = Math.floor(v / 10), o = v % 10; return v > 99 || v < 0 ? digits(v) : v < 10 ? CN[v] : (t > 1 ? CN[t] : '') + '十' + (o ? CN[o] : ''); };
/** 二〇二六年十二月二十三日 */
export const cnDate = (k) => digits(k.y) + '年' + cnNum(+k.m) + '月' + cnNum(+k.d) + '日';

// 直書：每個漢字自己佔一格，不靠字型的直排資料（有的字型沒有，字會疊在一起）；英文轉九十度，一兩位的數字橫著放一格
const TALL = { '「': '﹁', '」': '﹂', '『': '﹃', '』': '﹄', '（': '︵', '）': '︶', '(': '︵', ')': '︶', '《': '︽', '》': '︾', '〈': '︿', '〉': '﹀', '【': '︻', '】': '︼', '…': '︙', '—': '︱' }, STICK = /[、。，．：；！？‧・﹂﹄︶︾﹀︼]/;
const wide = (c) => c > '\u2e80' || TALL[c] || STICK.test(c);
export function tate(text) {
  const out = []; let run = '';
  const flush = () => { if (!run) return; const t = run.trim(); run = ''; if (t) out.push(/^\d{1,2}$/.test(t) ? h('i.pc-c', t) : h('i.pc-r', t)); };
  for (const c of String(text)) { if (!wide(c)) { run += c; continue; } flush(); const g = TALL[c] || c, cell = h('i.pc-c', g), last = out.at(-1); if (STICK.test(g) && last) { if (last.classList.contains('pc-g')) last.append(cell); else out[out.length - 1] = h('i.pc-g', last, cell); } else out.push(cell); }
  flush(); return out;
}
export const roman = (n) => { let out = ''; for (const [v, s] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { out += s; n -= v; } return out; };
