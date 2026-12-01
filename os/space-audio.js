/* WARMTH 3D SPACE · 空間音訊（全部程式合成，不載入任何音檔）。
   聲音掛在物件上（W3D.audio.at）：鏡頭靠近水族箱、收音機、窗戶時，那一路聲音會變大，離遠變小。
   瀏覽器要求使用者互動後才出得了聲音：start() 在第一次點擊時呼叫。 */
export function createAudio({ W3D, stage }) {
  const ac = W3D.audio.context();
  const none = { ok: false, start() {}, sfx() {}, attach() {}, radio() {}, ambient() {}, setMuted() {}, dispose() {}, get radioOn() { return false; } };
  if (!ac) return none;
  const master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(master);
  const ear = W3D.audio.listener(stage.camera, ac);
  const buf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
  const noise = () => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(ac.currentTime, Math.random() * 2); return s; };
  const timers = new Set(), nodes = [], pans = [];
  const every = (min, max, fn) => { let h; const go = () => { h = setTimeout(() => { if (dead) return; if (muted || document.hidden) { go(); return; } try { fn(); } catch (e) { /* 略過 */ } go(); }, (min + Math.random() * (max - min)) * 1000); timers.add(h); }; go(); };
  let muted = false, started = false, radioOn = false, ambOn = true, dead = false;

  // 常駐底噪（深海低頻＋水流）
  const bed = ac.createGain(); bed.gain.value = 0; bed.connect(comp);
  { const o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(); o1.frequency.value = 46; o2.frequency.value = 69.3; o2.detune.value = 7; g.gain.value = 0.05; o1.connect(g); o2.connect(g); g.connect(bed); o1.start(); o2.start(); nodes.push(o1, o2);
    const n = noise(), lp = ac.createBiquadFilter(), ng = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 260; ng.gain.value = 0.16; lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    n.connect(lp); lp.connect(ng); ng.connect(bed); nodes.push(n, lfo); }

  function bubble(out, freq0) {
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = freq0 || 420 + Math.random() * 800;
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.16);
  }
  // 水族箱氣泡（掛在水族箱上）
  const tankBus = ac.createGain(); tankBus.gain.value = 1; const tankHush = ac.createGain(); tankHush.gain.value = 0.5;
  { const n = noise(), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.7; n.connect(bp); bp.connect(tankHush); tankHush.connect(tankBus); nodes.push(n); }
  every(0.12, 0.5, () => bubble(tankBus));
  // 窗外海浪／水流（掛在窗戶上）
  const winBus = ac.createGain(); winBus.gain.value = 1;
  { const n = noise(), lp = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 520; g.gain.value = 0.55; lfo.frequency.value = 0.11; lg.gain.value = 0.35; lfo.connect(lg); lg.connect(g.gain); lfo.start(); n.connect(lp); lp.connect(g); g.connect(winBus); nodes.push(n, lfo); }
  // 遠方鯨歌
  const whaleBus = ac.createGain(); whaleBus.gain.value = 1; whaleBus.connect(comp);
  function whale() {
    if (!ambOn) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(), lp = ac.createBiquadFilter();
    const f = 70 + Math.random() * 40; o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.1, t + 2.4); o.frequency.exponentialRampToValueAtTime(f * 1.3, t + 5.5);
    v.frequency.value = 5; vg.gain.value = 3; v.connect(vg); vg.connect(o.frequency); lp.type = 'lowpass'; lp.frequency.value = 400;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
    o.connect(lp); lp.connect(g); g.connect(whaleBus); o.start(t); v.start(t); o.stop(t + 6.2); v.stop(t + 6.2);
  }
  every(14, 30, whale);

  // 收音機：D 小調五聲音階的夢境琴音＋慢和弦
  const radioBus = ac.createGain(); radioBus.gain.value = 0;
  const dly = ac.createDelay(1); dly.delayTime.value = 0.42; const fb = ac.createGain(); fb.gain.value = 0.42; const dlp = ac.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 1600;
  radioBus.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); const wet = ac.createGain(); wet.gain.value = 0.7; dlp.connect(wet);
  const radioOut = ac.createGain(); radioBus.connect(radioOut); wet.connect(radioOut);
  const SC = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46], CH = [[146.8, 220, 293.66], [116.5, 233.1, 293.66], [87.3, 174.6, 261.6], [130.8, 196, 261.6]];
  let step = 0, ci = 0, rt = 0;
  function note(f, t, dur, vol) {
    const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 2200;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(g); g.connect(radioBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function radioTick() {
    if (!radioOn || muted) return;
    const t = ac.currentTime + 0.05;
    if (step % 8 === 0) { CH[ci % 4].forEach((f) => note(f, t, 3.6, 0.13)); ci++; }
    if (Math.random() < 0.72) note(SC[(Math.random() * SC.length) | 0] * (Math.random() < 0.25 ? 2 : 1), t, 1.2, 0.16);
    step++;
  }
  rt = setInterval(radioTick, 480); timers.add(rt);

  const sources = {};
  function attach(name, obj, o) {
    const map = { tank: [tankBus, { refDistance: 2.4, rolloff: 1.1, maxDistance: 60 }], window: [winBus, { refDistance: 3, rolloff: 1, maxDistance: 60 }], radio: [radioOut, { refDistance: 2.2, rolloff: 1.2, maxDistance: 60 }] };
    const m = map[name]; if (!m || !obj) return;
    pans.push(W3D.audio.at(obj, m[0], Object.assign({ out: comp }, m[1], o || {})));
    sources[name] = obj;
  }
  function sfx(name, o) {
    if (muted || !started) return;
    const t = ac.currentTime;
    const tone = (f, f2, dur, type, vol, delay) => { const s = t + (delay || 0), os = ac.createOscillator(), g = ac.createGain(); os.type = type || 'sine'; os.frequency.setValueAtTime(f, s); if (f2) os.frequency.exponentialRampToValueAtTime(f2, s + dur); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + dur); os.connect(g); g.connect(comp); os.start(s); os.stop(s + dur + 0.05); };
    const ns = (dur, f, vol, delay) => { const s = t + (delay || 0), n = noise(), bp = ac.createBiquadFilter(), g = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2; g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0001, s + dur); n.connect(bp); bp.connect(g); g.connect(comp); n.stop(s + dur + 0.05); };
    switch (name) {
      case 'tap': tone(660, 880, 0.12, 'sine', 0.16); break;
      case 'open': tone(392, 523, 0.22, 'sine', 0.15); tone(523, 784, 0.3, 'sine', 0.12, 0.08); break;
      case 'plop': bubble(comp, 520); bubble(comp, 780); break;
      case 'feed': for (let i = 0; i < 5; i++) setTimeout(() => bubble(comp, 500 + Math.random() * 600), i * 70); break;
      case 'shutter': ns(0.05, 3200, 0.5); ns(0.07, 1800, 0.4, 0.07); break;
      case 'switch': tone(300, 200, 0.08, 'square', 0.05); break;
      case 'chime': [523, 659, 784, 1046].forEach((f, i) => tone(f, null, 0.7, 'sine', 0.09, i * 0.09)); break;
      case 'thunder': ns(1.6, 140, 0.9); ns(2.4, 70, 0.8, 0.2); break;
      case 'whoosh': ns(0.5, 900, 0.2); break;
      case 'door': tone(110, 90, 0.5, 'sawtooth', 0.05); ns(0.4, 400, 0.15); break;
      default: tone(600, 900, 0.1, 'sine', 0.12);
    }
  }
  const api = {
    ok: true, ac,
    start() {
      if (started) return; started = true;
      W3D.audio.resume();
      const t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted ? 0 : 0.9, t + 1.6);
      bed.gain.setValueAtTime(0, t); bed.gain.linearRampToValueAtTime(ambOn ? 1 : 0, t + 3);
    },
    get started() { return started; },
    setMuted(v) { muted = !!v; const t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted || !started ? 0 : 0.9, t + 0.4); },
    ambient(on) { ambOn = !!on; const t = ac.currentTime; bed.gain.cancelScheduledValues(t); bed.gain.setValueAtTime(bed.gain.value, t); bed.gain.linearRampToValueAtTime(ambOn && started ? 1 : 0, t + 1.2); },
    radio(on) { radioOn = on === undefined ? !radioOn : !!on; const t = ac.currentTime; radioBus.gain.cancelScheduledValues(t); radioBus.gain.setValueAtTime(radioBus.gain.value, t); radioBus.gain.linearRampToValueAtTime(radioOn ? 1 : 0, t + (radioOn ? 0.6 : 1.4)); return radioOn; },
    get radioOn() { return radioOn; },
    attach, sfx,
    dispose() { dead = true; timers.forEach((h) => { clearTimeout(h); clearInterval(h); }); timers.clear(); pans.forEach((p) => p.dispose()); ear.dispose(); nodes.forEach((n) => { try { n.stop && n.stop(); } catch (e) { /* 略過 */ } }); try { master.disconnect(); } catch (e) { /* 略過 */ } }
  };
  return api;
}
