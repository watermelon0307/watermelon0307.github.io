// 年冊的版面。一頁 300 × 400，六種版型的結構都不一樣（不是換顏色）：
//   0 生活冊 雜誌欄位　1 月曆 真的月曆格　2 底片 一格一格的底片　3 信 寫給自己的信　4 借閱卡 圖書館的登記卡　5 路線 一條線走過這一年
// pages(book) → [{ key, draw() }]。只用 book 裡的東西（本人勾的），不讀別的資料。
import { h, svg, css } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
css(import.meta.url, './review.css');

export const LOOKS = ['生活冊', '月曆', '底片', '信', '借閱卡', '路線'], PW = 300, PH = 400;
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'], EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mon = (x) => +x.d.slice(5, 7) - 1, date = (x) => +x.d.slice(8), md = (x) => mon(x) + 1 + '.' + String(date(x)).padStart(2, '0');
const cut = (s, n) => { const a = [...String(s || '')]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };
const say = (x, n = 60) => cut(x.t && x.s ? x.t + (/[。！？…」』!?.~]\s*$/.test(x.t) ? '' : '。') + x.s : x.t || x.s, n).replace(/\n+/g, ' ');
const loaded = new Map();
export const picURL = (p) => (p.data ? Promise.resolve(p.data) : p.id ? mediaURL(p.id) : Promise.resolve(p.src?.()));
const im = (x, cls = '') => h('span.r-im', { class: cls }, h('img', { alt: '', draggable: 'false', ref: (el) => { const k = x.id; if (loaded.has(k)) el.src = loaded.get(k); else picURL(x.pic).then((u) => { loaded.set(k, u); el.src = u; }, () => { el.parentNode?.classList.add('no'); }); } }));
export const forget = () => loaded.clear();

/** 有意思的幾個數字：一句一句，不是數字卡片。每一個都算得出來才列 */
export function facts(b) {
  const L = b.picks, out = [], by = Array(12).fill(0); if (!L.length) return out; for (const x of L) by[mon(x)]++;
  const chars = L.reduce((n, x) => n + (x.n || 0), 0), max = Math.max(...by), top = by.indexOf(max), late = L.filter((x) => x.clock).map((x) => { const d = new Date(x.at), m = d.getHours() * 60 + d.getMinutes(); return { x, m: m < 300 ? m + 1440 : m, d }; }).filter((y) => y.m !== 1440).sort((a, c) => c.m - a.m)[0], days = [...new Set(L.map((x) => x.d))].sort(), n = (k) => L.filter((x) => x.k === k).length;
  if (max > 2) out.push(['most', CN[top] + '月', '留下最多，有 ', String(max), ' 則']);
  if (late && late.m >= 1380) out.push(['late', '', '最晚的一則，在 ' + (mon(late.x) + 1) + ' 月 ' + date(late.x) + ' 日 ', String(late.d.getHours()).padStart(2, '0') + ':' + String(late.d.getMinutes()).padStart(2, '0')]);
  if (n('work')) out.push(['work', '', '看完、玩完 ', String(n('work')), ' 部作品']);
  if (chars > 99) out.push(['chars', '', '寫了 ', chars.toLocaleString('en-US'), ' 個字']);
  if (n('step')) out.push(['step', '', '和別人一起走過 ', String(n('step')), ' 段']);
  if (n('todo')) out.push(['todo', '', '劃掉 ', String(n('todo')), ' 件待辦']);
  let gap = 0, a = null; for (let i = 1; i < days.length; i++) { const g = Math.round((Date.parse(days[i]) - Date.parse(days[i - 1])) / 864e5); if (g > gap) { gap = g; a = days[i - 1]; } } if (gap >= 21) out.push(['quiet', '', '最安靜的一段，有 ', String(gap), ' 天沒有留下什麼']);
  const pics = L.filter((x) => x.pic).length; if (pics > 2) out.push(['pics', '', '選進 ', String(pics), ' 張照片']);
  return out;
}
const picked = (b) => facts(b).filter(([k]) => !b.off?.includes(k)).slice(0, 4);
const line = (f) => h('p', { key: f[0] }, f[1] && h('b.r-cn', f[1]), h('span', f[2]), h('b', f[3]), f[4] && h('span', f[4]));

/** 一個月分成幾頁：照每種版型的欄寬算行數，放不下就換一頁，不讓字被切掉 */
const wide = (t) => [...t].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : .55), 0), rows = (x, n, max) => Math.ceil(wide(say(x, max)) / n);
const FITS = [
  (L) => { const x = L.find((y) => y.pic); if (!x) return L.reduce((n, y) => n + 34 + rows(y, 17, 88) * 23, 0) <= 262; let a = 0, b = 0; for (const y of L) { if (y === x && !say(y)) continue; const n = 32 + rows(y, 9.6, 70) * 19.6 + (y !== x && y.pic ? 80 : 0); if (!b && a + n <= 166) a += n; else b += n; } return b <= 166; },
  (L) => L.reduce((n, y) => n + 8 + Math.max(rows(y, y.pic ? 13 : 19, 88) * 18, y.pic ? 44 : 0), 0) <= 290,
  (L) => L.length <= 6,
  (L) => L.filter((y) => y.pic).length <= 2 && L.filter((y) => say(y)).reduce((n, y) => n + rows(y, 17, 112), 0) <= (L.some((y) => y.pic) ? 8 : 11),
  (L) => L.reduce((n, y) => n + 13 + Math.max(rows(y, 14, 52) * 18, y.pic ? 42 : 0), 0) <= 226,
  (L) => L.length <= 4
];
const split = (list, look) => {
  const out = [[]]; let left = list;
  if (look === 1) { const days = new Set(); left = []; let texts = 0; for (const x of list) { const ok = !(x.pic && days.has(x.d)) && !(say(x) && texts >= 4); if (ok) { out[0].push(x); if (x.pic) days.add(x.d); if (say(x)) texts++; } else left.push(x); } if (left.length) out.push([]); }   // 月曆：第一頁一天一張照片、四行字，其他的排到下一頁
  for (const x of left) { const last = out.at(-1); if (last.length && !FITS[look]([...last, x])) out.push([x]); else last.push(x); } return out;
};
/** 路線封面的十二站：沿著曲線等距離取點 */
const PATH = [[40, 380], [10, 330, 90, 320, 130, 290], [170, 260, 250, 290, 262, 240], [274, 190, 150, 200, 110, 180], [70, 160, 20, 150, 60, 100], [100, 50, 190, 120, 230, 80], [270, 40, 250, 20, 190, -10]];
const STOPS = (() => { const pts = []; let p = PATH[0]; for (const c of PATH.slice(1)) { for (let k = 0; k < 40; k++) { const t = k / 40, u = 1 - t, f = (a, b, d, e) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * e; pts.push([f(p[0], c[0], c[2], c[4]), f(p[1], c[1], c[3], c[5])]); } p = [c[4], c[5]]; } const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const all = len.at(-1) * .93; return Array.from({ length: 12 }, (_, i) => pts[len.findIndex((n) => n >= all * i / 11)]); })();

// ---------- 每種版型：封面、數字、月份、最後 ----------
const film = (kids, no) => h('div.r-strip', h('i.r-perf'), h('div.r-frames', kids), h('i.r-perf'), h('small', no));
const wave = 'M-10 40 C60 10 90 90 150 60 S230 20 310 70';
const route = (id, d, vb) => svg('svg', { class: 'r-rt', viewBox: vb, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('defs', svg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 }, ...[['0', '#9BD3E6'], ['.35', '#C9B8F2'], ['.65', '#F3C6CF'], ['1', '#F1E3B4']].map(([o, c]) => svg('stop', { offset: o, 'stop-color': c })))), svg('path', { d, fill: 'none', stroke: 'url(#' + id + ')', 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke' }));
let rid = 0;
/** 月曆格 */
const grid = (y, m, mark, cell) => { const lead = new Date(y, m, 1).getDay(), n = new Date(y, m + 1, 0).getDate(); return [...Array.from({ length: lead }, () => h('i')), ...Array.from({ length: n }, (_, i) => cell(i + 1, mark.get(i + 1)))]; };
const marks = (L) => { const m = new Map(); for (const x of L) { const d = date(x); if (!m.has(d) || !m.get(d).pic && x.pic) m.set(d, x); } return m; };

const COVER = [
  (b, x) => [x ? im(x, 'r-big') : h('div.r-big.r-none', h('em', String(b.year).slice(2))), h('div.r-ti', h('i', String(b.year)), h('b', b.title), h('small', b.by))],
  (b) => [h('header', h('b', b.title), h('i', String(b.year))), h('div.r-yr', CN.map((c, m) => { const M = marks(b.picks.filter((x) => mon(x) === m)); return h('div', h('small', String(m + 1)), h('div', grid(b.year, m, M, (d, hit) => h('i', { class: hit ? 'r-on' : 'r-d' })))); })), h('small.r-by', b.by)],
  (b, x) => [film([x ? h('div.r-fr', im(x)) : h('div.r-fr.r-t', h('p', b.title))], String(b.year) + ' ▸ 1'), h('div.r-ti', h('b', b.title), h('small', b.by)), film(b.picks.filter((y) => y.pic && y !== x).slice(0, 3).map((y) => h('div.r-fr', im(y))).concat(Array.from({ length: 3 }, () => h('div.r-fr.r-e'))).slice(0, 3), String(b.year) + ' ▸ 2')],
  (b, x) => [h('div.r-env', h('span.r-stamp', x ? im(x) : h('em', String(b.year).slice(2))), svg('svg', { class: 'r-post', viewBox: '0 0 90 60', 'aria-hidden': 'true' }, svg('circle', { cx: 26, cy: 30, r: 21 }), svg('circle', { cx: 26, cy: 30, r: 14 }), svg('path', { d: 'M48 20 q5 -4 10 0 t10 0 t10 0 M48 30 q5 -4 10 0 t10 0 t10 0 M48 40 q5 -4 10 0 t10 0 t10 0' })), h('i.r-pm', String(b.year)), h('div.r-to', h('small', '給'), h('b', b.by || '自己'), h('p', b.title)))],
  (b) => [h('div.r-pocket', h('div.r-cd', h('small', '登記卡'), h('b', b.title), h('div', h('span', '年份'), h('em', String(b.year))), h('div', h('span', '登記人'), h('em', b.by)), h('div', h('span', '收錄'), h('em', b.picks.length + ' 則'))), h('div.r-pk', h('i', String(b.year)), h('span', '請愛惜')))],
  (b) => { const on = new Set(b.picks.map(mon)); return [route('mr' + ++rid, 'M' + PATH.map((p, i) => (i ? 'C' : '') + p.join(' ')).join(' '), '0 0 300 400'), STOPS.map(([x, y], i) => h('span.r-st', { class: on.has(i) && 'r-on', style: { left: x / 3 + '%', top: y / 4 + '%' } }, h('i'), h('small', String(i + 1)))), h('div.r-ti', h('i', String(b.year)), h('b', b.title), h('small', b.by))]; }
];
const NUMS = (b, look) => { const F = picked(b); return [h('header', ['這一年', '一整年', '印樣', '先說幾件事', '年度統計', '里程'][look]), h('div.r-fs', F.length ? F.map(line) : h('p', h('span', '選了 '), h('b', String(b.picks.length)), h('span', ' 則'))), look === 5 && route('mr' + ++rid, wave, '0 0 300 100')]; };
const MONTH = [
  (b, m, L) => { const x = L.find((y) => y.pic), rest = L.filter((y) => y !== x || say(y)); return [h('div.r-no', h('i', String(m + 1)), h('span', CN[m] + '月')), x && im(x, rest.length ? 'r-hero' : 'r-hero r-tall'), rest.length > 0 && h('div.r-cols', { class: !x && (rest.length < 3 && rest.every((y) => say(y).length < 40) ? 'r-wide r-few' : 'r-wide') }, rest.map((y) => h('p', { key: y.id }, y !== x && y.pic && im(y), h('small', md(y)), say(y, x ? 70 : 88))))]; },
  (b, m, L, all, nth) => [h('header', h('b', String(m + 1)), h('span', EN[m])), ...(nth ? [h('div.r-more', L.map((y) => h('p', { key: y.id }, h('small', String(date(y))), y.pic && im(y), h('span', say(y, 88)))))] : [h('div.r-wk', [...'日一二三四五六'].map((c) => h('small', c))), h('div.r-cal', grid(b.year, m, marks(all), (d, hit) => h('span', { class: [hit && 'r-on', hit?.pic && 'r-pic'] }, hit?.pic && im(hit), h('em', String(d))))), h('div.r-li', L.filter((x) => say(x)).slice(0, 4).map((y) => h('p', { key: y.id }, h('small', String(date(y))), h('span', say(y, 40)))))])],
  (b, m, L) => { const n = L.length, per = n < 3 ? [1, 1] : n === 3 ? [1, 2] : [2, 2, 2], out = []; let i = 0; for (const k of per) if (i < n) { out.push(L.slice(i, i + k)); i += k; } return [h('header', h('b', CN[m] + '月'), h('small', String(b.year))), h('div.r-sheet', { class: 'r-n' + out.length }, out.map((r, i) => film(r.map((y) => h('div.r-fr', { class: !y.pic && 'r-t' }, y.pic ? im(y) : h('p', say(y, out.length > 2 ? 40 : 62)), y.pic && say(y) && h('span.r-q', say(y, r.length < 2 ? 24 : 12)))).concat(n > 3 && r.length < 2 ? [h('div.r-fr.r-e')] : []), String(m + 1) + (i ? String.fromCharCode(64 + i) : '') + ' ▸ ' + md(r[0]))))]; },
  (b, m, L) => { const P = L.filter((y) => y.pic); return [h('div.r-dt', CN[m] + '月'), P.map((x, i) => h('div.r-stick', { key: 'p' + x.id, class: [P.length > 1 && 'r-two', i && 'r-b'] }, im(x))), h('div.r-tx', { class: P.length && 'r-low' }, L.filter((y) => say(y)).map((y) => h('p', { key: y.id }, h('b', date(y) + ' 日，'), say(y, 104).replace(/([^。！？…」])$/, '$1。'))))]; },
  (b, m, L) => [h('header', h('b', CN[m] + '月'), h('small', 'No. ' + b.year + String(m + 1).padStart(2, '0'))), h('div.r-tb', h('table', h('thead', h('tr', h('th', '日期'), h('th', '內容'), h('th', '類別'))), h('tbody', L.map((y) => h('tr', { key: y.id }, h('td', md(y)), h('td', y.pic ? h('div.r-w', im(y), h('span', say(y, 40))) : say(y, 52)), h('td', { moment: '動態', diary: '日記', photo: '照片', step: '足跡', work: '作品', todo: '待辦' }[y.k]))))), h('i.r-bl')), h('i.r-sl', { style: { '--r': (m * 37 % 17) - 8 + 'deg' } }, CN[m] + '月', h('span', String(b.year)))],
  (b, m, L) => { const n = L.length, gap = 300 / n, X = (i) => (i % 2 ? 200 : 100), Y = (i) => 82 + gap * (i + .5); let d = 'M150 -10 L150 40'; L.forEach((_, i) => { const px = i ? X(i - 1) : 150, py = i ? Y(i - 1) : 40; d += ` C${px} ${py + gap * .5} ${X(i)} ${Y(i) - gap * .5} ${X(i)} ${Y(i)}`; }); d += ` C${X(n - 1)} ${Y(n - 1) + 40} 150 370 150 420`; return [route('mr' + ++rid, d, '0 0 300 400'), h('header', h('b', CN[m] + '月')), L.map((y, i) => h('div.r-sp', { key: y.id, class: i % 2 ? 'r-r' : 'r-l', style: { top: Y(i) / 4 + '%', left: X(i) / 3 + '%' } }, y.pic ? im(y, 'r-dot') : h('i'), h('p', h('small', md(y)), say(y, n > 3 ? 22 : n > 2 ? (y.pic ? 40 : 32) : 60))))]; }
];
const END = (b, look) => [look === 5 && route('mr' + ++rid, 'M150 -10 C150 120 60 140 90 220 S150 300 150 420', '0 0 300 400'), look === 3 && h('i.r-seal', String(b.year).slice(2)), h('div.r-en', h('p', b.end || '明年見。'), h('small', b.by), h('i', String(b.year)))];

export function pages(b) {
  const look = b.look || 0, wrap = (key, kind, kids) => ({ key, kind, draw: () => h('div.mr-pg', { class: ['k' + look, 'r-' + kind], 'data-no-hans': '' }, kids()) }), star = b.picks.find((x) => x.id === b.star && x.pic) || b.picks.find((x) => x.pic && (x.pic.w || 1) >= (x.pic.h || 1)) || b.picks.find((x) => x.pic);
  const out = [wrap('cover', 'cover', () => COVER[look](b, star))]; if (b.say) out.push(wrap('say', 'say', () => h('div.r-en', h('p', b.say)))); out.push(wrap('nums', 'nums', () => NUMS(b, look)));
  for (let m = 0; m < 12; m++) { const all = b.picks.filter((x) => mon(x) === m); if (all.length) split(all, look).forEach((L, i) => out.push(wrap('m' + m + '-' + i, 'mon', () => MONTH[look](b, m, L, all, i)))); }
  out.push(wrap('end', 'end', () => END(b, look))); return out;
}
