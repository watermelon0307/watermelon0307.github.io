// 興趣檔案每一節怎麼排：紙的顏色、句子、圖。只收數字（warmth_link_archive 的 stats），不連網路。
// 小標直排在右邊，內文橫排在左邊：和封面那一行直排的書名是同一套。
import { h } from '../../social/kit.mjs';
import { kindName, verb, stars, num, unitName, dayText, stateName } from './base.mjs';
import { cover, pens, hash } from './cover.mjs';
import { starRow } from './bits.mjs';
const { mix, contrast } = pens;

/** 紙、墨、點色 */
export const PAPERS = [['米紙', '#F3EFE4', '#26231F', '#B1452C'], ['雪銅', '#F7F8F9', '#1D2734', '#2C5E8E'], ['墨', '#1A1B1F', '#ECE6D9', '#DDA64B'], ['松', '#20382F', '#EFE8D4', '#E3AC74'], ['藕', '#EBDCD8', '#38232A', '#8C2D4C'], ['靛', '#1E2B4C', '#F0E9DB', '#EA9368']];   // lint-ok 內容美術
/** 次要的字和線從紙和墨調出來；次要的字一定還看得清楚 */
export function inks(i) { const [, bg, ink, acc] = PAPERS[i % PAPERS.length]; let k = 0.42; while (k > 0.1 && contrast(mix(ink, bg, k), bg) < 4.9) k -= 0.03; return { '--p': bg, '--i': ink, '--a': acc, '--i2': mix(ink, bg, k), '--l': mix(ink, bg, 0.82), '--l2': mix(ink, bg, 0.62) }; }
export const PARTS = [['sums', '幾部'], ['years', '每一年'], ['kinds', '種類'], ['people', '作者'], ['tags', '標籤'], ['stars', '幾顆星'], ['most', '之最'], ['best', '滿分'], ['left', '沒看完']];

/** 直排自己排，一個字一格：有些字型沒有直排的間距，交給 writing-mode 會疊在一起。三個字母以上的英文整段轉橫；per＝一行最多幾格，放不下就平均分行 */
export function tall(text, per = 99) {
  const cells = (String(text).trim().match(/[!-~\u00c0-\u024f]+|\s+|[^]/gu) || []).map((t) => (/^\s/.test(t) ? { t: '', n: 0.4, c: 'gap' } : /^[!-~\u00c0-\u024f]/.test(t) ? (t.length > 2 ? { t, n: t.length * 0.56, c: 'turn' } : { t, n: 1 }) : { t, n: 1, c: /[\p{P}ー～]/u.test(t) ? 'mark' : null }));
  const all = cells.reduce((n, c) => n + c.n, 0), room = all / Math.max(1, Math.ceil(all / per)) + 0.5, cols = [[]]; let n = 0; for (const c of cells) { if (n && n + c.n > room) { cols.push([]); n = 0; } cols[cols.length - 1].push(c); n += c.n; }
  return { cols: cols.length, cells: Math.max(...cols.map((l) => l.reduce((x, c) => x + c.n, 0))), node: h('span.dl-tall', { 'aria-hidden': 'true' }, cols.map((l, i) => h('span', { key: i }, l.map((c, j) => h('i', { key: j, class: c.c }, c.t))))) };
}

const n1 = (x) => Math.round(+x || 0).toLocaleString('en-US'), big = (x) => h('b', n1(x)), whole = (...kids) => h('span', kids);   // whole：這一段不要從中間斷行
const HEAD = { sums: '一共', years: '一年一年', kinds: '哪一種坑', people: '常遇見的人', tags: '寫過的標籤', stars: '給了幾顆星', most: '之最', best: '滿分', left: '停在半路' };
const part = (key, ...kids) => h('section.dl-pg', { key, data: { part: key } }, h('h2', { 'aria-label': HEAD[key] }, tall(HEAD[key]).node), h('div', kids));
const shareText = (a, b) => { const r = a / b; return r > 0.9 ? '幾乎都是' : r > 0.62 ? '三分之二是' : r > 0.44 ? '一半是' : r > 0.29 ? '三分之一是' : r > 0.21 ? '四分之一是' : '最多的是'; };
const UNIT = [['ep', '集'], ['ch', '話'], ['vol', '卷'], ['sec', '章'], ['page', '頁'], ['hour', '小時']];

export const DRAW = {
  sums(s) {
    const c = s.states || {}, rest = (c.hold || 0) + (c.drop || 0), line = [c.done && ['看完 ', big(c.done), ' 部'], c.doing && ['正在看 ', big(c.doing), ' 部'], rest && ['停下來 ', big(rest), ' 部'], c.want && ['還想看 ', big(c.want), ' 部']].filter(Boolean), sum = UNIT.filter(([u]) => s.amount?.[u] >= 1).map(([u, t]) => [big(s.amount[u]), ' ' + t]);
    const end = (list, i, mid) => (i === list.length - 1 ? '。' : mid);
    return part('sums', h('p.dl-pg-t', line.map((x, i) => whole(x, end(line, i, '，')))), sum.length ? h('p.dl-pg-t', whole('加起來是'), sum.map((x, i) => [i ? h('wbr') : ' ', whole(i && i === sum.length - 1 ? '和 ' : null, x, end(sum, i, i === sum.length - 2 ? '' : '、'))])) : null);
  },
  years(s) {
    const all = s.years || []; if (all.length < 2) return null; const rows = [], last = all.slice(-12), early = all.slice(0, -12).reduce((n, x) => n + x.n, 0), top = Math.max(...last.map((x) => x.n), 1), peak = last.find((x) => x.n === top); let was = 0;
    if (early) rows.push(h('li.gap', { key: 'e' }, '更早 ' + early + ' 部'));
    for (const x of last) { if (was && x.y - was > 1) { if (x.y - was < 4) for (let y = was + 1; y < x.y; y++) rows.push(h('li', { key: y }, h('b', y), h('span'), h('em', '0'))); else rows.push(h('li.gap', { key: 'g' + x.y }, was + 1 + ' 到 ' + (x.y - 1) + ' 沒有紀錄')); } was = x.y;
      rows.push(h('li', { key: x.y, class: x === peak && 'on' }, h('b', x.y), h('span', { style: { '--n': Math.max(18, top), '--g': top > 60 ? '0px' : top > 30 ? '1px' : '2px' } }, Array.from({ length: x.n }, (_, i) => h('i', { key: i, style: { '--h': 0.7 + (hash(x.y + 'a' + i) % 31) / 100 } }))), h('em', x.n))); }
    return part('years', h('p.dl-pg-s', peak.y + ' 年最多，看完 ' + top + ' 部。'), h('ol.dl-pg-y', { role: 'list' }, rows), h('p.dl-pg-n', '一條書背是一部'));
  },
  kinds(s) {
    const k = s.kinds || []; if (!k.length) return null; const top = k[0].n, all = k.reduce((n, x) => n + x.n, 0); return part('kinds', k.length > 1 && h('p.dl-pg-s', shareText(top, all) + kindName(k[0].k) + '。'), h('p.dl-pg-k', k.map((x) => h('span', { key: x.k, style: { fontSize: Math.round(17 + 31 * (x.n / top) ** 0.75) + 'px' } }, kindName(x.k), h('sup', x.n)))));
  },
  people(s) {
    const c = (s.creators || []).filter((x) => x.n > 1).slice(0, 6); if (c.length < 2) return null; return part('people', h('ol.dl-pg-x', { role: 'list' }, c.map((x) => h('li', { key: x.t }, h('p', h('b', { 'data-no-hans': '' }, x.t), h('i'), h('em', x.n)), h('small', { 'data-no-hans': '' }, x.works.join('、') + (x.n > x.works.length ? '…' : ''))))));
  },
  tags(s) {
    const t = (s.tags || []).slice(0, 14); if (t.length < 3) return null; const top = t[0].n; return part('tags', h('p.dl-pg-g', t.map((x) => h('span', { key: x.t, class: x.n > top * 0.66 ? 'l' : x.n > top * 0.33 && x.n > 1 ? 'm' : null }, x.t, h('sup', x.n)))));
  },
  stars(s) {
    if (!(s.rated > 2)) return null; const top = Math.max(...s.stars, 1), at = s.stars.lastIndexOf(top), five = s.stars[9]; return part('stars', h('p.dl-pg-s', '評過 ' + s.rated + ' 部，平均 ' + num(s.mean) + ' 顆，最常給 ' + stars(at + 1) + (five && at !== 9 ? '，滿分的有 ' + five + ' 部。' : '。')),
      h('div.dl-pg-h', { role: 'img', 'aria-label': s.stars.map((n, i) => (n ? stars(i + 1) + ' 顆星 ' + n + ' 部' : null)).filter(Boolean).join('，') }, s.stars.map((n, i) => h('span', { key: i, class: i === at && 'on' }, n ? h('em', n) : null, h('i', { style: { '--h': n / top } }), h('small', i % 2 ? (i + 1) / 2 : '')))));
  },
  most(s) {
    const a = s.again?.[0], list = [s.long && ['最長', s.long, num(s.long.progress) + ' ' + unitName(s.long)], a && ['重' + verb(a.kind) + '最多次', a, num(a.again) + ' 次'], s.first && ['第一部', s.first, dayText((s.first.started || s.first.finished || '').slice(0, 7), { full: true })], s.oldest && s.oldest.year < new Date().getFullYear() - 14 && ['最老的', s.oldest, s.oldest.year + ' 年的作品']].filter(Boolean); if (!list.length) return null;
    return part('most', list.map(([t, w, x], i) => h('div.dl-pg-m', { key: i, class: i % 2 && 'r' }, cover(w, { size: 88 }), h('div', h('small', t), h('b.so-clip3', { 'data-no-hans': '' }, w.title), h('em', x)))));
  },
  best(s) { const b = (s.best || []).slice(0, 12); if (b.length < 2) return null; return part('best', h('p.dl-pg-s', starRow(10), h('span.so-sr', '五顆星'), s.best.length > 1 && (s.stars?.[9] || b.length) + ' 部。'), h('div.dl-pg-b', b.map((w) => h('span', { key: w.id }, cover(w, { alt: true }))))); },
  left(s) { const l = (s.left || []).slice(0, 8); if (!l.length) return null; return part('left', h('ul.dl-pg-l', { role: 'list' }, l.map((w) => { const p = w.total && w.progress ? Math.min(1, w.progress / w.total) : 0; return h('li', { key: w.id, class: w.state === 'drop' && 'drop', style: { '--p': p } }, h('b.so-clip', { 'data-no-hans': '' }, w.title), h('em', w.progress ? num(w.progress) + (w.total ? '／' + num(w.total) : '') + ' ' + unitName(w) : stateName(w.state, w.kind))); }))); }
};
/** 沒寫開頭的話時，從資料裡講一句 */
export function opening(s) { const f = s.first, y = (f?.started || f?.finished || '').slice(0, 4), n = s.states?.done || 0; return f && y && +y < new Date().getFullYear() ? `從 ${y} 年的《${f.title}》開始，到現在看完 ${n} 部。` : n ? `架上有 ${s.n} 部，看完了 ${n} 部。` : `架上有 ${s.n} 部，正要開始看。`; }
/** 封面上的那幾本：滿分的、正在看的、最長的、第一部 */
export const faces = (s) => { const out = []; for (const w of [...(s.best || []).slice(0, 3), ...(s.doing || []).slice(0, 2), s.long, s.first, ...(s.best || []), ...(s.doing || []), ...(s.left || [])]) if (w && !out.some((x) => x.id === w.id)) out.push(w); return out.slice(0, 5); };
