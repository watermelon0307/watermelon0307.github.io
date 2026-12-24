// 坑單的找、篩、排、分組。沒有畫面、不連網路；一千部要在一格畫面內算完。
import { kindName, KINDS, STATES, yearOf, monthOf, share } from './base.mjs';
import { plain } from './key.mjs';

const flat = (s) => plain(String(s || '').normalize('NFKC').toLowerCase()), hay = new WeakMap();
/** 一部作品可以被哪些字找到：名字、別名、作者、標籤、角色、分類 */
const text = (w) => { let t = hay.get(w); if (!t) { t = flat([w.title, w.alt, w.creator, (w.tags || []).join(' '), (w.roles || []).map((r) => r.name).join(' '), kindName(w.kind), w.year].join('\n')); hay.set(w, t); } return t; };
export const BLANK = { q: '', state: '', kinds: [], tags: [], stars: 0, sort: 'moved', only: '' };
/** 除了狀態和搜尋字，還篩了幾樣 */
export const narrowed = (f) => (f.kinds?.length ? 1 : 0) + (f.tags?.length ? 1 : 0) + (f.stars ? 1 : 0) + (f.only ? 1 : 0);
export function match(works, f) {
  const q = flat(f.q).split(/\s+/).filter(Boolean), kinds = new Set(f.kinds || []), tags = f.tags || [];
  return works.filter((w) => (!f.state || w.state === f.state) && (!kinds.size || kinds.has(w.kind)) && (!f.stars || (w.rating || 0) >= f.stars) && (!tags.length || tags.every((t) => w.tags?.includes(t))) && (f.only !== 'private' || w.private) && (f.only !== 'unrated' || !w.rating) && (f.only !== 'again' || w.again > 0) && q.every((x) => text(w).includes(x)));
}
export const SORTS = [['moved', '最近動過'], ['added', '最近加入'], ['title', '名稱'], ['rating', '評分'], ['progress', '進度'], ['year', '作品年份']];
let zh = null; const collator = () => (zh ||= new Intl.Collator(['zh-Hant-TW-u-co-zhuyin', 'zh-Hant'], { numeric: true, sensitivity: 'base' }));
export function sort(works, by) {
  const c = collator(), name = (a, b) => c.compare(a.title, b.title), desc = (f) => (a, b) => (f(b) || 0) - (f(a) || 0) || name(a, b), time = (k) => (a, b) => (a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : 0);
  return [...works].sort({ moved: time('moved'), added: time('added'), title: name, rating: desc((w) => w.rating), progress: desc(share), year: desc((w) => w.year) }[by] || time('moved'));
}
/** { 全部: 128, doing: 6, … } */
export const counts = (works) => { const o = { '': works.length }; for (const [k] of STATES) o[k] = 0; for (const w of works) o[w.state]++; return o; };
export const kindCounts = (works) => { const o = {}; for (const w of works) o[w.kind] = (o[w.kind] || 0) + 1; return KINDS.filter(([k]) => o[k]).map(([k, n]) => [k, n, o[k]]); };
export function tagCounts(works) { const o = new Map(); for (const w of works) for (const t of w.tags || []) o.set(t, (o.get(t) || 0) + 1); return [...o].sort((a, b) => b[1] - a[1] || collator().compare(a[0], b[0])); }

/* ---------- 目錄的字頭：中文照注音，英文照字母，其他各一格 ---------- */
const BOPO = [...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄚㄛㄜㄞㄟㄠㄡㄢㄣㄤㄦㄧㄨㄩ'], head = (b) => '\uFDD0' + b; let byBopo = null;   // 排序表裡每個注音的開頭都有一個這樣的記號
/** 這台裝置的排序有沒有注音：拿三個字問一下 */
const zhuyin = () => { if (byBopo === null) { const c = collator(), is = (x, b) => c.compare(x, head(b)) >= 0 && c.compare(x, head(BOPO[BOPO.indexOf(b) + 1])) < 0; byBopo = is('八', 'ㄅ') && is('他', 'ㄊ') && is('之', 'ㄓ'); } return byBopo; };
export function letter(title) {
  const c = [...String(title || '').normalize('NFKC').replace(/^[\s\p{P}\p{S}]+/u, '')][0] || '';
  if (/[a-z]/i.test(c)) return c.toUpperCase(); if (/\d/.test(c)) return '0'; if (/[\u3040-\u30ff]/.test(c)) return 'あ'; if (!/\p{Script=Han}/u.test(c)) return '他'; if (!zhuyin()) return '字';
  const co = collator(); let hit = 'ㄅ'; for (const b of BOPO) { if (co.compare(c, head(b)) >= 0) hit = b; else break; } return hit;
}
const ORDER = [...BOPO, '字', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'あ', '0', '他'];
export const letterName = (l) => ({ 字: '中文', あ: '假名', 0: '數字', 他: '其他' })[l] || l;
/** [[字頭, 作品們], …] */
export function byLetter(works) { const o = new Map(); for (const w of sort(works, 'title')) { const l = letter(w.title); if (!o.has(l)) o.set(l, []); o.get(l).push(w); } return [...o].sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0])); }
/** 看完的照年份排，一年裡再分月（0＝不記得哪一月）；沒有日期的另外一組 */
export function byYear(works) {
  const o = new Map(), none = []; for (const w of works) { if (w.state !== 'done') continue; const y = yearOf(w); if (!y) { none.push(w); continue; } if (!o.has(y)) o.set(y, []); o.get(y).push(w); }
  const years = [...o].sort((a, b) => b[0] - a[0]).map(([y, list]) => { const months = Array.from({ length: 13 }, () => []); for (const w of list.sort((a, b) => ((a.finished || '') < (b.finished || '') ? -1 : 1))) months[monthOf(w)].push(w); return { y, list, months }; }); return { years, none };
}
