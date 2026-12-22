/* 小劇場（os/Theater.html）：照角色的人設和你們的聊天寫「番外」短篇。
 * - 角色：GET /api/characters（一位到四位）；素材：最近聊天（/api/conversations/:id/messages）、角色記憶（/api/characters/:id/memories）、你自己寫的點子
 * - 生成：POST /api/ai/design（使用者目前的 AI 設定：餘溫官方或自己接的模型；沒接就是示範模式，給一篇內建範例）
 *   只有一位角色時帶 characterId：用 TA 在聊天用的同一個模型（角色設定裡綁定的模型）；綁定了模型的話先 GET /api/ai/design?characterId= 問實際會用哪個，
 *   價格和示範模式照那個顯示，綁定的沒用上就照實寫出來。兩位以上一起寫時用預設的 AI（各自綁定的模型不套用，畫面上也這樣寫）
 *   帶 len（詳細／劇情／長篇）：用餘溫官方時照聊天長度的價格收虹幣，價格從外殼的 YWLen（yw-len.js）讀，不在這裡寫死
 * - 分級：GET /api/theater/gate（後端既有的 ywToneOk／ywMinorOn）＋ os/rating.js（年齡段）＋ 外殼的 ywTone（18+ 模式的用詞與露骨描寫）
 *   戀愛向只給「你確認滿 18」而且「角色本來就能談戀愛」的組合；18+ 的用詞只在單一角色時套用（跟群聊一樣，多人不套用）；牽涉未成年一律不寫親密內容
 * - 成品：localStorage「warmth.theater.v1」（每個身分各一份；雲端存檔會一起帶走）
 * - 角色資料卡的「寫一篇番外」：sessionStorage「warmth.theater.char」＝角色 id（os/char-plus.js 寫）
 * - 夢境（os/Dream.html）的「轉成番外」：sessionStorage「warmth.theater.dream」＝{ id, cid, name, desc, me, ta, open, text, woke }（那場夢的世界和對話），當成素材寫平行世界番外 */
(function () {
  'use strict';
  var W = window.WOS;
  var TOP = (function () { try { return window.top; } catch (e) { return null; } })();
  var R = window.WarmthRating;
  var root = document.getElementById('throot');
  var view = document.getElementById('thview');
  var busyEl = document.getElementById('thbusy');
  var sheetWrap = document.getElementById('thsheet');
  var toastEl = document.getElementById('thtoast');
  if (!root || !W) return;

  var KEY = 'warmth.theater.v1', MAX = 60, MAXCAST = 4;
  var TYPES = [
    { id: 'daily', n: '日常番外', d: '你們平常的一天' },
    { id: 'festival', n: '節日番外', d: '一起過某個節日' },
    { id: 'prequel', n: '前傳', d: '認識你之前的 TA' },
    { id: 'after', n: '後日談', d: '最近那件事之後' },
    { id: 'pov', n: '角色視角', d: '用 TA 的「我」寫' },
    { id: 'custom', n: '自訂', d: '題目你來定' }
  ];
  // 篇幅 → 聊天長度（價格與字數上限照那個長度）：短≈詳細、中≈劇情、長≈長篇
  var LENS = [
    { id: 'short', n: '短', words: 500, range: '400～600', len: 'detailed', tok: 1600 },
    { id: 'mid', n: '中', words: 1500, range: '1300～1800', len: 'story', tok: 4000 },
    { id: 'long', n: '長', words: 3000, range: '2600～3400', len: 'novel', tok: 6000 }
  ];
  var FESTS = ['聖誕節', '跨年夜', '農曆新年', '元宵節', '情人節', '白色情人節', '端午節', '七夕', '中秋節', '萬聖節', 'TA 的生日', '你的生日', '你們的紀念日'];
  var NS = [20, 50, 100];

  var S = {
    chars: [], convs: null, ai: { mode: 'demo', name: '' }, coins: null, gate: {}, gateUser: null, items: [],
    route: {},   // 角色 id → 後端回的 route（這位角色實際用哪個模型、綁定的有沒有用上）；AI 設定可能改過時清空
    told: {},         // 這次打開已經提醒過的（角色＋那句提醒）：同一件事只跳一次，情況變了（例如角色後來刪掉）再跳
    asked: {},        // 這次打開已經問過後端（GET /api/ai/design）的角色：每位只問一次，問不到就照預設的 AI
    view: 'new', back: [], cur: null, showAll: false,
    f: { sel: [], chat: true, mem: false, n: 50, idea: '', type: 'daily', fest: '', custom: '', pov: '', len: 'short', dream: null, dreamOn: false }
  };

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var tT = 0;
  function toast(m, ms) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, ms || 2600); }
  function api(p, o) { return W.api(p, o); }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(t) { var d = new Date(t); return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function typeOf(id) { return TYPES.filter(function (t) { return t.id === id; })[0] || TYPES[0]; }
  function lenOf(id) { return LENS.filter(function (l) { return l.id === id; })[0] || LENS[0]; }
  function charOf(id) { return S.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function words(t) { return String(t || '').replace(/\s+/g, '').length; }
  function defFest() {
    var d = new Date(), m = d.getMonth() + 1, t = d.getDate();
    if (m === 12 && t <= 26) return '聖誕節';
    if ((m === 12 && t > 26) || (m === 1 && t <= 2)) return '跨年夜';
    if (m === 1 || (m === 2 && t <= 10)) return '農曆新年';
    if (m === 2) return '情人節';
    if (m === 3) return '白色情人節';
    if (m >= 4 && m <= 6) return '端午節';
    if (m === 7 || (m === 8 && t <= 20)) return '七夕';
    if (m <= 9) return '中秋節';
    if (m === 10) return '萬聖節';
    return '聖誕節';
  }
  S.f.fest = defFest();

  // ---------- 本機存檔 ----------
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); S.items = o && Array.isArray(o.items) ? o.items.filter(function (x) { return x && x.id && typeof x.text === 'string'; }) : []; } catch (e) { S.items = []; }
  }
  function save() {
    S.items.sort(function (a, b) { return (b.upd || b.at) - (a.upd || a.at); });
    if (S.items.length > MAX) S.items = S.items.slice(0, MAX);
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, items: S.items })); return true; } catch (e) { toast('這台裝置的空間不夠，存不進去了：先刪掉幾篇舊的再試', 4000); return false; }
  }
  function itemOf(id) { return S.items.filter(function (x) { return x.id === id; })[0] || null; }

  // ---------- 外殼：AI 設定、價格、虹幣 ----------
  function YL() { try { return TOP && TOP.YWLen && TOP.YWLen.by ? TOP.YWLen : null; } catch (e) { return null; } }
  function OF() { try { return TOP && TOP.YWOfficial ? TOP.YWOfficial : null; } catch (e) { return null; } }
  function tone() { try { return TOP && TOP.ywTone && TOP.ywTone.real ? TOP.ywTone : null; } catch (e) { return null; } }
  // 這個篇幅照哪一種聊天長度計價（從 yw-len.js 讀；讀不到就不顯示價格）
  function price(l) { var Y = YL(); if (!Y) return null; var x = Y.by(l.len); return x && x.id === l.len ? x : null; }
  function loadAI() {
    return api('/api/providers').then(function (p) {
      var list = (p && p.providers) || [], cur = list.filter(function (x) { return x && x.id === (p && p.defaultId); })[0] || null;
      var mock = !p || !cur || (p.active && p.active.provider === 'mock'), O = OF();
      var off = !!cur && (cur.preset === 'warmth' || !!(O && O.is && O.is(cur.baseUrl)));
      S.ai = { mode: mock ? 'demo' : off ? 'official' : 'own', name: cur ? String(cur.name || '') : '' };
      S.route = {}; S.asked = {};
      if (S.ai.mode === 'official') wallet(true);
    }, function () { S.ai = { mode: 'demo', name: '' }; S.route = {}; S.asked = {}; });
  }
  function wallet(again) {
    var O = OF();
    if ((again || S.coins == null) && O && O.wallet) O.wallet(1).then(function (w) { if (w && w.coins != null) { S.coins = Number(w.coins); if (S.view === 'new') render(); } }, function () { /* 沒登入：不顯示餘額 */ });
  }
  // ---------- 這篇用哪個模型 ----------
  // 一位角色：跟 TA 的聊天走同一條路（角色綁定了模型或是新手教學的角色才問後端）；兩位以上：預設的 AI
  function soloOf(cids) { return cids && cids.length === 1 ? String(cids[0]) : ''; }
  function needRoute(c) { var x = c && c.data; return !!(x && (x.sandbox === true || (x.model && typeof x.model === 'object' && (x.model.providerId || x.model.model)))); }
  function keepRoute(cid, r) {
    if (!cid || !r || typeof r !== 'object' || !/^(demo|official|own)$/.test(String(r.mode))) return;
    S.route[cid] = r;
    if (r.mode === 'official') wallet();
  }
  function loadRoute(cid) {
    var c = charOf(cid);
    if (!cid || S.route[cid] || S.asked[cid] || !needRoute(c)) return Promise.resolve();
    S.asked[cid] = 1;
    return api('/api/ai/design?characterId=' + encodeURIComponent(cid)).then(function (r) { keepRoute(cid, r && r.route); }, function () { /* 問不到：照預設的 AI 顯示 */ });
  }
  function aiFor(cids) {
    var r = S.route[soloOf(cids)];
    return r ? { mode: r.mode, name: r.provider ? r.provider + (r.model ? '・' + r.model : '') : '', route: r } : S.ai;
  }
  function prep(ids) { return Promise.all([loadGate(ids)].concat(ids.map(loadRoute))); }
  function routeWhy(cids) {
    var cid = soloOf(cids), r = cid && S.route[cid];
    if (!cid) {
      var bound = (cids || []).map(charOf).filter(function (c) { return needRoute(c) && !(c.data && c.data.sandbox === true); });
      return bound.length ? { title: '幾位角色一起寫：用預設的 AI', text: bound.map(function (c) { return c.name; }).join('、') + '綁定的模型只在單獨寫' + (bound.length > 1 ? '各自' : '') + '的番外時使用；這篇用你預設的 AI' + (S.ai.name ? '（' + S.ai.name + '）' : '') + '。' } : null;
    }
    if (!r) return null;
    var nm = (charOf(cid) || {}).name || 'TA', used = r.mode === 'demo' ? '示範模式' : (r.provider || '預設的 AI') + (r.model ? '・' + r.model : '');
    if (r.char === 'gone') return { title: '找不到這位角色', text: '角色列表裡已經沒有這位角色（可能刪掉了），所以這篇用你預設的 AI（' + used + '）。' };
    var f = r.fallback; if (!f) return null;
    var want = f.provider ? f.provider + (f.model ? '・' + f.model : '') : f.model || '綁定的模型';
    var t = {
      gone: nm + '綁定的 AI 服務已經刪掉了，這篇改用' + used + '。想換一個，到和' + nm + '的聊天設定「TA 用的模型」重新選。',
      locked: '你的方案只能用餘溫官方，' + nm + '綁定的「' + want + '」這次沒用上，改用' + used + '。',
      official: '用餘溫官方時由官方安排模型，' + nm + '綁定的「' + (f.model || want) + '」不會用到。',
      nokey: nm + '綁定的「' + want + '」還沒填金鑰，所以這篇是示範模式。到「AI 服務」補上金鑰就好。',
      model: nm + '綁定的「' + want + '」沒用上，改用' + used + '。'
    }[f.why] || nm + '綁定的「' + want + '」沒用上，改用' + used + '。';
    return { title: nm + '綁定的模型沒用上', text: t, key: f.why };
  }
  // 後端回的 route：記下來；綁定的模型沒用上時，這次打開第一次遇到就提醒一次
  function seen(cid, r) {
    if (!cid || !r) return;
    keepRoute(cid, r);
    var w = routeWhy([cid]);
    if (w && !S.told[cid + '|' + w.text]) { S.told[cid + '|' + w.text] = 1; setTimeout(function () { toast(w.text, 5200); }, 3400); }
  }
  try { W.listenHost('yw-len-paid', function (e) { var c = e && e.detail && e.detail.coins; if (c != null && c !== '') S.coins = Number(c); }); } catch (e) { /* 略過 */ }

  // ---------- 角色、分級 ----------
  function loadChars() {
    return api('/api/characters').then(function (r) {
      var list = (r && (r.characters || r)) || [];
      S.chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
    }, function () { S.chars = []; });
  }
  function loadGate(ids) {
    var need = ids.filter(function (id) { return !S.gate[id]; });
    if (!need.length && S.gateUser) return Promise.resolve();
    return api('/api/theater/gate?ids=' + encodeURIComponent(ids.join(','))).then(function (g) {
      S.gateUser = { minor: !!(g && g.minor), adult: !!(g && g.adult), user: (g && g.user) || {} };
      ((g && g.chars) || []).forEach(function (c) { S.gate[c.id] = { romance: !!c.romance, kin: !!c.kin }; });
      ids.forEach(function (id) { if (!S.gate[id]) S.gate[id] = { romance: false, kin: false }; });
    }, function () {   // 問不到（舊的後端）：當成一般向，不寫戀愛
      S.gateUser = S.gateUser || { minor: false, adult: false, user: {} };
      ids.forEach(function (id) { if (!S.gate[id]) S.gate[id] = { romance: false, kin: false }; });
    });
  }
  function ageOf(c) { return c && c.data ? c.data.age : null; }
  // 這一篇的分級：bond（一般向）／romance（戀愛向，親密場景轉場）／adult（18+ 模式的用詞與描寫，只限單一角色）
  function rateFor(cast) {
    var g = S.gateUser || { minor: false, adult: false }, T = tone();
    var userAdult = !g.minor && (g.adult || !!(T && T.on()));
    var minors = cast.filter(function (c) { return R && R.band(ageOf(c)) === 'minor'; });
    var rom = userAdult ? cast.filter(function (c) { var x = S.gate[c.id]; return x && x.romance && (!R || R.adult(ageOf(c))); }) : [];
    var kin = cast.filter(function (c) { var x = S.gate[c.id]; return x && x.kin; });
    var adult = rom.length === 1 && cast.length === 1 && !!(T && T.on());
    var could = !userAdult && cast.some(function (c) { var x = S.gate[c.id]; return x && x.romance; });
    return { level: adult ? 'adult' : rom.length ? 'romance' : 'bond', rom: rom, minors: minors, kin: kin, userAdult: userAdult, userMinor: !!g.minor, could: could };
  }

  // ---------- 素材 ----------
  function loadConvs() {
    if (S.convs) return Promise.resolve(S.convs);
    return api('/api/conversations').then(function (r) { var l = r && (r.conversations || r); S.convs = Array.isArray(l) ? l : []; return S.convs; }, function () { S.convs = []; return S.convs; });
  }
  function convOf(cid) {
    return (S.convs || []).filter(function (c) { return c && c.type === 'direct' && ((c.members || []).indexOf(cid) >= 0 || c.characterId === cid); })[0] || null;
  }
  var KINDN = { image: '照片', photo: '照片', sticker: '貼圖', voice: '語音', video: '影片', music: '分享了一首歌', redpacket: '紅包', transfer: '轉帳', location: '位置', call: '通話', gift: '禮物', card: '卡片', file: '檔案' };
  function msgText(m) {
    var k = String(m.kind || 'text'), t = String(m.content || '');
    if (k !== 'text' && (KINDN[k] || /^[\[{]|^https?:|^data:/.test(t.trim()))) return '［' + (KINDN[k] || '其他訊息') + '］';
    t = t.replace(/\[\[[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim();
    return t.length > 220 ? t.slice(0, 220) + '…' : t;
  }
  function chatFor(c, n, uname) {
    var cv = convOf(c.id);
    if (!cv) return Promise.resolve('');
    return api('/api/conversations/' + encodeURIComponent(cv.id) + '/messages?limit=' + n).then(function (r) {
      var list = Array.isArray(r) ? r : (r && r.messages) || [];
      var lines = list.filter(function (m) { return m && m.sender !== 'system' && m.kind !== 'system'; }).map(function (m) {
        var who = m.sender === 'user' ? (uname || '你') : (m.sender === c.id ? c.name : ((charOf(m.sender) || {}).name || 'TA'));
        var t = msgText(m);
        return t ? who + '：' + t : '';
      }).filter(Boolean);
      return lines.length ? '【和' + c.name + '最近的聊天（由舊到新，' + lines.length + ' 則）】\n' + lines.join('\n') : '';
    }, function () { return ''; });
  }
  function memFor(c) {
    return api('/api/characters/' + encodeURIComponent(c.id) + '/memories').then(function (r) {
      var list = ((r && r.memories) || []).filter(function (m) { return m && !m.retracted && m.scope !== 'me' && m.kind !== 'dream' && m.content; });
      list.sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.importance || 0) - (a.importance || 0) || (b.createdAt || 0) - (a.createdAt || 0); });
      var out = list.slice(0, 18).map(function (m) { return '・' + String(m.content).slice(0, 160); });
      return out.length ? '【' + c.name + '記得的事】\n' + out.join('\n') : '';
    }, function () { return ''; });
  }

  // ---------- 人設 ----------
  var PF = [['age', '年齡'], ['gender', '性別'], ['occupation', '職業'], ['tagline', '一句話介紹'], ['personality', '個性'], ['tags', '特質'], ['persona', '人設'], ['speech', '說話方式'],
    ['likes', '喜歡'], ['dislikes', '討厭'], ['relation', '和你的關係'], ['meetStory', '你們怎麼認識的'], ['background', '背景'], ['story', '過去'], ['about', '簡介'], ['district', '住在'], ['secrets', '秘密'], ['neverDo', '絕對不會做的事']];
  var SUBK = { callUser: '怎麼叫你', catchphrases: '口頭禪', style: '語氣', tone: '語氣', core: '核心', contrast: '反差', habits: '習慣', quirks: '小習慣', dialect: '口音' };
  function flat(v, d) {
    if (v == null || v === false || v === true) return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v).trim();
    if (Array.isArray(v)) return v.map(function (x) { return flat(x, d + 1); }).filter(Boolean).join('、');
    if (typeof v === 'object' && d < 2) return Object.keys(v).filter(function (k) { return SUBK[k] || /^[一-鿿]/.test(k); }).map(function (k) { var t = flat(v[k], d + 1); return t ? (SUBK[k] || k) + '：' + t : ''; }).filter(Boolean).join('；');
    return '';
  }
  function profile(c, budget) {
    var d = (c && c.data) || {}, out = ['名字：' + c.name], used = 0;
    PF.forEach(function (p) {
      var t = flat(d[p[0]], 0); if (!t) return;
      if (t.length > 320) t = t.slice(0, 320) + '…';
      if (used + t.length > budget) return;
      used += t.length; out.push(p[1] + '：' + t);
    });
    return out.join('\n');
  }

  // ---------- 提示 ----------
  function castOf(p) {
    return p.cids.map(function (id, i) { return charOf(id) || { id: id, name: (p.names && p.names[i]) || '角色', data: {} }; });
  }
  function rateLines(rt, cast) {
    var names = function (l) { return l.map(function (c) { return c.name; }).join('、'); };
    var out = [];
    if (rt.level === 'bond') out.push('這篇不寫戀愛向內容：角色之間、角色和你之間只寫友情、陪伴、信任、家人般的關心，不寫告白、曖昧、親吻、親密接觸或性暗示。');
    else {
      out.push(names(rt.rom) + '和你都是成年人，走戀愛路線：可以寫曖昧、心動、戀人之間的相處和擁抱親吻。');
      var others = cast.filter(function (c) { return rt.rom.indexOf(c) < 0; });
      if (others.length) out.push(names(others) + '只寫友情、陪伴這類非戀愛的感情，不和任何人發展戀愛或親密互動。');
      var T = tone();
      if (rt.level === 'adult' && T && T.lines) out = out.concat(T.lines(T.get(), rt.rom[0].name, T.explicit()).filter(Boolean));
      else out.push('親密場景：性行為的過程不寫細節，寫到那裡就轉場帶過。');
    }
    if (rt.kin.length) out.push(names(rt.kin) + '和你是家人，只有親情：不寫和任何人的戀愛、曖昧、吃醋或親密接觸。');
    if (rt.minors.length) out.push(names(rt.minors) + '未滿 18 歲：只寫成長、友情、家人般的陪伴，絕對不寫任何戀愛、親密或性內容。');
    out.push('界線不變：只有成年人之間才寫戀愛或親密內容。任何人被設定、提到或寫成未成年，就不寫任何戀愛、親密或性內容。');
    out.push('使用者的點子如果要的內容超出上面的分級，就照分級改寫成合適的版本，不用解釋。');
    return out.join('\n');
  }
  function typeLine(p, cast) {
    var nm = cast.map(function (c) { return c.name; }).join('、');
    switch (p.type) {
      case 'festival': return '節日番外：「' + (p.fest || '節日') + '」這一天你們怎麼過。寫出節日的氣氛，還有只屬於你們的小細節。';
      case 'prequel': return '前傳：' + nm + '認識你之前的某段日子。照人設裡的背景寫，可以埋一兩個和後來遇見你呼應的小細節；不要改寫你們之間已經發生過的事。這篇你可以不出場。';
      case 'after': return '後日談：從素材裡最近發生的事往後寫——過了一段時間（幾天到幾年都可以，你決定），你們變成什麼樣子。';
      case 'pov': return '角色視角：全篇用' + (p.pov || cast[0].name) + '的第一人稱「我」來寫。挑你們之間的某一段事（優先用素材裡真的發生過的），寫出 TA 當時心裡沒說出口的想法。';
      case 'custom': return '自訂題目：' + (p.custom || '自由發揮');
      default: return '日常番外：你們平常某一天裡的一小段。輕鬆、有生活感，從小事寫出你們的相處，不需要大事件。';
    }
  }
  function buildSystem(p, cast, rt) {
    var U = (S.gateUser && S.gateUser.user) || {}, uname = U.name || '';
    var l = lenOf(p.len), budget = Math.max(500, Math.floor(3200 / cast.length));
    var parts = [
      '你是「餘溫」App 小劇場的作者，替使用者和 TA（App 裡的虛構角色）寫番外短篇。',
      '【寫法】繁體中文小說體：有場景、動作、對白和心裡的話，對白用「」。照每個角色原本的個性和說話方式寫，不要寫成別人。' +
        (p.type === 'pov' ? '使用者在文中用「你」稱呼。' : '角色用名字或第三人稱寫，使用者在故事裡用「你」稱呼。') +
        (uname ? '（使用者叫「' + uname + '」，角色平常怎麼叫你就怎麼叫。）' : '') +
        '可以寫你的小動作和簡短對白，但不要替你做重大決定。番外可以虛構新的情節，但人物關係、稱呼、已經發生的事要和素材一致；不要整段照抄聊天內容。結尾要收好，不用省略號帶過。',
      '【番外類型】' + typeLine(p, cast),
      p.dream ? '【平行世界】這篇改寫自你們一起做的一場「夢」（IF 線／AU）：世界是「' + p.dream.name + '」' + (p.dream.desc ? '——' + p.dream.desc : '') + '。夢裡你是' + (p.dream.me || '你自己') + '，' + cast[0].name + '是' + (p.dream.ta || '這個世界裡的 TA') + '。照夢裡的世界觀、身分和發生過的事寫，人物的核心個性不變；這是平行世界的故事，不是主線。' : '',
      '【篇幅】正文約 ' + l.range + ' 字。',
      '【角色】\n' + cast.map(function (c) { return profile(c, budget); }).join('\n\n'),
      (U.gender || U.about) ? '【關於你（使用者）】' + [U.gender ? '性別：' + U.gender : '', U.about ? '自我介紹：' + U.about : ''].filter(Boolean).join('；') : '',
      '【分級】\n' + rateLines(rt, cast),
      '【輸出】第一行只寫標題（16 字以內，不加書名號、不寫「標題：」），空一行再寫正文。不要前言、後記、作者的話，不要 Markdown 符號。'
    ].filter(Boolean);
    return parts.join('\n\n').slice(0, 7900);
  }
  function gather(p, cast) {
    var U = (S.gateUser && S.gateUser.user) || {}, jobs = [];
    var n = Math.max(10, Math.floor((p.n || 50) / (cast.length > 2 ? 2 : 1)));
    if (p.chat) jobs.push(loadConvs().then(function () { return Promise.all(cast.map(function (c) { return chatFor(c, n, U.name); })); }));
    if (p.mem) jobs.push(Promise.all(cast.map(memFor)));
    if (p.dream && p.dream.text) jobs.push(Promise.resolve('【這場夢的對話（由舊到新）】\n' + p.dream.text + (p.dream.woke ? '\n\n【醒來後的小記】' + p.dream.woke : '')));
    return Promise.all(jobs).then(function (r) {
      var txt = [].concat.apply([], r).filter(Boolean).join('\n\n');
      return txt.length > 16000 ? txt.slice(txt.length - 16000) : txt;
    });
  }
  function clean(t) {
    return String(t || '').replace(/^```[a-z]*\s*/i, '').replace(/\s*```\s*$/, '').replace(/\[\[[^\]]*\]\]/g, '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  }
  function parse(t) {
    t = clean(t);
    var lines = t.split('\n'), i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    var first = (lines[i] || '').trim().replace(/^#+\s*/, '').replace(/^\*+|\*+$/g, '').replace(/^(標題|题目|題目|Title)\s*[:：]\s*/i, '').replace(/^[《「『]|[》」』]$/g, '').trim();
    if (first && first.length <= 24 && lines.length > i + 1 && !/[。！？」]$/.test(first)) return { title: first, text: lines.slice(i + 1).join('\n').trim() };
    return { title: '', text: t };
  }

  // ---------- 呼叫 AI ----------
  // cid：只有一位角色時是那位的 id（後端照 TA 在聊天用的模型寫；找不到這位角色就用預設的 AI）
  function callAI(system, prompt, l, cid) {
    var body = { system: system, prompt: prompt, maxTokens: l.tok, long: true, timeoutMs: 240000, len: l.len };
    if (cid) body.characterId = cid;
    return api('/api/ai/design', { body: body }).then(function (r) {
      seen(cid, r && r.route);
      var t = String((r && r.text) || '');
      if (!t.trim()) throw new Error('模型沒有寫出東西，請再試一次');
      return { text: t, cut: !!(r && r.truncated) };
    }, function (e) {
      seen(cid, e && e.data && e.data.route);
      var part = e && e.data && e.data.partial;
      if (part && words(part) > 200) return { text: String(part), cut: true };
      throw e;
    });
  }
  // 示範模式（還沒接 AI）：內建的一小篇，讓你先看看流程
  function demoStory(p, cast) {
    var a = cast[0].name, nm = cast.map(function (c) { return c.name; }).join('和'), idea = String(p.idea || '').trim();
    var head = { daily: '那個慢吞吞的午後', festival: (p.fest || '節日') + '的那一晚', prequel: '遇見你以前', after: '很久以後', pov: '我沒說出口的那句話', custom: p.custom || '一段小插曲' }[p.type] || '那個午後';
    var body = p.type === 'pov'
      ? '那天你問我在想什麼，我說沒什麼。\n\n其實我在想，原來有人會記得我隨口說過的話。你把那杯飲料推到我面前的時候，我差點就說出口了。\n\n「謝謝。」最後我只說了這兩個字。\n\n但我想你大概知道吧。'
      : nm + '比你早到了一點。\n\n「你又遲到了。」' + a + '嘴上這麼說，手裡卻已經替你留好了位子。\n\n' + (idea ? '你想起自己說過的那件事——' + idea + '——忍不住笑了出來。\n\n' : '') + '那天沒有發生什麼大事。你們聊了很多有的沒的，直到窗外的光一點一點暗下來。\n\n「下次再一起吧。」' + a + '說。';
    return { title: head, text: body };
  }
  // 寫一篇（新的、或重新生成）：回傳 { title, text, cut, demo, level }
  function compose(p) {
    var cast = castOf(p), cid = soloOf(p.cids);
    return prep(p.cids).then(function () {
      var rt = rateFor(cast);
      if (aiFor(p.cids).mode === 'demo') { var d = demoStory(p, cast); return { title: d.title, text: d.text, demo: true, level: rt.level }; }
      return gather(p, cast).then(function (mat) {
        var system = buildSystem(p, cast, rt);
        var prompt = (mat ? mat + '\n\n' : '（這次沒有附聊天或記憶，照人設寫。）\n\n') +
          (String(p.idea || '').trim() ? '【使用者的點子】' + String(p.idea).trim().slice(0, 500) + '\n\n' : '') +
          '照上面的設定寫這篇番外。';
        return callAI(system, prompt, lenOf(p.len), cid).then(function (r) { var x = parse(r.text); return { title: x.title, text: x.text, cut: r.cut, level: rt.level }; });
      });
    });
  }
  // 續寫：接在最後面
  function extend(it, hint, lid) {
    var cast = castOf(it), l = lenOf(lid), cid = soloOf(it.cids);
    return prep(it.cids).then(function () {
      var rt = rateFor(cast);
      if (aiFor(it.cids).mode === 'demo') return { text: '後來的事，你們都記得。\n\n' + (hint ? '（' + hint + '）\n\n' : '') + '「還要繼續嗎？」' + cast[0].name + '問。你點了點頭。', demo: true, level: rt.level };
      var p = Object.assign({}, it, { len: lid });
      var system = buildSystem(p, cast, rt).replace(/【輸出】[^]*$/, '【輸出】直接接著寫正文，不要標題、不要重複前面的內容、不要前言後記，不要 Markdown 符號。');
      var tail = it.text.length > 2600 ? '…' + it.text.slice(-2600) : it.text;
      var prompt = '這篇番外目前寫到這裡（標題：' + (it.title || '未命名') + '）：\n\n' + tail + '\n\n' + (hint ? '【接下來想看】' + hint.slice(0, 300) + '\n\n' : '') + '自然地接著往下寫約 ' + l.range + ' 字，延續前面的語氣和人物。';
      return callAI(system, prompt, l, cid).then(function (r) { return { text: clean(r.text), cut: r.cut, level: rt.level }; });
    });
  }

  // ---------- 畫面 ----------
  function go(v, push) { if (push !== false && S.view !== v) S.back.push(S.view); S.view = v; render(true); view.scrollTop = 0; }
  function back() {
    if (sheetWrap.firstChild) { closeSheet(); return; }
    if (S.back.length) { S.view = S.back.pop(); render(true); view.scrollTop = 0; return; }
    W.back();
  }
  function setHead(title, sub) {
    document.getElementById('thtitle').textContent = title;
    document.getElementById('thsub').textContent = sub || '';
    var sb = document.getElementById('thside');
    if (S.view === 'list') { sb.innerHTML = svg('M12 5v14M5 12h14'); sb.setAttribute('aria-label', '寫新的番外'); }
    else { sb.innerHTML = svg('M5 4.5h10.5L19 8v11.5H5zM15 4.5V8h4M8 12h8M8 15.5h5') + (S.items.length ? '<em>' + S.items.length + '</em>' : ''); sb.setAttribute('aria-label', '我的作品（' + S.items.length + ' 篇）'); }
  }
  function render(anim) {
    var h = S.view === 'list' ? vList() : S.view === 'read' ? vRead() : vNew();
    if (W?.live && S.view !== 'read') h = '<button type="button" class="th-ghost" data-t="stage">' +
      svg('M3 5h18v15H3zM3 10h18M6 5l3 5m3-5 3 5m2-5 3 5M10 13l5 2-5 2z') +
      esc(window.WarmthI18n?.t('files.newStage') || '分鏡劇場') + '</button>' + h;
    view.innerHTML = '<div class="' + (anim ? 'th-in' : '') + '">' + h + '</div>';
    var old = root.querySelector('.th-go, .th-acts'); if (old) old.remove();
    if (S.view === 'new') root.insertAdjacentHTML('beforeend', goBar());
    else if (S.view === 'read' && itemOf(S.cur)) root.insertAdjacentHTML('beforeend', actBar());
  }
  function avatar(c) {
    var src = c && (c.avatar || (c.data && c.data.avatar));
    return '<span class="th-av">' + (src && typeof src === 'string' ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : esc(String((c && c.name) || '?').slice(0, 1))) + '</span>';
  }

  // 寫新的
  function vNew() {
    setHead('小劇場', '寫一篇番外');
    var f = S.f, h = '';
    if (!S.chars.length) return h + '<div class="th-empty">' + svg('M3.5 4.5h17M3.5 19.5h17M5 4.5c0 5.4 1.6 9.2 4.6 11.2M19 4.5c0 5.4-1.6 9.2-4.6 11.2') + '<b>還沒有角色</b><p>' + (W.live ? '先到聊天建立或加入一位角色，再回來寫 TA 的番外。' : '請從餘溫主畫面打開小劇場。') + '</p></div>';
    // 角色
    var list = S.chars.slice(), shown = S.showAll ? list : list.slice(0, 8);
    f.sel.forEach(function (id) { if (shown.indexOf(charOf(id)) < 0 && charOf(id)) shown.push(charOf(id)); });
    h += '<section class="th-sec"><div class="th-h"><b>角色</b><span>可以選 1～' + MAXCAST + ' 位，已選 ' + f.sel.length + '</span></div><div class="th-cast">' +
      shown.map(function (c) { var i = f.sel.indexOf(c.id); return '<button type="button" class="th-who" data-t="pick" data-id="' + esc(c.id) + '" aria-pressed="' + (i >= 0) + '">' + avatar(c) + '<span>' + esc(c.name) + '</span>' + (i >= 0 && f.sel.length > 1 ? '<i>' + (i + 1) + '</i>' : '') + '</button>'; }).join('') +
      (list.length > 8 && !S.showAll ? '<button type="button" class="th-more" data-t="all">看全部 ' + list.length + ' 位</button>' : '') + '</div></section>';
    // 素材
    h += '<section class="th-sec"><div class="th-h"><b>素材</b><span>寫的時候參考哪些</span></div><div class="th-chips">' +
      '<button type="button" class="th-chip" data-t="src" data-k="chat" aria-pressed="' + f.chat + '">最近的聊天</button>' +
      '<button type="button" class="th-chip" data-t="src" data-k="mem" aria-pressed="' + f.mem + '">TA 的記憶</button>' +
      (f.dream ? '<button type="button" class="th-chip" data-t="src" data-k="dreamOn" aria-pressed="' + f.dreamOn + '">夢境《' + esc(f.dream.name || '平行世界') + '》</button>' : '') + '</div>' +
      (f.chat ? '<div class="th-row"><span>取最近</span><div class="th-chips">' + NS.map(function (n) { return '<button type="button" class="th-chip" data-t="n" data-n="' + n + '" aria-pressed="' + (f.n === n) + '">' + n + ' 則</button>'; }).join('') + '</div></div>' : '') +
      '<div class="th-row" style="display:block"><textarea class="th-ta" id="thidea" maxlength="500" placeholder="一句點子（選填）：例如「下雨天一起被困在便利商店」">' + esc(f.idea) + '</textarea></div></section>';
    // 類型
    h += '<section class="th-sec"><div class="th-h"><b>番外類型</b></div><div class="th-types">' +
      TYPES.map(function (t) { return '<button type="button" class="th-type" data-t="type" data-id="' + t.id + '" aria-pressed="' + (f.type === t.id) + '"><b>' + t.n + '</b><small>' + t.d + '</small></button>'; }).join('') + '</div>';
    if (f.type === 'festival') h += '<div class="th-row"><span>哪個節日</span><select class="th-sel" id="thfest">' + FESTS.concat(FESTS.indexOf(f.fest) < 0 && f.fest ? [f.fest] : []).map(function (x) { return '<option' + (x === f.fest ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>';
    if (f.type === 'pov') {
      var sel = f.sel.map(charOf).filter(Boolean);
      if (sel.length > 1) h += '<div class="th-row"><span>誰的視角</span><div class="th-chips">' + sel.map(function (c) { return '<button type="button" class="th-chip" data-t="pov" data-id="' + esc(c.id) + '" aria-pressed="' + ((f.pov || sel[0].id) === c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div></div>';
    }
    if (f.type === 'custom') h += '<div class="th-row" style="display:block"><input class="th-inp" id="thcustom" maxlength="120" placeholder="題目：例如「如果我們是同班同學」" value="' + esc(f.custom) + '"></div>';
    h += '</section>';
    // 篇幅
    h += '<section class="th-sec"><div class="th-h"><b>篇幅</b></div><div class="th-lens">' +
      LENS.map(function (l) { return '<button type="button" class="th-len" data-t="len" data-id="' + l.id + '" aria-pressed="' + (f.len === l.id) + '"><b>' + l.n + '</b><small>約 ' + num(l.words) + ' 字</small></button>'; }).join('') + '</div></section>';
    h += costBox(lenOf(f.len), '', f.sel) + rateBox();
    h += '<div class="th-info"><h3>' + svg('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z') + '想跟 TA 一起演？</h3><p>番外是 TA 寫好給你讀的。想自己走進平行世界、一句一句和 TA 演出來，到「夢境」；夢醒了也能帶回這裡寫成番外。</p><button type="button" class="th-link" data-t="dream">打開夢境</button></div>';
    return h;
  }
  // cids：這篇的角色（一位時照 TA 實際用的模型顯示：綁定了自己的服務商就不扣虹幣、綁定了官方就照聊天計價）
  function costBox(l, what, cids) {
    var ic = svg('M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9.5 9.5h4a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6h4M12 7.8v1.7M12 16.7v1.5');
    var ai = aiFor(cids || []), r = ai.route, why = routeWhy(cids || []), solo = charOf(soloOf(cids || []));
    var note = why ? '<div class="th-info th-route"><h3>' + svg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.6h.01') + esc(why.title) + '</h3><p>' + esc(why.text) + '</p>' + (why.key === 'nokey' ? '<button type="button" class="th-link" data-t="ai">打開 AI 服務</button>' : '') + '</div>' : '';
    var mine = r && r.bound && r.honoured && solo ? '跟聊天一樣，用' + esc(solo.name) + '綁定的模型。' : '';
    if (ai.mode === 'demo') return note + '<div class="th-info"><h3>' + ic + '示範模式</h3><p>' + (solo && solo.data && solo.data.sandbox === true && !why ? esc(solo.name) + '是新手教學的角色，這裡也只給內建的小範例，不連網、不計費。' : '還沒有接上 AI，這次會給你一篇內建的小範例。到「AI 服務」接上餘溫官方或自己的模型，就會照你們的聊天寫。') + '</p>' + (why ? '' : '<button type="button" class="th-link" data-t="ai">打開 AI 服務</button>') + '</div>';
    if (ai.mode === 'own') return note + '<div class="th-info"><h3>' + ic + '用你自己的 AI' + (ai.name ? '（' + esc(ai.name) + '）' : '') + '</h3><p>' + mine + '不扣虹幣，費用由你的服務商計算。' + (what || '') + '</p></div>';
    var pr = price(l);
    return note + '<div class="th-info"><h3>' + ic + '用餘溫官方寫' + (pr ? '：大約 ' + num(pr.rc) + ' 虹幣' : '') + '</h3><p>' + mine +
      (pr ? '照聊天長度「<b>' + esc(pr.name) + '</b>」的價格計算，寫完照實際字數結算，多的退回；失敗全退。' : '照聊天長度的價格計算。') +
      (S.coins != null ? '你現在有 <b>' + num(S.coins) + '</b> 虹幣。' : '') + (what || '') + '</p></div>';
  }
  function rateBox() {
    var cast = S.f.sel.map(charOf).filter(Boolean);
    if (!cast.length) return '';
    var ready = cast.every(function (c) { return S.gate[c.id]; });
    var ic = svg('M12 3.5l7 3v5.2c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.5z');
    if (!ready) return '<div class="th-info"><h3>' + ic + '內容分級</h3><p>確認中…</p></div>';
    var rt = rateFor(cast), names = rt.rom.map(function (c) { return c.name; }).join('、'), t;
    if (rt.level === 'adult') t = '<b>18+ 模式</b>開著：' + esc(names) + '的這篇照你的用詞與描寫設定寫（只限成年人之間）。';
    else if (rt.level === 'romance') t = '<b>戀愛向</b>：' + esc(names) + '可以寫心動和戀人之間的相處，親密場景轉場帶過。' + (cast.length > 1 && tone() && tone().on() ? '多位角色時不套用 18+ 的用詞。' : '');
    else t = '<b>一般向</b>：寫友情、陪伴與信任。' + (rt.could ? '想寫戀愛向，要先確認你已滿 18（設定 › 18+ 模式）。' : '');
    if (rt.minors.length) t += '有未滿 18 歲的角色：不寫任何戀愛或親密內容。';
    return '<div class="th-info"><h3>' + ic + '內容分級</h3><p>' + t + '</p></div>';
  }
  function goBar() {
    var l = lenOf(S.f.len), pr = aiFor(S.f.sel).mode === 'official' ? price(l) : null;
    return '<div class="th-go"><button type="button" class="th-btn" data-t="write"' + (S.f.sel.length ? '' : ' disabled') + '>' + svg('M4 20l4.2-1 10.3-10.3a2 2 0 0 0-3-3L5.2 16 4 20zM13.8 6.8l3 3') + '開始寫' + (pr ? '<small>（約 ' + num(pr.rc) + ' 虹幣）</small>' : '') + '</button></div>';
  }

  // 我的作品
  function vList() {
    setHead('我的作品', S.items.length ? S.items.length + ' 篇番外' : '');
    if (!S.items.length) return '<div class="th-empty">' + svg('M5 4.5h10.5L19 8v11.5H5zM15 4.5V8h4M8 12h8M8 15.5h5') + '<b>還沒有番外</b><p>選一位角色，寫一篇你們的番外吧。</p><button type="button" class="th-btn" data-t="new">寫一篇</button></div>';
    return '<div class="th-list">' + S.items.map(function (it) {
      return '<button type="button" class="th-card" data-t="open" data-id="' + esc(it.id) + '"><h2>' + esc(it.title || '未命名') + '</h2>' + metaRow(it) + '<p>' + esc(it.text.slice(0, 120)) + '</p></button>';
    }).join('') + '</div>';
  }
  function metaRow(it) {
    var l = lenOf(it.len);
    return '<div class="th-meta"><span class="th-tag">' + esc(typeOf(it.type).n) + '</span><span>' + esc((it.names || []).join('、')) + '</span><span>· ' + num(words(it.text)) + ' 字</span><span>· ' + fmt(it.upd || it.at) + '</span>' + (it.demo ? '<span>· 示範</span>' : '') + (it.dream ? '<span>· 夢境番外</span>' : '') + (l ? '' : '') + '</div>';
  }

  // 閱讀
  function vRead() {
    var it = itemOf(S.cur);
    if (!it) { setHead('小劇場', ''); return '<div class="th-empty"><b>這篇不見了</b><p>可能已經刪掉了。</p></div>'; }
    setHead(typeOf(it.type).n, (it.names || []).join('、'));
    var paras = it.text.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    return '<article class="th-read"><h1>' + esc(it.title || '未命名') + '</h1>' + metaRow(it) +
      (it.demo ? '<div class="th-demo">示範模式寫的範例。接上 AI 之後按「重新生成」，就會照你們的聊天重寫。</div>' : '') +
      '<div class="th-paper">' + paras.map(function (s) { return s === '＊＊＊' ? '<hr>' : '<p' + (/^[「『（]/.test(s) ? ' class="dl"' : '') + '>' + esc(s) + '</p>'; }).join('') + '</div>' +
      (it.old ? '<button type="button" class="th-ghost th-undo" data-t="undo">' + svg('M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11') + '換回上一版</button>' : '') + '</article>';
  }
  function actBar() {
    return '<div class="th-acts">' +
      '<button type="button" class="th-act" data-t="more">' + svg('M4 20l4.2-1 10.3-10.3a2 2 0 0 0-3-3L5.2 16 4 20zM13.8 6.8l3 3') + '續寫</button>' +
      '<button type="button" class="th-act" data-t="regen">' + svg('M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4') + '重新生成</button>' +
      '<button type="button" class="th-act" data-t="copy">' + svg('M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4') + '複製全文</button>' +
      '<button type="button" class="th-act" data-t="share">' + svg('M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V20h14v-7.5') + '分享圖片</button>' +
      '<button type="button" class="th-act danger" data-t="del">' + svg('M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13') + '刪除</button></div>';
  }

  // ---------- 抽屜 ----------
  function sheet(html, onClick) {
    sheetWrap.innerHTML = '<div class="th-scrim" data-s="x"></div><div class="th-sheet" role="dialog" aria-modal="true"><div class="th-grab"></div>' + html + '</div>';
    sheetWrap.hidden = false;
    sheetWrap.onclick = function (e) { var b = e.target.closest('[data-s]'); if (!b) return; var a = b.getAttribute('data-s'); if (a === 'x') { closeSheet(); return; } onClick(a, b); };
    var f = sheetWrap.querySelector('button.th-btn, textarea'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeSheet() { sheetWrap.innerHTML = ''; sheetWrap.hidden = true; sheetWrap.onclick = null; }

  // ---------- 動作 ----------
  var busy = false;
  function setBusy(on, title, sub) {
    busy = on; busyEl.hidden = !on;
    if (on) { document.getElementById('thbusyt').textContent = title || '正在寫…'; document.getElementById('thbusyp').textContent = sub || '長一點的番外要等一兩分鐘，請先不要離開這一頁。'; }
  }
  function errMsg(e) {
    var m = e && e.message ? String(e.message) : '';
    if (m === 'offline') return '請從餘溫主畫面打開小劇場';
    return m ? '沒寫成功：' + m.slice(0, 80) : '沒寫成功，請再試一次';
  }
  function paramsFromForm() {
    var f = S.f, cast = f.sel.map(charOf).filter(Boolean);
    var pov = f.type === 'pov' ? ((charOf(f.pov) && f.sel.indexOf(f.pov) >= 0 ? charOf(f.pov) : cast[0]) || {}).name : '';
    var dr = f.dream && f.dreamOn && f.sel.indexOf(f.dream.cid) >= 0 ? { id: f.dream.id, name: String(f.dream.name || '').slice(0, 24), desc: String(f.dream.desc || '').slice(0, 300), me: String(f.dream.me || '').slice(0, 60), ta: String(f.dream.ta || '').slice(0, 80), text: String(f.dream.text || '').slice(-9000), woke: String(f.dream.woke || '').slice(0, 400) } : null;
    return { cids: cast.map(function (c) { return c.id; }), names: cast.map(function (c) { return c.name; }), type: f.type, fest: f.type === 'festival' ? f.fest : '', custom: f.type === 'custom' ? f.custom.trim() : '', pov: pov || '', len: f.len, chat: f.chat, mem: f.mem, n: f.n, idea: f.idea.trim(), dream: dr };
  }
  function write() {
    if (busy) return;
    var p = paramsFromForm();
    if (!p.cids.length) { toast('先選一位角色'); return; }
    if (p.type === 'custom' && !p.custom) { toast('寫一下自訂的題目'); var ci = document.getElementById('thcustom'); if (ci) ci.focus(); return; }
    if (!p.chat && !p.mem && !p.idea && !p.dream && p.type !== 'prequel') { toast('選一種素材，或寫一句點子'); return; }
    setBusy(true, aiFor(p.cids).mode === 'demo' ? '準備範例…' : '正在寫「' + typeOf(p.type).n + '」…');
    compose(p).then(function (r) {
      var now = Date.now(), it = Object.assign({ id: 'th_' + now.toString(36) + Math.random().toString(36).slice(2, 6), at: now, upd: now }, p, { title: r.title || typeOf(p.type).n + '・' + p.names.join('、'), text: r.text, level: r.level, demo: !!r.demo, ai: aiFor(p.cids).mode });
      S.items.unshift(it); save();
      S.cur = it.id; S.back = ['new']; S.view = 'read'; render(true); view.scrollTop = 0;
      toast(r.cut ? '寫到字數上限停了，可以按「續寫」接下去' : r.demo ? '示範模式：這是內建的範例' : '寫好了，已經存進「我的作品」', 3200);
    }, function (e) { toast(errMsg(e), 4200); }).then(function () { setBusy(false); });
  }
  // 打開抽屜之前先問到這篇用哪個模型（價格照那個顯示）；每位角色只問一次，問不到就照預設的 AI
  function unasked(cids) { var cid = soloOf(cids); return !!cid && !S.route[cid] && !S.asked[cid] && needRoute(charOf(cid)); }
  function regen() {
    var it = itemOf(S.cur); if (!it || busy) return;
    if (unasked(it.cids)) { loadRoute(soloOf(it.cids)).then(regen); return; }
    var l = lenOf(it.len);
    sheet('<h2>重新生成這一篇？</h2><p>用同樣的角色、素材和類型再寫一次（素材會重新讀最新的聊天）。舊的這一版會先留著，可以換回來。</p>' + costBox(l, '', it.cids) +
      '<button type="button" class="th-btn" data-s="ok">重新生成' + (aiFor(it.cids).mode === 'official' && price(l) ? '<small>（約 ' + num(price(l).rc) + ' 虹幣）</small>' : '') + '</button><button type="button" class="th-ghost" data-s="x">取消</button>', function (a) {
      if (a !== 'ok') return;
      closeSheet(); setBusy(true, '重新寫一次…');
      compose(it).then(function (r) {
        it.old = { title: it.title, text: it.text };
        it.title = r.title || it.title; it.text = r.text; it.level = r.level; it.demo = !!r.demo; it.ai = aiFor(it.cids).mode; it.upd = Date.now();
        save(); render(true); view.scrollTop = 0;
        toast(r.cut ? '寫到字數上限停了，可以按「續寫」接下去' : '重新寫好了；不喜歡可以換回上一版', 3200);
      }, function (e) { toast(errMsg(e), 4200); }).then(function () { setBusy(false); });
    });
  }
  function more() {
    var it = itemOf(S.cur); if (!it || busy) return;
    if (unasked(it.cids)) { loadRoute(soloOf(it.cids)).then(more); return; }
    var lid = 'short';
    function body() {
      return '<h2>續寫</h2><p>接在最後面往下寫。想看什麼可以先說（選填）。</p><textarea class="th-ta" id="thhint" maxlength="300" placeholder="例如「隔天早上 TA 先醒來」"></textarea>' +
        '<div class="th-row"><span>寫多長</span><div class="th-chips">' + LENS.map(function (l) { return '<button type="button" class="th-chip" data-s="len" data-id="' + l.id + '" aria-pressed="' + (lid === l.id) + '">' + l.n + '・約 ' + num(l.words) + ' 字</button>'; }).join('') + '</div></div>' +
        costBox(lenOf(lid), '', it.cids) + '<button type="button" class="th-btn" data-s="ok">接著寫' + (aiFor(it.cids).mode === 'official' && price(lenOf(lid)) ? '<small>（約 ' + num(price(lenOf(lid)).rc) + ' 虹幣）</small>' : '') + '</button><button type="button" class="th-ghost" data-s="x">取消</button>';
    }
    var onClick = function (a, b) {
      if (a === 'len') { var hint = (document.getElementById('thhint') || {}).value || ''; lid = b.getAttribute('data-id'); sheet(body(), onClick); var ta = document.getElementById('thhint'); if (ta) ta.value = hint; return; }
      if (a !== 'ok') return;
      var hv = String((document.getElementById('thhint') || {}).value || '').trim();
      closeSheet(); setBusy(true, '接著寫…');
      extend(it, hv, lid).then(function (r) {
        if (!r.text) throw new Error('模型沒有寫出東西');
        it.old = { title: it.title, text: it.text };
        it.text = it.text.replace(/\s+$/, '') + '\n\n＊＊＊\n\n' + r.text; it.upd = Date.now(); it.parts = (it.parts || 1) + 1;
        save(); render(false);
        setTimeout(function () { view.scrollTop = view.scrollHeight; }, 30);
        toast(r.cut ? '寫到字數上限停了，可以再續寫' : '接好了', 2600);
      }, function (e) { toast(errMsg(e), 4200); }).then(function () { setBusy(false); });
    };
    sheet(body(), onClick);
  }
  function undo() {
    var it = itemOf(S.cur); if (!it || !it.old) return;
    var cur = { title: it.title, text: it.text };
    it.title = it.old.title; it.text = it.old.text; it.old = cur; it.upd = Date.now();
    save(); render(false); toast('換回上一版了（再按一次可以換回來）');
  }
  function fullText(it) { return (it.title ? it.title + '\n\n' : '') + it.text + '\n\n——餘溫・小劇場（' + (it.names || []).join('、') + '）'; }
  function copy() {
    var it = itemOf(S.cur); if (!it) return;
    var t = fullText(it);
    var fb = function () {
      try { var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
    };
    var done = function (ok) { toast(ok ? '全文已複製（' + num(words(it.text)) + ' 字）' : '這台裝置不讓複製，可以長按文字自己選取'); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(function () { done(true); }, function () { done(fb()); }); return; } } catch (e) { /* 改用舊方法 */ }
    done(fb());
  }
  function del() {
    var it = itemOf(S.cur); if (!it) return;
    sheet('<h2>刪除「' + esc(it.title || '未命名') + '」？</h2><p>只會刪掉這台裝置上的這一篇，刪了就找不回來。</p><button type="button" class="th-btn" data-s="ok" style="background:var(--bad);color:#fff">刪除</button><button type="button" class="th-ghost" data-s="x">取消</button>', function (a) {
      if (a !== 'ok') return;
      S.items = S.items.filter(function (x) { return x.id !== it.id; }); save(); closeSheet();
      S.cur = null; S.back = []; S.view = 'list'; render(true); toast('刪掉了');
    });
  }

  // ---------- 分享圖片（1080 寬的長卡片：標題、角色、開頭一段） ----------
  function wrap(ctx, text, maxW) {
    var out = [], line = '';
    // 標點（，。」…）不放在行首：超出一點點也留在上一行
    Array.from(String(text)).forEach(function (ch) { if (ch === '\n') { out.push(line); line = ''; return; } var t = line + ch; if (ctx.measureText(t).width > maxW && line && !/[，。、！？：；」』）》…—,.!?]/.test(ch)) { out.push(line); line = ch; } else line = t; });
    if (line) out.push(line); return out;
  }
  function card(it) {
    var c = document.createElement('canvas'), Wd = 1080, x = c.getContext('2d'), SERIF = '"Noto Serif TC", "Songti TC", "Source Han Serif TC", serif', SANS = '"PingFang TC", "Noto Sans TC", sans-serif';
    x.font = '400 38px ' + SERIF;
    var paras = it.text.split(/\n+/).map(function (s) { return s.trim(); }).filter(function (s) { return s && s !== '＊＊＊'; }), lines = [], MAXL = 18;
    for (var i = 0; i < paras.length && lines.length < MAXL; i++) { var w = wrap(x, '　　' + paras[i], 860); lines = lines.concat(w); lines.push(''); }
    var more = lines.length > MAXL || paras.length > 0 && lines.join('').length < it.text.length * 0.9;
    lines = lines.slice(0, MAXL); while (lines.length && !lines[lines.length - 1]) lines.pop();
    if (more && lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/.{0,2}$/, '……');
    x.font = '600 60px ' + SERIF;
    var tl = wrap(x, it.title || '未命名', 880).slice(0, 2);
    var H = 300 + tl.length * 80 + 60 + lines.length * 66 + 260;
    c.width = Wd; c.height = Math.max(1350, H);
    var g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#F7F2EA'); g.addColorStop(1, '#EDE4D6');
    x.fillStyle = g; x.fillRect(0, 0, Wd, c.height);
    var rg = x.createRadialGradient(900, 80, 10, 900, 80, 520); rg.addColorStop(0, 'rgba(196,160,214,.32)'); rg.addColorStop(1, 'rgba(196,160,214,0)');
    x.fillStyle = rg; x.fillRect(0, 0, Wd, 700);
    x.strokeStyle = 'rgba(120,96,80,.25)'; x.lineWidth = 2; x.strokeRect(48, 48, Wd - 96, c.height - 96);
    x.fillStyle = '#8C6A9E'; x.font = '500 26px ' + SANS; x.textAlign = 'left';
    x.fillText('餘溫・小劇場　' + typeOf(it.type).n, 110, 170);
    x.fillStyle = '#2E2925'; x.font = '600 60px ' + SERIF;
    var y = 260; tl.forEach(function (l) { x.fillText(l, 110, y); y += 80; });
    x.fillStyle = '#7A6E64'; x.font = '400 28px ' + SANS; x.fillText((it.names || []).join('、') + '　·　' + num(words(it.text)) + ' 字', 110, y); y += 40;
    x.strokeStyle = 'rgba(140,106,158,.45)'; x.beginPath(); x.moveTo(110, y); x.lineTo(250, y); x.stroke(); y += 76;
    x.fillStyle = '#3A332D'; x.font = '400 38px ' + SERIF;
    lines.forEach(function (l) { if (l) x.fillText(l, 110, y); y += l ? 66 : 30; });
    x.fillStyle = '#9A8E82'; x.font = '400 24px ' + SANS; x.textAlign = 'center';
    x.fillText(more ? '— 全文在餘溫 App 的小劇場 —' : '— 完 —', Wd / 2, c.height - 110);
    return c;
  }
  function share() {
    var it = itemOf(S.cur); if (!it) return;
    var c;
    try { c = card(it); } catch (e) { toast('圖片沒有做成功，先幫你複製文字'); copy(); return; }
    c.toBlob(function (b) {
      if (!b) { toast('圖片沒有做成功，先幫你複製文字'); copy(); return; }
      var name = '小劇場-' + (it.title || '番外').replace(/[\\/:*?"<>|\s]+/g, '') + '.png';
      var file = null; try { file = new File([b], name, { type: 'image/png' }); } catch (e) { file = null; }
      var dl = function () {
        var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
        toast('分享圖已下載（' + c.width + '×' + c.height + '）');
      };
      try {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: it.title || '小劇場' }).then(function () { toast('分享出去了'); }, function (e) { if (!(e && e.name === 'AbortError')) dl(); }); return; }
      } catch (e) { /* 改用下載 */ }
      dl();
    }, 'image/png');
  }

  // ---------- 事件 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-t]'); if (!b || !root.contains(b) || b.closest('#thsheet')) return;
    var a = b.getAttribute('data-t'), f = S.f;
    if (busy && a !== 'back') return;
    if (a === 'back') { if (busy) { toast('還在寫，寫好會自動打開'); return; } back(); }
    else if (a === 'stage') W.go('Stage.html', b);
    else if (a === 'side') { if (S.view === 'list') go('new'); else go('list'); }
    else if (a === 'new') go('new');
    else if (a === 'all') { S.showAll = true; render(); }
    else if (a === 'pick') {
      var id = b.getAttribute('data-id'), i = f.sel.indexOf(id);
      if (i >= 0) f.sel.splice(i, 1); else if (f.sel.length >= MAXCAST) { toast('一篇最多 ' + MAXCAST + ' 位角色'); return; } else f.sel.push(id);
      if (f.sel.indexOf(f.pov) < 0) f.pov = '';
      render(); prep(f.sel).then(function () { if (S.view === 'new') render(); });
    }
    else if (a === 'src') { var k = b.getAttribute('data-k'); f[k] = !f[k]; render(); }
    else if (a === 'n') { f.n = +b.getAttribute('data-n'); render(); }
    else if (a === 'type') { f.type = b.getAttribute('data-id'); render(); }
    else if (a === 'pov') { f.pov = b.getAttribute('data-id'); render(); }
    else if (a === 'len') { f.len = b.getAttribute('data-id'); render(); }
    else if (a === 'ai') W.go('AI.html');
    else if (a === 'dream') { try { if (f.sel[0]) sessionStorage.setItem('warmth.dream.char', f.sel[0]); } catch (er) { /* 略過 */ } W.go('Dream.html'); }
    else if (a === 'write') write();
    else if (a === 'open') { S.cur = b.getAttribute('data-id'); go('read'); }
    else if (a === 'regen') regen();
    else if (a === 'more') more();
    else if (a === 'copy') copy();
    else if (a === 'share') share();
    else if (a === 'del') del();
    else if (a === 'undo') undo();
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'thidea') S.f.idea = t.value;
    else if (t.id === 'thcustom') S.f.custom = t.value;
  });
  root.addEventListener('change', function (e) { if (e.target.id === 'thfest') S.f.fest = e.target.value; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheetWrap.firstChild) closeSheet(); });
  // 外殼按返回：先收抽屜、再退回上一個畫面
  try { if (W.host) W.handleBack = (function (orig) { return function () { if (sheetWrap.firstChild) { closeSheet(); return true; } if (busy) return true; if (S.back.length) { back(); return true; } return orig ? orig() : false; }; })(W.handleBack); } catch (e) { /* 略過 */ }

  // ---------- 開始 ----------
  function pending() {
    var id = '';
    try { id = sessionStorage.getItem('warmth.theater.char') || ''; sessionStorage.removeItem('warmth.theater.char'); } catch (e) { id = ''; }
    if (!id) { var m = /(?:^#|&)c=([^&]+)/.exec(location.hash || ''); if (m) id = decodeURIComponent(m[1]); }
    return id;
  }
  function useChar(id) {
    if (!id || !charOf(id)) return false;
    S.f.sel = [id]; S.f.pov = ''; S.back = []; S.view = 'new'; S.cur = null;
    prep(S.f.sel).then(function () { if (S.view === 'new') render(); });
    return true;
  }
  // 夢境的「轉成番外」：帶那場夢的世界和對話過來，預設用它當素材、題目寫成夢境番外
  function takeDream() {
    var o = null;
    try { o = JSON.parse(sessionStorage.getItem('warmth.theater.dream') || 'null'); sessionStorage.removeItem('warmth.theater.dream'); } catch (e) { o = null; }
    return o && o.cid && o.text && Date.now() - (o.t || 0) < 600000 ? o : null;
  }
  function useDream(o) {
    if (!o || !useChar(o.cid)) return false;
    var f = S.f;
    f.dream = o; f.dreamOn = true; f.chat = false; f.mem = false; f.type = 'custom'; f.custom = ('夢境番外：' + (o.name || '平行世界')).slice(0, 120);
    return true;
  }
  var ready = false, want0 = pending(), dream0 = takeDream();   // 先把資料卡帶來的角色讀起來（下面的 wos:shown 可能比資料先到）
  load();
  view.innerHTML = '<div class="th-empty"><i class="th-spin" aria-hidden="true"></i></div>';
  Promise.all([loadChars(), loadAI()]).then(function () {
    if (!useDream(dream0 || takeDream()) && !useChar(want0 || pending())) S.view = S.items.length ? 'list' : 'new';
    ready = true;
    render(true);
  });
  // 回到這一頁（外殼會留著開過的畫面）：AI 設定、角色、18+ 開關可能在別處改過，重新讀；
  // 又從資料卡按「寫一篇番外」過來的話，換成那位角色
  document.addEventListener('wos:shown', function () {
    if (busy || !ready) return;
    var id = pending(), dr = takeDream();
    S.gate = {}; S.gateUser = null;
    Promise.all([loadChars(), loadAI()]).then(function () {
      if (busy) return;
      if ((dr && useDream(dr)) || (id && useChar(id))) { closeSheet(); render(true); return; }
      S.f.sel = S.f.sel.filter(function (x) { return !!charOf(x); });
      if (S.f.sel.length) prep(S.f.sel).then(function () { if (S.view === 'new') render(); });
      if (!sheetWrap.firstChild) render();
    });
  });
})();
