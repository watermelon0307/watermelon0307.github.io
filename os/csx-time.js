/* WARMTH · 擴充組件包「時間與聲音」（os/csx-time.js）
   要先載入 os/csx-core.js（window.CSX）。這包登記 14 個桌面組件：

   時鐘（cat: 'time'）
     gearclock    機械齒輪時鐘：鏤空機芯、七顆互相咬合的齒輪、擺輪、藍鋼指針
     liquidclock  液態數字時鐘：水滴組成的數字，換分鐘時流動變形
     ledclock     LED 電子鐘：自己畫的七段顯示器，可選顏色、秒、星期
     pixelclock   像素時鐘：5×7 點陣字＋依時段變化的像素天空小場景
     petalclock   花瓣時鐘：12 片花瓣隨小時逐片綻放，偶爾飄落
     hourglass    沙漏：可設定分鐘數的計時器（狀態用時間戳存進設定，重新整理接得上）
     anniv        紀念日：第 N 天＋下一個里程碑
     festival     節日倒數：自動找下一個節日，可左右切換
     examcd       考試倒數：天數、進度條、每日一句、今日複習勾選
     evtimer      自訂事件計時器：最多 4 個倒數／正數事件，逐秒更新
   音樂（cat: 'media'）
     lyricwin     迷你歌詞窗：三行滾動歌詞（內建原創歌詞）
     dailymix     每日歌單：依日期洗牌的 6 首歌，點了用 Web Audio 合成 lo-fi 循環
     radio        廣播電台：復古收音機，5 個虛構電台，轉台有雜訊過場
     asmr         ASMR 音景：9 軌合成環境音混音台、3 組預設、定時關閉

   共同的規矩：
     - 樣式全部以 xt- 開頭，最後一次用 CSX.css('time', …) 注入。
     - ctx.mode 不是 'live'（編輯器、縮圖）時只畫靜態的一格：不開 requestAnimationFrame、不出聲。
     - pause(true)、destroy() 會停掉所有 rAF、計時器與音訊節點。
     - 聲音全部用 Web Audio 現場合成，不載入任何外部資源。 */
(function () {
  'use strict';
  var X = window.CSX;
  if (!X || X.__xtTime) return;
  X.__xtTime = 1;

  var h = X.h, s = X.s, p2 = X.p2, clamp = X.clamp, CSS = [];
  var WK = ['日', '一', '二', '三', '四', '五', '六'];
  var TAU = Math.PI * 2;
  var uidN = 0;
  function uid(p) { uidN++; return 'xt' + p + uidN; }
  function isLive(ctx) { return ctx.mode === 'live'; }
  function still(ctx) { return ctx.mode !== 'live' || X.reduced(); }
  function day0(d) { d = d ? new Date(d) : new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function dayDiff(a, b) { return Math.round((day0(b) - day0(a)) / 86400000); }
  function addDays(d, n) { d = day0(d); d.setDate(d.getDate() + n); return d; }
  function hm(d, h24) { var hr = d.getHours(); if (!h24) hr = hr % 12 || 12; return [hr, d.getMinutes()]; }
  function pick(arr, v, dflt) { for (var i = 0; i < arr.length; i++) if (arr[i][0] === v) return arr[i]; return dflt || arr[0]; }
  /** 實心圖示（24 格） */
  function sol(d, size) { return s('svg', { viewBox: '0 0 24 24', width: size || 16, height: size || 16, fill: 'currentColor', 'aria-hidden': 'true' }, s('path', { d: d })); }
  var I = {
    play: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2z',
    pause: 'M7 5h3.4v14H7zM13.6 5H17v14h-3.4z',
    next: 'M5 5.6v12.8a.7.7 0 0 0 1.1.6l8.4-6.4a.7.7 0 0 0 0-1.2L6.1 5a.7.7 0 0 0-1.1.6zM16.5 5H19v14h-2.5z',
    prev: 'M19 5.6v12.8a.7.7 0 0 1-1.1.6l-8.4-6.4a.7.7 0 0 1 0-1.2L17.9 5a.7.7 0 0 1 1.1.6zM5 5h2.5v14H5z',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    reset: 'M4 12a8 8 0 1 0 2.6-5.9M4 4.5v4h4',
    left: 'M14.5 6l-6 6 6 6',
    right: 'M9.5 6l6 6-6 6',
    x: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
    power: 'M12 3.5v8M6.6 6.8a7.5 7.5 0 1 0 10.8 0',
    clock: 'M12 7.5V12l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    up: 'M12 19V6M6.5 11.5L12 6l5.5 5.5',
    down: 'M12 5v13M6.5 12.5L12 18l5.5-5.5',
    note: 'M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    save: 'M6 4h10l3 3v13H5V5a1 1 0 0 1 1-1zM8 4v5h7V4M8 20v-6h8v6'
  };

  /** 逐幀迴圈：fps 省略＝每幀；start／stop 可重複呼叫 */
  function Loop(fn, fps) {
    var id = 0, on = false, last = 0, gap = fps ? 1000 / fps : 0;
    function f(t) {
      if (!on) return;
      id = requestAnimationFrame(f);
      if (gap && last && t - last < gap - 3) return;
      var dt = last ? Math.min(120, t - last) : 16;
      last = t;
      try { fn(t, dt); } catch (e) { on = false; cancelAnimationFrame(id); id = 0; }
    }
    return {
      start: function () { if (on) return; on = true; last = 0; id = requestAnimationFrame(f); },
      stop: function () { on = false; if (id) cancelAnimationFrame(id); id = 0; },
      on: function () { return on; }
    };
  }

  // =====================================================================
  //  聲音共用：雜訊緩衝、單音、雜訊短音、排程器
  // =====================================================================
  var AU = { ok: false, ac: null, bufs: null };
  /** 只在點擊處理裡呼叫：拿（並解鎖）共用的 AudioContext */
  function acGet() { var a = X.audio(); if (a) AU.ok = true; return a; }
  /** 不是點擊時用：之前解鎖過才給 */
  function acIf() { return AU.ok ? X.audio() : null; }
  function noiseBuf(a, kind) {
    if (AU.ac !== a) { AU.ac = a; AU.bufs = {}; }
    if (AU.bufs[kind]) return AU.bufs[kind];
    var n = Math.floor(a.sampleRate * 3), K = Math.floor(a.sampleRate * 0.05), raw = new Float32Array(n + K), i, w, last = 0;
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (i = 0; i < n + K; i++) {
      w = Math.random() * 2 - 1;
      if (kind === 'white') raw[i] = w * 0.5;
      else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; raw[i] = last * 3.2; }
      else {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    var buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (i = 0; i < n; i++) d[i] = i < K ? raw[i] * (i / K) + raw[n + i] * (1 - i / K) : raw[i];   // 接縫交叉淡化，循環時不會喀一聲
    AU.bufs[kind] = buf;
    return buf;
  }
  /** 一直循環的雜訊源（記得自己 stop） */
  function noiseSrc(a, kind) { var n = a.createBufferSource(); n.buffer = noiseBuf(a, kind); n.loop = true; n.start(0, Math.random() * 2.5); return n; }
  function kill(nodes) { (nodes || []).forEach(function (n) { try { if (n.stop) n.stop(); } catch (e) {} try { n.disconnect(); } catch (e) {} }); }
  /** 一個音：o = { type, vol, att, dec, sus, rel, cut, q, det, glide } */
  function vo(a, out, t, f, dur, o) {
    o = o || {};
    var osc = a.createOscillator(), g = a.createGain(), node = osc, v = o.vol || 0.1, at = o.att || 0.008, rl = o.rel || 0.09, hold;
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.det) osc.detune.setValueAtTime(o.det, t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + at);
    hold = t + at;
    if (o.dec) { g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v * (o.sus == null ? 0.35 : o.sus)), t + at + o.dec); hold = t + at + o.dec; }
    g.gain.setTargetAtTime(0.0001, Math.max(t + dur, hold), rl / 3);
    if (o.cut) { var fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.cut, t); fl.Q.value = o.q || 0.7; osc.connect(fl); node = fl; }
    node.connect(g); g.connect(out);
    osc.start(t); osc.stop(Math.max(t + dur, hold) + rl + 0.12);
    osc.onended = function () { try { g.disconnect(); } catch (e) {} };
  }
  /** 一小段雜訊：o = { kind, vol, att, ft（濾波型別）, f, q, f2 } */
  function puff(a, out, t, dur, o) {
    o = o || {};
    var src = a.createBufferSource(), g = a.createGain(), fl = a.createBiquadFilter(), v = o.vol || 0.1;
    src.buffer = noiseBuf(a, o.kind || 'white'); src.loop = true;
    fl.type = o.ft || 'bandpass'; fl.frequency.setValueAtTime(o.f || 2000, t); fl.Q.value = o.q || 1;
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + (o.att || 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(out);
    src.start(t, Math.random() * 2.5, dur + 0.05);
    src.onended = function () { try { g.disconnect(); } catch (e) {} };
  }
  /** 排程器：fn(t) 在時間 t 排一個事件，回傳「到下一個事件的秒數」；回傳值是停止函式 */
  function Sched(a, fn, first) {
    var next = a.currentTime + (first == null ? 0.06 : first), id;
    function run() {
      var now = a.currentTime, lim = now + 0.45, guard = 0;
      if (next < now - 0.3) next = now + 0.05;
      while (next < lim && guard++ < 64) next += Math.max(0.012, fn(next) || 0.012);
    }
    id = setInterval(run, 110);
    run();
    return function () { clearInterval(id); };
  }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  /** 提示音：兩聲輕輕的鈴 */
  function chime(a) {
    if (!a) return;
    var t = a.currentTime + 0.03, g = a.createGain();
    g.gain.value = 0.9; g.connect(a.destination);
    [[880, 0], [1318.5, 0.16], [1760, 0.34]].forEach(function (n) {
      vo(a, g, t + n[1], n[0], 0.05, { type: 'sine', vol: 0.16, att: 0.004, dec: 1.1, sus: 0.001, rel: 0.3 });
      vo(a, g, t + n[1], n[0] * 2.01, 0.05, { type: 'sine', vol: 0.04, att: 0.004, dec: 0.5, sus: 0.001, rel: 0.2 });
    });
    setTimeout(function () { try { g.disconnect(); } catch (e) {} }, 2600);
  }
  /** 同一時間只讓一個「音樂」組件出聲（每日歌單、廣播）；ASMR 是背景音，不受影響 */
  var soloStop = null;
  function solo(stopFn) { if (soloStop && soloStop !== stopFn) { try { soloStop(); } catch (e) {} } soloStop = stopFn; }
  function soloDone(stopFn) { if (soloStop === stopFn) soloStop = null; }

  CSS.push(
    '.xt{position:absolute;inset:0;overflow:hidden;border-radius:inherit}',
    '.xt-still *,.xt-still *::before,.xt-still *::after{animation:none!important;transition:none!important}',
    '.xt-paused *,.xt-paused *::before,.xt-paused *::after{animation-play-state:paused!important}',
    '.xt svg{display:block}',
    '.xt button.csx-chip{padding:0 10px;font-size:.84em;font-weight:700}'
  );

  // =====================================================================
  //  1. gearclock 機械齒輪時鐘
  // =====================================================================
  var GEAR_M = 1.6;   // 模數：節圓半徑 = 模數 × 齒數 ÷ 2，同一個模數的齒輪才咬得起來
  /** 齒輪外形（含鏤空輻條），圓心在原點；填色要用 fill-rule: evenodd */
  function gearD(n, o) {
    o = o || {};
    var rp = GEAR_M * n / 2, ro = rp + GEAR_M * 0.95, rr = rp - GEAR_M * 1.1;
    var st = TAU / n, bw = 0.3 * st, tw = 0.17 * st, d = '', i, a;
    function P(r, an) { return (r * Math.cos(an)).toFixed(2) + ' ' + (r * Math.sin(an)).toFixed(2); }
    for (i = 0; i < n; i++) { a = i * st; d += (i ? 'L' : 'M') + P(rr, a - bw) + 'L' + P(ro, a - tw) + 'L' + P(ro, a + tw) + 'L' + P(rr, a + bw); }
    d += 'Z';
    var k = o.spokes || 0, ri = rr - Math.max(1.6, rr * 0.16), rh = Math.max(2.6, rr * 0.26), sw = Math.max(1.1, rr * 0.075);
    for (i = 0; i < k; i++) {
      var c = i * TAU / k + 0.4, half = Math.PI / k, gi = Math.asin(Math.min(0.9, sw / ri)), gh = Math.asin(Math.min(0.9, sw / rh));
      var a0 = c - half + gi, a1 = c + half - gi, b0 = c - half + gh, b1 = c + half - gh;
      if (b1 < b0) b0 = b1 = c;
      d += 'M' + P(ri, a0) + 'A' + ri.toFixed(2) + ' ' + ri.toFixed(2) + ' 0 0 1 ' + P(ri, a1) + 'L' + P(rh, b1) + 'A' + rh.toFixed(2) + ' ' + rh.toFixed(2) + ' 0 0 0 ' + P(rh, b0) + 'Z';
    }
    return { d: d, ro: ro, rr: rr, rp: rp, ri: ri };
  }
  /* 輪系：a 是秒輪（一分鐘一圈），其餘照齒數比被帶動；from＝跟誰咬合、ang＝在它的哪個方向（度） */
  var GEARS = (function () {
    var L = [
      { id: 'e', n: 28, from: 'b', ang: 225, spokes: 6, metal: 2 },
      { id: 'f', n: 24, from: 'a', ang: 200, spokes: 4, metal: 1 },
      { id: 'g', n: 20, from: 'a', ang: 80, spokes: 3, metal: 0 },
      { id: 'a', n: 40, x: -20, y: 22, spokes: 5, metal: 0 },
      { id: 'c', n: 30, from: 'b', ang: 20, spokes: 4, metal: 0 },
      { id: 'b', n: 16, from: 'a', ang: -50, spokes: 0, metal: 1 },
      { id: 'd', n: 12, from: 'c', ang: 95, spokes: 0, metal: 1 }
    ], by = {};
    L.forEach(function (g) { by[g.id] = g; });
    function solve(g) {
      if (g.done) return g;
      if (!g.from) { g.a = 0; g.b = 1; }
      else {
        var p = solve(by[g.from]), th = g.ang * Math.PI / 180, dist = GEAR_M * (p.n + g.n) / 2;
        g.x = p.x + dist * Math.cos(th); g.y = p.y + dist * Math.sin(th);
        // 咬合：對方的齒尖對著我的齒谷，轉速比 = −齒數比
        g.a = th + Math.PI - Math.PI / g.n - (p.a - th) * p.n / g.n;
        g.b = -p.b * p.n / g.n;
      }
      g.geo = gearD(g.n, { spokes: g.spokes });
      g.done = true;
      return g;
    }
    L.forEach(solve);
    return L;
  })();
  var METAL = {
    gold: { g: ['#FBEBB5', '#D9AE52', '#8B6521'], ring: ['#FFFBEC', '#F1E3B8', '#C9AA63'], bez: ['#FFF3C4', '#C9983A', '#7A5716'], ink: '#3A2A0E' },
    steel: { g: ['#F5F7FB', '#B4BCCB', '#5F6876'], ring: ['#FFFFFF', '#E8EBF1', '#B0B8C6'], bez: ['#FFFFFF', '#AEB6C4', '#5A6270'], ink: '#1B2233' },
    rose: { g: ['#FFE6D8', '#E3A688', '#935B45'], ring: ['#FFF7F1', '#F5DDD0', '#CFA08A'], bez: ['#FFE6D8', '#D1957A', '#814C39'], ink: '#3B1F17' }
  };
  var ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  function gearSvg(id, cfg, small) {
    var tone = METAL[cfg.tone] || METAL.gold, alt = cfg.tone === 'steel' ? METAL.gold : METAL.steel, o = [], i, a;
    function rad(n, c) { return '<radialGradient id="' + id + n + '"><stop offset="0" stop-color="' + c[1] + '"/><stop offset=".5" stop-color="' + c[0] + '"/><stop offset=".8" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></radialGradient>'; }
    o.push('<defs>', rad('m0', tone.g), rad('m1', alt.g), rad('m2', ['#9399A8', '#4F5462', '#22252E']),
      '<linearGradient id="' + id + 'bz" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + tone.bez[0] + '"/><stop offset=".3" stop-color="' + tone.bez[1] + '"/><stop offset=".5" stop-color="' + tone.bez[2] + '"/><stop offset=".72" stop-color="' + tone.bez[1] + '"/><stop offset="1" stop-color="' + tone.bez[0] + '"/></linearGradient>',
      '<linearGradient id="' + id + 'rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + tone.ring[0] + '"/><stop offset=".55" stop-color="' + tone.ring[1] + '"/><stop offset="1" stop-color="' + tone.ring[2] + '"/></linearGradient>',
      '<radialGradient id="' + id + 'pl"><stop offset="0" stop-color="#3A3F4D"/><stop offset=".7" stop-color="#22252E"/><stop offset="1" stop-color="#101217"/></radialGradient>',
      '<pattern id="' + id + 'pe" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="4.2" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width=".8"/><circle cx="0" cy="0" r="4.2" fill="none" stroke="#000" stroke-opacity=".18" stroke-width=".8"/><circle cx="9" cy="9" r="4.2" fill="none" stroke="#000" stroke-opacity=".18" stroke-width=".8"/></pattern>',
      '<linearGradient id="' + id + 'bl" gradientUnits="userSpaceOnUse" x1="-2.6" y1="0" x2="2.6" y2="0"><stop offset="0" stop-color="#0A1A52"/><stop offset=".35" stop-color="#2F5BD0"/><stop offset=".55" stop-color="#A9C3FF"/><stop offset=".75" stop-color="#1F45AE"/><stop offset="1" stop-color="#0A1A52"/></linearGradient>',
      '<linearGradient id="' + id + 'st" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3F5F9"/><stop offset=".45" stop-color="#A7AFBD"/><stop offset=".7" stop-color="#DDE1E8"/><stop offset="1" stop-color="#7F8898"/></linearGradient>',
      '<pattern id="' + id + 'gv" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><rect width="3" height="6" fill="#fff" fill-opacity=".22"/></pattern>',
      '<radialGradient id="' + id + 'rb" cx=".38" cy=".34"><stop offset="0" stop-color="#FFC2D3"/><stop offset=".4" stop-color="#E8296A"/><stop offset="1" stop-color="#6E0C30"/></radialGradient>',
      '<radialGradient id="' + id + 'sh"><stop offset=".8" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>',
      '<linearGradient id="' + id + 'gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>',
      '</defs>');
    // 影子、錶殼、底板
    o.push('<circle cx="0" cy="3.5" r="104" fill="url(#' + id + 'sh)"/>',
      '<circle r="100" fill="url(#' + id + 'bz)"/><circle r="100" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".7"/>',
      '<circle r="95.4" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".6"/>',
      '<circle r="76" fill="url(#' + id + 'pl)"/><circle r="76" fill="url(#' + id + 'pe)"/>');
    function jewel(x, y, r) { return '<circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + (r * 1.6).toFixed(2) + '" fill="' + METAL.gold.g[1] + '" stroke="#5A3F0E" stroke-width=".35"/><circle cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="' + r + '" fill="url(#' + id + 'rb)"/>'; }
    function screw(x, y, r, rot) { return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')"><circle r="' + r + '" fill="#2447B0" stroke="#0A1A52" stroke-width=".35"/><circle r="' + (r * 0.62) + '" cx="-.3" cy="-.3" fill="#7FA0F5" fill-opacity=".55"/><rect x="' + (-r * 0.82) + '" y="-.32" width="' + (r * 1.64) + '" height=".64" fill="#06103A"/></g>'; }
    // 齒輪
    GEARS.forEach(function (g) {
      var geo = g.geo, x = g.x.toFixed(2), y = g.y.toFixed(2);
      o.push('<circle cx="' + (g.x + 1.4).toFixed(2) + '" cy="' + (g.y + 2.2).toFixed(2) + '" r="' + geo.ro.toFixed(2) + '" fill="#000" fill-opacity=".3"/>',
        '<g transform="translate(' + x + ' ' + y + ')"><g class="xt-gr" data-g="' + g.id + '">',
        '<path d="' + geo.d + '" fill="url(#' + id + 'm' + g.metal + ')" fill-rule="evenodd" stroke="#000" stroke-opacity=".45" stroke-width=".35"/>',
        '<circle r="' + (geo.rr - 0.9).toFixed(2) + '" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width=".45"/>',
        g.spokes ? '<circle r="' + (geo.ri + 0.5).toFixed(2) + '" fill="none" stroke="#000" stroke-opacity=".22" stroke-width=".4"/>' : '',
        '</g></g>', jewel(g.x, g.y, g.n > 20 ? 1.7 : 1.3));
    });
    // 夾板（鋼、日內瓦紋）
    o.push('<path d="M40.5 33.8Q33 60 -11.7 69.3" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="12.5" stroke-linecap="round" transform="translate(1.2 2)"/>',
      '<path d="M40.5 33.8Q33 60 -11.7 69.3" fill="none" stroke="url(#' + id + 'st)" stroke-width="11" stroke-linecap="round"/>',
      '<path d="M40.5 33.8Q33 60 -11.7 69.3" fill="none" stroke="url(#' + id + 'gv)" stroke-width="11" stroke-linecap="round"/>',
      '<path d="M40.5 33.8Q33 60 -11.7 69.3" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".5" transform="translate(-.9 -1.2)"/>',
      jewel(40.5, 33.8, 1.4), jewel(-11.7, 69.3, 1.4), screw(27, 55, 2.1, 25), screw(8, 65.5, 2.1, -40));
    // 擺輪：游絲＋輪圈，底下的夾板從錶圈伸進來
    var sp = 'M0 0';
    for (i = 1; i <= 96; i++) { a = i / 96 * TAU * 4; sp += 'L' + ((1.2 + i * 0.105) * Math.cos(a)).toFixed(2) + ' ' + ((1.2 + i * 0.105) * Math.sin(a)).toFixed(2); }
    o.push('<circle cx="31.4" cy="-45.8" r="17" fill="#000" fill-opacity=".28"/>',
      '<g transform="translate(30 -48)"><path class="xt-gh" d="' + sp + '" fill="none" stroke="#9FB4E8" stroke-width=".45"/>',
      '<g class="xt-gb"><circle r="15.6" fill="none" stroke="url(#' + id + 'm0)" stroke-width="2.6"/><circle r="16.9" fill="none" stroke="#000" stroke-opacity=".4" stroke-width=".3"/><circle r="14.3" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".3"/>',
      '<path d="M-14.4 0H14.4M0 -14.4V-3M0 3V14.4" stroke="url(#' + id + 'm0)" stroke-width="2"/><path d="M-14.4 0H14.4" stroke="#fff" stroke-opacity=".3" stroke-width=".4"/>');
    for (i = 0; i < 8; i++) { a = i / 8 * TAU + 0.39; o.push('<circle cx="' + (15.6 * Math.cos(a)).toFixed(2) + '" cy="' + (15.6 * Math.sin(a)).toFixed(2) + '" r="1.25" fill="' + tone.g[0] + '" stroke="#000" stroke-opacity=".5" stroke-width=".3"/>'); }
    o.push('</g></g>',
      '<path d="M66 -56 61 -65Q44 -55 27.5 -52.5L26 -47.5 30 -43.5Q48 -44 66 -56Z" fill="#000" fill-opacity=".3" transform="translate(1 1.8)"/>',
      '<path d="M66 -56 61 -65Q44 -55 27.5 -52.5L26 -47.5 30 -43.5Q48 -44 66 -56Z" fill="url(#' + id + 'st)" stroke="#000" stroke-opacity=".35" stroke-width=".35"/>',
      '<path d="M66 -56 61 -65Q44 -55 27.5 -52.5L26 -47.5 30 -43.5Q48 -44 66 -56Z" fill="url(#' + id + 'gv)"/>',
      jewel(30, -48, 1.6), screw(57, -56.5, 2.1, 70));
    // 錶圈（刻度環）
    o.push('<path d="M0 -95A95 95 0 1 1 0 95A95 95 0 1 1 0 -95ZM0 -74A74 74 0 1 0 0 74A74 74 0 1 0 0 -74Z" fill="url(#' + id + 'rg)" fill-rule="evenodd"/>',
      '<circle r="74" fill="none" stroke="#000" stroke-opacity=".5" stroke-width=".9"/><circle r="75.2" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".5"/>',
      '<circle r="95" fill="none" stroke="#000" stroke-opacity=".28" stroke-width=".6"/>');
    var tk = '', tk5 = '';
    for (i = 0; i < 60; i++) {
      a = i / 60 * TAU; var c = Math.cos(a), sn = Math.sin(a);
      if (i % 5) tk += 'M' + (90.2 * c).toFixed(2) + ' ' + (90.2 * sn).toFixed(2) + 'L' + (93 * c).toFixed(2) + ' ' + (93 * sn).toFixed(2);
      else tk5 += 'M' + (89 * c).toFixed(2) + ' ' + (89 * sn).toFixed(2) + 'L' + (93.4 * c).toFixed(2) + ' ' + (93.4 * sn).toFixed(2);
    }
    o.push('<path d="' + tk + '" stroke="' + tone.ink + '" stroke-opacity=".7" stroke-width=".5"/><path d="' + tk5 + '" stroke="' + tone.ink + '" stroke-width="1.1"/>');
    for (i = 0; i < 12; i++) {
      if (small && i % 3) o.push('<rect x="-1" y="-86.5" width="2" height="8" rx=".6" fill="' + tone.ink + '" transform="rotate(' + i * 30 + ')"/>');
      else o.push('<text transform="rotate(' + i * 30 + ') translate(0 ' + (small ? -81.2 : -81.8) + ')" text-anchor="middle" dominant-baseline="central" font-family="Georgia,\'Times New Roman\',\'Songti TC\',serif" font-weight="700" font-size="' + (small ? 11.5 : 9.2) + '" fill="' + tone.ink + '">' + ROMAN[i] + '</text>');
    }
    // 指針（藍鋼）：影子一組、本體一組
    function hand(kind) {
      if (kind === 'h') return '<path d="M-1.9 10V-30.4h3.8V10Z"/><path fill-rule="evenodd" d="M0 -40.4a5 5 0 1 0 0 10a5 5 0 1 0 0 -10ZM0 -38.1a2.7 2.7 0 1 1 0 5.4a2.7 2.7 0 1 1 0 -5.4Z"/><path d="M-2.1 -40L0 -51 2.1 -40Z"/>';
      if (kind === 'm') return '<path d="M-1.45 12V-50.4h2.9V12Z"/><path fill-rule="evenodd" d="M0 -58.6a4.1 4.1 0 1 0 0 8.2a4.1 4.1 0 1 0 0 -8.2ZM0 -56.7a2.2 2.2 0 1 1 0 4.4a2.2 2.2 0 1 1 0 -4.4Z"/><path d="M-1.75 -58.2L0 -72 1.75 -58.2Z"/>';
      return '<path d="M-.42 12V-73h.84V12Z"/><path fill-rule="evenodd" d="M0 12a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0 -7.2ZM0 13.7a1.9 1.9 0 1 1 0 3.8a1.9 1.9 0 1 1 0 -3.8Z"/>';
    }
    ['h', 'm', 's'].forEach(function (k) {
      o.push('<g transform="translate(' + (k === 's' ? '1.6 2.6' : '1.1 1.8') + ')" fill="#000" fill-opacity=".32"><g class="xt-gd" data-h="' + k + '">' + hand(k) + '</g></g>',
        '<g class="xt-gd" data-h="' + k + '" fill="url(#' + id + 'bl)" stroke="#06103A" stroke-width=".25">' + hand(k) + '</g>');
    });
    o.push('<circle r="3.4" fill="url(#' + id + 'm0)" stroke="#000" stroke-opacity=".5" stroke-width=".35"/><circle r="1.3" fill="#2447B0"/>',
      '<path d="M-86 -37A94 94 0 0 1 37 -86A120 120 0 0 0 -86 -37Z" fill="url(#' + id + 'gl)"/>');
    return o.join('');
  }
  X.reg('gearclock', {
    name: '機械齒輪時鐘', cat: 'time', size: 'L', mat: 'none',
    desc: '鏤空機芯、七顆咬合的齒輪與擺輪，藍鋼指針掃秒',
    cfg: { tone: 'gold', sweep: true },
    fields: [['tone', 'choice', '金屬色', 'xt_metal'], ['sweep', 'bool', '秒針平滑掃動']],
    opts: { xt_metal: [['gold', '黃銅金'], ['steel', '精鋼銀'], ['rose', '玫瑰金']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-gear'), id = uid('g'), gr = [], hands = [], bal = null, hair = null, sig = '';
      var loop = Loop(function () { pose(Date.now(), true); }, 30);
      el.appendChild(root);
      function build() {
        var small = Math.min(ctx.w, ctx.h) < 230, k = ctx.cfg.tone + '|' + small;
        if (k === sig) return;
        sig = k;
        X.clear(root);
        var svg = s('svg', { viewBox: '-107 -106 214 214', width: '100%', height: '100%', html: gearSvg(id, ctx.cfg, small) });
        root.appendChild(svg);
        gr = Array.prototype.map.call(svg.querySelectorAll('.xt-gr'), function (n) { var g = GEARS.filter(function (q) { return q.id === n.getAttribute('data-g'); })[0]; return [n, g]; });
        hands = Array.prototype.slice.call(svg.querySelectorAll('.xt-gd'));
        bal = svg.querySelector('.xt-gb'); hair = svg.querySelector('.xt-gh');
      }
      function rot(n, deg) { n.setAttribute('transform', 'rotate(' + (((deg % 360) + 360) % 360).toFixed(2) + ')'); }
      function pose(now, smooth) {
        var d = new Date(now), sec = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + (smooth ? d.getMilliseconds() / 1000 : 0);
        var phi = TAU * sec / 60, i, k;
        for (i = 0; i < gr.length; i++) rot(gr[i][0], (gr[i][1].a + gr[i][1].b * phi) * 180 / Math.PI);
        if (bal) {
          var sw = smooth ? Math.sin(TAU * 1.25 * sec) : (sec % 2 ? 0.7 : -0.7);
          rot(bal, 140 * sw);
          if (hair) hair.setAttribute('transform', 'rotate(' + (28 * sw).toFixed(2) + ') scale(' + (1 - 0.07 * sw).toFixed(3) + ')');
        }
        for (i = 0; i < hands.length; i++) {
          k = hands[i].getAttribute('data-h');
          rot(hands[i], k === 's' ? (sec % 60) * 6 : k === 'm' ? (sec / 60 % 60) * 6 : (sec / 3600 % 12) * 30);
        }
      }
      function sync() {
        build();
        var smooth = isLive(ctx) && ctx.cfg.sweep && !X.reduced();
        pose(Date.now(), smooth);
        if (smooth && !X.paused) loop.start(); else loop.stop();
      }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function (now) { if (!loop.on()) pose(now, false); },
        pause: function (v) { if (v) loop.stop(); else sync(); },
        destroy: function () { loop.stop(); }
      };
    }
  });
  CSS.push('.xt-gear svg{position:absolute;inset:0;width:100%;height:100%}');

  // =====================================================================
  //  2. liquidclock 液態數字時鐘
  //     每個數字是沿著筆畫排的 26 顆水珠，套 goo 濾鏡後融成一筆；換數字時水珠各自流到新位置
  // =====================================================================
  var LQ_PATH = [
    'M5 1.5C8.7 1.5 8.7 14.5 5 14.5C1.3 14.5 1.3 1.5 5 1.5',
    'M2.6 4.4L5.6 1.5L5.6 14.5',
    'M1.8 4.6C1.8 0.4 8.4 0.6 8.2 4.8C8.1 7.6 3.2 10.6 1.7 14.5L8.5 14.5',
    'M1.8 2.8C4.5 0.2 8.8 1.6 8 4.8C7.6 6.8 5.6 7.6 4 7.7C6.4 7.7 8.8 9 8.5 11.4C8.2 14.9 3.4 15.4 1.5 13',
    'M6.9 14.5L6.9 1.5L1.4 10.6L8.8 10.6',
    'M8 1.5L2.6 1.5L2.1 7.4C4.4 5.6 8.8 6.6 8.6 10.4C8.4 14.8 3.4 15.4 1.5 12.8',
    'M7.6 1.8C4.4 1.6 1.6 5.4 1.6 10C1.6 15.6 8.6 15.6 8.6 10.6C8.6 6.2 2.8 6.4 1.7 10',
    'M1.5 1.5L8.5 1.5L4.2 14.5',
    'M5 7.6C1.6 6.6 1.9 1.5 5 1.5C8.1 1.5 8.4 6.6 5 7.6C0.9 8.8 0.9 14.5 5 14.5C9.1 14.5 9.1 8.8 5 7.6',
    'M2.4 14.2C5.6 14.4 8.4 10.6 8.4 6C8.4 0.4 1.4 0.4 1.4 5.4C1.4 9.8 7.2 9.6 8.3 6'
  ];
  var LQ_N = 26;
  /** 把只含 M／L／C 的路徑攤平成折線，再依長度等距取 N 點 */
  function pathPts(d, N) {
    var re = /([MLC])([^MLC]*)/g, m, pts = [], cx = 0, cy = 0, n, i, k, t, u;
    while ((m = re.exec(d))) {
      n = m[2].trim().split(/[\s,]+/).map(Number);
      if (m[1] === 'C') {
        for (i = 0; i + 5 < n.length; i += 6) {
          for (k = 1; k <= 16; k++) { t = k / 16; u = 1 - t; pts.push([u * u * u * cx + 3 * u * u * t * n[i] + 3 * u * t * t * n[i + 2] + t * t * t * n[i + 4], u * u * u * cy + 3 * u * u * t * n[i + 1] + 3 * u * t * t * n[i + 3] + t * t * t * n[i + 5]]); }
          cx = n[i + 4]; cy = n[i + 5];
        }
      } else for (i = 0; i + 1 < n.length; i += 2) { pts.push([n[i], n[i + 1]]); cx = n[i]; cy = n[i + 1]; }
    }
    var len = [0], out = [], j = 0, tg, f;
    for (i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (i = 0; i < N; i++) {
      tg = len[len.length - 1] * i / (N - 1);
      while (j < pts.length - 2 && len[j + 1] < tg) j++;
      f = len[j + 1] > len[j] ? (tg - len[j]) / (len[j + 1] - len[j]) : 0;
      out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f]);
    }
    return out;
  }
  var LQ_PTS = LQ_PATH.map(function (d) { return pathPts(d, LQ_N); });
  var LQ_TINT = { aqua: '#5BC8FF', lava: '#FF7A59', mint: '#55DFAA', sakura: '#FF93BD' };
  X.reg('liquidclock', {
    name: '液態數字時鐘', cat: 'time', size: 'M',
    desc: '水珠融成的數字，換分鐘時像液體一樣流到新的形狀',
    cfg: { h24: true, tint: 'theme', date: true, pool: true },
    fields: [['tint', 'choice', '液體顏色', 'xt_liquid'], ['h24', 'bool', '24 小時制'], ['date', 'bool', '顯示日期'], ['pool', 'bool', '底部水面']],
    opts: { xt_liquid: [['theme', '跟隨主題色'], ['aqua', '水藍'], ['lava', '熔岩橘'], ['mint', '薄荷綠'], ['sakura', '櫻花粉']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-lq'), id = uid('q'), cs = [], P = [], cur = [-1, -1, -1, -1], tr = [null, null, null, null];
      var drips = [], colon = [], geo = null, goo = null, pulseT = 0, dateEl = null, lastKey = '';
      var loop = Loop(frame);
      el.appendChild(root);
      function target(d, v) {
        var gap = 1.6 * geo.u, ox = geo.x0 + [0, 10 * geo.u + gap, 25.2 * geo.u + gap, 35.2 * geo.u + 2 * gap][d];
        return LQ_PTS[v].map(function (p) { return [ox + p[0] * geo.u, geo.y0 + p[1] * geo.u]; });
      }
      function place(d, i, x, y, r) { var c = cs[d][i]; c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); if (r != null) c.setAttribute('r', r.toFixed(2)); P[d][i][0] = x; P[d][i][1] = y; }
      function build() {
        X.clear(root); cs = []; P = []; drips = []; tr = [null, null, null, null]; cur = [-1, -1, -1, -1]; pulseT = 0;
        var w = ctx.w, hh = ctx.h, showDate = ctx.cfg.date && hh >= 120, pool = ctx.cfg.pool && hh >= 110;
        var poolH = pool ? Math.round(hh * 0.13) : 0, dateH = showDate ? Math.round(clamp(hh * 0.12, 15, 26)) : 0;
        var u = Math.min((w - 30) / 48.4, (hh - poolH - dateH - Math.max(22, hh * 0.17)) / 16);
        u = Math.max(1.5, u);
        geo = { u: u, R: u * 1.2, x0: (w - 48.4 * u) / 2, y0: (hh - poolH - dateH - 16 * u) / 2 + u * 0.3, poolY: pool ? hh - poolH + 4 : hh + 20 };
        var base = ctx.cfg.tint === 'theme' || !LQ_TINT[ctx.cfg.tint] ? ctx.color : LQ_TINT[ctx.cfg.tint];
        if (ctx.light) base = X.mix(base, '#1B1630', 0.2);
        var top = X.mix(base, '#FFFFFF', ctx.light ? 0.18 : 0.42), bot = X.mix(base, ctx.light ? '#1B1630' : '#2B2060', 0.3), sd = (u * 0.72).toFixed(2);
        var svg = s('svg', { width: w, height: hh, viewBox: '0 0 ' + w + ' ' + hh });
        svg.appendChild(s('defs', { html:
          '<filter id="' + id + 'f" x="0" y="0" width="' + w + '" height="' + hh + '" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">' +
          '<feGaussianBlur in="SourceGraphic" stdDeviation="' + sd + '" result="b"/>' +
          '<feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="g"/>' +
          '<feGaussianBlur in="g" stdDeviation="' + (u * 0.42).toFixed(2) + '" result="gb"/>' +
          '<feSpecularLighting in="gb" surfaceScale="' + (u * 0.9).toFixed(2) + '" specularConstant=".85" specularExponent="24" lighting-color="#ffffff" result="sp"><feDistantLight azimuth="232" elevation="54"/></feSpecularLighting>' +
          '<feComposite in="sp" in2="g" operator="in" result="spc"/>' +
          '<feComposite in="g" in2="spc" operator="arithmetic" k1="0" k2="1" k3=".8" k4="0"/></filter>' +
          '<linearGradient id="' + id + 'c" gradientUnits="userSpaceOnUse" x1="0" y1="' + geo.y0.toFixed(1) + '" x2="0" y2="' + (geo.y0 + 16 * u).toFixed(1) + '"><stop offset="0" stop-color="' + top + '"/><stop offset=".55" stop-color="' + base + '"/><stop offset="1" stop-color="' + bot + '"/></linearGradient>' }));
        goo = s('g', { filter: 'url(#' + id + 'f)', fill: 'url(#' + id + 'c)' });
        for (var d = 0; d < 4; d++) {
          cs.push([]); P.push([]);
          for (var i = 0; i < LQ_N; i++) { var c = s('circle', { r: geo.R.toFixed(2), cx: -50, cy: -50 }); goo.appendChild(c); cs[d].push(c); P[d].push([-50, -50]); }
        }
        var cx = geo.x0 + 21.6 * u + 2.6 * u;
        geo.cy = [geo.y0 + 5.2 * u, geo.y0 + 10.8 * u];
        colon = geo.cy.map(function (y) { var c = s('circle', { r: (geo.R * 1.08).toFixed(2), cx: cx.toFixed(1), cy: y.toFixed(1) }); goo.appendChild(c); return c; });
        svg.appendChild(goo);
        root.appendChild(svg);
        if (pool) {
          var per = w / 2, A = Math.max(2, poolH * 0.16), mk = function (ph, op, dur, off) {
            var dd = 'M0 ' + (poolH + 6), x;
            for (x = 0; x <= w * 2 + 6; x += 6) dd += 'L' + x + ' ' + (A + off + A * Math.sin(TAU * x / per + ph)).toFixed(1);
            dd += 'L' + (w * 2 + 6) + ' ' + (poolH + 6) + 'Z';
            return s('svg', { class: 'xt-lq-wave', width: w * 2 + 6, height: poolH + 6, style: 'animation-duration:' + dur + 's;opacity:' + op }, s('path', { d: dd, fill: base }));
          };
          var pw = h('div.xt-lq-pool', { style: { height: (poolH + 6) + 'px', '--xw': (-w) + 'px' } });
          pw.appendChild(mk(0, ctx.light ? 0.3 : 0.26, 9, 0)); pw.appendChild(mk(2.4, ctx.light ? 0.42 : 0.4, 6, A * 0.9));
          root.appendChild(pw);
        }
        if (showDate) {
          dateEl = h('div.xt-lq-date', { style: { bottom: (poolH + Math.max(2, dateH * 0.12)) + 'px', fontSize: Math.round(clamp(dateH * 0.62, 10, 15)) + 'px' } });
          root.appendChild(dateEl);
        } else dateEl = null;
      }
      function digitsOf(d) { var t = hm(d, ctx.cfg.h24); return [Math.floor(t[0] / 10), t[0] % 10, Math.floor(t[1] / 10), t[1] % 10]; }
      function show(now, anim) {
        var d = new Date(now), v = digitsOf(d), k, i, to, t0 = performance.now();
        for (k = 0; k < 4; k++) {
          if (v[k] === cur[k]) continue;
          to = target(k, v[k]);
          if (anim && cur[k] >= 0) {
            var a = { from: P[k].map(function (p) { return [p[0], p[1]]; }), to: to, t0: t0 + k * 70, dur: 880, dl: [], sg: [], wx: [] };
            for (i = 0; i < LQ_N; i++) { a.dl.push(i / LQ_N * 240 + Math.random() * 90); a.sg.push(geo.u * (1.2 + Math.random() * 1.6)); a.wx.push(geo.u * (Math.random() - 0.5) * 1.2); }
            tr[k] = a;
            // 兩滴掉下來的水珠
            var low = to.slice().sort(function (p, q) { return q[1] - p[1]; });
            for (i = 0; i < 2; i++) {
              var src = low[Math.floor(Math.random() * 6)], c = s('circle', { r: 0, cx: src[0].toFixed(1), cy: src[1].toFixed(1) });
              goo.appendChild(c);
              drips.push({ c: c, x: src[0], y0: src[1], t0: t0 + 260 + k * 70 + Math.random() * 380, r: geo.R * (0.62 + Math.random() * 0.2), g: 520 * geo.u / 5 });
            }
          } else { tr[k] = null; for (i = 0; i < LQ_N; i++) place(k, i, to[i][0], to[i][1], geo.R); }
          cur[k] = v[k];
        }
        if (dateEl) { var txt = (d.getMonth() + 1) + '月' + d.getDate() + '日　週' + WK[d.getDay()] + (ctx.cfg.h24 ? '' : (d.getHours() < 12 ? '　上午' : '　下午')); if (dateEl.textContent !== txt) dateEl.textContent = txt; }
        if (anim) { pulseT = t0; if (!X.paused) loop.start(); }
      }
      function frame(t) {
        var busy = false, d, i, a, p, e, sg, done;
        for (d = 0; d < 4; d++) {
          a = tr[d]; if (!a) continue;
          done = true;
          for (i = 0; i < LQ_N; i++) {
            p = clamp((t - a.t0 - a.dl[i]) / a.dur, 0, 1); if (p < 1) done = false;
            e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; sg = Math.sin(Math.PI * p);
            place(d, i, a.from[i][0] + (a.to[i][0] - a.from[i][0]) * e + a.wx[i] * sg, a.from[i][1] + (a.to[i][1] - a.from[i][1]) * e + a.sg[i] * sg, geo.R * (1 - 0.2 * sg));
          }
          if (done) tr[d] = null; else busy = true;
        }
        for (i = drips.length - 1; i >= 0; i--) {
          var q = drips[i];
          if (t < q.t0) { busy = true; continue; }
          var dt = (t - q.t0) / 1000, y = q.y0 + 0.5 * q.g * dt * dt + 14 * dt, k = clamp((y - q.y0) / Math.max(10, geo.poolY - q.y0), 0, 1);
          if (y > geo.poolY + q.r) { if (q.c.parentNode) q.c.parentNode.removeChild(q.c); drips.splice(i, 1); }
          else { q.c.setAttribute('cy', y.toFixed(1)); q.c.setAttribute('r', (q.r * (1 - 0.45 * k)).toFixed(2)); busy = true; }
        }
        if (pulseT) {
          p = (t - pulseT) / 560;
          if (p >= 1 || p < 0) { pulseT = 0; p = 0; } else busy = true;
          var off = Math.sin(Math.PI * p) * geo.u * 1.45;
          colon[0].setAttribute('cy', (geo.cy[0] + off).toFixed(1)); colon[1].setAttribute('cy', (geo.cy[1] - off).toFixed(1));
        }
        if (!busy) loop.stop();
      }
      function sync() {
        var key = [ctx.w, ctx.h, ctx.cfg.tint, ctx.cfg.date, ctx.cfg.pool, ctx.color, ctx.light].join('|');
        root.classList.toggle('xt-still', still(ctx));
        if (key !== lastKey) { lastKey = key; build(); }
        show(Date.now(), false);
      }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function (now) { show(now, !X.reduced()); },
        pause: function (v) { root.classList.toggle('xt-paused', !!v); if (v) loop.stop(); else if (tr.some(Boolean) || drips.length) loop.start(); },
        destroy: function () { loop.stop(); }
      };
    }
  });
  CSS.push(
    '.xt-lq>svg{position:absolute;left:0;top:0}',
    '.xt-lq-pool{position:absolute;left:0;right:0;bottom:0;overflow:hidden;pointer-events:none}',
    '.xt-lq-wave{position:absolute;left:0;bottom:0;animation:xt-lq-w 8s linear infinite}',
    '@keyframes xt-lq-w{to{transform:translateX(var(--xw,-350px))}}',
    '.xt-lq-date{position:absolute;left:0;right:0;text-align:center;font-weight:700;letter-spacing:.14em;color:var(--ink2);white-space:nowrap}'
  );

  // =====================================================================
  //  3. ledclock LED 電子鐘（七段顯示器）
  // =====================================================================
  var LED_SEG = (function () {
    var t = 0.95;
    function hs(x0, x1, cy) { return [x0, cy, x0 + t, cy - t, x1 - t, cy - t, x1, cy, x1 - t, cy + t, x0 + t, cy + t].join(' '); }
    function vs(cx, y0, y1) { return [cx, y0, cx + t, y0 + t, cx + t, y1 - t, cx, y1, cx - t, y1 - t, cx - t, y0 + t].join(' '); }
    return { a: hs(1.2, 8.8, 1), g: hs(1.2, 8.8, 9), d: hs(1.2, 8.8, 17), f: vs(1, 1.2, 8.8), b: vs(9, 1.2, 8.8), e: vs(1, 9.2, 16.8), c: vs(9, 9.2, 16.8) };
  })();
  var LED_MAP = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd', '-': 'g', ' ': '' };
  var LED_COL = { red: '#FF4338', green: '#3DFF85', amber: '#FFB21A', ice: '#7FE7FF' };
  function ledDigit(x, y, sc) {
    var o = '<g class="xt-ld" transform="translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') scale(' + sc.toFixed(3) + ') skewX(-6)">';
    'abcdefg'.split('').forEach(function (k) { o += '<polygon class="xt-ls" data-s="' + k + '" points="' + LED_SEG[k] + '"/>'; });
    return o + '</g>';
  }
  X.reg('ledclock', {
    name: 'LED 電子鐘', cat: 'time', size: 'M',
    desc: '七段顯示器，沒亮的段留著暗影；可選顏色、秒、星期',
    cfg: { color: 'red', sec: true, week: true, h24: true, blink: true },
    fields: [['color', 'choice', '燈色', 'xt_led'], ['sec', 'bool', '顯示秒'], ['week', 'bool', '顯示星期'], ['h24', 'bool', '24 小時制'], ['blink', 'bool', '冒號閃爍']],
    opts: { xt_led: [['red', '紅'], ['green', '綠'], ['amber', '琥珀'], ['ice', '冰藍'], ['theme', '跟隨主題色']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-led'), id = uid('l'), main = [], secs = [], date = [], colon = null, wk = [], ap = [], lastKey = '';
      el.appendChild(root);
      function build() {
        X.clear(root);
        var w = ctx.w, hh = ctx.h, pad = clamp(Math.min(w, hh) * 0.055, 5, 11), PW = w - pad * 2, PH = hh - pad * 2;
        var showWeek = ctx.cfg.week && PH >= 104 && PW >= 150, showSec = ctx.cfg.sec && PW >= 210, showDate = PH >= 116 && PW >= 150;
        var topH = showWeek ? clamp(PH * 0.17, 16, 30) : PH * 0.08, botH = showDate ? clamp(PH * 0.19, 18, 34) : PH * 0.08;
        var units = showSec ? 64.6 : 49, ud = Math.min(PW * 0.87 / units, (PH - topH - botH - PH * 0.1) / 18);
        var col = ctx.cfg.color === 'theme' ? ctx.color : (LED_COL[ctx.cfg.color] || LED_COL.red);
        var x0 = pad + (PW - units * ud) / 2 + ud * 0.9, y0 = pad + topH + (PH - topH - botH - 18 * ud) / 2, o = [], i;
        root.style.setProperty('--lc', col);
        o.push('<defs><filter id="' + id + 'g" x="-10%" y="-25%" width="120%" height="150%"><feGaussianBlur stdDeviation="' + (ud * 0.55).toFixed(2) + '" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>',
          '<linearGradient id="' + id + 'p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16181F"/><stop offset="1" stop-color="#050608"/></linearGradient>',
          '<radialGradient id="' + id + 'a" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="' + col + '" stop-opacity=".13"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient></defs>');
        var rx = clamp(Math.min(PW, PH) * 0.13, 8, 20);
        o.push('<rect x="' + pad + '" y="' + pad + '" width="' + PW + '" height="' + PH + '" rx="' + rx + '" fill="url(#' + id + 'p)"/>',
          '<rect x="' + pad + '" y="' + pad + '" width="' + PW + '" height="' + PH + '" rx="' + rx + '" fill="url(#' + id + 'a)"/>',
          '<rect x="' + (pad + 0.5) + '" y="' + (pad + 0.5) + '" width="' + (PW - 1) + '" height="' + (PH - 1) + '" rx="' + (rx - 0.5) + '" fill="none" stroke="#fff" stroke-opacity=".14"/>',
          '<rect x="' + (pad + 2.5) + '" y="' + (pad + 2.5) + '" width="' + (PW - 5) + '" height="' + (PH - 5) + '" rx="' + (rx - 2.5) + '" fill="none" stroke="#000" stroke-opacity=".7" stroke-width="2"/>');
        o.push('<g filter="url(#' + id + 'g)">');
        [0, 12, 27, 39].forEach(function (ux) { o.push(ledDigit(x0 + ux * ud, y0, ud).replace('xt-ld', 'xt-ld xt-ld-m')); });
        o.push('<g class="xt-lcolon" transform="translate(' + (x0 + 22.8 * ud).toFixed(2) + ' ' + y0.toFixed(2) + ') scale(' + ud.toFixed(3) + ') skewX(-6)"><rect x="0.9" y="4.6" width="2.2" height="2.2" rx=".4"/><rect x="0.9" y="11.2" width="2.2" height="2.2" rx=".4"/></g>');
        if (showSec) [52.4, 59].forEach(function (ux) { o.push(ledDigit(x0 + ux * ud, y0 + 18 * ud * 0.46, ud * 0.54).replace('xt-ld', 'xt-ld xt-ld-s')); });
        var by = pad + PH - botH + (botH - botH * 0.6) / 2 - PH * 0.02, bs = botH * 0.6 / 18;
        if (showDate) [0, 1, 2, 3, 4].forEach(function (k) { o.push(ledDigit(x0 + k * 12.2 * bs, by, bs).replace('xt-ld', 'xt-ld xt-ld-d')); });
        o.push('</g>');
        var fs = clamp(topH * 0.56, 8.5, 13), mw = (showSec ? 64.6 : 49) * ud - ud * 1.6;
        if (showWeek) for (i = 0; i < 7; i++) o.push('<text class="xt-lw" x="' + (x0 + mw * (i + 0.5) / 7).toFixed(1) + '" y="' + (pad + topH * 0.72).toFixed(1) + '" text-anchor="middle" font-size="' + fs.toFixed(1) + '">' + WK[i] + '</text>');
        if (showDate) {
          var ty = by + botH * 0.6 - 1, fx = x0 + mw;
          o.push('<text class="xt-lw xt-lap" x="' + fx.toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="end" font-size="' + clamp(botH * 0.42, 8, 11).toFixed(1) + '" letter-spacing="1">PM</text>',
            '<text class="xt-lw xt-lap" x="' + (fx - clamp(botH * 0.42, 8, 11) * 2.5).toFixed(1) + '" y="' + ty.toFixed(1) + '" text-anchor="end" font-size="' + clamp(botH * 0.42, 8, 11).toFixed(1) + '" letter-spacing="1">AM</text>');
        }
        o.push('<path d="M' + (pad + rx) + ' ' + (pad + 1.5) + 'H' + (pad + PW - rx) + 'Q' + (pad + PW * 0.6) + ' ' + (pad + PH * 0.3) + ' ' + (pad + 1.5) + ' ' + (pad + PH * 0.5) + 'V' + (pad + rx) + 'Q' + (pad + 1.5) + ' ' + (pad + 1.5) + ' ' + (pad + rx) + ' ' + (pad + 1.5) + 'Z" fill="#fff" fill-opacity=".035"/>');
        var svg = s('svg', { width: w, height: hh, viewBox: '0 0 ' + w + ' ' + hh, html: o.join('') });
        root.appendChild(svg);
        var q = function (c) { return Array.prototype.slice.call(svg.querySelectorAll(c)); };
        main = q('.xt-ld-m'); secs = q('.xt-ld-s'); date = q('.xt-ld-d'); colon = svg.querySelector('.xt-lcolon'); wk = q('.xt-lw:not(.xt-lap)'); ap = q('.xt-lap');
      }
      function setD(g, ch) {
        if (!g || g._v === ch) return;
        g._v = ch;
        var on = LED_MAP[ch] || '', ps = g.childNodes, i;
        for (i = 0; i < ps.length; i++) ps[i].setAttribute('class', on.indexOf(ps[i].getAttribute('data-s')) >= 0 ? 'xt-ls on' : 'xt-ls');
      }
      function show(now) {
        var d = new Date(now), t = hm(d, ctx.cfg.h24), sc = d.getSeconds(), i;
        setD(main[0], !ctx.cfg.h24 && t[0] < 10 ? ' ' : Math.floor(t[0] / 10)); setD(main[1], t[0] % 10); setD(main[2], Math.floor(t[1] / 10)); setD(main[3], t[1] % 10);
        setD(secs[0], Math.floor(sc / 10)); setD(secs[1], sc % 10);
        var ds = p2(d.getMonth() + 1) + '-' + p2(d.getDate());
        for (i = 0; i < date.length; i++) setD(date[i], ds.charAt(i));
        if (colon) colon.setAttribute('class', 'xt-lcolon' + (ctx.cfg.blink && isLive(ctx) && sc % 2 ? '' : ' on'));
        for (i = 0; i < wk.length; i++) wk[i].setAttribute('class', 'xt-lw' + (i === d.getDay() ? ' on' : ''));
        if (ap.length) { var pm = d.getHours() >= 12; ap[0].setAttribute('class', 'xt-lw xt-lap' + (!ctx.cfg.h24 && pm ? ' on' : '')); ap[1].setAttribute('class', 'xt-lw xt-lap' + (!ctx.cfg.h24 && !pm ? ' on' : '')); ap[0].textContent = ctx.cfg.h24 ? '24H' : 'PM'; ap[1].textContent = ctx.cfg.h24 ? '' : 'AM'; if (ctx.cfg.h24) ap[0].setAttribute('class', 'xt-lw xt-lap on'); }
      }
      function sync() {
        var key = [ctx.w, ctx.h, ctx.cfg.color, ctx.cfg.sec, ctx.cfg.week, ctx.color].join('|');
        if (key !== lastKey) { lastKey = key; build(); }
        show(Date.now());
      }
      sync();
      return { update: function (c) { ctx = c; sync(); }, tick: function (now) { show(now); } };
    }
  });
  CSS.push(
    '.xt-led>svg{position:absolute;left:0;top:0}',
    '.xt-ls{fill:var(--lc,#FF4338);opacity:.085}.xt-ls.on{opacity:1}',
    '.xt-lcolon{fill:var(--lc,#FF4338);opacity:.085}.xt-lcolon.on{opacity:1}',
    '.xt-lw{fill:var(--lc,#FF4338);opacity:.2;font-weight:800;font-family:inherit}.xt-lw.on{opacity:1}'
  );

  // =====================================================================
  //  4. pixelclock 像素時鐘
  // =====================================================================
  var PX5 = {
    0: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
    2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
    4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
    6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
    8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100']
  };
  var PX3 = {
    0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111',
    '/': '001001010100100', ' ': '000000000000000', S: '011100010001110', U: '101101101101111', N: '110101101101101', M: '101111111101101', O: '111101101101111', T: '111010010010010',
    E: '111100110100111', W: '101101111111101', D: '110101101101110', H: '101101111101101', F: '111100110100100', R: '110101110101101', I: '111010010010111', A: '010101111101101'
  };
  var PXWK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  var PXS = {
    dawn: { sky: ['#2E2A66', '#5B3F8C', '#A9589A', '#E8789A', '#FFA98A', '#FFD9A0'], far: '#6A5596', near: '#3F376E', orb: '#FFF1B8', glow: '#FFC98A', txt: '#FFFFFF', sh: '#33265C', cloud: '#FFC9C2', win: '#FFE08A' },
    day: { sky: ['#3F9AE8', '#58AEEF', '#74C0F4', '#93D1F8', '#B4E1FB', '#D6F0FD'], far: '#7CCB7F', near: '#3E9A58', orb: '#FFF3A8', glow: '#FFFBE0', txt: '#FFFFFF', sh: '#245E9E', cloud: '#FFFFFF', win: '#BFE6FF' },
    dusk: { sky: ['#2A2766', '#58338A', '#9C3F8C', '#E0567A', '#FF8A5A', '#FFC76A'], far: '#643878', near: '#34224E', orb: '#FFE09A', glow: '#FFB06A', txt: '#FFFFFF', sh: '#2E184E', cloud: '#FF9E8A', win: '#FFD76A' },
    night: { sky: ['#070A24', '#0C1238', '#131B4C', '#1B2660', '#243373', '#2E4186'], far: '#14224A', near: '#091430', orb: '#F3F0D2', glow: '#6F86D8', txt: '#EEF3FF', sh: '#04061A', cloud: '#2B3A78', win: '#FFD76A' }
  };
  function pxPhase(hf) { return hf >= 5 && hf < 7.5 ? 'dawn' : hf >= 7.5 && hf < 17 ? 'day' : hf >= 17 && hf < 19.5 ? 'dusk' : 'night'; }
  X.reg('pixelclock', {
    name: '像素時鐘', cat: 'time', size: 'M',
    desc: '點陣數字配上依時段變化的像素天空：日出、白天、黃昏、夜晚',
    cfg: { h24: true, scene: 'auto', date: true },
    fields: [['scene', 'choice', '場景', 'xt_pxscene'], ['h24', 'bool', '24 小時制'], ['date', 'bool', '顯示日期']],
    opts: { xt_pxscene: [['auto', '跟著現在的時間'], ['dawn', '日出'], ['day', '白天'], ['dusk', '黃昏'], ['night', '夜晚']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-px'), cv = h('canvas'), g = cv.getContext('2d'), C = 0, R = 0, px = 5, stars = [], lay = null;
      root.appendChild(cv); el.appendChild(root);
      function layout() {
        px = clamp(Math.floor(Math.min(ctx.w, ctx.h) / 34), 2, 6);
        C = Math.ceil(ctx.w / px); R = Math.ceil(ctx.h / px);
        cv.width = C; cv.height = R;
        cv.style.width = C * px + 'px'; cv.style.height = R * px + 'px';
        cv.style.left = Math.round((ctx.w - C * px) / 2) + 'px'; cv.style.top = Math.round((ctx.h - R * px) / 2) + 'px';
        var r = X.rnd(977 + C * 31 + R); stars = [];
        for (var i = 0; i < Math.round(C * R / 70); i++) stars.push([Math.floor(r() * C), Math.floor(r() * R * 0.62), Math.floor(r() * 7), r() < 0.25]);
        // 版面：時間放哪、太陽月亮走哪條路
        var gy = R - Math.max(7, Math.round(R * 0.26)), scl = Math.max(1, Math.min(Math.floor((C - 6) / 25), Math.floor(R * 0.46 / 7))), tw = 25 * scl;
        var date = ctx.cfg.date && R >= 30, blk = 7 * scl + (date ? 8 : 0), orbR = clamp(Math.round(R / 12), 2, 5);
        lay = { gy: gy, scl: scl, date: date, wk: C >= 44, orbR: orbR, tx0: Math.floor((C - tw) / 2), ty0: Math.max(2, Math.round((gy - blk) * 0.42)), mode: 'C' };
        if (gy - blk >= 2 * orbR + 6) {            // A：數字往下放，天體從上面過
          lay.mode = 'A'; lay.ty0 = Math.min(gy - blk - 2, 2 * orbR + 4);
          lay.ox0 = orbR + 2; lay.ox1 = C - orbR - 3; lay.oy0 = gy - 1; lay.oy1 = orbR + 1;
        } else if (C - tw - 5 >= 2 * orbR + 4) {   // B：數字靠左，天體在右邊升降
          lay.mode = 'B'; lay.tx0 = 3;
          lay.ox0 = 3 + tw + orbR + 3; lay.ox1 = C - orbR - 3; lay.oy0 = gy - 1; lay.oy1 = orbR + 2;
        } else {                                   // C：天體走在數字和地面之間
          var top = lay.ty0 + blk + 1;
          lay.orbR = orbR = clamp(Math.floor((gy - top - 1) / 2), 1, orbR);
          lay.ox0 = orbR + 2; lay.ox1 = C - orbR - 3; lay.oy0 = gy - 1; lay.oy1 = Math.min(gy - 1, top + orbR);
        }
      }
      function dot(x, y, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); }
      function box(x, y, w, hh, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, hh); }
      function disc(cx, cy, r, c) { g.fillStyle = c; for (var y = -r; y <= r; y++) { var half = Math.round(Math.sqrt(r * r + r * 0.8 - y * y)); g.fillRect(Math.round(cx) - half, Math.round(cy) + y, half * 2 + 1, 1); } }
      function glyph5(ch, x, y, sc, c) { var rows = PX5[ch]; if (!rows) return; g.fillStyle = c; for (var j = 0; j < 7; j++) for (var i = 0; i < 5; i++) if (rows[j].charAt(i) === '1') g.fillRect(x + i * sc, y + j * sc, sc, sc); }
      function text3(str, x, y, c) { g.fillStyle = c; for (var k = 0; k < str.length; k++) { var m = PX3[str.charAt(k)]; if (!m) continue; for (var i = 0; i < 15; i++) if (m.charAt(i) === '1') g.fillRect(x + k * 4 + i % 3, y + Math.floor(i / 3), 1, 1); } }
      function outlined(fn, c, sh) { [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [1, 2], [-1, 2]].forEach(function (o) { fn(o[0], o[1], sh); }); fn(0, 0, c); }
      function draw(now) {
        var d = new Date(now), hf = d.getHours() + d.getMinutes() / 60, sec = Math.floor(now / 1000), sc = ctx.cfg.scene, ph, i, x, y;
        if (sc === 'dawn') hf = 6.2; else if (sc === 'day') hf = 11.4; else if (sc === 'dusk') hf = 18.2; else if (sc === 'night') hf = 22.6;
        ph = pxPhase(hf);
        var S = PXS[ph], gy = lay.gy;
        // 天空：六條色帶，交界用棋盤格過渡
        var bandH = (gy + 3) / 6;
        for (y = 0; y < R; y++) {
          var b = Math.min(5, Math.floor(y / bandH)), edge = y - b * bandH;
          for (x = 0; x < C; x++) dot(x, y, edge < 1 && b > 0 && (x + y) % 2 ? S.sky[b - 1] : S.sky[b]);
        }
        // 星星
        if (ph === 'night' || ph === 'dusk' || ph === 'dawn') for (i = 0; i < stars.length; i++) {
          var st = stars[i];
          if (ph !== 'night' && (i % 3 || st[1] > R * 0.25)) continue;
          if ((sec + st[2]) % 7 === 0) continue;
          dot(st[0], st[1], st[3] ? '#FFFFFF' : '#AFC0FF');
          if (st[3] && ph === 'night' && (sec + st[2]) % 7 === 3) { dot(st[0] - 1, st[1], '#8FA4E8'); dot(st[0] + 1, st[1], '#8FA4E8'); dot(st[0], st[1] - 1, '#8FA4E8'); dot(st[0], st[1] + 1, '#8FA4E8'); }
        }
        // 太陽／月亮：沿弧線走（路線避開時間數字：上方有空位走上方、右邊有空位走右邊、不然走數字底下那一條）
        var p = ph === 'night' ? ((hf - 19.5 + 24) % 24) / 9.5 : (hf - 5) / 14.5, L = lay, orbR = L.orbR, arc = Math.pow(Math.sin(Math.PI * clamp(p, 0, 1)), L.mode === 'A' ? 0.4 : 1);
        var ox = L.ox0 + p * (L.ox1 - L.ox0), oy = L.oy0 - arc * (L.oy0 - L.oy1);
        if (ph === 'night') {
          var bx0 = ox + Math.max(1, Math.round(orbR * 0.62)), by0 = oy - Math.max(1, Math.round(orbR * 0.3)), jx, jy;
          g.fillStyle = S.orb;
          for (jy = -orbR; jy <= orbR; jy++) for (jx = -orbR; jx <= orbR; jx++) {
            if (jx * jx + jy * jy > orbR * orbR + orbR * 0.8) continue;
            var ex = Math.round(ox) + jx - bx0, ey = Math.round(oy) + jy - by0;
            if (ex * ex + ey * ey <= orbR * orbR * 0.9) continue;
            g.fillRect(Math.round(ox) + jx, Math.round(oy) + jy, 1, 1);
          }
        } else {
          g.globalAlpha = 0.28; disc(ox, oy, orbR + 2, S.glow); g.globalAlpha = 0.5; disc(ox, oy, orbR + 1, S.glow); g.globalAlpha = 1; disc(ox, oy, orbR, S.orb);
        }
        // 雲
        var cl = [[0.18, 0.2, 9, 0.5], [0.62, 0.42, 7, 0.8], [0.9, 0.12, 6, 0.35]];
        for (i = 0; i < cl.length; i++) {
          var cw = cl[i][2], cx = Math.floor((cl[i][0] * (C + 20) + sec * cl[i][3] * 0.5) % (C + 20)) - 10, cy = Math.round(cl[i][1] * gy);
          g.globalAlpha = ph === 'night' ? 0.55 : 0.92;
          box(cx + 2, cy - 2, cw - 4, 1, S.cloud); box(cx + 1, cy - 1, cw - 2, 1, S.cloud); box(cx, cy, cw, 1, S.cloud); box(cx + 1, cy + 1, cw - 3, 1, S.cloud);
          g.globalAlpha = 1;
        }
        // 白天的小鳥
        if (ph === 'day' || ph === 'dawn') { var bx = (sec * 2) % (C + 40) - 10, byy = Math.round(gy * 0.55) + (sec % 2); if (sec % 2) { dot(bx, byy, '#2B3A55'); dot(bx + 1, byy + 1, '#2B3A55'); dot(bx + 2, byy, '#2B3A55'); } else { dot(bx, byy + 1, '#2B3A55'); dot(bx + 1, byy, '#2B3A55'); dot(bx + 2, byy + 1, '#2B3A55'); } }
        // 遠山、近丘
        for (x = 0; x < C; x++) {
          var fy = gy - Math.round(2.4 * Math.sin(x * 0.17 + 1.2) + 1.6 * Math.sin(x * 0.06 + 0.5)), ny = gy + 3 - Math.round(1.6 * Math.sin(x * 0.11 + 4) + 1.1 * Math.sin(x * 0.29));
          box(x, fy, 1, R - fy, S.far); box(x, ny, 1, R - ny, S.near);
          if ((x * 7 + 3) % 5 === 0) dot(x, ny + 2 + (x % 3), S.far);
        }
        // 小屋與樹
        var hx = Math.round(C * 0.7), hy = gy + 3 - Math.round(1.6 * Math.sin(hx * 0.11 + 4) + 1.1 * Math.sin(hx * 0.29)), lit = ph === 'night' || ph === 'dusk';
        var wall = ph === 'night' ? '#2A3358' : ph === 'day' ? '#F5E9D0' : '#6E4E7E', roof = ph === 'night' ? '#141A3A' : ph === 'day' ? '#D8574A' : '#472A58';
        box(hx, hy - 4, 7, 5, wall);
        box(hx - 1, hy - 5, 9, 1, roof); box(hx, hy - 6, 7, 1, roof); box(hx + 1, hy - 7, 5, 1, roof); box(hx + 2, hy - 8, 3, 1, roof);
        box(hx + 5, hy - 9, 1, 2, roof);
        box(hx + 1, hy - 3, 2, 2, lit ? S.win : (ph === 'day' ? '#7FB6E8' : S.win)); box(hx + 4, hy - 2, 2, 3, roof);
        if (lit) { g.globalAlpha = 0.25; box(hx, hy - 4, 4, 4, S.win); g.globalAlpha = 1; }
        var smk = sec % 4; g.globalAlpha = 0.7; dot(hx + 5 + (smk > 1 ? 1 : 0), hy - 10 - smk, ph === 'night' ? '#5A6AA8' : '#FFFFFF'); if (smk > 0) dot(hx + 5, hy - 9 - smk + 1, ph === 'night' ? '#5A6AA8' : '#FFFFFF'); g.globalAlpha = 1;
        var tx = Math.round(C * 0.2), ty = gy + 3 - Math.round(1.6 * Math.sin(tx * 0.11 + 4) + 1.1 * Math.sin(tx * 0.29)), leaf = ph === 'night' ? '#0E2A3A' : ph === 'day' ? '#2F8A4A' : '#3B2A5A', leaf2 = ph === 'night' ? '#163A4A' : ph === 'day' ? '#4DB565' : '#553C78';
        box(tx, ty - 3, 1, 4, ph === 'day' ? '#7A5230' : '#1E1730');
        box(tx - 2, ty - 6, 5, 3, leaf); box(tx - 1, ty - 7, 3, 1, leaf); box(tx - 1, ty - 6, 2, 1, leaf2); dot(tx - 2, ty - 5, leaf2);
        // 時間（外框描邊，疊在任何背景上都看得清楚）
        var t = hm(d, ctx.cfg.h24), scl = L.scl, tx0 = L.tx0, ty0 = L.ty0;
        var blink = isLive(ctx) && sec % 2 === 1;
        outlined(function (dx, dy, c) {
          glyph5(Math.floor(t[0] / 10), tx0 + dx, ty0 + dy, scl, c); glyph5(t[0] % 10, tx0 + 6 * scl + dx, ty0 + dy, scl, c);
          if (!blink || c !== S.txt) { g.fillStyle = c; g.fillRect(tx0 + 12 * scl + dx, ty0 + 2 * scl + dy, scl, scl); g.fillRect(tx0 + 12 * scl + dx, ty0 + 4 * scl + dy, scl, scl); }
          glyph5(Math.floor(t[1] / 10), tx0 + 14 * scl + dx, ty0 + dy, scl, c); glyph5(t[1] % 10, tx0 + 20 * scl + dx, ty0 + dy, scl, c);
        }, S.txt, S.sh);
        if (L.date) {
          var ds = p2(d.getMonth() + 1) + '/' + p2(d.getDate()) + (L.wk ? ' ' + PXWK[d.getDay()] : ''), dw = ds.length * 4 - 1, dx0 = L.mode === 'B' ? tx0 + 1 : Math.floor((C - dw) / 2), dy0 = ty0 + 7 * scl + 3;
          text3(ds, dx0 + 1, dy0 + 1, S.sh); text3(ds, dx0, dy0, ph === 'day' ? '#FFFFFF' : '#FFE9A8');
        }
      }
      function sync() { layout(); draw(Date.now()); }
      sync();
      return { update: function (c) { ctx = c; sync(); }, tick: function (now) { draw(now); } };
    }
  });
  CSS.push('.xt-px{background:#0B1033}.xt-px canvas{position:absolute;image-rendering:crisp-edges;image-rendering:pixelated}');

  // =====================================================================
  //  5. petalclock 花瓣時鐘
  // =====================================================================
  var PETAL_PAL = {
    sakura: ['#FFE1EA', '#FF9DBC', '#E8588C'], sun: ['#FFF0BF', '#FFC25A', '#F08A1C'],
    iris: ['#E6DEFF', '#A996FF', '#6C52DE'], mint: ['#D9FAEC', '#73E0B4', '#2BA87E']
  };
  var PETAL_D = 'M0 -25C-15 -40 -17.5 -66 0 -91C17.5 -66 15 -40 0 -25Z';
  X.reg('petalclock', {
    name: '花瓣時鐘', cat: 'time', size: 'S', mat: 'none',
    desc: '十二片花瓣隨著小時一片片綻放，中心是現在的時間，偶爾有花瓣飄落',
    cfg: { pal: 'sakura', h24: true, fall: true },
    fields: [['pal', 'choice', '花色', 'xt_petal'], ['h24', 'bool', '24 小時制'], ['fall', 'bool', '花瓣飄落']],
    opts: { xt_petal: [['sakura', '櫻花粉'], ['sun', '向日橘'], ['iris', '鳶尾紫'], ['mint', '薄荷綠'], ['theme', '跟隨主題色']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-pt'), id = uid('p'), petals = [], tEl = null, wEl = null, lastKey = '', lastH = -1, nextFall = 0, pal = null, anims = [];
      el.appendChild(root);
      function build() {
        X.clear(root); petals = [];
        pal = PETAL_PAL[ctx.cfg.pal] || [X.mix(ctx.color, '#FFFFFF', 0.62), ctx.color, X.mix(ctx.color, '#3A1050', 0.35)];
        var o = [], i, a;
        o.push('<defs><linearGradient id="' + id + 'b" gradientUnits="userSpaceOnUse" x1="0" y1="-25" x2="0" y2="-91"><stop offset="0" stop-color="' + pal[2] + '"/><stop offset=".45" stop-color="' + pal[1] + '"/><stop offset="1" stop-color="' + pal[0] + '"/></linearGradient>',
          '<radialGradient id="' + id + 'c" cx=".4" cy=".34"><stop offset="0" stop-color="#FFFDF2"/><stop offset=".7" stop-color="#FFF0C2"/><stop offset="1" stop-color="#F3CF7A"/></radialGradient>',
          '<radialGradient id="' + id + 'h"><stop offset=".55" stop-color="' + pal[1] + '" stop-opacity="' + (ctx.light ? 0.2 : 0.24) + '"/><stop offset="1" stop-color="' + pal[1] + '" stop-opacity="0"/></radialGradient></defs>',
          '<circle r="100" fill="url(#' + id + 'h)"/>');
        for (i = 0; i < 3; i++) o.push('<g transform="rotate(' + (i * 120 + 45) + ') scale(.84)"><path d="M0 -30C-12 -50 -10 -78 0 -97C10 -78 12 -50 0 -30Z" fill="#5DBB7A"/><path d="M0 -34V-90" stroke="#3E9A5C" stroke-width="1.2" fill="none"/></g>');
        for (i = 1; i <= 12; i++) o.push('<g class="xt-pt-p" data-k="' + i + '"><path class="xt-pt-bud" d="' + PETAL_D + '" fill="' + (ctx.light ? X.rgba(pal[1], 0.22) : 'rgba(255,255,255,.16)') + '" stroke="' + pal[1] + '" stroke-opacity=".8" stroke-width="2.2"/><g class="xt-pt-col"><path d="' + PETAL_D + '" fill="url(#' + id + 'b)" stroke="' + pal[2] + '" stroke-opacity=".55" stroke-width=".8"/><path d="M0 -34C-1.5 -52 -1 -70 0 -82" stroke="#fff" stroke-opacity=".5" stroke-width="1.1" fill="none" stroke-linecap="round"/></g></g>');
        o.push('<circle r="30.5" fill="#000" fill-opacity=".16" cy="1.6"/><circle r="29.5" fill="url(#' + id + 'c)" stroke="#E0B45A" stroke-width="1"/>');
        for (i = 0; i < 18; i++) { a = i / 18 * TAU; o.push('<circle cx="' + (25.4 * Math.cos(a)).toFixed(2) + '" cy="' + (25.4 * Math.sin(a)).toFixed(2) + '" r="1.35" fill="#E8A53A"/>'); }
        o.push('<text class="xt-pt-t" y="-1" text-anchor="middle" dominant-baseline="central" font-size="16.5" font-weight="800" fill="#5A3A1E"></text>',
          '<text class="xt-pt-w" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="7.6" font-weight="700" fill="#A67A3C" letter-spacing="1"></text>');
        var svg = s('svg', { viewBox: '-102 -102 204 204', width: '100%', height: '100%', html: o.join('') });
        root.appendChild(svg);
        petals = Array.prototype.slice.call(svg.querySelectorAll('.xt-pt-p'));
        tEl = svg.querySelector('.xt-pt-t'); wEl = svg.querySelector('.xt-pt-w');
        lastH = -1;
      }
      function show(now) {
        var d = new Date(now), hr = d.getHours() % 12 || 12, f = (d.getMinutes() + d.getSeconds() / 60) / 60, i, k, b;
        for (i = 0; i < petals.length; i++) {
          k = i + 1; b = k < hr ? 1 : k === hr ? 0.12 + 0.88 * f : 0;
          var key = b.toFixed(2);
          if (petals[i]._b === key) continue;
          petals[i]._b = key;
          petals[i].style.transform = 'rotate(' + k * 30 + 'deg) scale(' + (0.56 + 0.44 * b).toFixed(3) + ',' + (0.7 + 0.3 * b).toFixed(3) + ')';
          petals[i].lastChild.style.opacity = b ? (0.35 + 0.65 * b).toFixed(2) : '0';
          petals[i].firstChild.style.opacity = b >= 1 ? '0' : '1';
        }
        var t = hm(d, ctx.cfg.h24), txt = p2(t[0]) + ':' + p2(t[1]);
        if (tEl.textContent !== txt) tEl.textContent = txt;
        txt = ctx.cfg.h24 ? '週' + WK[d.getDay()] : (d.getHours() < 12 ? '上午' : '下午');
        if (wEl.textContent !== txt) wEl.textContent = txt;
        if (lastH >= 0 && lastH !== hr && isLive(ctx)) { for (i = 0; i < (hr === 1 ? 6 : 2); i++) drop(i * 260); }
        lastH = hr;
      }
      /** 一片飄落的花瓣（Web Animations，動完自己移除） */
      function drop(delay) {
        if (!ctx.cfg.fall || still(ctx) || X.paused || !root.animate || anims.length > 8) return;
        var S = Math.min(ctx.w, ctx.h), a = Math.random() * TAU, r = S * (0.2 + Math.random() * 0.22), x0 = ctx.w / 2 + r * Math.cos(a), y0 = ctx.h / 2 + r * Math.sin(a) * 0.8;
        var sz = Math.max(9, S * 0.085), n = h('div.xt-pt-f', { style: { width: sz + 'px', height: sz * 1.5 + 'px', left: (x0 - sz / 2) + 'px', top: (y0 - sz * 0.75) + 'px' } });
        n.appendChild(s('svg', { viewBox: '-18 -92 36 68', width: '100%', height: '100%' }, s('path', { d: PETAL_D, fill: pal[1], stroke: pal[2], 'stroke-opacity': 0.4 })));
        root.appendChild(n);
        var dx = (Math.random() - 0.5) * S * 0.5, dy = ctx.h - y0 + sz * 2, r0 = Math.random() * 360, an;
        an = n.animate([
          { transform: 'translate(0,0) rotate(' + r0 + 'deg)', opacity: 0 },
          { transform: 'translate(' + dx * 0.25 + 'px,' + dy * 0.12 + 'px) rotate(' + (r0 + 50) + 'deg)', opacity: 1, offset: 0.12 },
          { transform: 'translate(' + dx * 0.9 + 'px,' + dy * 0.5 + 'px) rotate(' + (r0 + 190) + 'deg)', opacity: 1, offset: 0.55 },
          { transform: 'translate(' + dx * 0.55 + 'px,' + dy + 'px) rotate(' + (r0 + 330) + 'deg)', opacity: 0 }
        ], { duration: 4200 + Math.random() * 1800, delay: delay || 0, easing: 'cubic-bezier(.35,.05,.6,1)', fill: 'both' });
        anims.push(an);
        an.onfinish = an.oncancel = function () { var i = anims.indexOf(an); if (i >= 0) anims.splice(i, 1); if (n.parentNode) n.parentNode.removeChild(n); };
      }
      function sync() {
        var key = [ctx.cfg.pal, ctx.color, ctx.light].join('|');
        root.classList.toggle('xt-still', still(ctx));
        if (key !== lastKey) { lastKey = key; build(); }
        show(Date.now());
      }
      sync();
      nextFall = Date.now() + 5000;
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function (now) { show(now); if (now >= nextFall) { nextFall = now + 14000 + Math.random() * 16000; drop(0); } },
        pause: function (v) { anims.forEach(function (a) { try { if (v) a.pause(); else a.play(); } catch (e) {} }); },
        destroy: function () { anims.slice().forEach(function (a) { try { a.cancel(); } catch (e) {} }); }
      };
    }
  });
  CSS.push(
    '.xt-pt>svg{position:absolute;inset:0;width:100%;height:100%}',
    '.xt-pt-p{transform-origin:0 0;transition:transform 1.4s cubic-bezier(.3,1.3,.5,1)}',
    '.xt-pt-col,.xt-pt-bud{transition:opacity 1.2s ease}',
    '.xt-pt-t{font-variant-numeric:tabular-nums}',
    '.xt-pt-f{position:absolute;pointer-events:none;will-change:transform,opacity}'
  );

  // =====================================================================
  //  6. hourglass 沙漏
  //     狀態全部存在設定裡：run＋endAt（進行中）、left（暫停時剩下的毫秒）、done（漏完）、dur（這一輪的總長）
  // =====================================================================
  var HG_SAND = { gold: ['#FBE3A0', '#E8B24A', '#B67A1E'], pink: ['#FFD9E4', '#FF9DB8', '#D9668A'], blue: ['#D6F1FF', '#7CC8F5', '#3B8FC8'], white: ['#FFFFFF', '#EDE6D8', '#BFB49C'] };
  var HG_TOP = 'M31 22C25 56 52 80 56.5 100L63.5 100C68 80 95 56 89 22Z', HG_BOT = 'M56.5 100C52 120 25 144 31 178L89 178C95 144 68 120 63.5 100Z';
  function hgFmt(ms) { var sc = Math.max(0, Math.ceil(ms / 1000)), hr = Math.floor(sc / 3600), m = Math.floor(sc % 3600 / 60); return (hr ? hr + ':' : '') + p2(m) + ':' + p2(sc % 60); }
  X.reg('hourglass', {
    name: '沙漏', cat: 'time', size: 'T', mat: 'none',
    desc: '設定幾分鐘，點一下開始或暫停、長按重來；時間到會提醒',
    cfg: { min: 5, sand: 'gold', snd: true, run: false, endAt: 0, left: 0, done: false, dur: 0 },
    fields: [['min', 'num', '分鐘數', [1, 180]], ['sand', 'choice', '沙子顏色', 'xt_sand'], ['snd', 'bool', '時間到響一聲']],
    opts: { xt_sand: [['gold', '金沙'], ['pink', '粉沙'], ['blue', '藍沙'], ['white', '白沙'], ['theme', '跟隨主題色']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-hg'), id = uid('h'), R = {}, lastKey = '', lpT = 0, lpFired = false, flipT = 0, sawRun = false;
      el.appendChild(root);
      function total() { return clamp(ctx.cfg.min, 1, 180) * 60000; }
      /** 現在的狀態：{ st: idle|run|pause|done, left, dur } */
      function state(now) {
        var c = ctx.cfg;
        if (c.run && c.endAt > 0) { var l = c.endAt - now; return l <= 0 ? { st: 'done', left: 0, dur: c.dur || total(), over: -l } : { st: 'run', left: l, dur: c.dur || total() }; }
        if (c.done) return { st: 'done', left: 0, dur: c.dur || total(), over: 1e9 };
        if (c.left > 0) return { st: 'pause', left: c.left, dur: Math.max(c.left, c.dur || total()) };
        return { st: 'idle', left: total(), dur: total() };
      }
      function build() {
        X.clear(root);
        var sand = HG_SAND[ctx.cfg.sand] || [X.mix(ctx.color, '#FFFFFF', 0.5), ctx.color, X.mix(ctx.color, '#201040', 0.35)];
        var gl = ctx.light ? ['rgba(255,255,255,.5)', 'rgba(90,100,130,.55)'] : ['rgba(255,255,255,.1)', 'rgba(255,255,255,.62)'];
        var o = [];
        o.push('<defs><clipPath id="' + id + 't"><path d="' + HG_TOP + '"/></clipPath><clipPath id="' + id + 'b"><path d="' + HG_BOT + '"/></clipPath>',
          '<linearGradient id="' + id + 's" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + sand[2] + '"/><stop offset=".35" stop-color="' + sand[1] + '"/><stop offset=".62" stop-color="' + sand[0] + '"/><stop offset="1" stop-color="' + sand[2] + '"/></linearGradient>',
          '<linearGradient id="' + id + 'w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C08A54"/><stop offset=".5" stop-color="#8A5630"/><stop offset="1" stop-color="#5E3719"/></linearGradient>',
          '<linearGradient id="' + id + 'm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8A6420"/><stop offset=".4" stop-color="#F7E3A1"/><stop offset="1" stop-color="#A67C2C"/></linearGradient></defs>');
        o.push('<ellipse cx="60" cy="194" rx="44" ry="4.5" fill="#000" fill-opacity=".28"/>');
        [22.5, 97.5].forEach(function (x) { o.push('<rect x="' + (x - 1.8) + '" y="18" width="3.6" height="164" rx="1.8" fill="url(#' + id + 'm)"/><ellipse cx="' + x + '" cy="62" rx="3.2" ry="4.2" fill="url(#' + id + 'm)"/><ellipse cx="' + x + '" cy="100" rx="3.6" ry="5" fill="url(#' + id + 'm)"/><ellipse cx="' + x + '" cy="138" rx="3.2" ry="4.2" fill="url(#' + id + 'm)"/>'); });
        o.push('<path d="' + HG_TOP + '" fill="' + gl[0] + '"/><path d="' + HG_BOT + '" fill="' + gl[0] + '"/>',
          '<g clip-path="url(#' + id + 't)"><path class="xt-hg-st" d="M20 0Q60 0 100 0V110H20Z" fill="url(#' + id + 's)"/></g>',
          '<g clip-path="url(#' + id + 'b)"><path class="xt-hg-fl" d="M60 99V178" stroke="' + sand[1] + '" stroke-width="1.7" stroke-dasharray="2.4 2.2" fill="none"/><path class="xt-hg-sb" d="M20 0Q60 -14 100 0V90H20Z" fill="url(#' + id + 's)"/></g>',
          '<path d="' + HG_TOP + '" fill="none" stroke="' + gl[1] + '" stroke-width="1.6" stroke-linejoin="round"/><path d="' + HG_BOT + '" fill="none" stroke="' + gl[1] + '" stroke-width="1.6" stroke-linejoin="round"/>',
          '<path d="M36.5 30C34 50 44 66 50.5 78" fill="none" stroke="#fff" stroke-opacity="' + (ctx.light ? 0.8 : 0.5) + '" stroke-width="2.2" stroke-linecap="round"/><path d="M37 168C34 151 44 135 50 124" fill="none" stroke="#fff" stroke-opacity="' + (ctx.light ? 0.6 : 0.3) + '" stroke-width="1.8" stroke-linecap="round"/>',
          '<path d="M82 34C83 46 78 58 73 66" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.2" stroke-linecap="round"/>',
          '<rect x="53.5" y="97" width="13" height="6" rx="2.2" fill="url(#' + id + 'm)" stroke="#5A3F0E" stroke-width=".4"/>');
        [[8, 0], [180, 1]].forEach(function (p) {
          o.push('<rect x="13" y="' + p[0] + '" width="94" height="12" rx="5" fill="url(#' + id + 'w)" stroke="#3E2410" stroke-width=".6"/>',
            '<rect x="16" y="' + (p[0] + (p[1] ? 0.8 : 9.4)) + '" width="88" height="1.8" rx=".9" fill="url(#' + id + 'm)"/>',
            '<path d="M19 ' + (p[0] + 4) + 'H101" stroke="#fff" stroke-opacity=".18" stroke-width="1" stroke-linecap="round"/>');
        });
        var svg = s('svg', { viewBox: '4 2 112 198', html: o.join(''), preserveAspectRatio: 'xMidYMid meet' });
        R.glass = h('button.xt-hg-glass', { 'aria-label': '沙漏：點一下開始或暫停，長按重來' }, svg);
        R.top = svg.querySelector('.xt-hg-st'); R.bot = svg.querySelector('.xt-hg-sb'); R.flow = svg.querySelector('.xt-hg-fl');
        R.time = h('div.xt-hg-time.csx-num'); R.hint = h('div.xt-hg-hint');
        R.b1 = h('button.csx-ib', { onClick: function () { act('b1'); } }); R.b2 = h('button.csx-ib.pri', { onClick: function () { act('b2'); } }); R.b3 = h('button.csx-ib', { onClick: function () { act('b3'); } });
        R.ctl = h('div.xt-hg-ctl', R.b1, R.b2, R.b3);
        var row = ctx.h < 250, S = row ? ctx.h : ctx.w;
        root.classList.toggle('row', row);
        root.style.setProperty('--tf', Math.round(clamp((row ? Math.min(ctx.w - ctx.h * 0.56, ctx.h) : ctx.w) * 0.2, 17, 34)) + 'px');
        root.style.setProperty('--bs', Math.round(clamp(S * 0.17, 24, 32)) + 'px');
        root.appendChild(R.glass); root.appendChild(h('div.xt-hg-side', R.time, R.hint, R.ctl));
        R.glass.addEventListener('pointerdown', function () { lpFired = false; clearTimeout(lpT); lpT = setTimeout(function () { lpFired = true; reset(); }, 650); });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { R.glass.addEventListener(ev, function () { clearTimeout(lpT); }); });
        R.glass.addEventListener('click', function () { if (lpFired) { lpFired = false; return; } toggle(); });
      }
      function setBtn(b, ic, label, show) { X.clear(b); b.style.display = show ? '' : 'none'; if (!show) return; b.appendChild(ic); b.setAttribute('aria-label', label); }
      function paint(now) {
        var S = state(now), f = clamp(S.left / S.dur, 0, 1), demo = ctx.mode === 'demo' && S.st === 'idle';
        if (demo) f = 0.58;
        var running = S.st === 'run' || demo, q = 1 - f, yt = 100 - 71 * Math.pow(f, 0.55), yb = 178 - 56 * Math.pow(q, 0.7), peak = q <= 0 ? 0 : (running ? 14 : 8) * Math.min(1, q * 8 + 0.3);
        root.classList.toggle('run', S.st === 'run');
        root.setAttribute('data-s', S.st);
        R.top.style.transform = 'translateY(' + yt.toFixed(2) + 'px)';
        R.top.setAttribute('d', 'M20 0Q60 ' + (running && f > 0.02 ? 9 : 0) + ' 100 0V110H20Z');
        R.bot.style.transform = 'translateY(' + (q <= 0 ? 190 : yb).toFixed(2) + 'px)';
        R.bot.setAttribute('d', 'M20 0Q60 ' + (-peak * 2).toFixed(1) + ' 100 0V90H20Z');
        R.flow.style.display = running && f > 0 ? '' : 'none';
        R.flow.setAttribute('d', 'M60 99V' + Math.min(178, yb - peak + 3).toFixed(1));
        var txt = S.st === 'done' ? '00:00' : hgFmt(S.left);
        if (R.time.textContent !== txt) R.time.textContent = txt;
        txt = S.st === 'idle' ? '點一下開始' : S.st === 'run' ? '沙子正在落下' : S.st === 'pause' ? '已暫停' : '時間到';
        if (R.hint.textContent !== txt) R.hint.textContent = txt;
        if (R._st !== S.st) {
          R._st = S.st;
          setBtn(R.b1, S.st === 'idle' ? X.icon(I.minus, 15) : X.icon(I.reset, 15), S.st === 'idle' ? '少一點' : '重來', true);
          setBtn(R.b2, sol(S.st === 'run' ? I.pause : I.play, 15), S.st === 'run' ? '暫停' : '開始', S.st !== 'done');
          setBtn(R.b3, X.icon(I.plus, 15), '多一點', S.st === 'idle');
          R.ctl.classList.toggle('one', S.st === 'done');
        }
        return S;
      }
      function finish(S, loud) {
        ctx.set({ run: false, endAt: 0, left: 0, done: true });
        if (loud) { ctx.toast('沙漏的時間到了'); if (ctx.cfg.snd) chime(acIf()); }
      }
      function toggle() {
        if (!isLive(ctx)) return;
        var now = Date.now(), S = state(now);
        if (ctx.cfg.snd) acGet();
        if (S.st === 'idle') { sawRun = true; ctx.set({ run: true, endAt: now + total(), left: 0, done: false, dur: total() }); }
        else if (S.st === 'run') ctx.set({ run: false, endAt: 0, left: Math.max(1, Math.round(S.left)) });
        else if (S.st === 'pause') { sawRun = true; ctx.set({ run: true, endAt: now + S.left, left: 0, done: false }); }
        else reset();
      }
      function reset() {
        if (!isLive(ctx)) return;
        clearTimeout(flipT);
        if (!X.reduced()) { root.classList.add('flip'); flipT = setTimeout(function () { root.classList.remove('flip'); }, 620); }
        sawRun = false;
        ctx.set({ run: false, endAt: 0, left: 0, done: false, dur: 0 });
      }
      function act(b) {
        var S = state(Date.now());
        if (b === 'b2') { toggle(); return; }
        if (S.st !== 'idle') { if (b === 'b1') reset(); return; }
        var m = clamp(ctx.cfg.min, 1, 180), stp = m >= 60 ? 15 : m >= 10 ? 5 : 1;
        if (b === 'b1') m = m - (m > 60 ? 15 : m > 10 ? 5 : 1); else m = m + stp;
        ctx.set({ min: clamp(m, 1, 180) });
      }
      function sync() {
        var key = [ctx.w, ctx.h, ctx.cfg.sand, ctx.color, ctx.light].join('|');
        root.classList.toggle('xt-still', still(ctx));
        if (key !== lastKey) { lastKey = key; R = {}; build(); }
        var S = paint(Date.now());
        if (S.st === 'run') sawRun = true;
        if (S.st === 'done' && ctx.cfg.run && isLive(ctx)) finish(S, S.over < 4000);   // 離開期間漏完的：安靜地標成完成
      }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function (now) { var S = paint(now); if (S.st === 'done' && ctx.cfg.run) finish(S, sawRun || S.over < 4000); },
        pause: function (v) { root.classList.toggle('xt-paused', !!v); },
        destroy: function () { clearTimeout(lpT); clearTimeout(flipT); }
      };
    }
  });
  CSS.push(
    '.xt-hg{display:flex;flex-direction:column;align-items:center;padding:8px 8px 10px;gap:2px}',
    '.xt-hg.row{flex-direction:row;padding:8px 10px 8px 6px;gap:4px}',
    '.xt-hg-glass{flex:1;min-height:0;min-width:0;width:100%;display:flex;align-items:center;justify-content:center;transform-origin:50% 50%}',
    '.xt-hg.row .xt-hg-glass{flex:none;width:46%;height:100%}',
    '.xt-hg-glass svg{width:100%;height:100%;overflow:visible}',
    '.xt-hg .xt-hg-glass:active{transform:scale(.98)}',
    '.xt-hg.flip .xt-hg-glass{animation:xt-hg-flip .6s cubic-bezier(.5,0,.3,1)}',
    '@keyframes xt-hg-flip{from{transform:rotate(-180deg)}to{transform:rotate(0)}}',
    '.xt-hg.run .xt-hg-st,.xt-hg.run .xt-hg-sb{transition:transform 1s linear}',
    '.xt-hg-fl{animation:xt-hg-fall .22s linear infinite}',
    '@keyframes xt-hg-fall{to{stroke-dashoffset:-4.6}}',
    '.xt-hg-side{flex:none;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}',
    '.xt-hg.row .xt-hg-side{flex:1;justify-content:center;gap:5px}',
    '.xt-hg-time{font-size:var(--tf,26px);font-weight:800;line-height:1.05;letter-spacing:.02em;text-shadow:0 1px 8px rgba(0,0,0,.18)}',
    '.xt-hg[data-s="done"] .xt-hg-hint{background:var(--c);color:#1B1630;padding:1px 9px;border-radius:9px}',
    '.xt-hg-hint{font-size:.8em;font-weight:700;color:var(--ink2);white-space:nowrap}',
    '.xt-hg-ctl{display:flex;gap:7px;margin-top:3px;justify-content:center}',
    '.xt-hg-ctl .csx-ib{width:var(--bs,30px);height:var(--bs,30px)}',
    '.xt-hg-ctl.one .csx-ib:first-child{background:var(--c);color:#1B1630;box-shadow:0 6px 14px -6px var(--c)}'
  );

  // =====================================================================
  //  7. anniv 紀念日（正數第 N 天＋下一個里程碑）
  // =====================================================================
  var AN_ICON = {
    heart: 'M12 20.6s-7.6-4.7-7.6-10.2A4.4 4.4 0 0 1 12 7.7a4.4 4.4 0 0 1 7.6 2.7c0 5.5-7.6 10.2-7.6 10.2z',
    star: 'M12 3.4l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9L3.4 9.7l6-.8z',
    ring: 'M9.4 3.5h5.2l1.6 2.6-2.5 2.3a6.3 6.3 0 1 1-3.4 0L7.8 6.1zM12 10.6a3.9 3.9 0 1 0 0 7.8 3.9 3.9 0 0 0 0-7.8z',
    sprout: 'M11 21v-6.2C7 15 4.2 12.6 4 8.5c4-.2 6.6 1.7 7.3 4.9C11.8 8.6 14.9 5.8 20 6c.2 5-2.7 8.2-7 8.6V21z'
  };
  function anCalc(startKey, first, today) {
    var s0 = X.parseDay(startKey);
    if (!s0) return null;
    var diff = dayDiff(s0, today), off = first ? 1 : 0, n = diff + off, ms = [], k, i;
    if (diff < 0) return { future: true, n: -diff };
    for (k = 100; k <= n + 1100; k += 100) ms.push([k, '第 ' + k + ' 天', 0]);
    ms.push([520, '第 520 天', 0], [1314, '第 1314 天', 0]);
    for (k = 1; k <= 150; k++) { var dn = dayDiff(s0, new Date(s0.getFullYear() + k, s0.getMonth(), s0.getDate())) + off; ms.push([dn, k + ' 週年', 1]); if (dn > n + 800) break; }
    ms.sort(function (a, b) { return a[0] - b[0] || b[2] - a[2]; });
    var prev = off, next = null, hit = null;
    for (i = 0; i < ms.length; i++) {
      if (ms[i][0] === n && !hit) hit = ms[i];
      if (ms[i][0] <= n) prev = ms[i][0]; else { next = ms[i]; break; }
    }
    return { n: n, hit: hit ? hit[1] : '', next: next ? next[1] : '', left: next ? next[0] - n : 0, pct: next ? clamp((n - prev) / Math.max(1, next[0] - prev), 0, 1) : 1 };
  }
  X.reg('anniv', {
    name: '紀念日', cat: 'time', size: 'S',
    desc: '在一起、認識的第幾天，還有下一個整數里程碑',
    cfg: { name: '在一起', start: '2025-05-20', icon: 'heart', first: true },
    fields: [['name', 'text', '名稱'], ['start', 'date', '從哪一天開始'], ['icon', 'choice', '圖示', 'xt_anicon'], ['first', 'bool', '開始那天算第 1 天']],
    opts: { xt_anicon: [['heart', '愛心'], ['star', '星星'], ['ring', '戒指'], ['sprout', '小芽']] },
    mount: function (el, ctx) {
      var root = h('div.xt.xt-an'), lastDay = '';
      el.appendChild(root);
      function render() {
        X.clear(root);
        var today = new Date(), r = anCalc(ctx.cfg.start, ctx.cfg.first, today), u = Math.min(ctx.w, ctx.h), wide = ctx.w >= 300 && ctx.w > ctx.h * 1.5;
        var ic = AN_ICON[ctx.cfg.icon] || AN_ICON.heart, c2 = ctx.light ? X.mix(ctx.color, ctx.ink, 0.42) : X.mix(ctx.color, '#FFFFFF', 0.12);
        lastDay = X.dayKey(today);
        root.style.setProperty('--a2', c2);
        root.classList.toggle('wide', wide);
        root.appendChild(s('svg', { class: 'xt-an-deco', viewBox: '0 0 24 24', 'aria-hidden': 'true', style: 'width:' + Math.round(u * 0.78) + 'px;height:' + Math.round(u * 0.78) + 'px' }, s('path', { d: ic, fill: 'currentColor', 'fill-rule': 'evenodd' })));
        var name = String(ctx.cfg.name || '紀念日').slice(0, 14);
        root.appendChild(h('div.xt-an-hd', h('span.xt-an-ic', s('svg', { viewBox: '0 0 24 24', width: 13, height: 13 }, s('path', { d: ic, fill: 'currentColor', 'fill-rule': 'evenodd' }))), h('b', name)));
        if (!r) { root.appendChild(h('div.csx-empty', '到「內容」選一個開始的日子')); return; }
        var digits = String(r.n).length, fs = Math.min(u * 0.4, (ctx.w - (wide ? ctx.w * 0.5 : 26) - 34) / (digits * 0.6), ctx.h * 0.42);
        root.appendChild(h('div.xt-an-mid', h('div.xt-an-n', h('small', r.future ? '還有' : '第'), h('b.csx-num', { style: { fontSize: Math.round(fs) + 'px' } }, String(r.n)), h('small', '天'))));
        var s0 = X.parseDay(ctx.cfg.start);
        root.appendChild(h('div.xt-an-since', s0.getFullYear() + '.' + p2(s0.getMonth() + 1) + '.' + p2(s0.getDate()) + (r.future ? ' 開始' : ' 起')));
        if (r.future) return;
        var foot = h('div.xt-an-ft');
        if (r.hit) foot.appendChild(h('div.xt-an-hit', sol(AN_ICON.star, 11), '今天是' + r.hit.replace(/\s/g, '')));
        else if (r.next) {
          foot.appendChild(h('div.xt-an-row', h('span', r.next.replace(/\s/g, '')), h('span.csx-num', '還有 ' + r.left + ' 天')));
          foot.appendChild(h('div.xt-an-bar', h('i', { style: { width: Math.max(4, r.pct * 100).toFixed(1) + '%' } })));
        }
        root.appendChild(foot);
      }
      render();
      return { update: function (c) { ctx = c; render(); }, tick: function (now) { if (X.dayKey(now) !== lastDay) render(); } };
    }
  });
  CSS.push(
    '.xt-an{display:flex;flex-direction:column;padding:13px 14px 12px;gap:1px}',
    '.xt-an-deco{position:absolute;right:-16%;bottom:-20%;color:var(--c);opacity:.16;transform:rotate(-14deg);pointer-events:none}',
    '.xt-an-hd{display:flex;align-items:center;gap:6px;font-size:.92em;font-weight:800;letter-spacing:.06em;min-width:0;position:relative}',
    '.xt-an-hd b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xt-an-ic{display:inline-flex;flex:none;width:22px;height:22px;border-radius:8px;align-items:center;justify-content:center;background:var(--c);color:#1B1630;box-shadow:0 4px 10px -4px var(--c)}',
    '.xt-an-mid{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;position:relative;padding-top:2px}','.xt-an-n{display:flex;align-items:baseline;gap:5px}',
    '.xt-an-mid b{font-weight:900;line-height:1;letter-spacing:-.02em;background:linear-gradient(180deg,var(--ink) 38%,var(--a2,var(--c)));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent}',
    '.xt-an-mid small{font-size:.92em;font-weight:800;color:var(--ink2)}',
    '.xt-an-since{text-align:center;font-size:.76em;font-weight:700;letter-spacing:.08em;color:var(--ink2);position:relative;margin-top:-2px}',
    '.xt-an-ft{position:relative;margin-top:7px;display:flex;flex-direction:column;gap:4px}',
    '.xt-an-row{display:flex;justify-content:space-between;gap:6px;font-size:.78em;font-weight:800;white-space:nowrap}',
    '.xt-an-row span:last-child{color:var(--ink2)}',
    '.xt-an-bar{height:5px;border-radius:3px;background:color-mix(in srgb,var(--ink) 13%,transparent);overflow:hidden}',
    '.xt-an-bar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,var(--a2,var(--c)),var(--c))}',
    '.xt-an-hit{display:flex;align-items:center;justify-content:center;gap:4px;height:22px;border-radius:11px;font-size:.8em;font-weight:800;background:var(--c);color:#1B1630}',
    '.xt-an.wide{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr auto;column-gap:14px;align-items:center}',
    '.xt-an.wide .xt-an-hd{grid-column:1;grid-row:1}.xt-an.wide .xt-an-mid{grid-column:1;grid-row:2/4}.xt-an.wide .xt-an-since{grid-column:2;grid-row:1;text-align:right;margin:0}.xt-an.wide .xt-an-ft{grid-column:2;grid-row:2/4;align-self:center;min-width:0}'
  );

  // =====================================================================
  //  8. festival 節日倒數
  // =====================================================================
  /* 農曆節日的國曆日期（2026–2030；cny＝正月初一，除夕是前一天、元宵是後 14 天） */
  var LUNAR = {
    2026: { cny: [2, 17], dw: [6, 19], qx: [8, 19], zq: [9, 25] }, 2027: { cny: [2, 6], dw: [6, 9], qx: [8, 8], zq: [9, 15] },
    2028: { cny: [1, 26], dw: [5, 28], qx: [8, 26], zq: [10, 3] }, 2029: { cny: [2, 13], dw: [6, 16], qx: [8, 16], zq: [9, 22] },
    2030: { cny: [2, 3], dw: [6, 5], qx: [8, 5], zq: [9, 12] }, 2031: { cny: [1, 23] }
  };
  var FEST = [
    { k: 'newyear', n: '元旦', md: [1, 1], c: ['#FFC078', '#FF6F61'], sub: '新的一年第一天' },
    { k: 'eve', n: '除夕', lu: 'cny', add: -1, c: ['#FF8A6B', '#D93A3A'], sub: '圍爐守歲' },
    { k: 'cny', n: '春節', lu: 'cny', add: 0, c: ['#FF7A7A', '#C92C3C'], sub: '農曆正月初一' },
    { k: 'yx', n: '元宵節', lu: 'cny', add: 14, c: ['#B9A5FF', '#6E55E0'], sub: '正月十五吃湯圓' },
    { k: 'val', n: '情人節', md: [2, 14], c: ['#FF9DBC', '#F0457A'], sub: '西洋情人節' },
    { k: 'white', n: '白色情人節', md: [3, 14], c: ['#A9D8FF', '#5B9DF0'], sub: '回禮的日子' },
    { k: 'child', n: '兒童節', md: [4, 4], c: ['#8EE3C8', '#3DB6A0'], sub: '大人也可以過' },
    { k: 'mom', n: '母親節', mom: true, c: ['#FFB3C7', '#E8588C'], sub: '五月第二個星期日' },
    { k: 'dw', n: '端午節', lu: 'dw', add: 0, c: ['#A8E0A0', '#3E9A58'], sub: '農曆五月初五' },
    { k: 'dad', n: '父親節', md: [8, 8], c: ['#9CC0FF', '#3F6FD8'], sub: '八八節' },
    { k: 'qx', n: '七夕', lu: 'qx', add: 0, c: ['#8F8CF5', '#3A2F8A'], sub: '農曆七月初七' },
    { k: 'zq', n: '中秋節', lu: 'zq', add: 0, c: ['#6F86D8', '#27306E'], sub: '農曆八月十五' },
    { k: 'hallow', n: '萬聖節', md: [10, 31], c: ['#8A5BD8', '#2E1A5A'], sub: '不給糖就搗蛋' },
    { k: 'xmas', n: '聖誕節', md: [12, 25], c: ['#F26D6D', '#B5263A'], sub: '把禮物準備好' },
    { k: 'nye', n: '跨年', md: [12, 31], c: ['#5B6BE8', '#1B1F5E'], sub: '一起倒數' }
  ];
  function festStar(cx, cy, r, fill) {
    var d = '', i, a, rr;
    for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1); }
    return '<path d="' + d + 'Z" fill="' + fill + '"/>';
  }
  function festBurst(cx, cy, r, col) {
    var o = '', i, a;
    for (i = 0; i < 10; i++) { a = i / 10 * TAU + 0.2; o += '<path d="M' + (cx + r * 0.38 * Math.cos(a)).toFixed(1) + ' ' + (cy + r * 0.38 * Math.sin(a)).toFixed(1) + 'L' + (cx + r * 0.86 * Math.cos(a)).toFixed(1) + ' ' + (cy + r * 0.86 * Math.sin(a)).toFixed(1) + '" stroke="' + col + '" stroke-width="2.2" stroke-linecap="round"/><circle cx="' + (cx + r * Math.cos(a)).toFixed(1) + '" cy="' + (cy + r * Math.sin(a)).toFixed(1) + '" r="1.5" fill="#fff"/>'; }
    return o;
  }
  var FEST_ART = {
    newyear: '<circle cx="32" cy="38" r="13" fill="#FFE08A"/><path d="M32 13v7M13 21l5 5M51 21l-5 5M7 38h7M50 38h7" stroke="#FFE08A" stroke-width="3" stroke-linecap="round"/><path d="M2 44q15-9 30 0t30 0v20H2z" fill="#fff" fill-opacity=".9"/><path d="M2 52q15-8 30 0t30 0v12H2z" fill="#FFD9C2"/>',
    eve: '<rect x="13" y="13" width="38" height="38" rx="5" transform="rotate(45 32 32)" fill="#E23D3D" stroke="#FFD25A" stroke-width="2.5"/><text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-size="23" font-weight="900" fill="#FFD25A" font-family="inherit">福</text>',
    cny: '<path d="M32 5v8" stroke="#FFD25A" stroke-width="2.5" stroke-linecap="round"/><rect x="24" y="12" width="16" height="5" rx="2" fill="#FFD25A"/><ellipse cx="32" cy="32" rx="18.5" ry="15.5" fill="#FFE9E4"/><ellipse cx="32" cy="32" rx="17" ry="14" fill="#E23D3D"/><path d="M32 18v28M23.5 20q-6 12 0 24M40.5 20q6 12 0 24" stroke="#FF9A8A" stroke-width="1.6" fill="none"/><rect x="24" y="46.5" width="16" height="5" rx="2" fill="#FFD25A"/><path d="M28 52v6M32 52v9M36 52v6" stroke="#FFD25A" stroke-width="2.2" stroke-linecap="round"/>',
    yx: '<path d="M21 13q3-3.5 0-7M32 11q3-3.5 0-7M43 13q3-3.5 0-7" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" fill="none" stroke-linecap="round"/><circle cx="23" cy="29" r="8" fill="#fff"/><circle cx="40" cy="28" r="8.5" fill="#FFD3E0"/><circle cx="31.5" cy="23" r="7.5" fill="#FFF3C4"/><path d="M8 30h48q0 21-24 23Q8 51 8 30z" fill="#F4F0FF"/><path d="M8 30h48" stroke="#D9CCFF" stroke-width="3.2" stroke-linecap="round"/><path d="M25 56h14" stroke="#D9CCFF" stroke-width="3.2" stroke-linecap="round"/>',
    val: '<path d="M32 55S9 41.5 9 25a12 12 0 0 1 23-5 12 12 0 0 1 23 5c0 16.5-23 30-23 30z" fill="#fff"/><path d="M32 51S12.5 39 12.5 25.5a9 9 0 0 1 17.5-3l2 4 2-4a9 9 0 0 1 17.5 3C51.5 39 32 51 32 51z" fill="#FF5C8A"/><path d="M19 25a6 6 0 0 1 5.5-6" stroke="#fff" stroke-opacity=".8" stroke-width="3" fill="none" stroke-linecap="round"/>',
    white: '<rect x="12" y="27" width="40" height="28" rx="4" fill="#fff"/><rect x="8.5" y="18" width="47" height="11.5" rx="4" fill="#EAF4FF"/><rect x="28" y="18" width="8" height="37" fill="#5B9DF0"/><path d="M32 18.5c-4-11-17-10.5-15-3.5s11 4.5 15 3.5zM32 18.5c4-11 17-10.5 15-3.5s-11 4.5-15 3.5z" fill="#5B9DF0"/><circle cx="32" cy="18" r="3" fill="#8FC0FF"/>',
    child: '<path d="M21 38q3 10 11 21M43 36q-4 12-11 23M32 44v15" stroke="#fff" stroke-opacity=".85" stroke-width="1.7" fill="none"/><ellipse cx="21" cy="24" rx="11" ry="13.5" fill="#FF7A8A"/><ellipse cx="43" cy="22" rx="11" ry="13.5" fill="#6EC8FF"/><ellipse cx="32" cy="30" rx="11.5" ry="14" fill="#FFD25A"/><path d="M26.5 25a5.5 5.5 0 0 1 4.5-5" stroke="#fff" stroke-opacity=".85" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    mom: '<path d="M32 36v23" stroke="#3E9A5C" stroke-width="3.2" stroke-linecap="round"/><path d="M32 50c-8 0-12.5-4-13.5-10 7 0 12.5 3 13.5 10zM32 46c7 0 11-3 12-8-6 0-11 2-12 8z" fill="#5DBB7A"/><path d="M15 21l4.5 3.5.8-6.5 5.2 4 2-7.5 4.5 5.5 4.5-5.5 2 7.5 5.2-4 .8 6.5L49 21c1.5 11-6 18-17 18S13.5 32 15 21z" fill="#fff"/><path d="M19 24l3.5 2.5 1.5-5 4 3.5 4-5.5 4 5.5 4-3.5 1.5 5L45 24c.5 8-5 12.5-13 12.5S18.5 32 19 24z" fill="#FF6F91"/><path d="M25 28l3 2 4-4 4 4 3-2c0 4-3 6.5-7 6.5s-7-2.5-7-6.5z" fill="#FFB3C7"/>',
    dw: '<path d="M32 7L57 51q-25 10-50 0z" fill="#fff" fill-opacity=".95"/><path d="M32 12L52.5 49q-20.5 7.5-41 0z" fill="#5DAF62"/><path d="M32 12L43 51.5q-11 2.5-22 0z" fill="#86D08A"/><path d="M14 42q18 7 36 0M19 32.5q13 5 26 0" stroke="#F8E9B8" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M32 12q-3.5-3.5 0-6.5" stroke="#F8E9B8" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
    dad: '<path d="M25.5 7h13L35 17h-6z" fill="#fff"/><path d="M28.5 17h7l6.5 28-10 12-10-12z" fill="#fff"/><path d="M29.8 19h4.4l5.5 25.5L32 53.8l-7.7-9.3z" fill="#3F6FD8"/><path d="M27.5 29.5l10.5 6M26 39l13 7.5" stroke="#A9C8FF" stroke-width="2.6"/>',
    qx: '<path d="M11 48q21-27 42 0" stroke="#fff" stroke-opacity=".85" stroke-width="2.6" fill="none" stroke-dasharray=".1 6.5" stroke-linecap="round"/><path d="M37 6a14.5 14.5 0 1 0 9 23 11.5 11.5 0 0 1-9-23z" fill="#FFE08A"/>' + festStar(11, 50, 7.5, '#fff') + festStar(53, 50, 7.5, '#FFD3E0') + '<circle cx="14" cy="16" r="1.6" fill="#fff"/><circle cx="52" cy="20" r="1.3" fill="#fff"/><circle cx="24" cy="38" r="1.2" fill="#fff"/>',
    zq: '<circle cx="32" cy="29" r="22" fill="#FFF3C4"/><circle cx="32" cy="29" r="19.5" fill="#FFE08A"/><circle cx="23" cy="22" r="4.5" fill="#F3CB6A"/><circle cx="41" cy="33" r="5.5" fill="#F3CB6A"/><circle cx="38" cy="17" r="2.6" fill="#F3CB6A"/><path d="M24 47c0-6.5 3-10 6.5-10.5C30 31 30.3 25 32.3 25s2.2 6 1.5 11.8c3 .9 5.2 4 5.2 10.2z" fill="#fff"/><path d="M27.5 36.5c-1.5-4.5-2-9-.5-9.5s3 3.5 3.5 8.5z" fill="#fff"/><path d="M3 57a8 8 0 0 1 13.5-5 10 10 0 0 1 18 2 7 7 0 0 1 10 3z" fill="#fff" fill-opacity=".92"/>',
    hallow: '<path d="M32 17q1.5-8.5 8.5-10" stroke="#7FD08A" stroke-width="3.8" fill="none" stroke-linecap="round"/><ellipse cx="32" cy="37" rx="25" ry="19.5" fill="#FF9A3D"/><ellipse cx="32" cy="37" rx="13" ry="19.5" fill="#FFB866"/><path d="M18.5 31l6.5-6.5 3 7.5zM45.5 31L39 24.5 36 32z" fill="#3A1E0C"/><path d="M17 41q15 13 30 0l-4.3 1.2-3.2 4.3-3.2-3.3-4.3 4.3-4.3-4.3-3.2 3.3-3.2-4.3z" fill="#3A1E0C"/>',
    xmas: '<rect x="28" y="50" width="8" height="9.5" rx="1.5" fill="#8A5630"/><path d="M32 9L46 26.5h-6L52 40.5H42L56 54.5H8L22 40.5H12L24 26.5h-6z" fill="#fff" fill-opacity=".95"/><path d="M32 13.5L41.5 25h-5.5l11 13h-9l12 13.5H13.5L25.5 38h-9l11-13H22z" fill="#3FAE6A"/>' + festStar(32, 9, 6.5, '#FFD25A') + '<circle cx="27.5" cy="30" r="2.6" fill="#FF6B6B"/><circle cx="37.5" cy="37" r="2.6" fill="#FFD25A"/><circle cx="24.5" cy="46" r="2.6" fill="#7FC4FF"/><circle cx="41" cy="47.5" r="2.6" fill="#FF6B6B"/><circle cx="32" cy="43" r="2.2" fill="#fff"/>',
    nye: festBurst(22, 24, 15, '#FFD25A') + festBurst(44, 34, 12, '#FF8AC8') + festBurst(27, 49, 8, '#7FF6FF') + '<circle cx="50" cy="12" r="1.5" fill="#fff"/><circle cx="10" cy="44" r="1.3" fill="#fff"/><circle cx="54" cy="52" r="1.3" fill="#fff"/>'
  };
  function festList(today, lunar) {
    var out = [], Y = today.getFullYear(), y, t0 = day0(today).getTime();
    for (y = Y; y <= Y + 1; y++) FEST.forEach(function (f) {
      var d = null;
      if (f.md) d = new Date(y, f.md[0] - 1, f.md[1]);
      else if (f.mom) { d = new Date(y, 4, 1); d.setDate(1 + (7 - d.getDay()) % 7 + 7); }
      else if (f.lu && lunar && LUNAR[y] && LUNAR[y][f.lu]) d = new Date(y, LUNAR[y][f.lu][0] - 1, LUNAR[y][f.lu][1] + f.add);
      if (d && d.getTime() >= t0) out.push({ f: f, d: d, left: Math.round((d.getTime() - t0) / 86400000) });
    });
    out.sort(function (a, b) { return a.left - b.left; });
    return out.slice(0, 14);
  }
  X.reg('festival', {
    name: '節日倒數', cat: 'time', size: 'M',
    desc: '自動找到下一個節日，告訴你還有幾天；可以左右切換看之後的節日',
    cfg: { lunar: true },
    fields: [['lunar', 'bool', '包含農曆節日（春節、端午、七夕、中秋…）']],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-fs'), idx = 0, lastDay = '', list = [];
      el.appendChild(root);
      function go(d) { if (!list.length) return; idx = (idx + d + list.length) % list.length; render(); }
      function render() {
        var today = new Date();
        lastDay = X.dayKey(today);
        list = festList(today, ctx.cfg.lunar);
        X.clear(root);
        if (!list.length) { root.appendChild(h('div.csx-empty', '最近沒有節日')); return; }
        if (idx >= list.length) idx = 0;
        var it = list[idx], f = it.f, sm = ctx.w < 250, tall = !sm && ctx.h >= 270, tile = sm ? Math.round(clamp(Math.min(ctx.w - 86, ctx.h * 0.36), 36, 120)) : tall ? Math.round(Math.min(ctx.w - 26, ctx.h - 170)) : Math.round(Math.min(ctx.h - 22, ctx.w * 0.36));
        root.classList.toggle('sm', sm); root.classList.toggle('tall', tall);
        root.style.setProperty('--f1', f.c[0]); root.style.setProperty('--f2', f.c[1]);
        root.style.setProperty('--ts', tile + 'px');
        var art = h('div.xt-fs-art', s('svg', { viewBox: '0 0 64 64', width: '70%', height: '70%', html: FEST_ART[f.k] || '' }));
        var nav = h('div.xt-fs-nav', h('button.csx-ib', { 'aria-label': '上一個節日', onClick: function () { go(-1); } }, X.icon(I.left, 14, 2.4)), h('button.csx-ib', { 'aria-label': '下一個節日', onClick: function () { go(1); } }, X.icon(I.right, 14, 2.4)));
        var cd = it.left === 0 ? h('div.xt-fs-cd.now', h('b', '就是今天')) : it.left === 1 ? h('div.xt-fs-cd.now', h('b', '就是明天')) : h('div.xt-fs-cd', h('small', '還有'), h('b.csx-num', String(it.left)), h('small', '天'));
        var body = h('div.xt-fs-body',
          h('div.xt-fs-top', h('span.xt-fs-tag', idx === 0 ? '下一個節日' : '之後的節日 ' + (idx + 1) + '/' + list.length), sm ? null : nav),
          h('div.xt-fs-name', f.n),
          h('div.xt-fs-date', (it.d.getFullYear() !== today.getFullYear() ? it.d.getFullYear() + ' 年 ' : '') + (it.d.getMonth() + 1) + '月' + it.d.getDate() + '日 週' + WK[it.d.getDay()] + (sm ? '' : ' · ' + f.sub)),
          cd);
        if (sm) { root.appendChild(h('div.xt-fs-row', art, nav)); root.appendChild(body); }
        else { root.appendChild(art); root.appendChild(body); }
      }
      render();
      return { update: function (c) { ctx = c; render(); }, tick: function (now) { if (X.dayKey(now) !== lastDay) { idx = 0; render(); } } };
    }
  });
  CSS.push(
    '.xt-fs{display:flex;align-items:center;gap:13px;padding:11px 13px 11px 11px}',
    '.xt-fs::before{content:"";position:absolute;left:-10%;top:-40%;width:70%;height:180%;background:radial-gradient(closest-side,var(--f1),transparent);opacity:.2;pointer-events:none}',
    '.xt-fs-art{position:relative;flex:none;width:var(--ts,120px);height:var(--ts,120px);border-radius:26%;display:flex;align-items:center;justify-content:center;background:linear-gradient(150deg,var(--f1),var(--f2));box-shadow:inset 0 1.5px 0 rgba(255,255,255,.45),inset 0 -10px 18px -8px rgba(0,0,0,.22),0 12px 22px -12px var(--f2);overflow:hidden}',
    '.xt-fs-art::after{content:"";position:absolute;left:-20%;top:-55%;width:140%;height:100%;border-radius:50%;background:rgba(255,255,255,.16)}',
    '.xt-fs-art svg{position:relative;z-index:1;filter:drop-shadow(0 3px 4px rgba(0,0,0,.22))}',
    '.xt-fs-body{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;align-self:stretch;justify-content:center}',
    '.xt-fs-top{display:flex;align-items:center;gap:6px;min-height:26px}',
    '.xt-fs-tag{flex:1;min-width:0;font-size:.78em;font-weight:800;letter-spacing:.1em;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-fs-nav{display:flex;gap:5px;flex:none}.xt-fs-nav .csx-ib{width:26px;height:26px}',
    '.xt-fs-name{font-size:1.5em;font-weight:900;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-fs-date{font-size:.8em;font-weight:700;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-fs-cd{display:flex;align-items:baseline;gap:5px;margin-top:auto;line-height:1}',
    '.xt-fs-cd b{font-size:3.1em;font-weight:900;letter-spacing:-.02em;line-height:.95}',
    '.xt-fs-cd small{font-size:.92em;font-weight:800;color:var(--ink2)}',
    '.xt-fs-cd.now b{font-size:1.7em;line-height:1.3;padding:0 12px;border-radius:14px;background:linear-gradient(150deg,var(--f1),var(--f2));color:#fff;letter-spacing:.06em}',
    '.xt-fs.sm{flex-direction:column;align-items:stretch;gap:5px;padding:11px 12px}',
    '.xt-fs.tall{flex-direction:column;align-items:stretch;gap:10px;padding:13px}.xt-fs.tall .xt-fs-art{align-self:center;border-radius:22%}.xt-fs.tall .xt-fs-body{flex:1;justify-content:flex-start}.xt-fs.tall .xt-fs-name{font-size:1.8em}.xt-fs.tall .xt-fs-cd b{font-size:3.6em}',
    '.xt-fs-row{position:relative;display:flex;align-items:flex-start;justify-content:space-between}',
    '.xt-fs.sm .xt-fs-body{justify-content:flex-end}.xt-fs.sm .xt-fs-top{min-height:0}.xt-fs.sm .xt-fs-name{font-size:1.2em}.xt-fs.sm .xt-fs-cd{margin-top:3px}.xt-fs.sm .xt-fs-cd b{font-size:2.3em}.xt-fs.sm .xt-fs-cd.now b{font-size:1.2em}'
  );

  // =====================================================================
  //  9. examcd 考試倒數
  // =====================================================================
  var EX_QUOTE = [
    '今天多懂一題，考場上就少慌一次。', '不用一次讀完，先把這一頁讀懂。', '你已經比昨天的自己多走了一步。', '累了就休息十分鐘，那不是放棄。',
    '把手機放遠一點，把目標放近一點。', '寫錯的題目，是最誠實的老師。', '慢慢來，比較快。', '專心的四十分鐘，勝過發呆的四小時。',
    '現在流的汗，會變成之後的底氣。', '不會的那一題，今天就把它變成會的。', '認真讀書的你，看起來很帥。', '深呼吸，你準備得比你以為的多。',
    '先完成，再完美。', '每一次翻開課本，都算數。', '把大目標切小，一口一口吃掉。', '今天的進度條，由你自己推。',
    '別跟別人比，跟昨天的筆記比。', '再撐一下，終點線正在靠近。', '水要喝、飯要吃、覺要睡，然後再讀。', '寫過的筆記不會背叛你。',
    '會緊張代表你在乎，在乎就會做好。', '一天一點點，加起來就是很多。', '考完那天的自己，會感謝現在的你。', '開始了，就已經贏過還沒開始的時候。'
  ];
  X.reg('examcd', {
    name: '考試倒數', cat: 'time', size: 'M',
    desc: '大字天數、進度條、每天一句鼓勵，還能勾今天複習了哪幾科',
    cfg: { name: '期末考', date: X.dayKey(addDays(new Date(), 45)), subs: '國文、英文、數學', from: '', fromFor: '', ckd: '', ckv: [] },
    fields: [['name', 'text', '考試名稱'], ['date', 'date', '考試日期'], ['subs', 'text', '今日複習的科目（最多 3 個，用頓號分開）']],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-ex'), lastDay = '';
      el.appendChild(root);
      function subs() { return String(ctx.cfg.subs || '').split(/[、,，\s]+/).map(function (x) { return x.trim().slice(0, 6); }).filter(Boolean).slice(0, 3); }
      function checks() { var v = ctx.cfg.ckd === X.dayKey() && Array.isArray(ctx.cfg.ckv) ? ctx.cfg.ckv : []; return [0, 1, 2].map(function (i) { return v[i] ? 1 : 0; }); }
      function render() {
        var today = new Date(), tk = X.dayKey(today), d = X.parseDay(ctx.cfg.date), c = ctx.cfg;
        lastDay = tk;
        // 第一次看到這個考試日：記下「從哪天開始倒數」，進度條用
        if (isLive(ctx) && d && c.fromFor !== c.date) { ctx.set({ from: dayDiff(today, d) > 0 ? tk : X.dayKey(addDays(d, -30)), fromFor: c.date }); }
        X.clear(root);
        var sm = ctx.w < 250, left = d ? dayDiff(today, d) : null, leafW = sm ? Math.min(ctx.w - 24, 150) : Math.round(clamp(Math.min(ctx.h * 0.62, ctx.w * 0.32), 76, 124));
        root.classList.toggle('sm', sm); root.classList.toggle('nar', !sm && ctx.w < 300);
        root.style.setProperty('--lw', leafW + 'px');
        var numTxt = left == null ? '?' : String(Math.abs(left)), nfs = Math.min(leafW * 0.56, leafW * 1.05 / Math.max(2, numTxt.length) * 1.02, sm ? ctx.h * 0.26 : ctx.h * 0.36);
        var leaf = h('div.xt-ex-leaf', h('i.r1'), h('i.r2'),
          h('div.xt-ex-band', left == null ? '倒數' : left > 0 ? '還有' : left === 0 ? '今天' : '已過'),
          h('div.xt-ex-num.csx-num', { style: { fontSize: Math.round(left === 0 ? nfs * 0.5 : nfs) + 'px' } }, left === 0 ? '加油' : numTxt),
          h('div.xt-ex-unit', left === 0 ? '就是今天' : '天'));
        var name = String(c.name || '考試').slice(0, 16), body = h('div.xt-ex-body');
        body.appendChild(h('div.xt-ex-name', h('b', name), d ? h('span.csx-num', (d.getMonth() + 1) + '/' + d.getDate() + ' 週' + WK[d.getDay()]) : h('span', '還沒設定日期')));
        if (!sm || ctx.h >= 300) body.appendChild(h('div.xt-ex-q', EX_QUOTE[X.hash(tk + '|ex') % EX_QUOTE.length]));
        if (d) {
          var f = X.parseDay(c.from) || addDays(d, -30), span = Math.max(1, dayDiff(f, d)), pct = clamp(dayDiff(f, today) / span, 0, 1);
          body.appendChild(h('div.xt-ex-prog', h('div.xt-ex-bar', h('i', { style: { width: Math.max(3, pct * 100).toFixed(1) + '%' } })), h('span.csx-num', Math.round(pct * 100) + '%')));
        }
        var sl = subs(), ck = checks();
        if (sl.length && (!sm || ctx.h >= 240)) {
          var row = h('div.xt-ex-subs');
          sl.forEach(function (nm, i) {
            row.appendChild(h('button.xt-ex-sub' + (ck[i] ? '.on' : ''), { 'aria-pressed': ck[i] ? 'true' : 'false', onClick: function () { var v = checks(); v[i] = v[i] ? 0 : 1; ctx.set({ ckd: X.dayKey(), ckv: v }); } },
              h('i', ck[i] ? X.icon(I.check, 10, 3.4) : null), h('span', nm)));
          });
          body.appendChild(row);
        }
        root.appendChild(leaf); root.appendChild(body);
      }
      render();
      return { update: function (c) { ctx = c; render(); }, tick: function (now) { if (X.dayKey(now) !== lastDay) render(); } };
    }
  });
  CSS.push(
    '.xt-ex{display:flex;align-items:center;gap:13px;padding:14px 13px 11px 13px}','.xt-ex>.xt-ex-leaf{align-self:center;height:100%}',
    '.xt-ex-leaf{position:relative;flex:none;width:var(--lw,104px);display:flex;flex-direction:column;align-items:center;border-radius:14px;background:linear-gradient(180deg,#FFFFFF,#F3EFE6);color:#2A2438;box-shadow:0 2px 0 #D9D2C4,0 5px 0 -1px #EFE9DC,0 6px 0 -1px #CFC7B6,0 14px 22px -12px rgba(0,0,0,.5);transform:rotate(-2deg);max-height:calc(var(--lw,104px)*1.3)}',
    '.xt-ex-leaf .r1,.xt-ex-leaf .r2{position:absolute;top:-6px;width:7px;height:15px;border-radius:4px;background:linear-gradient(90deg,#8A93A6,#E6EAF2 45%,#7C8496);box-shadow:0 1px 2px rgba(0,0,0,.35);z-index:2}',
    '.xt-ex-leaf .r1{left:24%}.xt-ex-leaf .r2{right:24%}',
    '.xt-ex-band{width:100%;height:24%;min-height:20px;max-height:30px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:3px;border-radius:14px 14px 0 0;background:linear-gradient(180deg,#FF7B6B,#E8483F);color:#fff;font-size:.8em;font-weight:800;letter-spacing:.3em;text-indent:.3em}',
    '.xt-ex-num{flex:1;min-height:0;display:flex;align-items:center;font-weight:900;line-height:1;letter-spacing:-.03em}',
    '.xt-ex-unit{font-size:.78em;font-weight:800;color:#8A8296;padding-bottom:7px;letter-spacing:.2em;text-indent:.2em}',
    '.xt-ex-body{flex:1;min-width:0;align-self:stretch;display:flex;flex-direction:column;gap:5px;justify-content:center}',
    '.xt-ex-name{display:flex;align-items:baseline;gap:7px;min-width:0}',
    '.xt-ex-name b{font-size:1.16em;font-weight:900;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xt-ex-name span{flex:none;font-size:.78em;font-weight:700;color:var(--ink2)}',
    '.xt-ex-q{font-family:"Kaiti TC","BiauKai","DFKai-SB","KaiTi","STKaiti",serif;font-size:.98em;line-height:1.36;color:var(--ink);opacity:.9;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;padding-left:8px;border-left:2.5px solid var(--c)}',
    '.xt-ex-prog{display:flex;align-items:center;gap:7px}',
    '.xt-ex-prog span{flex:none;font-size:.74em;font-weight:800;color:var(--ink2);min-width:2.4em;text-align:right}',
    '.xt-ex-bar{flex:1;height:7px;border-radius:4px;background:color-mix(in srgb,var(--ink) 13%,transparent);overflow:hidden}',
    '.xt-ex-bar i{display:block;height:100%;border-radius:4px;background:repeating-linear-gradient(-45deg,rgba(255,255,255,.28) 0 4px,transparent 4px 8px),linear-gradient(90deg,#FF9A6B,#E8483F)}',
    '.xt-ex-subs{display:flex;gap:5px;min-width:0}',
    '.xt-ex .xt-ex-sub{flex:0 1 auto;min-width:0;display:flex;align-items:center;gap:4px;height:24px;padding:0 9px 0 5px;border-radius:12px;font-size:.8em;font-weight:800;background:color-mix(in srgb,var(--ink) 9%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 14%,transparent)}',
    '.xt-ex-sub i{flex:none;width:15px;height:15px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1.6px color-mix(in srgb,var(--ink) 45%,transparent)}',
    '.xt-ex-sub span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xt-ex .xt-ex-sub.on{background:color-mix(in srgb,#4CC38A 24%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,#4CC38A 55%,transparent)}',
    '.xt-ex-sub.on i{background:#4CC38A;color:#0E2A1C;box-shadow:none}.xt-ex-sub.on span{text-decoration:line-through;text-decoration-thickness:1.5px;opacity:.75}',
    '.xt-ex.nar .xt-ex-subs{flex-wrap:wrap}.xt-ex.nar .xt-ex-q{-webkit-line-clamp:1}.xt-ex.nar{gap:10px}',
    '.xt-ex.sm{flex-direction:column;align-items:stretch;gap:8px;padding:15px 12px 10px}',
    '.xt-ex.sm .xt-ex-leaf{align-self:center;flex:1;min-height:0}.xt-ex.sm .xt-ex-body{flex:none}.xt-ex.sm .xt-ex-subs{flex-wrap:wrap}'
  );

  // =====================================================================
  //  10. evtimer 自訂事件計時器
  // =====================================================================
  function evParts(ms) { var sc = Math.max(0, Math.floor(Math.abs(ms) / 1000)); return [Math.floor(sc / 86400), Math.floor(sc % 86400 / 3600), Math.floor(sc % 3600 / 60), sc % 60]; }
  function evLocal(ms) { var d = new Date(ms); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  X.reg('evtimer', {
    name: '事件計時器', cat: 'time', size: 'M',
    desc: '最多四個自己取名的事件，倒數到某一刻或從某一刻正數，逐秒更新',
    cfg: { ev: [{ n: '新的一年', t: new Date(new Date().getFullYear() + 1, 0, 1).getTime(), up: false }, { n: '今年已經過了', t: new Date(new Date().getFullYear(), 0, 1).getTime(), up: true }] },
    fields: [],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-ev'), listEl = h('div.xt-ev-list'), addBtn, rows = [], editing = -1, draft = null, edEl = null, fired = {};
      el.appendChild(root);
      function evs() { return (Array.isArray(ctx.cfg.ev) ? ctx.cfg.ev : []).filter(function (e) { return e && typeof e === 'object'; }).slice(0, 4).map(function (e) { return { n: String(e.n || '事件').slice(0, 12), t: +e.t || Date.now(), up: !!e.up }; }); }
      function fmt(e, now, compact) {
        var diff = e.up ? now - e.t : e.t - now, p = evParts(diff), over = diff < 0;
        if (over && !e.up) return { d: '', t: '時間到', over: true };
        if (over) { p = evParts(diff); return { d: p[0] ? String(p[0]) : '', t: (compact && p[0] ? p2(p[1]) + ':' + p2(p[2]) : p2(p[1]) + ':' + p2(p[2]) + ':' + p2(p[3])), wait: true }; }
        return { d: p[0] ? String(p[0]) : '', t: compact && p[0] ? p2(p[1]) + ':' + p2(p[2]) : p2(p[1]) + ':' + p2(p[2]) + ':' + p2(p[3]) };
      }
      function paint(now) {
        var list = evs(), compact = false, i, f, r;
        for (i = 0; i < rows.length && i < list.length; i++) {
          f = fmt(list[i], now, compact); r = rows[i];
          if (r.d.textContent !== f.d) r.d.textContent = f.d;
          r.du.style.display = f.d ? '' : 'none';
          if (r.t.textContent !== f.t) r.t.textContent = f.t;
          r.el.classList.toggle('over', !!f.over); r.el.classList.toggle('wait', !!f.wait);
          if (f.over && isLive(ctx)) { var key = i + '|' + list[i].t; if (fired[key] === 0) { fired[key] = 1; ctx.toast('「' + list[i].n + '」的時間到了'); } else if (fired[key] == null) fired[key] = 1; }
          else if (!f.over && !list[i].up) fired[i + '|' + list[i].t] = 0;
        }
      }
      function render() {
        var list = evs();
        X.clear(root); rows = [];
        root.classList.toggle('cmp', ctx.w < 240);
        addBtn = h('button.csx-ib.xt-ev-add', { 'aria-label': '新增事件', onClick: function () { open(-1); } }, X.icon(I.plus, 14, 2.4));
        root.appendChild(h('div.csx-hd.xt-ev-hd', X.icon(I.clock, 14), h('b', '事件計時'), h('span.xt-ev-cnt', list.length + '/4'), list.length < 4 ? addBtn : null));
        X.clear(listEl);
        if (!list.length) listEl.appendChild(h('button.xt-ev-empty', { onClick: function () { open(-1); } }, X.icon(I.plus, 16, 2.2), '新增第一個事件'));
        list.forEach(function (e, i) {
          var d = h('b.csx-num'), du = h('small', '天'), t = h('span.csx-num');
          var row = h('button.xt-ev-row' + (e.up ? '.up' : ''), { 'aria-label': '編輯「' + e.n + '」', onClick: function () { open(i); } },
            h('i.xt-ev-dir', X.icon(e.up ? I.up : I.down, 11, 2.8)), h('span.xt-ev-n', e.n), h('span.xt-ev-t', d, du, t));
          rows.push({ el: row, d: d, du: du, t: t });
          listEl.appendChild(row);
        });
        root.appendChild(listEl);
        paint(Date.now());
        if (editing >= -1 && draft) showEditor();
      }
      function open(i) {
        if (!isLive(ctx)) return;
        var list = evs();
        if (i < 0 && list.length >= 4) return;
        editing = i < 0 ? list.length : i;
        draft = i < 0 ? { n: '', t: Date.now() + 86400000, up: false, isNew: true } : { n: list[i].n, t: list[i].t, up: list[i].up };
        showEditor();
      }
      function close() { editing = -1; draft = null; if (edEl && edEl.parentNode) edEl.parentNode.removeChild(edEl); edEl = null; }
      function save() {
        var list = evs(), e = { n: (draft.n || '').trim().slice(0, 12) || (draft.up ? '從那時起' : '重要的事'), t: draft.t, up: draft.up };
        if (editing >= list.length) list.push(e); else list[editing] = e;
        close(); ctx.set({ ev: list.slice(0, 4) });
      }
      function del() { var list = evs(); if (editing < list.length) list.splice(editing, 1); close(); ctx.set({ ev: list }); }
      function showEditor() {
        if (edEl && edEl.parentNode) edEl.parentNode.removeChild(edEl);
        var name = h('input.csx-in', { type: 'text', maxLength: 12, placeholder: '事件名稱', value: draft.n, 'aria-label': '事件名稱' });
        name.addEventListener('input', function () { draft.n = name.value; });
        name.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); save(); } });
        var when = h('input.csx-in.xt-ev-when', { type: 'datetime-local', value: evLocal(draft.t), 'aria-label': '日期與時間' });
        when.addEventListener('change', function () { var d = new Date(when.value); if (!isNaN(d.getTime())) draft.t = d.getTime(); });
        var bDown = h('button.csx-chip', { onClick: function () { setMode(false); } }, '倒數到'), bUp = h('button.csx-chip', { onClick: function () { setMode(true); } }, '正數從');
        function setMode(up) {
          if (draft.up !== up && draft.isNew && !draft.touched) { draft.t = up ? Date.now() : Date.now() + 86400000; when.value = evLocal(draft.t); }
          draft.up = up; bDown.classList.toggle('on', !up); bUp.classList.toggle('on', up);
        }
        when.addEventListener('input', function () { draft.touched = true; });
        setMode(draft.up);
        edEl = h('div.xt-ev-ed' + (ctx.light ? '.lt' : ''),
          h('div.xt-ev-er', name, h('button.csx-ib', { 'aria-label': '取消', onClick: close }, X.icon(I.x, 13, 2.4))),
          h('div.xt-ev-er', bDown, bUp, when),
          h('div.xt-ev-er.end', draft.isNew ? null : h('button.csx-chip.xt-ev-del', { onClick: del }, X.icon(I.trash, 12, 2.2), '刪除'), h('span', { style: 'flex:1' }), h('button.csx-chip.on', { onClick: save }, X.icon(I.check, 12, 3), '完成')));
        root.appendChild(edEl);
      }
      render();
      return {
        update: function (c) { ctx = c; if (editing >= 0 && draft && edEl) { paint(Date.now()); return; } render(); },
        tick: function (now) { paint(now); }
      };
    }
  });
  CSS.push(
    '.xt-ev{display:flex;flex-direction:column;padding:10px 12px 11px;gap:5px}',
    '.xt-ev-hd{height:24px}.xt-ev-hd .csx-ib{width:24px;height:24px}',
    '.xt-ev-cnt{font-size:.92em;font-weight:700;opacity:.7}',
    '.xt-ev-list{flex:1;min-height:0;display:flex;flex-direction:column;gap:4px}',
    '.xt-ev .xt-ev-row{flex:1 1 0;min-height:0;max-height:42px;display:flex;align-items:center;gap:7px;padding:0 9px 0 6px;border-radius:11px;text-align:left;background:color-mix(in srgb,var(--ink) 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 10%,transparent)}',
    '.xt-ev-dir{flex:none;width:19px;height:19px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:var(--c);color:#1B1630}',
    '.xt-ev-row.up .xt-ev-dir{background:#7FE7C4}',
    '.xt-ev-n{flex:1;min-width:0;font-weight:800;font-size:.95em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.xt-ev-t{flex:none;display:flex;align-items:baseline;gap:2px;font-weight:800;white-space:nowrap}',
    '.xt-ev-t b{font-size:1.2em;font-weight:900}.xt-ev-t small{font-size:.74em;color:var(--ink2);margin-right:4px}',
    '.xt-ev-t span{font-size:.98em;letter-spacing:.02em}',
    '.xt-ev-row.over .xt-ev-t span{color:var(--c);font-size:.9em}.xt-ev-row.over .xt-ev-dir{animation:xt-ev-p 1.2s ease-in-out infinite}',
    '.xt-ev-row.wait .xt-ev-t{opacity:.55}',
    '.xt-ev.cmp .xt-ev-row{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:7px;align-content:center;max-height:44px}.xt-ev.cmp .xt-ev-dir{grid-row:1/3;align-self:center}.xt-ev.cmp .xt-ev-n{font-size:.78em;line-height:1.15;color:var(--ink2)}.xt-ev.cmp .xt-ev-t{line-height:1.15;font-size:.95em}',
    '@keyframes xt-ev-p{50%{transform:scale(1.25)}}',
    '.xt-ev .xt-ev-empty{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:12px;font-weight:800;font-size:.92em;color:var(--ink2);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 18%,transparent)}',
    '.xt-ev-ed{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;justify-content:center;gap:7px;padding:10px 12px;border-radius:inherit;background:rgba(22,18,44,.94);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color-scheme:dark}',
    '.xt-ev-ed.lt{background:rgba(250,248,255,.96);color-scheme:light}',
    '.xt-ev-er{display:flex;align-items:center;gap:6px;min-width:0}',
    '.xt-ev-er .csx-in{flex:1;font-size:.95em;font-weight:700}',
    '.xt-ev-when{min-width:0;padding:0 6px!important;font-variant-numeric:tabular-nums}',
    '.xt-ev-er .csx-chip{flex:none;height:28px}',
    '.xt-ev .xt-ev-del{color:#FF8A8A}'
  );

  // =====================================================================
  //  小樂團：用 Web Audio 現場合成一段會循環的音樂（每日歌單、廣播電台共用）
  //  Tune(ac, 輸出節點, 風格, 種子) → { stop() }；風格：lofi｜wave｜amb｜chip｜box
  // =====================================================================
  var CH = { M: [0, 4, 7], m: [0, 3, 7], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], M9: [0, 4, 7, 11, 14], s2: [0, 2, 7] };
  var SC = { maj: [0, 2, 4, 5, 7, 9, 11], pmaj: [0, 2, 4, 7, 9], pmin: [0, 3, 5, 7, 10] };
  var STY = {
    lofi: { bpm: [66, 80], swing: 0.3, lp: 3000, gain: 0.95, sc: 'pmaj', dens: 0.4, progs: [[[2, 'm7'], [7, '7'], [0, 'M7'], [9, 'm7']], [[0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7']], [[5, 'M7'], [4, 'm7'], [2, 'm7'], [0, 'M7']], [[9, 'm7'], [5, 'M7'], [0, 'M7'], [7, '7']]] },
    wave: { bpm: [98, 108], swing: 0, lp: 6500, gain: 0.8, sc: 'pmin', dens: 0.3, progs: [[[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']], [[0, 'm'], [5, 'm'], [8, 'M'], [10, 'M']]] },
    amb: { bpm: [52, 58], swing: 0, lp: 5000, gain: 1, sc: 'pmaj', dens: 0.2, fx: true, progs: [[[0, 'M9'], [5, 'M7'], [9, 'm7'], [7, 's2']], [[0, 's2'], [9, 'm7'], [5, 'M9'], [7, 'M']]] },
    chip: { bpm: [128, 144], swing: 0, lp: 7000, gain: 0.7, sc: 'maj', dens: 0.68, progs: [[[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']], [[0, 'M'], [5, 'M'], [7, 'M'], [0, 'M']], [[9, 'm'], [5, 'M'], [0, 'M'], [7, 'M']]] },
    box: { bpm: [74, 86], swing: 0, lp: 9000, gain: 1, sc: 'maj', dens: 0.55, fx: true, progs: [[[0, 'M'], [7, 'M'], [9, 'm'], [4, 'm'], [5, 'M'], [0, 'M'], [5, 'M'], [7, 'M']], [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']]] }
  };
  function scaleNote(root, sc, i) { var n = sc.length; return root + Math.floor(i / n) * 12 + sc[((i % n) + n) % n]; }
  function Tune(a, out, style, seed) {
    var st = STY[style] || STY.lofi, r = X.rnd(seed || 7), bpm = st.bpm[0] + Math.floor(r() * (st.bpm[1] - st.bpm[0] + 1));
    var key = 45 + Math.floor(r() * 8), prog = st.progs[Math.floor(r() * st.progs.length)], sc = SC[st.sc], sd = 60 / bpm / 4;
    var bus = a.createGain(), lp = a.createBiquadFilter(), fx = bus, keep = [], i = 0, arp = 0, stopS, dead = false;
    lp.type = 'lowpass'; lp.frequency.value = st.lp;
    bus.gain.value = 0.0001; bus.gain.setTargetAtTime(st.gain, a.currentTime, 0.2);
    bus.connect(lp); lp.connect(out);
    if (st.fx) {   // 回聲：鈴聲類的樂器走這條
      fx = a.createGain(); var dl = a.createDelay(1), fb = a.createGain(), wet = a.createGain();
      dl.delayTime.value = sd * 3; fb.gain.value = 0.38; wet.gain.value = 0.5;
      fx.connect(bus); fx.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(bus);
      keep.push(fx, dl, fb, wet);
    }
    if (style === 'lofi') {   // 唱片底噪
      var ns = noiseSrc(a, 'pink'), hp = a.createBiquadFilter(), ng = a.createGain();
      hp.type = 'highpass'; hp.frequency.value = 2600; ng.gain.value = 0.02;
      ns.connect(hp); hp.connect(ng); ng.connect(bus); keep.push(ns, hp, ng);
    }
    function mkPat() { var p = [], idx = 5 + Math.floor(r() * 4), k; for (k = 0; k < 16; k++) { if (r() < st.dens) { idx = clamp(idx + Math.floor(r() * 5) - 2, 2, 12); p.push(idx); } else p.push(null); } if (p[0] == null) p[0] = idx; return p; }
    var patA = mkPat(), patB = mkPat();
    function bell(t, f, v) { vo(a, fx, t, f, 0.05, { vol: v, att: 0.003, dec: 1.3, sus: 0.001, rel: 0.4 }); vo(a, fx, t, f * 3.01, 0.04, { vol: v * 0.16, att: 0.002, dec: 0.35, sus: 0.001, rel: 0.2 }); }
    function kick(t, v) { vo(a, bus, t, 125, 0.17, { vol: v, att: 0.003, glide: 42, rel: 0.08 }); }
    function step(t) {
      if (dead) return sd;
      var bar = Math.floor(i / 16), s = i % 16, ch = prog[bar % prog.length], root = key + ch[0], bass = root > key + 6 ? root - 12 : root, tones = CH[ch[1]] || CH.M;
      var pat = bar % 4 < 2 ? patA : patB, mel = s % 2 === 0 ? pat[(bar % 2) * 8 + s / 2] : null, k, tt = t;
      if (st.swing && s % 4 === 2) tt += sd * st.swing;
      if (style === 'lofi') {
        if (s === 0) { for (k = 0; k < tones.length; k++) vo(a, bus, tt + k * 0.02, mtof(root + 12 + tones[k]), sd * 13, { type: 'triangle', vol: 0.055, att: 0.02, dec: 1.5, sus: 0.42, rel: 0.5, cut: 1150, det: (r() - 0.5) * 16 }); vo(a, bus, tt, mtof(bass), sd * 6, { vol: 0.2, att: 0.012, dec: 0.6, sus: 0.5, rel: 0.2 }); }
        if (s === 10) { vo(a, bus, tt, mtof(bass + (bar % 2 ? 7 : 0)), sd * 4, { vol: 0.15, att: 0.012, dec: 0.5, sus: 0.5, rel: 0.2 }); for (k = 1; k < tones.length; k += 2) vo(a, bus, tt, mtof(root + 12 + tones[k]), sd * 3, { type: 'triangle', vol: 0.04, att: 0.02, dec: 0.5, sus: 0.3, rel: 0.3, cut: 1100 }); }
        if (s === 0 || s === 10 || (s === 7 && bar % 2)) kick(tt, 0.34);
        if (s === 4 || s === 12) { puff(a, bus, tt, 0.15, { f: 1500, q: 0.8, vol: 0.11 }); vo(a, bus, tt, 190, 0.07, { vol: 0.06, glide: 150 }); }
        if (s % 2 === 0) puff(a, bus, tt, 0.035, { ft: 'highpass', f: 7000, vol: s % 4 === 2 ? 0.04 : 0.022 });
        if (r() < 0.14) puff(a, bus, tt + r() * sd, 0.008, { ft: 'highpass', f: 4000, vol: 0.03 + r() * 0.04 });
        if (mel != null) { var f1 = mtof(scaleNote(key + 24, sc, mel - 5)); vo(a, bus, tt, f1, sd * 3, { vol: 0.085, att: 0.012, dec: 0.5, sus: 0.25, rel: 0.3, cut: 2400 }); vo(a, bus, tt, f1 / 2, sd * 3, { type: 'triangle', vol: 0.03, att: 0.012, dec: 0.5, sus: 0.25, rel: 0.3, cut: 1500 }); }
      } else if (style === 'wave') {
        if (s % 2 === 0) vo(a, bus, tt, mtof(bass - 12), sd * 1.6, { type: 'sawtooth', vol: 0.12, cut: 430, q: 4, att: 0.005, dec: 0.12, sus: 0.6, rel: 0.05 });
        vo(a, bus, tt, mtof(root + 12 + tones[arp % tones.length] + 12 * (Math.floor(arp / tones.length) % 2)), sd * 0.9, { type: 'square', vol: 0.034, cut: 1900, att: 0.004, dec: 0.09, sus: 0.3, rel: 0.08 }); arp++;
        if (s === 0) for (k = 0; k < tones.length; k++) { vo(a, bus, tt, mtof(root + 12 + tones[k]), sd * 15, { type: 'sawtooth', vol: 0.02, att: 0.35, cut: 900, det: 9, rel: 0.6 }); vo(a, bus, tt, mtof(root + 12 + tones[k]), sd * 15, { type: 'sawtooth', vol: 0.02, att: 0.35, cut: 900, det: -9, rel: 0.6 }); }
        if (s % 4 === 0) kick(tt, 0.36);
        if (s === 4 || s === 12) { puff(a, bus, tt, 0.22, { f: 1800, q: 0.6, vol: 0.16 }); puff(a, bus, tt, 0.12, { ft: 'highpass', f: 5000, vol: 0.06 }); }
        if (s % 4 === 2) puff(a, bus, tt, 0.04, { ft: 'highpass', f: 8000, vol: 0.04 });
        if (mel != null && bar % 4 >= 2) vo(a, bus, tt, mtof(scaleNote(key + 24, sc, mel - 5)), sd * 3.2, { type: 'sawtooth', vol: 0.045, cut: 2600, att: 0.02, det: 6, rel: 0.25 });
      } else if (style === 'amb') {
        if (s === 0) { for (k = 0; k < tones.length; k++) { vo(a, bus, tt, mtof(root + 12 + tones[k]), sd * 16, { vol: 0.05, att: 1.4, rel: 2.4 }); vo(a, bus, tt, mtof(root + 24 + tones[k]), sd * 16, { type: 'triangle', vol: 0.011, att: 1.8, rel: 2.4 }); } vo(a, bus, tt, mtof(bass), sd * 16, { vol: 0.1, att: 0.8, rel: 2 }); }
        if (s % 2 === 0 && r() < 0.22) bell(tt, mtof(scaleNote(key + 24, sc, Math.floor(r() * 8))), 0.07);
      } else if (style === 'chip') {
        if (mel != null) vo(a, bus, tt, mtof(scaleNote(key + 24, sc, mel - 5)), sd * 1.7, { type: 'square', vol: 0.04, att: 0.003, dec: 0.1, sus: 0.7, rel: 0.04, cut: 5000 });
        else if (s % 2 === 1 && r() < 0.16) vo(a, bus, tt, mtof(scaleNote(key + 24, sc, 4 + Math.floor(r() * 6))), sd * 0.8, { type: 'square', vol: 0.03, att: 0.003, rel: 0.03, cut: 5000 });
        if (s % 2 === 0) vo(a, bus, tt, mtof(bass + (s % 4 === 2 ? 12 : 0)), sd * 1.6, { type: 'triangle', vol: 0.15, att: 0.004, rel: 0.04 });
        if (bar % 2 === 1) vo(a, bus, tt, mtof(root + 24 + tones[s % tones.length]), sd * 0.8, { type: 'square', vol: 0.016, att: 0.003, rel: 0.03, cut: 4000 });
        if (s % 8 === 0) vo(a, bus, tt, 170, 0.1, { type: 'triangle', vol: 0.22, glide: 50 });
        if (s % 8 === 4) puff(a, bus, tt, 0.09, { ft: 'highpass', f: 2000, vol: 0.09 });
        if (s % 2 === 0) puff(a, bus, tt, 0.02, { ft: 'highpass', f: 9000, vol: 0.025 });
      } else {
        tt += (r() - 0.5) * 0.012;
        if (s % 2 === 0) bell(tt, mtof(root + 12 + tones[[0, 1, 2, 1, 0, 2, 1, 2][s / 2] % tones.length]), 0.065);
        if (s === 0) bell(tt, mtof(bass), 0.09);
        if (mel != null && (s % 4 === 0 || r() < 0.45)) bell(tt + 0.01, mtof(scaleNote(key + 24, sc, mel - 5)), 0.1);
      }
      i++;
      return sd;
    }
    stopS = Sched(a, step, 0.08);
    return {
      bpm: bpm,
      stop: function () {
        if (dead) return; dead = true; stopS();
        var now = a.currentTime;
        try { bus.gain.cancelScheduledValues(now); bus.gain.setTargetAtTime(0.0001, now, 0.05); } catch (e) {}
        setTimeout(function () { kill(keep); try { bus.disconnect(); lp.disconnect(); } catch (e) {} }, 600);
      }
    };
  }

  // =====================================================================
  //  11. lyricwin 迷你歌詞窗
  // =====================================================================
  /* 四首原創短詞（不是任何現有歌曲）；有在播的歌時依歌名挑一首，隨時間一行一行走 */
  var LYR = [
    { t: '晚風慢慢', l: ['晚風把今天輕輕摺好', '放進口袋最深的地方', '路燈一盞一盞亮起來', '像有人替我記得回家的方向', '你說的那句沒關係', '在耳機裡繞了好幾圈', '城市還醒著　我也還醒著', '但心已經慢慢坐下來', '不急著變成更好的人', '先把此刻過成喜歡的樣子', '晚安　給還在路上的自己'] },
    { t: '餘溫', l: ['杯子還留著一點溫度', '像你剛離開的座位', '我沒有說出口的話', '在窗上起了一層霧', '用指尖寫下你的名字', '又讓它慢慢地消失', '想念不是很大的聲音', '是整個房間都安靜下來', '如果你剛好也沒睡', '就當這首歌是我在敲門', '不用回答　聽完就好'] },
    { t: '小宇宙', l: ['把手機調成勿擾模式', '世界縮成一盞檯燈那麼大', '書頁翻過去的聲音', '是今天聽過最溫柔的掌聲', '窗外的雲走得很慢', '好像也在等誰下班', '我在自己的小宇宙裡', '繞著喜歡的事情慢慢轉', '不必發光給誰看', '能照亮這張書桌就很好', '明天的事　交給明天的我'] },
    { t: '天亮以前', l: ['凌晨的便利商店還亮著', '熱可可冒著小小的煙', '你傳來一張月亮的照片', '說今晚的它特別圓', '我們隔著半座城市', '卻抬頭看同一片天', '有些陪伴不需要見面', '只要知道你也在這邊', '天亮以前　再聊一下', '把沒用的煩惱都聊成笑話', '然後各自　好好睡吧'] }
  ];
  X.reg('lyricwin', {
    name: '迷你歌詞窗', cat: 'media', size: 'M', mat: 'none',
    desc: '顯示正在播的歌，三行歌詞慢慢往上捲，唱到的那一行會放大發光',
    cfg: { ctl: true, pace: 4 },
    fields: [['ctl', 'bool', '顯示播放按鈕'], ['pace', 'num', '每行停留秒數', [2, 10]]],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-ly'), R = {}, trackKey = '', set = LYR[0], elapsed = 0, idx = -1, playing = false, tmr = 0, lastKey = '', mode = '';
      el.appendChild(root);
      function music() { return (X.host && X.host.music) || ctx.music || null; }
      function nowOf() { var m = music(), n = null; try { n = m && m.now ? m.now() : null; } catch (e) { n = null; } return n && n.t ? { t: String(n.t).slice(0, 60), a: String(n.a || '').slice(0, 40), playing: !!n.playing } : null; }
      function call(fn, arg) { var m = music(); if (!isLive(ctx)) return; if (!m || !m[fn]) { ctx.go('Music.dc.html'); return; } try { m[fn](arg); } catch (e) {} clearTimeout(tmr); tmr = setTimeout(function () { refresh(true); }, 350); }
      function build() {
        X.clear(root); R = {};
        var LH = Math.round(clamp((ctx.h - (ctx.h < 130 ? 34 : 50)) / 3, 20, 44)), fs = Math.min(LH * 0.62, Math.max(12.5, (ctx.w - 28) / 14.2), 22);
        root.style.setProperty('--lh', LH + 'px'); root.style.setProperty('--lf', fs.toFixed(1) + 'px');
        root.classList.toggle('lt', !!ctx.light);
        R.bars = h('i.xt-ly-bars', h('i'), h('i'), h('i'));
        R.title = h('b'); R.art = h('span');
        R.btn = h('button.xt-ly-b.pri', { 'aria-label': '播放或暫停', onClick: function () { call('toggle'); } });
        R.ctl = h('div.xt-ly-ctl', h('button.xt-ly-b', { 'aria-label': '上一首', onClick: function () { call('next', -1); } }, sol(I.prev, 12)), R.btn, h('button.xt-ly-b', { 'aria-label': '下一首', onClick: function () { call('next', 1); } }, sol(I.next, 12)));
        R.hd = h('div.xt-ly-hd', R.bars, h('div.xt-ly-tt', R.title, R.art), ctx.cfg.ctl && ctx.w >= 200 ? R.ctl : null);
        R.col = h('div.xt-ly-col'); R.win = h('div.xt-ly-win', R.col);
        R.empty = h('div.xt-ly-empty', h('button.xt-ly-play', { 'aria-label': '播放', onClick: function () { call('toggle'); } }, sol(I.play, 18)), h('div', h('b', '還沒有在播的歌'), R.sub = h('span', '點一下，放一首來聽')));
        root.appendChild(R.hd); root.appendChild(R.win); root.appendChild(R.empty);
        R.lines = []; idx = -1; mode = '';
      }
      function fill() { X.clear(R.col); R.lines = set.l.map(function (t) { var d = h('div.xt-ly-l', t); R.col.appendChild(d); return d; }); idx = -1; }
      function setIdx(i, jump) {
        if (i === idx || !R.lines.length) return;
        var back = i < idx || jump;
        idx = i;
        if (back) R.col.style.transition = 'none';
        R.col.style.transform = 'translateY(calc(var(--lh) * ' + (1 - i) + '))';
        R.lines.forEach(function (d, k) { d.className = 'xt-ly-l' + (k === i ? ' cur' : Math.abs(k - i) === 1 ? ' near' : ''); });
        if (back) { void R.col.offsetHeight; R.col.style.transition = ''; }
      }
      function refresh(force) {
        var n = isLive(ctx) ? nowOf() : { t: LYR[0].t, a: '示範歌曲', playing: true }, m = n && n.playing ? 'play' : 'idle';
        playing = m === 'play';
        if (n) {
          var key = n.t + '|' + n.a;
          if (key !== trackKey) { trackKey = key; set = LYR[X.hash(key) % LYR.length]; if (!isLive(ctx)) set = LYR[0]; elapsed = isLive(ctx) ? 0 : (ctx.cfg.pace || 4) * 4; fill(); force = true; }
          if (R.title.textContent !== n.t) R.title.textContent = n.t;
          if (R.art.textContent !== n.a) R.art.textContent = n.a;
          R.sub.textContent = '已暫停 · ' + n.t;
        } else R.sub.textContent = music() ? '點一下，放一首來聽' : '點一下打開音樂';
        if (!R.lines.length) fill();
        if (m !== mode || force) {
          mode = m;
          root.setAttribute('data-m', m);
          X.clear(R.btn).appendChild(sol(playing ? I.pause : I.play, 13));
        }
        setIdx(Math.floor(elapsed / clamp(ctx.cfg.pace || 4, 2, 10)) % set.l.length, force);
      }
      function sync() {
        var key = [ctx.w, ctx.h, ctx.light, ctx.cfg.ctl].join('|');
        root.classList.toggle('xt-still', still(ctx));
        if (key !== lastKey) { lastKey = key; build(); trackKey = ''; }
        refresh(true);
      }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function () { if (playing) elapsed++; refresh(false); },
        pause: function (v) { root.classList.toggle('xt-paused', !!v); },
        destroy: function () { clearTimeout(tmr); }
      };
    }
  });
  CSS.push(
    '.xt-ly{display:flex;flex-direction:column;padding:10px 14px 10px;gap:4px;--sh:rgba(0,0,0,.45)}',
    '.xt-ly.lt{--sh:rgba(255,255,255,.9)}',
    '.xt-ly-hd{flex:none;display:flex;align-items:center;gap:8px;height:28px;min-width:0;text-shadow:0 1px 3px var(--sh)}',
    '.xt-ly-tt{flex:1;min-width:0;display:flex;align-items:baseline;gap:7px;white-space:nowrap;overflow:hidden}',
    '.xt-ly-tt b{flex:0 1 auto;font-size:.95em;font-weight:800;overflow:hidden;text-overflow:ellipsis;min-width:3em}',
    '.xt-ly-tt span{flex:0 100 auto;font-size:.78em;font-weight:700;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;min-width:0}',
    '.xt-ly-bars{flex:none;display:flex;align-items:flex-end;gap:2px;width:14px;height:13px}',
    '.xt-ly-bars i{flex:1;height:100%;border-radius:1.5px;background:var(--c);transform-origin:50% 100%;transform:scaleY(.3);animation:xt-eq .9s ease-in-out infinite}',
    '.xt-ly-bars i:nth-child(2){animation-duration:.7s;animation-delay:-.3s}.xt-ly-bars i:nth-child(3){animation-duration:1.1s;animation-delay:-.6s}',
    '.xt-ly[data-m="idle"] .xt-ly-bars i{animation:none}',
    '@keyframes xt-eq{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}',
    '.xt-ly-ctl{flex:none;display:flex;align-items:center;gap:5px}',
    '.xt-ly .xt-ly-b{width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--ink) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 16%,transparent)}',
    '.xt-ly .xt-ly-b.pri{width:28px;height:28px;background:var(--c);color:#1B1630;box-shadow:0 5px 12px -5px var(--c)}',
    '.xt-ly-win{flex:1;min-height:0;position:relative;overflow:hidden;height:calc(var(--lh)*3);max-height:calc(var(--lh)*3);margin:auto 0;-webkit-mask-image:linear-gradient(180deg,transparent,#000 22%,#000 78%,transparent);mask-image:linear-gradient(180deg,transparent,#000 22%,#000 78%,transparent)}',
    '.xt-ly-col{position:absolute;left:0;right:0;top:0;transition:transform .7s cubic-bezier(.3,.9,.3,1)}',
    '.xt-ly-l{height:var(--lh);line-height:var(--lh);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--lf);font-weight:800;letter-spacing:.04em;opacity:0;transform:scale(.8);transition:transform .7s cubic-bezier(.3,.9,.3,1),opacity .7s ease,color .7s ease;text-shadow:0 1px 3px var(--sh)}',
    '.xt-ly-l.near{opacity:.5}',
    '.xt-ly-l.cur{opacity:1;transform:scale(1);text-shadow:0 0 16px color-mix(in srgb,var(--c) 80%,transparent),0 0 4px color-mix(in srgb,var(--c) 60%,transparent),0 1px 3px var(--sh)}',
    '.xt-ly.lt .xt-ly-l.cur{text-shadow:0 0 14px color-mix(in srgb,var(--c) 90%,transparent),0 0 3px #fff,0 1px 2px #fff}',
    '.xt-ly-empty{display:none;flex:1;min-height:0;align-items:center;justify-content:center;gap:12px;text-shadow:0 1px 3px var(--sh)}',
    '.xt-ly-empty div{display:flex;flex-direction:column;gap:1px;min-width:0}.xt-ly-empty b{font-size:1.05em;font-weight:800;white-space:nowrap}.xt-ly-empty span{font-size:.8em;font-weight:700;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-ly .xt-ly-play{flex:none;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c);color:#1B1630;box-shadow:0 8px 18px -8px var(--c),inset 0 1px 0 rgba(255,255,255,.5)}',
    '.xt-ly[data-m="idle"] .xt-ly-hd,.xt-ly[data-m="idle"] .xt-ly-win{display:none}.xt-ly[data-m="idle"] .xt-ly-empty{display:flex}'
  );

  // =====================================================================
  //  12. dailymix 每日歌單
  // =====================================================================
  var MIX_POOL = [
    ['午後三點的陽台', '慢慢電台'], ['雨停之前', '棉花耳機'], ['便利商店的月亮', '夜班唱片'], ['沒有鬧鐘的早晨', '奶泡樂隊'], ['末班車窗', '藍調郵局'], ['貓在鍵盤上睡著了', '毛毛錄音室'],
    ['把今天摺成紙飛機', '小島放送'], ['冰塊融化的聲音', '汽水頻率'], ['巷口的黃色路燈', '舊街電波'], ['一個人的電影院', '絨布座椅'], ['晾在風裡的白襯衫', '洗衣日'], ['咖啡還沒涼', '半糖去冰'],
    ['書頁之間', '圖書館後門'], ['遲到的晚安', '夜班唱片'], ['樓下的鋼琴聲', '三樓住戶'], ['微波爐倒數', '宵夜研究所'], ['海邊的長途電話', '鹽味收音機'], ['星期天的拖鞋', '懶人沙發'],
    ['霧裡的紅綠燈', '清晨配送'], ['抽屜裡的舊車票', '時光寄物櫃'], ['陽光曬過的被子', '奶泡樂隊'], ['深夜食堂外', '宵夜研究所'], ['腳踏車鈴', '小鎮放學後'], ['窗台上的多肉', '綠手指'],
    ['雲的形狀像你', '棉花耳機'], ['沒說出口的再見', '藍調郵局'], ['地下道的吉他', '回音走廊'], ['熱可可與毛毯', '冬日限定'], ['凌晨四點的冰箱', '夜班唱片'], ['公車最後一排', '靠窗的位置'],
    ['雨傘下的距離', '梅雨季節'], ['把煩惱調成靜音', '勿擾模式'], ['舊相機裡的夏天', '底片日和'], ['屋頂上的晚風', '天台俱樂部'], ['月台的風', '慢車時刻表'], ['剛剛好的沉默', '兩個人'],
    ['星星還沒下班', '天文台小夜曲'], ['手寫的明信片', '小島放送'], ['泡麵等三分鐘', '宵夜研究所'], ['落地窗前的雨', '梅雨季節'], ['晚霞收工', '天台俱樂部'], ['耳機裡的小房間', '勿擾模式'],
    ['路過花店', '綠手指'], ['夢的入口處', '棉花耳機'], ['第二杯拿鐵', '半糖去冰'], ['被窩研究報告', '懶人沙發']
  ];
  var MIX_THEME = ['今天適合慢慢來', '把音量調小，把心放大', '給認真生活的你一點背景音', '下雨也沒關係的六首歌', '適合發呆的下午', '寫作業時的好夥伴', '睡前把今天輕輕放下', '一個人也很好的時光', '配一杯熱的剛剛好', '讓房間有一點溫度', '通勤路上的小確幸', '把煩惱調成靜音', '窗邊的位置留給你', '今天辛苦了，聽點軟的', '慢一點也會到', '給還沒睡的人'];
  function mixCover(seed, id, m) {
    var r = X.rnd(seed), h1 = Math.floor(r() * 360), h2 = (h1 + 35 + Math.floor(r() * 60)) % 360, k;
    var c1 = 'hsl(' + h1 + ',74%,71%)', c2 = 'hsl(' + h2 + ',66%,52%)', dk = 'hsl(' + ((h2 + 20) % 360) + ',46%,22%)', lt = 'hsl(' + h1 + ',95%,91%)';
    var o = '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="' + (0.35 + r() * 0.65).toFixed(2) + '" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="100" height="100" fill="url(#' + id + ')"/>';
    if (m === 0) { o += '<circle cx="50" cy="54" r="23" fill="' + lt + '"/>'; for (k = 0; k < 5; k++) o += '<rect x="0" y="' + (56 + k * 7.5) + '" width="100" height="' + (1.6 + k * 1.3).toFixed(1) + '" fill="' + c2 + '"/>'; o += '<rect x="0" y="82" width="100" height="18" fill="' + dk + '" fill-opacity=".6"/>'; }
    else if (m === 1) { for (k = 4; k >= 1; k--) o += '<circle cx="50" cy="100" r="' + k * 17 + '" fill="none" stroke="' + [lt, c1, dk, lt][k - 1] + '" stroke-opacity="' + (k % 2 ? 0.85 : 0.55) + '" stroke-width="9"/>'; o += '<circle cx="22" cy="20" r="5" fill="' + lt + '"/>'; }
    else if (m === 2) { o += '<circle cx="72" cy="27" r="10" fill="' + lt + '"/>'; for (k = 0; k < 3; k++) o += '<path d="M0 ' + (52 + k * 15) + 'Q25 ' + (40 + k * 15) + ' 50 ' + (52 + k * 15) + 'T100 ' + (52 + k * 15) + 'V100H0Z" fill="' + dk + '" fill-opacity="' + (0.25 + k * 0.2) + '"/>'; }
    else if (m === 3) { o += '<circle cx="28" cy="34" r="27" fill="' + lt + '" fill-opacity=".7"/><circle cx="72" cy="70" r="31" fill="' + dk + '" fill-opacity=".45"/><circle cx="64" cy="29" r="8" fill="#fff" fill-opacity=".85"/>'; }
    else if (m === 4) { o += '<path d="M25 84V44a25 25 0 0 1 50 0v40z" fill="' + dk + '" fill-opacity=".55"/><circle cx="58" cy="42" r="9" fill="' + lt + '"/><path d="M50 19v65M25 56h50" stroke="' + lt + '" stroke-opacity=".7" stroke-width="2.2"/><rect x="18" y="84" width="64" height="5" rx="2" fill="' + lt + '" fill-opacity=".8"/>'; }
    else { o += '<g transform="rotate(-32 50 50)">'; for (k = 0; k < 8; k++) o += '<rect x="' + (-30 + k * 22) + '" y="-40" width="10" height="180" fill="' + lt + '" fill-opacity=".3"/>'; o += '</g><circle cx="36" cy="62" r="17" fill="' + dk + '" fill-opacity=".62"/><circle cx="36" cy="62" r="5" fill="' + lt + '"/>'; }
    return o;
  }
  function mixToday(day) {
    var r = X.rnd(X.hash('mix|' + day)), idx = MIX_POOL.map(function (_, i) { return i; }), i, j, t;
    for (i = idx.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    var mo = [0, 1, 2, 3, 4, 5];
    for (i = 5; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = mo[i]; mo[i] = mo[j]; mo[j] = t; }
    return { list: idx.slice(0, 6).map(function (k, n) { return { t: MIX_POOL[k][0], a: MIX_POOL[k][1], seed: X.hash('song|' + MIX_POOL[k][0]), m: mo[n] }; }), theme: MIX_THEME[X.hash('th|' + day) % MIX_THEME.length] };
  }
  X.reg('dailymix', {
    name: '每日歌單', cat: 'media', size: 'L',
    desc: '每天換六首歌，點一首就現場合成一段 lo-fi 循環播放',
    cfg: { vol: 70 },
    fields: [['vol', 'num', '音量', [10, 100]]],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-mx'), id = uid('m'), day = '', mix = null, items = [], playing = -1, tune = null, master = null, resume = -1, lastKey = '', nowEl = null;
      el.appendChild(root);
      function stop() {
        if (tune) { tune.stop(); tune = null; }
        if (master) { var m = master; master = null; setTimeout(function () { try { m.disconnect(); } catch (e) {} }, 700); }
        playing = -1; soloDone(stop); mark();
      }
      function play(i, fromClick) {
        var a = fromClick ? acGet() : acIf();
        if (!a || !isLive(ctx) || !mix) return;
        if (tune) { tune.stop(); tune = null; }
        solo(stop);
        if (!master) { master = a.createGain(); master.connect(a.destination); }
        master.gain.value = clamp(ctx.cfg.vol, 10, 100) / 100 * 0.9;
        tune = Tune(a, master, 'lofi', mix.list[i].seed);
        playing = i; mark();
      }
      function mark() {
        items.forEach(function (it, k) { it.el.classList.toggle('on', k === playing); it.el.setAttribute('aria-pressed', k === playing ? 'true' : 'false'); X.clear(it.ic).appendChild(sol(k === playing ? I.pause : I.play, 14)); });
        if (nowEl) nowEl.textContent = playing >= 0 && mix ? '正在播 · ' + mix.list[playing].t : mix ? mix.theme : '';
        root.classList.toggle('playing', playing >= 0);
      }
      function render() {
        var d = new Date();
        if (X.dayKey(d) !== day) { if (day && playing >= 0) stop(); day = X.dayKey(d); mix = mixToday(day); }
        X.clear(root); items = [];
        var rowMode = ctx.h < 250, cols = rowMode ? 6 : ctx.w < 250 ? 2 : 3;
        root.classList.toggle('rowm', rowMode);
        nowEl = h('span.xt-mx-th');
        root.appendChild(h('div.xt-mx-hd', h('div.xt-mx-ttl', h('b', '今日歌單'), h('i.csx-num', (d.getMonth() + 1) + '/' + d.getDate() + ' 週' + WK[d.getDay()])), nowEl, h('i.xt-mx-eq', h('i'), h('i'), h('i'), h('i'))));
        var grid = X.hot(h('div.xt-mx-grid', { style: rowMode ? null : { gridTemplateColumns: 'repeat(' + cols + ',1fr)' } }));
        var cw = rowMode ? Math.round(clamp(ctx.h - 24 - 34 - 36, 44, 110)) : 0;
        mix.list.forEach(function (sg, i) {
          var ic = h('i.xt-mx-ic');
          var b = h('button.xt-mx-it', { 'aria-label': sg.t + '　' + sg.a, style: rowMode ? { width: cw + 'px' } : null, onClick: function () { if (playing === i) stop(); else play(i, true); } },
            h('div.xt-mx-cv', { style: rowMode ? { height: cw + 'px' } : null }, s('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'xMidYMid slice', html: mixCover(sg.seed, id + 'c' + i, sg.m) }), h('em', String(i + 1)), ic),
            h('b', sg.t), h('span', sg.a));
          items.push({ el: b, ic: ic });
          grid.appendChild(b);
        });
        root.appendChild(grid);
        mark();
      }
      function sync() { root.classList.toggle('xt-still', still(ctx)); if (master) master.gain.value = clamp(ctx.cfg.vol, 10, 100) / 100 * 0.9; render(); if (!isLive(ctx) && playing >= 0) stop(); }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function (now) { if (X.dayKey(now) !== day) render(); },
        pause: function (v) { root.classList.toggle('xt-paused', !!v); if (v) { resume = playing; if (playing >= 0) stop(); } else if (resume >= 0) { var i = resume; resume = -1; play(i, false); } },
        destroy: function () { resume = -1; stop(); }
      };
    }
  });
  CSS.push(
    '.xt-mx{display:flex;flex-direction:column;padding:12px 13px 12px;gap:9px}',
    '.xt-mx-hd{flex:none;display:grid;grid-template-columns:1fr auto;grid-template-rows:auto auto;column-gap:8px;align-items:center;min-width:0}',
    '.xt-mx-ttl{display:flex;align-items:baseline;gap:8px;min-width:0;white-space:nowrap}',
    '.xt-mx-ttl b{font-size:1.2em;font-weight:900;letter-spacing:.04em}',
    '.xt-mx-ttl i{font-style:normal;font-size:.78em;font-weight:700;color:var(--ink2)}',
    '.xt-mx-th{grid-column:1;font-size:.84em;font-weight:700;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-mx.playing .xt-mx-th{color:var(--ink);font-weight:800}',
    '.xt-mx-eq{grid-column:2;grid-row:1/3;display:flex;align-items:flex-end;gap:2.5px;width:22px;height:20px;opacity:.28}',
    '.xt-mx-eq i{flex:1;height:100%;border-radius:2px;background:var(--c);transform-origin:50% 100%;transform:scaleY(.25)}',
    '.xt-mx.playing .xt-mx-eq{opacity:1}.xt-mx.playing .xt-mx-eq i{animation:xt-eq .8s ease-in-out infinite}',
    '.xt-mx-eq i:nth-child(2){animation-duration:.62s!important;animation-delay:-.2s!important}.xt-mx-eq i:nth-child(3){animation-duration:1s!important;animation-delay:-.5s!important}.xt-mx-eq i:nth-child(4){animation-duration:.74s!important;animation-delay:-.35s!important}',
    '.xt-mx-grid{flex:1;min-height:0;display:grid;grid-template-rows:1fr 1fr;gap:9px 9px}',
    '.xt-mx .xt-mx-it{min-width:0;min-height:0;display:flex;flex-direction:column;gap:1px;text-align:left}',
    '.xt-mx-cv{position:relative;flex:1;min-height:0;width:100%;border-radius:15px;overflow:hidden;margin-bottom:3px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.22),0 9px 16px -10px rgba(0,0,0,.6);transition:transform .25s ease}',
    '.xt-mx-cv>svg{position:absolute;inset:0;width:100%;height:100%}',
    '.xt-mx-cv em{position:absolute;left:7px;top:5px;font-style:normal;font-size:.76em;font-weight:900;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.45)}',
    '.xt-mx-ic{position:absolute;right:6px;bottom:6px;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.92);color:#1B1630;box-shadow:0 3px 8px rgba(0,0,0,.3)}',
    '.xt-mx-it.on .xt-mx-cv{box-shadow:0 0 0 2.5px var(--c),0 10px 20px -8px var(--c)}',
    '.xt-mx-it.on .xt-mx-ic{background:var(--c)}',
    '.xt-mx-it b{font-size:.86em;font-weight:800;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-mx-it span{font-size:.72em;font-weight:700;line-height:1.2;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-mx.rowm{gap:6px;padding:10px 0 9px}.xt-mx.rowm .xt-mx-hd{padding:0 13px;grid-template-rows:auto;grid-template-columns:auto 1fr auto;column-gap:10px}.xt-mx.rowm .xt-mx-th{grid-column:2;text-align:right}.xt-mx.rowm .xt-mx-eq{grid-column:3;grid-row:1;height:15px;width:18px}',
    '.xt-mx.rowm .xt-mx-grid{display:flex;gap:9px;overflow-x:auto;overflow-y:hidden;padding:0 13px 2px;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-x}',
    '.xt-mx.rowm .xt-mx-grid::-webkit-scrollbar{display:none}',
    '.xt-mx.rowm .xt-mx-it{flex:none}.xt-mx.rowm .xt-mx-cv{flex:none}'
  );

  // =====================================================================
  //  13. radio 廣播電台（復古收音機）
  // =====================================================================
  var RD_MIN = 87.5, RD_MAX = 108;
  var RD_ST = [
    { f: 89.3, n: '微光電台', sty: 'lofi', seed: 11, tag: '陪你把今天慢慢收好' },
    { f: 93.7, n: '霓虹 FM', sty: 'wave', seed: 23, tag: '深夜公路的合成器，不踩煞車' },
    { f: 98.1, n: '雲端之上', sty: 'amb', seed: 37, tag: '什麼都不用想，飄著就好' },
    { f: 102.5, n: '像素頻道', sty: 'chip', seed: 41, tag: '八位元的勇者今天也要出門' },
    { f: 106.2, n: '月光音樂盒', sty: 'box', seed: 59, tag: '轉緊發條，晚安曲開始了' }
  ];
  function rdNear(f) { var b = RD_ST[0], i; for (i = 1; i < RD_ST.length; i++) if (Math.abs(RD_ST[i].f - f) < Math.abs(b.f - f)) b = RD_ST[i]; return b; }
  X.reg('radio', {
    name: '廣播電台', cat: 'media', size: 'M', mat: 'none',
    desc: '復古收音機：拖刻度或轉旋鈕選台，五個風格不同的電台，轉台會有沙沙聲',
    cfg: { f: 89.3, vol: 65 },
    fields: [],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-rd'), R = {}, on = false, f = 89.3, vol = 0.65, lastKey = '', resume = false, saveT = 0;
      var au = null;   // { a, master, music, noise, ng, sq, sg, tune, st }
      el.appendChild(root);
      function closeness(fr) { return clamp(1 - Math.abs(rdNear(fr).f - fr) / 0.55, 0, 1); }
      // ---- 聲音 ----
      function audioOn(fromClick) {
        var a = fromClick ? acGet() : acIf();
        if (!a || au) return !!au;
        solo(powerOff);
        au = { a: a, master: a.createGain(), music: a.createGain(), ng: a.createGain(), sg: a.createGain(), tune: null, st: null };
        au.master.gain.value = vol * 0.9; au.master.connect(a.destination);
        au.music.gain.value = 0; au.music.connect(au.master);
        au.noise = noiseSrc(a, 'white'); au.bp = a.createBiquadFilter(); au.bp.type = 'bandpass'; au.bp.frequency.value = 2400; au.bp.Q.value = 0.35;
        au.ng.gain.value = 0; au.noise.connect(au.bp); au.bp.connect(au.ng); au.ng.connect(au.master);
        au.sq = a.createOscillator(); au.sq.type = 'sine'; au.sq.frequency.value = 900; au.sg.gain.value = 0; au.sq.connect(au.sg); au.sg.connect(au.master); au.sq.start();
        puff(a, au.master, a.currentTime + 0.01, 0.06, { ft: 'lowpass', f: 500, vol: 0.3 });   // 開機「喀」一聲
        retune();
        return true;
      }
      function audioOff() {
        if (!au) return;
        var x = au; au = null;
        if (x.tune) x.tune.stop();
        try { x.master.gain.setTargetAtTime(0.0001, x.a.currentTime, 0.04); } catch (e) {}
        setTimeout(function () { kill([x.noise, x.sq, x.bp, x.ng, x.sg, x.music, x.master]); }, 700);
        soloDone(powerOff);
      }
      function retune() {
        if (!au) return;
        var s = rdNear(f), dist = Math.abs(s.f - f), c = clamp(1 - dist / 0.55, 0, 1), t = au.a.currentTime;
        au.music.gain.setTargetAtTime(Math.pow(c, 1.5), t, 0.05);
        au.ng.gain.setTargetAtTime(Math.pow(1 - c, 1.2) * 0.2 + 0.006, t, 0.05);
        au.sq.frequency.setTargetAtTime(350 + dist * 5200, t, 0.03);
        au.sg.gain.setTargetAtTime(c > 0 && c < 1 ? 0.014 * Math.sin(Math.PI * c) : 0, t, 0.05);
        var want = dist < 0.6 ? s : null;
        if (want !== au.st) {
          if (au.tune) { au.tune.stop(); au.tune = null; }
          au.st = want;
          if (want) au.tune = Tune(au.a, au.music, want.sty, want.seed);
        }
      }
      function powerOff() { on = false; audioOff(); paint(); }
      function power() {
        if (!isLive(ctx)) return;
        if (on) { powerOff(); return; }
        on = true;
        if (!audioOn(true)) ctx.toast('這個裝置現在沒辦法出聲');
        paint();
      }
      // ---- 畫面 ----
      function build() {
        X.clear(root); R = {};
        var w = ctx.w, hh = ctx.h, lay = hh >= 260 ? 'col' : w >= 280 ? 'row' : 'solo', i, o = [];
        root.setAttribute('data-l', lay);
        var mainW = lay === 'row' ? w - 18 - Math.min(hh - 18, w * 0.36) - 9 : w - 22, k = clamp(Math.min(mainW * 0.2, (lay === 'col' ? hh * 0.14 : hh * 0.24)), 28, 48);
        root.style.setProperty('--k', Math.round(k) + 'px');
        R.spk = h('div.xt-rd-spk', h('i.xt-rd-cone'), h('span.xt-rd-badge', 'WARMTH'));
        // 刻度：87.5–108，每 1 MHz 一小格、每 4 MHz 一個數字
        for (i = 88; i <= 108; i++) { var x = (i - RD_MIN) / (RD_MAX - RD_MIN) * 100; o.push('<line x1="' + x.toFixed(2) + '" x2="' + x.toFixed(2) + '" y1="' + (i % 4 === 0 ? 9 : 12) + '" y2="17" stroke="currentColor" stroke-width="' + (i % 4 === 0 ? 0.9 : 0.5) + '" vector-effect="non-scaling-stroke"/>'); }
        R.scale = s('svg', { class: 'xt-rd-sc', viewBox: '0 0 100 20', preserveAspectRatio: 'none', html: o.join('') });
        var nums = h('div.xt-rd-nums');
        [88, 92, 96, 100, 104, 108].forEach(function (n) { nums.appendChild(h('span', { style: { left: ((n - RD_MIN) / (RD_MAX - RD_MIN) * 100) + '%' } }, String(n))); });
        var marks = h('div.xt-rd-marks');
        RD_ST.forEach(function (st) { marks.appendChild(h('i', { style: { left: ((st.f - RD_MIN) / (RD_MAX - RD_MIN) * 100) + '%' } })); });
        R.needle = h('i.xt-rd-needle');
        R.dial = X.hot(h('div.xt-rd-dial' + (mainW < 180 ? '.few' : '') + (mainW < 225 ? '.nofm' : ''), { role: 'slider', 'aria-label': '選台刻度', 'aria-valuemin': RD_MIN, 'aria-valuemax': RD_MAX }, h('em', 'FM'), nums, R.scale, marks, h('div.xt-rd-rail', R.needle)));
        R.txt = h('span'); R.lab = h('div.xt-rd-lab', R.txt);
        R.pw = h('button.xt-rd-pw', { 'aria-label': '電源', onClick: power }, X.icon(I.power, 15, 2.4), h('i'));
        R.kv = X.hot(h('div.xt-rd-knob.sm', { role: 'slider', 'aria-label': '音量' }, h('i')));
        R.kt = X.hot(h('div.xt-rd-knob', { role: 'slider', 'aria-label': '選台旋鈕' }, h('i')));
        var ctl = h('div.xt-rd-ctl', h('div.xt-rd-c', R.pw, h('small', '電源')), h('div.xt-rd-c', R.kv, h('small', '音量')), h('div.xt-rd-c', R.kt, h('small', '選台')));
        root.appendChild(R.spk); root.appendChild(h('div.xt-rd-main', R.dial, R.lab, ctl));
        drag(R.dial, function (e, s0, rect) { setF(RD_MIN + clamp((e.clientX - rect.left - rect.width * 0.09) / (rect.width * 0.82), 0, 1) * (RD_MAX - RD_MIN)); }, true);
        drag(R.kt, function (e, s0) { setF(s0.f + ((e.clientX - s0.x) - (e.clientY - s0.y)) * 0.035); });
        drag(R.kv, function (e, s0) { setVol(s0.v + ((e.clientX - s0.x) - (e.clientY - s0.y)) * 0.006); });
      }
      /** 拖曳：fn(事件, 起點狀態, 元素外框)；immediate＝按下就算一次 */
      function drag(node, fn, immediate) {
        var s0 = null, rect = null;
        node.addEventListener('pointerdown', function (e) {
          if (!isLive(ctx)) return;
          s0 = { x: e.clientX, y: e.clientY, f: f, v: vol }; rect = node.getBoundingClientRect();
          try { node.setPointerCapture(e.pointerId); } catch (er) {}
          if (immediate) fn(e, s0, rect);
          e.preventDefault();
        });
        node.addEventListener('pointermove', function (e) { if (s0) fn(e, s0, rect); });
        var end = function () { if (!s0) return; s0 = null; clearTimeout(saveT); saveT = setTimeout(save, 250); };
        node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end);
      }
      function save() { if (Math.abs(ctx.cfg.f - f) > 0.001 || Math.round(ctx.cfg.vol) !== Math.round(vol * 100)) ctx.set({ f: +f.toFixed(2), vol: Math.round(vol * 100) }); }
      function setF(v) { f = clamp(v, RD_MIN, RD_MAX); retune(); paint(); }
      function setVol(v) { vol = clamp(v, 0, 1); if (au) au.master.gain.setTargetAtTime(vol * 0.9, au.a.currentTime, 0.03); paint(); }
      function paint() {
        var lit = on || ctx.mode === 'demo', s = rdNear(f), c = closeness(f), txt;
        root.classList.toggle('on', lit);
        root.classList.toggle('tuned', lit && c > 0.6);
        R.needle.style.left = ((f - RD_MIN) / (RD_MAX - RD_MIN) * 100).toFixed(2) + '%';
        R.kt.style.setProperty('--r', ((f - RD_MIN) * 46).toFixed(1) + 'deg');
        R.kv.style.setProperty('--r', (-135 + vol * 270).toFixed(1) + 'deg');
        R.dial.setAttribute('aria-valuenow', f.toFixed(1)); R.kv.setAttribute('aria-valuenow', Math.round(vol * 100));
        txt = !lit ? '轉開電源，聽點什麼吧' : c > 0.6 ? 'FM ' + s.f.toFixed(1) + '　' + s.n + '　──　' + s.tag : 'FM ' + f.toFixed(1) + '　沙沙沙……再轉一點點';
        if (R.txt.textContent !== txt) { R.txt.textContent = txt; R.lab.classList.toggle('run', lit && c > 0.6 && !still(ctx)); }
      }
      function sync() {
        var key = [ctx.w, ctx.h].join('|');
        root.classList.toggle('xt-still', still(ctx));
        if (key !== lastKey) { lastKey = key; build(); }
        f = clamp(ctx.cfg.f, RD_MIN, RD_MAX); vol = clamp(ctx.cfg.vol, 0, 100) / 100;
        if (!isLive(ctx) && on) powerOff();
        if (au) { au.master.gain.setTargetAtTime(vol * 0.9, au.a.currentTime, 0.03); retune(); }
        paint();
      }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        pause: function (v) {
          root.classList.toggle('xt-paused', !!v);
          if (v) { resume = on && !!au; audioOff(); }
          else if (resume) { resume = false; if (on && !audioOn(false)) { on = false; paint(); } }
        },
        destroy: function () { clearTimeout(saveT); resume = false; on = false; audioOff(); }
      };
    }
  });
  CSS.push(
    '.xt-rd{display:flex;gap:9px;padding:9px;color:#3A2A18;background:repeating-linear-gradient(91deg,rgba(0,0,0,.09) 0 1.5px,transparent 1.5px 6px,rgba(255,255,255,.035) 6px 7px,transparent 7px 13px),linear-gradient(180deg,#9A6A40,#6A4226 55%,#51301A);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 2px 0 rgba(255,255,255,.22),inset 0 -6px 12px rgba(0,0,0,.35)}',
    '.xt-rd[data-l="col"]{flex-direction:column}.xt-rd[data-l="solo"] .xt-rd-spk{display:none}',
    '.xt-rd-spk{position:relative;flex:none;height:100%;aspect-ratio:1/1;max-width:36%;border-radius:18px;background:radial-gradient(circle at 50% 50%,rgba(0,0,0,.55) 1.1px,transparent 1.5px) 0 0/6px 6px,radial-gradient(circle at 50% 50%,rgba(0,0,0,.55) 1.1px,transparent 1.5px) 3px 3px/6px 6px,linear-gradient(160deg,#D8C39A,#B89C6C);box-shadow:inset 0 2px 6px rgba(0,0,0,.45),inset 0 0 0 1.5px rgba(60,36,16,.6),0 1px 0 rgba(255,255,255,.25);overflow:hidden}',
    '.xt-rd[data-l="col"] .xt-rd-spk{height:auto;flex:1;min-height:0;aspect-ratio:auto;max-width:none;width:100%}',
    '.xt-rd-cone{position:absolute;left:50%;top:50%;height:78%;aspect-ratio:1/1;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,rgba(0,0,0,.34) 0 18%,transparent 19% 44%,rgba(0,0,0,.14) 45% 47%,transparent 48% 70%,rgba(0,0,0,.16) 71% 73%,transparent 74%);box-shadow:inset 0 0 0 2px rgba(120,86,40,.55),inset 0 0 0 4px rgba(255,236,190,.3)}',
    '.xt-rd.on .xt-rd-cone{animation:xt-rd-thump .5s ease-in-out infinite alternate}',
    '@keyframes xt-rd-thump{to{transform:translate(-50%,-50%) scale(1.035)}}',
    '.xt-rd-badge{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);padding:1px 7px;border-radius:5px;font-size:8px;font-weight:900;letter-spacing:.22em;text-indent:.22em;color:#5A3A14;background:linear-gradient(180deg,#F7E3A1,#C9983A);box-shadow:0 1px 2px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.6)}',
    '.xt-rd-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:5px;padding:7px 8px 5px;border-radius:16px;background:linear-gradient(180deg,#F6ECD6,#E2D2B0);box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 -2px 4px rgba(120,90,40,.3),0 2px 5px rgba(0,0,0,.35)}',
    '.xt-rd[data-l="col"] .xt-rd-main{flex:none}',
    '.xt-rd-dial{position:relative;flex:1.3;min-height:34px;max-height:64px;border-radius:9px;overflow:hidden;cursor:ew-resize;touch-action:none;color:#6B5A3C;background:linear-gradient(180deg,#BFAF8C,#A8976F);box-shadow:inset 0 2px 5px rgba(0,0,0,.5),inset 0 0 0 1px rgba(60,40,10,.5);transition:background .3s,color .3s}',
    '.xt-rd.on .xt-rd-dial{color:#4A2E08;background:radial-gradient(120% 140% at 50% 120%,#FFF3C4,#FFCF6A 55%,#E9A23A);box-shadow:inset 0 2px 5px rgba(120,60,0,.45),inset 0 0 0 1px rgba(60,40,10,.5),0 0 14px rgba(255,190,90,.45)}',
    '.xt-rd-dial em{position:absolute;left:5px;top:3px;font-style:normal;font-size:7.5px;font-weight:900;letter-spacing:.1em;opacity:.7}',
    '.xt-rd-nums{position:absolute;left:9%;right:9%;top:8%;height:12px}',
    '.xt-rd-dial.few .xt-rd-nums span:nth-child(even){display:none}',
    '.xt-rd-dial.nofm em{display:none}',
    '.xt-rd-nums span{position:absolute;top:0;transform:translateX(-50%);font-size:9px;font-weight:800;line-height:12px;font-variant-numeric:tabular-nums}',
    '.xt-rd-sc{position:absolute;left:9%;width:82%;top:calc(8% + 12px);height:calc(58% - 12px);min-height:9px}',
    '.xt-rd-marks{position:absolute;left:9%;right:9%;bottom:13%;height:5px}',
    '.xt-rd-marks i{position:absolute;top:0;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:currentColor;opacity:.75}',
    '.xt-rd-rail{position:absolute;left:9%;right:9%;top:0;bottom:0;pointer-events:none}',
    '.xt-rd-needle{position:absolute;top:5%;bottom:5%;left:0;width:2px;margin-left:-1px;border-radius:1px;background:#B8402A;box-shadow:0 0 0 .5px rgba(60,10,0,.4)}',
    '.xt-rd.on .xt-rd-needle{background:#E8321C;box-shadow:0 0 6px rgba(255,60,30,.8)}',
    '.xt-rd-lab{flex:none;height:20px;border-radius:6px;overflow:hidden;white-space:nowrap;background:#1D140C;box-shadow:inset 0 1px 3px rgba(0,0,0,.8),0 1px 0 rgba(255,255,255,.5);color:#8A7350;font-size:10.5px;font-weight:800;line-height:20px;letter-spacing:.06em;padding:0 8px}',
    '.xt-rd.on .xt-rd-lab{color:#FFC76A;text-shadow:0 0 6px rgba(255,170,60,.7)}',
    '.xt-rd-lab span{display:inline-block}',
    '.xt-rd-lab.run span{padding-left:100%;animation:xt-rd-mq 13s linear infinite}',
    '@keyframes xt-rd-mq{to{transform:translateX(-100%)}}',
    '.xt-rd-ctl{flex:2;min-height:0;display:flex;align-items:center;justify-content:space-around}',
    '.xt-rd-c{display:flex;flex-direction:column;align-items:center;gap:6px}',
    '.xt-rd-c small{font-size:8.5px;font-weight:900;letter-spacing:.14em;text-indent:.14em;color:#7A6038}',
    '.xt-rd .xt-rd-pw{position:relative;width:calc(var(--k,44px)*.74);height:calc(var(--k,44px)*.74);border-radius:50%;display:flex;align-items:center;justify-content:center;color:#F6ECD6;background:radial-gradient(circle at 35% 28%,#8A7A66,#3A2F25 70%);box-shadow:0 3px 5px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.35),0 0 0 2px #C9B68C,0 0 0 3px rgba(90,60,20,.5)}',
    '.xt-rd-pw i{position:absolute;right:-3px;top:-3px;width:7px;height:7px;border-radius:50%;background:#6A1D14;box-shadow:inset 0 1px 1px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.25)}',
    '.xt-rd.on .xt-rd-pw i{background:#FF5A3C;box-shadow:0 0 7px #FF5A3C,0 0 0 1px rgba(0,0,0,.25)}',
    '.xt-rd-knob{position:relative;width:var(--k,44px);height:var(--k,44px);border-radius:50%;cursor:grab;touch-action:none;background:repeating-conic-gradient(#2B231C 0 6deg,#5A4E42 6deg 12deg);box-shadow:0 4px 7px rgba(0,0,0,.5),0 0 0 2px #C9B68C,0 0 0 3px rgba(90,60,20,.5)}',
    '.xt-rd-knob.sm{width:calc(var(--k,44px)*.82);height:calc(var(--k,44px)*.82)}',
    '.xt-rd-knob::before{content:"";position:absolute;inset:11%;border-radius:50%;background:radial-gradient(circle at 36% 28%,#9A8B78,#3B3027 68%,#231B15);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 1px 2px rgba(0,0,0,.5)}',
    '.xt-rd-knob i{position:absolute;inset:0;transform:rotate(var(--r,0deg))}',
    '.xt-rd-knob i::after{content:"";position:absolute;left:50%;top:15%;width:3px;height:26%;margin-left:-1.5px;border-radius:2px;background:#FFE9B8;box-shadow:0 0 3px rgba(255,220,150,.7)}'
  );

  // =====================================================================
  //  14. asmr ASMR 音景（九軌合成環境音的混音台）
  //      每一軌：make(ac, 這一軌的音量節點) → 停止函式。全部是雜訊＋濾波＋包絡，沒有任何音檔。
  // =====================================================================
  function bq(a, type, f, q) { var n = a.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q != null) n.Q.value = q; return n; }
  function gn(a, v) { var g = a.createGain(); g.gain.value = v; return g; }
  function chain() { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); }
  var AS = [
    { k: 'rain', n: '雨聲', c: '#7FC4FF', d: 'M7 14.5a4 4 0 1 1 .9-7.9 5 5 0 0 1 9.6 1.9 3.3 3.3 0 0 1-.5 6M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3',
      make: function (a, out) {
        var n = noiseSrc(a, 'pink'), hp = bq(a, 'highpass', 1000, 0.5), lp = bq(a, 'lowpass', 7500, 0.5), g = gn(a, 0.5), n2 = noiseSrc(a, 'brown'), lp2 = bq(a, 'lowpass', 450, 0.5), g2 = gn(a, 0.22);
        chain(n, hp, lp, g, out); chain(n2, lp2, g2, out);
        var st = Sched(a, function (t) { puff(a, out, t, 0.025 + Math.random() * 0.04, { f: 2500 + Math.random() * 5000, q: 7, vol: 0.04 + Math.random() * 0.09 }); return 0.02 + Math.random() * 0.11; });
        return function () { st(); kill([n, hp, lp, g, n2, lp2, g2]); };
      } },
    { k: 'thunder', n: '雷鳴', c: '#FFD25A', d: 'M13 3L5.5 13.5H11l-1 7.5 7.5-10.5H12z',
      make: function (a, out) {
        return Sched(a, function (t) {
          var k, m = 2 + Math.floor(Math.random() * 3);
          if (Math.random() < 0.6) puff(a, out, t, 0.5, { f: 500 + Math.random() * 600, q: 0.7, vol: 0.2, att: 0.01 });
          for (k = 0; k < m; k++) puff(a, out, t + 0.05 + k * (0.25 + Math.random() * 0.5), 2.5 + Math.random() * 3, { kind: 'brown', ft: 'lowpass', f: 120 + Math.random() * 180, f2: 60, q: 0.7, vol: 0.95 - k * 0.12, att: 0.06 + Math.random() * 0.3 });
          return 8 + Math.random() * 14;
        }, 0.7);
      } },
    { k: 'wave', n: '海浪', c: '#5FE3D0', d: 'M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
      make: function (a, out) {
        var n = noiseSrc(a, 'pink'), lp = bq(a, 'lowpass', 620, 0.6), g = gn(a, 0.34), lfo = a.createOscillator(), lg = gn(a, 0.27), lf = gn(a, 430);
        var n2 = noiseSrc(a, 'white'), hp = bq(a, 'highpass', 3500, 0.5), g2 = gn(a, 0.035), l2 = gn(a, 0.03), n3 = noiseSrc(a, 'brown'), lp3 = bq(a, 'lowpass', 160, 0.5), g3 = gn(a, 0.3);
        lfo.frequency.value = 0.1; lfo.connect(lg); lg.connect(g.gain); lfo.connect(lf); lf.connect(lp.frequency); lfo.connect(l2); l2.connect(g2.gain); lfo.start();
        chain(n, lp, g, out); chain(n2, hp, g2, out); chain(n3, lp3, g3, out);
        return function () { kill([n, lp, g, lfo, lg, lf, n2, hp, g2, l2, n3, lp3, g3]); };
      } },
    { k: 'fire', n: '壁爐', c: '#FF8A4C', d: 'M12 3c1 3.5 5 5 5 9.5a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1.5 2 2 2 0-3-.5-5 1-7.5z',
      make: function (a, out) {
        var n = noiseSrc(a, 'brown'), lp = bq(a, 'lowpass', 320, 0.6), g = gn(a, 0.5), n2 = noiseSrc(a, 'pink'), bp = bq(a, 'bandpass', 900, 0.6), g2 = gn(a, 0.06);
        chain(n, lp, g, out); chain(n2, bp, g2, out);
        var st = Sched(a, function (t) {
          var big = Math.random() < 0.12;
          puff(a, out, t, big ? 0.03 : 0.006 + Math.random() * 0.012, { f: 1000 + Math.random() * 3800, q: 1.5, vol: big ? 0.5 : 0.08 + Math.random() * 0.3, att: 0.001 });
          if (big) vo(a, out, t, 190, 0.05, { vol: 0.12, glide: 70, att: 0.002 });
          return -Math.log(1 - Math.random() * 0.98) * 0.085 + 0.012;
        });
        return function () { st(); kill([n, lp, g, n2, bp, g2]); };
      } },
    { k: 'wind', n: '風聲', c: '#C8D6F5', d: 'M3 9h10a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7',
      make: function (a, out) {
        var n = noiseSrc(a, 'pink'), bp = bq(a, 'bandpass', 480, 1.1), g = gn(a, 0.5), n2 = noiseSrc(a, 'white'), bp2 = bq(a, 'bandpass', 1500, 9), g2 = gn(a, 0.02);
        chain(n, bp, g, out); chain(n2, bp2, g2, out);
        var st = Sched(a, function (t) { var p = Math.random(); bp.frequency.setTargetAtTime(280 + p * 700, t, 1.1); g.gain.setTargetAtTime(0.25 + p * 0.75, t, 1.3); bp2.frequency.setTargetAtTime(1100 + p * 1500, t, 1.4); g2.gain.setTargetAtTime(p > 0.6 ? 0.05 : 0.008, t, 1.2); return 1.4 + Math.random() * 2.6; });
        return function () { st(); kill([n, bp, g, n2, bp2, g2]); };
      } },
    { k: 'bug', n: '蟲鳴', c: '#A8E06A', d: 'M19 14.5A7.5 7.5 0 0 1 9.5 5 7.5 7.5 0 1 0 19 14.5zM16.5 3.5v3M15 5h3',
      make: function (a, out) {
        var n = noiseSrc(a, 'pink'), hp = bq(a, 'highpass', 5000, 0.5), g = gn(a, 0.012);
        chain(n, hp, g, out);
        function cricket(f, gap, vol) { return Sched(a, function (t) { var k, m = 3 + (Math.random() < 0.3 ? 1 : 0); for (k = 0; k < m; k++) vo(a, out, t + k * 0.052, f * (1 + (Math.random() - 0.5) * 0.01), 0.022, { vol: vol, att: 0.005, rel: 0.03 }); return gap * (0.85 + Math.random() * 0.5); }, 0.1 + Math.random() * 0.5); }
        var s1 = cricket(4400, 0.62, 0.05), s2 = cricket(4950, 0.95, 0.032), s3 = cricket(3700, 1.7, 0.022);
        return function () { s1(); s2(); s3(); kill([n, hp, g]); };
      } },
    { k: 'cafe', n: '咖啡廳', c: '#D9A066', d: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c0 1 1 1.5 1 2.5M12 3.5c0 1 1 1.5 1 2.5',
      make: function (a, out) {
        var n = noiseSrc(a, 'pink'), mix = gn(a, 0.55), nodes = [n, mix], n2 = noiseSrc(a, 'brown'), lp = bq(a, 'lowpass', 200, 0.5), g2 = gn(a, 0.3);
        var bands = [330, 620, 1100, 1900].map(function (f) { var bp = bq(a, 'bandpass', f, 1.6), g = gn(a, 0.5); chain(n, bp, g, mix); nodes.push(bp, g); return g; });
        mix.connect(out); chain(n2, lp, g2, out); nodes.push(n2, lp, g2);
        var s1 = Sched(a, function (t) { bands.forEach(function (g) { g.gain.setTargetAtTime(0.15 + Math.random() * 0.85, t, 0.12); }); return 0.12 + Math.random() * 0.25; });
        var s2 = Sched(a, function (t) { var f = 2100 + Math.random() * 1700; vo(a, out, t, f, 0.03, { vol: 0.035, att: 0.002, dec: 0.3, sus: 0.001, rel: 0.1 }); vo(a, out, t, f * 2.7, 0.02, { vol: 0.012, att: 0.002, dec: 0.12, sus: 0.001, rel: 0.05 }); if (Math.random() < 0.4) vo(a, out, t + 0.09, f * 1.12, 0.03, { vol: 0.025, att: 0.002, dec: 0.25, sus: 0.001, rel: 0.1 }); return 2 + Math.random() * 6; }, 1.5);
        return function () { s1(); s2(); kill(nodes); };
      } },
    { k: 'keys', n: '鍵盤', c: '#C4B5FD', d: 'M3.5 7h17v10h-17zM7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17.5 10.5h.01M8 14h8',
      make: function (a, out) {
        return Sched(a, function (t) {
          var sp = Math.random() < 0.09;
          puff(a, out, t, sp ? 0.03 : 0.014, { f: sp ? 1100 : 2000 + Math.random() * 2200, q: 1.6, vol: sp ? 0.34 : 0.16 + Math.random() * 0.14, att: 0.001 });
          vo(a, out, t, sp ? 110 : 150 + Math.random() * 70, 0.03, { vol: sp ? 0.14 : 0.07, glide: 80, att: 0.002 });
          puff(a, out, t + 0.05 + Math.random() * 0.03, 0.008, { f: 3200, q: 2, vol: 0.05 });
          return Math.random() < 0.13 ? 0.45 + Math.random() * 1.1 : 0.07 + Math.random() * 0.16;
        });
      } },
    { k: 'clock', n: '滴答', c: '#FF9DBC', d: I.clock,
      make: function (a, out) {
        var i = 0;
        return Sched(a, function (t) { var tk = i++ % 2 === 0; puff(a, out, t, 0.016, { f: tk ? 3300 : 2500, q: 6, vol: 0.55, att: 0.001 }); vo(a, out, t, tk ? 1900 : 1500, 0.012, { vol: 0.05, att: 0.001, rel: 0.02 }); return 1; });
      } }
  ];
  var AS_OFF = [0, 15, 30, 60];
  X.reg('asmr', {
    name: 'ASMR 音景', cat: 'media', size: 'L',
    desc: '九種現場合成的環境音可以同時開：雨、雷、海浪、壁爐、風、蟲鳴、咖啡廳、鍵盤、時鐘；可存三組預設、定時關閉',
    cfg: { lv: { rain: 0.7, thunder: 0.5, wave: 0.6, fire: 0.6, wind: 0.5, bug: 0.5, cafe: 0.5, keys: 0.5, clock: 0.5 }, on: ['rain', 'fire'], ps: [], off: 0, vol: 80 },
    fields: [['vol', 'num', '總音量', [10, 100]]],
    mount: function (el, ctx) {
      var root = h('div.xt.xt-as'), R = {}, lv = {}, onSet = {}, playing = false, chans = {}, master = null, ac = null, endAt = 0, armed = false, resume = false, lastKey = '';
      el.appendChild(root);
      function readCfg() {
        var c = ctx.cfg, l = c.lv && typeof c.lv === 'object' ? c.lv : {};
        AS.forEach(function (s) { lv[s.k] = clamp(l[s.k] == null ? 0.5 : l[s.k], 0, 1); onSet[s.k] = Array.isArray(c.on) && c.on.indexOf(s.k) >= 0; });
      }
      function onList() { return AS.filter(function (s) { return onSet[s.k]; }).map(function (s) { return s.k; }); }
      function persist(extra) { var l = {}; AS.forEach(function (s) { l[s.k] = +lv[s.k].toFixed(2); }); ctx.set(Object.assign({ lv: l, on: onList() }, extra || {})); }
      function presets() { var p = Array.isArray(ctx.cfg.ps) ? ctx.cfg.ps : []; return [0, 1, 2].map(function (i) { return p[i] && typeof p[i] === 'object' && p[i].lv ? p[i] : null; }); }
      // ---- 聲音 ----
      function startCh(s) {
        if (!ac || !master || chans[s.k]) return;
        var g = gn(ac, 0.0001), stop;
        g.gain.setTargetAtTime(lv[s.k], ac.currentTime, 0.25); g.connect(master);
        try { stop = s.make(ac, g); } catch (e) { stop = function () {}; }
        chans[s.k] = { g: g, stop: stop };
      }
      function stopCh(k) {
        var c = chans[k]; if (!c) return;
        delete chans[k];
        try { c.stop(); } catch (e) {}
        try { c.g.gain.cancelScheduledValues(ac.currentTime); c.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.04); } catch (e) {}
        setTimeout(function () { try { c.g.disconnect(); } catch (e) {} }, 500);
      }
      function play(fromClick) {
        var a = fromClick ? acGet() : acIf();
        if (!a || !isLive(ctx)) return false;
        ac = a;
        if (!master) { master = gn(a, clamp(ctx.cfg.vol, 10, 100) / 100); master.connect(a.destination); }
        AS.forEach(function (s) { if (onSet[s.k]) startCh(s); });
        playing = true;
        var m = AS_OFF.indexOf(ctx.cfg.off) > 0 ? ctx.cfg.off : 0;
        endAt = m ? Date.now() + m * 60000 : 0;
        return true;
      }
      function halt() {
        Object.keys(chans).forEach(stopCh);
        if (master) { var m = master; master = null; setTimeout(function () { try { m.disconnect(); } catch (e) {} }, 600); }
        playing = false; endAt = 0;
      }
      function reconcile() { if (!playing) return; AS.forEach(function (s) { if (onSet[s.k]) { if (chans[s.k]) chans[s.k].g.gain.setTargetAtTime(lv[s.k], ac.currentTime, 0.05); else startCh(s); } else stopCh(s.k); }); }
      // ---- 操作 ----
      function toggleMaster() {
        if (!isLive(ctx)) return;
        if (playing) { halt(); paint(); return; }
        if (!onList().length) { onSet.rain = true; persist(); }
        if (!play(true)) ctx.toast('這個裝置現在沒辦法出聲');
        paint();
      }
      function toggleCh(s) {
        if (!isLive(ctx)) return;
        onSet[s.k] = !onSet[s.k];
        if (onSet[s.k] && !playing) play(true); else if (playing) { reconcile(); if (!onList().length) halt(); }
        persist(); paint();
      }
      function setLv(k, v) { lv[k] = clamp(v, 0, 1); if (chans[k]) chans[k].g.gain.setTargetAtTime(lv[k], ac.currentTime, 0.03); paintCh(k); }
      function cycleOff() {
        if (!isLive(ctx)) return;
        var i = (Math.max(0, AS_OFF.indexOf(ctx.cfg.off)) + 1) % AS_OFF.length, m = AS_OFF[i];
        endAt = playing && m ? Date.now() + m * 60000 : 0;
        ctx.set({ off: m });
      }
      function slot(i) {
        if (!isLive(ctx)) return;
        var p = presets();
        if (armed) {
          var l = {}, arr; AS.forEach(function (s) { l[s.k] = +lv[s.k].toFixed(2); });
          arr = p.map(function (x) { return x || null; }); arr[i] = { lv: l, on: onList() };
          armed = false; ctx.set({ ps: arr }); ctx.toast('已存到預設 ' + (i + 1));
          return;
        }
        if (!p[i]) { ctx.toast('預設 ' + (i + 1) + ' 還是空的：先按「存」，再點這一格'); return; }
        AS.forEach(function (s) { if (p[i].lv[s.k] != null) lv[s.k] = clamp(p[i].lv[s.k], 0, 1); onSet[s.k] = Array.isArray(p[i].on) && p[i].on.indexOf(s.k) >= 0; });
        reconcile(); if (playing && !onList().length) halt();
        persist(); paint();
      }
      // ---- 畫面 ----
      function build() {
        X.clear(root); R = { ch: {} };
        var compact = ctx.h < 250, narrow = ctx.w < 250, two = narrow && ctx.h >= 300;
        root.classList.toggle('cmp', compact); root.classList.toggle('nar', narrow && !two); root.classList.toggle('two', two); root.classList.toggle('tight', ctx.w < 300);
        R.master = h('button.xt-as-master', { 'aria-label': '播放或停止', onClick: toggleMaster });
        R.stat = h('span');
        R.timer = h('button.csx-chip.xt-as-timer', { 'aria-label': '定時關閉', onClick: cycleOff }, X.icon(I.clock, 12, 2.2), R.tt = h('span'));
        R.slots = [0, 1, 2].map(function (i) { return h('button.xt-as-slot', { 'aria-label': '預設 ' + (i + 1), onClick: function () { slot(i); } }, String(i + 1)); });
        R.save = h('button.xt-as-slot.sv', { 'aria-label': '把現在的組合存成預設', onClick: function () { if (!isLive(ctx)) return; armed = !armed; paint(); } }, '存');
        var pre = h('div.xt-as-pre', compact || narrow ? null : h('small', '預設'), R.slots, R.save, compact || narrow ? null : (R.hint = h('em')));
        R.mix = X.hot(h('div.xt-as-mix'));
        AS.forEach(function (s) {
          var led = h('i.led'), ic = h('button.xt-as-ic', { 'aria-label': s.n, onClick: function () { toggleCh(s); } }, X.icon(s.d, 15, 2), led);
          var fill = h('i.fill'), cap = h('i.cap'), fd = X.hot(h('div.xt-as-fd', { role: 'slider', 'aria-label': s.n + '音量' }, h('i.trk', fill), cap));
          var col = h('div.xt-as-ch', { style: { '--cc': s.c } }, ic, fd, h('small', s.n.slice(0, 2)));
          R.ch[s.k] = { el: col, fill: fill, cap: cap, fd: fd };
          var dragging = false, rect = null, mv = function (e) { setLv(s.k, 1 - (e.clientY - rect.top - 6) / Math.max(10, rect.height - 12)); };
          fd.addEventListener('pointerdown', function (e) { if (!isLive(ctx)) return; dragging = true; rect = fd.getBoundingClientRect(); try { fd.setPointerCapture(e.pointerId); } catch (er) {} mv(e); e.preventDefault(); });
          fd.addEventListener('pointermove', function (e) { if (dragging) mv(e); });
          var end = function () { if (!dragging) return; dragging = false; persist(); };
          fd.addEventListener('pointerup', end); fd.addEventListener('pointercancel', end);
          R.mix.appendChild(col);
        });
        if (compact) root.appendChild(h('div.xt-as-hd', R.master, R.timer, h('span', { style: 'flex:1' }), pre));
        else if (narrow) root.appendChild(h('div.xt-as-hd', R.master, h('span', { style: 'flex:1' }), R.timer));
        else root.appendChild(h('div.xt-as-hd', R.master, h('div.xt-as-ttl', h('b', 'ASMR 音景'), R.stat), R.timer));
        root.appendChild(R.mix);
        if (!compact) root.appendChild(pre);
      }
      function paintCh(k) { var c = R.ch[k]; if (!c) return; c.el.classList.toggle('on', !!onSet[k]); c.fill.style.height = (lv[k] * 100).toFixed(1) + '%'; c.cap.style.bottom = 'calc(6px + (100% - 12px) * ' + lv[k].toFixed(3) + ')'; c.fd.setAttribute('aria-valuenow', Math.round(lv[k] * 100)); }
      function paintTimer(now) {
        var m = AS_OFF.indexOf(ctx.cfg.off) > 0 ? ctx.cfg.off : 0, txt;
        if (playing && endAt) { var l = Math.max(0, Math.ceil((endAt - now) / 1000)); txt = p2(Math.floor(l / 60)) + ':' + p2(l % 60); }
        else txt = m ? m + ' 分' : '不定時';
        if (R.tt.textContent !== txt) R.tt.textContent = txt;
        R.timer.classList.toggle('on', !!m);
      }
      function paint() {
        var n = onList().length, p = presets();
        root.classList.toggle('playing', playing);
        X.clear(R.master).appendChild(sol(playing ? I.pause : I.play, 15));
        if (R.stat) R.stat.textContent = playing ? '正在播 ' + n + ' 種聲音' : n ? '選了 ' + n + ' 種，按播放開始' : '點圖示挑幾種聲音';
        AS.forEach(function (s) { paintCh(s.k); });
        R.slots.forEach(function (b, i) { b.classList.toggle('has', !!p[i]); b.classList.toggle('arm', armed); });
        R.save.classList.toggle('on', armed);
        if (R.hint) R.hint.textContent = armed ? '點一格存進去' : '';
        paintTimer(Date.now());
      }
      function sync() {
        var key = [ctx.w, ctx.h].join('|');
        root.classList.toggle('xt-still', still(ctx));
        readCfg();
        if (key !== lastKey) { lastKey = key; build(); }
        if (!isLive(ctx) && playing) halt();
        if (master) master.gain.setTargetAtTime(clamp(ctx.cfg.vol, 10, 100) / 100, ac.currentTime, 0.05);
        reconcile();
        paint();
      }
      sync();
      return {
        update: function (c) { ctx = c; sync(); },
        tick: function (now) {
          if (playing && endAt && now >= endAt) { halt(); paint(); ctx.toast('ASMR 音景已經定時關閉'); return; }
          paintTimer(now);
        },
        pause: function (v) {
          root.classList.toggle('xt-paused', !!v);
          if (v) { resume = playing; var keep = endAt; halt(); endAt = keep; paint(); }
          else if (resume) { resume = false; var e2 = endAt; if (play(false)) { if (e2) endAt = e2; } paint(); }
        },
        destroy: function () { resume = false; halt(); }
      };
    }
  });
  CSS.push(
    '.xt-as{display:flex;flex-direction:column;padding:12px;gap:9px}',
    '.xt-as-hd{flex:none;display:flex;align-items:center;gap:9px;min-width:0}',
    '.xt-as .xt-as-master{flex:none;width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--c);color:#1B1630;box-shadow:0 8px 16px -8px var(--c),inset 0 1px 0 rgba(255,255,255,.5)}',
    '.xt-as.playing .xt-as-master{animation:xt-as-breathe 2.6s ease-in-out infinite}',
    '@keyframes xt-as-breathe{50%{box-shadow:0 0 0 6px color-mix(in srgb,var(--c) 22%,transparent),0 8px 16px -8px var(--c),inset 0 1px 0 rgba(255,255,255,.5)}}',
    '.xt-as-ttl{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}',
    '.xt-as-ttl b{font-size:1.1em;font-weight:900;letter-spacing:.04em;white-space:nowrap}',
    '.xt-as-ttl span{font-size:.78em;font-weight:700;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-as .xt-as-timer{flex:none;height:28px;font-variant-numeric:tabular-nums}',
    '.xt-as-mix{flex:1;min-height:0;display:flex;padding:9px 5px 7px;border-radius:17px;color:#D6DCEC;background:linear-gradient(180deg,#23252F,#14151B);box-shadow:inset 0 2px 5px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,255,255,.07),0 1px 0 rgba(255,255,255,.14)}',
    '.xt-as-ch{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px}',
    '.xt-as .xt-as-ic{position:relative;flex:none;width:28px;height:28px;border-radius:9px;display:flex;align-items:center;justify-content:center;color:#8E96AA;background:linear-gradient(180deg,#3A3D4A,#262833);box-shadow:0 2px 3px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.12)}',
    '.xt-as-ch.on .xt-as-ic{color:#14151B;background:linear-gradient(180deg,color-mix(in srgb,var(--cc) 80%,#fff),var(--cc));box-shadow:0 0 12px -2px var(--cc),inset 0 1px 0 rgba(255,255,255,.5)}',
    '.xt-as-ic .led{position:absolute;right:-2px;top:-2px;width:6px;height:6px;border-radius:50%;background:#3A3D4A;box-shadow:0 0 0 1.5px #14151B}',
    '.xt-as-ch.on .led{background:#7CFFB0;box-shadow:0 0 0 1.5px #14151B,0 0 6px #7CFFB0}',
    '.xt-as-fd{position:relative;flex:1;min-height:20px;width:100%;max-width:34px;cursor:ns-resize;touch-action:none}',
    '.xt-as-fd .trk{position:absolute;left:50%;top:6px;bottom:6px;width:5px;margin-left:-2.5px;border-radius:3px;background:#07080B;box-shadow:inset 0 1px 2px rgba(0,0,0,.9),0 1px 0 rgba(255,255,255,.08);display:flex;align-items:flex-end;overflow:hidden}',
    '.xt-as-fd .fill{display:block;width:100%;border-radius:3px;background:#555B6E}',
    '.xt-as-ch.on .fill{background:linear-gradient(180deg,var(--cc),color-mix(in srgb,var(--cc) 55%,#14151B))}',
    '.xt-as-fd .cap{position:absolute;left:50%;width:22px;height:12px;margin:0 0 -6px -11px;border-radius:4px;background:linear-gradient(180deg,#F1F3F8 0 42%,#3A3D4A 42% 58%,#C9CEDA 58%);box-shadow:0 3px 5px rgba(0,0,0,.6),inset 0 0 0 1px rgba(0,0,0,.25)}',
    '.xt-as-ch small{flex:none;font-size:10px;font-weight:800;line-height:1.1;white-space:nowrap;opacity:.55}',
    '.xt-as-ch.on small{opacity:1;color:var(--cc)}',
    '.xt-as-pre{flex:none;display:flex;align-items:center;gap:6px;min-width:0}',
    '.xt-as-pre small{font-size:.78em;font-weight:800;color:var(--ink2);letter-spacing:.1em}',
    '.xt-as-pre em{flex:1;min-width:0;font-style:normal;font-size:.76em;font-weight:700;color:var(--ink2);text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.xt-as .xt-as-slot{flex:none;width:30px;height:28px;border-radius:10px;font-size:.88em;font-weight:900;display:flex;align-items:center;justify-content:center;color:var(--ink2);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 20%,transparent)}',
    '.xt-as .xt-as-slot.has{color:var(--ink);background:color-mix(in srgb,var(--ink) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 16%,transparent)}',
    '.xt-as .xt-as-slot.arm{box-shadow:inset 0 0 0 1.5px var(--c);animation:xt-as-arm 1s ease-in-out infinite}',
    '@keyframes xt-as-arm{50%{box-shadow:inset 0 0 0 1.5px var(--c),0 0 0 3px color-mix(in srgb,var(--c) 28%,transparent)}}',
    '.xt-as .xt-as-slot.sv{width:auto;padding:0 11px;color:var(--ink);background:color-mix(in srgb,var(--ink) 10%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 14%,transparent);animation:none}',
    '.xt-as .xt-as-slot.sv.on{background:var(--c);color:#1B1630;box-shadow:none}',
    '.xt-as.cmp{padding:9px 10px;gap:6px}.xt-as.cmp .xt-as-master{width:30px;height:30px}.xt-as.cmp .xt-as-mix{padding:6px 4px 5px;border-radius:14px}.xt-as.cmp .xt-as-ch{gap:3px}.xt-as.cmp .xt-as-ic{width:24px;height:24px;border-radius:8px}.xt-as.cmp .xt-as-slot{width:26px;height:26px}.xt-as.cmp .xt-as-slot.sv{width:auto;padding:0 9px}.xt-as.cmp .xt-as-timer{height:26px}',
    '.xt-as.nar .xt-as-mix{overflow-x:auto;overflow-y:hidden;scrollbar-width:none;touch-action:pan-x}.xt-as.nar .xt-as-mix::-webkit-scrollbar{display:none}.xt-as.nar .xt-as-ch{flex:none;width:33px}',
    '.xt-as.tight .xt-as-ic{width:24px;height:24px;border-radius:8px}.xt-as.tight .xt-as-mix{padding-left:3px;padding-right:3px}.xt-as.tight .xt-as-fd .cap{width:20px;margin-left:-10px}',
    '.xt-as.tight .xt-as-ch small{font-size:9.5px}.xt-as.tight.cmp .xt-as-timer span{display:none}.xt-as.tight.cmp .xt-as-timer{padding:0;width:26px}',
    '.xt-as.two .xt-as-mix{flex-wrap:wrap;align-content:stretch;row-gap:9px;padding:9px 4px 7px}.xt-as.two .xt-as-ch{flex:0 0 20%;height:calc(50% - 4.5px)}.xt-as.two .xt-as-pre{justify-content:space-between}',
    '.xt-as.nar.cmp{padding:9px}.xt-as.nar.cmp .xt-as-hd{gap:4px}.xt-as.nar.cmp .xt-as-hd>span{display:none}.xt-as.nar.cmp .xt-as-master{width:26px;height:26px}.xt-as.nar.cmp .xt-as-timer span{display:none}.xt-as.nar.cmp .xt-as-timer{padding:0;width:26px}.xt-as.nar.cmp .xt-as-pre{gap:2px;margin-left:auto}.xt-as.nar.cmp .xt-as-slot{width:19px;border-radius:8px}.xt-as.nar.cmp .xt-as-slot.sv{width:26px;padding:0}'
  );

  X.css('time', CSS.join('\n'));
})();
