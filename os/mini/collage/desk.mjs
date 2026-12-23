// 桌面：正在拼的這一張。兩個人可以同時拼——每樣東西各自是一個欄位，誰動了哪一樣就只存那一樣。
//   desk.data            現在的樣子（伺服器的＋我剛改、還在路上的）
//   desk.commit(patch)   patch 是 { 'e:編號': 元素 或 null, bg, f, … }；會記進「復原」，過一下下一起送出
//   desk.undo() / redo() 只動我自己做過的步驟；那樣東西後來被對方改過，就不去蓋掉
//   desk.hold(編號)      告訴對方我正在動哪一樣；desk.held(編號) → 正在動它的那個人
import { canon, elements } from './paint.mjs';

const WAIT = 420, FRESH = 48000, BEAT = 18000, FULL = 38500;
export const MOST = 90;   // 一張最多幾樣東西
const same = (a, b) => canon(a ?? null) === canon(b ?? null);
const mix = (a, p) => { const d = { ...a }; for (const k in p) if (p[k] == null) delete d[k]; else d[k] = p[k]; return d; };
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');

export class Desk {
  constructor(app, id, { say } = {}) {
    this.app = app; this.s = app.store; this.id = id; this.say = say || (() => {}); this.pend = {}; this.past = []; this.next = []; this.subs = new Set(); this.touched = false; this.trouble = false;
    this.off = this.s.on(() => { this.memo = null; this.#tell(); }); this.seen = () => { if (document.hidden) { this.flush(); this.#here(null); } else this.#beat(); }; document.addEventListener('visibilitychange', this.seen); this.up = () => this.trouble && this.flush(); window.addEventListener('online', this.up);
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { for (const f of [...this.subs]) f(); }
  get item() { return this.s.get(this.id); }
  get data() { if (this.memo) return this.memo; const x = this.item; return (this.memo = x ? mix(mix(x.data, this.going || {}), this.pend) : null); }
  el(id) { const e = this.data?.['e:' + id]; return e ? { ...e, id } : null; }
  list() { return elements(this.data); }
  photos() { return this.list().filter((e) => e.t === 'p'); }
  get full() { return this.list().length >= MOST; }

  // ---------- 改 ----------
  /** join：同一種連續動作（拉桿、微調）併成一步 */
  commit(patch, { join = '', quiet = false } = {}) {
    const cur = this.data; if (!cur) return false; const p = {}; for (const k in patch) { const v = patch[k]; if (v && typeof v === 'object' && 'id' in v) { const { id, ...rest } = v; p[k] = rest; } else p[k] = v; if (same(cur[k], p[k])) delete p[k]; }
    if (!Object.keys(p).length) return false;
    if (canon(mix(cur, p)).length > FULL) { this.app.toast('這一張放滿了，先拿掉一些再加。'); return false; }
    if (!quiet) { const before = {}; for (const k in p) before[k] = cur[k] ?? null; const last = this.past.at(-1); if (join && last?.join === join && Date.now() - last.at < 1600) { for (const k in before) if (!(k in last.before)) last.before[k] = before[k]; Object.assign(last.after, p); last.at = Date.now(); } else this.past.push({ before, after: p, join, at: Date.now() }); if (this.past.length > 80) this.past.shift(); this.next.length = 0; }
    this.#put(p); return true;
  }
  #put(p) { Object.assign(this.pend, p); this.memo = null; this.touched = true; this.#tell(); clearTimeout(this.t); this.t = setTimeout(() => this.flush(), WAIT); }
  #step(from, to, side) {
    const e = from.pop(); if (!e) return; const want = side ? e.before : e.after, had = side ? e.after : e.before, cur = this.data, p = {}; let skip = 0; if (!cur) return;
    for (const k in want) { if (same(cur[k], had[k])) p[k] = want[k]; else skip++; }
    if (Object.keys(p).length) { to.push({ ...e, before: pickKeys(e.before, p), after: pickKeys(e.after, p), at: 0 }); this.#put(p); } else this.#tell();
    if (skip) this.say(Object.keys(p).length ? '對方改過的那一樣沒有動' : '那一樣後來被對方改過，就不動它了');
  }
  undo() { this.#step(this.past, this.next, true); } redo() { this.#step(this.next, this.past, false); }

  /** 送出去。網路不通就留著，連上了再送 */
  async flush() {
    clearTimeout(this.t); if (this.busy) { this.more = true; return this.busy; } if (!Object.keys(this.pend).length || !this.item) return null;
    const p = this.pend; this.pend = {}; this.going = p;
    this.busy = this.s.save(this.id, { data: p }, { force: true }).then(() => { this.trouble = false; }, (e) => {
      if (e.code === 'NET') { this.pend = { ...p, ...this.pend }; this.trouble = true; clearTimeout(this.t); if (!this.closed || (this.tries = (this.tries || 0) + 1) < 8) this.t = setTimeout(() => this.flush(), 6000); } else { this.past.length = this.next.length = 0; this.app.stage.fail(e); }
    }).finally(() => { this.busy = null; this.going = null; this.memo = null; this.#tell(); });
    await this.busy; if (this.more) { this.more = false; return this.flush(); } return null;
  }

  // ---------- 誰在動哪一樣 ----------
  /** 現在也開著這一張的人：[{ p 誰, e 正在動哪一樣 }] */
  here() { const now = this.s.now(), me = this.app.me; return (this.item?.marks || []).filter((m) => m.k === 'here' && m.p !== me && now - m.at < FRESH && m.v).map((m) => ({ p: m.p, e: m.v.e || '' })); }
  held(id) { return this.here().find((x) => x.e === id)?.p || null; }
  hold(id) { this.mine = id || ''; if (!this.watching) return; clearTimeout(this.ht); const wait = Math.max(0, 1100 - (Date.now() - (this.hAt || 0))); this.ht = setTimeout(() => this.#beat(), wait); }
  /** 開始讓對方知道我在 */
  join() { this.watching = true; this.#beat(); }
  #beat() { if (!this.watching || document.hidden || !this.item) return; clearTimeout(this.ht); this.#here({ e: this.mine || '' }); this.ht = setTimeout(() => this.#beat(), BEAT); }
  #here(v) { if (!this.watching || (!v && !this.hAt)) return; clearTimeout(this.ht); this.hAt = v ? Date.now() : 0; this.s.mark(this.id, 'here', v).catch(() => { /* 沒說到也沒關係 */ }); }
  close() { this.closed = true; this.flush(); this.#here(null); this.watching = false; clearTimeout(this.ht); this.off(); document.removeEventListener('visibilitychange', this.seen); window.removeEventListener('online', this.up); this.subs.clear(); }
}
const pickKeys = (o, p) => { const r = {}; for (const k in p) r[k] = o[k]; return r; };
