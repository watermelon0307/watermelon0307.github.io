/* 失控貓咪 CAT PANIC! —— 音效（os/panic-sfx.js）
 * 一般 <script>：window.PanicSfx。全部用 WebAudio 即時合成（振盪器、噪音、濾波、包絡），不下載任何音檔、不連網路；
 * 瀏覽器沒有 WebAudio 時，所有呼叫都安靜地什麼都不做。音色方向：軟萌、Q 彈、像卡通，不刺耳。
 *
 *   unlock()                  在使用者手勢（pointerdown／touchend）裡呼叫：建立／喚醒 AudioContext，播一格無聲緩衝（iOS 需要）；可重複呼叫
 *   setVolume(v) / volume()   主音量 0..1（超出範圍會夾住；非數字忽略）
 *   setEnabled(b) / enabled() 開關（關掉時會順便 stop()）
 *   play(name, opts)          射後不理；未知名稱不做事、永不丟例外
 *                             opts.pitch 音高倍率（不同貓咪不同聲線，0.5..2）；opts.gain 額外音量 0..1
 *   stop()                    約 120 ms 內淡出所有正在響的聲音（離開牌桌時用）
 *   NAMES                     支援的音效名稱陣列
 *
 *   測試用（遊戲不需要）：_render(name, opts, cfg) → Promise<AudioBuffer>（用 OfflineAudioContext 離線算出同一套聲音）
 *                         _active() → 目前還在追蹤中的聲部數
 */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  var MAXV = 24;        // 同時發聲上限（一次 play() 算一個聲部；超過時淡出最舊的）
  var TRIM = 1.3;       // 主輸出微調：音量 1 時最大聲的音效（alarm／win）峰值約 −6 dBFS
  var E = null;         // 即時引擎（第一次 unlock()／play() 時才建立）
  var vol = 0.8, on = true;
  var X = null;         // 目前正在搭建的音效目標 { c, v, nb, P }（同步執行，所以可以安全地暫存在這裡）
  var CURVE = null, SILENT = null;

  var NAMES = [
    'tap', 'error', 'tick', 'turn', 'toast',
    'deal', 'draw', 'flip', 'play', 'give', 'steal', 'bury', 'shuffle',
    'nope', 'zoom', 'dayoff', 'vision', 'fate', 'favor', 'bottom', 'reverse', 'target', 'xray', 'clone', 'combo', 'five',
    'meow', 'purr', 'hiss',
    'alarm', 'calm', 'out', 'win', 'lose', 'panicNear'
  ];

  // 混音台（dB）：每個音效先各自設計，再在這裡統一調整相對音量
  // 介面最小聲、卡牌中等、功能牌與貓咪稍大、大場面最大
  var MIX = {
    tap: 4.5, error: -5.5, tick: 9, turn: 3.5, toast: 7,
    deal: 10, draw: 5.5, flip: 6, play: 5, give: 5.5, steal: 5, bury: 4.5, shuffle: 2,
    nope: 7, zoom: 2.5, dayoff: 2.5, vision: 3, fate: -4, favor: 4.5, bottom: 6, reverse: 3.5, target: 8, xray: 2.5, clone: 5.5, combo: 2, five: 2.5,
    meow: 4, purr: 1, hiss: 2.5,
    alarm: 0, calm: 2.5, out: 2.5, win: 0, lose: -0.5, panicNear: -4
  };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function cl(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function hz(root, semi) { return root * Math.pow(2, semi / 12); }
  function safe(fn) { try { return fn(); } catch (e) { /* 音效失敗絕不影響遊戲 */ } }
  function quiet(p) { if (p && p.then) p.then(null, function () {}); }

  // 最後一道保險：柔性削峰（0.6 以下完全線性，之上平滑飽和，輸出上限約 0.86）
  function clipCurve() {
    if (CURVE) return CURVE;
    var n = 4097, c = new Float32Array(n), i, x, ax, y, e2;
    for (i = 0; i < n; i++) {
      x = i / (n - 1) * 2 - 1; ax = Math.abs(x);
      if (ax <= 0.6) y = ax;
      else { e2 = Math.exp(2 * (ax - 0.6) / 0.3); y = 0.6 + 0.3 * (e2 - 1) / (e2 + 1); }
      c[i] = x < 0 ? -y : y;
    }
    CURVE = c;
    return c;
  }

  // ───────── 引擎：聲部 → 圖層(乾聲＋殘響) → 匯流排 → 高通 40 → 低通 8.5k → 壓縮 → 微調 → 主音量 → 削峰 → 喇叭 ─────────
  function makeEngine(c, cfg) {
    cfg = cfg || {};
    var e = { c: c, voices: [] };
    e.bus = c.createGain();
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 40; hp.Q.value = 0.7;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 8500; lp.Q.value = 0.6;
    var comp = c.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.003; comp.release.value = 0.22;
    var trim = c.createGain(); trim.gain.value = TRIM;
    e.out = c.createGain(); e.out.gain.value = vol;
    e.bus.connect(hp); hp.connect(lp); lp.connect(comp); comp.connect(trim); trim.connect(e.out);
    if (cfg.noClip) e.out.connect(c.destination);
    else { var ws = c.createWaveShaper(); ws.curve = clipCurve(); e.out.connect(ws); ws.connect(c.destination); }
    // 2 秒白噪音（迴圈播放、隨機起點）
    var n = Math.floor(c.sampleRate * 2), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    e.nb = b;
    e.layer = makeLayer(e);
    return e;
  }

  // 圖層：一個乾聲入口＋一組輕柔殘響（六條互質延遲、低通回授、左右分開）。stop() 時整層淡出、換新的一層
  function makeLayer(e) {
    var c = e.c, L = { out: c.createGain(), dry: c.createGain(), vin: c.createGain(), nodes: [] };
    var hp = c.createBiquadFilter(), wet = c.createGain(), mg = c.createChannelMerger(2);
    hp.type = 'highpass'; hp.frequency.value = 380; wet.gain.value = 0.26;
    L.dry.connect(L.out); L.vin.connect(hp);
    var T = [0.0431, 0.0557, 0.0677, 0.0809, 0.0347, 0.0937];
    for (var i = 0; i < T.length; i++) {
      var dl = c.createDelay(0.2), f = c.createBiquadFilter(), fb = c.createGain();
      dl.delayTime.value = T[i]; f.type = 'lowpass'; f.frequency.value = 4200 - i * 320; fb.gain.value = 0.7 - i * 0.018;
      hp.connect(dl); dl.connect(f); f.connect(fb); fb.connect(dl); f.connect(mg, 0, i % 2);
      L.nodes.push(dl, f, fb);
    }
    mg.connect(wet); wet.connect(L.out); L.out.connect(e.bus);
    L.nodes.push(L.out, L.dry, L.vin, hp, wet, mg);
    return L;
  }

  // ───────── 參數自動化 ─────────
  // spec：數字＝定值；陣列 [[秒, 值], ...]＝從第一點開始依序滑到各點（頻率用指數、聲像用線性）
  function auto(p, t, spec, mul, lin, lo, hi) {
    if (typeof spec === 'number') { p.setValueAtTime(cl(spec * mul, lo, hi), t); return; }
    p.setValueAtTime(cl(spec[0][1] * mul, lo, hi), t + spec[0][0]);
    for (var i = 1; i < spec.length; i++) {
      var v = cl(spec[i][1] * mul, lo, hi), tt = t + spec[i][0];
      if (lin) p.linearRampToValueAtTime(v, tt); else p.exponentialRampToValueAtTime(v, tt);
    }
  }

  // 包絡：預設＝線性起音 a →（保持 hold）→ 指數衰減到 d；o.env = [[秒, 0..1], ...] 自訂形狀（線性連接）
  function envelope(p, t, o, d) {
    var pk = Math.max(0.0001, o.g || 0.1), i;
    if (o.env) {
      p.setValueAtTime(o.env[0][1] * pk, t + o.env[0][0]);
      for (i = 1; i < o.env.length; i++) p.linearRampToValueAtTime(Math.max(0, o.env[i][1] * pk), t + o.env[i][0]);
      return;
    }
    var a = o.a || 0.004;
    p.setValueAtTime(0, t);
    p.linearRampToValueAtTime(pk, t + a);
    if (o.hold) p.setValueAtTime(pk, t + a + o.hold);
    p.exponentialRampToValueAtTime(0.0001, t + d);
  }

  // ───────── 基本聲源：src →（高通/帶通/低通，可掃頻）→（調幅）→ 包絡 →（聲像）→ 聲部乾聲＋殘響送出 ─────────
  // o: t 起點, d 長度, g 峰值, a 起音, hold, env, hp/bp/lp(+q/hq/lq), am [速率, 深度], pan(數字或陣列), send
  function chain(src, o, lfos, isNoise, off) {
    var c = X.c, v = X.v, P = X.P, t = o.t, ny = c.sampleRate * 0.45, ns = [src], last = src, n, i;
    var d = o.env ? o.env[o.env.length - 1][0] : o.d;
    for (i = 0; i < lfos.length; i++) ns.push(lfos[i]);
    function filt(type, spec, q) {
      n = c.createBiquadFilter(); n.type = type; n.Q.value = q;
      auto(n.frequency, t, spec, P, false, 30, ny);
      last.connect(n); last = n; ns.push(n);
    }
    if (o.hp) filt('highpass', o.hp, o.hq || 0.7);
    if (o.bp) filt('bandpass', o.bp, o.q || 1);
    if (o.lp) filt('lowpass', o.lp, o.lq || 0.7);
    else if (isNoise) filt('lowpass', 6500, 0.5);   // 噪音一律低通（−6 dB @ 6.5 kHz，8 kHz 以上大幅衰減），避免沙沙刺耳
    if (o.am) {   // 調幅（呼嚕、zzz、摩擦顆粒）
      var ag = c.createGain(), al = c.createOscillator(), ad = c.createGain(), dp = o.am[1];
      ag.gain.value = 1 - dp / 2; ad.gain.value = dp / 2;
      al.type = o.am[2] || 'sine'; al.frequency.value = o.am[0];
      al.connect(ad); ad.connect(ag.gain); last.connect(ag); last = ag;
      ns.push(ag, al, ad); lfos.push(al);
    }
    var g = c.createGain();
    envelope(g.gain, t, o, d);
    last.connect(g); last = g; ns.push(g);
    if (o.pan && c.createStereoPanner) {
      n = c.createStereoPanner(); auto(n.pan, t, o.pan, 1, true, -1, 1);
      last.connect(n); last = n; ns.push(n);
    }
    last.connect(v.g);
    if (o.send) { n = c.createGain(); n.gain.value = o.send; last.connect(n); n.connect(v.s); ns.push(n); }
    var end = t + d + 0.03;
    v.pending++; v.srcs.push(src);
    src.onended = function () {
      for (var k = 0; k < ns.length; k++) { try { ns[k].disconnect(); } catch (er) {} }
      done(v);
    };
    if (off != null) src.start(t, off); else src.start(t);
    src.stop(end);
    for (i = 0; i < lfos.length; i++) if (lfos[i].start) { lfos[i].start(t); lfos[i].stop(end); v.srcs.push(lfos[i]); }
    if (end > v.end) v.end = end;
    return end;
  }

  // 振盪器：f 可為數字或 [[秒, Hz], ...]；f2/gt 簡易滑音；type；det 音分；vib [速率, 音分, 漸入秒]
  function tone(o) {
    var c = X.c, lfos = [], t = o.t, f = o.f;
    if (typeof f === 'number') {
      if (!(f > 0) || f * X.P > 12000) return;   // 太高的泛音直接略過（手機喇叭也放不出來，只會刺耳）
      if (o.f2) f = [[0, f], [o.gt || o.d, o.f2]];
    }
    var s = c.createOscillator();
    s.type = o.type || 'sine';
    auto(s.frequency, t, f, X.P, false, 20, c.sampleRate * 0.45);
    if (o.det) s.detune.setValueAtTime(o.det, t);
    if (o.vib) {
      var l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib[0];
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib[1], t + (o.vib[2] || 0.01));
      l.connect(lg); lg.connect(s.detune); lfos.push(l, lg);
    }
    chain(s, o, lfos, false);
  }

  // 噪音：配合濾波／掃頻／調幅
  function noise(o) {
    var s = X.c.createBufferSource();
    s.buffer = X.nb; s.loop = true;
    if (o.rate) s.playbackRate.value = o.rate;
    chain(s, o, [], true, Math.random() * 1.6);
  }

  // ───────── 樂器與小積木 ─────────
  // 鐘琴（自由振動棒泛音 1 : 2.76 : 5.4），亮晶晶
  function bell(t, f, g, d, pan, send, det) {
    tone({ t: t, f: f, d: d, g: g, a: 0.002, pan: pan, send: send, det: det });
    tone({ t: t, f: f * 2.76, d: d * 0.4, g: g * 0.28, a: 0.001, pan: pan, send: send, det: det });
    tone({ t: t, f: f * 5.4, d: d * 0.16, g: g * 0.08, a: 0.001, pan: pan, det: det });
  }
  // 小星星（只有兩個泛音、比較省節點）
  function twinkle(t, f, g, d, pan, send) {
    tone({ t: t, f: f, d: d, g: g, a: 0.002, pan: pan, send: send });
    tone({ t: t, f: f * 2.76, d: d * 0.35, g: g * 0.22, a: 0.001, pan: pan });
  }
  // 馬林巴（基音＋約 4 倍泛音＋軟槌輕敲），溫暖的木頭感
  function mallet(t, f, g, d, pan, send) {
    tone({ t: t, f: f, d: d, g: g, a: 0.003, pan: pan, send: send });
    tone({ t: t, f: f * 3.93, d: d * 0.2, g: g * 0.2, a: 0.001, pan: pan, send: send ? send * 0.5 : 0 });
    noise({ t: t, d: 0.014, g: g * 0.22, a: 0.001, bp: Math.min(f * 3, 3600), q: 1.5, pan: pan });
  }
  // 泡泡「啵」：正弦往上急滑
  function pop(t, f, g, pan) {
    tone({ t: t, f: [[0, f * 0.5], [0.022, f], [0.08, f * 1.06]], d: 0.085, g: g, a: 0.003, pan: pan });
  }
  function click(t, g, f, pan) { noise({ t: t, d: 0.016, g: g, a: 0.001, bp: f || 2600, q: 1.2, pan: pan }); }
  // 紙箱蓋「噗通」：悶的低通噪音＋往下掉的正弦
  function flap(t, g, pan) {
    noise({ t: t, d: 0.1, g: g, a: 0.003, lp: [[0, 1200], [0.1, 260]], lq: 0.8, pan: pan });
    tone({ t: t, f: 170, f2: 95, d: 0.11, g: g * 0.7, a: 0.003, pan: pan });
    tone({ t: t, f: 340, f2: 200, d: 0.07, g: g * 0.4, a: 0.002, pan: pan });   // 手機喇叭聽得到的那一層
  }
  // 咻：帶通噪音掃頻＋聲像移動
  function swish(t, d, g, bp, pan) {
    noise({ t: t, env: [[0, 0], [d * 0.45, 1], [d, 0]], g: g, bp: bp, q: 1.1, pan: pan });
  }
  // 嘻：小小的上滑啾聲
  function chirp(t, f, g, pan) {
    tone({ t: t, f: [[0, f * 0.85], [0.035, f * 1.15], [0.055, f]], env: [[0, 0], [0.008, 1], [0.03, 0.6], [0.055, 0]], g: g, type: 'triangle', lp: 3200, pan: pan });
  }
  // 「嗯」：三角波＋低通由閉到開（鼻音 n → 母音 uh）
  function hum(t, f, d, g) {
    var env = [[0, 0], [0.02, 1], [d * 0.6, 0.8], [d, 0]];
    tone({ t: t, f: [[0, f], [d, f * 0.96]], env: env, g: g, type: 'triangle', lp: [[0, 420], [d * 0.4, 1300], [d, 700]] });
    tone({ t: t, f: [[0, f * 0.5], [d, f * 0.48]], env: env, g: g * 0.5 });
  }
  // 心跳「咚」
  function beat(t, g) {
    tone({ t: t, f: 92, f2: 54, d: 0.2, g: g * 0.7, a: 0.006 });                     // 耳機聽得到的低頻
    tone({ t: t, f: 330, f2: 180, d: 0.11, g: g * 0.45, a: 0.006 });                 // 手機喇叭聽得到的那一層
    noise({ t: t, d: 0.09, g: g * 0.8, a: 0.005, lp: [[0, 950], [0.09, 280]], lq: 0.8 });
  }
  // 喇叭「哇」：鋸齒波穿過會開合的共振低通
  function wah(t, f, d, g, last) {
    var env = [[0, 0], [0.03, 1], [d * 0.7, 0.75], [d, 0]];
    tone({ t: t, f: last ? [[0, f], [d * 0.3, f], [d, f * 0.93]] : f, env: env, g: g, type: 'sawtooth',
      lp: [[0, 320], [d * 0.32, 1500], [d, 420]], lq: 2.6, vib: last ? [5.5, 28, 0.12] : null });
    tone({ t: t, f: last ? [[0, f], [d * 0.3, f], [d, f * 0.93]] : f, env: env, g: g * 0.5, type: 'triangle', lp: 1200 });
  }

  // ───────── 喵 ─────────
  // 兩個帶通鋸齒波（共振峰 F1／F2）＋一個三角波打底；音高先升後降（依 k 不同形狀），共振峰走「m-i-a-o」；
  // 每次呼叫都會微調音高、長度、峰點與共振峰，重複播放不會一模一樣
  var MEW = {
    meow: [[0, 0.8], [-1, 1.18], [0.7, 1.02], [1, 0.72]],
    sad: [[0, 0.96], [0.16, 1.03], [0.55, 0.85], [1, 0.6]],
    panic: [[0, 0.78], [0.45, 1.28], [0.8, 1.5], [1, 1.4]],
    happy: [[0, 0.84], [0.3, 1.16], [0.62, 1.03], [1, 1.14]],
    proud: [[0, 0.88], [0.22, 1.18], [0.65, 1.12], [1, 0.84]],
    blip: [[0, 0.88], [0.45, 1.14], [1, 0.9]]
  };
  function mew(t, o) {
    var shape = MEW[o.k] || MEW.meow, f = (o.f || 690) * rnd(0.95, 1.05), d = (o.d || 0.42) * rnd(0.92, 1.08);
    var m = rnd(0.27, 0.37), fs = rnd(0.95, 1.06), g = o.g || 0.1, pan = o.pan || 0, i, fp = [];
    for (i = 0; i < shape.length; i++) fp.push([(shape[i][0] < 0 ? m : shape[i][0]) * d, f * shape[i][1]]);
    var mp = o.k === 'panic' ? 0.5 : m;   // 嘴巴張最大的時刻
    var F1 = [[0, 520 * fs], [mp * d, 1250 * fs], [d, 680 * fs]];
    var F2 = [[0, 2100 * fs], [mp * d, 1750 * fs], [d, 1050 * fs]];
    var rel = Math.min(0.12, d * 0.3);
    var env = [[0, 0], [Math.min(0.04, d * 0.2), 1], [d * 0.55, 0.9], [d - rel, 0.7], [d, 0]];
    var vib = o.vib || (d > 0.5 ? [5.8, 22, d * 0.6] : null), lp = o.lp || 3600;   // o.lp：悶住（例如在紙箱裡）
    tone({ t: t, f: fp, env: env, g: g, type: 'sawtooth', bp: F1, q: 3, lp: lp, pan: pan, send: o.send, vib: vib });
    tone({ t: t, f: fp, env: env, g: g * 0.6, type: 'sawtooth', bp: F2, q: 5, lp: lp * 1.15, pan: pan, vib: vib });
    tone({ t: t, f: fp, env: env, g: g * 0.5, type: 'triangle', lp: Math.min(1800, lp), pan: pan, send: o.send, vib: vib });
  }

  // 呼嚕：低通白噪音以 ~25 Hz 調幅；吐氣一段、吸氣一段（吸氣稍快稍弱）
  function purr(t, d, g, pan) {
    var A = [[0, d * 0.56, 23.5, 1], [d * 0.5, d * 0.5, 26.5, 0.72]];
    for (var i = 0; i < 2; i++) {
      var s = A[i][1];
      noise({ t: t + A[i][0], env: [[0, 0], [s * 0.28, 1], [s * 0.7, 0.85], [s, 0]], g: g * A[i][3],
        hp: 90, lp: 560, lq: 0.9, am: [A[i][2], 0.96], pan: pan });
    }
  }

  // ───────── 音效表 ─────────
  var FX = {
    // ── 介面 ──
    tap: function (t) {   // 木頭小泡泡「啵」
      var f = 640 * rnd(0.96, 1.04);
      tone({ t: t, f: [[0, f], [0.05, f * 1.55]], d: 0.06, g: 0.16, a: 0.002 });
      click(t, 0.05, 2200);
    },
    error: function (t) {   // 「嗯－嗯」（nuh-uh），第二聲低一點
      hum(t, 392, 0.12, 0.13); hum(t + 0.16, 311, 0.2, 0.13);
    },
    tick: function (t) {   // 倒數小木魚，很小聲
      tone({ t: t, f: 1480, d: 0.04, g: 0.05, a: 0.001 });
      click(t, 0.03, 2900);
    },
    turn: function (t) {   // 輪到你：兩個上行的柔和鐘聲
      bell(t, 783.99, 0.07, 0.55, -0.15, 0.3);
      bell(t + 0.13, 1046.5, 0.07, 0.75, 0.15, 0.35);
    },
    toast: function (t) {   // 一點點亮晶晶
      var n = [2637, 3136, 3951];
      for (var i = 0; i < 3; i++) twinkle(t + i * 0.042, n[i] * rnd(0.99, 1.01), 0.03 - i * 0.006, 0.3, (i - 1) * 0.3, 0.4);
    },

    // ── 卡牌 ──
    deal: function (t) {   // 一張牌滑過桌面（約 80 ms）
      var p = rnd(-0.25, 0.25);
      noise({ t: t, d: 0.08, g: 0.13, a: 0.008, bp: [[0, 3200], [0.08, 1500]], q: 0.9, pan: p });
      click(t + 0.066, 0.035, 1800, p);
    },
    draw: function (t) {   // 紙盒蓋「啵」＋抽出一張紙
      flap(t, 0.07, 0);
      pop(t + 0.008, 700, 0.12, 0);
      noise({ t: t + 0.08, env: [[0, 0], [0.03, 1], [0.15, 0]], g: 0.09, bp: [[0, 2600], [0.15, 1200]], q: 0.8, pan: 0.15 });
    },
    flip: function (t) {   // 翻牌「咻啪」
      noise({ t: t, env: [[0, 0], [0.04, 1], [0.065, 0]], g: 0.1, bp: [[0, 1300], [0.065, 4200]], q: 1.1 });
      click(t + 0.06, 0.06, 2600);
      tone({ t: t + 0.06, f: 1150, d: 0.04, g: 0.03, a: 0.001 });
    },
    play: function (t) {   // 牌輕輕拍在桌上
      noise({ t: t, d: 0.09, g: 0.28, a: 0.001, lp: [[0, 2600], [0.09, 600]], lq: 0.6 });
      tone({ t: t, f: 280, f2: 150, d: 0.08, g: 0.09, a: 0.001 });
      noise({ t: t, d: 0.03, g: 0.06, a: 0.001, bp: 2800, q: 1 });
    },
    give: function (t) {   // 牌咻地飛去給別人
      swish(t, 0.22, 0.12, [[0, 900], [0.22, 3000]], [[0, -0.2], [0.22, 0.6]]);
      tone({ t: t + 0.2, f: 1050, d: 0.06, g: 0.035, a: 0.002, pan: 0.6 });
    },
    steal: function (t) {   // 偷偷咻回來＋嘻嘻嘻
      swish(t, 0.2, 0.1, [[0, 2800], [0.2, 900]], [[0, 0.6], [0.2, -0.2]]);
      for (var i = 0; i < 3; i++) chirp(t + 0.19 + i * 0.065, 1500 - i * 90, 0.07, -0.2);
    },
    bury: function (t) {   // 悶悶地塞進紙箱
      noise({ t: t, d: 0.17, g: 0.26, a: 0.004, lp: [[0, 1100], [0.17, 220]], lq: 0.9 });
      tone({ t: t, f: 140, f2: 70, d: 0.17, g: 0.14, a: 0.003 });
      tone({ t: t, f: 300, f2: 160, d: 0.09, g: 0.09, a: 0.002 });
      noise({ t: t + 0.035, d: 0.1, g: 0.045, a: 0.01, bp: 1100, q: 1 });   // 紙箱沙沙
    },
    shuffle: function (t) {   // 洗牌：紙張嘩啦啦打旋（約 0.7 秒）
      var n = 22;
      for (var i = 0; i < n; i++) {
        var k = i / (n - 1), tt = t + 0.03 + i * 0.024 + rnd(-0.004, 0.004);
        noise({ t: tt, d: 0.02, g: 0.035 + 0.07 * Math.sin(k * Math.PI), a: 0.001, bp: rnd(2400, 4200), q: 1.4, pan: 0.5 * Math.sin(k * Math.PI * 2) });
      }
      noise({ t: t, env: [[0, 0], [0.25, 1], [0.45, 0.7], [0.6, 0]], g: 0.06, bp: [[0, 700], [0.3, 2400], [0.6, 1300]], q: 0.9,
        pan: [[0, -0.5], [0.3, 0.5], [0.6, -0.1]] });
      tone({ t: t + 0.6, f: 230, f2: 120, d: 0.08, g: 0.08, a: 0.002 });   // 最後疊整齊「叩」
      click(t + 0.6, 0.04, 2000);
    },

    // ── 功能牌 ──
    nope: function (t) {   // 肉球拍下「啪」＋「噗！」＋一小口哈氣（搞笑不嚇人）
      noise({ t: t, d: 0.06, g: 0.26, a: 0.001, lp: [[0, 1800], [0.06, 400]] });
      tone({ t: t, f: 240, f2: 120, d: 0.07, g: 0.14, a: 0.001 });
      noise({ t: t + 0.03, env: [[0, 0], [0.005, 1], [0.05, 0.5], [0.13, 0]], g: 0.15, bp: [[0, 1300], [0.13, 700]], q: 0.7, lp: 3000 });
      tone({ t: t + 0.03, f: 170, f2: 110, d: 0.1, g: 0.05, a: 0.004, type: 'triangle', lp: 600 });
      noise({ t: t + 0.13, env: [[0, 0], [0.03, 1], [0.15, 0.55], [0.26, 0]], g: 0.065, bp: 3400, q: 0.8, lp: 5200, pan: 0.1 });
    },
    zoom: function (t) {   // 小肉球啪噠啪噠從左跑到右（約 0.8 秒）
      var n = 14;
      for (var i = 0; i < n; i++) {
        var k = i / (n - 1), tt = t + 0.02 + i * 0.052 + rnd(-0.005, 0.005), p = -0.9 + 1.8 * k;
        var a = 0.35 + 0.65 * Math.sin(k * Math.PI), f = (i % 2 ? 900 : 780) * (1.08 - 0.16 * k);
        tone({ t: tt, f: [[0, f * 1.25], [0.012, f]], d: 0.04, g: 0.08 * a, a: 0.001, pan: p });
        noise({ t: tt, d: 0.025, g: 0.07 * a, a: 0.001, bp: 1500, q: 1.4, pan: p });
      }
      noise({ t: t, env: [[0, 0], [0.4, 1], [0.8, 0]], g: 0.03, bp: [[0, 900], [0.4, 1700], [0.8, 1000]], q: 1.2, pan: [[0, -0.8], [0.8, 0.8]] });
    },
    dayoff: function (t) {   // 紙箱蓋上兩聲，然後 zzz（一段比一段低、一段比一段小聲）
      flap(t, 0.15, -0.15); flap(t + 0.15, 0.12, 0.15);
      for (var i = 0; i < 3; i++) {
        var tt = t + 0.4 + i * 0.3, gg = 1 - i * 0.24, env = [[0, 0], [0.06, 1], [0.18, 0.7], [0.27, 0]];
        noise({ t: tt, env: env, g: 0.07 * gg, bp: [[0, 2600 - i * 420], [0.27, 2100 - i * 420]], q: 1.4, am: [42 - i * 4, 0.7], pan: 0.2 - i * 0.15 });
        tone({ t: tt, f: 165 - i * 14, env: env, g: 0.035 * gg, type: 'triangle', lp: 520, am: [42 - i * 4, 0.7] });
      }
    },
    vision: function (t) {   // 水晶球：夢幻的利地安琶音＋細細的閃光
      var R = 880, sc = [0, 4, 6, 7, 11, 14, 18];
      for (var i = 0; i < sc.length; i++) bell(t + i * 0.07, hz(R, sc[i]), 0.045 - i * 0.003, 0.75, -0.6 + i * 0.2, 0.5);
      tone({ t: t, f: hz(R, 7), d: 1.15, g: 0.02, a: 0.25, det: -7, pan: -0.4, send: 0.6, vib: [4.5, 9] });
      tone({ t: t, f: hz(R, 7), d: 1.15, g: 0.02, a: 0.25, det: 7, pan: 0.4, send: 0.6, vib: [5.2, 9] });
      noise({ t: t, env: [[0, 0], [0.35, 1], [1.0, 0]], g: 0.018, bp: 6000, q: 5, send: 0.6 });
    },
    fate: function (t) {   // 魔法亮粉灑下＋肉球輕點「啵～」
      var n = [3520, 3136, 2637, 2349, 2093];
      for (var i = 0; i < n.length; i++) twinkle(t + i * 0.035, n[i], 0.028, 0.32, rnd(-0.7, 0.7), 0.5);
      noise({ t: t, env: [[0, 0], [0.05, 1], [0.22, 0]], g: 0.02, hp: 5000, send: 0.4 });
      var b = t + 0.24;
      tone({ t: b, f: [[0, 560], [0.04, 740], [0.15, 470]], env: [[0, 0], [0.012, 1], [0.07, 0.7], [0.16, 0]], g: 0.16 });
      tone({ t: b, f: [[0, 1120], [0.04, 1480], [0.15, 940]], env: [[0, 0], [0.01, 1], [0.05, 0.3], [0.1, 0]], g: 0.025 });
    },
    favor: function (t) {   // 陶瓷碗「叮、叮」
      clink(t, 2350, 0.06, -0.15); clink(t + 0.17, 2580, 0.052, 0.15);
    },
    bottom: function (t) {   // 在沙發底下翻找：悶悶的摩擦聲，最後「找到了」小啵
      for (var i = 0; i < 6; i++) {
        var tt = t + i * 0.1 + rnd(0, 0.03), dd = rnd(0.1, 0.16);
        noise({ t: tt, env: [[0, 0], [dd * 0.3, 1], [dd, 0]], g: rnd(0.09, 0.13), bp: [[0, rnd(350, 600)], [dd, rnd(600, 950)]], q: 1.3, lp: 1200,
          am: [rnd(30, 55), 0.6], pan: i % 2 ? 0.25 : -0.25 });
      }
      pop(t + 0.7, 820, 0.06, 0.1);
    },
    reverse: function (t) {   // 迴轉：先升後降的咻～（右往左）
      var env = [[0, 0], [0.28, 1], [0.36, 0.9], [0.62, 0]], pan = [[0, 0.6], [0.62, -0.6]];
      noise({ t: t, env: env, g: 0.13, bp: [[0, 450], [0.3, 2600], [0.62, 500]], q: 1.4, pan: pan });
      tone({ t: t, f: [[0, 420], [0.3, 980], [0.62, 400]], env: env, g: 0.03, pan: pan });
    },
    target: function (t) {   // 指定！「叮」＋上揚的小口哨
      bell(t, 1567.98, 0.065, 0.5, 0.1, 0.3);
      var env = [[0, 0], [0.03, 1], [0.18, 0.8], [0.24, 0]], f = [[0, 900], [0.2, 1900]];
      tone({ t: t + 0.05, f: f, env: env, g: 0.045, vib: [9, 18], pan: [[0, -0.2], [0.24, 0.3]] });
      noise({ t: t + 0.05, env: env, g: 0.03, bp: f, q: 6 });
    },
    xray: function (t) {   // 放大鏡：往上拉近的掃頻＋對焦「叮」
      var env = [[0, 0], [0.3, 1], [0.38, 0.8], [0.42, 0]];
      tone({ t: t, f: [[0, 260], [0.38, 1500]], env: env, g: 0.06, type: 'triangle', lp: [[0, 600], [0.38, 3500]], vib: [14, 30] });
      noise({ t: t, env: [[0, 0], [0.32, 1], [0.4, 0]], g: 0.05, bp: [[0, 400], [0.38, 3000]], q: 3 });
      click(t + 0.37, 0.035, 3200);
      bell(t + 0.38, 2637, 0.04, 0.35, 0, 0.4);
    },
    clone: function (t) {   // 鏡子：兩層微微走音的鐘聲左右各一＋閃光
      var a = 1318.5, b = 1975.5;
      bell(t, a, 0.035, 0.7, -0.55, 0.45, -12); bell(t + 0.025, a, 0.035, 0.7, 0.55, 0.45, 12);
      bell(t + 0.14, b, 0.03, 0.75, 0.55, 0.45, -10); bell(t + 0.165, b, 0.03, 0.75, -0.55, 0.45, 10);
      noise({ t: t, env: [[0, 0], [0.15, 1], [0.5, 0]], g: 0.018, bp: 5500, q: 4, send: 0.6 });
    },
    combo: function (t) {   // Q 彈三連啵＋一聲開心的喵
      var n = [783.99, 987.77, 1174.66];
      for (var i = 0; i < 3; i++) pop(t + i * 0.09, n[i], 0.12, (i - 1) * 0.3);
      mew(t + 0.3, { k: 'happy', f: 760, d: 0.36, g: 0.11 });
    },
    five: function (t) {   // 五聲往上爬的小喵
      var s = [0, 2, 4, 7, 9];
      for (var i = 0; i < 5; i++) mew(t + i * 0.12, { k: 'blip', f: hz(600, s[i]), d: 0.12, g: 0.1, pan: -0.5 + i * 0.25 });
    },

    // ── 貓咪 ──
    meow: function (t) { mew(t, { k: 'meow' }); },
    purr: function (t) { purr(t, 1.2, 0.3, 0); },
    hiss: function (t) {
      noise({ t: t, env: [[0, 0], [0.04, 1], [0.25, 0.7], [0.4, 0]], g: 0.075, bp: [[0, 3300], [0.4, 2600]], q: 0.8, lp: 5200 });
      noise({ t: t, env: [[0, 0], [0.05, 1], [0.35, 0]], g: 0.035, bp: 1800, q: 1.5 });
    },

    // ── 大場面（長度對齊動畫）──
    alarm: function (t) {   // 2.0 秒：卡通警報（搖晃的雙音）＋驚慌上揚的喵＋幾下輕鈸，最後淡出
      var hi = 740, lo = 587.33, seg = 0.24, fp = [[0, lo]], i;
      for (i = 0; i < 8; i++) { var f = i % 2 ? lo : hi; fp.push([i * seg + 0.05, f]); fp.push([(i + 1) * seg, f * 0.965]); }
      var env = [[0, 0], [0.08, 1], [1.55, 1], [1.98, 0]], pan = [[0, -0.3], [0.5, 0.3], [1.0, -0.3], [1.5, 0.3], [1.98, 0]];
      tone({ t: t, f: fp, env: env, g: 0.1, type: 'triangle', lp: 2200, vib: [7, 35], pan: pan });
      var fl = []; for (i = 0; i < fp.length; i++) fl.push([fp[i][0], fp[i][1] * 0.5]);
      tone({ t: t, f: fl, env: env, g: 0.06, pan: pan });
      mew(t + 0.3, { k: 'panic', f: 720, d: 0.5, g: 0.12 });
      mew(t + 1.1, { k: 'panic', f: 830, d: 0.45, g: 0.11 });
      for (i = 0; i < 4; i++) noise({ t: t + i * 0.48, d: 0.35, g: 0.045 - i * 0.006, a: 0.002, hp: 4500, lp: 8000, send: 0.15, pan: i % 2 ? 0.4 : -0.4 });
    },
    calm: function (t) {   // 1.5 秒：罐頭拉環「噗咻－啵」，然後滿足的呼嚕＋開心小鈴
      click(t, 0.07, 2400);
      tone({ t: t, f: 3300, d: 0.05, g: 0.02, a: 0.001 });
      noise({ t: t + 0.02, env: [[0, 0], [0.006, 1], [0.08, 0.55], [0.32, 0]], g: 0.12, bp: [[0, 4200], [0.32, 2600]], q: 0.6, lp: 6000 });
      pop(t + 0.24, 820, 0.13, 0);
      for (var i = 0; i < 4; i++) tone({ t: t + rnd(0.3, 0.6), f: [[0, rnd(1700, 2300)], [0.03, rnd(2600, 3000)]], d: 0.035, g: 0.014, a: 0.002, pan: rnd(-0.5, 0.5) });
      purr(t + 0.42, 1.06, 0.24, 0);
      bell(t + 0.62, 1567.98, 0.04, 0.5, -0.2, 0.4);
      bell(t + 0.74, 2093, 0.035, 0.6, 0.2, 0.4);
    },
    out: function (t) {   // 2.0 秒：難過往下掉的喵，接著紙箱蓋「咚、咚」，箱子裡再悶悶地喵一小聲
      mew(t, { k: 'sad', f: 620, d: 0.85, g: 0.12 });
      flap(t + 1.12, 0.17, -0.15); flap(t + 1.36, 0.15, 0.15);
      mew(t + 1.6, { k: 'sad', f: 560, d: 0.34, g: 0.07, vib: [5, 15, 0.2], lp: 900 });
      noise({ t: t + 1.38, env: [[0, 0], [0.02, 1], [0.6, 0]], g: 0.03, lp: 900, hp: 120 });
    },
    win: function (t) {   // 3.0 秒：原創馬林巴小曲＋鐘琴亮片，最後一聲驕傲的喵
      var R = 523.25, i;
      var mel = [[0, -5, 0.3], [0.12, 0, 0.3], [0.24, 4, 0.3], [0.36, 7, 0.4], [0.54, 9, 0.3], [0.66, 7, 0.3], [0.78, 4, 0.3], [0.9, 7, 0.4]];
      for (i = 0; i < mel.length; i++) mallet(t + mel[i][0], hz(R, mel[i][1]), 0.11, mel[i][2], (i % 3 - 1) * 0.25, 0.25);
      mallet(t, hz(R, -12), 0.08, 0.45, 0, 0); mallet(t + 0.54, hz(R, -17), 0.08, 0.45, 0, 0);
      var ch = [0, 4, 7, 12];   // 落在大三和弦
      for (i = 0; i < ch.length; i++) {
        mallet(t + 1.08 + i * 0.012, hz(R, ch[i]), 0.08, 0.9, (i - 1.5) * 0.3, 0.3);
        bell(t + 1.08 + i * 0.02, hz(R, ch[i] + 12), 0.032, 0.9, (i - 1.5) * 0.4, 0.5);
      }
      mallet(t + 1.08, hz(R, -12), 0.1, 1.0, 0, 0);
      var pent = [24, 26, 28, 31, 33, 36];
      for (i = 0; i < 6; i++) twinkle(t + 1.16 + i * 0.08 + rnd(0, 0.02), hz(R, pent[(i * 5) % 6]), 0.022, 0.4, rnd(-0.8, 0.8), 0.6);
      mew(t + 1.78, { k: 'proud', f: 720, d: 0.6, g: 0.13, send: 0.2 });
      for (i = 0; i < 5; i++) twinkle(t + 2.3 + i * 0.09, hz(R, 36 - i * 2 - (i > 2 ? 1 : 0)), 0.02 - i * 0.002, 0.45, rnd(-0.7, 0.7), 0.6);
      tone({ t: t + 1.08, f: hz(R, 7), d: 1.85, g: 0.02, a: 0.3, type: 'triangle', lp: 1500, send: 0.4 });
    },
    lose: function (t) {   // 1.2 秒：溫柔的「哇～哇～哇～哇～」往下掉
      var n = [[0, 392, 0.24], [0.26, 369.99, 0.24], [0.52, 349.23, 0.24], [0.78, 329.63, 0.42]];
      for (var i = 0; i < 4; i++) wah(t + n[i][0], n[i][1], n[i][2], 0.1, i === 3);
    },
    panicNear: function (t) {   // 0.4 秒：小小聲的心跳「噗通、噗通」
      beat(t, 0.2); beat(t + 0.19, 0.15);
    }
  };

  // 陶瓷碗「叮」：幾個不和諧泛音、短衰減＋一點敲擊
  function clink(t, f, g, pan) {
    tone({ t: t, f: f, d: 0.38, g: g, a: 0.001, pan: pan, send: 0.25 });
    tone({ t: t, f: f * 2.32, d: 0.16, g: g * 0.35, a: 0.001, pan: pan, send: 0.25 });
    tone({ t: t, f: f * 0.53, d: 0.12, g: g * 0.3, a: 0.001, pan: pan });
    noise({ t: t, d: 0.012, g: g * 0.6, a: 0.001, bp: 4000, q: 1.2, pan: pan });
  }

  // ───────── 聲部管理 ─────────
  function done(v) {
    v.pending--;
    if (v.pending > 0) return;
    drop(v);
  }
  function drop(v) {
    if (v.gone) return;
    v.gone = true;
    try { v.g.disconnect(); } catch (e) {}
    try { v.s.disconnect(); } catch (e) {}
    var a = v.e.voices, i = a.indexOf(v);
    if (i >= 0) a.splice(i, 1);
  }
  // 淡出一個聲部：hard＝還沒開始響（例如在暫停中的 context 排隊），直接歸零
  function kill(v, now, fade) {
    var ps = [v.g.gain, v.s.gain], i;
    for (i = 0; i < 2; i++) {
      try {
        ps[i].cancelScheduledValues(now);
        if (fade > 0) { ps[i].setValueAtTime(ps[i].value, now); ps[i].linearRampToValueAtTime(0, now + fade); }
        else ps[i].setValueAtTime(0, now);
      } catch (e) {}
    }
    for (i = 0; i < v.srcs.length; i++) { try { v.srcs[i].stop(now + fade + 0.02); } catch (e) {} }
  }

  // context 還沒在跑（iOS 解鎖前、或被系統中斷）時排隊的聲音：超過 250 ms 的就丟掉，
  // 免得解鎖那一刻把之前累積的一堆舊音效一次爆出來（同一瞬間觸發的幾個聲音則會保留）
  function stale(e) {
    var c = e.c, now = c.currentTime, ms = Date.now(), i, v;
    if (!c.state || c.state === 'running' || c.state === 'closed') return;
    for (i = e.voices.length - 1; i >= 0; i--) {
      v = e.voices[i];
      if (v.t0 >= now && ms - v.born > 250) { kill(v, now, 0); e.voices.splice(i, 1); }
    }
  }

  function fire(e, name, opts, t) {
    var c = e.c, o = opts && typeof opts === 'object' ? opts : {}, now = c.currentTime, i;
    var gm = o.gain == null ? 1 : +o.gain;
    if (!isFinite(gm)) gm = 1;
    gm = cl(gm, 0, 1);
    if (gm <= 0) return;
    var P = o.pitch == null ? 1 : +o.pitch;
    if (!isFinite(P) || P <= 0) P = 1;
    P = cl(P, 0.5, 2);
    if (e.live) stale(e);
    while (e.voices.length >= MAXV) kill(e.voices.shift(), now, 0.04);
    var v = { e: e, g: c.createGain(), s: c.createGain(), srcs: [], pending: 0, t0: t, end: t, gone: false, born: Date.now() };
    gm *= Math.pow(10, (MIX[name] || 0) / 20);
    v.g.gain.value = gm; v.s.gain.value = gm;
    v.g.connect(e.layer.dry); v.s.connect(e.layer.vin);
    var prev = X;
    X = { c: c, v: v, nb: e.nb, P: P };
    try { FX[name](t, o); } finally { X = prev; }
    if (v.pending > 0) e.voices.push(v); else drop(v);
  }

  function ensure() {
    if (E) return E;
    if (!AC) return null;
    try { E = makeEngine(new AC()); E.live = true; } catch (err) { E = null; }
    return E;
  }
  function wake(e) {
    var c = e.c;
    if (c.state !== 'running' && c.state !== 'closed') { try { quiet(c.resume()); } catch (err) {} }
  }

  function setVol(v) {
    if (typeof v === 'string' && v.replace(/\s/g, '') !== '') v = Number(v);
    if (typeof v !== 'number' || !isFinite(v)) return;
    vol = cl(v, 0, 1);
    if (E) safe(function () { E.out.gain.setTargetAtTime(vol, E.c.currentTime, 0.02); });
  }

  function stopAll() {
    if (!E) return;
    var e = E, c = e.c, now = c.currentTime, L = e.layer, vs = e.voices, i, j;
    e.voices = [];
    try {
      L.out.gain.cancelScheduledValues(now);
      L.out.gain.setValueAtTime(L.out.gain.value, now);
      L.out.gain.linearRampToValueAtTime(0, now + 0.1);
    } catch (err) {}
    for (i = 0; i < vs.length; i++) {
      vs[i].gone = true;   // 交給 onended 拆節點；聲部本身隨舊圖層一起拆
      for (j = 0; j < vs[i].srcs.length; j++) { try { vs[i].srcs[j].stop(now + 0.12); } catch (err) {} }
    }
    e.layer = makeLayer(e);   // 新的聲音走新圖層（含新的殘響），舊圖層連同殘響尾巴一起淡掉
    setTimeout(function () {
      for (var k = 0; k < L.nodes.length; k++) { try { L.nodes[k].disconnect(); } catch (err) {} }
      for (k = 0; k < vs.length; k++) { try { vs[k].g.disconnect(); vs[k].s.disconnect(); } catch (err) {} }
    }, 400);
  }

  // 離線算出同一套聲音（測試用）：回傳 Promise<AudioBuffer>；name 也可以是陣列（同時播放，用來測疊加）
  function render(name, opts, cfg) {
    var list = typeof name === 'string' ? [name] : name;
    cfg = cfg || {};
    if (typeof Promise === 'undefined') return null;
    return new Promise(function (res, rej) {
      if (!OAC) { rej(new Error('no OfflineAudioContext')); return; }
      for (var i = 0; i < list.length; i++) if (!FX.hasOwnProperty(list[i])) { rej(new Error('unknown sound ' + list[i])); return; }
      var sr = cfg.sampleRate || 44100, oc = new OAC(2, Math.ceil(sr * (cfg.seconds || 4)), sr);
      var e = makeEngine(oc, cfg);
      e.out.gain.value = cfg.volume == null ? 1 : cfg.volume;
      for (i = 0; i < list.length; i++) fire(e, list[i], opts, cfg.at || 0.01);
      oc.oncomplete = function (ev) { res(ev.renderedBuffer); };
      var p = oc.startRendering();
      if (p && p.then) p.then(res, rej);
    });
  }

  window.PanicSfx = {
    unlock: function () {
      safe(function () {
        var e = ensure();
        if (!e) return;
        stale(e);
        wake(e);
        var c = e.c;
        if (!SILENT) SILENT = c.createBuffer(1, 1, c.sampleRate);
        var s = c.createBufferSource();
        s.buffer = SILENT; s.connect(c.destination);
        s.onended = function () { try { s.disconnect(); } catch (err) {} };
        s.start(0);
      });
    },
    setVolume: function (v) { safe(function () { setVol(v); }); },
    volume: function () { return vol; },
    setEnabled: function (b) { on = !!b; if (!on) safe(stopAll); },
    enabled: function () { return on; },
    play: function (name, opts) {
      safe(function () {
        if (!on || vol <= 0 || typeof name !== 'string' || !FX.hasOwnProperty(name)) return;
        var e = ensure();
        if (!e) return;
        wake(e);
        fire(e, name, opts, e.c.currentTime + 0.012);
      });
    },
    stop: function () { safe(stopAll); },
    NAMES: NAMES.slice(),
    _render: function (name, opts, cfg) { return safe(function () { return render(name, opts, cfg); }) || null; },
    _active: function () { return E ? E.voices.length : 0; }
  };
})();
