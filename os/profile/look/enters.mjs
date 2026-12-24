// 進場：對方在聊天室裡的時候，我打開聊天會看到的那一下。八種，都是紙、葉、光、水這類小東西。
// 動作 1.2 秒內做完，字再多停一下才淡掉；不擋點按；動畫只動位置、大小、透明度。長相在 os/link/skin.css（sk-e-）。
import { h, svg } from '../../social/dom.mjs';

const S = (box, ...kids) => svg('svg', { viewBox: box, 'aria-hidden': 'true', 'data-so': '' }, ...kids), P = (d, cls) => svg('path', { d, class: cls });
const TORN = 'M0 0H232V49l-7-3-8 4-9-4-7 3-10-3-8 4-9-3-7 2-10-4-9 4-7-2-9 3-8-4-9 3-8-2-9 4-8-3-9 3-8-4-9 3-7-2-9 4-9-4-8 3-9-3-6 2-9-3z';
const words = (name, text) => h('p', h('bdi', { 'data-no-hans': '' }, name), h('span', text));
const SHAPES = {
  slip: (w) => [h('i.a', S('0 0 232 54', P(TORN, 'f'))), h('i.b'), w],
  leaf: (w) => [h('i.b'), h('i.a', S('0 0 54 40', P('M2 33C8 13 25 2 52 3 50 24 33 38 12 33 8 34 5 36 2 39z', 'f'), P('M3 38C14 28 28 17 45 8M17 27c-1-6 1-11 4-15M26 21c-1-4 1-8 4-11M19 26c5 1 10 0 14-3M29 19c4 1 8 0 11-3', 'l'))), w],
  ticket: (w) => [h('i.a', S('0 0 244 58', P('M8 0H182a6 6 0 0 0 12 0H236a8 8 0 0 1 8 8V50a8 8 0 0 1-8 8H194a6 6 0 0 0-12 0H8a8 8 0 0 1-8-8V8A8 8 0 0 1 8 0z', 'f'), P('M188 11V48', 'd'), P('M8 7H176V51H8z', 'l'))), h('i.b'), h('i.c'), w],
  ink: (w) => [h('i.a', S('0 0 250 84', P('M22 45C14 30 34 18 60 17 82 6 122 5 150 12c26-4 62 3 74 20 14 16 2 33-22 37-22 9-62 10-92 6-36 6-78-4-88-30z', 'f'))), h('i.b', S('0 0 250 84', P('M12 20a4 4 0 1 0 .1 0zM236 66a5.5 5.5 0 1 0 .1 0zM222 12a2.5 2.5 0 1 0 .1 0zM28 72a3 3 0 1 0 .1 0zM246 40a2 2 0 1 0 .1 0z', 'f'))), w],
  light: (w) => [h('i.a', S('0 0 262 84', P('M26 3H176L158 44H8zM182 3H250L232 44H164zM6 49H156L141 81H-8zM162 49H230L215 81H147z', 'f'), P('M243 84C232 70 224 56 221 38M221 38c-8-3-11-9-10-17 8 2 11 9 10 17zM223 46c4-7 10-10 17-8-2 7-9 11-17 8zM225 55c-9 0-15-4-18-11 9-1 15 4 18 11zM230 65c3-8 9-11 17-10-1 8-8 12-17 10zM233 70c-8 2-15-1-20-7 8-3 16 0 20 7z', 'h'))), w],
  plane: (w) => [h('i.b', h('i', S('0 0 230 34', P('M2 30C60 34 120 28 226 4', 'd')))), h('i.a', S('0 0 46 34', P('M1 15L45 1 28 32 19 21z', 'f'), P('M45 1L19 21 17 32 24 25z', 'g'), P('M1 15L45 1 28 32 19 21zM45 1L19 21 17 32 24 25', 'l'))), w],
  stamp: (w, day) => [h('i.a', S('0 0 112 66', P('M33 3a30 30 0 1 0 .1 0zM33 10a23 23 0 1 0 .1 0z', 'l'), P('M68 22c7-5 12 5 19 0s12 5 19 0M70 33c7-5 12 5 19 0s12 5 19 0M68 44c7-5 12 5 19 0s12 5 19 0', 'l'), svg('text', { x: 33, y: 38, 'text-anchor': 'middle' }, day))), w],
  ripple: (w) => [h('i.a'), h('i.b'), h('i.c'), w]
};
export const ENTERS = [{ k: 'slip', name: '紙條' }, { k: 'leaf', name: '落葉' }, { k: 'ticket', name: '剪票' }, { k: 'ink', name: '墨痕' }, { k: 'light', name: '窗光' }, { k: 'plane', name: '紙飛機' }, { k: 'stamp', name: '郵戳' }, { k: 'ripple', name: '水波' }];
export const DEFAULT_WORDS = '來了';
/** 小小的一個記號：分頁列上看得出現在用的是哪一種 */
const MARK = { slip: ['0 0 60 44', P('M3 9H57V35l-4-2-5 3-6-3-5 3-6-2-6 2-5-3-6 3-5-3-6 2z', 'f'), P('M20 4 41 2 42 12 21 14z', 'h')], ticket: ['0 0 60 44', P('M3 9H39a4 4 0 0 0 8 0H57V35H47a4 4 0 0 0-8 0H3z', 'f'), P('M43 17V28', 'd'), P('M10 17H32M10 23H26', 'l')], ink: ['0 0 60 44', P('M5 24C3 14 13 12 21 10 30 4 43 7 48 13c9 3 8 14 1 18-6 8-20 9-28 6C12 37 6 32 5 24z', 'k'), P('M55 38a2 2 0 1 0 .1 0zM6 7a1.6 1.6 0 1 0 .1 0z', 'k')], light: ['0 0 60 44', P('M14 5H33L28 21H9zM37 5H55L50 21H32zM8 24H27L22 39H3zM31 24H49L44 39H26z', 'f')], stamp: ['0 0 60 44', P('M21 6a15 15 0 1 0 .1 0zM21 11a10 10 0 1 0 .1 0z', 'l'), P('M39 14c4-3 6 3 10 0s6 3 9 0M41 21c4-3 6 3 10 0s5 2 7 0M39 28c4-3 6 3 10 0s6 3 9 0', 'l')], ripple: ['0 0 60 44', P('M30 6C14 6 3 13 3 22s11 16 27 16 27-7 27-16S46 6 30 6zM30 12c-11 0-19 4-19 10s8 10 19 10 19-4 19-10-8-10-19-10zM30 18c-6 0-10 1-10 4s4 4 10 4 10-1 10-4-4-4-10-4z', 'l')] };
export function mark(k) { const s = MARK[k]; return h('i.sk-em', { class: 'sk-e-' + k, 'aria-hidden': 'true' }, s ? S(...s.map((x) => (typeof x === 'string' ? x : x.cloneNode(true)))) : [...SHAPES[k](null).find((x) => x?.className === 'a').childNodes]); }
export const enterOf = (k) => ENTERS.find((e) => e.k === k);
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** 畫一次進場。still＝不動的樣子（預覽縮圖、減少動態效果時的預覽） */
export function entrance(cfg, name, { still = false } = {}) {
  const k = SHAPES[cfg?.k] ? cfg.k : 'slip', d = new Date();
  return h('div.sk-e', { class: ['sk-e-' + k, still && 'still'], role: still ? undefined : 'status', 'data-audit': 'off' }, SHAPES[k](words(name, cfg?.t || DEFAULT_WORDS), d.getMonth() + 1 + '.' + String(d.getDate()).padStart(2, '0')));
}
/** 在 host 裡播一次，播完自己拿掉 */
export function play(host, cfg, name, ms = 2700) { const el = entrance(cfg, name); host.append(el); setTimeout(() => el.classList.add('bye'), ms - 320); setTimeout(() => el.remove(), ms); return el; }
