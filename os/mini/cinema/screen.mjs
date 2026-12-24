// 銀幕：把一部片子放出來的東西。能跟著時間軸走的（檔案、影片網址、YouTube）給 sync/follow.mjs 用；
// B 站與抖音的嵌入播放器不給人遙控，只負責放在那裡，進度靠同一個時鐘對。
import { h } from '../../social/kit.mjs';
import { MediaPlayer, unlock } from '../sync/follow.mjs';
import { chatClip, embed, link, site, steer } from './film.mjs';

/** YouTube 嵌入播放器：用它公開的 postMessage 介面。時間大約每 0.25–0.5 秒來一次，中間自己補 */
class Tube {
  constructor(frame, tell) {
    Object.assign(this, { frame, tell, up: false, state: -1, t: 0, at: 0, len: 0, mine: 0, n: 0 });
    this.hear = (e) => { if (e.source !== frame.contentWindow || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return; let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (d) this.#got(d); };
    window.addEventListener('message', this.hear); frame.addEventListener('load', () => this.#hello()); this.#hello();
  }
  #hello() { clearInterval(this.timer); this.n = 0; const go = () => { if (this.up || ++this.n > 40) { clearInterval(this.timer); if (!this.up) this.tell('dead'); return; } this.#post({ event: 'listening', id: 'wt', channel: 'widget' }); }; this.timer = setInterval(go, 400); go(); }   // lint-ok：等播放器回應，最多十六秒
  #post(x) { try { this.frame.contentWindow.postMessage(JSON.stringify(x), '*'); } catch { /* 還沒載好 */ } }
  cmd(func, args = []) { this.#post({ event: 'command', func, args }); }
  #got(d) {
    const i = d.info; if (!this.up) { this.up = true; for (const e of ['onStateChange', 'onError']) this.cmd('addEventListener', [e]); this.tell('loadedmetadata'); }
    if ((d.event === 'infoDelivery' || d.event === 'initialDelivery') && i) {
      if (Number.isFinite(i.duration) && i.duration > 0 && i.duration !== this.len) { this.len = i.duration; this.tell('len'); }
      if (typeof i.playerState === 'number') this.#to(i.playerState);
      if (Number.isFinite(i.currentTime)) { const was = this.time, gap = i.currentTime - was; this.t = i.currentTime; this.at = performance.now(); if (Math.abs(gap) > 3 && this.at - this.mine > 2500 && this.state !== 3) this.tell('jump'); }
      if (typeof i.muted === 'boolean') this.quiet = i.muted;
    } else if (d.event === 'onStateChange' && typeof i === 'number') this.#to(i); else if (d.event === 'onError') this.tell('error', i);
  }
  #to(s) { if (s === this.state) return; const was = this.state; if (was === 1) { this.t = this.time; this.at = performance.now(); } this.state = s; this.at = performance.now(); const own = performance.now() - this.mine < 1800; if (s === 1) this.tell('playing', own); else if (s === 2 && was !== -1) this.tell('pause', own); else if (s === 0) this.tell('ended'); else if (s === 3) this.tell('waiting'); }
  get ready() { return this.up; }
  get playing() { return this.state === 1 || this.state === 3; }
  get stalled() { return this.state === 3 || this.state === -1; }
  get time() { return this.state === 1 ? this.t + Math.min(2, (performance.now() - this.at) / 1000) : this.t; }
  play() { this.mine = performance.now(); this.cmd('playVideo'); return new Promise((ok, no) => { const t0 = performance.now(), see = () => (this.playing ? ok() : performance.now() - t0 > 1600 ? no(Object.assign(new Error('要先點一下影片'), { name: 'NotAllowedError' })) : setTimeout(see, 120)); see(); }); }
  pause() { this.mine = performance.now(); this.cmd('pauseVideo'); }
  seek(s) { this.mine = performance.now(); this.t = s; this.at = performance.now(); this.cmd('seekTo', [s, true]); }
  mute(on) { this.cmd(on ? 'mute' : 'unMute'); }
  volume(x) { this.cmd('setVolume', [Math.round(x * 100)]); }
  stop() { clearInterval(this.timer); window.removeEventListener('message', this.hear); }
}

const canvas = () => h('video', { playsinline: true, 'webkit-playsinline': true, preload: 'auto', 'x-webkit-airplay': 'allow', 'aria-label': '正在放的影片' });
let primed = null;
/** 在按下「進場」的當下、任何 await 之前叫：先準備一塊解鎖過的 <video>，下一塊銀幕直接拿去用。iPhone 只認那一刻 */
export function prime() { const v = canvas(); primed = { v, wait: unlock(v), t: Date.now() }; }

/** 一塊銀幕。tell(事件, 值)：loadedmetadata、len、playing、pause、cut、jump、ended、error、dead、waiting */
export class Screen {
  constructor(tell) {
    this.tell = tell; this.el = h('div.cinema-h-pic', { keep: true }); this.src = null; this.player = null; this.ratio = 16 / 9;
    if (primed && Date.now() - primed.t < 20000) { this.video = primed.v; this.opening = primed.wait.then(() => { this.opening = null; }); } primed = null;
  }
  get steer() { return steer(this.src); }
  /** 片子換了才重做；file：我手上的那個檔案 */
  set(src, file = null) {
    const key = src ? JSON.stringify(src) : ''; if (key === this.key && file === this.file) return; this.clear(); this.key = key; this.src = src; this.file = file; if (!src) return;
    if (src.t === 'yt') {
      const f = h('iframe', { src: embed(src), title: 'YouTube 播放器', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }); this.el.replaceChildren(f); this.player = new Tube(f, this.tell); this.ratio = 16 / 9;
    } else if (src.t === 'bili' || src.t === 'dy') { this.ratio = src.t === 'dy' ? 9 / 16 : 16 / 9; this.again(src.s || 0); }
    else if (src.t === 'url' || src.t === 'chat' || (src.t === 'file' && file)) {
      const v = (this.video ||= canvas()); this.el.replaceChildren(v); if (!this.player2) this.player2 = new MediaPlayer(v, (e) => this.#heard(e)); this.player = this.player2; this.ratio = src.r || this.ratio;
      if (this.opening) this.opening.then(() => this.#open()); else this.#open();
    } else this.el.replaceChildren();
  }
  #open() {
    const v = this.video, s = this.src; if (!v || !s) return; const put = (b) => { if (this.url) URL.revokeObjectURL(this.url); this.url = b ? URL.createObjectURL(b) : ''; v.src = this.url || s.u; v.load(); };
    if (s.t === 'chat') chatClip(s).then((b) => { if (this.src === s) put(b); }, () => { if (this.src === s) this.tell('error'); }); else put(s.t === 'file' ? this.file : null);
  }
  #heard(e) {
    const v = this.video; if (!v || v.src.startsWith('data:')) return;
    if (e === 'loadedmetadata') { if (v.videoWidth && v.videoHeight) this.ratio = v.videoWidth / v.videoHeight; this.tell('len'); }
    if (e === 'error' && !v.getAttribute('src')) return; if (e !== 'timeupdate') this.tell(e);
  }
  /** B 站、抖音：重新載入到某一秒（抖音不能指定，只能從頭） */
  again(at, go = false) {
    const s = this.src; this.el.replaceChildren(h('iframe', { src: embed(s, at, go), title: site(s) + '播放器', scrolling: 'no', referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation allow-orientation-lock allow-storage-access-by-user-activation', allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media', allowfullscreen: true })); }
  /** 手指點下去的當下叫：iPhone 只認這一刻，之後才肯自己開始播 */
  touch() {
    const s = this.src; if (!s || !['url', 'file', 'chat'].includes(s.t) || this.opening) return; const v = (this.video ||= canvas());
    if (v.src && !v.src.startsWith('data:')) { const p = this.player; if (!p || !v.paused) return; p.play().then(() => { if (this.hold?.()) p.pause(); }, () => {}); return; }
    if (!v.src) this.opening = unlock(v).then(() => { this.opening = null; });
  }
  get len() { return this.player?.len || 0; }
  volume(x) { if (this.src?.t === 'yt') this.player?.volume(x); else if (this.video) this.video.volume = x; }
  mute(on) { if (this.src?.t === 'yt') this.player?.mute(on); else if (this.video) this.video.muted = on; }
  clear() { if (this.player instanceof Tube) this.player.stop(); this.player = null; if (this.video && !this.opening) { this.player2?.pause(); this.video.removeAttribute('src'); this.video.load(); } if (this.url) { URL.revokeObjectURL(this.url); this.url = ''; } this.el.replaceChildren(); this.src = null; this.key = null; }
  close() { this.opening = null; this.clear(); this.video = null; }
}
export const openLink = (s) => link(s);
