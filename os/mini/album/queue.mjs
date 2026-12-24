// 放照片的隊伍：一個聊天室一條。離開小程式、鎖螢幕、重新整理都接得回來。
//
// 挑好的照片先一張一張在這台裝置準備好（縮圖存進 IndexedDB，從這一刻起關掉再開也不會不見），
// 再依序送：小圖 → 大圖 → 登記進相冊。每一步的編號都事先決定好，斷線重送不會多出一張。
//   const q = line(app.store); q.add(albumId, files); q.on(redraw); q.list(albumId)
import { rpc, uuid, uid, pid } from '../../social/net.mjs';
import { vault, readData } from '../../social/media.mjs';
import { explain } from '../../social/kit.mjs';
import { prepare, stash, stableId, twin } from './photo.mjs';

const lines = new Map(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 這些錯誤不是某一張的問題，整條先停下來：今天的張數到了、空間滿了、登入過期、不是好友了
const halts = (e) => /^(LINK_LIMIT|AUTH|LINK_AUTH|LINK_NOT_FRIEND|LINK_FORBIDDEN|MISSING)$/.test(e?.code) || (e?.code === 'LINK_RATE' && /今天/.test(e.message));

class Line {
  constructor(room) {
    this.room = room; this.who = uid(); this.key = 'album:queue:' + this.who + ':' + room; this.jobs = []; this.subs = new Set(); this.held = new Map(); this.halt = ''; this.paused = false; this.offline = false; this.at = 0;
    this.fresh = { all: 0, done: 0, same: 0 };   // 這一批：畫面上「12／30」用的數字
    this.back = vault.get('kv', this.key).then((old) => { for (const j of old || []) if (!this.jobs.some((x) => x.id === j.id)) { this.jobs.push({ ...j, state: 'ready', p: 0 }); this.fresh.all++; } this.#tell(); this.go(); });
    window.addEventListener('online', () => { this.offline = false; this.go(); });
  }
  /** 小程式打開時把資料層接上來：照片一登記，畫面馬上看得到 */
  attach(store) { this.store = store; this.halt = ''; this.go(); return this; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { for (const f of [...this.subs]) f(); }
  #keep() { return vault.set('kv', this.key, this.jobs.filter((j) => j.data).map(({ id, album, big, small, title, data }) => ({ id, album, big, small, title, data }))); }
  get busy() { return this.jobs.some((j) => j.state !== 'bad'); }
  get bad() { return this.jobs.filter((j) => j.state === 'bad'); }
  get done() { return this.fresh.done + this.jobs.reduce((n, j) => n + (j.state === 'bad' ? 0 : j.p), 0); }
  /** 正在路上、已經看得到樣子的：先排進版面。形狀跟資料層的照片一樣 */
  list(album) { return this.jobs.filter((j) => j.album === album && j.data && !this.store?.get(j.id)).map((j) => ({ id: j.id, kind: 'photo', author: pid(), parent: album, title: j.title || '', data: { ...j.data, blob: j.big, thumb: j.small }, marks: [], made: j.made || 0, pending: true, bad: j.state === 'bad' })); }

  /** items：File，或 { file, taken, by, msg, title }（從聊天拿來的：原本什麼時候、誰傳的） */
  add(album, items) {
    if (!this.jobs.length) this.fresh = { all: 0, done: 0, same: 0 };
    for (const it of items) { this.jobs.push({ key: uuid(), id: uuid(), album, src: it, state: 'wait', p: 0, made: Date.now(), title: it.title || '' }); this.fresh.all++; }
    this.halt = ''; this.paused = false; this.#tell(); this.go();
  }
  pause(on = true) { this.paused = on; this.#tell(); if (!on) { this.halt = ''; this.go(); } }
  retry() { for (const j of this.bad) { j.state = j.data ? 'ready' : 'wait'; j.p = 0; j.error = ''; } this.halt = ''; this.paused = false; this.offline = false; this.#tell(); this.go(); }
  move(album) { for (const j of this.bad) j.album = album; this.retry(); }
  /** 拿掉沒成功的；all＝全部不放了（已經放好的不動） */
  clear(all = false) { const out = this.jobs.filter((j) => all || j.state === 'bad'); for (const j of out) { j.gone = true; for (const b of [j.big, j.small]) if (b && !j.reuse) vault.del('blob', b); } this.jobs = this.jobs.filter((j) => !out.includes(j)); this.fresh.all -= out.length; this.halt = ''; this.#keep(); this.#tell(); }

  go() { this.#prep(); this.#send(); this.#send(); }
  // ---------- 準備 ----------
  // 一次一張：手機同時解兩張大圖容易記憶體不夠
  async #prep() {
    if (this.preparing) return; this.preparing = true;
    try {
      for (let j; (j = this.jobs.find((x) => x.state === 'wait')); ) {
        j.state = 'prep'; this.#tell();
        try { await this.#ready(j); } catch (e) { if (!j.gone) { j.state = 'bad'; j.error = explain(e); } }
        this.#tell(); this.#send(); await wait(0);
      }
    } finally { this.preparing = false; }
  }
  async #ready(j) {
    const from = j.src, file = from instanceof Blob ? from : from.file, p = await prepare(file); if (j.gone) return;
    const data = { w: p.w, h: p.h, c: p.c, look: p.look, hash: p.hash, taken: p.taken, ...(p.exif ? { exif: true } : {}) };
    if (from !== file) { data.taken = from.taken || data.taken; if (from.msg) data.msg = from.msg; if (from.by && from.by !== pid()) data.by = from.by; }
    const here = [...(this.store?.list('photo') || []).map((x) => ({ album: x.parent, ...x.data })), ...this.jobs.filter((x) => x !== j && x.data).map((x) => ({ album: x.album, ...x.data, blob: null }))];
    if (here.some((x) => x.album === j.album && twin(x, data))) { this.jobs = this.jobs.filter((x) => x !== j); this.fresh.all--; this.fresh.same++; j.gone = true; return; }
    j.id = (await stableId(this.room, j.album, data.hash || j.key)) || j.id;
    const other = here.find((x) => x.blob && twin(x, data));   // 別本相冊已經有這張：用同一份檔案，不佔兩份空間
    if (other) { j.reuse = true; j.big = other.blob; j.small = other.thumb || null; } else { j.big = uuid(); j.small = p.thumb ? uuid() : null; await this.#hold(j.big, p.data); if (j.small) await this.#hold(j.small, p.thumb); }
    if (j.gone) return; j.data = data; j.src = null; j.state = 'ready'; await this.#keep();   // 圖存好了才排進版面，不然畫面會先去伺服器找一張還沒送出的圖
  }
  // 存不進 IndexedDB（私密瀏覽、空間滿了）就先放記憶體，這次開著還是傳得完
  async #hold(id, data) { await stash(id, data, true); if (!(await vault.get('blob', id))) this.held.set(id, data); }
  async #read(id) { const x = await vault.get('blob', id); if (x?.b) return readData(x.b); const d = this.held.get(id); if (!d) throw new Error('這張的暫存不見了，再放一次。'); return d; }

  // ---------- 送出 ----------
  async #send() {
    if ((this.runs || 0) >= 2 || this.paused || this.halt || this.offline) return; this.runs = (this.runs || 0) + 1;
    try {
      for (let j; !this.paused && !this.halt && !this.offline && (j = this.jobs.find((x) => x.state === 'ready')); ) {
        j.state = 'send'; this.#tell();
        try { await this.#one(j); this.tries = 0; } catch (e) {
          if (j.gone) continue;
          if (e?.code === 'NET' || (e?.code === 'LINK_RATE' && !halts(e))) { j.state = 'ready'; this.#later(); } else if (halts(e)) { j.state = 'ready'; this.halt = explain(e); } else { j.state = 'bad'; j.error = e?.code === 'LINK_GONE' ? '這本相冊已經刪掉了。' : explain(e); }
        }
        this.#tell();
      }
    } finally { this.runs--; }
  }
  // 斷線：越等越久，連回來（online）會馬上再試
  #later() { this.offline = true; clearTimeout(this.timer); this.timer = setTimeout(() => { this.offline = false; this.#tell(); this.go(); }, Math.min(60000, 2000 * 2 ** (this.tries = (this.tries || 0) + 1))); }
  async #one(j) {
    if (uid() !== this.who) throw Object.assign(new Error('換了帳號，先停在這裡。'), { code: 'AUTH' });
    const put = async (id, to) => { if (id && !j.reuse && !j['at' + id]) { await rpc('mini_blob_put', { p_room: this.room, p_id: id, p_data: await this.#read(id), p_name: '' }); j['at' + id] = true; } j.p = to; this.#tell(); };
    await put(j.small, .2); await put(j.big, .85); if (j.gone) return;
    await this.#record(j); if (!j.reuse) for (const id of [j.big, j.small]) if (id && !this.held.delete(id)) { const x = await vault.get('blob', id); if (x) vault.set('blob', id, { b: x.b, at: Date.now() }); }
    this.jobs = this.jobs.filter((x) => x !== j); this.fresh.done++; this.at = Date.now(); this.#keep();
  }
  async #record(j) {
    const s = this.store, patch = { parent: j.album, title: j.title, data: { ...j.data, blob: j.big, ...(j.small ? { thumb: j.small } : {}) } }, add = (id) => s.add('photo', patch, id);
    // 同一個編號以前放過：刪掉了，或搬到別本去了，就換一個新編號
    let x = null; try { x = await add(j.id); } catch (e) { if (e?.code !== 'LINK_GONE' && e?.code !== 'LINK_FORBIDDEN') throw e; if (e.code === 'LINK_GONE' && s.loaded && !s.get(j.album)) throw e; }
    if (!x || x.parent !== j.album) await add(uuid());
    if (this.store !== s) this.store.sync().catch(() => {});   // 傳的時候小程式關掉又打開：新的那一份還不知道多了一張
  }
}
export function line(store) { const k = uid() + store.room; if (!lines.has(k)) lines.set(k, new Line(store.room)); return lines.get(k).attach(store); }
