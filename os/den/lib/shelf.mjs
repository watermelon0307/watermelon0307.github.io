// 坑單的三種看法，都切成一行一行給 win.mjs 畫：書架（封面站在層板上）、目錄（書末索引的排法）、年份（每個月看完的疊成一欄）。
import { h, icon } from '../../social/kit.mjs';
import { STATES, stateName, kindName, progressText, dayText, stars, num, unitName, verb } from './base.mjs';
import { byLetter, letterName, byYear } from './query.mjs';
import { cover } from './cover.mjs';
import { hold, score } from './bits.mjs';

/** 一行字當分頁：字後面跟著數量，像目錄卡抽屜上的標籤 */
export const words = (items, value, onchange, label) => h('div.dl-words', { key: 'words-' + label, role: 'radiogroup', 'aria-label': label }, items.map(([k, name, n]) => h('button', { key: k || 'all', role: 'radio', 'aria-checked': value === k, onclick: () => value !== k && onchange(k) }, name, n != null && h('sup', n))));
/** 封面底下那一小行：在看的寫進度，看完的寫分數，想看的寫分類 */
export const under = (w) => (w.state === 'done' ? score(w.rating) || (w.finished ? dayText(w.finished) : kindName(w.kind)) : w.state === 'want' ? kindName(w.kind) : progressText(w) || stateName(w.state, w.kind));

/* ---------- 書架 ---------- */
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
/** cell：{ tap, held, picked, sub } 按下去做什麼；朋友的書架只有 tap */
export const board = (works, cols, cell, key) => h('div.dl-board', { key, style: { '--n': cols } }, h('div.dl-board-b', works.map((w) => h('button.dl-bk', { key: w.id, role: cell.picked ? 'checkbox' : null, 'aria-checked': cell.picked ? cell.picked.has(w.id) : null, 'aria-label': w.title + '，' + stateName(w.state, w.kind) + (progressText(w) ? '，' + progressText(w) : ''), ...(cell.held ? hold((el) => cell.held(el, w), () => cell.tap(w)) : { onclick: () => cell.tap(w) }) }, cover(w), w.state === 'doing' && !cell.picked && w.total ? h('i.dl-bk-p', { style: { '--p': Math.min(1, (w.progress || 0) / w.total) } }) : null, w.private && !cell.picked ? h('i.dl-bk-l', icon('lock', 11)) : null, cell.picked ? h('i.so-check', { class: cell.picked.has(w.id) && 'on' }, icon('check')) : null))),
  h('div.dl-board-c', { 'aria-hidden': 'true' }, works.map((w) => h('span', { key: w.id, onclick: () => cell.tap(w) }, h('b', w.title), h('small', (cell.sub || under)(w))))));
/** grouped＝照狀態分層，每層先擺兩排；不然就整面排下去 */
export function shelfLines(works, { cols, cell, grouped, all, desk = 12 }) {
  if (!grouped) return chunk(works, cols).map((x) => ({ key: 'b' + x[0].id + cols, type: 'shelf', draw: () => board(x, cols, cell, 'b' + x[0].id) }));
  const out = []; for (const [k, name] of [STATES[1], STATES[0], ...STATES.slice(2)]) {
    const list = works.filter((w) => w.state === k); if (!list.length || (k === 'doing' && list.length <= desk)) continue;   // 正在看的已經擺在最上面
    const some = list.slice(0, cols * 2), rest = list.length - some.length; out.push({ key: 'h' + k + list.length, type: 'head', draw: () => h('header.dl-h', { key: 'h' + k }, h('h2', name, h('sup', list.length)), rest > 0 && h('button', { onclick: () => all(k) }, '全部', icon('chevron-right', 15))) });
    for (const x of chunk(some, cols)) out.push({ key: 'g' + x[0].id + cols, type: 'shelf', draw: () => board(x, cols, cell, 'g' + x[0].id) });
  } return out;
}

/* ---------- 目錄 ---------- */
const right = (w) => (w.state === 'done' ? score(w.rating) || h('span', w.finished ? w.finished.slice(0, 4) : verb(w.kind) + '完') : w.state === 'want' ? h('span', kindName(w.kind)) : h('span', w.progress ? (w.total ? h('span', num(w.progress), h('i', '／' + num(w.total))) : num(w.progress) + ' ' + unitName(w)) : stateName(w.state, w.kind)));
export const entry = (w, cell, lead = '') => h('button.dl-line', { key: w.id, class: w.state, role: cell.picked ? 'checkbox' : null, 'aria-checked': cell.picked ? cell.picked.has(w.id) : null, ...(cell.held ? hold((el) => cell.held(el, w), () => cell.tap(w)) : { onclick: () => cell.tap(w) }) }, h('i.dl-line-l', { 'aria-hidden': 'true' }, cell.picked ? h('span.so-check', { class: cell.picked.has(w.id) && 'on' }, icon('check')) : lead), h('span.dl-line-t', h('b', w.title), w.private && icon('lock', 12)), h('i.dl-dots'), h('span.dl-line-v', right(w)));
const groupOf = { rating: (w) => (w.rating ? stars(w.rating) : '還沒評'), year: (w) => (w.year ? String(w.year) : '年份不明'), added: (w) => month(w.added), moved: (w) => month(w.moved) };
const month = (t) => { const d = new Date(t); return d.getFullYear() + '.' + (d.getMonth() + 1); };
export function indexLines(works, by, cell) {
  const out = []; if (by === 'title') { for (const [l, list] of byLetter(works)) list.forEach((w, i) => out.push(i ? { key: 'w' + w.id, type: 'line', draw: () => entry(w, cell) } : { key: 'l' + l, type: 'letter', draw: () => h('div.dl-first', { key: 'f' + l }, entry(w, cell, letterName(l))) })); return out; }
  const g = groupOf[by]; let was = null; for (const w of works) { const name = g ? g(w) : ''; if (g && name !== was) { was = name; out.push({ key: 's' + name, type: 'sub', draw: () => h('p.dl-sub', { key: 's' + name }, by === 'rating' && /\d/.test(name) ? [name, icon('star', 'fill')] : name) }); } out.push({ key: 'w' + w.id, type: 'line', draw: () => entry(w, cell) }); } return out;
}

/* ---------- 年份：一欄一個月，看完幾部就疊幾本 ---------- */
/** cell.open(年, 月們, 要捲到的那個月) */
export function yearLines(works, cell) {
  const { years, none } = byYear(works), out = [], cap = 9;
  for (const { y, list, months } of years) out.push({ key: 'y' + y + list.length, type: 'year', draw: () => {
    const real = months.slice(1), top = Math.max(...real.map((m) => m.length)), peak = real.findIndex((m) => m.length === top), hit = (e) => { const r = e.currentTarget.querySelector('.dl-hist')?.getBoundingClientRect(); return r && e.clientX ? Math.max(1, Math.min(12, Math.ceil(((e.clientX - r.left) / r.width) * 12))) : 0; };
    return h('button.dl-year', { key: 'y' + y, 'aria-label': y + ' 年' + '看完 ' + list.length + ' 部' + (top ? '，' + (peak + 1) + ' 月最多，' + top + ' 部' : ''), onclick: (e) => cell.open(y + ' 年', months, hit(e)) }, h('span.dl-year-h', h('b', y), h('span', '看完 ' + list.length + ' 部')),
      top > 0 && h('span.dl-hist', real.map((m, i) => h('span', { key: i, class: !m.length && 'no' }, h('span', m.length > cap ? h('em', '+' + (m.length - cap + 1)) : i === peak && top > 1 ? h('em', m.length) : null, m.slice(0, m.length > cap ? cap - 1 : cap).reverse().map((w) => cover(w, { mini: true }))), h('small', i + 1)))),
      months[0].length ? h('span.dl-lost', h('span', months[0].slice(0, 9).map((w) => cover(w, { size: 22 }))), h('small', (top > 0 ? '不記得月份' : '只記得年份') + (months[0].length > 9 ? '，' + months[0].length + ' 部' : ''))) : null); } });
  if (none.length) out.push({ key: 'none' + none.length, type: 'none', draw: () => h('button.dl-year.lost', { key: 'none', onclick: () => cell.open('沒有日期的', [none], 0) }, h('span.dl-year-h', h('b', '沒有日期'), h('span', none.length + ' 部')), h('span.dl-lost', h('span', none.slice(0, 11).map((w) => cover(w, { size: 22 }))))) });
  return out;
}
