// 邀請函：直式的紙，右邊起頭寫誰邀請，中間是群名，左下角蓋群的章。自己做連結、別人打開連結看到的是同一張。
import { h, name, okImg } from '../kit.mjs';

const HAN = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
const split = (t, granularity) => (globalThis.Intl?.Segmenter ? Array.from(new Intl.Segmenter('zh', { granularity }).segment(t), (x) => x.segment) : [...t]), cut = (t) => split(t, 'grapheme');
/** 直排自己排，一個字一格：有些裝置的字型沒有直排尺寸，交給 writing-mode 字會疊在一起。英文兩個字母以內併一格，再長就整段轉橫 */
const cells = (t) => { const out = []; for (const c of cut(t)) { const w = /^[\x21-\x7e\u00c0-\u024f]$/.test(c), p = out.at(-1); if (w && p?.w) p.t += c; else out.push({ t: c, w, n: /\s/.test(c) ? .5 : 1 }); } for (const c of out) if (c.w && c.t.length > 2) c.n = c.t.length * .58; return out; };
const cell = (c, i) => h('i', { key: String(i), class: c.w ? c.t.length > 2 && 'turn' : /[\p{P}ー～]/u.test(c.t) && 'mark', style: c.n === .5 ? { height: '.5em' } : null }, c.t);
const tall = (c) => c.reduce((s, x) => s + x.n, 0);
/** 名字越短字越大；超過七個字就分行，像對聯一樣右邊先讀、左邊低一格，盡量在詞和詞中間斷開 */
const SIZE = [[2, 1, 78], [3, 1, 70], [4, 1, 60], [5, 1, 51], [6, 1, 43], [7.2, 1, 38], [14.4, 2, 31], [21.6, 3, 28], [Infinity, 3, 23]];
function title(t) {
  const c = cells(t), all = tall(c), [, rows, px] = SIZE.find((x) => all <= x[0]), ends = new Set(), cols = []; let n = 0; for (const w of split(t, 'word')) ends.add(n += tall(cells(w)));
  for (let k = 1, i = 0; k <= rows; k++) {   // 每一行的最後一個字：離平均長度最近，而且是一個詞的結尾（差不到一個字才挪）
    const want = all * k / rows; let at = c.length, best = Infinity, sum = tall(c.slice(0, i)); if (k < rows) for (let j = i; j < c.length; j++) { sum += c[j].n; const off = Math.abs(sum - want) + (ends.has(sum) ? 0 : 1); if (off < best) { best = off; at = j + 1; } }
    cols.push(c.slice(i, at)); i = at;
  }
  return h('h2', { 'aria-label': t, 'data-no-hans': '', style: { '--fs': px + 'px' } }, cols.map((l, i) => h('span', { key: 'c' + i, 'aria-hidden': 'true' }, l.map(cell))));
}
/** 群的章：有照片用照片，沒有就拿名字頭幾個字刻一方，右上起、直著讀 */
const chop = (d) => { const c = cut(String(d.name || '群').trim()), han = c.filter((x) => HAN.test(x)); return okImg(d.avatar) ? h('span.gr-chop.pic', { 'aria-hidden': 'true' }, h('img', { src: d.avatar })) : h('span.gr-chop', { class: han.length > 3 ? 'four' : han.length > 1 && 'two', 'aria-hidden': 'true', 'data-no-hans': '' }, han.length > 3 ? [han[2], han[0], han[3], han[1]].map((x) => h('i', x)) : han.length > 1 ? han.slice(0, 2).map((x) => h('i', x)) : h('i', (c[0] || '群').toUpperCase())); };

/** letter({ name, avatar, intro, n }, 誰邀請, { under: 撕線底下的節點, note: 蓋在紙上的章 }) */
export function letter(d, by, { under, note } = {}) {
  const t = String(d.name || '').trim(), b = String(by || '').trim(); let w = cells(b); while (tall(w) > 9) w = [...w.slice(0, w.at(-1).t === '…' ? -2 : -1), { t: '…', n: 1 }];
  return h('article.gr-letter.t1', { key: 'letter' },
    h('div.in', { class: !HAN.test(t) && 'flat' }, HAN.test(t) ? [h('p.by', { 'aria-label': b + ' 邀請你加入' }, h('b', { 'aria-hidden': 'true', 'data-no-hans': '' }, w.map(cell)), h('span', { 'aria-hidden': 'true' }, cells('邀請你加入').map(cell))), title(t)] : [h('p.by', h('b', name(b)), '邀請你加入'), h('h2', { 'data-no-hans': '', style: { '--fs': (t.length <= 10 ? 40 : t.length <= 18 ? 31 : 25) + 'px' } }, t)],
      chop(d), h('p.n', h('b', String(d.n)), ' 個人')),
    d.intro && h('p.intro', { 'data-no-hans': '' }, d.intro), note, under && h('div.under', { key: 'under' }, under));
}
/** 還沒寫字的邀請函：右邊一行小字，中間放別的東西 */
export const blank = (side, ...body) => h('article.gr-letter.t1.blank', { key: 'blank' }, h('div.in', side && h('p.by', { 'aria-hidden': 'true' }, h('span', cells(side).map(cell))), body));
