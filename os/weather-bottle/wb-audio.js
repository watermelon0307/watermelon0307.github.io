/* WEATHER BOTTLE｜天氣瓶 — 聲音（os/weather-bottle/wb-audio.js，window.WBAudio）
   全部用 WebAudio 現場合成，沒有任何音檔：敲玻璃的一聲、雨聲、風聲、鳥叫、遠遠的雷。
   預設不出聲；一定要使用者點過（unlock）才會建立 AudioContext；頁面看不到時由 wb.js 叫 stop()。 */
(function () {
  'use strict';
  var ctx = null, master = null, noise = null, amb = null, levels = { rain: 0, wind: 0, birds: 0 }, birdTimer = 0, on = false;
  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    // 兩秒的白噪音，雨和風都從這裡濾出來
    var n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), i, last = 0;
    for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noise = buf;
    // 風用的：低頻一點的噪音（簡單的積分）
    var b2 = ctx.createBuffer(1, n, ctx.sampleRate), d2 = b2.getChannelData(0);
    for (i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d2[i] = last * 3.5; }
    noise.brown = b2;
    return ctx;
  }
  function src(buf) { var s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; }
  function startAmbient() {
    if (amb || !ensure()) return;
    var rainS = src(noise), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), rg = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 1100; lp.type = 'lowpass'; lp.frequency.value = 7800; rg.gain.value = 0;
    rainS.connect(hp); hp.connect(lp); lp.connect(rg); rg.connect(master); rainS.start();
    // 雨打在玻璃上比較悶的那一層
    var lowS = src(noise), bp = ctx.createBiquadFilter(), lg = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6; lg.gain.value = 0;
    lowS.connect(bp); bp.connect(lg); lg.connect(master); lowS.start(0, 0.7);
    var windS = src(noise.brown), wf = ctx.createBiquadFilter(), wg = ctx.createGain(), lfo = ctx.createOscillator(), lfoG = ctx.createGain(), lfo2 = ctx.createOscillator(), lfo2G = ctx.createGain();
    wf.type = 'bandpass'; wf.frequency.value = 480; wf.Q.value = 1.1; wg.gain.value = 0;
    lfo.frequency.value = 0.13; lfoG.gain.value = 220; lfo.connect(lfoG); lfoG.connect(wf.frequency); lfo.start();
    lfo2.frequency.value = 0.09; lfo2G.gain.value = 0; lfo2.connect(lfo2G); lfo2G.connect(wg.gain); lfo2.start();
    windS.connect(wf); wf.connect(wg); wg.connect(master); windS.start();
    amb = { rg: rg, lg: lg, wg: wg, lfo2G: lfo2G, nodes: [rainS, lowS, windS, lfo, lfo2] };
  }
  function stopAmbient() {
    if (!amb) return;
    amb.nodes.forEach(function (n) { try { n.stop(); n.disconnect(); } catch (e) { /* 略過 */ } });
    [amb.rg, amb.lg, amb.wg].forEach(function (g) { try { g.disconnect(); } catch (e) { /* 略過 */ } });
    amb = null; clearTimeout(birdTimer); birdTimer = 0;
  }
  function apply() {
    if (!amb || !ctx) return;
    var t = ctx.currentTime;
    amb.rg.gain.setTargetAtTime(levels.rain * 0.16, t, 0.6); amb.lg.gain.setTargetAtTime(levels.rain * 0.2, t, 0.6);
    amb.wg.gain.setTargetAtTime(levels.wind * 0.5, t, 0.8); amb.lfo2G.gain.setTargetAtTime(levels.wind * 0.18, t, 0.8);
    if (levels.birds > 0.05 && !birdTimer) birdTimer = setTimeout(bird, 900 + Math.random() * 1800);
  }
  // 一小串鳥叫：幾個往上／往下滑的短音
  function bird() {
    birdTimer = 0;
    if (!on || !ctx || !amb || levels.birds <= 0.05) return;
    var t = ctx.currentTime + 0.02, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1700, pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, out = pan || master, i;
    if (pan) { pan.pan.value = Math.random() * 1.4 - 0.7; pan.connect(master); }
    for (i = 0; i < n; i++) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t0 = t + i * (0.09 + Math.random() * 0.05), up = Math.random() < 0.6;
      o.type = 'sine'; o.frequency.setValueAtTime(base * (up ? 0.86 : 1.12), t0); o.frequency.exponentialRampToValueAtTime(base * (up ? 1.16 : 0.9), t0 + 0.07);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.05 * levels.birds, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 0.1);
    }
    birdTimer = setTimeout(bird, 2200 + Math.random() * 5200);
  }
  window.WBAudio = {
    /** 使用者點了之後呼叫一次（瀏覽器規定要有手勢才能出聲） */
    unlock: function () { var c = ensure(); if (c && c.state === 'suspended') { try { c.resume(); } catch (e) { /* 略過 */ } } return !!c; },
    get ready() { return !!ctx && ctx.state === 'running'; },
    /** 敲玻璃：幾個很快消失的高音疊在一起，力道越大越亮 */
    clink: function (k) {
      if (!ensure() || ctx.state !== 'running') return;
      k = Math.max(0.2, Math.min(1, k || 0.6));
      var t = ctx.currentTime, P = [[2140, 0.5, 0.5], [3410, 0.3, 0.34], [5230, 0.16, 0.2], [7980, 0.07, 0.12]], det = 1 + (Math.random() - 0.5) * 0.05;
      P.forEach(function (p) { var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = p[0] * det; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p[1] * 0.2 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + p[2] * (0.7 + k * 0.6)); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.9); });
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g2 = ctx.createGain(); s.buffer = noise; f.type = 'highpass'; f.frequency.value = 4200; g2.gain.setValueAtTime(0.1 * k, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
      s.connect(f); f.connect(g2); g2.connect(master); s.start(t, Math.random()); s.stop(t + 0.04);
    },
    /** 搖晃時裡面沙沙的一聲 */
    swish: function (k) {
      if (!ensure() || ctx.state !== 'running') return;
      var t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * Math.min(1, k || 0.5), t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 0.45);
    },
    /** 遠遠的一聲雷 */
    thunder: function (k) {
      if (!on || !ensure() || ctx.state !== 'running') return;
      var t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise.brown; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(240, t); f.frequency.exponentialRampToValueAtTime(70, t + 2.2);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * (k || 0.6), t + 0.08); g.gain.exponentialRampToValueAtTime(0.25 * (k || 0.6), t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + 2.7);
    },
    /** 環境音開關與音量：{ rain, wind, birds } 各 0…1 */
    ambient: function (L) {
      if (!L) { on = false; levels.rain = levels.wind = levels.birds = 0; stopAmbient(); return; }
      if (!ensure() || ctx.state !== 'running') return;
      on = true; startAmbient();
      levels.rain = Math.max(0, Math.min(1, L.rain || 0)); levels.wind = Math.max(0, Math.min(1, L.wind || 0)); levels.birds = Math.max(0, Math.min(1, L.birds || 0));
      apply();
    },
    get on() { return on; },
    stop: function () { on = false; stopAmbient(); }
  };
})();
