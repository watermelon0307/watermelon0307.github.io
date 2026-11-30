/* 餘溫 · TA 為你唱（AI 唱歌）
   流程：AI 寫一首原創短歌（歌詞＋旋律 JSON）→ 驗證與修正 → 合成 → 卡拉 OK 播放 → 可存進歌單。
   兩種歌聲：
   - 角色的聲音：用角色設定的雲端語音（ElevenLabs／Fish／OpenAI）逐字生成，再用 TD-PSOLA 變調、伸縮到每個音符上。
   - 哼唱版：沒有雲端語音（或生成失敗）時，用瀏覽器內的共振峰合成唱「啦」，一定有聲音，並明確標示是哼唱版。
   伴奏（鋼琴分解和弦、柔和鋪底、低音）與殘響都在 OfflineAudioContext 裡算好，輸出 WAV。
   這支檔案載入在外殼（index.html），各畫面用 window.top.YWSing.open({ characterId }) 打開。
   所有 DSP（音高偵測 YIN、TD-PSOLA、共振峰合成）都是這裡自己寫的，沒有使用第三方歌聲合成程式。 */
(function () {
  'use strict';
  if (window.YWSing) return;

  var SR = 44100;
  var KEY_PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  var SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  var REDUCED = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = seed >>> 0 || 1; return function () { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 100000) / 100000; }; }

  // ---------- 歌詞切音節：中日韓一字一音，英文一詞一音 ----------
  var CJK = /[぀-ヿ㐀-鿿豈-﫿가-힯]/;
  function syllables(text) {
    var out = [], word = '';
    String(text || '').split('').forEach(function (ch) {
      if (CJK.test(ch)) { if (word) { out.push(word); word = ''; } out.push(ch); }
      else if (/[A-Za-z0-9'’]/.test(ch)) word += ch;
      else if (word) { out.push(word); word = ''; }
    });
    if (word) out.push(word);
    return out;
  }

  // ---------- 歌曲 JSON：驗證、修正、沒有旋律時依規則譜曲 ----------
  function scaleOf(song) { return SCALES[song.scale] || SCALES.major; }
  function snap(m, keyPc, sc) {
    var best = m, bd = 99;
    for (var d = -2; d <= 2; d++) { var pc = ((m + d) % 12 + 12) % 12; if (sc.indexOf((pc - keyPc + 12) % 12) >= 0 && Math.abs(d) < bd) { bd = Math.abs(d); best = m + d; } }
    return best;
  }
  function ruleMelody(n, lineIdx, keyPc, sc, seed) {
    var r = rng(seed), notes = [], deg = r() < 0.5 ? 2 : 4, base = 60 + keyPc;
    var rhythm = [];
    for (var i = 0; i < n; i++) rhythm.push(i === n - 1 ? 2 : (r() < 0.62 ? 0.5 : 1));
    for (var j = 0; j < n; j++) {
      if (j === n - 1) deg = lineIdx % 2 ? 4 : 0;
      else if (j > 0) { var step = r(); deg += step < 0.38 ? 1 : step < 0.7 ? -1 : step < 0.85 ? 2 : -2; deg = clamp(deg, -2, 9); }
      var oct = Math.floor(deg / 7), within = ((deg % 7) + 7) % 7;
      notes.push({ midi: base + oct * 12 + sc[within], beats: rhythm[j] });
    }
    return notes;
  }
  function chordMidis(sym, keyPc) {
    var m = String(sym || '').match(/^([A-G])(#|b)?(maj7|m7|m|7|sus4|dim)?/);
    if (!m) return null;
    var root = KEY_PC[m[1] + (m[2] || '')];
    if (root == null) return null;
    var q = m[3] || '', third = /^m(?!aj)|dim/.test(q) ? 3 : q === 'sus4' ? 5 : 4, fifth = q === 'dim' ? 6 : 7;
    return { root: root, tones: [root, root + third, root + fifth] };
  }
  function autoChords(keyPc, minor, bars) {
    var prog = minor ? [0, 8, 3, 10] : [0, 9, 5, 7];       // i–VI–III–VII ／ I–vi–IV–V
    var out = [];
    for (var b = 0; b < bars; b++) { var r = (keyPc + prog[b % 4]) % 12, isMin = minor ? [0, 3].indexOf(prog[b % 4]) < 0 ? false : prog[b % 4] === 0 : prog[b % 4] === 9; out.push({ root: r, tones: [r, r + (isMin ? 3 : 4), r + 7] }); }
    return out;
  }
  function normalize(raw, fallbackTitle) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var song = {
      title: String(raw.title || fallbackTitle || '無題').replace(/[《》「」]/g, '').slice(0, 20),
      bpm: clamp(Math.round(Number(raw.bpm) || 84), 64, 128),
      key: KEY_PC[raw.key] != null ? raw.key : 'C',
      scale: raw.scale === 'minor' ? 'minor' : 'major',
      lines: [], repaired: 0
    };
    var keyPc = KEY_PC[song.key], sc = scaleOf(song);
    var lines = Array.isArray(raw.lines) ? raw.lines : [];
    lines.slice(0, 8).forEach(function (ln, i) {
      var text = String(ln && ln.text || '').trim();
      var syl = syllables(text).slice(0, 16);
      if (!syl.length) return;
      var notes = Array.isArray(ln.notes) ? ln.notes : [];
      var ok = notes.length === syl.length && notes.every(function (n) { return n && isFinite(Number(n.midi)) && isFinite(Number(n.beats)); });
      var out;
      if (ok) out = notes.map(function (n, k) {
        var b = Math.round(clamp(Number(n.beats), 0.25, 4) * 4) / 4;
        if (k === notes.length - 1 && b < 1) b = 1.5;
        return { midi: snap(clamp(Math.round(Number(n.midi)), 50, 79), keyPc, sc), beats: b };
      });
      else { out = ruleMelody(syl.length, i, keyPc, sc, hash(text) + i); song.repaired++; }
      song.lines.push({ text: text, syl: syl, notes: out });
    });
    // 和弦：每小節一個；沒給或看不懂就照調性自動配
    var bars = 1 + song.lines.reduce(function (a, l) { var b = l.notes.reduce(function (s, n) { return s + n.beats; }, 0); return a + Math.ceil(b / 4); }, 0) + 1;
    var given = Array.isArray(raw.chords) ? raw.chords.map(function (c) { return chordMidis(c && (c.chord || c), keyPc); }).filter(Boolean) : [];
    var auto = autoChords(keyPc, song.scale === 'minor', bars);
    song.chords = auto.map(function (c, i) { return given.length ? given[i % given.length] : c; });
    song.chordNames = Array.isArray(raw.chords) ? raw.chords.map(function (c) { return String(c && (c.chord || c) || ''); }).slice(0, 16) : [];
    return song;
  }
  // 時間軸：前奏一小節；每句從小節頭開始；尾奏兩拍
  function timeline(song, transpose) {
    var beat = 60 / song.bpm, t = 4 * beat, ev = [], lines = [];
    song.lines.forEach(function (ln, li) {
      var start = t, total = 0;
      ln.notes.forEach(function (n, k) {
        var d = n.beats * beat;
        ev.push({ line: li, k: k, syl: ln.syl[k], start: t, dur: d, midi: n.midi + (transpose || 0) });
        t += d; total += n.beats;
      });
      var pad = Math.ceil(total / 4) * 4 - total;
      t += pad * beat;
      lines.push({ start: start, end: t, text: ln.text });
    });
    return { beat: beat, events: ev, lines: lines, total: t + 2 * beat };
  }

  // ---------- 示範歌（沒有設定 AI 時用；原創歌詞） ----------
  var DEMO = [
    { title: '晚安曲', theme: /晚安|睡|夜/, key: 'F', bpm: 72, lines: ['月光停在窗邊', '把今天輕輕收好', '你閉上眼睛的時候', '我還在這裡'] },
    { title: '雨天的門口', theme: /雨|天氣/, key: 'D', scale: 'minor', bpm: 80, lines: ['雨落在玻璃上', '像誰在小聲敲門', '我把傘留在門口', '等你回來'] },
    { title: '早安', theme: /早|打氣|加油/, key: 'G', bpm: 96, lines: ['陽光爬上枕頭', '鬧鐘還沒有響', '今天也要好好的', '我在路口等你'] },
    { title: '小小的心情', theme: /./, key: 'C', bpm: 88, lines: ['今天有一點累', '也有一點開心', '說給你聽的時候', '心就亮了'] }
  ];
  function demoSong(theme) {
    var d = DEMO.filter(function (x) { return x.theme.test(theme || ''); })[0] || DEMO[3];
    return normalize({ title: d.title, key: d.key, scale: d.scale, bpm: d.bpm, lines: d.lines.map(function (t) { return { text: t }; }) });
  }

  // ---------- AI 寫歌 ----------
  function apiFetch(path, body, method) {
    var f = window.fetch.bind(window);
    return f(path, { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  }
  function apiJson(path, body) {
    return apiFetch(path, body).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status); return j; }); });
  }
  function extractJson(t) {
    t = String(t || '').replace(/```(?:json)?/gi, '');
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  }
  function personaOf(c) {
    if (!c) return '';
    var d = c.data || {}, bits = [];
    if (d.occupation) bits.push('職業：' + d.occupation);
    if (d.persona) bits.push('個性：' + String(d.persona).slice(0, 260));
    if (d.speech && d.speech.notes) bits.push('說話方式：' + String(d.speech.notes).slice(0, 120));
    if (Array.isArray(d.likes) && d.likes.length) bits.push('喜歡：' + d.likes.slice(0, 5).join('、'));
    return bits.join('\n');
  }
  function compose(opt) {
    var c = opt.character, theme = opt.theme || '隨意', lang = (c && c.data && c.data.voice && c.data.voice.language) || 'zh-TW';
    var langName = /^ja/.test(lang) ? '日文' : /^ko/.test(lang) ? '韓文' : /^en/.test(lang) ? '英文' : /CN/.test(lang) ? '簡體中文' : '繁體中文';
    var sys = '你是作詞作曲人，替虛構角色「' + (c ? c.name : 'TA') + '」寫一首要唱給使用者聽的原創短歌。\n' +
      '規則：\n- 歌詞必須是你自己新寫的，不可以引用、改寫或模仿任何現有歌曲的歌詞。\n- 用' + langName + '，4 到 6 句，每句 5 到 10 個字，口語、溫柔、有畫面，符合角色個性；不要露骨或親密的內容。\n' +
      '- 每句的 notes 數量必須等於這句的字數（不算標點與空白；英文以詞計）。\n- midi 介於 55 到 76，用歌曲調性內的音；beats 只能是 0.5、1、1.5、2；每句最後一個音 1.5 到 3 拍。\n' +
      '- bpm 70 到 110；key 用 C、D、E、F、G、A、Bb 之一；scale 是 major 或 minor；chords 每小節一個，用這個調常見的和弦（例如 C、Am、F、G）。\n' +
      '- 只輸出一個 JSON 物件，不要其他文字。格式：{"title":"","bpm":84,"key":"C","scale":"major","chords":["C","Am","F","G"],"lines":[{"text":"","notes":[{"midi":60,"beats":1}]}]}';
    var prompt = '角色資料：\n' + (personaOf(c) || '（沒有）') + '\n\n主題：' + theme + (opt.extra ? '\n補充：' + String(opt.extra).slice(0, 200) : '') + '\n請寫歌。';
    return apiJson('/api/ai/design', { system: sys, prompt: prompt, maxTokens: 1800 }).then(function (r) {
      var j = extractJson(r && r.text);
      if (!j || !Array.isArray(j.lines) || !j.lines.length) return { song: demoSong(theme), source: 'demo', note: '這次沒有拿到 AI 寫的歌，先唱一首示範歌。設定好 AI 之後，TA 會依主題自己寫。' };
      var song = normalize(j, theme);
      if (!song.lines.length) return { song: demoSong(theme), source: 'demo', note: 'AI 寫的歌詞讀不懂，先唱一首示範歌。' };
      return { song: song, source: 'ai', note: song.repaired ? '有 ' + song.repaired + ' 句旋律對不上字數，已經自動重新譜曲。' : '' };
    }, function () {
      return { song: demoSong(theme), source: 'demo', note: '連不到 AI，先唱一首示範歌。' };
    });
  }

  // ---------- DSP：解碼、YIN 音高、TD-PSOLA ----------
  function decode(ab) {
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new Ctx(1, 1, SR);
    return new Promise(function (res, rej) {
      var p = ctx.decodeAudioData(ab.slice(0), res, rej);
      if (p && p.then) p.then(res, rej);
    }).then(function (buf) {
      var x = new Float32Array(buf.length);
      for (var ch = 0; ch < buf.numberOfChannels; ch++) { var d = buf.getChannelData(ch); for (var i = 0; i < d.length; i++) x[i] += d[i] / buf.numberOfChannels; }
      return x;
    });
  }
  // 降到 11025 Hz 再做 YIN，速度快 16 倍
  function analyze(x) {
    var D = 4, sr = SR / D, n = Math.floor(x.length / D), y = new Float32Array(n);
    for (var i = 0; i < n; i++) y[i] = (x[i * D] + x[i * D + 1] + x[i * D + 2] + x[i * D + 3]) / 4;
    var hop = Math.round(sr * 0.01), W = Math.round(sr * 0.04), tMin = Math.floor(sr / 520), tMax = Math.floor(sr / 70);
    var frames = [], peak = 0;
    for (var s = 0; s + W + tMax < n; s += hop) {
      var e = 0; for (var k = 0; k < W; k++) e += y[s + k] * y[s + k];
      var rms = Math.sqrt(e / W); peak = Math.max(peak, rms);
      // YIN：差分函數＋累積平均正規化
      var d = new Float32Array(tMax + 1), run = 0, f0 = 0, ap = 1;
      for (var tau = 1; tau <= tMax; tau++) {
        var sum = 0; for (var j = 0; j < W; j++) { var df = y[s + j] - y[s + j + tau]; sum += df * df; }
        run += sum; d[tau] = run ? sum * tau / run : 1;
      }
      // 標準 YIN：先找第一個低於門檻的谷；找不到就用全域最小值（夠低才算有聲）
      var pick = -1, gmin = 9, gi = -1;
      for (var t2 = tMin; t2 < tMax; t2++) {
        if (d[t2] < gmin) { gmin = d[t2]; gi = t2; }
        if (pick < 0 && d[t2] < 0.2 && d[t2] <= d[t2 + 1]) { pick = t2; break; }
      }
      if (pick < 0 && gi > 0 && gmin < 0.35) pick = gi;
      if (pick > 0) {
        var a = d[pick - 1], b = d[pick], c = d[pick + 1], den = a - 2 * b + c, off = den ? 0.5 * (a - c) / den : 0;
        f0 = sr / (pick + clamp(off, -1, 1)); ap = b;
      }
      frames.push({ t: s * D, rms: rms, f0: f0, ap: ap });
    }
    var gate = peak * 0.08, start = -1, end = -1, vs = -1, ve = -1, f0s = [];
    frames.forEach(function (f, i) {
      if (f.rms > gate) { if (start < 0) start = i; end = i; }
      f.voiced = f.f0 > 0 && f.rms > gate * 1.5;
      if (f.voiced) { if (vs < 0) vs = i; ve = i; f0s.push(f.f0); }
    });
    f0s.sort(function (p, q) { return p - q; });
    var med = f0s.length ? f0s[Math.floor(f0s.length / 2)] : 0;
    // 異常值（八度跳）換成中位數
    frames.forEach(function (f) { if (f.voiced && (f.f0 > med * 1.6 || f.f0 < med / 1.6)) f.f0 = med; });
    var hopS = hop * D;
    return {
      frames: frames, hop: hopS, median: med,
      s0: start < 0 ? 0 : frames[start].t, s1: end < 0 ? x.length : Math.min(x.length, frames[end].t + W * D),
      vs: vs < 0 ? -1 : frames[vs].t, ve: ve < 0 ? -1 : Math.min(x.length, frames[ve].t + W * D)
    };
  }
  function f0At(info, sample) {
    var fr = info.frames, i = clamp(Math.round(sample / info.hop), 0, fr.length - 1);
    var f = fr[i] && fr[i].voiced ? fr[i].f0 : info.median;
    return f || info.median || 200;
  }
  function argmaxAbs(x, a, b) { a = Math.max(0, Math.floor(a)); b = Math.min(x.length - 1, Math.ceil(b)); var m = a, v = -1; for (var i = a; i <= b; i++) { var q = Math.abs(x[i]); if (q > v) { v = q; m = i; } } return m; }
  // TD-PSOLA：在有聲段標出每個聲門週期，依目標音高重新排列 grain（保留音色與咬字），同時伸縮長度
  function psola(x, info, outLen, tgtHz) {
    var vs = info.vs, ve = info.ve, ep = [];
    var T = SR / f0At(info, vs), m = argmaxAbs(x, vs, vs + T);
    ep.push(m);
    for (var guard = 0; guard < 4000; guard++) {
      T = SR / f0At(info, m);
      var c = m + T; if (c >= ve - 2) break;
      var nm = argmaxAbs(x, c - 0.2 * T, c + 0.2 * T);
      if (nm <= m + 0.5 * T) nm = Math.round(c);
      m = nm; ep.push(m);
    }
    var out = new Float32Array(outLen), ws = new Float32Array(outLen), k = 0, t = 0;
    while (t < outLen) {
      var src = vs + (t / outLen) * (ve - vs);
      while (k < ep.length - 1 && Math.abs(ep[k + 1] - src) < Math.abs(ep[k] - src)) k++;
      var e = ep[k], P = Math.max(16, Math.round(SR / f0At(info, e))), L = P;
      var center = Math.round(t);
      for (var j = -L; j < L; j++) {
        var si = e + j, oi = center + j;
        if (si < 0 || si >= x.length || oi < 0 || oi >= outLen) continue;
        var w = 0.5 - 0.5 * Math.cos(Math.PI * (j + L) / L);
        out[oi] += x[si] * w; ws[oi] += w;
      }
      t += SR / tgtHz(t);
    }
    for (var i = 0; i < outLen; i++) out[i] = ws[i] > 0.15 ? out[i] / ws[i] : out[i];
    return out;
  }
  function rmsOf(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, a.length)); }
  // 一個字唱一個音：子音照原樣，母音段變調伸縮，加上滑音、顫音與包絡
  function singSyllable(x, info, ev, prevMidi) {
    var dur = Math.max(0.12, ev.dur * 0.96), n = Math.round(dur * SR);
    var target = hz(ev.midi), prev = prevMidi ? hz(prevMidi) : target;
    if (info.vs < 0 || info.ve - info.vs < SR * 0.03) {
      // 沒有有聲段（例如氣音）：直接放原音，淡出
      var raw = x.subarray(info.s0, Math.min(info.s1, info.s0 + n)), o = new Float32Array(n);
      o.set(raw); fade(o, 0.01, 0.05); return o;
    }
    var onset = x.subarray(Math.max(info.s0, info.vs - Math.round(0.14 * SR)), info.vs);
    var vLen = Math.max(Math.round(0.06 * SR), n - onset.length);
    var vib = function (tSec) { var depth = tSec < 0.26 ? 0 : Math.min(28, (tSec - 0.26) * 90); return depth * Math.sin(2 * Math.PI * 5.4 * tSec); };
    var tgt = function (ts) {
      var sec = ts / SR, glide = Math.min(1, sec / 0.06), base = prev * Math.pow(target / prev, glide);
      return base * Math.pow(2, vib(sec) / 1200);
    };
    var voiced = psola(x, info, vLen, tgt);
    var r = rmsOf(voiced); if (r > 1e-4) { var g = 0.2 / r; for (var i = 0; i < voiced.length; i++) voiced[i] *= g; }
    var on = new Float32Array(onset.length), ro = rmsOf(onset), go = ro > 1e-4 ? Math.min(1.6, 0.14 / ro) : 1;
    for (var j = 0; j < onset.length; j++) on[j] = onset[j] * go;
    var outA = new Float32Array(on.length + voiced.length);
    outA.set(on, 0); outA.set(voiced, on.length);
    // 子音與母音之間 6ms 交叉淡化
    var xf = Math.min(on.length, Math.round(0.006 * SR));
    for (var q = 0; q < xf; q++) { var a = q / xf; outA[on.length - xf + q] = on[on.length - xf + q] * (1 - a) + voiced[q] * a; }
    fade(outA, 0.008, 0.06);
    return outA;
  }
  function fade(a, inS, outS) {
    var ni = Math.min(a.length, Math.round(inS * SR)), no = Math.min(a.length, Math.round(outS * SR));
    for (var i = 0; i < ni; i++) a[i] *= i / ni;
    for (var j = 0; j < no; j++) a[a.length - 1 - j] *= j / no;
  }

  // ---------- 伴奏與殘響 ----------
  function impulse(ctx, sec) {
    var n = Math.round(sec * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = b.getChannelData(ch), r = rng(7 + ch); for (var i = 0; i < n; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
    return b;
  }
  function accompaniment(ctx, song, tl, bus) {
    var beat = tl.beat, bars = Math.ceil(tl.total / (4 * beat));
    var keyPc = KEY_PC[song.key], tm = tl.total;
    for (var b = 0; b < bars; b++) {
      var ch = song.chords[b % song.chords.length], t0 = b * 4 * beat;
      if (t0 >= tm) break;
      var last = t0 + 4 * beat >= tm - 0.01;
      // 鋪底：三個三角波，慢起慢收
      ch.tones.forEach(function (pc, i) {
        var m = 52 + ((pc - 52 % 12 + 24) % 12) + (i === 0 ? 0 : 0); var f = hz(m < 52 ? m + 12 : m);
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = (i - 1) * 4;
        var end = t0 + 4 * beat + (last ? 1.6 : 0.25);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.045, t0 + 0.4); g.gain.setValueAtTime(0.045, end - 0.35); g.gain.linearRampToValueAtTime(0, end);
        o.connect(g); g.connect(bus.pad); o.start(t0); o.stop(end + 0.05);
      });
      // 低音：第 1、3 拍
      [0, 2].forEach(function (bt) {
        var t = t0 + bt * beat; if (t >= tm) return;
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        var root = 36 + ((ch.root - 36 % 12 + 24) % 12); o.frequency.value = hz(root < 38 ? root + 12 : root);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + beat * 1.8);
        o.connect(g); g.connect(bus.dry); o.start(t); o.stop(t + beat * 1.9);
      });
      // 鋼琴分解和弦：每半拍一個音
      var pat = [0, 1, 2, 1, 0 + 3, 1, 2, 1];
      for (var s = 0; s < 8; s++) {
        var t = t0 + s * beat / 2; if (t >= tm - beat * 0.5 && !last) break;
        if (last && s > 0) break;
        var idx = pat[s], pc = ch.tones[idx % 3], m = 60 + ((pc - 60 % 12 + 24) % 12) + (idx >= 3 ? 12 : 0);
        piano(ctx, bus.piano, hz(m), t, last ? 2.4 : 1.1, last ? 0.16 : 0.11);
        if (last) { piano(ctx, bus.piano, hz(m + 4 - (ch.tones[1] - ch.tones[0] === 3 ? 1 : 0)), t, 2.4, 0.1); piano(ctx, bus.piano, hz(m + 7), t, 2.4, 0.1); }
      }
    }
    return keyPc;
  }
  function piano(ctx, out, f, t, len, vel) {
    var g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    [1, 2, 3].forEach(function (h, i) { var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * h; var gg = ctx.createGain(); gg.gain.value = [1, 0.32, 0.12][i]; o.connect(gg); gg.connect(g); o.start(t); o.stop(t + len + 0.05); });
    g.connect(out);
  }

  // ---------- 哼唱合成（不需要任何金鑰） ----------
  var VOWELS = { a: [[800, 1], [1150, 0.5], [2900, 0.25]], o: [[450, 1], [800, 0.45], [2830, 0.18]], u: [[350, 1], [600, 0.3], [2700, 0.1]] };
  var GLOTTAL = null;
  function hum(ctx, tl, bus) {
    if (!GLOTTAL) {
      var N = 48, re = new Float32Array(N + 1), im = new Float32Array(N + 1);
      for (var h = 1; h <= N; h++) im[h] = Math.pow(h, -1.25) * (h % 2 ? 1 : 0.8);
      GLOTTAL = { re: re, im: im };
    }
    var wave = ctx.createPeriodicWave(GLOTTAL.re, GLOTTAL.im);
    var prev = null;
    tl.events.forEach(function (ev, i) {
      var t = ev.start, d = Math.max(0.12, ev.dur * 0.95), f = hz(ev.midi);
      var lastOfLine = !tl.events[i + 1] || tl.events[i + 1].line !== ev.line;
      var vw = VOWELS[lastOfLine ? 'o' : 'a'];
      var o = ctx.createOscillator(); o.setPeriodicWave(wave);
      o.frequency.setValueAtTime(prev || f, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      if (d > 0.45) { var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0, t + 0.25); lg.gain.linearRampToValueAtTime(22, t + Math.min(d, 0.7)); lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(t + d + 0.05); }
      var env = ctx.createGain(); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.5, t + 0.05); env.gain.setValueAtTime(0.5, t + d - 0.08); env.gain.linearRampToValueAtTime(0, t + d);
      // 「l」的起音：第一共振峰從低處滑上來
      vw.forEach(function (fm, k) {
        var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = fm[0] / 90;
        bp.frequency.setValueAtTime(k === 0 ? fm[0] * 0.55 : fm[0], t); bp.frequency.linearRampToValueAtTime(fm[0], t + 0.05);
        var g = ctx.createGain(); g.gain.value = fm[1] * 2.2;
        o.connect(bp); bp.connect(g); g.connect(env);
      });
      env.connect(bus.voice); o.start(t); o.stop(t + d + 0.05);
      prev = f;
    });
  }

  // ---------- 合成整首 ----------
  function ttsBuf(charId, text, voice) {
    return apiFetch('/api/tts', { text: text, characterId: charId, voice: voice || undefined }).then(function (r) {
      if (r.status !== 200) return null;
      return r.arrayBuffer();
    }).catch(function () { return null; });
  }
  function pool(items, n, fn) {
    var i = 0, out = new Array(items.length);
    function next() { if (i >= items.length) return Promise.resolve(); var k = i++; return fn(items[k], k).then(function (v) { out[k] = v; return next(); }); }
    var ws = []; for (var w = 0; w < Math.min(n, items.length); w++) ws.push(next());
    return Promise.all(ws).then(function () { return out; });
  }
  function render(song, opt) {
    opt = opt || {};
    var prog = opt.onProgress || function () {};
    var v = opt.voice || { provider: 'browser' }, cloud = v.provider && v.provider !== 'browser' && opt.characterId;
    var stage = cloud ? (function () {
      var uniq = []; song.lines.forEach(function (l) { l.syl.forEach(function (s) { if (uniq.indexOf(s) < 0) uniq.push(s); }); });
      var done = 0;
      prog({ step: 'record', done: 0, total: uniq.length });
      return pool(uniq, 4, function (s) {
        if (opt.cancelled && opt.cancelled()) return Promise.resolve(null);
        return ttsBuf(opt.characterId, s, null).then(function (ab) {
          if (!ab) return null;
          return decode(ab).then(function (x) { return { x: x, info: analyze(x) }; }, function () { return null; });
        }).then(function (r) { done++; prog({ step: 'record', done: done, total: uniq.length }); return r; });
      }).then(function (res) {
        var map = {}, ok = 0, f0s = [];
        uniq.forEach(function (s, i) { if (res[i]) { map[s] = res[i]; ok++; if (res[i].info.median) f0s.push(res[i].info.median); } });
        if (ok < uniq.length * 0.7) return { mode: 'hum', warn: '雲端語音有 ' + (uniq.length - ok) + ' 個字沒有生成成功，改唱哼唱版。' };
        f0s.sort(function (a, b) { return a - b; });
        return { mode: 'voice', map: map, voiceMid: f0s.length ? 69 + 12 * Math.log2(f0s[Math.floor(f0s.length / 2)] / 440) : 60 };
      });
    })() : Promise.resolve({ mode: 'hum', warn: '' });
    return stage.then(function (st) {
      if (opt.cancelled && opt.cancelled()) throw new Error('cancelled');
      prog({ step: 'mix' });
      // 移調：只移八度（保留調性），讓旋律中心落在角色自然音高附近（高 2 個半音最好聽）
      var mids = []; song.lines.forEach(function (l) { l.notes.forEach(function (n) { mids.push(n.midi); }); });
      mids.sort(function (a, b) { return a - b; });
      var melMid = mids[Math.floor(mids.length / 2)] || 64, transpose = 0;
      if (st.mode === 'voice') {
        var best = 99; for (var k = -2; k <= 1; k++) { var d = Math.abs(melMid + 12 * k - (st.voiceMid + 2)); if (d < best) { best = d; transpose = 12 * k; } }
      }
      var tl = timeline(song, transpose);
      var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var len = Math.ceil((tl.total + 2.6) * SR), ctx = new Ctx(2, len, SR);
      var master = ctx.createDynamicsCompressor(); master.threshold.value = -16; master.ratio.value = 3; master.connect(ctx.destination);
      var verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 2.4); var wet = ctx.createGain(); wet.gain.value = 0.28; verb.connect(wet); wet.connect(master);
      var dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
      var voiceBus = ctx.createGain(); voiceBus.gain.value = st.mode === 'voice' ? 0.95 : 0.55; voiceBus.connect(dry); voiceBus.connect(verb);
      var pad = ctx.createBiquadFilter(); pad.type = 'lowpass'; pad.frequency.value = 1500; pad.connect(dry); pad.connect(verb);
      var pianoBus = ctx.createGain(); pianoBus.gain.value = 0.9; pianoBus.connect(dry); pianoBus.connect(verb);
      accompaniment(ctx, song, tl, { pad: pad, piano: pianoBus, dry: dry });
      if (st.mode === 'voice') {
        var vlen = Math.ceil((tl.total + 1) * SR), vtrack = new Float32Array(vlen), prev = null;
        tl.events.forEach(function (ev) {
          var src = st.map[ev.syl];
          if (!src) { prev = ev.midi; return; }
          var seg = singSyllable(src.x, src.info, ev, prev), at = Math.round(ev.start * SR);
          for (var i = 0; i < seg.length && at + i < vlen; i++) vtrack[at + i] += seg[i];
          prev = ev.midi;
        });
        var vb = ctx.createBuffer(1, vlen, SR); vb.getChannelData(0).set(vtrack);
        var vs = ctx.createBufferSource(); vs.buffer = vb; vs.connect(voiceBus); vs.start(0);
      } else hum(ctx, tl, { voice: voiceBus });
      var p = ctx.startRendering();
      var done = p && p.then ? p : new Promise(function (res) { ctx.oncomplete = function (e) { res(e.renderedBuffer); }; });
      return done.then(function (buf) { return { buffer: buf, timeline: tl, mode: st.mode, warn: st.warn || '' }; });
    });
  }
  function wav(buf) {
    var ch = buf.numberOfChannels, n = buf.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
    function str(o, s) { for (var i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
    out.setUint16(22, ch, true); out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
    str(36, 'data'); out.setUint32(40, n * ch * 2, true);
    var data = []; for (var c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    var o = 44, peak = 0; for (var c2 = 0; c2 < ch; c2++) for (var i = 0; i < n; i++) peak = Math.max(peak, Math.abs(data[c2][i]));
    var g = peak > 0.98 ? 0.98 / peak : 1;
    for (var j = 0; j < n; j++) for (var c3 = 0; c3 < ch; c3++) { var s = clamp(data[c3][j] * g, -1, 1); out.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return new Blob([out], { type: 'audio/wav' });
  }
  function lrc(tl) {
    return tl.lines.map(function (l) { var m = Math.floor(l.start / 60), s = (l.start - m * 60).toFixed(2); return '[' + String(m).padStart(2, '0') + ':' + (s.length < 5 ? '0' + s : s) + ']' + l.text; }).join('\n');
  }

  // ---------- 歌本（這台裝置） ----------
  var DBN = 'warmth-sing', STN = 'songs';
  function db() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STN, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function dbAll(charId) { return db().then(function (d) { return new Promise(function (res) { var q = d.transaction(STN).objectStore(STN).getAll(); q.onsuccess = function () { res((q.result || []).filter(function (s) { return !charId || s.characterId === charId; }).sort(function (a, b) { return b.createdAt - a.createdAt; })); }; q.onerror = function () { res([]); }; }); }).catch(function () { return []; }); }
  function dbPut(o) { return db().then(function (d) { return new Promise(function (res, rej) { var q = d.transaction(STN, 'readwrite').objectStore(STN).put(o); q.onsuccess = function () { res(o); }; q.onerror = function () { rej(q.error); }; }); }); }
  function dbDel(id) { return db().then(function (d) { return new Promise(function (res) { var q = d.transaction(STN, 'readwrite').objectStore(STN).delete(id); q.onsuccess = q.onerror = function () { res(); }; }); }); }

  // ---------- 播放器介面 ----------
  var THEMES = [['晚安曲', '晚安曲'], ['今天的心情', '今天的心情'], ['關於我們', '關於我們之間的小事（溫柔、不露骨）'], ['下雨天', '下雨天'], ['打氣歌', '替使用者打氣'], ['隨便唱', '隨意，你想唱什麼都可以']];
  var S = null;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function stopAudio() {
    if (!S) return;
    try { if (S.src) { S.src.onended = null; S.src.stop(); } } catch (e) { /* 略過 */ }
    S.src = null; S.playing = false;
    cancelAnimationFrame(S.raf);
  }
  function close() {
    if (!S) return;
    stopAudio(); S.cancel = true;
    var root = S.root; S = null;
    root.classList.add('out');
    setTimeout(function () { root.remove(); }, 320);
    document.removeEventListener('keydown', onKey, true);
  }
  function onKey(e) { if (e.key === 'Escape' && S) { e.preventDefault(); close(); } }
  function avatarHtml(c) { var n = String(c && c.name || '?').slice(0, 1); return '<span class="yws-av">' + (c && c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>'; }
  function head() {
    var c = S.c;
    return '<header class="yws-head">' + avatarHtml(c) + '<div class="yws-who"><small>SUNG FOR YOU</small><b>' + esc(c ? c.name : 'TA') + ' 為你唱</b></div>' +
      '<button type="button" class="yws-x" data-y="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>';
  }
  function draw() {
    if (!S) return;
    var h = head(), st = S.state;
    if (st === 'pick') {
      h += '<div class="yws-body"><p class="yws-lead">想聽 TA 唱什麼？TA 會寫一首新的短歌，用' + (S.cloud ? '<b>自己的聲音</b>' : '<b>哼唱</b>') + '唱給你聽。</p>' +
        '<div class="yws-chips" role="group" aria-label="主題">' + THEMES.map(function (t, i) { return '<button type="button" class="yws-chip" data-y="theme" data-i="' + i + '" aria-pressed="' + (S.themeI === i) + '">' + esc(t[0]) + '</button>'; }).join('') + '</div>' +
        '<label class="yws-fld"><span>想補充的話（選填）</span><input type="text" maxlength="60" data-y="extra" placeholder="例如：今天考試考完了" value="' + esc(S.extra || '') + '"></label>' +
        (S.cloud ? '' : '<p class="yws-note">TA 目前用瀏覽器朗讀，唱出來會是「哼唱版」。到「設定 → 語音」替 TA 選雲端聲音，就能聽 TA 用自己的聲音唱。</p>') +
        '<button type="button" class="yws-go" data-y="go">請 TA 唱</button>';
      if (S.lib && S.lib.length) h += '<h4 class="yws-sub">TA 唱過的歌<em>' + S.lib.length + '</em></h4><div class="yws-lib">' + S.lib.slice(0, 12).map(function (s) {
        return '<button type="button" class="yws-libi" data-y="replay" data-id="' + esc(s.id) + '"><b>' + esc(s.title) + '</b><span>' + (s.mode === 'voice' ? 'TA 的聲音' : '哼唱版') + ' · ' + new Date(s.createdAt).toLocaleDateString() + '</span></button>';
      }).join('') + '</div>';
      h += '</div>';
    } else if (st === 'make') {
      var p = S.prog || {}, label = p.step === 'record' ? '錄音中 ' + (p.done || 0) + ' / ' + (p.total || 0) : p.step === 'mix' ? '混音中…' : 'TA 在想歌詞與旋律…';
      var pct = p.step === 'record' && p.total ? Math.round(20 + 65 * p.done / p.total) : p.step === 'mix' ? 92 : 10;
      h += '<div class="yws-body yws-make"><div class="yws-orb" aria-hidden="true"><i></i><i></i><i></i></div><p class="yws-step" role="status">' + esc(label) + '</p>' +
        '<div class="yws-bar"><i style="width:' + pct + '%"></i></div>' + (S.song ? '<p class="yws-title-s">《' + esc(S.song.title) + '》</p>' : '') +
        '<button type="button" class="yws-ghost" data-y="cancel">取消</button></div>';
    } else if (st === 'play') {
      var tl = S.res.timeline;
      h += '<div class="yws-body yws-stage"><p class="yws-title">《' + esc(S.song.title) + '》</p>' +
        '<p class="yws-tags"><span class="' + (S.res.mode === 'voice' ? 'v' : 'h') + '">' + (S.res.mode === 'voice' ? 'TA 的聲音' : '哼唱版') + '</span><span>' + esc(S.song.key + (S.song.scale === 'minor' ? 'm' : '')) + ' · ' + S.song.bpm + ' BPM</span>' + (S.source === 'demo' ? '<span>示範歌</span>' : '<span>原創</span>') + '</p>' +
        (S.note || S.res.warn ? '<p class="yws-note">' + esc([S.res.warn, S.note].filter(Boolean).join(' ')) + '</p>' : '') +
        '<canvas class="yws-viz" width="640" height="96" aria-hidden="true"></canvas>' +
        '<div class="yws-lyr" aria-live="off">' + tl.lines.map(function (l, i) {
          return '<p class="yws-ln" data-ln="' + i + '">' + S.song.lines[i].syl.map(function (s, k) { return '<span data-k="' + k + '">' + esc(s) + '</span>'; }).join('') + '</p>';
        }).join('') + '</div>' +
        '<div class="yws-time"><span data-y="cur">0:00</span><div class="yws-prog"><i></i></div><span>' + fmt(tl.total) + '</span></div>' +
        '<div class="yws-ctl"><button type="button" class="yws-ghost" data-y="again">換一首</button><button type="button" class="yws-play" data-y="toggle" aria-label="播放或暫停">' + (S.playing ? '❚❚' : '▶') + '</button><button type="button" class="yws-ghost" data-y="save"' + (S.saved ? ' disabled' : '') + '>' + (S.saved ? '已存進歌單' : '存進歌單') + '</button></div></div>';
    } else if (st === 'error') {
      h += '<div class="yws-body"><p class="yws-lead">' + esc(S.err || '沒有唱成功') + '</p><button type="button" class="yws-go" data-y="again">再試一次</button></div>';
    }
    S.card.innerHTML = h;
    if (st === 'play') { S.canvas = S.card.querySelector('.yws-viz'); paint(); }
  }
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function ctxLive() {
    if (!S.actx) { var AC = window.AudioContext || window.webkitAudioContext; S.actx = new AC(); S.an = S.actx.createAnalyser(); S.an.fftSize = 256; S.an.connect(S.actx.destination); S.fd = new Uint8Array(S.an.frequencyBinCount); }
    if (S.actx.state !== 'running') S.actx.resume().catch(function () {});
    return S.actx;
  }
  function play(from) {
    if (!S || !S.res) return;
    stopAudio();
    try { if (window.__ywAudio && window.__ywAudio.audioEl) window.__ywAudio.audioEl.pause(); } catch (e) { /* 略過 */ }
    var ctx = ctxLive(), src = ctx.createBufferSource();
    src.buffer = S.res.buffer; src.connect(S.an);
    S.off = from || 0; S.t0 = ctx.currentTime - S.off; src.start(0, S.off);
    src.onended = function () { if (S && S.src === src) { S.playing = false; S.off = 0; var b = S.card.querySelector('[data-y="toggle"]'); if (b) b.textContent = '▶'; } };
    S.src = src; S.playing = true;
    var b = S.card.querySelector('[data-y="toggle"]'); if (b) b.textContent = '❚❚';
    tick();
  }
  function tick() {
    if (!S || !S.playing) return;
    var t = S.actx.currentTime - S.t0, tl = S.res.timeline;
    var cur = S.card.querySelector('[data-y="cur"]'); if (cur) cur.textContent = fmt(t);
    var pg = S.card.querySelector('.yws-prog i'); if (pg) pg.style.width = Math.min(100, 100 * t / tl.total) + '%';
    var li = -1; tl.lines.forEach(function (l, i) { if (t >= l.start - 0.35) li = i; });
    if (li !== S.li) {
      S.li = li;
      S.card.querySelectorAll('.yws-ln').forEach(function (p, i) { p.classList.toggle('on', i === li); p.classList.toggle('past', i < li); });
      // 只捲歌詞框本身（scrollIntoView 會連外層的抽屜一起捲）
      var on = S.card.querySelector('.yws-ln.on'), box = S.card.querySelector('.yws-lyr');
      if (on && box) { var y = on.offsetTop - box.clientHeight / 2 + on.offsetHeight / 2; if (box.scrollTo && !REDUCED) box.scrollTo({ top: y, behavior: 'smooth' }); else box.scrollTop = y; }
    }
    tl.events.forEach(function (ev) {
      if (ev.line !== li) return;
      var sp = S.card.querySelector('.yws-ln[data-ln="' + li + '"] span[data-k="' + ev.k + '"]');
      if (sp) { var f = clamp((t - ev.start) / Math.max(0.12, Math.min(ev.dur, 0.45)), 0, 1); sp.style.setProperty('--f', (f * 100).toFixed(1) + '%'); sp.classList.toggle('sing', t >= ev.start && t < ev.start + ev.dur); }
    });
    paint();
    S.raf = requestAnimationFrame(tick);
  }
  function paint() {
    var cv = S && S.canvas; if (!cv) return;
    var g = cv.getContext('2d'), w = cv.width, hh = cv.height; g.clearRect(0, 0, w, hh);
    var n = 48, data = null;
    if (S.playing && S.an) { S.an.getByteFrequencyData(S.fd); data = S.fd; }
    for (var i = 0; i < n; i++) {
      var v = data ? data[Math.floor(i * data.length / n * 0.7)] / 255 : 0.06;
      var bh = Math.max(3, v * hh * 0.9), x = i * (w / n) + 2;
      var grd = g.createLinearGradient(0, hh, 0, hh - bh); grd.addColorStop(0, 'rgba(143,184,255,.85)'); grd.addColorStop(1, 'rgba(255,159,207,.85)');
      g.fillStyle = grd; g.fillRect(x, (hh - bh) / 2, w / n - 4, bh);
    }
  }
  function start() {
    if (!S) return;
    var th = THEMES[S.themeI] || THEMES[5];
    S.state = 'make'; S.prog = {}; S.song = null; S.saved = false; S.cancel = false; draw();
    var me = S;
    compose({ character: S.c, theme: th[1], extra: S.extra }).then(function (r) {
      if (S !== me || me.cancel) return null;
      me.song = r.song; me.source = r.source; me.note = r.note; draw();
      return render(r.song, { characterId: me.c && me.c.id, voice: me.voice, cancelled: function () { return S !== me || me.cancel; }, onProgress: function (p) { if (S === me) { me.prog = p; draw(); } } });
    }).then(function (res) {
      if (!res || S !== me || me.cancel) return;
      me.res = res; me.state = 'play'; me.li = -2; draw(); play(0);
      dbPut({ id: 'song_' + Date.now().toString(36), characterId: me.c && me.c.id, title: me.song.title, song: me.song, mode: res.mode, source: me.source, createdAt: Date.now(), blob: wav(res.buffer) })
        .then(function (o) { me.libId = o.id; return dbAll(me.c && me.c.id); }).then(function (l) { if (S === me) me.lib = l; }).catch(function () {});
    }).catch(function (e) {
      if (S !== me || me.cancel) return;
      me.state = 'error'; me.err = '這次沒有唱成功：' + (e && e.message ? e.message : '請再試一次'); draw();
    });
  }
  function replay(id) {
    var item = (S.lib || []).filter(function (s) { return s.id === id; })[0]; if (!item) return;
    S.song = item.song; S.source = item.source; S.note = ''; S.saved = false;
    S.state = 'make'; S.prog = { step: 'mix' }; draw();
    var me = S;
    item.blob.arrayBuffer().then(decodeStereo).then(function (buf) {
      if (S !== me) return;
      var transpose = 0; // 時間軸只用來對歌詞，八度不影響時間
      me.res = { buffer: buf, timeline: timeline(item.song, transpose), mode: item.mode, warn: '' };
      me.state = 'play'; me.li = -2; draw(); play(0);
    }).catch(function () { if (S === me) { me.state = 'error'; me.err = '這首歌讀不出來了'; draw(); } });
  }
  function decodeStereo(ab) {
    var ctx = ctxLive();
    return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
  }
  function saveToPlaylist() {
    var A = window.__ywAudio;
    if (!A || typeof A.saveSongTrack !== 'function') { toast('找不到歌單（一起聽）'); return; }
    var tl = S.res.timeline, c = S.c;
    A.saveSongTrack({ name: S.song.title, artist: (c ? c.name : 'TA') + (S.res.mode === 'voice' ? ' 演唱' : ' 哼唱'), blob: wav(S.res.buffer), lyricsText: lrc(tl), duration: tl.total, characterId: c && c.id })
      .then(function () { S.saved = true; draw(); toast('已存進「一起聽」的私人歌單'); }, function (e) { toast('沒有存成功：' + (e && e.message || '')); });
  }
  function toast(t) {
    if (!S) return;
    var n = S.root.querySelector('.yws-toast'); if (!n) { n = el('div', 'yws-toast'); n.setAttribute('role', 'status'); S.root.appendChild(n); }
    n.textContent = t; n.classList.add('on'); clearTimeout(S.toastT); S.toastT = setTimeout(function () { n.classList.remove('on'); }, 2600);
  }
  function onClick(e) {
    if (!S) return;
    if (e.target === S.root) { close(); return; }
    var b = e.target.closest && e.target.closest('[data-y]'); if (!b) return;
    var y = b.getAttribute('data-y');
    try { if (window.YWAudioUnlock) window.YWAudioUnlock(); } catch (er) { /* 略過 */ }
    if (y === 'close') close();
    else if (y === 'theme') { S.themeI = +b.getAttribute('data-i'); draw(); }
    else if (y === 'go') { ctxLive(); start(); }
    else if (y === 'cancel') { S.cancel = true; S.state = 'pick'; draw(); }
    else if (y === 'again') { stopAudio(); S.state = 'pick'; dbAll(S.c && S.c.id).then(function (l) { if (S) { S.lib = l; draw(); } }); draw(); }
    else if (y === 'toggle') { if (S.playing) { S.off = S.actx.currentTime - S.t0; stopAudio(); b.textContent = '▶'; } else play(S.off && S.off < S.res.timeline.total ? S.off : 0); }
    else if (y === 'save') saveToPlaylist();
    else if (y === 'replay') { ctxLive(); replay(b.getAttribute('data-id')); }
  }
  function onInput(e) { if (S && e.target.matches('[data-y="extra"]')) S.extra = e.target.value; }

  function open(opt) {
    opt = opt || {};
    if (S) close();
    var root = el('div', 'yws-root'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'TA 為你唱');
    var card = el('div', 'yws-card'); root.appendChild(card);
    document.body.appendChild(root);
    S = { root: root, card: card, state: 'pick', themeI: 0, c: null, voice: { provider: 'browser' }, cloud: false, lib: [] };
    root.addEventListener('click', onClick); root.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey, true);
    card.innerHTML = '<p class="yws-lead" style="padding:40px 0;text-align:center">讀取中…</p>';
    var me = S;
    var pc = opt.characterId ? apiJson('/api/characters/' + encodeURIComponent(opt.characterId)).catch(function () { return null; }) : Promise.resolve(null);
    pc.then(function (c) {
      if (S !== me) return;
      me.c = c;
      me.voice = Object.assign({ provider: 'browser' }, c && c.data && c.data.voice || {});
      me.cloud = me.voice.provider && me.voice.provider !== 'browser';
      return dbAll(c && c.id).then(function (l) { me.lib = l; });
    }).then(function () { if (S === me) { draw(); if (opt.autoTheme != null) { me.themeI = opt.autoTheme; ctxLive(); start(); } } });
  }

  window.YWSing = { open: open, close: close, compose: compose, render: render, normalize: normalize, timeline: timeline, syllables: syllables, wav: wav, _analyze: analyze, _psola: psola };
})();
