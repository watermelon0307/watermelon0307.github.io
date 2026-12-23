// 正在看或正在寫的一頁：我打的字先留在這台，幾秒內送出去；別人存了新的就合進來，不蓋掉任何人的字。
// 為什麼不用 store.save()：它照「送出去的那一刻」的版本比對，中間剛好同步進別人的修改就會被整篇蓋掉。
// 這裡自己記住「上一次大家都一樣的版本」（base），每次都拿它來三方合併。
import { rpc, uid, pid, me } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
import { explain } from '../../social/kit.mjs';
import { merge, fine } from './merge.mjs';
import { pics } from './md.mjs';

const SOON = 1100, LONGEST = 3200;   // 停手多久就存；一直打也不會拖過這麼久
const line = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 120);   // 跟伺服器存標題的方式一樣
const clean = (s) => String(s || '').replace(/\u0000/g, '').replace(/\r\n?/g, '\n');
const slot = (id) => 'note:' + uid() + ':' + id, shelf = (room) => 'notes:' + uid() + ':' + room;
const open = new Map();   // 頁的編號 → 這一頁現在的 Session（閱讀和編輯共用同一份）
/** 還沒送出去的那幾頁（換頁、斷線、關掉 App 都還在） */
export const waiting = async (room) => (await vault.get('kv', shelf(room))) || [];
let shelving = Promise.resolve();
const list = (room, id, on) => (shelving = shelving.then(async () => { const now = await waiting(room), has = now.includes(id); if (has === on) return; await vault.set('kv', shelf(room), on ? [...now, id] : now.filter((x) => x !== id)); }));

export class Session {
  /** 同一頁只會有一份；用完要 close() */
  static async of(app, id) {
    let s = open.get(id); if (s) { s.users++; await s.ready; return s; }
    s = new Session(app, id); open.set(id, s); s.ready = s.#start(); await s.ready; return s;
  }
  constructor(app, id) { Object.assign(this, { app, id, store: app.store, users: 1, subs: new Set(), state: 'ok', why: '', busy: false, hold: false, since: 0, fails: 0, typed: 0, held: 0, pending: null }); }
  get raw() { return this.store.items.get(this.id); }
  get dirty() { return this.text !== this.base.text || line(this.title) !== this.base.title; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell(what, more) { for (const f of [...this.subs]) try { f(what, more || {}); } catch (e) { console.warn('[mini]', e); } }
  #say(state, why = '') { if (this.state === state && this.why === why) return; this.state = state; this.why = why; this.#tell('state'); }

  async #start() {
    const x = this.raw; this.base = { ver: x?.ver || 0, text: x?.body || '', title: x?.title || '' }; this.text = this.base.text; this.title = this.base.title;
    const d = await vault.get('kv', slot(this.id));
    if (d && (d.text !== d.base.text || d.title !== d.base.title)) { this.base = d.base; this.text = d.text; this.title = d.title; this.old = d.at; }
    this.off = this.store.on(() => this.look()); this.look(); if (this.dirty) this.#plan(300);
    this.wake = () => { if (document.hidden) { this.#keep(); this.send(); } else if (this.dirty) this.#plan(200); }; this.net = () => this.dirty && this.#plan(100);
    document.addEventListener('visibilitychange', this.wake); window.addEventListener('pagehide', this.wake); window.addEventListener('online', this.net);
  }
  /** 看看伺服器那份有沒有比較新 */
  look() {
    const x = this.raw; if (this.busy || this.hold) return;
    if (!x) { if (this.base.ver && this.store.loaded === true) this.#say('gone'); return; }
    if (this.state === 'gone') this.#say(this.dirty ? 'wait' : 'ok');
    if (x.ver > this.base.ver) this.#meet(x);
  }
  #meet(x) {
    const mine = me()?.nickname || '我', you = this.app.room.map?.get(x.editor)?.nickname || '另一個人', was = this.text;
    const m = merge(this.base.text, this.text, x.body || '', { me: line(mine), you: line(you) }), now = Date.now();
    // 正打到一半就撞在一起：等停手再放進來，一句話才不會被切成兩半。最多等十五秒
    if (m.clash && now - this.typed < 2500 && now - (this.held ||= now) < 15000) { this.pending = x; clearTimeout(this.t); this.t = setTimeout(() => this.#later(), 700); return; }
    this.held = 0; this.pending = null; const t = fine(this.base.title, line(this.title), x.title || '') ?? line(this.title);
    const touched = this.dirty || m.text !== was; this.base = { ver: x.ver, text: x.body || '', title: x.title || '' };
    if (m.text !== was || t !== line(this.title)) { this.text = m.text; this.title = t; this.#tell('text', { by: x.editor, clash: m.clash }); }
    if (this.dirty) this.#plan(400); else { this.#forget(); if (touched) this.#say('ok'); }
  }
  #later() { const x = this.pending, y = this.raw, z = x && y && y.ver > x.ver ? y : x; this.pending = null; if (z && z.ver > this.base.ver) this.#meet(z); }
  /** 我改了：text、title 是現在的全文 */
  change(text, title = this.title) {
    this.text = clean(text); this.title = title; this.typed = Date.now();
    if (!this.dirty) { clearTimeout(this.t); this.since = 0; if (!this.busy) { this.#forget(); this.#say('ok'); } return; }
    if (this.state !== 'gone') this.#say(this.state === 'off' ? 'off' : 'wait');
    clearTimeout(this.kt); this.kt = setTimeout(() => this.#keep(), 350); this.#plan();
  }
  #plan(ms) {
    clearTimeout(this.t); if (this.state === 'gone') return; const now = Date.now(); this.since ||= now;
    this.t = setTimeout(() => this.send(), ms ?? Math.max(60, Math.min(SOON, this.since + LONGEST - now)));
  }
  #keep() { clearTimeout(this.kt); if (!this.dirty) return; list(this.app.room.id, this.id, true); return vault.set('kv', slot(this.id), { at: Date.now(), base: this.base, text: this.text, title: line(this.title) }); }
  #forget() { clearTimeout(this.kt); list(this.app.room.id, this.id, false); return vault.del('kv', slot(this.id)); }
  /** 送出去。正在用注音選字（hold）就等選完 */
  async send() {
    clearTimeout(this.t); if (this.busy) return this.busy; if (this.pending) { this.#later(); if (this.pending) return; } if (this.hold || !this.dirty || this.state === 'gone') return;
    this.busy = this.#send(); try { await this.busy; } finally { this.busy = false; }
    this.look(); if (this.dirty && !['stop', 'gone', 'off'].includes(this.state)) this.#plan();
  }
  async #send() {
    const text = this.text, title = line(this.title), was = this.base, item = {}, x = this.raw; this.since = 0; this.#say('send');
    if (text !== was.text) { item.body = text; const p = pics(text), q = x?.data.pics || []; if (p.join() !== q.join()) item.data = { pics: p.length ? p : null }; }
    if (title !== was.title) item.title = title;
    try {
      const r = await rpc('mini_put', { p_room: this.app.room.id, p_app: 'notes', p_kind: 'page', p_id: this.id, p_item: item, p_ver: was.ver }); this.fails = 0;
      if (r.conflict) { if (this.hold) this.late = r.item; else this.#meet(r.item); return; }
      this.base = { ver: r.item.ver, text, title: r.item.title || '' }; if (!this.sent) { this.sent = true; this.#tell('first', { was, x, text }); }
      this.store.sync().catch(() => {}); if (this.dirty) { this.#say('wait'); this.#keep(); } else { this.#forget(); this.#say('ok'); }
    } catch (e) {
      this.#keep();
      if (e.code === 'LINK_GONE') { this.#say('gone'); return; }
      const net = e.code === 'NET' || e.message === 'Failed to fetch', rate = e.code === 'LINK_RATE'; this.#say(net ? 'off' : rate ? 'wait' : 'stop', net || rate ? '' : explain(e));
      if (net || rate) { this.fails++; this.#plan(Math.min(30000, 2500 * 2 ** (this.fails - 1))); }
    }
  }
  /** 選字開始、結束：選字中不動正在打的那一塊 */
  pause(on) { this.hold = on; if (on) return; const x = this.late; this.late = null; if (x && x.ver > this.base.ver) this.#meet(x); this.look(); if (this.dirty) this.#plan(); }
  /** 關掉這一頁。沒送完的留在這台，背景再試一次 */
  async close() {
    if (--this.users > 0) return; open.delete(this.id); this.hold = false; clearTimeout(this.t); this.subs.clear();
    if (this.dirty) { this.typed = 0; await this.#keep(); await this.send(); }
    this.users || this.stop();
  }
  stop() { clearTimeout(this.t); clearTimeout(this.kt); this.off?.(); document.removeEventListener('visibilitychange', this.wake); window.removeEventListener('pagehide', this.wake); window.removeEventListener('online', this.net); }
}
/** 改一頁裡的一小塊（打勾、挑版本、換連結）：fn(全文) → 新的全文。別人同時在改也不會打架 */
export async function patch(app, id, fn) {
  const s = await Session.of(app, id); try { const next = fn(s.text); if (next != null && next !== s.text) { s.change(next); await s.send(); if (s.dirty && s.state === 'stop') throw new Error(s.why); } } finally { s.close(); }
}
/** 上次沒送完的，打開小程式的時候接著送 */
export async function resume(app) {
  for (const id of await waiting(app.room.id)) { if (!app.store.items.get(id)) { if (app.store.loaded === true) { const d = await vault.get('kv', slot(id)); if (!d || Date.now() - d.at > 30 * 864e5) { await vault.del('kv', slot(id)); list(app.room.id, id, false); } } continue; } const s = await Session.of(app, id); await s.send(); s.close(); }
}
/** 誰正在寫這一頁、寫到哪裡：標記 at＝{ i:第幾塊, s:那一塊開頭的字 }，超過一分鐘沒更新就當作離開 */
export const BEAT = 22000;
export const writers = (x, now) => (x?.marks || []).filter((m) => m.k === 'at' && m.p !== pid() && now - m.at < 60000);
