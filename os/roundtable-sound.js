/* ROUND TABLE · 環境音（全部用 Web Audio 即時合成，不載入音檔）
   靜海議事廳：低頻和聲＋遠處的潮聲；雨日溫室：柔和雨聲＋一點高處的和聲；深海觀測室：更深的低頻、水壓般的湧動與偶爾的氣泡。
   天氣選「雨」時，任何場景都會加上雨聲（深海除外）。角色發言時 duck(true) 會把環境音壓到三成。
   API：RTSound.start(scene, weather)、stop()、volume(v)、duck(on)、playing */
(function () {
  'use strict';
  var ctx = null, master = null, duckG = null, bus = null, live = [], timers = [], cur = null, vol = 0.45, ducked = false;

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = 0;
      duckG = ctx.createGain(); duckG.gain.value = 1;
      duckG.connect(master); master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* 略過 */ } }
    return ctx;
  }
  var buffers = {};
  function noise(kind) {
    if (buffers[kind]) return buffers[kind];
    var len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      else { // 粉紅雜訊
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856; b4 = 0.55000 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    // 頭尾交叉淡化，循環時不會有接縫的「喀」聲
    var f = Math.floor(ctx.sampleRate * 0.05);
    for (var k = 0; k < f; k++) { var a = k / f; d[k] = d[k] * a + d[len - f + k] * (1 - a); }
    buffers[kind] = b;
    return b;
  }
  function track(n) { live.push(n); return n; }
  function loopNoise(kind, out) { var s = track(ctx.createBufferSource()); s.buffer = noise(kind); s.loop = true; s.connect(out); s.start(); return s; }
  function gain(v, out) { var g = track(ctx.createGain()); g.gain.value = v; if (out) g.connect(out); return g; }
  function filt(type, f, q, out) { var n = track(ctx.createBiquadFilter()); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; if (out) n.connect(out); return n; }
  function lfo(rate, depth, param) { var o = track(ctx.createOscillator()), g = track(ctx.createGain()); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); return o; }
  function tone(freq, type, level, out) { var o = track(ctx.createOscillator()); o.type = type; o.frequency.value = freq; var g = gain(level, out); o.connect(g); o.start(); return g; }

  function drone(freqs, cutoff, level) {
    var lp = filt('lowpass', cutoff, 0.4, bus), g = gain(level, lp);
    freqs.forEach(function (f, i) { tone(f, i === 2 ? 'triangle' : 'sine', i === 0 ? 1 : 0.6, g); });
    lfo(0.045, level * 0.35, g.gain);
  }
  function swell(cutoff, level, rate) {
    var g = gain(level, bus), lp = filt('lowpass', cutoff, 0.6, g);
    loopNoise('brown', lp);
    lfo(rate, level * 0.8, g.gain);
  }
  function rain(level) {
    var g = gain(level, bus), lp = filt('lowpass', 5200, 0.3, g), hp = filt('highpass', 380, 0.4, lp);
    loopNoise('pink', hp);
    // 偶爾落在玻璃上的雨滴
    var dropBus = gain(level * 0.9, bus);
    var drop = function () {
      if (!ctx || !cur) return;
      var t = ctx.currentTime, s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), e = ctx.createGain();
      s.buffer = noise('pink'); bp.type = 'bandpass'; bp.frequency.value = 1800 + Math.random() * 3400; bp.Q.value = 7;
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.18 + Math.random() * 0.25, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0008, t + 0.05 + Math.random() * 0.05);
      s.connect(bp); bp.connect(e); e.connect(dropBus);
      s.start(t, Math.random() * 3, 0.12);
      timers.push(setTimeout(drop, 90 + Math.random() * 260));
    };
    drop();
  }
  function bubbles(level) {
    var out = gain(level, bus);
    var pop = function () {
      if (!ctx || !cur) return;
      var t = ctx.currentTime, o = ctx.createOscillator(), e = ctx.createGain();
      o.type = 'sine'; var f0 = 260 + Math.random() * 240;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 2.6, t + 0.09);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.12, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0006, t + 0.16);
      o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.2);
      var n = Math.random() < 0.4 ? 2 + Math.floor(Math.random() * 3) : 0;   // 偶爾一串
      timers.push(setTimeout(pop, n ? 90 + Math.random() * 120 : 1600 + Math.random() * 4200));
    };
    timers.push(setTimeout(pop, 1800));
  }

  function teardown() {
    timers.forEach(clearTimeout); timers = [];
    live.forEach(function (n) { try { if (n.stop) n.stop(); } catch (e) { /* 略過 */ } try { n.disconnect(); } catch (e) { /* 略過 */ } });
    live = []; bus = null;
  }
  function build(scene, weather) {
    teardown();
    bus = gain(1, duckG);
    if (scene === 'abyss') {
      drone([41.2, 61.7, 82.4], 260, 0.07);
      swell(320, 0.05, 0.06);
      bubbles(0.35);
    } else if (scene === 'rain') {
      drone([110, 164.8, 220], 900, 0.022);
      rain(0.16);
    } else {
      drone([55, 82.4, 110], 420, 0.05);
      swell(520, 0.03, 0.075);
      if (weather === 'rain') rain(0.11);
    }
  }
  function ramp(param, v, tc) { var t = ctx.currentTime; try { param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.setTargetAtTime(v, t, tc); } catch (e) { param.value = v; } }

  var API = {
    /** 開始（或換成另一個場景）；要在使用者點擊時呼叫，iPhone 才會出聲 */
    start: function (scene, weather) {
      if (!ensure()) return false;
      var key = scene + '|' + (scene === 'abyss' ? '' : weather || '');
      if (cur !== key) { cur = key; build(scene, weather); }
      ramp(master.gain, vol, 0.9);
      return true;
    },
    stop: function () {
      if (!ctx || !cur) return;
      cur = null;   // 雨滴、氣泡的計時器看到 cur 是空的就不再排下一顆
      ramp(master.gain, 0, 0.25);
      setTimeout(function () { if (!cur) teardown(); }, 1400);
    },
    volume: function (v) { vol = Math.max(0, Math.min(1, +v || 0)); if (ctx && cur) ramp(master.gain, vol, 0.15); },
    duck: function (on) { ducked = !!on; if (ctx) ramp(duckG.gain, on ? 0.3 : 1, on ? 0.1 : 0.45); },
    get playing() { return !!cur; },
    get ducked() { return ducked; },
    unlock: function () { ensure(); }
  };
  window.RTSound = API;
})();
