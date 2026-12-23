// 音樂台的引擎：整頁只有一台。離開「一起聽」回到聊天，聲音還在，頂列那一條可以控制；換聊天室、關掉頁面才停。
//
//   const d = await deck(roomId);   d.on(重畫)      deckNow() 現在開著、而且加入了的那一台（沒有就 null）
//   await d.join()                 一定要在使用者點了按鈕之後叫（手機要先點一下才能出聲）
//   d.toggle() d.seek(秒) d.next() d.prev() d.start(歌)   d.solo(true) 我自己聽
//   d.mount(節點)                  YouTube 的官方播放器放哪裡；不在畫面上就不播（照它的規定）
//
// 一定要成立的事：
// · 大家的進度照伺服器（stage-clock.mjs）；「我自己聽」只動自己的，不影響別人。
// · 沒按「加入」之前不出聲、不算在場。換帳號、解除好友、關掉頁面就停。
import { MiniStore } from './store.mjs';
import { Table, Chase, clock, posOf } from './stage-clock.mjs';
import { FilePlayer, YtPlayer, WHY } from './stage-media.mjs';
import { originalURL, order, heard } from './music-songs.mjs';
import { fileURL, fileBlob } from './files-store.mjs';
import { pid } from '../social/net.mjs';

let live = null, opening = null, sound = null;
// 同一台裝置開了兩個頁面（聊天、主畫面小組件打開的那一頁）：後按加入的出聲，前一個停
const line = 'BroadcastChannel' in window ? new BroadcastChannel('warmth-listening') : null, ME = Math.random();
if (line) line.onmessage = (e) => { if (e.data !== ME && live?.joined) live.yield(); };
const say = () => document.dispatchEvent(new CustomEvent('warmth:listening'));
export const deckNow = () => (live?.joined ? live : null);
export async function deck(room) {
  if (live?.room === room && !live.dead) return live;
  if (opening?.room === room) return opening.p;
  const p = (async () => { const d = new Deck(room); await d.store.open(); d.table.open().catch(() => {}); if (live && !live.joined) live.close(); live = d; return d; })(); opening = { room, p };
  try { return await p; } finally { opening = null; }
}

class Deck {
  constructor(room) {
    this.room = room; this.subs = new Set(); this.store = new MiniStore(room, 'music'); this.table = new Table({ room, app: 'music', store: this.store }); this.load = null; this.err = null; this.held = false; this.own = null; this.vol = 1;
    this.offs = [this.store.on(() => this.#sync()), this.table.on(() => this.#sync())]; this.table.kick = () => this.leave();
    const bye = () => this.close(); addEventListener('pagehide', bye, { once: true }); this.offs.push(() => removeEventListener('pagehide', bye));
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  #tell() { for (const f of [...this.subs]) { try { f(); } catch (e) { console.error('[mini]', e); } } }
  get joined() { return this.table.joined; }
  get desk() { return this.table.item?.data || {}; }
  get tracks() { return this.store.list('track'); }
  get play() { return this.own || this.table.play; }
  get track() { return this.store.get(this.play?.t); }
  get playing() { return !!this.play?.on; }
  get here() { return this.table.here; }
  get queue() { return order(this.tracks, this.play?.t, this.desk.order); }
  get heard() { return heard(this.tracks, this.play?.t); }
  /** 我能不能控制（真的能不能由伺服器判斷） */
  may(room) { return !!this.own || this.desk.who !== 'host' || this.desk.host === pid() || !!room && !room.direct && room.lead; }
  dur() { return this.track?.data.dur || this.player?.dur() || 0; }
  pos() { const d = this.dur(), p = Math.max(0, posOf(this.play)); return d ? Math.min(d, p) : p; }

  async join() {
    sound ||= new Audio(); sound.preload = 'auto'; sound.setAttribute('playsinline', '');
    // iPhone：這個元素要在使用者點的當下播過一次，之後程式才能自己播
    if (!sound.src) { sound.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; sound.play().catch(() => {}); }
    if (live && live !== this) await live.leave(); live = this;
    line?.postMessage(ME); await this.table.join({}); say(); this.#sync(); this.chase?.allow();
  }
  yield() { this.#unload(); this.own = null; this.table.drop(); say(); this.#tell(); }
  async leave() { this.#unload(); this.own = null; await this.table.leave(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none'; say(); this.#tell(); }
  close() { if (this.dead) return; this.dead = true; this.#unload(); this.table.close(); this.store.close(); this.offs.forEach((f) => f()); this.subs.clear(); if (live === this) live = null; say(); }
  /** 畫面關掉了：還在聽就留著，沒有加入就收掉 */
  release() { if (!this.joined) this.close(); }

  // ---------- 載入現在這一首 ----------
  #unload() { this.chase?.stop(); this.chase = null; this.player?.drop(); this.player = null; this.key = null; this.load = null; this.waitYt = false; }
  #sync() {
    const t = this.play?.t; if (t && !this.store.get(t) && this.lost !== t) { this.lost = t; this.store.sync().catch(() => {}); }   // 換到我還沒拿到的歌（例如另一台裝置剛點的）
    const x = this.joined ? this.track : null, key = x ? x.data.src + ':' + x.data.ref : null;
    if (key !== this.key) { this.#unload(); this.key = key; this.err = null; if (x) this.#fetch(x, key); }
    this.chase?.kick(); this.#lock(); this.#tell(); const s = [this.play?.t, this.playing, this.here.length, this.joined].join(); if (s !== this.said) { this.said = s; say(); }
  }
  async #fetch(x, key) {
    if (x.data.src === 'yt') { this.waitYt = true; if (this.box) this.#tube(x); return; }
    this.load = 0;
    try {
      const url = x.data.src === 'orig' ? await originalURL(x.data.ref) : await fileURL(x.data.ref, (p) => { if (this.key === key) { this.load = p; this.#tell(); } });
      if (this.key !== key || this.dead) return;
      this.load = null; this.player = new FilePlayer(sound, (t) => this.#hear(t, x)); this.player.load(url); this.#follow(); this.#tell();
    } catch (e) { if (this.key !== key) return; this.load = null; this.err = e.code === 'LINK_NOT_FOUND' ? '檔案已經不在了' : '沒有載到這首歌'; this.#tell(); }
  }
  #tube(x) { this.waitYt = false; this.player = new YtPlayer(x.data.ref, (t, a, b) => this.#hear(t, x, a, b), Math.max(0, posOf(this.play))); this.box.replaceChildren(this.player.el); this.#follow(); }
  /** 官方播放器的位置；離開畫面傳 null */
  mount(box) {
    if (this.box === box) return; this.box = box; const x = this.joined ? this.track : null; if (x?.data.src !== 'yt') return;
    if (this.player) { this.chase?.stop(); this.chase = null; this.player.drop(); this.player = null; }
    if (box) this.#tube(x); else this.waitYt = true; this.#tell();
  }
  #follow() { this.chase = new Chase(this.player, () => (this.play ? { on: this.play.on, at: posOf(this.play), dur: this.track?.data.dur } : null), { ended: () => this.#over(), blocked: (b) => { this.held = b; this.#tell(); } }); }
  #hear(t, x, a, b) {
    if (t === 'ready') { const d = this.player.dur(); if (d > 1 && Math.abs((x.data.dur || 0) - d) > 1) this.store.save(x.id, { data: { dur: Math.round(d * 10) / 10 } }).catch(() => {}); this.chase?.kick(); }
    if (t === 'end') this.#over();
    if (t === 'error') { this.err = x.data.src === 'yt' ? WHY[a] || WHY.broken : '這台裝置播不了這個檔案'; }
    // 在 YouTube 自己的播放器上按的，也算大家一起；沒有權限就拉回來
    if (t === 'user') { if (a === 'pause' && this.playing) this.#do(() => this.pause(b)); else if (a === 'play' && !this.playing) this.#do(() => this.resume(b)); else if (a === 'seek') this.#do(() => this.seek(b)); }
    if (t !== 'pause') this.#tell();
  }
  #do(fn) { fn().catch((e) => { this.onfail?.(e); this.chase?.kick(); }); }
  #over() {
    if (!this.playing || this.turning || !this.joined) return; const n = this.play.n; this.turning = true;
    const p = this.own ? this.#ownNext(1) : this.table.act('next', { n }); Promise.resolve(p).catch(() => {}).finally(() => setTimeout(() => { this.turning = false; this.chase?.kick(); }, 600));
  }

  // ---------- 控制 ----------
  async toggle() { return this.playing ? this.pause() : this.resume(); }
  async pause(at) { const pos = at ?? (this.player?.ready ? this.player.time() : this.pos()); if (this.own) { this.own = { ...this.own, on: false, pos }; this.#sync(); return; } await this.table.act('pause', { pos }); }
  async resume(at) { this.chase?.allow(); if (this.own) { const d = this.dur(), p = at ?? this.own.pos; this.own = { ...this.own, on: true, pos: d && p > d - 1 ? 0 : p, at: clock.now() }; this.#sync(); return; } await this.table.act('play', at == null ? {} : { pos: at }); }
  async seek(pos) { if (this.own) { this.own = { ...this.own, pos, at: clock.now() }; this.#sync(); this.chase?.kick(); return; } await this.table.act('seek', { pos }); }
  async next() { if (this.own) return this.#ownNext(1); await this.table.act('next', { n: this.play?.n ?? 0 }); }
  async prev() { if (this.pos() > 5) return this.seek(0); if (this.own) return this.#ownNext(-1); await this.table.act('prev', { n: this.play?.n ?? 0 }); }
  async start(x) { this.chase?.allow(); if (this.own) { this.own = { ...this.own, t: x.id, pos: 0, on: true, at: clock.now() }; this.#sync(); return; } await this.table.act('play', { t: x.id }); }
  #ownNext(way) { const all = this.tracks; if (!all.length) return; const i = all.findIndex((x) => x.id === this.own.t), x = all[(i + way + all.length) % all.length]; this.own = { ...this.own, t: x.id, pos: 0, on: true, at: clock.now() }; this.#sync(); }
  async solo(on) { this.own = on ? { ...(this.table.play || { pos: 0, on: false }), at: clock.now(), pos: this.pos() } : null; this.#sync(); await this.table.set(on ? { solo: true } : {}); }
  set(p) { return this.table.act('set', p); }
  /** 下一首先拿好，換歌不用等 */
  ahead() { const x = this.queue[0]; if (x?.data.src === 'file' && this.joined) fileBlob(x.data.ref).catch(() => {}); }

  // ---------- 鎖定畫面上的控制 ----------
  #lock() {
    const m = navigator.mediaSession, x = this.track; if (!m || !this.joined || !x) return;
    if (this.locked !== x.id) { this.locked = x.id; try { m.metadata = new MediaMetadata({ title: x.title, artist: x.data.by || '', album: '一起聽' }); for (const [k, f] of [['play', () => this.resume()], ['pause', () => this.pause()], ['nexttrack', () => this.next()], ['previoustrack', () => this.prev()]]) m.setActionHandler(k, () => this.#do(f)); } catch { /* 舊的瀏覽器 */ } }
    m.playbackState = this.playing ? 'playing' : 'paused';
  }
}
