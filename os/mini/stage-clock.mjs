// 大家同一個進度：伺服器的時間、誰在場、把播放器追到該在的位置。一起聽、一起看共用。
//
//   const t = new Table({ room, app: 'music', store });   t.on(重畫)
//   await t.join(); await t.act('pause', { pos }); t.pos()      // 現在該播到第幾秒
//   const s = new Chase(player, () => ({ on, pos: 函式, dur }), { ended, blocked }); s.kick(); s.stop();
//
// 一定要成立的事：
// · 進度＝伺服器記的「哪一刻、在第幾秒」加上經過的時間，不是誰的播放器報出來的；手機時鐘不準也沒關係（Clock 自己量差多少）。
// · 差 0.8 秒以上才跳過去；小的差距用快慢 4% 慢慢貼上，聽不出來。
import { rpc, watch } from '../social/net.mjs';

export class Clock {
  constructor() { this.skew = 0; this.best = Infinity; this.at = 0; }
  /** 伺服器說 server（毫秒），送出、收到的時間是 t0、t1。來回最快的那一次最準 */
  feed(server, t0, t1) { const trip = t1 - t0; if (!(server > 0)) return; if (trip <= this.best * 1.15 || Date.now() - this.at > 3e5) { this.skew = server - (t0 + t1) / 2; this.best = trip; this.at = Date.now(); } }
  now() { return Date.now() + this.skew; }
}
export const clock = new Clock();
export const BEAT = 20000;

/** 第幾秒。還沒到開演時間是負的 */
export const posOf = (play, now = clock.now()) => (!play ? 0 : (+play.pos || 0) + (play.on ? (now - play.at) / 1000 : 0));

export class Table {
  constructor({ room, app, store, item = null }) { Object.assign(this, { room, app, store, id: item, here: [], subs: new Set(), v: {}, joined: false }); }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { for (const f of [...this.subs]) { try { f(); } catch (e) { console.error('[mini]', e); } } }
  get item() { return this.id ? this.store.get(this.id) : this.store.list('deck')[0] || null; }
  /** 剛按下、伺服器還沒回的時候先用自己的 */
  get play() { return this.guess || this.item?.data.play || null; }
  pos(now) { return posOf(this.play, now); }
  async call(op, p = {}) {
    const t0 = Date.now(), r = await rpc('stage', { p_room: this.room, p_app: this.app, p_item: this.id, p_op: op, p: op === 'here' ? this.v : p });
    clock.feed(r.now, t0, Date.now()); this.here = r.here || [];
    if (r.item) this.store.absorb([r.item]); return r;
  }
  /** 播放、暫停…：畫面先動，伺服器不同意就退回去 */
  async act(op, p = {}) {
    const now = clock.now(), old = this.item?.data.play, turn = (this.turn = (this.turn || 0) + 1);
    if (old && op === 'pause') this.guess = { ...old, on: false, pos: p.pos ?? posOf(old, now) };
    if (old && op === 'seek') this.guess = { ...old, pos: p.pos, at: now };
    if (old && op === 'play' && !p.t) this.guess = { ...old, on: true, at: now };
    if (this.guess) this.tell();
    try { return await this.call(op, p); } finally { if (this.turn === turn) this.guess = null; this.tell(); }
  }
  /** 還沒加入也看得到誰在場；有人進出、換歌（stage 主題）就重讀 */
  #listen() { this.net ||= watch(['stage'], async () => { await this.call('look'); this.tell(); }, { live: 60000, poll: 15000 }); }
  async open() { this.#listen(); const r = await this.call('look'); this.tell(); return r; }
  async join(v = {}) {
    this.#listen();
    this.v = v; const r = await this.call('here'); this.joined = true; this.#beat();
    this.wake ||= () => { if (!document.hidden && this.joined) this.call('here').then(() => this.tell(), () => {}); };
    document.addEventListener('visibilitychange', this.wake); this.tell(); return r;
  }
  set(v) { this.v = v; if (this.joined) return this.call('here').then(() => this.tell()); }
  #beat() { clearInterval(this.beat); this.beat = setInterval(() => this.call('here').then(() => { this.lost = 0; this.tell(); }, (e) => { this.lost = (this.lost || 0) + 1; if (['LINK_NOT_FRIEND', 'LINK_FORBIDDEN', 'LINK_GONE', 'AUTH'].includes(e.code)) this.kick?.(e); this.tell(); }), BEAT); }
  /** 只停自己這一頁，不跟伺服器說離開（同一個人在別的頁面還在場） */
  drop() { if (this.wake) document.removeEventListener('visibilitychange', this.wake); clearInterval(this.beat); this.joined = false; this.here = []; }
  leave() { if (this.wake) document.removeEventListener('visibilitychange', this.wake); clearInterval(this.beat); if (!this.joined) return Promise.resolve(); this.joined = false; this.here = []; const p = this.call('bye').catch(() => {}); this.tell(); return p; }
  close() { this.net?.stop(); this.leave(); this.subs.clear(); }
}

/** 追進度。player 見 stage-media.mjs；state() 給 { on, at: 現在該在第幾秒, dur } 或 null */
export class Chase {
  constructor(player, state, { ended, blocked } = {}) { Object.assign(this, { player, state, ended, blocked, lag: 0, drift: 0 }); this.t = setInterval(() => this.kick(), 1000); this.see = () => { if (!document.hidden) this.kick(); }; document.addEventListener('visibilitychange', this.see); }
  stop() { clearInterval(this.t); clearTimeout(this.soon); document.removeEventListener('visibilitychange', this.see); this.dead = true; }
  #later(ms) { clearTimeout(this.soon); this.soon = setTimeout(() => this.kick(), ms); }
  async kick() {
    const p = this.player, s = this.dead ? null : this.state(); if (!s || !p.ready || this.busy) return;
    if (!s.on) { if (p.playing) p.pause(); p.rate(1); if (Math.abs(p.time() - s.at) > .25) p.seek(Math.max(0, s.at)); return; }
    if (s.at < 0) { if (p.playing) p.pause(); if (p.time() > .25) p.seek(0); this.#later(Math.min(900, -s.at * 1000)); return; }
    const dur = s.dur || p.dur();
    if (dur && s.at >= dur - .05) { if (p.playing) p.pause(); this.ended?.(); return; }
    if (!p.playing) {
      if (this.held) return;   // 瀏覽器不准自己出聲：等使用者點一下
      this.busy = true; p.seek(s.at + this.lag);
      try { await p.play(); this.fresh = true; } catch (e) { if (e?.name === 'NotAllowedError') { this.held = true; this.blocked?.(true); } } finally { this.busy = false; }
      this.#later(500); return;
    }
    if (this.held) { this.held = false; this.blocked?.(false); }   // 使用者自己在官方播放器上點了播放
    if (p.waiting) return;
    const d = (this.drift = p.time() - s.at);
    if (Math.abs(d) > .8 || (this.fresh && Math.abs(d) > .35)) { if (this.jumped && Date.now() - this.jumped < 4000) this.lag = Math.max(0, Math.min(1.5, this.lag - d * .7)); this.jumped = Date.now(); this.fresh = false; p.rate(1); p.seek(s.at + this.lag); this.#later(700); return; }
    p.rate(p.fine && Math.abs(d) > .06 ? 1 - Math.max(-.04, Math.min(.04, d * .25)) : 1);
  }
  /** 使用者點了一下：可以出聲了 */
  allow() { this.held = false; this.blocked?.(false); return this.kick(); }
}
