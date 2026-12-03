/* WARMTH 3D SPACE · 空間音訊（全部程式合成，不載入任何音檔）。
   聲音掛在物件上（W3D.audio.at）：鏡頭靠近水族箱、收音機、窗戶時，那一路聲音會變大，離遠變小。
   瀏覽器要求使用者互動後才出得了聲音：start() 在第一次點擊時呼叫。 */
/** 各主題的聲音設定：bed＝常駐底噪（兩個低音＋濾波噪音）、hero＝主角家具旁的聲音、win＝窗外、event＝偶發聲（鯨歌、鐘聲、雪橇鈴…）、tracks＝收音機曲目。 */
const MID = (m) => 440 * Math.pow(2, (m - 69) / 12);
const SEQ = {
  jingle: [[64, 2], [64, 2], [64, 4], [64, 2], [64, 2], [64, 4], [64, 2], [67, 2], [60, 3], [62, 1], [64, 8], [65, 2], [65, 2], [65, 3], [65, 1], [65, 2], [64, 2], [64, 2], [64, 1], [64, 1], [64, 2], [62, 2], [62, 2], [64, 2], [62, 4], [67, 4]],
  silent: [[67, 3], [69, 1], [67, 2], [64, 6], [67, 3], [69, 1], [67, 2], [64, 6], [74, 4], [74, 2], [71, 6], [72, 4], [72, 2], [67, 6], [69, 4], [69, 2], [72, 3], [71, 1], [69, 2], [67, 3], [69, 1], [67, 2], [64, 6], [69, 4], [69, 2], [72, 3], [71, 1], [69, 2], [67, 3], [69, 1], [67, 2], [64, 6], [74, 4], [74, 2], [77, 3], [74, 1], [71, 2], [72, 6], [76, 6], [72, 2], [67, 2], [64, 2], [67, 3], [65, 1], [62, 2], [60, 6]],
  wish: [[67, 2], [72, 2], [72, 1], [74, 1], [72, 1], [71, 1], [69, 2], [69, 2], [69, 2], [74, 2], [74, 1], [76, 1], [74, 1], [72, 1], [71, 2], [67, 2], [67, 2], [76, 2], [76, 1], [77, 1], [76, 1], [74, 1], [72, 2], [69, 2], [67, 1], [67, 1], [69, 2], [74, 2], [71, 2], [72, 6]]
};
const THEMES = {
  ocean: { bed: [46, 69.3, 260, 0.16] },
  vapor: { bed: [110, 165, 900, 0.07], tracks: [{ name: '蒸汽波', kind: 'pad', bpm: 520, chords: [[220, 277.2, 329.6, 415.3], [185, 233.1, 277.2, 370], [246.9, 311.1, 370, 466.2], [196, 246.9, 293.7, 392]], scale: [440, 554.4, 659.3, 830.6, 987.8, 1108.7], timbre: 'bell' }, { name: '玻璃琴', kind: 'pad', bpm: 400, chords: [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]], scale: [523.3, 659.3, 783.99, 987.8, 1174.7], timbre: 'bell' }] },
  christmas: { bed: [55, 82.4, 320, 0.12], tracks: [{ name: 'Jingle Bells', kind: 'seq', seq: 'jingle', bpm: 150 }, { name: 'Silent Night', kind: 'seq', seq: 'silent', bpm: 230 }, { name: 'We Wish You a Merry Christmas', kind: 'seq', seq: 'wish', bpm: 165 }] },
  valentine: { bed: [98, 146.8, 400, 0.1], tracks: [{ name: '巧克力華爾茲', kind: 'waltz', bpm: 330, chords: [[130.8, 261.6, 329.6, 392], [110, 220, 261.6, 329.6], [87.3, 220, 261.6, 349.2], [98, 196, 246.9, 392]], scale: [523.3, 587.3, 659.3, 783.99, 880, 1046.5], timbre: 'box' }, { name: '情書', kind: 'pad', bpm: 560, chords: [[130.8, 196, 261.6, 329.6], [110, 164.8, 220, 261.6], [87.3, 130.8, 174.6, 220], [98, 146.8, 196, 246.9]], scale: [392, 440, 523.3, 587.3, 659.3], timbre: 'box' }] },
  gothic: { bed: [41.2, 61.7, 200, 0.18], tracks: [{ name: '夜宴小調', kind: 'waltz', bpm: 360, chords: [[110, 220, 261.6, 329.6], [87.3, 174.6, 220, 261.6], [73.4, 146.8, 220, 293.7], [82.4, 164.8, 207.7, 329.6]], scale: [440, 523.3, 587.3, 659.3, 698.5, 830.6], timbre: 'organ' }, { name: '舊唱片', kind: 'pad', bpm: 620, chords: [[110, 164.8, 220, 261.6], [98, 146.8, 196, 233.1], [87.3, 130.8, 174.6, 220], [82.4, 123.5, 164.8, 207.7]], scale: [329.6, 392, 440, 523.3, 587.3], timbre: 'organ' }] }
};

export function createAudio({ W3D, stage, theme = 'ocean' }) {
  const TH = THEMES[theme] || THEMES.ocean;
  const ac = W3D.audio.context();
  const none = { ok: false, start() {}, sfx() {}, attach() {}, radio() {}, ambient() {}, setMuted() {}, suspend() {}, resume() {}, dispose() {}, get suspended() { return false; }, get radioOn() { return false; } };
  if (!ac) return none;
  const master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(master);
  const ear = W3D.audio.listener(stage.camera, ac);
  const buf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11; }
  const noise = () => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(ac.currentTime, Math.random() * 2); return s; };
  const timers = new Set(), nodes = [], pans = [];
  const every = (min, max, fn) => { let h; const go = () => { h = setTimeout(() => { timers.delete(h); if (dead) return; if (muted || heldOff || document.hidden) { go(); return; } try { fn(); } catch (e) { /* 略過 */ } go(); }, (min + Math.random() * (max - min)) * 1000); timers.add(h); }; go(); };
  let muted = false, started = false, radioOn = false, ambOn = true, dead = false, heldOff = false, suspT = 0;

  // 常駐底噪（深海低頻＋水流）
  const bed = ac.createGain(); bed.gain.value = 0; bed.connect(comp);
  { const o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(); o1.frequency.value = TH.bed[0]; o2.frequency.value = TH.bed[1]; o2.detune.value = 7; g.gain.value = 0.05; o1.connect(g); o2.connect(g); g.connect(bed); o1.start(); o2.start(); nodes.push(o1, o2);
    const n = noise(), lp = ac.createBiquadFilter(), ng = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.value = TH.bed[2]; ng.gain.value = TH.bed[3]; lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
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
  if (theme === 'ocean') every(0.12, 0.5, () => bubble(tankBus));
  else heroSound();
  function ping(out, f, dur, vol, type) {
    const t = ac.currentTime, o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2.76; const g2 = ac.createGain(); g2.gain.value = 0.22; o2.connect(g2); g2.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function burst(out, f, dur, vol) { const t = ac.currentTime, n = noise(), bp = ac.createBiquadFilter(), g = ac.createGain(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.4; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); n.connect(bp); bp.connect(g); g.connect(out); n.stop(t + dur + 0.05); }
  // 各主題主角家具旁的聲音
  function heroSound() {
    const rumble = () => { const n = noise(), lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = theme === 'christmas' ? 220 : 160; g.gain.value = theme === 'christmas' ? 0.5 : 0.22; n.connect(lp); lp.connect(g); g.connect(tankBus); nodes.push(n); };
    if (theme === 'vapor') { every(0.5, 2.2, () => ping(tankBus, [880, 1108.7, 1318.5, 1568, 1975.5][(Math.random() * 5) | 0], 2.2, 0.16)); const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.frequency.value = 174.6; g.gain.value = 0.07; l.frequency.value = 0.18; lg.gain.value = 0.05; l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(tankBus); o.start(); l.start(); nodes.push(o, l); }
    else if (theme === 'christmas') { rumble(); every(0.04, 0.35, () => burst(tankBus, 1500 + Math.random() * 3500, 0.03 + Math.random() * 0.05, 0.3 + Math.random() * 0.5)); }
    else if (theme === 'valentine') { every(0.5, 1.6, () => bubble(tankBus, 180 + Math.random() * 260)); every(0.08, 0.5, () => burst(tankBus, 2400 + Math.random() * 1200, 0.04, 0.07)); }
    else { rumble(); every(0.12, 0.9, () => burst(tankBus, 2200 + Math.random() * 3000, 0.025 + Math.random() * 0.03, 0.12 + Math.random() * 0.25)); }
  }
  // 窗外海浪／水流（掛在窗戶上）
  const winBus = ac.createGain(); winBus.gain.value = 1;
  { const n = noise(), lp = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(); lp.type = theme === 'vapor' ? 'bandpass' : 'lowpass'; lp.frequency.value = theme === 'ocean' ? 520 : theme === 'vapor' ? 1400 : theme === 'gothic' ? 380 : 640; g.gain.value = theme === 'ocean' ? 0.55 : 0.4; lfo.frequency.value = 0.11; lg.gain.value = 0.35; lfo.connect(lg); lg.connect(g.gain); lfo.start(); n.connect(lp); lp.connect(g); g.connect(winBus); nodes.push(n, lfo); }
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
  function sleigh() { for (let i = 0; i < 9; i++) setTimeout(() => ping(whaleBus, 2600 + Math.random() * 1600, 0.35, 0.05), i * 70 + Math.random() * 30); }
  function bell() { [196, 392, 590, 784].forEach((f, i) => ping(whaleBus, f, 7 - i, 0.09 / (i + 1))); }
  function glassArp() { [880, 1108.7, 1318.5, 1760].forEach((f, i) => setTimeout(() => ping(whaleBus, f, 2.6, 0.08), i * 200)); }
  function boxPhrase() { [784, 988, 1175, 1568, 1175].forEach((f, i) => setTimeout(() => ping(whaleBus, f, 1.2, 0.07), i * 230)); }
  const EV = { ocean: whale, vapor: glassArp, christmas: sleigh, valentine: boxPhrase, gothic: bell };
  every(theme === 'gothic' ? 22 : 14, theme === 'gothic' ? 44 : 30, () => { if (theme !== 'ocean' && !ambOn) return; (EV[theme] || whale)(); });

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
  const TR = TH.tracks || null; let track = 0, seqI = 0, wait = 0;
  function tone(f, dur, vol, timbre) {
    const t = ac.currentTime + 0.03;
    if (timbre === 'bell' || timbre === 'box') { ping(radioBus, f, dur, vol, 'sine'); return; }
    const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = timbre === 'organ' ? 'sawtooth' : 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = timbre === 'organ' ? 900 : 2200;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (timbre === 'organ' ? 0.08 : 0.012)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(g); g.connect(radioBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function radioTick() {
    if (!radioOn || muted || heldOff) return;
    const t = ac.currentTime + 0.05;
    if (!TR) {
      if (step % 8 === 0) { CH[ci % 4].forEach((f) => note(f, t, 3.6, 0.13)); ci++; }
      if (Math.random() < 0.72) note(SC[(Math.random() * SC.length) | 0] * (Math.random() < 0.25 ? 2 : 1), t, 1.2, 0.16);
      step++; return;
    }
    const tk = TR[track % TR.length];
    if (tk.kind === 'seq') {
      if (wait > 0) { wait--; return; }
      const sq = SEQ[tk.seq], n = sq[seqI % sq.length]; seqI++; wait = n[1] - 1; tone(MID(n[0] + 12), n[1] * 0.22 + 0.5, 0.2, 'box');
      if (seqI % 8 === 1) tone(MID(n[0] - 12), 1.2, 0.09, 'box');
    } else {
      const ch = tk.chords[ci % tk.chords.length], per = tk.kind === 'waltz' ? 3 : 8;
      if (step % per === 0) { ch.forEach((f, i) => tone(f, tk.kind === 'waltz' ? 1.0 : 3.6, i ? 0.07 : 0.12, tk.timbre)); if (tk.kind === 'pad') ci++; else if (step % 12 === 0) ci++; }
      if (tk.kind === 'waltz' && step % 3 !== 0) tone(ch[1 + (step % 3)] * 2, 0.7, 0.09, tk.timbre);
      if (Math.random() < 0.55) tone(tk.scale[(Math.random() * tk.scale.length) | 0], 1.4, 0.12, tk.timbre);
      step++;
    }
  }
  setTempo();
  function setTempo() { clearInterval(rt); timers.delete(rt); const bpm = TR ? TR[track % TR.length].bpm : 125; rt = setInterval(radioTick, Math.round(60000 / bpm * (TR && TR[track % TR.length].kind === 'seq' ? 0.5 : 0.75))); timers.add(rt); }

  const sources = {};
  function attach(name, obj, o) {
    const map = { hero: [tankBus, { refDistance: 2.4, rolloff: 1.1, maxDistance: 60 }], tank: [tankBus, { refDistance: 2.4, rolloff: 1.1, maxDistance: 60 }], window: [winBus, { refDistance: 3, rolloff: 1, maxDistance: 60 }], radio: [radioOut, { refDistance: 2.2, rolloff: 1.2, maxDistance: 60 }] };
    const m = map[name]; if (!m || !obj) return;
    pans.push(W3D.audio.at(obj, m[0], Object.assign({ out: comp }, m[1], o || {})));
    sources[name] = obj;
  }
  function sfx(name, o) {
    if (muted || !started || heldOff) return;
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
      case 'musicbox': [659, 622, 659, 622, 659, 494, 587, 523, 440].forEach((f, i) => { tone(f, null, 0.6, 'sine', 0.06, i * 0.24); tone(f * 2, null, 0.25, 'sine', 0.015, i * 0.24); }); break;   // 音樂盒（給愛麗絲開頭）
      case 'bell': [659, 831, 740, 494].forEach((f, i) => { tone(f / 2, null, 1.6, 'sine', 0.09, i * 0.62); tone(f, null, 0.9, 'sine', 0.03, i * 0.62); }); break;   // 落地大鐘報時
      case 'thunder': ns(1.6, 140, 0.9); ns(2.4, 70, 0.8, 0.2); break;
      case 'whoosh': ns(0.5, 900, 0.2); break;
      case 'door': tone(110, 90, 0.5, 'sawtooth', 0.05); ns(0.4, 400, 0.15); break;
      default: tone(600, 900, 0.1, 'sine', 0.12);
    }
  }
  // iPhone／iPad：聲音要在「使用者的手勢裡」才起得來。start() 第一次常常是開場動畫結束時叫的（不在手勢裡），那一次起不來；
  // 所以起來之前，之後每次真的點畫面都再試一次，起來了就不再聽。這個畫面還沒被點過的時候不去試（試了也只會被擋）。
  const GEST = ['pointerup', 'touchend', 'click', 'keydown'];
  let waking = false;
  const wake = (e) => {
    if (dead || ac.state === 'running' || ac.state === 'closed') { GEST.forEach((t) => window.removeEventListener(t, wake, true)); waking = false; return; }
    if (e && e.isTrusted === false) return;
    if (started && !heldOff && !muted) W3D.audio.resume();
  };
  const resume = () => {
    if (ac.state === 'running') return;
    if (!waking) { waking = true; GEST.forEach((t) => window.addEventListener(t, wake, true)); }
    const ua = navigator.userActivation;
    if (!ua || ua.hasBeenActive) W3D.audio.resume();   // 這個畫面還沒被點過：先不試，等上面那幾個事件
  };
  const api = {
    ok: true, ac,
    start() {
      if (!heldOff) resume();
      if (started) return; started = true;
      const t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted ? 0 : 0.9, t + 1.6);
      bed.gain.setValueAtTime(0, t); bed.gain.linearRampToValueAtTime(ambOn ? 1 : 0, t + 3);
    },
    get started() { return started; },
    setMuted(v) { muted = !!v; const t = ac.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted || !started ? 0 : 0.9, t + 0.4);
      clearTimeout(suspT); if (muted) suspT = setTimeout(() => { if (muted && !dead) { try { ac.state === 'running' && ac.suspend(); } catch (e) { /* 略過 */ } } }, 600); else if (!heldOff && started) resume(); },
    /** 看不到房間（被 App 蓋住、被外殼收起來、分頁在背景）：整個聲音引擎停下來，不只是把音量拉到 0。 */
    suspend() { if (heldOff || dead) return; heldOff = true; clearTimeout(suspT); try { ac.state === 'running' && ac.suspend(); } catch (e) { /* 略過 */ } },
    resume() { if (!heldOff || dead) return; heldOff = false; if (started && !muted) resume(); },
    get suspended() { return heldOff; },
    ambient(on) { ambOn = !!on; const t = ac.currentTime; bed.gain.cancelScheduledValues(t); bed.gain.setValueAtTime(bed.gain.value, t); bed.gain.linearRampToValueAtTime(ambOn && started ? 1 : 0, t + 1.2); },
    radio(on) { radioOn = on === undefined ? !radioOn : !!on; const t = ac.currentTime; radioBus.gain.cancelScheduledValues(t); radioBus.gain.setValueAtTime(radioBus.gain.value, t); radioBus.gain.linearRampToValueAtTime(radioOn ? 1 : 0, t + (radioOn ? 0.6 : 1.4)); return radioOn; },
    get radioOn() { return radioOn; },
    nextTrack() { if (!TR) return null; track = (track + 1) % TR.length; seqI = 0; wait = 0; step = 0; ci = 0; setTempo(); return TR[track].name; },
    attach, sfx,
    dispose() { dead = true; clearTimeout(suspT); try { ac.state === 'running' && ac.suspend(); } catch (e) { /* 略過 */ } GEST.forEach((t) => window.removeEventListener(t, wake, true)); timers.forEach((h) => { clearTimeout(h); clearInterval(h); }); timers.clear(); pans.forEach((p) => p.dispose()); ear.dispose(); nodes.forEach((n) => { try { n.stop && n.stop(); } catch (e) { /* 略過 */ } }); try { master.disconnect(); } catch (e) { /* 略過 */ } }
  };
  return api;
}
