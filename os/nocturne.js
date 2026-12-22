/* 餘溫 WARMTH · 夜曲：琴譜與琴聲（os/nocturne.js；頁面 window.WarmthNocturne、Worker、node 都能用）
   只存「譜」（純文字），不存音檔：每次播放都在這台裝置上把琴聲算出來，重聽不花任何額度，也不用連網。
   琴聲是這裡寫的加法合成（每個泛音一個會衰減的共振器＋琴槌聲＋殘響），不用取樣檔。不合成人聲。

   譜 { v:1, id, title, by, byName, at, words, key:'D minor', fifths, beats:3|4, bpm, bars:[{ r:[音], l:[音], w:'這小節的歌詞', v:'p|mp|mf|f' }] }
   音 { p:['D5','F#5'], d:拍數 }，p 是空的就是休止符。每小節兩隻手都剛好滿拍（parse 會補休止符或截掉）。
   AI 交來的東西一律過 parse()：音名、音域、長度、數量都檢查，看不懂太多就整份退回，不硬彈。 */
(function (root) {
  'use strict';
  var LET = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 }, SEMI = [0, 2, 4, 5, 7, 9, 11], DUR = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  var MAJ = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6 }, MIN = { A: 0, E: 1, B: 2, 'F#': 3, 'C#': 4, 'G#': 5, 'D#': 6, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6 };
  var MAXBAR = 40, MINBAR = 4;
  function clip(v, n) { return Array.from(String(v == null ? '' : v).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e]+/g, ' ').trim()).slice(0, n).join(''); }
  function num(v, a, b, d) { v = Number(v); return v >= a && v <= b ? v : isFinite(v) && v !== 0 ? Math.max(a, Math.min(b, v)) : d; }

  // ---------- 音 ----------
  /** 'F#4' → { s:音名字串, step:第幾個白鍵（C4＝28）, alt:-1|0|1, midi } */
  function pitch(t) {
    var m = /^([A-Ga-g])(#|♯|s|b|♭)?(-?\d)$/.exec(String(t).trim()); if (!m) return null;
    var L = m[1].toUpperCase(), alt = m[2] ? (m[2] === 'b' || m[2] === '♭' ? -1 : 1) : 0, o = +m[3], midi = 12 * (o + 1) + SEMI[LET[L]] + alt;
    return { s: L + (alt > 0 ? '#' : alt < 0 ? 'b' : '') + o, step: LET[L] + 7 * o, alt: alt, midi: midi };
  }
  /** 超出那隻手的音域就移八度（譜面才不會爆出五線外太遠） */
  function fit(p, lo, hi) { while (p && p.midi < lo) p = pitch(p.s.replace(/-?\d$/, function (o) { return +o + 1; })); while (p && p.midi > hi) p = pitch(p.s.replace(/-?\d$/, function (o) { return +o - 1; })); return p; }
  function snap(d) { var b = DUR[0]; for (var i = 0; i < DUR.length; i++) if (DUR[i] <= d + 1e-6) b = DUR[i]; return b; }
  function parts(d) { var o = []; while (d > 0.24 && o.length < 6) { var s = snap(d); o.push(s); d = Math.round((d - s) * 100) / 100; } return o; }

  /** 一隻手的一小節：'D5:1 F#5+A5:0.5 r:0.5' → { a:[音], bad:看不懂幾個, off:拍數不對 } */
  function hand(txt, beats, lo, hi) {
    var a = [], bad = 0, used = 0, off = false;
    String(Array.isArray(txt) ? txt.join(' ') : txt == null ? '' : txt).split(/[\s,|]+/).filter(Boolean).slice(0, 32).forEach(function (tk) {
      var m = /^([^:]+):(\d+(?:\.\d+)?)$/.exec(tk); if (!m || !(+m[2] > 0)) { bad++; return; }
      var ps = [], rest = /^(r|rest|0|-)$/i.test(m[1]);
      if (!rest) { m[1].split('+').slice(0, 5).forEach(function (x) { var p = fit(pitch(x), lo, hi); if (!p) { bad++; return; } if (!ps.some(function (q) { return q.midi === p.midi || q.step === p.step; })) ps.push(p); }); if (!ps.length) return; }
      var room = Math.round((beats - used) * 100) / 100; if (room < 0.25) { off = true; return; }
      var d = snap(Math.max(0.25, Math.min(4, +m[2]))); if (d > room) { d = snap(room); off = true; }
      ps.sort(function (x, y) { return x.midi - y.midi; });
      a.push({ p: ps.map(function (x) { return x.s; }), d: d }); used = Math.round((used + d) * 100) / 100;
    });
    if (beats - used > 0.24) { if (used) off = true; parts(beats - used).forEach(function (d) { a.push({ p: [], d: d }); }); }
    return { a: a, bad: bad, off: off };
  }
  function keyOf(v) {
    var m = /^\s*([A-Ga-g])\s*(#|♯|b|♭|sharp|flat)?\s*(m(?!aj)|min|minor|小調|maj|major|大調)?/i.exec(String(v || '')), n = m ? m[1].toUpperCase() + (/#|♯|sharp/i.test(m[2] || '') ? '#' : /b|♭|flat/i.test(m[2] || '') ? 'b' : '') : 'C';
    var minor = !!(m && /^(m|min|minor|小調)$/i.test(m[3] || '')), T = minor ? MIN : MAJ;
    if (T[n] == null) { n = minor ? 'A' : 'C'; } return { key: n + (minor ? ' minor' : ' major'), fifths: T[n] };
  }
  /** AI 回的 JSON → { ok, score, fixed:[…] } 或 { ok:false, why } */
  function parse(j, meta) {
    if (!j || typeof j !== 'object' || !Array.isArray(j.bars)) return { ok: false, why: '沒有拿到譜' };
    var beats = /^3/.test(String(j.meter || '4/4')) ? 3 : 4, K = keyOf(j.key), bars = [], bad = 0, off = 0, notes = 0;
    j.bars.slice(0, MAXBAR).forEach(function (b) {
      if (!b || typeof b !== 'object') { bad += 4; return; }
      var r = hand(b.r, beats, 57, 91), l = hand(b.l, beats, 33, 62);
      bad += r.bad + l.bad; if (r.off || l.off) off++;
      notes += r.a.concat(l.a).filter(function (n) { return n.p.length; }).length;
      bars.push({ r: r.a, l: l.a, w: clip(b.w, 24), v: /^(p|mp|mf|f)$/.test(b.v) ? b.v : '' });
    });
    while (bars.length && !bars[bars.length - 1].r.concat(bars[bars.length - 1].l).some(function (n) { return n.p.length; })) bars.pop();
    if (bars.length < MINBAR) return { ok: false, why: '譜太短，只有 ' + bars.length + ' 小節' };
    if (notes < bars.length * 2) return { ok: false, why: '音太少，彈起來是空的' };
    if (bad > notes * 0.15) return { ok: false, why: '有 ' + bad + ' 個音看不懂' };
    if (off > bars.length * 0.4) return { ok: false, why: '有 ' + off + ' 個小節拍數不對' };
    meta = meta || {};
    return { ok: true, fixed: off, score: { v: 1, id: meta.id || 'nc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: clip(j.title, 24) || '沒有名字的夜曲', by: clip(meta.by, 80), byName: clip(meta.byName, 24), at: meta.at || Date.now(), words: clip(j.words, 120), key: K.key, fifths: K.fifths, beats: beats, bpm: Math.round(num(j.bpm, 48, 132, 72)), bars: bars } };
  }
  /** 存著的譜再檢查一次（備份還原、雲端同步回來的）：看不懂就不顯示，不改動原資料 */
  function valid(s) {
    return !!s && s.v === 1 && typeof s.id === 'string' && (s.beats === 3 || s.beats === 4) && s.bpm >= 40 && s.bpm <= 160 && Array.isArray(s.bars) && s.bars.length >= 1 && s.bars.length <= MAXBAR &&
      s.bars.every(function (b) { return b && [b.r, b.l].every(function (h) { return Array.isArray(h) && h.length <= 32 && h.every(function (n) { return n && Array.isArray(n.p) && n.p.length <= 5 && n.p.every(pitch) && DUR.indexOf(n.d) >= 0; }); }); });
  }

  // ---------- 時間 ----------
  /** 每小節開始的秒數（最後多一個＝結束）。k：每小節放慢幾倍（彈唱時跟著清唱走）；沒給就在結尾自然慢下來 */
  function times(s, k) {
    var one = 60 / s.bpm * s.beats, t = 0.25, o = [], n = s.bars.length;
    for (var i = 0; i < n; i++) { o.push(t); t += one * (k ? k[i] || 1 : i === n - 1 ? 1.22 : i === n - 2 ? 1.07 : 1); }
    o.push(t); return o;
  }
  /** 秒 → { bar, beat }；還沒開始 bar＝-1，結束後停在最後 */
  function at(s, T, sec) { var i = 0; if (sec < T[0]) return { bar: -1, beat: 0 }; while (i < T.length - 2 && sec >= T[i + 1]) i++; return { bar: i, beat: Math.min(s.beats, (sec - T[i]) / (T[i + 1] - T[i]) * s.beats) }; }
  /** 攤平成一個一個要彈的音 */
  function events(s, T) {
    var ev = [], vel = 0.56, V = { p: 0.38, mp: 0.5, mf: 0.63, f: 0.78 };
    s.bars.forEach(function (b, i) {
      if (b.v) vel = V[b.v]; var per = (T[i + 1] - T[i]) / s.beats;
      ['r', 'l'].forEach(function (h) {
        var x = 0;
        b[h].forEach(function (n) {
          n.p.forEach(function (ps, k) {
            var p = pitch(ps), acc = x === 0 ? 1.08 : x % 1 === 0 ? 1 : 0.92, j = ((p.midi * 31 + i * 17 + x * 53) % 13 - 6) / 1000;   // 人手的一點點不整齊（固定算出來，每次聽都一樣）
            ev.push({ t: Math.max(0, T[i] + x * per + j * 0.8 + k * 0.006), d: h === 'l' ? Math.max(n.d * per, (s.beats - x) * per * 0.96) : n.d * per + 0.12, f: 440 * Math.pow(2, (p.midi - 69) / 12), v: vel * acc * (h === "l" ? 0.58 : 1) * (1 + j * 6), h: h, m: p.midi });
          });
          x += n.d;
        });
      });
    });
    return ev.sort(function (a, b) { return a.t - b.t; });
  }

  // ---------- 琴聲 ----------
  /** → { L, R, sr, total }（Float32Array，還沒正規化）。right：右手音量（彈唱時收小一點讓出位置給人聲） */
  function render(s, opt) {
    opt = opt || {}; var sr = opt.sr || 32000, T = opt.times || times(s), ev = events(s, T), total = T[T.length - 1] + 2.6, N = Math.ceil(total * sr), L = new Float32Array(N), R = new Float32Array(N), right = opt.right == null ? 1 : opt.right;
    ev.forEach(function (e, ei) {
      var i0 = Math.floor(e.t * sr), off = Math.floor(e.d * sr), rel = Math.floor(0.22 * sr), len = Math.min(N - i0, off + rel), g = e.v * (e.h === 'r' ? right : 1) * 0.2, pan = Math.max(0.24, Math.min(0.76, 0.5 + (e.m - 62) / 90)), gl = Math.cos(pan * Math.PI / 2) * g, gr = Math.sin(pan * Math.PI / 2) * g;
      if (len <= 0 || g <= 0) return;
      var B = 0.00022 * Math.pow(2, (e.m - 60) / 14), att = Math.max(8, Math.floor((0.0016 + 0.004 * (1 - e.v)) * sr)), bright = 1.5 + (1 - e.v) * 1.5, relK = Math.pow(0.004, 1 / rel);
      var K = Math.min(e.m < 50 ? 14 : 10, Math.floor(sr * 0.42 / e.f));
      for (var k = 1; k <= K; k++) {
        var fk = e.f * k * Math.sqrt(1 + B * k * k), amp = Math.pow(k, -bright) * (k === 1 ? 1 : 1.05), dec = 3.4 * Math.pow(261 / e.f, 0.55) / (1 + 0.36 * (k - 1)), strings = k <= 3 ? 2 : 1;
        for (var q = 0; q < strings; q++) {
          var w = 2 * Math.PI * fk * (strings === 2 ? 1 + (q ? 0.00045 : -0.00035) : 1) / sr, r = Math.pow(0.001, 1 / (dec * (q ? 1.5 : 0.8) * sr)), c = 2 * r * Math.cos(w), rr = r * r, y1 = 0, y2 = -Math.sin(w) / r * (amp / strings), al = gl, ar = gr, fade = 1, floor = 1e-5 / (g || 1), env = amp;
          for (var n = 0; n < len; n++) {
            var y = c * y1 - rr * y2; y2 = y1; y1 = y;
            var a = n < att ? n / att : 1; if (n > off) { fade *= relK; a *= fade; }
            L[i0 + n] += y * a * al; R[i0 + n] += y * a * ar;
            if ((n & 1023) === 1023) { env *= Math.pow(r, 1024); if (env < floor) break; }
          }
        }
      }
      // 琴槌敲下去的一點木頭聲
      var hn = Math.min(len, Math.floor(0.018 * sr)), z = 0, seed = (e.m * 7919 + ei * 104729) >>> 0;
      for (var m = 0; m < hn; m++) { seed = (seed * 1664525 + 1013904223) >>> 0; z += ((seed / 4294967296 - 0.5) - z) * 0.22; var u = z * (1 - m / hn) * (1 - m / hn) * g * 0.5 * e.v; L[i0 + m] += u; R[i0 + m] += u; }
      if (opt.onProgress && ei % 12 === 0) opt.onProgress(ei / ev.length * 0.85);
    });
    room(L, sr, [1557, 1617, 1491, 1422], opt.wet == null ? 0.16 : opt.wet); room(R, sr, [1580, 1640, 1514, 1445], opt.wet == null ? 0.16 : opt.wet);
    return { L: L, R: R, sr: sr, total: total };
  }
  function room(X, sr, combs, wet) {
    var N = X.length, W = new Float32Array(N), k = sr / 44100;
    combs.forEach(function (c) { var D = Math.round(c * 1.6 * k), buf = new Float32Array(D), i = 0, lp = 0; for (var n = 0; n < N; n++) { var o = buf[i]; lp = o * 0.62 + lp * 0.38; buf[i] = X[n] + lp * 0.8; W[n] += o * 0.25; if (++i === D) i = 0; } });
    [225, 556].forEach(function (a) { var D = Math.round(a * k), buf = new Float32Array(D), i = 0; for (var n = 0; n < N; n++) { var b = buf[i], x = W[n]; W[n] = b - x * 0.5; buf[i] = x + b * 0.5; if (++i === D) i = 0; } });
    for (var n = 0; n < N; n++) X[n] = X[n] * (1 - wet * 0.35) + W[n] * wet;
  }
  /** 把清唱疊上去：voice＝[{ at:秒, pcm:Float32Array（跟 out 同取樣率）}] */
  function mix(out, voice, gain) {
    voice.forEach(function (v) {
      var pk = 0, i, i0 = Math.max(0, Math.round(v.at * out.sr)); for (i = 0; i < v.pcm.length; i++) { var a = Math.abs(v.pcm[i]); if (a > pk) pk = a; }
      var g = (gain || 0.62) / Math.max(0.05, pk); for (i = 0; i < v.pcm.length && i0 + i < out.L.length; i++) { out.L[i0 + i] += v.pcm[i] * g; out.R[i0 + i] += v.pcm[i] * g; }
    });
    return out;
  }
  function wav(o) {
    var N = o.L.length, pk = 0, i; for (i = 0; i < N; i++) { var a = Math.max(Math.abs(o.L[i]), Math.abs(o.R[i])); if (a > pk) pk = a; }
    var g = pk > 0 ? 0.89 / pk : 0, b = new ArrayBuffer(44 + N * 4), v = new DataView(b), w = function (p, t) { for (var n = 0; n < t.length; n++) v.setUint8(p + n, t.charCodeAt(n)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + N * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, o.sr, true); v.setUint32(28, o.sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, N * 4, true);
    var d = new Int16Array(b, 44); for (i = 0; i < N; i++) { d[i * 2] = o.L[i] * g * 32767; d[i * 2 + 1] = o.R[i] * g * 32767; } return b;
  }

  // ---------- 收藏（只有譜） ----------
  var KEY = 'warmth.nocturnes.v1', MAX = 60;
  function read() {
    var raw = null, o = null; try { raw = root.localStorage.getItem(KEY); } catch (e) { return { v: 1, list: [], broken: true }; }
    if (raw == null) return { v: 1, list: [] }; try { o = JSON.parse(raw); } catch (e) { o = null; }
    return o && o.v === 1 && Array.isArray(o.list) ? o : { v: 1, list: [], broken: true };
  }
  function write(o) { if (o.broken) return { ok: false, why: '存著的譜讀不懂，為了不蓋掉它，這次沒有存' }; try { root.localStorage.setItem(KEY, JSON.stringify(o)); return { ok: true }; } catch (e) { return { ok: false, why: '這台裝置的空間不夠，沒有存起來' }; } }
  var store = {
    KEY: KEY, list: function () { return read().list.filter(valid); }, broken: function () { return !!read().broken; }, full: function () { return read().list.length >= MAX; }, MAX: MAX, get: function (id) { return store.list().filter(function (s) { return s.id === id; })[0] || null; },
    save: function (s) { var o = read(), i = -1; o.list.forEach(function (x, k) { if (x && x.id === s.id) i = k; }); if (i >= 0) o.list[i] = s; else { if (o.list.length >= MAX) return { ok: false, why: '最多留 ' + MAX + ' 首，先刪掉幾首' }; o.list.unshift(s); } return write(o); },
    remove: function (id) { var o = read(); o.list = o.list.filter(function (x) { return !x || x.id !== id; }); return write(o); },
    /** 最近在看／在放的：主畫面的琴譜掛件讀這個 */
    now: function (v) { try { if (v === undefined) return JSON.parse(root.localStorage.getItem('warmth.local.nocturne.now') || 'null'); root.localStorage.setItem('warmth.local.nocturne.now', JSON.stringify(v)); } catch (e) { return null; } return v; }
  };

  /** 歌詞整理成一句一句：{ t, bar }；唱到哪亮哪行 */
  function lyrics(s) { var o = []; s.bars.forEach(function (b, i) { if (b.w) o.push({ t: b.w, bar: i }); }); return o; }

  var api = { pitch: pitch, parse: parse, valid: valid, keyOf: keyOf, times: times, at: at, events: events, render: render, mix: mix, wav: wav, lyrics: lyrics, store: store, DUR: DUR };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof root.document === 'undefined' && typeof root.importScripts === 'function') {
    root.onmessage = function (e) {
      var q = e.data || {};
      try { var o = render(q.score, { sr: q.sr, times: q.times, right: q.right, onProgress: function (p) { root.postMessage({ id: q.id, p: p }); } }); if (q.voice && q.voice.length) mix(o, q.voice); var b = wav(o); root.postMessage({ id: q.id, wav: b, total: o.total }, [b]); } catch (er) { root.postMessage({ id: q.id, err: String((er && er.message) || er) }); }
    };
    return;
  }
  root.WarmthNocturne = api;
})(typeof self !== 'undefined' ? self : this);
