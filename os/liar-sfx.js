/* 餘溫桌遊俱樂部 · 謊言公館 LIAR'S MANOR —— 音效（os/liar-sfx.js）
 * 一般 <script>：window.LMSfx。全部用 WebAudio 即時合成，不下載音檔；沒有 WebAudio 時安靜地不做事。
 *   unlock()  在點擊裡呼叫（iOS 需要）　setEnabled(b)　setVolume(v 0..1)　hush(on) 揭穿時背景瞬間安靜
 *   play(name) deal place select bell liar truth morph candle shatter crystal out win tick tap whoosh
 *   amb(on, kind) 背景低鳴（午夜公館的低音弦；kind＝sun｜moon｜star 換音色）
 */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, sfx = null, ambG = null, NB = null, on = true, vol = 0.85, ambNodes = [], ambOn = false;
  function init() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC();
      master = ctx.createDynamicsCompressor(); master.threshold.value = -12; master.ratio.value = 4; master.connect(ctx.destination);
      sfx = ctx.createGain(); sfx.gain.value = vol; sfx.connect(master);
      ambG = ctx.createGain(); ambG.gain.value = 0; ambG.connect(master);
      NB = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = NB.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function unlock() { if (!init()) return; try { if (ctx.state !== 'running') ctx.resume(); var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { /* 略過 */ } }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(type, f, t, a, d, peak, f2, out) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    env(g, t, a, peak, d); o.connect(g); g.connect(out || sfx); o.start(t); o.stop(t + a + d + 0.05);
  }
  function noise(t, d, peak, ftype, f, q, f2) {
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = NB; fl.type = ftype || 'bandpass'; fl.frequency.setValueAtTime(f || 1500, t); fl.Q.value = q || 1;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
    env(g, t, 0.004, peak, d); s.connect(fl); fl.connect(g); g.connect(sfx); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  // 鐘：幾個不成倍數的泛音
  function bell(t, f, peak, d) { [1, 2.01, 2.76, 4.07, 5.4].forEach(function (m, i) { tone('sine', f * m, t, 0.004, d / (1 + i * 0.6), peak / (1 + i * 0.9)); }); }
  var FX = {
    deal: function (t) { noise(t, 0.09, 0.22, 'highpass', 2600, 0.7, 5200); },
    place: function (t) { noise(t, 0.05, 0.35, 'bandpass', 900, 1.2); tone('sine', 180, t, 0.003, 0.08, 0.25, 90); },
    select: function (t) { tone('triangle', 880, t, 0.003, 0.06, 0.12); },
    tap: function (t) { tone('sine', 660, t, 0.002, 0.05, 0.1); },
    tick: function (t) { tone('square', 1400, t, 0.001, 0.025, 0.05); },
    whoosh: function (t) { noise(t, 0.35, 0.16, 'bandpass', 500, 0.8, 3000); },
    bell: function (t) { bell(t, 98, 0.5, 3.2); bell(t + 0.02, 196, 0.18, 2.4); },
    liar: function (t) {
      // 印章落下＋玻璃碎裂
      tone('sine', 120, t, 0.002, 0.25, 0.9, 40); noise(t, 0.08, 0.6, 'lowpass', 900, 0.7);
      for (var i = 0; i < 9; i++) { var tt = t + 0.04 + Math.random() * 0.22; noise(tt, 0.05 + Math.random() * 0.12, 0.25, 'highpass', 3000 + Math.random() * 4000, 3); tone('sine', 2500 + Math.random() * 3500, tt, 0.001, 0.12, 0.06); }
      tone('sawtooth', 220, t + 0.02, 0.01, 0.5, 0.12, 110);
    },
    truth: function (t) { bell(t, 784, 0.32, 1.8); bell(t + 0.12, 1175, 0.2, 1.6); },
    morph: function (t) { for (var i = 0; i < 6; i++) tone('sine', 600 + i * 180, t + i * 0.05, 0.02, 0.3, 0.07); noise(t, 0.6, 0.08, 'bandpass', 1200, 4, 5000); },
    candle: function (t) { noise(t, 0.35, 0.3, 'lowpass', 700, 0.6, 200); tone('sine', 300, t, 0.01, 0.3, 0.08, 120); },
    shatter: function (t) { for (var i = 0; i < 12; i++) { var tt = t + Math.random() * 0.25; noise(tt, 0.08, 0.2, 'highpass', 4000, 2); } tone('triangle', 1800, t, 0.002, 0.4, 0.1, 600); },
    crystal: function (t) { for (var i = 0; i < 5; i++) tone('sine', 2200 + i * 450, t + i * 0.03, 0.002, 0.5, 0.08); noise(t, 0.3, 0.15, 'highpass', 5000, 1); },
    out: function (t) { tone('sine', 220, t, 0.02, 1.2, 0.2, 110); tone('sine', 165, t + 0.25, 0.02, 1.4, 0.16, 82); },
    win: function (t) { [523, 659, 784, 1047, 1319].forEach(function (f, i) { bell(t + i * 0.11, f, 0.16, 1.4); }); tone('sine', 131, t, 0.05, 2.2, 0.25); }
  };
  function play(name) {
    if (!on || !init() || !FX[name]) return;
    try { if (ctx.state !== 'running') ctx.resume(); FX[name](ctx.currentTime + 0.01); } catch (e) { /* 略過 */ }
  }
  // 背景低鳴：兩個低音慢慢起伏（不帶任何遊戲資訊）
  var AMB = { manor: [55, 82.4], sun: [65.4, 98], moon: [55, 73.4], star: [61.7, 92.5] };
  function amb(onOff, kind) {
    if (!init()) return;
    var t = ctx.currentTime;
    ambNodes.forEach(function (n) { try { n.stop(t + 1.2); } catch (e) { /* 略過 */ } });
    ambNodes = []; ambOn = !!onOff;
    ambG.gain.cancelScheduledValues(t); ambG.gain.setTargetAtTime(onOff && on ? 0.05 * vol : 0, t, 0.6);
    if (!onOff) return;
    (AMB[kind] || AMB.manor).forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = i ? 'triangle' : 'sine'; o.frequency.value = f; g.gain.value = i ? 0.35 : 0.6;
      l.frequency.value = 0.07 + i * 0.05; lg.gain.value = 0.25; l.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(ambG); o.start(t); l.start(t); ambNodes.push(o, l);
    });
  }
  function hush(h) { if (!ctx) return; var t = ctx.currentTime; ambG.gain.cancelScheduledValues(t); ambG.gain.setTargetAtTime(h || !ambOn || !on ? 0 : 0.05 * vol, t, h ? 0.02 : 0.8); }
  function setEnabled(b) { on = !!b; if (ctx) { sfx.gain.value = on ? vol : 0; hush(false); } }
  function setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (ctx) { sfx.gain.value = on ? vol : 0; hush(false); } }
  window.LMSfx = { unlock: unlock, play: play, amb: amb, hush: hush, setEnabled: setEnabled, setVolume: setVolume, NAMES: Object.keys(FX) };
})();
