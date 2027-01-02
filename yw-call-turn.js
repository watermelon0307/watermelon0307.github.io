/* 餘溫通話：話輪、安靜、控制標記與語氣標記的小工具（window.YWTurn）。
   通話畫面（yw-call-monitor.js）與頁面裡的後端（index.html 的 /api/calls/:id/say、/api/tts）共用這一份。

   ── 出處與授權 ──
   下面標了「Earshot」的函式與提示詞，改寫自 Earshot「聽著呢」：https://github.com/facc33176-rgb/earshot
     web/lib/turn.mjs（joinSaid、isWait、mayBeWait、停頓常數）、web/lib/speech.mjs（segmentPause、hasSpeech）、
     web/lib/idle.mjs（安靜時間表、小動靜、askedToWait、isNight、道別句）、server/tags.js（控制標記過濾）、
     server/prompt.js（VOICE_TAGS、HANGUP、MAYBE_UNFINISHED、idleNote）、server/fillers.js（回答慢時的小聲音）。
     MIT License，Copyright (c) 2026 Earshot authors。授權全文：https://github.com/facc33176-rgb/earshot/blob/main/LICENSE
   語氣標記的寫法（先說法、再標點、最後才用標記；各家聲音的標記格式）整理自語氣小抄 Say It Like You Mean It：
     https://github.com/facc33176-rgb/tone.skill
     MIT License，Copyright (c) 2026 tone.skill authors。授權全文：https://github.com/facc33176-rgb/tone.skill/blob/main/LICENSE
   兩者的授權條款相同：
     Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
     documentation files (the "Software"), to deal in the Software without restriction, including without limitation
     the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
     to permit persons to whom the Software is furnished to do so, subject to the following conditions:
     The above copyright notice and this permission notice shall be included in all copies or substantial portions
     of the Software.
     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
     THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
     AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
     CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
     DEALINGS IN THE SOFTWARE.
   餘溫的改動：提示詞與小聲音改成台灣繁體；安靜時間表多一份「少一點」的版本並可調整道別時間；
   語氣標記依角色實際的語音供應商與模型決定（tagStyle），不支援的在合成前濾掉（forTts），字幕與通話紀錄一律不顯示（display／caption）。 */
(function () {
  'use strict';
  if (window.YWTurn) return;

  // ───────── 話輪（Earshot web/lib/turn.mjs）─────────
  // 人說一句話常常分成幾截。把幾截接回一句；認得模型回的「[[wait]]」（＝你還沒說完，我繼續聽）。
  function joinSaid(a, b) {
    a = String(a || '').trim(); b = String(b || '').trim();
    if (!a) return b;
    if (!b) return a;
    if (/[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b)) return a + ' ' + b;
    if (/[，。！？、…～；：]$/.test(a)) return a + b;
    if (/[㐀-鿿぀-ヿ]$/.test(a)) return a + '，' + b;
    return a + (/[,.!?~]$/.test(a) ? ' ' : ', ') + b;
  }
  function isWait(all) { return /^\s*\[\[\s*wait\s*\]\]/i.test(String(all || '')); }
  // 串流時開頭可能只來了「[[wa」：還不能唸，也還不能顯示
  function mayBeWait(all) { return /^\s*\[(\[(w(a(i(t(\]\]?)?)?)?)?)?)?$/i.test(String(all || '')) || isWait(all); }
  var QUICK_PAUSE_MS = 800;       // 停頓這麼久就先把這一截交出去，由模型判斷說完沒有
  var PATIENT_PAUSE_MS = 2200;    // 模型回了 [[wait]] 之後：多等一點
  var PATIENT_GIVE_UP_MS = 4000;  // 等了還是沒有下文：照現有的回答

  // ───────── 說話（Earshot web/lib/speech.mjs）─────────
  // 兩句之間停多久。等語音合成的時間已經算在裡面，不會再多停一次。
  function segmentPause(text, elapsedMs, hasPrevious) {
    if (!hasPrevious) return 0;
    var target = /[!?！？][”"’'」』]?\s*$/.test(text || '') ? 300 : 200;
    return Math.max(0, target - Math.max(0, elapsedMs));
  }

  // ───────── 標記 ─────────
  var CTRL = /\[\[[^\]]*\]\]/g;                                   // 控制標記：[[wait]]、[[hangup]]、[[stay]]…永遠不唸、不顯示
  var EL_TAG = /\[(?!\[)[A-Za-z][A-Za-z ,'’\-]{0,48}\]\s?/g;      // ElevenLabs v3／v4 的語氣標記：[chuckles]、[murmuring, very close]
  var MM_WORDS = 'laughs|chuckle|coughs|clear-throat|groans|breath|pant|inhale|exhale|gasps|sniffs|sighs|snorts|burps|lip-smacking|humming|hissing|emm|sneezes';
  var MM_TAG = new RegExp('\\((?:' + MM_WORDS + ')\\)\\s?', 'gi');   // MiniMax speech-2.8 固定的 19 個圓括號標記
  var MM_PAUSE = /<#[\d.]+#>/g;                                    // MiniMax 的停頓
  var STAGE = /[（(][^）)]{0,40}[）)]/g;                           // 括號裡的動作、旁白：不唸
  var ACT = /\*[^*\n]{1,40}\*/g;                                   // *動作*：不唸（跟 YWVoiceOut.clean 同一條規則）
  var ASIDE = /【[^【】\n]{0,20}】/g;                               // 【小聲】：不唸
  var PRE_PUNCT = /[ \t]+([，。！？、…；：～」』）])/g;                    // 拿掉標記或表情符號後，標點前面多出來的空白
  var EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;

  /** 這個聲音聽得懂哪一種語氣標記：'eleven'（方括號英文）／'minimax'（圓括號）／''（都不懂，不要寫、要濾掉） */
  function tagStyle(voice) {
    var v = voice || {}, p = String(v.provider || 'browser'), m = String(v.model || '');
    if (p === 'elevenlabs' && /^eleven_(?:[a-z]+_)*v(?:[3-9]|\d\d)(?:_|$)/i.test(m)) return 'eleven';   // eleven_v3、v4 系列；multilingual_v2、flash／turbo v2.5 不認標記
    if (p === 'minimax' && /speech-2\.8/i.test(m || 'speech-2.8')) return 'minimax';
    return '';
  }
  // 只說原文的角色（yw-nl.js）回的是「原文 [[zh 中文字幕]]」：字幕標記要留給通話畫面的分句器拆（聲音只念原文、畫面顯示中文）。
  // display／caption／filter／strip 傳 { zh: true } 時，其他控制標記照刪，[[zh …]] 留著（caption 會把字幕裡的字一樣清理）。
  var ZH = /\[\[\s*(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)(?:(?!\]\]|\[\[)[^\n])*\]\]/gi;
  var ZH_IN = /^\[\[\s*(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)\s*(?:text\s*=|[:：=])?\s*([\s\S]*?)\s*\]\]$/i;
  function keepZh(text, fn, inner) {
    var box = [];
    var t = String(text || '').replace(ZH, function (m) { box.push(inner ? '[[zh ' + inner(m.replace(ZH_IN, '$1')).trim() + ']]' : m); return '\u0003' + (box.length - 1) + '\u0004'; });
    return fn(t).replace(/\u0003(\d+)\u0004/g, function (_, i) { return box[+i]; });
  }
  /** 給人看的字（字幕、通話紀錄）：控制標記與語氣標記都拿掉 */
  function display(text, o) {
    if (o && o.zh) return keepZh(text, display);
    var F = window.YWVfx;                                         // 〔溫柔〕這類情緒語氣（yw-vfx.js）
    return (F && F.noMood ? F.noMood(text) : String(text || '')).replace(CTRL, '').replace(EL_TAG, '').replace(MM_TAG, '').replace(MM_PAUSE, '').replace(/[ \t]{2,}/g, ' ').replace(PRE_PUNCT, '$1');
  }
  /** 字幕與通話紀錄用的字：再把括號裡的動作、表情符號拿掉——畫面上的字跟聽到的一樣 */
  function caption(text, o) {
    if (o && o.zh) return keepZh(text, caption, caption);
    return display(text).replace(STAGE, '').replace(EMOJI, '').replace(/[ \t]{2,}/g, ' ').replace(PRE_PUNCT, '$1').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n');
  }
  /** 送去合成的字：只留這個聲音聽得懂的語氣標記，其他標記、括號動作、*動作*、【旁白】、表情符號都拿掉；
      數字、時間、電話、顏文字、～、——這些再交給 yw-say.js 整理成念得出來的樣子（沒載到就照舊） */
  function forTts(text, voice) {
    var st = tagStyle(voice), t = String(text || '').replace(CTRL, '');
    if (st === 'minimax') {
      var keep = [];
      t = t.replace(MM_TAG, function (m) { keep.push(m.trim()); return '\u0001' + (keep.length - 1) + '\u0002'; }).replace(STAGE, '').replace(/\u0001(\d+)\u0002/g, function (_, i) { return keep[+i] + ' '; });
    } else t = t.replace(MM_PAUSE, '').replace(STAGE, '');
    // CosyVoice2 只認得這兩個聲音標記（yw-vfx.js 換好的），其他的照樣拿掉
    if (st !== 'eleven') t = t.replace(EL_TAG, voice && voice.provider === 'siliconflow' ? function (m) { return /^\[(?:laughter|breath)\]/i.test(m) ? m : ''; } : '');
    t = t.replace(/\*\*([^*\n]{1,80})\*\*/g, '$1').replace(ACT, ' ').replace(ASIDE, ' ');
    t = t.replace(EMOJI, '').replace(/[~～]+/g, '～').replace(/\s+/g, ' ').replace(PRE_PUNCT, '$1').trim();
    var N = window.YWSay;
    if (N && N.norm) { try { t = N.norm(t, { lang: voice && voice.language }); } catch (e) { /* 整理失敗就用上面清過的字 */ } }
    return t;
  }
  /** 這段字唸出來有沒有東西聽得到（只有標記或標點就不算） */
  function hasSpeech(text) { return !!display(text).replace(STAGE, '').replace(/[\s\p{P}\p{S}]/gu, ''); }

  // 控制標記過濾（Earshot server/tags.js）。回覆是一小段一小段來的，標記可能被切成兩半（"[[hang" + "up]]"）：可疑的尾巴先扣住。
  //   [[hangup]]  說完這句就掛電話      [[stay]]  不要因為安靜而掛      [[sing]]  說完這句就唱一首歌（餘溫加的）      [[snap]]  視訊時幫對方拍一張（對方答應過才會有）
  function filter(o) {
    var held = '', flags = {}, zh = !!(o && o.zh);
    var del = function (s) { return zh ? keepZh(s, function (t) { return t.replace(CTRL, ''); }) : s.replace(CTRL, ''); };
    var tail = function (s) { var i = s.lastIndexOf('[['); if (i >= 0 && s.slice(i).indexOf(']]') < 0) return i; return s.charAt(s.length - 1) === '[' ? s.length - 1 : -1; };
    var take = function (s) {
      if (/\[\[\s*hangup\s*\]\]/i.test(s)) flags.hangup = true;
      if (/\[\[\s*stay\s*\]\]/i.test(s)) flags.stay = true;
      if (/\[\[\s*sing\b[^\]]*\]\]/i.test(s)) flags.sing = true;
      if (/\[\[\s*snap\s*\]\]/i.test(s)) flags.snap = true;
      return del(s);
    };
    return {
      push: function (text) {
        var s = held + String(text || ''); held = '';
        var i = tail(s);
        if (i >= 0 && s.length - i <= 64) { held = s.slice(i); s = s.slice(0, i); }
        return take(s);
      },
      flush: function () { var s = take(held); held = ''; return s.replace(/\[\[[^\]]*$/, '').replace(/\[$/, ''); },
      flags: function () { return { hangup: !!flags.hangup, stay: !!flags.stay, sing: !!flags.sing, snap: !!flags.snap }; }
    };
  }
  function strip(text, o) {
    var f = filter(o), out = f.push(text) + f.flush(), fl = f.flags();
    return { text: out.trim(), hangup: fl.hangup, stay: fl.stay, sing: fl.sing, snap: fl.snap };
  }

  // ───────── 安靜的時候（Earshot web/lib/idle.mjs）─────────
  // 只有在聽、而且對方沒出聲的時候才計時；對方一出聲就重來。
  var GRACE_MS = 3000;   // 道別之後留 3 秒：這時出聲（或點一下畫面）就不掛
  // sound＝一個小動靜（輕咳、哼一下、打哈欠、自言自語）；think＝請模型自己說一兩句
  var DAY_STEPS = [{ at: 30000, kind: 'sound', level: 1 }, { at: 65000, kind: 'think', minute: 1 }, { at: 95000, kind: 'sound', level: 2 },
    { at: 125000, kind: 'think', minute: 2 }, { at: 155000, kind: 'sound', level: 2 }, { at: 185000, kind: 'think', minute: 3 },
    { at: 215000, kind: 'sound', level: 3 }, { at: 245000, kind: 'think', minute: 4 }, { at: 310000, kind: 'think', minute: 5 }];
  var NIGHT_STEPS = [{ at: 40000, kind: 'sound', level: 1 }, { at: 125000, kind: 'think', minute: 2 }, { at: 200000, kind: 'sound', level: 1 }, { at: 250000, kind: 'think', minute: 4 }];
  // 餘溫預設用「少一點」：只有一個小動靜，話也少幾句，不做越來越明顯的引人注意
  var CALM_DAY = [{ at: 30000, kind: 'sound', level: 1 }, { at: 70000, kind: 'think', minute: 1 }, { at: 170000, kind: 'think', minute: 3 }, { at: 310000, kind: 'think', minute: 5 }];
  var CALM_NIGHT = [{ at: 45000, kind: 'sound', level: 1 }, { at: 150000, kind: 'think', minute: 2 }, { at: 280000, kind: 'think', minute: 5 }];

  // 小動靜：[ElevenLabs 標記, MiniMax 標記, 台詞]。等級 1 像不小心發出的聲音，等級 3 是擺明想引起注意。
  var SOUNDS = {
    1: [['[coughs softly]', '(coughs)', '嗯。'], ['[hums softly]', '(humming)', '嗯——嗯……'], ['[quiet yawn]', '(breath)', '唔……'], ['[muttering under breath]', '(emm)', '好安靜喔……嗯……']],
    2: [['[coughs]', '(coughs)', '嗯。'], ['[hums a little louder]', '(humming)', '嗯——嗯——嗯……'], ['[yawns]', '(breath)', '哈啊……嗯。'], ['[mumbling]', '(emm)', '該不會睡著了吧……']],
    3: [['[fake playful cough]', '(coughs)', '咳、咳。'], ['[hums a silly little tune]', '(humming)', '噠噠啦，噠啦……'], ['[muttering, loud enough to be overheard]', '(sighs)', '看來我又在自言自語了……']]
  };
  var NIGHT_SOUNDS = [['[quiet yawn]', '(breath)', '唔……'], ['[hums softly]', '(humming)', '嗯——嗯……'], ['[coughs softly]', '(coughs)', '嗯。']];
  function line(row, style) { return (style === 'eleven' ? row[0] + ' ' : style === 'minimax' ? row[1] + ' ' : '') + row[2]; }
  function idleSound(last, night, level, style, pick) {
    var pool = (night ? NIGHT_SOUNDS : SOUNDS[level] || SOUNDS[1]).map(function (r) { return line(r, style); }).filter(function (x) { return x !== last; });
    return pool[Math.floor((pick || Math.random)() * pool.length) % pool.length];
  }
  var WAIT_RE = /等(我|你|妳)?(一)?下|等等|稍等|等我|馬上回來|马上回来|先別掛|先别挂|不要掛|不要挂|別掛|别挂|hold on|\bwait\b|one sec|give me a (sec|minute)|\bbrb\b|be right back/i;
  function askedToWait(text) { return WAIT_RE.test(String(text || '')); }
  function isNight(date) { var h = (date || new Date()).getHours(); return h >= 23 || h < 6; }
  /** 這一段安靜要做什麼（毫秒，從開始安靜算起）。
      opts：night 夜裡、wait 對方說了「等一下」、stay 模型說不要掛、muted 麥克風關著、
            pace 'calm'（預設）｜'more'（Earshot 原本的時間表）、byeMin 幾分鐘後道別（0＝不自動掛斷）、sounds 有沒有雲端聲音可以發小動靜 */
  function idlePlan(o) {
    o = o || {};
    var byeMin = o.byeMin == null ? 7 : Math.max(0, Number(o.byeMin) || 0), M = 60000;
    var bye = function (ms) { return byeMin ? ms : 0; };
    if (o.stay) return { steps: [], bye: bye(2 * 3600000), reason: 'idle', quiet: true };
    if (o.muted) return { steps: [], bye: bye(Math.max(30, byeMin) * M), reason: 'idle' };
    if (o.wait) return { steps: [{ at: 10 * M, kind: 'think', minute: 10 }], bye: bye(Math.max(13, byeMin) * M), reason: 'idle' };
    var steps = o.night ? (o.pace === 'more' ? NIGHT_STEPS : CALM_NIGHT) : (o.pace === 'more' ? DAY_STEPS : CALM_DAY);
    var end = o.night ? Math.max(5, Math.round(byeMin * 5 / 7)) * M : byeMin * M;     // 夜裡早一點道別（可能睡著了）
    steps = steps.filter(function (s) { return (o.sounds !== false || s.kind !== 'sound') && (!byeMin || s.at < end - 20000); });
    return { steps: steps, bye: bye(end), reason: o.night ? 'asleep' : 'idle' };
  }
  var BYE = { idle: ['那我先掛囉，想聊了隨時再打給我。', '你好像在忙，我先掛了，回來再叫我。'], asleep: ['睡著了嗎？晚安，我先掛了。', '晚安……明天再聊。'] };
  // 示範模式（沒有接 AI）安靜時說的話：現成的幾句，不問「你還在嗎」
  var IDLE_LINES = { 1: ['……我在喔。', '好安靜。沒關係，我在。'], 3: ['在忙嗎？不急，我等你。', '不說話也可以，我陪著。'], 5: ['我在這裡，你慢慢來。', '不用回我，我在。'], night: ['……我在。', '睏了就睡，我在。'] };
  function idleLine(minute, night, pick) { var a = night ? IDLE_LINES.night : IDLE_LINES[minute <= 1 ? 1 : minute <= 3 ? 3 : 5]; return a[Math.floor((pick || Math.random)() * a.length) % a.length]; }
  function byeLine(reason, pick) { var a = BYE[reason] || BYE.idle; return a[Math.floor((pick || Math.random)() * a.length) % a.length]; }

  // ───────── 回答慢時先應一聲（Earshot server/fillers.js）─────────
  var FILLERS = [['[thoughtful]', '(emm)', '嗯……'], ['[softly]', '(breath)', '嗯。'], ['', '', '嗯嗯。'], ['[softly]', '(emm)', '唔……']];
  function fillerLines(style) { return FILLERS.map(function (r) { return (style === 'eleven' && r[0] ? r[0] + ' ' : style === 'minimax' && r[1] ? r[1] + ' ' : '') + r[2]; }); }

  // ───────── 通話提示詞（Earshot server/prompt.js＋語氣小抄）─────────
  var VOICE_TAGS = '原語言口語，短句直接開口。需要才在句首用 [chuckles]、[softly]、[curious]、[sighs] 等標記。' +
    '最多兩個，不重複笑聲或同一語氣。有 [laughs] 就省去「哈哈」。不寫星號、表情、動作。';
  var MINIMAX_TAGS = '只在需要處用 (laughs) (chuckle) (sighs) (breath) (inhale) (exhale) (gasps) (emm) (humming) (coughs) (sniffs) 或 <#0.5#> 停頓（秒，最多 2）。每次合計至多兩個，照此拼法。不寫方括號、星號、動作。';
  var NO_TAGS = '用口語和標點帶出語氣，不寫方括號或圓括號的動作、音效。';
  var HANGUP = '對方明確要結束才道別，末行單寫 [[hangup]]。玩笑、含糊時別掛。請你留下或安靜陪伴才在末行單寫 [[stay]]。控制碼不唸。';

  // A separate engine handles original performances. Never send lyrics.
  var SING = '明確請唱或哼才簡短答應，末行單寫 [[sing]]。只唱原創，點現成歌曲就說明限制。勿寫歌詞旋律、模仿歌聲或編造演唱紀錄。';
  /** 對方這句話是在請 TA 唱歌（前端已經在準備歌了）：告訴模型這一輪只要自然地回一句。kind：true＝這一句剛點的歌／'soon'＝歌還在準備、對方又說了別的 */
  function singNote(kind) {
    return kind === 'soon'
      ? '\n[這不是對方說的話。] 你答應要唱的歌還在準備，馬上就會開始唱。先照常短短回應對方剛說的話，不要把歌詞寫出來，也不用再寫 [[sing]]。'
      : '\n[這不是對方說的話。] 對方想聽你唱歌，你等一下就會唱（一首你自己新寫的短歌，正在準備）。現在只要用你的口吻短短回一句——答應、害羞、說等你想一下都可以——不要把歌詞寫出來，不要用文字模仿唱歌，也不要說自己不會唱。';
  }
  var SING_LINES = ['好，等我想一下。', '嗯……那我唱給你聽。', '好啊，你等我一下。'];
  function singLine() { return SING_LINES[Math.floor(Math.random() * SING_LINES.length)]; }
  // 只說原文的角色（yw-nl.js 的「說話語言」段落在人設那邊，排在這些規則前面）：標記的限制不包括字幕，緊接著再說一次，免得模型把字幕也省掉
  var ZH_SUBS = '上面說不要寫的標記，不包括字幕 [[zh …]]：照「說話語言」那一段，每一句原文後面都要附 [[zh 中文字幕]]（只用這個寫法，不要用括號附中文）。';
  var NIGHT = '現在是深夜：聲音放輕，句子更短，停頓多一點，結尾往下落；氣氛安靜的時候，換了話題也不要突然亮起來。';
  /** 接在角色人設後面的通話規則（語氣標記依這個角色實際的聲音決定）。o.zh：只說原文、要附中文字幕的角色 */
  const greetingKana=/(?:こんにちは|こんばんは)$/u;
  // A recognizer-added ? alone cannot settle a Japanese topic fragment.
  // Past 1.1 seconds, require a short first phrase with both energy and
  // pitch tapering. Do not penalise greetings or clear rising questions.
  function trailingTopic(s,ms,pitch,energy,clauses) {
    if(greetingKana.test(s)||!/^[\p{sc=Han}\p{sc=Katakana}\p{sc=Hiragana}ー々]{1,14}は$/u.test(s))return false;
    return ms<1100&&s.length<=9||!clauses&&ms<1650&&pitch<-.18&&energy<-.22;
  }
  // Pass a relation, never the prior utterance, across a local pause.
  function topicType(s) {
    if(/^\p{sc=Han}{2,24}(?:的[時时]候|[之以][後后])$/u.test(s))return "time";
    if(/^\p{sc=Han}{2,24}有一?[點点]$/u.test(s))return "degree";
    if(/^[가-힣 ]{2,40}[가-힣][은는]$/u.test(s))return "ko";
    if(!greetingKana.test(s)&&/^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{3,32}(?:は|とき|時に|[ただ]時)$/u.test(s))
      return "ja";
  }
  // Keep the full list grace for nouns and unfinished predicates. A clearly
  // closed pair still leaves room for the speaker's own spacing plus a beat.
  function predicate(key,t) {
    if(key==="ja")return /^[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー々]{1,30}(?:です|ます|でした|ました|だった|かった|ていた|ている|ないよ|ないんだ|だよ|だね)$/u.test(t);
    if(key==="ko")return /^[가-힣 ]{2,42}(?:입니다|습니다|예요|이에요|였어요|았어요|었어요)$/u.test(t);
    if(!/^\p{sc=Han}{5,32}$/u.test(t))return false;
    if(key==="degree")return /^(?:不[太敢想知會会確确懂習习]|[擔担]心|想要|感[覺觉]|[覺觉]得)/u.test(t)&&
      !/(?:和|跟|因[為为]|所以|就是|然[後后]|或者|如果|我想|怎[麼么]|有[點点])$/u.test(t);
    if(key==="time")return /^(?:[我你他她][們们]?)(?:常常?|有時|都|就|想|先|便|也|去|再|會|会)/u.test(t)&&
      /(?:[了吧喔啦哦耶啊的]|(?:[去看吃做走找玩回買买聽听])\p{sc=Han}{2,6})$/u.test(t);
    return false;
  }
  // A fast device decoder may finish before the second onset. These are
  // finite budgets from the acoustic edge, including the time spent in ASR.
  function topicLead(s,rising,energy,first) {
    // Lists can continue across several pauses. Restrict や to a noun-like
    // item to avoid mistaking a Kansai sentence ending for a list.
    if(/^[\p{sc=Katakana}ー]{2,20}や$/u.test(s))return 1350;
    if(/^[가-힣 ]{3,48}(?:두고|했으며|였으며|하면서|했지만)$/u.test(s))return 980;
    if(!first)return 0;
    if(/^on (?:january|february|march|april|may|june|july|august|september|october|november|december)$/u.test(s))
      return 1400;
    if(/(?:^|[,、])(?:[聽听據据][說说]|一般[來来][說说]|理[論论]上|原[則则]上)(?:可以|能[夠够]|需要|[應应][該该])$/u.test(s))
      return 900;
    if(/[,，。.!?！？;；、]/u.test(s))return 0;
    if(topicType(s))return 980;
    // These forms can also be answers. Require a continuing contour.
    if(rising>.25&&/^(?:(?:some|any|every)(?:one|body)|those|people) (?:who|that)\b/u.test(s))
      return 980;
    if(energy>0&&rising>-.25&&/^\p{sc=Han}{2,5}(?:[與与]|以及)\p{sc=Han}{2,5}$/u.test(s)&&
        !/^(?:我|你|他|她|[這这那]是)|[了嗎吗呢啊吧]$/u.test(s))return 945;
    return 0;
  }

  // Only a direct, scoped request changes the rest of this call. Keep two
  // small settings on the call session, never source text or a global flag.
  const ownDelivery=mode=>!["interpret","travel","business","immersion","beginner","advanced","polite","pronunciation","local"].includes(mode);
  function styleClause(s) {
    const t=s.replace(/^(?:請|请|麻[煩烦]|我?希望(?=你))?(?:你(?:的)?)?(?:可不可以|能不能|可以|能)?/u,"")
      .replace(/^(說話?|[語语][氣气速]|[聲声]音)(?:也|要|可以|能不能|能)/u,"$1")
      .replace(/^(?:也|再)/u,"");
    const form=t.replace(/^(?:說話?|[語语][氣气]|[聲声]音)(?:得|的|方面)?/u,"")
      .replace(/^(?:再|更|稍微)/u,"").replace(/[嗎吗嘛吧喔呀耶]$/u,"");
    if(/^(?:[溫温]柔|柔和|[輕轻]柔|放柔)一?[點点些]$/u.test(form))return "soft";
    if(/^(?:活[潑泼]|[輕轻]快|有精神|有活力)一?[點点些]$/u.test(form))return "bright";
    if(/^用?(?:自然|口[語语]|[輕轻][鬆松])一?[點点些](?:的[語语][氣气])?$/u.test(form)||
       /^(?:不要|不用|[別别])再?(?:太|那[麼么])?(?:正式|官方|僵硬|生硬|[機机]械|像(?:(?:是?在)?[唸念背]稿|客服|[機机]器人)(?:一[樣样](?:說話)?)?|一字一句地?[唸念]|用朗[讀读]的方式)$/u.test(form)||
       /^(?:[聽听]起[來来])?(?:太|很|好|有[點点])(?:[機机]械|僵硬|生硬|平|像(?:(?:是?在)?[唸念背]稿|客服|[機机]器人))了?$/u.test(form)||
       /^像(?:真人|人[類类]?|一般人|平常聊天|人在說話)(?:一[樣样](?:說話)?|一?[點点])$/u.test(form)||
       /^(?:我們|我们)?像平常(?:一[樣样])?聊天(?:那[樣样]說話|就好|一[樣样])?$/u.test(form))return "casual";
    const speed=/^(?:稍微)?(?:說話?[得的]?|[語语]速(?:放)?)?(?:稍微|再)?([快慢])一?[點点些]說?[嗎吗嘛吧喔]?$/u.exec(t)?.[1];
    if(speed)return speed==="慢"?"slower":"faster";
  }
  function englishClause(s) {
    const t=s.replace(/^(?:speak|talk|sound) /u,"").replace(/^(?:a bit |a little )/u,"");
    if(/^(?:(?:more )?(?:naturally|casually|natural|casual)|less (?:formal|robotic|like a robot))$/u.test(t))return "casual";
    if(/^(?:gentler|(?:more )?(?:gently|softly))$/u.test(t))return "soft";
    if(/^(?:brighter|more (?:lively|cheerful(?:ly)?))$/u.test(t))return "bright";
    if(/^(?:slower|more slowly)$/u.test(t))return "slower";
    if(t==="faster")return "faster";
  }
  // A pace and a tone can share one final verb. Accept the whole
  // imperative only. An inflected quotation or story isn't a request.
  function spokenStyle(t) {
    const ja=t.includes("話して");
    if(!ja&&!t.includes("말해"))return;
    let rest=(ja?/^(.+?)話して(?:ください)?ね?$/u:/^(.+?)말해(?:줘요?|주세요)$/u).exec(t.replace(/\s+/gu,""))?.[1];
    if(!rest)return;
    const parts=[];
    const term=ja?/^(?:もっと|もう少し|少し|ちょっと)?(ゆっくりと?|[早速]く|自然に|(?:やさ|優)しく|(?:柔|やわ)らかく|明るく)/u:
      /^(?:(?:좀|조금)?더|좀|조금)?(천천히|빨리|자연스럽게|부드럽게|밝게)/u;
    while(rest&&parts.length<2) {
      const m=term.exec(rest);
      if(!m)return;
      parts.push(/^(?:ゆっくり|천천히)/u.test(m[1])?"slower":/^(?:[早速]く|빨리)$/u.test(m[1])?"faster":
        /^(?:自然に|자연스럽게)$/u.test(m[1])?"casual":/^(?:明るく|밝게)$/u.test(m[1])?"bright":"soft");
      rest=rest.slice(m[0].length).replace(/^[、,](?=.)/u,"");
    }
    if(!rest)return parts;
  }
  // Do not fish instructions out of reported speech or a larger task.
  // Accept exactly one direction or two independent dimensions.
  function adjustment(text,mode,local=false) {
    if(!ownDelivery(mode)||typeof text!=="string"||text.length>96)return;
    const s=text.normalize("NFKC").toLowerCase().trim().replace(/[。.,!?~\s]+$/u,"");
    let zh=s.replace(/\s+/gu,"").replace(/[讲講说]/gu,"說").replace(/话/gu,"話")
      .replace(/1(?=[點点])/gu,"一").replace(/^(?:請|请|麻[煩烦])?(?:你(?:可以|的)?)?/u,"");
    // Colloquial Cantonese. Only normalize for the anchored instruction
    // grammar below, never for subtitles or language selection.
    if(/[啲唔嘢]/u.test(zh))zh=zh.replace(/可唔可以/gu,"可不可以")
      .replace(/說嘢/gu,"說話").replace(/啲[呀啊]?/gu,"一點")
      .replace(/唔好咁/gu,"不要太").replace(/似機械人/gu,"像機器人");
    // Homophones from the local recognizer never change the transcript.
    if(local) {
      zh=zh.replace(/^[這这]痛(?=都說|就像平常)/u,"這通")
        .replace(/[與与]速(?=(?:放|再|也)?[快慢]一?[點点些][嗎吗嘛吧喔]?$)/u,"語速");
      if(/^降快一?[點点][嗎吗吧]?$/u.test(zh))return {once:"faster"};
    }
    if(/^(?:恢[復复]|[換换]回)(?:原本|原[來来]|平常|正常|[預预][設设])的?說話方式$/u.test(zh)||
        /^(?:reset (?:your )?speaking style|元の話し方に戻して|원래 말투로 돌아가 줘)$/u.test(s))return {reset:"all"};
    if(/^(?:恢[復复]|[換换]回)(?:原本|原[來来]|正常|[預预][設设])的?[語语]速$/u.test(zh))return {reset:"pace"};
    if(/^(?:恢[復复]|[換换]回)(?:原本|原[來来]|正常|[預预][設设])的?[語语][氣气]$/u.test(zh))return {reset:"casual"};
    const scoped=/^(?:接下[來来]|之[後后]|由而家開始|呢次通話|[從从][現现]在[開开]始|[這这]通(?:[電电]話|通話)?),?(?:就|先)?(?:你?都)?,?(.{1,42})$/u.exec(zh)?.[1]||
      /^(?:from now on|for (?:the rest of )?(?:our|this) call),? (.{1,58})$/u.exec(s)?.[1]||
      /^(.{1,58}) for (?:the rest of )?(?:our|this) call$/u.exec(s)?.[1]||
      /^(?:これからは?|この通話では)(?:、|,)?(.{1,28})$/u.exec(zh)?.[1]||
      /^(?:지금부터|이번 통화(?:에서는|에선)),? (.{1,42})$/u.exec(s)?.[1];
    let parts;
    if(/^[a-z, ]+$/u.test(s)){
      const t=(scoped||s.replace(/^(?:this time|for this answer),? /u,"")).replace(/^(?:(?:can|could|would) you )?(?:please )?/u,"");
      if(!/^(?:speak|talk|sound) /u.test(t))return;
      parts=t.split(/,? and |, /u,3).map(englishClause);
    }else{
      const t=scoped||zh.replace(/^(?:[這这]一?(?:句|次|[輪轮])|今次|今回は|이번에는)[、,]?/u,"");
      parts=spokenStyle(t);
      if(!parts) {
        // ASR can omit a comma between two directions, or put one
        // before a conjunction. Still parse every word on both sides.
        const clauses=t.replace(/[,、]好[嗎吗]$/u,"")
          .replace(/([點点些]|僵硬|生硬|正式|官方|[機机]械|稿|客服|[機机]器人|的[語语][氣气])(?=(?:說[^嗎吗嘛吧喔,、。]|[語语][氣气速]|[聲声]音|[快慢]一?[點点]))/gu,"$1,");
        parts=clauses.split(/[,、。]?(?:而且|然[後后]|[還还]有|[並并]且)|[,、。]/u,3).map(styleClause);
        // An unpunctuated degree word can also be the only boundary
        // ("慢一點自然一點"). Require two complete clauses, one for each
        // setting. Do not infer missing words or rewrite the transcript.
        if(parts.length===1&&!parts[0]){
          const pair=/^([^,、。]+?[點点些])([^,、。]+)$/u.exec(clauses);
          if(pair)parts=[styleClause(pair[1]),styleClause(pair[2])];
        }
      }
    }
    if(parts.some(x=>!x)||parts.length>2)return;
    const pace=parts.find(x=>x==="slower"||x==="faster");
    const style=parts.find(x=>x!=="slower"&&x!=="faster");
    if(parts.length===2&&(!pace||!style))return;
    const change={};
    if(style)change.casual=true;
    if(style==="soft"||style==="bright")change.shade=style;
    if(pace)change.pace=pace;
    return {scoped:!!scoped,change};
  }
  function combine(old,change) {
    if(!change)return old;
    const next={...old,...change};
    if(change.casual&&!change.shade)delete next.shade;
    return next;
  }
  function voiceRequest(text,old,mode,local=false) {
    if(old?.once) {
      const {once,...persist}=old;
      old=Object.freeze(persist);
    }
    const cue=adjustment(text,mode,local);
    if(!cue)return old;
    if(cue.once&&old?.pace==="slower")return Object.freeze({...old,once:cue.once});
    if(cue.reset==="all")return null;
    if(cue.reset==="pace"&&old) {
      const {pace,...style}=old;
      return style.casual?Object.freeze(style):null;
    }
    if(cue.reset==="casual"&&old)return old.pace?Object.freeze({pace:old.pace}):null;
    return cue.scoped?Object.freeze(combine(old,cue.change)):old;
  }
  function direction(mode,saved,act,cues,change) {
    const preference=combine(saved,change);
    if(!preference||!ownDelivery(mode))return;
    const pace=act==="slower"||act==="faster"?act:preference.once||preference.pace;
    const casual=preference.casual===true;
    let prompt=pace!==act&&(pace==="slower"||pace==="faster")?cues[pace]:"";
    if(casual&&act!=="casual")prompt+="像平常聊天一樣，讓語氣和輕重跟著內容走。不必宣布語氣調整。";
    const shade=casual&&(!act||["answer","casual","slower","faster"].includes(act))?preference.shade:null;
    if(shade==="soft")prompt+="語氣柔和，收尾放輕，轉折留點空間。";
    if(shade==="bright")prompt+="語氣輕快，重點有精神，不要每句都揚聲。";
    return {pace,casual,shade,prompt};
  }

  // Only the two most recent completed character turns in this call.
  // Return fixed style hints, never transcript text or an example to copy.
  function cadence(rows, mode) {
    if(!Array.isArray(rows)||!ownDelivery(mode))return '';
    var last=rows.slice(-6).filter(function (r) {
      return r?.who==='char'&&typeof r.text==='string'&&!r.shots&&!r.partial;
    }).slice(-2).map(function (r) {
      return caption(r.text.slice(0,400)).replace(/〔[^〕]{1,18}〕/g,'').trim().toLowerCase();
    });
    if(last.length<2||last.some(function (s) {return !s;}))return '';
    var notes='';
    var intro=/^(?:嗯+|喔+|好[的喔啊]|我懂|[聽听]起[來来]|原[來来]|[當当]然|なるほど|そうだね|そうですね|うん|그렇구나|(?:well|okay|yeah|right|sure|of course|sounds like|i see|i understand)\b)/i;
    function opening(s) {
      if(/^(?:[嗯喔哦呃唔]+|uh+|um+|oh+|えっと|あのー|어+|음+)(?=[，、,.…！!?？\s]|$)/iu.test(s))return "hesitation";
      if(/^(?:好[的喔啊]|沒問題|没问题|(?:sure|ok(?:ay)?|of course)\b)/iu.test(s))return "agreement";
      return intro.exec(s)?.[0];
    }
    var start=opening(last[0]);
    if(start&&opening(last[1])===start)
      notes+='\n剛才兩次用了相同開場方式。這次省去開場白，直接接話。';
    if(last.every(function (s) {return /[?？؟][」』）)”’"'\s]*$/u.test(s);}))
      notes+='\n剛才連著問了兩次。這次可以說個具體想法就停下，給對方接話的空間。需要確認時才問。';
    return notes;
  }
  function callRules(o) {
    o = o || {};
    var st = tagStyle(o.voice);
    var tags = st === 'eleven' ? VOICE_TAGS : st === 'minimax' ? MINIMAX_TAGS : NO_TAGS;
    var F = window.YWVfx, mood = F && F.callMood && o.voice && o.voice.provider ? F.callMood(st) : '';
    if (mood) tags += '\n' + mood;
    else if (!st) tags = '語氣只靠說法和標點，不加語氣、音效或動作標記。';
    if (o.zh) tags += '\n' + ZH_SUBS;
    return [tags, HANGUP, o.sing === false ? '' : SING, o.night ? NIGHT : ''].filter(Boolean).join('\n\n');
  }
  var MAYBE_UNFINISHED = '\n[短暫停頓] 明顯沒說完（斷句、列舉或鋪陳中）時只能回 [[wait]]，等後半句。意思完整、在等答覆或不確定時正常回答。';
  function idleNote(minute, night, style) {
    var stage = minute <= 1 ? '一個剛好閃過的念頭或小感覺，說出口，像半自言自語'
      : minute <= 2 ? '隨口問問對方在做什麼，不要像在查勤'
      : minute <= 3 ? '有一點想對方，或半開玩笑地抱怨對方突然安靜'
      : minute <= 4 ? '自己找樂子：逗逗對方，或接著剛才聊過的話題再說一點'
      : '更輕、更慢：對方可能睡著了或在忙，告訴對方你就在這裡，不用回答也沒關係';
    return '\n[這不是對方說的話。] 對方已經安靜了大約 ' + minute + ' 分鐘，電話還通著。你自己說一兩句很短的話：' + stage + '。' +
      '不要重複前面說過的句子，不要問「你還在嗎」，不要編造對方沒說過的事，也不要寫 [[wait]]。' +
      (style === 'eleven' ? '也可以只用一個小聲音（例如 [hums]、[yawns]）加一兩個字。' : style === 'minimax' ? '也可以只用一個小聲音（例如 (humming)、(breath)）加一兩個字。' : '') +
      (night ? '現在是深夜：非常輕、非常短。' : '');
  }
  function byeNote(minute, reason) {
    return '\n[這不是對方說的話。] 對方已經安靜了大約 ' + minute + ' 分鐘' + (reason === 'asleep' ? '，現在是深夜，可能睡著了' : '，可能在忙') + '。' +
      '用你自己的口吻說一兩句很短的道別：說你先掛了、想聊隨時再打給你' + (reason === 'asleep' ? '，輕輕說晚安' : '') + '。不要問問題，不要寫任何雙中括號標記。';
  }

  window.YWTurn = {
    joinSaid: joinSaid, isWait: isWait, mayBeWait: mayBeWait,
    QUICK_PAUSE_MS: QUICK_PAUSE_MS, PATIENT_PAUSE_MS: PATIENT_PAUSE_MS, PATIENT_GIVE_UP_MS: PATIENT_GIVE_UP_MS,
    segmentPause: segmentPause, hasSpeech: hasSpeech,
    tagStyle: tagStyle, display: display, caption: caption, forTts: forTts, filter: filter, strip: strip,
    GRACE_MS: GRACE_MS, idlePlan: idlePlan, idleSound: idleSound, askedToWait: askedToWait, isNight: isNight, byeLine: byeLine, idleLine: idleLine,
    fillerLines: fillerLines,
    ownDelivery, adjustment, voiceRequest, direction, topicLead, trailingTopic, topicType, predicate,
    cadence: cadence, callRules: callRules, MAYBE_UNFINISHED: MAYBE_UNFINISHED, idleNote: idleNote, byeNote: byeNote, singNote: singNote, singLine: singLine,
    steps: { day: DAY_STEPS, night: NIGHT_STEPS, calmDay: CALM_DAY, calmNight: CALM_NIGHT }
  };
})();
