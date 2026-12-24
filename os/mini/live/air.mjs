// 直播間的連線：主播、上麥的人、觀眾。畫面和聲音直接從主播的裝置傳到每個人那裡，不經過、也不存在伺服器，
// 所以人數有上限（六個人），伺服器只管位子（三十秒續一次）和連線用的短期訊號（warmth_link_live，20270336）。
// 中繼與連線設定沿用通話那一套（os/shared/voice-route.mjs）。角色變了就換一個連線編號重新進來，舊的線全部收掉。
import { rpc, uuid } from '../../social/net.mjs';
import { reserve, peer as line, localDescription } from '../../shared/voice-route.mjs';
import { sample, stamp } from '../sync/clock.mjs';

const RANK = { host: 2, voice: 1, watch: 0 }, pub = (r) => RANK[r] > 0, OUT = ['LINK_FORBIDDEN', 'LINK_NOT_FRIEND', 'LINK_GONE', 'LINK_NOT_FOUND', 'LINK_TOO_LATE', 'LINK_CALL_PROTECTED', 'LINK_MOVED', 'AUTH', 'LINK_AUTH'];
export const MOST = 6;
/** 這台裝置能不能看、能不能播 */
export const canWatch = () => !!globalThis.RTCPeerConnection && globalThis.isSecureContext;
export const canCast = () => canWatch() && !!navigator.mediaDevices?.getUserMedia;
export const canScreen = () => canCast() && !!navigator.mediaDevices.getDisplayMedia;

/** 路徑找齊再送，一個方向只送一次；最多等四秒半 */
const gather = (pc) => new Promise((ok) => {
  if (pc.iceGatheringState === 'complete') return ok(); const done = () => { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', see); ok(); }, see = () => { if (pc.iceGatheringState === 'complete' || pc.signalingState === 'closed') done(); }, t = setTimeout(done, 4500); pc.addEventListener('icegatheringstatechange', see);
});

export class Air {
  /** tell()：有東西變了；lost(e)：被請出去、直播不在了 */
  constructor({ id, only = false, tell, lost }) { Object.assign(this, { id, only, tell, lost, n: 0, sid: null, role: '', seats: [], item: null, live: false, audio: null, video: null, screen: false, peers: new Map(), ctl: new AbortController(), fails: 0 }); this.#clean(); }

  // ---------- 進場、離場 ----------
  async enter() {
    const n = ++this.n; this.#clean(); this.sid = uuid(); this.live = true; this.role = '';
    let r; try { r = await this.#ask('enter'); } catch (e) { if (n === this.n) this.live = false; throw e; }
    if (n !== this.n) return null; this.role = r.role; this.heard = Date.now(); this.#take(r); this.#plan(250); return r;
  }
  /** end＝主播離開就是結束 */
  async leave(end = false) { const sid = this.sid, was = this.live; ++this.n; this.live = false; this.sid = null; this.#clean(); this.tell?.(); if (was && sid) await rpc('live', { p_id: this.id, p_act: 'leave', p_session: sid, p_data: end ? { end: true } : {} }); }
  #clean() { this.ctl.abort(); this.ctl = new AbortController(); clearTimeout(this.t); for (const p of this.peers.values()) this.#shut(p); this.peers.clear(); this.got = []; this.seen = new Set(); this.early = new Map(); this.way = null; this.asking = null; this.busy = false; this.fails = 0; }
  async #ask(act, data = {}) { const t0 = stamp(), r = await rpc('live', { p_id: this.id, p_act: act, p_session: this.sid, p_data: data }); sample(t0, r.now, stamp()); return r; }
  /** set、call、pass、take、shot、end */
  async act(name, data = {}) { const n = this.n, r = await this.#ask(name, data); if (n === this.n) this.#take(r); return r; }

  // ---------- 續約、拿訊號 ----------
  #plan(ms) { clearTimeout(this.t); if (this.live) this.t = setTimeout(() => this.#sync(), ms); }
  /** 有人動了（store 收到通知）：早點去看一下，但不要太密 */
  poke() { if (!this.live || !this.role) return; const gap = performance.now() - (this.last || 0), min = this.busyLines ? 350 : 1100; this.#plan(Math.max(30, min - gap)); }
  get busyLines() { return [...this.peers.values()].some((p) => p.state !== 'up' && p.state !== 'bad'); }
  async #sync() {
    if (this.busy) { this.more = true; return; } const n = this.n, got = [...this.got]; this.busy = true; this.last = performance.now();
    try {
      const r = await this.#ask('sync', { got }); if (n !== this.n) return; this.got = this.got.filter((id) => !got.includes(id)); this.fails = 0; this.heard = Date.now(); this.#take(r);
    } catch (e) {
      if (n !== this.n) return; if (e.code === 'LINK_SEAT') { this.busy = false; this.redo(); return; }
      if (OUT.includes(e.code)) { ++this.n; this.live = false; this.#clean(); this.lost?.(e); this.tell?.(); return; } this.fails++; this.tell?.();
    } finally { if (n === this.n) { this.busy = false; this.#plan(this.more ? 60 : this.fails ? Math.min(6000, 1200 * this.fails) : this.busyLines ? 900 : 9000); this.more = false; } }
  }
  /** 位子過期、線斷了：換一個編號重新進來 */
  async redo() { if (!this.live || this.again) return; this.again = true; try { await this.enter(); } catch (e) { if (OUT.includes(e.code) || e.code === 'LINK_FULL' || e.code === 'LINK_WAIT') { this.live = false; this.lost?.(e); } else { this.live = true; clearTimeout(this.t); this.t = setTimeout(() => this.redo(), 3000); } } finally { this.again = false; this.tell?.(); } }
  #take(r) {
    if (r.item) this.item = r.item; if (r.seats) this.seats = r.seats; if (r.role) this.role = r.role; if (!this.live) return; this.#match();
    for (const m of r.pending || []) { if (this.seen.has(m.id)) continue; this.seen.add(m.id); this.got.push(m.id); this.#hear(m.from, m.body); } this.tell?.();
  }

  // ---------- 每兩個人之間最多一條線：至少一邊有東西要給 ----------
  #leads(p) { return RANK[this.role] > RANK[p.role] || (this.role === p.role && this.sid < p.sid); }
  #match() {
    const near = this.seats.filter((s) => s.sid && s.sid !== this.sid && (pub(this.role) || pub(s.role)));
    for (const [sid, p] of this.peers) if (!near.some((s) => s.sid === sid && s.role === p.role)) { this.#shut(p); this.peers.delete(sid); }
    for (const s of near) {
      if (this.peers.has(s.sid) || s.late) continue; const p = { sid: s.sid, pid: s.p, role: s.role, state: 'wait', tries: 0, at: performance.now(), stream: new MediaStream() }; this.peers.set(s.sid, p);
      if (this.#leads(p)) this.#offer(p); else { const e = this.early.get(s.sid); if (e) { this.early.delete(s.sid); this.#hear(s.sid, e); } else this.#patience(p); }
    }
    this.cap();
  }
  /** 等對方打過來，太久沒動靜就自己重新進場一次 */
  #patience(p) { clearTimeout(p.t); p.t = setTimeout(() => { if (this.peers.get(p.sid) === p && p.state === 'wait' && !p.pc) { if (this.role === 'watch' && (this.redone = (this.redone || 0) + 1) <= 3) this.redo(); else { p.state = 'bad'; this.tell?.(); } } }, 16000); }
  #hear(from, body) {
    const p = this.peers.get(from); if (!p) { this.early.set(from, body); return; }
    if (body.type === 'offer') this.#answer(p, body); else if (p.pc?.signalingState === 'have-local-offer') { const pc = p.pc; pc.setRemoteDescription(body).catch((e) => { if (p.pc === pc) this.#bad(p, e); }); }
  }
  async #route() {
    if (this.way?.until > Date.now()) return this.way; const n = this.n;
    this.asking ||= reserve(window.WarmthLink, 'table', this.id, this.sid, this.only, this.ctl.signal).catch((e) => { if (this.only) throw e; return { settings: { iceServers: [] }, until: Date.now() + 60000 }; });   // 中繼拿不到：先試直接連
    try { const w = await this.asking; if (n === this.n) this.way = w; return w; } finally { if (n === this.n) this.asking = null; }
  }
  async #open(p) {
    const n = this.n, my = (p.n = (p.n || 0) + 1), way = await this.#route(); if (n !== this.n || p.n !== my) return null; const pc = (p.pc = line(way, this.only)); p.state = 'link'; p.stream = new MediaStream();
    pc.ontrack = (e) => { if (p.pc !== pc) return; p.stream.addTrack(e.track); e.track.onmute = e.track.onunmute = () => this.tell?.(); this.tell?.(); };
    pc.onconnectionstatechange = () => {
      if (p.pc !== pc) return; const c = pc.connectionState; if (c === 'connected') { clearTimeout(p.t); p.state = 'up'; p.tries = 0; this.redone = 0; this.cap(); } else if (c === 'failed') { this.#bad(p); return; } else if (c === 'disconnected') { p.state = 'weak'; clearTimeout(p.t); p.t = setTimeout(() => { if (p.pc === pc && pc.connectionState !== 'connected') this.#bad(p); }, 6000); } this.tell?.();
    };
    clearTimeout(p.t); p.t = setTimeout(() => { if (p.pc === pc && pc.connectionState !== 'connected') this.#bad(p); }, 22000); return pc;
  }
  async #offer(p) {
    let pc; try {
      pc = await this.#open(p); if (!pc) return; const a = pc.addTransceiver('audio', { direction: pub(p.role) ? 'sendrecv' : 'sendonly' }); p.a = a.sender; if (this.role === 'host') p.v = pc.addTransceiver('video', { direction: 'sendonly' }).sender;
      await Promise.all([p.a.replaceTrack(this.audio), p.v?.replaceTrack(this.video)]); await pc.setLocalDescription(await pc.createOffer()); await this.#say(p, pc);
    } catch (e) { if (!pc || p.pc === pc) this.#bad(p, e); }
  }
  async #answer(p, offer) {
    let pc; try {
      this.#shut(p); pc = await this.#open(p); if (!pc) return; await pc.setRemoteDescription(offer);
      if (pub(this.role)) { const t = pc.getTransceivers().find((x) => x.receiver.track.kind === 'audio'); if (t) { t.direction = 'sendrecv'; p.a = t.sender; await p.a.replaceTrack(this.audio); } }
      await pc.setLocalDescription(await pc.createAnswer()); await this.#say(p, pc);
    } catch (e) { if (!pc || p.pc === pc) this.#bad(p, e); }
  }
  async #say(p, pc) { await gather(pc); if (p.pc !== pc || !this.live) return; const r = await this.#ask('signal', { to: p.sid, body: localDescription(pc, this.only) }); if (r.gone && p.pc === pc) { this.#shut(p); this.peers.delete(p.sid); this.tell?.(); } }
  #bad(p, e) {
    if (e && e.name !== 'AbortError') console.warn('[live]', e.code || e.name || e); this.#shut(p); if (this.peers.get(p.sid) !== p || !this.live) return; p.why = e?.code || ''; p.tries++; const lead = this.#leads(p);
    if (p.tries > 3) p.state = 'bad'; else { p.state = 'wait'; if (lead) p.t = setTimeout(() => { if (this.peers.get(p.sid) === p) this.#offer(p); }, 900 * p.tries); else this.#patience(p); } this.tell?.();
  }
  #shut(p) { clearTimeout(p.t); const pc = p.pc; p.pc = p.a = p.v = null; p.n = (p.n || 0) + 1; if (pc) { pc.ontrack = pc.onconnectionstatechange = null; pc.close(); } }

  // ---------- 送出去的聲音和畫面 ----------
  /** 換鏡頭、換成分享畫面、關掉：不用重新連線 */
  send({ audio = this.audio, video = this.video, screen = this.screen }) { this.audio = audio; this.video = video; this.screen = screen; for (const p of this.peers.values()) { p.a?.replaceTrack(audio).catch(() => {}); p.v?.replaceTrack(video).catch(() => {}); } this.cap(); }
  /** 上傳的頻寬大家分：人多的時候每一條都小一點 */
  cap() {
    const outs = [...this.peers.values()].filter((p) => p.v && p.state === 'up'), each = Math.round(Math.max(280000, Math.min(this.screen ? 1800000 : 1300000, 3200000 / Math.max(1, outs.length))));
    for (const p of outs) try { const q = p.v.getParameters(); if (!q.encodings?.length || q.encodings[0].maxBitrate === each) continue; q.encodings[0].maxBitrate = each; q.encodings[0].maxFramerate = this.screen ? 15 : 24; p.v.setParameters(q).catch(() => {}); } catch { /* 不支援就用瀏覽器自己的 */ }
  }
  /** 主播那一條 */
  get host() { return [...this.peers.values()].find((p) => p.role === 'host') || null; }
  get voices() { return [...this.peers.values()].filter((p) => p.role === 'voice'); }
}
