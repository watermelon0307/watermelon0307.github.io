/* 歲序簿 MONEY JOURNAL — 音效（全部用 Web Audio 即時合成，沒有外部音檔）
 * 三套主題各有自己的音色：
 *   生活標本：鉛筆、紙張、蓋章（短促的雜訊與悶響）
 *   星序金庫：水晶鐘、玻璃輕響（正弦泛音、長尾音）
 *   雪青物語：音樂盒的鋼片、瓷器輕碰（三角波＋快速衰減）
 * LG.S.play(name, arg)：tick key page back sheet stamp ok warn month wind grow ribbon loupe theme crystal intro1–4
 * 設定裡可以關掉；第一次點擊才解鎖 AudioContext；被外殼收起來時靜音。
 */
(function () {
  'use strict';
  var LG = window.LG = window.LG || {};
  var ctx = null, master = null, noise = null, th = 'fragments', muted = false, step = 0;
  function on() { return !muted && !(LG.D && LG.D.S.settings.sound === false); }
  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try {
      ctx = new AC(); master = ctx.createGain(); master.gain.value = .32; master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1.2); noise = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noise.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  document.addEventListener('pointerdown', function () { var c = ensure(); if (c && c.state === 'suspended') c.resume().catch(function () {}); }, { capture: true, passive: true });
  function tone(f, t, dur, type, peak, o) {
    o = o || {}; var os = ctx.createOscillator(), g = ctx.createGain();
    os.type = type || 'sine'; os.frequency.setValueAtTime(f, t); if (o.glide) os.frequency.exponentialRampToValueAtTime(o.glide, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + (o.a || .006)); g.gain.exponentialRampToValueAtTime(.0001, t + (o.a || .006) + dur);
    os.connect(g); g.connect(master); os.start(t); os.stop(t + (o.a || .006) + dur + .05);
  }
  function hiss(t, dur, peak, f0, f1, q, type) {
    var s = ctx.createBufferSource(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    s.buffer = noise; fl.type = type || 'bandpass'; fl.Q.value = q || 1; fl.frequency.setValueAtTime(f0, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + Math.min(.02, dur * .3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
  }
  // 音樂盒／水晶的一個音
  function pluck(f, t, peak, long) { tone(f, t, long || .9, 'sine', peak, { a: .004 }); tone(f * 3.01, t, (long || .9) * .35, 'sine', peak * .22, { a: .003 }); tone(f * 5.4, t, .12, 'sine', peak * .08, { a: .002 }); }
  var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
  var WALTZ = [4, 2, 0, 2, 4, 5, 4, 2, 1, 3, 5, 3, 1, 3, 2, 0];   // 音樂盒的小旋律（五聲音階上的索引）
  var P = {
    fragments: {
      tick: function (t) { hiss(t, .035, .22, 3200, 2400, 3); },
      key: function (t) { hiss(t, .03, .2, 2600, 2000, 4); tone(190, t, .04, 'sine', .08); },
      page: function (t) { hiss(t, .22, .16, 2600, 700, .8); },
      back: function (t) { hiss(t, .18, .12, 900, 2200, .8); },
      sheet: function (t) { hiss(t, .26, .16, 1800, 600, .7); },
      stamp: function (t) { tone(120, t, .16, 'sine', .7, { glide: 46 }); hiss(t, .08, .4, 900, 300, .7, 'lowpass'); hiss(t + .09, .12, .08, 3000, 1800, 2); },
      ok: function (t) { tone(660, t, .09, 'triangle', .14); tone(880, t + .07, .14, 'triangle', .12); },
      warn: function (t) { tone(196, t, .12, 'triangle', .18); },
      month: function (t, dir) { hiss(t, .16, .14, dir > 0 ? 900 : 2200, dir > 0 ? 2200 : 900, 1.4); tone(dir > 0 ? 520 : 440, t + .04, .08, 'triangle', .08); },
      wind: function (t) { hiss(t, .04, .22, 2400, 1800, 5); },
      grow: function (t) { for (var i = 0; i < 6; i++) hiss(t + i * .11, .09, .12, 2200 + i * 260, 3000 + i * 260, 2.4); },
      ribbon: function (t) { hiss(t, .5, .14, 3200, 700, .7); },
      loupe: function (t) { tone(740, t, .1, 'sine', .08); hiss(t, .1, .08, 3000, 4000, 2); },
      theme: function (t) { hiss(t, .9, .2, 300, 2400, .5, 'lowpass'); },
      crystal: function (t) { tone(988, t, .3, 'sine', .08); },
      intro1: function (t) { for (var i = 0; i < 4; i++) hiss(t + i * .16, .12, .12, 2600, 3200, 2); },
      intro2: function (t) { for (var i = 0; i < 7; i++) hiss(t + i * .15, .1, .08, 2000 + i * 200, 2600 + i * 200, 2.6); },
      intro3: function (t) { [0, 2, 4].forEach(function (n, i) { pluck(PENTA[n] / 2, t + i * .22, .1, 1.2); }); },
      intro4: function (t) { tone(120, t + .1, .16, 'sine', .4, { glide: 50 }); pluck(PENTA[4] / 2, t + .12, .1, 1.6); }
    },
    astral: {
      tick: function (t) { tone(2093, t, .12, 'sine', .08); tone(3136, t, .06, 'sine', .04); },
      key: function (t) { tone(1760, t, .1, 'sine', .09); },
      page: function (t) { hiss(t, .5, .1, 400, 3200, .6, 'lowpass'); tone(220, t, .5, 'sine', .08, { glide: 440 }); },
      back: function (t) { hiss(t, .4, .08, 2400, 500, .6, 'lowpass'); tone(392, t, .4, 'sine', .07, { glide: 196 }); },
      sheet: function (t) { tone(660, t, .5, 'sine', .07); tone(990, t + .06, .5, 'sine', .05); },
      stamp: function (t) { tone(98, t, .5, 'sine', .5, { glide: 62 }); pluck(783.99, t + .02, .16, 1.8); pluck(1174.66, t + .09, .1, 1.8); },
      ok: function (t) { pluck(1046.5, t, .12, 1.2); pluck(1568, t + .1, .1, 1.4); },
      warn: function (t) { tone(233, t, .3, 'sine', .16); tone(277, t, .3, 'sine', .1); },
      month: function (t, dir) { pluck(PENTA[(step += dir > 0 ? 1 : 7) % 8], t, .14, 1.4); },
      wind: function (t) { pluck(PENTA[(step++) % 8] * 2, t, .1, .8); },
      grow: function (t) { [0, 2, 4, 5, 7].forEach(function (n, i) { pluck(PENTA[n], t + i * .14, .1, 1.6); }); },
      ribbon: function (t) { hiss(t, .6, .08, 5000, 1200, .8); pluck(1318.5, t + .3, .08, 1.6); },
      loupe: function (t) { pluck(1568, t, .09, 1.2); },
      theme: function (t) { [0, 3, 5, 7].forEach(function (n, i) { pluck(PENTA[n] * 2, t + i * .07, .08, 1.8); }); hiss(t, .7, .08, 6000, 1500, 1.2); },
      crystal: function (t, n) { pluck(PENTA[(n || 0) % 8], t, .1, 1.6); },
      intro1: function (t) { pluck(261.6, t, .12, 2); }, intro2: function (t) { [0, 2, 4].forEach(function (n, i) { pluck(PENTA[n], t + i * .3, .08, 2); }); },
      intro3: function (t) { [4, 5, 7].forEach(function (n, i) { pluck(PENTA[n], t + i * .2, .08, 2); }); }, intro4: function (t) { pluck(PENTA[7] * 2, t + .1, .1, 2.4); pluck(PENTA[4], t + .1, .1, 2.4); }
    },
    porcelain: {
      tick: function (t) { tone(3320, t, .05, 'sine', .1); tone(4180, t, .03, 'sine', .05); },
      key: function (t) { tone(2640, t, .06, 'triangle', .08); },
      page: function (t) { hiss(t, .3, .1, 4200, 1200, .8); tone(1320, t + .12, .2, 'sine', .04); },
      back: function (t) { hiss(t, .24, .08, 1400, 3800, .8); },
      sheet: function (t) { hiss(t, .3, .1, 3600, 1000, .8); },
      stamp: function (t) { tone(140, t, .14, 'sine', .45, { glide: 70 }); tone(2960, t + .04, .08, 'sine', .08); hiss(t, .06, .2, 800, 300, .8, 'lowpass'); },
      ok: function (t) { pluck(1318.5, t, .12, .9); pluck(1760, t + .09, .1, 1); },
      warn: function (t) { tone(294, t, .16, 'triangle', .14); },
      month: function (t, dir) { for (var i = 0; i < 3; i++) pluck(PENTA[WALTZ[(step += dir > 0 ? 1 : 15) % 16]] * 2, t + i * .13, .13, 1); },
      wind: function (t) { tone(1500, t, .03, 'square', .04); pluck(PENTA[WALTZ[(step++) % 16]] * 2, t + .02, .11, .8); },
      grow: function (t) { for (var i = 0; i < 6; i++) pluck(PENTA[WALTZ[i]] * 2, t + i * .13, .1, 1); },
      ribbon: function (t) { hiss(t, .7, .14, 5200, 900, .7); },
      loupe: function (t) { tone(3320, t, .06, 'sine', .08); pluck(1760, t + .03, .06, .8); },
      theme: function (t) { hiss(t, .9, .14, 400, 3000, .5, 'lowpass'); pluck(1318.5, t + .4, .08, 1.4); },
      crystal: function (t, n) { tone(2600 + ((n || 0) % 5) * 180, t, .2, 'sine', .08); },
      intro1: function (t) { tone(3320, t, .05, 'sine', .08); }, intro2: function (t) { for (var i = 0; i < 6; i++) pluck(PENTA[WALTZ[i]] * 2, t + i * .18, .08, 1); },
      intro3: function (t) { for (var i = 6; i < 10; i++) pluck(PENTA[WALTZ[i]] * 2, t + (i - 6) * .2, .08, 1); }, intro4: function (t) { pluck(PENTA[0] * 2, t + .1, .1, 2); pluck(PENTA[4] * 2, t + .1, .08, 2); }
    }
  };
  LG.S = {
    play: function (name, arg) {
      if (!on()) return; var c = ensure(); if (!c || c.state !== 'running') return;
      var fn = (P[th] || P.fragments)[name]; if (!fn) return;
      try { fn(c.currentTime + .005, arg); } catch (e) { /* 略過 */ }
    },
    /** 音樂盒旋律：依這個月每天的支出級距（pins）彈一小段 */
    melody: function (pins) {
      if (!on()) return; var c = ensure(); if (!c || c.state !== 'running') return;
      var t = c.currentTime + .02, k = 0;
      (pins || []).forEach(function (p, i) { if (!p || k > 15) return; try { pluck(PENTA[(p + i) % 8] * (th === 'fragments' ? 1 : 2), t + k * .14, .1, 1); } catch (e) { /* 略過 */ } k++; });
    },
    setTheme: function (t) { th = P[t] ? t : 'fragments'; },
    mute: function (m) { muted = !!m; }
  };
})();
