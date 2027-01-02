/* 餘溫：角色「只說原文＋中文字幕」（window.ywNL）
   - 角色資料 data.nativeLang = { code: 'ko' | 'ja' | 'en' | 'yue' | 'fr' | 'es' | 'zh', subs: true }；沒有、或 code 是 zh＝照舊說中文。
   - 模型每一行寫「原文 [[zh 中文字幕]]」。後端（index.html 裡的頁內後端）在存訊息前拆開：原文存成訊息內容，字幕存在 meta.sub。
     舊程式到處用 /\[\[[^\]]*\]\]/ 清掉標記，所以沒處理到的地方字幕只會消失，不會漏到畫面或提示詞裡。
   - 模型沒照格式：等這一輪說完，補叫一次翻譯（purpose task）；還是失敗就記 meta.subErr，畫面上可以點一下重試（POST /api/messages/:id/subtitle）。
   - 示範模式（沒有設定 AI）：用寫好的示範句，一樣有原文＋字幕。
   這支檔案只放純函式與這幾個掛鉤，index.html 的補丁只負責在對的地方呼叫它。 */
(function (root) {
  'use strict';

  var LANGS = {
    ko: { name: '韓文', self: '한국어', bcp: 'ko-KR', test: /[가-힯ᄀ-ᇿ㄰-㆏]/,
      ex: [['응, 방금 들어왔어요.', '嗯，剛到家。'], ['밥은 먹었어요?', '吃飯了嗎？']],
      post: ['비 오는 연남동. 필름 두 롤 다 썼어요.', '下雨的延南洞。兩卷底片都拍完了。'] },
    ja: { name: '日文', self: '日本語', bcp: 'ja-JP', test: /[぀-ヿ]/,
      ex: [['うん、今帰ったとこ。', '嗯，剛到家。'], ['ご飯ちゃんと食べた？', '有好好吃飯嗎？']],
      post: ['雨の帰り道、コンビニの灯りがやけに優しかった。', '下雨的回家路上，便利商店的燈光特別溫柔。'] },
    en: { name: '英文', self: 'English', bcp: 'en-US', test: /[A-Za-z]{2}/,
      ex: [['Just got home.', '剛到家。'], ['Did you eat yet?', '吃飯了沒？']],
      post: ['Rainy day, warm coffee, nowhere to be.', '下雨天、熱咖啡，哪裡都不用去。'] },
    yue: { name: '粵語', self: '廣東話', bcp: 'zh-HK', test: null,
      ex: [['啱啱返到屋企。', '剛到家。'], ['你食咗飯未呀？', '你吃飯了沒？']],
      post: ['落雨天，飲杯熱奶茶先。', '下雨天，先喝杯熱奶茶。'] },
    fr: { name: '法文', self: 'français', bcp: 'fr-FR', test: /[A-Za-zÀ-ÿ]{2}/,
      ex: [['Je viens de rentrer.', '我剛到家。'], ['Tu as mangé ?', '你吃了嗎？']],
      post: ['Un café, la pluie, et rien à faire.', '一杯咖啡、下著雨，什麼都不用做。'] },
    es: { name: '西班牙文', self: 'español', bcp: 'es-ES', test: /[A-Za-zÁ-úñÑ]{2}/,
      ex: [['Acabo de llegar a casa.', '我剛到家。'], ['¿Ya comiste?', '你吃了沒？']],
      post: ['Lluvia, café y nada que hacer.', '下雨、咖啡，什麼事都不用做。'] }
  };
  var ORDER = ['ko', 'ja', 'en', 'yue', 'fr', 'es'];

  // ---------- 資料 ----------
  function norm(v) {
    if (v == null || v === '') return undefined;
    if (typeof v === 'string') v = { code: v };
    if (typeof v !== 'object') return undefined;
    var code = String(v.code || '').trim();
    if (code !== 'zh' && !LANGS[code]) return undefined;
    var o = { code: code, subs: v.subs !== false };
    if (typeof v.prevVoice === 'string' && v.prevVoice) o.prevVoice = v.prevVoice.slice(0, 20);
    return o;
  }
  function dataOf(ch) {
    if (!ch) return null;
    if (ch.data && typeof ch.data === 'object') return ch.data;
    if (typeof ch.data === 'string') { try { return JSON.parse(ch.data); } catch (e) { return null; } }
    return null;
  }
  /** 角色現在是不是「只說原文」：是就回 { code, subs, name, self, bcp, test, ex, post }，否則 null */
  /** 聲音設成外語（日文、韓文、英文、粵語…）但沒設過「說話語言」：當作說那個語言、附中文字幕。
      以前只有聲音的語言會變，台詞還是中文，雲端聲音就把中文念出來（日文、韓文的聲音也講中文）。
      使用者在「說話語言」明確選了中文（nativeLang = { code: 'zh' }）就照舊說中文，不會被這裡改掉。 */
  var VOICE_NL = { ja: 'ja', ko: 'ko', en: 'en', fr: 'fr', es: 'es', yue: 'yue', 'zh-hk': 'yue' };
  function fromVoice(d) {
    var l = String((d && d.voice && d.voice.language) || '').toLowerCase().replace('_', '-');
    if (!l) return undefined;
    var c = VOICE_NL[l] || (/^zh/.test(l) ? '' : VOICE_NL[l.split('-')[0]]);
    return c && LANGS[c] ? { code: c, subs: true, auto: true } : undefined;
  }
  function of(ch) {
    var d = dataOf(ch), raw = d && d.nativeLang, v = norm(raw);
    var pref = globalThis.WarmthLanguages?.get('reply');
    if (pref && pref.startsWith('zh')) return null;
    if (pref) v = { code: pref, subs: v ? v.subs : true };
    if (!v && (raw === undefined || raw === null || raw === '')) v = fromVoice(d);
    if (!v || v.code === 'zh') return null;
    var L = LANGS[v.code];
    return { code: v.code, subs: v.subs, auto: !!v.auto, name: L.name, self: L.self, bcp: L.bcp, test: L.test, ex: L.ex, post: L.post };
  }
  function code(ch) { var n = of(ch); return n ? n.code : undefined; }

  // ---------- 標記 ----------
  // 語言碼可以是 zh、zh-TW、zh-Hant；字幕裡可以有單一個 ]（例如「他說[笑]了」），但不跨行、不吃進下一個 [[
  var ZH = '(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)\\s*(?:text\\s*=|[:：=])?\\s*';
  var MARK = new RegExp('\\[\\[\\s*' + ZH + '((?:(?!\\]\\]|\\[\\[)[^\\n])*?)\\s*\\]\\]', 'gi');
  var MARKS = new RegExp('[ \\t]*' + MARK.source, 'gi');
  var OPEN = new RegExp('\\[\\[\\s*' + ZH + '([^\\n]*)', 'i');          // 沒有關起來的 [[zh（串流被截斷）：只算到這一行結尾
  var OPENG = new RegExp(OPEN.source, 'gi');
  var HAN = /[㐀-鿿]/;
  function has(t) { MARK.lastIndex = 0; var r = MARK.test(String(t || '')); MARK.lastIndex = 0; return r || OPEN.test(String(t || '')); }
  function tidy(t) { return String(t || '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim(); }
  var PAIR = { '「': '」', '『': '』', '"': '"', '“': '”' };
  /** 去掉字幕頭尾成對的引號（「好」他說 這種不成對的不動） */
  function unq(z) {
    z = String(z || '').trim();
    var c = z.charAt(0), e = PAIR[c];
    if (e && z.length > 1 && z.charAt(z.length - 1) === e && z.slice(1, -1).indexOf(c) < 0 && z.slice(1, -1).indexOf(e) < 0) z = z.slice(1, -1).trim();
    return z;
  }
  /** 這段括號裡的字像不像給這個語言的中文字幕（日文的「（笑）」「（苦笑）」不算） */
  function zhLike(inner, n) {
    inner = String(inner || '').trim();
    if (!n || !n.test || !inner || !HAN.test(inner) || n.test.test(inner)) return false;
    if (n.code === 'ja') return /[，的嗎呢這們吧啊喔嗯沒誰]/.test(inner) || inner.length >= 6;
    return true;
  }
  /** 同一行最後用括號附的中文：「응, 방금 들어왔어요. (嗯，剛到家。)」→ ['응, 방금 들어왔어요.', '嗯，剛到家。'] */
  function tailSub(s, n) {
    if (!n || !n.test) return null;
    var m = /[（(]([^（）()\n]{1,300})[)）]\s*$/.exec(s);
    if (!m) return null;
    var before = s.slice(0, m.index).trim();
    if (!before || !n.test.test(before) || !zhLike(m[1], n)) return null;
    return [before, m[1].trim()];
  }
  /** who：角色、of() 的結果、或帶 ctx／sender 的東西（IRA）；拿來判斷「同一行括號中文」 */
  function langOf(who) {
    if (!who) return null;
    if (who.code && who.name && 'test' in who) return who;
    if (who.ctx && who.sender) { if (who.ywN === undefined) who.ywN = of(rowChar(who.ctx, who.sender)) || null; return who.ywN; }
    return of(who);
  }
  /** 把一段文字裡的字幕標記拆出來：{ text: 原文, sub: 字幕（好幾個就接起來） }。給 who 時，同一行最後的括號中文也當字幕 */
  function cut(t, who) {
    var s = String(t == null ? '' : t), subs = [];
    s = s.replace(MARK, function (m, z) { z = unq(z); if (z) subs.push(z); return ' '; });
    s = s.replace(OPENG, function (m, z) { z = unq(z); if (z) subs.push(z); return ''; });   // 串流被截斷：[[zh 沒有關起來
    if (!subs.length && who && /[)）]\s*$/.test(s)) {
      var b = tailSub(tidy(s), langOf(who));
      if (b) { s = b[0]; subs.push(b[1]); }
    }
    return { text: tidy(s), sub: subs.join(' ').replace(/\s+/g, ' ').trim() };
  }
  function strip(t) { return cut(t).text; }
  /** 小說／面對面這類整段文字：字幕標記換成緊跟在原文後面的（中文），不要刪掉 */
  function inline(t) {
    return String(t == null ? '' : t).replace(MARKS, function (m, z) { z = unq(z); return z ? '（' + z + '）' : ''; }).replace(OPENG, '');
  }
  /** 只給畫面看的一段話（例如舊畫面的看手機回覆）：原文（中文） */
  function show(t) { var c = cut(t); return c.sub ? (c.text ? c.text + '（' + c.sub + '）' : c.sub) : c.text || String(t || ''); }

  // ---------- 提示詞 ----------
  function ex(n, k) { var e = n.ex[k || 0]; return e[0] + ' [[zh ' + e[1] + ']]'; }
  /** 加在角色系統提示最後面的「說話語言」段落；mode：chat、prose、call、post */
  function rule(ch, mode) {
    var n = of(ch); if (!n) return '';
    var nm = (ch && ch.name) || 'TA', L = n.name;
    var head = '## 說話語言（最高優先：人設或說話習慣裡寫「用中文聊」的部分，一律以這裡為準）\n';
    if (mode === 'call') {
      return head +
        '- 這通電話你只用' + L + '（' + n.self + '）說話：口語、自然、短句，語氣照' + nm + '的人設；不要夾中文，也不要念羅馬拼音。\n' +
        '- 對方說中文，你完全聽得懂，自然接話就好，不用提到語言的事。\n' +
        '- 每一句' + L + '後面緊接著附上台灣繁體中文字幕，格式：' + L + '一句 [[zh 中文字幕]]。字幕不會被念出來，只顯示在對方的畫面上，要口語、保留語氣。' +
        '[[zh …]] 是字幕，不是語氣標記：後面的通話規則就算說不要寫方括號標記，字幕也照樣每一句都要附。字幕只用 [[zh …]]，不要用括號附中文。\n' +
        '例：' + ex(n, 0) + ' ' + ex(n, 1);
    }
    if (mode === 'prose') {
      return head +
        '- ' + nm + '說出口的對白只用' + L + '；旁白、動作、神情的描寫用台灣繁體中文。\n' +
        '- 對白寫在「」裡，中文意思放在同一個「」裡面、緊接在' + L + '後面，用全形括號，例如：「' + n.ex[0][0] + '（' + n.ex[0][1] + '）」——這樣跟寫在「」外面的動作括號分得開。\n' +
        '- 對方用中文跟你說話，你聽得懂。';
    }
    if (mode === 'post') {
      return head +
        '- 你只用' + L + '寫；寫完另起一行，用全形括號附上台灣繁體中文翻譯（口語、保留語氣），例如：\n' + n.post[0] + '\n（' + n.post[1] + '）\n' +
        '- 不要再加其他說明。';
    }
    return head +
      '- 你只用' + L + '（' + n.self + '）說話：每一句都是自然、口語的' + L + '，像' + nm + '平常傳訊息那樣，語氣、用詞、說話習慣都照你的人設；不要夾中文句子，也不要附羅馬拼音。\n' +
      '- 對方用中文跟你說話，你完全聽得懂，自然地接話就好，不用提到語言的事。\n' +
      '- 對方看不懂' + L + '，所以每一行的最後都要附上台灣繁體中文字幕，格式固定：\n' + L + '原文 [[zh 中文字幕]]\n' +
      '- 字幕要口語、保留語氣（冷淡、撒嬌、開玩笑的感覺都要在），不要書面翻譯腔；字幕只是翻譯，不要多加原文沒有的內容。\n' +
      '- 多則訊息照樣用換行分隔，每一行都有自己的字幕。動作標記照舊；心聲標記 [[os text=…]] 用中文寫。\n' +
      '例：\n' + ex(n, 0) + '\n' + ex(n, 1);
  }
  /** 給 Zl（角色系統提示）用：e.nl 指定場合；通話（scene call）一律加 */
  function replyStyle() {
    var lang = globalThis.WarmthLanguages?.get('reply');
    if (!lang) return '';
    return (lang === 'zh-Hans' ? '請用簡體中文。' : lang === 'zh-Hant' ? '請用繁體中文。' : '') +
      '切換語言時保留原有人格、稱呼、說話習慣與敬語程度。';
  }
  function zl(ch, e) {
    var mode = e && e.scene === 'call' ? 'call' : e && e.nl;
    if (!mode || (mode==='call' && e.callLanguage)) return '';
    var r = [rule(ch, mode === true ? 'chat' : mode), replyStyle()].filter(Boolean).join('\n');
    return r ? '\n\n' + r : '';
  }
  /** 群組成員設定多一行（OpA） */
  function grp(ch) {
    var n = of(ch); if (!n) return replyStyle() || null;
    return replyStyle() + '- 只用' + n.name + '（' + n.self + '）說話，不夾中文；每行內容最後附上台灣繁體中文字幕，格式：【' + ((ch && ch.name) || '名字') + '】' + n.name + '原文 [[zh 中文字幕]]（字幕口語、保留語氣）';
  }

  // ---------- 讀訊息 ----------
  function metaOf(m) {
    if (!m) return {};
    var x = m.meta;
    if (typeof x === 'string') { try { x = JSON.parse(x); } catch (e) { x = null; } }
    return x && typeof x === 'object' ? x : {};
  }
  function subOf(m) { var s = metaOf(m).sub; return typeof s === 'string' ? s : ''; }
  /** 訊息列表的預覽：有字幕就顯示中文 */
  function pv(m) { return subOf(m) || String((m && m.content) || ''); }
  /** 給記憶整理、寫信這類讀聊天紀錄的提示詞：原文後面括號附中文 */
  function txt(m) { var s = subOf(m), c = String((m && m.content) || ''); return s ? c + '（中文：' + s + '）' : c; }

  // ---------- 存訊息的掛鉤（Et／pa） ----------
  function rowChar(e, id) {
    if (!id || id === 'user' || id === 'system') return null;
    try { var r = e.db.get('SELECT id, name, kind, data FROM characters WHERE id = ?', id); return r ? { id: r.id, name: r.name, kind: r.kind, data: dataOf(r) } : null; } catch (er) { return null; }
  }
  function parse(x, d) { if (x && typeof x === 'object') return x; try { var v = JSON.parse(x); return v && typeof v === 'object' ? v : d; } catch (er) { return d; } }
  /** Et 開頭：內容裡有字幕標記就拆開；整行只有字幕（模型把字幕另起一行）就補到同一個人上一則訊息 */
  var keep = { pa: null, ea: null };   // 路由（重試）那裡拿不到後端的 pa／ea：開機（mig）和存訊息時記下來
  function bind(pa, ea) { if (pa) { keep.pa = pa; keep.ea = ea; } }
  /** 這個對話是不是「一行一泡泡」的聊天（私聊的閒聊模式、群組）：小說／面對面不算 */
  function chatConv(e, cid) {
    try {
      var cv = e.db.get('SELECT type, settings FROM conversations WHERE id = ?', cid);
      if (!cv || cv.type === 'story') return false;
      return cv.type !== 'direct' || (parse(cv.settings, {}).mode || 'chat') === 'chat';
    } catch (er) { return false; }
  }
  /** 通話紀錄（kind call 的 meta.transcript）：每句拆成原文 text＋字幕 sub，不留原始標記 */
  function callRec(A) {
    var t = A.meta && A.meta.transcript;
    if (!Array.isArray(t) || !t.some(function (x) { return x && typeof x.text === 'string' && has(x.text); })) return A;
    return Object.assign({}, A, { meta: Object.assign({}, A.meta, { transcript: t.map(function (x) {
      if (!x || typeof x.text !== 'string' || !has(x.text)) return x;
      var c = cut(x.text), o = Object.assign({}, x, { text: c.text.replace(/\s+——$/, '——') });   // 通話中被打斷的那句（「原文 [[zh 中文]]——」）
      if (c.sub) o.sub = c.sub;
      return o;
    }) }) });
  }
  function et0(e, A, pa, ea) {
    bind(pa, ea);
    if (!A) return A;
    if (A.kind === 'call') return callRec(A);
    if (typeof A.content !== 'string' || A.sender === 'user' || A.sender === 'system') return A;
    if (!has(A.content)) {
      // 同一行最後用括號附中文（「응… (嗯…)」）：只在一行一泡泡的聊天裡拆，小說的動作括號不動
      var k0 = A.kind || 'text';
      if ((k0 === 'text' || k0 === 'voice') && !(A.meta && A.meta.sub) && /[)）]\s*$/.test(A.content) && chatConv(e, A.conversationId)) {
        var b = tailSub(A.content.trim(), of(rowChar(e, A.sender)));
        if (b) return Object.assign({}, A, { content: b[0], meta: Object.assign({}, A.meta || {}, { sub: b[1] }) });
      }
      return A;
    }
    var k = A.kind || 'text', c = cut(A.content);
    if (k !== 'text' && k !== 'voice') return Object.assign({}, A, { content: c.text || A.content });
    if (!c.text && c.sub && pa) {
      try {
        var prev = e.db.get('SELECT * FROM messages WHERE conversation_id = ? AND sender = ? AND deleted_at IS NULL AND kind IN (\'text\', \'voice\') ORDER BY created_at DESC LIMIT 1', A.conversationId, A.sender);
        if (prev) {
          var pm = parse(prev.meta, {});
          if (!pm.sub) return Object.assign({}, A, { ywMsg: pa(e, prev.id, String(prev.content), Object.assign({}, pm, { sub: c.sub, subErr: undefined })) });
        }
      } catch (er) { /* 對不到就當一般訊息 */ }
    }
    if (!c.text) return Object.assign({}, A, { content: c.sub || A.content });   // 只有字幕、又對不到上一則：至少把中文顯示出來
    var meta = Object.assign({}, A.meta || {});
    if (c.sub) { meta.sub = meta.sub ? meta.sub + ' ' + c.sub : c.sub; delete meta.subErr; }
    return Object.assign({}, A, { content: c.text, meta: meta });
  }
  /** pa 開頭：更新內容時一樣拆字幕；回傳 [內容, meta 或 undefined] */
  function pa0(e, id, t, i) {
    if (typeof t !== 'string' || !has(t)) {
      // 帶著舊的 meta 覆寫（例如一輪結尾把心聲加到最後一則）：內容沒變、又沒說要清掉字幕，就保留資料庫裡已經補好的字幕
      if (i && typeof i === 'object' && !('sub' in i)) {
        try {
          var r0 = e.db.get('SELECT content, meta FROM messages WHERE id = ?', id), m0 = r0 && parse(r0.meta, {});
          if (m0 && m0.sub && (t === undefined || String(r0.content) === String(t))) { i = Object.assign({}, i, { sub: m0.sub }); delete i.subErr; }
        } catch (er) { /* 略過 */ }
      }
      return [t, i];
    }
    var c = cut(t), meta = i;
    if (!meta) { try { var r = e.db.get('SELECT content, meta FROM messages WHERE id = ?', id); meta = parse(r && r.meta, {}); var old = r ? String(r.content) : ''; if (meta.sub && old && c.text.indexOf(old) === 0 && c.text.length > old.length) c.sub = meta.sub + ' ' + c.sub; } catch (er) { meta = {}; } }
    meta = Object.assign({}, meta);
    if (c.sub) { meta.sub = c.sub; delete meta.subErr; }
    return [c.text || t, meta];
  }
  /** IRA 一次加長最後一則（超過泡泡上限時）：字幕跟著接上 */
  function more(a, sub) {
    if (!sub || !a) return undefined;
    var m = Object.assign({}, a.meta || {});
    m.sub = m.sub ? m.sub + ' ' + sub : sub;
    return m;
  }
  /** IRA.push：整行只有字幕（或整行是括號包住的中文翻譯）→ 補到對應的那一則，不另開泡泡。
      ira.ywL 記著這一輪收下的每一行（k：第幾顆泡泡、s：有沒有字幕了）。
      - 單獨一行的字幕：接到「最後一串還沒有字幕的行」裡最早的那一行（原文1、原文2、字幕1、字幕2 → 依序配對）；沒有可以接的就丟掉，交給補翻譯。
      - 括號行：只在緊接在一則還沒有字幕的原文後面、而且看起來是中文翻譯時才算字幕；不然照常當一顆泡泡。 */
  function orphan(ira, t, sub, pa, accepts) {
    var L = ira.ywL || (ira.ywL = []), last = L[L.length - 1], z = '', tgt = null;
    if (!t && sub) {
      z = sub;
      for (var i = L.length - 1; i >= 0 && !L[i].s; i--) tgt = L[i];
      if (!tgt) return true;
    } else if (t && !sub && last && !last.s) {
      var p = /^[（(]([^（）()]{1,200})[)）]$/.exec(t);
      if (p && zhLike(p[1], langOf(ira))) { z = p[1].trim(); tgt = last; }
    }
    if (!z) {
      if (t && !/^[-—–_*]+$/.test(t)) L.push({ k: Math.min(ira.lines.length, Math.max(0, (ira.max || 1) - 1)), s: !!sub });
      return false;
    }
    tgt.s = true;
    if (accepts && !accepts(z)) return true;
    ira.chain = ira.chain.then(function () {
      var s = ira.out[tgt.k]; if (!s) return;
      var a = ira.latest.get(s.id) || s;
      if (a.meta && a.meta.sub) return;
      var r = pa(ira.ctx, a.id, a.content, Object.assign({}, a.meta || {}, { sub: z }));
      ira.out[tgt.k] = r; ira.latest.set(r.id, r);
    });
    return true;
  }

  /** 群組：每一則【名字】內容收下時記一筆（G.last），存好的訊息放在回傳的 slot.msg */
  function gk(G, sid, s, text) {
    var slot = {};
    if (text) G.last = { sid: sid, s: !!(s && s.sub), slot: slot };
    return slot;
  }
  /** 群組：沒有【名字】的一行，如果只是字幕（[[zh …]] 或括號中文），補到上一位說原文的成員那一則。
      回傳要接在群組佇列後面執行的函式；不是字幕就回 null（照舊交給原本的解析，會被丟掉） */
  function gl(e, G, raw, pa, accepts) {
    var a = String(raw || '').trim(), L = G && G.last;
    if (!a || !L || L.s || /^【/.test(a)) return null;
    var c = cut(a), z = '';
    if (!c.text && c.sub) z = c.sub;
    else if (!c.sub) { var p = /^[（(]([^（）()]{1,200})[)）]$/.exec(a); if (p && zhLike(p[1], of(rowChar(e, L.sid)))) z = p[1].trim(); }
    if (!z || !of(rowChar(e, L.sid))) return null;
    L.s = true;
    if (accepts && !accepts(z)) return function () {};
    var slot = L.slot;
    return function () {
      var m = slot.msg; if (!m) return;
      var cur = readMsg(e, m.id), cm = metaOf(cur);
      if (!cur || cm.sub) return;
      pa(e, m.id, String(cur.content), Object.assign({}, cm, { sub: z }));
    };
  }

  // ---------- 補翻譯 ----------
  var timers = {}, flying = {};
  function need(e, m) {
    if (!m || m.sender === 'user' || m.sender === 'system') return null;
    if (m.kind !== 'text' && m.kind !== 'voice') return null;
    var meta = metaOf(m);
    if (meta.sub || meta.subErr || meta.recalled || meta.fix) return null;
    var text = String(m.content || '').trim(); if (!text) return null;
    var ch = rowChar(e, m.sender), n = of(ch);
    if (!n || !n.subs) return null;
    if (n.test && !n.test.test(text)) return null;      // 本來就是中文（例如開場白）：不用翻
    if (!chatConv(e, m.conversationId)) return null;    // 小說／面對面：對白後面已經用括號附中文
    return { ch: ch, n: n };
  }
  function sys(ch, n) {
    var d = ch.data || {}, who = [ch.name, d.age ? d.age + ' 歲' : '', d.occupation || ''].filter(Boolean).join('，');
    var p = String(d.persona || '').slice(0, 80);
    return '你是聊天字幕翻譯。把使用者給的' + n.name + '聊天訊息翻成台灣繁體中文字幕。\n' +
      '說話的人：' + who + (p ? '。個性：' + p : '') + '\n' +
      '- 口語、自然，保留語氣和語尾的感覺（冷淡、撒嬌、開玩笑、遲疑都要在），不要書面翻譯腔。\n' +
      (n.code === 'yue' ? '- 用台灣的說法，不要用粵語字。\n' : '') +
      '- 只輸出字幕本身：不要解釋、不要加引號、不要附原文或拼音。';
  }
  function clean(t) { return String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<\/?think>/gi, '').replace(MARK, '').replace(/^["「『“]+|["」』”]+$/g, '').trim(); }
  function translate(e, m, ctx) {
    var llm = e.llm.get({ characterId: m.sender });
    if (!llm || llm.name === 'mock') return Promise.resolve(null);
    return Promise.resolve(llm.stream({ purpose: 'task', tag: 'subtitle', maxTokens: 400, system: sys(ctx.ch, ctx.n), messages: [{ role: 'user', content: String(m.content).slice(0, 1500) }], mock: { kind: 'persona' } }))
      .then(function (r) { return clean(r).slice(0, 600) || Promise.reject(new Error('empty')); });
  }
  function readMsg(e, id, ea) { try { var r = e.db.get('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL', id); return r ? (ea ? ea(r) : r) : null; } catch (er) { return null; } }
  function run(e, id, pa, ea, force) {
    if (flying[id]) return flying[id];
    var m = readMsg(e, id, ea);
    if (!m) return Promise.resolve(null);
    if (force) { var mm = metaOf(m); if (mm.subErr) { mm = Object.assign({}, mm); delete mm.subErr; m = pa(e, id, String(m.content), mm); } }
    var ctx = need(e, m);
    if (!ctx) return Promise.resolve(m);
    var content = String(m.content);
    var tries = 0;
    var go = function () {
      return translate(e, m, ctx).catch(function (er) { if (++tries < 2) return go(); throw er; });
    };
    var p = go().then(function (sub) {
      var cur = readMsg(e, id, ea);
      if (!cur) return null;
      var cm = metaOf(cur);
      if (cm.sub || String(cur.content) !== content) return cur;             // 這段時間字幕自己來了，或內容改了
      if (!sub) return cur;                                                   // 示範模式：不翻
      return pa(e, id, String(cur.content), Object.assign({}, cm, { sub: sub }));
    }, function () {
      var cur = readMsg(e, id, ea);
      if (!cur) return null;
      var cm = metaOf(cur);
      if (cm.sub) return cur;
      return pa(e, id, String(cur.content), Object.assign({}, cm, { subErr: 1 }));
    }).then(function (x) { delete flying[id]; return x; }, function () { delete flying[id]; return null; });
    flying[id] = p;
    return p;
  }
  /** 存好一則訊息之後：需要補字幕就排程（等這一輪的字幕標記、另起一行的字幕都來了再說） */
  function et1(e, m, pa, ea, wait) {
    try {
      if (m && m.kind === 'call') { callFill(e, m, pa); return; }
      if (!m || !need(e, m)) return;
      clearTimeout(timers[m.id]);
      timers[m.id] = setTimeout(function () { delete timers[m.id]; run(e, m.id, pa, ea); }, wait == null ? 6000 : wait);
    } catch (er) { /* 補字幕失敗不影響訊息 */ }
  }
  /** 一輪聊天說完：這一輪還沒有字幕的，馬上補 */
  function flush(e, list, pa, ea) {
    (list || []).forEach(function (m) {
      if (!m) return;
      // 這一輪說到一半字幕就補好了：手上這份訊息是舊的，換上資料庫裡的字幕（後面加心聲、改成語音訊息都是拿它的 meta 去寫）
      if (m.meta && !m.meta.sub) { try { var r = e.db.get('SELECT meta FROM messages WHERE id = ?', m.id), dm = r && parse(r.meta, {}); if (dm && dm.sub) { m.meta = Object.assign({}, m.meta, { sub: dm.sub }); delete m.meta.subErr; } } catch (er) { /* 略過 */ } }
      if (timers[m.id]) { clearTimeout(timers[m.id]); delete timers[m.id]; run(e, m.id, pa, ea); }
    });
  }
  /** 重試：POST /api/messages/:id/subtitle */
  function retry(e, id, pa, ea) {
    pa = pa || keep.pa; ea = ea || keep.ea;
    if (!pa) return Promise.resolve({ error: 'not ready' });
    var m = readMsg(e, id, ea);
    if (!m) return Promise.resolve({ error: 'not found' });
    return run(e, id, pa, ea, true).then(function (x) { var r = x || readMsg(e, id, ea); return r ? { message: r, sub: subOf(r), failed: !!metaOf(r).subErr } : { error: 'not found' }; });
  }

  // ---------- 示範模式 ----------
  var DEMO = {
    ko: {
      hi: [['안녕하세요.', '你好。'], ['…응. 왔어요?', '……嗯，來了？']],
      morning: [['일어났어요?', '起床了嗎？'], ['오늘은 구름이 낮아요. 빛이 부드러워요.', '今天雲很低，光很柔。']],
      night: [['잘 자요.', '晚安。'], ['오늘 수고했어요.', '今天辛苦了。']],
      eat: [['밥은 먹었어요?', '吃飯了嗎？'], ['대충 먹지 말고.', '不要隨便吃。']],
      tired: [['…무슨 일 있었어요?', '……發生什麼事了？'], ['천천히 말해요. 듣고 있어요.', '慢慢說，我在聽。']],
      ask: [['음… 생각 좀 해 볼게요.', '嗯……我想一下。'], ['그건 직접 보면 알 거예요.', '那個要親眼看了才知道。']],
      miss: [['…나도요.', '……我也是。'], ['이런 말 잘 못 해요.', '這種話我不太會說。']],
      any: [['응.', '嗯。'], ['그래서요?', '然後呢？'], ['방금 필름 한 롤 다 썼어요.', '剛剛拍完一卷底片。'], ['괜찮아요.', '沒事。'], ['나 농담 아니에요.', '我沒有在開玩笑。']],
      call: [['여보세요?', '喂？'], ['응, 들려요.', '嗯，聽得到。']],
      pro: [['지금 뭐 해요?', '在做什麼？'], ['서울은 비 와요. 거기는요?', '首爾在下雨。你那邊呢？']]
    },
    ja: {
      hi: [['あ、来たんだ。', '啊，你來了。'], ['こんにちは。', '你好。']],
      morning: [['おはよう。', '早安。'], ['ちゃんと起きた？', '有好好起床嗎？']],
      night: [['おやすみ。', '晚安。'], ['今日もお疲れさま。', '今天也辛苦了。']],
      eat: [['ご飯ちゃんと食べた？', '有好好吃飯嗎？'], ['カップ麺だけはダメだよ。', '只吃泡麵可不行喔。']],
      tired: [['どうしたの？', '怎麼了？'], ['ゆっくりでいいよ。聞いてるから。', '慢慢說沒關係，我在聽。']],
      ask: [['うーん、ちょっと考えさせて。', '嗯……讓我想一下。'], ['君はどう思う？', '你覺得呢？']],
      miss: [['……俺もだよ。', '……我也是。'], ['そういうの、急に言わないで。', '這種話不要突然說啦。']],
      any: [['うん。', '嗯。'], ['それで？', '然後呢？'], ['へえ、そうなんだ。', '喔，原來是這樣。'], ['大丈夫。', '沒事。']],
      call: [['もしもし？', '喂？'], ['うん、聞こえてるよ。', '嗯，聽得到喔。']],
      pro: [['今なにしてる？', '現在在做什麼？'], ['ふと思い出しただけ。', '只是突然想到你。']]
    },
    en: {
      hi: [['Hey.', '嘿。'], ['You made it.', '你來啦。']], morning: [['Morning.', '早安。'], ['Sleep okay?', '睡得好嗎？']],
      night: [['Good night.', '晚安。'], ['You did good today.', '你今天很棒了。']], eat: [['Did you eat yet?', '吃飯了沒？'], ['Real food, not snacks.', '要吃正餐，不是零食。']],
      tired: [['Hey, what happened?', '嘿，發生什麼事了？'], ['Take your time. I\'m listening.', '慢慢來，我在聽。']], ask: [['Hmm, let me think.', '嗯，讓我想想。'], ['What do you think?', '你覺得呢？']],
      miss: [['…Me too.', '……我也是。']], any: [['Yeah.', '嗯。'], ['And then?', '然後呢？'], ['Really?', '真的嗎？'], ['I\'m here.', '我在。']],
      call: [['Hello?', '喂？'], ['Yeah, I can hear you.', '嗯，聽得到。']], pro: [['What are you up to?', '在做什麼？'], ['Just thought of you.', '只是突然想到你。']]
    },
    yue: {
      hi: [['嚟咗呀？', '來啦？']], morning: [['早晨。', '早安。'], ['瞓得好唔好呀？', '睡得好嗎？']], night: [['早唞。', '晚安。'], ['今日辛苦晒。', '今天辛苦了。']],
      eat: [['你食咗飯未呀？', '你吃飯了沒？'], ['唔好又食杯麵。', '不要又吃泡麵。']], tired: [['做咩事呀？', '怎麼了？'], ['慢慢講，我聽緊。', '慢慢說，我在聽。']],
      ask: [['等我諗諗先。', '讓我想想。']], miss: [['……我都係。', '……我也是。']], any: [['嗯。', '嗯。'], ['然之後呢？', '然後呢？'], ['真㗎？', '真的假的？']],
      call: [['喂？', '喂？'], ['聽到呀。', '聽得到喔。']], pro: [['做緊咩呀？', '在幹嘛？']]
    },
    fr: {
      hi: [['Salut.', '嗨。']], morning: [['Bonjour.', '早安。'], ['Bien dormi ?', '睡得好嗎？']], night: [['Bonne nuit.', '晚安。']],
      eat: [['Tu as mangé ?', '你吃了嗎？']], tired: [['Qu\'est-ce qui se passe ?', '怎麼了？'], ['Je t\'écoute.', '我在聽。']],
      ask: [['Hmm, laisse-moi réfléchir.', '嗯，讓我想想。']], miss: [['…Moi aussi.', '……我也是。']], any: [['Oui.', '嗯。'], ['Et après ?', '然後呢？'], ['Ah bon ?', '是喔？']],
      call: [['Allô ?', '喂？'], ['Oui, je t\'entends.', '嗯，聽得到。']], pro: [['Tu fais quoi ?', '在做什麼？']]
    },
    es: {
      hi: [['Hola.', '嗨。']], morning: [['Buenos días.', '早安。'], ['¿Dormiste bien?', '睡得好嗎？']], night: [['Buenas noches.', '晚安。']],
      eat: [['¿Ya comiste?', '你吃了沒？']], tired: [['¿Qué pasó?', '怎麼了？'], ['Te escucho.', '我在聽。']],
      ask: [['Mmm, déjame pensarlo.', '嗯，讓我想想。']], miss: [['…Yo también.', '……我也是。']], any: [['Sí.', '嗯。'], ['¿Y luego?', '然後呢？'], ['¿En serio?', '真的嗎？']],
      call: [['¿Hola?', '喂？'], ['Sí, te escucho.', '嗯，聽得到。']], pro: [['¿Qué haces?', '在做什麼？']]
    }
  };
  // 其他寫死中文台詞的地方（撤回後補一句、通話出錯、看手機的預設回覆、朋友圈留言、一起看的示範；通話安靜時、道別、答應唱歌、歌想不出來）：只說原文的角色改用這些
  var MORE = {
    ko: {
      regret: [['아, 아니에요.', '啊，沒事。'], ['됐어요, 잊어요.', '算了，忘了吧。'], ['…말이 많았네요.', '……我話太多了。']],
      typo: [['잘못 보냈어요.', '傳錯了。'], ['손이 미끄러졌어요.', '手滑了。']],
      here: [['응, 듣고 있어요.', '嗯，我在聽。']], refuse: [['…다른 얘기 해요.', '……我們聊點別的吧。']], signal: [['여보세요? 잘 안 들려요…', '喂？聽不太清楚……']],
      yes: [['…알았어요. 보여 줄게요. 오래 보진 말고요.', '……好吧，給你看。別看太久。']], no: [['지금은 좀… 나중에요.', '現在有點……晚點吧。']],
      cmt: [['좋네요.', '不錯欸。'], ['부럽다.', '好羨慕。'], ['빛 좋다.', '光線真好。']],
      wstart: [['좋아요, 같이 봐요.', '好啊，一起看。'], ['왔어요. 옆에 있을게요.', '來了，我在旁邊。']],
      widle: [['이렇게 같이 보는 거, 좋네요.', '像這樣一起看，挺好的。'], ['조용히 보는 것도 좋아요.', '安靜地看也很好。'], ['하고 싶은 말 있으면 해요.', '有想說的就說。']],
      wreply: [['응, 듣고 있어요.', '嗯，我在聽。'], ['그래요? 더 말해 줘요.', '是嗎？再多說一點。']],
      wend: [['다 봤네요. 같이 봐서 좋았어요.', '看完了。跟你一起看很好。']],
      sing: [['좋아요, 잠깐 생각해 볼게요.', '好，等我想一下。'], ['…그럼 불러 줄게요.', '……那我唱給你聽。']],
      idle: [['…여기 있어요.', '……我在這裡。'], ['천천히 해요. 기다릴게요.', '慢慢來，我等你。']],
      bye: [['바쁜가 봐요. 먼저 끊을게요, 또 전화해요.', '你好像在忙，我先掛了，再打給我。']], byenight: [['잠들었어요? 잘 자요. 먼저 끊을게요.', '睡著了嗎？晚安，我先掛了。']],
      singfail: [['음… 지금은 잘 안 떠오르네요. 이따 불러 줄게요.', '嗯……我一時想不出來。等一下再唱給你聽。']]
    },
    ja: {
      regret: [['あ、やっぱなんでもない。', '啊，還是算了。'], ['気にしないで。', '別在意。']], typo: [['ごめん、送り間違えた。', '抱歉，傳錯了。']],
      here: [['うん、聞いてるよ。', '嗯，我在聽。']], refuse: [['……別の話しよ。', '……聊點別的吧。']], signal: [['もしもし？電波悪いかも……', '喂？訊號好像不太好……']],
      yes: [['……いいよ、見せる。あんまり長く見ないでね。', '……好啦，給你看。不要看太久喔。']], no: [['今はちょっと……また今度ね。', '現在有點……下次吧。']],
      cmt: [['いいね。', '不錯耶。'], ['うらやましい。', '好羨慕。']],
      wstart: [['いいよ、一緒に見よう。', '好啊，一起看。'], ['隣にいるから、始めて。', '我在旁邊，開始吧。']],
      widle: [['こうやって一緒に見るの、いいね。', '像這樣一起看真好。'], ['なにか思ったら言ってね。', '想到什麼就說喔。']],
      wreply: [['うん、聞いてるよ。', '嗯，我在聽。'], ['そうなんだ。もっと聞かせて。', '原來如此，再多說一點。']],
      wend: [['終わっちゃったね。一緒に見られてよかった。', '結束了呢。能一起看真好。']],
      sing: [['いいよ、ちょっと考えさせて。', '好啊，讓我想一下。'], ['……じゃあ、歌うね。', '……那我唱給你聽。']],
      idle: [['……ここにいるよ。', '……我在這裡喔。'], ['ゆっくりでいいよ。待ってる。', '慢慢來，我等你。']],
      bye: [['忙しそうだね。先に切るね、また電話して。', '你好像在忙，我先掛了，再打給我。']], byenight: [['寝ちゃった？おやすみ、先に切るね。', '睡著了嗎？晚安，我先掛了。']],
      singfail: [['うーん、今は思いつかないや。あとで歌うね。', '嗯……我一時想不出來。等一下再唱給你聽。']]
    },
    en: {
      regret: [['Never mind.', '算了。'], ['Forget I said that.', '當我沒說。']], typo: [['Oops, wrong chat.', '哎呀，傳錯了。']],
      here: [['I\'m here.', '我在。']], refuse: [['…Let\'s talk about something else.', '……聊點別的吧。']], signal: [['Hello? You\'re breaking up…', '喂？訊號斷斷續續的……']],
      yes: [['…Fine. Just don\'t take too long.', '……好吧。別看太久。']], no: [['Not right now. Maybe later.', '現在不行，晚點吧。']],
      cmt: [['Love this.', '好喜歡。'], ['Jealous.', '好羨慕。']],
      wstart: [['Okay, let\'s watch.', '好，一起看。'], ['I\'m right here. Hit play.', '我在旁邊，開始吧。']],
      widle: [['This is nice, watching together.', '這樣一起看真好。'], ['Tell me if anything catches your eye.', '有什麼想說的就跟我說。']],
      wreply: [['Yeah, I hear you.', '嗯，我聽到了。'], ['Really? Tell me more.', '真的嗎？再多說一點。']],
      wend: [['That\'s it. I liked watching it with you.', '看完了。跟你一起看很開心。']],
      sing: [['Okay, give me a second.', '好，等我一下。'], ['…Alright, I\'ll sing for you.', '……好吧，我唱給你聽。']],
      idle: [['…I\'m still here.', '……我還在。'], ['Take your time. I\'ll wait.', '慢慢來，我等你。']],
      bye: [['Sounds like you\'re busy. I\'ll hang up. Call me anytime.', '你好像在忙，我先掛了，隨時打給我。']], byenight: [['Did you fall asleep? Good night. I\'ll hang up.', '睡著了嗎？晚安，我先掛了。']],
      singfail: [['Hmm, nothing\'s coming to me. I\'ll sing for you later.', '嗯……我一時想不出來。等一下再唱給你聽。']]
    },
    yue: {
      regret: [['算啦，冇嘢。', '算了，沒事。']], typo: [['打錯字，唔好理。', '打錯了，別理它。']],
      here: [['我喺度。', '我在。']], refuse: [['……講第樣啦。', '……聊點別的吧。']], signal: [['喂？收得唔係幾好……', '喂？收訊不太好……']],
      yes: [['……好啦，俾你睇，唔好睇太耐。', '……好啦，給你看，別看太久。']], no: [['而家唔得住，遲啲先。', '現在還不行，晚點再說。']],
      cmt: [['正呀。', '讚耶。']], wstart: [['好呀，一齊睇。', '好啊，一起看。']], widle: [['咁樣一齊睇，幾好。', '像這樣一起看，挺好的。']],
      wreply: [['嗯，我聽緊。', '嗯，我在聽。']], wend: [['睇完喇，同你一齊睇好開心。', '看完了，跟你一起看很開心。']],
      sing: [['好呀，等我諗吓先。', '好啊，等我想一下。']], idle: [['……我喺度。', '……我在。'], ['慢慢嚟，我等你。', '慢慢來，我等你。']],
      bye: [['你好似好忙，我收線先啦，得閒再打俾我。', '你好像很忙，我先掛了，有空再打給我。']], byenight: [['瞓著咗呀？早唞，我收線先。', '睡著了嗎？晚安，我先掛了。']], singfail: [['唔……一時諗唔到。遲啲再唱俾你聽。', '嗯……我一時想不出來。等一下再唱給你聽。']]
    },
    fr: {
      regret: [['Laisse tomber.', '算了。'], ['Oublie ce que j\'ai dit.', '當我沒說。']], typo: [['Oups, mauvais message.', '哎呀，傳錯了。']],
      here: [['Je suis là.', '我在。']], refuse: [['…Parlons d\'autre chose.', '……聊點別的吧。']], signal: [['Allô ? Ça coupe…', '喂？斷斷續續的……']],
      yes: [['…D\'accord. Pas trop longtemps.', '……好吧。別看太久。']], no: [['Pas maintenant. Plus tard.', '現在不行，晚點吧。']],
      cmt: [['J\'adore.', '好喜歡。'], ['Trop bien.', '太棒了。']], wstart: [['D\'accord, on regarde ensemble.', '好，一起看。']],
      widle: [['C\'est bien, de regarder ensemble.', '一起看真好。']], wreply: [['Oui, je t\'écoute.', '嗯，我在聽。']],
      wend: [['C\'est fini. J\'ai aimé le regarder avec toi.', '看完了。很喜歡跟你一起看。']],
      sing: [['D\'accord, laisse-moi réfléchir.', '好，讓我想一下。'], ['…Bon, je te chante quelque chose.', '……好吧，我唱給你聽。']],
      idle: [['…Je suis là.', '……我在。'], ['Prends ton temps. J\'attends.', '慢慢來，我等你。']],
      bye: [['Tu as l\'air occupé. Je raccroche, rappelle-moi quand tu veux.', '你好像在忙，我先掛了，想聊隨時再打給我。']], byenight: [['Tu t\'es endormi ? Bonne nuit, je raccroche.', '睡著了嗎？晚安，我先掛了。']],
      singfail: [['Hmm, rien ne me vient. Je te chanterai ça plus tard.', '嗯……我一時想不出來。等一下再唱給你聽。']]
    },
    es: {
      regret: [['Olvídalo.', '算了。'], ['No importa.', '沒事。']], typo: [['Uy, me equivoqué.', '哎呀，傳錯了。']],
      here: [['Aquí estoy.', '我在。']], refuse: [['…Hablemos de otra cosa.', '……聊點別的吧。']], signal: [['¿Hola? Se corta…', '喂？斷斷續續的……']],
      yes: [['…Está bien. No tardes mucho.', '……好吧。別看太久。']], no: [['Ahora no. Luego.', '現在不行，晚點。']],
      cmt: [['Me encanta.', '好喜歡。'], ['Qué envidia.', '好羨慕。']], wstart: [['Vale, veámosla juntos.', '好，一起看。']],
      widle: [['Me gusta ver esto contigo.', '喜歡跟你一起看。']], wreply: [['Sí, te escucho.', '嗯，我在聽。']],
      wend: [['Se acabó. Me gustó verla contigo.', '看完了。很喜歡跟你一起看。']],
      sing: [['Vale, déjame pensar un momento.', '好，讓我想一下。'], ['…Bueno, te canto algo.', '……好吧，我唱給你聽。']],
      idle: [['…Aquí sigo.', '……我還在。'], ['Tómate tu tiempo. Te espero.', '慢慢來，我等你。']],
      bye: [['Parece que estás ocupado. Te cuelgo, llámame cuando quieras.', '你好像在忙，我先掛了，想聊隨時打給我。']], byenight: [['¿Te dormiste? Buenas noches, te cuelgo.', '睡著了嗎？晚安，我先掛了。']],
      singfail: [['Mmm, no se me ocurre nada. Te canto algo luego.', '嗯……我一時想不出來。等一下再唱給你聽。']]
    }
  };
  Object.keys(MORE).forEach(function (c) { Object.keys(MORE[c]).forEach(function (k) { DEMO[c][k] = MORE[c][k]; }); });
  // 通話中唱歌前交代原因（現成的詞）：六種語言的原文＋中文（yw-call-monitor.js 的 songWhy 用 alt(…, 'demowhy_fail')；以前的哼唱版已經拿掉）
  var WHY = {
    ko: {
      demowhy_fail: [['새 노래가 지금은 잘 안 떠오르네요. 아는 노래 하나 불러 줄게요.', '新的歌我一時寫不出來，先唱一首我會的給你聽。']]
    },
    ja: {
      demowhy_fail: [['新しい歌がすぐには浮かばないや。知ってる歌を歌うね。', '新的歌我一時寫不出來，先唱一首我會的給你聽。']]
    },
    en: {
      demowhy_fail: [['A new song isn\'t coming to me right now, so I\'ll sing one I know.', '新的歌我一時寫不出來，先唱一首我會的給你聽。']]
    },
    yue: {
      demowhy_fail: [['新歌一時諗唔到，唱首我識嘅俾你聽先。', '新的歌我一時寫不出來，先唱一首我會的給你聽。']]
    },
    fr: {
      demowhy_fail: [['Aucune nouvelle chanson ne me vient, alors je t\'en chante une que je connais.', '新的歌我一時寫不出來，先唱一首我會的給你聽。']]
    },
    es: {
      demowhy_fail: [['No me sale una canción nueva, así que te canto una que conozco.', '新的歌我一時寫不出來，先唱一首我會的給你聽。']]
    }
  };
  Object.keys(WHY).forEach(function (c) { Object.keys(WHY[c]).forEach(function (k) { DEMO[c][k] = WHY[c][k]; }); });
  // 新的唱歌（ElevenLabs 作曲）在通話裡：等作曲時的「等我一下」、唱不成時的那句（yw-call-monitor.js 用 alt(…, 'singwait1'／'unsung_lyr'…)）
  var SING2 = {
    ko: {
      singwait1: [['아직 녹음 중이에요. 조금만 기다려 줘요.', '還在錄，等我一下。']],
      singwait2: [['이 노래는 시간이 좀 걸리네요. 조금만 더 기다려 줘요.', '這首歌比較花時間，再給我一點時間。']],
      unsung_lyr: [['이번엔 노래를 못 불렀어요… 가사 먼저 보여 줄게요.', '這次沒唱成……歌詞先給你看。']],
      unsung: [['이번엔 못 불렀어요. 이따 다시 불러 줄게요, 괜찮죠?', '這次沒唱成。等一下再唱給你聽，好不好？']],
      unsung_demo: [['아직 직접 곡을 못 써요… 원래 있던 가사 하나, 여기 보여 줄게요.', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']]
    },
    ja: {
      singwait1: [['まだ録ってるところ。ちょっと待ってね。', '還在錄，等我一下。']],
      singwait2: [['この歌はちょっと時間がかかるんだ。もう少しだけ待って。', '這首歌比較花時間，再給我一點時間。']],
      unsung_lyr: [['今回は歌えなかった……歌詞だけ先に見せるね。', '這次沒唱成……歌詞先給你看。']],
      unsung: [['今回は歌えなかった。あとでまた歌うね、いい？', '這次沒唱成。等一下再唱給你聽，好不好？']],
      unsung_demo: [['まだ自分で歌は作れないんだ……前からある歌詞をひとつ、ここに置いておくね。', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']]
    },
    en: {
      singwait1: [['Still recording—give me a second.', '還在錄，等我一下。']],
      singwait2: [['This one\'s taking a little longer. Just a bit more time.', '這首歌比較花時間，再給我一點時間。']],
      unsung_lyr: [['I couldn\'t sing it this time… here are the lyrics for now.', '這次沒唱成……歌詞先給你看。']],
      unsung: [['I couldn\'t sing it this time. I\'ll sing for you later, okay?', '這次沒唱成。等一下再唱給你聽，好不好？']],
      unsung_demo: [['I can\'t write my own songs yet… here\'s a lyric I already had, just for you to read.', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']]
    },
    yue: {
      singwait1: [['仲錄緊，等我一陣。', '還在錄，等我一下。']],
      singwait2: [['呢首歌比較花時間，再俾多少少時間我。', '這首歌比較花時間，再給我一點時間。']],
      unsung_lyr: [['今次唱唔成……歌詞俾你睇先。', '這次沒唱成……歌詞先給你看。']],
      unsung: [['今次唱唔成。遲啲再唱俾你聽，好唔好？', '這次沒唱成。等一下再唱給你聽，好不好？']],
      unsung_demo: [['我仲未識自己寫歌……呢份係現成嘅歌詞，放喺度俾你睇。', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']]
    },
    fr: {
      singwait1: [['J\'enregistre encore, attends-moi un peu.', '還在錄，等我一下。']],
      singwait2: [['Celle-ci prend un peu plus de temps. Encore un petit moment.', '這首歌比較花時間，再給我一點時間。']],
      unsung_lyr: [['Je n\'ai pas pu la chanter cette fois… voilà les paroles en attendant.', '這次沒唱成……歌詞先給你看。']],
      unsung: [['Je n\'ai pas pu la chanter cette fois. Je te la chante plus tard, d\'accord ?', '這次沒唱成。等一下再唱給你聽，好不好？']],
      unsung_demo: [['Je ne sais pas encore écrire mes chansons… voici des paroles toutes prêtes, à lire.', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']]
    },
    es: {
      singwait1: [['Todavía estoy grabando, espérame un poco.', '還在錄，等我一下。']],
      singwait2: [['Esta tarda un poco más. Dame un momento más.', '這首歌比較花時間，再給我一點時間。']],
      unsung_lyr: [['Esta vez no pude cantarla… te dejo la letra por ahora.', '這次沒唱成……歌詞先給你看。']],
      unsung: [['Esta vez no pude cantarla. Te la canto luego, ¿vale?', '這次沒唱成。等一下再唱給你聽，好不好？']],
      unsung_demo: [['Todavía no sé escribir canciones… aquí te dejo una letra que ya tenía, para que la leas.', '我還不會自己寫歌……這是一首現成的詞，放在這裡給你看。']]
    }
  };
  Object.keys(SING2).forEach(function (c) { Object.keys(SING2[c]).forEach(function (k) { DEMO[c][k] = SING2[c][k]; }); });
  // 示範歌（沒有 AI、或 AI 這次寫不出歌時）：只說原文的角色唱原文的歌，每句附中文（原創歌詞）
  var SONGS = {
    ko: { title: ['비 오는 오후', '下雨的午後'], key: 'D', scale: 'minor', bpm: 92, lines: [['빗소리가 창을 두드려', '雨聲輕輕敲著窗'], ['따뜻한 차 한 잔 놓고', '放一杯熱茶在旁邊'], ['네 얘기를 기다려', '等你說說今天'], ['천천히 와도 괜찮아', '慢慢來也沒關係']] },
    ja: { title: ['帰り道', '回家的路'], key: 'F', bpm: 92, lines: [['あかりがともる帰り道', '燈亮起來的回家路'], ['今日もおつかれさま', '今天也辛苦了'], ['となりで歩こう', '我陪你一起走'], ['ゆっくりでいいよ', '慢慢來就好']] },
    en: { title: ['Porch Light', '門廊的燈'], key: 'G', bpm: 96, lines: [['The porch light is on for you', '門廊的燈為你亮著'], ['Leave the long day at the door', '把漫長的一天留在門外'], ['Sit with me and breathe a while', '坐下來陪我喘口氣'], ['I\'ll be right here all night', '我整晚都在這裡']] },
    yue: { title: ['落雨天', '下雨天'], key: 'D', scale: 'minor', bpm: 92, lines: [['窗外細雨輕輕落', '窗外小雨輕輕下'], ['杯茶仲係暖暖', '那杯茶還是暖的'], ['你慢慢講我聽緊', '你慢慢說，我在聽'], ['今晚有我陪住你', '今晚有我陪著你']] },
    fr: { title: ['Petite lumière', '小小的燈'], key: 'F', bpm: 92, lines: [['La lampe brille pour toi', '燈為你亮著'], ['Pose ta journée ici', '把今天放在這裡'], ['Je reste près de toi', '我會待在你身邊'], ['Doucement on respire', '慢慢地，深呼吸']] },
    es: { title: ['Luz de la ventana', '窗邊的光'], key: 'G', bpm: 96, lines: [['La luz se queda contigo', '光留在你身邊'], ['Deja el día en la puerta', '把今天留在門口'], ['Respira aquí estoy yo', '深呼吸，我在這裡'], ['Despacio sin prisa', '慢慢來，不用急']] }
  };
  /** 示範歌（yw-sing.js 用）：{ title, titleZh, key, scale, bpm, lines: [{ text, zh }] }；說中文的角色回 null */
  function song(ch) {
    var n = of(ch), S0 = n && SONGS[n.code];
    if (!S0) return null;
    return { title: S0.title[0], titleZh: S0.title[1], key: S0.key, scale: S0.scale, bpm: S0.bpm, lines: S0.lines.map(function (l) { return { text: l[0], zh: l[1] }; }) };
  }
  function pick0(arr, rnd) { return arr[Math.floor((rnd ? rnd() : Math.random()) * arr.length) % arr.length]; }
  /** 寫死的中文台詞：只說原文的角色換成同樣意思的原文＋字幕（「原文 [[zh 字幕]]」，存訊息時會拆開）；其他角色照舊 */
  function alt(ch, zh, kind, rnd) {
    try { var n = of(ch), D = n && DEMO[n.code], b = D && (D[kind] || D.any); return b ? line(pick0(b, rnd)) : zh; } catch (er) { return zh; }
  }
  /** 撤回後補的那一句（EhA 的結果）：只說原文的角色改說原文 */
  function regret(e, cid, res) {
    try {
      if (!res || !Array.isArray(res.messages) || (res.behavior !== 'text' && res.behavior !== 'typo_admit')) return res;
      var ch = rowChar(e, cid); if (!of(ch)) return res;
      return { behavior: res.behavior, messages: [alt(ch, res.messages[0], res.behavior === 'text' ? 'regret' : 'typo', e.rand)] };
    } catch (er) { return res; }
  }
  /** 一起看的示範模式（沒有 AI）：watch.js 的情境 → 原文＋字幕的一句 */
  var WMAP = { start: 'wstart', end: 'wend', reply: 'wreply', said: 'wreply', ask: 'ask', idle: 'widle', soft: 'widle', time: 'widle' };
  function wdemo(ch, ev) {
    var n = of(ch); if (!n) return '';
    var D = DEMO[n.code], b = D[WMAP[ev] || 'any'] || D.any;
    return line(pick0(b));
  }
  function topic(a) {
    a = String(a || '');
    if (/早安|早啊|起床|醒了/.test(a)) return 'morning';
    if (/晚安|要睡|去睡|睏|睡了/.test(a)) return 'night';
    if (/想你|想妳|想我/.test(a)) return 'miss';
    if (/累|好煩|難過|想哭|哭|崩潰|壓力|不舒服|生病/.test(a)) return 'tired';
    if (/吃|餓|午餐|晚餐|宵夜/.test(a)) return 'eat';
    if (/^(你好|嗨|哈囉|hi|hello)/i.test(a.trim())) return 'hi';
    if (/[?？]\s*$/.test(a)) return 'ask';
    return 'any';
  }
  function line(p) { return p[0] + ' [[zh ' + p[1] + ']]'; }
  function wants(A) { return !!(A && !A.ywRaw && (A.nl && DEMO[A.nl] && /^(chat|call|proactive|post|comment)$/.test(A.kind) || A.kind === 'group' && Array.isArray(A.members) && A.members.some(function (m) { return m && m.nl && DEMO[m.nl]; }))); }
  /** 示範回覆（mock 供應商的 generate 前面先問這裡） */
  function demo(gen, A, t) {
    var rnd = function () { return gen && typeof gen.rand === 'function' ? gen.rand() : Math.random(); };
    var pick = function (arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; };
    // 朋友圈：原文寫完另起一行，用括號附中文（跟有 AI 時要求的格式一樣）
    if (A.kind === 'post') { var P = LANGS[A.nl].post; return P[0] + '\n（' + P[1] + '）'; }
    if (A.kind === 'comment') { var c = pick(DEMO[A.nl].cmt || DEMO[A.nl].any); return c[0] + '\n（' + c[1] + '）'; }
    // 小說／面對面：對白寫在「」裡，中文意思緊跟在原文後面
    if (A.kind === 'chat' && A.nlMode && A.nlMode !== 'chat') {
      var Dp = DEMO[A.nl], bp = Dp[topic(A.lastUser)] || Dp.any, q = function (p) { return '「' + p[0] + '（' + p[1] + '）」'; };
      return q(bp[0]) + '\n' + q(pick(Dp.any));
    }
    if (A.kind === 'group') {
      var raw = gen.generate(Object.assign({}, A, { ywRaw: true }), t), names = {};
      A.members.forEach(function (m) { if (m && m.nl && DEMO[m.nl]) names[m.name] = DEMO[m.nl]; });
      return String(raw || '').split('\n').map(function (l) {
        var mm = /^【([^】]+)】/.exec(l), D = mm && names[mm[1]];
        return D ? '【' + mm[1] + '】' + line(pick(D[topic(A.lastUser)] || D.any)) : l;
      }).join('\n');
    }
    var D = DEMO[A.nl];
    if (A.kind === 'call') {
      if (A.extra && A.extra.opening) return line(D.call[0]) + ' ' + line(D.call[1] || D.any[0]);
      var tp = topic(A.lastUser), b = D[tp] || D.any;
      return line(pick(b)) + ' ' + line(pick(D.any));
    }
    if (A.kind === 'proactive') return D.pro.map(line).join('\n');
    var k = topic(A.lastUser), bank = D[k] || D.any, out = [];
    out.push(line(bank[0]));
    if (bank.length > 1) out.push(line(bank[1 + Math.floor(rnd() * (bank.length - 1))]));
    else out.push(line(pick(D.any)));
    return out.join('\n');
  }

  // ---------- 遷移：已經加入聊天的官方角色補上設定（不蓋掉使用者自己改過的） ----------
  var MIG = 'officials_nativelang_v1';
  function mig(e, zA, sc, pa, ea) {
    bind(pa, ea);                                   // 重新整理後還沒有新訊息就按「重試」也找得到存訊息的函式
    try {
      if (e.db.getSetting(MIG, false)) return 0;
      var n = 0;
      (e.data.officials || []).forEach(function (o) {
        var want = norm(o.data && o.data.nativeLang); if (!want) return;
        var c = zA(e.db, o.id);
        if (!c || c.kind !== 'official' || (c.data && c.data.nativeLang !== undefined)) return;
        var patch = { nativeLang: want }, ov = o.data.voice || {}, cv = (c.data && c.data.voice) || {};
        if (ov.language && cv.language === 'zh-TW' && ov.language !== cv.language) patch.voice = Object.assign({}, cv, { language: ov.language });
        sc(e, o.id, { data: patch }); n++;
      });
      e.db.setSetting(MIG, true);
      return n;
    } catch (er) { try { console.error('[ywNL] mig', er); } catch (x) { /* 略過 */ } return 0; }
  }
  /** 新加入的角色：只說原文時用原文版的開場白 */
  function open(raw, n) {
    var d = raw || {}, v = norm(d.nativeLang);
    if (v && v.code !== 'zh' && typeof d.nativeOpening === 'string' && d.nativeOpening.trim()) return d.nativeOpening;
    return n.opening;
  }

  // ---------- 通話 ----------
  /** 通話回覆裡用括號附的中文（「밥은 먹었어요? (吃飯了嗎？)」、或另起一行「（嗯，剛到家。）」）：
      跟聊天的規則一樣——緊接在還沒配到字幕的原文後面、括號裡看起來是中文翻譯，就當字幕，換成 [[zh …]]（不然會被當成括號動作刪掉）。
      pend：這段字前面已經有還沒配到字幕的原文（通話畫面的分句器一段一段收字時用）；fin：串流結束，沒關起來的括號也算 */
  var PAREN = /\[\[(?:(?!\]\]|\[\[)[^\n])*\]\]|[（(]([^（）()\n]{1,300})[)）]/g;
  var ACT = /^(?:輕輕?|小聲|低聲|苦|微|冷|乾|偷)?(?:笑|嘆氣|嘆|哭|咳嗽?|哼|停頓|沉默|搖頭|點頭|打哈欠|吸鼻子)(?:了|著|一下|一聲|起來){0,2}$/;   // 括號裡的中文動作（（笑）、（嘆氣））不是字幕
  var ZHM = /^\[\[\s*(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)/i;
  function paren(t, who, pend, fin) {
    var s = String(t == null ? '' : t), n = langOf(who);
    if (!n || !n.test || !/[（(]/.test(s)) return s;
    var out = '', at = 0, orig = !!pend, m;
    PAREN.lastIndex = 0;
    while ((m = PAREN.exec(s))) {
      if (n.test.test(s.slice(at, m.index))) orig = true;
      var rep = m[0];
      if (m[1] == null) { if (ZHM.test(m[0])) orig = false; }
      else if (orig && zhLike(m[1], n) && !ACT.test(m[1].trim())) { rep = (/\s$/.test(s.slice(at, m.index) || out) ? '' : ' ') + '[[zh ' + unq(m[1]) + ']]'; orig = false; }
      out += s.slice(at, m.index) + rep; at = m.index + m[0].length;
    }
    var rest = s.slice(at);
    if (fin) {
      var u = /[（(]([^（）()\n]{1,300})$/.exec(rest);
      if (u && (orig || n.test.test(rest.slice(0, u.index))) && zhLike(u[1], n) && !ACT.test(u[1].trim())) rest = rest.slice(0, u.index) + ' [[zh ' + unq(u[1]) + ']]';
    }
    return out + rest;
  }
  /** 通話畫面分句器：還沒關起來的括號會不會是字幕（裡面目前只有中文）——是的話先別在括號裡切句 */
  function parenOpen(t, who) {
    var n = langOf(who), s = String(t || '');
    if (!n || !n.test) return -1;
    var i = Math.max(s.lastIndexOf('('), s.lastIndexOf('（'));
    if (i < 0 || /[)）]/.test(s.slice(i)) || s.length - i > 120 || n.test.test(s.slice(i + 1))) return -1;
    return i;
  }
  // 通話裡模型沒附字幕：用聊天的補翻譯（purpose task、tag subtitle）補。同一段字只翻一次
  var memo = {};
  function tr1(e, ch, n, text) {
    var k = ch.id + '\u0001' + text;
    if (!memo[k]) memo[k] = translate(e, { sender: ch.id, content: text }, { ch: ch, n: n }).then(function (z) { if (!z) delete memo[k]; return z ? unq(z) : ''; }, function () { delete memo[k]; return ''; });
    return memo[k];
  }
  /** 字幕寫回通話中的紀錄：插在那句原文後面（「原文 [[zh 字幕]]」，掛斷時 callRec 會拆開） */
  function callPut(tr, parts, z) {
    var last = String(parts[parts.length - 1] || '').trim();
    for (var i = tr.length - 1; i >= 0 && i >= tr.length - 4; i--) {
      var x = tr[i];
      if (!x || x.who !== 'char' || typeof x.text !== 'string' || !last) continue;
      var at = x.text.lastIndexOf(last);
      if (at < 0) continue;
      var end = at + last.length, rest = x.text.slice(end);
      if (ZHM.test(rest.trim())) return false;
      x.text = x.text.slice(0, end) + ' [[zh ' + z + ']]' + rest;
      return true;
    }
    for (var j = tr.length - 1; j >= 0; j--) {
      var y = tr[j];
      if (!y || y.who !== 'char') continue;
      if (typeof y.text !== 'string' || has(y.text) || /^（/.test(y.text)) return false;
      y.text = y.text.replace(/\s+$/, '') + ' [[zh ' + z + ']]';
      return true;
    }
    return false;
  }
  /** POST /api/calls/:id/subtitle { text, parts, keep }：通話畫面這一輪有句子沒有字幕 → 回 { sub }，並寫回通話紀錄（keep:false 不寫，例如歌詞） */
  function deviceCaptions() {
    try { return JSON.parse(root.localStorage.getItem('warmth.local.call.sense') || '{}')?.localCaptions===true; }
    catch (_) { return false; }
  }
  function callSub(e, id, b, ou, ru) {
    if (deviceCaptions()) return Promise.resolve({ sub: '' });
    var c0 = null; try { c0 = ou(e, id); } catch (er) { c0 = null; }
    var text = String(b && b.text || '').trim().slice(0, 1500);
    if (!c0 || c0.deviceCaptions || !text) return Promise.resolve({ sub: '' });
    var ch = rowChar(e, c0.characterId), n = of(ch);
    if (!n || !n.subs) return Promise.resolve({ sub: '' });
    return tr1(e, ch, n, text).then(function (z) {
      if (z && b.keep !== false) {
        try {
          var c = ou(e, id), parts = Array.isArray(b.parts) && b.parts.length ? b.parts.map(String) : [text];
          if (c && Array.isArray(c.transcript) && callPut(c.transcript, parts, z)) ru(e, c);
        } catch (er) { /* 略過 */ }
      }
      return { sub: z || '' };
    });
  }
  /** 掛斷後存好的通話紀錄：TA 說的話還有沒字幕的（模型沒附、通話中還沒補到就掛了），補翻譯寫回 meta.transcript */
  var cfill = {};
  function callFill(e, m, pa) {
    if (!m || m.kind !== 'call' || cfill[m.id] || !pa || deviceCaptions() || metaOf(m).deviceCaptions) return;
    var t = metaOf(m).transcript;
    if (!Array.isArray(t)) return;
    var cv = null; try { cv = e.db.get('SELECT members FROM conversations WHERE id = ?', m.conversationId); } catch (er) { cv = null; }
    var mem = parse(cv && cv.members, []), ch = rowChar(e, Array.isArray(mem) ? mem[0] : null), n = of(ch);
    if (!n || !n.subs) return;
    var miss = [];
    t.forEach(function (x, i) {
      if (!x || x.who !== 'char' || typeof x.text !== 'string' || x.sub) return;
      var q = x.text.replace(/——$/, '').trim();
      if (q && !/^（/.test(q) && (!n.test || n.test.test(q))) miss.push([i, q]);
    });
    if (!miss.length) return;
    var llm = null; try { llm = e.llm.get({ characterId: ch.id }); } catch (er) { llm = null; }
    if (!llm || llm.name === 'mock') return;
    cfill[m.id] = 1;
    miss = miss.slice(-12);
    var got = {}, k = 0;
    var next = function () {
      if (k >= miss.length) return Promise.resolve();
      var it = miss[k++];
      return tr1(e, ch, n, it[1]).then(function (z) { if (z) got[it[0]] = z; return next(); });
    };
    next().then(function () {
      if (!Object.keys(got).length) return;
      var cur = readMsg(e, m.id); if (!cur) return;
      var cm = metaOf(cur), ct = Array.isArray(cm.transcript) ? cm.transcript.slice() : null, hit = false;
      if (!ct) return;
      Object.keys(got).forEach(function (i) { var x = ct[i]; if (x && x.who === 'char' && !x.sub) { ct[i] = Object.assign({}, x, { sub: got[i] }); hit = true; } });
      if (hit) pa(e, m.id, String(cur.content), Object.assign({}, cm, { transcript: ct }));
    }).catch(function () { /* 略過 */ });
  }

  var api = {
    LANGS: LANGS, ORDER: ORDER, MARK: MARK, norm: norm, of: of, code: code, has: has, cut: cut, strip: strip,
    fromVoice: fromVoice, rule: rule, zl: zl, grp: grp, subOf: subOf, pv: pv, txt: txt,
    et0: et0, pa0: pa0, more: more, orphan: orphan, need: need, et1: et1, flush: flush, retry: retry, bind: bind,
    inline: inline, show: show, alt: alt, regret: regret, wdemo: wdemo, gk: gk, gl: gl, tailSub: tailSub, zhLike: zhLike,
    wants: wants, demo: demo, topic: topic, mig: mig, open: open, _DEMO: DEMO,
    paren: paren, parenOpen: parenOpen, callSub: callSub, callFill: callFill, deviceCaptions: deviceCaptions, song: song,
    /** 字幕翻譯的系統提示（yw-sing.js 補歌詞的中文用同一套語氣規則）；說中文的角色回 '' */
    subSys: function (ch) { var n = of(ch); return n ? sys(ch, n) : ''; }
  };
  root.ywNL = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
