// 分欄的看板：共享資料庫的「分欄」與專案管理的「看板」共用。直的橫的都在 v.body 這一層捲。
//
//   const L = new Lanes(v, {
//     card: (item, lane) => 節點,              // 卡片裡面的內容（外框這裡給）
//     onopen(id), onadd(laneId), onlane(laneId, 按鈕), onmenu(id, 按鈕) → stage.menu 的項目,
//     onmove(id, laneId, 前一張, 後一張),      // 放下的時候；前後是 item 或 null
//     locked: () => false });
//   L.set({ lanes: [{ id, name, tone, items, sub }], ordered: true });  畫面放 L.el；離開時 L.stop()
//
// 搬卡片：手機按住才拿起來（滑動仍然是捲動），滑鼠直接拖；靠邊會自動捲；拿起來的時候最上面會出現一排欄名，丟上去就到那一欄。
// 按住但沒有移動就放開＝跳出「移到…」選單。拿著的時候不重畫，放下才套用別人的變更。
import { h, iconBtn, paint, css, stageOf } from '../social/kit.mjs';
css(import.meta.url, './lanes.css');

const HOLD = 240, SLOP = 10, EDGE = 60, GAP = 10;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
export class Lanes {
  constructor(v, o) {
    this.v = v; this.box = v.body; this.o = o; this.s = { lanes: [] }; this.limit = new Map();
    this.strip = h('div.ln-strip', { 'aria-hidden': 'true' });   // 拿起卡片才出現
    this.row = h('div.ln-row', { onpointerdown: (e) => this.#down(e), ontouchmove: (e) => { if (this.drag) e.preventDefault(); }, oncontextmenu: (e) => { const c = e.target.closest('.ln-card'); if (!c) return; e.preventDefault(); if (!this.drag && !this.p?.touch) this.#menu(c); }, onclick: (e) => this.#click(e) });
    this.el = h('div.ln-root', this.row); v.el.append(this.strip);
    this.onscroll = () => { this.raf ||= requestAnimationFrame(() => { this.raf = 0; this.#stuck(); }); }; this.box.addEventListener('scroll', this.onscroll, { passive: true });
  }
  stop() { this.box.removeEventListener('scroll', this.onscroll); cancelAnimationFrame(this.raf); this.#end(); this.drag && this.#clear(); this.strip.remove(); }

  set(s) {
    if (this.drag) { this.late = s; return; }   // 手上還拿著：先記著，放下再畫
    this.s = s; const lock = this.o.locked?.();
    paint(this.strip, s.lanes.map((l) => h('span', { key: l.id, data: { l: l.id }, class: l.tone }, h('i'), h('b.so-clip', l.name))));
    paint(this.row, s.lanes.map((l) => { const top = this.limit.get(l.id) || 40, over = l.items.length - top;
      return h('section.ln-lane', { key: l.id, data: { l: l.id }, class: [l.tone, l.done && 'done'], 'aria-label': l.name },
        h('header.ln-h', h(this.o.onlane && !lock ? 'button.n' : 'span.n', { onclick: this.o.onlane && !lock ? (e) => this.o.onlane(l.id, e.currentTarget) : undefined }, h('i'), h('b.so-clip', l.name), h('small', String(l.items.length))), l.sub && h('small.sub', l.sub), !lock && this.o.onadd && iconBtn('plus', '加進「' + l.name + '」', () => this.o.onadd(l.id))),
        h('div.ln-b', l.items.slice(0, top).map((x) => h('div.ln-card', { key: x.id, data: { i: x.id }, role: 'button', tabindex: '0', 'aria-label': x.title || '打開', onkeydown: (e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') this.o.onopen(x.id); else if (e.key === ' ' || e.key === 'ContextMenu') { e.preventDefault(); this.#menu(e.currentTarget); } } }, this.o.card(x, l))),
          over > 0 && h('button.ln-more', { key: 'more', onclick: () => { this.limit.set(l.id, top + 60); this.set(this.s); } }, '再看 ' + Math.min(60, over) + ' 張'), !l.items.length && h('p.ln-none', { key: 'none' }, l.empty || '還是空的'))); }), s.tail || null);
    this.onscroll();
  }
  /** 捲到那一欄 */
  go(id, smooth = true) { const el = this.row.querySelector(`[data-l="${CSS.escape(id)}"]`); if (!el) return; const { z, k } = this.#frame(), x = this.box.scrollLeft + (el.getBoundingClientRect().left - k.left) / z - 20; this.box.scrollTo({ left: Math.max(0, x), behavior: smooth && !still() ? 'smooth' : 'auto' }); }
  #frame() { const k = this.box.getBoundingClientRect(); return { k, z: k.width / (this.box.offsetWidth || 1) || 1 }; }
  // 欄名黏在上面的時候才需要底（下面有卡片捲過去）
  #stuck() { const r = this.row.getBoundingClientRect(), k = this.box.getBoundingClientRect(); if (k.width) this.el.classList.toggle('stuck', r.top < k.top - 2); }
  #click(e) { if (this.eat) { this.eat = false; return; } const c = e.target.closest('.ln-card'); if (!c || e.target.closest('[data-own]')) return; this.o.onopen(c.dataset.i); }
  #menu(c) { const list = this.o.onmenu?.(c.dataset.i, c); if (list?.length) stageOf(c)?.menu(c, list); }

  // ---------- 拿起來 ----------
  #down(e) {
    if (e.button || this.p || this.o.locked?.()) return; const card = e.target.closest('.ln-card'); if (!card || e.target.closest('[data-own]')) return; this.eat = false;
    const p = (this.p = { id: e.pointerId, x: e.clientX, y: e.clientY, nx: e.clientX, ny: e.clientY, card, touch: e.pointerType !== 'mouse' });
    p.move = (ev) => { if (ev.pointerId !== p.id) return; p.nx = ev.clientX; p.ny = ev.clientY; const d = Math.hypot(p.nx - p.x, p.ny - p.y); if (this.drag) { if (d > 8) this.drag.moved = true; } else if (p.touch ? d > SLOP : d > 5) { if (p.touch) this.#end(); else this.#lift(); } };
    p.up = (ev) => { if (ev.pointerId !== p.id) return; if (this.drag) this.#drop(ev.type === 'pointercancel'); this.#end(); };
    p.key = (ev) => { if (ev.key === 'Escape' && this.drag) { ev.stopPropagation(); ev.preventDefault(); this.#drop(true); this.#end(); } };
    addEventListener('pointermove', p.move); addEventListener('pointerup', p.up); addEventListener('pointercancel', p.up); addEventListener('keydown', p.key, true);
    if (p.touch) p.t = setTimeout(() => this.#lift(), HOLD);
  }
  #end() { const p = this.p; if (!p) return; this.p = null; clearTimeout(p.t); removeEventListener('pointermove', p.move); removeEventListener('pointerup', p.up); removeEventListener('pointercancel', p.up); removeEventListener('keydown', p.key, true); }
  #lift() {
    const p = this.p; if (!p || this.drag || !p.card.isConnected) return; const { k, z } = this.#frame(), R = p.card.getBoundingClientRect(), host = this.v.el.getBoundingClientRect(), id = p.card.dataset.i;
    if (document.activeElement?.matches?.('input,textarea')) document.activeElement.blur();
    try { navigator.vibrate?.(8); } catch { /* 沒有震動 */ }
    const ghost = p.card.cloneNode(true); ghost.classList.add('ln-ghost'); ghost.removeAttribute('tabindex'); ghost.style.width = R.width / z + 'px'; ghost.style.height = R.height / z + 'px'; this.v.el.append(ghost);
    const d = (this.drag = { id, card: p.card, ghost, z, host, h: R.height / z + GAP, ox: (p.x - R.left) / z, oy: (p.y - R.top) / z, from: p.card.closest('.ln-lane').dataset.l, over: null, moved: false });
    // 記住每張卡片原本在哪（內容的座標，捲動不影響）
    const sx = this.box.scrollLeft, sy = this.box.scrollTop, X = (x) => (x - k.left) / z + sx, Y = (y) => (y - k.top) / z + sy;
    d.lanes = [...this.row.querySelectorAll('.ln-lane')].map((el) => { const r = el.getBoundingClientRect(), cards = [...el.querySelectorAll('.ln-card')].map((c) => { const q = c.getBoundingClientRect(); return { el: c, id: c.dataset.i, y: Y(q.top), h: q.height / z }; }), i = cards.findIndex((c) => c.id === id); return { id: el.dataset.l, el, x: X(r.left), w: r.width / z, i, cards: cards.filter((c) => c.id !== id) }; });
    p.card.classList.add('lifted'); this.el.classList.add('dragging'); this.v.el.classList.add('ln-busy'); this.#place(); requestAnimationFrame(() => ghost.classList.add('up'));
    this.#tick();
  }
  #place() { const d = this.drag, p = this.p; if (!p) return; d.gx = (p.nx - d.host.left) / d.z - d.ox; d.gy = (p.ny - d.host.top) / d.z - d.oy; d.ghost.style.transform = d.aim ? `translate3d(${d.gx + d.ox - 40}px,${d.gy + d.oy + 26}px,0) scale(.5)` : `translate3d(${d.gx}px,${d.gy}px,0)`; }   // 指著欄名的時候縮小、躲到手指下面，才看得到要放進哪一欄
  #tick = () => {
    const d = this.drag, p = this.p; if (!d || !p) return; this.#place();
    const { k } = this.#frame(), z = d.z, x = (p.nx - k.left) / z, y = (p.ny - k.top) / z, W = this.box.clientWidth, H = this.box.clientHeight, S = this.strip.getBoundingClientRect();
    const onStrip = d.moved && p.ny > S.top - 14 * z && p.ny < S.bottom + 4 * z, push = (a, size) => (a < EDGE ? -(((EDGE - Math.max(0, a)) / EDGE) ** 1.6) : a > size - EDGE ? ((Math.min(size, a) - size + EDGE) / EDGE) ** 1.6 : 0);
    if (onStrip !== !!d.aim) { d.aim = onStrip; d.ghost.classList.toggle('aim', onStrip); this.#place(); }
    let lane = null, at = null;
    if (onStrip) { const b = [...this.strip.children].find((q) => { const r = q.getBoundingClientRect(); return p.nx >= r.left && p.nx <= r.right; }); lane = d.lanes.find((l) => l.id === b?.dataset.l) || null; if (lane) at = 'end'; const sx = push((p.nx - S.left) / z, S.width / z); if (sx) this.strip.scrollLeft += sx * 10; }
    else if (d.moved) {
      const vx = push(x, W), vy = push(y - 40, H - 40); if (vx) this.box.scrollLeft += vx * 9; if (vy) this.box.scrollTop += vy * 11;
      const cx = x + this.box.scrollLeft, cy = y - d.oy + (d.h - GAP) / 2 + this.box.scrollTop; lane = d.lanes.reduce((b, l) => { const far = Math.max(l.x - cx, cx - l.x - l.w, 0); return !b || far < b.far ? { l, far } : b; }, null)?.l || null;
      if (lane) at = this.s.ordered === false ? 'end' : lane.cards.filter((c, i) => c.y - (lane.id === d.from && i >= lane.i ? d.h : 0) + c.h / 2 < cy).length;
    }
    const key = lane ? lane.id + ':' + at : ''; if (key !== d.key) { d.key = key; d.over = lane && { lane, at }; this.#shift(onStrip); }
    requestAnimationFrame(this.#tick);
  };
  // 讓出位置：都用 transform，不重排
  #shift(onStrip) {
    const d = this.drag, o = d.over;
    for (const l of d.lanes) { l.el.classList.toggle('over', o?.lane === l && (this.s.ordered === false || onStrip) && l.id !== d.from); l.cards.forEach((c, i) => { const up = l.id === d.from && i >= l.i && (o || d.moved) ? -d.h : 0, dn = o?.lane === l && typeof o.at === 'number' && i >= o.at ? d.h : 0, t = this.s.ordered === false ? 0 : up + dn; c.el.style.transform = t ? `translate3d(0,${t}px,0)` : ''; }); }
    for (const b of this.strip.children) b.classList.toggle('hit', !!onStrip && o?.lane.id === b.dataset.l);
  }
  #drop(cancel) {
    const d = this.drag, o = d.over, item = this.s.lanes.find((l) => l.id === d.from)?.items.find((x) => x.id === d.id), lane = o && this.s.lanes.find((l) => l.id === o.lane.id); this.eat = true; setTimeout(() => { this.eat = false; }, 400);
    const home = !lane || !item || cancel || (lane.id === d.from && (this.s.ordered === false || o.at === 'end' || o.at === o.lane.i));
    this.#clear(); const late = this.late; this.late = null;
    if (!home) { const list = lane.items.filter((x) => x.id !== d.id), i = typeof o.at === 'number' ? o.at : list.length; this.o.onmove(d.id, lane.id, list[i - 1] || null, list[i] || null); this.v.redraw.now(); } else if (late) this.set(late);
    const land = this.row.querySelector(`.ln-card[data-i="${CSS.escape(d.id)}"]`), done = () => { d.ghost.remove(); land?.classList.remove('landing'); };
    if (!land || still()) done(); else {
      const r = land.getBoundingClientRect(), b = this.box.getBoundingClientRect(), seen = r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom; land.classList.add('landing'); d.ghost.classList.remove('up'); d.ghost.classList.add('down');
      if (seen) d.ghost.style.transform = `translate3d(${(r.left - d.host.left) / d.z}px,${(r.top - d.host.top) / d.z}px,0)`; else { d.ghost.style.transform = `translate3d(${d.gx}px,${d.gy - 18}px,0) scale(.86)`; d.ghost.style.opacity = '0'; }
      setTimeout(done, 230);
    }
    if (!cancel && !d.moved && land) this.#menu(land);   // 按住沒動就放開
  }
  #clear() { const d = this.drag; if (!d) return; this.drag = null; d.card.classList.remove('lifted'); this.el.classList.add('snap'); for (const l of d.lanes) { l.el.classList.remove('over'); for (const c of l.cards) c.el.style.transform = ''; } for (const b of this.strip.children) b.classList.remove('hit'); this.el.classList.remove('dragging'); this.v.el.classList.remove('ln-busy'); void this.el.offsetWidth; this.el.classList.remove('snap'); if (!this.v.alive) d.ghost.remove(); }
}
