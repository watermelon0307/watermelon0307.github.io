/* 歲序簿 MONEY JOURNAL — 功能頁（三套主題共用內容與物件，頁首的框與版面由主題決定）
 *   tickets 生活票根（滑動翻閱、點擊展開、長按編輯、搜尋篩選）   flow 收支音樂盒（轉發條換月份、統計圖表）
 *   savings 願望標本（玻璃花房、存入後生長、花卉圖鑑）           calendar 時間刻度（懷錶、月曆、每日明細）
 *   report 月末來信（解緞帶、展信）                              vault 資產晶體（旋轉晶體看餘額／資訊／歷史）
 *   collection 消費標本室（分類檔案、標本）                      budget 預算軌道
 */
(function () {
  'use strict';
  var LG = window.LG, D = LG.D, A = LG.A, app = LG.app, U = LG.ui, esc = U.esc, money = U.money, IC = U.IC, f = A.util.f, clamp = A.util.clamp;
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function tool(a, label, ic, extra) { return '<button class="pg-tool" data-a="' + a + '" aria-label="' + label + '"' + (extra || '') + '>' + ic + '</button>'; }
  function fab(extra) { return '<button class="lg-fab" data-a="add"' + (extra || '') + ' aria-label="記一筆"><span class="fab-ic">' + IC.plus + '</span><b>記一筆</b></button>'; }
  function empty(art, title, body, btn) { return '<div class="lg-empty">' + (art || '') + '<h2>' + title + '</h2><p>' + body + '</p>' + (btn || '') + '</div>'; }
  function sec(zh, en, right) { return '<div class="sec-h"><h2>' + zh + '</h2>' + (U.theme() === 'fragments' ? '' : '<span>' + en + '</span>') + (right || '') + '</div>'; }
  function txRow(t, showDate) {
    var c = D.CATBY[t.cat], a = D.accountById(t.account), to = t.toAccount ? D.accountById(t.toAccount) : null, g = t.goal ? D.goalById(t.goal) : null, d = new Date(t.at);
    var title = c ? c.zh : D.TYPE_ZH[t.type], sub = t.item || t.note || (to ? (a ? a.name : '') + ' → ' + to.name : g ? g.name : (a ? a.name : ''));
    var sign = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
    return '<button class="tx-row ' + t.type + '" data-a="tx" data-id="' + t.id + '" data-lp="tx-edit"><span class="tr-t">' + (showDate ? (d.getMonth() + 1) + '/' + d.getDate() : D.pad(d.getHours()) + ':' + D.pad(d.getMinutes())) + '</span>' + A.catMark(c ? t.cat : t.type, 20) + '<span class="tr-b"><b>' + esc(title) + '</b><i>' + esc(sub) + '</i></span><span class="tr-a">' + sign + D.num(t.amount) + '</span></button>';
  }
  function daysOf(ym) { var m = D.month(ym), n = D.daysIn(ym), out = [], i; for (i = 1; i <= n; i++) { var k = ym + '-' + D.pad(i); out.push(m.days[k] ? m.days[k].expense : 0); } return out; }
  function todayIn(ym) { var now = D.ymOf(Date.now()); return ym === now ? new Date().getDate() : ym < now ? 0 : -1; }
  function pinsOf(ym) { var d = daysOf(ym), mx = Math.max.apply(null, d.concat([1])); return d.map(function (v) { return v ? 1 + Math.min(2, Math.floor(v / mx * 2.99)) : 0; }); }
  LG.calc = { daysOf: daysOf, todayIn: todayIn, pinsOf: pinsOf };

  // =====================================================================
  //  01 生活票根
  // =====================================================================
  function tkRange(fl) { return fl.range || (fl.q ? 'all' : 'month'); }
  function tkQuery() {
    var fl = app.filter || {}, range = tkRange(fl), r = D.monthRange(app.ym);
    var list = D.search({ q: fl.q, type: fl.type, cat: fl.cat, account: fl.account, min: fl.min, max: fl.max, from: range === 'month' ? r[0] : 0, to: range === 'month' ? r[1] : 0 });
    app.viewList = list; return list;
  }
  function tkActive() { var fl = app.filter || {}, out = []; if (fl.type && fl.type !== 'all') out.push(D.TYPE_ZH[fl.type]); if (fl.cat) out.push(D.CATBY[fl.cat].zh); if (fl.account && D.accountById(fl.account)) out.push(D.accountById(fl.account).name); if (fl.min) out.push('≥ ' + fl.min); if (fl.max) out.push('≤ ' + fl.max); if (fl.range === 'all') out.push('全部月份'); return out; }
  function tkResults() {
    var list = tkQuery(), fl = app.filter || {}, inc = 0, exp = 0, h = '', act = tkActive();
    list.forEach(function (t) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; });
    h += '<div class="tk-sum"><b>' + list.length + '</b><span>張</span><i></i><span>支出</span>' + money(exp) + '<i></i><span>收入</span>' + money(inc) + '</div>';
    if (act.length || fl.q) h += '<div class="tk-act"><span>條件：' + esc((fl.q ? ['「' + fl.q + '」'] : []).concat(act).concat(fl.q && tkRange(fl) === 'all' ? ['全部月份'] : []).join('、')) + '</span><button data-a="tk-clear">清除條件</button></div>';
    if (!list.length) {
      if (!D.S.tx.length) return h + empty(A.ticketBlank(200), '還沒有票根', '每記一筆收支，這裡就多一張有編號、植物線稿和印章的票根。', '<button class="btn" data-a="add">記第一筆</button>');
      return h + empty('', (fl.q || act.length) ? '找不到符合的票根' : U.ymLabel(app.ym, false) + '沒有紀錄', (fl.q || act.length) ? '換個關鍵字，或把條件放寬一點。' : '換一個月份看看，或現在記一筆。', (fl.q || act.length) ? '<button class="btn-line" data-a="tk-clear">清除條件</button>' : '<button class="btn" data-a="add">記一筆</button>');
    }
    var deck = list.slice(0, 14);
    h += '<div class="tk-deck" id="tkDeck" aria-label="票根，左右滑動翻閱">' + deck.map(function (t, i) { return '<button class="tk-card" style="--r:' + ((i % 3) - 1) * .7 + 'deg" data-a="tx" data-id="' + t.id + '" data-lp="tx-edit">' + A.ticket(t, { rough: false }) + '</button>'; }).join('') + (list.length > deck.length ? '<div class="tk-more">其餘 ' + (list.length - deck.length) + ' 張<br>在下面的清單</div>' : '') + '</div><p class="tk-hint">左右滑動翻閱　點一下展開　長按直接編輯</p>';
    var by = {}, keys = [];
    list.slice(0, 400).forEach(function (t) { var k = D.ymdOf(t.at); if (!by[k]) { by[k] = []; keys.push(k); } by[k].push(t); });
    keys.forEach(function (k) {
      var d = new Date(by[k][0].at), s = 0; by[k].forEach(function (t) { if (t.type === 'expense') s += t.amount; });
      h += '<div class="tk-day"><div class="tk-dh"><b>' + (d.getMonth() + 1) + '.' + D.pad(d.getDate()) + '</b><span>週' + A.WEEK_ZH[d.getDay()] + '</span><i></i><em>' + (s ? '−' + D.num(s) : '') + '</em></div>' + by[k].map(function (t) { return txRow(t); }).join('') + '</div>';
    });
    if (list.length > 400) h += '<p class="tk-hint">只列出最近 400 張。用搜尋或篩選縮小範圍。</p>';
    return h;
  }
  LG.page('tickets', {
    render: function () {
      var fl = app.filter || {}, n = tkActive().length;
      var h = app.frame({ no: '01', en: 'ARCHIVE', zh: '生活票根', tools: tool('tk-search', '搜尋票根', IC.search) + tool('filter', '篩選' + (n ? '（已套用 ' + n + ' 個條件）' : ''), IC.filter, n ? ' data-n="' + n + '"' : '') });
      h += '<div class="pg-body">' + app.demoTag();
      h += '<div class="tk-search" id="tkSearch"' + (app.searchOpen || fl.q ? '' : ' hidden') + '>' + IC.search + '<input id="tkQ" type="search" placeholder="搜尋備註、商品、分類、帳戶、金額、編號" aria-label="搜尋票根" value="' + esc(fl.q || '') + '" enterkeyhint="search"><button data-a="tk-search" aria-label="關閉搜尋">' + IC.close + '</button></div>';
      h += (tkRange(fl) === 'month' ? app.monthBar() : '') + '<div id="tkRes">' + tkResults() + '</div></div>' + fab();
      return h;
    },
    mount: function (el, p, o) {
      var q = $('#tkQ', el), t = 0, res = $('#tkRes', el), raf = 0;
      // 立體翻閱：離中間越遠的票根越往後轉
      function tilt() {
        raf = 0; var deck = $('#tkDeck', el); if (!deck || app.REDUCE) return;
        // 用版面座標算（不看變形後的外框，不然轉過的票根會回頭影響自己的角度）
        var W = deck.clientWidth, c = deck.scrollLeft + W / 2, x0 = deck.offsetLeft;
        $$('.tk-card', deck).forEach(function (cd) { var d = Math.max(-1.2, Math.min(1.2, (cd.offsetLeft - x0 + cd.offsetWidth / 2 - c) / W)); cd.style.setProperty('--ry', f(-d * 26) + 'deg'); cd.style.setProperty('--tz', f(-Math.abs(d) * 40) + 'px'); });
      }
      if (res) res.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(tilt); }, true);
      tilt();
      if (q) q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { app.filter = app.filter || {}; app.filter.q = q.value; var mb = $('.lg-month', el); if (mb) mb.hidden = tkRange(app.filter) !== 'month'; res.innerHTML = tkResults(); tilt(); }, 140); });
      if (app.searchOpen && q && !(o && o.refresh)) setTimeout(function () { try { q.focus(); } catch (e) { /* 略過 */ } }, 420);
      if (o && o.why === 'month') { var d = $('#tkDeck', el); if (d) d.classList.add('deal'); }
    }
  });
  LG.act('tk-search', function () { app.searchOpen = !app.searchOpen; if (!app.searchOpen && app.filter) app.filter.q = ''; app.refresh('search'); var q = $('#tkQ'); if (app.searchOpen && q) try { q.focus(); } catch (e) { /* 略過 */ } });
  LG.act('tk-clear', function () { app.filter = {}; app.searchOpen = false; app.refresh('filter'); });
  LG.act('tk-of', function (el) { app.filter = { cat: el.getAttribute('data-cat') || '', account: el.getAttribute('data-acct') || '', range: el.getAttribute('data-range') || 'month' }; app.go('tickets', {}, { from: el }); });

  // =====================================================================
  //  02 收支音樂盒
  // =====================================================================
  function lineChart(tr) {
    var W = 350, H = 150, L = 34, R = 10, T = 14, B = 26, mx = 1, i, n = tr.length;
    tr.forEach(function (m) { mx = Math.max(mx, m.income, m.expense); });
    var nice = Math.pow(10, Math.floor(Math.log10(mx))), top = Math.ceil(mx / nice) * nice; if (top / nice > 5 && top / nice % 2) top += nice;
    function X(i) { return L + (W - L - R) * (n === 1 ? .5 : i / (n - 1)); } function Y(v) { return T + (H - T - B) * (1 - v / top); }
    var h = '<svg class="lg-chart draw" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="近 ' + n + ' 個月收支趨勢：' + tr.map(function (m) { return D.ymParts(m.ym).m + ' 月收入 ' + D.num(m.income) + ' 支出 ' + D.num(m.expense); }).join('；') + '">';
    for (i = 0; i <= 4; i++) { var y = Y(top * i / 4); h += '<path class="ln3' + (i ? ' dash' : '') + '" d="M' + L + ' ' + f(y) + 'H' + (W - R) + '"/><text class="t-mono ch-ax" x="' + (L - 5) + '" y="' + f(y + 2) + '" text-anchor="end" font-size="6">' + (top * i / 4 >= 1000 ? f(top * i / 4000) + 'k' : Math.round(top * i / 4)) + '</text>'; }
    ['income', 'expense'].forEach(function (k, s) {
      var d = '', pts = '';
      tr.forEach(function (m, i) { d += (i ? 'L' : 'M') + f(X(i)) + ' ' + f(Y(m[k])); pts += '<circle class="ch-pt ' + k + '" style="--i:' + i + '" cx="' + f(X(i)) + '" cy="' + f(Y(m[k])) + '" r="2.4"/>'; });
      h += '<path class="ch-line ' + k + ' dr" pathLength="1" style="--i:' + (s * 14) + '" d="' + d + '"/>' + pts;
    });
    tr.forEach(function (m, i) { var p = D.ymParts(m.ym), cur = m.ym === app.ym; h += '<text class="t-mono ch-ax' + (cur ? ' on' : '') + '" x="' + f(X(i)) + '" y="' + (H - 9) + '" text-anchor="middle" font-size="6.6">' + D.pad(p.m) + '</text>' + (cur ? '<path class="ln ch-cur" d="M' + f(X(i)) + ' ' + T + 'V' + (H - B) + '"/>' : ''); });
    return h + '</svg><div class="ch-leg"><span class="income"><i></i>收入</span><span class="expense"><i></i>支出</span></div>';
  }
  function flowStats() {
    var m = D.month(app.ym), prev = D.month(D.ymShift(app.ym, -1)), tab = app.flowTab === 'income' ? 'income' : 'expense', cats = tab === 'income' ? m.incCats : m.expCats, tot = tab === 'income' ? m.income : m.expense, h = '';
    h += '<div class="fl-bal"><div><span>結餘 BALANCE</span>' + money(m.net, { sign: true, cls: 'big' }) + '</div><div><span>儲蓄率</span><b>' + (m.income > 0 && m.net >= 0 ? U.pct((m.income - m.expense) / m.income) : m.net < 0 ? '入不敷出' : '—') + '</b></div><div><span>筆數</span><b>' + m.count + '</b></div></div>';
    h += sec('分類排行', 'RANKING', '<div class="seg" data-wk-capsule="lg-flow" data-wk-capsule-on="#lgroot[data-theme=fragments] .on"><button data-a="fl-tab" data-v="expense" class="' + (tab === 'expense' ? 'on' : '') + '" aria-pressed="' + (tab === 'expense') + '">支出</button><button data-a="fl-tab" data-v="income" class="' + (tab === 'income' ? 'on' : '') + '" aria-pressed="' + (tab === 'income') + '">收入</button></div>');
    if (!cats.length) h += '<p class="lg-none">' + U.ymLabel(app.ym, false) + '還沒有' + (tab === 'income' ? '收入' : '支出') + '紀錄。</p>';
    else h += '<div class="rk">' + cats.map(function (c, i) { var C = D.CATBY[c.id] || { zh: c.id, en: '' }, p = tot ? c.sum / tot : 0; return '<button class="rk-row" data-a="tk-of" data-cat="' + c.id + '" aria-label="' + C.zh + ' ' + D.fmt(c.sum) + '，看這個分類的票根"><span class="rk-n">' + D.pad(i + 1) + '</span>' + A.catMark(c.id, 20) + '<span class="rk-b"><b>' + C.zh + '</b><i>' + c.n + ' 筆</i></span><span class="rk-p">' + U.pct(p) + '</span><span class="rk-a">' + D.num(c.sum) + '</span><svg class="rk-bar" viewBox="0 0 300 4" preserveAspectRatio="none" aria-hidden="true"><path class="ln3" d="M0 2H300"/><path class="rk-fill grow" style="--i:' + i + '" pathLength="1" d="M0 2H' + f(Math.max(2, p * 300)) + '"/></svg></button>'; }).join('') + '</div>';
    h += sec('收支趨勢', 'SIX MONTHS') + '<div class="ch-box">' + lineChart(D.trend(6, app.ym)) + '</div>';
    h += sec('和上個月比', 'VS. ' + A.MONTH_EN[D.ymParts(D.ymShift(app.ym, -1)).m - 1]);
    if (!prev.count && !m.count) h += '<p class="lg-none">兩個月都沒有紀錄，還沒有東西可以比。</p>';
    else {
      var dx = m.expense - prev.expense;
      h += '<p class="cmp-line">支出 ' + D.fmt(m.expense) + '，' + (prev.expense ? (dx === 0 ? '和上個月一樣。' : '比上個月' + (dx > 0 ? '多' : '少') + ' ' + D.fmt(Math.abs(dx)) + '（' + U.pct(Math.abs(dx) / prev.expense) + '）。') : '上個月沒有支出紀錄。') + '</p>';
      var ids = {}, pm = {}; m.expCats.forEach(function (c) { ids[c.id] = c.sum; }); prev.expCats.forEach(function (c) { pm[c.id] = c.sum; if (ids[c.id] == null) ids[c.id] = 0; });
      var rows = Object.keys(ids).map(function (k) { return { id: k, a: ids[k], b: pm[k] || 0 }; }).sort(function (x, y) { return Math.max(y.a, y.b) - Math.max(x.a, x.b); }).slice(0, 5), mx = 1;
      rows.forEach(function (r) { mx = Math.max(mx, r.a, r.b); });
      h += '<div class="cmp">' + rows.map(function (r, i) { var C = D.CATBY[r.id], d = r.a - r.b; return '<div class="cmp-row"><b>' + C.zh + '</b><svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true"><path class="cmp-a grow" style="--i:' + i + '" pathLength="1" d="M0 4H' + f(Math.max(1, r.a / mx * 200)) + '"/><path class="cmp-b grow" style="--i:' + i + '" pathLength="1" d="M0 10H' + f(Math.max(1, r.b / mx * 200)) + '"/></svg><span class="' + (d > 0 ? 'up' : d < 0 ? 'down' : '') + '">' + (d === 0 ? '持平' : (d > 0 ? '多 ' : '少 ') + D.num(Math.abs(d))) + '</span></div>'; }).join('') + '<div class="ch-leg"><span class="cur"><i></i>這個月</span><span class="prev"><i></i>上個月</span></div></div>';
    }
    return h;
  }
  LG.page('flow', {
    render: function () {
      var m = D.month(app.ym);
      var h = app.frame({ no: '02', en: 'CASH FLOW', zh: '收支音樂盒' }) + '<div class="pg-body">' + app.demoTag();
      h += '<div class="fl-hero" data-lp="loupe:musicbox">' + A.musicBox({ ym: app.ym, income: m.income, expense: m.expense, pins: pinsOf(app.ym) }) + '</div>';
      h += '<p class="fl-hint"><i></i>轉動右邊的發條切換月份，長按盒子看標註</p>' + app.monthBar();
      h += '<div id="flStats">' + flowStats() + '</div></div>';
      return h;
    },
    mount: function (el, p, o) {
      LG.mbBind(el, this);
      if (o && o.why === 'month') { var box = $('.lg-musicbox', el); if (box) box.classList.add('winding'); LG.S.melody(pinsOf(app.ym)); }
    },
    /** 發條還在轉的時候換月份：只換盒子上的字與下面的統計，不重畫整個盒子（不然拖曳會斷） */
    update: function (el, p, why) {
      if (why !== 'wind' && !(this.drag && why === 'month')) return false;
      LG.mbPatch(el);
      var mb = $('.lg-month', el); if (mb) mb.outerHTML = app.monthBar();
      $('#flStats', el).innerHTML = flowStats();
      return true;
    }
  });
  /** 音樂盒的發條：拖著轉，每轉過一格換一個月（順時針往後、逆時針往前），放手後彈一小段這個月的旋律 */
  LG.mbBind = function (el, page) {
    var key = $('[data-part="key"]', el), spin = $('.mb-keyspin', el), box = $('.lg-musicbox', el), stepAcc = 0, total = 0; if (!key) return;
    page.drag = false;
    app.dial(key, {
      center: function () { return $('.mb-keyrot', el); },
      start: function () { page.drag = true; stepAcc = 0; total = 0; },
      move: function (d) {
        total += d; stepAcc += d; spin.style.transform = 'rotate(' + f(total) + 'deg)';
        if (Math.abs(stepAcc) >= 70) { var dir = stepAcc > 0 ? 1 : -1; stepAcc = 0; var before = app.ym; app.setMonth(D.ymShift(app.ym, dir), 'wind'); if (before === app.ym) LG.S.play('warn'); else { box.classList.remove('winding'); void box.getBoundingClientRect(); box.classList.add('winding'); } }
        else if (Math.abs(d) > 2) LG.S.play('wind');
      },
      end: function () { page.drag = false; spin.style.transition = 'transform .6s cubic-bezier(.3,1.4,.5,1)'; spin.style.transform = 'rotate(0deg)'; setTimeout(function () { spin.style.transition = ''; }, 620); LG.S.melody(pinsOf(app.ym)); }
    });
    key.addEventListener('click', function (e) { e.stopPropagation(); });
    key.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); app.setMonth(D.ymShift(app.ym, 1), 'wind'); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); app.setMonth(D.ymShift(app.ym, -1), 'wind'); } });
  };
  /** 只換音樂盒上的字、月份和音筒的針 */
  LG.mbPatch = function (el) {
    var m = D.month(app.ym), pp = D.ymParts(app.ym), amts = $$('.mb-amt', el);
    if (amts[0]) amts[0].textContent = (m.income ? '+' : '') + D.num(m.income); if (amts[1]) amts[1].textContent = (m.expense ? '−' : '') + D.num(m.expense);
    var mo = $('.mb-month', el); if (mo) mo.textContent = A.roman(pp.m);
    var pins = pinsOf(app.ym), n = pins.length, g = $('.mb-pins', el), i, s = '';
    for (i = 0; i < n; i++) if (pins[i]) s += '<circle class="inkl" cx="' + f(120 + i * (108 / Math.max(1, n - 1))) + '" cy="' + f(98 - pins[i] * 5.4) + '" r="1.05"/>';
    if (g) g.innerHTML = s;
    var key = $('[data-part="key"]', el); if (key) key.setAttribute('aria-valuetext', pp.y + ' 年 ' + pp.m + ' 月');
  };
  LG.act('fl-tab', function (el) { app.flowTab = el.getAttribute('data-v'); var s = $('#flStats'); if (s) s.innerHTML = flowStats(); LG.S.play('tick'); });
  LG.loupe('musicbox', function () {
    var m = D.month(app.ym), p = D.ymParts(app.ym);
    return { svg: A.musicBox({ ym: app.ym, income: m.income, expense: m.expense, pins: pinsOf(app.ym) }), ar: 360 / 250, w: 300, title: '收支音樂盒', en: 'CASH FLOW · MUSIC BOX', notes: [
      { x: .3, y: .36, k: '音筒上的針', v: '每天一根，越高花越多' }, { x: .8, y: .32, k: '月份', v: p.y + ' · ' + A.roman(p.m) },
      { x: .25, y: .73, k: '收入 INCOME', v: money(m.income) }, { x: .7, y: .73, k: '支出 EXPENSE', v: money(m.expense) }] };
  });

  // =====================================================================
  //  03 願望標本
  // =====================================================================
  function goalG(g) { return clamp(D.goalSaved(g.id) / g.target); }
  function activeGoals() { return D.S.goals.filter(function (g) { return !g.collected; }); }
  LG.page('savings', {
    render: function () {
      var goals = activeGoals(), col = D.S.goals.filter(function (g) { return g.collected; });
      var h = app.frame({ no: '03', en: 'SAVINGS', zh: '願望標本', tools: tool('goal-new', '種下一個新的願望', IC.plus) }) + '<div class="pg-body">' + app.demoTag();
      if (!D.S.goals.length) h += empty('<div class="sv-emp">' + A.glasshouse(null, 0, { w: 190 }) + '</div>', '花房還是空的', '種下一個想存錢完成的事。每存一筆，它就從種子長成花苞、枝葉、花瓣；存滿了，就收進花卉圖鑑。', '<button class="btn" data-a="goal-new">種下第一個願望</button>');
      else {
        var g = D.goalById(app.goalSel); if (!g || g.collected) g = goals[0] || null; app.goalSel = g ? g.id : null;
        if (g) {
          var saved = D.goalSaved(g.id), pg = goalG(g), F = D.FLBY[g.flower];
          if (goals.length > 1) h += '<div class="chips sv-tabs" role="tablist" data-wk-capsule="lg-goals" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + goals.map(function (x) { return '<button class="chip' + (x.id === g.id ? ' on' : '') + '" role="tab" aria-selected="' + (x.id === g.id) + '" data-a="goal-sel" data-id="' + x.id + '">' + esc(x.name) + '</button>'; }).join('') + '</div>';
          h += '<div class="sv-hero"><div class="sv-house" data-lp="loupe:glasshouse" id="svHouse">' + A.glasshouse(g, app.growFrom && app.growFrom.goal === g.id ? app.growFrom.from : pg) + '</div>';
          h += '<div class="sv-info"><span class="sv-sp">SPECIMEN N° ' + D.pad(F.no) + '</span><h2>' + esc(g.name) + '</h2><span class="sv-fl">' + F.zh + ' · ' + F.en + '</span><div class="sv-pct"><b id="svPct">' + Math.round(pg * 100) + '</b><i>%</i></div><span class="sv-stage" id="svStage">花期：' + A.STAGES[A.stage(pg)] + '</span><div class="sv-amt">' + money(saved) + '<span>目標 ' + D.fmt(g.target) + '</span></div>' + (g.demo ? '<span class="sv-demo">示範資料</span>' : '') + '</div></div>';
          h += '<div class="sv-acts">' + (g.done ? '<button class="btn" data-a="goal-collect" data-id="' + g.id + '">存滿了，收進花卉圖鑑</button>' : '<button class="btn" data-a="deposit" data-id="' + g.id + '">存入一筆</button>') + '<button class="btn-line" data-a="goal-edit" data-id="' + g.id + '">編輯</button></div>';
          var deps = D.goalDeposits(g.id).slice(0, 6);
          h += sec('存入紀錄', 'DEPOSITS', '<em class="sec-n">' + D.goalDeposits(g.id).length + ' 筆</em>');
          h += deps.length ? '<div class="sv-deps">' + deps.map(function (t) { return txRow(t, true); }).join('') + '</div>' : '<p class="lg-none">還沒有存入。存第一筆，種子就會發芽。</p>';
        } else h += '<p class="lg-none sv-all">每一個願望都存滿、收進圖鑑了。</p><div class="sv-acts"><button class="btn" data-a="goal-new">再種一個願望</button></div>';
        h += sec('花卉圖鑑', 'HERBARIUM', '<em class="sec-n">' + col.length + ' 株</em>') + '<div class="hb">' + D.FLOWERS.map(function (F) {
          var got = col.filter(function (x) { return x.flower === F.id; });
          return '<div class="hb-cell' + (got.length ? ' got' : '') + '">' + A.flower(F.id, { g: 1, cls: got.length ? '' : 'ghost' }) + (got.length ? '<svg class="hb-badge" viewBox="-31 -31 62 62" role="img" aria-label="已採集 ' + got.length + ' 株">' + A.badge('COLLECTED · 已採集', A.roman(got.length)) + '</svg>' : '') + '<span class="hb-no">N° ' + D.pad(F.no) + '</span><b>' + F.zh + '</b>' + (got.length ? got.map(function (x) { return '<button class="hb-goal" data-a="goal-edit" data-id="' + x.id + '">' + esc(x.name) + '<i>' + D.fmt(x.target) + '</i></button>'; }).join('') : '<i>尚未採集</i>') + '</div>';
        }).join('') + '</div>';
      }
      return h + '</div>';
    },
    mount: function (el) {
      var gf = app.growFrom; app.growFrom = null; if (!gf) return;
      var g = D.goalById(gf.goal), plant = $('.gh-plant', el); if (!g || !plant) return;
      var to = goalG(g), from = gf.from, pctEl = $('#svPct', el), stEl = $('#svStage', el);
      LG.S.play('grow');
      if (app.REDUCE) { plant.setAttribute('transform', A.ghTransform(to)); plant.innerHTML = A.flowerG(g.flower, { g: to }); return; }
      var t0 = performance.now(), dur = 1500 + Math.abs(to - from) * 1400;
      (function step(t) {
        var k = Math.min(1, (t - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, v = from + (to - from) * e;
        if (!document.contains(plant)) return;
        plant.setAttribute('transform', A.ghTransform(v)); plant.innerHTML = A.flowerG(g.flower, { g: Math.max(v, .0001) }); if (pctEl) pctEl.textContent = Math.round(v * 100); if (stEl) stEl.textContent = '花期：' + A.STAGES[A.stage(v)];
        if (k < 1) requestAnimationFrame(step); else { var hh = $('#svHouse', el); hh.classList.add('bloomed'); setTimeout(function () { hh.classList.remove('bloomed'); }, 1800); if (to >= 1) { app.toast('「' + g.name + '」存滿了，花開了。'); LG.S.play('stamp'); app.refresh('goal-done'); } else app.toast('已存入。現在是「' + A.STAGES[A.stage(to)] + '」。'); }
      })(t0);
    }
  });
  LG.act('goal-sel', function (el) { app.goalSel = el.getAttribute('data-id'); app.refresh('goal'); LG.S.play('tick'); });
  LG.act('goal-collect', function (el) { var g = D.goalById(el.getAttribute('data-id')); if (!g) return; var h = $('#svHouse'); if (h && !app.REDUCE) h.classList.add('press'); LG.S.play('stamp'); setTimeout(function () { D.updateGoal(g.id, { collected: true }); app.toast('「' + g.name + '」的' + D.FLBY[g.flower].zh + '已收進花卉圖鑑。'); }, app.REDUCE ? 0 : 620); });
  LG.loupe('glasshouse', function () {
    var g = D.goalById(app.goalSel); if (!g) return null; var pg = goalG(g), saved = D.goalSaved(g.id);
    return { svg: A.glasshouse(g, pg), ar: 300 / 380, w: 230, title: g.name, en: 'SAVINGS · ' + D.FLBY[g.flower].en, notes: [
      { x: .5, y: .3, k: '花期', v: A.STAGES[A.stage(pg)] + ' ' + Math.round(pg * 100) + '%', side: 'l' }, { x: .78, y: .45, k: '已存', v: money(saved), side: 'r' },
      { x: .5, y: .9, k: '目標', v: money(g.target), side: 'l' }, { x: .6, y: .84, k: '還差', v: money(Math.max(0, g.target - saved)), side: 'r' }] };
  });

  // =====================================================================
  //  04 時間刻度
  // =====================================================================
  function calDay() {
    var k = app.ym + '-' + D.pad(app.day), d = D.month(app.ym).days[k], dt = new Date(D.ymParts(app.ym).y, D.ymParts(app.ym).m - 1, app.day), list = d ? d.list : [];
    var h = '<div class="cal-dh"><b>' + D.ymParts(app.ym).m + ' 月 ' + app.day + ' 日</b><span>週' + A.WEEK_ZH[dt.getDay()] + '</span><i></i><em>' + (list.length ? list.length + ' 筆' : '') + '</em></div>';
    h += list.length ? list.map(function (t) { return txRow(t); }).join('') : '<p class="lg-none">這一天沒有紀錄。</p>';
    var at = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 12, 0).getTime(), isToday = D.ymdOf(Date.now()) === k;
    if (at <= Date.now() + 864e5) h += '<button class="btn-line cal-add" data-a="add"' + (isToday ? '' : ' data-at="' + at + '"') + '>在這一天記一筆</button>';
    return h;
  }
  function calRead() {
    var k = app.ym + '-' + D.pad(app.day), d = D.month(app.ym).days[k], p = D.ymParts(app.ym), dt = new Date(p.y, p.m - 1, app.day);
    return '<span class="cr-mo">' + A.MONTH_EN[p.m - 1] + ' ' + p.y + '</span><b class="cr-day">' + D.pad(app.day) + '</b><span class="cr-wk">週' + A.WEEK_ZH[dt.getDay()] + ' ' + A.WEEK_EN[dt.getDay()] + '</span><div class="cr-io"><span>支出</span>' + money(d ? d.expense : 0) + '</div><div class="cr-io"><span>收入</span>' + money(d ? d.income : 0) + '</div>';
  }
  function calGrid() {
    var p = D.ymParts(app.ym), n = D.daysIn(app.ym), first = new Date(p.y, p.m - 1, 1).getDay(), ws = 1, lead = (first - ws + 7) % 7, m = D.month(app.ym), today = todayIn(app.ym), mx = 1, i, h = '';
    Object.keys(m.days).forEach(function (k) { mx = Math.max(mx, m.days[k].expense); });
    for (i = 0; i < 7; i++) h += '<span class="cg-w">' + A.WEEK_ZH[(i + ws) % 7] + '</span>';
    for (i = 0; i < lead; i++) h += '<span class="cg-x"></span>';
    for (i = 1; i <= n; i++) {
      var d = m.days[app.ym + '-' + D.pad(i)], e = d ? d.expense : 0, inc = d ? d.income : 0, fut = today === -1 || (today > 0 && i > today);
      h += '<button class="cg-d' + (i === app.day ? ' sel' : '') + (i === today ? ' today' : '') + (fut ? ' fut' : '') + (d ? ' has' : '') + '" data-a="cal-day" data-v="' + i + '" style="--i:' + i + '" aria-label="' + p.m + ' 月 ' + i + ' 日' + (e ? '，支出 ' + D.num(e) : '') + (inc ? '，收入 ' + D.num(inc) : '') + '" aria-pressed="' + (i === app.day) + '"><b>' + i + '</b>' + (e ? '<i>' + D.short(e) + '</i>' : '<i></i>') + (e ? '<u style="--h:' + f(Math.max(.12, e / mx)) + '"></u>' : '') + (inc ? '<em></em>' : '') + '</button>';
    }
    return h;
  }
  function setDay(v, el) {
    var n = D.daysIn(app.ym);
    if (v < 1) { var pm = D.ymShift(app.ym, -1); app.day = D.daysIn(pm); app.ym = pm; LG.S.play('month', -1); app.refresh('month'); return false; }
    if (v > n) { if (app.ym >= D.ymOf(Date.now())) { LG.S.play('warn'); return true; } app.ym = D.ymShift(app.ym, 1); app.day = 1; LG.S.play('month', 1); app.refresh('month'); return false; }
    app.day = v; el = el || app.cur.el;
    var hand = $('.w-hand-d', el); if (hand) hand.style.transform = 'rotate(' + f((v - 1) * 360 / n) + 'deg)';
    $$('.w-days path', el).forEach(function (p, i) { var on = i + 1 === v; if (on !== p.classList.contains('w-sel')) { p.classList.toggle('w-sel', on); p.style.strokeWidth = on ? 1.8 : (LG.calc.daysOf(app.ym)[i] ? 1 : .5); } });
    var rd = $('#calRead', el); if (rd) rd.innerHTML = calRead();
    $$('.cg-d', el).forEach(function (b) { var on = +b.getAttribute('data-v') === v; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
    var dl = $('#calList', el); if (dl) dl.innerHTML = calDay();
    var cr = $('[data-part="crown"]', el); if (cr) cr.setAttribute('aria-valuetext', D.ymParts(app.ym).m + ' 月 ' + v + ' 日');
    LG.S.play('tick'); return true;
  }
  LG.page('calendar', {
    render: function () {
      var h = app.frame({ no: '04', en: 'CALENDAR', zh: '時間刻度' }) + '<div class="pg-body">' + app.demoTag();
      h += '<div class="cal-hero"><div class="cal-watch" data-lp="loupe:watch">' + A.pocketWatch({ ym: app.ym, day: app.day, days: daysOf(app.ym), today: todayIn(app.ym) }) + '</div><div class="cal-read" id="calRead" aria-live="polite">' + calRead() + '</div><div class="cal-step"><button data-a="cal-step" data-v="-1" aria-label="前一天">' + IC.prev + '</button><span>轉旋鈕<br>換日期</span><button data-a="cal-step" data-v="1" aria-label="後一天">' + IC.next + '</button></div></div>';
      h += app.monthBar() + '<div class="cal-grid" id="calGrid">' + calGrid() + '</div><div class="cal-list" id="calList">' + calDay() + '</div></div>';
      return h;
    },
    mount: function (el, p, o) {
      var crown = $('[data-part="crown"]', el), knurl = $('.w-knurl', el), acc = 0, shift = 0, live = true; if (!crown) return;
      app.dial(crown, {
        center: function () { return $('.lg-watch', el); },
        start: function () { acc = 0; live = true; },
        move: function (d, a, e) {
          if (!live) return;
          // 旋鈕在錶的正上方：左右撥動就是轉動
          acc += d; shift += d; if (knurl) knurl.style.transform = 'translateX(' + f(((shift * 1.2) % 3.5 + 3.5) % 3.5) + 'px)';
          if (Math.abs(acc) >= 9) { var dir = acc > 0 ? 1 : -1; acc = 0; if (setDay(app.day + dir, el) === false) live = false; }
        }
      });
      crown.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setDay(app.day + 1); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setDay(app.day - 1); } });
      if (o && o.why === 'month' && !app.REDUCE) { var dg = $('.w-days', el), gr = $('#calGrid', el), mg = $('.w-months', el); if (dg) dg.classList.add('spin'); if (mg) mg.classList.add('spin'); if (gr) gr.classList.add('shuffle'); }
    }
  });
  LG.act('cal-day', function (el) { setDay(+el.getAttribute('data-v')); });
  LG.act('cal-step', function (el) { setDay(app.day + (+el.getAttribute('data-v'))); });
  LG.loupe('watch', function () {
    var p = D.ymParts(app.ym), k = app.ym + '-' + D.pad(app.day), d = D.month(app.ym).days[k], m = D.month(app.ym);
    return { svg: A.pocketWatch({ ym: app.ym, day: app.day, days: daysOf(app.ym), today: todayIn(app.ym) }), ar: 300 / 350, w: 250, title: '時間刻度', en: 'CALENDAR · POCKET WATCH', notes: [
      { x: .5, y: .2, k: '旋鈕', v: '轉動切換日期', side: 'l' }, { x: .78, y: .36, k: '外圈', v: '月份 ' + A.roman(p.m), side: 'r' },
      { x: .3, y: .74, k: '日刻度', v: '長度＝當天支出', side: 'l' }, { x: .62, y: .68, k: p.m + ' 月 ' + app.day + ' 日', v: money(d ? d.expense : 0), side: 'r' }] };
  });

  // =====================================================================
  //  05 月末來信
  // =====================================================================
  function letterHtml(ym) {
    var r = D.report(ym), p = D.ymParts(ym), mo = A.MONTH_EN[p.m - 1], lines = [], h = '';
    if (r.freq) lines.push(['food', '最常出現的是「' + D.CATBY[r.freq.id].zh + '」，一共 ' + r.freq.n + ' 次。']);
    if (r.maxTx) { var dt = new Date(r.maxTx.at); lines.push(['shopping', '最大的一筆在 ' + (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日：「' + esc(r.maxTx.item || r.maxTx.note || D.CATBY[r.maxTx.cat].zh) + '」' + D.fmt(r.maxTx.amount) + '。']); }
    if (r.maxDay) lines.push(['other', '花最多的一天是 ' + (+r.maxDay.date.slice(5, 7)) + ' 月 ' + (+r.maxDay.date.slice(8)) + ' 日，那天用了 ' + D.fmt(r.maxDay.expense) + '。']);
    if (r.elapsed >= 7) lines.push(['salary', r.quietDays ? '有 ' + r.quietDays + ' 天一毛錢都沒花。' : '每一天都有花費，平均一天 ' + D.fmt(r.avgPerDay) + '。']);
    if (r.expense && r.elapsed >= 14 && r.weekendPct > 0) lines.push(['leisure', '週末的花費佔了 ' + U.pct(r.weekendPct) + '。']);
    if (r.delta != null && r.closed) lines.push(['invest', r.delta === 0 ? '支出和上個月一樣。' : '支出比上個月' + (r.delta > 0 ? '多了 ' : '少了 ') + U.pct(Math.abs(r.delta)) + '。']);
    if (r.budget.set) lines.push(['home', r.budget.over ? '預算超出了 ' + D.fmt(-r.budget.left) + '（用掉 ' + U.pct(r.budget.pct) + '）。' : '預算用掉 ' + U.pct(r.budget.pct) + '，還留著 ' + D.fmt(r.budget.left) + '。']);
    if (r.saving) lines.push(['saving', '為願望存下了 ' + D.fmt(r.saving) + '。']);
    if (r.specimens.length) lines.push(['gift', '收進標本室的有：' + r.specimens.map(function (s) { return '「' + esc(s.name) + '」'; }).join('、') + '。']);
    h += '<article class="letter" id="letter"><div class="lt-paper">' + A.cornerSet(U.theme() === 'fragments' ? 'crop' : 'orn') + '<span class="lt-emb" aria-hidden="true">' + A.blindMark(60, r.top[0] ? D.CATBY[r.top[0].id].flower : 'anemone') + '</span><span class="lt-no">LETTER N° ' + p.y + '-' + D.pad(p.m) + (r.closed ? '' : ' · DRAFT 草稿') + '</span>';
    h += '<p class="lt-hand">Dear ' + mo.charAt(0) + mo.slice(1).toLowerCase() + ',</p><p class="lt-to">給' + A.MONTH_ZH[p.m - 1] + '的你：</p>';
    h += '<p class="lt-body">' + (r.closed ? '這個月結束了。' : '這個月還沒結束，這是寫到今天（第 ' + r.elapsed + ' 天）的草稿。') + '你一共記下 ' + r.count + ' 筆，收入 ' + D.fmt(r.income) + '，支出 ' + D.fmt(r.expense) + '，' + (r.net >= 0 ? '留下 ' + D.fmt(r.net) : r.income > 0 ? '支出超過收入 ' + D.fmt(-r.net) : '這個月還沒記到收入') + (r.income > 0 && r.net >= 0 && r.elapsed >= 7 ? '（儲蓄率 ' + U.pct(r.rate) + '）' : '') + '。</p>';
    h += '<div class="lt-sum"><div><span>收入</span>' + money(r.income) + '</div><div><span>支出</span>' + money(r.expense) + '</div><div><span>結餘</span>' + money(r.net, { sign: true }) + '</div><div><span>日均支出</span>' + money(r.avgPerDay) + '</div></div>';
    h += '<h3>分類排行<span>RANKING</span></h3>';
    h += r.top.length ? '<div class="lt-rank">' + r.top.map(function (c, i) { return '<div class="lt-rr"><i>' + A.roman(i + 1) + '</i><b>' + D.CATBY[c.id].zh + '</b><svg viewBox="0 0 120 4" preserveAspectRatio="none" aria-hidden="true"><path class="rk-fill grow" style="--i:' + (i + 4) + '" pathLength="1" d="M0 2H' + f(Math.max(2, c.pct * 120)) + '"/></svg><span>' + U.pct(c.pct) + '</span><em>' + D.num(c.sum) + '</em></div>'; }).join('') + '</div>' : '<p class="lt-body">這個月沒有支出。</p>';
    h += '<h3>生活紀錄<span>NOTES OF DAYS</span></h3><ul class="lt-notes">' + (lines.length ? lines.map(function (l) { return '<li>' + A.catMark(l[0], 15) + '<span>' + l[1] + '</span></li>'; }).join('') : '<li><span>這個月還沒有足夠的紀錄可以寫。</span></li>') + '</ul>';
    h += '<div class="lt-sign"><div><span class="lt-hand2">Yours, Ledger of Days</span><i>歲序簿　' + p.y + '.' + D.pad(p.m) + '.' + D.pad(r.closed ? r.days : r.elapsed) + '</i></div><svg viewBox="-30 -30 60 60" width="62" height="62" aria-hidden="true">' + A.waxSeal(A.sealFlower(), p.m * 13 + 5) + '</svg></div></div></article>';
    return h;
  }
  LG.page('report', {
    render: function () {
      var months = D.months(), now = D.ymOf(Date.now()), read = D.S.settings.read || {}, ym = app.ym, has = D.month(ym).count > 0, open = app.letterOpen === ym;
      var h = app.frame({ no: '05', en: 'MONTHLY REPORT', zh: '月末來信' }) + '<div class="pg-body">' + app.demoTag();
      if (!months.length) return h + empty('<div class="rp-emp">' + A.envelope({ ym: now, draft: true }, { w: 220 }) + '</div>', '還沒有信', '開始記帳之後，每個月結束會有一封信寄來：這個月的收支、分類排行，還有幾行生活紀錄。', '<button class="btn" data-a="add">記第一筆</button>') + '</div>';
      h += app.monthBar();
      if (!has) h += '<p class="lg-none rp-none">' + U.ymLabel(ym, false) + '沒有紀錄，所以沒有信。</p>';
      else {
        h += '<div class="rp-hero' + (open ? ' open' : '') + '"><button class="rp-env" data-a="letter-open" data-lp="loupe:envelope" aria-expanded="' + open + '" aria-label="' + U.ymLabel(ym) + '的來信，' + (open ? '已展開' : '點一下解開緞帶') + '">' + A.envelope({ ym: ym, open: open, draft: ym >= now }) + '</button>';
        h += '<div class="rp-cap"><b>' + A.MONTH_ZH[D.ymParts(ym).m - 1] + '的來信</b><span>' + (ym >= now ? '這個月還沒結束，信還在寫——可以先讀草稿' : read[ym] ? '已經讀過' : '還沒拆封') + '</span>' + (open ? '' : '<button class="btn" data-a="letter-open">解開緞帶，讀這封信</button>') + '</div></div>';
        h += '<div id="rpLetter">' + (open ? letterHtml(ym) : '') + '</div>';
      }
      var others = months.filter(function (m) { return m !== ym; }).slice(0, 12);
      if (others.length) h += sec('其他月份的信', 'ARCHIVE OF LETTERS') + '<div class="rp-list">' + others.map(function (m) { var mm = D.month(m), p = D.ymParts(m); return '<button class="rp-row" data-a="letter-month" data-v="' + m + '"><span class="rp-mo">' + A.roman(p.m) + '</span><span class="rp-b"><b>' + p.y + ' 年 ' + p.m + ' 月</b><i>支出 ' + D.fmt(mm.expense) + '　結餘 ' + D.fmt(mm.net, { sign: true }) + '</i></span><em>' + (m >= now ? '還在寫' : read[m] ? '已讀' : '未拆封') + '</em></button>'; }).join('') + '</div>';
      return h + '</div>';
    },
    mount: function (el, p, o) { if (app.letterOpen === app.ym && !(o && o.refresh)) { /* 已展開的信直接顯示 */ } }
  });
  LG.act('letter-month', function (el) { app.letterOpen = null; app.setMonth(el.getAttribute('data-v')); var b = $('.pg-body'); if (b) b.scrollTop = 0; });
  LG.act('letter-open', function () {
    var el = app.cur.el, env = $('.lg-envelope', el), hero = $('.rp-hero', el), box = $('#rpLetter', el); if (!env || app.letterOpen === app.ym) return;
    var ym = app.ym; app.letterOpen = ym;
    env.classList.add('is-open'); hero.classList.add('open'); LG.S.play('ribbon');
    var btn = $('.rp-cap .btn', el); if (btn) btn.remove();
    var read = D.S.settings.read || {}; if (ym < D.ymOf(Date.now()) && !read[ym]) { read[ym] = 1; D.setSetting('read', read); }
    setTimeout(function () {
      if (app.letterOpen !== ym || !document.contains(box)) return;
      box.innerHTML = letterHtml(ym); var lt = $('#letter', box); if (lt && !app.REDUCE) lt.classList.add('unfold'); LG.S.play('page');
      var body = $('.pg-body', el); if (body && lt) setTimeout(function () { try { body.scrollTo({ top: lt.offsetTop - 150, behavior: app.REDUCE ? 'auto' : 'smooth' }); } catch (e) { body.scrollTop = lt.offsetTop - 150; } }, 120);
      var cap = $('.rp-cap span', el); if (cap && ym < D.ymOf(Date.now())) cap.textContent = '已經讀過';
    }, app.REDUCE ? 0 : 1250);
  });
  LG.loupe('envelope', function () {
    var r = D.report(app.ym), p = D.ymParts(app.ym);
    return { svg: A.envelope({ ym: app.ym, draft: !r.closed }), ar: 320 / 240, w: 290, title: A.MONTH_ZH[p.m - 1] + '的來信', en: 'MONTHLY REPORT', notes: [
      { x: .5, y: .62, k: '火漆', v: r.closed ? '月底封緘' : '還沒封口', side: 'l' }, { x: .8, y: .38, k: '郵戳', v: p.y + '.' + D.pad(p.m), side: 'r' },
      { x: .3, y: .78, k: '緞帶', v: '點一下解開', side: 'l' }, { x: .7, y: .85, k: '信裡', v: r.count + ' 筆紀錄', side: 'r' }] };
  });

  // =====================================================================
  //  06 資產晶體
  // =====================================================================
  var FACETS = [['餘額', 'BALANCE'], ['帳戶資訊', 'PROFILE'], ['歷史交易', 'HISTORY']];
  function vaPanel(a, facet) {
    var h = '', mo = D.month(app.ym), inn = 0, out = 0;
    mo.list.forEach(function (t) { var v = t.amount; if (t.type === 'income' && t.account === a.id) inn += v; else if ((t.type === 'expense' || t.type === 'saving') && t.account === a.id) out += v; else if (t.type === 'transfer') { if (t.account === a.id) out += v; if (t.toAccount === a.id) inn += v; } });
    if (facet === 0) h += '<div class="va-bal"><span>' + esc(a.name) + ' 的餘額</span>' + money(D.balance(a.id), { cls: 'big' }) + '</div><div class="va-io"><div><span>' + D.ymParts(app.ym).m + ' 月流入</span>' + money(inn, { sign: true }) + '</div><div><span>' + D.ymParts(app.ym).m + ' 月流出</span>' + money(-out, { sign: true }) + '</div></div><div class="va-acts"><button class="btn" data-a="transfer" data-id="' + a.id + '">轉帳</button><button class="btn-line" data-a="add" data-acct="' + a.id + '">用這個帳戶記一筆</button></div>';
    else if (facet === 1) { var T = D.ACCTBY[a.type], d = new Date(a.created || Date.now()); h += '<dl class="td-rows"><div><dt>類型</dt><dd>' + T.zh + '　' + T.en + '</dd></div><div><dt>晶體切割</dt><dd>' + T.cutZh + '</dd></div><div><dt>建立</dt><dd>' + d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日</dd></div><div><dt>交易</dt><dd>' + D.accountTx(a.id).length + ' 筆</dd></div>' + (a.note ? '<div><dt>備註</dt><dd>' + esc(a.note) + '</dd></div>' : '') + (a.demo ? '<div><dt>來源</dt><dd>示範資料</dd></div>' : '') + '</dl><div class="va-acts"><button class="btn-line" data-a="acct-edit" data-id="' + a.id + '">編輯帳戶或調整餘額</button></div>'; }
    else { var list = D.accountTx(a.id).slice(0, 6); h += list.length ? '<div class="va-hist">' + list.map(function (t) { return txRow(t, true); }).join('') + '</div><div class="va-acts"><button class="btn-line" data-a="tk-of" data-acct="' + a.id + '" data-range="all">看這個帳戶的全部票根</button></div>' : '<p class="lg-none">這個帳戶還沒有交易。</p>'; }
    return h;
  }
  LG.page('vault', {
    render: function () {
      var live = D.liveAccounts(), all = D.S.accounts, bal = D.balances(), sum = 0; all.forEach(function (a) { sum += bal[a.id] || 0; });
      var h = app.frame({ no: '06', en: 'ASSET VAULT', zh: '資產晶體', tools: tool('acct-new', '新增帳戶', IC.plus) }) + '<div class="pg-body">' + app.demoTag();
      h += '<div class="va-net"><span>淨資產 NET WORTH</span>' + money(D.netWorth(), { cls: 'big' }) + '<i>帳戶合計 ' + D.fmt(sum) + (D.savedTotal() ? '　願望存款 ' + D.fmt(D.savedTotal()) : '') + '</i></div>';
      if (!all.length) return h + empty('<div class="va-emp">' + A.crystal('octa', { size: 110, yaw: 30 }) + '</div>', '還沒有帳戶', '現金、銀行、信用卡、電子支付、投資——每一種帳戶是一顆不同切割的晶體，轉動它可以看餘額、資訊和歷史交易。', '<button class="btn" data-a="acct-new">新增第一個帳戶</button>') + '</div>';
      var a = D.accountById(app.acctSel) || live[0] || all[0]; app.acctSel = a.id; var T = D.ACCTBY[a.type];
      h += '<div class="va-hero" id="vaHero" data-lp="loupe:crystal"><svg class="lg-crystal va-cr" id="vaCr" viewBox="-60 -70 120 140" role="img" aria-label="' + esc(a.name) + '的晶體，左右拖曳旋轉"></svg><div class="va-ring" aria-hidden="true"><svg viewBox="0 0 300 300"><circle class="ln3" cx="150" cy="150" r="140"/><circle class="ln3 dash" cx="150" cy="150" r="124"/><g id="vaTicks"></g></svg></div>';
      h += '<div class="va-tag"><span>' + T.en + ' · ' + T.cutZh + '</span><b>' + esc(a.name) + (a.archived ? '（已封存）' : '') + '</b></div></div>';
      h += '<div class="va-facets" role="tablist" aria-label="晶體的三個面" data-wk-capsule="lg-facets" data-wk-capsule-on="#lgroot[data-theme=fragments] .on">' + FACETS.map(function (fc, i) { return '<button role="tab" data-a="va-facet" data-v="' + i + '" id="vaF' + i + '"><b>' + fc[0] + '</b><span>' + fc[1] + '</span></button>'; }).join('') + '</div><p class="va-hint">左右拖曳晶體旋轉，轉到哪一面就看哪一面</p>';
      h += '<div class="va-panel" id="vaPanel" role="tabpanel"></div>';
      h += sec('全部帳戶', 'ALL CRYSTALS', '<em class="sec-n">' + all.length + ' 顆</em>') + '<div class="va-shelf">' + all.slice().sort(function (x, y) { return (x.archived ? 1 : 0) - (y.archived ? 1 : 0); }).map(function (x) { return '<button class="va-item' + (x.id === a.id ? ' on' : '') + (x.archived ? ' arch' : '') + '" data-a="va-sel" data-id="' + x.id + '" aria-pressed="' + (x.id === a.id) + '">' + A.crystal(D.ACCTBY[x.type].cut, { size: 46, yaw: 26, tone: x.type }) + '<b>' + esc(x.name) + '</b>' + money(bal[x.id], { bare: true }) + '</button>'; }).join('') + '<button class="va-item add" data-a="acct-new">' + IC.plus + '<b>新增帳戶</b></button></div>';
      return h + '</div>';
    },
    mount: function (el) {
      var cr = $('#vaCr', el), hero = $('#vaHero', el), a = D.accountById(app.acctSel), self = this; if (!cr || !a) return;
      var T = D.ACCTBY[a.type], yaw = app.vaYaw == null ? 20 : app.vaYaw, vel = 0, drag = false, lastX = 0, facet = -1, lastT = 0, moved = 0, tk = $('#vaTicks', el), s = '', i;
      for (i = 0; i < 72; i++) { var p1 = A.util.pol(150, 150, 140, i * 5), p2 = A.util.pol(150, 150, i % 6 ? 136 : 131, i * 5); s += '<path class="ln3" d="M' + f(p1[0]) + ' ' + f(p1[1]) + 'L' + f(p2[0]) + ' ' + f(p2[1]) + '"/>'; }
      if (tk) tk.innerHTML = s;
      function paint() {
        cr.innerHTML = A.crystalG(T.cut, yaw, 15, a.type, null, true);
        var ring = $('.va-ring svg', el); if (ring) ring.style.transform = 'rotate(' + f(yaw * .5) + 'deg)';
        var fc = Math.floor((((yaw + 60) % 360) + 360) % 360 / 120);
        if (fc !== facet) { facet = fc; app.vaFacet = fc; $$('.va-facets button', el).forEach(function (b, k) { b.classList.toggle('on', k === fc); b.setAttribute('aria-selected', k === fc); }); $('#vaPanel', el).innerHTML = vaPanel(a, fc); if (lastT) LG.S.play('crystal', fc); }
      }
      self.turnTo = function (fc) { var target = fc * 120, cur = ((yaw % 360) + 360) % 360, d = target - cur; if (d > 180) d -= 360; if (d < -180) d += 360; var from = yaw, t0 = performance.now(); vel = 0; (function st(t) { var k = Math.min(1, (t - t0) / (app.REDUCE ? 1 : 520)), e = 1 - Math.pow(1 - k, 3); yaw = from + d * e; paint(); if (k < 1 && self.alive) requestAnimationFrame(st); })(t0); };
      self.alive = true; paint(); lastT = 1;
      hero.addEventListener('pointerdown', function (e) { drag = true; lastX = e.clientX; moved = 0; vel = 0; try { hero.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } });
      hero.addEventListener('pointermove', function (e) { if (!drag) return; var dx = (e.clientX - lastX) / U.scale(); lastX = e.clientX; moved += Math.abs(dx); yaw += dx * .9; vel = dx * .9; paint(); });
      function up() { drag = false; app.vaYaw = yaw; }
      hero.addEventListener('pointerup', up); hero.addEventListener('pointercancel', up);
      hero.style.touchAction = 'pan-y';
      (function loop() {
        if (!self.alive || !document.contains(cr)) return;
        if (!drag) { if (Math.abs(vel) > .05) { yaw += vel; vel *= .94; paint(); app.vaYaw = yaw; } else if (!app.REDUCE && !app.sheetOpen() && !document.hidden) { yaw += .12; paint(); } }
        self.raf = requestAnimationFrame(loop);
      })();
    },
    unmount: function () { this.alive = false; cancelAnimationFrame(this.raf); }
  });
  LG.act('va-sel', function (el) { app.acctSel = el.getAttribute('data-id'); app.vaYaw = 20; app.refresh('acct'); var b = $('.pg-body'); if (b) try { b.scrollTo({ top: 0, behavior: app.REDUCE ? 'auto' : 'smooth' }); } catch (e) { b.scrollTop = 0; } LG.S.play('crystal', 1); });
  LG.act('va-facet', function (el) { var p = app.cur && app.cur.def; if (p && p.turnTo) p.turnTo(+el.getAttribute('data-v')); });
  LG.loupe('crystal', function () {
    var a = D.accountById(app.acctSel); if (!a) return null; var T = D.ACCTBY[a.type];
    return { svg: A.crystal(T.cut, { yaw: app.vaYaw == null ? 20 : app.vaYaw, tone: a.type, rich: true }), ar: 120 / 140, w: 220, title: a.name, en: 'ASSET VAULT · ' + T.en, notes: [
      { x: .5, y: .16, k: '切割', v: T.cutZh, side: 'l' }, { x: .72, y: .4, k: '餘額', v: money(D.balance(a.id)), side: 'r' },
      { x: .3, y: .7, k: '類型', v: T.zh, side: 'l' }, { x: .6, y: .86, k: '交易', v: D.accountTx(a.id).length + ' 筆', side: 'r' }] };
  });

  // =====================================================================
  //  07 消費標本室
  // =====================================================================
  LG.page('collection', {
    render: function (p) {
      var cats = D.CATS.filter(function (c) { return c.type === 'expense'; }), by = {};
      D.S.specimens.forEach(function (s) { (by[s.cat] = by[s.cat] || []).push(s); });
      if (p.cat && D.CATBY[p.cat]) {
        var c = D.CATBY[p.cat], list = (by[c.id] || []).slice().sort(function (a, b) { return b.at - a.at; }), sum = 0; list.forEach(function (s) { sum += s.price; });
        var h = app.frame({ no: '07', en: 'SPECIMEN N° ' + D.pad(c.no), zh: c.zh + '標本檔案', tools: tool('spec-new', '在這份檔案收藏一件標本', IC.plus, ' data-cat="' + c.id + '"') }) + '<div class="pg-body">';
        h += '<div class="cf-head"><div class="cf-fl">' + A.flower(c.flower, { g: 1 }) + '</div><div><span>' + c.en + ' · ' + D.FLBY[c.flower].en + '</span><b>' + list.length + ' 件標本</b><i>入手價合計 ' + D.fmt(sum) + '</i></div></div>';
        if (!list.length) h += empty('', '這份檔案還是空的', '把值得記住的「' + c.zh + '」收進來：一張照片、它的名字、入手價格，和一段日記。', '<button class="btn" data-a="spec-new" data-cat="' + c.id + '">收藏第一件</button>');
        else h += '<div class="cf-list">' + list.map(function (s, i) { var d = new Date(s.at); return '<button class="cf-plate' + (i % 2 ? ' r' : '') + '" data-a="spec-edit" data-id="' + s.id + '"><div class="cf-ph" data-photo="' + (s.photo || '') + '">' + (s.photo ? '' : A.bloom(c.flower, { w: 96 })) + '<i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></div><div class="cf-tx"><span class="cf-no">N° ' + D.pad(c.no) + '-' + D.pad(s.no || 0, 3) + (s.demo ? ' · 示範' : '') + '</span><b>' + esc(s.name) + '</b><div class="cf-pr">' + money(s.price) + '<i>' + d.getFullYear() + '.' + D.pad(d.getMonth() + 1) + '.' + D.pad(d.getDate()) + '</i></div>' + (s.note ? '<p>' + esc(s.note) + '</p>' : '') + '</div></button>'; }).join('') + '</div><div class="sv-acts"><button class="btn" data-a="spec-new" data-cat="' + c.id + '">再收藏一件</button></div>';
        var linked = {}; D.S.specimens.forEach(function (s) { if (s.tx) linked[s.tx] = 1; });
        var cand = D.S.tx.filter(function (t) { return t.type === 'expense' && t.cat === c.id && !linked[t.id]; }).slice(0, 6);
        if (cand.length) h += sec('還沒收藏的' + c.zh + '消費', 'RECENT') + '<div class="cf-cand">' + cand.map(function (t) { var d = new Date(t.at); return '<button class="tx-row expense cf-c" data-a="tx-spec" data-id="' + t.id + '" aria-label="把 ' + esc(t.item || t.note || c.zh) + ' ' + D.fmt(t.amount) + ' 收進標本室"><span class="tr-t">' + (d.getMonth() + 1) + '/' + d.getDate() + '</span>' + A.catMark(c.id, 20) + '<span class="tr-b"><b>' + esc(t.item || t.note || c.zh) + '</b><i>' + esc((D.accountById(t.account) || { name: '' }).name) + '</i></span><span class="tr-a">' + D.num(t.amount) + '</span><em>收藏</em></button>'; }).join('') + '</div>';
        return h + '</div>';
      }
      var h2 = app.frame({ no: '07', en: 'COLLECTION', zh: '消費標本室', tools: tool('spec-new', '收藏一件標本', IC.plus) }) + '<div class="pg-body">' + app.demoTag();
      h2 += '<p class="co-lead">每一個消費分類是一份有編號的標本檔案。把值得記住的東西收進來：照片、名字、入手價格、一段日記。<span>' + D.S.specimens.length + ' 件標本</span></p>';
      h2 += '<div class="co-grid">' + cats.map(function (c, i) { var l = by[c.id] || [], sum = 0; l.forEach(function (s) { sum += s.price; }); return '<button class="co-file' + (l.length ? ' has' : '') + '" style="--i:' + i + '" data-a="co-open" data-cat="' + c.id + '" data-lp="loupe:specimen">' + A.specimenFile({ cat: c.id, n: l.length, sum: sum }) + '</button>'; }).join('') + '</div>';
      return h2 + '</div>';
    },
    mount: function (el) {
      $$('.cf-ph[data-photo]', el).forEach(function (ph) { var id = ph.getAttribute('data-photo'); if (!id) return; D.getPhoto(id).then(function (src) { if (src && document.contains(ph)) ph.insertAdjacentHTML('afterbegin', '<img src="' + src + '" alt="">'); }); });
    }
  });
  LG.act('co-open', function (el) { app.go('collection', { cat: el.getAttribute('data-cat') }, { from: el }); });
  LG.loupe('specimen', function (el) {
    var c = D.CATBY[el.getAttribute('data-cat')], l = D.S.specimens.filter(function (s) { return s.cat === c.id; }), sum = 0; l.forEach(function (s) { sum += s.price; });
    return { svg: A.specimenFile({ cat: c.id, n: l.length, sum: sum }), ar: 160 / 200, w: 220, title: c.zh + '標本檔案', en: 'SPECIMEN FILE N° ' + D.pad(c.no), notes: [
      { x: .5, y: .1, k: '檔案編號', v: 'N° ' + D.pad(c.no), side: 'l' }, { x: .7, y: .4, k: '植物', v: D.FLBY[c.flower].zh, side: 'r' },
      { x: .2, y: .86, k: '收藏', v: l.length + ' 件', side: 'l' }, { x: .8, y: .88, k: '入手價合計', v: money(sum), side: 'r' }] };
  });

  // =====================================================================
  //  預算軌道
  // =====================================================================
  /** 預算盤：外圈 90 道刻度亮起的數量＝預算用掉的比例，三角標記是「今天該走到哪」 */
  A.budgetDial = function (b, o) {
    o = o || {}; var cx = 150, cy = 150, N = 90, lit = b.set ? Math.round(clamp(b.pct) * N) : 0, over = b.set && b.pct > 1 ? Math.round(clamp(b.pct - 1) * N) : 0, i, h = '';
    h += '<svg class="lg-bdial" viewBox="0 0 300 300" role="img" aria-label="' + (b.set ? '預算已用 ' + Math.round(b.pct * 100) + '%' : '還沒設定預算') + '"><circle class="ln2" cx="150" cy="150" r="142"/><circle class="ln3" cx="150" cy="150" r="104"/><circle class="ln3 dash" cx="150" cy="150" r="96"/>';
    for (i = 0; i < N; i++) { var a = i * 360 / N, on = i < lit, p1 = A.util.pol(cx, cy, 136, a), p2 = A.util.pol(cx, cy, 136 - (i % 9 === 0 ? 18 : on ? 15 : 10), a); h += '<path class="in-tk bd-tk' + (on ? ' on' : '') + (i < over ? ' over' : '') + '" style="--i:' + i + '" d="M' + f(p1[0]) + ' ' + f(p1[1]) + 'L' + f(p2[0]) + ' ' + f(p2[1]) + '"/>'; }
    if (b.set) { var pp = A.util.pol(cx, cy, 142, clamp(b.pace) * 360); h += '<path class="in-pace" d="M' + f(pp[0]) + ' ' + f(pp[1]) + 'l-4 -8h8z" transform="rotate(' + f(clamp(b.pace) * 360 + 180) + ' ' + f(pp[0]) + ' ' + f(pp[1]) + ')"/>'; }
    [0, 25, 50, 75].forEach(function (v) { var lp = A.util.pol(cx, cy, 110, v * 3.6); h += '<text class="t-mono in-pc" x="' + f(lp[0]) + '" y="' + f(lp[1] + 2.4) + '" text-anchor="middle" font-size="6.6">' + v + '</text>'; });
    return h + '</svg>';
  };
  LG.page('budget', {
    render: function () {
      var b = D.budgetUse(app.ym), now = D.ymOf(Date.now()) === app.ym;
      var h = app.frame({ no: '00', en: 'BUDGET ORBIT', zh: '預算軌道', tools: tool('budget-edit', '設定預算', IC.gear) }) + '<div class="pg-body">' + app.demoTag() + app.monthBar();
      h += '<div class="bd-hero" data-lp="loupe:budget">' + A.budgetDial(b) + '<div class="bd-core">' + (b.set ? '<span>已用 USED</span><b>' + Math.round(b.pct * 100) + '<i>%</i></b><em class="' + (b.over ? 'over' : '') + '">' + (b.over ? '超出 ' : '還剩 ') + D.fmt(Math.abs(b.left)) + '</em>' : '<span>BUDGET</span><b>—</b><em>還沒設定</em>') + '</div></div>';
      if (!b.set && !b.cats.length) h += empty('', '還沒設定預算', '設一個每月總額。之後首頁的軌道、刻度會跟著你實際花掉的比例走，三角標記是「今天該走到哪」。', '<button class="btn" data-a="budget-edit">設定每月預算</button>');
      else {
        var gap = b.pct - b.pace;
        if (!b.set) h += '<p class="bd-pace">還沒設每月總額，下面是你設的分類預算。<button class="sec-btn" data-a="budget-edit">補上總額</button></p>';
        if (b.set) h += '<div class="bd-facts"><div><span>總預算</span>' + money(b.total) + '</div><div><span>已用</span>' + money(b.used) + '</div><div><span>' + (now ? '每天還能花' : '這個月天數') + '</span>' + (now ? money(b.perDay) : '<b>' + b.days + '</b>') + '</div></div>';
        if (b.set && now) h += '<p class="bd-pace">今天是這個月的第 ' + b.day + ' 天（' + U.pct(b.pace) + '）。' + (Math.abs(gap) < .03 ? '花錢的速度和日子差不多。' : gap > 0 ? '花得比日子快 ' + U.pct(gap) + '，後面幾天要慢一點。' : '花得比日子慢 ' + U.pct(-gap) + '。') + '</p>';
        h += sec('分類預算', 'BY CATEGORY', '<button class="sec-btn" data-a="budget-edit">調整</button>');
        h += b.cats.length ? '<div class="bd-cats">' + b.cats.map(function (c, i) { var C = D.CATBY[c.id], ov = c.used > c.limit; return '<button class="bd-cat' + (ov ? ' over' : '') + '" data-a="tk-of" data-cat="' + c.id + '" aria-label="' + C.zh + '已用 ' + U.pct(c.pct) + '，看這個分類的票根">' + A.catMark(c.id, 20) + '<b>' + C.zh + '</b><span>' + D.num(c.used) + ' / ' + D.num(c.limit) + '</span><em>' + (ov ? '超出 ' + D.num(-c.left) : U.pct(c.pct)) + '</em><svg viewBox="0 0 300 8" preserveAspectRatio="none" aria-hidden="true"><path class="ln3" d="M0 4H300"/><path class="rk-fill grow' + (ov ? ' over' : '') + '" style="--i:' + i + '" pathLength="1" d="M0 4H' + f(Math.max(2, Math.min(1, c.pct) * 300)) + '"/>' + (now ? '<path class="bd-pk" d="M' + f(b.pace * 300) + ' 0V8"/>' : '') + '</svg></button>'; }).join('') + '</div>' : '<p class="lg-none">還沒有分類預算。按「調整」幫想控制的分類設一個上限。</p>';
      }
      return h + '</div>';
    },
    mount: function (el, p, o) { var d = $('.lg-bdial', el); if (d && !app.REDUCE) d.classList.add('sweep'); }
  });
  LG.loupe('budget', function () {
    var b = D.budgetUse(app.ym); if (!b.set) return null;
    return { svg: A.budgetDial(b), ar: 1, w: 250, title: '預算軌道', en: 'BUDGET ORBIT', notes: [
      { x: .5, y: .06, k: '刻度', v: '亮起的＝已用 ' + U.pct(b.pct), side: 'l' }, { x: .86, y: .4, k: '三角標記', v: '今天該到 ' + U.pct(b.pace), side: 'r' },
      { x: .2, y: .8, k: '總預算', v: money(b.total), side: 'l' }, { x: .8, y: .8, k: b.over ? '超出' : '還剩', v: money(Math.abs(b.left)), side: 'r' }] };
  });
})();
