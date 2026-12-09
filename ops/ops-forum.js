/* 營運後台 ·「論壇審核」（ANGEL TALK 玩家論壇：os/Forum.dc.html、supabase/migrations/20261229_warmth_forum.sql）
 * 四個分類：
 *   被檢舉  有待處理檢舉的貼文與留言。3 位不同玩家檢舉會自動先隱藏；營運看過沒問題就「恢復公開」（檢舉駁回）。
 *   審核中  有附圖、或有連結和聯絡方式的貼文，發出來先藏著，營運看過才公開。
 *   已隱藏  被檢舉自動隱藏、被營運隱藏、或沒過自動審核的。
 *   全部    最近的貼文與留言。
 * 動作：恢復公開／隱藏（一定要寫原因，作者在自己的貼文上看得到）／刪除（找不回來，要再按一次確認）。
 * 後端：llm 函式 GET /admin/forum?status=、/admin/forum/counts、/admin/forum/image?id=，POST /admin/forum/review（x-admin-token）。
 * ops.js 只留掛勾：OpsForum.show(box, hooks)、OpsForum.click(a, b)、OpsForum.counts(api)、OpsForum.open(分類)。
 */
(function () {
  'use strict';
  var H = null;   // { api, toast, esc, when, oops }
  var S = { st: 'reported', list: null, c: null, sure: {} };
  var TABS = [['reported', '被檢舉'], ['pending', '審核中'], ['hidden', '已隱藏'], ['', '最近全部']];
  var ST = { visible: '公開中', pending: '審核中', hidden: '已隱藏' };
  var BY = { review: '自動審核', reports: '玩家檢舉（3 人）', ops: '營運' };
  var BOARD = { daily: '日常', chars: '角色分享', help: '求助', create: '創作' };
  var KINDS = { sexual: '色情或露骨', minor: '涉及未成年', hate: '仇恨或歧視', harass: '騷擾、霸凌', spam: '廣告、洗版', privacy: '洩露個人資料', other: '其他' };   // 跟 os/Forum.dc.html 的 REPORTS 一樣
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }
  function say(e) { if (H.oops) H.oops(e); else H.toast(e.message); }
  function okImg(a) { return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(String(a || '')) ? a : ''; }
  function key(x) { return x.type + x.id; }

  function counts(api) { var f = api || (H && H.api); return f ? f('/admin/forum/counts').catch(function () { return null; }) : Promise.resolve(null); }
  function show(box, hooks) {
    H = hooks; S.sure = {};
    box.innerHTML = '<div class="op-chips" id="fmtabs" role="group" aria-label="貼文與留言的狀態"></div>' +
      '<p class="ol-hint">論壇是<b>全年齡</b>的。色情、露骨、任何跟未成年有關的性內容、仇恨歧視、騷擾、洩露個資、廣告洗版都不能留。「角色發文」是玩家讓自己的角色用 AI 寫的，一樣照這些標準看。隱藏一定要寫原因，作者看得到；刪除找不回來。</p>' +
      '<div id="fmstat" class="op-meta"></div><div id="fmlist"></div>';
    chips(); load();
  }
  function chips() {
    var el = document.getElementById('fmtabs'); if (!el) return;
    var c = S.c || {};
    el.innerHTML = TABS.map(function (t) { var n = t[0] ? c[t[0]] : 0; return '<button type="button" data-o="fm-st" data-k="' + t[0] + '" aria-pressed="' + (S.st === t[0]) + '">' + t[1] + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('');
    var st = document.getElementById('fmstat');
    if (st) st.innerHTML = S.c ? '<span>公開貼文 ' + (c.posts || 0) + ' 篇</span><span>留言 ' + (c.comments || 0) + ' 則</span><span>今天新貼文 ' + (c.today || 0) + ' 篇</span>' : '';
  }
  function load() {
    var el = document.getElementById('fmlist'); if (!el) return;
    el.innerHTML = UI().loading('貼文讀取中');
    counts().then(function (c) { if (c) { S.c = c; chips(); } });
    H.api('/admin/forum?status=' + encodeURIComponent(S.st) + '&limit=60').then(function (r) {
      S.list = (r && r.list) || []; draw();
    }, function (e) { el.innerHTML = UI().state(e, 'data-o="fm-re"', '論壇的貼文讀不到'); });
  }
  function draw() {
    var el = document.getElementById('fmlist'); if (!el) return;
    if (!S.list.length) {
      el.innerHTML = S.st === 'reported' ? UI().empty('沒有被檢舉的貼文或留言', '有玩家檢舉時會出現在這裡。') :
        S.st === 'pending' ? UI().empty('沒有等你審核的貼文', '有附圖、或有連結的貼文會先出現在這裡。') :
        S.st === 'hidden' ? UI().empty('沒有被隱藏的內容', '') : UI().empty('論壇還沒有貼文', '');
      return;
    }
    el.innerHTML = S.list.map(item).join('');
  }
  function item(x) {
    var isC = x.type === 'comment', rp = x.open_reports || [], th = okImg(x.thumb), k = key(x);
    var who = (x.kind === 'character' ? '角色「' + (x.char_name || '?') + '」（玩家 ' + (x.anon ? '匿名' : (x.author_name || '?')) + '）' : (x.anon ? '匿名玩家' : (x.author_name || '玩家')));
    var h = '<article class="op-item ol-item" id="fm' + esc(k) + '"><header>' + (th ? '<img class="ol-av" src="' + esc(th) + '" alt="貼文附圖的縮圖">' : '<span class="ol-av none">' + (isC ? '留' : '文') + '</span>') +
      '<div class="ol-hd"><b>' + esc(isC ? '留言：' + (String(x.body || '').slice(0, 30) || '（空）') : (x.title || '（沒有標題）')) + '</b><div class="op-meta"><span class="op-tag ' + esc(x.status === 'visible' ? 'approved' : x.status) + '">' + esc(ST[x.status] || x.status) + '</span>' +
      (isC ? '<span>在「' + esc(x.title || '（沒有標題）') + '」底下</span>' : '<span>' + esc(BOARD[x.board] || x.board || '') + '</span>') +
      (x.kind === 'character' ? '<span class="op-tag plan">角色發文</span>' : '') + '<span>' + esc(H.when(x.created_at)) + '</span></div></div></header>';
    h += '<div class="op-meta"><span>作者：' + esc(who) + '</span><span>帳號：' + esc(x.email || '（找不到）') + '</span>' + (isC ? '' : '<span>' + (x.likes || 0) + ' 讚・' + (x.comments || 0) + ' 留言</span>') + '<span>檢舉 ' + (x.reports || 0) + '</span></div>';
    if (x.status !== 'visible' && x.hide_reason) h += '<div class="op-reply">' + esc((BY[x.hidden_by] || '') + (BY[x.hidden_by] ? '：' : '') + x.hide_reason) + '</div>';
    if (rp.length) h += '<div class="ol-reports"><b>待處理的檢舉（' + rp.length + '）</b>' + rp.map(function (r) { return '<div><span class="op-tag bug">' + esc(KINDS[r.kind] || r.kind) + '</span> ' + esc(r.reason || '（沒有補充）') + ' <small>' + esc(H.when(r.at)) + '</small></div>'; }).join('') + '</div>';
    h += '<div class="op-body" style="white-space:pre-wrap">' + esc(x.body || '（沒有內文）') + '</div>';
    if (!isC && x.has_image) h += '<div id="fmimg' + esc(x.id) + '"><button type="button" class="op-btn" data-o="fm-img" data-id="' + esc(x.id) + '">看原圖</button></div>';
    var acts = [];
    if (x.status !== 'visible' || rp.length) acts.push('<button type="button" class="op-btn ok" data-o="fm-ok" data-t="' + esc(x.type) + '" data-id="' + esc(x.id) + '">' + (rp.length ? '沒問題，駁回檢舉並公開' : '沒問題，公開') + '</button>');
    if (x.status !== 'hidden') acts.push('<button type="button" class="op-btn no" data-o="fm-hide" data-t="' + esc(x.type) + '" data-id="' + esc(x.id) + '">隱藏</button>');
    acts.push('<button type="button" class="op-btn no" data-o="fm-del" data-t="' + esc(x.type) + '" data-id="' + esc(x.id) + '">' + (S.sure[k] ? '確定刪除（找不回來）' : '刪除') + '</button>');
    h += '<label class="op-lab" for="fmwhy' + esc(k) + '">原因（隱藏時必填；作者會看到）</label><textarea class="op-ta ol-why" id="fmwhy' + esc(k) + '" maxlength="300" placeholder="例如：內容露骨；貼了別人的電話；一直重複貼廣告"></textarea>';
    h += '<div class="op-row">' + acts.join('') + '</div></article>';
    return h;
  }
  function review(b, action) {
    var t = b.getAttribute('data-t'), id = Number(b.getAttribute('data-id')), k = t + id, ta = document.getElementById('fmwhy' + k), why = ta ? ta.value.trim() : '';
    if (action === 'hide' && !why) { H.toast('要寫原因：作者會在自己的貼文上看到'); if (ta) ta.focus(); return; }
    if (action === 'delete' && !S.sure[k]) { S.sure[k] = true; b.textContent = '確定刪除（找不回來）'; b.focus(); return; }
    b.disabled = true;
    H.api('/admin/forum/review', { type: t, id: id, action: action, reason: why }).then(function () {
      delete S.sure[k];
      H.toast(action === 'restore' ? '恢復公開了' : action === 'hide' ? '隱藏了，作者看得到原因' : '刪掉了');
      load();
    }, function (e) { b.disabled = false; say(e); if (e.status === 404) load(); });
  }
  function image(b) {
    var id = b.getAttribute('data-id'); b.disabled = true;
    H.api('/admin/forum/image?id=' + encodeURIComponent(id)).then(function (r) {
      var el = document.getElementById('fmimg' + id), src = okImg(r && r.image);
      if (el) el.innerHTML = src ? '<img class="op-shot" src="' + src + '" alt="貼文的原圖">' : '<p class="op-fine">這篇的圖已經不在了。</p>';
    }, function (e) { b.disabled = false; say(e); });
  }
  function click(a, b) {
    if (a === 'fm-st') { S.st = b.getAttribute('data-k'); S.sure = {}; chips(); load(); var f = document.querySelector('#fmtabs [data-k="' + S.st + '"]'); if (f) f.focus(); return true; }
    if (a === 'fm-re') { load(); return true; }
    if (a === 'fm-ok') { review(b, 'restore'); return true; }
    if (a === 'fm-hide') { review(b, 'hide'); return true; }
    if (a === 'fm-del') { review(b, 'delete'); return true; }
    if (a === 'fm-img') { image(b); return true; }
    return false;
  }
  window.OpsForum = { show: show, click: click, counts: counts, open: function (st) { S.st = st; } };   // open：從「舉報」頁點過來時先選好分類
})();
