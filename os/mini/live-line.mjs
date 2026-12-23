// 直播的連線：主播把畫面直接傳給每位觀眾（最多 8 位），觀眾之間不連；畫面和聲音不經過也不存在伺服器。
//   const l = new Line({ item, stream, relay, say });  await l.enter();  l.crowd l.likes l.peers  l.swap(新的 stream)  l.leave()
//   stream 有給＝主播；觀眾用 l.stream 拿畫面。say(事件, 值)：change、end(錯誤)、stream
// 一定要成立的事：
// · 一連不上就換一條新的連線再試，最多三次；座位 35 秒沒有更新，伺服器會讓出來。
// · 觀眾只收：對方送來的描述只准一條影像、一條聲音，沒有資料通道；自己不送任何東西。
import { rpc, uuid, watch } from '../social/net.mjs';
import { reserve, peer as openPeer, localDescription, selectedPath } from '../shared/voice-route.mjs';

const bad = (code, message) => Object.assign(new Error(message), { code });
const gather = (pc) => (pc.iceGatheringState === 'complete' ? null : new Promise((ok) => { const end = () => { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', see); ok(); }, see = () => { if (pc.iceGatheringState === 'complete' || pc.signalingState === 'closed') end(); }, t = setTimeout(end, 4000); pc.addEventListener('icegatheringstatechange', see); }));
export class Line {
  constructor({ item, stream = null, relay = false, say }) { Object.assign(this, { item, out: stream, relay, say, id: uuid(), after: 0, peers: new Map(), tries: new Map(), crowd: [], likes: 0, on: false, ctrl: new AbortController() }); this.host = !!stream; }
  call(action, more = {}) { return rpc('live', { p_item: this.item, p_action: action, p_session: this.id, p_after: this.after, ...more }); }
  async enter() {
    if (!globalThis.RTCPeerConnection || !isSecureContext) throw bad('LIVE', '這個瀏覽器不支援直播');
    const r = await this.call('enter'); this.on = true; if (this.gone) { this.call('leave').catch(() => {}); return; }
    this.net = watch(['stage'], () => this.sync(), { live: 7000, poll: 2500 }); await this.#take(r);
  }
  async sync() {
    if (!this.on || this.busy) { this.again = true; return; } this.busy = true;
    try { await this.#take(await this.call('sync')); this.fails = 0; } catch (e) { if (!this.on) return; if (e.code === 'NET' && (this.fails = (this.fails || 0) + 1) < 5) { this.say('change'); throw e; } this.leave(e); } finally { this.busy = false; if (this.again) { this.again = false; setTimeout(() => this.sync().catch(() => {}), 200); } }
  }
  async #take(r) {
    this.crowd = r.crowd || []; this.likes = Math.max(this.likes, r.likes || 0); const ids = new Set(r.peers.map((p) => p.id));
    for (const p of [...this.peers.values()]) if (!ids.has(p.id)) this.#drop(p);
    if (r.peers.some((p) => !this.peers.has(p.id)) && !(this.route?.until > Date.now())) this.route = await reserve(window.WarmthLink, 'live', this.item, this.id, this.relay, this.ctrl.signal).catch((e) => { if (this.relay) throw e; return { settings: { iceServers: [] }, until: Date.now() + 60000 }; });
    if (!this.on) return;
    if (this.host) for (const p of r.peers) if (!this.peers.has(p.id)) this.#offer(p); else { const q = this.peers.get(p.id); if (q.dead) { this.#drop(q); if ((this.tries.get(p.id) || 0) < 3) this.#offer(p); } }
    for (const m of r.pending) { if (m.id <= this.after) continue; this.after = m.id; this.#hear(m).catch((e) => { const p = this.peers.get(m.from); if (p) this.#lost(p, e); }); }
    this.say('change');
  }
  #open(info) {
    const pc = openPeer(this.route, this.relay), p = { ...info, pc, at: Date.now() }; this.peers.set(p.id, p);
    p.timer = setTimeout(() => { if (pc.connectionState !== 'connected') this.#lost(p); }, 20000);
    pc.onconnectionstatechange = () => { if (this.peers.get(p.id) !== p) return; if (pc.connectionState === 'failed') this.#lost(p); if (pc.connectionState === 'connected') { clearTimeout(p.timer); p.ok = true; this.tries.delete(p.id); this.#rate(); selectedPath(pc).then((w) => { p.path = w; this.say('change'); }); } this.say('change'); };
    return p;
  }
  async #offer(info) {
    this.tries.set(info.id, (this.tries.get(info.id) || 0) + 1); let p;
    try { p = this.#open(info); for (const t of this.out.getTracks()) p.pc.addTrack(t, this.out); if (!this.out.getAudioTracks().length) p.pc.addTransceiver('audio', { direction: 'sendonly', streams: [this.out] }); await p.pc.setLocalDescription(await p.pc.createOffer()); await gather(p.pc); if (this.peers.get(info.id) === p) await this.call('signal', { p_to: p.id, p_body: localDescription(p.pc, this.relay) }); } catch (e) { if (p) this.#lost(p, e); }
  }
  async #hear({ from, body }) {
    if (this.host) { const p = this.peers.get(from); if (p && body.type === 'answer' && !p.pc.remoteDescription) await p.pc.setRemoteDescription(body); return; }
    if (body.type !== 'offer') return; const kinds = body.sdp.match(/^m=\w+/gm) || []; if (kinds.length > 2 || kinds.some((k) => !/^m=(video|audio)$/.test(k)) || new Set(kinds).size !== kinds.length) throw bad('LIVE', '直播連線內容有誤');
    const old = this.peers.get(from); if (old) this.#drop(old); const p = this.#open({ id: from }), stream = (this.stream = new MediaStream());
    p.pc.ontrack = (e) => { stream.addTrack(e.track); this.say('stream', stream); };
    await p.pc.setRemoteDescription(body); for (const t of p.pc.getTransceivers()) t.direction = 'recvonly';
    await p.pc.setLocalDescription(await p.pc.createAnswer()); await gather(p.pc); if (this.peers.get(from) === p) await this.call('signal', { p_to: from, p_body: localDescription(p.pc, this.relay) });
  }
  /** 觀眾越多，每一路分到的頻寬越少，手機才推得動 */
  #rate() { if (!this.host) return; const n = Math.max(1, [...this.peers.values()].filter((p) => p.ok).length), max = Math.round(Math.max(450000, Math.min(2400000, 6000000 / n))); for (const p of this.peers.values()) for (const s of p.pc.getSenders()) if (s.track?.kind === 'video') { const q = s.getParameters(); if (!q.encodings?.length) continue; q.encodings[0].maxBitrate = max; s.setParameters(q).catch(() => {}); } }
  #lost(p) { if (this.peers.get(p.id) !== p || p.dead) return; clearTimeout(p.timer); p.dead = true; p.ok = false; p.pc.close(); this.say('change'); if (this.host) setTimeout(() => this.sync().catch(() => {}), 800); else { this.say('lost'); } }
  #drop(p) { clearTimeout(p.timer); p.pc.onconnectionstatechange = p.pc.ontrack = null; p.pc.close(); this.peers.delete(p.id); }
  /** 主播換鏡頭、換分享的視窗：不用重新連線 */
  async swap(stream) { this.out = stream; for (const p of this.peers.values()) for (const t of p.pc.getTransceivers()) { const k = t.receiver.track.kind; await t.sender.replaceTrack(stream.getTracks().find((x) => x.kind === k) || null).catch(() => {}); } }
  like(n) { this.likes += n; return this.call('like', { p_body: { n } }); }
  leave(e) { if (this.gone) return; this.gone = true; const was = this.on; this.on = false; this.net?.stop(); this.ctrl.abort(); for (const p of [...this.peers.values()]) this.#drop(p); if (was && e?.code !== 'LINK_GONE') this.call('leave').catch(() => {}); this.say('end', e || null); }
}

// ---------- 畫面從哪裡來 ----------
export const canScreen = () => !!navigator.mediaDevices?.getDisplayMedia;
const mic = () => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }).then((s) => s.getAudioTracks()[0], () => null);
/** kind：'screen'、'camera'。回傳 { stream, voice: 麥克風軌 }；使用者取消就丟 AbortError */
export async function capture(kind, { voice = false, face = 'environment' } = {}) {
  let v; try { v = kind === 'screen' ? await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false }) : await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: face }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } }, audio: false }); } catch (e) {
    if (kind === 'screen' && /NotAllowed|Abort/.test(e.name)) throw Object.assign(new Error('取消'), { code: 'CANCEL' }); throw bad('LIVE', { NotAllowedError: '沒有相機權限，請到瀏覽器設定開啟', NotFoundError: '找不到相機', NotReadableError: '相機正在被別的程式使用' }[e.name] || '畫面打不開，請再試一次'); }
  const t = v.getVideoTracks()[0]; if (t && 'contentHint' in t) t.contentHint = kind === 'screen' ? 'detail' : 'motion'; const a = voice ? await mic() : null; return { stream: new MediaStream([t, ...(a ? [a] : [])]), voice: a };
}
/** 從畫面截一張 → JPEG data URL */
export function still(video, side = 1280) { const w = video.videoWidth, hh = video.videoHeight; if (!w) return null; const k = Math.min(1, side / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(hh * k); c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); let q = .86, u = c.toDataURL('image/jpeg', q); while (u.length > 700000 && q > .4) u = c.toDataURL('image/jpeg', q -= .12); return u; }
