/* 營運後台 ·「好友檢舉」（真人好友、群聊、朋友圈、名片、坑單、提問箱、派對的檢舉：20270505_warmth_link_safety.sql）
 * 待處理／已處理兩類。每一筆看得到：檢舉原因、補充、檢舉人勾選附上的內容、被檢舉的人過去的紀錄。
 * 沒有勾選附上的聊天內容，後台看不到，也沒有查看的方法。
 * 處理：沒有違規／移除內容，可以一起加上 警告、暫停發言、不公開、停用（天數）。雙方都會收到結果，檢舉人看不到處分，被檢舉的人看不到是誰檢舉的。
 * 後端：llm 函式 GET /admin/link?status=&before=&who=，POST /admin/link/do（x-admin-token）。
 * ops.js 只留掛勾：OpsLink.show(box, hooks)、OpsLink.click(a, b)、OpsLink.counts(api)。
 */
(function () {
  'use strict';
  var H = null, S = { st: 'open', list: null, open: 0, who: '', sure: '', pick: {}, more: false };
  var KIND = { account: '帳號', message: '訊息', moment: '動態', mcomment: '動態留言', ask: '提問箱', card: '名片', list: '坑單', match: '配對名片', theme: '主題', stickers: '貼圖', forge: '自訂小程式', party: '派對發言', home: '個人主頁', work: '作品', guest: '主頁留言', gift: '禮物附的話' };
  var LV = [['', '不加限制'], ['warn', '警告'], ['mute', '暫停發言'], ['hide', '不公開'], ['stop', '停用好友功能']], DAYS = [[1, '1 天'], [3, '3 天'], [7, '7 天'], [30, '30 天'], [0, '沒有期限']];
  var LN = { warn: '警告', mute: '暫停發言', hide: '不公開', stop: '停用' };
  function esc(s) { return H.esc(s); }
  function UI() { return window.WarmthOpsUI; }
  function say(e) { if (H.oops) H.oops(e); else H.toast(e.message); }
  function counts(api) { var f = api || (H && H.api); return f ? f('/admin/link?status=open').then(function (r) { return { reported: r.open || 0 }; }, function () { return null; }) : Promise.resolve(null); }

  function show(box, hooks) {
    H = hooks; S.sure = ''; S.pick = {};
    box.innerHTML = '<div class="op-chips" id="lktabs" role="group" aria-label="檢舉的狀態"></div>' +
      '<p class="ol-hint">只看得到檢舉人勾選附上的內容；其他聊天後台看不到。<b>兒少安全</b>請優先處理，必要時依法通報並保留證據。處理後雙方都會收到結果，不會透露是誰檢舉的。結案 180 天後證據自動刪除。</p><div id="lkwho"></div><div id="lklist"></div>';
    chips(); load();
  }
  function chips() {
    var el = document.getElementById('lktabs'); if (!el) return;
    el.innerHTML = [['open', '待處理'], ['done', '已處理']].map(function (t) { return '<button type="button" data-o="lk-st" data-k="' + t[0] + '" aria-pressed="' + (S.st === t[0]) + '">' + t[1] + (t[0] === 'open' && S.open ? '<i>' + S.open + '</i>' : '') + '</button>'; }).join('');
    var w = document.getElementById('lkwho'); if (w) w.innerHTML = S.who ? '<div class="op-row"><span class="op-meta">只看被檢舉的這個人</span><button type="button" class="op-btn" data-o="lk-all">看全部</button></div>' : '';
  }
  function load(more) {
    var el = document.getElementById('lklist'); if (!el) return;
    if (!more) el.innerHTML = UI().loading('檢舉讀取中');
    var last = more && S.list && S.list[S.list.length - 1];
    H.api('/admin/link?status=' + S.st + (last ? '&before=' + encodeURIComponent(last.at) : '') + (S.who ? '&who=' + S.who : '')).then(function (r) {
      var l = (r && r.list) || []; S.list = more ? S.list.concat(l) : l; S.more = l.length === 40; S.open = r.open || 0; chips(); draw();
    }, function (e) { if (more) say(e); else el.innerHTML = UI().state(e, 'data-o="lk-re"', '檢舉讀不到'); });
  }
  function draw() {
    var el = document.getElementById('lklist'); if (!el) return;
    el.innerHTML = S.list.length ? S.list.map(item).join('') + (S.more ? '<div class="op-row"><button type="button" class="op-btn" data-o="lk-more">看更早的</button></div>' : '') : UI().empty(S.st === 'open' ? '沒有待處理的檢舉' : '還沒有處理過的檢舉', '');
  }
  function text(e) {
    var h = '', v = e || {}, skip = { messages: 1, text: 1, media: 1, at: 1, kind: 1, type: 1, id: 1 }, NAME = { title: '標題', name: '名稱', nickname: '暱稱', handle: '餘溫號', sign: '簽名', data: '內容', body: '內容', purpose: '用途', by: '來源', room: '聊天室', answer: '回答' };
    if (v.desk) { h += '<p class="op-fine">檢舉人現在看不到這份內容，只有後台看得到</p>'; v = Object.assign({}, v, v.desk); delete v.desk; }
    if (v.text) h += '<div class="op-body" style="white-space:pre-wrap">' + esc(v.text) + '</div>';
    var rest = Object.keys(v).filter(function (k) { return !skip[k] && v[k] != null && v[k] !== ''; }).map(function (k) { return (NAME[k] || k) + '：' + (typeof v[k] === 'object' ? JSON.stringify(v[k]) : v[k]); });
    if (rest.length) h += '<p class="op-fine">' + esc(rest.join('・').slice(0, 600)) + '</p>';
    if (v.media && v.media.length) h += '<p class="op-fine">附 ' + v.media.length + ' 個圖片或影片（內容沒有複製到這裡）</p>';
    if (v.messages && v.messages.length) h += '<div class="ol-reports"><b>檢舉人附上的對話（' + v.messages.length + ' 則）</b>' + v.messages.map(function (m) { return '<div><span class="op-tag' + (m.mine ? '' : ' bug') + '">' + (m.mine ? '檢舉人' : '被檢舉') + '</span> ' + esc(m.text || '（' + (m.kind || '沒有文字') + '）') + ' <small>' + esc(H.when(m.at)) + '</small></div>'; }).join('') + '</div>';
    return h || '<p class="op-fine">沒有附上內容</p>';
  }
  function item(x) {
    var k = x.src + x.id, t = x.target, r = x.reporter, p = S.pick[k] || {}, done = x.state !== 'open';
    var h = '<article class="op-item ol-item" id="lk' + esc(k) + '"><header><span class="ol-av none">' + esc((KIND[x.kind] || '其他').slice(0, 1)) + '</span><div class="ol-hd"><b>' + esc(KIND[x.kind] || x.kind) + '：' + esc(t ? t.nickname : '帳號已不在') + '</b><div class="op-meta"><span class="op-tag bug">' + esc(x.reason) + '</span>' +
      (x.same > 1 ? '<span>' + x.same + ' 人檢舉</span>' : '') + '<span>' + esc(H.when(x.at)) + '</span>' + (done ? '<span class="op-tag ' + (x.state === 'kept' ? 'approved">沒有違規' : 'hidden">已處理') + '</span>' : '') + '</div></div></header>';
    if (x.note) h += '<div class="op-reply">補充：' + esc(x.note) + '</div>';
    h += text(x.evidence);
    h += '<div class="op-meta">' + (t ? '<span>被檢舉：' + esc(t.nickname) + ' @' + esc(t.handle) + (t.minor ? '（受保護帳號）' : '') + '</span><span>過去成立 ' + (t.removed || 0) + ' 次</span>' : '') + (r ? '<span>檢舉人：' + esc(r.nickname) + '・檢舉過 ' + r.n + ' 次' + (r.kept ? '（' + r.kept + ' 次沒有違規）' : '') + '</span>' : '') + '</div>';
    if (t && t.holds && t.holds.length) h += '<div class="ol-reports">' + t.holds.map(function (y) { return '<div>' + esc(LN[y.level] || y.level) + '・' + esc(H.when(y.at)) + (y.level === 'warn' ? '' : y.until ? '・到 ' + esc(H.when(y.until)) : '・沒有期限') + (y.reason ? '・' + esc(y.reason) : '') + (y.live && y.level !== 'warn' ? ' <button type="button" class="op-btn" data-o="lk-lift" data-id="' + y.id + '">解除</button>' : '') + '</div>'; }).join('') + '</div>';
    if (!done) {
      h += '<span class="op-lab">限制這個帳號</span><div class="op-chips" role="group">' + LV.map(function (l) { return '<button type="button" data-o="lk-lv" data-k="' + k + '" data-v="' + l[0] + '" aria-pressed="' + ((p.level || '') === l[0]) + '">' + l[1] + '</button>'; }).join('') + '</div>';
      if (p.level && p.level !== 'warn') h += '<div class="op-chips" role="group">' + DAYS.map(function (d) { return '<button type="button" data-o="lk-day" data-k="' + k + '" data-v="' + d[0] + '" aria-pressed="' + (p.days === d[0]) + '">' + d[1] + '</button>'; }).join('') + '</div>';
      h += '<label class="op-lab" for="lkw' + k + '">給對方看的說明（選填）</label><textarea class="op-ta ol-why" id="lkw' + k + '" maxlength="200">' + esc(p.reason || '') + '</textarea>';
      h += '<div class="op-row"><button type="button" class="op-btn ok" data-o="lk-keep" data-k="' + k + '">沒有違規</button><button type="button" class="op-btn no" data-o="lk-drop" data-k="' + k + '">' + (S.sure === k ? '確定，並通知雙方' : x.kind === 'account' ? '處理這個帳號' : '移除內容' + (p.level ? '並限制' : '')) + '</button>' + (t && !S.who ? '<button type="button" class="op-btn" data-o="lk-who" data-id="' + esc(t.id) + '">這個人的檢舉</button>' : '') + '</div>';
    }
    return h + '</article>';
  }
  function find(k) { return (S.list || []).filter(function (x) { return x.src + x.id === k; })[0]; }
  function keep(k) { var ta = document.getElementById('lkw' + k), p = S.pick[k] || (S.pick[k] = {}); if (ta) p.reason = ta.value.trim(); return p; }
  function redraw(k) { var el = document.getElementById('lk' + k), x = find(k); if (el && x) el.outerHTML = item(x); }
  function act(b, what) {
    var k = b.getAttribute('data-k'), x = find(k), p = keep(k); if (!x) return;
    if (what === 'remove' && x.kind === 'account' && !p.level) { H.toast('選一種限制，或按「沒有違規」'); return; }
    if (what === 'remove' && S.sure !== k) { S.sure = k; redraw(k); return; }
    b.disabled = true;
    H.api('/admin/link/do', { src: x.src, id: x.id, act: what, level: what === 'remove' ? p.level || '' : '', days: p.days == null ? 7 : p.days, reason: p.reason || '' }).then(function () { S.sure = ''; delete S.pick[k]; H.toast('處理好了，雙方會收到結果'); load(); }, function (e) { b.disabled = false; say(e); });
  }
  function click(a, b) {
    var k = b.getAttribute('data-k');
    if (a === 'lk-st') { S.st = k; S.sure = ''; chips(); load(); return true; }
    if (a === 'lk-re') { load(); return true; }
    if (a === 'lk-more') { load(true); return true; }
    if (a === 'lk-all') { S.who = ''; load(); return true; }
    if (a === 'lk-who') { S.who = b.getAttribute('data-id'); load(); return true; }
    if (a === 'lk-lv') { var p = keep(k); p.level = b.getAttribute('data-v'); if (p.days == null) p.days = 7; S.sure = ''; redraw(k); return true; }
    if (a === 'lk-day') { keep(k).days = Number(b.getAttribute('data-v')); redraw(k); return true; }
    if (a === 'lk-keep') { act(b, 'keep'); return true; }
    if (a === 'lk-drop') { act(b, 'remove'); return true; }
    if (a === 'lk-lift') { if (S.sure !== 'lift' + b.getAttribute('data-id')) { S.sure = 'lift' + b.getAttribute('data-id'); b.textContent = '確定解除'; return true; } b.disabled = true; H.api('/admin/link/do', { lift: b.getAttribute('data-id') }).then(function () { S.sure = ''; H.toast('已解除'); load(); }, function (e) { b.disabled = false; say(e); }); return true; }
    return false;
  }
  window.OpsLink = { show: show, click: click, counts: counts };
})();
