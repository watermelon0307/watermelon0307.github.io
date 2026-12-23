// 把程式畫成一張圖。顏色固定兩套，不跟著主題走：圖會離開這個 App，貼到哪裡都要清楚。
import { highlight } from '../../editor/blocks/tokens.mjs';

export const BACKS = [{ id: 'cheese', name: '起司', color: '#f3d98b' }, { id: 'milk', name: '奶茶', color: '#e4d3bf' }, { id: 'taro', name: '芋頭', color: '#d8cdea' }, { id: 'matcha', name: '抹茶', color: '#cddcbd' }, { id: 'sea', name: '海鹽', color: '#c5dae4' }, { id: 'none', name: '不要底色', color: '' }];
const LIGHT = { card: '#fffdf9', ink: '#3a332b', dim: '#a3988a', k: '#7f55b0', s: '#4d7a36', c: '#9a8f80', n: '#ad5c17', v: '#ad5c17', f: '#2b6d8c', t: '#b04560', a: '#2b6d8c', h: '#ad5c17', i: '#4d7a36', d: '#b04560' };
const DARK = { card: '#26221e', ink: '#f0e9df', dim: '#8d8274', k: '#f3c969', s: '#a9cf94', c: '#94897b', n: '#f0b98a', v: '#f0b98a', f: '#97c3e6', t: '#f0a3a0', a: '#97c3e6', h: '#f3c969', i: '#a9cf94', d: '#f0a3a0' };
export const MAX = 120;
const SIZE = 26, LINE = 44, WIDE = 1500, PAD = 72, IN = 48;

/** 太長的一行往下折，折下去的不再標行號 → [{ no, cells:[[類別, 文字, x]] }] */
export function wrapLines(lines, widthOf, wide) {
  const rows = []; lines.slice(0, MAX).forEach((l, i) => {
    let x = 0, cells = [], no = i + 1; const push = () => { rows.push({ no, cells }); cells = []; x = 0; no = 0; };
    for (const [c, t] of l) { let from = x, buf = ''; for (const ch of t.replace(/\t/g, '  ')) { const w = widthOf(ch); if (x + w > wide && x > 0) { if (buf) cells.push([c, buf, from]); push(); buf = ''; from = 0; } buf += ch; x += w; } if (buf) cells.push([c, buf, from]); }
    push();
  }); return rows;
}
/** 畫好的 canvas；cut 是沒畫進去的行數 */
export async function paint({ code, lang, title = '', back = 'cheese', dark = false, numbers = true }) {
  const mono = `${SIZE}px "JetBrains Mono", ui-monospace, Menlo, Consolas, "Noto Sans TC", monospace`, sans = `500 24px "Noto Sans TC", system-ui, sans-serif`; await Promise.all([mono, sans].map((f) => document.fonts?.load?.(f, 'a' + (title || '字')).catch(() => {})));
  const P = dark ? DARK : LIGHT, base = BACKS.find((b) => b.id === back)?.color, c = document.createElement('canvas'), g = c.getContext('2d'), seen = new Map(), all = highlight(code.replace(/\s+$/, ''), lang); g.font = mono; const w = (ch) => { if (!seen.has(ch)) seen.set(ch, g.measureText(ch).width); return seen.get(ch); };
  const gut = numbers && all.length > 1 ? w('0') * String(Math.min(all.length, MAX)).length + 30 : 0, rows = wrapLines(all, w, WIDE), most = Math.max(560, ...rows.map((r) => { const e = r.cells.at(-1); return e ? e[2] + [...e[1]].reduce((n, ch) => n + w(ch), 0) : 0; })), pad = base ? PAD : 2, head = title ? 62 : 0;
  const W = Math.ceil(most + gut + IN * 2), H = Math.ceil(rows.length * LINE + head + IN * 2 - 10), k = Math.min(1, Math.sqrt(16e6 / ((W + pad * 2) * (H + pad * 2)))); c.width = Math.round((W + pad * 2) * k); c.height = Math.round((H + pad * 2) * k); g.scale(k, k);   // 太大的圖 iPhone 畫不出來，等比縮小
  if (base) { g.fillStyle = base; g.fillRect(0, 0, W + pad * 2, H + pad * 2); g.shadowColor = 'rgba(70,50,20,.2)'; g.shadowBlur = 44 * k; g.shadowOffsetY = 14 * k; }
  g.fillStyle = P.card; g.beginPath(); if (g.roundRect) g.roundRect(pad, pad, W, H, 24); else g.rect(pad, pad, W, H); g.fill(); g.shadowColor = 'transparent'; g.textBaseline = 'middle';
  if (title) { g.font = sans; g.fillStyle = P.dim; let t = title; while (t && g.measureText(t).width > W - IN * 2) t = [...t].slice(0, -2).join('') + '…'; g.fillText(t, pad + IN, pad + IN + 12); }
  g.font = mono; rows.forEach((r, i) => { const y = pad + IN + head + i * LINE + LINE / 2 - 5; if (gut && r.no) { g.fillStyle = P.dim; g.textAlign = 'right'; g.fillText(String(r.no), pad + IN + gut - 30, y); g.textAlign = 'left'; } for (const [cls, t, x] of r.cells) { g.fillStyle = P[cls] || P.ink; let at = pad + IN + gut + x; for (const ch of t) { g.fillText(ch, at, y); at += w(ch); } } });   // 一個字一個字畫：連字會把 >= 畫成別的樣子
  return { canvas: c, cut: Math.max(0, all.length - MAX) };
}
export const toPng = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('這張圖太大，這台裝置畫不出來。'))), 'image/png'));
