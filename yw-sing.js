/* 餘溫 · TA 為你唱
   歌詞由角色的模型寫（只寫原創，不引用現有的歌、不指名真實歌手），歌由 ElevenLabs 做：
   - 完整歌曲（預設）：ElevenLabs Music 作曲、編曲、演唱。唱的是 AI 歌手（照角色設定的「歌手描述」），不是 TA 本人的聲音——介面照實寫。
     先用 composition_plan（段落、每段長度、每句歌詞）讓歌詞準確；不被接受再退回把歌詞寫進 prompt。
   - TA 的聲音清唱（選用、實驗）：角色自己的 ElevenLabs 聲音＋eleven_v3＋[sings] 標籤唱一段副歌。這個標籤不穩定，一次錄兩版讓你換。
     沒有伴奏（對不上拍的伴奏比清唱更怪）。
   做不到的時候（沒有金鑰、方案不支援、額度不足、被拒絕、瀏覽器擋下、連不上）不哼、不用假歌：TA 老實說為什麼今天唱不了，
   歌詞照樣給你看（卡片上可以「念給我聽」），附一句白話的原因與怎麼解決。
   以前的「逐行唸歌詞 → 切音節 → 變調 → 程式合成伴奏」整條路已經拿掉。

   後端：/api/sing/music、/api/sing/voice（yw-music-api.js，跑在頁面裡；用這台裝置存的 ElevenLabs 金鑰直接呼叫 api.elevenlabs.io）。
   出聲：一台 <audio> 播放器（點卡片時啟動；不是由點擊開始的由外殼的 YWVoiceOut 接手；真的被擋就顯示「點一下」，不假裝在播）。
   做好的歌存進這台裝置的「TA 唱過的歌」（IndexedDB），重播、存進歌單都不會再花額度。

   介面：
     YWSing.open({ characterId, ask })     打開唱歌卡片；ask＝使用者說的那句話（有的話直接開始寫歌）
     YWSing.wants(text)                    這句話是不是在請 TA 唱歌（聊天與通話共用）→ null 或 { theme, extra }
     YWSing.perform({ characterId, ... })  不開介面：寫歌＋錄好，回傳 { promise, cancel() }。通話用它，歌由通話自己的播放器播。
                                           失敗時 promise 會 reject，錯誤上有 code／song（寫好的歌詞）／say（TA 說的話）／plain／fix
     YWSing.keep(perf)／YWSing.toPlaylist(perf)  存進「TA 唱過的歌」／「一起聽」的私人歌單（都不會再呼叫 ElevenLabs）
     YWSing.settings(charId)／YWSing.saveSettings(charId, patch)／YWSing.autoSinger(character)  每個角色的唱歌設定（語音設定頁用）
   事件（document）：yw-sing-play { on }——卡片開始／停止出聲（通話畫面用來暫停聆聽）。
   這支檔案載入在外殼（index.html），各畫面用 window.top.YWSing 呼叫。 */
(function () {
  'use strict';
  if (window.YWSing) return;

  var REDUCED = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }

  // ---------- 歌詞切字（通話畫面的歌詞一個字一個 span） ----------
  var CJK = /[぀-ヿ㐀-鿿豈-﫿가-힯]/;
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

  // ---------- 這句話是不是在請 TA 唱歌（聊天與通話共用；通話是語音轉的字，所以口語說法都收） ----------
  // 只認「請 TA 唱」的說法。「你唱歌好好聽」「你會唱歌嗎」「我今天去唱歌」「明天想聽你唱」「唱小聲一點」不算——在通話裡認錯的代價是 TA 突然唱起來。
  var ASK_RES = [
    /(?:唱|哼)(?:一?[首段曲個支點]|一下|幾句|兩句)?(?:歌|曲子?|兒歌)?.{0,4}(?:給|讓)我們?聽?/,
    /(?:想|要|想要|好想)聽(?:你|妳|您|TA)(?:再|也)?.{0,3}(?:唱|哼)/i,
    /(?:幫|給|為|替)我們?(?:唱|哼)/,
    /(?:唱|哼)(?:一?[首段個支]|一下)(?!歌?[的是叫])/,
    /(?:可以|可不可以|能不能|能|可否|要不要|願不願意|願意).{0,4}(?:唱|哼)/,
    /(?:再)?來一?首|再唱一/,
    /(?:唱|哼)(?:歌|首歌|個歌|一下)?(?:吧|啦|嘛|好不好|好嗎|可以嗎)/,
    /(?:唱|哼).{0,5}聽聽/,
    /(?:唱|哼)(?:一?[首段個支])?(?:晚安曲|搖籃曲|安眠曲|情歌|兒歌|生日歌)/,
    /^.{0,2}(?:唱歌|唱首歌|唱一首|唱個歌|唱支歌|哼歌|哼首歌)[吧啊啦嘛呀！!。.\s]*$/,
    /\bsing\b.{0,14}\b(?:song|for me|to me|something)|\bsing (?:me|us)\b|(?:can|could|would|will) you sing/i
  ];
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
    var u = t.replace(/[幫給為替跟對]我/g, '□').replace(/要不要|可不可以|能不能|願不願意|會不會/g, '‹問›');
    if (NOT_RES.some(function (r) { return r.test(u); })) return null;
    return { theme: themeOf(t), extra: t };
  }

  // ---------- 每個角色的唱歌設定（這台裝置） ----------
  // { mode: 'song'＝完整歌曲｜'voice'＝TA 的聲音清唱, singer: 歌手描述（空＝自動）, chatSec: 聊天卡片的歌長, callSec: 通話中的歌長 }
  var CFG_KEY = 'warmth.sing.cfg', CREDIT_KEY = 'warmth.sing.credit', FMT_KEY = 'warmth.sing.fmt';
  var CHAT_SECS = [45, 60, 90], CALL_SECS = [20, 30, 45];
  function cfgAll() { try { var o = JSON.parse(lsGet(CFG_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function autoSinger(c) {
    var d = (c && c.data) || {}, g = String(d.gender || ''), p = String(d.persona || '') + String(d.tagline || '') + String(d.occupation || '');
    var age = parseInt(d.age, 10);
    var male = /男|male|^m$/i.test(g), female = /女|female|^f$/i.test(g);
    var calm = /沉穩|冷靜|穩重|理性|成熟|低沉|內斂|寡言|冷淡|嚴肅/.test(p), bright = /開朗|活潑|陽光|元氣|熱情|天真|調皮|可愛/.test(p), soft = /溫柔|體貼|細心|溫和|安靜|害羞/.test(p);
    var tone = calm ? '沉穩' : bright ? '明亮' : soft ? '溫柔' : '溫暖';
    var who = male ? (age && age < 22 ? '少年感的男聲' : '男聲') : female ? (age && age < 22 ? '清甜的女聲' : '女聲') : '人聲';
    var reg = male ? (calm ? '，中低音' : '，中音') : female ? (bright ? '，明亮' : '，輕柔帶氣音') : '';
    return tone + '的' + who + reg + '，貼近耳邊、咬字清楚';
  }
  function settings(c) {
    var id = c && typeof c === 'object' ? c.id : c, o = (id && cfgAll()[id]) || {};
    var auto = c && typeof c === 'object' ? autoSinger(c) : '';
    return {
      mode: o.mode === 'voice' ? 'voice' : 'song',
      singer: String(o.singer || '').slice(0, 80), singerAuto: auto,
      chatSec: CHAT_SECS.indexOf(+o.chatSec) >= 0 ? +o.chatSec : 60,
      callSec: CALL_SECS.indexOf(+o.callSec) >= 0 ? +o.callSec : 30
    };
  }
  function saveSettings(id, patch) {
    if (!id) return;
    var all = cfgAll(), cur = all[id] || {};
    Object.keys(patch || {}).forEach(function (k) { cur[k] = patch[k]; });
    all[id] = cur; lsSet(CFG_KEY, JSON.stringify(all));
  }
  function canVoice(c) { var v = c && c.data && c.data.voice; return !!(v && v.provider === 'elevenlabs' && v.voiceId); }
  /** 這次要用哪一種唱法。角色選了「TA 的聲音」但聲音不是 ElevenLabs 的：改用完整歌曲 */
  function modeFor(c) { var s = settings(c); return s.mode === 'voice' && canVoice(c) ? 'voice' : 'song'; }

  // ---------- 歌詞的語言 ----------
  function langOf(c) {
    var d = (c && c.data) || {}, nl = String(d.nativeLang || ''), vl = String((d.voice && d.voice.language) || '');
    var l = nl || (/^(ja|ko|en)/i.test(vl) ? vl : '') || 'zh-TW';
    if (/^ja/i.test(l)) return { zh: '日文', en: 'Japanese' };
    if (/^ko/i.test(l)) return { zh: '韓文', en: 'Korean' };
    if (/^en/i.test(l)) return { zh: '英文', en: 'English' };
    if (/^(yue|zh-HK)/i.test(l)) return { zh: '粵語（繁體字）', en: 'Cantonese' };
    if (/^fr/i.test(l)) return { zh: '法文', en: 'French' };
    if (/^es/i.test(l)) return { zh: '西班牙文', en: 'Spanish' };
    if (/^de/i.test(l)) return { zh: '德文', en: 'German' };
    if (/CN|Hans/i.test(l)) return { zh: '簡體中文', en: 'Mandarin Chinese' };
    return { zh: '台灣華語（繁體字）', en: 'Mandarin Chinese (Taiwan)' };
  }

  // ---------- 寫歌詞（角色的模型） ----------
  function apiFetch(path, body, signal) {
    var o = { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined };
    if (signal) o.signal = signal;
    return window.fetch(path, o);
  }
  function apiJson(path) { return apiFetch(path).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error((j && j.error) || 'HTTP ' + r.status); return j; }); }); }
  function extractJson(t) {
    t = String(t || '').replace(/```(?:json)?/gi, '');
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  }
  function personaOf(c) {
    if (!c) return '';
    var d = c.data || {}, bits = [];
    if (d.gender || d.age) bits.push('性別／年齡：' + [d.gender, d.age].filter(Boolean).join('，'));
    if (d.occupation) bits.push('職業：' + d.occupation);
    if (d.persona) bits.push('個性：' + String(d.persona).slice(0, 260));
    if (d.speech && d.speech.notes) bits.push('說話方式：' + String(d.speech.notes).slice(0, 120));
    if (Array.isArray(d.likes) && d.likes.length) bits.push('喜歡：' + d.likes.slice(0, 5).join('、'));
    return bits.join('\n');
  }
  function cleanLine(s) {
    return String(s == null ? '' : s).replace(/^[-*・•]+\s*/, '').replace(/^\d+\s*[.、)）:：]\s*/, '').replace(/^["「『]+|["」』]+$/g, '').replace(/[，。！？、,.!?~～…；;\s]+$/, '').replace(/[\[\]{}<>]/g, '').trim();
  }
  /** 模型只給了文字（不是 JSON）：挑出歌名與一句一句的詞，前半當主歌、後半當副歌 */
  function parseLyrics(t) {
    var title = '', lines = [], chorusAt = -1;
    String(t || '').replace(/```[a-z]*/gi, '').split(/\r?\n/).forEach(function (raw) {
      var s = raw.trim();
      if (!s) return;
      var m = /^(?:歌名|曲名|標題|title)\s*[:：]\s*(.+)$/i.exec(s) || /^《([^》]{1,20})》$/.exec(s);
      if (m) { if (!title) title = m[1].replace(/[《》「」"']/g, '').trim(); return; }
      if (/副歌|chorus/i.test(s) && s.length < 14) { chorusAt = lines.length; return; }
      if (/[:：]$/.test(s) || /^[（(\[【].*[）)\]】]$/.test(s) || /[{}]/.test(s) || /^"?(?:title|style|mood|bpm|verse|chorus|lines)"?\s*:/i.test(s)) return;
      s = cleanLine(s);
      var n = syllables(s).length;
      if (n < 2 || n > 16) return;
      lines.push(s);
    });
    var cut = chorusAt > 0 && chorusAt < lines.length ? chorusAt : Math.ceil(lines.length / 2);
    return { title: title, verse: lines.slice(0, cut), chorus: lines.slice(cut) };
  }
  function askModel(sys, prompt, maxTokens, fast, timeoutMs, signal) {
    return apiFetch('/api/ai/design', { system: sys, prompt: prompt, maxTokens: maxTokens, fast: fast || undefined, timeoutMs: timeoutMs || undefined }, signal).then(function (r) {
      return r.json().then(function (j) { return r.ok ? { text: String(j && j.text || '') } : { text: '', err: String(j && j.error || 'HTTP ' + r.status) }; }, function () { return { text: '', err: 'HTTP ' + r.status }; });
    }, function (e) { if (e && e.name === 'AbortError') throw e; return { text: '', err: '連不到 AI' }; });
  }
  function hasAI() { return apiJson('/api/providers').then(function (j) { return !j || !Array.isArray(j.providers) || j.providers.length > 0; }, function () { return true; }); }
  /** 把寫好的詞整理成一首歌：{ title, style, mood, bpm, sections:[{ name, lines }], lines:[{ text, syl, sec }] } */
  function shape(raw, quick) {
    var vMax = quick ? 2 : 4, cMax = quick ? 2 : 4;
    var take = function (arr, n) { return (Array.isArray(arr) ? arr : []).map(cleanLine).filter(function (s) { var k = syllables(s).length; return k >= 2 && k <= 16; }).slice(0, n); };
    var verse = take(raw.verse, vMax), chorus = take(raw.chorus, cMax);
    if (!chorus.length && verse.length > 2) { chorus = verse.slice(Math.ceil(verse.length / 2)); verse = verse.slice(0, Math.ceil(verse.length / 2)); }
    if (verse.length + chorus.length < 2) return null;
    var sections = [];
    if (verse.length) sections.push({ name: 'Verse', lines: verse });
    if (chorus.length) sections.push({ name: 'Chorus', lines: chorus });
    var lines = [];
    sections.forEach(function (s, si) { s.lines.forEach(function (t) { lines.push({ text: t, syl: syllables(t), sec: si }); }); });
    return {
      title: String(raw.title || '').replace(/[《》「」"']/g, '').trim().slice(0, 20) || '給你的歌',
      style: String(raw.style || '').replace(/[\n\r]/g, ' ').slice(0, 120), mood: String(raw.mood || '').replace(/[\n\r]/g, ' ').slice(0, 80),
      bpm: clamp(Math.round(Number(raw.bpm) || 84), 60, 140), sections: sections, lines: lines
    };
  }
  var DEMO = [
    { title: '晚安曲', theme: /晚安|睡|夜/, style: 'gentle lullaby, soft piano and warm strings', mood: 'tender, sleepy', bpm: 68, verse: ['月光停在窗邊', '把今天輕輕收好'], chorus: ['你閉上眼睛的時候', '我還在這裡'] },
    { title: '雨天的門口', theme: /雨|天氣/, style: 'mellow acoustic ballad, nylon guitar, light rain ambience', mood: 'wistful, warm', bpm: 76, verse: ['雨落在玻璃上', '像誰在小聲敲門'], chorus: ['我把傘留在門口', '等你回來'] },
    { title: '早安', theme: /早|打氣|加油/, style: 'bright acoustic pop, ukulele and handclaps', mood: 'hopeful, cheerful', bpm: 100, verse: ['陽光爬上枕頭', '鬧鐘還沒有響'], chorus: ['今天也要好好的', '我在路口等你'] },
    { title: '小小的心情', theme: /./, style: 'warm indie pop ballad, piano and soft guitar', mood: 'tender, intimate', bpm: 84, verse: ['今天有一點累', '也有一點開心'], chorus: ['說給你聽的時候', '心就亮了'] }
  ];
  function demoSong(theme) { var d = DEMO.filter(function (x) { return x.theme.test(theme || ''); })[0] || DEMO[3]; return shape(d, true); }
  /** 寫歌詞。opt：character、theme、extra（對方說的話）、quick（通話：主歌、副歌各兩句）、signal
      回傳 { song, source: 'ai'|'demo', why: ''|'noai'|'fail', note } */
  function compose(opt) {
    var c = opt.character, theme = opt.theme || '隨意', quick = !!opt.quick, lang = langOf(c), who = c ? c.name : 'TA';
    var vN = quick ? 2 : 4, cN = quick ? 2 : 4;
    var sys = '你是作詞人，替虛構角色「' + who + '」寫一首要唱給對方聽的原創歌的歌詞，並決定曲風。\n規則：\n' +
      '- 歌詞必須是你自己新寫的，不可以引用、改寫或模仿任何現有歌曲；對方點了現成的歌，也只寫一首同樣心情的新歌。\n' +
      '- 不要提到任何真實的歌手、樂團、作曲人或歌名。\n' +
      '- 用' + lang.zh + '。主歌 ' + vN + ' 句、副歌 ' + cN + ' 句，每句 5 到 12 個字（英文每句 4 到 8 個詞），口語、有畫面、好唱，符合角色的個性與對方剛說的話；不要露骨或親密的內容。\n' +
      '- style 與 mood 用英文寫，依角色個性與這首歌的心情決定（例如 warm acoustic pop ballad, piano and soft guitar／tender, hopeful），不要寫人名。\n' +
      '- 只輸出一個 JSON 物件，不要其他文字：{"title":"歌名（8 個字以內）","style":"","mood":"","bpm":84,"verse":["",""],"chorus":["",""]}';
    var prompt = '角色資料：\n' + (personaOf(c) || '（沒有）') + '\n\n主題：' + theme + (opt.extra ? '\n對方說的話：' + String(opt.extra).slice(0, 200) : '') + '\n請寫歌。';
    function fromText(r) {
      var j = extractJson(r.text), raw = j && (Array.isArray(j.verse) || Array.isArray(j.chorus) || Array.isArray(j.lines))
        ? { title: j.title, style: j.style, mood: j.mood, bpm: j.bpm, verse: j.verse || (j.lines || []).map(function (l) { return l && (l.text != null ? l.text : l); }), chorus: j.chorus }
        : parseLyrics(r.text);
      return shape(raw, quick);
    }
    function demo(why, err) {
      return { song: demoSong(theme), source: 'demo', why: why, note: why === 'noai' ? '還沒有接上 AI，這是現成的示範歌詞。' : '這次 AI 沒有寫出歌詞' + (err ? '（' + String(err).split(/[。\n]/)[0].slice(0, 40) + '）' : '') + '，先用現成的示範歌詞。' };
    }
    return hasAI().then(function (ok) {
      if (!ok) return demo('noai');
      return askModel(sys, prompt, quick ? 500 : 900, quick, quick ? 25000 : 60000, opt.signal).then(function (r) {
        var s = r.text ? fromText(r) : null;
        if (s) return { song: s, source: 'ai', why: '', note: '' };
        if (quick) return demo('fail', r.err || '回覆裡找不到歌詞');
        return askModel(sys, prompt, 500, true, 25000, opt.signal).then(function (r2) {   // 再問一次（快一點的那個）
          var s2 = r2.text ? fromText(r2) : null;
          return s2 ? { song: s2, source: 'ai', why: '', note: '' } : demo('fail', r2.err || r.err || '回覆裡找不到歌詞');
        });
      });
    });
  }

  // ---------- 作曲（ElevenLabs Music）：段落與長度 ----------
  /** 前奏 → 主歌 → 副歌 → 尾奏，每段至少 3 秒。回傳 [{ name, ms, lines }] */
  function planOf(song, totalMs, quick) {
    var intro = quick ? 3000 : 5000, outro = quick ? 3000 : 5000, body = Math.max(6000, totalMs - intro - outro);
    var w = song.sections.map(function (s) { var n = s.lines.reduce(function (a, l) { return a + Math.max(4, syllables(l).length); }, 0); return n * (s.name === 'Chorus' ? 1.12 : 1); });
    var sum = w.reduce(function (a, b) { return a + b; }, 0) || 1, out = [{ name: 'Intro', ms: intro, lines: [] }];
    song.sections.forEach(function (s, i) { out.push({ name: s.name === 'Verse' ? 'Verse 1' : s.name, ms: Math.max(3000, Math.round(body * w[i] / sum / 100) * 100), lines: s.lines.slice() }); });
    out.push({ name: 'Outro', ms: outro, lines: [] });
    return out;
  }
  function stylesOf(song, singer, lang) {
    var pos = [song.style || 'warm acoustic pop ballad', song.mood || 'tender', song.bpm + ' bpm', 'lead vocals: ' + singer, 'sung in ' + lang.en, 'clear diction, intimate, original song'].filter(Boolean);
    var neg = ['instrumental only', 'spoken word', 'rap', 'harsh distortion', 'heavy autotune', 'screaming'];
    return { pos: pos, neg: neg };
  }
  /** 三種寫法（不確定 ElevenLabs 現在收哪一種）：上次成功的排第一 */
  function attemptsFor(song, cfg, totalMs, quick, lang) {
    var plan = planOf(song, totalMs, quick), st = stylesOf(song, cfg.singer || cfg.singerAuto, lang);
    var chunks = {
      fmt: 'chunks', body: { model_id: 'music_v2_5', composition_plan: { chunks: plan.map(function (p) {
        return { text: '[' + p.name + ']' + (p.lines.length ? '\n' + p.lines.join('\n') : ''), duration_ms: p.ms,
          positive_styles: st.pos.concat(p.lines.length ? [] : ['instrumental ' + p.name.toLowerCase()]), negative_styles: p.lines.length ? st.neg : st.neg.filter(function (x) { return x !== 'instrumental only'; }).concat(['vocals']) };
      }) } }
    };
    var sections = {
      fmt: 'sections', body: { model_id: 'music_v1', composition_plan: { positive_global_styles: st.pos, negative_global_styles: st.neg, sections: plan.map(function (p) {
        return { section_name: p.name, positive_local_styles: p.lines.length ? [] : ['instrumental'], negative_local_styles: p.lines.length ? [] : ['vocals'], duration_ms: p.ms, lines: p.lines };
      }) } }
    };
    var lyr = song.sections.map(function (s) { return '[' + (s.name === 'Verse' ? 'Verse' : s.name) + ']\n' + s.lines.join('\n'); }).join('\n');
    var prompt = {
      fmt: 'prompt', body: { prompt: ('An original ' + (song.style || 'warm acoustic pop ballad') + ', ' + (song.mood || 'tender') + ', around ' + song.bpm + ' BPM. Lead vocals: ' + (cfg.singer || cfg.singerAuto) +
        '. Sung in ' + lang.en + '. Structure: short instrumental intro, verse, chorus, short outro. Sing exactly these lyrics, nothing else:\n' + lyr).slice(0, 1900), music_length_ms: totalMs, force_instrumental: false }
    };
    var all = [chunks, sections, prompt], last = lsGet(FMT_KEY);
    all.sort(function (a, b) { return (b.fmt === last) - (a.fmt === last); });
    return { attempts: all, plan: plan };
  }
  /** 錯誤：code＋白話的原因＋怎麼解決＋TA 說的話 */
  var WHY = {
    nokey: ['還沒有 ElevenLabs 金鑰', '到「設定 → AI 與語音」填 ElevenLabs 金鑰；作曲要 ElevenLabs 付費方案，每首都會用掉額度。', '今天唱不出來……我還沒有能錄歌的地方。歌詞先寫給你看。'],
    auth: ['ElevenLabs 不接受這把金鑰（可能填錯了，或這把金鑰沒有開作曲權限）', '到「設定 → AI 與語音」重新填一次 ElevenLabs 金鑰。', '錄音那邊不認得我們的鑰匙，今天唱不了。歌詞先寫給你看。'],
    plan: ['你的 ElevenLabs 方案不能用作曲（Music 要付費方案）', '到 ElevenLabs 網站升級方案；或到「設定 → 語音」把 TA 的唱歌方式改成「TA 的聲音清唱」。', '這首歌我錄不起來——錄音那邊說要升級方案。歌詞先給你看。'],
    quota: ['ElevenLabs 的額度不夠了', '到 ElevenLabs 網站看一下用量，或等額度重置之後再請 TA 唱。', '今天的錄音額度用完了，唱不出來。歌詞先寫給你看。'],
    busy: ['ElevenLabs 現在同時處理太多請求', '等一下再請 TA 唱一次。', '錄音那邊現在太忙了，等一下再唱給你聽。歌詞先給你看。'],
    rejected: ['ElevenLabs 拒絕了這首歌（它會擋下太像現有歌曲、或寫了真實歌手名字的內容）', '換個主題再請 TA 唱一次；歌手描述裡不要寫真實歌手的名字。', '錄音那邊說這首歌不能錄……歌詞先給你看，下次我換一首新的。'],
    invalid: ['ElevenLabs 不接受這次的作曲請求', '再試一次；一直這樣的話，到「設定 → 語音」把歌的長度調短一點。', '錄音那邊出了點狀況，這次沒唱成。歌詞先寫給你看。'],
    cors: ['瀏覽器不讓這個網頁直接呼叫 ElevenLabs 的作曲功能', '這是網頁版目前的限制，在這裡沒辦法作曲；可以到「設定 → 語音」改成「TA 的聲音清唱」。', '我連不上錄音的地方……今天唱不了，歌詞先給你看。'],
    network: ['連不上 ElevenLabs', '檢查一下網路，再請 TA 唱一次。', '我連不上錄音的地方……今天唱不了，歌詞先給你看。'],
    timeout: ['等了太久，歌還沒做好', '再試一次；或到「設定 → 語音」把歌的長度調短一點。', '錄了好久都沒好，今天先不唱了。歌詞先給你看。'],
    server: ['ElevenLabs 那邊暫時出錯了', '等一下再請 TA 唱一次。', '錄音那邊出了點狀況，這次沒唱成。歌詞先寫給你看。'],
    novoice: ['TA 的聲音不是 ElevenLabs 的聲音，沒辦法用 TA 自己的聲音唱', '到「設定 → 語音」替 TA 選 ElevenLabs 的聲音，或把唱歌方式改回「完整歌曲」。', '我現在的聲音沒辦法唱歌……歌詞先寫給你看。'],
    model: ['你的 ElevenLabs 帳號不能用 eleven_v3（TA 的聲音清唱要用它）', '到「設定 → 語音」把唱歌方式改回「完整歌曲」。', '我的聲音今天唱不起來……歌詞先寫給你看。'],
    cancelled: ['取消了', '', ''],
    noai: ['還沒有接上 AI，TA 沒辦法自己寫歌，也還沒有地方錄音', '到「設定 → AI 與語音」接上模型；要唱出來還要填 ElevenLabs 金鑰（作曲要付費方案）。', '我還不會自己寫歌……這是一首現成的詞，先念給你聽好嗎？']
  };
  function singError(code, msg, extra) {
    var w = WHY[code] || WHY.server, e = new Error(code);
    e.code = WHY[code] ? code : 'server'; e.plain = w[0]; e.fix = w[1]; e.say = w[2];
    e.detail = /^(rejected|invalid|plan)$/.test(e.code) && msg ? String(msg).slice(0, 160) : '';
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  function readErr(r) {
    return r.json().catch(function () { return {}; }).then(function (j) { return singError((j && j.code) || 'server', j && j.msg); });
  }
  /** 作曲。回傳 { blob, fmt, plan } */
  function recordSong(song, o) {
    var lang = langOf(o.character), A = attemptsFor(song, o.cfg, o.totalMs, o.quick, lang);
    return apiFetch('/api/sing/music', { attempts: A.attempts, timeoutMs: o.timeoutMs || 240000 }, o.signal).then(function (r) {
      if (!r.ok) return readErr(r).then(function (e) { throw e; });
      var fmt = r.headers.get('x-sing-fmt') || '';
      if (fmt) lsSet(FMT_KEY, fmt);
      return r.blob().then(function (b) { return { blob: b.type ? b : new Blob([b], { type: 'audio/mpeg' }), fmt: fmt, plan: fmt === 'prompt' ? null : A.plan, guess: A.plan }; });
    }, function (e) { if (e && e.name === 'AbortError') throw singError('cancelled'); throw singError('network', e && e.message); });
  }
  /** TA 的聲音清唱：副歌（短），卡片一次錄兩版（[sings] 不穩定，給你換；通話只錄一版，不跟 TA 說話的語音搶同時請求數）。回傳 { takes:[blob…], part:[句子] } */
  function recordVoice(song, o) {
    var ch = song.sections.filter(function (s) { return s.name === 'Chorus'; })[0], part = (ch && ch.lines.length ? ch.lines : song.lines.map(function (l) { return l.text; })).slice(0, 4);
    var text = part.map(function (l) { return '[sings] ' + l; }).join('\n');
    var n = o.takes || 2, seeds = []; for (var i = 0; i < n; i++) seeds.push(Math.floor(Math.random() * 4e9));
    return Promise.all(seeds.map(function (sd) {
      return apiFetch('/api/sing/voice', { characterId: o.character && o.character.id, text: text, seed: sd, timeoutMs: 60000 }, o.signal).then(function (r) {
        if (!r.ok) return readErr(r).then(function (e) { return { err: e }; });
        return r.blob().then(function (b) { return { blob: b }; });
      }, function (e) { return { err: e && e.name === 'AbortError' ? singError('cancelled') : singError('network', e && e.message) }; });
    })).then(function (rs) {
      var ok = rs.filter(function (x) { return x.blob; });
      if (!ok.length) throw rs[0].err || singError('server');
      return { takes: ok.map(function (x) { return x.blob; }), part: part };
    });
  }

  // ---------- 時間軸（只對到「一句」：ElevenLabs 沒有回每個字的時間，不假裝逐字對拍） ----------
  /** sections：[{ ms, lines }]（作曲的段落）；dur：實際秒數。歌詞在每段裡平均分配（前面留一點空） */
  function timelineOf(sections, dur) {
    var tot = sections.reduce(function (a, s) { return a + s.ms; }, 0) || 1, k = dur > 0 ? dur / (tot / 1000) : 1, t = 0, lines = [];
    sections.forEach(function (s) {
      var a = t, b = t + s.ms / 1000 * k; t = b;
      if (!s.lines.length) return;
      var lead = Math.min(0.9, (b - a) * 0.08), tail = Math.min(0.6, (b - a) * 0.05), span = Math.max(0.5, b - a - lead - tail);
      var w = s.lines.map(function (l) { return Math.max(3, syllables(l).length); }), sum = w.reduce(function (x, y) { return x + y; }, 0), at = a + lead;
      s.lines.forEach(function (l, i) { var d = span * w[i] / sum; lines.push({ start: at, end: at + d, text: l }); at += d; });
    });
    return { lines: lines, events: [], total: dur > 0 ? dur : t, sync: 'line' };
  }
  function lrc(tl) {
    return tl.lines.map(function (l) { var m = Math.floor(l.start / 60), s = (l.start - m * 60).toFixed(2); return '[' + String(m).padStart(2, '0') + ':' + (s.length < 5 ? '0' + s : s) + ']' + l.text; }).join('\n');
  }

  // ---------- 解碼：長度與音量起伏（畫聲波用） ----------
  function decode(blob) {
    return blob.arrayBuffer().then(function (ab) {
      var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var ctx = new Ctx(1, 1, 22050);
      return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
    }).then(function (buf) {
      var d = buf.getChannelData(0), step = Math.round(buf.sampleRate * 0.04), env = [], peak = 0;
      for (var i = 0; i < d.length; i += step) { var s = 0, e = Math.min(d.length, i + step); for (var k = i; k < e; k += 4) s += d[k] * d[k]; var v = Math.sqrt(s / Math.max(1, (e - i) / 4)); env.push(v); if (v > peak) peak = v; }
      if (peak > 0) for (var j = 0; j < env.length; j++) env[j] = Math.min(1, env[j] / peak);
      return { dur: buf.duration, env: env };
    }).catch(function () {   // 解不開（少見的格式）：用播放器讀長度，聲波用平均的起伏
      return new Promise(function (res) {
        var a = new Audio(), u = URL.createObjectURL(blob), done = function (d) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } res({ dur: d || 0, env: null }); };
        a.preload = 'metadata'; a.onloadedmetadata = function () { done(isFinite(a.duration) ? a.duration : 0); }; a.onerror = function () { done(0); }; a.src = u;
        setTimeout(function () { done(0); }, 6000);
      });
    });
  }

  /** 寫歌＋錄好（卡片與通話共用）。opt：character、theme、extra、quick、mode、signal、on(stage, data)
      回傳 { character, song, source, note, why, res: { timeline, mode, env, takes, fmt, singer }, blob, seconds } */
  function make(opt) {
    var c = opt.character, on = opt.on || function () {}, cfg = settings(c), mode = opt.mode || modeFor(c);
    var quick = !!opt.quick, totalMs = (quick ? cfg.callSec : cfg.chatSec) * 1000;
    on('write');
    return compose({ character: c, theme: opt.theme, extra: opt.extra, quick: quick, signal: opt.signal }).then(function (r) {
      on('song', r);
      if (r.why === 'noai') throw singError('noai', '', { song: r.song, source: r.source });
      on('record', { mode: mode });
      var job = mode === 'voice' ? recordVoice(r.song, { character: c, signal: opt.signal, takes: quick ? 1 : 2 }) : recordSong(r.song, { character: c, cfg: cfg, totalMs: totalMs, quick: quick, signal: opt.signal, timeoutMs: opt.timeoutMs });
      return job.then(function (got) {
        var blob = mode === 'voice' ? got.takes[0] : got.blob, song = r.song;
        // 清唱只唱副歌：這首歌（畫面上的歌詞、通話紀錄、歌單）就是唱出來的那幾句，行號才對得上
        if (mode === 'voice') song = Object.assign({}, r.song, { sections: [{ name: 'Chorus', lines: got.part.slice() }], lines: got.part.map(function (t) { return { text: t, syl: syllables(t), sec: 0 }; }) });
        return decode(blob).then(function (m) {
          var dur = m.dur || totalMs / 1000;
          var tl = mode === 'voice' ? timelineOf([{ ms: dur * 1000, lines: got.part }], dur) : timelineOf(got.plan || got.guess, dur);
          return { character: c, song: song, source: r.source, note: r.note, why: r.why,
            res: { timeline: tl, mode: mode, why: '', warn: '', env: m.env, takes: got.takes || null, part: got.part || null, fmt: got.fmt || '', singer: mode === 'song' ? (cfg.singer || cfg.singerAuto) : '' },
            blob: blob, seconds: dur };
        });
      }, function (e) { e.song = r.song; e.source = r.source; throw e; });
    });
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
  function dbPrune(charId) { return dbAll(charId).then(function (l) { return Promise.all(l.slice(30).map(function (o) { return dbDel(o.id); })); }).catch(function () {}); }   // 每個角色只留最近 30 首
  function record(p) {
    return { id: 'song_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), v: 2, characterId: p.character && p.character.id, title: p.song.title, song: p.song, mode: p.res.mode, source: p.source,
      createdAt: Date.now(), blob: p.blob, takes: p.res.takes, tl: p.res.timeline, singer: p.res.singer || '', seconds: p.seconds };
  }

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
  function stopRead() { if (S && S.reading) { try { S.reading.stop(); } catch (e) { /* 略過 */ } S.reading = null; } try { if (S && S.readSys) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } if (S) S.readSys = false; }
  function stopAudio() {
    if (!S) return;
    clearTimeout(S.watch);
    if (S.url && OUT.url === S.url) { try { outEl().pause(); } catch (e) { /* 略過 */ } }
    if (S.playing) { duckOst(false); announce(false); }
    S.playing = false; S.needTap = false;
    cancelAnimationFrame(S.raf);
  }
  function dropUrls(me) { var us = (me && me.urls) || []; if (me) { me.urls = []; me.url = ''; } setTimeout(function () { us.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } }); }, 1500); }
  function close() {
    if (!S) return;
    stopAudio(); stopRead(); abortJob(S);
    var me = S, root = S.root; S = null;
    dropUrls(me);
    root.classList.add('out');
    setTimeout(function () { root.remove(); }, 320);
    document.removeEventListener('keydown', onKey, true);
  }
  function abortJob(me) { me.cancel = true; clearInterval(me.progT); if (me.ac) { try { me.ac.abort(); } catch (e) { /* 略過 */ } me.ac = null; } }
  function onKey(e) { if (e.key === 'Escape' && S) { e.preventDefault(); close(); } }
  function avatarHtml(c, cls) { var n = String(c && c.name || '?').slice(0, 1); return '<span class="' + (cls || 'yws-av') + '">' + (c && c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>'; }
  function head() {
    var c = S.c;
    return '<header class="yws-head">' + avatarHtml(c) + '<div class="yws-who"><small>SUNG FOR YOU</small><b>' + esc(c ? c.name : 'TA') + ' 為你唱</b></div>' +
      '<button type="button" class="yws-x" data-y="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>';
  }
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>', ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>';
  function lyricsHtml(song, sync) {
    var i = 0;
    return song.sections.map(function (s) {
      return '<div class="yws-sec">' + s.lines.map(function (t) { var k = i++; return '<p class="yws-ln" data-ln="' + k + '">' + esc(t) + '</p>'; }).join('') + '</div>';
    }).join('');
  }
  function modeNote(mode, c) {
    if (mode === 'voice') return '用 TA 自己的聲音清唱一段副歌。<b>實驗功能</b>，有時會念出來而不是唱。';
    return 'TA 寫詞，ElevenLabs 作曲、編曲，由 AI 歌手演唱——不是 TA 本人的聲音。';
  }
  function draw() {
    if (!S) return;
    var h = head(), st = S.state, c = S.c;
    if (st === 'pick') {
      var mode = S.mode, cv = canVoice(c);
      h += '<div class="yws-body"><p class="yws-lead">想聽 TA 唱什麼？</p>' +
        '<div class="yws-chips" role="group" aria-label="主題">' + THEMES.map(function (t, i) { return '<button type="button" class="yws-chip" data-y="theme" data-i="' + i + '" aria-pressed="' + (S.themeI === i) + '">' + esc(t[0]) + '</button>'; }).join('') + '</div>' +
        '<label class="yws-fld"><span>想補充的話（選填）</span><input type="text" maxlength="60" data-y="extra" placeholder="例如：今天考試考完了" value="' + esc(S.extra || '') + '"></label>' +
        (cv ? '<div class="yws-seg" role="group" aria-label="唱歌方式"><button type="button" data-y="mode" data-m="song" aria-pressed="' + (mode === 'song') + '">完整歌曲</button><button type="button" data-y="mode" data-m="voice" aria-pressed="' + (mode === 'voice') + '">TA 的聲音清唱</button></div>' : '') +
        '<p class="yws-how">' + modeNote(mode, c) + '</p>' +
        (lsGet(CREDIT_KEY) ? '' : '<div class="yws-credit" role="note"><p>作曲要 <b>ElevenLabs 付費方案</b>，每唱一首都會用掉額度；做好的歌會存在這台裝置，重聽不用再花。</p><button type="button" data-y="credit">知道了</button></div>') +
        '<button type="button" class="yws-go" data-y="go">請 TA 唱</button>';
      if (S.lib && S.lib.length) h += '<h4 class="yws-sub">TA 唱過的歌<em>' + S.lib.length + '</em></h4><div class="yws-lib">' + S.lib.slice(0, 12).map(function (s) {
        var kind = s.mode === 'song' ? '完整歌曲' : s.mode === 'voice' ? (s.v === 2 ? 'TA 的聲音' : 'TA 的聲音（舊版）') : '哼唱（舊版）';
        return '<button type="button" class="yws-libi" data-y="replay" data-id="' + esc(s.id) + '"><b>' + esc(s.title) + '</b><span>' + kind + ' · ' + new Date(s.createdAt).toLocaleDateString('zh-TW') + '</span></button>';
      }).join('') + '</div>';
      h += '</div>';
    } else if (st === 'make') {
      var p = S.prog || {}, label = p.step === 'record' ? (S.mode === 'voice' ? 'TA 在試唱' : '錄音中') : p.step === 'load' ? '讀取中' : 'TA 在寫歌';
      h += '<div class="yws-body yws-make" data-step="' + esc(p.step || 'write') + '"><div class="yws-orb" aria-hidden="true"><i></i><i></i><i></i></div><p class="yws-step" role="status">' + esc(label) + '<span class="yws-dots" aria-hidden="true"><i></i><i></i><i></i></span></p>' +
        '<div class="yws-bar"><i></i></div>' + (S.song ? '<p class="yws-title-s">《' + esc(S.song.title) + '》</p><div class="yws-pre" aria-hidden="true">' + S.song.lines.slice(0, 2).map(function (l) { return '<p>' + esc(l.text) + '</p>'; }).join('') + '</div>' : '') +
        '<button type="button" class="yws-ghost" data-y="cancel">取消</button></div>';
    } else if (st === 'play') {
      var R = S.res, voice = R.mode === 'voice', old = R.mode === 'hum' || !!R.legacy;
      h += '<div class="yws-body yws-stage"><p class="yws-title">《' + esc(S.song.title) + '》</p>' +
        '<p class="yws-tags">' + (R.mode === 'song' ? '<span class="v">完整歌曲</span>' + (R.singer ? '<span>' + esc(R.singer.split('，')[0]) + '</span>' : '') : voice && !old ? '<span class="v">TA 的聲音</span><span>實驗</span>' : '<span>舊版合成</span>') +
        (S.source === 'demo' ? '<span>示範歌詞</span>' : '<span>原創</span>') + '</p>' +
        (S.note ? '<p class="yws-note">' + esc(S.note) + '</p>' : '') +
        (voice && !old ? '<p class="yws-how">實驗功能，有時會念出來而不是唱。</p>' : R.mode === 'song' ? '<p class="yws-how">AI 歌手演唱，不是 TA 本人的聲音。</p>' : '') +
        '<div class="yws-vizbox"><canvas class="yws-viz" width="640" height="96" aria-hidden="true"></canvas>' +
        '<button type="button" class="yws-tap" data-y="tapplay" hidden><span>點一下，聽 TA 唱</span></button></div>' +
        '<div class="yws-lyr" aria-live="off">' + S.tl.lines.map(function (l, i) { return '<p class="yws-ln" data-ln="' + i + '">' + esc(l.text) + '</p>'; }).join('') + '</div>' +
        '<div class="yws-time"><span data-y="cur">0:00</span><div class="yws-prog"><i></i></div><span>' + fmt(S.tl.total) + '</span></div>' +
        (R.takes && R.takes.length > 1 ? '<div class="yws-takes" role="group" aria-label="版本">' + R.takes.map(function (b, i) { return '<button type="button" data-y="take" data-i="' + i + '" aria-pressed="' + (S.take === i) + '">第 ' + (i + 1) + ' 版</button>'; }).join('') + '</div>' : '') +
        '<div class="yws-ctl"><button type="button" class="yws-ghost" data-y="again">換一首</button><button type="button" class="yws-play" data-y="toggle" aria-label="播放"></button><button type="button" class="yws-ghost" data-y="save"' + (S.saved ? ' disabled' : '') + '>' + (S.saved ? '已存進歌單' : '存進歌單') + '</button></div></div>';
    } else if (st === 'unsung') {
      var E = S.fail || {};
      h += '<div class="yws-body yws-unsung">' + (S.song ? '<p class="yws-title">《' + esc(S.song.title) + '》</p>' : '') +
        '<blockquote class="yws-say">' + avatarHtml(c, 'yws-av yws-av-s') + '<p>' + esc(E.say || '今天唱不出來……') + '</p></blockquote>' +
        (S.song ? '<div class="yws-lyr yws-lyr-still">' + lyricsHtml(S.song) + '</div>' : '') +
        '<div class="yws-why" role="note"><b>' + esc(E.plain || '這次沒有唱成') + '</b><span>' + esc(E.fix || '') + '</span>' + (E.detail ? '<small>ElevenLabs：' + esc(E.detail) + '</small>' : '') + '</div>' +
        '<div class="yws-ctl">' + (S.song ? '<button type="button" class="yws-ghost" data-y="read" aria-pressed="' + (!!S.reading || !!S.readSys) + '">' + (S.reading || S.readSys ? '停' : '念給我聽') + '</button>' : '') +
        '<button type="button" class="yws-ghost" data-y="retry">再試一次</button></div></div>';
    } else if (st === 'error') {
      h += '<div class="yws-body"><p class="yws-lead">' + esc(S.err || '沒有唱成功') + '</p><button type="button" class="yws-go" data-y="again">再試一次</button></div>';
    }
    S.card.innerHTML = h;
    S.card.setAttribute('data-st', st);
    if (st === 'make') progress();
    if (st === 'play') { S.canvas = S.card.querySelector('.yws-viz'); S.li = -2; syncCtl(); paint(); if (!S.playing) showAt(S.off || 0); }
  }
  /** 準備中的進度條：作曲要多久不知道，照經過的時間慢慢往前（不會到底） */
  function progress() {
    var bar = S && S.card.querySelector('.yws-bar i'); if (!bar) return;
    var p = S.prog || {}, t = (Date.now() - (S.t0 || Date.now())) / 1000, expect = S.mode === 'voice' ? 14 : 20 + (S.cfg ? S.cfg.chatSec : 60) * 0.6;
    var pct = p.step === 'record' ? 22 + 70 * (1 - Math.exp(-((Date.now() - (S.tr || Date.now())) / 1000) / expect)) : p.step === 'load' ? 90 : 4 + 16 * (1 - Math.exp(-t / 8));
    bar.style.width = pct.toFixed(1) + '%';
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
    outWire(); stopRead();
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
    clearTimeout(S.watch);
    S.watch = setTimeout(function () { if (S === me && me.state === 'play' && !me.needTap && !me.playing && me.want) { me.needTap = true; syncCtl(); } }, 4500);
    S.want = true;
  }
  function showAt(t) {
    if (!S || S.state !== 'play') return;
    var tl = S.tl;
    var cur = S.card.querySelector('[data-y="cur"]'); if (cur) cur.textContent = fmt(t);
    var pg = S.card.querySelector('.yws-prog i'); if (pg) pg.style.width = Math.min(100, 100 * t / Math.max(0.1, tl.total)) + '%';
    var li = -1; tl.lines.forEach(function (l, i) { if (t >= l.start - 0.35) li = i; });
    if (li >= 0 && t > tl.lines[li].end + 2.5 && (li === tl.lines.length - 1 || tl.lines[li + 1].start - tl.lines[li].end > 2.5)) li = -1 - li;   // 間奏、尾奏：沒有一句亮著
    if (li !== S.li) {
      S.li = li;
      var on = li >= 0 ? li : -1, past = li >= 0 ? li : -1 - li + 1;
      S.card.querySelectorAll('.yws-lyr .yws-ln').forEach(function (p, i) { p.classList.toggle('on', i === on); p.classList.toggle('past', i < past && i !== on); });
      var onEl = S.card.querySelector('.yws-lyr .yws-ln.on'), box = S.card.querySelector('.yws-lyr');
      if (onEl && box) { var y = onEl.offsetTop - box.clientHeight / 2 + onEl.offsetHeight / 2; if (box.scrollTo && !REDUCED) box.scrollTo({ top: y, behavior: 'smooth' }); else box.scrollTop = y; }
    }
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
  function setPerf(me, p) {
    me.song = p.song; me.source = p.source; me.note = p.note || ''; me.res = p.res; me.tl = p.res.timeline; me.blob = p.blob; me.take = 0;
    me.urls = (p.res.takes || [p.blob]).map(function (b) { return URL.createObjectURL(b); });
    me.url = me.urls[0];
  }
  function start() {
    if (!S) return;
    var th = THEMES[S.themeI] || THEMES[5];
    stopAudio(); stopRead(); dropUrls(S); abortJob(S);
    S.state = 'make'; S.prog = { step: 'write' }; S.song = null; S.res = null; S.saved = false; S.cancel = false; S.off = 0; S.want = false; S.fail = null; S.t0 = Date.now(); S.tr = 0;
    S.cfg = settings(S.c); S.mode = S.pickMode || modeFor(S.c);
    var me = S;
    try { me.ac = window.AbortController ? new AbortController() : null; } catch (e) { me.ac = null; }
    me.progT = setInterval(function () { if (S === me && me.state === 'make') progress(); }, 400);
    draw();
    make({ character: S.c, theme: S.askTheme || th[1], extra: S.extra, mode: S.mode, signal: me.ac ? me.ac.signal : undefined, on: function (k, d) {
      if (S !== me || me.cancel) return;
      if (k === 'song') { me.song = d.song; me.source = d.source; me.note = d.note; draw(); }
      if (k === 'record') { me.prog = { step: 'record' }; me.tr = Date.now(); draw(); }
    } }).then(function (p) {
      if (S !== me || me.cancel) return;
      clearInterval(me.progT); me.ac = null; me.calls++;
      setPerf(me, p);
      me.state = 'play'; me.li = -2; draw(); play(0);
      var rec = record(p);
      dbPut(rec).then(function (o) { me.libId = o.id; return dbPrune(me.c && me.c.id); }).then(function () { return dbAll(me.c && me.c.id); }).then(function (l) { if (S === me) me.lib = l; }).catch(function () {});
    }).catch(function (e) {
      if (S !== me || me.cancel) return;
      clearInterval(me.progT); me.ac = null;
      if (e && e.code === 'cancelled') return;
      if (e && e.code) { me.calls++; me.state = 'unsung'; me.fail = e; me.song = e.song || me.song; me.source = e.source || me.source; draw(); return; }
      me.state = 'error'; me.err = '這次沒有唱成功：' + (e && e.message ? e.message : '請再試一次'); draw();
    });
  }
  function replay(id) {
    var item = (S.lib || []).filter(function (s) { return s.id === id; })[0]; if (!item) return;
    stopAudio(); stopRead(); dropUrls(S);
    S.song = item.song; S.source = item.source; S.note = ''; S.saved = false; S.off = 0; S.res = null;
    S.state = 'make'; S.prog = { step: 'load' }; S.t0 = Date.now(); draw();
    var me = S, blob = item.blob;
    // 存起來的是做好的音檔：直接交給播放器（不會再呼叫 ElevenLabs）；長度與聲波的起伏另外解一次
    decode(blob).then(function (m) {
      if (S !== me) return;
      var song = item.song || { title: item.title, lines: [], sections: [] };
      if (!song.sections) song.sections = [{ name: 'Verse', lines: (song.lines || []).map(function (l) { return l.text; }) }];
      var tl = item.tl || timelineOf([{ ms: (m.dur || 30) * 1000, lines: song.sections[0].lines }], m.dur || 30);
      me.song = song;
      setPerf(me, { song: song, source: item.source, note: '', blob: blob, res: { timeline: tl, mode: item.mode, env: m.env, takes: item.takes || null, part: item.tl ? item.tl.lines.map(function (l) { return l.text; }) : null, singer: item.singer || '', legacy: item.v !== 2 } });
      me.state = 'play'; me.li = -2; draw(); play(0);
    }).catch(function () { if (S === me) { me.state = 'error'; me.err = '這首歌讀不出來了'; draw(); } });
  }
  function switchTake(i) {
    if (!S || !S.res || !S.urls || !S.urls[i] || S.take === i) return;
    stopAudio();
    S.take = i; S.url = S.urls[i]; S.blob = S.res.takes[i]; S.off = 0;
    decode(S.blob).then(function (m) { if (!S || S.take !== i) return; S.res.env = m.env; if (m.dur) { S.tl = timelineOf([{ ms: m.dur * 1000, lines: S.res.part || S.tl.lines.map(function (l) { return l.text; }) }], m.dur); S.res.timeline = S.tl; } draw(); });
    draw(); play(0);
  }
  function readAloud() {
    if (!S || !S.song) return;
    if (S.reading || S.readSys) { stopRead(); draw(); return; }
    var me = S, text = S.song.title + '。' + S.song.lines.map(function (l) { return l.text; }).join('，'), V = window.YWVoiceOut;
    var sys = function () {
      try {
        var u = new SpeechSynthesisUtterance(text), v = me.c && me.c.data && me.c.data.voice || {};
        u.lang = v.language || 'zh-TW'; u.rate = clamp(v.rate || 1, 0.6, 1.6);
        u.onend = u.onerror = function () { if (S === me) { me.readSys = false; draw(); } };
        speechSynthesis.cancel(); speechSynthesis.speak(u); me.readSys = true;
      } catch (e) { me.readSys = false; }
      draw();
    };
    if (V && V.speak && me.c && me.c.data && me.c.data.voice && me.c.data.voice.provider !== 'browser') {
      var h = V.speak({ text: text, characterId: me.c.id });
      me.reading = h; draw();
      h.done.then(function (r) { if (S !== me || me.reading !== h) return; me.reading = null; if (r === 'none') sys(); else draw(); });
    } else sys();
  }
  function saveToPlaylist() {
    toPlaylist({ character: S.c, song: S.song, res: Object.assign({}, S.res, { timeline: S.tl }), blob: S.blob, source: S.source, seconds: S.tl.total })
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
    else if (y === 'mode') { S.mode = S.pickMode = b.getAttribute('data-m') === 'voice' ? 'voice' : 'song'; if (S.c) saveSettings(S.c.id, { mode: S.mode }); draw(); }
    else if (y === 'credit') { lsSet(CREDIT_KEY, '1'); draw(); }
    else if (y === 'go') { lsSet(CREDIT_KEY, '1'); start(); }
    else if (y === 'cancel') { abortJob(S); S.state = 'pick'; draw(); }
    else if (y === 'again') { stopAudio(); stopRead(); S.state = 'pick'; S.askTheme = ''; dbAll(S.c && S.c.id).then(function (l) { if (S) { S.lib = l; draw(); } }); draw(); }
    else if (y === 'retry') { stopRead(); start(); }
    else if (y === 'read') readAloud();
    else if (y === 'toggle') { if (S.playing) { S.want = false; stopAudio(); syncCtl(); } else play(S.off && S.off < S.tl.total - 0.3 ? S.off : 0); }
    else if (y === 'tapplay') play(S.off && S.off < S.tl.total - 0.3 ? S.off : 0);
    else if (y === 'take') switchTake(+b.getAttribute('data-i'));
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
    S = { root: root, card: card, state: 'pick', themeI: 0, c: null, lib: [], url: '', urls: [], off: 0, mode: 'song', calls: 0 };
    root.addEventListener('click', onClick); root.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey, true);
    card.innerHTML = '<p class="yws-lead" style="padding:40px 0;text-align:center">讀取中…</p>';
    var me = S, auto = opt.ask ? (wants(opt.ask) || { theme: themeOf(String(opt.ask)), extra: String(opt.ask) }) : opt.autoTheme != null ? { i: opt.autoTheme } : null;
    var pc = opt.characterId ? apiJson('/api/characters/' + encodeURIComponent(opt.characterId)).catch(function () { return null; }) : Promise.resolve(null);
    pc.then(function (c) {
      if (S !== me) return;
      me.c = c; me.mode = modeFor(c);
      return dbAll(c && c.id).then(function (l) { me.lib = l; });
    }).then(function () {
      if (S !== me) return;
      if (auto) { if (auto.i != null) me.themeI = auto.i; else { me.themeI = 5; me.askTheme = auto.theme; me.extra = String(auto.extra || '').slice(0, 60); } start(); }
      else draw();
    });
  }

  // ---------- 不開介面：寫歌＋錄好（通話用；歌由呼叫的人自己播） ----------
  /** opt：characterId 或 character、theme、extra、quick（預設 true：通話的長度）、timeoutMs、on(stage, data)（'song'：詞寫好了；'record'：開始錄）
      回傳 { promise, cancel() }。promise → { character, song, source, note, why, res: { timeline, mode, env, takes, singer }, blob, url, seconds }
      失敗 → Error（code、plain、fix、say、song） */
  function perform(opt) {
    opt = opt || {};
    var ctl = { cancelled: false, song: null }, on = typeof opt.on === 'function' ? opt.on : function () {};
    var ac = null; try { ac = window.AbortController ? new AbortController() : null; } catch (e) { ac = null; }
    var pc = opt.character ? Promise.resolve(opt.character) : opt.characterId ? apiJson('/api/characters/' + encodeURIComponent(opt.characterId)).catch(function () { return null; }) : Promise.resolve(null);
    ctl.promise = pc.then(function (c) {
      return make({ character: c, theme: opt.theme, extra: opt.extra, quick: opt.quick !== false, timeoutMs: opt.timeoutMs, signal: ac ? ac.signal : undefined, on: function (k, d) {
        if (ctl.cancelled) return;
        if (k === 'song') ctl.song = d.song;
        try { on(k, d); } catch (e) { /* 略過 */ }
      } });
    }).then(function (p) {
      if (ctl.cancelled) throw singError('cancelled');
      p.url = URL.createObjectURL(p.blob);
      return p;
    });
    ctl.cancel = function () { ctl.cancelled = true; try { if (ac) ac.abort(); } catch (e) { /* 略過 */ } };
    return ctl;
  }
  /** 存進這台裝置的「TA 唱過的歌」（唱歌卡片裡看得到） */
  function keep(p) { return dbPut(record(p)).then(function (o) { dbPrune(p.character && p.character.id); return o; }); }
  /** 存進「一起聽」的私人歌單（用已經做好的音檔，不會再呼叫 ElevenLabs） */
  function toPlaylist(p) {
    var A = window.__ywAudio;
    if (!A || typeof A.saveSongTrack !== 'function') return Promise.reject(new Error('找不到歌單（一起聽）'));
    var c = p.character, tl = p.res.timeline, who = c ? c.name : 'TA';
    return A.saveSongTrack({ name: p.song.title, artist: p.res.mode === 'song' ? who + ' 寫詞・AI 歌手演唱' : who + ' 清唱', blob: p.blob, lyricsText: lrc(tl), duration: p.seconds || tl.total, characterId: c && c.id })
      .then(null, function (e) { throw new Error('沒有存成功：' + (e && e.message || '')); });
  }

  window.YWSing = {
    open: open, close: close, wants: wants, perform: perform, keep: keep, toPlaylist: toPlaylist,
    settings: settings, saveSettings: saveSettings, autoSinger: autoSinger, canVoice: canVoice, CHAT_SECS: CHAT_SECS, CALL_SECS: CALL_SECS,
    syllables: syllables, lrc: lrc, why: function (code) { var w = WHY[code]; return w ? { plain: w[0], fix: w[1], say: w[2] } : null; },
    get state() { return S ? { state: S.state, playing: !!S.playing, needTap: !!S.needTap, mode: S.res ? S.res.mode : S.mode, source: S.source || '', note: S.note || '', time: S.off || 0, title: S.song ? S.song.title : '', take: S.take || 0, takes: S.res && S.res.takes ? S.res.takes.length : 0, fail: S.fail ? { code: S.fail.code, plain: S.fail.plain, fix: S.fail.fix, say: S.fail.say } : null, reading: !!(S.reading || S.readSys), calls: S.calls } : null; },
    _compose: compose, _attempts: attemptsFor, _timeline: timelineOf, _parseLyrics: parseLyrics, _plan: planOf
  };
})();
