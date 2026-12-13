/* 聯機好友（os/Link.html；資料層 os/link-api.js＝window.WarmthLink；伺服器 supabase/migrations/20270104_warmth_link.sql）
 * 用好友碼加真人朋友、聯機聊天、聯機群；訊息有文字、語音條、表情、圖片、紅包、轉帳；還能把自己的角色帶進聊天室一起聊。
 *
 * 畫面：首頁（消息｜聯絡人）→ 聊天室 → 聊天資訊（私聊／群）→ 查找聊天記錄；「新的好友」是另一頁，其餘都是底部彈出的面板。
 * 幾件要記得的事：
 *   - 別人傳來的字一律用 textContent 放進畫面（這個檔案沒有把遠端文字拼成 HTML 的地方）；圖片只收 data:image/…;base64 開頭的，經過 WarmthLink.okImg 才設成 img.src。
 *   - 沒有即時連線：聊天室每 3 秒問一次（WarmthLink.watchRoom），列表每 20 秒一次。
 *   - 紅包、轉帳用的是「遊戲錢包」（/api/pay 的模擬資產，存在這台裝置）：發的人先在自己這台扣款，領的人在自己那台入帳；伺服器只記誰發了多少、誰領了多少。和虹幣無關。
 *   - 語音條是把字交給對方的裝置念出來（speechSynthesis），不是錄音。
 *   - 帶角色進來：角色的人設留在這台裝置，由你自己的模型產生回話（POST /api/link/reply），這一頁再用角色的名義發出去；所以只有你開著這個聊天室時 TA 才會回。
 *     被叫到名字才回（或開「每句都回」）；兩次回話至少隔 8 秒；一批新訊息最多回一次；不回其他角色說的話。
 *   - 每個聊天室的背景圖、帶了哪個角色，只存在這台裝置（localStorage warmth.link.*）。
 */
(function () {
  'use strict';
  var W = window.WOS, L = window.WarmthLink;
  var root = document.getElementById('lkroot'), main = document.getElementById('lkmain'), sheet = document.getElementById('lksheet'), scrim = document.getElementById('lkscrim'),
    viewer = document.getElementById('lkviewer'), toastEl = document.getElementById('lktoast'), fileEl = document.getElementById('lkfile');
  if (!root || !L) return;

  // ---------- 小工具 ----------
  function add(n, kids) {
    if (kids == null || kids === false) return n;
    if (Array.isArray(kids)) { for (var i = 0; i < kids.length; i++) add(n, kids[i]); return n; }
    n.appendChild(kids.nodeType ? kids : document.createTextNode(String(kids)));
    return n;
  }
  /** el('button.a.b', { 'data-a': 'x', text: '字' }, [子節點或字串])：字串一律變成文字節點 */
  function el(sel, attrs, kids) {
    var p = sel.split('.'), n = document.createElement(p[0] || 'div');
    if (p.length > 1) n.className = p.slice(1).join(' ');
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
    }
    if (n.tagName === 'BUTTON' && !n.getAttribute('type')) n.setAttribute('type', 'button');
    return add(n, kids);
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  var IC = {
    back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', more: 'M6 12h.01M12 12h.01M18 12h.01', chev: 'M9 6l6 6-6 6', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.6-3.6',
    addp: 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20c.6-3.4 3.4-5.5 7-5.5 1.4 0 2.6.3 3.7.8M18 14v6M15 17h6',
    bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4',
    people: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19.5c.5-3 3-5 6.5-5s6 2 6.5 5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.9.6 3.1 2.2 3.5 4.7',
    card: 'M4 6h16v12H4zM8 10h3M8 14h8M15 10h1',
    copy: 'M9 9h10v11H9zM5 15V4h10',
    photo: 'M4 6h16v12H4zM4 15l4.5-4 4 3.5 3-2.5 4.5 4M15.5 9.5h.01',
    smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 10h.01M15 10h.01',
    mic: 'M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 12a6 6 0 0 0 12 0M12 18v3',
    packet: 'M5 4h14v16H5zM5 8.5c2.2 2 4.5 3 7 3s4.8-1 7-3M12 11.5v3',
    transfer: 'M5 9h13l-3.5-3.5M19 15H6l3.5 3.5',
    spark: 'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
    send: 'M12 19V6M6.5 11.5L12 6l5.5 5.5',
    mute: 'M6 16V11a6 6 0 0 1 9.5-4.9M18 11v5l1.5 2H9M4 4l16 16M10 20.5h4',
    pin: 'M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6',
    play: 'M8 5.5v13l10-6.5z', warn: 'M12 4l9 16H3zM12 10v4.5M12 17.5h.01', down: 'M6 9l6 6 6-6',
    crown: 'M4 17h16M5 17L4 8l4.5 3.5L12 6l3.5 5.5L20 8l-1 9', minus: 'M6 12h12', refresh: 'M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4'
  };
  function svg(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IC[name] || ''); s.appendChild(p);
    return s;
  }
  var tT = 0;
  function toast(m) { toastEl.textContent = String(m || ''); toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 3200); }
  function fail(e) { toast((e && e.message) || '沒有成功，等一下再試'); }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不進去就算了 */ } return null; }
  function api(path, opt) { if (W && W.live && W.api) return W.api(path, opt || {}); return Promise.reject(new Error('請從 WARMTH 手機裡打開')); }
  function chars(s) { return Array.from(String(s == null ? '' : s)); }
  function code4(c) { c = String(c || ''); return c.slice(0, 4) + ' ' + c.slice(4); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
  function dayLabel(t) {
    var d = new Date(t), n = new Date(), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), b = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), k = Math.round((b - a) / 864e5);
    if (k === 0) return '今天';
    if (k === 1) return '昨天';
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + ' 年 ' : '') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 星期' + '日一二三四五六'.charAt(d.getDay());
  }
  function ago(t) {
    t = +new Date(t); if (!t) return '';
    var s = (Date.now() - t) / 1000, d = new Date(t), n = new Date();
    if (s < 60) return '剛剛';
    if (s < 3600) return Math.floor(s / 60) + ' 分鐘前';
    if (dayKey(t) === dayKey(Date.now())) return hm(t);
    if (s < 172800 && dayLabel(t) === '昨天') return '昨天';
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate();
  }
  function hash(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  /** 頭像：有合格的圖就放圖，沒有就放名字的第一個字。local＝自己裝置上的圖（角色頭像），不用過 data: 檢查 */
  function av(name, img, d, local) {
    var n = el('span.lk-av', { style: '--d:' + (d || 44) + 'px', 'aria-hidden': 'true' }), s = local ? (/^(data:image\/|blob:|\/|https?:)/.test(String(img || '')) ? String(img) : '') : L.okImg(img);
    if (s) { var im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.src = s; n.appendChild(im); }
    else { n.textContent = chars(String(name || '').trim())[0] || '·'; n.className += ' t' + (hash(name) % 5); }
    return n;
  }
  function groupAv(r, d) { if (L.okImg(r.avatar)) return av(r.name, r.avatar, d); var n = el('span.lk-av.grp', { style: '--d:' + (d || 44) + 'px', 'aria-hidden': 'true' }); n.appendChild(svg('people')); return n; }
  function iconBtn(icon, act, label, extra) { var a = { 'data-a': act, 'aria-label': label }; if (extra) for (var k in extra) a[k] = extra[k]; return el('button.wk-round.lk-ib', a, svg(icon)); }
  function copyText(t, okMsg) {
    var done = function () { toast(okMsg || '複製好了'); };
    var old = function () {
      var ta = el('textarea', { style: 'position:fixed;left:-999px;top:0;opacity:0', readonly: true }); ta.value = t; root.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('複製不了，請自己選取'); }
      root.removeChild(ta);
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(done, old); } catch (e) { /* 換舊的方法 */ }
    old();
  }
  /** 按鈕在等伺服器時不能再按：run(btn, promise) */
  function run(btn, p) {
    if (btn) { if (btn.getAttribute('aria-disabled') === 'true') return Promise.reject({ quiet: true }); btn.setAttribute('aria-disabled', 'true'); }
    var free = function () { if (btn) btn.removeAttribute('aria-disabled'); };
    return Promise.resolve(p).then(function (v) { free(); return v; }, function (e) { free(); throw e; });
  }

  // ---------- 狀態 ----------
  var S = { gate: null, me: null, tab: ls('warmth.link.tab') === 'friends' ? 'friends' : 'msgs', rooms: null, friends: null, reqs: { incoming: [], outgoing: [] }, nav: [{ v: 'home' }], chat: null, pay: null, listW: null };
  function top() { return S.nav[S.nav.length - 1]; }
  function uid() { return (S.me && S.me.id) || 'x'; }
  function bgStore(v) { var k = 'warmth.link.bg.' + uid(); if (v === undefined) return ls(k) || {}; ls(k, v); return v; }
  function guestStore(v) { var k = 'warmth.link.guest.' + uid(); if (v === undefined) return ls(k) || {}; ls(k, v); return v; }
  function pkDone(id, set) { var k = 'warmth.link.pk.' + uid(), a = ls(k) || []; if (set) { if (a.indexOf(id) < 0) { a.push(id); ls(k, a.slice(-300)); } return true; } return a.indexOf(id) >= 0; }

  // ---------- 遊戲錢包（這台裝置的模擬資產） ----------
  function payLoad() { return api('/api/pay').then(function (d) { S.pay = { symbol: (d && d.profile && d.profile.symbol) || '¥', balance: Number(d && d.balance) || 0 }; return S.pay; }); }
  function sym() { return (S.pay && S.pay.symbol) || '¥'; }
  function num(v) { var n = Math.round(Number(v) * 10) / 10; return (n % 1 ? n.toFixed(1) : String(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function money(x10) { return sym() + ' ' + num((Number(x10) || 0) / 10); }
  function payTx(dir, x10, title) { return api('/api/pay/tx', { body: { amount: x10 / 10, dir: dir, title: String(title).slice(0, 40), cat: '聯機' } }).then(function (d) { if (S.pay && d && d.balance != null) S.pay.balance = Number(d.balance) || 0; return d; }); }

  // ---------- 面板（底部彈出） ----------
  var shTok = 0, shOpen = null;
  function openSheet(title, kids, opt) {
    opt = opt || {};
    var tok = ++shTok, last = shOpen ? shOpen.last : document.activeElement;
    clear(sheet); sheet.className = 'lk-sheet' + (opt.cls ? ' ' + opt.cls : '');
    add(sheet, [el('div.lk-grab', { 'aria-hidden': 'true' }), el('header.lk-sh-h', null, [el('h2', { id: 'lksh-t', text: title }), iconBtn('x', 'sheet-close', '關閉')]), el('div.lk-sh-b', null, kids)]);
    sheet.hidden = false; scrim.hidden = false; shOpen = { tok: tok, last: last, onClose: opt.onClose };
    requestAnimationFrame(function () { if (tok !== shTok) return; sheet.classList.add('on'); scrim.classList.add('on'); var f = opt.focus && sheet.querySelector(opt.focus); try { (f || sheet.querySelector('h2')).focus({ preventScroll: true }); } catch (e) { /* 略過 */ } });
    sheet.querySelector('h2').setAttribute('tabindex', '-1');
    return sheet;
  }
  function closeSheet() {
    if (!shOpen) return false;
    var o = shOpen, tok = ++shTok; shOpen = null;
    sheet.classList.remove('on'); scrim.classList.remove('on');
    setTimeout(function () { if (tok !== shTok) return; sheet.hidden = true; scrim.hidden = true; clear(sheet); }, 240);
    try { if (o.last && o.last.isConnected) o.last.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    if (o.onClose) o.onClose();
    return true;
  }
  var sheetFns = {};
  /** 確認：一顆主要按鈕（危險的用 danger），一顆取消 */
  function confirmSheet(title, text, okLabel, danger, fn) {
    sheetFns.ok = function (b) { run(b, Promise.resolve().then(fn)).then(function () { closeSheet(); }, function (e) { if (!e || !e.quiet) fail(e); }); };
    openSheet(title, [el('p.lk-p', { text: text }), el('div.lk-acts', null, [el('button.wk-btn-ghost', { 'data-a': 'sheet-close', text: '取消' }), el('button.' + (danger ? 'lk-danger' : 'wk-btn'), { 'data-a': 'sheet-fn', 'data-f': 'ok', text: okLabel })])]);
  }
  /** 改一行字（備註、群名、暱稱）或一段字（群公告） */
  function editSheet(title, value, o, fn) {
    var inp = o.multi ? el('textarea.wk-input.lk-area', { id: 'lk-edit', maxlength: o.max, placeholder: o.ph || '', rows: 4, 'aria-label': title }) : el('input.wk-input', { id: 'lk-edit', type: 'text', maxlength: o.max, placeholder: o.ph || '', 'aria-label': title, autocomplete: 'off', enterkeyhint: 'done' });
    inp.value = value || '';
    sheetFns.ok = function (b) { var v = inp.value.trim(); run(b, Promise.resolve().then(function () { return fn(v); })).then(function () { closeSheet(); }, function (e) { if (!e || !e.quiet) fail(e); }); };
    openSheet(title, [inp, o.hint ? el('p.lk-fine', { text: o.hint }) : null, el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', text: o.ok || '儲存' }))], { focus: '#lk-edit' });
    if (!o.multi) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sheetFns.ok(sheet.querySelector('[data-f="ok"]')); } });
  }
  function rowBtn(icon, title, sub, act, extra, tail) {
    var a = { 'data-a': act }; if (extra) for (var k in extra) a[k] = extra[k];
    return el('button.lk-row', a, [icon ? el('span.lk-ri', { 'aria-hidden': 'true' }, svg(icon)) : null, el('span.lk-tx', null, [el('b', { text: title }), sub ? el('small', { text: sub }) : null]), tail || null, svg('chev')]);
  }
  function kv(title, value, act, extra, o) {
    o = o || {};
    var a = { 'data-a': act }; if (extra) for (var k in extra) a[k] = extra[k];
    if (!act) return el('div.lk-row.kv', null, [el('span.lk-tx', null, el('b', { text: title })), el('span.lk-val', { text: value || '' })]);
    return el('button.lk-row.kv' + (o.danger ? '.danger' : ''), a, [el('span.lk-tx', null, el('b', { text: title })), value != null ? el('span.lk-val', { text: value }) : null, o.plain ? null : svg('chev')]);
  }
  function sw(title, sub, on, act, extra) {
    var a = { 'data-a': act, role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': title }; if (extra) for (var k in extra) a[k] = extra[k];
    return el('div.lk-row.kv', null, [el('span.lk-tx', null, [el('b', { text: title }), sub ? el('small', { text: sub }) : null]), el('button.wk-switch', a)]);
  }
  function section(title, kids, note) { return el('section.lk-sec', null, [title ? el('h2.lk-h', null, [title, note ? el('small', { text: note }) : null]) : null, el('div.lk-list', null, kids)]); }
  function topbar(title, right, sub) {
    return el('header.lk-top', null, [iconBtn('back', 'back', '返回'), el('div.lk-tt', null, [el('h1', { text: title }), sub ? el('small', { text: sub }) : null]), right || el('span.lk-ib-sp', { 'aria-hidden': 'true' })]);
  }

  // ---------- 啟動 ----------
  function boot(force) {
    return L.ready(force).then(function (g) {
      S.gate = g; S.me = g.me || null;
      if (g.state !== 'ok') { stopAll(); S.nav = [{ v: 'home' }]; render(); return; }
      if (!S.listW) S.listW = L.watchList(onList, function () { /* 下一輪再試 */ });
      loadFriends();
      payLoad().then(refundCheck, function () { /* 錢包讀不到就先不管 */ });
      render();
      var m = /room=([0-9a-f-]{36})/i.exec(String(location.hash || '')); if (m && top().v === 'home') openRoom(m[1]);
    });
  }
  function stopAll() { if (S.listW) { S.listW.stop(); S.listW = null; } stopChat(); }
  function loadFriends() { return L.friends().then(function (f) { S.friends = f; if (top().v === 'home') paintHome(); return f; }, function () { /* 下一輪 */ }); }
  function onList(d) {
    var n = (S.reqs.incoming || []).length;
    S.rooms = d.rooms; S.reqs = d.requests;
    if (top().v === 'home') paintHome();
    if (top().v === 'reqs') render();
    if (!S.friends || (d.requests.incoming || []).length !== n || (S.friends.length !== d.rooms.filter(function (r) { return r.kind === 'direct' && r.peer && r.peer.friend; }).length)) loadFriends();
  }
  /** 我發的紅包、轉帳超過 24 小時沒領完：伺服器算出要退多少，這台的遊戲錢包入帳（每一包伺服器只會回一次） */
  function refundCheck() {
    return L.refund().then(function (r) {
      if (r && r.amount > 0) return payTx('in', r.amount, '聯機紅包退回').then(function () { toast('沒被領完的紅包退回了 ' + money(r.amount)); });
    }, function () { /* 下次再試 */ });
  }

  // ---------- 畫面切換 ----------
  function go(v) { S.nav.push(v); render(true); }
  function back() {
    if (S.nav.length <= 1) return false;
    var t = S.nav.pop();
    if (t.v === 'chat') { stopChat(); if (S.listW) S.listW.now(); }
    render(); return true;
  }
  function render(fwd) {
    var t = top();
    clear(main); main.className = 'lk-main v-' + t.v + (fwd ? ' in' : '');
    ({ home: vHome, chat: vChat, info: vInfo, reqs: vReqs, search: vSearch })[t.v](t);
    try { main.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  // ---------- 首頁 ----------
  function vHome() {
    var ok = S.gate && S.gate.state === 'ok';
    add(main, topbar('聯機好友', ok ? iconBtn('plus', 'menu', '新增') : null));
    if (!S.gate) { add(main, el('p.lk-loading', { role: 'status', text: '打開中…' })); return; }
    if (!ok) { add(main, gateView()); return; }
    var n = (S.reqs.incoming || []).length, unread = 0; (S.rooms || []).forEach(function (r) { if (!r.muted) unread += r.unread || 0; });
    add(main, el('div.lk-segwrap', null, el('div.wk-seg', { role: 'tablist', 'aria-label': '聯機好友', 'data-wk-capsule': 'lk-home' }, [
      el('button', { role: 'tab', 'data-a': 'tab', 'data-t': 'msgs', 'aria-selected': S.tab === 'msgs' ? 'true' : 'false', id: 'lk-tab-msgs' }, ['消息', unread ? el('i.lk-dot', { 'aria-label': '有 ' + unread + ' 則沒讀' }) : null]),
      el('button', { role: 'tab', 'data-a': 'tab', 'data-t': 'friends', 'aria-selected': S.tab === 'friends' ? 'true' : 'false', id: 'lk-tab-friends' }, ['聯絡人', n ? el('i.lk-dot', { 'aria-label': '有 ' + n + ' 個新的好友申請' }) : null])
    ])));
    add(main, el('div.lk-body', { id: 'lk-home', role: 'tabpanel', 'aria-labelledby': 'lk-tab-' + S.tab }));
    paintHome(true);
  }
  function gateView() {
    var st = S.gate.state, t = { signedOut: '登入之後才能聯機', notDeployed: '聯機功能還沒開通', offline: '現在連不上' }[st] || '現在用不了';
    return el('div.lk-body', null, el('div.lk-gate', { 'data-state': st }, [
      el('span.lk-gate-ic', { 'aria-hidden': 'true' }, svg(st === 'offline' ? 'warn' : 'people')),
      el('h2', { text: t }), el('p', { text: S.gate.msg || '' }),
      st === 'signedOut' ? el('button.wk-btn', { 'data-a': 'account', text: '帳號與登入' }) : null,
      el('button.' + (st === 'signedOut' ? 'wk-btn-ghost' : 'wk-btn'), { 'data-a': 'retry', text: '再試一次' }),
      el('p.lk-fine', { text: '聯機好友是真人：用 8 碼好友碼互相加，不會出現在別人的搜尋裡。' })
    ]));
  }
  function paintHome(first) {
    var box = document.getElementById('lk-home'); if (!box) return;
    var y = first ? 0 : box.scrollTop;
    clear(box); box.setAttribute('aria-labelledby', 'lk-tab-' + S.tab);
    add(box, S.tab === 'msgs' ? msgsPane() : friendsPane());
    box.scrollTop = y;
    var seg = main.querySelector('.wk-seg'); if (seg && !first) {
      var n = (S.reqs.incoming || []).length, unread = 0; (S.rooms || []).forEach(function (r) { if (!r.muted) unread += r.unread || 0; });
      [['msgs', unread], ['friends', n]].forEach(function (x) { var b = seg.querySelector('[data-t="' + x[0] + '"]'), d = b && b.querySelector('.lk-dot'); if (b && !x[1] && d) b.removeChild(d); else if (b && x[1] && !d) b.appendChild(el('i.lk-dot')); });
    }
  }
  function roomName(r) { return r.kind === 'direct' ? ((r.peer && (r.peer.remark || r.peer.nickname)) || '聯機好友') : (r.name || '聯機群聊'); }
  function lastLine(r) {
    var l = r.last; if (!l) return r.kind === 'group' ? '群聊建好了，說聲嗨吧' : '你們已經是聯機好友了';
    if (l.kind === 'system') return l.text || '';
    return (l.mine ? '我：' : (l.by ? l.by + '：' : '')) + (l.text || '');
  }
  function msgsPane() {
    if (!S.rooms) return el('p.lk-loading', { role: 'status', text: '讀取中…' });
    if (!S.rooms.length) return el('div.lk-empty', null, [el('h2', { text: '還沒有聊天' }), el('p', { text: '把你的好友碼給朋友，或輸入朋友的好友碼，加上之後就能在這裡聊天。' }), el('button.wk-btn', { 'data-a': 'add', text: '添加聯機好友' }), el('button.lk-link', { 'data-a': 'mycode', text: '看我的好友碼' })]);
    return el('div.lk-list.rooms', null, S.rooms.map(function (r) {
      var nm = roomName(r), un = r.unread || 0;
      return el('button.lk-row.room' + (r.pinned ? '.pinned' : ''), { 'data-a': 'room', 'data-id': r.id, 'aria-label': nm + (r.kind === 'group' ? '，群聊' : '') + (un ? '，' + un + ' 則沒讀' : '') }, [
        r.kind === 'group' ? groupAv(r, 48) : av(nm, r.peer && r.peer.avatar, 48),
        el('span.lk-tx', null, [
          el('b', null, [el('span', { text: nm }), r.kind === 'group' ? el('em.lk-tag', { text: '群聊' }) : null, r.muted ? el('span.lk-mi', { 'aria-label': '免打擾' }, svg('mute')) : null]),
          el('small', { text: lastLine(r) })
        ]),
        el('span.lk-rt', null, [el('time.wk-num', { text: ago(r.at) }), un ? (r.muted ? el('i.lk-dot') : el('i.lk-badge.wk-num', { text: un > 99 ? '99+' : String(un) })) : null])
      ]);
    }));
  }
  function friendsPane() {
    var me = S.me, n = (S.reqs.incoming || []).length, groups = (S.rooms || []).filter(function (r) { return r.kind === 'group'; }), fr = S.friends;
    var out = [
      el('section.lk-card', { 'aria-label': '我的好友碼' }, [
        el('button.lk-card-me', { 'data-a': 'profile', 'aria-label': '改我的聯機名片' }, [av(me.nickname, me.avatar, 52), el('span.lk-tx', null, [el('b', { text: me.nickname }), el('small', { text: '點這裡改暱稱和頭像' })])]),
        el('div.lk-code', null, [el('span.lk-code-l', { text: '我的好友碼' }), el('span.lk-code-v', { id: 'lk-mycode', text: code4(me.code), 'aria-label': chars(me.code).join(' ') })]),
        el('div.lk-card-acts', null, [el('button.wk-btn-ghost', { 'data-a': 'copycode' }, [svg('copy'), '複製好友碼']), el('button.wk-btn-ghost', { 'data-a': 'sharecode' }, '複製邀請的話')])
      ]),
      el('div.lk-list', null, [
        rowBtn('addp', '添加聯機好友', '輸入朋友的 8 碼好友碼', 'add'),
        rowBtn('bell', '新的好友', n ? n + ' 個人想加你' : '好友申請會出現在這裡', 'reqs', null, n ? el('i.lk-badge.wk-num', { text: String(n) }) : null),
        rowBtn('people', '發起聯機群聊', '選幾位好友，一起聊', 'newgroup')
      ])
    ];
    if (groups.length) out.push(section('聯機群聊', groups.map(function (r) {
      return el('button.lk-row', { 'data-a': 'room', 'data-id': r.id }, [groupAv(r, 44), el('span.lk-tx', null, [el('b', { text: roomName(r) }), el('small', { text: r.n + ' 人' + (r.owner ? ' · 我是群主' : '') })]), svg('chev')]);
    }), String(groups.length)));
    if (!fr) out.push(el('p.lk-loading', { role: 'status', text: '讀取好友中…' }));
    else if (!fr.length) out.push(el('div.lk-empty.small', null, [el('h2', { text: '還沒有聯機好友' }), el('p', { text: '把上面的好友碼傳給朋友，請對方在「添加聯機好友」輸入。' })]));
    else out.push(section('好友', fr.map(function (f) {
      return el('button.lk-row', { 'data-a': 'friend', 'data-id': f.id }, [av(f.remark || f.nickname, f.avatar, 44), el('span.lk-tx', null, [el('b', { text: f.remark || f.nickname }), f.remark ? el('small', { text: '暱稱：' + f.nickname }) : null]), svg('chev')]);
    }), String(fr.length)));
    out.push(el('div.lk-foot', null, [el('button.lk-link', { 'data-a': 'blocks', text: '封鎖名單' }), el('p.lk-fine', { text: '只有拿到你好友碼的人才能申請加你。被打擾的話可以封鎖對方，或在名片裡換一組好友碼。' })]));
    return out;
  }

  // ---------- 加好友、名片 ----------
  function addSheet(pre) {
    var inp = el('input.wk-input.lk-codein', { id: 'lk-code', type: 'text', maxlength: 12, placeholder: '例如 ML8A XRDG', 'aria-label': '朋友的好友碼', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'search' });
    var res = el('div.lk-found', { id: 'lk-found', 'aria-live': 'polite' });
    if (pre) inp.value = pre;
    function clean() { return inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
    function look(b) {
      var c = clean();
      if (c.length !== 8) { clear(res); add(res, el('p.lk-err', { text: '好友碼是 8 個英文字母或數字。' })); return; }
      run(b, L.find(c)).then(function (r) { show(c, r); }, function (e) { if (e && e.quiet) return; clear(res); add(res, el('p.lk-err', { text: e.message || '找不到' })); });
    }
    function show(c, r) {
      clear(res);
      var card = el('div.lk-who-card', null, [av(r.nickname, r.avatar, 52), el('span.lk-tx', null, [el('b', { text: r.nickname }), el('small.wk-num', { text: code4(r.code) })])]);
      if (r.state === 'self') return add(res, [card, el('p.lk-fine', { text: '這是你自己的好友碼。' })]);
      if (r.state === 'friend') return add(res, [card, el('p.lk-fine', { text: '你們已經是聯機好友了。' })]);
      if (r.state === 'blocked') return add(res, [card, el('p.lk-fine', { text: '你封鎖了這個人。要加回來，先到「封鎖名單」解除。' })]);
      if (r.state === 'pending_out') return add(res, [card, el('p.lk-fine', { text: '已經送出申請，等對方回覆。' })]);
      var note = el('input.wk-input', { id: 'lk-note', type: 'text', maxlength: 60, placeholder: '說一句話讓對方認得你（可以不填）', 'aria-label': '給對方的話', autocomplete: 'off' });
      sheetFns.req = function (b2) {
        run(b2, L.request(c, note.value.trim())).then(function (x) {
          closeSheet();
          if (x.state === 'friend') { toast('你們已經是聯機好友了'); loadFriends(); if (S.listW) S.listW.now(); if (x.room) openRoom(x.room); }
          else { toast('申請送出了，等對方同意'); if (S.listW) S.listW.now(); }
        }, function (e) { if (!e || !e.quiet) fail(e); });
      };
      add(res, [card, r.state === 'pending_in' ? el('p.lk-fine', { text: '對方已經先申請加你了，按下面就會直接成為好友。' }) : note,
        el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'req', text: r.state === 'pending_in' ? '接受，成為好友' : '送出好友申請' }))]);
      var fb = sheet.querySelector('[data-f="find"]'); if (fb) fb.className = 'wk-btn-ghost';
    }
    sheetFns.find = look;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); look(sheet.querySelector('[data-f="find"]')); } });
    inp.addEventListener('input', function () { var c = clean(); inp.value = c.length > 4 ? c.slice(0, 4) + ' ' + c.slice(4) : c; });
    openSheet('添加聯機好友', [el('p.lk-p', { text: '請朋友打開「聯機好友 → 聯絡人」，把上面的好友碼告訴你。' }), el('div.lk-inrow', null, [inp, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'find', text: '查找' })]), res], { focus: '#lk-code' });
    if (pre) look(null);
  }
  function profileSheet() {
    var me = S.me, draft = { avatar: undefined };
    var nick = el('input.wk-input', { id: 'lk-nick', type: 'text', maxlength: 24, 'aria-label': '聯機暱稱', autocomplete: 'off' }); nick.value = me.nickname;
    var pv = el('span.lk-pv', null, av(me.nickname, me.avatar, 64));
    sheetFns.pick = function () { pickImage(function (f) { return L.avatarFrom(f).then(function (d) { draft.avatar = d; clear(pv); add(pv, av(nick.value, d, 64)); }); }); };
    sheetFns.ok = function (b) {
      var v = nick.value.trim(); if (!v) { toast('暱稱不能空白'); return; }
      run(b, L.setProfile(v, draft.avatar === undefined ? null : draft.avatar)).then(function (m) { S.me = m; closeSheet(); toast('名片改好了'); if (top().v === 'home') paintHome(); }, function (e) { if (!e || !e.quiet) fail(e); });
    };
    sheetFns.reset = function () {
      confirmSheet('換一組好友碼', '換了之後，舊的好友碼就不能用了；已經加上的好友不受影響。一天最多換 3 次。', '換一組', false, function () { return L.resetCode().then(function (r) { S.me.code = r.code; toast('新的好友碼：' + code4(r.code)); if (top().v === 'home') paintHome(); }); });
    };
    openSheet('我的聯機名片', [
      el('div.lk-prof', null, [pv, el('button.wk-btn-ghost', { 'data-a': 'sheet-fn', 'data-f': 'pick' }, [svg('photo'), '換頭像'])]),
      el('label.lk-lab', { for: 'lk-nick', text: '暱稱' }), nick,
      el('p.lk-fine', { text: '聯機好友看到的是這裡的暱稱和頭像，和你在 App 裡的個人資料分開。' }),
      el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', text: '儲存' })),
      el('button.lk-link', { 'data-a': 'sheet-fn', 'data-f': 'reset', text: '換一組好友碼' })
    ]);
  }
  function pickImage(fn) {
    fileEl.value = '';
    fileEl.onchange = function () { var f = fileEl.files && fileEl.files[0]; fileEl.onchange = null; if (!f) return; Promise.resolve().then(function () { return fn(f); }).catch(fail); };
    fileEl.click();
  }
  function friendSheet(f) {
    sheetFns.chat = function (b) { run(b, f.room ? Promise.resolve(f.room) : L.direct(f.id)).then(function (id) { closeSheet(); openRoom(id); }, function (e) { if (!e || !e.quiet) fail(e); }); };
    sheetFns.remark = function () { editSheet('備註', f.remark, { max: 24, ph: '只有你看得到', hint: '備註只有你自己看得到。' }, function (v) { return L.remark(f.id, v).then(function () { toast('備註改好了'); return loadFriends(); }); }); };
    sheetFns.del = function () { removeFriend(f.id, f.remark || f.nickname); };
    sheetFns.block = function () { blockUser(f.id, f.remark || f.nickname); };
    openSheet(f.remark || f.nickname, [
      el('div.lk-who-card', null, [av(f.remark || f.nickname, f.avatar, 56), el('span.lk-tx', null, [el('b', { text: f.remark || f.nickname }), el('small', { text: f.remark ? '暱稱：' + f.nickname : '聯機好友' })])]),
      el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'chat', text: '傳訊息' })),
      el('div.lk-list', null, [kv('備註', f.remark || '沒有', 'sheet-fn', { 'data-f': 'remark' }), kv('封鎖', null, 'sheet-fn', { 'data-f': 'block' }, { danger: true, plain: true }), kv('刪除聯機好友', null, 'sheet-fn', { 'data-f': 'del' }, { danger: true, plain: true })])
    ]);
  }
  function removeFriend(id, name) {
    confirmSheet('刪除聯機好友', '刪除「' + name + '」之後，你們的聊天會從你的列表消失，也不能再互傳訊息。要再聊得重新加好友。', '刪除', true, function () {
      return L.unfriend(id).then(function () { toast('已刪除'); leaveToHome(); return loadFriends(); });
    });
  }
  function blockUser(id, name) {
    confirmSheet('封鎖', '封鎖「' + name + '」之後，對方不能再加你、不能傳訊息給你；群裡 TA 說的話你也看不到。你們會解除好友關係。', '封鎖', true, function () {
      return L.block(id).then(function () { toast('已封鎖'); leaveToHome(); return loadFriends(); });
    });
  }
  function leaveToHome() { stopChat(); S.nav = [{ v: 'home' }]; render(); if (S.listW) S.listW.now(); }
  function blocksSheet() {
    var box = el('div.lk-list', null, el('p.lk-loading', { role: 'status', text: '讀取中…' }));
    openSheet('封鎖名單', [box, el('p.lk-fine', { text: '解除封鎖之後不會自動變回好友，要重新用好友碼加。' })]);
    L.blocks().then(function (list) {
      clear(box);
      if (!list.length) { add(box, el('p.lk-none', { text: '沒有封鎖任何人。' })); return; }
      list.forEach(function (b) {
        add(box, el('div.lk-row', null, [av(b.nickname, b.avatar, 40), el('span.lk-tx', null, el('b', { text: b.nickname })), el('button.lk-mini', { 'data-a': 'unblock', 'data-id': b.id, text: '解除封鎖' })]));
      });
    }, fail);
  }

  // ---------- 新的好友 ----------
  function vReqs() {
    add(main, topbar('新的好友'));
    var inc = S.reqs.incoming || [], out = S.reqs.outgoing || [], body = el('div.lk-body');
    if (!inc.length && !out.length) add(body, el('div.lk-empty', null, [el('h2', { text: '沒有新的申請' }), el('p', { text: '有人用你的好友碼加你時，會出現在這裡。' })]));
    if (inc.length) add(body, section('想加你的人', inc.map(function (q) {
      return el('div.lk-row.req', null, [av(q.from.nickname, q.from.avatar, 44), el('span.lk-tx', null, [el('b', { text: q.from.nickname }), el('small', { text: q.note || '想加你為聯機好友' })]),
        el('span.lk-req-b', null, [el('button.lk-mini', { 'data-a': 'respond', 'data-id': q.id, 'data-y': '0', 'aria-label': '拒絕 ' + q.from.nickname, text: '拒絕' }), el('button.lk-mini.yes', { 'data-a': 'respond', 'data-id': q.id, 'data-y': '1', 'aria-label': '接受 ' + q.from.nickname, text: '接受' })])]);
    })));
    if (out.length) add(body, section('我送出的', out.map(function (q) {
      return el('div.lk-row.req', null, [av(q.to.nickname, q.to.avatar, 44), el('span.lk-tx', null, [el('b', { text: q.to.nickname }), el('small', { text: q.status === 'accepted' ? '已經是好友了' : '等對方回覆' })]),
        q.status === 'pending' ? el('button.lk-mini', { 'data-a': 'cancelreq', 'data-id': q.id, text: '收回' }) : null]);
    })));
    add(main, body);
  }

  // ---------- 選好友（建群、邀請、轉讓群主、發起群聊） ----------
  function pickSheet(title, list, o, fn) {
    var sel = {}; (o.pre || []).forEach(function (id) { sel[id] = 1; });
    var name = o.name ? el('input.wk-input', { id: 'lk-gname', type: 'text', maxlength: 30, placeholder: '群聊名稱（可以不填）', 'aria-label': '群聊名稱', autocomplete: 'off' }) : null;
    var okb = el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', text: o.ok });
    function count() { var n = Object.keys(sel).length; okb.textContent = o.single ? o.ok : o.ok + (n ? '（' + n + '）' : ''); if (n) okb.removeAttribute('aria-disabled'); else okb.setAttribute('aria-disabled', 'true'); }
    var box = el('div.lk-list.pick', { role: o.single ? 'radiogroup' : 'group', 'aria-label': title }, list.length ? list.map(function (f) {
      var nm = f.remark || f.nick || f.nickname;
      return el('button.lk-row', { 'data-a': 'sheet-fn', 'data-f': 'tog', 'data-id': f.id, role: o.single ? 'radio' : 'checkbox', 'aria-checked': sel[f.id] ? 'true' : 'false' }, [av(nm, f.avatar, 40), el('span.lk-tx', null, el('b', { text: nm })), el('i.lk-ck', { 'aria-hidden': 'true' }, svg('check'))]);
    }) : el('p.lk-none', { text: o.empty || '沒有可以選的好友。' }));
    sheetFns.tog = function (b) {
      var id = b.getAttribute('data-id');
      if (o.single) { sel = {}; sel[id] = 1; Array.prototype.forEach.call(box.querySelectorAll('[aria-checked]'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); }
      else { if (sel[id]) delete sel[id]; else sel[id] = 1; b.setAttribute('aria-checked', sel[id] ? 'true' : 'false'); }
      count();
    };
    sheetFns.ok = function (b) { var ids = Object.keys(sel); if (!ids.length) return; run(b, Promise.resolve().then(function () { return fn(ids, name ? name.value.trim() : ''); })).then(function () { /* fn 自己關 */ }, function (e) { if (!e || !e.quiet) fail(e); }); };
    openSheet(title, [o.note ? el('p.lk-p', { text: o.note }) : null, name, box, el('div.lk-acts.one', null, okb)], { cls: 'tall' });
    count();
  }
  function newGroup(pre) {
    var open = function (fr) {
      pickSheet('發起聯機群聊', fr, { ok: '建立群聊', name: true, pre: pre, empty: '還沒有聯機好友。先加好友，才能建群。', note: '選一位以上的好友。群最多 50 人。' }, function (ids, name) {
        return L.createGroup(name, ids).then(function (id) { closeSheet(); if (S.listW) S.listW.now(); openRoom(id); });
      });
    };
    if (S.friends) open(S.friends); else L.friends().then(function (f) { S.friends = f; open(f); }, fail);
  }

  // ---------- 聊天室 ----------
  var HUMAN = { text: 1, voice: 1, sticker: 1, image: 1 };
  function stopChat() {
    var C = S.chat; if (!C) return;
    if (C.watcher) C.watcher.stop();
    clearTimeout(C.botT); stopSpeak();
    S.chat = null;
  }
  function openRoom(id) {
    stopChat(); closeSheet();
    while (S.nav.length > 1) S.nav.pop();
    var C = S.chat = { id: id, info: null, msgs: [], pend: [], more: false, loading: true, atBottom: true, fresh: 0, seen: 0, readUp: 0, watcher: null, panel: '', nodes: {}, nameVer: 0, dom: null, draft: '', botAt: 0, botBusy: false, botDone: 0, botT: 0, voiceOpen: {} };
    S.nav.push({ v: 'chat', id: id }); render(true);
    Promise.all([L.room(id), L.messages(id, { limit: 40 })]).then(function (r) {
      if (S.chat !== C) return;
      C.loading = false; setInfo(r[0]); C.msgs = r[1].messages || []; C.more = !!r[1].more; C.seen = r[1].seen || 0;
      if (r[0].kind === 'direct') C.msgs.forEach(function (m) { if (m.kind === 'system' && m.meta && m.meta.packet) pkDone(m.meta.packet, true); });
      var last = C.msgs.length ? C.msgs[C.msgs.length - 1].id : 0;
      C.botDone = last;
      if (top().v === 'chat') { render(); }
      markRead();
      C.watcher = L.watchRoom(id, { after: Math.max(last, 0), rev: r[0].rev, first: 1500, onMessages: function (list) { onIncoming(list, true); }, onRev: function () { refreshInfo(); }, onSeen: function (s) { if (S.chat !== C) return; C.seen = s || 0; paintList(); }, onGone: function (e) { if (S.chat !== C) return; toast((e && e.message) || '你已經不在這個聊天裡'); leaveToHome(); } });
    }, function (e) { if (S.chat !== C) return; fail(e); leaveToHome(); });
  }
  function setInfo(info) {
    var C = S.chat; if (!C) return;
    C.info = info; C.nameVer++; C.mem = {}; (info.members || []).forEach(function (m) { C.mem[m.id] = m; });
    C.guestMine = null; C.guests = {}; (info.guests || []).forEach(function (g) { C.guests[g.key] = g; if (g.mine) C.guestMine = g; });
    var cfg = guestStore()[C.id]; C.guestCfg = C.guestMine && cfg && cfg.key === C.guestMine.key ? cfg : null;
  }
  function refreshInfo() {
    var C = S.chat; if (!C) return Promise.resolve();
    return L.room(C.id).then(function (info) { if (S.chat !== C) return; setInfo(info); if (C.watcher) { /* rev 由輪詢自己記 */ } var v = top().v; if (v === 'chat') { paintHead(); paintList(); } else if (v === 'info') render(); }, function (e) { if (e && e.code === 'LINK_FORBIDDEN' && S.chat === C) { toast(e.message); leaveToHome(); } });
  }
  function chatTitle() { var C = S.chat, i = C.info; if (!i) return '聊天'; return i.kind === 'direct' ? ((i.peer && (i.peer.remark || i.peer.nickname)) || '聯機好友') : (i.name || '聯機群聊'); }
  function memName(id) { var C = S.chat, m = C && C.mem && C.mem[id]; if (!m) return '已離開的成員'; return m.me ? (m.nick || m.nickname) : (m.remark || m.nick || m.nickname); }
  function isMine(m) { return m.sender === S.me.id && m.kind !== 'bot'; }

  function vChat() {
    var C = S.chat; if (!C) { S.nav = [{ v: 'home' }]; return render(); }
    var head = el('div', { id: 'lk-chead' }), list = el('div.lk-msgs', { id: 'lk-msgs', role: 'log', 'aria-label': '聊天訊息', tabindex: '0' }), pill = el('button.lk-pill', { 'data-a': 'tobottom', hidden: true }), bg = el('div.lk-bg', { 'aria-hidden': 'true' });
    var inp = el('textarea.lk-in', { id: 'lk-in', rows: 1, maxlength: 2000, placeholder: '說點什麼…', 'aria-label': '訊息', enterkeyhint: 'send' });
    inp.value = C.draft || '';
    var comp = el('div.lk-comp', null, [
      el('button.lk-cb', { 'data-a': 'panel', 'data-p': 'plus', 'aria-label': '更多功能', 'aria-expanded': 'false' }, svg('plus')), inp,
      el('button.lk-cb', { 'data-a': 'panel', 'data-p': 'stk', 'aria-label': '表情', 'aria-expanded': 'false' }, svg('smile')),
      el('button.lk-send', { 'data-a': 'send', 'aria-label': '送出', 'aria-disabled': 'true' }, svg('send'))
    ]);
    var panel = el('div.lk-panel', { id: 'lk-panel', hidden: true });
    add(main, [head, el('div.lk-chatwrap', null, [bg, list, pill]), comp, panel]);
    C.dom = { head: head, list: list, pill: pill, inp: inp, comp: comp, panel: panel, bg: bg };
    C.nodes = {}; C.panel = '';
    paintHead(); paintBg(); paintList(true); grow();
    list.addEventListener('scroll', onScroll, { passive: true });
    inp.addEventListener('input', function () { C.draft = inp.value; grow(); if (C.watcher) C.watcher.poke(); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); sendText(); } });
    inp.addEventListener('focus', function () { setPanel(''); });
  }
  function grow() {
    var C = S.chat; if (!C || !C.dom) return; var i = C.dom.inp;
    i.style.height = 'auto'; i.style.height = Math.min(120, Math.max(44, i.scrollHeight)) + 'px';
    var sb = C.dom.comp.querySelector('.lk-send'); if (i.value.trim()) sb.removeAttribute('aria-disabled'); else sb.setAttribute('aria-disabled', 'true');
  }
  function paintHead() {
    var C = S.chat; if (!C || !C.dom || !C.dom.head.isConnected) return;
    var i = C.info, h = clear(C.dom.head);
    add(h, topbar(chatTitle(), iconBtn('more', 'info', '聊天資訊'), i && i.kind === 'group' ? (i.members || []).length + ' 人' : ''));
    if (i && i.guests && i.guests.length) {
      add(h, el('div.lk-guests', { role: 'group', 'aria-label': '被帶進來的角色' }, i.guests.map(function (g) {
        return el('button.lk-guest' + (g.mine ? '.mine' : ''), { 'data-a': 'guest', 'data-k': g.key }, [av(g.name, g.avatar, 28), el('span', null, [el('b', { text: g.name }), el('small', { text: g.mine ? (C.guestCfg ? (C.guestCfg.every ? '你帶來的 · 每句都回' : '你帶來的 · 叫名字才回') : '你帶來的 · 這台裝置沒有 TA') : '由 ' + memName(g.owner) + ' 帶來' })])]);
      })));
    }
    if (i && i.kind === 'group' && i.notice) add(h, el('button.lk-notice', { 'data-a': 'notice' }, [el('b', { text: '群公告' }), el('span', { text: i.notice })]));
  }
  function paintBg() {
    var C = S.chat; if (!C || !C.dom) return; var u = L.okImg(bgStore()[C.id]), b = clear(C.dom.bg);
    if (u) { var im = document.createElement('img'); im.alt = ''; im.src = u; b.appendChild(im); b.appendChild(el('i')); }
    main.classList.toggle('hasbg', !!u);
  }
  function sepNode(t, withDay) { var d = dayLabel(t); return el('div.lk-sep', null, el('span', { text: (withDay && d !== '今天' ? d + ' ' : '') + hm(t) })); }
  function paintList(toBottom) {
    var C = S.chat, box = C && C.dom && C.dom.list; if (!box || !box.isConnected) return;
    var stick = toBottom || C.atBottom, prevH = box.scrollHeight, prevTop = box.scrollTop, frag = document.createDocumentFragment(), lastAt = 0, lastDay = '', readId = 0, n = 0;
    if (C.loading) frag.appendChild(el('p.lk-loading', { role: 'status', text: '讀取訊息…' }));
    if (C.older) frag.appendChild(el('div.lk-older', { role: 'status', text: '載入更早的訊息…' }));
    if (C.info && C.info.kind === 'direct') for (var k = C.msgs.length - 1; k >= 0; k--) { var x = C.msgs[k]; if (isMine(x) && !x.recalled && x.kind !== 'system') { if (x.id <= C.seen) readId = x.id; break; } }
    C.msgs.concat(C.pend).forEach(function (m) {
      if (m.recalled) return;
      var t = +new Date(m.at) || Date.now(), dk = dayKey(t);
      if (dk !== lastDay || t - lastAt > 6e5) frag.appendChild(sepNode(t, dk !== lastDay));
      lastDay = dk; lastAt = t; n++;
      frag.appendChild(msgNode(m, m.id && m.id === readId));
    });
    if (!C.loading && !n) frag.appendChild(el('div.lk-empty.small', null, [el('h2', { text: '還沒有訊息' }), el('p', { text: '說聲嗨吧。' })]));
    clear(box); box.appendChild(frag);
    if (stick) { box.scrollTop = box.scrollHeight; C.atBottom = true; } else box.scrollTop = C.keepFromTop ? box.scrollHeight - prevH + prevTop : prevTop;
    C.keepFromTop = false;
    paintPill();
  }
  function paintPill() {
    var C = S.chat; if (!C || !C.dom) return; var p = C.dom.pill;
    if (C.fresh > 0 && !C.atBottom) { clear(p); add(p, [svg('down'), C.fresh + ' 則新訊息']); p.hidden = false; } else p.hidden = true;
  }
  function onScroll() {
    var C = S.chat; if (!C || !C.dom) return; var b = C.dom.list;
    C.atBottom = b.scrollHeight - b.scrollTop - b.clientHeight < 72;
    if (C.atBottom && C.fresh) { C.fresh = 0; paintPill(); markRead(); }
    if (b.scrollTop < 90 && C.more && !C.older && !C.loading) loadOlder();
    if (C.watcher) C.watcher.poke();
  }
  function loadOlder() {
    var C = S.chat; if (!C || !C.msgs.length) return;
    C.older = true; C.keepFromTop = true; paintList();
    L.messages(C.id, { before: C.msgs[0].id, limit: 40 }).then(function (r) {
      if (S.chat !== C) return;
      C.older = false; C.more = !!r.more; C.msgs = (r.messages || []).concat(C.msgs); C.keepFromTop = true; paintList();
    }, function (e) { if (S.chat !== C) return; C.older = false; paintList(); fail(e); });
  }
  function markRead() {
    var C = S.chat; if (!C || !C.msgs.length) return; var last = C.msgs[C.msgs.length - 1].id;
    if (last <= C.readUp) return; C.readUp = last;
    L.read(C.id, last).catch(function () { C.readUp = 0; });
  }
  /** 新訊息進來（輪詢拿到的，或自己剛送出、伺服器回的那一則） */
  function onIncoming(list, polled) {
    var C = S.chat; if (!C) return;
    var have = {}, added = [], other = 0; C.msgs.forEach(function (m) { have[m.id] = m; });
    list.forEach(function (m) {
      if (have[m.id]) return;
      if (m.kind === 'system' && m.meta) {
        if (m.meta.recall && have[m.meta.recall]) { have[m.meta.recall].recalled = true; have[m.meta.recall].body = ''; }
        if (m.meta.packet && C.info && C.info.kind === 'direct') pkDone(m.meta.packet, true);   // 私聊的紅包、轉帳只有一份：有人領了就是結束了
      }
      if (m.cid) C.pend = C.pend.filter(function (p) { return p.cid !== m.cid; });
      C.msgs.push(m); have[m.id] = m; added.push(m);
      if (!isMine(m) && m.kind !== 'system') other++;
    });
    if (!added.length) return;
    C.msgs.sort(function (a, b) { return a.id - b.id; });
    var visible = top().v === 'chat' && C.dom && C.dom.list.isConnected;
    if (visible && C.atBottom) { paintList(true); markRead(); }
    else { C.fresh += other; if (visible) paintList(); }
    if (polled) botConsider(added);
  }

  // 一則訊息的畫面（同一則沒變就用上次做好的，不重建圖片）
  function msgNode(m, read) {
    var C = S.chat, key = m.id ? 'm' + m.id : 'p' + m.cid, ver = [m.state || '', read ? 1 : 0, C.nameVer, m.err || '', C.voiceOpen[key] ? 1 : 0, m.meta && m.meta.packet ? (pkDone(m.meta.packet) ? 1 : 0) : ''].join('|');
    var c = C.nodes[key]; if (c && c.ver === ver) return c.node;
    var node = buildMsg(m, read, key); C.nodes[key] = { ver: ver, node: node }; return node;
  }
  function stickerChar(id) {
    var m = /^u([0-9a-f]{2,6}(?:-[0-9a-f]{2,6}){0,7})$/i.exec(String(id || '')); if (!m) return '';
    try { return String.fromCodePoint.apply(null, m[1].split('-').map(function (h) { var n = parseInt(h, 16); if (!(n > 0x20 && n <= 0x10FFFF)) throw new Error('x'); return n; })); } catch (e) { return ''; }
  }
  function buildMsg(m, read, key) {
    var C = S.chat, meta = m.meta || {};
    if (m.kind === 'system') return el('div.lk-sys' + (meta.packet ? '.pk' : ''), { 'data-id': m.id }, el('span', { text: m.body || '' }));
    var mine = m.pending || isMine(m), bot = m.kind === 'bot', group = C.info && C.info.kind === 'group', g = bot ? C.guests[meta.key] : null;
    var name = bot ? (meta.name || '角色') : memName(m.sender), who = null, bub, kids = [];
    if (bot) who = el('div.lk-who', null, [el('b', { text: name }), el('span', { text: '角色 · 由 ' + (m.sender === S.me.id ? '你' : memName(m.sender)) + ' 帶來' })]);
    else if (group && !mine) who = el('div.lk-who', null, el('b', { text: name }));
    var k = m.kind;
    if (k === 'text' || k === 'bot') bub = el('div.lk-bub', { tabindex: '0', 'data-menu': '1', text: m.body || '' });
    else if (k === 'voice') {
      var dur = Math.max(1, Math.min(60, Number(meta.dur) || 1)), bars = el('i.lk-bars', { 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i'), el('i')]);
      bub = el('button.lk-bub.voice', { 'data-a': 'voice', 'data-menu': '1', style: '--w:' + (104 + Math.min(96, dur * 4)) + 'px', 'aria-label': '語音訊息，' + dur + ' 秒，點一下念出來並顯示文字', 'aria-expanded': C.voiceOpen[key] ? 'true' : 'false' }, [svg('play'), bars, el('span.wk-num', { text: dur + '″' })]);
      kids.push(bub); bub = null;
      if (C.voiceOpen[key]) kids.push(el('div.lk-vtext', { text: m.body || '' }));
    } else if (k === 'sticker') {
      var ch = stickerChar(meta.id), simg = L.okImg(meta.img);
      if (simg) { var si = document.createElement('img'); si.alt = meta.name ? '表情：' + meta.name : '表情'; si.src = simg; bub = el('div.lk-stk', { 'data-menu': '1', tabindex: '0' }, si); }
      else bub = el('div.lk-stk' + (ch ? '.emo' : ''), { 'data-menu': '1', tabindex: '0', role: 'img', 'aria-label': '表情' + (meta.name ? '：' + meta.name : ''), text: ch || '[表情' + (meta.name ? '：' + meta.name : '') + ']' });
    } else if (k === 'image') {
      var u = L.okImg(meta.img);
      if (u) {
        var w = Number(meta.w) || 4, h = Number(meta.h) || 3, r = Math.max(0.5, Math.min(2, w / h)), bw = r >= 1 ? 208 : Math.round(208 * r), im = document.createElement('img');
        im.alt = '圖片'; im.src = u;
        bub = el('button.lk-img', { 'data-a': 'view', 'data-menu': '1', 'aria-label': '看圖片', style: 'width:' + bw + 'px;aspect-ratio:' + r.toFixed(3) }, im);
      } else bub = el('div.lk-bub.dim', { text: '[這張圖片顯示不了]' });
    } else if (k === 'redpacket' || k === 'transfer') {
      var tr = k === 'transfer', done = meta.packet && pkDone(meta.packet), toName = tr ? (meta.to === S.me.id ? '你' : (meta.to_name || memName(meta.to))) : '';
      bub = el('button.lk-pk' + (tr ? '.tr' : '') + (done ? '.done' : ''), { 'data-a': m.pending ? 'noop' : 'packet', 'data-id': meta.packet || '', 'aria-label': (tr ? '轉帳' : '紅包') + (done ? '，已經看過' : '，點一下打開') }, [
        el('span.lk-pk-ic', { 'aria-hidden': 'true' }, svg(tr ? 'transfer' : 'packet')),
        el('span.lk-pk-tx', null, [el('b', { text: tr ? money(meta.amount) : (meta.note || '一點心意') }), el('small', { text: tr ? (mine ? '轉給 ' + (C.info && C.info.kind === 'direct' ? chatTitle() : toName) : (group ? '轉給 ' + toName : '轉帳給你')) + (meta.note ? ' · ' + meta.note : '') : (mine && !group ? (done ? '對方領取了' : '等對方領取') : done ? '已經打開' : '點一下打開') })]),
        el('span.lk-pk-ft', { text: tr ? '聯機轉帳 · 遊戲錢包' : '聯機紅包 · 遊戲錢包' })
      ]);
    } else bub = el('div.lk-bub.dim', { text: '[這個版本看不懂的訊息]' });
    if (bub) kids.push(bub);
    var st = null;
    if (m.pending && m.state === 'failed') st = el('div.lk-st.bad', null, [el('span', { text: m.err || '沒送出去' }), el('button.lk-retry', { 'data-a': 'retry-msg', 'data-cid': m.cid, text: '重試' }), el('button.lk-retry', { 'data-a': 'drop-msg', 'data-cid': m.cid, text: m.kind === 'redpacket' || m.kind === 'transfer' ? '取消並退回' : '刪除' })]);
    else if (m.pending) st = el('div.lk-st', { text: '傳送中…' });
    else if (read) st = el('div.lk-st', { text: '已讀' });
    var avn = null;
    if (!mine) {
      avn = bot ? av(name, g && g.avatar, 36) : av(name, C.mem[m.sender] && C.mem[m.sender].avatar, 36);
      if (!bot && group) { var ab = el('button.lk-avb', { 'data-a': 'member', 'data-id': m.sender, 'aria-label': name + ' 的資料' }, avn); avn = ab; }
    }
    var a = { 'data-key': key }; if (m.id) a['data-id'] = m.id; if (m.cid && m.pending) a['data-cid'] = m.cid;
    return el('div.lk-msg' + (mine ? '.me' : '') + (bot ? '.bot' : '') + (m.pending ? (m.state === 'failed' ? '.failed' : '.pending') : ''), a, [avn, el('div.lk-col', null, [who].concat(kids, [st]))]);
  }

  // ---------- 送出 ----------
  function sendText() {
    var C = S.chat; if (!C || !C.dom) return; var v = C.dom.inp.value.trim(); if (!v) return;
    C.dom.inp.value = ''; C.draft = ''; grow();
    queue('text', v, {});
  }
  function queue(kind, body, meta, o) {
    var C = S.chat; if (!C) return null;
    var p = { cid: L.clientId(), kind: kind, body: body, meta: meta || {}, at: new Date().toISOString(), sender: S.me.id, pending: true, state: 'sending', paid: (o && o.paid) || 0, room: C.id };
    C.pend.push(p); C.atBottom = true; paintList(true); deliver(p);
    return p;
  }
  function deliver(p) {
    var C = S.chat; if (!C || C.id !== p.room) return;
    p.state = 'sending'; p.err = ''; paintList();
    L.send(p.room, p.kind, p.body, p.meta, p.cid).then(function (m) {
      if (S.chat !== C) return;
      C.pend = C.pend.filter(function (x) { return x !== p; });
      onIncoming([m], false); C.atBottom = true; paintList(true); markRead();
      if (C.watcher) C.watcher.now();
      botConsider([m]);
    }, function (e) {
      if (S.chat !== C) { if (p.paid && /^LINK_/.test(e.code || '')) payTx('in', p.paid, '聯機紅包沒送出，退回'); return; }
      var final = /^LINK_/.test(e.code || '');
      if (final && p.paid) {            // 伺服器明確拒絕：錢退回這台的遊戲錢包，這一則拿掉
        C.pend = C.pend.filter(function (x) { return x !== p; }); paintList();
        payTx('in', p.paid, (p.kind === 'transfer' ? '聯機轉帳' : '聯機紅包') + '沒送出，退回').then(function () { toast((e.message || '沒送出去') + '，錢已經退回錢包'); }, function () { toast(e.message || '沒送出去'); });
        return;
      }
      p.state = 'failed'; p.err = final ? (e.message || '沒送出去') : '沒送出去（網路）'; p.final = final; paintList();
    });
  }
  function pendBy(cid) { var C = S.chat; return C ? C.pend.filter(function (x) { return x.cid === cid; })[0] : null; }
  function dropPend(p) {
    var C = S.chat; if (!C || !p) return;
    C.pend = C.pend.filter(function (x) { return x !== p; }); paintList();
    if (p.paid) payTx('in', p.paid, (p.kind === 'transfer' ? '聯機轉帳' : '聯機紅包') + '取消，退回').then(function () { toast('取消了，錢已經退回錢包'); }, fail);
  }
  function sendImage(file) {
    var C = S.chat; if (!C) return;
    toast('處理圖片中…');
    return L.compress(file).then(function (r) { if (S.chat === C) queue('image', '', { img: r.img, w: r.w, h: r.h }); });
  }

  // ---------- 輸入列下面的面板：更多功能、表情 ----------
  var EMO = '😀 😄 😆 🤣 😊 😉 😍 🥰 😘 😋 😎 🤔 😳 🥺 😭 😤 😡 😴 🤗 🙄 😅 😇 🤤 😱 👍 👏 🙏 💪 👌 ✌️ 🤝 👀 ❤️ 💔 ✨ 🔥 🎉 🌙 ☕ 🍀'.split(' ');
  var BIG = [['u1f44b', '嗨'], ['u1f602', '笑哭'], ['u1f97a', '拜託'], ['u1f62d', '大哭'], ['u1f621', '生氣'], ['u1f634', '想睡'], ['u1f60e', '酷'], ['u1f917', '抱抱'], ['u2764-fe0f', '愛心'], ['u1f44d', '讚'], ['u1f389', '恭喜'], ['u1f319', '晚安']];
  var stkLib = null;
  function setPanel(p) {
    var C = S.chat; if (!C || !C.dom) return;
    if (C.panel === p) p = '';
    C.panel = p; var box = clear(C.dom.panel); box.hidden = !p;
    Array.prototype.forEach.call(C.dom.comp.querySelectorAll('[data-p]'), function (b) { b.setAttribute('aria-expanded', b.getAttribute('data-p') === p ? 'true' : 'false'); });
    if (p === 'plus') {
      add(box, el('div.lk-grid', null, [['photo', '圖片', 'pick-img'], ['mic', '語音', 'voice-new'], ['packet', '紅包', 'packet-new'], ['transfer', '轉帳', 'transfer-new'], ['spark', '帶角色', 'guest-new']].map(function (x) {
        return el('button.lk-tool', { 'data-a': x[2] }, [el('span', { 'aria-hidden': 'true' }, svg(x[0])), el('b', { text: x[1] })]);
      })));
    } else if (p === 'stk') {
      var tab = C.stkTab || 'emo';
      add(box, el('div.wk-seg.lk-stkseg', { role: 'tablist', 'aria-label': '表情', 'data-wk-capsule': 'lk-stk' }, [el('button', { role: 'tab', 'data-a': 'stktab', 'data-t': 'emo', 'aria-selected': tab === 'emo' ? 'true' : 'false', text: '小表情' }), el('button', { role: 'tab', 'data-a': 'stktab', 'data-t': 'big', 'aria-selected': tab === 'big' ? 'true' : 'false', text: '表情包' })]));
      if (tab === 'emo') add(box, el('div.lk-emos', null, EMO.map(function (e) { return el('button', { 'data-a': 'emo', 'data-e': e, 'aria-label': '表情 ' + e, text: e }); })));
      else {
        var grid = el('div.lk-stks', null, BIG.map(function (b) { return el('button.emo', { 'data-a': 'stk-big', 'data-id': b[0], 'data-n': b[1], 'aria-label': '傳表情：' + b[1], text: stickerChar(b[0]) }); }));
        add(box, grid);
        var fill = function () { (stkLib || []).forEach(function (s, i) { var b = el('button', { 'data-a': 'stk-lib', 'data-i': String(i), 'aria-label': '傳表情：' + (s.name || '我的表情') }); var im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.src = s.url; b.appendChild(im); grid.appendChild(b); }); };
        if (stkLib) fill(); else api('/api/sticker-lib').then(function (d) { var off = (d && d.off) || {}; stkLib = ((d && d.stickers) || []).filter(function (s) { return s && s.url && /^(\/|data:image\/|https?:|[\w.-]+\/)/.test(s.url) && !off[s.id]; }).slice(0, 60); if (S.chat === C && C.panel === 'stk' && (C.stkTab || 'emo') === 'big' && grid.isConnected) fill(); }, function () { stkLib = []; });
      }
    }
    if (C.atBottom) C.dom.list.scrollTop = C.dom.list.scrollHeight;
  }
  function voiceSheet() {
    var ta = el('textarea.wk-input.lk-area', { id: 'lk-vt', maxlength: 300, rows: 3, placeholder: '想說的話', 'aria-label': '想說的話' });
    sheetFns.ok = function () { var v = ta.value.trim(); if (!v) { toast('先打想說的話'); return; } closeSheet(); setPanel(''); queue('voice', v, { dur: Math.max(1, Math.min(60, Math.ceil(chars(v).length / 4))) }); };
    openSheet('語音訊息', [ta, el('p.lk-fine', { text: '聯機的語音是把這段字交給對方的裝置念出來，不是錄你的聲音；對方點一下語音條就會聽到，也能看到文字。' }), el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', text: '送出語音' }))], { focus: '#lk-vt' });
  }
  var speaking = null;
  function stopSpeak() { try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ } speaking = null; }
  function speak(key, text) {
    if (speaking === key) { stopSpeak(); return; }
    stopSpeak();
    try {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
      var u = new window.SpeechSynthesisUtterance(String(text || '').slice(0, 300)); u.lang = /[぀-ヿ]/.test(text) ? 'ja-JP' : /[一-鿿]/.test(text) ? 'zh-TW' : 'en-US';
      u.onend = u.onerror = function () { if (speaking === key) speaking = null; };
      speaking = key; window.speechSynthesis.speak(u);
    } catch (e) { speaking = null; }
  }

  // ---------- 紅包、轉帳 ----------
  function packetSheet(kind) {
    var C = S.chat; if (!C || !C.info) return;
    var tr = kind === 'transfer', group = C.info.kind === 'group', others = (C.info.members || []).filter(function (m) { return !m.me; }), to = tr && group ? (others[0] && others[0].id) : null, mode = 'luck';
    var amt = el('input.wk-input.wk-num', { id: 'lk-amt', type: 'text', inputmode: 'decimal', maxlength: 9, placeholder: '0', 'aria-label': tr ? '轉帳金額' : (group ? '紅包總金額' : '紅包金額'), autocomplete: 'off' });
    var cnt = !tr && group ? el('input.wk-input.wk-num', { id: 'lk-cnt', type: 'text', inputmode: 'numeric', maxlength: 2, 'aria-label': '紅包個數', autocomplete: 'off' }) : null; if (cnt) cnt.value = String(Math.min(others.length + 1, 5));
    var note = el('input.wk-input', { id: 'lk-pnote', type: 'text', maxlength: 40, placeholder: tr ? '說明（可以不填）' : '一點心意', 'aria-label': tr ? '轉帳說明' : '紅包上的話', autocomplete: 'off' });
    var bal = el('p.lk-bal', { id: 'lk-bal', 'aria-live': 'polite', text: '讀取遊戲錢包…' });
    var okb = el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', text: tr ? '轉帳' : '塞進紅包' });
    payLoad().then(function (p) { bal.textContent = '遊戲錢包餘額 ' + sym() + ' ' + num(p.balance); }, function () { bal.textContent = '讀不到遊戲錢包，先從主畫面打開一次「錢包」。'; });
    var toRow = null;
    if (tr && group) {
      toRow = el('div.lk-list.pick.short', { role: 'radiogroup', 'aria-label': '收款人' }, others.map(function (m) { var nm = m.remark || m.nick || m.nickname; return el('button.lk-row', { 'data-a': 'sheet-fn', 'data-f': 'to', 'data-id': m.id, role: 'radio', 'aria-checked': m.id === to ? 'true' : 'false' }, [av(nm, m.avatar, 36), el('span.lk-tx', null, el('b', { text: nm })), el('i.lk-ck', { 'aria-hidden': 'true' }, svg('check'))]); }));
      sheetFns.to = function (b) { to = b.getAttribute('data-id'); Array.prototype.forEach.call(toRow.querySelectorAll('[aria-checked]'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); };
    }
    var modeSeg = cnt ? el('div.wk-seg', { role: 'radiogroup', 'aria-label': '怎麼分', 'data-wk-capsule': 'lk-mode' }, [el('button', { role: 'radio', 'data-a': 'sheet-fn', 'data-f': 'mode', 'data-m': 'luck', 'aria-checked': 'true', text: '拼手氣' }), el('button', { role: 'radio', 'data-a': 'sheet-fn', 'data-f': 'mode', 'data-m': 'even', 'aria-checked': 'false', text: '平分' })]) : null;
    sheetFns.mode = function (b) { mode = b.getAttribute('data-m'); Array.prototype.forEach.call(modeSeg.children, function (x) { if (x.hasAttribute('data-m')) x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); };
    sheetFns.ok = function (b) {
      var v = Math.round(parseFloat(String(amt.value).replace(/[,，\s]/g, '')) * 10), n = cnt ? parseInt(cnt.value, 10) : 1;
      if (!(v >= 1) || v > 2000000) { toast('金額要在 0.1 到 200,000 之間'); return; }
      if (cnt && (!(n >= 1) || n > (C.info.members || []).length)) { toast('個數要在 1 到 ' + (C.info.members || []).length + ' 之間'); return; }
      if (v < n) { toast('金額太少，每個紅包至少 0.1'); return; }
      if (tr && group && !to) { toast('選一位收款人'); return; }
      var meta = { amount: v, note: note.value.trim() }; if (!tr) { meta.count = n; meta.mode = mode; } else if (group) meta.to = to;
      // 先在這台的遊戲錢包扣款，再送出；送不出去（伺服器拒絕）就退回
      run(b, payTx('out', v, (tr ? '聯機轉帳 · ' : '聯機紅包 · ') + chatTitle())).then(function () { closeSheet(); setPanel(''); queue(kind, '', meta, { paid: v }); }, function (e) { if (!e || !e.quiet) fail(e); });
    };
    openSheet(tr ? '轉帳' : '發紅包', [
      toRow ? el('label.lk-lab', { text: '轉給誰' }) : null, toRow,
      el('label.lk-lab', { for: 'lk-amt', text: tr ? '金額' : (group ? '總金額' : '金額') }), el('div.lk-amt', null, [el('span', { 'aria-hidden': 'true', text: sym() }), amt]),
      cnt ? el('div.lk-two', null, [el('div', null, [el('label.lk-lab', { for: 'lk-cnt', text: '個數' }), cnt]), el('div', null, [el('span.lk-lab', { text: '怎麼分' }), modeSeg])]) : null,
      el('label.lk-lab', { for: 'lk-pnote', text: tr ? '說明' : '紅包上的話' }), note, bal,
      el('p.lk-fine', { text: '用的是遊戲錢包裡的模擬資產，不是真的錢，也不是虹幣。24 小時沒被領完的會退回給你。' }),
      el('div.lk-acts.one', null, okb)
    ], { focus: '#lk-amt', cls: 'tall' });
  }
  function openPacket(id) {
    var C = S.chat; if (!C || !id) return;
    var box = el('div.lk-pkd', null, el('p.lk-loading', { role: 'status', text: '打開中…' }));
    openSheet('紅包', box);
    var paint = function (pk, got) {
      if (!sheet.contains(box)) return;
      var tr = pk.kind === 'transfer', mine = pk.sender === S.me.id, direct = C.info && C.info.kind === 'direct', left = pk.count - pk.claimed, can = !pk.expired && left > 0 && pk.mine == null && (tr ? pk.to === S.me.id : !(direct && mine));
      sheet.querySelector('#lksh-t').textContent = tr ? '轉帳' : '紅包';
      clear(box);
      add(box, [
        el('p.lk-pkd-from', { text: (mine ? '你' : pk.sender_name) + (tr ? ' 的轉帳' : ' 的紅包') }),
        pk.note ? el('p.lk-pkd-note', { text: pk.note }) : null,
        pk.mine != null ? el('p.lk-pkd-amt.wk-num', null, [el('small', { text: tr ? '你收下了' : '你領到' }), money(pk.mine)]) : (tr || mine ? el('p.lk-pkd-amt.wk-num', null, [el('small', { text: tr ? '金額' : '總金額' }), money(pk.amount)]) : null),
        got ? el('p.lk-ok', { text: '已經存進這台裝置的遊戲錢包。' }) : null,
        can ? el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'claim', text: tr ? '收下' : '開紅包' })) : null,
        !can && pk.mine == null ? el('p.lk-fine.center', { text: pk.expired ? '超過 24 小時了，沒領的已經退回給發的人。' : left <= 0 ? '手慢了，已經被領完。' : tr ? (mine ? '等對方收下。' : '這筆轉帳不是給你的。') : '等對方領取。' }) : null,
        el('h3.lk-h', null, [tr ? '收款' : '領取記錄', el('small', { text: tr ? '' : pk.claimed + ' / ' + pk.count + ' 個 · ' + money(pk.claimed_amount) + ' / ' + money(pk.amount) })]),
        el('div.lk-list', null, (pk.claims || []).length ? pk.claims.map(function (c) { return el('div.lk-row.kv', null, [el('span.lk-tx', null, [el('b', { text: c.id === S.me.id ? '你' : c.name }), el('small.wk-num', { text: ago(c.at) })]), el('span.lk-val.wk-num', { text: money(c.amount) })]); }) : el('p.lk-none', { text: '還沒有人領。' })),
        el('p.lk-fine', { text: '遊戲錢包是模擬資產，不是真的錢。' })
      ]);
      if (pk.mine != null || pk.expired || left <= 0 || (tr && pk.to !== S.me.id && !mine)) { pkDone(pk.id, true); paintList(); }
    };
    sheetFns.claim = function (b) {
      run(b, L.claim(id)).then(function (r) {
        pkDone(id, true);
        // fresh＝這一次才領到：這台的遊戲錢包入帳（同一包伺服器只會說一次 fresh）
        var p = r.fresh && r.amount > 0 ? payTx('in', r.amount, (r.packet.kind === 'transfer' ? '聯機轉帳 · ' : '聯機紅包 · ') + r.packet.sender_name) : Promise.resolve();
        return p.then(function () { paint(r.packet, r.fresh); paintList(); if (C.watcher) C.watcher.now(); }, function (e) { paint(r.packet, false); toast('領到了，但存進錢包時出錯：' + ((e && e.message) || '')); });
      }, function (e) { if (e && e.quiet) return; fail(e); L.packet(id).then(function (pk) { paint(pk); }, function () { /* 略過 */ }); });
    };
    L.packet(id).then(function (pk) { paint(pk); }, function (e) { fail(e); closeSheet(); });
  }

  // ---------- 帶角色進來 ----------
  function guestNew() {
    var C = S.chat; if (!C || !C.info) return;
    var box = el('div.lk-list.pick', { role: 'radiogroup', 'aria-label': '選一個角色' }, el('p.lk-loading', { role: 'status', text: '讀取角色…' })), pick = null, every = C.info.kind === 'direct';
    var swb = el('button.wk-switch', { 'data-a': 'sheet-fn', 'data-f': 'every', role: 'switch', 'aria-checked': every ? 'true' : 'false', 'aria-label': '每句都回' });
    var okb = el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', 'aria-disabled': 'true', text: '帶 TA 進來' });
    sheetFns.every = function () { every = !every; swb.setAttribute('aria-checked', every ? 'true' : 'false'); };
    sheetFns.tog = function (b) { pick = b.getAttribute('data-id'); Array.prototype.forEach.call(box.querySelectorAll('[aria-checked]'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); okb.removeAttribute('aria-disabled'); };
    var list = [];
    sheetFns.ok = function (b) {
      var c = list.filter(function (x) { return String(x.id) === pick; })[0]; if (!c) return;
      var key = 'g' + Math.random().toString(36).slice(2, 12);
      run(b, L.avatarFrom(c.avatar, 90 * 1024).catch(function () { return ''; }).then(function (a) { return L.guestSet(C.id, String(c.name).slice(0, 24), a || null, key); })).then(function () {
        var st = guestStore(); st[C.id] = { key: key, charId: c.id, name: c.name, every: every }; guestStore(st);
        closeSheet(); setPanel(''); toast(c.name + ' 進來了'); C.botDone = C.msgs.length ? C.msgs[C.msgs.length - 1].id : 0;
        return refreshInfo();
      }, function (e) { if (!e || !e.quiet) fail(e); });
    };
    openSheet('帶角色進來', [
      el('p.lk-p', { text: '選一個你自己的角色，讓 TA 以客人的身分進這個聊天室，大家都能跟 TA 說話。' }), box,
      el('div.lk-list', null, el('div.lk-row.kv', null, [el('span.lk-tx', null, [el('b', { text: '每句都回' }), el('small', { text: '關著的時候，有人叫 TA 的名字才回' })]), swb])),
      el('p.lk-fine', { text: 'TA 用的是你這台裝置上設定的 AI，所以只有你開著這個聊天室時才會回話；你離開，TA 就安靜。會傳到伺服器的只有 TA 的名字、頭像和說出來的話，人設和你們私下的聊天都留在這台裝置。在這裡 TA 說的內容一律是全年齡的。' }),
      el('div.lk-acts.one', null, okb)
    ], { cls: 'tall' });
    api('/api/characters').then(function (arr) {
      list = (Array.isArray(arr) ? arr : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc' && !(c.data && (c.data.sandbox || c.data.blocked)); });
      clear(box);
      if (!list.length) { add(box, el('p.lk-none', { text: '你還沒有角色。先到聊天裡新增一個角色。' })); return; }
      list.forEach(function (c) { add(box, el('button.lk-row', { 'data-a': 'sheet-fn', 'data-f': 'tog', 'data-id': String(c.id), role: 'radio', 'aria-checked': 'false' }, [av(c.name, c.avatar, 40, true), el('span.lk-tx', null, el('b', { text: c.name })), el('i.lk-ck', { 'aria-hidden': 'true' }, svg('check'))])); });
    }, function (e) { clear(box); add(box, el('p.lk-none', { text: (e && e.message) || '讀不到角色' })); });
  }
  function guestSheet(key) {
    var C = S.chat; if (!C || !C.info) return; var g = C.guests[key]; if (!g) return;
    var isOwner = C.info.me && C.info.me.owner, kids = [el('div.lk-who-card', null, [av(g.name, g.avatar, 56), el('span.lk-tx', null, [el('b', { text: g.name }), el('small', { text: g.mine ? '你帶來的角色' : '由 ' + memName(g.owner) + ' 帶來的角色' })])])];
    if (g.mine) {
      var cfg = C.guestCfg;
      if (cfg) {
        var swb = el('button.wk-switch', { 'data-a': 'sheet-fn', 'data-f': 'every', role: 'switch', 'aria-checked': cfg.every ? 'true' : 'false', 'aria-label': '每句都回' });
        sheetFns.every = function () { cfg.every = !cfg.every; swb.setAttribute('aria-checked', cfg.every ? 'true' : 'false'); var st = guestStore(); st[C.id] = cfg; guestStore(st); paintHead(); };
        kids.push(el('div.lk-list', null, el('div.lk-row.kv', null, [el('span.lk-tx', null, [el('b', { text: '每句都回' }), el('small', { text: '關著的時候，有人叫「' + g.name + '」才回' })]), swb])));
        kids.push(el('p.lk-fine', { text: 'TA 只在你開著這個聊天室時回話，兩次回話至少隔 8 秒，不會接其他角色的話。人設留在這台裝置，傳出去的只有名字、頭像和 TA 說的話。' }));
      } else kids.push(el('p.lk-fine', { text: '這個角色是在別的裝置（或清過資料之前）帶進來的，這台裝置不知道 TA 是誰，所以不會回話。要 TA 說話，先請 TA 離開，再重新帶一次。' }));
    } else kids.push(el('p.lk-fine', { text: memName(g.owner) + ' 開著這個聊天室時，叫「' + g.name + '」的名字 TA 才會回；對方不在線上，TA 就不會說話。' }));
    if (g.mine || isOwner) {
      sheetFns.out = function (b) { run(b, L.guestRemove(C.id, g.mine ? null : g.owner)).then(function () { if (g.mine) { var st = guestStore(); delete st[C.id]; guestStore(st); } closeSheet(); toast(g.name + ' 離開了'); return refreshInfo(); }, function (e) { if (!e || !e.quiet) fail(e); }); };
      kids.push(el('div.lk-acts.one', null, el('button.wk-btn-ghost', { 'data-a': 'sheet-fn', 'data-f': 'out', text: '請 TA 離開' })));
    }
    openSheet('聊天室裡的角色', kids);
  }
  function lineOf(m) {
    var meta = m.meta || {}, t = m.kind === 'image' ? '[傳了一張圖片]' : m.kind === 'sticker' ? '[表情' + (meta.name ? '：' + meta.name : '') + ']' : (m.body || '');
    if (m.kind === 'bot') return { who: meta.name || '角色', text: t, bot: true };
    return { who: m.sender === S.me.id ? (S.me.nickname || '我') : memName(m.sender), text: t, me: m.sender === S.me.id };
  }
  /** 有新的真人訊息：我帶來的角色要不要接話 */
  function botConsider(added) {
    var C = S.chat; if (!C || !C.guestMine || !C.guestCfg) return;
    var g = C.guestMine, cfg = C.guestCfg, hit = null;
    added.forEach(function (m) {
      if (!HUMAN[m.kind] || m.recalled || m.id <= C.botDone) return;          // 角色（bot）和系統訊息永遠不觸發
      var t = String(m.body || '');
      if (cfg.every || (m.kind !== 'image' && m.kind !== 'sticker' && t.toLowerCase().indexOf(String(g.name).toLowerCase()) >= 0)) hit = m;
    });
    if (!hit) return;
    C.botWant = hit.id;
    botSoon();
  }
  function botSoon() {
    var C = S.chat; if (!C || C.botBusy || !C.botWant) return;
    var wait = Math.max(600, C.botAt + 8000 - Date.now());
    clearTimeout(C.botT); C.botT = setTimeout(function () { botSpeak(C); }, wait);
  }
  function botSpeak(C) {
    if (S.chat !== C || C.botBusy || !C.botWant || !C.guestMine || !C.guestCfg) return;
    if (C.botWant <= C.botDone) { C.botWant = 0; return; }
    var cfg = C.guestCfg, want = C.botWant, lines = C.msgs.filter(function (m) { return !m.recalled && (HUMAN[m.kind] || m.kind === 'bot'); }).slice(-20).map(lineOf);
    C.botBusy = true; C.botWant = 0; C.botDone = Math.max(C.botDone, want, C.msgs.length ? C.msgs[C.msgs.length - 1].id : 0);   // 一批最多回一次：這之前的都算回過了
    api('/api/link/reply', { body: { characterId: cfg.charId, room: chatTitle(), owner: S.me.nickname, lines: lines } }).then(function (r) {
      if (S.chat !== C || !C.guestMine || !C.guestCfg) return;
      if (!r || !r.text) { if (r && r.mock && !C.botTold) { C.botTold = true; toast('還沒設定 AI，' + C.guestMine.name + ' 沒辦法回話'); } return; }
      C.botAt = Date.now();
      return L.send(C.id, 'bot', String(r.text).slice(0, 2000), {}, L.clientId()).then(function (m) { if (S.chat !== C) return; onIncoming([m], false); if (C.atBottom) paintList(true); });
    }).catch(function (e) {
      if (S.chat !== C) return;
      if (e && /找不到這個角色|拉黑/.test(e.message || '') && !C.botTold) { C.botTold = true; toast(C.guestMine.name + ' 沒辦法回話：' + e.message); }
    }).then(function () { C.botBusy = false; if (S.chat === C && C.botWant) botSoon(); });
  }

  // ---------- 訊息的選單、看圖 ----------
  function msgMenu(node) {
    var C = S.chat; if (!C) return; var row = node.closest('.lk-msg'); if (!row) return;
    var id = Number(row.getAttribute('data-id')) || 0, cid = row.getAttribute('data-cid'), m = id ? C.msgs.filter(function (x) { return x.id === id; })[0] : pendBy(cid); if (!m) return;
    var kids = [], text = m.kind === 'text' || m.kind === 'voice' || m.kind === 'bot' ? (m.body || '') : '';
    if (text) { sheetFns.copy = function () { closeSheet(); copyText(text); }; kids.push(kv('複製', null, 'sheet-fn', { 'data-f': 'copy' }, { plain: true })); }
    if (!m.pending && isMine(m) && m.kind !== 'redpacket' && m.kind !== 'transfer') {
      var fresh = Date.now() - (+new Date(m.at)) < 120000;
      sheetFns.recall = function (b) { run(b, L.recall(m.id)).then(function () { m.recalled = true; closeSheet(); paintList(); if (C.watcher) C.watcher.now(); }, function (e) { if (!e || !e.quiet) fail(e); }); };
      kids.push(fresh ? kv('撤回', null, 'sheet-fn', { 'data-f': 'recall' }, { plain: true }) : el('div.lk-row.kv.off', null, [el('span.lk-tx', null, el('b', { text: '撤回' })), el('span.lk-val', { text: '超過 2 分鐘，不能撤回了' })]));
    }
    if (!kids.length) return;
    openSheet('訊息', el('div.lk-list', null, kids));
  }
  function openViewer(src) {
    var u = L.okImg(src); if (!u) return;
    clear(viewer); var im = document.createElement('img'); im.alt = '圖片'; im.src = u;
    add(viewer, [im, iconBtn('x', 'viewer-close', '關閉')]); viewer.hidden = false;
    try { viewer.querySelector('button').focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function closeViewer() { if (viewer.hidden) return false; viewer.hidden = true; clear(viewer); return true; }

  // ---------- 聊天資訊（私聊／群） ----------
  function vInfo() {
    var C = S.chat, i = C && C.info; if (!i) { back(); return; }
    var body = el('div.lk-body'), hasBg = !!L.okImg(bgStore()[C.id]);
    add(main, [topbar(i.kind === 'group' ? '群聊資訊' : '聊天資訊'), body]);
    if (i.kind === 'direct') {
      var p = i.peer || {}, nm = p.remark || p.nickname || '聯機好友';
      add(body, [
        el('div.lk-who-card.big', null, [av(nm, p.avatar, 60), el('span.lk-tx', null, [el('b', { text: nm }), el('small', { text: p.remark ? '暱稱：' + p.nickname : '聯機好友' })])]),
        el('div.lk-list', null, [rowBtn('people', '發起群聊', '拉 TA 和其他好友一起聊', 'group-with'), kv('備註', p.remark || '沒有', 'remark'), kv('查找聊天記錄', null, 'search')]),
        el('div.lk-list', null, [sw('消息免打擾', '有新訊息時不算進入口的數字', i.me.muted, 'tg-mute'), sw('置頂聊天', '', i.me.pinned, 'tg-pin')]),
        el('div.lk-list', null, [kv('設置當前聊天背景', hasBg ? '已設定' : '', 'bg-set'), hasBg ? kv('恢復默認背景', null, 'bg-clear', null, { plain: true }) : null]),
        el('div.lk-list', null, [kv('清空聊天記錄', null, 'clear', null, { danger: true, plain: true }), kv('封鎖', null, 'block-peer', null, { danger: true, plain: true }), kv('刪除聯機好友', null, 'del-peer', null, { danger: true, plain: true })]),
        el('p.lk-fine.center', { text: '清空只清你這邊看到的記錄，對方那邊不變。' })
      ]);
      return;
    }
    var own = i.me.owner, t = top(), ms = i.members || [], ownerM = ms.filter(function (m) { return m.owner; })[0];
    add(body, [
      el('section.lk-members', { 'aria-label': '群成員' }, [
        el('div.lk-mgrid', null, ms.map(function (m) {
          var nm = m.me ? (m.nick || m.nickname) : (m.remark || m.nick || m.nickname);
          return el('button.lk-mem', { 'data-a': t.rm && !m.me ? 'kick' : 'member', 'data-id': m.id, 'aria-label': (t.rm && !m.me ? '移出 ' : '') + nm + (m.owner ? '，群主' : '') }, [av(nm, m.avatar, 48), m.owner ? el('i.lk-crown', { 'aria-hidden': 'true' }, svg('crown')) : null, t.rm && !m.me ? el('i.lk-kick', { 'aria-hidden': 'true' }, svg('minus')) : null, el('span', { text: m.me ? nm + '（我）' : nm })]);
        }).concat([
          el('button.lk-mem.act', { 'data-a': 'invite' }, [el('span.lk-av.grp', { style: '--d:48px', 'aria-hidden': 'true' }, svg('plus')), el('span', { text: '邀請' })]),
          own && ms.length > 1 ? el('button.lk-mem.act', { 'data-a': 'rm-mode', 'aria-pressed': t.rm ? 'true' : 'false' }, [el('span.lk-av.grp', { style: '--d:48px', 'aria-hidden': 'true' }, svg(t.rm ? 'check' : 'minus')), el('span', { text: t.rm ? '完成' : '移出' })]) : null
        ])),
        t.rm ? el('p.lk-fine.center', { text: '點要移出的成員。' }) : null
      ]),
      el('div.lk-list', null, [
        own ? kv('群聊名稱', i.name, 'g-name') : kv('群聊名稱', i.name),
        own ? el('button.lk-row.kv', { 'data-a': 'g-avatar' }, [el('span.lk-tx', null, el('b', { text: '群頭像' })), groupAv(i, 32), svg('chev')]) : null,
        kv('群公告', i.notice ? chars(i.notice).slice(0, 14).join('') + (chars(i.notice).length > 14 ? '…' : '') : '沒有', own ? 'g-notice' : 'notice'),
        kv('我在本群的暱稱', i.me.nick || '沒有', 'g-nick'),
        own ? kv('群主', '我 · 轉讓', 'g-owner') : kv('群主', ownerM ? (ownerM.remark || ownerM.nick || ownerM.nickname) : '')
      ]),
      el('div.lk-list', null, [kv('查找聊天記錄', null, 'search'), sw('消息免打擾', '有新訊息時不算進入口的數字', i.me.muted, 'tg-mute'), sw('置頂聊天', '', i.me.pinned, 'tg-pin')]),
      el('div.lk-list', null, [kv('設置當前聊天背景', hasBg ? '已設定' : '', 'bg-set'), hasBg ? kv('恢復默認背景', null, 'bg-clear', null, { plain: true }) : null]),
      el('div.lk-list', null, [kv('清空聊天記錄', null, 'clear', null, { danger: true, plain: true }), kv('退出群聊', null, 'leave', null, { danger: true, plain: true })]),
      el('p.lk-fine.center', { text: '清空只清你這邊看到的記錄。群主退出時，最早進群的人會成為新的群主。' })
    ]);
  }
  function patchRoom(patch, msg) { var C = S.chat; return L.updateRoom(C.id, patch).then(function () { if (msg) toast(msg); if (S.listW) S.listW.now(); return refreshInfo(); }); }
  function memberSheet(id) {
    var C = S.chat, m = C && C.mem[id]; if (!m) { toast('這位成員已經不在群裡'); return; }
    var nm = m.me ? (m.nick || m.nickname) : (m.remark || m.nick || m.nickname), kids = [el('div.lk-who-card', null, [av(nm, m.avatar, 56), el('span.lk-tx', null, [el('b', { text: nm }), el('small', { text: (m.owner ? '群主 · ' : '') + '暱稱：' + m.nickname + (m.friend ? ' · 聯機好友' : '') })])])];
    if (m.me) kids.push(el('p.lk-fine', { text: '這是你自己。' }));
    else {
      var rows = [];
      if (m.friend) { sheetFns.chat = function (b) { run(b, L.direct(m.id)).then(function (rid) { closeSheet(); openRoom(rid); }, function (e) { if (!e || !e.quiet) fail(e); }); }; kids.push(el('div.lk-acts.one', null, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'chat', text: '傳訊息' }))); }
      else kids.push(el('p.lk-fine', { text: '你們還不是聯機好友。要私下聊，請對方把好友碼給你。' }));
      if (m.blocked) { sheetFns.unb = function (b) { run(b, L.unblock(m.id)).then(function () { closeSheet(); toast('解除封鎖了'); return refreshInfo(); }, function (e) { if (!e || !e.quiet) fail(e); }); }; rows.push(kv('解除封鎖', null, 'sheet-fn', { 'data-f': 'unb' }, { plain: true })); }
      else { sheetFns.blk = function () { blockInGroup(m.id, nm); }; rows.push(kv('封鎖', null, 'sheet-fn', { 'data-f': 'blk' }, { danger: true, plain: true })); }
      if (C.info.me.owner) { sheetFns.kick = function () { kick(m.id, nm); }; rows.push(kv('移出群聊', null, 'sheet-fn', { 'data-f': 'kick' }, { danger: true, plain: true })); }
      kids.push(el('div.lk-list', null, rows));
    }
    openSheet(nm, kids);
  }
  function blockInGroup(id, name) {
    confirmSheet('封鎖', '封鎖「' + name + '」之後，TA 在群裡說的話你看不到，也不能私下傳訊息給你。', '封鎖', true, function () { return L.block(id).then(function () { toast('已封鎖'); loadFriends(); var C = S.chat; if (C) { C.msgs = C.msgs.filter(function (m) { return m.sender !== id || m.kind === 'system'; }); } return refreshInfo(); }); });
  }
  function kick(id, name) {
    confirmSheet('移出群聊', '把「' + name + '」移出這個群？TA 帶來的角色也會一起離開。', '移出', true, function () { return L.remove(S.chat.id, id).then(function () { toast('已移出'); return refreshInfo(); }); });
  }

  // ---------- 查找聊天記錄（只找這台拿得到的最近 500 則） ----------
  function vSearch(t) {
    var C = S.chat; if (!C) { back(); return; }
    var inp = el('input.wk-input', { id: 'lk-q', type: 'search', maxlength: 40, placeholder: '找聊天記錄裡的字', 'aria-label': '查找聊天記錄', autocomplete: 'off', enterkeyhint: 'search' }), out = el('div', { id: 'lk-sr', 'aria-live': 'polite' });
    inp.value = t.q || '';
    add(main, [topbar('查找聊天記錄'), el('div.lk-body', null, [el('div.lk-searchbar', null, [el('span', { 'aria-hidden': 'true' }, svg('search')), inp]), out, el('p.lk-fine.center', { text: '只找最近 500 則文字、語音和角色說的話。' })])]);
    var pool = null, loading = null;
    function load() {
      if (pool) return Promise.resolve(pool);
      if (loading) return loading;
      var acc = C.msgs.slice(), step = function (n) {
        if (n <= 0 || !acc.length || acc.length >= 500 || !C.more) return Promise.resolve();
        return L.messages(C.id, { before: acc[0].id, limit: 100 }).then(function (r) { acc = (r.messages || []).concat(acc); C.more = !!r.more; return (r.messages || []).length ? step(n - 1) : null; });
      };
      loading = step(5).then(function () { C.msgs = acc; pool = acc; return acc; });
      return loading;
    }
    function paint() {
      var q = inp.value.trim().toLowerCase(); t.q = inp.value;
      clear(out); if (!q) return;
      add(out, el('p.lk-loading', { role: 'status', text: '查找中…' }));
      load().then(function (all) {
        if (inp.value.trim().toLowerCase() !== q || !out.isConnected) return;
        var hit = all.filter(function (m) { return !m.recalled && (m.kind === 'text' || m.kind === 'voice' || m.kind === 'bot') && String(m.body || '').toLowerCase().indexOf(q) >= 0; }).slice(-60).reverse();
        clear(out);
        if (!hit.length) { add(out, el('p.lk-none', { text: '找不到「' + inp.value.trim() + '」。' })); return; }
        add(out, el('div.lk-list', null, hit.map(function (m) {
          var nm = m.kind === 'bot' ? ((m.meta && m.meta.name) || '角色') : (isMine(m) ? '我' : memName(m.sender));
          return el('button.lk-row', { 'data-a': 'jump', 'data-id': m.id }, [el('span.lk-tx', null, [el('b', null, [el('span', { text: nm }), el('time.wk-num', { text: ago(m.at) })]), el('small', { text: m.body })])]);
        })));
      }, function (e) { clear(out); add(out, el('p.lk-none', { text: (e && e.message) || '查找失敗' })); });
    }
    var dT = 0; inp.addEventListener('input', function () { clearTimeout(dT); dT = setTimeout(paint, 220); });
    if (t.q) paint();
    setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
  }
  function jumpTo(id) {
    while (top().v !== 'chat' && S.nav.length > 1) S.nav.pop();
    render();
    var C = S.chat, n = C && C.dom && C.dom.list.querySelector('[data-id="' + id + '"]');
    if (n) { C.atBottom = false; n.scrollIntoView({ block: 'center' }); n.classList.add('hi'); setTimeout(function () { n.classList.remove('hi'); }, 1800); }
  }

  // ---------- 點擊 ----------
  var ACT = {
    back: function () { if (!closeTop()) { if (W && W.back) W.back(); else history.back(); } },
    'sheet-close': function () { closeSheet(); },
    'sheet-fn': function (b) { var f = sheetFns[b.getAttribute('data-f')]; if (f) f(b); },
    'viewer-close': function () { closeViewer(); },
    noop: function () {},
    retry: function (b) { run(b, boot(true)).catch(function () {}); },
    account: function (b) { if (W && W.go) W.go('Account', b); },
    tab: function (b) { S.tab = b.getAttribute('data-t'); ls('warmth.link.tab', S.tab); Array.prototype.forEach.call(b.parentNode.querySelectorAll('[role="tab"]'), function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); paintHome(true); },
    menu: function () {
      sheetFns.a = function () { addSheet(); }; sheetFns.g = function () { newGroup(); }; sheetFns.c = function () { closeSheet(); S.tab = 'friends'; ls('warmth.link.tab', S.tab); render(); };
      openSheet('新增', el('div.lk-list', null, [rowBtn('addp', '添加聯機好友', '輸入朋友的 8 碼好友碼', 'sheet-fn', { 'data-f': 'a' }), rowBtn('people', '發起聯機群聊', '選幾位好友，一起聊', 'sheet-fn', { 'data-f': 'g' }), rowBtn('card', '我的好友碼', code4(S.me.code), 'sheet-fn', { 'data-f': 'c' })]));
    },
    add: function () { addSheet(); },
    mycode: function () { S.tab = 'friends'; ls('warmth.link.tab', S.tab); render(); },
    copycode: function () { copyText(S.me.code, '好友碼複製好了'); },
    sharecode: function () { copyText('我在餘溫的聯機好友碼是 ' + code4(S.me.code) + '。打開「聯機好友 → 添加聯機好友」輸入就能加我。', '複製好了，貼給朋友吧'); },
    profile: function () { profileSheet(); },
    reqs: function () { go({ v: 'reqs' }); },
    newgroup: function () { newGroup(); },
    blocks: function () { blocksSheet(); },
    unblock: function (b) { run(b, L.unblock(b.getAttribute('data-id'))).then(function () { toast('解除封鎖了'); blocksSheet(); }, function (e) { if (!e || !e.quiet) fail(e); }); },
    friend: function (b) { var id = b.getAttribute('data-id'), f = (S.friends || []).filter(function (x) { return x.id === id; })[0]; if (f) friendSheet(f); },
    room: function (b) { openRoom(b.getAttribute('data-id')); },
    respond: function (b) {
      var yes = b.getAttribute('data-y') === '1';
      run(b, L.respond(Number(b.getAttribute('data-id')), yes)).then(function (r) { toast(yes ? '你們是聯機好友了' : '已拒絕'); loadFriends(); if (S.listW) S.listW.now(); S.reqs.incoming = (S.reqs.incoming || []).filter(function (q) { return String(q.id) !== b.getAttribute('data-id'); }); render(); if (yes && r && r.room) { /* 留在這一頁，讓使用者自己決定要不要馬上聊 */ } }, function (e) { if (!e || !e.quiet) fail(e); });
    },
    cancelreq: function (b) { run(b, L.cancelRequest(Number(b.getAttribute('data-id')))).then(function () { toast('收回了'); S.reqs.outgoing = (S.reqs.outgoing || []).filter(function (q) { return String(q.id) !== b.getAttribute('data-id'); }); render(); if (S.listW) S.listW.now(); }, function (e) { if (!e || !e.quiet) fail(e); }); },
    // 聊天室
    send: function () { sendText(); var C = S.chat; if (C && C.dom) try { C.dom.inp.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } },
    panel: function (b) { setPanel(b.getAttribute('data-p')); },
    stktab: function (b) { var C = S.chat; C.stkTab = b.getAttribute('data-t'); C.panel = ''; setPanel('stk'); },
    emo: function (b) { var C = S.chat, i = C.dom.inp, e = b.getAttribute('data-e'), a = i.selectionStart == null ? i.value.length : i.selectionStart; i.value = (i.value.slice(0, a) + e + i.value.slice(i.selectionEnd == null ? a : i.selectionEnd)).slice(0, 2000); C.draft = i.value; try { i.selectionStart = i.selectionEnd = a + e.length; } catch (x) { /* 略過 */ } grow(); },
    'stk-big': function (b) { queue('sticker', '', { id: b.getAttribute('data-id'), name: b.getAttribute('data-n') }); },
    'stk-lib': function (b) { var s = (stkLib || [])[Number(b.getAttribute('data-i'))], C = S.chat; if (!s) return; run(b, L.stickerFrom(s.url)).then(function (img) { if (S.chat === C) queue('sticker', '', { img: img, name: String(s.name || '').slice(0, 20) }); }, function (e) { if (!e || !e.quiet) toast('這個表情傳不了：' + ((e && e.message) || '')); }); },
    'pick-img': function () { pickImage(function (f) { setPanel(''); return sendImage(f); }); },
    'voice-new': function () { voiceSheet(); },
    'packet-new': function () { packetSheet('redpacket'); },
    'transfer-new': function () { packetSheet('transfer'); },
    'guest-new': function () { var C = S.chat; if (C && C.guestMine) guestSheet(C.guestMine.key); else guestNew(); },
    guest: function (b) { guestSheet(b.getAttribute('data-k')); },
    notice: function () { var i = S.chat && S.chat.info; if (i) openSheet('群公告', el('p.lk-p.pre', { text: i.notice || '還沒有群公告。' })); },
    tobottom: function () { var C = S.chat; C.fresh = 0; C.atBottom = true; paintList(true); markRead(); },
    voice: function (b) { var C = S.chat, row = b.closest('.lk-msg'), key = row.getAttribute('data-key'), id = Number(row.getAttribute('data-id')), m = id ? C.msgs.filter(function (x) { return x.id === id; })[0] : pendBy(row.getAttribute('data-cid')); if (!m) return; var was = C.voiceOpen[key]; C.voiceOpen[key] = !was; if (!was) speak(key, m.body); else stopSpeak(); paintList(); },
    view: function (b) { var im = b.querySelector('img'); if (im) openViewer(im.getAttribute('src')); },
    packet: function (b) { openPacket(Number(b.getAttribute('data-id'))); },
    'retry-msg': function (b) { var p = pendBy(b.getAttribute('data-cid')); if (p) deliver(p); },
    'drop-msg': function (b) { dropPend(pendBy(b.getAttribute('data-cid'))); },
    member: function (b) { memberSheet(b.getAttribute('data-id')); },
    info: function () { if (S.chat && S.chat.info) go({ v: 'info' }); },
    // 聊天資訊
    search: function () { go({ v: 'search', q: '' }); },
    jump: function (b) { jumpTo(Number(b.getAttribute('data-id'))); },
    remark: function () { var C = S.chat, p = C.info.peer; editSheet('備註', p.remark, { max: 24, ph: '只有你看得到', hint: '備註只有你自己看得到。' }, function (v) { return L.remark(p.id, v).then(function () { toast('備註改好了'); loadFriends(); if (S.listW) S.listW.now(); return refreshInfo(); }); }); },
    'group-with': function () { newGroup([S.chat.info.peer.id]); },
    'tg-mute': function (b) { var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on ? 'true' : 'false'); run(b, patchRoom({ muted: on })).catch(function (e) { b.setAttribute('aria-checked', on ? 'false' : 'true'); if (!e || !e.quiet) fail(e); }); },
    'tg-pin': function (b) { var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on ? 'true' : 'false'); run(b, patchRoom({ pinned: on })).catch(function (e) { b.setAttribute('aria-checked', on ? 'false' : 'true'); if (!e || !e.quiet) fail(e); }); },
    'bg-set': function () { var C = S.chat; pickImage(function (f) { return L.compress(f).then(function (r) { var st = bgStore(), ks = Object.keys(st); if (ks.length >= 6 && !st[C.id]) delete st[ks[0]]; st[C.id] = r.img; bgStore(st); if (!L.okImg(bgStore()[C.id])) { toast('這台裝置的空間不夠，背景存不進去'); return; } toast('背景換好了'); render(); }); }); },
    'bg-clear': function () { var st = bgStore(); delete st[S.chat.id]; bgStore(st); toast('恢復成預設背景'); render(); },
    clear: function () { confirmSheet('清空聊天記錄', '清空之後，你這邊看不到之前的訊息（對方那邊不變），不能復原。', '清空', true, function () { var C = S.chat; return L.clear(C.id).then(function () { C.msgs = []; C.pend = []; C.more = false; C.nodes = {}; toast('清空了'); if (S.listW) S.listW.now(); }); }); },
    'block-peer': function () { var p = S.chat.info.peer; blockUser(p.id, p.remark || p.nickname); },
    'del-peer': function () { var p = S.chat.info.peer; removeFriend(p.id, p.remark || p.nickname); },
    invite: function () {
      var C = S.chat, inside = C.mem, open = function (fr) {
        pickSheet('邀請好友進群', fr.filter(function (f) { return !inside[f.id]; }), { ok: '邀請', empty: '你的聯機好友都已經在群裡了。' }, function (ids) { return L.invite(C.id, ids).then(function () { closeSheet(); toast('邀請好了'); return refreshInfo(); }); });
      };
      if (S.friends) open(S.friends); else L.friends().then(function (f) { S.friends = f; open(f); }, fail);
    },
    'rm-mode': function () { var t = top(); t.rm = !t.rm; render(); },
    kick: function (b) { var m = S.chat.mem[b.getAttribute('data-id')]; if (m) kick(m.id, m.remark || m.nick || m.nickname); },
    'g-name': function () { editSheet('群聊名稱', S.chat.info.name, { max: 30 }, function (v) { if (!v) throw new Error('群名不能空白'); return patchRoom({ name: v }, '群名改好了'); }); },
    'g-avatar': function () { pickImage(function (f) { return L.avatarFrom(f).then(function (d) { return patchRoom({ avatar: d }, '群頭像換好了'); }); }); },
    'g-notice': function () { editSheet('群公告', S.chat.info.notice, { max: 500, multi: true, ph: '給群裡的人看的話', hint: '只有群主可以改。清空就是拿掉公告。' }, function (v) { return patchRoom({ notice: v }, v ? '群公告更新了' : '群公告拿掉了'); }); },
    'g-nick': function () { editSheet('我在本群的暱稱', S.chat.info.me.nick, { max: 24, ph: S.me.nickname, hint: '只在這個群裡顯示。清空就用回原本的暱稱。' }, function (v) { return patchRoom({ nick: v }, '暱稱改好了'); }); },
    'g-owner': function () {
      var C = S.chat; pickSheet('轉讓群主', (C.info.members || []).filter(function (m) { return !m.me; }), { ok: '轉讓', single: true, note: '轉讓之後，你就不能再改群名、群公告和移出成員。' }, function (ids) { return L.setOwner(C.id, ids[0]).then(function () { closeSheet(); toast('群主轉讓了'); return refreshInfo(); }); });
    },
    leave: function () { confirmSheet('退出群聊', '退出之後，這個群會從你的列表消失；要再進來得請群裡的人邀請你。', '退出', true, function () { return L.leave(S.chat.id).then(function () { toast('已退出'); leaveToHome(); }); }); }
  };
  root.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-a]'); if (!b || !root.contains(b)) return;
    if (b.getAttribute('aria-disabled') === 'true') return;
    if (lpFired) { lpFired = false; e.preventDefault(); return; }
    var f = ACT[b.getAttribute('data-a')]; if (f) f(b, e);
  });
  scrim.addEventListener('click', function () { closeSheet(); });
  viewer.addEventListener('click', function (e) { if (e.target === viewer || e.target.tagName === 'IMG') closeViewer(); });

  // 長按（或右鍵、鍵盤 Enter）自己或別人的訊息：複製、撤回
  var lpT = 0, lpFired = false, lpX = 0, lpY = 0;
  root.addEventListener('pointerdown', function (e) {
    var n = e.target.closest && e.target.closest('[data-menu]'); clearTimeout(lpT); lpFired = false;
    if (!n) return; lpX = e.clientX; lpY = e.clientY;
    lpT = setTimeout(function () { lpFired = true; msgMenu(n); }, 480);
  });
  root.addEventListener('pointermove', function (e) { if (Math.abs(e.clientX - lpX) + Math.abs(e.clientY - lpY) > 10) clearTimeout(lpT); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { root.addEventListener(t, function () { clearTimeout(lpT); setTimeout(function () { lpFired = false; }, 0); }); });
  root.addEventListener('contextmenu', function (e) { var n = e.target.closest && e.target.closest('[data-menu]'); if (n) { e.preventDefault(); clearTimeout(lpT); msgMenu(n); } });
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (closeViewer() || closeSheet()) e.preventDefault(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div[data-menu]')) { e.preventDefault(); msgMenu(e.target); }
  });

  // 外殼的返回（手勢、返回鍵）先問這裡：有面板先收面板，再一層一層退
  function closeTop() {
    if (closeViewer()) return true;
    if (closeSheet()) return true;
    var C = S.chat; if (C && C.panel && top().v === 'chat') { setPanel(''); return true; }
    return back();
  }
  if (W) { var hb = W.handleBack; W.handleBack = function () { return closeTop() || (hb ? hb() : false); }; }
  document.addEventListener('wos:shown', function () { if (S.gate && S.gate.state !== 'ok') boot(true); });

  boot().catch(function (e) { S.gate = { state: 'offline', msg: (e && e.message) || '現在用不了，等一下再試。' }; render(); });
})();
