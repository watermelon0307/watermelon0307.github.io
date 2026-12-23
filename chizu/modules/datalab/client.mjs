// 一份打開的資料。整份留在背景的 Worker 裡，畫面只拿看得到的那一小部分，所以十萬列也不會卡。
import { signal, effect, batch, untracked, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { shortId } from '../../core/id.mjs';
import { STEPS } from './engine/steps.mjs';

/** 叫背景做事。Worker 開不起來（舊瀏覽器、離線第一次）就在這裡直接算，慢一點但一樣能用 */
export class Caller {
  constructor() {
    this.wait = new Map(); this.n = 0;
    try { this.w = new Worker(new URL('./engine/worker.mjs', import.meta.url), { type: 'module' }); } catch { this.#fallback(); return; }
    this.w.onmessage = ({ data }) => { const t = this.wait.get(data.id); this.alive = true; this.wait.delete(data.id); if (!t) return; if (data.error) t.no(new Error(data.error)); else t.ok(data.data); };
    this.w.onerror = (e) => { e.preventDefault?.(); if (!this.alive) this.#fallback(); };
  }
  async #fallback() { this.w?.terminate(); this.w = null; this.direct ||= import('./engine/engine.mjs').then((m) => new m.Engine()); const left = [...this.wait.values()]; this.wait.clear(); const e = await this.direct; for (const t of left) Promise.resolve().then(() => e[t.what](t.args)).then(t.ok, t.no); }
  run(what, args = {}) {
    if (!this.w) return this.direct.then((e) => e[what](args));
    return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no, what, args }); this.w.postMessage({ id, do: what, args }); });
  }
  end() { this.w?.terminate(); for (const t of this.wait.values()) t.no(new Error('已經關掉了')); this.wait.clear(); }
}

const warm = new Map(), PAGE = 100;                                              // 剛讀好的檔案，打開頁面時不用再讀一次
export const keepWarm = (id, caller, meta) => warm.set(id, { caller, meta });

export class Lab {
  constructor(id) {
    this.id = id; this.out = signal(null); this.busy = signal(true); this.trouble = signal(null); this.ver = signal(0); this.meta = signal({}); this.pages = new Map(); this.turn = 0;
    const w = warm.get(id); warm.delete(id); this.calls = w?.caller || new Caller(); if (w) { this.src = this.#srcOf(store.peek(id)); this.meta.value = { main: w.meta }; }
    this.stop = effect(() => { const o = store.get(id); untracked(() => this.#follow(o)); });
  }
  get o() { return store.peek(this.id); }
  get steps() { return (this.o?.steps || []).filter((s) => !s.off); }
  #srcOf(o) { return JSON.stringify([o.file, o.parts || []]); }
  #follow(o) { if (!o || o.deletedAt) return; const src = this.#srcOf(o), steps = JSON.stringify(o.steps || []); if (src !== this.src) { this.src = src; this.done = steps; this.load(); } else if (steps !== this.done) { this.done = steps; this.run(); } }
  async load() {
    const turn = ++this.turn, o = this.o; this.busy.value = true; this.trouble.value = null; let who = 'main';
    try {
      const meta = {}; for (const p of [{ ...o.file, id: 'main' }, ...(o.parts || [])]) { who = p.id; const blob = await blobs.blob(p.blob); if (!blob) throw Object.assign(new Error(`「${p.name}」不在這台裝置上。`), { lost: true }); meta[p.id] = await this.calls.run('load', { id: p.id, name: p.name, sheet: p.sheet, header: p.header, bytes: new Uint8Array(await blob.arrayBuffer()) }); if (turn !== this.turn) return; }
      this.meta.value = meta; await this.run();
    } catch (e) { if (turn === this.turn) batch(() => { this.trouble.value = { text: e.message, lost: !!e.lost, part: who }; this.busy.value = false; }); }
  }
  async run() {
    const turn = ++this.turn; this.busy.value = true;
    try { const r = await this.calls.run('run', { steps: this.steps }); if (turn !== this.turn) return; this.pages.clear(); batch(() => { this.out.value = r; this.trouble.value = null; this.busy.value = false; this.ver.value++; }); this.#remember(r); } catch (e) { if (turn === this.turn) batch(() => { this.trouble.value = { text: e.message }; this.busy.value = false; }); }
  }
  // 清單上要看得到幾列幾欄；欄名也收進去，搜尋才找得到
  #remember(r) { const o = this.o, shape = { rows: r.n, cols: r.cols.length }, excerpt = r.cols.map((c) => c.name).join('、').slice(0, 300); if (o && (o.shape?.rows !== shape.rows || o.shape?.cols !== shape.cols || o.excerpt !== excerpt)) store.update(this.id, { shape, excerpt }, { undo: false }); }
  call(what, args) { return this.calls.run(what, args); }
  /** 等到這一輪算完（加了第二份檔案之後要等它讀好） */
  ready() { return new Promise((ok) => { let off = null; off = effect(() => { if (!this.busy.value) queueMicrotask(() => { off?.(); ok(this.out.peek()); }); }); }); }
  /** 表格的第幾頁；raw 看原本的檔案 */
  page(i, raw) { const k = (raw ? 'r' : '') + i; if (!this.pages.has(k)) this.pages.set(k, this.call('page', { from: i * PAGE, to: (i + 1) * PAGE, ...(raw ? { steps: [] } : {}) })); return this.pages.get(k); }

  // ── 步驟：每次改都是一步可以復原的動作 ──
  change(label, fn, more) { store.update(this.id, { steps: fn(this.o.steps || []) }, { label, ...more }); }
  add(...list) { const steps = list.map((s) => ({ id: shortId(6), ...s })); this.change(steps.length > 1 ? '整理資料' : `整理：${STEPS[steps[0].op].title}`, (l) => [...l, ...steps]); return steps; }
  edit(id, patch) { this.change('改整理步驟', (l) => l.map((s) => (s.id === id ? { ...patch, id } : s))); }
  remove(id) { this.change('刪除整理步驟', (l) => l.filter((s) => s.id !== id)); }
  toggle(id) { this.change('開關整理步驟', (l) => l.map((s) => (s.id === id ? { ...s, off: !s.off } : s))); }
  close() { this.stop(); this.calls.end(); }
}
/** 頁面用：打開一份，離開就關掉背景 */
export function useLab(id) { const [lab, set] = useState(null); useEffect(() => { const l = new Lab(id); set(l); if (typeof window !== 'undefined') window.__lab = l; return () => { l.close(); if (window.__lab === l) window.__lab = null; }; }, [id]); return lab?.id === id ? lab : null; }
export { PAGE };
