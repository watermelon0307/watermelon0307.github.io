/* 聊天：話題中心（os/chat-topics.js）
   - 入口：輸入框旁的「話題」鍵（Main.dc.html 的 data-tp="open"），不用進應用商店、也不用開「＋」。
   - 面板：一般話題／深度話題／聊天梗／我的；搜尋、分類篩選、為你推薦（換一批）、隨機抽一個；收藏、最近使用、不感興趣（隱藏）、
     自訂話題、批量匯入 TXT／JSON、繁／簡切換。題庫在 topics-data.js（node tools/topics/build.mjs 產生），第一次打開面板才載入。
   - 傳送：
       單則：填進輸入框，你確認（可以改）再按送出；太長或有換行的，先開編輯框改好再送。
       連發（①②③）：每一段是一則獨立訊息，不會合成一則；預設等 TA 回完再送下一段，也可以自己按「傳送下一則」。
       小遊戲：送出開場與規則（含勝負條件），聊天上方出現「遊戲中」條，按「結束遊戲」送出結束的話。
       深度話題：TA 回答之後，聊天上方出現幾個追問（引用 TA 剛剛的話），要不要繼續由你決定。
   - 戀愛向的話題（題庫標 [r]）只在 /api/theater/gate 說「成年帳號、而且這個角色允許」時出現；問不到、示範模式一律不出現。
     學生（校園鎖）角色只會看到友情與一般話題。自訂與匯入的話題也一樣檢查。
   - 資料只存在這台裝置（localStorage「warmth.topics.v1」）；不碰任何 API 金鑰，也不呼叫 AI。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__ywTopics) return;
  window.__ywTopics = true;

  var KEY = 'warmth.topics.v1';
  var F = { r: 1, f: 2, multi: 4, game: 8, deep: 16 };
  var CIRC = '①②③④⑤⑥⑦⑧⑨⑩';
  var PARTS = /[①②③④⑤⑥⑦⑧⑨⑩]/;
  var PAGE = 40, MAX_CUSTOM = 500, MAX_DRAFT = 300;
  // 和 tools/topics/build.mjs 的 ROMANCE 一樣：自訂、匯入的話題也用它判斷
  var ROMANCE = /寶寶|寶貝|老公|老婆|親愛的|男朋友|女朋友|男友|女友|戀愛|戀人|告白|表白|曖昧|交往|約會|結婚|嫁給|嫁你|娶你|求婚|親親|親嘴|接吻|親你|吻你|抱著睡|一起睡|吃醋|情侶|官宣|心動|撩|追求|追我|追你|喜歡你(?![的推說做講選畫寫用這那穿家剛])|愛你|我愛|佔有慾|占有慾|對象|宝宝|宝贝|老婆|亲爱的|男朋友|女朋友|恋爱|恋人|告白|表白|暧昧|交往|约会|结婚|嫁给|求婚|亲亲|亲嘴|接吻|吃醋|情侣|官宣|心动|爱你|我爱|占有欲|对象/;
  var CAT_N = { gen: '一般話題', deep: '深度話題', meme: '聊天梗' };

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__tp) return;
    var root = W.root();
    if (!root) return;
    inst.__tp = true;

    // ---------- 小工具 ----------
    var LS = null;
    try { LS = window.localStorage; } catch (e) { LS = null; }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function nameOf(who) { var c = chOf(who); return (c && c.name) || (inst.CH && inst.CH[who] && inst.CH[who].name) || 'TA'; }
    function cidOf(who) { var c = chOf(who); return c && c.id ? String(c.id) : 'k:' + who; }
    function fnv(s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }
    function norm(s) { return String(s).replace(/[\s，。！？、；：「」『』（）()…～~,.!?;:'"“”‘’—\-·・]/g, '').toLowerCase(); }
    function arr(x) { return Array.isArray(x) ? x : []; }
    function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
    function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function nowMs() { try { return typeof inst.now === 'function' ? Number(inst.now()) || Date.now() : Date.now(); } catch (e) { return Date.now(); } }
    var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

    // ---------- 這台裝置存的東西 ----------
    function load() {
      var o = {};
      try { o = JSON.parse((LS && LS.getItem(KEY)) || '{}') || {}; } catch (e) { o = {}; }
      return { fav: arr(o.fav), recent: arr(o.recent), hidden: arr(o.hidden), custom: arr(o.custom), use: obj(o.use), hans: o.hans === true || o.hans === false ? o.hans : null, fic: !!o.fic, wait: o.wait !== false, game: obj(o.game), tab: o.tab || 'gen', deepLog: obj(o.deepLog), pos: okPos(o.pos) };
    }
    // 面板的位置與大小（拖曳標題列移動、拖右下角改大小）：存成聊天畫面的比例，換裝置方向也放得下；null＝貼底的原樣
    function okPos(p) {
      if (!p || typeof p !== 'object') return null;
      var o = {}, ok = true;
      ['x', 'y', 'w', 'h'].forEach(function (k) { var v = Number(p[k]); if (!isFinite(v) || v < 0 || v > 1) ok = false; o[k] = v; });
      return ok && o.w > 0.2 && o.h > 0.2 ? o : null;
    }
    var ST = load();
    function save() {
      ST.recent = ST.recent.slice(0, 80); ST.hidden = ST.hidden.slice(-3000); ST.custom = ST.custom.slice(0, MAX_CUSTOM);
      var dl = Object.keys(ST.deepLog); if (dl.length > 400) dl.sort(function (a, b) { return ST.deepLog[a].at - ST.deepLog[b].at; }).slice(0, dl.length - 400).forEach(function (k) { delete ST.deepLog[k]; });
      try { if (LS) LS.setItem(KEY, JSON.stringify(ST)); return true; } catch (e) { console.warn('[topics] 存不進 localStorage', e && e.name); flash('話題紀錄存不進這台裝置（空間可能滿了）'); return false; }
    }
    function favSet() { var o = {}; ST.fav.forEach(function (id) { o[id] = 1; }); return o; }
    function hidSet() { var o = {}; ST.hidden.forEach(function (id) { o[id] = 1; }); return o; }

    // ---------- 簡體 ----------
    function globalHans() { try { return LS && LS.getItem('warmth.lang') === 'zh-Hans'; } catch (e) { return false; } }
    function hansOn() { return ST.hans == null ? globalHans() : ST.hans; }
    var hansP = null;
    function hansReady() { return !!(window.YWHans && typeof window.YWHans.conv === 'function'); }
    function loadHans() {
      if (hansReady()) return Promise.resolve(true);
      if (!hansP) hansP = addScript('../yw-hans.js').then(function (ok) { if (!ok || !hansReady()) { hansP = null; return false; } return true; });
      return hansP;
    }
    function toHans(s) { return hansOn() && hansReady() ? window.YWHans.conv(String(s)) : String(s); }

    function addScript(src) {
      return new Promise(function (res) {
        var old = document.querySelector('script[data-tp-src="' + src + '"]');
        if (old) old.remove();
        var sc = document.createElement('script');
        sc.src = src; sc.setAttribute('data-tp-src', src);
        sc.onload = function () { res(true); };
        sc.onerror = function () { sc.remove(); res(false); };
        document.head.appendChild(sc);
      });
    }

    // ---------- 題庫 ----------
    var DATA = null, SUBS = [], SUBI = {}, ITEMS = [], BYID = {}, loading = null;
    function kindOf(b) { return b & F.game ? 'game' : b & F.multi ? 'multi' : b & F.deep ? 'deep' : 'one'; }
    function flatOf(it) {
      if (it.k === 'game') return it.t[0] + '\n' + it.t[1] + '\n勝負：' + it.t[2];
      if (it.k === 'multi') return it.t.map(function (p, i) { return CIRC.charAt(i) + p; }).join('\n');
      return String(it.t);
    }
    function mkItem(sid, cat, b, t, extra) {
      var it = { s: sid, c: cat, b: b, t: t, k: kindOf(b), tm: (extra && extra.tm) || '', fest: (extra && extra.fest) || '' };
      it.id = (extra && extra.id) || ('b' + fnv(sid + '|' + JSON.stringify(t)));
      it.q = norm(flatOf(it));
      if (extra && extra.who) it.who = extra.who;
      if (extra && extra.custom) it.custom = true;
      return it;
    }
    function index(D) {
      DATA = D; SUBS = arr(D.subs); SUBI = {};
      SUBS.forEach(function (s) { SUBI[s.id] = s; });
      ITEMS = arr(D.items).map(function (a) { var s = SUBS[a[0]]; return s ? mkItem(s.id, s.c, a[1] | 0, a[2], { tm: a[3], fest: a[4] }) : null; }).filter(Boolean);
      reindexCustom();
    }
    var CUSTOM = [];
    function reindexCustom() {
      CUSTOM = ST.custom.map(function (c) { return c && c.id && c.t ? mkItem(c.s || 'my', c.c || 'gen', c.b | 0, c.t, { id: c.id, who: c.who || '', custom: true }) : null; }).filter(Boolean);
      BYID = {};
      ITEMS.forEach(function (it) { BYID[it.id] = it; });
      CUSTOM.forEach(function (it) { BYID[it.id] = it; });
    }
    function loadData() {
      if (DATA) return Promise.resolve(DATA);
      if (window.YWTopicData) { index(window.YWTopicData); return Promise.resolve(DATA); }
      if (!loading) {
        loading = addScript('topics-data.js').then(function (ok) {
          if (!ok || !window.YWTopicData) throw new Error(navigator.onLine === false ? '現在沒有網路，題庫還沒存到這台裝置' : '題庫檔案載入失敗');
          index(window.YWTopicData);
          return DATA;
        });
        loading.catch(function (e) { console.warn('[topics] 題庫載入失敗', e && e.message); loading = null; });
      }
      return loading;
    }

    // ---------- 戀愛向話題的門檻（18+，而且角色允許） ----------
    var GATE = {};
    function romOK(who) {
      if (!live()) return false;
      var g = GATE[cidOf(who)];
      return !!(g && g.ok);
    }
    function fetchGate(who) {
      var ch = chOf(who);
      if (!live() || !ch || !ch.id || typeof W.api !== 'function') return Promise.resolve(false);
      var id = String(ch.id), g = GATE[id];
      if (g && Date.now() - g.at < 5 * 60 * 1000) return Promise.resolve(g.ok);
      return W.api('/api/theater/gate?ids=' + encodeURIComponent(id)).then(function (r) {
        var c = r && Array.isArray(r.chars) ? r.chars.filter(function (x) { return x && String(x.id) === id; })[0] : null;
        var ok = !!(r && r.adult === true && !r.minor && c && c.romance === true);
        GATE[id] = { ok: ok, at: Date.now() };
        return ok;
      }, function (e) {
        console.warn('[topics] 問不到戀愛話題門檻，先全部藏起來', e && e.message);
        GATE[id] = { ok: false, at: Date.now() - 4 * 60 * 1000 };   // 一分鐘後再問
        return false;
      });
    }

    // ---------- 推薦 ----------
    var INTEREST = [
      [/音樂|歌|樂團|吉他|鋼琴|唱|作曲|DJ/, /音樂|歌|唱|樂器|演唱會|耳機|旋律/],
      [/遊戲|電玩|玩家|手遊|電競/, /遊戲|關卡|副本|手遊|電玩|玩家/],
      [/動漫|漫畫|二次元|動畫|番劇|宅/, /動漫|漫畫|動畫|二次元|番/],
      [/咖啡|甜點|料理|廚|烘焙|美食|吃貨/, /咖啡|甜點|料理|吃|餐|食物|烘焙|飲料/],
      [/書|閱讀|文學|詩|寫作|作家|圖書/, /書|讀|小說|詩|寫作|故事/],
      [/運動|籃球|足球|跑步|健身|游泳|網球|排球|棒球/, /運動|球|跑步|健身|游泳|比賽/],
      [/貓|狗|寵物|動物/, /貓|狗|寵物|動物/],
      [/旅行|旅遊|出國|攝影|相機/, /旅行|旅遊|風景|拍照|攝影|出國/],
      [/電影|影集|劇|導演|演員/, /電影|影集|劇|看片/],
      [/科學|物理|宇宙|天文|星空|程式|工程|機器人|AI/, /宇宙|星|科學|AI|程式|機器|未來/],
      [/畫|美術|設計|藝術|插畫/, /畫|藝術|設計|顏色/],
      [/學校|學生|高中|大學|校園|社團|同學/, /學校|上課|同學|考試|校園|老師|社團/],
      [/工作|上班|公司|醫生|律師|老闆|職場/, /工作|上班|同事|公司|職場/],
      [/花|植物|園藝|森林|海|自然/, /花|植物|海|自然|森林|天空/]
    ];
    var BIAS = [
      [/哲學|理性|深沉|成熟|冷靜|學者|思考|憂鬱|孤獨|沉穩|教授/, { deep: 1.2 }],
      [/活潑|開朗|搞笑|沙雕|幽默|調皮|元氣|中二|話癆|皮/, { meme: 1.1, abs: .4, rev: .4 }],
      [/溫柔|治癒|可愛|軟萌|撒嬌|黏人|害羞/, { kao: .9, daily: .5, emo: .4 }],
      [/毒舌|傲嬌|高冷|嘴硬|腹黑/, { rev: .6, chain: .6, quiz: .4 }],
      [/AI|人工智慧|機器人|程式|仿生/, { ai: 1.2, meta: .8 }]
    ];
    var STOP = /^(我們|你們|他們|什麼|一個|這個|那個|沒有|可以|就是|不是|因為|所以|但是|然後|現在|今天|真的|覺得|知道|怎麼|還是|已經|自己|一下|這樣|那樣|時候|喜歡|一起|如果|的話|還有|不會|不要|你的|我的|是不|有沒|一點|這麼|那麼|嗎？|好的|哈哈|嗯嗯|謝謝)$/;
    function festNow() {
      var d = new Date(), m = d.getMonth() + 1, day = d.getDate(), y = d.getFullYear(), o = {};
      if (m === 12 && day >= 15 && day <= 26) o.xmas = 1;
      if ((m === 12 && day >= 27) || (m === 1 && day <= 3)) o.newyear = 1;
      if (m === 2 && day >= 10 && day <= 15) o.valentine = 1;
      if ((m === 10 && day >= 24) || (m === 11 && day === 1)) o.halloween = 1;
      // 農曆節日（國曆日期）：春節、端午、七夕、中秋
      var L = { 2026: { lunar: '02-17', dragon: '06-19', qixi: '08-19', midautumn: '09-25' }, 2027: { lunar: '02-06', dragon: '06-09', qixi: '08-08', midautumn: '09-15' }, 2028: { lunar: '01-26', dragon: '05-28', qixi: '08-26', midautumn: '10-03' } }[y];
      if (L) Object.keys(L).forEach(function (k) {
        var p = L[k].split('-'), t = new Date(y, +p[0] - 1, +p[1]).getTime(), dd = (d.getTime() - t) / 864e5;
        if (k === 'lunar' ? dd >= -10 && dd <= 6 : dd >= -5 && dd <= 1) o[k] = 1;
      });
      return o;
    }
    function band() { var h = new Date().getHours(); return h < 5 ? 'late' : h < 11 ? 'morning' : h < 14 ? 'noon' : h < 18 ? 'afternoon' : h < 23 ? 'evening' : 'night'; }
    function threadOf(who) { var th = inst.state.threads && inst.state.threads[who]; return Array.isArray(th) ? th : []; }
    // TA 的語音訊息沒有 text，字在 voice.tx（語音很常見：每次回覆大多有一則變成語音）
    function msgText(m) { if (!m) return ''; if (typeof m.text === 'string' && m.text) return m.text; return m.voice ? String(m.voice.tx || m.voice.raw || '') : ''; }
    function context(who) {
      var ch = chOf(who), prof = '';
      try { prof = [ch && ch.name, ch && ch.description, ch && ch.tags && JSON.stringify(ch.tags), ch && ch.data && JSON.stringify(ch.data)].filter(Boolean).join(' ').slice(0, 6000); } catch (e) { prof = ''; }
      var kws = [], bias = {};
      INTEREST.forEach(function (p) { if (p[0].test(prof)) kws.push(p[1].source); });
      BIAS.forEach(function (p) { if (p[0].test(prof)) Object.keys(p[1]).forEach(function (k) { bias[k] = (bias[k] || 0) + p[1][k]; }); });
      // 聊天上下文：最近幾則訊息裡出現的詞（兩字一組）
      var th = threadOf(who), last = th.slice(-8).filter(function (m) { return m.from === 'me' || m.from === 'npc'; });
      var grams = {}, txt = last.map(msgText).join('\n');
      (txt.match(/[㐀-鿿]{2,}/g) || []).forEach(function (run) { for (var i = 0; i + 2 <= run.length; i++) { var g = run.slice(i, i + 2); if (!STOP.test(g)) grams[g] = (grams[g] || 0) + 1; } });
      var top = Object.keys(grams).sort(function (a, b) { return grams[b] - grams[a]; }).slice(0, 14);
      var lastM = th[th.length - 1], idle = lastM && lastM.ts ? nowMs() - Number(lastM.ts) : Infinity;
      var shortRun = last.slice(-4).filter(function (m) { return Array.from(msgText(m)).length < 8; }).length >= 4;
      return {
        who: who, cid: cidOf(who), name: nameOf(who), rom: romOK(who),
        kw: kws.length ? new RegExp(kws.join('|')) : null,
        ctx: top.length ? new RegExp(top.join('|')) : null,
        bias: bias, cold: !th.length || idle > 15 * 60 * 1000 || shortRun,
        band: band(), fest: festNow()
      };
    }
    function allowed(it, C, hid) {
      if (hid[it.id]) return false;
      if ((it.b & F.r) && !C.rom) return false;
      if (it.who && it.who !== C.cid) return false;
      return true;
    }
    function lastUsed() { var o = {}; ST.recent.forEach(function (r) { if (r && r.id && !o[r.id]) o[r.id] = r.at || 0; }); return o; }
    function halfDone(it, C) {   // 深度話題：3～30 天前和這個角色聊過、沒有追問下去
      var d = ST.deepLog[C.cid + '|' + it.id];
      if (!d || d.fu) return false;
      var age = (Date.now() - d.at) / 864e5;
      return age >= 3 && age <= 30;
    }
    function score(it, C, used, favs) {
      var s = Math.random() * 1.4;
      if (it.tm) s += it.tm === C.band || (it.tm === 'night' && C.band === 'late') || (it.tm === 'late' && C.band === 'night') || (it.tm === 'evening' && C.band === 'night') ? 3 : -7;
      if (it.fest) s += C.fest[it.fest] ? 3.5 : -9;
      if (C.kw && C.kw.test(it.q)) s += 1.6;
      s += (C.bias[it.c] || 0) + (C.bias[it.s] || 0);
      if (C.ctx && C.ctx.test(it.q)) s += 2.4;
      s += Math.min(2, (ST.use[it.s] || 0) * 0.12);
      if (favs[it.id]) s -= 1;
      var u = used[it.id];
      if (u) { var age = (Date.now() - u) / 864e5; if (age < 7) s -= 9 * (1 - age / 7); }
      if (C.cold) { if (it.c === 'gen' || it.s === 'kao' || it.s === 'game') s += 1.2; if (it.c === 'deep') s -= 0.8; }
      if (it.k === 'deep' && halfDone(it, C)) s += 2.2;
      if (it.who) s += 1.5;
      return s;
    }

    // ---------- 樣式 ----------
    function css() {
      if (document.getElementById('tp-css')) return;
      var st = document.createElement('style');
      st.id = 'tp-css';
      st.textContent = [
        '.tp-ov{position:absolute;inset:0;z-index:76;font-family:-apple-system,"PingFang TC","Noto Sans TC",system-ui,sans-serif;color:#EEF2FB;-webkit-tap-highlight-color:transparent}',
        '.tp-ov button,.tp-bar button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0;margin:0}',
        '.tp-ov :focus-visible,.tp-bar :focus-visible{outline:2px solid #9FCAFF;outline-offset:2px}',
        '.tp-dim{position:absolute;inset:0;background:rgba(4,7,20,.55);opacity:0;transition:opacity .24s}',
        '.tp-sheet{position:absolute;left:0;right:0;bottom:0;height:80%;display:flex;flex-direction:column;border-radius:26px 26px 0 0;padding:6px 0 calc(10px + env(safe-area-inset-bottom,0px));background:radial-gradient(90% 50% at 100% 0%,rgba(255,170,205,.13),transparent 60%),radial-gradient(70% 40% at 0% 0%,rgba(160,150,255,.14),transparent 60%),linear-gradient(180deg,rgba(24,31,68,.98),rgba(12,17,42,.99));box-shadow:0 -18px 50px -20px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.08);transform:translateY(100%);transition:transform .32s cubic-bezier(.22,1,.36,1)}',
        '.tp-ov.in .tp-dim{opacity:1}.tp-ov.in .tp-sheet{transform:none}.tp-ov.out .tp-dim{opacity:0}.tp-ov.out .tp-sheet{transform:translateY(100%)}',
        '.tp-grab{width:40px;height:5px;border-radius:3px;background:rgba(220,230,255,.28);margin:9px auto 7px;flex:none;pointer-events:none}',
        '.tp-grip{flex:none;margin:-6px 0 0;padding:0 60px;cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none}',
        '.tp-head .tp-tt{cursor:grab;touch-action:none;-webkit-user-select:none;user-select:none}',
        '.tp-ov.drag .tp-grip,.tp-ov.drag .tp-tt{cursor:grabbing}',
        '.tp-ov.fl{pointer-events:none}.tp-ov.fl .tp-dim{display:none}',
        '.tp-ov.fl .tp-sheet{box-sizing:border-box;pointer-events:auto;right:auto;bottom:auto;border-radius:22px;padding-bottom:10px;box-shadow:0 22px 60px -18px rgba(0,0,0,.85),inset 0 0 0 1px rgba(190,215,255,.16)}',
        '.tp-ov.fl .tp-sheet{transform:scale(.96);opacity:0;transition:transform .22s cubic-bezier(.22,1,.36,1),opacity .18s}',
        '@media (prefers-reduced-motion:reduce){.tp-sheet,.tp-ov.fl .tp-sheet,.tp-dim{transition:none!important}}',
        '.tp-ov.fl.in .tp-sheet{transform:none;opacity:1}.tp-ov.fl.out .tp-sheet{transform:scale(.96);opacity:0}',
        '.tp-ov.drag .tp-sheet{transition:none!important}',
        '.tp-rs{display:none;position:absolute;right:2px;bottom:2px;width:32px;height:32px;touch-action:none;cursor:nwse-resize;align-items:flex-end;justify-content:flex-end;padding:7px;color:rgba(220,230,255,.42)}',
        '.tp-ov.fl .tp-rs{display:flex}',
        '.tp-ibtn.dock{display:none}.tp-ov.fl .tp-ibtn.dock{display:flex}',
        '.tp-head{display:flex;align-items:center;gap:8px;padding:0 14px 8px;flex:none}',
        '.tp-head h2{margin:0;font-size:18px;font-weight:800;letter-spacing:.02em}',
        '.tp-head small{display:block;font-size:12.5px;color:#9EAED6;font-weight:600;margin-top:1px}',
        '.tp-head .tp-tt{flex:1;min-width:0}',
        '.tp-ibtn{min-width:40px;height:40px;border-radius:20px;display:flex;align-items:center;justify-content:center;background:rgba(160,180,255,.12);font-size:14px;font-weight:800}',
        '.tp-search{margin:0 14px 8px;display:flex;align-items:center;gap:8px;height:40px;padding:0 12px;border-radius:20px;background:rgba(160,180,255,.1);box-shadow:inset 0 0 0 1px rgba(190,215,255,.1);flex:none}',
        '.tp-search input{flex:1;min-width:0;height:38px;border:0;outline:0;background:transparent;color:#EEF2FB;font-size:15px}',
        '.tp-search input::placeholder{color:#8794BC}',
        '.tp-tabs{display:flex;gap:4px;margin:0 14px 8px;padding:4px;border-radius:16px;background:rgba(0,0,0,.22);flex:none}',
        '.tp-tabs button{flex:1;height:36px;border-radius:12px;font-size:14px;font-weight:750;color:#A9B6DA}',
        '.tp-tabs button[aria-selected="true"]{background:linear-gradient(135deg,#FF9FBA,#9D8CFF);color:#1A1238;box-shadow:0 6px 16px -8px rgba(255,159,186,.7)}',
        '.tp-chips{display:flex;gap:6px;overflow-x:auto;padding:0 14px 8px;flex:none;scrollbar-width:none}',
        '.tp-chips::-webkit-scrollbar{display:none}',
        '.tp-chips button{flex:none;height:32px;padding:0 12px;border-radius:16px;font-size:13px;font-weight:650;color:#C4CEEA;background:rgba(160,180,255,.1);white-space:nowrap}',
        '.tp-chips button[aria-pressed="true"]{background:#EEF2FB;color:#1A2146}',
        '.tp-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 14px 16px}',
        '.tp-sec{display:flex;align-items:center;gap:8px;margin:6px 2px 8px}',
        '.tp-sec b{flex:1;font-size:14px;font-weight:800;letter-spacing:.04em;color:#FFC9DA}',
        '.tp-sec button{height:32px;padding:0 12px;border-radius:16px;font-size:13px;font-weight:700;background:rgba(255,159,186,.16);color:#FFD5E2}',
        '.tp-card{position:relative;margin:0 0 10px;padding:12px 12px 10px;border-radius:18px;background:rgba(255,255,255,.055);box-shadow:inset 0 0 0 1px rgba(190,215,255,.1)}',
        '.tp-card.rec{background:linear-gradient(135deg,rgba(255,159,186,.13),rgba(157,140,255,.12));box-shadow:inset 0 0 0 1px rgba(255,190,215,.2)}',
        '.tp-tags{display:flex;flex-wrap:wrap;gap:5px;margin:0 0 6px}',
        '.tp-tags span{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:9px;background:rgba(160,180,255,.14);color:#B9C6EA}',
        '.tp-tags span.hot{background:rgba(255,159,186,.2);color:#FFC6D7}',
        '.tp-txt{margin:0;font-size:15px;line-height:1.6;color:#F2F5FD;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:5;overflow:hidden;cursor:pointer}',
        '.tp-card.open .tp-txt{-webkit-line-clamp:unset;display:block}',
        '.tp-acts{display:flex;align-items:center;gap:6px;margin-top:8px}',
        '.tp-acts .sp{flex:1}',
        '.tp-acts button{height:36px;min-width:40px;padding:0 10px;border-radius:18px;font-size:13px;font-weight:700;color:#B5C1E4;display:flex;align-items:center;justify-content:center;gap:4px}',
        '.tp-acts button.on{color:#FFD36E}',
        '.tp-acts button.go{padding:0 16px;background:linear-gradient(135deg,#FF9FBA,#9D8CFF);color:#1A1238;font-size:14px;font-weight:800}',
        '.tp-more{display:block;width:100%;height:42px;border-radius:21px;margin:4px 0 10px;background:rgba(160,180,255,.12);font-size:14px;font-weight:700;color:#C9D3F0}',
        '.tp-note{margin:8px 4px 12px;font-size:12.5px;line-height:1.6;color:#94A3CC}',
        '.tp-empty{padding:30px 10px;text-align:center;font-size:14px;line-height:1.7;color:#9AA8D0}',
        '.tp-form{margin:0 0 12px;padding:12px;border-radius:18px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,215,255,.1)}',
        '.tp-form textarea,.tp-form input[type=text],.tp-ed textarea,.tp-ed input[type=text]{display:block;width:100%;box-sizing:border-box;border:0;outline:0;border-radius:14px;padding:10px 12px;background:rgba(0,0,0,.25);color:#EEF2FB;font:inherit;font-size:15px;line-height:1.55;resize:vertical}',
        '.tp-form textarea{min-height:84px}',
        '.tp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:13.5px;color:#C4CEEA}',
        '.tp-row select{height:36px;border-radius:12px;border:0;padding:0 10px;background:rgba(160,180,255,.14);color:#EEF2FB;font:inherit;font-size:13.5px}',
        '.tp-row label{display:flex;align-items:center;gap:6px;min-height:36px}',
        '.tp-row input[type=checkbox]{width:18px;height:18px;accent-color:#FF9FBA}',
        '.tp-pill{height:38px;padding:0 16px;border-radius:19px;font-size:14px;font-weight:800;background:rgba(160,180,255,.14);color:#DDE5FA}',
        '.tp-pill.go{background:linear-gradient(135deg,#FF9FBA,#9D8CFF);color:#1A1238}',
        '.tp-help{margin:8px 2px 0;font-size:12.5px;line-height:1.65;color:#93A1C9}',
        '.tp-ed{padding:0 2px}',
        '.tp-ed h3{margin:4px 0 10px;font-size:15px;font-weight:800;color:#FFD5E2}',
        '.tp-ed .pt{display:flex;gap:8px;align-items:flex-start;margin:0 0 8px}',
        '.tp-ed .pt b{flex:none;width:26px;height:26px;margin-top:8px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:rgba(255,159,186,.2);color:#FFD5E2;font-size:14px}',
        '.tp-ed .pt textarea{flex:1;min-height:52px}',
        '.tp-ed .pt button{flex:none;width:36px;height:36px;margin-top:4px;border-radius:18px;background:rgba(255,120,140,.14);color:#FFB3C0;font-size:16px}',
        '.tp-ed label.fl{display:block;margin:10px 2px 4px;font-size:13px;font-weight:700;color:#AEBBE0}',
        '.tp-bar{position:absolute;left:10px;right:10px;z-index:7;display:flex;flex-direction:column;gap:6px;pointer-events:none;font-family:-apple-system,"PingFang TC","Noto Sans TC",system-ui,sans-serif}',
        '.tp-bar[hidden]{display:none}',
        '.tp-strip{pointer-events:auto;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 12px;border-radius:18px;color:#EEF2FB;background:linear-gradient(135deg,rgba(30,36,78,.95),rgba(18,22,52,.96));box-shadow:0 10px 28px -14px rgba(0,0,0,.8),inset 0 0 0 1px rgba(190,215,255,.14);font-size:13.5px}',
        '.tp-strip .tx{flex:1;min-width:0}',
        '.tp-strip .tx b{display:block;font-size:13px;font-weight:800;color:#FFC9DA}',
        '.tp-strip .tx span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#C9D3F0}',
        '.tp-strip button{flex:none;height:34px;padding:0 12px;border-radius:17px;font-size:13px;font-weight:750;background:rgba(160,180,255,.14)}',
        '.tp-strip button.go{background:linear-gradient(135deg,#FF9FBA,#9D8CFF);color:#1A1238}',
        '.tp-strip button.x{width:34px;padding:0;font-size:15px}',
        '.tp-strip button[aria-pressed="true"]{background:#EEF2FB;color:#1A2146}',
        '.tp-fu{pointer-events:auto;display:flex;flex-direction:column;gap:6px;padding:10px;border-radius:18px;color:#EEF2FB;background:linear-gradient(135deg,rgba(30,36,78,.95),rgba(18,22,52,.96));box-shadow:0 10px 28px -14px rgba(0,0,0,.8),inset 0 0 0 1px rgba(190,215,255,.14)}',
        '.tp-fu .hd{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:#FFC9DA}',
        '.tp-fu .hd span{flex:1}',
        '.tp-fu .hd button{height:30px;padding:0 10px;border-radius:15px;font-size:12.5px;font-weight:700;background:rgba(160,180,255,.14);color:#DDE5FA}',
        '.tp-fu .q{text-align:left;padding:8px 12px;border-radius:14px;background:rgba(255,255,255,.07);font-size:14px;line-height:1.5;color:#F2F5FD}',
        '.tpbtn svg{display:block}'
      ].join('\n');
      document.head.appendChild(st);
    }

    // ---------- 面板 ----------
    var P = null;   // { el, who, C, tab, sub, q, limit, recIds, recSeen, view, edit }
    function open() {
      if (P) return;
      if (inst.state.view !== 'chat') return;
      css();
      var who = inst.state.who;
      try { if (inst.state.emoOn || inst.state.stkOn) inst.setState({ emoOn: false, stkOn: false }); } catch (e) { /* 略過 */ }
      var d = document.getElementById('draft'); if (d && d.blur) d.blur();
      var el = document.createElement('div');
      el.className = 'tp-ov';
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '話題靈感');
      el.innerHTML = '<div class="tp-dim" data-tp="close"></div><div class="tp-sheet"><div class="tp-grip" title="拖曳可以移動"><div class="tp-grab" aria-hidden="true"></div></div>'
        + '<div class="tp-head"><div class="tp-tt" title="拖曳可以移動"><h2>話題靈感</h2><small class="tp-who"></small></div>'
        + '<button class="tp-ibtn dock" data-tp="dock" aria-label="放回底部" title="放回底部"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></button>'
        + '<button class="tp-ibtn" data-tp="hans" aria-label="切換繁體／簡體"></button>'
        + '<button class="tp-ibtn" data-tp="close" aria-label="關閉">✕</button></div>'
        + '<div class="tp-main"></div>'
        + '<div class="tp-rs" aria-hidden="true" title="拖曳改變大小"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M13 5L5 13M13 10l-3 3"/></svg></div></div>';
      root.appendChild(el);
      moveable(el);
      P = { el: el, who: who, C: context(who), tab: ['gen', 'deep', 'meme', 'my'].indexOf(ST.tab) >= 0 ? ST.tab : 'gen', sub: 'all', q: '', limit: PAGE, recIds: [], recSeen: {}, view: 'list', edit: null };
      el.addEventListener('click', onClick);
      el.addEventListener('input', onInput);
      el.addEventListener('change', onChange);
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('in'); }); });
      paintHead();
      main('<div class="tp-empty">題庫載入中…</div>');
      var gp = fetchGate(who);
      var hp = hansOn() ? loadHans() : Promise.resolve(true);
      Promise.all([loadData(), gp, hp]).then(function () {
        if (!P || P.el !== el) return;
        P.C = context(who);
        paintList(true);
        setTimeout(function () { var b = el.querySelector('.tp-tabs [aria-selected="true"]'); if (b) try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 80);
      }).catch(function (e) {
        if (!P || P.el !== el) return;
        main('<div class="tp-empty">題庫打不開：' + esc(e && e.message ? e.message : '不明原因') + '<br><button class="tp-pill go" data-tp="retry" style="margin-top:12px">再試一次</button></div>');
      });
    }
    // ---------- 移動與改大小 ----------
    // 拖標題列（或上面那條小把手）：面板變成浮動的卡片，聊天看得到、也點得到；拖右下角改大小；「放回底部」還原。
    // 位置存成聊天畫面的比例（ST.pos），下次打開放在同一個地方。只用 transform 以外的 left/top 定位，拖曳時不做過場動畫。
    function rootBox() {
      var rr = root.getBoundingClientRect(), k = rr.width / (root.offsetWidth || rr.width) || 1;
      return { rr: rr, k: k, W: root.offsetWidth || rr.width, H: root.offsetHeight || rr.height };
    }
    function clampPos(p, B) {
      var minW = Math.min(1, 280 / B.W), minH = Math.min(1, 260 / B.H);
      var w = Math.max(minW, Math.min(1, p.w)), h = Math.max(minH, Math.min(1, p.h));
      return { x: Math.max(0, Math.min(1 - w, p.x)), y: Math.max(0, Math.min(1 - h, p.y)), w: w, h: h };
    }
    function applyPos(el) {
      var sh = el.querySelector('.tp-sheet'); if (!sh) return;
      if (!ST.pos) {
        el.classList.remove('fl'); el.setAttribute('aria-modal', 'true');
        sh.style.left = sh.style.top = sh.style.width = sh.style.height = '';
        return;
      }
      var B = rootBox(), p = clampPos(ST.pos, B);
      el.classList.add('fl'); el.setAttribute('aria-modal', 'false');
      sh.style.left = (p.x * B.W) + 'px'; sh.style.top = (p.y * B.H) + 'px';
      sh.style.width = (p.w * B.W) + 'px'; sh.style.height = (p.h * B.H) + 'px';
    }
    function moveable(el) {
      var sh = el.querySelector('.tp-sheet'), drag = null;
      applyPos(el);
      function start(e, mode) {
        if (e.button > 0) return;
        if (e.target.closest('button,input,textarea,select')) return;
        var B = rootBox(), r = sh.getBoundingClientRect();
        var cur = { x: (r.left - B.rr.left) / B.k / B.W, y: (r.top - B.rr.top) / B.k / B.H, w: r.width / B.k / B.W, h: r.height / B.k / B.H };
        // 從貼底的樣子第一次拖：先變成一張比較小的浮動卡片，中心跟著手指
        if (!ST.pos && mode === 'move') {
          var w0 = Math.min(1, Math.max(cur.w * 0.94, Math.min(1, 300 / B.W))), h0 = Math.min(cur.h, 0.7);
          var fx = (e.clientX - B.rr.left) / B.k / B.W, fy = (e.clientY - B.rr.top) / B.k / B.H;
          cur = { x: fx - w0 / 2, y: fy - 0.04, w: w0, h: h0 };
        }
        drag = { mode: mode, id: e.pointerId, sx: e.clientX, sy: e.clientY, p: cur, B: B, moved: false, dock: !ST.pos };
        try { (e.currentTarget || sh).setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      }
      function move(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var dx = (e.clientX - drag.sx) / drag.B.k / drag.B.W, dy = (e.clientY - drag.sy) / drag.B.k / drag.B.H;
        if (!drag.moved) {
          if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 6) return;
          drag.moved = true; el.classList.add('drag');
        }
        e.preventDefault();
        var p = drag.p, n = drag.mode === 'move' ? { x: p.x + dx, y: p.y + dy, w: p.w, h: p.h } : { x: p.x, y: p.y, w: p.w + dx, h: p.h + dy };
        ST.pos = clampPos(n, drag.B);
        applyPos(el);
      }
      function end(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var moved = drag.moved, wasDock = drag.dock; drag = null;
        el.classList.remove('drag');
        if (moved) { save(); if (wasDock) flash('面板可以隨意擺；按 ⤓ 放回底部'); }
      }
      [[sh.querySelector('.tp-grip'), 'move'], [sh.querySelector('.tp-tt'), 'move'], [sh.querySelector('.tp-rs'), 'size']].forEach(function (pr) {
        if (!pr[0]) return;
        pr[0].addEventListener('pointerdown', function (e) { start(e, pr[1]); });
        pr[0].addEventListener('pointermove', move);
        pr[0].addEventListener('pointerup', end);
        pr[0].addEventListener('pointercancel', end);
        pr[0].addEventListener('lostpointercapture', end);
      });
      // 轉向、視窗變大小：照比例重新放，不會跑到畫面外
      function onRs() { if (el.isConnected) applyPos(el); else window.removeEventListener('resize', onRs); }
      window.addEventListener('resize', onRs);
    }
    function close(then) {
      if (!P) return;
      var el = P.el; P = null;
      el.classList.remove('in'); el.classList.add('out');
      setTimeout(function () { el.remove(); if (then) then(); }, REDUCE ? 10 : 300);
    }
    function main(html) { var m = P && P.el.querySelector('.tp-main'); if (m) m.innerHTML = html; }
    function paintHead() {
      if (!P) return;
      var w = P.el.querySelector('.tp-who'); if (w) w.textContent = '和 ' + nameOf(P.who) + ' 聊些什麼？';
      var h = P.el.querySelector('[data-tp="hans"]'); if (h) { h.textContent = hansOn() ? '简' : '繁'; h.setAttribute('aria-label', hansOn() ? '目前是簡體，點一下換成繁體' : '目前是繁體，點一下換成簡體'); }
    }
    function show(s) { return esc(toHans(String(s).replace(/\{name\}/g, P ? P.C.name : 'TA'))); }
    function subName(id) { return id === 'my' ? '自訂' : (SUBI[id] && SUBI[id].n) || ''; }

    function frameHTML() {
      var tabs = [['gen', '一般話題'], ['deep', '深度話題'], ['meme', '聊天梗'], ['my', '我的']];
      var chips = P.tab === 'my'
        ? [['fav', '收藏'], ['recent', '最近使用'], ['custom', '自訂'], ['hidden', '已隱藏'], ['set', '設定']]
        : [['all', '全部']].concat(SUBS.filter(function (s) { return s.c === P.tab; }).map(function (s) { return [s.id, s.n]; })).concat([['mine', '自訂']]);
      if (P.tab === 'my' && ['fav', 'recent', 'custom', 'hidden', 'set'].indexOf(P.sub) < 0) P.sub = 'fav';
      if (P.tab !== 'my' && !chips.some(function (c) { return c[0] === P.sub; })) P.sub = 'all';
      return '<div class="tp-search"><span aria-hidden="true">🔍</span><input type="search" data-tp="q" placeholder="搜尋話題、梗、遊戲…" value="' + esc(P.q) + '" aria-label="搜尋話題"></div>'
        + '<div class="tp-tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-tp="tab" data-v="' + t[0] + '" aria-selected="' + (P.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>'
        + '<div class="tp-chips" role="group" aria-label="分類">' + chips.map(function (c) { return '<button data-tp="sub" data-v="' + c[0] + '" aria-pressed="' + (P.sub === c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>'
        + '<div class="tp-body"></div>';
    }
    function paintList(full) {
      if (!P || !DATA) return;
      P.view = 'list'; P.edit = null;
      var m = P.el.querySelector('.tp-main');
      if (full || !m.querySelector('.tp-body')) {
        m.innerHTML = frameHTML();
        m.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
      }
      paintBody();
    }
    function pool() {
      var C = P.C, hid = hidSet();
      var all = ITEMS.concat(CUSTOM);
      return all.filter(function (it) { return allowed(it, C, hid); });
    }
    function list() {
      var C = P.C, q = norm(P.q), hid = hidSet(), out;
      var all = ITEMS.concat(CUSTOM);
      if (P.tab === 'my') {
        if (P.sub === 'fav') out = ST.fav.slice().reverse().map(function (id) { return BYID[id]; }).filter(Boolean).filter(function (it) { return allowed(it, C, {}); });
        else if (P.sub === 'recent') { var seen = {}; out = ST.recent.map(function (r) { if (!r || seen[r.id]) return null; seen[r.id] = 1; return BYID[r.id]; }).filter(Boolean).filter(function (it) { return allowed(it, C, {}); }); }
        else if (P.sub === 'custom') out = CUSTOM.slice().reverse();
        else if (P.sub === 'hidden') out = ST.hidden.slice().reverse().map(function (id) { return BYID[id]; }).filter(Boolean);
        else out = [];
      } else {
        out = all.filter(function (it) {
          if (it.c !== P.tab) return false;
          if (P.sub === 'mine') { if (!it.custom) return false; }
          else if (P.sub !== 'all' && it.s !== P.sub) return false;
          return allowed(it, C, hid);
        });
      }
      if (q) {
        var src = P.tab === 'my' ? out : all.filter(function (it) { return allowed(it, C, hid); });
        out = src.filter(function (it) { return it.q.indexOf(q) >= 0 || (hansReady() && (it.qs || (it.qs = norm(window.YWHans.conv(it.q)))).indexOf(q) >= 0); });
      }
      return out;
    }
    function hiddenRomance() {
      if (P.C.rom) return 0;
      var hid = hidSet();
      return ITEMS.filter(function (it) { return (it.b & F.r) && !hid[it.id] && (P.tab === 'my' || it.c === P.tab); }).length;
    }
    function tagsHTML(it, opts) {
      var t = [];
      if (opts && opts.rec) t.push('<span class="hot">為你推薦</span>');
      if (opts && opts.sub) t.push('<span>' + esc(subName(it.s)) + '</span>');
      if (it.k === 'multi') t.push('<span class="hot">分 ' + it.t.length + ' 則傳</span>');
      if (it.k === 'game') t.push('<span class="hot">小遊戲</span>');
      if (it.k === 'deep') t.push('<span>可追問</span>');
      if (it.b & F.f) t.push('<span>小劇場</span>');
      if (it.custom) t.push('<span>自訂</span>');
      if (it.who) t.push('<span class="hot">' + esc(nameOf(P.who)) + ' 專屬</span>');
      if (P.C && it.k === 'deep' && halfDone(it, P.C)) t.push('<span class="hot">上次聊到一半</span>');
      return t.length ? '<div class="tp-tags">' + t.join('') + '</div>' : '';
    }
    function bodyText(it) {
      if (it.k === 'game') return '<b>🎮 ' + show(it.t[0]) + '</b>\n' + show(it.t[1]) + '\n<span style="color:#AEBBE0">勝負：' + show(it.t[2]) + '</span>';
      if (it.k === 'multi') return it.t.map(function (p, i) { return CIRC.charAt(i) + ' ' + show(p); }).join('\n');
      return show(it.t);
    }
    function cardHTML(it, opts) {
      var fav = ST.fav.indexOf(it.id) >= 0, hidden = opts && opts.hidden;
      var acts = hidden
        ? '<span class="sp"></span><button data-tp="unhide" data-id="' + it.id + '">恢復顯示</button>'
        : '<button data-tp="fav" data-id="' + it.id + '" class="' + (fav ? 'on' : '') + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '取消收藏' : '收藏') + '">' + (fav ? '★' : '☆') + '</button>'
          + (it.custom ? '<button data-tp="del" data-id="' + it.id + '" aria-label="刪除這則自訂話題">刪除</button>' : '<button data-tp="hide" data-id="' + it.id + '" aria-label="不感興趣，之後不再出現">不感興趣</button>')
          + '<span class="sp"></span><button class="go" data-tp="use" data-id="' + it.id + '">' + (it.k === 'game' ? '開始遊戲' : it.k === 'multi' ? '分開傳送' : '使用話題') + '</button>';
      return '<div class="tp-card' + (opts && opts.rec ? ' rec' : '') + '" data-card="' + it.id + '">' + tagsHTML(it, opts) + '<p class="tp-txt" data-tp="expand">' + bodyText(it) + '</p><div class="tp-acts">' + acts + '</div></div>';
    }
    function recompute() {
      var C = P.C, used = lastUsed(), favs = favSet();
      var cand = pool().filter(function (it) { return P.tab === 'my' || it.c === P.tab; });
      if (P.tab !== 'my' && P.sub !== 'all' && P.sub !== 'mine') cand = cand.filter(function (it) { return it.s === P.sub; });
      var fresh = cand.filter(function (it) { return !P.recSeen[it.id]; });
      if (fresh.length < 3) { P.recSeen = {}; fresh = cand; }
      var top = fresh.map(function (it) { return { it: it, s: score(it, C, used, favs) }; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3).map(function (x) { return x.it; });
      top.forEach(function (it) { P.recSeen[it.id] = 1; });
      P.recIds = top.map(function (it) { return it.id; });
    }
    function paintBody() {
      var b = P.el.querySelector('.tp-body'); if (!b) return;
      var html = '';
      if (P.tab === 'my' && P.sub === 'custom') html += customForm();
      if (P.tab === 'my' && P.sub === 'set') { b.innerHTML = settingsHTML(); return; }
      var showRec = !P.q && P.tab !== 'my';
      if (showRec) {
        if (!P.recIds.length || P.recIds.some(function (id) { return !BYID[id]; })) recompute();
        var recs = P.recIds.map(function (id) { return BYID[id]; }).filter(Boolean);
        html += '<div class="tp-sec"><b>為你推薦' + (P.C.cold ? '・聊天有點冷，來點新話題' : '') + '</b><button data-tp="dice" aria-label="隨機抽一則">🎲 抽一則</button><button data-tp="recmore">換一批</button></div>';
        html += recs.length ? recs.map(function (it) { return cardHTML(it, { rec: true, sub: true }); }).join('') : '<div class="tp-note">這個分類目前沒有可以推薦的話題。</div>';
        html += '<div class="tp-sec"><b>' + (P.sub === 'all' ? '全部' + CAT_N[P.tab] : P.sub === 'mine' ? '自訂的' + CAT_N[P.tab] : subName(P.sub)) + '</b></div>';
      } else if (P.q) html += '<div class="tp-sec"><b>搜尋「' + esc(P.q) + '」</b></div>';
      var L = list(), shown = L.slice(0, P.limit), recSet = {};
      if (showRec) P.recIds.forEach(function (id) { recSet[id] = 1; });
      if (!L.length) html += '<div class="tp-empty">' + emptyText() + '</div>';
      html += shown.filter(function (it) { return !recSet[it.id]; }).map(function (it) { return cardHTML(it, { sub: P.q || P.tab === 'my' || P.sub === 'all', hidden: P.tab === 'my' && P.sub === 'hidden' }); }).join('');
      if (L.length > shown.length) html += '<button class="tp-more" data-tp="more">再顯示 ' + Math.min(PAGE, L.length - shown.length) + ' 則（還有 ' + (L.length - shown.length) + ' 則）</button>';
      var hr = hiddenRomance();
      if (hr) html += '<p class="tp-note">和 ' + esc(P.C.name) + ' 聊天時只會出現友情與一般向的話題；戀愛向的 ' + hr + ' 則沒有顯示（只在成年帳號、而且角色設定允許時才會出現）。</p>';
      if (P.tab !== 'my' && !P.q) html += '<p class="tp-note">題庫 ' + (DATA && DATA.items ? DATA.items.length : 0) + ' 則，都免費；點「使用話題」會先填進輸入框，你可以改完再送。</p>';
      b.innerHTML = html;
    }
    function emptyText() {
      if (P.q) return '找不到符合「' + esc(P.q) + '」的話題。';
      if (P.tab === 'my') return { fav: '還沒有收藏的話題。<br>在話題卡片上按 ☆ 就會收進這裡。', recent: '還沒有用過任何話題。', custom: '還沒有自訂話題，在上面寫一則，或匯入 TXT／JSON。', hidden: '沒有隱藏的話題。' }[P.sub] || '';
      if (P.sub === 'mine') return '這個分類還沒有你自訂的話題。到「我的 → 自訂」新增。';
      return '這個分類目前沒有可以顯示的話題。';
    }
    function customForm() {
      return '<div class="tp-form"><textarea data-tp="newtext" maxlength="2000" placeholder="寫一則自己的話題或梗……" aria-label="自訂話題內容"></textarea>'
        + '<div class="tp-row"><select data-tp="newcat" aria-label="放在哪個分類"><option value="gen">一般話題</option><option value="deep">深度話題</option><option value="meme">聊天梗</option></select>'
        + '<label><input type="checkbox" data-tp="newwho"> 只在和 ' + esc(P.C.name) + ' 聊天時出現</label></div>'
        + '<div class="tp-row"><button class="tp-pill go" data-tp="add">加入</button><button class="tp-pill" data-tp="import">匯入 TXT／JSON</button><input type="file" data-tp="file" accept=".txt,.json,text/plain,application/json" hidden></div>'
        + '<p class="tp-help">要分開傳的梗，用 ①②③ 標每一段的開頭（例：①你知道嗎②騙你的）。小遊戲用「｜」分四欄：遊戲名｜開場與規則｜勝負條件｜結束時說的話。{name} 會換成角色的名字。<br>匯入 TXT：一行一則（同上的寫法）。匯入 JSON：字串陣列，或 [{"text":"…","cat":"一般話題"}]、[{"parts":["…","…"]}]、[{"name":"…","rules":"…","win":"…","end":"…"}]。最多 ' + MAX_CUSTOM + ' 則，重複的會略過。</p></div>';
    }
    function settingsHTML() {
      return '<div class="tp-form">'
        + '<div class="tp-row"><label><input type="checkbox" data-tp="setwait"' + (ST.wait ? ' checked' : '') + '> 分開傳的梗：等 TA 回完再送下一則</label></div>'
        + '<div class="tp-row"><label><input type="checkbox" data-tp="setfic"' + (ST.fic ? ' checked' : '') + '> 虛構情境的話題（整蠱通知、假裝身分……）前面加上「【小劇場】」</label></div>'
        + '<div class="tp-row"><span>文字：</span><select data-tp="sethans"><option value="auto"' + (ST.hans == null ? ' selected' : '') + '>跟著 App 的語言</option><option value="hant"' + (ST.hans === false ? ' selected' : '') + '>繁體</option><option value="hans"' + (ST.hans === true ? ' selected' : '') + '>簡體</option></select></div>'
        + '<p class="tp-help">「【小劇場】」會讓 TA 知道那是演的、不是真的事；不過 TA 的長期記憶還是可能記下這段對話（目前沒辦法完全隔開）。<br>收藏、最近使用、隱藏、自訂話題只存在這台裝置。</p>'
        + '<div class="tp-row"><button class="tp-pill" data-tp="clearrecent">清除最近使用</button><button class="tp-pill" data-tp="clearhidden">全部恢復顯示</button></div></div>';
    }

    // ---------- 自訂、匯入 ----------
    function parseOne(raw, cat) {
      var line = String(raw == null ? '' : raw).trim(), b = 0;
      if (!line || line.charAt(0) === '#') return null;
      for (;;) {
        var g = /^\[(r|f)\]\s*/.exec(line);
        if (!g) break;
        line = line.slice(g[0].length);
        b |= g[1] === 'r' ? F.r : F.f;
      }
      line = line.replace(/\\n/g, '\n');
      var t;
      var cols = line.split('｜');
      if (cols.length === 4 && cols.every(function (x) { return x.trim(); })) { t = cols.map(function (x) { return x.trim(); }); b |= F.game; cat = 'meme'; }
      else if (PARTS.test(line) && /②/.test(line)) { t = line.split(PARTS).map(function (x) { return x.trim(); }).filter(Boolean); if (t.length < 2) return null; b |= F.multi; }
      else { t = line.replace(PARTS, '').trim(); if (cat === 'deep') b |= F.deep; }
      var flat = Array.isArray(t) ? t.join('\n') : t;
      if (Array.from(flat).length < 2 || flat.length > 2000) return null;
      if (ROMANCE.test(flat)) b |= F.r;
      return { c: cat || 'gen', b: b, t: t };
    }
    function catOf(x) { x = String(x || ''); return /deep|深度/.test(x) ? 'deep' : /meme|梗|遊戲|game/.test(x) ? 'meme' : 'gen'; }
    function fromJSON(o) {
      if (typeof o === 'string') return parseOne(o, 'gen');
      if (!o || typeof o !== 'object') return null;
      var cat = catOf(o.cat || o.c || o.category);
      if (o.name && (o.rules || o.open)) return parseOne([o.name, o.rules || o.open, o.win || '由我們自己決定', o.end || '遊戲結束～'].map(function (x) { return String(x).replace(/｜/g, '|'); }).join('｜'), 'meme');
      if (Array.isArray(o.parts)) return parseOne(o.parts.slice(0, 10).map(function (p, i) { return CIRC.charAt(i) + String(p); }).join(''), cat);
      var t = o.text || o.t || o.topic;
      return t ? parseOne((o.romance || o.r ? '[r]' : '') + (o.fiction || o.f ? '[f]' : '') + String(t), cat) : null;
    }
    function addCustom(rows, who) {
      var keys = {}, added = 0, skip = 0;
      ITEMS.concat(CUSTOM).forEach(function (it) { keys[it.q] = 1; });
      rows.forEach(function (r) {
        if (!r) { skip++; return; }
        if (ST.custom.length >= MAX_CUSTOM) { skip++; return; }
        var tmp = mkItem('my', r.c, r.b, r.t, { id: 'x' });
        if (keys[tmp.q]) { skip++; return; }
        keys[tmp.q] = 1;
        ST.custom.push({ id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), s: 'my', c: r.c, b: r.b, t: r.t, who: who || '', at: Date.now() });
        added++;
      });
      if (added) { save(); reindexCustom(); }
      return { added: added, skip: skip };
    }
    function importFile(file) {
      if (!file) return;
      if (file.size > 1024 * 1024) { flash('檔案太大（上限 1 MB）'); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var txt = String(rd.result || ''), rows = [];
        var isJSON = /\.json$/i.test(file.name || '') || /^\s*[\[{]/.test(txt);
        try {
          if (isJSON) {
            var o = JSON.parse(txt), a = Array.isArray(o) ? o : Array.isArray(o && o.topics) ? o.topics : Array.isArray(o && o.items) ? o.items : null;
            if (!a) throw new Error('JSON 要是陣列，或 {"topics": [...]}');
            rows = a.slice(0, 2000).map(fromJSON);
          } else rows = txt.split(/\r?\n/).filter(function (l) { return l.trim() && l.trim().charAt(0) !== '#'; }).slice(0, 2000).map(function (l) { return parseOne(l, 'gen'); });
        } catch (e) { flash('匯入失敗：' + (e && e.message ? e.message : '格式看不懂')); return; }
        var r = addCustom(rows, '');
        flash(r.added ? '匯入了 ' + r.added + ' 則' + (r.skip ? '，略過 ' + r.skip + ' 則（重複、空白或超過上限）' : '') : '沒有匯入任何話題（' + (r.skip ? r.skip + ' 則重複、空白或超過上限' : '檔案是空的') + '）');
        if (P) paintBody();
      };
      rd.onerror = function () { flash('讀不到這個檔案'); };
      rd.readAsText(file);
    }

    // ---------- 使用話題 ----------
    function record(it) {
      ST.recent.unshift({ id: it.id, at: Date.now(), who: P ? P.C.cid : '' });
      ST.use[it.s] = (ST.use[it.s] || 0) + 1;
      save();
    }
    function outText(s, it) {
      var t = toHans(String(s).replace(/\{name\}/g, nameOf(inst.state.who)));
      if (it && (it.b & F.f) && ST.fic && t.indexOf('【小劇場】') < 0) t = '【小劇場】' + t;
      return t;
    }
    function focusDraft() {
      setTimeout(function () {
        var d = document.getElementById('draft');
        if (d) { try { d.focus({ preventScroll: true }); var n = d.value.length; d.setSelectionRange(n, n); } catch (e) { /* 略過 */ } }
      }, REDUCE ? 20 : 320);
    }
    function use(it) {
      if (!it || !P) return;
      var go = function () {
        record(it);
        if (it.k === 'multi') return editMulti(it);
        if (it.k === 'game') return editGame(it);
        var txt = outText(it.t, it);
        if (Array.from(txt).length > MAX_DRAFT || /\n/.test(txt)) return editOne(it, txt);
        var deep = it.k === 'deep' ? { s: it.s, id: it.id } : null, who = inst.state.who;
        close(function () { inst.setState({ draft: txt }); focusDraft(); if (deep) armDeep(who, deep, txt, false); });
      };
      if (hansOn() && !hansReady()) loadHans().then(go); else go();
    }
    function edFrame(title, inner, foot) {
      P.view = 'edit';
      var m = P.el.querySelector('.tp-main');
      m.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0';
      m.innerHTML = '<div class="tp-body"><div class="tp-ed"><div class="tp-row" style="margin:0 0 6px"><button class="tp-pill" data-tp="back">‹ 回話題</button></div><h3>' + esc(title) + '</h3>' + inner + '<div class="tp-row" style="margin-top:12px">' + foot + '</div></div></div>';
      setTimeout(function () { var f = m.querySelector('textarea'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
    }
    function editOne(it, txt) {
      P.edit = { it: it, kind: 'one' };
      edFrame('發送前可以先改一改', '<textarea data-ed="one" rows="9" maxlength="4000" aria-label="訊息內容">' + esc(txt) + '</textarea>',
        '<button class="tp-pill go" data-tp="sendone">傳送</button><span class="tp-help" style="margin:0">這則比較長或有換行，會直接送出一則訊息。</span>');
    }
    function editMulti(it) {
      P.edit = { it: it, kind: 'multi' };
      var parts = it.t.map(function (p) { return outText(p, null); });
      if (it.b & F.f && ST.fic) parts[0] = '【小劇場】' + parts[0];
      edFrame('分開傳送：每一段是一則訊息', '<div data-ed="parts">' + parts.map(partHTML).join('') + '</div><div class="tp-row"><button class="tp-pill" data-tp="partadd">＋ 加一段</button></div>'
        + '<div class="tp-row"><label><input type="checkbox" data-ed="wait"' + (ST.wait ? ' checked' : '') + '> 等 TA 回完再自動送下一則（不勾就自己按「傳送下一則」）</label></div>',
        '<button class="tp-pill go" data-tp="runstart">傳送 ①</button>');
    }
    function partHTML(p, i) { return '<div class="pt"><b>' + CIRC.charAt(i) + '</b><textarea rows="2" maxlength="2000" aria-label="第 ' + (i + 1) + ' 段">' + esc(p) + '</textarea><button data-tp="partdel" aria-label="刪掉這一段">✕</button></div>'; }
    function renumber() {
      var box = P.el.querySelector('[data-ed="parts"]'); if (!box) return;
      box.querySelectorAll('.pt').forEach(function (row, i) { row.querySelector('b').textContent = CIRC.charAt(i); row.querySelector('textarea').setAttribute('aria-label', '第 ' + (i + 1) + ' 段'); });
    }
    function editGame(it) {
      P.edit = { it: it, kind: 'game' };
      var g = it.t.map(function (x) { return outText(x, null); });
      edFrame('🎮 ' + g[0], '<label class="fl" for="tp-g1">開場與規則（會送給 TA）</label><textarea id="tp-g1" data-ed="g1" rows="6" maxlength="3000">' + esc(g[1]) + '</textarea>'
        + '<label class="fl" for="tp-g2">勝負條件（一起送出）</label><input type="text" id="tp-g2" data-ed="g2" maxlength="300" value="' + esc(g[2]) + '">'
        + '<label class="fl" for="tp-g3">按「結束遊戲」時送出</label><input type="text" id="tp-g3" data-ed="g3" maxlength="300" value="' + esc(g[3]) + '">',
        '<button class="tp-pill go" data-tp="gamestart">開始遊戲</button><span class="tp-help" style="margin:0">遊戲中聊天上方會有「結束遊戲」。</span>');
    }
    function readParts() {
      var box = P.el.querySelector('[data-ed="parts"]');
      return box ? Array.prototype.map.call(box.querySelectorAll('textarea'), function (t) { return t.value.trim(); }).filter(Boolean) : [];
    }

    // ---------- 送出（不把你正在打的字蓋掉） ----------
    function sendNow(text) {
      var keep = String(inst.state.draft || '');
      inst.send(text);
      if (keep && keep.trim() !== String(text).trim()) setTimeout(function () { if (!inst.state.draft) inst.setState({ draft: keep }); }, 0);
    }
    function npcN(who) { return threadOf(who).filter(function (m) { return m.from === 'npc'; }).length; }
    function meN(who) { return threadOf(who).filter(function (m) { return m.from === 'me'; }).length; }

    // 連發
    var RUN = null;   // { who, parts, i, wait, base, cnt, stableAt, sentAt }
    function startRun(parts, wait) {
      var who = inst.state.who;
      RUN = { who: who, parts: parts, i: 0, wait: wait, base: 0, cnt: 0, stableAt: 0, sentAt: 0 };
      close(function () { sendPart(); });
    }
    function sendPart() {
      if (!RUN) return;
      if (inst.state.view !== 'chat' || inst.state.who !== RUN.who) { flash('回到和 ' + nameOf(RUN.who) + ' 的聊天才能繼續傳'); return; }
      var p = RUN.parts[RUN.i];
      RUN.base = npcN(RUN.who); RUN.cnt = RUN.base; RUN.stableAt = 0; RUN.sentAt = Date.now();
      sendNow(p);
      RUN.i++;
      if (RUN.i >= RUN.parts.length) { RUN = null; }
      tick();
    }

    // 小遊戲
    function gameOf(who) { var g = ST.game[cidOf(who)]; if (g && Date.now() - g.at > 6 * 3600 * 1000) { delete ST.game[cidOf(who)]; save(); return null; } return g || null; }
    function startGame(name, rules, win, end) {
      var who = inst.state.who;
      ST.game[cidOf(who)] = { name: name, win: win, end: end, at: Date.now() };
      save();
      var msg = rules + (win ? '\n（勝負：' + win + '）' : '');
      close(function () { sendNow(msg); tick(); });
    }
    function endGame(who) {
      var g = gameOf(who); if (!g) return;
      delete ST.game[cidOf(who)]; save();
      if (inst.state.who === who && inst.state.view === 'chat') sendNow(g.end || '遊戲結束～');
      tick();
    }

    // 深度話題的追問
    var DEEP = null;   // { who, s, id, phase:'draft'|'wait'|'ready', me, base, cnt, stableAt, qs:[], at }
    function armDeep(who, d, txt, sent) {
      DEEP = { who: who, s: d.s, id: d.id, phase: sent ? 'wait' : 'draft', me: meN(who), base: npcN(who), cnt: 0, stableAt: 0, txt: String(txt).slice(0, 12), at: Date.now(), qs: [], shown: {} };
      if (sent) DEEP.cnt = DEEP.base;
      var k = cidOf(who) + '|' + d.id;
      ST.deepLog[k] = { at: Date.now(), fu: (ST.deepLog[k] && ST.deepLog[k].fu) || 0 };
      save();
      tick();
    }
    function quoteFrom(text) {
      var bits = String(text).replace(/[*_~`#>]/g, '').split(/[，。！？!?；;、\n…～]+/).map(function (x) { return x.trim().replace(/^(嗯+|哈+|啊+|欸|唔|呃|那個|其實|我覺得|我想)/, '').trim(); })
        .filter(function (x) { var n = Array.from(x).length; return n >= 4 && n <= 18 && /[㐀-鿿]/.test(x); });
      if (!bits.length) return '';
      bits.sort(function (a, b) { return (b.match(/[㐀-鿿]/g) || []).length - (a.match(/[㐀-鿿]/g) || []).length; });
      return bits[Math.floor(Math.random() * Math.min(3, bits.length))];
    }
    var FU_ANY = ['>你剛剛說「{q}」，可以多講一點嗎？', '>「{q}」——這是你一直都這樣想，還是最近才開始的？', '>如果換一個情況，你的答案會變嗎？', '>你會不會擔心，有一天想法不一樣了？', '>這件事有沒有讓你印象最深的一個瞬間？', '>那你覺得我會怎麼回答這題？'];
    function makeQs(reply) {
      var pool0 = (DATA && DATA.fu && DATA.fu[DEEP.s]) || [], q = quoteFrom(reply);
      var pool1 = shuffle(pool0.concat(FU_ANY.map(function (x) { return x.slice(1); })).filter(function (t) { return q || t.indexOf('{q}') < 0; }).filter(function (t) { return !DEEP.shown[t]; }));
      if (pool1.length < 3) { DEEP.shown = {}; pool1 = shuffle(pool0.concat(FU_ANY.map(function (x) { return x.slice(1); })).filter(function (t) { return q || t.indexOf('{q}') < 0; })); }
      // 至少一則引用 TA 的話
      var withQ = q ? pool1.filter(function (t) { return t.indexOf('{q}') >= 0; }) : [];
      var pick = (withQ.length ? [withQ[0]] : []).concat(pool1.filter(function (t) { return t !== withQ[0]; })).slice(0, 3);
      pick.forEach(function (t) { DEEP.shown[t] = 1; });
      DEEP.q = q;
      return pick.map(function (t) { return t.replace(/\{q\}/g, q).replace(/\{name\}/g, nameOf(DEEP.who)); });
    }
    function replySince(who, base) { return threadOf(who).filter(function (m) { return m.from === 'npc'; }).slice(base).map(msgText).join('\n'); }

    // ---------- 聊天上方的條（連發／遊戲／追問） ----------
    var bar = null, poll = 0;
    function ensureBar() {
      if (bar && bar.isConnected) return bar;
      bar = document.createElement('div');
      bar.className = 'tp-bar'; bar.hidden = true;
      bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '話題進行中');
      root.appendChild(bar);
      bar.addEventListener('click', onBar);
      return bar;
    }
    function place() {
      var foot = root.querySelector('.cr-foot');
      if (!foot) return false;
      var rr = root.getBoundingClientRect(), fr = foot.getBoundingClientRect(), k = rr.width / (root.offsetWidth || rr.width) || 1;
      bar.style.bottom = Math.max(0, (rr.bottom - fr.top) / k + 4) + 'px';
      return true;
    }
    var lastHTML = '';
    function tick() {
      var s = inst.state, who = s.who, html = '';
      // 連發：等 TA 回完（打字結束、而且 1.6 秒內沒有新的一則）就送下一段
      if (RUN && RUN.wait && RUN.who === who && s.view === 'chat' && RUN.i > 0 && RUN.i < RUN.parts.length) {
        var n = npcN(who);
        if (n > RUN.base && s.typing !== who) {
          if (n !== RUN.cnt) { RUN.cnt = n; RUN.stableAt = Date.now(); }
          else if (RUN.stableAt && Date.now() - RUN.stableAt > 1600) { sendPart(); return; }
        } else if (n !== RUN.cnt) { RUN.cnt = n; RUN.stableAt = 0; }
      }
      // 追問：等你送出那個深度話題、TA 回完
      if (DEEP && DEEP.who === who) {
        if (Date.now() - DEEP.at > 20 * 60 * 1000 && DEEP.phase !== 'ready') DEEP = null;
        else if (DEEP.phase === 'draft') {
          if (meN(who) > DEEP.me) {
            // 你送出的是不是那個話題（可能改過幾個字）：前 6 個字對得上才算，不然就不追問
            var mine = threadOf(who).filter(function (m) { return m.from === 'me'; }).slice(DEEP.me).map(msgText).join('\n');
            if (norm(mine).indexOf(norm(DEEP.txt).slice(0, 6)) >= 0) { DEEP.phase = 'wait'; DEEP.base = npcN(who); DEEP.cnt = DEEP.base; DEEP.stableAt = 0; }
            else DEEP = null;
          }
        } else if (DEEP && DEEP.phase === 'wait') {
          var n2 = npcN(who);
          if (n2 > DEEP.base && s.typing !== who) {
            if (n2 !== DEEP.cnt) { DEEP.cnt = n2; DEEP.stableAt = Date.now(); }
            else if (DEEP.stableAt && Date.now() - DEEP.stableAt > 1500) { DEEP.phase = 'ready'; DEEP.reply = replySince(who, DEEP.base); DEEP.qs = makeQs(DEEP.reply); }
          }
        }
      }
      var showHere = s.view === 'chat' && !P && !s.sheet && !s.prof && !s.side;
      if (showHere && RUN && RUN.who === who && RUN.i < RUN.parts.length) {
        var nx = RUN.parts[RUN.i], waiting = RUN.wait && npcN(who) <= RUN.base;
        html += '<div class="tp-strip"><div class="tx"><b>分開傳送 ' + RUN.i + '／' + RUN.parts.length + (RUN.wait ? (waiting ? '・等 TA 回覆' : '・TA 回完就送') : '') + '</b><span>下一則：' + esc(nx) + '</span></div>'
          + '<button data-tpb="auto" aria-pressed="' + RUN.wait + '" aria-label="等 TA 回完自動送">自動</button>'
          + '<button class="go" data-tpb="next">傳送' + CIRC.charAt(RUN.i) + '</button><button class="x" data-tpb="stop" aria-label="不傳了">✕</button></div>';
      }
      var g = showHere ? gameOf(who) : null;
      if (g) html += '<div class="tp-strip"><div class="tx"><b>🎮 遊戲中：' + esc(g.name) + '</b><span>' + esc(g.win ? '勝負：' + g.win : '玩完記得結束遊戲') + '</span></div><button class="go" data-tpb="gend">結束遊戲</button><button class="x" data-tpb="gx" aria-label="不送結束的話，直接收起來">✕</button></div>';
      if (showHere && DEEP && DEEP.who === who && DEEP.phase === 'ready' && DEEP.qs.length) {
        html += '<div class="tp-fu"><div class="hd"><span>想再追問下去嗎？</span><button data-tpb="fumore">換一組</button><button data-tpb="fux" aria-label="不用追問">✕</button></div>'
          + DEEP.qs.map(function (q, i) { return '<button class="q" data-tpb="fu" data-i="' + i + '">' + esc(q) + '</button>'; }).join('') + '</div>';
      }
      var b = ensureBar();
      if (html !== lastHTML) { b.innerHTML = html; lastHTML = html; }
      b.hidden = !html;
      if (html) place();
      var active = !!(RUN || DEEP || gameOf(who));
      if (active && !poll) poll = setInterval(tick, 600);
      if (!active && poll) { clearInterval(poll); poll = 0; }
    }
    function onBar(e) {
      var b = e.target.closest && e.target.closest('[data-tpb]'); if (!b) return;
      var a = b.getAttribute('data-tpb'), who = inst.state.who;
      e.preventDefault();
      if (a === 'next') sendPart();
      else if (a === 'auto') { if (RUN) { RUN.wait = !RUN.wait; RUN.base = Math.min(RUN.base, npcN(who)); } lastHTML = ''; tick(); }
      else if (a === 'stop') { RUN = null; tick(); }
      else if (a === 'gend') endGame(who);
      else if (a === 'gx') { delete ST.game[cidOf(who)]; save(); tick(); }
      else if (a === 'fux') { DEEP = null; tick(); }
      else if (a === 'fumore') { if (DEEP) DEEP.qs = makeQs(DEEP.reply || ''); lastHTML = ''; tick(); }
      else if (a === 'fu') {
        var q = DEEP && DEEP.qs[+b.getAttribute('data-i')];
        if (!q) return;
        var k = cidOf(who) + '|' + DEEP.id;
        if (ST.deepLog[k]) { ST.deepLog[k].fu = (ST.deepLog[k].fu || 0) + 1; save(); }
        var d = { s: DEEP.s, id: DEEP.id }, txt = toHans(q);
        DEEP = null;
        if (Array.from(txt).length <= MAX_DRAFT) { inst.setState({ draft: txt }); focusDraft(); armDeep(who, d, txt, false); }
        else { sendNow(txt); armDeep(who, d, txt, true); }
      }
    }

    // ---------- 面板裡的點擊 ----------
    function onInput(e) {
      var t = e.target;
      if (t && t.getAttribute('data-tp') === 'q') {
        P.q = t.value.slice(0, 40); P.limit = PAGE;
        clearTimeout(P.qT);
        P.qT = setTimeout(function () { if (!P) return; if (P.q && hansOn() === false && /[们这说时会么个来为对没还进过发点问样经开关头动现让认识应该谁吗宝贝爱]/.test(P.q)) loadHans().then(function () { if (P) paintBody(); }); paintBody(); }, 160);
      }
    }
    function onChange(e) {
      var t = e.target, a = t && t.getAttribute('data-tp');
      if (a === 'file') { importFile(t.files && t.files[0]); t.value = ''; }
      else if (a === 'setwait') { ST.wait = !!t.checked; save(); }
      else if (a === 'setfic') { ST.fic = !!t.checked; save(); }
      else if (a === 'sethans') { ST.hans = t.value === 'auto' ? null : t.value === 'hans'; save(); (hansOn() ? loadHans() : Promise.resolve()).then(function () { paintHead(); }); }
    }
    function onClick(e) {
      var b = e.target.closest && e.target.closest('[data-tp]');
      if (!b || !P) return;
      var a = b.getAttribute('data-tp'), id = b.getAttribute('data-id'), it = id ? BYID[id] : null;
      if (a === 'q' || a === 'newtext' || a === 'newcat' || a === 'newwho' || a === 'file' || /^set/.test(a) && a !== 'set') return;
      e.preventDefault();
      if (a === 'close') close();
      else if (a === 'dock') { ST.pos = null; save(); applyPos(P.el); try { P.el.querySelector('[data-tp="close"].tp-ibtn').focus({ preventScroll: true }); } catch (e2) { /* 略過 */ } }
      else if (a === 'retry') { close(function () { open(); }); }
      else if (a === 'hans') { ST.hans = !hansOn(); save(); (ST.hans ? loadHans() : Promise.resolve(true)).then(function (ok) { if (ST.hans && !ok) flash('簡體字表載入失敗'); paintHead(); if (P && P.view === 'list') paintBody(); }); }
      else if (a === 'tab') { P.tab = b.getAttribute('data-v'); P.sub = P.tab === 'my' ? 'fav' : 'all'; P.limit = PAGE; P.recIds = []; ST.tab = P.tab; save(); paintList(true); }
      else if (a === 'sub') { P.sub = b.getAttribute('data-v'); P.limit = PAGE; P.recIds = []; P.el.querySelectorAll('[data-tp="sub"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); paintBody(); var bd = P.el.querySelector('.tp-body'); if (bd) bd.scrollTop = 0; }
      else if (a === 'recmore') { recompute(); paintBody(); var bd2 = P.el.querySelector('.tp-body'); if (bd2) bd2.scrollTop = 0; }
      else if (a === 'dice') {
        var cand = pool().filter(function (x) { return P.tab === 'my' || x.c === P.tab; });
        if (P.sub !== 'all' && P.sub !== 'mine' && P.tab !== 'my') cand = cand.filter(function (x) { return x.s === P.sub; });
        if (!cand.length) { flash('這個分類沒有可以抽的話題'); return; }
        var pick = cand[Math.floor(Math.random() * cand.length)];
        P.recIds = [pick.id]; paintBody(); var bd3 = P.el.querySelector('.tp-body'); if (bd3) bd3.scrollTop = 0;
      }
      else if (a === 'more') { P.limit += PAGE; paintBody(); }
      else if (a === 'expand') { var c = b.closest('.tp-card'); if (c) c.classList.toggle('open'); }
      else if (a === 'use') use(it);
      else if (a === 'fav' && it) {
        var i = ST.fav.indexOf(it.id);
        if (i >= 0) ST.fav.splice(i, 1); else ST.fav.push(it.id);
        save();
        var on = i < 0;
        P.el.querySelectorAll('[data-tp="fav"][data-id="' + it.id + '"]').forEach(function (x) { x.classList.toggle('on', on); x.textContent = on ? '★' : '☆'; x.setAttribute('aria-pressed', String(on)); x.setAttribute('aria-label', on ? '取消收藏' : '收藏'); });
        flash(on ? '收藏了' : '取消收藏');
        if (P.tab === 'my' && P.sub === 'fav' && !on) paintBody();
      }
      else if (a === 'hide' && it) {
        if (ST.hidden.indexOf(it.id) < 0) ST.hidden.push(it.id);
        var fi = ST.fav.indexOf(it.id); if (fi >= 0) ST.fav.splice(fi, 1);
        save();
        P.recIds = P.recIds.filter(function (x) { return x !== it.id; });
        flash('之後不會再出現（到「我的 → 已隱藏」可以恢復）');
        paintBody();
      }
      else if (a === 'unhide' && id) { ST.hidden = ST.hidden.filter(function (x) { return x !== id; }); save(); paintBody(); }
      else if (a === 'del' && it && it.custom) { ST.custom = ST.custom.filter(function (x) { return x.id !== it.id; }); ST.fav = ST.fav.filter(function (x) { return x !== it.id; }); save(); reindexCustom(); paintBody(); }
      else if (a === 'add') {
        var ta = P.el.querySelector('[data-tp="newtext"]'), cs = P.el.querySelector('[data-tp="newcat"]'), cw = P.el.querySelector('[data-tp="newwho"]');
        var row = parseOne(ta && ta.value, cs ? cs.value : 'gen');
        if (!row) { flash('先寫一則話題'); return; }
        var r = addCustom([row], cw && cw.checked ? P.C.cid : '');
        if (!r.added) { flash(ST.custom.length >= MAX_CUSTOM ? '自訂話題最多 ' + MAX_CUSTOM + ' 則' : '題庫裡已經有一樣的話題了'); return; }
        if ((row.b & F.r) && !P.C.rom) flash('加入了；這則是戀愛向的，和 ' + P.C.name + ' 聊天時不會出現');
        else flash('加入了');
        paintBody();
      }
      else if (a === 'import') { var f = P.el.querySelector('[data-tp="file"]'); if (f) f.click(); }
      else if (a === 'clearrecent') { ST.recent = []; save(); flash('清除了最近使用'); }
      else if (a === 'clearhidden') { ST.hidden = []; save(); flash('全部恢復顯示了'); }
      else if (a === 'back') paintList(true);
      else if (a === 'sendone') {
        var t1 = P.el.querySelector('[data-ed="one"]'), v = t1 ? t1.value.trim() : '';
        if (!v) { flash('內容是空的'); return; }
        var ed = P.edit && P.edit.it, who = inst.state.who;
        close(function () { sendNow(v); if (ed && ed.k === 'deep') armDeep(who, { s: ed.s, id: ed.id }, v, true); });
      }
      else if (a === 'partadd') {
        var box = P.el.querySelector('[data-ed="parts"]');
        if (box.querySelectorAll('.pt').length >= 10) { flash('最多 10 段'); return; }
        box.insertAdjacentHTML('beforeend', partHTML('', box.querySelectorAll('.pt').length));
        var ts = box.querySelectorAll('textarea'); try { ts[ts.length - 1].focus(); } catch (x) { /* 略過 */ }
      }
      else if (a === 'partdel') { var rowEl = b.closest('.pt'); if (rowEl) rowEl.remove(); renumber(); }
      else if (a === 'runstart') {
        var parts = readParts();
        if (!parts.length) { flash('至少要有一段'); return; }
        var w = P.el.querySelector('[data-ed="wait"]');
        startRun(parts, w ? !!w.checked : ST.wait);
      }
      else if (a === 'gamestart') {
        var g = P.edit && P.edit.it, g1 = P.el.querySelector('[data-ed="g1"]'), g2 = P.el.querySelector('[data-ed="g2"]'), g3 = P.el.querySelector('[data-ed="g3"]');
        if (!g || !g1 || !g1.value.trim()) { flash('開場與規則不能是空的'); return; }
        startGame(outText(g.t[0], null), g1.value.trim(), g2 ? g2.value.trim() : '', g3 && g3.value.trim() ? g3.value.trim() : '遊戲結束～');
      }
    }

    // ---------- 入口：輸入框旁的「話題」鍵 ----------
    if (!root.__tpTap) {
      root.__tpTap = true;
      root.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-tp="open"]');
        if (!b || !root.contains(b)) return;
        e.preventDefault();
        if (P) close(); else open();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !P) return;
      e.preventDefault();
      if (P.view === 'edit') paintList(true); else close();
    });
    if (typeof W.handleBack === 'function' && !W.__tpBack) {
      W.__tpBack = true;
      var origBack = W.handleBack;
      W.handleBack = function () {
        if (P) { if (P.view === 'edit') paintList(true); else close(); return true; }
        return origBack.apply(this, arguments);
      };
    }
    // 換聊天對象、離開聊天室：條跟著換；面板開著就關掉
    var origVals = inst.renderVals, lastKey = '';
    inst.renderVals = function () {
      var v = origVals.apply(this, arguments);
      try {
        var k = this.state.view + '|' + this.state.who;
        if (k !== lastKey) {
          lastKey = k;
          setTimeout(function () { if (P && (inst.state.view !== 'chat' || inst.state.who !== P.who)) close(); lastHTML = ''; tick(); }, 0);
        }
      } catch (e) { console.warn('[topics]', e); }
      return v;
    };
    // 測試用：不公開
    inst.__topics = { open: open, close: close, state: function () { return { P: !!P, RUN: RUN, DEEP: DEEP, ST: ST }; }, gate: GATE, tick: tick };
    tick();
  });
})();
