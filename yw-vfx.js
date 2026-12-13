/* 餘溫 · 語音的聲音效果與唱的段落（window.YWVfx）——聊天室的語音訊息會笑、會嘆氣、會哼，也可以唱一小段

   角色在回覆裡用餘溫自己的標記寫（不是直接寫英文標籤）：
     聲音效果：〔輕笑〕、〔嘆氣〕、〔哼〕……放在聲音發生的位置（詞彙見 WORDS，十七種）
     唱的段落：〔唱〕歌詞／歌詞〔/唱〕——寫在同一則訊息裡，句子之間用「／」分開
   轉語音時（頁面裡的後端 /api/tts，經 ywTtsText）：
     - 聲音聽得懂 ElevenLabs v3 標籤（eleven_v3、之後的 v4）：換成 [chuckles]、[sighs]、[hums]……
     - MiniMax speech-2.8：換成它認得的圓括號標記（認不得的那幾種直接拿掉）
     - 其他聲音（multilingual_v2、flash、Fish、OpenAI、瀏覽器朗讀）：標記拿掉，不會被唸出來
   唱的段落：聊天室把它交給 /api/sing/voice（eleven_v3＋[sings]，TA 自己的聲音清唱，實驗功能、沒有伴奏）；
     做不到（不是 ElevenLabs 的聲音、沒有金鑰、帳號不能用 v3）就用念的，畫面上照實說明。
   畫面上看的字（文字泡泡、轉文字、收藏）：聲音效果拿掉，唱的段落前後加 ♪。

   YWVfx.has(t)／hasSing(t)        有沒有聲音效果或唱的段落
   YWVfx.parse(t)                  { plain, fx:[{ k, t, x }], segs:[{ sing, text }] }；x＝在整段字裡的位置（0～1），畫在語音條上方
   YWVfx.display(t)                給人看的字
   YWVfx.toTts(t, style)           送去合成的字（style：'eleven'｜'minimax'｜''）；唱的段落照念
   YWVfx.singText(seg)             清唱要送的字：每一句前面加 [sings]
   YWVfx.join(buf)                 整段裡寫完的唱的段落，換行都換成「／」
   YWVfx.nl(buf)                   分則用：唱的段落裡的換行換成「／」，回傳 { s, i }（i＝第一個可以切開的換行，-1＝還不能切）
   YWVfx.rule({ fx, sing })        接在角色設定後面的說明（fx：'eleven'｜'minimax'｜''；sing：能不能用 TA 的聲音唱）
   YWVfx.secs(t)                   語音條要顯示的秒數（估的；唱的比念的慢） */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && !root.YWVfx) root.YWVfx = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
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
  var ALIAS = { '小聲': '低聲', '哼歌': '哼', '嘆': '嘆氣', '叹气': '嘆氣', '轻笑': '輕笑', '哈欠': '打哈欠', '清嗓子': '清喉嚨', '咳嗽': '咳', '惊呼': '驚呼', '哽咽著': '哽咽', '呼一口氣': '呼氣', '吸一口氣': '吸氣' };
  var BY = {};
  WORDS.forEach(function (w) { BY[w[0]] = w; });
  function canon(k) { k = String(k || '').trim(); k = ALIAS[k] || k; return BY[k] ? k : ''; }
  var NAMES = WORDS.map(function (w) { return w[0]; }).concat(Object.keys(ALIAS)).sort(function (a, b) { return b.length - a.length; });
  // 〔輕笑〕；也認得模型偶爾寫成 [輕笑]、［輕笑］
  var FX = new RegExp('[〔\\[［]\\s*(' + NAMES.join('|') + ')\\s*[〕\\]］]', 'g');
  var OPEN = /[〔\[［]\s*(?:唱|唱歌|♪)\s*[〕\]］]/;
  var CLOSE = /[〔\[［]\s*(?:\/|／)\s*(?:唱|唱歌|♪)\s*[〕\]］]|[〔\[［]\s*唱完\s*[〕\]］]/;
  var ANY_SING = new RegExp(OPEN.source + '|' + CLOSE.source, 'g');

  function has(t) { FX.lastIndex = 0; var s = String(t || ''); var r = FX.test(s) || OPEN.test(s) || CLOSE.test(s); FX.lastIndex = 0; return r; }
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
  function noFx(s) { return String(s || '').replace(FX, ''); }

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
    var s = String(t || ''), segs = split(s), plain = '', fx = [];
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
    return { plain: plain, fx: fx.slice(0, 6), segs: segs.map(function (g) { return { sing: g.sing, text: g.text }; }) };
  }

  /** 送去合成的字：聲音效果換成這個聲音聽得懂的標籤，唱的段落照念（〔唱〕標記拿掉、／換成逗號） */
  function toTts(t, style) {
    var s = String(t || '');
    s = s.replace(FX, function (_, k) {
      var w = BY[canon(k)];
      if (!w) return ' ';
      return style === 'eleven' ? ' ' + w[1] + ' ' : style === 'minimax' && w[2] ? ' ' + w[2] + ' ' : ' ';
    });
    s = s.replace(ANY_SING, ' ');
    if (hasSing(t)) s = s.replace(/\s*[／]\s*/g, '，');
    return tidy(s).replace(/\s+/g, ' ').trim();
  }
  function singText(text) {
    var lines = noFx(String(text || '')).replace(ANY_SING, ' ').split(/\s*[／/\n]\s*/).map(function (x) { return x.replace(/[♪]/g, '').trim(); }).filter(Boolean).slice(0, 8);
    return lines.map(function (l) { return '[sings] ' + l; }).join('\n');
  }

  /** 串流分則：唱的段落還沒寫完（有〔唱〕還沒有〔/唱〕）就先不切；寫完了，段落裡的換行換成「／」 */
  function nl(buf) {
    var s = String(buf || '');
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
    var s = String(buf || ''), out = '', guard = 0;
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
    var st = o.fx === 'eleven' || o.fx === 'minimax' ? o.fx : '';
    if (!st && !o.sing) return '';
    var L = ['## 語音的聲音（你的訊息有時會變成語音訊息，用你的聲音播出來）'];
    if (st) {
      var list = WORDS.filter(function (w) { return st === 'eleven' || w[2]; });
      L.push('可以在句子裡放聲音效果標記，寫在聲音發生的位置，用這種括號：〔輕笑〕。能用的只有這幾個：' +
        list.map(function (w) { return '〔' + w[0] + '〕' + w[3]; }).join('；') + '。');
      L.push('- 一次回覆最多 2 個，真的需要才用；先靠說法和標點把語氣帶出來。寫了〔笑〕就不要再打「哈哈」。');
      L.push('- 不要用別的括號寫動作或表情（不要寫 *笑*、（嘆氣）），也不要自己發明清單以外的標記。');
    }
    if (o.sing) {
      L.push('想唱給對方聽的時候（對方請你唱、哄睡、心情很好隨口哼兩句），把要唱的歌詞寫成〔唱〕歌詞／下一句〔/唱〕：' +
        '整段寫在同一行，句子之間用「／」分開，最多四句、每句不超過十五個字。唱的是你當下自己隨口編的，不要唱現成歌曲的歌詞。' +
        '這段會用你的聲音清唱出來（沒有伴奏），唱前唱後可以照常說話。不要用「啦啦啦」「♪」假裝在唱。');
    }
    L.push('這些標記不會被唸出來，畫面上也不會顯示括號。');
    return L.join('\n');
  }

  return { WORDS: WORDS, canon: canon, has: has, hasSing: hasSing, parse: parse, display: display, toTts: toTts, singText: singText, nl: nl, join: join, secs: secs, rule: rule };
});
