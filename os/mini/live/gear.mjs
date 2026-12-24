// 鏡頭、麥克風、分享畫面：什麼時候問權限、問不到的時候說人話、音量表。一律在使用者按了按鈕之後才碰。
const fault = (t, code = 'GEAR') => Object.assign(new Error(t), { code });
/** 問不到權限、找不到裝置：說怎麼辦 */
export function why(e, what) {
  if (e?.code === 'GEAR') return e; const n = e?.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return fault(what === 'screen' ? '沒有選要分享的畫面。' : '沒有拿到' + what + '的權限。到系統設定裡找到這個瀏覽器或 App，把' + what + '打開再回來。', 'GEAR_NO');
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return fault('這台裝置找不到' + (what === 'screen' ? '可以分享的畫面' : what) + '。'); if (n === 'NotReadableError' || n === 'AbortError') return fault((what === 'screen' ? '畫面' : what) + '正在被別的 App 使用，關掉那個 App 再試一次。'); return fault('打不開' + (what === 'screen' ? '分享畫面' : what) + '，再試一次。');
}
const VOICE = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, get = (c) => navigator.mediaDevices.getUserMedia(c);
export const mic = () => get({ audio: VOICE }).catch((e) => { throw why(e, '麥克風'); });
export const camera = (front, sound) => get({ video: { facingMode: front ? 'user' : { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } }, ...(sound ? { audio: VOICE } : {}) }).catch((e) => { throw why(e, sound ? '鏡頭和麥克風' : '鏡頭'); });
/** 瀏覽器自己會跳出選單，讓人挑要分享哪個視窗 */
export const display = () => navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: true }).catch((e) => { throw why(e, 'screen'); });
export const stop = (s) => s?.getTracks().forEach((t) => { t.onended = null; t.stop(); });

let ctx = null; const sound = () => { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx ||= new C(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; };
/** 在點擊當下叫一次，音量表和混音才動得了 */
export const wakeSound = () => { try { sound(); } catch { /* 沒有就不畫音量 */ } };
/** 麥克風＋分享畫面裡的聲音，混成一條。只有一條就原樣還回去 */
export function mix(...tracks) {
  const list = tracks.filter(Boolean); if (list.length < 2) return { track: list[0] || null, stop() {} }; const c = sound(); if (!c) return { track: list[0], stop() {} };
  const out = c.createMediaStreamDestination(), srcs = list.map((t) => { const s = c.createMediaStreamSource(new MediaStream([t])); s.connect(out); return s; }); return { track: out.stream.getAudioTracks()[0], stop() { srcs.forEach((s) => s.disconnect()); out.stream.getTracks().forEach((t) => t.stop()); } };
}
/** 現在多大聲：read() → 0–1 */
export function meter(track) {
  const c = track && sound(); if (!c) return { read: () => 0, stop() {} }; let src, an; try { src = c.createMediaStreamSource(new MediaStream([track])); an = c.createAnalyser(); an.fftSize = 512; src.connect(an); } catch { return { read: () => 0, stop() {} }; }
  const buf = new Uint8Array(an.fftSize); let last = 0; return { read() { an.getByteTimeDomainData(buf); let n = 0; for (const x of buf) n += (x - 128) ** 2; const v = Math.min(1, Math.sqrt(n / buf.length) / 42); last = v > last ? last + (v - last) * .6 : last + (v - last) * .18; return last; }, stop() { try { src.disconnect(); } catch { /* 已經停了 */ } } };
}
/** 從正在放的畫面留一張：JPEG data URL */
export function still(video, flip = false) {
  const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return null; const k = Math.min(1, 1280 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); if (flip) { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(video, 0, 0, c.width, c.height);
  let q = .86, d = c.toDataURL('image/jpeg', q); while (d.length > 640000 && q > .4) { q -= .12; d = c.toDataURL('image/jpeg', q); } return d;
}

/** 主播手上的器材：鏡頭、分享畫面、只有聲音，三選一；麥克風另外開關。cut()＝系統或瀏覽器把它停掉了 */
export class Rig {
  constructor(cut) { Object.assign(this, { cut, mode: '', front: true, micOn: true, camOn: true, away: false, voice: null, pic: null, mixed: null }); }
  /** 換來源。要在點擊當下叫：分享畫面一定要先問，瀏覽器只認那一刻 */
  async set(mode, front = this.front) {
    let pic = null, voice = null;
    try {
      if (mode === 'screen') { pic = await display(); if (!this.voice) voice = await mic().catch(() => null); }
      else if (mode === 'cam') { if (this.mode === 'cam') stop(this.pic); const s = await camera(front, !this.voice); const a = s.getAudioTracks(); if (a.length) voice = new MediaStream(a); pic = new MediaStream(s.getVideoTracks()); }
      else if (!this.voice) voice = await mic();
    } catch (e) { stop(pic); if (mode === 'cam' && this.mode === 'cam') { this.pic = null; this.mode = 'voice'; } throw e; }
    if (this.dead) { stop(pic); stop(voice); return this; }
    if (this.pic && this.pic !== pic) stop(this.pic); this.pic = pic; if (voice) this.voice = voice; this.mode = mode; this.front = front; this.camOn = true;
    const v = pic?.getVideoTracks()[0]; if (v) { try { v.contentHint = mode === 'screen' ? 'detail' : 'motion'; } catch { /* 不支援 */ } v.onended = () => { if (this.pic === pic) { this.pic = null; this.mode = 'voice'; this.#wire(); this.cut?.(mode); } }; }
    const m = this.voice?.getAudioTracks()[0]; if (m) m.onended = () => { this.voice = null; this.#wire(); this.cut?.('mic'); }; this.#wire(); return this;
  }
  #wire() { this.mixed?.stop(); this.mixed = mix(this.voice?.getAudioTracks()[0], this.mode === 'screen' ? this.pic?.getAudioTracks()[0] : null); this.#gate(); }
  /** 關掉的時候送的是黑畫面、沒有聲音；東西還在手上，打開不用再問一次權限 */
  #gate() { for (const t of this.voice?.getAudioTracks() || []) t.enabled = this.micOn && !this.away; for (const t of this.pic?.getVideoTracks() || []) t.enabled = this.camOn && (!this.away || this.mode === 'screen'); }
  mute(on) { this.micOn = !on; this.#gate(); } hide(on) { this.camOn = !on; this.#gate(); }
  /** 畫面被切走：鏡頭和麥克風先停，分享畫面照樣 */
  rest(on) { this.away = on; this.#gate(); }
  get audio() { return this.mixed?.track || null; } get video() { return this.pic?.getVideoTracks()[0] || null; } get hasMic() { return !!this.voice; }
  close() { this.dead = true; this.mixed?.stop(); this.mixed = null; stop(this.voice); stop(this.pic); this.voice = this.pic = null; }
}

// ---------- 看的人：在點擊當下先準備好會出聲的東西 ----------
let primed = null;
const tag = (n) => { const el = document.createElement(n); el.autoplay = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', ''); return el; };
export const players = () => { const p = primed; primed = null; return p || { v: tag('video'), a: [tag('audio'), tag('audio')], wait: Promise.resolve() }; };
/** 按「進去看」的當下、任何 await 之前叫：iPhone 只認這一刻 */
export function prime(unlock) { const p = { v: tag('video'), a: [tag('audio'), tag('audio')] }; p.wait = Promise.all([p.v, ...p.a].map((el) => unlock(el))).then(() => {}, () => {}); primed = p; wakeSound(); }
