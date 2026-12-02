/* 餘溫 WARMTH · 從一句話看出情緒（window.YWL2DEmotion）
   純函式，不碰 DOM、不碰模型：聊天回覆、視覺小說的台詞、試音台詞丟進來，回傳「這句話是什麼表情、有多強、依據是什麼」。
   Live2D 引擎（os/l2d.js）的 handle.react(text) 與說話時的分段表情用它；立繪、通話頭像之後也可以用同一份。

   線索有四種，權重不同：
     1. 括號裡的動作描寫（（呆毛突然豎起來）、*歪頭*、【打哈欠】）——作者明講的，權重最高
     2. 語氣詞（嘿嘿、哼哼、唔……、欸？！、嗚哇）
     3. 表情符號
     4. 關鍵字（白飯、壞蟲蟲、完成啦、摸魚、想太多…）；前面緊接著否定（沒有、不是、別、不）的不算（「沒有 bug」不是發現 bug）
   簡體也認得：規則表裡的字在載入時自動擴成「繁或簡」（（呆毛突然竖起来）＝（呆毛突然豎起來））。
   總分不到 0.5 回 null：只提到一次白飯、飯碗這種很常出現的字，不足以換表情。
   情緒名稱是大肥魚設定表的 12 種＋平常、難過、驚訝：
     neutral happy smug confused think slack shy angry sleepy eat overload bug done sad surprised
   沒有任何線索時 emotion 回 null（呼叫端沿用目前的底色，不要硬猜）。

   node os/l2d-emotion.js 不會做任何事；測試在 tools/live2d/l2d-emotion.test.js。 */
(function (root) {
  'use strict';

  // 規則表用到、而且繁簡寫法不同的字（OpenCC 的繁→簡對照裡挑出來的；tools/live2d/l2d-emotion.test.js 會檢查有沒有漏）
  var T2S_A = '鯨鰭搖擺著彎來開驕豎翹頭問號臉滿認閱資鍵盤鏡裝關頁視魚縮頰紅絞聲氣腳皺閉飯護煙當機轉亂個頂雙螢畫這裡發現舉兩隻讚勝歡擊淚嚇語詞權誒嗚讓惡沒說時幹嗎結嚕興謝厲檢過為麼會樣細懶別誇獎討厭搶電乾餓單獨點複雜載暈幾種壞蟲報錯對勁題業寫難傷敗捨', T2S_B = '鲸鳍摇摆着弯来开骄竖翘头问号脸满认阅资键盘镜装关页视鱼缩颊红绞声气脚皱闭饭护烟当机转乱个顶双萤画这里发现举两只赞胜欢击泪吓语词权诶呜让恶没说时干吗结噜兴谢厉检过为么会样细懒别夸奖讨厌抢电干饿单独点复杂载晕几种坏虫报错对劲题业写难伤败舍', T2S = {};
  for (var ti = 0; ti < T2S_A.length; ti++) T2S[T2S_A.charAt(ti)] = T2S_B.charAt(ti);
  /** 規則的正規式原始碼 → 每個有簡體寫法的字都接受繁或簡（在 [...] 裡就直接加進去）。 */
  function widen(src) {
    var out = '', cls = false;
    for (var i = 0; i < src.length; i++) {
      var c = src.charAt(i);
      if (c === '\\') { out += c + src.charAt(i + 1); i++; continue; }
      if (c === '[' && !cls) cls = true; else if (c === ']' && cls) cls = false;
      var x = T2S[c];
      out += x && x !== c ? (cls ? c + x : '[' + c + x + ']') : c;
    }
    return out;
  }
  function W(re, g) { return new RegExp(widen(re.source), re.flags + (g && re.flags.indexOf('g') < 0 ? 'g' : '')); }
  function wlist(list, g) { return list.map(function (r) { return [W(r[0], g), r[1], r[2]]; }); }

  var EMOTIONS = ['neutral', 'happy', 'smug', 'confused', 'think', 'slack', 'shy', 'angry', 'sleepy', 'eat', 'overload', 'bug', 'done', 'sad', 'surprised'];
  var LABELS = { neutral: '平常', happy: '開心', smug: '得意', confused: '困惑', think: '思考', slack: '摸魚', shy: '害羞', angry: '生氣', sleepy: '睏倦', eat: '吃白飯', overload: '思考過載', bug: '發現 Bug', done: '任務完成', sad: '難過', surprised: '驚訝' };
  // 別的系統的叫法 → 這裡的名稱（視覺小說的六種、airi 的九種、中文）
  var ALIAS = {
    normal: 'neutral', calm: 'neutral', relaxed: 'neutral', '平常': 'neutral', '平靜': 'neutral',
    joy: 'happy', smile: 'happy', '開心': 'happy', '高興': 'happy', '笑': 'happy',
    proud: 'smug', '得意': 'smug',
    question: 'confused', curious: 'confused', '困惑': 'confused', '疑惑': 'confused',
    thinking: 'think', '思考': 'think', '想': 'think',
    '摸魚': 'slack',
    awkward: 'shy', blush: 'shy', '害羞': 'shy', '尷尬': 'shy',
    anger: 'angry', '生氣': 'angry',
    tired: 'sleepy', '睏倦': 'sleepy', '想睡': 'sleepy', '累': 'sleepy',
    eating: 'eat', '吃白飯': 'eat', '乾飯': 'eat',
    dizzy: 'overload', '思考過載': 'overload', '過載': 'overload',
    '發現bug': 'bug', '發現 bug': 'bug',
    '任務完成': 'done', '完成': 'done',
    hurt: 'sad', miss: 'sad', '難過': 'sad', '傷心': 'sad',
    surprise: 'surprised', '驚訝': 'surprised'
  };
  function resolve(name, available) {
    var raw = String(name == null ? '' : name).trim(), n = raw.toLowerCase();
    var has = function (k) { return !available || available.indexOf(k) >= 0; };
    if (n && has(n) && (EMOTIONS.indexOf(n) >= 0 || available)) return n;
    var a = ALIAS[n] || ALIAS[raw];
    if (a && has(a)) return a;
    return 'neutral';
  }

  // ───────── 規則表 ─────────
  // 括號裡的動作描寫（權重 2.2）。先寫的先比；一段動作可以同時對到好幾條。
  var ACTIONS = [
    [/(?:尾巴|鯨尾|尾鰭).{0,8}(搖|晃|擺|甩)|搖(著|起)?(?:尾巴|鯨尾)|眼睛.{0,4}(彎|月牙)|笑(了|著|起來|嘻嘻)|開心|蹦蹦跳/, 'happy'],
    [/叉腰|挺(起)?胸|抬(起)?下巴|得意|驕傲|呆毛.{0,6}(高高|得意).{0,4}(豎|翹)/, 'smug'],
    [/歪(著)?頭|問號|眨(了)?眨眼|一臉(茫然|疑惑)|滿頭問號/, 'confused'],
    [/托(著)?腮|沉思|思考|認真(翻閱|研究|看)|翻閱資料|翻.{0,3}工具箱|敲.{0,4}鍵盤|推(了推)?眼鏡|摸(著)?下巴/, 'think'],
    [/偷偷|瞄向|假裝|關掉.{0,6}(頁面|視窗|影片)|摸魚頁面|(?:尾巴|鯨尾|尾鰭).{0,6}縮/, 'slack'],
    [/臉(頰)?.{0,4}紅|害羞|遮住.{0,6}臉|低(下)?頭.{0,4}(玩|絞|戳)|扭扭捏捏|小聲/, 'shy'],
    [/鼓(起)?(了)?(腮|臉)|氣鼓鼓|跺腳|(?:尾巴|鯨尾|尾鰭).{0,6}拍(打)?|皺眉|瞪(著|了)(?!大)/, 'angry'],
    [/哈欠|揉(了揉)?眼|半閉|眼皮|打瞌睡|呆毛.{0,4}垂|昏昏欲睡/, 'sleepy'],
    [/(抱|捧|端)(著|起)?.{0,6}(飯|碗|盆)|扒飯|吃(白)?飯|嚼|吧唧|護住.{0,4}(飯|碗|盆)/, 'eat'],
    [/蚊香眼|眼冒金星|冒煙|當機|轉圈圈|呆毛.{0,6}(旋轉|亂轉|轉個不停)|頭頂冒/, 'overload'],
    [/瞪大(了)?(眼|雙眼)|(?:尾巴|鯨尾|尾鰭).{0,6}(翹|豎)|指著.{0,6}(螢幕|畫面|這裡)|發現/, 'bug'],
    [/舉(起)?(雙|兩隻)?手|跳(了)?起來|原地(跳|蹦)|比(了個|出)?(讚|耶|勝利)|歡呼|擊掌|撒花/, 'done'],
    [/垂(下|著).{0,4}(耳|尾巴|頭|鰭)|眼眶|淚|吸(了吸)?鼻|低落|委屈|蔫/, 'sad'],
    [/呆毛.{0,4}(突然|猛地|一下子).{0,4}(豎|翹|立)|嚇(了)?一跳|愣住|僵住|倒退/, 'surprised']
  ];
  // 語氣詞（權重 1.3）
  var INTERJ = [
    [/嘿嘿|欸嘿|誒嘿|嘻嘻|好耶/, 'happy'],
    [/哼哼|哼～|呼呼～/, 'smug'],
    [/欸[？?]+[！!]|欸[！!]+[？?]|蛤[？?！!]|嗚哇|哇啊|咦[！!]/, 'surprised'],
    [/欸[？?]|咦[？?]|唔[？?]|嗯[？?]/, 'confused'],
    [/唔[…．.]{1,}|嗯[…．.]{1,}|讓.{0,4}想(一)?想|我想想/, 'think'],
    [/嗚[…．.]{1,}|嗚嗚|唉/, 'sad'],
    [/哈啊～|呼啊～|好睏|zzz|ZZZ/, 'sleepy'],
    [/哼[！!]|可惡|真是的/, 'angry'],
    [/(?:^|[^、])才(?:沒有|沒|不是|不)|哪有/, 'pout'],          // 被說中時的嘴硬：「才沒有吃白飯不幹活！」「大肥魚才不肥呢！」
    [/才、才不|不、不是|是、是嗎/, 'shy'],                       // 結巴的「才、才不是」是害羞，不是嘴硬
    [/吧唧吧唧|咕嚕咕嚕|開飯/, 'eat']
  ];
  // 關鍵字（權重 1）
  var WORDS = [
    [/開心|高興|太好了|喜歡|謝謝|好棒|太棒|真好|最喜歡/, 'happy'],
    [/沒有白吃飯|厲害吧|這可是|不愧是|小意思|當然啦|看我的|認認真真檢查過/, 'smug'],
    [/為什麼|怎麼會|不太懂|看不懂|好奇怪|什麼意思|是這樣嗎|怎麼回事/, 'confused'],
    [/魚魚思考|分析一下|推理|研究一下|再看看|檢查一下|查一下|想一想|想想看|仔細看/, 'think'],
    [/摸魚|偷懶|刷影片|有趣的影片|休息一下|不算摸魚/, 'slack'],
    [/不好意思|別這樣說|被誇|誇獎|好害羞/, 'shy'],
    [/生氣|討厭|不可以|不要搶|不准|太過分|氣死/, 'angry'],
    [/想睡|好睏|睏了|晚安|累了|沒電了|眼睛快閉/, 'sleepy'],
    [/乾飯|干飯|開飯|扒飯|Token ?來|好餓|肚子餓|三碗飯/, 'eat'],
    [/白飯|飯盆|飯碗|吃飯|大米|飯粒/, 'eat', 0.4],                // 她句句都有白飯：單獨出現只算一點點
    [/想得太複雜|太複雜|塞滿|過載|轉不過來|頭好暈|十幾種解法|完蛋|想太多|吃光/, 'overload'],
    [/壞蟲蟲|[Bb][Uu][Gg]|報錯|出錯了|不對勁|找到了|抓到了|有問題/, 'bug'],
    [/完成啦|完成了|搞定|交作業|做好了|大功告成|成功了|寫完了|修好了/, 'done'],
    [/難過|傷心|對不起|抱歉|失敗了|白吃了|好可惜|捨不得/, 'sad'],
    [/竟然|居然|真的假的|不會吧|嚇|怎麼可能|天啊/, 'surprised']
  ];
  var EMOJI = [
    [/[😊😄😁🥰☺😆🤗💕✨]/u, 'happy'], [/[😏😎😤]/u, 'smug'], [/[❓😕🧐]/u, 'confused'], [/[🤔💭]/u, 'think'],
    [/[👀🙈]/u, 'slack'], [/[😳🫣]/u, 'shy'], [/[😠😡💢]/u, 'angry'], [/[😴💤🥱😪]/u, 'sleepy'],
    [/[🍚🍙🥢]/u, 'eat'], [/[😵🌀🤯]/u, 'overload'], [/[🐛🪲🐞]/u, 'bug'], [/[🎉✅🙌🥳]/u, 'done'],
    [/[😢😭🥺]/u, 'sad'], [/[😲😮😱‼]/u, 'surprised']
  ];
  ACTIONS = wlist(ACTIONS); INTERJ = wlist(INTERJ); WORDS = wlist(WORDS, true);
  var NEG_NEAR = W(/沒有|不是|別再?|沒|未/), NEG_RIGHT = W(/[不沒別未]$/);
  // 這個角色做不出來時改用哪一個（嘴硬 → 生氣、餵飯 → 吃白飯）
  var FALLBACK = { pout: 'angry', guard: 'angry', feed: 'eat' };
  var W_ACTION = 2.2, W_INTERJ = 1.3, W_WORD = 1, W_EMOJI = 1.2, MIN_SCORE = 0.5;
  // 括號描寫：（…）(…)【…】*…*；[[…]] 是控制標記，不算
  var BRACKET = /（([^（）]{1,60})）|\(([^()]{1,60})\)|【([^【】]{1,60})】|\*([^*\n]{1,60})\*/g;

  function negated(text, at) {
    var before = text.slice(Math.max(0, at - 4), at).replace(/\s+$/, '');
    return NEG_NEAR.test(before.slice(-3)) || NEG_RIGHT.test(before);
  }
  function scan(list, text, w, type, score, cues, at0) {
    for (var i = 0; i < list.length; i++) {
      var re = list[i][0], m, ww = w * (list[i][2] || 1);
      if (re.global) {         // 關鍵字：跳過被否定的那一次，看後面還有沒有
        re.lastIndex = 0;
        while ((m = re.exec(text)) && negated(text, m.index)) { if (!m[0]) re.lastIndex++; }
        re.lastIndex = 0;
      } else m = re.exec(text);
      if (!m) continue;
      var e = list[i][1];
      score[e] = (score[e] || 0) + ww;
      cues.push({ type: type, match: m[0], emotion: e, weight: ww, at: (at0 || 0) + m.index });
    }
  }

  /** 把一句話裡的舞台指示拿掉，只留要「說出口」的字（氣泡與假的說話節奏用）。 */
  function spoken(text) {
    return String(text == null ? '' : text).replace(/\[\[[^\]]*\]\]/g, '').replace(BRACKET, '').replace(/<\|[^|]*\|>/g, '').replace(/[ \t]{2,}/g, ' ').trim();
  }

  /**
   * 看一句話的情緒。
   * @param {string} text
   * @param {{available?: string[], base?: string}} [opts] available＝這個角色做得出來的情緒（沒列的不回）；
   * @returns {{emotion: string|null, intensity: number, cues: Array, scores: Object}}
   */
  function emotionFromText(text, opts) {
    opts = opts || {};
    text = String(text == null ? '' : text);
    var score = {}, cues = [], m;
    // 明確的標記最優先：[[表情 happy]]、[[face:shy]]
    var tag = /\[\[\s*(?:表情|face|emotion)\s*[:：\s]\s*([^\]\s]+)\s*\]\]/.exec(text);
    if (tag) {
      var forced = resolve(tag[1], opts.available);
      return { emotion: forced, intensity: 1, cues: [{ type: 'tag', match: tag[0], emotion: forced, weight: 9, at: tag.index }], scores: (function () { var o = {}; o[forced] = 9; return o; })() };
    }
    BRACKET.lastIndex = 0;
    var outside = '', last = 0;
    while ((m = BRACKET.exec(text))) {
      outside += text.slice(last, m.index) + ' '; last = BRACKET.lastIndex;
      scan(ACTIONS, m[1] || m[2] || m[3] || m[4] || '', W_ACTION, 'action', score, cues, m.index);
    }
    outside += text.slice(last);
    scan(INTERJ, outside, W_INTERJ, 'interjection', score, cues);
    scan(EMOJI, outside, W_EMOJI, 'emoji', score, cues);
    scan(WORDS, outside, W_WORD, 'word', score, cues);
    // 標點：？！ 偏驚訝；一連串驚嘆號讓強度高一點
    if (/[？?][！!]|[！!][？?]/.test(outside)) { score.surprised = (score.surprised || 0) + 0.5; cues.push({ type: 'punct', match: '？！', emotion: 'surprised', weight: 0.5, at: outside.search(/[？?][！!]|[！!][？?]/) }); }
    var avail = opts.available || EMOTIONS;
    for (var fk in FALLBACK) if (score[fk] && avail.indexOf(fk) < 0 && avail.indexOf(FALLBACK[fk]) >= 0) {
      var to = FALLBACK[fk]; score[to] = (score[to] || 0) + score[fk]; delete score[fk];
      cues.forEach(function (c) { if (c.emotion === fk) c.emotion = to; });
    }
    var best = null, bestS = 0, bestAt = 1e9;
    for (var k in score) {
      if (avail.indexOf(k) < 0) continue;
      var at = 1e9; for (var i = 0; i < cues.length; i++) if (cues[i].emotion === k && cues[i].at < at) at = cues[i].at;
      if (score[k] > bestS + 1e-9 || (Math.abs(score[k] - bestS) <= 1e-9 && at < bestAt)) { best = k; bestS = score[k]; bestAt = at; }
    }
    if (!best || bestS < MIN_SCORE) return { emotion: null, intensity: 0, cues: cues, scores: score };
    var bang = (outside.match(/[！!]/g) || []).length;
    var intensity = Math.max(0.5, Math.min(1, 0.55 + 0.16 * bestS + 0.04 * Math.min(3, bang)));
    return { emotion: best, intensity: +intensity.toFixed(2), cues: cues, scores: score };
  }

  /**
   * 一段話分句看情緒（說話時表情跟著句子換）。
   * 回傳 [{ text, start, end, emotion, intensity }]：start/end 是在「說出口的字」（spoken(text)）裡的字元位置；
   * 沒有線索的句子沿用前一句的情緒（第一句沒有線索就是 null）。
   */
  function emotionSegments(text, opts) {
    text = String(text == null ? '' : text);
    var parts = [], re = /[^。！？!?…\n]+[。！？!?…\n]*/g, m;
    while ((m = re.exec(text))) if (m[0].trim()) parts.push(m[0]);
    if (!parts.length) return [];
    // 括號描寫可能跨在兩句之間：只有一邊括號的片段併回前一句
    var merged = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], open = (merged.length ? merged[merged.length - 1] : '');
      var unbalanced = (open.match(/[（(【]/g) || []).length > (open.match(/[）)】]/g) || []).length;
      if (unbalanced) merged[merged.length - 1] += p; else merged.push(p);
    }
    var out = [], pos = 0, prev = null, prevK = 0;
    merged.forEach(function (seg) {
      var say = spoken(seg), r = emotionFromText(seg, opts);
      var e = r.emotion || prev, k = r.emotion ? r.intensity : prevK;
      // 很短又沒有線索的片段（「好嘛好嘛，」）併進前一段，表情才不會一句一跳
      if (!r.emotion && out.length && say.length <= 6) { out[out.length - 1].text += seg; out[out.length - 1].end += say.length; pos += say.length; return; }
      out.push({ text: seg, start: pos, end: pos + say.length, emotion: e, intensity: k });
      pos += say.length; prev = e; prevK = k;
    });
    return out;
  }

  var api = { _widen: widen, _t2s: T2S, EMOTIONS: EMOTIONS, LABELS: LABELS, ALIAS: ALIAS, resolve: resolve, emotionFromText: emotionFromText, emotionSegments: emotionSegments, spoken: spoken };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YWL2DEmotion = api;
})(typeof window !== 'undefined' ? window : this);
