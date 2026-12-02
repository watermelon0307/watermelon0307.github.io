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
  function of(ch) {
    var d = dataOf(ch), v = norm(d && d.nativeLang);
    if (!v || v.code === 'zh') return null;
    var L = LANGS[v.code];
    return { code: v.code, subs: v.subs, name: L.name, self: L.self, bcp: L.bcp, test: L.test, ex: L.ex, post: L.post };
  }
  function code(ch) { var n = of(ch); return n ? n.code : undefined; }

  // ---------- 標記 ----------
  var MARK = /\[\[\s*(?:zh(?![a-z])|中文|字幕)\s*(?:text\s*=|[:：=])?\s*([^\]]*?)\s*\]\]/gi;
  var OPEN = /\[\[\s*(?:zh(?![a-z])|中文|字幕)\s*(?:text\s*=|[:：=])?\s*([^\]]*)$/i;
  function has(t) { MARK.lastIndex = 0; var r = MARK.test(String(t || '')); MARK.lastIndex = 0; return r || OPEN.test(String(t || '')); }
  function tidy(t) { return String(t || '').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').trim(); }
  function unq(z) { return String(z || '').trim().replace(/^[「『"“]+|[」』"”]+$/g, '').trim(); }
  /** 把一段文字裡的字幕標記拆出來：{ text: 原文, sub: 字幕（好幾個就接起來） } */
  function cut(t) {
    var s = String(t == null ? '' : t), subs = [];
    s = s.replace(MARK, function (m, z) { z = unq(z); if (z) subs.push(z); return ' '; });
    var o = s.match(OPEN);                               // 串流被截斷：[[zh 沒有關起來
    if (o) { var z = unq(o[1]); if (z) subs.push(z); s = s.slice(0, o.index); }
    return { text: tidy(s), sub: subs.join(' ').replace(/\s+/g, ' ').trim() };
  }
  function strip(t) { return cut(t).text; }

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
        '- 每一句' + L + '後面緊接著附上台灣繁體中文字幕，格式：' + L + '一句 [[zh 中文字幕]]。字幕不會被念出來，只顯示在對方的畫面上，要口語、保留語氣。\n' +
        '例：' + ex(n, 0) + ' ' + ex(n, 1);
    }
    if (mode === 'prose') {
      return head +
        '- ' + nm + '說出口的對白只用' + L + '；旁白、動作、神情的描寫用台灣繁體中文。\n' +
        '- 每一句' + L + '對白後面緊接著用全形括號附上中文意思，例如：「' + n.ex[0][0] + '」（' + n.ex[0][1] + '）\n' +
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
  function zl(ch, e) {
    var mode = e && e.scene === 'call' ? 'call' : e && e.nl;
    if (!mode) return '';
    var r = rule(ch, mode === true ? 'chat' : mode);
    return r ? '\n\n' + r : '';
  }
  /** 群組成員設定多一行（OpA） */
  function grp(ch) {
    var n = of(ch); if (!n) return null;
    return '- 只用' + n.name + '（' + n.self + '）說話，不夾中文；每行內容最後附上台灣繁體中文字幕，格式：【' + ((ch && ch.name) || '名字') + '】' + n.name + '原文 [[zh 中文字幕]]（字幕口語、保留語氣）';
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
  var keep = { pa: null, ea: null };   // 路由（重試）那裡拿不到後端的 pa／ea：存訊息時記下來
  function et0(e, A, pa, ea) {
    if (pa) { keep.pa = pa; keep.ea = ea; }
    if (!A || typeof A.content !== 'string' || A.sender === 'user' || A.sender === 'system' || !has(A.content)) return A;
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
    if (typeof t !== 'string' || !has(t)) return [t, i];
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
  /** IRA.push：整行只有字幕（或整行是括號包住的中文翻譯）→ 補到上一則，不另開泡泡 */
  function orphan(ira, t, sub, pa) {
    var z = '';
    if (!t && sub) z = sub;
    else if (t && !sub && ira && ira.lines && ira.lines.length) {   // 上一行可能還在排隊（打字延遲），用已收下的行數判斷
      var p = /^[（(]([^（）()]{1,200})[)）]$/.exec(t);
      if (p) {
        var ch = rowChar(ira.ctx, ira.sender), n = of(ch);
        if (n && n.test && !n.test.test(p[1])) z = p[1].trim();
      }
    }
    if (!z) return false;
    ira.chain = ira.chain.then(function () {
      var s = ira.out[ira.out.length - 1]; if (!s) return;
      var a = ira.latest.get(s.id) || s;
      if (a.meta && a.meta.sub) return;
      var r = pa(ira.ctx, a.id, a.content, Object.assign({}, a.meta || {}, { sub: z }));
      ira.out[ira.out.length - 1] = r; ira.latest.set(r.id, r);
    });
    return true;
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
    try {
      var cv = e.db.get('SELECT type, settings FROM conversations WHERE id = ?', m.conversationId);
      if (!cv || cv.type === 'story') return null;
      if (cv.type === 'direct' && (parse(cv.settings, {}).mode || 'chat') !== 'chat') return null;   // 小說／面對面：對白後面已經用括號附中文
    } catch (er) { return null; }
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
      if (!m || !need(e, m)) return;
      clearTimeout(timers[m.id]);
      timers[m.id] = setTimeout(function () { delete timers[m.id]; run(e, m.id, pa, ea); }, wait == null ? 6000 : wait);
    } catch (er) { /* 補字幕失敗不影響訊息 */ }
  }
  /** 一輪聊天說完：這一輪還沒有字幕的，馬上補 */
  function flush(e, list, pa, ea) {
    (list || []).forEach(function (m) { if (m && timers[m.id]) { clearTimeout(timers[m.id]); delete timers[m.id]; run(e, m.id, pa, ea); } });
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
  function wants(A) { return !!(A && !A.ywRaw && (A.nl && DEMO[A.nl] && /^(chat|call|proactive)$/.test(A.kind) || A.kind === 'group' && Array.isArray(A.members) && A.members.some(function (m) { return m && m.nl && DEMO[m.nl]; }))); }
  /** 示範回覆（mock 供應商的 generate 前面先問這裡） */
  function demo(gen, A, t) {
    var rnd = function () { return gen && typeof gen.rand === 'function' ? gen.rand() : Math.random(); };
    var pick = function (arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; };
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
  function mig(e, zA, sc) {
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

  var api = {
    LANGS: LANGS, ORDER: ORDER, MARK: MARK, norm: norm, of: of, code: code, has: has, cut: cut, strip: strip,
    rule: rule, zl: zl, grp: grp, subOf: subOf, pv: pv, txt: txt,
    et0: et0, pa0: pa0, more: more, orphan: orphan, need: need, et1: et1, flush: flush, retry: retry,
    wants: wants, demo: demo, topic: topic, mig: mig, open: open, _DEMO: DEMO
  };
  root.ywNL = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
