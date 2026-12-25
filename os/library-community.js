/* 角色庫 ·「社群」分頁：玩家上傳、經過審核的角色（docs/community-library.md）
 *
 * 瀏覽：沒登入也看得到「審核通過、上架中」的角色（搜尋、分類、最新／最多人認識／最多喜歡）。
 * 角色檔案：作者署名（或匿名）、二創標記與來源、喜歡、檢舉；「認識 TA」把公開版建成你這裡的一位新角色（跟上傳的人沒有任何連結）。
 * 上傳我的角色：選角色 → 看公開內容（哪些公開、哪些一定不公開）→ 編輯介紹 → 勾選三項聲明 → 送審（審核中只有自己看得到）。
 * 我的上傳：審核中／已上架／未通過（附原因）／已下架，可以編輯（回到審核中）、收回、重新上架、刪除。
 *
 * 資料層：char-lib.js（Supabase）；公開版、分級、文字檢查：char-card.js；畫面骨架與共用的抽屜：hub-ui.js 給的 WarmthLibrary 掛勾（以前是 library.js，2026-12 換成角色搜尋）。
 * 後端還沒開通（資料表不存在）就照實說「社群角色庫還沒開通」，不放假資料；官方角色照常可以用。
 */
(function () {
  'use strict';
  var W = window.WOS;
  function LB() { return window.WarmthLibrary || {}; }
  function L() { return window.WarmthCharLib || null; }
  function K() { return window.WarmthCard || null; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function chars(t) { return Array.from(String(t == null ? '' : t)); }
  function clip(t, n) { var c = chars(String(t == null ? '' : t).trim()); return c.length > n ? c.slice(0, n).join('') : c.join(''); }
  function toast(m) { if (LB().toast) LB().toast(m); }
  function onCommunity() { var S = LB().S; return !!(S && S.cat === 'community'); }
  function paint() {
    if (!onCommunity() || !LB().render) return;
    var a = document.activeElement, isQ = a && a.id === 'lbq', pos = isQ ? a.selectionStart : 0, v = LB().view, top = v ? v.scrollTop : 0;
    LB().render();
    if (v) v.scrollTop = top;
    if (isQ) { var q = document.getElementById('lbq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { /* 略過 */ } } }
    paintImgs();
  }
  function fmtDate(t) { var d = new Date(t); return isNaN(d) ? '' : (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }

  var P = {
    back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    chat: '<path d="M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>', up: '<path d="M12 16V5M7 10l5-5 5 5M5 19h14"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    shield: '<path d="M12 3l7 3v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/><path d="M9 12l2 2 4-4"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'
  };
  function ic(k, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + P[k] + '</svg>'; }

  // ---------- 分類 ----------
  function cats() { return (K() && K().CATS) || [{ k: 'urban', zh: '現代都市', c: '#9FC4FF' }, { k: 'ancient', zh: '古風', c: '#E3C69A' }, { k: 'fantasy', zh: '幻想', c: '#C7B3F5' }, { k: 'scifi', zh: '科幻', c: '#7FE3E0' }]; }
  function catOf(k) { var cs = cats(); for (var i = 0; i < cs.length; i++) if (cs[i].k === k) return cs[i]; return cs[0]; }
  var SORTS = [['new', '最新'], ['adds', '最多人認識'], ['likes', '最多喜歡']];

  // ---------- 狀態 ----------
  var C = {
    view: 'browse', sort: 'new', cat: '', q: '', qT: null, seq: 0,
    st: 'idle', msg: '', items: [], more: false, loadingMore: false,
    signed: null, liked: {}, met: {}, metLoaded: false,
    mine: null, mineSt: 'idle', mineMsg: '', up: null, cur: null, busy: false
  };

  // ---------- 圖片：頁內後端的 /uploads/ 要經外殼讀 ----------
  var media = {};
  function hostFetch(u, o) { try { if (W && W.host && W.host.fetch) return W.host.fetch(u, o); } catch (e) { /* 略過 */ } return fetch(u, o); }
  function imgURL(u) {
    u = String(u || '');
    if (!u) return '';
    if (/^data:image\//.test(u) || /^https:\/\//.test(u)) return u;
    if (!/^\/uploads\//.test(u)) return u.charAt(0) === '/' ? '..' + u : u;
    var e = media[u];
    if (e) return e.url;
    media[u] = { url: '' };
    Promise.resolve(hostFetch(u)).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); })
      .then(function (b) { media[u] = { url: URL.createObjectURL(b) }; paintImgs(); }, function () { media[u] = { url: '', err: true }; });
    return '';
  }
  function paintImgs() {
    var els = document.querySelectorAll('#lbroot [data-lc-img]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], u = imgURL(el.getAttribute('data-lc-img'));
      if (u && el.getAttribute('src') !== u) { el.setAttribute('src', u); el.hidden = false; var m = el.nextElementSibling; if (m && m.classList.contains('lc-mono')) m.hidden = true; }
    }
  }
  function mono(name) { var c = chars(String(name || '').trim()); return esc(c.length ? c[0] : '✦'); }
  /** 頭像：有圖就是圖，沒有就是名字的第一個字（cls：放在哪裡的樣式） */
  function face(src, name, cls) {
    var u = imgURL(src);
    var lazy = src && /^\/uploads\//.test(src);   // 頁內後端的圖要等外殼讀回來；小圖（data:）直接放
    return '<span class="lc-face ' + (cls || '') + '"><img alt="" ' + (lazy ? 'data-lc-img="' + esc(src) + '"' : '') + (u ? ' src="' + esc(u) + '"' : ' hidden') + '><span class="lc-mono"' + (u ? ' hidden' : '') + '>' + mono(name) + '</span></span>';
  }

  // ---------- 載入 ----------
  /** more：接著載下一頁；quiet：畫面上的先留著，新的回來再換（從背景回來時用） */
  function load(more, quiet) {
    var lib = L();
    if (!lib) { C.st = 'offline'; C.msg = '社群角色庫沒有載入，重新打開角色庫再試一次'; paint(); return; }
    var seq = ++C.seq;
    if (more) C.loadingMore = true; else if (!quiet || C.st !== 'ready') { C.st = 'loading'; C.items = []; C.more = false; }
    paint();
    lib.list({ q: C.q, cat: C.cat, sort: C.sort, limit: 24, offset: more ? C.items.length : 0 }).then(function (r) {
      if (seq !== C.seq) return;
      C.loadingMore = false;
      if (r.code !== 'ready') { C.st = r.code || 'error'; C.msg = r.msg || ''; }
      else { C.st = 'ready'; C.items = more ? C.items.concat(r.items) : r.items; C.more = r.more; }
      paint();
    });
  }
  function loadSide() {
    var lib = L(), id=owner();
    if (!lib) return;
    lib.signedIn().then(function (on) {
      if (owner()!==id || W?.isCurrentProfile?.()===false) return;
      C.signed = on; paint();
      if (!on) return;
      lib.liked().then(function (ids) { if (!sameOwner(id)) return; C.liked = {}; ids.forEach(function (id) { C.liked[id] = true; }); paint(); });
      if (!C.mine) loadMine(true);
    });
    loadMet();
  }
  // 已經認識過哪些社群角色：頁內後端只留角色設定的白名單欄位（communitySource 存不進去），
  // 所以「社群角色 id → 你這裡的角色 id」另外記在這台（localStorage，每個身分各自一份），載入時再對一次角色還在不在
  var MET_KEY = 'warmth.library.community.met';
  function metStore(m) {
    try { if (m) localStorage.setItem(MET_KEY, JSON.stringify(m)); else return JSON.parse(localStorage.getItem(MET_KEY) || '{}') || {}; } catch (e) { return {}; }
    return m;
  }
  function copied(chId) { var m = metStore(); for (var k in m) if (m[k] && m[k].ch === chId) return true; return false; }
  var metRead=0, mineRead=0, mineRequest;
  function loadMet() {
    if (!W || !W.live || !W.api) return Promise.resolve();
    var seq=++metRead, id=owner();
    return W.api('/api/characters?view=library').then(function (rows) {
      if (seq!==metRead || id!==owner() || W.isCurrentProfile?.()===false) return;
      // 舊版殼層或不完整回應不能清掉本機的來源對照表。
      if (!Array.isArray(rows) || !rows.every(function (row) { return row && typeof row.id==='string' && typeof row.conv==='string'; })) return;
      var have = Object.create(null), saved = metStore(), keep = Object.create(null);
      rows.forEach(function (row) {
        have[row.id]=row;
        if (row.source && !saved[row.source]) saved[row.source]={ch:row.id,v:row.version};
      });
      C.met = Object.create(null); C.have = have;
      Object.keys(saved).forEach(function (rid) {
        var m = saved[rid]; if (!m || !have[m.ch]) return;
        keep[rid] = { ch: m.ch, v: m.v || 1 };
        C.met[rid] = { ch: m.ch, conv: have[m.ch].conv, v: m.v || 1 };
      });
      metStore(keep);
      C.metLoaded = true; paint();
    }, function () { if (seq===metRead && id===owner()) C.metLoaded = true; });
  }
  function loadMine(quiet) {
    var lib = L(), id = owner();
    if (!lib) { C.mineSt = 'offline'; C.mineMsg = '社群角色庫沒有載入'; paint(); return Promise.resolve([]); }
    if (!quiet) { C.mineSt = 'loading'; paint(); }
    if (mineRequest && mineRequest.id===id) return mineRequest.promise;
    var seq=++mineRead;
    function current() { return seq===mineRead && owner()===id && W?.isCurrentProfile?.()!==false; }
    var promise=lib.mine().then(function (rows) {
      if (!current()) return [];
      C.mine = rows; C.mineSt = 'ready'; paint(); return rows;
    }, function (e) {
      if (!current()) return [];
      C.mineSt = e.code || 'error'; C.mineMsg = e.message; if (e.code === 'login') C.signed = false; paint(); return [];
    }).finally(function () { if (seq===mineRead) mineRequest=null; });
    mineRequest={id:id,promise:promise};
    return promise;
  }
  function query(q) {
    clearTimeout(C.qT);
    C.qT = setTimeout(function () { var v = String(q || '').trim(); if (v === C.q) return; C.q = v; load(false); }, 350);
  }

  // ---------- 頁首、篩選、清單 ----------
  function hero() {
    return '<section class="lb-hero lc-hero"><h1>大家做的角色。</h1><p>玩家自己做、自己上傳的角色，每一位都先經過營運審核才會出現在這裡。認識 TA，會在你這裡建一位新的角色——跟上傳的人、TA 原本的聊天都沒有關係。</p></section>';
  }
  function browseHtml() {
    var h = '';
    var closed = C.st === 'not_ready';
    if (!closed) {
      h += '<div class="lc-bar"><button class="lc-act pri" data-a="lc-up">' + ic('up') + '上傳我的角色</button><button class="lc-act" data-a="lc-mine">' + ic('list') + '我的上傳' + mineBadge() + '</button></div>';
      h += '<div class="lc-filter"><nav class="lc-sub" aria-label="社群分類"><button class="lc-pill' + (!C.cat ? ' on' : '') + '" data-a="lc-cat" data-v="">全部</button>' +
        cats().map(function (c) { return '<button class="lc-pill' + (C.cat === c.k ? ' on' : '') + '" style="--c:' + c.c + '" data-a="lc-cat" data-v="' + c.k + '">' + esc(c.zh) + '</button>'; }).join('') + '</nav>' +
        '<div class="lc-sort" role="radiogroup" aria-label="排序">' + SORTS.map(function (s) { return '<button role="radio" aria-checked="' + (C.sort === s[0]) + '" class="' + (C.sort === s[0] ? 'on' : '') + '" data-a="lc-sort" data-v="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</div></div>';
    }
    if (C.st === 'idle' || (C.st === 'loading' && !C.items.length)) return h + '<p class="lb-empty">讀取社群角色…</p>';
    if (closed) return h + note('社群角色庫還沒開通', '伺服器上還沒建好社群角色庫需要的資料表，所以這裡暫時是空的——不是沒有人上傳。開通之後就能瀏覽、上傳玩家做的角色；官方角色照常可以認識，上面其他分類都能用。', '');
    if (C.st !== 'ready') return h + note('連不上社群角色庫', C.msg || '等一下再試。官方角色不受影響。', '<button class="lb-btn" data-a="lc-retry">再試一次</button>');
    var sec = '<div class="lb-sec"><h2>' + (C.q ? '搜尋「' + esc(C.q) + '」' : C.cat ? esc(catOf(C.cat).zh) : '社群角色') + '</h2><small>' + C.items.length + (C.more ? '+' : '') + ' 位</small></div>';
    if (!C.items.length) {
      return h + sec + (C.q || C.cat ? '<p class="lb-empty">沒有符合的社群角色。換個關鍵字或分類看看。</p>'
        : note('還沒有通過審核的社群角色', '做好的角色可以按「上傳我的角色」分享給大家；審核通過就會出現在這裡。', ''));
    }
    h += sec + '<div class="lb-grid">' + C.items.map(cardHtml).join('') + '</div>';
    if (C.more) h += '<button class="lb-make lc-moreb" data-a="lc-more"' + (C.loadingMore ? ' disabled' : '') + '><span><b>' + (C.loadingMore ? '讀取中…' : '再看更多') + '</b></span></button>';
    h += '<p class="lc-foot-note">' + ic('shield') + '社群角色由玩家上傳、經過營運審核；覺得哪一位有問題，打開 TA 的檔案就能檢舉。</p>';
    return h;
  }
  function mineBadge() {
    if (!C.mine || !C.mine.length) return '';
    var p = C.mine.filter(function (r) { return r.status === 'pending' && r.visibility === 'public'; }).length, bad = C.mine.filter(function (r) { return r.status === 'rejected' || r.status === 'hidden'; }).length;
    return bad ? '<i class="lc-dot bad">' + bad + '</i>' : p ? '<i class="lc-dot">' + p + '</i>' : '';
  }
  function note(title, body, act) { return '<div class="lc-note"><b>' + esc(title) + '</b><p>' + esc(body) + '</p>' + (act || '') + '</div>'; }
  function credit(row) { return row.author_name ? esc(row.author_name) : '匿名'; }
  function cardHtml(r) {
    var k = catOf(r.category), met = !!C.met[r.id];
    var meta = [r.occupation, r.age ? r.age + ' 歲' : ''].filter(Boolean).join('・');
    return '<button class="lb-card lc-card" style="--c:' + k.c + '" data-a="lc-open" data-id="' + esc(r.id) + '"><span class="pic">' + face(r.avatar, r.name, 'sq') +
      '<span class="cat">' + esc(k.zh) + '</span>' + (met ? '<span class="met">已認識</span>' : '') + (r.fan ? '<span class="lc-fan">二創</span>' : '') + '</span>' +
      '<span class="tx"><b>' + esc(r.name) + '</b><span class="oc">' + esc(meta || '　') + '</span><span class="lc-by">作者・' + credit(r) + '</span>' +
      '<span class="lc-stat"><span class="' + (C.liked[r.id] ? 'on' : '') + '">' + ic('heart') + (r.likes || 0) + '</span><span>' + ic('chat') + (r.adds || 0) + ' 人認識</span></span></span></button>';
  }

  // ---------- 角色檔案（也拿來當上傳的預覽） ----------
  function blk(zh, body) { return '<section class="lb-blk"><h3>' + esc(zh) + '</h3>' + body + '</section>'; }
  function para(t) { return '<p>' + esc(t) + '</p>'; }
  function pills(a, cls) { return '<div class="lb-pills' + (cls ? ' ' + cls : '') + '">' + a.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>'; }
  /** row：資料庫那一筆（或上傳預覽組出來的）；opt.preview：上傳預覽（秘密全文、沒有統計） */
  function profileBody(row, opt) {
    opt = opt || {};
    var card = row.card || {}, d = card.data || {}, k = catOf(row.category), sp = d.speech || {};
    var she = d.gender === '女' ? '她' : d.gender === '男' ? '他' : 'TA';
    var bd = /^(\d{2})-(\d{2})$/.exec(d.birthday || '');
    var meta = [d.age ? d.age + (/[歲岁]/.test(d.age) ? '' : ' 歲') : '', d.gender, bd ? (+bd[1]) + ' 月 ' + (+bd[2]) + ' 日生' : '', d.zodiac].filter(Boolean).join('　');
    var h = '<div class="lb-cover lc-cover" style="--c:' + k.c + '">' + (opt.preview ? '' : '<button class="lb-ic x" data-a="close" aria-label="關閉">' + ic('close') + '</button>') +
      face(row.avatar, row.name, 'big') + '<span class="w">社群・' + esc(k.zh) + (d.district ? '<br>' + esc(d.district) : '') + '</span></div>';
    h += '<div class="lb-name" style="--c:' + k.c + '"><h2>' + esc(row.name || card.name) + '</h2><div class="m">' + esc(d.occupation || '') + (meta ? '<br>' + esc(meta) : '') + '</div>' + (d.tagline ? '<q>' + esc(d.tagline) + '</q>' : '') + '</div>';
    var chips = [];
    if (row.fan) chips.push('<span class="lc-chip fan">二創' + (row.fan_note ? '・' + esc(row.fan_note) : '') + '</span>');
    if (row.family || d.familyLock) chips.push('<span class="lc-chip">親情線</span>');
    chips.push('<span class="lc-chip by">作者・' + credit(row) + '</span>');
    if (!opt.preview) chips.push('<span class="lc-chip">' + ic('heart') + (row.likes || 0) + ' 喜歡・' + (row.adds || 0) + ' 人認識</span>');
    h += '<div class="lc-chips">' + chips.join('') + '</div>';
    if (row.intro) h += blk('簡介', para(row.intro));
    if (row.tags && row.tags.length) h += blk('標籤', pills(row.tags));
    if (row.creator_note) h += blk('創作說明', para(row.creator_note));
    if (d.relation || row.family || d.familyLock) h += blk('你們的關係', (d.relation ? para(d.relation) : '') + (row.family || d.familyLock ? '<p class="lb-kin">親情線：' + she + '永遠是家人，不會發展成戀愛關係，認識之後也改不了。</p>' : ''));
    if (d.persona) h += blk('個性', para(d.persona));
    if (d.appearance) h += blk('外貌', para(d.appearance));
    if (d.personality) {
      var Pn = d.personality, rows = [['理性', Pn.rational], ['幽默', Pn.humor], ['同理', Pn.empathy], ['黏人', Pn.clingy], ['直率', Pn.candor]].filter(function (x) { return x[1] != null; });
      if (rows.length) h += blk('性格傾向', '<div class="lb-bars" style="--c:' + k.c + '">' + rows.map(function (x) { return '<span>' + x[0] + '</span><i style="--v:' + (+x[1] || 0) + '%"></i>'; }).join('') + '</div>');
    }
    if (d.likes && d.likes.length) h += blk('喜歡', pills(d.likes));
    if (d.dislikes && d.dislikes.length) h += blk('不喜歡', pills(d.dislikes, 'no'));
    if (d.landmines && d.landmines.length) h += blk('雷點', pills(d.landmines, 'no'));
    if (d.neverDo && d.neverDo.length) h += blk(she + '絕不會做的事', pills(d.neverDo, 'no'));
    var sv = [];
    if (sp.catchphrases && sp.catchphrases.length) sv.push(pills(sp.catchphrases.map(function (x) { return '「' + x + '」'; })));
    if (sp.notes) sv.push(para(sp.notes));
    if (sp.callUser) sv.push('<p class="lb-kin">' + she + '會叫你「' + esc(sp.callUser) + '」</p>');
    if (sv.length) h += blk('說話的樣子', sv.join(''));
    if (d.opening) h += blk(she + '會先傳來', '<div class="lb-bub">' + esc(d.opening) + '</div>');
    if (d.circle && d.circle.length) h += blk('身邊的人', '<div class="lb-circle">' + d.circle.map(function (p) { return '<div class="lb-person"><span class="ph">' + mono(p.name) + '</span><span><b>' + esc(p.name) + '</b><small>' + esc(p.role || '') + (p.personaLine ? '・' + esc(p.personaLine) : '') + '</small></span></div>'; }).join('') + '</div>');
    if (d.background) h += blk('背景', para(d.background));
    if (d.secrets && d.secrets.length) h += blk('秘密', opt.preview ? d.secrets.map(function (s) { return para('・' + s.text); }).join('') + '<p class="lb-kin">秘密會放在角色卡裡，認識 ' + she + ' 之後聊著聊著才會說出來。</p>' : '<p class="lb-kin">' + she + '有 ' + d.secrets.length + ' 個還沒說出口的秘密，認識之後慢慢會知道。</p>');
    if (d.systemExtra) h += blk('詳細設定', '<details class="lc-more"' + (opt.preview ? ' open' : '') + '><summary>世界觀、對話範例與規則</summary><p>' + esc(d.systemExtra) + '</p></details>');
    if (d.routine) h += blk('作息', para('起床 ' + d.routine.wake + '・上班 ' + d.routine.work + '・午餐 ' + d.routine.lunch + '・下班 ' + d.routine.off + '・睡覺 ' + d.routine.sleep));
    return h;
  }
  function isMine(id) { return !!(C.mine && C.mine.some(function (r) { return r.id === id; })); }
  function footHtml(row) {
    var k = catOf(row.category), met = C.met[row.id], liked = !!C.liked[row.id], own = isMine(row.id);
    return '<div class="lb-foot lc-sfoot" style="--c:' + k.c + '">' +
      '<button class="lb-btn lc-like' + (liked ? ' on' : '') + '" data-a="lc-like" aria-pressed="' + liked + '" aria-label="喜歡">' + ic('heart') + '<span>' + (row.likes || 0) + '</span></button>' +
      '<button class="lb-btn pri" data-a="' + (met ? 'lc-chat' : 'lc-add') + '">' + ic('chat') + (met ? '去聊天' : '認識 ' + esc(row.name)) + '</button>' +
      (own ? '' : '<button class="lb-btn lc-flag" data-a="lc-report" aria-label="檢舉這個角色">' + ic('flag') + '</button>') + '</div>';
  }
  function openRow(id, from) {
    var row = (from || C.items).filter(function (x) { return x.id === id; })[0]; if (!row) return;
    C.cur = row;
    var show = function (r) {
      if (C.cur !== row && C.cur !== r) return;
      C.cur = r;
      var metR = C.met[r.id];
      var body = profileBody(r, {}) + (r.status && r.status !== 'approved' ? '<p class="lc-small lc-pad">' + ic('lock') + '這一筆還沒上架，只有你看得到。</p>' : '') +
        // 已經認識的：你手機上那一份可以自己改（改的不會影響角色庫上的這一份）
        (metR && metR.ch ? '<div class="lc-pad lc-csetbox"><button class="lb-btn" data-a="lc-cset" data-id="' + esc(metR.ch) + '">角色設定</button><p class="lc-small">改的是你手機上的這一份，角色庫上的這一份不會變。</p></div>' : '') +
        '<p class="lc-small lc-pad">' + ic('shield') + '這是玩家上傳、經過營運審核的角色，內容由上傳者提供。' + (isMine(r.id) ? '' : '<button class="lc-link" data-a="lc-report">檢舉這個角色</button>') + '</p>';
      LB().sheet(body, r.status && r.status !== 'approved' ? '' : footHtml(r), r.name + ' 的檔案');
      paintImgs();
    };
    if (row.card) { show(row); return; }
    LB().sheet('<div class="lc-loading">讀取 ' + esc(row.name) + ' 的檔案…</div>', '', row.name);
    L().get(id).then(function (full) {
      if (!full) { LB().close(); toast('這個角色已經不在角色庫了'); return; }
      Object.assign(row, full); show(row);
    }, function (e) { LB().close(); toast(e && e.message ? e.message : '讀不到這個角色'); });
  }
  function refreshFoot() {
    var r = C.cur, f = document.querySelector('#lbsheet .lc-sfoot');
    if (r && f) { f.outerHTML = footHtml(r); }
  }

  // ---------- 認識 TA ----------
  function dataBlob(u) {
    var m = /^data:([^;]+);base64,(.*)$/.exec(u); if (!m) return null;
    var bin = atob(m[2]), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    var B = Blob; try { if (window.top && window.top.Blob) B = window.top.Blob; } catch (e) { B = Blob; }
    return new B([a], { type: m[1] });
  }
  // 頭像存進你這台的資料（/uploads/），存不了就直接用小圖
  function keepAvatar(src) {
    if (!src) return Promise.resolve(null);
    var b = dataBlob(src); if (!b) return Promise.resolve(src);
    var FD = FormData; try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', b, /webp/.test(b.type) ? 'avatar.webp' : 'avatar.jpg');
    return Promise.resolve(hostFetch('/api/upload', { method: 'POST', body: fd })).then(function (r) { return r.json(); }).then(function (d) { return d && d.url ? d.url : src; }, function () { return src; });
  }
  // 先到「認識之前」那一步（hub-ui.js 的 preAdd，WarmthLibrary.preAdd）：可以改開場白、TA 怎麼叫你，再真的建立
  function addRow(btn) {
    var r = C.cur; if (!r || C.busy) return;
    if (!W || !W.live || !W.api) { toast('要在 WARMTH OS 裡打開角色庫才能認識 TA'); return; }
    if (!K()) { toast('角色卡工具沒有載入，重新打開角色庫再試'); return; }
    var pv = K().importBody(r);
    if (!LB().preAdd) { addGo(btn, r, null); return; }
    LB().preAdd({ name: r.name, opening: (pv.data && pv.data.opening) || '', back: function () { openRow(r.id); } }, function (ed, b2) { addGo(b2, r, ed); });
  }
  function addGo(btn, r, ed) {
    if (C.busy) return;
    C.busy = true; btn.disabled = true; btn.lastChild.textContent = '正在打招呼…';
    var body = K().importBody(r);
    if (ed && ed.changed) { body.data.opening = ed.opening; delete body.data.nativeOpening; }
    if (ed && ed.callUser) body.data.speech = Object.assign({}, body.data.speech, { callUser: ed.callUser });
    keepAvatar(body.avatar).then(function (av) {
      body.avatar = av;
      return W.api('/api/characters', { body: body });
    }).then(function (res) {
      var ch = res && res.character, conv = res && res.conversationId;
      if (!ch || !ch.id) throw new Error('沒有認識成功');
      C.met[r.id] = { ch: ch.id, conv: conv || '', v: r.version || 1 };
      var ms = metStore(); ms[r.id] = { ch: ch.id, v: r.version || 1 }; metStore(ms);
      return L().added(r.id).then(function (n) {
        if (typeof n === 'number') { r.adds = n; C.items.forEach(function (x) { if (x.id === r.id) x.adds = n; }); }
        C.busy = false; toast('認識了 ' + r.name + (body.data.opening ? '，TA 已經傳訊息給你了' : '，去跟 TA 說第一句話吧')); if (ed) openRow(r.id); else paint();
        setTimeout(function () { if (conv) LB().goChat(conv); else W.go('Main.dc.html'); }, 700);
      });
    }).catch(function (e) {
      C.busy = false; btn.disabled = false; btn.lastChild.textContent = '再試一次';
      toast(e && e.message ? e.message : '沒有認識成功');
    });
  }
  function chatRow() {
    var r = C.cur, m = r && C.met[r.id]; if (!m) return;
    if (m.conv) { LB().goChat(m.conv); return; }
    W.api('/api/characters/' + encodeURIComponent(m.ch) + '/home?view=conversation').then(function (x) { if (x && x.conversationId) LB().goChat(x.conversationId); else W.go('Main.dc.html'); }, function () { W.go('Main.dc.html'); });
  }
  function likeRow(btn) {
    var r = C.cur; if (!r) return;
    if (C.signed === false) { toast('登入餘溫帳號才能按喜歡（我的 → 帳號與安全）'); return; }
    var on = !C.liked[r.id];
    btn.disabled = true;
    L().like(r.id, on).then(function (x) {
      C.liked[r.id] = !!(x && x.liked);
      if (x && typeof x.likes === 'number') { r.likes = x.likes; C.items.forEach(function (it) { if (it.id === r.id) it.likes = x.likes; }); }
      refreshFoot(); paint();
    }, function (e) { btn.disabled = false; if (e.code === 'login') C.signed = false; toast(e.code === 'login' ? '登入餘溫帳號才能按喜歡（我的 → 帳號與安全）' : e.message); });
  }

  // ---------- 檢舉 ----------
  function openReport() {
    var r = C.cur; if (!r) return;
    if (C.signed === false) { toast('登入餘溫帳號才能檢舉（我的 → 帳號與安全）'); return; }
    var kinds = (K() && K().REPORTS) || [['other', '其他']];
    var h = '<div class="lc-form lc-pad"><h3 class="lc-h">檢舉「' + esc(r.name) + '」</h3><p class="lc-p">選一個最接近的原因。營運會看過角色的內容再決定。</p>' +
      '<div class="lc-radios" role="radiogroup">' + kinds.map(function (x, i) { return '<label class="lc-radio"><input type="radio" name="lcrk" value="' + esc(x[0]) + '"' + (i === 0 ? ' checked' : '') + '><span>' + esc(x[1]) + '</span></label>'; }).join('') + '</div>' +
      '<label class="lc-field"><span>補充說明（選填）</span><textarea id="lcrr" maxlength="300" rows="3" placeholder="哪裡有問題？例如是哪一段設定"></textarea></label>' +
      '<p class="lc-small">' + ic('shield') + '同一個角色收到 3 位不同玩家的檢舉，會先自動下架、等營運複查；確認沒問題會重新上架。同一個角色你只能檢舉一次。</p></div>';
    var foot = '<div class="lb-foot"><button class="lb-btn" data-a="lc-report-back">返回</button><button class="lb-btn pri" data-a="lc-report-send">送出檢舉</button></div>';
    LB().sheet(h, foot, '檢舉 ' + r.name);
  }
  function sendReport(btn) {
    var r = C.cur; if (!r) return;
    var k = document.querySelector('#lbsheet input[name="lcrk"]:checked'), t = document.getElementById('lcrr');
    btn.disabled = true;
    L().report(r.id, k ? k.value : 'other', t ? t.value : '').then(function () {
      LB().close(); toast('收到了，謝謝你。營運會盡快處理');
    }, function (e) {
      btn.disabled = false;
      if (e.code === 'dup') { LB().close(); toast(e.message); return; }
      toast(e.code === 'login' ? '登入餘溫帳號才能檢舉（我的 → 帳號與安全）' : e.code === 'denied' ? '這個角色現在不能檢舉（可能是你自己的，或已經下架）' : e.message);
    });
  }

  // ---------- 我的上傳 ----------
  var ST = {
    pending: ['審核中', 'wait', '戀愛向、像未成年或二創的角色要等營運看過；通過之前只有你看得到。'],
    approved: ['已上架', 'ok', '大家都看得到。'],
    rejected: ['未通過', 'bad', ''],
    hidden: ['已下架', 'hid', '']
  };
  function stOf(r) {
    if (r.visibility === 'private') return ['已下架', 'off', '你收回了，現在只有你看得到。按「重新上架」' + (r.status === 'approved' ? '就會再出現在社群。' : '會繼續審核。')];
    var s = ST[r.status] || ST.pending;
    if (r.status === 'hidden') return [s[0], s[1], r.hidden_by === 'reports' ? '收到多位玩家的檢舉，先暫時下架，等營運複查。' : '營運下架了這個角色。修改內容後可以重新送審。'];
    if (r.status === 'rejected') return [s[0], s[1], '修改後可以重新送審。'];
    return s;
  }
  function mineHtml() {
    var h = '<section class="lb-hero lc-hero sm"><p>你上傳的角色都在這裡。一般的角色送出就上架；戀愛向、像未成年、二創的要等營運看過，審核中的只有你看得到。</p></section>';
    if (C.signed === false || C.mineSt === 'login') return h + note('要登入餘溫帳號', '登入雲端帳號之後才能上傳角色、看自己的上傳（我的 → 帳號與安全）。瀏覽社群角色不用登入。', '');
    if (C.mineSt === 'not_ready' || C.st === 'not_ready') return h + note('社群角色庫還沒開通', '伺服器上還沒建好社群角色庫需要的資料表，開通之後才能上傳。官方角色照常可以認識。', '');
    if (C.mineSt === 'loading' || C.mineSt === 'idle' || !C.mine) {
      if (C.mineSt !== 'loading' && C.mineSt !== 'idle') return h + note('讀不到你的上傳', C.mineMsg || '等一下再試。', '<button class="lb-btn" data-a="lc-mine-retry">再試一次</button>');
      return h + '<p class="lb-empty">讀取中…</p>';
    }
    if (!C.mine.length) return h + note('你還沒有上傳過角色', '把自己做的角色分享給大家：選一位、確認公開內容、勾選聲明，審核通過就會上架。', '<button class="lb-btn pri" data-a="lc-up">' + ic('up') + '上傳我的角色</button>');
    h += '<div class="lc-mine">' + C.mine.map(function (r) {
      var s = stOf(r), why = r.reject_reason ? '<div class="lc-why"><b>' + (r.status === 'hidden' ? '下架原因' : '沒有通過的原因') + '</b>' + esc(r.reject_reason) + '</div>' : '';
      return '<article class="lc-item" data-id="' + esc(r.id) + '"><div class="lc-irow">' + face(r.avatar, r.name, 'sm') + '<div class="lc-iname"><b>' + esc(r.name) + '</b><small>第 ' + (r.version || 1) + ' 版・' + fmtDate(r.updated_at || r.created_at) + (r.status === 'approved' ? '・' + (r.likes || 0) + ' 喜歡・' + (r.adds || 0) + ' 人認識' : '') + '</small></div><span class="lc-st ' + s[1] + '">' + s[0] + '</span></div>' +
        '<p class="lc-ihint">' + esc(s[2]) + '</p>' + why +
        '<div class="lc-iact"><button data-a="lc-view" data-id="' + esc(r.id) + '">' + ic('eye') + '看看</button><button data-a="lc-edit" data-id="' + esc(r.id) + '">編輯</button>' +
        (r.source_id && C.have && C.have[r.source_id] ? '<button data-a="lc-cset" data-id="' + esc(r.source_id) + '">角色設定</button>' : '') +
        (r.visibility === 'private' ? '<button data-a="lc-repub" data-id="' + esc(r.id) + '">重新上架</button>' : '<button data-a="lc-unpub" data-id="' + esc(r.id) + '">收回</button>') +
        '<button class="del" data-a="lc-del" data-id="' + esc(r.id) + '">刪除</button></div></article>';
    }).join('') + '</div>';
    h += '<button class="lb-make" data-a="lc-up"><span class="o">' + ic('plus') + '</span><span><b>再上傳一位</b><small>每天最多 10 位、一個帳號最多 30 位</small></span></button>';
    return h;
  }
  function mineRow(id) { return (C.mine || []).filter(function (r) { return r.id === id; })[0]; }
  function setVis(id, v, btn) {
    btn.disabled = true;
    L().setVisibility(id, v).then(function () { toast(v === 'private' ? '收回了：現在只有你看得到' : '重新上架了'); return loadMine(true); }).then(function () { load(false); }, function (e) { btn.disabled = false; toast(e.message); });
  }
  function askDelete(id) {
    var r = mineRow(id); if (!r) return;
    var h = '<div class="lc-form lc-pad"><h3 class="lc-h">刪除「' + esc(r.name) + '」？</h3><p class="lc-p">從社群角色庫刪掉這一筆，連同喜歡和認識人數。已經認識 TA 的玩家，那邊的角色不會不見（那是他們自己的一份）。你自己的角色和聊天也不受影響。</p></div>';
    LB().sheet(h, '<div class="lb-foot"><button class="lb-btn" data-a="close">先不要</button><button class="lb-btn pri lc-danger" data-a="lc-del-yes" data-id="' + esc(id) + '">刪除</button></div>', '刪除 ' + r.name);
  }
  function doDelete(id, btn) {
    btn.disabled = true;
    L().remove(id).then(function () { LB().close(); toast('刪掉了'); C.mine = (C.mine || []).filter(function (r) { return r.id !== id; }); paint(); load(false); }, function (e) { btn.disabled = false; toast(e.message); });
  }

  // ---------- 上傳我的角色 ----------
  var STEPS = [['pick', '選角色'], ['preview', '公開內容'], ['edit', '介紹'], ['declare', '聲明與送出']];
  function stepIdx(s) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i][0] === s) return i; return 0; }
  function owner() { return L()?.account()?.id || ''; }
  function sameOwner(id) { return !!id && owner()===id && W?.isCurrentProfile?.()!==false; }
  function nick() { var a = L() && L().account(); return clip((a && (a.nick || a.login)) || '', 20).replace(/@.*$/, ''); }
  function startUpload(from) {
    C.view = 'upload';
    C.up = { step: 'pick', from: from || 'browse', list: null, st: 'loading', msg: '', id: '', ch: null, rate: null, pc: null, callUser: false, meta: null, decl: { own: false, avatar: false, real: false }, avatar: '', avSt: 'idle', avMsg: '', noAvatar: false, editId: '', editRow: null, err: '', sending: false, names: null, owner: owner() };
    paint();
    var lib = L(), U = C.up;
    if (!lib) { C.up.st = 'offline'; C.up.msg = '社群角色庫沒有載入'; paint(); return; }
    lib.signedIn().then(function (on) {
      if (C.up!==U) return;
      C.signed = on;
      if (!on || !sameOwner(U.owner)) { C.up.st = 'login'; paint(); return; }
      if (!W || !W.live || !W.api) { C.up.st = 'offline'; C.up.msg = '要在 WARMTH OS 裡打開角色庫才能上傳'; paint(); return; }
      return Promise.all([W.api('/api/characters'), C.mine ? Promise.resolve(C.mine) : loadMine(true)]).then(function (r) {
        if (C.up!==U) return;
        if (!sameOwner(U.owner)) throw Error('帳號已切換，請重新開啟角色庫');
        if (C.mineSt === 'not_ready') { C.up.st = 'not_ready'; paint(); return; }
        C.up.list = (Array.isArray(r[0]) ? r[0] : []).filter(function (ch) { return ch && ch.kind !== 'official' && ch.kind !== 'npc'; });
        C.up.st = 'ready'; paint();
      });
    }).catch(function (e) { if (C.up!==U) return; C.up.st = 'error'; C.up.msg = e && e.message ? e.message : '讀不到你的角色'; paint(); });
  }
  function userNames() {
    return W.api('/api/home/summary?view=names').then(function (b) {
      if (!b || !b.user || W.isCurrentProfile?.()===false) throw Error('無法核對姓名，請重新開啟後再試');
      return [b.user.name,b.user.nickname,nick()].filter(Boolean);
    }, function () { throw Error('讀不到個人資料，暫時無法建立公開版'); });
  }
  function relTrack(ch, rel) {
    if (rel && rel.enabled && (rel.track === 'romance' || rel.track === 'bond')) return rel.track;
    var d = (ch && ch.data) || {};
    return d.rating && d.rating.track ? d.rating.track : '';
  }
  /** 選好角色（或要修改的那一筆）：分級、產生公開版，進到「公開內容」 */
  function choose(ch, row) {
    var U = C.up, cardK = K();
    if (!cardK) { toast('角色卡工具沒有載入'); return; }
    U.busy = true; paint();
    var relP = row && !ch.__local ? Promise.resolve(null) : W.api('/api/characters/' + encodeURIComponent(ch.id) + '/relationship').catch(function () { return null; });
    Promise.all([relP, userNames()]).then(function (x) {
      U.busy = false;
      if (C.up!==U || !sameOwner(U.owner)) return;
      var el = elig(ch);
      if (!el.ok) { U.step = 'refused'; U.refuse = { title: '這位角色不能上傳', msg: el.msg }; paint(); return; }
      var tr = row && !ch.__local ? (row.romance ? 'romance' : 'bond') : relTrack(ch, x[0]);
      var rt = cardK.rate(ch, tr);
      U.id = ch.id; U.ch = ch; U.rate = rt; U.names = x[1];
      if (!rt.ok) { U.step = 'refused'; U.refuse = { title: rt.code === 'adult' ? '公開角色庫是全年齡的' : '這樣的設定不能上傳', msg: rt.msg }; paint(); return; }
      U.callUser = !!(row && row.card && row.card.data && row.card.data.speech && row.card.data.speech.callUser);
      rebuild();
      var d = U.pc.card.data || {};   // 預設的簡介、標籤從公開版拿（你的名字已經換成「你」），不從原始設定拿
      U.meta = row ? {
        intro: row.intro || '', tags: (row.tags || []).join('、'), category: row.category || 'urban', fan: !!row.fan, fanNote: row.fan_note || '', note: row.creator_note || '',
        credit: row.author_name ? 'nick' : 'anon', nick: row.author_name || nick()
      } : {
        intro: clip(d.tagline || (d.persona || '').split(/\n/)[0] || '', 200), tags: [].concat((d.tags && d.tags.core) || [], (d.likes || []).slice(0, 2)).slice(0, 5).join('、'),
        category: cardK.guessCategory(ch), fan: false, fanNote: '', note: '', credit: 'nick', nick: nick()
      };
      U.decl = { own: false, avatar: false, real: false };
      U.step = 'preview';
      U.avatar = ''; U.avSt = 'idle'; U.noAvatar = false;
      prepAvatar(row && !ch.__local ? row.avatar : ch.avatar);
      paint();
      var v = LB().view; if (v) v.scrollTop = 0;
    }, function (e) { U.busy = false; toast(e && e.message ? e.message : '讀不到這位角色'); paint(); });
  }
  function elig(ch) {
    if (ch && copied(ch.id)) return { ok: false, code: 'copy', msg: '這是從社群角色庫認識的角色，不是你做的，不能再上傳' };
    return K() ? K().eligible(ch) : { ok: true };
  }
  function rebuild() { var U = C.up; U.pc = K().publicCard(U.ch, { userNames: U.names, includeCallUser: U.callUser }); }
  function prepAvatar(src) {
    var U = C.up, ch = U.ch;
    if (!src) { U.avSt = 'none'; U.avatar = ''; return; }
    if (/^data:image\/(webp|jpeg|png);base64,/.test(src) && src.length <= 150000) { U.avatar = src; U.avSt = 'ok'; return; }
    U.avSt = 'busy';
    var fetcher = function (u) { return /^\/uploads\//.test(u) ? hostFetch(u) : fetch(/^\//.test(u) ? '..' + u : u); };
    K().shrinkAvatar(src, fetcher).then(function (out) { if (C.up !== U || U.ch!==ch || !sameOwner(U.owner)) return; U.avatar = out; U.avSt = 'ok'; paint(); },
      function (e) { if (C.up !== U || U.ch!==ch || !sameOwner(U.owner)) return; U.avatar = ''; U.avSt = 'fail'; U.avMsg = e && e.message ? e.message : '頭像讀不出來'; paint(); });
  }
  function startEdit(id) {
    var row = mineRow(id); if (!row) return;
    startUpload('mine');
    var U = C.up;
    U.editId = row.id; U.editRow = row;
    var go = function () {
      if (C.up !== U || U.st !== 'ready') { if (C.up === U && U.st === 'loading') setTimeout(go, 120); return; }
      var local = (U.list || []).filter(function (ch) { return ch.id === row.source_id; })[0];
      if (local) { local.__local = true; choose(local, row); return; }
      var card = row.card || {};
      if (!card.data) { U.step = 'refused'; U.refuse = { title: '找不到這一筆的角色資料', msg: '這是改版前上傳的角色，也找不到你這裡原本的那位角色。請從「上傳我的角色」重新選 TA 上傳，再把這一筆刪掉。' }; paint(); return; }
      choose({ id: row.source_id || row.id, name: row.name, kind: 'custom', data: JSON.parse(JSON.stringify(card.data)), avatar: row.avatar }, row);
    };
    go();
  }
  function tagsOf(s) {
    var seen = {};
    return String(s || '').split(/[\s,，、#＃]+/).map(function (t) { return clip(t, 12); }).filter(function (t) { if (!t || seen[t]) return false; seen[t] = 1; return true; }).slice(0, 8);
  }
  function previewRow() {
    var U = C.up, m = U.meta, rt = U.rate;
    return {
      id: U.editId || '', name: U.pc.card.name, card: U.pc.card, intro: clip(m.intro, 200), tags: tagsOf(m.tags), category: m.category, fan: m.fan, fan_note: m.fan ? clip(m.fanNote, 80) : '',
      creator_note: clip(m.note, 300), author_name: m.credit === 'anon' ? '' : clip(m.nick, 20), avatar: U.noAvatar ? '' : U.avatar, romance: rt.track === 'romance', family: !!rt.family
    };
  }
  function problems() {
    var U = C.up, m = U.meta, out = [];
    var pr = previewRow();
    var hits = K().checkText(pr.card, { intro: pr.intro, tags: pr.tags, note: pr.creator_note, fanNote: pr.fan_note, credit: pr.author_name });
    hits.forEach(function (x) { out.push({ label: x.label, why: x.why, mine: /^(intro|tagsMeta|note|fanNote|credit)$/.test(x.field) }); });
    if (!chars(m.intro.trim()).length) out.push({ label: '簡介', why: '寫一兩句介紹 TA', mine: true });
    if (m.fan && chars(m.fanNote.trim()).length < 2) out.push({ label: '二創來源', why: '二創角色要寫原作與角色出處', mine: true });
    if (m.credit === 'nick' && !m.nick.trim()) out.push({ label: '署名', why: '寫一個暱稱，或改成匿名', mine: true });
    if (U.avSt === 'busy') out.push({ label: '頭像', why: '還在壓縮，等一下下', mine: true });
    return out;
  }
  function stepsHtml(cur) {
    var i0 = stepIdx(cur);
    return '<ol class="lc-steps">' + STEPS.map(function (s, i) { return '<li class="' + (i < i0 ? 'done' : i === i0 ? 'on' : '') + '"><i>' + (i + 1) + '</i>' + s[1] + '</li>'; }).join('') + '</ol>';
  }
  function navHtml(prev, next, nextAct, disabled) {
    return '<div class="lc-navbar">' + (prev ? '<button class="lb-btn" data-a="lc-prev">' + prev + '</button>' : '') + '<button class="lb-btn pri" data-a="' + nextAct + '"' + (disabled ? ' disabled' : '') + '>' + next + '</button></div>';
  }
  function uploadHtml() {
    var U = C.up; if (!U) return '';
    if (U.st === 'login') return note('要登入餘溫帳號才能上傳', '登入雲端帳號之後才能把角色分享到社群（我的 → 帳號與安全）。瀏覽、認識社群角色不用登入。', '');
    if (U.st === 'not_ready') return note('社群角色庫還沒開通', '伺服器上還沒建好社群角色庫需要的資料表，開通之後才能上傳。', '');
    if (U.st === 'offline' || U.st === 'error') return note('現在沒辦法上傳', U.msg || '等一下再試。', '');
    if (U.st === 'loading' || !U.list) return '<p class="lb-empty">讀取你的角色…</p>';
    if (U.step === 'refused') return '<div class="lc-up">' + note(U.refuse.title, U.refuse.msg, '<button class="lb-btn" data-a="lc-prev">' + (U.editId ? '返回' : '換一位') + '</button>') + '</div>';
    var h = '<div class="lc-up">' + (U.editId ? '<p class="lc-p lc-pad">修改「' + esc(U.editRow.name) + '」的公開內容。一般的角色送出就更新；戀愛向、像未成年、二創的要等營運看過，這段時間社群裡會先收起來。</p>' : stepsHtml(U.step));
    if (U.step === 'pick') h += pickHtml();
    else if (U.step === 'preview') h += previewHtml();
    else if (U.step === 'edit') h += editHtml();
    else if (U.step === 'declare') h += declareHtml();
    return h + '</div>';
  }
  function pickHtml() {
    var U = C.up, mine = C.mine || [];
    var h = '<div class="lc-box rules"><h4>' + ic('shield') + '上傳之前</h4><ul>' +
      '<li>只上傳你自己做的、或你有權分享的角色；二創（同人）可以，但要標明出處。</li>' +
      '<li>角色庫是全年齡的，沒有成人專區：露骨、成人的內容不能上傳。</li>' +
      '<li>戀愛向的角色要滿 18 歲，而且看起來不像未成年；親情線的角色永遠是家人。</li>' +
      '<li>不能冒充真實存在的人；頭像要是你有權使用的圖片。</li>' +
      '<li>你們的聊天、記憶、關係進度、錢包、手機和日記都不會上傳。</li></ul></div>';
    if (U.busy) h += '<p class="lb-empty">檢查這位角色…</p>';
    if (!U.list.length) return h + note('你還沒有自己的角色', '先到「角色創建」做一位，再回來上傳。', '<button class="lb-btn pri" data-a="create">做一位角色</button>');
    h += '<div class="lb-sec"><h2>選一位角色</h2><small>' + U.list.length + ' 位</small></div><div class="lc-pick">' + U.list.map(function (ch) {
      var el = elig(ch), d = ch.data || {}, up = mine.filter(function (r) { return r.source_id === ch.id; })[0];
      var sub = [d.occupation, d.age ? d.age + (/[歲岁]/.test(d.age) ? '' : ' 歲') : ''].filter(Boolean).join('・');
      var tag = !el.ok ? '<i class="no">' + esc(el.msg) + '</i>' : up ? '<i class="up">已經上傳過：' + esc(stOf(up)[0]) + '，選了就是修改那一筆</i>' : '';
      return '<button class="lc-row" data-a="lc-pick" data-id="' + esc(ch.id) + '"' + (!el.ok || U.busy ? ' disabled' : '') + '>' + face(ch.avatar, ch.name, 'sm') + '<span><b>' + esc(ch.name) + '</b><small>' + esc(sub || '　') + '</small>' + tag + '</span></button>';
    }).join('') + '</div>';
    return h;
  }
  function previewHtml() {
    var U = C.up, pc = U.pc, sp = (U.ch.data && U.ch.data.speech) || {};
    var shown = ['名字', '頭像', '簡介', '標籤', '分類'].concat(pc.kept.filter(function (x) { return x !== '親情線' && x !== '養成模式'; })).filter(function (x, i, a) { return a.indexOf(x) === i; });
    var h = '<div class="lc-box ok"><h4>' + ic('eye') + '會公開</h4>' + pills(shown) + '</div>';
    h += '<div class="lc-box no"><h4>' + ic('lock') + '不會公開</h4><ul>' + pc.always.concat(pc.removed).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      (pc.scrubbed ? '<p class="lc-small">設定裡提到你名字的地方（' + pc.scrubbed + ' 處）已經換成「你」。</p>' : '') +
      (U.rate.track === 'romance' ? '<p class="lc-small">TA 是戀愛向（' + U.rate.age + ' 歲）：認識的人也要符合年齡設定才會走戀愛線。</p>' : U.rate.family ? '<p class="lc-small">TA 是親情線：認識的人那邊也永遠是家人。</p>' : '') + '</div>';
    if (String(sp.callUser || '').trim()) h += '<label class="lc-check"><input type="checkbox" data-k="callUser"' + (U.callUser ? ' checked' : '') + '><span>也公開 TA 怎麼叫你（「' + esc(sp.callUser) + '」）<small>不勾的話，TA 會叫認識 TA 的人「你」或對方自己的名字</small></span></label>';
    h += '<div class="lb-sec"><h2>別人會看到的樣子</h2><small>只有這些</small></div><div class="lc-frame">' + profileBody(previewRow(), { preview: true }) + '</div>';
    return h + navHtml(U.editId ? '' : '上一步', '下一步：介紹', 'lc-next');
  }
  function editHtml() {
    var U = C.up, m = U.meta;
    var avTxt = U.noAvatar ? '不放頭像，大家看到的是名字的第一個字。' : U.avSt === 'busy' ? '正在壓縮成小圖…' : U.avSt === 'ok' ? '已壓縮成 256 像素的小圖（約 ' + Math.ceil(U.avatar.length * 0.75 / 1024) + ' KB）。' : U.avSt === 'fail' ? (U.avMsg || '頭像讀不出來') + '：這次就不放頭像。' : 'TA 沒有頭像，大家看到的是名字的第一個字。';
    var h = '<div class="lc-form">';
    h += '<div class="lc-avrow">' + face(U.noAvatar ? '' : U.avatar, U.pc.card.name, 'md') + '<div><b>頭像</b><small>' + esc(avTxt) + '</small>' + (U.avSt === 'ok' ? '<label class="lc-check sm"><input type="checkbox" data-k="noAvatar"' + (U.noAvatar ? ' checked' : '') + '><span>不放頭像</span></label>' : '') + '</div></div>';
    h += '<label class="lc-field"><span>簡介<i data-cnt="intro">' + chars(m.intro).length + '/200</i></span><textarea data-f="intro" maxlength="200" rows="3" placeholder="一兩句話介紹 TA，會顯示在卡片和檔案最上面">' + esc(m.intro) + '</textarea></label>';
    h += '<label class="lc-field"><span>標籤<i>最多 8 個，用空格或頓號分開</i></span><input data-f="tags" maxlength="120" value="' + esc(m.tags) + '" placeholder="例如：溫柔 咖啡 夜貓子"></label>';
    h += '<div class="lc-field"><span>分類</span><div class="lc-seg">' + cats().map(function (c) { return '<button style="--c:' + c.c + '" class="' + (m.category === c.k ? 'on' : '') + '" data-a="lc-setcat" data-v="' + c.k + '" aria-pressed="' + (m.category === c.k) + '">' + esc(c.zh) + '</button>'; }).join('') + '</div></div>';
    h += '<label class="lc-check"><input type="checkbox" data-k="fan"' + (m.fan ? ' checked' : '') + '><span>這是二創（同人）角色<small>角色來自別的作品：會標上「二創」，並寫出原作</small></span></label>';
    if (m.fan) h += '<label class="lc-field"><span>原作與角色出處<i>必填</i></span><input data-f="fanNote" maxlength="80" value="' + esc(m.fanNote) + '" placeholder="例如：《某部作品》裡的某某"></label>';
    h += '<label class="lc-field"><span>創作說明<i>選填・' + chars(m.note).length + '/300</i></span><textarea data-f="note" maxlength="300" rows="3" placeholder="想對認識 TA 的人說的話：靈感、玩法建議">' + esc(m.note) + '</textarea></label>';
    h += '<div class="lc-field"><span>署名</span><div class="lc-seg"><button class="' + (m.credit === 'nick' ? 'on' : '') + '" data-a="lc-credit" data-v="nick">用暱稱</button><button class="' + (m.credit === 'anon' ? 'on' : '') + '" data-a="lc-credit" data-v="anon">匿名</button></div>' +
      (m.credit === 'nick' ? '<input data-f="nick" maxlength="20" value="' + esc(m.nick) + '" placeholder="大家會看到的名字">' : '<small class="lc-small">大家只會看到「匿名」。你的帳號不會公開。</small>') + '</div>';
    h += '</div>';
    return h + navHtml('上一步', '下一步：聲明', 'lc-next');
  }
  function declareHtml() {
    var U = C.up, d = U.decl, pb = problems(), ok = d.own && d.avatar && d.real && !pb.length;
    var h = '<div class="lc-form"><div class="lc-box"><h4>' + ic('shield') + '送出前，請確認</h4>' +
      '<label class="lc-check big"><input type="checkbox" data-k="d_own"' + (d.own ? ' checked' : '') + '><span>這是我創作或有權分享的角色</span></label>' +
      '<label class="lc-check big"><input type="checkbox" data-k="d_avatar"' + (d.avatar ? ' checked' : '') + '><span>頭像是我有權使用的圖片<small>沒有放頭像也請勾選</small></span></label>' +
      '<label class="lc-check big"><input type="checkbox" data-k="d_real"' + (d.real ? ' checked' : '') + '><span>角色不是在冒充真實存在的人</span></label></div>';
    if (pb.length) {
      var fromChar = pb.some(function (x) { return !x.mine; });
      h += '<div class="lc-box bad"><h4>這些地方要先改</h4><ul>' + pb.map(function (x) { return '<li><b>' + esc(x.label) + '</b>：' + esc(x.why) + '</li>'; }).join('') + '</ul>' +
        (fromChar ? '<p class="lc-small">名字、個性、背景這些來自角色本身的設定：到聊天裡 TA 的資料頁改好，再回來上傳。</p>' : '') +
        (pb.some(function (x) { return x.mine; }) ? '<button class="lb-btn" data-a="lc-goto-edit">回去改介紹</button>' : '') + '</div>';
    }
    h += '<ul class="lc-rules"><li>一般的角色送出就自動上架，大家馬上看得到。</li><li>戀愛向、看起來像未成年、二創的角色，要等營運看過才上架（審核中只有你看得到）；沒有通過會寫原因，改好可以重新送出。</li><li>上架後修改內容，同樣規則再檢查一次；你隨時可以收回或刪除。</li><li>收到 3 位玩家檢舉會先自動下架，等營運複查。</li></ul>';
    if (U.err) h += '<p class="lc-err">' + esc(U.err) + '</p>';
    h += '</div>';
    return h + navHtml('上一步', U.sending ? '送出中…' : U.editId ? '送出修改' : '送出審核', 'lc-submit', !ok || U.sending);
  }
  function submit() {
    var U = C.up; if (!U || U.sending) return;
    var pr = previewRow(), rt = U.rate, d = U.decl;
    if (problems().length || !(d.own && d.avatar && d.real)) { paint(); return; }
    var row = {
      author_name: pr.author_name, name: pr.name, age: rt.age, gender: clip((U.pc.card.data || {}).gender, 20), occupation: clip((U.pc.card.data || {}).occupation, 60),
      tags: pr.tags, intro: pr.intro, avatar: pr.avatar || '', romance: rt.track === 'romance', card: pr.card, category: pr.category,
      fan: !!pr.fan, fan_note: pr.fan_note, creator_note: pr.creator_note,
      rating: { v: 1, track: rt.track, band: rt.band, minorLike: !!rt.minorLike, family: !!rt.family }, family: !!rt.family,
      decl_own: true, decl_avatar: true, decl_real: true, source_id: U.ch.__local || !U.editId ? U.ch.id : ''
    };
    U.sending = true; U.err = ''; paint();
    var editId = U.editId || null;
    userNames().then(function (names) {
      if (C.up!==U || U.step!=='declare' || !sameOwner(U.owner) || JSON.stringify(names)!==JSON.stringify(U.names))
        throw Error('姓名、帳號或步驟已變更，請重新預覽公開內容');
      if (!(d.own && d.avatar && d.real)) throw Error('請重新確認三項聲明');
      return L().submit(row, editId);
    }).then(function (res) {
      if (C.up!==U || !sameOwner(U.owner)) return;
      var from = U.from, live = res && res.status === 'approved';
      ++mineRead; mineRequest=null;
      C.up = null; C.view = 'mine'; C.mine = null; C.mineSt = 'loading';
      // 一般的角色會自動通過（20261224 遷移）；戀愛向、像未成年、二創才停在審核中
      toast(live ? (from === 'mine' || U.editId ? '修改好了，社群裡已經是新的這一版' : '上架了！大家在「社群」看得到 TA 了') : (from === 'mine' || U.editId ? '送出修改了：這一位要等營運看過才會更新' : '送出了！這一位要等營運看過才會上架'));
      paint(); loadMine(); load(false);
    }, function (e) {
      if (C.up!==U) return;
      U.sending = false; U.err = e && e.message ? e.message : '沒有送出成功'; paint();
    });
  }

  // ---------- 點擊 ----------
  function click(a, b) {
    var id = b.getAttribute('data-id'), U = C.up;
    switch (a) {
      case 'lc-cat': C.cat = b.getAttribute('data-v') || ''; load(false); break;
      case 'lc-sort': C.sort = b.getAttribute('data-v') || 'new'; load(false); break;
      case 'lc-retry': load(false); loadSide(); break;
      case 'lc-more': load(true); break;
      case 'lc-open': openRow(id); break;
      case 'lc-add': addRow(b); break;
      case 'lc-chat': chatRow(); break;
      case 'lc-cset': if (id && LB().openCharSet) LB().openCharSet(id); break;
      case 'lc-like': likeRow(b); break;
      case 'lc-report': openReport(); break;
      case 'lc-report-back': if (C.cur) openRow(C.cur.id, [C.cur]); break;
      case 'lc-report-send': sendReport(b); break;
      case 'lc-up': LB().close(); startUpload(C.view === 'mine' ? 'mine' : 'browse'); break;
      case 'lc-mine': C.view = 'mine'; if (!C.mine) loadMine(); paint(); break;
      case 'lc-mine-retry': loadMine(); break;
      case 'lc-view': { var r = mineRow(id); if (r) openRow(id, C.mine); break; }
      case 'lc-edit': startEdit(id); break;
      case 'lc-unpub': setVis(id, 'private', b); break;
      case 'lc-repub': setVis(id, 'public', b); break;
      case 'lc-del': askDelete(id); break;
      case 'lc-del-yes': doDelete(id, b); break;
      case 'lc-pick': {
        if (!U || U.busy || U.sending) break;
        var ch = U && (U.list || []).filter(function (x) { return x.id === id; })[0]; if (!ch) break;
        var up = (C.mine || []).filter(function (r) { return r.source_id === ch.id; })[0];
        ch.__local = true;
        if (up) { U.editId = up.id; U.editRow = up; }
        choose(ch, up || null); break;
      }
      case 'lc-next': if (U) { U.step = U.step === 'preview' ? 'edit' : 'declare'; paint(); if (LB().view) LB().view.scrollTop = 0; } break;
      case 'lc-prev': back(); paint(); break;
      case 'lc-goto-edit': if (U) { U.step = 'edit'; paint(); } break;
      case 'lc-setcat': if (U) { U.meta.category = b.getAttribute('data-v'); paint(); } break;
      case 'lc-credit': if (U) { U.meta.credit = b.getAttribute('data-v'); paint(); } break;
      case 'lc-submit': submit(); break;
      default: return false;
    }
    return true;
  }
  function back() {
    if (C.view === 'browse') return false;
    var U = C.up;
    if (C.view === 'upload' && U) {
      if (U.step === 'declare') { U.step = 'edit'; return true; }
      if (U.step === 'edit') { U.step = 'preview'; return true; }
      if ((U.step === 'preview' || U.step === 'refused') && !U.editId) { U.step = 'pick'; return true; }
      if (U.step === 'preview' && U.editId && U.from !== 'mine') { U.step = 'pick'; U.editId = ''; U.editRow = null; return true; }
      C.view = U.from === 'mine' ? 'mine' : 'browse'; C.up = null; return true;
    }
    C.view = 'browse'; return true;
  }
  // 文字欄位：直接改狀態，不重畫（游標不會跳）；勾選框：改完重畫
  document.addEventListener('input', function (e) {
    var t = e.target, f = t && t.getAttribute && t.getAttribute('data-f'), U = C.up;
    if (!f || !U || !U.meta || !t.closest('#lbview')) return;
    U.meta[f] = t.value;
    var cnt = document.querySelector('#lbview [data-cnt="' + f + '"]'); if (cnt) cnt.textContent = chars(t.value).length + '/200';
  });
  document.addEventListener('change', function (e) {
    var t = e.target, k = t && t.getAttribute && t.getAttribute('data-k'), U = C.up;
    if (!k || !U || !t.closest('#lbview')) return;
    if (k === 'callUser') { U.callUser = t.checked; rebuild(); }
    else if (k === 'noAvatar') U.noAvatar = t.checked;
    else if (k === 'fan') U.meta.fan = t.checked;
    else if (k === 'd_own') U.decl.own = t.checked;
    else if (k === 'd_avatar') U.decl.avatar = t.checked;
    else if (k === 'd_real') U.decl.real = t.checked;
    paint();
  });

  // 外殼把關掉的角色庫留在背景（再打開很快）：回到前景時重新讀一次（可能換了帳號、有新的審核結果）
  function invalidatePrivate() {
    ++mineRead; ++metRead; mineRequest=null;
    C.mine=null; C.mineSt='idle'; C.mineMsg=''; C.up=null; C.cur=null;
    C.view='browse'; C.signed=null; C.liked={}; C.met={}; C.metLoaded=false; C.have=null;
    if (LB().close) LB().close();
    paint();
  }
  document.addEventListener('yw:owner-leaving', invalidatePrivate);
  window.addEventListener('wos:unpark', function () {
    if (!started) return;
    if (W?.isCurrentProfile?.()===false) { invalidatePrivate(); return; }
    if (C.up && !sameOwner(C.up.owner)) invalidatePrivate();
    C.signed = null; C.liked = {};
    if (C.view !== 'mine') C.mine = null;   // 可能換了帳號：我的上傳、喜歡都重讀
    loadSide();
    if (C.view === 'mine') loadMine(true);
    if (C.view === 'browse') load(false, true);
  });

  // ---------- 掛進 WarmthLibrary（角色搜尋 hub-ui.js 提供） ----------
  var started = false;
  var API = {
    count: function () { return C.st === 'ready' && !C.q && !C.cat ? C.items.length + (C.more ? '+' : '') : null; },
    sub: function () { return C.view !== 'browse'; },
    title: function () { return C.view === 'mine' ? '我的上傳' : C.up && C.up.editId ? '修改公開內容' : '上傳我的角色'; },
    hero: hero,
    html: function () { var h = C.view === 'mine' ? mineHtml() : C.view === 'upload' ? uploadHtml() : browseHtml(); setTimeout(paintImgs, 0); return h; },
    enter: function (fresh, want) {
      var sq = String((LB().S && LB().S.q) || '').trim();   // 從官方分類切過來時，搜尋框裡的字一起帶過來
      if (sq !== C.q) { C.q = sq; if (started) load(false); }
      if (!started || C.st === 'idle') { started = true; load(false); loadSide(); }
      if (want === 'mine') { C.view = 'mine'; if (!C.mine) loadMine(); }
      else if (want === 'upload') startUpload('browse');
      else if (fresh) C.view = 'browse';
    },
    query: query, click: click, back: back,
    state: C
  };
  window.WarmthLibrary = Object.assign(window.WarmthLibrary || {}, { community: API });
})();
