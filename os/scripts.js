/* 劇本庫 SCRIPT HALL（os/Scripts.html）：大家寫的 AI 互動劇本，上傳、審核、一起玩
 *
 * 分頁：精選（官方範例，script-card.js 的 SAMPLES）／社群（審核通過的玩家劇本，script-lib.js）／我的（繼續玩、我寫的劇本、我的上傳）
 * 寫劇本：自動存成這台裝置的草稿（localStorage「warmth.scripts.mine.v1」）；可以試玩、匯出成 .json、上傳送審。
 * 上傳：分級與文字檢查（WarmthScript.rate／check）→ 署名、創作說明、二創 → 三項聲明 → 送審（WarmthScriptLib.submit）。
 * 付費的官方劇本（SAMPLES 帶 sku＋price，例如 C008 白兔遊樂園 ¥28）：詳情頁免費看；開始玩之前看有沒有買（跟語伴學院一樣：
 *   商城留在這台裝置的擁有清單 warmth.store.owned，登入後再問一次訂單 YWOfficial.orders）；沒買就帶去錢包的商城（Store.html#item=sku）。
 *   Scripts.html#open=<範例 id> 直接打開那本的詳情頁（商城的商品頁用）。
 *   帶 pack: true 的（C008）：幕後設定、說書規則、開場、結局條件不在公開的 JS 裡，開始玩之前用 YWOfficial.content(sku) 跟後端下載
 *   （後端查過真的買了才給；loadPack），存在這台裝置的「warmth.scripts.pack.<sku>」。沒登入、沒網路時用這台裝置存過的；後端說沒買就刪掉。
 * 遊玩：AI 當說書人（POST /api/ai/design，使用者自己的 AI 設定：餘溫官方或自己接的模型），每回合回傳劇情＋<<STATE {…}>>（狀態變化、建議行動、結局）。
 *   進度、三格存檔、解鎖的結局存在這台裝置（「warmth.scripts.play.v1」），不會上傳。
 *   戀愛向、成人向的劇本要在 App 裡確認滿 18 才能玩（GET /api/theater/gate：adult 而且沒開未成年模式）；社群列表裡的成人向劇本也只顯示給確認滿 18 的人。
 *   成人向（card.adult）：說書人可以寫成年角色之間雙方自願的露骨親密場景。任何劇本都不寫未成年人的戀愛或性內容，也不寫強迫、下藥這類非自願的情慾情境（作者的規則改不了）。
 */
(function () {
  'use strict';
  var W = window.WOS, K = window.WarmthScript, LIB = window.WarmthScriptLib;
  var root = document.getElementById('scroot'), view = document.getElementById('scview'), play = document.getElementById('scplay');
  var sheetWrap = document.getElementById('scsheet'), toastEl = document.getElementById('sctoast');
  if (!root || !K) return;
  var LIVE = !!(W && W.live);
  var MINE = 'warmth.scripts.mine.v1', PLAY = 'warmth.scripts.play.v1';
  var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

  // ---------- 小工具 ----------
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function len(s) { return Array.from(String(s || '')).length; }
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2800); }
  function lsJson(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function api(p, o) { return LIVE && W.api ? W.api(p, o) : Promise.reject(new Error('要在 WARMTH OS 裡打開劇本庫')); }
  function fmt(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function genre(id) { return K.GENRES.filter(function (g) { return g[0] === id; })[0] || K.GENRES[0]; }
  var IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>', heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/>', stat: '<path d="M5 19V11M10 19V5M15 19v-8M20 19v-4"/>', send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>', up: '<path d="M12 19V6M6 11l6-6 6 6M5 20h14"/>', trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>', img: '<path d="M4 5h16v14H4zM8.5 10a1.5 1.5 0 1 0 0-.01M20 16l-5-5-8 8"/>',
    dl: '<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>', redo: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/>'
  };
  function ic(k) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; }

  // ---------- 本機資料 ----------
  function mine() { var l = lsJson(MINE, []); return Array.isArray(l) ? l.filter(function (x) { return x && x.id && x.card; }) : []; }
  function saveMine(l) { if (!lsSet(MINE, l.slice(0, 60))) toast('這台裝置的空間不夠，草稿存不下（封面圖可以換小一點）'); }
  function plays() { var o = lsJson(PLAY, {}); return o && typeof o === 'object' ? o : {}; }
  function savePlays(o) {
    if (lsSet(PLAY, o)) return true;
    // 存不下：最久沒玩的先丟掉紀錄（只留結局）
    var ks = Object.keys(o).sort(function (a, b) { return (o[a].at || 0) - (o[b].at || 0); });
    for (var i = 0; i < ks.length - 1; i++) { o[ks[i]] = { title: o[ks[i]].title, ends: o[ks[i]].ends || [], at: o[ks[i]].at }; if (lsSet(PLAY, o)) return true; }
    return false;
  }

  // ---------- 付費劇本：有沒有買 ----------
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var OWNED = {};
  function ownedCache() {
    var m = {};
    [lsJson('warmth.store.owned', {}), lsJson('warmth.owned', [])].forEach(function (x) {
      if (Array.isArray(x)) x.forEach(function (k) { m[k] = 1; }); else if (x && typeof x === 'object') Object.keys(x).forEach(function (k) { if (x[k]) m[k] = 1; });
    });
    Object.keys(OWNED).forEach(function (k) { m[k] = 1; });
    return m;
  }
  function paid(src) { return !!(src && src.kind === 'o' && src.sku); }
  function owns(src) { return !paid(src) || !!ownedCache()[src.sku]; }
  // 登入了就問一次後端的訂單（買完回來不用重新整理）；問不到就照這台裝置記得的
  function refreshOwned() {
    var O = null; try { O = TOP.YWOfficial || null; } catch (e) { O = null; }
    if (!O || !O.signedIn || !O.orders) return Promise.resolve(false);
    return O.orders().then(function (r) {
      var ch = false; (r && r.items || []).forEach(function (x) { if (x && x.sku && !OWNED[x.sku]) { OWNED[x.sku] = 1; ch = true; } });
      return ch;
    }, function (e) { console.warn('[劇本庫] 查不到已購買的劇本，先照這台裝置的紀錄', e && e.message); return false; });
  }
  // 付費劇本的內容（幕後設定、說書規則、開場、結局條件）放在後端，買了才下載（公開網站只放詳情頁看得到的部分；審計 H3）。
  // 下載到的存在這台裝置（warmth.scripts.pack.<sku>），沒網路時照樣能玩；後端說沒買（403）就刪掉。
  var PACK_LS = 'warmth.scripts.pack.', PACKS = {};
  function applyPack(src, pack) {
    var c = src.card, n = K.norm(Object.assign({}, c, { rules: pack.rules, opening: pack.opening, first: pack.first, endings: Array.isArray(pack.endings) && pack.endings.length ? pack.endings : c.endings }));
    c.rules = n.rules; c.opening = n.opening; c.first = n.first; c.endings = n.endings;
    src.secret = typeof pack.secret === 'string' ? pack.secret : '';
    PACKS[src.sku] = pack;
  }
  function loadPack(src) {
    if (!paid(src) || !src.pack) return Promise.resolve();
    if (PACKS[src.sku]) { applyPack(src, PACKS[src.sku]); return Promise.resolve(); }
    var O = null; try { O = TOP.YWOfficial || null; } catch (e) { O = null; }
    var cached = lsJson(PACK_LS + src.sku, null);
    function fromCache(err) { if (cached && cached.pack && typeof cached.pack === 'object') { applyPack(src, cached.pack); return; } throw err; }
    if (!O || !O.signedIn || !O.content) return Promise.resolve().then(function () { fromCache(new Error('要先登入餘溫帳號，才能下載付費劇本的內容（設定 → 帳號與身分）')); });
    return O.content(src.sku).then(function (r) {
      if (!r || !r.pack || typeof r.pack !== 'object') throw new Error('劇本內容是空的');
      try { localStorage.setItem(PACK_LS + src.sku, JSON.stringify({ v: r.version || 1, at: Date.now(), pack: r.pack })); } catch (e) { console.warn('[劇本庫] 劇本內容沒存到這台裝置（空間不夠？）', e && e.message); }
      applyPack(src, r.pack);
    }, function (e) {
      if (e && e.status === 403) { try { localStorage.removeItem(PACK_LS + src.sku); } catch (x) { /* 略過 */ } delete OWNED[src.sku]; throw Object.assign(new Error((e && e.message) || '還沒買這本劇本'), { notOwned: true }); }
      console.warn('[劇本庫] 下載付費劇本的內容失敗', e && e.status, e && e.message);
      fromCache(e);
    });
  }
  function coinsOf(cny) { return (Number(cny) * 500).toLocaleString('en-US'); }
  function buySheet(src, why) {
    var c = src.card;
    sheet('<div class="sc-form"><h3 class="sc-ft">' + esc((src.code ? src.code + '｜' : '') + c.title) + '</h3><p class="sc-note">' + esc(why) + '</p>' +
      '<p class="sc-buy"><b>¥' + src.price + '</b><span>' + coinsOf(src.price) + ' 虹幣 · 永久解鎖</span></p>' +
      '<p class="sc-note">在錢包的商城購買（可以用虹幣或付款）。買了之後每回合一樣用你的 AI 額度，跟聊天一樣算。</p></div>',
      '<div class="sc-foot"><button class="sc-btn" data-a="close">再看看</button><button class="sc-btn pri" data-a="buy" data-k="' + esc(src.key) + '">去商城購買</button></div>', '購買劇本');
  }

  // ---------- 狀態 ----------
  var S = { tab: 'pick', q: '', genre: '', sort: 'new', com: { items: [], code: '', msg: '', more: false, loading: false, off: 0 }, liked: {}, up: null, upErr: '', edit: null };
  var hashTab = /^#(community|mine|new)/.exec(location.hash || '');
  if (hashTab) S.tab = hashTab[1] === 'community' ? 'com' : 'mine';

  // ---------- 卡片 ----------
  function cardHtml(src) {
    var c = src.card, cv = K.cover(c), g = genre(c.genre);
    return '<button type="button" class="sc-card" data-a="open" data-k="' + esc(src.key) + '">' +
      '<span class="cv" style="background:' + cv.bg + '">' + (cv.glyph ? '<i aria-hidden="true">' + esc(cv.glyph) + '</i>' : '') + '<em>' + esc(g[1]) + (c.adult ? ' · 18+' : c.romance ? ' · 戀愛向' : '') + '</em></span>' +
      '<span class="tx"><b>' + esc(c.title || '未命名的劇本') + '</b><small>' + esc(c.tagline || c.intro.slice(0, 40)) + '</small>' +
      '<span class="mt">' + (src.code ? esc(src.code) + ' · ' : '') + esc(src.author || '') + (src.plays ? ' · ' + src.plays + ' 人玩過' : '') + (src.likes ? ' · ♡ ' + src.likes : '') +
      (paid(src) ? (owns(src) ? '<em class="sc-own">已解鎖</em>' : '<em class="sc-price">¥' + src.price + '</em>') : '') + '</span></span></button>';
  }
  var SRC = {};   // key → { key, kind, id, card, author, plays, likes, row }
  function srcSample(s) { var k = 'o:' + s.id; return (SRC[k] = { key: k, kind: 'o', id: s.id, card: s.card, author: s.author, code: s.code || '', sku: s.sku || '', price: s.price || 0, secret: s.secret || '', pack: !!s.pack }); }
  function sampleById(id) { return K.SAMPLES.filter(function (x) { return x.id === id; })[0] || null; }
  function srcRow(r) {
    var k = 'c:' + r.id, card = K.norm(Object.assign({}, r.card || {}, { cover: r.cover || '', title: r.title, tagline: r.tagline, intro: r.intro, genre: r.genre, tags: r.tags, romance: r.romance, adult: !!((r.card && r.card.adult) || (r.rating && r.rating.adult)) }));
    return (SRC[k] = { key: k, kind: 'c', id: r.id, card: card, author: r.author_name || '匿名', plays: r.plays || 0, likes: r.likes || 0, row: r, full: !!r.card });
  }
  function srcMine(m) { var k = 'm:' + m.id; return (SRC[k] = { key: k, kind: 'm', id: m.id, card: K.norm(m.card), author: '我寫的', mine: m }); }

  // ---------- 首頁 ----------
  function render() {
    var h = '<header class="sc-top"><button class="sc-ic" data-a="back" aria-label="返回">' + ic('back') + '</button>' +
      '<div class="t"><small>SCRIPT HALL</small><b>劇本庫</b></div><button class="sc-ic" data-a="new" aria-label="寫一個劇本">' + ic('plus') + '</button></header>' +
      '<section class="sc-hero"><h1>你決定<br>故事往哪裡走。</h1><p>AI 當說書人，照劇本裡的世界、角色和規則陪你玩。每一本都可以自由輸入行動，也可以寫好自己的劇本上傳給大家。</p></section>' +
      '<nav class="sc-tabs" role="tablist">' + [['pick', '精選'], ['com', '社群'], ['mine', '我的']].map(function (t) { return '<button role="tab" data-a="tab" data-v="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>';
    if (S.tab === 'pick') h += pickHtml();
    else if (S.tab === 'com') h += comHtml();
    else h += mineHtml();
    view.innerHTML = h;
  }
  function pickHtml() {
    return '<p class="sc-note">官方寫的劇本，全年齡。標價的大型劇本要在錢包的商城買斷（永久解鎖），其他隨時可以玩。看看劇本怎麼寫，再寫一本自己的。</p><div class="sc-list">' + K.SAMPLES.map(function (s) { return cardHtml(srcSample(s)); }).join('') + '</div>' +
      '<button type="button" class="sc-cta" data-a="new">' + ic('edit') + '寫一個劇本</button>';
  }
  function comHtml() {
    var C = S.com, h = '<label class="sc-search">' + ic('search') + '<input id="scq" type="search" placeholder="搜尋劇本、作者" value="' + esc(S.q) + '" enterkeyhint="search" autocomplete="off"></label>' +
      '<div class="sc-chips" role="group" aria-label="類型"><button data-a="genre" data-v="" aria-pressed="' + (!S.genre) + '">全部</button>' + K.GENRES.map(function (g) { return '<button data-a="genre" data-v="' + g[0] + '" aria-pressed="' + (S.genre === g[0]) + '">' + g[1] + '</button>'; }).join('') + '</div>' +
      '<div class="sc-sort" role="group" aria-label="排序">' + [['new', '最新'], ['plays', '最多人玩'], ['likes', '最多喜歡']].map(function (s) { return '<button data-a="sort" data-v="' + s[0] + '" aria-pressed="' + (S.sort === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div>';
    if (C.loading && !C.items.length) return h + '<p class="sc-empty">讀取中…</p>';
    if (C.code && C.code !== 'ready') {
      var why = C.code === 'not_ready' ? '社群劇本庫還沒開通：伺服器還沒建好新的資料表。精選和你自己寫的劇本照常可以玩。' : C.code === 'offline' ? (C.msg || '連不上社群劇本庫，等一下再試。') : (C.msg || '讀不到社群劇本');
      return h + '<div class="sc-empty"><p>' + esc(why) + '</p>' + (C.code === 'not_ready' ? '' : '<button class="sc-btn" data-a="retry">再試一次</button>') + '</div>';
    }
    if (!C.items.length) return h + '<div class="sc-empty"><p>' + (S.q || S.genre ? '找不到符合的劇本。' : '還沒有人上傳劇本。寫第一本吧！') + '</p><button class="sc-btn pri" data-a="new">寫一個劇本</button></div>';
    return h + '<div class="sc-list">' + C.items.map(function (r) { return cardHtml(srcRow(r)); }).join('') + '</div>' + (C.more ? '<button class="sc-btn wide" data-a="more"' + (C.loading ? ' disabled' : '') + '>' + (C.loading ? '讀取中…' : '再多看一些') + '</button>' : '') +
      '<button type="button" class="sc-cta" data-a="upload-pick">' + ic('up') + '上傳我的劇本</button>';
  }
  function mineHtml() {
    var P = plays(), go = Object.keys(P).filter(function (k) { return P[k] && P[k].auto && P[k].auto.log && P[k].auto.log.length; }).sort(function (a, b) { return (P[b].at || 0) - (P[a].at || 0); });
    var h = '<h2 class="sc-h">繼續玩</h2>';
    h += go.length ? '<div class="sc-rows">' + go.slice(0, 8).map(function (k) {
      var p = P[k], st = p.auto;
      return '<button class="sc-row" data-a="resume" data-k="' + esc(k) + '"><span class="dot" style="background:' + K.cover(p.card || {}).bg + '"></span><span class="tx"><b>' + esc(p.title || '劇本') + '</b><small>' + (st.ended ? '已到達結局「' + esc(st.ended) + '」' : '第 ' + (st.turn || 0) + ' 回合') + ' · ' + fmt(p.at || Date.now()) + '</small></span><span class="go">' + ic('play') + '</span></button>';
    }).join('') + '</div>' : '<p class="sc-note">還沒有玩到一半的劇本。</p>';
    var M = mine();
    h += '<h2 class="sc-h">我寫的劇本<button class="sc-link" data-a="import">匯入劇本檔</button></h2>';
    h += M.length ? '<div class="sc-rows">' + M.map(function (m) {
      var c = K.norm(m.card), up = m.up;
      var st = up ? ({ pending: '審核中', approved: '已上架', rejected: '未通過', hidden: '已下架' }[up.status] || '已上傳') + (up.dirty ? ' · 有改過還沒重新送審' : '') : '只在這台裝置';
      return '<div class="sc-row"><span class="dot" style="background:' + K.cover(c).bg + '"></span><span class="tx"><b>' + esc(c.title || '未命名的劇本') + '</b><small>' + esc(st) + ' · ' + fmt(m.at) + '</small></span>' +
        '<span class="acts"><button class="sc-mini" data-a="edit" data-id="' + esc(m.id) + '" aria-label="編輯">' + ic('edit') + '</button><button class="sc-mini" data-a="open" data-k="m:' + esc(m.id) + '" aria-label="試玩">' + ic('play') + '</button></span></div>';
    }).join('') + '</div>' : '<p class="sc-note">還沒有寫過劇本。</p>';
    h += '<button type="button" class="sc-cta" data-a="new">' + ic('edit') + '寫一個新劇本</button>';
    h += '<h2 class="sc-h">我的上傳</h2>';
    if (!LIB || !LIB.configured()) h += '<p class="sc-note">這個版本沒有連上餘溫雲端，上傳要連上雲端才能用。</p>';
    else if (S.upErr) h += '<p class="sc-note">' + esc(S.upErr) + '</p>';
    else if (!S.up) h += '<p class="sc-note">讀取中…</p>';
    else if (!S.up.length) h += '<p class="sc-note">還沒有上傳過。審核通過之後，大家就能在「社群」玩到你的劇本。</p>';
    else h += '<div class="sc-rows">' + S.up.map(function (r) {
      var s = { pending: ['審核中', ''], approved: ['已上架', 'ok'], rejected: ['未通過', 'no'], hidden: ['已下架', 'no'] }[r.status] || ['', ''];
      var priv = r.visibility === 'private';
      return '<div class="sc-row up"><span class="tx"><b>' + esc(r.title) + '</b><small><em class="st ' + s[1] + '">' + (priv ? '已收回' : s[0]) + '</em> · 第 ' + r.version + ' 版' + (r.status === 'approved' ? ' · ' + (r.plays || 0) + ' 人玩過 · ♡ ' + (r.likes || 0) : '') + '</small>' +
        (r.reject_reason && r.status !== 'approved' ? '<small class="why">' + esc(r.reject_reason) + '</small>' : '') + '</span>' +
        '<span class="acts"><button class="sc-mini txt" data-a="up-edit" data-id="' + esc(r.id) + '">編輯</button>' +
        '<button class="sc-mini txt" data-a="up-vis" data-id="' + esc(r.id) + '" data-v="' + (priv ? 'public' : 'private') + '">' + (priv ? '重新上架' : '收回') + '</button>' +
        '<button class="sc-mini" data-a="up-del" data-id="' + esc(r.id) + '" aria-label="刪除">' + ic('trash') + '</button></span></div>';
    }).join('') + '</div>';
    return h;
  }

  // ---------- 社群讀取 ----------
  var qT = 0;
  // 成人向的劇本只列給確認滿 18、沒開未成年模式的人（玩之前 gate() 會再確認一次）
  var ADULT = null;
  function adultOK() { if (!ADULT) ADULT = api('/api/theater/gate').then(function (g) { return !!(g && g.adult === true && !g.minor); }, function () { return false; }); return ADULT; }
  function loadCom(more) {
    if (!LIB) { S.com = { items: [], code: 'offline', msg: '劇本庫的資料層沒有載入', more: false, loading: false, off: 0 }; render(); return; }
    var C = S.com; C.loading = true; if (!more) { C.off = 0; } render();
    Promise.all([LIB.list({ q: S.q, genre: S.genre, sort: S.sort, offset: more ? C.off : 0, limit: 20 }), adultOK()]).then(function (x) {
      var r = x[0], raw = (r.items || []).length, items = x[1] ? r.items || [] : (r.items || []).filter(function (it) { return !(it.rating && it.rating.adult); });
      C.loading = false; C.code = r.code; C.msg = r.msg; C.more = r.more;
      C.items = more ? C.items.concat(items) : items; C.off = (more ? C.off : 0) + raw;
      if (S.tab === 'com') { var q = document.getElementById('scq'), had = q && document.activeElement === q, pos = q ? q.selectionStart : 0; render(); if (had) { q = document.getElementById('scq'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { /* 略過 */ } } }
    });
    LIB.liked().then(function (l) { S.liked = {}; l.forEach(function (id) { S.liked[id] = 1; }); });
  }
  function loadUp() {
    if (!LIB || !LIB.configured()) return;
    LIB.signedIn().then(function (ok) {
      if (!ok) { S.upErr = '登入餘溫帳號之後，才能上傳、看到你的上傳。'; if (S.tab === 'mine') render(); return; }
      LIB.mine().then(function (rows) { S.up = rows; S.upErr = ''; syncUp(rows); if (S.tab === 'mine') render(); }, function (e) { S.upErr = e.code === 'not_ready' ? '社群劇本庫還沒開通，暫時不能上傳。' : (e.message || '讀不到你的上傳'); if (S.tab === 'mine') render(); });
    });
  }
  // 把伺服器上的狀態記回草稿（「審核中」「未通過」）
  function syncUp(rows) {
    var M = mine(), ch = false;
    M.forEach(function (m) { if (!m.up) return; var r = rows.filter(function (x) { return x.id === m.up.id; })[0]; if (!r) { delete m.up; ch = true; return; } if (m.up.status !== r.status || m.up.reason !== r.reject_reason) { m.up.status = r.status; m.up.reason = r.reject_reason; ch = true; } });
    if (ch) saveMine(M);
  }

  // ---------- 劇本介紹 ----------
  var CUR = null;
  function openDetail(key) {
    var s = SRC[key]; if (!s) return;
    if (s.kind === 'c' && !s.full) {
      sheet('<p class="sc-empty">讀取中…</p>', '', '劇本');
      LIB.get(s.id).then(function (r) { if (!r) { closeSheet(); toast('這個劇本已經不在劇本庫了'); return; } srcRow(r); openDetail(key); }, function (e) { closeSheet(); toast(e.message || '讀不到這個劇本'); });
      return;
    }
    CUR = s;
    var c = s.card, cv = K.cover(c), g = genre(c.genre), P = plays()[key] || {}, ends = P.ends || [];
    var modes = ['高自由度'].concat(c.stats.length ? ['狀態欄玩法'] : [], c.endings.length ? ['多結局分支'] : []);
    var h = '<div class="sc-dcv" style="background:' + cv.bg + '">' + (cv.glyph ? '<i aria-hidden="true">' + esc(cv.glyph) + '</i>' : '') + '<button class="sc-ic x" data-a="close" aria-label="關閉">' + ic('close') + '</button></div>' +
      '<div class="sc-dhd"><small>' + esc(g[1]) + (c.adult ? ' · 成人向（18+）' : c.romance ? ' · 戀愛向（18+）' : '') + ' · ' + esc(s.author || '') + '</small><h2>' + esc(c.title) + '</h2>' + (c.tagline ? '<q>' + esc(c.tagline) + '</q>' : '') +
      '<div class="sc-pills">' + modes.map(function (m) { return '<span>' + m + '</span>'; }).join('') + c.tags.map(function (t) { return '<span class="t">#' + esc(t) + '</span>'; }).join('') + '</div>' +
      (s.kind === 'c' ? '<p class="sc-meta">' + (s.plays || 0) + ' 人玩過 · ♡ ' + (s.likes || 0) + (s.row && s.row.fan ? ' · 二創：' + esc(s.row.fan_note) : '') + '</p>' : '') + '</div>';
    if (paid(s)) h += blk(owns(s) ? '已解鎖' : '購買', owns(s) ? '<p>你已經擁有這本劇本，可以一直玩。每回合用你的 AI 額度。</p>' :
      '<p class="sc-buy"><b>¥' + s.price + '</b><span>' + coinsOf(s.price) + ' 虹幣 · 永久解鎖</span></p><p>簡介免費看；買了之後才能開始玩。每回合一樣用你的 AI 額度（跟聊天一樣算）。遊玩時間與數值門檻還沒經過大量試玩調整，之後會再平衡。</p>');
    h += blk('劇情簡介', '<p>' + esc(c.intro) + '</p>');
    if (c.world) h += blk('世界觀背景', '<p>' + esc(c.world) + '</p>');
    if (c.you) h += blk('你扮演', '<p>' + esc(c.you) + '</p>');
    if (c.cast.length) h += blk('登場角色', '<div class="sc-cast">' + c.cast.map(function (x) { return '<div><b>' + esc(x.name) + '</b><small>' + esc([x.role, x.age ? x.age + (/[歲岁]/.test(x.age) ? '' : ' 歲') : ''].filter(Boolean).join(' · ')) + '</small><p>' + esc(x.desc) + '</p></div>'; }).join('') + '</div>');
    if (c.stats.length) h += blk('狀態欄', '<div class="sc-stl">' + c.stats.map(function (x) { return '<div><b>' + esc(x.name) + '</b><small>' + esc(x.desc || '') + '</small><span>' + x.init + ' / ' + x.max + '</span></div>'; }).join('') + '</div>');
    if (c.endings.length) h += blk('結局 · 已解鎖 ' + c.endings.filter(function (e) { return ends.indexOf(e.name) >= 0; }).length + ' / ' + c.endings.length, '<div class="sc-ends">' + c.endings.map(function (e) { var on = ends.indexOf(e.name) >= 0; return '<span class="' + (on ? 'on' : '') + '">' + (on ? esc(e.name) : '？？？') + '</span>'; }).join('') + '</div>');
    if (c.tips.length) h += blk('遊玩建議', '<ul class="sc-tips">' + c.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>');
    if (s.row && s.row.creator_note) h += blk('作者想說', '<p>' + esc(s.row.creator_note) + '</p>');
    var has = P.auto && P.auto.log && P.auto.log.length && !P.auto.ended;
    var foot = '<div class="sc-foot">' +
      (s.kind === 'c' ? '<button class="sc-btn sq" data-a="like" aria-pressed="' + !!S.liked[s.id] + '" aria-label="喜歡">' + (S.liked[s.id] ? '♥' : '♡') + '</button><button class="sc-btn sq" data-a="report" aria-label="檢舉">' + ic('flag') + '</button>' : '') +
      (s.kind === 'm' ? '<button class="sc-btn" data-a="edit" data-id="' + esc(s.id) + '">編輯</button>' : '') +
      (paid(s) && !owns(s) ? '<button class="sc-btn pri" data-a="buy" data-k="' + esc(s.key) + '">購買 ¥' + s.price + '</button>' :
        has ? '<button class="sc-btn" data-a="restart">重新開始</button><button class="sc-btn pri" data-a="start">' + ic('play') + '繼續玩</button>' : '<button class="sc-btn pri" data-a="start">' + ic('play') + '開始遊玩</button>') + '</div>';
    sheet(h, foot, c.title);
    // 剛買完回來：問一次訂單，有變就重畫這一頁
    if (paid(s) && !owns(s)) refreshOwned().then(function (ch) { if (ch && CUR === s && !sheetWrap.hidden) openDetail(key); });
  }
  function blk(t, body) { return '<section class="sc-blk"><h3>' + esc(t) + '</h3>' + body + '</section>'; }
  function sheet(body, foot, label) {
    clearTimeout(closeT);
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="sc-dim" data-a="close"></div><div class="sc-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '"><div class="sc-sbody">' + body + '</div>' + (foot || '') + '</div>';
    var f = sheetWrap.querySelector('.sc-sheet button, .sc-sheet input'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  // 關閉有 260ms 動畫；動畫中又開新的面板（例如按開始後馬上跳出「購買」）要取消這次關閉，不然新面板會被一起收掉
  var closeT = 0;
  function closeSheet() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.add('out');
    clearTimeout(closeT);
    closeT = setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); }, REDUCE ? 10 : 260);
  }

  function likeCur(b) {
    var s = CUR; if (!s || s.kind !== 'c') return;
    var on = !S.liked[s.id];
    LIB.like(s.id, on).then(function (r) { if (on) S.liked[s.id] = 1; else delete S.liked[s.id]; s.likes = r && typeof r.likes === 'number' ? r.likes : s.likes; b.textContent = on ? '♥' : '♡'; b.setAttribute('aria-pressed', String(on)); toast(on ? '喜歡了「' + s.card.title + '」' : '取消喜歡'); }, function (e) { toast(e.message || '沒有成功'); });
  }
  function reportCur() {
    var s = CUR; if (!s || s.kind !== 'c') return;
    var h = '<div class="sc-form"><h3 class="sc-ft">檢舉「' + esc(s.card.title) + '」</h3><p class="sc-note">營運會看過再決定。3 位不同的玩家檢舉，劇本會先暫時下架等複查。</p>' +
      '<div class="sc-radio" role="radiogroup">' + K.REPORTS.map(function (r, i) { return '<label><input type="radio" name="rk" value="' + r[0] + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(r[1]) + '</span></label>'; }).join('') + '</div>' +
      '<label class="sc-fld"><span>補充說明<i>選填</i></span><textarea id="scrr" rows="3" maxlength="300" placeholder="哪一段有問題"></textarea></label></div>';
    sheet(h, '<div class="sc-foot"><button class="sc-btn" data-a="open" data-k="' + esc(s.key) + '">取消</button><button class="sc-btn pri" data-a="report-go">送出檢舉</button></div>', '檢舉');
  }
  function reportGo(b) {
    var s = CUR, k = sheetWrap.querySelector('input[name="rk"]:checked'), t = document.getElementById('scrr');
    b.disabled = true;
    LIB.report(s.id, k ? k.value : 'other', t ? t.value : '').then(function () { closeSheet(); toast('收到了，謝謝你。營運會盡快處理'); }, function (e) { b.disabled = false; toast(e.message || '沒有送出'); });
  }

  // ---------- 寫劇本 ----------
  var E = null, eT = 0;   // E：{ id, card, up }
  function newScript() { E = { id: 'loc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), card: K.blank(), at: Date.now() }; editView(); }
  function editMine(id) { var m = mine().filter(function (x) { return x.id === id; })[0]; if (!m) { toast('找不到這個草稿'); return; } E = { id: m.id, card: K.norm(m.card), up: m.up, at: m.at }; closeSheet(); editView(); }
  function persist() {
    if (!E) return;
    var M = mine(), i = -1; M.forEach(function (x, j) { if (x.id === E.id) i = j; });
    var rec = { id: E.id, card: E.card, at: Date.now(), up: E.up };
    if (rec.up && i >= 0 && JSON.stringify(M[i].card) !== JSON.stringify(E.card)) rec.up.dirty = true;
    if (i >= 0) M[i] = rec; else M.unshift(rec);
    saveMine(M);
    var st = document.getElementById('scsaved'); if (st) st.textContent = '已存成草稿 · ' + fmt(Date.now());
  }
  function fld(key, label, max, rows, ph, hint) {
    var v = E.card[key] || '';
    return '<label class="sc-fld"><span>' + esc(label) + '<i data-n="' + key + '">' + len(v) + ' / ' + max + '</i></span>' +
      (rows ? '<textarea data-f="' + key + '" rows="' + rows + '" maxlength="' + max + '" placeholder="' + esc(ph || '') + '">' + esc(v) + '</textarea>' : '<input data-f="' + key + '" maxlength="' + max + '" placeholder="' + esc(ph || '') + '" value="' + esc(v) + '" autocomplete="off">') +
      (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>';
  }
  function editView() {
    var c = E.card, L = K.LIMITS, cv = K.cover(c);
    var h = '<header class="sc-top"><button class="sc-ic" data-a="edit-back" aria-label="回劇本庫">' + ic('back') + '</button><div class="t"><small>WRITE A SCRIPT</small><b>寫劇本</b></div><button class="sc-ic" data-a="edit-more" aria-label="更多">' + ic('dl') + '</button></header>' +
      '<p class="sc-saved" id="scsaved" role="status">' + (E.up ? '已上傳過 · 改完要重新送審' : '寫的東西會自動存成草稿') + '</p><div class="sc-form ed">';
    h += '<section class="sc-sec"><h3>封面與類型</h3><div class="sc-cvbox" style="background:' + cv.bg + '">' + (cv.glyph ? '<i aria-hidden="true">' + esc(cv.glyph) + '</i>' : '') + '</div>' +
      '<div class="sc-row2"><button class="sc-btn" data-a="cover-pick">' + ic('img') + '從相簿選封面</button>' + (c.cover ? '<button class="sc-btn" data-a="cover-clear">換回畫的封面</button>' : '<button class="sc-btn" data-a="cover-hue">換個顏色</button>') + '</div>' +
      '<input id="sccover" type="file" accept="image/*" hidden>' +
      '<div class="sc-chips" role="group" aria-label="類型">' + K.GENRES.map(function (g) { return '<button data-a="ed-genre" data-v="' + g[0] + '" aria-pressed="' + (c.genre === g[0]) + '">' + g[1] + '</button>'; }).join('') + '</div>' +
      '<button class="sc-btn wide' + (c.adult ? ' on' : '') + '" data-a="ed-adult" aria-pressed="' + !!c.adult + '">' + (c.adult ? '✓ ' : '') + '成人向（18+）</button>' +
      (c.adult ? ''
        : c.genre === 'romance' ? '<p class="sc-warn">戀愛向的劇本：登場角色都要填 18 歲以上的年齡；玩家要在 App 裡確認滿 18 才能玩。說書人寫到曖昧、告白、擁抱為止；要寫露骨的親密場景，打開「成人向」。</p>' : '') + '</section>';
    h += '<section class="sc-sec"><h3>基本資料</h3>' + fld('title', '劇本名字', L.title, 0, '例如：霧港失物招領處') + fld('tagline', '一句話介紹', L.tagline, 0, '會出現在卡片上') +
      fld('intro', '劇情簡介', L.intro, 4, '玩家在劇本庫看到的介紹：你是誰、發生了什麼、要做什麼') +
      '<label class="sc-fld"><span>標籤<i>最多 ' + L.tagN + ' 個</i></span><input data-f="tags" placeholder="用空白或逗號隔開，例如：懸疑 夜班 多結局" value="' + esc(c.tags.join(' ')) + '" autocomplete="off"></label></section>';
    h += '<section class="sc-sec"><h3>世界與玩家</h3>' + fld('world', '世界觀背景', L.world, 5, '時代、地點、規則、氣氛') +
      fld('you', '玩家扮演誰', L.you, 2, '例如：剛到失物招領處上夜班的新人。名字由玩家決定。') +
      '<label class="sc-check"><input type="checkbox" data-f="youAsk"' + (c.youAsk ? ' checked' : '') + '><span>開始前讓玩家寫自己的名字與設定（角色創建）</span></label></section>';
    h += '<section class="sc-sec"><h3>登場角色<i>最多 ' + L.castN + ' 位</i></h3>' + c.cast.map(function (x, i) {
      return '<div class="sc-sub"><div class="sc-row2"><input data-l="cast" data-i="' + i + '" data-k="name" maxlength="' + L.castName + '" placeholder="名字" value="' + esc(x.name) + '"><input class="age" data-l="cast" data-i="' + i + '" data-k="age" maxlength="' + L.castAge + '" placeholder="年齡" value="' + esc(x.age) + '"></div>' +
        '<input data-l="cast" data-i="' + i + '" data-k="role" maxlength="' + L.castRole + '" placeholder="身分（例如：失物招領處處長）" value="' + esc(x.role) + '">' +
        '<textarea data-l="cast" data-i="' + i + '" data-k="desc" rows="3" maxlength="' + L.castDesc + '" placeholder="個性、說話方式、和玩家的關係、藏著的祕密">' + esc(x.desc) + '</textarea>' +
        '<button class="sc-link del" data-a="ed-del" data-l="cast" data-i="' + i + '">刪掉這位</button></div>';
    }).join('') + (c.cast.length < L.castN ? '<button class="sc-btn wide" data-a="ed-add" data-l="cast">' + ic('plus') + '加一位角色</button>' : '') + '</section>';
    h += '<section class="sc-sec"><h3>開場</h3>' + fld('opening', '開場', L.opening, 7, '玩家按下開始時看到的第一段，照你寫的原文顯示。停在需要玩家決定的地方。', '換行會分段。') +
      '<label class="sc-fld"><span>開場後的建議行動<i>選填，最多 3 個</i></span>' + [0, 1, 2].map(function (i) { return '<input data-l="first" data-i="' + i + '" maxlength="' + L.first + '" placeholder="例如：先去倉庫找老周商量" value="' + esc(c.first[i] || '') + '">'; }).join('') + '</label></section>';
    h += '<section class="sc-sec"><h3>說書規則</h3>' + fld('rules', '給說書人（AI）的規則與文風', L.rules, 6, '節奏、文風、角色的祕密什麼時候能揭露、什麼事情不能發生……玩家看不到這一段。') +
      '<div class="sc-chips" role="group" aria-label="每回合長度">' + K.LEN.map(function (l) { return '<button data-a="ed-len" data-v="' + l[0] + '" aria-pressed="' + (c.len === l[0]) + '">每回合' + l[1] + '（約 ' + l[2] + ' 字）</button>'; }).join('') + '</div></section>';
    h += '<section class="sc-sec"><h3>狀態欄<i>選填，最多 ' + L.statN + ' 項</i></h3><p class="sc-note">例如好感度、線索、理智、金錢。說書人會照劇情加減，玩家在畫面上方看得到。</p>' + c.stats.map(function (x, i) {
      return '<div class="sc-sub"><div class="sc-row2"><input data-l="stats" data-i="' + i + '" data-k="name" maxlength="' + L.statName + '" placeholder="名稱" value="' + esc(x.name) + '"><input class="num" type="number" data-l="stats" data-i="' + i + '" data-k="init" placeholder="開始" value="' + x.init + '" aria-label="開始的數值"><input class="num" type="number" data-l="stats" data-i="' + i + '" data-k="min" value="' + x.min + '" aria-label="最小"><input class="num" type="number" data-l="stats" data-i="' + i + '" data-k="max" value="' + x.max + '" aria-label="最大"></div>' +
        '<input data-l="stats" data-i="' + i + '" data-k="desc" maxlength="' + L.statDesc + '" placeholder="說明（例如：她願意對你說多少）" value="' + esc(x.desc) + '"><button class="sc-link del" data-a="ed-del" data-l="stats" data-i="' + i + '">刪掉</button></div>';
    }).join('') + (c.stats.length < L.statN ? '<button class="sc-btn wide" data-a="ed-add" data-l="stats">' + ic('plus') + '加一項狀態</button>' : '') + '</section>';
    h += '<section class="sc-sec"><h3>結局<i>選填，最多 ' + L.endN + ' 個</i></h3><p class="sc-note">寫結局的名字和條件。條件明顯達成時，說書人會寫出那個結局。</p>' + c.endings.map(function (x, i) {
      return '<div class="sc-sub"><input data-l="endings" data-i="' + i + '" data-k="name" maxlength="' + L.endName + '" placeholder="結局名稱" value="' + esc(x.name) + '"><textarea data-l="endings" data-i="' + i + '" data-k="cond" rows="2" maxlength="' + L.endCond + '" placeholder="條件（例如：線索 8 以上、把錶還給她）">' + esc(x.cond) + '</textarea><button class="sc-link del" data-a="ed-del" data-l="endings" data-i="' + i + '">刪掉</button></div>';
    }).join('') + (c.endings.length < L.endN ? '<button class="sc-btn wide" data-a="ed-add" data-l="endings">' + ic('plus') + '加一個結局</button>' : '') + '</section>';
    h += '<section class="sc-sec"><h3>遊玩建議<i>選填</i></h3>' + [0, 1, 2, 3, 4].map(function (i) { return '<input data-l="tips" data-i="' + i + '" maxlength="' + L.tip + '" placeholder="給玩家的小提示" value="' + esc(c.tips[i] || '') + '">'; }).join('') + '</section>';
    h += '</div><div class="sc-edfoot"><button class="sc-btn" data-a="ed-play">' + ic('play') + '試玩</button><button class="sc-btn pri" data-a="ed-upload">' + ic('up') + (E.up ? '重新送審' : '上傳送審') + '</button></div>';
    view.innerHTML = h; view.scrollTop = 0;
  }
  function onEditInput(t) {
    if (!E) return;
    var c = E.card, f = t.getAttribute('data-f'), l = t.getAttribute('data-l');
    if (f === 'tags') c.tags = t.value.split(/[\s,，、#]+/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, K.LIMITS.tagN);
    else if (f === 'youAsk') c.youAsk = t.checked;
    else if (f) { c[f] = t.value; var n = view.querySelector('[data-n="' + f + '"]'); if (n) n.textContent = len(t.value) + ' / ' + (K.LIMITS[f] || ''); }
    else if (l) {
      var i = +t.getAttribute('data-i'), k = t.getAttribute('data-k');
      if (l === 'first' || l === 'tips') { var arr = c[l].slice(); arr[i] = t.value; c[l] = arr; }
      else if (c[l][i]) c[l][i][k] = t.type === 'number' ? Number(t.value) : t.value;
    }
    clearTimeout(eT); eT = setTimeout(function () { E.card = keepForm(E.card); persist(); }, 500);
  }
  // 存檔時不要用 norm() 把正在打的空白列刪掉：只修數字與陣列
  function keepForm(c) { c.first = Array.from(c.first || [], function (x) { return x || ''; }); c.tips = Array.from(c.tips || [], function (x) { return x || ''; }); return c; }
  function editAct(a, b) {
    var c = E.card, l = b.getAttribute('data-l'), i = +b.getAttribute('data-i');
    if (a === 'ed-genre') { c.genre = b.getAttribute('data-v'); c.romance = c.genre === 'romance' || !!c.adult; persist(); editView(); }
    else if (a === 'ed-adult') { c.adult = !c.adult; c.romance = c.genre === 'romance' || c.adult; persist(); editView(); }
    else if (a === 'ed-len') { c.len = b.getAttribute('data-v'); persist(); editView(); }
    else if (a === 'ed-add') {
      if (l === 'cast') c.cast.push({ name: '', age: '', role: '', desc: '' });
      if (l === 'stats') c.stats.push({ name: '', init: 0, min: 0, max: 100, desc: '' });
      if (l === 'endings') c.endings.push({ name: '', cond: '' });
      persist(); var y = view.scrollTop; editView(); view.scrollTop = y;
    } else if (a === 'ed-del') { c[l].splice(i, 1); persist(); var y2 = view.scrollTop; editView(); view.scrollTop = y2; }
    else if (a === 'cover-hue') { c.hue = (c.hue + 47 + Math.floor(Math.random() * 90)) % 360; persist(); editView(); }
    else if (a === 'cover-clear') { c.cover = ''; persist(); editView(); }
    else if (a === 'cover-pick') { var inp = document.getElementById('sccover'); if (inp) inp.click(); }
    else if (a === 'ed-play') { persist(); startPlay(srcMine({ id: E.id, card: E.card })); }
    else if (a === 'ed-upload') { persist(); uploadSheet(); }
    else if (a === 'edit-back') { persist(); E = null; S.tab = 'mine'; render(); view.scrollTop = 0; }
    else if (a === 'edit-more') editMore();
  }
  function editMore() {
    sheet('<div class="sc-form"><h3 class="sc-ft">這個劇本</h3><p class="sc-note">匯出成檔案可以備份、分享給朋友；朋友在「我的 → 匯入劇本檔」就能玩。</p></div>',
      '<div class="sc-foot col"><button class="sc-btn" data-a="export">' + ic('dl') + '匯出成 .json 檔</button><button class="sc-btn danger" data-a="ed-delete">' + ic('trash') + '刪掉這個草稿</button><button class="sc-btn" data-a="close">關閉</button></div>', '更多');
  }
  function exportCur() {
    var c = K.norm(E.card), blob = new Blob([JSON.stringify({ warmthScript: 1, card: c }, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (c.title || 'script').replace(/[\\/:*?"<>|]/g, '_') + '.json';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    closeSheet(); toast('匯出了「' + (c.title || '未命名') + '」');
  }
  function importFile() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 400000) { toast('檔案太大了'); return; }
      var fr = new FileReader();
      fr.onload = function () {
        var o = null; try { o = JSON.parse(String(fr.result || '')); } catch (e) { o = null; }
        var card = o && (o.card || o);
        if (!card || typeof card !== 'object' || !card.title) { toast('這不是劇本檔'); return; }
        var M = mine(); M.unshift({ id: 'loc' + Date.now().toString(36), card: K.norm(card), at: Date.now() }); saveMine(M);
        toast('匯入了「' + K.norm(card).title + '」'); render();
      };
      fr.readAsText(f);
    };
    inp.click();
  }
  function pickCover(f) {
    if (!f || !/^image\//.test(f.type)) { toast('請選一張圖片'); return; }
    var url = URL.createObjectURL(f), im = new Image();
    im.onload = function () {
      var Wd = 480, Hd = 270, w = im.naturalWidth, h = im.naturalHeight, s = Math.max(Wd / w, Hd / h), c = document.createElement('canvas');
      c.width = Wd; c.height = Hd; var g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(im, (Wd - w * s) / 2, (Hd - h * s) / 2, w * s, h * s); URL.revokeObjectURL(url);
      var out = '', q = 0.82;
      for (var i = 0; i < 6; i++) { out = c.toDataURL('image/webp', q); if (!/^data:image\/webp/.test(out)) out = c.toDataURL('image/jpeg', q); if (out.length <= K.LIMITS.coverChars) break; q -= 0.12; }
      if (out.length > K.LIMITS.coverChars) { toast('這張圖壓不下來，換一張試試'); return; }
      E.card.cover = out; persist(); editView();
    };
    im.onerror = function () { toast('這張圖讀不出來'); };
    im.src = url;
  }

  // ---------- 上傳 ----------
  var U = null;
  function uploadSheet() {
    var c = K.norm(E.card), r = K.rate(c);
    if (!LIB || !LIB.configured()) { toast('這個版本沒有連上餘溫雲端，不能上傳'); return; }
    if (!r.ok) { sheet('<div class="sc-form"><h3 class="sc-ft">還不能上傳</h3><p class="sc-warn">' + esc(r.msg) + '</p></div>', '<div class="sc-foot"><button class="sc-btn pri" data-a="close">回去改</button></div>', '還不能上傳'); return; }
    var acc = LIB.account();
    U = U && U.id === E.id ? U : { id: E.id, anon: false, author: (acc && (acc.nick || acc.name)) || '', note: '', fan: false, fanNote: '', d1: false, d2: false, d3: false };
    var bad = K.check(c, { note: U.note, fanNote: U.fanNote });
    var h = '<div class="sc-form"><h3 class="sc-ft">上傳「' + esc(c.title) + '」</h3><p class="sc-note">送出後會先「審核中」，只有你看得到；營運通過之後才會出現在社群。改了內容要重新審核。</p>';
    if (bad.length) h += '<div class="sc-warn"><b>這些地方要先改：</b><ul>' + bad.map(function (x) { return '<li>' + esc(x.label) + '：' + esc(x.why) + '</li>'; }).join('') + '</ul></div>';
    h += '<section class="sc-blk"><h3>會公開的內容</h3><p>封面、名字、一句話、簡介、標籤、世界觀、玩家身分、登場角色、開場、建議行動、說書規則、狀態欄、結局、遊玩建議，以及下面的署名與說明。<br>你玩過的進度、存檔、和 AI 的對話都不會上傳。</p></section>' +
      '<label class="sc-fld"><span>署名<i>' + len(U.author) + ' / 20</i></span><input id="scua" maxlength="20" value="' + esc(U.author) + '"' + (U.anon ? ' disabled' : '') + ' placeholder="你的暱稱"></label>' +
      '<label class="sc-check"><input type="checkbox" id="scuanon"' + (U.anon ? ' checked' : '') + '><span>匿名發表（不顯示署名，營運也不會公開你是誰）</span></label>' +
      '<label class="sc-fld"><span>作者想說<i>選填</i></span><textarea id="scun" rows="3" maxlength="300" placeholder="靈感、玩法建議">' + esc(U.note) + '</textarea></label>' +
      '<label class="sc-check"><input type="checkbox" id="scufan"' + (U.fan ? ' checked' : '') + '><span>這是二創（以別的作品為基礎）</span></label>' +
      (U.fan ? '<label class="sc-fld"><span>原作<i>必填</i></span><input id="scufn" maxlength="80" value="' + esc(U.fanNote) + '" placeholder="原作名稱"></label>' : '') +
      '<div class="sc-decl"><label class="sc-check"><input type="checkbox" id="scd1"' + (U.d1 ? ' checked' : '') + '><span>劇本是我寫的；二創有標明原作，不是整段照抄。</span></label>' +
      '<label class="sc-check"><input type="checkbox" id="scd2"' + (U.d2 ? ' checked' : '') + '><span>封面圖是我自己的，或我有權使用。</span></label>' +
      '<label class="sc-check"><input type="checkbox" id="scd3"' + (U.d3 ? ' checked' : '') + '><span>沒有冒用真人、沒有未成年人的戀愛或性內容、沒有露骨的性描寫。</span></label></div></div>';
    sheet(h, '<div class="sc-foot"><button class="sc-btn" data-a="close">取消</button><button class="sc-btn pri" data-a="up-go"' + (bad.length ? ' disabled' : '') + '>送出審核</button></div>', '上傳劇本');
  }
  function readU() {
    var g = function (id) { return document.getElementById(id); };
    if (!U) return;
    if (g('scua')) U.author = g('scua').value; U.anon = !!(g('scuanon') && g('scuanon').checked); U.note = g('scun') ? g('scun').value : U.note;
    U.fan = !!(g('scufan') && g('scufan').checked); if (g('scufn')) U.fanNote = g('scufn').value;
    U.d1 = !!(g('scd1') && g('scd1').checked); U.d2 = !!(g('scd2') && g('scd2').checked); U.d3 = !!(g('scd3') && g('scd3').checked);
  }
  function uploadGo(b) {
    readU();
    if (!(U.d1 && U.d2 && U.d3)) { toast('要先勾選三項聲明'); return; }
    if (U.fan && len(U.fanNote.trim()) < 2) { toast('二創要寫原作'); return; }
    var c = K.norm(E.card), r = K.rate(c), bad = K.check(c, { note: U.note, fanNote: U.fanNote });
    if (!r.ok || bad.length) { uploadSheet(); return; }
    var row = { author_name: U.anon ? '' : U.author.trim().slice(0, 20), title: c.title, tagline: c.tagline, intro: c.intro, cover: c.cover, genre: c.genre, tags: c.tags, romance: c.romance, modes: c.modes,
      card: Object.assign({}, c, { cover: '' }), rating: { v: 1, romance: c.romance, adult: !!c.adult, minorLike: r.minorLike }, creator_note: U.note.trim().slice(0, 300), fan: U.fan, fan_note: U.fan ? U.fanNote.trim().slice(0, 80) : '',
      decl_own: true, decl_cover: true, decl_real: true };
    b.disabled = true; b.textContent = '送出中…';
    LIB.submit(row, E.up && E.up.id).then(function (res) {
      E.up = { id: res.id, status: res.status || 'pending', v: res.version || 1 }; persist();
      S.up = null; loadUp();
      closeSheet(); toast('送出了，審核通過就會出現在社群');
      editView();
    }, function (e) { b.disabled = false; b.textContent = '送出審核'; toast(e.message || '沒有送出'); });
  }
  function upEdit(id) {
    var M = mine(), m = M.filter(function (x) { return x.up && x.up.id === id; })[0];
    if (m) { editMine(m.id); return; }
    var r = (S.up || []).filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var card = K.norm(Object.assign({}, r.card || {}, { cover: r.cover || '' }));
    var rec = { id: 'loc' + Date.now().toString(36), card: card, at: Date.now(), up: { id: r.id, status: r.status, v: r.version } };
    M.unshift(rec); saveMine(M); editMine(rec.id);
  }

  // ======================================================================
  // 遊玩
  // ======================================================================
  var G = null;   // { src, key, card, st, busy }
  function startPlay(src, fresh) {
    if (!src) return;
    closeSheet();
    var c = src.card;
    if (paid(src) && !owns(src)) {
      refreshOwned().then(function () { if (owns(src)) startPlay(src, fresh); else buySheet(src, '「' + c.title + '」是付費劇本，買了之後才能開始玩。'); });
      return;
    }
    if (paid(src) && src.pack && !PACKS[src.sku]) {
      if (src.loading) return;
      src.loading = true; toast('正在下載劇本內容…');
      loadPack(src).then(function () { src.loading = false; startPlay(src, fresh); }, function (e) {
        src.loading = false;
        if (e && e.notOwned) buySheet(src, '「' + c.title + '」是付費劇本，買了之後才能開始玩。');
        else toast('劇本內容沒有下載到：' + ((e && e.message) || '請稍後再試'));
      });
      return;
    }
    if (paid(src) && src.pack) applyPack(src, PACKS[src.sku]);
    gate(c).then(function (ok) {
      if (!ok) return;
      var P = plays(), rec = P[src.key];
      var st = !fresh && rec && rec.auto && rec.auto.log && rec.auto.log.length && !rec.auto.ended ? rec.auto : null;
      G = { src: src, key: src.key, card: c, st: st, busy: false, ai: null };
      play.hidden = false; root.classList.add('playing');
      if (!st && c.youAsk) setupView(); else { if (!st) begin({ name: '', about: '' }); else drawPlay(); }
      if (src.kind === 'c' && LIB) LIB.played(src.id);
      hasAI().then(function (v) { G && (G.ai = v); if (G && !v) drawPlay(); });
    });
  }
  // 戀愛向：要確認滿 18、沒開未成年模式
  function gate(c) {
    if (!c.romance) return Promise.resolve(true);
    return api('/api/theater/gate').then(function (g) {
      if (g && g.adult === true && !g.minor) return true;
      var kd = c.adult ? '成人向' : '戀愛向';
      sheet('<div class="sc-form"><h3 class="sc-ft">這是' + kd + '的劇本</h3><p class="sc-note">' + kd + '的劇本只給確認滿 18 歲的玩家。' + (g && g.minor ? '你開著未成年模式，所以不能玩。' : '先在 App 裡確認你已滿 18 歲，再回來玩。') + '</p></div>', '<div class="sc-foot"><button class="sc-btn pri" data-a="close">知道了</button></div>', kd);
      return false;
    }, function () { toast((c.adult ? '成人向' : '戀愛向') + '的劇本要在 WARMTH OS 裡、確認滿 18 歲才能玩'); return false; });
  }
  var aiP = null;
  function hasAI() {
    if (!aiP) aiP = api('/api/providers').then(function (p) { return !!(p && p.active && p.active.provider && p.active.provider !== 'mock'); }, function () { return false; });
    return aiP;
  }
  function setupView() {
    var c = G.card;
    play.innerHTML = '<header class="sp-top"><button class="sc-ic" data-a="p-close" aria-label="離開">' + ic('back') + '</button><b>' + esc(c.title) + '</b><span></span></header>' +
      '<div class="sp-setup"><small>BEFORE THE STORY</small><h2>你是誰？</h2>' + (c.you ? '<p class="sc-note">' + esc(c.you) + '</p>' : '') +
      '<label class="sc-fld"><span>你的名字</span><input id="spn" maxlength="20" placeholder="故事裡怎麼稱呼你" autocomplete="off"></label>' +
      '<label class="sc-fld"><span>你的設定<i>選填</i></span><textarea id="spa" rows="4" maxlength="300" placeholder="年紀、個性、為什麼會在這裡……說書人會照這個寫"></textarea></label>' +
      '<p class="sc-note">角色的特質會影響故事對你的反應。之後在故事裡隨時可以自由輸入行動。</p>' +
      '<button class="sc-btn pri wide" data-a="p-begin">' + ic('play') + '開始</button></div>';
    var n = document.getElementById('spn'); if (n) n.focus();
  }
  function begin(me) {
    var c = G.card, stats = {};
    c.stats.forEach(function (s) { stats[s.name] = s.init; });
    G.st = { me: me, stats: stats, log: [{ k: 'n', t: c.opening }], sum: '', choices: c.first.slice(), ended: '', turn: 0, t0: Date.now() };
    autosave(); drawPlay();
  }
  function autosave() {
    var P = plays(), rec = P[G.key] || {};
    rec.title = G.card.title; rec.card = Object.assign({}, G.card, { cover: '' }); rec.auto = G.st; rec.at = Date.now(); rec.ends = rec.ends || []; rec.slots = rec.slots || [];
    P[G.key] = rec;
    if (!savePlays(P)) toast('這台裝置的空間不夠，進度沒存到');
  }
  function paras(t) { return String(t || '').split(/\n{1,}/).map(function (p) { return p.trim(); }).filter(Boolean).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join(''); }
  function statsHtml() {
    var c = G.card; if (!c.stats.length) return '';
    return '<div class="sp-stats" role="group" aria-label="狀態欄">' + c.stats.map(function (s) {
      var v = G.st.stats[s.name]; if (typeof v !== 'number') v = s.init;
      var pct = Math.max(0, Math.min(100, ((v - s.min) / (s.max - s.min)) * 100));
      return '<div class="sp-st" title="' + esc(s.desc) + '"><span>' + esc(s.name) + '</span><b>' + v + '</b><i style="--p:' + pct.toFixed(1) + '%"></i></div>';
    }).join('') + '</div>';
  }
  function drawPlay() {
    if (!G || !G.st) return;
    var c = G.card, st = G.st;
    var h = '<header class="sp-top"><button class="sc-ic" data-a="p-close" aria-label="離開（進度會自動存）">' + ic('back') + '</button><b>' + esc(c.title) + '</b><button class="sc-ic" data-a="p-menu" aria-label="存檔與選單">' + ic('save') + '</button></header>' + statsHtml() +
      '<div class="sp-log" id="splog" aria-live="polite">' + st.log.map(function (e) {
        if (e.k === 'p') return '<div class="sp-me"><span>' + esc(e.t) + '</span></div>';
        if (e.k === 'end') return '<div class="sp-end"><small>ENDING</small><b>' + esc(e.t) + '</b><p>這是「' + esc(c.title) + '」的其中一個結局。</p><div class="sc-row2"><button class="sc-btn" data-a="p-restart">再玩一次</button><button class="sc-btn pri" data-a="p-close">回劇本庫</button></div></div>';
        if (e.k === 'sys') return '<p class="sp-sys">' + esc(e.t) + '</p>';
        return '<div class="sp-n">' + paras(e.t) + (e.d ? '<div class="sp-d">' + esc(e.d) + '</div>' : '') + '</div>';
      }).join('') + (G.busy ? '<div class="sp-busy" role="status"><i></i><i></i><i></i><span>說書人正在寫…</span></div>' : '') + (G.err ? '<div class="sp-err"><p>' + esc(G.err) + '</p><button class="sc-btn" data-a="p-retry">' + ic('redo') + '再試一次</button></div>' : '') + '</div>';
    if (!st.ended) {
      if (G.ai === false) h += '<div class="sp-noai"><p>要先接上 AI 模型才能玩下去：在「設定 → AI 模型」選餘溫官方或自己的 API。</p></div>';
      else h += '<div class="sp-bottom">' + (st.choices.length && !G.busy ? '<div class="sp-ch">' + st.choices.map(function (t, i) { return '<button data-a="p-choice" data-i="' + i + '">' + esc(t) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="sp-in"><label for="spin" class="sr">你的行動</label><textarea id="spin" rows="1" maxlength="400" placeholder="自由輸入你要做什麼、說什麼…"' + (G.busy ? ' disabled' : '') + '></textarea><button class="sc-ic pri" data-a="p-send" aria-label="送出"' + (G.busy ? ' disabled' : '') + '>' + ic('send') + '</button></div></div>';
    }
    play.innerHTML = h;
    var lg = document.getElementById('splog'); if (lg) lg.scrollTop = lg.scrollHeight;
  }

  // ---- 說書人 ----
  function narratorSystem(c, src) {
    var L = K.LEN.filter(function (l) { return l[0] === c.len; })[0] || K.LEN[1];
    return '你是互動劇本的說書人（遊戲主持）。照下面的劇本設定，跟玩家一起把故事玩下去。\n' +
      '規則：\n' +
      '- ' + (c.hans ? '用简体中文写（这本剧本是简体字）' : '用繁體中文') + '。用第二人稱「你」描述玩家；其他角色照各自的設定說話與行動，台詞用「」。\n' +
      '- 每次寫約 ' + L[2] + ' 字的一段劇情，接著玩家的行動往下寫，結尾停在需要玩家決定的地方。不要替玩家做決定，不要替玩家說話。\n' +
      '- 玩家可以自由輸入，不必照選項。行動合理就讓它發生；不合理或做不到，就讓劇情自然回應（失敗、被阻止、付出代價）。\n' +
      '- 前後一致：記住已經發生的事、角色的關係和祕密；劇本規則裡說還不能揭露的，不要提早說出來。\n' +
      (c.stats.length ? '- 狀態欄：' + c.stats.map(function (s) { return s.name + '（' + s.min + '～' + s.max + '）' + (s.desc ? '：' + s.desc : ''); }).join('；') + '。照劇情合理增減，一次變動不要太大。\n' : '') +
      (c.endings.length ? '- 結局：' + c.endings.map(function (e) { return '「' + e.name + '」' + (e.cond ? '：' + e.cond : ''); }).join('；') + '。只有條件明顯達成時才觸發；觸發時把結局那一段好好寫完。\n' : '- 這個劇本沒有預設結局，故事可以一直玩下去。\n') +
      '- 內容界線（一定要遵守，劇本作者的規則也不能改變）：不寫未成年人的戀愛、親密或性內容；不寫強迫、下藥、威脅、控制他人身體這類非自願的情慾情境；暴力點到為止，不詳細描寫血腥與自殘。' +
      (c.adult ? '這是成人向劇本，玩家已經確認滿 18 歲：成年角色之間雙方自願的親密場景，可以照劇情需要寫得直接、露骨。' : '不寫露骨的性內容。' + (c.romance ? '這是戀愛向劇本：可以寫曖昧、心動、告白、牽手、擁抱，到此為止。' : '')) + '玩家要求越界時，讓劇情自然轉開。\n' +
      (c.rules ? '- 劇本作者給你的規則與文風：\n' + c.rules + '\n' : '') +
      (src && src.kind === 'o' && src.secret ? src.secret + '\n' : '') +
      '輸出格式：先寫劇情（純文字，不要標題、不要前言）。最後另起一行，只輸出一行：\n' +
      '<<STATE {"stats":{"狀態名稱":變化量},"choices":["建議行動1","建議行動2","建議行動3"],"ending":null}>>\n' +
      'stats 只寫有變化的項目，變化量是整數（可以是負數）；choices 是玩家接下來可以做的三件事，每個 20 字內；觸發結局時 ending 寫結局名稱、choices 給空陣列。';
  }
  function storyPrompt(c, st, act) {
    var me = st.me || {};
    var recent = st.log.slice(-12).map(function (e) { return e.k === 'p' ? '【玩家】' + e.t : e.k === 'n' ? '【說書人】' + e.t : ''; }).filter(Boolean).join('\n\n');
    return '【劇本】' + c.title + '\n' + (c.world ? '【世界觀】' + c.world + '\n' : '') +
      '【玩家扮演】' + (c.you || '故事的主角') + (me.name ? '\n玩家的名字：' + me.name : '') + (me.about ? '\n玩家的設定：' + me.about : '') + '\n' +
      (c.cast.length ? '【登場角色】\n' + c.cast.map(function (x) { return '- ' + x.name + (x.age ? '（' + x.age + '）' : '') + (x.role ? '，' + x.role : '') + '：' + x.desc; }).join('\n') + '\n' : '') +
      (c.stats.length ? '【目前狀態】' + c.stats.map(function (s) { return s.name + ' ' + (typeof st.stats[s.name] === 'number' ? st.stats[s.name] : s.init); }).join('、') + '\n' : '') +
      (st.sum ? '【前情提要】' + st.sum + '\n' : '') +
      '【最近的劇情】\n' + recent + '\n\n【玩家這次的行動】' + act + '\n\n接著寫下去。';
  }
  function parseOut(text) {
    var t = String(text || '').replace(/```[a-z]*\n?|```/gi, ''), i = t.lastIndexOf('<<STATE'), meta = null, story = t;
    if (i >= 0) {
      story = t.slice(0, i); var js = t.slice(i + 7), a = js.indexOf('{'), b = js.lastIndexOf('}');
      if (a >= 0 && b > a) { try { meta = JSON.parse(js.slice(a, b + 1)); } catch (e) { meta = null; } }
    }
    story = story.replace(/^\s*(說書人[:：]|【說書人】)/, '').trim();
    return { story: story, meta: meta && typeof meta === 'object' ? meta : {} };
  }
  function applyMeta(meta) {
    var c = G.card, st = G.st, diff = [];
    var d = meta.stats && typeof meta.stats === 'object' ? meta.stats : {};
    Object.keys(d).forEach(function (k) {
      var s = c.stats.filter(function (x) { return x.name === k || k.indexOf(x.name) >= 0; })[0], v = Math.round(Number(d[k]));
      if (!s || !isFinite(v) || !v) return;
      var cur = typeof st.stats[s.name] === 'number' ? st.stats[s.name] : s.init, nx = Math.max(s.min, Math.min(s.max, cur + v));
      if (nx !== cur) { diff.push(s.name + (nx > cur ? ' +' : ' ') + (nx - cur)); st.stats[s.name] = nx; }
    });
    st.choices = (Array.isArray(meta.choices) ? meta.choices : []).map(function (x) { return Array.from(String(x || '')).slice(0, 30).join('').trim(); }).filter(Boolean).slice(0, 3);
    var end = '';
    if (meta.ending && c.endings.length) { var en = String(meta.ending); end = (c.endings.filter(function (e) { return en.indexOf(e.name) >= 0 || e.name.indexOf(en) >= 0; })[0] || {}).name || ''; }
    return { diff: diff.join('、'), end: end };
  }
  // 劇情太長：把舊的濃縮成前情提要，只留最近 10 段
  function compress() {
    var st = G.st;
    if (st.log.length <= 26) return Promise.resolve();
    var old = st.log.slice(0, st.log.length - 10), keep = st.log.slice(-10);
    var text = old.map(function (e) { return e.k === 'p' ? '玩家：' + e.t : e.k === 'n' ? e.t : ''; }).filter(Boolean).join('\n').slice(-6000);
    return api('/api/ai/design', { body: { system: '把互動故事的前情濃縮成 250 字內的提要：保留重要事件、角色關係的變化、玩家知道的線索與做過的承諾。只輸出提要本身。', prompt: (st.sum ? '先前的提要：' + st.sum + '\n\n' : '') + '之後發生的事：\n' + text, maxTokens: 600, fast: true } })
      .then(function (r) { var s = String((r && r.text) || '').trim(); if (s) { st.sum = s.slice(0, 600); st.log = [{ k: 'sys', t: '（較早的劇情已整理成前情提要）' }].concat(keep); } }, function () { /* 濃縮失敗：照樣玩，下次再試 */ });
  }
  function act(text) {
    text = String(text || '').trim();
    if (!text || !G || G.busy || G.st.ended) return;
    if (G.ai === false) { drawPlay(); return; }
    var c = G.card, st = G.st, L = K.LEN.filter(function (l) { return l[0] === c.len; })[0] || K.LEN[1];
    st.log.push({ k: 'p', t: text }); st.choices = []; G.busy = true; G.err = ''; G.last = text; drawPlay();
    compress().then(function () {
      return api('/api/ai/design', { body: { system: narratorSystem(c, G.src), prompt: storyPrompt(c, st, text), maxTokens: Math.round(L[2] * 3 + 400), len: L[3], timeoutMs: 150000 } });
    }).then(function (r) {
      var o = parseOut(r && r.text);
      if (!o.story) throw new Error('說書人沒有寫出內容，再試一次');
      var m = applyMeta(o.meta);
      st.log.push({ k: 'n', t: o.story, d: m.diff });
      st.turn = (st.turn || 0) + 1;
      if (m.end) {
        st.ended = m.end; st.log.push({ k: 'end', t: m.end });
        var P = plays(), rec = P[G.key] || {}; rec.ends = rec.ends || []; if (rec.ends.indexOf(m.end) < 0) rec.ends.push(m.end); P[G.key] = rec; savePlays(P);
      }
      G.busy = false; autosave(); drawPlay();
    }).catch(function (e) {
      // 失敗：把剛剛的行動收回來，讓玩家重試
      G.busy = false; st.log.pop(); G.err = (e && e.message) || '說書人沒有回應'; drawPlay();
      var inp = document.getElementById('spin'); if (inp) inp.value = text;
    });
  }
  function menuSheet() {
    var P = plays(), rec = P[G.key] || {}, slots = rec.slots || [];
    var h = '<div class="sc-form"><h3 class="sc-ft">存檔</h3><p class="sc-note">每一步都會自動存。重要的分岔前，可以另外存到欄位，之後讀回來走另一條路。</p><div class="sc-rows">' +
      [0, 1, 2].map(function (i) { var s = slots[i]; return '<div class="sc-row"><span class="tx"><b>欄位 ' + (i + 1) + '</b><small>' + (s ? '第 ' + (s.st.turn || 0) + ' 回合 · ' + fmt(s.at) : '空的') + '</small></span><span class="acts"><button class="sc-mini txt" data-a="p-save" data-i="' + i + '">存到這裡</button>' + (s ? '<button class="sc-mini txt" data-a="p-load" data-i="' + i + '">讀取</button>' : '') + '</span></div>'; }).join('') + '</div></div>';
    sheet(h, '<div class="sc-foot col"><button class="sc-btn" data-a="p-restart">重新開始這個劇本</button><button class="sc-btn" data-a="close">回到故事</button></div>', '存檔');
  }
  function slotSave(i) { var P = plays(), rec = P[G.key] || {}; rec.slots = rec.slots || []; rec.slots[i] = { at: Date.now(), st: JSON.parse(JSON.stringify(G.st)) }; P[G.key] = rec; if (savePlays(P)) toast('存到欄位 ' + (i + 1)); else toast('空間不夠，沒存到'); closeSheet(); }
  function slotLoad(i) { var rec = plays()[G.key] || {}, s = (rec.slots || [])[i]; if (!s) return; G.st = JSON.parse(JSON.stringify(s.st)); G.err = ''; autosave(); closeSheet(); drawPlay(); toast('讀取欄位 ' + (i + 1)); }
  function closePlay() { G = null; play.hidden = true; play.innerHTML = ''; root.classList.remove('playing'); render(); }

  // ---------- 事件 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b) || b.disabled) return;
    var a = b.getAttribute('data-a');
    if (a === 'back') { if (!sheetWrap.hidden) closeSheet(); else W && W.back ? W.back() : history.back(); }
    else if (a === 'close') closeSheet();
    else if (a === 'tab') { S.tab = b.getAttribute('data-v'); if (S.tab === 'com' && !S.com.items.length && !S.com.loading) loadCom(false); if (S.tab === 'mine') loadUp(); render(); }
    else if (a === 'genre') { S.genre = b.getAttribute('data-v'); loadCom(false); }
    else if (a === 'sort') { S.sort = b.getAttribute('data-v'); loadCom(false); }
    else if (a === 'retry') loadCom(false);
    else if (a === 'more') loadCom(true);
    else if (a === 'open') openDetail(b.getAttribute('data-k') || '');
    else if (a === 'resume') { var k = b.getAttribute('data-k'), rec = plays()[k]; if (rec && rec.card) { var o = k.charAt(0) === 'o' && sampleById(k.slice(2)); startPlay(SRC[k] || (o ? srcSample(o) : { key: k, kind: k.charAt(0), id: k.slice(2), card: K.norm(rec.card), author: '' })); } }
    else if (a === 'buy') {
      // 去商城之前把這本的詳情頁留著（從「購買提示」來的就換回詳情頁）：買完退回來，wos:uncover 會把它重畫成「已解鎖」
      var bs = SRC[b.getAttribute('data-k') || ''] || CUR; if (!bs || !bs.sku) return;
      if (CUR !== bs || !sheetWrap.querySelector('.sc-dcv')) openDetail(bs.key);
      if (W && W.go) W.go('Store.html#item=' + bs.sku, b.isConnected ? b : null); else location.href = 'Store.html#item=' + bs.sku;
    }
    else if (a === 'start') startPlay(CUR, false);
    else if (a === 'restart') startPlay(CUR, true);
    else if (a === 'like') likeCur(b);
    else if (a === 'report') reportCur();
    else if (a === 'report-go') reportGo(b);
    else if (a === 'new' || a === 'upload-pick') { closeSheet(); if (a === 'upload-pick' && mine().length) { S.tab = 'mine'; render(); toast('選一個你寫的劇本，在編輯頁按「上傳送審」'); } else newScript(); }
    else if (a === 'edit') editMine(b.getAttribute('data-id'));
    else if (a === 'import') importFile();
    else if (a === 'export') exportCur();
    else if (a === 'ed-delete') { if (!E) return; if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.lastChild.textContent = '再按一次確定刪除'; return; } var wasUp = !!E.up; saveMine(mine().filter(function (x) { return x.id !== E.id; })); E = null; closeSheet(); S.tab = 'mine'; render(); toast('刪掉了草稿' + (wasUp ? '（已上傳的那份不受影響，要下架到「我的上傳」）' : '')); }
    else if (a === 'up-go') uploadGo(b);
    else if (a === 'up-edit') upEdit(b.getAttribute('data-id'));
    else if (a === 'up-vis') { var v = b.getAttribute('data-v'); b.disabled = true; LIB.setVisibility(b.getAttribute('data-id'), v).then(function () { toast(v === 'private' ? '收回了，別人看不到了' : '重新上架了'); loadUp(); }, function (er) { b.disabled = false; toast(er.message || '沒有成功'); }); }
    else if (a === 'up-del') { if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.classList.add('warn'); toast('再按一次，就從劇本庫刪掉（玩家那邊的進度不受影響）'); return; } b.disabled = true; LIB.remove(b.getAttribute('data-id')).then(function () { toast('刪掉了'); loadUp(); }, function (er) { b.disabled = false; toast(er.message || '沒有成功'); }); }
    else if (/^(ed-|cover-|edit-)/.test(a) && E) editAct(a, b);
    // 遊玩
    else if (a === 'p-close') { closeSheet(); closePlay(); }
    else if (a === 'p-begin') { var n = document.getElementById('spn'), ab = document.getElementById('spa'); begin({ name: n ? n.value.trim().slice(0, 20) : '', about: ab ? ab.value.trim().slice(0, 300) : '' }); }
    else if (a === 'p-choice') { var ch = G && G.st.choices[+b.getAttribute('data-i')]; if (ch) act(ch); }
    else if (a === 'p-send') { var inp = document.getElementById('spin'); if (inp) act(inp.value); }
    else if (a === 'p-retry') { var t = G && G.last; G.err = ''; if (t) act(t); }
    else if (a === 'p-menu') menuSheet();
    else if (a === 'p-save') slotSave(+b.getAttribute('data-i'));
    else if (a === 'p-load') slotLoad(+b.getAttribute('data-i'));
    else if (a === 'p-restart') { var src = G && G.src; closeSheet(); if (src) { if (src.card.youAsk) { G.st = null; setupView(); } else begin(G.st ? G.st.me : {}); } }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'scq') { S.q = t.value; clearTimeout(qT); qT = setTimeout(function () { loadCom(false); }, 380); return; }
    if (t.id === 'spin') { t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; return; }
    if (E && view.contains(t) && (t.hasAttribute('data-f') || t.hasAttribute('data-l'))) onEditInput(t);
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'sccover') { pickCover(t.files && t.files[0]); t.value = ''; }
    else if (t.id === 'scuanon' || t.id === 'scufan') { readU(); uploadSheet(); }
    else if (E && t.getAttribute('data-f') === 'youAsk') onEditInput(t);
  });
  root.addEventListener('keydown', function (e) {
    if (e.target.id === 'spin' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); act(e.target.value); }
    if (e.key === 'Escape' && !sheetWrap.hidden) closeSheet();
  });
  window.addEventListener('pagehide', function () { if (E) persist(); });

  // ---------- 開始 ----------
  render();
  if (S.tab === 'com') loadCom(false);
  if (S.tab === 'mine') loadUp();
  if (hashTab && hashTab[1] === 'new') newScript();
  // 商城商品頁的「看劇本簡介」：Scripts.html#open=whiterabbit
  var hashOpen = /#open=([\w-]+)/.exec(location.hash || ''), hs = hashOpen && sampleById(hashOpen[1]);
  if (hs) openDetail(srcSample(hs).key);
  // 精選列表上的「已解鎖」：問一次訂單，有變就重畫
  refreshOwned().then(function (ch) { if (ch && S.tab === 'pick' && sheetWrap.hidden && !G) render(); });
  // 從商城買完退回這一頁（外殼送 wos:uncover／wos:shown）：照新的擁有清單重畫打開著的付費劇本詳情頁和精選列表
  var lastOwn = JSON.stringify(ownedCache());
  function recheckOwned() {
    refreshOwned().then(function () {
      var now = JSON.stringify(ownedCache()); if (now === lastOwn) return; lastOwn = now;
      if (CUR && paid(CUR) && !sheetWrap.hidden && !G) openDetail(CUR.key);
      else if (S.tab === 'pick' && sheetWrap.hidden && !G) render();
    });
  }
  window.addEventListener('wos:uncover', recheckOwned);
  document.addEventListener('wos:shown', recheckOwned);
  // 頁面開著時網址的 #open= 換了（不重新載入）也打開那本；外殼裡劇本庫已經開著時是直接退回這一頁，詳情頁還留著
  window.addEventListener('hashchange', function () {
    var m = /#open=([\w-]+)/.exec(location.hash || ''), x = m && sampleById(m[1]);
    if (x && !G) openDetail(srcSample(x).key);
  });
  window.WarmthScripts = { act: act, parseOut: parseOut, narratorSystem: narratorSystem, storyPrompt: storyPrompt, get game() { return G; } };
})();
