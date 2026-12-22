/* 傳話遊戲・App 骨架（os/dp-app.js）
 * 入口 os/DrawParty.html（#dp，bridge.js data-fit="flex"）。這個檔案是 window.DP：共用小工具、存檔、換畫面、大廳、
 * 自由畫室、作品集、題庫工坊、紀錄、設定。開房間在 dp-room.js，傳話回合 dp-chain.js，你畫我猜 dp-guess.js，畫冊回放 dp-album.js，
 * 最後由 drawparty.js 叫 DP.boot()。
 *
 * 本機資料（每個身分各一份，yw-idn.js 會自動分開）：
 *   localStorage  warmth.drawparty.settings／room.chain／room.guess／stats／lists／studio（自由畫室的草稿）
 *   IndexedDB     warmth-drawparty → works（畫冊、畫作；畫作用 DPCanvas.pack 壓縮）
 * 網址 hash：#studio 自由畫室、#works 作品集、#guess 直接開你畫我猜的房間、#words 題庫工坊
 */
(function () {
  'use strict';
  var W = window.WOS || { live: false, api: function () { return Promise.reject(new Error('offline')); }, back: function () { history.back(); }, go: function () {} };
  var root = document.getElementById('dp');
  if (!root) return;
  var view = document.getElementById('dpview'), sheetWrap = document.getElementById('dpsheet'), toastEl = document.getElementById('dptoast');
  var E = window.DPEngine, C = window.DPCanvas, AI = window.DPAI, ART = window.DPArt, BG = window.BGAI;
  var NOOP = function () {};
  var SFX = window.DPSfx || { play: NOOP, unlock: NOOP, setVolume: NOOP, setEnabled: NOOP, enabled: function () { return false; } };
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ───────── 小工具 ─────────
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, el) { return (el || root).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); }
  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null');
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch (e) { return v === undefined ? null : false; }
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function chars(s) { return Array.from(String(s || '')); }
  function clip(s, n) { return chars(String(s == null ? '' : s).replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }
  function toSimp() { return window.YWHans && window.YWHans.conv ? function (s) { return window.YWHans.conv(s); } : null; }
  var tT = 0;
  function toast(msg, o) {
    if (!msg) return;
    o = o || {};
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (o.action ? '<button type="button" class="dp-toast-b">' + esc(o.action) + '</button>' : '');
    toastEl.classList.add('on');
    var b = $('.dp-toast-b', toastEl); if (b) b.onclick = function () { toastEl.classList.remove('on'); if (o.go) o.go(); };
    clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, o.ms || (o.action ? 4200 : 2300));
  }
  function buzz(ms) { if (!SET.haptics) return; try { if (navigator.vibrate) navigator.vibrate(ms || 10); } catch (e) { /* 略過 */ } }
  function sfx(name, o) { if (SET.sound) SFX.play(name, o); }

  // 介面的線條小圖示（24×24，線寬 1.8）
  var IC = {
    expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    collapse: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>', pause: '<path d="M8 5.5v13M16 5.5v13" stroke-width="2.6"/>',
    next: '<path d="M9 5l7 7-7 7"/>', prev: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    share: '<path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/>', down: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>', send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
    users: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M15.5 6.2a3 3 0 0 1 0 5.6M17.5 19a5 5 0 0 0-2.2-4.2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M5 15.5V6a1.5 1.5 0 0 1 1.5-1.5H15"/>',
    dice: '<rect x="4.5" y="4.5" width="15" height="15" rx="3"/><circle cx="9" cy="9" r="1.1" fill="currentColor"/><circle cx="15" cy="15" r="1.1" fill="currentColor"/><circle cx="15" cy="9" r="1.1" fill="currentColor"/><circle cx="9" cy="15" r="1.1" fill="currentColor"/>',
    refresh: '<path d="M19 8a7.5 7.5 0 1 0 .5 6M19 3.5V8h-4.5"/>', star: '<path d="m12 4 2.4 5 5.4.6-4 3.8 1.1 5.4L12 16.2 7.1 18.8l1.1-5.4-4-3.8 5.4-.6z"/>',
    starf: '<path d="m12 4 2.4 5 5.4.6-4 3.8 1.1 5.4L12 16.2 7.1 18.8l1.1-5.4-4-3.8 5.4-.6z" fill="currentColor"/>', trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
    edit: '<path d="M5 19l1-4 10-10 3 3-10 10zM14 7l3 3"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    book: '<path d="M4.5 5.5c2.5-1 5-1 7.5.5 2.5-1.5 5-1.5 7.5-.5v13c-2.5-1-5-1-7.5.5-2.5-1.5-5-1.5-7.5-.5zM12 6v13"/>', image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-5 4 4 2.5-2.5L20 17"/>',
    film: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/>', loop: '<path d="M17 4l3 3-3 3M20 7H8a4 4 0 0 0-4 4M7 20l-3-3 3-3M4 17h12a4 4 0 0 0 4-4"/>',
    rev: '<path d="M10 7 5 12l5 5M5 12h14"/>', layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5"/>', sparkle: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    sound: '<path d="M4 9.5h4l5-4v13l-5-4H4zM16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>', mute: '<path d="M4 9.5h4l5-4v13l-5-4H4zM17 9.5l5 5M22 9.5l-5 5"/>',
    chat: '<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>', crown: '<path d="M4 17.5h16M5 17.5 4 7.5l5 4 3-6 3 6 5-4-1 10z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1" stroke-width="2.2"/>',
    paste: '<rect x="6" y="5" width="12" height="15" rx="2"/><path d="M9 5V3.5h6V5M9 11h6M9 15h4"/>', pen: '<path d="M4 20l1.5-5L16 4.5l3.5 3.5L9 18.5zM14 6.5l3.5 3.5"/>'
  };
  function ic(name, cls) { return '<svg class="' + (cls || 'dp-i') + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (IC[name] || '') + '</svg>'; }
  function art(name, cls) { return '<span class="dp-stk ' + (cls || '') + '">' + (ART ? ART.icon(name) : '') + '</span>'; }

  // ───────── 設定 ─────────
  var SET_KEY = 'warmth.drawparty.settings';
  var SET = Object.assign({ sound: true, vol: 0.7, haptics: true, paper: 'cream', minor: true, lines: true, aiPace: 'normal', mute: {}, nick: '', played: 0 }, ls(SET_KEY) || {});
  function saveSet() { ls(SET_KEY, SET); SFX.setEnabled(SET.sound); SFX.setVolume(SET.vol); }
  SFX.setEnabled(SET.sound); SFX.setVolume(SET.vol);

  // ───────── 作品集（IndexedDB） ─────────
  var DBN = 'warmth-drawparty', dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('這個瀏覽器不能存作品')); return; }
      var rq = indexedDB.open(DBN, 1);
      rq.onupgradeneeded = function () { var d = rq.result; if (!d.objectStoreNames.contains('works')) { var s = d.createObjectStore('works', { keyPath: 'id' }); s.createIndex('t', 't'); } };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('作品集打不開')); };
    });
    dbP.catch(function () { dbP = null; });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('works', mode), s = t.objectStore('works'), out;
        try { out = fn(s); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { rej(t.error || new Error('存不進去')); };
        t.onabort = function () { rej(t.error || new Error('存不進去（空間可能不夠）')); };
      });
    });
  }
  var Works = {
    put: function (w) { w.t = w.t || Date.now(); return tx('readwrite', function (s) { s.put(w); }).then(function () { return Works.trim(); }).then(function () { return w; }); },
    get: function (id) { return tx('readonly', function (s) { return s.get(id); }); },
    del: function (id) { return tx('readwrite', function (s) { s.delete(id); }); },
    all: function () { return tx('readonly', function (s) { return s.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.t - x.t; }); }); },
    clear: function () { return tx('readwrite', function (s) { s.clear(); }); },
    // 沒收藏的最多留 80 份（最舊的先刪），收藏的不動
    trim: function () {
      return Works.all().then(function (a) {
        var loose = a.filter(function (w) { return !w.pin; });
        if (loose.length <= 80) return;
        return Promise.all(loose.slice(80).map(function (w) { return Works.del(w.id); }));
      });
    }
  };

  // ───────── 紀錄 ─────────
  var ST_KEY = 'warmth.drawparty.stats';
  function stats() { return Object.assign({ games: {}, guess: { played: 0, wins: 0, best: 0, total: 0 }, people: {}, recent: [], books: 0, pages: 0 }, ls(ST_KEY) || {}); }
  function saveStats(s) { s.recent = (s.recent || []).slice(0, 30); ls(ST_KEY, s); }
  function record(o) {
    var s = stats(); s.games[o.mode] = (s.games[o.mode] || 0) + 1;
    (o.people || []).forEach(function (p) {
      var r = s.people[p.id] || (s.people[p.id] = { name: p.name, avatar: p.avatar || '', games: 0, wins: 0, points: 0, ai: !!p.ai });
      r.name = p.name; r.avatar = p.avatar || r.avatar; r.games++; if (p.win) r.wins++; r.points += p.points || 0;
    });
    if (o.guess) { s.guess.played++; if (o.guess.win) s.guess.wins++; s.guess.best = Math.max(s.guess.best, o.guess.score || 0); s.guess.total += o.guess.score || 0; }
    if (o.books) { s.books += o.books; s.pages += o.pages || 0; }
    s.recent.unshift({ t: Date.now(), mode: o.mode, text: o.text || '', id: o.workId || '' });
    saveStats(s);
  }

  // ───────── 自訂題庫（題庫工坊） ─────────
  var LIST_KEY = 'warmth.drawparty.lists';
  function lists() { var a = ls(LIST_KEY); return Array.isArray(a) ? a : []; }
  function saveLists(a) { ls(LIST_KEY, a.slice(0, 40)); }
  function customWords() { var out = []; lists().forEach(function (l) { if (l.on) l.words.forEach(function (w) { if (out.indexOf(w) < 0) out.push(w); }); }); return out.slice(0, 300); }

  // ───────── 我（玩家） ─────────
  var ME = { id: 'me', name: SET.nick || '我', avatar: '', ai: false, me: true };
  function loadMe() {
    if (!W.live || !W.api) return Promise.resolve(ME);
    return W.api('/api/user').then(function (u) {
      var nick = String((u && (u.nickname || u.name)) || '').slice(0, 16);
      if (!SET.nick && nick) ME.name = nick;
      if (u && u.avatar) ME.avatar = String(u.avatar);
      return ME;
    }, function () { return ME; });
  }
  /**
   * 頭像。seat（可省略）是座位號，給小頭像上座位色。
   * 小於 29px 的頭像放不下 12px 的字：不印名字的第一個字，改成座位色的圓（有頭像圖照樣顯示圖）；
   * 這種小頭像旁邊一定要印名字（或只是裝飾），所以整顆標成 aria-hidden。
   */
  function face(p, size, seat) {
    size = size || 40;
    var tiny = size < 29, pcv = seat != null ? '--pc:' + pc(seat) + ';' : '';
    if (p && p.ai && BG && BG.face) {
      var h = BG.face(p.person || p, size, tiny ? 'dp-ftiny' : '');
      if (tiny) h = h.replace(/<i>[^<]*<\/i>/, '<i></i>');
      return pcv ? h.replace('style="', 'style="' + pcv) : h;
    }
    var src = p && p.avatar && BG && BG.avatarSrc ? BG.avatarSrc(p.avatar) : '';
    var ch = tiny ? '' : esc(chars((p && p.name) || '我')[0] || '我');
    return '<span class="dp-face' + (tiny ? ' dp-ftiny" aria-hidden="true' : '') + '" style="' + pcv + 'width:' + size + 'px;height:' + size + 'px' + (tiny ? '' : ';font-size:' + Math.round(size * 0.42) + 'px') + '">' + ch + (src ? '<img src="' + esc(src) + '" alt="" onerror="this.remove()">' : '') + '</span>';
  }
  // 每位玩家的代表色（派對節目）：座位 i 一直用同一個顏色——座位列、等待、畫冊每一頁、投票、分享圖都一樣
  var SEATC = ['#FF5D5D', '#3B8CFF', '#FFB020', '#8C5CF5', '#1FBF8F', '#FF5FA8', '#12B5C9', '#7CB342'];
  function pc(i) { i = Number(i); return SEATC[((isFinite(i) ? i : 0) % SEATC.length + SEATC.length) % SEATC.length]; }
  /** 給 HTML 用的 style 片段：--pc（座位色） */
  function pcs(i) { return '--pc:' + pc(i); }
  function hydrate(el) { if (BG && BG.hydrate) { try { BG.hydrate(el); } catch (e) { /* 略過 */ } } }

  // ───────── 角色（AI 玩家） ─────────
  var castP = null;
  function cast() {
    if (castP) return castP;
    castP = BG && BG.cast ? BG.cast().then(function (a) { return a || []; }, function () { return []; }) : Promise.resolve([]);
    return castP;
  }
  function aiSeat(person, personaId) { return AI.seat(person, personaId || AI.personaFor(person)); }

  // ───────── AI 狀態（照實說） ─────────
  var aiState = 'unknown';
  function detectAI() {
    if (!AI) return Promise.resolve('offline');
    return AI.ready().then(function (s) { aiState = s; return s; }, function () { aiState = 'offline'; return 'offline'; });
  }
  function aiChip() {
    var s = aiState, t = s === 'ai' ? 'AI 已接上：角色會看圖、用模型畫畫' : s === 'demo' ? '示範模式：角色用內建畫技和形狀辨識玩' : s === 'offline' ? '沒有連上 WARMTH：角色用內建畫技玩' : '正在確認 AI…';
    return '<div class="dp-aichip is-' + s + '"><i></i><span>' + esc(t) + '</span>' + (s === 'demo' && BG && BG.setup ? '<button type="button" data-a="aisetup">去接上 AI</button>' : '') + '</div>';
  }

  // ───────── 畫面切換 ─────────
  var SCREENS = {}, stack = [], cur = null, curName = '';
  function show(name, params, o) {
    o = o || {};
    var S = SCREENS[name]; if (!S) return;
    closeSheet(true);
    if (cur && cur.leave) { try { cur.leave(); } catch (e) { /* 略過 */ } }
    if (!o.replace && curName && !o.root) stack.push({ name: curName, params: cur && cur.params });
    if (o.root) stack = [];
    curName = name; root.setAttribute('data-screen', name);
    reset();
    cur = S(params || {}) || {};
    cur.params = params || {};
    if (!REDUCE) { view.classList.remove('dp-enter'); void view.offsetWidth; view.classList.add('dp-enter'); }
  }
  function back() {
    if (sheetWrap && !sheetWrap.hidden) { closeSheet(); return; }
    if (cur && cur.back && cur.back() === false) return;
    var p = stack.pop();
    if (!p) { if (cur && cur.leave) { try { cur.leave(); } catch (e) { /* 略過 */ } } W.back(); return; }
    if (cur && cur.leave) { try { cur.leave(); } catch (e) { /* 略過 */ } }
    cur = null;
    curName = p.name; root.setAttribute('data-screen', p.name); reset();
    cur = SCREENS[p.name](p.params || {}) || {}; cur.params = p.params || {};
  }
  // 換畫面：清掉上一個畫面掛在 #dpview 上的事件（每個畫面用 onclick／oninput 這種屬性掛，換畫面一律歸零）
  /** 點到的按鈕：一定要還在 #dpview 裡。子畫面（開房間、聯機…）把自己的按鈕處理完、換回這個畫面之後，同一下點擊還會往上冒到 #dpview；
   *  那時候按鈕已經不在畫面上了，不能再算一次（不然「返回」會連退兩層，直接離開傳話遊戲）。 */
  function hit(e, sel) { var b = e.target && e.target.closest ? e.target.closest(sel) : null; return b && view.contains(b) ? b : null; }
  function reset() {
    view.onclick = view.oninput = view.onchange = view.onsubmit = view.onkeydown = view.onpointerdown = null;
    view.scrollTop = 0; view.innerHTML = '';
  }
  /** 畫面上方：返回鍵（外殼靠 aria-label 認得）、標題、右邊的按鈕 */
  function head(title, o) {
    o = o || {};
    return '<header class="dp-head"><button type="button" class="dp-ib dp-back" data-a="back" aria-label="返回">' + ic('back') + '</button>' +
      '<div class="dp-ttl">' + (o.kicker ? '<small>' + esc(o.kicker) + '</small>' : '') + '<h1>' + esc(title) + '</h1></div>' + (o.right || '') + '</header>';
  }

  // ───────── 彈出面板 ─────────
  var sheetClose = null;
  function sheet(html, o) {
    o = o || {};
    closeSheet(true);
    sheetWrap.innerHTML = '<div class="dp-scrim" data-a="sheetx"></div><section class="dp-sheet' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' +
      (o.title ? '<div class="dp-sheet-h"><b>' + esc(o.title) + '</b><button type="button" class="dp-ib" data-a="sheetx" aria-label="關閉">' + ic('close') + '</button></div>' : '') +
      '<div class="dp-sheet-b">' + html + '</div></section>';
    sheetWrap.hidden = false;
    var el = $('.dp-sheet', sheetWrap);
    sheetClose = o.onClose || null;
    hydrate(el);
    return { el: el, close: function () { closeSheet(); } };
  }
  function closeSheet(silent) {
    if (!sheetWrap || sheetWrap.hidden) return;
    sheetWrap.hidden = true; sheetWrap.innerHTML = '';
    var f = sheetClose; sheetClose = null;
    if (f && !silent) { try { f(); } catch (e) { /* 略過 */ } }
  }
  function confirmBox(title, text, okText, danger) {
    return new Promise(function (res) {
      var s = sheet('<p class="dp-p">' + esc(text) + '</p><div class="dp-row end"><button type="button" class="dp-btn ghost" data-a="no">取消</button><button type="button" class="dp-btn ' + (danger ? 'bad' : 'pri') + '" data-a="yes">' + esc(okText || '好') + '</button></div>', { title: title, onClose: function () { res(false); } });
      s.el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'yes') { sheetClose = null; closeSheet(true); res(true); }
        if (b.dataset.a === 'no') { sheetClose = null; closeSheet(true); res(false); }
      });
    });
  }
  function promptBox(title, o) {
    o = o || {};
    return new Promise(function (res) {
      var s = sheet((o.text ? '<p class="dp-p">' + esc(o.text) + '</p>' : '') + (o.area ? '<textarea class="dp-in" rows="5" maxlength="' + (o.max || 2000) + '" placeholder="' + esc(o.ph || '') + '">' + esc(o.value || '') + '</textarea>' : '<input class="dp-in" maxlength="' + (o.max || 40) + '" placeholder="' + esc(o.ph || '') + '" value="' + esc(o.value || '') + '">') +
        '<div class="dp-row end"><button type="button" class="dp-btn ghost" data-a="no">取消</button><button type="button" class="dp-btn pri" data-a="yes">' + esc(o.ok || '好') + '</button></div>', { title: title, onClose: function () { res(null); } });
      var inp = $('.dp-in', s.el); setTimeout(function () { try { inp.focus(); } catch (e) { /* 略過 */ } }, 60);
      // 單行輸入按 Enter 就送出（輸入法還在選字時的 Enter 不算）
      if (!o.area) inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault(); var ok = $('[data-a=yes]', s.el); if (ok) ok.click();
      });
      s.el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'yes') { var v = inp.value; sheetClose = null; closeSheet(true); res(v); }
        if (b.dataset.a === 'no') { sheetClose = null; closeSheet(true); res(null); }
      });
    });
  }

  // ───────── 匯出、分享 ─────────
  // 檔名用英數：有些瀏覽器（舊版 Android WebView、無頭 Chromium）遇到中文 download 檔名會改成「download」
  function download(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
  }
  /** 存到裝置：有系統分享面板就用（手機可以存進相簿），沒有就下載 */
  function saveFile(blob, name) {
    var f = null; try { f = new File([blob], name, { type: blob.type }); } catch (e) { f = null; }
    if (f && navigator.canShare && navigator.share) {
      var ok = false; try { ok = navigator.canShare({ files: [f] }); } catch (e) { ok = false; }
      if (ok) return navigator.share({ files: [f], title: name }).then(function () { return true; }, function (e) { if (e && e.name === 'AbortError') return false; download(blob, name); return true; });
    }
    download(blob, name); toast('下載好了');
    return Promise.resolve(true);
  }
  function canvasBlob(cv, type, q) { return new Promise(function (res) { if (cv.toBlob) cv.toBlob(function (b) { res(b); }, type || 'image/png', q); else res(null); }); }
  /** 發到 ANGEL.NET（動態）：最多 9 張，縮成 1000px 的 JPEG */
  function toMoments(canvases) {
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開才能發到 ANGEL.NET'); return false; }
    var imgs = canvases.slice(0, 9).map(function (cv) {
      var s = Math.min(1, 1000 / Math.max(cv.width, cv.height)), c = document.createElement('canvas');
      c.width = Math.round(cv.width * s); c.height = Math.round(cv.height * s);
      var x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.84);
    });
    try { sessionStorage.setItem('warmth.moments.compose', JSON.stringify({ imgs: imgs, t: Date.now() })); } catch (e) { toast('圖片太大，放不進動態'); return false; }
    W.go('Moments');
    return true;
  }
  function fileStamp() { var d = new Date(); return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()); }

  // ───────── 題目分類 ─────────
  function words() { return window.DPWords || null; }
  function catZh(id) { var Wd = words(); if (!Wd || !Wd.CATS) return id === 'custom' ? '自訂' : ''; if (id === 'custom') return '自訂'; var c = Wd.CATS.filter(function (x) { return x.id === id; })[0]; return c ? c.zh : ''; }

  // ───────── 怎麼玩（每種玩法三、四個步驟，用貼紙圖示） ─────────
  var TIPS_KEY = 'warmth.drawparty.tips';
  function tips() { var t = ls(TIPS_KEY); return t && typeof t === 'object' ? t : {}; }
  function tipDone(k) { var t = tips(); t[k] = Date.now(); ls(TIPS_KEY, t); }
  function howSteps(m) {
    if (m.fam === 'guess') {
      var solo = m.rule && m.rule.solo, pair = m.rule && m.rule.pair;
      return [
        ['guess', solo ? '你一直當畫家' : '輪流當畫家', '從三個詞裡挑一個（時間到沒選就隨便挑）。' + (pair ? '這個玩法兩位畫家一起畫' + (m.rule.relay ? '，每 ' + m.rule.relay + ' 秒換人接手。' : '。') : '')],
        ['pencil', '畫出來', '不能寫字、不能寫答案。' + (m.rule && m.rule.blind ? '盲畫：畫家看不到自己畫了什麼。' : m.rule && m.rule.oneStroke ? '一筆畫：只能畫一筆。' : '提示會慢慢多開幾個字。')],
        ['bulb', '大家搶答', '答案打在聊天框。越早猜中分數越高；猜中的人說的話，只有知道答案的人看得到。'],
        ['trophy', '公布答案、計分', '畫家照猜中的人數得分，全部猜中還有加分。輪完之後看排名和這局的畫。']
      ];
    }
    if (m.flow === 'copy') return [['copy', '看幾秒', '每個人先看上一張畫幾秒，記住它。'], ['pencil', '憑記憶重畫', '畫面收起來之後，憑印象畫出來。'], ['book', '一起翻畫冊', '傳完一圈，看看一張畫被傳成什麼樣子。']];
    if (m.flow === 'frames') return [['pencil', '畫第一幀', '每個人從一個秘密題目開始畫。'], ['anim', '接著畫下一幀', '照著上一幀描（看得到描圖紙），動一點點。'], ['film', '播成動畫', '最後每本畫冊都能播放、調速度、存成 GIF。']];
    if (m.flow === 'panels') return [['comic', '每人畫一格', '接著上一格畫下去，可以加一句對白。'], ['book', '排成漫畫頁', '全部畫完，兩欄排成一頁漫畫，可以存成長圖。']];
    if (m.flow === 'story') return [['story', '寫故事的第一句', '每個人先寫一句開頭。'], ['pencil', '畫插圖', '下一位把這句畫出來。'], ['words', '接著寫', '再下一位看圖，寫出故事的下一句。'], ['book', '合成一本圖文書', '最後一起翻，看看大家合寫的故事。']];
    return [
      ['words', '寫一句題目', '每個人先寫一句話' + (m.rule && m.rule.interleave ? '；真人和 AI 角色會交錯排，一頁人、一頁 AI。' : '，或按「給我靈感」。')],
      ['pencil', '傳下去畫', '下一位把這句話畫出來，不能寫字。' + (m.rule && m.rule.fade ? '神秘畫布：筆跡會慢慢消失。' : m.rule && m.rule.palette ? '缺色挑戰：只能用指定的三個顏色。' : m.rule && m.rule.oneStroke ? '一筆到底：只能畫一筆。' : '')],
      ['bulb', '再傳下去猜', '再下一位看圖，寫下自己覺得是什麼。就這樣一直傳下去' + (m.endless ? '，直到房主按「收尾」。' : '。')],
      ['book', '一起翻畫冊', '每本畫冊從頭播放，按表情、留言，最後投票選出最喜歡的。']
    ];
  }
  function howto(modeId) {
    var m = E.mode(modeId) || E.MODES.classic, steps = howSteps(m);
    var s = sheet('<div class="dp-howhead">' + art(m.id, 'md') + '<div><small>' + esc(m.en || '') + ' ・ ' + m.min + '–' + m.max + ' 人</small><b>' + esc(m.zh) + '</b><span>' + esc(m.desc) + '</span></div></div>' +
      '<ol class="dp-how">' + steps.map(function (x, i) { return '<li><span class="dp-hown">' + (i + 1) + '</span>' + art(x[0], 'sm') + '<div><b>' + esc(x[1]) + '</b><p>' + esc(x[2]) + '</p></div></li>'; }).join('') + '</ol>' +
      '<p class="dp-note">AI 角色畫的、寫的、說的都會標「AI」。沒接上 AI 時角色改用內建畫技和形狀辨識，大廳的 AI 狀態會寫明；這時角色說的話和留言會再標「示範」。每一回合有時間限制，時間到會自動交出草稿。</p>' +
      '<div class="dp-row end"><button type="button" class="dp-btn pri" data-a="sheetx">知道了</button></div>', { title: '怎麼玩' });
    tipDone('howto');
    return s;
  }

  // ───────── 左右捲動的長條：有東西在邊緣外面時淡出，提示還可以滑 ─────────
  function hscroll(el) {
    if (!el || el._hs) return; el._hs = true;
    el.classList.add('dp-hs');
    function sync() { var max = el.scrollWidth - el.clientWidth; el.classList.toggle('fl', el.scrollLeft > 2); el.classList.toggle('fr', max > 2 && el.scrollLeft < max - 2); }
    el.addEventListener('scroll', sync, { passive: true });
    if (window.ResizeObserver) { try { new ResizeObserver(sync).observe(el); } catch (e) { /* 略過 */ } }
    sync(); setTimeout(sync, 60);
    return sync;
  }
  function intoView(el) { if (!el || !el.parentNode) return; var p = el.parentNode, l = el.offsetLeft - p.offsetLeft, r = l + el.offsetWidth; if (l < p.scrollLeft || r > p.scrollLeft + p.clientWidth) { try { p.scrollTo({ left: Math.max(0, l - 24), behavior: REDUCE ? 'auto' : 'smooth' }); } catch (e) { p.scrollLeft = Math.max(0, l - 24); } } }

  // ───────── 大廳 ─────────
  SCREENS.lobby = function () {
    var chainModes = E.CHAIN, guessModes = E.GUESS, all = chainModes.concat(guessModes);
    function modeCard(m) {
      var tint = (ART && ART.TINT[m.id]) || 'pink', no = all.indexOf(m) + 1;
      return '<button type="button" class="dp-mode t-' + tint + '" data-a="mode" data-m="' + m.id + '">' + art(m.id, 'md') +
        '<span class="dp-mode-t"><i class="dp-mno">M' + (no < 10 ? '0' : '') + no + '</i><b>' + esc(m.zh) + '</b><em>' + esc(m.en || '') + ' ・ ' + m.min + '–' + m.max + ' 人</em><small>' + esc(m.desc) + '</small></span></button>';
    }
    // 上次玩的玩法（開房間記下來的設定）：快速開局用
    function lastMode(fam) { var r = ls('warmth.drawparty.room.' + fam); var id = r && r.cfg && r.cfg.mode; var m = id && E.mode(id); return m && m.fam === fam ? m : null; }
    function hero(fam, tint, tape, title, en, text) {
      var def = fam === 'guess' ? 'guess' : 'classic', last = lastMode(fam);
      return '<article class="dp-big t-' + tint + '"><i class="dp-tape' + tape + '"></i>' + art(def, 'lg') + '<div class="dp-bigt"><small class="dp-en">' + en + '</small><h2>' + title + '</h2><p>' + text + '</p>' +
        '<div class="dp-row dp-herobtns"><button type="button" class="dp-btn pri big" data-a="start" data-m="' + def + '">' + ic('users') + '和角色一起玩</button>' +
        '<button type="button" class="dp-btn" data-a="online" data-m="' + def + '">' + ic('link') + '找朋友聯機</button>' +
        '<button type="button" class="dp-btn ghost" data-a="howto" data-m="' + def + '">' + ic('info') + '怎麼玩</button></div>' +
        (last && last.id !== def ? '<button type="button" class="dp-quick" data-a="start" data-m="' + last.id + '">' + art(last.id, 'sm') + '<span><small>快速開局 ・ 上次玩的</small><b>' + esc(last.zh) + '</b></span>' + ic('next') + '</button>' : '') +
        '</div></article>';
    }
    view.innerHTML = '<div class="dp-lobby">' +
      '<header class="dp-head dp-lhead"><button type="button" class="dp-ib dp-back" data-a="back" aria-label="返回">' + ic('back') + '</button>' +
        '<div class="dp-logo"><b>傳話遊戲</b><small>餘溫桌遊俱樂部 ・ WARMTH GAME CLUB</small></div>' +
        '<button type="button" class="dp-ib" data-a="settings" aria-label="設定">' + ic('gear') + '</button></header>' +
      '<p class="dp-brand"><b>DRAW PARTY</b><span>畫畫傳話所 ・ 你畫我猜</span></p>' +
      '<div class="dp-aiwrap">' + aiChip() + '</div>' +
      '<section class="dp-hero">' +
        hero('chain', 'pink', '', '畫畫傳話', 'TELEPHONE PICTIONARY', '每個人同時拿到一本畫冊：寫一句話、傳下去畫、再傳下去猜。最後一起翻開，看看一句話被傳成什麼樣子。') +
        hero('guess', 'butter', ' t2', '你畫我猜', 'DRAW &amp; GUESS', '輪流當畫家，從三個詞挑一個畫出來，其他人搶答。答對的人越早分數越高，畫家也跟著得分。') +
      '</section>' +
      '<h3 class="dp-h3"><span>傳話的玩法</span><small>' + chainModes.length + ' 種</small></h3><div class="dp-modes">' + chainModes.map(modeCard).join('') + '</div>' +
      '<h3 class="dp-h3"><span>你畫我猜的玩法</span><small>' + guessModes.length + ' 種</small></h3><div class="dp-modes">' + guessModes.map(modeCard).join('') + '</div>' +
      '<h3 class="dp-h3"><span>更多</span></h3><div class="dp-tiles">' +
        '<button type="button" class="dp-tile" data-a="go" data-s="studio">' + art('studio') + '<b>自由畫室</b><small>不計時，慢慢畫</small></button>' +
        '<button type="button" class="dp-tile" data-a="go" data-s="works">' + art('works') + '<b>作品集</b><small>畫冊和畫作</small></button>' +
        '<button type="button" class="dp-tile" data-a="go" data-s="words">' + art('words') + '<b>題庫工坊</b><small>自己的題目清單</small></button>' +
        '<button type="button" class="dp-tile" data-a="go" data-s="records">' + art('records') + '<b>紀錄</b><small>積分榜與對局</small></button>' +
      '</div>' +
      '<p class="dp-foot">畫作和紀錄只存在這台裝置。和朋友聯機時，畫作只傳給同一個房間的人。</p>' +
    '</div>';
    hydrate(view);
    var unwatch = null;
    if (BG && BG.watch) { try { unwatch = BG.watch(function () { detectAI().then(function () { var w = $('.dp-aiwrap', view); if (w) w.innerHTML = aiChip(); }); }); } catch (e) { unwatch = null; } }
    if (aiState === 'unknown') detectAI().then(function () { var w = $('.dp-aiwrap', view); if (w) w.innerHTML = aiChip(); });
    view.onclick = function (e) {
      var b = hit(e, '[data-a]'); if (!b) return;
      SFX.unlock(); var a = b.dataset.a;
      if (a === 'back') { back(); return; }
      sfx('tap');
      if (a === 'settings') show('settings');
      else if (a === 'go') show(b.dataset.s);
      else if (a === 'start' || a === 'mode') show('room', { mode: b.dataset.m });
      else if (a === 'online') { if (DP.online) DP.online.open(b.dataset.m); else toast('聯機還沒準備好'); }
      else if (a === 'howto') howto(b.dataset.m);
      else if (a === 'aisetup') BG.setup();
    };
    return { leave: function () { if (typeof unwatch === 'function') unwatch(); } };
  };

  // ───────── 自由畫室 ─────────
  var STUDIO_KEY = 'warmth.drawparty.studio';
  SCREENS.studio = function (p) {
    var draft = p.work ? null : ls(STUDIO_KEY), pad = null, saveT = 0, workId = p.work ? p.work.id : (draft && draft.id) || '';
    view.innerHTML = head(p.work ? (p.work.title || '畫作') : '自由畫室', { kicker: '不計時，慢慢畫', right: '<div class="dp-hbtns"><button type="button" class="dp-ib" data-a="replay" aria-label="回放">' + ic('play') + '</button><button type="button" class="dp-ib" data-a="paper" aria-label="畫紙">' + ic('layers') + '</button><button type="button" class="dp-ib" data-a="more" aria-label="存檔與分享">' + ic('share') + '</button></div>' }) +
      '<div class="dp-studio"><div class="dp-board" id="dpstudio"></div></div>';
    var start = p.work ? C.unpack(p.work.draw) : draft && draft.draw ? C.unpack(draft.draw) : null;
    pad = C.mount($('#dpstudio', view), board({ draw: start, paper: (start && start.bg) || SET.paper, onChange: function () { clearTimeout(saveT); saveT = setTimeout(autosave, 800); } }));
    function autosave() { if (!pad) return; if (p.work) return; ls(STUDIO_KEY, { id: workId, draw: pad.toJSON(true), t: Date.now() }); }
    function saveWork() {
      if (pad.isEmpty()) { toast('先畫點東西再存'); return Promise.resolve(null); }
      var id = workId || 'w' + uid(), d = pad.toJSON(true), w = { id: id, kind: 'draw', title: (p.work && p.work.title) || '自由畫室 ' + fmtDate(Date.now()), draw: d, thumb: C.image(pad.toJSON(), { max: 360, type: 'image/webp', quality: 0.8 }), t: Date.now(), pin: p.work ? !!p.work.pin : true };
      return Works.put(w).then(function () { workId = id; if (!p.work) ls(STUDIO_KEY, { id: id, draw: d, t: Date.now() }); toast('存進作品集了'); return w; }, function (e) { toast(e.message || '存不進去'); return null; });
    }
    view.onclick = function (e) {
      var b = hit(e, '[data-a]'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'back') { autosave(); back(); return; }
      if (a === 'replay') { sfx('page'); var d = pad.toJSON(); if (C.isEmpty(d)) { toast('還沒有筆畫可以回放'); return; } pad.play(d, { speed: 1.6, onSound: function (k, v) { sfx('draw', { v: v }); } }); }
      else if (a === 'paper') {
        var cur0 = pad.toJSON().bg;
        var s = sheet('<div class="dp-papers">' + Object.keys(C.PAPER).map(function (k) { return '<button type="button" class="dp-paper' + (k === cur0 ? ' on' : '') + '" data-k="' + k + '" style="--c:' + C.PAPER[k] + '"><i></i>' + esc({ cream: '奶油', lilac: '薰衣草', mint: '薄荷', night: '夜色', white: '白紙' }[k]) + '</button>'; }).join('') + '</div><p class="dp-note">換紙不會動到畫好的筆畫。</p>', { title: '畫紙' });
        s.el.onclick = function (ev) { var k = ev.target.closest('[data-k]'); if (!k) return; var d2 = pad.toJSON(); d2.bg = k.dataset.k; pad.load(d2); autosave(); s.close(); };
      } else if (a === 'more') {
        var s2 = sheet('<div class="dp-acts">' +
          '<button type="button" class="dp-act" data-k="save">' + ic('star') + '<b>存進作品集</b></button>' +
          '<button type="button" class="dp-act" data-k="png">' + ic('down') + '<b>存成圖片</b></button>' +
          '<button type="button" class="dp-act" data-k="moments">' + ic('share') + '<b>發到 ANGEL.NET</b></button>' +
          '<button type="button" class="dp-act" data-k="new">' + ic('plus') + '<b>換一張新的紙</b></button></div>', { title: '存檔與分享' });
        s2.el.onclick = function (ev) {
          var k = ev.target.closest('[data-k]'); if (!k) return;
          var d = pad.toJSON();
          if (k.dataset.k === 'save') { s2.close(); saveWork(); }
          else if (k.dataset.k === 'png') { if (C.isEmpty(d)) { toast('先畫點東西'); return; } s2.close(); canvasBlob(C.render(d, 1600, 1200)).then(function (bl) { if (bl) saveFile(bl, 'drawparty-drawing-' + fileStamp() + '.png'); }); }
          else if (k.dataset.k === 'moments') { if (C.isEmpty(d)) { toast('先畫點東西'); return; } s2.close(); toMoments([C.render(d, 1200, 900)]); }
          else if (k.dataset.k === 'new') { s2.close(); confirmBox('換一張新的紙', '目前這張會先存進作品集，然後給你一張空白的紙。', '好').then(function (ok) { if (!ok) return; (pad.isEmpty() ? Promise.resolve() : saveWork()).then(function () { workId = ''; pad.load(C.empty(SET.paper)); ls(STUDIO_KEY, null); }); }); }
        };
      }
    };
    return { leave: function () { clearTimeout(saveT); autosave(); if (pad) pad.destroy(); pad = null; } };
  };
  /** 畫板共用的設定：商城筆刷照擁有／試用狀態、音效 */
  var ownedCache = {};
  function refreshOwned() { if (window.WarmthTrial && window.WarmthTrial.owned) window.WarmthTrial.owned().then(function (m) { ownedCache = m || {}; }, NOOP); }
  refreshOwned();
  function unlocked(sku) { if (ownedCache[sku]) return true; return !!(window.WarmthTrial && window.WarmthTrial.until && window.WarmthTrial.until(sku)); }
  function board(o) {
    return Object.assign({
      unlocked: unlocked,
      shop: function (sku) { if (W.live && W.go) W.go('Store.html#item=' + sku); else toast('從 WARMTH 主畫面打開才能逛商城'); },
      onSound: function (k, v) { if (k === 'draw') sfx('draw', { v: v }); else if (k === 'tool') sfx('tool'); else if (k === 'undo') sfx('undo'); }
    }, o || {});
  }

  // ───────── 作品集 ─────────
  SCREENS.works = function (p) {
    var tab = p.tab || 'album';
    view.innerHTML = head('作品集', { kicker: '畫冊與畫作' }) +
      '<div class="dp-tabs" role="tablist"><button type="button" role="tab" data-t="album">畫冊</button><button type="button" role="tab" data-t="draw">畫作</button><button type="button" role="tab" data-t="pin">收藏</button></div>' +
      '<div class="dp-works" id="dpworks"><p class="dp-empty">讀取中…</p></div>';
    function paint() {
      $$('.dp-tabs [data-t]', view).forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); b.setAttribute('aria-selected', b.dataset.t === tab ? 'true' : 'false'); });
      Works.all().then(function (all) {
        var list = all.filter(function (w) { return tab === 'pin' ? w.pin : tab === 'album' ? w.kind === 'album' : w.kind === 'draw'; });
        var box = $('#dpworks', view); if (!box) return;
        if (!list.length) { box.innerHTML = '<div class="dp-emptyart">' + art(tab === 'album' ? 'book' : 'pencil', 'lg') + '<p>' + (tab === 'album' ? '玩完一局傳話，畫冊會自動放在這裡。' : tab === 'pin' ? '按畫冊或畫作上的星星，就會收藏在這裡。' : '自由畫室和你畫我猜存下來的畫會在這裡。') + '</p></div>'; return; }
        box.innerHTML = '<div class="dp-wgrid">' + list.map(function (w) {
          var mode = w.mode && E.mode(w.mode);
          return '<article class="dp-work" data-id="' + esc(w.id) + '"><button type="button" class="dp-wthumb" data-a="open" aria-label="打開「' + esc(w.title || (mode ? mode.zh : '畫作')) + '」">' + (w.thumb ? '<img src="' + esc(w.thumb) + '" alt="">' : art(w.kind === 'album' ? 'book' : 'pencil')) + '</button>' +
            '<div class="dp-wmeta"><b>' + esc(w.title || (mode ? mode.zh : '畫作')) + '</b><small>' + (mode ? esc(mode.zh) + ' ・ ' : '') + fmtDate(w.t) + '</small></div>' +
            '<div class="dp-wacts"><button type="button" class="dp-ib sm' + (w.pin ? ' is-pin' : '') + '" data-a="pin" aria-label="' + (w.pin ? '取消收藏' : '收藏') + '" aria-pressed="' + !!w.pin + '">' + ic(w.pin ? 'starf' : 'star') + '</button>' +
            '<button type="button" class="dp-ib sm" data-a="del" aria-label="刪除">' + ic('trash') + '</button></div></article>';
        }).join('') + '</div>';
      }, function (e) { var box = $('#dpworks', view); if (box) box.innerHTML = '<p class="dp-empty">' + esc(e.message || '作品集打不開') + '</p>'; });
    }
    paint();
    view.onclick = function (e) {
      var b = hit(e, '[data-a],[data-t]'); if (!b) return;
      if (b.dataset.t) { tab = b.dataset.t; cur.params.tab = tab; sfx('tap'); paint(); return; }
      var a = b.dataset.a; if (a === 'back') { back(); return; }
      var card = b.closest('[data-id]'), id = card && card.dataset.id; if (!id) return;
      Works.get(id).then(function (w) {
        if (!w) { toast('找不到這份作品'); paint(); return; }
        if (a === 'open') { sfx('page'); if (w.kind === 'album') show('album', { work: w }); else show('studio', { work: w }); }
        else if (a === 'pin') { w.pin = !w.pin; Works.put(w).then(paint); sfx('tap'); }
        else if (a === 'del') confirmBox('刪除作品', '「' + (w.title || '這份作品') + '」刪掉就找不回來了。', '刪除', true).then(function (ok) { if (ok) Works.del(id).then(function () { toast('刪掉了'); paint(); }); });
      });
    };
  };

  // ───────── 題庫工坊 ─────────
  SCREENS.words = function () {
    var Wd = words(), cat = '', q = '';
    // 搜尋：繁簡都算（轉成簡體再比），同義說法也找
    function searchWords(text) {
      var cv = toSimp(), nz = function (x) { x = String(x || '').toLowerCase().replace(/\s+/g, ''); return cv ? cv(x) : x; }, k = nz(text);
      if (!k) return [];
      return Wd.all({ minor: SET.minor }).filter(function (e) { return nz(e.w).indexOf(k) >= 0 || (e.alts || []).some(function (a) { return nz(a).indexOf(k) >= 0; }); }).slice(0, 120);
    }
    view.innerHTML = head('題庫工坊', { kicker: '內建題庫與自己的清單' }) + '<div class="dp-words" id="dpwords"></div>';
    function paint() {
      var box = $('#dpwords', view); if (!box) return;
      var L = lists(), total = Wd && Wd.count ? (Wd.count().words || 0) : 0;
      var html = '<section class="dp-card"><div class="dp-card-h"><b>我的清單</b><button type="button" class="dp-btn sm" data-a="newlist">' + ic('plus') + '新清單</button></div>' +
        (L.length ? '<div class="dp-lists">' + L.map(function (l) {
          return '<div class="dp-list" data-id="' + esc(l.id) + '"><label class="dp-sw"><input type="checkbox" data-a="toggle"' + (l.on ? ' checked' : '') + '><i></i></label><div><b>' + esc(l.name) + '</b><small>' + l.words.length + ' 個題目' + (l.on ? ' ・ 開房間時會加進去' : '') + '</small></div>' +
            '<button type="button" class="dp-ib sm" data-a="edit" aria-label="編輯">' + ic('edit') + '</button><button type="button" class="dp-ib sm" data-a="dellist" aria-label="刪除">' + ic('trash') + '</button></div>';
        }).join('') + '</div>' : '<p class="dp-note">還沒有自己的清單。打開的清單會在你畫我猜裡出題（三個選項裡最多一個），傳話的「給我靈感」也會用到。</p>') +
        (aiState === 'ai' ? '<button type="button" class="dp-btn wide" data-a="aigen">' + ic('sparkle') + '請 AI 依主題出一份清單</button>' : '<p class="dp-note">接上 AI 之後，可以請 AI 依主題出一份清單。' + (BG && BG.setup && aiState === 'demo' ? '<button type="button" class="dp-link" data-a="aisetup">去接上 AI</button>' : '') + '</p>') +
        '</section>';
      if (Wd && Wd.CATS) {
        var shown = q ? searchWords(q) : cat ? Wd.all({ cats: [cat], minor: SET.minor }).slice(0, 160) : [];
        html += '<section class="dp-card"><div class="dp-card-h"><b>內建題庫</b><small>' + total + ' 個題目</small></div>' +
          '<input class="dp-in" type="search" data-a="q" placeholder="搜尋題目（繁簡都可以）" value="' + esc(q) + '">' +
          '<div class="dp-chips">' + Wd.CATS.filter(function (c) { return !(SET.minor && c.teen); }).map(function (c) { return '<button type="button" class="dp-chip' + (c.id === cat ? ' on' : '') + '" data-a="cat" data-c="' + c.id + '">' + esc(c.zh) + '<small>' + Wd.all({ cats: [c.id] }).length + '</small></button>'; }).join('') + '</div>' +
          (shown.length ? '<div class="dp-wordcloud">' + shown.map(function (e) { return '<span class="lv' + (e.lv || 2) + '" title="' + esc((e.alts || []).join('、')) + '">' + esc(e.w) + '</span>'; }).join('') + '</div><p class="dp-note">顏色越深越難。滑過去可以看到也算對的說法。</p>' : (cat || q ? '<p class="dp-note">沒有找到。</p>' : '<p class="dp-note">點一個分類看看裡面有什麼題目。</p>')) +
          '</section>';
      } else html += '<section class="dp-card"><p class="dp-note">內建題庫還在載入。</p></section>';
      box.innerHTML = html;
    }
    paint();
    function editList(l) {
      var s = sheet('<label class="dp-lbl">清單名稱<input class="dp-in" data-k="name" maxlength="16" value="' + esc(l.name) + '"></label>' +
        '<label class="dp-lbl">題目（一行一個，或用逗號分開；每個最多 12 個字，最多 300 個）<textarea class="dp-in" data-k="words" rows="9">' + esc(l.words.join('\n')) + '</textarea></label>' +
        '<div class="dp-row end"><button type="button" class="dp-btn ghost" data-k="cancel">取消</button><button type="button" class="dp-btn pri" data-k="ok">存起來</button></div>', { title: l.id ? '編輯清單' : '新清單' });
      s.el.onclick = function (ev) {
        var k = ev.target.closest('[data-k]'); if (!k || k.tagName === 'INPUT' || k.tagName === 'TEXTAREA') return;
        if (k.dataset.k === 'cancel') { s.close(); return; }
        if (k.dataset.k !== 'ok') return;
        var name = clip($('[data-k=name]', s.el).value, 16) || '我的題目';
        var ws = $('[data-k=words]', s.el).value.split(/[\n,，、;；]+/).map(function (w) { return clip(w, 12); }).filter(Boolean);
        var uniq = []; ws.forEach(function (w) { if (uniq.indexOf(w) < 0) uniq.push(w); });
        if (!uniq.length) { toast('至少要有一個題目'); return; }
        var all = lists(), i = all.findIndex(function (x) { return x.id === l.id; });
        var nl = { id: l.id || 'l' + uid(), name: name, words: uniq.slice(0, 300), on: l.id ? l.on : true, t: Date.now() };
        if (i >= 0) all[i] = nl; else all.unshift(nl);
        saveLists(all); s.close(); toast('存起來了'); paint();
      };
    }
    view.oninput = function (e) { if (e.target.dataset.a === 'q') { q = e.target.value.trim(); cat = ''; var pos = e.target.selectionStart; paint(); var inp = $('[data-a=q]', view); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (x) { /* 略過 */ } } } };
    view.onchange = function (e) {
      if (e.target.dataset.a !== 'toggle') return;
      var id = e.target.closest('[data-id]').dataset.id, all = lists(); all.forEach(function (l) { if (l.id === id) l.on = e.target.checked; }); saveLists(all); paint();
    };
    view.onclick = function (e) {
      var b = hit(e, '[data-a]'); if (!b || b.tagName === 'INPUT') return;
      var a = b.dataset.a;
      if (a === 'back') { back(); return; }
      if (a === 'cat') { sfx('tap'); cat = cat === b.dataset.c ? '' : b.dataset.c; q = ''; paint(); return; }
      if (a === 'newlist') { editList({ id: '', name: '', words: [] }); return; }
      if (a === 'aisetup') { BG.setup(); return; }
      if (a === 'aigen') {
        promptBox('請 AI 出題', { text: '想要什麼主題？例如「夏天」「廚房裡的東西」「童話故事」。AI 會出 30 個適合畫的題目。', ph: '主題', max: 20, ok: '出題' }).then(function (topic) {
          topic = clip(topic || '', 20); if (!topic) return;
          toast('AI 正在出題…', { ms: 9000 });
          BG.askJSON('你是畫畫遊戲的出題人。只輸出 JSON。', '主題：「' + topic + '」。出 30 個適合在「你畫我猜」裡畫出來的題目：繁體中文、每個 1～6 個字、具體能畫、不要重複、不要政治或成人內容。輸出 {"words":["…"]}', { maxTokens: 600, timeoutMs: 30000 }).then(function (j) {
            var ws = j && Array.isArray(j.words) ? j.words.map(function (w) { return clip(w, 12); }).filter(Boolean) : [];
            if (!ws.length) { toast('AI 沒有給出能用的題目，再試一次'); return; }
            editList({ id: '', name: topic, words: ws.slice(0, 60) });
          }, function (er) { toast((BG.explain ? BG.explain(er) : er.message) || 'AI 出題失敗'); });
        });
        return;
      }
      var row = b.closest('[data-id]'); if (!row) return;
      var l = lists().filter(function (x) { return x.id === row.dataset.id; })[0]; if (!l) return;
      if (a === 'edit') editList(l);
      else if (a === 'dellist') confirmBox('刪除清單', '「' + l.name + '」裡的 ' + l.words.length + ' 個題目會一起刪掉。', '刪除', true).then(function (ok) { if (ok) { saveLists(lists().filter(function (x) { return x.id !== l.id; })); paint(); } });
    };
  };

  // ───────── 紀錄 ─────────
  SCREENS.records = function () {
    var s = stats(), people = Object.keys(s.people).map(function (k) { var r = s.people[k]; r.id = k; return r; }).sort(function (a, b) { return b.points - a.points || b.wins - a.wins; });
    var modeRows = Object.keys(s.games).map(function (k) { return { m: E.mode(k), n: s.games[k] }; }).filter(function (r) { return r.m; }).sort(function (a, b) { return b.n - a.n; });
    view.innerHTML = head('紀錄', { kicker: '這台裝置上的對局' }) + '<div class="dp-records">' +
      '<section class="dp-stats"><div><b>' + s.guess.played + '</b><small>你畫我猜場數</small></div><div><b>' + s.guess.wins + '</b><small>拿下第一</small></div><div><b>' + s.guess.best + '</b><small>單場最高分</small></div><div><b>' + s.books + '</b><small>翻過的畫冊</small></div></section>' +
      '<section class="dp-card"><div class="dp-card-h"><b>你畫我猜積分榜</b><small>累計分數</small></div>' + (people.length ? '<ol class="dp-rank">' + people.slice(0, 20).map(function (r, i) {
        return '<li><span class="dp-rk">' + (i + 1) + '</span>' + face(r, 34) + '<div><b>' + esc(r.name) + (r.ai ? ' <em class="dp-tag">AI</em>' : '') + '</b><small>' + r.games + ' 場 ・ 第一名 ' + r.wins + ' 次</small></div><strong>' + r.points + '</strong></li>';
      }).join('') + '</ol>' : '<p class="dp-note">玩一局你畫我猜，就會開始記分。</p>') + '</section>' +
      '<section class="dp-card"><div class="dp-card-h"><b>玩過的玩法</b></div>' + (modeRows.length ? '<div class="dp-bars">' + modeRows.map(function (r) { return '<div class="dp-bar"><span>' + esc(r.m.zh) + '</span><i style="--w:' + Math.round(100 * r.n / modeRows[0].n) + '%"></i><b>' + r.n + '</b></div>'; }).join('') + '</div>' : '<p class="dp-note">還沒有玩過。</p>') + '</section>' +
      '<section class="dp-card"><div class="dp-card-h"><b>最近的對局</b></div>' + (s.recent.length ? '<ul class="dp-recent">' + s.recent.slice(0, 15).map(function (r) { var m = E.mode(r.mode); return '<li' + (r.id ? ' data-id="' + esc(r.id) + '"' : '') + '><span>' + fmtDate(r.t) + '</span><b>' + esc(m ? m.zh : r.mode) + '</b><small>' + esc(r.text) + '</small>' + (r.id ? ic('next') : '') + '</li>'; }).join('') + '</ul>' : '<p class="dp-note">還沒有對局。</p>') + '</section>' +
      '</div>';
    hydrate(view);
    view.onclick = function (e) {
      var b = hit(e, '[data-a],[data-id]'); if (!b) return;
      if (b.dataset.a === 'back') { back(); return; }
      if (b.dataset.id) Works.get(b.dataset.id).then(function (w) { if (w) show('album', { work: w }); else toast('這份畫冊已經不在作品集了'); });
    };
  };

  // ───────── 設定 ─────────
  SCREENS.settings = function () {
    function paint() {
      view.innerHTML = head('設定', { kicker: '傳話遊戲' }) + '<div class="dp-settings">' +
        '<section class="dp-card"><div class="dp-card-h"><b>我的名牌</b></div><div class="dp-nameplate">' + face(ME, 52) + '<div><b>' + esc(ME.name) + '</b><small>遊戲裡大家看到的名字</small></div><button type="button" class="dp-btn sm" data-a="nick">' + ic('edit') + '改名字</button></div></section>' +
        '<section class="dp-card"><div class="dp-card-h"><b>聲音與震動</b></div>' +
          row('sound', '音效', '鉛筆沙沙聲、翻頁、猜中的鈴聲', SET.sound) +
          '<label class="dp-range"><span>音量</span><input type="range" min="0" max="100" value="' + Math.round(SET.vol * 100) + '" data-a="vol"' + (SET.sound ? '' : ' disabled') + '><b>' + Math.round(SET.vol * 100) + '</b></label>' +
          row('haptics', '震動', '猜中、時間快到時輕輕震一下（手機）', SET.haptics) + '</section>' +
        '<section class="dp-card"><div class="dp-card-h"><b>遊戲</b></div>' +
          row('minor', '全年齡題庫', '只出適合所有年齡的題目', SET.minor) +
          row('lines', '角色會說話', '角色在遊戲裡講幾句話' + (aiState === 'ai' ? '（有接 AI 時由模型說，會用到 AI 額度）' : '（現在是固定台詞）'), SET.lines) +
          '<div class="dp-field"><span>AI 交卷速度<small>角色畫完、寫完的快慢（你交了以後角色會加快）</small></span><div class="dp-seg" data-a="pace">' + [['slow', '慢慢來'], ['normal', '一般'], ['fast', '很快']].map(function (x) { return '<button type="button" data-v="' + x[0] + '"' + (SET.aiPace === x[0] ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>' +
          '<div class="dp-field"><span>預設畫紙</span><div class="dp-seg" data-a="paper">' + Object.keys(C.PAPER).map(function (k) { return '<button type="button" data-v="' + k + '"' + (SET.paper === k ? ' class="on"' : '') + '>' + { cream: '奶油', lilac: '薰衣草', mint: '薄荷', night: '夜色', white: '白紙' }[k] + '</button>'; }).join('') + '</div></div>' +
        '</section>' +
        '<section class="dp-card"><div class="dp-card-h"><b>AI 角色</b></div><div class="dp-aiwrap">' + aiChip() + '</div><p class="dp-note">角色只看得到輪到它的那一頁和公開的提示，看不到答案和別人的畫冊。沒接 AI 時用內建畫技和形狀辨識（上面的 AI 狀態會寫明），角色說的話和留言會標示「示範」。</p></section>' +
        '<section class="dp-card"><div class="dp-card-h"><b>隱私與資料</b></div><p class="dp-note">畫冊、畫作、紀錄都只存在這台裝置（每個身分各一份）。和朋友聯機時，畫作只傳給同一個房間的人，房間結束後伺服器上的畫作會在 7 天內刪除。</p>' +
          '<div class="dp-row"><button type="button" class="dp-btn bad ghost" data-a="clearworks">清除作品集</button><button type="button" class="dp-btn bad ghost" data-a="clearstats">清除紀錄</button></div></section>' +
        '</div>';
      hydrate(view);
    }
    function row(k, t, d, on) { return '<label class="dp-toggle"><span><b>' + esc(t) + '</b><small>' + esc(d) + '</small></span><input type="checkbox" data-k="' + k + '"' + (on ? ' checked' : '') + '><i></i></label>'; }
    paint();
    view.onchange = function (e) { var k = e.target.dataset.k; if (k) { SET[k] = e.target.checked; saveSet(); if (k === 'sound' && SET.sound) { SFX.unlock(); sfx('tap'); } paint(); } };
    view.oninput = function (e) { if (e.target.dataset.a === 'vol') { SET.vol = clamp(Number(e.target.value) / 100, 0, 1); saveSet(); var b = e.target.parentNode.querySelector('b'); if (b) b.textContent = Math.round(SET.vol * 100); } };
    view.onclick = function (e) {
      var b = hit(e, '[data-a],[data-v]'); if (!b) return;
      if (b.dataset.v) { var g = b.parentNode.dataset.a; if (g === 'pace') SET.aiPace = b.dataset.v; if (g === 'paper') SET.paper = b.dataset.v; saveSet(); sfx('tap'); paint(); return; }
      var a = b.dataset.a;
      if (a === 'back') { back(); return; }
      if (a === 'aisetup') { BG.setup(); return; }
      if (a === 'nick') promptBox('改名字', { value: ME.name, max: 16, ph: '遊戲裡的名字' }).then(function (v) { v = clip(v || '', 16); if (!v) return; SET.nick = v; ME.name = v; saveSet(); paint(); });
      if (a === 'clearworks') confirmBox('清除作品集', '所有畫冊和畫作都會刪掉，找不回來。', '全部刪除', true).then(function (ok) { if (ok) Works.clear().then(function () { ls(STUDIO_KEY, null); toast('作品集清空了'); }); });
      if (a === 'clearstats') confirmBox('清除紀錄', '積分榜、對局紀錄都會歸零。', '清除', true).then(function (ok) { if (ok) { ls(ST_KEY, null); toast('紀錄清空了'); } });
    };
  };

  // ───────── 全域 ─────────
  root.addEventListener('pointerdown', function () { SFX.unlock(); }, { passive: true });
  sheetWrap.addEventListener('click', function (e) { var b = e.target.closest('[data-a="sheetx"]'); if (b) { closeSheet(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheetWrap.hidden) { closeSheet(); e.preventDefault(); } });

  function boot() {
    loadMe();
    var h = (location.hash || '').replace('#', '');
    show('lobby', {}, { root: true });
    var jm = /^join=([0-9A-Za-z]{6})$/.exec(h);
    if (h === 'studio' || h === 'works' || h === 'words' || h === 'records') show(h);
    else if (h === 'guess') show('room', { mode: 'guess' });
    else if (h === 'online' && window.DP.online) window.DP.online.open();
    else if (jm && window.DP.online) window.DP.online.join(jm[1]);
    detectAI();
  }

  var DP = window.DP = {
    W: W, E: E, C: C, AI: AI, ART: ART, BG: BG, SFX: SFX, SET: SET, ME: ME, SCREENS: SCREENS, Works: Works,
    esc: esc, $: $, $$: $$, ls: ls, clamp: clamp, uid: uid, chars: chars, clip: clip, toSimp: toSimp, fmtDate: fmtDate, fileStamp: fileStamp,
    toast: toast, buzz: buzz, sfx: sfx, ic: ic, art: art, face: face, pc: pc, pcs: pcs, SEATC: SEATC, hydrate: hydrate, head: head, sheet: sheet, closeSheet: closeSheet, confirm: confirmBox, prompt: promptBox,
    show: show, back: back, view: function () { return view; }, howto: howto, tips: tips, tipDone: tipDone, hscroll: hscroll, intoView: intoView, root: root, saveSet: saveSet, stats: stats, record: record, lists: lists, customWords: customWords,
    cast: cast, aiSeat: aiSeat, aiState: function () { return aiState; }, detectAI: detectAI, aiChip: aiChip, board: board, unlocked: unlocked,
    saveFile: saveFile, canvasBlob: canvasBlob, toMoments: toMoments, words: words, catZh: catZh, reduce: REDUCE, boot: boot
  };
})();
