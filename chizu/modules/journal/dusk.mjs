// 深色的紙：不透明的淺色紙片上維持深色字，直接寫在紙上的才換成淺色；透光的白板子調暗，淺色的字才看得清楚。
// 只換畫出來的樣子，存著的顏色不動，換回淺色的紙就跟原本一樣。
import { mix, lum } from './draw.mjs';
import { paperOf } from './papers.mjs';
import { styleOf } from './styles.mjs';

const hex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c), SEE = ['glass', 'drop'];   // 這兩種標籤本來就透光
/** 寫在深色紙上的顏色：深的換成紙的字色，中間的拉亮一半 */
export function inkOn(c, paper) { if (!paper.dark || !hex(c)) return c; const b = c.slice(0, 7), v = lum(b); return v < 0.2 ? paper.ink + c.slice(7) : v < 0.4 ? mix(b, paper.ink, 0.5) + c.slice(7) : c; }

const STEP = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 };
/** 路徑的外形：只取每一段的終點，夠用來判斷字是不是壓在上面 */
function corners(el) {
  const kx = el.w / (el.vw || el.w), ky = el.h / (el.vh || el.h), out = []; let x = 0, y = 0;
  for (const [, c, a] of String(el.d_).matchAll(/([a-z])([^a-z]*)/gi)) {
    const C = c.toUpperCase(), n = (a.match(/-?\d*\.?\d+/g) || []).map(Number), s = STEP[C], from = C === c ? 0 : 1;
    for (let i = 0; s && i + s <= n.length; i += s) { if (C === 'H') x = from * x + n[i]; else if (C === 'V') y = from * y + n[i]; else { x = from * x + n[i + s - 2]; y = from * y + n[i + s - 1]; } out.push([el.x + x * kx, el.y + y * ky]); }
  }
  return out;
}
function covers(el, x, y) {
  if (el.k !== 'path') { const u = (x - el.x) / el.w - 0.5, v = (y - el.y) / el.h - 0.5; return el.k === 'oval' || el.bg === 'drop' ? u * u + v * v <= 0.25 : Math.abs(u) <= 0.5 && Math.abs(v) <= 0.5; }
  const p = corners(el); let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [c, d] = p[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) on = !on; } return on;
}
/** 是不是一塊可以在上面寫字的淺色板子：2 不透明、1 透光、0 不是。一條路徑裡有好幾個圖形的是花草，不算 */
function board(el) {
  if (el.hide) return 0; if (el.t === 'photo') return 2; const c = el.fill; if (!hex(c) || lum(c.slice(0, 7)) < 0.4 || !(el.t === 'text' ? el.bg : el.t === 'shape' && el.k !== 'orb' && el.w * el.h >= 2400) || (el.k === 'path' && el.d_.match(/m/gi).length > 1)) return 0;
  return SEE.includes(el.bg) || (c[7] ? parseInt(c.slice(7), 16) / 255 : 1) * (el.o ?? 1) < 0.8 ? 1 : 2;
}
const veil = (c) => c.slice(0, 7) + Math.round((c[7] ? parseInt(c.slice(7), 16) : 255) * 0.2).toString(16).padStart(2, '0');
const turned = new WeakMap();                                                          // 同一個元素換好的樣子要是同一個物件，不然每次都會重畫
function turn(el, paper, st, kind) {
  const hit = turned.get(el); if (hit?.id === paper.id) return hit.el; const to = (c) => inkOn(c, paper); let e = el;
  if (el.k === 'orb') e = { ...el, o: (el.o ?? 1) * 0.4 };
  else if (el.t === 'shape') e = { ...el, stroke: to(el.stroke), fill: kind === 1 ? veil(el.fill) : el.k === 'path' || el.w * el.h < 400 ? to(el.fill) : el.fill };
  else if (el.t === 'text' && kind === 1) e = { ...el, fill: SEE.includes(el.bg) ? '#5A60A8' : veil(el.fill) };
  else if (['cal', 'table', 'track'].includes(el.t)) e = { ...el, color: to(el.color || (el.t === 'track' ? st.soft : st.ink)), ink: to(el.ink || st.ink), soft: to(el.soft || st.soft), line: '#FFFFFF40', dim: 0.14 };
  else if (el.t !== 'text' && el.color) e = { ...el, color: to(el.color) };
  turned.set(el, { id: paper.id, el: e }); return e;
}
const lights = new Map(), lightOf = (p) => lights.get(p.id) || (lights.set(p.id, { ...p, dark: false }), lights.get(p.id));
const middle = (el) => { if (el.k !== 'path') return [el.x + el.w / 2, el.y + el.h / 2]; const p = corners(el); return [0, 1].map((i) => p.reduce((s, q) => s + q[i], 0) / (p.length || 1)); };
/** 一頁上的每個東西：[拿來畫的元素, 它底下的紙]。淺色的紙原樣放行 */
export function layers(list, paper, style) {
  if (!paper.dark) return list.map((el) => [el, paper]); const st = styleOf(style), kinds = list.map(board);
  const lit = (i) => { const [x, y] = middle(list[i]); for (let j = i - 1; j >= 0; j--) if (kinds[j] === 2 && covers(list[j], x, y)) return true; return false; };
  return list.map((el, i) => (lit(i) ? [el, lightOf(paper)] : [turn(el, paper, st, kinds[i]), kinds[i] === 2 ? lightOf(paper) : paper]));
}
/** 某一個東西底下的紙是深是淺（正在打字的框用） */
export function paperUnder(page, id) { const p = paperOf(page.paper), list = page.elements || [], i = list.findIndex((e) => e.id === id); return p.dark && i >= 0 ? layers(list, p, page.style)[i][1] : p; }
