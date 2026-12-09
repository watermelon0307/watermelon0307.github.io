/* 時光研究所的音境工作室引擎（os/timelab-sound.js，window.TLSound）
 * 所有環境音都是 WebAudio 即時合成的（雜訊加濾波、隨機排程的短音、撥弦、泛音鐘），沒有錄音檔：不佔下載空間、可以無限循環不重複。
 * 音庫 LIB：十個分類（天氣雨聲、森林自然、海洋水聲、動物陪伴、居家生活、學習工作、城市交通、ASMR、白噪音、幻想世界）。
 * 每一軌可以調：音量 0～100、左右聲道、距離（近／中／遠）、速度 0.75～1.25、頻率（持續／偶爾／隨機）、淡入淡出 1～60 秒、
 *   循環（單次／無縫／隨機段落）、3D 位置（開空間聲場時用 HRTF）。整體：殘響（房間／教室／大廳／森林／洞穴）、響度平衡、總音量。
 * 也可以匯入自己的音檔（MP3／WAV／OGG／M4A，解碼後循環播放；檔案本身由 timelab-studio.js 存在 IndexedDB）。
 * 只在這一頁開著時播放：瀏覽器不讓網頁在背景常駐放聲音。
 * 介面音效 cue()：每種介面主題有自己的「點按／開始／暫停／完成」四個音（12 種主題＋雨夜書房），都是模擬真實樂器的合成音，不用方波、不用 8-bit 音色。 */
(function () {
  'use strict';
  var CATS = [['rain', '天氣雨聲'], ['forest', '森林自然'], ['water', '海洋水聲'], ['animal', '動物陪伴'], ['home', '居家生活'], ['study', '學習工作'], ['city', '城市交通'], ['asmr', 'ASMR'], ['noise', '白噪音'], ['fantasy', '幻想世界']];
  var ctx = null, out = null, comp = null, rvIn = null, rvCv = null, rvOut = null, NB = {}, T = {}, masterV = 0.8, wetV = 0.3, rvName = 'room', d3 = false, balOn = true, USER = {};

  function ready() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      try { ctx = new AC(); } catch (e) { return false; }
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(ctx.destination);
      out = ctx.createGain(); out.gain.value = masterV; out.connect(comp);
      rvIn = ctx.createGain(); rvCv = ctx.createConvolver(); rvOut = ctx.createGain(); rvOut.gain.value = wetV;
      rvIn.connect(rvCv); rvCv.connect(rvOut); rvOut.connect(out); rvCv.buffer = irFor(rvName);
      NB.white = noise('white'); NB.pink = noise('pink'); NB.brown = noise('brown');
      try { var L = ctx.listener; if (L.forwardZ) { L.forwardX.value = 0; L.forwardY.value = 0; L.forwardZ.value = -1; L.upY.value = 1; } else if (L.setOrientation) L.setOrientation(0, 0, -1, 0, 1, 0); } catch (e) { /* 舊瀏覽器 */ }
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
      var f = Math.floor(ctx.sampleRate * 0.05);   // 頭尾交叉淡化，循環時不會喀一聲
      for (var j = 0; j < f; j++) { var a = j / f; d[j] = d[j] * a + d[n - f + j] * (1 - a); }
    }
    return b;
  }
  // 殘響：用衰減的雜訊做脈衝響應（洞穴另外加幾個回聲）
  var RV = { room: [0.55, 0.15, 0], classroom: [1.0, 0.35, 0], hall: [2.6, 0.45, 0], forest: [1.5, 0.75, 0], cave: [3.6, 0.85, 1] };
  function irFor(name) {
    var P = RV[name] || RV.room, sr = ctx.sampleRate, n = Math.floor(sr * Math.min(4.2, P[0] + 0.3)), ir = ctx.createBuffer(2, n, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = ir.getChannelData(ch), lp = 0, k = 1 - P[1] * 0.92;
      for (var i = 0; i < n; i++) { var t = i / sr, w = Math.random() * 2 - 1; lp += (w - lp) * k; d[i] = lp * Math.pow(10, -3 * t / P[0]) * (i < 160 ? i / 160 : 1); }
      if (P[2]) [0.19, 0.38, 0.61, 0.9].forEach(function (s, j) { var at = Math.floor(sr * (s + ch * 0.013)); for (var q = 0; q < 300 && at + q < n; q++) d[at + q] += (Math.random() * 2 - 1) * 0.5 * Math.pow(0.55, j) * (1 - q / 300); });
    }
    return ir;
  }
  function filt(type, f, q) { var x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q != null) x.Q.value = q; return x; }
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(L) { return L[Math.floor(Math.random() * L.length)]; }
  var PENT = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093];

  // ===================== 音庫 =====================
  // 每一個聲音是一個配方函式 f(h)，h 提供這一軌專用的小工具：
  //   h.B(雜訊色, 濾波, 頻率, Q, 音量) 持續的底噪（回傳 {f 濾波器, g 音量}）
  //   h.L(速度, 深度, 參數) 低頻振盪；h.D(參數, 最短ms, 最長ms, 最小, 最大, 時間常數) 隨機漂移
  //   h.E(最短ms, 最長ms, fn(t)) 隨機間隔重複的事件（跟著速度、頻率設定）
  //   h.N(t, 雜訊色, 長度, 濾波, 頻率, Q, 音量, 聲道, 掃到的頻率) 一次雜訊；h.T(t, 頻率, 長度, 音量, 波形, 掃到的頻率, 聲道) 一次音
  //   h.K(t, 頻率, 音量, 聲道) 撥弦；h.C(t, 頻率, 音量, 聲道, 泛音組) 鐘／鈴；h.P(t, 頻率, 音量, 聲道) 水滴；h.O(頻率, 音量, 波形) 持續的音
  var R = {}, LIB = [];
  function S(id, n, cat, cal, fn) { R[id] = fn; LIB.push([id, n, cat, cal]); }
  var BELL = [[1, 1, 2.4], [2.76, 0.42, 1.3], [5.4, 0.2, 0.6], [8.93, 0.08, 0.3]], GLASS = [[1, 1, 1.4], [2.32, 0.5, 0.9], [4.25, 0.25, 0.45]], CLINK = [[1, 1, 0.3], [1.63, 0.6, 0.2], [2.57, 0.3, 0.12], [3.9, 0.12, 0.06]];
  function rainBed(h, g, hp, lp) { h.B('pink', 'highpass', hp || 450, null, g || 0.9).f.connect(h.lp(lp || 6500)); }
  function drops(h, a, b, lo, hi, g) { h.E(a, b, function (t) { h.N(t, 'white', rnd(0.02, 0.06), 'bandpass', rnd(lo, hi), 2, rnd(g * 0.3, g), rnd(-0.8, 0.8)); }); }
  function thunderEv(h, a, b, g) { h.E(a, b, function (t) { var d = rnd(3, 6), f = h.N(t, 'brown', d, 'lowpass', rnd(140, 260), 0.7, rnd(0.8, 1.4) * (g || 1), rnd(-0.5, 0.5)); f.frequency.setValueAtTime(rnd(500, 900), t); f.frequency.exponentialRampToValueAtTime(rnd(90, 160), t + d * 0.7); }); }
  function chirps(h, a, b, lo, hi, g) { h.E(a, b, function (t) { var n = 1 + Math.floor(Math.random() * 5), f = rnd(lo, hi), p = rnd(-0.8, 0.8), gap = rnd(0.07, 0.16), up = Math.random() < 0.5; for (var i = 0; i < n; i++) h.T(t + i * gap, f * rnd(0.95, 1.05), rnd(0.06, 0.13), rnd(g * 0.4, g), 'sine', f * (up ? rnd(1.25, 1.6) : rnd(0.65, 0.8)), p); }); }
  function windBed(h, lo, hi, g) { var b = h.B('pink', 'bandpass', (lo + hi) / 2, 0.9, g); h.D(b.f.frequency, 1800, 4500, lo, hi, 1.2); h.D(b.g.gain, 1800, 4500, g * 0.5, g * 1.4, 1.4); return b; }
  function crackle(h, a, b, g) { h.E(a, b, function (t) { h.N(t, 'white', rnd(0.004, 0.025), 'bandpass', rnd(1400, 4800), rnd(1, 4), rnd(g * 0.1, g), rnd(-0.4, 0.4)); }); }
  function bubbles(h, a, b, lo, hi, g) { h.E(a, b, function (t) { h.T(t, rnd(lo, hi), rnd(0.04, 0.09), rnd(g * 0.4, g), 'sine', 0, rnd(-0.6, 0.6), 1.7); }); }
  function murmur(h, g) { var b = h.B('pink', 'bandpass', 520, 0.6, g); h.D(b.g.gain, 250, 700, g * 0.6, g * 1.5, 0.25); h.B('brown', 'lowpass', 260, null, g * 0.6); }
  function steps(h, a, b, f, g) { h.E(a, b, function (t) { var n = 4 + Math.floor(Math.random() * 8), p = rnd(-0.8, 0.8), dp = rnd(-0.08, 0.08); for (var i = 0; i < n; i++) h.N(t + i * rnd(0.5, 0.6), 'brown', 0.05, 'bandpass', f * rnd(0.9, 1.1), 2, g * (0.6 + 0.4 * Math.sin(i / n * Math.PI)), Math.max(-1, Math.min(1, p + dp * i))); }); }
  function paperTurn(h, t, g) { var d = rnd(0.35, 0.6), f = h.N(t, 'white', d, 'bandpass', 900, 0.9, g, rnd(-0.3, 0.3)); f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(rnd(2600, 3800), t + d * 0.8); h.N(t + d * 0.85, 'pink', 0.09, 'lowpass', 900, 1, g * 0.85, 0); }
  function keyRun(h, t, g, deep) { var n = 3 + Math.floor(Math.random() * 12), at = t; for (var i = 0; i < n; i++) { var sp = Math.random() < 0.12; h.N(at, 'white', sp ? 0.05 : rnd(0.015, 0.03), 'bandpass', sp ? 1100 : rnd(deep ? 900 : 1800, deep ? 1800 : 3200), 2, (sp ? 0.35 : rnd(0.18, 0.32)) * g, rnd(-0.25, 0.25)); h.T(at, sp ? 140 : rnd(170, 230), 0.03, 0.08 * g, 'sine'); at += rnd(0.07, 0.2); } }
  function scratch(h, t, lo, hi, d, g) { var f = h.N(t, 'pink', d, 'bandpass', rnd(lo, hi), 1.4, g, rnd(-0.2, 0.2)); f.frequency.linearRampToValueAtTime(rnd(lo, hi), t + d); }
  function purr(h, g) { var amp = gain(0.45), br = gain(0.6); var s = h.src('brown'); s.connect(filt('lowpass', 170)).connect(amp); amp.connect(br); br.connect(filt('lowpass', 320)).connect(gain(1.4 * g)).connect(h.bus); h.L(23 + Math.random() * 3, 0.42, amp.gain, 'triangle'); h.L(0.32, 0.45, br.gain); }
  function waveBed(h, rate, g, lp) { var b = h.B('pink', 'lowpass', lp || 900, 0.5, g); h.L(rate, 600, b.f.frequency); h.L(rate, g * 0.84, b.g.gain); var c = h.B('brown', 'lowpass', 500, 0.5, g * 0.7); h.L(rate * 0.79, g * 0.6, c.g.gain); h.L(rate * 0.79, 250, c.f.frequency); }
  function tick(h, period, hi, lo, g) {
    var n = 0, next = ctx.currentTime + 0.2, tr = h.tr;
    var go = function () { if (!tr.live) return; while (next < ctx.currentTime + 1.2) { var a = n++ % 2 === 0; h.N(next, 'white', 0.012, 'bandpass', a ? hi : lo, 7, 0.45 * g, 0); h.T(next, a ? hi * 0.45 : lo * 0.45, 0.02, 0.05 * g, 'sine'); next += period / tr.sp; } tr.timers.push(setTimeout(go, 400)); };
    go();
  }
  function melody(h, a, b, scale, fn, g) { var i = Math.floor(Math.random() * scale.length); h.E(a, b, function (t) { i = Math.max(0, Math.min(scale.length - 1, i + pick([-2, -1, -1, 1, 1, 2, 0]))); fn(t, scale[i], g); }); }

  // ---- 天氣雨聲 ----
  S('rain', '窗外雨聲', 'rain', 1, function (h) { rainBed(h); h.B('white', 'highpass', 5200, null, 0.12); drops(h, 40, 160, 2500, 6000, 0.12); });
  S('rainlight', '細雨', 'rain', 1.3, function (h) { rainBed(h, 0.45, 900, 7000); drops(h, 90, 300, 3000, 7000, 0.08); });
  S('rainheavy', '滂沱大雨', 'rain', 0.8, function (h) { rainBed(h, 1, 300, 8000); h.B('brown', 'lowpass', 500, null, 0.3); drops(h, 20, 70, 2000, 6000, 0.14); });
  S('rainglass', '雨打玻璃', 'rain', 1.1, function (h) { rainBed(h, 0.5, 600, 4500); h.E(60, 250, function (t) { h.N(t, 'white', 0.015, 'bandpass', rnd(1800, 3500), 6, rnd(0.08, 0.22), rnd(-0.9, 0.9)); }); h.E(1500, 4000, function (t) { h.P(t, rnd(1200, 2600), 0.06, rnd(-0.7, 0.7)); }); });
  S('umbrella', '傘上的雨', 'rain', 1.1, function (h) { h.B('pink', 'bandpass', 2000, 0.5, 0.2); h.B('brown', 'lowpass', 400, null, 0.15); h.E(25, 90, function (t) { h.N(t, 'white', 0.03, 'bandpass', rnd(900, 1800), 3, rnd(0.1, 0.3), rnd(-0.5, 0.5)); }); });
  S('tent', '帳篷雨聲', 'rain', 1, function (h) { h.B('brown', 'lowpass', 700, null, 0.35); h.B('pink', 'bandpass', 1500, 0.6, 0.1); h.E(30, 110, function (t) { h.N(t, 'brown', 0.05, 'lowpass', rnd(300, 600), 1, rnd(0.2, 0.6), rnd(-0.6, 0.6)); }); });
  S('roof', '屋簷滴水', 'rain', 1.1, function (h) { rainBed(h, 0.25, 500, 3000); h.E(400, 1500, function (t) { h.P(t, rnd(600, 1000), 0.12, rnd(-0.6, 0.6)); h.N(t + 0.01, 'white', 0.05, 'bandpass', 2500, 1.5, 0.05, 0); }); });
  S('drizzle', '毛毛雨', 'rain', 1.5, function (h) { h.B('white', 'highpass', 4000, null, 0.1); var b = h.B('pink', 'bandpass', 2500, 0.4, 0.15); h.L(0.07, 0.06, b.g.gain); });
  S('storm', '暴風雨', 'rain', 0.75, function (h) { rainBed(h, 0.95, 300, 7500); windBed(h, 300, 900, 0.45); drops(h, 25, 80, 2000, 6000, 0.12); thunderEv(h, 8000, 20000, 1); });
  S('thunder', '遠處雷聲', 'rain', 1, function (h) { h.B('brown', 'lowpass', 90, null, 0.25); thunderEv(h, 9000, 26000, 1); });
  S('snowwind', '雪夜寒風', 'rain', 1, function (h) { windBed(h, 350, 700, 0.6); h.B('white', 'highpass', 3500, null, 0.03); h.E(9000, 20000, function (t) { var o = h.T(t, rnd(900, 1300), 3.5, 0.012, 'sine', rnd(700, 1500), rnd(-0.6, 0.6)); return o; }); });
  S('hail', '冰雹', 'rain', 0.9, function (h) { h.B('white', 'highpass', 3000, null, 0.08); h.E(15, 60, function (t) { h.N(t, 'white', rnd(0.008, 0.02), 'bandpass', rnd(3500, 7000), 4, rnd(0.1, 0.35), rnd(-0.9, 0.9)); }); });
  S('cityrain', '雨夜街道', 'rain', 1, function (h) { rainBed(h, 0.7, 450, 6000); h.B('brown', 'lowpass', 200, null, 0.3); h.E(5000, 14000, function (t) { var f = h.N(t, 'pink', 2.4, 'bandpass', 400, 1.2, 0.35, rnd(-0.8, 0.8), 1200); return f; }); });
  S('forestrain', '林間雨', 'rain', 1, function (h) { rainBed(h, 0.7, 400, 3500); h.E(200, 900, function (t) { h.N(t, 'brown', 0.05, 'bandpass', rnd(800, 1500), 2, rnd(0.2, 0.45), rnd(-0.9, 0.9)); }); chirps(h, 9000, 25000, 2400, 3800, 0.05); });
  S('monsoon', '午後雷陣雨', 'rain', 0.75, function (h) { rainBed(h, 1, 300, 8000); h.B('brown', 'lowpass', 400, null, 0.35); drops(h, 20, 60, 2000, 6500, 0.14); thunderEv(h, 6000, 15000, 1.3); });
  S('puddle', '雨中水窪', 'rain', 1.1, function (h) { rainBed(h, 0.4, 600, 5000); h.E(50, 200, function (t) { h.P(t, rnd(1500, 3000), 0.05, rnd(-0.8, 0.8)); }); });
  // ---- 森林自然 ----
  S('wind', '森林微風', 'forest', 1, function (h) { windBed(h, 260, 950, 0.6); var lv = h.B('white', 'highpass', 3200, null, 0.04); h.D(lv.g.gain, 1500, 4000, 0.01, 0.07, 0.6); });
  S('birds', '清晨鳥鳴', 'forest', 1, function (h) { h.B('pink', 'highpass', 2500, null, 0.02); chirps(h, 900, 5200, 2300, 4300, 0.12); });
  S('meadow', '草地微風', 'forest', 1.1, function (h) { var b = h.B('pink', 'bandpass', 800, 0.6, 0.35); h.D(b.g.gain, 2000, 5000, 0.18, 0.5, 1.5); h.E(1000, 3000, function (t) { h.N(t, 'pink', rnd(0.3, 0.8), 'bandpass', rnd(2500, 5000), 1, rnd(0.04, 0.1), rnd(-0.9, 0.9)); }); });
  S('leaves', '落葉沙沙', 'forest', 1.1, function (h) { windBed(h, 200, 500, 0.25); h.E(150, 600, function (t) { h.N(t, 'pink', rnd(0.1, 0.4), 'bandpass', rnd(2500, 4200), 0.8, rnd(0.06, 0.2), rnd(-0.9, 0.9)); }); });
  S('stream', '小溪', 'forest', 1, function (h) { h.B('white', 'bandpass', 1500, 0.3, 0.22); h.B('pink', 'lowpass', 900, null, 0.3); bubbles(h, 20, 80, 400, 1800, 0.05); });
  S('cicada', '夏日蟬鳴', 'forest', 0.8, function (h) { var b = h.B('white', 'bandpass', 6000, 8, 0.3); h.L(90, 0.22, b.g.gain); h.L(0.08, 0.12, b.g.gain); });
  S('crickets', '夏夜蟋蟀', 'forest', 1, function (h) { [-0.6, 0.5].forEach(function (p, k) { h.E(400 + k * 120, 900 + k * 200, function (t) { var f = rnd(4200, 4600) - k * 300; for (var i = 0; i < 3; i++) h.T(t + i * 0.035, f, 0.02, 0.05, 'sine', 0, p); }); }); });
  S('frogs', '青蛙合唱', 'forest', 1, function (h) { h.E(800, 2500, function (t) { var n = 2 + Math.floor(Math.random() * 2), f = rnd(400, 700), p = rnd(-0.8, 0.8); for (var i = 0; i < n; i++) h.N(t + i * 0.1, 'brown', 0.08, 'bandpass', f, 8, 0.5, p); }); h.B('pink', 'highpass', 3000, null, 0.01); });
  S('owl', '夜晚貓頭鷹', 'forest', 1, function (h) { h.E(8000, 20000, function (t) { var p = rnd(-0.7, 0.7); h.T(t, 420, 0.35, 0.08, 'sine', 400, p); h.T(t + 0.55, 430, 0.5, 0.07, 'sine', 380, p); }); h.E(500, 1000, function (t) { h.T(t, rnd(4000, 4400), 0.02, 0.015, 'sine', 0, rnd(-0.5, 0.5)); }); });
  S('woodpecker', '啄木鳥', 'forest', 1, function (h) { h.E(10000, 25000, function (t) { var n = 10 + Math.floor(Math.random() * 7), p = rnd(-0.8, 0.8); for (var i = 0; i < n; i++) h.N(t + i * 0.05, 'brown', 0.015, 'bandpass', 900, 3, 0.5, p); }); chirps(h, 4000, 12000, 2500, 4000, 0.05); });
  S('campfire', '森林營火', 'forest', 1, function (h) { h.B('brown', 'lowpass', 380, null, 0.5); crackle(h, 30, 220, 0.5); h.E(500, 1000, function (t) { h.T(t, rnd(4000, 4400), 0.02, 0.012, 'sine', 0, rnd(-0.6, 0.6)); }); });
  S('bamboo', '竹林', 'forest', 1, function (h) { windBed(h, 300, 800, 0.4); h.E(1500, 5000, function (t) { var p = rnd(-0.8, 0.8), f = rnd(300, 500); h.T(t, f, 0.08, 0.12, 'triangle', 0, p); h.N(t, 'white', 0.02, 'bandpass', f * 3, 3, 0.15, p); }); });
  S('treetop', '樹梢風聲', 'forest', 1, function (h) { windBed(h, 1200, 2500, 0.3); h.E(400, 1200, function (t) { h.N(t, 'pink', rnd(0.2, 0.6), 'bandpass', rnd(3000, 5000), 1, 0.06, rnd(-0.9, 0.9)); }); });
  S('valley', '山谷回聲', 'forest', 1, function (h) { windBed(h, 200, 500, 0.35); h.E(6000, 15000, function (t) { var f = rnd(2000, 3000), p = rnd(-0.7, 0.7); for (var k = 0; k < 3; k++) h.T(t + k * 0.45, f, 0.18, 0.06 * Math.pow(0.45, k), 'sine', f * 0.8, -p * (k % 2 ? 1 : -1)); }); });
  S('waterfall', '瀑布', 'forest', 0.8, function (h) { h.B('white', 'lowpass', 3000, null, 0.5); h.B('pink', 'lowpass', 600, null, 0.5); h.B('brown', 'lowpass', 200, null, 0.4); });
  // ---- 海洋水聲 ----
  S('waves', '海浪聲', 'water', 1, function (h) { waveBed(h, 0.105, 0.5); });
  S('wavesoft', '輕柔海浪', 'water', 1.1, function (h) { waveBed(h, 0.07, 0.42, 650); });
  S('shore', '沙灘浪花', 'water', 1, function (h) { waveBed(h, 0.1, 0.45); h.E(6000, 10000, function (t) { h.N(t, 'white', rnd(1.5, 3), 'highpass', 3000, 0.7, 0.08, rnd(-0.6, 0.6)); }); });
  S('underwater', '深海', 'water', 1, function (h) { h.B('brown', 'lowpass', 250, null, 0.6); h.O(55, 0.05, 'sine'); bubbles(h, 1000, 4000, 120, 400, 0.08); });
  S('bubbles', '氣泡', 'water', 1, function (h) { h.B('brown', 'lowpass', 200, null, 0.2); bubbles(h, 80, 400, 300, 1200, 0.12); });
  S('gulls', '海鷗', 'water', 1, function (h) { waveBed(h, 0.09, 0.2, 700); h.E(7000, 20000, function (t) { var n = 2 + Math.floor(Math.random() * 3), p = rnd(-0.8, 0.8); for (var i = 0; i < n; i++) h.T(t + i * 0.26, rnd(1100, 1300), 0.24, 0.05, 'triangle', rnd(800, 950), p); }); });
  S('boat', '小船搖晃', 'water', 1, function (h) { var b = h.B('pink', 'lowpass', 700, null, 0.35); h.L(0.25, 0.2, b.g.gain); h.E(4000, 10000, function (t) { h.T(t, rnd(140, 220), rnd(0.4, 0.8), 0.05, 'triangle', rnd(120, 240), rnd(-0.4, 0.4)); }); });
  S('harbor', '港口', 'water', 1, function (h) { waveBed(h, 0.08, 0.25, 600); h.E(6000, 15000, function (t) { h.C(t, 520, 0.08, rnd(-0.5, 0.5), BELL); }); h.E(15000, 40000, function (t) { h.T(t, 1200, 0.25, 0.03, 'triangle', 900, rnd(-0.8, 0.8)); }); });
  S('drips', '洞穴滴水', 'water', 1.1, function (h) { h.B('brown', 'lowpass', 150, null, 0.3); h.E(600, 3000, function (t) { var f = rnd(600, 1600), p = rnd(-0.8, 0.8); h.P(t, f, 0.12, p); h.P(t + 0.32, f, 0.04, -p); }); });
  S('fountain', '噴水池', 'water', 0.9, function (h) { h.B('white', 'bandpass', 2500, 0.4, 0.28); h.B('pink', 'lowpass', 1500, null, 0.3); bubbles(h, 60, 200, 500, 1500, 0.04); });
  S('lake', '湖畔', 'water', 1, function (h) { var b = h.B('pink', 'lowpass', 500, null, 0.3); h.L(0.2, 0.15, b.g.gain); windBed(h, 300, 700, 0.12); h.E(3000, 9000, function (t) { h.N(t, 'brown', 0.08, 'bandpass', rnd(400, 600), 8, 0.2, rnd(-0.8, 0.8)); }); });
  S('rainsea', '海上的雨', 'water', 0.9, function (h) { waveBed(h, 0.09, 0.4); rainBed(h, 0.4, 700, 6000); });
  S('aquarium', '水族箱', 'water', 1, function (h) { h.O(100, 0.03, 'sine'); h.B('brown', 'lowpass', 120, null, 0.25); bubbles(h, 40, 140, 600, 1600, 0.05); });
  S('bath', '泡澡', 'water', 1, function (h) { h.E(4000, 9000, function (t) { h.N(t, 'pink', rnd(1, 2), 'lowpass', 900, 0.7, 0.3, rnd(-0.5, 0.5)); }); h.E(1500, 5000, function (t) { h.P(t, rnd(800, 1600), 0.06, rnd(-0.6, 0.6)); }); });
  S('tide', '退潮的小石子', 'water', 1, function (h) { waveBed(h, 0.08, 0.4); h.E(40, 160, function (t) { h.N(t, 'white', 0.005, 'bandpass', rnd(3000, 6000), 3, rnd(0.02, 0.08), rnd(-0.9, 0.9)); }); });
  // ---- 動物陪伴 ----
  S('cat', '貓咪呼嚕', 'animal', 1, function (h) { purr(h, 1); });
  S('catsleep', '貓咪睡覺', 'animal', 1.1, function (h) { purr(h, 0.7); h.E(15000, 40000, function (t) { h.N(t, 'pink', 1.2, 'lowpass', 700, 0.7, 0.2, 0); }); });
  S('kitten', '小貓喵喵', 'animal', 1, function (h) { purr(h, 0.4); h.E(20000, 60000, function (t) { var p = rnd(-0.5, 0.5), o = h.T(t, 480, 0.5, 0.05, 'sine', 0, p); o.frequency.linearRampToValueAtTime(760, t + 0.18); o.frequency.linearRampToValueAtTime(520, t + 0.48); }); });
  S('dog', '小狗打呼', 'animal', 1, function (h) { var b = h.B('brown', 'lowpass', 400, null, 0.4); h.L(0.25, 0.3, b.g.gain); h.E(4000, 4000, function (t) { h.N(t + 2, 'pink', 0.8, 'bandpass', 1800, 4, 0.03, 0); }); });
  S('puppy', '小狗腳步', 'animal', 1, function (h) { h.E(2000, 8000, function (t) { var n = 6 + Math.floor(Math.random() * 7), p = rnd(-0.8, 0.8); for (var i = 0; i < n; i++) h.N(t + i * rnd(0.12, 0.18), 'brown', 0.02, 'bandpass', 1500, 2, 0.3, p); }); });
  S('hamster', '倉鼠滾輪', 'animal', 1, function (h) { h.E(8000, 18000, function (t) { var n = 10 + Math.floor(Math.random() * 20); for (var i = 0; i < n; i++) h.T(t + i * 0.4, rnd(2100, 2300), 0.04, 0.02, 'sine', 0, 0.2); }); h.E(2000, 6000, function (t) { h.N(t, 'pink', 0.4, 'bandpass', 3000, 1, 0.05, -0.3); }); });
  S('birdcage', '窗邊小鳥', 'animal', 1, function (h) { chirps(h, 500, 2500, 2600, 4200, 0.12); });
  S('horse', '遠方馬蹄', 'animal', 1, function (h) { h.E(12000, 25000, function (t) { var n = 12 + Math.floor(Math.random() * 10), p0 = rnd(-1, 0); for (var i = 0; i < n; i++) { var a = t + Math.floor(i / 2) * 0.5 + (i % 2) * 0.12; h.N(a, 'brown', 0.03, 'bandpass', 700, 3, 0.25, p0 + i / n); } }); });
  S('chick', '小雞', 'animal', 1, function (h) { h.E(300, 1500, function (t) { h.T(t, rnd(2600, 3200), 0.08, 0.04, 'sine', rnd(2000, 2400), rnd(-0.6, 0.6)); }); });
  S('dove', '斑鳩', 'animal', 1, function (h) { h.E(10000, 20000, function (t) { var p = rnd(-0.6, 0.6); [0, 0.5, 0.75].forEach(function (d, i) { h.T(t + d, i === 1 ? 500 : 440, 0.35, 0.05, 'sine', 400, p); }); }); });
  S('whale', '鯨魚歌聲', 'animal', 1, function (h) { h.B('brown', 'lowpass', 200, null, 0.35); h.E(8000, 20000, function (t) { var f = rnd(200, 400); h.T(t, f, rnd(2, 4), 0.06, 'sine', f * rnd(1.3, 1.8), rnd(-0.6, 0.6)); }); });
  S('bees', '蜜蜂花園', 'animal', 1, function (h) { [0, 1].forEach(function (k) { var o = h.O(rnd(180, 240), 0.012, 'triangle'), p = h.pan(o.out); h.D(p, 2000, 5000, -0.8, 0.8, 1.5); }); chirps(h, 6000, 15000, 2600, 4000, 0.04); });
  S('ducks', '小鴨', 'animal', 1, function (h) { h.E(3000, 9000, function (t) { var p = rnd(-0.8, 0.8); h.N(t, 'brown', 0.12, 'bandpass', 900, 5, 0.4, p); h.T(t, 500, 0.1, 0.03, 'triangle', 420, p); }); waveBed(h, 0.15, 0.1, 500); });
  S('bunny', '兔子吃草', 'animal', 1, function (h) { h.E(2000, 6000, function (t) { var n = 4 + Math.floor(Math.random() * 5); for (var i = 0; i < n; i++) h.N(t + i * 0.08, 'white', 0.02, 'bandpass', 2500, 2, 0.15, 0.1); }); });
  S('dolphin', '海豚', 'animal', 1, function (h) { h.B('brown', 'lowpass', 250, null, 0.3); h.E(5000, 15000, function (t) { var p = rnd(-0.7, 0.7), f = rnd(3000, 4500); h.T(t, f, 0.5, 0.025, 'sine', f * rnd(1.2, 1.5), p); for (var i = 0; i < 8; i++) h.N(t + 0.6 + i * 0.03, 'white', 0.004, 'highpass', 4000, 1, 0.08, p); }); });
  // ---- 居家生活 ----
  S('fire', '壁爐燃燒', 'home', 1, function (h) { h.B('brown', 'lowpass', 380, null, 0.55); crackle(h, 30, 220, 0.5); h.E(1500, 6000, function (t) { h.N(t, 'white', rnd(0.03, 0.07), 'bandpass', rnd(600, 1400), 1.5, rnd(0.4, 0.8), rnd(-0.3, 0.3)); }); });
  S('clock', '時鐘滴答', 'home', 1, function (h) { tick(h, 1, 4200, 3300, 1); });
  S('kettle', '燒開水', 'home', 0.8, function (h) { var b = h.B('white', 'bandpass', 2000, 2, 0.02), tr = h.tr; var cyc = function () { if (!tr.live) return; var t = ctx.currentTime; b.f.frequency.setValueAtTime(1800, t); b.f.frequency.linearRampToValueAtTime(4500, t + 25); b.g.gain.setValueAtTime(0.01, t); b.g.gain.linearRampToValueAtTime(0.12, t + 25); b.g.gain.linearRampToValueAtTime(0.01, t + 32); tr.timers.push(setTimeout(cyc, 40000)); }; cyc(); bubbles(h, 300, 900, 200, 500, 0.03); });
  S('teapour', '倒茶', 'home', 1, function (h) { h.E(20000, 45000, function (t) { var d = rnd(2, 3), f = h.N(t, 'pink', d, 'bandpass', 900, 1.5, 0.3, 0.2, 1600); for (var i = 0; i < 10; i++) h.T(t + i * d / 10, rnd(500, 900), 0.05, 0.02, 'sine', 0, 0.2, 1.6); h.C(t + d + 0.6, 2380, 0.08, -0.2, CLINK); return f; }); h.B('brown', 'lowpass', 200, null, 0.12); });
  S('washer', '洗衣機運轉', 'home', 0.9, function (h) { var b = h.B('brown', 'lowpass', 150, null, 0.5); h.L(0.5, 0.2, b.g.gain); var w = h.B('pink', 'lowpass', 600, null, 0.2); h.L(0.3, 0.15, w.g.gain); });
  S('fan', '電風扇', 'home', 0.9, function (h) { var b = h.B('pink', 'lowpass', 1200, null, 0.5); h.L(0.08, 0.15, b.g.gain); h.O(60, 0.02, 'sine'); });
  S('aircon', '冷氣', 'home', 0.9, function (h) { h.B('white', 'lowpass', 2500, null, 0.25); h.B('pink', 'lowpass', 600, null, 0.3); });
  S('fridge', '冰箱嗡嗡', 'home', 1, function (h) { h.O(50, 0.04, 'sine'); h.O(100, 0.015, 'sine'); h.B('brown', 'lowpass', 120, null, 0.3); h.E(30000, 90000, function (t) { h.N(t, 'brown', 0.05, 'bandpass', 600, 2, 0.3, 0); }); });
  S('dishes', '洗碗', 'home', 1, function (h) { var b = h.B('white', 'bandpass', 2500, 0.6, 0.15); h.D(b.g.gain, 3000, 8000, 0, 0.2, 0.3); h.E(2000, 6000, function (t) { h.C(t, rnd(2000, 3000), 0.06, rnd(-0.4, 0.4), CLINK); }); });
  S('cooking', '煮湯咕嘟', 'home', 1, function (h) { h.B('brown', 'lowpass', 300, null, 0.3); bubbles(h, 60, 200, 150, 500, 0.1); });
  S('vinyl', '黑膠底噪', 'home', 1.2, function (h) { h.B('pink', 'lowpass', 4000, null, 0.03); h.O(60, 0.008, 'sine'); h.E(20, 200, function (t) { h.N(t, 'white', rnd(0.002, 0.006), 'highpass', 3000, 1, rnd(0.05, 0.25), rnd(-0.3, 0.3)); }); });
  S('rocking', '搖椅', 'home', 1, function (h) { h.E(2200, 2200, function (t) { h.T(t, rnd(180, 260), 0.5, 0.04, 'triangle', rnd(150, 300), rnd(-0.2, 0.2)); }); h.B('brown', 'lowpass', 200, null, 0.1); });
  S('blanket', '被窩', 'home', 1.2, function (h) { h.B('brown', 'lowpass', 200, null, 0.25); h.E(6000, 18000, function (t) { h.N(t, 'pink', rnd(0.6, 1.4), 'bandpass', 1200, 0.7, 0.1, rnd(-0.4, 0.4)); }); });
  S('candle', '燭火', 'home', 1.3, function (h) { var b = h.B('pink', 'lowpass', 600, null, 0.12); h.D(b.g.gain, 300, 900, 0.06, 0.16, 0.2); crackle(h, 1500, 5000, 0.15); });
  S('wclock', '老座鐘', 'home', 1, function (h) { tick(h, 1.2, 2200, 1800, 0.9); h.E(60000, 120000, function (t) { h.C(t, 392, 0.06, 0, BELL); h.C(t + 1.4, 330, 0.06, 0, BELL); }); });
  // ---- 學習工作 ----
  S('page', '翻書聲', 'study', 1, function (h) { h.E(9000, 30000, function (t) { paperTurn(h, t, 0.35); }); });
  S('library', '圖書館', 'study', 1, function (h) { h.B('brown', 'lowpass', 240, null, 0.4); h.B('pink', 'highpass', 1800, null, 0.015); steps(h, 18000, 45000, 160, 0.5); h.E(20000, 60000, function (t) { paperTurn(h, t, 0.12); }); });
  S('keys', '鍵盤聲', 'study', 1, function (h) { h.E(600, 3200, function (t) { keyRun(h, t, 1); }); });
  S('pencil', '鉛筆書寫', 'study', 1.1, function (h) { h.E(1000, 5000, function (t) { var n = 3 + Math.floor(Math.random() * 6), at = t; for (var i = 0; i < n; i++) { var d = rnd(0.08, 0.3); scratch(h, at, 3000, 5000, d, 0.12); at += d + rnd(0.04, 0.15); } }); });
  S('pen', '鋼筆', 'study', 1.1, function (h) { h.E(1500, 5000, function (t) { var n = 2 + Math.floor(Math.random() * 4), at = t; for (var i = 0; i < n; i++) { var d = rnd(0.2, 0.6); scratch(h, at, 1800, 2400, d, 0.08); at += d + rnd(0.1, 0.3); } }); });
  S('mouse', '滑鼠點擊', 'study', 1, function (h) { h.E(2000, 10000, function (t) { var n = Math.random() < 0.3 ? 2 : 1; for (var i = 0; i < n; i++) h.N(t + i * 0.12, 'white', 0.008, 'bandpass', 3500, 4, 0.3, 0.3); }); });
  S('typewriter', '打字機', 'study', 0.9, function (h) { var c = 0; h.E(150, 400, function (t) { h.N(t, 'brown', 0.03, 'bandpass', 1200, 2, 0.4, rnd(-0.2, 0.2)); h.N(t, 'white', 0.02, 'bandpass', 3500, 3, 0.15, 0); if (++c % 40 === 0) { h.C(t + 0.3, 2100, 0.06, 0.4, GLASS); h.N(t + 0.6, 'pink', 0.5, 'bandpass', 1500, 2, 0.15, 0.3, 600); } }); });
  S('classroom', '教室自習', 'study', 1, function (h) { h.B('brown', 'lowpass', 300, null, 0.2); h.E(15000, 40000, function (t) { h.N(t, 'pink', 0.5, 'bandpass', 600, 2, 0.15, rnd(-0.8, 0.8), 300); }); h.E(3000, 9000, function (t) { scratch(h, t, 3000, 4500, 0.4, 0.05); }); h.E(20000, 50000, function (t) { paperTurn(h, t, 0.1); }); });
  S('office', '辦公室', 'study', 1, function (h) { h.B('brown', 'lowpass', 300, null, 0.2); h.B('pink', 'lowpass', 900, null, 0.05); h.E(2000, 7000, function (t) { keyRun(h, t, 0.35); }); });
  S('eraser', '橡皮擦', 'study', 1, function (h) { h.E(4000, 12000, function (t) { var n = 4 + Math.floor(Math.random() * 5); for (var i = 0; i < n; i++) h.N(t + i * 0.12, 'pink', 0.15, 'bandpass', 1800, 1, 0.15, 0.1); }); });
  S('highlighter', '螢光筆劃線', 'study', 1, function (h) { h.E(3000, 10000, function (t) { h.N(t, 'pink', 0.4, 'bandpass', 2500, 3, 0.1, 0.2, 3000); }); });
  S('calculator', '計算機', 'study', 1, function (h) { h.E(4000, 12000, function (t) { var n = 3 + Math.floor(Math.random() * 6); for (var i = 0; i < n; i++) { h.T(t + i * 0.18, 2600, 0.02, 0.015, 'sine'); h.N(t + i * 0.18, 'white', 0.01, 'bandpass', 3000, 3, 0.15, 0); } }); });
  S('cafestudy', '咖啡廳自習', 'study', 1, function (h) { murmur(h, 0.35); h.E(1500, 5000, function (t) { keyRun(h, t, 0.5); }); h.E(15000, 40000, function (t) { paperTurn(h, t, 0.15); }); });
  S('notebook', '筆記本翻頁', 'study', 1, function (h) { h.E(5000, 15000, function (t) { var d = rnd(0.2, 0.35), f = h.N(t, 'white', d, 'bandpass', 1200, 1, 0.25, rnd(-0.2, 0.2)); f.frequency.exponentialRampToValueAtTime(3500, t + d); }); });
  S('studyroom', '深夜書房', 'study', 1, function (h) { tick(h, 1, 4200, 3300, 0.6); h.E(3000, 9000, function (t) { scratch(h, t, 3000, 4500, 0.35, 0.06); }); var b = h.B('pink', 'lowpass', 900, null, 0.12); h.L(0.06, 0.03, b.g.gain); });
  // ---- 城市交通 ----
  S('cafe', '咖啡廳', 'city', 1, function (h) { murmur(h, 0.5); h.E(5000, 16000, function (t) { var p = rnd(-0.7, 0.7); h.T(t, rnd(2400, 3000), 0.6, 0.05, 'sine', 0, p); h.T(t, rnd(3600, 4200), 0.45, 0.03, 'sine', 0, p); }); h.E(7000, 20000, function (t) { h.N(t, 'brown', 0.12, 'lowpass', 300, 1, 0.5, rnd(-0.6, 0.6)); }); });
  S('traffic', '城市車流', 'city', 0.9, function (h) { h.B('brown', 'lowpass', 250, null, 0.5); h.E(3000, 10000, function (t) { var d = rnd(2, 4), f = h.N(t, 'pink', d, 'bandpass', 300, 1.2, 0.4, 0, 900); f.frequency.exponentialRampToValueAtTime(300, t + d); }); });
  S('train', '電車行進', 'city', 0.9, function (h) { h.B('brown', 'lowpass', 180, null, 0.5); h.B('white', 'bandpass', 3000, 0.5, 0.03); h.E(1200, 1200, function (t) { h.N(t, 'brown', 0.05, 'bandpass', 500, 2, 0.4, -0.2); h.N(t + 0.15, 'brown', 0.05, 'bandpass', 480, 2, 0.35, 0.2); }); });
  S('station', '車站', 'city', 1, function (h) { murmur(h, 0.3); steps(h, 3000, 9000, 2500, 0.08); h.E(40000, 90000, function (t) { [784, 659, 523].forEach(function (f, i) { h.C(t + i * 0.45, f, 0.05, 0, BELL); }); }); });
  S('subway', '地鐵', 'city', 0.8, function (h) { var b = h.B('brown', 'lowpass', 200, null, 0.55); h.L(0.05, 0.2, b.g.gain); h.B('pink', 'bandpass', 1200, 0.7, 0.12); });
  S('street', '夜晚街道', 'city', 1, function (h) { h.B('brown', 'lowpass', 220, null, 0.3); steps(h, 6000, 15000, 2500, 0.12); windBed(h, 300, 600, 0.12); });
  S('konbini', '午夜便利商店', 'city', 1, function (h) { h.O(120, 0.015, 'sine'); h.B('pink', 'lowpass', 800, null, 0.1); h.E(30000, 80000, function (t) { h.C(t, 880, 0.05, 0.3, GLASS); h.C(t + 0.35, 660, 0.05, 0.3, GLASS); }); h.E(15000, 40000, function (t) { h.T(t, 1500, 0.06, 0.02, 'sine'); h.T(t + 0.12, 1500, 0.06, 0.02, 'sine'); }); });
  S('crowd', '人群', 'city', 0.9, function (h) { var b = h.B('pink', 'bandpass', 650, 0.5, 0.45); h.D(b.f.frequency, 1500, 4000, 400, 900, 1); h.D(b.g.gain, 400, 1200, 0.3, 0.6, 0.3); });
  S('airport', '機場大廳', 'city', 1, function (h) { h.B('brown', 'lowpass', 300, null, 0.3); murmur(h, 0.2); h.E(50000, 100000, function (t) { [523, 659, 784, 1046].forEach(function (f, i) { h.C(t + i * 0.3, f, 0.04, 0, GLASS); }); }); });
  S('bus', '公車', 'city', 0.9, function (h) { var b = h.B('brown', 'lowpass', 120, null, 0.55); h.L(0.3, 0.1, b.g.gain); h.E(400, 1500, function (t) { h.N(t, 'white', 0.02, 'bandpass', 2000, 3, 0.04, rnd(-0.5, 0.5)); }); });
  S('bicycle', '腳踏車', 'city', 1, function (h) { h.E(600, 600, function (t) { h.N(t, 'white', 0.008, 'bandpass', 5000, 3, 0.05, 0); }); h.E(20000, 50000, function (t) { h.C(t, 2400, 0.06, 0.3, GLASS); h.C(t + 0.15, 2400, 0.05, 0.3, GLASS); }); windBed(h, 300, 700, 0.15); });
  S('citynight', '都市夜景', 'city', 1, function (h) { h.B('brown', 'lowpass', 200, null, 0.35); windBed(h, 400, 900, 0.18); h.E(8000, 20000, function (t) { h.N(t, 'pink', 3, 'bandpass', 500, 1, 0.12, rnd(-0.8, 0.8), 900); }); });
  S('festival', '祭典人潮', 'city', 0.9, function (h) { murmur(h, 0.35); h.E(900, 900, function (t) { h.T(t, 80, 0.25, 0.25, 'sine', 50, -0.2); }); melody(h, 400, 900, [880, 987.77, 1174.66, 1318.51, 1479.98], function (t, f, g) { h.T(t, f, 0.35, g, 'sine', 0, 0.3); }, 0.02); });
  S('rooftop', '頂樓的風', 'city', 1, function (h) { windBed(h, 300, 1000, 0.45); h.B('brown', 'lowpass', 180, null, 0.15); });
  S('tram', '路面電車', 'city', 1, function (h) { h.B('brown', 'lowpass', 200, null, 0.35); h.E(30000, 60000, function (t) { h.C(t, 1180, 0.08, 0, GLASS); h.C(t + 0.3, 1180, 0.08, 0, GLASS); }); });
  // ---- ASMR ----
  S('tapping', '指尖輕敲', 'asmr', 1, function (h) { h.E(800, 2500, function (t) { var n = 3 + Math.floor(Math.random() * 6), p = rnd(-0.8, 0.8); for (var i = 0; i < n; i++) { var f = rnd(400, 700); h.T(t + i * 0.11, f, 0.05, 0.08, 'triangle', 0, p); h.N(t + i * 0.11, 'white', 0.01, 'bandpass', f * 3, 3, 0.1, p); } }); });
  S('brushing', '刷子刷麥', 'asmr', 1, function (h) { h.E(500, 900, function (t) { h.N(t, 'pink', 0.4, 'bandpass', 3000, 1, 0.15, rnd(-0.6, 0.6), 5000); }); });
  S('crinkle', '揉紙', 'asmr', 1, function (h) { h.E(1500, 5000, function (t) { var n = 15 + Math.floor(Math.random() * 30); for (var i = 0; i < n; i++) h.N(t + i * rnd(0.01, 0.04), 'white', rnd(0.005, 0.02), 'bandpass', rnd(2000, 6000), 2, rnd(0.05, 0.2), rnd(-0.4, 0.4)); }); });
  S('scratch', '輕刮', 'asmr', 1, function (h) { h.E(1500, 4000, function (t) { scratch(h, t, 2000, 3000, rnd(0.5, 1), 0.1); }); });
  S('pageflip', '翻頁 ASMR', 'asmr', 1, function (h) { h.E(3000, 8000, function (t) { paperTurn(h, t, 0.45); }); });
  S('hairbrush', '梳頭髮', 'asmr', 1, function (h) { h.E(1200, 1200, function (t) { h.N(t, 'pink', 0.6, 'bandpass', 4000, 1.2, 0.12, -0.3, 6000); }); });
  S('ice', '冰塊杯', 'asmr', 1, function (h) { h.E(1500, 5000, function (t) { var n = 1 + Math.floor(Math.random() * 3); for (var i = 0; i < n; i++) h.C(t + i * 0.08, rnd(2500, 4000), 0.04, rnd(-0.5, 0.5), CLINK); }); h.E(5000, 15000, function (t) { h.N(t, 'white', 0.08, 'bandpass', 3000, 2, 0.1, 0); }); });
  S('pour', '倒水', 'asmr', 1, function (h) { h.E(8000, 16000, function (t) { var d = rnd(2, 4); h.N(t, 'pink', d, 'bandpass', 700, 1.5, 0.3, 0, 1800); for (var i = 0; i < 14; i++) h.T(t + i * d / 14, rnd(400, 900) * (1 + i / 14), 0.04, 0.02, 'sine', 0, 0, 1.6); }); });
  S('foam', '泡沫', 'asmr', 1.2, function (h) { h.E(20, 90, function (t) { h.N(t, 'white', 0.003, 'highpass', 4000, 1, rnd(0.02, 0.1), rnd(-0.6, 0.6)); }); });
  S('mech', '機械鍵盤', 'asmr', 0.9, function (h) { h.E(500, 2500, function (t) { keyRun(h, t, 1.2, true); }); });
  S('sand', '沙沙', 'asmr', 1, function (h) { h.E(1500, 3000, function (t) { h.N(t, 'pink', rnd(0.8, 1.4), 'bandpass', 6000, 0.8, 0.1, rnd(-0.6, 0.6)); }); });
  S('knit', '織毛線', 'asmr', 1, function (h) { h.E(600, 1000, function (t) { h.T(t, 3000, 0.012, 0.02, 'sine', 0, -0.2); h.T(t + 0.06, 3200, 0.012, 0.015, 'sine', 0, 0.2); }); });
  S('spoon', '攪拌咖啡', 'asmr', 1, function (h) { h.E(8000, 16000, function (t) { for (var i = 0; i < 10; i++) h.C(t + i * 0.3, rnd(3000, 3500), 0.025, Math.sin(i) * 0.4, CLINK); }); });
  S('chop', '切菜', 'asmr', 1, function (h) { h.E(5000, 12000, function (t) { var n = 8 + Math.floor(Math.random() * 10); for (var i = 0; i < n; i++) { h.T(t + i * 0.25, 160, 0.05, 0.15, 'sine', 90); h.N(t + i * 0.25, 'white', 0.02, 'bandpass', 2500, 2, 0.1, 0); } }); });
  S('wrap', '拆禮物', 'asmr', 1, function (h) { h.E(4000, 10000, function (t) { paperTurn(h, t, 0.25); h.N(t + 0.8, 'pink', 0.6, 'bandpass', 2000, 2, 0.08, 0.3, 4000); }); });
  S('bubblewrap', '氣泡紙', 'asmr', 1, function (h) { h.E(300, 1500, function (t) { h.N(t, 'white', 0.01, 'bandpass', rnd(1500, 3000), 3, 0.3, rnd(-0.5, 0.5)); h.T(t, rnd(200, 350), 0.03, 0.06, 'sine', 100); }); });
  S('towel', '毛巾摺疊', 'asmr', 1.1, function (h) { h.E(2000, 6000, function (t) { h.N(t, 'pink', rnd(0.4, 0.9), 'lowpass', 1500, 0.7, 0.25, rnd(-0.5, 0.5)); }); });
  S('matches', '劃火柴', 'asmr', 1, function (h) { h.E(15000, 35000, function (t) { h.N(t, 'white', 0.25, 'bandpass', 2500, 1, 0.3, 0.2, 5000); h.N(t + 0.25, 'brown', 1.2, 'lowpass', 600, 0.7, 0.3, 0.2); }); h.B('brown', 'lowpass', 300, null, 0.08); });
  S('bookspine', '書背輕撫', 'asmr', 1.1, function (h) { h.E(2000, 5000, function (t) { h.N(t, 'pink', rnd(0.6, 1.2), 'bandpass', 900, 1, 0.12, rnd(-0.4, 0.4)); }); });
  S('ink', '沾墨水', 'asmr', 1, function (h) { h.E(6000, 14000, function (t) { h.P(t, 1100, 0.06, 0.2); h.P(t + 0.2, 1300, 0.04, 0.2); scratch(h, t + 0.8, 1800, 2400, 1.2, 0.08); }); });
  // ---- 白噪音 ----
  S('whitenoise', '白噪音', 'noise', 0.7, function (h) { h.B('white', 'lowpass', 16000, null, 0.25); });
  S('pinknoise', '粉紅噪音', 'noise', 0.8, function (h) { h.B('pink', 'lowpass', 16000, null, 0.5); });
  S('brownnoise', '棕噪音', 'noise', 0.9, function (h) { h.B('brown', 'lowpass', 600, null, 0.6); });
  S('bluenoise', '藍噪音', 'noise', 0.7, function (h) { h.B('white', 'highpass', 3000, null, 0.15); });
  S('greennoise', '綠噪音', 'noise', 0.9, function (h) { h.B('pink', 'bandpass', 500, 0.5, 0.6); });
  S('greynoise', '灰噪音', 'noise', 0.8, function (h) { h.B('pink', 'lowpass', 12000, null, 0.4); h.B('brown', 'lowpass', 200, null, 0.3); h.B('white', 'highpass', 6000, null, 0.05); });
  S('deepnoise', '深度棕噪', 'noise', 1, function (h) { h.B('brown', 'lowpass', 250, null, 0.7); });
  S('cabin', '機艙', 'noise', 0.9, function (h) { h.B('brown', 'lowpass', 400, null, 0.5); h.B('pink', 'lowpass', 1200, null, 0.3); });
  S('alpha', '專注頻率（雙耳）', 'noise', 1, function (h) { var a = h.O(200, 0.05, 'sine'), b = h.O(210, 0.05, 'sine'); h.panFix(a.out, -1); h.panFix(b.out, 1); h.B('pink', 'lowpass', 800, null, 0.12); });
  S('heartbeat', '心跳', 'noise', 1, function (h) { h.E(1000, 1000, function (t) { h.T(t, 60, 0.12, 0.3, 'sine', 40); h.T(t + 0.28, 55, 0.1, 0.22, 'sine', 38); }); });
  // ---- 幻想世界 ----
  S('crystal', '水晶共鳴', 'fantasy', 1, function (h) { h.B('white', 'highpass', 8000, null, 0.02); h.E(3000, 8000, function (t) { var f = pick(PENT); [[1, 1], [1.0035, 0.8], [2.01, 0.3]].forEach(function (x) { h.T(t, f * x[0], 3, 0.03 * x[1], 'sine', 0, rnd(-0.5, 0.5), 0, 0.09); }); }); });
  S('magiclib', '魔法圖書館', 'fantasy', 1, function (h) { h.O(220, 0.012, 'sine'); h.O(330.5, 0.008, 'sine'); h.E(12000, 30000, function (t) { paperTurn(h, t, 0.18); }); h.E(4000, 10000, function (t) { h.C(t, pick(PENT) * 2, 0.025, rnd(-0.7, 0.7), BELL); }); });
  S('cauldron', '魔女坩堝', 'fantasy', 1, function (h) { bubbles(h, 120, 400, 100, 300, 0.12); h.B('brown', 'lowpass', 300, null, 0.3); h.E(8000, 20000, function (t) { for (var i = 0; i < 4; i++) h.C(t + i * 0.08, pick(PENT) * 2, 0.02, rnd(-0.6, 0.6), GLASS); }); });
  S('fairy', '精靈森林', 'fantasy', 1, function (h) { windBed(h, 300, 700, 0.15); h.E(1500, 5000, function (t) { h.C(t, pick(PENT) * 2, 0.03, rnd(-0.8, 0.8), BELL); }); chirps(h, 6000, 15000, 2600, 4000, 0.04); });
  S('stars', '星空低語', 'fantasy', 1, function (h) { h.B('white', 'highpass', 9000, null, 0.015); h.O(110, 0.03, 'sine'); h.O(110.6, 0.03, 'sine'); h.E(5000, 12000, function (t) { h.C(t, pick(PENT) * 2, 0.02, rnd(-0.8, 0.8), GLASS); }); });
  S('dragonbreath', '龍的呼吸', 'fantasy', 0.9, function (h) { var b = h.B('brown', 'lowpass', 300, null, 0.4); h.L(0.12, 0.35, b.g.gain); crackle(h, 200, 900, 0.3); });
  S('clocktower', '時計塔', 'fantasy', 0.9, function (h) { tick(h, 1, 1600, 1300, 1); h.O(70, 0.02, 'triangle'); h.E(60000, 120000, function (t) { [196, 247, 294, 392].forEach(function (f, i) { h.C(t + i * 1.2, f, 0.06, 0, BELL); }); }); });
  S('snowglobe', '雪景球', 'fantasy', 1, function (h) { windBed(h, 400, 700, 0.08); melody(h, 900, 1800, PENT, function (t, f, g) { h.C(t, f * 2, g, rnd(-0.3, 0.3), [[1, 1, 1.3], [3.01, 0.16, 0.5]]); }, 0.025); });
  S('musicbox', '八音盒', 'fantasy', 1, function (h) { melody(h, 400, 800, PENT, function (t, f, g) { h.C(t, f * 2, g, rnd(-0.3, 0.3), [[1, 1, 1.3], [3.01, 0.16, 0.5], [5.4, 0.06, 0.2]]); }, 0.035); });
  S('sleigh', '聖誕雪橇', 'fantasy', 0.9, function (h) { h.E(250, 250, function (t) { for (var i = 0; i < 3; i++) h.C(t + i * 0.02, rnd(2600, 3600), 0.015, rnd(-0.3, 0.3), [[1, 1, 0.25], [2.4, 0.5, 0.15]]); }); steps(h, 4000, 9000, 600, 0.1); });
  S('ruins', '深海遺跡', 'fantasy', 1, function (h) { h.B('brown', 'lowpass', 220, null, 0.5); h.O(55, 0.03, 'sine'); h.O(82.5, 0.015, 'sine'); h.E(15000, 30000, function (t) { var f = rnd(200, 350); h.T(t, f, 3, 0.04, 'sine', f * 1.4, rnd(-0.6, 0.6)); }); });
  S('spaceship', '太空艙', 'fantasy', 1, function (h) { h.B('brown', 'lowpass', 160, null, 0.4); h.O(90, 0.02, 'sine'); h.E(8000, 20000, function (t) { h.T(t, 1320, 0.12, 0.02, 'sine'); h.T(t + 0.18, 1760, 0.12, 0.02, 'sine'); }); });
  S('potion', '藥水瓶', 'fantasy', 1, function (h) { bubbles(h, 300, 1200, 400, 900, 0.06); h.E(6000, 15000, function (t) { h.C(t, rnd(2000, 3200), 0.05, rnd(-0.5, 0.5), CLINK); }); });
  S('windchime', '風鈴', 'fantasy', 1, function (h) { windBed(h, 300, 800, 0.12); h.E(800, 4000, function (t) { var n = 1 + Math.floor(Math.random() * 3); for (var i = 0; i < n; i++) h.C(t + i * rnd(0.1, 0.3), pick(PENT) * 2, 0.03, rnd(-0.6, 0.6), BELL); }); });
  S('temple', '神社', 'fantasy', 1, function (h) { windBed(h, 250, 600, 0.2); h.E(40000, 80000, function (t) { h.C(t, 150, 0.12, 0, [[1, 1, 6], [2.03, 0.5, 4], [3.1, 0.25, 2.5], [4.2, 0.12, 1.5]]); }); h.E(20000, 50000, function (t) { for (var i = 0; i < 6; i++) h.C(t + i * 0.06, rnd(3000, 4000), 0.015, 0.4, [[1, 1, 0.3], [2.4, 0.5, 0.2]]); }); });
  S('aurora', '極光', 'fantasy', 1, function (h) { var a = h.O(220, 0.02, 'sine'), b = h.O(277.2, 0.015, 'sine'), c = h.O(330, 0.012, 'sine'); h.L(0.05, 0.015, a.g.gain); h.L(0.07, 0.012, b.g.gain); h.L(0.09, 0.01, c.g.gain); h.B('white', 'highpass', 9000, null, 0.012); });
  S('castle', '古堡夜雨', 'fantasy', 0.85, function (h) { rainBed(h, 0.6, 400, 5000); h.B('brown', 'lowpass', 350, null, 0.3); crackle(h, 80, 400, 0.3); thunderEv(h, 15000, 35000, 0.8); });
  S('teaparty', '白兔茶會', 'fantasy', 1, function (h) { murmur(h, 0.12); h.E(4000, 10000, function (t) { h.C(t, rnd(2200, 2800), 0.05, rnd(-0.6, 0.6), CLINK); }); melody(h, 1200, 2400, PENT, function (t, f, g) { h.C(t, f * 2, g, 0.3, [[1, 1, 1.3], [3.01, 0.16, 0.5]]); }, 0.015); });
  S('dreamharp', '夢境豎琴', 'fantasy', 1, function (h) { h.E(4000, 9000, function (t) { var base = pick([261.63, 293.66, 329.63, 392]), sc = [1, 1.25, 1.5, 2, 2.5]; sc.forEach(function (m, i) { h.K(t + i * 0.12, base * m, 0.18, (i - 2) * 0.2); }); }); });
  S('lantern', '天燈祭', 'fantasy', 1, function (h) { windBed(h, 300, 700, 0.15); murmur(h, 0.08); h.E(3000, 8000, function (t) { h.C(t, pick(PENT), 0.025, rnd(-0.6, 0.6), BELL); }); });

  // ===================== 每一軌 =====================
  function vol2g(v) { return Math.pow(Math.max(0, Math.min(100, v)) / 100, 1.6); }
  var DIST = { n: [18000, 1, 0.12], m: [6000, 0.82, 0.28], f: [2200, 0.62, 0.5] };
  function setPos(p, x, y, z) { if (p.positionX) { p.positionX.setTargetAtTime(x, ctx.currentTime, 0.08); p.positionY.setTargetAtTime(y, ctx.currentTime, 0.08); p.positionZ.setTargetAtTime(z, ctx.currentTime, 0.08); } else if (p.setPosition) p.setPosition(x, y, z); }
  function place(tr) {
    var p = tr.pn; if (!p) return;
    if (p.pan) { p.pan.setTargetAtTime(tr.o.pan || 0, ctx.currentTime, 0.1); return; }   // 沒有 PannerNode 的舊瀏覽器
    p.panningModel = d3 ? 'HRTF' : 'equalpower';
    if (d3) { var x = (tr.o.x || 0) * 2.2, z = (tr.o.y || 0) * 2.2; if (Math.abs(x) + Math.abs(z) < 0.05) z = -0.6; setPos(p, x, 0, z); }
    else { var a = (tr.o.pan || 0) * Math.PI / 2; setPos(p, Math.sin(a), 0, -Math.cos(a)); }
  }
  function applyOpt(tr) {
    var o = tr.o, D = DIST[o.d] || DIST.n, now = ctx.currentTime;
    tr.lpf.frequency.setTargetAtTime(D[0], now, 0.2); tr.dg.gain.setTargetAtTime(D[1] * (balOn ? tr.cal : 1), now, 0.2); tr.send.gain.setTargetAtTime(D[2], now, 0.2);
    tr.sp = Math.max(0.75, Math.min(1.25, +o.sp || 1)); (tr.loops || []).forEach(function (s) { try { s.playbackRate.setTargetAtTime(tr.sp, now, 0.2); } catch (e) { /* 略過 */ } });
    place(tr);
    if (tr.gateT) { clearTimeout(tr.gateT); tr.gateT = 0; }
    tr.gate.gain.setTargetAtTime(1, now, 0.6);
    if (o.lp === 'r') { var on = true, go = function () { if (!tr.live) return; on = !on; tr.gate.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 1.4); tr.gateT = setTimeout(go, on ? rnd(8000, 30000) : rnd(3000, 12000)); }; tr.gateT = setTimeout(go, rnd(8000, 20000)); }
  }
  function make(id) {
    var user = id.indexOf('u:') === 0, info = user ? null : find(id);
    if (!user && !R[id]) return null;
    if (user && !USER[id]) return null;
    var tr = { id: id, live: true, timers: [], osc: [], bus: gain(1), gate: gain(1), lpf: filt('lowpass', 18000, 0.5), dg: gain(1), g: gain(0), send: gain(0.12), pn: null, v: 0, kill: 0, sp: 1, cal: info ? info[3] || 1 : 1, o: {} };
    tr.pn = ctx.createPanner ? ctx.createPanner() : ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (tr.pn && tr.pn.distanceModel) { tr.pn.distanceModel = 'inverse'; tr.pn.refDistance = 1; tr.pn.rolloffFactor = 0.6; }
    tr.bus.connect(tr.gate); tr.gate.connect(tr.lpf); tr.lpf.connect(tr.dg); tr.dg.connect(tr.g);
    if (tr.pn) { tr.g.connect(tr.pn); tr.pn.connect(out); } else tr.g.connect(out);
    tr.g.connect(tr.send); tr.send.connect(rvIn);
    var srcs = [], orig = ctx.createBufferSource.bind(ctx);
    ctx.createBufferSource = function () { var s = orig(); srcs.push(s); return s; };   // 記下這一軌開的循環音源，拆掉時一起停
    try { if (user) { var s = ctx.createBufferSource(); s.buffer = USER[id].buf; s.loop = true; s.connect(tr.bus); } else R[id](helpers(tr)); } catch (e) { console.warn('[TLSound]', id, e); } finally { ctx.createBufferSource = orig; }
    srcs.forEach(function (s) { if (s.loop) try { s.start(0, user ? 0 : Math.random() * 5); } catch (e) { /* 已經開始了 */ } });
    tr.loops = srcs.filter(function (s) { return s.loop; });
    return tr;
  }
  function helpers(tr) {
    var h = { tr: tr, bus: tr.bus };
    h.src = function (kind) { var s = ctx.createBufferSource(); s.buffer = NB[kind]; s.loop = true; return s; };
    h.lp = function (f) { var x = filt('lowpass', f); x.connect(tr.bus); return x; };
    h.B = function (kind, type, f, q, g) { var s = h.src(kind), x = filt(type, f, q), gg = gain(g); s.connect(x); x.connect(gg); gg.connect(tr.bus); return { f: x, g: gg }; };
    h.L = function (rate, depth, param, type) { var o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = rate; var g = gain(depth); o.connect(g); g.connect(param); o.start(); tr.osc.push(o); return o; };
    h.D = function (param, a, b, lo, hi, tc) { h.E(a, b, function (t) { param.setTargetAtTime(rnd(lo, hi), t, tc); }, true); };
    h.E = function (a, b, fn, raw) {
      var go = function () {
        if (!tr.live) return;
        try { fn(ctx.currentTime + 0.05); } catch (e) { if (API.debug) console.warn('[TLSound]', tr.id, e); }
        var m = raw ? 1 : (tr.o.fq === 'o' ? 3 : tr.o.fq === 'r' ? rnd(0.4, 3) : 1) / tr.sp;
        tr.timers.push(setTimeout(go, rnd(a, b) * m));
      };
      tr.timers.push(setTimeout(go, rnd(a * 0.3, b * 0.6)));
    };
    h.pan = function (node) { var p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { node.disconnect(); node.connect(p); p.connect(tr.bus); return p.pan; } return { setTargetAtTime: function () {} }; };
    h.panFix = function (node, v) { var p = h.pan(node); if (p.value != null) p.value = v; };
    h.N = function (at, kind, dur, type, f, q, peak, pan, f2) {
      var s = ctx.createBufferSource(); s.buffer = NB[kind]; var fl = filt(type, f, q), g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      s.connect(fl); fl.connect(g); if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(tr.bus); } else g.connect(tr.bus);
      if (f2) fl.frequency.exponentialRampToValueAtTime(f2, at + dur);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + Math.min(0.01, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      s.start(at, Math.random() * 5, dur + 0.05); return fl;
    };
    h.T = function (at, f, dur, peak, type, f2, pan, sweep, att) {
      var o = ctx.createOscillator(), g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; o.type = type || 'sine';
      o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur * 0.8); else if (sweep) o.frequency.exponentialRampToValueAtTime(f * sweep, at + Math.min(0.08, dur));
      o.connect(g); if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(tr.bus); } else g.connect(tr.bus);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + (att || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.start(at); o.stop(at + dur + 0.05); return o;
    };
    h.P = function (at, f, peak, pan) { var o = h.T(at, f, 0.12, peak, 'sine', 0, pan); o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 2.3, at + 0.045); return o; };
    h.C = function (at, f, peak, pan, P) { (P || BELL).forEach(function (x) { if (f * x[0] < ctx.sampleRate * 0.42) h.T(at, f * x[0], x[2], peak * x[1], 'sine', 0, pan, 0, 0.004); }); };
    h.K = function (at, f, peak, pan) { var s = ctx.createBufferSource(), g = gain(peak), lp = filt('lowpass', 4200, 0.5), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; s.buffer = ksBuf(f); s.connect(lp); lp.connect(g); if (p) { p.pan.value = pan || 0; g.connect(p); p.connect(tr.bus); } else g.connect(tr.bus); g.gain.setTargetAtTime(0.0001, at + 1.4, 0.3); s.start(at); };
    h.O = function (f, g, type) { var o = ctx.createOscillator(), gg = gain(g); o.type = type || 'sine'; o.frequency.value = f; o.connect(gg); gg.connect(tr.bus); o.start(); tr.osc.push(o); return { o: o, g: gg, out: gg }; };
    return h;
  }
  function find(id) { for (var i = 0; i < LIB.length; i++) if (LIB[i][0] === id) return LIB[i]; return null; }
  function teardown(tr) {
    tr.live = false; tr.timers.forEach(clearTimeout); tr.timers = []; clearTimeout(tr.gateT); clearTimeout(tr.once);
    (tr.loops || []).concat(tr.osc).forEach(function (s) { try { s.stop(); } catch (e) { /* 已經停了 */ } });
    try { tr.g.disconnect(); tr.send.disconnect(); } catch (e) { /* 已經拆了 */ }
    delete T[tr.id];
  }
  // 音量：v＝0～100；o＝這一軌的設定 {pan, d, sp, fq, fd, lp, x, y}
  function set(id, v, o) {
    if (!R[id] && !USER[id]) return;
    v = Math.max(0, Math.min(100, +v || 0));
    if (!v && !T[id]) return;
    if (!ready()) return;
    var tr = T[id], fresh = !tr;
    if (!tr) { tr = make(id); if (!tr) return; T[id] = tr; }
    if (o) { tr.o = Object.assign({}, o); applyOpt(tr); } else if (fresh) applyOpt(tr);
    var fd = Math.max(1, Math.min(60, +tr.o.fd || 2));
    tr.v = v; clearTimeout(tr.kill);
    tr.g.gain.cancelScheduledValues(ctx.currentTime);
    tr.g.gain.setTargetAtTime(vol2g(v), ctx.currentTime, v ? fd / 3 : fd / 4);
    if (!v) tr.kill = setTimeout(function () { if (T[id] === tr && !tr.v) teardown(tr); }, fd * 1000 + 1500);
    // 單次：播 45 秒（跟著速度）後淡出
    clearTimeout(tr.once);
    if (v && tr.o.lp === 's') tr.once = setTimeout(function () { if (T[id] !== tr) return; set(id, 0); if (API.onend) try { API.onend(id); } catch (e) { /* 略過 */ } }, 45000 / tr.sp);
  }
  function opt(id, o) { var tr = T[id]; if (!tr || !ctx) return; tr.o = Object.assign({}, tr.o, o); applyOpt(tr); }
  function pan(id, p) { opt(id, { pan: Math.max(-1, Math.min(1, +p || 0)) }); }
  function master(v) { masterV = vol2g(v); if (out) out.gain.setTargetAtTime(masterV, ctx.currentTime, 0.2); }
  function reverb(name, wet) {
    if (name && RV[name]) { var ch = name !== rvName; rvName = name; if (ctx && ch) rvCv.buffer = irFor(name); }
    if (wet != null) { wetV = Math.max(0, Math.min(1, wet / 100)) * 1.2; if (rvOut) rvOut.gain.setTargetAtTime(wetV, ctx.currentTime, 0.3); }
  }
  function space(on) { d3 = !!on; Object.keys(T).forEach(function (k) { place(T[k]); }); }
  function balance(on) { balOn = !!on; Object.keys(T).forEach(function (k) { applyOpt(T[k]); }); }
  function stopAll() { Object.keys(T).forEach(function (k) { set(k, 0); }); }
  function fadeAll(sec) { Object.keys(T).forEach(function (k) { var tr = T[k]; tr.o.fd = sec || tr.o.fd; set(k, 0); }); }
  function playing() { return Object.keys(T).filter(function (k) { return T[k].v > 0; }); }
  // 匯入自己的音檔：buf 是 ArrayBuffer
  function addUser(id, name, buf) {
    if (!ready()) return Promise.reject(new Error('這個瀏覽器不支援網頁音訊'));
    return new Promise(function (ok, bad) { ctx.decodeAudioData(buf.slice(0), function (b) { USER[id] = { n: name, buf: b }; ok(b.duration); }, function () { bad(new Error('這個格式解不開，換 MP3、WAV、OGG 或 M4A 試試')); }); });
  }

  // ===================== 介面音效 cue() =====================
  var fx = null, KS = {};
  function fxBus() {
    if (fx) return fx;
    var dry = gain(0.62), wet = gain(0.26), cv = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = ir.getChannelData(ch); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2) * (i < 200 ? i / 200 : 1); }
    cv.buffer = ir; dry.connect(comp); wet.connect(cv); cv.connect(comp);
    fx = { connect: function (node) { node.connect(dry); node.connect(wet); } };
    return fx;
  }
  function voice(at, pan) { var g = gain(0), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.value = pan || 0; g.connect(p); fxBus().connect(p); } else fxBus().connect(g); return g; }
  function env(g, at, a, peak, dec) { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(0.0001, at + a + dec); }
  function osc(type, f, at, end, g) { var o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at); o.connect(g); o.start(at); o.stop(end); return o; }
  function partials(at, f, P, peak, pan) { P.forEach(function (x) { if (f * x[0] > ctx.sampleRate * 0.42) return; var g = voice(at, pan); env(g, at, 0.004, peak * x[1], x[2]); osc('sine', f * x[0], at, at + x[2] + 0.1, g); }); }
  function chimeBar(at, f, peak, pan) { partials(at, f, [[1, 1, 2.6], [2.76, 0.42, 1.4], [5.4, 0.2, 0.7], [8.93, 0.08, 0.35]], peak, pan); }
  function piano(at, f, peak, pan, dur) {
    dur = dur || 2.2; var g = voice(at, pan), lp = filt('lowpass', f * 6, 0.7); lp.connect(g);
    lp.frequency.setValueAtTime(f * 7, at); lp.frequency.exponentialRampToValueAtTime(f * 1.6, at + dur * 0.7);
    env(g, at, 0.006, peak, dur);
    osc('triangle', f, at, at + dur + 0.1, lp); osc('triangle', f * 1.003, at, at + dur + 0.1, lp); osc('sine', f * 2, at, at + dur * 0.5, lp);
    var h = voice(at, pan); env(h, at, 0.002, peak * 0.18, 0.04); var s = ctx.createBufferSource(); s.buffer = NB.white; var bp = filt('bandpass', f * 4, 1.2); s.connect(bp); bp.connect(h); s.start(at, Math.random() * 4, 0.06);
  }
  function drop(at, f, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 2.3, at + 0.045); o.connect(g); env(g, at, 0.003, peak, 0.12); o.start(at); o.stop(at + 0.2); }
  function bubble(at, f, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 1.7, at + 0.07); o.connect(g); env(g, at, 0.006, peak, 0.09); o.start(at); o.stop(at + 0.15); }
  function noiseHit(at, type, f, q, peak, dec, pan, f2) { var g = voice(at, pan), s = ctx.createBufferSource(), x = filt(type, f, q); s.buffer = NB.white; if (f2) x.frequency.exponentialRampToValueAtTime(f2, at + dec); s.connect(x); x.connect(g); env(g, at, 0.003, peak, dec); s.start(at, Math.random() * 4, dec + 0.05); }
  function xylo(at, f, peak, pan) { partials(at, f, [[1, 1, 0.42], [3.93, 0.3, 0.08], [10.7, 0.08, 0.03]], peak, pan); noiseHit(at, 'bandpass', 3000, 1, peak * 0.2, 0.02, pan); }
  function handbell(at, f, peak, pan) { partials(at, f, [[1, 1, 1.6], [2.32, 0.5, 1.0], [4.25, 0.25, 0.5], [6.1, 0.1, 0.25]], peak, pan); }
  function musicbox(at, f, peak, pan) { partials(at, f, [[1, 1, 1.3], [3.01, 0.16, 0.5], [5.4, 0.06, 0.2]], peak, pan); noiseHit(at, 'highpass', 5000, 0.7, peak * 0.12, 0.012, pan); }
  function ksBuf(f) {
    var k = Math.round(f); if (KS[k]) return KS[k];
    var sr = ctx.sampleRate, n = Math.floor(sr * 2.2), N = Math.max(2, Math.round(sr / f)), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < N; i++) { last = last * 0.55 + (Math.random() * 2 - 1) * 0.45; d[i] = last; }
    for (var j = N; j < n; j++) d[j] = 0.497 * (d[j - N] + d[j - N - 1 < 0 ? 0 : j - N - 1]);
    return (KS[k] = b);
  }
  function harp(at, f, peak, pan) { var g = voice(at, pan), s = ctx.createBufferSource(), lp = filt('lowpass', 4200, 0.5); s.buffer = ksBuf(f); s.connect(lp); lp.connect(g); g.gain.setValueAtTime(peak, at); g.gain.setTargetAtTime(0.0001, at + 1.4, 0.3); s.start(at); }
  function koto(at, f, peak, pan) { var g = voice(at, pan), s = ctx.createBufferSource(), lp = filt('lowpass', 2600, 0.8); s.buffer = ksBuf(f); s.connect(lp); lp.connect(g); g.gain.setValueAtTime(peak, at); g.gain.setTargetAtTime(0.0001, at + 0.9, 0.25); s.start(at); }
  function clink(at, peak, pan, f) { partials(at, f || 2380, [[1, 1, 0.34], [1.63, 0.6, 0.22], [2.57, 0.3, 0.12], [3.9, 0.12, 0.06]], peak, pan); }
  function bird(at, peak, pan) {
    var g = voice(at, pan), o = ctx.createOscillator(), b = rnd(2900, 3600); o.type = 'sine'; o.connect(g); o.frequency.setValueAtTime(b, at);
    g.gain.setValueAtTime(0.0001, at);
    for (var i = 0; i < 3; i++) { var t = at + i * 0.11; o.frequency.setValueAtTime(b, t); o.frequency.exponentialRampToValueAtTime(b * 1.45, t + 0.035); o.frequency.exponentialRampToValueAtTime(b * 1.05, t + 0.07); g.gain.linearRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(peak * 0.05, t + 0.08); }
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.42); o.start(at); o.stop(at + 0.45);
  }
  function thump(at, f, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.45, at + 0.12); o.connect(g); env(g, at, 0.003, peak, 0.16); o.start(at); o.stop(at + 0.22); }
  function paper(at, dur, peak, pan) {
    var g = voice(at, pan), s = ctx.createBufferSource(), bp = filt('bandpass', 1800, 0.9), am = gain(0); s.buffer = NB.pink; s.connect(bp); bp.connect(am); am.connect(g);
    bp.frequency.setValueAtTime(1400, at); bp.frequency.exponentialRampToValueAtTime(4200, at + dur);
    am.gain.setValueAtTime(0, at); for (var i = 0; i < 6; i++) am.gain.linearRampToValueAtTime(rnd(0.3, 1), at + dur * (i + 1) / 7);
    env(g, at, dur * 0.25, peak, dur * 0.8); s.start(at, Math.random() * 4, dur + 0.1);
  }
  function crystal(at, f, peak, pan) { [[1, 1], [1.0035, 0.8], [2.01, 0.3], [2.99, 0.14]].forEach(function (x) { var g = voice(at, pan); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak * x[1], at + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, at + 3.2); osc('sine', f * x[0], at, at + 3.3, g); }); }
  function jelly(at, peak, pan) { var g = voice(at, pan), o = ctx.createOscillator(), v = ctx.createOscillator(), vg = gain(30); o.type = 'sine'; o.frequency.setValueAtTime(320, at); o.frequency.exponentialRampToValueAtTime(520, at + 0.09); v.frequency.value = 22; v.connect(vg); vg.connect(o.frequency); o.connect(g); env(g, at, 0.006, peak, 0.13); o.start(at); v.start(at); o.stop(at + 0.18); v.stop(at + 0.18); }
  function cream(at, peak, pan) { noiseHit(at, 'lowpass', 900, 0.6, peak * 0.7, 0.09, pan); var g = voice(at, pan); env(g, at, 0.01, peak * 0.5, 0.1); osc('sine', 240, at, at + 0.14, g); }
  function pluck(at, f, peak, pan) { var g = voice(at, pan), lp = filt('lowpass', f * 8, 1); lp.connect(g); lp.frequency.setValueAtTime(f * 8, at); lp.frequency.exponentialRampToValueAtTime(f * 1.2, at + 0.3); env(g, at, 0.004, peak, 0.45); osc('sine', f, at, at + 0.5, lp); osc('sine', f * 2.005, at, at + 0.3, lp); }
  function pad(at, fs, peak, dur) { fs.forEach(function (f, i) { var g = voice(at, (i - 1) * 0.3); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); osc('sine', f, at, at + dur + 0.1, g); osc('sine', f * 1.004, at, at + dur + 0.1, g); }); }
  function jingle(at, peak, pan) { for (var i = 0; i < 4; i++) partials(at + i * 0.018, rnd(2600, 3600), [[1, 1, 0.25], [2.4, 0.5, 0.15]], peak, pan); }
  function pick5() { return PENT[3 + Math.floor(Math.random() * 7)]; }
  // 共用的事件音
  var CUE = {
    resume: function (t) { xylo(t, 783.99, 0.3, -0.2); xylo(t + 0.1, 1046.5, 0.3, 0.2); handbell(t + 0.2, 1568, 0.07, 0); },
    brk: function (t) { clink(t, 0.3, -0.25); clink(t + 0.16, 0.2, -0.2); bird(t + 0.42, 0.09, 0.5); bird(t + 0.95, 0.07, 0.6); },
    task: function (t) { thump(t, 150, 0.8, 0); noiseHit(t, 'lowpass', 1200, 0.7, 0.35, 0.06, 0); paper(t + 0.12, 0.22, 0.5, 0.2); },
    level: function (t) { crystal(t, 1046.5, 0.08, -0.2); crystal(t + 0.05, 1567.98, 0.06, 0.2); [2093, 2349.3, 2637, 3136, 3520].forEach(function (f, i) { chimeBar(t + 0.3 + i * 0.09, f, 0.05, (i - 2) * 0.3); }); },
    unlock: function (t) { thump(t, 190, 0.3, 0); paper(t + 0.04, 0.3, 0.14, -0.2); noiseHit(t + 0.32, 'bandpass', 2000, 1.4, 0.12, 0.26, 0.3, 7000); [1318.51, 1567.98, 2093].forEach(function (f, i) { chimeBar(t + 0.42 + i * 0.07, f, 0.07, 0.2); }); },
    page: function (t) { paper(t, 0.18, 0.6, rnd(-0.3, 0.3)); },
    plant: function (t) { thump(t, 120, 0.6, 0); noiseHit(t, 'lowpass', 700, 0.6, 0.3, 0.1, 0); chimeBar(t + 0.12, 2093, 0.08, 0.3); },
    harvest: function (t) { [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) { harp(t + i * 0.06, f, 0.26, (i - 2) * 0.2); }); chimeBar(t + 0.36, 2637, 0.06, 0); },
    bloom: function (t) { [1567.98, 2093, 2637].forEach(function (f, i) { musicbox(t + i * 0.14, f, 0.1, 0.2); }); },
    love: function (t) { bubble(t, 700, 0.25, -0.1); bubble(t + 0.1, 900, 0.22, 0.1); musicbox(t + 0.2, 1567.98, 0.06, 0); },
    sup: function (t) { handbell(t, 1046.5, 0.08, 0); handbell(t + 0.25, 783.99, 0.07, 0); },
    stamp: function (t) { thump(t, 150, 0.8, 0); noiseHit(t, 'lowpass', 1200, 0.7, 0.35, 0.06, 0); }
  };
  // 12 種介面主題（＋雨夜書房）各自的四個音：點按、開始、暫停、完成
  var TH = {
    forest: { tap: function (t) { xylo(t, 1046.5, 0.22, 0); }, start: function (t) { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { xylo(t + i * 0.09, f, 0.26, (i - 1.5) * 0.2); }); bird(t + 0.5, 0.06, 0.5); }, pause: function (t) { drop(t, 820, 0.5, -0.2); }, done: function (t) { [783.99, 880, 1046.5, 1318.51, 1567.98].forEach(function (f, i) { xylo(t + i * 0.14, f, 0.28, (i - 2) * 0.2); }); bird(t + 0.9, 0.08, 0.5); bird(t + 1.4, 0.06, -0.5); } },
    berry: { tap: function (t) { jelly(t, 0.35, 0); }, start: function (t) { [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, i) { musicbox(t + i * 0.11, f, 0.14, (i - 1.5) * 0.2); }); }, pause: function (t) { cream(t, 0.45, 0); }, done: function (t) { [1046.5, 1318.51, 1567.98, 1318.51, 1760, 2093].forEach(function (f, i) { musicbox(t + i * 0.2, f, 0.16, rnd(-0.3, 0.3)); }); [261.63, 329.63, 392, 523.25].forEach(function (f, i) { harp(t + 0.05 + i * 0.09, f, 0.28, (i - 2) * 0.2); }); } },
    mint: { tap: function (t) { bubble(t, 880, 0.3, 0); }, start: function (t) { for (var i = 0; i < 4; i++) chimeBar(t + i * 0.1, pick5() * 2, 0.06, rnd(-0.6, 0.6)); for (var j = 0; j < 6; j++) bubble(t + 0.2 + j * 0.06, rnd(600, 1200), 0.12, rnd(-0.5, 0.5)); }, pause: function (t) { noiseHit(t, 'highpass', 4000, 0.7, 0.12, 0.35, 0); bubble(t + 0.1, 500, 0.2, 0); }, done: function (t) { crystal(t, 1318.51, 0.07, -0.2); crystal(t + 0.12, 1975.5, 0.05, 0.2); [1567.98, 2093, 2637].forEach(function (f, i) { chimeBar(t + 0.4 + i * 0.1, f, 0.06, (i - 1) * 0.3); }); } },
    goth: { tap: function (t) { handbell(t, 523.25, 0.08, 0); }, start: function (t) { [220, 261.63, 329.63, 440].forEach(function (f, i) { piano(t + i * 0.08, f, 0.12, (i - 1.5) * 0.2, 2.8); }); handbell(t + 0.4, 880, 0.06, 0); }, pause: function (t) { handbell(t, 392, 0.09, 0); }, done: function (t) { [440, 523.25, 659.25, 622.25, 659.25, 880].forEach(function (f, i) { handbell(t + i * 0.22, f, 0.08, rnd(-0.3, 0.3)); }); crystal(t + 1.4, 880, 0.05, 0); } },
    aqua: { tap: function (t) { drop(t, 1100, 0.4, 0); }, start: function (t) { for (var i = 0; i < 6; i++) bubble(t + i * 0.07, 400 + i * 120, 0.18, rnd(-0.5, 0.5)); crystal(t + 0.4, 1046.5, 0.06, 0); }, pause: function (t) { drop(t, 700, 0.45, 0); }, done: function (t) { [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, i) { crystal(t + i * 0.16, f, 0.05, (i - 1.5) * 0.3); }); for (var j = 0; j < 5; j++) bubble(t + 0.2 + j * 0.1, rnd(600, 1300), 0.12, rnd(-0.6, 0.6)); } },
    tea: { tap: function (t) { clink(t, 0.22, 0, 2600); }, start: function (t) { clink(t, 0.25, -0.2, 2400); clink(t + 0.14, 0.2, 0.2, 2800); [392, 523.25, 659.25].forEach(function (f, i) { piano(t + 0.3 + i * 0.09, f, 0.1, (i - 1) * 0.2); }); }, pause: function (t) { thump(t, 170, 0.35, 0); clink(t + 0.03, 0.12, 0, 2200); }, done: function (t) { clink(t, 0.25, -0.2); clink(t + 0.18, 0.22, 0.2, 2700); [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { harp(t + 0.4 + i * 0.1, f, 0.24, (i - 1.5) * 0.2); }); } },
    star: { tap: function (t) { chimeBar(t, 2093, 0.06, 0); }, start: function (t) { [1567.98, 2093, 2637, 3136].forEach(function (f, i) { chimeBar(t + i * 0.08, f, 0.06, (i - 1.5) * 0.3); }); }, pause: function (t) { crystal(t, 1046.5, 0.05, 0); }, done: function (t) { [2093, 2349.3, 2637, 3136, 3520, 4186].forEach(function (f, i) { chimeBar(t + i * 0.09, f, 0.05, (i - 2.5) * 0.25); }); crystal(t + 0.6, 1046.5, 0.07, 0); } },
    sakura: { tap: function (t) { koto(t, 587.33, 0.25, 0); }, start: function (t) { [293.66, 329.63, 392, 440, 587.33].forEach(function (f, i) { koto(t + i * 0.1, f, 0.28, (i - 2) * 0.2); }); }, pause: function (t) { koto(t, 293.66, 0.25, 0); }, done: function (t) { [587.33, 493.88, 440, 392, 440, 587.33, 659.25].forEach(function (f, i) { koto(t + i * 0.18, f, 0.28, rnd(-0.3, 0.3)); }); } },
    snow: { tap: function (t) { jingle(t, 0.02, 0); }, start: function (t) { jingle(t, 0.03, -0.3); jingle(t + 0.2, 0.03, 0.3); [523.25, 659.25, 783.99].forEach(function (f, i) { piano(t + 0.3 + i * 0.1, f, 0.1, (i - 1) * 0.2); }); }, pause: function (t) { noiseHit(t, 'lowpass', 600, 0.7, 0.25, 0.12, 0); }, done: function (t) { for (var i = 0; i < 4; i++) jingle(t + i * 0.25, 0.03, (i % 2 ? 1 : -1) * 0.3); [659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) { piano(t + 0.3 + i * 0.14, f, 0.1, 0); }); } },
    witch: { tap: function (t) { bubble(t, 420, 0.3, 0); }, start: function (t) { for (var i = 0; i < 5; i++) bubble(t + i * 0.08, rnd(200, 420), 0.2, rnd(-0.4, 0.4)); handbell(t + 0.45, 659.25, 0.07, 0); }, pause: function (t) { bubble(t, 260, 0.3, 0); }, done: function (t) { crystal(t, 659.25, 0.06, -0.2); [1318.51, 1567.98, 1975.5, 2637].forEach(function (f, i) { chimeBar(t + 0.2 + i * 0.1, f, 0.05, (i - 1.5) * 0.3); }); handbell(t + 0.8, 1318.51, 0.05, 0); } },
    neon: { tap: function (t) { pluck(t, 880, 0.16, 0); }, start: function (t) { pad(t, [261.63, 329.63, 392], 0.04, 1.6); [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { pluck(t + 0.2 + i * 0.09, f, 0.12, (i - 1.5) * 0.3); }); }, pause: function (t) { var g = voice(t, 0); env(g, t, 0.01, 0.12, 0.3); var o = osc('sine', 660, t, t + 0.35, g); o.frequency.exponentialRampToValueAtTime(330, t + 0.3); }, done: function (t) { [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, i) { pluck(t + i * 0.1, f, 0.13, (i - 2.5) * 0.25); }); pad(t + 0.6, [261.63, 392, 523.25], 0.035, 2); } },
    glass: { tap: function (t) { partials(t, 2637, [[1, 1, 0.25], [2.4, 0.4, 0.12]], 0.06, 0); }, start: function (t) { crystal(t, 1046.5, 0.06, -0.3); crystal(t + 0.1, 1318.51, 0.05, 0.3); crystal(t + 0.2, 1567.98, 0.04, 0); }, pause: function (t) { drop(t, 900, 0.35, 0); }, done: function (t) { [1046.5, 1318.51, 1567.98].forEach(function (f) { crystal(t, f, 0.05, 0); }); [1318.51, 1760, 2093].forEach(function (f) { crystal(t + 0.7, f, 0.04, 0); }); } },
    rainy: { tap: function (t) { drop(t, 1100, 0.4, 0); }, start: function (t) { [261.63, 392, 523.25, 587.33].forEach(function (f, i) { piano(t + i * 0.08, f, 0.12, (i - 1.5) * 0.2, 2.6); }); drop(t + 0.5, 900, 0.2, 0.3); }, pause: function (t) { drop(t, 820, 0.6, -0.2); bubble(t + 0.12, 520, 0.3, 0.2); }, done: function (t) { [523.25, 659.25, 783.99, 659.25, 880, 1046.5].forEach(function (f, i) { piano(t + i * 0.22, f, 0.11, rnd(-0.3, 0.3), 2.2); }); musicbox(t + 1.4, 2093, 0.08, 0); } }
  };
  var lastCue = {};
  // name：tap／start／pause／done（跟著主題）或共用的 resume、brk、task、level…；theme 不給就用森林來信
  function cue(name, theme) {
    if (!ready()) return;
    var set1 = TH[theme] || TH.forest, fn = set1[name] || CUE[name]; if (!fn) return;
    var now = ctx.currentTime; if (lastCue[name] && now - lastCue[name] < 0.06) return; lastCue[name] = now;
    try { fn(now + 0.02); } catch (e) { if (API.debug) console.warn('[TLSound] cue', name, e); }
  }
  function chime(kind) { cue(kind === 'break' ? 'brk' : 'done'); }
  var API = {
    CATS: CATS, LIB: LIB, TRACKS: LIB, THEMES: Object.keys(TH), find: find,
    ready: ready, set: set, opt: opt, pan: pan, master: master, reverb: reverb, space: space, balance: balance, stopAll: stopAll, fadeAll: fadeAll, playing: playing,
    level: function (id) { return T[id] ? T[id].v : 0; }, addUser: addUser, hasUser: function (id) { return !!USER[id]; }, dropUser: function (id) { if (T[id]) teardown(T[id]); delete USER[id]; },
    debug: false, cue: cue, chime: chime, tick: function () { cue('tap'); }, CUES: Object.keys(CUE).concat(['tap', 'start', 'pause', 'done']), onend: null,
    ok: function () { return !!(window.AudioContext || window.webkitAudioContext); }
  };
  window.TLSound = API;
})();
