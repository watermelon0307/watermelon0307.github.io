// 畫月曆圖用的筆：紙張、字、框、線、一條日程。固定用白底，不跟著夜晚模式變。
import { WEEK_ZH, weekHead } from '../mini.mjs';
import { hhmm } from './parts.mjs';

export const P = { paper: '#FFFFFF', ink: '#2E2A24', soft: '#746C5F', faint: '#A59D8F', line: '#CFC8BA', hair: '#E6E0D4', red: '#B4485C', term: '#5E7A3C', off: '#F8F6F1', today: '#FFF7DC', accent: '#FFD66B' };
const CATS = { 'c-work': ['#DCEAF4', '#7FB2D1'], 'c-study': ['#E4DCF5', '#A996D6'], 'c-life': ['#DFEBD1', '#9BBA74'], 'c-create': ['#FFE7BF', '#EBA94A'], 'c-fun': ['#FADADD', '#E58F9B'], 'c-other': ['#ECE8E0', '#ABA395'] };
const W = 2480, H = 1754;                                                           // A4，每吋 212 點：字夠清楚，手機也畫得動
export const M = 84;                                                                // 四邊留白
/** 顏色加白：k 是原色留多少 */
export const mix = (hex, k) => { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map((s) => Math.round(255 - (255 - ((n >> s) & 255)) * k).toString(16).padStart(2, '0')).join(''); };
/** [淡底, 線] */
export const toneOf = (i) => (/^#[0-9a-f]{6}$/i.test(i.own || '') ? [mix(i.own, 0.3), i.own] : CATS[i.cls] || CATS['c-other']);
export const strongOf = (i) => mix(toneOf(i)[1], 0.5);

export function paper(landscape) {
  const c = document.createElement('canvas'); [c.width, c.height] = landscape ? [W, H] : [H, W];
  const g = c.getContext('2d'); g.fillStyle = P.paper; g.fillRect(0, 0, c.width, c.height); g.textBaseline = 'middle'; return { c, g, w: c.width, h: c.height };
}
export const font = (g, size, weight = 400) => { g.font = `${weight} ${size}px "Chizu", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`; };
function cut(g, text, w) { let t = String(text); if (g.measureText(t).width <= w) return t; while (t && g.measureText(t + '…').width > w) t = [...t].slice(0, -1).join(''); return t + '…'; }
/** 寫一行字；w 有給時，放不下就截斷 */
export function write(g, text, x, y, w, { size = 26, weight = 400, color = P.ink, align = 'left' } = {}) { font(g, size, weight); g.fillStyle = color; g.textAlign = align; g.fillText(w ? cut(g, text, w) : text, x, y); g.textAlign = 'left'; }
export function box(g, x, y, w, h, r, fill) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fillStyle = fill; g.fill(); }
export function line(g, x0, y0, x1, y1, color = P.hair, w = 2) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
export function dot(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); }
/** 左上角的大標題 */
export function title(g, text, sub, w) { write(g, text, M, M + 34, 0, { size: 64, weight: 700 }); if (sub) write(g, sub, w - M, M + 40, 0, { size: 26, color: P.faint, align: 'right' }); }
export const BRAND = '芝芝 CHIZU';
/** 一排星期 */
export const weekRow = (g, first, at, { size = 26, prefix = '', plain } = {}) => weekHead(first).forEach((d, k) => { const [x, y] = at(k); write(g, prefix + WEEK_ZH[d], x, y, 0, { size, color: plain ? P.faint : d > 5 ? P.red : P.soft, align: 'center' }); });

function taskBar(g, i, x, y, w, h, size) {
  const strong = toneOf(i)[1]; g.strokeStyle = strong; g.lineWidth = 2.5; g.beginPath(); g.arc(x + h / 2, y + h / 2, h * 0.28, 0, 7); g.stroke(); if (i.done) { g.fillStyle = strong; g.fill(); }
  write(g, i.title, x + h, y + h / 2, w - h, { size });
}
/** 一條日程。left、right：左右還有（跨到上一列或下一列）；room：名稱可以寫到多寬 */
export function bar(g, i, x, y, w, h, { left, right, room = w } = {}) {
  const [soft, strong] = toneOf(i), size = Math.min(26, h - 10); g.save(); if (i.done) g.globalAlpha = 0.6;
  if (i.type === 'due' || i.type === 'block') { taskBar(g, i, x, y, w, h, size); g.restore(); return; }
  if (i.tentative) { g.setLineDash([8, 6]); g.strokeStyle = strong; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2); g.setLineDash([]); } else box(g, x - (left ? 6 : 0), y, w + (left ? 6 : 0) + (right ? 6 : 0), h, left || right ? 0 : 8, i.wide ? strongOf(i) : soft);
  if (!i.wide) box(g, x + 6, y + 6, 5, h - 12, 2.5, strong);
  const time = !i.wide && i.s != null && w > 200 ? hhmm(i.s) + ' ' : '', x0 = x + (i.wide ? 12 : 20); if (time) write(g, time, x0, y + h / 2, 0, { size, color: P.soft });
  font(g, size); const tw = time ? g.measureText(time).width : 0; write(g, i.title, x0 + tw, y + h / 2, room - (x0 - x) - tw - 8, { size, weight: i.wide ? 600 : 400 }); g.restore();
}
