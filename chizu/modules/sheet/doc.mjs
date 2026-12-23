// 一本打開中的試算表：引擎、復原、存檔、和別的視窗同步。同一本不管開在幾個畫面，用的都是同一份。
import { signal, batch, effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { snapshot } from '../../core/versions.mjs';
import { nowISO } from '../../core/time.mjs';
import { History } from './history.mjs';
import { bookData, newBook, pack, Packer, cellCount, mergeBooks, BIG } from './model.mjs';
import { fitRow } from './text.mjs';

const WAIT = 500, LONGEST = 3000, SNAP_EVERY = 10 * 60000, live = new Map();
/** 正在打開的那一本（工具要改它時，改的是畫面上這一份，使用者馬上看得到也能復原）；沒打開回 null。 */
export const liveDoc = (id) => live.get(id) || null;
export function openDoc(id) { let d = live.get(id); if (!d) { d = new Doc(id); live.set(id, d); } d.users++; return d; }
export function closeDoc(d) { if (--d.users > 0) return; live.delete(d.id); d.destroy(); }
const keyOf = (o) => o?.bookText || o?.book || null;

class Doc {
  constructor(id) {
    Object.assign(this, { id, users: 0, timer: 0, since: 0, dirty: false, snapAt: 0, busy: null });
    this.rev = signal(0); this.geo = signal(0); this.steps = signal([false, false]); this.turn = signal(0); this.trouble = signal(false); this.saving = signal(false);
    const o = store.peek(id); this.stored = keyOf(o); this.load(bookData(o));
    this.stop = effect(() => { const o = store.get(id); if (o && !o.deletedAt) this.outside(o); });
    this.hide = () => { if (document.visibilityState === 'hidden') this.flush(); else this.tick(); }; this.clock = setInterval(() => this.tick(), 60000); this.bye = () => this.flush();
    document.addEventListener('visibilitychange', this.hide); addEventListener('pagehide', this.bye);
  }
  load(json) { this.base = json; this.book = newBook(json); this.packer = new Packer(this.book); this.hist = new History(this.book, { onTouch: (s, r) => this.packer.touch(s, r) }); this.big = cellCount(this.book) > BIG * 0.8; }
  // 放著過夜，TODAY() 要變成新的一天；只有用到 NOW() 才每分鐘算，不然 RAND() 會一直自己跳
  tick() { const b = this.book, now = nowISO(), cells = b.graph.volatile; if (!cells.size || document.visibilityState === 'hidden') return; if (now.slice(0, 10) === b.now?.slice(0, 10) && ![...cells].some((c) => /\bNOW\s*\(/i.test(c.raw))) return; b.setNow(now); this.rev.value++; }
  get obj() { return store.peek(this.id); }
  destroy() { this.flush(); this.stop(); clearInterval(this.clock); document.removeEventListener('visibilitychange', this.hide); removeEventListener('pagehide', this.bye); }

  // ── 修改 ──
  /** 一步可以復原的修改。引擎丟的錯直接往外丟，那一步會自動退回去。 */
  run(label, fn, opts = {}) {
    if (this.obj?.locked) throw Object.assign(new Error('這張表鎖住了，先解鎖再改。'), { plain: true });
    const h = this.hist, rev = h.past.at(-1), out = h.run(label, () => { const v = fn(); this.fitTouched(); return v; }, opts);
    if (h.last && (h.past.at(-1) !== rev || opts.silent || opts.merge)) this.changed(h.last.moved); return out;
  }
  // 有換行的內容改了，那幾列的高度跟著變
  fitTouched() { const e = this.hist.open; if (!e || e.full) return; for (const [s, map] of e.cells) { const rows = new Set(); for (const k of map.keys()) { rows.add(Math.floor(k / 16384)); if (rows.size > 400) break; } for (const r of rows) fitRow(s, r); } }
  changed(moved = true) { batch(() => { this.rev.value++; if (moved) this.geo.value++; this.steps.value = [this.hist.canUndo, this.hist.canRedo]; }); this.dirty = true; this.later(); }
  undo() { const e = this.hist.undo(); if (e) this.changed(this.hist.last.moved); return e; }
  redo() { const e = this.hist.redo(); if (e) this.changed(this.hist.last.moved); return e; }

  // ── 存檔 ──
  later() { clearTimeout(this.timer); const now = Date.now(); this.since ||= now; this.timer = setTimeout(() => this.save(), Math.max(0, Math.min(WAIT, this.since + LONGEST - now))); }
  put(patch) {
    this.since = 0; this.dirty = false;
    try { if (Date.now() - this.snapAt > SNAP_EVERY) { this.snapAt = Date.now(); snapshot(this.id, '編輯試算表'); } } catch { /* 沒有時光機也要能存 */ }
    this.putting = true; try { store.update(this.id, patch, { undo: false, label: '編輯試算表' }); } finally { this.putting = false; }       // 存檔會馬上通知所有在看這個物件的人，包括自己；自己存的不要再讀回來
    this.stored = keyOf(this.obj); this.base = this.obj?.bookText ? null : this.obj?.book || null; this.trouble.value = false; this.saving.value = false;
  }
  // 大表一次寫一段，中間讓畫面動；寫到一半又改了，只要重寫改到的那段
  async save() {
    clearTimeout(this.timer); if (!this.dirty || !this.obj) return; const cells = cellCount(this.book); this.big = cells > BIG;
    if (!this.big) { this.put(pack(this.book)); return; }
    if (this.busy) return; this.saving.value = true;
    this.busy = (async () => { let t = performance.now(); for (const _ of this.packer.steps()) if (performance.now() - t > 12) { await new Promise((r) => setTimeout(r)); t = performance.now(); if (!this.dirty) return; } const p = this.packer.patch(cells); if (p) this.put(p); else this.later(); })().catch((e) => { console.error(e); this.trouble.value = true; }).finally(() => { this.busy = null; });
    return this.busy;
  }
  flush() { clearTimeout(this.timer); if (!this.dirty || !this.obj) return; const cells = cellCount(this.book); if (cells <= BIG) { this.put(pack(this.book)); return; } for (const _ of this.packer.steps()); this.put(this.packer.patch(cells)); }
  /** 別的分頁、同步、時光機改了這張表：沒存的修改併進去，不要誰蓋掉誰。 */
  outside(o) {
    const key = keyOf(o); if (this.putting || key === this.stored) return; const theirs = bookData(o), base = this.base; this.stored = key;
    const next = this.dirty && base ? mergeBooks(base, this.book.toJSON(), theirs) : theirs, mine = this.dirty && !!base; clearTimeout(this.timer); this.dirty = mine;
    this.load(next); batch(() => { this.turn.value++; this.rev.value++; this.geo.value++; this.steps.value = [false, false]; }); if (mine) this.later();
  }
}
