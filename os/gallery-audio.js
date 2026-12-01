/* 心象美術館 — AudioManager（PART 04 的 4.1.7／4.2.7／4.3.8／4.4.8、PART 14.3 AudioManager）
 * 全部用 WebAudio 即時合成，不載任何外部音檔。四座展館各有自己的環境音與交互音，全部經過同一條空間殘響，
 * 淡入淡出都走增益包絡；音量克制。預設不出聲：要使用者在設定或舞台右上角的喇叭打開之後，才會（淡入）出聲。
 *   IGAudio.get()              目前設定 { on, master, ambient, sfx, muted }
 *   IGAudio.set(patch)         改設定（存在 localStorage warmth.gallery.audio）
 *   IGAudio.enable(on)         開／關（必須在使用者操作裡呼叫，瀏覽器才允許出聲）
 *   IGAudio.setHall(hall, day) 換展館／日夜時換環境音（交叉淡入）
 *   IGAudio.play(hall, kind, arg) 播一個交互音：kind = tap／long／mode／light／drag／chime／resonance／sparkle／tick／fav
 *   IGAudio.onChange(fn)       設定改變時通知（給 UI 同步開關）
 * 頁面隱藏時整個暫停（suspend），回來再恢復；離開頁面時關閉 AudioContext。
 */
(function () {
  'use strict';
  if (window.IGAudio) return;
  var KEY = 'warmth.gallery.audio';
  var cfg = { on: false, master: 0.7, ambient: 0.7, sfx: 0.8, muted: false };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; ['master', 'ambient', 'sfx'].forEach(function (k) { if (typeof sv[k] === 'number') cfg[k] = Math.max(0, Math.min(1, sv[k])); }); cfg.muted = !!sv.muted; /* 預設一律關閉：每次進館都由使用者重新開啟 */ } catch (e) { /* 略過 */ }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify({ master: cfg.master, ambient: cfg.ambient, sfx: cfg.sfx, muted: cfg.muted })); } catch (e) { /* 略過 */ } }
  var listeners = [];
  function fire() { listeners.forEach(function (f) { try { f(cfg); } catch (e) { /* 略過 */ } }); }

  var an = null, AC = null, master = null, bAmb = null, bSfx = null, verb = null, hall = null, day = false, bed = null, bedTimer = 0, noiseBuf = null;
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66];
  var PENTA = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 784, 880];

  function ctx() {
    if (AC) return AC;
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      AC = new C();
      var comp = AC.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
      master = AC.createGain(); master.gain.value = 0; master.connect(comp); comp.connect(AC.destination);
      bAmb = AC.createGain(); bSfx = AC.createGain(); bAmb.connect(master); bSfx.connect(master);
      // 空間殘響：用衰減的雜訊做脈衝響應
      var len = Math.floor(AC.sampleRate * 2.6), ir = AC.createBuffer(2, len, AC.sampleRate);
      for (var c = 0; c < 2; c++) { var d = ir.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      var cv = AC.createConvolver(); cv.buffer = ir; verb = AC.createGain(); verb.gain.value = 0.9; verb.connect(cv);
      var vOut = AC.createGain(); vOut.gain.value = 0.42; cv.connect(vOut); vOut.connect(master);
      noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); var nd = noiseBuf.getChannelData(0); for (var k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
    return AC;
  }
  function applyGains() {
    if (!AC) return;
    var t = AC.currentTime, on = cfg.on && !cfg.muted;
    master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(on ? cfg.master * 0.9 : 0, t, on ? 0.9 : 0.25);   // 淡入慢一點、淡出快一點
    bAmb.gain.setTargetAtTime(cfg.ambient, t, 0.2); bSfx.gain.setTargetAtTime(cfg.sfx, t, 0.1);
  }
  function live() { return !!(AC && cfg.on && !cfg.muted && AC.state !== 'closed'); }

  // ---------- 合成零件 ----------
  function tone(f, amp, dur, type, when, o) {
    if (!AC) return; o = o || {};
    var t0 = AC.currentTime + (when || 0), os = AC.createOscillator(), g = AC.createGain();
    os.type = type || 'sine'; os.frequency.setValueAtTime(f, t0); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t0 + dur * (o.glide || 0.6));
    if (o.det) os.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), t0 + (o.atk || 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    os.connect(g); var out = o.bus || bSfx; g.connect(out); if (!o.dry) { var s = AC.createGain(); s.gain.value = o.send == null ? 0.7 : o.send; g.connect(s); s.connect(verb); }
    os.start(t0); os.stop(t0 + dur + 0.05);
  }
  function noise(amp, dur, when, fType, f0, f1, q, o) {
    if (!AC) return; o = o || {};
    var t0 = AC.currentTime + (when || 0), src = AC.createBufferSource(), flt = AC.createBiquadFilter(), g = AC.createGain();
    src.buffer = noiseBuf; src.loop = true; flt.type = fType || 'bandpass'; flt.Q.value = q || 1;
    flt.frequency.setValueAtTime(f0, t0); if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), t0 + (o.atk || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(o.bus || bSfx); if (!o.dry) { var s = AC.createGain(); s.gain.value = o.send == null ? 0.5 : o.send; g.connect(s); s.connect(verb); }
    src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
  }
  function bell(f, amp, dur, when) {        // 玻璃／水晶：基音＋非整數倍泛音
    tone(f, amp, dur, 'sine', when); tone(f * 2.76, amp * 0.32, dur * 0.42, 'sine', when); tone(f * 5.4, amp * 0.12, dur * 0.2, 'sine', when);
  }

  // ---------- 各館的交互音 ----------
  var SFX = {
    midnight: {
      tap: function (i) { bell(SCALE[((i | 0) % 8 + 8) % 8], 0.05, 2.8); },
      chime: function (i) { bell(SCALE[((i | 0) % 8 + 8) % 8], 0.05, 2.8); },
      long: function (i) { bell(SCALE[((i | 0) % 8 + 8) % 8] * 0.5, 0.05, 3.4); },
      resonance: function (i) { for (var k = 1; k <= 3; k++) tone(SCALE[((i | 0) + k * 2) % 8] * 0.5, 0.02, 2.2, 'sine', k * 0.12); },
      sparkle: function () { tone(2093 + Math.random() * 1500, 0.004, 0.35); },
      mode: function () { for (var k = 0; k < 4; k++) tone(1400 + k * 330 + Math.random() * 90, 0.01, 0.5, 'triangle', k * 0.045); },
      tick: function () { for (var k = 0; k < 4; k++) tone(1400 + k * 330 + Math.random() * 90, 0.01, 0.5, 'triangle', k * 0.045); },
      light: function () { tone(1760, 0.006, 0.25); }, drag: function () { tone(2093 + Math.random() * 1500, 0.003, 0.3); },
      fav: function () { bell(1046.5, 0.04, 2.4); bell(1568, 0.025, 2.4, 0.12); }
    },
    galaxy: {
      tap: function () { tone(880 + Math.random() * 220, 0.06, 0.5, 'sine', 0, { to: 330, glide: 0.5 }); noise(0.012, 0.18, 0.02, 'bandpass', 2200, 700, 2); },
      long: function () { tone(220, 0.06, 1.8, 'sine', 0, { to: 110, glide: 0.9, atk: 0.2 }); noise(0.02, 1.4, 0, 'lowpass', 900, 220, 0.8, { atk: 0.4 }); },
      mode: function () { noise(0.035, 1.1, 0, 'bandpass', 300, 2400, 1.2, { atk: 0.3 }); tone(196, 0.03, 1.4, 'sine', 0.05, { to: 392, glide: 0.8, atk: 0.2 }); },
      light: function () { tone(660, 0.01, 0.3, 'sine'); }, drag: function () { tone(500 + Math.random() * 160, 0.012, 0.35, 'sine', 0, { to: 260 }); },
      fav: function () { tone(523, 0.04, 1.6, 'sine', 0, { to: 784, glide: 0.4 }); tone(784, 0.03, 1.6, 'sine', 0.1); }
    },
    conservatory: {
      tap: function (i) { var f = PENTA[((i | 0) % 10 + 10) % 10] * 2; tone(f, 0.04, 2.4, 'sine'); tone(f * 2.01, 0.014, 1.2, 'sine'); tone(f * 3.02, 0.006, 0.6, 'triangle'); },
      long: function (i) { var f = PENTA[((i | 0) % 10 + 10) % 10]; tone(f, 0.045, 3, 'sine', 0, { atk: 0.04 }); tone(f * 1.5, 0.025, 3, 'sine', 0.1, { atk: 0.05 }); },
      mode: function () { for (var k = 0; k < 5; k++) tone(PENTA[(k * 2) % 10] * 2, 0.014, 1.6, 'sine', k * 0.09); },
      light: function () { tone(1320, 0.007, 0.4, 'sine'); }, drag: function () { tone(PENTA[Math.floor(Math.random() * 10)] * 2, 0.006, 0.9, 'sine'); },
      fav: function () { for (var k = 0; k < 3; k++) tone(PENTA[5 + k] , 0.03, 2, 'sine', k * 0.12); }
    },
    sculpture: {
      tap: function () { noise(0.05, 0.12, 0, 'lowpass', 900, 200, 0.7, { dry: false, send: 0.25 }); tone(92, 0.1, 0.5, 'sine', 0, { to: 55 }); tone(1850, 0.006, 0.12, 'triangle'); },
      long: function () { tone(55, 0.12, 2.6, 'sine', 0, { atk: 0.3 }); noise(0.02, 1.6, 0, 'lowpass', 400, 120, 0.9, { atk: 0.4 }); },
      mode: function () { noise(0.03, 0.7, 0, 'bandpass', 600, 150, 1.4, { atk: 0.15 }); tone(70, 0.08, 0.9, 'sine', 0.05, { to: 45 }); noise(0.05, 0.1, 0.62, 'lowpass', 700, 200, 0.7); },
      light: function () { tone(1400, 0.005, 0.1, 'triangle'); }, drag: function () { noise(0.012, 0.15, 0, 'lowpass', 500, 150, 0.8); },
      fav: function () { tone(2200, 0.012, 0.18, 'triangle'); tone(1650, 0.01, 0.3, 'triangle', 0.1); }
    }
  };
  var lastDrag = 0;
  function play(h, kind, arg) {
    if (!live()) return;
    if (AC.state === 'suspended') AC.resume().catch(function () {});
    var set = SFX[h || hall]; if (!set) return; var fn = set[kind] || (kind === 'chime' ? set.tap : null); if (!fn) return;
    if (kind === 'drag' || kind === 'light') { var n = performance.now(); if (n - lastDrag < 180) return; lastDrag = n; }
    try { fn(arg); } catch (e) { /* 略過 */ }
  }

  // ---------- 環境音（每館一張「床」：持續的底 ＋ 稀疏的點綴；換館時交叉淡入淡出） ----------
  function makeBed(h, isDay) {
    var out = AC.createGain(); out.gain.value = 0; out.connect(bAmb); var sd = AC.createGain(); sd.gain.value = 0.5; out.connect(sd); sd.connect(verb);
    var nodes = [], timers = [];
    function osc(f, type, det) { var o = AC.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; nodes.push(o); return o; }
    function lfo(rate, depth, target) { var l = osc(rate, 'sine'), g = AC.createGain(); g.gain.value = depth; l.connect(g); g.connect(target); l.start(); }
    function nz(fType, f, q) { var s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; var fl = AC.createBiquadFilter(); fl.type = fType; fl.frequency.value = f; fl.Q.value = q || 0.7; s.connect(fl); s.start(); nodes.push(s); return fl; }
    var lvl = AC.createGain(); lvl.connect(out);
    if (h === 'midnight') {            // 空靈的低頻空間音：55／82／165Hz 的緩慢呼吸＋稀疏的高處水晶泛音
      var lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.connect(lvl); lvl.gain.value = 0.02;
      [[55, 'sine', 0], [82.41, 'sine', -7], [164.81, 'triangle', 5]].forEach(function (a) { var o = osc(a[0], a[1], a[2]); o.connect(lp); o.start(); });
      lfo(0.06, 0.008, lvl.gain);
      timers.push(setInterval(function () { if (live()) bell(SCALE[Math.floor(Math.random() * 8)] * 2, 0.007, 3.2); }, 7500 + Math.random() * 4000));
    } else if (h === 'galaxy') {       // 流動的低頻 pad＋遠處水滴
      var lp2 = AC.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 360; lp2.Q.value = 2; lp2.connect(lvl); lvl.gain.value = 0.02;
      [[73.42, 'sawtooth', -6], [73.42, 'sawtooth', 6], [110, 'sine', 0], [146.83, 'triangle', 3]].forEach(function (a) { var o = osc(a[0], a[1], a[2]); o.connect(lp2); o.start(); });
      lfo(0.045, 160, lp2.frequency); lfo(0.07, 0.007, lvl.gain);
      timers.push(setInterval(function () { if (live()) tone(700 + Math.random() * 900, 0.012, 0.45, 'sine', 0, { to: 260, glide: 0.4 }); }, 3800 + Math.random() * 3500));
    } else if (h === 'conservatory') { // 溫室微風、樹葉沙沙、細雨（夜晚）、遠處鳥鳴、玻璃風鈴、柔和鋼琴
      var wind = nz('bandpass', 380, 0.5), wg = AC.createGain(); wg.gain.value = 0.05; wind.connect(wg); wg.connect(out); lfo(0.07, 130, wind.frequency); lfo(0.05, 0.02, wg.gain);
      var leaf = nz('highpass', 4200, 0.4), lg = AC.createGain(); lg.gain.value = 0.006; leaf.connect(lg); lg.connect(out); lfo(0.17, 0.004, lg.gain);
      timers.push(setInterval(function () { if (!live()) return; if (isDay) { var f = 2400 + Math.random() * 1400, k = 2 + Math.floor(Math.random() * 3); for (var j = 0; j < k; j++) tone(f * (1 + Math.random() * 0.12), 0.008, 0.11, 'sine', j * 0.13, { to: f * 1.35, glide: 0.8, send: 0.35 }); } else { noise(0.01, 0.6, 0, 'highpass', 5200, 0, 0.5); } }, 5200 + Math.random() * 4500));
      timers.push(setInterval(function () { if (live()) bell(PENTA[5 + Math.floor(Math.random() * 5)] * 2, 0.012, 3.4); }, 9500 + Math.random() * 6000));
      var chord = [[261.63, 329.63, 392], [220, 261.63, 329.63], [246.94, 293.66, 392], [196, 246.94, 293.66]], ci = 0;
      timers.push(setInterval(function () { if (!live()) return; var c = chord[ci++ % chord.length]; c.forEach(function (f, k) { tone(f, 0.013, 4.2, 'triangle', k * 0.16, { atk: 0.03, send: 0.9 }); tone(f * 2, 0.004, 2, 'sine', k * 0.16); }); }, 13000 + Math.random() * 3000));
    } else {                           // sculpture：低頻空間共振＋偶爾的陶瓷輕響
      var lp3 = AC.createBiquadFilter(); lp3.type = 'lowpass'; lp3.frequency.value = 180; lp3.connect(lvl); lvl.gain.value = 0.03;
      [[41.2, 'sine', 0], [61.74, 'sine', 4], [82.41, 'triangle', -4]].forEach(function (a) { var o = osc(a[0], a[1], a[2]); o.connect(lp3); o.start(); });
      var hiss = nz('lowpass', 260, 0.6), hg = AC.createGain(); hg.gain.value = 0.012; hiss.connect(hg); hg.connect(out); lfo(0.04, 0.006, hg.gain); lfo(0.05, 0.008, lvl.gain);
      timers.push(setInterval(function () { if (live()) { tone(1500 + Math.random() * 700, 0.006, 0.9, 'triangle'); } }, 11000 + Math.random() * 6000));
    }
    var t = AC.currentTime; out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 2.4);
    return {
      out: out, stop: function () {
        var t1 = AC.currentTime; out.gain.cancelScheduledValues(t1); out.gain.setValueAtTime(out.gain.value, t1); out.gain.linearRampToValueAtTime(0, t1 + 1.6);
        timers.forEach(clearInterval);
        setTimeout(function () { nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* 略過 */ } try { n.disconnect(); } catch (e) { /* 略過 */ } }); try { out.disconnect(); } catch (e) { /* 略過 */ } }, 2000);
      }
    };
  }
  function syncBed() {
    if (!AC) return;
    var want = cfg.on && hall ? hall + (hall === 'conservatory' ? (day ? ':d' : ':n') : '') : null;
    if (bed && bed.key === want) return;
    if (bed) { bed.b.stop(); bed = null; }
    if (want) bed = { key: want, b: makeBed(hall, day) };
  }

  // ---------- 對外 ----------
  function enable(on) {
    on = !!on; cfg.on = on;
    if (on) { var a = ctx(); if (!a) { cfg.on = false; fire(); return false; } if (a.state === 'suspended') a.resume().catch(function () {}); applyGains(); syncBed(); }
    else { applyGains(); if (bed) { var b0 = bed; bed = null; setTimeout(function () { b0.b.stop(); }, 700); } }
    fire(); return cfg.on;
  }
  function set(p) {
    ['master', 'ambient', 'sfx'].forEach(function (k) { if (typeof p[k] === 'number') cfg[k] = Math.max(0, Math.min(1, p[k])); });
    if (typeof p.muted === 'boolean') cfg.muted = p.muted;
    persist(); applyGains(); fire();
  }
  function setHall(h, d) { hall = h; day = !!d; if (cfg.on) syncBed(); }
  document.addEventListener('visibilitychange', function () {
    if (!AC) return;
    if (document.hidden) { AC.suspend().catch(function () {}); } else if (cfg.on) { AC.resume().catch(function () {}); }
  });
  window.addEventListener('pagehide', function () { try { if (AC) AC.close(); } catch (e) { /* 略過 */ } AC = null; });
  // 展館送來的互動事件（午夜序曲自己直接呼叫 play，所以這裡不處理它）
  window.addEventListener('ig3d-evt', function (e) {
    var d = e && e.detail; if (!d || d.hall === 'midnight') return;
    play(d.hall, d.type === 'pick' ? 'tap' : d.type, d.i);
  });
  window.IGAudio = {
    get: function () { return cfg; }, set: set, enable: enable, setHall: setHall, play: play,
    onChange: function (f) { listeners.push(f); }, supported: function () { return !!(window.AudioContext || window.webkitAudioContext); },
    state: function () { return AC ? AC.state : 'none'; }, bed: function () { return bed ? bed.key : null; },
    // 量一下目前輸出的音量（0–1 的 RMS）：給測試與設定頁確認「真的有聲音」用
    meter: function () { if (!AC || !master) return 0; if (!an) { an = AC.createAnalyser(); an.fftSize = 1024; master.connect(an); } var d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); var s = 0; for (var i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); }
  };
})();
