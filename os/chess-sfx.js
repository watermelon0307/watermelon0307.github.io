/* 餘溫棋藝俱樂部 · 西洋棋 CHESS CLUB —— 音效（os/chess-sfx.js）
 * 一般 <script>：window.CCSfx。全部用 WebAudio 即時合成，不下載音檔；沒有 WebAudio 時安靜地不做事。
 *   unlock()（在點擊裡呼叫，iOS 需要）　setEnabled(b)　setVolume(v 0..1)　setKind(k)
 *   kind：wood 木頭（胡桃木）｜crystal 水晶玻璃（薔薇、星月）｜stone 石材（教堂）｜holo 全息（新霓市）｜porcelain 瓷（白兔）
 *   play(name)：select move capture castle check promote illegal tick low start win lose draw hint sparkle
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
  // 棋子落在棋盤上的一聲：材質決定共鳴
  function knock(t, k, big) {
    var g = big ? 1.35 : 1;
    if (k === 'crystal') { noise(t, 0.025, 0.25 * g, 'highpass', 3500, 1); [2637, 3520, 4699].forEach(function (f, i) { tone('sine', f * (big ? 0.84 : 1), t, 0.002, 0.45 - i * 0.1, 0.07 * g / (1 + i)); }); return; }
    if (k === 'stone') { noise(t, 0.05, 0.45 * g, 'bandpass', 1700, 1.4); tone('sine', 420, t, 0.002, 0.07, 0.18 * g, 300); return; }
    if (k === 'holo') { tone('sine', big ? 520 : 760, t, 0.004, 0.12, 0.12 * g, big ? 260 : 1200); noise(t, 0.06, 0.06, 'bandpass', 4200, 6); return; }
    if (k === 'porcelain') { noise(t, 0.03, 0.3 * g, 'bandpass', 2600, 2); tone('sine', 1760, t, 0.002, 0.16, 0.08 * g); tone('sine', 2490, t, 0.002, 0.1, 0.04 * g); return; }
    // 木頭：短促的敲擊＋一點空心的低頻
    noise(t, 0.04, 0.5 * g, 'bandpass', big ? 900 : 1150, 1.6); tone('sine', big ? 170 : 210, t, 0.002, 0.09, 0.3 * g, big ? 95 : 120); tone('triangle', 620, t, 0.001, 0.03, 0.06 * g);
  }
  var FX = {
    select: function (t) { if (kind === 'holo') tone('sine', 1320, t, 0.002, 0.05, 0.06); else noise(t, 0.02, 0.12, 'bandpass', kind === 'crystal' ? 5200 : 2400, 2); },
    move: function (t) { knock(t, kind, false); },
    capture: function (t) { knock(t, kind, true); knock(t + 0.07, kind, false); if (kind === 'crystal') { for (var i = 0; i < 5; i++) noise(t + 0.03 + Math.random() * 0.12, 0.05, 0.08, 'highpass', 5000, 2); } },
    castle: function (t) { knock(t, kind, false); knock(t + 0.13, kind, false); },
    check: function (t) { knock(t, kind, false); tone('sine', 880, t + 0.04, 0.005, 0.35, 0.09); tone('sine', 1318, t + 0.04, 0.005, 0.3, 0.05); },
    promote: function (t) { knock(t, kind, false); [784, 988, 1175, 1568].forEach(function (f, i) { tone('sine', f, t + 0.06 + i * 0.06, 0.004, 0.5, 0.07); }); },
    illegal: function (t) { tone('square', 180, t, 0.002, 0.08, 0.05, 140); },
    tick: function (t) { tone('square', 1500, t, 0.001, 0.02, 0.035); },
    low: function (t) { tone('sine', 988, t, 0.002, 0.12, 0.08); tone('sine', 988, t + 0.16, 0.002, 0.12, 0.08); },
    start: function (t) { bell(t, 523, 0.12, 1.4); bell(t + 0.12, 784, 0.1, 1.6); },
    hint: function (t) { tone('sine', 1046, t, 0.01, 0.4, 0.06); tone('sine', 1568, t + 0.08, 0.01, 0.5, 0.05); },
    sparkle: function (t) { for (var i = 0; i < 6; i++) tone('sine', 2093 + i * 310, t + i * 0.04, 0.002, 0.4, 0.04); },
    win: function (t) { [523, 659, 784, 1047, 1319].forEach(function (f, i) { bell(t + i * 0.11, f, 0.13, 1.4); }); tone('sine', 131, t, 0.05, 2, 0.2); },
    lose: function (t) { tone('sine', 330, t, 0.02, 0.9, 0.12, 247); tone('sine', 247, t + 0.3, 0.02, 1.2, 0.1, 185); },
    draw: function (t) { bell(t, 392, 0.1, 1.2); bell(t + 0.18, 392, 0.08, 1.4); }
  };
  function play(name) {
    if (!on || !init() || !FX[name]) return;
    try { if (ctx.state !== 'running') ctx.resume(); FX[name](ctx.currentTime + 0.01); } catch (e) { /* 略過 */ }
  }
  function setEnabled(b) { on = !!b; if (ctx) out.gain.value = on ? vol : 0; }
  function setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); if (ctx) out.gain.value = on ? vol : 0; }
  function setKind(k) { kind = k || 'wood'; }
  window.CCSfx = { unlock: unlock, play: play, setEnabled: setEnabled, setVolume: setVolume, setKind: setKind, NAMES: Object.keys(FX) };
})();
