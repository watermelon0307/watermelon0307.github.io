// 聊天氣泡：同一份設定畫在預覽、聊天室、主題卡上。造型與配色交給既有的氣泡工坊（YWLook、YWBubbleShapes），這裡只負責套上去。
//   await ready()                                         先載入造型與配色（沒人用氣泡就不用載）
//   dressBubble({ row, col, bub }, 設定, { me, tone })      套到一則訊息；設定給 null＝拿掉
//   talk(設定, [[me, 字]…], { tone, theirs })             一小段對話的節點（預覽用）
// 氣泡設定：{ mi, mi2, miInk, th, thInk, fill, shape, tail, r, pad, shadow, bd, dash, pop }。mi＝我的泡泡；th＝我想看到的對方（對方自己有設就用對方的）。
import { css, h } from '../social/kit.mjs';
import { bubbles } from './wear.mjs';
await css(import.meta.url, './bubble.css');

export const POP = { rise: '浮上來', pop: '彈一下', fade: '淡入', swing: '輕晃' };
const memo = new Map(); let K = null, S = null;
export const ready = async () => { K = await bubbles(); S = window.YWBubbleShapes; return true; };
/** 一份設定在這種背景上的成品；side 'mi' 用自己的顏色，'th' 用「我想看到的對方」 */
function made(b, tone) { const key = tone + JSON.stringify(b); let v = memo.get(key); if (!v) { const x = K.chatBub(b).s; v = x[{ dark: 'd', photo: 'p' }[tone]] || x.l; memo.set(key, v); if (memo.size > 200) memo.delete(memo.keys().next().value); } return v; }
const VARS = ['tb', 'ti', 'ts', 'tl', 'tt', 'mb', 'mi', 'ms', 'ml', 'mt', 'r', 'rm', 'pv', 'ph'];
export function dressBubble({ row, col, bub }, b, { me = false, tone = 'light', side = 'mi' } = {}) {
  if (row.__bb) { row.classList.remove(...row.__bb); col.classList.remove('bsh-r', 'them', 'me', 'g-first', 'g-last'); bub.classList.remove('bsh-b', 'bb'); bub.querySelector(':scope > .bsh-t')?.remove(); for (const v of VARS) row.style.removeProperty('--ob-' + v); row.__bb = null; }
  if (!b || !K) return; const s = made(b, tone), P = side, k = me ? 'm' : 't';
  const v = { [k + 'b']: s[P + 'Bg'], [me ? 'mi' : 'ti']: s[P + 'Ink'], [k + 's']: s[P + 'Sh'], [k + 'l']: s[P + 'Ol'] === 'none' ? '0' : s[P + 'Ol'], [k + 't']: s[P + 'Tail'] || s[P + 'Bg'], r: s.r + 'px', pv: Math.round((+s.pad || 10) * .9) + 'px', ph: Math.round((+s.pad || 10) * 1.4) + 'px' };
  for (const [n, x] of Object.entries(v)) if (x) row.style.setProperty('--ob-' + n, x);
  const line = /^(transparent|rgba\(0, ?0, ?0, ?0\))$/.test(String(s[P + 'Bg'])), shaped = S.has(b.shape) && b.shape !== 'round';
  row.__bb = ['bsh', ...(shaped ? S.cls(b.shape, b.tail, line).trim().split(/\s+/) : []), ...(!shaped && b.tail && b.tail !== 'none' ? ['bb-' + b.tail] : [])];
  row.classList.add(...row.__bb); col.classList.add('bsh-r', me ? 'me' : 'them', 'g-first', 'g-last'); bub.classList.add('bsh-b'); if (!shaped) bub.classList.add('bb');
  const t = document.createElement('i'); t.className = 'bsh-t'; bub.prepend(t);
}
/** 進場小動畫：只給剛到的那一則 */
export function popIn(el, kind) { if (!Object.hasOwn(POP, kind)) return; el.classList.remove('bb-in'); el.dataset.pop = kind; void el.offsetWidth; el.classList.add('bb-in'); el.addEventListener('animationend', () => { el.classList.remove('bb-in'); delete el.dataset.pop; }, { once: true }); }
/** 一小段對話。theirs：對方穿的氣泡（沒有就用 b 的 th，再沒有就是主題原本的樣子） */
export function talk(b, lines, { tone = 'light', theirs, pop } = {}) {
  return h('div.bt-box', { class: tone === 'light' ? '' : 'dk' }, lines.map(([me, text, lead], i) => {
    const row = h('div.bt-r', { key: i + (me ? 'm' : 't'), class: me && 'me', keep: true, ref: (el) => { const key = (K ? 1 : 0) + tone + JSON.stringify([b, theirs]); if (el.__key === key) return; el.__key = key; const parts = { row: el, col: el.querySelector('.bt-c'), bub: el.querySelector('.bt-b') }; dressBubble(parts, me ? b : theirs || (b?.th ? b : null), { me, tone, side: me || theirs ? 'mi' : 'th' }); if (me && pop && el.isConnected) popIn(parts.bub, b?.pop); } }, h('div.bt-c', h('div.bt-b', text)));
    return lead ? h('div.bt-l', { key: 'l' + i, class: me && 'me' }, lead, row) : row;
  }));
}

/** 現成的氣泡。th＝我想看到的對方；沒有 th 的只管自己 */
export const PRESETS = [
  ['晴空', { mi: '#BFD9F2', miInk: '#1E3550', r: 20, tail: 'corner', shadow: 10 }],
  ['清茶', { mi: '#CFE3D2', miInk: '#23402F', r: 18, tail: 'dot', shadow: 8 }],
  ['藕粉', { mi: '#F2D5DB', miInk: '#5A2E3A', r: 22, tail: 'corner', shadow: 8 }],
  ['奶油', { mi: '#F6E9CC', miInk: '#51401F', shape: 'pillow', shadow: 6 }],
  ['夜藍', { mi: '#33486E', miInk: '#EEF3FB', r: 18, tail: 'sharp', shadow: 14 }],
  ['極光', { mi: '#A9CDE8', mi2: '#C6BCE6', miInk: '#22304E', fill: 'grad', r: 22, tail: 'none', shadow: 14 }],
  ['薄冰', { mi: '#BDDCEB', miInk: '#1D3C4E', fill: 'glass', r: 20, tail: 'none' }],
  ['細線', { mi: '#4E6E96', miInk: '#24344C', fill: 'line', r: 16, tail: 'none', bd: true }],
  ['郵票', { mi: '#F7F3E8', miInk: '#3B3A44', shape: 'stamp' }],
  ['撕下來的一角', { mi: '#FBF7EC', miInk: '#3E3A33', shape: 'torn', shadow: 10 }],
  ['便利貼', { mi: '#F7E7A6', miInk: '#4C421C', shape: 'sticky' }],
  ['縫線', { mi: '#D7DFEC', miInk: '#2E3E58', shape: 'stitch' }],
  ['票根', { mi: '#E9D9C4', miInk: '#4C3A28', shape: 'ticket' }],
  ['底片', { mi: '#2F3440', miInk: '#F2EFE6', shape: 'film' }],
  ['像素', { mi: '#B7D5C8', miInk: '#1F3B31', shape: 'pixel' }],
  ['小視窗', { mi: '#EEF2F8', miInk: '#2A3B56', shape: 'window' }],
  ['雲朵', { mi: '#E6EFF8', miInk: '#2C4460', shape: 'cloud' }],
  ['小耳朵', { mi: '#F4DCE3', miInk: '#5B3341', shape: 'ears' }]
].map(([n, b], i) => ({ id: 'p' + i, n, b: { fill: 'solid', r: 18, pad: 10, shadow: 12, tail: 'none', ...b } }));
export const sameBubble = (a, b) => { const k = (x) => x && JSON.stringify(['mi', 'mi2', 'miInk', 'th', 'thInk', 'fill', 'shape', 'tail', 'r', 'pad'].map((f) => (x[f] == null || (f === 'tail' && x[f] === 'none') || (f === 'fill' && x[f] === 'solid') || (f === 'mi2' && x.fill !== 'grad') ? '' : String(x[f]).toLowerCase()))); return k(a) === k(b); };
