/* 時光番茄鐘的環境音（os/timelab-sound.js，window.TLSound）
 * 12 種聲音都是 WebAudio 即時合成的（雜訊加濾波、隨機排程的短音），沒有錄音檔，所以不佔下載空間、可以無限循環不重複。
 * 每一軌：音量（0～100）、左右聲道、開關時淡入淡出；音量拉到 0 一段時間後會把那一軌整個拆掉，不在背景空轉。
 * 只在這一頁開著時播放：離開時光番茄鐘就停（瀏覽器的限制，網頁不能在背景常駐放音樂）。
 * 介面音效也在這裡（cue）：開始是玻璃風鈴＋鋼琴、暫停是水滴、完成是八音盒＋豎琴……都是模擬真實樂器的合成音，不是錄音檔，也不用 8-bit 音色。 */
(function () {
  'use strict';
  // [id, 名稱, 分類]
  var TRACKS = [['cat', '貓咪呼嚕聲', '動物陪伴'], ['rain', '窗外雨聲', '自然環境'], ['fire', '壁爐聲', '室內生活'], ['thunder', '遠處雷聲', '自然環境'],
    ['birds', '清晨鳥鳴', '動物陪伴'], ['cafe', '咖啡廳', '城市旅行'], ['page', '翻書聲', '學習工作'], ['library', '圖書館', '學習工作'],
    ['waves', '海浪聲', '自然環境'], ['wind', '森林微風', '自然環境'], ['keys', '鍵盤敲擊', '學習工作'], ['clock', '時鐘滴答', '室內生活']];
  var ctx = null, out = null, comp = null, NB = {}, T = {}, masterV = 0.8;

  function ready() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      try { ctx = new AC(); } catch (e) { return false; }
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = masterV; out.connect(comp);
      NB.white = noise('white'); NB.pink = noise('pink'); NB.brown = noise('brown');
    }
    if (ctx.state === 'suspended') try { ctx.resume(); } catch (e) { /* 等下一次點擊 */ }
    return true;
  }
  function noise(kind) {
    var n = ctx.sampleRate * 6, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = b.getChannelData(ch), b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (var i = 0; i < n; i++) {
        var w = Math.random() * 2 - 1;
        if (kind === 'white') d[i] = w * 0.5;
        else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
        else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      }
      // 頭尾交叉淡化，循環時不會喀一聲
      var f = Math.floor(ctx.sampleRate * 0.05);
      for (var j = 0; j < f; j++) { var a = j / f; d[j] = d[j] * a + d[n - f + j] * (1 - a); }
    }
    return b;
  }
  function src(kind, loop) { var s = ctx.createBufferSource(); s.buffer = NB[kind]; s.loop = loop !== false; return s; }
  function filt(type, f, q) { var x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q != null) x.Q.value = q; return x; }
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function chain() { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1]; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function lfo(freq, depth, param, type) { var o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq; var g = gain(depth); o.connect(g); g.connect(param); o.start(); return o; }

  // 一次性的短音：雜訊經過濾波、包絡
  function burst(tr, kind, at, dur, type, f, q, peak, pan) {
    var s = src(kind, false), fl = filt(type, f, q), g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    s.connect(fl); fl.connect(g); if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(tr.bus); } else g.connect(tr.bus);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + Math.min(0.01, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.start(at, Math.random() * 5, dur + 0.05); return fl;
  }
  function tone(tr, at, f, dur, peak, type, f2, pan) {
    var o = ctx.createOscillator(), g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; o.type = type || 'sine';
    o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur * 0.8);
    o.connect(g); if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(tr.bus); } else g.connect(tr.bus);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.start(at); o.stop(at + dur + 0.05);
  }
  // 隨機間隔重複排程（軌道關掉就停）
  function every(tr, minMs, maxMs, fn) {
    var go = function () { if (!tr.live) return; try { fn(ctx.currentTime + 0.05); } catch (e) { /* 略過這一次 */ } tr.timers.push(setTimeout(go, rnd(minMs, maxMs))); };
    tr.timers.push(setTimeout(go, rnd(minMs * 0.3, maxMs * 0.6)));
  }

  // 每一軌怎麼組
  var BUILD = {
    rain: function (tr) {
      chain(src('pink'), filt('highpass', 450), filt('lowpass', 6500), gain(0.9), tr.bus);
      var hiss = chain(src('white'), filt('highpass', 5200), gain(0.12)); hiss.connect(tr.bus);
      every(tr, 40, 160, function (t) { burst(tr, 'white', t, rnd(0.02, 0.06), 'bandpass', rnd(2500, 6000), 2, rnd(0.03, 0.12), rnd(-0.8, 0.8)); });
    },
    thunder: function (tr) {
      chain(src('brown'), filt('lowpass', 90), gain(0.25), tr.bus);
      every(tr, 9000, 26000, function (t) {
        var d = rnd(3, 6), f = burst(tr, 'brown', t, d, 'lowpass', rnd(140, 260), 0.7, rnd(0.8, 1.4), rnd(-0.5, 0.5));
        f.frequency.setValueAtTime(rnd(500, 900), t); f.frequency.exponentialRampToValueAtTime(rnd(90, 160), t + d * 0.7);
      });
    },
    fire: function (tr) {
      chain(src('brown'), filt('lowpass', 380), gain(0.55), tr.bus);
      every(tr, 30, 220, function (t) { burst(tr, 'white', t, rnd(0.004, 0.025), 'bandpass', rnd(1400, 4800), rnd(1, 4), rnd(0.05, 0.5), rnd(-0.4, 0.4)); });
      every(tr, 1500, 6000, function (t) { burst(tr, 'white', t, rnd(0.03, 0.07), 'bandpass', rnd(600, 1400), 1.5, rnd(0.4, 0.8), rnd(-0.3, 0.3)); });
    },
    cat: function (tr) {
      var amp = gain(0.45), br = gain(0.6);
      chain(src('brown'), filt('lowpass', 170), amp, br, filt('lowpass', 320), gain(1.4), tr.bus);
      tr.osc.push(lfo(23 + Math.random() * 3, 0.42, amp.gain, 'triangle'), lfo(0.32, 0.45, br.gain));
    },
    birds: function (tr) {
      chain(src('pink'), filt('highpass', 2500), gain(0.02), tr.bus);
      every(tr, 900, 5200, function (t) {
        var n = 1 + Math.floor(Math.random() * 5), f = rnd(2300, 4300), pan = rnd(-0.8, 0.8), gap = rnd(0.07, 0.16), up = Math.random() < 0.5;
        for (var i = 0; i < n; i++) tone(tr, t + i * gap, f * rnd(0.95, 1.05), rnd(0.06, 0.13), rnd(0.05, 0.12), 'sine', f * (up ? rnd(1.25, 1.6) : rnd(0.65, 0.8)), pan);
      });
    },
    cafe: function (tr) {
      var mur = gain(0.5); chain(src('pink'), filt('bandpass', 520, 0.6), mur, tr.bus);
      chain(src('brown'), filt('lowpass', 260), gain(0.35), tr.bus);
      every(tr, 250, 700, function (t) { mur.gain.setTargetAtTime(rnd(0.3, 0.75), t, 0.25); });
      every(tr, 5000, 16000, function (t) { var p = rnd(-0.7, 0.7); tone(tr, t, rnd(2400, 3000), 0.6, 0.05, 'sine', 0, p); tone(tr, t, rnd(3600, 4200), 0.45, 0.03, 'sine', 0, p); });
      every(tr, 7000, 20000, function (t) { burst(tr, 'brown', t, 0.12, 'lowpass', 300, 1, 0.5, rnd(-0.6, 0.6)); });
    },
    page: function (tr) {
      every(tr, 9000, 30000, function (t) {
        var d = rnd(0.35, 0.6), f = burst(tr, 'white', t, d, 'bandpass', 900, 0.9, 0.35, rnd(-0.3, 0.3));
        f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(rnd(2600, 3800), t + d * 0.8);
        burst(tr, 'pink', t + d * 0.85, 0.09, 'lowpass', 900, 1, 0.3, 0);
      });
    },
    library: function (tr) {
      chain(src('brown'), filt('lowpass', 240), gain(0.4), tr.bus);
      chain(src('pink'), filt('highpass', 1800), gain(0.015), tr.bus);
      every(tr, 18000, 45000, function (t) { var n = 3 + Math.floor(Math.random() * 4), p = rnd(-0.8, 0.8); for (var i = 0; i < n; i++) burst(tr, 'brown', t + i * rnd(0.45, 0.6), 0.09, 'lowpass', 160, 1, 0.5 * (1 - i / (n + 1)), p); });
      every(tr, 20000, 60000, function (t) { var d = 0.5, f = burst(tr, 'white', t, d, 'bandpass', 900, 0.9, 0.12, rnd(-0.6, 0.6)); f.frequency.exponentialRampToValueAtTime(3000, t + 0.4); });
    },
    waves: function (tr) {
      var lp = filt('lowpass', 900, 0.5), g = gain(0.5);
      chain(src('pink'), lp, g, tr.bus);
      var lp2 = filt('lowpass', 500, 0.5), g2 = gain(0.35); chain(src('brown'), lp2, g2, tr.bus);
      tr.osc.push(lfo(0.105, 600, lp.frequency), lfo(0.105, 0.42, g.gain), lfo(0.083, 0.3, g2.gain), lfo(0.083, 250, lp2.frequency));
    },
    wind: function (tr) {
      var bp = filt('bandpass', 500, 0.9), g = gain(0.6); chain(src('pink'), bp, g, tr.bus);
      var lv = gain(0.04); chain(src('white'), filt('highpass', 3200), lv, tr.bus);
      every(tr, 1800, 4500, function (t) { bp.frequency.setTargetAtTime(rnd(260, 950), t, 1.2); g.gain.setTargetAtTime(rnd(0.35, 0.9), t, 1.4); lv.gain.setTargetAtTime(rnd(0.01, 0.07), t, 0.6); });
    },
    keys: function (tr) {
      every(tr, 600, 3200, function (t) {
        var n = 3 + Math.floor(Math.random() * 12), at = t;
        for (var i = 0; i < n; i++) {
          var sp = Math.random() < 0.12;
          burst(tr, 'white', at, sp ? 0.05 : rnd(0.015, 0.03), 'bandpass', sp ? 1100 : rnd(1800, 3200), 2, sp ? 0.35 : rnd(0.18, 0.32), rnd(-0.25, 0.25));
          tone(tr, at, sp ? 140 : rnd(170, 230), 0.03, 0.08, 'sine');
          at += rnd(0.07, 0.2);
        }
      });
    },
    clock: function (tr) {
      var n = 0, next = ctx.currentTime + 0.2;
      var go = function () {
        if (!tr.live) return;
        while (next < ctx.currentTime + 1.2) { var hi = n++ % 2 === 0; burst(tr, 'white', next, 0.012, 'bandpass', hi ? 4200 : 3300, 7, 0.45, 0); tone(tr, next, hi ? 1900 : 1500, 0.02, 0.05, 'sine'); next += 1; }
        tr.timers.push(setTimeout(go, 500));
      };
      go();
    }
  };

  function vol2g(v) { return Math.pow(Math.max(0, Math.min(100, v)) / 100, 1.6); }
  function make(id) {
    var tr = { id: id, live: true, timers: [], osc: [], bus: gain(1), g: gain(0), p: ctx.createStereoPanner ? ctx.createStereoPanner() : null, v: 0, kill: 0 };
    tr.bus.connect(tr.g); if (tr.p) { tr.g.connect(tr.p); tr.p.connect(out); } else tr.g.connect(out);
    var srcs = [], orig = ctx.createBufferSource.bind(ctx);
    // 記下這一軌開的循環音源，拆掉時一起停
    ctx.createBufferSource = function () { var s = orig(); srcs.push(s); return s; };
    try { BUILD[id](tr); } finally { ctx.createBufferSource = orig; }
    srcs.forEach(function (s) { if (s.loop) try { s.start(0, Math.random() * 5); } catch (e) { /* 已經開始了 */ } });
    tr.loops = srcs.filter(function (s) { return s.loop; });
    return tr;
  }
  function teardown(tr) {
    tr.live = false; tr.timers.forEach(clearTimeout); tr.timers = [];
    (tr.loops || []).concat(tr.osc).forEach(function (s) { try { s.stop(); } catch (e) { /* 已經停了 */ } });
    try { tr.g.disconnect(); } catch (e) { /* 已經拆了 */ }
    delete T[tr.id];
  }
  function set(id, v) {
    if (!BUILD[id]) return;
    v = Math.max(0, Math.min(100, +v || 0));
    if (!v && !T[id]) return;
    if (!ready()) return;
    var tr = T[id] || (T[id] = make(id));
    tr.v = v; clearTimeout(tr.kill);
    tr.g.gain.cancelScheduledValues(ctx.currentTime);
    tr.g.gain.setTargetAtTime(vol2g(v), ctx.currentTime, v ? 0.45 : 0.35);
    if (!v) tr.kill = setTimeout(function () { if (T[id] === tr && !tr.v) teardown(tr); }, 2500);
  }
  function pan(id, p) { var tr = T[id]; if (tr && tr.p) tr.p.pan.setTargetAtTime(Math.max(-1, Math.min(1, +p || 0)), ctx.currentTime, 0.1); }
  function master(v) { masterV = vol2g(v); if (out) out.gain.setTargetAtTime(masterV, ctx.currentTime, 0.2); }
  function stopAll() { Object.keys(T).forEach(function (k) { set(k, 0); }); }
  function playing() { return Object.keys(T).filter(function (k) { return T[k].v > 0; }); }
  // ===================== 介面音效 cue() =====================
  // 用「真實樂器的發聲方式」合成：玻璃風鈴（不諧和泛音）、鋼琴（擊弦＋濾波衰減）、水滴（快速升頻）、木琴、八音盒、
  // 豎琴（Karplus-Strong 撥弦）、茶杯輕碰、鳥鳴（頻率調變）、蓋章、翻紙、水晶共鳴（拍頻）、禮物盒、絲帶……
  // 全部再經過一個短的房間殘響，聽起來比較像在桌邊發生，不是電子嗶嗶聲。沒有方波、沒有 8-bit 音色。
  var fx = null, KS = {};
  function fxBus() {
    if (fx) return fx;
    var dry = gain(0.62), wet = gain(0.26), cv = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 200 ? i / 200 : 1); }
    cv.buffer = ir; dry.connect(comp); wet.connect(cv); cv.connect(comp);
    fx = { connect: function (node) { node.connect(dry); node.connect(wet); } };
    return fx;
  }
  function voice(at, pan) {
    var g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = pan || 0; g.connect(p); fxBus().connect(p); } else fxBus().connect(g);
    return g;
  }
  function env(g, at, a, peak, dec) { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + dec); }
  function osc(type, f, at, end, g) { var o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.connect(g); o.start(at); o.stop(end); return o; }
  // 泛音組：[倍率, 音量, 衰減秒數]
  function partials(at, f, P, peak, pan) { P.forEach(function (x) { if (f * x[0] > ctx.sampleRate * 0.42) return; var g = voice(at, pan); env(g, at, 0.004, peak * x[1], x[2]); osc('sine', f * x[0], at, at + x[2] + 0.1, g); }); }
  function chimeBar(at, f, peak, pan) { partials(at, f, [[1, 1, 2.6], [2.76, 0.42, 1.4], [5.4, 0.2, 0.7], [8.93, 0.08, 0.35]], peak, pan); }
  function piano(at, f, peak, pan, dur) {
    dur = dur || 2.2; var g = voice(at, pan), lp = filt('lowpass', f * 6, 0.7); lp.connect(g);
    lp.frequency.setValueAtTime(f * 7, at); lp.frequency.exponentialRampToValueAtTime(f * 1.6, at + dur * 0.7);
    env(g, at, 0.006, peak, dur);
    osc('triangle', f, at, at + dur + 0.1, lp); osc('triangle', f * 1.003, at, at + dur + 0.1, lp); osc('sine', f * 2, at, at + dur * 0.5, lp);
    var h = voice(at, pan); env(h, at, 0.002, peak * 0.18, 0.04); var s = src('white', false), bp = filt('bandpass', f * 4, 1.2); s.connect(bp); bp.connect(h); s.start(at, Math.random() * 4, 0.06);
  }
  function drop(at, f, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 2.3, at + 0.045); o.connect(g); env(g, at, 0.003, peak, 0.12); o.start(at); o.stop(at + 0.2); }
  function bubble(at, f, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 1.7, at + 0.07); o.connect(g); env(g, at, 0.006, peak, 0.09); o.start(at); o.stop(at + 0.15); }
  function xylo(at, f, peak, pan) { partials(at, f, [[1, 1, 0.42], [3.93, 0.3, 0.08], [10.7, 0.08, 0.03]], peak, pan); var h = voice(at, pan); env(h, at, 0.001, peak * 0.2, 0.02); var s = src('white', false), bp = filt('bandpass', 3000, 1); s.connect(bp); bp.connect(h); s.start(at, Math.random() * 4, 0.03); }
  function handbell(at, f, peak, pan) { partials(at, f, [[1, 1, 1.6], [2.32, 0.5, 1.0], [4.25, 0.25, 0.5], [6.1, 0.1, 0.25]], peak, pan); }
  function musicbox(at, f, peak, pan) { partials(at, f, [[1, 1, 1.3], [3.01, 0.16, 0.5], [5.4, 0.06, 0.2]], peak, pan); var h = voice(at, pan); env(h, at, 0.001, peak * 0.12, 0.012); var s = src('white', false), hp = filt('highpass', 5000, 0.7); s.connect(hp); hp.connect(h); s.start(at, Math.random() * 4, 0.02); }
  function ksBuf(f) {
    var k = Math.round(f); if (KS[k]) return KS[k];
    var sr = ctx.sampleRate, n = Math.floor(sr * 2.2), N = Math.max(2, Math.round(sr / f)), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < N; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = last; }
    for (var j = N; j < n; j++) d[j] = 0.497 * (d[j - N] + d[j - N - 1 < 0 ? 0 : j - N - 1]);
    return (KS[k] = b);
  }
  function harp(at, f, peak, pan) { var g = voice(at, pan), s = ctx.createBufferSource(), lp = filt('lowpass', 4200, 0.5); s.buffer = ksBuf(f); s.connect(lp); lp.connect(g); g.gain.setValueAtTime(peak, at); g.gain.setTargetAtTime(0.0001, at + 1.4, 0.3); s.start(at); }
  function clink(at, peak, pan) { partials(at, 2380, [[1, 1, 0.34], [1.63, 0.6, 0.22], [2.57, 0.3, 0.12], [3.9, 0.12, 0.06]], peak, pan); }
  function bird(at, peak, pan) {
    var g = voice(at, pan), o = ctx.createOscillator(), b = rnd(2900, 3600); o.type = 'sine'; o.connect(g); o.frequency.setValueAtTime(b, at);
    g.gain.setValueAtTime(0.0001, at);
    for (var i = 0; i < 3; i++) { var t = at + i * 0.11; o.frequency.setValueAtTime(b, t); o.frequency.exponentialRampToValueAtTime(b * 1.45, t + 0.035); o.frequency.exponentialRampToValueAtTime(b * 1.05, t + 0.07); g.gain.linearRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(peak * 0.05, t + 0.08); }
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.42); o.start(at); o.stop(at + 0.45);
  }
  function noiseHit(at, type, f, q, peak, dec, pan, f2) { var g = voice(at, pan), s = src('white', false), x = filt(type, f, q); if (f2) x.frequency.exponentialRampToValueAtTime(f2, at + dec); s.connect(x); x.connect(g); env(g, at, 0.003, peak, dec); s.start(at, Math.random() * 4, dec + 0.05); }
  function thump(at, f, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.45, at + 0.12); o.connect(g); env(g, at, 0.003, peak, 0.16); o.start(at); o.stop(at + 0.22); }
  function paper(at, dur, peak, pan) {
    var g = voice(at, pan), s = src('pink', false), bp = filt('bandpass', 1800, 0.9), am = gain(0); s.connect(bp); bp.connect(am); am.connect(g);
    bp.frequency.setValueAtTime(1400, at); bp.frequency.exponentialRampToValueAtTime(4200, at + dur);
    am.gain.setValueAtTime(0, at); for (var i = 0; i < 6; i++) am.gain.linearRampToValueAtTime(rnd(0.3, 1), at + dur * (i + 1) / 7);
    env(g, at, dur * 0.25, peak, dur * 0.8); s.start(at, Math.random() * 4, dur + 0.1);
  }
  function crystal(at, f, peak, pan) {
    [[1, 1], [1.0035, 0.8], [2.01, 0.3], [2.99, 0.14]].forEach(function (x) { var g = voice(at, pan); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak * x[1], at + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, at + 3.2); osc('sine', f * x[0], at, at + 3.3, g); });
  }
  function jelly(at, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(), v = ctx.createOscillator(), vg = gain(30); o.type = 'sine'; o.frequency.setValueAtTime(320, at); o.frequency.exponentialRampToValueAtTime(520, at + 0.09); v.frequency.value = 22; v.connect(vg); vg.connect(o.frequency); o.connect(g); env(g, at, 0.006, peak, 0.13); o.start(at); v.start(at); o.stop(at + 0.18); v.stop(at + 0.18); }
  function cream(at, peak, pan) { noiseHit(at, 'lowpass', 900, 0.6, peak * 0.7, 0.09, pan); var g = voice(at, pan); env(g, at, 0.01, peak * 0.5, 0.1); osc('sine', 240, at, at + 0.14, g); }

  var PENT = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];
  function pick() { return PENT[3 + Math.floor(Math.random() * 7)]; }
  var CUE = {
    start: function (t) { for (var i = 0; i < 4; i++) chimeBar(t + i * 0.13 + rnd(0, 0.05), pick() * 1.5, 0.09, rnd(-0.7, 0.7)); [261.63, 392, 523.25, 587.33].forEach(function (f, i) { piano(t + 0.18 + i * 0.07, f, 0.12, (i - 1.5) * 0.2, 2.6); }); },
    pause: function (t) { drop(t, 820, 0.6, -0.2); bubble(t + 0.12, 520, 0.3, 0.2); bubble(t + 0.2, 640, 0.22, 0.3); },
    resume: function (t) { xylo(t, 783.99, 0.3, -0.2); xylo(t + 0.1, 1046.5, 0.3, 0.2); handbell(t + 0.2, 1568, 0.07, 0); },
    done: function (t) { [1046.5, 1318.51, 1567.98, 1318.51, 1760, 2093].forEach(function (f, i) { musicbox(t + i * 0.2, f, 0.16, rnd(-0.3, 0.3)); }); [261.63, 329.63, 392, 523.25, 659.25].forEach(function (f, i) { harp(t + 0.05 + i * 0.09, f, 0.32, (i - 2) * 0.2); }); },
    brk: function (t) { clink(t, 0.3, -0.25); clink(t + 0.16, 0.2, -0.2); bird(t + 0.42, 0.09, 0.5); bird(t + 0.95, 0.07, 0.6); },
    task: function (t) { thump(t, 150, 0.8, 0); noiseHit(t, 'lowpass', 1200, 0.7, 0.35, 0.06, 0); paper(t + 0.12, 0.22, 0.5, 0.2); },
    level: function (t) { crystal(t, 1046.5, 0.08, -0.2); crystal(t + 0.05, 1567.98, 0.06, 0.2); [2093, 2349.3, 2637, 3136, 3520].forEach(function (f, i) { chimeBar(t + 0.3 + i * 0.09, f, 0.05, (i - 2) * 0.3); }); },
    unlock: function (t) { thump(t, 190, 0.3, 0); paper(t + 0.04, 0.3, 0.14, -0.2); noiseHit(t + 0.32, 'bandpass', 2000, 1.4, 0.12, 0.26, 0.3, 7000); [1318.51, 1567.98, 2093].forEach(function (f, i) { chimeBar(t + 0.42 + i * 0.07, f, 0.07, 0.2); }); },
    page: function (t) { paper(t, 0.18, 0.6, rnd(-0.3, 0.3)); },
    plant: function (t) { thump(t, 120, 0.6, 0); noiseHit(t, 'lowpass', 700, 0.6, 0.3, 0.1, 0); chimeBar(t + 0.12, 2093, 0.08, 0.3); },
    harvest: function (t) { [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) { harp(t + i * 0.06, f, 0.26, (i - 2) * 0.2); }); chimeBar(t + 0.36, 2637, 0.06, 0); },
    bloom: function (t) { [1567.98, 2093, 2637].forEach(function (f, i) { musicbox(t + i * 0.14, f, 0.1, 0.2); }); },
    tap: function (t, v) { (v === 'drop' ? function () { drop(t, 1100, 0.4, 0); } : v === 'cream' ? function () { cream(t, 0.45, 0); } : function () { jelly(t, 0.35, 0); })(); }
  };
  var lastCue = {};
  function cue(name, v) {
    if (!CUE[name] || !ready()) return;
    var now = ctx.currentTime; if (lastCue[name] && now - lastCue[name] < 0.06) return; lastCue[name] = now;
    try { CUE[name](now + 0.02, v); } catch (e) { /* 音效失敗不影響操作 */ }
  }
  // 舊介面相容：chime('focus'／'break')、tick()
  function chime(kind) { cue(kind === 'break' ? 'brk' : 'done'); }
  function tick() { cue('tap'); }

  window.TLSound = { TRACKS: TRACKS, ready: ready, set: set, pan: pan, master: master, stopAll: stopAll, playing: playing, chime: chime, tick: tick, cue: cue, CUES: Object.keys(CUE), ok: function () { return !!(window.AudioContext || window.webkitAudioContext); } };
})();
