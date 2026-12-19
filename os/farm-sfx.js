/* 小小田園 PIXEL FARM · 聲音（window.FarmSfx）
 * 全部用 Web Audio 現場合成：方波、三角波的像素音效，雨聲是濾過的雜訊，背景音樂是照季節換音階的小旋律。沒有外部音檔。
 * 瀏覽器規定要先有一次點擊才能出聲：FarmSfx.unlock() 在第一次按下時呼叫。
 */
(function () {
  'use strict';
  var ctx = null, master = null, musicGain = null, rainGain = null, rainSrc = null, on = { sfx: true, music: true }, timer = null, step = 0, scale = 0;
  function ac() {
    if (ctx) return ctx; var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try { ctx = new C(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); musicGain = ctx.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master); } catch (e) { ctx = null; }
    return ctx;
  }
  function tone(f, t0, dur, type, vol, slide, dest) {
    var c = ac(); if (!c) return; var o = c.createOscillator(), g = c.createGain(); o.type = type || 'square'; o.frequency.setValueAtTime(f, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(dest || master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(t0, dur, vol, freq) {
    var c = ac(); if (!c) return; var n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200; s.buffer = b; g.gain.value = vol || 0.2; s.connect(f); f.connect(g); g.connect(master); s.start(t0);
  }
  var S = {
    step: function (t) { noise(t, 0.05, 0.04, 500); },
    till: function (t) { noise(t, 0.12, 0.25, 700); tone(140, t, 0.1, 'triangle', 0.2, 70); },
    water: function (t) { noise(t, 0.25, 0.14, 2600); noise(t + 0.1, 0.2, 0.1, 3200); },
    plant: function (t) { tone(520, t, 0.06, 'triangle', 0.18, 700); },
    harvest: function (t) { tone(660, t, 0.07, 'square', 0.12); tone(880, t + 0.07, 0.07, 'square', 0.12); tone(1320, t + 0.14, 0.12, 'square', 0.12); },
    chop: function (t) { noise(t, 0.08, 0.3, 900); tone(180, t, 0.08, 'square', 0.14, 90); },
    crack: function (t) { noise(t, 0.07, 0.3, 2200); tone(320, t, 0.05, 'square', 0.1, 160); },
    cut: function (t) { noise(t, 0.1, 0.16, 3600); },
    pick: function (t) { tone(700, t, 0.05, 'triangle', 0.16, 1000); },
    coin: function (t) { tone(988, t, 0.06, 'square', 0.1); tone(1319, t + 0.06, 0.16, 'square', 0.1); },
    ui: function (t) { tone(600, t, 0.04, 'square', 0.07); },
    no: function (t) { tone(200, t, 0.1, 'square', 0.1, 140); },
    cast: function (t) { tone(900, t, 0.25, 'triangle', 0.1, 300); },
    plop: function (t) { tone(300, t, 0.1, 'sine', 0.2, 120); noise(t, 0.1, 0.1, 1800); },
    bite: function (t) { tone(1200, t, 0.07, 'square', 0.14); tone(1200, t + 0.12, 0.07, 'square', 0.14); },
    catch: function (t) { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, t + i * 0.08, 0.12, 'square', 0.12); }); },
    escape: function (t) { tone(400, t, 0.25, 'triangle', 0.14, 150); },
    level: function (t) { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, t + i * 0.09, 0.18, 'square', 0.12); }); },
    door: function (t) { tone(220, t, 0.08, 'triangle', 0.16, 160); tone(165, t + 0.08, 0.1, 'triangle', 0.14); },
    eat: function (t) { noise(t, 0.06, 0.16, 1500); noise(t + 0.12, 0.06, 0.16, 1300); },
    morning: function (t) { [392, 494, 587, 784].forEach(function (f, i) { tone(f, t + i * 0.16, 0.3, 'triangle', 0.14); }); },
    place: function (t) { tone(240, t, 0.07, 'square', 0.12); noise(t, 0.05, 0.1, 800); },
    talk: function (t) { tone(440 + Math.random() * 200, t, 0.04, 'square', 0.06); }
  };
  function play(name) { if (!on.sfx) return; var c = ac(); if (!c || c.state !== 'running' || !S[name]) return; try { S[name](c.currentTime + 0.005); } catch (e) { /* 聲音出不來不影響遊戲 */ } }
  // 背景音樂：五聲音階的慢旋律＋低音，每季換一個調
  var SCALES = [[262, 294, 330, 392, 440, 523, 587, 659], [294, 330, 370, 440, 494, 587, 659, 740], [220, 262, 294, 330, 392, 440, 523, 587], [247, 277, 330, 370, 415, 494, 554, 659]];
  var TUNE = [0, 2, 4, 2, 5, 4, 2, -1, 0, 2, 4, 5, 7, 5, 4, -1, 4, 5, 7, 5, 4, 2, 0, -1, 2, 4, 2, 0, 1, 0, -1, -1];
  function tickMusic() {
    var c = ac(); if (!c || c.state !== 'running' || !on.music) return; var sc = SCALES[scale % 4], n = TUNE[step % TUNE.length], t = c.currentTime + 0.02;
    if (n >= 0) tone(sc[n], t, 0.42, 'triangle', 0.5, 0, musicGain);
    if (step % 4 === 0) tone(sc[[0, 3, 4, 2][(step / 4 | 0) % 4]] / 2, t, 0.9, 'sine', 0.5, 0, musicGain);
    step++;
  }
  function music(v) { on.music = !!v; if (timer) { clearInterval(timer); timer = null; } if (on.music) timer = setInterval(tickMusic, 460); }
  function rain(level) {
    var c = ac(); if (!c) return;
    if (!rainGain) { rainGain = c.createGain(); rainGain.gain.value = 0; var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; f.connect(rainGain); rainGain.connect(master);
      var n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; rainSrc = c.createBufferSource(); rainSrc.buffer = b; rainSrc.loop = true; rainSrc.connect(f); try { rainSrc.start(); } catch (e) { /* 略過 */ } }
    rainGain.gain.setTargetAtTime(on.sfx ? level * 0.12 : 0, c.currentTime, 0.5);
  }
  window.FarmSfx = {
    play: play, rain: rain, music: music, season: function (i) { scale = i | 0; },
    set: function (o) { if ('sfx' in o) on.sfx = !!o.sfx; if ('music' in o) music(o.music); },
    unlock: function () { var c = ac(); if (c && c.state === 'suspended') c.resume().catch(function () {}); },
    pause: function (p) { if (ctx) { try { p ? ctx.suspend() : ctx.resume(); } catch (e) { /* 略過 */ } } }
  };
})();
