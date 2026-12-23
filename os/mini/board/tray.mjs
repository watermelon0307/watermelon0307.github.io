// 牆下面那條工具盤：照片、便利貼、索引卡、色票、鉛字，各畫成真的東西。點一下貼到畫面中間，往上拖就貼在放手的地方。
import { h, svg } from '../../social/kit.mjs';
const S = (o, ...k) => svg('svg.brd-art', { viewBox: '0 0 48 44', 'aria-hidden': 'true', ...o }, k), P = (d, o) => svg('path', { d, ...o }), R = (x, y, w, hh, o) => svg('rect', { x, y, width: w, height: hh, ...o }), G = (t, ...k) => svg('g', { transform: t }, k);
const dim = { fill: '#1B2430', opacity: '.16' };   // lint-ok 內容美術：以下是畫出來的東西，不是介面顏色
export const ART = {
  photo: () => S({}, G('rotate(-10 17 24)', R(6, 9.6, 23, 27, dim), R(5, 8, 23, 27, { fill: '#F1EEE6' }), R(7.4, 10.4, 18.2, 17.4, { fill: '#C9BFA9' })), G('rotate(6 29 22)', R(16.8, 6.8, 26, 31, dim), R(15.8, 5, 26, 31, { fill: '#FCFBF7' }), R(18, 7.2, 21.6, 21, { fill: '#B4C8D8' }), P('M18 24.4l5.4-5 4.4 3.4 4.8-5.2 7 6.6v4H18z', { fill: '#6D89A2' }), svg('circle', { cx: 34.6, cy: 12.2, r: 2.3, fill: '#F6EBCF' }))),   // lint-ok 內容美術
  note: () => S({}, R(9, 9, 30, 30, dim), R(8.6, 8.4, 30, 29, { fill: '#E3CD82' }), R(8, 7.2, 30, 29, { fill: '#EAD68D' }), P('M7.4 6h30v23.4l-6.6 6.6H7.4z', { fill: '#F6E3A0' }), P('M37.4 29.4l-6.6 6.6v-5a1.6 1.6 0 0 1 1.6-1.6z', { fill: '#D9BF6C' }), P('M13 15.4h18M13 20.4h12', { stroke: '#7A6A34', 'stroke-width': '1.7', 'stroke-linecap': 'round', opacity: '.6', fill: 'none' })),   // lint-ok 內容美術
  link: () => S({}, G('rotate(-3 24 22)', R(4.8, 9.6, 40, 27, dim), R(4, 8, 40, 27, { fill: '#FBFAF5' }), P('M4 15.6h40', { stroke: '#C9736B', 'stroke-width': '1.1' }), P('M4 20.4h40M4 25h40M4 29.6h40', { stroke: '#A9C1D4', 'stroke-width': '.8' }), P('M8 12h15', { stroke: '#3A4656', 'stroke-width': '1.7', 'stroke-linecap': 'round' }), P('M34.4 13.6l4-4m-3.2 0h3.2v3.2', { stroke: '#3A4656', 'stroke-width': '1.4', fill: 'none', 'stroke-linecap': 'round' }))),   // lint-ok 內容美術
  color: () => S({}, ...[[-24, '#C98F73'], [-4, '#82AE95'], [16, '#6E8FB4']].map(([a, c]) => G('rotate(' + a + ' 24 42)', R(17, 7, 15, 33, dim), R(16.4, 5.6, 15, 33, { fill: '#FCFBF7', rx: 1 }), R(16.4, 5.6, 15, 21, { fill: c, rx: 1 }), P('M19 31h7M19 34.4h4.6', { stroke: '#7A828C', 'stroke-width': '1.1', 'stroke-linecap': 'round' })))),   // lint-ok 內容美術
  text: () => S({ class: 'ink' }, svg('text.sh', { x: 25.2, y: 36.4, 'text-anchor': 'middle' }, '文'), svg('text', { x: 24, y: 34.6, 'text-anchor': 'middle' }, '文'))
};
const NAMES = [['photo', '照片'], ['note', '便利貼'], ['link', '連結'], ['color', '色票'], ['text', '文字']];
/** 工具盤。use(種類, 事件|null)：事件有值＝拖出來放在那裡 */
export function tray(use) {
  let now = null; const root = (n) => n.closest('.so');
  const down = (k) => (e) => { if (e.button) return; const b = e.currentTarget; now = { k, id: e.pointerId, x: e.clientX, y: e.clientY, b }; try { b.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } };
  const move = (e) => { if (now?.id !== e.pointerId) return; const R0 = root(now.b), r = R0.getBoundingClientRect(), s = r.width / R0.offsetWidth || 1; if (!now.g) { if (now.y - e.clientY < 18) return; now.g = h('div.brd-carry', ART[now.k]()); R0.append(now.g); } now.g.style.transform = `translate3d(${(e.clientX - r.left) / s - 42}px, ${(e.clientY - r.top) / s - 66}px, 0) rotate(-3deg)`; };
  const up = (e) => { if (now?.id !== e.pointerId) return; const n = now; now = null; if (!n.g) return; n.g.remove(); n.b.__skip = true; setTimeout(() => { n.b.__skip = false; }, 60); if (e.type === 'pointerup' && e.clientY < n.b.getBoundingClientRect().top - 24) use(n.k, e); };
  return h('div.brd-tray', { key: 'tray', role: 'toolbar', 'aria-label': '貼東西上去' }, NAMES.map(([k, n]) => h('button', { key: k, 'data-no-press': '', onpointerdown: down(k), onpointermove: move, onpointerup: up, onpointercancel: up, onclick: (e) => { if (!e.currentTarget.__skip) use(k, null); } }, ART[k](), h('span', n))));
}
