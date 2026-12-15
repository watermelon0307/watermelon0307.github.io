/* 角色創建的擴充（接在 create.js 後面載入，用 window.YWCreate 登記畫面與按鈕）
   1. 從 DeepSeek 匯入（view: ds）
      選 DeepSeek 匯出的 ZIP／conversations.json，或直接貼上聊天 → 挑一段對話 → AI 讀聊天、把 DeepSeek 扮演的角色整理成角色設定
      （做法參考「永生.skill」的分層側寫：核心性格、身分、說話方式＋原話範例、情緒邏輯、相處方式＋共同記憶）
      → 用詳細創建檢查或直接建立；建立時把最近的聊天記錄一起帶進新對話，TA 會接著聊下去（後端 POST /api/conversations/:id/history）
      讀檔、解析都在這台裝置上（os/doc-read.js、os/chat-import.js）；只有「讓 AI 整理」那一步會把節錄送給你設定的 AI 模型。
   2. 劇本（view: scripts／script／scimp）
      一份劇本＝世界觀＋你的身分＋登場角色＋開場＋劇情大綱／章節＋結局＋演出方式，存在這台裝置（localStorage「warmth.scripts」）。
      開始演出：建立一位「說書人」角色（不主動找你、不養成），由 TA 用旁白推進劇情並扮演劇中所有角色，在聊天裡跟你一起演。
      戀愛向劇本：登場角色都要填年齡且滿 18 歲才能開始（跟建角色同一套分級規則 rating.js）。
      匯入：餘溫匯出的劇本 JSON 直接讀；其他 JSON、PDF、Word、TXT 讀出文字後由 AI 整理成欄位，再讓你檢查。
   3. AI 創作助手（view: aiwiz）：寫一句靈感 → 生成角色卡（帶進詳細創建）或劇本（帶進劇本編輯）。 */
(function () {
  'use strict';
  var C = window.YWCreate;
  if (!C) return;
  var S = C.S, EXT = C.EXT, esc = C.esc, svg = C.svg, IC = C.IC, toast = C.toast, api = C.api, clip = C.clip, F = C.F, sec = C.sec;
  var main = C.main, foot = C.foot, RT = C.RT;
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var render = function () { C.render(); };
  var SKEY = 'warmth.scripts';
  var now = function () { return Date.now(); };
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  var day = function (t) { if (!t) return ''; var d = new Date(t); return d.getFullYear() + '/' + p2(d.getMonth() + 1) + '/' + p2(d.getDate()); };
  var ageNum = function (a) { var m = String(a == null ? '' : a).match(/\d{1,3}/); return m ? Number(m[0]) : null; };
  var arr = function (v, n, len) { return (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? v.split(/[、，,\n]/) : []).map(function (x) { return clip(String(x == null ? '' : x).trim(), len || 40); }).filter(Boolean).slice(0, n || 12); };
  var str = function (v, n) { return clip(typeof v === 'string' ? v.trim() : v == null ? '' : String(v), n || 400); };

  // ---------- AI ----------
  function ai(system, prompt, maxTokens) {
    return api('/api/ai/design', { body: { system: system, prompt: prompt, maxTokens: maxTokens || 3000, long: true, timeoutMs: 180000 } }).then(function (r) {
      var t = String((r && (r.text || r.partial)) || '');
      if (!t.trim()) throw new Error((r && r.error) || 'AI 沒有回覆');
      return t;
    });
  }
  function pickJSON(t) {
    t = String(t || '').replace(/```(?:json)?/gi, '');
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* 可能被截斷或有多餘的字 */ }
    try { return JSON.parse(t.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1')); } catch (e) { return null; }
  }
  function aiErr(e) {
    var m = e && e.message ? e.message : '';
    if (/mock|還沒有設定|沒有可用/.test(m)) return '要先在「AI 服務」設定好模型，AI 才能幫忙整理';
    // 服務商的錯誤（金鑰、額度、太頻繁…）說清楚是哪一種（外殼的 YWErr）
    var say = ''; try { var E = window.top && window.top.YWErr; say = E && E.say ? E.say(m) : ''; } catch (er) { say = ''; }
    if (say) return say;
    if (/API/.test(m)) return '要先在「AI 服務」設定好模型，AI 才能幫忙整理';
    return m || 'AI 沒有整理成功，再試一次';
  }

  // =========================================================
  // 1. 從 DeepSeek 匯入
  // =========================================================
  var DS_SYS = '你是人物側寫師，專門把「使用者和 AI（DeepSeek）的聊天記錄」整理成可以繼續聊下去的角色設定。\n' +
    '先判斷：使用者是不是請 DeepSeek 扮演某個角色（角色扮演、乙女、陪伴、小說接龍都算）。\n' +
    '- 是：整理的是「DeepSeek 扮演的那個角色」，不是 DeepSeek 本身。設定通常寫在開頭幾則（使用者的要求、角色卡），之後的對話裡也會補充。\n' +
    '- 不是（只是一般問答）：把 DeepSeek 在這段對話裡的說話方式整理成一位「聊得來的 AI 朋友」，isRoleplay 填 false，name 留空。\n' +
    '原則：\n' +
    '- 只根據記錄裡看得到的寫；看不出來的留空字串，不要編。年齡只有記錄裡明確寫了才填數字。\n' +
    '- 寫行為，不寫評語：與其寫「很溫柔」，不如寫「你難過時他會先問怎麼了，再把外套披到你身上」。\n' +
    '- 說話方式要具體到可以模仿：句長、語氣詞、口頭禪、怎麼稱呼使用者、會不會寫括號或星號動作、敘事人稱。\n' +
    '- examples 用記錄裡的原話（使用者說的 q → 角色回的 a），3–5 組。\n' +
    '- memories：兩人之間發生過的重要事情或事實（例如「第一次見面是在雨夜的警局」），最多 12 條，一條一句。\n' +
    '- now：故事最後進行到哪裡、兩人現在的關係和情境，2–3 句，讓接下來能無縫接上。\n' +
    '- opening：如果現在接著聊，角色傳給使用者的下一句（用角色的語氣，接在最後的劇情之後，不要重複最後一句）。\n' +
    '- rules：使用者明確要求角色遵守的規則（例如「不要替我說話」「每次回覆 200 字左右」），最多 6 條。\n' +
    '- distilled：用 markdown 分五層寫完整人設——Layer 0 核心性格（最高優先、不可違背的行為規則）／Layer 1 身分與背景／Layer 2 表達風格（附原話範例）／Layer 3 情緒邏輯／Layer 4 和使用者的相處方式。600–1500 字。\n' +
    '- 說明文字用繁體中文；名字、口頭禪、原話照記錄原文，不要改字。\n' +
    '只輸出 JSON，不要其他文字：\n' +
    '{"isRoleplay":true,"name":"","gender":"男|女|其他|","age":"","occupation":"","persona":"一段為人描述（100–250 字）","appearance":"","background":"","world":"故事舞台／世界觀","relation":"和使用者是什麼關係（一句）","callUser":"怎麼稱呼使用者","catchphrases":[],"tags":["最多 5 個性格詞"],"likes":[],"dislikes":[],"examples":[{"q":"","a":""}],"memories":[],"now":"","opening":"","rules":[],"distilled":"markdown"}';

  // 復原只保存來源摘要、帶入筆數與階段。自願暫存的 AI 整理結果只在同帳號的分頁讀取。
  var W = window.WOS, dsStore = W && W.draftStore && W.draftStore('chat-import', 2048);
  var dsOrigins = new WeakMap();
  function dsOwner() { return W && W.draftOwner ? W.draftOwner() : ''; }
  function dsRaw() { return dsStore ? dsStore.get('current') : ''; }
  function dsCacheKey() { return 'yw.dsReview.' + JSON.stringify(dsOwner()); }
  function dsRead(raw) {
    if (!raw) return null;
    try {
      var r = JSON.parse(raw), j = r.job;
      if (j.v === 1 && C.batchCheck(JSON.stringify(j)) === r.check &&
          typeof j.digest === 'string' && /^(?:[0-9a-f]{64}|local-\d+-[0-9a-f]{1,8})$/.test(j.digest) &&
          ['sent','review','basic','creating','partial'].includes(j.phase) &&
          Number.isFinite(j.time) && [0,30,80,150,200].includes(j.keep)) return j;
    } catch (_) {}
    return { damaged:true };
  }
  function dsSame(ref) {
    return !!ref && ref.owner === dsOwner() && ref.raw === dsRaw();
  }
  function dsSave(ref, phase) {
    if (!dsStore || !dsSame(ref)) return false;
    var job = { v:1, digest:ref.digest, keep:ref.keep, phase:phase, time:Date.now(), draft:ref.draft };
    var raw = phase ? JSON.stringify({ job:job, check:C.batchCheck(JSON.stringify(job)) }) : '';
    if (!dsStore.saveNow('current', raw)) return false;
    ref.raw = raw;
    return true;
  }
  function dsDropCache() {
    try { sessionStorage.removeItem(dsCacheKey()); } catch (_) {}
  }
  function dsCache(ref, data) {
    try {
      var payload = JSON.stringify(data, function (_, value) {
        if (typeof value !== 'string') return value;
        var checked = window.parent.ywMind.pm.secrets(value);
        return checked.hard === false && typeof checked.clean === 'string' ? checked.clean : '';
      });
      if (payload.length > 64000) return false;
      var raw = JSON.stringify({ data:payload, check:C.batchCheck(ref.owner + ref.raw + payload) });
      sessionStorage.setItem(dsCacheKey(), raw);
      return sessionStorage.getItem(dsCacheKey()) === raw;
    } catch (_) { return false; }
  }
  function dsCached(ref) {
    try {
      var r = JSON.parse(sessionStorage.getItem(dsCacheKey()));
      if (r && typeof r.data === 'string' && r.check === C.batchCheck(ref.owner + ref.raw + r.data)) return JSON.parse(r.data);
    } catch (_) {}
    return null;
  }
  function dsLocked(j) { return j && (j.damaged || j.phase === 'creating' || j.phase === 'partial'); }
  function dsPanel(X) {
    var raw = dsRaw(), j = dsRead(raw);
    X.seen = raw;
    if (!j) return '';
    var status = j.damaged ? '進度校驗失敗，無法安全接續。' :
      j.phase === 'creating' ? '建立請求已送出，結果未確認。請先檢查角色、記憶與聊天記錄。' :
      j.phase === 'partial' ? '角色已建立。部分記憶或聊天記錄待核對，請勿重建角色。' :
      j.phase === 'review' ? '上次已收到 AI 整理結果，尚未建立角色。' :
      j.phase === 'basic' ? '上次先使用了基本設定。' : '上次 AI 請求結果未確認，重送可能再次計費。';
    return '<div class="cr-card" data-ds-restore>' + sec('未完成的 DeepSeek 匯入') +
      '<p class="cr-warn">' + status + '</p>' +
      (dsLocked(j) ? '' : '<p class="cr-hint">請選回相同聊天和說話人。上次選擇帶入 ' + j.keep + ' 則。接續會用本分頁暫存的結果，沒有暫存時可從原文重建基本設定。</p>' +
        (X.step === 'conf' ? '<button type="button" class="cr-btn p" data-act="dsresume">接續整理，不呼叫 AI</button>' : '')) +
      '<button type="button" class="cr-btn" data-act="dsforget">清除進度，保留角色</button></div>';
  }
  function dsConfirm(X) {
    var j = dsRead(dsRaw());
    X.keep = X.conv ? (j && !dsLocked(j) ? j.keep : 80) : 0;
    X.step = 'conf'; render();
  }
  EXT.beforeImportCreate = function (d) {
    var ref = dsOrigins.get(d);
    if (!ref && d.imported && d.id && (d.historySource === 'paste' || d.historySource === 'deepseek')) {
      var raw = dsRaw(), j = dsRead(raw);
      if (j && j.draft === d.id) {
        ref = { owner:dsOwner(), raw:raw, draft:j.draft, digest:j.digest, keep:j.keep };
        dsOrigins.set(d, ref);
      }
    }
    if (!ref) return true;
    if (!dsSame(ref) || dsLocked(dsRead(ref.raw)) || !dsSave(ref, 'creating')) {
      toast('建立狀態待核對，請先檢查角色與匯入進度');
      return false;
    }
    dsDropCache();
    return true;
  };
  EXT.afterImportCreate = function (d, x, failed) {
    var ref = dsOrigins.get(d);
    if (!ref) return;
    var missing = failed || x.histErr || (d.history && d.history.length && !x.hist);
    if (!dsSave(ref, missing ? 'partial' : '')) toast('角色已建立，進度未能更新，請勿重送');
  };

  function dsState() { return S.ds || (S.ds = { owner:dsOwner(), step: 'pick', convs: [], q: '', sel: -1, paste: '', speakers: [], me: '', name: '', keep: 80, conv: null, d: null, note: '' }); }
  function dsReset() { S.ds = null; dsState(); }

  function renderDs() {
    var X = dsState(), h = '';
    C.topBar(C.backBtn(X.step === 'pick' ? '回到入口' : '上一步'), '從 DeepSeek 匯入', 'DEEPSEEK', '');
    if (X.step === 'pick') {
      h = '<div class="cr-step-h"><h2>把 DeepSeek 裡的 TA 帶過來</h2><p>選 DeepSeek 匯出的聊天記錄，AI 會讀你們的對話，整理出 TA 的性格、說話方式和你們之間的回憶；最近的聊天也會一起帶進來，接著聊。</p></div>' +
        '<button type="button" class="cr-drop" data-act="dsfile" style="width:100%"' + (S.busy === 'ds' ? ' disabled' : '') + '>' + (S.busy === 'ds' ? '<span class="spin"></span><b>讀取中…</b>' : svg(IC.file) + '<b>選擇匯出檔</b><small>DeepSeek 匯出的 .zip · conversations.json · 也可以選聊天的 .txt</small>') + '</button>' +
        '<div class="cr-card" style="margin-top:12px">' + sec('怎麼從 DeepSeek 匯出') +
        '<ol class="cr-steps"><li>打開 DeepSeek 網頁版（chat.deepseek.com）並登入</li><li>左下角頭像 → 設定 → 資料管理（Data）→ 匯出資料</li><li>下載好的 ZIP 不用解壓縮，直接在上面選它</li></ol>' +
        '<p class="cr-hint">檔案只在這台裝置上讀；之後「讓 AI 整理」時，才會把挑出來的那段對話節錄送給你設定的 AI 模型。</p></div>' +
        '<div class="cr-card">' + F('或直接貼上聊天', '<textarea class="cr-in" data-x="ds.paste" rows="7" placeholder="我：今天好累\n沈硯：*揉了揉你的頭* 辛苦了。要不要吃宵夜？\n我：要！\n（一行一個人開頭；沒有人名的整段設定也可以）">' + esc(X.paste) + '</textarea>') +
        '<button type="button" class="cr-btn" style="width:100%;margin-top:10px" data-act="dspaste">讀這段聊天</button></div>';
    } else if (X.step === 'list') {
      var q = X.q.trim().toLowerCase(), L = X.convs.map(function (c, i) { return { c: c, i: i }; }).filter(function (x) {
        if (!q) return true;
        return x.c.title.toLowerCase().indexOf(q) >= 0 || x.c.messages.slice(0, 3).some(function (m) { return m.text.toLowerCase().indexOf(q) >= 0; });
      });
      h = '<div class="cr-step-h"><h2>要帶哪一段對話？</h2><p>找到你和 TA 聊天的那一段（共 ' + X.convs.length + ' 段，最近的在最上面）。</p></div>' +
        '<input class="cr-in" data-x="ds.q" value="' + esc(X.q) + '" placeholder="搜尋標題或開頭的內容" style="margin-bottom:4px">' +
        (L.length ? L.slice(0, 200).map(function (x) {
          var c = x.c, first = (c.messages[0] || {}).text || '';
          return '<button type="button" class="cr-pick" data-act="dspick" data-i="' + x.i + '"><span class="tx"><b>' + esc(c.title) + '</b><small>' + esc(clip(first.replace(/\s+/g, ' '), 60)) + '</small></span><span class="n">' + c.messages.length + ' 則<br>' + esc(day(c.updated || c.at)) + '</span></button>';
        }).join('') + (L.length > 200 ? '<p class="cr-hint">只列出前 200 段，用搜尋找找看。</p>' : '') : '<p class="cr-empty">找不到符合的對話。</p>');
    } else if (X.step === 'who') {
      h = '<div class="cr-step-h"><h2>哪一個是你？</h2><p>讀到 ' + X.speakers.length + ' 個人在說話，選你自己，其他人就是要帶過來的 TA。</p></div><div class="cr-card">' +
        X.speakers.map(function (s) { return '<button type="button" class="cr-pick" data-act="dsme" data-v="' + esc(s.name) + '" aria-pressed="' + (X.me === s.name) + '"><span class="tx"><b>' + esc(s.name) + '</b><small>說了 ' + s.count + ' 次</small></span><span class="n">' + (X.me === s.name ? '這是我' : '') + '</span></button>'; }).join('') +
        '<button type="button" class="cr-btn p" style="width:100%;margin-top:12px" data-act="dsmeok"' + (X.me ? '' : ' disabled') + '>下一步</button></div>';
    } else if (X.step === 'conf') {
      var c = X.conv, n = c ? c.messages.length : 0;
      h = '<div class="cr-step-h"><h2>' + esc(c ? c.title : '貼上的設定') + '</h2><p>' + (n ? '共 ' + n + ' 則訊息。' : '這段文字裡沒有對話，AI 會把它當成角色設定來整理。') + '</p></div>' +
        (c && n ? '<div class="cr-card">' + sec('對話預覽') + '<div class="cr-quote">' + esc(c.messages.slice(0, 4).map(function (m) { return (m.role === 'user' ? '你' : 'TA') + '：' + clip(m.text.replace(/\n+/g, ' '), 80); }).join('\n')) + '</div></div>' : '') +
        '<div class="cr-card">' + F('TA 叫什麼名字', '<input class="cr-in" data-x="ds.name" value="' + esc(X.name) + '" placeholder="不填就讓 AI 從聊天裡找" maxlength="40">') +
        (n ? F('帶進新對話的聊天記錄', '<select class="cr-in" data-x="ds.keep">' + [[0, '不帶，只整理角色'], [30, '最近 30 則'], [80, '最近 80 則'], [150, '最近 150 則'], [200, '最近 200 則（最多）']].map(function (o) { return '<option value="' + o[0] + '"' + (X.keep === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>', { hint: '帶進來的記錄會排在新對話的最前面，接著由 TA 繼續聊。' }) : '') +
        '<p class="cr-hint">送出前會在此分頁保存匯入進度。開啟跨分頁草稿後，進度會留在本機。進度不含原文。</p>' +
        '<label class="cr-hint"><input type="checkbox" data-ds-cache> 在此分頁暫存 AI 整理結果，可能含對話節錄。共用裝置請勿勾選。</label>' +
        '<button type="button" class="cr-btn ai" style="width:100%;margin-top:12px" data-act="dsgo"' + (S.busy === 'dsai' ? ' disabled' : '') + '>' + (S.busy === 'dsai' ? '<span class="spin"></span>AI 正在讀你們的聊天…（長的對話要一兩分鐘）' : svg(IC.spark) + 'AI 讀聊天、整理角色') + '</button>' +
        '<p class="cr-hint">會送給 AI 的是這段對話的節錄（開頭的設定＋中段抽樣＋最近的對話），不會送出其他對話。</p></div>';
    } else if (X.step === 'done' && X.d) {
      var d = X.d, wantsRom = RT.wantsRomance ? RT.wantsRomance({ relText: d.relText }) : false, needAge = wantsRom && (ageNum(d.age) === null || ageNum(d.age) < 18);
      h = '<div class="cr-step-h"><h2>整理好了</h2><p>' + esc(X.note) + '</p></div><div class="cr-card">' +
        '<div class="cr-pc"><span class="av"><span class="mono">' + C.mono(d.name) + '</span></span><span style="flex:1;min-width:0"><b>' + esc(d.name || '（還沒有名字）') + '</b><small>' + esc([d.gender !== '未設定' && d.gender, d.age && d.age + ' 歲', d.occupation].filter(Boolean).join(' · ')) + '</small></span></div>' +
        (d.intro ? '<p style="margin:10px 2px 0;font-size:13px;line-height:20px;color:#D5DDF5">' + esc(clip(d.intro, 200)) + '</p>' : '') +
        (d.relText ? '<p class="cr-hint">關係：' + esc(d.relText) + '</p>' : '') +
        C.historyPreview(d) +
        (d.memories.filter(Boolean).length ? '<p class="cr-hint">記住的事：' + esc(d.memories.filter(Boolean).slice(0, 3).join('／')) + (d.memories.filter(Boolean).length > 3 ? '…' : '') + '</p>' : '') +
        (needAge ? '<p class="cr-warn">這是戀愛向的關係：要在「基本資料」填 TA 的年齡（滿 18 歲）才能建立。</p>' : !d.name ? '<p class="cr-warn">幫 TA 取個名字再建立。</p>' : '') +
        '<p class="cr-hint">直接建立為私人角色。進入詳細創建後，設定與選取的記錄會存入這台裝置的角色草稿。</p>' +
        '<div class="cr-acts"><button type="button" class="cr-btn" data-act="dsedit">用詳細創建檢查</button><button type="button" class="cr-btn p" data-act="dscreate"' + (needAge || !d.name ? ' disabled' : '') + '>直接建立</button></div></div>';
    }
    if (X.step === 'pick' || X.step === 'conf') h = dsPanel(X) + h;
    main.innerHTML = '<div>' + h + '</div>';
    if (S.busy || dsLocked(dsRead(X.seen))) {
      main.querySelectorAll(S.busy ? 'button,input,textarea,select' : '[data-act="dsgo"]').forEach(function (el) { el.disabled = true; });
    }
    foot.innerHTML = '';
  }

  function dsLoaded(r) {
    var X = dsState();
    if (r.kind === 'json') {
      X.convs = r.conversations;
      if (X.convs.length === 1) { pickConv(0); return; }
      X.step = 'list'; X.q = ''; render(); return;
    }
    readPaste(r.text);
  }
  function readPaste(t) {
    var X = dsState(), CI = window.YWChatImport;
    t = String(t || '').trim();
    if (!t) { toast('先貼上聊天內容'); return; }
    if (/^\s*[{[]/.test(t)) { var j = null; try { j = JSON.parse(t); } catch (e) { j = null; } if (j) { var cs = CI.fromJSON(j); if (cs.length) { dsLoaded({ kind: 'json', conversations: cs }); return; } } }
    var p = CI.fromText(t);
    X.raw = p.raw;
    if (!p.speakers.length) { X.conv = null; X.parsed = null; dsConfirm(X); return; }
    X.parsed = p; X.speakers = p.speakers; X.me = CI.guessMe(p.speakers) || '';
    X.step = 'who'; render();
  }
  function pickConv(i) {
    var X = dsState(), c = X.convs[i];
    if (!c) return;
    X.sel = i; X.conv = c; X.name = ''; dsConfirm(X);
  }
  async function dsDistill(resume) {
    var X = dsState(), CI = window.YWChatImport, c = X.conv;
    if (S.busy) return;
    var prompt, safe = null, changed = false;
    try {
      var scan = window.parent.ywMind.pm.secrets;
      function clean(text) {
        var result = scan(String(text || ''));
        if (result.hard) { changed = true; return ''; }
        if (result.clean !== text) changed = true;
        return result.clean;
      }
      var name = X.name.trim();
      if (name && clean(name) !== name) return toast('角色名稱含敏感資料，請修改後再試');
      if (c) {
        safe = { messages: [], title: clean(c.title || ''), model: clean(c.model || '') };
        c.messages.forEach(function (m) {
          var text = clean(m.text);
          if (text.trim()) safe.messages.push({ role: m.role, text: text });
        });
        if (!safe.messages.length) return toast('沒有可安全整理的聊天，未送出');
      }
      var excerpt = safe ? CI.excerpt(safe, { me: '我', ai: name || clean(c.names && c.names[0] || '') || 'TA', limit: 24000 }) : clip(clean(X.raw || ''), 24000);
      if (!excerpt.trim()) return toast('沒有可安全整理的內容，未送出');
      prompt = (safe ? '對話標題：' + safe.title + '\n共 ' + safe.messages.length + ' 則訊息' + (safe.model ? '（模型：' + safe.model + '）' : '') + '\n' : '這是一段沒有對話格式的角色設定或文字：\n') +
        (name ? '使用者說這個角色叫：' + name + '\n' : '') + '\n' + excerpt;
      var check = scan(prompt);
      if (check.hard) return toast('節錄含敏感內容，未送出');
      if (!resume && (changed || check.clean !== prompt) && !confirm('已略過或遮蔽偵測到的敏感內容。要將處理後的節錄送給 AI 整理嗎？')) return;
      prompt = check.clean;
    } catch (err) { return toast('無法檢查聊天內容，未送出'); }
    var ref = { owner:X.owner, raw:X.seen, keep:X.keep };
    var j = dsRead(ref.raw), cache = !!$('[data-ds-cache]:checked');
    if (!dsSame(ref) || dsLocked(j) || (resume && !j)) return toast('進度已變動或待核對，請重新進入匯入頁');
    function active() { return S.ds === X && X.owner === dsOwner() && S.view === 'ds' && X.step === 'conf'; }
    function ready(data, note) {
      X.d = dsDraft(data, c, safe);
      X.ref = ref; X.note = note; X.step = 'done';
    }
    S.busy = 'dsai'; render();
    try {
      ref.digest = await C.batchDigest(c || { raw:X.raw });
      if (!active() || !dsSame(ref)) return toast('帳號或進度已變動，請重新核對');
      if (j && j.digest !== ref.digest) return toast('和上次的來源不同，請選回同一段聊天，或先清除舊進度');
      if (resume) {
        var cached = j.phase === 'review' && dsCached(ref);
        if (!cached && !confirm('找不到可用的分頁暫存。要用原始內容重建基本設定嗎？不會呼叫 AI。')) return;
        ready(cached || (c ? {} : { background:excerpt }), cached ? '已讀取本分頁的整理結果，請核對名稱和記錄。' : '已從原文重建基本設定，請在詳細創建補完。');
        return;
      }
      if (j && !confirm('此段內容已有匯入進度。要重新送給 AI 整理並取代上次結果嗎？可能再次計費。')) return;
      if (!dsSave(ref, 'sent')) return toast('無法保存進度，未送出。請檢查空間及其他分頁。');
      dsDropCache();
      var data;
      try {
        data = pickJSON(await ai(DS_SYS, prompt, 5000));
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('AI 回覆不完整');
      } catch (e) {
        if (!active() || !dsSame(ref)) return;
        toast(aiErr(e));
        if (c) {
          var saved = dsSave(ref, 'basic');
          ready({}, 'AI 整理未確認，先用原話建立基本設定。' + (saved ? '' : '進度未更新，請保留分頁。'));
        }
        return;
      }
      if (!active() || !dsSame(ref)) return toast('帳號或進度已變動，未套用整理結果');
      var note = (data.isRoleplay === false ? '這段比較像一般問答，已依說話方式整理。' : '已從' + (c ? ' ' + c.messages.length + ' 則聊天' : '貼上的設定') + '整理出 TA。') + '可以先用詳細創建檢查。';
      if (!dsSave(ref, 'review')) note += '進度未更新，請保留分頁。';
      else if (cache) note += dsCache(ref, data) ? '整理結果已暫存在這個分頁。' : '無法暫存整理結果，請保留分頁。';
      ready(data, note);
    } catch (_) { toast('無法核對匯入進度，請先檢查已送出的請求。'); }
    finally {
      if (S.busy === 'dsai') S.busy = '';
      if (S.ds === X && X.owner !== dsOwner()) dsReset();
      render();
    }
  }
  function dsDraft(j, c, safe) {
    var X = dsState(), d = C.blank();
    d.mode = 'adv'; d.sec = 'basic'; d.imported = true; d.pub = false;
    d.name = str(X.name || j.name, 40);
    d.gender = /女/.test(j.gender || '') ? '女' : /男/.test(j.gender || '') ? '男' : j.gender ? '其他' : '未設定';
    d.age = ageNum(j.age) !== null ? String(ageNum(j.age)) : '';
    d.occupation = str(j.occupation, 60);
    d.intro = str(j.persona, 800);
    d.appearance = str(j.appearance, 400);
    d.background = [str(j.background, 900), j.now && '故事進行到：' + str(j.now, 300)].filter(Boolean).join('\n');
    d.worldNote = str(j.world, 600); if (d.worldNote) d.world = 'custom';
    d.tags = arr(j.tags, C.TAG_MAX || 10, 8);
    d.interests = arr(j.likes, 12, 20); d.dislikes = arr(j.dislikes, 12, 20);
    d.catchphrases = arr(j.catchphrases, 3, 20);
    d.callUser = str(j.callUser, 20);
    d.opening = str(j.opening, 300);
    if (j.relation) { d.rel = 'custom'; d.relText = str(j.relation, 60); }
    d.examples = (Array.isArray(j.examples) ? j.examples : []).filter(function (x) { return x && x.q && x.a; }).slice(0, 5).map(function (x) { return { ctx: '', q: str(x.q, 120), a: str(x.a, 240), bad: false }; });
    d.memories = arr(j.memories, 12, 200); if (!d.memories.length) d.memories = [''];
    d.rules = arr(j.rules, 6, 300);
    d.distilled = typeof j.distilled === 'string' ? j.distilled.trim().slice(0, 8000) : '';
    var aiMsgs = safe ? safe.messages.filter(function (m) { return m.role === 'ai'; }) : [];
    var avg = aiMsgs.length ? aiMsgs.reduce(function (n, m) { return n + m.text.length; }, 0) / aiMsgs.length : 0;
    d.length = avg > 160 ? 'long' : avg > 50 ? 'medium' : 'short';
    if (avg > 160) d.msgForm = '單則';
    if (!d.distilled && aiMsgs.length) {   // 沒有 AI 時：至少留下 TA 的原話，讓說話方式接得上
      d.distilled = '## 說話方式（從 DeepSeek 聊天記錄節錄的原話）\n' + aiMsgs.slice(-8).map(function (m) { return '> ' + clip(m.text.replace(/\n+/g, ' '), 200); }).join('\n');
    }
    var keep = c ? Math.min(200, X.keep || 0) : 0;
    d.history = keep ? c.messages.slice(-keep).map(function (m) { return { from: m.role === 'user' ? 'user' : 'char', text: m.text, at: m.at || 0 }; }) : [];
    d.historySource = c && c.source === 'paste' ? 'paste' : 'deepseek';
    d.historyNote = '— 以上是從 ' + (c && c.source === 'paste' ? '貼上的聊天' : 'DeepSeek') + ' 帶過來的聊天記錄，接下來由 TA 接著聊 —';
    return d;
  }

  // =========================================================
  // 2. 劇本
  // =========================================================
  function scripts() { var L = C.lsGet(SKEY, []); return Array.isArray(L) ? L : []; }
  function saveScripts(L) { if (!C.lsSet(SKEY, L.slice(0, 60))) toast('這台裝置的空間不夠，劇本沒有存起來'); }
  function blankScript() {
    return { app: 'warmth', kind: 'script', v: 1, id: 's' + now().toString(36) + Math.random().toString(36).slice(2, 6), title: '', cover: '', tags: [], rating: 'all', intro: '', world: '', you: '',
      cast: [{ name: '', gender: '', age: '', role: '', persona: '', relation: '' }], opening: '', outline: '', chapters: [], endings: '', pov: 'second', len: 'medium', choices: true, rules: '', at: now(), up: now(), playConv: '', narrator: '' };
  }
  function normScript(x) {
    var b = blankScript(), s = Object.assign(b, x || {});
    s.tags = arr(s.tags, 6, 10);
    s.cast = (Array.isArray(s.cast) ? s.cast : []).filter(function (c) { return c && typeof c === 'object'; }).slice(0, 8).map(function (c) {
      return { name: str(c.name, 30), gender: str(c.gender, 6), age: str(c.age, 10), role: str(c.role || c.identity || c.occupation, 60), persona: str(c.persona || c.personality || c.description, 600), relation: str(c.relation, 80) };
    });
    if (!s.cast.length) s.cast = [{ name: '', gender: '', age: '', role: '', persona: '', relation: '' }];
    s.chapters = (Array.isArray(s.chapters) ? s.chapters : []).filter(Boolean).slice(0, 12).map(function (c) { return typeof c === 'string' ? { title: str(c, 40), goal: '' } : { title: str(c.title, 40), goal: str(c.goal || c.summary, 300) }; });
    ['title', 'intro', 'world', 'you', 'opening', 'outline', 'endings', 'rules'].forEach(function (k) { s[k] = typeof s[k] === 'string' ? s[k] : s[k] == null ? '' : String(s[k]); });
    s.title = clip(s.title, 40);
    s.rating = s.rating === 'romance' ? 'romance' : 'all';
    s.pov = s.pov === 'third' ? 'third' : 'second';
    s.len = /^(short|medium|long)$/.test(s.len) ? s.len : 'medium';
    s.choices = s.choices !== false;
    return s;
  }
  function getScript(id) { return scripts().filter(function (x) { return x && x.id === id; })[0] || null; }
  function putScript(sc, quiet) {
    sc.up = now();
    var L = scripts().filter(function (x) { return x && x.id !== sc.id; }); L.unshift(sc); saveScripts(L);
    if (!quiet) toast('劇本存好了');
    // 正在玩的劇本：設定改了也同步給說書人
    if (sc.narrator) api('/api/characters/' + encodeURIComponent(sc.narrator), { method: 'PUT', body: { data: { systemExtra: scriptPrompt(sc), opening: sc.opening } } }).catch(function () { /* 說書人可能被刪了 */ });
  }
  function castRomanceBlock(sc) {
    if (sc.rating !== 'romance') return '';
    var named = sc.cast.filter(function (c) { return c.name.trim(); });
    if (!named.length) return '戀愛向劇本至少要有一位登場角色';
    var bad = named.filter(function (c) { var n = ageNum(c.age); return n === null || n < 18; });
    return bad.length ? '戀愛向劇本的登場角色都要填年齡、而且滿 18 歲：' + bad.map(function (c) { return c.name; }).join('、') : '';
  }
  function scriptPrompt(sc) {
    var cast = sc.cast.filter(function (c) { return c.name.trim(); });
    var L = ['【互動劇本】《' + sc.title + '》', (sc.tags.length ? '類型：' + sc.tags.join('、') + '；' : '') + '分級：' + (sc.rating === 'romance' ? '戀愛向（劇中所有角色都已成年）' : '全年齡')];
    if (sc.intro.trim()) L.push('簡介：' + sc.intro.trim());
    if (sc.world.trim()) L.push('## 世界觀與舞台\n' + sc.world.trim());
    L.push('## 玩家（「你」）\n' + (sc.you.trim() || '由玩家自己決定身分。'));
    if (cast.length) L.push('## 登場角色（都由你扮演）\n' + cast.map(function (c) { return '- ' + c.name + '（' + [c.gender, c.age && c.age + ' 歲', c.role].filter(Boolean).join('，') + '）：' + c.persona + (c.relation ? '。和玩家：' + c.relation : ''); }).join('\n'));
    if (sc.outline.trim()) L.push('## 劇情大綱\n' + sc.outline.trim());
    if (sc.chapters.length) L.push('## 章節\n' + sc.chapters.map(function (c, i) { return (i + 1) + '. ' + c.title + (c.goal ? '：' + c.goal : ''); }).join('\n'));
    if (sc.endings.trim()) L.push('## 結局\n' + sc.endings.trim());
    var len = { short: '100–200', medium: '200–400', long: '400–700' }[sc.len];
    var R = ['你是這個互動劇本的說書人：用旁白推動劇情，並扮演劇中所有角色（玩家扮演的「你」除外）。',
      sc.pov === 'third' ? '旁白用第三人稱，玩家的角色也用第三人稱描寫。' : '旁白用第二人稱「你」描寫玩家看到、聽到的事。',
      '角色台詞寫成「名字：「……」」或直接用引號；動作和環境寫在旁白裡。',
      '絕對不要替玩家說話、做決定或描寫玩家的內心想法；把選擇留給玩家。',
      '照劇情大綱和章節推進，但跟著玩家的選擇自然改變；每段停在需要玩家回應的地方。',
      sc.choices ? '每段最後列 2–3 個可以選的行動（①②③），玩家也可以自己打別的。' : '不用列選項，讓玩家自由回應。',
      '每段約 ' + len + ' 字。角色的性格和說話方式要前後一致，不要跳出劇本解釋設定或規則。',
      '玩家輸入「（OOC：…）」時是跟你這個說書人說話，照做後回到劇情。'];
    if (sc.rules.trim()) R.push('作者的規則（最高優先）：' + sc.rules.trim());
    L.push('## 演出方式\n' + R.map(function (r) { return '- ' + r; }).join('\n'));
    return L.join('\n\n').slice(0, 19000);
  }
  function playScript(sc) {
    if (!sc.title.trim()) { toast('先幫劇本取個名字'); return; }
    if (!sc.opening.trim() && !sc.outline.trim()) { toast('至少寫一段開場或劇情大綱'); return; }
    var why = castRomanceBlock(sc); if (why) { toast(why); return; }
    var romance = sc.rating === 'romance', ages = sc.cast.map(function (c) { return ageNum(c.age); }).filter(function (n) { return n !== null; });
    var minAge = ages.length ? Math.min.apply(null, ages) : null;
    var data = {
      relation: romance ? '戀人未滿（互動劇本：說書人扮演劇中角色）' : '互動劇本的說書人',
      age: romance && minAge !== null ? String(minAge) : undefined,
      occupation: '互動劇本說書人',
      persona: '你是互動劇本《' + sc.title + '》的說書人兼演員：用旁白推動劇情，並扮演劇中所有角色。',
      background: sc.intro.trim(),
      speech: { catchphrases: [], emojis: [], length: sc.len === 'short' ? 'medium' : 'long', callUser: '你', notes: '說書人：旁白＋角色台詞，一次寫一整段' },
      opening: sc.opening.trim(),
      proactiveOff: true, proactiveDailyCap: 0, activeness: 0,
      growth: { enabled: false, track: romance ? 'romance' : 'bond' },
      rating: RT.stamp({ romance: romance, age: romance ? minAge : null }),
      emotion: { showMood: false },
      systemExtra: scriptPrompt(sc)
    };
    Object.keys(data).forEach(function (k) { if (data[k] === undefined) delete data[k]; });
    S.busy = 'play'; render();
    api('/api/characters', { body: { name: clip('《' + sc.title.trim() + '》', 40), kind: 'custom', avatar: sc.cover || null, data: data } }).then(function (r) {
      var ch = r && r.character, conv = r && r.conversationId;
      if (!ch || !conv) throw new Error('劇本沒有開始成功');
      sc.narrator = ch.id; sc.playConv = conv; putScript(sc, true);
      S.busy = ''; C.openChat(conv);
    }).catch(function (e) { S.busy = ''; render(); toast(e && e.message ? e.message : '劇本沒有開始成功'); });
  }

  // ----- 我的劇本 -----
  function renderScripts() {
    var L = scripts();
    C.topBar(C.backBtn('回到入口'), '我的劇本', 'SCRIPTS', '');
    var h = '<div class="cr-acts" style="margin:4px 0 16px"><button type="button" class="cr-btn p" data-act="scnew">' + svg(IC.plus) + '新建劇本</button><button type="button" class="cr-btn" data-act="scimp">' + svg(IC.up) + '匯入</button><button type="button" class="cr-btn ai" data-act="aiwiz" data-v="script">' + svg(IC.spark) + 'AI 生成</button></div>';
    h += L.length ? L.map(function (x) {
      var s = normScript(x), cast = s.cast.filter(function (c) { return c.name; }).map(function (c) { return c.name; });
      return '<div class="cr-card"><div class="cr-pc"><span class="av" data-img="' + esc(s.cover) + '"><span class="mono">' + C.mono(s.title) + '</span></span><span style="flex:1;min-width:0"><b>' + esc(s.title || '（未命名劇本）') + '</b><small>' + esc([s.rating === 'romance' ? '戀愛向 18+' : '全年齡', s.tags.slice(0, 3).join('・'), cast.length ? cast.slice(0, 3).join('、') + (cast.length > 3 ? '…' : '') : ''].filter(Boolean).join(' · ')) + '</small></span></div>' +
        (s.intro ? '<p class="cr-hint" style="margin-top:8px">' + esc(clip(s.intro, 90)) + '</p>' : '') +
        '<div class="cr-acts">' + (s.playConv ? '<button type="button" class="cr-btn p" data-act="scgo" data-id="' + esc(s.id) + '">繼續</button><button type="button" class="cr-btn" data-act="scplay" data-id="' + esc(s.id) + '">重新開始</button>' : '<button type="button" class="cr-btn p" data-act="scplay" data-id="' + esc(s.id) + '"' + (S.busy === 'play' ? ' disabled' : '') + '>開始演出</button>') +
        '<button type="button" class="cr-btn" data-act="scedit" data-id="' + esc(s.id) + '">編輯</button><button type="button" class="cr-btn" data-act="scexp" data-id="' + esc(s.id) + '" aria-label="匯出 ' + esc(s.title) + '">匯出</button><button type="button" class="cr-btn" data-act="scdel" data-id="' + esc(s.id) + '" aria-label="刪除 ' + esc(s.title) + '">' + svg(IC.trash) + '</button></div></div>';
    }).join('') : '<p class="cr-empty">還沒有劇本。新建一份、匯入，或讓 AI 從一個靈感生成。</p>';
    main.innerHTML = '<div>' + h + '</div>';
    foot.innerHTML = '';
  }

  // ----- 劇本編輯 -----
  function fld(path, ph, o) {
    o = o || {}; var v = getP(path);
    if (o.rows) return '<textarea class="cr-in" data-x="sc.' + path + '" rows="' + o.rows + '" placeholder="' + esc(ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + '>' + esc(v) + '</textarea>';
    return '<input class="cr-in" data-x="sc.' + path + '" value="' + esc(v) + '" placeholder="' + esc(ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.mode ? ' inputmode="' + o.mode + '"' : '') + '>';
  }
  function getP(path, o) { var cur = o || S.sc; String(path).split('.').forEach(function (k) { cur = cur == null ? undefined : cur[k]; }); return cur == null ? '' : cur; }
  function setP(path, v) { var ks = String(path).split('.'), cur = S.sc; for (var i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null) cur[ks[i]] = {}; cur = cur[ks[i]]; } cur[ks[ks.length - 1]] = v; }
  function chip(act, v, on, label) { return '<button type="button" class="cr-chip" data-act="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + !!on + '">' + esc(label) + '</button>'; }
  var SC_TAGS = ['乙女', '戀愛', '校園', '都市', '古風', '仙俠', '宮廷', '奇幻', '懸疑', '推理', '驚悚', '末日', '科幻', '日常', '療癒', '冒險', '職場', '娛樂圈'];
  function renderScript() {
    var sc = S.sc; if (!sc) { S.view = 'scripts'; render(); return; }
    C.topBar(C.backBtn('回到我的劇本'), sc.title ? clip(sc.title, 12) : '新建劇本', 'SCRIPT', '<button type="button" class="cr-pill" data-act="scsave">儲存</button>');
    var why = castRomanceBlock(sc);
    var h = '<div class="cr-card">' + sec('基本') +
      '<div class="cr-pc" style="margin-bottom:10px"><button type="button" class="av" data-act="sccover" data-img="' + esc(sc.cover) + '" aria-label="選封面" style="cursor:pointer"><span class="mono">' + C.mono(sc.title) + '</span></button><span style="flex:1;min-width:0"><small>封面（選填，正方形）。演出時也是說書人的頭像。</small></span></div>' +
      F('劇本名稱', fld('title', '例如：雨夜咖啡館', { max: 40 }), { req: true }) +
      F('類型・可複選', '<div class="cr-chips">' + SC_TAGS.map(function (t) { return chip('sctag', t, sc.tags.indexOf(t) >= 0, t); }).join('') + '</div>', { div: true, em: '最多 6 個' }) +
      F('分級', '<div class="cr-chips">' + chip('scrate', 'all', sc.rating === 'all', '全年齡') + chip('scrate', 'romance', sc.rating === 'romance', '戀愛向（角色滿 18）') + '</div>', { div: true }) +
      (why && sc.rating === 'romance' ? '<p class="cr-warn">' + esc(why) + '</p>' : '') +
      F('簡介', fld('intro', '一兩句話說這是什麼樣的故事', { rows: 3, max: 400 })) + '</div>';
    h += '<div class="cr-card">' + sec('世界與你') +
      F('世界觀與舞台', fld('world', '時代、地點、這個世界的規則……', { rows: 4, max: 2000 })) +
      F('你的身分', fld('you', '玩家在故事裡是誰？例如：剛搬來的插畫師，租下咖啡館樓上的房間', { rows: 3, max: 600 })) + '</div>';
    h += '<div class="cr-card">' + sec('登場角色') + '<p class="cr-hint" style="margin-top:-4px">都由 AI 演；你扮演的「你」不用寫在這裡。</p>' +
      sc.cast.map(function (c, i) {
        var p = 'cast.' + i + '.';
        return '<div class="cr-cast"><div class="hd"><span>角色 ' + (i + 1) + '</span>' + (sc.cast.length > 1 ? '<button type="button" class="cr-btn sm" data-act="sccastdel" data-i="' + i + '" aria-label="刪除角色 ' + (i + 1) + '">' + svg(IC.trash) + '</button>' : '') + '</div>' +
          '<div class="cr-2">' + F('名字', fld(p + 'name', '名字', { max: 30 })) + F('年齡', fld(p + 'age', sc.rating === 'romance' ? '必填，滿 18' : '選填', { max: 10, mode: 'numeric' })) + '</div>' +
          '<div class="cr-2">' + F('性別', fld(p + 'gender', '男／女…', { max: 6 })) + F('身分', fld(p + 'role', '例如：咖啡館老闆', { max: 60 })) + '</div>' +
          F('性格與說話方式', fld(p + 'persona', '例如：寡言、溫柔，說話慢，常常只回一兩個字', { rows: 3, max: 600 })) +
          F('和你的關係', fld(p + 'relation', '例如：房東，好像早就認識你', { max: 80 })) + '</div>';
      }).join('') + (sc.cast.length < 8 ? '<button type="button" class="cr-btn" style="width:100%;margin-top:10px" data-act="sccastadd">' + svg(IC.plus) + '再加一位角色</button>' : '') + '</div>';
    h += '<div class="cr-card">' + sec('劇情') +
      F('開場', fld('opening', '故事從哪裡開始？這段會是說書人的第一段話。例如：雨下了整夜。你推開咖啡館的門，風鈴響了一聲……', { rows: 5, max: 1500 }), { req: true }) +
      F('劇情大綱', fld('outline', '主線怎麼走、有哪些轉折和祕密（玩家不會直接看到，AI 照著推進）', { rows: 6, max: 4000 })) +
      F('章節（選填）', '<div>' + sc.chapters.map(function (c, i) {
        return '<div class="cr-cast"><div class="hd"><span>第 ' + (i + 1) + ' 章</span><button type="button" class="cr-btn sm" data-act="scchdel" data-i="' + i + '" aria-label="刪除第 ' + (i + 1) + ' 章">' + svg(IC.trash) + '</button></div>' +
          fld('chapters.' + i + '.title', '章名', { max: 40 }) + '<div style="height:8px"></div>' + fld('chapters.' + i + '.goal', '這一章要發生什麼', { rows: 2, max: 300 }) + '</div>';
      }).join('') + (sc.chapters.length < 12 ? '<button type="button" class="cr-btn sm" style="margin-top:8px" data-act="scchadd">' + svg(IC.plus) + '加一章</button>' : '') + '</div>', { div: true }) +
      F('結局（選填）', fld('endings', '有哪些結局、怎樣會走到', { rows: 3, max: 1500 })) + '</div>';
    h += '<div class="cr-card">' + sec('演出方式') +
      F('敘事視角', '<div class="cr-chips">' + chip('scpov', 'second', sc.pov === 'second', '第二人稱「你」') + chip('scpov', 'third', sc.pov === 'third', '第三人稱') + '</div>', { div: true }) +
      F('每段長度', '<div class="cr-chips">' + chip('sclen', 'short', sc.len === 'short', '短（100–200 字）') + chip('sclen', 'medium', sc.len === 'medium', '中（200–400 字）') + chip('sclen', 'long', sc.len === 'long', '長（400–700 字）') + '</div>', { div: true }) +
      '<button type="button" class="cr-sw" role="switch" aria-checked="' + !!sc.choices + '" data-act="scchoice"><span><b>每段給 2–3 個選項</b><small>' + (sc.choices ? '開著：每段最後列出可以選的行動，也可以自己打' : '關了：自由回應') + '</small></span><i aria-hidden="true"></i></button>' +
      F('規則（選填）', fld('rules', '例如：不要替我說話；保持慢熱；不要出現血腥描寫', { rows: 3, max: 800 })) + '</div>';
    h += '<button type="button" class="cr-btn ai" style="width:100%;margin-top:12px" data-act="scfill"' + (S.busy === 'scfill' ? ' disabled' : '') + '>' + (S.busy === 'scfill' ? '<span class="spin"></span>AI 補完中…' : svg(IC.spark) + 'AI 幫我補完空著的欄位') + '</button>';
    main.innerHTML = '<div>' + h + '</div>';
    foot.innerHTML = '<div class="cr-acts" style="margin:0"><button type="button" class="cr-btn" data-act="scsave">儲存</button><button type="button" class="cr-btn p" data-act="scplaycur"' + (S.busy === 'play' ? ' disabled' : '') + '>' + (S.busy === 'play' ? '<span class="spin"></span>準備中…' : svg(IC.play) + '開始演出') + '</button></div>';
  }

  // ----- 匯入劇本 -----
  var SC_SCHEMA = '{"title":"","tags":["最多 6 個類型"],"rating":"all|romance","intro":"簡介","world":"世界觀與舞台","you":"玩家扮演的身分","cast":[{"name":"","gender":"","age":"","role":"身分","persona":"性格與說話方式","relation":"和玩家的關係"}],"opening":"開場（說書人的第一段話，第二人稱）","outline":"劇情大綱","chapters":[{"title":"","goal":""}],"endings":"結局","rules":"作者要求的規則"}';
  var SC_SYS = '你是互動劇本整理師。把使用者給的內容（可能是別的 App 的劇本、小說大綱、隨手寫的設定）整理成互動劇本。\n' +
    '- 只用原文裡有的內容，不要改掉原文的名字和設定；原文沒寫的欄位留空字串或空陣列。\n' +
    '- 例外：原文沒有「開場」時，根據原文寫一段 150–300 字的開場（第二人稱「你」，停在需要玩家回應的地方）。\n' +
    '- 有戀愛情節就把 rating 填 romance；角色年齡只填原文明確寫的數字。\n' +
    '- 說明用繁體中文，名字和台詞照原文。\n只輸出 JSON：' + SC_SCHEMA;
  function renderScImp() {
    var I = S.scImp || (S.scImp = { text: '' });
    C.topBar(C.backBtn('返回'), '匯入劇本', 'IMPORT', '');
    var h = '<div class="cr-step-h"><h2>把劇本帶進來</h2><p>支援餘溫匯出的劇本 JSON，也可以是別的 App 的劇本、小說大綱：PDF、Word、TXT、JSON 都行，AI 會整理成劇本欄位讓你檢查。</p></div>' +
      '<button type="button" class="cr-drop" data-act="scfile" style="width:100%"' + (S.busy ? ' disabled' : '') + '>' + (S.busy === 'scread' ? '<span class="spin"></span><b>' + esc(S.readNote || '讀取中…') + '</b>' : S.busy === 'scai' ? '<span class="spin"></span><b>AI 整理中…（長的劇本要一兩分鐘）</b>' : svg(IC.file) + '<b>選擇檔案</b><small>.json · .pdf · .docx · .txt · .md</small>') + '</button>' +
      '<div class="cr-card" style="margin-top:12px">' + F('或貼上劇本內容', '<textarea class="cr-in" data-x="scImp.text" rows="8" placeholder="劇本名、世界觀、角色、開場、劇情大綱……格式不拘">' + esc(I.text) + '</textarea>') +
      '<button type="button" class="cr-btn ai" style="width:100%;margin-top:10px" data-act="sctext"' + (S.busy ? ' disabled' : '') + '>' + svg(IC.spark) + '整理成劇本</button>' +
      '<p class="cr-hint">檔案在這台裝置上讀；整理時會把文字（最多約 3 萬字）送給你設定的 AI 模型。</p></div>';
    main.innerHTML = '<div>' + h + '</div>';
    foot.innerHTML = '';
  }
  function openScript(sc, note) {
    S.sc = normScript(sc); S.view = 'script'; render();
    if (note) toast(note);
  }
  function scFromText(t, from) {
    t = String(t || '').trim();
    if (!t) { toast('先選檔案或貼上劇本內容'); return; }
    if (/^\s*[{[]/.test(t)) {
      var j = null; try { j = JSON.parse(t); } catch (e) { j = null; }
      if (Array.isArray(j)) j = j[0];
      if (j && j.app === 'warmth' && j.kind === 'script') { var s0 = normScript(j); s0.id = blankScript().id; s0.narrator = ''; s0.playConv = ''; openScript(s0, '讀到餘溫的劇本，檢查一下再儲存'); return; }
      if (j && typeof j === 'object') t = JSON.stringify(j, null, 1);   // 別的 App 的 JSON：交給 AI 讀
    }
    var cut = t.length > 30000;
    S.busy = 'scai'; render();
    ai(SC_SYS, (cut ? '（內容很長，以下是前 3 萬字）\n' : '') + t.slice(0, 30000), 5000).then(function (r) {
      var j2 = pickJSON(r);
      if (!j2) throw new Error('AI 回的內容讀不懂，再試一次');
      S.busy = ''; openScript(Object.assign(blankScript(), j2, { id: blankScript().id }), (from ? from + ' · ' : '') + 'AI 整理好了，檢查一下再儲存');
    }).catch(function (e) {
      S.busy = '';
      // 沒有 AI 也不要讓內容消失：整段放進大綱，標題取第一行
      var first = (t.split('\n').filter(function (x) { return x.trim(); })[0] || '').replace(/^[#《「\s]+|[》」\s]+$/g, '');
      openScript(Object.assign(blankScript(), { title: clip(first, 40), outline: t.slice(0, 4000) }), aiErr(e) + '；先把原文放進「劇情大綱」');
    });
  }

  // =========================================================
  // 3. AI 創作助手
  // =========================================================
  var VIBES = ['乙女', '甜寵', '虐戀', '校園', '都市', '古風', '仙俠', '奇幻', '懸疑', '科幻', '治癒', '日常'];
  function renderWiz() {
    var Z = S.wiz || (S.wiz = { kind: 'char', idea: '', vibes: [], romance: false });
    C.topBar(C.backBtn('回到入口'), 'AI 創作助手', 'AI', '');
    var h = '<div class="cr-step-h"><h2>從一個靈感開始</h2><p>寫一句你想要的人或故事，AI 生成完整的' + (Z.kind === 'char' ? '角色卡' : '劇本') + '，你再慢慢改。</p></div>' +
      '<div class="cr-card">' + F('要生成什麼', '<div class="cr-chips">' + chip('wizkind', 'char', Z.kind === 'char', '角色卡') + chip('wizkind', 'script', Z.kind === 'script', '劇本') + '</div>', { div: true }) +
      F('靈感', '<textarea class="cr-in" data-x="wiz.idea" rows="5" placeholder="' + (Z.kind === 'char' ? '例如：住在海邊燈塔的守塔人，話很少，每天晚上幫我留一盞燈' : '例如：我在古董店打工，店裡的鐘每到午夜就會把我帶回民國時期') + '">' + esc(Z.idea) + '</textarea>') +
      F('風格・可複選', '<div class="cr-chips">' + VIBES.map(function (v) { return chip('wizvibe', v, Z.vibes.indexOf(v) >= 0, v); }).join('') + '</div>', { div: true }) +
      '<button type="button" class="cr-sw" role="switch" aria-checked="' + !!Z.romance + '" data-act="wizrom"><span><b>戀愛向</b><small>' + (Z.romance ? '開著：角色都會設定成年滿 18 歲' : '關了：友情、陪伴、冒險都可以') + '</small></span><i aria-hidden="true"></i></button>' +
      '<button type="button" class="cr-btn ai" style="width:100%;margin-top:14px" data-act="wizgo"' + (S.busy === 'wiz' ? ' disabled' : '') + '>' + (S.busy === 'wiz' ? '<span class="spin"></span>生成中…' : svg(IC.spark) + '生成' + (Z.kind === 'char' ? '角色卡' : '劇本')) + '</button>' +
      '<p class="cr-hint">生成後會帶進' + (Z.kind === 'char' ? '詳細創建' : '劇本編輯') + '，每一欄都可以改，按建立才會真的建立。</p></div>';
    main.innerHTML = '<div>' + h + '</div>';
    foot.innerHTML = '';
  }
  function wizGo() {
    var Z = S.wiz, idea = Z.idea.trim();
    if (!idea && !Z.vibes.length) { toast('寫一句靈感，或至少選一個風格'); return; }
    var brief = (idea || '隨你發揮') + (Z.vibes.length ? '\n風格：' + Z.vibes.join('、') : '') + (Z.romance ? '\n戀愛向：主要角色都要明確設定為 18 歲以上的成年人。' : '\n不走戀愛路線（友情、陪伴、家人、冒險都可以）。');
    S.busy = 'wiz'; render();
    if (Z.kind === 'char') {
      api('/api/characters/generate', { body: { prompt: brief } }).then(function (r) {
        if (!r || !r.name) throw new Error((r && r.error) || '沒有生成成功');
        var d = C.normalize(C.blank()); d.mode = 'adv'; d.sec = 'basic'; S.d = d;
        var x = C.fromGen(r); Object.keys(x).forEach(function (k) { d[k] = x[k]; });
        if (r.data && r.data.relation) { d.rel = 'custom'; d.relText = clip(r.data.relation, 60); }
        if (Z.romance && (ageNum(d.age) === null || ageNum(d.age) < 18)) d.age = '';
        S.busy = ''; S.view = 'adv'; C.saveDraft(); render(); toast('生成好了：每一欄都可以改，最後按建立');
      }).catch(function (e) { S.busy = ''; render(); toast(aiErr(e)); });
      return;
    }
    var sys = '你是互動劇本作家，擅長乙女向與各種類型的互動故事。根據使用者的靈感寫一份可以直接開演的互動劇本：\n' +
      '- 2–4 位登場角色，每位都有鮮明的性格和說話方式，和玩家有清楚的關係張力；年齡寫數字。\n' +
      '- 開場 200–350 字，第二人稱「你」，停在需要玩家回應的地方。\n- 劇情大綱 300–600 字，包含轉折與祕密；3–5 個章節；2–3 種結局。\n' +
      (Z.romance ? '- 戀愛向：所有登場角色都是 18 歲以上的成年人，rating 填 romance。\n' : '- 不走戀愛路線，rating 填 all。\n') +
      '- 用繁體中文。只輸出 JSON：' + SC_SCHEMA;
    ai(sys, brief, 5000).then(function (t) {
      var j = pickJSON(t);
      if (!j) throw new Error('AI 回的內容讀不懂，再試一次');
      var sc = normScript(Object.assign(blankScript(), j, { id: blankScript().id }));
      if (!Z.romance) sc.rating = 'all';
      if (Z.romance) sc.rating = 'romance';
      if (!sc.tags.length) sc.tags = Z.vibes.slice(0, 6);
      S.busy = ''; openScript(sc, '生成好了：檢查一下，儲存或直接開始演出');
    }).catch(function (e) { S.busy = ''; render(); toast(aiErr(e)); });
  }

  // =========================================================
  // 登記
  // =========================================================
  EXT.views.ds = renderDs;
  EXT.views.scripts = renderScripts;
  EXT.views.script = renderScript;
  EXT.views.scimp = renderScImp;
  EXT.views.aiwiz = renderWiz;
  EXT.back.ds = function () {
    if (S.busy) return true;
    var X = dsState();
    if (X.step === 'pick') { dsReset(); return false; }
    X.step = X.step === 'done' ? 'conf' : X.step === 'conf' ? (X.convs.length > 1 ? 'list' : X.parsed ? 'who' : 'pick') : X.step === 'who' ? 'pick' : 'pick';
    render(); return true;
  };
  EXT.back.script = function () { if (S.sc && (S.sc.title.trim() || S.sc.opening.trim())) putScript(S.sc, true); S.sc = null; S.view = 'scripts'; render(); return true; };
  EXT.back.scimp = function () { S.view = scripts().length ? 'scripts' : 'entry'; render(); return true; };

  var A = EXT.acts;
  A.ds = function () { dsReset(); S.view = 'ds'; render(); };
  A.dsfile = function () {
    C.filePick('.zip,.json,.txt,.md,application/zip,application/json,text/plain', function (f) {
      S.busy = 'ds'; render();
      window.YWChatImport.fromFile(f).then(function (r) { S.busy = ''; dsLoaded(r); }, function (e) { S.busy = ''; render(); toast(e && e.message ? e.message : '讀不出這個檔案'); });
    });
  };
  A.dspaste = function () { readPaste(dsState().paste); };
  A.dspick = function (b) { pickConv(+b.getAttribute('data-i')); };
  A.dsme = function (b) { dsState().me = b.getAttribute('data-v') || ''; render(); };
  A.dsmeok = function () {
    var X = dsState();
    if (!X.me) return;
    X.conv = window.YWChatImport.asConv(X.parsed, X.me);
    X.name = X.conv.names.length === 1 && !window.YWChatImport.isAiName(X.conv.names[0]) ? X.conv.names[0] : '';
    dsConfirm(X);
  };
  A.dsgo = function () { dsDistill(false); };
  A.dsresume = function () { dsDistill(true); };
  A.dsforget = function () {
    var X = dsState(), ref = {owner:X.owner, raw:X.seen};
    if (S.busy || !confirm('只清除此匯入的進度與分頁暫存？已建立的角色和已送出的請求不受影響。')) return;
    if (!dsSave(ref, '')) return toast('進度已變動或無法清除，請重新核對');
    dsDropCache(); render();
  };
  function dsOpen(edit) {
    var X = dsState();
    if (!X.d || S.busy) return;
    if (!dsSame(X.ref) || dsLocked(dsRead(X.ref.raw))) return toast('請先核對帳號、角色及匯入進度，避免重複建立');
    S.d = C.normalize(X.d);
    dsOrigins.set(S.d, X.ref);
    S.d.mode = 'adv';
    if (edit) {
      var old = dsRead(X.ref.raw), cached = dsCached(X.ref);
      X.ref.draft = S.d.id;
      if (!dsSave(X.ref, old.phase)) return toast('無法記錄草稿進度，請檢查儲存空間');
      if (cached) dsCache(X.ref, cached);
      S.d.sec = 'basic'; S.view = 'adv'; C.saveDraft(); render();
    }
    else C.create();
  }
  A.dsedit = function () { dsOpen(true); };
  A.dscreate = function () { dsOpen(false); };

  A.scripts = function () { S.view = 'scripts'; render(); };
  A.scnew = function () { openScript(blankScript()); };
  A.scimp = function () { S.scImp = { text: '' }; S.view = 'scimp'; render(); };
  A.scedit = function (b) { var s = getScript(b.getAttribute('data-id')); if (s) openScript(s); };
  A.scdel = function (b) {
    var id = b.getAttribute('data-id'), s = getScript(id);
    if (!s) return;
    if (!confirm('刪掉劇本「' + (s.title || '未命名') + '」？\n（已經開始的對話和說書人會留著，可以在聊天裡自己刪）')) return;
    saveScripts(scripts().filter(function (x) { return x.id !== id; })); render(); toast('刪掉了');
  };
  A.scexp = function (b) {
    var s = getScript(b.getAttribute('data-id')); if (!s) return;
    var out = normScript(s); delete out.narrator; delete out.playConv;
    var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = (s.title || 'script').replace(/[\\/:*?"<>|]/g, '_') + '.warmth-script.json';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('匯出了劇本 JSON（可以分享給朋友匯入）');
  };
  A.scplay = function (b) {
    var s = getScript(b.getAttribute('data-id')); if (!s) return;
    if (s.playConv && !confirm('重新開始會建立一段新的演出（舊的對話留著）。要重新開始嗎？')) return;
    playScript(normScript(s));
  };
  A.scgo = function (b) { var s = getScript(b.getAttribute('data-id')); if (s && s.playConv) C.openChat(s.playConv); };
  A.scsave = function () { var sc = S.sc; if (!sc) return; if (!sc.title.trim()) { toast('先幫劇本取個名字'); return; } putScript(sc); render(); };
  A.scplaycur = function () { var sc = S.sc; if (!sc) return; if (!sc.title.trim()) { toast('先幫劇本取個名字'); return; } putScript(sc, true); playScript(sc); };
  A.sctag = function (b) { var v = b.getAttribute('data-v'), L = S.sc.tags, i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else if (L.length < 6) L.push(v); else { toast('最多 6 個'); return; } render(); };
  A.scrate = function (b) { S.sc.rating = b.getAttribute('data-v') === 'romance' ? 'romance' : 'all'; render(); };
  A.scpov = function (b) { S.sc.pov = b.getAttribute('data-v'); render(); };
  A.sclen = function (b) { S.sc.len = b.getAttribute('data-v'); render(); };
  A.scchoice = function () { S.sc.choices = !S.sc.choices; render(); };
  A.sccastadd = function () { S.sc.cast.push({ name: '', gender: '', age: '', role: '', persona: '', relation: '' }); render(); };
  A.sccastdel = function (b) { S.sc.cast.splice(+b.getAttribute('data-i'), 1); render(); };
  A.scchadd = function () { S.sc.chapters.push({ title: '', goal: '' }); render(); };
  A.scchdel = function (b) { S.sc.chapters.splice(+b.getAttribute('data-i'), 1); render(); };
  A.sccover = function () {
    C.filePick('image/*', function (f) {
      var sc = S.sc; S.busy = 'cover'; render();
      C.shrinkImg(f, 640).then(function (bl) { return C.upload(bl, 'cover.jpg'); }).then(function (url) { if (S.sc === sc) sc.cover = url; }).catch(function (e) { toast(e && e.message ? e.message : '封面沒有上傳成功'); }).then(function () { S.busy = ''; render(); });
    });
  };
  A.scfill = function () {
    var sc = S.sc; if (!sc) return;
    var sys = '你是互動劇本作家。使用者寫了一份還沒寫完的劇本（JSON），請幫忙補完「空著的欄位」：已經寫了的內容一個字都不要改，名字和設定要跟已有的內容一致。' +
      (sc.rating === 'romance' ? '這是戀愛向劇本：登場角色都要是 18 歲以上的成年人，年齡寫數字。' : '不要加入戀愛情節。') + '用繁體中文。只輸出完整的 JSON：' + SC_SCHEMA;
    var cur = normScript(sc); delete cur.narrator; delete cur.playConv; delete cur.cover;
    S.busy = 'scfill'; render();
    ai(sys, JSON.stringify(cur), 5000).then(function (t) {
      var j = pickJSON(t); if (!j) throw new Error('AI 回的內容讀不懂，再試一次');
      var g = normScript(Object.assign(blankScript(), j)), n = 0;
      ['title', 'intro', 'world', 'you', 'opening', 'outline', 'endings', 'rules'].forEach(function (k) { if (!sc[k].trim() && g[k].trim()) { sc[k] = g[k]; n++; } });
      if (!sc.tags.length && g.tags.length) { sc.tags = g.tags; n++; }
      if (!sc.chapters.length && g.chapters.length) { sc.chapters = g.chapters; n++; }
      // 角色：空的角色欄位用 AI 的補；AI 多給的角色加在後面（最多 8 位）
      g.cast.forEach(function (gc, i) {
        var c = sc.cast[i];
        if (!c) { if (sc.cast.length < 8 && gc.name) { sc.cast.push(gc); n++; } return; }
        if (c.name && gc.name && c.name !== gc.name) return;
        ['name', 'gender', 'age', 'role', 'persona', 'relation'].forEach(function (k) { if (!c[k].trim() && gc[k]) { c[k] = gc[k]; n++; } });
      });
      toast(n ? '補了 ' + n + ' 個欄位，已有的內容沒有動' : '空著的欄位 AI 也沒有想法，再寫多一點試試');
    }).catch(function (e) { toast(aiErr(e)); }).then(function () { S.busy = ''; render(); });
  };
  A.scfile = function () {
    var D = window.YWDocRead;
    C.filePick('.json,.txt,.md,.pdf,.docx,application/json,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document', function (f) {
      S.busy = 'scread'; S.readNote = '讀取中…'; render();
      D.text(f, { onPage: function (i, n) { S.readNote = '讀取第 ' + i + ' / ' + n + ' 頁'; var el = $('[data-act="scfile"] b'); if (el) el.textContent = S.readNote; } }).then(function (r) {
        S.busy = ''; scFromText(r.text, r.kind === 'pdf' ? 'PDF' : r.kind === 'docx' ? 'Word' : '');
      }, function (e) { S.busy = ''; render(); toast(e && e.message ? e.message : '讀不出這個檔案'); });
    });
  };
  A.sctext = function () { scFromText(S.scImp && S.scImp.text); };

  A.aiwiz = function (b) { S.wiz = S.wiz || { kind: 'char', idea: '', vibes: [], romance: false }; var v = b && b.getAttribute('data-v'); if (v === 'script') S.wiz.kind = 'script'; S.view = 'aiwiz'; render(); };
  A.wizkind = function (b) { S.wiz.kind = b.getAttribute('data-v') === 'script' ? 'script' : 'char'; render(); };
  A.wizvibe = function (b) { var v = b.getAttribute('data-v'), L = S.wiz.vibes, i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else if (L.length < 4) L.push(v); else { toast('最多選 4 個'); return; } render(); };
  A.wizrom = function () { S.wiz.romance = !S.wiz.romance; render(); };
  A.wizgo = wizGo;

  // 輸入框（data-x="ds.name"、"sc.cast.0.name"、"wiz.idea"…）
  EXT.input = function (t) {
    var path = t.getAttribute('data-x'), head = path.split('.')[0], rest = path.slice(head.length + 1), v = t.value;
    if (head === 'ds') {
      var X = dsState();
      if (rest === 'keep') X.keep = +v || 0; else X[rest] = v;
      if (rest === 'q') {   // 搜尋：重畫清單但保留游標
        var pos = t.selectionStart; render(); var el = $('[data-x="ds.q"]'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) { /* 略過 */ } }
      }
      return;
    }
    if (head === 'sc' && S.sc) { setP(rest, v); if (rest === 'title') { var tt = $('.cr-bar .t b'); if (tt) tt.textContent = clip(v, 12) || '新建劇本'; } return; }
    if (head === 'scImp') { (S.scImp || (S.scImp = {})).text = v; return; }
    if (head === 'wiz' && S.wiz) { S.wiz[rest] = v; return; }
  };
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.tagName === 'SELECT' && t.getAttribute('data-x') === 'ds.keep') dsState().keep = +t.value || 0;
  });
  // 劇本編輯到一半離開：先存起來
  window.addEventListener('pagehide', function () { if (S.view === 'script' && S.sc && (S.sc.title.trim() || S.sc.opening.trim())) putScript(S.sc, true); });
  document.addEventListener('wos:hidden', function () { if (S.view === 'script' && S.sc && (S.sc.title.trim() || S.sc.opening.trim())) putScript(S.sc, true); });
})();
