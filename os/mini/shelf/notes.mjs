// 書裡的筆記：畫的線（quote）、想說的（talk）、別人的回覆（parent 是另一則筆記）。
// 同步只送「第幾頁、誰寫的」。字和照片要另外跟伺服器拿（warmth_link_talk_open），它會先看我標到第幾頁，還沒讀到的連照片編號都不會給。
// 這裡記住已經拿過的：版本沒變就不再拿一次；往回翻，後面的就從這台裝置拿掉。
//   note   pos 第幾頁（共同頁碼；0 不分頁、WHOLE 整本讀完再看） · body 內文 · data.t · data.n 寫的人那一版的頁碼 · data.pic 那一頁的照片 { id, w, h }
import { rpc, uid } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
import { marks } from '../store.mjs';
import { ALL, WHOLE, rec } from './book.mjs';

const feeds = new WeakMap();
/** 這個聊天室的筆記。同一次打開只有一份，關掉時 stop() */
export function notesOf(app) { let f = feeds.get(app); if (!f || f.dead) { f = new Notes(app); feeds.set(app, f); } return f; }

class Notes {
  constructor(app) { this.app = app; this.s = app.store; this.key = 'books:' + uid() + ':' + app.room.id; this.got = new Map(); this.subs = new Set(); this.focus = null; this.memo = new Map(); this.ready = this.#load(); }
  async #load() { const old = await vault.get('kv', this.key).catch(() => null); if (old?.list) for (const [k, v] of old.list) if (!this.got.has(k)) this.got.set(k, v); this.off = this.s.on(() => { this.memo.clear(); this.pull(); }); this.#tell(); this.pull(); }
  stop() { this.dead = true; this.off?.(); clearTimeout(this.t); clearTimeout(this.retry); this.#keep(); }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { for (const f of [...this.subs]) f(); }
  #keep() { vault.set('kv', this.key, { at: Date.now(), list: [...this.got].filter(([, g]) => !g.none).slice(-1200) }).catch(() => {}); }

  // ---------- 哪些、在第幾頁、我能不能看 ----------
  book(n) { const up = this.s.get(n.parent); return up?.kind === 'note' ? this.s.get(up.parent) : up; }
  /** 回覆至少跟著它回的那一則 */
  page(n) { const up = this.s.get(n.parent); return up?.kind === 'note' ? Math.max(n.pos, up.pos) : n.pos; }
  can(n, x = this.book(n)) { return n.author === this.app.me || (!!x && this.page(n) <= rec(x, this.app.me).see); }
  /** 一本書的筆記：{ roots, open 看得到的, shut 還沒讀到的, near 最近的那一則在第幾頁, kids: Map(編號→回覆) } */
  of(x) {
    const hit = this.memo.get(x.id); if (hit) return hit; const see = rec(x, this.app.me).see, roots = this.s.list('note', { parent: x.id }), kids = new Map(), open = [], shut = [];
    for (const n of roots) { const re = this.s.list('note', { parent: n.id }); if (re.length) kids.set(n.id, re.sort((a, b) => a.made - b.made)); (n.author === this.app.me || n.pos <= see ? open : shut).push(n); }
    const ahead = shut.filter((n) => n.pos < WHOLE).map((n) => n.pos), out = { roots, open, shut, near: ahead.length ? Math.min(...ahead) : 0, whole: shut.filter((n) => n.pos >= WHOLE).length, kids }; this.memo.set(x.id, out); return out;
  }
  /** 內容 { body, data }；還在拿是 null；伺服器不給（剛被刪、我封鎖的人）是 false */
  text(n) { if (n.author === this.app.me) return { body: n.body, data: n.data }; const g = this.got.get(n.id); return !g || !this.can(n) ? null : g.none ? false : g; }
  who(n) { return marks(n, 'like').map((m) => m.p); }

  // ---------- 跟伺服器拿 ----------
  /** 先拿哪一本的（書的編號；null 就是全部裡最新的幾則） */
  look(id) { this.focus = id; this.pull(); }
  #need() {
    const out = [], ask = (n, x) => { if (n.fresh || n.author === this.app.me) return; const g = this.got.get(n.id); if (!this.can(n, x)) { if (g) this.got.delete(n.id); return; } if (g?.rev !== n.rev) out.push(n); };
    const one = this.focus && this.s.get(this.focus), books = one ? [one] : this.s.list('book'); for (const x of books) { const o = this.of(x); for (const n of o.roots) { ask(n, x); if (one) for (const k of o.kids.get(n.id) || []) ask(k, x); } }
    out.sort((a, b) => b.made - a.made); return one ? out.slice(0, 100) : out.slice(0, 40);
  }
  pull() {
    if (this.busy) { this.again = true; return this.busy; }
    return (this.busy = (async () => {
      await null;
      try {
        for (let k = 0; k < 40; k++) {
          this.again = false; const want = this.#need(); if (!want.length || this.dead) break;
          const r = await rpc('talk_open', { p_ids: want.map((n) => n.id) }), back = new Set(); if (this.dead) break;
          for (const p of r.posts) { back.add(p.id); this.got.set(p.id, { rev: p.rev, body: p.body, data: p.data || {} }); }
          for (const n of want) if (!back.has(n.id)) this.got.set(n.id, { rev: n.rev, none: true });   // 剛好被刪掉，或我標的頁數還沒存好：先記著，move() 會再問一次
          this.error = null; this.#tell(); clearTimeout(this.t); this.t = setTimeout(() => this.#keep(), 1200); if (!this.focus && !this.again) break;
        }
      } catch (e) { this.error = e; if (!this.dead) { this.#tell(); clearTimeout(this.retry); this.retry = setTimeout(() => !this.dead && !document.hidden && this.pull(), 6000); } } finally { this.busy = null; if (this.again && !this.dead) { this.again = false; this.pull(); } }
    })());
  }
  /** 我標的頁數存好了：之前拿不到的再問一次 */
  async moved() { while (this.busy) await this.busy; for (const [id, g] of this.got) if (g.none) this.got.delete(id); this.memo.clear(); await this.pull(); }   // 先等在路上的那一次回來：它是存好之前問的，會把「拿不到」又記回去

  /** 「我也畫了這句」。封著的東西規則表不給標記，所以走另外一支 */
  async like(n) {
    const me = this.app.me, on = marks(n, 'like').some((m) => m.p === me); await rpc('talk_like', { p_id: n.id, p_value: on ? null : 'line' }); await this.s.sync(); return !on;
  }
  /** 剛好在我這次翻過的頁裡、別人寫的：{ 幾則, 最前面那一則 } */
  between(x, a, b) { const l = this.of(x).roots.filter((n) => n.author !== this.app.me && n.pos > a && n.pos <= b).sort((p, q) => p.pos - q.pos); return { n: l.length, first: l[0] || null }; }
}
export { ALL, WHOLE };
