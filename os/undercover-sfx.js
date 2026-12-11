/* 誰是臥底 UNDERCOVER —— 音效（os/undercover-sfx.js）
 * 一般 <script>：window.UCSfx。全部用 WebAudio 即時合成（振盪器、噪音、濾波、包絡），不下載任何音檔、不連網路；
 * 瀏覽器沒有 WebAudio 時，所有呼叫都安靜地什麼都不做、永不丟例外。
 * 音色方向：午夜酒廊（午夜紫、霧面黑、香檳金）——柔軟的撥弦、鋼片琴／音樂盒的小鈴、溫暖的鋪底、輕盈的風聲；
 * 優雅、現代、帶一點俏皮的神祕感，不刺耳。調性統一在 A♭ 大調／F 小調，跟背景氛圍同一個調，疊在一起也和諧。
 *
 *   unlock()                  在使用者手勢（pointerdown／touchend）裡呼叫：建立／喚醒 AudioContext，播一格無聲緩衝（iOS 需要）；可重複呼叫
 *   setVolume(v) / volume()   主音量 0..1（超出範圍會夾住；非數字忽略）
 *   setGroup(g, v) / group(g) 分組音量 0..1：'sfx'＝音效、'amb'＝背景氛圍（預設都是 1；未知分組：忽略／回傳 null）
 *   setEnabled(b) / enabled() 開關（關掉時停掉所有聲音；再打開時，如果背景氛圍還是「開」的狀態，會自己淡入回來）
 *   play(name, opts)          射後不理；未知名稱不做事。opts.pitch 音高倍率 0.5..2；opts.gain 額外音量 0..1
 *   ambient(on)               開／關背景氛圍：無縫循環、走 'amb' 分組、約 1.5 秒淡入／淡出；重複 ambient(true) 不會疊加
 *                             不帶參數呼叫 ambient() ＝ 回傳目前是否開著
 *   stop()                    約 150 ms 內淡出所有音效與背景氛圍（離開牌桌時用；背景氛圍也一併關掉）
 *   NAMES                     支援的音效名稱陣列
 *
 *   測試用（遊戲不需要）：_render(name, opts, cfg) → Promise<AudioBuffer>（用 OfflineAudioContext 離線算出同一套聲音）
 *                           name 可以是陣列（同時播放）；cfg.seconds 長度、cfg.volume 主音量、cfg.noClip 不經削峰、
 *                           cfg.ambient＝一起算背景氛圍（name 可以給 []）、cfg.sfx／cfg.amb 分組音量
 *                         _active() → 目前還在追蹤中的音效聲部數
 *                         _loops()  → 還沒拆完的背景氛圍實體數（含淡出中；正常是 0 或 1）
 */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

  var MAXV = 24;        // 同時發聲上限（一次 play() 算一個聲部；超過時淡出最舊的）
  var TRIM = 1.3;       // 主輸出微調：音量 1 時最大聲的音效（勝利類）峰值約 −6 dBFS
  var FADE_IN = 1.5;    // 背景氛圍淡入秒數
  var FADE_TAU = 0.5;   // 背景氛圍淡出的時間常數（約 1.5 秒降到 5%，之後拆掉）
  var E = null;         // 即時引擎（第一次 unlock()／play()／ambient(true) 時才建立）
  var vol = 0.8, on = true;
  var GRP = { sfx: 1, amb: 1 };
  var want = false;     // 遊戲要不要背景氛圍（ambient(true/false) 設定的狀態）
  var AMB = null;       // 目前這一個背景氛圍（淡出中、還能「復活」的也算）
  var LOOPS = 0;        // 還沒拆完的背景氛圍實體數
  var X = null;         // 目前正在搭建的音效目標 { c, e, v, nb, P }（同步執行，所以可以安全地暫存在這裡）
  var CURVE = null, SILENT = null, FLAP = null;

  var NAMES = [
    'tap', 'toggle', 'shuffle', 'deal', 'flip', 'glow', 'turn', 'tick', 'timeup', 'send', 'bubble', 'emote',
    'vote-start', 'ballot', 'tally', 'tie', 'out', 'mask-shatter', 'blank', 'civ-reveal',
    'civ-win', 'spy-win', 'blank-win', 'team-win', 'reshuffle', 'lights-out', 'join', 'leave', 'warn', 'page'
  ];

  // 混音台（dB）：每個音效先各自設計，再在這裡統一調整相對音量
  // 介面最小聲、牌與發言中等、揭曉稍大、結算最大
  var MIX = {
    tap: 6.5, toggle: 4, shuffle: -1, deal: 6.5, flip: 5, glow: 1, turn: 2.5, tick: 9.5,
    timeup: 1, send: 3, bubble: 8, emote: 4.5, 'vote-start': -3, ballot: 0, tally: 11.5, tie: 2,
    out: 4.5, 'mask-shatter': 5, blank: 6, 'civ-reveal': 1, 'civ-win': 1.5, 'spy-win': 6.5, 'blank-win': 5.5, 'team-win': 1.5,
    reshuffle: 0.5, 'lights-out': -1, join: 4, leave: 4.5, warn: -4.5, page: 7
  };

  // 殘響：午夜酒廊——不大的房間、暖一點（六條互質延遲、低通回授、左右分開）
  var REV = { T: [0.0431, 0.0557, 0.0677, 0.0809, 0.0347, 0.0937], fb: 0.74, fd: 0.016, lp: 4200, ld: 320, hp: 320, wet: 0.28 };

  // 自訂波形（第 n 個數字＝第 n 次諧波的振幅）：soft＝柔和電鋼琴般的鋪底；cel＝單一振盪器的鋼片琴／音樂盒；cos＝從最大值起跑的 LFO
  var WAVES = { soft: [1, 0.32, 0.12, 0.05, 0.02], cel: [1, 0.16, 0, 0.07, 0, 0.025], cos: [1] };

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function cl(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function hz(root, semi) { return root * Math.pow(2, semi / 12); }
  function safe(fn) { try { return fn(); } catch (e) { /* 音效失敗絕不影響遊戲 */ } }
  function quiet(p) { if (p && p.then) p.then(null, function () {}); }
  function num(v) {
    if (typeof v === 'string' && v.replace(/\s/g, '') !== '') v = Number(v);
    return typeof v === 'number' && isFinite(v) ? v : NaN;
  }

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

  // 「尖起慢落」的脈衝列（每個週期一次指數衰減），當作調幅波形：一下一下的顆粒（撥牌、洗牌）
  // 用傅立葉級數算出係數，再乘 Lanczos σ 壓掉漣漪；先自己正規化到最大值 1，順便記下最小值給調幅換算
  function flapWave() {
    if (FLAP) return FLAP;
    var n = 28, tau = 0.11, K = 1 - Math.exp(-1 / tau), al = 1 / tau, re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    var k, b, s, den, i, x, y, mx = -1e9, mn = 1e9;
    for (k = 1; k <= n; k++) {
      b = 2 * Math.PI * k; den = al * al + b * b;
      s = Math.sin(Math.PI * k / (n + 1)) / (Math.PI * k / (n + 1));
      re[k] = 2 * K * al / den * s; im[k] = 2 * K * b / den * s;
    }
    for (i = 0; i < 600; i++) {
      x = i / 600; y = 0;
      for (k = 1; k <= n; k++) y += re[k] * Math.cos(2 * Math.PI * k * x) + im[k] * Math.sin(2 * Math.PI * k * x);
      if (y > mx) mx = y;
      if (y < mn) mn = y;
    }
    for (k = 1; k <= n; k++) { re[k] /= mx; im[k] /= mx; }
    FLAP = { re: re, im: im, min: mn / mx };
    return FLAP;
  }
  function waveCoef(name) {
    if (name === 'flap') return flapWave();
    var a = WAVES[name], re, im, i;
    if (!a) return null;
    re = new Float32Array(a.length + 1); im = new Float32Array(a.length + 1);
    for (i = 0; i < a.length; i++) { if (name === 'cos') re[i + 1] = a[i]; else im[i + 1] = a[i]; }
    return { re: re, im: im };
  }
  // 每個 context 各建一次；不支援時回傳 null（呼叫端改用內建波形）
  function periodic(e, name) {
    if (!e.waves) e.waves = {};
    if (e.waves.hasOwnProperty(name)) return e.waves[name];
    var w = null, h = waveCoef(name);
    try { if (h && e.c.createPeriodicWave) w = e.c.createPeriodicWave(h.re, h.im); } catch (err) { w = null; }
    e.waves[name] = w;
    return w;
  }

  // ───────── 引擎 ─────────
  // 音效聲部 → 圖層(乾聲＋殘響) → 'sfx' 分組 ─┐
  // 背景氛圍 ──────────────────→ 'amb' 分組 ─┴→ 匯流排 → 高通 40 → 低通 8.5k → 壓縮 → 微調 → 主音量 → 削峰 → 喇叭
  function makeEngine(c, cfg) {
    cfg = cfg || {};
    var e = { c: c, voices: [], waves: {} };
    e.bus = c.createGain();
    e.gs = c.createGain(); e.gs.gain.value = GRP.sfx; e.gs.connect(e.bus);
    e.ga = c.createGain(); e.ga.gain.value = GRP.amb; e.ga.connect(e.bus);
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

  // 圖層：一個乾聲入口＋一組輕柔殘響。stop() 時整層淡出、換新的一層
  function makeLayer(e) {
    var c = e.c, L = { out: c.createGain(), dry: c.createGain(), vin: c.createGain(), nodes: [] };
    var hp = c.createBiquadFilter(), wet = c.createGain(), mg = c.createChannelMerger(2);
    hp.type = 'highpass'; hp.frequency.value = REV.hp; wet.gain.value = REV.wet;
    L.dry.connect(L.out); L.vin.connect(hp);
    for (var i = 0; i < REV.T.length; i++) {
      var dl = c.createDelay(0.2), f = c.createBiquadFilter(), fb = c.createGain();
      dl.delayTime.value = REV.T[i];
      f.type = 'lowpass'; f.frequency.value = REV.lp - i * REV.ld; f.Q.value = -3;   // 不要共振峰，免得回授在某個頻率上嗡嗡響
      fb.gain.value = REV.fb - i * REV.fd;
      hp.connect(dl); dl.connect(f); f.connect(fb); fb.connect(dl); f.connect(mg, 0, i % 2);
      L.nodes.push(dl, f, fb);
    }
    mg.connect(wet); wet.connect(L.out); L.out.connect(e.gs);
    L.nodes.push(L.out, L.dry, L.vin, hp, wet, mg);
    return L;
  }

  // ───────── 參數自動化 ─────────
  // spec：數字＝定值；陣列 [[秒, 值], ...]＝從第一點開始依序滑到各點（頻率用指數、聲像用線性）；
  // 第三個元素為真 [[秒, 值, 1]]＝在那一刻直接跳到該值（琶音、刷弦用）
  function auto(p, t, spec, mul, lin, lo, hi) {
    if (typeof spec === 'number') { p.setValueAtTime(cl(spec * mul, lo, hi), t); return; }
    p.setValueAtTime(cl(spec[0][1] * mul, lo, hi), t + spec[0][0]);
    for (var i = 1; i < spec.length; i++) {
      var v = cl(spec[i][1] * mul, lo, hi), tt = t + spec[i][0];
      if (spec[i][2]) p.setValueAtTime(v, tt);
      else if (lin) p.linearRampToValueAtTime(v, tt);
      else p.exponentialRampToValueAtTime(v, tt);
    }
  }

  // 包絡：預設＝線性起音 a →（保持 hold）→ 指數衰減到 d；o.env = [[秒, 0..1], ...] 自訂形狀（線性連接，頭尾都是 0）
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

  // ───────── 基本聲源：src（可多個，先混在一起）→（調幅）→ 高通/帶通/低通 →（共振峰組）→（調幅）→ 包絡 →（聲像）→ 乾聲＋殘響 ─────────
  // o: t 起點, d 長度, g 峰值, a 起音, hold, env, hp/bp/lp(+hq/q/lq；可掃頻), fm 共振峰 [[Hz, Q, 增益], ...]（並聯帶通，合唱的母音）,
  //    am [速率(數字或陣列), 深度 0..1, 波形('sine'…或 'flap' 撥牌顆粒)], amf 調幅放在濾波之前（顆粒邊緣也被濾掉，不刺耳）,
  //    pan（數字或陣列）, send 殘響量
  function chain(srcs, o, lfos, isNoise, off) {
    var c = X.c, v = X.v, P = X.P, t = o.t, ny = c.sampleRate * 0.45, ns = srcs.slice(), last, n, i;
    var d = o.env ? o.env[o.env.length - 1][0] : o.d;
    for (i = 0; i < lfos.length; i++) ns.push(lfos[i]);
    if (srcs.length > 1) {
      last = c.createGain(); ns.push(last);
      for (i = 0; i < srcs.length; i++) srcs[i].connect(last);
    } else last = srcs[0];
    function filt(type, spec, q) {
      n = c.createBiquadFilter(); n.type = type; n.Q.value = q;
      auto(n.frequency, t, spec, P, false, 30, ny);
      last.connect(n); last = n; ns.push(n);
    }
    function amod() {   // 調幅（顆粒、顫音、滾奏）
      var ag = c.createGain(), al = c.createOscillator(), ad = c.createGain(), dp = o.am[1], ty = o.am[2] || 'sine';
      var w = ty === 'flap' ? periodic(X.e, 'flap') : null, m;
      if (w) {
        m = flapWave().min;
        al.setPeriodicWave(w);
        ag.gain.value = (1 - dp) - dp * m / (1 - m); ad.gain.value = dp / (1 - m);   // 讓調幅落在 [1−深度, 1]
      } else {
        al.type = ty === 'flap' ? 'sawtooth' : ty;
        ag.gain.value = 1 - dp / 2; ad.gain.value = ty === 'flap' ? -dp / 2 : dp / 2;   // 不支援自訂波形：反向鋸齒波頂替
      }
      auto(al.frequency, t, o.am[0], 1, false, 0.05, 500);
      al.connect(ad); ad.connect(ag.gain); last.connect(ag); last = ag;
      ns.push(ag, al, ad); lfos.push(al);
    }
    if (o.am && o.amf) amod();
    if (o.hp) filt('highpass', o.hp, o.hq == null ? 0.7 : o.hq);
    if (o.bp) filt('bandpass', o.bp, o.q || 1);
    if (o.lp) filt('lowpass', o.lp, o.lq == null ? 0.7 : o.lq);
    else if (isNoise) filt('lowpass', 6500, 0.5);   // 噪音一律低通（8 kHz 以上大幅衰減），避免沙沙刺耳
    if (o.fm) {
      var sum = c.createGain(); ns.push(sum);
      for (i = 0; i < o.fm.length; i++) {
        var bf = c.createBiquadFilter(), bg = c.createGain();
        bf.type = 'bandpass'; bf.Q.value = o.fm[i][1]; auto(bf.frequency, t, o.fm[i][0], 1, false, 30, ny);
        bg.gain.value = o.fm[i][2];
        last.connect(bf); bf.connect(bg); bg.connect(sum); ns.push(bf, bg);
      }
      last = sum;
    }
    if (o.am && !o.amf) amod();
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
    v.pending++;
    srcs[0].onended = function () {
      for (var k = 0; k < ns.length; k++) { try { ns[k].disconnect(); } catch (er) {} }
      done(v);
    };
    for (i = 0; i < srcs.length; i++) {
      if (off != null) srcs[i].start(t, off); else srcs[i].start(t);
      srcs[i].stop(end);
      v.srcs.push(srcs[i]);
    }
    for (i = 0; i < lfos.length; i++) if (lfos[i].start) { lfos[i].start(t); lfos[i].stop(end); v.srcs.push(lfos[i]); }
    if (end > v.end) v.end = end;
    return end;
  }

  // 振盪器：f 數字或 [[秒, Hz], ...]；fs 多個音（和弦，共用同一條濾波與包絡）；uni 每個音再疊幾個走音（音分）
  // f2/gt 簡易滑音；type；wave 自訂波形；det 音分；vib [速率, 音分, 漸入秒]
  function tone(o) {
    var c = X.c, lfos = [], t = o.t, fs = o.fs || [o.f], uni = o.uni || [0], srcs = [], i, k, f, s, pw;
    var dur = o.env ? o.env[o.env.length - 1][0] : o.d;
    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (typeof f === 'number') {
        if (!(f > 0) || f * X.P > 12000) continue;   // 太高的泛音直接略過（手機喇叭也放不出來，只會刺耳）
        if (o.f2 && fs.length === 1) f = [[0, f], [o.gt || dur, o.f2]];
      }
      for (k = 0; k < uni.length; k++) {
        s = c.createOscillator();
        pw = o.wave ? periodic(X.e, o.wave) : null;
        if (pw) s.setPeriodicWave(pw); else s.type = o.wave ? 'triangle' : (o.type || 'sine');
        auto(s.frequency, t, f, X.P, false, 20, c.sampleRate * 0.45);
        if (o.det || uni[k]) s.detune.setValueAtTime((o.det || 0) + uni[k], t);
        srcs.push(s);
      }
    }
    if (!srcs.length) return;
    if (o.vib) {
      var l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib[0];
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib[1], t + (o.vib[2] || 0.01));
      l.connect(lg);
      for (i = 0; i < srcs.length; i++) lg.connect(srcs[i].detune);
      lfos.push(l, lg);
    }
    chain(srcs, o, lfos, false);
  }

  // 噪音：配合濾波／掃頻／調幅；rate＝播放速率（<1 比較低沉）
  function noise(o) {
    var s = X.c.createBufferSource();
    s.buffer = X.nb; s.loop = true;
    if (o.rate) s.playbackRate.value = o.rate;
    chain([s], o, [], true, Math.random() * 1.6);
  }

  // ───────── 樂器與小積木 ─────────
  var R = 415.30;                       // 主音 A♭4
  function N(s) { return hz(R, s); }    // 以 A♭4 為 0 的半音數

  // 鋼片琴／音樂盒：基音為主，2.76 倍的金屬泛音只亮一下
  function cel(t, f, g, d, pan, send) {
    tone({ t: t, f: f, d: d, g: g, a: 0.002, pan: pan, send: send });
    tone({ t: t, f: f * 2.76, d: Math.min(0.16, d * 0.25), g: g * 0.15, a: 0.001, pan: pan, send: send ? send * 0.6 : 0 });
  }
  // 一串短音（琶音、碎片、刷弦）只用 k 個振盪器輪流發聲：輪到的振盪器在無聲的那一刻跳到下一個音、包絡重新起音，
  // 比每個音各開一組節點省很多。ev: [[相對秒, Hz, 音量 0..1, 長度秒], ...]（照時間排序）；
  // o：其他 tone() 參數（type、wave、lp、send…），o.g＝音量 1 的峰值，o.span＝k 個振盪器左右散開的寬度
  function seq(t, ev, k, o) {
    var j, i, e, te, nx, end, f, env, q, key;
    for (j = 0; j < k && j < ev.length; j++) {
      f = []; env = [[0, 0]]; q = {};
      for (i = j; i < ev.length; i += k) {
        e = ev[i]; te = e[0];
        nx = i + k < ev.length ? ev[i + k][0] : 1e9;
        end = Math.max(te + 0.01, Math.min(te + e[3], nx - 0.006));
        if (!f.length) f.push([0, e[1]]); else f.push([te - 0.003, e[1], 1]);
        env.push([te, 0], [te + 0.003, e[2]], [te + (end - te) * 0.3, e[2] * 0.4], [end, 0]);
      }
      for (key in o) if (o.hasOwnProperty(key)) q[key] = o[key];
      q.t = t; q.f = f; q.env = env;
      if (o.span && k > 1) q.pan = -o.span + 2 * o.span * j / (k - 1);
      tone(q);
    }
  }
  // 一顆小亮點（單一正弦）
  function glint(t, f, g, d, pan, send) { tone({ t: t, f: f, d: d, g: g, a: 0.002, pan: pan, send: send }); }
  // 鋼片琴（省節點版：一個振盪器）
  function cel1(t, f, g, d, pan, send) { tone({ t: t, f: f, d: d, g: g, a: 0.002, wave: 'cel', pan: pan, send: send }); }
  // 柔軟撥弦：三角波＋由亮變暗的低通
  function pluck(t, f, g, d, pan, send) {
    tone({ t: t, f: f, d: d, g: g, a: 0.003, type: 'triangle', lp: [[0, Math.min(f * 8, 8000)], [Math.min(0.25, d * 0.5), f * 1.5]], lq: 0, pan: pan, send: send });
  }
  // 溫暖鋪底：每個音兩個微微走音的鋸齒波，共用一條低通（lp 可以是掃頻陣列）；慢起慢收
  function pad(t, fs, g, d, att, lp, pan, send) {
    var env = [[0, 0], [att, 1], [Math.max(att + 0.01, d * 0.55), 0.75], [d, 0]];
    tone({ t: t, fs: fs, uni: [-8, 8], env: env, g: g, type: 'sawtooth', lp: lp || 1300, lq: -3, pan: pan, send: send });
  }
  function click(t, g, f, pan) { noise({ t: t, d: 0.014, g: g, a: 0.001, bp: f || 2600, q: 1.2, pan: pan }); }
  // 木塊「叩」：基音（一開始微微往下）＋3.9 倍泛音＋一點敲擊噪音
  function wood(t, f, g, pan, send) {
    tone({ t: t, f: [[0, f * 1.08], [0.012, f]], d: 0.09, g: g, a: 0.0015, pan: pan, send: send });
    tone({ t: t, f: f * 3.9, d: 0.03, g: g * 0.22, a: 0.001, pan: pan });
    noise({ t: t, d: 0.012, g: g * 0.35, a: 0.001, bp: Math.min(f * 2.5, 5000), q: 1.4, pan: pan });
  }
  // 悶悶的「咚」：低頻正弦往下＋低通噪音＋手機喇叭聽得到的中頻
  function thud(t, g, f, pan, send) {
    tone({ t: t, f: f, f2: f * 0.5, d: 0.3, g: g, a: 0.004, pan: pan, send: send });
    tone({ t: t, f: f * 2.8, f2: f * 1.5, d: 0.1, g: g * 0.35, a: 0.003, pan: pan });
    noise({ t: t, d: 0.14, g: g * 0.6, a: 0.003, lp: [[0, 900], [0.14, 200]], lq: 0, pan: pan });
  }
  // 柔和小鑼：幾個不和諧泛音、軟槌（起音慢一點），各自不同長度的衰減
  // （低泛音一組、高泛音一組，各組共用一個包絡，省節點）
  function gong(t, f, g, d, pan, send) {
    tone({ t: t, fs: [f, f * 1.483], uni: [-4, 5], d: d, g: g * 0.7, a: 0.012, pan: pan, send: send });
    tone({ t: t, fs: [f * 1.932, f * 2.546, f * 3.12], d: d * 0.45, g: g * 0.3, a: 0.01, pan: pan, send: send });
    noise({ t: t, d: 0.08, g: g * 0.5, a: 0.004, lp: 500, lq: 0, pan: pan });
  }

  // ───────── 音效表 ─────────
  var FX = {
    // ── 介面 ──
    tap: function (t) {   // 霧面玻璃上輕點：短短一聲「滴」
      var f = N(19) * rnd(0.985, 1.015);   // E♭6 附近
      tone({ t: t, f: [[0, f * 1.03], [0.02, f]], d: 0.07, g: 0.08, a: 0.0015 });
      tone({ t: t, f: f * 2.76, d: 0.02, g: 0.01, a: 0.001 });
      click(t, 0.022, 3200);
    },
    toggle: function (t) {   // 小開關「喀－嗒」：兩個很輕的小木音，往上五度
      tone({ t: t, f: [[0, N(12) * 1.06], [0.01, N(12)]], d: 0.05, g: 0.07, a: 0.0015, pan: -0.1 });
      tone({ t: t + 0.05, f: [[0, N(19) * 1.06], [0.01, N(19)]], d: 0.07, g: 0.06, a: 0.0015, pan: 0.1 });
      click(t + 0.05, 0.018, 3000, 0.1);
    },
    page: function (t) {   // 切換分頁／翻開筆記：紙張輕輕「唰」一下
      noise({ t: t, env: [[0, 0], [0.04, 1], [0.13, 0]], g: 0.06, bp: [[0, 1600], [0.13, 3800]], q: 0.9, am: [40, 0.35], pan: [[0, -0.2], [0.13, 0.2]] });
      click(t + 0.11, 0.015, 2400, 0.2);
    },
    warn: function (t) {   // 溫柔的錯誤提示：兩聲悶悶的「嗯、嗯」往下半音（不刺耳）
      tone({ t: t, f: N(-5), env: [[0, 0], [0.012, 1], [0.09, 0.5], [0.13, 0]], g: 0.08, type: 'triangle', lp: 900, lq: 0 });
      tone({ t: t + 0.15, f: N(-6), env: [[0, 0], [0.012, 1], [0.12, 0.5], [0.2, 0]], g: 0.08, type: 'triangle', lp: 800, lq: 0 });
      tone({ t: t + 0.15, f: N(-18), env: [[0, 0], [0.015, 1], [0.2, 0]], g: 0.03 });
    },
    tick: function (t) {   // 倒數最後 5 秒：輕輕的時鐘「嗒」
      tone({ t: t, f: [[0, 2093 * 1.04], [0.008, 2093]], d: 0.035, g: 0.045, a: 0.001 });
      tone({ t: t, f: 700, d: 0.03, g: 0.03, a: 0.001 });   // 中頻一點木頭身體
      noise({ t: t, d: 0.012, g: 0.04, a: 0.001, bp: 3600, q: 1.5 });
    },

    // ── 牌 ──
    shuffle: function (t) {   // 洗牌（約 0.8 秒）：左右兩疊牌交錯彈落（每秒約百張的「嗶哩哩」，由快變慢）＋牌橋收攏的「唰」＋在桌上敲齊
      var env = [[0, 0], [0.03, 1], [0.38, 0.9], [0.52, 0]];
      noise({ t: t, env: env, g: 0.16, amf: 1, am: [[[0, 62], [0.52, 34]], 1, 'flap'], bp: [[0, 3600], [0.52, 2400]], q: 0.8, pan: -0.35 });
      noise({ t: t + 0.013, env: env, g: 0.15, amf: 1, am: [[[0, 55], [0.52, 30]], 1, 'flap'], bp: [[0, 3100], [0.52, 2100]], q: 0.8, pan: 0.35 });
      noise({ t: t + 0.46, env: [[0, 0], [0.1, 1], [0.24, 0]], g: 0.07, bp: [[0, 2800], [0.24, 1300]], q: 0.9 });
      noise({ t: t + 0.72, d: 0.05, g: 0.12, a: 0.001, lp: [[0, 2600], [0.05, 700]], lq: 0 });
      tone({ t: t + 0.72, f: 260, f2: 150, d: 0.06, g: 0.05, a: 0.002 });
    },
    deal: function (t) {   // 發一張牌：牌面滑過絨布「唰」（很短；連發時每張都有一點不一樣）
      var p = rnd(-0.3, 0.3), k = rnd(0.92, 1.08);
      noise({ t: t, env: [[0, 0], [0.01, 1], [0.055, 0.4], [0.09, 0]], g: 0.12, bp: [[0, 4200 * k], [0.09, 1800 * k]], q: 0.8, pan: [[0, p - 0.15], [0.09, p + 0.15]] });
      click(t + 0.072, 0.03, 2000 * k, p + 0.15);
    },
    flip: function (t) {   // 翻牌：「咻」地翻過來，輕輕「啪」
      noise({ t: t, env: [[0, 0], [0.035, 1], [0.06, 0]], g: 0.1, bp: [[0, 1300], [0.06, 4200]], q: 1.1 });
      noise({ t: t + 0.058, d: 0.05, g: 0.1, a: 0.001, lp: [[0, 3200], [0.05, 800]], lq: 0 });
      tone({ t: t + 0.058, f: 1400, f2: 900, d: 0.04, g: 0.02, a: 0.001 });
    },
    reshuffle: function (t) {   // 重新洗牌：牌在桌上打旋（左右繞的顆粒）＋一陣風，最後敲齊
      noise({ t: t, env: [[0, 0], [0.15, 1], [0.6, 0.7], [0.8, 0]], g: 0.13, amf: 1, am: [[[0, 22], [0.4, 40], [0.8, 26]], 1, 'flap'],
        bp: [[0, 2200], [0.4, 3600], [0.8, 2400]], q: 0.8, pan: [[0, -0.7], [0.2, 0.7], [0.4, -0.7], [0.6, 0.7], [0.8, 0]] });
      noise({ t: t, env: [[0, 0], [0.4, 1], [0.85, 0]], g: 0.07, bp: [[0, 500], [0.45, 2000], [0.85, 800]], q: 0.9, pan: [[0, 0.6], [0.85, -0.6]], send: 0.3 });
      noise({ t: t + 0.82, d: 0.05, g: 0.1, a: 0.001, lp: [[0, 2600], [0.05, 700]], lq: 0 });
      tone({ t: t + 0.82, f: 240, f2: 140, d: 0.06, g: 0.04, a: 0.002 });
    },

    // ── 發言 ──
    glow: function (t) {   // 看到自己的詞：一小團柔光亮起（A♭maj9 的高音往上灑＋微光嗡鳴＋細細的空氣聲）
      var s = [12, 16, 19, 23, 26, 28], ev = [], i;
      for (i = 0; i < s.length; i++) ev.push([0.05 + i * 0.075 + rnd(0, 0.015), N(s[i]), 1 - i * 0.08, 0.6]);
      seq(t, ev, 3, { g: 0.035, wave: 'cel', span: 0.5, send: 0.5 });
      tone({ t: t, fs: [N(12), N(19)], uni: [-6, 6], env: [[0, 0], [0.35, 1], [0.8, 0.6], [1.3, 0]], g: 0.012, vib: [5, 6, 0.3], send: 0.5 });
      noise({ t: t, env: [[0, 0], [0.4, 1], [1.2, 0]], g: 0.02, hp: 4500, am: [11, 0.6], send: 0.6 });
    },
    turn: function (t) {   // 輪到你發言：兩聲溫柔的鋼片琴「叮－咚」（往上四度）
      cel(t, N(7), 0.07, 0.8, -0.15, 0.35);          // E♭5
      cel(t + 0.16, N(12), 0.075, 1.0, 0.15, 0.4);   // A♭5
      glint(t + 0.16, N(24), 0.012, 0.6, 0.2, 0.5);  // 上方八度一點亮光
    },
    timeup: function (t) {   // 時間到：鋼片琴「叮－咚」往下＋一聲柔軟的低音
      cel(t, N(12), 0.08, 0.7, -0.1, 0.35);          // A♭5
      cel(t + 0.2, N(7), 0.08, 1.0, 0.1, 0.4);       // E♭5
      tone({ t: t + 0.2, f: N(-12), d: 0.9, g: 0.06, a: 0.02 });    // A♭3
      tone({ t: t + 0.2, f: N(-5), d: 0.7, g: 0.025, a: 0.02 });    // E♭4
    },
    send: function (t) {   // 訊息送出：輕輕往上「咻」＋一顆小撥弦
      noise({ t: t, env: [[0, 0], [0.07, 1], [0.15, 0]], g: 0.06, bp: [[0, 900], [0.15, 3200]], q: 1.2, pan: [[0, -0.1], [0.15, 0.3]] });
      pluck(t + 0.1, N(19), 0.06, 0.3, 0.25, 0.3);   // E♭6
    },
    bubble: function (t) {   // 別人的對話泡泡浮出來：很輕的「啵」
      var f = rnd(620, 760);
      tone({ t: t, f: [[0, f * 0.6], [0.03, f], [0.1, f * 1.04]], d: 0.1, g: 0.06, a: 0.003 });
      tone({ t: t + 0.01, f: f * 2.02, d: 0.05, g: 0.008, a: 0.002 });
    },
    emote: function (t) {   // 表情：俏皮的兩顆撥弦往上跳＋小「啵」＋一點亮片
      var k = rnd(0.97, 1.03);
      tone({ t: t, f: [[0, 500 * k], [0.06, 900 * k]], d: 0.07, g: 0.03, a: 0.003 });
      pluck(t, N(12) * k, 0.07, 0.25, -0.15, 0.25);        // A♭5
      pluck(t + 0.075, N(19) * k, 0.07, 0.35, 0.15, 0.3);  // E♭6
      glint(t + 0.14, N(31) * k, 0.012, 0.3, 0.3, 0.4);    // E♭7
    },

    // ── 投票 ──
    'vote-start': function (t) {   // 開始投票（約 1 秒）：時鐘「滴、答」＋一聲柔和的小鑼
      tone({ t: t, f: [[0, 1690], [0.01, 1568]], d: 0.06, g: 0.05, a: 0.0015, pan: -0.2, send: 0.1 });
      click(t, 0.03, 3000);
      tone({ t: t + 0.2, f: [[0, 1270], [0.01, 1175]], d: 0.07, g: 0.05, a: 0.0015, pan: 0.2, send: 0.1 });
      click(t + 0.2, 0.03, 2400);
      gong(t + 0.4, N(-12), 0.07, 1.0, 0, 0.35);     // A♭3
    },
    ballot: function (t) {   // 選票投進箱子：紙片「唰」滑進投票口，「咚」地落進木箱
      noise({ t: t, env: [[0, 0], [0.03, 1], [0.12, 0.6], [0.16, 0]], g: 0.08, bp: [[0, 2400], [0.16, 3600]], q: 1, am: [44, 0.4] });
      noise({ t: t + 0.17, d: 0.12, g: 0.14, a: 0.002, lp: [[0, 1300], [0.12, 250]], lq: 0.5 });
      tone({ t: t + 0.17, f: 190, f2: 110, d: 0.14, g: 0.07, a: 0.003 });
      tone({ t: t + 0.17, f: 420, f2: 300, d: 0.06, g: 0.03, a: 0.002 });   // 木箱共鳴（手機喇叭聽得到）
    },
    tally: function (t) {   // 開票記一票：清脆的木頭「叩」（同一人連續得票時把 pitch 往上加，就一聲比一聲高）
      wood(t, N(11), 0.09, 0, 0.12);   // G5
    },
    tie: function (t) {   // 平票：懸而未決的掛留和弦（A♭sus4＋sus2 的亮點），不解決
      pad(t, [N(-12), N(-7), N(-5), N(0)], 0.02, 1.7, 0.25, 1500, 0, 0.35);   // A♭3 D♭4 E♭4 A♭4
      cel(t + 0.05, N(14), 0.04, 1.0, -0.25, 0.45);   // B♭5
      cel(t + 0.2, N(17), 0.04, 1.1, 0.25, 0.45);     // D♭6
    },

    // ── 揭曉 ──
    out: function (t) {   // 淘汰：低沉的悶響＋往下掉的一聲
      thud(t, 0.2, 100, 0, 0.15);
      var env = [[0, 0], [0.03, 1], [0.4, 0.6], [0.85, 0]];
      tone({ t: t + 0.05, f: [[0, N(7)], [0.7, N(-12)]], env: env, g: 0.06, type: 'triangle', lp: [[0, 2200], [0.85, 600]], lq: 0, vib: [5, 18, 0.3], send: 0.35 });
      tone({ t: t + 0.05, f: [[0, N(-5)], [0.7, N(-24)]], env: env, g: 0.04, send: 0.2 });
    },
    'mask-shatter': function (t) {   // 揭曉臥底（約 1.2 秒）：面具「喀啦」裂開＋碎片叮叮落下＋倒放般的漲起，揭曉那一刻收掉
      var i, k = rnd(0.98, 1.02), ev = [];
      noise({ t: t, d: 0.09, g: 0.22, a: 0.001, hp: 1800, lp: 7000, lq: 0 });                       // 裂開的「喀」
      noise({ t: t, d: 0.05, g: 0.18, a: 0.001, bp: 900, q: 0.8 });                                  // 裂開的身體
      tone({ t: t, fs: [2817 * k, 3610 * k, 4730 * k], d: 0.32, g: 0.03, a: 0.001, pan: 0.1, send: 0.4 });   // 玻璃不和諧的共鳴
      for (i = 0; i < 7; i++) ev.push([0.06 + i * 0.07 + rnd(0, 0.03), rnd(2400, 5200), 1 - i * 0.09, rnd(0.12, 0.2)]);
      seq(t, ev, 2, { g: 0.024, span: 0.6, send: 0.4 });                                            // 碎片叮叮落下
      thud(t, 0.18, 90);
      noise({ t: t + 0.4, env: [[0, 0], [0.55, 0.35], [0.76, 1], [0.8, 0]], g: 0.09, bp: [[0, 600], [0.8, 3000]], q: 0.8, send: 0.2 });
      tone({ t: t + 0.4, fs: [N(-15), N(-3)], env: [[0, 0], [0.6, 0.4], [0.76, 1], [0.8, 0]], g: 0.035, type: 'sawtooth', lp: [[0, 300], [0.8, 2200]], lq: 0 });
      tone({ t: t + 1.2, fs: [N(-27), N(-15)], d: 0.9, g: 0.05, a: 0.01, send: 0.3 });   // 揭曉後一點暗色的餘韻（F2 F3）
    },
    blank: function (t) {   // 揭曉白板：珍珠般柔亮的微光（成對微微走音的高音、輕輕顫動）＋氣音
      var env = [[0, 0], [0.12, 1], [0.5, 0.5], [1.1, 0]];
      glint(t, N(12), 0.03, 0.9, 0, 0.5);
      tone({ t: t, fs: [N(19), N(28)], uni: [-7, 7], env: env, g: 0.014, am: [6, 0.5], pan: -0.4, send: 0.6 });         // E♭6 C7
      tone({ t: t + 0.13, fs: [N(24), N(31)], uni: [-7, 7], env: env, g: 0.012, am: [7.3, 0.5], pan: 0.4, send: 0.6 });  // A♭6 E♭7
      noise({ t: t, env: [[0, 0], [0.3, 1], [1.2, 0]], g: 0.03, bp: [[0, 2000], [1.2, 5000]], q: 0.7, send: 0.5 });
    },
    'civ-reveal': function (t) {   // 平民被淘汰：一聲柔軟、有點難過的鐘（帶小三度泛音）＋F 小調的薄鋪底
      var f = N(-3);   // F4
      tone({ t: t, f: f * 0.5, d: 2.0, g: 0.05, a: 0.004, send: 0.3 });
      tone({ t: t, f: f, d: 1.6, g: 0.07, a: 0.003, send: 0.4 });
      tone({ t: t, f: f * 1.19, d: 1.2, g: 0.04, a: 0.003, send: 0.4 });
      tone({ t: t, f: f * 1.5, d: 0.8, g: 0.02, a: 0.002, send: 0.3 });
      tone({ t: t, f: f * 2, d: 0.9, g: 0.035, a: 0.002, send: 0.3 });
      pad(t + 0.05, [N(-15), N(-12), N(-8)], 0.015, 1.6, 0.4, 900, 0, 0.3);   // F3 A♭3 C4
    },

    // ── 結算（約 2.5 秒）──
    'civ-win': function (t) {   // 平民勝利：明亮的鋼片琴琶音往上＋和弦綻開＋亮片
      var arp = [0, 4, 7, 12, 16, 19, 24], sp = [31, 28, 33, 36, 31, 35], ev = [], ev2 = [], i, b = t + 0.62;
      for (i = 0; i < arp.length; i++) ev.push([i * 0.085, N(arp[i]), 1, 0.9]);
      seq(t, ev, 3, { g: 0.07, wave: 'cel', span: 0.55, send: 0.35 });
      pad(b, [N(-12), N(-8), N(-5), N(-1)], 0.02, 1.9, 0.08, 2000, 0, 0.3);   // A♭maj7
      cel(b, N(24), 0.06, 1.6, 0, 0.45);
      tone({ t: b, f: N(-24), d: 1.6, g: 0.07, a: 0.01 });
      for (i = 0; i < sp.length; i++) ev2.push([0.1 + i * 0.11 + rnd(0, 0.03), N(sp[i]), 1, 0.45]);
      seq(b, ev2, 2, { g: 0.018, span: 0.8, send: 0.6 });
      noise({ t: b, env: [[0, 0], [0.05, 1], [1.2, 0]], g: 0.02, hp: 6000, send: 0.5 });
    },
    'spy-win': function (t) {   // 臥底勝利：低沉的一擊＋天鵝絨般的暗色和弦慢慢打開＋帷幕「唰」地拉過
      thud(t, 0.24, 70, 0, 0.2);
      tone({ t: t, f: N(-27), d: 2.2, g: 0.08, a: 0.01 });   // F2
      pad(t + 0.02, [N(-15), N(-12), N(-8), N(-5), N(-1)], 0.016, 2.5, 0.35, [[0, 350], [1.0, 1700], [2.4, 600]], 0, 0.35);   // Fm9
      noise({ t: t + 0.15, env: [[0, 0], [0.45, 1], [1.3, 0]], g: 0.06, bp: [[0, 500], [0.6, 1800], [1.3, 700]], q: 0.7, pan: [[0, -0.8], [1.3, 0.8]], send: 0.3 });
      seq(t + 0.9, [[0, N(-1), 1, 1.2], [0.25, N(2), 0.8, 1.2]], 2, { g: 0.03, wave: 'cel', span: 0.3, send: 0.5 });   // G4 → B♭4 神祕的兩聲
    },
    'blank-win': function (t) {   // 白板勝利：空靈的光往上升（利地安音階的鈴聲一路往上、氣音與鋪底一起漲）
      var s = [0, 2, 4, 6, 7, 9, 11, 12, 14, 16], ev = [], i;
      for (i = 0; i < s.length; i++) ev.push([i * 0.12, N(s[i] + 12), 0.8 + i * 0.02, 0.8]);
      seq(t, ev, 3, { g: 0.03, span: 0.6, send: 0.55 });
      pad(t, [N(-12), N(-5), N(2)], 0.016, 2.5, 1.2, [[0, 500], [2.0, 2600]], 0, 0.5);
      noise({ t: t, env: [[0, 0], [1.6, 1], [2.5, 0]], g: 0.03, bp: [[0, 1200], [2.0, 6000]], q: 0.8, send: 0.5 });
      tone({ t: t, f: N(28), uni: [-6, 6], env: [[0, 0], [1.4, 1], [2.5, 0]], g: 0.012, am: [7, 0.5], send: 0.6 });
    },
    'team-win': function (t) {   // 團隊勝利：溫暖的大調終止式（IV → V → I），撥弦＋鋪底＋低音
      // 四個聲部連貫地走（D♭→E♭→A♭），換和弦時滑 30 ms；同一組振盪器，省節點
      var V = [[-19, -17, -17], [-15, -13, -12], [-12, -10, -8], [-7, -5, -5]], fs = [], i;
      function line(a) { return [[0, N(a[0])], [0.3, N(a[0])], [0.33, N(a[1])], [0.62, N(a[1])], [0.65, N(a[2])]]; }
      for (i = 0; i < V.length; i++) fs.push(line(V[i]));
      tone({ t: t, fs: fs, uni: [-8, 8], env: [[0, 0], [0.04, 1], [0.6, 0.85], [0.66, 1], [1.4, 0.75], [2.4, 0]], g: 0.016, type: 'sawtooth',
        lp: [[0, 1500], [0.62, 1500], [0.7, 1900], [2.4, 900]], lq: -3, send: 0.3 });
      tone({ t: t, f: line([-31, -29, -24]), env: [[0, 0], [0.03, 1], [0.6, 0.8], [0.66, 1], [2.3, 0]], g: 0.06 });   // 低音 D♭2 E♭2 A♭2
      seq(t, [[0, N(9), 1, 0.5], [0.3, N(11), 1, 0.5], [0.62, N(12), 1, 1.5]], 2, { g: 0.07, type: 'triangle', lp: 3000, lq: 0, span: 0.3, send: 0.35 });   // 旋律 F5 G5 A♭5
      cel(t + 0.62, N(28), 0.03, 1.4, 0.2, 0.5);
    },

    // ── 房間 ──
    'lights-out': function (t) {   // 熄燈（約 1.4 秒）：低沉地漲起，開關「喀」，然後「噓——」地安靜下來
      tone({ t: t, fs: [N(-27), N(-15)], uni: [-6, 6], env: [[0, 0], [0.55, 1], [0.75, 0.5], [1.4, 0]], g: 0.035, type: 'sawtooth', lp: [[0, 200], [0.55, 900], [1.4, 150]], lq: 0, send: 0.25 });
      tone({ t: t, f: N(-27), env: [[0, 0], [0.55, 1], [1.3, 0]], g: 0.07 });
      click(t + 0.55, 0.035, 1800);
      noise({ t: t + 0.5, env: [[0, 0], [0.12, 1], [0.9, 0]], g: 0.05, bp: [[0, 3000], [0.9, 900]], q: 0.6, send: 0.3 });
    },
    join: function (t) {   // 有人入座：柔軟的坐墊「噗」＋兩顆往上的撥弦
      noise({ t: t, d: 0.12, g: 0.09, a: 0.004, lp: [[0, 900], [0.12, 250]], lq: 0 });
      tone({ t: t, f: 150, f2: 100, d: 0.1, g: 0.05, a: 0.004 });
      pluck(t + 0.06, N(7), 0.06, 0.35, -0.1, 0.3);    // E♭5
      pluck(t + 0.14, N(12), 0.06, 0.5, 0.1, 0.35);    // A♭5
    },
    leave: function (t) {   // 有人離席：兩顆往下的撥弦＋輕輕「咻」走
      pluck(t, N(12), 0.055, 0.3, 0.1, 0.3);
      pluck(t + 0.09, N(4), 0.055, 0.45, -0.1, 0.3);   // C5
      noise({ t: t + 0.05, env: [[0, 0], [0.08, 1], [0.25, 0]], g: 0.04, bp: [[0, 2000], [0.25, 700]], q: 1, pan: [[0, 0], [0.25, -0.7]] });
    }
  };

  // ───────── 背景氛圍（無縫循環：全部是持續的振盪器＋極慢的 LFO，沒有循環接縫，也沒有每格 JS）─────────
  // 午夜酒廊的柔和鋪底：A♭maj9 ↔ Fm9 極慢地交替（低音 A♭↔F、最上面 B♭↔A♭，約 24 秒一輪），
  // 濾波像呼吸一樣開合（約 31 秒），幾個聲部微微走音（合唱感），再加一點點房間空氣聲
  // 每個聲部：[Hz, 音量, 交替方向(+1 跟 A♭ 那邊／−1 跟 F 那邊／0 一直在), 聲像, 走音方向]
  var AMBV = [
    [103.83, 0.012, 1, 0, 0], [87.31, 0.012, -1, 0, 0],
    [261.63, 0.0058, 0, -0.35, 1], [311.13, 0.005, 0, 0.3, -1], [392.0, 0.0047, 0, -0.2, 1],
    [466.16, 0.0043, 1, 0.4, -1], [415.30, 0.0043, -1, 0.4, -1]
  ];
  function ambBuild(A, t) {
    var c = A.e.c, i, v, o, g;
    var lp = an(A, c.createBiquadFilter());
    lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = -3; lp.connect(A.mix);
    var xf = aosc(A, 1 / 24, 'cos'), br = aosc(A, 1 / 31), dr = aosc(A, 0.13);
    amodp(A, br, 380, lp.frequency);
    var up = ag(A, 5), dn = ag(A, -5);   // 走音 ±5 音分（兩組反向）
    dr.connect(up); dr.connect(dn);
    for (i = 0; i < AMBV.length; i++) {
      v = AMBV[i]; o = aosc(A, v[0], 'soft'); g = ag(A, v[2] ? v[1] / 2 : v[1]);
      o.connect(g);
      if (v[2]) amodp(A, xf, v[1] / 2 * v[2], g.gain);
      if (v[4]) (v[4] > 0 ? up : dn).connect(o.detune);
      apan(A, g, v[3]).connect(lp);
    }
    // 房間空氣：很輕的帶通噪音，跟著濾波一起呼吸
    var ns = an(A, c.createBufferSource()), nf = an(A, c.createBiquadFilter()), ng = ag(A, 0.0016);
    ns.buffer = A.e.nb; ns.loop = true; ns.playbackRate.value = 0.7; A.srcs.push(ns);
    nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = 0.6;
    ns.connect(nf); nf.connect(ng); ng.connect(A.mix);
    amodp(A, br, 0.0007, ng.gain);
  }
  var AMB_TICK = null;   // 這個遊戲的背景氛圍不需要偶發事件

  // 背景氛圍的小工具：建立的節點都記在 A.nodes，拆的時候一起 disconnect
  function an(A, n) { A.nodes.push(n); return n; }
  function ag(A, v) { var g = an(A, A.e.c.createGain()); g.gain.value = v; return g; }
  function aosc(A, f, w) {
    var o = an(A, A.e.c.createOscillator()), pw = w ? periodic(A.e, w) : null;
    if (pw) o.setPeriodicWave(pw); else o.type = w === 'cos' ? 'sine' : w ? 'triangle' : 'sine';
    o.frequency.value = f; A.srcs.push(o);
    return o;
  }
  function amodp(A, lfo, depth, param) { var g = ag(A, depth); lfo.connect(g); g.connect(param); return g; }
  function apan(A, from, p) {   // 聲像（舊瀏覽器沒有 StereoPanner 就直接接）
    var c = A.e.c, n;
    if (!p || !c.createStereoPanner) return from;
    n = an(A, c.createStereoPanner()); n.pan.value = p; from.connect(n);
    return n;
  }

  // 建立一個背景氛圍實體：…聲部 → A.mix（線性淡入 1.5 秒）→ A.out（淡出／復活，只用 setTargetAtTime，不會跳值）→ 'amb' 分組
  function ambStart(e, t, live, end) {
    var c = e.c, A = { e: e, srcs: [], nodes: [], live: live, dying: false, fast: false, gone: false, timer: 0, kill: 0, quiet: 0 }, i, s;
    A.mix = an(A, c.createGain()); A.out = an(A, c.createGain());
    A.mix.gain.setValueAtTime(0, t); A.mix.gain.linearRampToValueAtTime(1, t + FADE_IN);
    A.out.gain.setValueAtTime(1, t);
    A.mix.connect(A.out); A.out.connect(e.ga);
    ambBuild(A, t, live, end);
    A.srcs[0].onended = function () { ambGone(A); };
    for (i = 0; i < A.srcs.length; i++) {
      s = A.srcs[i];
      if (s.buffer) s.start(t, Math.random() * 1.6); else s.start(t);
      if (end) s.stop(end);
    }
    if (live) LOOPS++;
    return A;
  }
  function ambGone(A) {
    if (A.gone) return;
    A.gone = true;
    clearTimeout(A.timer); clearTimeout(A.kill);
    for (var i = 0; i < A.nodes.length; i++) { try { A.nodes[i].disconnect(); } catch (err) {} }
    if (A.live) LOOPS--;
    if (AMB === A) AMB = null;
  }
  // 淡出：fast＝stop()／關閉時（約 150 ms），否則約 1.5 秒；淡完才真的停掉聲源（中途又要開，就原地復活）
  function ambFade(A, fast) {
    var c = A.e.c, now = c.currentTime, tau = fast ? 0.035 : FADE_TAU;
    A.out.gain.setTargetAtTime(0, now, tau);
    A.dying = true; A.fast = !!fast;
    A.quiet = now + tau * 6;   // 6 個時間常數後只剩 0.25%（再加上氛圍本身很小聲，已經完全聽不到）
    clearTimeout(A.timer); A.timer = 0;
    clearTimeout(A.kill);
    A.kill = setTimeout(function () { safe(function () { ambKill(A); }); }, Math.ceil(tau * 6000) + 60);
  }
  function ambKill(A) {
    if (!A.dying || A.gone) return;
    if (AMB === A) AMB = null;
    var c = A.e.c, at = Math.max(c.currentTime, A.quiet) + 0.02;   // context 暫停中也要等音訊時間真的淡完才停
    for (var i = 0; i < A.srcs.length; i++) { try { A.srcs[i].stop(at); } catch (err) {} }
  }
  function ambRevive(A) {
    clearTimeout(A.kill); A.kill = 0;
    A.dying = false; A.fast = false;
    A.out.gain.setTargetAtTime(1, A.e.c.currentTime, FADE_TAU);
    if (AMB_TICK) AMB_TICK(A);
  }
  // 依照「想要」的狀態調整：要＝開著、啟用中、主音量與 amb 分組都 > 0
  function ambSync(fast) {
    var should = want && on && vol > 0 && GRP.amb > 0, e;
    if (should) {
      e = ensure();
      if (!e) return;
      if (AMB && AMB.dying) ambRevive(AMB);
      else if (!AMB) { AMB = ambStart(e, e.c.currentTime + 0.02, true, 0); if (AMB_TICK) AMB_TICK(AMB); }
    } else if (AMB && (!AMB.dying || (fast && !AMB.fast))) ambFade(AMB, fast);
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
  // 淡出一個聲部：fade 0＝還沒開始響（例如在暫停中的 context 排隊），直接歸零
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
    var c = e.c, o = opts && typeof opts === 'object' ? opts : {}, now = c.currentTime;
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
    X = { c: c, e: e, v: v, nb: e.nb, P: P };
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
    var n = num(v);
    if (n !== n) return;
    vol = cl(n, 0, 1);
    if (E) safe(function () { E.out.gain.setTargetAtTime(vol, E.c.currentTime, 0.02); });
    ambSync(false);
  }
  function setGrp(name, v) {
    var n = num(v);
    if (typeof name !== 'string' || !GRP.hasOwnProperty(name) || n !== n) return;
    GRP[name] = cl(n, 0, 1);
    if (E) safe(function () { (name === 'sfx' ? E.gs : E.ga).gain.setTargetAtTime(GRP[name], E.c.currentTime, 0.02); });
    if (name === 'amb') ambSync(false);
  }

  // 停掉所有音效（背景氛圍另外處理）：整個圖層淡出、換新的一層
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
    var list = typeof name === 'string' ? [name] : name && name.length != null ? name : [];
    cfg = cfg || {};
    if (typeof Promise === 'undefined') return null;
    return new Promise(function (res, rej) {
      if (!OAC) { rej(new Error('no OfflineAudioContext')); return; }
      for (var i = 0; i < list.length; i++) if (typeof list[i] !== 'string' || !FX.hasOwnProperty(list[i])) { rej(new Error('unknown sound ' + list[i])); return; }
      var sr = cfg.sampleRate || 44100, len = Math.ceil(sr * (cfg.seconds || 4)), oc = new OAC(2, len, sr);
      var e = makeEngine(oc, cfg), at = cfg.at || 0.01;
      e.out.gain.value = cfg.volume == null ? 1 : cfg.volume;
      e.gs.gain.value = cfg.sfx == null ? 1 : cfg.sfx;
      e.ga.gain.value = cfg.amb == null ? 1 : cfg.amb;
      if (cfg.ambient) ambStart(e, at, false, len / sr);
      for (i = 0; i < list.length; i++) fire(e, list[i], opts, at);
      oc.oncomplete = function (ev) { res(ev.renderedBuffer); };
      var p = oc.startRendering();
      if (p && p.then) p.then(res, rej);
    });
  }

  // 從背景回來時試著喚醒（iOS 會在切到別的 App 時中斷音訊）；不在手勢裡可能失敗，下一次 unlock()／play() 會再試
  try {
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && E && E.live && (AMB || E.voices.length)) safe(function () { wake(E); });
    });
  } catch (err) {}

  window.UCSfx = {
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
    setGroup: function (name, v) { safe(function () { setGrp(name, v); }); },
    group: function (name) { return typeof name === 'string' && GRP.hasOwnProperty(name) ? GRP[name] : null; },
    setEnabled: function (b) {
      on = !!b;
      safe(function () { if (!on) stopAll(); ambSync(!on); });
    },
    enabled: function () { return on; },
    play: function (name, opts) {
      safe(function () {
        if (!on || vol <= 0 || GRP.sfx <= 0 || typeof name !== 'string' || !FX.hasOwnProperty(name)) return;
        var e = ensure();
        if (!e) return;
        wake(e);
        fire(e, name, opts, e.c.currentTime + 0.012);
      });
    },
    ambient: function (b) {
      if (!arguments.length) return want;
      want = !!b;
      safe(function () { ambSync(false); });
      return want;
    },
    stop: function () {
      want = false;
      safe(function () { stopAll(); ambSync(true); });
    },
    NAMES: NAMES.slice(),
    _render: function (name, opts, cfg) { return safe(function () { return render(name, opts, cfg); }) || null; },
    _active: function () { return E ? E.voices.length : 0; },
    _loops: function () { return LOOPS; }
  };
})();
