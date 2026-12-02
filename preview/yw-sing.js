/* 餘溫 · TA 為你唱（AI 唱歌）
   流程：AI 寫一首原創短歌（歌詞＋旋律）→ 驗證與修正 → 合成 → 卡拉 OK 播放 → 可存進歌單。只唱自己新寫的歌，不翻唱現成的歌。
   兩種歌聲：
   - 角色的聲音：角色設定了雲端語音（ElevenLabs／Fish／OpenAI）而且這台裝置填了那家的金鑰。
     一行歌詞只送一次語音請求（字與字之間用逗號隔開，請它一個字一個字唸），再切成一個字一段：
     ElevenLabs 會回每個字的時間（with-timestamps），照時間切；其他供應商看停頓切；切不準的那一行才退回一個字一次。
     同時最多兩個請求；被限流（429）會等一下重試。切好的每個字用 TD-PSOLA 變調、伸縮到音符上。
   - 哼唱版：角色用的是瀏覽器朗讀（沒有雲端聲音）、沒填金鑰，或雲端語音重試後還是失敗——用瀏覽器內的共振峰合成唱「啦」，
     一定有聲音，畫面標示「哼唱版」並寫出原因。
   伴奏（鋼琴分解和弦、柔和鋪底、低音）與殘響都在 OfflineAudioContext 裡算好，輸出 WAV。

   出聲：算好的 WAV 用「播放器」（<audio>）播，不用 Web Audio 直接播——
   iPhone／iPad 的靜音模式會把 Web Audio 消音；不在手勢裡建立的 AudioContext 是 suspended，等幾十秒生成完才播更是如此。
   播放器在使用者點卡片時就先啟動；不是由點擊開始的（聊天裡說「唱首歌給我聽」）由外殼的 YWVoiceOut 用已啟動的播放器接手。
   真的被平台擋下來時，畫面顯示「點一下，開始播放」，不會假裝在播。進度、歌詞都跟著播放器真正的時間走。

   介面：
     YWSing.open({ characterId, ask })     打開唱歌卡片；ask＝使用者說的那句話（有的話直接開始寫歌）
     YWSing.wants(text)                    這句話是不是在請 TA 唱歌（聊天與通話共用）→ null 或 { theme, extra }
     YWSing.perform({ characterId, ... })  不開介面：寫歌＋合成，回傳 { promise, cancel() }。通話用它，歌聲由通話自己的播放器播
     YWSing.keep(perf)／YWSing.toPlaylist(perf)  存進「TA 唱過的歌」／「一起聽」的私人歌單
   事件（document）：yw-sing-play { on }——卡片開始／停止出聲（通話畫面用來暫停聆聽）。
   這支檔案載入在外殼（index.html），各畫面用 window.top.YWSing 呼叫。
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
      else if (/[A-Za-z0-9'’À-ÖØ-öø-ÿ]/.test(ch)) word += ch;
      else if (word) { out.push(word); word = ''; }
    });
    if (word) out.push(word);
    return out;
  }

  // ---------- 這句話是不是在請 TA 唱歌（聊天與通話共用；通話是語音轉的字，所以口語說法都收） ----------
  // 只認「請 TA 唱」的說法。「你唱歌好好聽」「你會唱歌嗎」「我今天去唱歌」「明天想聽你唱」「唱小聲一點」不算——在通話裡認錯的代價是 TA 突然唱起來。
  // 舊版聊天用的寬鬆判斷（/(唱|哼).{0,6}(歌|曲|一段)/）會打開唱歌的請求說法，這裡都要收（「唱個歌」「哼個歌」「能唱歌嗎」「唱支歌」）。
  var ASK_RES = [
    /(?:唱|哼)(?:一?[首段曲個支點]|一下|幾句|兩句)?(?:歌|曲子?|兒歌)?.{0,4}(?:給|讓)我們?聽?/,      // 唱歌給我聽、唱首歌給我聽、哼一段給我聽、唱給我聽
    /(?:想|要|想要|好想)聽(?:你|妳|您|TA)(?:再|也)?.{0,3}(?:唱|哼)/i,                             // 想聽你唱歌（要對著 TA：「想聽周杰倫唱歌」不算）
    /(?:幫|給|為|替)我們?(?:唱|哼)/,                                                             // 幫我唱首歌、給我唱一首
    /(?:唱|哼)(?:一?[首段個支]|一下)(?!歌?[的是叫])/,                                            // 唱一首、唱首歌吧、唱個歌、唱支歌、哼個歌、唱一下
    /(?:可以|可不可以|能不能|能|可否|要不要|願不願意|願意).{0,4}(?:唱|哼)/,                        // 可以唱歌給我聽嗎、能唱歌嗎（「你會唱歌嗎」是問會不會，不算）
    /(?:再)?來一?首|再唱一/,                                                                       // 來一首、再來一首、我們來首歌
    /(?:唱|哼)(?:歌|首歌|個歌|一下)?(?:吧|啦|嘛|好不好|好嗎|可以嗎)/,                              // 唱歌嘛、唱歌好不好、你唱吧
    /(?:唱|哼).{0,5}聽聽/,                                                                          // 唱個曲子聽聽、唱個歌來聽聽
    /(?:唱|哼)(?:一?[首段個支])?(?:晚安曲|搖籃曲|安眠曲|情歌|兒歌|生日歌)/,                          // 唱晚安曲、哼搖籃曲
    /^.{0,2}(?:唱歌|唱首歌|唱一首|唱個歌|唱支歌|哼歌|哼首歌)[吧啊啦嘛呀！!。.\s]*$/,                // 整句就是「唱歌」「你唱歌」
    /\bsing\b.{0,14}\b(?:song|for me|to me|something)|\bsing (?:me|us)\b|(?:can|could|would|will) you sing/i
  ];
  // 不是在請 TA 現在唱：叫 TA 別唱、在講怎麼唱（小聲、唱完）、不是現在（明天、下次、現在不要）、是別人唱或自己唱、要的不是歌（來一首詩）
  var NOT_RES = [
    /(?:不要|別|不用|不准|不必|不需要|不想聽|沒有要|不是要)(?:你|妳)?(?:再|先|一直|繼續)?.{0,2}(?:唱|哼|來一?首)/,
    /不(?:再)?(?:唱|哼)|(?:唱|哼)(?:不|得|的|過|完|到|錯|太|跑|走)/,
    /小聲|大聲|慢一點|快一點|走音|跑調|教我|陪我唱|一起(?:去)?唱|去唱|唱K|KTV|卡拉/i,
    /明天|下次|改天|以後|晚點|待會|等一下再|等等再|現在不要|但是現在|先不要/,
    /(?:叫|要|讓|逼)我.{0,3}(?:唱|哼)/,
    /我(?:在|去|要去|想去|剛|剛剛|昨天|今天|也|會|很|最|就|常|有在)?(?:去|在|也)?(?:唱歌|唱了|唱過|唱給(?:你|妳)|來唱|想唱|要唱)/,
    /[他她](?:們)?(?:在|又|都|也|再|就)?.{0,2}(?:唱|哼)/,
    /來一?首(?:詩|詞)/,
    /\bI (?:can|will|could|wanna|want to|am going to|'ll)\b.{0,10}sing|\bstop sing|\bnot sing|\bdon'?t sing|\bno more sing/i
  ];
  function themeOf(t) {
    if (/晚安|睡|失眠|夜/.test(t)) return '晚安曲';
    if (/雨/.test(t)) return '下雨天';
    if (/生日/.test(t)) return '生日的祝福（自己新寫，不是現成的生日歌）';
    if (/加油|打氣|累|難過|考試|上班|辛苦/.test(t)) return '替使用者打氣';
    if (/想你|想妳|我們|情歌|愛/.test(t)) return '關於我們之間的小事（溫柔、不露骨）';
    return '隨意，你想唱什麼都可以';
  }
  function wants(text) {
    var t = String(text || '').trim();
    if (!t || t.length > 80 || !ASK_RES.some(function (r) { return r.test(t); })) return null;
    var u = t.replace(/[幫給為替跟對]我/g, '□').replace(/要不要|可不可以|能不能|願不願意|會不會/g, '‹問›');   // 「幫我唱」不是「我在唱」；「要不要來一首」不是「不要來一首」
    if (NOT_RES.some(function (r) { return r.test(u); })) return null;
    return { theme: themeOf(t), extra: t };
  }

  // ---------- 歌曲 JSON：驗證、修正、沒有旋律時依規則譜曲 ----------
  function scaleOf(song) { return SCALES[song.scale] || SCALES.major; }
  function snap(m, keyPc, sc) {
    var best = m, bd = 99;
    for (var d = -2; d <= 2; d++) { var pc = ((m + d) % 12 + 12) % 12; if (sc.indexOf((pc - keyPc + 12) % 12) >= 0 && Math.abs(d) < bd) { bd = Math.abs(d); best = m + d; } }
    return best;
  }
  // fit：這一句最多幾拍（通話版每句兩小節，整首才不會太長）
  function ruleMelody(n, lineIdx, keyPc, sc, seed, fit) {
    var r = rng(seed), notes = [], deg = r() < 0.5 ? 2 : 4, base = 60 + keyPc;
    var rhythm = [];
    for (var i = 0; i < n; i++) rhythm.push(i === n - 1 ? 2 : (r() < 0.62 ? 0.5 : 1));
    if (fit) {
      var tot = rhythm.reduce(function (a, b) { return a + b; }, 0);
      for (var q = n - 2; q >= 0 && tot > fit; q--) if (rhythm[q] === 1 && q % 2) { rhythm[q] = 0.5; tot -= 0.5; }
      for (var q2 = n - 2; q2 >= 0 && tot > fit; q2--) if (rhythm[q2] === 1) { rhythm[q2] = 0.5; tot -= 0.5; }
      if (tot > fit && n > 1) { rhythm[n - 1] = Math.max(1, 2 - (tot - fit)); }
    }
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
  // o.quick：通話版——最多 4 句、每句兩小節以內、前奏只有兩拍、速度不低於 92
  function normalize(raw, fallbackTitle, o) {
    raw = raw && typeof raw === 'object' ? raw : {};
    o = o || {};
    var quick = !!o.quick || raw.intro === 2;
    var song = {
      title: String(raw.title || fallbackTitle || '無題').replace(/[《》「」]/g, '').slice(0, 20),
      titleZh: raw.titleZh ? String(raw.titleZh).replace(/[《》「」]/g, '').trim().slice(0, 20) : '',
      bpm: quick ? clamp(Math.round(Number(raw.bpm) || 96), 92, 108) : clamp(Math.round(Number(raw.bpm) || 84), 64, 128),
      key: KEY_PC[raw.key] != null ? raw.key : 'C',
      scale: raw.scale === 'minor' ? 'minor' : 'major',
      lines: [], repaired: 0
    };
    var keyPc = KEY_PC[song.key], sc = scaleOf(song);
    var lines = Array.isArray(raw.lines) ? raw.lines : [];
    if (quick) song.intro = 2;
    lines.slice(0, quick ? 4 : 8).forEach(function (ln, i) {
      var text = String(ln && (ln.text != null ? ln.text : ln) || '').trim();
      var syl = syllables(text).slice(0, quick ? 10 : 16);
      if (!syl.length) return;
      var notes = Array.isArray(ln.notes) ? ln.notes : [];
      var ok = notes.length === syl.length && notes.every(function (n) { return n && isFinite(Number(n.midi)) && isFinite(Number(n.beats)); });
      var out;
      if (ok) out = notes.map(function (n, k) {
        var b = Math.round(clamp(Number(n.beats), 0.25, 4) * 4) / 4;
        if (k === notes.length - 1 && b < 1) b = 1.5;
        return { midi: snap(clamp(Math.round(Number(n.midi)), 50, 79), keyPc, sc), beats: b };
      });
      else { out = ruleMelody(syl.length, i, keyPc, sc, hash(text) + i, quick ? 8 : 0); song.repaired++; }
      var zh = ln && typeof ln.zh === 'string' ? ln.zh.trim().slice(0, 60) : '';
      song.lines.push(zh ? { text: text, syl: syl, notes: out, zh: zh } : { text: text, syl: syl, notes: out });
    });
    // 和弦：每小節一個；沒給或看不懂就照調性自動配
    var bars = 1 + song.lines.reduce(function (a, l) { var b = l.notes.reduce(function (s, n) { return s + n.beats; }, 0); return a + Math.ceil(b / 4); }, 0) + 1;
    var given = Array.isArray(raw.chords) ? raw.chords.map(function (c) { return chordMidis(c && (c.chord || c), keyPc); }).filter(Boolean) : [];
    var auto = autoChords(keyPc, song.scale === 'minor', bars);
    song.chords = auto.map(function (c, i) { return given.length ? given[i % given.length] : c; });
    song.chordNames = Array.isArray(raw.chords) ? raw.chords.map(function (c) { return String(c && (c.chord || c) || ''); }).slice(0, 16) : [];
    return song;
  }
  // 時間軸：前奏一小節（通話版只有後半小節：song.intro＝2 拍）；每句從小節頭開始；尾奏兩拍
  function timeline(song, transpose) {
    var beat = 60 / song.bpm, intro = song.intro > 0 && song.intro < 4 ? song.intro : 4, t = intro * beat, ev = [], lines = [];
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
    return { beat: beat, events: ev, lines: lines, total: t + 2 * beat, shift: (intro - 4) * beat };
  }

  // ---------- 示範歌（沒有設定 AI 時用；原創歌詞） ----------
  var DEMO = [
    { title: '晚安曲', theme: /晚安|睡|夜/, key: 'F', bpm: 72, lines: ['月光停在窗邊', '把今天輕輕收好', '你閉上眼睛的時候', '我還在這裡'] },
    { title: '雨天的門口', theme: /雨|天氣/, key: 'D', scale: 'minor', bpm: 80, lines: ['雨落在玻璃上', '像誰在小聲敲門', '我把傘留在門口', '等你回來'] },
    { title: '早安', theme: /早|打氣|加油/, key: 'G', bpm: 96, lines: ['陽光爬上枕頭', '鬧鐘還沒有響', '今天也要好好的', '我在路口等你'] },
    { title: '小小的心情', theme: /./, key: 'C', bpm: 88, lines: ['今天有一點累', '也有一點開心', '說給你聽的時候', '心就亮了'] }
  ];
  function demoSong(theme, quick, c) {
    var nd = null; try { nd = window.ywNL && window.ywNL.song ? window.ywNL.song(c) : null; } catch (e) { nd = null; }
    if (nd) return normalize({ title: nd.title, titleZh: nd.titleZh, key: nd.key, scale: nd.scale, bpm: quick ? Math.max(92, nd.bpm) : nd.bpm, lines: nd.lines }, '', { quick: quick });
    var d = DEMO.filter(function (x) { return x.theme.test(theme || ''); })[0] || DEMO[3];
    return normalize({ title: d.title, key: d.key, scale: d.scale, bpm: quick ? Math.max(92, d.bpm) : d.bpm, lines: d.lines.map(function (t) { return { text: t }; }) }, '', { quick: quick });
  }

  // ---------- AI 寫歌 ----------
  function apiFetch(path, body, method, signal) {
    var f = window.fetch.bind(window), o = { method: method || (body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined };
    if (signal) o.signal = signal;                                  // 不唱了（掛斷、打斷、說算了）：還在等的寫歌與語音請求一起中止
    return f(path, o);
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
  // 模型只給了歌詞（或通話版本來就只要歌詞）：挑出歌名與一句一句的詞
  // nat：只說原文的角色——每句後面的 [[zh 中文]]（或另起一行的括號中文）是那句的意思，拆出來放在 zh
  var ZHL = /\[\[\s*(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)\s*(?:text\s*=|[:：=])?\s*([^\]\n]*?)\s*(?:\]\]?|$)/i;
  function parseLyrics(t, nat) {
    var title = '', titleZh = '', lines = [], zhs = [];
    String(t || '').replace(/```[a-z]*/gi, '').split(/\r?\n/).forEach(function (raw) {
      var s = raw.trim().replace(/^[-*・•]+\s*/, '').replace(/^\d+\s*[.、)）:：]\s*/, '').trim(), z = '';
      if (!s) return;
      var zm = ZHL.exec(s);
      if (zm) { z = zm[1].replace(/^["「『]+|["」』]+$/g, '').trim(); s = (s.slice(0, zm.index) + s.slice(zm.index + zm[0].length)).trim(); }
      if (!s && z) { if (lines.length && !zhs[lines.length - 1]) zhs[lines.length - 1] = z; else if (title && !lines.length && !titleZh) titleZh = z; return; }
      var pz = nat && /^[（(]([^（）()]{1,40})[）)]$/.exec(s);
      if (pz && /[㐀-鿿]/.test(pz[1]) && lines.length && !zhs[lines.length - 1]) { zhs[lines.length - 1] = pz[1].trim(); return; }
      var m = /^(?:歌名|曲名|標題|title)\s*[:：]\s*(.+)$/i.exec(s) || /^《([^》]{1,20})》$/.exec(s);
      if (m) { if (!title) { title = m[1].replace(/[《》「」"']/g, '').trim(); if (z) titleZh = z; } return; }
      if (/[:：]$/.test(s) || /^[（(\[【].*[）)\]】]$/.test(s) || /[{}\[\]]/.test(s) || /^"?(?:title|bpm|key|scale|chords|lines|text|notes|midi|beats)"?\s*:/i.test(s)) return;
      s = s.replace(/^["「『]+|["」』]+$/g, '').replace(/[，。！？、,.!?~～…；;\s]+$/, '').trim();
      var n = syllables(s).length;
      if (n < 2 || n > 14) return;
      lines.push(s); zhs[lines.length - 1] = z;
    });
    return { title: title, titleZh: titleZh, lines: lines, zh: zhs };
  }
  function askModel(sys, prompt, maxTokens, fast, timeoutMs, signal) {
    return apiFetch('/api/ai/design', { system: sys, prompt: prompt, maxTokens: maxTokens, fast: fast || undefined, timeoutMs: timeoutMs || undefined }, null, signal).then(function (r) {
      return r.json().then(function (j) { return r.ok ? { text: String(j && j.text || '') } : { text: '', err: String(j && j.error || 'HTTP ' + r.status) }; }, function () { return { text: '', err: 'HTTP ' + r.status }; });
    }, function () { return { text: '', err: '連不到 AI' }; });
  }
  // 有沒有接上真的模型（沒有的話後端回的是固定的示範內容，不是歌）
  function hasAI() { return apiJson('/api/providers').then(function (j) { return !j || !Array.isArray(j.providers) || j.providers.length > 0; }, function () { return true; }); }
  var NOTE_NOAI = '還沒有接上 AI，所以這首是現成的示範歌。到「設定 → AI 與語音」接上模型之後，TA 會照主題自己寫。';
  function demoResult(theme, quick, why, c) {
    return { song: demoSong(theme, quick, c), source: 'demo', why: why ? 'fail' : 'noai', note: why ? 'AI 這次沒有寫出歌，先唱一首示範歌。原因：' + String(why).split(/[。\n]/)[0].slice(0, 60) + '。' : NOTE_NOAI };
  }
  function fromLyrics(lyr, theme, quick, c) {
    var zh = lyr.zh || [];
    var mood = /晚安|睡|夜/.test(theme) ? { key: 'F', bpm: quick ? 92 : 76 } : /雨/.test(theme) ? { key: 'D', scale: 'minor', bpm: quick ? 94 : 82 } : /打氣|生日/.test(theme) ? { key: 'G', bpm: quick ? 104 : 98 } : { key: 'C', bpm: quick ? 98 : 88 };
    return normalize({ title: lyr.title || (c ? '給你的歌' : '小小的歌'), titleZh: lyr.titleZh || '', key: mood.key, scale: mood.scale, bpm: mood.bpm, lines: lyr.lines.map(function (t, i) { return { text: t, zh: zh[i] || '' }; }) }, '', { quick: quick });
  }
  /** 寫歌。opt：character、theme、extra（使用者補充的話）、quick（通話版：只請模型寫歌名＋四句歌詞，旋律照規則譜，快很多）
      回傳 { song, source: 'ai'|'demo', note, why }——不會失敗：寫不出來就退回示範歌，note 說清楚原因 */
  function compose(opt) {
    var c = opt.character, theme = opt.theme || '隨意', quick = !!opt.quick, lang = (c && c.data && c.data.voice && c.data.voice.language) || 'zh-TW';
    var langName = /^ja/.test(lang) ? '日文' : /^ko/.test(lang) ? '韓文' : /^en/.test(lang) ? '英文' : /CN/.test(lang) ? '簡體中文' : '繁體中文';
    var nat = null; try { nat = window.ywNL && window.ywNL.of ? window.ywNL.of(c) : null; } catch (e) { nat = null; }
    if (nat) langName = nat.name;
    // 只說原文的角色：歌照樣用原文唱，但對方看不懂——每句後面附中文意思，只顯示在畫面上、不會唱出來
    var natQuick = nat ? '- 只輸出五行：第一行寫「歌名：」加上' + langName + '歌名，後面接 [[zh 中文歌名]]；接著四行各是一句' + langName + '歌詞，每句後面接 [[zh 這句的台灣繁體中文意思]]。中文只顯示在畫面上，不會唱出來。歌詞本身不要標點、編號、引號、和弦或任何說明。' : '';
    var natFull = nat ? '\n- 歌詞用' + langName + '寫；每一句多一個 "zh" 欄位寫這句的台灣繁體中文意思，另外多一個 "titleZh" 寫中文歌名（只顯示在畫面上，不會唱出來）。' : '';
    var who = c ? c.name : 'TA';
    var ORIGINAL = '歌詞必須是你自己新寫的，不可以引用、改寫或模仿任何現有歌曲的歌詞；對方點了現成的歌，也只寫一首同樣心情的新歌。';
    var prompt = '角色資料：\n' + (personaOf(c) || '（沒有）') + '\n\n主題：' + theme + (opt.extra ? '\n對方說的話：' + String(opt.extra).slice(0, 200) : '') + '\n請寫歌。';
    var quickSys = '你是作詞人，替虛構角色「' + who + '」寫一首要唱給對方聽的原創短歌的歌詞。\n' +
      '規則：\n- ' + ORIGINAL + '\n- 用' + langName + '，剛好 4 句，每句 5 到 8 個字，口語、溫柔、有畫面，符合角色個性；不要露骨或親密的內容。\n' +
      (natQuick || '- 只輸出五行：第一行寫「歌名：」加上歌名（8 個字以內），接著四行各是一句歌詞。不要標點、編號、引號、和弦或任何說明。');
    var fullSys = '你是作詞作曲人，替虛構角色「' + who + '」寫一首要唱給使用者聽的原創短歌。\n' +
      '規則：\n- ' + ORIGINAL + '\n- 用' + langName + '，4 到 6 句，每句 5 到 10 個字，口語、溫柔、有畫面，符合角色個性；不要露骨或親密的內容。\n' +
      '- 每句的 notes 數量必須等於這句的字數（不算標點與空白；英文以詞計）。\n- midi 介於 55 到 76，用歌曲調性內的音；beats 只能是 0.5、1、1.5、2；每句最後一個音 1.5 到 3 拍。\n' +
      '- bpm 70 到 110；key 用 C、D、E、F、G、A、Bb 之一；scale 是 major 或 minor；chords 每小節一個，用這個調常見的和弦（例如 C、Am、F、G）。\n' +
      '- 只輸出一個 JSON 物件，不要其他文字。格式：{"title":"","bpm":84,"key":"C","scale":"major","chords":["C","Am","F","G"],"lines":[{"text":"","notes":[{"midi":60,"beats":1}]}]}' + natFull;
    function lyricsOnly(r, note) {
      var j = extractJson(r.text), lyr = j && Array.isArray(j.lines) && j.lines.length ? { title: String(j.title || ''), titleZh: String(j.titleZh || ''), lines: j.lines.map(function (l) { return String(l && (l.text != null ? l.text : l) || ''); }), zh: j.lines.map(function (l) { return l && typeof l.zh === 'string' ? l.zh : ''; }) } : parseLyrics(r.text, !!nat);
      if (lyr.lines.length < 2) return null;
      var song = fromLyrics(lyr, theme, quick, c);
      return song.lines.length >= 2 ? { song: song, source: 'ai', note: note || '' } : null;
    }
    function askQuick(note) {
      return askModel(quickSys, prompt, 320, true, 25000, opt.signal).then(function (r) {
        return lyricsOnly(r, note) || demoResult(theme, quick, r.err || '回覆裡找不到歌詞', c);
      });
    }
    return hasAI().then(function (ok) {
      if (!ok) return demoResult(theme, quick, '', c);
      if (quick) return askQuick('');
      return askModel(fullSys, prompt, 1800, false, 90000, opt.signal).then(function (r) {
        var j = extractJson(r.text);
        if (j && Array.isArray(j.lines) && j.lines.length) {
          var song = normalize(j, theme);
          if (song.lines.length) return { song: song, source: 'ai', note: '' };
        }
        // 沒有拿到完整的 JSON：回覆裡有歌詞就用它（旋律自動譜）；什麼都沒有就改問一次只要歌詞的版本
        var got = r.text ? lyricsOnly(r, '') : null;                // 只有歌詞也是 TA 寫的歌：旋律自動譜，不用特別說
        return got || askQuick('');
      });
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
    var beat = tl.beat, sh = tl.shift || 0, bars = Math.ceil((tl.total - sh) / (4 * beat));
    var keyPc = KEY_PC[song.key], tm = tl.total;
    for (var b = 0; b < bars; b++) {
      var ch = song.chords[b % song.chords.length], t0 = sh + b * 4 * beat;
      if (t0 >= tm) break;
      var last = t0 + 4 * beat >= tm - 0.01;
      // 鋪底：三個三角波，慢起慢收
      ch.tones.forEach(function (pc, i) {
        var m = 52 + ((pc - 52 % 12 + 24) % 12) + (i === 0 ? 0 : 0); var f = hz(m < 52 ? m + 12 : m);
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = (i - 1) * 4;
        var end = t0 + 4 * beat + (last ? 1.6 : 0.25), p0 = Math.max(0, t0);
        g.gain.setValueAtTime(0, p0); g.gain.linearRampToValueAtTime(0.045, p0 + 0.4); g.gain.setValueAtTime(0.045, end - 0.35); g.gain.linearRampToValueAtTime(0, end);
        o.connect(g); g.connect(bus.pad); o.start(p0); o.stop(end + 0.05);
      });
      // 低音：第 1、3 拍
      [0, 2].forEach(function (bt) {
        var t = t0 + bt * beat; if (t >= tm || t < 0) return;
        var o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
        var root = 36 + ((ch.root - 36 % 12 + 24) % 12); o.frequency.value = hz(root < 38 ? root + 12 : root);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + beat * 1.8);
        o.connect(g); g.connect(bus.dry); o.start(t); o.stop(t + beat * 1.9);
      });
      // 鋼琴分解和弦：每半拍一個音
      var pat = [0, 1, 2, 1, 0 + 3, 1, 2, 1];
      for (var s = 0; s < 8; s++) {
        var t = t0 + s * beat / 2; if (t < 0) continue;
        if (t >= tm - beat * 0.5 && !last) break;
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

  // ---------- 角色的聲音：一行歌詞一次語音請求，再切成一個字一段 ----------
  function b64ToAb(b64) { var bin = atob(String(b64 || '')), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  /** 一次語音請求。回傳 { ok, ab, align } 或 { ok:false, status, none, msg }；none＝這個角色現在沒有雲端聲音（瀏覽器朗讀，或沒填金鑰） */
  function ttsCall(body, signal) {
    return apiFetch('/api/tts', body, null, signal).then(function (r) {
      if (r.status === 204 || r.status === 404) return { ok: false, none: true, status: r.status };
      if (r.status !== 200) return r.json().catch(function () { return {}; }).then(function (j) { var m = /語音服務錯誤 (\d+)/.exec(j && j.error || ''); return { ok: false, status: m ? +m[1] : r.status, msg: String(j && j.error || '') }; });
      if (/json/.test(r.headers.get('content-type') || '')) return r.json().then(function (j) { return j && j.audio ? { ok: true, ab: b64ToAb(j.audio), align: j.align || null } : { ok: false, status: 0, msg: '語音服務沒有回音檔' }; });
      return r.arrayBuffer().then(function (ab) { return { ok: true, ab: ab, align: null }; });
    }, function () { return { ok: false, status: 0, msg: '連不到語音服務' }; });
  }
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  /** 限流：同時最多 n 個；有人被 429 了，大家一起等一下再送。被限流最多重試 3 次、其他暫時性的錯誤 1 次 */
  /** before()：每送一個請求前先等它（通話裡：TA 正在合成要說的話時，錄歌先讓路——語音服務的同時請求數是兩邊共用的） */
  function limiter(n, cancelled, before, signal) {
    var busy = 0, wait = [], coolUntil = 0;
    function take() { if (busy < n) { busy++; return Promise.resolve(); } return new Promise(function (r) { wait.push(r); }); }
    function give() { var w = wait.shift(); if (w) w(); else busy--; }
    function run(body) {
      var tries = 0;
      function once() {
        if (cancelled()) return Promise.resolve({ ok: false, status: -1, msg: 'cancelled' });
        var d = coolUntil - Date.now();
        return (d > 0 ? sleep(d) : Promise.resolve()).then(function () { return before ? before() : null; }).then(function () { return cancelled() ? { ok: false, status: -1, msg: 'cancelled' } : ttsCall(body, signal); }).then(function (r) {
          if (r.ok || r.none || cancelled()) return r;
          tries++;
          if (r.status === 429 && tries <= 3) { var back = [1100, 2400, 5000][tries - 1] + Math.round(Math.random() * 300); coolUntil = Math.max(coolUntil, Date.now() + back); return once(); }
          if ((r.status === 0 || r.status >= 500) && r.status !== 501 && tries <= 1) return sleep(600).then(once);
          return r;
        });
      }
      return take().then(once).then(function (r) { give(); return r; }, function (e) { give(); throw e; });
    }
    return run;
  }
  // 照供應商回的每個字的時間切。回傳 [[開始, 結束]（樣本數）] 或 null（對不起來）
  function spansFromAlign(al, syl, len) {
    var ch = al && al.chars, st = al && al.starts, en = al && al.ends;
    if (!Array.isArray(ch) || !Array.isArray(st) || !Array.isArray(en) || ch.length !== st.length) return null;
    var i = 0, raw = [];
    for (var k = 0; k < syl.length; k++) {
      var parts = Array.from(syl[k]), a = -1, b = -1;
      for (var q = 0; q < parts.length; q++) {
        var want = parts[q].toLowerCase();
        while (i < ch.length && String(ch[i]).toLowerCase() !== want) i++;
        if (i >= ch.length) return null;
        if (a < 0) a = Number(st[i]); b = Number(en[i]); i++;
      }
      if (!(a >= 0) || !(b > a)) return null;
      raw.push([a, b]);
    }
    // 每個字往前留 30ms，往後延到下一個字開口前（尾音常常拖進逗號的時間裡），最多多留 0.3 秒
    var out = raw.map(function (r, k) {
      var next = k + 1 < raw.length ? raw[k + 1][0] : r[1] + 0.3;
      return [Math.max(0, Math.round((r[0] - 0.03) * SR)), Math.min(len, Math.round(Math.min(Math.max(next - 0.01, r[1]), r[1] + 0.3) * SR))];
    });
    return out.every(function (sp) { return sp[1] - sp[0] > SR * 0.05; }) ? out : null;
  }
  // 沒有時間對齊：看停頓切（字與字之間有逗號，聲音會斷開）。切出來的段數跟字數差太多就回 null
  function spansFromSilence(x, n) {
    var hop = Math.round(SR * 0.01), m = Math.floor(x.length / hop), e = new Float32Array(m), peak = 0;
    for (var i = 0; i < m; i++) { var s = 0; for (var k = 0; k < hop; k++) { var v = x[i * hop + k]; s += v * v; } e[i] = Math.sqrt(s / hop); if (e[i] > peak) peak = e[i]; }
    if (peak < 1e-4 || n < 1) return null;
    var gate = peak * 0.07, isl = [], on = -1, gap = 0;
    for (var j = 0; j < m; j++) {
      if (e[j] > gate) { if (on < 0) on = j; gap = 0; }
      else if (on >= 0 && ++gap >= 5) { if (j - gap + 1 - on >= 4) isl.push([on, j - gap + 1]); on = -1; gap = 0; }
    }
    if (on >= 0 && m - on >= 4) isl.push([on, m]);
    if (!isl.length || Math.abs(isl.length - n) > Math.max(1, Math.round(n * 0.34))) return null;
    while (isl.length > n) {                                   // 多了：把靠最近的兩段併起來（一個字中間斷了一下）
      var bi = 0, bg = 1e9; for (var a = 0; a < isl.length - 1; a++) { var g = isl[a + 1][0] - isl[a][1]; if (g < bg) { bg = g; bi = a; } }
      isl.splice(bi, 2, [isl[bi][0], isl[bi + 1][1]]);
    }
    while (isl.length < n) {                                   // 少了：把最長的那段從中間最小聲的地方切開（兩個字黏在一起）
      var li = 0, ll = 0; for (var b = 0; b < isl.length; b++) { var L = isl[b][1] - isl[b][0]; if (L > ll) { ll = L; li = b; } }
      if (ll < 16) return null;
      var s0 = isl[li][0], s1 = isl[li][1], lo = s0 + Math.round(ll * 0.3), hi = s0 + Math.round(ll * 0.7), cut = lo, mv = 1e9;
      for (var c = lo; c <= hi; c++) if (e[c] < mv) { mv = e[c]; cut = c; }
      isl.splice(li, 1, [s0, cut], [cut, s1]);
    }
    return isl.map(function (r) { return [Math.max(0, r[0] * hop - Math.round(0.03 * SR)), Math.min(x.length, r[1] * hop + Math.round(0.04 * SR))]; });
  }
  function clip(x, a, b) { var seg = x.slice(a, b); return { x: seg, info: analyze(seg) }; }
  var VOICE_NAME = { elevenlabs: 'ElevenLabs', fish: 'Fish Audio', openai: 'OpenAI' };
  function whyHum(fail, voice) {
    var name = VOICE_NAME[voice && voice.provider] || '雲端語音';
    if (!fail) return { why: 'failed', warn: '雲端語音這次沒有成功，先唱哼唱版。' };
    if (fail.none) return { why: 'nokey', warn: 'TA 的聲音用的是 ' + name + '，這台裝置還沒填好它的金鑰和聲音，先哼給你聽。到「設定 → 語音」補上，就能聽 TA 自己的聲音唱。' };
    if (fail.status === 429) return { why: 'ratelimit', warn: name + ' 這會兒太忙，先哼給你聽。等一下再請 TA 唱一次。' };
    if (fail.status === 401 || fail.status === 403) return { why: 'auth', warn: name + ' 不接受這把金鑰（可能填錯，或額度用完了），先哼給你聽。到「設定 → AI 與語音」檢查一下。' };
    return { why: 'failed', warn: name + (fail.status > 0 ? ' 這次沒有成功' : ' 這次連不上') + '，先哼給你聽。' };
  }
  /** 錄好每個字。回傳 { mode:'voice', map:{ '行:第幾個字': { x, info } }, voiceMid, requests } 或 { mode:'hum', why, warn } */
  function recordVoice(song, opt) {
    var prog = opt.onProgress || function () {}, cancelled = opt.cancelled || function () { return false; };
    var run = limiter(2, cancelled, opt.before, opt.signal), id = opt.characterId, done = 0, total = song.lines.length, lastFail = null, none = false, requests = 0;
    prog({ step: 'record', done: 0, total: total });
    function oneByOne(line, li, map) {            // 這一行切不準：一個字一次（同樣走限流；後端有快取）
      return Promise.all(line.syl.map(function (sy, k) {
        if (none) return null;
        requests++;
        return run({ text: sy, characterId: id }).then(function (r) {
          if (!r.ok) { if (r.none) none = true; if (r.status !== -1) lastFail = r; return; }
          return decode(r.ab).then(function (x) { map[li + ':' + k] = { x: x, info: analyze(x) }; }, function () {});
        });
      }));
    }
    var map = {};
    return Promise.all(song.lines.map(function (line, li) {
      if (none) return null;
      requests++;
      // 字與字之間放逗號：請它一個字一個字唸，中間有停頓才切得開（英文用半形逗號）
      var ascii = line.syl.every(function (sy) { return /^[\x00-\x7fÀ-ÖØ-öø-ÿ]+$/.test(sy); });
      return run({ text: line.syl.join(ascii ? ', ' : '，') + (ascii ? '.' : '。'), characterId: id, align: true }).then(function (r) {
        if (!r.ok) { if (r.none) none = true; if (r.status !== -1) lastFail = r; return null; }
        return decode(r.ab).then(function (x) {
          var spans = (r.align && spansFromAlign(r.align, line.syl, x.length)) || spansFromSilence(x, line.syl.length);
          if (!spans) return oneByOne(line, li, map);
          spans.forEach(function (sp, k) { map[li + ':' + k] = clip(x, sp[0], sp[1]); });
        }, function () { lastFail = { status: 0, msg: '音檔解不開' }; });
      }).then(function () { done++; prog({ step: 'record', done: done, total: total }); });
    })).then(function () {
      var all = 0, ok = 0, f0s = [];
      song.lines.forEach(function (l, li) { l.syl.forEach(function (s, k) { all++; var r = map[li + ':' + k]; if (r) { ok++; if (r.info.median) f0s.push(r.info.median); } }); });
      if (none || ok < all * 0.7) return Object.assign({ mode: 'hum', requests: requests }, whyHum(none ? { none: true } : lastFail, opt.voice));
      f0s.sort(function (a, b) { return a - b; });
      return { mode: 'voice', map: map, requests: requests, missing: all - ok, warn: all - ok ? '有 ' + (all - ok) + ' 個字雲端語音沒有錄成，那幾個字只有伴奏。' : '', voiceMid: f0s.length ? 69 + 12 * Math.log2(f0s[Math.floor(f0s.length / 2)] / 440) : 60 };
    });
  }

  // ---------- 合成整首 ----------
  // 每 40ms 一格的音量（畫聲波用：播放器播的時候不接 Web Audio，聲波照這個走）
  function envelopeOf(buf) {
    var d = buf.getChannelData(0), step = Math.round(buf.sampleRate * 0.04), out = [], peak = 0;
    for (var i = 0; i < d.length; i += step) { var s = 0, e = Math.min(d.length, i + step); for (var k = i; k < e; k += 3) s += d[k] * d[k]; var v = Math.sqrt(s / Math.max(1, (e - i) / 3)); out.push(v); if (v > peak) peak = v; }
    if (peak > 0) for (var j = 0; j < out.length; j++) out[j] = Math.min(1, out[j] / peak);
    return out;
  }
  /** 合成。opt：characterId、voice（角色的聲音設定）、cancelled()、onProgress({ step, done, total })
      回傳 { buffer, timeline, mode: 'voice'|'hum', why, warn, env }。why：''＝角色的聲音；browser／nokey／ratelimit／auth／failed＝哼唱的原因 */
  function render(song, opt) {
    opt = opt || {};
    var prog = opt.onProgress || function () {};
    var v = opt.voice || { provider: 'browser' }, cloud = v.provider && v.provider !== 'browser' && opt.characterId;
    var stage = cloud ? recordVoice(song, opt) : Promise.resolve({ mode: 'hum', why: 'browser', warn: '' });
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
      // 通話版用 24kHz 算（電話裡聽不出差別，混音快一倍、檔案小一半）
      var quick = song.intro === 2, rate = quick ? 24000 : SR;
      var len = Math.ceil((tl.total + (quick ? 1.5 : 2.6)) * rate), ctx = new Ctx(2, len, rate);
      var master = ctx.createDynamicsCompressor(); master.threshold.value = -16; master.ratio.value = 3; master.connect(ctx.destination);
      var verb = ctx.createConvolver(); verb.buffer = impulse(ctx, quick ? 1.6 : 2.4); var wet = ctx.createGain(); wet.gain.value = 0.28; verb.connect(wet); wet.connect(master);
      var dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
      var voiceBus = ctx.createGain(); voiceBus.gain.value = st.mode === 'voice' ? 0.95 : 0.55; voiceBus.connect(dry); voiceBus.connect(verb);
      var pad = ctx.createBiquadFilter(); pad.type = 'lowpass'; pad.frequency.value = 1500; pad.connect(dry); pad.connect(verb);
      var pianoBus = ctx.createGain(); pianoBus.gain.value = 0.9; pianoBus.connect(dry); pianoBus.connect(verb);
      accompaniment(ctx, song, tl, { pad: pad, piano: pianoBus, dry: dry });
      if (st.mode === 'voice') {
        var vlen = Math.ceil((tl.total + 1) * SR), vtrack = new Float32Array(vlen), prev = null;
        tl.events.forEach(function (ev) {
          var src = st.map[ev.line + ':' + ev.k];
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
      return done.then(function (buf) { return { buffer: buf, timeline: tl, mode: st.mode, why: st.mode === 'voice' ? '' : st.why || 'failed', warn: st.warn || '', env: envelopeOf(buf), requests: st.requests || 0 }; });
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
  // 每個角色只留最近 30 首（每首一兩 MB）
  function dbPrune(charId) { return dbAll(charId).then(function (l) { return Promise.all(l.slice(30).map(function (o) { return dbDel(o.id); })); }).catch(function () {}); }
  function dbDel(id) { return db().then(function (d) { return new Promise(function (res) { var q = d.transaction(STN, 'readwrite').objectStore(STN).delete(id); q.onsuccess = q.onerror = function () { res(); }; }); }); }

  // ---------- 出聲：一台播放器 ----------
  // 0.05 秒的無聲 WAV：在手勢裡播一下，這台播放器之後就能隨時出聲（iPhone／iPad 的規定）
  var SILENT = (function () { var n = 400, b = new Uint8Array(44 + n), v = new DataView(b.buffer), W = function (o, t) { for (var i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    W(0, 'RIFF'); v.setUint32(4, 36 + n, true); W(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); W(36, 'data'); v.setUint32(40, n, true);
    for (var i = 0; i < n; i++) b[44 + i] = 128;
    var bin = ''; for (var k = 0; k < b.length; k++) bin += String.fromCharCode(b[k]);
    return 'data:audio/wav;base64,' + btoa(bin); })();
  var OUT = { el: null, ok: false, wired: false, url: '', priming: false };
  function outEl() {
    if (!OUT.el) { var a = new Audio(); a.preload = 'auto'; try { a.setAttribute('playsinline', ''); } catch (e) { /* 略過 */ } OUT.el = a; }
    return OUT.el;
  }
  /** 在點擊裡呼叫：把播放器啟動好。已經載著歌的時候不動它 */
  function outUnlock() {
    if (OUT.ok || OUT.priming || (S && S.url && OUT.url === S.url)) return;
    var a = outEl(); OUT.priming = true;
    try {
      a.muted = false; a.src = SILENT; OUT.url = '';
      var p = a.play();
      if (p && p.then) p.then(function () { OUT.ok = true; OUT.priming = false; }, function () { OUT.priming = false; });
      else { OUT.ok = true; OUT.priming = false; }
    } catch (e) { OUT.priming = false; }
  }
  function duckOst(on) { try { var o = window.WarmthOST; if (o && o.duck) o.duck('sing', !!on, 0); } catch (e) { /* 略過 */ } }
  function announce(on) { try { document.dispatchEvent(new CustomEvent('yw-sing-play', { detail: { on: !!on } })); } catch (e) { /* 略過 */ } }
  function mine() { return !!(S && S.url && OUT.url === S.url && S.state === 'play'); }
  function outWire() {
    if (OUT.wired) return; OUT.wired = true;
    var a = outEl();
    a.addEventListener('playing', function () { if (!mine()) return; OUT.ok = true; S.playing = true; S.needTap = false; clearTimeout(S.watch); syncCtl(); duckOst(true); announce(true); cancelAnimationFrame(S.raf); tick(); });
    a.addEventListener('pause', function () { if (!mine()) return; S.playing = false; try { S.off = a.ended ? 0 : a.currentTime || 0; } catch (e) { /* 略過 */ } cancelAnimationFrame(S.raf); syncCtl(); paint(); duckOst(false); announce(false); });
    a.addEventListener('ended', function () { if (!mine()) return; S.playing = false; S.off = 0; cancelAnimationFrame(S.raf); syncCtl(); paint(); duckOst(false); announce(false); });
    a.addEventListener('error', function () { if (!mine()) return; S.playing = false; S.needTap = true; syncCtl(); duckOst(false); announce(false); });
  }

  // ---------- 唱歌卡片 ----------
  var THEMES = [['晚安曲', '晚安曲'], ['今天的心情', '今天的心情'], ['關於我們', '關於我們之間的小事（溫柔、不露骨）'], ['下雨天', '下雨天'], ['打氣歌', '替使用者打氣'], ['隨便唱', '隨意，你想唱什麼都可以']];
  var S = null;
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function stopAudio() {
    if (!S) return;
    clearTimeout(S.watch);
    if (S.url && OUT.url === S.url) { try { outEl().pause(); } catch (e) { /* 略過 */ } }
    if (S.playing) { duckOst(false); announce(false); }
    S.playing = false; S.needTap = false;
    cancelAnimationFrame(S.raf);
  }
  function dropUrl(me) { var u = me && me.url; if (!u) return; me.url = ''; setTimeout(function () { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } }, 1500); }
  function close() {
    if (!S) return;
    stopAudio(); S.cancel = true;
    var me = S, root = S.root; S = null;
    dropUrl(me);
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
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>', ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>';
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
      var p = S.prog || {}, label = p.step === 'record' ? '錄音中 ' + (p.done || 0) + ' / ' + (p.total || 0) : p.step === 'mix' ? '混音中…' : p.step === 'load' ? '讀取中…' : 'TA 在想歌詞與旋律…';
      var pct = p.step === 'record' && p.total ? Math.round(30 + 55 * p.done / p.total) : p.step === 'mix' || p.step === 'load' ? 92 : 12;
      h += '<div class="yws-body yws-make"><div class="yws-orb" aria-hidden="true"><i></i><i></i><i></i></div><p class="yws-step" role="status">' + esc(label) + '</p>' +
        '<div class="yws-bar"><i style="width:' + pct + '%"></i></div>' + (S.song ? '<p class="yws-title-s">《' + esc(S.song.title) + '》</p>' : '') +
        '<button type="button" class="yws-ghost" data-y="cancel">取消</button></div>';
    } else if (st === 'play') {
      var tl = S.res.timeline;
      h += '<div class="yws-body yws-stage"><p class="yws-title">《' + esc(S.song.title) + '》</p>' +
        '<p class="yws-tags"><span class="' + (S.res.mode === 'voice' ? 'v' : 'h') + '">' + (S.res.mode === 'voice' ? 'TA 的聲音' : '哼唱版') + '</span><span>' + esc(S.song.key + (S.song.scale === 'minor' ? 'm' : '')) + ' · ' + S.song.bpm + ' BPM</span>' + (S.source === 'demo' ? '<span>示範歌</span>' : '<span>原創</span>') + '</p>' +
        (S.note || S.res.warn ? '<p class="yws-note">' + esc([S.res.warn, S.note].filter(Boolean).join(' ')) + '</p>' : '') +
        '<div class="yws-vizbox"><canvas class="yws-viz" width="640" height="96" aria-hidden="true"></canvas>' +
        '<button type="button" class="yws-tap" data-y="tapplay" hidden><span>點一下，聽 TA 唱</span></button></div>' +
        '<div class="yws-lyr" aria-live="off">' + tl.lines.map(function (l, i) {
          return '<p class="yws-ln" data-ln="' + i + '">' + S.song.lines[i].syl.map(function (s, k) { return '<span data-k="' + k + '">' + esc(s) + '</span>'; }).join('') + '</p>';
        }).join('') + '</div>' +
        '<div class="yws-time"><span data-y="cur">0:00</span><div class="yws-prog"><i></i></div><span>' + fmt(tl.total) + '</span></div>' +
        '<div class="yws-ctl"><button type="button" class="yws-ghost" data-y="again">換一首</button><button type="button" class="yws-play" data-y="toggle" aria-label="播放"></button><button type="button" class="yws-ghost" data-y="save"' + (S.saved ? ' disabled' : '') + '>' + (S.saved ? '已存進歌單' : '存進歌單') + '</button></div></div>';
    } else if (st === 'error') {
      h += '<div class="yws-body"><p class="yws-lead">' + esc(S.err || '沒有唱成功') + '</p><button type="button" class="yws-go" data-y="again">再試一次</button></div>';
    }
    S.card.innerHTML = h;
    if (st === 'play') { S.canvas = S.card.querySelector('.yws-viz'); S.li = -2; syncCtl(); paint(); if (!S.playing) showAt(S.off || 0); }
  }
  /** 播放鍵與「點一下，開始播放」照播放器真正的狀態顯示 */
  function syncCtl() {
    if (!S || S.state !== 'play') return;
    var b = S.card.querySelector('[data-y="toggle"]'), t = S.card.querySelector('.yws-tap');
    if (b) { b.innerHTML = S.playing ? ICON_PAUSE : ICON_PLAY; b.setAttribute('aria-label', S.playing ? '暫停' : '播放'); }
    if (t) t.hidden = !S.needTap;
    S.card.classList.toggle('yws-need-tap', !!S.needTap);
  }
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function play(from) {
    if (!S || !S.res || !S.url) return;
    var a = outEl(), me = S;
    outWire();
    try { if (window.__ywAudio && window.__ywAudio.audioEl) window.__ywAudio.audioEl.pause(); } catch (e) { /* 略過 */ }
    try {
      a.muted = false; a.volume = 1;
      if (OUT.url !== S.url) { a.src = S.url; OUT.url = S.url; }
      if (from > 0 || a.currentTime > 0.08) { try { a.currentTime = from || 0; } catch (e2) { /* 還沒載好：從頭 */ } }
    } catch (e3) { /* 略過 */ }
    S.needTap = false; syncCtl();
    var p; try { p = a.play(); } catch (e4) { p = Promise.reject(e4); }
    if (p && p.then) p.then(function () { OUT.ok = true; }, function (e) {
      if (S !== me || (e && e.name === 'AbortError')) return;
      me.playing = false; me.needTap = true; syncCtl();       // 平台擋下來了：請使用者點一下，不假裝在播
    });
    // 保險：說開始了卻一直沒有在走
    clearTimeout(S.watch);
    S.watch = setTimeout(function () { if (S === me && me.state === 'play' && !me.needTap && !me.playing && me.want) { me.needTap = true; syncCtl(); } }, 4500);
    S.want = true;
  }
  function showAt(t) {
    if (!S || S.state !== 'play') return;
    var tl = S.res.timeline;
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
  }
  function tick() {
    if (!S || !S.playing || S.state !== 'play') return;
    var t = 0; try { t = outEl().currentTime || 0; } catch (e) { t = 0; }
    S.off = t;
    showAt(t);
    paint(t);
    S.raf = requestAnimationFrame(tick);
  }
  function paint(t) {
    var cv = S && S.canvas; if (!cv) return;
    var g = cv.getContext('2d'), w = cv.width, hh = cv.height; g.clearRect(0, 0, w, hh);
    var n = 48, env = S.res && S.res.env, lv = 0;
    if (S.playing && t != null) lv = env && env.length ? env[Math.min(env.length - 1, Math.floor(t / 0.04))] || 0 : 0.5;
    for (var i = 0; i < n; i++) {
      var edge = Math.sin(Math.PI * (i + 0.5) / n), wob = 0.5 + 0.5 * Math.sin(i * 0.9 + (t || 0) * 7) * Math.sin(i * 0.37 - (t || 0) * 3.1);
      var v = lv ? Math.pow(lv, 0.7) * edge * (0.3 + 0.7 * Math.abs(wob)) : 0.06;
      var bh = Math.max(3, v * hh * 0.9), x = i * (w / n) + 2;
      var grd = g.createLinearGradient(0, hh, 0, hh - bh); grd.addColorStop(0, 'rgba(143,184,255,.85)'); grd.addColorStop(1, 'rgba(255,159,207,.85)');
      g.fillStyle = grd; g.fillRect(x, (hh - bh) / 2, w / n - 4, bh);
    }
  }
  function start() {
    if (!S) return;
    var th = THEMES[S.themeI] || THEMES[5];
    stopAudio(); dropUrl(S);
    S.state = 'make'; S.prog = {}; S.song = null; S.res = null; S.saved = false; S.cancel = false; S.off = 0; S.want = false; draw();
    var me = S;
    compose({ character: S.c, theme: S.askTheme || th[1], extra: S.extra }).then(function (r) {
      if (S !== me || me.cancel) return null;
      me.song = r.song; me.source = r.source; me.note = r.note; draw();
      return render(r.song, { characterId: me.c && me.c.id, voice: me.voice, cancelled: function () { return S !== me || me.cancel; }, onProgress: function (p) { if (S === me) { me.prog = p; draw(); } } });
    }).then(function (res) {
      if (!res || S !== me || me.cancel) return;
      me.res = res; me.blob = wav(res.buffer); me.url = URL.createObjectURL(me.blob);
      me.state = 'play'; me.li = -2; draw(); play(0);
      dbPut({ id: 'song_' + Date.now().toString(36), characterId: me.c && me.c.id, title: me.song.title, song: me.song, mode: res.mode, source: me.source, createdAt: Date.now(), blob: me.blob })
        .then(function (o) { me.libId = o.id; return dbPrune(me.c && me.c.id); }).then(function () { return dbAll(me.c && me.c.id); }).then(function (l) { if (S === me) me.lib = l; }).catch(function () {});
    }).catch(function (e) {
      if (S !== me || me.cancel) return;
      me.state = 'error'; me.err = '這次沒有唱成功：' + (e && e.message ? e.message : '請再試一次'); draw();
    });
  }
  function replay(id) {
    var item = (S.lib || []).filter(function (s) { return s.id === id; })[0]; if (!item) return;
    stopAudio(); dropUrl(S);
    S.song = item.song; S.source = item.source; S.note = ''; S.saved = false; S.off = 0; S.res = null;
    S.state = 'make'; S.prog = { step: 'load' }; draw();
    var me = S;
    // 存起來的是混好的 WAV：直接交給播放器；聲波的起伏另外解一次（解不開也照樣播）
    item.blob.arrayBuffer().then(function (ab) { return decode(ab).then(function (x) { return envelopeOf({ sampleRate: SR, getChannelData: function () { return x; } }); }, function () { return null; }); }, function () { return null; }).then(function (env) {
      if (S !== me) return;
      me.blob = item.blob; me.url = URL.createObjectURL(item.blob);
      me.res = { timeline: timeline(item.song, 0), mode: item.mode, why: '', warn: '', env: env };   // 時間軸只用來對歌詞，八度不影響時間
      me.state = 'play'; me.li = -2; draw(); play(0);
    }).catch(function () { if (S === me) { me.state = 'error'; me.err = '這首歌讀不出來了'; draw(); } });
  }
  function saveToPlaylist() {
    toPlaylist({ character: S.c, song: S.song, res: S.res, blob: S.blob })
      .then(function () { if (!S) return; S.saved = true; draw(); toast('已存進「一起聽」的私人歌單'); }, function (e) { toast(e && e.message ? e.message : '沒有存成功'); });
  }
  function toast(t) {
    if (!S) return;
    var n = S.root.querySelector('.yws-toast'); if (!n) { n = el('div', 'yws-toast'); n.setAttribute('role', 'status'); S.root.appendChild(n); }
    n.textContent = t; n.classList.add('on'); clearTimeout(S.toastT); S.toastT = setTimeout(function () { n.classList.remove('on'); }, 2600);
  }
  function onClick(e) {
    if (!S) return;
    if (e.target === S.root) { close(); return; }
    var b = e.target.closest && e.target.closest('[data-y]');
    outUnlock();                                   // 卡片上的任何一次點擊都順便把播放器啟動好
    if (!b) return;
    var y = b.getAttribute('data-y');
    try { if (window.YWAudioUnlock) window.YWAudioUnlock(); } catch (er) { /* 略過 */ }
    if (y === 'close') close();
    else if (y === 'theme') { S.themeI = +b.getAttribute('data-i'); S.askTheme = ''; draw(); }
    else if (y === 'go') start();
    else if (y === 'cancel') { S.cancel = true; S.state = 'pick'; draw(); }
    else if (y === 'again') { stopAudio(); S.state = 'pick'; S.askTheme = ''; dbAll(S.c && S.c.id).then(function (l) { if (S) { S.lib = l; draw(); } }); draw(); }
    else if (y === 'toggle') { if (S.playing) { S.want = false; stopAudio(); syncCtl(); } else play(S.off && S.off < S.res.timeline.total - 0.3 ? S.off : 0); }
    else if (y === 'tapplay') play(S.off && S.off < S.res.timeline.total - 0.3 ? S.off : 0);
    else if (y === 'save') saveToPlaylist();
    else if (y === 'replay') replay(b.getAttribute('data-id'));
  }
  function onInput(e) { if (S && e.target.matches('[data-y="extra"]')) S.extra = e.target.value; }

  /** 打開唱歌卡片。opt：characterId；ask＝使用者說的那句話（例如「唱首晚安曲給我聽」）→ 不用再選，直接照那句話寫歌 */
  function open(opt) {
    opt = opt || {};
    if (S) close();
    var root = el('div', 'yws-root'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'TA 為你唱');
    var card = el('div', 'yws-card'); root.appendChild(card);
    document.body.appendChild(root);
    S = { root: root, card: card, state: 'pick', themeI: 0, c: null, voice: { provider: 'browser' }, cloud: false, lib: [], url: '', off: 0 };
    root.addEventListener('click', onClick); root.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey, true);
    card.innerHTML = '<p class="yws-lead" style="padding:40px 0;text-align:center">讀取中…</p>';
    var me = S, auto = opt.ask ? (wants(opt.ask) || { theme: themeOf(String(opt.ask)), extra: String(opt.ask) }) : opt.autoTheme != null ? { i: opt.autoTheme } : null;
    var pc = opt.characterId ? apiJson('/api/characters/' + encodeURIComponent(opt.characterId)).catch(function () { return null; }) : Promise.resolve(null);
    pc.then(function (c) {
      if (S !== me) return;
      me.c = c;
      me.voice = Object.assign({ provider: 'browser' }, c && c.data && c.data.voice || {});
      me.cloud = me.voice.provider && me.voice.provider !== 'browser';
      return dbAll(c && c.id).then(function (l) { me.lib = l; });
    }).then(function () {
      if (S !== me) return;
      if (auto) { if (auto.i != null) me.themeI = auto.i; else { me.themeI = 5; me.askTheme = auto.theme; me.extra = String(auto.extra || '').slice(0, 60); } start(); }
      else draw();
    });
  }

  // ---------- 不開介面：寫歌＋合成（通話用；歌聲由呼叫的人自己播） ----------
  /** opt：characterId 或 character、theme、extra、quick（預設 true：四句的短歌）、on(stage, data)（'song'：歌寫好了；'progress'：合成進度）
      回傳 { promise, cancel() }；promise → { character, song, source, note, res: { timeline, mode, why, warn, env, buffer }, blob, url, seconds } */
  function perform(opt) {
    opt = opt || {};
    var ctl = { cancelled: false, song: null }, on = typeof opt.on === 'function' ? opt.on : function () {};
    var ac = null; try { ac = window.AbortController ? new AbortController() : null; } catch (e) { ac = null; }
    var sig = ac ? ac.signal : undefined;
    var gone = function () { return ctl.cancelled; };
    var pc = opt.character ? Promise.resolve(opt.character) : opt.characterId ? apiJson('/api/characters/' + encodeURIComponent(opt.characterId)).catch(function () { return null; }) : Promise.resolve(null);
    ctl.promise = pc.then(function (c) {
      var voice = Object.assign({ provider: 'browser' }, c && c.data && c.data.voice || {});
      return compose({ character: c, theme: opt.theme, extra: opt.extra, quick: opt.quick !== false, signal: sig }).then(function (r) {
        if (gone()) throw new Error('cancelled');
        ctl.song = r.song; try { on('song', r); } catch (e) { /* 略過 */ }
        return render(r.song, { characterId: c && c.id, voice: voice, cancelled: gone, before: opt.before, signal: sig, onProgress: function (p) { try { on('progress', p); } catch (e) { /* 略過 */ } } }).then(function (res) {
          if (gone()) throw new Error('cancelled');
          var blob = wav(res.buffer);
          return { character: c, song: r.song, source: r.source, note: r.note, why: r.why || '', res: res, blob: blob, url: URL.createObjectURL(blob), seconds: res.buffer.duration };
        });
      });
    });
    ctl.cancel = function () { ctl.cancelled = true; try { if (ac) ac.abort(); } catch (e) { /* 略過 */ } };
    return ctl;
  }
  /** 存進這台裝置的「TA 唱過的歌」（唱歌卡片裡看得到） */
  function keep(p) {
    return dbPut({ id: 'song_' + Date.now().toString(36), characterId: p.character && p.character.id, title: p.song.title, song: p.song, mode: p.res.mode, source: p.source, createdAt: Date.now(), blob: p.blob })
      .then(function (o) { dbPrune(p.character && p.character.id); return o; });
  }
  /** 存進「一起聽」的私人歌單 */
  function toPlaylist(p) {
    var A = window.__ywAudio;
    if (!A || typeof A.saveSongTrack !== 'function') return Promise.reject(new Error('找不到歌單（一起聽）'));
    var c = p.character, tl = p.res.timeline;
    return A.saveSongTrack({ name: p.song.title, artist: (c ? c.name : 'TA') + (p.res.mode === 'voice' ? ' 演唱' : ' 哼唱'), blob: p.blob || wav(p.res.buffer), lyricsText: lrc(tl), duration: tl.total, characterId: c && c.id })
      .then(null, function (e) { throw new Error('沒有存成功：' + (e && e.message || '')); });
  }

  window.YWSing = {
    open: open, close: close, wants: wants, perform: perform, keep: keep, toPlaylist: toPlaylist,
    compose: compose, render: render, normalize: normalize, timeline: timeline, syllables: syllables, wav: wav, lrc: lrc,
    get state() { return S ? { state: S.state, playing: !!S.playing, needTap: !!S.needTap, mode: S.res ? S.res.mode : '', why: S.res ? S.res.why : '', source: S.source || '', note: [S.res && S.res.warn, S.note].filter(Boolean).join(' '), time: S.off || 0, title: S.song ? S.song.title : '', requests: S.res ? S.res.requests : 0 } : null; },
    _analyze: analyze, _psola: psola, _spansFromSilence: spansFromSilence, _spansFromAlign: spansFromAlign, _parseLyrics: parseLyrics
  };
})();
