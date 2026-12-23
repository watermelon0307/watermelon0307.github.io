// 播放器：同一套用法包住「檔案」和「YouTube 官方嵌入」，再加上認網址。
//   player.ready / playing / waiting / time() / dur() / seek(秒) / play() / pause() / rate(倍) / fine（能不能微調快慢） / drop()
//   player.say(類別)  回報 ready play pause end error wait user（使用者在官方播放器裡自己按了暫停、播放、跳轉）
// 一定要成立的事：YouTube 一定用官方播放器、看得到、不蓋住、不改它的按鈕；bilibili 的嵌入拿不到進度，也控制不了，只能大家倒數一起按。
import { h } from '../social/kit.mjs';

// ---------- 檔案（audio、video） ----------
export class FilePlayer {
  constructor(el, say) {
    this.el = el; this.say = say || (() => {}); this.fine = true; this.playing = false; this.waiting = false; this.ready = false;
    const on = (t, f) => { el.addEventListener(t, f); this.offs.push(() => el.removeEventListener(t, f)); }; this.offs = [];
    on('loadedmetadata', () => { this.ready = true; this.say('ready'); }); on('playing', () => { this.waiting = false; this.playing = true; this.say('play'); }); on('play', () => { this.playing = true; });
    on('pause', () => { this.playing = false; this.say('pause'); }); on('waiting', () => { this.waiting = true; this.say('wait'); }); on('seeked', () => { if (el.readyState > 2) this.waiting = false; });
    on('ended', () => { this.playing = false; this.say('end'); }); on('error', () => { if (el.src && el.getAttribute('src')) this.say('error'); });
  }
  load(url) { this.ready = false; this.playing = false; this.waiting = false; this.el.src = url; this.el.load(); }
  time() { return this.el.currentTime || 0; }
  dur() { return Number.isFinite(this.el.duration) ? this.el.duration : 0; }
  seek(t) { try { this.el.currentTime = Math.max(0, Math.min(t, (this.dur() || t + 1) - .02)); } catch { /* 還不能跳 */ } }
  play() { return this.el.play(); }
  pause() { this.el.pause(); }
  rate(r) { if (Math.abs(this.el.playbackRate - r) > .004) this.el.playbackRate = r; }
  drop() { this.offs.splice(0).forEach((f) => f()); this.el.pause(); }
}

// ---------- YouTube：官方播放器，用它公開的訊息介面控制 ----------
const YT = 'https://www.youtube-nocookie.com';
export class YtPlayer {
  constructor(id, say, start = 0) {
    this.say = say || (() => {}); this.fine = false; this.ready = false; this.playing = false; this.waiting = false; this.t = start; this.at = 0; this.d = 0; this.told = 0; this.st = -1; this.want = 2;
    this.el = h('iframe', { src: YT + '/embed/' + encodeURIComponent(id) + '?enablejsapi=1&playsinline=1&rel=0' + (start > 1 ? '&start=' + Math.floor(start) : '') + '&origin=' + encodeURIComponent(location.origin), title: 'YouTube 播放器', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' });
    this.hear = (e) => { if (e.source !== this.el.contentWindow || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return; let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } this.#take(d || {}); };
    window.addEventListener('message', this.hear);
    const hello = () => this.#post({ event: 'listening', id: 'warmth', channel: 'widget' }); this.el.addEventListener('load', hello);
    let n = 0; this.knock = setInterval(() => { if (this.ready || ++n > 60) { clearInterval(this.knock); if (!this.ready) this.say('error', 'slow'); return; } hello(); }, 400);
  }
  #post(o) { try { this.el.contentWindow?.postMessage(JSON.stringify(o), YT); } catch { /* 還沒載入 */ } }
  #cmd(func, args = []) { this.told = Date.now(); this.#post({ event: 'command', func, args, id: 'warmth', channel: 'widget' }); }
  #take(d) {
    const i = d.info;
    if (d.event === 'onReady' || d.event === 'initialDelivery') { if (!this.ready) { this.ready = true; this.say('ready'); } }
    if (i && typeof i === 'object') {
      if (typeof i.duration === 'number' && i.duration > 0) this.d = i.duration;
      if (i.videoData?.title) this.title = String(i.videoData.title).slice(0, 80);
      if (typeof i.currentTime === 'number') { const was = this.time(), quiet = Date.now() - this.told > 1800; this.t = i.currentTime; this.at = Date.now(); if (quiet && this.playing && this.st === 1 && Math.abs(this.t - was) > 2.5) this.say('user', 'seek', this.t); }
      if (typeof i.playerState === 'number') this.#state(i.playerState);
    }
    if (d.event === 'onStateChange' && typeof i === 'number') this.#state(i);
    if (d.event === 'onError') this.say('error', [101, 150].includes(+i) ? 'embed' : +i === 100 ? 'gone' : 'broken');
  }
  // 播放器現在的樣子跟我們最後叫它做的不一樣，而且過半秒還是這樣＝使用者自己在播放器上按的（跳轉時也會閃一下暫停，那不算）
  #state(s) {
    if (s === this.st) return; const was = this.playing; if (was) { this.t = this.time(); this.at = Date.now(); } this.st = s; clearTimeout(this.sure);
    this.waiting = s === 3;
    if (s === 1) { this.playing = true; this.at = Date.now(); this.held?.(); this.say('play'); if (this.want === 2) this.sure = setTimeout(() => { if (this.st === 1 && this.want === 2) { this.want = 1; this.say('user', 'play', this.time()); } }, 600); }
    if (s === 2) { if (this.want !== 1) { this.playing = false; this.say('pause'); return; } this.waiting = true; const at = this.t; this.sure = setTimeout(() => { if (this.st !== 2 || this.want !== 1) return; this.want = 2; this.waiting = this.playing = false; this.t = at; this.say('user', 'pause', at); }, 600); }
    if (s === 0) { this.playing = false; this.say('end'); }
  }
  time() { return this.t + (this.playing && !this.waiting ? Math.min(1.2, (Date.now() - this.at) / 1000) : 0); }
  dur() { return this.d; }
  seek(t) { this.#cmd('seekTo', [Math.max(0, t), true]); this.t = Math.max(0, t); this.at = Date.now(); }
  /** 播放器不會說「不准自動播放」，等兩秒沒動就當作要使用者自己點 */
  play() { this.want = 1; this.#cmd('playVideo'); return new Promise((ok, no) => { const t = setTimeout(() => { this.held = null; no(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); }, 2600); this.held = () => { clearTimeout(t); this.held = null; ok(); }; if (this.playing) this.held(); }); }
  pause() { this.want = 2; this.#cmd('pauseVideo'); this.playing = this.waiting = false; }
  rate() { /* 只有固定幾段倍速，不微調 */ }
  drop() { clearInterval(this.knock); clearTimeout(this.sure); window.removeEventListener('message', this.hear); this.el.remove(); }
}
export const WHY = { embed: '這部影片不開放在別的網站播放', gone: '影片不存在，或沒有公開', slow: 'YouTube 沒有回應，請確認網路', broken: 'YouTube 播放器出錯了' };

/** bilibili 官方播放器。sandbox：不讓它把整頁換成 App 下載頁 */
export const biliFrame = (ref, part = 1) => h('iframe', { src: 'https://player.bilibili.com/player.html?isOutside=true&' + (/^BV/.test(ref) ? 'bvid=' + ref : 'aid=' + ref.slice(2)) + '&p=' + part + '&autoplay=0&high_quality=1', title: 'bilibili 播放器', scrolling: 'no', referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation allow-orientation-lock', allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media', allowfullscreen: true });

// ---------- 認網址 ----------
/** → { src:'yt'|'bili', ref, p } 或 null；{ bad:'…' } 是看得懂但放不進來的 */
export function readLink(text, { bili = true } = {}) {
  const raw = String(text || '').replace(/[\u200b\u200e\u200f\ufeff]/g, '').trim(); if (!raw) return null;
  const y = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i.exec(raw); if (y) return { src: 'yt', ref: y[1] };
  const b = /bilibili\.com\/(?:video\/)?[^\s]*?(BV[0-9A-Za-z]{10}|av\d{1,14})(?![0-9A-Za-z])/i.exec(raw) || /^(BV[0-9A-Za-z]{10}|av\d{1,14})$/i.exec(raw);
  if (b) { if (!bili) return { bad: 'bilibili 不能同步，請到「一起看」播放' }; const id = /^bv/i.test(b[1]) ? 'BV' + b[1].slice(2) : 'av' + b[1].slice(2); return { src: 'bili', ref: id, p: Math.min(999, +(/[?&]p=(\d{1,3})/.exec(raw)?.[1] || 1)) }; }
  if (/b23\.tv|bili2233/i.test(raw)) return { bad: '短網址認不出來，請貼 bilibili.com 的完整網址' };
  return { bad: bili ? '只能放 YouTube 或 bilibili 的影片網址' : '只能放 YouTube 的影片網址' };
}
/** 片名。查不到就空著讓使用者自己填 */
export async function ytTitle(id) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 4000);
  try { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { signal: c.signal }); if (!r.ok) return null; const d = await r.json(); return { title: String(d.title || '').slice(0, 100), by: String(d.author_name || '').slice(0, 60) }; } catch { return null; } finally { clearTimeout(t); }
}
/** 檔案有多長（讀不出來＝這台裝置播不了） */
export function measure(file, kind = 'audio') {
  return new Promise((ok) => { const u = URL.createObjectURL(file), el = document.createElement(kind); let seek = false; const end = (d) => { clearTimeout(t); el.removeAttribute('src'); URL.revokeObjectURL(u); ok(d); }, t = setTimeout(() => end(0), 8000);
    el.preload = 'metadata'; el.muted = true; el.onloadedmetadata = () => { if (Number.isFinite(el.duration)) end(el.duration); else { seek = true; el.currentTime = 1e7; } }; el.ondurationchange = () => { if (seek && Number.isFinite(el.duration)) end(el.duration); }; el.onerror = () => end(0); el.src = u; });
}
export const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60), hh = Math.floor(m / 60); return (hh ? hh + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
