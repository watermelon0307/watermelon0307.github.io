// 聊天室小程式的資料：每個小程式一個 MiniStore，對應伺服器的 warmth_mini_items。
//
//   const s = app.store;                         // host 已經開好、會自動同步
//   s.list('task', { parent: listId })           // 排好序的陣列（pos 小的在前，再看建立時間）
//   await s.add('task', { title: '買票', due: Date.now() + 864e5 })
//   await s.save(id, { state: 'done' })          // 只送有改的欄位；data 也是合併，給 null 就是拿掉那個鍵
//   await s.mark(id, 'join', { s: 'yes' })       // 投票、報名、按讚、同意；給 null 就是取消
//   await s.drop(id); await s.restore(id)
//   await s.many([{ kind: 'row', patch }, { id, patch }, { id, drop: true }])   // 一次很多個，見下面
//
// 畫面先照自己的動作變（樂觀更新），伺服器不同意就退回去並丟出錯誤。
// 別人同時改了別的欄位會自動合在一起；改到同一欄才丟 { code:'CONFLICT', item }。
// 時間欄位（due、opens、made、changed、標記的 at）在這裡一律是毫秒。
import { rpc, uuid, uid, pid, watch } from '../social/net.mjs';
import { vault } from '../social/media.mjs';

const ms = (t) => (t == null ? null : typeof t === 'number' ? t : Date.parse(t));
const iso = (t) => (t == null ? null : new Date(t).toISOString());
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const FIELDS = ['title', 'body', 'state', 'due', 'opens', 'duty', 'pos', 'parent', 'slot'];
const wait = (t) => new Promise((r) => setTimeout(r, t));
function read(x) {
  if (x.gone) return x;
  return { ...x, title: x.title || '', body: x.body || '', data: x.data || {}, state: x.state || '', slot: x.slot || '', due: ms(x.due), opens: ms(x.opens), made: ms(x.made), changed: ms(x.changed), pos: +x.pos || 0, marks: (x.marks || []).map((m) => ({ ...m, at: ms(m.at) })) };
}
function wire(p) { const o = {}; for (const k of FIELDS) if (k in p) o[k] = k === 'due' || k === 'opens' ? iso(p[k]) : p[k]; if (p.data) o.data = p.data; return o; }
function mixed(old, patch) { const d = { ...old, ...patch }; for (const k in d) if (d[k] == null) delete d[k]; return d; }

export class MiniStore {
  constructor(room, app) {
    this.room = room; this.app = app; this.rev = 0; this.cut = '0'; this.lead = false; this.loaded = false; this.error = null; this.skew = 0;
    this.items = new Map();   // 伺服器給的樣子
    this.ops = new Map();     // id → 還在路上的動作
    this.line = new Map();    // id → 排隊用的 promise：同一個東西的修改一個接一個送
    this.subs = new Set(); this.cacheKey = 'mini:' + uid() + ':' + room + ':' + app;
    this.bad = new Set(); this.hide = this.bad;   // 內容怪到畫不出來、先收起來的（heal）
  }
  /** 資料變了就叫 fn；回傳取消的函式 */
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { this.memo = null; for (const f of [...this.subs]) { try { f(); } catch (e) { console.error('[mini]', e); } } }
  /** 伺服器現在幾點（倒數、截止都用這個，不怕手機時間不準） */
  now() { return Date.now() + this.skew; }

  async open() {
    const old = await vault.get('kv', this.cacheKey);
    if (old && Date.now() - old.at < 20 * 864e5) { for (const x of old.items) this.items.set(x.id, x); this.rev = old.rev; this.cut = old.cut || '0'; this.lead = old.lead; this.loaded = 'cache'; this.#tell(); }
    this.w = watch('mini', () => this.sync());
    try { await this.sync(); } catch (e) { if (!this.loaded) throw e; }
    return this;
  }
  close() { this.w?.stop(); clearTimeout(this.saveT); clearTimeout(this.ripeT); this.#keep(); this.subs.clear(); }
  #keep() { if (this.loaded === true && !this.anew) vault.set('kv', this.cacheKey, { at: Date.now(), rev: this.rev, cut: this.cut, lead: this.lead, items: [...this.items.values()] }); }
  sync() {
    if (this.busy) { this.again = true; return this.busy; }
    return (this.busy = (async () => {
      try {
        do {
          this.again = false; let r;
          do {
            r = await rpc('mini', { p_room: this.room, p_app: this.app, p_since: this.rev });
            const cut = (r.wiped || 0) + (r.veil ? '.' + r.veil : '');
            // 有人註銷（他寫的直接不見了）、我封鎖或解除了誰：都不會一筆一筆通知，手上這一份不能再用，從頭拿。拿完才把不在了的收掉，畫面不會先空一下
            if (!this.rev) (this.anew || this).cut = cut;
            else if (cut !== (this.anew || this).cut) { this.rev = 0; this.anew = { cut, ids: new Set(this.items.keys()) }; r.more = true; continue; }
            for (const x of r.items) { this.anew?.ids.delete(x.id); this.#take(x); }
            if (!r.more && this.anew) { for (const id of this.anew.ids) this.items.delete(id); this.cut = this.anew.cut; this.anew = null; }
            this.rev = r.rev; this.lead = !!r.lead; this.base = r.room; this.skew = Date.parse(r.now) - Date.now();
          } while (r.more);
        } while (this.again);
        const due = this.#ripe(); if (due.length) await this.refresh(due);
        this.loaded = true; this.error = null; clearTimeout(this.saveT); this.saveT = setTimeout(() => this.#keep(), 1500); this.#alarm();
      } catch (e) { this.error = e; throw e; } finally { this.busy = null; this.#tell(); }
    })());
  }
  #take(x) { this.bad.delete(x.id); if (x.gone) { this.items.delete(x.id); return; } const old = this.items.get(x.id); if (!old || old.rev <= x.rev || x.room) this.items.set(x.id, read(x)); }
  // 時間到了、但伺服器沒有「變更」可以通知的東西：時間膠囊開封、投票截止後公開
  #ripe() { const t = this.now(), out = []; for (const x of this.items.values()) if (x.sealed === 'until' ? x.opens <= t : x.sealed === 'close' && Date.parse(this.items.get(x.parent)?.data.until || '') <= t) out.push(x.id); return out.slice(0, 60); }
  // 最近一個「到時間才打開」的東西：到點自己去拿，不用等下一次輪詢
  #alarm() {
    clearTimeout(this.ripeT); let next = Infinity;
    for (const x of this.items.values()) { const t = x.sealed === 'until' ? x.opens : x.sealed === 'close' ? Date.parse(this.items.get(x.parent)?.data.until || '') : NaN; if (t > this.now() && t < next) next = t; }
    if (next - this.now() < 20 * 36e5) this.ripeT = setTimeout(() => this.sync().catch(() => {}), next - this.now() + 900);
  }
  /** 自己的 RPC 回傳了改好的東西（寵物、農場的數字由伺服器算）：直接收下，不用再拿一次 */
  absorb(items) { for (const x of items || []) this.#take(x); this.#tell(); }
  /** 重新拿這幾個（一次最多 60 個） */
  async refresh(ids) { const r = await rpc('mini_get', { p_ids: ids.slice(0, 60) }); for (const x of r.items) this.#take(x); this.#tell(); }

  // ---------- 讀 ----------
  #shown(id) {
    if (this.hide.has(id)) return null;
    const s = this.items.get(id), ops = this.ops.get(id); if (!ops?.length) return s;
    let x = s ? { ...s, busy: true } : null;
    for (const o of ops) {
      if (o.t === 'new') x = { id, app: this.app, kind: o.kind, author: pid(), made: Date.now(), changed: Date.now(), ver: 0, rev: 0, marks: [], title: '', body: '', data: {}, state: '', slot: '', pos: 0, due: null, opens: null, busy: true, fresh: true, ...o.patch, data: mixed({}, o.patch.data) };
      else if (!x) continue;
      else if (o.t === 'put') x = { ...x, ...o.patch, data: o.patch.data ? mixed(x.data, o.patch.data) : x.data };
      else if (o.t === 'mark') { const rest = x.marks.filter((m) => !(m.p === pid() && m.k === o.kind)); x = { ...x, marks: o.value == null ? rest : [...rest, { p: pid(), k: o.kind, v: o.value, at: Date.now() }] }; if (x.hush?.[o.kind]) x.hush = { ...x.hush, [o.kind]: { ...x.hush[o.kind], mine: o.value ?? undefined } }; } else if (o.t === 'drop') return null;
    }
    return x;
  }
  /** 帶著 busy 的那一筆還有改動沒存到伺服器：畫面已經是新的，伺服器還是舊的。要跟伺服器拿結果的（例如揭曉），等它沒有 busy 再問 */
  get(id) { return (id && this.#shown(id)) || null; }
  /** list('task')、list('task', { parent, state, where: x => …, sort: (a,b) => … }) */
  list(kind, o = {}) {
    this.memo ||= new Map(); let all = this.memo.get(kind);
    if (!all) { const ids = new Set([...this.items.keys(), ...this.ops.keys()]); all = []; for (const id of ids) { const x = this.#shown(id); if (x && (!kind || x.kind === kind)) all.push(x); } all.sort((a, b) => a.pos - b.pos || a.made - b.made || (a.id < b.id ? -1 : 1)); this.memo.set(kind, all); }
    let out = all;
    if ('parent' in o) out = out.filter((x) => (x.parent || null) === (o.parent || null));
    if ('state' in o) out = out.filter((x) => x.state === o.state);
    if (o.where) out = out.filter(o.where);
    return o.sort ? [...out].sort(o.sort) : out === all ? [...out] : out;
  }

  // ---------- 有怪資料 ----------
  /** 一筆壞掉的內容（別人用改過的程式放進來、舊版本留下的）不能讓整頁打不開。draw 畫不出來時叫這個：
      找出是哪幾筆、先收起來，回傳 { out: 畫好的內容, n: 這次收了幾筆 }；跟內容無關（一筆都沒有也畫不出來）就回 null */
  heal(draw) {
    const t0 = performance.now(), before = this.bad.size, deep = (x) => { let n = 0; for (; x?.parent && n < 9; n++) x = this.items.get(x.parent); return n; }, all = [...this.items.values()].filter((x) => !this.bad.has(x.id)).sort((a, b) => deep(a) - deep(b)), up = (id, out) => { for (let x = this.items.get(id); x && !out.has(x.id); x = this.items.get(x.parent)) out.add(x.id); return out; };
    const draws = (hide) => { this.hide = hide; this.memo = null; try { return { out: draw() }; } catch { return null; } finally { this.hide = this.bad; this.memo = null; } };
    const only = (part) => { const see = new Set(); for (const x of part) up(x.id, see); return draws(new Set(all.filter((x) => !see.has(x.id)).map((x) => x.id).concat([...this.bad]))); };
    if (!draws(new Set(this.items.keys()))) return null;
    // 一半一半找：只放這一半（和它們的上層）畫不畫得出來
    const find = (part) => { if (!part.length || only(part)) return; if (part.length === 1) { this.bad.add(part[0].id); return; } if (performance.now() - t0 > 2500) { for (const x of part) if (x.author !== pid()) this.bad.add(x.id); return; } const m = part.length >> 1; find(part.slice(0, m)); find(part.slice(m)); };
    find(all); let now = draws(this.bad);
    // 單獨都沒事、放在一起才壞：從最近改的開始收，最多二十筆
    for (const x of [...all].sort((a, b) => b.changed - a.changed)) { if (now || this.bad.size - before > 20) break; if (!this.bad.has(x.id)) { this.bad.add(x.id); now = draws(this.bad); } }
    return now && { ...now, n: this.bad.size - before };
  }
  /** 收起來的那幾筆：[{ id, kind, title, author, changed }] */
  broken() { return [...this.bad].map((id) => this.items.get(id)).filter(Boolean); }

  // ---------- 寫 ----------
  #queue(id, op, run) {
    const list = this.ops.get(id) || []; list.push(op); this.ops.set(id, list); this.#tell();
    const p = (this.line.get(id) || Promise.resolve()).then(run, run).finally(() => { const l = this.ops.get(id) || []; const i = l.indexOf(op); if (i >= 0) l.splice(i, 1); if (!l.length) this.ops.delete(id); this.#tell(); });
    const tail = p.catch(() => {}); this.line.set(id, tail); tail.then(() => { if (this.line.get(id) === tail) this.line.delete(id); });
    return p;
  }
  async #send(name, args) { for (let i = 0; ; i++) { try { return await rpc(name, args); } catch (e) { if (e.code !== 'NET' || i >= 2) throw e; await wait(700 * (i + 1)); } } }   // 同一個編號重送，不會變成兩筆
  /** 新增。回傳的 promise 上有 .id，不用等就能拿來開頁 */
  add(kind, patch = {}, id = uuid()) {
    const op = { t: 'new', kind, patch }, p = this.#queue(id, op, async () => { const r = await this.#send('mini_put', { p_room: this.room, p_app: this.app, p_kind: kind, p_id: id, p_item: wire(patch), p_ver: null }); this.#take(r.item); return this.items.get(id); });
    p.id = id; return p;
  }
  save(id, patch, { force = false } = {}) {
    const op = { t: 'put', patch };
    return this.#queue(id, op, async () => {
      const base = this.items.get(id); if (!base) throw Object.assign(new Error('這個已經不在了'), { code: 'LINK_GONE' });
      let ver = base.ver;
      for (let i = 0; i < 5; i++) {
        const r = await this.#send('mini_put', { p_room: this.room, p_app: this.app, p_kind: base.kind, p_id: id, p_item: wire(patch), p_ver: ver });
        if (!r.conflict) { this.#take(r.item); return this.items.get(id); }
        const now = read(r.item); this.#take(r.item);
        const clash = !force && (FIELDS.some((k) => k in patch && !same(now[k], base[k]) && !same(now[k], patch[k])) || Object.keys(patch.data || {}).some((k) => !same(now.data[k], base.data[k]) && !same(now.data[k], patch.data[k])));
        if (clash) throw Object.assign(new Error('對方剛剛也改了這裡，看過新的內容再改一次'), { code: 'CONFLICT', item: now });
        ver = now.ver;
      }
      throw Object.assign(new Error('大家同時在改，等一下再試'), { code: 'CONFLICT' });
    });
  }
  mark(id, kind, value = true) { return this.#queue(id, { t: 'mark', kind, value: value === false ? null : value }, async () => { const r = await this.#send('mini_mark', { p_id: id, p_kind: kind, p_value: value === false ? null : value }); this.#take(r.item); return this.items.get(id); }); }
  drop(id) { return this.#queue(id, { t: 'drop' }, async () => { await this.#send('mini_drop', { p_id: id }); this.items.delete(id); for (const [k, x] of this.items) if (x.parent === id) this.items.delete(k); }); }
  async restore(id) { await this.#send('mini_drop', { p_id: id, p_back: true }); await this.sync(); }
  /** 一次很多個（匯入、整理、搬欄）：[{ kind, patch, id? }] 新增、[{ id, patch }] 改、[{ id, drop: true }] 刪。一批最多 200 個、整批一起成功；
      改的時候不比版本（後到的算數），只拿來改位置、順序這類東西。promise 上有 .ids；onpart(0–1) 進度 */
  many(list, onpart) {
    const work = list.map((o) => { const id = o.id || uuid(); return { id, op: o.drop ? { t: 'drop' } : o.kind ? { t: 'new', kind: o.kind, patch: o.patch || {} } : { t: 'put', patch: o.patch || {} }, wire: o.drop ? { id, drop: true } : o.kind ? { id, kind: o.kind, item: wire(o.patch || {}) } : { id, item: wire(o.patch || {}) } }; });
    for (const w of work) this.ops.set(w.id, [...(this.ops.get(w.id) || []), w.op]);
    this.#tell();
    const free = (part) => { for (const w of part) { const l = (this.ops.get(w.id) || []).filter((x) => x !== w.op); if (l.length) this.ops.set(w.id, l); else this.ops.delete(w.id); } this.#tell(); };
    const p = Promise.all(work.map((w) => this.line.get(w.id))).then(async () => {
      for (let i = 0; i < work.length; i += 200) {
        const part = work.slice(i, i + 200);
        try { const r = await this.#send('mini_many', { p_room: this.room, p_app: this.app, p_ops: part.map((w) => w.wire) }); for (const x of r.items) this.#take(x); } catch (e) { free(work.slice(i)); throw e; }
        for (const w of part) if (w.op.t === 'drop') for (const [k, x] of this.items) if (x.parent === w.id) this.items.delete(k);
        free(part); onpart?.(Math.min(1, (i + 200) / work.length));
      }
      return work.map((w) => this.items.get(w.id) || null);
    });
    const tail = p.catch(() => {}); for (const w of work) this.line.set(w.id, tail); tail.then(() => { for (const w of work) if (this.line.get(w.id) === tail) this.line.delete(w.id); });
    p.ids = work.map((w) => w.id); return p;
  }
  /** 舊版本：[{ ver, title, body, data, editor, at }] */
  async past(id) { const r = await rpc('mini_past', { p_id: id }); return r.past.map((x) => ({ ...x, at: ms(x.at) })); }
  /** 放在最後、最前，或兩個中間的 pos */
  after(list) { return (list.length ? list[list.length - 1].pos : 0) + 1024; }
  before(list) { return (list.length ? list[0].pos : 0) - 1024; }
  between(a, b) { return a && b ? (a.pos + b.pos) / 2 : a ? a.pos + 1024 : b ? b.pos - 1024 : 0; }
}

// ---------- 標記 ----------
export const marks = (x, kind) => (x?.marks || []).filter((m) => m.k === kind);
export const myMark = (x, kind, me = pid()) => x?.hush?.[kind] ? x.hush[kind].mine ?? null : (x?.marks || []).find((m) => m.k === kind && m.p === me)?.v ?? null;
export const markCount = (x, kind) => x?.hush?.[kind]?.n ?? marks(x, kind).length;
