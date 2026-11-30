/* 餘溫・狼人殺 — 音效（全部用 Web Audio 即時合成，沒有外部音檔）
 * WWSfx.play(name)：flip 翻牌、shuffle 洗牌、deal 發牌、night 入夜（燭火熄滅）、dawn 天亮、vote 投票卡落桌、tie 平票雙重鐘聲、
 *   badge 警徽、death 出局鐘聲、shot 槍聲、select 選取、tick 倒數、speak 發言提示、reveal 查驗結果、win_good／win_wolf／draw 結算
 * WWSfx.volume(0~1)、WWSfx.mute(bool)；第一次點擊時解鎖 AudioContext。
 */
(function () {
  'use strict';
  var ctx = null, master = null, vol = 0.7, muted = false, noiseBuf = null;
  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = muted ? 0 : vol; master.connect(ctx.destination);
      var len = ctx.sampleRate * 1.5; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function unlock() { var c = ensure(); if (c && c.state === 'suspended') c.resume().catch(function () {}); }
  document.addEventListener('pointerdown', unlock, { capture: true, passive: true });

  function env(g, t, a, peak, dec, sus) {
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + dec);
  }
  function tone(freq, t, dur, type, peak, opts) {
    opts = opts || {};
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (opts.glide) o.frequency.exponentialRampToValueAtTime(opts.glide, t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    env(g, t, opts.a || 0.008, peak || 0.2, dur);
    var out = g;
    if (opts.lp) { var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lp; g.connect(f); out = f; }
    o.connect(g); out.connect(opts.dest || master);
    o.start(t); o.stop(t + (opts.a || 0.008) + dur + 0.05);
  }
  function noise(t, dur, peak, type, freq, q, opts) {
    opts = opts || {};
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq || 2000, t); f.Q.value = q || 1;
    if (opts.sweep) f.frequency.exponentialRampToValueAtTime(opts.sweep, t + dur);
    var g = ctx.createGain(); env(g, t, opts.a || 0.004, peak || 0.2, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.1);
  }
  function bell(freq, t, peak, dur) {
    [1, 2.76, 5.4, 8.93].forEach(function (m, i) { tone(freq * m, t, (dur || 2.2) / (1 + i * 0.6), 'sine', (peak || 0.12) / (1 + i * 1.4)); });
  }
  var S = {
    flip: function (t) { noise(t, 0.09, 0.22, 'highpass', 2200, 0.7); noise(t + 0.03, 0.12, 0.12, 'bandpass', 900, 0.8); tone(1760, t + 0.05, 0.4, 'sine', 0.035); },
    shuffle: function (t) { for (var i = 0; i < 9; i++) noise(t + i * 0.055 + Math.random() * 0.02, 0.05, 0.12, 'bandpass', 2600 + Math.random() * 1400, 1.2); tone(98, t, 0.5, 'sine', 0.06); },
    deal: function (t) { noise(t, 0.07, 0.14, 'highpass', 3000, 0.7); },
    select: function (t) { tone(1320, t, 0.12, 'triangle', 0.05); },
    tick: function (t) { tone(2100, t, 0.04, 'square', 0.02, { lp: 3000 }); },
    speak: function (t) { tone(880, t, 0.18, 'sine', 0.04); tone(1320, t + 0.06, 0.2, 'sine', 0.025); },
    night: function (t) {
      noise(t, 0.5, 0.12, 'lowpass', 1200, 0.6, { sweep: 180 });   // 吹熄燭火
      tone(110, t + 0.2, 2.4, 'sine', 0.09, { a: 0.6 }); tone(164.8, t + 0.25, 2.2, 'sine', 0.05, { a: 0.7 });
      tone(73.4, t + 0.3, 2.8, 'triangle', 0.05, { a: 0.8, lp: 400 });
    },
    dawn: function (t) {
      noise(t, 1.6, 0.04, 'bandpass', 600, 0.4, { a: 0.6, sweep: 1400 });   // 晨風
      [261.6, 329.6, 392, 523.3].forEach(function (f, i) { tone(f, t + i * 0.12, 2.2, 'sine', 0.05, { a: 0.4 }); });
      bell(1046.5, t + 0.5, 0.04, 1.6);
    },
    vote: function (t) { tone(140, t, 0.16, 'sine', 0.22, { glide: 70 }); noise(t, 0.05, 0.16, 'bandpass', 1800, 2); },
    tie: function (t) { bell(784, t, 0.12, 1.4); bell(784, t + 0.42, 0.12, 1.8); },
    badge: function (t) { tone(1568, t, 0.5, 'triangle', 0.06); tone(2093, t + 0.02, 0.4, 'sine', 0.05); [392, 523.3, 659.3].forEach(function (f) { tone(f, t + 0.08, 0.7, 'sawtooth', 0.025, { lp: 1800 }); }); },
    death: function (t) { bell(196, t, 0.16, 3); tone(98, t, 2.4, 'sine', 0.08, { a: 0.02 }); },
    shot: function (t) { noise(t, 0.35, 0.5, 'lowpass', 1800, 0.6, { sweep: 120 }); tone(70, t, 0.4, 'sine', 0.3, { glide: 40 }); },
    reveal: function (t) { [659.3, 830.6, 987.8].forEach(function (f, i) { tone(f, t + i * 0.07, 0.9, 'sine', 0.05); }); },
    win_good: function (t) { [392, 493.9, 587.3, 784].forEach(function (f, i) { tone(f, t + i * 0.16, 1.6, 'triangle', 0.07, { lp: 2400 }); }); bell(1568, t + 0.7, 0.05, 2); },
    win_wolf: function (t) { [220, 261.6, 329.6].forEach(function (f, i) { tone(f, t + i * 0.2, 2.2, 'sawtooth', 0.05, { lp: 900 }); }); noise(t + 0.4, 1.4, 0.06, 'bandpass', 300, 3, { a: 0.3, sweep: 700 }); tone(55, t, 2.6, 'sine', 0.12, { a: 0.3 }); },
    draw: function (t) { bell(523.3, t, 0.08, 2); bell(493.9, t + 0.5, 0.08, 2.4); }
  };
  window.WWSfx = {
    play: function (name) {
      if (muted || !S[name]) return;
      var c = ensure(); if (!c) return;
      if (c.state === 'suspended') { c.resume().catch(function () {}); }
      try { S[name](c.currentTime + 0.02); } catch (e) { /* 略過 */ }
    },
    volume: function (v) { if (v != null) { vol = Math.max(0, Math.min(1, +v)); if (master) master.gain.value = muted ? 0 : vol; } return vol; },
    mute: function (m) { if (m != null) { muted = !!m; if (master) master.gain.value = muted ? 0 : vol; } return muted; },
    unlock: unlock
  };
})();
