// 把一塊一塊的筆記畫成排好版的一頁。閱讀、編輯時沒在打字的那幾塊、範本縮圖、列印，都用這一份。
//   c：{ ink(一段字)→節點（版次對照用自己的畫法）, find(標題)→{ id, no }|null, go(標題, 小標), tick(第幾塊, 要不要), settle(第幾塊, 'x'|'y'|'both'), head(第幾塊, 節點), look(圖片編號), src(圖片編號)→已經拿好的網址（列印、長圖）, still:不能按 }
import { h, icon, iconBtn, pic, copy } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { inline, numbers, host, plain } from './md.mjs';

const lift = (e) => { const el = e.currentTarget, on = !el.classList.contains('on'); el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)); e.stopPropagation(); };
function nodes(list, c) {
  return list.map((n) => {
    switch (n.t) {
      case '#': return n.s;
      case 'br': return h('br');
      case 'b': return h('b', nodes(n.k, c));
      case 'i': return h('em', nodes(n.k, c));
      case 's': return h('s', nodes(n.k, c));
      case 'm': return h('mark.notes-mark', nodes(n.k, c));
      case 'c': return h('code.notes-c', { 'data-no-hans': '' }, n.s);
      case 'x': return h('span.notes-veil', c.still ? null : { role: 'button', tabindex: '0', 'aria-pressed': false, 'aria-label': '遮起來的字，點一下打開', onclick: lift, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lift(e); } } }, h('span', nodes(n.k, c)));
      case 'a': return h('a.notes-a', { href: c.still ? undefined : n.to, target: '_blank', rel: 'noopener noreferrer nofollow', 'data-no-hans': n.bare ? '' : undefined, onclick: (e) => e.stopPropagation() }, nodes(n.k, c), n.bare ? null : h('small', { 'data-no-hans': '' }, '（' + host(n.to) + '）'));
      case 'w': { const p = c.find?.(n.to); return h('a.notes-w', { class: !p && 'none', href: c.still ? undefined : '#', onclick: (e) => { e.preventDefault(); e.stopPropagation(); c.go?.(n.to, n.head); } }, n.s, p?.no ? h('sup', { 'aria-label': '第 ' + p.no + ' 頁' }, String(p.no)) : null); }
      default: return null;
    }
  });
}
/** 一段字，帶行內的樣子 */
export const ink = (s, c = {}) => (c.ink ? c.ink(s || '') : nodes(inline(s || ''), c));
const NO = [(n) => n + '.', (n) => '(' + n + ')', (n) => String.fromCharCode(96 + ((n - 1) % 26) + 1) + '.', (n) => ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'][n - 1] || n + '.'];
export const picture = (b, c, i) => h('figure.notes-img', { key: 'img' + b.id + i }, pic(c.src ? c.src(b.id) : () => blobURL(b.id), { key: b.id, ratio: b.w ? b.w / b.h : 1.5, alt: plain(b.s) || '圖片', onclick: c.still ? undefined : () => c.look?.(b.id) }), b.s ? h('figcaption', ink(b.s, c)) : null);
/** 一塊。no：有編號的清單第幾項 */
export function block(b, i, c, no) {
  const key = c.key ? c.key(b, i) : 'b' + i, at = { key, data: { at: i } };
  switch (b.t) {
    case 'h': return h('h' + (b.n + 1) + '.notes-h', { ...at, class: 'n' + b.n }, h('span', ink(b.s, c)), c.head ? h('button.notes-sec', { 'aria-label': '小標「' + plain(b.s) + '」', onclick: (e) => c.head(i, e.currentTarget) }, '§') : null);
    case 'li': return h('div.notes-li', { ...at, class: 'd' + b.d }, h('i.notes-dot'), h('p', ink(b.s, c)));
    case 'ol': return h('div.notes-li', { ...at, class: 'd' + b.d }, h('i.notes-no', NO[b.d](no || 1)), h('p', ink(b.s, c)));
    case 'todo': return h('div.notes-li', { ...at, class: ['d' + b.d, 'todo', b.on && 'on'] }, c.still && !c.tick ? h('span.notes-box', h('span.so-check.sq', { class: b.on && 'on' }, icon('check'))) : h('button.notes-box', { role: 'checkbox', 'aria-checked': !!b.on, 'aria-label': plain(b.s) || '一件事', disabled: !c.tick, onclick: (e) => { e.stopPropagation(); c.tick(i, !b.on); } }, h('span.so-check.sq', icon('check'))), h('p', ink(b.s, c)));
    case 'q': return h('blockquote.notes-q', at, h('p', ink(b.s, c)));
    case 'code': return h('figure.notes-code', at, h('pre', { 'data-no-hans': '' }, h('code', b.s || ' ')), c.still ? null : iconBtn('copy', '複製這段程式碼', async (e) => { e.stopPropagation(); const s = e.currentTarget; if (await copy(b.s)) { s.classList.add('on'); setTimeout(() => s.classList.remove('on'), 1200); } }));
    case 'hr': return h('div.notes-hr', { ...at, role: 'separator' }, h('i'), h('i'), h('i'));
    case 'table': return h('div.notes-tb', at, h('table', h('thead', h('tr', b.rows[0].map((x, k) => h('th', { class: b.al[k] }, h('p', ink(x, c)))))), h('tbody', b.rows.slice(1).map((r) => h('tr', r.map((x, k) => h('td', { class: b.al[k] }, h('p', ink(x, c)))))))));
    case 'img': return h('div.notes-plate', at, picture(b, c, i));
    case 'fork': return h('section.notes-fork', at, h('h4', '這一句兩個人同時改了'), [['x', b.a], ['y', b.b]].map(([k, who]) => h('div.slip', { key: k }, h('small', { 'data-no-hans': '' }, who + '寫的'), h('p', b[k] ? ink(b[k], c) : '（刪掉了）'), c.settle ? h('button.so-btn.sm', { onclick: () => c.settle(i, k) }, '留這個') : null)), c.settle ? h('button.so-btn.sm.text', { onclick: () => c.settle(i, 'both') }, '兩個都留') : null);
    default: return h('p.notes-p', at, ink(b.s, c));
  }
}
/** 整篇。連在一起的圖片排成一組：兩張並排，三張以上一大幾小 */
export function draw(blocks, c = {}) {
  const nums = numbers(blocks), out = [];
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].t !== 'img') { out.push(block(blocks[i], i, c, nums[i])); continue; }
    let j = i; while (j < blocks.length && blocks[j].t === 'img') j++; const run = blocks.slice(i, j);
    out.push(run.length === 1 ? block(run[0], i, c) : h('div.notes-plate', { key: 'pl' + run[0].id, data: { at: i, n: Math.min(4, run.length) } }, run.map((b, k) => picture(b, c, i + k)))); i = j - 1;
  }
  return out;
}
/** 挑好了：把兩個版本換成一個（或兩段） */
export const settled = (b, pick) => (pick === 'both' ? [b.x, b.y] : [pick === 'x' ? b.x : b.y]).filter((s) => s.trim()).join('\n\n');
