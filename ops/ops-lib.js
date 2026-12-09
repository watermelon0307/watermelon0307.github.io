/* 營運後台 ·「角色庫審核」（社群角色庫：docs/community-library.md）
 * 玩家上傳的角色都先是「待審核」；營運在這裡看完整的公開內容（就是別人認識 TA 時會拿到的那一份），
 *   通過 → 上架；不通過 → 一定要寫原因（上傳者在「我的上傳」看得到）；下架 → 也要寫原因（檢舉成立）。
 * 「被檢舉」：有待處理檢舉的角色。3 位不同玩家檢舉會自動先下架；營運看過沒問題就「通過」（檢舉駁回、重新上架）。
 * 後端：llm 函式 GET /admin/lib、/admin/lib/counts，POST /admin/lib/review（x-admin-token；伺服器用 service role 呼叫資料庫函式）。
 * ops.js 只留掛勾：OpsLib.show(box, hooks)、OpsLib.click(a, b)、OpsLib.counts()、OpsLib.open(分類)。
 * 讀取中、讀取失敗（哪一種、接下來做什麼）、沒有資料的畫面用 window.WarmthOpsUI（ops.js）。
 */
(function () {
  'use strict';
  var H = null;   // { api, toast, esc, when, refresh }
  var S = { st: 'pending', list: null, err: '', open: {} };
  var TABS = [['pending', '待審核'], ['reported', '被檢舉'], ['approved', '已上架'], ['hidden', '已下架'], ['rejected', '未通過']];
  var ST = { pending: '待審核', approved: '已上架', rejected: '未通過', hidden: '已下架' };
  var KINDS = { minor: '涉及未成年人', sexual: '色情或露骨', real_person: '冒充真實存在的人', copyright: '盜用別人的角色或圖片', hate: '仇恨、騷擾或暴力', spam: '廣告或垃圾內容', other: '其他' };   // 跟 os/char-card.js 的 REPORTS 一樣
  var CAT = { urban: '現代都市', ancient: '古風', fantasy: '幻想', scifi: '科幻' };
  var LABEL = { gender: '性別', age: '年齡', occupation: '職業', birthday: '生日', zodiac: '星座', district: '住在哪', tagline: '一句話', persona: '個性', appearance: '外貌', background: '背景', relation: '關係', opening: '開場白', systemExtra: '詳細設定（世界觀、對話範例）', speech: '說話方式', tags: '標籤', likes: '喜歡', dislikes: '不喜歡', landmines: '雷點', neverDo: '絕不會做的事', circle: '身邊的人', secrets: '秘密', routine: '作息', economy: '收入', homeStyle: '家', personality: '性格數值', attachment: '依戀類型', voice: '聲音', growth: '養成', familyLock: '親情線' };
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }   // 讀取中／失敗／沒資料的說法跟 ops.js 用同一套
  function say(e) { if (H.oops) H.oops(e); else H.toast(e.message); }
  function okAv(a) { return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(String(a || '')) ? a : ''; }
  function val(v) { return Array.isArray(v) ? v.map(function (x) { return typeof x === 'object' ? Object.keys(x).map(function (k) { return x[k]; }).join('・') : x; }).join('、') : v && typeof v === 'object' ? Object.keys(v).map(function (k) { return k + '：' + (typeof v[k] === 'object' ? JSON.stringify(v[k]) : v[k]); }).join('　') : String(v); }

  function counts(api) { var f = api || (H && H.api); return f ? f('/admin/lib/counts').catch(function () { return null; }) : Promise.resolve(null); }
  function show(box, hooks) {
    H = hooks;
    box.innerHTML = '<div class="op-chips" id="libtabs" role="group" aria-label="角色的狀態"></div><p class="ol-hint">每一筆都看<b>完整的公開內容</b>再決定。全年齡、不能有成人內容；戀愛向一定要滿 18 歲、不能像未成年；不能冒充真人；二創要寫出處。不通過與下架都要寫原因，上傳者看得到。</p><div id="liblist"></div>';
    chips(); load();
  }
  function chips(c) {
    var el = document.getElementById('libtabs'); if (!el) return;
    c = c || S.c || {};
    el.innerHTML = TABS.map(function (t) { var n = c[t[0]]; return '<button type="button" data-o="lib-st" data-k="' + t[0] + '" aria-pressed="' + (S.st === t[0]) + '">' + t[1] + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('');
  }
  function load() {
    var el = document.getElementById('liblist'); if (!el) return;
    el.innerHTML = UI().loading('角色讀取中');
    counts().then(function (c) { if (c) { S.c = c; chips(c); if (H.refresh) H.refresh(c); } });
    H.api('/admin/lib?status=' + encodeURIComponent(S.st) + '&limit=40').then(function (r) {
      S.list = r.list || []; draw();
    }, function (e) { el.innerHTML = UI().state(e, 'data-o="lib-re"', '角色讀不到'); });
  }
  function draw() {
    var el = document.getElementById('liblist'); if (!el) return;
    if (!S.list.length) { el.innerHTML = S.st === 'pending' ? UI().empty('沒有等你審核的角色', '有人上傳需要你看過的角色時會出現在這裡。') : S.st === 'reported' ? UI().empty('沒有被檢舉的角色', '有玩家檢舉時會出現在這裡。') : UI().empty('這個分類沒有角色', '換一個分類看看。'); return; }
    el.innerHTML = S.list.map(item).join('');
  }
  function item(c) {
    var card = c.card || {}, d = card.data || {}, rp = c.open_reports || [], av = okAv(c.avatar), r = c.rating || {};
    var flags = [];
    if (c.romance) flags.push('<span class="ol-flag">戀愛向・' + esc(c.age) + ' 歲</span>');
    if (r.minorLike) flags.push('<span class="ol-flag bad">像未成年</span>');
    if (c.family) flags.push('<span class="ol-flag">親情線</span>');
    if (c.fan) flags.push('<span class="ol-flag gold">二創：' + esc(c.fan_note) + '</span>');
    var h = '<article class="op-item ol-item" id="lib' + esc(c.id) + '"><header>' + (av ? '<img class="ol-av" src="' + esc(av) + '" alt="">' : '<span class="ol-av none">' + esc(String(c.name || '?').charAt(0)) + '</span>') +
      '<div class="ol-hd"><b>' + esc(c.name) + '</b><div class="op-meta"><span class="op-tag ' + esc(c.status) + '">' + (ST[c.status] || c.status) + (c.visibility === 'private' ? '・作者收回' : '') + '</span><span>第 ' + (c.version || 1) + ' 版</span><span>' + esc(CAT[c.category] || c.category) + '</span><span>' + esc(H.when(c.updated_at)) + '</span></div></div></header>';
    h += '<div class="op-meta"><span>作者：' + esc(c.author_name || '匿名') + '</span><span>帳號：' + esc(c.email || '（找不到）') + '</span><span>' + (c.likes || 0) + ' 喜歡・' + (c.adds || 0) + ' 人認識</span>' + '</div>';
    if (flags.length) h += '<div class="ol-flags">' + flags.join('') + '</div>';
    if (c.reject_reason) h += '<div class="op-reply">' + (c.status === 'hidden' ? (c.hidden_by === 'reports' ? '自動下架：' : '下架原因：') : '上次的原因：') + esc(c.reject_reason) + '</div>';
    if (rp.length) h += '<div class="ol-reports"><b>待處理的檢舉（' + rp.length + '）</b>' + rp.map(function (x) { return '<div><span class="op-tag bug">' + esc(KINDS[x.kind] || x.kind) + '</span> ' + esc(x.reason || '（沒有補充）') + ' <small>' + esc(H.when(x.at)) + '</small></div>'; }).join('') + '</div>';
    h += '<div class="op-body">' + esc(c.intro || '（沒有簡介）') + '</div>';
    if (c.tags && c.tags.length) h += '<div class="op-meta">' + c.tags.map(function (t) { return '<span>#' + esc(t) + '</span>'; }).join('') + '</div>';
    if (c.creator_note) h += '<div class="op-meta"><span>創作說明：' + esc(c.creator_note) + '</span></div>';
    h += '<details' + (S.open[c.id] ? ' open' : '') + ' data-lib-d="' + esc(c.id) + '"><summary>完整的公開內容（' + Object.keys(d).length + ' 項）</summary><dl class="ol-dl">' +
      Object.keys(d).map(function (k) { return '<dt>' + esc(LABEL[k] || k) + '</dt><dd>' + esc(val(d[k])) + '</dd>'; }).join('') + '</dl></details>';
    var acts = [];
    if (c.status !== 'approved' || rp.length) acts.push('<button type="button" class="op-btn ok" data-o="lib-ok" data-id="' + esc(c.id) + '" data-v="' + (c.version || 1) + '">' + (rp.length && c.status !== 'pending' ? '沒問題，駁回檢舉並上架' : '通過，上架') + '</button>');
    if (c.status === 'pending' || c.status === 'approved') acts.push('<button type="button" class="op-btn no" data-o="lib-no" data-id="' + esc(c.id) + '" data-v="' + (c.version || 1) + '">不通過</button>');
    if (c.status !== 'hidden') acts.push('<button type="button" class="op-btn no" data-o="lib-hide" data-id="' + esc(c.id) + '" data-v="' + (c.version || 1) + '">下架</button>');
    h += '<label class="op-lab">原因（不通過、下架時必填；上傳者會看到）</label><textarea class="op-ta ol-why" id="why' + esc(c.id) + '" maxlength="300" placeholder="例如：設定裡有露骨的內容；年齡寫 20 但外貌是國中生；頭像是某某作品的官方圖"></textarea>';
    h += '<div class="op-row">' + acts.join('') + '</div></article>';
    return h;
  }
  function review(b, action) {
    var id = b.getAttribute('data-id'), v = Number(b.getAttribute('data-v')) || null, ta = document.getElementById('why' + id), why = ta ? ta.value.trim() : '';
    if (action !== 'approve' && !why) { H.toast('要寫原因：上傳者會在「我的上傳」看到'); if (ta) ta.focus(); return; }
    b.disabled = true;
    H.api('/admin/lib/review', { id: id, action: action, reason: why, version: v }).then(function () {
      H.toast(action === 'approve' ? '通過了，已經上架' : action === 'reject' ? '退回了，上傳者會看到原因' : '下架了');
      load();
    }, function (e) { b.disabled = false; say(e); if (e.status === 409) load(); });
  }
  function click(a, b) {
    if (a === 'lib-st') { S.st = b.getAttribute('data-k'); chips(); load(); var f = document.querySelector('#libtabs [data-k="' + S.st + '"]'); if (f) f.focus(); return true; }
    if (a === 'lib-re') { load(); return true; }
    if (a === 'lib-ok') { review(b, 'approve'); return true; }
    if (a === 'lib-no') { review(b, 'reject'); return true; }
    if (a === 'lib-hide') { review(b, 'hide'); return true; }
    return false;
  }
  document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.getAttribute && d.getAttribute('data-lib-d')) S.open[d.getAttribute('data-lib-d')] = d.open; }, true);
  window.OpsLib = { show: show, click: click, counts: counts, open: function (st) { S.st = st; } };   // open：從總覽點「去處理」時先選好分類
})();
