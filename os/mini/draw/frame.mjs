// 裝框和落款。框是真的框的樣子：黑框有白卡紙、木框四邊接成斜角、掛軸有天杆地軸、不裝框就用紙膠帶貼著。
import { h, svg, face } from '../../social/kit.mjs';
import { rng } from './brush.mjs';

export const FRAMES = { tape: '紙膠帶', black: '黑框', oak: '木框', white: '白框', scroll: '掛軸' };
export const frameOf = (it) => (FRAMES[it?.data.frame] ? it.data.frame : 'tape');
/** 把一張畫放進框裡。inner 是畫（img 或 canvas），o：{ px 畫有多寬, kind, seals } */
export function framed(inner, { px = 160, kind = 'tape', seals = null, key } = {}) {
  const n = Math.round(px), t = { black: .034, oak: .05, white: .042 }[kind], bits = kind === 'tape' ? [h('i.tp.a'), h('i.tp.b')] : kind === 'scroll' ? [h('i.rod.a'), h('i.rod.b')] : null;
  return h('span.draw-fr', { key, class: kind, style: { '--px': n + 'px', '--f': t ? Math.max(5, Math.round(n * t)) + 'px' : '0px', '--m': Math.round(n * (kind === 'black' ? .11 : kind === 'white' ? .08 : 0)) + 'px' } }, h('span.win', inner, seals), bits);
}
/** 印章上的字：中文名字取最後兩個字，其他取頭文字 */
export function sealText(name) { const han = [...String(name || '').matchAll(/\p{Script=Han}/gu)].map((m) => m[0]); return han.length >= 2 ? han.slice(-2) : [han[0] || face(name || '？')]; }
const hash = (s) => { let n = 7; for (const c of String(s)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n; };
/** 邊緣有一點缺角的印：同一個人每次都一樣 */
function edge(w, hh, r) { const p = [], j = () => (r() - .5) * 2.6; const side = (x0, y0, x1, y1) => { const n = 9; for (let i = 0; i < n; i++) { const t = i / n; p.push([x0 + (x1 - x0) * t + j(), y0 + (y1 - y0) * t + j()]); } }; side(6, 3, w - 6, 3); side(w - 3, 6, w - 3, hh - 6); side(w - 6, hh - 3, 6, hh - 3); side(3, hh - 6, 3, 6); return p; }
const SEAL = '#B4382B';
/** 印章（SVG）。id 決定長相：有人是白文（紅底白字），有人是朱文（紅框紅字） */
export function seal(name, id, props = {}) {
  const t = sealText(name), r = rng(hash(id)), w = 100, hh = t.length > 1 ? 156 : 100, line = hash(id) % 2 === 1, d = 'M' + edge(w, hh, r).map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z';
  return svg('svg', { viewBox: `0 0 ${w} ${hh}`, 'data-so': '', role: 'img', 'aria-label': name + '的印章', class: 'draw-seal', ...props }, svg('path', line ? { d, fill: 'none', stroke: SEAL, 'stroke-width': 7 } : { d, fill: SEAL }), t.map((c, i) => svg('text', { x: 50, y: (t.length > 1 ? 62 : 77) + i * 66, 'text-anchor': 'middle', 'font-size': t.length > 1 ? 66 : 72, 'font-weight': 700, fill: line ? SEAL : '#FBF3EC', style: { fontFamily: 'var(--serif)' }, 'data-no-hans': '' }, c)));
}
/** 印章畫在匯出的圖上：(x, y) 是中心，s 是寬 */
export function stampOn(g, name, id, x, y, s) {
  const t = sealText(name), r = rng(hash(id)), k = s / 100, hh = t.length > 1 ? 156 : 100, line = hash(id) % 2 === 1; g.save(); g.translate(x - s / 2, y - (hh * k) / 2); g.scale(k, k); g.beginPath(); edge(100, hh, r).forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath();
  if (line) { g.strokeStyle = SEAL; g.lineWidth = 7; g.stroke(); } else { g.fillStyle = SEAL; g.fill(); } const f = getComputedStyle(document.querySelector('.so') || document.body).getPropertyValue('--serif') || 'serif'; g.fillStyle = line ? SEAL : '#FBF3EC'; g.textAlign = 'center'; g.font = `700 ${t.length > 1 ? 66 : 72}px ${f}`; t.forEach((c, i) => g.fillText(c, 50, (t.length > 1 ? 62 : 77) + i * 66)); g.restore();
}
/** 蓋過的印：[{ p, x, y }]（單位座標，中心） */
export const sealsOf = (it) => Object.entries(it?.data || {}).filter(([k, v]) => /^S[0-9a-f]{8}$/.test(k) && v?.p).map(([, v]) => v);
export const SEAL_W = 74;
/** 疊在畫上的印章們 */
export const sealLayer = (app, it, z) => sealsOf(it).map((v) => seal(app.room.nameOf(v.p), v.p, { key: 'seal' + v.p, style: { position: 'absolute', width: (SEAL_W / z.w) * 100 + '%', left: (v.x / z.w) * 100 + '%', top: (v.y / z.h) * 100 + '%', transform: 'translate(-50%,-50%)' } }));
