/* 餘溫棋藝俱樂部 · 中國象棋 XIANGQI CLUB —— 音效（os/xq-sfx.js）
 * 一般 <script>：window.XQSfx。全部用 WebAudio 即時合成，不下載音檔；沒有 WebAudio 時安靜地不做事。
 *   unlock()（在點擊裡呼叫，iOS 需要）　setEnabled(b)　setVolume(v 0..1)　setKind(k)
 *   kind：guqin 古琴｜wood 木質｜jade 玉石｜ceramic 清脆陶瓷｜electro 電子音（靜音＝關掉音效）
 *   play(name)：select move capture check illegal tick low start win lose draw hint sparkle
 */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, out = null, NB = null, on = true, vol = 0.85, kind = 'wood';
  function init() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC();
      master = ctx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 4; master.connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = vol; out.connect(master);
      NB = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = NB.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function unlock() { if (!init()) return; try { if (ctx.state !== 'running') ctx.resume(); var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { /* 略過 */ } }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(type, f, t, a, d, peak, f2) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    env(g, t, a, peak, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + 0.05);
  }
  function noise(t, d, peak, ftype, f, q, f2) {
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = NB; fl.type = ftype || 'bandpass'; fl.frequency.setValueAtTime(f || 1500, t); fl.Q.value = q || 1;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d);
    env(g, t, 0.003, peak, d); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  function bell(t, f, peak, d) { [1, 2.01, 2.76, 4.07].forEach(function (m, i) { tone('sine', f * m, t, 0.003, d / (1 + i * 0.6), peak / (1 + i * 0.9)); }); }
  // 古琴：撥弦（三角波＋泛音，音高略往下滑）
  function pluck(t, f, peak, d) {
    tone('triangle', f, t, 0.004, d, peak, f * 0.985); tone('sine', f * 2, t, 0.003, d * 0.6, peak * 0.35); tone('sine', f * 3.01, t, 0.002, d * 0.3, peak * 0.12);
    noise(t, 0.02, peak * 0.4, 'bandpass', f * 4, 3);
  }
  var PENTA = [293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784];   // D 宮五聲音階
  // 棋子落在棋盤上：材質決定共鳴
  function knock(t, k, big) {
    var g = big ? 1.35 : 1;
    if (k === 'guqin') { noise(t, 0.035, 0.32 * g, 'bandpass', big ? 800 : 1000, 1.4); pluck(t + 0.005, big ? PENTA[0] / 2 : PENTA[2 + Math.floor(Math.random() * 3)] / 2, 0.07 * g, big ? 1.2 : 0.8); return; }
    if (k === 'jade') { noise(t, 0.02, 0.22 * g, 'highpass', 3000, 1); [2093, 3136, 4186].forEach(function (f, i) { tone('sine', f * (big ? 0.84 : 1), t, 0.002, 0.55 - i * 0.12, 0.06 * g / (1 + i)); }); return; }
    if (k === 'ceramic') { noise(t, 0.03, 0.3 * g, 'bandpass', 2600, 2); tone('sine', 1760, t, 0.002, 0.18, 0.08 * g); tone('sine', 2490, t, 0.002, 0.1, 0.04 * g); return; }
    if (k === 'electro') { tone('sine', big ? 520 : 760, t, 0.004, 0.12, 0.12 * g, big ? 260 : 1200); noise(t, 0.06, 0.06, 'bandpass', 4200, 6); return; }
    // 木質：厚木棋子的「啪」，比西洋棋更實、更低
    noise(t, 0.05, 0.62 * g, 'bandpass', big ? 720 : 950, 1.5); tone('sine', big ? 150 : 185, t, 0.002, 0.1, 0.34 * g, big ? 85 : 105); tone('triangle', 540, t, 0.001, 0.035, 0.07 * g);
  }
  var FX = {
    select: function (t) { if (kind === 'electro') tone('sine', 1320, t, 0.002, 0.05, 0.06); else if (kind === 'guqin') pluck(t, PENTA[4], 0.03, 0.35); else noise(t, 0.02, 0.12, 'bandpass', kind === 'jade' ? 5200 : 2200, 2); },
    move: function (t) { knock(t, kind, false); },
    capture: function (t) { knock(t, kind, true); knock(t + 0.08, kind, false); },
    check: function (t) {
      knock(t, kind, false);
      if (kind === 'electro') { tone('square', 880, t + 0.05, 0.004, 0.18, 0.05); tone('square', 660, t + 0.22, 0.004, 0.22, 0.05); return; }
      // 低沉的鑼聲＋琴弦
      tone('sine', 110, t + 0.03, 0.01, 1.4, 0.16, 98); tone('sine', 220.5, t + 0.03, 0.01, 0.9, 0.06); noise(t + 0.03, 0.4, 0.05, 'bandpass', 600, 0.8);
      if (kind === 'guqin') pluck(t + 0.12, PENTA[1], 0.06, 1.2);
    },
    illegal: function (t) { tone('square', 180, t, 0.002, 0.08, 0.05, 140); },
    tick: function (t) { tone('square', 1500, t, 0.001, 0.02, 0.035); },
    low: function (t) { tone('sine', 988, t, 0.002, 0.12, 0.08); tone('sine', 988, t + 0.16, 0.002, 0.12, 0.08); },
    start: function (t) { if (kind === 'electro') { bell(t, 523, 0.1, 1.2); bell(t + 0.12, 784, 0.08, 1.4); return; } [0, 2, 4].forEach(function (k, i) { pluck(t + i * 0.13, PENTA[k], 0.09, 1.6); }); },
    hint: function (t) { tone('sine', 1046, t, 0.01, 0.4, 0.06); tone('sine', 1568, t + 0.08, 0.01, 0.5, 0.05); },
    sparkle: function (t) { for (var i = 0; i < 6; i++) tone('sine', PENTA[i % 8] * 4, t + i * 0.05, 0.002, 0.45, 0.035); },
    win: function (t) {
      if (kind === 'electro') { [523, 659, 784, 1047, 1319].forEach(function (f, i) { bell(t + i * 0.11, f, 0.12, 1.4); }); return; }
      [0, 1, 2, 4, 5, 7].forEach(function (k, i) { pluck(t + i * 0.12, PENTA[k], 0.1, 1.8); }); tone('sine', 73.4, t, 0.05, 2.2, 0.18);
    },
    lose: function (t) { pluck(t, PENTA[3] / 2, 0.1, 1.6); pluck(t + 0.36, PENTA[1] / 2, 0.09, 1.8); tone('sine', 110, t + 0.3, 0.02, 1.4, 0.08, 98); },
    draw: function (t) { pluck(t, PENTA[2], 0.08, 1.4); pluck(t + 0.2, PENTA[2], 0.07, 1.6); }
  };
  function play(name) {
    if (!on || !init() || !FX[name]) return;
    try { if (ctx.state !== 'running') ctx.resume(); FX[name](ctx.currentTime + 0.01); } catch (e) { /* 略過 */ }
  }
  function setEnabled(b) { on = !!b; if (ctx) out.gain.value = on ? vol : 0; }
  function setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (ctx) out.gain.value = on ? vol : 0; }
  function setKind(k) { kind = k || 'wood'; }
  window.XQSfx = { unlock: unlock, play: play, setEnabled: setEnabled, setVolume: setVolume, setKind: setKind, NAMES: Object.keys(FX) };
})();
