/* 紫晶之心的聲音：全部用 WebAudio 現場合成（沒有音檔）
   調性 D♭ 大調五聲音階（D♭ E♭ F A♭ B♭）：水晶的鈴（不協和的泛音）、慢慢湧起的和弦墊、心跳、墨退開的風聲、
   碎裂（一陣細碎的玻璃鈴）、光環點亮（往上掃的光）、穿越（升起來的風與一整個和弦）。
   靜音、被蓋住時：abyss-bridge.js 會把 AudioContext 暫停；這裡只在 context 真的在跑時才排聲音，回來時不會一次全部爆出來。 */
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const PENTA = [73, 75, 77, 80, 82, 85, 87, 89, 92, 94];   // D♭5 … B♭6
const CHORDS = {
  home: [49, 56, 60, 63, 65],    // D♭maj9
  rel: [46, 53, 56, 60, 61],     // B♭m9
  lift: [42, 49, 53, 58, 60],    // G♭maj7(#11)
  sus: [44, 51, 56, 58, 61],     // A♭sus
};
const CYCLE = ['home', 'rel', 'lift', 'sus'];

export function createAudio() {
  let ctx = null, master = null, bus = null, send = null, amb = null, noiseBuf = null;
  let muted = false, startedAt = 0, voices = 0, cardN = 0;
  let ambOn = false, ambT = 0, ambNext = 0, ambPad = 0, ambI = 0;
  const VOL = 0.82;

  function impulse(c, sec, decay) {
    const n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n, w = Math.random() * 2 - 1;
        lp += (w - lp) * (0.32 + 0.5 * (1 - k));   // 尾巴越來越暗
        d[i] = lp * Math.pow(1 - k, decay) * (i < 90 ? i / 90 : 1);
      }
    }
    return b;
  }
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { ctx = null; return null; } }
    master = ctx.createGain(); master.gain.value = muted ? 0 : VOL;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 16; comp.ratio.value = 3.2; comp.attack.value = 0.005; comp.release.value = 0.3;
    master.connect(comp); comp.connect(ctx.destination);
    const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 3.2, 2.6);
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    rev.connect(wet); wet.connect(master);
    bus = ctx.createGain(); bus.gain.value = 0.78; bus.connect(master);
    send = ctx.createGain(); send.gain.value = 1; send.connect(rev);
    amb = ctx.createGain(); amb.gain.value = 0; amb.connect(bus); amb.connect(send);
    const n = Math.floor(ctx.sampleRate * 2);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  // 只有 context 真的在跑（或剛按下去、正在解鎖）才排聲音
  function live() { return !!ctx && !muted && (ctx.state === 'running' || performance.now() - startedAt < 700); }
  function out(dest, pan, wetAmt) {   // 一個聲音的出口：左右位置＋乾／濕
    const g = ctx.createGain();
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
    const dry = ctx.createGain(); dry.gain.value = 1 - wetAmt * 0.5; node.connect(dry); dry.connect(dest || bus);
    const wv = ctx.createGain(); wv.gain.value = wetAmt; node.connect(wv); wv.connect(send);
    return g;
  }
  function track(o, end) { voices++; o.onended = () => { voices--; }; o.start(Math.max(0, end[0])); o.stop(end[1]); }

  // 水晶鈴：不協和的泛音，高的散得快
  const BELL = [[1, 1, 1], [2.0, 0.28, 0.55], [2.76, 0.38, 0.45], [5.4, 0.16, 0.28], [8.93, 0.08, 0.16]];
  const GLASS = [[1, 1, 1], [2.32, 0.4, 0.5], [4.25, 0.18, 0.3]];
  function bell(m, t, vel = 0.3, dur = 2.6, pan = 0, kind = BELL, wetAmt = 0.55, dest = null) {
    if (voices > 90) return;
    const f = typeof m === 'number' && m < 200 ? mtof(m) : m;
    const o = out(dest, pan, wetAmt);
    kind.forEach(([r, a, dk]) => {
      const fr = f * r;
      if (fr > ctx.sampleRate * 0.45) return;
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = fr;
      const d = dur * dk;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(g); g.connect(o);
      track(osc, [t, t + d + 0.05]);
    });
  }
  // 和弦墊：三角波（每音兩支、微微走音）過低通，慢慢湧起、慢慢退
  function pad(notes, t, dur, vel = 0.07, dest = null, bright = 1) {
    if (voices > 80) return;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6;
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1500 * bright, t + dur * 0.42); lp.frequency.linearRampToValueAtTime(420, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + Math.min(1.8, dur * 0.36)); g.gain.setValueAtTime(vel, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur);
    lp.connect(g);
    const o = out(dest, 0, 0.7); g.connect(o);
    notes.forEach((m, i) => {
      [-6, 6].forEach((c) => {
        const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = mtof(m); osc.detune.value = c + (i % 2 ? 2 : -2);
        const v = ctx.createGain(); v.gain.value = 1 / (notes.length * 1.6);
        osc.connect(v); v.connect(lp);
        track(osc, [t, t + dur + 0.05]);
      });
    });
  }
  // 心跳：一長一短（低頻加一個泛音，手機喇叭也聽得到）
  function thump(t, vel = 0.7) {
    [[0, 1], [0.25, 0.62]].forEach(([dt, k]) => {
      const t0 = t + dt, o = out(null, 0, 0.15);
      [[1, 1], [2, 0.38]].forEach(([r, a]) => {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(68 * r, t0); osc.frequency.exponentialRampToValueAtTime(37 * r, t0 + 0.2);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vel * k * a, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
        osc.connect(g); g.connect(o);
        track(osc, [t0, t0 + 0.4]);
      });
    });
  }
  // 濾過的噪音：風、墨、掃過去的光
  function noise(t, dur, f0, f1, vel, q = 1.2, type = 'bandpass', pan = 0, wetAmt = 0.45, attack = 0.5) {
    if (voices > 90) return;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + dur * attack); g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(f); f.connect(g); g.connect(out(null, pan, wetAmt));
    voices++; src.onended = () => { voices--; };
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  }
  function tick(t, vel = 0.12, hp = 3500) {   // 很短的「喀」
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = ctx.createGain(); g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(f); f.connect(g); g.connect(out(null, (Math.random() - 0.5) * 0.6, 0.35));
    voices++; src.onended = () => { voices--; };
    src.start(t, Math.random() * 1.8); src.stop(t + 0.05);
  }
  function sub(t, f0, f1, dur, vel) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(out(null, 0, 0.2));
    track(osc, [t, t + dur + 0.05]);
  }
  function gliss(t, m0, m1, dur, vel) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(mtof(m0), t); osc.frequency.exponentialRampToValueAtTime(mtof(m1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    osc.connect(g); g.connect(out(null, 0, 0.8));
    track(osc, [t, t + dur + 0.05]);
  }
  const R = (a, b) => a + Math.random() * (b - a);

  // ---------- 時間點 → 聲音 ----------
  const CUES = {
    beat: (t) => thump(t, 0.75),
    reveal: (t) => {
      noise(t, 2.2, 180, 1100, 0.2, 0.9, 'bandpass', 0, 0.6, 0.55);
      pad(CHORDS.home, t + 0.1, 7.5, 0.085);
      bell(61, t + 0.3, 0.16, 5, 0);
    },
    assemble: (t) => {
      [0, 1, 2, 3, 4, 5, 6].forEach((i) => bell(PENTA[(i * 3) % PENTA.length] + 12, t + i * 0.07 + R(0, 0.02), 0.05 + i * 0.008, 1.4, R(-0.7, 0.7), GLASS, 0.6));
      bell(85, t + 0.62, 0.17, 3.6, 0); bell(92, t + 0.66, 0.09, 3.2, 0.2);
    },
    card: (t) => {
      const i = cardN++ % PENTA.length;
      noise(t, 0.09, 2400, 1400, 0.05, 1.4, 'bandpass', R(-0.5, 0.5), 0.3, 0.2);
      bell(PENTA[i], t + 0.02, 0.11, 2.2, ((i / PENTA.length) - 0.5) * 1.2);
    },
    crack: (t) => {
      [0, 0.09, 0.2, 0.34, 0.47, 0.58, 0.66].forEach((d, i) => tick(t + d, 0.06 + i * 0.03, 2800 + i * 300));
      noise(t, 0.75, 900, 2600, 0.07, 6, 'bandpass', 0, 0.3, 0.9);
      bell(3700, t, 0.025, 0.8, 0, [[1, 1, 1]], 0.2);
    },
    shatter: (t) => {
      noise(t, 0.9, 9000, 2400, 0.42, 0.5, 'highpass', 0, 0.5, 0.02);
      sub(t, 92, 30, 0.9, 0.55);
      for (let i = 0; i < 26; i++) {
        const d = Math.pow(Math.random(), 1.8) * 1.5;
        bell(R(1600, 6200), t + d, R(0.03, 0.1) * (1 - d / 1.8), R(0.4, 1.1), R(-0.9, 0.9), GLASS, 0.5);
      }
      pad(CHORDS.lift, t + 0.25, 6.5, 0.08, null, 1.2);
    },
    ignite: (t) => {
      noise(t, 1.4, 260, 3400, 0.13, 2.8, 'bandpass', 0, 0.7, 0.75);
      [0, 1, 2, 3, 4, 5].forEach((i) => bell(PENTA[i * 2 % PENTA.length] + (i > 2 ? 12 : 0), t + 0.5 + i * 0.11, 0.07, 2.6, (i / 5 - 0.5) * 1.4));
    },
    cards: (t) => { for (let i = 0; i < 10; i++) bell(PENTA[i], t + i * 0.085, 0.075, 2.2, (i / 9 - 0.5) * 1.4); },
    passage: (t) => {
      noise(t, 1.6, 220, 6500, 0.3, 1.1, 'bandpass', 0, 0.6, 0.9);
      gliss(t, 61, 85, 1.45, 0.05);
      // 到了：一整個和弦（鈴＋墊）
      const b = t + 1.35;
      [49, 56, 61, 65, 68, 73, 77, 80].forEach((m, i) => bell(m + 12, b + i * 0.018, 0.12 - i * 0.008, 4.6, (i / 7 - 0.5) * 1.2));
      pad(CHORDS.home, b - 0.2, 6, 0.1, null, 1.3);
      sub(b, 70, 40, 1.2, 0.3);
    },
    open: (t) => { bell(80, t, 0.13, 2.4, 0); bell(85, t + 0.09, 0.12, 2.8, 0.1); noise(t, 0.5, 600, 3200, 0.08, 1, 'bandpass', 0, 0.5, 0.4); },
    heart: (t) => { thump(t, 0.6); bell(73, t + 0.02, 0.08, 3, 0); },
    hover: (t) => bell(PENTA[(Math.random() * PENTA.length) | 0] + 12, t, 0.03, 0.6, 0, GLASS, 0.4),
    touch: (t, o) => {
      const x = o && typeof o.x === 'number' ? o.x : Math.random();
      const i = Math.max(0, Math.min(PENTA.length - 1, Math.round(x * (PENTA.length - 1))));
      bell(PENTA[i], t, 0.085, 2.4, (x - 0.5) * 1.2);
    },
  };

  // ---------- 歡迎畫面的背景：稀疏的鈴＋慢慢換的和弦 ----------
  function ambTick() {
    if (!ambOn || !live()) return;
    const now = ctx.currentTime;
    if (now + 0.4 >= ambPad) {
      const t = Math.max(now + 0.05, ambPad);
      pad(CHORDS[CYCLE[ambI++ % CYCLE.length]], t, 11, 0.045, amb, 0.8);
      ambPad = t + 8.5;
    }
    if (now + 0.4 >= ambNext) {
      const t = Math.max(now + 0.05, ambNext);
      bell(PENTA[(Math.random() * PENTA.length) | 0] + (Math.random() < 0.3 ? 12 : 0), t, R(0.035, 0.07), 3.6, R(-0.8, 0.8), BELL, 0.7, amb);
      if (Math.random() < 0.35) bell(PENTA[(Math.random() * PENTA.length) | 0], t + R(0.12, 0.3), 0.03, 3.2, R(-0.8, 0.8), BELL, 0.7, amb);
      ambNext = t + R(1.8, 4.2);
    }
  }

  function ambRun(on) {
    const t = ctx.currentTime;
    amb.gain.cancelScheduledValues(t); amb.gain.setValueAtTime(amb.gain.value, t); amb.gain.linearRampToValueAtTime(on ? 1 : 0, t + (on ? 1.2 : 0.8));
    clearInterval(ambT); ambT = 0;
    if (on) { ambNext = t + 0.8; ambPad = t + 0.2; ambT = setInterval(ambTick, 200); }
  }

  return {
    /** 第一次碰到畫面時呼叫（iOS 要在手勢裡打開聲音） */
    start() {
      if (!ensure()) return;
      startedAt = performance.now();
      if (ctx.state !== 'running' && !muted) { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 略過 */ } }
      if (ambOn && !ambT) ambRun(true);
    },
    mute(v) {
      muted = !!v;
      if (!ctx) return;
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted ? 0 : VOL, t + 0.25);
      if (!muted && ctx.state !== 'running') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 略過 */ } }
    },
    cue(k, o) {
      const f = CUES[k];
      if (!f || !live()) return;
      try { f(ctx.currentTime + 0.02, o); } catch (e) { /* 聲音出錯不影響畫面 */ }
    },
    ambient(on) {
      if (on === ambOn) return;
      ambOn = on;
      if (ctx) ambRun(on);
    },
    get running() { return !!ctx && ctx.state === 'running'; },
  };
}
