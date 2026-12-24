// 把一份主頁資料畫出來。看主頁、預覽、編輯、分享的圖都用這一支，所以看到的永遠一樣。
//
//   page(資料, { stage, got, onbook, onwrite, edit, hole, oncover, onfront })   整頁；後面四個只有編輯的時候給：蓋在方塊上的、半寬旁邊的空位、封面、名字
//   front(資料, {…})                                     只有上半部（樣式的小圖、分享圖）
//
// 六種樣式差在排法、字的大小和用的物件，不是換顏色：雜誌、日記、展覽、票根、明信片、極簡。顏色只有一個主色，紙和墨都從色調算。
import { h, svg, avatar, name, face, pic, tone, time } from '../../social/kit.mjs';
import { mediaURL } from '../../social/media.mjs';
import { moodText } from '../../social/person.mjs';
import { art, ARTS } from './covers.mjs';
import { KINDS, inside, titleOf, lean } from '../blocks.mjs';

const SVG = (box, cls, ...k) => svg('svg.' + cls, { viewBox: box, 'data-so': '', 'aria-hidden': 'true' }, ...k), P = (d, o) => svg('path', { d, ...o });
/** 主色：沒有挑過就用這個人自己的顏色（跟頭像的底色同一個） */
export const accentOf = (d) => (d.accent == null ? tone(d.id) : 't' + d.accent);
const when = (d) => new Date(d.at || Date.now());
const two = (n) => String(n).padStart(2, '0');

// ---------- 名字：短的寫很大，長的折成兩三行 ----------
const width = (t) => { let n = 0; for (const c of t) n += /[\u1100-\uffff]|[\u{10000}-\u{10ffff}]/u.test(c) ? 1 : /[A-Z@W]/.test(c) ? .74 : /[il.,'| ]/.test(c) ? .3 : .56; return n; };
/** --n＝一行要放得下幾個字；字級由各樣式用這個數字和欄寬去算 */
function title(text, { lines = 3, one = 5 } = {}) {
  const t = String(text || '旅人'), all = width(t), word = Math.max(...t.split(/\s+/).map(width)), k = all <= one ? 1 : all <= one * 2.2 ? Math.min(2, lines) : lines;
  return h('h2.nm', { style: { '--n': Math.max(1.9, k === 1 ? all : Math.max(all / k * 1.14, Math.min(word, all / k * 1.5))).toFixed(2) } }, name(t));
}
// ---------- 封面 ----------
/** 有照片、圖樣或純色就回節點；沒放是 null，由各樣式自己想辦法 */
export function cover(d) {
  const c = d.cover || {};
  if (c.k === 'photo') return h('span.pf-photo', { key: c.id, style: { '--x': c.x + '%', '--y': c.y + '%' } }, pic(() => mediaURL(c.id), { key: c.id, alt: '封面' }));
  if (c.k === 'art') return h('span.pf-fill', { key: c.n }, art(c.n));
  return c.k === 'tint' ? h('span.pf-fill.tint', { key: 'tint' }) : null;
}
const frame = (d, spare) => h('div.cv', { 'data-cover': d.cover?.k || '' }, cover(d) || spare, d.oncover?.());
/** 沒有封面時：每個人固定分到一張圖樣（照編號），不會大家都一樣 */
const own = (d) => { let n = 5; for (const c of String(d.id)) n = (n * 33 + c.charCodeAt(0)) >>> 0; const k = Object.keys(ARTS)[n % 6]; return h('span.pf-fill', { key: 'own' }, art(k)); };
/** 沒放封面的時候：名字的一個字放得很大，切掉一半是故意的 */
const glyph = (d) => h('span.pf-fill.glyph', { key: 'glyph', 'aria-hidden': 'true', 'data-audit': 'off', 'data-no-hans': '' }, h('b', face(d.person.nickname)));

// ---------- 資料 ----------
const LABEL = { place: '所在地', birth: '生日', star: '星座', pron: '代詞' };
export const factText = (f) => (f.k === 'birth' ? f.v.replace(/^0?(\d+)-0?(\d+)$/, '$1 月 $2 日') : f.v);
export const factName = (f) => (f.k === 'own' ? f.t : LABEL[f.k]);
const facts = (d, o = {}) => { const list = [...(o.id && d.person.handle ? [{ n: '虹信號', v: name(d.person.handle), id: true }] : []), ...d.facts.map((x) => ({ n: factName(x), v: factText(x) }))]; return list.length ? h('dl.fc', { class: 'n' + list.length, 'data-no-hans': '' }, list.map((x, i) => h('div', { key: i, class: x.id && 'id' }, h('dt', x.n), h('dd', x.v)))) : null; };
const sign = (d) => d.person.sign && h('p.sg', { 'data-no-hans': '' }, d.person.sign);
const mood = (d) => { const t = moodText(d.person.mood); return t ? h('span.md', { 'data-no-hans': '' }, t) : null; };
const line = (d) => h('p.ln', d.person.handle && h('span', '虹信號 ', name(d.person.handle)), mood(d));
/** 圓形的郵戳：地名、日期。日記拿來當日期章，明信片蓋在郵票上 */
function postmark(d, wavy) {
  const t = when(d), place = d.facts.find((f) => f.k === 'place')?.v || 'WARMTH', small = [...place].length > 6 ? 8 : 10.5;
  return SVG(wavy ? '0 0 190 92' : '0 0 92 92', 'mk', svg('g', { style: { fill: 'none', stroke: 'currentColor' } }, svg('circle', { cx: 46, cy: 46, r: 43, 'stroke-width': 2 }), svg('circle', { cx: 46, cy: 46, r: 29.5, 'stroke-width': 1.1 }), P('M17 38.5H75M17 54.5H75', { 'stroke-width': 1.1 }), wavy && P([26, 36, 46, 56, 66].map((y) => `M${y === 46 ? 91 : 88} ${y}q12-7 24 0t24 0t24 0t24 0`).join(''), { 'stroke-width': 1.5 })),
    svg('g', { style: { fill: 'currentColor', 'text-anchor': 'middle', 'font-family': 'var(--sans)', 'font-weight': 600 } }, svg('text', { x: 46, y: 50.4, style: { 'font-size': '11.5px', 'letter-spacing': '.3px' } }, String(t.getFullYear()).slice(2) + '.' + (t.getMonth() + 1) + '.' + t.getDate()), svg('text', { x: 46, y: 34.5, style: { 'font-size': small + 'px' } }, place), svg('text', { x: 46, y: 65, style: { 'font-size': '8.5px' } }, time.weekday(t))));
}
/** 條碼：從虹信號算出來的粗細，每個人不一樣 */
function bars(seed) { let n = 11, x = 0, d = ''; for (const c of String(seed)) n = (n * 131 + c.charCodeAt(0)) >>> 0; while (x < 176) { n = (n * 1103515245 + 12345) >>> 0; const w = 1 + ((n >>> 16) % 3), gap = 1 + ((n >>> 20) % 3); d += `M${x} 0h${w}v40h-${w}z`; x += w + gap; } return svg('svg.bars', { viewBox: '0 0 176 40', preserveAspectRatio: 'none', 'data-so': '', 'aria-hidden': 'true' }, P(d)); }

// ---------- 六種樣式的上半部 ----------
const FRONT = {
  mag: (d) => [frame(d, glyph(d)), h('div.cut', title(d.person.nickname, { one: 5.4 })), sign(d), h('div.by', avatar(d.person, 44), line(d)), facts(d)],
  diary: (d) => { const t = when(d); return [
    h('div.dt', h('b', t.getDate()), h('span', h('i', t.getFullYear() + ' 年 ' + (t.getMonth() + 1) + ' 月'), h('i', time.weekday(t))), postmark(d)),
    h('div.ph', h('i.tape'), h('i.tape'), frame(d, own(d)), h('span.me', avatar(d.person, 76))),
    title(d.person.nickname, { one: 7, lines: 2 }), sign(d), line(d), facts(d)]; },
  wall: (d) => [title(d.person.nickname, { one: 6, lines: 2 }), h('div.hang', SVG('0 0 200 46', 'wire', P('M8 46L100 5L192 46')), h('i.nail'), h('div.wood', h('div.mat', frame(d, glyph(d))))),
    h('div.label', h('span.who', avatar(d.person, 40), line(d)), sign(d), facts(d))],
  ticket: (d) => [h('div.tk', frame(d, own(d)), h('div.mn', title(d.person.nickname, { one: 6, lines: 2 }), sign(d), facts(d)), h('div.cutline'), h('div.stub', avatar(d.person, 48), h('span', bars(d.person.handle || d.id), line(d))))],
  post: (d) => { const t = when(d), zip = String(t.getFullYear()).slice(2) + two(t.getMonth() + 1) + two(t.getDate()); return [
    h('div.front', frame(d, own(d))),
    h('div.back', h('div.msg', h('div.zip', { 'aria-hidden': 'true' }, [...zip].map((c, i) => h('i', { key: i }, c))), sign(d)), h('div.adr', title(d.person.nickname, { one: 4.6 }), line(d), facts(d)), h('span.stamp', avatar(d.person, 60, { plain: true })), postmark(d, true))]; },
  plain: (d) => [cover(d) && h('div.band', frame(d)), h('div.id', avatar(d.person, 64), h('div', title(d.person.nickname, { one: 8, lines: 2 }), line(d))), sign(d), facts(d)]
};
export const STYLES = { mag: '雜誌', diary: '日記', wall: '展覽', ticket: '票根', post: '明信片', plain: '極簡' };
export const styleOf = (d) => (FRONT[d.style] ? d.style : 'mag');
export const front = (d) => h('header.pf-a', { key: 'front', onclick: d.onfront }, FRONT[styleOf(d)](d));

// ---------- 方塊 ----------
/** 票根的標題直著寫在副券上：中文一個字一格（不靠字型的直排資料），全是英數就轉 90 度 */
const SIDE = new Set(['dates', 'links', 'now', 'text', 'guests']);
const upright = (t) => (/[\u3040-\u30ff\u3400-\u9fff]/.test(t) ? h('h3.up', { 'aria-label': t }, [...t].map((c, i) => h('i', { key: i, 'aria-hidden': 'true' }, c))) : h('h3.turn', t));
/** 半寬的兩塊兩塊並排；落單的那一塊自己佔滿一排，編輯的時候旁邊留一個空位給人放 */
function lay(list, edit) { const out = []; for (let i = 0; i < list.length; i++) { const a = list[i], b = list[i + 1], half = (x) => x && x.b.size === 'half' && KINDS[x.b.type]?.half; if (half(a) && half(b)) { out.push([a, 'half l'], [b, 'half r']); i++; } else if (edit && half(a)) out.push([a, 'half l'], [null, a.b.id]); else out.push([a, 'full']); } return out; }
function section(b, size, node, c) {
  const t = titleOf(b), x = c.got?.get(b.type), go = b.type === 'guests' ? c.onbook : !c.edit && x?.b?.more ? () => x.b.more(c.stage, { user: c.d.id, mine: c.d.mine }) : null, n = b.type === 'guests' ? c.d.guests?.n : 0;
  const side = t && size === 'full' && styleOf(c.d) === 'ticket' && SIDE.has(b.type);
  return h('section.pf-k', { key: b.id, class: ['k-' + b.type, size, !t && 'bare', side && 'side', node?.classList?.contains('pf-quote') && 'quote', c.edit && b.off && 'hid'], 'data-id': b.id, style: { '--a': lean(b.id, 1).toFixed(2) } },
    t && h('header.pf-kh', side ? upright(t) : h('h3', { 'data-no-hans': b.title ? '' : undefined }, t), go && !c.edit && h('button.pf-more', { onclick: go, 'aria-label': t + '，全部' + (n ? ' ' + n + ' 張' : '') }, '全部', n > 3 && h('i', ' ' + n))), h('div.pf-kb', node), c.edit?.(b, node));
}
export function page(d, o = {}) {
  const c = { ...o, d }, s = styleOf(d), list = d.blocks.map((b) => ({ b, node: inside(b, c) })).filter((x) => x.node || (c.edit && KINDS[x.b.type]));
  return h('div.pf', { key: 'page', 'data-pf': s, class: ['pf-' + s, accentOf(d), c.edit && 'editing', !list.length && 'alone'] }, h('div.pf-w', { key: 'w' }, front(c.edit ? { ...d, oncover: c.oncover, onfront: c.onfront } : d), h('div.pf-b', { key: 'blocks' }, lay(list, c.edit).map(([x, size]) => (x ? section(x.b, size, x.node, c) : c.hole(size))), c.tail,
    !c.edit && d.at && h('p.pf-end', { key: 'end' }, h('span', time.date(d.at) + '更新'), d.seen != null && h('span', '近 30 天 ' + d.seen + ' 人來過')))), s === 'wall' && !c.edit && h('div.floor', { key: 'floor', 'aria-hidden': 'true' }, SVG('0 0 390 120', 'bench', P('M0 30H390', { class: 'sk' }), P('M120 62h150v9h-150zM132 71h7l-3 27h-7zM251 71h7l3 27h-7z', { class: 'be' }), P('M118 99h158', { class: 'sh' }))));
}
/** 量過才知道的兩件事，畫面大小變了、字型載好了都再叫一次：
    寬的畫面左邊那一欄跟著停住（比畫面高就停在底部）；日記的字都要落在橫線上，每一塊的高度補到 32 的倍數 */
export function settle(root, view) {
  const L = 32, a = root?.querySelector('.pf-a'); if (!a) return;
  if (view) { root.style.setProperty('--view', view + 'px'); root.style.setProperty('--stick', Math.min(0, view - a.offsetHeight) + 'px'); }
  if (!root.classList.contains('pf-diary')) return;
  const all = [...root.querySelectorAll('.pf-k > .pf-kb')]; for (const el of all) el.style.paddingBottom = ''; const need = all.map((el) => (L - (el.offsetHeight % L)) % L); all.forEach((el, i) => { if (need[i]) el.style.paddingBottom = need[i] + 'px'; });
}
