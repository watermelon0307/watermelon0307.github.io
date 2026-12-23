// 共享資料庫的試算表：直的橫的都在同一層捲，第一欄與表頭黏住，只畫看得到的列（八百列也一樣快）。
//   const g = new Grid(v.body, { onpick(row, col), onhead(col), onadd(), ongroup(key), held() })
//   g.set({ cols, lines, ctx, sel, sort, sums, … })；g.el 放進畫面；g.reveal(rowId, colId) 捲到看得見
// lines：[{ g: 分組 } | { r: 列 }]，由外面算好順序；這裡只管位置與節點。
import { h, icon, paint } from '../social/kit.mjs';
import * as M from './table-model.mjs';
import { show } from './table-cell.mjs';

const ROW = 48, GROUP = 52;
export class Grid {
  constructor(box, o) {
    this.box = box; this.o = o; this.nodes = new Map(); this.s = null; this.sig = ''; this.tops = [];
    this.head = h('div.tb-head', { role: 'row' }); this.rows = h('div.tb-rows', { role: 'rowgroup', onclick: (e) => this.#hit(e), oncontextmenu: (e) => { const r = e.target.closest?.('.tb-row'); if (r && this.o.onmenu) { e.preventDefault(); this.o.onmenu(r.dataset.r, e); } } }); this.sums = h('div.tb-sums', { role: 'row' });
    this.el = h('div.tb-grid', { role: 'grid', tabindex: '-1' }, this.head, this.rows, this.sums);
    this.onscroll = () => { this.raf ||= requestAnimationFrame(() => { this.raf = 0; this.draw(); }); };
    box.addEventListener('scroll', this.onscroll, { passive: true });
  }
  stop() { this.box.removeEventListener('scroll', this.onscroll); cancelAnimationFrame(this.raf); this.nodes.clear(); }
  #hit(e) {
    const c = e.target.closest('[data-c]'), r = e.target.closest('.tb-row'); if (r) { if (c) this.o.onpick(r.dataset.r, c.dataset.c, c); return; }
    const g = e.target.closest('.tb-group'); if (g) this.o.ongroup?.(g.dataset.g);
  }
  /** 數字不能只看到一半（會看成別的金額）：欄寬跟著最長的那個數字 */
  #wide(c, s) {
    const base = M.width(c); if (!['num', 'calc'].includes(c.t)) return base; let n = 0; const bare = { ...c, f: c.f === '%' ? '%' : '' }, long = (v) => { if (typeof v === 'number') n = Math.max(n, M.num(v, bare).length); };
    for (const r of s.rows) long(c.t === 'calc' ? M.calc(r, c, s.ctx) : M.raw(r, c)); if (c.s && s.rows.length) long(M.summarize(s.rows, c, c.s, s.ctx));
    return Math.max(base, Math.min(210, Math.ceil(n * 8.7) + 24));
  }
  set(s) {
    this.s = s; const vw = this.box.clientWidth, w = s.cols.map((c) => this.#wide(c, s)), plus = s.locked ? 20 : 56, pad = s.pad || 0, all = w.reduce((a, b) => a + b, 0) + plus + pad * 2;
    w[0] += 8; if (vw < 600) w[0] = Math.min(w[0], Math.max(132, Math.round(vw * .4))); if (all + 8 < vw) { const room = vw - all - 8; if (s.cols.length > 1) { w[0] += Math.round(room * .55); const rest = room - Math.round(room * .55); for (let i = 1; i < w.length; i++) w[i] += Math.floor(rest / (w.length - 1)); } else w[0] += room; }
    this.w = w; this.total = w.reduce((a, b) => a + b, 0) + plus + pad * 2;
    const sig = JSON.stringify([w, pad, s.cols.map((c) => [c.id, c.t, c.f, c.d, c.opts, c.e]), !!s.picking, s.locked, s.look]); if (sig !== this.sig) { this.sig = sig; this.nodes.clear(); }
    let y = 0; this.tops = s.lines.map((l) => { const t = y; y += l.g ? GROUP : ROW; return t; }); this.h = y;
    this.el.style.width = this.total + 'px'; this.el.style.setProperty('--first', w[0] + pad + 'px'); this.el.style.setProperty('--in', pad + 'px'); this.rows.style.height = y + 'px'; this.el.setAttribute('aria-rowcount', String(s.lines.filter((l) => l.r).length + 1));
    const dir = new Map((s.sort || []).map(([c, d]) => [c, d]));
    paint(this.head, s.cols.map((c, i) => h('button.tb-h', { key: c.id, role: 'columnheader', class: [!i && 'first', ['num', 'calc'].includes(c.t) ? 'num' : c.t === 'check' && 'check', dir.has(c.id) && 'on'], style: { width: w[i] + (i ? 0 : pad) + 'px' }, 'data-no-press': '', 'aria-sort': dir.has(c.id) ? (dir.get(c.id) > 0 ? 'ascending' : 'descending') : undefined, onclick: (e) => this.o.onhead(c.id, e.currentTarget) }, h('span.so-clip', c.n), ['num', 'calc'].includes(c.t) && c.f && c.f !== '%' && h('i', c.f), dir.has(c.id) && icon(dir.get(c.id) > 0 ? 'arrow-up' : 'arrow-down', 13))), !s.locked && h('button.tb-h.plus', { key: '+', 'aria-label': '加一欄', onclick: () => this.o.onadd() }, icon('plus', 18)));
    const any = s.cols.some((c) => c.s); this.sums.hidden = !any || !s.rows.length;
    if (!this.sums.hidden) paint(this.sums, s.cols.map((c, i) => { const v = c.s ? M.summarize(s.rows, c, c.s, s.ctx) : null; return h('span.tb-s', { key: c.id, class: [!i && 'first', ['num', 'calc'].includes(c.t) && 'num'], style: { width: w[i] + (i ? 0 : pad) + 'px' } }, !i && !c.s ? h('small', '共 ' + s.rows.length + ' 筆') : c.s ? [h('small', M.SUMS[c.s]), h('b', M.sumText(v, { ...c, f: c.f === '%' ? '%' : '' }, c.s))] : null); }));
    this.draw(true);
  }
  /** 看得到的是第幾行到第幾行 */
  #range() {
    const k = this.box.getBoundingClientRect(), r = this.rows.getBoundingClientRect(), z = k.width / (this.box.offsetWidth || 1) || 1, top = (k.top - r.top) / z, end = top + this.box.clientHeight, n = this.tops.length;
    if (!r.width && !k.width) return [0, Math.min(n, 24)];
    let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (this.tops[m] + GROUP < top - ROW * 5) a = m + 1; else b = m; }
    let c = a; while (c < n && this.tops[c] < end + ROW * 5) c++; return [a, Math.min(n, Math.max(c, a + 1))];
  }
  draw(force) {
    if (!this.s) return; const [a, b] = this.#range(); if (!force && a === this.a && b === this.b) return; this.a = a; this.b = b;
    const s = this.s, held = this.o.held?.() || new Map(), kids = [], used = new Set();
    for (let i = a; i < b; i++) {
      const l = s.lines[i], y = this.tops[i], key = l.g ? 'g:' + l.g.key : l.k || l.r.id; used.add(key); let n = this.nodes.get(key);
      if (l.g) { const g = l.g, mark = [g.name, g.tone, g.rows.length, g.sum, g.shut].join('|'); if (n?.mark !== mark) { n = { mark, el: this.#group(g) }; this.nodes.set(key, n); } }
      else { const r = l.r, sel = s.sel?.row === r.id ? s.sel.col : '', who = held.get(r.id), mark = [sel, who ? JSON.stringify(who) : '', s.picking ? s.picked.has(r.id) : '', r.id === s.flash, s.day].join('|'); if (n?.r !== r || n.mark !== mark) { n = { r, mark, el: this.#row(r, sel, who) }; this.nodes.set(key, n); } }
      n.el.style.top = y + 'px'; kids.push(n.el);
    }
    if (this.nodes.size > 400) for (const k of this.nodes.keys()) if (!used.has(k)) this.nodes.delete(k);
    // 節點自己留著重用，所以不走 paint：只拿掉看不到的、補上新的
    const act = document.activeElement, at = this.rows.contains(act) && act.dataset.c ? [act.closest('.tb-row')?.dataset.r, act.dataset.c] : null, keep = new Set(kids);
    for (const el of [...this.rows.children]) if (!keep.has(el)) el.remove();
    let cur = this.rows.firstChild; for (const el of kids) { if (el === cur) cur = cur.nextSibling; else this.rows.insertBefore(el, cur); }
    if (at && !act.isConnected) this.focus(at[0], at[1]);
  }
  focus(rowId, colId) { this.rows.querySelector(`.tb-row[data-r="${rowId}"] > [data-c="${colId}"]`)?.focus({ preventScroll: true }); }
  #group(g) {
    return h('div.tb-group', { data: { g: g.key } }, h('button', { 'aria-expanded': !g.shut, 'data-no-press': '' }, icon('chevron-down', { class: g.shut && 'shut', style: { '--i': '16px' } }), g.tone ? h('span.so-tag', { class: g.tone }, g.name) : h('b', { 'data-no-hans': '' }, g.name), h('small', String(g.rows.length)), g.sum && h('small.sum', g.sum)));
  }
  #row(r, sel, who) {
    const s = this.s;
    return h('div.tb-row', { role: 'row', data: { r: r.id }, class: [r.id === s.flash && 'flash', s.picking && s.picked.has(r.id) && 'picked'] }, s.cols.map((c, i) => {
      const other = who?.[c.id], kids = show(r, c, s.ctx, { bare: true });
      return h('button.tb-c', { role: 'gridcell', 'data-no-press': '', data: { c: c.id }, class: [!i && 'first', c.t, sel === c.id && 'sel', other && 'held'], style: { width: this.w[i] + (i ? 0 : s.pad || 0) + 'px' }, 'aria-label': c.n + '：' + (M.text(r, c, s.ctx) || (c.t === 'check' ? '還沒勾' : '空的')) },
        !i && s.picking && h('span.so-check.sq', { class: s.picked.has(r.id) && 'on' }, icon('check')), !i && !r.title ? h('span.ghost', '還沒取名字') : kids, !i && r.body && !s.picking && icon('text-quote', { class: 'note', style: { '--i': '13px' } }), other && h('span.tb-flag', { 'data-no-hans': '' }, other));
    }));
  }
  /** 捲到這一格完全看得見（上面有表頭、左邊有第一欄、底下有編輯條） */
  reveal(rowId, colId, { smooth = true } = {}) {
    const i = this.s?.lines.findIndex((l) => l.r?.id === rowId) ?? -1; if (i < 0) return false;
    const b = this.box, k = b.getBoundingClientRect(), z = k.width / (b.offsetWidth || 1) || 1, base = b.scrollTop + (this.rows.getBoundingClientRect().top - k.top) / z, y = base + this.tops[i], headH = this.head.offsetHeight, foot = this.sums.hidden ? 0 : this.sums.offsetHeight;
    let top = b.scrollTop, left = b.scrollLeft; if (y < top + headH + 6) top = y - headH - 6; else if (y + ROW > top + b.clientHeight - foot - 10) top = y + ROW - b.clientHeight + foot + 10;
    const j = this.s.cols.findIndex((c) => c.id === colId); if (j > 0) { const x = (this.s.pad || 0) + this.w.slice(0, j).reduce((p, q) => p + q, 0), first = this.w[0] + (this.s.pad || 0); if (x < left + first) left = Math.max(0, x - first - 8); else if (x + this.w[j] > left + b.clientWidth) left = x + this.w[j] - b.clientWidth + 16; }
    if (Math.abs(top - b.scrollTop) > 1 || Math.abs(left - b.scrollLeft) > 1) b.scrollTo({ top, left, behavior: smooth && Math.abs(top - b.scrollTop) < 1200 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
    return true;
  }
}
