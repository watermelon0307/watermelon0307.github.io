/* 永夜圓桌 ETERNAL NIGHT —— 音效（os/eternal-sfx.js）
 * 一般 <script>：window.ENSfx。全部用 WebAudio 即時合成（振盪器、噪音、濾波、包絡），不下載任何音檔、不連網路；
 * 瀏覽器沒有 WebAudio 時，所有呼叫都安靜地什麼都不做、永不丟例外。
 * 音色方向：燭光搖曳的哥德式石廳——教堂鐘、管風琴、定音鼓、合唱、豎琴、羊皮紙與木門；電影感、厚重但不刺耳。
 * 調性以 D 為中心：晨曦（D 大調）、永夜（D 小調），背景氛圍是 D–A 的空五度。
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
 *                           cfg.ambient＝一起算背景氛圍（name 可以給 []；離線時遠處鐘聲在第 4、34… 秒）、cfg.sfx／cfg.amb 分組音量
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
    'tap', 'toggle', 'door', 'bell', 'card-rub', 'deep', 'crown', 'cue', 'card-drop', 'drum', 'approve', 'reject',
    'choir', 'low-bell', 'fog', 'pendulum', 'dawn', 'night', 'event', 'candle', 'page', 'tick', 'hammer', 'quest-card', 'reveal', 'warn'
  ];

  // 混音台（dB）：每個音效先各自設計，再在這裡統一調整相對音量
  // 介面最小聲、牌與提示中等、揭曉與表決稍大、大場面（門、鼓、合唱、結算）最大
  var MIX = {
    tap: 6.5, toggle: 11.5, door: -4.5, bell: -3.5, 'card-rub': 5, deep: -2.5, crown: 0.5, cue: 5,
    'card-drop': 1.5, drum: -8, approve: -1, reject: -0.5, choir: 2.5, 'low-bell': -1.5, fog: -3, pendulum: 1.5,
    dawn: -6.5, night: 1.5, event: 0, candle: 3.5, page: 3, tick: 9.5, hammer: -2.5, 'quest-card': 5.5,
    reveal: 2, warn: -2
  };

  // 殘響：石造大廳——延遲長一點、回授多一點（餘韻約 2 秒）、高頻暗一點
  var REV = { T: [0.0613, 0.0749, 0.0887, 0.1021, 0.0533, 0.1171], fb: 0.8, fd: 0.012, lp: 3200, ld: 250, hp: 200, wet: 0.3 };

  // 自訂波形（第 n 個數字＝第 n 次諧波的振幅）：organ＝管風琴（基音＋一串漸弱的泛音）；bell＝明亮乾淨的鐘琴；cos＝從最大值起跑的 LFO
  var WAVES = { organ: [1, 0.62, 0.36, 0.26, 0.12, 0.1, 0.05, 0.045, 0.02], bell: [1, 0.45, 0.25, 0.15, 0.06, 0.04], cos: [1] };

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
  var DR = 293.66;                       // 主音 D4（背景氛圍也是 D–A 的五度）
  function D(s) { return hz(DR, s); }    // 以 D4 為 0 的半音數

  // 一串短音（琶音、刷弦、鐘聲、滴答）只用 k 個振盪器輪流發聲：輪到的振盪器在無聲的那一刻跳到下一個音、包絡重新起音，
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
  // 噪音的一串短脈衝（燭火劈啪、擒縱器的喀）：同一個噪音源，包絡在每個時間點尖起又落下（太靠近的略過）
  function spikes(times, len) {
    var env = [[0, 0]], last = -1, i, te;
    for (i = 0; i < times.length; i++) {
      te = times[i];
      if (te < last + len + 0.004) continue;
      env.push([te, 0], [te + 0.0008, 1], [te + len, 0]);
      last = te;
    }
    return env;
  }

  // 教堂鐘：hum 0.5／prime 1（各兩個微微走音 → 慢慢的嗡嗡起伏）、小三度 1.19＋五度 1.5、nominal 2＋2.67；
  // 三組各自衰減（越低越長），外加敲擊聲
  function cbell(t, f, g, d, pan, send) {
    tone({ t: t, fs: [f * 0.5, f], uni: [-3, 3], d: d, g: g * 0.8, a: 0.003, pan: pan, send: send });
    tone({ t: t, fs: [f * 1.19, f * 1.5], d: d * 0.6, g: g * 0.5, a: 0.002, pan: pan, send: send });
    tone({ t: t, fs: [f * 2, f * 2.67], d: d * 0.4, g: g * 0.55, a: 0.0015, pan: pan, send: send });
    noise({ t: t, d: 0.03, g: g * 0.4, a: 0.001, bp: Math.min(f * 4, 5000), q: 1.5, pan: pan });
  }
  // 管風琴：自訂波形，幾個音共用一條低通（lp 可以是掃頻陣列）
  function organ(t, fs, g, env, lp, pan, send) {
    tone({ t: t, fs: fs, env: env, g: g, wave: 'organ', lp: lp || 1600, lq: -3, pan: pan, send: send });
  }
  // 定音鼓：主要模態 1、1.5（剛敲下去音高稍高）＋1.98、2.44（短）＋鼓棒的低通噪音
  function timp(t, f, g, d, pan, send) {
    tone({ t: t, fs: [[[0, f * 1.03], [0.06, f]], [[0, f * 1.545], [0.06, f * 1.5]]], d: d, g: g, a: 0.003, pan: pan, send: send });
    tone({ t: t, fs: [f * 1.98, f * 2.44], d: d * 0.4, g: g * 0.35, a: 0.002, pan: pan, send: send });
    noise({ t: t, d: 0.12, g: g * 0.8, a: 0.002, lp: [[0, 1400], [0.12, 250]], lq: 0, pan: pan, send: send });
  }
  // 木槌／木門「叩」：低頻往下＋中頻木頭聲＋低通噪音
  function knock(t, g, pan, send) {
    tone({ t: t, f: 150, f2: 80, d: 0.18, g: g, a: 0.002, pan: pan, send: send });
    tone({ t: t, f: 330, f2: 200, d: 0.07, g: g * 0.5, a: 0.002, pan: pan, send: send });
    noise({ t: t, d: 0.09, g: g * 0.8, a: 0.001, lp: [[0, 2200], [0.09, 300]], lq: 0, pan: pan, send: send });
  }
  // 鐵門閂「喀」：窄帶噪音＋一點金屬餘響
  function latch(t, g, f, pan) {
    noise({ t: t, d: 0.012, g: g, a: 0.001, bp: f, q: 3, pan: pan });
    tone({ t: t, f: f * 0.83, d: 0.05, g: g * 0.35, a: 0.001, pan: pan, send: 0.15 });
  }
  // 豎琴：三角波＋由亮轉暗的低通
  function harp(t, f, g, d, pan, send) {
    tone({ t: t, f: f, d: d, g: g, a: 0.003, type: 'triangle', lp: [[0, Math.min(f * 10, 7500)], [Math.min(0.3, d * 0.4), f * 2]], lq: 0, pan: pan, send: send });
  }
  // 合唱：每個音兩個微微走音的鋸齒波 → 並聯的母音共振峰（AH＝「啊」、OH＝「喔」）→ 包絡；帶人聲般的顫音
  var AH = [[800, 5, 1], [1150, 6, 0.55], [2800, 8, 0.22]], OH = [[480, 5, 1], [820, 6, 0.5], [2600, 8, 0.15]];
  function voices(t, fs, g, env, vowel, pan, send) {
    tone({ t: t, fs: fs, uni: [-9, 9], env: env, g: g, type: 'sawtooth', fm: vowel, vib: [5.2, 14, 0.5], pan: pan, send: send });
  }

  // ───────── 音效表 ─────────
  var FX = {
    // ── 介面 ──
    tap: function (t) {   // 在石桌上輕點：低調的「叩」，帶一點石廳回音
      var f = 620 * rnd(0.97, 1.03);
      tone({ t: t, f: [[0, f * 1.12], [0.015, f]], d: 0.08, g: 0.08, a: 0.0015, send: 0.06 });
      noise({ t: t, d: 0.015, g: 0.04, a: 0.001, bp: 1900, q: 1.2 });
    },
    toggle: function (t) {   // 鐵製門閂「喀、嗒」
      latch(t, 0.05, 2900, -0.1);
      latch(t + 0.06, 0.045, 2300, 0.1);
    },
    page: function (t) {   // 羊皮紙／古書翻頁：厚一點的紙聲，帶皺褶顆粒，最後紙頁落下
      noise({ t: t, env: [[0, 0], [0.06, 1], [0.2, 0.6], [0.32, 0]], g: 0.08, bp: [[0, 1300], [0.18, 3000], [0.32, 1800]], q: 0.8, am: [rnd(36, 48), 0.5], pan: [[0, 0.25], [0.32, -0.25]], send: 0.12 });
      noise({ t: t + 0.27, d: 0.06, g: 0.06, a: 0.002, lp: [[0, 1500], [0.06, 400]], lq: 0 });
    },
    tick: function (t) {   // 倒數：古老時鐘的「嗒」，石廳裡一點回音
      tone({ t: t, f: [[0, 1650], [0.006, 1500]], d: 0.04, g: 0.045, a: 0.001, send: 0.08 });
      tone({ t: t, f: 420, d: 0.05, g: 0.03, a: 0.001 });
      noise({ t: t, d: 0.012, g: 0.045, a: 0.001, bp: 2800, q: 1.6 });
    },
    warn: function (t) {   // 溫和的錯誤提示：兩聲悶住的低音豎琴，往下半音
      harp(t, D(-5), 0.09, 0.3, 0, 0.2);          // A3
      harp(t + 0.14, D(-6), 0.09, 0.45, 0, 0.2);  // G♯3
    },

    // ── 城堡與入座 ──
    door: function (t) {   // 沉重的城堡木門（約 1.6 秒）：低沉的「嘎——吱」慢慢推開，0.82 秒「轟」地關上
      var fw = [[0, 34], [0.16, 46], [0.32, 39], [0.5, 52], [0.64, 44], [0.78, 56]], b = t + 0.82;
      // 吱嘎：低頻鋸齒波（一下一下的黏滑摩擦）穿過木頭的幾個共鳴
      tone({ t: t, f: fw, env: [[0, 0], [0.1, 0.7], [0.35, 1], [0.65, 0.8], [0.8, 0]], g: 0.09, type: 'sawtooth',
        fm: [[260, 4, 0.6], [650, 5, 1], [1450, 7, 0.55]], vib: [7, 35], pan: -0.2, send: 0.25 });
      tone({ t: b, f: 70, f2: 38, d: 0.8, g: 0.22, a: 0.004, send: 0.3 });
      tone({ t: b, f: 140, f2: 80, d: 0.3, g: 0.1, a: 0.003, send: 0.3 });
      noise({ t: b, d: 0.45, g: 0.25, a: 0.002, lp: [[0, 900], [0.45, 120]], lq: 0, send: 0.45 });
      latch(b + 0.03, 0.04, 2300, 0.2);   // 門環輕響
    },
    bell: function (t) {   // 有人入座：一聲教堂鐘（不和諧泛音、長長的餘韻）
      cbell(t, D(0), 0.06, 2.6, 0, 0.35);
    },
    candle: function (t) {   // 點起燭火：柔和的「呼」＋幾下細小的劈啪
      var cr = [rnd(0.12, 0.25), rnd(0.28, 0.4), rnd(0.43, 0.52), rnd(0.56, 0.66)];
      noise({ t: t, env: [[0, 0], [0.07, 1], [0.25, 0.5], [0.6, 0]], g: 0.09, bp: [[0, 500], [0.2, 1300], [0.6, 700]], q: 0.8, send: 0.2 });
      noise({ t: t, env: [[0, 0], [0.05, 1], [0.4, 0]], g: 0.08, lp: 300, lq: 0 });
      noise({ t: t, env: spikes(cr, 0.006), g: 0.045, bp: 3500, q: 1.2, pan: 0.15 });
    },

    // ── 牌 ──
    'card-rub': function (t) {   // 塔羅牌在絨布上滑過：悶悶的「沙——」，沒有尖銳的邊
      var p = rnd(-0.25, 0.25);
      noise({ t: t, env: [[0, 0], [0.06, 1], [0.2, 0.75], [0.3, 0]], g: 0.11, bp: [[0, 1100], [0.3, 750]], q: 0.7, lp: 2000, lq: 0, am: [rnd(28, 36), 0.35], pan: [[0, p - 0.2], [0.3, p + 0.2]] });
      noise({ t: t, env: [[0, 0], [0.08, 1], [0.3, 0]], g: 0.05, lp: 380, lq: 0, pan: p });
    },
    'card-drop': function (t) {   // 投票牌蓋在桌上：一點摩擦後沉沉的「啪」
      noise({ t: t, env: [[0, 0], [0.02, 1], [0.05, 0]], g: 0.03, bp: 1400, q: 1 });
      noise({ t: t + 0.04, d: 0.08, g: 0.2, a: 0.001, lp: [[0, 2200], [0.08, 450]], lq: 0, send: 0.12 });
      tone({ t: t + 0.04, f: 190, f2: 115, d: 0.08, g: 0.07, a: 0.002 });
    },
    'quest-card': function (t) {   // 任務牌洗入：牌「唰」地插進去、輕輕敲齊，帶一點點魔法微光
      noise({ t: t, env: [[0, 0], [0.02, 1], [0.12, 0]], g: 0.1, bp: [[0, 3200], [0.12, 1400]], q: 0.8, pan: [[0, 0.3], [0.12, -0.1]] });
      noise({ t: t + 0.12, d: 0.05, g: 0.1, a: 0.001, lp: [[0, 2000], [0.05, 500]], lq: 0 });
      seq(t + 0.14, [[0, D(24), 1, 0.6], [0.06, D(31), 0.8, 0.5]], 2, { g: 0.012, wave: 'bell', span: 0.3, send: 0.6 });
    },
    event: function (t) {   // 抽到事件卡：神祕的豎琴刷弦（D 和聲小調一路往上）＋低處一點暗色的嗡鳴
      var s = [-12, -10, -9, -7, -5, -4, -1, 0, 2, 3, 5, 7, 8, 11, 12], ev = [], i;
      for (i = 0; i < s.length; i++) ev.push([i * 0.042, D(s[i]), 0.7 + i * 0.02, i === s.length - 1 ? 1.6 : 0.5]);
      seq(t, ev, 3, { g: 0.07, type: 'triangle', lp: 3200, lq: 0, span: 0.6, send: 0.45 });
      organ(t, [D(-24), D(-17)], 0.025, [[0, 0], [0.4, 1], [1.4, 0]], 500, 0, 0.3);
    },

    // ── 身分與發言 ──
    deep: function (t) {   // 身分揭曉（約 2.2 秒）：深沉共鳴的「咚——」，管風琴低音慢慢打開又合上
      tone({ t: t, f: D(-24), d: 2.2, g: 0.16, a: 0.01, send: 0.3 });
      organ(t, [D(-24), D(-17), D(-12)], 0.05, [[0, 0], [0.04, 1], [0.6, 0.7], [2.2, 0]], [[0, 300], [0.3, 1400], [2.2, 350]], 0, 0.45);
      noise({ t: t, d: 0.35, g: 0.12, a: 0.003, lp: [[0, 700], [0.35, 100]], lq: 0, send: 0.4 });
      tone({ t: t + 0.02, fs: [D(0) * 2, D(0) * 2.67], d: 1.4, g: 0.02, a: 0.003, send: 0.5 });   // 一點鐘的金屬感
    },
    crown: function (t) {   // 王冠傳遞：一陣輕風帶過去，金屬環清亮的共鳴（成對微微走音 → 閃動）
      var f = D(12);
      noise({ t: t, env: [[0, 0], [0.12, 1], [0.35, 0]], g: 0.05, bp: [[0, 1500], [0.35, 4000]], q: 0.9, pan: [[0, -0.6], [0.35, 0.5]], send: 0.3 });
      tone({ t: t + 0.08, fs: [f, f * 2.32], uni: [-5, 5], d: 1.3, g: 0.03, a: 0.002, pan: 0.2, send: 0.45 });
      tone({ t: t + 0.08, fs: [f * 4.25, f * 6.63], uni: [-4, 4], d: 0.5, g: 0.012, a: 0.001, pan: 0.2, send: 0.45 });
      noise({ t: t + 0.08, env: [[0, 0], [0.05, 1], [0.9, 0]], g: 0.012, hp: 5500, am: [13, 0.6], send: 0.5 });
    },
    cue: function (t) {   // 輪到某人發言：一聲柔和的手搖鈴
      var f = D(19);   // A5
      tone({ t: t, f: f, d: 1.1, g: 0.06, a: 0.003, send: 0.4 });
      tone({ t: t, fs: [f * 2.003, f * 2.92], d: 0.35, g: 0.015, a: 0.002, send: 0.3 });
      tone({ t: t, f: f * 0.5, d: 0.6, g: 0.02, a: 0.006 });
    },
    reveal: function (t) {   // 一般揭曉：往上漲的氣音，接著柔和的鐘聲微光
      noise({ t: t, env: [[0, 0], [0.35, 1], [0.45, 0.4], [1.0, 0]], g: 0.05, bp: [[0, 800], [0.4, 4000]], q: 0.8, send: 0.4 });
      seq(t + 0.35, [[0, D(12), 1, 1.0], [0.06, D(19), 0.9, 1.0], [0.12, D(24), 0.8, 1.0]], 3, { g: 0.025, wave: 'bell', span: 0.4, send: 0.55 });
      tone({ t: t + 0.35, f: D(-12), d: 0.9, g: 0.04, a: 0.01, send: 0.3 });
    },

    // ── 表決與任務 ──
    drum: function (t) {   // 同時翻開投票（約 1.2 秒）：定音鼓滾奏漸強，0.85 秒重重一擊
      var env = [[0, 0], [0.8, 1], [0.84, 0.6], [0.87, 0]], rate = [[0, 15], [0.85, 21]];
      // 滾奏：鼓皮一直在共鳴（調幅淺），鼓棒的噪音才一下一下分明
      tone({ t: t, fs: [D(-24), D(-24) * 1.5, D(-24) * 1.98], env: env, g: 0.1, amf: 1, am: [rate, 0.55, 'flap'], lp: 900, lq: 0, send: 0.3 });
      noise({ t: t, env: env, g: 0.08, amf: 1, am: [rate, 0.9, 'flap'], lp: 700, lq: 0, send: 0.3 });
      timp(t + 0.85, D(-24), 0.26, 1.3, 0, 0.45);
    },
    approve: function (t) {   // 隊伍通過：溫暖的銅管和弦（D 大調），慢慢亮起來
      tone({ t: t, fs: [D(-12), D(-8), D(-5), D(0)], uni: [-6, 6], env: [[0, 0], [0.07, 0.8], [0.3, 1], [0.9, 0.8], [1.35, 0]], g: 0.03, type: 'sawtooth',
        lp: [[0, 400], [0.3, 1900], [1.35, 700]], lq: 0, vib: [5, 7, 0.4], send: 0.35 });
      timp(t, D(-24), 0.1, 0.7, 0, 0.3);
    },
    reject: function (t) {   // 隊伍被否決：低沉不和諧的一擊（悶住的小二度＋三全音）
      tone({ t: t, fs: [D(-24), D(-23), D(-18)], uni: [-5, 5], env: [[0, 0], [0.01, 1], [0.15, 0.6], [0.7, 0]], g: 0.05, type: 'sawtooth', lp: [[0, 1400], [0.7, 250]], lq: 0, send: 0.35 });
      noise({ t: t, d: 0.2, g: 0.12, a: 0.002, lp: [[0, 800], [0.2, 120]], lq: 0, send: 0.3 });
      tone({ t: t, f: 80, f2: 45, d: 0.4, g: 0.12, a: 0.003 });
    },
    hammer: function (t) {   // 第五次提案的警告：兩下低沉的木槌敲擊
      knock(t, 0.2, -0.1, 0.35);
      knock(t + 0.32, 0.24, 0.1, 0.4);
    },
    choir: function (t) {   // 任務成功（約 2 秒）：空靈的合唱「啊——」（鋸齒波經過母音共振峰）＋高處一點鐘光
      voices(t, [D(0), D(4), D(7), D(12)], 0.06, [[0, 0], [0.4, 1], [1.4, 0.85], [2.0, 0]], AH, 0, 0.5);
      tone({ t: t + 0.25, fs: [D(24), D(31)], d: 1.3, g: 0.012, a: 0.004, send: 0.6 });
    },
    'low-bell': function (t) {   // 任務失敗：低沉的喪鐘，敲兩下
      cbell(t, D(-12), 0.08, 3.0, -0.1, 0.4);
      cbell(t + 1.5, D(-12), 0.055, 2.4, 0.1, 0.4);
    },
    fog: function (t) {   // 霧氣湧起（約 1.5 秒）：低沉的隆隆噪音慢慢漲起又散去
      var env = [[0, 0], [0.7, 1], [1.0, 0.8], [1.5, 0]];
      noise({ t: t, env: env, g: 0.3, rate: 0.5, lp: [[0, 200], [0.7, 450], [1.5, 160]], lq: 0, send: 0.3 });
      noise({ t: t, env: env, g: 0.05, bp: [[0, 400], [0.7, 900], [1.5, 500]], q: 0.8, pan: [[0, -0.5], [1.5, 0.5]], send: 0.3 });
      tone({ t: t, f: 46, env: env, g: 0.08, am: [5.5, 0.5] });
    },
    pendulum: function (t) {   // 最終審判（約 3 秒）：緩慢的「滴——答——」在石廳裡共鳴，底下的低音慢慢逼近
      var T = [0, 0.72, 1.44, 2.16], ev = [], ev2 = [], ev3 = [], i, hi;
      for (i = 0; i < T.length; i++) {
        hi = i % 2 === 0;
        ev.push([T[i], hi ? 1250 : 940, 1, 0.4]);
        ev2.push([T[i], (hi ? 1250 : 940) * 2.71, 1, 0.09]);
        ev3.push([T[i], hi ? 196 : 147, 1, 0.45]);
      }
      noise({ t: t, env: spikes(T, 0.02), g: 0.08, bp: 1800, q: 1.5 });   // 擒縱器的「喀」
      seq(t, ev, 2, { g: 0.04, span: 0.5, send: 0.45 });                    // 鐘殼的共鳴（滴、答左右各一）
      seq(t, ev2, 2, { g: 0.012, span: 0.5 });
      seq(t, ev3, 2, { g: 0.05, send: 0.3 });                                // 木箱低頻
      organ(t, [D(-24), D(-17)], 0.03, [[0, 0], [2.6, 1], [2.95, 0.8], [3.2, 0]], 600, 0, 0.3);
    },

    // ── 結算（約 3.5 秒）──
    dawn: function (t) {   // 晨曦勝利：管弦般的大調漸強，1 秒時定音鼓一擊、鐘聲依序響起
      tone({ t: t, fs: [D(-24), D(-5), D(0), D(4)], uni: [-7, 7], env: [[0, 0], [1.1, 1], [2.6, 0.8], [3.5, 0]], g: 0.025, type: 'sawtooth',
        lp: [[0, 300], [1.1, 2600], [3.5, 900]], lq: 0, vib: [5, 8, 1], send: 0.45 });   // D2 A3 D4 F♯4
      tone({ t: t, fs: [D(-24), D(-24) * 1.5], env: [[0, 0], [0.95, 1], [1.0, 0]], g: 0.06, amf: 1, am: [18, 0.9, 'flap'], lp: 700, lq: 0, send: 0.3 });
      timp(t + 1.0, D(-24), 0.2, 1.4, 0, 0.4);
      seq(t + 1.0, [[0, D(12), 1, 2.0], [0.18, D(16), 1, 2.0], [0.36, D(19), 1, 2.0], [0.54, D(24), 1, 2.2]], 4, { g: 0.045, wave: 'bell', span: 0.5, send: 0.5 });
      noise({ t: t, env: [[0, 0], [1.0, 1], [2.4, 0.3], [3.4, 0]], g: 0.04, hp: 5000, send: 0.5 });   // 鈸的光暈
    },
    night: function (t) {   // 永夜勝利：低沉一擊＋小調管風琴＋哥德式合唱「喔——」（最上聲部 A→B♭→A 的嘆息）
      var env = [[0, 0], [0.5, 1], [2.7, 0.8], [3.4, 0]];
      timp(t, D(-24), 0.16, 1.6, 0, 0.45);
      organ(t + 0.05, [D(-24), D(-17), D(-12), D(-9), D(-5)], 0.035, [[0, 0], [0.25, 1], [2.7, 0.85], [3.5, 0]], [[0, 500], [0.6, 1800], [3.5, 700]], 0, 0.45);
      voices(t + 0.15, [D(3), D(12), [[0, D(7)], [1.1, D(7)], [1.3, D(8)], [2.1, D(8)], [2.3, D(7)]]], 0.05, env, OH, 0, 0.5);
    }
  };

  // ───────── 背景氛圍（無縫循環：全部是持續的振盪器＋極慢的 LFO，沒有循環接縫，也沒有每格 JS）─────────
  // 燭光石廳：管風琴般的低音空五度（D2、A2、D3）像風箱一樣慢慢起伏（約 17 秒），偶爾浮出一點小三度 F3（約 41 秒一輪），
  // 很淡的風聲（兩個不同週期的 LFO 疊出不規則的陣風，連播放速度一起飄，聽不出循環），
  // 每隔 20–50 秒，遠處傳來一聲鐘響（計時器排程，一次只建幾個振盪器，響完自己拆掉）
  function ambBuild(A, t, live, end) {
    var c = A.e.c, i, o, g, bt;
    var lp = an(A, c.createBiquadFilter()), bel = ag(A, 0.8);
    lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = -3;
    lp.connect(bel); bel.connect(A.mix);
    var bw = aosc(A, 1 / 17), f3 = aosc(A, 1 / 41, 'cos'), g1 = aosc(A, 1 / 9.3), g2 = aosc(A, 1 / 13.7);
    amodp(A, bw, 0.2, bel.gain);                         // 風箱：0.6..1.0
    var V = [[73.42, 0.012, 0], [110.0, 0.009, 0], [146.83, 0.0065, 4]];   // D2 A2 D3（D3 高 4 音分 → 跟 D2 的泛音慢慢拍動）
    for (i = 0; i < V.length; i++) {
      o = aosc(A, V[i][0], 'organ'); g = ag(A, V[i][1]);
      if (V[i][2]) o.detune.value = V[i][2];
      o.connect(g); g.connect(lp);
    }
    o = aosc(A, 174.61, 'organ'); g = ag(A, 0.0022);    // F3：0.5−0.5·cos → 從 0 慢慢浮出又沉下去
    amodp(A, f3, -0.0022, g.gain);
    o.connect(g); g.connect(lp);
    // 風：噪音 → 帶通 → 音量；兩個 LFO 先加在一起，再同時推動音量、帶通中心與播放速度（越強越亮越快，像真的陣風）
    var ns = an(A, c.createBufferSource()), bp = an(A, c.createBiquadFilter()), wg = ag(A, 0.006), gs = ag(A, 1);
    ns.buffer = A.e.nb; ns.loop = true; ns.playbackRate.value = 0.6; A.srcs.push(ns);
    bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 1.1;
    ns.connect(bp); bp.connect(wg);
    apan(A, wg, -0.25).connect(A.mix);
    g1.connect(gs); g2.connect(gs);
    amodp(A, gs, 0.0022, wg.gain); amodp(A, gs, 130, bp.frequency); amodp(A, gs, 0.07, ns.playbackRate);
    // 遠處的鐘：低通（距離）＋一條回聲（石牆）
    A.bell = ag(A, 1);
    var bl = an(A, c.createBiquadFilter()), dl = an(A, c.createDelay(1)), df = an(A, c.createBiquadFilter()), fb = ag(A, 0.38), wet = ag(A, 0.5);
    bl.type = 'lowpass'; bl.frequency.value = 1700; bl.Q.value = -3;
    df.type = 'lowpass'; df.frequency.value = 1500; df.Q.value = -3;
    dl.delayTime.value = 0.29;
    A.bell.connect(bl); bl.connect(A.mix); bl.connect(dl); dl.connect(df); df.connect(fb); fb.connect(dl); df.connect(wet); wet.connect(A.mix);
    if (!live) for (bt = 4; bt < (end || 0) - t - 1; bt += 30) farBell(A, t + bt);   // 離線算圖：第 4、34… 秒各一聲
  }
  // 遠處的一聲鐘：教堂鐘的幾個泛音，各自衰減；響完自己拆掉（不算在背景氛圍的常駐節點裡）
  function farBell(A, t) {
    var c = A.e.c, f = Math.random() < 0.6 ? 220 : 174.61, i;   // A3 或 F3：避開背景低音 D、A 的泛音，才聽得出來
    var P = [[0.5, 0.5, 6], [1, 0.6, 4.5], [1.19, 0.35, 3.5], [1.5, 0.15, 2.5], [2, 0.3, 3], [2.67, 0.1, 1.6]];
    for (i = 0; i < P.length; i++) (function (p) {
      var o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.017 * p[1], t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      o.connect(g); g.connect(A.bell);
      o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (err) {} };
      o.start(t); o.stop(t + p[2] + 0.05);
    })(P[i]);
  }
  // 排下一聲遠處的鐘：開場 8–15 秒後第一聲，之後每 22–50 秒；context 不在跑（暫停、被系統中斷）時略過這一次
  function bellTick(A) {
    clearTimeout(A.timer);
    A.timer = setTimeout(function () {
      if (A.gone || A.dying || AMB !== A) return;
      safe(function () { var c = A.e.c; if (c.state === 'running') farBell(A, c.currentTime + 0.05); });
      bellTick(A);
    }, A.rang ? rnd(22000, 50000) : rnd(8000, 15000));
    A.rang = true;
  }
  var AMB_TICK = bellTick;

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

  window.ENSfx = {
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
