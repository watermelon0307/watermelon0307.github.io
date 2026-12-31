/* 餘溫 · TA 為你唱
   歌詞由角色的模型寫（只寫原創，不引用現有的歌、不指名真實歌手），歌由 ElevenLabs 做：
   - 完整歌曲（預設）：ElevenLabs Music 作曲、編曲、演唱。唱的是 AI 歌手（照角色設定的「歌手描述」），不是 TA 本人的聲音——介面照實寫。
     先用 composition_plan（段落、每段長度、每句歌詞）讓歌詞準確；不被接受再退回把歌詞寫進 prompt。
   - 授權清唱：請 Eleven Music 先唱原創人聲，再用 Voice Changer v2 的 singing 模式換成已確認授權的角色音色。
     兩段都會計費。清唱音軌是否完全沒有伴奏，依生成結果而定。
   做不到的時候（沒有金鑰、方案不支援、額度不足、被拒絕、瀏覽器擋下、連不上）不哼、不用假歌：TA 老實說為什麼今天唱不了，
   歌詞照樣給你看（卡片上可以「念給我聽」），附一句白話的原因與怎麼解決。
   以前的「逐行唸歌詞 → 切音節 → 變調 → 程式合成伴奏」整條路已經拿掉。

   後端：/api/sing/music、/api/sing/voice（yw-music-api.js，跑在頁面裡；用這台裝置存的 ElevenLabs 金鑰直接呼叫 api.elevenlabs.io）。
   出聲：一台 <audio> 播放器（點卡片時啟動；不是由點擊開始的由外殼的 YWVoiceOut 接手；真的被擋就顯示「點一下」，不假裝在播）。
   做好的歌存進這台裝置的「TA 唱過的歌」（IndexedDB），重播、存進歌單都不會再花額度。
   作曲中關掉卡片：歌在背景繼續做，做好照樣存起來；只有「取消這首」才真的中止。

   介面：
     YWSing.open({ characterId, ask })     打開唱歌卡片；ask＝使用者在聊天裡說的那句話（帶進選主題畫面，按「請 TA 唱」才開始：每首都會用掉額度）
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

  var REDUCED = false;   // 系統「減少動態效果」：跟著設定即時改（不是只在載入時讀一次）
  (function () { try { var mq = matchMedia('(prefers-reduced-motion: reduce)'); REDUCED = mq.matches; var f = function (e) { REDUCED = e.matches; }; if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); } catch (e) { REDUCED = false; } })();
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
      else if (/[A-Za-z0-9'’À-ÖØ-öø-ÿ]/.test(ch)) word += ch;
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
    /\bI (?:can|will|could|wanna|want to|am going to|'ll)\b.{0,10}sing|\bstop sing|\bnot sing|\bdon'?t sing|\bno more sing/i,
    // 現在每次認成要歌都是一首付費作曲：評論唱過的歌、使用者自己要唱、問問題，都不算
    /(?:唱|哼).{0,5}□聽?(?:的|那|過)|(?:唱|哼)歌的/,                     // 「好喜歡你唱給我聽的歌」「你剛剛唱給我聽那首」「可以唱歌的地方」
    /(?:唱|哼).{0,6}給(?:你|妳|別人|大家|他|她|朋友)們?聽|我(?:能|可以|可不可以|先|也|換)(?:來)?(?:唱|哼)|換我/,   // 「我能唱歌給你聽嗎」「你要不要唱歌給別人聽」
    /多久|很久|多高|多低|多少|幾分鐘|怎麼唱/                              // 「唱一首歌要很久嗎」「你能唱多高」
  ];
  // 感謝、回顧剛剛唱過的（「謝謝你唱歌給我聽」「上次你唱給我聽…」）：除非同時說了「再、換、另一首」
  var RETRO = /謝謝|謝啦|感謝|剛剛|剛才|上次|昨天|之前|前幾天|那天|你又|又(?:唱|哼)|唱過/, AGAIN = /再|換一?首|另一首|下一首|one more|another|again/i;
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
    if (RETRO.test(t) && !AGAIN.test(t)) return null;
    return { theme: themeOf(t), extra: t };
  }

  // ---------- 每個角色的唱歌設定（這台裝置） ----------
  // { mode: 'song'＝完整歌曲｜'voice'＝TA 的聲音清唱, singer: 歌手描述（空＝自動）, chatSec: 聊天卡片的歌長, callSec: 通話中的歌長 }
  var CFG_KEY = 'warmth.sing.cfg', CREDIT_KEY = 'warmth.sing.credit', FMT_KEY = 'warmth.sing.fmt';
  var CHAT_SECS = [45, 60, 90], CALL_SECS = [20, 30, 45];
  function cfgAll() { try { var o = JSON.parse(lsGet(CFG_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  /** 歌手的性別：語音設定頁選的 → 角色資料的性別（先認「女／female」，"female" 裡也有 male）→ 人設裡的「她／他」→ 不知道（''） */
  function sexOf(c, o) {
    if (o && (o.sex === 'male' || o.sex === 'female')) return o.sex;
    var d = (c && c.data) || {}, g = String(d.gender || '').trim();
    if (/^(?:f|female|woman|girl)\b|女/i.test(g)) return 'female';
    if (/^(?:m|male|man|boy)\b|男/i.test(g)) return 'male';
    var p = String(d.persona || '') + String(d.tagline || ''), he = (p.match(/他/g) || []).length, she = (p.match(/她/g) || []).length;
    if (she >= 2 && she > he) return 'female';
    if (he >= 2 && he > she) return 'male';
    return '';
  }
  /** 自動的歌手描述（中文，給人看；送給 ElevenLabs 時由 singerEn 轉成英文） */
  function autoSinger(c, sexIn) {
    var d = (c && c.data) || {}, p = String(d.persona || '') + String(d.tagline || '') + String(d.occupation || '');
    var age = parseInt(d.age, 10), sex = sexIn || sexOf(c) || 'female';
    var male = sex === 'male', female = !male;
    var calm = /沉穩|冷靜|穩重|理性|成熟|低沉|內斂|寡言|冷淡|嚴肅/.test(p), bright = /開朗|活潑|陽光|元氣|熱情|天真|調皮|可愛/.test(p), soft = /溫柔|體貼|細心|溫和|安靜|害羞/.test(p);
    var tone = calm ? '沉穩' : bright ? '明亮' : soft ? '溫柔' : '溫暖';
    var who = male ? (age && age < 22 ? '少年感的男聲' : '男聲') : (age && age < 22 ? '清甜的女聲' : '女聲');
    var reg = male ? (calm ? '，中低音' : '，中音') : female ? (bright ? '，明亮' : '，輕柔帶氣音') : '';
    return tone + '的' + who + reg + '，貼近耳邊、咬字清楚';
  }
  // 歌手描述 → 送給 ElevenLabs 的英文（它只聽得懂英文的風格描述；人聲性別一定要明寫，沒寫它多半用女聲）
  var SING_EN = [[/溫暖/, 'warm', 1], [/溫柔|柔和|溫和/, 'gentle', 1], [/沉穩|穩重/, 'calm', 1], [/明亮|陽光/, 'bright', 1], [/清甜|甜美/, 'sweet', 1], [/輕柔/, 'soft', 1], [/氣音/, 'breathy', 1],
    [/少年/, 'youthful', 1], [/成熟/, 'mature', 1], [/沙啞|煙嗓/, 'husky', 1], [/慵懶/, 'laid-back', 1], [/磁性/, 'velvety', 1], [/空靈/, 'airy', 1], [/有力|宏亮/, 'powerful', 1],
    [/低沉|渾厚/, 'deep', 1], [/中低音/, 'baritone', 1], [/中音/, 'mid-range', 1], [/高音|清亮/, 'high clear', 1],          // 音域放最後：gentle mid-range voice
    [/貼近耳邊|耳語|悄悄/, 'intimate close-mic', 0], [/咬字清楚/, 'clear diction', 0], [/假音/, 'falsetto', 0], [/抒情/, 'lyrical', 0]];
  function singerEn(cfg) {
    var txt = String(cfg.singer || cfg.singerAuto || ''), sex = cfg.sex || cfg.sexAuto || 'female';
    if (/女|female|woman/i.test(txt) && !/男|\bmale\b|\bman\b/i.test(txt)) sex = 'female';
    else if (/男|\bmale\b|\bman\b/i.test(txt) && !/女|female|woman/i.test(txt)) sex = 'male';
    var duet = /對唱|合唱|duet/i.test(txt), head = duet ? 'duet, male and female vocals' : sex === 'male' ? 'male vocal' : 'female vocal';
    if (/^[\x00-\x7f]*$/.test(txt) && txt.trim()) {   // 自己用英文寫的：照寫（拿掉真實歌手）；沒寫性別就補在最前面
      var t = cleanStyle(txt);
      return /\b(?:male|female|duet)\b/i.test(t) ? t : head + (t ? ', ' + t : '');
    }
    var tim = [], dl = [];
    SING_EN.forEach(function (m) { if (m[0].test(txt)) (m[2] ? tim : dl).push(m[1]); });
    if (!tim.length) tim = sex === 'male' ? ['warm', 'deep'] : ['soft', 'clear'];
    return [head, tim.join(' ') + ' voice'].concat(dl).join(', ');
  }
  /** 模型寫的曲風／情緒、使用者寫的歌手描述：拿掉「像某某」「in the style of 某某」這類指名真實歌手的寫法（ElevenLabs 會拒絕） */
  function cleanStyle(s) {
    return String(s == null ? '' : s).replace(/[\n\r]+/g, ' ')
      .replace(/\b(?:in the (?:style|vein) of|style of|inspired by|influenced by|reminiscent of|sounds? like|similar to|à la|a la|feat\.?|featuring|ft\.)\s+[^,;:()]*/gi, ' ')
      .replace(/(?:^|[\s,])(?:like|by)\s+[A-Z][^,;:()]*/g, ' ')
      .replace(/像[^，,、。；;\s]{1,16}?(?:那樣|一樣|的風格|的感覺|的聲音)的?/g, ' ')
      .split(/\s*[,，、]\s*/).map(function (x) { return x.replace(/\s{2,}/g, ' ').trim(); }).filter(Boolean).join(', ');
  }
  function settings(c) {
    var id = c && typeof c === 'object' ? c.id : c, o = (id && cfgAll()[id]) || {};
    var isC = c && typeof c === 'object', sexSet = o.sex === 'male' || o.sex === 'female' ? o.sex : '', sexAuto = isC ? (sexOf(c) || '') : '';
    return {
      mode: o.mode === 'voice' ? 'voice' : 'song',
      singer: String(o.singer || '').slice(0, 80), singerAuto: isC ? autoSinger(c, sexSet || sexAuto || 'female') : '',
      sex: sexSet, sexAuto: sexAuto || 'female', sexKnown: !!(sexSet || sexAuto),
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
  // ---------- 只說原文的角色（yw-nl.js）：歌照樣用原文唱，每句另外附中文意思，只顯示在畫面上、不送去唱 ----------
  function natOf(c) { try { return window.ywNL && window.ywNL.of ? window.ywNL.of(c) : null; } catch (e) { return null; } }
  /** 畫面上要不要附中文（角色只說原文、而且字幕開著） */
  function zhOn(c) { var n = natOf(c); return !!(n && n.subs); }
  /** 一首歌裡某句歌詞的中文（song.lines[i].zh；時間軸的句子用原文對回去） */
  function zhOf(song, text, i) {
    var ls = (song && song.lines) || [];
    if (i != null && ls[i] && ls[i].text === text) return ls[i].zh || '';
    for (var k = 0; k < ls.length; k++) if (ls[k].text === text) return ls[k].zh || '';
    return '';
  }
  function zhHtml(z, cls) { return z ? '<small class="' + (cls || 'yws-lz') + '" lang="zh-Hant-TW">' + esc(z) + '</small>' : ''; }
  // 每句後面的 [[zh 中文]]（純文字回覆時）
  var ZHL = /\[\[\s*(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)\s*(?:text\s*=|[:：=])?\s*([^\]\n]*?)\s*(?:\]\]?|$)/i;
  function zhClean(z) { return String(z == null ? '' : z).replace(/^["「『]+|["」』]+$/g, '').replace(/[\[\]]/g, '').trim().slice(0, 60); }
  /** 作詞模型沒附中文的句子：用 ywNL 的字幕翻譯（同一套語氣規則）一次補完，不寫進任何紀錄。回傳 Promise<是否補到> */
  function fillZh(song, c) {
    var n = natOf(c), miss = [];
    if (!song || !n || song.zhAsked) return Promise.resolve(false);
    song.zhAsked = true;
    (song.lines || []).forEach(function (l, i) { if (!l.zh && (!n.test || n.test.test(l.text))) miss.push(i); });
    var needTitle = !song.titleZh && song.title && (!n.test || n.test.test(song.title));
    if (!miss.length && !needTitle) return Promise.resolve(false);
    var base = ''; try { base = window.ywNL.subSys ? window.ywNL.subSys(c) : ''; } catch (e) { base = ''; }
    var src = (needTitle ? ['0. ' + song.title] : []).concat(miss.map(function (i, k) { return (k + 1) + '. ' + song.lines[i].text; }));
    var sys = (base || '你是字幕翻譯，把' + n.name + '翻成台灣繁體中文字幕。') + '\n- 這次是一首歌的' + (needTitle ? '歌名（0）與' : '') + '歌詞，一行一句。照編號一行翻一行，每行寫「編號. 中文」，不要多也不要少。';
    return askModel(sys, src.join('\n'), 400, true, 25000).then(function (r) {
      var got = {}, hit = false;
      String(r.text || '').split(/\r?\n/).forEach(function (ln) { var m = /^\s*(\d+)\s*[.、)）:：]\s*(.+)$/.exec(ln); if (m) got[+m[1]] = zhClean(m[2]); });
      if (needTitle && got[0]) { song.titleZh = got[0]; hit = true; }
      miss.forEach(function (i, k) { var z = got[k + 1]; if (z && !song.lines[i].zh) { song.lines[i].zh = z; hit = true; } });
      return hit;
    }, function () { return false; });
  }

  function langOf(c, locale) {
    var d = (c && c.data) || {}, nn = natOf(c), nl = nn ? nn.code : typeof d.nativeLang === 'string' ? d.nativeLang : '', vl = String((d.voice && d.voice.language) || '');
    var l = locale || nl || (/^(ja|ko|en)/i.test(vl) ? vl : '') || 'zh-TW';
    if (/^nan/i.test(l)) return { zh: '台語（台灣閩南語）', en: 'Taiwanese Hokkien' };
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
  function parseLyrics(t, nat) {
    var title = '', titleZh = '', lines = [], zhs = [], chorusAt = -1;
    String(t || '').replace(/```[a-z]*/gi, '').split(/\r?\n/).forEach(function (raw) {
      var s = raw.trim(), z = '';
      if (!s) return;
      var zm = ZHL.exec(s);
      if (zm) { z = zhClean(zm[1]); s = (s.slice(0, zm.index) + s.slice(zm.index + zm[0].length)).trim(); }
      if (!s && z) { if (lines.length && !zhs[lines.length - 1]) zhs[lines.length - 1] = z; else if (title && !lines.length && !titleZh) titleZh = z; return; }
      var pz = nat && /^[（(]([^（）()]{1,40})[）)]$/.exec(s);
      if (pz && /[㐀-鿿]/.test(pz[1]) && lines.length && !zhs[lines.length - 1]) { zhs[lines.length - 1] = zhClean(pz[1]); return; }
      var m = /^(?:歌名|曲名|標題|title)\s*[:：]\s*(.+)$/i.exec(s) || /^《([^》]{1,20})》$/.exec(s);
      if (m) { if (!title) { title = m[1].replace(/[《》「」"']/g, '').trim(); if (z) titleZh = z; } return; }
      if (/副歌|chorus/i.test(s) && s.length < 14) { chorusAt = lines.length; return; }
      if (/[:：]$/.test(s) || /^[（(\[【].*[）)\]】]$/.test(s) || /[{}]/.test(s) || /^"?(?:title|style|mood|bpm|verse|chorus|lines)"?\s*:/i.test(s)) return;
      s = cleanLine(s);
      var n = syllables(s).length;
      if (n < 2 || n > 16) return;
      lines.push(s); zhs[lines.length - 1] = z;
    });
    var cut = chorusAt > 0 && chorusAt < lines.length ? chorusAt : Math.ceil(lines.length / 2);
    return { title: title, titleZh: titleZh, verse: lines.slice(0, cut), chorus: lines.slice(cut), verseZh: zhs.slice(0, cut), chorusZh: zhs.slice(cut) };
  }
  function askModel(sys, prompt, maxTokens, fast, timeoutMs, signal) {
    return apiFetch('/api/ai/design', { system: sys, prompt: prompt, maxTokens: maxTokens, fast: fast || undefined, timeoutMs: timeoutMs || undefined }, signal).then(function (r) {
      return r.json().then(function (j) { return r.ok ? { text: String(j && j.text || '') } : { text: '', err: String(j && j.error || 'HTTP ' + r.status) }; }, function () { return { text: '', err: 'HTTP ' + r.status }; });
    }, function (e) { if (e && e.name === 'AbortError') throw e; return { text: '', err: '連不到 AI' }; });
  }
  function hasAI() { return apiJson('/api/providers').then(function (j) { return !j || !Array.isArray(j.providers) || j.providers.length > 0; }, function () { return true; }); }
  function hasKey() { return apiJson('/api/sing/status').then(function (j) { return !!(j && j.key); }, function () { return true; }); }
  /** 把寫好的詞整理成一首歌：{ title, style, mood, bpm, sections:[{ name, lines }], lines:[{ text, syl, sec }] } */
  // The confirmed text is the entire lyric. Keep line breaks, punctuation,
  // and script. Never infer missing words or route a draft to a lyric model.
  function draft(lyrics="",mode="song",topic="") {
    if(typeof lyrics!=="string"||lyrics.length>390||!["song","voice"].includes(mode))
      return {error:"請檢查歌詞長度和演唱方式。"};
    const lines=lyrics.trim().split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
    if(lines.length<2||lines.length>4)return {error:"請寫 2 至 4 行原創歌詞。"};
    const parts=[];
    for (const text of lines) {
      if(text.length>96 || /[\p{Cc}\p{Cf}\[\]{}<>]|https?:\/\/|www\./iu.test(text))
        return {error:"請移除標記、連結或過長的字句。"};
      const syl=syllables(text);
      if(syl.length<2||syl.length>16)
        return {error:"每行請寫 2 至 16 個字或單詞。"};
      parts.push({text,syl});
    }
    const verse=mode==="voice"?0:Math.ceil(lines.length/2);
    const sections=verse?[{name:"Verse",lines:lines.slice(0,verse)}]:[];
    sections.push({name:"Chorus",lines:lines.slice(verse)});
    const title=String(topic||"").replace(/[\p{Cc}\p{Cf}\[\]{}<>《》「」"']/gu,"").trim().slice(0,20)||"我的原創";
    return {song:{title,authored:true,sections,lines:parts.map((line,i)=>({...line,sec:+!!(verse&&i>=verse)}))}};
  }
  function shape(raw, quick) {
    var vMax = quick ? 2 : 4, cMax = quick ? 2 : 4;
    // 句子可以是字串，或 { text, zh }（只說原文的角色）；中文另外記在 zhm（原句 → 中文）
    var zhm = {}, zarr = function (a, i) { return Array.isArray(a) && typeof a[i] === 'string' ? zhClean(a[i]) : ''; };
    var take = function (arr, n, za) {
      return (Array.isArray(arr) ? arr : []).map(function (x, i) {
        var o = x && typeof x === 'object', t = o ? (x.text != null ? x.text : x.line) : x, z = o && typeof x.zh === 'string' ? zhClean(x.zh) : zarr(za, i);
        t = String(t == null ? '' : t); var zm = ZHL.exec(t); if (zm) { if (!z) z = zhClean(zm[1]); t = t.slice(0, zm.index) + t.slice(zm.index + zm[0].length); }
        t = cleanLine(t); if (t && z && !zhm[t]) zhm[t] = z; return t;
      }).filter(function (s) { var k = syllables(s).length; return k >= 2 && k <= 16; }).slice(0, n);
    };
    var verse = take(raw.verse, vMax, raw.verseZh), chorus = take(raw.chorus, cMax, raw.chorusZh);
    if (!chorus.length && verse.length > 2) { chorus = verse.slice(Math.ceil(verse.length / 2)); verse = verse.slice(0, Math.ceil(verse.length / 2)); }
    if (verse.length + chorus.length < 2) return null;
    var sections = [];
    if (verse.length) sections.push({ name: 'Verse', lines: verse });
    if (chorus.length) sections.push({ name: 'Chorus', lines: chorus });
    var lines = [];
    sections.forEach(function (s, si) { s.lines.forEach(function (t) { var o = { text: t, syl: syllables(t), sec: si }; if (zhm[t]) o.zh = zhm[t]; lines.push(o); }); });
    var tz = zhClean(raw.titleZh).replace(/[《》「」]/g, '').slice(0, 20);
    return {
      titleZh: tz || undefined,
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
  function demoSong(theme, c) {
    var nd = null; try { nd = window.ywNL && window.ywNL.song ? window.ywNL.song(c) : null; } catch (e) { nd = null; }
    if (nd && nd.lines && nd.lines.length >= 4) {
      var half = Math.ceil(nd.lines.length / 2), d0 = DEMO[3];
      var s = shape({ title: nd.title, titleZh: nd.titleZh, style: d0.style, mood: d0.mood, bpm: nd.bpm || d0.bpm, verse: nd.lines.slice(0, half), chorus: nd.lines.slice(half) }, true);
      if (s) return s;
    }
    var d = DEMO.filter(function (x) { return x.theme.test(theme || ''); })[0] || DEMO[3]; return shape(d, true);
  }
  /** 寫歌詞。opt：character、theme、extra（對方說的話）、quick（通話：主歌、副歌各兩句）、signal
      回傳 { song, source: 'ai'|'demo', why: ''|'noai'|'fail', note } */
  function compose(opt) {
    var c = opt.character, theme = opt.theme || '隨意', quick = !!opt.quick, lang = langOf(c,opt.language), who = c ? c.name : 'TA';
    var vN = quick ? 2 : 4, cN = quick ? 2 : 4, nat = natOf(c);
    var sys = '你是作詞人，替虛構角色「' + who + '」寫一首要唱給對方聽的原創歌的歌詞，並決定曲風。\n規則：\n' +
      '- 歌詞必須是你自己新寫的，不可以引用、改寫或模仿任何現有歌曲；對方點了現成的歌，也只寫一首同樣心情的新歌。\n' +
      '- 不要提到任何真實的歌手、樂團、作曲人或歌名。\n' +
      '- 用' + lang.zh + '。主歌 ' + vN + ' 句、副歌 ' + cN + ' 句，每句 5 到 12 個字（英文每句 4 到 8 個詞），口語、有畫面、好唱，符合角色的個性與對方剛說的話；不要露骨或親密的內容。\n' +
      '- style 與 mood 用英文寫，依角色個性與這首歌的心情決定（例如 warm acoustic pop ballad, piano and soft guitar／tender, hopeful），不要寫人名。\n' +
      (nat ? '- 歌詞只用' + lang.zh + '寫（要唱的只有' + lang.zh + '）。對方看不懂' + lang.zh + '，所以每句另外附「zh」：這句的台灣繁體中文意思；歌名也附「titleZh」。中文只顯示在畫面上，不會唱出來，不要混進 text。\n' +
        '- 只輸出一個 JSON 物件，不要其他文字：{"title":"' + lang.zh + '歌名","titleZh":"中文歌名","style":"","mood":"","bpm":84,"verse":[{"text":"","zh":""},{"text":"","zh":""}],"chorus":[{"text":"","zh":""},{"text":"","zh":""}]}'
        : '- 只輸出一個 JSON 物件，不要其他文字：{"title":"歌名（8 個字以內）","style":"","mood":"","bpm":84,"verse":["",""],"chorus":["",""]}');
    var prompt = '角色資料：\n' + (personaOf(c) || '（沒有）') + '\n\n主題：' + theme + (opt.extra ? '\n對方說的話：' + String(opt.extra).slice(0, 200) : '') + '\n請寫歌。';
    function fromText(r) {
      var j = extractJson(r.text), raw = j && (Array.isArray(j.verse) || Array.isArray(j.chorus) || Array.isArray(j.lines))
        ? { title: j.title, titleZh: j.titleZh, style: j.style, mood: j.mood, bpm: j.bpm, verse: j.verse || j.lines || [], chorus: j.chorus, verseZh: j.verseZh, chorusZh: j.chorusZh }
        : parseLyrics(r.text, !!nat);
      return shape(raw, quick);
    }
    // 沒接 AI：給一首現成的詞讓她看（不會拿去作曲）。接了 AI 卻寫不出來：老實說，不拿現成的詞去花作曲的額度
    return hasAI().then(function (ok) {
      if (!ok) return { song: demoSong(theme, c), source: 'demo', why: 'noai', note: '還沒有接上 AI，這是現成的示範歌詞。' };
      return askModel(sys, prompt, quick ? 500 : 900, quick, quick ? 25000 : 60000, opt.signal).then(function (r) {
        var s = r.text ? fromText(r) : null;
        if (s) return { song: s, source: 'ai', why: '', note: '' };
        if (opt.signal && opt.signal.aborted) throw singError('cancelled');           // 已經取消了：不要再問一次
        return askModel(sys, prompt, 500, true, quick ? 20000 : 25000, opt.signal).then(function (r2) {   // 再問一次（快一點的那個）
          var s2 = r2.text ? fromText(r2) : null;
          return s2 ? { song: s2, source: 'ai', why: '', note: '' } : { song: null, source: '', why: 'fail', note: '', err: r2.err || r.err || '回覆裡找不到歌詞' };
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
  /** 送給 ElevenLabs 的風格：人聲（英文、性別明寫）排第一；曲風與情緒先拿掉真實歌手 */
  function stylesOf(song, cfg, lang) {
    var style = cleanStyle(song.style) || 'warm acoustic pop ballad', mood = cleanStyle(song.mood) || 'tender', voice = singerEn(cfg);
    return { style: style, mood: mood, voice: voice,
      pos: [voice, style, mood, song.bpm + ' bpm', 'sung in ' + lang.en, 'original song'],
      inst: [style, mood, song.bpm + ' bpm'],                                   // 前奏、尾奏（沒有歌詞）：只有曲風，不寫人聲
      neg: ['spoken word', 'rap', 'harsh distortion', 'heavy autotune', 'screaming'] };
  }
  /** 三種寫法（不確定 ElevenLabs 現在收哪一種）：上次成功的排第一。使用者確認能用的是 prompt 寫法，後端一定會試到它 */
  function attemptsFor(song, cfg, totalMs, quick, lang) {
    var plan = planOf(song, totalMs, quick), st = stylesOf(song, cfg, lang);
    var chunks = {
      fmt: 'chunks', body: { model_id: 'music_v2_5', composition_plan: { chunks: plan.map(function (p) {
        var sung = p.lines.length > 0;
        return { text: '[' + p.name + ']' + (sung ? '\n' + p.lines.join('\n') : ''), duration_ms: p.ms,
          positive_styles: sung ? st.pos : st.inst.concat(['instrumental ' + p.name.toLowerCase()]), negative_styles: sung ? st.neg.concat(['instrumental only']) : st.neg.concat(['vocals']) };
      }) } }
    };
    var sections = {
      fmt: 'sections', body: { model_id: 'music_v1', composition_plan: { positive_global_styles: st.pos, negative_global_styles: st.neg, sections: plan.map(function (p) {
        return { section_name: p.name, positive_local_styles: p.lines.length ? [] : ['instrumental'], negative_local_styles: p.lines.length ? [] : ['vocals'], duration_ms: p.ms, lines: p.lines };
      }) } }
    };
    var lyr = song.sections.map(function (s) { return '[' + (s.name === 'Chorus' ? 'chorus' : 'verse') + ']\n' + s.lines.join('\n'); }).join('\n');
    // 照使用者實際用過的寫法：{ prompt: 人聲＋風格＋歌詞, music_length_ms }，人聲寫在最前面
    var prompt = {
      fmt: 'prompt', body: { prompt: (st.voice.charAt(0).toUpperCase() + st.voice.slice(1) + '. An original ' + st.style + ', ' + st.mood + ', around ' + song.bpm + ' BPM, sung in ' + lang.en +
        '. Short instrumental intro, verse, chorus, short outro. Sing exactly these lyrics, nothing else:\n' + lyr).slice(0, 1900), music_length_ms: totalMs }
    };
    var all = [chunks, sections, prompt], last = lsGet(FMT_KEY);
    all.sort(function (a, b) { return (b.fmt === last) - (a.fmt === last); });
    return { attempts: all, plan: plan };
  }
  /** 錯誤：code＋白話的原因＋怎麼解決＋TA 說的話（說的話不講「今天」：多半不是明天就會好的事） */
  var WHY = {
    nokey: ['還沒有 ElevenLabs 金鑰', '到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接 ElevenLabs；作曲要 ElevenLabs 付費方案，每首都會用掉額度。', '我還沒有能錄歌的地方……歌詞先寫給你看。'],
    auth: ['ElevenLabs 不接受這把金鑰（可能貼錯了，或已經停用）', '到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」重新貼一次 ElevenLabs 金鑰。', '錄音那邊不認得我們的鑰匙，這次唱不了。歌詞先寫給你看。'],
    perm: ['這把金鑰沒有開 Music 權限，或帳號是免費方案', '到 ElevenLabs 網站的 API Keys，替這把金鑰打開 Music（音樂）權限；免費帳號要升級付費方案才能作曲。', '錄音那邊說我們的鑰匙不能作曲……歌詞先給你看。'],
    plan: ['你的 ElevenLabs 方案不能用作曲（Music 要付費方案）', '到 ElevenLabs 網站升級方案；或者', '這首歌我錄不起來——錄音那邊說要升級方案。歌詞先給你看。'],
    quota: ['ElevenLabs 的額度不夠了', '到 ElevenLabs 網站看一下用量，或等額度重置之後再請 TA 唱。', '錄音的額度用完了，唱不出來。歌詞先寫給你看。'],
    busy: ['ElevenLabs 現在同時處理太多請求', '等一下再錄一次。', '錄音那邊現在太忙了，等一下再唱給你聽。歌詞先給你看。'],
    rejected: ['ElevenLabs 拒絕了這首歌（它會擋下太像現有歌曲、或寫了真實歌手名字的內容）', '換個主題再請 TA 唱一次；歌手描述裡不要寫真實歌手的名字。', '錄音那邊說這首歌不能錄……歌詞先給你看，下次我換一首新的。'],
    invalid: ['ElevenLabs 不接受這次的作曲請求（幾種寫法都試過了）', '再錄一次；一直這樣的話，到「我的 → 通知與聲音 → 聲音與通話」點 TA，把歌長調短一點。', '錄音那邊出了點狀況，這次沒唱成。歌詞先寫給你看。'],
    cors: ['瀏覽器不讓這個網頁直接呼叫 ElevenLabs 的作曲功能', '網頁版目前做不到完整歌曲；', '這個網頁版沒辦法幫我錄完整的歌……歌詞先給你看。'],
    network: ['連不上 ElevenLabs', '檢查一下網路，再錄一次。', '我連不上錄音的地方……歌詞先給你看，等一下再唱給你聽。'],
    dropped: ['錄到一半連線斷了，歌沒有傳回來', '再錄一次就好；作曲要等一陣子，等的時候 iPad 別鎖螢幕、別切到別的 App。', '錄到一半斷線了……歌詞先給你看，等一下再唱給你聽。'],
    badaudio: ['ElevenLabs 傳回來的不是一首歌（檔案太小，或不是音檔）', '再錄一次；一直這樣的話，到 ElevenLabs 網站看看帳號與用量。', '錄音那邊傳回來的東西打不開，這次沒唱成。歌詞先給你看。'],
    timeout: ['等了太久，歌還沒做好', '再錄一次；或到「我的 → 通知與聲音 → 聲音與通話」點 TA，把歌長調短一點。', '錄了好久都沒好，這次先不唱了。歌詞先給你看。'],
    server: ['ElevenLabs 那邊暫時出錯了', '等一下再錄一次。', '錄音那邊出了點狀況，這次沒唱成。歌詞先寫給你看。'],
    novoice: ['TA 的聲音不是 ElevenLabs 的聲音，沒辦法用 TA 自己的聲音唱', '到「我的 → 通知與聲音 → 聲音與通話」點 TA，換成 ElevenLabs 的聲音，或把唱法改回「完整歌曲」。', '我現在的聲音沒辦法唱歌……歌詞先寫給你看。'],
    model: ['歌唱換聲未完成', '請確認 Eleven Music 與 Voice Changer v2 權限，作曲部分可能已計費。', '換聲這一步沒有成功。歌詞先給你看。'],
    lyricRights: ['需要有效的歌詞授權', '請檢查原創歌詞和授權。', '請先確認歌詞授權。'],
    rights: ['需要確認這個音色的歌唱授權', '僅使用本人或已取得授權的角色音色。', '音色還沒有取得演唱授權。'],
    nolyrics: ['TA 這次沒寫出歌詞（模型沒有回應，或回得不完整）', '再試一次；一直這樣的話，到「我的 → 連線與服務 → AI 設定」看看模型的狀態。這次沒有作曲，沒有用到 ElevenLabs 的額度。', '我一時寫不出詞來……等一下再唱給你聽，好不好？'],
    cancelled: ['取消了', '', ''],
    noai: ['還沒有接上 AI，TA 沒辦法自己寫歌', '到「我的 → 連線與服務 → AI 設定」接上模型，TA 就能寫新歌，再交給 ElevenLabs 唱。', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。'],
    noaikey: ['還沒有接上 AI，也還沒有 ElevenLabs 金鑰', '到「我的 → 連線與服務 → AI 設定」接上模型，再到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接 ElevenLabs（作曲要付費方案）。', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']
  };
  /** 依角色調整的白話：方案不支援、瀏覽器擋下的解法，看 TA 能不能用自己的聲音清唱（不能的話那顆按鈕是停用的，不要叫她去按） */
  function whyText(code, c) {
    var w = WHY[code] || WHY.server, fix = w[1];
    if (code === 'plan' || code === 'cors') fix = '請先確認 Music 服務支援狀態，或在通話選本機哼唱。';
    return [w[0], fix, w[2]];
  }
  function singError(code, msg, extra) {
    var e = new Error(code);
    e.code = WHY[code] ? code : 'server';
    e.detail = /^(rejected|invalid|plan|perm|auth|quota|model|badaudio)$/.test(e.code) && msg ? String(msg).slice(0, 160) : '';
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return dress(e, extra && extra.c);
  }
  function dress(e, c) { var w = whyText(e.code, c); e.plain = w[0]; e.fix = w[1]; e.say = w[2]; return e; }
  function readErr(r) {
    return r.json().catch(function () { return {}; }).then(function (j) { return singError((j && j.code) || 'server', j && j.msg); });
  }
  /** 作曲。回傳 { blob, fmt, plan } */
  function recordSong(song, o) {
    var lang = langOf(o.character,o.language), A = attemptsFor(song, o.cfg, o.totalMs, o.quick, lang);
    return apiFetch('/api/sing/music', { attempts: A.attempts, timeoutMs: o.timeoutMs || 240000 }, o.signal).then(function (r) {
      if (!r.ok) return readErr(r).then(function (e) { throw e; });
      var fmt = r.headers.get('x-sing-fmt') || '';
      if (fmt) lsSet(FMT_KEY, fmt);
      return r.blob().then(function (b) { return { blob: b.type ? b : new Blob([b], { type: 'audio/mpeg' }), fmt: fmt, plan: fmt === 'prompt' ? null : A.plan, guess: A.plan }; });
    }, function (e) { if (e && e.name === 'AbortError') throw singError('cancelled'); throw singError('network', e && e.message); });
  }
  // A local assertion tied to one character and one provider voice. This
  // is a user authorization record, not proof of third-party ownership.
  function activeOwner() { return window.YWIdn?.isCurrent?.() !== false && window.ywLock?.writable?.() !== false; }
  function licenseKey(c) { return 'warmth.local.sing.license.' + encodeURIComponent(c.id); }
  function rights(c) {
    if (!activeOwner() || !c?.id || !canVoice(c)) return null;
    try {
      const license = JSON.parse(lsGet(licenseKey(c)));
      return license && license.allowed === true && license.scope === 'singing' &&
        license.voice === c.data.voice.voiceId && Number.isSafeInteger(license.at) ? { at: license.at } : null;
    } catch { return null; }
  }
  function authorize(c, ok) {
    if (!activeOwner() || !c?.id || (ok && !canVoice(c))) return false;
    const key=licenseKey(c);
    const license={scope:'singing',allowed:ok===true,at:Date.now(),voice:ok?c.data.voice.voiceId:null};
    lsSet(key,JSON.stringify(license));
    const stored=lsGet(key)===JSON.stringify(license);
    if (stored&&!ok) {
      const job=jobFor(c); if (job?.mode==='voice') abortJob(job);
      document.dispatchEvent(new CustomEvent('yw:singing-revoked',{detail:{id:c.id}}));
    }
    return stored;
  }
  function recordVoice(song,o) {
    const license=rights(o.character);
    if (!license || license.at!==o.auth?.at) return Promise.reject(singError('rights'));
    const chorus=song.sections.find(s=>s.name==='Chorus');
    const part=(chorus?.lines?.length?chorus.lines:song.lines.map(l=>l.text)).slice(0,4);
    const lng=langOf(o.character,o.language);
    const styles=stylesOf(song,o.cfg,lng);
    // A single original sung passage, without any instrumental sections.
    const ms=Math.min(30000,o.totalMs);
    const chunks=[{text:'[Chorus]\n'+part.join('\n'),duration_ms:ms,
      positive_styles:['solo voice','dry a cappella',...styles.pos],
      negative_styles:['instruments','backing track','accompaniment','choir',...styles.neg]}];
    const attempts=[{fmt:'chunks',body:{model_id:'music_v2_5',composition_plan:{chunks}}}];
    const cast={characterId:o.character.id,authorization:license.at,shift:o.dna?.shift||0};
    return apiFetch('/api/sing/music',{attempts,cast,timeoutMs:o.timeoutMs||240000},o.signal).then(async r=>{
      if(!r.ok) throw await readErr(r);
      if(license.at!==rights(o.character)?.at||o.signal?.aborted) throw singError('cancelled');
      return {takes:[await r.blob()],part,fmt:'singing-v2'};
    },e=>{throw singError(e?.name==='AbortError'?'cancelled':'network');});
  }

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
  function lrc(tl, song) {
    return tl.lines.map(function (l) { var m = Math.floor(l.start / 60), s = (l.start - m * 60).toFixed(2), z = song ? zhOf(song, l.text) : ''; return '[' + String(m).padStart(2, '0') + ':' + (s.length < 5 ? '0' + s : s) + ']' + l.text + (z ? '（' + z + '）' : ''); }).join('\n');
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
    }).catch(function () {   // 解不開（少見的格式）：用播放器讀長度，聲波用平均的起伏；播放器也讀不到長度＝不是音檔（make 會當成失敗）
      return new Promise(function (res) {
        var fin = false, a = new Audio(), u = URL.createObjectURL(blob), done = function (d) { if (fin) return; fin = true; try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } res({ dur: d || 0, env: null }); };
        a.preload = 'metadata'; a.onloadedmetadata = function () { done(isFinite(a.duration) ? a.duration : 0); }; a.onerror = function () { done(0); }; a.src = u;
        setTimeout(function () { done(0); }, 6000);
      });
    });
  }

  /** 寫歌＋錄好（卡片與通話共用）。opt：character、theme、extra、quick、mode、signal、on(stage, data)
      回傳 { character, song, source, note, why, res: { timeline, mode, env, takes, fmt, singer }, blob, seconds } */
  function make(opt) {
    var c = opt.character, on = opt.on || function () {}, cfg = settings(c), mode = opt.mode || modeFor(c);
    const auth=mode==='voice'?rights(c):null;
    if (!activeOwner() || opt.signal?.aborted) return Promise.reject(singError('cancelled'));
    if(mode==='voice'&&!auth) return Promise.reject(singError('rights'));
    const dna=opt.dna&&window.WarmthSinging?.validate(opt.dna);
    var quick = !!opt.quick, totalMs = (quick ? cfg.callSec : cfg.chatSec) * 1000;
    if(opt.written!=null) {
      const own=draft(opt.written.text,mode,opt.theme);
      if (!own.song||opt.written.authorized!==true) throw singError('lyricRights');
      opt.song=own.song;
      opt.source='author';
      opt.approvedAt=Date.now();
    }
    // opt.song：同一份歌詞再錄一次（「再錄一次」「改用 TA 的聲音清唱」），不重寫詞
    var lyr = opt.song ? Promise.resolve({ song: opt.song, source: opt.source || 'ai', why: '', note: '' }) : (on('write'), compose({ character: c, theme: opt.theme, extra: opt.extra, quick: quick, language:opt.language, signal: opt.signal }));
    return lyr.then(function (r) {
      if (r.why === 'fail') throw singError('nolyrics', r.err, { song: null, source: '', c: c });
      if (!activeOwner() || opt.signal?.aborted) throw singError('cancelled');
      if (dna) {
        r.song.bpm=dna.bpm;
        r.song.style=window.WarmthSinging.voiceStyle(dna);
      }
      on('song', r);
      if (r.why === 'noai') return hasKey().then(function (k) { throw singError(k ? 'noai' : 'noaikey', '', { song: r.song, source: r.source, c: c }); });
      on('record', { mode: mode });
      const o={character:c,cfg,totalMs,quick,auth,dna,language:opt.language,signal:opt.signal,timeoutMs:opt.timeoutMs};
      var job = mode === 'voice' ? recordVoice(r.song,o) : recordSong(r.song,o);
      return job.then(function (got) {
        var blob = mode === 'voice' ? got.takes[0] : got.blob, song = r.song;
        // 清唱只唱副歌：這首歌（畫面上的歌詞、通話紀錄、歌單）就是唱出來的那幾句，行號才對得上
        if (mode === 'voice') song = Object.assign({}, r.song, { sections: [{ name: 'Chorus', lines: got.part.slice() }], lines: got.part.map(function (t) { var o = { text: t, syl: syllables(t), sec: 0 }, z = zhOf(r.song, t); if (z) o.zh = z; return o; }) });
        return decode(blob).then(function (m) {
          // 解不開、讀不到長度：不是一首歌（不用設定的歌長頂替、不存、不假裝唱成）
          if (!(m.dur > 0.5)) throw singError('badaudio', '回來的檔案（' + Math.round(blob.size / 1024) + ' KB）播放器打不開');
          if (!activeOwner()||opt.signal?.aborted||auth&&auth.at!==rights(c)?.at) throw singError('cancelled');
          var dur = m.dur;
          var tl = mode === 'voice' ? timelineOf([{ ms: dur * 1000, lines: got.part }], dur) : timelineOf(got.plan || got.guess, dur);
          return { character: c, song: song, source: r.source, note: r.note, why: r.why,
            rights:{origin:'eleven-music',lyrics:opt.approvedAt?'author':'generated',lyricsApprovedAt:opt.approvedAt||null,vocal:auth?'singing-v2':'music',share:'private',generatedAt:Date.now(),authorizedAt:auth?.at||null},
            res: { timeline: tl, mode: mode,prefs:dna,locale:opt.language, why: '', warn: '', env: m.env, takes: got.takes || null, part: got.part || null, fmt: got.fmt || '', singer: mode === 'song' ? (cfg.singer || cfg.singerAuto) : '' },
            blob: blob, seconds: dur };
        });
      }).then(null, function (e) {
        if (!e || !e.code) e = singError('server', e && e.message);
        if (e.song === undefined) e.song = r.song;
        if (!e.source) e.source = r.source;
        throw dress(e, c);
      });
    });
  }

  // ---------- 歌本（這台裝置） ----------
  var DBN = 'warmth-sing', STN = 'songs';
  const songOwner=()=>activeOwner() && window.YWIdn?.isCurrent?.()!==false;
  function db() {
    return new Promise((resolve,reject)=>{
      if (!songOwner()) return reject(singError('cancelled'));
      // Version 1 stays readable by older installed builds. Release every
      // handle at transaction completion to allow account cleanup.
      const req=indexedDB.open(DBN,1);
      req.onupgradeneeded=()=>req.result.createObjectStore(STN,{keyPath:'id'});
      req.onsuccess=()=>{
        const d=req.result;
        d.onversionchange=()=>d.close();
        if (!songOwner()) {d.close();reject(singError('cancelled'));return;}
        resolve(d);
      };
      req.onerror=()=>reject(req.error);
    });
  }
  function transaction(write,run) {
    return db().then(d=>new Promise((resolve,reject)=>{
      let result;
      const tx=d.transaction(STN,write?'readwrite':'readonly');
      tx.onabort=()=>reject(tx.error||singError('cancelled'));
      tx.oncomplete=()=>songOwner()?resolve(result):reject(singError('cancelled'));
      run(tx.objectStore(STN),value=>{ result=value; });
    }).finally(()=>d.close()));
  }
  function library(charId,full=false) {
    if(!charId)return Promise.resolve([]);
    return transaction(false,(store,finish)=>{
      const list=[];
      const req=store.openCursor(null,'prev');
      req.onsuccess=()=>{
        const cur=req.result;
        if (!cur) {finish(list.sort((a,b)=>b.createdAt-a.createdAt));return;}
        const s=cur.value;
        if(s.characterId===charId) list.push(full?playable(s):{
          id:s.id,title:s.title,mode:s.mode,createdAt:s.createdAt,seconds:s.seconds,
          original:s.rights?.origin||'',vocal:s.rights?.vocal||'',lyrics:s.rights?.lyrics||'',editable:!!s.score,locale:s.locale||''
        });
        cur.continue();
      };
    });
  }
  // The room may read a score only after the owner opens the picker.
  // Exclude automatic saves, the old song library and every vocal take.
  // In particular no role, lyrics, voice IDs or audio cross this boundary.
  function rehearsal(id) {
    const allowed=s=>s?.pinned===true&&s.mode==='hum'&&s.source==='local'&&
      s.rights?.origin==='local-score'&&s.rights.vocal==='synth'&&s.rights.share==='private'&&
      Array.isArray(s.score?.notes)&&s.score.notes.length>0&&s.score.notes.length<=256;
    const summary=s=>({id:s.id,title:String(s.title||'星光小調').slice(0,50),bpm:s.prefs?.bpm});
    if(!songOwner())return Promise.resolve(id?null:[]);
    return transaction(false,(store,finish)=>{
      if(id) {
        const req=store.get(id);
        req.onsuccess=()=>{
          const s=req.result;
          if(!songOwner()||!allowed(s))return finish(null);
          const notes=s.score.notes.map(n=>({
            tick:n.tick,duration:n.duration,pitch:n.pitch,lower:n.lower,bass:n.bass,
            strength:n.strength,rests:n.rests,levels:n.levels?.slice(0,3),
            syllables:Array.isArray(n.syllables)?[0,1].map(i=>Number.isInteger(n.syllables[i])?n.syllables[i]:0):undefined
          }));
          const prefs={};
          for(const k of ['bpm','shift','singStyle','lead','backing','harmony','vibrato','breath','feeling','room','humColor','harmonyColor','lowDb','midDb','highDb','compress'])
            prefs[k]=s.prefs?.[k];
          finish({...summary(s),score:{seed:s.score.seed,notes},prefs});
        };
        return;
      }
      const list=[];
      const req=store.openCursor(null,'prev');
      req.onsuccess=()=>{
        const cursor=req.result;
        if(!cursor||!songOwner())return finish(songOwner()?list:[]);
        if(allowed(cursor.value))list.push(summary(cursor.value));
        cursor.continue();
      };
    });
  }
  function dbAll(charId){return library(charId,true).catch(()=>[]);}
  // Some WebKit stores support ArrayBuffer but abort Blob writes (including
  // in ephemeral browsing). Keep the usual Blob representation by default.
  // Only retry the local write after its aborted transaction was closed.
  function playable(record) {
    if(record?.audioStorage!=='buffer-v1')return record;
    const read=v=>v?.bytes instanceof ArrayBuffer&&v.bytes.byteLength===v.size?
      new Blob([v.bytes],{type:v.type}):null;
    return {...record,blob:read(record.blob),takes:record.takes?.map(read)};
  }
  function putSong(record,original) {
    return transaction(true,(store,finish)=>{
      if(!record.characterId||!record.blob?.size||!songOwner())throw singError('cancelled');
      store.put(record);
      finish(original);
    });
  }
  async function dbPut(o) {
    try { return await putSong(o,o); }
    catch(error) {
      if(!['UnknownError','DataCloneError'].includes(error?.name)||!songOwner())throw error;
      const entries=new Map();
      const encode=b=>{
        if(!b?.arrayBuffer)throw error;
        if(!entries.has(b))entries.set(b,b.arrayBuffer().then(bytes=>({bytes,size:b.size,type:b.type})));
        return entries.get(b);
      };
      const [blob,takes]=await Promise.all([encode(o.blob),o.takes&&Promise.all(o.takes.map(encode))]);
      if(!songOwner())throw singError('cancelled');
      return putSong({...o,audioStorage:'buffer-v1',blob,takes},o);
    }
  }
  function forgetSong(charId,id) {
    if(!charId||!id) return Promise.resolve(false);
    return transaction(true,(store,finish)=>{
      const req=store.get(id);
      req.onsuccess=()=>{
        if(!songOwner()||req.result?.characterId!==charId) return finish(false);
        store.delete(id);finish(true);
      };
    });
  }
  function recall(character,id) {
    if(!character?.id||!id)return Promise.resolve(null);
    return transaction(false,(store,finish)=>{
      const req=store.get(id);
      req.onsuccess=()=>{
        const row=req.result;
        if(!songOwner()||row?.characterId!==character.id||!row.rights||!row.tl?.lines?.length)return finish(null);
        const s=playable(row);
        if(!s.blob?.size)return finish(null);
        finish({
          character,song:s.song,source:s.source,rights:s.rights,libId:id,
          blob:s.blob,seconds:s.seconds,kept:true,
          res:{mode:s.mode,singer:s.singer,timeline:s.tl,score:s.score,midi:s.midi,prefs:s.prefs,
            env:s.env||[],locale:s.locale,fmt:s.mode==='hum'?'wav':'mp3'}
        });
      };
    });
  }
  // Preserve the existing 30 automatic saves per character. A work the
  // owner explicitly bookmarked is never pruned as a side effect.
  function dbPrune(charId) {
    if(!charId||!songOwner())return;
    return transaction(true,(store,finish)=>{
      const req=store.openCursor(),found=[];
      req.onsuccess=()=>{
        const cur=req.result;
        if(!songOwner())return;
        if(!cur) {
          found.sort((a,b)=>b[1]-a[1]).slice(30).forEach(([id])=>store.delete(id));
          finish(true);return;
        }
        if(cur.value.characterId===charId&&!cur.value.pinned) found.push([cur.key,cur.value.createdAt]);
        cur.continue();
      };
    }).catch(()=>{});
  }
  function record(p) {
    return { id: 'song_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), v: 2, characterId: p.character && p.character.id, title: p.song.title, song: p.song, mode: p.res.mode, source: p.source,
      createdAt: Date.now(),rights:p.rights||null,score:p.res.score||null,prefs:p.res.prefs||null,midi:p.res.midi||null,
      locale:p.res.locale||'',env:p.res.env||null,blob: p.blob, takes: p.res.takes, tl: p.res.timeline, singer: p.res.singer || '', seconds: p.seconds };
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
    a.addEventListener('playing', function () { if (!mine()) return; OUT.ok = true; S.playing = true; S.needTap = false; clearTimeout(S.watch); syncCtl(); duckOst(true); announce(true); stopTick(); tick(); });
    a.addEventListener('pause', function () { if (!mine()) return; S.playing = false; try { S.off = a.ended ? 0 : a.currentTime || 0; } catch (e) { /* 略過 */ } stopTick(); syncCtl(); paint(); duckOst(false); announce(false); });
    a.addEventListener('ended', function () { if (!mine()) return; S.playing = false; S.off = 0; stopTick(); syncCtl(); paint(); duckOst(false); announce(false); });
    a.addEventListener('error', function () { if (!mine()) return; S.playing = false; S.needTap = true; syncCtl(); duckOst(false); announce(false); });
  }

  // ---------- 唱歌卡片 ----------
  var THEMES = [['晚安曲', '晚安曲'], ['今天的心情', '今天的心情'], ['關於我們', '關於我們之間的小事（溫柔、不露骨）'], ['下雨天', '下雨天'], ['打氣歌', '替使用者打氣'], ['隨便唱', '隨意，你想唱什麼都可以']];
  var S = null;
  // 做歌的工作：每按一次「請 TA 唱」就是一個新的 job（自己的 AbortController、自己的狀態），回呼只認自己的 job，
  // 取消後馬上再按一次也不會互相蓋掉。卡片關掉（✕、Esc）時 job 不停：在背景做完存進「TA 唱過的歌」並輕輕說一聲；
  // 只有「取消」才真的中止（作曲送出去就會用掉額度）。作曲中點到卡片外面不會關。
  var JOBS = [], jobSeq = 0, LAST_FAIL = {};
  function jobFor(c) { return (c && JOBS.filter(function (j) { return j.c && j.c.id === c.id; })[0]) || null; }
  function dropJob(job) { var i = JOBS.indexOf(job); if (i >= 0) JOBS.splice(i, 1); }
  function abortJob(job) { if (!job || job.cancel) return; job.cancel = true; try { if (job.ac) job.ac.abort(); } catch (e) { /* 略過 */ } job.ac = null; dropJob(job); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function stopRead() { if (S && S.reading) { try { S.reading.stop(); } catch (e) { /* 略過 */ } S.reading = null; } try { if (S && S.readSys) speechSynthesis.cancel(); } catch (e) { /* 略過 */ } if (S) S.readSys = false; }
  function stopTick() { if (!S) return; cancelAnimationFrame(S.raf); clearTimeout(S.rafT); S.raf = 0; S.rafT = 0; }
  function stopAudio() {
    if (!S) return;
    clearTimeout(S.watch);
    if (S.url && OUT.url === S.url) { try { outEl().pause(); } catch (e) { /* 略過 */ } }
    if (S.playing) { duckOst(false); announce(false); }
    S.playing = false; S.needTap = false;
    stopTick();
  }
  function stopProg() { if (S) { clearInterval(S.progT); S.progT = 0; } }
  function dropUrls(me) { var us = (me && me.urls) || []; if (me) { me.urls = []; me.url = ''; } setTimeout(function () { us.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* 略過 */ } }); }, 1500); }
  function close() {
    if (!S) return;
    var me = S, root = S.root, bg = me.job && !me.job.cancel ? me.job : null;
    stopAudio(); stopRead(); stopProg();
    S = null;
    dropUrls(me);
    root.classList.add('out');
    setTimeout(function () { root.remove(); }, 320);
    document.removeEventListener('keydown', onKey, true);
    if (bg) pill(bg.song ? '《' + bg.song.title + '》還在錄，做好會存進「TA 唱過的歌」' : 'TA 還在寫歌，做好會存進「TA 唱過的歌」');
  }
  function onKey(e) { if (e.key === 'Escape' && S) { e.preventDefault(); close(); } }

  // 卡片關著時的輕提示（背景做好了、沒做成）：一行字＋一個動作，幾秒後自己收起來；通話中不打擾（歌照樣存好）
  var PILL = null;
  function hidePill() { var n = PILL; if (!n) return; PILL = null; n.classList.remove('on'); setTimeout(function () { n.remove(); }, 320); }
  function pill(text, act, ms) {
    try {
      if (document.documentElement.classList.contains('wos-oncall')) return;
      if (PILL) { PILL.remove(); PILL = null; }
      var n = el('div', 'yws-pill'); n.setAttribute('role', 'status');
      n.innerHTML = '<span>' + esc(text) + '</span>' + (act ? '<button type="button">' + esc(act.label) + '</button>' : '');
      if (act) n.querySelector('button').addEventListener('click', function () { hidePill(); act.fn(); });
      document.body.appendChild(n); PILL = n;
      void n.offsetWidth; n.classList.add('on');            // 先排版一次再加 class：過場一定會跑（不靠 requestAnimationFrame，背景分頁時它會停）
      clearTimeout(pill.t); pill.t = setTimeout(hidePill, ms || (act ? 8000 : 4200));
    } catch (e) { /* 略過 */ }
  }

  /** 主要按鈕跟著開場主題換色（跟 WARMTH OS 各頁的 --accent 同一組，os/phone-theme.css）；不再用粉藍漸層 */
  var THEME_ACC = { abyss: ['#8FB8FF', '#07102B'], vapor: ['#F0B8DA', '#2A1236'], christmas: ['#D6BE8C', '#211A0C'], valentine: ['#E9C8C5', '#3A1420'], gothic: ['#DDBC7E', '#260B13'], amethyst: ['#C3A8FF', '#1C1430'] };
  function themeVars(root) {
    var th = 'abyss';
    try { if (localStorage.getItem('warmth.dream.ui') !== 'off') th = (JSON.parse(localStorage.getItem('warmth.intro.settings') || '{}') || {}).theme || 'abyss'; } catch (e) { th = 'abyss'; }
    if (th === 'auto') { var d = new Date(), m = d.getMonth() + 1, t = d.getDate(); th = (m === 11 && t >= 25) || m === 12 || (m === 1 && t <= 6) ? 'christmas' : m === 2 && t <= 15 ? 'valentine' : m === 10 && t >= 18 ? 'gothic' : 'vapor'; }
    var a = THEME_ACC[th] || THEME_ACC.abyss;
    root.style.setProperty('--yws-acc', a[0]); root.style.setProperty('--yws-acc-ink', a[1]);
  }
  function avatarHtml(c, cls) { var n = Array.from(String(c && c.name || '?').trim()).slice(-1)[0] || '?';   /* 跟聲音與通話、動態島一樣：名字的最後一個字 */ return '<span class="' + (cls || 'yws-av') + '">' + (c && c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : esc(n)) + '</span>'; }
  function head() {
    var c = S.c;
    return '<header class="yws-head">' + avatarHtml(c) + '<div class="yws-who"><b>' + esc(c ? c.name : 'TA') + ' 為你唱</b></div>' +
      '<button type="button" class="yws-x" data-y="close" aria-label="' + (S.state === 'make' && S.job ? '關閉（歌會在背景繼續做）' : '關閉') + '"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>';
  }
  var ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>', ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>';
  function lyricsHtml(song) {
    var i = 0, zo = zhOn(S && S.c), lg = langAttr();
    return song.sections.map(function (s) {
      return '<div class="yws-sec">' + s.lines.map(function (t) { var k = i++; return '<p class="yws-ln" data-ln="' + k + '"><span' + lg + '>' + esc(t) + '</span>' + (zo ? zhHtml(zhOf(song, t, k)) : '') + '</p>'; }).join('') + '</div>';
    }).join('');
  }
  /** 原文的 lang（韓文照詞斷行、日文字形） */
  function langAttr() { var n = natOf(S && S.c); return n && n.bcp ? ' lang="' + esc(n.bcp) + '"' : ''; }
  /** 歌名：只說原文的角色在旁邊附中文歌名 */
  function titleHtml(song, cls) { var z = zhOn(S && S.c) && song.titleZh ? song.titleZh : ''; return '<p class="' + cls + '">《<span' + langAttr() + '>' + esc(song.title) + '</span>》' + (z ? '<small class="yws-tz">' + esc(z) + '</small>' : '') + '</p>'; }
  /** 補翻譯回來了：卡片上還沒有中文的那幾句補上（不重畫整張卡） */
  function paintZh(song) {
    if (!S || S.song !== song || !zhOn(S.c)) return;
    S.card.querySelectorAll('.yws-title, .yws-title-s').forEach(function (t) { if (song.titleZh && !t.querySelector('.yws-tz')) t.insertAdjacentHTML('beforeend', '<small class="yws-tz">' + esc(song.titleZh) + '</small>'); });
    var tl = S.state === 'play' && S.tl ? S.tl.lines : null;
    S.card.querySelectorAll('.yws-ln[data-ln]').forEach(function (p) {
      if (p.querySelector('.yws-lz')) return;
      var i = +p.getAttribute('data-ln'), txt = tl ? (tl[i] && tl[i].text) : (song.lines[i] && song.lines[i].text), z = zhOf(song, txt, tl ? null : i);
      if (z) p.insertAdjacentHTML('beforeend', zhHtml(z));
    });
  }
  function modeNote(mode) {
    if (mode === 'voice') return '先由 Eleven Music 唱原創副歌，再用 Voice Changer v2 換成角色音色。兩項服務各計一次用量，仍可能帶有伴奏。';
    return 'TA 寫詞，ElevenLabs 作曲、編曲，由 AI 歌手演唱——不是 TA 本人的聲音。';
  }
  function creditNote(mode) {
    return mode === 'voice' ? '會使用<b>作曲與歌唱換聲</b>兩項額度，重聽不另計費。'
      : '作曲要 <b>ElevenLabs 付費方案</b>，每唱一首都會用掉額度（歌越長用越多）；做好的歌會存在這台裝置，重聽不用再花。';
  }
  /** 唱不成時下面的按鈕：依原因給「真的有用」的那一個（不會自己好的錯誤不給「再試一次」） */
  function failActs(e, mode, c) {
    var code = e.code || 'server', a = [];
    if (/^(busy|network|dropped|timeout|server|invalid|badaudio)$/.test(code) && S.song) a.push(['rerec', '再錄一次']);
    else if (code === 'nolyrics') a.push(['retry', '再試一次']);
    else if (code === 'rejected') a.push(['again', '換一首']);
    else if (code === 'rights') a.push(['again', '查看音色授權']);
    else if (/^(plan|cors|novoice|model)$/.test(code)) a.push(['goset', '到 TA 的聲音設定', 'Voice:c']);
    else if (/^(nokey|auth)$/.test(code)) a.push(['goset', '到聲音服務', 'Voice:services']);
    else if (/^(noai|noaikey)$/.test(code)) a.push(['goset', '到 AI 服務', 'AI']);
    return a;
  }
  function pct() {
    var j = S && S.job, p = S && S.prog; if (!S) return 0;
    if (p && p.step === 'load') return 90;
    if (!j) return 4;
    var now = Date.now(), expect = j.mode === 'voice' ? 14 : 20 + (j.cfg ? j.cfg.chatSec : 60) * 0.6;
    return j.step === 'record' ? 22 + 70 * (1 - Math.exp(-((now - (j.tr || now)) / 1000) / expect)) : 4 + 16 * (1 - Math.exp(-((now - j.t0) / 1000) / 8));
  }
  function draw() {
    if (!S) return;
    var card = S.card, h = head(), st = S.state, c = S.c, prevSt = card.getAttribute('data-st'), h0 = prevSt ? card.offsetHeight : 0;
    var fe = document.activeElement, keep = fe && card.contains(fe) && fe.getAttribute ? [fe.getAttribute('data-y'), fe.getAttribute('data-i')] : null;
    if (st === 'pick') {
      var mode = S.mode, cv = canVoice(c);
      h += '<div class="yws-body">' +
        (S.askText ? '<div class="yws-ask"><small>你剛剛說</small><p>「' + esc(S.askText) + '」</p></div><p class="yws-lead">照這句話寫一首；也可以換個主題：</p>' : '<p class="yws-lead">想聽 TA 唱什麼？</p>') +
        '<div class="yws-chips" role="group" aria-label="主題">' + THEMES.map(function (t, i) { return '<button type="button" class="yws-chip" data-y="theme" data-i="' + i + '" aria-pressed="' + (S.themeI === i) + '">' + esc(t[0]) + '</button>'; }).join('') + '</div>' +
        '<label class="yws-fld"><span>想補充的話（選填）</span><input type="text" maxlength="60" data-y="extra" placeholder="例如：今天考試考完了" value="' + esc(S.extra || '') + '"></label>' +
        (cv ? '<div class="yws-seg" role="group" aria-label="唱歌方式"><button type="button" data-y="mode" data-m="song" aria-pressed="' + (mode === 'song') + '">完整歌曲</button><button type="button" data-y="mode" data-m="voice" aria-pressed="' + (mode === 'voice') + '">TA 的聲音清唱</button></div>' : '') +
        '<p class="yws-how">' + modeNote(mode) + '</p>' +
        (mode==='voice'?'<button class="yws-ghost" type="button" data-y="authorize" aria-pressed="'+!!rights(c)+'">'+
          (rights(c)?'音色授權已確認 · 撤回':'我擁有這個音色或已獲歌唱授權')+'</button>':'')+
        (lsGet(CREDIT_KEY) ? '' : '<div class="yws-credit" role="note"><p>' + creditNote(mode) + '</p><button type="button" data-y="credit">知道了</button></div>') +
        '<button type="button" class="yws-go" data-y="go"'+(mode==='voice'&&!rights(c)?' disabled':'')+'>請 TA 唱</button>';
      if (S.lib && S.lib.length) h += '<h4 class="yws-sub">TA 唱過的歌<em>' + S.lib.length + '</em></h4><div class="yws-lib">' + S.lib.slice(0, 12).map(function (s) {
        var kind = s.mode === 'song' ? '完整歌曲' : s.mode === 'voice' ? (s.v === 2 ? 'TA 的聲音' : 'TA 的聲音（舊版）') : s.score ? '本機合成哼唱' : '哼唱（舊版）';
        return '<button type="button" class="yws-libi" data-y="replay" data-id="' + esc(s.id) + '"><b>' + esc(s.title) + '</b><span>' + kind + ' · ' + new Date(s.createdAt).toLocaleDateString('zh-TW') + '</span></button>';
      }).join('') + '</div>';
      h += '</div>';
    } else if (st === 'make') {
      var j = S.job, step = S.prog && S.prog.step === 'load' ? 'load' : j ? j.step : 'write', jm = j ? j.mode : S.mode;
      var label = step === 'record' ? (jm === 'voice' ? 'TA 在試唱' : '錄音中') : step === 'load' ? '讀取中' : 'TA 在寫歌';
      h += '<div class="yws-body yws-make" data-step="' + esc(step) + '"><div class="yws-orb" aria-hidden="true"><i></i><i></i><i></i></div><p class="yws-step" role="status">' + esc(label) + '<span class="yws-dots" aria-hidden="true"><i></i><i></i><i></i></span></p>' +
        '<div class="yws-bar"><i style="width:' + pct().toFixed(1) + '%"></i></div>' + (S.song ? titleHtml(S.song, 'yws-title-s') + '<div class="yws-pre" aria-hidden="true">' + S.song.lines.slice(0, 2).map(function (l) { return '<p' + langAttr() + '>' + esc(l.text) + '</p>'; }).join('') + '</div>' : '') +
        (j ? '<button type="button" class="yws-ghost" data-y="cancel">取消這首</button>' : '') + '</div>';
    } else if (st === 'play') {
      var R = S.res, voice = R.mode === 'voice', old = R.mode === 'hum' || !!R.legacy;
      h += '<div class="yws-body yws-stage">' + titleHtml(S.song, 'yws-title') +
        '<p class="yws-tags">' + (R.mode === 'song' ? '<span class="v">完整歌曲</span>' + (R.singer ? '<span>' + esc(R.singer.split('，')[0]) + '</span>' : '') : voice && !old ? '<span class="v">TA 的聲音</span>' : R.score ? '<span>本機合成哼唱</span>' : '<span>舊版合成</span>') +
        (S.source === 'demo' ? '<span>示範歌詞</span>' : '<span>原創</span>') + '</p>' +
        (S.note ? '<p class="yws-note">' + esc(S.note) + '</p>' : '') +
        (voice && !old ? '<p class="yws-how">'+(S.rights?.vocal==='singing-v2'?'原創清唱 · 授權音色換聲 · 私人作品':'舊版角色試唱')+'</p>' : R.mode === 'song' ? '<p class="yws-how">AI 歌手演唱，不是 TA 本人的聲音。</p>' : '') +
        '<div class="yws-vizbox"><canvas class="yws-viz" width="640" height="96" aria-hidden="true"></canvas>' +
        '<button type="button" class="yws-tap" data-y="tapplay" hidden><span>點一下，聽 TA 唱</span></button></div>' +
        '<div class="yws-lyr" aria-live="off">' + S.tl.lines.map(function (l, i) { return '<p class="yws-ln" data-ln="' + i + '"><span' + langAttr() + '>' + esc(l.text) + '</span>' + (zhOn(c) ? zhHtml(zhOf(S.song, l.text)) : '') + '</p>'; }).join('') + '</div>' +
        '<div class="yws-time"><span data-y="cur">0:00</span><div class="yws-prog"><i></i></div><span data-y="tot">' + fmt(S.tl.total) + '</span></div>' +
        (R.takes && R.takes.length > 1 ? '<div class="yws-takes" role="group" aria-label="版本">' + R.takes.map(function (b, i) { return '<button type="button" data-y="take" data-i="' + i + '" aria-pressed="' + (S.take === i) + '">第 ' + (i + 1) + ' 版</button>'; }).join('') + '</div>' : '') +
        '<div class="yws-ctl"><button type="button" class="yws-ghost" data-y="again">換一首</button><button type="button" class="yws-play" data-y="toggle" aria-label="播放"></button><button type="button" class="yws-ghost" data-y="save"' + (S.saved ? ' disabled' : '') + '>' + (S.saved ? '已存進歌單' : '存進歌單') + '</button></div></div>';
    } else if (st === 'unsung') {
      var E = S.fail || {}, acts = failActs(E, S.failMode || S.mode, c);
      h += '<div class="yws-body yws-unsung">' + (S.song ? titleHtml(S.song, 'yws-title') : '') +
        '<blockquote class="yws-say"><p>' + esc(E.say || '這次唱不出來……') + '</p></blockquote>' +
        (S.song ? '<div class="yws-lyr yws-lyr-still">' + lyricsHtml(S.song) + '</div>' : '') +
        '<div class="yws-why" role="note"><b>' + esc(E.plain || '這次沒有唱成') + '</b><span>' + esc(E.fix || '') + '</span>' + (E.detail ? '<small>ElevenLabs 的原話：' + esc(E.detail) + '</small>' : '') + '</div>' +
        '<div class="yws-ctl">' + (S.song ? '<button type="button" class="yws-ghost" data-y="read" aria-pressed="' + (!!S.reading || !!S.readSys) + '">' + (S.reading || S.readSys ? '停' : '念給我聽') + '</button>' : '') +
        acts.map(function (a) { return '<button type="button" class="yws-ghost" data-y="' + a[0] + '"' + (a[2] ? ' data-page="' + a[2] + '"' : '') + '>' + esc(a[1]) + '</button>'; }).join('') +
        (S.song || acts.length ? '' : '<button type="button" class="yws-ghost" data-y="again">回到選主題</button>') + '</div></div>';
    } else if (st === 'error') {
      h += '<div class="yws-body"><p class="yws-lead">' + esc(S.err || '沒有唱成功') + '</p><button type="button" class="yws-go" data-y="again">回到選主題</button></div>';
    }
    card.style.height = ''; card.style.transition = ''; clearTimeout(S.morphT);
    card.innerHTML = h;
    card.setAttribute('data-st', st);
    if (h0) morph(card, h0);
    if (keep && keep[0]) {                                   // 重畫後焦點留在同一顆按鈕（鍵盤、輔助功能不跳位）
      var back = card.querySelector('[data-y="' + keep[0] + '"]' + (keep[1] != null ? '[data-i="' + keep[1] + '"]' : ''));
      if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }
    if (st === 'play') { S.canvas = S.card.querySelector('.yws-viz'); S.li = -2; syncCtl(); paint(); if (!S.playing) showAt(S.off || 0); }
  }
  /** 換畫面時抽屜的高度用過場接起來，不要瞬間跳幾百 px；內容淡入。減少動態效果：只淡入 */
  function morph(card, h0) {
    var h1 = card.offsetHeight, body = card.querySelector('.yws-body');
    if (Math.abs(h1 - h0) < 4) return;
    if (body && body.animate) try { body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: REDUCED ? 160 : 220, easing: 'ease-out' }); } catch (e) { /* 略過 */ }
    if (REDUCED) return;
    card.style.height = h0 + 'px'; card.style.overflowY = 'hidden';
    void card.offsetHeight;
    card.style.transition = 'height .3s cubic-bezier(.22, 1, .36, 1)'; card.style.height = h1 + 'px';
    S.morphT = setTimeout(function () { card.style.height = ''; card.style.transition = ''; card.style.overflowY = ''; }, 340);
  }
  /** 準備中的進度條：作曲要多久不知道，照經過的時間慢慢往前（不會到底）。只改寬度，不重建 */
  function progress() {
    var bar = S && S.card.querySelector('.yws-bar i'); if (!bar) return;
    bar.style.width = pct().toFixed(1) + '%';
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
    if (REDUCED) S.rafT = setTimeout(tick, 250); else S.raf = requestAnimationFrame(tick);   // 減少動態效果：聲波只照音量每 250ms 更新一次
  }
  function paint(t) {
    var cv = S && S.canvas; if (!cv) return;
    var g = cv.getContext('2d'), w = cv.width, hh = cv.height; g.clearRect(0, 0, w, hh);
    var n = 48, env = S.res && S.res.env, lv = 0;
    if (S.playing && t != null) lv = env && env.length ? env[Math.min(env.length - 1, Math.floor(t / 0.04))] || 0 : 0.5;
    var grd = g.createLinearGradient(0, hh, 0, 0); grd.addColorStop(0, 'rgba(143,184,255,.85)'); grd.addColorStop(1, 'rgba(255,159,207,.85)');
    g.fillStyle = grd;
    for (var i = 0; i < n; i++) {
      var edge = Math.sin(Math.PI * (i + 0.5) / n), wob = REDUCED ? 0.8 : 0.5 + 0.5 * Math.sin(i * 0.9 + (t || 0) * 7) * Math.sin(i * 0.37 - (t || 0) * 3.1);
      var v = lv ? Math.pow(lv, 0.7) * edge * (0.3 + 0.7 * Math.abs(wob)) : 0.06;
      var bh = Math.max(3, v * hh * 0.9), x = i * (w / n) + 2;
      g.fillRect(x, (hh - bh) / 2, w / n - 4, bh);
    }
  }
  function setPerf(me, p) {
    me.rights=p.rights;me.song = p.song; me.source = p.source; me.note = p.note || ''; me.res = p.res; me.tl = p.res.timeline; me.blob = p.blob; me.take = 0;
    me.urls = (p.res.takes || [p.blob]).map(function (b) { return URL.createObjectURL(b); });
    me.url = me.urls[0];
  }
  /** 卡片接上一個 job（剛按「請 TA 唱」、或重新打開卡片時這個角色的歌還在背景做） */
  function attach(job) {
    S.job = job; S.state = 'make'; S.prog = null; S.mode = job.mode;
    S.song = job.song; S.source = job.source; S.note = job.note; S.res = null; S.saved = false; S.off = 0; S.want = false; S.fail = null;
    stopProg();
    S.progT = setInterval(function () { if (S && S.state === 'make') progress(); }, 400);
    draw();
  }
  /** 開始做一首歌。o.song：用同一份歌詞再錄（不重寫詞）；o.mode：這次的唱法 */
  function start(o) {
    if (!S) return;
    o = o || {};
    var c = S.c, th = THEMES[S.themeI] || THEMES[5];
    stopAudio(); stopRead(); dropUrls(S);
    if (S.job) abortJob(S.job);
    abortJob(jobFor(c));                                      // 同一個角色同時只做一首
    var mode = o.mode || S.pickMode || modeFor(c);
    var job = { id: ++jobSeq, c: c, cancel: false, ac: null, step: o.song ? 'record' : 'write', song: o.song || null, source: o.source || '', note: '', t0: Date.now(), tr: o.song ? Date.now() : 0, mode: mode, cfg: settings(c) };
    try { job.ac = window.AbortController ? new AbortController() : null; } catch (e) { job.ac = null; }
    JOBS.push(job);
    S.failMode = mode;
    attach(job);
    var extra = [S.askText, S.extra].filter(Boolean).join('；').slice(0, 120);
    make({ character: c, theme: S.askTheme || th[1], extra: extra, mode: mode, song: o.song, source: o.source, signal: job.ac ? job.ac.signal : undefined, on: function (k, d) {
      if (job.cancel) return;
      if (k === 'song') { job.song = d.song; job.source = d.source; job.note = d.note; if (zhOn(c)) fillZh(d.song, c).then(function (hit) { if (hit) paintZh(d.song); }); }
      if (k === 'record') { job.step = 'record'; job.tr = Date.now(); }
      if (S && S.job === job && (k === 'song' || k === 'record')) { S.song = job.song; S.source = job.source; S.note = job.note; draw(); }
    } }).then(function (p) {
      if (job.cancel) return;
      dropJob(job);
      // 做好就存進「TA 唱過的歌」（已經用掉額度：卡片關著也要存）
      var saved = dbPut(record(p)).then(function (o2) { dbPrune(c && c.id); return o2; }, function () { return null; });
      if (S && S.job === job) {
        var me = S; me.job = null; stopProg(); me.calls++;
        setPerf(me, p); me.state = 'play'; me.li = -2; draw(); play(0);
        saved.then(function (o2) { if (o2 && S === me) me.libId = o2.id; return dbAll(c && c.id); }).then(function (l) { if (S === me && l) me.lib = l; });
      } else {
        saved.then(function (o2) { pill('《' + p.song.title + '》做好了，存在「TA 唱過的歌」', o2 ? { label: '聽', fn: function () { open({ characterId: c && c.id, songId: o2.id }); } } : null); });
      }
    }, function (e) {
      if (job.cancel || (e && e.code === 'cancelled')) return;
      dropJob(job);
      if (!(e && e.code)) e = dress(singError('server', e && e.message), c);
      if (e.song === undefined) e.song = job.song;
      if (S && S.job === job) {
        S.job = null; stopProg(); S.calls++;
        S.state = 'unsung'; S.fail = e; S.failMode = mode; S.song = e.song || null; S.source = e.source || ''; draw();
        if (S.song && zhOn(c)) { var fs = S.song; fillZh(fs, c).then(function (hit) { if (hit) paintZh(fs); }); }
      } else {
        if (c) LAST_FAIL[c.id] = { e: e, mode: mode };
        pill('這首歌沒做成：' + e.plain, { label: '看看', fn: function () { open({ characterId: c && c.id, showFail: true }); } });
      }
    });
  }
  function replay(id) {
    var item = (S.lib || []).filter(function (s) { return s.id === id; })[0]; if (!item) { draw(); return; }
    stopAudio(); stopRead(); dropUrls(S);
    S.song = item.song; S.source = item.source; S.note = ''; S.saved = false; S.off = 0; S.res = null;
    S.state = 'make'; S.prog = { step: 'load' }; draw();
    var me = S, blob = item.blob, tok = me.loadTok = (me.loadTok || 0) + 1;
    // 存起來的是做好的音檔：直接交給播放器（不會再呼叫 ElevenLabs）；長度與聲波的起伏另外解一次
    decode(blob).then(function (m) {
      if (S !== me || me.loadTok !== tok || me.state !== 'make') return;
      var song = item.song || { title: item.title, lines: [], sections: [] };
      if (!song.sections) song.sections = [{ name: 'Verse', lines: (song.lines || []).map(function (l) { return l.text; }) }];
      var tl = item.tl || timelineOf([{ ms: (m.dur || 30) * 1000, lines: song.sections[0].lines }], m.dur || 30);
      me.song = song; me.prog = null;
      me.libId=item.id;
      setPerf(me, { song: song, rights:item.rights, source: item.source, note: '', blob: blob, res: { timeline: tl, mode: item.mode, score:item.score, prefs:item.prefs, midi:item.midi, locale:item.locale, env: m.env, takes: item.takes || null, part: item.tl ? item.tl.lines.map(function (l) { return l.text; }) : null, singer: item.singer || '', legacy: item.v !== 2 } });
      me.state = 'play'; me.li = -2; draw(); play(0);
    }).catch(function () { if (S === me && me.loadTok === tok) { me.prog = null; me.state = 'error'; me.err = '這首歌讀不出來了'; draw(); } });
  }
  function switchTake(i) {
    if (!S || !S.res || !S.urls || !S.urls[i] || S.take === i) return;
    stopAudio();
    S.take = i; S.url = S.urls[i]; S.blob = S.res.takes[i]; S.off = 0;
    // 只更新版本按鈕、時間與聲波，不重畫整張卡（焦點留在按鈕上）
    S.card.querySelectorAll('[data-y="take"]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-i') === i)); });
    decode(S.blob).then(function (m) {
      if (!S || S.take !== i || S.state !== 'play') return;
      S.res.env = m.env;
      if (m.dur) { S.tl = timelineOf([{ ms: m.dur * 1000, lines: S.res.part || S.tl.lines.map(function (l) { return l.text; }) }], m.dur); S.res.timeline = S.tl; var tot = S.card.querySelector('[data-y="tot"]'); if (tot) tot.textContent = fmt(S.tl.total); S.li = -2; showAt(S.off || 0); }
    });
    showAt(0); paint(); play(0);
  }
  function readAloud() {
    if (!S || !S.song) return;
    if (S.reading || S.readSys) { stopRead(); draw(); return; }
    var me = S, text = S.song.title + '。' + S.song.lines.map(function (l) { return l.text; }).join('，'), V = window.YWVoiceOut;
    var sys = function () {
      try {
        var u = new SpeechSynthesisUtterance(text), v = me.c && me.c.data && me.c.data.voice || {};
        u.lang = v.language || 'zh-TW'; u.rate = clamp(v.rate || 1, 0.6, 1.6);
        var bv = v.browserVoice && (speechSynthesis.getVoices() || []).filter(function (x) { return x.name === v.browserVoice; })[0]; if (bv) u.voice = bv;
        if (window.YWSay && window.YWSay.fit) window.YWSay.fit(u, { who: me.c });   // 沒選裝置聲音：挑最自然、同性別的那個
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
  /** 帶去設定：'AI'＝AI 服務；'Voice:services'＝聲音與通話 › 聲音服務；'Voice:c'＝聲音與通話 › 這位角色（唱法、歌手、歌長都在那裡） */
  function goSettings(page) {
    var W = window.WarmthOS, cid = S && S.c ? S.c.id : '';
    close();
    if (/^Voice/.test(page)) {
      var hash = page === 'Voice:services' ? '#services' : cid ? '#c=' + encodeURIComponent(cid) : '';
      try { if (window.__ywAudio && window.__ywAudio.openVoiceSettings) { window.__ywAudio.openVoiceSettings(hash); return; } } catch (e) { /* 略過 */ }
      try { if (W && W.nav && W.nav('Voice.html' + hash)) return; } catch (e) { /* 略過 */ }
      pill(page === 'Voice:services' ? '到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」看看' : '到「我的 → 通知與聲音 → 聲音與通話」點 TA 看看');
      return;
    }
    try { if (W && W.nav && W.nav(page + '.html')) return; } catch (e) { /* 略過 */ }
    pill('到「我的 → 連線與服務 → AI 設定」看看');
  }
  function onClick(e) {
    if (!S) return;
    if (e.target === S.root) { if (!(S.state === 'make' && S.job)) close(); return; }   // 作曲中點到外面不關（一首要等一陣子，誤觸就白等）
    var b = e.target.closest && e.target.closest('[data-y]');
    outUnlock();                                   // 卡片上的任何一次點擊都順便把播放器啟動好
    if (!b) return;
    var y = b.getAttribute('data-y');
    try { if (window.YWAudioUnlock) window.YWAudioUnlock(); } catch (er) { /* 略過 */ }
    if (y === 'close') close();
    else if (y === 'theme') { S.themeI = +b.getAttribute('data-i'); S.askTheme = ''; draw(); }
    else if (y === 'mode') { S.mode = S.pickMode = b.getAttribute('data-m') === 'voice' ? 'voice' : 'song'; if (S.c) saveSettings(S.c.id, { mode: S.mode }); draw(); }
    else if (y === 'authorize') { authorize(S.c,!rights(S.c)); draw(); }
    else if (y === 'credit') { lsSet(CREDIT_KEY, '1'); draw(); }
    else if (y === 'go') { lsSet(CREDIT_KEY, '1'); start(); }
    else if (y === 'cancel') { abortJob(S.job); S.job = null; stopProg(); S.state = 'pick'; draw(); }
    else if (y === 'again') { stopAudio(); stopRead(); S.state = 'pick'; S.askTheme = ''; S.askText = ''; dbAll(S.c && S.c.id).then(function (l) { if (S && S.state === 'pick') { S.lib = l; draw(); } }); draw(); }
    else if (y === 'retry') { stopRead(); start(); }
    else if (y === 'rerec') { stopRead(); start({ song: S.song, source: S.source, mode: S.failMode || S.mode }); }
    else if (y === 'goset') goSettings(b.getAttribute('data-page') || 'AI');
    else if (y === 'read') readAloud();
    else if (y === 'toggle') { if (S.playing) { S.want = false; stopAudio(); syncCtl(); } else play(S.off && S.off < S.tl.total - 0.3 ? S.off : 0); }
    else if (y === 'tapplay') play(S.off && S.off < S.tl.total - 0.3 ? S.off : 0);
    else if (y === 'take') switchTake(+b.getAttribute('data-i'));
    else if (y === 'save') saveToPlaylist();
    else if (y === 'replay') replay(b.getAttribute('data-id'));
  }
  function onInput(e) { if (S && e.target.matches('[data-y="extra"]')) S.extra = e.target.value; }

  /** 打開唱歌卡片。opt：characterId；ask＝使用者在聊天裡說的那句話（例如「唱首晚安曲給我聽」）→ 帶進選主題畫面，
      按「請 TA 唱」才開始（每一首都會用掉 ElevenLabs 額度，不因為一句話就自動花錢）；songId＝直接播「TA 唱過的歌」裡的那首；
      showFail＝顯示剛剛在背景沒做成的那首 */
  function open(opt) {
    opt = opt || {};
    if (S) close();
    hidePill();
    var root = el('div', 'yws-root'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'TA 為你唱');
    themeVars(root);
    var card = el('div', 'yws-card'); root.appendChild(card);
    document.body.appendChild(root);
    S = { root: root, card: card, state: 'pick', themeI: 0, c: null, lib: [], url: '', urls: [], off: 0, mode: 'song', calls: 0, job: null };
    root.addEventListener('click', onClick); root.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey, true);
    card.innerHTML = '<p class="yws-lead" style="padding:40px 0;text-align:center">讀取中…</p>';
    var me = S, ask = opt.ask ? String(opt.ask).trim() : '', w = ask ? (wants(ask) || { theme: themeOf(ask), extra: ask }) : null;
    var pc = opt.characterId ? apiJson('/api/characters/' + encodeURIComponent(opt.characterId)).catch(function () { return null; }) : Promise.resolve(null);
    pc.then(function (c) {
      if (S !== me) return;
      me.c = c; me.mode = modeFor(c);
      return dbAll(c && c.id).then(function (l) { me.lib = l; });
    }).then(function () {
      if (S !== me) return;
      var running = jobFor(me.c), lf = me.c && LAST_FAIL[me.c.id];
      if (running) { attach(running); return; }
      if (opt.songId) { replay(opt.songId); return; }
      if (opt.showFail && lf) { delete LAST_FAIL[me.c.id]; me.state = 'unsung'; me.fail = lf.e; me.failMode = lf.mode; me.song = lf.e.song || null; me.source = lf.e.source || ''; draw(); return; }
      if (w) {
        me.askText = ask.slice(0, 60); me.askTheme = w.theme;
        var ti = -1; THEMES.forEach(function (t, i) { if (t[1] === w.theme) ti = i; });
        me.themeI = ti;
      } else if (opt.autoTheme != null) me.themeI = +opt.autoTheme;
      draw();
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
      return make({ character: c, written:opt.written, language:opt.language,mode:opt.mode,dna:opt.dna,theme: opt.theme, extra: opt.extra, quick: opt.quick !== false, timeoutMs: opt.timeoutMs, signal: ac ? ac.signal : undefined, on: function (k, d) {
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
  function keep(p,pinned=false) { return dbPut({...record(p),pinned:pinned===true}).then(function (o) { dbPrune(p.character && p.character.id); return o; }); }
  /** 存進「一起聽」的私人歌單（用已經做好的音檔，不會再呼叫 ElevenLabs） */
  function toPlaylist(p) {
    var A = window.__ywAudio;
    if (!A || typeof A.saveSongTrack !== 'function') return Promise.reject(new Error('找不到歌單（一起聽）'));
    var c = p.character, tl = p.res.timeline, who = c ? c.name : 'TA';
    return A.saveSongTrack({ name: p.song.title, artist: p.res.mode === 'song' ? who + ' 寫詞・AI 歌手演唱' : p.res.mode==='hum'?'餘溫 · 合成哼唱':who + ' 清唱', blob: p.blob, lyricsText: lrc(tl, zhOn(c) ? p.song : null), duration: p.seconds || tl.total, characterId: c && c.id })
      .then(null, function (e) { throw new Error('沒有存成功：' + (e && e.message || '')); });
  }

  window.YWSing = {
    open: open, close: close, wants: wants, perform: perform, keep: keep, toPlaylist: toPlaylist,
    library:library, rehearsal:rehearsal, recall:recall,forget:forgetSong,
    draft:draft,rights:rights,authorize:authorize,settings: settings, saveSettings: saveSettings, autoSinger: autoSinger, canVoice: canVoice, CHAT_SECS: CHAT_SECS, CALL_SECS: CALL_SECS,
    syllables: syllables, lrc: lrc, zhOf: zhOf, why: function (code) { var w = WHY[code]; return w ? { plain: w[0], fix: w[1], say: w[2] } : null; },
    get state() { return S ? { state: S.state, playing: !!S.playing, needTap: !!S.needTap, mode: S.res ? S.res.mode : S.mode, source: S.source || '', note: S.note || '', time: S.off || 0, title: S.song ? S.song.title : '', take: S.take || 0, takes: S.res && S.res.takes ? S.res.takes.length : 0, fail: S.fail ? { code: S.fail.code, plain: S.fail.plain, fix: S.fail.fix, say: S.fail.say } : null, reading: !!(S.reading || S.readSys), calls: S.calls, ask: S.askText || '' } : null; },
    get jobs() { return JOBS.map(function (j) { return { id: j.id, step: j.step, mode: j.mode, title: j.song ? j.song.title : '', charId: j.c && j.c.id }; }); },
    _compose: compose, _attempts: attemptsFor, _timeline: timelineOf, _parseLyrics: parseLyrics, _shape: shape, _fillZh: fillZh, _demoSong: demoSong, _plan: planOf, _singerEn: singerEn, _cleanStyle: cleanStyle, _sexOf: sexOf, _pill: pill
  };
})();
