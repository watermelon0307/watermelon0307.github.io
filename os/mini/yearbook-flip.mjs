// 翻頁：手機一次一頁、平板攤開兩頁。手指拖著翻、放開自己翻完；關掉動畫時直接換頁。
//
//   const book = flip(desk, { x: () => 那一本, signed: () => 名單, onturn(頁) });   desk 是一個有大小的空節點
//   book.go(n) · book.next() · book.prev() · book.fresh()（資料變了）· book.at（現在的頁）· book.leaf · book.stop()
// 只畫看得到的那幾頁，一百頁也一樣順。
import { h } from '../social/kit.mjs';
import { face, leaves, W, H } from './yearbook-page.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
export function flip(desk, o) {
  let list = leaves(o.x()), at = 0, two = false, k = .3, p = 0, dir = 0, raf = 0, dead = false, sig = ''; const box = h('div.yb-book'); desk.append(box); let turn = null, dim = null;
  const step = () => (two ? 2 : 1), last = () => list.length - 1, fix = (n) => { n = Math.max(0, Math.min(last(), n)); return two && n % 2 === 0 && n ? n - 1 : n; };   // 攤開時：封面單獨一頁，之後左頁是單數
  const draw = (i, side) => { const l = list[i], w = W * k + 'px', hh = H * k + 'px'; if (!l) return h('div', { style: { width: w, height: hh } }); const n = face(l, o.x(), { k, big: true, signed: o.signed?.(), side, half: l.half }); if (side && !['cover', 'back'].includes(l.t)) n.append(h('i.yb-gut', { class: side === 'l' && 'l' })); return n; };
  /** 平板：跨頁照片一定要從左頁開始，前面補一張空白 */
  const spread = () => { list = leaves(o.x()); if (!two) return; const out = []; for (const l of list) { if (l.t === 'span') { if (out.length % 2 === 0) out.push({ k: 'gap' + l.k, t: 'gap' }); out.push({ ...l, half: 'l' }, { ...l, k: l.k + '-r', of: l.k, half: 'r' }); } else out.push(l); } if (out.length % 2) out.splice(-1, 0, { k: 'gapz', t: 'gap' }); list = out; };
  const scene = () => {
    turn = dim = null; const w = W * k, hh = H * k, kids = [], base = dir < 0 ? fix(at - step()) : at, spine = two ? w : 0;
    Object.assign(box.style, { width: (two ? 2 : 1) * w + 'px', height: hh + 'px', marginLeft: -(two ? 2 : 1) * w / 2 + 'px', marginTop: -hh / 2 + 'px' });
    const put = (i, left, side) => { const u = h('div.yb-under', { style: { left: left + 'px' } }, draw(i, side)); kids.push(u); return u; };
    if (two) { const L = (n) => (n === 0 ? -1 : n), R = (n) => (n === 0 ? 0 : n + 1), next = base === 0 ? 1 : base + 2; if (!dir) { if (L(at) >= 0) put(L(at), 0, 'l'); if (list[R(at)]) put(R(at), w, 'r'); } else { if (L(base) >= 0) put(L(base), 0, 'l'); if (list[R(next)]) dim = put(R(next), w, 'r'); turn = h('div.yb-turn', { style: { left: spine + 'px', width: w + 'px', height: hh + 'px' } }, h('div', draw(R(base), 'r'), h('i.yb-lit')), h('div.yb-verso', draw(L(next), 'l'), h('i.yb-lit'))); } }
    else if (!dir) put(at, 0); else { dim = put(base + 1, 0); turn = h('div.yb-turn', { style: { left: '0', width: w + 'px', height: hh + 'px' } }, h('div', draw(base), h('i.yb-lit')), h('div.yb-verso', h('i.yb-lit'))); }
    if (dim) { const d = h('i.yb-dim'); dim.append(d); dim = d; } if (turn) kids.push(turn); box.replaceChildren(...kids); if (turn) pose();
    // 旁邊的頁先把圖載好
    if (!dir) { clearTimeout(scene.t); scene.t = setTimeout(() => { if (!dead) for (const i of [at + step(), at + step() + 1, at - 1]) if (list[i]) draw(i); }, 300); }
  };
  const pose = () => { if (!turn) return; turn.style.transform = `rotateY(${-180 * p}deg)`; const s = Math.sin(Math.PI * p); for (const n of turn.querySelectorAll('.yb-lit')) n.style.opacity = String(s * .9); if (dim) dim.style.opacity = String((1 - p) * .85); };
  const settle = (to) => {   // p 走到 to（0 或 1），停下來之後換成靜止的樣子
    cancelAnimationFrame(raf); const from = p, t0 = performance.now(), ms = Math.max(180, 560 * Math.abs(to - from));
    const run = (t) => { if (dead) return; const q = Math.min(1, (t - t0) / ms), e = q < .5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2; p = from + (to - from) * e; pose(); if (q < 1) { raf = requestAnimationFrame(run); return; } raf = 0; land(to); }; raf = requestAnimationFrame(run);
  };
  const next1 = () => (at === 0 ? 1 : at + step()), land = (to) => { if (dir > 0 && to === 1) at = fix(next1()); else if (dir < 0 && to === 0) at = fix(at - step()); dir = 0; p = 0; scene(); o.onturn?.(); };
  const can = (d) => (d > 0 ? next1() <= last() : at > 0), begin = (d) => { if (raf) { cancelAnimationFrame(raf); raf = 0; land(dir > 0 ? (p > .5 ? 1 : 0) : p > .5 ? 1 : 0); } if (!can(d)) return false; dir = d; p = d > 0 ? 0 : 1; scene(); return true; };
  const move = (d) => { if (still()) { if (can(d)) { at = fix(d > 0 ? next1() : at - step()); scene(); o.onturn?.(); } return; } if (begin(d)) settle(d > 0 ? 1 : 0); };
  // 手指
  let g = null; const kx = () => desk.getBoundingClientRect().width / desk.offsetWidth || 1;
  desk.addEventListener('pointerdown', (e) => { if (e.button || g || e.target.closest('button')) return; g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), on: 0 }; });
  desk.addEventListener('pointermove', (e) => { if (g?.id !== e.pointerId) return; const dx = (e.clientX - g.x) / kx(); if (!g.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - g.y)) return; try { desk.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } g.on = still() ? 9 : begin(dx < 0 ? 1 : -1) ? dir : 9; } if (g.on === 9) return; const w = W * k * (two ? 2 : 1) * .9; p = Math.max(0, Math.min(1, dir > 0 ? -dx / w : 1 - dx / w)); pose(); });
  const up = (e) => { if (g?.id !== e.pointerId) return; const dx = (e.clientX - g.x) / kx(), v = dx / Math.max(1, performance.now() - g.t), was = g.on; g = null; if (was === 9) { if (still() && Math.abs(dx) > 30) move(dx < 0 ? 1 : -1); return; } if (was) { const go = Math.abs(v) > .35 ? (v < 0 ? 1 : 0) : p > .42 ? 1 : 0; settle(dir > 0 ? go : Math.abs(v) > .35 ? go : p < .58 ? 0 : 1); return; } if (e.type !== 'pointerup' || Math.abs(dx) > 8) return; const b = desk.getBoundingClientRect(), r = (e.clientX - b.left) / b.width; if (r > .6) move(1); else if (r < .4) move(-1); };
  desk.addEventListener('pointerup', up); desk.addEventListener('pointercancel', up);
  const fit = () => { const w = desk.clientWidth, hh = desk.clientHeight; if (w < 40 || hh < 40) return; const t = w > 700 && w > hh * .7, z = Math.min((w - (t ? 56 : 48)) / (W * (t ? 2 : 1)), (hh - 64) / H); if (t === two && Math.abs(z - k) < .0005 && sig) return; const here = key(); two = t; k = z; sig = 'ok'; spread(); at = find(here); dir = 0; p = 0; cancelAnimationFrame(raf); raf = 0; scene(); o.onturn?.(); };
  const key = () => list[at]?.of || list[at]?.k, find = (id) => { const i = list.findIndex((l) => l.k === id); return fix(i < 0 ? Math.min(at, last()) : i); };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(fit) : null; ro?.observe(desk); fit();
  return {
    get at() { return at; }, get leaf() { return list[at]; }, get pair() { return two ? [list[at], list[at + 1]].filter((l) => l && l.t !== 'gap') : [list[at]]; }, get first() { return at === 0; }, get last() { return next1() > last(); }, get n() { return leaves(o.x()).length; },
    get no() { const all = leaves(o.x()), id = key(); return Math.max(0, all.findIndex((l) => l.k === id)) + 1; },
    next: () => move(1), prev: () => move(-1), go(id) { const i = typeof id === 'number' ? fix(id) : find(id); if (i !== at || dir) { at = i; dir = 0; p = 0; cancelAnimationFrame(raf); raf = 0; scene(); o.onturn?.(); } },
    fresh() { if (g?.on || raf) return; const id = key(); spread(); at = find(id); dir = 0; scene(); o.onturn?.(); }, stop() { dead = true; ro?.disconnect(); cancelAnimationFrame(raf); clearTimeout(scene.t); }
  };
}
