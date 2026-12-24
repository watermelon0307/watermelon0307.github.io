// 一張紙：最多四張透明的圖層，每一層是一塊畫布，疊起來就是畫面。
//
// 每一層記著三樣東西：
//   view  看到的那塊畫布
//   cp    存檔點：前 n 筆已經畫好的樣子。復原、別人的筆畫晚到要插隊時，從這裡重畫，不用從頭來
//   done  還沒收進快照的筆畫，照畫完的先後排
// 有人正在畫的時候多一塊 hold（不含正在畫的那幾筆），每一格只重畫動到的那一小塊，手機上也跟得上手。
import { h } from '../../social/kit.mjs';
import { Bench, Brush, paintStroke, boxOf, meet } from './brush.mjs';
import { unpack, byTime } from './pack.mjs';

const KEEP = 26, LEAD = 40;   // 存檔點後面至少留幾筆；超過 LEAD 筆就往前推
const grow = (a, b) => (!a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0] + a[2], b[0] + b[2]) - Math.min(a[0], b[0]), Math.max(a[1] + a[3], b[1] + b[3]) - Math.min(a[1], b[1])]);
const frame = () => new Promise((r) => (document.hidden ? setTimeout(r, 30) : requestAnimationFrame(r)));
const box = (s) => (s.box ||= boxOf(s));

export class Board {
  /** win＝看得到紙上的哪一塊（單位），q＝一個單位幾個像素 */
  constructor({ win, q = 1 }) { this.win = win; this.b = new Bench(win, q); this.layers = new Map(); this.ids = new Map(); this.lives = new Map(); this.el = h('div.draw-layers', { keep: true }); this.raf = 0; this.count = 0; }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); for (const l of this.layers.values()) for (const g of [l.view, l.cp, l.hold]) if (g) g.canvas.width = g.canvas.height = 1; this.b.dispose(); this.layers.clear(); }

  // ---------- 圖層 ----------
  layer(id) {
    let l = this.layers.get(id); if (l) return l;
    const view = this.b.sheet(); view.canvas.className = 'draw-layer'; view.canvas.setAttribute('aria-hidden', 'true'); l = { id, view, done: [], n: 0, cp: null, hold: null, live: new Set(), tiles: null, o: 100, off: false }; this.layers.set(id, l); this.#stack(); return l;
  }
  /** 圖層從下到上的編號；不在裡面的先收起來（刪掉的圖層復原時筆畫都還在） */
  order(list) { this.z = list; for (const id of list) this.layer(id); this.#stack(); }
  #stack() { const list = this.z || [...this.layers.keys()], on = list.map((id) => this.layers.get(id)?.view.canvas).filter(Boolean); if (on.length !== this.el.children.length || on.some((c, i) => this.el.children[i] !== c)) this.el.replaceChildren(...on); }
  look(id, { o = 100, off = false }) { const l = this.layer(id); if (l.o === o && l.off === off) return; l.o = o; l.off = off; l.view.canvas.style.opacity = String(o / 100); l.view.canvas.style.display = off ? 'none' : ''; }

  // ---------- 完成的筆畫 ----------
  has(id) { return this.ids.has(id); }
  stroke(id) { return this.ids.get(id) || null; }
  /** 全部還沒收進快照的筆畫，照先後 */
  all() { return [...this.ids.values()].sort(byTime); }
  /** 放一筆。大多數時候就是疊在最上面；時間比較早、又跟後面的碰到，才把那一塊重畫 */
  add(s) {
    if (this.ids.has(s.id)) this.remove([s.id]);
    const l = this.layer(s.l), d = l.done; this.ids.set(s.id, s); let i = d.length; while (i > 0 && byTime(d[i - 1], s) > 0) i--;
    if (i === d.length) { d.push(s); this.#show(l, this.#paint(l.hold || l.view, s)); this.#advance(l); return; }
    const over = d.slice(i).some((x) => meet(box(x), box(s))); d.splice(i, 0, s);
    if (i < l.n) { if (over) { this.#reset(l); return; } l.n++; paintStroke(l.cp, this.b, s); this.#show(l, this.#paint(l.hold || l.view, s)); return; }
    if (over) this.#patch(l, box(s)); else this.#show(l, this.#paint(l.hold || l.view, s));
  }
  remove(ids) {
    for (const id of ids) {
      const s = this.ids.get(id); if (!s) continue; this.ids.delete(id); const l = this.layer(s.l), i = l.done.indexOf(s); if (i < 0) continue; l.done.splice(i, 1);
      if (i < l.n) { l.n = i; this.#reset(l); } else this.#patch(l, box(s));
    }
  }
  #paint(g, s) { this.count++; return paintStroke(g, this.b, s); }
  // 存檔點一次只往前推兩筆，不會突然卡一下
  #advance(l) { if (l.done.length - l.n <= LEAD) return; if (!l.cp) { l.cp = this.b.sheet(); this.#tiles(l, l.cp); } for (let k = 0; k < 2 && l.done.length - l.n > KEEP; k++) paintStroke(l.cp, this.b, l.done[l.n++]); }
  #tiles(l, g) { for (const t of l.tiles || []) if (t.im) g.drawImage(t.im, this.b.px(t.x), this.b.py(t.y), t.w * this.b.q, t.h * this.b.q); }
  /** 只重畫一塊 */
  #patch(l, bx) {
    const r = this.b.clip([this.b.px(bx[0]), this.b.py(bx[1]), this.b.px(bx[2]), this.b.py(bx[3])]); if (!r) return; const g = l.hold || l.view, all = [bx[0] - 2, bx[1] - 2, bx[2] + 2, bx[3] + 2];
    g.save(); g.beginPath(); g.rect(...r); g.clip(); g.clearRect(...r); if (l.cp) g.drawImage(l.cp.canvas, ...r, ...r); else this.#tiles(l, g);
    for (let i = l.n; i < l.done.length; i++) if (meet(box(l.done[i]), all)) this.#paint(g, l.done[i]); g.restore(); this.#show(l, r);
  }
  /** 存檔點之前的東西變了：從快照重新來過 */
  #reset(l) { l.n = 0; if (l.cp) { l.cp.clearRect(0, 0, this.b.w, this.b.h); this.#tiles(l, l.cp); while (l.done.length - l.n > KEEP) paintStroke(l.cp, this.b, l.done[l.n++]); } this.#patch(l, [this.win.x, this.win.y, this.win.x + this.win.w, this.win.y + this.win.h]); }
  /** 有人正在這一層畫：把動到的那一塊從 hold 搬到 view，再把正在畫的疊上去 */
  #show(l, r) { if (!r || !l.hold) return; l.view.clearRect(...r); l.view.drawImage(l.hold.canvas, ...r, ...r); for (const x of l.live) x.brush?.draw(l.view, r); }

  // ---------- 快照 ----------
  /** 打開一張紙：先貼快照，再一筆一筆疊上去；分很多格做，不會卡住畫面 */
  async load(tiles, strokes, onpart) {
    const list = [...strokes].sort(byTime), per = new Map(); let t0 = performance.now(), n = 0;
    for (const id of new Set([...Object.keys(tiles || {}), ...list.map((s) => s.l)])) { const l = this.layer(id); l.tiles = tiles?.[id] || null; if (l.tiles?.length && !l.cp) l.cp = this.b.sheet(); if (l.cp) { l.cp.clearRect(0, 0, this.b.w, this.b.h); this.#tiles(l, l.cp); } l.done = []; l.n = 0; per.set(id, []); }
    for (const [id, l] of this.layers) if (!per.has(id)) { l.done = []; l.n = 0; l.tiles = null; if (l.cp) l.cp.clearRect(0, 0, this.b.w, this.b.h); per.set(id, []); }
    for (const s of list) per.get(s.l).push(s); this.ids = new Map(list.map((s) => [s.id, s]));
    for (const [id, all] of per) {
      const l = this.layer(id), cut = Math.max(0, all.length - KEEP), g = l.hold || l.view; if (cut && !l.cp) l.cp = this.b.sheet(); l.done = all;
      while (l.n < cut) { paintStroke(l.cp, this.b, all[l.n++]); n++; if (performance.now() - t0 > 14) { onpart?.(n / list.length); await frame(); if (this.dead) return; t0 = performance.now(); } }
      g.clearRect(0, 0, this.b.w, this.b.h); if (l.cp) g.drawImage(l.cp.canvas, 0, 0); for (let i = l.n; i < l.done.length; i++) paintStroke(g, this.b, l.done[i]); this.#show(l, [0, 0, this.b.w, this.b.h]);
      await frame(); if (this.dead) return; t0 = performance.now();
    }
    onpart?.(1);
  }
  /** 有人做好新的快照：這幾筆已經在快照裡了。畫面不變，只是以後重畫從新的快照開始 */
  cover(ids, tiles) {
    const gone = new Set(ids);
    for (const l of this.layers.values()) { let last = -1; l.done.forEach((s, i) => { if (gone.has(s.id)) last = i; }); if (last >= 0 && !l.cp) { l.cp = this.b.sheet(); this.#tiles(l, l.cp); } while (l.n <= last) paintStroke(l.cp, this.b, l.done[l.n++]); l.n -= l.done.slice(0, l.n).filter((s) => gone.has(s.id)).length; l.done = l.done.filter((s) => !gone.has(s.id)); l.tiles = tiles[l.id] || null; }
    for (const id of ids) this.ids.delete(id);
  }

  // ---------- 正在畫 ----------
  /** 開始一筆。me＝我自己的（手到哪畫到哪）；別人的會照著收到的點慢慢長出來 */
  begin(s, me = false) { const l = this.layer(s.l), x = { s, l, me, brush: new Brush(this.b, s), pts: [], at: 0, shown: 0 }; if (!l.hold) { l.hold = this.b.take(); l.hold.globalAlpha = 1; l.hold.globalCompositeOperation = 'copy'; l.hold.drawImage(l.view.canvas, 0, 0); l.hold.globalCompositeOperation = 'source-over'; } l.live.add(x); this.lives.set(s.id, x); return x; }
  feed(x, pts) { x.pts.push(...pts); this.wake(); }
  /** 別人的這一筆現在總共有這些點 */
  grow(s) {
    let x = this.lives.get(s.id); const pts = unpack(s.p); if (!x) { x = this.begin(s); x.t0 = performance.now(); } if (pts.length <= x.pts.length) return x;
    x.from = x.at; x.t0 = performance.now(); x.pts = pts; this.wake(); return x;
  }
  /** 畫完了：正在畫的那一份收掉，換成最後的樣子 */
  done(id, s) {
    const x = this.lives.get(id); if (!x) { if (s) this.add(s); return; }
    this.lives.delete(id); const l = x.l, r = x.brush.rect; l.live.delete(x); if (s) this.add(s); this.#show(l, r); x.brush.free(); x.brush = null;
    if (!l.live.size && l.hold) { const g = l.hold; l.hold = null; g.clearRect(0, 0, this.b.w, this.b.h); this.b.give(g); }
  }
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame((t) => this.tick(t)); }
  tick() {
    this.raf = 0; const now = performance.now(), dirty = new Map(); let more = false;
    for (const x of this.lives.values()) {
      let to = x.pts.length; if (!x.me) { to = Math.min(to, Math.ceil(x.from + (x.pts.length - x.from) * Math.min(1, (now - x.t0) / 340)) || 0); if (to < x.pts.length) more = true; }
      if (to > x.at) { x.brush.feed(x.pts.slice(x.at, to)); x.at = to; dirty.set(x.l, grow(dirty.get(x.l), x.brush.took())); }
    }
    for (const [l, r] of dirty) this.#show(l, r);
    this.ontick?.(); if (more) this.wake();
  }
  /** 別人的筆尖現在在哪 */
  tipOf(x) { return x.pts[Math.max(0, x.at - 1)] || null; }

  // ---------- 拿出來 ----------
  /** 疊成一張圖。back(ctx, w, h) 先畫底（紙、參考圖）；k 縮放 */
  flat({ k = 1, back, only, all = false } = {}) {
    const c = document.createElement('canvas'); c.width = Math.round(this.b.w * k); c.height = Math.round(this.b.h * k); const g = c.getContext('2d', { willReadFrequently: k < 1 }); g.imageSmoothingQuality = 'high'; back?.(g, c.width, c.height);
    for (const id of only || this.z || this.layers.keys()) { const l = this.layers.get(id); if (!l || (l.off && !all)) continue; g.globalAlpha = l.o / 100; g.drawImage((l.hold || l.view).canvas, 0, 0, c.width, c.height); } g.globalAlpha = 1; return c;
  }
  /** 紙上這一點的顏色 */
  pickAt(x, y, back) {
    const c = document.createElement('canvas'); c.width = c.height = 3; const g = c.getContext('2d', { willReadFrequently: true }), X = Math.round(this.b.px(x)) - 1, Y = Math.round(this.b.py(y)) - 1; back?.(g, X, Y);
    for (const id of this.z || this.layers.keys()) { const l = this.layers.get(id); if (!l || l.off) continue; g.globalAlpha = l.o / 100; g.drawImage(l.view.canvas, X, Y, 3, 3, 0, 0, 3, 3); }
    const d = g.getImageData(0, 0, 3, 3).data, m = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < 9; i++) s += d[i * 4 + k]; return Math.round(s / 9); }); return '#' + m.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
}
