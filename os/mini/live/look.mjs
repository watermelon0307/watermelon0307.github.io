// 直播間畫出來的東西：攝影機的觀景窗、音量格、指針式音量表、沒有訊號的雪花。
import { h, svg } from '../../social/kit.mjs';

/** 觀景窗：四個角、中間的十字。o：{ tall 直的, off 還沒打開 } */
export const finder = (o, ...kids) => h('div.live-finder', { key: o.key, class: [o.tall && 'tall', o.off && 'off'] }, ...kids, h('i.c1', { 'aria-hidden': 'true' }), h('i.c2', { 'aria-hidden': 'true' }), h('i.c3', { 'aria-hidden': 'true' }), h('i.c4', { 'aria-hidden': 'true' }));

/** 一排音量格：十格，後兩格是紅的 */
export function bars() {
  const cells = Array.from({ length: 10 }, () => h('i')), el = h('div.live-bars', { keep: true, 'aria-hidden': 'true' }, cells); let was = -1;
  return { el, set(x) { const n = Math.round(Math.min(1, x * 1.25) * 10); if (n === was) return; was = n; cells.forEach((c, i) => c.classList.toggle('on', i < n)); } };
}

/** 指針式音量表：只有聲音的時候看它 */
export function vu() {
  const ticks = Array.from({ length: 21 }, (_, i) => { const a = (-48 + i * 4.8) * Math.PI / 180, r1 = 92, r2 = i % 5 ? 98 : 104; return `M${(Math.sin(a) * r1).toFixed(1)} ${(-Math.cos(a) * r1).toFixed(1)}L${(Math.sin(a) * r2).toFixed(1)} ${(-Math.cos(a) * r2).toFixed(1)}`; }), arc = (a, b, r) => { const p = (x) => `${(Math.sin(x * Math.PI / 180) * r).toFixed(1)} ${(-Math.cos(x * Math.PI / 180) * r).toFixed(1)}`; return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
  const hand = svg('path.hand', { d: 'M0 0V-101' }), el = h('div.live-vu', { keep: true, 'aria-hidden': 'true' }, svg('svg', { viewBox: '-96 -122 192 118' }, svg('path.arc', { d: arc(-48, 24, 92) }), svg('path.hot', { d: arc(24, 48, 92) }), svg('path.tk', { d: ticks.slice(0, 16).join('') }), svg('path.tk.hot', { d: ticks.slice(16).join('') }), hand, svg('circle', { r: 7 }))); let was = null;
  return { el, set(x) { const a = Math.round((-46 + Math.min(1, Math.sqrt(x) * 1.05) * 92) * 2) / 2; if (a === was) return; was = a; hand.setAttribute('transform', `rotate(${a})`); } };
}

/** 雪花：沒有訊號的畫面。靜止的一張，用同一組亂數畫 */
let snowURL = '';
export function snow() {
  if (!snowURL) { const c = document.createElement('canvas'); c.width = 160; c.height = 120; const g = c.getContext('2d'), im = g.createImageData(160, 120); let r = 7; for (let i = 0; i < im.data.length; i += 4) { r = (r * 16807) % 2147483647; const y = (i / 4 / 160) | 0, v = 26 + (r % 118) * (y % 34 < 5 ? 1.25 : .8); im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); snowURL = c.toDataURL(); }
  return h('i.live-snow', { 'aria-hidden': 'true', style: { backgroundImage: `url(${snowURL})` } });
}
