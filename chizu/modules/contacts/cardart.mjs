// 電子名片的圖：直接畫在畫布上，畫面看到的就是存出來的那一張。四種版型共用同一份資料。
import { titleOf } from '../../core/registry.mjs';
import { listOf, showPhone, val } from './data.mjs';

export const STYLES = [{ v: 'plain', label: '清爽', w: 1050, h: 600 }, { v: 'band', label: '色塊', w: 1050, h: 600 }, { v: 'big', label: '大字', w: 1050, h: 600 }, { v: 'tall', label: '直式', w: 900, h: 1350 }];
export const TONES = [['cheese', '起司'], ['caramel', '焦糖'], ['strawberry', '草莓'], ['taro', '芋頭'], ['sea', '海鹽'], ['matcha', '抹茶'], ['cocoa', '可可']];
export const SHOW = [['role', '職稱與公司'], ['phones', '電話'], ['emails', 'Email'], ['socials', '社群'], ['addresses', '地址'], ['note', '一句話'], ['qr', 'QR']];
export const sizeOf = (style) => STYLES.find((s) => s.v === style) || STYLES[0];

// 名片要拿去給別人看，顏色固定用淺色的那一套，不跟著現在的主題變
function paints(tone) {
  const el = document.createElement('i'); el.dataset.theme = 'card'; el.dataset.mode = 'light'; el.style.display = 'none'; document.body.append(el);
  const css = getComputedStyle(el), get = (n) => css.getPropertyValue(n).trim(), out = { paper: get('--surface'), ink: get('--ink'), ink2: get('--ink-2'), line: get('--line'), main: get('--' + tone), soft: get(`--${tone}-soft`), deep: get(`--${tone}-ink`), font: get('--f-ui') }; el.remove(); return out;
}
const setFont = (g, c, size, weight) => { g.font = `${weight} ${size}px ${c.font}`; };
/** 一行字：太長先縮小，再不行才截掉 */
function put(g, c, text, x, y, max, size, { weight = 400, min = size * 0.62, color = c.ink, align = 'left' } = {}) {
  let s = size, t = String(text); setFont(g, c, s, weight); while (g.measureText(t).width > max && s > min) { s -= 1; setFont(g, c, s, weight); }
  if (g.measureText(t).width > max) { while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); t += '…'; }
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); return s;
}
const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fillStyle = fill; g.fill(); };
/** QR 自己帶白邊：相機要看到留白才認得出範圍 */
function code(g, cells, x, y, side, ink, paper) {
  if (!cells) return; const n = cells.length, pad = Math.round(side * 0.05), k = (side - pad * 2) / n; if (paper) box(g, x, y, side, side, side * 0.07, paper); g.fillStyle = ink;
  cells.forEach((row, j) => row.forEach((on, i) => { if (on) { const a = Math.round(x + pad + i * k), b = Math.round(y + pad + j * k); g.fillRect(a, b, Math.round(x + pad + (i + 1) * k) - a, Math.round(y + pad + (j + 1) * k) - b); } }));
}
function face(g, c, d, x, y, r) {
  if (d.face) { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); const k = Math.max((2 * r) / d.face.width, (2 * r) / d.face.height), w = d.face.width * k, h = d.face.height * k; g.drawImage(d.face, x - w / 2, y - h / 2, w, h); g.restore(); return; }
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c.main; g.fill(); setFont(g, c, r * 0.95, 600); g.fillStyle = c.deep; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText([...d.name][0] || '', x, y + r * 0.05);
}
/** 要印上去的字 */
export function cardData(me, show) {
  const on = (k) => show.includes(k), socials = listOf(me.socials).slice(0, 2).map((s) => `${s.label && s.label !== '網站' ? s.label + ' ' : ''}${val(s).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}`);
  return { name: titleOf(me), role: on('role') ? [me.role, me.company].filter(Boolean).join('・') : '', note: on('note') ? me.note || '' : '', lines: [...(on('phones') ? listOf(me.phones).slice(0, 2).map((x) => showPhone(val(x))) : []), ...(on('emails') ? listOf(me.emails).slice(0, 1).map(val) : []), ...(on('socials') ? socials : []), ...(on('addresses') ? listOf(me.addresses).slice(0, 1).map(val) : [])] };
}
/** QR 裡只放有選到的欄位，沒選的不會被掃走 */
export const shared = (me, show) => ({ title: titleOf(me), ...(show.includes('role') && { role: me.role, company: me.company }), ...Object.fromEntries(['phones', 'emails', 'socials', 'addresses'].filter((k) => show.includes(k)).map((k) => [k, me[k]])) });

const DRAW = {
  plain(g, c, d, w, h) {
    box(g, 0, 0, w, h, 0, c.paper); box(g, 0, 0, 14, h, 0, c.main); const x = 78, qr = d.qr ? 196 : 0, room = w - x - 72;
    put(g, c, d.name, x, 158, room, 78, { weight: 600 }); if (d.role) put(g, c, d.role, x, 214, room, 31, { color: c.ink2 }); if (d.note) put(g, c, d.note, x, d.role ? 262 : 214, room, 26, { color: c.ink2 });
    d.lines.forEach((t, i) => put(g, c, t, x, h - 72 - (d.lines.length - 1 - i) * 42, room - (qr ? qr + 40 : 0), 28)); code(g, d.qr, w - 62 - qr, h - 62 - qr, qr, c.ink);
  },
  band(g, c, d, w, h) {
    box(g, 0, 0, w, h, 0, c.paper); box(g, 0, 0, 356, h, 0, c.soft); face(g, c, d, 178, h / 2, 104); const x = 418, qr = d.qr ? 172 : 0, room = w - x - 62;
    put(g, c, d.name, x, 152, room, 70, { weight: 600 }); if (d.role) put(g, c, d.role, x, 204, room, 29, { color: c.ink2 }); if (d.note) put(g, c, d.note, x, d.role ? 248 : 204, room, 25, { color: c.ink2 });
    d.lines.forEach((t, i) => put(g, c, t, x, h - 68 - (d.lines.length - 1 - i) * 40, room - (qr ? qr + 28 : 0), 26)); code(g, d.qr, w - 56 - qr, h - 58 - qr, qr, c.ink);
  },
  big(g, c, d, w, h) {
    box(g, 0, 0, w, h, 0, c.main); const x = 66, qr = d.qr ? 190 : 0; put(g, c, d.name, x - 6, 250, w - x * 2, 204, { weight: 700, color: c.deep, min: 80 }); if (d.role || d.note) put(g, c, d.role || d.note, x, 316, w - x * 2, 32, { weight: 500, color: c.deep });
    d.lines.forEach((t, i) => put(g, c, t, x, h - 66 - (d.lines.length - 1 - i) * 40, w - x * 2 - (qr ? qr + 36 : 0), 27, { weight: 500, color: c.deep })); code(g, d.qr, w - 60 - qr, h - 58 - qr, qr, c.ink, c.paper);
  },
  tall(g, c, d, w, h) {
    box(g, 0, 0, w, h, 0, c.soft); const mid = w / 2, side = d.qr ? 470 : 0; face(g, c, d, mid, 196, 108); put(g, c, d.name, mid, 398, w - 120, 74, { weight: 600, align: 'center' }); if (d.role) put(g, c, d.role, mid, 452, w - 120, 31, { color: c.ink2, align: 'center' });
    const top = d.role ? 506 : 456; code(g, d.qr, mid - side / 2, top, side, c.ink, c.paper); let y = side ? top + side + 74 : 600; for (const t of [d.note, ...d.lines].filter(Boolean).slice(0, 6)) { put(g, c, t, mid, y, w - 130, 30, { align: 'center' }); y += 48; }
  }
};
/** 畫一張名片。k 是放大倍數；字體還沒下載好會先等它 */
export async function drawCard(canvas, { data, style, tone, k = 1 }) {
  const { w, h } = sizeOf(style), c = paints(tone); try { await Promise.all([400, 600].map((n) => document.fonts.load(`${n} 40px ${c.font}`, [data.name, data.role, data.note, ...data.lines].join('')))); } catch { /* 離線時用裝置上的字 */ }
  canvas.width = w * k; canvas.height = h * k; const g = canvas.getContext('2d'); g.scale(k, k); DRAW[sizeOf(style).v](g, c, data, w, h); return canvas;
}
