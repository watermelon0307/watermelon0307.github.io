// 排版和翻頁。直排的書往左翻（右邊裝訂），橫排的往右翻；大螢幕攤開兩頁。
// 直排：每一行一樣寬，一頁剛好幾行，所以整條內文橫著移一頁就是翻頁，不會切到字。橫排用瀏覽器的分欄。
//   const P = new Pager({ move(state), tap(partId, 段落) });  P.load(章, { part })
//   章＝{ key, name, build() → 節點, lead() 開頭那一頁, tail() 最後那一頁 }
import { h, paint } from '../../social/kit.mjs';
import { paras, bits, BREAK, upright } from './words.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const tcy = (t) => upright(t).map((x, i) => (i % 2 ? h('i.tcy', x) : x));
const inline = (t, o) => bits(t).map((x) => (typeof x === 'string' ? (o.v ? tcy(x) : x) : x.em ? h('em', x.em) : o.link ? o.link(x.to, x.text) : x.text));
/** 內文 → 一段一段的節點。o：id 哪一段、v 直排、drop 第一個字放大、by 開頭標誰寫的、end 最後面接什麼、link(目標, 字) */
export function typeset(text, o = {}) {
  const l = paras(text), first = l.findIndex((x) => x !== BREAK), last = l.length - 1;
  return l.map((p, i) => { if (p === BREAK) return h('p.cowrite-br', { key: o.id + i, 'data-p': o.id }, '＊'); const big = o.drop && i === first && /^[\p{Script=Han}\p{L}]/u.test(p) && p.length > 56, c = big ? [...p][0] : ''; return h('p', { key: o.id + i, 'data-p': o.id, 'data-i': i, class: [i === first && 'first', big && 'cap'], 'data-no-hans': '' }, i === first && o.by, big ? [h('span.drop', c), inline(p.slice(c.length), o)] : inline(p, o), i === last && o.end); });
}

export class Pager {
  constructor(on = {}) {
    this.on = on; this.ch = []; this.at = { c: 0, p: 0 }; this.n = []; this.o = { dir: 'v', size: 18 };
    this.el = h('div.cowrite-pager', { keep: true, tabindex: '0', role: 'group', 'aria-label': '內文' }); this.sheets = [0, 1].map(() => { const strip = h('div.strip', { keep: true }), win = h('div.win', { keep: true }, strip); return { el: h('div.sheet', { keep: true }, h('span.run', { keep: true }), win, h('span.no', { keep: true })), win, strip }; });
    this.ro = new ResizeObserver(() => { if (this.el.clientWidth !== this.W || this.el.clientHeight !== this.H) this.fit(); }); this.ro.observe(this.el); this.#hands();
  }
  close() { this.ro.disconnect(); clearTimeout(this.t); this.dead = true; }
  look(o) { Object.assign(this.o, o); this.fit(true); }
  get v() { return this.o.dir === 'v'; }

  /** 照現在的大小算一頁幾行 */
  fit(force) {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !H) return; const keep = this.W ? this.here() : this.want; if (!force && W === this.W && H === this.H) return; this.W = W; this.H = H;
    const two = W >= 700 && W > H * .72, fs = this.o.size, lh = Math.round(fs * (this.v ? 1.86 : 1.8)), sw = two ? Math.min(W / 2, 520) : W, mx = two ? 44 : 26, top = two ? 58 : 46, bot = two ? 50 : 40, aw = sw - mx * 2, ah = Math.min(H, two ? 900 : 1400) - top - bot;
    this.two = two; this.pw = this.v ? Math.floor(aw / lh) * lh : Math.floor(aw / fs) * fs; this.ph = this.v ? Math.floor(ah / fs) * fs : Math.floor(ah / lh) * lh; this.gap = this.v ? 0 : 40; const s = this.el.style; for (const [k, x] of Object.entries({ fs, lh, pw: this.pw, ph: this.ph, sw, sh: top + bot + this.ph, top, gap: this.gap })) s.setProperty('--' + k, x + 'px');
    this.el.classList.toggle('two', two); this.el.classList.toggle('v', this.v); this.el.classList.toggle('h', !this.v); paint(this.el, (two ? (this.v ? [1, 0] : [0, 1]) : [0]).map((i) => this.sheets[i].el)); this.n = []; this.sig = []; this.#show(keep || {});
  }
  /** 換內容。part＝停在哪一段；end＝停在最後 */
  load(ch, where) { this.ch = ch; this.n.length = Math.min(this.n.length, ch.length); if (!this.W) { this.want = where; return; } const keep = where || this.here(); this.#show(keep); }
  /** 只重畫開頭和最後那一頁（輪到誰、誰正在寫），內文不動 */
  touch(ch) { this.ch = ch; const c = ch[this.at.c]; if (!c) return; for (const s of this.sheets) for (const n of s.strip.children) { const k = n.dataset.leaf; if (k && c[k]) paint(n, c[k]()); } }
  /** 現在看到哪裡：{ part, c, p, end } */
  here() { const f = this.sheets[0].strip.querySelector('.flow'), id = f && this.#first(f); return { part: id, c: this.at.c, p: this.at.p, end: this.at.c === this.ch.length - 1 && this.at.p >= this.#last(this.at.c) }; }
  #first(f) { const x0 = (this.at.p - this.#lead(this.at.c)) * (this.pw + this.gap); if (x0 < 0) return null; let out = null; for (const n of f.children) { const x = this.#x(n, f); if (x > x0 + 2) break; out = n.dataset.p || out; if (x >= x0 - 1 && n.dataset.p) return n.dataset.p; } return out; }
  #x(n, f) { return this.v ? f.offsetWidth - n.offsetLeft - n.offsetWidth : n.offsetLeft; }
  #lead(c) { return this.ch[c]?.lead ? 1 : 0; }
  #last(c) { return Math.max(0, (this.n[c] || 1) - 1); }

  // ---------- 畫 ----------
  #strip(sh, c) {
    const ch = this.ch[c]; if (!ch) { paint(sh.strip, null); return; } const step = this.pw + this.gap, side = this.v ? 'right' : 'left', L = this.#lead(c), text = ch.build(), flow = h('div.flow', { key: 'f' + ch.key, style: { [side]: L * step + 'px' } }, text);
    paint(sh.strip, [L ? h('div.leaf', { key: 'lead', 'data-leaf': 'lead', style: { [side]: '0px' } }, ch.lead()) : null, flow]); const f = sh.strip.querySelector('.flow'), n = !f.childElementCount ? 0 : this.v ? Math.max(1, Math.ceil((f.offsetWidth - 1) / this.pw)) : Math.max(1, Math.round((f.scrollWidth + this.gap) / step));
    if (ch.tail) sh.strip.append(h('div.leaf', { key: 'tail', 'data-leaf': 'tail', style: { [side]: (L + n) * step + 'px' } }, ch.tail())); return L + n + (ch.tail ? 1 : 0);
  }
  #show({ c = 0, p = 0, part, end } = {}) {
    if (!this.ch.length) { for (const s of this.sheets) paint(s.strip, null); return; } if (part) { const i = this.ch.findIndex((x) => x.parts?.includes(part)); if (i >= 0) c = i; else part = null; } if (end) c = this.ch.length - 1; c = Math.min(c, this.ch.length - 1);
    const n = this.#strip(this.sheets[0], c); this.n[c] = this.two && n % 2 && c < this.ch.length - 1 ? n + 1 : n; if (this.two) this.#strip(this.sheets[1], c); if (part) { const f = this.sheets[0].strip.querySelector('.flow'), el = f?.querySelector(`[data-p="${part}"]`); if (el) p = this.#lead(c) + Math.floor((this.#x(el, f) + 1) / (this.pw + this.gap)); } if (end) p = this.n[c] - 1;
    this.at = { c, p: this.#snap(Math.max(0, Math.min(p, this.n[c] - 1))) }; this.#move(false); this.#count();
  }
  #snap(p) { return this.two ? p - (p % 2) : p; }
  #move(slide, drag = 0) {
    const { c, p } = this.at, step = this.pw + this.gap, dir = this.v ? 1 : -1; this.sheets.forEach((s, i) => { s.strip.style.transition = slide && !still() ? 'transform .28s cubic-bezier(.22,.7,.2,1)' : 'none'; s.strip.style.transform = `translate3d(${(p + i) * step * dir + drag}px,0,0)`; const no = this.#no(c, p + i); s.el.lastChild.textContent = no || ''; s.el.firstChild.textContent = this.#plain(c, p + i) ? this.ch[c].name || '' : ''; s.el.classList.toggle('bare', !this.#plain(c, p + i)); });
    if (!drag) this.on.move?.(this.state);
  }
  #plain(c, p) { const L = this.#lead(c), n = this.n[c] || 0; return p >= L && p < n - (this.ch[c].tail ? 1 : 0); }
  #no(c, p) { if (!this.#plain(c, p)) return ''; let k = 0; for (let i = 0; i < c; i++) { if (this.n[i] == null) return ''; k += this.n[i]; } return String(k + p + 1); }
  get state() { const { c, p } = this.at, all = this.ch.length && this.ch.every((_, i) => this.n[i] != null) ? this.n.reduce((a, b) => a + b, 0) : 0; let k = p + 1; for (let i = 0; i < c; i++) k += this.n[i] || 0; return { c, p, n: this.n[c] || 1, page: k, all, first: !c && !p, end: c === this.ch.length - 1 && p + (this.two ? 1 : 0) >= (this.n[c] || 1) - 1, ch: this.ch[c] }; }
  /** 其他章有幾頁：有空再慢慢算，算完頁碼和目錄才有數字 */
  #count() { clearTimeout(this.t); const i = this.ch.findIndex((_, j) => this.n[j] == null); if (i < 0) { this.on.count?.(this.n); return; } this.t = setTimeout(() => { if (this.dead) return; this.ghost ||= { strip: h('div.strip') }; const box = h('div.win.ghost', this.ghost.strip); this.el.append(box); const n = this.#strip(this.ghost, i); box.remove(); this.n[i] = this.two && n % 2 && i < this.ch.length - 1 ? n + 1 : n; if (this.n.every((x) => x != null) && this.n.length === this.ch.length) this.#move(false); this.#count(); }, 30); }

  // ---------- 翻 ----------
  go(d) {
    const k = this.two ? 2 : 1, { c, p } = this.at; if (d > 0 && p + k < this.n[c]) { this.at.p = p + k; this.#move(true); } else if (d < 0 && p > 0) { this.at.p = Math.max(0, p - k); this.#move(true); }
    else if (d > 0 && c + 1 < this.ch.length) this.jump({ c: c + 1, p: 0 }, 1); else if (d < 0 && c > 0) this.jump({ c: c - 1, p: 1e6 }, -1); else this.#move(true);
  }
  jump(where, d = 1) { this.#show(where); if (!still()) for (const s of this.sheets) s.strip.animate([{ opacity: 0, translate: (this.v ? -1 : 1) * d * 26 + 'px 0' }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.22,.7,.2,1)' }); }
  #hands() {
    let g = null; const el = this.el, at = (e) => { const r = el.getBoundingClientRect(), k = r.width / el.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }, next = (dx) => (this.v ? dx > 0 : dx < 0) ? 1 : -1;
    el.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('button,a,input,textarea,[role="button"]')) return; g = { id: e.pointerId, x: at(e)[0], y: at(e)[1], t: performance.now(), dx: 0, go: 0, target: e.target }; });
    el.addEventListener('pointermove', (e) => { if (g?.id !== e.pointerId) return; const [x, y] = at(e); g.dx = x - g.x; g.go = Math.max(g.go, Math.hypot(g.dx, y - g.y)); if (!g.on && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(y - g.y)) { g.on = true; try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } } if (g.on) { const s = this.state, d = next(g.dx), stop = (d > 0 && s.end) || (d < 0 && s.first); this.#move(false, stop ? g.dx * .22 : g.dx); } });
    const up = (e, lost) => { const q = g; if (q?.id !== e.pointerId) return; g = null; if (q.on) { const quick = Math.abs(q.dx) / Math.max(1, performance.now() - q.t) > .3; if (!lost && (Math.abs(q.dx) > this.pw * .28 || (quick && Math.abs(q.dx) > 24))) this.go(next(q.dx)); else this.#move(true); return; } if (lost || q.go > 8) return; const [x] = at(e), W = el.clientWidth, z = this.two ? .16 : .24; if (x < W * z) this.go(this.v ? 1 : -1); else if (x > W * (1 - z)) this.go(this.v ? -1 : 1); else { const p = q.target.closest?.('[data-p]'); if (p) this.on.tap?.(p.dataset.p, +p.dataset.i || 0, p); } };
    el.addEventListener('pointerup', (e) => up(e)); el.addEventListener('pointercancel', (e) => up(e, true)); el.addEventListener('keydown', (e) => { const k = { ArrowLeft: this.v ? 1 : -1, ArrowRight: this.v ? -1 : 1, PageDown: 1, PageUp: -1, ' ': 1 }[e.key]; if (!k || e.target !== el) return; e.preventDefault(); this.go(k); });
    el.addEventListener('wheel', (e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX * (this.v ? -1 : 1) : e.deltaY; if (Math.abs(d) < 12 || performance.now() - (this.wheel || 0) < 360) return; this.wheel = performance.now(); this.go(d > 0 ? 1 : -1); }, { passive: true });
  }
}
