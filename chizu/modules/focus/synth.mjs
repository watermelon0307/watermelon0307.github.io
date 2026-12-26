// 環境音的合成。每一種都當場用雜訊和正弦波做出來，沒有音檔，離線也能放。
//   const make = maker(C); const parts = make.rain(out) → 一串有 stop() 的東西；out 是接出去的節點
export function maker(C) {
  const bufs = {}, R = Math.random, dest = (n, out) => { n.connect(out); return n; };
  function noise(kind) {
    if (bufs[kind]) return bufs[kind]; const n = C.sampleRate * 6, b = C.createBuffer(2, n, C.sampleRate), k = 4000;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let last = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; if (kind === 'white') d[i] = w * 0.5; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } } for (let i = 0; i < k; i++) d[n - k + i] = d[n - k + i] * (1 - i / k) + d[i] * (i / k); }
    return (bufs[kind] = b);
  }
  const loop = (kind, out) => { const s = C.createBufferSource(); s.buffer = noise(kind); s.loop = true; s.loopStart = 4000 / C.sampleRate; s.connect(out); s.start(0, R() * 5); return s; };
  const filter = (type, f, out, q = 0.7) => { const x = C.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return dest(x, out); };
  const vol = (v, out) => { const g = C.createGain(); g.gain.value = v; return dest(g, out); };
  const pan = (p, out) => { if (!C.createStereoPanner) return out; const x = C.createStereoPanner(); x.pan.value = p; return dest(x, out); };
  const side = (out, k = 0.8) => pan((R() * 2 - 1) * k, out);
  const sway = (param, speed, depth) => { const o = C.createOscillator(), g = C.createGain(); o.frequency.value = speed; g.gain.value = depth; o.connect(g).connect(param); o.start(); return o; };
  // 隔一陣子來一次：雨滴、柴火、鳥叫。even 是固定拍子（時鐘、鐵軌）
  const pops = (every, fn, even) => { let t = 0, i = 0; const go = () => { fn(i++); t = setTimeout(go, even ? every : every * (0.2 + R() * 1.8)); }; t = setTimeout(go, even ? 60 : R() * every); return { stop: () => clearTimeout(t) }; };
  const env = (g, t, up, v, len) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(0.0001, t + len); };
  const click = (out, f, len, v, q = 2) => { const s = C.createBufferSource(), g = C.createGain(), t = C.currentTime; s.buffer = noise('white'); g.gain.setValueAtTime(Math.max(0.0001, v), t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(filter('bandpass', f, g, q)); g.connect(out); s.start(t, R() * 5, len + 0.02); };
  const tone = (out, f, len, v, { type = 'sine', to, up = 0.01, at = 0 } = {}) => { const o = C.createOscillator(), g = C.createGain(), t = C.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len * 0.8); env(g, t, up, v, len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05); };
  const swish = (out, f, to, len, v) => { const s = C.createBufferSource(), g = C.createGain(), b = C.createBiquadFilter(), t = C.currentTime; s.buffer = noise('white'); b.type = 'bandpass'; b.Q.value = 0.9; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + len * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g); g.connect(out); s.start(t, R() * 4, len + 0.05); };
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);

  return {
    rain: (o) => [loop('white', filter('lowpass', 5200, filter('highpass', 700, o))), pops(90, () => click(side(o), 1800 + R() * 3000, 0.03, 0.12 * R()))],
    waves: (o) => { const v = vol(0.55, o), f = filter('lowpass', 700, v); return [loop('white', f), sway(v.gain, 0.09, 0.42), sway(f.frequency, 0.09, 380)]; },
    fire: (o) => [loop('brown', filter('lowpass', 420, o)), pops(260, () => click(side(o, 0.5), 900 + R() * 2600, 0.05, 0.5 * R() ** 2))],
    birds: (o) => [loop('white', filter('bandpass', 3200, vol(0.03, o), 0.4)), pops(2300, () => { const p = side(o), f = 2200 + R() * 1900, n = 2 + Math.floor(R() * 4), up = R() < 0.5; for (let i = 0; i < n; i++) tone(p, f * (1 + i * 0.03), 0.09 + R() * 0.06, 0.05 + R() * 0.05, { to: f * (up ? 1.35 : 0.78), at: i * (0.11 + R() * 0.05) }); })],
    cafe: (o) => { const l = [[320, 0.23, -0.4], [520, 0.31, 0.35], [840, 0.17, 0]].flatMap(([f, s, p]) => { const v = vol(0.5, pan(p, o)); return [loop('brown', filter('bandpass', f, v, 1.4)), sway(v.gain, s, 0.24), sway(v.gain, s * 3.7, 0.14)]; }); return [...l, pops(4200, () => { const p = side(o); for (let i = 0; i < 1 + Math.floor(R() * 2); i++) tone(p, 2600 + R() * 1700, 0.22, 0.028, { at: i * 0.09, up: 0.002 }); })]; },
    train: (o) => { const v = vol(0.95, o); return [loop('brown', filter('lowpass', 210, v)), loop('white', filter('bandpass', 620, vol(0.05, o), 0.6)), sway(v.gain, 0.12, 0.12), pops(1500, () => { const p = pan(-0.15, o), q = pan(0.15, o); [[p, 0], [q, 110], [p, 330], [q, 440]].forEach(([x, ms]) => setTimeout(() => click(x, 210, 0.09, 0.32, 1.1), ms)); }, true)]; },
    wind: (o) => { const f = filter('bandpass', 420, o, 1.2); return [loop('white', f), sway(f.frequency, 0.07, 220), sway(o.gain, 0.05, 0.08)]; },
    stream: (o) => { const f = filter('bandpass', 1500, vol(0.55, o), 0.5); return [loop('white', f), sway(f.frequency, 0.6, 260), sway(f.frequency, 0.13, 320), pops(210, () => tone(side(o), 500 + R() * 900, 0.07, 0.03, { to: 900 + R() * 1200 }))]; },
    page: (o) => [pops(11000, () => { const p = side(o, 0.4); swish(p, 1800, 4600, 0.34, 0.24); setTimeout(() => swish(p, 3800, 2200, 0.2, 0.1), 300); })],
    clock: (o) => [pops(1000, (i) => click(pan(0.2, o), i % 2 ? 1700 : 2300, 0.035, 0.22, 5), true)],
    jazz: (o) => {  // ii–V–I–vi，電鋼琴一樣的音色，偶爾掉幾個單音
      const f = filter('lowpass', 1500, o), CH = [[50, 60, 65, 69, 76], [43, 59, 65, 69, 76], [48, 59, 64, 67, 74], [45, 60, 64, 67, 71]]; let c = 0;
      return [loop('white', filter('highpass', 6500, vol(0.012, o))), pops(4600, () => { const l = CH[c++ % 4]; tone(f, hz(l[0] - 12 + 12), 3.4, 0.16, { type: 'triangle', up: 0.02 }); l.slice(1).forEach((n, i) => tone(pan(i % 2 ? 0.3 : -0.3, f), hz(n), 3.8, 0.05, { up: 0.03, at: 0.02 * i })); for (let i = 0; i < 3; i++) if (R() < 0.6) tone(side(f, 0.5), hz(l[1 + Math.floor(R() * 4)] + 12), 1.5, 0.045, { at: 0.9 + i * 0.95 + R() * 0.12, up: 0.012 }); }, true)];
    },
    chime: (o) => [pops(5200, () => { const p = side(o, 0.6), S = [84, 86, 88, 91, 93, 96]; for (let i = 0; i < 1 + Math.floor(R() * 3); i++) { const f = hz(S[Math.floor(R() * 6)]), at = i * (0.18 + R() * 0.3); tone(p, f, 3.2, 0.05, { at, up: 0.004 }); tone(p, f * 2.76, 1.1, 0.012, { at, up: 0.003 }); } })],
    pad: (o) => {
      const f = filter('lowpass', 620, o, 0.8), CH = [[45, 52, 57, 64], [41, 48, 57, 60], [48, 55, 60, 64], [43, 50, 59, 62]], v = [0, 1, 2, 3].map((i) => { const a = C.createOscillator(), b = C.createOscillator(), g = vol(0.075, pan(i % 2 ? 0.4 : -0.4, f)); a.type = 'triangle'; b.type = 'sine'; b.detune.value = 7; a.connect(g); b.connect(g); a.start(); b.start(); return [a, b]; }); let c = 0;
      const to = () => { const l = CH[c++ % 4]; v.forEach((p, i) => p.forEach((x) => x.frequency.setTargetAtTime(hz(l[i]), C.currentTime, c === 1 ? 0.01 : 2.2))); };
      return [...v.flat(), sway(f.frequency, 0.05, 260), pops(16000, to, true), pops(9000, () => tone(side(o), hz([81, 84, 88, 93][Math.floor(R() * 4)]), 4, 0.018, { up: 0.8 }))];
    },
    city: (o) => [loop('brown', filter('lowpass', 300, o)), loop('brown', filter('bandpass', 900, vol(0.22, o), 0.5)), pops(9000, () => { const s = C.createBufferSource(), g = C.createGain(), t = C.currentTime, d = 5 + R() * 3, f = filter('lowpass', 700, g); s.buffer = noise('brown'); s.loop = true; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + d / 2); g.gain.linearRampToValueAtTime(0.0001, t + d); s.connect(f); if (C.createStereoPanner) { const p = C.createStereoPanner(), a = R() < 0.5 ? -0.9 : 0.9; p.pan.setValueAtTime(a, t); p.pan.linearRampToValueAtTime(-a, t + d); g.connect(p).connect(o); } else g.connect(o); s.start(t, R() * 4); s.stop(t + d + 0.1); })],
    bubble: (o) => [loop('brown', filter('lowpass', 260, vol(0.7, o))), pops(720, () => { const p = side(o); for (let i = 0; i < 1 + Math.floor(R() * 4); i++) { const f = 260 + R() * 420; tone(p, f, 0.12, 0.07, { to: f * 2.1, at: i * 0.07, up: 0.006 }); } })],
    brown: (o) => [loop('brown', o)]
  };
}
