/* 聯機好友（os/Link.html；資料層 os/link-api.js＝window.WarmthLink；伺服器 supabase/migrations/20270104_warmth_link.sql）
 * 用好友碼加真人朋友、聯機聊天、聯機群；訊息有文字、語音條、表情、圖片、紅包、轉帳；還能把自己的角色帶進聊天室一起聊。
 *
 * 畫面：首頁（消息｜聯絡人）→ 聊天室 → 聊天資訊（私聊／群）→ 查找聊天記錄；「新的好友」是另一頁，其餘都是底部彈出的面板。
 * 幾件要記得的事：
 *   - 別人傳來的字一律用 textContent 放進畫面（這個檔案沒有把遠端文字拼成 HTML 的地方）；圖片只收 data:image/…;base64 開頭的，經過 WarmthLink.okImg 才設成 img.src。
 *   - 即時通知與輪詢補抓共用 WarmthLink.watchRoom。
 *   - 紅包、轉帳用的是「遊戲錢包」（/api/pay 的模擬資產，存在這台裝置）：發的人先在自己這台扣款，領的人在自己那台入帳；伺服器只記誰發了多少、誰領了多少。和虹幣無關。
 *   - 舊版語音條用 speechSynthesis；新錄音用 MediaRecorder 和按需下載的附件。
 *   - 帶角色進來：角色的人設留在這台裝置，由你自己的模型產生回話（POST /api/link/reply），再用角色的名義發出去。
 *     這件事在外殼裡做（os/link-guests.js＝window.WarmthGuests）：只要這台裝置開著 WARMTH，離開聊天室 TA 也照樣回；這一頁只叫它 sync／nudge、顯示「… 正在輸入…」。
 *     被叫到名字才回（或開「每句都回」），別人帶來的角色叫到 TA 也會接；角色之間連著最多說 4 句就等真人；好幾個角色照順序說，不搶話；
 *     預設最快送出，可在角色卡選擇打字速度。細節在 link-guests.js 上面。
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
    schedule:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM8 3v4m8-4v4M3 10h18M9 15l2 2 4-4',
    phone:'M5 3h4l1 5-3 2q2 5 7 7l2-3 5 1v4q-1 3-5 2Q4 18 3 7q0-3 2-4z',
    camera:'M3 6h12v12H3zM15 10l6-4v12l-6-4z',
    grid:'M8 3v18M16 3v18M3 8h18M3 16h18',draw:'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
    study:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
    music:'M9 18V6l11-3v12M9 18a3 3 0 1 1-3-3h3M20 15a3 3 0 1 1-3-3h3',
    files:'M8 4h8l4 4v12H4V4zM15 4v5h5M8 13h8M8 16h5',
    back: 'M15 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', more: 'M6 12h.01M12 12h.01M18 12h.01', chev: 'M9 6l6 6-6 6', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5',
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
    send: 'M12 19V5M6 11l6-6 6 6',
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
    if (shOpen?.onClose) { const cleanup=shOpen.onClose; shOpen.onClose=null;cleanup(); }
    var tok = ++shTok, last = shOpen ? shOpen.last : document.activeElement;
    clear(sheet); sheet.className = 'lk-sheet' + (opt.cls ? ' ' + opt.cls : '');
    add(sheet, [el('div.lk-grab', { 'aria-hidden': 'true' }), el('header.lk-sh-h', null, [el('h2', { id: 'lksh-t', text: title }), iconBtn('x', 'sheet-close', '關閉')]), el('div.lk-sh-b', null, kids)]);
    sheet.hidden = false; scrim.hidden = false; shOpen = { tok: tok, last: last, onClose: opt.onClose, lookup: opt.lookup };
    requestAnimationFrame(function () { if (tok !== shTok) return; sheet.classList.add('on'); scrim.classList.add('on'); var f = opt.focus && sheet.querySelector(opt.focus); try { (f || sheet.querySelector('h2')).focus({ preventScroll: true }); } catch (e) { /* 略過 */ } });
    sheet.querySelector('h2').setAttribute('tabindex', '-1');
    return sheet;
  }
  function closeSheet() {
    if (!shOpen) return false;
    var o = shOpen, tok = ++shTok; shOpen = null;
    if (o.lookup) clear(sheet);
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
  // ---------- 聊天室的樣子跟著聊天主題（os/group-look.js；節點帶私聊那一套 class，這位好友自己的氣泡顏色照舊） ----------
  const LK = window.YWRoomLook && window.WCS ? window.YWRoomLook : null;
  if (LK) root.classList.add('gk');
  const mark = (node, cls) => { if (LK && node) node.className += ' ' + cls; return node; };
  function chatTop(title, right, sub) {
    const i = S.chat.info, group = i?.kind === 'group';
    const pic = group ? el('span.sf', null, svg('people')) : el('span.sf', null, av(title, i?.peer?.avatar, 38));
    return el('header.lk-top.cr-top', null, [mark(iconBtn('back', 'back', '返回'), 'cr-back'),
      el('div.lk-tt.cr-who', null, [el('span.cr-who-av.gk-gav', { 'aria-hidden': 'true' }, [el('span'), pic]), el('span.gk-who', null, [el('h1.cr-who-n', { text: title }), sub ? el('small.cr-who-s', { text: sub }) : null])]), mark(right, 'cr-video')]);
  }
  function topbar(title, right, sub) {
    return el('header.lk-top', null, [iconBtn('back', 'back', '返回'), el('div.lk-tt', null, [el('h1', { text: title }), sub ? el('small', { text: sub }) : null]), right || el('span.lk-ib-sp', { 'aria-hidden': 'true' })]);
  }

  // 換了聊天主題、氣泡、日夜：聊天室就地換，草稿與捲到的位置不動
  if (LK) LK.on(function () {
    const C = S.chat; if (!C?.dom?.list.isConnected) return;
    C.nodes = {}; C.dom.list.setAttribute('data-shape', LK.shape()); paintList();
  });

  // ---------- 啟動 ----------
  const directRoute = /^#(room=|requests)/.test(location.hash);
  function boot(force) {
    return L.ready(force).then(function (g) {
      S.gate = g; S.me = g.me || null;
      if (g.state !== 'ok') { stopAll(); S.nav = [{ v: 'home' }]; render(); return; }
      L.protect().catch(fail);
      if (!S.listW) S.listW = L.watchList(onList,listFailed);
      loadFriends(false);
      payLoad().then(refundCheck, function () { /* 錢包讀不到就先不管 */ });
      if (location.hash === '#friends') S.tab='friends';
      if (location.hash === '#requests' && top().v === 'home') S.nav.push({v:'reqs'});
      render();
      if (location.hash === '#qr' && S.me) qrCard();
      // Only open a form. A social deep link never submits a change.
      if (location.hash === '#add') addSheet();
      const invite = /^#add=([2-9A-HJ-NP-Z]{8})$/.exec(location.hash);
      if (invite) {
        history.replaceState(null, '', location.pathname + location.search);
        addSheet(invite[1]);
      }
      if (location.hash === '#privacy') privacy().catch(fail);
      if (location.hash === '#profile') profileSheet();
      if (location.hash === '#blocks') blocksSheet();
      if (location.hash === '#newgroup') newGroup();
      var m = /room=([0-9a-f-]{36})/i.exec(String(location.hash || '')); if (m && top().v === 'home') openRoom(m[1]);
    });
  }
  function stopAll() {
    stopHome();
    pickRequest++;
    delete places.friends; delete places.msgs;
    cancelFriendRead();
    if(S.listW){S.listW.stop();S.listW=null;}
    stopChat();
  }
  // Rooms and the contact list arrive independently. Polls and pickers can
  // share a read. A local mutation always invalidates any earlier snapshot.
  let friendRead=null,pickRequest=0;
  function staleFriends(rooms,people) {
    if(!rooms || !people)return true;
    const direct=new Map();
    for(const room of rooms) {
      const peer=room.peer;
      if(room.kind==='direct' && peer?.friend)direct.set(peer.id,peer);
    }
    return direct.size!==people.length || people.some(f=>{
      const peer=direct.get(f.id);
      return !peer || peer.nickname!==f.nickname || peer.avatar!==f.avatar ||
        (peer.remark||'')!==(f.remark||'');
    });
  }
  function cancelFriendRead() {
    const task=friendRead;
    friendRead=null;
    if(task){clearTimeout(task.limit);task.cancel();}
  }
  function loadFriends(force=true) {
    if(friendRead && !force)return friendRead.work;
    cancelFriendRead();
    const task=friendRead={controller:new AbortController()};
    const initialRooms=S.rooms;
    // Bound token lookup as well as fetch and body decoding.
    const stopped=new Promise((_,reject)=>{
      task.cancel=()=>{
        task.controller.abort();
        reject(new Error('好友讀取已結束'));
      };
    });
    task.limit=setTimeout(task.cancel,20000);
    if(S.friendError) {
      S.friendError=false;
      if(top().v==='home')paintHome();
    }
    task.work=Promise.race([L.friends({signal:task.controller.signal}),stopped]).then(f=>{
      if(friendRead!==task)return;
      S.friends=f;
      S.friendError=false;
      if(top().v==='home' && S.tab==='friends')paintHome();
      return f;
    },()=>{
      if(friendRead!==task)return;
      S.friendError=true;
      S.lastFriendError=Date.now();
      if(top().v==='home' && S.tab==='friends')paintHome();
    }).finally(()=>{
      clearTimeout(task.limit);
      if(friendRead===task)friendRead=null;
    }).then(f=>{
      // A real membership change can arrive while the first request is held.
      if(f && S.friends===f && S.rooms && S.rooms!==initialRooms && staleFriends(S.rooms,f))
        return loadFriends(false);
      return f;
    });
    return task.work;
  }
  function withFriends(open) {
    if(S.friends && !S.friendError && !friendRead)return open(S.friends);
    const target=top(),tab=S.tab,sheetId=shTok,request=++pickRequest;
    loadFriends(false).then(f=>{
      if(request!==pickRequest || shTok!==sheetId || target!==top() || tab!==S.tab || root.hidden)return;
      if(f && S.friends===f) open(f);
      else if(S.friendError)toast('暫時讀不到好友，請再試一次');
    });
  }
  function listFailed() {
    if(S.listError)return;
    S.listError=true;
    if(top().v==='home')paintHome();
  }
  function onList(d) {
    S.listError=false;
    const n=(S.reqs.incoming||[]).length;
    S.rooms=d.rooms; S.reqs=d.requests;
    if(top().v==='home')paintHome();
    if(top().v==='reqs')render();
    if(friendRead || (S.friendError && Date.now()-S.lastFriendError<20000))return;
    if(S.friendError || (d.requests.incoming||[]).length!==n || staleFriends(d.rooms,S.friends))
      loadFriends(false);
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
    if (S.nav.length <= 1 || (directRoute && S.nav.length === 2)) return false;
    var t = S.nav.pop();
    if (t.v === 'chat') { stopChat(); if (S.listW) S.listW.now(); }
    render(); return true;
  }
  function render(fwd) {
    stopHome();
    stopLookup();
    var t = top();
    const chat=S.chat;
    if (chat?.dom?.list.isConnected) {
      const b=chat.dom.list;
      chat.position=following(chat)?null:readingPosition(b);
      chat.resize?.disconnect();
      chat.resize=null;
    }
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
    paintHome();
  }
  function gateView() {
    var st = S.gate.state, t = { signedOut: '登入之後才能聯機', notDeployed: '聯機功能還沒開通', offline: '現在連不上' }[st] || '現在用不了';
    return el('div.lk-body', null, el('div.lk-gate', { 'data-state': st }, [
      el('span.lk-gate-ic', { 'aria-hidden': 'true' }, svg(st === 'offline' ? 'warn' : 'people')),
      el('h2', { text: t }), el('p', { text: S.gate.msg || '' }),
      st === 'signedOut' ? el('button.wk-btn', { 'data-a': 'account', text: '帳號與登入' }) : null,
      el('button.' + (st === 'signedOut' ? 'wk-btn-ghost' : 'wk-btn'), { 'data-a': 'retry', text: '再試一次' }),
      el('p.lk-fine', { text: '好友是真人。預設只接受好友碼查找，可在隱私設定中開啟暱稱與 ID 搜尋。' })
    ]));
  }
  let home=null;
  const places={};
  function stopHome() {
    if(!home)return;
    places[home.tab]=home.dir?.remember() || {y:home.box.scrollTop};
    home.dir?.destroy();
    home=null;
  }
  function homeRows(key,items,make,stamp) {
    return home.dir ? home.dir.rows(key,items,make,stamp) : items.map(make);
  }
  function paintHome() {
    const box=document.getElementById('lk-home');
    if(!box)return;
    const tab=S.tab,contacts=tab==='friends',n=(S.reqs.incoming||[]).length;
    const groups=contacts?(S.rooms||[]).filter(r=>r.kind==='group'):null;
    const flags=contacts
      ? [tab,S.listError,S.me.id,S.me.code,S.me.nickname,S.me.avatar,n,S.friendError,groups.length,S.friends?.length]
      : [tab,S.listError,S.rooms==null,!!S.rooms?.length];
    if(home?.dir && home.box===box && flags.every((v,i)=>v===home.flags[i])){
      home.dir.refresh({rooms:S.rooms,groups,friends:S.friends});
    }else{
      stopHome();
      clear(box);
      box.setAttribute('aria-labelledby','lk-tab-'+tab);
      home={box,tab,flags,dir:window.WarmthLinkDirectory?.(box)};
      if(S.listError)add(box,el('div.lk-fine.center',{role:'status'},[
        el('p',{text:S.rooms?'聊天室暫時無法更新，先顯示上次的列表。':'暫時讀不到聊天室。'}),
        el('button.lk-link',{'data-a':'retry-rooms',text:'重新載入聊天室'})
      ]));
      if(contacts || S.rooms || !S.listError)add(box,contacts?friendsPane(groups):msgsPane());
      if(home.dir)home.dir.refresh(null,places[tab]||{y:0});
      else box.scrollTop=places[tab]?.y||0;
    }
    let unread=0;
    for(const r of S.rooms||[])if(!r.muted)unread+=r.unread||0;
    for(const [name,count,label] of [['msgs',unread,' 則沒讀'],['friends',n,' 個新的好友申請']]){
      const b=document.getElementById('lk-tab-'+name);
      if(!b)continue;
      let dot=b.querySelector('.lk-dot');
      if(!count){dot?.remove();continue;}
      if(!dot){dot=el('i.lk-dot');b.appendChild(dot);}
      const desc='有 '+count+label;
      if(dot.getAttribute('aria-label')!==desc)dot.setAttribute('aria-label',desc);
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
    return el('div.lk-list.rooms', null, homeRows('rooms',S.rooms,function (r) {
      var nm = roomName(r), un = r.unread || 0;
      return el('button.lk-row.room' + (r.pinned ? '.pinned' : ''), { 'data-a': 'room', 'data-id': r.id, 'aria-label': nm + (r.kind === 'group' ? '，群聊' : '') + (un ? '，' + un + ' 則沒讀' : '') }, [
        r.kind === 'group' ? groupAv(r, 48) : av(nm, r.peer && r.peer.avatar, 48),
        el('span.lk-tx', null, [
          el('b', null, [el('span', { text: nm }), r.kind === 'group' ? el('em.lk-tag', { text: '群聊' }) : null, r.muted ? el('span.lk-mi', { 'aria-label': '免打擾' }, svg('mute')) : null]),
          el('small', { text: lastLine(r) })
        ]),
        el('span.lk-rt', null, [el('time.wk-num', { text: ago(r.at) }), un ? (r.muted ? el('i.lk-dot') : el('i.lk-badge.wk-num', { text: un > 99 ? '99+' : String(un) })) : null])
      ]);
    },r=>[roomName(r),r.kind,r.avatar,r.peer?.avatar,r.pinned,r.muted,r.unread,lastLine(r),ago(r.at)]));
  }
  function friendsPane(groups) {
    var me = S.me, n = (S.reqs.incoming || []).length, fr = S.friends;
    var out = [
      el('section.lk-card', { 'aria-label': '我的好友碼' }, [
        el('button.lk-card-me', { 'data-a': 'profile', 'aria-label': '改我的聯機名片' }, [av(me.nickname, me.avatar, 52), el('span.lk-tx', null, [el('b', { text: me.nickname }), el('small', { text: '點這裡改暱稱和頭像' })])]),
        el('div.lk-code', null, [el('span.lk-code-l', { text: '我的好友碼' }), el('span.lk-code-v', { id: 'lk-mycode', text: code4(me.code), 'aria-label': chars(me.code).join(' ') })]),
        el('div.lk-card-acts', null, [el('button.wk-btn-ghost', { 'data-a': 'copycode' }, [svg('copy'), '複製好友碼']), el('button.wk-btn-ghost', { 'data-a': 'sharecode' }, '複製邀請的話')])
      ]),
      el('div.lk-list', null, [
        rowBtn('addp', '添加聯機好友', '好友碼、餘溫 ID 或完整暱稱', 'add'),
        rowBtn('photo','好友二維碼','分享或辨識好友碼','qr'),
        rowBtn('card', '隱私與在線狀態', '餘溫 ID · ' + me.id, 'privacy'),
        rowBtn('bell', '新的好友', n ? n + ' 個人想加你' : '好友申請會出現在這裡', 'reqs', null, n ? el('i.lk-badge.wk-num', { text: String(n) }) : null),
        rowBtn('people', '發起聯機群聊', '選幾位好友，一起聊', 'newgroup')
      ])
    ];
    if (groups.length) out.push(section('聯機群聊', homeRows('groups',groups,function (r) {
      return el('button.lk-row', { 'data-a': 'room', 'data-id': r.id }, [groupAv(r, 44), el('span.lk-tx', null, [el('b', { text: roomName(r) }), el('small', { text: r.n + ' 人' + (r.owner ? ' · 我是群主' : '') })]), svg('chev')]);
    },r=>[r.name,r.avatar,r.n,r.owner]),String(groups.length)));
    if(S.friendError) out.push(el('div.lk-fine.center',{role:'status'},[
      el('p',{text:fr?'好友暫時無法更新，先顯示上次的名單。':'暫時讀不到好友。'}),
      el('button.lk-link',{'data-a':'retry-friends',text:'重新載入好友'})
    ]));
    if (!fr && !S.friendError) out.push(el('p.lk-loading', { role: 'status', text: '讀取好友中…' }));
    else if (fr && !fr.length) out.push(el('div.lk-empty.small', null, [el('h2', { text: '還沒有聯機好友' }), el('p', { text: '把上面的好友碼傳給朋友，請對方在「添加聯機好友」輸入。' })]));
    else if(fr) out.push(section('好友',homeRows('friends',fr,function (f) {
      return el('button.lk-row', { 'data-a': 'friend', 'data-id': f.id }, [av(f.remark || f.nickname, f.avatar, 44), el('span.lk-tx', null, [el('b', { text: f.remark || f.nickname }), el('small', { text: [f.label, f.remark ? f.nickname : ''].filter(Boolean).join(' · ') })]), svg('chev')]);
    },f=>[f.remark,f.nickname,f.avatar,f.label]),String(fr.length)));
    out.push(el('div.lk-foot', null, [el('button.lk-link', { 'data-a': 'blocks', text: '封鎖名單' }), el('p.lk-fine', { text: '預設只能用好友碼申請。被打擾的話可以封鎖對方，或在名片裡換一組好友碼。' })]));
    return out;
  }

  // ---------- 加好友、名片 ----------
  function addSheet(pre) {
    var inp = el('input.wk-input.lk-codein', { id: 'lk-code', type: 'text', maxlength: 40, placeholder: '好友碼、ID 或暱稱', 'aria-label': '朋友的好友碼', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'search' });
    var res = el('div.lk-found', { id: 'lk-found', 'aria-live': 'polite' });
    if (pre) inp.value = pre;
    function clean() { return inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
    function look(b) {
      const q = inp.value.trim(), c = clean();
      if (!q) return;
      if (!/^[2-9A-HJ-NP-Z]{8}$/i.test(q.replace(/[ -]/g,'')) || mode.value === 'name') {
        run(b,L.rpc('search',{p_query:q})).then(list => {
          clear(res);
          if (!list.length) add(res,el('p.lk-fine',{text:'查無公開名片。請確認完整暱稱或使用好友碼。'}));
          list.forEach(p=>{
            const item = rowBtn('people',p.nickname,p.id,'noop');
            item.onclick=()=>show(null,p);
            add(res,item);
          });
        },fail);
        return;
      }
      run(b, L.find(c)).then(function (r) { show(c, r); }, function (e) { if (e && e.quiet) return; clear(res); add(res, el('p.lk-err', { text: e.message || '找不到' })); });
    }
    function show(c, r) {
      clear(res);
      var card = el('div.lk-who-card', null, [av(r.nickname, r.avatar, 52), el('span.lk-tx', null, [el('b', { text: r.nickname }), el('small.wk-num', { text: c ? code4(r.code) : r.id })])]);
      if (r.state === 'self') return add(res, [card, el('p.lk-fine', { text: '這是你自己的好友碼。' })]);
      if (r.state === 'friend') return add(res, [card, el('p.lk-fine', { text: '你們已經是聯機好友了。' })]);
      if (r.state === 'blocked') return add(res, [card, el('p.lk-fine', { text: '你封鎖了這個人。要加回來，先到「封鎖名單」解除。' })]);
      if (r.state === 'pending_out') return add(res, [card, el('p.lk-fine', { text: '已經送出申請，等對方回覆。' })]);
      var note = el('input.wk-input', { id: 'lk-note', type: 'text', maxlength: 60, placeholder: '說一句話讓對方認得你（可以不填）', 'aria-label': '給對方的話', autocomplete: 'off' });
      sheetFns.req = function (b2) {
        run(b2, c ? L.request(c,note.value.trim()) : L.rpc('request_id',{p_id:r.id,p_note:note.value.trim()})).then(function (x) {
          if (x.state==='not_found') return toast('這張名片目前不接受申請');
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
    const mode=el('select.wk-input',{'aria-label':'搜尋方式'},[el('option',{value:'auto',text:'自動辨識好友碼或 ID'}),el('option',{value:'name',text:'完整暱稱'})]);
    inp.addEventListener('input',()=>clear(res));
    openSheet('添加聯機好友', [el('p.lk-p', { text: '暱稱或餘溫 ID 只會找到同意公開的朋友。請先核對名片，勿在驗證訊息中提供個資。' }),mode, el('div.lk-inrow', null, [inp, el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'find', text: '查找' })]), res], { focus: '#lk-code' });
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
      el('div.lk-list', null, [kv('分組與權限', f.label || '未分組', 'preferences', {'data-id':f.id}),kv('檢舉', null, 'report', {'data-id':f.id}),kv('備註', f.remark || '沒有', 'sheet-fn', { 'data-f': 'remark' }), kv('封鎖', null, 'sheet-fn', { 'data-f': 'block' }, { danger: true, plain: true }), kv('刪除聯機好友', null, 'sheet-fn', { 'data-f': 'del' }, { danger: true, plain: true })])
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
  function leaveToHome() { stopChat(); if (directRoute && W?.back) { W.back(); return; } S.nav = [{ v: 'home' }]; render(); if (S.listW) S.listW.now(); }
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
      return el('div.lk-row.req', null, [av(q.from.nickname, q.from.avatar, 44), el('span.lk-tx', null, [el('b', { text: q.from.nickname }), el('small', { text: q.note || '想加你為聯機好友' }),el('button.lk-link',{'data-a':'report','data-id':q.from.id,text:'檢舉'}),el('button.lk-link',{'data-a':'block-request','data-id':q.from.id,text:'封鎖'})]),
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
    const box=el('div.lk-list.pick',{role:o.single?'radiogroup':'group','aria-label':title});
    const dir=list.length && window.WarmthLinkDirectory?.(box);
    function option(f) {
      var nm = f.remark || f.nick || f.nickname;
      return el('button.lk-row', { 'data-a': 'sheet-fn', 'data-f': 'tog', 'data-id': f.id, role: o.single ? 'radio' : 'checkbox', 'aria-checked': sel[f.id] ? 'true' : 'false' }, [av(nm, f.avatar, 40), el('span.lk-tx', null, el('b', { text: nm })), el('i.lk-ck', { 'aria-hidden': 'true' }, svg('check'))]);
    }
    add(box,list.length
      ? (dir?dir.rows('pick',list,option,f=>[f.id]):list.map(option))
      : el('p.lk-none',{text:o.empty||'沒有可以選的好友。'}));
    sheetFns.tog = function (b) {
      var id = b.getAttribute('data-id');
      if (o.single) { sel = {}; sel[id] = 1; Array.prototype.forEach.call(box.querySelectorAll('[aria-checked]'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); }
      else { if (sel[id]) delete sel[id]; else sel[id] = 1; b.setAttribute('aria-checked', sel[id] ? 'true' : 'false'); }
      count();
    };
    sheetFns.ok = function (b) { var ids = Object.keys(sel); if (!ids.length) return; run(b, Promise.resolve().then(function () { return fn(ids, name ? name.value.trim() : ''); })).then(function () { /* fn 自己關 */ }, function (e) { if (!e || !e.quiet) fail(e); }); };
    openSheet(title, [o.note ? el('p.lk-p', { text: o.note }) : null, name, box, el('div.lk-acts.one', null, okb)], { cls:'tall',onClose:()=>dir?.destroy?.() });
    if(dir)dir.refresh(null,{y:0});
    count();
  }
  function newGroup(pre) {
    var open = function (fr) {
      pickSheet('發起聯機群聊', fr, { ok: '建立群聊', name: true, pre: pre, empty: '還沒有聯機好友。先加好友，才能建群。', note: '選一位以上的好友。群最多 50 人。' }, function (ids, name) {
        return L.createGroup(name, ids).then(function (id) { closeSheet(); if (S.listW) S.listW.now(); openRoom(id); });
      });
    };
    withFriends(open);
  }

  // ---------- 聊天室 ----------
  function stopChat() {
    stopLookup();
    var C = S.chat; if (!C) return;
    cancelChanges(C);
    C.resize?.disconnect();
    if (C.watcher) C.watcher.stop();
    C.stopIndicators?.();
    stopIndicators(C);
    stopSpeak();
    S.chat = null;
  }
  function openRoom(id) {
    stopChat(); closeSheet();
    while (S.nav.length > 1) S.nav.pop();
    var C = S.chat = { id: id, info: null, msgs: [], pend: [], more: false, loading: true, atBottom: true, fresh: 0, seen: 0, readUp: 0, watcher: null, panel: '', nodes: {}, nameVer: 0, dom: null, draft: '', voiceOpen: {} };
    try {
      C.draft=sessionStorage.getItem(draftKey(C)) || '';
      if (C.draft) {
        C.toGuest=JSON.parse(sessionStorage.getItem(draftKey(C)+'.seat')||'null');
        if (C.toGuest?.ref) C.reply=C.toGuest.ref.id;
      }
      else sessionStorage.removeItem(draftKey(C)+'.seat');
    } catch { /* A tab may have storage disabled. */ }
    S.nav.push({ v: 'chat', id: id }); render(true);
    Promise.all([L.room(id), L.messages(id, { limit: 40 })]).then(function (r) {
      if (S.chat !== C) return;
      C.cleared=r[1].cleared||0;
      C.loading = false; setInfo(r[0]); C.msgs = r[1].messages || []; C.more = !!r[1].more; C.seen = r[1].seen || 0; C.delivered=r[1].delivered||0;
      if (r[0].kind === 'direct') C.msgs.forEach(function (m) { if (m.kind === 'system' && m.meta && m.meta.packet) pkDone(m.meta.packet, true); });
      var last = C.msgs.length ? C.msgs[C.msgs.length - 1].id : 0;
      scope(C).catch(()=>{});
      watchIndicators(C);
      if (top().v === 'chat' && C.dom?.list.isConnected) {
        // The message and room requests can finish after the user starts
        // typing or opens "+". Keep the live input, focus and panel intact.
        paintHead(); paintReply(C); paintList(true); grow();
        if (C.panel === 'plus') setPanel('plus', true);
      }
      markRead();
      // These two reads run in parallel. An edit can commit between them.
      // Start with the earlier version so the next poll repairs either side.
      const rev=r[0].rev && r[1].rev ? Math.min(r[0].rev,r[1].rev) : r[0].rev||r[1].rev;
      C.watcher = L.watchRoom(id, { after: Math.max(last, 0), rev, first: 1500, onMessages: function (list) { if (S.chat===C) onIncoming(list, true); }, onTyping:()=>status(C), onPlans:()=>planCounts(C,true), onRev:rev=>{
        C.revision=Math.max(C.revision||0,Number(rev)||0);
        syncChanges(C).catch(fail);
      }, cleared:r[1].cleared, onClear:upto=>clearThrough(C,upto), onSeen: function (s,d) { if (S.chat !== C) return; C.seen = s || 0; C.delivered=d||0; if (C.info?.kind==='direct') paintList(); }, onGone: function (e) { if (S.chat !== C) return; toast((e && e.message) || '你已經不在這個聊天裡'); leaveToHome(); } });
    }, function (e) { if (S.chat !== C) return; fail(e); leaveToHome(); });
  }
  function clearThrough(C,upto) {
    if (S.chat!==C || !Number.isSafeInteger(upto) || upto<=(C.cleared||0)) return;
    lookupSession?.invalidate();
    TOPW?.WarmthGuests?.retract?.(C.id,upto,true);
    cancelChanges(C);
    C.cleared=upto;
    C.msgs=C.msgs.filter(m=>m.id>upto);
    C.nodes={};C.more=false;C.retryOlder=false;C.position=null;
    closeViewer();closeSheet();paintReply(C);paintList();
    syncChanges(C).catch(fail);
  }
  function setInfo(info) {
    var C = S.chat; if (!C) return;
    if (info.rev && C.info?.rev && Number(info.rev)<Number(C.info.rev)) return;
    if (!sameRoomLabels(C.info,info)) C.nameVer++;
    C.info = info; C.mem = {}; (info.members || []).forEach(function (m) { C.mem[m.id] = m; });
    shOpen?.checkPace?.();
    // The member grid, speaker labels and guest cards must agree even
    // if two invitees AND their characters have identical names. Use
    // roomPeers on a display-only copy. Never send local remarks to AI.
    C.displayNames = null;
    if(info.kind==='group' && TOPW?.WarmthGuests?.roomPeers){
      const members=(info.members||[]).map(m=>{
        const name=memName(m.id);
        return {...m,nickname:!m.me&&name==='你'?'你（群友）':name};
      });
      const names=TOPW.WarmthGuests.roomPeers({members});
      C.displayNames=new Map(names.map(p=>[p.id,p.label]));
    }
    C.guestMine = (info.guests || []).find(g=>g.mine) || null;
    var cfg = guestStore()[C.id]; C.guestCfg = C.guestMine && cfg && cfg.key === C.guestMine.key ? cfg : null;
    C.questions?.check();
    shOpen?.practice?.check();
    shOpen?.correction?.check();
    shOpen?.book?.check();
    shOpen?.roleReview?.check();
    shOpen?.cardCheck?.();
    shOpen?.plans?.checkGuest?.();
    lookupSession?.refreshPeople();
  }
  function refreshInfo() {
    var C = S.chat; if (!C) return Promise.resolve();
    return L.room(C.id).then(function (info) { if (S.chat !== C) return; setInfo(info); if (C.watcher) { /* rev 由輪詢自己記 */ } var v = top().v; if (v === 'chat') { paintHead(); paintList(); } else if (v === 'info') render(); }, function (e) { if (e && e.code === 'LINK_FORBIDDEN' && S.chat === C) { toast(e.message); leaveToHome(); } });
  }
  function chatTitle() { var C = S.chat, i = C.info; if (!i) return '聊天'; return i.kind === 'direct' ? ((i.peer && (i.peer.remark || i.peer.nickname)) || '聯機好友') : (i.name || '聯機群聊'); }
  function memName(id) { var C = S.chat, m = C && C.mem && C.mem[id]; if (!m) return '已離開的成員'; return C.displayNames?.get(id) || (m.me ? (m.nick || m.nickname) : (m.remark || m.nick || m.nickname)); }
  function isMine(m) { return m.sender === S.me.id && m.kind !== 'bot'; }

  function vChat() {
    var C = S.chat; if (!C) { S.nav = [{ v: 'home' }]; return render(); }
    var head = el('div', { id: 'lk-chead' }), list = el('div.lk-msgs', { id: 'lk-msgs', role: 'log', 'aria-label': '聊天訊息', tabindex: '0' }), pill = el('button.lk-pill', { 'data-a': 'tobottom', hidden: true }), bg = el('div.lk-bg', { 'aria-hidden': 'true' });
    var inp = el('textarea.lk-in', { id: 'lk-in', rows: 1, maxlength: 2000, placeholder: '說點什麼…', 'aria-label': '訊息', enterkeyhint: 'send' });
    const retryOlder=el('button.lk-retry-older',{'data-a':'retry-older',hidden:true,text:'重新載入更早的訊息'});
    inp.value = C.draft || '';
    var parts = [
      el('button.lk-cb', { 'data-a': 'panel', 'data-p': 'plus', 'aria-label': '更多功能', 'aria-expanded': 'false' }, svg('plus')), inp,
      el('button.lk-cb', { 'data-a': 'panel', 'data-p': 'stk', 'aria-label': '表情', 'aria-expanded': 'false' }, svg('smile')),
      el('button.lk-send', { 'data-a': 'send', 'aria-label': '送出', 'aria-disabled': 'true' }, svg('send'))
    ];
    if (LK) { mark(parts[0], 'cr-plus'); mark(inp, 'cr-input'); mark(parts[2], 'stkbtn'); mark(parts[3], 'cr-send'); mark(list, 'cr-list'); mark(main, 'gkr cr-room'); list.setAttribute('data-shape', LK.shape()); }
    if (LK) parts.splice(3, 0, el('button.lk-cb.stkbtn.gk-qt', { 'data-a': 'pick-img', 'aria-label': '圖片' }, svg('photo')));   // 晴藍的輸入列下面有一排工具
    var comp = el('div.lk-comp', null, LK ? el('div.cr-inbar', null, parts) : parts);
    mark(comp, 'cr-foot');
    const mentions=quickMention(C,inp);
    const direct=el('button.lk-direct',{'data-a':'cancel-direct',hidden:true});
    const reply=el('button.lk-notice',{'data-a':'cancel-reply','aria-label':'取消引用'});
    var panel = mark(el('div.lk-panel', { id: 'lk-panel', hidden: true }), 'cr-sheet');
    add(main, [head, el('div.lk-chatwrap', null, [bg, list, pill, retryOlder]), reply, direct, mentions.box, comp, panel]);
    C.dom = { mentions, direct, reply, retryOlder, head: head, list: list, pill: pill, inp: inp, comp: comp, panel: panel, bg: bg };
    C.nodes = {}; C.panel = '';
    const resume=C.position;
    C.position=null;
    paintHead(); paintBg(); bubble(C); paintReply(C); grow();
    paintList(!resume,resume); paintPlanCounts(C);
    if (typeof ResizeObserver==='function') {
      // The keyboard or a multiline composer changes the viewport, not the
      // reader's intent. Follow it only if the view was still pinned.
      C.resize=new ResizeObserver(()=>{
        if (S.chat!==C || C.dom?.list!==list || !list.isConnected || L.hidden()) return;
        if (following(C) && list.clientHeight) pinBottom(C);
      });
      C.resize.observe(list);
    }
    if (!resume && C.msgs.length) queueMicrotask(()=>{if (S.chat===C && C.dom?.list===list) markRead();});
    list.addEventListener('scroll', onScroll, { passive: true });
    inp.addEventListener('input', function () { draft(C,inp.value); grow(); status(C, C.draft ? 'typing' : 'stop'); if (C.watcher) C.watcher.poke(); });
    inp.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
      e.preventDefault();
      if (!e.repeat && C === S.chat && C.dom?.inp === inp && inp.isConnected) sendText();
    });
    inp.addEventListener('focus', function () { setPanel(''); });
  }
  function grow() {
    var C = S.chat; if (!C || !C.dom) return; var i = C.dom.inp;
    i.style.setProperty('height', 'auto', 'important'); i.style.setProperty('height', Math.min(120, Math.max(44, i.scrollHeight)) + 'px', 'important');
    C.dom.mentions.update();
    var sb = C.dom.comp.querySelector('.lk-send'); if (i.value.trim()) sb.removeAttribute('aria-disabled'); else sb.setAttribute('aria-disabled', 'true');
  }
  function paintHead() {
    var C = S.chat; if (!C || !C.dom || !C.dom.head.isConnected) return;
    paintDirect(C);
    var i = C.info, h = clear(C.dom.head);
    const kind = i?.guests?.length ? '真人與 AI · 混合群聊' : i?.kind === 'group' ? '真人群聊 · '+i.members.length+' 人' : i?.peer?.friend===false?'真人 · 非好友':'真人好友';
    add(h, (LK ? chatTop : topbar)(chatTitle(), iconBtn('more', 'info', '聊天資訊'), [kind, C.presence, guestTyping(C)].filter(Boolean).join(' · ')));
    if (C.refreshError) add(h,el('button.lk-notice',{'data-a':'retry-changes',text:'聊天室尚未更新 · 重新讀取'}));
    if (C.scope?.pin) add(h,el('button.lk-notice',{'data-a':'jump','data-id':C.scope.pin,text:'置頂訊息 · 點此查看'}));
    if (i && i.guests && i.guests.length) {
      add(h, el('button.lk-notice',{'data-a':'scope',text:C.scope?.unverified?'AI 授權未確認 · 點此重新核對':C.scope?.enabled?'AI 已授權 · 最近 20 則新文字 · 管理':'AI 暫停 · 查看存取範圍與授權'}));
      add(h, el('div.lk-guests', { role: 'group', 'aria-label': '被帶進來的角色' }, i.guests.map(function (g) {
        return el('button.lk-guest' + (g.mine ? '.mine' : ''), { 'data-a': 'guest', 'data-k': g.key, 'data-owner': g.owner }, [av(g.name, g.avatar, 28), el('span', null, [el('b', { text: 'AI · '+g.name }), el('small', { text: g.mine ? (C.guestCfg ? (C.guestCfg.every ? '你帶來的 · 每句都回' : '你帶來的 · 叫名字才回') : '你帶來的 · 這台裝置沒有 TA') : '由 ' + memName(g.owner) + ' 帶來' })])]);
      })));
    }
    if (i && i.kind === 'group' && i.notice) add(h, el('button.lk-notice', { 'data-a': 'notice' }, [el('b', { text: '群公告' }), el('span', { text: i.notice })]));
  }
  function paintBg() {
    var C = S.chat; if (!C || !C.dom) return; var u = L.okImg(bgStore()[C.id]), b = clear(C.dom.bg);
    if (u) { var im = document.createElement('img'); im.alt = ''; im.src = u; b.appendChild(im); b.appendChild(el('i')); }
    main.classList.toggle('hasbg', !!u);
  }
  function sepNode(t, withDay) { var d = dayLabel(t); return el(LK ? 'div.lk-sep.cr-div' : 'div.lk-sep', null, el('span', { text: (withDay && d !== '今天' ? d + ' ' : '') + hm(t) })); }
  // Derive the two directions from server receipts in this rendered room.
  // No text preview, local history copy or lookup by nickname. A late or
  // older page can complete a pair, and a recall removes it on next paint.
  function directedPairs(room, messages, sources) {
    const questions = new Map(), pairs = new Map();
    for (const m of messages) {
      if (m.room !== room || m.recalled || m.pending || !Number.isSafeInteger(m.id) || m.id <= 0) continue;
      sources?.set(m.id,m);
      if (m.kind === 'text' && m.meta?.to_guest) {
        questions.set(m.id, m);
        continue;
      }
      if (m.kind !== 'bot' || !Number.isSafeInteger(m.meta?.answered)) continue;
      const q = questions.get(m.meta.answered), seat = q?.meta.to_guest;
      if (!q || q.id >= m.id || !seat.owner || !seat.key || !seat.name ||
          seat.owner !== m.sender || seat.key !== m.meta.key || seat.name !== m.meta.name) continue;
      pairs.set(q.id, m);
      pairs.set(m.id, q);
      questions.delete(q.id);
    }
    return pairs;
  }
  // Preserve focus, selection and media elements on unchanged messages.
  // Batch adjacent inserts, including a newly loaded page, in one fragment.
  function reconcileRows(box,rows) {
    const keep=new Set(rows);
    for (let child=box.lastChild,prev;child;child=prev) {
      prev=child.previousSibling;
      if (!keep.has(child)) box.removeChild(child);
    }
    let cursor=box.firstChild,added=null;
    for (const row of rows) {
      if (row!==cursor) {
        if (!added) added=document.createDocumentFragment();
        added.appendChild(row);
        continue;
      }
      if (added) {box.insertBefore(added,cursor);added=null;}
      cursor=cursor.nextSibling;
    }
    if (added) box.appendChild(added);
  }
  // Allow only the rounding error between integer heights and fractional
  // scrollTop. A small upward movement is still an intentional pan.
  function latest(box) {
    return box.clientHeight>0 && box.scrollHeight-box.clientHeight-Math.max(0,box.scrollTop)<=1;
  }
  function pinBottom(C) {
    const b=C.dom.list;
    b.scrollTop=b.scrollHeight;
    C.atBottom=true;
    C.lastHeight=b.clientHeight;
    C.lastWidth=b.clientWidth;
    C.lastEnd=b.scrollTop;
  }
  function following(C) {
    const box=C.dom?.list;
    if (!C.atBottom || !box?.isConnected) return false;
    // A socket response may run before the scroll event for a pan. An
    // unchanged scrollTop after a viewport shrink is not a pan.
    const resized=(box.clientHeight!==C.lastHeight || box.clientWidth!==C.lastWidth) && box.scrollTop>=C.lastEnd-1;
    if (box.clientHeight && !resized && !latest(box)) C.atBottom=false;
    return C.atBottom;
  }
  // Remember only local row keys and distances. A message above the
  // viewport can be edited, retracted, or prepended during a room refresh.
  function readingPosition(box) {
    const rows=box.getElementsByClassName('lk-msg');
    // The desktop shell may scale the iframe's contents. DOMRect values
    // include that transform, whereas scrollTop is in local CSS pixels.
    const bounds=box.getBoundingClientRect(), edge=bounds.top;
    const scale=box.offsetHeight ? bounds.height/box.offsetHeight || 1 : 1;
    let lo=0,hi=rows.length;
    while(lo<hi) {
      const mid=(lo+hi)>>>1;
      if(rows[mid].getBoundingClientRect().bottom<=edge) lo=mid+1;
      else hi=mid;
    }
    const anchors=[];
    for(let i=lo;i<rows.length && i<lo+3;i++){
      const row=rows[i];
      anchors.push([row.dataset.key,(row.getBoundingClientRect().top-edge)/scale]);
    }
    return {top:box.scrollTop,anchors};
  }
  function restorePosition(C,position,delta) {
    const box=C.dom.list;
    for(const [key,offset] of position.anchors) {
      const row=C.nodes[key]?.node;
      if(!row || !box.contains(row))continue;
      const bounds=box.getBoundingClientRect();
      const scale=box.offsetHeight ? bounds.height/box.offsetHeight || 1 : 1;
      const change=(row.getBoundingClientRect().top-bounds.top)/scale-offset;
      if(Math.abs(change)>.5)box.scrollTop=Math.round(box.scrollTop+change);
      return;
    }
    box.scrollTop=position.top+delta;
  }
  function paintList(toBottom,resume) {
    var C = S.chat, box = C && C.dom && C.dom.list; if (!box || !box.isConnected) return;
    const stick=toBottom || (!resume && following(C));
    const position=stick?null:resume||readingPosition(box);
    const prevH=!stick && C.keepFromTop ? box.scrollHeight : 0;
    let lastAt=0, lastDay='', readId=0, n=0;
    const rows=[],cache={};
    if (C.loading) rows.push(el('p.lk-loading', { role: 'status', text: '讀取訊息…' }));
    if (C.info && C.info.kind === 'direct') for (var k = C.msgs.length - 1; k >= 0; k--) { var x = C.msgs[k]; if (isMine(x) && !x.recalled && x.kind !== 'system') { readId = x.id; break; } }
    const sources=new Map(), shown=[];
    const pairs=directedPairs(C.id,C.msgs,sources);
    const ownBubbles=LK && main.classList.contains('custom-bubbles');
    C.msgs.concat(C.pend).forEach(function (m) {
      if (m.recalled) { C.askedHere?.delete(m.id); return; }
      var t=+new Date(m.at) || Date.now(), dk=dayKey(t);
      if (dk!==lastDay || t-lastAt>6e5) {
        rows.push(sepNode(t,dk!==lastDay));
        shown.push(null);
      }
      lastDay=dk; lastAt=t; n++;
      const read=m.id && m.id===readId ? (m.id<=C.seen?'已讀':m.id<=C.delivered?'已送達':'已傳送') : '';
      const entry=msgNode(m,read,pairs.get(m.id),sources,cache);
      if (!LK || m.kind==='system') {
        rows.push(entry.node);
        shown.push(null);
        return;
      }
      const mine=!!(m.pending || isMine(m)), bot=m.kind==='bot';
      // Reuse the *outer* element too. Wrapping a connected message
      // again would detach its selection, player or focused control.
      // A change of theme or custom bubbles clears the row cache.
      if (!entry.outer) entry.outer=ownBubbles && !bot ? entry.node : LK.wrap(entry.node,'all');
      rows.push(entry.outer);
      shown.push({entry,mine,key:[mine,bot,m.sender,m.meta?.key].join()});
    });
    // A neighbour may have changed while the row content stayed intact.
    // Only update the ends of affected groups.
    shown.forEach(function (x,i) {
      if (!x) return;
      const first=shown[i-1]?.key!==x.key, last=shown[i+1]?.key!==x.key;
      const shape=Number(x.mine)*4+Number(first)*2+Number(last);
      if (x.entry.shape===shape) return;
      LK.dress(x.entry.node,{mine:x.mine,first,last});
      x.entry.shape=shape;
    });
    if (!C.loading && !n) rows.push(el('div.lk-empty.small', null, [el('h2', { text: '還沒有訊息' }), el('p', { text: '說聲嗨吧。' })]));
    reconcileRows(box,rows);
    C.nodes=cache;
    if (stick) {
      pinBottom(C);
      if (toBottom) C.fresh=0;
    } else {
      C.atBottom=false;
      restorePosition(C,position,prevH?box.scrollHeight-prevH:0);
    }
    C.keepFromTop = false;
    paintOlder(C);
    paintPill();
  }
  // Neither the loading indicator nor a failed read should rebuild the
  // room, move the first message or change the native scroll height.
  function paintOlder(C) {
    const d=C.dom;
    if (!d?.list.isConnected) return;
    const away=d.list.scrollTop>=90;
    if (C.older && !d.loadingRow) {
      d.loadingRow=el('div.lk-older.lk-retry-older',{role:'status',text:'載入更早的訊息…'});
      d.retryOlder.before(d.loadingRow);
    }
    if (!C.older && d.loadingRow) {
      d.loadingRow.remove();
      d.loadingRow=null;
    }
    if (d.loadingRow && d.loadingRow.hidden!==away) d.loadingRow.hidden=away;
    const hidden=!C.retryOlder || away;
    if (d.retryOlder.hidden!==hidden) d.retryOlder.hidden=hidden;
  }
  function paintPill() {
    var C = S.chat; if (!C || !C.dom) return; var p = C.dom.pill;
    if (C.fresh > 0 && !C.atBottom) { clear(p); add(p, [svg('down'), C.fresh + ' 則新訊息']); p.hidden = false; } else p.hidden = true;
  }
  function onScroll(e) {
    const C=S.chat,b=C?.dom?.list;
    if (!b?.isConnected || b!==e.currentTarget || !b.clientHeight || top().v!=='chat') return;
    const was=C.atBottom;
    // A native scroll event can arrive before ResizeObserver.
    if (latest(b)) {
      C.atBottom=true; C.lastEnd=b.scrollTop;
      C.lastHeight=b.clientHeight; C.lastWidth=b.clientWidth;
    } else if (following(C)) pinBottom(C);
    if (C.atBottom && (!was || C.fresh)) { C.fresh=0; paintPill(); markRead(); }
    if (C.retryOlder || C.older) paintOlder(C);
    else if (b.scrollTop < 90 && C.more && !C.loading) loadOlder();
    if (C.watcher) C.watcher.poke();
  }
  function loadOlder() {
    var C = S.chat; if (!C || !C.msgs.length) return;
    const cleared=C.cleared;
    if (!C.more || C.older || C.loading)return;
    C.retryOlder=false;
    C.older=true;
    paintOlder(C);
    const opts={before:C.msgs[0].id,limit:40};
    async function earlier() {
      // A page can predate both an edit and the room read it triggered.
      // Check the highest revision already seen by the watcher too. Avoid
      // painting obsolete text, even briefly, while a replacement loads.
      for (let i=0;i<3;i++) {
        const r=await L.messages(C.id,opts);
        if (S.chat!==C || C.cleared!==cleared || !r.rev ||
            Number(r.rev)>=Math.max(C.info?.rev||0,C.revision||0)) return r;
      }
      throw new Error('聊天內容正在更新，請再往上捲動讀取。');
    }
    earlier().then(function (r) {
      if (S.chat !== C) return;
      C.older=false;
      // A page issued before a clear belongs to the old history window.
      if (C.cleared!==cleared) {paintOlder(C);return;}
      C.more = !!r.more; C.msgs = (r.messages || []).concat(C.msgs); C.keepFromTop = true;
      paintReply(C);paintList();
    }, function (e) {
      if (S.chat!==C) return;
      C.older=false;
      C.retryOlder=C.cleared===cleared && C.more;
      paintOlder(C);
      if (C.retryOlder) fail(e);
    });
  }
  function markRead() {
    var C = S.chat; if (!C || L.hidden() || top().v!=='chat' || !C.msgs.length || !C.dom?.list.clientHeight || !following(C)) return; var last = C.msgs[C.msgs.length - 1].id;
    if (last <= C.readUp) return; C.readUp = last;
    L.read(C.id, last).catch(function () { if (C.readUp === last) C.readUp = 0; });
  }
  /** 新訊息進來（輪詢拿到的，或自己剛送出、伺服器回的那一則） */
  function onIncoming(list, polled) {
    var C = S.chat; if (!C) return;
    var have = {}, added = [], other = 0; C.msgs.forEach(function (m) { have[m.id] = m; });
    list.forEach(function (m) {
      if (have[m.id] || (C.cleared && m.id<=C.cleared)) return;
      if (m.kind === 'system' && m.meta) {
        if (m.meta.recall) {
          lookupSession?.invalidate();
          TOPW?.WarmthGuests?.retract?.(C.id,m.meta.recall);
        }
        if (m.meta.recall && have[m.meta.recall]) Object.assign(have[m.meta.recall],{recalled:true,body:'',meta:{}});
        if (m.meta.packet && C.info && C.info.kind === 'direct') pkDone(m.meta.packet, true);   // 私聊的紅包、轉帳只有一份：有人領了就是結束了
      }
      if (m.cid && m.sender===S.me.id) {
        // Realtime may confirm the insert even if the outbound HTTP reply
        // disappears. Only this tab's still-pending, exact receipt can
        // wake a role. Loading old messages on another device never does.
        const pending=C.pend.find(p=>p.cid===m.cid);
        notifyReceipt(C,pending,m,true);
        C.pend = C.pend.filter(function (p) { return p.cid !== m.cid; });
      }
      C.msgs.push(m); have[m.id] = m; added.push(m);
      if (!isMine(m) && m.kind !== 'system') other++;
    });
    if (!added.length) return;
    if (polled && C.guestCfg && added.some(m=>m.kind==='text'||m.kind==='bot'||m.meta?.recall)) {
      guests()?.arrived?.(C.id,uid(),Math.max(...added.map(m=>m.id)));
    }
    if (added.some(m=>m.kind==='system' && m.meta?.recall)) { C.nodes={};paintReply(C); }
    C.msgs.sort(function (a, b) { return a.id - b.id; });
    C.questions?.accept(C.msgs);
    var visible = top().v === 'chat' && C.dom && C.dom.list.isConnected;
    if (visible && following(C)) { paintList(true); markRead(); }
    else { C.fresh += other; if (visible) paintList(); }
    return true;
  }

  // 一則訊息的畫面（同一則沒變就用上次做好的，不重建圖片）
  function msgNode(m, read, pair, sources, cache) {
    const ref=sources.get(m.reply || (m.pending && m.meta?.reply));
    const unconfirmed=questionUnconfirmed(S.chat,m,pair);
    var C = S.chat, key = m.id ? 'm' + m.id : 'p' + m.cid, ver = [m.state || '', read || '', unconfirmed, pair?.id || '', ref?.id || '', ref?.edited || '', C.nameVer, m.err || '', C.voiceOpen[key] ? 1 : 0, m.meta && m.meta.packet ? (pkDone(m.meta.packet) ? 1 : 0) : ''].join('|');
    const c=C.nodes[key];
    cache[key]=c?.ver===ver ? c : {ver,node:buildMsg(m, read, key, pair, sources, unconfirmed)};
    return cache[key];
  }
  function stickerChar(id) {
    var m = /^u([0-9a-f]{2,6}(?:-[0-9a-f]{2,6}){0,7})$/i.exec(String(id || '')); if (!m) return '';
    try { return String.fromCodePoint.apply(null, m[1].split('-').map(function (h) { var n = parseInt(h, 16); if (!(n > 0x20 && n <= 0x10FFFF)) throw new Error('x'); return n; })); } catch (e) { return ''; }
  }
  // Only allow inline typography. No raw HTML, link attributes, external images or embeds.
  function formatted(text) {
    const parts=String(text||'').split(/(\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|\*[^*\n]+\*)/g);
    return parts.map((s,i)=>{
      if (i%2===0) return s;
      const tag=s.startsWith('**')?'strong':s.startsWith('~~')?'del':s.startsWith('`')?'code':'em';
      const skip=tag==='strong'||tag==='del'?2:1;
      return el(tag,{text:s.slice(skip,-skip)});
    });
  }
  function reactions(C,m) {
    openSheet('表情回應',el('div.lk-reactions.picker',null,
      ['👍','❤️','😂','😮','😢','🙏'].map(emoji=>{
        const mine=m.reactions?.some(v=>v.mine && v.emoji===emoji);
        const b=el('button',{'aria-pressed':String(!!mine),text:emoji});
        b.onclick=async()=>{
          if (C!==S.chat || b.disabled) return;
          b.disabled=true;
          try {
            const next=await L.rpc('react',{p_id:m.id,p_emoji:mine?null:emoji});
            if (C!==S.chat) return;
            if (b.isConnected) closeSheet();
            m.reactions=next;delete C.nodes['m'+m.id];paintList();
          } catch(e){fail(e);} finally {b.disabled=false;}
        };
        return b;
      })
    ));
  }
  function buildMsg(m, read, key, pair, sources, unconfirmed) {
    var C = S.chat, meta = m.meta || {};
    if (m.kind === 'system') return el('div.lk-sys' + (LK ? '.cr-sys' : '') + (meta.packet ? '.pk' : ''), { 'data-id': m.id }, el('span', { text: m.body || '' }));
    var mine = m.pending || isMine(m), bot = m.kind === 'bot', group = C.info && C.info.kind === 'group', g = bot ? seatFor(C,m.sender,meta.key) : null;
    var name = bot ? (meta.name || '角色') : memName(m.sender), who = null, bub, kids = [];
    if (bot) who = el('div.lk-who', null, [el('b', { text: name }), el('span', { text: 'AI 角色 · 由 ' + (m.sender === S.me.id ? '你' : memName(m.sender)) + ' 帶來' })]);
    else if (group && !mine) who = el('div.lk-who', null, el('b', { text: name }));
    var k = m.kind;
    if (k === 'activity') bub=together.card(m);
    else if (k==='asset') {
      const type = meta.mime?.split('/')[0], desc = ({image:meta.mime==='image/gif'?'GIF':'原圖',audio:'音訊',video:'影片'})[type] || '檔案';
      bub=el('button.lk-bub.lk-invite',{'data-a':m.pending?'noop':'asset','data-menu':'1','data-id':m.id},[
        el('small',{text:desc+' · '+Math.ceil((meta.size||meta.data?.length*.75||0)/1024)+' KB'}),
        el('b',{text:media.label(meta)}), el('span',{text:m.pending?'上傳中':'點按載入  ›'})
      ]);
    }
    else if (k === 'text' || k === 'bot') bub = el('div.lk-bub', { tabindex: '0', 'data-menu': '1' },formatted(m.body));
    else if (k === 'voice') {
      var dur = Math.max(1, Math.min(60, Number(meta.dur) || 1)), bars = el('i.lk-bars', { 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i'), el('i')]);
      bub = el('button.lk-bub.voice', { 'data-a': 'voice', 'data-menu': '1', style: '--w:' + (104 + Math.min(96, dur * 4)) + 'px', 'aria-label': '語音訊息，' + dur + ' 秒，點一下念出來並顯示文字', 'aria-expanded': C.voiceOpen[key] ? 'true' : 'false' }, [svg('play'), bars, el('span.wk-num', { text: dur + '″' })]);
      kids.push(bub); bub = null;
      if (C.voiceOpen[key]) kids.push(el('div.lk-vtext', { text: m.body || '' }));
    } else if (k === 'sticker') {
      var ch = stickerChar(meta.id), simg = L.okImg(meta.img);
      if (simg) { var si = document.createElement('img'); si.alt = meta.name ? '表情：' + meta.name : '表情'; si.loading='lazy'; si.src = simg; bub = el('div.lk-stk', { 'data-menu': '1', tabindex: '0' }, si); }
      else bub = el('div.lk-stk' + (ch ? '.emo' : ''), { 'data-menu': '1', tabindex: '0', role: 'img', 'aria-label': '表情' + (meta.name ? '：' + meta.name : ''), text: ch || '[表情' + (meta.name ? '：' + meta.name : '') + ']' });
    } else if (k === 'image') {
      var u = L.okImg(meta.img);
      if (u) {
        var w = Number(meta.w) || 4, h = Number(meta.h) || 3, r = Math.max(0.5, Math.min(2, w / h)), bw = r >= 1 ? 208 : Math.round(208 * r), im = document.createElement('img');
        im.alt = '圖片'; im.loading='lazy'; im.src = u;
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
    if (m.reply || m.pending && meta.reply) {
      const id=m.reply || meta.reply;
      const ref=m.pending && m.destination?.ref;
      const orig=ref?directSource(C,m.destination):sources?sources.get(id):C.msgs.find(x=>x.id===id && !x.recalled);
      if (ref && (!orig || m.restore))
        kids.unshift(el('small.lk-quote',{text:m.restore?'請重新核對引用':'引用已變更或無法讀取'}));
      else kids.unshift(el('button.lk-quote',{'data-a':'jump','data-id':id,text:orig?'引用 · '+summary(orig):'查看原訊息'}));
    }
    if (!m.recalled && k==='text' && meta.to_guest) {
      const label = '點名 ' + directName(meta.to_guest);
      kids.unshift(pair
        ? el('button.lk-directed.lk-quote',{'data-a':'jump','data-id':pair.id,text:label+' · 看回覆'})
        : el('small.lk-directed',{text:label}));
    }
    if (!m.recalled && bot && Number.isSafeInteger(meta.answered)) {
      const who = pair && (pair.sender === S.me.id ? '你' : memName(pair.sender));
      kids.unshift(el('button.lk-quote',{'data-a':'jump','data-id':meta.answered,
        text:'回覆這次點名' + (who ? ' · ' + who : '')}));
    }
    if (bub) kids.push(bub);
    if (m.reactions?.length) kids.push(el('div.lk-reactions',null,m.reactions.map(v=>{
      const b=el('button',{'aria-pressed':String(v.mine),text:v.emoji+' '+v.n});
      b.onclick=()=>reactions(C,m);
      return b;
    })));
    if (m.edited) kids.push(el('small.lk-st',{text:'已編輯'}));
    if (unconfirmed) kids.push(el('small.lk-st.bad',{
      role:'status','data-answer-missing':'',text:paceCopy().unconfirmed
    }));
    var st = null;
    if (m.pending && m.state === 'failed') st = el('div.lk-st.bad', null, [el('span', { text: m.err || '沒送出去' }), el('button.lk-retry', { 'data-a': m.restore?'restore-ask':'retry-msg', 'data-cid': m.cid, text: m.restore?'取回文字':'重試' }), el('button.lk-retry', { 'data-a': 'drop-msg', 'data-cid': m.cid, text: m.kind === 'redpacket' || m.kind === 'transfer' ? '取消並退回' : '刪除' })]);
    else if (m.pending) st = el('div.lk-st', { text: '傳送中…' });
    else if (read) st = el('div.lk-st', { text: read });
    var avn = null;
    if (!mine) {
      avn = bot ? av(name, g && g.avatar, 36) : av(name, C.mem[m.sender] && C.mem[m.sender].avatar, 36);
      if (!bot && group) { var ab = el('button.lk-avb', { 'data-a': 'member', 'data-id': m.sender, 'aria-label': name + ' 的資料' }, avn); avn = ab; }
    }
    if (LK) {
      // 名字與時間：群裡一定寫；私聊跟自己這一側只有本來就會寫的主題（夜談、緞帶、掌機、照片底的幾款）才看得到
      const at = el('span.cr-ht', { text: hm(+new Date(m.at) || Date.now()) });
      if (mine) { who = el('div.cr-hd', null, [el('b.cr-name', { text: LK.meName() }), at]); avn = el('span.cr-av.cr-meav', { 'aria-hidden': 'true', style: LK.meShown() ? null : 'display: none' }, [el('span'), av(S.me.nickname || LK.meName(), S.me.avatar, 36)]); }
      else if (who) who.appendChild(at); else who = el('div.cr-hd.gk-dm', null, [el('b', { text: name }), at]);
      mark(who, 'cr-hd'); mark(who?.firstChild, 'cr-name'); mark(st, 'cr-meta');
      if (avn && !mine) { avn = el((bot || !group ? 'span' : 'button') + '.sf.cr-av', bot || !group ? { 'aria-hidden': 'true' } : { 'data-a': 'member', 'data-id': m.sender, 'aria-label': name + ' 的資料' }, [el('span', { 'aria-hidden': 'true' }), avn.matches('.lk-avb') ? avn.firstChild : avn]); }
      // 這位好友自己選過氣泡顏色（氣泡工坊）：真人的那幾則不套主題的泡泡
      if (bub === null || bub?.classList.contains('lk-bub')) { const b = bub || kids.find(k => k.classList.contains('lk-bub')); if (b && !b.matches('.lk-invite,.dim') && (bot || !main.classList.contains('custom-bubbles'))) mark(b, 'xp-bub'); }
    }
    var a = { 'data-key': key }; if (m.id) a['data-id'] = m.id; if (m.cid && m.pending) a['data-cid'] = m.cid;
    return el('div.lk-msg' + (mine ? '.me' : '') + (bot ? '.bot' : '') + (m.pending ? (m.state === 'failed' ? '.failed' : '.pending') : ''), a, [mine ? null : avn, el(LK ? 'div.lk-col.cr-col' : 'div.lk-col', null, [who].concat(kids, [st])), mine ? avn : null]);
  }

  // ---------- 送出 ----------
  // One explicitly selected seat for the next public text. Persist only in
  // this tab's room draft. Stale grants block sending until the user
  // reselects or removes the destination, never silently broadcast as plain.
  function seatFor(C,owner,key) {
    return C.info?.guests?.find(g=>g.owner===owner && g.key===key);
  }
  function directReady(C,to) {
    const active=seatFor(C,to.owner,to.key);
    return C.info?.kind==='group' && C.scope?.enabled === true && C.scope.consent === true &&
      !!to.epoch && C.scope.epoch===to.epoch && !!to.key && active?.name===to.name &&
      !C.mem?.[to.owner]?.blocked && C.scope.guests?.some(g=>g.owner===to.owner && g.key===to.key && g.name===to.name);
  }
  function directName(to) {
    return to.name+' · '+(to.owner===uid()?'你':memName(to.owner))+'帶來';
  }
  // A tab draft stores the receipt and edit time, never a second copy
  // of the quoted text. Resolve it from this room after every reopen.
  function directSource(C,to,pairs) {
    const ref=to?.ref;
    if (!ref || !Number.isSafeInteger(ref.id) || ref.id<=0) return;
    const row=C.msgs.find(m=>m.id===ref.id && m.room===C.id && !m.pending && !m.recalled);
    if (!row || (row.edited||null)!==ref.edited) return;
    if (!ref.follow) return row;
    const g=row.meta?.to_guest;
    if (row.kind!=='text' || !g || g.owner!==to.owner || g.key!==to.key || g.name!==to.name) return;
    if (ref.via!=null) {
      if ((pairs||directedPairs(C.id,C.msgs)).get(ref.via)!==row) return;
      const via=C.msgs.find(m=>m.id===ref.via);
      if (row.edited && !(Date.parse(row.edited)<=Date.parse(via?.at))) return;
    }
    return row;
  }
  function followTarget(C,m,pairs) {
    if (m.pending || m.recalled || m.room!==C.id) return;
    const via=m.kind==='bot'?m.id:null;
    const question=via?pairs?.get(via):m;
    const seat=question?.meta?.to_guest;
    if (!seat || question.kind!=='text') return;
    const to={owner:seat.owner,key:seat.key,name:seat.name,epoch:C.scope?.epoch,
      ref:{id:question.id,edited:question.edited||null,via,follow:true}};
    if (!directReady(C,to) || directSource(C,to,pairs)!==question) return;
    return to;
  }
  // Only the question's author can inspect the interval. Both rows have to
  // be in this room now. Never infer a pair from names or a device clock.
  function questionPace(C,m,pairs) {
    if (!C || C.refreshError || C.scope?.unverified || !S.me?.id ||
        C.info?.me?.id!==S.me.id || !pairs) return;
    const other=pairs.get(m.id);
    if (!other || pairs.get(other.id)!==m) return;
    const [q,a]=m.kind==='text'?[m,other]:[other,m];
    if (q.sender!==S.me.id || q.edited || a.edited || !C.mem?.[a.sender] ||
        !directReady(C,{...q.meta.to_guest,epoch:C.scope?.epoch}) ||
        typeof a.body!=='string' || typeof q.at!=='string' || typeof a.at!=='string') return;
    // The API emits timestamptz. Legacy values without an offset would be
    // interpreted in the reader's time zone and can cross a DST boundary.
    const stamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
    if (!stamp.test(q.at) || !stamp.test(a.at)) return;
    const ms=Date.parse(a.at)-Date.parse(q.at);
    if (!Number.isSafeInteger(ms) || ms<=0) return;
    const count=Array.from(a.body.trim()).length;
    if (!count) return;
    return {ms,wpm:Math.round(count*120000/ms)/10};
  }
  function showQuestionPace(C,m,valid,login,epoch,copy) {
    const read=()=>valid() && login() && !L.hidden() && W?.isCurrentProfile?.()!==false &&
      C.scope?.epoch===epoch && questionPace(C,m,directedPairs(C.id,C.msgs));
    const timing=read();
    if (!timing) return toast(copy.unavailable);
    const {ms,wpm}=timing, elapsed=ms<1000?ms+copy.ms:(ms/1000).toFixed(2)+copy.sec;
    const lines=el('div',{'data-question-pace':''},[
      el('p.lk-p',{text:copy.interval+' '+elapsed}),
      el('p.lk-p',{text:copy.estimate+' '+(wpm||'<0.1')+' WPM'}),
      el('p.lk-fine',{text:copy.between}),
      el('p.lk-fine',{text:copy.unit})
    ]);
    const hide=()=>{if (shOpen?.checkSource===check) closeSheet();};
    const check=()=>{
      const next=read();
      if (!next || next.ms!==ms || next.wpm!==wpm) hide();
    };
    const covered=['visibilitychange','wos:hidden','wos:covered'];
    openSheet(copy.replyTime,lines,{onClose(){
      lines.remove();
      for (const ev of covered) document.removeEventListener(ev,hide);
      window.removeEventListener('pagehide',hide);
    }});
    shOpen.checkSource=check;
    shOpen.checkPace=check;
    for (const ev of covered) document.addEventListener(ev,hide);
    window.addEventListener('pagehide',hide);
  }
  function askSame(C,to,valid) {
    const question=directSource(C,to), sender=uid();
    if (!question || !valid() || !directReady(C,to)) return toast('無法核對原提問，請重新選擇');
    const source=question.body;
    const controller=new AbortController();
    const status=el('p.lk-fine',{role:'status'});
    const button=el('button.wk-btn',{'data-a':'sheet-fn','data-f':'useQuestion',text:'帶入輸入列'});
    openSheet('問同一位角色',[
      el('p.lk-p',{text:directName(to)}),
      el('p.lk-p',{text:'引用原提問 · '+summary(question)}),
      el('p.lk-fine',{text:'保留你寫的文字，換成這次的引用和點名。按送出後全群可見。'+
        (sender===to.owner?'':'若由官方模型離線代答，會使用你的對話額度。')}),
      status,el('div.lk-acts',null,[el('button.wk-btn-ghost',{'data-a':'sheet-close',text:'取消'}),button])
    ],{onClose:()=>{controller.abort();delete sheetFns.useQuestion;}});
    const token=shTok;
    const current=()=>token===shTok && S.chat===C && uid()===sender && C.dom.inp.isConnected;
    shOpen.checkSource=()=>{
      if (current() && (!valid() || !directReady(C,to) || directSource(C,to)!==question || question.body!==source)) {
        closeSheet();toast('原提問或授權已變更，請重新選擇');
      }
    };
    sheetFns.useQuestion=()=>{
      if (!current() || button.getAttribute('aria-disabled')==='true') return;
      status.textContent='正在核對引用與群組授權…';
      run(button,Promise.all([L.rpc('ai',{p_room:C.id},controller.signal),
        L.rpc('manage',{p_id:to.ref.id,p_action:'get'},controller.signal)])).then(([grant,row])=>{
        if (!current()) return;
        if (!valid() || !directReady(C,to) || directSource(C,to)!==question || !grant?.enabled ||
            !grant.consent || grant.epoch!==to.epoch ||
            !grant.guests?.some(g=>g.owner===to.owner && g.key===to.key && g.name===to.name) ||
            !row || row.id!==to.ref.id || row.room!==C.id || row.recalled || row.body!==source ||
            (row.edited||null)!==to.ref.edited) {
          closeSheet();toast('原提問或授權已變更，請重新選擇');return;
        }
        C.reply=to.ref.id;
        selectDirect(C,to);paintReply(C);closeSheet();setPanel('');C.dom.inp.focus();
      },e=>{
        if (!current()) return;
        if (/^LINK_/.test(e.code||'')) {closeSheet();fail(e);return;}
        status.textContent='無法核對，請確認連線後再試。';
      });
    };
  }
  function selectDirect(C,to) {
    const m=C.reply && C.msgs.find(x=>x.id===C.reply && !x.recalled);
    if (to && !to.ref && C.reply && !m) return toast('請先取消無法讀取的引用');
    if (to && !to.ref && m) to={...to,ref:{id:m.id,edited:m.edited||null}};
    C.toGuest=to;
    try {
      if(to) sessionStorage.setItem(draftKey(C)+'.seat',JSON.stringify(to));
      else sessionStorage.removeItem(draftKey(C)+'.seat');
    } catch { /* The in-memory selection is still checked at send time. */ }
    paintDirect(C);
  }
  function paintDirect(C) {
    C.dom?.mentions?.hint();
    C.dom?.mentions?.update();
    const chip=C.dom?.direct,to=C.toGuest;
    if(!chip) return;
    chip.hidden=!to;
    clear(chip);
    if(!to)return;
    const ok=directReady(C,to),loading=!C.info||!C.scope;
    const title=loading?'正在確認點名':ok?'只請這位回覆':'請重新選擇角色';
    chip.classList.toggle('invalid',!ok&&!loading);
    chip.setAttribute('aria-label','取消點名 · '+directName(to));
    add(chip,[el('span',null,[el('strong',{text:title+' · '+to.name}),
      el('small',{text:(to.owner===uid()?'你':memName(to.owner))+'帶來 · 全群可見'})]),
      el('b',{'aria-hidden':'true',text:'×'})]);
  }
  function questionSeats(C) {
    if (!C || S.chat !== C || C.info?.kind !== 'group') return [];
    return (C.info.guests || []).map(g=>({
      owner:g.owner,key:g.key,name:g.name,epoch:C.scope?.epoch,label:directName(g)
    })).filter(to=>C.mem?.[to.owner] && directReady(C,to));
  }
  // Only an explicit choice creates a destination. A name is a local filter,
  // never an identity, an authorization or an instruction to send a message.
  function quickMention(C,input) {
    const box=el('div.lk-at',{id:'lk-at',hidden:true});
    const choices=el('div.lk-at-choices',{role:'group','aria-label':'選擇要點名的角色'});
    add(box,[el('div.lk-at-hint',{id:'lk-at-hint',text:'點選才指定 · 全群可見 · 離線代答會用你的額度'}),choices]);
    const user=uid(),placeholder=input.placeholder;
    let composing=false,dismissed=false,signature='';
    function hint(){
      const suggest=!C.toGuest && user===uid() && C.scope?.enabled && C.scope.consent && questionSeats(C).length;
      const next=suggest?placeholder+'  @ 點名':placeholder;
      if(input.placeholder!==next) input.placeholder=next;
    }
    const normalize=s=>String(s).normalize('NFKC').toLowerCase();
    function word() {
      if (composing || dismissed || C.toGuest || C.panel || S.chat!==C || uid()!==user ||
          C.dom?.inp!==input || C.info?.kind!=='group' || !C.info.guests?.length) return null;
      // Limit shortcuts to the first token. Keep email addresses, an ordinary
      // occurrence of @ inside a sentence and everything after the separator.
      return /^[ \t　]*[@＠]([^\s@＠,，:：、]{0,64})(?=$|[\s,，:：、])[,，:：、]?[ \t　]*/u.exec(input.value);
    }
    function hide() {
      if (box.hidden) return;
      box.hidden=true;
      input.removeAttribute('aria-describedby');
      clear(choices);
      signature='';
    }
    function choose(button,to) {
      const m=word();
      if (!m || !choices.contains(button) || !box.isConnected || C.draft!==input.value ||
          !normalize(to.name).startsWith(normalize(m[1]))) return;
      if (!C.mem?.[to.owner] || !directReady(C,to) || directName(to)!==to.label) {
        update();
        return toast('角色或群組授權已變更，請重新選擇');
      }
      const {owner,key,name,epoch}=to;
      selectDirect(C,{owner,key,name,epoch});
      if (!C.toGuest) return;
      // When a complete name contains spaces, remove the whole exact name.
      // Never drop an unmatched word from the message.
      const at=input.value.search(/[@＠]/u)+1, rest=input.value.slice(at);
      const end=rest.startsWith(name) && /^(?:$|[\s,，:：、])/u.test(rest.slice(name.length))
        ? at+name.length+rest.slice(name.length).match(/^[,，:：、]?[ \t　]*/u)[0].length
        : m[0].length;
      input.value=input.value.slice(end);
      draft(C,input.value);grow();
      if (!input.value) status(C,'stop');
      input.focus({preventScroll:true});
      input.setSelectionRange(input.value.length,input.value.length);
    }
    function update() {
      const m=word();
      if (!m) return hide();
      const query=normalize(m[1]);
      const matches=questionSeats(C).filter(to=>normalize(to.name).startsWith(query));
      if (!matches.length) return hide();
      const key=JSON.stringify(matches);
      if (signature===key) return;
      signature=key;
      clear(choices);
      for (const to of matches) {
        const b=el('button.lk-at-choice',{'aria-label':'點名 '+to.label},[
          el('b',{text:to.name}),el('small',{text:(to.owner===user?'你':memName(to.owner))+'帶來'})
        ]);
        b.addEventListener('click',()=>choose(b,to));
        choices.append(b);
      }
      input.setAttribute('aria-describedby','lk-at-hint');
      box.hidden=false;
      choices.scrollLeft=0;
      if (following(C)) pinBottom(C);
    }
    input.addEventListener('compositionstart',()=>{composing=true;hide();});
    input.addEventListener('compositionend',()=>{composing=false;dismissed=false;update();});
    input.addEventListener('input',()=>{dismissed=false;});
    function keydown(e) {
      if (composing || e.isComposing || e.keyCode===229) {
        if (e.key==='Enter') e.stopImmediatePropagation();
        return;
      }
      if (box.hidden || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      let focus;
      if (e.key==='Escape') {dismissed=true;hide();focus=input;}
      else if (e.target===input) {
        if (e.key!=='ArrowDown' || input.selectionStart!==input.value.length) return;
        focus=choices.firstElementChild;
      } else if (e.key==='ArrowLeft') focus=e.target.previousElementSibling || choices.lastElementChild;
      else if (e.key==='ArrowRight') focus=e.target.nextElementSibling || choices.firstElementChild;
      else if (e.key==='ArrowDown'||e.key==='ArrowUp') focus=input;
      if (focus) {e.preventDefault();e.stopPropagation();focus.focus();}
    }
    input.addEventListener('keydown',keydown);
    choices.addEventListener('keydown',keydown);
    return {box,update,hint};
  }
  async function askTwo(C, first) {
    if (S.chat !== C || !directReady(C,first)) return toast('群組授權已變更，請重新確認');
    const sender=uid(), root=el('div.lk-questions',{tabindex:'-1'});
    const current=()=>S.chat===C && sender===uid();
    const close=()=>{ if (shOpen?.questions===C.questions) closeSheet(); };
    root.append(el('p.lk-fine',{role:'status',text:'正在核對群組角色…'}));
    openSheet('分別問兩位',root,{cls:'lk-practice',onClose:()=>C.questions?.close()});
    const token=shTok;
    try {
      const [mod]=await Promise.all([
        import(new URL('link-questions.mjs',document.baseURI).href),scope(C)
      ]);
      if (!current() || token!==shTok) return;
      if (!C.questions) C.questions=mod.channel({
        room:C.id,sender,id:L.clientId,title:chatTitle,
        seats:()=>current()?questionSeats(C):[],
        receipt:directReceipt,close,
        refresh:()=>{ if (current()) scope(C).catch(()=>{}); },
        watch:()=>{ if (current()) C.watcher?.now(); },
        send:(args,signal)=>L.rpc('direct_pair',args,signal),
        accept:rows=>{
          if (!current()) return;
          if (shOpen?.questions===C.questions) closeSheet();
          onIncoming(rows,false);
          C.watcher?.now();
          for (const m of rows) guestNudge(C,m);
          toast('已送出兩則提問');
        }
      });
      shOpen.questions=C.questions;
      C.questions.open(root,first);
    } catch(e) {
      if (current() && token===shTok) root.replaceChildren(
        el('p.lk-p',{role:'alert',text:'暫時無法核對群組和角色，請確認連線後再試。'}));
    }
  }
  function directOption(C,g,kids) {
    if (C.info.kind!=='group' || !g.key || C.mem[g.owner]?.blocked) return;
    const to={owner:g.owner,key:g.key,name:g.name,epoch:C.scope?.epoch};
    if (!directReady(C,to)) {
      kids.push(el('button.lk-link',{'data-a':'sheet-fn','data-f':'guestScope',text:'點名前請確認 AI 授權'}));
      sheetFns.guestScope=()=>{if(S.chat===C)scope(C,true).catch(fail);};
      return;
    }
    kids.push(el('button.wk-btn',{'data-a':'sheet-fn','data-f':'directGuest',text:'只請這位回覆'}),
      el('p.lk-fine',{text:'下一則文字全群可見，其他 AI 不接話。'+
        (g.mine?'由你開啟的裝置回覆。':'若邀請人啟用離線代答，代答會使用你的對話額度。')}));
    const seats=questionSeats(C);
    const first=seats.find(g=>g.owner===to.owner && g.key===to.key);
    if(first && seats.some(g=>g.owner!==first.owner)){
      kids.push(el('button.wk-btn-ghost',{'data-a':'sheet-fn','data-f':'askTwo',text:'分別問兩位'}));
      sheetFns.askTwo=()=>askTwo(C,first);
    }
    sheetFns.directGuest=()=>{
      if (S.chat!==C || !C.dom?.inp.isConnected || !directReady(C,to)) return toast('角色或群組授權已變更，請重新選擇');
      if (C.toGuest?.ref && !directSource(C,C.toGuest)) return toast('請先取消失效的引用');
      selectDirect(C,to);
      closeSheet();setPanel('');C.dom.inp.focus();
    };
  }
  // The subscription can win the race with the HTTP response. Only use
  // this tab's original, unedited text and the exact quoted line. A replay,
  // a different destination or a receipt received after clearing is inert.
  function groupTextReceipt(C,p,m) {
    if (C.info?.kind!=='group' || p.kind!=='text' || p.destination || !p.cid ||
        !Number.isSafeInteger(m?.id) || m.id<1 || m.id<=(C.cleared||0) ||
        m.kind!=='text' || m.recalled || m.edited || m.meta?.to_guest!=null || m.meta?.answered!=null ||
        m.room!==C.id || p.room!==C.id || m.cid!==p.cid || m.sender!==p.sender ||
        !p.body || m.body!==p.body) return false;
    const quote=p.meta?.reply??null;
    return (m.reply??null)===quote && (quote===null ||
      Number.isSafeInteger(quote) && quote>(C.cleared||0) && quote<m.id);
  }
  function notifyReceipt(C,p,m,fromFeed) {
    if (!p || p.notified || p.sender!==S.me?.id || !C.pend.includes(p)) return;
    if (p.destination) {
      if (!directReceipt(p,m)) return;
    } else if (C.info?.kind==='group' && p.kind==='text') {
      if (!groupTextReceipt(C,p,m)) return;
    } else if (fromFeed) return;
    p.notified=true;
    guestNudge(C,m);
  }
  function directReceipt(p,m) {
    const to=p.destination,sent=m?.meta?.to_guest;
    return !!m?.id && !m.recalled && m.kind==='text' && m.room===p.room && m.sender===p.sender && m.cid===p.cid &&
      (m.reply??null)===(p.meta?.reply??null) &&
      m.body===p.body && sent?.owner===to.owner && sent?.key===to.key && sent?.name===to.name;
  }
  async function sendDirect(p) {
    const to=p.destination;
    const args={p_room:p.room,p_owner:to.owner,p_key:to.key,p_epoch:to.epoch,
      p_body:p.body,p_client_id:p.cid,p_reply:p.meta?.reply||null};
    if (to.ref && to.ref.id!==args.p_reply) throw Object.assign(new Error('請重新確認引用'),{code:'LINK_GONE'});
    const m=to.ref?.follow
      ? await L.rpc('reask',{...args,p_edited:to.ref.edited,p_answer:to.ref.via})
      : await L.rpc('direct_guest',args);
    if(!directReceipt(p,m))
      throw Object.assign(new Error('未收到完整點名回執，請確認後重試'),{code:'LINK_RECEIPT'});
    return m;
  }
  function sendText() {
    var C = S.chat; if (!C || !C.dom) return; var v = C.dom.inp.value.trim(); if (!v) return;
    const to=C.toGuest;
    if (to&&!directReady(C,to)) {
      paintDirect(C);scope(C).catch(()=>{});
      return toast('點名尚未確認，請檢查授權或重新選擇角色');
    }
    if (to?.ref && (C.reply!==to.ref.id || !directSource(C,to))) {
      paintReply(C);return toast('原訊息已變更或尚未載入，請重新引用或取消引用');
    }
    if (to) selectDirect(C,null);
    C.dom.inp.value = ''; draft(C,''); grow();
    status(C,'stop'); queue('text', v, to?{to_guest:{owner:to.owner,key:to.key,name:to.name}}:{},{destination:to});
  }
  function queue(kind, body, meta, o) {
    var C = S.chat; if (!C) return null;
    if (C.reply && !o?.paid && !C.toGuest?.ref) {
      meta={...meta,reply:C.reply}; C.reply=null;paintReply(C);
    }
    var p = { cid: L.clientId(), kind: kind, body: body, meta: meta || {}, at: new Date().toISOString(), sender: S.me.id, pending: true, state: 'sending', paid: (o && o.paid) || 0, room: C.id };
    if(kind==='text' && o?.destination) p.destination=o.destination;
    C.pend.push(p); paintList(true); markRead(); deliver(p);
    return p;
  }
  function deliver(p) {
    var C = S.chat; if (!C || C.id !== p.room) return;
    if (p.state!=='sending') {
      p.state='sending'; p.err=''; p.restore=false; paintList();
    }
    (p.destination?sendDirect(p):L.send(p.room, p.kind, p.body, p.meta, p.cid)).then(function (m) {
      notifyReceipt(C,p,m,false);
      if (S.chat !== C) return;   // 離開聊天室後收到同一則回執，角色仍可接話
      // The send tap already followed the outgoing bubble. Never jump
      // again on a delayed HTTP receipt or duplicate Realtime delivery.
      const pending=C.pend.includes(p);
      if (pending) C.pend=C.pend.filter(x=>x!==p);
      if (!onIncoming([m],false) && pending) paintList();
      if (C.watcher) C.watcher.now();
    }, function (e) {
      if (S.chat !== C) { if (p.paid && /^LINK_/.test(e.code || '')) payTx('in', p.paid, '聯機紅包沒送出，退回'); return; }
      if (e.code==='NET' && !p.paid && (p.tries||0)<2 && C.pend.includes(p)) {
        p.tries=(p.tries||0)+1;
        setTimeout(()=>{if (S.chat===C && C.pend.includes(p)) deliver(p);},1200*p.tries);
        return;
      }
      var final = /^LINK_/.test(e.code || '');
      if (final && p.paid) {            // 伺服器明確拒絕：錢退回這台的遊戲錢包，這一則拿掉
        C.pend = C.pend.filter(function (x) { return x !== p; }); paintList();
        payTx('in', p.paid, (p.kind === 'transfer' ? '聯機轉帳' : '聯機紅包') + '沒送出，退回').then(function () { toast((e.message || '沒送出去') + '，錢已經退回錢包'); }, function () { toast(e.message || '沒送出去'); });
        return;
      }
      if (p.destination?.ref?.follow && !p.tries &&
          ['LINK_GONE','LINK_FORBIDDEN','LINK_BAD','MISSING'].includes(e.code)) p.restore=true;
      if(p.destination && e.code==='MISSING') {
        p.state='failed';p.err=p.destination.ref?.follow?'伺服器尚未支援追問，這則訊息未送出':'伺服器尚未提供指定點名，沒有改用一般訊息';paintList();return;
      }
      p.state = 'failed'; p.err = final ? (e.message || '沒送出去') : '沒送出去（網路）';
      if (p.restore) p.err='未送出 · '+p.err;
      p.final = final; paintList();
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
  function setPanel(p, refresh) {
    var C = S.chat; if (!C || !C.dom) return;
    if (!refresh && C.panel === p) p = '';
    C.panel = p; var box = clear(C.dom.panel); box.hidden = !p;
    C.dom.mentions.update();
    Array.prototype.forEach.call(C.dom.comp.querySelectorAll('[data-p]'), function (b) { b.setAttribute('aria-expanded', b.getAttribute('data-p') === p ? 'true' : 'false'); });
    if (p === 'plus') {
      if (!C.info) {
        add(box, el('p.lk-loading', { role:'status', text:'讀取訊息…' }));
        return;
      }
      const tools=[['photo','圖片','pick-img'],['mic','錄音','record'],['files','檔案','files'],['spark','邀請 AI','guest-new']];
      if (C.info?.kind==='group') tools.push(['schedule','揪團約時間','group-plans']);
      if (C.info?.kind==='group' && W?.go) tools.push(['music','群組電台','group-fm']);
      if (C.info?.peer?.friend) tools.push(['grid','好友聯機'],['draw','一起畫畫'],['study','一起學習'],['music','一起聽歌'],['play','一起看片',null,'video']);
      if (C.info?.peer?.friend && !L.protectedMode()) tools.push(['phone','語音通話','call-voice'],['camera','視訊通話','call-video']);
      tools.push(['play','文字朗讀','voice-new'], ['packet','紅包','packet-new'],['transfer','轉帳','transfer-new']);
      add(box, el('div.lk-grid', null, tools.map(function (x) {
        return el(LK ? 'button.lk-tool.cr-tool' : 'button.lk-tool', { 'data-a': x[2] || 'create-activity', 'data-type': x[3]||x[0] }, [el(LK ? 'span.cr-tool-ic' : 'span', { 'aria-hidden': 'true', style: LK ? 'flex:none' : null }, svg(x[0])), el('b', { text: x[1] })]);
      })));
      paintPlanCounts(C);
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
    if (following(C)) pinBottom(C);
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
  /* 角色回話是外殼那邊的 WarmthGuests（os/link-guests.js）在做：離開這個聊天室、關掉這一頁，TA 都照樣回。
     這一頁只負責：帶進來、請離開之後叫它 sync()；自己送出一句叫 nudge()；標題下面顯示 typing()；收到它送出的那一則馬上畫出來。 */
  var TOPW = (function () { try { var T = window.top; return T !== window && T.location.origin === location.origin && T.WarmthOS ? T : null; } catch (e) { return null; } })();
  function guests() {
    if (!TOPW) return null;                                   // 不在 WARMTH 外殼裡（單獨打開這一頁）：角色沒辦法回話
    if (TOPW.WarmthGuests) return TOPW.WarmthGuests;
    if (!TOPW.__lkGuestsLoad) {                               // 舊版外殼沒有載入：照順序補載（新版 index.html 已經直接載入）
      TOPW.__lkGuestsLoad = 1;
      ['link-api.js', 'link-guests.js'].forEach(function (f) {
        if (f === 'link-api.js' && TOPW.WarmthLink) return;
        var s = TOPW.document.createElement('script'); s.src = new URL(f, location.href).href; s.async = false; TOPW.document.head.appendChild(s);
      });
    }
    return null;
  }
  function guestSync() { var G = guests(); if (G) G.sync(); }
  /** 自己剛送出一句：叫外殼決定要不要接（自己帶來的角色，或主人不在、要請官方模型代說的別人的角色）。引用的是角色說的話：附上是哪個角色 */
  function guestNudge(C, m) {
    var G = guests(); if (!G || !m) return;
    const q=m.reply && C.msgs.find(x=>x.id===m.reply && x.kind==='bot' && !x.recalled && x.meta?.key);
    let hint=q?{replyKey:q.meta.key,replyOwner:q.sender}:null;
    // A group can have two identically named roles, even with the same
    // key. Only nominate the visible seats actually addressed. No roster,
    // avatar, local remark or role profile goes to the receipt checker.
    if (C.info?.kind==='group' && m.kind==='text' && m.meta?.to_guest==null) {
      const text=String(m.body||'').toLowerCase(),calls=[];
      for (const g of C.info.guests||[]) {
        if (g.mine || g.owner===m.sender || !g.name || !g.key || C.mem?.[g.owner]?.blocked) continue;
        const source=q && q.sender===g.owner && q.meta.key===g.key && q.meta.name===g.name ? q.id : null;
        if (source || text.includes(g.name.toLowerCase()))
          calls.push({owner:g.owner,key:g.key,name:g.name,source});
      }
      if (calls.length || q) hint={...hint,calls};
    }
    trackQuestion(C,m);
    G.nudge(C.id,m,hint);
  }
  // Only track verified sends in this open conversation. Never save an
  // unanswered flag in history or count a timeout as a rejected message.
  function trackQuestion(C,m) {
    const seat=m.meta?.to_guest;
    if (m.kind!=='text' || !seat || m.pending || m.recalled || m.edited || m.room!==C.id ||
        !Number.isSafeInteger(m.id) || m.id<=0 || !S.me?.id || m.sender!==S.me.id ||
        C.info?.me?.id!==m.sender || !directReady(C,{...seat,epoch:C.scope?.epoch})) return;
    const here=C.askedHere ||= new Map();
    if (!here.has(m.id)) here.set(m.id,{epoch:C.scope.epoch,login:L.loginGuard(),failed:false});
    if (here.size>32) here.delete(here.keys().next().value);
  }
  function questionUnconfirmed(C,m,pair) {
    const item=C.askedHere?.get(m.id);
    if (!item) return false;
    const seat=m.meta?.to_guest;
    if (pair || m.kind!=='text' || !seat || m.pending || m.edited || m.recalled || m.room!==C.id ||
        !S.me?.id || m.sender!==S.me.id || C.info?.me?.id!==m.sender || !C.mem?.[seat.owner] ||
        C.refreshError || C.scope?.unverified || !directReady(C,{...seat,epoch:item.epoch}) || !item.login()) {
      C.askedHere.delete(m.id);
      return false;
    }
    return item.failed;
  }
  function questionFailed(C,d) {
    const item=C.askedHere?.get(d.id);
    if (d.room!==C.id || !item || item.failed || L.hidden() ||
        W?.isCurrentProfile?.()===false || top().v!=='chat') return;
    const row=C.msgs.find(m=>m.id===d.id);
    if (!row) return;
    item.failed=true;
    if (questionUnconfirmed(C,row,directedPairs(C.id,C.msgs).get(row.id))) paintList();
  }
  function guestTyping(C) { var G = guests(), n = G && C ? G.typing(C.id) : ''; return n ? n + ' 正在輸入…' : ''; }
  if (TOPW) (function () {
    var on = {
      'warmth:guest-typing': function (d) { if (d.room === S.chat.id) paintHead(); },
      'warmth:guest-sent': function (d) { var C = S.chat; if (d.room !== C.id || !d.msg) return; onIncoming([JSON.parse(JSON.stringify(d.msg))], false); shOpen?.pace?.(true); },
      'warmth:guest-unconfirmed': d=>questionFailed(S.chat,d),
      'warmth:guest-pace-clear': d=>{if(d.room===S.chat.id)shOpen?.pace?.(false);},
      'warmth:guest-note': function (d) { if (d.room === S.chat.id && d.text) toast(String(d.text)); }
    }, fns = {};
    Object.keys(on).forEach(function (k) { fns[k] = function (e) { try { if (S.chat && e.detail) on[k](e.detail); } catch (x) { /* 這一頁正在關 */ } }; TOPW.addEventListener(k, fns[k]); });
    window.addEventListener('pagehide', function () { Object.keys(fns).forEach(function (k) { try { TOPW.removeEventListener(k, fns[k]); } catch (e) { /* 略過 */ } }); });
    guests();
  })();
  /** 「我不在時也能聊」的說明：開著、關著各一段（mine＝角色已經在聊天室裡） */
  function awayFine(on, mine) {
    return on
      ? '「我不在時也能聊」開著：只在你核對後上傳這次的人設。修改本機人設不會自動替換。儲存的角色卡只有伺服器讀得到，代答時會送給官方模型處理，群友無法直接讀取。你沒開 WARMTH（關掉、放到背景）或這台還沒設定 AI 時，別人叫到 TA，由餘溫官方模型照角色卡代 TA 說話，費用算叫 TA 的那個人的（扣對方的對話額度）。關掉並連線清除成功後，伺服器才會移除角色卡。'
      : '「我不在時也能聊」關著：' + (mine ? '如果剛關閉，請等伺服器確認清除。離線時仍可能代答。' : '') + '群友能看到的只有 TA 的名字、頭像和說出來的話。你沒開 WARMTH 時 TA 就安靜。打開的話，角色卡（人設）會存到伺服器（只有伺服器讀得到），你不在時由餘溫官方模型代 TA 說話，費用算叫 TA 的那個人的。';
  }
  // Keep private character text only in the current sheet. Validation and
  // sending use the same account, invitation and version. An old shell
  // cannot use a saved preference as permission to republish a new persona.
  function cardAccess(C,key) {
    const owner=uid(), login=L.session()?.id;
    return {owner,valid:()=>W?.isCurrentProfile?.()!==false&&
      !!login&&owner!=='x'&&owner===uid()&&login===L.session()?.id&&
      C===S.chat&&(!key||(C.guestMine?.key===key&&C.guestMine.owner===owner))};
  }
  async function reviewRpc(C,owner,key,op,params={}) {
    let data;
    try{
      const scope={p_room:C.id,p_owner:owner,p_key:key};
      data=op==='keep'
        ?await L.rpc('guest_refresh',{...scope,...params})
        :await L.rpc('guest_review',{...scope,p_op:op,...params});
    }catch(e){
      if(e?.code==='MISSING'){
        if(op==='keep')throw e;
        if(op==='stop')return L.rpc('guest_card',{p_room:C.id,p_key:key,p_persona:null,p_every:false});
        throw new Error('代答卡核對功能等待伺服器更新，請暫時只用本機回覆。');
      }
      throw e;
    }
    if(!data?.version||data.owner!==owner||data.key!==key||data.room!==C.id||
        typeof data.away!=='boolean'||typeof data.every!=='boolean')throw new Error('未收到代答設定，請重新核對。');
    if(op==='keep'&&(!data.away||data.shared!==true||data.managed!==true||data.epoch!==params.p_epoch||
        data.every!==params.p_every||typeof data.version!=='string'||data.version===params.p_expected))
      throw new Error('未收到保留確認，請先核對代答卡');
    return data;
  }
  const cardFlag=room=>(ls('warmth.link.card.'+uid())||{})[room]==='?';
  function clearingCard(room,on){
    const k='warmth.link.card.'+uid(),cs=ls(k)||{};
    if(on)cs[room]='?';else delete cs[room];
    ls(k,cs);
  }
  function cardPreference(C,key,values){
    const st=guestStore(),old=st[C.id];
    if(old?.key!==key)return false;
    const next={...old,...values};
    st[C.id]=next;guestStore(st);
    if(C.guestCfg?.key===key)Object.assign(C.guestCfg,values);
    const check=guestStore()[C.id];
    return check?.key===key&&Object.entries(values).every(([k,v])=>check[k]===v);
  }
  async function localAwayText(C,g,cfg,owner){
    const card=await api('/api/link/card',{body:{characterId:cfg.charId}});
    const persona=String(card?.persona||'').trim().slice(0,1200).replace(/[\ud800-\udbff]$/,'');
    if(/[\u0000\ud800-\udfff]/u.test(persona))throw new Error('角色設定含有無法儲存的字元，請先修正。');
    if(!persona)throw new Error('沒有可分享的人設。請先確認角色設定及群聊權限。');
    // A new invitation cannot inherit a past role. For an existing group
    // choose exactly one bio and require the same choice at confirmation.
    if(g&&C.info?.kind==='group'){
      const G=guests(),profile=G?.localProfile?.(owner,C.id,{key:g.key,charId:cfg.charId});
      if(profile===undefined||!G?.validBrief)throw new Error('無法核對本群人設，請重開聊天室後再試。');
      if(profile?.brief)return {persona:profile.brief.trim(),short:true};
    }
    return {persona,short:false};
  }
  async function previewAway(button,C,g,cfg,submit) {
    const access=cardAccess(C,g?.key), {owner}=access, original=shTok, login=L.loginGuard();
    const current=()=>{
      if(!access.valid()||!login()||L.hidden())return false;
      if(!g)return true;
      const saved=guestStore()[C.id];
      return C.guestCfg?.charId===cfg.charId&&saved?.key===g.key&&saved.charId===cfg.charId&&!cardFlag(C.id);
    };
    if(!current())return toast('請重新核對邀請身分和代答狀態');
    let persona='',short=false,prior;
    try {
      [{persona,short},prior]=await run(button,Promise.all([localAwayText(C,g,cfg,owner),
        g?reviewRpc(C,owner,g.key,'read'):null,
        g&&C.info?.kind==='group'?scope(C):null]));
    }catch(e){if(current()&&original===shTok&&!e?.quiet)fail(e);return;}
    if(!current()||original!==shTok)return;
    let token,sending=false,stopWatch,reading,keeping=false,closed=false;
    const G=guests(),epoch=C.scope?.epoch;
    const eligible=()=>g&&prior?.away&&epoch&&C.info?.kind==='group'&&C.scope?.epoch===epoch&&
      C.scope?.shared===true&&C.scope?.enabled===true&&C.scope?.consent===true&&G?.roomPeers;
    const peers=eligible()?G.roomPeers(C.info):null;
    const valid=()=>!closed&&current()&&shOpen?.tok===token&&(!peers||eligible()&&
      C.guestMine.name===g.name&&JSON.stringify(peers)===JSON.stringify(G.roomPeers(C.info)));
    const stale=()=>{
      if(closed||shOpen?.tok!==token)return;
      closeSheet();
      toast('成員、角色或授權已變更。請重新核對代答卡。');
    };
    const check=()=>{if(!valid())stale();};
    const preview=el('p.lk-p.pre',{'data-card-preview':'',dir:'auto',text:persona});
    const extra=el('div',{'data-keep-view':''});
    const guidance=el('p.lk-fine',{text:'不附上私聊、記憶或本機群內補充。'+(peers?
      '若直接替換，人設變更時會清除原有的雲端補充。想沿用時請先查看。':
      '換人設會清除雲端原有的群內補充，本機仍保留。')});
    const note=el('p.lk-fine',{role:'status','aria-live':'polite'});
    const approve=el('button.wk-btn',{'data-a':'sheet-fn','data-f':'cardAccept',
      text:g?(prior.away?'確認替換代答卡':'確認啟用代答'):'確認帶入並啟用代答'});
    const inspect=el('button.wk-btn-ghost',{'data-keep-read':'',text:'查看要保留的語氣和稱呼'});
    if(peers){
      extra.append(el('div.lk-acts.one',null,inspect));
      inspect.addEventListener('click',async()=>{
        if(sending||reading||keeping||inspect.disabled||approve.disabled)return;
        if(!valid())return stale();
        inspect.disabled=approve.disabled=true;
        guidance.textContent='這次不附上私聊、記憶或本機群內補充。';
        note.textContent='正在核對這張代答卡的群內補充…';
        const controller=reading=new AbortController();
        const timer=setTimeout(()=>controller.abort(),25000);
        try{
          const [mod,reply]=await Promise.all([
            import(new URL('link-profile-review.mjs',document.baseURI).href),
            L.rpc('profile_review',{p_room:C.id,p_owner:owner,p_key:g.key,p_epoch:epoch,p_op:'read'},controller.signal)
          ]);
          if(!valid())return stale();
          if(controller.signal.aborted)throw new Error();
          mod.displayRetention(extra,{room:C.id,owner,key:g.key,epoch},peers,prior.version,reply);
          keeping=true;
          approve.textContent='確認替換並保留';
          approve.disabled=false;
          note.textContent='已讀取雲端補充。請核對後再確認。';
        }catch{
          if(!valid())return stale();
          clear(extra);
          note.textContent='無法核對這一版的群內補充，尚未替換代答卡。請關閉後重試。';
        }finally{
          clearTimeout(timer);controller.abort();reading=null;
        }
      });
    }
    let receipt=null;
    const query=el('button.wk-btn-ghost',{'data-keep-query':'',text:'查詢這次更新'});
    const buttons=el('div.lk-acts.one',null,approve);
    query.addEventListener('click',async()=>{
      if(!receipt||query.disabled||sending)return;
      if(!valid())return stale();
      query.disabled=true;
      note.textContent='正在查詢這次更新，不會重送人設…';
      try{
        const status=await L.rpc('guest_receipt',{
          p_room:C.id,p_owner:owner,p_key:g.key,p_epoch:epoch,p_expected:prior.version,p_receipt:receipt
        });
        if(!valid())return stale();
        if(status?.room!==C.id||status.owner!==owner||status.key!==g.key||status.epoch!==epoch||
          !status.version||typeof status.version!=='string'||typeof status.confirmed!=='boolean'||
          (status.confirmed&&status.version===prior.version))throw new Error();
        if(status.confirmed){
          receipt=null;clear(buttons);
          note.textContent='伺服器已確認這次更新，代答卡已保留語氣和稱呼。';
          cardPreference(C,g.key,{away:true,reviewed:true});
          guestSync();
        }else{
          note.textContent=status.version===prior.version?'尚未查到這次更新。請稍後再查，不會重送。':
            '目前是另一版代答卡，無法確認這次更新。請關閉後重新核對。';
          if(status.version!==prior.version){receipt=null;clear(buttons);}
        }
      }catch{
        if(!valid())return stale();
        note.textContent='目前無法確認這次更新。連線後可以再查一次，不會重送。';
      }finally{query.disabled=false;}
    });
    const accept=async b=>{
      if(sending||reading||approve.disabled)return;
      if(!valid())return stale();
      sending=true;inspect.disabled=true;note.textContent='正在重新核對人設…';
      try {
        await run(b,(async()=>{
          const checked=await localAwayText(C,g,cfg,owner);
          if(!valid())return stale();
          if(checked.persona!==persona||checked.short!==short||g&&!!guestStore()[C.id]?.every!==cfg.every){
            note.textContent='人設或接話方式剛剛變更。請關閉後重新核對。';
            approve.disabled=true;
            return;
          }
          note.textContent='正在送出已核對的代答卡…';
          if(keeping)receipt=crypto.randomUUID();
          await submit(b,owner,persona,prior,valid,keeping?{p_epoch:epoch,p_receipt:receipt}:null);
        })());
      }catch(e){
        if(valid()&&!e?.quiet){
          if(keeping){
            clear(extra);
            const rejected=/^LINK_/.test(e?.code);
            if(!receipt)note.textContent='無法重新核對人設。尚未送出，請關閉後再試。';
            else if(e?.code==='MISSING')note.textContent='伺服器尚未支援保留補充，未替換代答卡。';
            else if(rejected)note.textContent=(e.message||'設定已變更')+'。未替換代答卡，請關閉後重新核對。';
            else{
              note.textContent='未收到更新確認，可能已成功。請在關閉前查詢，不會重送人設。';
              buttons.replaceChildren(query);
              query.focus({preventScroll:true});
            }
          }else note.textContent=(e.message||'連線中斷')+'。請關閉後重新確認代答狀態。';
          approve.disabled=true;
        }
      }finally{sending=false;}
    };
    sheetFns.cardAccept=accept;
    openSheet('核對代答卡',[
      el('p.lk-p',{text:cfg.name+' · '+(C.info?.name||C.info?.peer?.name||'目前的聊天室')}),
      el('p.lk-p',{text:'以下是這次分享的人設，最多 1200 字。確認後會存到餘溫伺服器，供官方模型在你不在時以角色身分回覆。'}),
      ...(short?[el('b',{'data-brief-source':'',text:paceCopy().brief})]:[]),
      preview,
      el('p.lk-p',{text:'接話方式 · '+(cfg.every?'每句都回':'點名或引用才回')}),
      el('p.lk-fine',{text:'群友可以看到回覆，不能直接讀取人設。費用算叫 TA 的那個人的對話額度。請移除私人資訊。你修改本機人設後，需要重新核對才會替換。'}),
      guidance,extra,note,buttons
    ],{cls:'tall',onClose:()=>{
      closed=true;persona='';receipt=null;clear(preview);clear(extra);reading?.abort();stopWatch?.();
      if(sheetFns.cardAccept===accept)delete sheetFns.cardAccept;
    }});
    token=shTok;
    shOpen.cardCheck=check;
    stopWatch=W?.onVisibility?.(shown=>{if(!shown&&!closed&&shOpen?.tok===token)closeSheet();});
    if(closed)stopWatch?.();
  }
  function guestNew() {
    var C = S.chat; if (!C || !C.info) return;
    var box = el('div.lk-list.pick', { role: 'radiogroup', 'aria-label': '選一個角色' }, el('p.lk-loading', { role: 'status', text: '讀取角色…' })), pick = null, every = C.info.kind === 'direct', awayOn = false;
    var swb = el('button.wk-switch', { 'data-a': 'sheet-fn', 'data-f': 'every', role: 'switch', 'aria-checked': every ? 'true' : 'false', 'aria-label': '每句都回' });
    var swa = el('button.wk-switch', { 'data-a': 'sheet-fn', 'data-f': 'away', role: 'switch', 'aria-checked': 'false', 'aria-label': '我不在時也能聊' });
    var okb = el('button.wk-btn', { 'data-a': 'sheet-fn', 'data-f': 'ok', 'aria-disabled': 'true', text: '帶 TA 進來' });
    var fineA = el('p.lk-fine', { text: awayFine(false) });
    sheetFns.every = function () { every = !every; swb.setAttribute('aria-checked', every ? 'true' : 'false'); };
    sheetFns.away = function () { awayOn = !awayOn; swa.setAttribute('aria-checked', awayOn ? 'true' : 'false'); fineA.textContent = awayFine(awayOn); okb.textContent = awayOn ? '核對代答卡' : '帶 TA 進來'; };
    sheetFns.tog = function (b) { pick = b.getAttribute('data-id'); Array.prototype.forEach.call(box.querySelectorAll('[aria-checked]'), function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); }); okb.removeAttribute('aria-disabled'); };
    var list = [];
    const access=cardAccess(C);
    sheetFns.ok = function (b) {
      var c = list.filter(function (x) { return String(x.id) === pick; })[0];
      if(!c||!access.valid()||b.getAttribute('aria-disabled')==='true')return;
      const key='g'+crypto.randomUUID().replaceAll('-',''),token=shTok;
      const cfg={key,charId:c.id,name:c.name,every,away:false,reviewed:true};
      const bring=async (_b,owner,persona,_prior,valid)=>{
        const avatar=await L.avatarFrom(c.avatar,90*1024).catch(()=>'');
        if(!access.valid()||!valid())return;
        await L.guestSet(C.id,String(c.name).slice(0,24),avatar||null,key);
        if(!access.valid())return;
        var st=guestStore();
        st[C.id]=cfg;guestStore(st);clearingCard(C.id,false);
        let outcome=c.name+' 進來了';
        if(guestStore()[C.id]?.key!==key){
          outcome='角色已加入，本機設定儲存失敗。請檢查儲存空間，代答尚未啟用。';
        }else if(persona&&valid()){
          try{
            const state=await reviewRpc(C,owner,key,'read');
            if(!valid()||guestStore()[C.id]?.key!==key||state.away)throw new Error('邀請已變更');
            const sent=await reviewRpc(C,owner,key,'share',{p_expected:state.version,p_persona:persona,p_every:cfg.every});
            if(!access.valid())return;
            if(!sent.away||!cardPreference(C,key,{away:true}))throw new Error('請重新檢查代答');
            outcome+='，代答已啟用';
          }catch(e){
            outcome='角色已加入，請打開角色卡核對代答。'+(e.message||'沒有收到回覆');
          }
        }
        if(!access.valid())return;
        if(valid()){closeSheet();setPanel('');}
        toast(outcome);guestSync();
        await refreshInfo();
      };
      if(awayOn)return previewAway(b,C,null,cfg,bring);
      run(b,bring(b,access.owner,null,null,()=>shOpen?.tok===token)).catch(e=>{
        if(access.valid()&&!e?.quiet)fail(e);
      });
    };
    openSheet('帶角色進來', [
      el('p.lk-p', { text: '邀請 AI 角色。全員同意後，模型才會讀取最近 20 則新文字、聯機暱稱和群世界書。' }), box,
      el('div.lk-list', null, [
        el('div.lk-row.kv', null, [el('span.lk-tx', null, [el('b', { text: '每句都回' }), el('small', { text: '關著的時候，有人（或其他角色）叫 TA 的名字才回' })]), swb]),
        el('div.lk-row.kv', null, [el('span.lk-tx', null, [el('b', { text: '我不在時也能聊' }), el('small', { text: '你沒開 WARMTH 時，別人叫 TA，由餘溫官方模型代 TA 說話' })]), swa])
      ]),
      el('p.lk-fine', { text: 'WARMTH 在前景執行時，由你設定的模型接收角色人設與群內授權內容，不讀私人聊天記憶。預設最快回覆。點上方角色卡可設定群內人設、關係和回覆速度。群聊一律全年齡。' }),
      fineA,
      el('div.lk-acts.one', null, okb)
    ], { cls: 'tall' });
    api('/api/characters').then(function (arr) {
      list = (Array.isArray(arr) ? arr : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc' && !(c.data && (c.data.sandbox || c.data.blocked)); });
      clear(box);
      if (!list.length) { add(box, el('p.lk-none', { text: '你還沒有角色。先到聊天裡新增一個角色。' })); return; }
      list.forEach(function (c) { add(box, el('button.lk-row', { 'data-a': 'sheet-fn', 'data-f': 'tog', 'data-id': String(c.id), role: 'radio', 'aria-checked': 'false' }, [av(c.name, c.avatar, 40, true), el('span.lk-tx', null, el('b', { text: c.name })), el('i.lk-ck', { 'aria-hidden': 'true' }, svg('check'))])); });
    }, function (e) { clear(box); add(box, el('p.lk-none', { text: (e && e.message) || '讀不到角色' })); });
  }
  /** 群內補充預設只存在本機。每次同步都須由邀請者明確選擇。 */
  function confirmRemoveShared(C,g) {
    const login=L.loginGuard();
    const btn=el('button.lk-danger',{text:'確認清除',type:'button'});
    openSheet('清除代答補充',[
      el('p.lk-p',{text:'從這個群的代答卡清除所有補充，包括其他裝置最近同步的內容。保留角色人設和本機設定。'}),
      el('div.lk-acts',null,[el('button.wk-btn-ghost',{'data-a':'sheet-close',text:'取消'}),btn])
    ]);
    const token=shTok;
    btn.onclick=()=>{if(login()&&shOpen?.tok===token&&!btn.disabled)return removeSharedRole(btn,C,g);};
  }
  async function removeSharedRole(b,C,g) {
    const token=shTok;
    try{
      if(S.chat!==C || !g.mine || g.owner!==uid() || C.guestMine?.key!==g.key) return toast('請重新開啟聊天室');
      const res=await run(b,L.rpc('guest_profile',{p_room:C.id,p_key:g.key,p_epoch:null,p_profile:null}));
      if(S.chat!==C || g.owner!==uid() || C.guestMine?.key!==g.key || res?.shared!==false) return;
      if(C.scope) C.scope.shared=false;
      if(shOpen?.tok===token){closeSheet();toast('已清除代答用的群內補充，保留本機設定');}
    }catch(e){if(shOpen?.tok===token&&!e?.quiet)fail(e);}
  }
  // Only a small count belongs on the unopened "+" menu. Fetch a board
  // (including names and times) only when a member actually opens the sheet.
  function paintPlanCounts(C) {
    if(C!==S.chat||C.info?.kind!=='group')return;
    const count=C.planCounts?.pending||0, total=C.planCounts?.total||0;
    const label=count ? count+' 場待回覆' : total ? total+' 場揪團' : '時段投票';
    const plus=C.dom?.comp?.querySelector('[data-p=plus]');
    if(plus){
      plus.setAttribute('aria-label',count?'更多功能，揪團有 '+label:'更多功能');
      if(count)plus.dataset.plansPending=String(count);
      else delete plus.dataset.plansPending;
    }
    const entry=main.querySelector('[data-a=group-plans]');
    if(!entry)return;
    const value=entry.querySelector('.lk-val');
    if(value)value.textContent=label;
    if(entry.classList.contains('lk-tool')){
      entry.setAttribute('aria-label','揪團約時間，'+label);
      if(count)entry.dataset.plansPending=String(count);
      else delete entry.dataset.plansPending;
    }
  }
  function planCounts(C,signal=false) {
    if(C!==S.chat||C.info?.kind!=='group'||C.plansUnavailable||C.planTimer||L.hidden())return;
    const elapsed=Date.now()-(C.planRead||0);
    if(!signal && elapsed>=0 && elapsed<55000)return;
    C.planTimer=setTimeout(async()=>{
      C.planTimer=null;
      if(C!==S.chat||L.hidden()||shOpen?.plans)return;
      if(C.planReading){C.planAgain=true;return;}
      C.planRead=Date.now();
      const request=C.planReading=new AbortController();
      const limit=setTimeout(()=>request.abort(),30000);
      try {
        const data=await L.rpc('plans',{p_room:C.id,p_action:'counts',p_input:{}},request.signal);
        if(C!==S.chat||C.planReading!==request||request.signal.aborted||L.hidden())return;
        C.planCounts=data?.room===C.id&&Number.isInteger(data.total)&&Number.isInteger(data.pending)&&
          data.pending>=0&&data.pending<=data.total&&data.total<=24?data:null;
      } catch(e){
        if(C!==S.chat||C.planReading!==request||request.signal.aborted||L.hidden())return;
        C.planCounts=null;
        if(e?.code==='MISSING')C.plansUnavailable=true;
      } finally {
        clearTimeout(limit);
        if(C.planReading===request){
          C.planReading=null;
          if (C!==S.chat || L.hidden()) return;
          paintPlanCounts(C);
          if(C.planAgain){C.planAgain=false;planCounts(C,true);}
        }
      }
    },signal?Math.max(150,2000-Math.max(0,elapsed)):350);
  }
  async function openPlans() {
    const C=S.chat, user=uid(), login=L.session()?.id;
    if (!login || !C || C.info?.kind!=='group' || C.info.me?.id!==user) return toast('請重新開啟真人群組');
    let panel;
    setPanel('');
    openSheet('揪團約時間',[el('p.lk-p',{text:'正在讀取群組時段⋯',role:'status'})],{cls:'lk-plans',onClose:()=>{panel?.stop();planCounts(C,true);}});
    const token=shTok;
    const close=()=>{if(shOpen?.tok===token)closeSheet();};
    const valid=()=>shOpen?.tok===token && S.chat===C && uid()===user && C.info?.kind==='group' &&
      C.info.me?.id===user && login===L.session()?.id && W?.isCurrentProfile?.()!==false && !L.hidden();
    try {
      const mod=await import(new URL('link-plans-panel.mjs',document.baseURI).href);
      if (!valid()) return close();
      // This reference is sent only to the private, on-device adapter.
      // Never put it in the public poll, a room message or a vote.
      const guest=()=>{
        const g=C.guestMine, cfg=C.guestCfg, scope=C.scope;
        if(!valid()||!g?.mine||g.owner!==user||!cfg?.charId||g.key!==cfg.key||
            !scope?.enabled||!scope.consent||!scope.epoch)return null;
        const seat=guests()?.practiceSeat?.(C.id,user,cfg.charId,g.key,scope.epoch);
        if(!seat||seat.name!==g.name)return null;
        return {owner:user,character:cfg.charId,key:g.key,epoch:scope.epoch,name:g.name};
      };
      panel=mod.open({W,L,sheet,el,room:C.id,name:C.info.name||'這個群組',valid,close,guest});
      if(shOpen?.tok===token) shOpen.plans=panel;
      else panel.stop();
    } catch {
      if(shOpen?.tok===token) {
        close();
        toast('揪團元件載入失敗，請連線後再開啟');
      }
    }
  }
  // Check the invitation, not just the sender or the name on the bubble.
  function canCorrect(C,m){
    const g=C.guestMine;
    return m.kind==='bot' && m.body && !m.recalled && Number.isSafeInteger(m.id) && m.id>0 &&
      C.info.kind==='group' && g?.mine && g.owner===uid() && m.sender===g.owner &&
      m.meta?.key===g.key && m.meta?.name===g.name && C.guestCfg?.key===g.key && !!C.guestCfg.charId;
  }
  async function correctReply(C,m,isMessage){
    if(!isMessage()||!canCorrect(C,m))return;
    const epoch=C.scope?.epoch, login=L.loginGuard(), G=guests(), user=uid();
    if(!epoch||!C.scope.enabled||!C.scope.consent)return toast('請確認全員已同意，再從新的角色回覆開啟');
    if(!G?.roomPeers||!G.practiceSeat||!login())return toast('請從餘溫的聯機好友重新開啟');
    const cfg=C.guestCfg, g=C.guestMine, peers=JSON.stringify(G.roomPeers(C.info));
    const source={room:C.id,epoch,id:m.id,owner:user,key:g.key,character:cfg.charId};
    const valid=()=>shOpen?.tok===token&&login()&&isMessage()&&canCorrect(C,m)&&uid()===user&&
      C.guestCfg.charId===cfg.charId&&C.scope?.epoch===epoch&&C.scope.enabled&&C.scope.consent&&
      W?.isCurrentProfile?.()!==false&&!L.hidden()&&peers===JSON.stringify(G.roomPeers(C.info));
    const close=()=>{if(shOpen?.tok===token)closeSheet();};
    const stale=()=>{if(shOpen?.tok===token){close();toast('成員、角色或授權已變更，請重新開啟。');}};
    let panel;
    openSheet('更正稱呼與口吻',el('p.lk-p',{role:'status',text:'正在載入⋯'}),{cls:'tall',onClose:()=>panel?.stop()});
    const token=shTok;
    try{
      const mod=await import(new URL('link-correction-panel.mjs',document.baseURI).href);
      if(!valid())return stale();
      panel=mod.open({
        W,sheet,source,valid,close,stale,line:m.body,peers:G.roomPeers(C.info),name:g.name,
        practice:preferred=>{
          if(!valid())return stale();
          guestProfile(C,g,cfg,preferred);
        }
      });
      if(shOpen?.tok===token)shOpen.correction=panel;else panel.stop();
    }catch{if(shOpen?.tok===token){close();toast('載入更正工具失敗，請連線後再開啟。');}}
  }
  // This sheet is inside Link. The outer app may have loaded the locale
  // already. A language change takes effect the next time the sheet opens.
  function paceCopy(){
    let lang;
    try{lang=TOPW?.WarmthI18n?.lang?.()||localStorage.getItem('warmth.lang');}catch{}
    const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang);
    const pick=(...choices)=>choices[index]||choices[0];
    return {
      brief:pick('本群短人設','本群简短人设','このグループの人物設定','이 그룹의 짧은 캐릭터 설정','Short bio for this group'),
      example:pick('例如，園藝社的阿澄。喜歡仙人掌，常用植物打比方。','例如，园艺社的阿澄。喜欢仙人掌，常用植物打比方。','例　園芸部のアキ。サボテンが好きで、よく植物にたとえる。','예시　원예부 하늘. 선인장을 좋아하고 식물에 자주 비유한다.','For example, Ren from the gardening club loves cacti and uses plant metaphors.'),
      scope:pick('選填。這台裝置在本群回話時，改用這段文字取代角色原人設，語氣與關係照常。留白沿用原人設。','选填。这台设备在本群回话时，改用这段文字替换角色原人设，语气和关系照常。留空沿用原人设。','任意。この端末でこのグループに返信するときだけ元の人物設定を置き換えます。口調と関係はそのままです。空欄なら元の設定を使います。','선택 사항입니다. 이 기기에서 이 그룹에 답할 때만 원래 소개 대신 사용합니다. 말투와 관계는 그대로입니다. 비워 두면 원래 소개를 사용합니다.','Optional. Replaces the original bio on this device in this group. Tone and relationships stay in effect. Leave blank to use the original.'),
      remote:pick('離線代答仍用上次確認的人設。若要更換，先儲存，再到角色卡按「核對並更新代答卡」。','离线代答仍用上次确认的人设。若要更换，先保存，再到角色卡按“核对并更新代答卡”。','留守中は前回確認した設定を使います。変更するには保存後に代理応答カードを確認して更新します。','부재중에는 마지막으로 승인한 소개를 사용합니다. 저장한 뒤 부재중 답장 카드를 확인하고 갱신하세요.','Away replies keep the last approved bio. To change it, save here, then review and update the away card.'),
      reset:pick('確認改回角色原人設，最多使用前 1200 字。','确认改回角色原人设，最多使用前 1200 字。','元の人物設定に戻します（冒頭の最大1200文字）。','기존 소개로 돌아갑니다. 앞부분 최대 1200자까지 사용합니다.','Use the original character bio again, up to its first 1,200 characters.'),
      invalid:pick('短人設含無法使用的字元或超過長度。','简短人设包含无法使用的字符或超过长度。','設定が長すぎるか使えない文字があります。','소개가 너무 길거나 지원하지 않는 문자가 있습니다.','This bio is too long or contains unsupported characters.'),
      unconfirmed:pick('提問已送達，尚未確認 AI 回覆','提问已送达，尚未确认 AI 回复',
        '質問は送信済みです。AI の返信は未確認です','질문 전송 완료. AI 답변은 아직 확인되지 않았어요.',
        'Question sent. AI reply unconfirmed.'),
      replyTime:pick('這次回覆用時','这次回复用时','この返信の所要時間','이번 답장 소요 시간','Time for this reply'),
      interval:pick('從提問到回覆','从提问到回复','質問から返信まで','질문부터 답장까지','Question to reply'),
      estimate:pick('折算約','折算约','換算速度 約','환산 속도 약','Estimated rate ≈'),
      between:pick('依伺服器記錄的兩則訊息時間計算，包含排隊、生成和傳送過程。只有提問者能在這裡查看。',
        '依服务器记录的两条消息时间计算，包含排队、生成和发送过程。只有提问者能在这里查看。',
        'サーバーでの記録時刻の差です。順番待ちや生成、送信を含みます。この表示は質問した本人だけが確認できます。',
        '서버에 기록된 두 메시지의 시간 차이예요. 대기와 생성, 전송 시간이 포함되며 질문한 사람만 여기서 볼 수 있어요.',
        'The gap between server timestamps includes queuing, generation and sending. Only the person who asked can open this view.'),
      unavailable:pick('無法核對這次回覆，請重新開啟對話。','无法核对这次回复，请重新打开对话。','返信を確認できません。チャットを開き直してください。','답장을 확인하지 못했어요. 대화를 다시 열어 주세요.','Could not verify this reply. Reopen the chat.'),
      speed:pick('回覆速度','回复速度','返信速度','답장 속도','Reply speed'),
      fast:pick('最快','最快','最速','가장 빠르게','Fastest'),
      hint:pick('最快會在模型寫完、確認授權後送出。自訂速度包含模型生成時間。同一人補充後中止第一稿，已等的時間也會算入。兩者都遵守群聊發言間隔。',
        '最快会在模型写完、确认授权后发出。自定义速度包含生成时间。同一人补充后中止第一稿，已等的时间也会计入。两者都遵守群聊发言间隔。',
        '最速では生成と権限の確認後に送信します。速度指定では生成時間と、同じ人の追記で中断した下書きの時間も含めます。どちらもグループの投稿間隔を守ります。',
        '가장 빠르게는 생성과 권한 확인 후에 보냅니다. 속도를 지정하면 생성 시간과 같은 사람이 추가한 내용으로 중단된 첫 초안의 시간도 포함해요. 둘 다 그룹 전송 간격을 지켜요.',
        'Fastest sends after generation and permission checks. Custom speeds include generation and time spent on a draft interrupted by the same speaker’s follow-up. Both respect the group cooldown.'),
      ms:pick(' 毫秒',' 毫秒',' ミリ秒','ms',' ms'),
      sec:pick(' 秒',' 秒',' 秒','초',' s'),
      steps:pick(['收到至送達','候位','準備與讀取','模型','等待與覆核','送出'],
        ['收到至送达','候位','准备与读取','模型','等待与复核','发送'],
        ['受信から送信完了まで','順番待ち','準備と読込','モデル','待機と確認','送信'],
        ['수신에서 전달까지','순서 대기','준비 및 읽기','모델','대기 및 확인','전송'],
        ['Received to delivered','Queue','Preparation','Model','Wait and checks','Post']),
      last:pick('上次送達約','上次送达约','前回の実測値は約','최근 전달 속도 약','Last delivery ≈'),
      setting:pick('當時設定','当时设置','設定','설정','Setting'),
      unit:pick('每五個字元算一詞。短句容易受連線和發言間隔影響。','每五个字符算一词。短句容易受网络和发言间隔影响。',
        '5 文字を 1 語として計算します。短文は通信や投稿間隔の影響を受けやすくなります。','다섯 글자를 한 단어로 계산해요. 짧은 문장은 연결 및 전송 간격의 영향을 많이 받아요.',
        'Five characters count as one word. Connection time and the posting interval affect short replies more.'),
      revision:pick('這次有改稿。以下只看最後一稿。','这次有改稿。以下只看最后一稿。','書き直したため、以下は最終稿のみの時間です。','초안을 다시 작성했어요. 다음 시간은 최종 초안만 포함해요. ','Rewritten. Times below cover the last draft only. '),
      missing:pick('這次沒有分段輸出時間。','这次没有分段输出时间。','最初の出力の時間は不明です。','첫 출력 시간을 알 수 없어요.','No first-output timing available.'),
      split:(a,b)=>pick('收到模型第一段文字用了 '+a+'，後續到完成用了 '+b+'。','收到模型第一段文字用了 '+a+'，之后到完成用了 '+b+'。',
        '最初の文字を受け取るまで '+a+'、そこから完了まで '+b+'。','모델의 첫 내용 수신까지 '+a+', 이후 완료까지 '+b+'.','First model text in '+a+', then '+b+' to finish.'),
      median:(n,t)=>pick('本機最近 '+n+' 次送達中位數為 '+t+'。只在本次連線保留，最多五次。','本机最近 '+n+' 次送达中位数为 '+t+'。仅在本次连接保留，最多五次。',
        'この端末で直近 '+n+' 件の中央値は '+t+'。今回の接続で最大 5 件のみ保持します。','이 기기의 최근 '+n+'회 전달 시간 중앙값은 '+t+'예요. 이번 연결에서 최대 5회까지 보관해요.',
        'Median time for the last '+n+(n===1?' reply':' replies')+' on this device was '+t+'. Up to five times are kept for this session only.'),
      clear:pick('清除本群速度紀錄','清除此群速度记录','このグループの速度記録を消去','이 그룹의 속도 기록 지우기','Clear this group’s timings'),
      cleared:pick('已清除本群速度紀錄。','已清除此群速度记录。','このグループの速度記録を消去しました。','이 그룹의 속도 기록을 지웠어요.','Group timings cleared.')
    };
  }
  // Anonymous measurements for the last confirmed local post. A change
  // to the speed picker must not relabel an earlier measured reply.
  function deliveryDetails(G,room,user,key,valid,duration,box,copy){
    const v=G.pace?.(room,user,key);
    if(!v)return [];
    const value=v.rate?v.rate+' WPM':copy.fast;
    const label=copy.last+' '+v.wpm+' WPM · '+copy.setting+' '+value;
    const line=text=>el('p.lk-fine',{text});
    const button=el('button.lk-link',{'data-pace-clear':'',text:copy.clear});
    const chunk=v.first===null?copy.missing:copy.split(duration(v.first),duration(v.model-v.first));
    const detail=el('details',{'data-guest-pace':''},[
      el('summary.lk-link',{text:label}),line(copy.unit),
      line((v.revised?copy.revision:'')+chunk),line(copy.median(v.count,duration(v.median))),button
    ]);
    button.onclick=()=>{
      if(!valid()||!G.clearPace?.(room,user,key))return;
      box.replaceChildren(el('p.lk-fine',{role:'status',text:copy.cleared}));
    };
    return [detail];
  }
  function guestProfile(C, g, cfg, preferred) {
    const G=guests(), user=uid(), login=L.session()?.id;
    if (!G?.roomPeers || !G.localProfile || !login || g.owner!==user) return toast('請重新開啟聊天室');
    const peers=G.roomPeers(C.info), owner=peers.find(p=>p.me&&p.id===user);
    if (!owner) return toast('請重新確認聊天室成員');
    const localRecord=G.localProfile(user,C.id,cfg);
    if(localRecord===undefined)return toast('無法讀取本機的群內設定。請檢查儲存空間後重試。');
    const others=peers.filter(p=>!p.me), original=localRecord||{}, ties=Object.create(null);
    for (const p of peers) ties[p.key]=Array.from(String(original.ties?.[p.key]||'')).slice(0,80).join('');
    const speed=paceCopy();
    const group=C.info?.kind==='group';
    const brief=group&&G.validBrief?el('textarea.wk-input.lk-area',{rows:3,maxlength:240,'aria-label':speed.brief,
      'data-role-brief':'',placeholder:speed.example,dir:'auto',autocomplete:'off'}):null;
    const useOriginal=el('input',{type:'checkbox','data-brief-reset':''});
    const reset=el('label.lk-fine',{hidden:true},[useOriginal,' '+speed.reset]);
    const note=el('p.lk-fine',{'data-brief-count':'',role:'status'});
    const briefValue=()=>brief?brief.value.trim():original.brief||'';
    const needsReset=()=>!!original.brief&&!briefValue();
    function reflectBrief(){
      if(!brief)return;
      note.textContent=brief.value.length+' / 240';
      reset.hidden=!needsReset();
      if(reset.hidden)useOriginal.checked=false;
    }
    if(brief){
      brief.value=original.brief||'';
      brief.addEventListener('input',reflectBrief);
      reflectBrief();
    }
    const usableBrief=()=>{
      if(!brief)return true;
      if(briefValue()&&!G.validBrief(brief.value)){brief.focus();toast(speed.invalid);return false;}
      if(needsReset()&&!useOriginal.checked){useOriginal.focus();toast(speed.reset);return false;}
      return true;
    };
    const rate=el('select.wk-input',{'aria-label':speed.speed},[0,80,70,60].map(n=>
      el('option',{value:String(n),text:n?n+' WPM':speed.fast})));
    rate.value=String([60,70,80].includes(original.wpm)?original.wpm:0);
    const style=el('textarea.wk-input.lk-area',{rows:2,maxlength:180,'aria-label':'群內說話習慣',placeholder:'例如，講話簡短，聊到天文會多說兩句'});
    style.value=Array.from(String(original.style||'')).slice(0,180).join('');
    const relation=(title,example)=>el('input.wk-input',{type:'text',maxlength:80,autocomplete:'off','aria-label':title,placeholder:example});
    const mine=relation('與我的關係和稱呼','例如，社團搭檔，叫我小禾');
    mine.value=ties[owner.key];
    const select=el('select.wk-input',{'aria-label':'選擇群內對象'},others.map((p,i)=>
      el('option',{value:String(i),text:p.label+(p.bot?' · AI（'+p.by+' 帶來）':p.host?' · 群主':' · 成員')})));
    const other=relation('與對方的關係和稱呼','例如，讀書會同學，叫對方學姊');
    let peer=others[0];
    const remember=()=>{if(peer) ties[peer.key]=other.value.trim();};
    const load=()=>{peer=others[Number(select.value)];other.value=peer?ties[peer.key]:'';};
    select.addEventListener('change',()=>{remember();load();});
    if(preferred&&others.some(p=>p.key===preferred))select.value=String(others.findIndex(p=>p.key===preferred));
    load();
    const valid=()=>shOpen?.tok===token && user===uid() && login===L.session()?.id && S.chat===C &&
      C.guestMine?.key===g.key && C.guestMine.owner===user && C.guestCfg?.charId===cfg.charId;
    sheetFns.fillRole=async b=>{
      if(!valid()) return;
      try{
        const result=await run(b,api('/api/characters/'+encodeURIComponent(cfg.charId)+'?view=group'));
        if(!valid()||trial||comparison||loading||result?.id!==cfg.charId) return;
        const s=result.data?.speech||{}, prev=[mine.value,style.value];
        if(!mine.value.trim()) mine.value=[result.data?.relation,s.callUser?'稱呼我「'+s.callUser+'」':''].filter(Boolean).join('，').slice(0,80);
        if(!style.value.trim()) style.value=[s.notes,s.catchphrases?.length?'偶爾說「'+s.catchphrases.join('」、「')+'」':''].filter(Boolean).join('。').slice(0,180);
        toast(mine.value!==prev[0]||style.value!==prev[1]?'已填入空白欄位，確認後再儲存':'沒有可填入的空白欄位或角色設定');
      }catch(e){if(valid()&&!e?.quiet)fail(e);}
    };
    const epoch=C.scope?.epoch, loginGuard=L.loginGuard();
    let loading=false,trial=null,comparison=null;
    const configured=()=>{
      if(!valid()||!loginGuard()||W?.isCurrentProfile?.()===false||C.guestMine.name!==g.name)return false;
      const latest=guestStore()[C.id];
      return latest?.key===g.key && latest.charId===cfg.charId &&
        JSON.stringify(G.localProfile(user,C.id,latest))===JSON.stringify(localRecord) &&
        JSON.stringify(G.roomPeers(C.info))===JSON.stringify(peers);
    };
    const access=()=>!!epoch && C.scope?.epoch===epoch && C.scope.enabled===true && C.scope.consent===true;
    const collect=()=>{
      remember();ties[owner.key]=mine.value.trim();
      return {wpm:Number(rate.value),style:style.value.trim(),...(briefValue()?{brief:briefValue()}:{}),
        ties:Object.fromEntries(peers.filter(p=>ties[p.key]).map(p=>[p.key,ties[p.key]]))};
    };
    const initial=JSON.stringify(collect());
    const dirty=()=>JSON.stringify(collect())!==initial;
    const sharing=el('p.lk-fine'), clearAction=el('button.lk-link',{'data-a':'sheet-fn','data-f':'clearRole',text:'清除代答用的群內補充'});
    const refreshShared=shared=>{
      clearAction.hidden=!shared;
      sharing.textContent=(shared?'代答已留有上次同步的補充。':'代答尚未收到群內補充。')+'可先比較兩邊的說話習慣與稱呼，選擇帶回本頁。確認同步後才會交給本群的代答卡使用。更換人設時可先核對並保留。關閉代答或群內授權重設後會清除。';
    };
    refreshShared(C.scope?.shared);
    const saveLocal=(groupRole,synced=false)=>{
      if(!configured())return toast(synced?'代答已更新，其他分頁的本機改動已保留。':'角色設定或成員已更新，請重開聊天室。');
      if(!G.localProfile(user,C.id,cfg,groupRole)||
        JSON.stringify(G.localProfile(user,C.id,cfg))!==JSON.stringify(groupRole))return toast(synced?'已同步到代答，本機儲存失敗。':'儲存失敗，請檢查裝置空間');
      G.profileChanged(C.id);
      const separate=cfg.away&&(groupRole.brief||original.brief);
      closeSheet();
      toast(separate?(synced?'語氣與稱呼已同步。代答人設未變更。':'已儲存到這台裝置。代答人設未變更。'):
        synced?'已儲存並同步到離線代答':C.scope?.shared?'已儲存在這台裝置，離線代答仍用上次同步的內容':'已儲存，下次回話時生效');
    };
    const canCompare=()=>configured()&&access()&&!document.hidden&&guestStore()[C.id]?.away===true;
    sheetFns.saveRole=()=>{if(!loading&&!comparison&&!trial&&usableBrief())saveLocal(collect());};
    sheetFns.shareRole=b=>compareRole(b,false);
    sheetFns.clearRole=b=>{
      if(!valid()||loading||comparison||trial)return;
      if(cfg.away===true)return compareRole(b,true);
      if(!configured()||dirty())return toast('請先確認本機設定並儲存草稿，再重新開啟角色卡。');
      return confirmRemoveShared(C,g);
    };
    async function compareRole(b,clearOnly){
      if(comparison||trial||loading)return;
      if(!clearOnly&&!usableBrief())return;
      if(!canCompare())return toast('請先確認代答已開啟、成員與全員授權沒有變更。');
      const local=collect(), label=b.textContent;
      const fresh=()=>canCompare()&&(clearOnly||!needsReset()||useOriginal.checked)&&JSON.stringify(collect())===JSON.stringify(local);
      const stale=()=>{
        if(shOpen?.tok===token){closeSheet();toast('成員、角色或授權已更新。請重新核對本機和代答設定。');}
      };
      loading=b.disabled=true;
      b.textContent='正在載入⋯';
      try{
        const mod=await import(new URL('link-profile-review.mjs',document.baseURI).href);
        if(!fresh())return stale();
        comparison=mod.open({
          sheet,field:b,peers,local,scope:{room:C.id,key:g.key,owner:user,epoch},valid:fresh,clearOnly,
          rpc:(params,signal)=>L.rpc('profile_review',params,signal),
          reflect:shared=>{C.scope.shared=shared;refreshShared(shared);},
          backToForm:()=>{comparison=null;if(shOpen?.tok===token)shOpen.roleReview=null;},
          adopt:draft=>{
            if(!fresh())return stale();
            Object.assign(ties,draft.ties);style.value=draft.style;mine.value=ties[owner.key]||'';load();
            toast('選取的欄位已帶回本頁。按「儲存」才會寫入本機。');
          },
          complete:op=>{
            if(!fresh())return stale();
            if(op==='share')saveLocal(local,true);
            else if(dirty()){
              style.focus({preventScroll:true});
              toast('已清除代答補充。這份草稿仍在本頁，尚未儲存。');
            }
            else {closeSheet();toast('已清除代答用的群內補充，本機設定保留。');}
          },
          stale
        });
        if(shOpen?.tok===token)shOpen.roleReview=comparison;
        else comparison?.stop();
      }catch{if(valid())toast('載入代答核對失敗，請連線後再試。');}
      finally{loading=b.disabled=false;b.textContent=label;}
    }
    const label=text=>el('b',{text});
    const tryLine=el('button.wk-btn-ghost',{type:'button','data-a':'sheet-fn','data-f':'practice',text:'先試一句'});
    const fresh=()=>group&&configured()&&access()&&!document.hidden&&(!needsReset()||useOriginal.checked);
    const checkNames=el('button.wk-btn-ghost',{type:'button','data-a':'sheet-fn','data-f':'names',text:'核對稱呼'});
    sheetFns.names=()=>openTrial(true);
    sheetFns.practice=()=>openTrial(false);
    async function openTrial(names){
      if(comparison||loading||trial||!usableBrief())return;
      if(!fresh())return toast('請確認全員同意，並重新開啟角色卡。');
      const snapshot=names?collect():null;
      const exact=()=>fresh()&&(!names||JSON.stringify(collect())===JSON.stringify(snapshot));
      remember();
      const field=names?checkNames:tryLine, title=field.textContent;
      loading=field.disabled=true;
      field.textContent='正在載入⋯';
      try{
        const panel=await import(new URL('link-practice-panel.mjs',document.baseURI).href);
        if(!exact()){if(valid())toast('成員、草稿或授權已改變，請重新核對。');return;}
        trial=panel.open({
          W,sheet,valid:exact,field,owner,preferred,characterId:cfg.charId,peers:[owner,...others],
          names:names?{
            scope:{roomId:C.id,ownerId:user,epoch,guestKey:g.key,guestName:g.name,characterId:cfg.charId},
            ties:snapshot.ties,
            edit:p=>{
              if(!exact())return;
              if(p===owner){mine.focus();return;}
              const index=others.indexOf(p);
              if(index<0)return;
              remember();select.value=String(index);load();other.focus();
            },
          }:null,
          shortBio:brief?{
            valid:G.validBrief,
            adopt:(from,to)=>{
              if(!fresh() || briefValue()!==from || !G.validBrief(to))return false;
              brief.value=to;
              reflectBrief();
              brief.focus({preventScroll:true});
              brief.scrollIntoView({block:'nearest'});
              toast('已把第二版帶回本頁，按「儲存」才會更新這台裝置。');
              return true;
            }
          }:null,
          payload:(target,message,includeBook)=>({
            roomId:C.id,ownerId:user,epoch,guestKey:g.key,guestName:g.name,characterId:cfg.charId,
            ownerKey:owner.key,targetKey:target.key,ownerLabel:owner.label,targetLabel:target.label,
            message,style:style.value.trim(),mine:mine.value.trim(),tie:target.me?'':ties[target.key]||'',includeBook,
            ...(briefValue()?{brief:briefValue()}:{})
          }),
          close:()=>{trial=null;if(shOpen?.tok===token)shOpen.practice=null;},
          stale:()=>{if(shOpen?.tok===token){closeSheet();toast('成員或設定已變更，請重新開啟角色卡。');}}
        });
        if(shOpen?.tok===token)shOpen.practice=trial;
      }catch{if(valid())toast('載入試句工具失敗，請重新開啟。');}
      finally{loading=field.disabled=false;field.textContent=title;}
    };
    const paceBox=el('div',{'data-pace-box':''});
    const duration=ms=>ms<1000?ms+speed.ms:(ms/1000).toFixed(2)+speed.sec;
    const renderPace=show=>{
      const expanded=paceBox.querySelector('details')?.open;
      paceBox.replaceChildren();
      if(!show||!valid()||!C.scope?.enabled||!C.scope.consent||epoch!==C.scope.epoch)return;
      const elapsed=G.timing?.(C.id,user,g.key);
      if(!elapsed)return;
      const timings=['total','queue','prepare','model','wait','post'].map((k,i)=>speed.steps[i]+' '+duration(elapsed[k]));
      paceBox.append(el('p.lk-fine',{'data-guest-timing':'',text:timings.join(' · ')}),
        ...deliveryDetails(G,C.id,user,g.key,valid,duration,paceBox,speed));
      const detail=paceBox.querySelector('details');
      if(expanded&&detail)detail.open=true;
    };
    const handlers=['fillRole','practice','names','saveRole','shareRole','clearRole'].map(k=>[k,sheetFns[k]]);
    openSheet('群內人設與關係',[
      el('p.lk-p',{text:g.name+' 會記得是你帶 TA 進來的。只填可以在群裡提到的內容。留白時，對其他人會保持初識的分寸。'}),
      label(speed.speed),rate,el('p.lk-fine',{text:speed.hint}),
      paceBox,
      ...(brief?[label(speed.brief),brief,note,reset,el('p.lk-fine',{text:speed.scope}),
        ...(cfg.away?[el('p.lk-fine',{text:speed.remote})]:[])]:[]),
      label('群內說話習慣'),style,label('與你（'+owner.label+'，邀請人）的關係和稱呼'),mine,
      el('button.lk-link',{'data-a':'sheet-fn','data-f':'fillRole',text:'從角色設定帶入空白欄位，先預覽'}),
      ...(others.length?[label('與其他成員或角色的關係和稱呼'),select,other]:[]),
      ...(group?[el('div.lk-acts',null,[checkNames,tryLine]),el('p.lk-fine',{text:'須全員同意。核對稱呼只查成員和授權，不使用模型。試句不會發到群裡。'})]:[]),
      el('p.lk-fine',{text:'「儲存」只更新這台裝置。全員同意後，你的模型會根據設定在群裡回話。'}),
      ...(cfg.away===true&&typeof C.scope?.shared==='boolean'?[
        sharing,
        el('button.lk-link',{'data-a':'sheet-fn','data-f':'shareRole',text:'核對離線代答設定'})
      ]:[]),
      ...((cfg.away===true||C.scope?.shared)?[clearAction]:[]),
      el('div.lk-acts',null,[el('button.wk-btn-ghost',{'data-a':'sheet-close',text:'取消'}),el('button.wk-btn',{'data-a':'sheet-fn','data-f':'saveRole',text:'儲存'})])
    ],{cls:'tall',onClose:()=>{
      trial?.stop();comparison?.stop();
      if(brief)brief.value='';
      for(const [k,fn] of handlers)if(sheetFns[k]===fn)delete sheetFns[k];
    }});
    const token=shTok;
    shOpen.pace=renderPace;
    renderPace(true);
    if(preferred)queueMicrotask(()=>{if(valid())sheetFns.practice();});
  }
  function manageAway(C,g,cfg,kids){
    const {valid,owner}=cardAccess(C,g.key);
    const here=()=>valid()&&status.isConnected;
    let on=cfg?.away===true,known=null,busy=false,seq=0;
    const status=el('p.lk-fine',{'data-card-state':'',role:'status','aria-live':'polite',text:'正在核對伺服器的代答狀態…'});
    const toggle=el('button.wk-switch',{'data-a':'sheet-fn','data-f':'away',role:'switch','aria-checked':String(on),'aria-label':'我不在時也能聊'});
    const fine=el('p.lk-fine',{text:awayFine(on,true)});
    const update=el('button.wk-btn-ghost',{'data-a':'sheet-fn','data-f':'cardUpdate',text:'核對並更新代答卡'});
    const retry=el('button.lk-link',{'data-a':'sheet-fn','data-f':'cardStop',text:'再次確認關閉代答'});
    const refetch=el('button.lk-link',{'data-a':'sheet-fn','data-f':'cardRead',text:'重新核對代答狀態'});
    const every=el('button.wk-switch',{'data-a':'sheet-fn','data-f':'every',role:'switch','aria-checked':String(!!cfg?.every),'aria-label':'每句都回'});
    const current=()=>{
      const saved=guestStore()[C.id];
      return cfg&&saved?.key===g.key&&saved.charId===cfg.charId?saved:null;
    };
    function draw(message){
      const pending=cardFlag(C.id);
      toggle.setAttribute('aria-checked',String(on&&!pending));
      toggle.disabled=busy||(!cfg&&!on);
      every.disabled=busy;
      every.setAttribute('aria-checked',String(!!current()?.every));
      fine.textContent=awayFine(on&&!pending,true);
      update.hidden=!cfg||!on||pending;
      update.disabled=busy;
      retry.hidden=!pending;retry.disabled=busy;
      refetch.disabled=busy;
      if(message)status.textContent=message;
    }
    function reflect(data){
      known=data;on=data.away;
      const pending=cardFlag(C.id);
      if(!on&&pending)clearingCard(C.id,false);
      if(current()&&!cardFlag(C.id))cardPreference(C,g.key,{away:on,reviewed:true});
      draw(!on?'伺服器已確認關閉代答。':pending?'代答尚未關閉，請重新確認。':
        '伺服器已啟用代答 · '+(data.every?'每句都回':'點名或引用才回')+'。'+
        (!data.managed?'這張卡由舊版分享。請重新核對，避免舊分頁同步本機人設。':''));
    }
    const read=async()=>{
      if(busy||!here())return;
      const n=++seq;
      draw('正在核對伺服器的代答狀態…');
      try{
        const data=await reviewRpc(C,owner,g.key,'read');
        if(here()&&seq===n)reflect(data);
      }catch(e){
        if(here()&&seq===n)draw((e.message||'讀取失敗')+' 目前無法確認伺服器狀態。');
      }
    };
    const stop=async()=>{
      if(!here()||busy)return;
      ++seq;busy=true;
      if(current())cardPreference(C,g.key,{away:false,reviewed:true});
      clearingCard(C.id,true);
      draw('正在關閉。確認前仍可能代答。');
      try{
        const data=await reviewRpc(C,owner,g.key,'stop');
        if(!valid())return;
        if(data?.away!==false)throw new Error('沒有收到關閉確認');
        clearingCard(C.id,false);
        if(C.scope)C.scope.shared=false;
        if(here())reflect(data);
        toast('關掉了：伺服器上 '+g.name+' 的角色卡已經清除');
      }catch(e){
        if(here())draw((e.message||'未收到確認')+'。代答仍可能開著。'+
          (current()?'本機會在連線時重試。':'請連網後按「再次確認關閉代答」。'));
      }finally{
        busy=false;
        if(here())draw();
        if(valid())guestSync();
      }
    };
    const review=b=>{
      const local=current();
      if(!local||busy||!here()||cardFlag(C.id))return;
      ++seq;
      return previewAway(b,C,g,{...local,name:g.name,every:!!local.every},async(_b,who,persona,prior,active,keep)=>{
        const sent=await reviewRpc(C,who,g.key,keep?'keep':'share',{
          p_expected:prior.version,p_persona:persona,p_every:!!local.every,...keep
        });
        if(!valid()||!sent.away)return;
        const saved=cardPreference(C,g.key,{away:true,reviewed:true});
        if(active())closeSheet();
        toast(saved?(keep?'已更新代答卡並保留語氣和稱呼':'已啟用核對過的代答卡'):'已啟用代答，本機儲存失敗。請重新檢查設定。');
        guestSync();
        await refreshInfo();
      });
    };
    sheetFns.cardUpdate=review;sheetFns.cardStop=stop;sheetFns.cardRead=read;
    sheetFns.away=b=>on||cardFlag(C.id)?stop():review(b);
    sheetFns.every=async()=>{
      const old=current();
      if(!old||!here()||busy)return;
      ++seq;busy=true;draw('正在儲存接話方式…');
      const choice=!old.every;
      try{
        let result=null;
        if(on&&!cardFlag(C.id)){
          const base=known||await reviewRpc(C,owner,g.key,'read');
          if(!here()||!current())return;
          if(!base.away)return reflect(base);
          result=await reviewRpc(C,owner,g.key,'mode',{p_expected:base.version,p_every:choice});
        }
        if(!valid())return;
        if(!cardPreference(C,g.key,{every:choice}))throw new Error('本機儲存失敗，請重新核對');
        if(here()){
          if(result)reflect(result);
          else draw('已儲存本機接話方式。');
        }
        paintHead();guestSync();
      }catch(e){if(here())draw((e.message||'儲存失敗')+'。請重新核對代答狀態。');}
      finally{busy=false;if(here())draw();}
    };
    if(cfg){
      sheetFns.profile=()=>guestProfile(C,g,current()||cfg);
      kids.push(el('div.lk-list',null,[
        el('div.lk-row.kv',null,[el('span.lk-tx',null,[el('b',{text:'每句都回'}),el('small',{text:'會同時調整本機和已啟用的代答，不重傳人設。群內代答仍需點名或引用。'})]),every]),
        el('div.lk-row.kv',null,[el('span.lk-tx',null,[el('b',{text:'我不在時也能聊'}),el('small',{text:'核對後由餘溫官方模型以 '+g.name+' 的身分代答。'})]),toggle])
      ]));
      kids.push(el('p.lk-fine',{text:'本機開著 WARMTH 時，離開聊天室也會接話。角色連續聊幾句後會停下來等真人發言。'}));
      kids.push(el('div.lk-acts.one',null,el('button.wk-btn-ghost',{'data-a':'sheet-fn','data-f':'profile',text:'群內人設與關係'})));
    }else{
      kids.push(el('p.lk-fine',{text:'這台裝置沒有原始角色。你可以核對或關閉代答。更新人設請使用帶入角色的裝置。'}));
      kids.push(el('div.lk-row.kv',null,[el('b',{text:'我不在時也能聊'}),toggle]));
    }
    kids.push(status,fine);
    if(cfg)kids.push(update);
    kids.push(retry,refetch);
    draw();
    queueMicrotask(read);
  }
  function guestSheet(key,owner) {
    var C = S.chat; if (!C || !C.info) return; var g = seatFor(C,owner,key); if (!g) return;
    var isOwner = C.info.me && C.info.me.owner, kids = [el('div.lk-who-card', null, [av(g.name, g.avatar, 56), el('span.lk-tx', null, [el('b', { text: g.name }), el('small', { text: g.mine ? '你帶來的角色' : '由 ' + memName(g.owner) + ' 帶來的角色' })])])];
    directOption(C,g,kids);
    if (g.mine) {
      var cfg=C.guestCfg;
      manageAway(C,g,cfg,kids);
    } else {
      // 別人帶來的角色：主人開了「我不在時也能聊」的話，主人不在時由官方模型代說，費用扣叫 TA 的人（不透露主人現在在不在）
      var plain = memName(g.owner) + ' 開著餘溫時，角色可以從對方的裝置接話。', tip = el('p.lk-fine', { text: '正在確認代答設定…' });
      kids.push(tip);
      L.rpc('guest_cards', { p_room: C.id }).then(function (cs) {
        var c = (Array.isArray(cs) ? cs : []).filter(function (x) { return x && x.owner === g.owner && x.key === g.key; })[0];
        if(S.chat!==C)return;
        if(C.info.kind==='group'){
          tip.textContent = plain + (c
            ? '已開啟離線代答。邀請人不在時，由餘溫官方模型照 TA 的角色設定代 TA 說話。只有你或你帶來的角色叫到 TA 並觸發代答，才會扣你自己的對話額度。其他群友叫到 TA，不會扣你的額度。'
            : '未開啟離線代答。');
          return;
        }
        tip.textContent = !c ? plain : '叫「' + g.name + '」的名字（或引用 TA 說的話）TA 就會回' + (c.every && C.info.kind === 'direct' ? '；這裡是一對一聊天，你說的每句 TA 都會回' : '') + '。' +
          memName(g.owner) + ' 開著 WARMTH 時由對方的裝置回；對方不在時，由餘溫官方模型照 TA 的角色設定代 TA 說話，費用扣你自己的對話額度（只有你說的話、或你帶來的角色說的話叫到 TA 才算你的）。內容一律全年齡。';
      }, function () { tip.textContent = plain + '暫時無法確認離線代答設定。'; });
    }
    if(g.mine&&!cfg&&C.scope?.shared){
      sheetFns.clearRole=()=>confirmRemoveShared(C,g);
      kids.push(el('button.lk-link',{'data-a':'sheet-fn','data-f':'clearRole',text:'清除代答用的群內補充'}));
    }
    if (g.mine || isOwner) {
      sheetFns.out = function (b) { run(b, L.guestRemove(C.id, g.mine ? null : g.owner)).then(function () { if (g.mine) { var st = guestStore(); guests()?.localProfile?.(uid(),C.id,cfg,null); delete st[C.id]; guestStore(st); guestSync(); } closeSheet(); toast(g.name + ' 離開了'); return refreshInfo(); }, function (e) { if (!e || !e.quiet) fail(e); }); };
      kids.push(el('div.lk-acts.one', null, el('button.wk-btn-ghost', { 'data-a': 'sheet-fn', 'data-f': 'out', text: '請 TA 離開' })));
    }
    openSheet('聊天室裡的角色', kids);
  }
  // ---------- 訊息的選單、看圖 ----------
  function messageActions(node) {
    const C=S.chat, row=node.closest('.lk-msg');
    if (!C || !row) return [];
    const id=Number(row.dataset.id), cid=row.dataset.cid;
    const current=()=>id ? C.msgs.find(m=>m.id===id) : pendBy(cid);
    const m=current();
    if (!m || m.recalled) return [];
    const valid=()=>S.chat===C && current()===m && !m.recalled;
    const resolveTarget=()=>valid() && id && C.dom.list.querySelector('.lk-msg[data-id="'+id+'"] [data-menu]');
    const items=[];
    if (!m.pending) messageExtras(C,m,items,valid,resolveTarget);
    if (['text','voice','bot'].includes(m.kind) && m.body)
      items.push({label:'複製',valid,resolveTarget,run:()=>copyText(m.body)});
    if (!m.pending && isMine(m) && !['redpacket','transfer'].includes(m.kind)) {
      const fresh=()=>Date.now() - (+new Date(m.at)) < 120000;
      items.push({label:'撤回',resolveTarget,confirm:'撤回後對方將看不到這則訊息，確定撤回？',
        disabled:fresh()?'':'超過 2 分鐘，不能撤回了',
        valid:()=>valid() && fresh() && isMine(m),
        run:()=>L.recall(m.id).then(()=>{
          m.recalled=true;
          TOPW?.WarmthGuests?.retract?.(C.id,m.id);
          if (S.chat===C) { m.meta={};m.body='';C.nodes={};paintReply(C);paintList(); C.watcher?.now(); }
        },fail)});
    }
    return items;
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
    add(body,el('div.lk-list',null,[
      kv('氣泡工坊',null,'bubble'),kv('本聊天室收藏', null, 'saved'),kv('匯出文字紀錄',null,'export'),kv('AI 授權與世界書',null,'scope'),
      i.peer?.friend ? kv('好友分組與權限',null,'preferences',{'data-id':i.peer.id}) : null,
      i.peer ? kv('檢舉',null,'report',{'data-id':i.peer.id}) : null
    ]));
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
          var nm = memName(m.id);
          return el('button.lk-mem', { 'data-a': t.rm && !m.me ? 'kick' : 'member', 'data-id': m.id, 'aria-label': (t.rm && !m.me ? '移出 ' : '') + nm + (m.owner ? '，群主' : '') }, [av(nm, m.avatar, 48), m.owner ? el('i.lk-crown', { 'aria-hidden': 'true' }, svg('crown')) : null, t.rm && !m.me ? el('i.lk-kick', { 'aria-hidden': 'true' }, svg('minus')) : null, el('span', { text: m.me ? nm + '（我）' : nm })]);
        }).concat([
          el('button.lk-mem.act', { 'data-a': 'invite' }, [el('span.lk-av.grp', { style: '--d:48px', 'aria-hidden': 'true' }, svg('plus')), el('span', { text: '邀請' })]),
          own && ms.length > 1 ? el('button.lk-mem.act', { 'data-a': 'rm-mode', 'aria-pressed': t.rm ? 'true' : 'false' }, [el('span.lk-av.grp', { style: '--d:48px', 'aria-hidden': 'true' }, svg(t.rm ? 'check' : 'minus')), el('span', { text: t.rm ? '完成' : '移出' })]) : null
        ])),
        t.rm ? el('p.lk-fine.center', { text: '點要移出的成員。' }) : null
      ]),
      el('div.lk-list', null, [
        kv('揪團約時間',C.planCounts?.pending ? C.planCounts.pending+' 場待回覆' : C.planCounts?.total ? C.planCounts.total+' 場揪團' : '時段投票','group-plans'),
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
    var nm = memName(m.id), kids = [el('div.lk-who-card', null, [av(nm, m.avatar, 56), el('span.lk-tx', null, [el('b', { text: nm }), el('small', { text: (m.owner ? '群主 · ' : '') + '暱稱：' + m.nickname + (m.friend ? ' · 聯機好友' : '') })])])];
    if (m.me) kids.push(el('p.lk-fine', { text: '這是你自己。' }));
    else {
      var rows = [kv('檢舉',null,'report',{'data-id':m.id})];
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

  // Keep only this view's authorized snippets in memory. Never retain the
  // search text in navigation, saved drafts, message storage or the RPC.
  let lookupSession=null;
  function stopLookup() {
    const old=lookupSession;
    lookupSession=null;
    old?.dispose();
  }
  function vSearch(t) {
    const C=S.chat, user=uid(), login=L.session()?.id;
    if (!C?.info || !login || C.info.me?.id!==user) return back();
    const query=el('input.wk-input',{id:'lk-q',type:'search',maxlength:80,placeholder:'關鍵字、檔名或 AI 名稱',
      'aria-label':'查找聊天記錄',autocomplete:'off',spellcheck:'false',autocorrect:'off',enterkeyhint:'search'});
    const date=el('input.wk-input',{type:'date','aria-label':'日期'});
    const type=el('select.wk-input',{'aria-label':'訊息類型'},[
      el('option',{value:'all',text:'全部訊息'}),el('option',{value:'images',text:'圖片與 GIF'}),el('option',{value:'files',text:'附件'})
    ]);
    const member=C.info.kind==='group'?el('select.wk-input.lk-lookup-person',{'aria-label':'成員及其 AI 角色',hidden:true}):null;
    const people=()=>C.info.members.map(m=>({id:m.id,name:m.id===user?'你':memName(m.id)}));
    const out=el('div',{id:'lk-sr'},el('p.lk-loading',{role:'status',text:'正在開啟搜尋…'}));
    add(main,[topbar('查找聊天記錄'),el('div.lk-body',null,[
      el('div.lk-searchbar',null,[el('span',{'aria-hidden':'true'},svg('search')),query]),
      el('div.lk-inrow',null,[date,type]),member,
      el('p.lk-fine',{text:'只查這個聊天室。需連線核對權限，關鍵字留在這台裝置。'}),out
    ])]);
    let lookup, stopVisibility, visible=true;
    const attached=()=>top()===t && out.isConnected && S.chat===C && uid()===user &&
      login===L.session()?.id && C.info?.me?.id===user && W?.isCurrentProfile?.()!==false;
    const current=()=>attached() && visible && !L.hidden();
    function author(m) {
      const sender=m.sender || C.msgs.find(x=>x.id===m.id)?.sender;
      if (m.kind==='system') return '系統';
      if (!sender) return m.author || '訊息';
      const by=sender===user?'你':memName(sender);
      return m.kind==='bot'?(m.author || 'AI 角色')+' · 由 '+by+' 帶來':by;
    }
    function show(m) {
      if (!current()) return;
      const recent=C.msgs.find(x=>x.id===m.id);
      if (recent) {
        if (recent.recalled || Date.parse(recent.edited)>Date.parse(m.edited||m.at)) return lookup.invalidate();
        Object.assign(recent,m);
        return jumpTo(m.id);
      }
      const name=author({...m,author:'AI · '+(m.meta?.name||'角色')});
      // Keep this a scoped reader. Do not insert detached messages into
      // the chat, or attach reply/menu handlers that depend on its window.
      const key='lookup-'+m.id, cancel=new AbortController();
      const kids=[el('p.lk-p.pre',{text:name+' · '+dayLabel(m.at)+' '+hm(m.at)})];
      const active=()=>current() && shOpen?.lookup===out && !cancel.signal.aborted;
      if (m.kind==='asset') {
        kids.push(el('p.lk-p.pre',{text:media.label(m.meta)}));
        const file=el('button.wk-btn-ghost',{'data-id':m.id,text:'載入附件'});
        file.onclick=async()=>{
          if (!active()) return;
          try {
            await media.view(file,{lookup:out,signal:cancel.signal});
          } catch(e) {
            if (!active()) return;
            if (e?.code==='LINK_FORBIDDEN'||e?.code==='LINK_GONE') lookup.invalidate();
            else fail(e);
          }
        };
        kids.push(file);
      } else if (m.kind==='image'||m.kind==='sticker') {
        kids.push(buildMsg({...m,reply:null,reactions:[]},false,key));
      } else if (m.kind==='voice') {
        kids.push(el('p.lk-p.pre',{text:m.body}));
        if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
          const listen=el('button.wk-btn-ghost',{text:'朗讀文字'});
          listen.onclick=()=>{if(active())speak(key,m.body);};
          kids.push(listen);
        }
      } else {
        kids.push(el('p.lk-p.pre',null,formatted(m.body || summary(m))));
      }
      openSheet('原訊息',kids,{lookup:out,onClose(){
        cancel.abort();
        if (speaking===key) stopSpeak();
        closeViewer();
      }});
    }
    function close() {
      if (shOpen?.lookup===out) closeSheet();
    }
    function pause() {
      query.value=date.value='';
      type.value='all';
      if(member)member.value='';
      lookup?.pause();
    }
    function visibility() { if (L.hidden()) pause(); }
    const events=['visibilitychange','wos:hidden','wos:covered'];
    if (W?.onVisibility) stopVisibility=W.onVisibility(show=>{visible=show;if(!show)pause();});
    else for (const name of events) document.addEventListener(name,visibility);
    window.addEventListener('pagehide',pause);
    lookupSession={
      invalidate:()=>lookup?.invalidate(),
      refreshPeople:()=>lookup?.refreshPeople(),
      dispose(){
        window.removeEventListener('pagehide',pause);
        for (const name of events) document.removeEventListener(name,visibility);
        stopVisibility?.();
        close();
        lookup?.dispose();
      }
    };
    import(new URL('finder/link-panel.mjs',document.baseURI).href).then(({mountLookup})=>{
      if (!attached()) return;
      lookup=mountLookup({el,room:C.id,member,people,query,date,type,output:out,
        rpc:L.rpc,current,summary,author,ago,show,close});
    }).catch(()=>{
      if (!attached()) return;
      const retry=el('button.wk-btn-ghost',{text:'重試'});
      retry.onclick=()=>{if(current())render();};
      out.replaceChildren(el('p.lk-fine',{role:'alert',text:'搜尋工具載入失敗，請確認網路連線。'}),retry);
    });
  }
  function exportSheet() {
    const C=S.chat;
    let pending=false,closed=false;
    const status=el('p.lk-p',{text:'下載本聊天室中你可見的訊息文字與附件名稱。檔案沒有加密，請妥善保管並尊重其他成員隱私。'});
    async function download(ext) {
      if (pending) return;
      pending=true;
      try {
        const rows=[];
        let batch;
        do {
          batch=await L.rpc('history',{p_room:C.id,p_before:rows.at(-1)?.id});
          if (closed || C!==S.chat) return;
          rows.push(...batch);
          status.textContent='整理中 · '+rows.length+' 則';
        } while (batch.length===100);
        rows.reverse();
        const text=rows.map(m=>new Date(m.at).toLocaleString()+'  '+m.author+'\n'+(m.body||m.filename||summary(m))).join('\n\n');
        const contents=ext==='json'?JSON.stringify(rows,null,2):ext==='html'?
          '<!doctype html><meta charset="utf-8"><title>WARMTH</title><pre style="white-space:pre-wrap">'+
          text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</pre>':text;
        const url=URL.createObjectURL(new Blob([contents],{type:'application/octet-stream'}));
        const a=el('a',{download:'WARMTH-'+new Date().toISOString().slice(0,10)+'.'+ext,href:url});
        a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
        closeSheet();
      } finally {pending=false;}
    }
    openSheet('匯出文字紀錄',[status,el('div.lk-list',null,['txt','json','html'].map(ext=>
      action('下載 '+ext.toUpperCase(),()=>download(ext))))],{onClose:()=>{closed=true;}});
  }
  function jumpTo(id) {
    while (top().v !== 'chat' && S.nav.length > 1) S.nav.pop();
    render();
    var C = S.chat, n = C && C.dom && C.dom.list.querySelector('.lk-msg[data-id="' + id + '"],.lk-sys[data-id="' + id + '"]');
    if (n) { C.atBottom = false; n.tabIndex = -1; n.focus({preventScroll:true}); n.scrollIntoView({ block: 'center' }); n.classList.add('hi'); setTimeout(function () { n.classList.remove('hi'); }, 1800); }
  }

  function action(title, fn, value) {
    const button=kv(title,value,'noop');
    button.onclick=()=>Promise.resolve().then(()=>fn(button)).catch(fail);
    return button;
  }
  function toggle(title,checked,fn,hint) {
    const row=sw(title,hint,checked,'noop'), control=row.querySelector('button');
    control.onclick=async()=>{
      if (control.disabled) return;
      control.disabled=true;
      try {
        await fn(!checked);
        checked=!checked;
        control.setAttribute('aria-checked',String(checked));
      } catch(e) { fail(e); }
      finally { control.disabled=false; }
    };
    return row;
  }
  async function privacy() {
    const p=await L.rpc('privacy');
    if (L.protectedMode()) p.protected=true;
    const save=p_options=>L.rpc('privacy',{p_options});
    openSheet('隱私與在線狀態',[
      el('p.lk-fine',{text:'餘溫 ID · '+S.me.id}),
      el('div.lk-list',null,[
        action('複製餘溫 ID',()=>copyText(S.me.id,'已複製')),
        toggle('接受好友申請',p.requests,v=>save({requests:v})),
        p.protected ? el('p.lk-fine',{text:'未成年保護已開啟，僅限好友碼，保持隱身。'}) :
          toggle('公開名片搜尋',p.searchable,v=>save({searchable:v}),'允許用完整暱稱或 ID 找到你的名片並申請好友')
      ]),
      p.protected ? null : section('向好友顯示狀態與輸入提示', ['hidden','online','busy'].map((presence,i)=>
        action(['隱身','在線','忙碌'][i],async()=>{await save({presence});await privacy();},p.presence===presence?'✓':'')))
    ]);
  }
  async function preferences(id) {
    const f=(await L.friends()).find(x=>x.id===id);
    if (!f) return toast('你們已經不是好友');
    const save=async p_options=>{
      await L.rpc('preferences',{p_friend:id,p_options});
      await loadFriends();
    };
    openSheet(f.remark||f.nickname,el('div.lk-list',null,[
      action('分組',()=>editSheet('好友分組',f.label,{max:16,ph:'同學、朋友、遊戲好友或自訂分組',hint:'留空可取消分組。'},label=>save({label})),f.label||'未分組'),
      toggle('允許傳訊息',f.messages,v=>save({messages:v}),'僅影響私聊'),
      toggle('允許邀請',f.invites,v=>save({invites:v}),'群聊和好友聯機')
    ]));
  }
  function report(id,mid) {
    openSheet('檢舉',[
      el('p.lk-fine',{text:mid?'選取原因後送交管理員，附上這則訊息前 500 字供審查。':'選取原因後送交管理員，僅提供帳號和原因。'}),
      el('div.lk-list',null,['騷擾','詐騙','不當內容','兒少安全','其他'].map(p_reason=>action(p_reason,async()=>{
        await L.rpc('report',{p_user:id,p_reason,p_id:mid||null});
        closeSheet();toast('已送出檢舉');
      })))
    ]);
  }

  async function groupBook(C,data,editing) {
    const login=L.loginGuard(), user=uid();
    let panel;
    openSheet(editing?'編輯群世界書':'試讀群世界書',el('p.lk-fine',{text:'載入中…'}),{cls:'tall',onClose:()=>panel?.stop()});
    const token=shTok;
    const close=()=>{if(shOpen?.tok===token)closeSheet();};
    const valid=()=>shOpen?.tok===token && login() && uid()===user && W?.isCurrentProfile?.()!==false &&
      C===S.chat && C.info?.kind==='group' && C.info.me?.id===user && (!editing||C.info.me.owner);
    try{
      const mod=await import(new URL('link-book-panel.mjs',document.baseURI).href);
      if(!valid())return close();
      panel=mod.open({
        sheet,initial:data,editing,valid,close,
        read:signal=>L.rpc('ai',{p_room:C.id},signal),
        save:(p_expected,book,signal)=>{
          if(!editing||!valid())throw new Error('permission');
          return L.rpc('book_save',{p_room:C.id,p_expected,p_book:book.base,p_topics:book.topics},signal);
        },
        accept:updated=>{if(valid())applyScope(C,updated);}
      });
      if(shOpen?.tok===token){
        shOpen.book=panel;
        panel.check(C.scope?.epoch);
      }else panel.stop();
    }catch{
      if(shOpen?.tok===token){close();toast('無法開啟群世界書，請重新讀取聊天室。');}
    }
  }
  function applyScope(C,data) {
    C.scopeTicket=null;
    const invalidate=C.askedHere?.size && (C.scope?.epoch!==data.epoch || data.unverified ||
      !data.enabled || !data.consent);
    C.scope=data;
    if (invalidate) {
      const repaint=Array.from(C.askedHere.values()).some(x=>x.failed);
      C.askedHere.clear();
      if (repaint && C===S.chat) paintList();
    }
    shOpen?.plans?.checkGuest?.();
    shOpen?.checkSource?.();
    if(!data.enabled||!data.consent)shOpen?.pace?.(false);
    C.questions?.check();
    shOpen?.practice?.check();
    shOpen?.correction?.check();
    shOpen?.book?.check(data.epoch);
    shOpen?.roleReview?.check();
    shOpen?.cardCheck?.();
    paintHead();
  }

  async function scope(C,show=false,patch={},read=L.rpc) {
    const ticket=C.scopeTicket={};
    let data;
    try {
      data=await read('ai',{p_room:C.id,...patch});
      if (typeof data?.enabled!=='boolean' || typeof data.consent!=='boolean')
        throw new Error('無法核對群組授權');
    } catch (e) {
      if (C===S.chat && ticket===C.scopeTicket) {
        // A failed check is not evidence that the last grant is still valid.
        applyScope(C,{unverified:true,enabled:false,consent:false,guests:[]});
      } else if (!show && !Object.keys(patch).length) return;
      throw e;
    }
    if (C!==S.chat) return;
    if (ticket!==C.scopeTicket) {
      if (Object.keys(patch).length) return scope(C);
      if (show) toast('群組授權正在更新，請重新開啟');
      return;
    }
    applyScope(C,data);
    if (!show) return;
    const guests=data.guests || [];
    openSheet('AI 授權與世界書',[
      el('p.lk-p',{text:guests.length?'AI · '+guests.map(g=>g.name+'（'+memName(g.owner)+' 帶入）').join('、'):'目前沒有 AI 角色。'}),
      el('p.lk-fine',{text:'全員同意後，角色邀請者設定的模型可收到本聊天室新產生的最近 20 則文字（每則最多 300 字）、聯機暱稱、群主與角色邀請人身分、角色在這個群的設定和群世界書。不含附件、私聊記憶或其他聊天室。可隨時停止；成員、角色或世界書改變後需重新授權。'}),
      guests.length ? el('div.lk-list',null,toggle('同意以上範圍',data.consent,v=>scope(C,false,{p_consent:v,p_expected:data.epoch}),data.enabled?'全員已同意':'等待全員同意')) : null,
      C.info.kind==='group' ? section('本群世界書',[
        el('p.lk-p.pre',{text:data.book||'尚未設定'}),
        data.book_parts ? el('p.lk-fine',{text:'全群都能看完整內容。新版角色會按本句和直接引用挑選話題，舊版可能送出整本。'}) : null,
        data.book_schema===1 && data.book ? action('試讀一句',()=>groupBook(C,data,false),'只在本機') : null,
        C.info.me.owner ? (data.book_schema===1 ? action('編輯世界書',()=>groupBook(C,data,true),'共同背景與話題') :
          el('p.lk-fine',{text:'目前伺服器尚未提供版本核對，群世界書暫時只能查看。'})) : null
      ]) : null
    ]);
  }
  // The room, rather than the whole page, owns presence and poll counters.
  // A stale read may outlive a pagehide, an account switch or a new room.
  function stopIndicators(C) {
    clearInterval(C.statusTimer);
    clearTimeout(C.resetTyping);
    clearTimeout(C.planTimer);
    C.statusTimer = C.resetTyping = C.planTimer = null;
    C.statusRead?.abort();
    C.statusRead = null;
    if (C.planReading) {
      C.planReading.abort();
      C.planReading = null;
      C.planRead = 0;
    }
    C.planAgain = C.statusAgain = false;
  }
  function watchIndicators(C) {
    function change(show) {
      if (C!==S.chat) return;
      if (!show) { stopIndicators(C); return; }
      if (C.statusTimer) return;
      status(C);
      planCounts(C);
      C.statusTimer=setInterval(()=>{status(C); planCounts(C);},30000);
    }
    if (W?.onVisibility) C.stopIndicators=W.onVisibility(change);
    else change(true);
  }
  function status(C,action) {
    if (C!==S.chat || L.hidden() || top().v!=='chat') return;
    if (action==='typing' && Date.now()-C.lastTyping<2500) return;
    if (action) C.lastTyping=Date.now();
    if (!action && C.statusRead) { C.statusAgain=true; return; }
    C.statusRead?.abort();
    const request=C.statusRead=new AbortController();
    const limit=setTimeout(()=>request.abort(),30000);
    L.rpc('status',{p_room:C.id,p_action:action||null},request.signal).then(s=>{
      if (C!==S.chat || request!==C.statusRead || request.signal.aborted || L.hidden()) return;
      C.presence=s.who ? s.who+(s.recording?' 正在錄音…':' 正在輸入…') :
        C.info?.kind==='direct' ? ({online:'● 在線',busy:'忙碌'}[s.presence]||'') : '';
      paintHead();
      clearTimeout(C.resetTyping);
      if (s.who) C.resetTyping=setTimeout(()=>status(C),6100);
    }).catch(()=>{}).finally(()=>{
      clearTimeout(limit);
      if (C.statusRead!==request) return;
      C.statusRead=null;
      if (C.statusAgain) { C.statusAgain=false; status(C); }
    });
  }
  // BEGIN Link revision reader
  // Hold a stable list of rows. Older-page prepends and new arrivals
  // cannot change the offsets while a batch is in flight.
  function changePages(messages) {
    const pages=[];
    for (let end=messages.length;end>0;end-=100) {
      const page=messages.slice(Math.max(0,end-100),end).filter(m=>!m.recalled);
      if (page.length) pages.push(page.map(m=>({m,edited:m.edited,reactions:m.reactions})));
    }
    return pages;
  }
  async function readChanges(pages,read,current,apply) {
    let next=0;
    async function worker() {
      while (current() && next<pages.length) {
        const page=pages[next++], ids=page.map(x=>x.m.id);
        const data=await read('changes',{p_ids:ids});
        if (!current()) return;
        if (!data || typeof data!=='object' || Array.isArray(data)) throw new Error('無法核對聊天內容');
        apply(page,data);
      }
    }
    await Promise.all([worker(),worker()]);
  }
  function applyChanges(page,data,nodes,retire) {
    let changed=false;
    for (const {m,edited,reactions} of page) {
      if (m.recalled) continue;
      const row=data[m.id];
      let dirty=false;
      if (!row) {
        // Revisions may arrive before the recall event. Stop a pending
        // reply as soon as the original becomes unavailable.
        retire?.(m.id);
        Object.assign(m,{recalled:true,body:'',meta:{},reactions:[]});
        dirty=true;
      } else {
        // Respect an edit or reaction acknowledged locally after we read.
        if (row.edited && m.edited===edited && m.edited!==row.edited && typeof row.body==='string') {
          retire?.(m.id);
          m.edited=row.edited;m.body=row.body;dirty=true;
        }
        if (m.reactions===reactions && Array.isArray(row.reactions) &&
            ((reactions?.length||0)!==row.reactions.length || row.reactions.some((x,i)=>{
              const prev=reactions[i];
              return !prev||prev.emoji!==x.emoji||prev.n!==x.n||prev.mine!==x.mine;
            }))) {
          m.reactions=row.reactions;dirty=true;
        }
      }
      if (dirty) {delete nodes['m'+m.id];changed=true;}
    }
    return changed;
  }
  function sameRoomLabels(a,b) {
    const match=(x=[],y=[],fields)=>x.length===y.length &&
      x.every((item,i)=>fields.every(k=>item[k]===y[i][k]));
    return !!a && a.kind===b.kind &&
      match(a.members||[],b.members||[],['id','joined_at','nickname','nick','me','remark','owner','blocked','avatar']) &&
      match(a.guests||[],b.guests||[],['owner','key','name','avatar']);
  }
  // END Link revision reader
  function cancelChanges(C) {
    C.changes?.abort();
    C.changes=null;
  }
  async function syncChanges(C) {
    if (C!==S.chat) return;
    cancelChanges(C);
    lookupSession?.invalidate();
    const job=C.changes=new AbortController();
    if (C.refreshError) {C.refreshError=false;paintHead();}
    const current=()=>S.chat===C && C.changes===job && !job.signal.aborted;
    const pages=changePages(C.msgs);
    const read=async(name,args={})=>{
      for (let attempt=0;current();attempt++) {
        const request=new AbortController(), stop=()=>request.abort();
        const timer=setTimeout(stop,30000);
        job.signal.addEventListener('abort',stop,{once:true});
        try {
          return await L.rpc(name,{p_room:C.id,...args},request.signal);
        } catch (e) {
          if (!current()) return;
          if (e.code!=='NET'||attempt>=2) throw e;
        } finally {
          clearTimeout(timer);
          job.signal.removeEventListener('abort',stop);
        }
        await new Promise(done=>setTimeout(done,attempt?1600:400));
      }
    };
    try {
      // Ask permission afresh on every revision, independently of the
      // message read. The changes RPC enforces membership on every page.
      // Only the unpatched permission read can use a retrying transport.
      const permission=scope(C,false,{},read).catch(e=>e);
      const info=await read('room');
      if (!current()) return;
      const version=C.nameVer;
      setInfo(info);
      if (top().v==='chat') paintHead();
      else if (top().v==='info') render();
      if (C.nameVer!==version) {paintReply(C);paintList();}
      await readChanges(pages,read,current,(page,data)=>{
        if (applyChanges(page,data,C.nodes,id=>TOPW?.WarmthGuests?.retract?.(C.id,id))) {
          paintReply(C);paintList();
        }
      });
      const failed=await permission;
      if (failed) throw failed;
    } catch (e) {
      if (!current()) return;
      if (e.code==='LINK_FORBIDDEN') {toast(e.message);leaveToHome();return;}
      C.refreshError=true;
      shOpen?.checkPace?.();
      paintHead();
      throw e;
    } finally {
      if (C.changes===job) cancelChanges(C);
    }
  }
  const manage=(id,action,p_body)=>L.rpc('manage',{p_id:id,p_action:action,p_body});
  function summary(m) {
    return String(m.body || m.meta?.name || ({image:'圖片',sticker:'表情包',asset:'附件',activity:'好友聯機'})[m.kind] || '訊息').slice(0,70);
  }
  async function reference(id) {
    const C=S.chat;
    const m=await manage(id,'get');
    if (C!==S.chat || m.room!==C.id) return;
    closeSheet();
    if (C.msgs.some(x=>x.id===id)) return jumpTo(id);
    openSheet('原訊息 · '+memName(m.sender),buildMsg(m,false,'m'+m.id));
  }
  function messageExtras(C,m,items,valid,resolveTarget) {
    const push=(label,fn)=>items.push({label,valid,resolveTarget,run:()=>Promise.resolve().then(fn).catch(fail)});
    if(canCorrect(C,m)) push('更正稱呼與口吻',()=>correctReply(C,m,valid));
    if (!isMine(m) && m.sender!==S.me.id) push('檢舉',()=>report(m.sender,m.id));
    if (!['text','voice','asset','image','sticker','bot'].includes(m.kind)) return;
    // Build at most one pair map for the two actions. Unrelated text,
    // ordinary bots and attachments don't need a history scan.
    const pairs=(m.kind==='bot' && m.meta?.answered || m.kind==='text' && m.meta?.to_guest && isMine(m))
      ?directedPairs(C.id,C.msgs):null;
    const to=followTarget(C,m,pairs);
    if (to) push('問同一位角色',()=>askSame(C,to,valid));
    if (to && questionPace(C,m,pairs)) {
      const copy=paceCopy(),login=L.loginGuard();
      push(copy.replyTime,()=>showQuestionPace(C,m,valid,login,to.epoch,copy));
    }
    push('引用',()=>{
      C.reply=m.id;
      if (C.toGuest) selectDirect(C,{...C.toGuest,ref:null});
      paintReply(C);
      C.dom.inp.focus();
    });
    if (m.kind==='text' && isMine(m)) push('編輯',()=>editSheet('編輯訊息',m.body,{multi:true,max:2000},async v=>{
      const next=await manage(m.id,'edit',v);
      TOPW?.WarmthGuests?.retract?.(C.id,m.id);
      if (valid()) {Object.assign(m,next);delete C.nodes['m'+m.id];paintReply(C);paintList();}
    }));
    push('表情回應',()=>reactions(C,m));
    push('收藏',async()=>{await manage(m.id,'save');toast('已加入本聊天室收藏');});
    if (C.info.kind==='direct'||C.info.me.owner) push(C.scope?.pin===m.id?'取消置頂':'置頂',async()=>{
      await manage(m.id,'pin'); await scope(C);
    });
    if (['text','voice','image','sticker','asset'].includes(m.kind)) push('轉發',async()=>{
      const list=await L.rooms();
      if (!valid()) return;
      openSheet('轉發至其他聊天',el('div.lk-list',null,
        list.filter(r=>r.id!==C.id && (!r.peer || r.peer.friend)).map(r=>action(roomName(r),()=>{
          confirmSheet('轉發給 '+roomName(r),summary(m),'確認轉發',false,async()=>{
            const src=await manage(m.id,'get');
            const meta=src.kind==='asset' ? await L.rpc('asset',{p_id:m.id}) : src.meta;
            if (!valid()) return;
            if (src.kind==='asset') meta.data=meta.data.replace(/\s/g,'');
            await L.send(r.id,src.kind,src.body,meta);
            toast('已轉發');
          });
        })).concat(el('p.lk-fine',{text:'僅列出其他真人聊天。請先取得對方同意，避免轉發私人資料。'}))
      ));
    });
  }
  async function saved() {
    const C=S.chat, list=await L.rpc('saved',{p_room:C.id});
    if (S.chat!==C) return;
    openSheet('本聊天室收藏',list.length ? list.map(m=>el('div.lk-list',null,[
      action(summary(m),()=>reference(m.id),dayLabel(m.at)),
      action('取消收藏',async()=>{await manage(m.id,'unsave');await saved();})
    ])) : el('p.lk-p',{text:'長按一則訊息即可收藏。'}));
  }
  function paintReply(C) {
    shOpen?.checkSource?.();
    const to=C.toGuest;
    const m=to?.ref?directSource(C,to):C.msgs.find(m=>m.id===C.reply && !m.recalled);
    if (to?.ref && !m) {
      C.dom.reply.hidden=false;
      C.dom.reply.textContent=(C.loading?'正在確認引用…':'引用已變更或無法讀取，請重新選擇或取消')+'　×';
      return;
    }
    C.dom.reply.hidden=!m;
    C.dom.reply.textContent=m?'引用 · '+summary(m)+'　×':'';
    if (!m) C.reply=null;
  }
  function draftKey(C) {return 'warmth.friend.draft.'+uid()+'.'+C.id;}
  function draft(C,text) {
    C.draft=text;
    try {if (text) sessionStorage.setItem(draftKey(C),text);else sessionStorage.removeItem(draftKey(C));} catch {}
  }
  function bubble(C) {
    const key='warmth.link.bubbles.'+uid()+'.'+C.id;
    const colors=ls(key)||{}, inputs=[];
    const fields=[['mine','我的氣泡','color','#cae4ff'],['theirs','對方的氣泡','color','#edf5ff'],['radius','圓角','range',18],['opacity','不透明度','range',95]];
    const apply=()=>{
      for(const [k] of fields) main.style.removeProperty('--bubble-'+k);
      for(const k of ['mine','theirs']) if (/^#[0-9a-f]{6}$/i.test(colors[k])) {
        const [r,g,b]=colors[k].slice(1).match(/../g).map(v=>parseInt(v,16)/255)
          .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
        main.style.setProperty('--bubble-'+k,colors[k]);
        main.style.setProperty('--bubble-'+k+'-ink',.2126*r+.7152*g+.0722*b>.179?'#081624':'#fff');
      }
      main.style.setProperty('--bubble-radius',Number(colors.radius)+'px');
      main.style.setProperty('--bubble-opacity',Number(colors.opacity)+'%');
      const own=!!colors.mine;
      if (main.classList.toggle('custom-bubbles',own)!==C.ownBub) { C.ownBub=own;C.nodes={};paintList(); }
    };
    apply();
    return ()=>{
      for (const [k,name,type,val] of fields) {
        const inp=el('input',{type,value:colors[k]??val,min:k==='radius'?2:45,max:k==='radius'?26:100});
        inp.oninput=()=>colors[k]=inp.value;
        inputs.push(el('label.lk-row',null,[el('span.lk-tx',{text:name}),inp]));
      }
      openSheet('氣泡工坊',[
        el('div.lk-list',null,inputs),
        action('儲存至本機',()=>{for (const [k,,,val] of fields) colors[k]??=val;ls(key,colors);apply();closeSheet();}),
        action('跟隨主題',()=>{ls(key,null);bubble(C);closeSheet();})
      ]);
    };
  }
  function qrCard() {
    const qr=window.qrcode(0,'M');
    qr.addData('warmth:friend:'+S.me.code);
    qr.make();
    const list=[el('img.lk-qr',{src:qr.createDataURL(6,24),alt:'好友碼 '+code4(S.me.code)}),
      el('p.lk-fine.center',{text:'只和你信任的人分享。換一組好友碼後，舊二維碼會失效。'})];
    if (window.BarcodeDetector) list.push(action('拍照或選擇二維碼',()=>{
      const file=el('input',{type:'file',accept:'image/*'});
      file.onchange=async()=>{
        let bitmap;
        try {
          bitmap=await createImageBitmap(file.files[0]);
          const codes=await new BarcodeDetector({formats:['qr_code']}).detect(bitmap);
          const m=/^warmth:friend:([2-9A-HJ-NP-Z]{8})$/.exec(codes[0]?.rawValue);
          if (m) addSheet(m[1]);else toast('找不到餘溫好友碼');
        } catch {toast('無法讀取，請手動輸入好友碼');} finally {bitmap?.close();}
      };
      file.click();
    }));
    else list.push(el('p.lk-fine',{text:'此瀏覽器不支援掃碼，可直接輸入八位好友碼。'}));
    openSheet('好友二維碼',list);
  }
  // ---------- 點擊 ----------
  const calls=window.WarmthFriendCall({L,S,el,add,action,openSheet,closeSheet,fail,toast,setPanel,onIncoming});
  const media=window.WarmthLinkMedia({L,S,el,add,action,openSheet,closeSheet,fail,toast,queue,status,setPanel});
  const together=window.WarmthTogether({L,S,el,add,action,openSheet,closeSheet,fail,toast,setPanel,memName,onIncoming,media});
  var ACT = {
    'create-activity':b=>together.create(b.dataset.type).catch(fail),
    'group-plans':openPlans,
    'group-fm': b=>{
      const C=S.chat;
      if (!C||C.info?.kind!=='group'||!W?.go) return;
      // A short, viewer-bound filter. The receiving page does not open,
      // join, post in, or accept voice for any program automatically.
      try {sessionStorage.setItem('warmth.air.open',JSON.stringify({room:C.id,at:Date.now(),user:L.session()?.id}));}catch{}
      setPanel('');
      W.go('Air.html',b);
    },
    'call-voice':()=>calls.create(false),
    'call-video':()=>calls.create(true),
    call:b=>calls.view(b.dataset.id).catch(fail),
    qr:qrCard,
    activity:b=>together.open(b.dataset.id),
    files:media.files,
    record:media.record,
    asset:b=>media.view(b).catch(fail),
    privacy:()=>privacy().catch(fail),
    'cancel-direct':()=>{ const C=S.chat; if(C){selectDirect(C,null);paintReply(C);C.dom.inp.focus();} },
    'cancel-reply':()=>{
      const C=S.chat;C.reply=null;
      if (C.toGuest?.ref) selectDirect(C,{...C.toGuest,ref:null});
      paintReply(C);
    },
    saved:()=>saved().catch(fail),
    export:exportSheet,
    bubble:()=>bubble(S.chat)(),
    'retry-changes':()=>{
      const C=S.chat;
      if (C?.refreshError && !C.changes) syncChanges(C).catch(fail);
    },
    scope:()=>scope(S.chat,true).catch(fail),
    preferences:b=>preferences(b.dataset.id).catch(fail),
    report:b=>report(b.dataset.id),
    'block-request':b=>blockUser(b.dataset.id,'這位申請者'),
    back: function () { if (!closeTop()) { if (W && W.back) W.back(); else history.back(); } },
    'sheet-close': function () { if(!shOpen?.roleReview?.back()&&!shOpen?.book?.back())closeSheet(); },
    'sheet-fn': function (b) { var f = sheetFns[b.getAttribute('data-f')]; if (f) f(b); },
    'viewer-close': function () { closeViewer(); },
    noop: function () {},
    retry: function (b) { run(b, boot(true)).catch(function () {}); },
    account: function (b) { if (W && W.go) W.go('Account', b); },
    'retry-rooms': function () {
      if(!S.listError || !S.listW)return;
      S.listError=false; paintHome(); S.listW.now();
    },
    'retry-friends': function () { loadFriends(false); },
    tab: function (b) { S.tab = b.getAttribute('data-t'); ls('warmth.link.tab', S.tab); Array.prototype.forEach.call(b.parentNode.querySelectorAll('[role="tab"]'), function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); }); paintHome(); },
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
    emo: function (b) { var C = S.chat, i = C.dom.inp, e = b.getAttribute('data-e'), a = i.selectionStart == null ? i.value.length : i.selectionStart; i.value = (i.value.slice(0, a) + e + i.value.slice(i.selectionEnd == null ? a : i.selectionEnd)).slice(0, 2000); draft(C,i.value); try { i.selectionStart = i.selectionEnd = a + e.length; } catch (x) { /* 略過 */ } grow(); },
    'stk-big': function (b) { queue('sticker', '', { id: b.getAttribute('data-id'), name: b.getAttribute('data-n') }); },
    'stk-lib': function (b) { var s = (stkLib || [])[Number(b.getAttribute('data-i'))], C = S.chat; if (!s) return; run(b, L.stickerFrom(s.url)).then(function (img) { if (S.chat === C) queue('sticker', '', { img: img, name: String(s.name || '').slice(0, 20) }); }, function (e) { if (!e || !e.quiet) toast('這個表情傳不了：' + ((e && e.message) || '')); }); },
    'pick-img': function () {
      const C=S.chat, picker=el('input',{type:'file',accept:'image/*',multiple:true});
      picker.onchange=async()=>{
        if (C!==S.chat) return;
        setPanel('');
        for (const file of picker.files) {
          if (C!==S.chat) return;
          try {if(file.type==='image/gif') await media.send(C,file);else await sendImage(file);} catch(e) {fail(e);}
        }
      };
      picker.click();
    },
    'voice-new': function () { voiceSheet(); },
    'packet-new': function () { packetSheet('redpacket'); },
    'transfer-new': function () { packetSheet('transfer'); },
    'guest-new': function () { var C = S.chat; if (C && C.guestMine) guestSheet(C.guestMine.key,C.guestMine.owner); else guestNew(); },
    guest: function (b) { guestSheet(b.getAttribute('data-k'),b.getAttribute('data-owner')); },
    notice: function () { var i = S.chat && S.chat.info; if (i) openSheet('群公告', el('p.lk-p.pre', { text: i.notice || '還沒有群公告。' })); },
    'retry-older': loadOlder,
    tobottom: function () {
      const C=S.chat;
      C.fresh=0;
      pinBottom(C); paintPill(); markRead();
    },
    voice: function (b) { var C = S.chat, row = b.closest('.lk-msg'), key = row.getAttribute('data-key'), id = Number(row.getAttribute('data-id')), m = id ? C.msgs.filter(function (x) { return x.id === id; })[0] : pendBy(row.getAttribute('data-cid')); if (!m) return; var was = C.voiceOpen[key]; C.voiceOpen[key] = !was; if (!was) speak(key, m.body); else stopSpeak(); paintList(); },
    view: function (b) { var im = b.querySelector('img'); if (im) openViewer(im.getAttribute('src')); },
    packet: function (b) { openPacket(Number(b.getAttribute('data-id'))); },
    'restore-ask':b=>{
      const C=S.chat, p=pendBy(b.getAttribute('data-cid'));
      if (!C || p?.state!=='failed' || !p.restore || !p.destination?.ref?.follow || p.sender!==uid()) return;
      if (C.dom.inp.value || C.toGuest || C.reply) return toast('輸入列已經有草稿，請先保留原稿');
      C.dom.inp.value=p.body;
      C.reply=p.meta.reply;selectDirect(C,p.destination);
      draft(C,p.body);dropPend(p);grow();paintReply(C);C.dom.inp.focus();
    },
    'retry-msg': function (b) { var p = pendBy(b.getAttribute('data-cid')); if (p && !p.restore) deliver(p); },
    'drop-msg': function (b) { dropPend(pendBy(b.getAttribute('data-cid'))); },
    member: function (b) { memberSheet(b.getAttribute('data-id')); },
    info: function () { if (S.chat && S.chat.info) go({ v: 'info' }); },
    // 聊天資訊
    search: function () { go({ v: 'search' }); },
    jump: function (b) { reference(Number(b.dataset.id)).catch(fail); },
    remark: function () { var C = S.chat, p = C.info.peer; editSheet('備註', p.remark, { max: 24, ph: '只有你看得到', hint: '備註只有你自己看得到。' }, function (v) { return L.remark(p.id, v).then(function () { toast('備註改好了'); loadFriends(); if (S.listW) S.listW.now(); return refreshInfo(); }); }); },
    'group-with': function () { newGroup([S.chat.info.peer.id]); },
    'tg-mute': function (b) { var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on ? 'true' : 'false'); run(b, patchRoom({ muted: on })).catch(function (e) { b.setAttribute('aria-checked', on ? 'false' : 'true'); if (!e || !e.quiet) fail(e); }); },
    'tg-pin': function (b) { var on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on ? 'true' : 'false'); run(b, patchRoom({ pinned: on })).catch(function (e) { b.setAttribute('aria-checked', on ? 'false' : 'true'); if (!e || !e.quiet) fail(e); }); },
    'bg-set': function () { var C = S.chat; pickImage(function (f) { return L.compress(f).then(function (r) { var st = bgStore(), ks = Object.keys(st); if (ks.length >= 6 && !st[C.id]) delete st[ks[0]]; st[C.id] = r.img; bgStore(st); if (!L.okImg(bgStore()[C.id])) { toast('這台裝置的空間不夠，背景存不進去'); return; } toast('背景換好了'); render(); }); }); },
    'bg-clear': function () { var st = bgStore(); delete st[S.chat.id]; bgStore(st); toast('恢復成預設背景'); render(); },
    clear: function () {
      const C=S.chat;
      confirmSheet('清空聊天記錄', '清空之後，你這邊看不到之前的訊息（對方那邊不變），不能復原。', '清空', true, async()=>{
        if (S.chat!==C) return;
        const pending=new Set(C.pend);
        const r=await L.clear(C.id);
        if (!Number.isSafeInteger(r?.cleared)) throw new Error('未收到清空回執，請重新讀取');
        if (S.chat!==C) {TOPW?.WarmthGuests?.retract?.(C.id,r.cleared,true);return;}
        C.pend=C.pend.filter(m=>!pending.has(m));
        clearThrough(C,r.cleared);
        toast('清空了');
        if (S.listW) S.listW.now();
      });
    },
    'block-peer': function () { var p = S.chat.info.peer; blockUser(p.id, p.remark || p.nickname); },
    'del-peer': function () { var p = S.chat.info.peer; removeFriend(p.id, p.remark || p.nickname); },
    invite: function () {
      var C = S.chat, inside = C.mem, open = function (fr) {
        pickSheet('邀請好友進群', fr.filter(function (f) { return !inside[f.id]; }), { ok: '邀請', empty: '你的聯機好友都已經在群裡了。' }, function (ids) { return L.invite(C.id, ids).then(function () { closeSheet(); toast('邀請好了'); return refreshInfo(); }); });
      };
      withFriends(open);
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
    var f = ACT[b.getAttribute('data-a')]; if (f) f(b, e);
  });
  scrim.addEventListener('click', function () { if(!shOpen?.roleReview?.back()&&!shOpen?.book?.back())closeSheet(); });
  viewer.addEventListener('click', function (e) { if (e.target === viewer || e.target.tagName === 'IMG') closeViewer(); });

  // 長按（或右鍵、鍵盤 Enter）自己或別人的訊息：複製、撤回
  (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu,openMenuFor})=>{
    registerMenu('.lk-msg [data-menu]',messageActions);
    root.addEventListener('keydown',e=>{
      if ((e.key==='Enter' || e.key===' ') && e.target.matches('div[data-menu]')) {
        e.preventDefault();
        openMenuFor(e.target,messageActions);
      }
    });
  }).catch(()=>toast('訊息選單載入失敗，請重新整理'));
  root.addEventListener('keydown',e=>{
    if (e.key==='Escape' && (closeViewer() || shOpen?.roleReview?.back() || shOpen?.book?.back() || shOpen?.practice?.back() || shOpen?.correction?.back() || shOpen?.plans?.back() || closeSheet())) e.preventDefault();
  });

  // 外殼的返回（手勢、返回鍵）先問這裡：有面板先收面板，再一層一層退
  function closeTop() {
    if (closeViewer() || shOpen?.roleReview?.back() || shOpen?.book?.back() || shOpen?.practice?.back() || shOpen?.correction?.back() || shOpen?.plans?.back()) return true;
    if (closeSheet()) return true;
    var C = S.chat; if (C && C.panel && top().v === 'chat') { setPanel(''); return true; }
    return back();
  }
  if (W) { var hb = W.handleBack; W.handleBack = function () { return closeTop() || (hb ? hb() : false); }; }
  document.addEventListener('wos:shown', function () { if (S.gate && S.gate.state !== 'ok') boot(true); });

  // Dispose even an already-open sheet on logout or a switch to a different account.
  const owner=L.session()?.id, hostDoc=window.top.document;
  function accountChanged(e) {
    if (e.type==='yowen:authenticated' && owner===e.detail?.id) return;
    stopAll(); closeViewer(); closeSheet(); root.hidden=true;
    location.replace(location.pathname+'#friends');
  }
  const authEvents=['yowen:logout','yowen:authenticated'];
  for(const ev of authEvents) hostDoc.addEventListener(ev,accountChanged);
  window.addEventListener('pagehide',e=>{
    if(e.persisted)return;
    home?.dir?.destroy();
    pickRequest++;
    cancelFriendRead();
    for(const ev of authEvents) hostDoc.removeEventListener(ev,accountChanged);
  });
  for (const ev of ['visibilitychange','wos:shown','wos:uncovered']) document.addEventListener(ev,markRead);
  boot().catch(function (e) { S.gate = { state: 'offline', msg: (e && e.message) || '現在用不了，等一下再試。' }; render(); });
})();
