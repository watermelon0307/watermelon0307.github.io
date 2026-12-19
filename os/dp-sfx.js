/* 傳話遊戲・音效（os/dp-sfx.js）
 * 一般 <script>：window.DPSfx。全部用 WebAudio 即時合成（振盪器、噪音、濾波、包絡），不下載音檔、不連網路；
 * 沒有 WebAudio 時所有呼叫都安靜地什麼都不做。音色方向：文具、紙張、木頭鈴，柔和不刺耳。
 *
 *   DPSfx.unlock()              在使用者手勢裡呼叫（iOS 要先喚醒 AudioContext）；可以重複叫
 *   DPSfx.play(name, { gain, pitch })   射後不理；不認得的名字不做事、不丟例外
 *   DPSfx.setVolume(0..1)／setEnabled(bool)／enabled()／volume()
 *   DPSfx.NAMES
 */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, dest = null, noiseBuf = null, vol = 0.7, on = true, lastDraw = 0;
  var NAMES = ['tap', 'tool', 'draw', 'undo', 'page', 'submit', 'tick', 'timeup', 'correct', 'close', 'wrong', 'join', 'reveal', 'react', 'win', 'choose', 'hint', 'start'];

  function ensure() {
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (e) { ctx = null; return null; }
      master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
      var n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      noiseBuf = b;
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* 略過 */ } }
    return ctx;
  }
  function unlock() {
    var c = ensure(); if (!c) return;
    try { var s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(master); s.start(0); } catch (e) { /* 略過 */ }
  }
  // 包絡：a 起音、h 持續、r 釋放（秒）
  function env(g, t, peak, a, h, r) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.max(0.002, a));
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + h);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + h + r);
  }
  function tone(t, freq, o) {
    o = o || {};
    var c = ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || 0.12));
    env(g, t, o.gain || 0.3, o.a || 0.005, o.h || 0, o.r || 0.25);
    osc.connect(g);
    if (o.filter) { var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.filter; g.connect(f); f.connect(dest || master); } else g.connect(dest || master);
    osc.start(t); osc.stop(t + (o.a || 0.005) + (o.h || 0) + (o.r || 0.25) + 0.05);
  }
  function noise(t, o) {
    o = o || {};
    var c = ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf; s.playbackRate.value = o.rate || 1;
    f.type = o.ftype || 'bandpass'; f.frequency.setValueAtTime(o.freq || 2000, t); f.Q.value = o.q || 1;
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || 0.2));
    env(g, t, o.gain || 0.2, o.a || 0.003, o.h || 0, o.r || 0.08);
    s.connect(f); f.connect(g); g.connect(dest || master);
    var off = Math.random() * 0.8;
    s.start(t, off); s.stop(t + (o.a || 0.003) + (o.h || 0) + (o.r || 0.08) + 0.05);
  }
  // 木頭鈴（猜中、揭曉）：基音＋泛音
  function bell(t, f, g) { tone(t, f, { gain: g || 0.22, r: 0.9, type: 'sine' }); tone(t, f * 2.76, { gain: (g || 0.22) * 0.25, r: 0.45 }); tone(t, f * 5.4, { gain: (g || 0.22) * 0.08, r: 0.2 }); }

  var DEF = {
    tap: function (t, p) { noise(t, { freq: 3200 * p, q: 6, gain: 0.12, r: 0.03 }); tone(t, 900 * p, { gain: 0.05, r: 0.05, type: 'triangle' }); },
    tool: function (t, p) { noise(t, { freq: 4200 * p, q: 8, gain: 0.14, r: 0.025 }); tone(t + 0.01, 1400 * p, { gain: 0.05, r: 0.04, type: 'triangle' }); },
    // 鉛筆沙沙聲：短短的高頻噪音，速度越快越亮
    draw: function (t, p, o) { var v = Math.max(0.15, Math.min(1, o.v == null ? 0.5 : o.v)); noise(t, { freq: 2600 + v * 3000, q: 1.6, gain: 0.035 + v * 0.05, a: 0.01, h: 0.03, r: 0.05, ftype: 'bandpass' }); },
    undo: function (t, p) { noise(t, { freq: 3000 * p, to: 900 * p, glide: 0.12, q: 2, gain: 0.12, r: 0.12 }); },
    page: function (t, p) { noise(t, { freq: 900 * p, to: 4200 * p, glide: 0.18, q: 0.8, gain: 0.16, a: 0.02, h: 0.05, r: 0.14, ftype: 'bandpass' }); noise(t + 0.12, { freq: 5000, q: 2, gain: 0.05, r: 0.05 }); },
    submit: function (t, p) { tone(t, 140 * p, { to: 70 * p, glide: 0.1, gain: 0.35, r: 0.14, type: 'sine' }); noise(t, { freq: 1200, q: 0.7, gain: 0.18, r: 0.08, ftype: 'lowpass' }); tone(t + 0.07, 1046 * p, { gain: 0.06, r: 0.2, type: 'triangle' }); },
    tick: function (t, p) { noise(t, { freq: 2400 * p, q: 10, gain: 0.12, r: 0.02 }); tone(t, 1800 * p, { gain: 0.04, r: 0.03, type: 'square', filter: 3000 }); },
    timeup: function (t, p) { bell(t, 523 * p, 0.2); bell(t + 0.14, 392 * p, 0.2); },
    correct: function (t, p) { bell(t, 784 * p, 0.2); bell(t + 0.1, 1175 * p, 0.2); },
    close: function (t, p) { tone(t, 660 * p, { to: 760 * p, glide: 0.08, gain: 0.12, r: 0.14, type: 'triangle' }); },
    wrong: function (t, p) { tone(t, 220 * p, { to: 180 * p, glide: 0.12, gain: 0.16, r: 0.14, type: 'triangle', filter: 900 }); },
    join: function (t, p) { tone(t, 520 * p, { to: 880 * p, glide: 0.07, gain: 0.14, r: 0.12, type: 'sine' }); },
    reveal: function (t, p) { [523, 659, 784, 1047].forEach(function (f, i) { bell(t + i * 0.09, f * p, 0.14); }); },
    react: function (t, p) { tone(t, 600 * p, { to: 1100 * p, glide: 0.06, gain: 0.12, r: 0.08, type: 'sine' }); },
    win: function (t, p) { [523, 659, 784, 1047, 1319].forEach(function (f, i) { bell(t + i * 0.1, f * p, 0.16); }); tone(t + 0.5, 1047 * p, { gain: 0.08, h: 0.2, r: 0.6, type: 'triangle' }); },
    choose: function (t, p) { for (var i = 0; i < 3; i++) noise(t + i * 0.05, { freq: 1800 + i * 600, q: 1.2, gain: 0.08, r: 0.05 }); },
    hint: function (t, p) { tone(t, 880 * p, { gain: 0.08, r: 0.2, type: 'sine' }); tone(t + 0.08, 1320 * p, { gain: 0.06, r: 0.25, type: 'sine' }); },
    start: function (t, p) { bell(t, 392 * p, 0.16); bell(t + 0.12, 523 * p, 0.16); bell(t + 0.24, 784 * p, 0.18); }
  };

  function play(name, o) {
    o = o || {};
    if (!on || !DEF[name]) return;
    if (name === 'draw') { var n = Date.now(); if (n - lastDraw < 70) return; lastDraw = n; }
    var c = ensure(); if (!c || c.state !== 'running') return;
    try {
      // 每次播放一個自己的音量節點（同步搭好，所以可以暫存在 dest）
      dest = c.createGain(); dest.gain.value = o.gain == null ? 1 : Math.max(0, Math.min(1, o.gain)); dest.connect(master);
      DEF[name](c.currentTime + 0.005, Math.max(0.5, Math.min(2, o.pitch || 1)), o);
    } catch (e) { /* 永不丟例外 */ }
    dest = null;
  }
  function setVolume(v) { v = Number(v); if (!isFinite(v)) return; vol = Math.max(0, Math.min(1, v)); if (master) master.gain.value = vol; }
  function setEnabled(b) { on = !!b; }
  window.DPSfx = { unlock: unlock, play: play, setVolume: setVolume, setEnabled: setEnabled, enabled: function () { return on; }, volume: function () { return vol; }, NAMES: NAMES };
})();
