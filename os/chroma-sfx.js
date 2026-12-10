/* 餘溫卡牌俱樂部 · C01 虹色失序 CHROMATIC CHAOS —— 音效（os/chroma-sfx.js）
 * 一般 <script>：window.ChromaSfx。全部用 WebAudio 即時合成（振盪器、噪音、濾波、包絡），不下載任何音檔；
 * 瀏覽器沒有 WebAudio 時所有呼叫都安靜地什麼都不做。
 *
 *   unlock()                      第一次 pointerdown 時呼叫：建立／喚醒 AudioContext（可重複呼叫）
 *   setVolume(v) / volume()       主音量 0..1
 *   setEnabled(b) / enabled()     開關
 *   play(name)                    遊戲音效：tap shuffle deal draw play resonance rev seal mirror swap double rift echo
 *                                 pass turn tick win lose caught error catch
 *   call(pack, phase)             虹色宣言的單一段落：pack 's01'..'s08'；phase press gather refract motif tail end
 *   callFail(pack)                宣言失效（低沉的水晶碎裂）
 *   sequence(pack, mode)          整段宣言音效：'full'（六段）｜'short'（0.8 秒）｜'static'（只有 press）
 *   hush()                        淡出正在排程中的宣言音效（ChromaCall.cancel 會用到）
 */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, bus = null, out = null, verb = null, nbuf = null, crush = null;
  var vol = 0.8, on = true, DEST = null, DESTV = null, seqBus = null, seqVerb = null;

  // ───────── 音訊圖：bus → 壓縮 → 主音量；共用一個輕量回授延遲「殘響」 ─────────
  function ensure() {
    if (ctx) return ctx;
    if (!AC) return null;
    try {
      ctx = new AC();
      out = ctx.createGain(); out.gain.value = vol;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
      bus = ctx.createGain(); bus.gain.value = 0.9;
      bus.connect(comp); comp.connect(out); out.connect(ctx.destination);
      verb = makeVerb();
      var n = Math.floor(ctx.sampleRate * 1.5), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      nbuf = b;
      crush = new Float32Array(256);   // 位元壓縮（階梯曲線）
      for (var k = 0; k < 256; k++) crush[k] = Math.round((k / 127.5 - 1) * 5) / 5;
    } catch (e) { ctx = null; }
    return ctx;
  }

  // 六條互質延遲＋低通回授，左右分開 → 柔和的水晶空間感（不用卷積）
  function makeVerb() {
    var inp = ctx.createGain(), hp = ctx.createBiquadFilter(), wet = ctx.createGain(), mg = ctx.createChannelMerger(2);
    hp.type = 'highpass'; hp.frequency.value = 320; wet.gain.value = 0.3;
    inp.connect(hp);
    var T = [0.0437, 0.0571, 0.0683, 0.0797, 0.0331, 0.0919];
    for (var i = 0; i < T.length; i++) {
      var d = ctx.createDelay(0.25), lp = ctx.createBiquadFilter(), fb = ctx.createGain();
      d.delayTime.value = T[i]; lp.type = 'lowpass'; lp.frequency.value = 4600 - i * 380; fb.gain.value = 0.74 - i * 0.015;
      hp.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(mg, 0, i % 2);
    }
    mg.connect(wet); wet.connect(bus);
    return inp;
  }

  function hz(root, s) { return root * Math.pow(2, s / 12); }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ───────── 基本聲源：src → 濾波 → 包絡 → (壓縮) → 聲像 → 輸出＋殘響 ─────────
  // o: t 起點, d 長度, g 峰值, a 起音, hold 保持, rev 反向包絡, lp/hp/bp(+2 掃頻, q, ft), crush, pan, send
  function chain(src, o, extra) {
    var c = ctx, t = o.t, d = o.d, ns = [src].concat(extra || []), last = src, n;
    if (o.crush && crush) { n = c.createWaveShaper(); n.curve = crush; last.connect(n); last = n; ns.push(n); }   // 先壓縮再濾波
    function filt(type, f, f2, q) {
      n = c.createBiquadFilter(); n.type = type; n.Q.value = q || 0.8;
      n.frequency.setValueAtTime(f, t);
      if (f2) n.frequency.exponentialRampToValueAtTime(f2, t + (o.ft || d));
      last.connect(n); last = n; ns.push(n);
    }
    if (o.hp) filt('highpass', o.hp, o.hp2, o.q);
    if (o.bp) filt('bandpass', o.bp, o.bp2, o.q);
    if (o.lp) filt('lowpass', o.lp, o.lp2, o.lq || o.q);
    var g = c.createGain(), pk = Math.max(0.0002, o.g || 0.1), a = o.a || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    if (o.rev) { g.gain.exponentialRampToValueAtTime(pk, t + d - 0.012); g.gain.linearRampToValueAtTime(0.0001, t + d); }
    else {
      g.gain.linearRampToValueAtTime(pk, t + a);
      if (o.hold) g.gain.setValueAtTime(pk, t + a + o.hold);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    }
    last.connect(g); last = g; ns.push(g);
    if (o.pan && c.createStereoPanner) { n = c.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, o.pan)); last.connect(n); last = n; ns.push(n); }
    last.connect(DEST || bus);
    if (o.send) { n = c.createGain(); n.gain.value = o.send; last.connect(n); n.connect(DESTV || verb); ns.push(n); }
    src.onended = function () { for (var i = 0; i < ns.length; i++) { try { ns[i].disconnect(); } catch (e) {} } };
    return t + d + 0.03;
  }

  // 振盪器：f, f2/gt 滑音, type, det, fm/fmi/fmd 調頻, vib [速率, 音分]
  function tone(o) {
    var ny = ctx.sampleRate * 0.45;
    if (!(o.f > 0) || o.f >= ny) return;   // 超過可聽上限的泛音直接略過
    if (o.f2) o.f2 = Math.min(o.f2, ny);
    var c = ctx, s = c.createOscillator(), t = o.t, ex = [], end;
    s.type = o.type || 'sine';
    s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gt || o.d));
    if (o.det) s.detune.value = o.det;
    if (o.fm) {
      var m = c.createOscillator(), mg = c.createGain();
      m.frequency.value = o.f * o.fm; mg.gain.setValueAtTime(o.f * (o.fmi || 2), t);
      mg.gain.exponentialRampToValueAtTime(o.f * (o.fmi || 2) * 0.04 + 0.01, t + (o.fmd || o.d));
      m.connect(mg); mg.connect(s.frequency); ex.push(m, mg);
    }
    if (o.vib) {
      var l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(s.detune); ex.push(l, lg);
    }
    end = chain(s, o, ex);
    s.start(t); s.stop(end);
    for (var i = 0; i < ex.length; i++) if (ex[i].start) { ex[i].start(t); ex[i].stop(end); }
  }

  // 噪音：配合 hp/bp/lp 與掃頻
  function noise(o) {
    var s = ctx.createBufferSource();
    s.buffer = nbuf; s.loop = true; s.playbackRate.value = o.rate || 1;
    var end = chain(s, o);
    s.start(o.t, Math.random() * 0.9); s.stop(end);
  }

  // 水晶鐘：非整數泛音（自由振動棒 1 : 2.32 : 4.25）
  function bell(t, f, g, d, pan, send) {
    tone({ t: t, f: f, d: d, g: g, a: 0.003, pan: pan, send: send == null ? 0.45 : send });
    tone({ t: t, f: f * 2.32, d: d * 0.55, g: g * 0.42, a: 0.002, pan: pan, send: send == null ? 0.45 : send });
    tone({ t: t, f: f * 4.25, d: d * 0.3, g: g * 0.18, a: 0.001, pan: pan });
  }
  function click(t, g, f) { noise({ t: t, d: 0.022, g: g, a: 0.001, hp: f || 3800 }); }

  // ───────── 遊戲音效 ─────────
  var FX = {
    tap: function (t) { tone({ t: t, f: 1320, f2: 1080, d: 0.07, g: 0.11, a: 0.002 }); click(t, 0.1, 5200); },
    shuffle: function (t) {
      for (var i = 0; i < 13; i++) {
        var k = i / 12, tt = t + i * 0.021 + rnd(-0.004, 0.004);
        noise({ t: tt, d: 0.018, g: 0.05 + 0.12 * Math.sin(k * Math.PI), a: 0.001, bp: rnd(2600, 4600), q: 1.4, pan: rnd(-0.4, 0.4) });
      }
      noise({ t: t + 0.3, d: 0.2, g: 0.13, a: 0.06, bp: 900, bp2: 2600, q: 0.9 });
      tone({ t: t + 0.44, f: 190, f2: 95, d: 0.09, g: 0.16, a: 0.002 });
      click(t + 0.44, 0.06, 2400);
    },
    deal: function (t) { noise({ t: t, d: 0.1, g: 0.12, a: 0.01, bp: 2600, bp2: 1200, q: 1.1 }); click(t + 0.07, 0.05, 3000); },
    draw: function (t) { noise({ t: t, d: 0.17, g: 0.1, a: 0.03, bp: 1900, bp2: 850, q: 0.9 }); },
    play: function (t) {
      click(t, 0.22, 3200);
      tone({ t: t, f: 230, f2: 120, d: 0.07, g: 0.15, a: 0.001 });
      bell(t + 0.01, 1760, 0.035, 0.45, 0, 0.5);
    },
    resonance: function (t) {
      var ch = [587.33, 739.99, 880];   // D F# A
      for (var i = 0; i < 3; i++) {
        var tt = t + i * 0.075;
        bell(tt, ch[i], 0.05, 0.7, (i - 1) * 0.35);
        tone({ t: tt, f: ch[i] / 2, d: 0.75, g: 0.035, a: 0.04, type: 'triangle', lp: 1800 });
        tone({ t: tt + 0.02, f: ch[i] * 2, d: 0.6, g: 0.014, a: 0.06, det: 6, send: 0.8, pan: (1 - i) * 0.5 });
      }
    },
    rev: function (t) {
      for (var i = 0; i < 6; i++) {   // 倒放的滴答（反向包絡），越走越快
        var tt = t + 0.5 * (1 - Math.pow(1 - i / 6, 1.4));
        noise({ t: tt, d: 0.05, g: 0.12, rev: 1, bp: i % 2 ? 1500 : 950, q: 3 });
      }
      tone({ t: t, f: 2100, f2: 520, d: 0.55, g: 0.04, rev: 1, send: 0.5 });
    },
    seal: function (t) {
      tone({ t: t, f: 110, d: 0.62, g: 0.13, a: 0.08, send: 0.3 });
      tone({ t: t, f: 220.6, d: 0.6, g: 0.06, a: 0.1 });
      tone({ t: t, f: 331, d: 0.5, g: 0.03, a: 0.12, send: 0.5 });
      click(t + 0.34, 0.14, 2600); tone({ t: t + 0.34, f: 880, d: 0.18, g: 0.04 });
    },
    mirror: function (t) {
      noise({ t: t, d: 0.28, g: 0.16, a: 0.002, bp: 6200, q: 1.2, send: 0.5 });
      for (var i = 0; i < 6; i++) bell(t + rnd(0, 0.22), rnd(2400, 5600), 0.02, 0.35, rnd(-0.8, 0.8), 0.6);
    },
    swap: function (t) {
      noise({ t: t, d: 0.2, g: 0.11, a: 0.08, bp: 420, bp2: 2400, q: 1.2, pan: -0.5 });
      noise({ t: t + 0.19, d: 0.2, g: 0.11, a: 0.08, bp: 2400, bp2: 420, q: 1.2, pan: 0.5 });
    },
    double: function (t) { bell(t, 1567.98, 0.05, 0.3, -0.2); bell(t + 0.09, 2093, 0.05, 0.35, 0.2); },
    rift: function (t) {
      noise({ t: t, d: 0.06, g: 0.28, a: 0.001, hp: 1400 });
      tone({ t: t, f: 95, f2: 50, d: 0.18, g: 0.2, a: 0.002 });
      tone({ t: t + 0.05, f: 300, f2: 1900, d: 0.45, g: 0.035, a: 0.1, type: 'triangle', lp: 3200, send: 0.6 });
      noise({ t: t + 0.05, d: 0.45, g: 0.05, a: 0.15, bp: 600, bp2: 5200, q: 2, send: 0.5 });
    },
    echo: function (t) {
      var f = 1046.5;
      for (var i = 0; i < 4; i++) tone({ t: t, f: f * (i % 2 ? 1 : 2), det: (i - 1.5) * 7, d: 0.8, g: 0.03, a: 0.05, pan: (i - 1.5) * 0.6, send: 0.9 });
      bell(t, f * 1.5, 0.025, 0.6, 0, 0.8);
    },
    pass: function (t) { noise({ t: t, d: 0.3, g: 0.07, a: 0.12, lp: 300, lp2: 1300, ft: 0.15, q: 0.7 }); },
    turn: function (t) { bell(t, 1318.5, 0.03, 0.5, -0.15, 0.6); bell(t + 0.085, 1975.5, 0.022, 0.6, 0.15, 0.6); },
    tick: function (t) { click(t, 0.16, 4200); tone({ t: t, f: 2000, d: 0.035, g: 0.04 }); },
    win: function (t) {   // 原創短旋律：I–IV–V 琶音後落在大三和弦，上面灑水晶鈴
      var R = 587.33, seq = [[0, 0], [0.08, 4], [0.16, 7], [0.24, 12], [0.4, 5], [0.48, 9], [0.56, 16], [0.72, 7], [0.8, 11], [0.88, 14]];
      for (var i = 0; i < seq.length; i++) bell(t + seq[i][0], hz(R, seq[i][1]), 0.05, 0.5, (i % 3 - 1) * 0.3);
      var fin = [12, 16, 19, 24];
      for (var k = 0; k < fin.length; k++) {
        bell(t + 1.04 + k * 0.015, hz(R, fin[k]), 0.05, 1.15, (k - 1.5) * 0.3, 0.7);
        tone({ t: t + 1.04, f: hz(R, fin[k] - 12), d: 1.15, g: 0.025, a: 0.08, type: 'triangle', lp: 2400, send: 0.5 });
      }
      tone({ t: t + 1.04, f: R / 2, d: 1.1, g: 0.06, a: 0.05 });
      var pent = [24, 26, 28, 31, 33, 36];
      for (var j = 0; j < 9; j++) bell(t + 1.12 + j * 0.085 + rnd(0, 0.03), hz(R, pent[(j * 7) % 6]), 0.016, 0.4, rnd(-0.8, 0.8), 0.8);
    },
    lose: function (t) {
      tone({ t: t, f: 440, d: 0.4, g: 0.08, a: 0.02, type: 'triangle', lp: 1600, send: 0.3 });
      tone({ t: t + 0.24, f: 349.23, d: 0.55, g: 0.08, a: 0.02, type: 'triangle', lp: 1300, send: 0.3 });
    },
    caught: function (t) {
      noise({ t: t, d: 0.3, g: 0.13, a: 0.002, bp: 900, q: 0.9 });
      bell(t, 220, 0.08, 0.6, 0, 0.3);
      for (var i = 0; i < 4; i++) bell(t + 0.04 + i * 0.05, rnd(600, 1200), 0.02, 0.3, rnd(-0.6, 0.6));
    },
    error: function (t) { tone({ t: t, f: 180, f2: 118, d: 0.13, g: 0.14, a: 0.004, lp: 700 }); },
    catch: function (t) {
      tone({ t: t, f: 2637, d: 0.26, g: 0.06, a: 0.001, send: 0.4 });
      tone({ t: t, f: 1318.5, d: 0.035, g: 0.05, a: 0.001, type: 'square', bp: 1800, q: 1.5 });
    }
  };

  // ───────── 宣言音色包：每個造型各有音階與音色 ─────────
  var PACKS = {
    s01: { root: 523.25, mot: [0, 7, 11, 16], ch: [0, 4, 7, 11, 14], v: 'bell' },          // 原初虹光：水晶鐘、利地安亮色
    s02: { root: 440, mot: [0, 3, 7, 11], ch: [0, 3, 7, 11, 14], v: 'organ' },             // 薔薇夜宴：和聲小調、管風琴鐘
    s03: { root: 659.25, mot: [0, 4, 9, 14], ch: [0, 4, 7, 9, 14], v: 'celesta' },         // 星海迴響：鋼片琴、空氣感
    s04: { root: 587.33, mot: [0, 5, 7, 12], ch: [0, 5, 7, 12, 17], v: 'fm' },             // 千禧訊號：金屬 FM、數位嗶聲
    s05: { root: 783.99, mot: [0, 4, 9, 12], ch: [0, 4, 7, 9, 12], v: 'box' },             // 白兔幻境：音樂盒
    s06: { root: 261.63, mot: [0, 3, 7, 10], ch: [0, 3, 7, 10, 14], v: 'bubble' },         // 深海夢遊：低沉氣泡、水感濾波
    s07: { root: 587.33, mot: [0, 3, 7, 8], ch: [0, 2, 3, 7, 8], v: 'koto' },              // 櫻色物語：平調子五聲、撥弦
    s08: { root: 369.99, mot: [0, 6, 7, 13], ch: [0, 6, 7, 13, 18], v: 'glitch' }          // 失序代碼：三全音、方波故障
  };
  function pk(p) { return PACKS[p] || PACKS.s01; }

  // 單音（依音色包）
  function nv(P, t, f, g, d, pan) {
    switch (P.v) {
      case 'organ':
        tone({ t: t, f: f, d: d, g: g * 0.6, a: 0.03, hold: d * 0.2, vib: [5.2, 7], lp: 2800, pan: pan, send: 0.55 });
        tone({ t: t, f: f * 2, d: d, g: g * 0.32, a: 0.04, hold: d * 0.2, lp: 2800, pan: pan, send: 0.55 });
        tone({ t: t, f: f * 3, d: d * 0.8, g: g * 0.14, a: 0.05, lp: 2800, pan: pan });
        tone({ t: t, f: f * 2.76, d: 0.3, g: g * 0.22, a: 0.002, pan: pan }); break;
      case 'celesta':
        tone({ t: t, f: f, d: d, g: g * 0.8, a: 0.002, pan: pan, send: 0.6 });
        tone({ t: t, f: f * 4, d: d * 0.35, g: g * 0.22, a: 0.001, pan: pan });
        tone({ t: t, f: f * 2.003, d: d * 0.6, g: g * 0.18, a: 0.003, pan: pan, send: 0.6 }); break;
      case 'fm':
        tone({ t: t, f: f, d: d, g: g * 0.7, a: 0.002, fm: 3.5, fmi: 2.4, fmd: d * 0.5, pan: pan, send: 0.4 });
        tone({ t: t, f: f * 2, d: 0.035, g: g * 0.25, a: 0.001, type: 'square', bp: f * 2, q: 2, pan: -pan }); break;
      case 'box':
        tone({ t: t, f: f, d: d * 0.85, g: g * 0.8, a: 0.001, pan: pan, send: 0.5 });
        tone({ t: t, f: f * 3, d: d * 0.3, g: g * 0.25, a: 0.001, pan: pan });
        tone({ t: t, f: f * 5.4, d: 0.08, g: g * 0.1, a: 0.001, pan: pan }); break;
      case 'bubble':
        tone({ t: t, f: f * 0.72, f2: f, gt: 0.06, d: d, g: g * 0.9, a: 0.01, vib: [3.5, 9], lp: 700, lp2: 2600, ft: 0.18, pan: pan, send: 0.6 });
        tone({ t: t + 0.01, f: f * 2, d: d * 0.5, g: g * 0.18, a: 0.01, lp: 1500, pan: pan }); break;
      case 'koto':
        tone({ t: t, f: f * 1.025, f2: f, gt: 0.07, d: d, g: g * 0.55, a: 0.002, type: 'sawtooth', lp: 4200, lp2: 520, ft: 0.28, pan: pan, send: 0.4 });
        tone({ t: t, f: f, d: d * 0.8, g: g * 0.4, a: 0.002, type: 'triangle', pan: pan, send: 0.4 }); break;
      case 'glitch':
        tone({ t: t, f: f, d: d * 0.7, g: g * 0.28, a: 0.001, type: 'square', crush: 1, lp: 3600, pan: pan, send: 0.3 });
        tone({ t: t, f: f * 1.013, d: d * 0.5, g: g * 0.2, a: 0.001, type: 'square', crush: 1, lp: 2400, pan: -pan });
        if (Math.random() < 0.6) tone({ t: t + rnd(0.03, 0.09), f: f * (Math.random() < 0.5 ? 2 : 0.5), d: 0.04, g: g * 0.2, type: 'square', crush: 1, lp: 4000, pan: pan }); break;
      default: bell(t, f, g * 0.75, d, pan, 0.55);
    }
  }

  var PH = {
    press: function (P, t) {
      click(t, 0.18, 3600);
      tone({ t: t, f: 300, f2: 160, d: 0.07, g: 0.1, a: 0.001 });
      nv(P, t + 0.005, hz(P.root, 24), 0.08, 0.3, 0);
    },
    gather: function (P, t) {
      noise({ t: t, d: 0.42, g: 0.06, a: 0.32, bp: 700, bp2: 5200, ft: 0.38, q: 1.6, send: 0.5 });
      tone({ t: t, f: P.root / 2, d: 0.45, g: 0.05, a: 0.3, lp: 900 });
      for (var i = 0; i < 6; i++) {
        var s = P.ch[i % P.ch.length] + 12 * Math.floor(i / P.ch.length) + 12;
        nv(P, t + i * 0.05, hz(P.root, s), 0.018 + i * 0.009, 0.32, (i % 2 ? 1 : -1) * 0.4);
      }
      if (P.v === 'bubble') for (var b = 0; b < 5; b++) tone({ t: t + rnd(0, 0.3), f: rnd(300, 700), f2: rnd(900, 1500), gt: 0.05, d: 0.08, g: 0.03, lp: 1800 });
      if (P.v === 'fm') for (var c = 0; c < 4; c++) tone({ t: t + c * 0.07, f: hz(P.root, 24 + c * 5), d: 0.03, g: 0.025, type: 'square', bp: 2400, q: 2 });
    },
    refract: function (P, t) {
      for (var i = 0; i < 5; i++) nv(P, t + rnd(0, 0.12), hz(P.root, P.ch[i] + 24) * Math.pow(2, rnd(-8, 8) / 1200), 0.045, 0.7, -0.8 + i * 0.4);
      for (var k = 0; k < 3; k++) tone({ t: t, f: hz(P.root, 36), det: (k - 1) * 8, d: 0.62, g: 0.016, a: 0.02, pan: (k - 1) * 0.9, send: 0.9 });
      noise({ t: t, d: 0.16, g: 0.05, a: 0.004, hp: 7000, send: 0.6 });
      tone({ t: t, f: 3000, f2: 1400, d: 0.3, g: 0.014, a: 0.01, send: 0.7 });
      if (P.v === 'glitch') for (var g = 0; g < 5; g++) tone({ t: t + g * 0.045, f: rnd(200, 1600), d: 0.03, g: 0.04, type: 'square', crush: 1, lp: 4000, pan: rnd(-1, 1) });
    },
    motif: function (P, t, k) {
      k = k || 1;
      for (var i = 0; i < 4; i++) nv(P, t + i * 0.14 * k, hz(P.root, P.mot[i]), i === 3 ? 0.17 : 0.13, i === 3 ? 1.1 * Math.max(0.6, k) : 0.5, (i - 1.5) * 0.25);
      for (var j = 0; j < 3; j++) tone({ t: t + 0.42 * k, f: hz(P.root, P.ch[j] - 12), d: 1.1 * k, g: 0.03, a: 0.08 * k, hold: 0.2 * k, type: P.v === 'glitch' ? 'square' : 'triangle', crush: P.v === 'glitch', lp: 2200, send: 0.5, pan: (j - 1) * 0.5 });
    },
    tail: function (P, t) {
      for (var i = 0; i < 4; i++) tone({ t: t + i * 0.04, f: hz(P.root, P.ch[i] + 24), d: 1.4, g: 0.016, a: 0.25, vib: [0.8 + i * 0.3, 5], pan: (i - 1.5) * 0.55, send: 0.95 });
      noise({ t: t, d: 1.2, g: 0.012, a: 0.3, bp: 6400, q: 6, send: 0.8 });
      if (P.v === 'organ') tone({ t: t, f: P.root / 2, d: 1.3, g: 0.05, a: 0.2, type: 'triangle', lp: 900, vib: [5, 6], send: 0.5 });
      if (P.v === 'celesta') noise({ t: t, d: 1.1, g: 0.02, a: 0.4, lp: 1200, q: 0.5, send: 0.6 });
      if (P.v === 'box') for (var b = 0; b < 4; b++) nv(P, t + 0.15 + b * 0.16, hz(P.root, P.ch[(b * 3) % 5] + 12), 0.03, 0.4, rnd(-0.6, 0.6));
      if (P.v === 'koto') for (var c = 0; c < 5; c++) nv(P, t + c * 0.035, hz(P.root, P.ch[4 - c]), 0.03, 0.6, 0.5 - c * 0.25);
    },
    end: function (P, t) {
      nv(P, t, P.root, 0.07, 1.0, -0.1);
      nv(P, t + 0.06, hz(P.root, 7), 0.045, 0.9, 0.1);
      tone({ t: t + 0.1, f: hz(P.root, 36), d: 0.5, g: 0.01, a: 0.01, send: 0.9 });
    }
  };

  function ready() { return on && ensure() && bus; }
  function now() {
    if (ctx.state !== 'running') { try { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); } catch (e) {} }
    return ctx.currentTime + 0.012;
  }
  function safe(fn) { try { fn(); } catch (e) { /* 音效失敗不影響遊戲 */ } }

  function fail(P, t) {
    noise({ t: t, d: 0.14, g: 0.28, a: 0.002, bp: 2400, q: 0.8 });
    noise({ t: t, d: 0.55, g: 0.12, a: 0.01, lp: 420, q: 0.6 });
    tone({ t: t, f: 92, f2: 44, d: 0.3, g: 0.22, a: 0.002 });
    var f = P.root / 4;
    tone({ t: t, f: f, f2: f * 0.94, d: 0.9, g: 0.12, a: 0.004, send: 0.4 });
    tone({ t: t, f: f * 2.32, f2: f * 2.18, d: 0.55, g: 0.06, a: 0.003, send: 0.4 });
    tone({ t: t, f: f * 4.25, d: 0.3, g: 0.03, a: 0.002 });
    for (var i = 0; i < 5; i++) nv(P, t + 0.08 + i * 0.07, hz(P.root, P.ch[4 - i] - 12), 0.035, 0.4, (i - 2) * 0.35);
  }

  var API = window.ChromaSfx = {
    unlock: function () {
      safe(function () {
        if (!ensure()) return;
        if (ctx.state !== 'running') { var r = ctx.resume(); if (r && r.catch) r.catch(function () {}); }
        var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
      });
    },
    setVolume: function (v) {
      v = +v; vol = isFinite(v) ? Math.max(0, Math.min(1, v)) : vol;
      if (out) safe(function () { out.gain.setTargetAtTime(vol, ctx.currentTime, 0.02); });
    },
    volume: function () { return vol; },
    setEnabled: function (b) { on = !!b; if (!on) API.hush(); },
    enabled: function () { return on; },
    play: function (name) {
      if (!FX[name] || !ready()) return;
      safe(function () { FX[name](now()); });
    },
    call: function (pack, phase) {
      if (!PH[phase] || !ready()) return;
      safe(function () { PH[phase](pk(pack), now()); });
    },
    callFail: function (pack) {
      if (!ready()) return;
      safe(function () { fail(pk(pack), now()); });
    },
    sequence: function (pack, mode) {
      if (!ready()) return;
      safe(function () {
        API.hush();
        var P = pk(pack), t = now();
        seqBus = ctx.createGain(); seqBus.connect(bus); DEST = seqBus;
        seqVerb = ctx.createGain(); seqVerb.connect(verb); DESTV = seqVerb;
        try {
          PH.press(P, t);
          if (mode === 'short') { PH.motif(P, t + 0.1, 0.55); PH.refract(P, t + 0.1); }
          else if (mode !== 'static') {
            PH.gather(P, t + 0.3); PH.refract(P, t + 0.65); PH.motif(P, t + 1.1, 1);
            PH.tail(P, t + 1.8); PH.end(P, t + 2.6);
          }
        } finally { DEST = DESTV = null; }
      });
    },
    hush: function () {
      if (!seqBus || !ctx) return;
      var b = [seqBus, seqVerb]; seqBus = seqVerb = null;
      safe(function () {
        for (var i = 0; i < 2; i++) b[i].gain.setTargetAtTime(0, ctx.currentTime, 0.03);
        setTimeout(function () { for (var i = 0; i < 2; i++) { try { b[i].disconnect(); } catch (e) {} } }, 250);
      });
    },
    PACKS: Object.keys(PACKS)
  };
})();
