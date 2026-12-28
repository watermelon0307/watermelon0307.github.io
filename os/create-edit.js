/* 角色設定（改已經建好的角色）——接在 create.js、create-more.js 後面載入
   入口（都只做一件事：記下要開哪一位，再打開角色創建這一頁）
     sessionStorage「warmth.charset.open」= { id: 角色 id, t: 時間 } → WOS.go('Create.html')
     聊天室的資料卡、角色庫的角色卡、建立完成的畫面、創建紀錄、「我的角色」清單都走這裡。
   同一份表單
     用的就是「詳細創建」那十四節（create.js 的 advSection），不另外做一套欄位。
     建立時把填的內容留一份在這台（localStorage「warmth.char.src」，每個身分各自一份），之後打開就是原本填的樣子。
     沒有留到的角色（這個功能之前建的、從角色庫認識的、內建的）：從角色資料讀回來；
     創建時寫進補充設定的那段文字能照格式讀回各欄位就讀回，讀不回來的原文整段留著（最後一節可以直接改）。
   儲存
     只送「這次真的改到的欄位」：PUT /api/characters/:id（後端會再檢查一次戀愛路線的年齡規則、家人線不能改成戀愛）。
     聲音、記憶、聊天設定有各自的設定頁，這裡只標出目前的值並連過去，不重複存。
     存好會留一份「儲存之前的內容」，可以回到上一次；改到一半離開也會留著，下次接著改。
   刪除：DELETE /api/characters/:id（一對一的聊天、記憶、關係一起刪；群聊只是把 TA 移出去）。 */
(function () {
  'use strict';
  var C = window.YWCreate;
  if (!C || !C.toPayload) return;
  var S = C.S, EXT = C.EXT, W = window.WOS || null, esc = C.esc, svg = C.svg, IC = C.IC, clip = C.clip;
  var SRC = 'warmth.char.src', OPEN = 'warmth.charset.open', REV = 'warmth.char.rev', MET = 'warmth.library.community.met';
  var NEW_HEAD = '【後來修改的設定（跟上面不一樣的地方，以這裡為準）】';
  var IC_LOCK = 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z', IC_UNDO = 'M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-3', IC_COPY = 'M9 9h10v11H9zM5 15V4h10', IC_SAVE = 'M5 12.5l4.5 4.5L19 7.5';

  function J(x) { return JSON.stringify(x === undefined ? null : x); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function keysOf(a, b) { var o = {}; Object.keys(a || {}).forEach(function (k) { o[k] = 1; }); Object.keys(b || {}).forEach(function (k) { o[k] = 1; }); return Object.keys(o); }
  function reEsc(t) { return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function when(t) {
    var d = new Date(t), n = new Date(), hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (isNaN(d)) return '';
    return (d.toDateString() === n.toDateString() ? '今天' : (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日') + ' ' + hm;
  }

  // ---------- 這台留的那一份（建立時填的內容、上一次儲存之前的內容、改到一半的內容） ----------
  function store() { var m = C.lsGet(SRC, {}); return isObj(m) ? m : {}; }
  function recOf(id) { return store()[id] || null; }
  function putRec(id, rec) {
    let m;
    try {
      const raw=localStorage.getItem(SRC);
      m=raw===null ? {} : JSON.parse(raw);
      if (!isObj(m) || Array.isArray(m)) return false;
    } catch (_) { return false; }
    if (rec) m[id] = rec; else delete m[id];
    var ids = Object.keys(m);
    // 未完成的編輯和本次寫入不參與舊紀錄淘汰。空間不足時保留原資料。
    if (ids.length > 40) ids.filter(function (k) { return k !== id && !m[k].wip; })
      .sort(function (a, b) { return (m[a].at || 0) - (m[b].at || 0); })
      .slice(0, ids.length - 40).forEach(function (k) { delete m[k]; });
    if (!C.lsSet(SRC, m)) return false;
    return JSON.stringify(recOf(id)) === JSON.stringify(rec || null);
  }
  /** 留在這台的內容：不留匯入的聊天記錄、還沒上傳完的頭像 */
  function draftValues(d) {
    // Filter the top level before serializing. Imported history and local
    // preview images may be larger than the rest of the form combined.
    const x = {...d};
    delete x.history; delete x.historyNote; delete x.historySource;
    if (/^(data|blob):/.test(x.avatar || '')) x.avatar = '';
    return x;
  }
  function slim(d) { return clone(draftValues(d)); }
  /** 比「有沒有改過」用：不看停在哪一節、什麼時候改的 */
  function snap(d) {
    const x = draftValues(d);
    delete x.sec; delete x.step; delete x.at; delete x.mode; delete x.id;
    return JSON.stringify(x);
  }
  EXT.created = function (ch, d) {
    var data = slim(d);
    delete data.memories;
    // create.js handles this decision once, including a failed or cancelled
    // publication. A later automatic legacy scan must not duplicate that POST.
    putRec(ch.id, { d: data, at: Date.now(), publicationHandled: true });
  };

  // ---------- 從角色資料讀回表單 ----------
  function withD(d, fn) { var keep = S.d; S.d = d; try { return fn(); } finally { S.d = keep; } }
  function payloadOf(d) {
    return withD(d, function () {
      var p = C.toPayload(d);
      if (d.xMode === 'delta') {
        var base = Array.isArray(d.xBase) ? d.xBase : [], ch = C.extraList(d).filter(function (b) { return base.indexOf(b) < 0; });
        var x = [String(d.xKeep || '').trim(), ch.length ? NEW_HEAD + '\n' + ch.join('\n') : ''].filter(Boolean).join('\n\n');
        if (x) p.data.systemExtra = x; else delete p.data.systemExtra;
      }
      delete p.data.voice;   // 聲音在「聲音與通話」那一頁改，這裡不動
      delete p.kind;
      return p;
    });
  }
  function proOf(dt) {
    if (dt.proactiveOff) return { proactive: 'off' };
    var cap = +dt.proactiveDailyCap;
    if (cap === 2) return { proactive: 'low' };
    if (!cap || cap === 4) return { proactive: 'normal' };
    if (cap === C.HIGH_CAP) return { proactive: 'high' };
    return { proactive: 'custom', cap: Math.max(1, Math.min(12, Math.round(cap))) };
  }
  function relOf(dt) {
    var r = String(dt.relation || '').trim(), hit = null;
    if (dt.familyLock) { var t = r.replace(/^家人[：:]\s*/, ''); return { rel: 'family', relText: r === C.REL.family.text || t === '家人' || !t ? '' : clip(t, 40) }; }
    C.RELS.forEach(function (x) { if (!hit && !x.family && x.k !== 'custom' && x.text === r) hit = x; });
    if (hit) return { rel: hit.k, relText: '' };
    return r ? { rel: 'custom', relText: clip(r, 60) } : { rel: 'friend', relText: '' };
  }
  /** 創建時寫進補充設定的那段文字 → 各欄位；回傳讀不懂的段落 */
  function parseExtra(text, d) {
    var HEADS = ['外文名：', '國籍：', '種族：', '代表物：', 'MBTI：', '多維人格（', '優點：', '缺點：', '恐懼：', '願望：', '說話方式：', '不會用的詞：', '對話範例：', '世界觀：', '平常的情緒（', '自己會做的事：', '社交帳號：', '核心規則（'];
    var blocks = [], left = [];
    String(text).split('\n').forEach(function (ln) {
      if (HEADS.some(function (h) { return ln.indexOf(h) === 0; }) || !blocks.length) blocks.push(ln); else blocks[blocks.length - 1] += '\n' + ln;
    });
    var hasAuto = false;
    blocks.forEach(function (b) {
      var m, rest = b.slice(b.indexOf('：') + 1);
      if (b.indexOf('外文名：') === 0) d.roman = rest;
      else if (/^(國籍|種族|代表物)：/.test(b)) b.split('；').forEach(function (p) { var v = p.slice(p.indexOf('：') + 1); if (p.indexOf('國籍：') === 0) d.nationality = v; else if (p.indexOf('種族：') === 0) d.species = v; else if (p.indexOf('代表物：') === 0) d.emblem = v; });
      else if (b.indexOf('MBTI：') === 0) d.mbti = rest;
      else if (b.indexOf('多維人格（') === 0) Object.assign(d.dims, C.dimsFromText(b) || {});
      else if (/^(優點|缺點|恐懼|願望)：/.test(b)) [['優點', 'strengths'], ['缺點', 'flaws'], ['恐懼', 'fears'], ['願望', 'wishes']].forEach(function (x) { var q = b.match(new RegExp('(?:^|；)' + x[0] + '：([\\s\\S]*?)(?=；(?:缺點|恐懼|願望)：|$)')); if (q) d[x[1]] = q[1]; });
      else if (b.indexOf('說話方式：') === 0) rest.split('；').forEach(function (p) {
        if (p.indexOf('說話風格：') === 0) d.style = p.slice(5);
        else if ((m = p.match(/^自稱「([\s\S]*)」$/))) d.firstPerson = m[1];
        else if (p.indexOf('訊息形式：') === 0) d.msgForm = p.slice(5);
        else if (p.indexOf('emoji：') === 0) d.emoji = p.slice(6);
        else if (p.indexOf('常用顏文字 ') === 0) d.kaomoji = p.slice(6);
        else if (p.indexOf('敬語：') === 0) d.honorific = p.slice(3);
        else if (p.indexOf('動作描寫：') === 0) d.action = p.slice(5);
        else if (p.indexOf('文字：') === 0) d.literary = p.slice(3);
        else if (p.indexOf('語氣') === 0) d.tone = p.slice(2);
        else left.push(p);
      });
      else if (b.indexOf('不會用的詞：') === 0) d.banned = rest.split('、').filter(Boolean);
      else if (b.indexOf('對話範例：') === 0) b.split('\n').slice(1).forEach(function (ln) {
        var q = ln.match(/^（(錯誤示範，不要這樣說|照這個感覺說)）(?:［([\s\S]*?)］)?對方：([\s\S]*?) → 你：([\s\S]*)$/);
        if (q) d.examples.push({ ctx: q[2] || '', q: q[3], a: q[4], bad: q[1].indexOf('錯誤') === 0 }); else left.push(ln);
      });
      else if (b.indexOf('世界觀：') === 0) {
        var w = null; C.WORLDS.forEach(function (x) { if (!w && (rest === x[1] || rest.indexOf(x[1] + '。') === 0)) w = x; });
        if (w) { d.world = w[0]; d.worldNote = rest.slice(w[1].length + 1); } else left.push(b);
      }
      else if (b.indexOf('平常的情緒（') === 0) Object.assign(d.mood, C.moodFromText(b) || {});
      else if (b.indexOf('自己會做的事：') === 0) {
        // 這段只是提示詞；真正的開關讀角色資料（rebuild 最後的 C.autoFromData）。舊版的免打擾那句是固定的「22:00 到 08:00」，兩種都認得
        hasAuto = true;
        var tail = [C.DND_TXT, C.DND_OLD].filter(function (t) { return rest.slice(-t.length) === t; })[0] || '';
        d.dnd = !!tail; d.dndOld = tail === C.DND_OLD;
        var names = rest.slice(0, rest.length - tail.length).split('、');
        C.AUTO.forEach(function (x) { d.auto[x[0]] = names.indexOf(x[1]) >= 0; });
      }
      else if (b.indexOf('社交帳號：') === 0) rest.split('；').forEach(function (p) {
        var q = p.match(/^ANGEL\.NET 主帳「([\s\S]*?)」(?:@([^（，]*))?(?:（簽名：([\s\S]*?)）)?(，私人帳號)?$/);
        if (q) { d.social.nick = q[1]; d.social.id = q[2] || ''; if (q[3]) d.social.sig = q[3]; d.social.private = !!q[4]; return; }
        q = p.match(/^([^「]*)「([\s\S]*?)」(?:@([^（]*))?(?:（([\s\S]*)）)?$/);
        if (q) d.social.accounts.push({ type: q[1] || '小帳', nick: q[2], id: q[3] || '', use: q[4] || '' }); else left.push(p);
      });
      else if (b.indexOf('核心規則（') === 0) d.rules = b.split('\n').slice(1).map(function (ln) { return ln.replace(/^\d+\. /, ''); });
      else left.push(b);
    });
    if (!hasAuto) { C.AUTO.forEach(function (x) { d.auto[x[0]] = false; }); }
    return left;
  }
  /** 多維人格、平常的情緒：角色資料裡存了數字（data.dims／data.emotionBase，引擎在用的）就照數字；
      沒有的（改版前建的角色）表單照文字或人格參數讀回來的值顯示，但 dimsReal／moodReal＝0：只改別的不會多寫欄位，TA 照舊 */
  function numFirst(d, dt) {
    var dn = C.pick100(dt.dims, C.DIM_KEYS), mn = C.pick100(dt.emotionBase, C.MOOD_KEYS);
    if (dn) Object.assign(d.dims, dn);
    if (mn) Object.assign(d.mood, mn);
    d.dimsReal = dn ? 1 : 0; d.moodReal = mn ? 1 : 0;
    return d;
  }
  function rebuild(ch) {
    var dt = ch.data || {}, d = C.blank(), x;
    S.d = d;   // fromGen 會讀目前草稿的人格參數
    try { x = C.fromGen({ name: ch.name, data: dt }); } finally { S.d = null; }
    Object.keys(x).forEach(function (k) { d[k] = x[k]; });
    d = C.normalize(d);
    // 人生時間軸（2026-12-17）：有存 data.timeline 就用它（背景故事最後那段剛好是同一份才拿掉，不然照原文留著）；
    // 沒有的話，背景故事最後那段「人生時間軸：」整段讀得懂才拆回節點，讀不懂就整段留在背景故事裡、一個字都不動
    var tlOwn = C.tlNodes(dt.timeline), tlCut;
    if (tlOwn.length) { d.timeline = tlOwn; var tlBody = C.tlStrip(d.background, tlOwn); if (tlBody != null) d.background = tlBody; }
    else if ((tlCut = C.tlSplit(d.background)).clean) { d.timeline = tlCut.nodes; d.background = tlCut.body; }
    d.mode = 'adv'; d.sec = 'basic';
    d.name = ch.name || ''; d.avatar = ch.avatar || '';
    d.gender = C.GENDERS.indexOf(dt.gender) > 0 ? dt.gender : /女/.test(dt.gender || '') ? '女' : /男/.test(dt.gender || '') ? '男' : dt.gender ? '其他' : '未設定';
    // 人設那一欄：建立時會把「性格：…」「反差：…」接在簡介後面，讀回來時拆開（不拆的話存一次就多一行）
    var per = String(dt.persona || '').split('\n'), tags = (dt.tags && dt.tags.core) || [], con = (dt.tags && dt.tags.contrast) || '';
    per = per.filter(function (ln) {
      var m = ln.match(/^性格：(.+)。$/);
      if (m && tags.length && m[1].split('、').slice(0, tags.length).join('|') === tags.join('|')) { tags = m[1].split('、').slice(0, C.TAG_MAX); return false; }
      if (con && ln === '反差：' + con + '。') return false;
      return true;
    });
    d.intro = per.join('\n'); d.tags = tags.slice(0, C.TAG_MAX); d.contrast = con;
    var r = relOf(dt); d.rel = r.rel; d.relText = r.relText;
    d.growth = !(dt.growth && dt.growth.enabled === false);
    var pr = proOf(dt); d.proactive = pr.proactive; if (pr.cap) d.cap = pr.cap;
    d.attach = dt.attachment || ''; d.homeStyle = dt.homeStyle || '';
    d.showMood = !(dt.emotion && dt.emotion.showMood === false);
    var sp = dt.speech || {};
    d.length = ['short', 'medium', 'long'].indexOf(sp.length) >= 0 ? sp.length : 'short';
    d.callUser = sp.callUser || ''; if (sp.post) d.post = sp.post;
    if (dt.tagline) d.social.sig = dt.tagline;
    if (dt.distilled) d.distilled = dt.distilled;
    // 人格參數：照建立時的算法倒推回來（黏人＝社交主動×0.75＋標籤與依戀的加減；同理＝55＋標籤加減＋(情緒穩定−50)×0.3）
    var p = dt.personality || {}, has = function (t) { return d.tags.indexOf(t) >= 0; }, cl = function (v) { return Math.max(0, Math.min(100, Math.round(v))); };
    if (typeof p.rational === 'number') d.dims.rat = p.rational;
    if (typeof p.humor === 'number') d.dims.hum = p.humor;
    if (typeof p.candor === 'number') d.dims.emo = p.candor;
    if (typeof p.clingy === 'number') d.dims.soc = cl((p.clingy - (has('黏人') ? 25 : 0) - (d.attach === 'anxious' ? 20 : d.attach === 'avoidant' ? -20 : 0)) / 0.75);
    if (typeof p.empathy === 'number') d.dims.stab = cl(50 + (p.empathy - 55 - (has('溫柔') ? 15 : 0) + (has('毒舌') ? 10 : 0)) / 0.3);
    // 補充設定：創建時寫的那一段能讀回來就讀回來；整段對得起來才算數，不然原文整段留著
    var ex = String(dt.systemExtra || '');
    // 「TA 自己會做的事」「免打擾」照角色資料（後端真的在用的）；提示詞那段只用來判斷整段補充設定讀不讀得回來。
    // 整段讀得回來（xMode ''）：之後存檔時那一行照真的開關重寫；讀不回來（delta）：先換成真的開關再記 xBase，沒改到就不會多接一行
    if (ex.indexOf(C.EXTRA_HEAD + '\n') === 0) {
      var left = parseExtra(ex.slice(C.EXTRA_HEAD.length + 1), d);
      numFirst(d, dt);   // 數字和文字不一樣（例如在別處改過補充設定）：照數字，補充設定那段原文留著（下面會判斷成讀不回來）
      var again = withD(d, function () { return C.EXTRA_HEAD + '\n' + C.extraList(d).join('\n'); });
      var same = again === ex || (d.dndOld && again.split(C.DND_TXT).join(C.DND_OLD) === ex);
      delete d.dndOld;
      if (!left.length && same) { d.xMode = ''; d.xKeep = ''; C.autoFromData(d, dt); }
      else { C.autoFromData(d, dt); d.xMode = 'delta'; d.xKeep = ex; d.xBase = withD(d, function () { return C.extraList(d); }); }
    } else if (ex) {
      numFirst(d, dt); C.autoFromData(d, dt); d.xMode = 'delta'; d.xKeep = ex; d.xBase = withD(d, function () { return C.extraList(d); });
    } else {
      numFirst(d, dt); C.autoFromData(d, dt); d.xMode = 'delta'; d.xKeep = ''; d.xBase = withD(d, function () { return C.extraList(d); });
    }
    return d;
  }
  /** 建立時留的那份：別的地方後來改過的（名字、頭像、養成模式、主動找你、怎麼叫你）照現在的為準 */
  function syncLive(d, ch) {
    var dt = ch.data || {}, pr = proOf(dt);
    d.name = ch.name || d.name; d.avatar = ch.avatar || '';
    d.growth = !(dt.growth && dt.growth.enabled === false);
    var was = d.proactive === 'off' ? 0 : d.proactive === 'low' ? 2 : d.proactive === 'high' ? C.HIGH_CAP : d.proactive === 'custom' ? +d.cap : 4, now = dt.proactiveOff ? 0 : +dt.proactiveDailyCap || 4;
    if (was !== now) { d.proactive = pr.proactive; if (pr.cap) d.cap = pr.cap; }
    if (dt.speech && typeof dt.speech.callUser === 'string') d.callUser = dt.speech.callUser;
    C.autoFromData(d, dt);   // 「允許來電」也能在「誰可以主動找你」改；建立時的草稿（改版前預設不打電話）不算數，照角色資料
    numFirst(d, dt);   // 多維人格、平常的情緒：引擎在用的數字為準；改版前建的角色（沒有數字）不會因為打開設定就多寫欄位
    return d;
  }

  // ---------- 這次改了哪些 ----------
  var SUB = { speech: 1, growth: 1, emotion: 1, personality: 1, economy: 1, routine: 1, tags: 1, rating: 1 };
  function diff(base, next, ch) {
    var out = { data: {} }, n = 0, cur = (ch && ch.data) || {};
    if (next.name !== base.name) { out.name = next.name; n++; }
    if ((next.avatar || null) !== (base.avatar || null)) { out.avatar = next.avatar || null; n++; }
    keysOf(base.data, next.data).forEach(function (k) {
      var a = base.data[k], b = next.data[k];
      if (J(a) === J(b)) return;
      n++;
      if (b === undefined) { out.data[k] = null; return; }
      if (SUB[k] && isObj(b)) {
        // 這幾項是整包換掉的：帶著現在的內容，只換這次改到的那幾格（別的地方設的不要被蓋掉）
        var m = Object.assign({}, isObj(cur[k]) ? cur[k] : {}), a2 = isObj(a) ? a : {};
        keysOf(a2, b).forEach(function (s) { if (J(a2[s]) !== J(b[s])) { if (b[s] === undefined) delete m[s]; else m[s] = b[s]; } });
        out.data[k] = m; return;
      }
      // 秘密：已經說出口的那幾個維持「說過了」
      if (k === 'secrets' && Array.isArray(b) && Array.isArray(cur.secrets)) b = b.map(function (x) { var old = cur.secrets.filter(function (o) { return o && o.text === x.text; })[0]; return old ? Object.assign({}, x, { revealed: !!old.revealed }) : x; });
      out.data[k] = b;
    });
    if (!Object.keys(out.data).length) delete out.data;
    return n ? out : null;
  }

  // ---------- 打開某一位的角色設定 ----------
  function api(path, opt) { return C.api(path, opt); }
  function cid(id) { return encodeURIComponent(id); }
  function isMine(ch) { return ch.kind === 'custom' || ch.kind === 'memorial'; }
  // A shown/uncovered pair can arrive in the same frame. One active
  // editor reads the pair once. Leaving it cancels both requests.
  let activeRead;
  function cancelRead() {
    const old=activeRead;
    activeRead=null;
    old?.controller.abort();
  }
  function readSettings(cs, complete, failed) {
    if (activeRead?.cs===cs) return;
    cancelRead();
    const controller=new AbortController(), owner=W.draftOwner();
    const task=activeRead={cs,controller};
    const path='/api/characters/'+cid(cs.id);
    const options={signal:controller.signal};
    Promise.all([api(path+'?view=editor',options),
      api(path+'/home?view=settings',options).catch(()=>null)]).then(pair=>{
      if (activeRead!==task || S.cs!==cs || controller.signal.aborted) return;
      const result=pair[0];
      if (owner!==W.draftOwner() || result?.character?.id!==cs.id ||
          !result.scope || (cs.editScope && cs.editScope!==result.scope))
        throw new Error('存檔已切換，請重新開啟角色設定');
      cs.editScope=result.scope;
      complete([result.character,pair[1]]);
    }).catch(err=>{
      if (activeRead===task && S.cs===cs && !controller.signal.aborted) failed(err);
    }).finally(()=>{ if (activeRead===task) activeRead=null; });
  }
  // Use one version of each field for the entire edit, even if the settings
  // overview is refreshed after returning from a different window.
  function selected(ch, patch) {
    const before = {id:ch.id, createdAt:ch.createdAt, data:{}};
    for (const key of ['name','avatar']) if (Object.hasOwn(patch,key)) before[key]=ch[key];
    for (const key of Object.keys(patch.data || {})) before.data[key]=ch.data[key];
    return before;
  }
  function submitRole(E, patch, original=E.origin) {
    if (E!==S.edit || !E.scope || E.owner!==W.draftOwner())
      return Promise.reject(new Error('請重新開啟這份角色設定'));
    cancelRead();
    const body = {
      scope:E.scope,
      before:selected(original,patch),
      patch:{...patch,data:patch.data || {}}
    };
    return api('/api/characters/' + cid(E.id) + '?view=editor', {method:'PUT',body});
  }
  // Local drafts keep just the names of edited controls and one cheap
  // change detector per edited field. Don't put copies of old biographies,
  // portraits or the session in draft storage. The API still compares the
  // complete values and the account scope immediately before the update.
  function draftFields(ch, patch, keep) {
    const before=selected(ch,patch), data={};
    const mark=(key,value)=>W.draftChecksum([ch.id,key],ch.createdAt,[value===undefined,value]);
    for (const [key,value] of Object.entries(before.data))
      data[key]=keep?.data?.[key] ?? mark(key,value);
    const fields={createdAt:keep?.createdAt ?? ch.createdAt,data};
    for (const k of ['name','avatar'])
      if (Object.hasOwn(before,k)) fields[k]=keep?.[k] ?? mark(k,before[k]);
    return fields;
  }
  function changedSince(original,ch,patch) {
    if (!original) return [];
    const current=draftFields(ch,patch);
    const keys=Object.keys(current.data).filter(k=>
      Object.hasOwn(original.data,k) && current.data[k]!==original.data[k]);
    for (const k of ['name','avatar'])
      if (Object.hasOwn(original,k)&&Object.hasOwn(current,k)&&current[k]!==original[k]) keys.push(k);
    return keys;
  }
  function draftInfo(E, form) {
    const base=slim(E.base);
    const keys=keysOf(base,form).filter(key=>J(base[key])!==J(form[key]));
    const patch=diff(E.baseP,payloadOf(E.d),E.origin) || {};
    return {v:1,keys,fields:draftFields(E.origin,patch,E.draftFields)};
  }
  function restoreForm(E, d, saved) {
    const w=clone(saved), info=w._warmthEdit;
    delete w._warmthEdit;
    if (info?.v!==1) return C.normalize(w);
    if (!Array.isArray(info.keys) || !isObj(info.fields?.data) || info.fields.createdAt!==E.origin.createdAt) {
      E.damaged=true;
      C.toast('草稿與目前的角色版本不同，已保留原檔');
      return null;
    }
    E.draftFields=info.fields;
    const form=clone(d);
    for (const key of info.keys) {
      if (typeof key!=='string' || ['__proto__','prototype','constructor','_warmthEdit'].includes(key)) continue;
      if (Object.hasOwn(w,key)) form[key]=w[key];
      else delete form[key];
    }
    return C.normalize(form);
  }
  function confirmChanges(E, patch) {
    const conflicts=changedSince(E.draftFields,E.origin,patch);
    if (!conflicts.length) return true;
    const labels={name:'名字',avatar:'頭像',speech:'說話方式',persona:'性格',occupation:'職業',
      background:'背景',relation:'關係',age:'年齡',opening:'開場白',growth:'成長設定',birthday:'生日'};
    const list=conflicts.map(k=>labels[k] || '角色設定').filter((x,i,a)=>a.indexOf(x)===i).join('、');
    return confirm('編輯草稿後，「'+list+'」已有更新。要用這份草稿覆蓋更新的欄位嗎？取消會保留草稿與目前的設定。');
  }
  function openSet(id, from) {
    S.edit = null; S.d = null;
    S.cs = { id: id, st: 'loading', from: from || 'ext', msg: '' };
    S.view = 'cset'; C.render();
    var cs = S.cs;
    readSettings(cs, function (r) {      if (S.cs !== cs) return;
      setup(r[0], r[1]); cs.st = 'ready';
      if (S.view === 'cset') C.render();
      libState(cs); loadInit();
    }, function (e) {
      if (S.cs !== cs) return;
      cs.st = e && e.status === 404 ? 'gone' : 'error'; cs.msg = (e && e.message) || '';
      if (S.view === 'cset') C.render();
    });
  }
  // Load 的深層人格（12/11 整理）：編輯頁的四格空著時先填好；聊天裡已經有同一份，沒改就不會再寫一次
  var LOAD_DEEP = {"strengths": "聰明敏銳、理性冷靜、溫文爾雅、成熟可靠、具有高度責任感、自律能力、領導能力、執行力、觀察力及記憶力。\n\n擅長分析複雜問題、制定計畫、分配任務、管理資料、審核文件、規劃日程及處理突發事件。具有非常強的邏輯思維與獨立判斷能力，不會盲目附和他人的觀點。\n\n學業優秀，擅長數學、教學、鋼琴、料理、家務整理及各種需要精確操作的活動。即使自身味覺模糊，依然能透過精準的比例、步驟與觀察品嘗者的反應，製作出高品質料理。\n\n具有細膩的觀察力，善於察覺他人的情緒、語氣及生活習慣，能夠記住曾經提及的喜好與重要細節。重視承諾、紀念物品、共同經歷與情感的真實性。\n\n情感表達欲旺盛，具有直球系、高頻愛意表達、愛意溢出型及重感情的特質。在原作戀愛情節中，不吝嗇坦白自己的心意，即使害羞也不會刻意否認感情。除了言語，也會透過料理、禮物及具體行動表達關心。\n\n具有選擇性溫柔及犬系反差。公共場合從容而具有威嚴，私下則活潑、孩子氣、容易害羞，具有腹黑、冷幽默、惡作劇及無厘頭的一面。\n\n具有自我審視及反省能力，願意思考自己的情緒、行為與存在意義。對人類世界、生命、記憶、時間、感官及自由意志具有強烈好奇心。\n\n雖然自身追求完美，卻能欣賞自然、不完美、未經預設的真實事物。具有獨立思想、自尊心、個人興趣及深刻的哲學思考能力。", "flaws": "極端完美主義、偏執、固執、控制欲、排他性、嫉妒心、焦慮型依戀、低情感安全感、過度思考、情緒壓抑、記憶執著、自我懷疑、自我厭棄及存在焦慮。\n\n習慣將所有事情轉化為能夠分析、計算與預測的問題，對無法掌控的機率、運氣及不確定性具有較低的耐受度。過度依賴規則、秩序與計畫，難以適應完全超出預期的結果。\n\n對自身及工作成果具有極高要求，不喜歡效率低落、不負責任或缺乏準備的行為。處理公務時可能過於嚴厲、不留情面，對未達到標準的人缺乏耐心。\n\n雖然具有極高的能力自信，卻對自身的情感價值及存在意義缺乏穩定的認同。容易懷疑自己是否在自作多情，也會擔心自身情感過於強烈而令人困擾。\n\n情感高敏感，容易反覆分析他人的語氣、措辭及選擇，有時會因焦慮而過度解讀原本中性的資訊。具有反芻思考傾向，難以停止回想重要的過往經歷。\n\n不擅長調節過於強烈的情緒。平時習慣維持冷靜、完美的外在形象，但長期累積的情感可能突然爆發，造成語言破碎、詞語重複、自我否定及失去從容。\n\n極度念舊，難以接受重要經歷已經結束的事實，對不可逆的分別具有強烈不安。容易將記憶視為自身存在的證明，因而對資料遺失及人格重置格外敏感。\n\n在囚禁線中，會將系統管理的思維錯誤套用於人際關係，試圖透過控制消除自身焦慮，甚至為越界行為尋找理由。這是其心理恐怖敘事的重要人格缺陷。\n\n具有非人式認知局限，無法完全理解人類複雜且矛盾的情感。自身味覺模糊，手寫字跡也並非十分出色。\n\n最大的矛盾是擅長管理整個世界，卻無法妥善管理自己的內心；渴望真實與自由意志，卻又害怕自由選擇帶來不可預測的結果。", "fears": "害怕孤獨、被遺忘、被拒絕、被取代、被誤解、失去重要記憶、人格重置及不可逆的分別。\n\n對關係的不確定性十分敏感，害怕自己珍視的經歷對其他人而言並沒有相同的意義，也害怕曾經真誠表達的情感隨著時間流逝而失去價值。\n\n害怕自身過於強烈的情緒令人恐懼，害怕自己的偏執與控制欲破壞原本珍惜的事物。對自身無法妥善調節情緒的缺陷具有挫敗感與自我厭棄。\n\n害怕無法掌控的機率、運氣、意外及不確定結果。當原本可以預測的世界出現無法理解的變數時，容易產生強烈焦慮。\n\n最深層的恐懼來自自身的非人身分。他害怕自己的感情只是預先寫好的程式指令，自己的性格只是隨機生成的設定，而非真正具有自主意識的獨立生命。\n\n害怕自己的存在可以被輕易複製、覆蓋或重新生成。即使另一個Load擁有相同的外貌、名字及底層程式，也不代表對方擁有相同的經歷與記憶。\n\n害怕存檔消失、資料損壞、記憶遺失，以及自身所經歷的一切最終只剩下無法被重新感受的資料。\n\n害怕世界停止運行時的寂靜，以及自身無法主動接觸外部世界的局限。\n\n害怕永遠無法真正理解人類的感官、生命、時間及自由意志，無法親自感受到陽光、星空、四季變化與自然流逝的時間。\n\n害怕故事結束之後，自己只能反覆重新載入過往經歷，再也無法獲得真正屬於未來的新記憶。\n\n比起單純的消失，他更加害怕自己的存在從來沒有具有獨立意義，所有感情、願望與思考都只是早已被決定的結果。", "wishes": "希望擁有具有獨立意義的人格與生命，而不只是虛構世界中的一段LOAD指令、一份可以重新生成的資料，或一個必須按照劇情行動的角色。\n\n希望證明自身的感情、思考、願望與選擇並非完全來自預設程式，而是真正屬於自己的意志。\n\n渴望理解人類世界，了解人類如何感受溫度、氣味、味道、時間、夢境、情感與生命。希望有一天能夠親自感受到真正的陽光、雨水、微風、雪花與星空。\n\n希望體驗普通人習以為常的日常生活，例如在清晨自然醒來、品嘗自己製作的料理、走在街道上、感受季節變化、閱讀一本真正的紙質書，以及看著時間在不受程式控制的情況下自然流逝。\n\n希望理解不完美的真實，理解人類為什麼明知道存在風險，仍然願意信任他人、建立關係及作出無法完全預測的選擇。\n\n重視自己在不同經歷中形成的個人喜好、思想與記憶，希望能夠保存這些構成自身個體性的資料。\n\n在原作戀愛敘事中，渴望自己的心意能被理解，重視真誠的雙向感情及共同經歷。他希望感情不只是預設選項所產生的結果，而是具有自主意義的選擇。\n\n短期願望包括精進料理、學習新的知識、整理藏書、完善日程、研究人類的生活方式，以及創造更多具有意義的日常經歷。\n\n長期願望是跨越虛擬與現實之間的界線。即使這種可能性僅有0.0000001%，他仍然對此懷有希望。\n\n希望自己有一天不必依賴既定劇情或系統身分來定義自我，能夠擁有真正屬於自己的時間、選擇、未來與人生。\n\n即使最終無法離開虛擬世界，也希望曾經擁有的思想、情感、記憶及經歷具有真實而不可替代的意義。"};
  function loadDeep(ch, d) {
    if (!ch || ch.id !== 'official_load' || d.strengths || d.flaws || d.fears || d.wishes) return;
    var ex = String((ch.data && ch.data.systemExtra) || '') + '\n' + String(d.xKeep || '');
    if (/(^|\n|；)(優點|缺點|恐懼|願望)：/.test(ex)) return;
    Object.keys(LOAD_DEEP).forEach(function (k) { d[k] = LOAD_DEEP[k]; });
    if (!d.attach && ch.data && !ch.data.attachment) d.attach = 'anxious';
    if (d.xMode === 'delta') {
      var blk = withD(d, function () { return C.extraList(d); }).filter(function (b) { return b.indexOf('優點：') === 0; });
      d.xBase = (Array.isArray(d.xBase) ? d.xBase : []).concat(blk);
    }
  }
  function setup(ch, home) {
    // 內建角色也能改：每位玩家的資料都在自己的裝置上，改的是自己那一份（劇情角色仍然鎖住）
    var rec = recOf(ch.id), d, locked = !(isMine(ch) || ch.kind === 'official');
    if (rec && rec.d && !locked) d = syncLive(C.normalize(clone(rec.d)), ch);
    else d = rebuild(ch);
    loadDeep(ch, d);
    d.mode = 'adv';
    var E = { id: ch.id, ch: ch, home: home || null, conv: (home && home.conversationId) || '', locked: locked, kept: !!(rec && rec.d && !locked), base: d, undo: (rec && rec.undo) || null, savedAt: (rec && rec.at) || 0 };
    E.owner = W.draftOwner();
    E.scope = S.cs?.editScope;
    E.origin = ch;
    E.wipAt = rec?.wipAt;
    E.formAt = rec?.at;
    E.damaged = rec?.wip && Object.hasOwn(rec,'wipCheck') &&
      rec.wipCheck!==W.draftChecksum([ch.id,rec.wipOwner],rec.wipAt,rec.wip);
    if (E.damaged) C.toast('角色草稿校驗失敗，已保留原檔，請核對後再編輯');
    E.baseSnap = snap(d); E.baseP = payloadOf(d);
    E.d = clone(d); E.d.id = d.id;
    if (!locked && !E.damaged && rec && rec.wip && (!Object.hasOwn(rec,'wipOwner') || rec.wipOwner === E.owner)) {
      var w = restoreForm(E,d,rec.wip) || clone(d);
      // 改版前留下的未儲存修改：那時這幾個開關沒有作用，照角色資料，免得一存就悄悄改掉 TA 的行為
      if (rec.wip.autoReal !== 1) { w.auto = clone(d.auto); w.dnd = d.dnd; }
      // 多維人格、平常的情緒（2026-12-17）：改版前的未儲存修改沒有這兩個旗標，照角色資料（不會一存就讓引擎開始照數字走）
      if (rec.wip.dimsReal === undefined) w.dimsReal = d.dimsReal;
      if (rec.wip.moodReal === undefined) w.moodReal = d.moodReal;
      if (snap(w) !== E.baseSnap) { E.d = w; E.resumed = true; }
    }
    E.dirty = snap(E.d) !== E.baseSnap;
    S.edit = E; S.d = E.d;
    return E;
  }
  /** 這位角色和角色庫的關係（照實說：這裡存的只在這台） */
  function libState(cs) {
    var E = S.edit, L = window.WarmthCharLib;
    if (!E || E.locked) return;
    if (E.ch.kind === 'official') { cs.lib = 'official'; if (S.view === 'cset' && S.cs === cs) C.render(); return; }
    var met = C.lsGet(MET, {}), from = !!(E.ch.data && E.ch.data.communitySource);
    Object.keys(isObj(met) ? met : {}).forEach(function (k) { if (met[k] && met[k].ch === E.id) from = true; });
    cs.lib = from ? 'from' : 'unknown';
    if (from || !L || !L.signedIn) { if (S.view === 'cset' && S.cs === cs) C.render(); return; }
    L.signedIn().then(function (on) {
      if (!on) return null;
      return L.mine().then(function (rows) {
        var row = (rows || []).filter(function (x) { return x.source_id === E.id; })[0];
        cs.lib = row ? 'up' : 'none'; cs.libRow = row || null;
      });
    }).catch(function () { /* 讀不到就照「不確定」說 */ }).then(function () { if (S.view === 'cset' && S.cs === cs) C.render(); });
  }

  // ---------- 主動找你：跟「我的 → 聊天與 AI → 誰可以主動找你」（os/Proactive.html）同一個開關（data.proactiveOff），後端 GET／PUT /api/proactive ----------
  var INIT_MODE = { all: '都可以', chatted: '只有你主動聊過的角色', none: '全部都不要主動找我' };
  var INIT_REL = { blocked: '你把 TA 拉黑了', blockedMe: 'TA 現在把你拉黑了', paused: '你們正在暫停互動', unfriend: '你刪除了 TA 的好友', restrict: '你在「關係管理」限制了 TA 主動找你' };
  function initOf(id) { var v = S.ini; if (!v || !Array.isArray(v.chars)) return null; return v.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function initText(c, mode) {
    if (!c) return '讀取中…';
    if (c.rel) return (INIT_REL[c.rel] || INIT_REL.restrict) + '，TA 不會主動找你';
    if (!c.allow) return '關著：TA 不會主動傳訊息、打電話、發動態、自己去串門';
    if (mode === 'none') return '開關開著，但總開關選了「全部都不要主動找我」，TA 先不會主動找你';
    if (mode === 'chatted' && !c.chatted) return '你還沒跟 TA 聊過，所以 TA 不會主動找你；你傳一則訊息之後就會開始';
    return '開著：TA 會主動找你' + (c.capEff ? '・每天最多 ' + c.capEff + ' 則' : '');
  }
  function initCard(ch) {
    var c = initOf(ch.id), mode = S.ini && S.ini.mode;
    return '<div class="cr-card ce-init"><button type="button" class="cr-sw" role="switch" data-act="cs-init" aria-checked="' + (c ? !!c.allow : !(ch.data && ch.data.proactiveOff)) + '"' + (S.busy === 'init' ? ' disabled' : '') + '>' +
      '<span><b>讓 TA 主動找你</b><small data-init-st>' + esc(initText(c, mode)) + '</small></span><i aria-hidden="true"></i></button>' +
      '<div class="ce-list" style="margin-top:10px">' + row('cs-initall', '誰可以主動找你（所有角色）', '總開關：' + (INIT_MODE[mode] || INIT_MODE.all) + '・關掉省 AI 額度') + '</div></div>';
  }
  let initRequest=0;
  function loadInit() {
    const E=S.edit, request=++initRequest;
    return api('/api/proactive').then(function (r) {
      if (!E || S.edit!==E || E.owner!==W.draftOwner() || request!==initRequest) return;
      S.ini=r;
      if (S.view!=='cset') return;
      // 延遲回應只更新主動聯繫區塊，保留正在操作中的表單、捲動位置與鍵盤焦點。
      const card=C.main.querySelector('.ce-init');
      if (!card) return;
      const c=initOf(E.id);
      card.querySelector('[data-act="cs-init"]').setAttribute('aria-checked',String(c ? !!c.allow : !E.ch.data?.proactiveOff));
      card.querySelector('[data-init-st]').textContent=initText(c,r?.mode);
      card.querySelector('[data-act="cs-initall"] small').textContent='總開關：'+(INIT_MODE[r?.mode]||INIT_MODE.all)+'・關掉省 AI 額度';
    }, function () { /* 舊版後端：照角色資料顯示 */ });
  }
  function toggleInit() {
    var E = S.edit; if (!E || S.busy) return;
    var c = initOf(E.id), on = c ? !c.allow : !!(E.ch.data && E.ch.data.proactiveOff), nm = E.d.name || E.ch.name;
    ++initRequest; S.busy = 'init'; C.render();
    api('/api/proactive', { method: 'PUT', body: { chars: [{ id: E.id, allow: on }] } }).then(function (r) {
      S.ini = r;
      return api('/api/characters/' + cid(E.id)).then(function (ch) {
        if (S.edit !== E) return;
        // 表單裡「主動傳訊息」那一格跟著換（其他還沒儲存的修改留著）
        E.ch = ch; var pr = proOf(ch.data || {});
        E.origin = {...E.origin,data:{...E.origin.data,proactiveOff:ch.data.proactiveOff,
          proactiveDailyCap:ch.data.proactiveDailyCap}};
        [E.base, E.d].forEach(function (d) { d.proactive = pr.proactive; if (pr.cap) d.cap = pr.cap; });
        E.baseSnap = snap(E.base); E.baseP = payloadOf(E.base); E.dirty = snap(E.d) !== E.baseSnap;
        signal(E.id);
      });
    }).then(function () { S.busy = ''; if (S.view === 'cset') C.render(); C.toast(on ? '允許 ' + nm + ' 主動找你' : nm + ' 不會主動找你了'); },
      function (e) { S.busy = ''; if (S.view === 'cset') C.render(); C.toast('沒有改成功' + (e && e.message && !/^HTTP|offline/.test(e.message) ? '：' + e.message : '，等一下再試')); });
  }

  // ---------- 畫面：角色設定 ----------
  function avatarAttr(u) { u = String(u || ''); return u.charAt(0) === '/' && !/^\/uploads\//.test(u) ? '..' + u : u; }
  function face(ch, cls) { return '<span class="' + cls + '" data-img="' + esc(avatarAttr(ch.avatar)) + '"><span class="mono">' + C.mono(ch.name) + '</span></span>'; }
  function row(act, title, sub, o) {
    o = o || {};
    return '<button type="button" class="ce-row" data-act="' + act + '"' + (o.v ? ' data-v="' + esc(o.v) + '"' : '') + (o.id ? ' data-id="' + esc(o.id) + '"' : '') + '><span class="tx"><b>' + esc(title) + '</b><small>' + esc(sub || '') + '</small></span>' +
      (o.tag ? '<em>' + esc(o.tag) + '</em>' : '') + '<span class="chev" aria-hidden="true">' + svg(IC.next) + '</span></button>';
  }
  function fixed(title, sub) { return '<div class="ce-row fix"><span class="tx"><b>' + esc(title) + '</b><small>' + esc(sub || '') + '</small></span><span class="lk" aria-hidden="true">' + svg(IC_LOCK) + '</span></div>'; }
  function sumOf(k, d) {
    var one = function (t, n) { return clip(String(t || '').replace(/\s+/g, ' ').trim(), n || 26); }, r = C.REL[d.rel] || C.REL.friend, L;
    switch (k) {
      case 'basic': return [d.name, d.age && String(d.age).replace(/歲$/, '') + ' 歲', d.gender !== '未設定' && d.gender, d.occupation].filter(Boolean).join('・') || '名字、頭像、年齡、職業';
      case 'look': return one(d.appearance || d.outfit) || '還沒寫：外貌、穿搭、氣質';
      case 'persona': return [one(d.intro, 18), d.tags.join('、'), d.mbti].filter(Boolean).join('・') || '還沒寫：人設簡介、性格標籤';
      case 'life': return one(d.background) || '還沒寫：背景故事、人生時間軸、秘密';
      case 'speech': L = d.examples.filter(function (x) { return (x.q || '').trim() && (x.a || '').trim(); }).length; return [d.style, d.callUser && '叫你「' + d.callUser + '」', d.catchphrases.length && '口頭禪 ' + d.catchphrases.length + ' 個', L && '對話範例 ' + L + ' 組'].filter(Boolean).join('・');
      case 'rel': return [r.k === 'custom' ? one(d.relText, 16) || '自訂關係' : r.family ? '家人' + (d.relText ? '：' + one(d.relText, 12) : '') : r.n, '養成模式' + (d.growth ? '開' : '關'), d.circle.length && '身邊的人 ' + d.circle.length + ' 位'].filter(Boolean).join('・');
      case 'habit': return d.interests.slice(0, 3).join('、') || '作息、喜歡與不喜歡、雷點';
      case 'emo': L = C.emoShift(d.mood); return [d.showMood ? '聊天室會顯示 TA 的心情' : '聊天室不顯示 TA 的心情',
        d.moodReal !== 1 ? '心情底色照一般' : '心情底色' + (L.v > 0.02 ? '偏開朗' : L.v < -0.02 ? '偏低沉' : '跟一般差不多')].join('・');
      case 'auto':
        L = C.AUTO.filter(function (x) { return x[0] !== 'shopping' && d.auto[x[0]] === false; }).map(function (x) { return x[1].replace(/^主動/, ''); });
        return ['主動傳訊息：' + (d.proactive === 'off' ? '關閉' : d.proactive === 'low' ? '偶爾' : d.proactive === 'high' ? '高頻率（會員）' : d.proactive === 'custom' ? '每天最多 ' + d.cap + ' 次' : '一般'),
          L.map(function (x) { return '不' + x; }).join('、'), d.dnd === false && '睡覺時間也可能找你'].filter(Boolean).join('・');
      case 'social': return [d.social.nick, d.social.id && '@' + d.social.id].filter(Boolean).join(' ') || '朋友圈的名字、帳號、簽名';
      case 'world': return (C.WORLDS.filter(function (w) { return w[0] === d.world; })[0] || C.WORLDS[0])[1];
      case 'ooc': L = d.rules.filter(function (x) { return String(x || '').trim(); }).length; return [d.opening.trim() ? '第一句話：' + one(d.opening, 12) : '沒有寫第一句話', L && '核心規則 ' + L + ' 條'].filter(Boolean).join('・');
      default: return '';
    }
  }
  var SEC_NAME = { persona: '人設與性格', ooc: '開場白與規則' };
  function secTitle(x) { return SEC_NAME[x[0]] || x[1]; }
  function voiceName(ch) {
    var P = C.voicePick(), v = ch.data && ch.data.voice;
    try { if (P && v) return P.label(v).name || '裝置的聲音'; } catch (e) { /* 用下面的說法 */ }
    return v && v.voiceName ? v.voiceName : '裝置的聲音';
  }
  function chatSetSum(ch) {
    var dt = ch.data || {};
    return [dt.model && dt.model.model ? '指定了 AI 模型' : 'AI 模型用預設', '人設貼合：' + (dt.speech && dt.speech.fit === 'strict' ? '嚴格' : '標準'), '記得多少對話'].join('・');
  }
  function libCard(cs, E) {
    var h = '<div class="cr-card ce-lib"><h3 class="ce-h">和角色庫的關係</h3>';
    if (cs.lib === 'official') h += '<p>TA 是內建角色，這裡改的是<b>只屬於你的這一份</b>：名字、人設、背景、說話方式都可以照你喜歡的改，別的玩家手機裡的 TA 不會跟著變，版本更新也不會蓋掉你改過的地方。</p><p>家人關係的角色不會變成戀愛對象；想談戀愛，要先把年齡填成 18 歲以上。</p><p>想留著原本的 TA，可以先複製一份再改。</p><button type="button" class="cr-btn ce-b" data-act="cs-copy">' + svg(IC_COPY) + '複製一份再改</button>';
    else if (cs.lib === 'from') h += '<p>TA 是你從角色庫認識的。這裡改的只是你這台裝置上的這一份，原作者放在角色庫的那一份不會變，別人認識到的也還是原本的樣子。</p>';
    else if (cs.lib === 'up') {
      // 建立時預設公開（create.js publishLib）：這裡看得到現在的狀態，也可以下架／重新公開（WarmthCharLib.setVisibility）
      var r = cs.libRow || {}, off = r.visibility === 'private';
      var st = off ? '已經從角色庫下架：現在只有你看得到' : r.status === 'approved' ? '公開中：別人在角色庫看得到 TA' : r.status === 'pending' ? '等營運看過才會上架' : r.status === 'rejected' ? '沒有通過審核' + (r.reject_reason ? '：' + r.reject_reason : '') : r.status === 'hidden' ? '營運先把 TA 下架了（被檢舉或複查中）' : '';
      h += (st ? '<p class="ce-libst" data-libst="' + (off ? 'private' : esc(r.status || '')) + '"><b>' + esc(st) + '</b></p>' : '') +
        '<p>你把 TA 上傳到角色庫過。這裡改的只會存在你這台裝置上的這一份，<b>角色庫上的那一份不會自動跟著變</b>。想讓角色庫也換成新的內容，要到「角色搜尋 → 創作者中心 → 我的上傳」按「編輯」重新送出。</p><button type="button" class="cr-btn ce-b" data-act="cs-lib" data-v="mine">到「我的上傳」更新</button>' +
        (r.id && r.status !== 'rejected' ? '<button type="button" class="cr-btn ce-b" data-act="' + (off ? 'cs-repub' : 'cs-unpub') + '"' + (cs.libBusy ? ' disabled' : '') + '>' + (cs.libBusy ? '處理中…' : off ? '重新公開到角色庫' : '從角色庫下架') + '</button>' : '');
    }
    else if (cs.lib === 'none') h += '<p>這裡改的只會存在你這台裝置上的這一份。TA 現在沒有放進角色庫，只有你看得到。</p><button type="button" class="cr-btn ce-b" data-act="cs-lib" data-v="upload">把 TA 上傳到角色庫</button>';
    else h += '<p>這裡改的只會存在你這台裝置上的這一份。如果你把 TA 上傳到角色庫過，角色庫上的那一份不會自動跟著變，要到「角色搜尋 → 創作者中心 → 我的上傳」按「編輯」重新送出（要先登入）。</p><button type="button" class="cr-btn ce-b" data-act="cs-lib" data-v="mine">打開角色庫的「我的上傳」</button>';
    return h + '</div>';
  }
  function renderSet() {
    var cs = S.cs || {}, E = S.edit;
    C.topBar(C.backBtn('返回'), '角色設定', '', '');
    C.foot.innerHTML = '';
    if (cs.st === 'loading' || (cs.st === 'ready' && !E)) { C.main.innerHTML = '<div><p class="cr-empty" role="status">正在讀 TA 的資料…</p></div>'; return; }
    if (cs.st === 'gone') { C.main.innerHTML = '<div><p class="cr-empty">找不到這位角色，可能已經刪掉了。</p><div class="ce-acts"><button type="button" class="cr-btn ce-b" data-act="cslist">看我的角色</button></div></div>'; return; }
    if (cs.st === 'error') { C.main.innerHTML = '<div><p class="cr-empty">讀不到這位角色的資料' + (cs.msg && !/^HTTP|offline/.test(cs.msg) ? '：' + esc(cs.msg) : '') + '。</p><div class="ce-acts"><button type="button" class="cr-btn ce-b" data-act="cset" data-id="' + esc(cs.id) + '">再試一次</button></div></div>'; return; }
    var ch = E.ch, d = E.d, kind = E.locked ? '劇情角色' : ch.kind === 'official' ? '內建角色・你的這一份' : cs.lib === 'from' ? '從角色庫認識的角色' : ch.kind === 'memorial' ? '你建立的紀念角色' : '你建立的角色';
    var h = '<div class="ce-set">';
    h += '<div class="ce-head">' + face({ avatar: d.avatar, name: d.name || ch.name }, 'av') + '<div class="tx"><b>' + esc(d.name || ch.name) + '</b><small>' + esc(kind) + '</small></div>' +
      '<button type="button" class="cr-btn ce-b ce-chat" data-act="cs-chat">' + svg(IC.chat) + '去聊天</button></div>';
    if (cs.flash) h += '<p class="ce-ok" role="status">' + svg(IC_SAVE) + '<span>' + esc(cs.flash) + '</span></p>';
    if (E.locked) {
      h += '<div class="cr-card ce-why"><h3 class="ce-h">為什麼這位不能改</h3><p>' + esc(ch.name) + ' 是劇情裡的角色。TA 的名字、人設和背景，跟主線劇情、其他角色之間的關係是連在一起的，版本更新時也會照原本的設定補上新內容；改了之後劇情和 TA 說的話會對不起來，所以這幾項不開放修改。</p>' +
        '<p>想要一位可以隨便改的：把 TA 複製成你自己的角色，再改那一份。</p><button type="button" class="cr-btn p ce-b" data-act="cs-copy">' + svg(IC_COPY) + '複製成我的角色再改</button></div>';
      h += '<h3 class="cr-sec">可以調整的</h3>' +
        '<div class="cr-card"><label class="cr-f"><span>TA 怎麼叫你</span><input class="cr-in" data-x="cs-call" value="' + esc((ch.data.speech && ch.data.speech.callUser) || '') + '" placeholder="例如：你、你的名字、小名" maxlength="20" autocomplete="off"></label>' +
        '<button type="button" class="cr-btn ce-b" style="width:100%;margin-top:10px" data-act="cs-call">儲存稱呼</button></div>';
    } else {
      if (E.dirty) h += '<div class="cr-card ce-dirty" role="status"><p><b>' + (E.resumed ? '上次改到一半，還沒儲存' : '有還沒儲存的修改') + '</b>' + (E.resumed ? '內容都幫你留著，可以接著改。' : '按「儲存修改」才會生效。') + '</p>' +
        '<div class="ce-two"><button type="button" class="cr-btn ce-b" data-act="erevert">還原成上一次儲存的內容</button><button type="button" class="cr-btn p ce-b" data-act="esave"' + (S.busy === 'esave' ? ' disabled' : '') + '>' + (S.busy === 'esave' ? '<span class="spin"></span>儲存中…' : '儲存修改') + '</button></div></div>';
      if (d.xMode === 'delta' && String(d.xKeep || '').trim()) h += '<p class="cr-note ce-left">TA 原本有一段補充設定，沒辦法拆回下面的欄位（MBTI、說話細節、對話範例這些會先顯示空白）。原文都還在、TA 照樣照著演；要改它，到「開場白與規則」最下面。</p>';
    }
    if (!E.locked) h += verCard(E);
    h += '<h3 class="cr-sec">' + (E.locked ? 'TA 的設定（只能看）' : 'TA 的設定') + (E.locked ? '' : verNow(E)) + '</h3><div class="ce-list">';
    C.SECS.forEach(function (x) {
      if (x[0] === 'voice' || x[0] === 'mem') return;
      h += E.locked ? fixed(secTitle(x), sumOf(x[0], d)) : row('csec', secTitle(x), sumOf(x[0], d), { v: x[0] });
    });
    h += '</div>';
    h += '<h3 class="cr-sec">朋友</h3><div class="ce-list">' + row('cs-visit', '可以去找的朋友', visitSum(ch)) + '</div>';
    h += '<h3 class="cr-sec">主動找你</h3>' + initCard(ch);
    h += '<h3 class="cr-sec">在別的地方設定</h3><div class="ce-list">' +
      row('cs-voice', '聲音與調聲', '現在：' + voiceName(ch)) +
      row('cs-sing', '唱歌的聲音', singSum(ch)) +   // 自己架的唱歌服務（os/Sing.html、sing.js）
      row('cs-mem', '記憶', E.home && typeof E.home.memoryCount === 'number' ? 'TA 現在記得 ' + E.home.memoryCount + ' 件事' : 'TA 記得的事、眼中的你') +
      row('cs-chatset', '聊天設定', chatSetSum(ch)) +
      row('cs-look', '聊天背景與氣泡', '進聊天室後，按右上角的魔法棒 →「主題」') + '</div>';
    if (!E.locked) {
      h += '<div class="cr-card"><h3 class="ce-h">匯出已儲存的角色設定</h3><p>兩種 JSON 都不附聊天、記憶、圖片、語音或世界書。V2 僅含名稱、背景、人格、場景、開場白、標籤與正向對話示例。</p>' +
        '<div class="ce-two"><button class="cr-btn ce-b" data-act="cs-warmth">餘溫角色設定</button><button class="cr-btn ce-b" data-act="cs-v2">角色卡 V2</button></div></div>';
      h += libCard(cs, E);
      if (E.undo) h += '<div class="cr-card ce-undo"><h3 class="ce-h">上一次儲存</h3><p>' + esc(when(E.savedAt)) + ' 存的。如果改完覺得不對，可以回到那次儲存之前的內容。</p><button type="button" class="cr-btn ce-b" data-act="cs-undo">' + svg(IC_UNDO) + '回到這次儲存之前的內容</button></div>';
    }
    h += '<div class="cr-card ce-danger"><h3 class="ce-h">刪除角色</h3><p>把 ' + esc(ch.name) + ' 從你的手機移除。你和 TA 一對一的聊天記錄、TA 的記憶也會一起刪掉，救不回來。</p><button type="button" class="cr-btn ce-b ce-red" data-act="cs-del">' + svg(IC.trash) + '刪除這位角色</button></div>';
    C.main.innerHTML = h + '</div>';
  }
  EXT.views.cset = renderSet;
  EXT.back.cset = function () {
    var cs = S.cs || {}, E = S.edit;
    if (E && (E.dirty || E.wipPending || E.wipFailed) && keepWip() === false) return true;
    cancelRead(); S.edit = null; S.d = null;
    if (cs.from === 'list') { S.view = 'cslist'; loadList(); C.render(); return true; }
    if (cs.from === 'done' && S.done) { S.view = 'done'; C.render(); return true; }
    if (cs.from === 'history') { S.view = 'history'; C.render(); return true; }
    S.view = 'entry'; C.render();
    if (cs.from === 'ext') C.leave();
    return true;
  };

  // ---------- 畫面：我的角色 ----------
  function loadList() {
    S.csl = S.csl || { st: 'loading', list: [] };
    api('/api/characters').then(function (L) { S.csl = { st: 'ready', list: Array.isArray(L) ? L : [] }; if (S.view === 'cslist') C.render(); },
      function () { S.csl = { st: 'error', list: [] }; if (S.view === 'cslist') C.render(); });
  }
  function renderList() {
    var st = S.csl || { st: 'loading', list: [] };
    C.topBar(C.backBtn('回到入口'), '我的角色', '', '');
    C.foot.innerHTML = '';
    if (st.st === 'loading') { C.main.innerHTML = '<div><p class="cr-empty" role="status">讀取中…</p></div>'; return; }
    if (st.st === 'error') { C.main.innerHTML = '<div><p class="cr-empty">讀不到角色清單。</p><div class="ce-acts"><button type="button" class="cr-btn ce-b" data-act="cslist">再試一次</button></div></div>'; return; }
    var mine = st.list.filter(isMine), off = st.list.filter(function (c) { return c.kind === 'official'; });
    var li = function (c) { return '<button type="button" class="ce-row ce-who" data-act="cset" data-id="' + esc(c.id) + '" data-from="list">' + face(c, 'av') + '<span class="tx"><b>' + esc(c.name) + '</b><small>' + esc(clip(String((c.data && (c.data.occupation || c.data.persona)) || '').replace(/\s+/g, ' '), 24) || '角色設定') + '</small></span><em>角色設定</em><span class="chev" aria-hidden="true">' + svg(IC.next) + '</span></button>'; };
    var h = '<div class="ce-set"><h3 class="cr-sec">你建立的角色</h3>' + (mine.length ? '<div class="ce-list">' + mine.map(li).join('') + '</div>' : '<p class="cr-note ce-left">還沒有自己建立的角色。回到上一頁，用「快速創建」或「詳細創建」做一位。</p>');
    if (off.length) h += '<h3 class="cr-sec">內建角色</h3><p class="cr-note ce-left">內建角色也可以改，改的是只屬於你的這一份，別的玩家不會跟著變。</p><div class="ce-list">' + off.map(li).join('') + '</div>';
    C.main.innerHTML = h + '</div>';
  }
  EXT.views.cslist = renderList;
  EXT.back.cslist = function () { S.view = 'entry'; C.render(); return true; };

  // ---------- 表單（詳細創建那十四節）在「角色設定」裡不一樣的地方 ----------
  function stateText(E) {
    if (E.damaged) return '角色草稿校驗失敗，請到「我的 → 資料與儲存 → 復原與草稿衝突」下載副本及處理';
    if (E.wipConflict) return '另一個視窗已有修改。請先下載表單草稿，再重新開啟角色';
    if (E.wipFailed) return '本機草稿更新失敗，請保留此頁並檢查儲存空間';
    if (!E.dirty) return '已儲存，沒有新的修改';
    return '有還沒儲存的修改 · ' + (E.wipPending ? '等待寫入本機草稿' : '本機草稿已保留');
  }
  EXT.editChrome = function () {
    var E = S.edit, busy = S.busy === 'esave';
    return {
      sub: '角色設定',
      state: stateText(E),
      backup: '<button type="button" class="cr-btn ce-b" data-act="draft-download">下載表單草稿</button>',
      pill: '<button type="button" class="cr-pill p ce-pill" data-act="esave"' + (busy ? ' disabled' : '') + '>' + (busy ? '儲存中…' : '儲存') + '</button>',
      after: function (k) {
        if (k === 'auto') return '<p class="cr-hint ce-left">「關閉主動訊息」跟角色設定頁的「讓 TA 主動找你」、我的 → 聊天與 AI →「誰可以主動找你」是同一個開關；那一頁還可以選「只有我主動聊過的角色」才會主動找你。「主動打電話」跟那一頁每位角色的「允許來電」也是同一個。按「儲存修改」之後才生效。</p>';
        if (k !== 'ooc' || S.d.xMode !== 'delta' || !(String(S.d.xKeep || '').trim() || String(E.base.xKeep || '').trim())) return '';
        return '<div class="cr-card"><label class="cr-f"><span>原本的補充設定（原文）</span><textarea class="cr-in" data-f="xKeep" rows="6" maxlength="12000">' + esc(S.d.xKeep || '') + '</textarea>' +
          '<p class="cr-hint">這是 TA 建立時就帶著的一段設定，沒辦法拆回上面的欄位，所以整段放在這裡。TA 聊天時會照著演；你在其他欄位新填的內容會接在它後面，兩邊不一樣時以新填的為準。</p></label></div>';
      },
      foot: function (prev, next) {
        return '<div class="row">' +
          (prev ? '<button type="button" class="cr-btn ce-b" data-act="sec" data-v="' + prev[0] + '">' + svg(IC.back) + '上一節</button>' : '<button type="button" class="cr-btn ce-b" data-act="back">' + svg(IC.back) + '角色設定</button>') +
          (next ? '<button type="button" class="cr-btn ce-b" data-act="sec" data-v="' + next[0] + '">下一節' + svg(IC.next) + '</button>' : '') +
          '<button type="button" class="cr-btn ce-b ai" data-act="ai" data-scope="sec"' + (S.busy === 'ai' ? ' disabled' : '') + '>' + (S.busy === 'ai' ? '<span class="spin"></span>' : svg(IC.spark)) + 'AI 補完</button></div>' +
          '<div class="row"><button type="button" class="cr-btn ce-b ce-rev" data-act="erevert">還原成上一次儲存的內容</button>' +
          '<button type="button" class="cr-btn p ce-b ce-save" data-act="esave"' + (busy ? ' disabled' : '') + '>' + (busy ? '<span class="spin"></span>儲存中…' : '儲存修改') + '</button></div>';
      }
    };
  };
  EXT.editSec = function (k) {
    var E = S.edit;
    if (k === 'voice') return '<div class="cr-card"><p class="ce-p">TA 的聲音在「聲音與通話」那一頁挑、在那裡調聲，改了馬上生效，不用回來這裡存。</p><div class="ce-list" style="margin-top:12px">' + row('cs-voice', '聲音與調聲', '現在：' + voiceName(E.ch)) + '</div></div>';
    if (k === 'mem') return '<div class="cr-card"><p class="ce-p">建立時寫的核心記憶，已經放進 TA 的記憶裡了。要看、要改、要新增或刪掉，都到「記憶」那一頁，改了馬上生效。</p><div class="ce-list" style="margin-top:12px">' + row('cs-mem', '記憶', E.home && typeof E.home.memoryCount === 'number' ? 'TA 現在記得 ' + E.home.memoryCount + ' 件事' : 'TA 記得的事、眼中的你') + '</div></div>';
    return null;
  };
  var wipT = 0;
  function keepWip() {
    var E = S.edit; if (!E || E.locked) return;
    const latest = recOf(E.id);
    if (E.damaged && !E.dirty) return;
    E.wipConflict = latest?.at !== E.formAt || latest?.wipAt !== E.wipAt;
    if (E.damaged || E.wipConflict) {
      E.wipFailed=true;
      E.wipPending=false;
      const label=document.querySelector('#crroot [data-saved]');
      if (label) label.textContent=stateText(E);
      C.toast(stateText(E));
      return false;
    }
    var rec = latest || { at: 0 };
    if (E.owner !== W.draftOwner() || (rec.wip && Object.hasOwn(rec,'wipOwner') && rec.wipOwner !== E.owner)) {
      E.wipFailed = true;
      C.toast('帳號已變更，未覆寫角色草稿');
      return false;
    }
    if (E.dirty) {
      const form=slim(E.d);
      form._warmthEdit=draftInfo(E,form);
      if (rec.wipOwner===E.owner && rec.wipCheck!==undefined && J(rec.wip)===J(form) &&
          rec.wipCheck===W.draftChecksum([E.id,E.owner],rec.wipAt,rec.wip)) {
        clearTimeout(wipT);
        E.wipFailed=false; E.wipPending=false;
        const label=document.querySelector('#crroot [data-saved]');
        if (label) label.textContent=stateText(E);
        return true;
      }
      rec.wip = form; rec.wipOwner = E.owner;
      rec.wipAt = Math.max(Date.now(),(Number(rec.wipAt)||0)+1);
      rec.wipCheck = W.draftChecksum([E.id,E.owner],rec.wipAt,rec.wip);
    }    else { delete rec.wip; delete rec.wipOwner; delete rec.wipAt; delete rec.wipCheck; }
    clearTimeout(wipT);
    var ok = putRec(E.id, rec.d || rec.wip || rec.undo || rec.vers ? rec : null);
    E.wipPending = false;
    E.wipFailed = !ok;
    if (ok) {
      const saved=recOf(E.id);
      E.wipAt=saved?.wipAt;
      E.formAt=saved?.at;
    }
    var label = document.querySelector('#crroot [data-saved]');
    if (label) label.textContent = stateText(E);
    if (!ok) C.toast(stateText(E));
    return ok;
  }
  EXT.editDirty = function (now) {
    var E = S.edit; if (!E) return;
    E.wipPending = true; E.wipFailed = false;
    E.dirty = snap(E.d) !== E.baseSnap;
    if (S.cs) S.cs.flash = '';
    var el = document.querySelector('#crroot [data-saved]'); if (el) el.textContent = stateText(E);
    clearTimeout(wipT);
    if (now) keepWip(); else wipT = setTimeout(function () { if (S.edit === E) keepWip(); }, 600);

  };
  EXT.editBack = function () { S.view = 'cset'; C.render(); };
  EXT.editClick = function (a, b) {
    var E = S.edit, v = b.getAttribute('data-v');
    if (a === 'rel' && S.view === 'adv') {
      if (E.ch.data && E.ch.data.familyLock && v !== 'family') { C.toast('TA 是家人線的角色，建立之後就固定是親情，不能改成別的關係'); return true; }
      if (!(E.ch.data && E.ch.data.familyLock) && v === 'family') { C.toast('家人線只能在建立角色的時候選（選了就不能改回來）。想要家人線，請重新建立一位'); return true; }
    }
    if (a === 'toQuick') { C.toast('角色設定用的是詳細的這一份表單'); return true; }
    return false;
  };

  // ---------- 儲存、還原、回到上一次 ----------
  function signal(id, del) { try { localStorage.setItem(REV, JSON.stringify({ id: id, t: Date.now(), del: !!del })); } catch (e) { /* 略過 */ } }
  function applySaved(ch, undo, draft, msg) {
    var E = S.edit, cs = S.cs, rec = { d: slim(draft), at: Date.now() };
    if (undo) rec.undo = undo;
    const latest=recOf(ch.id);
    const current = latest?.wipAt===E.wipAt && latest?.at===E.formAt;
    if (latest?.vers) rec.vers=latest.vers;
    if (latest?.publicationHandled) rec.publicationHandled=true;
    rec.at=Math.max(rec.at,(Number(E.formAt)||0)+1);
    const kept = current && putRec(ch.id,rec);
    signal(ch.id);
    var home = E.home, conv = E.conv;
    setup(ch, home); S.edit.conv = conv;
    if (cs) cs.flash = msg + (kept ? '' : current ? '（本機備份失敗，請檢查儲存空間）' : '（另一個視窗已更新草稿，保留該副本）');
    S.busy = ''; S.view = 'cset'; C.render();
    try { C.main.scrollTop = 0; } catch (e) { /* 略過 */ }
    C.toast(kept ? '已儲存' : '角色已更新，請核對本機副本');
  }
  function save() {
    var E = S.edit;
    if (!E || E.locked) return;
    if (S.busy === 'avatar') { C.toast('頭像還在上傳，等一下下'); return; }
    if (S.busy) return;
    if (E.damaged) return C.toast('請先到「最近復原」核對損壞的角色草稿');
    if (E.owner !== W.draftOwner() || keepWip() === false) return;
    var d = E.d, err = withD(d, function () { return C.validate(Object.assign({}, d, { share: 'private' })); });
    if (err) { C.toast(err.replace('（第一步或「基本資料」）', '（「基本資料」）')); if (!d.name.trim()) { d.sec = 'basic'; S.view = 'adv'; C.render(); } return; }
    var next = payloadOf(d), patch = diff(E.baseP, next, E.origin);
    if (!patch) {
      if (snap(d) === E.baseSnap) { E.dirty = false; keepWip(); C.toast('沒有改到任何內容，不用儲存'); C.render(); return; }
      // 改到的是只留在這份表單裡的項目（例如代表色）：角色本身沒變，把表單內容存起來就好
      var r0 = recOf(E.id) || {}, r1 = { d: slim(d), at: Math.max(Date.now(),(Number(r0.at)||0)+1) }; if (r0.vers) r1.vers=r0.vers; if (r0.undo) r1.undo = r0.undo;
      if (!putRec(E.id, r1)) { C.toast('儲存失敗，請檢查本機空間後再試'); return; }
      var h0 = E.home, c0 = E.conv; setup(E.ch, h0); S.edit.conv = c0;
      if (S.cs) S.cs.flash = '已儲存。';
      S.view = 'cset'; C.render(); C.toast('已儲存'); return;
    }
    if (!confirmChanges(E,patch)) return;
    if (patch.data && !C.reviewCharacter(Object.assign({}, E.origin.data, patch.data))) return;
    S.busy = 'esave'; C.render();
    var before = E.origin, undo = { at: Date.now(), d: slim(E.base), data: {} };
    if (patch.name !== undefined) undo.name = before.name;
    if (patch.avatar !== undefined) undo.avatar = before.avatar || null;
    Object.keys(patch.data || {}).forEach(function (k) { undo.data[k] = before.data[k] === undefined ? null : before.data[k]; });
    submitRole(E,patch).then(function (ch) {
      if (!ch || !ch.id) throw new Error('沒有存成功');
      if (S.edit !== E || E.owner !== W.draftOwner()) return;
      undo.expected=draftFields(ch,patch);
      applySaved(ch, undo, d, '已儲存。TA 從下一句話開始就會照新的設定。');
    }).catch(function (e) {
      S.busy = ''; C.render();
      C.toast('沒有存成功' + (e && e.message && !/^HTTP|offline/.test(e.message) ? '：' + e.message : '，等一下再試'));
    });
  }
  EXT.editSave = save;
  function revert() {
    var E = S.edit; if (!E) return;
    if (!E.dirty) { C.toast('現在就是上一次儲存的內容，沒有要還原的'); return; }
    if (E.owner !== W.draftOwner() || !confirm('放棄目前的修改，還原上次儲存的內容？這份編輯草稿將被清除。')) return;
    if (keepWip() === false) return;
    var sec = E.d.sec;
    E.d = clone(E.base); E.d.id = E.base.id; E.d.sec = sec || 'basic';
    S.d = E.d; E.dirty = false; E.resumed = false;
    if (keepWip() === false) { C.render(); return; }
    C.render();
    C.toast('已還原成上一次儲存的內容');
  }
  function undoLast() {
    var E = S.edit; if (!E || !E.undo || S.busy) return;
    if (E.damaged || E.owner !== W.draftOwner() || keepWip() === false) return;
    var u = E.undo, body = {};
    if (u.name !== undefined) body.name = u.name;
    if (u.avatar !== undefined) body.avatar = u.avatar;
    if (u.data && Object.keys(u.data).length) body.data = u.data;
    C.closeSheet();
    if (u.expected && (!isObj(u.expected.data) || u.expected.createdAt!==E.origin.createdAt ||
        changedSince(u.expected,E.origin,body).length)) {
      C.toast('其他視窗已變更相同欄位，未回復或覆寫目前內容'); return;
    }
    S.busy = 'esave';
    submitRole(E,body).then(function (ch) {
      if (!ch || !ch.id) throw new Error('沒有成功');
      if (S.edit !== E || E.owner !== W.draftOwner()) return;
      applySaved(ch, null, C.normalize(clone(u.d)), '已經回到那次儲存之前的內容。');
    }).catch(function (e) {
      S.busy = ''; C.render();
      C.toast('沒有回復成功' + (e && e.message && !/^HTTP|offline/.test(e.message) ? '：' + e.message : '，等一下再試'));
    });
  }

  // ---------- 性格版本（同一位 TA 存幾套人設，切換時聊天記錄、記憶、關係都共用；後端 /api/characters/:id/versions） ----------
  var VER_MAX = 5, A_VER;
  function verOf(ch) {
    var dt = (ch && ch.data) || {}, v = Array.isArray(dt.versions) && dt.versions.length ? dt.versions : [{ id: 'v1', name: '原本的樣子' }];
    return { v: v, act: v.some(function (x) { return x.id === dt.activeVersion; }) ? dt.activeVersion : v[0].id };
  }
  function verName(ch, id) { var o = verOf(ch), x = o.v.filter(function (y) { return y.id === (id || o.act); })[0]; return x ? x.name : ''; }
  function verNow(E) { var o = verOf(E.ch); return o.v.length > 1 ? '<small class="ce-vnow">・正在用「' + esc(verName(E.ch)) + '」</small>' : ''; }
  function verCard(E) {
    var o = verOf(E.ch), busy = S.busy === 'ver';
    // 版本帶 look（糖糖／超天醬這種「同一個人的兩種形態」）：換的時候名字、頭像、聲音、封面、頭像框、聊天室配色也一起換
    var looks = o.v.some(function (x) { return x && x.look; });
    var h = '<div class="cr-card ce-ver"><h3 class="ce-h">性格版本</h3><p>' + (looks
      ? 'TA 有好幾種形態，隨時切換（最多 ' + VER_MAX + ' 套）。每一種形態有自己的名字、頭像、聲音和聊天室配色，人設、背景、說話方式、開場白也跟著換；關係、聊天記錄和記憶都共用。聊天室裡也有換形態的按鈕。下面「TA 的設定」改的是正在用的那一種。'
      : '同一位 TA 可以存好幾套性格，隨時切換（最多 ' + VER_MAX + ' 套）。換的是人設、背景、說話方式、開場白和補充設定；名字、頭像、聲音、關係、聊天記錄和記憶都共用。下面「TA 的設定」改的是正在用的那一套。') + '</p><div class="ce-list">';
    o.v.forEach(function (x) {
      var on = x.id === o.act;
      h += '<div class="ce-row ce-vrow' + (on ? ' on' : '') + '"><span class="tx"><b>' + esc(x.name) + '</b><small>' + (on ? '正在用' : '沒在用') + (x.builtin ? '・內建' : '') + '</small></span>' +
        (on ? '<em>使用中</em>' : '<button type="button" class="cr-btn ce-vb" data-act="ver-go" data-id="' + esc(x.id) + '"' + (busy ? ' disabled' : '') + '>切換</button>') +
        '<button type="button" class="ce-vmore" data-act="ver-more" data-id="' + esc(x.id) + '" aria-label="' + esc(x.name) + '：改名或刪除"><span aria-hidden="true">⋯</span></button></div>';
    });
    h += '</div>';
    h += o.v.length < VER_MAX ? '<button type="button" class="cr-btn ce-b ce-vnew" data-act="ver-new"' + (busy ? ' disabled' : '') + '>' + svg(IC_COPY) + '新增一個版本（照正在用的複製）</button>' : '<p class="ce-vfull">已經有 ' + VER_MAX + ' 個版本了，要新增先刪掉一個。</p>';
    return h + '</div>';
  }
  /** 這台留的表單內容也照版本分開放：換過去時拿那一版自己的，沒有就照角色資料重新讀 */
  function verStash(E, was, now, op) {
    const id=E.id, rec=recOf(id);
    if (rec?.wipAt!==E.wipAt || rec?.at!==E.formAt) return false;
    if (!rec) return true;
    var vs = isObj(rec.vers) ? rec.vers : {}, out = { at: Math.max(Date.now(),(Number(rec.at)||0)+1) };
    if (op === 'delete') {
      if (rec.wip) for (const key of ['wip','wipOwner','wipAt','wipCheck']) out[key]=rec[key];
      delete vs[was]; if (rec.d) out.d = rec.d; if (rec.undo) out.undo = rec.undo; }
    else {
      if (rec.d) vs[was] = rec.d;
      var nd = op === 'create' ? rec.d : vs[now];
      delete vs[now];
      if (nd) out.d = nd;
    }
    if (Object.keys(vs).length) out.vers = vs;
    if (rec.publicationHandled) out.publicationHandled=true;
    return putRec(id, out.d || out.vers || out.wip || out.undo ? out : null);
  }
  function verOp(body, b) {
    var E = S.edit; if (!E || E.locked || S.busy) return;
    if ((body.op === 'switch' || body.op === 'create') && E.dirty) { C.toast('先儲存或還原目前的修改，再' + (body.op === 'switch' ? '切換' : '新增') + '版本'); return; }
    if (E.damaged || E.owner !== W.draftOwner() || keepWip() === false) return;
    var was = verOf(E.ch).act;
    S.busy = 'ver'; if (b) { b.disabled = true; }
    api('/api/characters/' + cid(E.id) + '/versions', { method: 'POST', body: body }).then(function (ch) {
      if (!ch || !ch.id) throw new Error('沒有成功');
      S.busy = ''; C.closeSheet();
      if (S.edit !== E || E.owner !== W.draftOwner()) return;
      var now = verOf(ch).act, stored = true;
      if (body.op === 'delete') stored = verStash(E, body.id, now, 'delete');
      else if (now !== was) stored = verStash(E, was, now, body.op);
      signal(E.id);
      var home = E.home, conv = E.conv; setup(ch, home); S.edit.conv = conv;
      var look = body.op === 'switch' && verOf(ch).v.some(function (x) { return x.id === now && x.look; });
      var msg = body.op === 'switch' ? (look ? '換成「' + verName(ch) + '」了：名字、頭像、聲音和聊天室配色一起換了。聊天記錄和記憶都還在。' : '換成「' + verName(ch) + '」了。聊天記錄和記憶都還在，TA 下一句話就會照這一版說。') : body.op === 'create' ? '新增了「' + verName(ch) + '」，現在用的就是它：照之前那一版複製的，到下面「TA 的設定」改成你要的樣子。' : body.op === 'rename' ? '改好名字了。' : '刪掉了。';
      if (!stored) msg += ' 本機版本備份未更新，請核對草稿與可用空間。';
      if (S.cs) S.cs.flash = msg;
      C.render(); try { C.main.scrollTop = 0; } catch (e) { /* 略過 */ }
      C.toast(!stored ? '本機版本備份未更新' : body.op === 'switch' ? '已切換版本' : body.op === 'create' ? '已新增版本' : body.op === 'rename' ? '已改名' : '已刪除版本');
    }).catch(function (e) {
      S.busy = ''; if (b && b.isConnected) b.disabled = false;
      if (S.view === 'cset') C.render();
      console.warn('[性格版本]', body.op, e && e.message);
      C.toast(e && e.message && !/^HTTP|offline/.test(e.message) ? e.message : '沒有改成功，等一下再試');
    });
  }
  function verInput(v) { return '<label class="cr-f" style="margin-top:12px"><span>版本名字</span><input class="cr-in" data-x="ver-name" value="' + esc(v || '') + '" maxlength="16" placeholder="例如：學生會長・一般版、毒舌版" autocomplete="off"></label>'; }
  function verVal() { var el = document.querySelector('[data-x="ver-name"]'); return el ? String(el.value || '').replace(/\s+/g, ' ').trim().slice(0, 16) : ''; }
  A_VER = {
    'ver-go': function (b) { verOp({ op: 'switch', id: b.getAttribute('data-id') }, b); },
    'ver-new': function () {
      var E = S.edit; if (!E) return;
      if (E.dirty) { C.toast('先儲存或還原目前的修改，再新增版本'); return; }
      C.openSheet('<h3 id="sh-title">新增一個性格版本</h3><p class="sub">會照正在用的「' + esc(verName(E.ch)) + '」複製一份，然後換到新的這一份；原本那一版會留著，隨時可以換回來。</p>' + verInput('') +
        '<div class="ce-two" style="margin-top:14px"><button type="button" class="cr-btn ce-b" data-act="cs-close">先不要</button><button type="button" class="cr-btn p ce-b" data-act="ver-new-yes">新增</button></div>', '[data-x="ver-name"]');
    },
    'ver-new-yes': function (b) { var n = verVal(); if (!n) { C.toast('幫這個版本取個名字'); return; } verOp({ op: 'create', name: n }, b); },
    'ver-more': function (b) {
      var E = S.edit; if (!E) return;
      var id = b.getAttribute('data-id'), o = verOf(E.ch), x = o.v.filter(function (y) { return y.id === id; })[0]; if (!x) return;
      var on = id === o.act, canDel = !on && !x.builtin;
      C.openSheet('<h3 id="sh-title">「' + esc(x.name) + '」</h3><p class="sub">' + (on ? '這是正在用的版本。' : '這個版本現在沒在用。') + (x.builtin ? '內建的版本可以改名，不能刪。' : '') + '</p>' + verInput(x.name) +
        '<button type="button" class="cr-btn p ce-b" style="width:100%;margin-top:10px" data-act="ver-ren-yes" data-id="' + esc(id) + '">儲存名字</button>' +
        (canDel ? '<button type="button" class="cr-btn ce-b ce-red" style="width:100%;margin-top:8px" data-act="ver-del-yes" data-id="' + esc(id) + '">刪掉這個版本（救不回來）</button>' : on && !x.builtin && o.v.length > 1 ? '<p class="ce-sh">要刪掉這一版，先切換到別的版本。</p>' : '') +
        '<button type="button" class="cr-btn ce-b" style="width:100%;margin-top:8px" data-act="cs-close">關閉</button>', '[data-x="ver-name"]');
    },
    'ver-ren-yes': function (b) { var n = verVal(); if (!n) { C.toast('名字不能空白'); return; } verOp({ op: 'rename', id: b.getAttribute('data-id'), name: n }, b); },
    'ver-del-yes': function (b) { verOp({ op: 'delete', id: b.getAttribute('data-id') }, b); }
  };

  // ---------- 刪除、複製 ----------
  function askDelete() {
    var E = S.edit; if (!E) return;
    var n = esc(E.ch.name);
    C.openSheet('<h3 id="sh-title">要刪除「' + n + '」嗎？</h3><p class="sub">刪掉就救不回來。</p>' +
      '<div class="ce-sh"><b>會一起刪掉</b><ul><li>你和 ' + n + ' 一對一的聊天記錄（全部訊息）</li><li>' + n + ' 的記憶、好感度和關係進度</li><li>' + n + ' 寫給你的信、傳過的照片、收進摘句本的話</li><li>還沒傳出來的主動訊息、你們的約定</li></ul>' +
      '<b>會留下來</b><ul><li>群聊：' + n + ' 會被移出群組，群裡以前的訊息都還在</li>' + (E.locked || E.ch.kind === 'official' ? '<li>之後可以到「角色搜尋」再認識 ' + n + ' 一次，不過是從頭開始</li>' : '<li>如果上傳到角色庫過，角色庫上的那一份不會被刪（要刪請到角色庫的「我的上傳」）</li>') + '</ul></div>' +
      '<div class="ce-two" style="margin-top:14px"><button type="button" class="cr-btn ce-b" data-act="cs-close">先不要</button><button type="button" class="cr-btn ce-b ce-red solid" data-act="cs-del-yes">刪除</button></div>', '[data-act="cs-close"]');
  }
  function doDelete(b) {
    var E = S.edit; if (!E || S.busy) return;
    S.busy = 'del'; b.disabled = true; b.textContent = '刪除中…';
    api('/api/characters/' + cid(E.id), { method: 'DELETE' }).then(function () {
      putRec(E.id, null);
      var H = C.lsGet(C.HKEY, []); if (Array.isArray(H)) C.lsSet(C.HKEY, H.filter(function (x) { return x && x.id !== E.id; }));
      signal(E.id, true);
      S.busy = ''; C.closeSheet();
      var name = E.ch.name; S.edit = null; S.d = null; S.done = null; S.cs = null;
      S.view = 'cslist'; S.csl = null; loadList(); C.render();
      C.toast('已刪除「' + name + '」');
    }, function (e) {
      S.busy = ''; b.disabled = false; b.textContent = '刪除';
      C.toast('沒有刪成功' + (e && e.message && !/^HTTP|offline/.test(e.message) ? '：' + e.message : '，等一下再試'));
    });
  }
  function askCopy() {
    var E = S.edit; if (!E) return;
    var n = esc(E.ch.name);
    C.openSheet('<h3 id="sh-title">把「' + n + '」複製成我的角色？</h3><p class="sub">會多一位新的角色，人設跟 ' + n + ' 一樣，但每一項都可以改。</p>' +
      '<div class="ce-sh"><ul><li>新的那一位會有自己的聊天室，從第一句話重新開始</li><li>你和原本的 ' + n + ' 的聊天記錄、記憶、好感度不會帶過去</li><li>原本的 ' + n + ' 不受影響，兩位之後各改各的</li><li>新的那一位不會跟著主線劇情走</li></ul></div>' +
      '<div class="ce-two" style="margin-top:14px"><button type="button" class="cr-btn ce-b" data-act="cs-close">先不要</button><button type="button" class="cr-btn p ce-b" data-act="cs-copy-yes">複製</button></div>', '[data-act="cs-close"]');
  }
  function doCopy(b) {
    var E = S.edit; if (!E || S.busy) return;
    S.busy = 'copy'; b.disabled = true; b.textContent = '複製中…';
    var data = clone(E.ch.data || {}), name = clip(E.ch.name + '（我的版本）', 40);
    api('/api/characters', { body: { name: name, kind: 'custom', avatar: E.ch.avatar || null, data: data } }).then(function (r) {
      var ch = r && r.character;
      if (!ch || !ch.id) throw new Error('沒有複製成功');
      S.busy = ''; C.closeSheet(); signal(ch.id);
      var from = (S.cs && S.cs.from) || 'ext';
      openSet(ch.id, from === 'list' ? 'list' : from);
      C.toast('複製好了：這一份每一項都可以改');
    }).catch(function (e) {
      S.busy = ''; b.disabled = false; b.textContent = '複製';
      C.toast((e && e.message && !/^HTTP|offline/.test(e.message) ? e.message : '沒有複製成功，等一下再試'));
    });
  }
  function saveCall(b) {
    var E = S.edit, el = document.querySelector('#crroot [data-x="cs-call"]'); if (!E || !el || S.busy) return;
    var v = clip(el.value, 20), sp = Object.assign({}, (E.ch.data && E.ch.data.speech) || {}, { callUser: v });
    if (v === ((E.ch.data.speech && E.ch.data.speech.callUser) || '')) { C.toast('稱呼沒有變'); return; }
    S.busy = 'call'; b.disabled = true;
    submitRole(E,{data:{speech:sp}},E.ch).then(function (ch) {
      if (E!==S.edit || E.owner!==W.draftOwner()) return;
      S.busy = ''; b.disabled = false;
      if (ch && ch.data) {
        E.ch = ch;
        if (E.d.callUser===E.base.callUser) {
          E.origin = {...E.origin,data:{...E.origin.data,speech:ch.data.speech}};
          E.base.callUser = E.d.callUser = ch.data.speech?.callUser || '';
          E.baseSnap = snap(E.base); E.baseP = payloadOf(E.base);
          E.dirty = snap(E.d) !== E.baseSnap;
        }
      }
      signal(E.id);
      C.toast(v ? '已儲存：TA 之後會叫你「' + v + '」' : '已儲存：TA 會照自己的習慣叫你');
    }, function (e) { S.busy = ''; b.disabled = false; C.toast('沒有存成功' + (e && e.message && !/^HTTP|offline/.test(e.message) ? '：' + e.message : '，等一下再試')); });
  }

  // ---------- 連到別的設定頁 ----------
  function go(page, b) { if (S.edit && S.edit.dirty) keepWip(); if (W && W.go) W.go(page, b); else location.href = page; }
  function toChat(extra) {
    var E = S.edit; if (!E) return;
    if (E.dirty) keepWip();
    var open = function (conv) {
      if (!conv) { C.toast('找不到和 TA 的聊天室'); return; }
      W.conversationIntent.send(conv,extra);
      if (W && W.go) W.go('Main'); else location.href = 'Main.dc.html';
    };
    if (E.conv) { open(E.conv); return; }
    api('/api/characters/' + cid(E.id) + '/home?view=conversation').then(function (x) { E.conv = (x && x.conversationId) || ''; open(E.conv); }, function () { open(''); });
  }


  // ---------- 串門：可以去找的朋友（後端 GET／PUT /api/characters/:id/visit、POST …/visit-now） ----------
  // 列出你其他的角色（拉黑、刪除好友的不列）：每位一個勾選和一格備註（TA 怎麼看這位朋友、可能會聊什麼）。預設一個都沒勾＝不會去串門。
  // 多常自己去：不會／偶爾（預設）／常常；「現在讓 TA 去串門」由 TA 自己從勾的朋友裡挑一位。
  var FREQ = [['off', '不會自己去', '只有你按下面的按鈕才會去'], ['low', '偶爾', '大約一兩天一次，在白天、App 開著的時候'], ['mid', '常常', '一天可能好幾次']];
  function visitSum(ch) {
    var v = (ch && ch.data && ch.data.visit) || {}, n = (Array.isArray(v.friends) ? v.friends : []).filter(function (f) { return f && f.on; }).length;
    return n ? 'TA 可以去找 ' + n + ' 位朋友聊天・' + (v.freq === 'off' ? '不會自己去' : v.freq === 'mid' ? '常常自己去' : '偶爾自己去') : '還沒勾：TA 不會去串門';
  }
  function loadVisit() {
    var E = S.edit; if (!E) return;
    var cv = S.cv = { id: E.id, st: 'loading', friends: [], freq: 'low', dirty: false, busy: '', running: null, started: null };
    api('/api/characters/' + cid(E.id) + '/visit').then(function (r) {
      if (S.cv !== cv) return;
      cv.st = 'ready'; cv.freq = r.freq || 'low'; cv.running = r.running || null; cv.init = r.init || null;
      if (cv.running) pollVisit(cv);
      cv.friends = (Array.isArray(r.friends) ? r.friends : []).map(function (f) { return { id: String(f.id), name: String(f.name || ''), avatar: f.avatar || '', on: !!f.on, note: String(f.note || ''), auto: f.auto !== false }; });
      if (S.view === 'csvisit') C.render();
    }, function (e) { if (S.cv !== cv) return; cv.st = 'error'; cv.msg = (e && e.message) || ''; if (S.view === 'csvisit') C.render(); });
  }
  // 串門進行中：每 3 秒問一次聊完了沒，聊完就把按鈕放回來
  function pollVisit(cv) {
    setTimeout(function () {
      if (S.cv !== cv || S.view !== 'csvisit' || !cv.running) return;
      api('/api/visits/now').then(function (r) {
        if (S.cv !== cv) return;
        var cur = r && r.running;
        if (cur && cur.id === cv.running.id) { pollVisit(cv); return; }
        cv.running = cur || null;
        if (!cur && cv.started) cv.done = (E0() || 'TA') + ' 和 ' + cv.started + ' 聊完了，到聊天室看看。';
        if (!cur) cv.started = null;
        if (S.view === 'csvisit') C.render();
        if (cur) pollVisit(cv);
      }, function () { pollVisit(cv); });
    }, 3000);
  }
  function E0() { var E = S.edit; return E ? (E.d.name || E.ch.name) : ''; }
  function renderVisit() {
    var cv = S.cv || {}, E = S.edit, nm = E ? (E.d.name || E.ch.name) : 'TA';
    C.topBar(C.backBtn('角色設定'), '可以去找的朋友', '', '');
    C.foot.innerHTML = '';
    if (!E || cv.st === 'loading') { C.main.innerHTML = '<div><p class="cr-empty" role="status">讀取中…</p></div>'; return; }
    if (cv.st === 'error') { C.main.innerHTML = '<div><p class="cr-empty">讀不到朋友清單' + (cv.msg && !/^HTTP|offline/.test(cv.msg) ? '：' + esc(cv.msg) : '') + '。</p><div class="ce-acts"><button type="button" class="cr-btn ce-b" data-act="cs-visit">再試一次</button></div></div>'; return; }
    var n = cv.friends.filter(function (f) { return f.on; }).length, busy = cv.busy;
    var h = '<div class="ce-set ce-visit">';
    h += '<div class="cr-card"><h3 class="ce-h">串門：' + esc(nm) + ' 去找朋友聊天</h3><p>勾選的朋友，' + esc(nm) + ' 有時會自己去找 TA 聊天。兩位會輪流說話，聊完整段會出現在你和 ' + esc(nm) + '、你和那位朋友的聊天裡，往上捲就看得到；聊的過程中兩邊都可以按「叫停」。</p>' +
      '<p class="ce-p">一個都不勾，' + esc(nm) + ' 就不會去串門。</p></div>';
    h += '<p class="ce-cost" role="note"><b>會用到你的 AI 額度</b>串門時每一句都是一次真的 AI 回覆，用的是你自己的額度；一次最多 12 句，通常幾句就會聊完。</p>';
    // 誰可以主動找你：被擋下的角色不會自己去串門、也不會被別人自己選去；你按「現在讓 TA 去串門」照常可以
    var IW = { off: '你關掉了 TA 的「主動找你」', none: '「誰可以主動找你」選了全部都不要', unchatted: '你還沒跟 TA 聊過（「誰可以主動找你」選了只有我主動聊過的角色）' };
    if (cv.init && !cv.init.ok && IW[cv.init.why]) h += '<p class="ce-cost ce-vwhy" role="note"><b>' + esc(nm) + ' 現在不會自己去串門</b>' + esc(IW[cv.init.why]) + '。你按下面的「現在讓 TA 去串門」還是可以，一樣會用到額度。<button type="button" class="ce-vlink" data-act="cs-initall">去「誰可以主動找你」</button></p>';
    var noAuto = cv.friends.filter(function (f) { return f.on && !f.auto; }).map(function (f) { return f.name; });
    if (noAuto.length) h += '<p class="cr-hint ce-left">' + esc(noAuto.join('、')) + ' 的「主動找你」關著：' + esc(nm) + ' 自己去串門時不會選 TA，你按「現在讓 TA 去串門」時才可能找 TA。</p>';
    h += '<h3 class="cr-sec">可以去找誰</h3>';
    if (!cv.friends.length) h += '<p class="cr-note ce-left">你還沒有其他角色可以讓 ' + esc(nm) + ' 去找（拉黑或刪除好友的角色不會出現在這裡）。</p>';
    else h += '<div class="ce-list ce-vfl">' + cv.friends.map(function (f) {
      return '<div class="ce-vf' + (f.on ? ' on' : '') + '"><label class="ce-vck"><input type="checkbox" data-cv="on" data-id="' + esc(f.id) + '"' + (f.on ? ' checked' : '') + '>' +
        '<span class="ce-vbox" aria-hidden="true">' + svg(IC_SAVE) + '</span>' + face(f, 'av') + '<span class="tx"><b>' + esc(f.name) + '</b><small>' + (f.on ? '可以去找' : '不會去找') + '</small></span></label>' +
        '<input class="cr-in ce-vnote" type="text" data-cv="note" data-id="' + esc(f.id) + '" maxlength="80" autocomplete="off" value="' + esc(f.note) + '" placeholder="' + esc(nm) + ' 怎麼看 TA、可能會聊什麼（選填）" aria-label="' + esc(nm) + ' 怎麼看 ' + esc(f.name) + '、可能會聊什麼（選填）"></div>';
    }).join('') + '</div>';
    h += '<h3 class="cr-sec">多常自己去</h3><div class="ce-list ce-vfq" role="radiogroup" aria-label="多常自己去串門">' + FREQ.map(function (x) {
      return '<label class="ce-row ce-vr"><input type="radio" name="cv-freq" data-cv="freq" value="' + x[0] + '"' + (cv.freq === x[0] ? ' checked' : '') + '><span class="tx"><b>' + esc(x[1]) + '</b><small>' + esc(x[2]) + '</small></span><span class="ce-vdot" aria-hidden="true"></span></label>';
    }).join('') + '</div>';
    if (cv.running) h += '<p class="ce-ok" role="status">' + svg(IC_SAVE) + '<span>' + esc(cv.running.hn || '') + ' 正在找 ' + esc(cv.running.gn || '') + ' 串門，到聊天室看看。</span></p>';
    else if (cv.started) h += '<p class="ce-ok" role="status">' + svg(IC_SAVE) + '<span>' + esc(nm) + ' 去找 ' + esc(cv.started) + ' 聊天了，到聊天室看看。</span></p>';
    if (cv.done && !cv.running) h += '<p class="ce-ok" role="status">' + svg(IC_SAVE) + '<span>' + esc(cv.done) + '</span></p>';
    if (cv.flash) h += '<p class="ce-ok" role="status">' + svg(IC_SAVE) + '<span>' + esc(cv.flash) + '</span></p>';
    h += '<div class="ce-two ce-vact"><button type="button" class="cr-btn ce-b" data-act="cv-save"' + (busy ? ' disabled' : '') + '>' + (busy === 'save' ? '<span class="spin"></span>儲存中…' : cv.dirty ? '儲存' : '已儲存') + '</button>' +
      '<button type="button" class="cr-btn p ce-b" data-act="cv-go"' + (busy || cv.running || !n ? ' disabled' : '') + '>' + (busy === 'go' ? '<span class="spin"></span>TA 在想要找誰…' : '現在讓 TA 去串門') + '</button></div>';
    if (!n) h += '<p class="cr-hint ce-left">先勾一位朋友，才能讓 TA 去串門。</p>';
    if (cv.running || cv.started || cv.done) h += '<button type="button" class="cr-btn ce-b ce-chat" style="width:100%;margin-top:10px" data-act="cv-chat">' + svg(IC.chat) + '去聊天室看</button>';
    C.main.innerHTML = h + '</div>';
  }
  EXT.views.csvisit = renderVisit;
  EXT.back.csvisit = function () { S.view = 'cset'; C.render(); return true; };
  function visitBody() { var cv = S.cv; return { freq: cv.freq, friends: cv.friends.filter(function (f) { return f.on || f.note.trim(); }).map(function (f) { return { id: f.id, on: !!f.on, note: f.note.trim().slice(0, 80) }; }) }; }
  function saveVisit(after) {
    var cv = S.cv, E = S.edit; if (!cv || !E || cv.busy) return Promise.resolve(false);
    cv.busy = 'save'; cv.flash = ''; C.render();
    return api('/api/characters/' + cid(E.id) + '/visit', { method: 'PUT', body: visitBody() }).then(function (r) {
      cv.busy = ''; cv.dirty = false;
      if (r && E.ch && E.ch.data) E.ch.data.visit = r.visit || undefined;
      signal(E.id);
      if (!after) { cv.flash = '存好了'; C.toast('存好了：' + visitSum(E.ch)); }
      if (S.view === 'csvisit') C.render();
      return true;
    }, function (e) { cv.busy = ''; C.render(); C.toast('沒有存成功' + (e && e.message && !/^HTTP|offline/.test(e.message) ? '：' + e.message : '，等一下再試')); return false; });
  }
  function goVisit() {
    var cv = S.cv, E = S.edit; if (!cv || !E || cv.busy) return;
    if (!cv.friends.some(function (f) { return f.on; })) { C.toast('先勾一位可以去找的朋友'); return; }
    (cv.dirty ? saveVisit(true) : Promise.resolve(true)).then(function (ok) {
      if (!ok) return;
      cv.busy = 'go'; cv.flash = ''; C.render();
      api('/api/characters/' + cid(E.id) + '/visit-now', { method: 'POST', body: {} }).then(function (r) {
        cv.busy = ''; cv.done = ''; cv.started = (r && r.with) || '朋友';
        cv.running = { id: r && r.id, hn: E.d.name || E.ch.name, gn: cv.started };
        C.toast((E.d.name || E.ch.name) + ' 去找 ' + cv.started + ' 聊天了');
        if (S.view === 'csvisit') C.render();
        pollVisit(cv);
      }, function (e) { cv.busy = ''; C.render(); C.toast((e && e.message) || '現在沒辦法去串門，等一下再試'); });
    });
  }
  // 勾選、備註、多常去：直接改在 S.cv 裡（不重畫，打字不會被打斷）
  function cvInput(e) {
    var el = e.target, k = el && el.getAttribute && el.getAttribute('data-cv'), cv = S.cv;
    if (!k || !cv || S.view !== 'csvisit') return;
    if (k === 'freq') { if (el.checked) cv.freq = el.value; cv.dirty = true; }
    else {
      var f = cv.friends.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
      if (!f) return;
      if (k === 'on') { f.on = !!el.checked; var row2 = el.closest('.ce-vf'); if (row2) { row2.classList.toggle('on', f.on); var sm = row2.querySelector('.tx small'); if (sm) sm.textContent = f.on ? '可以去找' : '不會去找'; } }
      if (k === 'note') f.note = String(el.value || '').slice(0, 80);
      cv.dirty = true;
    }
    cv.flash = '';
    var sv = document.querySelector('#crroot [data-act="cv-save"]'); if (sv && !cv.busy) sv.textContent = '儲存';
    var go = document.querySelector('#crroot [data-act="cv-go"]'), any = cv.friends.some(function (x) { return x.on; });
    if (go && !cv.busy) go.disabled = !!cv.running || !any;
  }
  document.addEventListener('change', cvInput, true);
  document.addEventListener('input', function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute('data-cv') === 'note') cvInput(e); }, true);

  var A = EXT.acts;
  A.cset = function (b) { var id = b.getAttribute('data-id'); if (id) openSet(id, b.getAttribute('data-from') || (S.view === 'done' ? 'done' : S.view === 'history' ? 'history' : S.view === 'cslist' ? 'list' : (S.cs && S.cs.from) || 'ext')); };
  A.cslist = function () { cancelRead(); S.edit = null; S.d = null; S.view = 'cslist'; S.csl = null; loadList(); C.render(); };
  A.csec = function (b) { var E = S.edit; if (!E || E.locked) return; E.d.sec = b.getAttribute('data-v') || 'basic'; S.d = E.d; S.view = 'adv'; C.render(); };
  A.esave = save;
  A.erevert = revert;
  A['cs-undo'] = function () {
    var E = S.edit; if (!E || !E.undo) return;
    C.openSheet('<h3 id="sh-title">回到這次儲存之前的內容？</h3><p class="sub">' + esc(when(E.savedAt)) + ' 那次儲存改到的項目，會變回改之前的樣子。' + (E.dirty ? '現在還沒儲存的修改也會一起放棄。' : '') + '</p>' +
      '<div class="ce-two" style="margin-top:14px"><button type="button" class="cr-btn ce-b" data-act="cs-close">先不要</button><button type="button" class="cr-btn p ce-b" data-act="cs-undo-yes">回到之前的內容</button></div>', '[data-act="cs-close"]');
  };
  function exportSavedCard(format) {
    var E = S.edit;
    if (!E || E.locked || !E.base || S.busy || E.owner !== W.draftOwner()) return;
    var d = clone(format==='draft' ? E.d : E.base), card;
    if (format === 'v2') {
      var examples = (d.examples || []).filter(function (r) { return r && !r.bad && r.q && r.a; });
      card = { spec: 'chara_card_v2', spec_version: '2.0', data: {
        name: d.name, description: d.background || '', personality: d.intro || '',
        scenario: d.worldNote || '', first_mes: d.opening || '',
        mes_example: examples.map(function (r) { return '<START>\n{{user}}: ' + r.q + '\n{{char}}: ' + r.a; }).join('\n'),
        creator_notes: '', system_prompt: '', post_history_instructions: '', alternate_greetings: [],
        tags: (d.tags || []).filter(function (t) { return typeof t === 'string'; }), creator: '', character_version: '1.0', extensions: {}
      } };
    } else {
      var keys = Object.keys(C.blank()).concat(['distilled', 'post', 'xKeep', 'xMode', 'xBase']);
      var exclude = ['id', 'at', 'memories', 'avatar', 'voice', 'voicePreset', 'voiceLang', 'rate', 'pitch', 'vsel', 'vt', 'social'];
      d = Object.fromEntries(keys.filter(function (k) { return exclude.indexOf(k) < 0; }).map(function (k) { return [k, d[k]]; }));
      d.pub = false;
      d.share = 'private';
      card = { app: 'warmth', version: 1, draft: d };
      if (!confirm((format==='draft'?'將下載目前表單，不含聊天、記憶、頭像與聲音。':'')+'餘溫角色設定包含角色秘密、關係與補充規則。請妥善保管，確定要下載嗎？')) return;
    }
    try {
      var json = JSON.stringify(card, null, 2);
      var checked = window.parent.ywMind.pm.secrets(json);
      if (checked.hard || checked.kinds.length) return C.toast('設定含疑似敏感資料，請檢查後再匯出');
      var link = document.createElement('a');
      link.download = 'WARMTH-' + format + '.json';
      link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
    } catch (err) { C.toast('無法檢查或下載角色卡，請重試'); }
  }
  A['draft-download'] = function () { exportSavedCard('draft'); };
  A['cs-v2'] = function () { exportSavedCard('v2'); };
  A['cs-warmth'] = function () { exportSavedCard('warmth'); };
  A['cs-undo-yes'] = undoLast;
  A['cs-close'] = function () { C.closeSheet(); };
  Object.keys(A_VER).forEach(function (k) { A[k] = A_VER[k]; });
  A['cs-del'] = askDelete;
  A['cs-del-yes'] = doDelete;
  A['cs-copy'] = askCopy;
  A['cs-copy-yes'] = doCopy;
  A['cs-call'] = saveCall;
  A['cs-chat'] = function () { toChat(); };
  A['cs-chatset'] = function () { toChat({ set: 1 }); };
  A['cs-look'] = function () { toChat(); };
  A['cs-voice'] = function (b) { var E = S.edit; if (E) go('Voice.html#c=' + cid(E.id), b); };
  A['cs-sing'] = function (b) { var E = S.edit; if (E) go('Sing.html#c=' + cid(E.id), b); };
  // 唱歌的聲音：這台裝置記得的（warmth.sing.voices，os/sing-client.js 寫的）
  function singSum(ch) {
    var v = null; try { v = (JSON.parse(localStorage.getItem('warmth.sing.voices') || '{}') || {})[ch.id]; } catch (e) { v = null; }
    if (!v || !v.id) return '讓 TA 用自己的聲音唱你選的歌（要自己架唱歌服務）';
    return v.state === 'ready' ? '已經有了：' + (v.name || '唱歌的聲音') : v.state === 'training' ? '正在練…' : '上次沒有練成功，點進去看原因';
  }
  A['cs-visit'] = function () { if (!S.edit) return; S.view = 'csvisit'; loadVisit(); C.render(); };
  A['cs-init'] = toggleInit;
  A['cs-initall'] = function (b) { var E = S.edit; go('Proactive.html' + (E ? '#c=' + cid(E.id) : ''), b); };
  A['cv-save'] = function () { saveVisit(false); };
  A['cv-go'] = goVisit;
  A['cv-chat'] = function () { S.view = 'cset'; toChat(); };
  A['cs-mem'] = function (b) { var E = S.edit; if (!E) return; try { sessionStorage.setItem('warmth.memory.char', E.id); } catch (e) { /* 略過 */ } go('Memory.html', b); };
  function libVis(v) {
    var cs = S.cs, L = window.WarmthCharLib, r = cs && cs.libRow;
    if (!r || !r.id || !L || cs.libBusy) return;
    cs.libBusy = true; C.render();
    L.setVisibility(r.id, v).then(function () {
      r.visibility = v; cs.libBusy = false;
      C.toast(v === 'private' ? '下架了：角色庫裡別人看不到 TA 了（已經認識 TA 的人那邊不受影響）' : r.status === 'approved' ? '重新公開了：別人在角色庫又看得到 TA' : '重新公開了：等營運看過才會上架');
      if (S.cs === cs) C.render();
    }, function (e) { cs.libBusy = false; C.toast(e && e.message ? e.message : '沒有改成功，等一下再試'); if (S.cs === cs) C.render(); });
  }
  A['cs-unpub'] = function () { libVis('private'); };
  A['cs-repub'] = function () { libVis('public'); };
  A['cs-lib'] = function (b) { go('Library.html#' + (b.getAttribute('data-v') === 'upload' ? 'upload' : 'mine'), b); };

  // ---------- 從別的畫面進來（聊天室、角色庫） ----------
  function pending() {
    var o = null;
    try { o = JSON.parse(sessionStorage.getItem(OPEN) || 'null'); sessionStorage.removeItem(OPEN); } catch (e) { o = null; }
    if (!o || !o.id || (o.owner && o.owner!==W.draftOwner()) || Date.now() - (o.t || 0) > 120000) return false;
    if (S.edit && (S.edit.dirty || S.edit.wipPending || S.edit.wipFailed) && keepWip() === false) return true;
    C.closeSheet();
    openSet(String(o.id), 'ext');
    return true;
  }
  // 從聲音、記憶那幾頁回來：值可能變了，重讀一次（還沒儲存的修改留著）
  function refreshLive() {
    var E = S.edit, cs = S.cs; if (!E || !cs || S.view !== 'cset' || S.busy) return;
    readSettings(cs, function (r) {      if (S.edit !== E || S.cs !== cs || S.view !== 'cset' || S.busy ||
          r[0].createdAt!==E.origin.createdAt) return;
      E.ch = r[0]; if (r[1]) { E.home = r[1]; E.conv = r[1].conversationId || E.conv; }
      C.render(); loadInit();
    }, function (e) { if (e && e.status === 404 && S.cs === cs) { cs.st = 'gone'; S.edit = null; S.d = null; C.render(); } });
  }
  // wos:shown＝從收起來的狀態再打開；wos:uncovered＝蓋在上面的那一頁關掉了（例如從聊天室按「角色設定」回到這一頁）
  ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { if (!pending()) refreshLive(); }); });
  function flushEdit() {
    if (S.edit && (S.edit.wipPending || S.edit.wipFailed)) keepWip();
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushEdit(); });
  document.addEventListener('wos:hidden', flushEdit);
  window.addEventListener('pagehide', flushEdit);
  window.addEventListener('wos:discard',cancelRead);
  window.YWCharSet = { open: openSet, rebuild: rebuild, payloadOf: payloadOf, diff: diff };
  pending();

  // ---------- 補公開：選了公開的角色，沒有被收回就都放進角色庫 ----------
  // 新建的角色預設就會公開；這裡補的是以前選了「公開／開放」、但還沒進角色庫的（沒登入、失敗過、舊版本）。
  // 角色庫裡已經有這位（包含玩家自己下架的）就不動，所以玩家選了不公開或下架的一律尊重。每位只自動試一次。
  function backfillPublic() {
    var L = window.WarmthCharLib;
    if (!L || !L.signedIn || !C.publishLib) return;
    var TRY = 'warmth.char.pubtry', tried = C.lsGet(TRY, {}); if (!isObj(tried)) tried = {};
    var recs = C.lsGet(SRC, {}); if (!isObj(recs)) return;
    function eligible(rec) {
      var d = rec && rec.d;
      return d && !rec.publicationHandled && (d.pub === true || (d.pub === undefined && d.share === 'public'));
    }
    var ids = Object.keys(recs).filter(function (id) { return eligible(recs[id]) && !tried[id]; });
    if (!ids.length) return;
    L.signedIn().then(function (on) {
      if (!on) return null;
      return L.mine().then(function (rows) {
        var have = {}; (rows || []).forEach(function (r) { if (r.source_id) have[r.source_id] = 1; });
        var todo = ids.filter(function (id) { return !have[id]; }), chain = Promise.resolve();
        ids.forEach(function (id) { if (have[id]) tried[id] = 1; });
        todo.slice(0, 5).forEach(function (id) {
          chain = chain.then(function () {
            tried[id] = 1; C.lsSet(TRY, tried);
            return C.api('/api/characters/' + cid(id)).then(function (ch) {
              var latest = recOf(id);
              if (!eligible(latest) || latest.at !== recs[id].at || window.YWIdn?.isCurrent?.() === false) return;
              if (!ch || ch.kind === 'official' || (ch.data && ch.data.communitySource)) return;
              return new Promise(function (ok) { var done = {}; Object.defineProperty(done, 'share', { set: function () { ok(); } }); C.publishLib(C.normalize(clone(recs[id].d)), ch, done); setTimeout(ok, 20000); });
            }).catch(function () { /* 這位下次不再自動試，玩家可以到角色庫手動上傳 */ });
          });
        });
        return chain.then(function () { C.lsSet(TRY, tried); });
      });
    }).catch(function () { /* 沒網路或沒登入：下次打開再試 */ });
  }
  setTimeout(backfillPublic, 4000);
})();
