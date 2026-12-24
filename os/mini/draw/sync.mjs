// 一張紙的筆畫怎麼在兩支手機之間走。
//
// 送：我的筆畫 30 秒收成一包（一列 ink，大約 8 KB 以內），邊畫邊送，一秒不超過三次；提筆的時候那一筆變成定稿。
// 收：對方那一列有變，就照著長出來。沒送出去的留在這台裝置，連上之後再送。
// 快照：筆畫多了，就把舊的攤平成每一層的圖，加上一份筆畫紀錄（縮時要用），然後把那些列刪掉。
//       所以一張畫不管畫了幾千筆，打開時要拿的東西都差不多。
import { uuid, pid, uid } from '../../social/net.mjs';
import { putBlob, blobURL, dropBlob, vault, readData } from '../../social/media.mjs';
import { pack, clean, byTime, twin, roll } from './pack.mjs';
import { boxOf, paintStroke } from './brush.mjs';

const GAP = 340, SLOT = 30000, FAT = 8000, LONG = 3300, FULL = 22500, MANY = 150, HEAVY = 150000;
const rec = ({ t, c, w, o, l, a, s, p, z }) => ({ t, c, w: Math.round(w * 10) / 10, o: Math.round(o), l, a, s, p, ...(z ? { z: 1 } : {}) });
const rowOf = (id) => id.slice(0, id.indexOf(':')), sleep = (t) => new Promise((r) => setTimeout(r, t));
const load = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('圖讀不出來')); im.src = src; });
/** 快照裡一層一層的圖 → 可以直接畫的樣子 */
export async function tilesOf(snap) {
  const out = {}; await Promise.all(Object.entries(snap?.data.L || {}).map(async ([l, list]) => { out[l] = await Promise.all(list.map(async ([x, y, w, h, id]) => ({ x, y, w, h, id, im: await load(await blobURL(id)) }))); })); return out;
}
/** 一列裡的筆畫 */
export const strokesOf = (row) => Object.entries(row.data).map(([k, v]) => { const s = clean(v); return s && { ...s, z: undefined, id: row.id + ':' + k, by: row.author }; }).filter((s) => s && (s.p || s.t === 'wipe'));

export class Ink {
  constructor(app, id, board, { kind = 'ink', on = {} } = {}) {
    Object.assign(this, { app, s: app.store, id, board, kind, on }); this.rows = new Map(); this.mine = new Map(); this.covered = new Set(); this.wait = []; this.undone = []; this.top = 0; this.baseN = 0; this.snapVer = 0; this.last = 0; this.key = 'draw:' + uid() + ':' + id;
  }
  get made() { return this.s.get(this.id)?.made || Date.now(); }
  get snapRow() { return this.s.get(twin(this.id)); }
  /** 能不能攤平：接力要等攤開了才行 */
  get flat() { return this.kind === 'ink' || this.s.get(this.id)?.state === 'done'; }
  /** 這一筆畫完的時間；一定比看得到的每一筆都晚，才會疊在最上面 */
  stamp() { return (this.top = Math.max(this.top + 1, Math.round(this.s.now() - this.made))); }

  // ---------- 打開、關掉 ----------
  async open(onpart) {
    const left = await vault.get('kv', this.key), snap = this.snapRow; if (snap) { this.snapVer = snap.ver; this.baseN = snap.data.n || 0; this.top = snap.data.t || 0; for (const r of snap.data.rows || []) this.covered.add(r); }
    for (const b of left || []) if (!this.covered.has(b.id)) { const has = !!this.s.get(b.id); this.mine.set(b.id, { id: b.id, keys: new Map(b.keys), dirty: new Set(has ? b.dirty : b.keys.map((k) => k[0])), size: 0, n: 999, slot: -1, want: 'done', state: '', sent: has }); }
    await this.board.load(await tilesOf(snap), this.#gather(), onpart); if (this.shut) return;
    this.off = this.s.on(() => this.pull()); this.back = () => { this.stuck = 0; this.#soon(); }; this.hide = () => { if (document.hidden) { this.#rest(); this.#keep(); this.#flush(); } };
    addEventListener('online', this.back); document.addEventListener('visibilitychange', this.hide); this.ready = true; this.pull(); this.#soon(); this.#sweep();
  }
  /** 收工：送完、記下縮圖、需要的話攤平。畫面可以先走，這裡在後面做完 */
  async close() {
    if (this.shut) return; this.shut = true; clearTimeout(this.calm); this.#rest(); for (let i = 0; i < 40 && this.#pending() && !this.fatal && !(this.stuck > Date.now()); i++) { if (!this.sending) this.#flush(); await sleep(120); }
    clearTimeout(this.timer); this.off?.(); removeEventListener('online', this.back); document.removeEventListener('visibilitychange', this.hide); for (const t of this.dogs?.values() || []) clearTimeout(t); if (this.#pending()) await this.#keep();
  }
  /** 等全部送完（摺起來、公布答案之前）。送不出去就丟錯 */
  async drain(ms = 9000) { this.#rest(); const end = Date.now() + ms; while (this.#pending()) { if (this.fatal) throw this.fatal; if (Date.now() > end) throw Object.assign(new Error('還有幾筆沒送出去，連上網路再試一次'), { code: 'NET' }); this.stuck = 0; this.#soon(); await sleep(90); } }
  #gather() {
    const out = []; this.rows.clear();
    for (const r of this.s.list(this.kind, { parent: this.id })) {
      if (this.covered.has(r.id) || this.mine.has(r.id) || r.sealed) continue; const m = { ver: r.ver, keys: new Map() }; this.rows.set(r.id, m);
      for (const s of strokesOf(r)) { this.top = Math.max(this.top, s.a); if (r.data[s.id.slice(r.id.length + 1)].z && this.s.now() - r.changed < 9000) { m.ver = -1; continue; } m.keys.set(s.id.slice(r.id.length + 1), s.p.length + '.' + s.a); out.push(s); }
    }
    for (const b of this.mine.values()) for (const [k, s] of b.keys) { this.top = Math.max(this.top, s.a); out.push({ ...s, z: undefined, id: b.id + ':' + k, by: pid() }); }
    return out;
  }

  // ---------- 收 ----------
  pull() {
    if (!this.ready || this.loading) return; const snap = this.snapRow;
    if (snap && snap.ver !== this.snapVer && !snap.busy) {
      this.snapVer = snap.ver; for (const r of snap.data.rows || []) this.covered.add(r); const ids = this.board.all().map((s) => s.id).filter((i) => this.covered.has(rowOf(i)) && !this.wait.includes(i));
      if (this.baseN + ids.length !== snap.data.n) { this.reload(); return; }
      this.baseN = snap.data.n; this.wait.push(...ids); for (const r of this.covered) { this.mine.delete(r); this.rows.delete(r); } this.#fold(snap);
    }
    const seen = new Set();
    for (const r of this.s.list(this.kind, { parent: this.id })) {
      seen.add(r.id); if (this.covered.has(r.id) || this.mine.has(r.id) || r.sealed) continue; let m = this.rows.get(r.id); if (!m) this.rows.set(r.id, (m = { ver: -1, keys: new Map() })); if (m.ver === r.ver && !r.busy) continue; m.ver = r.ver;
      for (const [k, v] of Object.entries(r.data)) {
        const s = clean(v); if (!s || !(s.p || s.t === 'wipe')) continue; const id = r.id + ':' + k, sig = s.p.length + '.' + s.a + (s.z ? 'z' : ''); if (m.keys.get(k) === sig) continue; m.keys.set(k, sig); this.top = Math.max(this.top, s.a); s.id = id; s.by = r.author;
        if (s.z) { if (this.s.now() - r.changed < 9000) this.board.grow(s); this.#dog(id, s); } else { this.#dog(id); this.board.done(id, s); }
      }
      for (const k of [...m.keys.keys()]) if (!(k in r.data)) { m.keys.delete(k); this.#gone(r.id + ':' + k); }
    }
    for (const [id, m] of this.rows) if (!seen.has(id)) { this.rows.delete(id); for (const k of m.keys.keys()) this.#gone(id + ':' + k); }
    this.on.change?.(); this.#tidy();
  }
  #gone(id) { this.#dog(id); if (this.board.lives.has(id)) this.board.done(id, null); else this.board.remove([id]); }
  // 畫到一半的人不見了（關掉、斷線）：等十秒沒有新的點，就照目前的樣子留下來
  #dog(id, s) { this.dogs ||= new Map(); clearTimeout(this.dogs.get(id)); this.dogs.delete(id); if (s) this.dogs.set(id, setTimeout(() => { this.dogs.delete(id); if (!this.shut) this.board.done(id, { ...s, z: undefined, a: s.a || this.stamp() }); }, 10000)); }
  async #fold(snap) { try { const tiles = await tilesOf(snap); if (this.shut || this.snapVer !== snap.ver) return; const ids = this.wait.splice(0); this.board.cover(ids, tiles); this.on.change?.(); } catch { if (!this.shut) setTimeout(() => this.reload(), 4000); } }
  /** 對不上（離線太久、漏掉一次快照）：整張重新拿 */
  async reload() {
    if (this.loading || this.shut) return; this.loading = true; const snap = this.snapRow; this.snapVer = snap?.ver || 0; this.baseN = snap?.data.n || 0; this.wait = []; for (const r of snap?.data.rows || []) { this.covered.add(r); this.mine.delete(r); }
    try { await this.board.load(await tilesOf(snap), this.#gather()); } catch { this.snapVer = -1; await sleep(3000); } this.loading = false; if (!this.shut) this.pull();
  }

  // ---------- 送 ----------
  #bundle(need = 0) {
    const slot = Math.floor(this.s.now() / SLOT); let b = this.cur; if (b && (b.slot !== slot || b.size > FAT || b.size + need > FULL || b.want || !this.mine.has(b.id))) { b.want = 'done'; b = null; }
    if (!b) { b = this.cur = { id: uuid(), slot, keys: new Map(), dirty: new Set(), size: 0, n: 0, want: '', state: '', sent: false }; this.mine.set(b.id, b); } return b;
  }
  /** 我開始一筆：spec＝{ t, c, w, o, l } */
  begin(spec) { const row = this.#bundle(), k = 'k' + (row.n++).toString(36), s = { ...spec, id: row.id + ':' + k, by: pid(), a: 0, s: Math.floor(Math.random() * 65536), p: '', z: 1 }, x = this.board.begin(s, true); x.row = row; x.k = k; this.now = x; return x; }
  move(x, pts) { if (!pts.length) return; this.board.feed(x, pts); x.dirty = true; this.#soon(); }
  /** 提筆 */
  end(x) { this.now = null; if (!x.pts.length) { this.cancel(x); return null; } const s = { ...x.s, z: undefined, a: this.stamp(), p: pack(x.pts) }; this.board.done(s.id, s); this.#put(x.row, x.k, s); this.undone = []; this.#after(); return s; }
  cancel(x) { this.now = null; this.board.done(x.s.id, null); if (x.row.keys.has(x.k)) this.#put(x.row, x.k, null); }
  /** 太長的一筆先收一次，接著畫的人不會發現 */
  long(x) { return x.pts.length > LONG; }
  /** 一次就完成的：填色、清空圖層 */
  op(spec) { const row = this.#bundle((spec.p || '').length + 200), k = 'k' + (row.n++).toString(36), s = { w: 1, o: 100, p: '', ...spec, id: row.id + ':' + k, by: pid(), a: this.stamp(), s: 1 }; this.board.add(s); this.#put(row, k, s); this.undone = []; this.#after(); return s; }
  #put(row, k, s) { const was = row.keys.get(k); if (s) { row.keys.set(k, s); row.size += s.p.length + 90 - (was ? was.p.length + 90 : 0); } else row.keys.delete(k); row.dirty.add(k); this.#soon(); }
  #after() { clearTimeout(this.calm); this.calm = setTimeout(() => this.#rest(), 12000); this.on.change?.(); this.#tidy(); }
  #rest() { if (this.cur && !this.now) { this.cur.want = 'done'; this.cur = null; this.#soon(); } }
  #pending() { return [...this.mine.values()].some((b) => b.dirty.size || (b.sent && b.want !== b.state)) || !!this.now?.dirty; }
  #soon() { if (this.timer || this.sending || this.fatal || !this.#pending()) return; this.timer = setTimeout(() => { this.timer = 0; this.#flush(); }, Math.max(0, this.last + GAP - performance.now(), (this.stuck || 0) - Date.now())); }
  async #flush() {
    if (this.sending || this.fatal) return; const x = this.now; if (x?.dirty) { x.dirty = false; x.row.keys.set(x.k, { ...x.s, p: pack(x.pts) }); x.row.dirty.add(x.k); }
    const b = [...this.mine.values()].find((q) => q.dirty.size || (q.sent && q.want !== q.state)); if (!b) return;
    this.sending = true; this.last = performance.now(); const keys = [...b.dirty], want = b.want, data = {}; b.dirty.clear(); for (const k of keys) data[k] = b.keys.has(k) ? rec(b.keys.get(k)) : null;
    try {
      if (b.sent) await this.s.save(b.id, { data, state: want }, { force: true });
      else if (keys.some((k) => data[k])) { await this.s.add(this.kind, { parent: this.id, data, state: want, ...(this.kind === 'ink' ? {} : { slot: b.id }) }, b.id); b.sent = true; } else { this.sending = false; if (want) this.mine.delete(b.id); this.#soon(); return; }
      b.state = want; if (this.bad) { this.bad = 0; this.stuck = 0; vault.del('kv', this.key); this.on.trouble?.(null); }
    } catch (e) { if (this.covered.has(b.id)) this.mine.delete(b.id); else { for (const k of keys) b.dirty.add(k); this.#trouble(e); } }
    this.sending = false; this.#soon();
  }
  #trouble(e) {
    this.bad = (this.bad || 0) + 1; const net = e.code === 'NET' || e.code === 'LINK_RATE';
    if (net) this.stuck = Date.now() + (e.code === 'LINK_RATE' ? 8000 : Math.min(15000, 2500 * this.bad)); else this.fatal = e;
    if (net) this.#keep(); this.on.trouble?.(e, !net);
  }
  #keep() { const left = [...this.mine.values()].filter((b) => b.dirty.size || !b.sent); return left.length ? vault.set('kv', this.key, left.map((b) => ({ id: b.id, keys: [...b.keys].map(([k, s]) => [k, rec(s)]), dirty: [...b.dirty] }))) : vault.del('kv', this.key); }

  // ---------- 復原（只動自己的） ----------
  #own() { return this.board.all().filter((s) => s.by === pid() && s.a > (this.floor ?? -1) && !this.covered.has(rowOf(s.id))); }   // floor：接力時不能動到自己前一段
  get canUndo() { return this.#own().length > 0; } get canRedo() { return this.undone.length > 0; }
  #write(s, v) { const id = rowOf(s.id), k = s.id.slice(id.length + 1), b = this.mine.get(id); if (b) this.#put(b, k, v); else { const m = this.rows.get(id); if (m) { if (v) m.keys.set(k, v.p.length + '.' + v.a); else m.keys.delete(k); } this.s.save(id, { data: { [k]: v ? rec(v) : null } }, { force: true }).catch((e) => this.#trouble(e)); } }
  undo() { const s = this.#own().at(-1); if (!s) return null; this.board.remove([s.id]); this.#write(s, null); this.undone.push(s); this.on.change?.(); return s; }
  redo() { const s = this.undone.pop(); if (!s) return null; if (this.covered.has(rowOf(s.id))) { this.undone = []; return null; } this.board.add(s); this.#write(s, s); this.on.change?.(); return s; }

  // ---------- 快照 ----------
  #tidy() {
    if (!this.flat || this.tidyT || this.snapping || this.shut) return; let n = 0, size = 0; for (const r of this.s.list(this.kind, { parent: this.id })) if (!this.covered.has(r.id)) for (const k in r.data) { n++; size += (r.data[k]?.p?.length || 0) + 90; }
    if (n < MANY && size < HEAVY) return; this.tidyT = setTimeout(async () => { this.tidyT = 0; if (this.shut) return; while (this.now) await sleep(400); await this.snap({ least: 60 }).catch((e) => { console.warn('[mini]', e); }); }, 2500 + Math.random() * 4000);
  }
  /** 把舊的筆畫攤平。all＝連最近的也一起（離開、完成的時候） */
  async snap({ all = false, least = 1 } = {}) {
    if (this.snapping || !this.flat || this.fatal) return false; this.snapping = true; const made = [];
    try {
      const s = this.s, old = this.snapRow, was = this.snapVer, now = s.now(), rows = s.list(this.kind, { parent: this.id }).filter((r) => !this.covered.has(r.id) && !r.sealed).map((r) => { const ss = strokesOf(r), a = ss.map((x) => x.a); return { id: r.id, ss, lo: Math.min(...a, Infinity), hi: Math.max(...a, 0), ok: (r.state === 'done' || now - r.changed > 90000) && !r.busy && (all || now - r.changed > 30000) }; }).sort((a, b) => a.hi - b.hi);
      let stop = rows.findIndex((r) => !r.ok); if (stop < 0) stop = rows.length; if (!all) { let keep = 0, i = rows.length; while (i > 0 && keep < 26) keep += rows[--i].ss.length; stop = Math.min(stop, i); }
      let cut = stop; const low = rows.map(() => Infinity); for (let i = rows.length - 1, m = Infinity; i >= 0; i--) { low[i] = m; m = Math.min(m, rows[i].lo); } while (cut > 0 && rows[cut - 1].hi > low[cut - 1]) cut--; if (!cut && stop > 40) cut = stop;   // 兩個人的列剛好交錯：找一個時間點切開
      const take = rows.slice(0, cut), list = take.flatMap((r) => r.ss).sort(byTime); if (list.length < least) return false;
      const L = {}, b = this.board.b, canvas = s.get(this.id), live = Object.keys(canvas?.data || {}).filter((k) => /^L/.test(k)).map((k) => k.slice(1)); if (!canvas) return false; const base = await tilesOf(old);
      for (const id of live) {
        const mine = list.filter((x) => x.l === id); if (!mine.length) { if (old?.data.L?.[id]) L[id] = old.data.L[id]; continue; }
        const g = b.take(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; let box = null; const add = (q) => { box = !box ? q : [Math.min(box[0], q[0]), Math.min(box[1], q[1]), Math.max(box[2], q[2]), Math.max(box[3], q[3])]; };
        for (const t of base[id] || []) { g.drawImage(t.im, b.px(t.x), b.py(t.y), t.w * b.q, t.h * b.q); add([t.x, t.y, t.x + t.w, t.y + t.h]); }
        let t0 = performance.now(); for (const x of mine) { paintStroke(g, b, x); if (x.t === 'wipe') box = null; else if (x.t !== 'eraser') add(x.box || boxOf(x)); if (performance.now() - t0 > 9) { await sleep(24); t0 = performance.now(); } }
        const r = box && b.clip([b.px(box[0]), b.py(box[1]), b.px(box[2]), b.py(box[3])]); L[id] = r ? await this.#cutup(g, r, made) : []; g.clearRect(0, 0, b.w, b.h); b.give(g);
      }
      const logs = []; for (let i = 0; i < list.length;) { let j = i, size = 0; while (j < list.length && size < 480000) size += list[j++].p.length + 120; logs.push(await putBlob(this.app.room.id, 'data:text/plain;base64,' + btoa(roll(list.slice(i, j))), '筆畫紀錄')); i = j; } made.push(...logs);
      const who = { ...old?.data.who }, use = { ...old?.data.use }, cols = { ...old?.data.cols }; for (const x of list) { who[x.by] = (who[x.by] || 0) + 1; if (x.t !== 'wipe') use[x.t] = (use[x.t] || 0) + 1; if (x.t !== 'eraser' && x.t !== 'wipe') cols[x.c] = (cols[x.c] || 0) + 1; }
      const end = list[list.length - 1], data = { n: (old?.data.n || 0) + list.length, t: Math.max(old?.data.t || 0, end.a), last: end.by, rows: [...take.map((r) => r.id), ...(old?.data.rows || []).filter((r) => s.get(r))].slice(0, 200), log: [...(old?.data.log || []), ...logs], L, who, use, cols: Object.fromEntries(Object.entries(cols).sort((a, b) => b[1] - a[1]).slice(0, 14)) };
      if (this.snapRow?.ver !== old?.ver || (was && this.snapVer !== was)) throw Object.assign(new Error('有人先做好了'), { code: 'CONFLICT' });
      if (old) await s.save(old.id, { data }); else { const it = await s.add('snap', { parent: this.id, data }, twin(this.id)); if (it.data.log?.at(-1) !== logs.at(-1)) throw Object.assign(new Error('有人先做好了'), { code: 'CONFLICT' }); }
      if (!this.shut) this.pull(); this.#sweep(Object.values(old?.data.L || {}).flat().map((t) => t[4]).filter((id) => !JSON.stringify(L).includes(id))); return true;
    } catch (e) { for (const id of made) dropBlob(id).catch(() => {}); if (e.code === 'CONFLICT') return false; throw e; } finally { this.snapping = false; }
  }
  /** 一塊畫布 → 一個或好幾個檔案。先試不失真的；太大就切成兩半 */
  async #cutup(g, [x, y, w, h], made) {
    const c = document.createElement('canvas'), b = this.board.b; c.width = w; c.height = h; c.getContext('2d').drawImage(g.canvas, x, y, w, h, 0, 0, w, h); const blob = (type, q) => new Promise((r) => c.toBlob(r, type, q)); let f = await blob('image/png'); if (!f) throw new Error('圖存不下來');
    if (f.size > 520000) { const wp = await blob('image/webp', .95); if (wp?.type === 'image/webp' && wp.size < f.size) f = wp; }
    if (f.size > 520000 && Math.max(w, h) > 60) { const tall = h >= w, a = Math.ceil((tall ? h : w) / 2); return [...await this.#cutup(g, tall ? [x, y, w, a] : [x, y, a, h], made), ...await this.#cutup(g, tall ? [x, y + a, w, h - a] : [x + a, y, w - a, h], made)]; }
    const id = await putBlob(this.app.room.id, await readData(f), '畫的底稿'); made.push(id); return [[Math.round((x / b.q + b.win.x) * 10) / 10, Math.round((y / b.q + b.win.y) * 10) / 10, Math.round(w / b.q * 10) / 10, Math.round(h / b.q * 10) / 10, id]];
  }
  // 快照已經有的列、換下來的底圖：慢慢收掉
  async #sweep(old = []) {
    if (!this.flat || this.sweeping) return; this.sweeping = true; await sleep(this.shut ? 200 : 1500 + Math.random() * 2000);
    try { for (const id of this.snapRow?.data.rows || []) { if (!this.s.items.has(id)) continue; await this.s.drop(id); await sleep(110); } } catch { /* 下次打開的人再收 */ }
    if (old.length) { await sleep(this.shut ? 1000 : 20000); for (const id of old) await dropBlob(id).catch(() => {}); } this.sweeping = false;
  }
}
