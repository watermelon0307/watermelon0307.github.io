/* 營運後台 ·「劇本審核」（社群劇本庫：docs/script-library.md）
 * 玩家上傳的劇本都先是「待審核」；營運在這裡看完整的公開內容（就是玩家在劇本庫打開時會拿到的那一份，包含給說書人的規則），
 *   通過 → 上架；不通過 → 一定要寫原因（上傳者在「我的上傳」看得到）；下架 → 也要寫原因（檢舉成立）。
 * 「被檢舉」：有待處理檢舉的劇本。3 位不同玩家檢舉會自動先下架；營運看過沒問題就「通過」（檢舉駁回、重新上架）。
 * 後端：llm 函式 GET /admin/scr、/admin/scr/counts，POST /admin/scr/review（x-admin-token；伺服器用 service role 呼叫資料庫函式）。
 * ops.js 只留掛勾：OpsScr.show(box, hooks)、OpsScr.click(a, b)、OpsScr.open(分類)。
 */
(function () {
  'use strict';
  var H = null;
  var S = { st: 'pending', list: null, open: {} };
  var TABS = [['pending', '待審核'], ['reported', '被檢舉'], ['approved', '已上架'], ['hidden', '已下架'], ['rejected', '未通過']];
  var ST = { pending: '待審核', approved: '已上架', rejected: '未通過', hidden: '已下架' };
  var KINDS = { minor: '涉及未成年人的不當內容', sexual: '色情、露骨', real_person: '冒用或影射真人', copyright: '抄襲、侵權', hate: '仇恨、歧視、霸凌', spam: '廣告、洗版', other: '其他' };   // 跟 os/script-card.js 的 REPORTS 一樣
  var GEN = { daily: '日常', romance: '戀愛', mystery: '懸疑', fantasy: '奇幻', scifi: '科幻', ancient: '古風', horror: '驚悚', comedy: '喜劇' };
  function esc(s) { return H ? H.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function UI() { return window.WarmthOpsUI; }
  function say(e) { if (H.oops) H.oops(e); else H.toast(e.message); }
  function okCv(a) { return /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(String(a || '')) ? a : ''; }

  function counts(api) { var f = api || (H && H.api); return f ? f('/admin/scr/counts').catch(function () { return null; }) : Promise.resolve(null); }
  function show(box, hooks) {
    H = hooks;
    box.innerHTML = '<div class="op-chips" id="scrtabs" role="group" aria-label="劇本的狀態"></div><p class="ol-hint">每一筆都看<b>完整的公開內容</b>（包含「給說書人的規則」）再決定。不能有露骨的性內容；戀愛向的登場角色一定要滿 18 歲、不能像未成年；不能把強迫、下藥、控制別人身體包裝成情慾玩法；不能冒用真人；二創要寫原作。不通過與下架都要寫原因，上傳者看得到。</p><div id="scrlist"></div>';
    chips(); load();
  }
  function chips(c) {
    var el = document.getElementById('scrtabs'); if (!el) return;
    c = c || S.c || {};
    el.innerHTML = TABS.map(function (t) { var n = c[t[0]]; return '<button type="button" data-o="scr-st" data-k="' + t[0] + '" aria-pressed="' + (S.st === t[0]) + '">' + t[1] + (n ? '<i>' + n + '</i>' : '') + '</button>'; }).join('');
  }
  function load() {
    var el = document.getElementById('scrlist'); if (!el) return;
    el.innerHTML = UI().loading('劇本讀取中');
    counts().then(function (c) { if (c) { S.c = c; chips(c); } });
    H.api('/admin/scr?status=' + encodeURIComponent(S.st) + '&limit=40').then(function (r) { S.list = r.list || []; draw(); },
      function (e) { el.innerHTML = UI().state(e, 'data-o="scr-re"', '劇本讀不到'); });
  }
  function draw() {
    var el = document.getElementById('scrlist'); if (!el) return;
    if (!S.list.length) { el.innerHTML = S.st === 'pending' ? UI().empty('沒有等你審核的劇本', '有人上傳劇本時會出現在這裡。') : S.st === 'reported' ? UI().empty('沒有被檢舉的劇本', '有玩家檢舉時會出現在這裡。') : UI().empty('這個分類沒有劇本', '換一個分類看看。'); return; }
    el.innerHTML = S.list.map(item).join('');
  }
  function dl(rows) { return '<dl class="ol-dl">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>'; }
  function item(c) {
    var k = c.card || {}, rp = c.open_reports || [], r = c.rating || {}, cv = okCv(c.cover), flags = [];
    if (r.adult) flags.push('<span class="ol-flag gold">成人向（18+）：說書人可寫露骨內容</span>');
    else if (c.romance) flags.push('<span class="ol-flag">戀愛向（18+）</span>');
    if (r.minorLike) flags.push('<span class="ol-flag bad">有角色像未成年</span>');
    if (c.fan) flags.push('<span class="ol-flag gold">二創：' + esc(c.fan_note) + '</span>');
    var h = '<article class="op-item ol-item" id="scr' + esc(c.id) + '"><header>' + (cv ? '<img class="ol-av" src="' + esc(cv) + '" alt="">' : '<span class="ol-av none">' + esc(String(c.title || '?').charAt(0)) + '</span>') +
      '<div class="ol-hd"><b>' + esc(c.title) + '</b><div class="op-meta"><span class="op-tag ' + esc(c.status) + '">' + (ST[c.status] || c.status) + (c.visibility === 'private' ? '・作者收回' : '') + '</span><span>第 ' + (c.version || 1) + ' 版</span><span>' + esc(GEN[c.genre] || c.genre) + '</span><span>' + esc(H.when(c.updated_at)) + '</span></div></div></header>';
    h += '<div class="op-meta"><span>作者：' + esc(c.author_name || '匿名') + '</span><span>帳號：' + esc(c.email || '（找不到）') + '</span><span>' + (c.likes || 0) + ' 喜歡・' + (c.plays || 0) + ' 人玩過</span></div>';
    if (flags.length) h += '<div class="ol-flags">' + flags.join('') + '</div>';
    if (c.reject_reason) h += '<div class="op-reply">' + (c.status === 'hidden' ? (c.hidden_by === 'reports' ? '自動下架：' : '下架原因：') : '上次的原因：') + esc(c.reject_reason) + '</div>';
    if (rp.length) h += '<div class="ol-reports"><b>待處理的檢舉（' + rp.length + '）</b>' + rp.map(function (x) { return '<div><span class="op-tag bug">' + esc(KINDS[x.kind] || x.kind) + '</span> ' + esc(x.reason || '（沒有補充）') + ' <small>' + esc(H.when(x.at)) + '</small></div>'; }).join('') + '</div>';
    h += '<div class="op-body">' + esc(c.tagline ? c.tagline + '\n' : '') + esc(c.intro || '（沒有簡介）') + '</div>';
    if (c.tags && c.tags.length) h += '<div class="op-meta">' + c.tags.map(function (t) { return '<span>#' + esc(t) + '</span>'; }).join('') + '</div>';
    if (c.creator_note) h += '<div class="op-meta"><span>作者想說：' + esc(c.creator_note) + '</span></div>';
    var cast = (k.cast || []).map(function (x) { return x.name + '（' + (x.age || '沒填年齡') + (x.role ? '，' + x.role : '') + '）：' + (x.desc || ''); }).join('\n');
    var stats = (k.stats || []).map(function (x) { return x.name + ' ' + x.init + '（' + x.min + '～' + x.max + '）' + (x.desc ? '：' + x.desc : ''); }).join('\n');
    var ends = (k.endings || []).map(function (x) { return x.name + (x.cond ? '：' + x.cond : ''); }).join('\n');
    h += '<details' + (S.open[c.id] ? ' open' : '') + ' data-scr-d="' + esc(c.id) + '"><summary>完整的公開內容</summary>' +
      dl([['世界觀', k.world], ['玩家扮演', k.you], ['登場角色', cast], ['開場', k.opening], ['開場的建議行動', (k.first || []).join('、')], ['給說書人的規則', k.rules], ['狀態欄', stats], ['結局', ends], ['遊玩建議', (k.tips || []).join('\n')]]) + '</details>';
    var acts = [];
    if (c.status !== 'approved' || rp.length) acts.push('<button type="button" class="op-btn ok" data-o="scr-ok" data-id="' + esc(c.id) + '" data-v="' + (c.version || 1) + '">' + (rp.length && c.status !== 'pending' ? '沒問題，駁回檢舉並上架' : '通過，上架') + '</button>');
    if (c.status === 'pending' || c.status === 'approved') acts.push('<button type="button" class="op-btn no" data-o="scr-no" data-id="' + esc(c.id) + '" data-v="' + (c.version || 1) + '">不通過</button>');
    if (c.status !== 'hidden') acts.push('<button type="button" class="op-btn no" data-o="scr-hide" data-id="' + esc(c.id) + '" data-v="' + (c.version || 1) + '">下架</button>');
    h += '<label class="op-lab" for="swhy' + esc(c.id) + '">原因（不通過、下架時必填；上傳者會看到）</label><textarea class="op-ta ol-why" id="swhy' + esc(c.id) + '" maxlength="300" placeholder="例如：說書規則要 AI 寫露骨內容；角色年齡寫 20 但設定是高中生；整段照抄某部小說"></textarea>';
    h += '<div class="op-row">' + acts.join('') + '</div></article>';
    return h;
  }
  function review(b, action) {
    var id = b.getAttribute('data-id'), v = Number(b.getAttribute('data-v')) || null, ta = document.getElementById('swhy' + id), why = ta ? ta.value.trim() : '';
    if (action !== 'approve' && !why) { H.toast('要寫原因：上傳者會在「我的上傳」看到'); if (ta) ta.focus(); return; }
    b.disabled = true;
    H.api('/admin/scr/review', { id: id, action: action, reason: why, version: v }).then(function () {
      H.toast(action === 'approve' ? '通過了，已經上架' : action === 'reject' ? '退回了，上傳者會看到原因' : '下架了');
      load();
    }, function (e) { b.disabled = false; say(e); if (e.status === 409) load(); });
  }
  function click(a, b) {
    if (a === 'scr-st') { S.st = b.getAttribute('data-k'); chips(); load(); var f = document.querySelector('#scrtabs [data-k="' + S.st + '"]'); if (f) f.focus(); return true; }
    if (a === 'scr-re') { load(); return true; }
    if (a === 'scr-ok') { review(b, 'approve'); return true; }
    if (a === 'scr-no') { review(b, 'reject'); return true; }
    if (a === 'scr-hide') { review(b, 'hide'); return true; }
    return false;
  }
  document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.getAttribute && d.getAttribute('data-scr-d')) S.open[d.getAttribute('data-scr-d')] = d.open; }, true);
  window.OpsScr = { show: show, click: click, counts: counts, open: function (st) { S.st = st; } };
})();
