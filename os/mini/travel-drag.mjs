// 按住一個行程、搬到別的位置或別天。手機按住才拿起來（滑動仍然是捲動），滑鼠直接拖。
//
//   const c = new Carry(leaf, { host: v.el, tabs: strip, may: () => true, onbegin(id), ondrop({ id, list, before, after, tab }) });
//   leaf（左右捲的那一層）要掛 onpointerdown: c.down、ontouchmove: c.hold；清單是 [data-list]，裡面能拿的是 [data-i]，自己會上下捲的那層是 [data-scroll]。
//
// 拿著的時候：靠上下邊會自動捲，靠左右邊停一下會翻到隔壁那一折，也可以直接放到上面那排日期（[data-drop]）。c.on 是 true 時畫面先不要重畫。
const HOLD = 280, SLOP = 9, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
export class Carry {
  constructor(leaf, o) { this.leaf = leaf; this.o = o; this.p = null; this.d = null; }
  get on() { return !!this.d; }
  hold = (e) => { if (this.d) e.preventDefault(); };
  down = (e) => {
    const card = e.target.closest('[data-i]'); this.eat = false; if (e.button || this.p || !card || !this.o.may()) return;
    const p = (this.p = { id: e.pointerId, x: e.clientX, y: e.clientY, nx: e.clientX, ny: e.clientY, card, touch: e.pointerType !== 'mouse' });
    p.move = (ev) => { if (ev.pointerId !== p.id) return; p.nx = ev.clientX; p.ny = ev.clientY; const far = Math.hypot(p.nx - p.x, p.ny - p.y); if (this.d) this.d.moved ||= far > 6; else if (p.touch ? far > SLOP : far > 5) { if (p.touch) this.#end(); else this.#lift(); } };
    p.up = (ev) => { if (ev.pointerId !== p.id) return; if (this.d) this.#drop(ev.type === 'pointercancel'); this.#end(); };
    p.key = (ev) => { if (ev.key === 'Escape' && this.d) { ev.stopPropagation(); ev.preventDefault(); this.#drop(true); this.#end(); } };
    addEventListener('pointermove', p.move); addEventListener('pointerup', p.up); addEventListener('pointercancel', p.up); addEventListener('keydown', p.key, true);
    if (p.touch) p.t = setTimeout(() => this.#lift(), HOLD);
  };
  stop() { if (this.d) this.#drop(true); this.#end(); }
  #end() { const p = this.p; if (!p) return; this.p = null; clearTimeout(p.t); removeEventListener('pointermove', p.move); removeEventListener('pointerup', p.up); removeEventListener('pointercancel', p.up); removeEventListener('keydown', p.key, true); }
  #lift() {
    const p = this.p; if (!p || this.d || !p.card.isConnected) return; const host = this.o.host, H = host.getBoundingClientRect(), z = H.width / host.offsetWidth || 1, R = p.card.getBoundingClientRect(), list = p.card.closest('[data-list]');
    document.activeElement?.matches?.('input,textarea') && document.activeElement.blur(); try { navigator.vibrate?.(8); } catch { /* 沒有震動 */ }
    const ghost = p.card.cloneNode(true); ghost.removeAttribute('data-i'); ghost.classList.add('tv-ghost'); ghost.style.width = R.width / z + 'px'; host.append(ghost);
    this.d = { id: p.card.dataset.i, card: p.card, ghost, z, H, h: p.card.offsetHeight, ox: (p.x - R.left) / z, oy: (p.y - R.top) / z, home: list, moved: false, lists: new Map(), key: '', turn: performance.now() + 500 };
    p.card.classList.add('tv-gone'); host.classList.add('tv-carry'); this.o.onbegin?.(this.d.id); this.#tick(true); requestAnimationFrame(() => ghost.classList.add('up'));
  }
  #tick = (first) => {
    const d = this.d, p = this.p; if (!d || !p) return; const { z, H, ghost } = d, gx = (p.nx - H.left) / z - d.ox, gy = (p.ny - H.top) / z - d.oy; ghost.style.transform = `translate3d(${gx}px,${gy}px,0)`;
    const L = this.leaf.getBoundingClientRect(), T = this.o.tabs?.getBoundingClientRect(); let tab = null, list = null, at = null;
    if (T && p.ny < T.bottom + 4 * z && p.ny > T.top - 30 * z) { tab = [...this.o.tabs.querySelectorAll('[data-drop]')].find((x) => { const r = x.getBoundingClientRect(); return p.nx >= r.left && p.nx <= r.right; }) || null; const e = 34 * z; if (p.nx < T.left + e) this.o.tabs.scrollLeft -= 7; else if (p.nx > T.right - e) this.o.tabs.scrollLeft += 7; }
    else {
      const now = performance.now(), side = d.moved ? (p.nx < L.left + 26 * z ? -1 : p.nx > L.right - 26 * z ? 1 : 0) : 0;
      if (!side) d.turn = Math.max(d.turn, now + 260); else if (now > d.turn) { d.turn = now + 850; this.o.onturn?.(side); }
      const box = [...this.leaf.querySelectorAll('[data-list]')].map((el) => [el, el.closest('[data-scroll]').getBoundingClientRect()]).find(([, r]) => p.nx >= r.left && p.nx <= r.right);
      if (box) {
        list = box[0]; const pane = list.closest('[data-scroll]'), r = box[1], y = (p.ny - r.top) / z, ph = pane.clientHeight, push = y < 56 ? -(((56 - Math.max(0, y)) / 56) ** 1.5) : y > ph - 56 ? ((Math.min(ph, y) - ph + 56) / 56) ** 1.5 : 0; if (push && d.moved) pane.scrollTop += push * 12;
        const mid = (p.ny - r.top) / z + pane.scrollTop - d.oy + d.h / 2 - this.#top(list, pane); at = this.#cards(list).filter((c) => c.offsetTop + c.offsetHeight / 2 < mid).length;
      }
    }
    const key = tab ? 't' + tab.dataset.drop : list ? 'l' + list.dataset.list + ':' + at : ''; if (key !== d.key) { d.key = key; d.tab = tab; d.list = list; d.at = at; this.#make(first); }
    requestAnimationFrame(() => this.#tick());
  };
  #top(list, pane) { let y = 0, el = list; while (el && el !== pane) { y += el.offsetTop; el = el.offsetParent; } return y; }
  #cards(list) { return [...list.querySelectorAll(':scope > [data-i]')].filter((c) => c !== this.d.card); }
  // 讓出位置：只用 transform，不重排
  #make(first) {
    const d = this.d, all = new Set([...d.lists.keys(), d.list].filter(Boolean));
    for (const el of all) { const on = el === d.list; el.classList.toggle('over', on); el.style.setProperty('--gap', d.h + 'px'); if (first) el.classList.add('snap'); this.#cards(el).forEach((c, i) => { c.style.transform = on && i >= d.at ? `translate3d(0,${d.h}px,0)` : ''; }); d.lists.set(el, 1); if (first) { void el.offsetHeight; el.classList.remove('snap'); } }
    for (const x of this.o.tabs?.querySelectorAll('[data-drop]') || []) x.classList.toggle('over', x === d.tab);
  }
  #drop(cancel) {
    const d = this.d, cards = d.list ? this.#cards(d.list) : [], out = cancel || !d.moved || (!d.list && !d.tab) ? null : { id: d.id, list: d.list?.dataset.list, tab: d.tab?.dataset.drop, before: cards[d.at - 1]?.dataset.i || null, after: cards[d.at]?.dataset.i || null };
    this.eat = true; setTimeout(() => { this.eat = false; }, 350);
    for (const el of d.lists.keys()) { el.classList.add('snap'); el.classList.remove('over'); this.#cards(el).forEach((c) => { c.style.transform = ''; }); }
    for (const x of this.o.tabs?.querySelectorAll('.over') || []) x.classList.remove('over');
    d.card.classList.remove('tv-gone'); this.o.host.classList.remove('tv-carry'); this.d = null;
    this.o.ondrop(out, d.id, !d.moved && !cancel);
    // 影子飛到新的位置再消失
    const to = [...this.leaf.querySelectorAll('[data-i]')].find((x) => x.dataset.i === d.id), r = to?.getBoundingClientRect(), g = d.ghost; requestAnimationFrame(() => { for (const el of d.lists.keys()) el.classList.remove('snap'); });
    if (still() || !r?.width || d.tab) { g.remove(); return; } to.classList.add('tv-gone'); g.classList.add('land'); g.style.transform = `translate3d(${(r.left - d.H.left) / d.z}px,${(r.top - d.H.top) / d.z}px,0)`; setTimeout(() => { g.remove(); to.classList.remove('tv-gone'); }, 190);
  }
}
/** 放在 before 和 after 中間的 pos */
export const slot = (s, before, after) => { const a = before && s.get(before), b = after && s.get(after); return a && b ? (a.pos + b.pos) / 2 : a ? a.pos + 1024 : b ? b.pos - 1024 : 0; };
