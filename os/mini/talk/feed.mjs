// 發言的內容。小程式的同步只說「第幾話、誰寫的」，字和圖要另外跟伺服器要，它會先看我標到第幾話（warmth_link_talk_open）。
// 這裡記住已經打開過的：rev 沒變就不用再要一次；進度往回調，後面的就從這台裝置拿掉。
import { rpc, uid } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
import { marks } from '../store.mjs';

const ms = (l) => l.map((m) => ({ ...m, at: Date.parse(m.at) }));
export class Feed {
  constructor(app) { this.app = app; this.s = app.store; this.key = 'talk:' + uid() + ':' + app.room.id; this.got = new Map(); this.subs = new Set(); this.focus = null; }
  async load() { const old = await vault.get('kv', this.key); if (old) this.got = new Map(old.list); this.off = this.s.on(() => { this.memo = null; this.pull(); }); return this; }
  stop() { this.dead = true; this.off?.(); clearTimeout(this.t); this.#keep(); }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { for (const f of [...this.subs]) f(); }
  #keep() { vault.set('kv', this.key, { at: Date.now(), list: [...this.got].slice(-1500) }); }

  // ---------- 誰看到哪裡 ----------
  /** 標到第幾話；沒標過是 null */
  mark(t, who = this.app.me) { const v = marks(t, 'pass').find((m) => m.p === who)?.v?.u; return Number.isInteger(v) && v >= 0 ? v : null; }
  pass(t, who) { return this.mark(t, who) ?? 0; }
  topicOf(x) { const up = this.s.get(x.parent); return up?.kind === 'post' ? this.s.get(up.parent) : up; }
  /** 這則封到第幾話：回覆至少跟著它回的那一則 */
  unit(x) { const up = this.s.get(x.parent); return up?.kind === 'post' ? Math.max(x.pos, up.pos) : x.pos; }
  can(x, t = this.topicOf(x)) { return x.author === this.app.me || (!!t && this.unit(x) <= this.pass(t)); }

  // ---------- 一個討論的樣子 ----------
  /** { posts, units: Map(第幾話 → { all, roots, read, last }), sealed, theories }。每次資料變了才重算 */
  view(t) {
    this.memo ||= new Map(); const hit = this.memo.get(t.id); if (hit) return hit;
    const posts = [], kids = new Map(), units = new Map(); let sealed = 0;
    for (const x of this.s.list('post', { parent: t.id })) { posts.push(x); const re = this.s.list('post', { parent: x.id }); if (re.length) { kids.set(x.id, re.sort((a, b) => a.made - b.made)); posts.push(...re); } }
    for (const x of posts) {
      const u = this.unit(x), g = units.get(u) || { all: 0, roots: [], open: [], who: new Set(), last: null }; units.set(u, g); g.all++; g.who.add(x.author);
      if (x.parent === t.id) g.roots.push(x);
      if (this.can(x, t)) { g.open.push(x); if (!g.last || x.made > g.last.made) g.last = x; } else sealed++;
    }
    const out = { posts, kids, units, sealed, top: Math.max(0, ...units.keys()) }; this.memo.set(t.id, out); return out;
  }

  // ---------- 內容 ----------
  /** 打開的內容 { body, data, marks }；還在拿的是 null */
  text(x) {
    const g = this.got.get(x.id);
    if (x.author === this.app.me) return { body: x.body, data: x.data, marks: g?.marks || [] };
    return g && this.can(x) ? g : null;
  }
  /** 現在在看哪一個討論的第幾話：先拿這附近的 */
  look(t, u = null) { this.focus = { id: t.id, u }; this.pull(); }
  need() {
    const t = this.focus && this.s.get(this.focus.id); if (!t) return [];
    const u = this.focus.u ?? this.pass(t), out = [];
    for (const x of this.view(t).posts) {
      if (x.fresh) continue; const g = this.got.get(x.id);
      if (!this.can(x, t)) { if (g) this.got.delete(x.id); continue; }
      if (g?.rev === x.rev || (x.author === this.app.me && !x.hush?.like?.n && !g?.marks.length)) continue;
      out.push(x);
    }
    return out.sort((a, b) => Math.abs(this.unit(a) - u) - Math.abs(this.unit(b) - u) || b.made - a.made).slice(0, 100);
  }
  pull() {
    if (this.busy) { this.again = true; return this.busy; }
    return (this.busy = (async () => {
      await null;   // 先讓 busy 記好：沒有東西要拿的時候，下面一路跑完都不會停
      try {
        do {
          this.again = false; const want = this.need(); if (!want.length || this.dead) break;
          const r = await rpc('talk_open', { p_ids: want.map((x) => x.id) }); if (this.dead) break;
          const back = new Set(); for (const p of r.posts) { back.add(p.id); this.#take(p); }
          for (const x of want) if (!back.has(x.id)) this.got.set(x.id, { rev: x.rev, body: '', data: {}, marks: [], none: true });   // 剛好被刪掉，或進度還沒存好：先不要一直問
          this.error = null; this.again ||= want.length >= 100; this.#tell(); clearTimeout(this.t); this.t = setTimeout(() => this.#keep(), 1200);
        } while (this.again);
      } catch (e) { this.error = e; if (!this.dead) { this.#tell(); clearTimeout(this.retry); this.retry = setTimeout(() => !this.dead && this.pull(), 6000); } } finally { this.busy = null; }
    })());
  }
  #take(p) { this.got.set(p.id, { rev: p.rev, body: p.body, data: p.data || {}, marks: ms(p.marks) }); }

  // ---------- 動作 ----------
  /** 留一個頁邊記號；再按一次同一個就擦掉 */
  async like(x, key) {
    const g = this.got.get(x.id) || { rev: 0, body: x.body, data: x.data, marks: [] }, old = g.marks, me = this.app.me, mine = old.find((m) => m.p === me)?.v, next = mine === key ? null : key;
    this.got.set(x.id, { ...g, marks: [...old.filter((m) => m.p !== me), ...(next ? [{ p: me, k: 'like', v: next, at: Date.now() }] : [])] }); this.#tell();
    try { const r = await rpc('talk_like', { p_id: x.id, p_value: next }); for (const p of r.posts) this.#take(p); } catch (e) { this.got.set(x.id, { ...this.got.get(x.id), marks: old }); throw e; } finally { this.#tell(); }
  }
  /** 標進度。伺服器存好才去要後面的內容 */
  async move(t, u) { await this.s.mark(t.id, 'pass', { u }); while (this.busy) await this.busy; for (const [id, g] of this.got) if (g.none) this.got.delete(id); this.memo = null; await this.pull(); }
}
