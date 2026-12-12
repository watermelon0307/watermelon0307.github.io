/* 誰可以主動找你（os/Proactive.html，設定 → 陪伴與聊天；角色設定裡的「主動找你」也連到這裡）
 * 後端：GET／PUT /api/proactive（index.app.js 的 ywInitView、ywInitOf、ywInitJobOff）
 *   總開關 mode：all 都可以（預設，跟以前一樣）｜chatted 只有我主動聊過的角色（推薦）｜none 全部都不要
 *   每位角色：allow（＝!data.proactiveOff，跟角色設定、聊天設定是同一個開關）、cap 每天最多幾則（null＝預設）、callOff 不主動打電話
 *   aiChats：角色之間私下聊天（跟「設定 → 陪伴」那一列同步：使用者資料 aiChats＋localStorage warmth.settings.priv）
 * 省多少：用每位角色的每天次數上限估（主動訊息）＋每位大約 2 次（動態、留言、生活紀錄），寫「大約」。
 * 角色名、頭像網址一律當純文字／屬性值跳脫（esc）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var view = document.getElementById('pvview'), toastEl = document.getElementById('pvtoast');
  if (!W || !view) return;
  var EXTRA = 2;   // 每位角色每天除了主動訊息以外，大約還會在背景用幾次（動態、留言、生活紀錄、早晚安）
  var S = { v: null, err: '', busy: '', focus: '' };
  try { var m = /(?:^|[#&])c=([^&]+)/.exec(location.hash || ''); if (m) S.focus = decodeURIComponent(m[1]); } catch (e) { S.focus = ''; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = 0;
  function toast(t) { toastEl.textContent = t; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  // ---------- 頭像：/uploads 的先跟外殼拿成 blob 網址；其他只收 http(s)、data:image、blob、站內相對路徑 ----------
  var avs = {};
  function pic(c) {
    var a = c && typeof c.avatar === 'string' ? c.avatar.trim() : '';
    if (!a) return '';
    if (avs[a] !== undefined) return avs[a];
    if (/^\/uploads\/[\w.-]+$/.test(a) && W.host && W.host.fetch) {
      avs[a] = '';
      Promise.resolve(W.host.fetch(a)).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
        .then(function (b) { avs[a] = URL.createObjectURL(b); render(); }, function () { avs[a] = ''; });
      return '';
    }
    if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a)) return (avs[a] = '');
    try { return (avs[a] = new URL(a, window.top.location.href).href); } catch (e) { return (avs[a] = ''); }
  }
  function av(c) { var u = pic(c); return '<span class="pv-av" aria-hidden="true">' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : esc(Array.from(String(c.name || '?'))[0] || '?')) + '</span>'; }

  // ---------- 估算 ----------
  function okIn(c, mode) { return !!(c.allow && !c.rel && mode !== 'none' && (mode !== 'chatted' || c.chatted)); }
  function perDay(c) { return (c.still ? 0 : Math.max(0, +c.capEff || 0)) + EXTRA; }
  function est(mode) { var n = 0, x = 0; (S.v ? S.v.chars : []).forEach(function (c) { if (okIn(c, mode)) { n++; x += perDay(c); } }); return { n: n, x: x }; }

  var REL = { blocked: '你把 TA 拉黑了，TA 不會主動找你', blockedMe: 'TA 現在把你拉黑了，不會主動找你', paused: '你們正在暫停互動，TA 不會主動找你', unfriend: '你刪除了 TA 的好友，TA 不會主動找你', restrict: '你在「關係管理」限制了 TA 主動找你' };
  function stateOf(c, mode) {
    if (c.rel) return { ok: false, t: REL[c.rel] || REL.restrict };
    if (!c.allow) return { ok: false, t: '你關掉了：TA 不會主動找你' };
    if (mode === 'none') return { ok: false, t: '上面選了「全部都不要主動找我」，TA 先不會主動找你' };
    if (mode === 'chatted' && !c.chatted) return { ok: false, wait: true, t: '你還沒跟 TA 聊過，所以 TA 不會主動找你；你傳一則訊息之後就會開始' };
    if (c.still) return { ok: true, t: '可以主動找你，但 TA 的主動度是 0，平常不會自己傳訊息（動態等照常）' };
    var cap = Math.max(0, +c.capEff || 0);
    return { ok: true, t: cap ? '可以主動找你・每天最多 ' + cap + ' 則' + (mode === 'chatted' ? '・你們聊過了' : '') : '可以主動找你，但每天次數是 0：不會傳訊息（動態等照常）' };
  }

  // ---------- 畫面 ----------
  var MODES = [
    { k: 'all', n: '都可以', s: '每位角色照自己的開關和每天次數主動找你（跟以前一樣）' },
    { k: 'chatted', n: '只有我主動聊過的角色', s: '你還沒傳過訊息的角色不會先來找你；你傳一則之後就會開始', tag: '推薦' },
    { k: 'none', n: '全部都不要主動找我', s: '最省額度。你傳訊息、打電話給 TA 時，TA 照常回你' }
  ];
  var STOP = [
    ['主動傳訊息', '想你了、分享近況、早安晚安、關心你、追問你們說好的事、節日祝福和紅包、偷偷準備的禮物'],
    ['主動打電話', '「想聽聽你的聲音」那種來電'],
    ['自己發動態、自己去留言', '朋友圈的動態、在別人動態底下留言（TA 身邊熟人的留言也一起停）'],
    ['串門', '不會自己去找朋友聊天，也不會被別的角色選去串門'],
    ['角色之間私下聊天', '你打開 TA 的手機時，不會再寫新的；別的角色也不會找 TA 私下聊'],
    ['每天的生活紀錄', '生活足跡、小作品、夢、TA 對自己的描述這些每天自動寫的內容'],
    ['寫信、留紙條、邀請', '自己寫信給你、在家裡留紙條、邀請你建立情侶空間'],
    ['感知叫醒', '你的生活有動靜時，不會叫醒這位角色']
  ];
  var KEEP = [
    '你傳訊息、打電話、戳一戳，TA 照常回你',
    '你在 TA 的動態底下留言、在家裡留紙條，TA 照常回',
    '你設的提醒、叫醒電話、監督計畫、約會（這些是你們的約定）',
    '你自己按「現在讓 TA 去串門」照常可以（會用到額度）',
    '你打開 TA 的日記、手機時要看的內容，聊天後的記憶整理'
  ];
  function sw(on, attrs, label) { return '<button type="button" role="switch" class="pv-sw" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '" ' + attrs + '><i></i></button>'; }
  function capSel(c) {
    var v = c.cap == null ? '' : String(c.cap), h = '<option value=""' + (v === '' ? ' selected' : '') + '>預設（' + esc(S.v.capDefault) + ' 則）</option>';
    for (var i = 0; i <= (S.v.capMax || 12); i++) h += '<option value="' + i + '"' + (v === String(i) ? ' selected' : '') + '>' + i + ' 則' + (i === 0 ? '（不傳訊息）' : '') + '</option>';
    return '<select class="pv-sel" data-b="cap" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 每天最多主動幾則">' + h + '</select>';
  }
  function row(c, mode) {
    var st = stateOf(c, mode), cls = 'pv-row' + (st.ok ? ' ok' : ' no') + (st.wait ? ' wait' : '') + (S.focus === c.id ? ' focus' : '');
    var h = '<div class="' + cls + '" data-cid="' + esc(c.id) + '"><div class="pv-rh">' + av(c) +
      '<span class="pv-tx"><b>' + esc(c.name) + '</b><small>' + esc(st.t) + '</small></span>' +
      sw(c.allow, 'data-b="one" data-id="' + esc(c.id) + '"', '允許 ' + c.name + ' 主動找你') + '</div>';
    if (c.allow && !c.rel) h += '<div class="pv-rd"><label class="pv-cap"><span>每天最多</span>' + capSel(c) + '</label>' +
      '<label class="pv-ck"><input type="checkbox" data-b="call" data-id="' + esc(c.id) + '"' + (c.callOff ? '' : ' checked') + '><span>也會打電話給你</span></label></div>';
    return h + '</div>';
  }
  function render() {
    if (S.err) { view.innerHTML = '<p class="pv-load">' + esc(S.err) + '</p>'; return; }
    if (!S.v) return;
    var keep = view.scrollTop, v = S.v, mode = v.mode, now = est(mode), all = est('all'), ch = est('chatted');
    var h = '';
    // 估算
    h += '<section class="pv-hero" aria-live="polite"><p class="pv-k">現在</p><p class="pv-big"><b>' + now.n + '</b> 位角色可以主動找你</p>' +
      '<p class="pv-sub">' + (now.n ? '每天大約最多 <b>' + now.x + '</b> 次 AI 呼叫會花在 TA 們自己找你、發動態這些事上' : '沒有角色會自己在背景用你的 AI 額度') + '</p>';
    var tips = [];
    if (mode === 'all' && ch.x < all.x) tips.push('改成「只有我主動聊過的」，每天大約少 ' + (all.x - ch.x) + ' 次');
    if (now.x > 0) tips.push('全部關掉，每天大約少 ' + now.x + ' 次');
    if (tips.length) h += '<p class="pv-save">' + esc(tips.join('；')) + '</p>';
    h += '<p class="pv-fine">用每位角色的「每天最多幾則」估，再加上每位大約 ' + EXTRA + ' 次動態、留言、生活紀錄；實際通常更少。你自己聊天時 TA 的回覆不算在這裡。</p></section>';
    // 總開關
    h += '<section class="pv-sec"><div class="pv-h"><b>誰可以主動找你</b></div><div class="pv-modes" role="radiogroup" aria-label="誰可以主動找你">';
    MODES.forEach(function (m) {
      var e = est(m.k);
      h += '<button type="button" role="radio" class="pv-mode" data-b="mode" data-v="' + m.k + '" aria-checked="' + (mode === m.k) + '"><i aria-hidden="true"></i><span class="pv-mt"><b>' + esc(m.n) + (m.tag ? '<em>' + esc(m.tag) + '</em>' : '') + '</b><small>' + esc(m.s) + '</small>' +
        '<small class="pv-me">' + (m.k === 'none' ? '每天背景用量大約 0 次' : e.n + ' 位角色・每天大約最多 ' + e.x + ' 次') + '</small></span></button>';
    });
    h += '</div><p class="pv-note">「我主動聊過」＝你自己在這位角色的一對一聊天裡傳過至少一則訊息。TA 先傳的開場白、系統訊息、戳一戳、從別的地方匯入的聊天記錄都不算（匯入的是以前的事，不代表你想讓 TA 在這裡先找你）；清空聊天之後要重新傳一則。群組裡說話也不算。</p></section>';
    // 每位角色
    var list = v.chars;
    h += '<section class="pv-sec"><div class="pv-h"><b>每位角色</b><span>' + list.length + ' 位</span></div>';
    if (list.length) h += '<div class="pv-bulk"><button type="button" class="pv-btn" data-b="all-on"' + (S.busy ? ' disabled' : '') + '>全部允許</button><button type="button" class="pv-btn" data-b="all-off"' + (S.busy ? ' disabled' : '') + '>全部禁止</button></div>';
    h += '<div class="pv-card">' + (list.length ? list.map(function (c) { return row(c, mode); }).join('') : '<p class="pv-empty">還沒有角色</p>') + '</div>';
    h += '<p class="pv-note">開關跟每位角色的「角色設定 → 主動找你」是同一個。每天超過 ' + esc(v.freeMax) + ' 則是會員功能，沒開通時最多照 ' + esc(v.freeMax) + ' 則算。</p></section>';
    // 涵蓋哪些
    h += '<section class="pv-sec"><div class="pv-h"><b>禁止之後，這些會停</b></div><div class="pv-card pv-list">' + STOP.map(function (x) { return '<div class="pv-li"><span class="pv-dot no" aria-hidden="true"></span><span><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></span></div>'; }).join('') + '</div>' +
      '<p class="pv-note">在送出 AI 請求之前就擋下，也不會排進下次的計畫，所以不會先花了額度再丟掉。</p></section>';
    h += '<section class="pv-sec"><div class="pv-h"><b>不受影響</b></div><div class="pv-card pv-list">' + KEEP.map(function (x) { return '<div class="pv-li"><span class="pv-dot ok" aria-hidden="true"></span><span><b>' + esc(x) + '</b></span></div>'; }).join('') + '</div></section>';
    // 有自己開關的
    h += '<section class="pv-sec"><div class="pv-h"><b>另外有自己開關的</b></div><div class="pv-card">' +
      '<div class="pv-row ok"><div class="pv-rh"><span class="pv-tx"><b>角色之間會私下聊天</b><small>打開 TA 的手機時會寫一段 TA 跟別的角色的聊天；關掉全部都不寫。跟「設定 → 陪伴」那一列是同一個</small></span>' + sw(v.aiChats, 'data-b="ai"', '角色之間會私下聊天') + '</div></div>' +
      '<button type="button" class="pv-link" data-b="go" data-v="Percept.html"><span class="pv-tx"><b>感知</b><small>你的生活有動靜時叫醒 TA（每一項預設關）；被禁止的角色不會被叫醒</small></span>' + svg('M9 6l6 6-6 6') + '</button>' +
      '<div class="pv-link nolink"><span class="pv-tx"><b>串門多常自己去</b><small>在每位角色的「角色設定 → 可以去找的朋友」；被禁止的角色那裡設什麼都不會自己去</small></span></div>' +
      '<button type="button" class="pv-link" data-b="go" data-v="World.html"><span class="pv-tx"><b>世界頻道</b><small>只在你打開世界頻道時才往前走；那一頁可以暫停或關掉 AI 寫句子</small></span>' + svg('M9 6l6 6-6 6') + '</button>' +
      '</div></section>';
    view.innerHTML = h;
    view.scrollTop = keep;
    if (S.focus && !S.focused) {
      var el = view.querySelector('.pv-row.focus');
      if (el) { S.focused = true; try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* 略過 */ } }
    }
  }

  function load() {
    return W.api('/api/proactive').then(function (r) { S.v = r; S.err = ''; render(); syncPriv(); })
      .catch(function (e) { S.err = e && e.message === 'offline' ? '請從 WARMTH OS 裡打開這一頁' : '讀不到設定：' + (e && e.message || ''); render(); });
  }
  // 設定頁那一列（Settings.dc.html 的 priv，存在 localStorage warmth.settings）跟著真正的開關（使用者資料 aiChats）
  function syncPriv() {
    if (!S.v) return;
    try { var o = JSON.parse(localStorage.getItem('warmth.settings') || '{}') || {}; if (o.priv !== S.v.aiChats) { o.priv = S.v.aiChats; localStorage.setItem('warmth.settings', JSON.stringify(o)); } } catch (e) { /* 略過 */ }
  }
  function put(body, msg) {
    S.busy = 'put';
    return W.api('/api/proactive', { method: 'PUT', body: body }).then(function (r) {
      S.busy = ''; S.v = r; render(); syncPriv(); if (msg) toast(msg);
    }, function (e) { S.busy = ''; render(); toast('沒有存成功' + (e && e.message ? '：' + e.message : '')); });
  }
  function chOf(id) { return (S.v ? S.v.chars : []).filter(function (c) { return c.id === id; })[0] || null; }
  var MODE_MSG = { all: '都可以：每位角色照自己的開關主動找你', chatted: '只有你主動聊過的角色會找你', none: '全部都不會主動找你了，TA 們照常回你的訊息' };

  view.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-b]');
    if (!b || !view.contains(b) || S.busy) return;
    var k = b.getAttribute('data-b'), id = b.getAttribute('data-id');
    if (k === 'mode') { var v = b.getAttribute('data-v'); if (S.v && v !== S.v.mode) put({ mode: v }, MODE_MSG[v]); }
    else if (k === 'one') { var c = chOf(id); if (c) put({ chars: [{ id: id, allow: !c.allow }] }, (c.allow ? '不讓 ' : '允許 ') + c.name + (c.allow ? ' 主動找你了' : ' 主動找你')); }
    else if (k === 'all-on' || k === 'all-off') {
      var on = k === 'all-on', ids = S.v.chars.filter(function (c) { return c.allow !== on; }).map(function (c) { return { id: c.id, allow: on }; });
      if (!ids.length) { toast(on ? '已經全部允許了' : '已經全部禁止了'); return; }
      put({ chars: ids }, on ? '全部允許了' : '全部禁止了：TA 們不會主動找你');
    }
    else if (k === 'ai') put({ aiChats: !S.v.aiChats }, S.v.aiChats ? '角色之間不再私下聊天了' : '角色之間又會私下聊天了');
    else if (k === 'go') W.go(b.getAttribute('data-v'), b);
  });
  view.addEventListener('change', function (e) {
    var el = e.target, k = el && el.getAttribute && el.getAttribute('data-b'), id = el && el.getAttribute && el.getAttribute('data-id'), c = chOf(id);
    if (!c || S.busy) return;
    if (k === 'cap') put({ chars: [{ id: id, cap: el.value === '' ? null : +el.value }] }, c.name + '：每天最多 ' + (el.value === '' ? S.v.capDefault + ' 則（預設）' : el.value + ' 則'));
    else if (k === 'call') put({ chars: [{ id: id, callOff: !el.checked }] }, c.name + (el.checked ? ' 也會打電話給你' : ' 不會主動打電話了'));
  });
  document.querySelector('[data-b="back"]').addEventListener('click', function () { W.back(); });
  // 別的地方改了（角色設定、聊天設定、新角色）：回到這頁時重讀
  ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { if (!S.busy) load(); }); });
  load();
  window.YWProactive = { reload: load };
})();
