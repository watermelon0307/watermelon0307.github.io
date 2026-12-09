/* 營運後台 ·「聊天監控」
 * 列出最近活躍的對話（使用者代號、角色、最後一則的時間、幾則訊息、有沒有安全提醒或被檢舉），點進去看內容，每 10 秒自動更新。
 * 保護：
 *   - 後端（llm 函式 /admin/chat*）比對管理金鑰才給資料；這一頁只是畫面，藏起來不算保護。
 *   - 存取紀錄可以開關（後端 warmth_config 的 chat_audit；GET／POST /admin/chat/audit，切換在「安全與權限 → 操作日誌」）：
 *       開著：打開一段對話、用關鍵字搜尋內容，後端都會寫一筆存取紀錄（誰＝下面填的名字、什麼時候、看了哪一段）；要先填名字。
 *             自動更新不另外寫一筆，只把同一筆的次數 +1。名字只留在這個分頁（sessionStorage 的 warmth.ops.name）。
 *       關著（內測）：查看不留紀錄、不用填名字；畫面寫「內測中：查看不留紀錄」。
 *       後端還沒有這個開關（404／not_ready）或讀不到：當作開著（照舊要填名字），不會因為讀不到就少記。
 *   - 使用者只顯示代號（U- 加 8 碼），不顯示信箱、手機號；畫面上不顯示任何金鑰。
 *   - 列表不含訊息內容，要點進去（會留紀錄）才看得到。
 * 後端：supabase/migrations/20261226_warmth_ops_monitor_gifts.sql；說明見 docs/ops-monitor.md。
 * ops.js 只留掛勾：OpsMonitor.show(box, hooks)、click(a, b)、stop()。
 */
(function () {
  'use strict';
  var H = null, box = null, timer = 0, EVERY = 10000;
  var M = { view: 'list', filter: 'all', q: '', list: null, err: null, counts: null, conv: null, msgs: [], lastId: 0, cerr: null, log: null, lerr: null, auto: true, at: 0, busy: false, audit: null, auditP: null };
  var FLAG = { selfharm: '提到自傷或輕生', minor_sexual: '未成年和性有關', violence: '暴力或威脅' };
  var TYPE = { direct: '一對一', group: '群組', story: '劇情' };
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }
  function name() { return sessionStorage.getItem('warmth.ops.name') || ''; }
  // 存取紀錄開著（或還不確定、後端沒有這個開關）就要先填名字；只有後端明說關著才不用
  function needName() { return M.audit !== false; }
  function auditLoad() {
    M.auditP = H.api('/admin/chat/audit').then(function (r) { M.audit = !(r && r.on === false); }, function () { M.audit = true; })
      .then(function () { var w = document.getElementById('omwho'); if (w && alive()) w.innerHTML = nameBar(); if (M.view === 'log') drawLog(); });
    return M.auditP;
  }
  function setAudit(on) { M.audit = !!on; if (alive()) draw(); }
  function hms(t) { var d = new Date(t); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2); }
  function ago(t) {
    var s = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 1000));
    return s < 60 ? '剛剛' : s < 3600 ? Math.floor(s / 60) + ' 分鐘前' : s < 86400 ? Math.floor(s / 3600) + ' 小時前' : H.when(t);
  }

  function show(el, hooks) {
    H = hooks; box = el; auditLoad();
    if (M.view === 'conv' && M.convId && (name() || M.audit === false)) { open(M.convId); start(); return; }   // 回到這一區：重新打開（再記一次紀錄），不直接拿舊的內容出來
    if (M.view === 'conv') M.view = 'list';
    draw(); load(); start();
  }
  function stop(clear) { clearInterval(timer); timer = 0; if (clear) { M.audit = null; M.view = 'list'; M.conv = null; M.convId = null; M.msgs = []; M.list = null; M.log = null; M.q = ''; } }   // clear：登出時把看過的內容從記憶體拿掉
  function start() { stop(); timer = setInterval(tick, EVERY); }
  function alive() { return box && document.body.contains(box); }
  function tick() {
    if (!alive()) { stop(); return; }
    if (!M.auto || document.hidden || M.busy) return;
    if (M.view === 'conv') more(); else if (M.view === 'list') load(true);
  }

  // ---------- 畫面 ----------
  function nameBar() {
    var n = name();
    if (M.audit === false) return '<div class="om-who om-beta" data-audit="off"><span><b>內測中：查看不留紀錄</b>（存取紀錄關著，不用填名字）。正式上線或送商店審核前要打開：「安全與權限 → 操作日誌」。</span></div>';
    if (M.audit === null && !n) return '<p class="op-fine">正在確認查看對話要不要留紀錄…</p>';
    return n ? '<div class="om-who"><span>查看的人：<b>' + esc(n) + '</b>（每次打開對話都會記下這個名字）</span><button type="button" class="op-btn" data-o="mon-rename">換名字</button></div>'
      : '<section class="op-card om-name"><h2>先填你的名字</h2><p>打開任何一段對話之前要先填。每一次查看都會記下「誰、什麼時候、看了哪一段」，在下面的「存取紀錄」看得到。名字只留在這個分頁。</p>' +
        '<label class="op-lab" for="mname">你的名字（例如：小美、客服 A）</label><input class="op-in" id="mname" maxlength="30" autocomplete="off">' +
        '<div class="op-row"><button type="button" class="op-btn pri" data-o="mon-name">記住名字</button></div></section>';
  }
  function chips() {
    var c = M.counts || {}, cur = M.view === 'log' ? 'log' : M.filter;
    var l = [['all', '最近活躍', c.active], ['flagged', '有安全提醒', c.flagged], ['reported', '被檢舉', c.reported], ['log', '存取紀錄']];
    return '<div class="op-chips" role="group" aria-label="要看哪些對話">' + l.map(function (x) { return '<button type="button" data-o="mon-f" data-k="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + (x[2] ? '<i>' + x[2] + '</i>' : '') + '</button>'; }).join('') + '</div>';
  }
  function autoBtn() {
    return '<button type="button" class="op-btn om-auto" data-o="mon-auto" aria-pressed="' + M.auto + '">' + (M.auto ? '自動更新：開（每 10 秒）' : '自動更新：關') + '</button>' +
      '<span class="om-at" role="status">' + (M.at ? '更新於 ' + hms(M.at) : '') + '</span>';
  }
  function draw() {
    if (!alive()) return;
    var h = '<div id="omwho">' + nameBar() + '</div>' + chips();
    if (M.view === 'log') h += '<div id="omlog"></div>';
    else if (M.view === 'conv') h += '<div id="omconv"></div>';
    else {
      h += '<div class="om-search"><label class="op-lab" for="mq">搜尋（使用者代號、角色名字，或對話裡的字' + (M.audit === false ? '' : '；存取紀錄開著時，用對話內容搜尋也會留紀錄') + '）</label>' +
        '<div class="om-sr"><input class="op-in" id="mq" maxlength="40" autocomplete="off" value="' + esc(M.q) + '" enterkeyhint="search"><button type="button" class="op-btn pri" data-o="mon-q">搜尋</button>' +
        (M.q ? '<button type="button" class="op-btn" data-o="mon-qx">清除</button>' : '') + '</div></div><div class="op-row om-bar">' + autoBtn() + '</div><div id="omlist"></div>';
    }
    box.innerHTML = h;
    var q = document.getElementById('mq'); if (q) q.addEventListener('keydown', function (e) { if (e.key === 'Enter') search(); });
    var nm = document.getElementById('mname'); if (nm) nm.addEventListener('keydown', function (e) { if (e.key === 'Enter') saveName(); });
    if (M.view === 'log') drawLog(); else if (M.view === 'conv') drawConv(); else drawList();
  }
  function drawList() {
    var el = document.getElementById('omlist'); if (!el) return;
    if (M.err) { el.innerHTML = UI().state(M.err, 'data-o="mon-re"', '對話清單讀不到'); return; }
    if (!M.list) { el.innerHTML = UI().loading('對話讀取中'); return; }
    if (!M.list.length) {
      el.innerHTML = M.q ? UI().empty('找不到符合「' + M.q + '」的對話', '換個字試試，或按「清除」。') : M.filter === 'flagged' ? UI().empty('沒有觸發安全規則的對話', '對話裡出現自傷、未成年和性、暴力威脅這類字詞時會列在這裡。')
        : M.filter === 'reported' ? UI().empty('沒有被檢舉的對話', '使用者檢舉自己的一段對話時會出現在這裡。') : UI().empty('還沒有任何對話', '使用者登入後聊天，訊息會存一份到後端，就會出現在這裡。');
      return;
    }
    el.innerHTML = '<ul class="om-list">' + M.list.map(function (c) {
      var tags = [];
      if (c.flags) tags.push('<span class="op-tag bug">⚠ 安全提醒 ' + c.flags + ' 則</span>');
      if (c.reported_at) tags.push('<span class="op-tag review">被檢舉</span>');
      if (c.hits) tags.push('<span class="op-tag">符合 ' + c.hits + ' 則</span>');
      return '<li><button type="button" class="om-conv" data-o="mon-open" data-id="' + esc(c.id) + '" aria-label="打開 ' + esc(c.user_code) + ' 和 ' + esc(c.char_name || '角色') + ' 的對話">' +
        '<span class="om-c1"><b>' + esc(c.user_code) + '</b><span>和 ' + esc(c.char_name || '（沒有名字的角色）') + '</span>' + (c.conv_type && c.conv_type !== 'direct' ? '<em>' + (TYPE[c.conv_type] || '') + '</em>' : '') + '</span>' +
        '<span class="om-c2"><span>最後一則 ' + esc(ago(c.last_at)) + '</span><span>' + H.nf(c.n) + ' 則訊息</span>' + tags.join('') + '</span><i aria-hidden="true">›</i></button></li>';
    }).join('') + '</ul>';
  }
  function drawConv() {
    var el = document.getElementById('omconv'); if (!el) return;
    var c = M.conv || {}, head = '<div class="op-row"><button type="button" class="op-btn" data-o="mon-back">← 回對話清單</button>' + autoBtn() + '</div>';
    if (M.cerr) { el.innerHTML = head + UI().state(M.cerr, 'data-o="mon-reopen"', '這段對話讀不到'); return; }
    if (!c.user_code) { el.innerHTML = head + UI().loading('對話讀取中'); return; }
    var flags = (c.flag_kinds || []).map(function (k) { return FLAG[k] || k; });
    el.innerHTML = head + '<section class="op-card om-head"><h2>' + esc(c.user_code) + ' 和 ' + esc(c.char_name || '角色') + '</h2>' +
      '<div class="op-meta"><span>' + (TYPE[c.conv_type] || '對話') + '</span><span>' + H.nf(c.n) + ' 則訊息</span><span>開始 ' + esc(H.when(c.first_at)) + '</span><span>最後一則 ' + esc(ago(c.last_at)) + '</span></div>' +
      (flags.length ? '<p class="om-warn">⚠ 有 ' + c.flags + ' 則觸發安全規則：' + esc(flags.join('、')) + '</p>' : '') +
      (c.reported_at ? '<p class="om-warn">使用者在 ' + esc(H.when(c.reported_at)) + ' 檢舉了這段對話' + (c.report_reason ? '：「' + esc(c.report_reason) + '」' : '') + '</p>' : '') +
      '<p class="op-fine">' + (M.audit === false || c.audit === false ? '內測中：這次查看沒有留紀錄（存取紀錄關著）。' : '這次查看已經記在存取紀錄（' + esc(name()) + '，' + hms(M.openedAt || Date.now()) + '）。') + '只顯示最近 300 則。</p></section>' +
      (M.msgs.length ? '<ol class="om-msgs">' + M.msgs.map(msg).join('') + '</ol>' : UI().empty('這段對話還沒有訊息', ''));
  }
  function msg(m) {
    var who = m.sender === 'user' ? '使用者' : m.sender === 'system' ? '系統' : (m.sender_name || (M.conv && M.conv.char_name) || '角色');
    return '<li class="om-m ' + esc(m.sender) + (m.flag ? ' flag' : '') + '"><div class="om-mh"><b>' + esc(who) + '</b><span>' + esc(H.when(m.at)) + '</span>' + (m.flag ? '<span class="op-tag bug">⚠ ' + esc(FLAG[m.flag] || m.flag) + '</span>' : '') + '</div><p>' + esc(m.content) + '</p></li>';
  }
  function drawLog() {
    var el = document.getElementById('omlog'); if (!el) return;
    if (M.lerr) { el.innerHTML = UI().state(M.lerr, 'data-o="mon-log"', '存取紀錄讀不到'); return; }
    if (!M.log) { el.innerHTML = UI().loading('存取紀錄讀取中'); return; }
    el.innerHTML = (M.audit === false ? '<p class="op-tipline"><b>存取紀錄現在關著（內測）</b>：查看對話不會再新增紀錄，下面是之前留下的。</p>' : '') + logHtml(M.log);
  }
  function logHtml(list) {
    return '<p class="op-tipline">最近 100 筆，新的在上面。同一個人 5 分鐘內重複看同一段（自動更新）算同一筆、記次數。紀錄不能從後台刪除。</p>' +
      (list.length ? '<ul class="om-log">' + list.map(function (r) {
        var what = r.action === 'search' ? '搜尋對話內容「' + esc(r.detail || '') + '」' : '打開 ' + esc(r.user_code || '') + ' 和 ' + esc(r.char_name || '角色') + ' 的對話';
        return '<li><b>' + esc(r.who) + '</b><span>' + what + '</span><small>' + esc(H.when(r.at)) + (r.times > 1 ? '，到 ' + esc(H.when(r.last_at)) + ' 為止自動更新了 ' + (r.times - 1) + ' 次' : '') + '</small></li>';
      }).join('') + '</ul>' : UI().empty('還沒有人查看過對話', '存取紀錄開著的時候，有人打開對話或搜尋對話內容就會記在這裡。'));
  }

  // ---------- 讀資料 ----------
  function counts() { H.api('/admin/chats/counts').then(function (c) { M.counts = c; var el = box && box.querySelector('.op-chips'); if (el && alive()) el.outerHTML = chips(); }, function () { /* 數字讀不到就不顯示 */ }); }
  function load(quiet) {
    if (M.view === 'log') { loadLog(); return; }
    if (M.view !== 'list') return;
    if (!quiet) { M.list = null; M.err = null; drawList(); counts(); }
    M.busy = true;
    H.api('/admin/chats?filter=' + encodeURIComponent(M.filter) + '&q=' + encodeURIComponent(M.q) + '&limit=60').then(function (r) {
      M.busy = false; M.list = r.list || []; M.err = null; M.at = Date.now(); if (M.view === 'list') { drawList(); stamp(); }
    }, function (e) { M.busy = false; if (quiet && M.list) return; M.err = e; M.list = null; if (M.view === 'list') drawList(); });
  }
  function stamp() { var s = box && box.querySelector('.om-at'); if (s) s.textContent = M.at ? '更新於 ' + hms(M.at) : ''; }
  function open(id) {
    if (M.audit === null && M.auditP) { M.auditP.then(function () { open(id); }); return; }
    if (needName() && !name()) { H.toast('先在上面填你的名字：每次查看都會記下是誰'); var n = document.getElementById('mname'); if (n) n.focus(); return; }
    M.view = 'conv'; M.convId = id; M.conv = null; M.msgs = []; M.lastId = 0; M.cerr = null; M.openedAt = Date.now();
    draw(); window.scrollTo(0, 0);
    M.busy = true;
    H.api('/admin/chat?id=' + encodeURIComponent(id) + '&after=0').then(function (r) {
      M.busy = false; M.conv = r.conv || {}; M.msgs = r.messages || []; M.lastId = M.msgs.length ? M.msgs[M.msgs.length - 1].id : 0; M.at = Date.now(); drawConv(); stamp();
    }, function (e) { M.busy = false; M.cerr = e; drawConv(); });
  }
  function more() {
    if (!M.convId || M.cerr) return;
    M.busy = true;
    H.api('/admin/chat?id=' + encodeURIComponent(M.convId) + '&after=' + M.lastId).then(function (r) {
      M.busy = false; if (M.view !== 'conv') return;
      var add = r.messages || []; M.conv = r.conv || M.conv; M.at = Date.now();
      if (add.length) { M.msgs = M.msgs.concat(add).slice(-300); M.lastId = add[add.length - 1].id; drawConv(); } else { drawConv(); }
      stamp();
    }, function () { M.busy = false; /* 自動更新失敗：下次再試，畫面上的不清掉 */ });
  }
  function loadLog() {
    M.log = null; M.lerr = null; drawLog();
    H.api('/admin/chat/log?limit=100').then(function (r) { M.log = r.list || []; drawLog(); }, function (e) { M.lerr = e; drawLog(); });
  }
  function search() { var q = document.getElementById('mq'); M.q = q ? q.value.trim() : ''; if (M.q && M.audit === null && M.auditP) { M.auditP.then(search); return; } if (M.q && needName() && !name()) { H.toast('用對話內容搜尋也會留紀錄：先在上面填你的名字'); return; } draw(); load(); }
  function saveName() {
    var n = document.getElementById('mname'), v = n ? n.value.trim().slice(0, 30) : '';
    if (!v) { H.toast('要填一個名字'); if (n) n.focus(); return; }
    sessionStorage.setItem('warmth.ops.name', v); H.toast('記住了：之後查看都會記成「' + v + '」'); draw();
  }

  function click(a, b) {
    if (a === 'mon-f') { var k = b.getAttribute('data-k'); if (k === 'log') { M.view = 'log'; } else { M.view = 'list'; M.filter = k; } draw(); load(); var f = box.querySelector('[data-o="mon-f"][data-k="' + k + '"]'); if (f) f.focus(); return true; }
    if (a === 'mon-re') { load(); return true; }
    if (a === 'mon-log') { loadLog(); return true; }
    if (a === 'mon-open') { open(b.getAttribute('data-id')); return true; }
    if (a === 'mon-reopen') { open(M.convId); return true; }
    if (a === 'mon-back') { M.view = 'list'; M.conv = null; M.msgs = []; M.convId = null; draw(); load(); return true; }
    if (a === 'mon-auto') { M.auto = !M.auto; b.setAttribute('aria-pressed', String(M.auto)); b.textContent = M.auto ? '自動更新：開（每 10 秒）' : '自動更新：關'; return true; }
    if (a === 'mon-q') { search(); return true; }
    if (a === 'mon-qx') { M.q = ''; draw(); load(); return true; }
    if (a === 'mon-name') { saveName(); return true; }
    if (a === 'mon-rename') { sessionStorage.removeItem('warmth.ops.name'); draw(); var n = document.getElementById('mname'); if (n) n.focus(); return true; }
    return false;
  }
  window.OpsMonitor = { show: show, click: click, stop: stop, setAudit: setAudit, audit: function () { return M.audit; }, logHtml: function (list, hooks) { if (!H) H = hooks; return logHtml(list || []); } };
})();
