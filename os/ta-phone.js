/* TA 的手機（os/TaPhone.html）
   從聊天室的資料卡「看 TA 的手機」進來（網址 ?c=角色 id，或 sessionStorage「warmth.taphone.char」）。
   把角色手機畫成一支小手機：鎖定畫面 → 桌面（時間、TA 現在在做什麼、App）→ 各個 App。
   資料全部來自頁內的後端（index.app.js）：
     GET  /api/characters/:id/phone          時間、電量、桌布、隱私上鎖、App 清單（開／鎖＋解鎖提示）、日程、備忘錄、搜尋紀錄；
                                             src／why：每一塊是 AI 寫的，還是這次沒接上 AI（範本不給畫面）；ai：現在有沒有接上 AI；retry：今天還能重試幾次
     GET  /api/characters/:id/phone/extras   聊天記錄、軌跡、錢包、互相開放手機（開放的才有內容；一樣帶 src／why）
     GET  /api/characters/:id/phone/album    相冊：生圖服務畫的照片、TA 在聊天傳的照片、最近 30 天手機裡 AI 寫的文字照片（分頁）
     GET  /api/characters/:id/phone/music    音樂：今天的歌單、最近常聽、分享過、一起聽過
     POST /api/characters/:id/phone/retry    「重試」：只重寫還是範本的那一塊；每位角色每天 3 次，AI 寫好的不會被蓋掉
     POST /api/characters/:id/phone/open     打開某個 App（後端記一筆「你看了」）
     POST /api/characters/:id/phone/mutual   互相開放手機（關係到了才能開）
     POST /api/characters/:id/photos/take    請 TA 拍一張（要先在「AI 設定」填生圖服務；跟相簿 os/album.js 同一條路）
     POST /api/characters/:id/privacy/request  手機（或日記）上鎖時向 TA 申請查看；TA 答不答應看關係與心情。
                                             有接上 AI 才有 TA 自己說的話（reply）；沒有的話只有一行系統通知（notice），不替 TA 說話
     GET  /api/characters/:id/diary(?date=)、POST …/diary/answer  日記（沒解鎖的那天要答一題）
   標示：AI 寫的標「AI 生成」；照你們真的聊過、真的發生的紀錄整理的標「依資料整理」。沒接上 AI 時的範本不當成 TA 的內容：
   照實說原因，給「重試」和「去設定 AI」兩個真的按鈕。
   上鎖、親密度解鎖都照後端；養成模式關掉（資料卡的開關）＝不用等關係解鎖，但 TA 設了「要先問過」，還是要先問 TA。這裡不自己放寬任何規則。
   音樂沒有「和 TA 一起聽」按鈕：一起聽要從聊天室開（os/Music.dc.html 的邀請只認得三位示範角色，接到這裡會是假的按鈕）。 */
(function () {
  'use strict';
  var W = window.WOS || null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $('#tpview'), toastEl = $('#tptoast'), titleEl = $('#tptitle'), subEl = $('#tpsub');
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function api(path, opts) { return W && W.api ? W.api(path, opts) : Promise.reject(new Error('請從 WARMTH OS 主畫面打開')); }
  function safeImg(u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ''; }
  var toastT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }

  // ---------- 圖示（App 的 SVG） ----------
  var IC = {
    schedule: 'M5 5.5h14v14H5zM5 9.5h14M9 3.5v4M15 3.5v4M8.5 13h3M8.5 16h6',
    memo: 'M6 3.5h9l3 3v14H6zM15 3.5v3h3M9 10h6M9 13.5h6M9 17h4',
    search: 'M10.5 4.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 15l4.5 4.5',
    music: 'M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM9 18V6.5l11-2V16',
    diary: 'M6 3.5h11a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6zM9 3.5v17M12 8h3.5M12 11h3.5',
    chatlog: 'M4.5 5.5h15v10h-8l-4 3.5v-3.5h-3z',
    photos: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8',
    track: 'M12 20.5s-6-5.4-6-10a6 6 0 0 1 12 0c0 4.6-6 10-6 10zM12 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
    wallet: 'M4 7.5h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4zM4 7.5l11-3v3M16 13.5h.01',
    pet: 'M12 12c3 0 5 3.4 5 5.4S15 20 12 20s-5-.6-5-2.6S9 12 12 12zM7 9.5a1.6 1.6 0 1 1 0-.01M17 9.5a1.6 1.6 0 1 1 0-.01',
    lock: 'M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
    back: 'M15 5l-7 7 7 7',
    play: 'M8 5.5v13l10.5-6.5z',
    pause: 'M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z',
    batt: 'M3.5 8h15v8h-15zM20.5 10.5v3',
    sig: 'M5 17v-2M9 17v-5M13 17V9M17 17V6',
    info: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 11v5.5M12 7.8v.01',
    cam: 'M4.5 8h3.2l1.6-2.5h5.4L16.3 8h3.2v11h-15zM12 10.5a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z'
  };
  function svg(k, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC[k] + '"/></svg>'; }

  // ---------- 狀態 ----------
  var cid = '', ch = null, P = null, X = null, xBusy = false, err = '', app = '', sub = null;
  var ask = { busy: false, reply: '', notice: '', target: '' }, hint = '', mBusy = false;
  var D = null;    // 日記：{ list, err, date, res, busy, ans }
  var AL = null;   // 相冊：{ items, next, busy, loaded, err, bad, canTake, take, conv, gate, tk }
  var MU = null;   // 音樂：{ r, err, tab }
  var RB = '';     // 正在「重試」的那一塊（block＋日期），同一塊不會同時送兩次
  var AIOK = null, RT = null;   // 現在有沒有接上 AI、今天還能重試幾次：每次讀到後端的回應就更新
  var song = { id: '', audio: null, note: {}, url: {} };
  var tick = 0;

  function readId() {
    var q = '';
    try { q = new URLSearchParams(location.search).get('c') || ''; } catch (e) { q = ''; }
    if (!q) { try { q = sessionStorage.getItem('warmth.taphone.char') || ''; } catch (e) { q = ''; } }
    return q;
  }
  function name() { return (P && P.character && P.character.name) || (ch && ch.name) || 'TA'; }
  function growOn() { return !(ch && ch.data && ch.data.growth && ch.data.growth.enabled === false); }
  function seen(r) { if (r && typeof r.ai === 'boolean') AIOK = r.ai; if (r && r.retry && typeof r.retry.left === 'number') RT = r.retry; return r; }
  function cpath(tail) { return '/api/characters/' + encodeURIComponent(cid) + (tail || ''); }

  function load() {
    err = ''; P = null; X = null; app = ''; sub = null; D = null; AL = null; MU = null; RB = ''; ask.reply = ''; ask.notice = ''; hint = '';
    stopSong();
    paint();
    if (!cid) { pick(); return; }
    try { sessionStorage.setItem('warmth.taphone.char', cid); } catch (e) { /* 略過 */ }
    api(cpath()).then(function (c) { ch = c; paint(); }, function () { /* 只用來看養成模式，拿不到就算了 */ });
    api(cpath('/phone')).then(function (r) {
      P = seen(r); paint();
      if (r && r.privacy && !r.privacy.locked) loadExtras();
    }, function (e) { err = (e && e.status === 404) ? '找不到這位角色' : ((e && e.message) || '打不開'); paint(); });
  }
  function loadExtras() {
    if (xBusy) return;
    xBusy = true;
    api(cpath('/phone/extras')).then(function (r) { X = seen(r); }, function () { X = X || { failed: true }; }).then(function () { xBusy = false; paint(); });
  }

  // ---------- 換角色 ----------
  function pick() {
    view.innerHTML = '<p class="tp-loading" role="status">讀取角色…</p>';
    titleEl.textContent = 'TA 的手機'; subEl.textContent = '';
    api('/api/characters').then(function (list) {
      list = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.kind !== 'npc'; });
      if (!list.length) { view.innerHTML = '<div class="tp-empty"><b>還沒有角色</b><p>先在聊天裡認識一位角色，才看得到 TA 的手機。</p></div>'; return; }
      view.innerHTML = '<div class="tp-pick"><h2>要看誰的手機？</h2><ul>' + list.map(function (c) {
        var a = safeImg(c.avatar);
        return '<li><button type="button" data-a="choose" data-id="' + esc(c.id) + '"><span class="tp-av">' + (a ? '<img alt="" src="' + esc(a) + '">' : esc(Array.from(c.name || 'T').slice(-1)[0])) + '</span><b>' + esc(c.name) + '</b>' + svg('back', 'chev') + '</button></li>';
      }).join('') + '</ul></div>';
    }, function (e) { view.innerHTML = '<div class="tp-empty"><b>讀不到角色</b><p>' + esc((e && e.message) || '') + '</p></div>'; });
  }

  // ---------- 畫面 ----------
  function paint() {
    titleEl.textContent = P ? name() + ' 的手機' : 'TA 的手機';
    subEl.textContent = P ? (P.privacy && P.privacy.locked ? '上鎖中' : app ? appLabel(app) : '桌面') : '';
    var wp = wall(P && P.wallpaper);
    var html = '<div class="tp-dev"><div class="tp-scr wp-' + wp + (P && !P.privacy.locked && app ? ' in-app' : '') + '">' +
      '<div class="tp-sb"><span>' + esc(P ? P.clock : '--:--') + '</span><i class="tp-isl" aria-hidden="true"></i><span class="tp-bt">' + svg('sig') + (P ? '<em>' + esc(P.battery) + '%</em>' + battery(P.battery) : '') + '</span></div>' +
      '<div class="tp-body" id="tpbody">' + body() + '</div>' +
      (P && !P.privacy.locked ? '<button type="button" class="tp-homebar" data-a="home" aria-label="回到桌面"><i></i></button>' : '<div class="tp-homebar" aria-hidden="true"><i></i></div>') +
      '</div></div>' + below();
    var sc = $('#tpbody'), top = sc && sc.getAttribute('data-k') === key() ? sc.scrollTop : 0;
    view.innerHTML = html;
    var nb = $('#tpbody');
    if (nb) { nb.setAttribute('data-k', key()); if (top) nb.scrollTop = top; }
    if (app === 'photos') lazyUp(nb);
  }
  // 桌布：後端依角色挑一個名字；認得的有自己的顏色，不認得的照名字分到六組備用色
  var WP = { dawn: 1, dusk: 1, ocean: 1, sunset: 1, sea: 1, mint: 1, peach: 1, night: 1, lilac: 1, sand: 1, rose: 1, forest: 1, ink: 1 };
  function wall(n) {
    n = String(n || '').replace(/[^\w-]/g, '');
    if (!n) return 'ink';
    if (WP[n]) return n;
    var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    return 'h' + (h % 6);
  }
  function pg(n) { n = String(n || ''); return WP[n] && n !== 'forest' && n !== 'ink' ? n : 'default'; }   // 相冊照片的底色（後端的名字跟桌布同一組）
  function key() { return app + ':' + (sub == null ? '' : sub); }
  function battery(v) {
    var w = Math.max(1, Math.min(13, Math.round((Number(v) || 0) / 100 * 13)));
    return '<svg class="batt' + (v <= 20 ? ' low' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC.batt + '"/><rect x="5" y="9.5" width="' + w + '" height="5" rx="1"/></svg>';
  }
  function appLabel(id) { var a = P && P.apps ? P.apps.filter(function (x) { return x.id === id; })[0] : null; return a ? a.label : ''; }

  function body() {
    if (err) return '<div class="tp-center"><p>打不開 ' + esc(name()) + ' 的手機。</p><p class="tp-sub">' + esc(err) + '</p><button type="button" class="tp-pbtn" data-a="retry">再試一次</button></div>';
    if (!P) return '<div class="tp-center tp-sub">開機中…</div>';
    if (P.privacy && P.privacy.locked) return lockScreen('phone');
    if (!app) return desk();
    return '<div class="tp-app app-' + esc(app) + '"><div class="tp-ah"><button type="button" class="tp-aback" data-a="' + (sub != null ? 'up' : 'home') + '">' + svg('back') + (sub != null ? '返回' : '桌面') + '</button><h2>' + svg(app in IC ? app : 'memo', 'ai') + esc(appLabel(app)) + '</h2></div>' + appBody() + '</div>';
  }
  function cool() { var s = P && P.privacy; var u = ask.coolUntil || (s && s.cooldownUntil) || 0; return u ? Math.max(0, Math.ceil((u - Date.now()) / 1000)) : 0; }
  // TA 答應／不答應：接上 AI 時是 TA 自己說的話（加引號）；沒接上 AI 只有一行系統通知（不加引號，不當成 TA 說的）
  function askOut(target) {
    if (ask.target !== target) return '';
    return (ask.reply ? '<p class="tp-reply">「' + esc(ask.reply) + '」</p>' : '') + (ask.notice ? '<p class="tp-notice" role="status">' + svg('info') + '<span>' + esc(ask.notice) + '</span></p>' : '');
  }
  function lockScreen(target) {
    var c = cool(), d = String(P.date || '').replace(/-/g, '/');
    return '<div class="tp-lock">' + svg('lock', 'lk') + '<div class="tp-day">' + esc(d) + '</div><div class="tp-big">' + esc(P.clock) + '</div>' +
      '<p>這是 ' + esc(name()) + ' 的' + (target === 'diary' ? '日記' : '手機') + '，要先問過 TA。</p>' + askOut(target) +
      '<button type="button" class="tp-pbtn" data-a="ask" data-t="' + target + '"' + (ask.busy || c > 0 ? ' disabled' : '') + '>' + (ask.busy ? esc(name()) + ' 在想…' : c > 0 ? c + ' 秒後可以再問' : '向 TA 申請查看') + '</button>' +
      '<p class="tp-sub">TA 答不答應，看你們的關係和 TA 現在的心情；結果也會記在聊天裡。</p></div>';
  }
  function desk() {
    var now = (P.schedule || []).filter(function (s) { return s.now; })[0];
    var apps = (P.apps || []).filter(function (a) { return a.state !== 'soon'; });
    return '<div class="tp-desk"><div class="tp-wid"><div><b class="tp-big">' + esc(P.clock) + '</b><span class="tp-day">' + esc(String(P.date || '').replace(/-/g, '/')) + '</span></div>' +
      (now ? '<p class="tp-now"><small>現在</small>' + esc(now.activity) + (now.place ? '<em>＠' + esc(now.place) + '</em>' : '') + chip('ai') + '</p>' : '') + '</div>' +
      askOut('phone') +
      '<div class="tp-grid">' + apps.map(function (a) {
        var lk = a.state === 'locked';
        return '<button type="button" class="tp-appic ic-' + esc(a.id) + (lk ? ' locked' : '') + '" data-a="app" data-id="' + esc(a.id) + '" aria-label="' + esc(a.label + (lk ? '（還沒解鎖）' : '')) + '"><span class="ico">' + svg(a.id in IC ? a.id : 'memo') + (lk ? '<i class="badge">' + svg('lock') + '</i>' : '') + '</span><span class="lb">' + esc(a.label) + '</span></button>';
      }).join('') + '</div>' +
      (hint ? '<p class="tp-hint" role="status">' + svg('lock') + esc(hint) + '</p>' : '') +
      (P.privacy && P.privacy.enabled && P.privacy.until ? '<p class="tp-until">' + esc(name()) + ' 答應讓你看到 ' + hm(P.privacy.until) + '</p>' : '') + '</div>';
  }
  function hm(ts) { var d = new Date(ts); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function md(ts) { var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate(); }
  function mdOf(ymd) { var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(ymd || '')); return m ? Number(m[1]) + '/' + Number(m[2]) : ''; }
  function dayShift(ymd, n) { var d = new Date(String(ymd) + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function nl(t) { return esc(t).replace(/\n/g, '<br>'); }
  function empty(t) { return '<p class="tp-sub tp-pad">' + esc(t) + '</p>'; }

  // ---------- 來源標示、沒有接上 AI ----------
  // AI 寫的標「AI 生成」；照你們真的聊過、真的發生的紀錄整理的標「依資料整理」（跟 ANGEL.NET 同一套字，yw-angel.js genLabel）
  function chip(k) { return k === 'ai' ? '<i class="tp-chip ai">AI 生成</i>' : '<i class="tp-chip sys">依資料整理</i>'; }
  function srcLine(k, t) { return '<p class="tp-src">' + chip(k) + '<span>' + esc(t) + '</span></p>'; }
  // 這一塊沒有 TA 的內容：沒接上 AI 時寫的範本不當成 TA 的，照實說原因，給「重試」「去設定 AI」兩個真的按鈕
  function noAI(what, block, why, date) {
    var max = RT ? RT.max : 3, left = RT ? RT.left : max, busy = RB === block + (date || ''), can = left > 0;
    var reason = AIOK === false ? '現在沒有設定 AI 服務。' + (can ? '接上之後回來按「重試」，就會生成。' : '接上之後，明天會重新生成。')
      : why === 'failed' ? 'AI 這次沒有回應（可能是逾時或網路不穩）。' + (can ? '可以按「重試」再請 AI 寫一次。' : '')
      : '之前沒有接上 AI，那時留下的是示範內容，不是 TA 寫的，所以不顯示。' + (can ? '現在可以按「重試」請 AI 寫。' : '');
    return '<div class="tp-noai" role="status"><b>這次沒有接上 AI</b><p>' + esc(name()) + ' ' + esc(what) + '沒有生成。</p><p class="why">' + esc(reason) + '</p>' +
      '<div class="acts"><button type="button" class="tp-pbtn pri" data-a="regen" data-b="' + esc(block) + '"' + (date ? ' data-d="' + esc(date) + '"' : '') + (busy || left <= 0 ? ' disabled' : '') + '>' + (busy ? '生成中…' : '重試') + '</button>' +
      '<button type="button" class="tp-pbtn" data-a="setai">去設定 AI</button></div>' +
      '<p class="left">' + (left <= 0 ? '今天已經重試 ' + max + ' 次了，明天會重新生成。' : '今天還可以重試 ' + left + ' 次') + '</p></div>';
  }

  function appBody() {
    var day = P.day || { memos: [], searches: [], playlist: [] }, dayAi = !(P.src && P.src.day !== 'ai'), dayWhy = P.why && P.why.day;
    if (app === 'schedule') {
      if (P.src && P.src.schedule === 'template') return noAI('今天的行程', 'schedule', P.why && P.why.schedule);
      var s = P.schedule || [];
      if (!s.length) return empty('今天沒有排行程。');
      return srcLine('ai', '依 TA 的作息和個性排的') + '<ol class="tp-tl">' + s.map(function (x) {
        return '<li class="' + (x.now ? 'now' : '') + '"><span class="t">' + esc(x.time) + '</span><div><b>' + esc(x.activity) + (x.place ? '<em>＠' + esc(x.place) + '</em>' : '') + (x.now ? '<i class="tag">現在</i>' : '') + (x.busy ? '<i class="tag busy">在忙</i>' : '') + '</b>' +
          (x.mood ? '<small>心情：' + esc(x.mood) + '</small>' : '') + (x.inner ? '<small class="inner">「' + esc(x.inner) + '」</small>' : '') + '</div></li>';
      }).join('') + '</ol>';
    }
    if (app === 'memo') {
      if (!dayAi) return noAI('今天的備忘錄', 'day', dayWhy);
      if (!day.memos.length) return empty('備忘錄是空的。');
      return srcLine('ai', '依 TA 的設定和今天的心情寫的') + '<div class="tp-memos">' + day.memos.map(function (m) { return '<article><b>' + esc(m.title) + '</b><p>' + nl(m.body) + '</p></article>'; }).join('') + '</div>';
    }
    if (app === 'search') {
      if (!dayAi) return noAI('今天的搜尋紀錄', 'day', dayWhy);
      return '<div class="tp-sbar">' + svg('search') + '搜尋</div>' + (day.searches.length ? srcLine('ai', '依 TA 的設定和今天的心情寫的') + '<ul class="tp-list">' + day.searches.map(function (q) { return '<li>' + svg('search', 'li') + esc(q) + '</li>'; }).join('') + '</ul>' : empty('最近沒有搜尋什麼。'));
    }
    if (app === 'music') return musicBody();
    if (app === 'diary') return diaryBody();
    if (!X) return empty('讀取中…');
    if (X.failed) return '<div class="tp-pad"><p class="tp-sub">讀不到 ' + esc(name()) + ' 手機裡的這些資料。</p><button type="button" class="tp-pbtn pri" data-a="xreload">再讀一次</button></div>';
    if (app === 'chatlog') {
      var cs = X.chats;
      if (!cs) return empty('現在還看不到。');
      if (X.src && X.src.chats === 'template') return noAI('今天和身邊的人的聊天', 'extra', X.why);
      if (sub != null && cs[sub]) {
        var t = cs[sub];
        return '<div class="tp-thread"><p class="tp-with">' + esc(t.with) + (t.role ? '<i class="tag">' + esc(t.role) + '</i>' : '') + chip('ai') + '</p><ol>' + (t.lines || []).map(function (l) {
          var me = l.who === 'ta' || l.who === name();
          return '<li class="' + (me ? 'me' : 'them') + '"><span class="sr">' + esc(me ? name() : l.who) + '：</span>' + esc(l.text) + '</li>';
        }).join('') + '</ol><p class="tp-sub tp-pad">唯讀：這是 ' + esc(name()) + ' 自己的對話，你只能看。</p></div>';
      }
      if (!cs.length) return empty('今天還沒和別人聊天。');
      return srcLine('ai', '依 TA 身邊的人和今天的行程寫的對話') + '<ul class="tp-chats">' + cs.map(function (c, i) {
        var last = c.lines && c.lines.length ? c.lines[c.lines.length - 1] : null;
        return '<li><button type="button" data-a="sub" data-i="' + i + '"><span class="tp-av">' + esc(Array.from(c.with || '?')[0]) + '</span><span class="mid"><b>' + esc(c.with) + (c.kind === 'ai' ? '<i class="tag">你的角色</i>' : c.role ? '<i class="tag">' + esc(c.role) + '</i>' : '') + '</b><small>' + esc(last ? last.text : '') + '</small></span><time>' + (c.at ? hm(c.at) : '') + '</time></button></li>';
      }).join('') + '</ul>';
    }
    if (app === 'photos') return albumBody();
    if (app === 'track') {
      if (X.src && X.src.track === 'template') return noAI('今天的軌跡', 'schedule', P.why && P.why.schedule);
      var tr = X.track;
      if (!tr) return empty('現在還看不到。');
      var pt = function (i) { var n = tr.nodes[i]; return n ? { x: 24 + n.x * 252, y: 24 + n.y * 150 } : null; };
      var pts = (tr.path || []).map(pt).filter(Boolean), d = pts.map(function (q, i) { return (i ? 'L' : 'M') + q.x.toFixed(1) + ' ' + q.y.toFixed(1); }).join(' ');
      var last = tr.path && tr.path.length ? tr.path[tr.path.length - 1] : -1;
      var lbl = tr.stops && tr.stops.length ? name() + '今天去過：' + tr.stops.map(function (s) { return s.place; }).join('、') : name() + '今天還沒出門';
      return srcLine('ai', '照 TA 今天的行程畫的') + '<div class="tp-track"><svg viewBox="0 0 300 210" role="img" aria-label="' + esc(lbl) + '"><g class="deco"><rect x="14" y="16" width="86" height="54" rx="10"/><rect x="118" y="26" width="64" height="76" rx="10"/><rect x="200" y="14" width="86" height="60" rx="10"/><rect x="22" y="100" width="72" height="62" rx="10"/><rect x="196" y="98" width="84" height="66" rx="10"/><path d="M0 86H300M108 0V210M190 0V210M0 176H300"/></g>' +
        (pts.length > 1 ? '<path class="route" d="' + d + '"/>' : '') +
        (tr.nodes || []).map(function (n, i) { var q = pt(i); return '<g class="node' + (i === last ? ' cur' : '') + '"><circle cx="' + q.x + '" cy="' + q.y + '" r="' + (i === last ? 7 : 5) + '"/><text x="' + q.x + '" y="' + (q.y + 19) + '" text-anchor="middle">' + esc(Array.from(n.place || '').slice(0, 6).join('')) + '</text></g>'; }).join('') + '</svg>' +
        (tr.stops && tr.stops.length ? '<ol class="tp-stops">' + tr.stops.map(function (s, i) { return '<li class="' + (i === tr.stops.length - 1 ? 'cur' : '') + '"><span class="t">' + esc(s.from) + '–' + esc(s.to) + '</span><div><b>' + esc(s.place) + '<em>' + esc(s.minutes) + ' 分鐘</em></b><small>' + esc(s.activity) + '</small></div></li>'; }).join('') + '</ol>' : empty('今天還沒有去哪裡。')) + '</div>';
    }
    if (app === 'wallet') {
      var w = X.wallet;
      if (!w) return empty('現在還看不到。');
      var yuan = function (v) { return Math.round(Number(v) || 0) + ' 元'; };
      var led = X.src && X.src.wallet === 'template' ? noAI('今天的花費', 'extra', X.why) :
        '<section><header><h3>今天的花費' + chip('ai') + '</h3><b>' + yuan(w.total) + '</b></header><ul>' + ((w.entries || []).length ? w.entries.map(function (e) { return '<li><span class="t">' + esc(e.time) + '</span><span class="w">' + esc(e.purpose) + '<small>' + esc(e.place) + '</small></span><span class="m">' + yuan(e.amount) + '</span></li>'; }).join('') : '<li class="tp-sub">今天還沒花錢。</li>') + '</ul></section>';
      return '<div class="tp-wallet">' + led +
        '<section class="fy"><header><h3>為你花的' + chip('sys') + '</h3><b>' + yuan(w.forYou && w.forYou.total) + '</b></header><ul>' + (w.forYou && w.forYou.recent && w.forYou.recent.length ? w.forYou.recent.map(function (e) { return '<li><span class="t">' + md(e.at) + '</span><span class="w">' + esc(e.label) + '</span><span class="m">' + yuan(e.amount) + '</span></li>'; }).join('') : '<li class="tp-sub">' + esc(name()) + ' 還沒有為你花過錢。</li>') + '</ul></section></div>';
    }
    return empty('這個 App 還沒做好。');
  }

  // ---------- 音樂：今天、最近常聽、分享過、一起聽過 ----------
  var MTABS = [['today', '今天'], ['recent', '最近常聽'], ['shared', '分享過'], ['together', '一起聽過']];
  function openMusic(keepTab) {
    var m = MU = { r: null, err: '', tab: keepTab && MU ? MU.tab : 'today' };
    api(cpath('/phone/music')).then(function (r) {
      if (MU !== m) return;
      seen(r);
      if (r && r.locked) { reloadPhone(); return; }
      m.r = r || {}; paint();
    }, function (e) { if (MU === m) { m.err = (e && e.message) || '讀不到音樂'; paint(); } });
  }
  function songRow(x, k, i, extra) {
    var on = song.id === k;
    return '<li class="' + (on ? 'on' : '') + '"><span class="art a' + (i % 6) + '">' + svg('music') + '</span><button type="button" class="pl" data-a="song" data-k="' + k + '" aria-label="' + (on ? '暫停 ' : '試聽 ') + esc(x.title) + '">' + svg(on ? 'pause' : 'play') + '</button>' +
      '<div><b>' + esc(x.title) + '</b><small>' + esc(x.artist || '未知歌手') + '</small>' + (extra || '') + (song.note[k] ? '<p class="n" role="status">' + esc(song.note[k]) + '</p>' : '') + '</div></li>';
  }
  function musicBody() {
    var tab = (MU && MU.tab) || 'today';
    var h = '<div class="tp-tabs" role="tablist" aria-label="音樂">' + MTABS.map(function (t) { return '<button type="button" role="tab" aria-selected="' + (t[0] === tab) + '" class="' + (t[0] === tab ? 'on' : '') + '" data-a="mtab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (!MU || (!MU.r && !MU.err)) return h + empty('讀取中…');
    if (MU.err) return h + '<div class="tp-pad"><p class="tp-sub">' + esc(MU.err) + '</p><button type="button" class="tp-pbtn pri" data-a="mreload">再讀一次</button></div>';
    var r = MU.r;
    if (r.gate) return h + empty(r.gate.hint || '現在還看不到。');
    if (tab === 'today') {
      var t = r.today || {};
      if (t.src !== 'ai') return h + noAI('今天的歌單', 'day', t.why);
      var pl = t.playlist || [];
      if (!pl.length) return h + empty('今天沒在聽歌。');
      return h + srcLine('ai', '依 TA 的品味和今天的心情挑的') + '<ul class="tp-songs">' + pl.map(function (x, i) { return songRow(x, 't' + i, i, x.why ? '<p>' + esc(x.why) + '</p>' : ''); }).join('') + '</ul>';
    }
    if (tab === 'recent') {
      var rc = r.recent || [];
      if (!rc.length) return h + (AIOK === false ? '<div class="tp-noai" role="status"><b>還沒有常聽的歌</b><p class="why">這裡整理 ' + esc(name()) + ' 最近 30 天 AI 寫的歌單；現在沒有設定 AI 服務，所以還沒有。</p><div class="acts"><button type="button" class="tp-pbtn" data-a="setai">去設定 AI</button></div></div>' : empty('最近 30 天還沒有 TA 的歌單。'));
      return h + srcLine('ai', '最近 30 天 TA 的歌單裡，出現最多次的歌') + '<ul class="tp-songs">' + rc.map(function (x, i) { return songRow(x, 'r' + i, i + 2, '<p>' + esc(x.days) + ' 天的歌單裡有它・最近一次 ' + esc(mdOf(x.last)) + '</p>'); }).join('') + '</ul>';
    }
    if (tab === 'shared') {
      var sh = r.shared || [];
      if (!sh.length) return h + empty('你們還沒在聊天裡分享過歌。');
      return h + srcLine('sys', '你們在聊天裡互相分享的歌') + '<ul class="tp-songs">' + sh.map(function (x, i) { return songRow(x, 's' + i, i + 4, '<p class="dir">' + (x.dir === 'theirs' ? esc(name()) + ' 分享給你' : '你分享給 ' + esc(name())) + '・' + esc(mdOf(x.date)) + '</p>'); }).join('') + '</ul>';
    }
    var tg = r.together || [];
    if (!tg.length) return h + empty('你們還沒有一起聽過歌。');
    return h + srcLine('sys', '你們在聊天室一起聽的紀錄') + '<ul class="tp-tog">' + tg.map(function (x) {
      return '<li><span class="t">' + esc(mdOf(x.date)) + '</span><div><b>' + (x.minutes ? '一起聽了 ' + esc(x.minutes) + ' 分鐘' : '一起聽了一下') + '</b><small>' + esc(x.songs.join('、')) + '</small></div></li>';
    }).join('') + '</ul>';
  }
  function songOf(k) {
    var r = MU && MU.r, i = Number(String(k).slice(1)), t = String(k).charAt(0);
    if (!r) return null;
    if (t === 't') return r.today && r.today.src === 'ai' && r.today.playlist ? r.today.playlist[i] : null;
    if (t === 'r') return r.recent ? r.recent[i] : null;
    if (t === 's') return r.shared ? r.shared[i] : null;
    return null;
  }
  function stopSong() { if (song.audio) { try { song.audio.pause(); } catch (e) { /* 略過 */ } } song.audio = null; song.id = ''; }
  // 試聽（iPhone／iPad）：Safari 只讓「點的那一下」開始播放。所以 Audio 在點的當下就建立、開始播：
  // 已經知道試聽網址（聊天分享的歌有 previewUrl、這首找過了）就直接播；還要找的話先播一段無聲的把聲音解鎖，找到再換網址
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
  function playSong(k) {
    var x = songOf(k);
    if (!x) return;
    if (song.id === k) { stopSong(); paint(); return; }
    stopSong();
    var au = new Audio(), known = x.previewUrl || song.url[k] || '';
    au.preload = 'auto';
    song.audio = au; song.id = k;
    var fail = function (why) { if (song.audio !== au) return; try { au.pause(); } catch (e) { /* 略過 */ } song.audio = null; song.id = ''; song.note[k] = why; paint(); };
    var start = function (u) {
      if (song.audio !== au) return;
      au.onended = function () { if (song.audio === au) { song.id = ''; song.audio = null; paint(); } };
      au.src = u;
      var pr;
      try { pr = au.play(); } catch (e) { fail(e && e.name === 'NotAllowedError' ? '再點一下播放' : '找不到試聽'); return; }
      if (pr && pr.then) pr.then(function () { if (song.audio === au && song.note[k]) { song.note[k] = ''; paint(); } }, function (e) { fail(e && e.name === 'NotAllowedError' ? '再點一下播放' : '找不到試聽'); });
    };
    if (known) { song.note[k] = ''; paint(); start(known); return; }
    try { au.src = SILENT; var p0 = au.play(); if (p0 && p0.catch) p0.catch(function () { /* 換網址時會被打斷，正常 */ }); } catch (e) { /* 略過 */ }
    song.note[k] = '找試聽中…'; paint();
    api('/api/music/search?q=' + encodeURIComponent((x.title + ' ' + (x.artist || '')).trim())).then(function (list) {
      var u = (Array.isArray(list) ? list : []).filter(function (s) { return s && s.previewUrl; })[0];
      if (!u) { fail('找不到試聽'); return; }
      song.url[k] = u.previewUrl;
      start(u.previewUrl);
    }, function () { fail('找不到試聽'); });
  }

  // ---------- 相冊 ----------
  function hostFetch(u) { if (W && W.host && W.host.fetch) return Promise.resolve(W.host.fetch(u)); return fetch(u); }
  var IMG = {}, UPQ = {}, io = null;   // /uploads/… 的圖片只有外殼拿得到：抓成 blob 網址，看到才抓（IntersectionObserver）
  function getUp(u) {
    if (IMG[u]) return Promise.resolve(IMG[u]);
    if (UPQ[u]) return UPQ[u];
    UPQ[u] = hostFetch(u).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { IMG[u] = URL.createObjectURL(b); delete UPQ[u]; return IMG[u]; }, function (e) { delete UPQ[u]; throw e; });
    return UPQ[u];
  }
  function fetchUp(el) {
    var u = el.getAttribute('data-up'), id = el.getAttribute('data-id');
    if (!u) return;
    el.removeAttribute('data-up');
    getUp(u).then(function (b) {
      if (!el.parentNode) return;
      var im = document.createElement('img');
      im.alt = el.getAttribute('data-alt') || ''; im.decoding = 'async'; im.setAttribute('data-id', id || ''); im.src = b;
      el.parentNode.replaceChild(im, el);
    }, function () { if (AL) AL.bad[id] = 1; var p = el.parentNode; if (p) broken(p, el); });
  }
  function lazyUp(root) {
    if (io) { io.disconnect(); io = null; }
    var els = view.querySelectorAll('[data-up]');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) { Array.prototype.forEach.call(els, fetchUp); return; }
    io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting && io) { io.unobserve(en.target); fetchUp(en.target); } }); }, { root: root || null, rootMargin: '240px 0px' });
    Array.prototype.forEach.call(els, function (el) { io.observe(el); });
  }
  function broken(pic, el) { if (el && el.parentNode) el.parentNode.removeChild(el); pic.classList.add('broken'); if (!pic.querySelector('.txt')) pic.insertAdjacentHTML('beforeend', '<span class="txt">這張圖讀不到了</span>'); }
  // 圖片壞掉（網址失效、檔案被清掉）：換成說明，不留一個破圖示
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.closest || !t.closest('.tp-app')) return;
    var id = t.getAttribute('data-id');
    if (id && AL) AL.bad[id] = 1;
    var p = t.closest('.pic');
    if (p) broken(p, t);
  }, true);
  function openAlbum(more, then) {
    if (!AL || !more) AL = { items: [], next: null, busy: false, loaded: false, err: '', bad: AL ? AL.bad : {}, canTake: false, take: null, conv: null, gate: null, tk: null };
    var a = AL;
    if (a.busy) return;
    a.busy = true; paint();
    api(cpath('/phone/album' + (more && a.next ? '?before=' + encodeURIComponent(a.next) : ''))).then(function (r) {
      if (AL !== a) return;
      a.busy = false; a.loaded = true; a.err = '';
      if (r && r.locked) { reloadPhone(); return; }
      a.gate = (r && r.gate) || null;
      a.items = more ? a.items.concat((r && r.items) || []) : ((r && r.items) || []);
      a.next = (r && r.next) || null; a.canTake = !!(r && r.canTake); a.take = (r && r.take) || null; a.conv = (r && r.conversationId) || null;
      paint();
      if (then) then();
    }, function (e) { if (AL !== a) return; a.busy = false; a.loaded = true; a.err = (e && e.message) || '讀不到相冊'; paint(); });
  }
  function picHtml(it, big) {
    var chips = '<span class="chips">' + chip('ai') + (it.kindLabel ? '<i class="tag">' + esc(it.kindLabel) + '</i>' : '') + '</span>';
    if (it.type === 'image' && !(AL && AL.bad[it.id])) {
      var u = it.url, up = /^\/uploads\//.test(u), alt = big ? (it.caption || 'TA 拍的照片') : '';
      var img = up && !IMG[u] ? '<i class="ld" data-up="' + esc(u) + '" data-id="' + esc(it.id) + '" data-alt="' + esc(alt) + '"></i>'
        : '<img alt="' + esc(alt) + '" src="' + esc(up ? IMG[u] : u) + '" loading="lazy" decoding="async" data-id="' + esc(it.id) + '">';
      return '<span class="pic ph">' + img + chips + '</span>';
    }
    var bad = it.type === 'image';
    return '<span class="pic pg-' + pg(it.gradient) + (bad ? ' broken' : '') + '">' + chips + '<span class="txt">' + (bad ? '這張圖讀不到了' : '文字描述・沒有實際影像') + '</span></span>';
  }
  function takeLeft() { var t = AL && AL.take; return t && typeof t.cap === 'number' ? Math.max(0, t.cap - (Number(t.used) || 0)) : null; }
  function albumBody() {
    if (!AL || (!AL.loaded && !AL.err)) return empty('讀取中…');
    if (AL.err && !AL.items.length) return '<div class="tp-pad"><p class="tp-sub">' + esc(AL.err) + '</p><button type="button" class="tp-pbtn pri" data-a="aload">再讀一次</button></div>';
    if (AL.gate) return empty(AL.gate.hint || '現在還看不到。');
    if (sub === 'take') return takeBody();
    if (sub != null && AL.items[sub]) return viewerBody(sub);
    var h = '', left = takeLeft(), tplToday = !!(X && X.src && X.src.photos === 'template');
    h += AL.canTake ? '<div class="tp-takebar"><button type="button" class="tp-pbtn pri" data-a="take"' + (left === 0 ? ' disabled' : '') + '>' + svg('cam') + '請 ' + esc(name()) + ' 拍一張</button><small>' + (left === 0 ? '今天的生圖次數用完了，明天再請 TA 拍。' : left != null ? '用你設定的生圖服務，今天還可以拍 ' + left + ' 張' : '用你設定的生圖服務') + '</small></div>'
      : '<div class="tp-takebar off"><p>還沒有設定生圖服務，所以不能請 ' + esc(name()) + ' 拍照。設定好之後，TA 傳給你的照片也會是真的圖片。</p><button type="button" class="tp-pbtn" data-a="setimg">去設定生圖服務</button></div>';
    if (!AL.items.length && !tplToday) return h + empty('相冊裡還沒有照片。');
    var today = (P && P.date) || '', wk = today ? dayShift(today, -6) : '', groups = [['今天', []], ['這 7 天', []], ['更早', []]];
    AL.items.forEach(function (it, i) { groups[it.date === today ? 0 : wk && it.date >= wk ? 1 : 2][1].push(i); });
    groups.forEach(function (g, gi) {
      // 今天手機相冊裡的照片還是範本（沒接上 AI）：放在「今天」這一段，照實說，不把範本照片當成 TA 拍的；真的照片照樣排在下面
      var card = gi === 0 && tplToday ? noAI('今天手機相冊裡的照片', 'extra', X.why) : '';
      if (!g[1].length && !card) return;
      h += '<h3 class="tp-sech">' + g[0] + '</h3>' + card + (g[1].length ? '<ul class="tp-album">' + g[1].map(function (i) {
        var it = AL.items[i];
        return '<li><button type="button" class="tp-pol" data-a="sub" data-i="' + i + '" aria-label="' + esc('看照片：' + (it.kindLabel ? it.kindLabel + '，' : '') + it.caption + (it.type === 'text' ? '（文字描述，沒有實際影像）' : '')) + '">' + picHtml(it, false) + '<span class="cap">' + esc(it.caption) + '</span></button></li>';
      }).join('') + '</ul>' : '');
    });
    if (AL.next) h += '<button type="button" class="tp-more" data-a="amore"' + (AL.busy ? ' disabled' : '') + '>' + (AL.busy ? '讀取中…' : '載入更早的照片') + '</button>';
    return h;
  }
  function viewerBody(i) {
    var it = AL.items[i], n = AL.items.length, d = new Date(it.at);
    var where = it.origin === 'chat' ? '在聊天裡傳給你的' : it.origin === 'camera' ? '你請 TA 拍的' : 'TA 手機相冊裡的';
    return '<div class="tp-viewer"><div class="tp-pol big">' + picHtml(it, true) + '<span class="cap">' + esc(it.caption) + '</span></div>' +
      '<p class="tp-vmeta">' + chip('ai') + '<span>' + (it.type === 'image' ? '生圖服務畫的照片' : '文字描述・沒有實際影像') + '</span></p>' +
      '<p class="tp-vwhen">' + esc((d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(it.at)) + '・' + where + '</p>' +
      (it.conversationId ? '<button type="button" class="tp-pbtn pri wide" data-a="tochat" data-c="' + esc(it.conversationId) + '">回到聊天看這張</button>' : '') +
      (n > 1 ? '<div class="tp-vnav"><button type="button" data-a="sub" data-i="' + ((i - 1 + n) % n) + '" aria-label="上一張">' + svg('back') + '</button><span>' + (i + 1) + ' / ' + n + '</span><button type="button" class="nx" data-a="sub" data-i="' + ((i + 1) % n) + '" aria-label="下一張">' + svg('back') + '</button></div>' : '') + '</div>';
  }
  // 請 TA 拍一張：跟相簿（os/album.js）同一條路——先讓 TA 用自己的口吻決定拍什麼，再用生圖服務生成（只拍景物，不拍人臉）
  var SCENES = ['今天的早餐', '窗外的天空', '書桌一角', '散步路上看到的花', '傍晚的街道', '咖啡店的窗邊', '雨天的玻璃', '睡前的檯燈'];
  function takeBody() {
    var tk = AL.tk || (AL.tk = { pick: '', want: '', busy: false, st: '' }), left = takeLeft();
    return '<div class="tp-take"><h3>請 ' + esc(name()) + ' 拍一張</h3><p class="tp-sub">TA 會用自己的視角拍下眼前的東西（只拍景物，不拍人臉）。照片由 AI 生成，會標上「AI 生成」。用的是你在「AI 設定」填的生圖服務' + (left != null ? '，今天還可以拍 ' + left + ' 張' : '') + '。</p>' +
      '<div class="tp-scenes">' + ['讓 TA 自己決定'].concat(SCENES).map(function (t, i) { var v = i ? t : ''; return '<button type="button" class="' + (!tk.want && tk.pick === v ? 'on' : '') + '" data-a="scene" data-v="' + esc(v) + '" aria-pressed="' + (!tk.want && tk.pick === v) + '"' + (tk.busy ? ' disabled' : '') + '>' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<form data-f="take"><input class="tp-in" name="w" maxlength="60" autocomplete="off" placeholder="或寫想看的畫面，例如：你今天的午餐" aria-label="想看什麼" value="' + esc(tk.want) + '"' + (tk.busy ? ' disabled' : '') + '><button class="tp-pbtn pri wide" type="submit"' + (tk.busy || left === 0 ? ' disabled' : '') + '>' + (tk.busy ? '拍照中…' : '請 TA 拍') + '</button></form>' +
      '<p class="tp-sub tp-st" role="status">' + esc(tk.st) + '</p></div>';
  }
  function takeGo(typed) {
    var a = AL, tk = a && a.tk;
    if (!tk || tk.busy) return;
    var want = String(typed || '').trim() || tk.pick;
    tk.want = String(typed || '').trim(); tk.busy = true;
    tk.st = want ? 'TA 正在拍…（生成一張圖大約要 10–40 秒）' : 'TA 在想要拍什麼…';
    paint();
    var c = ch || { name: name(), data: {} }, d = (c && c.data) || {}, prof = ['名字：' + name()], now = new Date();
    ['persona', 'personality', 'occupation', 'relation'].forEach(function (k) { if (d[k] && typeof d[k] === 'string') prof.push(k + '：' + d[k].slice(0, 200)); });
    api('/api/ai/design', { body: { fast: true, maxTokens: 200, system: '你在扮演這個角色。使用者請你用手機拍一張你現在眼前的東西給對方看。只拍景物、食物、物品或風景，不能拍到任何人、臉或手。只輸出 JSON：{"desc":"照片畫面，一句話，具體寫出拍到什麼、光線與地點","caption":"你配的一句話，角色口吻，20 字以內"}\n' + prof.join('\n') + '\n現在時間：' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + hm(now.getTime()), prompt: want ? '想看：' + want : '隨你拍一張今天的日常' } }).then(function (r) {
      var m = /\{[\s\S]*\}/.exec(String((r && r.text) || '')), j = null;
      try { j = m ? JSON.parse(m[0]) : null; } catch (x) { j = null; }
      return String((j && j.desc) || want || SCENES[Math.floor(Math.random() * SCENES.length)]);
    }, function () { return want || SCENES[0]; }).then(function (desc) {
      if (AL !== a) return null;
      tk.st = 'TA 正在拍：' + desc.slice(0, 40) + '…（大約 10–40 秒）'; paint();
      return api(cpath('/photos/take'), { body: { desc: desc } });
    }).then(function (x) {
      if (!x || AL !== a) return;
      tk.busy = false; a.tk = null; sub = null;
      toast(name() + ' 拍好了');
      openAlbum(false, function () { var k = AL ? AL.items.map(function (it) { return it.id; }).indexOf(x.id) : -1; if (k >= 0) { sub = k; paint(); } });
    }).catch(function (e) {
      if (AL !== a) return;
      tk.busy = false; tk.st = (e && e.message) || '沒有拍成功';
      paint();
    });
  }

  // ---------- 日記 ----------
  function openDiary() {
    D = { list: null, err: '', date: '', res: null, busy: false, ans: '' };
    var d0 = D;
    api(cpath('/diary')).then(function (r) { if (D === d0) { D.list = seen(r); paint(); } }, function (e) { if (D === d0) { D.err = (e && e.message) || '打不開'; paint(); } });
  }
  function diaryBody() {
    if (!D) return empty('讀取中…');
    if (D.err) return empty(D.err);
    if (!D.list) return empty('讀取中…');
    if (D.list.privacy && D.list.privacy.locked) return lockScreen('diary');
    if (D.date) {
      if (!D.res) return empty('翻到那一頁…');
      var e = D.res.entry, lk = D.res.lock || {};
      if (e && (e.src === 'template' || !e.text)) return noAI('這天的日記', 'diary', e.why, D.date);
      if (e) return '<article class="tp-entry"><header><b>' + esc(String(e.date || D.date).replace(/-/g, '/')) + '</b>' + (e.mood ? '<i class="tag">' + esc(e.mood) + '</i>' : '') + chip('ai') + '</header><p>' + nl(e.text) + '</p></article>';
      if (lk.locked && lk.reason === 'quiz') {
        return '<div class="tp-quiz">' + svg('lock', 'lk') + '<p>這一頁鎖著。答對這一題才翻得開：</p><b>' + esc(lk.question || '') + '</b>' +
          (lk.answerable ? (Number(lk.attemptsLeft) > 0 ? '<form data-f="ans"><input class="tp-in" name="a" maxlength="60" autocomplete="off" placeholder="你的答案" aria-label="答案" value="' + esc(D.ans) + '"><button class="tp-pbtn" type="submit"' + (D.busy ? ' disabled' : '') + '>' + (D.busy ? '對答案中…' : '回答') + '</button></form><p class="tp-sub">今天還可以答 ' + esc(lk.attemptsLeft) + ' 次</p>' : '<p class="tp-sub">今天的機會用完了，明天再試。</p>') : '') + (D.wrong ? '<p class="tp-bad">不對喔。</p>' : '') + '</div>';
      }
      if (lk.locked) return empty('這一頁現在看不到。');
      return empty('這天的日記還沒寫好（TA 晚上九點以後才寫當天的日記）。');
    }
    var ds = D.list.dates || [];
    if (!ds.length) {
      if (D.list.ai === false) return '<div class="tp-noai" role="status"><b>還沒有日記</b><p class="why">' + esc(name()) + ' 的日記要接上 AI 才寫得出來；現在沒有設定 AI 服務，所以不會有示範日記。</p><div class="acts"><button type="button" class="tp-pbtn" data-a="setai">去設定 AI</button></div></div>';
      return empty(name() + ' 還沒寫日記：每天晚上九點以後，才會寫當天的日記。');
    }
    var opened = D.list.full ? null : (D.list.opened || []);
    return '<ul class="tp-list tp-dates">' + ds.map(function (d) {
      var open = !opened || opened.indexOf(d) >= 0, due = d === D.list.due;
      return '<li><button type="button" data-a="dday" data-d="' + esc(d) + '">' + svg(open ? 'diary' : 'lock', 'li') + esc(d.replace(/-/g, '/')) + (!open ? '<small>要答一題</small>' : due ? '<small>還沒寫，點開才寫</small>' : '') + '</button></li>';
    }).join('') + '</ul>';
  }
  function openDay(d) {
    D.date = d; D.res = null; D.ans = ''; D.wrong = false; sub = d; paint();
    api(cpath('/diary?date=' + encodeURIComponent(d))).then(function (r) { if (D && D.date === d) { D.res = r; paint(); } }, function (e) { if (D && D.date === d) { D.res = { entry: null, lock: { locked: true } }; toast((e && e.message) || '翻不開'); paint(); } });
  }
  function answer(a) {
    if (!D || D.busy || !a.trim()) return;
    D.busy = true; D.ans = a; paint();
    var d = D.date;
    api(cpath('/diary/answer'), { body: { date: d, answer: a } }).then(function (r) {
      if (!D || D.date !== d) return;
      D.busy = false;
      if (r && r.correct) { D.res = { entry: r.entry, lock: r.lock }; if (D.list && D.list.opened) D.list.opened.push(d); toast('答對了'); }
      else { D.wrong = true; if (r && r.lock) D.res = { entry: null, lock: r.lock }; }
      paint();
    }, function (e) { if (D) D.busy = false; toast((e && e.message) || '沒有送出去'); paint(); });
  }

  // ---------- 手機下面：互相開放、說明 ----------
  function below() {
    if (!P) return '';
    var out = '';
    if (!P.privacy.locked && X && X.mutual && X.mutual.available) {
      var on = !!X.mutual.on;
      out += '<button type="button" class="tp-row" data-a="mutual" role="switch" aria-checked="' + on + '"' + (mBusy ? ' disabled' : '') + '><span><b>互相開放手機</b><small>' + esc(name()) + ' 知道你會看，也不會介意。</small></span><i class="tp-sw' + (on ? ' on' : '') + '" aria-hidden="true"></i></button>';
    }
    var locked = (P.apps || []).some(function (a) { return a.state === 'locked'; });
    var notes = [];
    if (P.privacy.enabled) notes.push(esc(name()) + ' 把手機設成要先問過才能看。');
    if (locked && growOn()) notes.push('有些 App 要你們更親近才打得開（點一下看還差什麼）。在聊天室的資料卡關掉「養成模式」，這些 App 就不用等關係解鎖；不過 TA 設了「要先問過」的話，還是要先問 TA。');
    notes.push('這是 ' + esc(name()) + ' 在餘溫裡的手機，不是任何人真實的手機：標「AI 生成」的是 AI 依 TA 的設定和今天的行程寫的；標「依資料整理」的是你們真的聊過、真的發生的紀錄。');
    return '<div class="tp-below">' + out + notes.map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</div>';
  }

  // ---------- 動作 ----------
  function openApp(id) {
    var a = (P.apps || []).filter(function (x) { return x.id === id; })[0];
    if (!a) return;
    hint = '';
    if (a.state === 'locked') { hint = a.hint || '還不能看'; paint(); return; }
    if (a.state !== 'open') return;
    api(cpath('/phone/open'), { body: { app: id } }).catch(function () { /* 只是記一筆 */ });
    app = id; sub = null;
    if (id === 'diary') openDiary();
    if (id === 'music') openMusic(false);
    if (id === 'photos') openAlbum(false);
    if (/^(chatlog|photos|track|wallet)$/.test(id) && !X) loadExtras();
    paint();
    var b = $('#tpbody'); if (b) b.scrollTop = 0;
  }
  function home() { stopSong(); app = ''; sub = null; D = null; AL = null; MU = null; paint(); }
  function up() { if (app === 'diary' && D) { D.date = ''; D.res = null; } sub = null; paint(); }
  function goAI(hash) {
    try { W.go('AI.html' + (hash || '')); } catch (er) { toast(hash ? '到「設定 → AI 服務」的「TA 傳的照片」設定' : '到「設定 → AI 服務」設定'); }
  }
  // 「重試」：後端只重寫還是範本的那一塊（AI 寫好的不會被蓋掉），每位角色每天 3 次；寫好就重新讀那一塊
  function regen(block, date) {
    if (RB) return;
    RB = block + (date || ''); paint();
    api(cpath('/phone/retry'), { body: date ? { block: block, date: date } : { block: block } }).then(function (r) {
      seen(r); RB = '';
      toast(r && r.already ? '這一塊已經是 AI 寫的了' : '重新生成好了');
      if (block === 'day' || block === 'schedule') reloadPhone();
      if (block === 'extra' || block === 'schedule') { X = null; xBusy = false; loadExtras(); }   // 軌跡是照行程畫的
      if (block === 'day' && app === 'music') openMusic(true);
      if (block === 'extra' && app === 'photos') openAlbum(false);
      if (block === 'diary' && D && D.date === date) openDay(date);
      paint();
    }, function (e) {
      RB = ''; seen(e && e.data);
      if (e && e.data && e.data.why === 'no-model') AIOK = false;
      toast((e && e.message) || '沒有重試成功');
      paint();
    });
  }
  function askTA(target) {
    if (ask.busy) return;
    ask.busy = true; ask.target = target; ask.reply = ''; ask.notice = ''; paint();
    var what = target === 'diary' ? '日記' : '手機';
    api(cpath('/privacy/request'), { body: { target: target } }).then(function (r) {
      ask.busy = false;
      ask.reply = (r && r.reply) || '';
      // 沒接上 AI：不替 TA 編一句話，只說結果（後端也只在聊天裡記一行系統通知）
      ask.notice = ask.reply ? '' : (r && r.notice) || (r && r.granted ? name() + ' 同意讓你看' + what : name() + ' 這次沒有答應讓你看' + what);
      if (r && r.state) { if (target === 'phone') P.privacy = r.state; else if (D && D.list) D.list.privacy = r.state; ask.coolUntil = r.state.cooldownUntil || 0; }
      if (r && r.granted) { if (target === 'phone') { P.privacy.locked = false; reloadPhone(); } else openDiary(); }
      paint(); coolTick();
    }, function (e) {
      ask.busy = false;
      var st = e && e.data && e.data.state;
      if (st) { ask.coolUntil = st.cooldownUntil || 0; if (target === 'phone') P.privacy = st; }
      toast((e && e.message) || '沒問成');
      paint(); coolTick();
    });
  }
  function reloadPhone() {
    api(cpath('/phone')).then(function (r) { P = seen(r); paint(); if (!r.privacy.locked) loadExtras(); }, function () { /* 留著原本的 */ });
  }
  function coolTick() {
    clearInterval(tick);
    if (cool() <= 0) return;
    tick = setInterval(function () { if (document.hidden) return; var c = cool(); var b = view.querySelector('[data-a="ask"]'); if (b) { b.textContent = c > 0 ? c + ' 秒後可以再問' : '向 TA 申請查看'; b.disabled = c > 0; } if (c <= 0) clearInterval(tick); }, 1000);
  }
  function setMutual() {
    if (mBusy || !X || !X.mutual) return;
    var next = !X.mutual.on;
    mBusy = true; paint();
    api(cpath('/phone/mutual'), { body: { on: next } }).then(function (r) {
      X.mutual = { available: !!r.available, on: !!r.on };
      toast(r.on ? '互相開放了：' + name() + ' 知道你會看' : '關掉了互相開放');
    }, function (e) { toast((e && e.message) || '沒有改成功'); }).then(function () { mBusy = false; paint(); });
  }
  function toChat(conv) {
    if (!(W && W.conversationIntent && W.go)) { toast('從 WARMTH 主畫面打開，才回得去聊天'); return; }
    stopSong();
    if (W.conversationIntent.send(conv)) W.go('Main');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    var a = b.getAttribute('data-a');
    if (a === 'back') { stopSong(); if (W) W.back(); else history.back(); }
    else if (a === 'pick') { stopSong(); cid = ''; P = null; pick(); }
    else if (a === 'choose') { cid = b.getAttribute('data-id') || ''; ch = null; load(); }
    else if (a === 'retry') load();
    else if (a === 'home') home();
    else if (a === 'up') up();
    else if (a === 'app') openApp(b.getAttribute('data-id'));
    else if (a === 'sub') { sub = Number(b.getAttribute('data-i')); paint(); var bd = $('#tpbody'); if (bd) bd.scrollTop = 0; }
    else if (a === 'ask') askTA(b.getAttribute('data-t') || 'phone');
    else if (a === 'mutual') setMutual();
    else if (a === 'song') playSong(b.getAttribute('data-k') || '');
    else if (a === 'dday') openDay(b.getAttribute('data-d'));
    else if (a === 'regen') regen(b.getAttribute('data-b') || '', b.getAttribute('data-d') || '');
    else if (a === 'setai') goAI('');
    else if (a === 'setimg') goAI('#photos');
    else if (a === 'xreload') { X = null; xBusy = false; loadExtras(); paint(); }
    else if (a === 'mtab') { if (MU) { MU.tab = b.getAttribute('data-t') || 'today'; paint(); } }
    else if (a === 'mreload') openMusic(true);
    else if (a === 'aload') openAlbum(false);
    else if (a === 'amore') openAlbum(true);
    else if (a === 'take') { if (AL) { AL.tk = null; sub = 'take'; paint(); var tb = $('#tpbody'); if (tb) tb.scrollTop = 0; } }
    else if (a === 'scene') { if (AL && AL.tk && !AL.tk.busy) { AL.tk.pick = b.getAttribute('data-v') || ''; AL.tk.want = ''; paint(); } }
    else if (a === 'tochat') toChat(b.getAttribute('data-c') || '');
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-f]');
    if (!f) return;
    e.preventDefault();
    if (f.getAttribute('data-f') === 'ans') answer(String((f.elements.a && f.elements.a.value) || ''));
    else if (f.getAttribute('data-f') === 'take') takeGo(String((f.elements.w && f.elements.w.value) || ''));
  });
  // 看不見的時候（外殼蓋住、收到背景）試聽停掉
  document.addEventListener('visibilitychange', function () { if (document.hidden && song.audio) { stopSong(); paint(); } });
  document.addEventListener('wos:covered', function () { if (song.audio) { stopSong(); paint(); } });
  // 從聊天室再點一次（換了一位角色）：重新讀
  // 關掉後很快又打開（外殼把這一頁留著）：換了角色就重新讀；同一位就把資料更新一次（隱私、時間、今天的內容可能變了）
  document.addEventListener('wos:shown', function () {
    var q = ''; try { q = sessionStorage.getItem('warmth.taphone.char') || ''; } catch (e) { q = ''; }
    if (q && q !== cid) { cid = q; ch = null; load(); return; }
    if (!cid || !P) return;
    ask.reply = ''; ask.notice = ''; hint = '';
    api(cpath()).then(function (c) { ch = c; paint(); }, function () { /* 略過 */ });
    api(cpath('/phone')).then(function (r) {
      var was = P.privacy && P.privacy.locked;
      P = seen(r);
      if (r.privacy.locked || (app && !(r.apps || []).some(function (x) { return x.id === app && x.state === 'open'; }))) { stopSong(); app = ''; sub = null; D = null; AL = null; MU = null; }
      paint();
      if (!r.privacy.locked) {
        X = was ? null : X; xBusy = false; loadExtras();
        if (app === 'music' && !song.audio) openMusic(true);
        if (app === 'photos' && !(AL && AL.tk && AL.tk.busy)) { if (sub !== 'take') sub = null; openAlbum(false); }
      }
    }, function () { /* 留著原本的 */ });
  });
  window.addEventListener('wos:park', function () { if (song.audio) { stopSong(); paint(); } });

  cid = readId();
  load();
})();
