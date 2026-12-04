/* 歲序簿 MONEY JOURNAL — 彈層：記一筆（從側邊滑出的空白票根＋金額鍵盤）、票根明細、帳戶、願望、預算、標本、篩選、設定
 * 記帳流程：首頁按「記一筆」→ 打金額、點分類 → 按「蓋印收檔」，三步記完；分類依最近的使用次數排序，帳戶預設上次用的。
 */
(function () {
  'use strict';
  var LG = window.LG, D = LG.D, A = LG.A, app = LG.app, U = LG.ui, esc = U.esc, money = U.money, IC = U.IC;
  var S = LG.sheets = {};
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function field(label, html, hint, opt) { return '<label class="fd"><span class="fd-l">' + esc(label) + (opt ? '<i>（可不填）</i>' : '') + '</span>' + html + (hint ? '<span class="fd-h">' + hint + '</span>' : '') + '</label>'; }
  function num(v) { var n = parseFloat(String(v).replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0; }
  function toLocalInput(ts) { var d = new Date(ts); return d.getFullYear() + '-' + D.pad(d.getMonth() + 1) + '-' + D.pad(d.getDate()) + 'T' + D.pad(d.getHours()) + ':' + D.pad(d.getMinutes()); }
  function ensureAccount() { if (!D.liveAccounts().length) D.addAccount({ name: '現金', type: 'cash', initial: 0 }); return D.liveAccounts(); }
  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' }), url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none'; document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 1200); return true;
    } catch (e) { return false; }
  }
  function pickFile(accept, cb) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.style.display = 'none';
    inp.onchange = function () { var f = inp.files && inp.files[0]; inp.remove(); if (f) cb(f); };
    document.body.appendChild(inp); inp.click();
  }
  function acctChips(sel, name, skip) {
    return D.S.accounts.filter(function (a) { return a.id !== skip && (!a.archived || a.id === sel); }).map(function (a) { return '<button type="button" class="chip' + (a.id === sel ? ' on' : '') + '" data-a="' + name + '" data-v="' + a.id + '" aria-pressed="' + (a.id === sel) + '"><svg class="chip-cr" viewBox="-60 -70 120 140" aria-hidden="true">' + A.crystalG(D.ACCTBY[a.type].cut, 28, 14, a.type) + '</svg>' + esc(a.name) + (a.archived ? '（封存）' : '') + '</button>'; }).join('');
  }

  // =====================================================================
  //  記一筆／編輯
  // =====================================================================
  var st = null;
  /** o：{ id（編輯）, type, account, at, cat, amount, note } */
  S.tx = function (o) {
    o = o || {}; var accts = ensureAccount(), ed = o.id ? D.txById(o.id) : null;
    if (ed && ed.type === 'saving') { S.txDetail(ed.id); return; }
    var last = D.accountById(D.S.settings.lastAccount);
    st = {
      id: ed ? ed.id : null, type: ed ? ed.type : (o.type || 'expense'), amt: ed ? String(ed.amount) : (o.amount ? String(o.amount) : ''),
      cat: ed ? ed.cat : o.cat, account: ed ? ed.account : (o.account || (last && !last.archived ? last.id : accts[0].id)), toAccount: ed ? ed.toAccount : o.toAccount,
      at: ed ? ed.at : (o.at || Date.now()), note: ed ? ed.note : (o.note || ''), item: ed ? ed.item : '', photo: ed ? ed.photo : undefined, more: !!(ed && (ed.item || ed.photo))
    };
    if (!D.accountById(st.account) || (D.accountById(st.account).archived && !ed)) st.account = accts[0].id;
    if (!st.cat || !D.CATBY[st.cat]) st.cat = D.topCats(st.type === 'income' ? 'income' : 'expense')[0].id;
    var keys = ['7', '8', '9', 'bk', '4', '5', '6', 'now', '1', '2', '3', 'ok', '00', '0', '.'], pad = keys.map(function (k) {
      if (k === 'bk') return '<button type="button" class="k k-fn" data-a="ad-key" data-v="bk" aria-label="刪除一位">' + IC.bksp + '</button>';
      if (k === 'now') return '<button type="button" class="k k-fn k-txt" data-a="ad-key" data-v="now" aria-label="日期改回現在">現在</button>';
      if (k === 'ok') return '<button type="button" class="k k-ok" data-a="ad-save"><b>' + (ed ? '儲存' : '蓋印') + '</b><span>' + (ed ? '修改' : '收檔') + '</span></button>';
      return '<button type="button" class="k' + (k === '.' && D.cur().dec === 0 ? ' k-off' : '') + '" data-a="ad-key" data-v="' + k + '"' + (k === '.' && D.cur().dec === 0 ? ' disabled aria-hidden="true"' : '') + '>' + k + '</button>';
    }).join('');
    var h = '<div class="ad">';
    h += '<div class="ad-top"><button class="sh-x" data-a="sheet-close" aria-label="取消，不儲存">' + IC.close + '</button><div class="ad-types" role="tablist" aria-label="類型" data-wk-capsule="lg-adtype" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + [['expense', '支出'], ['income', '收入'], ['transfer', '轉帳']].map(function (t) { return '<button type="button" role="tab" data-a="ad-type" data-v="' + t[0] + '" aria-selected="' + (st.type === t[0]) + '" class="' + (st.type === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><span class="ad-no">' + (ed ? 'N° ' + D.seqNo(ed.no || 0) : 'NEW · N° ' + D.seqNo((+D.S.settings.seq || 0) + 1)) + '</span></div>';
    h += '<div class="ad-ticket" id="adTicket">' + A.ticketBlank() + '<label class="ad-stub"><span class="s-mon" id="adMon"></span><b class="s-day" id="adDay"></b><span class="s-wk" id="adWk"></span><span class="s-tm" id="adTm"></span><span class="s-hint">改日期</span><input type="datetime-local" id="adAt" aria-label="日期與時間" value="' + toLocalInput(st.at) + '" max="' + toLocalInput(Date.now()) + '"></label>';
    h += '<div class="ad-main"><div class="ad-cat" id="adCat"></div><div class="ad-amt" id="adAmtBox" aria-live="polite"><i>' + esc(D.cur().sym) + '</i><b id="adAmt">0</b><u></u></div><input class="ad-note" id="adNote" type="text" maxlength="200" placeholder="備註（可不填）" aria-label="備註" value="' + esc(st.note) + '" enterkeyhint="done"></div><div class="ad-stampbox" id="adStamp" aria-hidden="true"></div></div>';
    h += '<div class="ad-quick" id="adQuick"' + (ed ? ' hidden' : '') + '></div><div class="ad-pick" id="adPick"></div>';
    h += '<div class="ad-extra" id="adExtra"' + (st.more ? '' : ' hidden') + '><input id="adItem" type="text" maxlength="60" placeholder="商品名稱（可不填）" aria-label="商品名稱" value="' + esc(st.item) + '"><button type="button" class="ad-ph" data-a="ad-photo" id="adPhBtn">' + IC.photo + '<span>附照片</span></button></div>';
    h += '<div class="ad-pad">' + pad + '</div>';
    if (ed) h += '<div class="ad-foot"><button type="button" class="btn-ghost danger" data-a="ad-del">刪除這張票根</button></div>';
    h += '</div>';
    app.sheet(h, { kind: 'side', label: ed ? '編輯這一筆' : '記一筆', sound: 'sheet', noFocus: true, mount: mountTx });
  };
  function mountTx(box) {
    paintQuick(); paintPick(); paintStub(); paintAmt(); paintCat(); paintPhoto();
    $('#adAt', box).addEventListener('change', function () { var v = new Date(this.value).getTime(); if (isFinite(v)) { st.at = v; paintStub(); } });
    $('#adNote', box).addEventListener('input', function () { st.note = this.value; });
    $('#adItem', box).addEventListener('input', function () { st.item = this.value; });
    box.addEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { if (e.key === 'Enter') e.target.blur(); return; }
    if (/^[0-9.]$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('bk'); else if (e.key === 'Enter') LG.actRun('ad-save');
  }
  function key(k) {
    var dec = D.cur().dec, s = st.amt;
    if (k === 'bk') s = s.slice(0, -1);
    else if (k === 'now') { st.at = Date.now(); var inp = $('#adAt'); if (inp) inp.value = toLocalInput(st.at); paintStub(); LG.S.play('tick'); return; }
    else if (k === '.') { if (dec === 0 || s.indexOf('.') >= 0) return; s = (s || '0') + '.'; }
    else {
      var parts = s.split('.');
      if (parts.length > 1) { if (parts[1].length + k.length > dec) return; }
      else if ((parts[0] + k).replace(/^0+/, '').length > 9) return;
      s = (s === '0' || s === '') && k !== '.' ? (k === '00' ? '' : k) : s + k;
    }
    st.amt = s; paintAmt(); LG.S.play('key');
  }
  function paintAmt() {
    var el = $('#adAmt'); if (!el) return;
    var s = st.amt || '0', p = s.split('.');
    el.textContent = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p.length > 1 ? '.' + p[1] : '');
    el.parentNode.classList.toggle('zero', !st.amt); el.parentNode.classList.toggle('long', s.length > 7);
  }
  function paintStub() {
    var d = new Date(st.at);
    $('#adMon').textContent = A.MONTH_EN[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); $('#adDay').textContent = D.pad(d.getDate());
    $('#adWk').textContent = '週' + A.WEEK_ZH[d.getDay()] + (U.dayLabel(st.at).length <= 2 ? ' · ' + U.dayLabel(st.at) : ''); $('#adTm').textContent = D.pad(d.getHours()) + ':' + D.pad(d.getMinutes());
  }
  function paintCat() {
    var el = $('#adCat'); if (!el) return;
    if (st.type === 'transfer') { var a = D.accountById(st.account), b = D.accountById(st.toAccount); el.innerHTML = A.catMark('transfer', 18) + '<b>轉帳</b><span>' + esc(a ? a.name : '') + ' → ' + esc(b ? b.name : '選一個帳戶') + '</span>'; return; }
    var c = D.CATBY[st.cat]; el.innerHTML = A.catMark(c.id, 18) + '<b>' + c.zh + '</b><span>' + c.en + '</span>';
    $('#adTicket').setAttribute('data-type', st.type);
  }
  function paintPick() {
    var el = $('#adPick'); if (!el) return; var h = '';
    if (st.type === 'transfer') {
      if (D.liveAccounts().length < 2) h = '<p class="ad-hint">轉帳需要兩個帳戶。</p><button type="button" class="btn-line" data-a="acct-new">新增一個帳戶</button>';
      else {
        if (!st.toAccount || st.toAccount === st.account) st.toAccount = D.liveAccounts().filter(function (a) { return a.id !== st.account; })[0].id;
        h = '<div class="ad-row"><span class="ad-rl">從</span><div class="chips" data-wk-capsule="lg-from" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + acctChips(st.account, 'ad-acct') + '</div></div><div class="ad-row"><span class="ad-rl">到</span><div class="chips" data-wk-capsule="lg-to" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + acctChips(st.toAccount, 'ad-to', st.account) + '</div></div>';
      }
    } else {
      h = '<div class="ad-cats" role="listbox" aria-label="分類">' + D.topCats(st.type).map(function (c) { return '<button type="button" role="option" aria-selected="' + (c.id === st.cat) + '" class="cat' + (c.id === st.cat ? ' on' : '') + '" data-a="ad-cat" data-v="' + c.id + '">' + A.catMark(c.id, 20) + '<span>' + c.zh + '</span></button>'; }).join('') + '</div>';
      h += '<div class="ad-row"><span class="ad-rl">帳戶</span><div class="chips" data-wk-capsule="lg-acct" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + acctChips(st.account, 'ad-acct') + '</div><button type="button" class="ad-morebtn" data-a="ad-more" aria-expanded="' + !!st.more + '">' + (st.more ? '收起' : '商品・照片') + '</button></div>';
    }
    el.innerHTML = h;
  }
  /** 常記的項目：點一下就把分類、金額、備註一次帶進來（還是要自己按蓋印） */
  function paintQuick() {
    var el = $('#adQuick'); if (!el || st.id) return;
    var list = st.type === 'transfer' ? [] : D.presets(st.type, 6);
    el.hidden = !list.length; if (!list.length) { el.innerHTML = ''; return; }
    st.presets = list;
    el.innerHTML = '<span class="ad-ql">常記</span><div class="chips">' + list.map(function (p, i) { return '<button type="button" class="chip ad-q" data-a="ad-preset" data-v="' + i + '" aria-label="帶入 ' + esc(p.label) + ' ' + esc(D.fmt(p.amount)) + '">' + A.catMark(p.cat, 16) + '<b>' + esc(A.cut(p.label, 12)) + '</b><i>' + D.num(p.amount) + '</i></button>'; }).join('') + '</div>';
  }
  function paintPhoto() {
    var b = $('#adPhBtn'); if (!b) return;
    if (!st.photo) { b.classList.remove('has'); b.innerHTML = IC.photo + '<span>附照片</span>'; return; }
    D.getPhoto(st.photo).then(function (src) { if (!document.contains(b)) return; b.classList.add('has'); b.innerHTML = (src ? '<img src="' + src + '" alt="">' : IC.photo) + '<span>換一張</span>'; });
  }
  LG.actRun = function (name) { var b = $('[data-a="' + name + '"]'); if (b) b.click(); };
  LG.act('add', function (el) { S.tx({ at: el && el.getAttribute('data-at') ? +el.getAttribute('data-at') : undefined, type: el && el.getAttribute('data-type') || undefined, account: el && el.getAttribute('data-acct') || undefined }); });
  LG.act('ad-key', function (el) { key(el.getAttribute('data-v')); });
  LG.act('ad-type', function (el) {
    var t = el.getAttribute('data-v'); if (!st || st.type === t) return;
    st.type = t; if (t !== 'transfer') st.cat = D.topCats(t)[0].id; paintQuick();
    $$('.ad-types button').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    paintPick(); paintCat(); LG.S.play('tick');
  });
  LG.act('ad-preset', function (el) {
    var p = st && st.presets && st.presets[+el.getAttribute('data-v')]; if (!p) return;
    st.cat = p.cat; st.amt = String(p.amount); st.note = p.note; st.item = p.item;
    var a = D.accountById(p.account); if (a && !a.archived) st.account = a.id;
    if (p.item) { st.more = true; var x = $('#adExtra'); if (x) x.hidden = false; }
    var n = $('#adNote'); if (n) n.value = st.note; var it = $('#adItem'); if (it) it.value = st.item;
    $$('.ad-q').forEach(function (b) { b.classList.toggle('on', b === el); });
    paintPick(); paintCat(); paintAmt(); LG.S.play('tick');
  });
  LG.act('ad-cat', function (el) { st.cat = el.getAttribute('data-v'); $$('.ad-cats .cat').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); paintCat(); LG.S.play('tick'); });
  LG.act('ad-acct', function (el) { st.account = el.getAttribute('data-v'); paintPick(); paintCat(); LG.S.play('tick'); });
  LG.act('ad-to', function (el) { st.toAccount = el.getAttribute('data-v'); paintPick(); paintCat(); LG.S.play('tick'); });
  LG.act('ad-more', function () { st.more = !st.more; var x = $('#adExtra'); if (x) x.hidden = !st.more; paintPick(); });
  LG.act('ad-photo', function () { pickFile('image/*', function (f) { D.addPhotoFile(f).then(function (id) { st.photo = id; paintPhoto(); }).catch(function (e) { app.toast((e && e.message) || '這張照片讀不進來，換一張試試。'); }); }); });
  LG.act('ad-del', function (el) {
    var t = D.txById(st.id); if (!t) return;
    app.confirm2(el, '再按一次，刪除 N° ' + D.seqNo(t.no || 0), function () { app.closeSheet(true); var gone = D.delTx(t.id); app.toast('已刪除 N° ' + D.seqNo(t.no || 0), { action: '復原', onAction: function () { D.restoreTx(gone); } }); });
  });
  LG.act('ad-save', function () {
    if (!st) return; var amount = parseFloat(st.amt), box = $('#adAmtBox');
    if (!(amount > 0)) { if (box) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); } LG.S.play('warn'); app.toast('先輸入金額。'); return; }
    if (st.type === 'transfer' && (!st.toAccount || st.toAccount === st.account)) { app.toast('轉帳要選兩個不同的帳戶。'); return; }
    var o = { type: st.type, amount: amount, cat: st.cat, account: st.account, toAccount: st.toAccount, at: st.at, note: st.note.trim(), item: st.item.trim(), photo: st.photo || null };
    if (o.at > Date.now()) o.at = Date.now();
    if (st.id) { D.updateTx(st.id, o); if (D.ymOf(o.at) !== app.ym) app.setMonth(D.ymOf(o.at)); LG.S.play('ok'); app.closeSheet(); app.toast('已儲存修改。'); return; }
    // 新的一筆：蓋印、生成編號、收進檔案
    app.holdRefresh = true;
    var t = D.addTx(o); app.holdRefresh = false; if (!t) return;
    var tk = $('#adTicket'), sheetBox = tk.closest('.sh-box');
    tk.innerHTML = A.ticket(t, { stamp: false }) + '<div class="ad-stampbox on" aria-hidden="true"><svg viewBox="-30 -30 60 60">' + A.stamp(t.type === 'income' ? 'RECEIVED · 入帳' : t.type === 'expense' ? 'PAID · 付訖' : 'MOVED · 轉帳', D.pad(new Date(t.at).getMonth() + 1) + '.' + D.pad(new Date(t.at).getDate()), 'LEDGER OF DAYS', { r: 24 }) + '</svg></div>';
    var no = $('.ad-no'); if (no) { no.textContent = 'N° ' + D.seqNo(t.no); no.classList.add('fresh'); }
    sheetBox.classList.add('stamped'); LG.S.play('stamp');
    if (navigator.vibrate) try { navigator.vibrate([10, 40, 18]); } catch (e) { /* 略過 */ }
    var fast = app.REDUCE;
    setTimeout(function () { sheetBox.classList.add('filing'); }, fast ? 0 : 620);
    setTimeout(function () {
      app.closeSheet(true); if (D.ymOf(t.at) !== app.ym) app.setMonth(D.ymOf(t.at), 'tx'); else app.refresh('tx');
      var first = D.S.tx.length === 1 && D.S.accounts.length === 1 && !D.S.accounts[0].initial;
      app.toast('已收檔 N° ' + D.seqNo(t.no) + ' · ' + (D.CATBY[t.cat] ? D.CATBY[t.cat].zh : D.TYPE_ZH[t.type]) + ' ' + D.fmt(t.amount) + (first ? '。「現金」帳戶從 0 算起，到資產晶體可以改成現在的餘額。' : ''), { action: '復原', onAction: function () { D.delTx(t.id); } });
      document.dispatchEvent(new CustomEvent('lg:filed', { detail: t }));
    }, fast ? 60 : 1040);
  });

  // =====================================================================
  //  票根明細
  // =====================================================================
  S.txDetail = function (id) {
    var t = D.txById(id); if (!t) return;
    var c = D.CATBY[t.cat], a = D.accountById(t.account), to = t.toAccount ? D.accountById(t.toAccount) : null, g = t.goal ? D.goalById(t.goal) : null, d = new Date(t.at);
    var rows = [['類型', D.TYPE_ZH[t.type]], c ? ['分類', c.zh + '　' + c.en] : null, ['帳戶', (a ? a.name : '（已刪除的帳戶）') + (to ? ' → ' + to.name : g ? ' → ' + g.name : '')], ['時間', d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日（' + A.WEEK_ZH[d.getDay()] + '）' + D.pad(d.getHours()) + ':' + D.pad(d.getMinutes())], t.item ? ['商品名稱', t.item] : null, t.note ? ['備註', t.note] : null].filter(Boolean);
    var h = app.sheetHead('票根明細', 'TICKET N° ' + D.seqNo(t.no || 0));
    h += '<div class="sh-scroll"><div class="td-ticket" id="tdTicket">' + A.ticket(t, { rough: true }) + '</div>';
    h += '<dl class="td-rows">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>';
    h += '<div class="td-photo" id="tdPhoto"></div>';
    if (t.demo) h += '<p class="sh-note">這是示範資料，可以在「設定」裡一次清除。</p>';
    h += '</div><div class="sh-acts">';
    if (t.type !== 'saving') h += '<button class="btn" data-a="tx-edit" data-id="' + t.id + '">編輯這一筆</button>';
    if (t.type === 'expense') h += '<button class="btn-line" data-a="tx-spec" data-id="' + t.id + '">收進標本室</button>';
    h += '<button class="btn-ghost danger" data-a="tx-del" data-id="' + t.id + '">刪除</button></div>';
    app.sheet(h, { label: '票根明細', cls: 'sh-td', mount: function (box) {
      if (t.photo) D.getPhoto(t.photo).then(function (src) { var el = $('#tdPhoto', box); if (el && src) el.innerHTML = '<img src="' + src + '" alt="這一筆附的照片">'; });
    } });
  };
  LG.act('tx', function (el) { S.txDetail(el.getAttribute('data-id')); });
  LG.act('tx-edit', function (el) { S.tx({ id: el.getAttribute('data-id') }); });
  LG.act('tx-del', function (el) {
    var t = D.txById(el.getAttribute('data-id')); if (!t) return;
    app.confirm2(el, '再按一次刪除', function () { app.closeSheet(true); var gone = D.delTx(t.id); app.toast('已刪除 N° ' + D.seqNo(t.no || 0), { action: '復原', onAction: function () { D.restoreTx(gone); } }); });
  });
  LG.act('tx-spec', function (el) { var t = D.txById(el.getAttribute('data-id')); if (t) S.specimen(null, { cat: t.cat, name: t.item || t.note, price: t.amount, at: t.at, photo: t.photo, tx: t.id }); });

  // =====================================================================
  //  帳戶
  // =====================================================================
  var acSt = null;
  S.account = function (id) {
    var a = id ? D.accountById(id) : null; acSt = { id: a ? a.id : null, type: a ? a.type : 'bank' };
    var h = app.sheetHead(a ? '編輯帳戶' : '新增帳戶', a ? 'EDIT ACCOUNT' : 'NEW ACCOUNT') + '<form class="sh-scroll fm" id="acForm" novalidate>';
    h += field('帳戶名稱', '<input name="name" type="text" maxlength="20" required value="' + esc(a ? a.name : '') + '" placeholder="例如：薪轉帳戶" autocomplete="off">');
    h += '<div class="fd"><span class="fd-l">類型（決定晶體的切割）</span><div class="ac-types" id="acTypes">' + D.ACCT_TYPES.map(function (t) { return '<button type="button" class="ac-type' + (t.id === acSt.type ? ' on' : '') + '" data-a="ac-type" data-v="' + t.id + '" aria-pressed="' + (t.id === acSt.type) + '">' + A.crystal(t.cut, { size: 44, yaw: 30, tone: t.id }) + '<b>' + t.zh + '</b><span>' + t.cutZh + '</span></button>'; }).join('') + '</div></div>';
    h += field(a ? '目前餘額' : '現在的餘額', '<div class="in-money"><i>' + esc(D.cur().sym) + '</i><input name="bal" type="text" inputmode="decimal" value="' + (a ? D.balance(a.id) : '') + '" placeholder="0" autocomplete="off"></div>', a ? '改這個數字會直接調整餘額，不會多一筆交易。' + (a.type === 'card' ? '' : '') : '信用卡的欠款請填負數，例如 -3200。');
    h += field('備註', '<input name="note" type="text" maxlength="80" value="' + esc(a ? a.note : '') + '" autocomplete="off">', '', true);
    h += '</form><div class="sh-acts"><button class="btn" data-a="ac-save">' + (a ? '儲存帳戶' : '建立帳戶') + '</button>';
    if (a) h += D.accountTx(a.id).length ? '<button class="btn-ghost" data-a="ac-arch">' + (a.archived ? '取消封存' : '封存這個帳戶') + '</button>' : '<button class="btn-ghost danger" data-a="ac-del">刪除帳戶</button>';
    h += '</div>';
    app.sheet(h, { label: a ? '編輯帳戶' : '新增帳戶' });
  };
  LG.act('acct-new', function () { S.account(); });
  LG.act('acct-edit', function (el) { S.account(el.getAttribute('data-id')); });
  LG.act('ac-type', function (el) { acSt.type = el.getAttribute('data-v'); $$('#acTypes .ac-type').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); LG.S.play('crystal', D.ACCT_TYPES.map(function (t) { return t.id; }).indexOf(acSt.type)); });
  LG.act('ac-save', function () {
    var f = $('#acForm'), name = f.name.value.trim(), bal = parseFloat(String(f.bal.value).replace(/[^\d.\-]/g, '')) || 0;
    if (!name) { f.name.focus(); app.toast('幫這個帳戶取個名字。'); return; }
    if (acSt.id) { app.holdRefresh = true; D.updateAccount(acSt.id, { name: name, type: acSt.type, note: f.note.value }); app.holdRefresh = false; D.setBalance(acSt.id, bal); app.closeSheet(); app.toast('帳戶已更新。'); }
    else { var a = D.addAccount({ name: name, type: acSt.type, initial: bal, note: f.note.value }); app.closeSheet(); app.toast('「' + a.name + '」已建立。'); document.dispatchEvent(new CustomEvent('lg:account', { detail: a })); }
    LG.S.play('ok');
  });
  LG.act('ac-del', function (el) { var a = D.accountById(acSt.id); app.confirm2(el, '再按一次，刪除「' + a.name + '」', function () { D.delAccount(a.id); app.closeSheet(); app.toast('已刪除「' + a.name + '」。'); }); });
  LG.act('ac-arch', function () { var a = D.accountById(acSt.id); D.updateAccount(a.id, { archived: !a.archived }); app.closeSheet(); app.toast(a.archived ? '已封存。交易紀錄還在，只是不會再出現在選單裡。' : '已取消封存。'); });
  LG.act('transfer', function (el) { if (D.liveAccounts().length < 2) { app.toast('轉帳需要兩個帳戶，先新增一個。'); S.account(); return; } S.tx({ type: 'transfer', account: el.getAttribute('data-id') || undefined }); });

  // =====================================================================
  //  願望（儲蓄目標）與存入
  // =====================================================================
  var glSt = null;
  S.goal = function (id) {
    var g = id ? D.goalById(id) : null; glSt = { id: g ? g.id : null, flower: g ? g.flower : D.FLOWERS[D.S.goals.length % 6].id };
    var h = app.sheetHead(g ? '編輯願望' : '種下一個願望', g ? 'EDIT WISH' : 'NEW WISH') + '<form class="sh-scroll fm" id="glForm" novalidate>';
    h += field('想存錢做什麼', '<input name="name" type="text" maxlength="24" required value="' + esc(g ? g.name : '') + '" placeholder="例如：京都賞楓" autocomplete="off">');
    h += field('目標金額', '<div class="in-money"><i>' + esc(D.cur().sym) + '</i><input name="target" type="text" inputmode="decimal" required value="' + (g ? g.target : '') + '" placeholder="60000" autocomplete="off"></div>');
    h += '<div class="fd"><span class="fd-l">要種哪一種花</span><div class="gl-flowers" id="glFlowers">' + D.FLOWERS.map(function (f) { return '<button type="button" class="gl-fl' + (f.id === glSt.flower ? ' on' : '') + '" data-a="gl-flower" data-v="' + f.id + '" aria-pressed="' + (f.id === glSt.flower) + '">' + A.bloom(f.id, { w: 46 }) + '<b>' + f.zh + '</b></button>'; }).join('') + '</div></div>';
    h += '</form><div class="sh-acts"><button class="btn" data-a="gl-save">' + (g ? '儲存願望' : '種下這個願望') + '</button>' + (g ? '<button class="btn-ghost danger" data-a="gl-del">刪除願望</button>' : '') + '</div>';
    app.sheet(h, { label: g ? '編輯願望' : '新增願望' });
  };
  LG.act('goal-new', function () { S.goal(); });
  LG.act('goal-edit', function (el) { S.goal(el.getAttribute('data-id')); });
  LG.act('gl-flower', function (el) { glSt.flower = el.getAttribute('data-v'); $$('#glFlowers .gl-fl').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); LG.S.play('tick'); });
  LG.act('gl-save', function () {
    var f = $('#glForm'), name = f.name.value.trim(), target = num(f.target.value);
    if (!name) { f.name.focus(); app.toast('寫下這個願望的名字。'); return; }
    if (!(target > 0)) { f.target.focus(); app.toast('目標金額要大於 0。'); return; }
    if (glSt.id) { D.updateGoal(glSt.id, { name: name, target: target, flower: glSt.flower }); app.closeSheet(); app.toast('願望已更新。'); }
    else { var g = D.addGoal({ name: name, target: target, flower: glSt.flower }); app.goalSel = g.id; app.closeSheet(); app.refresh('goals'); app.toast('種子已經種下。存入第一筆，它就會發芽。'); }
    LG.S.play('ok');
  });
  LG.act('gl-del', function (el) { var g = D.goalById(glSt.id), n = D.goalSaved(g.id); app.confirm2(el, n ? '再按一次：刪除，' + D.fmt(n) + ' 回到原帳戶' : '再按一次，刪除「' + g.name + '」', function () { D.delGoal(g.id); app.closeSheet(); app.toast('已刪除「' + g.name + '」。'); }); });
  var dpSt = null;
  S.deposit = function (goalId) {
    var g = D.goalById(goalId); if (!g) return; var accts = ensureAccount(), saved = D.goalSaved(g.id), left = Math.max(0, D.round2(g.target - saved)), last = D.accountById(D.S.settings.lastAccount);
    dpSt = { goal: g.id, account: last && !last.archived ? last.id : accts[0].id };
    var quick = [500, 1000, 3000].filter(function (v) { return v < left; });
    var h = app.sheetHead('存入「' + g.name + '」', 'DEPOSIT') + '<form class="sh-scroll fm" id="dpForm" novalidate>';
    h += '<p class="sh-note">已存 ' + D.fmt(saved) + '，離目標還差 ' + D.fmt(left) + '。</p>';
    h += field('這次存多少', '<div class="in-money big"><i>' + esc(D.cur().sym) + '</i><input name="amt" type="text" inputmode="decimal" autofocus placeholder="0" autocomplete="off"></div>');
    h += '<div class="chips dp-quick">' + quick.map(function (v) { return '<button type="button" class="chip" data-a="dp-quick" data-v="' + v + '">' + D.num(v) + '</button>'; }).join('') + (left > 0 ? '<button type="button" class="chip" data-a="dp-quick" data-v="' + left + '">補滿 ' + D.num(left) + '</button>' : '') + '</div>';
    h += '<div class="fd"><span class="fd-l">從哪個帳戶拿</span><div class="chips" id="dpAccts" data-wk-capsule="lg-dpacct" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + acctChips(dpSt.account, 'dp-acct') + '</div></div>';
    h += '</form><div class="sh-acts"><button class="btn" data-a="dp-save">存入，讓它長大</button></div>';
    app.sheet(h, { label: '存入儲蓄' });
  };
  LG.act('deposit', function (el) { S.deposit(el.getAttribute('data-id')); });
  LG.act('dp-quick', function (el) { $('#dpForm').amt.value = el.getAttribute('data-v'); LG.S.play('tick'); });
  LG.act('dp-acct', function (el) { dpSt.account = el.getAttribute('data-v'); $('#dpAccts').innerHTML = acctChips(dpSt.account, 'dp-acct'); });
  LG.act('dp-save', function () {
    var v = num($('#dpForm').amt.value); if (!(v > 0)) { $('#dpForm').amt.focus(); app.toast('先輸入要存的金額。'); return; }
    var g = D.goalById(dpSt.goal), before = Math.min(1, D.goalSaved(g.id) / g.target);
    app.holdRefresh = true; D.deposit(g.id, v, dpSt.account); app.holdRefresh = false;
    app.closeSheet(); app.growFrom = { goal: g.id, from: before }; app.refresh('deposit');
  });

  // =====================================================================
  //  預算
  // =====================================================================
  S.budget = function () {
    var b = D.S.budget, use = D.month(app.ym), used = {}; use.expCats.forEach(function (c) { used[c.id] = c.sum; });
    var h = app.sheetHead('設定每月預算', 'MONTHLY BUDGET') + '<form class="sh-scroll fm" id="bgForm" novalidate>';
    h += field('每月總預算', '<div class="in-money big"><i>' + esc(D.cur().sym) + '</i><input name="total" type="text" inputmode="decimal" value="' + (b.total || '') + '" placeholder="0" autocomplete="off"></div>', '填 0 就是不設總預算。' + U.ymLabel(app.ym, false) + '目前花了 ' + D.fmt(use.expense) + '。');
    h += '<div class="fd"><span class="fd-l">分類預算<i>（要管的才填）</i></span><div class="bg-cats">' + D.CATS.filter(function (c) { return c.type === 'expense'; }).map(function (c) {
      return '<label class="bg-cat">' + A.catMark(c.id, 18) + '<b>' + c.zh + '</b><span>本月 ' + D.num(used[c.id] || 0) + '</span><input name="c_' + c.id + '" type="text" inputmode="decimal" value="' + (b.cats[c.id] || '') + '" placeholder="—" aria-label="' + c.zh + '的每月預算" autocomplete="off"></label>';
    }).join('') + '</div></div></form><div class="sh-acts"><button class="btn" data-a="bg-save">儲存預算</button></div>';
    app.sheet(h, { label: '設定預算' });
  };
  LG.act('budget-edit', function () { S.budget(); });
  LG.act('bg-save', function () {
    var f = $('#bgForm'), cats = {}, sum = 0;
    D.CATS.forEach(function (c) { if (c.type !== 'expense') return; var v = num(f['c_' + c.id].value); if (v > 0) { cats[c.id] = v; sum += v; } });
    var total = num(f.total.value);
    D.setBudget({ total: total, cats: cats }); app.closeSheet(); LG.S.play('ok');
    app.toast(total > 0 && sum > total ? '已儲存。分類預算加起來比總預算多 ' + D.fmt(sum - total) + '。' : '預算已儲存。');
  });

  // =====================================================================
  //  消費標本
  // =====================================================================
  var spSt = null;
  S.specimen = function (id, preset) {
    var s = id ? D.specimenById(id) : null; preset = preset || {};
    spSt = { id: s ? s.id : null, cat: s ? s.cat : (D.CATBY[preset.cat] && D.CATBY[preset.cat].type === 'expense' ? preset.cat : 'shopping'), photo: s ? s.photo : preset.photo, tx: preset.tx, at: s ? s.at : (preset.at || Date.now()) };
    var h = app.sheetHead(s ? '編輯標本' : '收藏一件標本', s ? 'EDIT SPECIMEN' : 'NEW SPECIMEN') + '<form class="sh-scroll fm" id="spForm" novalidate>';
    h += '<div class="sp-top"><button type="button" class="sp-photo" data-a="sp-photo" id="spPhoto" aria-label="放一張照片">' + IC.photo + '<span>放一張照片</span></button><div class="sp-topr">';
    h += field('商品名稱', '<input name="name" type="text" maxlength="40" required value="' + esc(s ? s.name : (preset.name || '')) + '" placeholder="例如：白瓷陶杯" autocomplete="off">');
    h += field('入手價格', '<div class="in-money"><i>' + esc(D.cur().sym) + '</i><input name="price" type="text" inputmode="decimal" value="' + (s ? s.price : (preset.price || '')) + '" placeholder="0" autocomplete="off"></div>');
    h += '</div></div>';
    h += '<div class="fd"><span class="fd-l">收進哪一份檔案</span><div class="chips wrap" id="spCats">' + D.CATS.filter(function (c) { return c.type === 'expense'; }).map(function (c) { return '<button type="button" class="chip' + (c.id === spSt.cat ? ' on' : '') + '" data-a="sp-cat" data-v="' + c.id + '" aria-pressed="' + (c.id === spSt.cat) + '">' + c.zh + '</button>'; }).join('') + '</div></div>';
    h += field('入手日期', '<input name="date" type="date" value="' + D.ymdOf(spSt.at) + '">');
    h += field('文字日記', '<textarea name="note" rows="4" maxlength="600" placeholder="為什麼買它、那天的天氣、用起來的感覺…">' + esc(s ? s.note : '') + '</textarea>', '', true);
    h += '</form><div class="sh-acts"><button class="btn" data-a="sp-save">' + (s ? '儲存標本' : '收進標本室') + '</button>' + (s ? '<button class="btn-ghost danger" data-a="sp-del">刪除標本</button>' : '') + '</div>';
    app.sheet(h, { label: s ? '編輯標本' : '新增標本', mount: paintSpPhoto });
  };
  function paintSpPhoto() { var b = $('#spPhoto'); if (!b || !spSt.photo) return; D.getPhoto(spSt.photo).then(function (src) { if (src && document.contains(b)) { b.classList.add('has'); b.innerHTML = '<img src="' + src + '" alt=""><span>換一張</span>'; } }); }
  LG.act('spec-new', function (el) { S.specimen(null, { cat: el.getAttribute('data-cat') }); });
  LG.act('spec-edit', function (el) { S.specimen(el.getAttribute('data-id')); });
  LG.act('sp-cat', function (el) { spSt.cat = el.getAttribute('data-v'); $$('#spCats .chip').forEach(function (b) { var on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); });
  LG.act('sp-photo', function () { pickFile('image/*', function (f) { D.addPhotoFile(f).then(function (id) { spSt.photo = id; paintSpPhoto(); }).catch(function (e) { app.toast((e && e.message) || '這張照片讀不進來，換一張試試。'); }); }); });
  LG.act('sp-save', function () {
    var f = $('#spForm'), name = f.name.value.trim(); if (!name) { f.name.focus(); app.toast('寫下它的名字。'); return; }
    var dt = f.date.value ? new Date(f.date.value + 'T12:00').getTime() : spSt.at, o = { cat: spSt.cat, name: name, price: num(f.price.value), note: f.note.value, at: dt, photo: spSt.photo || null, tx: spSt.tx };
    if (spSt.id) { D.updateSpecimen(spSt.id, o); app.toast('標本已更新。'); } else { var s = D.addSpecimen(o); app.toast('已收進「' + D.CATBY[s.cat].zh + '」檔案，編號 ' + D.pad(s.no, 3) + '。'); }
    app.closeSheet(); LG.S.play('stamp');
  });
  LG.act('sp-del', function (el) { var s = D.specimenById(spSt.id); app.confirm2(el, '再按一次，刪除「' + s.name + '」', function () { D.delSpecimen(s.id); app.closeSheet(); app.toast('已刪除「' + s.name + '」。'); }); });

  // =====================================================================
  //  搜尋篩選
  // =====================================================================
  S.filter = function () {
    var f = app.filter || {}, h = app.sheetHead('篩選票根', 'FILTER') + '<form class="sh-scroll fm" id="flForm" novalidate>';
    h += '<div class="fd"><span class="fd-l">類型</span><div class="chips wrap" id="flType">' + [['all', '全部'], ['expense', '支出'], ['income', '收入'], ['transfer', '轉帳'], ['saving', '儲蓄']].map(function (t) { return '<button type="button" class="chip' + ((f.type || 'all') === t[0] ? ' on' : '') + '" data-a="fl-set" data-k="type" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>';
    h += field('分類', '<select name="cat"><option value="">全部分類</option>' + D.CATS.map(function (c) { return '<option value="' + c.id + '"' + (f.cat === c.id ? ' selected' : '') + '>' + c.zh + '</option>'; }).join('') + '</select>');
    h += field('帳戶', '<select name="account"><option value="">全部帳戶</option>' + D.S.accounts.map(function (a) { return '<option value="' + a.id + '"' + (f.account === a.id ? ' selected' : '') + '>' + esc(a.name) + (a.archived ? '（已封存）' : '') + '</option>'; }).join('') + '</select>');
    h += '<div class="fd"><span class="fd-l">期間</span><div class="chips wrap" id="flRange">' + [['month', '只看這個月'], ['all', '全部月份']].map(function (t) { return '<button type="button" class="chip' + ((f.range || 'month') === t[0] ? ' on' : '') + '" data-a="fl-set" data-k="range" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div></div>';
    h += '<div class="fd two"><label><span class="fd-l">金額最少</span><input name="min" type="text" inputmode="decimal" value="' + esc(f.min || '') + '" placeholder="不限" autocomplete="off"></label><label><span class="fd-l">金額最多</span><input name="max" type="text" inputmode="decimal" value="' + esc(f.max || '') + '" placeholder="不限" autocomplete="off"></label></div>';
    h += '</form><div class="sh-acts"><button class="btn" data-a="fl-apply">套用篩選</button><button class="btn-ghost" data-a="fl-clear">清除全部條件</button></div>';
    app.flTmp = { type: f.type || 'all', range: f.range || 'month' };
    app.sheet(h, { label: '篩選票根' });
  };
  LG.act('filter', function () { S.filter(); });
  LG.act('fl-set', function (el) { var k = el.getAttribute('data-k'); app.flTmp[k] = el.getAttribute('data-v'); $$('#' + (k === 'type' ? 'flType' : 'flRange') + ' .chip').forEach(function (b) { b.classList.toggle('on', b === el); }); });
  LG.act('fl-apply', function () { var f = $('#flForm'); app.filter = { q: (app.filter || {}).q || '', type: app.flTmp.type, range: app.flTmp.range, cat: f.cat.value, account: f.account.value, min: f.min.value.trim(), max: f.max.value.trim() }; app.closeSheet(); app.refresh('filter'); });
  LG.act('fl-clear', function () { app.filter = { q: (app.filter || {}).q || '' }; app.closeSheet(); app.refresh('filter'); });

  // =====================================================================
  //  設定：主題、幣別、聲音、開場、示範資料、匯出匯入
  // =====================================================================
  function themeArt(t) {
    if (t === 'astral') return '<svg viewBox="0 0 96 64" aria-hidden="true"><rect width="96" height="64" fill="#070A19"/><circle cx="48" cy="32" r="24" fill="none" stroke="#C3BEF0" stroke-width=".7"/><circle cx="48" cy="32" r="18" fill="none" stroke="#6F7399" stroke-width=".5" stroke-dasharray="1 2"/><path d="M48 8v6M48 50v6M24 32h6M66 32h6" stroke="#C3BEF0" stroke-width=".8"/><path d="M48 20l8 12-8 12-8-12z" fill="#8F8BD0" fill-opacity=".5" stroke="#E9EAF8" stroke-width=".6"/><path d="M40 32h16M48 20v24" stroke="#E9EAF8" stroke-width=".4"/></svg>';
    if (t === 'porcelain') return '<svg viewBox="0 0 96 64" aria-hidden="true"><rect width="96" height="64" fill="#EEF2F6"/><ellipse cx="48" cy="34" rx="30" ry="20" fill="#FAFCFD" stroke="#8795A6" stroke-width="2"/><ellipse cx="48" cy="34" rx="25" ry="15.5" fill="none" stroke="#B9C6D4" stroke-width=".5"/><path d="M48 12c-5-5-13-4-12 1s9 3 12 0c3 3 11 4 12 0s-7-6-12-1z" fill="#8FB2D0" stroke="#55708F" stroke-width=".5"/><path d="M34 34q14 8 28 0" fill="none" stroke="#7FA6C8" stroke-width=".8"/></svg>';
    return '<svg viewBox="0 0 96 64" aria-hidden="true"><rect width="96" height="64" fill="#F3EFE5"/><circle cx="50" cy="32" r="22" fill="none" stroke="#1F3FBF" stroke-width=".6"/><path d="M46 12l26 34-44-4z" fill="none" stroke="#1F3FBF" stroke-width=".9"/><path d="M10 32h14M76 32h12M50 4v8" stroke="#1F3FBF" stroke-width=".5"/><circle cx="50" cy="32" r="6" fill="#F3EFE5" stroke="#1F3FBF" stroke-width=".9"/><circle cx="50" cy="32" r="1.6" fill="#1F3FBF"/><circle cx="72" cy="46" r="2.2" fill="#B4452C"/></svg>';
  }
  S.settings = function (section) {
    var s = D.S.settings, demo = D.hasDemo(), nTx = D.S.tx.length, nDemo = D.S.tx.filter(function (t) { return t.demo; }).length;
    var h = app.sheetHead('設定', 'SETTINGS') + '<div class="sh-scroll st">';
    h += '<section class="st-sec"><h3>主題</h3><div class="st-themes">' + ['fragments', 'astral', 'porcelain'].map(function (t) { var T = app.THEMES[t]; return '<button class="st-theme' + (s.theme === t ? ' on' : '') + '" data-a="set-theme" data-v="' + t + '" aria-pressed="' + (s.theme === t) + '">' + themeArt(t) + '<i>' + T.no + '</i><b>' + T.zh + '</b><span>' + T.en + '</span></button>'; }).join('') + '</div><p class="st-note">' + app.THEMES[s.theme].note + '。三套主題的入口、頁面、轉場和聲音都不一樣，資料是同一份。</p></section>';
    h += '<section class="st-sec"><h3>幣別</h3><div class="chips wrap">' + D.CURRENCIES.map(function (c) { return '<button class="chip' + (s.currency === c.code ? ' on' : '') + '" data-a="set-cur" data-v="' + c.code + '" aria-pressed="' + (s.currency === c.code) + '">' + c.zh + ' ' + c.sym + '</button>'; }).join('') + '</div><p class="st-note">只換顯示的符號，不會換算金額。</p></section>';
    h += '<section class="st-sec"><h3>聲音與動畫</h3><div class="st-row"><span>操作音效</span><button class="sw' + (s.sound !== false ? ' on' : '') + '" role="switch" aria-checked="' + (s.sound !== false) + '" data-a="set-toggle" data-v="sound" aria-label="操作音效"><i></i></button></div><div class="st-row"><span>每次進來播放開場</span><button class="sw' + (s.intro !== false ? ' on' : '') + '" role="switch" aria-checked="' + (s.intro !== false) + '" data-a="set-toggle" data-v="intro" aria-label="每次進來播放開場"><i></i></button></div><button class="btn-line" data-a="intro-replay">現在看一次開場「花與數字的序章」</button></section>';
    h += '<section class="st-sec" id="stData"><h3>示範資料</h3>' + (demo ? '<p class="st-note">目前有 ' + nDemo + ' 筆示範交易（每一筆都標著「示範資料」）。清除後，你自己記的帳會留下。</p><button class="btn-line danger" data-a="demo-clear">清除示範資料</button>' : '<p class="st-note">載入四個月的示範收支、帳戶、願望與標本，看看每個畫面有資料時的樣子。之後可以一鍵清掉。</p><button class="btn-line" data-a="demo-load">載入示範資料</button>') + '</section>';
    h += '<section class="st-sec"><h3>匯出與匯入</h3><p class="st-note">資料只存在這台裝置的瀏覽器裡（共 ' + nTx + ' 筆交易）。換手機或清瀏覽器資料之前，先匯出一份。</p><div class="st-grid"><button class="btn-line" data-a="exp-json">匯出 JSON 備份</button><button class="btn-line" data-a="exp-csv">匯出 CSV 交易表</button><button class="btn-line" data-a="imp-json">匯入 JSON 備份</button><button class="btn-line" data-a="imp-csv">匯入 CSV 交易表</button></div><p class="st-note">CSV 的第一列是欄位名稱：日期、時間、類型、分類、帳戶、轉入帳戶、金額、商品名稱、備註（至少要有日期和金額）。</p></section>';
    h += '<section class="st-sec st-about"><h3>關於</h3><div class="st-colo">' + A.foilMark(58) + '<p><b>歲序簿 LEDGER OF DAYS</b>花卉、器物、印章與紋理都是為這本簿子畫的 SVG；換主題時整組換材質。</p></div><button class="btn-line" data-a="atelier">打開素材索引</button></section>';
    h += '<section class="st-sec"><h3>清空</h3><button class="btn-ghost danger" data-a="wipe">清空全部資料</button></section>';
    h += '</div>';
    app.sheet(h, { label: '設定', cls: 'sh-tall', mount: function (box) { if (section === 'data') { var el = $('#stData', box); if (el) setTimeout(function () { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); }, 380); } } });
  };
  LG.act('settings', function (el) { S.settings(el && el.getAttribute('data-v')); });
  LG.act('set-theme', function (el) { var t = el.getAttribute('data-v'); if (t === D.S.settings.theme) return; app.closeSheet(true); app.setTheme(t, el); });
  LG.act('set-cur', function (el) { D.setSetting('currency', el.getAttribute('data-v')); app.refresh('currency'); S.settings(); });
  LG.act('set-toggle', function (el) { var k = el.getAttribute('data-v'), v = !(D.S.settings[k] !== false); D.setSetting(k, v); el.classList.toggle('on', v); el.setAttribute('aria-checked', v); if (k === 'sound' && v) LG.S.play('ok'); });
  LG.act('intro-replay', function () { app.replayIntro(); });
  LG.act('demo-load', function (el) {
    if (el) el.disabled = true;
    D.loadDemo().then(function () { app.closeSheet(true); app.ym = app.initialYm(); app.day = app.ym === D.ymOf(Date.now()) ? new Date().getDate() : D.daysIn(app.ym); app.refresh('demo'); LG.S.play('ok'); app.toast(app.ym === D.ymOf(Date.now()) ? '示範資料已載入。每一筆都標著「示範資料」。' : '示範資料已載入。這個月才剛開始，先帶你看資料完整的 ' + D.ymParts(app.ym).m + ' 月。'); });
  });
  LG.act('demo-clear', function (el) { app.confirm2(el, '再按一次，清除全部示範資料', function () { D.clearDemo().then(function () { app.closeSheet(true); app.ym = D.ymOf(Date.now()); app.refresh('demo'); app.toast('示範資料已清除。'); }); }); });
  LG.act('wipe', function (el) { app.confirm2(el, '再按一次：全部資料都會刪掉，無法復原', function () { D.wipe().then(function () { app.closeSheet(true); app.ym = D.ymOf(Date.now()); app.refresh('wipe'); app.toast('全部資料已清空。'); }); }); });
  function stamp() { var d = new Date(); return d.getFullYear() + D.pad(d.getMonth() + 1) + D.pad(d.getDate()); }
  LG.act('exp-json', function () { D.exportJSON().then(function (txt) { app.lastExport = { name: 'ledger-of-days-' + stamp() + '.json', text: txt }; app.toast(download(app.lastExport.name, txt, 'application/json') ? '已匯出 JSON 備份。' : '這個瀏覽器不能下載檔案。'); }); });
  LG.act('exp-csv', function (el) { var list = el && el.getAttribute('data-v') === 'view' && app.viewList ? app.viewList : null, txt = D.exportCSV(list); app.lastExport = { name: 'ledger-of-days-' + stamp() + '.csv', text: txt }; app.toast(download(app.lastExport.name, txt, 'text/csv;charset=utf-8') ? '已匯出 ' + (list || D.S.tx).length + ' 筆交易（CSV）。' : '這個瀏覽器不能下載檔案。'); });
  LG.act('imp-csv', function () { pickFile('.csv,text/csv', function (f) { f.text().then(S.importCSVText); }); });
  S.importCSVText = function (txt) { return D.importCSV(txt).then(function (r) { app.closeSheet(true); app.refresh('import'); app.toast(r.added ? '已匯入 ' + r.added + ' 筆' + (r.dups ? '，' + r.dups + ' 筆已經有了所以沒重複加' : '') + (r.skipped ? '，略過 ' + r.skipped + ' 筆。' + (r.errors[0] || '') : '。') : (r.dups ? '這 ' + r.dups + ' 筆都已經在帳上，沒有重複匯入。' : r.errors[0] || '沒有可以匯入的資料。')); return r; }); };
  LG.act('imp-json', function () { pickFile('.json,application/json', function (f) { f.text().then(function (txt) { S.importJSONAsk(txt); }); }); });
  S.importJSONAsk = function (txt) {
    var o; try { o = JSON.parse(txt); } catch (e) { o = null; }
    if (!o || o.app !== 'warmth-ledger' || !Array.isArray(o.tx)) { app.toast('這個檔案不是歲序簿匯出的備份。'); return; }
    app.impTxt = txt;
    var h = app.sheetHead('匯入這份備份', 'IMPORT') + '<div class="sh-scroll"><p class="sh-note">檔案裡有 ' + o.tx.length + ' 筆交易、' + (o.accounts || []).length + ' 個帳戶、' + (o.goals || []).length + ' 個願望、' + (o.specimens || []).length + ' 件標本' + (o.exportedAt ? '，匯出於 ' + String(o.exportedAt).slice(0, 10) : '') + '。</p></div><div class="sh-acts"><button class="btn" data-a="imp-do" data-v="merge">合併到現有資料</button><button class="btn-ghost danger" data-a="imp-do" data-v="replace">取代現有資料</button></div>';
    app.sheet(h, { label: '匯入備份' });
  };
  LG.act('imp-do', function (el) {
    var mode = el.getAttribute('data-v'), run = function () { D.importJSON(app.impTxt, mode).then(function (r) { app.closeSheet(true); app.ym = app.initialYm(); app.refresh('import'); app.toast('已匯入 ' + r.added + ' 筆紀錄' + (r.skipped ? '，' + r.skipped + ' 筆原本就有。' : '。')); }).catch(function (e) { app.toast(e.message || '匯入失敗。'); }); };
    if (mode === 'replace') app.confirm2(el, '再按一次：現有資料會被取代', run); else run();
  });
})();
