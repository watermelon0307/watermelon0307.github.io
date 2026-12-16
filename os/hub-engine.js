/* 餘溫 WARMTH OS · 角色搜尋 · 搜尋引擎（純函式，沒有 DOM；node 也能 require）
 *
 *   E.parse(text, { adult, index }) 先比對角色姓名、別名與作品全名，其餘文字再解析成條件
 *   E.merge(a, b)                   兩組條件合併（多輪：「這些太冷淡了，想找會主動聊天的」接在上一輪後面）
 *   E.fromAI(obj, { adult })        模型回的 JSON → 條件（不認得的詞丟掉；戀愛向要 18+）
 *   E.search(index, cond, opt)      → [{ c, S, K, P, W, I, Q, why: [], miss: [] }]，S＝0.35K+0.25P+0.15W+0.15I+0.10Q（沒設條件的那項不算，權重重新分配）
 *   E.similar(index, c, n)          相似角色
 *   E.recs(index, ctx)              首頁推薦（今日、編輯精選、新人創作者、高人氣、高品質、小眾寶藏、最近更新、你可能喜歡、與收藏相似、群聊角色）
 *   E.boards(log, index, now)       熱搜榜（這台裝置的搜尋紀錄＋社群真實的認識人數）
 *   E.blind(index, day, opt)        每日盲盒
 *   E.combos(index, kind, opt)      跨角色組合
 *   E.suggest(index, text, hist)    自動完成
 *   E.describe(cond)                條件 → 給人看的標籤
 */
(function (root) {
  'use strict';
  var D = root.YWHubData || (typeof require === 'function' ? require('./hub-data.js') : null);
  var norm = D.norm;

  // 相近的標籤（FUZZY：允許相近標籤）
  var NEAR = [
    ['溫柔', '照顧型', '穩定型', '外冷內熱'], ['高冷', '寡言', '冷漠', '三無', '慢熱'], ['黏人', '依賴', '犬系', '主動'], ['直球', '開朗', '社牛'],
    ['含蓄', '口是心非', '傲嬌', '外冷內熱'], ['毒舌', '口是心非', '幽默'], ['理性', '謹慎', '推理狂', '書呆子'], ['感性', '敏感', '深情'],
    ['天然呆', '少年感', '活潑'], ['腹黑', '病嬌'], ['焦慮型', '敏感', '依賴'], ['慵懶', '貓系', '獨立'], ['話癆', '社牛', '活潑']
  ];
  var NEAR_BY = {};
  NEAR.forEach(function (g) { g.forEach(function (k) { NEAR_BY[k] = (NEAR_BY[k] || []).concat(g.filter(function (x) { return x !== k; })); }); });

  // ---------- 詞彙表（解析用）：詞 → 條件 ----------
  var VOCAB = null;
  function vocab() {
    if (VOCAB) return VOCAB;
    var v = [];
    var add = function (w, f, k, extra) { w = norm(w); if (w) v.push({ w: w, f: f, k: k, x: extra || null }); };
    D.TAGS.forEach(function (t) { add(t.k, 'tags', t.k); t.syn.forEach(function (s) { add(s, 'tags', t.k); }); });
    D.WORLDS.forEach(function (w) { add(w.zh, 'worlds', w.k); w.kw.forEach(function (s) { if (Array.from(s).length >= 2) add(s, 'worlds', w.k); }); });
    [['古代', 'ancient'], ['古裝', 'ancient'], ['仙俠', 'xianxia'], ['修仙', 'xianxia'], ['奇幻', 'fantasy'], ['魔法', 'fantasy'], ['科幻', 'scifi'], ['未來', 'scifi'], ['賽博', 'cyber'], ['cyberpunk', 'cyber'], ['school', 'campus'], ['學校', 'campus'], ['fantasy', 'fantasy'], ['sci-fi', 'scifi'], ['scifi', 'scifi'], ['現代', 'urban'], ['都市', 'urban'], ['職場', 'office'], ['上班族', 'office'], ['娛樂圈', 'idol'], ['末日', 'doom'], ['怪談', 'weird'], ['推理', 'detective']].forEach(function (x) { add(x[0], 'worlds', x[1]); });
    D.RELS.forEach(function (r) { add(r.zh, 'rels', r.k); r.kw.forEach(function (s) { if (Array.from(s).length >= 2 && !/^(那天|那晚|某夜|問你|附近|號碼|門號|常去|常點|打工|老闆|櫃檯|上課|教室)$/.test(s)) add(s, 'rels', r.k); }); });
    [['男友', 'lover'], ['女友', 'lover'], ['對象', 'lover'], ['老公', 'married'], ['老婆', 'married'], ['竹馬', 'childhood'], ['青梅', 'childhood'], ['室友', 'friend'], ['學長', 'classmate'], ['學姊', 'classmate'], ['學姐', 'classmate'], ['網友', 'online']].forEach(function (x) { add(x[0], 'rels', x[1]); });
    D.STORIES.forEach(function (s) { add(s.zh, 'stories', s.k); });
    [['日常', 'daily'], ['戀愛', 'romance'], ['懸疑', 'mystery'], ['恐怖', 'horror'], ['驚悚', 'thriller'], ['冒險', 'adventure'], ['搞笑', 'comedy'], ['喜劇', 'comedy'], ['治癒', 'healing'], ['療癒', 'healing'], ['悲劇', 'tragedy'], ['虐', 'tragedy'], ['群像', 'ensemble'], ['多結局', 'multi'], ['開放世界', 'open'], ['沙盒', 'sandbox']].forEach(function (x) { add(x[0], 'stories', x[1]); });
    D.STYLES.forEach(function (s) { add(s.zh, 'styles', s.k); });
    [['短句', 'daily'], ['長篇', 'long'], ['沉浸', 'long'], ['小說', 'novel'], ['劇情', 'plot'], ['陪伴', 'care'], ['情緒價值', 'care'], ['安慰', 'care'], ['吐槽', 'fun'], ['講道理', 'logic'], ['討論', 'logic'], ['角色扮演', 'rp'], ['rp', 'rp'], ['群聊', 'group'], ['語音', 'voice'], ['講電話', 'voice']].forEach(function (x) { add(x[0], 'styles', x[1]); });
    D.SPECIES.forEach(function (s) { if (s.k !== 'human') { add(s.zh, 'species', s.k); s.kw.forEach(function (w) { if (Array.from(w).length >= 2) add(w, 'species', s.k); }); } });
    [['人類', 'human'], ['非人類', '!human'], ['神', 'god'], ['妖怪', 'beast'], ['狐狸', 'beast'], ['機器', 'ai']].forEach(function (x) { add(x[0], 'species', x[1]); });
    D.JOBS.forEach(function (j) { add(j.zh, 'jobs', j.k); j.kw.forEach(function (w) { if (Array.from(w).length >= 2) add(w, 'jobs', j.k); }); });
    [['醫生', 'doctor'], ['doctor', 'doctor'], ['學生', 'student'], ['老師', 'teacher'], ['警察', 'police'], ['偶像', 'idol'], ['歌手', 'idol'], ['畫家', 'artist'], ['工程師', 'engineer'], ['廚師', 'food'], ['總裁', 'boss'], ['霸總', 'boss'], ['老闆', 'boss'], ['少爺', 'noble'], ['將軍', 'warrior']].forEach(function (x) { add(x[0], 'jobs', x[1]); });
    // 互動行為
    [['主動找我', 'active', 'high'], ['主動聊天', 'active', 'high'], ['主動找話題', 'active', 'high'], ['常常找我', 'active', 'high'], ['會主動', 'active', 'high'], ['很主動', 'active', 'high'], ['被動', 'active', 'low'], ['不太主動', 'active', 'low'],
      ['很常傳訊息', 'freq', 'high'], ['秒回', 'freq', 'high'], ['高頻', 'freq', 'high'], ['不常傳', 'freq', 'low'], ['低頻', 'freq', 'low'],
      ['表達愛意', 'love', 'direct'], ['說愛', 'love', 'direct'], ['直接表達', 'love', 'direct'], ['不擅表達', 'love', 'subtle'], ['用行動', 'love', 'act'], ['行動派', 'love', 'act'],
      ['主動問候', 'care', 'ask'], ['噓寒問暖', 'care', 'ask'], ['默默照顧', 'care', 'quiet'], ['默默', 'care', 'quiet'],
      ['分享生活', 'habit', 'share'], ['分享日常', 'habit', 'share'], ['愛分享', 'habit', 'share'], ['愛提問', 'habit', 'ask'], ['好奇', 'habit', 'ask'], ['愛吐槽', 'habit', 'tease'],
      ['情緒外顯', 'emo', 'out'], ['內斂', 'emo', 'in'], ['擅長接話', 'talk', 'catch'], ['會接話', 'talk', 'catch'], ['講故事', 'talk', 'story'], ['善於交際', 'soc', 'good']
    ].forEach(function (x) { add(x[0], 'traits', x[1], x[2]); });
    [['男生', 'gender', '男'], ['男性', 'gender', '男'], ['男人', 'gender', '男'], ['男孩', 'gender', '男'], ['男角', 'gender', '男'], ['哥哥', 'gender', '男'], ['女生', 'gender', '女'], ['女性', 'gender', '女'], ['女孩', 'gender', '女'], ['女角', 'gender', '女'], ['少女', 'gender', '女'], ['非二元', 'gender', '非二元'], ['無性別', 'gender', '無性別']].forEach(function (x) { add(x[0], x[1], x[2]); });
    [['少年', 'ages', 'teen'], ['未成年', 'ages', 'teen'], ['青年', 'ages', 'young'], ['年輕', 'ages', 'young'], ['大學生', 'ages', 'young'], ['成年', 'ages', 'adult'], ['成熟', 'ages', 'adult'], ['熟男', 'ages', 'adult'], ['大叔', 'ages', 'elder'], ['年長', 'ages', 'elder'], ['不老', 'ages', 'ageless'], ['千歲', 'ages', 'ageless'], ['活了很久', 'ages', 'ageless']].forEach(function (x) { add(x[0], x[1], x[2]); });
    D.ZODIAC.forEach(function (z) { add(z + '座', 'zodiac', z); });
    v.sort(function (a, b) { return b.w.length - a.w.length; });   // 長的詞先比（「比較喜歡」不要被「喜歡」吃掉）
    VOCAB = v;
    return v;
  }

  // ---------- 條件 ----------
  var FIELDS = ['tags', 'worlds', 'rels', 'stories', 'styles', 'species', 'jobs', 'gender', 'ages', 'zodiac', 'mbti', 'src', 'kind', 'creator'];
  function blank() {
    var c = { must: {}, should: {}, not: {}, traits: {}, dims: {}, age: null, terms: [], mode: 'all', fuzzy: true, notes: [], blocked: [] };
    FIELDS.forEach(function (f) { c.must[f] = []; c.should[f] = []; c.not[f] = []; });
    return c;
  }
  function clone(c) { return JSON.parse(JSON.stringify(c)); }
  function push(arr, v) { if (v && arr.indexOf(v) < 0) arr.push(v); }
  function isRomanceRel(k) { return !!(D.REL_BY[k] && D.REL_BY[k].romance); }
  function empty(c) {
    if (!c) return true;
    if (c.terms.length || Object.keys(c.traits).length || Object.keys(c.dims).length || c.age) return false;
    return !FIELDS.some(function (f) { return c.must[f].length || c.should[f].length || c.not[f].length; });
  }

  // 一句話 → 條件（本機解析）
  var SEP = /[，,。；;、\/|+＋&\n!！?？]|\s+|而且|並且|還要|然後|又要|以及|或是|或者|還有|但是|可是|不過|但|卻|或|跟|和|與|及|又/;
  var NEG_SPLIT = /(不要|不想要|不想|別太|不能|除了|排除|不喜歡|討厭|拒絕)/g;
  var STOP = /^(角色|人|人物|類型|感覺|樣子|那種|一些|有點|喜歡|想要|聊天|說話|講話|陪我|陪|一起|東西|事情|人設|設定|個性|性格|對象|角|個|位|點|會|能|可以|一下|看看|推薦|找|搜尋|搜|什麼|怎樣|怎麼|那個|這個|太|很|超|真的|我|你|他|她|它)$/;
  var GENDER_W = [[/男生|男性|男人|男孩|男角|男的|哥哥|少年/, '男'], [/女生|女性|女人|女孩|女角|女的|姊姊|姐姐|少女/, '女'], [/非二元/, '非二元'], [/無性別/, '無性別']];
  var NEG_RE = /^(不要|不想要|不想|別太|別|不能太|不能是|不能|除了|排除|不喜歡|討厭|沒有|拒絕|不|非|-)/;
  var MUST_RE = /^(一定要|必須|必需|只要|只找|只想要|要是|限定)/;
  var SHOULD_RE = /^(最好|希望|可以的話|比較喜歡|偏好|喜歡|想要|想找|找|要|有點|有一點|帶點|稍微|很|超|非常|特別|比較)/;
  var TOO_RE = /^太(.+?)(了)?$/;   // 「太冷淡了」＝不要冷淡
  function directTitle(card, q) {
    return norm(card.name) === q || norm(card.workName) === q ||
      (card.editionTitle && (norm(card.edition) === q || norm(card.editionTitle).replace(/\s+/g, '') === q.replace(/\s+/g, ''))) ||
      (card.aliases || []).some(function (a) { return norm(a) === q; });
  }
  function exactTitle(card, q) {
    return directTitle(card, q) || (card.editionKeys && card.editionKeys.includes(q.replace(/\s+/g, '')));
  }
  function gameNameMatches(card, name) {
    return norm(card.name).includes(name) || (card.aliases || []).some(function (a) { return norm(a).includes(name); });
  }
  // 先辨識版名與人名，避免把「女神」和「學園」解讀成屬性。其餘條件仍交給原來的解析器。
  function editionPair(index, q) {
    if (!index || !q.includes(' ')) return null;
    var games = index.filter(function (c) { return c.editionKeys; });
    var versions = new Set();
    games.forEach(function (c) { c.editionKeys.forEach(function (key) { versions.add(key); }); });
    function pair(title, name) {
      var key = title.replace(/\s+/g, '');
      if (versions.has(key) && games.some(function (c) { return gameNameMatches(c, name); })) return [key, name];
    }
    for (var i = q.indexOf(' '); i !== -1; i = q.indexOf(' ', i + 1)) {
      var left = q.slice(0, i), right = q.slice(i + 1);
      var match = pair(left, right) || pair(right, left);
      if (match) return match;
    }
    return null;
  }
  function parse(text, opt) {
    opt = opt || {};
    var c = blank(), raw = norm(text);
    if (!raw) return c;
    // 「夜神月」「邱神紀」中的神、作品名中的少女，都不是篩選條件。
    if (opt.index && opt.index.some(function (card) { return exactTitle(card, raw); })) {
      c.terms.push(raw);
      c.exactTitle = raw;
      return c;
    }
    var pair = editionPair(opt.index, raw);
    if (pair) {
      c.terms = pair;
      c.editionPair = pair.slice();
      return c;
    }
    // 英文 MBTI、年齡區間、星座
    var mb = raw.toUpperCase().match(/\b[IE][NS][TF][JP]\b/g);
    if (mb) mb.forEach(function (m) { push(c.must.mbti, m); });
    var ar = /(\d{1,3})\s*(?:到|至|~|～|-)\s*(\d{1,3})\s*歲/.exec(raw);
    if (ar) c.age = [Math.min(+ar[1], +ar[2]), Math.max(+ar[1], +ar[2])];
    else { var a1 = /(\d{1,3})\s*歲\s*(以上|以下|左右)?/.exec(raw); if (a1) { var n = +a1[1]; c.age = a1[2] === '以上' ? [n, 999] : a1[2] === '以下' ? [0, n] : [Math.max(0, n - 3), n + 3]; } }
    // 性別：整句看（「溫柔但不要太黏人的男生」的男生不在否定裡）；同時說了男跟女就不限定
    var gs = []; GENDER_W.forEach(function (g) { var m = g[0].exec(raw); if (m && !/(不要|不想|不是|別|非)$/.test(raw.slice(Math.max(0, m.index - 3), m.index))) gs.push(g[1]); else if (m) push(c.not.gender, g[1]); });
    if (gs.length === 1) push(c.must.gender, gs[0]);
    var parts = raw.replace(/\b[ie][ns][tf][jp]\b/gi, ' ').replace(/(\d{1,3})\s*(?:到|至|~|～|-)\s*(\d{1,3})\s*歲|\d{1,3}\s*歲\s*(以上|以下|左右)?/g, ' ').replace(NEG_SPLIT, '|$1').split(SEP);
    var V = vocab();
    parts.forEach(function (p0) {
      var p = p0.replace(/^(我|我想|我要|幫我|給我|請|想要|想找|找一個|找個|一個|一位|有沒有)+/, '');
      GENDER_W.forEach(function (g) { p = p.replace(g[0], ' '); });
      p = p.replace(/(的人|的角色|的|一點|一些|的感覺|類型|型的|系的)+$/, '').trim();
      if (!p) return;
      var bucket = 'should', tm, m;
      if ((tm = TOO_RE.exec(p))) { bucket = 'not'; p = tm[1]; }
      else if ((m = NEG_RE.exec(p))) { bucket = 'not'; p = p.slice(m[0].length); }
      else if ((m = MUST_RE.exec(p))) { bucket = 'must'; p = p.slice(m[0].length); }
      else if ((m = SHOULD_RE.exec(p))) { p = p.slice(m[0].length); }
      p = p.replace(/^(是|有|會|個|位|比較|很|太)+/, '').replace(/(一點|的|了|啦|吧|呢)+$/, '');
      if (!p) return;
      // 一段裡可能有好幾個詞：一直找最長的詞拿掉
      var rest = p, hit = false, guard = 0;
      while (rest && guard++ < 12) {
        var best = null, at = -1;
        for (var i = 0; i < V.length; i++) { var k = rest.indexOf(V[i].w); if (k >= 0 && (best === null || k < at || (k === at && V[i].w.length > best.w.length))) { best = V[i]; at = k; } }
        if (!best) break;
        hit = true;
        apply(c, best, bucket, opt);
        var left = rest.slice(0, at).trim(); rest = (left ? left + ' ' : '') + rest.slice(at + best.w.length).trim();
        rest = rest.replace(/^(又|而且|還|的|是|有|很|會)+/, '').trim();
      }
      rest = rest.replace(/^(又|而且|還|的|是|有|很|會|超|一點|個)+|(的|了)+$/g, '').trim();
      rest = rest.split(/\s+/).filter(function (w) { return w && !STOP.test(w); }).join(' ');
      if (rest) {
        if (bucket === 'not') push(c.not.tags, '#' + rest); else push(c.terms, rest);
      }
      if (!hit && !rest) return;
    });
    return c;
  }
  function apply(c, it, bucket, opt) {
    if (it.f === 'traits') { if (bucket !== 'not') c.traits[it.k] = it.x; else c.traits[it.k] = '!' + it.x; return; }
    if (it.f === 'rels' && isRomanceRel(it.k) && !opt.adult) { push(c.blocked, D.REL_BY[it.k].zh); return; }
    if (it.f === 'stories' && it.k === 'romance' && !opt.adult) { push(c.blocked, '戀愛故事'); return; }
    if (it.f === 'species' && it.k === '!human') { push(c.not.species, 'human'); return; }
    if (it.f === 'gender') return;
    // 「主動」同時是標籤也是互動行為：兩邊都記
    if (it.f === 'tags' && it.k === '主動') c.traits.active = bucket === 'not' ? '!high' : 'high';
    var arr = (bucket === 'must' ? c.must : bucket === 'not' ? c.not : c.should)[it.f];
    if (arr) push(arr, it.k);
  }
  function merge(a, b) {
    var o = clone(a || blank());
    if (!b) return o;
    FIELDS.forEach(function (f) {
      ['must', 'should', 'not'].forEach(function (bk) {
        (b[bk][f] || []).forEach(function (v) {
          // 新的一輪說不要的，從舊的「要」裡拿掉；反過來也是
          if (bk === 'not') { o.must[f] = o.must[f].filter(function (x) { return x !== v; }); o.should[f] = o.should[f].filter(function (x) { return x !== v; }); }
          else o.not[f] = o.not[f].filter(function (x) { return x !== v; });
          push(o[bk][f], v);
        });
      });
    });
    Object.keys(b.traits || {}).forEach(function (k) { o.traits[k] = b.traits[k]; });
    Object.keys(b.dims || {}).forEach(function (k) { o.dims[k] = b.dims[k]; });
    if (b.age) o.age = b.age;
    (b.terms || []).forEach(function (t) { push(o.terms, t); });
    (b.blocked || []).forEach(function (t) { push(o.blocked, t); });
    if (b.mode) o.mode = b.mode;
    if (typeof b.fuzzy === 'boolean') o.fuzzy = b.fuzzy;
    return o;
  }
  // 模型回的 JSON：{ must:{tags:[],…}, should:{…}, not:{…}, traits:{active:'high'}, dims:{clingy:[60,100]}, age:[18,30], keywords:[] }
  function fromAI(j, opt) {
    opt = opt || {};
    var c = blank();
    if (!j || typeof j !== 'object') return c;
    var valid = {
      tags: function (x) { return D.TAGS.some(function (t) { return t.k === x; }) ? x : (function () { var hit = null; D.TAGS.forEach(function (t) { if (!hit && t.syn.indexOf(x) >= 0) hit = t.k; }); return hit; })(); },
      worlds: function (x) { return D.WORLD_BY[x] ? x : (D.WORLDS.filter(function (w) { return w.zh === x; })[0] || {}).k; },
      rels: function (x) { var r = D.REL_BY[x] ? x : (D.RELS.filter(function (w) { return w.zh === x; })[0] || {}).k; return r; },
      stories: function (x) { return (D.STORIES.filter(function (w) { return w.k === x || w.zh === x; })[0] || {}).k; },
      styles: function (x) { return (D.STYLES.filter(function (w) { return w.k === x || w.zh === x; })[0] || {}).k; },
      species: function (x) { return (D.SPECIES.filter(function (w) { return w.k === x || w.zh === x; })[0] || {}).k; },
      jobs: function (x) { return (D.JOBS.filter(function (w) { return w.k === x || w.zh === x; })[0] || {}).k; },
      gender: function (x) { return /^(男|女|非二元|無性別)$/.test(x) ? x : null; },
      ages: function (x) { return D.AGES.some(function (a) { return a[0] === x; }) ? x : null; },
      mbti: function (x) { x = String(x || '').toUpperCase(); return D.MBTIS.indexOf(x) >= 0 ? x : null; },
      zodiac: function (x) { x = String(x || '').replace(/座$/, ''); return D.ZODIAC.indexOf(x) >= 0 ? x : null; }
    };
    ['must', 'should', 'not'].forEach(function (bk) {
      var o = j[bk] || {};
      Object.keys(valid).forEach(function (f) {
        (Array.isArray(o[f]) ? o[f] : []).slice(0, 12).forEach(function (x) {
          var k = valid[f](String(x || '').trim());
          if (!k) return;
          if (bk !== 'not' && ((f === 'rels' && isRomanceRel(k)) || (f === 'stories' && k === 'romance')) && !opt.adult) { push(c.blocked, f === 'rels' ? D.REL_BY[k].zh : '戀愛故事'); return; }
          push(c[bk][f], k);
        });
      });
    });
    var T = j.traits || {};
    D.TRAITS.forEach(function (t) { var v = String(T[t.k] || ''); var neg = v.charAt(0) === '!'; var vv = neg ? v.slice(1) : v; if (t.v.some(function (x) { return x[0] === vv; })) c.traits[t.k] = v; });
    var Dm = j.dims || {};
    D.DIMS.forEach(function (d) { var r = Dm[d.k]; if (Array.isArray(r) && r.length === 2 && isFinite(+r[0]) && isFinite(+r[1])) c.dims[d.k] = [Math.max(0, Math.min(100, +r[0])), Math.max(0, Math.min(100, +r[1]))]; });
    if (Array.isArray(j.age) && j.age.length === 2 && isFinite(+j.age[0]) && isFinite(+j.age[1])) c.age = [+j.age[0], +j.age[1]];
    (Array.isArray(j.keywords) ? j.keywords : []).slice(0, 6).forEach(function (k) { k = norm(k); if (k && Array.from(k).length <= 12) push(c.terms, k); });
    return c;
  }
  function aiPrompt(text, prev) {
    var L = function (a) { return a.join('、'); };
    return {
      system: '你是「角色搜尋引擎」的條件解析器。把使用者想找的角色描述轉成 JSON 條件，只輸出 JSON，不要任何說明。\n' +
        '格式：{"must":{…},"should":{…},"not":{…},"traits":{…},"dims":{…},"age":[最小,最大],"keywords":[…],"explain":"一句話說你怎麼理解"}\n' +
        'must＝沒有就不推薦；should＝符合就加分；not＝明確不想看到。must/should/not 裡可以有這些欄位（只能用列出來的值）：\n' +
        'tags：' + L(D.TAGS.map(function (t) { return t.k; })) + '\n' +
        'worlds：' + L(D.WORLDS.map(function (w) { return w.k + '(' + w.zh + ')'; })) + '\n' +
        'rels：' + L(D.RELS.map(function (r) { return r.k + '(' + r.zh + ')'; })) + '\n' +
        'stories：' + L(D.STORIES.map(function (r) { return r.k + '(' + r.zh + ')'; })) + '\n' +
        'styles：' + L(D.STYLES.map(function (r) { return r.k + '(' + r.zh + ')'; })) + '\n' +
        'species：' + L(D.SPECIES.map(function (r) { return r.k + '(' + r.zh + ')'; })) + '；jobs：' + L(D.JOBS.map(function (r) { return r.k + '(' + r.zh + ')'; })) + '\n' +
        'gender：男、女、非二元、無性別；ages：teen、young、adult、elder、ageless；mbti：16 型；zodiac：星座名\n' +
        'traits（互動行為，值前面加 ! 表示不要）：' + D.TRAITS.map(function (t) { return t.k + '=' + t.v.map(function (x) { return x[0] + '(' + x[1] + ')'; }).join('/'); }).join('；') + '\n' +
        'dims（人格數值 0–100 的範圍）：' + D.DIMS.map(function (d) { return d.k + '(' + d.zh + ')'; }).join('、') + '\n' +
        'keywords：外貌、物品這類上面沒有的詞（最多 6 個，每個 12 字內）。\n' +
        (prev ? '這是多輪對話：上一輪的條件是 ' + JSON.stringify(prev) + '。這一輪是調整，只輸出這一輪要改的部分（例如「太冷淡」放進 not 的 tags：高冷、冷漠，並把 traits.active 設成 high）。\n' : '') +
        '性格、人格是角色的設定，不是對真人的心理評估。',
      prompt: '使用者想找：' + String(text || '').slice(0, 300)
    };
  }

  // ---------- 比對 ----------
  function bigrams(s) { var a = Array.from(s), o = {}; for (var i = 0; i + 1 < a.length; i++) o[a[i] + a[i + 1]] = 1; if (a.length === 1) o[a[0]] = 1; return o; }
  function fuzzyIn(text, term) {
    if (!term) return 0;
    if (text.indexOf(term) >= 0) return 1;
    var g = bigrams(term), k = Object.keys(g), hit = 0;
    if (!k.length) return 0;
    for (var i = 0; i < k.length; i++) if (text.indexOf(k[i]) >= 0) hit++;
    return k.length >= 2 ? hit / k.length : 0;
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var d = []; for (var i = 0; i <= a.length; i++) { d[i] = [i]; } for (var j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    return d[a.length][b.length];
  }
  // 一個關鍵字在這位角色身上的分數（0–100）
  function termScore(c, t) {
    t = norm(t); if (!t) return 0;
    var nm = norm(c.name);
    if (nm === t) return 100;
    if (c.nameN.indexOf(t) >= 0) return 92;
    if (/^[a-z]{3,}$/.test(t) && c.nameN.split(/\s+/).some(function (w) { return lev(w, t) <= 1; })) return 85;
    if (c.allTags.some(function (x) { return norm(x) === t; })) return 82;
    if (c.allTags.some(function (x) { return norm(x).indexOf(t) >= 0 || t.indexOf(norm(x)) >= 0; })) return 74;
    if (norm(c.occupation).indexOf(t) >= 0 || norm(c.tagline).indexOf(t) >= 0 || norm(c.workName || '').indexOf(t) >= 0) return 70;
    if (c.creator && norm((c.creator.kind === 'fan' ? '二創 ' : '') + c.creator.name).indexOf(t) >= 0) return 66;   // 二創的創作者名只寫作品名，搜「二創」照樣找得到
    if (c.text.indexOf(t) >= 0) return 60;
    // 同義詞：關鍵字是某個標籤的同義詞，角色有那個標籤
    var tg = D.TAGS.filter(function (x) { return norm(x.k) === t || x.syn.some(function (s) { return norm(s) === t; }); })[0];
    if (tg && c.allTags.indexOf(tg.k) >= 0) return 72;
    var f = fuzzyIn(c.text, t);
    return f >= 0.67 ? Math.round(40 * f) : 0;
  }
  function has(c, f, v, fuzzy) {
    switch (f) {
      case 'tags':
        if (v.charAt(0) === '#') return c.text.indexOf(norm(v.slice(1))) >= 0 ? 1 : 0;
        if (c.allTags.indexOf(v) >= 0) return 1;
        if (fuzzy && (NEAR_BY[v] || []).some(function (x) { return c.allTags.indexOf(x) >= 0; })) return 0.6;
        return 0;
      case 'worlds': return c.worlds.indexOf(v) >= 0 ? (c.worlds[0] === v ? 1 : 0.85) : 0;
      case 'rels': return c.rels.indexOf(v) >= 0 ? 1 : 0;
      case 'stories': return c.stories.indexOf(v) >= 0 ? 1 : 0;
      case 'styles': return c.styles.indexOf(v) >= 0 ? 1 : 0;
      case 'species': return c.species.indexOf(v) >= 0 ? 1 : 0;
      case 'jobs': return c.jobs.indexOf(v) >= 0 ? 1 : 0;
      case 'gender': return v === 'other' ? (/^(男|女)$/.test(c.gender) ? 0 : 1) : c.gender === v ? 1 : 0;
      case 'ages': return c.ageBand === v ? 1 : 0;
      case 'zodiac': return c.zodiac === v ? 1 : 0;
      case 'mbti': return c.mbti === v ? (c.mbtiOwn ? 1 : 0.8) : 0;
      case 'src': return c.src === v ? 1 : 0;
      case 'kind': return kindOf(c) === v ? 1 : 0;
      case 'creator': return c.creator && c.creator.id === v ? 1 : 0;
    }
    return 0;
  }
  // 分類導航：全部、原創、動漫、遊戲、虛擬
  function kindOf(c) {
    if (c.src === 'fan' || (c.src === 'community' && c.kind === 'fan')) { var t = c.workType || ''; return (t === 'anime' || t === 'manga') ? 'anime' : t === 'game' ? 'game' : /vtuber|net|^virtual$/.test(t) ? 'virtual' : 'fanother'; }
    if (c.species.indexOf('ai') >= 0) return 'virtual';
    return 'original';
  }
  var GROUP = { P: ['tags', 'mbti'], W: ['worlds', 'stories'], I: ['rels', 'styles'], X: ['species', 'jobs', 'gender', 'ages', 'zodiac', 'src', 'kind', 'creator'] };
  function grpOf(f) { for (var g in GROUP) if (GROUP[g].indexOf(f) >= 0) return g; return 'X'; }
  function label(f, v) {
    if (f === 'tags') return v.charAt(0) === '#' ? v.slice(1) : v;
    if (f === 'worlds') return (D.WORLD_BY[v] || {}).zh || v;
    if (f === 'rels') return (D.REL_BY[v] || {}).zh || v;
    var L = { stories: D.STORIES, styles: D.STYLES, species: D.SPECIES, jobs: D.JOBS }[f];
    if (L) return (L.filter(function (x) { return x.k === v; })[0] || {}).zh || v;
    if (f === 'ages') return (D.AGES.filter(function (x) { return x[0] === v; })[0] || [0, v])[1];
    if (f === 'zodiac') return v + '座';
    if (f === 'gender') return v === 'other' ? '自訂性別' : v;
    if (f === 'src') return { official: '官方', fan: '二創', mine: '我的角色', community: '社群' }[v] || v;
    if (f === 'kind') return { original: '原創角色', anime: '動漫角色', game: '遊戲角色', virtual: '虛擬角色', fanother: '其他二創' }[v] || v;
    if (f === 'creator') return v;
    return v;
  }
  function traitLabel(k, v) {
    var t = D.TRAITS.filter(function (x) { return x.k === k; })[0]; if (!t) return v;
    var neg = String(v).charAt(0) === '!', vv = neg ? v.slice(1) : v, x = t.v.filter(function (y) { return y[0] === vv; })[0];
    return (neg ? '不要' : '') + (x ? x[1] : vv);
  }
  function inRange(v, r) { return typeof v === 'number' && v >= r[0] && v <= r[1]; }

  // 搜尋：cond 可以是 parse() 的結果，也可以是篩選面板＋條件組合器組出來的
  function search(index, cond, opt) {
    opt = opt || {};
    cond = cond || blank();
    // 同名及共用別名的角色全保留，下面仍套用來源、排除條件與分級。
    if (cond.exactTitle && cond.terms.length === 1 && cond.terms[0] === cond.exactTitle) {
      // 完整名字優先於從遊戲名稱推斷的副標題，例如「feat. 初音未來」。
      var direct = index.filter(function (card) { return directTitle(card, cond.exactTitle); });
      index = direct.length ? direct : index.filter(function (card) { return exactTitle(card, cond.exactTitle); });
    }
    var pair = cond.editionPair;
    if (Array.isArray(pair) && pair.length === 2 && pair.every(function (term) { return cond.terms.includes(term); })) {
      index = index.filter(function (c) { return c.editionKeys && c.editionKeys.includes(pair[0]) && gameNameMatches(c, pair[1]); });
    }
    var out = [];
    var anyP = cond.must.tags.length + cond.should.tags.length + cond.must.mbti.length + cond.should.mbti.length + Object.keys(cond.dims).length > 0;
    var anyW = cond.must.worlds.length + cond.should.worlds.length + cond.must.stories.length + cond.should.stories.length > 0;
    var anyI = cond.must.rels.length + cond.should.rels.length + cond.must.styles.length + cond.should.styles.length + Object.keys(cond.traits).length > 0;
    // 沒有任何角色對得上的關鍵字：不拿來算分（免得把全部分數拉低），另外告訴使用者
    var terms = cond.terms.filter(function (t) { return index.some(function (c) { return termScore(c, t) > 0; }); });
    var unmatched = cond.terms.filter(function (t) { return terms.indexOf(t) < 0; });
    var anyK = terms.length > 0;
    index.forEach(function (c) {
      if (opt.hide && opt.hide(c)) return;
      var why = [], miss = [], ok = true;
      // NOT：排除
      FIELDS.forEach(function (f) { cond.not[f].forEach(function (v) { if (has(c, f, v, false) >= 1) { ok = false; } }); });
      if (!ok) return;
      Object.keys(cond.traits).forEach(function (k) { var v = cond.traits[k]; if (String(v).charAt(0) === '!' && c.traits[k] === v.slice(1)) ok = false; });
      if (!ok) return;
      // 戀愛向的關係與故事：角色未滿 18 一律不配（就算使用者是成年人）
      if ((cond.must.rels.concat(cond.should.rels).some(isRomanceRel) || cond.must.stories.concat(cond.should.stories).indexOf('romance') >= 0) && c.ageBand === 'teen') return;
      // MUST：全部（或任一，mode＝any）
      var mustAll = [], fuzzy = cond.fuzzy !== false;
      FIELDS.forEach(function (f) { cond.must[f].forEach(function (v) { var s = has(c, f, v, fuzzy); mustAll.push(s); if (s >= 1) why.push(label(f, v)); else if (s > 0) why.push(label(f, v) + (f === 'mbti' ? '（系統推測）' : '（相近）')); else miss.push(label(f, v)); }); });
      if (mustAll.length) {
        if (cond.mode === 'any' ? !mustAll.some(function (s) { return s > 0; }) : mustAll.some(function (s) { return s <= 0; })) return;
      }
      if (cond.age) { var an = D.ageNum(c.age); if (an == null || an < cond.age[0] || an > cond.age[1]) return; }
      var dimHit = 0, dimN = 0;
      for (var dk in cond.dims) { dimN++; var dv = c.dims && c.dims[dk], r = cond.dims[dk]; if (typeof dv !== 'number') { if (cond.dimsHard) return; continue; } if (inRange(dv, r)) dimHit += 1; else { var gap = dv < r[0] ? r[0] - dv : dv - r[1]; dimHit += Math.max(0, 1 - gap / 40); if (cond.dimsHard) return; } }
      // 各組分數
      var acc = { P: [0, 0], W: [0, 0], I: [0, 0], X: [0, 0] };
      FIELDS.forEach(function (f) {
        var g = grpOf(f);
        cond.must[f].forEach(function (v) { acc[g][0] += has(c, f, v, fuzzy) * 1.5; acc[g][1] += 1.5; });
        cond.should[f].forEach(function (v) { var s = has(c, f, v, fuzzy); acc[g][0] += s; acc[g][1] += 1; if (s >= 1) why.push(label(f, v)); else if (s > 0) why.push(label(f, v) + (f === 'mbti' ? '（系統推測）' : '（相近）')); });
      });
      Object.keys(cond.traits).forEach(function (k) { var v = cond.traits[k]; if (String(v).charAt(0) === '!') return; acc.I[1] += 1; if (c.traits[k] === v) { acc.I[0] += 1; why.push(traitLabel(k, v)); } else if ((k === 'active' || k === 'freq') && v === 'high' && c.traits[k] === 'mid') acc.I[0] += 0.4; });
      if (dimN) { acc.P[0] += dimHit; acc.P[1] += dimN; if (dimHit / dimN >= 0.8) why.push('人格雷達接近'); }
      var K = 0;
      if (anyK) {
        var ks = terms.map(function (t) { return termScore(c, t); }), hits = ks.filter(function (x) { return x > 0; }).length;
        K = ks.reduce(function (a, b) { return a + b; }, 0) / ks.length;
        if (!hits && !anyP && !anyW && !anyI && !mustAll.length) return;   // 只有關鍵字、一個都沒中
        terms.forEach(function (t, i) { if (ks[i] >= 60) why.push('「' + t + '」'); });
      }
      var pct = function (a) { return a[1] ? 100 * a[0] / a[1] : 0; };
      var P = pct(acc.P), W = pct(acc.W), I = pct(acc.I), X = pct(acc.X), Q = c.complete;
      // 有設條件卻一項都沒中：不列（只有 Q 的不算數）
      if ((anyP || anyW || anyI || acc.X[1]) && !anyK && !mustAll.length && P + W + I + X === 0) return;
      var parts = [[0.35, K, anyK], [0.25, P, anyP], [0.15, W, anyW], [0.15, I, anyI], [0.10, Q, true]];
      if (acc.X[1]) parts.push([0.15, X, true]);
      var wsum = 0, s = 0;
      parts.forEach(function (p) { if (p[2]) { wsum += p[0]; s += p[0] * p[1]; } });
      var S = wsum ? s / wsum : Q;
      if (opt.boost) S += opt.boost(c) || 0;
      out.push({ c: c, S: Math.round(S * 10) / 10, K: Math.round(K), P: Math.round(P), W: Math.round(W), I: Math.round(I), Q: Q, act: { K: anyK, P: anyP, W: anyW, I: anyI }, why: D.uniq(why).slice(0, 8), miss: miss });
    });
    var sort = opt.sort || 'best';
    var key = {
      best: function (r) { return r.S; },
      new: function (r) { return Date.parse(r.c.updated || '') || (r.c.src === 'mine' ? 1 : 0); },
      chats: function (r) { return (r.c.adds || 0) + (r.c.added ? 1000 : 0); },
      favs: function (r) { return (opt.favCount && opt.favCount(r.c)) || r.c.likes || 0; },
      rating: function (r) { return r.c.likes || 0; },
      revisit: function (r) { return (opt.visits && opt.visits(r.c)) || 0; },
      complete: function (r) { return r.c.complete; },
      updated: function (r) { return Date.parse(r.c.updated || '') || 0; }
    }[sort] || function (r) { return r.S; };
    out.sort(function (a, b) { return key(b) - key(a) || b.S - a.S || a.c.name.localeCompare(b.c.name); });
    out.unmatched = unmatched;
    // 只有關鍵字、而且一個都沒對上：不要把全部角色列出來
    if (unmatched.length && !anyK && !FIELDS.some(function (f) { return cond.must[f].length || cond.should[f].length || cond.not[f].length; }) && !Object.keys(cond.traits).length && !Object.keys(cond.dims).length && !cond.age) { var e = []; e.unmatched = unmatched; return e; }
    return out;
  }

  // ---------- 相似角色 ----------
  function sim(a, b) {
    var ta = a.allTags, tb = b.allTags, inter = ta.filter(function (x) { return tb.indexOf(x) >= 0; }).length, uni = D.uniq(ta.concat(tb)).length || 1;
    var j = inter / uni, dd = 0, dn = 0;
    if (a.dims && b.dims) D.DIMS.forEach(function (d) { if (typeof a.dims[d.k] === 'number' && typeof b.dims[d.k] === 'number') { dd += Math.abs(a.dims[d.k] - b.dims[d.k]); dn++; } });
    var dimS = dn ? 1 - dd / (dn * 100) : 0.5;
    var w = a.worlds.filter(function (x) { return b.worlds.indexOf(x) >= 0; }).length ? 1 : 0;
    var tr = 0, tn = 0; for (var k in a.traits) { tn++; if (b.traits[k] === a.traits[k]) tr++; }
    return 0.4 * j + 0.3 * dimS + 0.15 * w + 0.15 * (tn ? tr / tn : 0);
  }
  function similar(index, c, n) {
    return index.filter(function (x) { return x.id !== c.id; }).map(function (x) { return { c: x, s: sim(c, x) }; }).sort(function (a, b) { return b.s - a.s; }).slice(0, n || 6);
  }
  function dimDist(a, b) {
    if (!a.dims || !b.dims) return 0;
    var s = 0, n = 0; D.DIMS.forEach(function (d) { if (typeof a.dims[d.k] === 'number' && typeof b.dims[d.k] === 'number') { s += Math.abs(a.dims[d.k] - b.dims[d.k]); n++; } });
    return n ? s / n : 0;
  }

  // ---------- 每日的種子 ----------
  function seedOf(day, salt) { var s = String(day) + '|' + (salt || ''), h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function shuffle(a, seed) { a = a.slice(); var s = seed || 1; for (var i = a.length - 1; i > 0; i--) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; var j = s % (i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function dayKey(now) { var d = new Date(now || Date.now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  // 喜好：收藏、認識的、最近點開的、搜尋過的標籤 → 標籤分數
  function profile(index, ctx) {
    var w = {}, add = function (k, n) { w[k] = (w[k] || 0) + n; };
    var byId = {}; index.forEach(function (c) { byId[c.id] = c; });
    (ctx.favs || []).forEach(function (id) { var c = byId[id]; if (c) c.allTags.forEach(function (t) { add(t, 3); }); });
    index.forEach(function (c) { if (c.added && c.src !== 'mine') c.allTags.forEach(function (t) { add(t, 2); }); });
    (ctx.views || []).slice(0, 30).forEach(function (id) { var c = byId[id]; if (c) c.allTags.forEach(function (t) { add(t, 1); }); });
    (ctx.log || []).slice(-60).forEach(function (e) { (e.tags || []).forEach(function (t) { add(t, 1); }); });
    return w;
  }
  function recs(index, ctx) {
    ctx = ctx || {};
    var now = ctx.now || Date.now(), day = dayKey(now), pool = index.filter(function (c) { return c.src !== 'mine'; });
    var notMet = pool.filter(function (c) { return !c.added; });
    var pick = function (arr, n, salt) { return shuffle(arr, seedOf(day, salt)).slice(0, n); };
    var W = profile(index, ctx), score = function (c) { return c.allTags.reduce(function (s, t) { return s + (W[t] || 0); }, 0); };
    var favSet = {}; (ctx.favs || []).forEach(function (id) { favSet[id] = 1; });
    var favCs = index.filter(function (c) { return favSet[c.id]; });
    var simFav = [];
    if (favCs.length) {
      var seen = {}; favCs.forEach(function (f) { similar(pool, f, 4).forEach(function (r) { if (!favSet[r.c.id] && !seen[r.c.id]) { seen[r.c.id] = 1; simFav.push(r.c); } }); });
    }
    var comm = pool.filter(function (c) { return c.src === 'community'; });
    var byAuthor = {}; comm.forEach(function (c) { var a = c.creator.id; byAuthor[a] = (byAuthor[a] || 0) + 1; });
    var L = {
      today: pick(notMet.length ? notMet : pool, 1, 'today'),
      editor: pick(pool.filter(function (c) { return c.src === 'official' && c.complete >= 90; }), 6, 'editor'),
      newbie: comm.filter(function (c) { return byAuthor[c.creator.id] === 1; }).sort(function (a, b) { return (Date.parse(b.updated) || 0) - (Date.parse(a.updated) || 0); }).slice(0, 6),
      popular: comm.filter(function (c) { return (c.adds || 0) + (c.likes || 0) > 0; }).sort(function (a, b) { return (b.adds + b.likes) - (a.adds + a.likes); }).slice(0, 6),
      quality: pool.filter(function (c) { return c.complete >= 92; }).sort(function (a, b) { return b.complete - a.complete; }).slice(0, 6),
      gems: pick(notMet.filter(function (c) { return c.complete >= 80 && (c.src === 'community' ? (c.adds || 0) < 3 : true) && (ctx.viewCount ? (ctx.viewCount(c) || 0) === 0 : true); }), 6, 'gems'),
      recent: pool.filter(function (c) { return c.updated; }).sort(function (a, b) { return (Date.parse(b.updated) || 0) - (Date.parse(a.updated) || 0); }).slice(0, 6),
      forYou: Object.keys(W).length ? notMet.map(function (c) { return [c, score(c)]; }).filter(function (x) { return x[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6).map(function (x) { return x[0]; }) : [],
      simFav: simFav.slice(0, 6),
      group: (ctx.groupIds || []).length ? index.filter(function (c) { return ctx.groupIds.indexOf(c.rid) >= 0; }).slice(0, 6) : []
    };
    return L;
  }

  // ---------- 熱搜榜：這台裝置的搜尋紀錄（log：[{ q, at, tags, rels, worlds, n }]）＋社群角色真實的認識人數 ----------
  function boards(log, index, now) {
    now = now || Date.now();
    var DAY = 864e5, t0 = new Date(now); t0.setHours(0, 0, 0, 0);
    var cnt = function (from, to, pickF) { var m = {}; (log || []).forEach(function (e) { if (e.at >= from && e.at < to) pickF(e).forEach(function (k) { m[k] = (m[k] || 0) + 1; }); }); return m; };
    var top = function (m, n) { return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, n || 8); };
    var q = function (e) { return e.q ? [e.q] : []; };
    var week = now - 7 * DAY;
    var last3 = cnt(now - 3 * DAY, now + 1, q), prev4 = cnt(now - 7 * DAY, now - 3 * DAY, q);
    var rising = Object.keys(last3).map(function (k) { return [k, last3[k] - (prev4[k] || 0) * 0.75]; }).filter(function (x) { return x[1] > 0.5; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8);
    var fresh = index.filter(function (c) { return c.src === 'community'; }).sort(function (a, b) { return (Date.parse(b.updated) || 0) - (Date.parse(a.updated) || 0); }).slice(0, 12).sort(function (a, b) { return (b.adds || 0) - (a.adds || 0); }).slice(0, 8);
    return {
      today: top(cnt(t0.getTime(), now + 1, q)),
      week: top(cnt(week, now + 1, q)),
      tags: top(cnt(week, now + 1, function (e) { return e.tags || []; })),
      rels: top(cnt(week, now + 1, function (e) { return (e.rels || []).map(function (k) { return (D.REL_BY[k] || {}).zh || k; }); })),
      worlds: top(cnt(week, now + 1, function (e) { return (e.worlds || []).map(function (k) { return (D.WORLD_BY[k] || {}).zh || k; }); })),
      fresh: fresh.map(function (c) { return [c.name, c.adds || 0, c.id]; }),
      rising: rising.map(function (x) { return [x[0], Math.round(x[1] * 10) / 10]; })
    };
  }

  // ---------- 自動完成 ----------
  function suggest(index, text, hist) {
    var t = norm(text), o = [];
    if (!t) return (hist || []).slice(0, 6).map(function (h) { return { t: h, k: 'hist' }; });
    (hist || []).forEach(function (h) { if (norm(h).indexOf(t) === 0 && h !== text) o.push({ t: h, k: 'hist' }); });
    index.forEach(function (c) { if (c.nameN.indexOf(t) >= 0) o.push({ t: c.name, k: 'name', id: c.id }); });
    vocab().forEach(function (v) { if (v.w.indexOf(t) === 0 && v.w !== t) o.push({ t: v.w, k: v.f }); });
    var seen = {}; return o.filter(function (x) { if (seen[x.t]) return false; seen[x.t] = 1; return true; }).slice(0, 8);
  }

  // ---------- 盲盒（免費；每天一批） ----------
  function blind(index, now, opt) {
    opt = opt || {};
    var day = dayKey(now), pool = index.filter(function (c) { return c.src !== 'mine' && !c.added; });
    if (!pool.length) pool = index.filter(function (c) { return c.src !== 'mine'; });
    // 同一批裡不重複：先抽到的人，後面的格子就跳過（人不夠多時才允許重複）
    var used = {};
    var pk = function (salt, arr) {
      arr = arr || pool; if (!arr.length) return null;
      var L = shuffle(arr, seedOf(day, salt)), c = L.filter(function (x) { return !used[x.id]; })[0] || L[0];
      used[c.id] = 1; return c;
    };
    var comm = pool.filter(function (c) { return c.src === 'community'; });
    var hid = pk('hidden', pool.filter(function (c) { return c.allTags.length >= 2; }));
    var newbie = comm.length ? pk('newbie', comm) : null;
    return {
      mystery: pk('mystery'), persona: pk('persona'), world: pk('world'), newbie: newbie,
      hidden: hid ? { c: hid, key: hid.allTags.slice(0, 2), worlds: hid.worlds.slice(0, 1) } : null
    };
  }
  // 隱藏角色：這一次搜尋的條件同時有它的兩個標籤，才會出現
  function unlocks(cond, hidden) {
    if (!cond || !hidden) return false;
    var want = cond.must.tags.concat(cond.should.tags);
    return hidden.key.every(function (k) { return want.indexOf(k) >= 0; });
  }

  // ---------- 跨角色組合 ----------
  var ROLE = { rational: '軍師', humor: '氣氛擔當', empathy: '治療與照顧', clingy: '羈絆擔當', candor: '前鋒' };
  function topDim(c) { var b = null, v = -1; if (c.dims) D.DIMS.forEach(function (d) { if ((c.dims[d.k] || 0) > v) { v = c.dims[d.k] || 0; b = d.k; } }); return b; }
  function combos(index, kind, opt) {
    opt = opt || {};
    var pool = index.filter(function (c) { return c.dims; });
    if (kind === 'contrast') {
      var pairs = [];
      for (var i = 0; i < pool.length; i++) for (var j = i + 1; j < pool.length; j++) { var d = dimDist(pool[i], pool[j]); if (d > 0) pairs.push([pool[i], pool[j], d]); }
      pairs.sort(function (a, b) { return b[2] - a[2]; });
      var used = {}, o = [];
      pairs.forEach(function (p) { if (o.length < 6 && !used[p[0].id] && !used[p[1].id]) { used[p[0].id] = used[p[1].id] = 1; o.push({ cs: [p[0], p[1]], note: '人格差距 ' + Math.round(p[2]) }); } });
      return o;
    }
    if (kind === 'world') {
      var g = {}; index.forEach(function (c) { var k = c.worlds[0]; (g[k] = g[k] || []).push(c); });
      return Object.keys(g).filter(function (k) { return g[k].length >= 2; }).map(function (k) { return { cs: g[k], note: (D.WORLD_BY[k] || {}).zh || k, k: k }; }).sort(function (a, b) { return b.cs.length - a.cs.length; });
    }
    if (kind === 'group') {
      var met = index.filter(function (c) { return c.added; });
      var gg = {}; met.forEach(function (c) { var k = c.worlds[0]; (gg[k] = gg[k] || []).push(c); });
      return Object.keys(gg).filter(function (k) { return gg[k].length >= 2; }).map(function (k) { return { cs: gg[k].slice(0, 6), note: '你已經認識・' + ((D.WORLD_BY[k] || {}).zh || k) }; });
    }
    if (kind === 'creator') {
      var gc = {}; index.forEach(function (c) { var k = c.creator.id; (gc[k] = gc[k] || []).push(c); });
      return Object.keys(gc).filter(function (k) { return gc[k].length >= 2; }).map(function (k) { return { cs: gc[k], note: gc[k][0].creator.name, k: k }; }).sort(function (a, b) { return b.cs.length - a.cs.length; });
    }
    if (kind === 'party') {
      // TRPG 小隊：四個主要人格各不相同的角色，每天換一組
      var day = dayKey(opt.now), roles = {}, team = [];
      shuffle(pool, seedOf(day, 'party')).forEach(function (c) { var r = topDim(c); if (r && !roles[r] && team.length < 4) { roles[r] = 1; team.push(c); } });
      return team.length >= 3 ? [{ cs: team, note: team.map(function (c) { return c.name + '・' + ROLE[topDim(c)]; }).join('　'), roles: team.map(function (c) { return ROLE[topDim(c)]; }) }] : [];
    }
    if (kind === 'series') {
      var gs = {}; index.forEach(function (c) { if (c.workName) (gs[c.workName] = gs[c.workName] || []).push(c); });
      return Object.keys(gs).filter(function (k) { return gs[k].length >= 2; }).map(function (k) { return { cs: gs[k], note: '《' + k + '》', k: k }; });
    }
    return [];
  }

  // ---------- 條件 → 給人看的小標籤 ----------
  function describe(c) {
    var o = [];
    if (!c) return o;
    FIELDS.forEach(function (f) {
      c.must[f].forEach(function (v) { o.push({ b: 'must', f: f, v: v, t: label(f, v) }); });
      c.should[f].forEach(function (v) { o.push({ b: 'should', f: f, v: v, t: label(f, v) }); });
      c.not[f].forEach(function (v) { o.push({ b: 'not', f: f, v: v, t: label(f, v) }); });
    });
    Object.keys(c.traits).forEach(function (k) { o.push({ b: String(c.traits[k]).charAt(0) === '!' ? 'not' : 'should', f: 'traits', v: k, t: traitLabel(k, c.traits[k]) }); });
    Object.keys(c.dims).forEach(function (k) { var d = D.DIMS.filter(function (x) { return x.k === k; })[0]; o.push({ b: 'range', f: 'dims', v: k, t: (d ? d.zh : k) + ' ' + c.dims[k][0] + '–' + c.dims[k][1] }); });
    if (c.age) o.push({ b: 'range', f: 'age', v: 'age', t: c.age[0] + '–' + (c.age[1] >= 999 ? '' : c.age[1]) + ' 歲' });
    c.terms.forEach(function (t) { o.push({ b: 'kw', f: 'terms', v: t, t: '「' + t + '」' }); });
    return o;
  }
  function remove(c, item) {
    var o = clone(c);
    if (item.f === 'traits') delete o.traits[item.v];
    else if (item.f === 'dims') delete o.dims[item.v];
    else if (item.f === 'age') o.age = null;
    else if (item.f === 'terms') {
      o.terms = o.terms.filter(function (x) { return x !== item.v; });
      if (o.exactTitle === item.v) delete o.exactTitle;
      if (Array.isArray(o.editionPair) && o.editionPair.includes(item.v)) delete o.editionPair;
    }
    else ['must', 'should', 'not'].forEach(function (b) { o[b][item.f] = o[b][item.f].filter(function (x) { return x !== item.v; }); });
    return o;
  }

  root.YWHubEngine = {
    v: 1, blank: blank, clone: clone, empty: empty, parse: parse, merge: merge, fromAI: fromAI, aiPrompt: aiPrompt,
    search: search, similar: similar, sim: sim, dimDist: dimDist, recs: recs, boards: boards, suggest: suggest, blind: blind, unlocks: unlocks,
    combos: combos, describe: describe, remove: remove, label: label, traitLabel: traitLabel, kindOf: kindOf, termScore: termScore, NEAR_BY: NEAR_BY, FIELDS: FIELDS, dayKey: dayKey, ROLE: ROLE, topDim: topDim
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.YWHubEngine;
})(typeof window !== 'undefined' ? window : globalThis);
