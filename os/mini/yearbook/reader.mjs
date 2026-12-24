// 一本可以翻的書。手機一次看一頁：鏡頭在跨頁裡左右移，到了書邊才翻頁；寬的畫面看得到整個跨頁。
//   const r = new Reader({ count: () => 跨頁數（含封面、封底）, face: (i) => 'front' | 'open' | 'back', paint: (i, px) => Promise<畫布>, sig: (i) => 內容變了就變的字串,
//                          bare: (i, side) => 一次看一頁時，這一面可以跳過, hit: (i, 點得到的地方) => { label, run } 或 null, text: (i) => 給報讀的字, label: (i, side) => '第 12、13 頁', onturn(i, side), cloth: () => 書布顏色 });
//   r.el 放進畫面；r.go(i, side)、r.next()、r.prev()、r.refresh() 內容改了、r.close()
// 翻頁只動 transform 和 opacity：左頁、右頁、正在翻的那一張（正反兩面）各是一塊畫布。
import { h, paint } from '../../social/kit.mjs';
import { PAPER } from './spread.mjs';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => (t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2), out = (t) => 1 - (1 - t) ** 3, calm = matchMedia('(prefers-reduced-motion: reduce)'), KEEP = 7;

export class Reader {
  constructor(o) {
    this.o = o; this.i = o.at ?? 0; this.side = this.i ? 0 : 1; this.cache = new Map(); this.line = []; this.p = 0;
    const cv = (c) => h('canvas', { class: c }); this.L = cv('yb-pg l'); this.R = cv('yb-pg r'); this.F = cv('f'); this.B = cv('b');
    this.leaf = h('div.yb-leaf', { hidden: true }, this.F, this.B, h('i.sh')); this.hitsEl = h('div.yb-hits'); this.read = h('p.so-sr', { 'aria-live': 'polite' });
    this.cam = h('div.yb-cam', h('i.yb-bd.l'), h('i.yb-bd.r'), h('i.yb-blk.l'), h('i.yb-blk.r'), this.L, this.R, h('i.yb-cast.l'), h('i.yb-cast.r'), this.leaf, this.hitsEl); this.el = h('div.yb-stage', { tabindex: '0', role: 'group', 'aria-roledescription': '書', 'aria-label': o.title || '回憶冊，左右鍵翻頁' }, this.cam, this.read);
    this.ob = new ResizeObserver(() => this.#fit()); this.ob.observe(this.el); const on = (t, f, x) => this.el.addEventListener(t, f, x); on('pointerdown', (e) => this.#down(e)); on('pointermove', (e) => this.#move(e)); on('pointerup', (e) => this.#up(e)); on('pointercancel', (e) => this.#up(e, true)); on('click', (e) => this.#click(e), true); on('dragstart', (e) => e.preventDefault());
    on('keydown', (e) => { const k = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (k) { e.preventDefault(); if (k > 0) this.next(); else this.prev(); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); this.go(e.key === 'Home' ? 0 : this.n - 1); } });
  }
  get n() { return this.o.count(); }
  close() { this.ob.disconnect(); cancelAnimationFrame(this.raf); this.closed = true; for (const c of this.cache.values()) c.c && (c.c.width = 1); this.cache.clear(); }

  // ---------- 大小 ----------
  #fit() {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H || this.closed) return; const mx = W > 700 ? 40 : 20, my = 18, k = this.el.getBoundingClientRect().width / this.el.offsetWidth || 1, one = Math.min(W - mx * 2, (H - my * 2) * .75), two = Math.min((W - mx * 2) / 2, (H - my * 2) * .75), both = two >= one * .72 || two * k >= 330, pw = Math.max(80, Math.floor(both ? two : one)), px = Math.min(2600, Math.round(pw * k * Math.min(3, window.devicePixelRatio || 1)) * 2);
    if (pw === this.pw && W === this.W && H === this.H && both === this.both && px === this.px) return; const fresh = px !== this.px; Object.assign(this, { W, H, pw, ph: Math.round(pw * 4 / 3), both, px }); this.cam.style.width = pw * 2 + 'px'; this.cam.style.height = this.ph + 'px'; this.cam.style.top = Math.round((H - this.ph) / 2) + 'px'; this.el.classList.toggle('both', both);
    if (fresh) for (const c of this.cache.values()) c.old = true; if (this.turn) this.#stop(); this.#show();
  }
  /** 鏡頭看著哪裡（跨頁的座標） */
  #eye(i, side) { const f = this.o.face(i); return f === 'front' ? 1.5 : f === 'back' ? .5 : this.both ? 1 : side ? 1.5 : .5; }
  #look(x) { this.x = x; this.cam.style.transform = `translate3d(${(this.W / 2 - x * this.pw).toFixed(2)}px, 0, 0)`; }

  // ---------- 畫 ----------
  #want(i) {
    if (i < 0 || i >= this.n || !this.px) return null; const sig = this.o.sig(i), hit = this.cache.get(i); if (hit) { this.cache.delete(i); this.cache.set(i, hit); } if ((!hit || hit.sig !== sig || hit.old) && !this.line.includes(i)) { this.line.unshift(i); this.#work(); } return hit?.c || null;
  }
  async #work() {
    if (this.busy) return; this.busy = true;
    while (this.line.length && !this.closed) {
      const near = this.line.indexOf(this.i), i = this.line.splice(near >= 0 ? near : 0, 1)[0]; if (i >= this.n || Math.abs(i - this.i) > 3) continue; const sig = this.o.sig(i), px = this.px; let c = null; try { c = await this.o.paint(i, px); } catch (e) { console.warn('[yearbook]', e); } if (this.closed) return; if (!c) continue;
      const old = this.cache.get(i); this.cache.delete(i); this.cache.set(i, { c, sig, old: px !== this.px }); if (old?.c && old.c !== c) setTimeout(() => { old.c.width = 1; }, 60); while (this.cache.size > KEEP) { const [far] = [...this.cache.keys()].filter((k) => Math.abs(k - this.i) > 1); if (far == null) break; const x = this.cache.get(far); this.cache.delete(far); x.c.width = 1; }
      if (this.turn ? i === this.turn.a || i === this.turn.b : i === this.i) this.turn ? this.#faces() : this.#show(true); await new Promise((r) => setTimeout(r, 0));
    }
    this.busy = false; if (this.line.length && !this.closed) this.#work();
  }
  /** 把第 i 個跨頁的一半搬到一塊畫布上；half 0 左 1 右 */
  #put(el, i, half) {
    const f = i < 0 || i >= this.n ? null : this.o.face(i), none = !f || (f === 'front' && !half) || (f === 'back' && half); el.hidden = none; if (none) return; const src = this.#want(i), w = this.px / 2, hh = Math.round(w * 4 / 3), whole = f !== 'open', key = i + ':' + half; if (!src && el.dataset.at === key && el.width === w) return; if (el.width !== w || el.height !== hh) { el.width = w; el.height = hh; } el.dataset.at = src ? key : ''; const g = el.getContext('2d');
    if (!src) { g.fillStyle = whole ? this.o.cloth() : PAPER; g.fillRect(0, 0, w, hh); return; } const half2 = whole ? src.width : src.width / 2; g.drawImage(src, whole ? 0 : half * half2, 0, half2, src.height, 0, 0, w, hh);
  }
  /** 靜止的樣子 */
  #show(quiet) {
    if (!this.pw) return; this.i = clamp(this.i, 0, this.n - 1); const i = this.i, f = this.o.face(i), c = this.cam; this.#put(this.L, i, 0); this.#put(this.R, i, 1); this.leaf.hidden = true; c.style.setProperty('--cloth', this.o.cloth()); c.dataset.at = f; this.#thick(i); this.#cast(0, 0); this.#look(this.#eye(i, this.side)); this.#hits();
    if (!quiet || !this.read.textContent) this.read.textContent = this.o.label(i, this.side) + '。' + (this.o.text?.(i) || ''); this.#want(i + 1); this.#want(i - 1); this.#want(i);
  }
  #thick(i) { const n = Math.max(1, this.n - 2), a = clamp((i - 1) / n, 0, 1); this.cam.style.setProperty('--tl', (a * 4).toFixed(2) + 'px'); this.cam.style.setProperty('--tr', ((1 - a) * 4).toFixed(2) + 'px'); }
  #cast(l, r) { const [a, b] = this.cam.querySelectorAll('.yb-cast'); a.style.opacity = l.toFixed(3); b.style.opacity = r.toFixed(3); }
  #hits() {
    const c = this.cache.get(this.i)?.c, u = this.pw / 600, min = 44 / u; if (this.o.face(this.i) !== 'open' || !c?.hits) return paint(this.hitsEl, []);
    const list = c.hits.map((q) => { const x = this.o.hit?.(this.i, q); if (!x) return null; let { x: a, y: b, w, h: hh } = q; if (w < min) { a -= (min - w) / 2; w = min; } if (hh < min) { b -= (min - hh) / 2; hh = min; } a = clamp(a, 0, 1200 - w); b = clamp(b, 0, 800 - hh); return { q, x, a, b, w, hh }; }).filter(Boolean).sort((m, n) => n.w * n.hh - m.w * m.hh);
    paint(this.hitsEl, list.map(({ q, x, a, b, w, hh }) => h('button', { key: q.k + (q.i ?? ''), class: ['k-' + q.k, x.empty && 'empty', x.on && 'on'], 'aria-label': x.label, title: '', onclick: x.run, tabindex: !this.both && this.side !== (a + w / 2 > 600 ? 1 : 0) ? '-1' : '0', style: { left: a / 12 + '%', top: b / 8 + '%', width: w / 12 + '%', height: hh / 8 + '%' } })));
  }
  refresh() { if (this.turn) return; this.i = clamp(this.i, 0, this.n - 1); this.#show(true); }

  // ---------- 翻 ----------
  /** a、b：低的跨頁和高的跨頁；p 0＝看得到 a，1＝看得到 b */
  #open(a, b, side) { const cur = this.i; this.turn = { a, b, side, dir: b === cur ? -1 : 1, from: this.x }; this.turn.to = this.#eye(this.turn.dir > 0 ? b : a, side); this.leaf.hidden = false; this.hitsEl.replaceChildren(); const c = this.cam; c.dataset.at = 'turn'; c.classList.toggle('from-front', this.o.face(a) === 'front'); c.classList.toggle('to-back', this.o.face(b) === 'back'); this.leaf.dataset.cover = this.o.face(a) === 'front' ? 'front' : this.o.face(b) === 'back' ? 'back' : ''; this.#faces(); }
  #faces() { const { a, b } = this.turn; this.#put(this.L, a, 0); this.#put(this.F, a, 1); this.#put(this.B, b, 0); this.#put(this.R, b, 1); }
  #lay(p) {
    this.p = p; const { dir, from, to } = this.turn, deg = -180 * p, back = p > .5, lift = Math.sin(p * Math.PI); this.leaf.style.transform = `perspective(${Math.round(this.pw * 5.6)}px) rotateY(${deg.toFixed(2)}deg)`; this.F.style.visibility = back ? 'hidden' : 'visible'; this.B.style.visibility = back ? 'visible' : 'hidden'; this.leaf.lastChild.style.opacity = (lift * .34).toFixed(3); this.#cast(back ? lift * .5 : 0, back ? 0 : lift * .5); this.#look(from + (to - from) * (dir > 0 ? p : 1 - p));
  }
  /** 翻到一半版面變了（轉方向、底下的按鈕收起來）：自己在翻的就算翻到了，手指拉著的回到原來那頁 */
  #stop() { cancelAnimationFrame(this.raf); const t = this.turn, ok = t && !this.d; this.turn = null; this.leaf.hidden = true; this.cam.classList.remove('from-front', 'to-back'); if (ok) { this.i = t.dir > 0 ? t.b : t.a; this.side = t.side; setTimeout(() => this.o.onturn?.(this.i, this.side), 0); } }
  #end(done) { const t = this.turn; this.turn = null; if (done) { this.i = t.dir > 0 ? t.b : t.a; this.side = t.side; } this.cam.classList.remove('from-front', 'to-back'); this.#show(); if (done) this.o.onturn?.(this.i, this.side); }
  #run(from, to, ms, step, done, f = ease) { cancelAnimationFrame(this.raf); if (calm.matches || ms < 20) { step(to); done(); return; } const t0 = performance.now(), tick = (t) => { const k = clamp((t - t0) / ms, 0, 1); step(from + (to - from) * f(k)); if (k < 1) this.raf = requestAnimationFrame(tick); else done(); }; this.raf = requestAnimationFrame(tick); }
  /** 翻到第 i 個跨頁；side 0 左頁 1 右頁（只有一次看一頁時有差） */
  go(i, side = 0, { now = false } = {}) {
    i = clamp(i, 0, this.n - 1); if (this.o.face(i) === 'front') side = 1; if (this.o.face(i) === 'back') side = 0; if (!this.both && this.o.face(i) === 'open' && this.o.bare?.(i, side)) side = 1 - side; if (this.turn) { cancelAnimationFrame(this.raf); this.#end(true); }
    if (!this.pw || now) { this.i = i; this.side = side; this.#show(); this.o.onturn?.(i, side); return; }
    if (i === this.i) { if (side === this.side) return; const a = this.x, b = this.#eye(i, side); this.side = side; this.#run(a, b, 300, (x) => this.#look(x), () => { this.#show(true); this.o.onturn?.(this.i, side); }, out); return; }
    const up = i > this.i; this.#open(up ? this.i : i, up ? i : this.i, side); this.#lay(up ? 0 : 1); this.#run(up ? 0 : 1, up ? 1 : 0, 400, (p) => this.#lay(p), () => this.#end(true));
  }
  /** 往前往後一步會到哪裡。一次看一頁的時候，空白的那一面不停 */
  #step(d) {
    const one = (i) => !this.both && this.o.face(i) === 'open', skip = (i, s) => one(i) && !!this.o.bare?.(i, s), i = this.i, s = this.side;
    if (d > 0) return one(i) && !s && !skip(i, 1) ? [i, 1] : i < this.n - 1 ? [i + 1, skip(i + 1, 0) ? 1 : 0] : null; return one(i) && s && !skip(i, 0) ? [i, 0] : i > 0 ? [i - 1, skip(i - 1, 1) ? 0 : 1] : null;
  }
  next() { const s = this.#step(1); if (s) this.go(...s); return !!s; } prev() { const s = this.#step(-1); if (s) this.go(...s); return !!s; }
  can(d) { return !!this.#step(d); }

  // ---------- 手指 ----------
  #at(e) { const r = this.el.getBoundingClientRect(), k = r.width / this.el.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }
  #down(e) { if (e.button > 0 || this.d || this.turn) return; const [x, y] = this.#at(e); this.d = { id: e.pointerId, x, y, on: false, t: e.timeStamp, log: [[x, e.timeStamp]] }; this.moved = false; }
  #move(e) {
    const d = this.d; if (!d || e.pointerId !== d.id) return; const [x, y] = this.#at(e), dx = x - d.x, dy = y - d.y; d.log.push([x, e.timeStamp]); if (d.log.length > 6) d.log.shift();
    if (!d.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { this.d = null; return; } if (Math.abs(dx) < 9) return; d.on = true; this.moved = true; try { this.el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } d.dir = dx < 0 ? 1 : -1; d.x = x; d.go = this.#step(d.dir); cancelAnimationFrame(this.raf); if (d.go && d.go[0] !== this.i) { this.#open(Math.min(this.i, d.go[0]), Math.max(this.i, d.go[0]), d.go[1]); this.#lay(d.dir > 0 ? 0 : 1); } d.x0 = this.x; return; }
    const go = clamp(-(x - d.x) * d.dir, 0, this.pw * 1.02); if (!d.go) { this.#look(d.x0 + d.dir * 14 * (1 - Math.exp(-go / 60)) / this.pw); return; } d.p = clamp(go / this.pw, 0, 1); if (this.turn) this.#lay(d.dir > 0 ? d.p : 1 - d.p); else this.#look(d.x0 + d.dir * d.p);
  }
  #up(e, lost) {
    const d = this.d; if (!d || e.pointerId !== d.id) return; this.d = null; if (!d.on) return; const [a, ta] = d.log[0], [b, tb] = d.log.at(-1), v = tb - ta > 4 && e.timeStamp - tb < 90 ? -(b - a) / (tb - ta) * d.dir : 0, p = d.p || 0, ok = !lost && d.go && (p > .42 ? v > -.25 : v > .3); setTimeout(() => { this.moved = false; }, 60);
    if (this.turn) { const now = this.p, end = d.dir > 0 === ok ? 1 : 0; this.#run(now, end, Math.max(140, 380 * Math.abs(end - now)), (q) => this.#lay(q), () => this.#end(ok), out); return; }
    if (d.go && ok) this.side = d.go[1]; const to = this.#eye(this.i, this.side); this.#run(this.x, to, 240, (x) => this.#look(x), () => { this.#show(true); if (ok) this.o.onturn?.(this.i, this.side); }, out);
  }
  #click(e) {
    if (this.moved) { e.preventDefault(); e.stopPropagation(); this.moved = false; return; } if (!e.detail) return;   // 用鍵盤按的照常
    const [x] = this.#at(e), edge = Math.max(44, this.W * .13), dir = x < edge ? -1 : x > this.W - edge ? 1 : 0, still = this.o.face(this.i) !== 'open'; if (still && !dir) { e.preventDefault(); e.stopPropagation(); if (this.o.face(this.i) === 'front') this.next(); else this.go(0); return; } if (!dir || (this.o.editing?.() && e.target.closest?.('.yb-hits button'))) return; e.preventDefault(); e.stopPropagation(); if (dir > 0) this.next(); else this.prev();
  }
}
