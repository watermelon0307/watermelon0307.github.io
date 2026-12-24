// 圖鑑、周邊、虛擬收藏的資料：這台裝置一份（IndexedDB），上次之後改了什麼再跟伺服器拿。
// 畫面只跟這裡要東西；改了先送伺服器，回來的那幾列馬上更新，不等整份同步。
// 展場網路不好也能加：queue() 先把照片和名字留在這台，連上了再送（outbox）。
import { rpc, uid, watch, uuid } from '../../social/net.mjs';
import { vault as disk, putMedia } from '../../social/media.mjs';
import { ratios } from './things.mjs';

const BAG = { oshi: 'oshi', note: 'notes', goods: 'goods', suite: 'suites', page: 'pages' };
const DESK = { who: 'friends', tags: [], people: [], price: false, wish: false, nudge: true, base: 'TWD', budget: {}, rates: {} };
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } };
const byPos = (a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || (a.made < b.made ? -1 : 1);

class Book {
  constructor(who) { this.who = who; this.rev = 0; this.desk = { ...DESK }; for (const k of Object.values(BAG)) this[k] = new Map(); this.out = []; this.subs = new Set(); this.ready = false; this.lists = {}; }
  // ---------- 讀 ----------
  /** 推角：照我排的順序。先角色、再真人、最後原創，編號就是這個順序 */
  get oshiList() { return (this.lists.oshi ||= [...this.oshi.values()].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byPos(a, b))); }
  get goodsList() { return (this.lists.goods ||= [...this.out.filter((x) => !this.goods.has(x.id)).map(local), ...this.goods.values()].sort((a, b) => ((a.made || '9') < (b.made || '9') ? 1 : -1))); }
  get suiteList() { return (this.lists.suites ||= [...this.suites.values()].sort((a, b) => (a.made < b.made ? 1 : -1))); }
  get pageList() { return (this.lists.pages ||= [...this.pages.values()].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0) || (a.made < b.made ? 1 : -1))); }
  notesOf(id) { return [...this.notes.values()].filter((x) => x.oshi === id).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.id < b.id ? 1 : -1)); }
  item(id) { return this.goods.get(id) || this.out.filter((x) => x.id === id).map(local)[0] || null; }
  /** 這件是誰的：連到圖鑑就用圖鑑的名字和顏色 */
  charaOf(it) { return (it.oshi && this.oshi.get(it.oshi)?.name) || it.chara || ''; }
  hueOf(it) { return (it.oshi && this.oshi.get(it.oshi)?.hue) || undefined; }
  empty() { return !this.oshi.size && !this.goods.size && !this.pages.size && !this.out.length; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { this.lists = {}; for (const f of [...this.subs]) try { f(); } catch (e) { console.warn('[den]', e); } clearTimeout(this.t); this.t = setTimeout(() => this.keep(), 400); }
  keep() { return disk.set('kv', 'den:' + this.who, { v: 1, rev: this.rev, desk: this.desk, ratios: [...ratios].slice(-6000), ...Object.fromEntries(Object.values(BAG).map((k) => [k, [...this[k].values()]])) }); }
  async wake() {
    const [old, out] = await Promise.all([disk.get('kv', 'den:' + this.who), disk.get('kv', 'den:out:' + this.who)]); this.out = Array.isArray(out) ? out : [];
    if (old?.v !== 1) return; for (const [id, a] of old.ratios || []) if (!ratios.has(id)) ratios.set(id, a); this.rev = old.rev || 0; this.desk = { ...DESK, ...old.desk }; for (const k of Object.values(BAG)) this[k] = new Map((old[k] || []).map((x) => [x.id, x])); this.lists = {}; this.ready = true;
  }
  /** 上次之後改了什麼。同一時間只跑一次 */
  sync() { return (this.busy ||= this.#sync().finally(() => { this.busy = null; })); }
  async #sync() {
    let page = 0, moved = !this.ready;
    for (;;) {
      const r = await rpc('goods_sync', { p_since: this.rev, p_zone: page ? null : zone(), p_more: page > 0 }); if (uid() !== this.who) throw Object.assign(new Error('換了帳號'), { code: 'CANCEL' });
      if (r.fresh || (!page && !this.rev)) for (const k of Object.values(BAG)) this[k].clear();
      if (r.rows.length || r.fresh || JSON.stringify(r.desk) !== JSON.stringify(this.desk)) moved = true;
      this.merge(r.rows); if (r.desk) this.desk = { ...DESK, ...r.desk }; this.rev = r.rev; page++; if (!r.more) break;
    }
    this.ready = true; if (moved) this.tell(); if (this.out.length) this.flush(); return this;
  }
  merge(rows) { for (const { t, gone, ...x } of rows) { const m = this[BAG[t]]; if (!m) continue; if (gone) m.delete(x.id); else m.set(x.id, x); } }
  /** 剛改完的那幾列。號碼接得上就順便往前，下次不用再拿一次 */
  took(t, rows, rev, n = rows.length) { this.merge(rows.map((x) => ({ t, ...x }))); if (rev - n === this.rev) this.rev = rev; this.tell(); return rows; }

  // ---------- 寫 ----------
  async setDesk(patch) { const d = await rpc('goods_desk', { p_patch: patch }); this.desk = { ...DESK, ...d }; this.tell(); return this.desk; }
  async putOshi(x) { const r = await rpc('oshi_put', { p_oshi: x }); return this.took('oshi', [r.row], r.rev)[0]; }
  async sortOshi(ids) { ids.forEach((id, i) => { const x = this.oshi.get(id); if (x) this.oshi.set(id, { ...x, pos: i + 1 }); }); this.tell(); await rpc('oshi_sort', { p_ids: ids }); }
  async putNote(x) { const r = await rpc('oshi_note', { p_note: x }); return this.took('note', [r.row], r.rev)[0]; }
  /** 一次最多 200 件，再多就分批 */
  async putGoods(items, suite, onpart) { const all = []; for (let i = 0; i === 0 || i < items.length; i += 200) { const some = items.slice(i, i + 200), r = await rpc('goods_put', { p_items: some, ...(suite && !i ? { p_suite: suite } : {}) }); if (r.suite) this.merge([{ t: 'suite', ...r.suite }]); all.push(...this.took('goods', r.rows, r.rev, r.rows.length + (r.suite ? 1 : 0))); onpart?.(Math.min(items.length, i + 200)); } return all; }
  async putPage(x) { const r = await rpc('vault_put', { p_page: x }), { body, ...meta } = r.row; if (r.newer) { this.merge([{ t: 'page', ...meta }]); this.tell(); return { newer: true, row: r.row }; } this.took('page', [meta], r.rev); void body; return { row: r.row }; }
  /** 刪掉（或拿回來）。先從畫面上拿掉，失敗再放回去 */
  async drop(kind, ids, back = false) {
    const m = this[BAG[kind]], was = ids.map((id) => m.get(id)).filter(Boolean), kids = kind === 'oshi' && !back ? [...this.notes.values()].filter((x) => ids.includes(x.oshi)) : [];
    if (!back) { ids.forEach((id) => m.delete(id)); kids.forEach((x) => this.notes.delete(x.id)); this.tell(); }
    try { const r = await rpc('goods_drop', { p_kind: kind, p_ids: ids, p_back: back }); if (back) await this.sync(); return r.n; } catch (e) { was.forEach((x) => m.set(x.id, x)); kids.forEach((x) => this.notes.set(x.id, x)); this.tell(); throw e; }
  }

  // ---------- 先留在這台，連上了再送 ----------
  /** entry：{ id, …欄位, pics:[{data,w,h,name}] }。馬上看得到；回傳 id */
  async queue(entry) { const x = { made: new Date().toISOString(), ...entry, id: entry.id || uuid() }; this.out.unshift(x); await disk.set('kv', 'den:out:' + this.who, this.out); this.tell(); this.flush(); return x.id; }
  async unqueue(id) { this.out = this.out.filter((x) => x.id !== id); await disk.set('kv', 'den:out:' + this.who, this.out); this.tell(); }
  flush() { return (this.sending ||= this.#flush().finally(() => { this.sending = null; })); }
  async #flush() {
    for (const x of [...this.out].reverse()) {
      if (uid() !== this.who) return; const { pics = [], up = [], bad, made, ...row } = x; void bad; void made;
      try {
        for (let i = up.length; i < pics.length; i++) { up.push(await putMedia(pics[i].data, { name: pics[i].name, w: pics[i].w, h: pics[i].h })); x.up = up; await disk.set('kv', 'den:out:' + this.who, this.out); }
        await this.putGoods([{ ...row, ...(pics.length ? { photos: [...up, ...(row.photos || [])] } : {}) }]); await this.unqueue(x.id);
      } catch (e) { if (e.code !== 'NET') { x.bad = String(e.message || e).replace(/^LINK_[A-Z_]+:\s*/, ''); await disk.set('kv', 'den:out:' + this.who, this.out); this.tell(); continue; } this.tell(); return; }
    }
  }
}
export const KINDS = ['char', 'real', 'oc'];
/** 還沒送出去的那一件，畫面上先用這台裝置裡的照片 */
const local = ({ pics = [], up, ...x }) => { void up; return { type: 'other', qty: 1, state: 'own', cur: 'TWD', ...x, photos: pics.length ? pics.map((p) => p.data) : x.photos, waiting: true }; };

let now = null;
/** 我的那一本。換帳號就換一本 */
export function book() { const who = uid(); if (!now || now.who !== who) now = new Book(who); return now; }
/** 打開之前叫一次：先用這台裝置上的，再跟伺服器對。兩邊都沒有才會丟錯 */
export async function open() {
  const b = book(); await (b.woke ||= b.wake().catch(() => {}));
  if (b.ready) { b.sync().catch((e) => { if (e.code !== 'NET') console.warn('[den]', e.message); }); return b; }
  return b.sync();
}
/** 畫面用：資料變了就重畫，關頁就停。回傳那一本 */
export function follow(v, b = book(), fn = () => v.redraw()) { v.on(b.on(() => { if (v.alive) fn(); })); const w = watch('home', () => b.sync()); v.on(w.stop); const back = () => { if (b.out.length) b.flush(); }; addEventListener('online', back); v.on(() => removeEventListener('online', back)); return b; }
export { uuid };
