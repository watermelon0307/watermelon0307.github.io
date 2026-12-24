// 桌面：一張紙、紙上的筆畫、手，三樣接在一起。畫畫、看對方畫、猜謎都用這一塊。
import { h } from '../../social/kit.mjs';
import { pid } from '../../social/net.mjs';
import { blobURL, putBlob } from '../../social/media.mjs';
import { Board } from './board.mjs';
import { Hand } from './hand.mjs';
import { Ink } from './sync.mjs';
import { url, lay, paperOf, sizeOf, PAPERS } from './paper.mjs';

/** 這張紙的圖層：[{ id, name, o, z }]，從下到上 */
export const layersOf = (it) => Object.entries(it?.data || {}).filter(([k, v]) => /^L[a-z0-9]{1,3}$/.test(k) && v && typeof v === 'object').map(([k, v]) => ({ id: k.slice(1), name: v.n || '圖層', o: v.o ?? 100, z: +v.z || 0 })).sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1));
const loadIm = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('圖讀不出來')); im.src = src; });

export class Table {
  /** win＝只看紙上的一塊（接力）；kind＝筆畫存在哪一種；hand＝手勢（不給就只能看） */
  constructor(app, id, { win, kind = 'ink', hand, on = {}, sealed = false } = {}) {
    Object.assign(this, { app, id, kind, on, sealed }); const it = this.item, z = sizeOf(it.data); this.full = z; this.win = win || { x: 0, y: 0, w: z.w, h: z.h }; this.off = {};
    this.board = new Board({ win: this.win, q: 1 }); this.refEl = h('div.draw-ref', { keep: true, hidden: true });
    this.sheet = h('div.draw-sheet', { class: PAPERS[paperOf(it.data)].dark && 'dark', role: 'img', 'aria-label': it.title || '畫紙' }, this.refEl, this.board.el); this.tags = h('div.draw-tags', { 'aria-hidden': 'true' }); this.el = h('div.draw-table', { keep: true }, this.sheet, this.tags);
    this.hand = new Hand(this.el, this.sheet, this.win, { ...hand, view: () => { this.#names(); hand?.view?.(); } }); this.ink = new Ink(app, id, this.board, { kind, on: { change: () => { this.look(); on.change?.(); }, trouble: on.trouble } });
    this.board.ontick = () => this.#names(); this.back = (g, w, hh) => this.under(g, w, hh); this.look();
  }
  get item() { return this.app.store.get(this.id) || this.old || { id: this.id, data: {}, marks: [], made: Date.now(), title: '' }; }
  /** 紙、圖層、參考圖照現在的資料擺好 */
  look() {
    const it = this.app.store.get(this.id); if (it) this.old = it; const d = this.item.data, p = paperOf(d);
    if (this.paper !== p) { this.paper = p; this.sheet.style.backgroundImage = url(p); this.sheet.classList.toggle('dark', !!PAPERS[p].dark); }
    const ls = layersOf(this.item); if (ls.length) { this.board.order(ls.map((l) => l.id)); for (const l of ls) this.board.look(l.id, { o: l.o, off: !!this.off[l.id] }); } this.#ref(d.ref);
  }
  #ref(r) {
    this.refEl.hidden = !r || !!this.off.ref; if (!r) { this.refIm = null; this.refAt = ''; this.refEl.replaceChildren(); return; } const k = (n) => (n / this.win.w) * 100 + '%', st = this.refEl.style; st.left = k(r.x - this.win.x); st.top = ((r.y - this.win.y) / this.win.h) * 100 + '%'; st.width = k(r.w); st.height = (r.h / this.win.h) * 100 + '%'; st.opacity = String((r.o ?? 45) / 100); if (this.refAt === r.b) return;
    this.refAt = r.b; blobURL(r.b).then(loadIm).then((im) => { if (this.refAt !== r.b) return; this.refIm = im; im.alt = ''; im.draggable = false; this.refEl.replaceChildren(im); }).catch(() => { this.refAt = ''; });
  }
  async open(onpart) { this.hand.fit(true); await this.ink.open(onpart); this.look(); }
  /** 紙的底：吸顏色和匯出用 */
  under(g, w, hh, k = w / this.win.w, ref = true) { lay(g, w, hh, this.paper, k, this.win.x, this.win.y); const r = this.item.data.ref; if (ref && r && this.refIm && !this.off.ref) { g.globalAlpha = (r.o ?? 45) / 100; g.drawImage(this.refIm, (r.x - this.win.x) * k, (r.y - this.win.y) * k, r.w * k, r.h * k); g.globalAlpha = 1; } }
  color([x, y]) { const c = document.createElement('canvas'), g = c.getContext('2d'), k = 1; c.width = c.height = 3; return this.board.pickAt(x, y, (q, X, Y) => { g.translate(-X, -Y); this.under(g, this.win.w * k, this.win.h * k, k); g.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(c, 0, 0); }); }
  // 對方的筆尖旁邊寫名字，提筆之後慢慢淡掉
  #names() {
    const now = performance.now(), seen = new Set(), show = (by, at) => { let t = [...this.tags.children].find((n) => n.dataset.by === by); if (!t) this.tags.append((t = h('span.draw-tag', { data: { by } }, h('i'), h('bdi', { 'data-no-hans': '' }, this.app.room.nameOf(by))))); const [x, y] = this.hand.toTable(at); t.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; t.style.setProperty('--c', this.tint || 'currentColor'); t.classList.add('on'); t.at = at; t.until = now + 1500; };
    for (const x of this.board.lives.values()) if (!x.me && x.s.by !== pid()) { const p = this.board.tipOf(x); if (p) { seen.add(x.s.by); show(x.s.by, p); } }
    for (const t of this.tags.children) if (!seen.has(t.dataset.by)) { if (t.until < now) t.classList.remove('on'); else { const [x, y] = this.hand.toTable(t.at); t.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; } }
    const was = this.who; this.who = [...seen]; if (was?.join() !== this.who.join()) this.on.who?.(this.who); clearTimeout(this.nameT); if (this.tags.children.length) this.nameT = setTimeout(() => this.#names(), 1600);
  }
  /** 誰畫了幾筆：{ 人: 筆數 } */
  counts() { const n = { ...this.ink.snapRow?.data.who }; for (const s of this.board.all()) if (s.by) n[s.by] = (n[s.by] || 0) + 1; return n; }
  get total() { return (this.ink.snapRow?.data.n || 0) + this.board.ids.size; }
  /** 相簿牆上的小圖 */
  async thumb({ side = 640 } = {}) {
    const k = side / Math.max(this.win.w, this.win.h), c = this.board.flat({ k, back: (g, w, hh) => this.under(g, w, hh, w / this.win.w, false), all: true }), old = this.item.data.thumb; let q = .84, d = c.toDataURL('image/jpeg', q); while (d.length > 150000 && q > .5) d = c.toDataURL('image/jpeg', (q -= .1)); const id = await putBlob(this.app.room.id, d, '縮圖');
    await this.app.store.save(this.id, { data: { thumb: id, seen: this.total } }, { force: true }); return old;
  }
  /** 離開：送完筆畫、需要的話攤平、換新的縮圖。畫面已經走了，在後面做 */
  async close({ snap = true } = {}) {
    clearTimeout(this.nameT); this.hand.off(); const alive = () => this.app.store.get(this.id); let n = this.board.ids.size;
    try { await this.ink.close(); if (alive() && this.kind === 'ink' && !this.ink.fatal && this.ink.ready) { const changed = this.total !== (this.item.data.seen || 0); if (snap && n > 70) { n = 0; await this.ink.snap({ all: true, least: 40 }); } if (changed && this.total) await this.thumb(); } } catch (e) { if (e.code !== 'NET' && !/^LINK_/.test(e.code || '')) console.warn('[mini]', e); }
    this.board.dispose();
  }
}
