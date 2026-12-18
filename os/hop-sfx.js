/* 兔兔跳跳 HOP —— 音效與背景音樂（os/hop-sfx.js）
 *
 * 全部用 WebAudio 即時合成，沒有任何音檔：蓄力的嗡嗡聲、起跳、每種材質不同的落地聲（蛋糕、星星、霓虹、木頭石頭、書本魔法、水晶水泡）、
 * Perfect 鈴聲（連擊越高音越高）、彈簧、寶箱、音樂盒旋律、傳送門、掉下去的滑音……
 * 背景音樂是照主題即時編出來的（和弦進行＋旋律用種子產生），每個主題一種曲風；全部原創。
 *   HopSfx.unlock()（要在使用者手勢裡呼叫）、play(name, opts)、charge(k)／chargeStop()、music(id)／musicStop()、setVol(sfx, music)、musicBox(theme)
 */
(function (G) {
  'use strict';
  var AC = G.AudioContext || G.webkitAudioContext;
  var ctx = null, master = null, sfxBus = null, musBus = null, comp = null;
  var vol = { sfx: 0.8, music: 0.45 }, on = { sfx: true, music: true };
  var noiseBuf = null;

  function init() {
    if (ctx || !AC) return !!ctx;
    try {
      ctx = new AC();
      comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = on.sfx ? vol.sfx : 0; sfxBus.connect(master);
      musBus = ctx.createGain(); musBus.gain.value = on.music ? vol.music : 0; musBus.connect(master);
      var len = ctx.sampleRate; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate); var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return !!ctx;
  }
  function unlock() { if (!init()) return; if (ctx.state === 'suspended') ctx.resume().catch(function () {}); }
  function now() { return ctx ? ctx.currentTime : 0; }
  function setVol(s, m) { if (s != null) vol.sfx = s; if (m != null) vol.music = m; apply(); }
  function setOn(s, m) { if (s != null) on.sfx = !!s; if (m != null) on.music = !!m; apply(); if (!on.music) musicStop(); }
  function apply() { if (!ctx) return; sfxBus.gain.setTargetAtTime(on.sfx ? vol.sfx : 0, now(), 0.05); musBus.gain.setTargetAtTime(on.music ? vol.music : 0, now(), 0.2); }

  // ───────── 基本音色 ─────────
  function env(g, t, a, d, peak, sus) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + d); }
  function tone(o) {   // { f, f2, type, t, a, d, g, bus, q（濾波）, lp, vib }
    if (!ctx) return;
    var t = o.t != null ? o.t : now(), osc = ctx.createOscillator(), g = ctx.createGain(), out = g;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + (o.glide || (o.a || 0.005) + (o.d || 0.2)));
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) { var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + (o.a || 0.005) + (o.d || 0.2) + 0.05); }
    if (o.lp) { var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || 0.7; osc.connect(f); f.connect(g); } else osc.connect(g);
    env(g, t, o.a || 0.005, o.d || 0.2, (o.g || 0.2));
    out.connect(o.bus || sfxBus); osc.start(t); osc.stop(t + (o.a || 0.005) + (o.d || 0.2) + 0.05);
  }
  function noise(o) {   // { t, d, g, type, f, f2, q }
    if (!ctx) return;
    var t = o.t != null ? o.t : now(), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1200, t); f.Q.value = o.q || 1;
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.d || 0.2));
    s.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    env(g, t, o.a || 0.004, o.d || 0.2, o.g || 0.15);
    s.start(t, Math.random() * 0.5); s.stop(t + (o.a || 0.004) + (o.d || 0.2) + 0.05);
  }
  function bell(f, t, d, g, bus) {   // FM 鈴聲
    if (!ctx) return;
    t = t != null ? t : now();
    var c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), out = ctx.createGain();
    c.frequency.value = f; m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + d);
    m.connect(mg); mg.connect(c.frequency); c.connect(out); out.connect(bus || sfxBus);
    env(out, t, 0.003, d, g || 0.12);
    c.start(t); m.start(t); c.stop(t + d + 0.05); m.stop(t + d + 0.05);
  }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  // ───────── 音效 ─────────
  var LAND = {
    sweet: function (t, k) { tone({ f: 150, f2: 90, t: t, d: 0.16, g: 0.32 * k }); tone({ f: 640, f2: 320, t: t, d: 0.06, g: 0.12 * k }); noise({ t: t, type: 'lowpass', f: 700, d: 0.08, g: 0.12 * k }); },
    star: function (t, k) { bell(1320, t, 0.4, 0.07 * k); bell(1980, t + 0.03, 0.35, 0.05 * k); tone({ f: 200, f2: 120, t: t, d: 0.1, g: 0.18 * k }); },
    neon: function (t, k) { tone({ f: 220, t: t, type: 'square', lp: 1600, d: 0.09, g: 0.09 * k }); tone({ f: 880, f2: 440, t: t, type: 'sawtooth', lp: 3000, d: 0.04, g: 0.05 * k }); tone({ f: 120, f2: 70, t: t, d: 0.12, g: 0.25 * k }); },
    sakura: function (t, k) { tone({ f: 380, f2: 300, t: t, type: 'triangle', d: 0.09, g: 0.22 * k }); noise({ t: t, type: 'highpass', f: 2200, d: 0.025, g: 0.12 * k }); tone({ f: 140, f2: 100, t: t, d: 0.1, g: 0.2 * k }); },
    cat: function (t, k) { noise({ t: t, type: 'lowpass', f: 900, d: 0.07, g: 0.2 * k }); bell(880, t + 0.01, 0.3, 0.05 * k); tone({ f: 130, f2: 90, t: t, d: 0.12, g: 0.2 * k }); },
    sea: function (t, k) { tone({ f: 300, f2: 900, t: t, d: 0.08, glide: 0.08, g: 0.16 * k }); tone({ f: 420, f2: 1100, t: t + 0.07, d: 0.06, glide: 0.06, g: 0.1 * k }); tone({ f: 140, f2: 100, t: t, d: 0.1, g: 0.18 * k }); }
  };
  var PENTA = [0, 2, 4, 7, 9];
  function pentaHz(base, step) { var o = Math.floor(step / 5), i = ((step % 5) + 5) % 5; return hz(base + o * 12 + PENTA[i]); }
  var FX = {
    click: function () { tone({ f: 900, f2: 600, d: 0.05, g: 0.1 }); },
    tap: function () { tone({ f: 600, f2: 900, d: 0.04, g: 0.07, type: 'triangle' }); },
    jump: function (o) { var t = now(), p = (o && o.p) || 0.5; noise({ t: t, f: 700, f2: 2600, d: 0.18, g: 0.08, q: 0.8 }); tone({ f: 380 + p * 200, f2: 700 + p * 300, t: t, d: 0.12, g: 0.12, type: 'triangle' }); },
    land: function (o) { var th = (o && o.theme) || 'sweet', k = o && o.soft ? 0.6 : 1; (LAND[th] || LAND.sweet)(now(), k); },
    perfect: function (o) { var c = Math.min(10, (o && o.combo) || 1), t = now(), base = 76; for (var i = 0; i < 3; i++) bell(pentaHz(base, c + i * 2), t + i * 0.06, 0.5, 0.1); tone({ f: pentaHz(base + 12, c + 4), t: t + 0.18, d: 0.5, g: 0.05, type: 'sine' }); },
    stay: function () { tone({ f: 500, f2: 420, d: 0.08, g: 0.08, type: 'triangle' }); },
    edge: function () { var t = now(); for (var i = 0; i < 4; i++) tone({ f: i % 2 ? 520 : 440, t: t + i * 0.07, d: 0.06, g: 0.07, type: 'triangle' }); },
    fall: function () { var t = now(); tone({ f: 900, f2: 180, t: t, d: 0.62, glide: 0.62, g: 0.1, type: 'sine', vib: [7, 12] }); },
    thud: function () { var t = now(); tone({ f: 110, f2: 50, t: t, d: 0.22, g: 0.3 }); noise({ t: t, type: 'lowpass', f: 400, d: 0.12, g: 0.18 }); },
    spring: function () { tone({ f: 180, f2: 620, d: 0.34, glide: 0.18, g: 0.16, vib: [18, 40] }); },
    chest: function () { var t = now(); [1047, 1319, 1568, 2093].forEach(function (f, i) { bell(f, t + i * 0.07, 0.4, 0.08); }); },
    portal: function () { var t = now(); noise({ t: t, f: 300, f2: 4000, d: 0.7, g: 0.08, q: 2 }); for (var i = 0; i < 6; i++) bell(pentaHz(72, i * 2), t + 0.1 + i * 0.06, 0.4, 0.05); },
    rainbow: function () { var t = now(); for (var i = 0; i < 7; i++) bell(pentaHz(74, i), t + i * 0.035, 0.35, 0.05); },
    bonus: function () { var t = now(); bell(1568, t, 0.3, 0.08); bell(2093, t + 0.08, 0.4, 0.08); },
    beep: function () { tone({ f: 880, d: 0.09, g: 0.12, type: 'sine' }); },
    go: function () { tone({ f: 1320, d: 0.25, g: 0.14, type: 'sine' }); },
    win: function () { var t = now(); [72, 76, 79, 84].forEach(function (m, i) { bell(hz(m), t + i * 0.1, 0.6, 0.09); }); [60, 64, 67].forEach(function (m) { tone({ f: hz(m), t: t + 0.4, a: 0.05, d: 0.9, g: 0.06, type: 'triangle' }); }); },
    lose: function () { var t = now(); [72, 69, 65, 60].forEach(function (m, i) { tone({ f: hz(m), t: t + i * 0.12, d: 0.25, g: 0.08, type: 'triangle' }); }); },
    coin: function () { bell(1760, null, 0.25, 0.06); },
    unlock: function () { var t = now(); [67, 71, 74, 79, 83].forEach(function (m, i) { bell(hz(m), t + i * 0.06, 0.5, 0.07); }); },
    respawn: function () { tone({ f: 300, f2: 900, d: 0.25, glide: 0.25, g: 0.1, type: 'triangle' }); },
    pop: function () { tone({ f: 500, f2: 1200, d: 0.07, glide: 0.07, g: 0.1 }); }
  };
  function play(name, o) { if (!ctx || !on.sfx) return; var f = FX[name]; if (f) { try { f(o || {}); } catch (e) { /* 略過 */ } } }

  // ───────── 蓄力 ─────────
  var ch = null;
  function charge(k) {
    if (!ctx || !on.sfx) return;
    if (!ch) {
      var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine'; o2.detune.value = 7; f.type = 'lowpass'; f.frequency.value = 1800;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus); g.gain.value = 0.0001;
      o.start(); o2.start(); ch = { o: o, o2: o2, g: g };
    }
    var t = now(), fr = 200 + k * 520;
    ch.o.frequency.setTargetAtTime(fr, t, 0.03); ch.o2.frequency.setTargetAtTime(fr * 1.5, t, 0.03);
    ch.g.gain.setTargetAtTime(0.025 + k * 0.05, t, 0.04);
  }
  function chargeStop() { if (!ch) return; var c = ch, t = now(); ch = null; c.g.gain.setTargetAtTime(0.0001, t, 0.02); setTimeout(function () { try { c.o.stop(); c.o2.stop(); } catch (e) { /* 略過 */ } }, 160); }

  // ───────── 音樂盒（站在音樂盒平台上播的一小段） ─────────
  var BOX = { sweet: [72, 76, 79, 76, 77, 74, 72, 71], star: [69, 72, 76, 74, 72, 71, 69, 67], neon: [65, 68, 72, 70, 68, 65, 67, 68], sakura: [62, 64, 66, 69, 71, 69, 66, 64], cat: [64, 67, 71, 69, 67, 66, 64, 63], sea: [67, 71, 74, 72, 71, 69, 67, 62] };
  function musicBox(th) { if (!ctx || !on.sfx) return 0; var n = BOX[th] || BOX.sweet, t = now() + 0.05; n.forEach(function (m, i) { bell(hz(m + 12), t + i * 0.22, 0.7, 0.07); }); return n.length * 0.22; }

  // ───────── 背景音樂：照主題即時編曲 ─────────
  // prog：和弦根音（半音，相對 key）、ch：和弦內音、bpm、beats（一小節幾拍）、lead：旋律音色、perc：打擊
  var STYLES = {
    sweet: { key: 60, bpm: 96, beats: 4, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], lead: 'marimba', pad: 0.035, bass: true, perc: 'soft' },
    star: { key: 57, bpm: 72, beats: 4, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'bell', pad: 0.05, bass: false, perc: '' },
    neon: { key: 53, bpm: 100, beats: 4, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'synth', pad: 0.03, bass: true, perc: 'beat' },
    sakura: { key: 62, bpm: 80, beats: 4, prog: [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [0, 4, 7]], lead: 'koto', pad: 0.03, bass: false, perc: '' },
    cat: { key: 64, bpm: 88, beats: 3, prog: [[0, 3, 7], [5, 8, 12], [7, 11, 14], [0, 3, 7]], lead: 'box', pad: 0.025, bass: true, perc: 'waltz' },
    sea: { key: 55, bpm: 76, beats: 4, prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14]], lead: 'water', pad: 0.045, bass: true, perc: 'bubble' },
    lullaby: { key: 65, bpm: 66, beats: 3, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], lead: 'box', pad: 0.02, bass: false, perc: '' },
    lofi: { key: 58, bpm: 74, beats: 4, prog: [[0, 4, 7, 11], [-3, 0, 4, 7], [2, 5, 9, 12], [-5, -1, 2, 5]], lead: 'keys', pad: 0.04, bass: true, perc: 'lofi' },
    chip: { key: 60, bpm: 112, beats: 4, prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], lead: 'chip', pad: 0, bass: true, perc: 'chip' }
  };
  var mus = null;
  function voice(kind, f, t, d, g) {
    switch (kind) {
      case 'marimba': tone({ f: f, t: t, d: 0.35, g: g, type: 'sine', bus: musBus }); tone({ f: f * 4, t: t, d: 0.06, g: g * 0.25, type: 'sine', bus: musBus }); break;
      case 'bell': case 'box': bell(f * (kind === 'box' ? 2 : 1), t, kind === 'box' ? 0.6 : 1.1, g * 0.8, musBus); break;
      case 'synth': tone({ f: f, t: t, d: 0.22, g: g * 0.6, type: 'square', lp: 1400, bus: musBus }); break;
      case 'koto': tone({ f: f * 1.01, f2: f, glide: 0.05, t: t, d: 0.5, g: g * 0.9, type: 'triangle', bus: musBus }); tone({ f: f * 2, t: t, d: 0.12, g: g * 0.2, type: 'sine', bus: musBus }); break;
      case 'water': tone({ f: f, t: t, a: 0.02, d: 0.6, g: g * 0.8, type: 'sine', vib: [5, 4], bus: musBus }); break;
      case 'keys': tone({ f: f, t: t, a: 0.01, d: 0.5, g: g * 0.7, type: 'triangle', lp: 1800, bus: musBus }); break;
      case 'chip': tone({ f: f, t: t, d: 0.12, g: g * 0.35, type: 'square', lp: 3200, bus: musBus }); break;
    }
    void d;
  }
  function music(id) {
    if (!init() || !on.music) { musicStop(); return; }
    var st = STYLES[id] || STYLES.sweet;
    if (mus && mus.id === id) return;
    musicStop();
    var rnd = (function (a) { return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(id.length * 7919 + st.key);
    // 旋律：每個和弦 8 個八分音符，在和弦內音和五聲音階之間走；一句 4 小節、第二句稍微變化
    var phrase = [], step = 7;
    for (var b = 0; b < 4; b++) for (var k = 0; k < st.beats * 2; k++) { var r = rnd(); if (r < 0.28) { phrase.push(null); continue; } step += r < 0.55 ? 1 : r < 0.8 ? -1 : (r < 0.9 ? 2 : -2); step = Math.max(2, Math.min(12, step)); phrase.push(step); }
    var stepDur = 60 / st.bpm / 2, barDur = stepDur * st.beats * 2;
    mus = { id: id, st: st, phrase: phrase, i: 0, t: now() + 0.1, timer: 0, stepDur: stepDur, barDur: barDur, pass: 0 };
    mus.timer = setInterval(sched, 30);
    sched();
  }
  function sched() {
    if (!mus || !ctx) return;
    var st = mus.st, look = now() + 0.18;
    while (mus.t < look) {
      var per = st.beats * 2, bar = Math.floor(mus.i / per) % 4, k = mus.i % per, chord = st.prog[bar], t = mus.t;
      // 和弦墊底（每小節開頭）
      if (k === 0 && st.pad) chord.forEach(function (n) { tone({ f: hz(st.key + n - 12), t: t, a: 0.25, d: mus.barDur * 0.95, g: st.pad, type: 'triangle', lp: 900, bus: musBus }); });
      if (st.bass && (k === 0 || (st.beats === 4 && k === 4) || (st.beats === 3 && k === 0))) tone({ f: hz(st.key + chord[0] - 24), t: t, d: st.beats === 3 ? 0.3 : 0.4, g: 0.12, type: 'sine', bus: musBus });
      if (st.beats === 3 && st.bass && (k === 2 || k === 4)) chord.slice(1).forEach(function (n) { tone({ f: hz(st.key + n - 12), t: t, d: 0.12, g: 0.03, type: 'triangle', bus: musBus }); });
      // 旋律
      var s = mus.phrase[mus.i % mus.phrase.length];
      if (s != null && !(mus.pass % 2 === 1 && bar === 3 && k > per / 2)) voice(st.lead, pentaHz(st.key, s + (mus.pass % 2 && bar === 1 ? 1 : 0)), t, mus.stepDur, 0.07);
      // 打擊
      if (st.perc === 'beat') { if (k % 2 === 0) tone({ f: 120, f2: 45, t: t, d: 0.14, g: k % 4 === 0 ? 0.16 : 0.08, bus: musBus }); noise({ t: t + mus.stepDur * 0.5, type: 'highpass', f: 7000, d: 0.03, g: 0.025, bus: musBus }); }
      else if (st.perc === 'soft') { if (k === 0 || k === 4) tone({ f: 100, f2: 50, t: t, d: 0.12, g: 0.08, bus: musBus }); if (k % 2 === 1) noise({ t: t, type: 'highpass', f: 6000, d: 0.02, g: 0.015, bus: musBus }); }
      else if (st.perc === 'waltz') { if (k === 0) tone({ f: 90, f2: 50, t: t, d: 0.12, g: 0.07, bus: musBus }); }
      else if (st.perc === 'bubble') { if (rnd2() < 0.18) tone({ f: 400 + rnd2() * 400, f2: 1200, glide: 0.06, t: t, d: 0.06, g: 0.025, bus: musBus }); }
      else if (st.perc === 'lofi') { if (k === 0 || k === 5) tone({ f: 90, f2: 45, t: t, d: 0.18, g: 0.1, bus: musBus }); if (k === 4) noise({ t: t, type: 'bandpass', f: 1800, d: 0.08, g: 0.05, bus: musBus }); if (k % 2) noise({ t: t, type: 'highpass', f: 8000, d: 0.02, g: 0.012, bus: musBus }); }
      else if (st.perc === 'chip') { if (k % 4 === 0) noise({ t: t, type: 'lowpass', f: 600, d: 0.05, g: 0.06, bus: musBus }); if (k % 4 === 2) noise({ t: t, type: 'highpass', f: 5000, d: 0.03, g: 0.03, bus: musBus }); }
      mus.t += mus.stepDur; mus.i++;
      if (mus.i % mus.phrase.length === 0) mus.pass++;
    }
  }
  function rnd2() { return Math.random(); }
  function musicStop() { if (mus) { clearInterval(mus.timer); mus = null; } }
  function pause(p) { if (!ctx) return; if (p) ctx.suspend().catch(function () {}); else ctx.resume().catch(function () {}); }

  G.HopSfx = { unlock: unlock, play: play, charge: charge, chargeStop: chargeStop, music: music, musicStop: musicStop, musicBox: musicBox, setVol: setVol, setOn: setOn, pause: pause, STYLES: Object.keys(STYLES), get ready() { return !!ctx; } };
})(typeof window !== 'undefined' ? window : this);
