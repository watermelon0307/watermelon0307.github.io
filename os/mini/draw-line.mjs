// 共同畫板的線路：我畫的送出去、別人畫的拿回來。
//   存下來的一律走伺服器（RPC draw，權限每次都查）；「筆正在動」走 Supabase 的即時頻道，兩邊延遲約 0.1 秒。
//   頻道本身不查權限，所以頻道名和鑰匙都由伺服器用成員名單算出來、只給現在的成員，內容用 AES-GCM 加密；有人離開鑰匙就換。
//   連不上即時頻道（公司網路、離線一陣子）就退回 RPC：正在畫的那一筆放在 here.live，伺服器用喚醒通知對方來拿。
//   還沒送出去的筆畫放在這台裝置（vault 的 kv，鍵 draw:<我>:<這張紙>），斷線、關掉再打開都會補送；同一批重送不會畫兩次。
import { rpc, uuid, uid, pid, watch, hidden } from '../social/net.mjs';
import { vault } from '../social/media.mjs';
import { asContent } from '../social/dom.mjs';

const TOP = (() => { try { return window.top.location.origin === location.origin ? window.top : window; } catch { return window; } })();
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const size = (x) => enc.encode(JSON.stringify(x)).length;

/** 即時頻道：只有加入、送、收三件事 */
class Cast {
  constructor(on) { this.on = on; this.ref = 0; this.ok = false; this.fails = 0; }
  async set(info) { if (!info || this.t === info.t) return; this.t = info.t; this.key = await crypto.subtle.importKey('raw', Uint8Array.from(info.k.match(/../g), (x) => parseInt(x, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']); this.join(); }
  join() {
    const c = TOP.YOWEN_AUTH_CONFIG || window.YOWEN_AUTH_CONFIG; if (this.dead || !this.t || !c?.supabaseUrl || typeof WebSocket !== 'function') return;
    this.shut(); let ws; try { ws = new WebSocket(c.supabaseUrl.replace(/^http/, 'ws').replace(/\/$/, '') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(c.supabasePublishableKey) + '&vsn=1.0.0'); } catch { return; }
    const topic = 'realtime:' + this.t; this.ws = ws; this.topic = topic;
    ws.onopen = () => { ws.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false } }, ref: String(++this.ref), join_ref: '1' })); this.beat = setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) })), 25000); };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.topic !== topic) return; if (m.event === 'phx_reply') { const ok = m.payload?.status === 'ok'; if (ok !== this.ok) { this.ok = ok; this.fails = 0; this.on.state(ok); } } else if (m.event === 'broadcast') this.open(m.payload?.payload); else if (m.event === 'phx_close' || m.event === 'phx_error') ws.close(); };
    ws.onclose = () => { if (this.ws !== ws) return; clearInterval(this.beat); if (this.ok) { this.ok = false; this.on.state(false); } if (!this.dead) this.again = setTimeout(() => this.join(), Math.min(60000, 1500 * 2 ** this.fails++)); };
  }
  async open(x) { try { const iv = un64(x.v), key = this.key, m = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, un64(x.d)))); if (!this.dead) this.on.hear(asContent(m)); } catch { /* 不是這把鑰匙的，略過 */ } }
  async say(m) { if (!this.ok) return false; const iv = crypto.getRandomValues(new Uint8Array(12)), ws = this.ws, topic = this.topic, key = this.key, d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(m)))); if (ws !== this.ws || ws.readyState !== 1) return false; ws.send(JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event: 'ink', payload: { v: b64(iv), d: b64(d) } }, ref: String(++this.ref) })); return true; }
  shut() { clearTimeout(this.again); clearInterval(this.beat); const w = this.ws; this.ws = null; if (w) { w.onclose = null; try { w.close(); } catch { /* 已經關了 */ } } if (this.ok) { this.ok = false; this.on.state(false); } }
  stop() { this.dead = true; this.shut(); }
}

/** on：{ rows(rows, r) 伺服器給的 · hear(誰, 內容) 即時頻道 · here(誰在) · state() 線路或存檔狀況變了 · gone(e) 進不來了 } */
export class Line {
  constructor(canvas, sheet, on, { people }) {
    this.canvas = canvas; this.sheet = sheet; this.on = on; this.people = people; this.queue = []; this.here = new Map(); this.key = 'draw:' + uid() + ':' + canvas; this.last = 0; this.error = null;
    this.cast = new Cast({ state: (ok) => { this.on.state(); if (ok) { this.say({ t: 'hi' }); this.soon(200); } }, hear: (m) => this.#hear(m) });
  }
  get live() { return this.cast.ok; }
  /** 還沒存到伺服器的有幾個 */
  get left() { return this.queue.reduce((n, b) => n + b.ops.length, 0); }
  async open(onpart) {
    const old = await vault.get('kv', this.key); if (old?.queue?.length) { this.queue = old.queue; for (const b of this.queue) for (const o of b.ops) if (o.i) this.sheet.mine({ ...o }, pid()); }
    let r; do { r = await this.pull(); onpart?.(r.n / Math.max(1, r.top)); } while (r.n < r.top);
    this.w = watch('draw', () => this.pull(), { live: 12000, poll: 1500 }); this.#pump(); return r;
  }
  /** 拿新的；順便說「我還在」 */
  pull(here = {}) {
    if (this.busy) { this.more = true; return this.busy; }
    return (this.busy = (async () => {
      try { return this.#took(await rpc('draw', { p_canvas: this.canvas, p_since: this.sheet.n, p_here: hidden() ? null : { cast: this.cast.ok, ...here } })); }
      catch (e) { this.error = e; if (['LINK_GONE', 'LINK_NOT_FOUND', 'LINK_FORBIDDEN'].includes(e?.code)) { this.stop(); this.on.gone(e); } this.on.state(); throw e; } finally { this.busy = null; if (this.more) { this.more = false; this.soon(80); } }
    })());
  }
  soon(ms = 400) { clearTimeout(this.pt); this.pt = setTimeout(() => { if (!this.dead) this.pull().catch(() => {}); }, ms); }
  #took(r) {
    if (this.dead) return r; const was = !!this.error; this.error = null; this.may = r.ok; this.lead = r.lead; this.full = r.full; this.last = Date.now();
    if (r.rows.length) this.on.rows(r.rows, r);
    this.sheet.n = Math.max(this.sheet.n, r.n);   // 封鎖的人的那幾批伺服器不給，但順序要跟上
    const now = new Set(r.here.map((x) => x.p)); for (const p of [...this.here.keys()]) if (!now.has(p) && Date.now() - this.here.get(p) > 4000) this.here.delete(p);
    for (const x of r.here) { this.here.set(x.p, Date.now()); if (x.live && !this.cast.ok) this.on.hear(x.p, { t: 'ink', whole: true, ...x.live }); }
    this.on.here([...this.here.keys()]); this.cast.set(r.cast).catch(() => {}); if (was) this.on.state(); return r;
  }
  #hear(m) {
    const p = m?.a; if (this.dead || !p || p === pid() || !this.people().has(p)) return;
    if (m.t === 'bye') { this.here.delete(p); this.on.here([...this.here.keys()]); this.on.hear(p, m); return; }
    if (!this.here.has(p)) { this.here.set(p, Date.now()); this.on.here([...this.here.keys()]); } else this.here.set(p, Date.now());
    if (m.t === 'hi') { if (!m.back) this.say({ t: 'hi', back: 1 }); return; }
    this.on.hear(p, m); if (m.t === 'done') this.soon(1600);   // 先照他說的畫，等一下再跟伺服器對一次
  }
  say(m) { return this.here.size || m.t === 'hi' || m.t === 'bye' ? this.cast.say({ ...m, a: pid() }) : Promise.resolve(false); }
  /** 筆正在動。即時頻道一段一段送（只送新的點）；沒有頻道就把整筆放到伺服器，隔久一點 */
  moving(part, whole) {
    if (!this.here.size) return; const t = Date.now();
    if (this.cast.ok) { if (t - (this.mt || 0) < 80) return; const m = part(); if (m) { this.mt = t; this.say({ t: 'ink', ...m }); } return; }
    if (t - (this.mt || 0) < 650) return; this.mt = t; const m = whole(); if (m && size(m) < 15000) this.pull({ live: m }).catch(() => {});
  }
  /** 畫好了：先記在這台裝置，再送出 */
  send(ops) {
    const last = this.queue[this.queue.length - 1];
    if (last && !last.going && last.ops.length + ops.length <= 40 && size(last.ops) + size(ops) < 20000) last.ops.push(...ops); else this.queue.push({ id: uuid(), ops: [...ops] });
    this.say({ t: 'done', ops }); this.#keep(); clearTimeout(this.qt); this.qt = setTimeout(() => this.#pump(), 120); this.on.state();
  }
  #keep() { const q = this.queue.map((b) => ({ id: b.id, ops: b.ops })); return q.length ? vault.set('kv', this.key, { at: Date.now(), queue: q }) : vault.del('kv', this.key); }
  async #pump() {
    if (this.pumping || this.dead) return; this.pumping = true; let wait = 0;
    while (this.queue.length && !this.dead) {
      const b = this.queue[0]; b.going = true;
      try { const r = await rpc('draw', { p_canvas: this.canvas, p_since: this.sheet.n, p_batch: b.id, p_ops: b.ops, p_here: { cast: this.cast.ok } }); this.queue.shift(); await this.#keep(); this.#took(r); wait = 0; this.on.state(); }
      catch (e) {
        this.error = e; b.going = false; const lost = ['LINK_BAD', 'LINK_TOO_BIG', 'LINK_SAFETY', 'LINK_LIMIT', 'LINK_NOT_FRIEND', 'LINK_FORBIDDEN', 'LINK_GONE', 'LINK_NOT_FOUND', 'MISSING'].includes(e?.code);
        if (lost) { this.queue.shift(); await this.#keep(); this.on.lost(b.ops, e); continue; }   // 重送也不會過：拿掉，畫面跟著退回去
        this.on.state(); wait = Math.min(20000, wait ? wait * 1.8 : 1500); await new Promise((r) => { this.go = r; setTimeout(r, wait); });
      }
    }
    this.pumping = false;
  }
  /** 網路回來了：不用等下一次 */
  retry() { this.go?.(); this.soon(50); if (!this.cast.ok) { this.cast.fails = 0; this.cast.join(); } }
  /** 離開這張紙。還沒送完的留在這台裝置，下次打開補送 */
  async leave() { this.say({ t: 'bye' }); const end = Date.now() + 2500; while (this.queue.length && !this.error && Date.now() < end) await new Promise((r) => setTimeout(r, 60)); this.stop(); rpc('draw', { p_canvas: this.canvas, p_since: this.sheet.n, p_here: { bye: true } }).catch(() => {}); }
  stop() { this.dead = true; this.w?.stop(); clearTimeout(this.pt); clearTimeout(this.qt); this.go?.(); this.cast.stop(); }
}
