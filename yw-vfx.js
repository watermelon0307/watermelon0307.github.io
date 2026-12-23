/* 餘溫 · 語音的聲音效果與唱的段落（window.YWVfx）——聊天室的語音訊息會笑、會嘆氣、會哼，也可以唱一小段

   角色在回覆裡用餘溫自己的標記寫（不是直接寫英文標籤）：
     聲音效果：〔輕笑〕、〔嘆氣〕、〔哼〕……放在聲音發生的位置（詞彙見 WORDS，十七種）
     唱的段落：〔唱〕歌詞／歌詞〔/唱〕——寫在同一則訊息裡，句子之間用「／」分開
   轉語音時（頁面裡的後端 /api/tts，經 ywTtsText）：
     - 聲音聽得懂 ElevenLabs v3 標籤（eleven_v3、之後的 v4）：換成 [chuckles]、[sighs]、[hums]……
     - MiniMax speech-2.8：換成它認得的圓括號標記（認不得的那幾種直接拿掉）
     - 硅基流動（CosyVoice2）：只有笑聲和呼吸聲，其他的拿掉
     - 其他聲音（multilingual_v2、flash、Fish、OpenAI、阿里雲百煉、瀏覽器朗讀）：標記拿掉，不會被唸出來
   唱的段落：聊天室把它交給 /api/sing/voice（eleven_v3＋[sings]，TA 自己的聲音清唱，實驗功能、沒有伴奏）；
     做不到（不是 ElevenLabs 的聲音、沒有金鑰、帳號不能用 v3）就用念的，畫面上照實說明。
   畫面上看的字（文字泡泡、轉文字、收藏）：聲音效果拿掉，唱的段落前後加 ♪。

   情緒語氣（MOODS，18 種）：〔溫柔〕、〔委屈〕……寫在句首，管那一句之後的語氣（只認〔〕，玩家自己打的 [開心] 不動）。
     各家聲音聽得懂的方式不一樣，照實對應（moodKind／moodVoice，畫面說明用 moodNote）：
       eleven v3 之後 → 句首的英文語氣標籤；OpenAI gpt-4o-mini-tts → 說話方式的指示；Fish S1 → 句首的情緒標籤，沒有的用最接近的；
       硅基流動、阿里雲百煉聽得懂說明的聲音（YWVoiceAPI.acts） → 一句中文的說話方式；
       其他（ElevenLabs 舊模型、tts-1、裝置內建朗讀）不會演情緒 → 只調語速、音高或穩定度，帶一點感覺。
   YWVfx.mood(t)                   句首的情緒（標準名稱，沒有就空字串）

   YWVfx.has(t)／hasSing(t)        有沒有聲音效果或唱的段落
   YWVfx.parse(t)                  { plain, fx:[{ k, t, x }], segs:[{ sing, text }] }；x＝在整段字裡的位置（0～1），畫在語音條上方
   YWVfx.display(t)                給人看的字
   YWVfx.toTts(t, style)           送去合成的字（style：'eleven'｜'minimax'｜'cosy'｜''）；唱的段落照念
   YWVfx.fxStyle(voice, tagStyle)  這個聲音做得出哪一種聲音效果（tagStyle＝YWTurn.tagStyle 的結果；硅基流動是 'cosy'）
   YWVfx.singText(seg)             清唱要送的字：每一句前面加 [sings]
   YWVfx.join(buf)                 整段裡寫完的唱的段落，換行都換成「／」
   YWVfx.nl(buf)                   分則用：唱的段落裡的換行換成「／」，回傳 { s, i }（i＝第一個可以切開的換行，-1＝還不能切）
   YWVfx.rule({ fx, sing })        接在角色設定後面的說明（fx：'eleven'｜'minimax'｜'cosy'｜''；sing：能不能用 TA 的聲音唱）
   YWVfx.secs(t)                   語音條要顯示的秒數（估的；唱的比念的慢） */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.YWVfx) root.YWVfx = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  // [標記, ElevenLabs v3 標籤, MiniMax 標記（沒有就是空的）, 給 AI 看的說明]
  var WORDS = [
    ['笑', '[laughs]', '(laughs)', '笑出聲'],
    ['輕笑', '[chuckles]', '(chuckle)', '輕輕笑一下'],
    ['偷笑', '[giggles]', '(chuckle)', '忍不住偷笑'],
    ['大笑', '[laughs harder]', '(laughs)', '笑得停不下來'],
    ['苦笑', '[wry laugh]', '', '無奈地笑'],
    ['嘆氣', '[sighs]', '(sighs)', '嘆一口氣'],
    ['呼氣', '[exhales]', '(exhale)', '長長吐一口氣、放鬆'],
    ['吸氣', '[inhales]', '(inhale)', '吸一口氣，準備說下去'],
    ['哼', '[hums]', '(humming)', '輕輕哼著旋律'],
    ['冷哼', '[snorts]', '(snorts)', '不屑地哼一聲'],
    ['低聲', '[whispers]', '', '壓低聲音、像在耳邊說'],
    ['打哈欠', '[yawns]', '(breath)', '打一個哈欠'],
    ['吸鼻子', '[sniffs]', '(sniffs)', '吸吸鼻子'],
    ['哽咽', '[voice breaking]', '', '說到一半哽住'],
    ['清喉嚨', '[clears throat]', '(clear-throat)', '清一下喉嚨'],
    ['驚呼', '[gasps]', '(gasps)', '倒吸一口氣、嚇一跳'],
    ['咳', '[coughs]', '(coughs)', '咳一下']
  ];
  // 硅基流動的 CosyVoice2 只會這兩種聲音；說明裡只列一個代表，寫了其他相近的也換得過去
  var COSY = { '笑': '[laughter]', '輕笑': '[laughter]', '偷笑': '[laughter]', '大笑': '[laughter]', '嘆氣': '[breath]', '呼氣': '[breath]', '吸氣': '[breath]', '打哈欠': '[breath]' }, COSY_LIST = ['笑', '吸氣'];
  /** 這個聲音做得出哪一種聲音效果 */
  function fxStyle(v, tagStyle) { return v && v.provider === 'siliconflow' ? 'cosy' : tagStyle || ''; }
  var ALIAS = { '小聲': '低聲', '哼歌': '哼', '嘆': '嘆氣', '叹气': '嘆氣', '轻笑': '輕笑', '哈欠': '打哈欠', '清嗓子': '清喉嚨', '咳嗽': '咳', '惊呼': '驚呼', '哽咽著': '哽咽', '呼一口氣': '呼氣', '吸一口氣': '吸氣' };
  var BY = {};
  WORDS.forEach(function (w) { BY[w[0]] = w; });
  // ---------- 情緒語氣 ----------
  // [名稱, 說明, ElevenLabs v3 標籤, Fish S1 標籤, Fish 是不是剛好有這一種, 給 OpenAI 的說話方式, 語速倍率, 音高倍率, 起伏（-1 平～1 大）]
  // 給硅基流動、阿里雲百煉的中文說話方式在下面的 HOW（那兩家的模型讀簡體最準）
  var MOODS = [
    ['開心', '聲音帶笑', '[happy]', '(joyful)', 1, 'Speak happily, with an audible smile.', 1.04, 1.05, .4],
    ['興奮', '壓不住地高興', '[excited]', '(excited)', 1, 'Speak with bright, bubbling excitement.', 1.1, 1.08, .8],
    ['溫柔', '輕、暖、慢一點', '[gently]', '(soft tone)', 1, 'Speak softly and warmly, unhurried.', .94, .99, -.1],
    ['撒嬌', '軟軟的、尾音拖長', '[playfully pleading]', '(soft tone)', 0, 'Speak in a sweet, coaxing way, letting the endings linger.', .97, 1.06, .4],
    ['害羞', '小聲、吞吞吐吐', '[shyly]', '(embarrassed)', 1, 'Speak shyly, a little quiet and hesitant.', .94, 1.03, .1],
    ['調皮', '逗你玩', '[teasing]', '(joyful)', 0, 'Speak in a teasing, mischievous tone.', 1.04, 1.04, .5],
    ['得意', '有點驕傲', '[proudly]', '(proud)', 1, 'Speak with playful pride.', 1.0, 1.02, .4],
    ['感動', '喉嚨有點緊', '[touched, voice softening]', '(moved)', 1, 'Speak as if deeply touched, voice slightly tight.', .93, .99, .3],
    ['心疼', '捨不得對方難受', '[concerned]', '(empathetic)', 1, 'Speak with tender concern, as if comforting someone who is hurting.', .92, .98, .1],
    ['難過', '低、慢', '[sad]', '(sad)', 1, 'Speak sadly, low and slow.', .88, .94, -.2],
    ['委屈', '快哭又忍著', '[hurt, holding back tears]', '(upset)', 0, 'Speak as if wronged and holding back tears.', .92, 1.02, .3],
    ['生氣', '硬、短', '[angry]', '(angry)', 1, 'Speak with restrained anger, clipped and firm.', 1.05, .96, .6],
    ['吃醋', '酸酸的、嘴硬', '[jealous, sulking]', '(frustrated)', 0, 'Speak in a sulky, jealous tone while pretending not to care.', .98, .99, .3],
    ['緊張', '急、有點抖', '[nervous]', '(nervous)', 1, 'Speak nervously, slightly rushed and unsteady.', 1.07, 1.04, .4],
    ['驚訝', '沒想到', '[surprised]', '(surprised)', 1, 'Speak with genuine surprise.', 1.04, 1.08, .7],
    ['想睡', '黏黏的、快睡著', '[half asleep]', '(relaxed)', 0, 'Speak drowsily, barely awake, slow and slurred.', .84, .95, -.4],
    ['冷淡', '沒什麼起伏', '[flatly]', '', 0, 'Speak flatly and distantly, with little inflection.', .98, .97, -.8],
    ['認真', '穩、清楚', '[serious]', '(serious)', 1, 'Speak seriously and steadily, every word clear.', .95, .97, -.2]
  ];
  var HOW = {
    '開心': '用开心的语气说，声音带着笑', '興奮': '用兴奋的语气说，压不住地高兴', '溫柔': '用温柔的语气轻轻地说，慢一点', '撒嬌': '用撒娇的语气说，声音软软的，尾音拖长一点', '害羞': '用害羞的语气小声地说，有点吞吞吐吐',
    '調皮': '用调皮的语气说，像在逗人玩', '得意': '用得意的语气说，有点骄傲', '感動': '用感动的语气说，喉咙有点紧', '心疼': '用心疼的语气轻声地说，像在安慰人', '難過': '用难过的语气说，低一点、慢一点',
    '委屈': '用委屈的语气说，像快哭了又忍着', '生氣': '用生气的语气说，短促、有力', '吃醋': '用吃醋又嘴硬的语气说，酸酸的', '緊張': '用紧张的语气说，有点急、有点抖', '驚訝': '用惊讶的语气说，没想到会这样',
    '想睡': '用困倦的语气说，懒懒的，像快睡着了', '冷淡': '用冷淡的语气说，没什么起伏', '認真': '用严肃认真的语气说，咬字清楚'
  };
  // CosyVoice2 訓練時就有的情緒（其他的是照說明發揮）
  var COSY_SURE = ['開心', '難過', '驚訝', '生氣', '冷淡', '認真'];
  var MOOD_ALIAS = { '开心': '開心', '高興': '開心', '高兴': '開心', '兴奋': '興奮', '期待': '興奮', '温柔': '溫柔', '撒娇': '撒嬌', '害臊': '害羞', '俏皮': '調皮', '调皮': '調皮', '逗你': '調皮', '驕傲': '得意', '骄傲': '得意',
    '感动': '感動', '心疼你': '心疼', '擔心': '心疼', '担心': '心疼', '安慰': '心疼', '难过': '難過', '傷心': '難過', '伤心': '難過', '生气': '生氣', '憤怒': '生氣', '嫉妒': '吃醋', '紧张': '緊張', '不安': '緊張', '惊讶': '驚訝', '驚喜': '驚訝', '困': '想睡', '睏': '想睡', '愛睏': '想睡', '疲倦': '想睡', '冷漠': '冷淡', '认真': '認真', '嚴肅': '認真' };
  var MBY = {};
  MOODS.forEach(function (m) { MBY[m[0]] = m; });
  var MOOD = new RegExp('〔\\s*(' + MOODS.map(function (m) { return m[0]; }).concat(Object.keys(MOOD_ALIAS)).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\s*〕', 'g');
  function moodName(k) { k = String(k || '').trim(); k = MOOD_ALIAS[k] || k; return MBY[k] ? k : ''; }
  /** 這段話的情緒：第一個情緒標記（前面只能有空白或聲音效果；寫在後面的管後半段，不拿來當整段的情緒） */
  function mood(t) {
    var s = String(t || ''), re = new RegExp(MOOD.source), m = re.exec(s);
    return m && !s.slice(0, m.index).replace(FX, '').trim() ? moodName(m[1]) : '';
  }
  function noMood(t) { return String(t || '').replace(MOOD, ''); }
  /** 這個聲音用什麼方式演情緒：'eleven'｜'openai'｜'fish'｜'cosy'（硅基流動）｜'qwen'（阿里雲百煉）（真的會演）；'shape'（只能調語速音高）。oaModel＝OpenAI 語音模型 */
  function moodKind(v, tagStyle, oaModel) {
    var p = String((v || {}).provider || 'browser');
    if (tagStyle === 'eleven') return 'eleven';
    if (p === 'fish') return 'fish';
    if (p === 'siliconflow') return 'cosy';
    if (p === 'bailian') return root && root.YWVoiceAPI && root.YWVoiceAPI.acts && root.YWVoiceAPI.acts(v) ? 'qwen' : 'shape';
    if (p === 'openai' && /gpt-4o|mini-tts/i.test(oaModel == null ? 'gpt-4o-mini-tts' : String(oaModel))) return 'openai';
    return 'shape';
  }
  var lim = function (n, a, b) { return Math.max(a, Math.min(b, Math.round(n * 100) / 100)); };
  /** 送去合成前：{ voice（調過的聲音設定）, pre（要接在字前面的標籤） }。原本的設定不改，回傳新的一份 */
  function moodVoice(name, v, kind) {
    var m = MBY[moodName(name)], o = Object.assign({}, v || {});
    if (!m) return { voice: o, pre: '' };
    if (kind === 'eleven') return { voice: o, pre: '' };                   // 標籤由 toTts 放在原來的位置
    if (kind === 'fish') { if (!m[3]) o.rate = lim((+o.rate || 1) * m[6], .5, 2); return { voice: o, pre: m[3] ? m[3] + ' ' : '' }; }
    if (kind === 'openai') { o.instruct = m[5] + (o.instruct ? ' ' + o.instruct : ''); return { voice: o, pre: '' }; }
    if (kind === 'cosy' || kind === 'qwen') { o.instruct = HOW[m[0]] + (o.instruct ? '，' + o.instruct : ''); return { voice: o, pre: '' }; }
    o.rate = lim((+o.rate || 1) * m[6], .5, 2); o.pitch = lim((+o.pitch || 1) * m[7], .5, 2);
    if (o.provider === 'elevenlabs') {
      o.stability = lim((typeof o.stability === 'number' ? o.stability : .45) - m[8] * .18, .2, .9);
      o.style = lim((typeof o.style === 'number' ? o.style : .2) + m[8] * .25, 0, .75);
    }
    return { voice: o, pre: '' };
  }
  /** 給人看的說明：這個聲音怎麼演情緒。{ kind, full（直接會的）, near:[[情緒, 用什麼代替]], text } */
  function moodNote(v, tagStyle, oaModel) {
    var k = moodKind(v, tagStyle, oaModel), all = MOODS.map(function (m) { return m[0]; });
    if (k === 'eleven') return { kind: k, full: all, near: [], text: '這個聲音聽得懂全部 18 種情緒。' };
    if (k === 'openai') return { kind: k, full: all, near: [], text: '18 種情緒會寫成說話方式的指示交給 OpenAI，演出來的程度看它當下的發揮。' };
    if (k === 'cosy') return { kind: k, full: all, near: [], text: '18 種情緒會寫成一句說話方式交給硅基流動；' + COSY_SURE.join('、') + '最準，其他的看它當下的發揮。' };
    if (k === 'qwen') return { kind: k, full: all, near: [], text: '18 種情緒會寫成說話方式交給阿里雲百煉，演出來的程度看它當下的發揮。' };
    if (k === 'fish') {
      var W = { '(soft tone)': '輕柔', '(joyful)': '快樂', '(upset)': '低落', '(frustrated)': '懊惱', '(relaxed)': '放鬆' }, near = [], full = [];
      MOODS.forEach(function (m) { if (m[4]) full.push(m[0]); else near.push([m[0], m[3] ? W[m[3]] || '' : '放慢語速']); });
      return { kind: k, full: full, near: near, text: 'Fish 直接有 ' + full.length + ' 種，其他用最接近的：' + near.map(function (n) { return n[0] + '→' + n[1]; }).join('、') + '。' };
    }
    var p = String((v || {}).provider || 'browser');
    return { kind: k, full: [], near: all.map(function (n) { return [n, '']; }), text: p === 'elevenlabs' ? '這個模型不會演情緒，只能調語速和起伏帶一點感覺。改成「有表情」就聽得懂 18 種。' : p === 'openai' ? '這個 OpenAI 模型不會演情緒，只能調語速。' : p === 'browser' ? '裝置內建的朗讀不會演情緒，只能調語速和音高帶一點感覺。' : p === 'bailian' ? '百煉的這個聲音不會演情緒，只能調語速帶一點感覺。想要會演的，換成名字下面寫著「會演情緒」的聲音。' : '這個聲音不會演情緒，只能調語速帶一點感覺。' };
  }

  function canon(k) { k = String(k || '').trim(); k = ALIAS[k] || k; return BY[k] ? k : ''; }
  var NAMES = WORDS.map(function (w) { return w[0]; }).concat(Object.keys(ALIAS)).sort(function (a, b) { return b.length - a.length; });
  // 〔輕笑〕；也認得模型偶爾寫成 [輕笑]、［輕笑］
  var FX = new RegExp('[〔\\[［]\\s*(' + NAMES.join('|') + ')\\s*[〕\\]］]', 'g');
  var OPEN = /[〔\[［]\s*(?:唱|唱歌|♪)\s*[〕\]］]/;
  var CLOSE = /[〔\[［]\s*(?:\/|／)\s*(?:唱|唱歌|♪)\s*[〕\]］]|[〔\[［]\s*唱完\s*[〕\]］]/;
  var ANY_SING = new RegExp(OPEN.source + '|' + CLOSE.source, 'g');

  function has(t) { FX.lastIndex = MOOD.lastIndex = 0; var s = String(t || ''); var r = FX.test(s) || MOOD.test(s) || OPEN.test(s) || CLOSE.test(s); FX.lastIndex = MOOD.lastIndex = 0; return r; }
  function hasSing(t) { var s = String(t || ''); return OPEN.test(s) || CLOSE.test(s); }

  /** 切成念的／唱的幾段。只有〔/唱〕沒有〔唱〕：前面那段算唱的（模型把一首歌拆成兩行時，第二行常常只剩結尾） */
  function split(t) {
    var s = String(t || ''), out = [], sing = false, m, re = new RegExp(ANY_SING.source, 'g'), last = 0;
    var firstClose = s.search(CLOSE), firstOpen = s.search(OPEN);
    if (firstClose >= 0 && (firstOpen < 0 || firstClose < firstOpen)) sing = true;
    while ((m = re.exec(s))) {
      var piece = s.slice(last, m.index);
      if (piece.trim()) out.push({ sing: sing, text: piece });
      sing = OPEN.test(m[0]);
      last = m.index + m[0].length;
    }
    var tail = s.slice(last);
    if (tail.trim()) out.push({ sing: sing, text: tail });
    return out;
  }
  function tidy(s) { return String(s || '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([，。！？、…；：～」』）])/g, '$1').replace(/^[ \t]+|[ \t]+$/gm, ''); }
  function noFx(s) { return noMood(s).replace(FX, ''); }

  function display(t) {
    var s = String(t || '');
    if (!has(s)) return s;
    var segs = split(s);
    return tidy(segs.map(function (g) {
      var x = noFx(g.text).trim();
      return g.sing ? '♪ ' + x.replace(/\s*[／/]\s*/g, '／') + ' ♪' : x;
    }).join(' ')).trim();
  }

  function parse(t) {
    var md = mood(t), s = noMood(t), segs = split(s), plain = '', fx = [];
    segs.forEach(function (g, gi) {
      var txt = g.text, re = new RegExp(FX.source, 'g'), m, last = 0, part = '';
      if (g.sing) part += '♪ ';
      while ((m = re.exec(txt))) {
        part += txt.slice(last, m.index);
        var k = canon(m[1]);
        if (k) fx.push({ k: k, t: k, at: plain.length + tidy(part).replace(/^\s+/, '').length });
        last = m.index + m[0].length;
      }
      part += txt.slice(last);
      if (g.sing) part = part.trim().replace(/\s*[／/]\s*/g, '／') + ' ♪';
      part = tidy(part).trim();
      plain += (gi && plain ? ' ' : '') + part;
      g.clean = part;
    });
    var n = Math.max(1, Array.from(plain).length);
    fx.forEach(function (f) { f.x = Math.max(0, Math.min(1, Array.from(plain.slice(0, f.at)).length / n)); delete f.at; });
    return { plain: plain, mood: md, fx: fx.slice(0, 6), segs: segs.map(function (g) { return { sing: g.sing, text: g.text }; }) };
  }

  /** 送去合成的字：聲音效果換成這個聲音聽得懂的標籤，唱的段落照念（〔唱〕標記拿掉、／換成逗號） */
  function toTts(t, style) {
    var s = String(t || '').replace(MOOD, function (_, k) { return style === 'eleven' ? ' ' + MBY[moodName(k)][2] + ' ' : ' '; });
    s = s.replace(FX, function (_, k) {
      var w = BY[canon(k)];
      if (!w) return ' ';
      return style === 'eleven' ? ' ' + w[1] + ' ' : style === 'minimax' && w[2] ? ' ' + w[2] + ' ' : style === 'cosy' && COSY[w[0]] ? ' ' + COSY[w[0]] + ' ' : ' ';
    });
    s = s.replace(ANY_SING, ' ');
    if (hasSing(t)) s = s.replace(/\s*[／]\s*/g, '，');
    return tidy(s).replace(/\s+/g, ' ').trim();
  }
  function singText(text) {
    var lines = noFx(String(text || '')).replace(ANY_SING, ' ').split(/\s*[／/\n]\s*/).map(function (x) { return x.replace(/[♪]/g, '').trim(); }).filter(Boolean).slice(0, 8);
    return lines.map(function (l) { return '[sings] ' + l; }).join('\n');
  }

  // 模型有時把〔開心〕、〔輕笑〕自己放一行：接到下一行前面，不然會變成一則空的訊息
  var ALONE = new RegExp('(^|\\n)((?:[ \\t]*(?:' + FX.source + '|' + MOOD.source + '))+)[ \\t]*\\n+', 'g');
  function glue(s) { return String(s || '').replace(ALONE, '$1$2'); }
  /** 串流分則：唱的段落還沒寫完（有〔唱〕還沒有〔/唱〕）就先不切；寫完了，段落裡的換行換成「／」 */
  function nl(buf) {
    var s = glue(buf);
    for (var guard = 0; guard < 20; guard++) {
      var i = s.indexOf('\n');
      if (i < 0) return { s: s, i: -1 };
      var head = s.slice(0, i), o = lastOpen(head);
      if (o < 0) return { s: s, i: i };
      var rest = s.slice(o), c = rest.search(CLOSE);
      if (c < 0) return s.length - o > 600 ? { s: s, i: i } : { s: s, i: -1 };   // 等〔/唱〕；寫太長還沒收尾就照常切
      var end = o + c, inner = s.slice(o, end).replace(/\s*\n+\s*/g, '／');
      s = s.slice(0, o) + inner + s.slice(end);
    }
    return { s: s, i: s.indexOf('\n') };
  }
  /** 整段一次處理：每個寫完的唱的段落裡的換行都換成「／」 */
  function join(buf) {
    var s = glue(buf), out = '', guard = 0;
    while (guard++ < 40) {
      var o = s.search(OPEN);
      if (o < 0) return out + s;
      var rest = s.slice(o), c = rest.search(CLOSE);
      if (c < 0) return out + s;
      out += s.slice(0, o) + rest.slice(0, c).replace(/\s*\n+\s*/g, '／');
      s = rest.slice(c);
      var m = s.match(CLOSE); out += m[0]; s = s.slice(m[0].length);
    }
    return out + s;
  }
  function lastOpen(head) {
    var re = new RegExp(ANY_SING.source, 'g'), m, at = -1;
    while ((m = re.exec(head))) at = OPEN.test(m[0]) ? m.index : -1;
    return at;
  }

  function secs(t) {
    var p = parse(t), total = 0;
    p.segs.forEach(function (g) { var n = Array.from(display(g.text)).length; total += g.sing ? n / 2.4 : n / 4.2; });
    total += p.fx.length * 0.7;
    return Math.max(2, Math.min(60, Math.round(total)));
  }

  function rule(o) {
    o = o || {};
    var st = o.fx === 'eleven' || o.fx === 'minimax' || o.fx === 'cosy' ? o.fx : '';
    if (!st && !o.sing && !o.mood) return '';
    var L = ['## 語音的聲音（你的訊息有時會變成語音訊息，用你的聲音播出來）'];
    if (st) {
      var list = WORDS.filter(function (w) { return st === 'eleven' || (st === 'cosy' ? COSY_LIST.indexOf(w[0]) >= 0 : w[2]); });
      L.push('可以在句子裡放聲音效果標記，寫在聲音發生的位置，用這種括號：〔輕笑〕。能用的只有這幾個：' +
        list.map(function (w) { return '〔' + w[0] + '〕' + w[3]; }).join('；') + '。');
      L.push('- 一次回覆最多 2 個，真的需要才用；先靠說法和標點把語氣帶出來。寫了〔笑〕就不要再打「哈哈」。');
      L.push('- 不要用別的括號寫動作或表情（不要寫 *笑*、（嘆氣）），也不要自己發明清單以外的標記。');
    }
    if (o.mood) {
      L.push('整則聽起來的情緒可以寫在最前面，用這種括號，從這 18 種挑一個：' + MOODS.map(function (m) { return '〔' + m[0] + '〕'; }).join('') + '。' +
        '情緒明顯的時候才寫，一則最多一個，情緒沒變就不用再寫；先靠說法和標點帶出來。');
      if (!st) L.push('- 除了上面這些，不要寫別的括號標記，也不要用文字描述動作或表情。');
    }
    if (o.sing) {
      L.push('想唱給對方聽的時候（對方請你唱、哄睡、心情很好隨口哼兩句），把要唱的歌詞寫成〔唱〕歌詞／下一句〔/唱〕：' +
        '整段寫在同一行，句子之間用「／」分開，最多四句、每句不超過十五個字。唱的是你當下自己隨口編的，不要唱現成歌曲的歌詞。' +
        '這段會用你的聲音清唱出來（沒有伴奏），唱前唱後可以照常說話。不要用「啦啦啦」「♪」假裝在唱。');
    }
    L.push('這些標記不會被唸出來，畫面上也不會顯示括號。');
    return L.join('\n');
  }

  /** 通話用的說明：句首標情緒（ElevenLabs v3 直接用英文標籤，其他用〔〕） */
  function callMood(style) {
    if (style === 'eleven') return '整句的情緒，從這幾個挑最貼近的：' + MOODS.map(function (m) { return m[2]; }).join('、') + '。';
    return '## 情緒語氣\n這一句的情緒可以寫在句首，用這種括號，從這 18 種挑一個：' + MOODS.map(function (m) { return '〔' + m[0] + '〕'; }).join('') + '。' +
      '一次回覆最多換兩次，情緒沒變就不用再寫，很多時候不用寫。這個標記不會被唸出來。';
  }

  return { MOODS: MOODS, HOW: HOW, fxStyle: fxStyle, mood: mood, noMood: noMood, moodName: moodName, moodKind: moodKind, moodVoice: moodVoice, moodNote: moodNote, callMood: callMood, WORDS: WORDS, canon: canon, has: has, hasSing: hasSing, parse: parse, display: display, toTts: toTts, singText: singText, nl: nl, join: join, secs: secs, rule: rule };
});
