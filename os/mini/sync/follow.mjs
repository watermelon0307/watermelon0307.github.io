// 讓一個播放器跟上大家的時間軸：差一點點就用聽不出來的快慢追，差超過兩秒才跳。
// 播放器的樣子：{ ready, playing, stalled, time, len, play(), pause(), seek(秒), rate?(倍) }
import { now } from './clock.mjs';

const HARD = 2, SOFT = .18, DONE = .04, MOST = .05;
export class Follower {
  /** read() → { playing, pos, at } 或 null；o：{ onend, onblock, hard, step } step＝只能用跳的播放器，差多少才跳 */
  constructor(player, read, o = {}) { Object.assign(this, { player, read, o, gap: 0, lag: .08, chasing: false, t: 0, live: true }); this.tick = this.tick.bind(this); this.tick(); }
  want(t = now()) { const s = this.read(); return s ? (s.playing ? s.pos + Math.max(0, t - s.at) / 1000 : s.pos) : 0; }
  plan(ms) { clearTimeout(this.t); if (this.live) this.t = setTimeout(this.tick, ms); }
  tick() {
    if (!this.live) return; const p = this.player, s = this.read(); this.plan(500);
    if (this.hold || !s || !p.ready) { this.gap = 0; return; }   // hold：只有我這邊先停著（拔掉耳機、來電），不搶著再放
    const t = now();
    if (!s.playing || s.at > t + 20) {   // 停著，或倒數還沒完：先停在要開始的那一格
      if (p.playing) p.pause(); this.#pace(1); this.gap = 0; if (!p.stalled && Math.abs(p.time - s.pos) > .12) p.seek(s.pos);
      if (s.playing) this.plan(Math.max(8, Math.min(500, s.at - t))); return;
    }
    const want = s.pos + (t - s.at) / 1000, len = p.len || 0;
    if (len && want >= len - .05) { if (!p.playing || want > len + 1.5) this.o.onend?.(); return; }
    if (!p.playing) {
      if (this.starting && performance.now() - this.starting < 4000) return; this.starting = performance.now();
      if (Math.abs(p.time - want) > .1) p.seek(want + (p.stalled ? .15 : 0));
      Promise.resolve(p.play()).then(() => { this.starting = 0; this.settle = performance.now(); this.plan(350); }, (e) => { this.starting = 0; if (e?.name === 'NotAllowedError') this.o.onblock?.(); });
      return;
    }
    if (p.stalled) { this.gap = p.time - want; return; }
    const gap = this.gap = p.time - want, far = Math.abs(gap);
    if (far > (this.o.hard || HARD) || (!p.rate && far > (this.o.step || 1))) {
      if (this.jumped && performance.now() - this.jumped < 1500) return;
      if (this.jumped && performance.now() - this.jumped < 9000 && gap < 0) this.lag = Math.min(1.2, this.lag + far * .5);   // 剛跳過還是慢：下次多跳一點
      this.jumped = performance.now(); this.#pace(1); p.seek(Math.max(0, want + this.lag)); return;
    }
    if (!p.rate) return;
    if (far > SOFT) this.chasing = true; else if (far < DONE) this.chasing = false;
    // 剛開始播的頭一秒聲音還沒穩，先不追
    this.#pace(this.chasing && !(this.settle && performance.now() - this.settle < 900 && far < .6) ? 1 - Math.max(-MOST, Math.min(MOST, gap / 7)) : 1);
  }
  /** 自己剛調過差幾秒：馬上跳到新的位置，不要慢慢追，才聽得出來調對了沒 */
  jump() { const s = this.read(); if (s?.playing && this.player.ready && now() >= s.at) { this.jumped = performance.now(); this.#pace(1); this.player.seek(Math.max(0, this.want() + this.lag)); } this.tick(); }
  #pace(x) { if (this.player.rate && this.speed !== x) { this.speed = x; this.player.rate(x); } }
  stop() { this.live = false; clearTimeout(this.t); }
}

/** <audio>、<video> */
export class MediaPlayer {
  constructor(el, tell) { this.el = el; el.preload = 'auto'; try { el.preservesPitch = el.webkitPreservesPitch = true; } catch { /* 舊瀏覽器 */ } if (tell) for (const e of ['loadedmetadata', 'canplay', 'playing', 'pause', 'waiting', 'seeked', 'ended', 'error', 'timeupdate']) el.addEventListener(e, () => tell(e));
    el.addEventListener('pause', () => { if (!this.asked && !el.ended && !el.seeking && el.getAttribute('src')) tell?.('cut'); }); }   // 不是我們叫它停的：系統停的
  get ready() { return this.el.readyState >= 1 && !this.el.error; }
  get playing() { return !this.el.paused && !this.el.ended; }
  get stalled() { return this.el.seeking || this.el.readyState < 3; }
  get time() { return this.el.currentTime; }
  get len() { const d = this.el.duration; return Number.isFinite(d) ? d : 0; }
  play() { this.asked = false; return this.el.play(); } pause() { this.asked = true; this.el.pause(); }
  seek(t) { try { this.el.currentTime = this.len ? Math.min(t, Math.max(0, this.len - .05)) : t; } catch { /* 還不能跳 */ } }
  rate(x) { try { this.el.playbackRate = x; } catch { /* 不支援 */ } }
}

/** 一小段有長度的無聲：iPhone 要在手指點下去的當下播過一次，之後才肯自己開始 */
export const silence = (() => {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); b.fill(128, 44);
  let t = ''; for (const c of b) t += String.fromCharCode(c); return 'data:audio/wav;base64,' + btoa(t);
})();
/** 在點擊當下叫：await unlock(el) → 能不能自己播 */
export async function unlock(el) { try { el.src = silence; await el.play(); return true; } catch { return false; } }
