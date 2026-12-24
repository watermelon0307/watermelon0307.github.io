// 排版好的字 → 節點。聊天氣泡、全文頁、長截圖都用這一支；別的地方（AI 的答案、筆記）也可以直接拿去用：
//
//   import { rich, ready } from '../link/rich/view.mjs';
//   await ready(); box.append(rich(文字));            // 一個 div.ri；字的大小、顏色跟著外面
//   rich(文字, { act: true })                          // 角色說的話：*動作* 變斜體
//   rich(文字, { still: true })                        // 不能按的版本（截圖）：表格整張攤開、藏起來的字還是藏著
//   rich(文字, { loose: true })                        // 一整頁慢慢讀的版本：每一行中間多留一點
//
// o 還可以給：at（要標出來的名字：[[字, 是不是我], …]） open(fn)（怎麼開一整頁，fn 收到 stage） full(stage, 表格)（表格點開之後，預設是 table.mjs 那一頁）
// 顏色全部從 currentColor 來，放在哪種氣泡、哪種色調上都看得清楚。別人寫的字只會變成文字節點，圖片一律不載。
import { h, icon, css, copy, stageOf } from '../../social/kit.mjs';
import { parse } from './md.mjs';
import { math } from './math.mjs';
import { tint, langName } from './code.mjs';
import { numeric } from './cells.mjs';

const MOST = 8;   // 氣泡裡的表格最多先看幾列
export const ready = () => css(import.meta.url, '../rich.css');
export { parse, plain, bareText } from './md.mjs';

// ---------- 行內 ----------
const inl = (k, o) => k.map((x) => (typeof x === 'string' ? (o.at ? called(x, o.at) : x) : INL[x.t](x, o)));
export { inl as inline };
/** 「@小晴」標出來。名字由外面給（伺服器認過的），這裡只負責找 */
function called(text, names) {
  const out = []; let i = 0;
  for (let j = text.indexOf('@'); j >= 0; j = text.indexOf('@', j + 1)) { const hit = names.find(([n]) => text.startsWith(n, j + 1)); if (!hit) continue; if (j > i) out.push(text.slice(i, j)); i = j + 1 + hit[0].length; out.push(h('b.ri-at', { class: hit[1] && 'me', 'data-no-hans': '' }, '@' + hit[0])); j = i - 1; }
  if (!i) return text; if (i < text.length) out.push(text.slice(i)); return out;
}
const INL = {
  b: (x, o) => h('strong', inl(x.k, o)), i: (x, o) => h('em', inl(x.k, o)), s: (x, o) => h('del', inl(x.k, o)),
  code: (x) => h('code.ri-c', { 'data-no-hans': '' }, x.x),
  m: (x, o) => { const el = h('span.ri-mi1', { class: x.d && 'd' }, math(x.m, { src: x.x })); return x.d && !o.still ? edge(el) : el; },
  a(x, o) {
    const mail = x.href.startsWith('mailto:'), label = x.k ? inl(x.k, o) : mail ? x.host : bareUrl(x.raw), host = x.k && h('small.ri-host', { 'data-no-hans': '' }, x.host);
    if (o.still || o.flat) return h('span.ri-a', label, host);
    return h('a.ri-a', { href: x.href, target: mail ? undefined : '_blank', rel: 'noopener noreferrer nofollow', referrerpolicy: 'no-referrer', title: x.k ? x.href : undefined, 'data-no-hans': x.k ? undefined : '' }, label, host);
  },
  sp(x, o) {
    if (o.still || o.flat) return h('span.ri-sp', h('span', inl(x.k, o)));
    const at = o.sp.n++, on = o.sp.on?.has(at);
    const el = h('span.ri-sp', { class: on && 'on', 'data-audit': 'off', role: on ? undefined : 'button', tabindex: on ? undefined : '0', 'aria-label': on ? undefined : '隱藏的文字，點一下看' }, h('span', { 'aria-hidden': on ? undefined : 'true' }, inl(x.k, o)));
    if (!on) { const show = (e) => { if (el.classList.contains('on') || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); e.stopPropagation(); el.classList.add('on'); for (const a of ['role', 'tabindex', 'aria-label']) el.removeAttribute(a); el.firstChild.removeAttribute('aria-hidden'); o.shown?.(at); }; el.addEventListener('click', show); el.addEventListener('keydown', show); }
    return el;
  }
};
/** 很長的網址中間省略：頭尾看得到就知道是哪一頁，完整的在連結和「複製」裡 */
const trim = (u) => (u.length > 96 ? u.slice(0, 64) + '…' + u.slice(-20) : u);
/** 直接貼的網址：會去哪個網站最重要，前後的字淡一點 */
const bareUrl = (u) => { const m = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(trim(u)); return m ? [h('span.ri-u', m[1]), m[2], m[3] && h('span.ri-u', m[3])] : trim(u); };

/** 右邊還有東西的時候邊上淡出去，捲到底就不淡：欄位剛好切齊的表格，不這樣看不出來後面還有 */
const fade = (el) => el.classList.toggle('on', el.scrollWidth - el.clientWidth - el.scrollLeft > 4), eye = window.ResizeObserver && new ResizeObserver((l) => l.forEach((e) => fade(e.target)));
const edge = (el) => { el.classList.add('ri-e'); el.addEventListener('scroll', () => fade(el), { passive: true }); eye?.observe(el); return el; };

// ---------- 段落 ----------
const li = (x, t, o) => h('li', { class: [x.done != null && 'ck', x.done && 'done'] }, h('span.mk', x.done != null ? { role: 'img', 'aria-label': x.done ? '完成' : '還沒做' } : { 'aria-hidden': t === 'ul' || undefined }, x.done ? icon('check') : x.mark), h('div', h('p', inl(x.k, o)), x.sub.map((l) => BLK[l.t](l, o))));
/** 全文頁（o.loose）：自己換的行各是一小段，中間多留一點，不會跟排不下折過去的行混在一起 */
const lines = (k) => k.reduce((out, x) => { if (typeof x !== 'string') out.at(-1).push(x); else x.split('\n').forEach((t, i) => { if (i) out.push([]); if (t) out.at(-1).push(t); }); return out; }, [[]]).filter((l) => l.length);
const BLK = {
  p: (b, o) => (o.loose ? h('div.ri-lines', lines(b.k).map((k) => h('p', inl(k, o)))) : h('p', inl(b.k, o))), h: (b, o) => h('p.ri-h', { class: 'h' + b.n, role: 'heading', 'aria-level': b.n + 2 }, inl(b.k, o)), q: (b, o) => h('blockquote.ri-q', b.k.map((x) => BLK[x.t](x, o))), hr: () => h('hr.ri-hr'),
  ul: (b, o) => h('ul.ri-l', { role: 'list' }, b.items.map((x) => li(x, 'ul', o))), ol: (b, o) => h('ol.ri-l', { role: 'list', style: { '--n': Math.max(...b.items.map((x) => x.mark.length)) } }, b.items.map((x) => li(x, 'ol', o))),
  math: (b, o) => { const el = h('div.ri-math', { tabindex: o.still ? undefined : '0', role: 'group', 'aria-label': '公式' }, math(b.m, { display: true, src: b.x })); return o.still ? el : edge(el); },
  pre(b, o) {
    const n = langName(b.lang), code = h('pre', { tabindex: o.still ? undefined : '0', 'aria-label': (n || '程式碼') + '內容' }, h('code', tint(b.x, b.lang).map((t) => (typeof t === 'string' ? t : h('span', { class: 'ri-t' + t[0] }, t[1])))));
    return h('figure.ri-pre', { 'data-no-hans': '', class: !n && 'bare' }, n && h('figcaption', n), !o.still && copyBtn(() => b.x, '複製程式碼'), o.still ? code : edge(code));
  },
  table(b, o) {
    const cut = !o.still && b.rows.length > MOST + 2, nums = numeric(b.raw), cls = (n) => ({ l: 'l', c: 'c', r: 'r' }[b.align[n]] || (nums[n] ? 'r' : '')), cell = (tag) => (k, n) => h(tag, { class: cls(n), scope: tag === 'th' ? 'col' : undefined }, h('p', inl(k, o)));
    const t = h('table', b.raw[0].some((c) => c.trim()) && h('thead', h('tr', b.head.map(cell('th')))), h('tbody', (cut ? b.rows.slice(0, MOST) : b.rows).map((r) => h('tr', r.map(cell('td'))))));
    if (o.still) return h('div.ri-tb', t);
    const open = (e) => { if (e.target.closest('a,.ri-sp:not(.on)') || String(getSelection?.() || '')) return; whole(e.currentTarget, o, b); };
    // 看得完的小表格就只是表格；看不完的才在下面說一共多大
    const more = cut || span(b) > (o.px || 318), size = b.rows.length + ' 列 ' + b.head.length + ' 欄';
    return h('div.ri-tb', edge(h('div.x', { onclick: open, tabindex: '0', role: 'region', 'aria-label': '表格，點一下看整張', onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(e); } }, t)), more && h('button.go', { onclick: open, 'aria-label': '看整張表格，' + size }, h('span', size), icon('maximize')));
  }
};
/** 表格大概多寬（像素）：每一欄看最長的那一格 */
const span = (b) => b.raw[0].reduce((n, _, i) => n + 20 + Math.min(184, Math.max(20, ...b.raw.slice(0, 12).map((r) => Math.max(...(r[i] || '').split('\n').map(wide)) * 14))), 8);
const whole = (el, o, b) => import('./table.mjs').then(({ openTable }) => { const go = (stage) => (o.full || openTable)(stage, b); if (o.open) o.open(go); else { const s = stageOf(el); if (s) go(s); } });
/** 複製之後換成打勾，一下子再換回來 */
export function copyBtn(get, label) {
  const b = h('button.ri-cp', { 'aria-label': label, onclick: async (e) => { e.stopPropagation(); const ok = await copy(get()); if (!ok || !b.isConnected) return; b.replaceChildren(icon('check')); b.setAttribute('aria-label', '複製好了'); clearTimeout(b.__t); b.__t = setTimeout(() => { b.replaceChildren(icon('copy')); b.setAttribute('aria-label', label); }, 1600); } }, icon('copy'));
  return b;
}

/** 字 → 節點。o：上面寫的那些，加上 spoil／shown（哪幾個隱藏的字已經看過） */
export function rich(text, o = {}) {
  const ast = o.ast || parse(text, { act: o.act }), at = { ...o, sp: { n: 0, on: o.spoil } };
  if (ast.plain) return h('div.ri', o.loose ? String(text ?? '').split(/\n\s*\n/).map((t) => BLK.p({ k: [t] }, at)) : h('p', inl([String(text ?? '')], at)));
  return h('div.ri', { class: o.still && 'still' }, ast.k.map((b) => BLK[b.t](b, at)));
}

// ---------- 長度 ----------
const chars = (k) => k.map((x) => (typeof x === 'string' ? x : x.k ? chars(x.k) + (x.host ? ' ' + x.host : '') : x.t === 'a' ? trim(x.raw) : x.x || '')).join('');
const wide = (t) => { let n = 0; for (const c of t) n += c.charCodeAt(0) < 0x2000 ? .54 : 1; return n; };
const rows = (t, per) => t.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(wide(l) / per)), 0);
/** 大概幾行（per＝一行放得下幾個中文字）。不用等排好才量，捲動的位置才不會跳 */
export function tall(ast, per, text = '') {
  if (ast.plain) return rows(String(text), per);
  const one = (b, p) => (b.t === 'p' ? rows(chars(b.k), p) : b.t === 'h' ? 1.6 * rows(chars(b.k), p * .85) : b.t === 'q' ? b.k.reduce((n, x) => n + one(x, p - 1), 0) : b.t === 'pre' ? b.x.split('\n').length * .86 + 1.6 : b.t === 'table' ? (Math.min(b.rows.length, MOST + 2) + 1) * 1.6 + 1.6 : b.t === 'math' ? 2.6 : b.items ? b.items.reduce((n, x) => n + rows(chars(x.k), p - 1.6) + x.sub.reduce((m, l) => m + one(l, p - 1.6), 0), 0) : 1);
  return ast.k.reduce((n, b, i) => n + one(b, per) + (i ? .4 : 0), 0);
}
