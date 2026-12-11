/* 餘溫桌遊俱樂部 · 大心臟 HEART PANIC —— 音效（os/heart-sfx.js）
 * 一般 <script>：window.HPSfx。全部用 WebAudio 即時合成，不下載音檔；沒有 WebAudio 時所有呼叫都安靜地不做事。
 *   unlock()                    在點擊裡呼叫（iOS 需要）；可重複呼叫
 *   setGroup(g, v)              分組音量 0..1：'sfx' 音效、'amb' 背景心跳
 *   setEnabled(b)               總開關
 *   play(name, { pitch, gain }) 射後不理；未知名稱不做事
 *   heart(on, bpm)              背景心跳（只跟著時間與喊數加快，不會透露下一張牌）
 *   stop()                      全部淡出
 *   NAMES                       shuffle deal flip slap multi miss collect bell pass win tap tick count warn emote
 */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, grp = { sfx: null, amb: null }, GV = { sfx: 1, amb: 0.6 }, on = true, NB = null;
  var hb = { on: false, bpm: 70, next: 0, t: 0 };
  var NAMES = ['shuffle', 'deal', 'flip', 'slap', 'multi', 'miss', 'collect', 'bell', 'pass', 'win', 'tap', 'tick', 'count', 'warn', 'emote', 'perfect'];

  function init() {
    if (ctx || !AC) return ctx;
    try {
      ctx = new AC();
      master = ctx.createDynamicsCompressor(); master.threshold.value = -10; master.ratio.value = 4; master.connect(ctx.destination);
      ['sfx', 'amb'].forEach(function (g) { grp[g] = ctx.createGain(); grp[g].gain.value = GV[g]; grp[g].connect(master); });
      // 一秒白噪音（打擊、刷牌共用）
      NB = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = NB.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function unlock() {
    if (!init()) return;
    try { if (ctx.state !== 'running') ctx.resume(); var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { /* 略過 */ }
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function tone(type, f, t, a, d, peak, out, f2) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    env(g, t, a, peak, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + 0.05);
  }
  function noise(t, d, peak, out, ftype, f, q, f2) {
    var s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = NB; fl.type = ftype || 'bandpass'; fl.frequency.setValueAtTime(f || 2000, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + d); fl.Q.value = q || 1;
    env(g, t, 0.003, peak, d); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
  }
  var SYN = {
    tap: function (t, o, p) { tone('sine', 880 * p, t, 0.004, 0.06, 0.18, o); },
    tick: function (t, o, p) { tone('square', 1500 * p, t, 0.002, 0.03, 0.05, o); },
    shuffle: function (t, o) { for (var i = 0; i < 16; i++) noise(t + i * 0.045 + Math.random() * 0.012, 0.03, 0.22, o, 'bandpass', 3200 + Math.random() * 1500, 1.4); noise(t + 0.78, 0.12, 0.3, o, 'bandpass', 1600, 0.8); },
    deal: function (t, o, p) { noise(t, 0.06, 0.25, o, 'bandpass', 2600 * p, 1.2, 1400 * p); },
    flip: function (t, o, p) { noise(t, 0.05, 0.35, o, 'highpass', 2400 * p, 0.7); tone('triangle', 420 * p, t + 0.01, 0.002, 0.05, 0.22, o, 200 * p); },
    slap: function (t, o, p) { tone('sine', 150 * p, t, 0.002, 0.16, 0.9, o, 55); noise(t, 0.09, 0.8, o, 'bandpass', 1300 * p, 0.6, 500); noise(t, 0.03, 0.5, o, 'highpass', 4200, 0.7); },
    multi: function (t, o, p) { tone('sine', 190 * p, t, 0.002, 0.1, 0.45, o, 70); noise(t, 0.06, 0.4, o, 'bandpass', 1600 * p, 0.7, 700); },
    miss: function (t, o, p) { tone('sawtooth', 330 * p, t, 0.01, 0.16, 0.12, o, 220 * p); tone('sawtooth', 262 * p, t + 0.13, 0.01, 0.24, 0.12, o, 150 * p); },
    collect: function (t, o, p) { noise(t, 0.32, 0.3, o, 'bandpass', 900 * p, 0.9, 3200 * p); tone('sine', 300 * p, t + 0.2, 0.01, 0.15, 0.15, o, 180 * p); },
    bell: function (t, o, p) { [1, 2.76, 5.4, 8.93].forEach(function (k, i) { tone('sine', 1046 * p * k, t + i * 0.002, 0.003, 1.2 / (1 + i * 0.6), 0.22 / (1 + i), o); }); [1, 2.76].forEach(function (k) { tone('sine', 1318 * p * k, t + 0.16, 0.003, 0.9, 0.12, o); }); },
    pass: function (t, o, p) { [523, 659, 784, 1046].forEach(function (f, i) { tone('triangle', f * p, t + i * 0.08, 0.005, 0.35, 0.2, o); }); },
    win: function (t, o, p) { [523, 659, 784, 1046, 784, 1046, 1318].forEach(function (f, i) { tone('triangle', f * p, t + i * 0.11, 0.006, i === 6 ? 0.9 : 0.25, 0.22, o); tone('sine', f * p / 2, t + i * 0.11, 0.006, 0.2, 0.1, o); }); },
    count: function (t, o, p) { tone('sine', 660 * p, t, 0.004, 0.08, 0.1, o); },
    warn: function (t, o, p) { tone('square', 740 * p, t, 0.004, 0.07, 0.08, o); tone('square', 740 * p, t + 0.12, 0.004, 0.07, 0.08, o); },
    emote: function (t, o, p) { tone('sine', 990 * p, t, 0.004, 0.08, 0.14, o, 1320 * p); },
    perfect: function (t, o, p) { tone('sine', 1568 * p, t, 0.004, 0.4, 0.16, o); tone('sine', 2093 * p, t + 0.06, 0.004, 0.5, 0.12, o); }
  };
  function play(name, opts) {
    if (!on || !SYN[name] || !init()) return;
    try {
      if (ctx.state !== 'running') ctx.resume();
      opts = opts || {};
      var g = ctx.createGain(); g.gain.value = opts.gain == null ? 1 : Math.max(0, Math.min(1.5, +opts.gain)); g.connect(grp.sfx);
      SYN[name](ctx.currentTime + 0.005, g, Math.max(0.5, Math.min(2, +opts.pitch || 1)));
      setTimeout(function () { try { g.disconnect(); } catch (e) { /* 略過 */ } }, 2500);
    } catch (e) { /* 略過 */ }
  }
  // 背景心跳：用排程器每 80ms 往前排，速度隨時可改
  var hbT = 0;
  function hbLoop() {
    if (!hb.on || !ctx) { hbT = 0; return; }
    var now = ctx.currentTime;
    while (hb.next < now + 0.25) {
      if (hb.next < now) hb.next = now + 0.02;
      var t = hb.next; tone('sine', 62, t, 0.01, 0.16, 0.5, grp.amb, 44); tone('sine', 58, t + 0.2, 0.01, 0.2, 0.36, grp.amb, 40);
      hb.next += 60 / hb.bpm;
    }
    hbT = setTimeout(hbLoop, 80);
  }
  function heart(v, bpm) {
    if (bpm) hb.bpm = Math.max(50, Math.min(170, +bpm));
    var want = !!v && on;
    if (want && !hb.on) { if (!init()) return; hb.on = true; hb.next = ctx.currentTime + 0.1; if (!hbT) hbLoop(); }
    else if (!want) hb.on = false;
  }
  function setGroup(g, v) { if (!(g in GV)) return; GV[g] = Math.max(0, Math.min(1, +v || 0)); if (grp[g]) try { grp[g].gain.setTargetAtTime(GV[g], ctx.currentTime, 0.05); } catch (e) { /* 略過 */ } }
  function setEnabled(b) { on = !!b; if (!on) heart(false); }
  function stop() { heart(false); if (!ctx) return; try { ['sfx', 'amb'].forEach(function (g) { grp[g].gain.setTargetAtTime(0, ctx.currentTime, 0.04); setTimeout(function () { setGroup(g, GV[g]); }, 400); }); } catch (e) { /* 略過 */ } }

  window.HPSfx = { NAMES: NAMES, unlock: unlock, play: play, heart: heart, setGroup: setGroup, setEnabled: setEnabled, stop: stop };
})();
