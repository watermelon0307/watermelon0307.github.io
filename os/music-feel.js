/* 餘溫 WARMTH · 聽得出節奏（os/music-feel.js；window.WarmthFeel，音樂頁載入）
   把「這台裝置上讀得到音檔」的歌量一次：速度、響度與起伏、聲音偏亮或偏暗，寫成一兩句話，一起聽時交給 TA。
   · 只量本機的歌（os/music-local.js 的音檔）。串流的歌（網易雲、Spotify…）讀不到檔案，就照實說量不出來，不猜。
   · 用 OfflineAudioContext 把檔案另外解一份來算，不碰正在播的 <audio>（接進 Web Audio 會讓 iPhone 沒聲音）。
   · 音檔不離開這台裝置；送給 AI 的只有那一兩句文字，而且你可以關掉（localStorage「warmth.music.feel」＝off）。
   · 量過的結果記在 warmth.local.musicfeel.v1（只屬於這台裝置）。
   計算的部分是純函式，tools/music-test/unit.mjs 直接拿合成的波形驗。 */
(function (root) {
  'use strict';
  var KEY = 'warmth.music.feel', CACHE = 'warmth.local.musicfeel.v1', MAX_BYTES = 60 * 1048576;

  /** samples：單聲道 Float32Array；回 { dur, bpm, beat, db, range, low, high, secs:[相對響度 0~1 ×24], peakAt } */
  function analyze(x, sr) {
    var n = x.length, hop = Math.max(64, Math.round(sr / 86)), frames = Math.floor(n / hop);
    if (frames < 86) return null;
    var aL = 1 - Math.exp(-2 * Math.PI * 200 / sr), aH = 1 - Math.exp(-2 * Math.PI * 2000 / sr), l1 = 0, l2 = 0, h1 = 0;
    var env = new Float32Array(frames), on = new Float32Array(frames), eL = 0, eH = 0, eA = 0, pl = 0, pm = 0, ph = 0, f, i, s, k = 0;
    for (f = 0; f < frames; f++) {
      var a = 0, b = 0, c = 0;
      for (i = 0; i < hop; i++) {
        s = x[k++]; l1 += aL * (s - l1); l2 += aL * (l1 - l2); h1 += aH * (s - h1);
        var hi = s - h1; a += s * s; b += l2 * l2; c += hi * hi;
      }
      a /= hop; b /= hop; c /= hop; eA += a; eL += b; eH += c; env[f] = a;
      // 起音：低、全、高三段的對數能量往上跳多少（平方壓縮後，安靜與大聲的歌都量得到）
      var g = function (v) { return Math.log(1 + 1e4 * v); }, A = g(a), B = g(b), C = g(c);
      on[f] = f ? Math.max(0, A - pm) + Math.max(0, B - pl) + 0.6 * Math.max(0, C - ph) : 0; pm = A; pl = B; ph = C;
    }
    var fps = sr / hop, avg = eA / frames, db = 10 * Math.log10(avg + 1e-12);
    if (db < -65) return { dur: n / sr, silent: true };
    // 每拍：取中間最多 90 秒，起音曲線去平均後做自相關（50~190 拍），偏好人會打拍子的 70~150
    var m = Math.min(frames, Math.round(90 * fps)), o = Math.floor((frames - m) / 2), mean = 0;
    for (i = 0; i < m; i++) mean += on[o + i]; mean /= m;
    var d = new Float32Array(m), e0 = 0; for (i = 0; i < m; i++) { d[i] = on[o + i] - mean; e0 += d[i] * d[i]; }
    var lo = Math.floor(fps * 60 / 190), hiL = Math.ceil(fps * 60 / 50), ac = [], best = 0, bs = -1;
    function corr(L) { var t = 0; for (var j = 0; j + L < m; j++) t += d[j] * d[j + L]; return t / (e0 || 1) * (m / (m - L)); }
    for (i = lo - 1; i <= hiL + 1; i++) ac[i] = i > 0 && i < m ? corr(i) : 0;
    for (i = lo; i <= hiL; i++) {
      var bpm = fps * 60 / i, w = Math.exp(-0.5 * Math.pow(Math.log(bpm / 105) / Math.LN2 / 0.75, 2)), sc = ac[i] * w;
      if (sc > bs && ac[i] >= ac[i - 1] && ac[i] >= ac[i + 1]) { bs = sc; best = i; }
    }
    var beat = best && Math.sqrt(e0 / m) > 0.12 ? ac[best] : 0,   // 起音幾乎沒有起伏（長音）：自相關再規律也不算拍子
      y0 = ac[best - 1], y1 = ac[best], y2 = ac[best + 1], off = best && y0 - 2 * y1 + y2 ? 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2) : 0;
    // 24 段的響度，算起伏與最響的地方
    var N = 24, secs = [], top = 0, at = 0, per = frames / N;
    for (i = 0; i < N; i++) { var q = 0, z = 0; for (f = Math.floor(i * per); f < Math.floor((i + 1) * per); f++) { q += env[f]; z++; } secs.push(Math.sqrt(q / (z || 1))); if (secs[i] > top) { top = secs[i]; at = i; } }
    secs = secs.map(function (v) { return Math.round(v / (top || 1) * 100) / 100; });
    var body = secs.slice(1, N - 1).slice().sort(function (p, r) { return p - r; });
    return { dur: n / sr, bpm: beat > 0.12 ? Math.round(60 * fps / (best + off)) : 0, beat: Math.round(beat * 100) / 100, db: Math.round(db * 10) / 10,
      range: Math.round(20 * Math.log10((body[body.length - 3] + 1e-4) / (body[2] + 1e-4)) * 10) / 10, low: Math.round(eL / eA * 100) / 100, high: Math.round(eH / eA * 1000) / 1000, secs: secs, peakAt: (at + 0.5) / N * n / sr };
  }
  function mmss(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  /** 量到的數字 → 給人看、也給 TA 看的一句話 */
  function words(r) {
    if (!r) return '';
    if (r.silent) return '幾乎沒有聲音';
    var out = [];
    out.push(r.bpm ? '大約每分鐘 ' + r.bpm + ' 拍，' + (r.bpm < 76 ? '很慢' : r.bpm < 100 ? '偏慢' : r.bpm < 126 ? '中等速度' : '偏快') : '沒有明顯的拍子，比較自由');
    out.push(r.db < -27 ? '整體很輕' : r.db < -19 ? '音量柔和' : r.db < -12 ? '音量飽滿' : '聲音很滿很響');
    out.push(r.low > 0.55 ? '低音厚' : r.low < 0.12 ? '低音很少' : '低音適中');
    out.push(r.high > 0.12 ? '聲音明亮' : r.high < 0.02 ? '聲音偏暗、柔' : '明暗適中');
    var a = avg(r.secs, 1, 7), b = avg(r.secs, 9, 15), c = avg(r.secs, 17, 23);
    if (r.range < 3) out.push('從頭到尾很平穩'); else if (a < b * 0.75 && c >= b * 0.9) out.push('前面安靜、越後面越強'); else if (b > a * 1.25 && b > c * 1.25) out.push('中間最強、頭尾收著'); else if (c < a * 0.75) out.push('越後面越安靜'); else out.push('起伏明顯');
    if (r.range >= 3) out.push('最響在 ' + mmss(r.peakAt) + ' 附近');
    return out.join('、');
  }
  function avg(l, a, b) { var t = 0; for (var i = a; i < b; i++) t += l[i]; return t / (b - a); }
  /** 現在這一段跟整首比起來 */
  function nowAt(r, pos) {
    if (!r || !r.secs || !(r.dur > 0)) return '';
    var v = r.secs[Math.max(0, Math.min(23, Math.floor(pos / r.dur * 24)))];
    return r.range < 3 ? '' : v > 0.88 ? '現在是整首最強的段落' : v < 0.35 ? '現在是很安靜的段落' : '';
  }

  if (typeof module === 'object' && module.exports) { module.exports = { analyze: analyze, words: words, nowAt: nowAt }; return; }
  if (root.WarmthFeel) return;
  var mem = {}, busy = null;
  function load() { try { var o = JSON.parse(localStorage.getItem(CACHE) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function keep(id, r) { var o = load(), ks; o[id] = Object.assign({ t: Date.now() }, r); ks = Object.keys(o); if (ks.length > 80) ks.sort(function (a, b) { return (o[a].t || 0) - (o[b].t || 0); }).slice(0, ks.length - 80).forEach(function (k) { delete o[k]; }); try { localStorage.setItem(CACHE, JSON.stringify(o)); } catch (e) { /* 下次再量 */ } }
  function decode(buf) {
    var OC = root.OfflineAudioContext || root.webkitOfflineAudioContext, rates = [11025, 22050, 44100], c = null;
    for (var i = 0; i < rates.length && !c; i++) { try { c = new OC(1, 1, rates[i]); } catch (e) { c = null; } }   // 取樣率低一點就夠量，也省很多記憶體
    if (!c) return Promise.reject(new Error('這個瀏覽器不能在背景解碼'));
    return new Promise(function (ok, no) { var p = c.decodeAudioData(buf, ok, no); if (p && p.then) p.then(ok, no); });
  }
  function measure(t) {   // t：yw-audio 的 track（要有 blob）
    if (!t || !t.blob) return Promise.resolve({ error: '讀不到音檔' });
    var hit = peek(t.id); if (hit) return Promise.resolve(hit);
    if (t.blob.size > MAX_BYTES) { mem[t.id] = { error: '檔案太大' }; return Promise.resolve(mem[t.id]); }
    if (busy) return busy.then(function () { return measure(t); });
    busy = t.blob.arrayBuffer().then(decode).then(function (b) {
      var ch = b.getChannelData(0), x = ch;
      if (b.numberOfChannels > 1) { var c2 = b.getChannelData(1); x = new Float32Array(ch.length); for (var i = 0; i < ch.length; i++) x[i] = (ch[i] + c2[i]) / 2; }
      var r = analyze(x, b.sampleRate); if (!r) return { error: '太短了' };
      r.text = words(r); keep(t.id, r); return r;
    }).catch(function (e) { return { error: /decod|encod/i.test(String(e && (e.name + e.message))) ? '這個格式解不開' : (e && e.message) || '解碼失敗' }; }).then(function (r) { busy = null; mem[t.id] = r; return r; });
    return busy;
  }
  function peek(id) { if (mem[id]) return mem[id]; var o = load()[id]; if (o && o.text) { mem[id] = o; return o; } return null; }
  root.WarmthFeel = {
    on: function () { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return false; } },
    set: function (v) { try { if (v) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch (e) { /* 略過 */ } },
    measure: measure, peek: peek,
    /** 給 TA 的一句：整首的樣子＋現在這一段（沒開、還沒量好、量不出來都回空字串） */
    line: function (id, pos) { if (!root.WarmthFeel.on()) return ''; var r = peek(id); if (!r || !r.text) return ''; var n = nowAt(r, pos || 0); return r.text + (n ? '；' + n : ''); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
