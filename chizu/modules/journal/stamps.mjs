// 印章。直接畫在畫布上：線和字畫好以後，用雜訊擦掉一點點，墨就會有深有淺。畫面和匯出是同一段程式。
import { rng, seedOf, clamp } from './draw.mjs';
import { texture } from './papers.mjs';
import { toDate, WEEK } from '../../core/time.mjs';

const EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], p2 = (n) => String(n).padStart(2, '0');
const SERIF = "'JN Elite','Songti TC','Noto Serif TC','Noto Serif CJK TC',serif", SANS = "'JN Jost','Noto Sans TC','PingFang TC',sans-serif", HAN = "'Songti TC','Noto Serif TC','Noto Serif CJK TC',serif";
const ring = (c, x, y, r, w) => { c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }, rect = (c, x, y, w, h, l) => { c.lineWidth = l; c.strokeRect(x, y, w, h); };
const say = (c, s, x, y, size, font = SERIF, { w = 400, max, ls = 0 } = {}) => { c.font = `${w} ${size}px ${font}`; if (max) { const m = c.measureText(s).width; if (m > max) c.font = `${w} ${(size * max) / m}px ${font}`; } if ('letterSpacing' in c) c.letterSpacing = ls + 'px'; c.fillText(s, x + ls / 2, y); if ('letterSpacing' in c) c.letterSpacing = '0px'; };
/** 沿著圓弧寫字；up＝字的頭朝外（上半圈） */
function arc(c, s, x, y, r, size, { up = true, font = SERIF, mid = up ? -Math.PI / 2 : Math.PI / 2, gap = 1.2 } = {}) { c.font = `${size}px ${font}`; const ws = [...s].map((k) => c.measureText(k).width + gap), all = ws.reduce((a, b) => a + b, 0), k = Math.min(1, (Math.PI * 1.15 * r) / all); let a = mid - (up ? 1 : -1) * ((all * k) / r / 2); [...s].forEach((ch, i) => { const q = (ws[i] * k) / r; a += ((up ? 1 : -1) * q) / 2; c.save(); c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); c.rotate(a + (up ? Math.PI / 2 : -Math.PI / 2)); c.scale(k, 1); c.fillText(ch, 0, size * 0.34); c.restore(); a += ((up ? 1 : -1) * q) / 2; }); }
const wavy = (c, x, y, w, n, gap, amp = 2.4) => { c.lineWidth = 1.3; for (let i = 0; i < n; i++) { c.beginPath(); for (let k = 0; k <= w; k += 2) c.lineTo(x + k, y + i * gap + Math.sin(k / 6.4) * amp); c.stroke(); } };
const shape = (c, d, w, h, box = 48) => { c.save(); c.scale(w / box, h / box); c.fill(new Path2D(d)); c.restore(); };
// kind：date 會自動帶那一頁的日期、text 可以改字、pic 圖案
export const STAMPS = [
  { id: 'round', name: '圓日期章', kind: 'date', w: 92, h: 92, text: '手帳', draw: (c, w, h, o) => { ring(c, 46, 46, 43, 2); ring(c, 46, 46, 30, 1); arc(c, o.text || '手帳', 46, 46, 33.4, 9.5, {}); arc(c, '・' + o.y + '・', 46, 46, 39.8, 8.5, { up: false }); c.lineWidth = 1; c.beginPath(); c.moveTo(18.5, 35); c.lineTo(73.5, 35); c.moveTo(18.5, 57); c.lineTo(73.5, 57); c.stroke(); say(c, `${o.d} ${o.mon}`, 46, 51.6, 16.5, SERIF, { max: 50 }); say(c, '週' + o.wd, 46, 68, 9, HAN); say(c, o.en, 46, 31, 8, SERIF); } },
  { id: 'post', name: '郵戳', kind: 'date', w: 148, h: 78, text: 'CHIZU', draw: (c, w, h, o) => { wavy(c, 74, 22, 70, 5, 9); c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(39, 39, 38, 0, 7); c.fill(); c.restore(); ring(c, 39, 39, 36, 1.8); ring(c, 39, 39, 23, 0.9); arc(c, o.text || 'CHIZU', 39, 39, 26, 9.5); arc(c, o.y, 39, 39, 32.6, 8.5, { up: false }); say(c, o.mon, 39, 33, 9); say(c, o.d, 39, 48.5, 16); } },
  { id: 'due', name: '還書章', kind: 'date', w: 122, h: 34, draw: (c, w, h, o) => { say(c, `${o.d} ${o.mon} ${o.y}`, 61, 24.5, 19, SERIF, { max: 112, ls: 1 }); } },
  { id: 'recv', name: '收件章', kind: 'date', w: 104, h: 62, text: '收到了', draw: (c, w, h, o) => { rect(c, 1.5, 1.5, 101, 59, 2.4); rect(c, 5, 5, 94, 52, 0.8); say(c, o.text || '收到了', 52, 21, 12.5, HAN, { w: 700, max: 86, ls: 2 }); c.fillRect(5, 27, 94, 1); say(c, `${o.y}.${o.mm}.${o.dd}`, 52, 46.5, 15.5, SERIF, { max: 86 }); } },
  { id: 'big', name: '大數字', kind: 'date', w: 78, h: 78, draw: (c, w, h, o) => { say(c, o.d, 39, 54, 60, SERIF); say(c, `${o.mon}・${o.en}`, 39, 73, 10, SERIF, { ls: 1 }); } },
  { id: 'days', name: '七天', kind: 'date', w: 132, h: 30, draw: (c, w, h, o) => { ['一', '二', '三', '四', '五', '六', '日'].forEach((s, i) => { const x = 13 + i * 17.7; if (s === o.wd) { c.beginPath(); c.arc(x, 15, 9, 0, 7); c.fill(); c.save(); c.globalCompositeOperation = 'destination-out'; say(c, s, x, 19.2, 11.5, HAN, { w: 700 }); c.restore(); } else say(c, s, x, 19.2, 11.5, HAN); }); } },
  { id: 'seal', name: '方章', kind: 'text', w: 54, h: 54, text: '起司', square: true, draw: (c, w, h, o) => { const r = rng(5); c.beginPath(); for (const [x, y] of [[2, 3], [27, 1.5], [52, 2], [53, 28], [51.5, 52], [26, 53], [2.5, 51.5], [1.5, 26]]) c.lineTo(x + r(), y + r()); c.closePath(); c.fill(); c.save(); c.globalCompositeOperation = 'destination-out'; seal(c, o.text || '起司', 5, 5, 44, 44); c.restore(); } },
  { id: 'seal2', name: '細框方章', kind: 'text', w: 54, h: 54, text: '我的日子', square: true, draw: (c, w, h, o) => { rect(c, 2.5, 2.5, 49, 49, 2.2); seal(c, o.text || '我的日子', 6, 6, 42, 42); } },
  { id: 'gourd', name: '長方章', kind: 'text', w: 30, h: 66, text: '平安', draw: (c, w, h, o) => { c.beginPath(); c.roundRect ? c.roundRect(2, 2, 26, 62, 13) : c.rect(2, 2, 26, 62); c.lineWidth = 2; c.stroke(); const t = [...(o.text || '平安')].slice(0, 4), s = Math.min(17, 48 / t.length); t.forEach((k, i) => say(c, k, 15, 33 + (i - (t.length - 1) / 2) * s + s * 0.36, s * 0.94, HAN, { w: 700 })); } },
  { id: 'oval', name: '橢圓章', kind: 'text', w: 112, h: 58, text: '今天很好', draw: (c, w, h, o) => { for (const [a, b, l] of [[54, 27, 2], [49, 22, 0.8]]) { c.lineWidth = l; c.beginPath(); c.ellipse(56, 29, a, b, 0, 0, 7); c.stroke(); } say(c, o.text || '今天很好', 56, 34.5, 16, HAN, { w: 700, max: 84, ls: 1.5 }); } },
  { id: 'bar', name: '長條章', kind: 'text', w: 128, h: 32, text: '記得這件事', draw: (c, w, h, o) => { rect(c, 1.5, 1.5, 125, 29, 1.8); say(c, o.text || '記得這件事', 64, 21.5, 14.5, HAN, { w: 700, max: 112, ls: 2 }); } },
  { id: 'circle', name: '圓字章', kind: 'text', w: 64, h: 64, text: '讚', draw: (c, w, h, o) => { ring(c, 32, 32, 30, 2.2); const t = o.text || '讚'; if ([...t].length <= 2) say(c, t, 32, [...t].length > 1 ? 40 : 44, [...t].length > 1 ? 23 : 34, HAN, { w: 700 }); else { arc(c, t, 32, 32, 19.5, 11, { font: HAN }); say(c, '★', 32, 37, 14, SANS); } } },
  ...[['paw', '貓掌', 'M24 22C15 22 9 30 11 37C13 43 19 41 24 41S35 43 37 37C39 30 33 22 24 22ZM9 17a4.500 5.500 0 1 0 .1 0ZM18 7a4.700 6 0 1 0 .1 0ZM30 7a4.700 6 0 1 0 .1 0ZM39 17a4.500 5.500 0 1 0 .1 0Z'], ['cheese', '起司', 'M4 27L32 9C39 10 44 16 44 25V27ZM4 30H44V40H4Z'], ['heart', '愛心', 'M24 42C8 31 3 23 6.500 14C9.500 6.500 20 6.500 24 16C28 6.500 38.500 6.500 41.500 14C45 23 40 31 24 42Z'], ['leaf', '葉子', 'M24 44V30C12 30 6 20 8 6C20 6 26 14 24.500 26C27 18 34 13 42 14C43 26 36 33 25.500 32.500V44Z'], ['cup', '咖啡', 'M8 18H36V22H38a6 6 0 0 1 0 12H35.500A10 10 0 0 1 26 41H18A10 10 0 0 1 8 31ZM36 25V31H38a3 3 0 0 0 0-6ZM15 14C12 11 18 9 15 5L17 5C21 9 15 11 18 14ZM25 14C22 11 28 9 25 5L27 5C31 9 25 11 28 14Z'], ['star', '星星', 'M24 4L30 17.500L44 19L33.500 28.500L36.500 43L24 35.500L11.500 43L14.500 28.500L4 19L18 17.500Z']].map(([id, name, d]) => ({ id, name, kind: 'pic', w: 40, h: 40, draw: (c, w, h) => shape(c, d, w, h) }))
];
// 印章裡的字：兩字直排、三四字排成兩欄，由右到左
function seal(c, text, x, y, w, h) { const t = [...text.replace(/\s/g, '')].slice(0, 9), cols = t.length <= 3 ? 1 : t.length <= 6 ? 2 : 3, rows = Math.ceil(t.length / cols), cw = w / cols, ch = h / rows; c.textAlign = 'center'; t.forEach((k, i) => { const a = Math.floor(i / rows), b = i % rows, s = Math.min(cw, ch) * 0.98; c.save(); c.translate(x + w - cw * (a + 0.5), y + ch * (b + 0.5)); c.scale(clamp(cw / s, 0.8, 1.5), clamp(ch / s, 0.8, 1.35)); c.font = `700 ${s}px ${HAN}`; c.fillText(k, 0, s * 0.36); c.restore(); }); }
const byId = new Map(STAMPS.map((s) => [s.id, s]));
export const stampOf = (id) => byId.get(id) || STAMPS[0];
export const INKS = ['#B8433A', '#2F4C6B', '#5C6B3A', '#6B4A35', '#2E2A27', '#A0607F'];
/** 日期章要用的字 */
export function stampDate(date) { const d = toDate(date) || new Date(); return { d: String(d.getDate()), dd: p2(d.getDate()), mm: p2(d.getMonth() + 1), y: String(d.getFullYear()), mon: EN[d.getMonth()], wd: WEEK[d.getDay()], en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()] }; }
/** 畫一個章。w、h 是在紙上的大小，k 是一單位幾個像素 */
export async function drawStamp(canvas, el, date, k) {
  const s = stampOf(el.s), W = Math.max(1, Math.round(el.w * k)), H = Math.max(1, Math.round(el.h * k)); canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d'), o = { text: el.text, ...stampDate(date) };
  await Promise.all([document.fonts?.load("16px 'JN Elite'", 'ABC123').catch(() => {}), document.fonts?.load(`700 16px 'Noto Serif TC'`, el.text || '一').catch(() => {})]);
  const paint = () => { c.setTransform(W / s.w, 0, 0, H / s.h, 0, 0); c.clearRect(0, 0, s.w, s.h); c.fillStyle = c.strokeStyle = el.color || INKS[0]; c.textAlign = 'center'; c.lineJoin = 'round'; s.draw(c, s.w, s.h, o); };
  paint();
  const t = await texture('worn').catch(() => null); if (!t) return;
  const r = rng(seedOf(el.id || el.s)); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-out';
  const q = k * 1.5; c.save(); c.translate(-r() * 60 * k, -r() * 60 * k); c.scale(q / 2, q / 2); c.fillStyle = c.createPattern(t.canvas, 'repeat'); c.globalAlpha = 0.62; c.fillRect(0, 0, (W * 2) / q + 300, (H * 2) / q + 300); c.restore();
  // 沒壓實的那一角淡一點
  const a = r() * 6.3, g = c.createRadialGradient(W / 2 + Math.cos(a) * W * 0.5, H / 2 + Math.sin(a) * H * 0.5, 0, W / 2 + Math.cos(a) * W * 0.5, H / 2 + Math.sin(a) * H * 0.5, Math.max(W, H) * 0.62); g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
}
