/* WARMTH PAY 餘溫錢包（os/Pay.html）：沉浸式虛擬生活錢包。所有資產都是模擬的，和虹幣完全分開（不能拿來買虹幣、語言包、付 AI 費用）。
 * 後端：GET /api/pay（總覽）、/api/pay/tx（記帳）、/api/pay/spend（消費，可以用角色給的副卡）、/api/pay/cards/:id/accept|return、
 *       /api/pay/ask…（TA 請你付款、給 TA 的卡：yw-pay-ask.js，畫面在 pay-ask.js）、
 *       /api/pay/packets/claim、/api/pay/drafts/:id/ok|no、/api/pay/profile、/api/pay/chars/:id、/api/pay/market…（index.app.js 的 yp* 函式）。
 * 發紅包、轉帳給角色沿用聊天的路由：/api/characters/:id/redpacket、/api/life/wallet/transfer（TA 會照個性回應）。
 * 每個身分一個資料庫（yw-idn.js），切換身分時錢包、交易、卡片都一起換。 */
(function () {
  'use strict';
  var W = window.WOS;
  var root = document.getElementById('pyroot'), view = document.getElementById('pyview'), wrap = document.getElementById('pysheet'), toastEl = document.getElementById('pytoast');
  if (!W || !root) return;
  var S = { tab: 'wallet', d: null, mk: null, sub: '', month: '', mtx: null, err: '', rng: 'month', off: 0, st: null, billImg: '' };
  try { var t0 = sessionStorage.getItem('warmth.pay.tab'); if (t0) { S.tab = t0; sessionStorage.removeItem('warmth.pay.tab'); } } catch (e) { /* 略過 */ }
  if (/#(cards|assets|me|ledger)/.test(location.hash)) { var h = location.hash.slice(1); if (h === 'ledger') S.sub = 'ledger'; else S.tab = h; }

  var FACES = {
    minimal: { n: '極簡純白', bank: 'MINIMAL BANK', mk: '◇' }, sakura: { n: '櫻花奶油', bank: 'SAKURA BANK', mk: '✿' }, black: { n: '黑金奢華', bank: 'BLACK GOLD', mk: '✦' },
    aqua: { n: '水色琉璃', bank: 'AQUA BANK', mk: '☁' }, matcha: { n: '抹茶森林', bank: 'MATCHA BANK', mk: '❋' }, lunar: { n: '夢幻芋泥', bank: 'LUNAR BANK', mk: '☾' },
    teddy: { n: '奶茶小熊', bank: 'TEDDY BANK', mk: '♡' }, galaxy: { n: '宇宙星海', bank: 'GALAXY BANK', mk: '✧' }
  };
  var CATC = { 餐飲: '#E39A5C', 交通: '#6FA3D8', 購物: '#D97BA0', 娛樂: '#9B83D6', 居家: '#7FB38A', 醫療: '#E06C6C', 學習: '#5BAFB3', 人情: '#D2A24C', 旅行: '#4F8FC9', 寵物: '#C39A73', 收入: '#2F8F6B', 其他: '#9AA2B1' };
  function catColor(c) { if (CATC[c]) return CATC[c]; var h = 0; for (var i = 0; i < c.length; i++) h = (h * 31 + c.charCodeAt(i)) % 360; return 'hsl(' + h + ',45%,62%)'; }

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d, cls) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '><path d="' + d + '"/></svg>'; }
  var IC = { gift: 'M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5C9.6 7.5 7.4 6.6 7.4 4.9 7.4 3.7 8.3 3 9.3 3 11 3 12 5.2 12 7.5zM12 7.5c2.4 0 4.6-.9 4.6-2.6 0-1.2-.9-1.9-1.9-1.9C13 3 12 5.2 12 7.5z', tf: 'M4 9h14l-4-4M20 15H6l4 4', rp: 'M6 3.5h12v17H6zM6 8.5c3 2 9 2 12 0M12 11v.01', cards: 'M3.5 6.5h17v11h-17zM3.5 10h17', book: 'M5 4.5h11a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2zM9 8.5h5M9 12h5', l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', chev: 'M9 6l6 6-6 6' };
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); }
  function sym() { return (S.d && S.d.profile && S.d.profile.symbol) || '¥'; }
  function num(n) { return (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money(n, signed) { var v = +n || 0; return (signed ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '')) + sym() + ' ' + num(Math.abs(v)); }
  function when(t) {
    var d = new Date(t), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
    var hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (d.toDateString() === now.toDateString()) return hm;
    if (d.toDateString() === y.toDateString()) return '昨天';
    return (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function pic(u) {
    u = typeof u === 'string' ? u.trim() : '';
    if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(u)) return '';
    try { return new URL(u, window.top.location.href).href; } catch (e) { return ''; }
  }
  function charOf(id) { return ((S.d && S.d.chars) || []).filter(function (c) { return c.id === id; })[0] || null; }
  function avatar(c, name) {
    return '<span class="py-av" data-pay-face="' + esc(c.id) + '">' + esc(Array.from(String(name || c.name || '?'))[0]) + '</span>';
  }
  var stopFaces, repeatedRevision = false;
  function releaseFaces() {
    if (stopFaces) { stopFaces(); stopFaces = null; }
  }
  function mountFaces() {
    if (!front || !ownPage() || !S.d || S.tab !== 'me' || S.sub || stopFaces) return;
    var list = Array.from(view.querySelectorAll('[data-pay-face]'));
    if (!list.length) return;
    var snapshot = S.d, records = new Map(snapshot.chars.map(c => [c.id, c]));
    var visible = new Set(), pending = new Set(), active, observer, frame, stopped = false;
    function current() { return !stopped && front && ownPage() && S.d === snapshot; }
    function reset(el) {
      var c = records.get(el.dataset.payFace);
      el.textContent = Array.from(String(c?.name || '?'))[0];
    }
    function paint(el, source) {
      if (!current() || !visible.has(el) || !el.isConnected || !source) return;
      var local = W.portraitImage(source), url = local ? '' : pic(source);
      if (local) el.innerHTML = local;
      else if (url) {
        var img = document.createElement('img');
        img.decoding = 'async'; img.alt = ''; img.referrerPolicy = 'no-referrer';
        img.onerror = function () { if (img.parentNode === el) reset(el); };
        img.src = url;
        el.replaceChildren(img);
      }
    }
    function drain() {
      if (!current() || active || !pending.size) return;
      var batch = Array.from(pending).slice(0, 12);
      var params = new URLSearchParams({ view: 'friend-cards', since: snapshot.avatarRevision });
      for (var el of batch) { pending.delete(el); params.append('avatar', el.dataset.payFace); }
      var request = active = new AbortController();
      W.api('/api/characters?' + params, { signal: request.signal }).then(function (rows) {
        if (!current() || request.signal.aborted) return;
        var faces = new Map(rows.map(c => [c.id, c.avatar]));
        for (var item of batch) if (!pending.has(item)) paint(item, faces.get(item.dataset.payFace));
        repeatedRevision = false;
      }).catch(function (err) {
        if (!current() || request.signal.aborted || err?.status !== 409 || repeatedRevision) return;
        // A newer profile revision invalidates this whole batch. Retry the
        // current list once, keeping the initials on any further failure.
        repeatedRevision = true;
        releaseFaces();
        load();
      }).finally(function () {
        if (request === active) active = null;
        if (current()) drain();
      });
    }
    function mark(el, show) {
      if (visible.has(el) === show) return;
      if (!show) { visible.delete(el); pending.delete(el); reset(el); return; }
      visible.add(el);
      if (snapshot.avatarRevision) pending.add(el);
      else paint(el, records.get(el.dataset.payFace)?.avatar);
    }
    function scan() {
      frame = 0;
      if (!current()) return;
      var area = view.getBoundingClientRect();
      var shown = list.map(el => { var box = el.getBoundingClientRect(); return box.bottom >= area.top - 64 && box.top <= area.bottom + 64; });
      list.forEach((el,i) => mark(el,shown[i]));
      drain();
    }
    function queue() { if (!frame) frame = requestAnimationFrame(scan); }
    stopFaces = function () {
      stopped = true; observer?.disconnect(); active?.abort();
      cancelAnimationFrame(frame);
      view.removeEventListener('scroll',queue); window.removeEventListener('resize',queue);
      visible.forEach(reset); visible.clear(); pending.clear();
    };
    if (window.IntersectionObserver) {
      observer = new IntersectionObserver(function (entries) {
        if (!current()) return;
        entries.forEach(row => mark(row.target, row.isIntersecting));
        drain();
      }, {root:view,rootMargin:'64px 0px'});
      list.forEach(el => observer.observe(el));
    } else {
      view.addEventListener('scroll',queue,{passive:true});
      window.addEventListener('resize',queue); queue();
    }
  }
  function idName() {
    try { var a = window.YWIdn && YWIdn.active && YWIdn.active(); if (a && (a.name || a.nick)) return a.name || a.nick; } catch (e) { /* 略過 */ }
    var p = S.d && S.d.profile; if (p && p.holder) return p.holder;
    try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se && se.nick) return se.nick; } catch (e) { /* 略過 */ }
    return '我';
  }
  function api(path, body, method) {
    if (body === undefined && !method) return W.api(path);
    if (path.startsWith('/api/pay/') && !path.includes('?')) path += '?view=summary';
    return W.api(path, { method: method || 'POST', body: body === undefined ? {} : body });
  }
  var pageOwner = W.draftOwner(), front = false, dirty = true, read, rT = 0;
  function ownPage() { return W.isCurrentProfile() && W.draftOwner() === pageOwner; }
  function stopRead() {
    clearTimeout(rT); rT = 0;
    if (read) { read.controller.abort(); read = null; }
  }
  function refreshSoon() {
    dirty = true;
    if (!front || !wrap.hidden || !ownPage() || read) return;
    clearTimeout(rT);
    rT = setTimeout(load, 400);
  }
  function load() {
    clearTimeout(rT); rT = 0;
    if (!front || !ownPage()) { dirty = true; return Promise.resolve(); }
    if (read) { dirty = true; return read.done; }
    dirty = false;
    var task = read = {controller:new AbortController()};
    task.done = W.api('/api/pay?view=summary', { signal:task.controller.signal }).then(function (d) {
      if (read !== task || !front || !ownPage()) return;
      if (!d?.profile || !Array.isArray(d.chars)) throw new Error('未取得最新資料');
      S.d = d; S.err = ''; if (ledgerPage || S.st) refreshLedger(); render(); return d;
    }).catch(function (e) {
      if (read !== task || !front || !ownPage()) return;
      S.err = e && e.message === 'offline' ? '請從 WARMTH OS 裡打開餘溫錢包' : '讀不到錢包，請再試一次。';
      render();
    }).finally(function () {
      if (read !== task) return;
      read = null;
      if (dirty) refreshSoon();
    });
    return task.done;
  }
  function apply(p) { return p.then(function (d) {
    if (!ownPage()) return d;
    if (d && d.profile) { stopRead(); S.d = d; S.err = ''; }
    if (front) render(); else dirty = true;
    return d;
  }); }
  function fail(e) { toast(e && e.message ? e.message : '沒有成功'); }

  // ---------- 卡面 ----------
  function card(face, o) {
    face = face || {}; o = o || {};
    var f = FACES[face.preset] || FACES.minimal, st = '';
    if (face.c1 && face.c2) st += '--pc-bg:linear-gradient(135deg,' + face.c1 + ',' + face.c2 + ');';
    if (face.img) st += '--pc-bg:url(' + face.img + ') center/cover;';
    if (face.css) st += face.css;
    return '<div class="pc pf-' + esc(FACES[face.preset] ? face.preset : 'minimal') + (face.holo ? ' holo' : '') + (face.glass ? ' glass' : '') + (o.mini ? ' mini' : '') + '"' + (st ? ' style="' + esc(st) + '"' : '') + '>' +
      (o.status ? '<span class="pc-st">' + esc(o.status) + '</span>' : '') +
      '<div class="pc-top"><span><b class="pc-bank">' + esc(o.bank || f.bank) + '</b>' + (o.sub ? '<span class="pc-sub">' + esc(o.sub) + '</span>' : '') + '</span>' + (o.status ? '' : '<span class="pc-mk" aria-hidden="true">' + esc(face.text || f.mk) + '</span>') + '</div>' +
      (face.sign ? '<span class="pc-sign">' + esc(face.sign) + '</span>' : '') +
      (o.preview ? '<div class="pc-mid"></div>' : '<div class="pc-mid"><small>' + esc(o.label || 'TOTAL BALANCE') + '</small><b>' + esc(o.amount || '') + '</b></div>') +
      '<div class="pc-bot"><span>' + esc(o.num || '•••• 0000') + '</span>' + (o.preview ? '' : '<span>' + esc(o.kind || 'VIRTUAL DEBIT') + '</span>') + '</div></div>';
  }
  function myCard(mini) {
    var p = S.d.profile;
    return card(p.face, { bank: p.bank || 'WARMTH BANK', amount: money(S.d.balance), num: '•••• •••• •••• ' + p.card4, mini: mini });
  }
  function giftCard(c, mini) {
    var st = c.status === 'offer' ? '待收下' : c.status === 'paused' ? '已暫停' : '';
    return card(c.face, { bank: c.type === 'black' ? 'WARMTH PRIVATE BANK' : 'PRIVATE BANKING', sub: c.name, label: c.period === 'once' ? '禮品卡餘額' : c.period === 'day' ? '今日剩餘可用額度' : '本月剩餘可用額度', amount: money(c.left), num: (charOf(c.charId) ? '' : '') + '•••• ' + c.card4, kind: String(c.charName || '').toUpperCase().slice(0, 14), mini: mini, status: st });
  }

  // ---------- 畫面 ----------
  function render() {
    releaseFaces();
    Array.prototype.forEach.call(root.querySelectorAll('.py-tabs [data-t]'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-t') === S.tab && !S.sub)); });
    if (S.err) { view.innerHTML = '<p class="py-load">' + esc(S.err) + ' <button type="button" data-a="retry-wallet">重試</button></p>'; return; }
    if (!S.d) return;
    var h = S.sub === 'ledger' ? ledgerHtml() : S.tab === 'cards' ? cardsHtml() : S.tab === 'assets' ? assetsHtml() : S.tab === 'me' ? meHtml() : walletHtml();
    view.innerHTML = '<div class="py-enter">' + h + '</div>';
    mountFaces();
    if (S.tab === 'assets' && !S.sub && !S.mk) loadMarket();
    ensureLedger();
  }
  function head(t) { return '<div class="py-h1"><b>' + esc(t) + '</b><span class="py-who"><i aria-hidden="true"></i>' + esc(idName()) + '</span></div>'; }

  function walletHtml() {
    var d = S.d, m = d.month, h = head('Wallet.');
    if (!d.profile.setup) h += '<button type="button" class="py-alert bill" data-a="setup" style="width:100%;margin:0 0 12px"><span class="tx"><b>設定這個身分的錢包</b><small>持有人、職業、收入、初始資產和卡面</small></span>' + svg(IC.chev) + '</button>';
    h += myCard();
    h += '<div class="py-acts">' + [['send', 'tf', IC.tf, '轉帳'], ['send', 'rp', IC.rp, '紅包'], ['tab', 'cards', IC.cards, '卡包'], ['mall', '', IC.gift, '送禮物'], ['ledger', '', IC.book, '記帳']].map(function (a) {
      return '<button type="button" class="py-act" data-a="' + a[0] + '" data-v="' + a[1] + '"' + (a[0] === 'tab' ? ' data-t="cards"' : '') + '><span>' + svg(a[2]) + '</span>' + a[3] + '</button>';
    }).join('') + '</div>';
    d.packets.forEach(function (p) {
      var left = Math.max(1, Math.round((p.expiresAt - Date.now()) / 36e5));
      h += '<div class="py-alert"><span class="tx"><b>' + esc(p.charName) + '的' + (p.kind === 'redpacket' ? '紅包' : '轉帳') + ' ' + esc(money(p.amount)) + '</b><small>' + esc(p.note || (p.kind === 'redpacket' ? '恭喜發財，大吉大利' : '等你收款')) + '・' + left + ' 小時後退回</small></span><button type="button" class="py-btn red" data-a="claim" data-id="' + esc(p.id) + '">' + (p.kind === 'redpacket' ? '領取' : '收款') + '</button></div>';
    });
    ((d.ask && d.ask.open) || []).forEach(function (x) {   // TA 請你付款：點開看清楚再決定
      h += '<div class="py-alert bill"><span class="tx"><b>' + esc(x.title) + ' ' + esc(x.real ? '約 ¥ ' + num(x.amount) : money(x.amount)) + '</b><small>' + esc(x.charName) + ' 請你付' + (x.real ? '・真錢，要到' + esc(x.realName) : '') + '・' + esc(when(x.expiresAt)) + ' 過期</small></span><button type="button" class="py-btn" data-a="fta-open" data-id="' + esc(x.id) + '">看看</button></div>';
    });
    d.drafts.forEach(function (x) {
      h += '<div class="py-alert bill"><span class="tx"><b>' + esc(x.title) + ' ' + esc(money(x.dir === 'in' ? x.amount : -x.amount, true)) + '</b><small>' + esc((x.charName ? x.charName + '幫你記的・' : '') + x.cat) + '・待確認</small></span><button type="button" class="py-btn ghost" data-a="draft" data-v="no" data-id="' + esc(x.id) + '">忽略</button><button type="button" class="py-btn" data-a="draft" data-v="ok" data-id="' + esc(x.id) + '">確認</button></div>';
    });
    // 本月收支
    var mo = m.key.split('-');
    h += '<section class="py-sec"><div class="py-sh"><b>本月收支</b><button type="button" data-a="ledger">' + mo[0] + ' 年 ' + (+mo[1]) + ' 月 ›</button></div><div class="py-box"><div class="py-mon"><div class="in"><small>收入</small><b>' + esc(money(m.income, true)) + '</b></div><div class="out"><small>支出</small><b>' + esc(money(-m.expense, true)) + '</b></div></div>';
    var cats = Object.keys(m.byCat).sort(function (a, b) { return m.byCat[b] - m.byCat[a]; });
    if (cats.length) {
      h += '<div class="py-bar" role="img" aria-label="支出分類">' + cats.map(function (c) { return '<i style="width:' + (m.byCat[c] / m.expense * 100).toFixed(2) + '%;background:' + catColor(c) + '"></i>'; }).join('') + '</div>' +
        '<div class="py-leg">' + cats.slice(0, 6).map(function (c) { return '<span><i style="background:' + catColor(c) + '"></i>' + esc(c) + ' ' + Math.round(m.byCat[c] / m.expense * 100) + '%</span>'; }).join('') + '</div>';
    }
    if (m.cardSpend) h += '<p class="py-note" style="margin:10px 0 0">另外用角色的副卡付了 ' + esc(money(m.cardSpend)) + '（從角色的帳戶扣）</p>';
    h += '</div></section>';
    // 角色送的卡
    var gc = d.cards;
    h += '<section class="py-sec"><div class="py-sh"><b>角色贈送的銀行卡</b><small>PRIVATE BANKING</small></div>';
    h += gc.length ? '<div class="py-gcards">' + gc.map(function (c) { return '<button type="button" class="py-gc" data-a="card" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + '">' + giftCard(c) + '</button>'; }).join('') + '</div>'
      : '<div class="py-box py-empty">還沒有角色給你卡。關係夠親近時，TA 可能會在聊天裡把副卡給你。</div>';
    h += '</section>';
    h += '<section class="py-sec"><div class="py-sh"><b>最近交易</b><button type="button" data-a="ledger">全部 ›</button></div><div class="py-box" style="padding:4px 16px">' + (d.tx.length ? d.tx.slice(0, 8).map(txRow).join('') : '<p class="py-empty">還沒有交易</p>') + '</div></section>';
    return h;
  }
  function txRow(t) {
    var c = catColor(t.cat), sub = (t.src === 'card' ? (t.note || '副卡支付') : t.cat) + '・' + when(t.at) + (t.img || t.hasImage ? '・附單據' : '') + (t.refunded ? '・已退款' : '');
    return '<button type="button" class="py-tx" data-a="tx" data-id="' + esc(t.id) + '"><span class="ic" style="background:' + c + '22;color:' + c + '">' + esc(Array.from(t.cat)[0]) + '</span><span class="tx"><b>' + esc(t.title) + '</b><small>' + esc(sub) + '</small></span><em class="' + (t.amount > 0 ? 'in' : '') + '">' + esc(money(t.amount, true)) + '</em></button>';
  }

  function cardsHtml() {
    var d = S.d, h = head('Cards.');
    h += '<div class="py-cardrow">' + myCard() + '<div class="py-cmeta" style="margin-top:10px"><span>' + esc(d.profile.bank) + '・我的虛擬金融卡</span><span>' + esc(idName()) + '</span></div></div>';
    if (!d.cards.length) h += '<div class="py-box py-empty">角色給你的副卡、禮品卡、聯名卡會收在這裡。<br>卡片種類：' + esc(Object.keys(d.types).map(function (k) { return d.types[k]; }).join('、')) + '</div>';
    d.cards.forEach(function (c) {
      var pct = c.limit ? Math.min(100, c.used / c.limit * 100) : 0;
      h += '<div class="py-cardrow">' + giftCard(c) +
        '<div class="py-meter"><i style="width:' + pct.toFixed(1) + '%"></i></div><div class="py-cmeta"><span>' + esc(c.typeName) + '・' + (c.period === 'once' ? '一次性' : c.period === 'day' ? '每日' : '每月') + '額度 ' + esc(money(c.limit)) + '</span><span>已用 ' + esc(money(c.used)) + '</span></div>' +
        (c.note ? '<p class="py-note" style="margin-top:6px">「' + esc(c.note) + '」— ' + esc(c.charName) + '</p>' : '') +
        '<div class="py-cbtns">' + (c.status === 'offer' ? '<button type="button" data-a="cardact" data-v="return" data-id="' + esc(c.id) + '">退還卡片</button><button type="button" class="pri" data-a="cardact" data-v="accept" data-id="' + esc(c.id) + '">收入卡包</button>'
          : '<button type="button" data-a="cardact" data-v="return" data-id="' + esc(c.id) + '">解除授權</button><button type="button" class="pri" data-a="spend" data-id="' + esc(c.id) + '"' + (c.status === 'paused' ? ' disabled' : '') + '>' + (c.status === 'paused' ? 'TA 暫停了這張卡' : '用這張卡消費') + '</button>') + '</div></div>';
    });
    h += '<p class="py-note">角色可以看這張卡的消費紀錄、調整額度、暫停或撤銷；你也能隨時解除授權，不影響其他聊天功能。此卡僅限虛擬生活消費。</p>';
    if (window.YWPayAskUI) h += YWPayAskUI.section(d.ask, { sym: sym(), all: S.ftaAll });   // 給 TA 的卡（pay-ask.js）
    return h;
  }

  function spark(hist, up) {
    if (!hist || hist.length < 2) return '';
    var mn = Math.min.apply(null, hist), mx = Math.max.apply(null, hist), r = mx - mn || 1;
    var pts = hist.map(function (v, i) { return (i / (hist.length - 1) * 72).toFixed(1) + ',' + (28 - (v - mn) / r * 26).toFixed(1); }).join(' ');
    return '<svg class="sp ' + (up ? 'up' : 'dn') + '" viewBox="0 0 72 30" aria-hidden="true"><polyline points="' + pts + '"/></svg>';
  }
  function loadMarket() { api('/api/pay/market').then(function (m) { S.mk = m; if (S.tab === 'assets') render(); }).catch(fail); }
  function assetsHtml() {
    var d = S.d, mk = S.mk, h = head('Assets.');
    var tot = d.balance + (mk ? mk.total : 0);
    h += '<div class="py-box"><small style="font-size:11px;letter-spacing:.2em;color:var(--gold);font-weight:700">TOTAL ASSETS</small><div class="py-big">' + esc(money(d.balance)) + '</div><p class="py-note" style="margin:6px 0 0">錢包餘額。下面的模擬市場是另外一筆免費的教學資金，不會和錢包互通。</p></div>';
    h += '<section class="py-sec"><div class="py-sh"><b>模擬市場</b><small>教學示範數據</small></div><div class="py-box">';
    if (!mk) h += '<p class="py-empty">讀取中…</p>';
    else {
      h += '<div style="display:flex;justify-content:space-between;align-items:flex-end"><div><small style="color:var(--sub);font-size:12px">模擬總資產</small><div class="py-big" style="font-size:27px">' + esc(money(mk.total)) + '</div></div><span class="py-gain ' + (mk.gain >= 0 ? 'up' : 'dn') + '">' + esc(money(mk.gain, true)) + '</span></div>' +
        '<p class="py-note" style="margin:4px 0 8px">初始模擬資金 ' + esc(money(mk.start)) + '・可用 ' + esc(money(mk.cash)) + '</p>';
      h += mk.funds.map(function (f) {
        return '<button type="button" class="py-fund" data-a="fund" data-id="' + esc(f.id) + '"><span class="tx"><b>' + esc(f.name) + '</b><small>' + esc(f.kind) + (f.units ? '・持有 ' + esc(money(f.value)) : '') + '</small></span>' + spark(f.hist, f.chg >= 0) + '<span class="pr"><b>' + f.price.toLocaleString('en-US', { maximumFractionDigits: 4 }) + '</b><small class="' + (f.chg >= 0 ? 'up' : 'dn') + '">' + (f.chg >= 0 ? '+' : '') + f.chg.toFixed(2) + '%</small></span></button>';
      }).join('');
    }
    h += '</div></section>';
    if (mk) h += '<section class="py-sec"><div class="py-sh"><b>金融小教室</b></div><div class="py-box">' + mk.tips.map(function (t) { return '<p style="font-size:13px;margin:4px 0;color:var(--sub)">・' + esc(t) + '</p>'; }).join('') + '<div class="py-cbtns"><button type="button" data-a="mkreset">重新開始模擬（回到 ' + esc(money(mk.start)) + '）</button></div></div></section>';
    h += '<p class="py-note">模擬基金、虛構股票、定存都是教學用的虛構數據。初始模擬資金免費提供，不消耗虹幣，不能充值真實金錢或兌現。</p>';
    return h;
  }

  function meHtml() {
    var d = S.d, p = d.profile, h = head('Me.');
    var inc = p.income || {};
    h += '<div class="py-list">' +
      row('profile', '身分錢包', (p.holder || idName()) + '・' + (p.job || '未設定職業') + '・' + p.currency) +
      row('income', '收入來源', inc.kind === 'none' ? '沒有固定收入' : inc.kind === 'irregular' ? '不定期收入（自己記帳）' : '每月 ' + inc.day + ' 日薪資 ' + money(inc.amount)) +
      row('workshop', '銀行卡美化工坊', (FACES[p.face && p.face.preset] || FACES.minimal).n + (p.face && (p.face.img || p.face.c1) ? '・自訂' : '')) +
      row('ledger', '記帳', '週、月、年統計、日曆、單據照片') +
      row('fixed', '固定收支', ((d.fixed || []).length ? (d.fixed || []).length + ' 筆' : '房租、訂閱、零用錢每月自動記') ) + '</div>';
    h += '<section class="py-sec"><div class="py-sh"><b>角色的經濟</b><small>可自訂</small></div><div class="py-list">' +
      (d.chars.length ? d.chars.map(function (c) { return '<button type="button" class="py-row" data-a="charecon" data-id="' + esc(c.id) + '">' + avatar(c) + '<span class="tx"><b>' + esc(c.name) + '</b><small>' + esc(c.job) + '・月收入 ' + esc(c.income ? money(c.income) : '浮動／沒有') + '</small></span>' + svg(IC.chev) + '</button>'; }).join('') : '<p class="py-empty">還沒有角色</p>') +
      '</div><p class="py-note">角色會照自己的職業和收入過日子：紅包、轉帳、副卡的錢都從 TA 自己的帳戶出，不會憑空變出來。以上收入是遊戲平衡用的示範數值，不是現實薪資資料。</p></section>';
    h += '<p class="py-note" style="text-align:center;margin-top:20px">WARMTH PAY・所有資產均為模擬資產<br>切換身分時，錢包、交易紀錄、角色給的卡都會一起切換。</p>';
    return h;
    function row(a, t, s) { return '<button type="button" class="py-row" data-a="' + a + '"><span class="tx"><b>' + esc(t) + '</b><small>' + esc(s) + '</small></span>' + svg(IC.chev) + '</button>'; }
  }

  // ---------- 記帳 ----------
  function curMonth() { if (!S.month) S.month = S.d.month.key; return S.month; }
  // Only the visible profile may complete a read. Keep one page, never a
  // second copy of the month's raw ledger or any unopened receipt images.
  var ledgerJob, ledgerPage, ledgerIssue, ledgerRetry, anchor = '', receiptJob;
  function stopLedger() {
    if (ledgerJob) { ledgerJob.abort(); ledgerJob = null; }
  }
  function clearLedger() {
    stopLedger();
    ledgerIssue = ledgerRetry = ledgerPage = S.mtx = S.st = null;
    anchor = '';
  }
  function changingPeriod() { clearLedger(); view.scrollTop = 0; render(); }
  function ledgerState() {
    if (ledgerIssue) return '<div class="py-ledger-status" role="alert">' + esc(ledgerIssue) +
      ' <button type="button" class="py-link" data-a="retry-ledger">重試</button></div>';
    return '<p class="py-ledger-status" role="status">讀取中…</p>';
  }
  function pagerHtml() {
    var p = ledgerPage;
    if (!p) return '';
    var controls = '';
    if (p.newer) controls += '<button type="button" data-a="newer">較新的明細</button>';
    if (p.older) controls += '<button type="button" data-a="older">較早的明細</button>';
    return '<div class="py-pages">' + (ledgerIssue || ledgerJob ? ledgerState() : '') +
      (controls ? '<nav class="py-sacts" aria-label="明細換頁">' + controls + '</nav>' : '') + '</div>';
  }
  function showPageStart() {
    var title = view.querySelector('#py-detail');
    if (title) { title.focus({ preventScroll:true }); title.scrollIntoView({block:'start'}); }
  }
  function loadLedger(cursor, jump) {
    if (ledgerJob || !front || !ownPage() || S.sub !== 'ledger' || S.err || !S.d) return;
    var task = ledgerJob = new AbortController(), month = curMonth(), range = S.rng;
    ledgerIssue = ledgerRetry = null;
    var path = range === 'month' ? '/api/pay/ledger?month=' + month + cursor :
      '/api/pay/stats?range=' + range + '&at=' + stAnchor();
    function current() { return task === ledgerJob && front && ownPage() && S.sub === 'ledger'; }
    var nav = view.querySelector('.py-pages');
    if (nav) {
      nav.setAttribute('aria-busy','true');
      nav.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    }
    W.api(path, { signal:task.signal }).then(function (r) {
      if (!current()) return;
      if (range === 'month') {
        if (r?.month !== month || !r.summary?.net || !Array.isArray(r.tx)) throw Error();
        ledgerPage = r; S.mtx = r.tx; anchor = cursor;
      } else {
        if (r?.range !== range || !r.total) throw Error();
        S.st = r;
      }
      ledgerJob = null;
      render();
      if (jump) showPageStart();
    }).catch(function (e) {
      if (!current()) return;
      ledgerJob = null;
      var moved = e?.status === 409;
      ledgerIssue = moved ? '帳目已變更，請重新讀取本月。' : '帳目暫時無法載入。';
      ledgerRetry = { cursor:moved ? '' : cursor, jump:jump };
      render();
      if (jump) view.querySelector('[data-a="retry-ledger"]')?.focus();
    });
  }
  function ensureLedger() {
    if (S.sub !== 'ledger') { clearLedger(); return; }
    if (!ledgerIssue && !(S.rng === 'month' ? S.mtx : S.st)) loadLedger(anchor);
  }
  function refreshLedger() {
    if (S.sub !== 'ledger' || !ownPage()) return;
    stopLedger();
    if (front) loadLedger(anchor);
    else { S.mtx = S.st = ledgerPage = null; dirty = true; }
  }
  function ledgerHtml() {
    var m = curMonth(), ym = m.split('-').map(Number), tx = S.mtx;
    var h = '<div class="py-h1"><b>Ledger.</b><button type="button" class="py-who" data-a="unsub">返回錢包</button></div>';
    h += '<div class="py-seg" role="group" aria-label="統計範圍" style="margin-top:10px">' + [['week', '週'], ['month', '月'], ['year', '年']].map(function (r) { return '<button type="button" data-a="rng" data-v="' + r[0] + '" aria-pressed="' + (S.rng === r[0]) + '">' + r[1] + '</button>'; }).join('') + '</div>';
    if (S.rng !== 'month') return h + statsHtml();
    h += '<div class="py-mnav"><button type="button" data-a="mon" data-v="-1" aria-label="上個月">' + svg(IC.l) + '</button><b>' + ym[0] + ' 年 ' + ym[1] + ' 月</b><button type="button" data-a="mon" data-v="1" aria-label="下個月">' + svg(IC.r) + '</button></div>';
    if (!tx) return h + ledgerState();
    var totals = ledgerPage.summary, inc = totals.income, out = totals.expense, by = totals.byCat, day = totals.day;
    h += '<div class="py-box" style="margin-top:12px"><div class="py-mon"><div class="in"><small>本月收入</small><b>' + esc(money(inc, true)) + '</b></div><div class="out"><small>本月支出</small><b>' + esc(money(-out, true)) + '</b></div></div>';
    var cats = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; });
    if (cats.length) h += '<div style="margin-top:12px">' + cats.map(function (c) { return '<div class="py-cbar"><span>' + esc(c) + '</span><span class="tr"><i style="width:' + (by[c] / by[cats[0]] * 100).toFixed(1) + '%;background:' + catColor(c) + '"></i></span><span>' + esc(money(by[c])) + '</span></div>'; }).join('') + '</div>';
    h += '</div>';
    // 月曆
    var first = new Date(ym[0], ym[1] - 1, 1), n = new Date(ym[0], ym[1], 0).getDate(), today = new Date();
    h += '<section class="py-sec"><div class="py-box"><div class="py-cal">' + ['日', '一', '二', '三', '四', '五', '六'].map(function (w) { return '<span class="wd">' + w + '</span>'; }).join('');
    for (var i = 0; i < first.getDay(); i++) h += '<span></span>';
    for (var dd = 1; dd <= n; dd++) {
      var isT = today.getFullYear() === ym[0] && today.getMonth() + 1 === ym[1] && today.getDate() === dd;
      h += '<span class="d' + (isT ? ' today' : '') + '"><b>' + dd + '</b>' + (day[dd] ? '<em>' + Math.round(day[dd]) + '</em>' : '') + '</span>';
    }
    h += '</div></div></section>';
    h += '<section class="py-sec"><div class="py-sh"><b id="py-detail" tabindex="-1">明細</b><span><button type="button" data-a="fixed">固定收支</button> <button type="button" data-a="gen">生活帳單</button> <button type="button" data-a="bill">＋ 記一筆</button></span></div>';
    h += '<p class="py-count">全月共 ' + esc(totals.total) + ' 筆' + (totals.total > tx.length ? '・這頁 ' + tx.length + ' 筆' : '') + '</p>';
    if (!tx.length) h += '<div class="py-box py-empty">這個月還沒有紀錄</div>';
    else {
      var groups = [], cur = null;
      tx.forEach(function (t) { var k = new Date(t.at).toDateString(); if (!cur || cur.k !== k) { cur = { k: k, at: t.at, list: [] }; groups.push(cur); } cur.list.push(t); });
      h += groups.map(function (g) { var d0 = new Date(g.at); return '<div class="py-day"><span>' + (d0.getMonth() + 1) + '月' + d0.getDate() + '日 週' + '日一二三四五六'.charAt(d0.getDay()) + '</span><span>' + esc(money(totals.net[d0.getDate()], true)) + '</span></div><div class="py-box" style="padding:2px 16px">' + g.list.map(txRow).join('') + '</div>'; }).join('');
      h += pagerHtml();
    }
    h += '</section>';
    return h;
  }

  // ---------- 週／年統計 ----------
  function pad2(n) { return String(n).padStart(2, '0'); }
  function stAnchor() { var d = new Date(); if (S.rng === 'week') d.setDate(d.getDate() - 7 * S.off); else d = new Date(d.getFullYear() - S.off, 0, 1); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function pct(a, b) { if (!b) return a ? '新增' : '持平'; var v = Math.round((a - b) / b * 100); return v === 0 ? '持平' : (v > 0 ? '多 ' : '少 ') + Math.abs(v) + '%'; }
  function statsHtml() {
    var st = S.st, wk = S.rng === 'week';
    var title = wk ? (function () { var a = new Date(st ? st.from : Date.now()), b = new Date((st ? st.to : Date.now()) - 864e5); return (a.getMonth() + 1) + '/' + a.getDate() + ' – ' + (b.getMonth() + 1) + '/' + b.getDate(); })() : (st ? new Date(st.from).getFullYear() : new Date().getFullYear()) + ' 年';
    var h = '<div class="py-mnav" style="margin-top:12px"><button type="button" data-a="off" data-v="1" aria-label="上一期">' + svg(IC.l) + '</button><b>' + esc(title) + (S.off === 0 ? '（這' + (wk ? '週' : '年') + '）' : '') + '</b><button type="button" data-a="off" data-v="-1" aria-label="下一期"' + (S.off === 0 ? ' disabled style="opacity:.3"' : '') + '>' + svg(IC.r) + '</button></div>';
    if (!st || st.range !== S.rng) return h + ledgerState();
    var t = st.total, max = 0, i;
    for (i = 0; i < st.n; i++) max = Math.max(max, st.expense[i], st.income[i]);
    h += '<div class="py-box" style="margin-top:12px"><div class="py-mon"><div class="in"><small>收入</small><b>' + esc(money(t.income, true)) + '</b></div><div class="out"><small>支出</small><b>' + esc(money(-t.expense, true)) + '</b></div></div>' +
      '<p class="py-note" style="margin:8px 0 0">結餘 ' + esc(money(t.net, true)) + '・支出比上一' + (wk ? '週' : '年') + pct(t.expense, st.prev.expense) + '・平均每天 ' + esc(money(st.avgDaily)) + (st.cardSpend ? '・副卡消費 ' + esc(money(st.cardSpend)) + '（不算你的支出）' : '') + '</p>';
    h += '<div class="py-chart" role="img" aria-label="' + (wk ? '每天' : '每月') + '收支長條圖" style="--n:' + st.n + '">';
    for (i = 0; i < st.n; i++) h += '<div class="b"><span class="o" style="height:' + (max ? (st.expense[i] / max * 100).toFixed(1) : 0) + '%"></span><span class="i" style="height:' + (max ? (st.income[i] / max * 100).toFixed(1) : 0) + '%"></span><em>' + (wk ? '一二三四五六日'.charAt(i) : i + 1) + '</em></div>';
    h += '</div><p class="py-note" style="margin:6px 0 0;text-align:center"><i class="py-dot o"></i>支出　<i class="py-dot i"></i>收入</p></div>';
    if (st.byCat.length) h += '<section class="py-sec"><div class="py-sh"><b>花在哪裡</b></div><div class="py-box">' + st.byCat.map(function (c) { return '<div class="py-cbar"><span>' + esc(c.cat) + '</span><span class="tr"><i style="width:' + (c.amount / st.byCat[0].amount * 100).toFixed(1) + '%;background:' + catColor(c.cat) + '"></i></span><span>' + esc(money(c.amount)) + ' ' + c.pct + '%</span></div>'; }).join('') + '</div></section>';
    if (st.top.length) h += '<section class="py-sec"><div class="py-sh"><b>最大的幾筆</b></div><div class="py-box" style="padding:2px 16px">' + st.top.map(function (x) { return '<div class="py-tx" style="cursor:default"><span class="ic" style="background:' + catColor(x.cat) + '22;color:' + catColor(x.cat) + '">' + esc(Array.from(x.cat)[0]) + '</span><span class="tx"><b>' + esc(x.title) + '</b><small>' + esc(x.cat + '・' + when(x.at)) + '</small></span><em>' + esc(money(-x.amount)) + '</em></div>'; }).join('') + '</div></section>';
    else h += '<div class="py-box py-empty" style="margin-top:12px">這' + (wk ? '週' : '年') + '還沒有支出</div>';
    return h;
  }

  // ---------- 固定收支、生活帳單 ----------
  function fixedSheet() {
    var l = S.d.fixed || [];
    var el = sheet('<h3>固定收支</h3><p class="sub">每月到日子自動記一筆（餘額不夠的月份會跳過）。新增時如果這個月的日子已經過了，從下個月開始。</p>' +
      (l.length ? '<div class="py-list" style="margin-top:10px">' + l.map(function (f) { return '<button type="button" class="py-row" data-s="edit" data-v="' + esc(f.id) + '"><span class="tx"><b>' + esc(f.title) + (f.on ? '' : '（已停用）') + '</b><small>每月 ' + f.day + ' 日・' + (f.dir === 'in' ? '收入' : '支出') + ' ' + esc(money(f.amount)) + (f.skipped ? '・' + f.skipped + ' 餘額不足已跳過' : '') + '</small></span>' + svg(IC.chev) + '</button>'; }).join('') + '</div>' : '<p class="py-empty">還沒有固定收支。房租、訂閱、零用錢都可以放這裡。</p>') +
      '<div class="py-sacts"><button type="button" data-s="x">關閉</button><button type="button" class="go" data-s="new">＋ 新增</button></div>', function (k, b) {
      if (k === 'x') close();
      else if (k === 'new') fixedEdit(null);
      else if (k === 'edit') fixedEdit((S.d.fixed || []).filter(function (f) { return f.id === b.getAttribute('data-v'); })[0]);
    });
  }
  function fixedEdit(f) {
    f = f || { title: '', amount: '', day: 1, dir: 'out', on: true }; var dir = f.dir;
    var el = sheet('<h3>' + (f.id ? '編輯固定收支' : '新增固定收支') + '</h3><div class="py-seg" style="margin-top:12px" role="group"><button type="button" data-s="dir" data-v="out" aria-pressed="' + (dir === 'out') + '">每月支出</button><button type="button" data-s="dir" data-v="in" aria-pressed="' + (dir === 'in') + '">每月收入</button></div>' +
      '<label class="py-fld"><span>名稱</span><input class="py-in" data-in="title" maxlength="20" value="' + esc(f.title) + '" placeholder="例如：房租、影音訂閱"></label>' + amtField(f.amount) +
      '<label class="py-fld"><span>每月幾號（1–28）</span><input class="py-in" type="number" min="1" max="28" data-in="day" value="' + esc(f.day) + '"></label>' +
      '<div class="py-sacts">' + (f.id ? '<button type="button" data-s="del" style="color:var(--out)">刪除</button>' : '<button type="button" data-s="x">取消</button>') + '<button type="button" class="go" data-s="ok">儲存</button></div>', function (k, b) {
      if (k === 'x') fixedSheet();
      else if (k === 'dir') { dir = b.getAttribute('data-v'); Array.prototype.forEach.call(el.querySelectorAll('[data-s="dir"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
      else if (k === 'del') { if (!confirm('刪掉「' + f.title + '」？已經記過的帳不會動。')) return; apply(api('/api/pay/fixed/' + encodeURIComponent(f.id), undefined, 'DELETE')).then(function () { toast('刪掉了'); fixedSheet(); }).catch(fail); }
      else if (k === 'ok') { var a = +val(el, 'amt'); if (!(a > 0) || !val(el, 'title').trim()) { toast('名稱和金額都要填'); return; } b.disabled = true; apply(api('/api/pay/fixed', { id: f.id, title: val(el, 'title'), amount: a, day: +val(el, 'day') || 1, dir: dir, on: f.on !== false })).then(function () { toast('存好了'); fixedSheet(); }).catch(function (e) { b.disabled = false; fail(e); }); }
    });
  }
  function genBills(btn) {
    if (btn) btn.disabled = true;
    apply(api('/api/pay/gen-bills', {})).then(function (r) { toast('整理了 ' + ((r && r.n) || 0) + ' 張待確認的帳單，到錢包首頁確認'); S.sub = ''; S.tab = 'wallet'; render(); }).catch(function (e) { if (btn) btn.disabled = false; fail(e); });
  }
  // 單據照片：縮到長邊 800px、JPEG，300KB 以內才收
  function shrinkImg(file, cb) {
    var r = new FileReader();
    r.onload = function () { var im = new Image(); im.onload = function () { var sc = Math.min(1, 800 / Math.max(im.width, im.height)), w = Math.round(im.width * sc), h = Math.round(im.height * sc), cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h); var q = 0.78, u = cv.toDataURL('image/jpeg', q); while (u.length > 3.6e5 && q > 0.3) { q -= 0.12; u = cv.toDataURL('image/jpeg', q); } if (u.length > 3.9e5) { toast('這張圖太大了，換一張小一點的'); return; } cb(u); }; im.onerror = function () { toast('讀不到這張圖'); }; im.src = r.result; };
    r.readAsDataURL(file);
  }
  function imgField(img) { return '<div class="py-fld"><span>單據照片（可以不加）</span><div class="py-img">' + (img ? '<img src="' + esc(img) + '" alt="單據照片"><button type="button" data-s="imgdel" class="py-link">移除</button>' : '<label class="py-link" tabindex="0">選一張照片<input type="file" accept="image/*" data-in="file" hidden></label>') + '</div></div>'; }

  // ---------- 面板 ----------
  function close() { stopReceipt(); wrap.hidden = true; wrap.innerHTML = ''; wrap.onclick = null; if (dirty) refreshSoon(); }
  function sheet(html, onClick) {
    stopReceipt();
    wrap.innerHTML = '<div class="py-sheet" role="dialog" aria-modal="true"><div class="py-grab" aria-hidden="true"></div>' + html + '</div>';
    wrap.hidden = false;
    wrap.onclick = function (e) { if (e.target === wrap) return close(); var b = e.target.closest('[data-s]'); if (b && onClick) onClick(b.getAttribute('data-s'), b, e); };
    var f = wrap.querySelector('[data-focus]'); if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* 略過 */ } }, 60);
    return wrap.querySelector('.py-sheet');
  }
  function amtField(v) { return '<label class="py-amt"><span>' + esc(sym()) + '</span><input type="number" inputmode="decimal" min="0" step="0.01" data-in="amt" data-focus placeholder="0.00" value="' + esc(v || '') + '" aria-label="金額"></label>'; }
  function val(el, k) { var i = el.querySelector('[data-in="' + k + '"]'); return i ? i.value : ''; }
  function catChips(sel, inc) {
    var cs = (S.d.cats || []).filter(function (c) { return inc ? c === '收入' || c === '人情' || c === '其他' : c !== '收入'; });
    return '<div class="py-chips" role="group" aria-label="分類">' + cs.map(function (c) { return '<button type="button" class="py-chip" data-s="cat" data-v="' + esc(c) + '" aria-pressed="' + (c === sel) + '">' + esc(c) + '</button>'; }).join('') + '<button type="button" class="py-chip" data-s="newcat">＋ 自訂</button></div>';
  }
  function pickChip(el, b) { Array.prototype.forEach.call(el.querySelectorAll('[data-s="cat"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
  function chipVal(el) { var b = el.querySelector('[data-s="cat"][aria-pressed="true"]'); return b ? b.getAttribute('data-v') : '其他'; }
  function newCat(el, then) {
    var n = (prompt('新的分類名稱（最多 12 個字）') || '').trim();
    if (!n) return;
    api('/api/pay/cats', { name: n }).then(function (d) { S.d = d; then(n); }).catch(fail);
  }

  function billSheet(dir) {
    dir = dir || 'out';
    var el = sheet('<h3>記一筆帳</h3><div class="py-seg" style="margin-top:12px" role="group"><button type="button" data-s="dir" data-v="out" aria-pressed="' + (dir === 'out') + '">支出</button><button type="button" data-s="dir" data-v="in" aria-pressed="' + (dir === 'in') + '">收入</button></div>' +
      amtField() + '<label class="py-fld"><span>用途</span><input class="py-in" data-in="title" maxlength="30" placeholder="' + (dir === 'out' ? '例如：便利商店早餐' : '例如：兼職收入') + '"></label>' +
      '<div class="py-fld"><span>分類</span>' + catChips(dir === 'out' ? '餐飲' : '收入', dir === 'in') + '</div>' +
      '<label class="py-fld"><span>備註（可以不填）</span><input class="py-in" data-in="note" maxlength="100"></label>' + imgField(S.billImg) +
      '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go" data-s="ok">記下</button></div>', function (k, b) {
      if (k === 'x') { S.billImg = ''; close(); }
      else if (k === 'imgdel') { S.billImg = ''; billSheet(dir); }
      else if (k === 'dir') billSheet(b.getAttribute('data-v'));
      else if (k === 'cat') pickChip(el, b);
      else if (k === 'newcat') newCat(el, function () { billSheet(dir); });
      else if (k === 'ok') {
        var a = +val(el, 'amt'); if (!(a > 0)) { toast('先填金額'); return; }
        b.disabled = true;
        apply(api('/api/pay/tx', { amount: a, dir: dir, title: val(el, 'title'), cat: chipVal(el), note: val(el, 'note'), img: S.billImg || undefined })).then(function () { S.billImg = ''; close(); refreshLedger(); toast('記下了'); }).catch(function (e) { b.disabled = false; fail(e); });
      }
    });
    var fi = el.querySelector('[data-in="file"]');
    if (fi) fi.addEventListener('change', function (ev) { var file = ev.target.files && ev.target.files[0]; if (file) shrinkImg(file, function (u) { S.billImg = u; billSheet(dir); }); });
  }
  function sendSheet(kind, cid) {
    var rp = kind === 'rp', chars = S.d.chars;
    // Each confirmation keeps its own key across an uncertain response.
    var owner = W.draftOwner(), tickets = new Map(), sending = false;
    function current() { return W.isCurrentProfile() && owner === W.draftOwner(); }
    if (!chars.length) { toast('還沒有角色可以' + (rp ? '發紅包' : '轉帳')); return; }
    cid = cid || chars[0].id;
    var el = sheet('<h3>' + (rp ? '發紅包' : '轉帳') + '</h3><p class="sub">使用目前身分的虛擬錢包・可用 ' + esc(money(S.d.balance)) + '</p>' +
      '<div class="py-fld"><span>給誰</span><div class="py-chips">' + chars.map(function (c) { return '<button type="button" class="py-chip" data-s="who" data-v="' + esc(c.id) + '" aria-pressed="' + (c.id === cid) + '">' + esc(c.name) + '</button>'; }).join('') + '</div></div>' +
      (rp ? '<div class="py-rp" aria-hidden="true"></div>' : '') + amtField() +
      '<label class="py-fld"><span>' + (rp ? '祝福語' : '轉帳說明') + '</span><input class="py-in" data-in="note" maxlength="40" placeholder="' + (rp ? '恭喜發財，大吉大利' : '可以不填') + '"></label>' +
      '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go' + (rp ? ' red' : '') + '" data-s="ok">' + (rp ? '塞進紅包' : '轉帳') + '</button></div>' +
      '<p class="py-note" style="text-align:center">' + (rp ? 'TA 會在聊天裡照自己的個性收下或退回。' : '確認後會直接存入 TA 的虛擬錢包。') + '</p>', function (k, b) {
      if (k === 'x') close();
      else if (k === 'who') { cid = b.getAttribute('data-v'); Array.prototype.forEach.call(el.querySelectorAll('[data-s="who"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
      else if (k === 'ok') {
        if (sending || !el.isConnected || !current()) return;
        var a = Math.round(+val(el, 'amt')); if (!(a >= 1)) { toast('金額至少 1'); return; }
        var note = val(el, 'note').trim() || (rp ? '恭喜發財，大吉大利' : '');
        if (a > S.d.balance && (rp || !tickets.has(JSON.stringify([cid, a, note])))) { toast('錢包餘額不夠'); return; }
        b.disabled = true; b.textContent = '送出中…';
        if (!rp) {
          var signature = JSON.stringify([cid, a, note]);
          if (!tickets.has(signature)) tickets.set(signature, W.hostUUID() || crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''));
          sending = true;
          var controls = el.querySelectorAll('[data-s="who"],input');
          controls.forEach(function (x) { x.disabled = true; });
          api('/api/life/wallet/transfer?view=receipt', { characterId: cid, amount: a, note: note, opId: tickets.get(signature) })
            .then(function () {
              if (!current()) return;
              if (el.isConnected) { close(); toast('已轉帳給 ' + charOf(cid).name); }
              return load();
            }, function (e) {
              if (!el.isConnected || !current()) return;
              controls.forEach(function (x) { x.disabled = false; });
              sending = b.disabled = false;
              b.textContent = '重試轉帳';
              if (e && e.status && e.status < 500) fail(e);
              else toast('未確認結果，可在這裡重試同一筆轉帳。');
            });
          return;
        }
        api('/api/characters/' + encodeURIComponent(cid) + '/redpacket', { amount: a, note: note })
          .then(function (r) { close(); var c = charOf(cid); toast(r && r.decision === 'return' ? c.name + '把紅包退回來了' : r && r.decision === 'bigger' ? c.name + '收下了，還回了你一個紅包' : '紅包送到了，' + c.name + '收下了'); return load(); })
          .catch(function (e) { b.disabled = false; b.textContent = '塞進紅包'; fail(e); });
      }
    });
  }
  function spendSheet(cardId) {
    var cs = S.d.cards.filter(function (c) { return c.status === 'active'; }), sel = cardId || '';
    function payWith() { return '<div class="py-chips"><button type="button" class="py-chip" data-s="pay" data-v="" aria-pressed="' + (!sel) + '">我的錢包・' + esc(money(S.d.balance)) + '</button>' + cs.map(function (c) { return '<button type="button" class="py-chip" data-s="pay" data-v="' + esc(c.id) + '" aria-pressed="' + (sel === c.id) + '">' + esc(c.name) + '・剩 ' + esc(money(c.left)) + '</button>'; }).join('') + '</div>'; }
    var el = sheet('<h3>虛擬生活消費</h3><p class="sub">買東西、吃飯、搭車…記在帳上，從錢包或副卡扣</p>' + amtField() +
      '<label class="py-fld"><span>買了什麼</span><input class="py-in" data-in="title" maxlength="30" placeholder="例如：咖啡廳下午茶"></label>' +
      '<div class="py-fld"><span>分類</span>' + catChips('餐飲') + '</div><div class="py-fld"><span>付款方式</span><div data-pw>' + payWith() + '</div></div>' +
      '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go" data-s="ok">付款</button></div>', function (k, b) {
      if (k === 'x') close();
      else if (k === 'cat') pickChip(el, b);
      else if (k === 'newcat') newCat(el, function () { spendSheet(sel); });
      else if (k === 'pay') { sel = b.getAttribute('data-v'); el.querySelector('[data-pw]').innerHTML = payWith(); }
      else if (k === 'ok') {
        var a = +val(el, 'amt'); if (!(a > 0)) { toast('先填金額'); return; }
        b.disabled = true;
        apply(api('/api/pay/spend', { amount: a, title: val(el, 'title'), cat: chipVal(el), cardId: sel || undefined })).then(function () { close(); toast(sel ? '已用副卡付款' : '付款完成'); }).catch(function (e) { b.disabled = false; fail(e); });
      }
    });
  }
  function stopReceipt() {
    if (receiptJob) { receiptJob.abort(); receiptJob = null; }
  }
  function fetchReceipt(id) {
    if (!front || !ownPage()) return;
    var el = sheet('<h3>交易明細</h3><p class="sub" role="status">讀取單據中…</p>' +
      '<div class="py-sacts"><button type="button" data-s="x">取消</button></div>', close);
    var task = receiptJob = new AbortController();
    function active() { return receiptJob === task && front && ownPage() && el.isConnected; }
    W.api('/api/pay/receipt?id=' + encodeURIComponent(id), {signal:task.signal}).then(function (row) {
      if (!active()) return;
      if (row?.id !== id) throw Error();
      receiptJob = null;
      txSheet(id, row);
    }).catch(function () {
      if (!active()) return;
      receiptJob = null;
      sheet('<h3>交易明細</h3><p class="sub" role="alert">暫時無法讀取這張單據。</p>' +
        '<div class="py-sacts"><button type="button" data-s="x">關閉</button>' +
        '<button type="button" data-s="retry">重試</button></div>', function (k) {
          if (k === 'retry') fetchReceipt(id); else close();
        });
    });
  }
  function txSheet(id, row) {
    var t = row || (S.mtx || S.d.tx).find(function (x) { return x.id === id; });
    if (!t) return;
    if (!row && t.hasImage) return fetchReceipt(id);
    var man = t.src === 'manual';
    var el = sheet('<h3>' + esc(t.title) + '</h3><p class="sub">' + esc(new Date(t.at).toLocaleString('zh-TW')) + (t.charName ? '・' + esc(t.charName) : '') + '</p>' +
      '<div class="py-big" style="text-align:center;margin:10px 0;color:' + (t.amount > 0 ? 'var(--in)' : 'var(--ink)') + '">' + esc(money(t.amount, true)) + '</div>' +
      '<label class="py-fld"><span>名稱</span><input class="py-in" data-in="title" maxlength="40" value="' + esc(t.title) + '"></label>' +
      '<div class="py-fld"><span>分類</span>' + catChips(t.cat, t.amount > 0) + '</div><label class="py-fld"><span>備註</span><input class="py-in" data-in="note" maxlength="100" value="' + esc(t.note || '') + '"></label>' + imgField(t.img) +
      (t.src === 'card' ? '<p class="py-note">用' + esc(t.charName || '角色') + '的副卡付的，錢從 TA 的帳戶扣。</p>' : !man ? '<p class="py-note">聊天、紅包、外賣、新霓市自動記的帳不能刪，可以改名稱和分類。</p>' : '') +
      '<div class="py-sacts">' + (man ? '<button type="button" data-s="del" style="color:var(--out)">刪除</button>' : '<button type="button" data-s="x">關閉</button>') + '<button type="button" class="go" data-s="ok">儲存</button></div>', function (k, b) {
      if (k === 'x') close();
      else if (k === 'imgdel') apply(api('/api/pay/tx/' + encodeURIComponent(id), { img: '' }, 'PUT')).then(function () { refreshLedger(); toast('移除了單據'); close(); }).catch(fail);
      else if (k === 'cat') pickChip(el, b);
      else if (k === 'newcat') newCat(el, function () { txSheet(id); });
      else if (k === 'ok') apply(api('/api/pay/tx/' + encodeURIComponent(id), { title: val(el, 'title'), cat: chipVal(el), note: val(el, 'note') }, 'PUT')).then(function () { close(); refreshLedger(); toast('改好了'); }).catch(fail);
      else if (k === 'del') { if (!confirm('刪掉這筆帳？金額會退回錢包餘額。')) return; apply(api('/api/pay/tx/' + encodeURIComponent(id), undefined, 'DELETE')).then(function () { close(); refreshLedger(); toast('刪掉了'); }).catch(fail); }
    });
    var fi = el.querySelector('[data-in="file"]');
    if (fi) fi.addEventListener('change', function (ev) { var file = ev.target.files && ev.target.files[0]; if (file) shrinkImg(file, function (u) { apply(api('/api/pay/tx/' + encodeURIComponent(id), { img: u }, 'PUT')).then(function () { refreshLedger(); toast('附上單據了'); if (el.isConnected) fetchReceipt(id); }).catch(fail); }); });
  }
  function cardSheet(id) {
    var c = S.d.cards.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    S.tab = 'cards'; S.sub = ''; render();
    setTimeout(function () { var el = view.querySelector('[data-id="' + id + '"]'); if (el) el.closest('.py-cardrow').scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  }
  function profileSheet(first) {
    var p = S.d.profile, cur = { CNY: '人民幣 ¥', JPY: '日圓 ¥', USD: '美元 $', KRW: '韓元 ₩', TWD: '新台幣 NT$', HKD: '港幣 HK$', EUR: '歐元 €', GBP: '英鎊 £' };
    var inc = p.income || { kind: 'salary', amount: 8500, day: 1 };
    var el = sheet('<h3>' + (first ? '設定身分錢包' : '身分錢包') + '</h3><p class="sub">每個身分有自己的帳戶、收入和交易紀錄</p>' +
      '<label class="py-fld"><span>帳戶持有人</span><input class="py-in" data-in="holder" maxlength="24" value="' + esc(p.holder || idName()) + '"></label>' +
      '<label class="py-fld"><span>職業</span><input class="py-in" data-in="job" maxlength="16" value="' + esc(p.job || '') + '" placeholder="學生、上班族、創作者…"></label>' +
      '<label class="py-fld"><span>銀行名稱</span><input class="py-in" data-in="bank" maxlength="24" value="' + esc(p.bank || 'WARMTH BANK') + '"></label>' +
      '<label class="py-fld"><span>模擬幣別</span><select class="py-in" data-in="cur">' + Object.keys(cur).map(function (k) { return '<option value="' + k + '"' + (p.currency === k ? ' selected' : '') + '>' + cur[k] + '</option>'; }).join('') + '</select></label>' +
      '<div class="py-fld"><span>收入</span><div class="py-seg" role="group"><button type="button" data-s="ik" data-v="salary" aria-pressed="' + (inc.kind === 'salary') + '">固定薪資</button><button type="button" data-s="ik" data-v="irregular" aria-pressed="' + (inc.kind === 'irregular') + '">不定期</button><button type="button" data-s="ik" data-v="none" aria-pressed="' + (inc.kind === 'none') + '">沒有</button></div></div>' +
      '<div data-sal' + (inc.kind === 'salary' ? '' : ' hidden') + ' style="display:grid;grid-template-columns:2fr 1fr;gap:10px"><label class="py-fld"><span>每月薪資</span><input class="py-in" type="number" min="0" data-in="sal" value="' + esc(inc.amount) + '"></label><label class="py-fld"><span>發薪日</span><input class="py-in" type="number" min="1" max="28" data-in="day" value="' + esc(inc.day) + '"></label></div>' +
      (!p.setup ? '<label class="py-fld"><span>初始資產（只能在第一次設定時改）</span><input class="py-in" type="number" min="0" step="0.01" data-in="init" value="' + esc(S.d.balance) + '"></label>' : '') +
      '<p class="py-note">卡號是系統產生的虛構號碼：•••• ' + esc(p.card4) + '</p>' +
      '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go" data-s="ok">儲存</button></div>', function (k, b) {
      if (k === 'x') close();
      else if (k === 'ik') { inc.kind = b.getAttribute('data-v'); Array.prototype.forEach.call(el.querySelectorAll('[data-s="ik"]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); }); el.querySelector('[data-sal]').hidden = inc.kind !== 'salary'; }
      else if (k === 'ok') {
        var body = { holder: val(el, 'holder'), job: val(el, 'job'), bank: val(el, 'bank'), currency: val(el, 'cur'), income: { kind: inc.kind, amount: +val(el, 'sal') || 0, day: +val(el, 'day') || 1 }, setup: true };
        if (!p.setup) body.initBalance = +val(el, 'init');
        apply(api('/api/pay/profile', body, 'PUT')).then(function () { close(); toast('存好了'); }).catch(fail);
      }
    });
  }
  function workshopSheet() {
    var f = Object.assign({ preset: 'minimal' }, S.d.profile.face || {});
    function draw() {
      var p = S.d.profile;
      var el = sheet('<h3>銀行卡美化工坊</h3><div style="margin:14px 0 6px">' + card(f, { bank: p.bank, amount: money(S.d.balance), num: '•••• •••• •••• ' + p.card4 }) + '</div>' +
        '<div class="py-faces" style="margin-top:14px">' + Object.keys(FACES).map(function (k) { return '<button type="button" class="py-face" data-s="pre" data-v="' + k + '" aria-pressed="' + (f.preset === k && !f.c1 && !f.img) + '">' + card({ preset: k }, { mini: true, preview: true, num: '•••• •••• 0307' }) + FACES[k].n + '</button>'; }).join('') + '</div>' +
        '<div class="py-fld"><span>自訂漸層</span><div style="display:flex;gap:10px"><input type="color" data-in="c1" value="' + esc(f.c1 || '#F7D9E3') + '" aria-label="顏色一" style="width:56px;height:40px;border:0;background:none"><input type="color" data-in="c2" value="' + esc(f.c2 || '#B9D7F2') + '" aria-label="顏色二" style="width:56px;height:40px;border:0;background:none"><button type="button" class="py-chip" data-s="grad">套用漸層</button></div></div>' +
        '<div class="py-fld"><span>卡面圖片（角色立繪、照片）</span><div class="py-chips"><button type="button" class="py-chip" data-s="img">上傳圖片</button>' + (f.img ? '<button type="button" class="py-chip" data-s="noimg">拿掉圖片</button>' : '') + '</div><input type="file" accept="image/*" data-in="file" hidden></div>' +
        '<label class="py-tog"><span>全息反光</span><input type="checkbox" data-in="holo"' + (f.holo ? ' checked' : '') + '></label>' +
        '<label class="py-tog"><span>玻璃擬態</span><input type="checkbox" data-in="glass"' + (f.glass ? ' checked' : '') + '></label>' +
        '<label class="py-fld"><span>卡面符號（一兩個字）</span><input class="py-in" data-in="text" maxlength="4" value="' + esc(f.text || '') + '" placeholder="' + esc(FACES[f.preset] ? FACES[f.preset].mk : '◇') + '"></label>' +
        '<label class="py-fld"><span>手寫簽名</span><input class="py-in" data-in="sign" maxlength="16" value="' + esc(f.sign || '') + '"></label>' +
        '<label class="py-fld"><span>CSS 美化（進階，例如 border-radius:28px; filter:saturate(1.2)）</span><textarea class="py-in" data-in="css" maxlength="600">' + esc(f.css || '') + '</textarea></label>' +
        '<div class="py-chips" style="margin-top:12px"><button type="button" class="py-chip" data-s="exp">匯出卡面</button><button type="button" class="py-chip" data-s="imp">匯入卡面</button></div>' +
        '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go" data-s="ok">套用卡面</button></div>', function (k, b) {
        sync();
        if (k === 'x') close();
        else if (k === 'pre') { f = { preset: b.getAttribute('data-v'), holo: f.holo, glass: f.glass, sign: f.sign }; draw(); }
        else if (k === 'grad') { f.c1 = val(el, 'c1'); f.c2 = val(el, 'c2'); f.img = undefined; draw(); }
        else if (k === 'noimg') { f.img = undefined; draw(); }
        else if (k === 'img') el.querySelector('[data-in="file"]').click();
        else if (k === 'exp') { var s = JSON.stringify({ warmthPayFace: 1, face: f }); try { navigator.clipboard.writeText(s); toast('卡面已複製，可以貼給朋友'); } catch (e) { prompt('複製這段卡面設定', s); } }
        else if (k === 'imp') { var t = prompt('貼上卡面設定'); if (!t) return; try { var j = JSON.parse(t); if (j && j.face) { f = j.face; draw(); } else toast('看不懂這段設定'); } catch (e) { toast('看不懂這段設定'); } }
        else if (k === 'ok') apply(api('/api/pay/profile', { face: f }, 'PUT')).then(function () { close(); toast('卡面換好了'); }).catch(fail);
      });
      el.querySelector('[data-in="file"]').addEventListener('change', function (ev) { var file = ev.target.files && ev.target.files[0]; if (file) shrink(file, function (u) { sync(); f.img = u; draw(); }); });
      function sync() { if (!el.isConnected) return; f.holo = el.querySelector('[data-in="holo"]').checked; f.glass = el.querySelector('[data-in="glass"]').checked; f.text = val(el, 'text') || undefined; f.sign = val(el, 'sign') || undefined; f.css = val(el, 'css') || undefined; }
    }
    draw();
  }
  function shrink(file, cb) {
    var r = new FileReader();
    r.onload = function () { var im = new Image(); im.onload = function () { var w = 640, h = Math.round(w / 1.586), cv = document.createElement('canvas'); cv.width = w; cv.height = h; var g = cv.getContext('2d'), s = Math.max(w / im.width, h / im.height); g.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); cb(cv.toDataURL('image/jpeg', 0.82)); }; im.onerror = function () { toast('這張圖片讀不了'); }; im.src = r.result; };
    r.readAsDataURL(file);
  }
  function charSheet(id) {
    var c = charOf(id); if (!c) return;
    var el = sheet('<h3>' + esc(c.name) + '的經濟</h3><p class="sub">卡號 •••• ' + esc(c.card4) + '・收入會影響 TA 給得起的紅包和副卡額度</p>' +
      '<label class="py-fld"><span>職業</span><input class="py-in" data-in="job" maxlength="16" value="' + esc(c.job) + '"></label>' +
      '<label class="py-fld"><span>模擬月收入（幻想世界角色可以自己定）</span><input class="py-in" type="number" min="0" data-in="inc" value="' + esc(c.income) + '"></label>' +
      '<div class="py-chips" style="margin-top:10px">' + [['高中生', 1500], ['大學生', 3500], ['上班族', 8000], ['建築師', 28000], ['醫師', 35000], ['律師', 50000], ['偶像', 150000], ['企業家', 500000], ['無業', 0]].map(function (j) { return '<button type="button" class="py-chip" data-s="job" data-v="' + j[0] + '" data-n="' + j[1] + '">' + j[0] + '</button>'; }).join('') + '</div>' +
      '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go" data-s="ok">儲存</button></div>', function (k, b) {
      if (k === 'x') close();
      else if (k === 'job') { el.querySelector('[data-in="job"]').value = b.getAttribute('data-v'); el.querySelector('[data-in="inc"]').value = b.getAttribute('data-n'); }
      else if (k === 'ok') apply(api('/api/pay/chars/' + encodeURIComponent(id), { job: val(el, 'job'), income: +val(el, 'inc') || 0 }, 'PUT')).then(function () { close(); toast('改好了'); }).catch(fail);
    });
  }
  function fundSheet(id) {
    var f = S.mk && S.mk.funds.filter(function (x) { return x.id === id; })[0]; if (!f) return;
    var side = 'buy';
    function draw() {
      var el = sheet('<h3>' + esc(f.name) + '</h3><p class="sub">' + esc(f.kind) + '・' + esc(f.desc) + '</p>' +
        '<div style="display:flex;justify-content:center;margin:12px 0">' + spark(f.hist, f.chg >= 0).replace('class="sp', 'style="width:260px;height:90px" class="sp') + '</div>' +
        '<p class="sub">現價 ' + f.price.toLocaleString('en-US', { maximumFractionDigits: 4 }) + '・持有 ' + esc(money(f.value)) + (f.cost ? '・成本 ' + esc(money(f.cost)) : '') + '</p>' +
        '<div class="py-seg" style="margin-top:12px"><button type="button" data-s="side" data-v="buy" aria-pressed="' + (side === 'buy') + '">買入</button><button type="button" data-s="side" data-v="sell" aria-pressed="' + (side === 'sell') + '"' + (f.units ? '' : ' disabled') + '>賣出</button></div>' +
        amtField() + '<p class="py-note">' + (side === 'buy' ? '可用模擬資金 ' + esc(money(S.mk.cash)) : '最多可賣 ' + esc(money(f.value))) + '</p>' +
        '<div class="py-sacts"><button type="button" data-s="x">取消</button><button type="button" class="go" data-s="ok">' + (side === 'buy' ? '買入' : '賣出') + '</button></div>', function (k, b) {
        if (k === 'x') close();
        else if (k === 'side') { side = b.getAttribute('data-v'); draw(); }
        else if (k === 'ok') { var a = +val(el, 'amt'); if (!(a > 0)) { toast('先填金額'); return; } api('/api/pay/market/trade', { fund: f.id, side: side, amount: a }).then(function (m) { S.mk = m; close(); render(); toast(side === 'buy' ? '買入成功' : '賣出成功'); }).catch(fail); }
      });
    }
    draw();
  }

  // ---------- 點擊 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b) || wrap.contains(b)) return;
    var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), v = b.getAttribute('data-v');
    if (a === 'retry-wallet') { b.disabled = true; load(); }
    else if (a === 'back') { if (S.sub) { S.sub = ''; render(); } else W.back(); }
    else if (a === 'tab') { S.tab = b.getAttribute('data-t'); S.sub = ''; render(); view.scrollTop = 0; }
    else if (!S.d) return;
    else if (a === 'bill') billSheet('out');
    else if (a === 'send') sendSheet(v);
    else if (a === 'mall') W.go('Gifts.html');
    else if (a === 'ledger') { S.sub = 'ledger'; changingPeriod(); }
    else if (a === 'unsub') { S.sub = ''; render(); }
    else if (a === 'rng') { S.rng = v; S.off = 0; changingPeriod(); }
    else if (a === 'off') { S.off = Math.max(0, S.off + (+v)); changingPeriod(); }
    else if (a === 'retry-ledger' && ledgerRetry) {
      b.disabled = true;
      loadLedger(ledgerRetry.cursor, ledgerRetry.jump);
    }
    else if ((a === 'older' || a === 'newer') && ledgerPage && ledgerPage[a]) {
      loadLedger((a === 'older' ? '&before=' : '&after=') + encodeURIComponent(ledgerPage[a]), true);
    }
    else if (a === 'fixed') fixedSheet();
    else if (a === 'gen') genBills(b);
    else if (a === 'mon') { var p = curMonth().split('-').map(Number), d = new Date(p[0], p[1] - 1 + (+v), 1); S.month = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); changingPeriod(); }
    else if (a === 'claim') { b.disabled = true; api('/api/pay/packets/claim', { id: id }).then(function (r) { toast('已存入錢包 ' + money(r.amount)); return load(); }).catch(function (er) { fail(er); load(); }); }
    else if (a === 'draft') apply(api('/api/pay/drafts/' + encodeURIComponent(id) + '/' + v, {})).then(function () { toast(v === 'ok' ? '記下了' : '忽略了'); }).catch(fail);
    else if (a === 'card') cardSheet(id);
    else if (a === 'cardact') {
      var c = S.d.cards.filter(function (x) { return x.id === id; })[0];
      if (v === 'return' && c && c.status !== 'offer' && !confirm('解除「' + c.name + '」的授權？解除後就不能再用這張卡了。')) return;
      apply(api('/api/pay/cards/' + encodeURIComponent(id) + '/' + v, {})).then(function () { toast(v === 'accept' ? '收進卡包了' : c && c.status === 'offer' ? '退還給 ' + c.charName + ' 了' : '已解除授權'); }).catch(fail);
    }
    else if (a === 'fta') YWPayAskUI.settings(id, { sym: sym(), say: toast, done: load });
    else if (a === 'fta-all') { S.ftaAll = true; render(); }
    else if (a === 'fta-open') YWPayAskUI.open(id, { say: toast, done: load });
    else if (a === 'spend') spendSheet(id);
    else if (a === 'tx') txSheet(id);
    else if (a === 'setup' || a === 'profile' || a === 'income') profileSheet(!S.d.profile.setup);
    else if (a === 'workshop') workshopSheet();
    else if (a === 'charecon') charSheet(id);
    else if (a === 'fund') fundSheet(id);
    else if (a === 'mkreset') { if (confirm('重新開始模擬？持有的基金會清掉，模擬資金回到初始金額。')) api('/api/pay/market/reset', {}).then(function (m) { S.mk = m; render(); toast('重新開始了'); }).catch(fail); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !wrap.hidden) close(); });
  if (W.on) W.on(function (ev) {
    // Life catches up one character at a time. A soul tick updates only
    // the life file and calendar. Wallet operations send their own events.
    // Ignore unrelated traffic before consulting the active profile.
    if (!ev) return;
    if (ev.type === 'refresh') {
      if (/^soul:/.test(ev.scope)) return;
    } else {
      if (ev.type !== 'message' && ev.type !== 'message_update') return;
      if (ev.message?.kind && ev.message.kind !== 'action') return;
    }
    if (ownPage()) refreshSoon();
  });
  W.onVisibility(function (on) {
    front = on;
    if (!on) {
      dirty = dirty || !!read;
      stopRead(); stopLedger(); releaseFaces();
      if (receiptJob) close();
    } else if (dirty || !S.d) load();
    else { mountFaces(); ensureLedger(); if (ledgerPage && view.querySelector('.py-pages[aria-busy]')) render(); }
  });
})();
