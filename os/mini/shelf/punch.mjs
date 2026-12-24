// 剪票鉗：以前的列車長每個人的鉗子形狀都不一樣，看洞就知道是誰剪的。這裡一個人一種形狀，分數就剪在票上的 1 到 10。
//   punch('clover', size)            一個形狀（<svg>）
//   shapeOf(room, pid)               這個人的形狀：照 id 固定，同一個聊天室裡盡量不重複
//   strip({ who, r, shape, … })      一排數字，剪過的地方是洞。o.set 給了就能自己滑、自己剪
import { h, svg, avatar } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { seedOf } from './poster.mjs';

// 24×24，中心在 12,12
export const SHAPES = {
  round: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Z',
  square: 'M4.4 4.4h15.2v15.2H4.4Z',
  diamond: 'M12 2.2L21.8 12L12 21.8L2.2 12Z',
  clover: 'M12 2.6a4.6 4.6 0 0 1 4.3 6.2a4.6 4.6 0 1 1-2.5 8l1.4 4.4H8.8l1.4-4.4a4.6 4.6 0 1 1-2.5-8A4.6 4.6 0 0 1 12 2.6Z',
  moon: 'M15.8 3.2A9.4 9.4 0 1 0 15.8 20.8A10.6 10.6 0 0 1 15.8 3.2Z',
  star: 'M12 2l2.9 6.6l7.1.7l-5.4 4.8l1.6 7L12 17.4L5.8 21.1l1.6-7L2 9.3l7.1-.7Z',
  drop: 'M12 2.2C15.8 7.2 19 10.8 19 14.7a7 7 0 0 1-14 0C5 10.8 8.2 7.2 12 2.2Z',
  fish: 'M2.2 12C6 6.2 12.6 5.6 16.6 10.2L21.8 6.4V17.6L16.6 13.8C12.6 18.4 6 17.8 2.2 12Z',
  cross: 'M8.6 3h6.8v5.6H21v6.8h-5.6V21H8.6v-5.6H3V8.6h5.6Z',
  bell: 'M12 2.6c4 0 6 3 6 6.6c0 4.4 1.4 6 3.2 7.6v1.4H2.8v-1.4C4.6 15.2 6 13.6 6 9.2c0-3.6 2-6.6 6-6.6ZM9.4 19.4h5.2a2.6 2.6 0 0 1-5.2 0Z',
  leaf: 'M4 20C2.6 10 8.6 3 21 3C21.4 15 14.6 21.4 6.8 18.6L5 20.8Z',
  arrow: 'M12 2.4L21.4 12H16v9.6H8V12H2.6Z'
};
export const NAMES = { round: '圓', square: '方', diamond: '菱形', clover: '三葉草', moon: '月', star: '星', drop: '水滴', fish: '魚', cross: '十字', bell: '鐘', leaf: '葉', arrow: '箭頭' };
const KEYS = Object.keys(SHAPES);
export const punch = (key, size = 18, cls) => svg('svg', { class: cls, viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: SHAPES[key] || SHAPES.round }));

export function shapeOf(room, who) {
  const mine = who === room.me?.id && prefs.peek('shelf.punch'); if (mine && SHAPES[mine]) return mine;
  const used = new Map(); for (const p of [...room.people].sort((a, b) => (a.id < b.id ? -1 : 1))) { let i = seedOf(p.id) % KEYS.length; for (let k = 0; k < KEYS.length && used.has(KEYS[i]); k++) i = (i + 1) % KEYS.length; if (used.size >= KEYS.length) used.clear(); used.set(KEYS[i], p.id); if (p.id === who) return KEYS[i]; }
  return KEYS[seedOf(who) % KEYS.length];
}
export const setShape = (key) => prefs.set('shelf.punch', key, 0);

/** 一排 1–10。o：{ key, person, name, r, shape, cover（還蓋著時寫的字）, open（剛翻開，放一次動畫）, set(n) 我正在挑, note } */
export function strip(o) {
  const r = o.r || 0, pick = (e, el) => { const b = el.getBoundingClientRect(); return Math.min(10, Math.max(1, Math.ceil((e.clientX - b.left) / b.width * 10))); };
  const cells = Array.from({ length: 10 }, (_, i) => h('i', { key: i, class: i + 1 === r && 'on' }, i + 1 === r ? punch(o.shape, 22, 'watch-hole') : String(i + 1)));
  return h('div.watch-strip', { key: o.key, class: [o.set && 'live', o.fell && 'fell', o.cover && 'shut', o.open && 'opened'] },
    o.person && avatar(o.person, 28),
    o.set ? h('div.watch-nums', { role: 'slider', tabindex: 0, 'aria-label': o.name + '的分數', 'aria-valuemin': 1, 'aria-valuemax': 10, 'aria-valuenow': r || undefined, 'aria-valuetext': r ? r + ' 分' : '還沒選',
      onpointerdown: (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); o.set(pick(e, e.currentTarget)); }, onpointermove: (e) => { if (e.buttons) { const n = pick(e, e.currentTarget); if (n !== r) o.set(n); } },
      onkeydown: (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); o.set(Math.min(10, Math.max(1, (r || (d > 0 ? 0 : 11)) + d))); } } }, cells)
      : h('div.watch-nums', { role: 'img', 'aria-label': o.cover ? o.name + '：' + o.cover : o.name + (r ? ' ' + r + ' 分' : ' 沒有打分') }, cells),
    (o.cover || o.open) && h('div.watch-flap', { 'aria-hidden': 'true' }, h('span', o.cover || '')));
}
