// 放檔案進來：一段一段送，最多 20 MB。關掉、斷線、換頁都接得回來（還沒送完的檔案先存在這台裝置）。
//   const q = Line.of(app); q.add(files, { into:抽屜, to:檔案編號, note }); q.on(fn); q.jobs
//   每一件 { id, ver, into, to, name, size, parts:[編號], done:[第幾段], meta, thumb, at, state, why, g:從聊天來的 }
//   state：wait 排隊  run 正在送  pause 先停著  stop 出錯了  same 一樣的已經有了  ask 同名的已經有了
import { rpc, uuid, uid } from '../../social/net.mjs';
import { vault, readData, dropBlob } from '../../social/media.mjs';
import { explain } from '../../social/kit.mjs';
import { probe } from './probe.mjs';
import { cabinet, clean, split, MOST } from './model.mjs';

export const PART = 539973;               // 一段。編碼之後剛好在伺服器的上限（72 萬字）以內，而且是 3 的倍數
const OLD = 40 * 36e5;                     // 沒有人用的檔案兩天後會被清掉：放太久的重頭送
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'application/pdf': 'pdf', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'text/plain': 'txt' };
const lines = new Map(), wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Line {
  /** 一個聊天室一條隊伍。小程式關掉了隊伍還在，送完為止 */
  static of(app) { const k = uid() + ':' + app.store.room; let q = lines.get(k); if (!q) lines.set(k, (q = new Line(k, app.store.room))); q.app = app; return q; }
  constructor(key, room) {
    this.room = room; this.key = 'files:line:' + key; this.who = uid(); this.jobs = []; this.raw = new Map(); this.subs = new Set(); this.busy = false; this.off = false;
    this.ready = vault.get('kv', this.key).then((list) => { this.jobs = [...(list || []).map((j) => ({ ...j, state: j.state === 'run' ? 'wait' : j.state })), ...this.jobs]; this.#tell(); this.go(); });
    addEventListener('online', () => { this.off = false; this.go(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.go(); });
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { for (const f of [...this.subs]) { try { f(); } catch (e) { console.warn('[files]', e); } } }
  #keep() { return vault.set('kv', this.key, this.jobs.map(({ stop, ...j }) => j)); }
  get(ver) { return this.jobs.find((j) => j.ver === ver) || null; }
  /** 還要多少空間（照伺服器的算法：編碼之後的長度） */
  get need() { return this.jobs.reduce((n, j) => n + (j.parts.length - j.done.length) * 720000, 0); }

  /** 收下挑好的檔案。回傳沒有收的：[{ name, why }] */
  async add(files, { into = null, to = null, note = '' } = {}) {
    await this.ready; const no = [], list = [];
    for (const f of files) {
      let name = clean(f.name || '檔案'); if (!split(name)[1] && EXT[f.type]) name += '.' + EXT[f.type];
      if (!f.size) { no.push({ name, why: '是空的' }); continue; } if (f.size > MOST) { no.push({ name, why: '超過 20 MB' }); continue; }
      const j = { id: to || uuid(), ver: uuid(), into, to, name, size: f.size, note, parts: Array.from({ length: Math.ceil(f.size / PART) }, () => uuid()), done: [], meta: null, thumb: null, at: Date.now(), state: 'wait', why: '', g: f.from || null };
      this.raw.set(j.ver, f); list.push(j);
    }
    this.jobs.push(...list); this.#tell(); this.go();
    for (const j of list) await vault.set('kv', 'files:raw:' + j.ver, this.raw.get(j.ver)); this.#keep(); return no;
  }
  /** 這一件怎麼辦：go 繼續（或再試一次）、pause 先停、both 兩份都留、next 當作新的一版、drop 不放了 */
  async tell(ver, what) {
    const j = this.get(ver); if (!j) return;
    if (what === 'pause') { j.state = 'pause'; j.stop?.abort(); }
    else if (what === 'drop') {
      this.jobs.splice(this.jobs.indexOf(j), 1); j.state = 'gone'; j.stop?.abort(); this.raw.delete(ver); vault.del('kv', 'files:raw:' + ver); const ids = [...j.done.map((i) => j.parts[i]), ...(j.thumb?.done ? [j.thumb.id] : [])];
      (async () => { if (j.filed) { await wait(1500); await rpc('mini_drop', { p_id: j.to ? ver : j.id }).catch(() => {}); this.app?.store.sync().catch(() => {}); } for (const id of ids) await dropBlob(id).catch(() => {}); })();   // 最後一步已經送出去了：連那一筆一起收掉，不留一個打不開的檔案
    }
    else { if (what === 'both') j.ok = true; if (what === 'next') { j.to = j.twin; j.id = j.twin; j.ok = true; } j.state = 'wait'; j.why = ''; this.off = false; }
    await this.#keep(); this.#tell(); this.go();
  }
  /** 等一下再試：斷線、伺服器忙、送得太快 */
  #rest(ms) { this.off = true; clearTimeout(this.t); this.t = setTimeout(() => { this.off = false; this.go(); }, ms); }
  async go() {
    await this.ready; if (this.busy || this.off || this.who !== uid()) return; const j = this.jobs.find((x) => x.state === 'wait'); if (!j) return;
    this.busy = true; j.state = 'run'; const run = (j.stop = new AbortController()); this.#tell();
    try { await this.#one(j, run); this.slow = 0; } catch (e) {
      if (j.stop !== run || j.state !== 'run') { /* 自己按停的 */ } else if (e?.code === 'NET' || e?.code === 'HTTP') { j.state = 'wait'; this.#rest(Math.min(120000, 12000 * 2 ** (this.slow = (this.slow || 0) + 1))); } else if (e?.code === 'LINK_RATE' && !/今天/.test(e.message)) { j.state = 'wait'; this.#rest(20000); } else { j.state = 'stop'; j.why = e?.code === 'LINK_RATE' ? '今天放的量到上限了，明天再試。' : explain(e); }
    }
    run.abort(); this.busy = false; await this.#keep(); this.#tell(); if (this.jobs.some((x) => x.state === 'wait') && !this.off) this.go();
  }
  /** 送一次；斷了自己再試兩次。大的檔案在慢的網路要送很久，所以給兩分鐘 */
  async #rpc(j, run, name, args) {
    const gone = () => { if (run.signal.aborted || j.state !== 'run') throw Object.assign(new Error('停了'), { code: 'CANCEL' }); };
    for (let i = 0; ; i++) {
      gone(); const cut = new AbortController(), off = () => cut.abort(), t = setTimeout(off, 120000); run.signal.addEventListener('abort', off);
      try { return await rpc(name, args, cut.signal); } catch (e) { gone(); if (e.code !== 'NET' || i >= 2) throw e; await wait(900 * (i + 1)); } finally { clearTimeout(t); run.signal.removeEventListener('abort', off); }
    }
  }
  async #one(j, run) {
    const file = this.raw.get(j.ver) || await vault.get('kv', 'files:raw:' + j.ver); if (!file) { j.state = 'stop'; j.why = '這台裝置上找不到這個檔案了，重新放一次。'; j.lost = true; return; } this.raw.set(j.ver, file);
    if (!j.meta) { const p = await probe(file, j.name); j.meta = p.meta; j.thumb = p.thumb ? { id: uuid(), data: p.thumb, done: false } : null; await this.#keep(); if (j.state !== 'run') return; this.#tell(); }
    if (!j.ok) { const t = this.#twin(j); if (t) { Object.assign(j, t); return; } }
    if (Date.now() - j.at > OLD) { j.parts = j.parts.map(() => uuid()); j.done = []; if (j.thumb) { j.thumb.id = uuid(); j.thumb.done = false; } j.at = Date.now(); }
    if (j.thumb && !j.thumb.done) { await this.#rpc(j, run, 'mini_blob_put', { p_room: this.room, p_id: j.thumb.id, p_data: j.thumb.data, p_name: '縮圖' }); j.thumb.done = true; }
    // 兩段一起送：慢的網路快一倍，手機也還撐得住
    const left = j.parts.map((_, i) => i).filter((i) => !j.done.includes(i)), lane = async () => { for (let i; (i = left.shift()) != null;) { const data = 'data:text/plain;base64,' + (await readData(file.slice(i * PART, (i + 1) * PART))).split(',')[1]; await this.#rpc(j, run, 'mini_blob_put', { p_room: this.room, p_id: j.parts[i], p_data: data, p_name: j.name }); if (!j.done.includes(i)) j.done.push(i); this.#keep(); this.#tell(); } };
    await Promise.all([lane(), lane()]);
    const put = (kind, id, item) => this.#rpc(j, run, 'mini_put', { p_room: this.room, p_app: 'files', p_kind: kind, p_id: id, p_item: item, p_ver: null });
    j.filed = true; if (!j.to) { const file_ = { title: split(j.name)[0], parent: j.into }; await put('file', j.id, file_).catch((e) => { if (e.code !== 'LINK_GONE' || !j.into) throw e; return put('file', j.id, { ...file_, parent: null }); }); }   // 抽屜剛好被刪掉：放在桌上
    await put('version', j.ver, { parent: j.id, title: j.name, body: j.note || '', data: { ...j.meta, p: j.parts, ...(j.thumb ? { t: j.thumb.id } : {}), ...(j.g ? { g: j.g } : {}) } });   // g：從聊天哪一則來的
    this.jobs.splice(this.jobs.indexOf(j), 1); j.state = 'done'; this.raw.delete(j.ver); vault.del('kv', 'files:raw:' + j.ver); await this.app?.store.sync().catch(() => {}); this.last = j; this.#tell();
  }
  /** 一模一樣的已經有了，或同一個抽屜裡有同名的：先停下來問 */
  #twin(j) {
    if (!this.app?.store.loaded) return null; const box = cabinet(this.app.store), same = j.meta.f && box.files.find((f) => f.v.data.f === j.meta.f && (!j.to || f.id === j.to)); if (same) return { state: 'same', twin: same.id };
    if (j.to) return null; const n = j.name.toLowerCase(), t = box.files.find((f) => (f.up?.id || null) === (j.into || null) && f.name.toLowerCase() === n); return t ? { state: 'ask', twin: t.id } : null;
  }
}
