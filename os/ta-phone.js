/* TA 的手機（os/TaPhone.html）
   從聊天室的資料卡「看 TA 的手機」進來（網址 ?c=角色 id，或 sessionStorage「warmth.taphone.char」）。
   把角色手機畫成一支小手機：鎖定畫面 → 桌面（時間、TA 現在在做什麼、App）→ 各個 App。
   資料全部來自頁內的後端（index.app.js）：
     GET  /api/characters/:id/phone          時間、電量、桌布、隱私上鎖、App 清單（開／鎖＋解鎖提示）、日程、備忘錄、搜尋紀錄；
                                             src／why：每一塊是 AI 寫的，還是這次沒接上 AI（範本不給畫面）；ai：現在有沒有接上 AI；retry：今天還能重試幾次
     GET  /api/characters/:id/phone/extras   聊天記錄、軌跡、錢包、互相開放手機（開放的才有內容；一樣帶 src／why）
     GET  /api/characters/:id/phone/album    相冊：生圖服務畫的照片、TA 在聊天傳的照片、最近 30 天手機裡 AI 寫的文字照片（分頁）
     GET  /api/characters/:id/phone/music    音樂：今天的歌單、最近常聽、分享過、一起聽過
     GET  /api/characters/:id/phone/calendar?month=YYYY-MM(&together=YYYY-MM-DD)
                                             行事曆：這個月真的約好、真的發生的事（約會、TA 答應的提醒、TA 幫你記的待辦、你的計畫、
                                             生日、紀念日、情侶空間的日子、認識第 N 天、一起聽、日記沒鎖時 TA 寫日記的日子）＋已經生成過的行程。
                                             跟 TA 有關的讀共用的行事曆（/api/life/calendar 的 char=TA）；你自己記的待辦要你開著
                                             「讓 TA 知道你的行程」才列（share.todos）。closed.schedule＝TA 的行程還看不到（寫「TA 沒有公開」）。
                                             唯讀；不替還沒到的日子先編行程。together＝你在「綁定」選的在一起那天（只存在這台裝置）
     GET  /api/characters/:id/phone/contacts  已確認的聯絡人，不傳送聊天紀錄
     GET  /api/characters/:id/phone/activity  最近七天的發文和一起聽，只取類別與時間
     GET  /api/characters/:id/phone/feed?src=moments|angel(&before=&beforeId=)
                                             動態：TA 在朋友圈（照封鎖規則）和 ANGEL.NET 發的公開貼文；看不到時給原因（不是錯誤）。
                                             沒接上 AI 時的範本不列出（hidden＝有幾則）；ANGEL.NET 只列公開（vis='public'）的。
                                             「看這則」「在 ANGEL.NET 打開」用 sessionStorage「an:open」＝{ post?, account, t, owner }
                                             交給 os/angel/an-main.js（N3 的深連結）打開那則貼文或 TA 的個人頁
     POST /api/characters/:id/phone/retry    「重試」：只重寫還是範本的那一塊；每位角色每天 3 次，AI 寫好的不會被蓋掉
     POST /api/characters/:id/phone/open     打開某個 App（後端記一筆「你看了」）
     POST /api/characters/:id/phone/mutual   互相開放手機（關係到了才能開）
     POST /api/characters/:id/photos/take    請 TA 拍一張（要先在「AI 設定」填生圖服務；跟相簿 os/album.js 同一條路）
     POST /api/characters/:id/privacy/revoke   結束這次查看，或把手機、日記分別上鎖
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
  function api(path, opts) {
    if (!ownerCurrent() || !W || !W.api) return Promise.reject(new Error('請從 WARMTH OS 主畫面打開'));
    return W.api(path, Object.assign({ signal: requests.signal }, opts || {}));
  }
  function safeImg(u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ''; }
  var toastT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }

  // ---------- 圖示（App 的 SVG） ----------
  var IC = {
    schedule: 'M5 5.5h14v14H5zM5 9.5h14M9 3.5v4M15 3.5v4M8.5 13h3M8.5 16h6',
    calendar: 'M4.5 5.5h15v14h-15zM4.5 9.5h15M8.5 3.5v4M15.5 3.5v4M13 13h3.5v3.5H13z',
    feed: 'M5 4.5h14v7H5zM5 14.5h14v5H5zM8 8h5M8 17h3',
    heart: 'M12 19.5s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.2-7 9.6-7 9.6z',
    cmt: 'M5 5.5h14v10h-7.5L7.5 19v-3.5H5z',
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
  var CAL = null;  // 行事曆：{ m:{ 'YYYY-MM': 回應 }, busy, err, view:'week'|'month', sel, mon, today, conv, diary, gate }
  var directory = null, chatRevision = 0;
  var FD = null;   // 動態：{ tab:'moments'|'angel', d:{ moments, angel }, busy, err, bad }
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

  // 同一個視窗會重用。切換角色、登出、撤回或期限到了，先丟掉
  // 這次借閱的畫面和資源，遲到的回覆不得寫回另一位角色。
  var revision = 0, retired = false, expires = 0, pending = false, watching = true;
  var phoneOwner = W && W.draftOwner ? W.draftOwner() : '';
  var requests = new AbortController();
  function ownerCurrent() {
    return !retired && (!W || ((!W.isCurrentProfile || W.isCurrentProfile()) &&
      (!W.draftOwner || W.draftOwner() === phoneOwner)));
  }
  function discard() {
    dropHours();
    revision++; chatRevision++;
    requests.abort();
    requests = new AbortController();
    clearTimeout(expires); clearTimeout(backT); clearInterval(tick); clearTimeout(toastT);
    toastEl.classList.remove('on'); toastEl.textContent = '';
    stopSong();
    song = { id: '', audio: null, note: {}, url: {} };
    if (io) { io.disconnect(); io = null; }
    Object.keys(IMG).forEach(function (key) { URL.revokeObjectURL(IMG[key]); });
    IMG = {}; UPQ = {};
    ask = { busy: false, reply: '', notice: '', target: '' };
    ch = P = X = D = AL = MU = CAL = FD = directory = RT = AIOK = sub = null;
    xBusy = mBusy = false;
    app = hint = err = RB = '';
    view.replaceChildren(); titleEl.textContent = 'TA 的手機'; subEl.textContent = '';
  }
  function retire() {
    if (retired) return;
    retired = true; cid = ''; discard();
    view.textContent = '帳號已變更，請重新打開角色手機。';
  }
  function nextExpiry() {
    var when = CAL && Number.isFinite(CAL.diaryUntil) ? CAL.diaryUntil : Infinity;
    [P && P.privacy, D && D.list && D.list.privacy].forEach(function (state) {
      if (state && state.enabled && !state.locked && Number.isFinite(state.until)) when = Math.min(when, state.until);
    });
    return when;
  }
  function changed() {
    if (watching && ownerCurrent()) load();
    else { discard(); pending = true; }
  }
  function expired() {
    if (!ownerCurrent()) { retire(); return true; }
    if (nextExpiry() > Date.now()) return false;
    changed();
    return true;
  }
  function planExpiry() {
    clearTimeout(expires);
    var left = nextExpiry() - Date.now();
    if (Number.isFinite(left)) expires = setTimeout(function () {
      if (!expired()) planExpiry();
    }, Math.max(0, Math.min(2147483647, left)));
  }
  function receive(promise, done, fail) {
    var stamp = revision, id = cid;
    function current() { return stamp === revision && id === cid && !expired(); }
    return promise.then(function (value) {
      if (current()) return done(value);
    }, function (reason) {
      if (current() && fail) return fail(reason);
    });
  }
  function revoke(target) {
    // 一次只結束指定的授權，日記和手機各自獨立。
    var id = cid;
    discard();
    receive(api(cpath('/privacy/revoke'), { body: { target: target } }), function () {
      if (id === cid) load();
    }, function () {
      err = '這次沒有完成上鎖，請重新打開後再確認。';
      paint();
    });
  }
  function load() {
    if (!ownerCurrent()) { retire(); return; }
    pending = false;
    discard();
    paint();
    if (!cid) { pick(); return; }
    try { sessionStorage.setItem('warmth.taphone.char', cid); } catch (e) { /* 略過 */ }
    receive(api(cpath()), function (c) { ch = c; paint(); }, function () { /* 只用來看養成模式，拿不到就算了 */ });
    receive(api(cpath('/phone')), function (r) {
      P = seen(r); paint();
      if (r && r.privacy && !r.privacy.locked) { loadExtras(); openWanted(); }
    }, function (e) { err = (e && e.status === 404) ? '找不到這位角色' : ((e && e.message) || '打不開'); paint(); });
  }
  // 聊天室「TA 的世界 → 角色日記」：sessionStorage「warmth.taphone.app」＝要直接翻開的 App，用過就拿掉；鎖著的照那個 App 自己的規則說明
  function openWanted() {
    var id = ''; try { id = sessionStorage.getItem('warmth.taphone.app') || ''; sessionStorage.removeItem('warmth.taphone.app'); } catch (e) { id = ''; }
    if (id && id !== app) openApp(id);
  }
  function loadExtras() {
    if (xBusy) return;
    xBusy = true;
    var before = chatRevision;
    receive(api(cpath('/phone/extras')), function (r) {
      xBusy = false;
      if (r && r.locked) { changed(); return; }
      X = seen(r);
      if (before !== chatRevision || !watching) syncChatlog();
      paint();
    }, function () { X = X || { failed: true }; xBusy = false; paint(); });
  }

  // ---------- 換角色 ----------
  function pick() {
    view.innerHTML = '<p class="tp-loading" role="status">讀取角色…</p>';
    titleEl.textContent = 'TA 的手機'; subEl.textContent = '';
    receive(api('/api/characters'), function (list) {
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
    if (expired()) return;
    planExpiry();
    titleEl.textContent = P ? name() + ' 的手機' : 'TA 的手機';
    subEl.textContent = P ? (P.privacy && P.privacy.locked ? '上鎖中' : app ? appLabel(app) : '桌面') : '';
    var wp = wall(P && P.wallpaper);
    var html = '<div class="tp-dev"><div class="tp-scr wp-' + wp + (P && !P.privacy.locked && app ? ' in-app' : '') + '">' +
      '<div class="tp-sb"><span>' + esc(P ? P.clock : '--:--') + '</span><i class="tp-isl" aria-hidden="true"></i><span class="tp-bt">' + svg('sig') + (P ? '<em>' + esc(P.battery) + '%</em>' + battery(P.battery) : '') + '</span></div>' +
      '<div class="tp-body" id="tpbody">' + body() + '</div>' +
      (P && !P.privacy.locked ? '<button type="button" class="tp-homebar" data-a="home" aria-label="回到桌面"><i></i></button>' : '<div class="tp-homebar" aria-hidden="true"><i></i></div>') +
      '</div></div>' + below();
    var sc = $('#tpbody'), top = sc && sc.getAttribute('data-k') === key() ? sc.scrollTop : 0;
    // The calendar can paint again as each half of a week arrives.
    // Keep keyboard focus on the active switch, never a different control.
    var keepClock = app === 'calendar' && document.activeElement === $('#tpbody [data-a=czone]');
    view.innerHTML = html;
    var search=app==='directory' && $('#tpbody [data-dir-find]');
    if(search)search.value=directory.query||'';
    var nextClock = keepClock && $('#tpbody [data-a=czone]');
    if (nextClock) nextClock.focus({preventScroll:true});
    var nb = $('#tpbody');
    if (nb) { nb.setAttribute('data-k', key()); if (top) nb.scrollTop = top; }
    if (app === 'photos' || app === 'feed') lazyUp(nb);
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
  function appLabel(id) { if (id === 'directory') return '聯絡人與紀錄'; var a = P && P.apps ? P.apps.filter(function (x) { return x.id === id; })[0] : null; return a ? a.label : ''; }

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
  // 角色設定裡寫的（TA 的生日、你們的紀念日）標「作者設定」
  function chip(k) { return k === 'ai' ? '<i class="tp-chip ai">AI 生成</i>' : k === 'author' ? '<i class="tp-chip au">作者設定</i>' : '<i class="tp-chip sys">依資料整理</i>'; }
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

  function scheduleSource(type) {
    if (type==='once') return srcLine('data','依指定日期的單日作息安排');
    return type==='weekly' ? srcLine('data','依這一天的每週作息安排') : srcLine('ai', '依 TA 的作息和個性排的');
  }

  function appBody() {
    var day = P.day || { memos: [], searches: [], playlist: [] }, dayAi = !(P.src && P.src.day !== 'ai'), dayWhy = P.why && P.why.day;
    if (app === 'schedule') {
      if (P.src && P.src.schedule === 'template') return noAI('今天的行程', 'schedule', P.why && P.why.schedule);
      var s = P.schedule || [];
      if (!s.length) return empty('今天沒有排行程。');
      return scheduleSource(P.src?.schedule) + '<ol class="tp-tl">' + s.map(function (x) {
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
    if (app === 'calendar') return calendarBody();
    if (app === 'feed') return feedBody();
    if (app === 'directory') return directoryBody();
    if (app === 'diary') return diaryBody();
    if (!X) return empty('讀取中…');
    if (X.failed) return '<div class="tp-pad"><p class="tp-sub">讀不到 ' + esc(name()) + ' 手機裡的這些資料。</p><button type="button" class="tp-pbtn pri" data-a="xreload">再讀一次</button></div>';
    if (app === 'chatlog') {
      var cs = X.chats;
      if (X.checking) return empty('正在核對來往設定…');
      if (X.chatError) return empty('無法確認對話權限。') + '<button type="button" class="tp-pbtn" data-a="chat-reload">再確認</button>';
      if (!cs) return empty('現在還看不到。');
      var peer = X.pairRetry ? '<div class="tp-link-info" role="status"><b>角色對話沒有完成</b><p>可以用目前的模型重試同一組角色，可能用到額度。每天與手機其他功能共用三次重試。</p>' +
        '<button class="tp-pbtn" data-a="regen" data-b="pair" type="button"' + ((RB || RT && !RT.left) ? ' disabled' : '') + '>' +
        (RB === 'pair' ? '重試中…' : RT && !RT.left ? '今日次數已用完' : '重試這段對話') + '</button></div>' : '';
      if (!cs.length && X.src && X.src.chats === 'template') return peer + noAI('今天和身邊的人的聊天', 'extra', X.why);
      if (sub != null && cs[sub]) {
        var t = cs[sub];
        return '<div class="tp-thread"><p class="tp-with">' + esc(t.with) + (t.role ? '<i class="tag">' + esc(t.role) + '</i>' : '') + chip('ai') + '</p><ol>' + (t.lines || []).map(function (l) {
          var me = l.self === true || l.self == null && l.who === 'ta';
          return '<li class="' + (me ? 'me' : 'them') + '"><span class="sr">' + esc(me ? name() + '（這支手機）' : t.with + '（對方）') + '：</span>' + esc(l.text) + '</li>';
        }).join('') + '</ol><p class="tp-sub tp-pad">唯讀：這是 ' + esc(name()) + ' 自己的對話，你只能看。</p></div>';
      }
      if (!cs.length) return peer + empty('目前沒有可查看的對話。');
      return peer + srcLine('ai', '由虛構人物的設定生成。角色來往只顯示最近三天仍能查看的對話。') + '<ul class="tp-chats">' + cs.map(function (c, i) {
        var last = c.lines && c.lines.length ? c.lines[c.lines.length - 1] : null;
        return '<li><button type="button" data-a="sub" data-i="' + i + '"><span class="tp-av">' + esc(Array.from(c.with || '?')[0]) + '</span><span class="mid"><b>' + esc(c.with) + (c.kind === 'ai' ? '<i class="tag">你的角色</i>' : c.role ? '<i class="tag">' + esc(c.role) + '</i>' : '') + '</b><small>' + esc(last ? last.text : '') + '</small></span><time>' + (c.at ? hm(c.at) : '') + '</time></button></li>';
      }).join('') + '</ul>';
    }
    if (app === 'photos') return albumBody();
    if (app === 'track') {
      if (X.src?.track === 'once') return empty('今天使用單日作息，沒有設定地點與移動路線。');
      if (X.src?.track === 'weekly') return empty('今天照每週作息安排，沒有設定地點與移動路線。');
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
    receive(api(cpath('/phone/music')), function (r) {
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
    receive(api('/api/music/search?q=' + encodeURIComponent((x.title + ' ' + (x.artist || '')).trim())), function (list) {
      var u = (Array.isArray(list) ? list : []).filter(function (s) { return s && s.previewUrl; })[0];
      if (!u) { fail('找不到試聽'); return; }
      if (song.audio !== au) return;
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
    var queue = UPQ;
    queue[u] = hostFetch(u).then(function (r) {
      if (!r || !r.ok) throw new Error('x');
      return r.blob();
    }).then(function (b) {
      delete queue[u];
      if (UPQ !== queue || expired()) return null;
      IMG[u] = URL.createObjectURL(b);
      return IMG[u];
    }, function (e) { delete queue[u]; throw e; });
    return UPQ[u];
  }
  function fetchUp(el) {
    var u = el.getAttribute('data-up'), id = el.getAttribute('data-id');
    if (!u) return;
    el.removeAttribute('data-up');
    receive(getUp(u), function (b) {
      if (!b || !el.isConnected) return;
      var im = document.createElement('img');
      im.alt = el.getAttribute('data-alt') || ''; im.decoding = 'async'; im.setAttribute('data-id', id || ''); im.src = b;
      el.parentNode.replaceChild(im, el);
    }, function () { markBad(id); var p = el.parentNode; if (p) broken(p, el); });
  }
  function markBad(id) { if (!id) return; if (AL) AL.bad[id] = 1; if (FD) FD.bad[id] = 1; }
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
    markBad(t.getAttribute('data-id'));
    var p = t.closest('.pic');
    if (p) broken(p, t);
  }, true);
  function openAlbum(more, then) {
    if (!AL || !more) AL = { items: [], next: null, busy: false, loaded: false, err: '', bad: AL ? AL.bad : {}, canTake: false, take: null, conv: null, gate: null, tk: null };
    var a = AL;
    if (a.busy) return;
    a.busy = true; paint();
    receive(api(cpath('/phone/album' + (more && a.next ? '?before=' + encodeURIComponent(a.next) : ''))), function (r) {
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
    receive(api('/api/ai/design', { body: { fast: true, maxTokens: 200, system: '你在扮演這個角色。使用者請你用手機拍一張你現在眼前的東西給對方看。只拍景物、食物、物品或風景，不能拍到任何人、臉或手。只輸出 JSON：{"desc":"照片畫面，一句話，具體寫出拍到什麼、光線與地點","caption":"你配的一句話，角色口吻，20 字以內"}\n' + prof.join('\n') + '\n現在時間：' + (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + hm(now.getTime()), prompt: want ? '想看：' + want : '隨你拍一張今天的日常' } }), function (r) {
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

  // ---------- 行事曆：一個月裡真的約好、真的發生的事（唯讀） ----------
  // 每一筆都標來源（依資料整理／AI 生成／作者設定）。約會、提醒、一起聽點了回到聊天；TA 寫日記的日子點了翻開那一頁日記；
  // 待辦、你的計畫、生日、紀念日只是列出來（不是按鈕）。TA 的行程只看已經生成過的那幾天：還沒到的日子不先編。
  // 看不到的照實說：TA 的行程、日記還看不到時寫「TA 沒有公開」；你關掉「讓 TA 知道你的行程」時，你自己記的待辦不列，底下說明並給「打開設定」。
  var WDS = '日一二三四五六', CK = { social: 'plan', date: 'date', remind: 'remind', todo: 'todo', plan: 'plan', listen: 'listen', diary: 'diary' };   // 其他（生日、紀念日、情侶空間、第 N 天）都算「日子」
  function ymdNow() { var n = new Date(); return n.getFullYear() + '-' + p2(n.getMonth() + 1) + '-' + p2(n.getDate()); }
  function wdOf(d) { return new Date(d + 'T12:00:00').getDay(); }
  function wkStart(d) { return dayShift(d, -wdOf(d)); }
  function monAdd(k, n) { var t = new Date(+k.slice(0, 4), +k.slice(5, 7) - 1 + n, 1); return t.getFullYear() + '-' + p2(t.getMonth() + 1); }
  function calOk(k) { return /^\d{4}-\d{2}$/.test(k) && k >= '1950-01' && k <= '2999-12'; }
  function kcls(k) { return CK[k] || 'day'; }
  // 你在「綁定」選的在一起那天（os/bond.js；只存在這台裝置），行事曆的「在一起第 N 天」從那天算
  function together() { var v = ''; try { v = localStorage.getItem('warmth.together.' + cid) || ''; } catch (e) { v = ''; } return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
  function openCalendar() {
    dropHours();
    var t = /^\d{4}-\d{2}-\d{2}$/.test(String(P && P.date)) ? P.date : ymdNow();
    CAL = { m: {}, busy: {}, err: {}, view: 'week', sel: t, mon: t.slice(0, 7), today: t, conv: null, diary: null, gate: null, share: null, closed: {}, more: false };
    calNeed();
  }
  function refreshCalendar(){
    if (app !== 'calendar' || !CAL) return;
    dropHours();
    // New object invalidates every in-flight month request. Preserve the
    // selected date and view, never another profile's results.
    CAL = { view:CAL.view, sel:CAL.sel, mon:CAL.mon, today:CAL.today, compare:!!CAL.compare,
      m:{}, busy:{}, err:{}, conv:null, diary:null, gate:null, share:null, closed:{}, more:false };
    paint();
    if (watching && ownerCurrent()) calNeed();
  }
  function calKeys() {
    if (CAL.view === 'month') return [CAL.mon];
    var s = wkStart(CAL.sel), e = dayShift(s, 6);
    return s.slice(0, 7) === e.slice(0, 7) ? [s.slice(0, 7)] : [s.slice(0, 7), e.slice(0, 7)];
  }
  // 畫面要用到的月份沒讀過就讀（一週跨兩個月就讀兩個月）
  function calNeed() {
    var c = CAL;
    if (!c) return;
    calKeys().forEach(function (k) {
      if (c.m[k] || c.busy[k] || !calOk(k)) return;
      c.busy[k] = 1; c.err[k] = '';
      var tg = together();
      receive(api(cpath('/phone/calendar?month=' + k + '&hours=1' + (c.compare ? '&clock=role' : '') + (tg ? '&together=' + tg : ''))), function (r) {
        if (CAL !== c) return;
        delete c.busy[k];
        if (r && r.locked) { CAL = null; app = ''; sub = null; reloadPhone(); return; }
        if (r && r.gate) { dropHours(); c.gate = r.gate; paint(); return; }
        if (c.compare && (!r || r.clock !== 'role')) {
          c.err[k] = '還不能核對兩地時間，請重新讀取或先關閉對照。';
          paint();
          return;
        }
        seen(r); r = r || {};
        c.m[k] = { items: Array.isArray(r.items) ? r.items : [], days: r.days || {},
          hoursKey:/^[a-f0-9]{64}$/.test(r.hoursKey || '') ? r.hoursKey : null };
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(r.today))) c.today = r.today;
        c.conv = r.conversationId || c.conv; c.diary = r.diary || c.diary;
        // A week can span two requests. The first expiring grant wins
        // even if the other month has already stopped returning markers.
        if (r.diary && r.diary.shown && Number.isSafeInteger(r.diary.until))
          c.diaryUntil = Math.min(c.diaryUntil || Infinity, r.diary.until);
        c.share = r.share || c.share; c.closed = r.closed || {}; c.more = c.more || !!r.truncated;
        paint();
      }, function (e) { if (CAL !== c) return; delete c.busy[k]; c.err[k] = (e && e.message) || '讀不到行事曆'; paint(); });
    });
  }
  function calDay(d) {
    var r = CAL && CAL.m[d.slice(0, 7)];
    return r ? { items: r.items.filter(function (x) { return x.date === d; }), sched: r.days[d] || null } : null;
  }
  // This optional comparison lives only in the visible calendar. No
  // selected duration, personal preference or slot is saved into P.
  function dropHours() {
    const x=CAL?.hours;
    if (!x) return;
    CAL.hours=null;
    clearTimeout(x.recheck);clearTimeout(x.deadline);clearTimeout(x.timeout);
    x.ctrl?.abort();
    if (x.review && !x.saving) cancelReview(x.review.ticket,x.who);
  }
  function hoursLabel(times) {
    const [a,b]=times;
    const z=v=>'UTC'+(v<0?'−':'+')+p2(Math.floor(Math.abs(v)/60))+':'+p2(Math.abs(v)%60);
    return mdOf(a.date)+' '+a.time+(a.offset!==b.offset?' '+z(a.offset):'')+
      ' – '+(a.date!==b.date?mdOf(b.date)+' ':'')+b.time+' '+z(b.offset);
  }
  const timesPerPage=x=>x.offer?2:3;
  function scrollHours(target) {
    // Only scroll the phone's own pane. Keep the start of the time list
    // below its sticky calendar header, including with larger system text.
    const area=$('#tpbody'),head=$('#tpbody .tp-ah'),section=$('#tpbody '+target);
    if (!area || !head || !section) return;
    area.scrollTop+=section.getBoundingClientRect().top-head.getBoundingClientRect().bottom-8;
  }
  function hoursBody() {
    const x=CAL.hours;
    const key=CAL.m[CAL.sel.slice(0,7)]?.hoursKey;
    if (!key) return '';
    const toggle='<button type="button" class="tp-chours" data-a="chours" aria-expanded="'+!!x+
      '"><b>一起找時間</b><span>'+(x?'收起':'未來 24 小時')+'</span></button>';
    if (!x) return toggle;
    if (x.hold) return toggle+'<section class="tp-hours" aria-label="預留時間">'+holdBody(x)+'</section>';
    const options=[30,60,90,120].map(n=>'<button type="button" data-a="chlength" data-n="'+n+
      '" class="'+(n===x.minutes?'on':'')+'" aria-pressed="'+(n===x.minutes)+'">'+n+' 分</button>').join('');
    const prefix=toggle+'<section class="tp-hours" aria-label="一起找時間">'+
      '<p>從下一個整點或半點起，查 24 小時內的空檔。</p>'+
      '<div class="tp-tabs" role="group" aria-label="時長">'+options+'</div>'+
      '<button type="button" data-a="chpersonal" role="switch" class="tp-clocks" aria-checked="'+x.personal+'">'+
      '<b>比對我的餘溫行事曆</b><i aria-hidden="true"></i></button>'+
      '<p>只在本機核對，不會告訴角色、建立活動或傳送邀請。</p>';
    const answer=x.answer;
    let middle='';
    if (x.busy) middle='<p role="status">正在比對時間…</p>';
    else if (x.error) middle='<p role="alert">'+esc(x.error)+'</p>';
    else if (answer) {
      const {slots,club,world}=answer;
      const scope=['角色作息與約定',club&&'社團',world&&'世界活動',x.personal&&'我的行事曆'].filter(Boolean);
      middle='<div class="tp-hours-result" tabindex="-1"><p role="status">'+
        (slots.length?'找到 '+slots.length+' 個可選的開始時間':'這段期間沒有完整的可選時段')+'</p>'+
        '<p>已比對'+scope.join('、')+'。'+(!x.personal?'未查你的個人行程。':'')+'</p>';
      const step=timesPerPage(x),offset=x.page*step;
      if (slots.length) {
        middle+='<ol start="'+(offset+1)+'">'+slots.slice(offset,offset+step).map((s,i)=>{
          const role=hoursLabel(s.role),device=hoursLabel(s.device);
          return '<li><strong>'+(role===device?'兩地 ':'TA ')+esc(role)+'</strong>'+
            (role===device?'':'<span>你 '+esc(device)+'</span>')+
            '<small>'+(s.basis==='saved'?'依當天行程':'依平常作息推估')+(s.allDay?' · 當天另有整日事項':'')+'</small>'+
            (x.offer?'<button type="button" class="tp-hold-pick" data-a="chhold" data-i="'+(offset+i)+
              '" aria-label="預留 '+esc(device)+'，查看私人待辦">預留這段時間</button>':'')+'</li>';
        }).join('')+'</ol>';
        if (slots.length>step) middle+='<div class="tp-hour-nav">'+
          '<button type="button" data-a="chprev"'+(!offset?' disabled':'')+'>上一頁</button>'+
          '<span>'+(x.page+1)+' / '+Math.ceil(slots.length/step)+'</span>'+
          '<button type="button" data-a="chnext"'+(offset+step>=slots.length?' disabled':'')+'>下一頁</button></div>';
      }
      middle+='</div>';
    }
    return prefix+middle+'<button type="button" data-a="chcheck" class="tp-pbtn pri wide"'+
      (x.busy?' disabled':'')+'>'+(x.busy?'核對中…':x.error||answer?'再查一次':x.personal?'找雙方的空檔':'查看 TA 的空檔')+
      '</button></section>';
  }
  function holdBody(x) {
    const h=x.review;
    if (!h) return '<p role="status">正在重新核對兩份行程…</p>'+
      '<button type="button" data-a="chcancel" class="tp-pbtn wide">取消</button>';
    const slot=h.slot,role=hoursLabel(slot.role),device=hoursLabel(slot.device);
    const lines='<p><strong>你 '+esc(device)+'</strong></p>'+
      (role===device?'':'<p>TA '+esc(role)+'</p>');
    return '<div class="tp-hold" tabindex="-1"><h3>加入私人待辦？</h3>'+lines+
      '<p>標題「預留時間」，共 '+x.minutes+' 分鐘。只記在你的餘溫待辦，不會通知角色或修改對方行程。</p>'+
      (slot.allDay?'<p>當天另有整日事項。</p>':'')+
      (slot.basis==='routine'?'<p>角色時段依平常作息推估。</p>':'')+
      (h.state==='removed'?'<p>這筆待辦曾經刪除。確認後會重新加入。</p>':'')+
      '<button type="button" data-a="chsave" class="tp-pbtn pri wide"'+(x.saving?' disabled':'')+'>'+
      (x.saving?'正在儲存…':h.state==='removed'?'確認重新加入':'確認加入私人待辦')+'</button>'+
      '<button type="button" data-a="chcancel" class="tp-pbtn wide"'+(x.saving?' disabled':'')+'>取消</button></div>';
  }
  function cancelReview(ticket,who) {
    if (ticket && ownerCurrent() && who===cid) {
      api(cpath('/phone/hold'),{body:{action:'cancel',ticket}}).catch(()=>{ /* short-lived local ticket */ });
    }
  }
  function endHold(x,error) {
    if (!x || CAL?.hours!==x) return;
    dropHours();
    CAL.hours={minutes:x.minutes,page:0,personal:true,error};
    showHours('chcheck');
    scrollHours('.tp-chours');
  }
  async function reviewHold(c,old,index) {
    if (!old.personal || !old.offer || !old.answer?.slots[index] || old.hold) return;
    const again='時間或可見範圍已變更，請重新查詢。';
    if (old.until<=Date.now()) return endHold(old,again);
    const who=cid, expected=JSON.stringify(old.answer.slots[index]);
    dropHours();
    const x=c.hours={hold:true,personal:true,minutes:old.minutes,page:0,ctrl:new AbortController()};
    const active=()=>c===CAL && c.hours===x && who===cid && watching && !document.hidden &&
      ownerCurrent() && !expired() && app==='calendar' && !x.ctrl.signal.aborted;
    const sent=Date.now();
    x.timeout=setTimeout(()=>endHold(x,'核對逾時，請重新查詢。'),12000);
    showHours('chcancel');
    scrollHours('.tp-chours');
    try {
      const h=await api(cpath('/phone/hold'),{body:{action:'review',offer:old.offer,index},signal:x.ctrl.signal});
      clearTimeout(x.timeout);
      if (!active()) {cancelReview(h?.ticket,who);return;}
      if (h?.title!=='預留時間' || h.minutes!==x.minutes || typeof h.ticket!=='string' ||
          !['ready','removed'].includes(h.state) || !Number.isSafeInteger(h.validFor) || h.validFor<1 ||
          h.validFor>60000 || JSON.stringify(h.slot)!==expected) {
        cancelReview(h?.ticket,who);
        return endHold(x,again);
      }
      x.review=h;x.who=who;x.until=Math.min(old.until,sent+h.validFor);
      if (x.until<=Date.now()) return endHold(x,again);
      x.deadline=setTimeout(()=>endHold(x,'確認已到期，請重新查詢。'),x.until-Date.now());
      showHours();
      $('#tpbody .tp-hold')?.focus({preventScroll:true});
      scrollHours('.tp-chours');
    } catch(e) {
      if (active()) endHold(x,e?.status===409?e.message:'暫時無法核對待辦，請重試。');
    }
  }
  async function saveHold(x) {
    if (!x?.review || x.saving || x.who!==cid || !ownerCurrent() || expired()) return;
    if (x.until<=Date.now()) return endHold(x,'確認已到期，請重新查詢。');
    const who=cid, rev=revision;
    const active=()=>who===cid && rev===revision && ownerCurrent() && watching && !document.hidden &&
      app==='calendar' && !expired();
    x.saving=true;
    clearTimeout(x.deadline);
    showHours();
    const uncertain='請先檢查餘溫待辦，確認是否已經加入。';
    // A successful local transaction may have already refreshed the
    // calendar before its reply arrives. Give the user a way to check
    // without suggesting a second write or reopening a dismissed panel.
    const report=message=>{
      if (!active()) return;
      if (CAL?.hours===x) endHold(x,message);
      else toast(uncertain);
    };
    x.timeout=setTimeout(()=>report(uncertain),12000);
    try {
      const r=await api(cpath('/phone/hold'),{body:{action:'save',ticket:x.review.ticket,confirm:true},
        signal:x.ctrl.signal});
      if (!active()) return;
      if (r?.saved!==true) return report(uncertain);
      if (CAL?.hours===x) refreshCalendar();
      toast('已加入私人待辦「預留時間」');
    } catch(e) {
      report(e?.status===409?e.message:uncertain);
    }
  }
  function showHours(target) {
    paint();
    if (target) $('#tpbody [data-a="'+target+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  function changeHours(action,b) {
    if (!watching || document.hidden || app!=='calendar' || !CAL || CAL.gate) return;
    const key=CAL.m[CAL.sel.slice(0,7)]?.hoursKey;
    if (!key) return;
    const x=CAL.hours;
    if (x?.saving) return;
    if (action==='chours') {
      if (x) dropHours();
      else CAL.hours={minutes:60,personal:false,page:0};
      showHours(action);
      if (CAL.hours) scrollHours('.tp-chours');
      return;
    }
    if (!x) return;
    if (action==='chcancel' && x.hold) return endHold(x);
    if (action==='chsave' && x.hold) return saveHold(x);
    if (x.hold) return;
    if (action==='chhold') return reviewHold(CAL,x,Number(b.dataset.i));
    if (action==='chlength'||action==='chpersonal') {
      const length=action==='chlength'?Number(b.dataset.n):x.minutes;
      if (![30,60,90,120].includes(length)) return;
      dropHours();
      CAL.hours={minutes:length,personal:action==='chpersonal'?!x.personal:x.personal,page:0};
      paint();
      scrollHours('.tp-chours');
      $(action==='chpersonal'?'[data-a=chpersonal]':'[data-a=chlength][aria-pressed=true]')?.focus({preventScroll:true});
      return;
    }
    if ((action==='chprev'||action==='chnext') && x.answer) {
      if (Date.now()>=x.until) {dropHours();return showHours('chours');}
      const n=x.page+(action==='chnext'?1:-1);
      if (n>=0 && n*timesPerPage(x)<x.answer.slots.length) {
        x.page=n;
        showHours(action);
        if (!$('#tpbody [data-a="'+action+'"]:not(:disabled)'))
          $('#tpbody .tp-hours-result')?.focus({preventScroll:true});
        scrollHours('.tp-hours-result');
      }
      return;
    }
    if (action!=='chcheck'||x.busy) return;
    dropHours();
    const state=CAL.hours={minutes:x.minutes,personal:x.personal,busy:true,page:0,ctrl:new AbortController()};
    paint();
    checkHours(CAL,state,key);
  }
  async function checkHours(c,x,key) {
    const current=()=>CAL===c && c.hours===x && watching && !document.hidden &&
      app==='calendar' && !expired() && !x.ctrl.signal.aborted;
    const stop=error=>{
      if (CAL!==c || c.hours!==x) return;
      dropHours();
      CAL.hours={minutes:x.minutes,personal:x.personal,page:0,error};
      showHours('chcheck');
      scrollHours('.tp-chours');
    };
    const changed='可見範圍或作息已變更，請重新核對。';
    const wait='比對中斷，請檢查行事曆或稍後再試。';
    const body={key,minutes:x.minutes,personal:x.personal,...(x.personal?{hold:true}:{})};
    const lookup=async()=>{
      x.timeout=setTimeout(()=>stop(wait),12000);
      const sent=Date.now();
      const data=await api(cpath('/phone/hours'),{body,signal:x.ctrl.signal});
      clearTimeout(x.timeout);
      if (!current()) return null;
      if (data?.minutes!==x.minutes || data.personal!==x.personal || !Array.isArray(data.slots) ||
          data.slots.length>48 || !Number.isSafeInteger(data.validFor) || data.validFor<1 || data.validFor>120000)
        throw Error('incomplete');
      const {validFor,offer,...answer}=data;
      x.offer=x.personal && typeof offer==='string' && offer.length<=64 ? offer : null;
      x.until=Math.min(x.until||Infinity,sent+validFor);
      if (Date.now()>=x.until) throw Error('expired');
      return answer;
    };
    try {
      const answer=await lookup();
      if (!answer || !current()) return;
      const stamp=JSON.stringify(answer);
      const verify=async()=>{
        if (!current()) return;
        try {
          const fresh=await lookup();
          if (!current()) return;
          if (!fresh || JSON.stringify(fresh)!==stamp) return stop(changed);
          if (x.busy) {
            x.answer=fresh;x.busy=false;
            showHours();
            $('#tpbody .tp-hours-result')?.focus({preventScroll:true});
            scrollHours('.tp-hours-result');
          }
          clearTimeout(x.deadline);
          x.deadline=setTimeout(()=>stop('空檔預覽已到期，請重新查詢。'),Math.max(0,x.until-Date.now()));
          x.recheck=setTimeout(verify,15000);
        } catch(e) { if (current()) stop(e?.status===409?changed:wait); }
      };
      // A held response must not flash a withdrawn result onto the screen.
      await verify();
    } catch(e) { if (current()) stop(e?.status===409?changed:wait); }
  }
  function calendarBody() {
    if (!CAL) return empty('讀取中…');
    if (CAL.gate) return empty(CAL.gate.hint || '現在還看不到。');
    var h = '<div class="tp-chead"><div class="tp-tabs two" role="tablist" aria-label="行事曆的看法">' + [['week', '週'], ['month', '月']].map(function (t) {
      var on = t[0] === CAL.view;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-a="cview" data-v="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div><button type="button" class="tp-ctoday" data-a="ctoday">今天</button></div>' + calNav();
    var clocks = '<button type="button" class="tp-clocks" role="switch" aria-label="兩地時間" aria-checked="' +
      !!CAL.compare + '" data-a="czone"><b>兩地時間</b><span>' +
      (CAL.compare ? '按 TA 當地日期排列' : '對照 TA 和你的裝置') +
      '</span><i aria-hidden="true"></i></button>';
    return h + clocks + hoursBody() + (CAL.view === 'week' ? calWeek() : calMonth()) + calAgenda() + calFoot();
  }
  function calNav() {
    var wk = CAL.view === 'week', t;
    if (wk) {
      var s = wkStart(CAL.sel), e = dayShift(s, 6);
      t = '<b>' + mdOf(s) + ' – ' + mdOf(e) + '</b><small>' + Number(s.slice(0, 4)) + ' 年' + (s.slice(0, 4) !== e.slice(0, 4) ? '–' + Number(e.slice(0, 4)) + ' 年' : '') + '</small>';
    } else t = '<b>' + Number(CAL.mon.slice(0, 4)) + ' 年 ' + Number(CAL.mon.slice(5, 7)) + ' 月</b>';
    return '<div class="tp-cnav"><button type="button" data-a="cmove" data-n="-1" aria-label="' + (wk ? '上一週' : '上個月') + '">' + svg('back') + '</button><div class="tt" aria-live="polite">' + t + '</div>' +
      '<button type="button" class="nx" data-a="cmove" data-n="1" aria-label="' + (wk ? '下一週' : '下個月') + '">' + svg('back') + '</button></div>';
  }
  function calWeek() {
    var s = wkStart(CAL.sel), h = '<div class="tp-cweek" role="group" aria-label="這一週">';
    for (var i = 0; i < 7; i++) h += calCell(dayShift(s, i), true);
    return h + '</div>';
  }
  function calMonth() {
    var k = CAL.mon, lead = wdOf(k + '-01'), len = new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();
    var h = '<div class="tp-cmon" role="group" aria-label="' + Number(k.slice(0, 4)) + ' 年 ' + Number(k.slice(5, 7)) + ' 月">' + WDS.split('').map(function (w) { return '<span class="wd" aria-hidden="true">' + w + '</span>'; }).join('');
    for (var i = 0; i < lead; i++) h += '<span aria-hidden="true"></span>';
    for (var j = 1; j <= len; j++) h += calCell(k + '-' + p2(j), false);
    return h + '</div>';
  }
  // 一天一格：寬 40px（手機螢幕只放得下七格 40px），高至少 44px；小圓點是這天有哪幾類事（最多三種顏色）
  function calCell(d, wk) {
    var x = calDay(d), on = d === CAL.sel, td = d === CAL.today, got = {}, dots = '', n = 0;
    (x ? x.items : []).forEach(function (it) { var k = kcls(it.kind); if (!got[k] && n < 3) { got[k] = 1; n++; dots += '<i class="k-' + k + '"></i>'; } });
    var lbl = Number(d.slice(5, 7)) + ' 月 ' + Number(d.slice(8)) + ' 日，星期' + WDS.charAt(wdOf(d)) + (td ? '，今天' : '') + (x ? (x.items.length ? '，' + x.items.length + ' 件事' : '，沒有排什麼') : '');
    return '<button type="button" class="tp-cday' + (on ? ' on' : '') + (td ? ' td' : '') + '" data-a="cday" data-d="' + d + '" aria-pressed="' + on + '"' + (td ? ' aria-current="date"' : '') + ' aria-label="' + esc(lbl) + '">' +
      (wk ? '<small aria-hidden="true">' + WDS.charAt(wdOf(d)) + '</small>' : '') + '<b aria-hidden="true">' + Number(d.slice(8)) + '</b><span class="dots" aria-hidden="true">' + dots + '</span></button>';
  }
  function calAgenda() {
    var d = CAL.sel, k = d.slice(0, 7), x = calDay(d);
    var h = '<h3 class="tp-cdh">' + Number(d.slice(5, 7)) + ' 月 ' + Number(d.slice(8)) + ' 日<span>星期' + WDS.charAt(wdOf(d)) + '</span>' + (d === CAL.today ? '<i class="tag">今天</i>' : '') + '</h3>';
    if (!x) return h + (CAL.err[k] ? '<div class="tp-pad"><p class="tp-sub">' + esc(CAL.err[k]) + '</p><button type="button" class="tp-pbtn pri" data-a="creload">再讀一次</button></div>' : empty('讀取中…'));
    if (x.items.length) h += '<ul class="tp-cag">' + x.items.map(calRow).join('') + '</ul>';
    else {
      var nx = calNext(d);
      h += '<p class="tp-cnone">這天沒有約好的事，也沒有留下紀錄。</p>' + (nx ? '<button type="button" class="tp-cnext" data-a="cday" data-d="' + esc(nx.date) + '"><span>下一件<b>' + esc(mdOf(nx.date)) + '・' + esc(nx.title) + '</b></span>' + svg('back') + '</button>' : '');
    }
    return h + calSched(d, x.sched);
  }
  // 讀過的月份裡，這天之後的第一件事（空白的日子給一個「下一件」，點了跳過去）
  function calNext(d) {
    var best = null;
    Object.keys(CAL.m).forEach(function (k) { CAL.m[k].items.forEach(function (it) { if (it.date > d && (!best || it.date < best.date)) best = it; }); });
    return best;
  }
  function calClock(it) {
    var v = it.clock;
    if (!CAL.compare || !v || !it.time || !Number.isInteger(v.here) || !Number.isInteger(v.there)) return '';
    function offset(minutes) {
      var n = Math.abs(minutes);
      return 'UTC' + (minutes < 0 ? '−' : '+') + Math.floor(n / 60) + (n % 60 ? ':' + p2(n % 60) : '');
    }
    var here = esc(String(v.date).replace(/-/g, '/')) + ' ' + esc(v.time);
    return '<small class="tp-twin">TA ' + offset(v.there) + ' · 你 ' + offset(v.here) + '<br>你的裝置 ' + here + '</small>';
  }
  function calRow(it) {
    var k = kcls(it.kind), conv = it.ref && it.ref.conv, tap = '', st = '';
    if (it.kind === 'remind' && it.state === 'failed') st = '<i class="tag no">沒有送出</i>';
    else if ((it.kind === 'plan' || it.kind === 'todo') && it.state === 'done') st = '<i class="tag ok">完成了</i>';
    if ((it.kind === 'date' || it.kind === 'remind' || it.kind === 'listen') && conv) tap = 'data-a="tochat" data-c="' + esc(conv) + '"';
    else if (it.kind === 'diary' && it.ref && it.ref.date) tap = 'data-a="cdiary" data-d="' + esc(it.ref.date) + '"';
    var inner = '<span class="t">' + esc(it.time || '整天') + '</span><span class="w"><b>' + esc(it.title) + '</b>' + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') +
      calClock(it) + '<span class="cs">' + chip(it.gen || it.src) + st + (tap ? '<i class="to">' + (it.kind === 'diary' ? '翻開日記' : '回到聊天') + '</i>' : '') + '</span></span>';
    return '<li class="k-' + k + '">' + (tap ? '<button type="button" ' + tap + '>' + inner + svg('back', 'go') + '</button>' : '<div class="row">' + inner + '</div>') + '</li>';
  }
  function calSched(d, s) {
    var h = '<h3 class="tp-sech">' + esc(name()) + ' 這天的行程</h3>';
    if (CAL.closed && CAL.closed.schedule) return h + '<p class="tp-cnote tp-cpriv"><b>TA 沒有公開</b>' + esc(CAL.closed.schedule) + '</p>';
    if (s && s.clockGap) {
      h += '<p class="tp-cnote">這天有無法換算的當地時刻，已略過該時段。原行程仍保留。</p>';
      if (!s.rows.length) return h;
    }
    if (s && ['ai','weekly','once'].includes(s.sched) && s.rows && s.rows.length) return h + scheduleSource(s.sched) + '<ol class="tp-tl tp-csch">' + s.rows.map(function (x) {
      return '<li><span class="t">' + esc(x.time) + '</span><div><b>' + esc(x.activity) + (x.place ? '<em>＠' + esc(x.place) + '</em>' : '') + '</b>' + calClock(x) + '</div></li>';
    }).join('') + '</ol>';
    if (s && s.sched === 'template') return h + (d === CAL.today ? noAI('今天的行程', 'schedule', P && P.why && P.why.schedule) : '<p class="tp-cnote">這天留下的是沒接上 AI 時的範本行程，不是 TA 排的，所以不顯示。</p>');
    if (d > CAL.today) return h + '<p class="tp-cnote">TA 的行程到了那天才會排，不會先替還沒到的日子編好。</p>';
    return h + '<p class="tp-cnote">這天沒有留下 TA 的行程。</p>';
  }
  function calFoot() {
    var dy = CAL.diary, sh = CAL.share, n = [], box = '';
    // 你關掉了「讓 TA 知道你的行程」：TA 的手機上不會有你自己記的待辦（TA 幫你記的照列）。照實說，給真的按鈕去設定
    if (sh && sh.todos === false) box = '<div class="tp-cshare" role="note"><p><b>你自己記的待辦不在這裡</b>你在設定裡關掉了「讓 TA 知道你的行程」，所以 TA 的行事曆只有 TA 幫你記的待辦。</p>' +
      '<button type="button" class="tp-pbtn" data-a="cshare">打開設定</button></div>';
    if (dy && !dy.shown) n.push(dy.why === 'privacy' ? '<b>TA 沒有公開日記</b>：' + esc(name()) + ' 的日記上鎖了，所以這裡不列 TA 寫日記的日子。' : '日記還沒解鎖' + (dy.hint ? '（' + esc(dy.hint) + '）' : '') + '；解鎖之後，這裡也會列出 TA 寫日記的日子。');
    if (CAL.compare) n.push('有時間的項目按 TA 的日期和時間排列，下方對照裝置時間。生日、紀念日與全天事項保留原日期。只在本次開啟行事曆時對照。');
    if (CAL.more) n.push('這段時間的事太多，只列出前面的一部分。');
    n.push('這裡只整理真的紀錄：你們約好和去過的地方、TA 答應的提醒、待辦、你的計畫、生日和紀念日、一起聽的歌、TA 寫的日記。' +
      (sh && sh.todos !== false ? '你自己記的待辦也在，因為你開著「讓 TA 知道你的行程」。' : ''));
    return box + '<div class="tp-cfoot">' + n.map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</div>';
  }
  function calMove(n) {
    if (!CAL || !n) return;
    dropHours();
    if (CAL.view === 'week') {
      var s = dayShift(CAL.sel, 7 * n);
      if (!calOk(s.slice(0, 7))) return;
      CAL.sel = s; CAL.mon = s.slice(0, 7);
    } else {
      var k = monAdd(CAL.mon, n);
      if (!calOk(k)) return;
      CAL.mon = k; CAL.sel = CAL.today.slice(0, 7) === k ? CAL.today : k + '-01';
    }
    calNeed(); paint();
  }
  function calPick(d) {
    if (!CAL || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    dropHours();
    CAL.sel = d;
    if (CAL.view === 'month') CAL.mon = d.slice(0, 7);
    calNeed(); paint();
  }
  // TA 寫日記的那天：直接翻開那一頁日記（「返回」回到行事曆）；日記的規則照日記自己的（沒解鎖的那天要答一題）
  function calDiary(d) {
    if (!CAL || CAL.gate || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    var a = (P.apps || []).filter(function (x) { return x.id === 'diary'; })[0];
    if (!a || a.state !== 'open') { toast((a && a.hint) || '日記現在還看不到'); return; }
    api(cpath('/phone/open'), { body: { app: 'diary' } }).catch(function () { /* 只是記一筆 */ });
    // Navigation back must not restore a cached permission snapshot.
    // Keep just the view so pending month reads cannot refill it either.
    var selection = { view:CAL.view, sel:CAL.sel, mon:CAL.mon, today:CAL.today, compare:!!CAL.compare };
    dropHours();
    CAL = null;
    app = 'diary'; sub = null; openDiary(); D.calendar = selection; openDay(d);
    var b = $('#tpbody'); if (b) b.scrollTop = 0;
  }

  // ---------- 動態：TA 在朋友圈和 ANGEL.NET 發的貼文 ----------
  // 朋友圈照朋友圈自己的封鎖規則（看不到就照實說原因、帶到黑名單）；ANGEL.NET 照它自己的動態（封鎖的看不到，每則標 genLabel），只列公開的。
  // 朋友圈貼文的來源：posts.gen。沒接上 AI 時的範本（'mock'，或舊的、跟範本句一字不差的）不是 TA 寫的：後端不給，這裡只說有幾則（r.hidden）。
  var FTABS = [['moments', '朋友圈'], ['angel', 'ANGEL.NET']];
  function openFeed(tab) {
    FD = { tab: tab === 'angel' ? 'angel' : 'moments', d: {}, busy: {}, err: {}, bad: FD ? FD.bad : {} };
    feedLoad(FD.tab, false);
  }
  function feedLoad(src, more) {
    var f = FD;
    if (!f || f.busy[src]) return;
    var cur = f.d[src], nx = more && cur ? cur.next : null;
    if (more && !nx) return;
    f.busy[src] = 1; f.err[src] = '';
    if (more) paint();
    receive(api(cpath('/phone/feed?src=' + src + (nx ? '&before=' + encodeURIComponent(nx.before) + '&beforeId=' + encodeURIComponent(nx.beforeId) : ''))), function (r) {
      if (FD !== f) return;
      delete f.busy[src];
      if (r && r.locked) { FD = null; app = ''; sub = null; reloadPhone(); return; }
      r = r || {};
      r.posts = Array.isArray(r.posts) ? r.posts : [];
      if (nx && cur) { cur.posts = cur.posts.concat(r.posts); cur.next = r.next || null; } else f.d[src] = r;
      paint();
    }, function (e) { if (FD !== f) return; delete f.busy[src]; f.err[src] = (e && e.message) || '讀不到動態'; paint(); });
  }
  function feedBody() {
    var tab = FD ? FD.tab : 'moments';
    var h = '<div class="tp-tabs two" role="tablist" aria-label="動態">' + FTABS.map(function (t) {
      var on = t[0] === tab;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-a="ftab" data-t="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    if (!FD) return h + empty('讀取中…');
    var r = FD.d[tab];
    if (!r) return h + (FD.err[tab] ? '<div class="tp-pad"><p class="tp-sub">' + esc(FD.err[tab]) + '</p><button type="button" class="tp-pbtn pri" data-a="freload">再讀一次</button></div>' : empty('讀取中…'));
    if (r.gate) return h + empty(r.gate.hint || '現在還看不到。');
    return h + (tab === 'angel' ? angelBody(r) : momentsBody(r));
  }
  function when(ts) {
    var d = new Date(Number(ts) || 0);
    return (d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm(d.getTime());
  }
  function thumb(u, id) {
    if (FD && FD.bad[id]) return '<span class="pic broken"><span class="txt">這張圖讀不到了</span></span>';
    var up = /^\/uploads\//.test(u);
    return '<span class="pic">' + (up && !IMG[u] ? '<i class="ld" data-up="' + esc(u) + '" data-id="' + esc(id) + '" data-alt=""></i>' : '<img alt="" src="' + esc(up ? IMG[u] : u) + '" loading="lazy" decoding="async" data-id="' + esc(id) + '">') + '</span>';
  }
  // 標籤只有兩種：ANGEL.NET 依資料整理的（gen 'sys'）標「依資料整理」，其他都是模型寫的「AI 生成」（範本後端不給）。
  // ANGEL.NET 的每一則有「看這則」：在 ANGEL.NET 打開這則貼文（留言、按讚在那裡）
  function postCard(p, ang, acc) {
    var ck = ang && p.gen === 'sys' ? 'sys' : 'ai', likes = Number(p.likes) || 0, cmts = Number(p.comments) || 0;
    var th = (Array.isArray(p.images) ? p.images : []).slice(0, 3).map(function (u, i) { return thumb(String(u), p.id + ':' + i); }).join('');
    return '<li class="tp-post"><header><time>' + esc(when(p.at)) + '</time>' + chip(ck) + '</header>' +
      '<p class="tx">' + nl(p.text) + '</p>' + (p.basis ? '<p class="bs">' + esc(p.basis) + '</p>' : '') +
      (p.quote ? '<div class="qt">' + (p.quote.gone ? '<span class="gone">引用的貼文已經看不到了</span>' : (p.quote.name ? '<b>' + esc(p.quote.name) + '</b>' : '') + esc(p.quote.text)) + '</div>' : '') +
      (th ? '<div class="th">' + th + '</div>' : '') +
      '<footer><span>' + svg('heart') + likes + '<span class="sr"> 個讚</span></span><span>' + svg('cmt') + cmts + '<span class="sr"> 則留言</span></span>' +
      (ang && acc ? '<button type="button" class="tp-fpost" data-a="fpost" data-id="' + esc(acc) + '" data-p="' + esc(p.id) + '">看這則<span class="sr">（在 ANGEL.NET 打開）</span></button>' : '') + '</footer></li>';
  }
  // 沒接上 AI 時的範本：不列出，只說有幾則、為什麼（沒有設定 AI 時給「去設定 AI」）
  function tplNote(n, none) {
    n = Number(n) || 0;
    if (!n) return '';
    var t = none ? name() + ' 在朋友圈還沒有 AI 寫的動態。之前的 ' + n + ' 則是沒接上 AI 時自動留下的範本句，不是 TA 寫的，所以不列出。'
      : '另外有 ' + n + ' 則是沒接上 AI 時自動留下的範本句，不是 TA 寫的，所以不列在這裡。';
    return '<div class="tp-tplnote" role="note">' + svg('info') + '<p>' + esc(t) + (AIOK === false ? '</p><button type="button" class="tp-pbtn" data-a="setai">去設定 AI</button>' : '</p>') + '</div>';
  }
  function feedMore(src, r) {
    if (!r.next) return '';
    var busy = !!FD.busy[src];
    return '<button type="button" class="tp-more" data-a="fmore"' + (busy ? ' disabled' : '') + '>' + (busy ? '讀取中…' : '載入更早的貼文') + '</button>';
  }
  // 朋友圈看不到 TA：照實說是哪一種（拉黑、被封鎖、刪除好友、取消關注、隱藏），帶到黑名單（我的 → 好友與關係 → 黑名單）
  function feedOff(o) {
    var n = esc(name()), why = o && o.why, t, fix;
    if (why === 'blocked') { t = '你把 ' + n + ' 拉黑了，也勾了「同時隱藏動態與推薦」，所以朋友圈看不到 TA 的貼文。'; fix = '到黑名單可以解除拉黑。'; }
    else if (why === 'blockedMe') { t = n + ' 把你拉黑了' + (o.until ? '（到 ' + esc(when(o.until)) + '）' : '') + '，這段時間朋友圈看不到 TA 的貼文。'; fix = '黑名單裡看得到還剩多久，也可以送朋友驗證。'; }
    else if (why === 'unfriend') { t = '你刪除了 ' + n + ' 的好友，所以朋友圈看不到 TA 的貼文。'; fix = '到黑名單可以加回好友。'; }
    else if (why === 'unfollow') { t = '你取消關注了 ' + n + '，所以朋友圈看不到 TA 的貼文。'; fix = '到黑名單可以恢復。'; }
    else if (why === 'hidden') { t = '你隱藏了 ' + n + ' 的動態，所以朋友圈看不到 TA 的貼文。'; fix = '到黑名單可以取消隱藏。'; }
    else { t = '朋友圈現在看不到 ' + n + ' 的貼文。'; fix = '到黑名單看看是哪一種限制。'; }
    return '<div class="tp-noai tp-off" role="status"><b>朋友圈看不到 TA</b><p class="why">' + t + '</p><div class="acts"><button type="button" class="tp-pbtn" data-a="fblock">打開黑名單</button></div><p class="left">' + fix + '（我的 → 好友與關係 → 黑名單）</p></div>';
  }
  function momentsBody(r) {
    var go = '<div class="tp-fact"><button type="button" class="tp-pbtn pri wide" data-a="fmoments">在朋友圈打開</button></div>';
    if (r.off) return feedOff(r.off);
    if (!r.posts.length && !r.next) return (r.hidden ? tplNote(r.hidden, true) : empty(name() + ' 還沒在朋友圈發過動態。')) + go;
    return '<p class="tp-fnote">' + esc(name()) + ' 自己發的朋友圈。看留言、按讚要到朋友圈。</p>' + tplNote(r.hidden, false) + '<ul class="tp-feed">' + r.posts.map(function (p) { return postCard(p, false); }).join('') + '</ul>' + feedMore('moments', r) + go;
  }
  function angelBody(r) {
    if (r.none === 'memorial') return empty('紀念的角色不會有 ANGEL.NET 帳號。');
    if (!r.account) return '<div class="tp-noai tp-off" role="status"><b>' + esc(name()) + ' 在 ANGEL.NET 還沒有帳號</b><p class="why">ANGEL.NET 開著的時候，會把你的角色整理成帳號，之後 TA 才會在那裡發文。</p><div class="acts"><button type="button" class="tp-pbtn pri" data-a="fangel">打開 ANGEL.NET</button></div></div>';
    var acc = r.account, open = '<div class="tp-fact"><button type="button" class="tp-pbtn pri wide" data-a="fangel" data-id="' + esc(acc.id) + '">在 ANGEL.NET 打開</button></div>';
    var h = '<p class="tp-fhead"><b>' + esc(acc.handle) + '</b><span>' + esc(name()) + ' 在 ANGEL.NET 的帳號</span></p>';
    if (r.block === 'block') return h + '<div class="tp-noai tp-off" role="status"><b>你在 ANGEL.NET 封鎖了 TA</b><p class="why">封鎖的帳號看不到貼文。到 TA 的個人頁可以解除封鎖。</p><div class="acts"><button type="button" class="tp-pbtn pri" data-a="fangel" data-id="' + esc(acc.id) + '">到 TA 的個人頁</button></div></div>';
    if (r.block === 'mute') h += '<p class="tp-fnote">你把 TA 靜音了：ANGEL.NET 的首頁不會出現 TA 的貼文，這裡照樣列出。</p>';
    if (!acc.active) h += '<p class="tp-fnote">TA 的帳號現在停用中，這裡是以前發的貼文。</p>';
    if (!r.posts.length && !r.next) return h + empty(name() + ' 還沒在 ANGEL.NET 發過公開的貼文。') + open;
    // 只列公開的貼文：翻到的這一頁剛好都不是公開的（很少見）時，照實說，還是可以往前翻
    return h + (r.posts.length ? '<ul class="tp-feed">' + r.posts.map(function (p) { return postCard(p, true, acc.id); }).join('') + '</ul>' : empty('這一段沒有公開的貼文。')) + feedMore('angel', r) + open;
  }
  function goPage(p, where) { stopSong(); try { W.go(p); } catch (er) { toast(where); } }
  // 「在 ANGEL.NET 打開」「看這則」：用 N3 的深連結（sessionStorage「an:open」，用過就清掉）。ANGEL.NET 打開時直接開那則貼文（post），
  // 沒有 post 就開 TA 的個人頁（account）。t：超過 10 分鐘不開；owner：換了登入帳號不開（os/angel/an-main.js 的 linkFrom）
  function openAngel(id, post) {
    if (id) {
      var o = { account: id, t: Date.now() };
      if (post) o.post = post;
      try { if (W && typeof W.draftOwner === 'function') o.owner = W.draftOwner(); } catch (e) { /* 沒有 owner 就不帶 */ }
      try { sessionStorage.setItem('an:open', JSON.stringify(o)); } catch (e) { /* 存不了就只打開首頁 */ }
    }
    goPage('Angel.html', '從餘溫的「聊天」打開 ANGEL.NET');
  }

  // ---------- 日記 ----------
  function openDiary() {
    D = { list: null, err: '', date: '', res: null, busy: false, ans: '' };
    var d0 = D;
    receive(api(cpath('/diary')), function (r) { if (D === d0) { D.list = seen(r); paint(); } }, function (e) { if (D === d0) { D.err = (e && e.message) || '打不開'; paint(); } });
  }
  function diaryBody() {
    if (!D) return empty('讀取中…');
    if (D.err) return empty(D.err);
    if (!D.list) return empty('讀取中…');
    if (D.list.privacy && D.list.privacy.locked) return lockScreen('diary');
    if (D.date) {
      if (!D.res) return empty('翻到那一頁…');
      var e = D.res.entry, lk = D.res.lock || {};
      if (e && e.why === 'off') return diaryOff();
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
    if (D.list.off && !ds.length) return diaryOff();
    if (!ds.length) {
      if (D.list.ai === false) return '<div class="tp-noai" role="status"><b>還沒有日記</b><p class="why">' + esc(name()) + ' 的日記要接上 AI 才寫得出來；現在沒有設定 AI 服務，所以不會有示範日記。</p><div class="acts"><button type="button" class="tp-pbtn" data-a="setai">去設定 AI</button></div></div>';
      return empty(name() + ' 還沒寫日記：每天晚上九點以後，才會寫當天的日記。');
    }
    var opened = D.list.full ? null : (D.list.opened || []);
    return (D.list.off ? '<p class="tp-sub">' + esc(name()) + ' 設定成不寫日記，不會再有新的；下面是以前寫的。</p>' : '') + '<ul class="tp-list tp-dates">' + ds.map(function (d) {
      var open = !opened || opened.indexOf(d) >= 0, due = d === D.list.due;
      return '<li><button type="button" data-a="dday" data-d="' + esc(d) + '">' + svg(open ? 'diary' : 'lock', 'li') + esc(d.replace(/-/g, '/')) + (!open ? '<small>要答一題</small>' : due ? '<small>還沒寫，點開才寫</small>' : '') + '</button></li>';
    }).join('') + '</ul>';
  }
  // 角色設定「TA 自己會做的事」關掉了「寫日記」（後端 data.autoOff.diary，2026-12-17）：照實說，給真的去處
  function diaryOff() {
    return '<div class="tp-noai tp-off" role="status"><b>' + esc(name()) + ' 設定成不寫日記</b><p class="why">角色設定 → 自主行為 →「TA 自己會做的事」關掉了「寫日記」，所以不會再寫新的日記；以前寫的照樣看得到。</p>' +
      '<div class="acts"><button type="button" class="tp-pbtn" data-a="cset">打開角色設定</button></div></div>';
  }
  function openDay(d) {
    D.date = d; D.res = null; D.ans = ''; D.wrong = false; sub = d; paint();
    receive(api(cpath('/diary?date=' + encodeURIComponent(d))), function (r) { if (D && D.date === d) { D.res = r; paint(); } }, function (e) { if (D && D.date === d) { D.res = { entry: null, lock: { locked: true } }; toast((e && e.message) || '翻不開'); paint(); } });
  }
  function answer(a) {
    if (!D || D.busy || !a.trim()) return;
    D.busy = true; D.ans = a; paint();
    var d = D.date;
    receive(api(cpath('/diary/answer'), { body: { date: d, answer: a } }), function (r) {
      if (!D || D.date !== d) return;
      D.busy = false;
      if (r && r.correct) { D.res = { entry: r.entry, lock: r.lock }; if (D.list && D.list.opened) D.list.opened.push(d); toast('答對了'); }
      else { D.wrong = true; if (r && r.lock) D.res = { entry: null, lock: r.lock }; }
      paint();
    }, function (e) { if (D) D.busy = false; toast((e && e.message) || '沒有送出去'); paint(); });
  }

  // New access checks never re-run the generative extras endpoint. Clear
  // the visible transcript first. A refresh arriving later cannot restore it.
  function syncChatlog() {
    var seq = ++chatRevision, cached = X;
    if (!cached || cached.failed) return;
    var selected = app === 'chatlog' && sub != null && cached.chats && cached.chats[sub];
    cached.chats = null; cached.pairRetry = false; cached.chatError = false;
    cached.checking = true;
    if (app !== 'chatlog') return;
    sub = null;
    paint();
    if (!watching) return;
    receive(api(cpath('/phone/chatlog')), function (data) {
      if (seq !== chatRevision || cached !== X || !watching || app !== 'chatlog') return;
      if (!data || data.locked) { changed(); return; }
      cached.chats = data.chats; cached.pairRetry = data.pairRetry; cached.checking = false;
      if (selected && cached.chats) {
        var index = cached.chats.findIndex(function (chat) { return chat.id === selected.id; });
        if (index !== -1) sub = index;
      }
      paint();
    }, function () {
      if (seq !== chatRevision || cached !== X || app !== 'chatlog') return;
      cached.checking = false; cached.chatError = true; paint();
    });
  }
  function linkBook(data) {
    if (!data.available) return empty('角色之間的來往需要雙方分別開放手機及聊天紀錄。臨時借閱只供本人查看。');
    var state = data.on ? '已開啟角色私聊' : '角色私聊目前關閉';
    var html = '<div class="tp-links"><div class="tp-link-info"><b>' + state + '</b>' +
      '<p>開啟後，打開手機時可能使用目前的 AI 服務。每位角色每天至多一段，雙方都要允許主動活動。重試另計。</p>' +
      '<button class="tp-pbtn" type="button" data-a="link-policy">調整總開關</button></div>';
    if (!data.links.length) return html + empty('沒有符合條件的角色。只有已設定關係、確認好友，或同場出席活動的角色會出現在這裡。') + '</div>';
    html += '<p class="tp-link-hint">相遇只適用這一次活動。更換或撤下活動時，這次允許會失效。下方列出近 30 天仍能查看的對話次數。</p>';
    return html+peopleBook(data.links)+'</div>';
  }
  function linkRow(item,i) {
    var labels = { friend:'已確認的好友', relation:'已設定角色關係', meeting:'曾在活動中相遇' };
    var enabled = item.enabled, confirm = directory.confirm === item.token;
    var action = enabled ? '停止來往' : '允許來往';
    var detail = enabled ? '之後不再生成，過去的雙人對話會隱藏。重新允許也不會重開舊紀錄。' :
      '雙方的人設、興趣、說話方式與關係會送到目前的模型。只用相遇作依據時，不傳活動名稱。現在不會生成。';
    var status=linkState(item);
    var controls = '';
    if (confirm) {
      controls = '<section class="tp-confirm" role="group" aria-label="確認來往設定"><b>' + esc(name()) + ' 和 ' + esc(item.name) + '</b>' +
        '<p>' + detail + '</p><div><button class="tp-pbtn" data-a="link-cancel" type="button"' + (directory.saving?' disabled':'') + '>取消</button>' +
        '<button class="tp-pbtn pri" type="button" data-a="link-save" data-i="' + i + '"' + (directory.saving?' disabled':'') + '>' +
        (directory.saving?'儲存中…':'確認' + action) + '</button></div></section>';
    } else if (enabled || directory.result.on && item.active) {
      controls = '<button class="tp-pbtn" type="button" data-a="link-confirm" data-i="' + i + '"' +
        (directory.saving?' disabled':'') + ' aria-label="' + esc(action + ' · ' + item.name) + '">' + action + '</button>';
    }
    return '<article class="tp-link"><div><b>' + esc(item.name) + '</b><span>' + status + '</span></div>' +
      '<p>' + esc(labels[item.source]) + '</p>' + (item.last ? '<p>共 ' + item.count + ' 段 · 最近 ' + md(item.last) + ' ' + hm(item.last) + '</p>' : '') +
      (!item.active ? '<p>請先核對雙方的主動聯繫與分享權限。</p>' : '') + controls + '</article>';
  }

  // Keep the current approved list intact. A result retains its original
  // index and one-time token even after narrowing a list of namesakes.
  function linkState(item) {
    return !item.enabled?'未允許':!directory.result.on||!item.active?'暫停中':'已允許';
  }
  function findKey(value) {
    return String(value||'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
  }
  function directoryResults(items) {
    var list='',count=0, query=findKey(directory.query);
    var labels={friend:'已確認的好友',relation:'角色關係',meeting:'曾在活動中相遇'};
    var links=directory.mode==='links';
    items.forEach(function(item,i){
      if(directory.source && directory.source!==item.source ||
          links && directory.status && directory.status!==linkState(item) ||
          query && !findKey(item.name).includes(query))return;
      count++;
      list+=links ? linkRow(item,i) :
        '<article><b>'+esc(item.name)+'</b><p>'+esc(labels[item.source])+'</p></article>';
    });
    return {list:list,count:count?'顯示 '+count+' / '+items.length+' 位':'找不到符合條件的角色。'};
  }
  function peopleBook(items) {
    var links=directory.mode==='links', hits=directoryResults(items), lock=directory.saving?' disabled':'';
    function select(label,key,values){
      return '<select aria-label="'+label+'" data-dir-select="'+key+'"'+lock+'>'+
        values.map(function(entry){
          return '<option value="'+entry[0]+'"'+(entry[0]===directory[key]?' selected':'')+'>'+entry[1]+'</option>';
        }).join('')+'</select>';
    }
    return '<div class="tp-find" role="search" aria-label="'+(links?'篩選角色來往':'尋找聯絡人')+'">'+
      '<input data-dir-find type="search" maxlength="100" autocomplete="off" spellcheck="false" autocorrect="off" '+
        'autocapitalize="off" aria-label="搜尋名稱或短碼" placeholder="搜尋名稱或短碼"'+lock+'>'+
      '<button type="button" data-a="dir-clear"'+lock+'>清除條件</button>'+
      '<div>'+select('關係來源','source',[['','全部來源'],['friend','好友'],['relation','角色關係'],['meeting','活動相遇']])+
        (links?select('來往狀態','status',[['','全部狀態'],['已允許','只看已允許'],['未允許','只看未允許'],['暫停中','只看暫停中']]):'')+
      '</div><p role="status" aria-live="polite" data-dir-count>'+hits.count+'</p></div>'+
      '<div data-dir-rows class="'+(links?'tp-link-list':'tp-memos')+'">'+hits.list+'</div>';
  }
  function filterDirectory(control,reset) {
    if(app!=='directory'||!directory?.result||!watching||directory.saving||
       !view.contains(control)||!control.closest('.tp-find')||expired())return;
    var panel=control.closest('.tp-find'), field=$('[data-dir-find]',panel);
    if(reset)field.value='';
    directory.query=field.value;
    panel.querySelectorAll('[data-dir-select]').forEach(function(menu){
      if(reset)menu.value='';
      const key=menu.dataset.dirSelect;
      if(key==='source'||key==='status')directory[key]=menu.value;
    });
    directory.confirm='';
    var hits=directoryResults(directory.result[directory.mode]);
    // Don't replace the input or steal IME focus on each keystroke.
    $('[data-dir-rows]',view).innerHTML=hits.list;
    $('[data-dir-count]',panel).textContent=hits.count;
    if(reset)field.focus({preventScroll:true});
  }
  view.addEventListener('input',function(e){
    if(e.target.matches('[data-dir-find]')&&!e.isComposing)filterDirectory(e.target);
  });
  view.addEventListener('compositionend',function(e){
    if(e.target.matches('[data-dir-find]'))filterDirectory(e.target);
  });
  view.addEventListener('change',function(e){
    if(e.target.matches('[data-dir-select]'))filterDirectory(e.target);
  });
  function linkAction(action,button) {
    var request=directory;
    if (!watching || app!=='directory' || request?.mode!=='links' || !request.result || request.saving || !view.contains(button)) return;
    if (action==='link-cancel') { request.confirm=''; paint(); return; }
    var item=request.result.links[Number(button.getAttribute('data-i'))];
    if (!item) return;
    if (action==='link-confirm') {
      request.confirm=item.token; paint();
      var box=$('.tp-confirm');
      if (box) { box.scrollIntoView({block:'nearest'}); box.querySelector('button')?.focus({preventScroll:true}); }
      return;
    }
    if (request.confirm!==item.token) return;
    request.saving=true;
    paint();
    receive(api(cpath('/phone/links'),{method:'PUT',body:{on:!item.enabled,token:item.token}}), function () {
      if (request===directory && app==='directory') openDirectory('links');
      if (app==='directory' && directory?.mode==='links') toast(item.enabled?'已停止這兩位角色的來往':'已儲存來往設定');
    }, function (err) {
      if (request!==directory || app!=='directory') return;
      openDirectory('links');
      toast(err?.status===409?'權限或關係已變更，請重新核對':'未收到儲存結果，請核對目前設定');
    });
  }

  // 聯絡人只提供稱呼和來處。切換分頁後不快取上一頁的記錄。
  function openDirectory(which) {
    if (!P || P.privacy.locked || expired()) return;
    stopSong();
    app = 'directory'; sub = null;
    var request = directory = { mode: ['activity','links'].includes(which) ? which : 'contacts', result: null };
    paint();
    var screen = $('#tpbody'); if (screen) screen.scrollTop = 0;
    if (!watching) return;
    receive(api(cpath('/phone/' + request.mode)), function (value) {
      if (request !== directory || app !== 'directory') return;
      if (!value || value.locked) { changed(); return; }
      request.result = value;
      paint();
    }, function () {
      if (request !== directory || app !== 'directory') return;
      request.failed = true;
      paint();
    });
  }
  function directoryBody() {
    var mode = directory && directory.mode || 'contacts', data = directory && directory.result;
    var h = '<div class="tp-tabs three" role="tablist" aria-label="手機紀錄">' + [['contacts','聯絡人'],['links','角色來往'],['activity','App 紀錄']].map(function (tab) {
      var on = mode === tab[0];
      return '<button type="button" role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') +
        '" data-a="directory" data-t="' + tab[0] + '">' + tab[1] + '</button>';
    }).join('') + '</div>';
    if (directory && directory.failed) return h + empty('這次沒有讀到資料。') +
      '<div class="tp-pad"><button type="button" class="tp-pbtn" data-a="directory" data-t="' + mode + '">重試</button></div>';
    if (!data) return h + empty('讀取中…');
    if (data.gate) return h + empty(data.gate.hint || '現在還看不到。');
    if (mode === 'links') return h + linkBook(data);
    if (mode === 'contacts') {
      if (!data.contacts.length) return h + empty('目前沒有可顯示的聯絡人。');
      return h + srcLine('sys', '只搜尋這支手機可見的聯絡人，最多 32 位。同名時用短碼區分。') + peopleBook(data.contacts);
    }
    var names = { angel:'ANGEL.NET · 公開發文', moments:'朋友圈 · 發布動態', music:'音樂 · 一起聽' };
    h += srcLine('sys', '最近 7 天的發文和一起聽紀錄，最多 32 筆。只記錄餘溫內的活動。');
    if (!data.items.length) return h + empty('這段時間沒有可顯示的 App 紀錄。');
    return h + '<ol class="tp-tl">' + data.items.map(function (item) {
      return '<li><span class="t">' + md(item.at) + '</span><div><b>' + esc(names[item.app] || '') +
        '</b><small>' + hm(item.at) + '</small></div></li>';
    }).join('') + '</ol>';
  }

  // ---------- 手機下面：互相開放、說明 ----------
  function below() {
    if (!P) return '';
    var out = '';
    if (!P.privacy.locked && X && X.mutual && X.mutual.available) {
      var on = !!X.mutual.on;
      out += '<button type="button" class="tp-row" data-a="mutual" role="switch" aria-checked="' + on + '"' + (mBusy ? ' disabled' : '') + '><span><b>互相開放手機</b><small>' + esc(name()) + ' 知道你會看，也不會介意。</small></span><i class="tp-sw' + (on ? ' on' : '') + '" aria-hidden="true"></i></button>';
    }
    if (!P.privacy.locked) {
      if (!app) out += '<button type="button" class="tp-row" data-a="directory" data-t="contacts"><span><b>聯絡人與 App 紀錄</b>' +
        '<small>查看角色關係和最近 7 天的活動</small></span>' + svg('chatlog') + '</button>';
      out += '<button type="button" class="tp-row" data-a="revoke" data-t="phone"><span><b>' +
        (P.privacy.enabled ? '結束這次查看' : '將手機上鎖') + '</b><small>下次查看需要重新申請</small></span>' + svg('lock') + '</button>';
      if (app === 'diary' && D && D.list && D.list.privacy && !D.list.privacy.locked) {
        out += '<button type="button" class="tp-row" data-a="revoke" data-t="diary"><span><b>將日記上鎖</b><small>手機其他內容的權限維持原設定</small></span>' + svg('lock') + '</button>';
      }
    }
    var locked = (P.apps || []).some(function (a) { return a.state === 'locked'; });
    var notes = [];
    if (P.privacy.enabled) notes.push(esc(name()) + ' 把手機設成要先問過才能看。');
    if (locked && growOn()) notes.push('有些 App 要你們更親近才打得開（點一下看還差什麼）。在聊天室點 TA 的頭像，到「TA 的世界」關掉「養成模式」，這些 App 就不用等關係解鎖；不過 TA 設了「要先問過」的話，還是要先問 TA。');
    notes.push('這是 ' + esc(name()) + ' 在餘溫裡的手機，不是任何人真實的手機：標「AI 生成」的是 AI 依 TA 的設定和今天的行程寫的；標「依資料整理」的是你們真的聊過、真的發生的紀錄' + (app === 'calendar' ? '；標「作者設定」的是角色設定裡寫的（像 TA 的生日）' : '') + '。');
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
    if (id === 'calendar') openCalendar();
    if (id === 'feed') openFeed('moments');
    if (/^(chatlog|photos|track|wallet)$/.test(id) && !X) loadExtras();
    else if (id === 'chatlog') syncChatlog();
    paint();
    var b = $('#tpbody'); if (b) b.scrollTop = 0;
  }
  function home() { dropHours(); stopSong(); app = ''; sub = null; D = null; AL = null; MU = null; CAL = null; FD = null; directory = null; paint(); }
  function up() {
    // 從行事曆翻開的日記：「返回」回到行事曆（同一週、同一天）
    if (app === 'diary' && D && D.calendar) {
      CAL = D.calendar; D = null; app = 'calendar'; sub = null;
      refreshCalendar();
      return;
    }
    if (app === 'diary' && D) { D.date = ''; D.res = null; }
    sub = null; paint();
  }
  function goAI(hash) {
    try { W.go('AI.html' + (hash || '')); } catch (er) { toast(hash ? '到「我的 → 連線與服務 → AI 設定」的「TA 傳的照片」設定' : '到「我的 → 連線與服務 → AI 設定」設定'); }
  }
  // 「重試」：後端只重寫還是範本的那一塊（AI 寫好的不會被蓋掉），每位角色每天 3 次；寫好就重新讀那一塊
  function regen(block, date) {
    if (RB) return;
    RB = block + (date || ''); paint();
    receive(api(cpath('/phone/retry'), { body: date ? { block: block, date: date } : { block: block } }), function (r) {
      seen(r); RB = '';
      toast(r && r.already ? block === 'pair' ? '目前沒有可重試的雙人對話' : '這一塊已經是 AI 寫的了' : '重新生成好了');
      if (block === 'pair') syncChatlog();
      if (block === 'day' || block === 'schedule') reloadPhone();
      if (block === 'extra' || block === 'schedule') { X = null; xBusy = false; loadExtras(); }   // 軌跡是照行程畫的
      if (block === 'day' && app === 'music') openMusic(true);
      if (block === 'extra' && app === 'photos') openAlbum(false);
      if (block === 'schedule' && CAL) { CAL.m = {}; CAL.err = {}; calNeed(); }   // 行事曆裡今天的行程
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
    receive(api(cpath('/privacy/request'), { body: { target: target } }), function (r) {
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
    receive(api(cpath('/phone')), function (r) {
      if (r.privacy.locked) discard();
      P = seen(r); paint();
      if (!r.privacy.locked) { loadExtras(); openWanted(); }
    }, function () { discard(); err = '無法確認查看權限，請重試。'; paint(); });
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
    receive(api(cpath('/phone/mutual'), { body: { on: next } }), function (r) {
      X.mutual = { available: !!r.available, on: !!r.on };
      toast(r.on ? '互相開放了：' + name() + ' 知道你會看' : '關掉了互相開放');
      mBusy = false; paint();
    }, function (e) { mBusy = false; toast((e && e.message) || '沒有改成功'); paint(); });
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
    if (a !== 'back' && expired()) return;
    if (a === 'back') { stopSong(); if (W) W.back(); else history.back(); }
    else if (a === 'pick') { cid = ''; load(); }
    else if (a === 'revoke') revoke(b.getAttribute('data-t'));
    else if (a === 'choose') { cid = b.getAttribute('data-id') || ''; ch = null; load(); }
    else if (a === 'retry') load();
    else if (a === 'home') home();
    else if (a === 'up') up();
    else if (a === 'directory') openDirectory(b.getAttribute('data-t'));
    else if (a === 'dir-clear') filterDirectory(b,true);
    else if (a === 'chat-reload') syncChatlog();
    else if (a === 'link-policy') goPage('Proactive.html','從設定進入「誰可以主動找你」');
    else if (['link-confirm','link-cancel','link-save'].includes(a)) linkAction(a,b);
    else if (a === 'app') openApp(b.getAttribute('data-id'));
    else if (a === 'sub') { sub = Number(b.getAttribute('data-i')); paint(); var bd = $('#tpbody'); if (bd) bd.scrollTop = 0; }
    else if (a === 'ask') askTA(b.getAttribute('data-t') || 'phone');
    else if (a === 'mutual') setMutual();
    else if (a === 'song') playSong(b.getAttribute('data-k') || '');
    else if (a === 'dday') openDay(b.getAttribute('data-d'));
    else if (a === 'regen') regen(b.getAttribute('data-b') || '', b.getAttribute('data-d') || '');
    else if (a === 'setai') goAI('');
    else if (a === 'cset') { try { sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id: cid, t: Date.now(), owner: W.draftOwner && W.draftOwner() })); } catch (er) { /* 略過 */ } goPage('Create.html', '到聊天室點 TA 的頭像 →「角色設定」'); }
    else if (a === 'setimg') goAI('#photos');
    else if (a === 'xreload') { X = null; xBusy = false; loadExtras(); paint(); }
    else if (a === 'mtab') { if (MU) { MU.tab = b.getAttribute('data-t') || 'today'; paint(); } }
    else if (a === 'mreload') openMusic(true);
    else if (a === 'aload') openAlbum(false);
    else if (a === 'amore') openAlbum(true);
    else if (a === 'take') { if (AL) { AL.tk = null; sub = 'take'; paint(); var tb = $('#tpbody'); if (tb) tb.scrollTop = 0; } }
    else if (a === 'scene') { if (AL && AL.tk && !AL.tk.busy) { AL.tk.pick = b.getAttribute('data-v') || ''; AL.tk.want = ''; paint(); } }
    else if (a === 'tochat') toChat(b.getAttribute('data-c') || '');
    else if (['chours','chpersonal','chlength','chcheck','chprev','chnext','chhold','chsave','chcancel'].includes(a)) changeHours(a,b);
    else if (a === 'czone') {
      if (CAL && !CAL.gate) { CAL.compare = !CAL.compare; refreshCalendar(); }
    }
    else if (a === 'cview') { if (CAL) { var v = b.getAttribute('data-v') === 'month' ? 'month' : 'week'; if (v !== CAL.view) { dropHours(); CAL.view = v; CAL.mon = CAL.sel.slice(0, 7); calNeed(); paint(); } } }
    else if (a === 'cmove') calMove(Number(b.getAttribute('data-n')) || 0);
    else if (a === 'ctoday') { if (CAL) calPick(CAL.today); }
    else if (a === 'cday') calPick(b.getAttribute('data-d') || '');
    else if (a === 'creload') { if (CAL) { CAL.err = {}; calNeed(); paint(); } }
    else if (a === 'cdiary') calDiary(b.getAttribute('data-d') || '');
    else if (a === 'cshare') goPage('Settings.dc.html', '到「我的 → 聊天與 AI → 待辦與行事曆」打開「讓 TA 知道你的行程」');
    else if (a === 'ftab') { if (FD) { FD.tab = b.getAttribute('data-t') === 'angel' ? 'angel' : 'moments'; if (!FD.d[FD.tab]) feedLoad(FD.tab, false); paint(); } }
    else if (a === 'fmore') { if (FD) feedLoad(FD.tab, true); }
    else if (a === 'freload') { if (FD) { feedLoad(FD.tab, false); paint(); } }
    else if (a === 'fmoments') goPage('Moments.dc.html', '從主畫面打開朋友圈');
    else if (a === 'fangel') openAngel(b.getAttribute('data-id') || '');
    else if (a === 'fpost') openAngel(b.getAttribute('data-id') || '', b.getAttribute('data-p') || '');
    else if (a === 'fblock') goPage('Blocklist.html', '到「我的 → 好友與關係 → 黑名單」');
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-f]');
    if (!f || expired()) return;
    e.preventDefault();
    if (f.getAttribute('data-f') === 'ans') answer(String((f.elements.a && f.elements.a.value) || ''));
    else if (f.getAttribute('data-f') === 'take') takeGo(String((f.elements.w && f.elements.w.value) || ''));
  });
  // 看不見的時候（外殼蓋住、收到背景）試聽停掉
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && CAL?.hours) {dropHours();paint();}
    if (document.hidden && song.audio) { stopSong(); paint(); } });
  document.addEventListener('wos:covered', function () { if (song.audio) { stopSong(); paint(); } });
  // 從聊天室再點一次（換了一位角色）：重新讀
  // 關掉後很快又打開（外殼把這一頁留著），或從蓋在上面的畫面（聊天、朋友圈、ANGEL.NET、黑名單、AI 設定）返回：
  // 換了角色就重新讀；同一位就把資料更新一次（隱私、時間、今天的內容、封鎖可能變了）。兩個事件一起來時只讀一次
  var backT = 0;
  function onBack() { clearTimeout(backT); backT = setTimeout(refresh, 40); }
  document.addEventListener('wos:shown', onBack);
  document.addEventListener('wos:uncovered', onBack);
  function refresh() {
    var q = ''; try { q = sessionStorage.getItem('warmth.taphone.char') || ''; } catch (e) { q = ''; }
    if (q && q !== cid) { cid = q; ch = null; load(); return; }
    if (!cid || !P || expired()) return;
    ask.reply = ''; ask.notice = ''; hint = '';
    receive(api(cpath()), function (c) { ch = c; paint(); }, function () { /* 略過 */ });
    receive(api(cpath('/phone')), function (r) {
      var was = P && P.privacy && P.privacy.locked;
      if (r.privacy.locked) discard();
      P = seen(r);
      if (r.privacy.locked || (app && app !== 'directory' && !(r.apps || []).some(function (x) { return x.id === app && x.state === 'open'; }))) { stopSong(); app = ''; sub = null; D = null; AL = null; MU = null; CAL = null; FD = null; }
      paint();
      if (!r.privacy.locked) {
        X = was ? null : X; xBusy = false; loadExtras();
        if (app === 'music' && !song.audio) openMusic(true);
        if (app === 'photos' && !(AL && AL.tk && AL.tk.busy)) { if (sub !== 'take') sub = null; openAlbum(false); }
        // 行事曆、動態：回來時重新讀（約會、提醒、你選的在一起那天、封鎖、新貼文都可能變了），停在原本那一週、那個分頁
        if (app === 'calendar' && CAL) refreshCalendar();
        if (app === 'feed' && FD) openFeed(FD.tab);
        if (app === 'directory') openDirectory(directory && directory.mode);
        openWanted();
      }
    }, function () { discard(); err = '無法確認查看權限，請重試。'; paint(); });
  }
  window.addEventListener('wos:park', function () { if (song.audio) { stopSong(); paint(); } });

  if (W && W.onOwnerChange) W.onOwnerChange(retire);
  if (W && W.listenHost) W.listenHost('yw:phone-permission', function (event) {
    if (!cid || !ownerCurrent()) return;
    if (event.detail === cid) changed();
    else {
      syncChatlog();
      if (app === 'directory' && directory?.mode === 'links') openDirectory('links');
    }
  });
  if (W && W.on) W.on(function (event) {
    if (event?.type !== 'refresh' || !ownerCurrent()) return;
    if (app==='calendar' && /^(?:an:|all$|characters|relationship:|social|feed|life:calendar|life:share|privacy|pause|proactive)/.test(event.scope||'')) refreshCalendar();
    if (['an:contacts','an:events','an:world','life:outings','all','characters','social','feed','privacy','pause','proactive'].includes(event.scope)) {
      syncChatlog();
      if (app === 'directory' && watching) openDirectory(directory && directory.mode);
    }
  });
  if (W && W.onVisibility) W.onVisibility(function (visible) {
    watching = visible;
    if (!visible) {
      stopSong();
      syncChatlog();
      if (app === 'directory') { directory = {mode:directory && directory.mode}; paint(); }
      else if (app === 'calendar') refreshCalendar();
      return;
    }
    if (expired()) return;
    if (pending) load();
    else if (app === 'directory') openDirectory(directory && directory.mode);
    else if (app === 'chatlog') syncChatlog();
    else if (app === 'calendar') refreshCalendar();
  });
  window.addEventListener('pagehide', function () { discard(); pending = true; });
  window.addEventListener('pageshow', function () { if (pending && ownerCurrent()) load(); });
  if (!retired) {
    cid = readId();
    load();
  }
})();
