// 正在一起聽：這一頁只有一個聲音。關掉小程式、換到別的聊天室、收到背景都還在放，直到自己按「離開」。
// 時間軸在伺服器（sync/play.mjs），這裡只負責把聲音放出來、跟上大家、換歌、接上系統的播放控制。
import { uid, uuid } from '../../social/net.mjs';
import { MiniStore } from '../store.mjs';
import { Play } from '../sync/play.mjs';
import { Follower, MediaPlayer, unlock } from '../sync/follow.mjs';
import { urlOf } from './source.mjs';

const me = uuid(), bus = 'BroadcastChannel' in window ? new BroadcastChannel('warmth.listen') : null;
const post = (t, x) => { try { bus?.postMessage({ t, from: me, u: uid(), ...x }); } catch { /* 頁面正在關 */ } };
const shell = () => { try { const M = window.top.WarmthOS?.music; return M?.carry ? M : null; } catch { return null; } };
/** 最外面那個視窗的網址：靈動島點了要回到同一個畫面，網址要一模一樣，聲音才不會斷 */
const home = () => { try { let w = window; while (w.parent !== w && w.parent !== window.top) w = w.parent; return w.frameElement?.src || ''; } catch { return ''; } };

class Listen {
  constructor() { Object.assign(this, { play: null, front: null, own: null, track: null, state: 'idle', why: '', part: 0, muted: false, other: null, subs: new Set(), seq: 0, tries: 0 }); }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { for (const f of [...this.subs]) { try { f(); } catch (e) { console.error('[listen]', e); } } this.#show(); }
  get room() { return this.play?.joined ? this.play.room.id : null; }
  /** 這個聊天室我有沒有在聽（在別的分頁聽也算） */
  inside(room) { return this.room === room ? 'here' : this.other?.room === room ? 'other' : ''; }
  get song() { return this.play && this.track ? this.play.store.get(this.track) : null; }
  get sounding() { return !!this.play?.joined && !!this.au && !this.au.paused && this.state === 'ok'; }

  // ---------- 小程式打開、關掉 ----------
  /** 打開小程式：同一個聊天室正在聽就接回同一份，不然準備一份新的（還沒加入） */
  adopt(app, deck) {
    post('ask');
    if (this.play?.joined && this.play.room.id === app.room.id) { this.front = this.play; this.own?.close(); this.own = null; this.play.room = app.room; this.play.attach(app.store); this.tell(); return this.play; }
    const p = (this.front = new Play(app.store, app.room, deck.id)); p.last = deck; return p;
  }
  /** 關掉小程式：還在聽的話，自己開一份資料繼續跟 */
  async release(play) {
    if (this.front === play) this.front = null;
    if (this.play !== play || !play.joined) { play.close(); if (this.play === play) this.play = null; return; }
    const s = (this.own = new MiniStore(play.room.id, 'music')); play.attach(s);
    try { await s.open(); } catch { /* 斷線：watch 會再試 */ } if (this.own === s) this.#turned();
  }

  // ---------- 加入、離開 ----------
  /** 一定要在手指點下去的當下、任何 await 之前叫：iPhone 只認這一刻 */
  touch() {
    if (!this.au) { this.au = new Audio(); this.player = new MediaPlayer(this.au, (e) => this.#heard(e)); this.au.setAttribute('playsinline', ''); }
    try { window.top.__ywAudio?.audioEl?.pause(); } catch { /* 不在外殼裡 */ }
    if (this.blocked) { this.blocked = false; if (this.state === 'tap') { this.state = 'ok'; this.play?.say({}); } if (this.follow) this.follow.hold = false; }
    if (this.au.src && !this.au.src.startsWith('data:')) return this.play?.data.playing ? this.player.play().then(() => true, () => false) : Promise.resolve(true);
    return (this.opening = unlock(this.au).then((ok) => { this.opening = null; return ok; }));
  }
  async join(play) {
    if (this.play && this.play !== play && this.play.joined) await this.leave().catch(() => {});
    post('take', { room: play.room.id }); this.other = null; this.play = play; play.lost = () => this.#stop();
    await play.join({}); if (this.opening) await this.opening;
    this.unplay?.(); this.unplay = play.on(() => { this.#turned(); this.tell(); });
    this.follow?.stop(); this.follow = new Follower(this.player, () => this.#read(), { onend: () => this.#ended(), onblock: () => { this.blocked = true; this.state = 'tap'; this.play?.say({ s: 'tap' }); this.tell(); } });
    this.#beat(); this.#turned(true); this.tell();
  }
  async leave() {
    const p = this.play; this.#stop(); post('gone'); if (!p) return;
    await p.leave(true); if (this.front !== p) { p.close(); this.own?.close(); this.own = null; if (this.play === p) this.play = null; }
  }
  /** 在別的分頁聽的：叫它停 */
  stopOther() { post('stop'); this.other = null; this.tell(); }
  #stop() {
    this.follow?.stop(); this.follow = null; this.unplay?.(); this.unplay = null; clearTimeout(this.beatT); this.seq++; this.track = null; this.state = 'idle'; this.why = ''; this.blocked = false;
    if (this.au) { this.player.pause(); this.au.removeAttribute('src'); this.au.load(); }
    const M = shell(); if (this.carried) { this.carried = false; try { M?.takeBack(); } catch { /* 略過 */ } }
    const ms = navigator.mediaSession; if (ms && this.shown) { this.shown = ''; try { ms.metadata = null; ms.playbackState = 'none'; } catch { /* 略過 */ } } this.tell();
  }

  // ---------- 換歌 ----------
  #read() { const d = this.play?.data; return !d || d.track !== this.track || this.loaded !== this.track ? null : { playing: !!d.playing, pos: +d.pos || 0, at: +d.at || 0 }; }
  #turned(force = false) {
    const p = this.play; if (!p?.joined) return; const id = p.data.track || null;
    if (id !== this.track || force) this.#load(id); else if (this.state === 'hid' && p.store.get(id)) this.#load(id);
  }
  async #load(id, fresh = false) {
    const my = ++this.seq, p = this.play; if (id !== this.track) this.tries = 0; this.track = id; this.loaded = null; this.why = ''; this.part = 0; this.endAt = 0; clearTimeout(this.again);
    if (!fresh) this.player.pause();
    if (!id) { this.state = 'idle'; p.say({}); this.tell(); return; }
    this.state = 'load'; this.tell(); let t = p.store.get(id);
    if (!t) { try { await p.store.sync(); } catch { /* 下面再看 */ } if (my !== this.seq) return; t = p.store.get(id); }
    if (!t) { this.state = 'hid'; this.why = '這首是你封鎖的人放的，下一首會自己接上。'; p.say({ s: 'x' }); this.tell(); return; }
    p.say({ s: 'load' });
    try {
      const url = await urlOf(t, { fresh, onpart: (x) => { if (my === this.seq) { this.part = x; this.tell(); } } }); if (my !== this.seq) return;
      this.au.src = url; this.au.muted = this.muted; this.loaded = id; this.au.load(); this.follow?.tick();
    } catch (e) { if (my === this.seq) this.#bad(e); }
  }
  #bad(e) {
    this.why = e?.message || '這首放不出來'; this.state = e?.code === 'NET' ? 'net' : 'x'; this.play?.say({ s: 'x' }); this.tell();
    if (this.state === 'net' && this.tries < 8) { const n = ++this.tries; this.again = setTimeout(() => { if (this.track) this.#load(this.track, true); }, Math.min(30000, 2500 * n)); }
  }
  retry() { this.tries = 0; if (this.track) return this.#load(this.track, true); }
  #heard(e) {
    const a = this.au; if (!this.loaded || a.src.startsWith('data:')) return;
    if (e === 'error') { if (this.tries < 2 && a.src) { this.tries++; this.#load(this.track, true); } else this.#bad({ message: '這首的檔案放不出來' }); return; }
    if (e === 'cut') { if (this.play.data.playing && this.state === 'ok') this.hush(); return; }
    if (e === 'loadedmetadata') { const d = a.duration, len = +this.play.data.len || 0; if (Number.isFinite(d) && d > 1 && !len) this.play.act('len', { ms: Math.round(d * 1000), id: this.track }).catch(() => {}); }
    if ((e === 'canplay' || e === 'playing') && this.state !== 'ok') { this.state = 'ok'; this.why = ''; this.tries = 0; this.play?.say({}); this.tell(); }
    if (e === 'playing' || e === 'pause') this.#show();
  }
  /** 放到底：先等一下下，讓先回報的那支手機換；自己是名單上第一個就不用等 */
  #ended() {
    const t = performance.now(); if (this.endAt && t - this.endAt < 3500) return; this.endAt = t;
    const p = this.play, from = this.track, first = p.here()[0]?.p === p.room.me?.id;
    setTimeout(() => { if (this.play === p && p.joined && p.data.track === from) p.act('turn', { from, to: 'next', why: 'end' }).catch(() => {}); }, first ? 0 : 250 + Math.random() * 500);
  }
  // 每秒看一次：自己放不出來的時候，時間到了一樣要幫大家換歌；快放完先把下一首準備好
  #beat() {
    clearTimeout(this.beatT); const p = this.play; if (!p?.joined) return; this.beatT = setTimeout(() => this.#beat(), 1000);
    const d = p.data, len = (+d.len || 0) / 1000; if (!d.playing || !d.track) return; const pos = p.pos();
    if (len && pos >= len - .05 && (this.state === 'x' || this.state === 'net' || this.state === 'hid')) this.#ended();
    if (len && len - pos < 25 && this.ahead !== d.track) { this.ahead = d.track; const next = d.loop === 'one' ? null : p.store.list('track', { state: '' })[0]; if (next) urlOf(next).catch(() => {}); }
    this.#show();
  }
  /** 只停我這邊：拔掉耳機、來電、鎖定畫面按了暫停。大家繼續聽，點一下就接回同一秒 */
  hush() { this.blocked = true; this.state = 'tap'; if (this.follow) this.follow.hold = true; this.player.pause(); this.play?.say({ s: 'tap' }); this.tell(); }
  mute(on) { this.muted = on; if (this.au) this.au.muted = on; this.tell(); }

  // ---------- 系統的播放控制、外殼的靈動島 ----------
  #show() {
    const p = this.play, t = this.song; if (!p?.joined || !t) return; const d = p.data, playing = this.sounding, at = p.pos(), len = (+d.len || 0) / 1000;
    const go = (f) => () => { const held = this.blocked; this.touch(); if (held) { this.follow?.tick(); this.tell(); return; } f().catch(() => {}); }, toggle = go(() => p.act(p.data.playing ? 'pause' : 'play')), hush = () => { if (p.data.playing) this.hush(); }, next = go(() => p.act('skip', { from: this.track })), prev = go(() => p.act('turn', { from: this.track, to: 'prev' }));
    const ms = navigator.mediaSession, key = t.id + t.title;
    if (ms) try {
      if (this.shown !== key && window.MediaMetadata) {
        this.shown = key; const pic = t.data.pic; ms.metadata = new window.MediaMetadata({ title: t.title, artist: t.data.artist || '', album: p.room.title, artwork: pic ? [{ src: pic + '?param=512y512', sizes: '512x512', type: 'image/jpeg' }] : [] });
        for (const [k, f] of Object.entries({ play: toggle, pause: hush, nexttrack: next, previoustrack: prev })) try { ms.setActionHandler(k, f); } catch { /* 不支援 */ }
      }
      ms.playbackState = playing ? 'playing' : 'paused'; if (len && ms.setPositionState) ms.setPositionState({ duration: len, playbackRate: 1, position: Math.min(len, at) });
    } catch { /* 略過 */ }
    const M = shell(); if (!M) return;
    if (this.front === p && !this.parked && !document.hidden) { if (this.carried) { this.carried = false; this.sent = ''; try { if (M.carrying) M.takeBack(); } catch { /* 略過 */ } } return; }   // 正看著這台機器：不用再浮一顆在上面
    const info = { at, duration: len, playing, together: p.room.title, song: { name: t.title, artist: t.data.artist || '', cover: t.data.pic ? t.data.pic + '?param=300y300' : '' } };
    const at2 = Math.round(at) + key + playing; if (this.sent === at2) return; this.sent = at2;
    try { if (!this.carried || !M.carrying) this.carried = !!M.carry({ ...info, page: home(), remote: { toggle, next, prev, stop: () => { this.carried = false; this.leave().catch(() => {}); } } }); else M.carryUpdate(info); } catch { /* 略過 */ }
  }
  hear(m) {
    if (!m || m.from === me || m.u !== uid()) return;
    if (m.t === 'ask') { if (this.play?.joined) post('mine', { room: this.room }); }
    else if (m.t === 'mine') { if (this.other?.room !== m.room) { this.other = { room: m.room, from: m.from }; this.tell(); } }
    else if (m.t === 'gone') { if (this.other?.from === m.from) { this.other = null; this.tell(); } }
    else if (m.t === 'stop') { if (this.play?.joined) this.leave().catch(() => {}); }
    else if (m.t === 'take' && this.play?.joined) { const p = this.play, same = m.room === this.room; this.#stop(); if (same) { p.joined = false; clearTimeout(p.timer); p.tell(); } else p.leave(true); this.other = { room: m.room, from: m.from }; if (this.front !== p) { p.close(); this.own?.close(); this.own = null; this.play = null; } this.tell(); }
  }
}
export const listen = new Listen();
if (bus) bus.onmessage = (e) => listen.hear(e.data);
// 收到背景時不要停（bridge.js 與外殼都看這個）
const keep = window.__wosKeep; window.__wosKeep = () => { try { if (keep?.()) return true; } catch { /* 略過 */ } return listen.sounding || (!!listen.play?.joined && !!listen.play.data.playing); };
window.addEventListener('wos:park', () => { listen.parked = true; listen.tell(); }); window.addEventListener('wos:unpark', () => { listen.parked = false; listen.tell(); });
window.addEventListener('pagehide', () => { if (listen.play?.joined) { post('gone'); listen.play.leave(true); } });
document.addEventListener('yw:owner-leaving', () => { listen.leave().catch(() => {}); });
