/* 歲序簿 MONEY JOURNAL — 三套主題各自的入口（造型、構成、操作方式都不同；讀的是同一份資料）
 *
 *   03 生活標本 FRAGMENTS OF LIFE：不對稱的藝術紙版面。資產圖騰跟著收支改變構成，功能名稱排成作品索引，底部是文字與細線。
 *   01 星序金庫 ASTRAL VAULT：環形儀器。外圈刻度＝預算用掉的比例；轉動或點四個水晶節點（帳簿／統計／預算／儲蓄），
 *                              儀器轉到那個角度、放大節點、展開詳細頁。
 *   02 雪青物語 PORCELAIN DIARY：一整面可以操作的收藏櫃——浮雕框、音樂盒（發條可以直接轉）、懷錶、信封、票根、玻璃花房、晶體、標本、帳簿。
 */
(function () {
  'use strict';
  var LG = window.LG, D = LG.D, A = LG.A, app = LG.app, U = LG.ui, esc = U.esc, money = U.money, IC = U.IC, f = A.util.f, clamp = A.util.clamp;
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }

  function data() {
    var ym = app.ym, m = D.month(ym), b = D.budgetUse(ym), days = LG.calc.daysOf(ym), today = LG.calc.todayIn(ym), now = D.ymOf(Date.now());
    var top = m.expCats[0], rate = m.income > 0 ? clamp((m.income - m.expense) / m.income) : 0;
    var g = !m.count ? (D.S.tx.length ? .4 : .24) : .64 + .36 * rate;
    var goals = D.S.goals.filter(function (x) { return !x.collected; }), best = null;
    goals.forEach(function (x) { var p = clamp(D.goalSaved(x.id) / x.target); if (!best || p > best.p) best = { g: x, p: p }; });
    var unread = D.months().filter(function (k) { return k < now && !(D.S.settings.read || {})[k]; }).length;
    return {
      ym: ym, m: m, b: b, days: days, today: today, net: D.netWorth(), has: D.S.tx.length > 0, goals: goals, best: best, unread: unread, last: m.list[0] || D.S.tx.filter(function (t) { return t.at <= Date.now(); })[0] || null,
      totem: { ym: ym, income: m.income, expense: m.expense, saving: m.saving, budget: b, days: days, today: today > 0 ? today : 0, flower: top ? D.CATBY[top.id].flower : 'anemone', g: g, cats: b.cats.slice(0, 2).map(function (c) { return { zh: D.CATBY[c.id].zh, pct: c.pct }; }) }
    };
  }
  function emptyNote(cls) {
    return '<div class="hm-empty ' + (cls || '') + '"><p>還沒有任何紀錄。<br>記下第一筆收支，這裡就會開始生長。</p><div><button class="btn" data-a="add">記第一筆</button><button class="btn-text" data-a="demo-load">先載入示範資料看看</button></div></div>';
  }
  function entries(d) {
    var p = D.ymParts(app.ym);
    return [
      { no: '01', id: 'tickets', en: 'ARCHIVE', zh: '生活票根', v: d.m.count + ' 張' },
      { no: '02', id: 'flow', en: 'CASH FLOW', zh: '收支音樂盒', v: d.m.count ? (d.m.net > 0 ? '+' : '') + D.short(d.m.net) : '—' },
      { no: '03', id: 'savings', en: 'SAVINGS', zh: '願望標本', v: d.best ? Math.round(d.best.p * 100) + '%' : d.goals.length + ' 株' },
      { no: '04', id: 'calendar', en: 'CALENDAR', zh: '時間刻度', v: D.pad(p.m) + '.' + D.pad(app.day) },
      { no: '05', id: 'report', en: 'LETTER', zh: '月末來信', v: d.unread ? d.unread + ' 封未拆' : (D.months().length ? '已讀' : '—') },
      { no: '06', id: 'vault', en: 'VAULT', zh: '資產晶體', v: D.S.accounts.length + ' 顆' },
      { no: '07', id: 'collection', en: 'COLLECTION', zh: '消費標本室', v: D.S.specimens.length + ' 件' }
    ];
  }
  /** 首頁載入：線稿逐筆畫出來、文字錯落浮現；從別頁返回：散落的元素重新聚合 */
  function enter(el, o) {
    function go() {
      el.classList.add('in'); $$('.lg-totem, .lg-instrument', el).forEach(function (s) { s.classList.add('draw'); });
      if (o && o.gather && !app.REDUCE) {
        $$('[data-sc]', el).forEach(function (n, i) {
          var a = n.getAttribute('data-sc').split(','); if (!n.animate) return;
          n.animate([{ transform: 'translate(' + a[0] + 'px,' + a[1] + 'px) rotate(' + (a[2] || 0) + 'deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, delay: i * 34, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
        });
      }
    }
    if (o && o.intro) { var done = false, fn = function () { if (done) return; done = true; document.removeEventListener('lg:intro-end', fn); go(); }; document.addEventListener('lg:intro-end', fn); setTimeout(fn, 4600); } else go();
  }

  // =====================================================================
  //  03 生活標本
  // =====================================================================
  function fragments() {
    var d = data(), p = D.ymParts(app.ym), E = entries(d), h = '';
    h += '<div class="hf"><header class="hf-top"><button class="lg-back" data-a="exit" aria-label="返回主畫面">' + IC.back + '</button>' + app.monthBar('hf-mo') + '<button class="hf-set" data-a="settings" aria-label="設定：主題、幣別、匯出匯入">設定<i>SETTINGS</i></button></header>';
    h += '<div class="pg-body hf-body"><div class="hf-sheet">';
    h += '<div class="hf-title" data-sc="-46,-8,-2"><span class="t1" data-in>Money</span><span class="t2" data-in>Journal</span><span class="t3" data-in>The Art of Everyday Life.</span></div>';
    h += '<span class="hf-zh" data-sc="30,-30,4" data-in aria-hidden="true">歲序簿</span>';
    h += '<svg class="hf-marks" viewBox="0 0 390 520" aria-hidden="true">' + A.reg(24, 150, 5) + A.reg(366, 470, 5) + '<path class="ln3" d="M24 162V236M12 500H80"/>' + A.ruler(24, 172, 60, 12, true, 4) + '</svg>';
    h += '<button class="hf-totem" data-totem data-a="go:budget" data-lp="loupe:totem" data-sc="60,20,8" aria-label="資產圖騰：點一下看預算軌道，長按看標註">' + A.totem(d.totem) + '</button>';
    h += '<div class="hf-asset" data-sc="-50,24,0"><span class="hf-lab" data-in>「 淨資產 」<i>NET WORTH</i></span><b class="hf-net" id="hfNet" data-in>' + money(d.net) + '</b><div class="hf-io" data-in><span>收入<b>' + (d.m.income ? '+' : '') + D.num(d.m.income) + '</b></span><span>支出<b>' + (d.m.expense ? '−' : '') + D.num(d.m.expense) + '</b></span><span>結餘<b>' + D.fmt(d.m.net, { sign: true, bare: true }) + '</b></span></div></div>';
    h += '<nav class="hf-index" aria-label="作品索引">' + E.map(function (e, i) { return '<button class="hf-e e' + (i + 1) + '" data-a="go:' + e.id + '" data-sc="' + (i % 2 ? 40 : -40) + ',' + (10 + i * 6) + ',' + (i % 2 ? 3 : -3) + '" data-in style="--k:' + i + '"><i>' + e.no + '</i><span class="e-en">' + e.en + '</span><b>' + e.zh + '</b><em>' + esc(e.v) + '</em></button>'; }).join('') + '</nav>';
    if (!d.has) h += '<div class="hf-last hf-emp" data-in><p>還沒有紀錄。按「記一筆」開始，或</p><button class="btn-text" data-a="demo-load">先載入示範資料</button></div>';
    else h += '<div class="hf-last" data-sc="0,40,0" data-in><span class="hf-ll">最近一張 <i>LATEST TICKET</i></span>' + (d.last ? lastRow(d.last) : '') + app.demoTag() + '</div>';
    h += '</div></div>';
    h += '<nav class="hf-nav" aria-label="主要功能"><button data-a="go:tickets">票根<i>ARCHIVE</i></button><button data-a="go:calendar">刻度<i>CALENDAR</i></button><button class="hf-add" data-a="add" aria-label="記一筆"><span>' + IC.plus + '</span>記一筆<i>NEW ENTRY</i></button><button data-a="go:flow">流動<i>CASH FLOW</i></button><button data-a="go:vault">資產<i>VAULT</i></button></nav></div>';
    return h;
  }
  function lastRow(t) {
    var c = D.CATBY[t.cat], d = new Date(t.at), sign = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
    return '<button class="hf-lr" data-a="tx" data-id="' + t.id + '" data-lp="tx-edit"><span>N°' + (t.no || 0) + '</span><b>' + esc(c ? c.zh : D.TYPE_ZH[t.type]) + '</b><i>' + esc(t.item || t.note || U.dayLabel(t.at)) + '</i><em>' + sign + D.num(t.amount) + '</em><u>' + (d.getMonth() + 1) + '.' + D.pad(d.getDate()) + '</u></button>';
  }
  LG.loupe('totem', function () {
    var d = data(), b = d.b;
    return { svg: A.totem(d.totem), ar: 1, w: 270, title: '資產圖騰', en: 'ASSET TOTEM · ' + A.MONTH_EN[D.ymParts(app.ym).m - 1], notes: [
      { x: .5, y: .06, k: '外圈刻度', v: '每天一道，越長花越多', side: 'l' }, { x: .86, y: .34, k: '粗弧＝預算', v: b.set ? '已用 ' + U.pct(b.pct) : '還沒設定', side: 'r' },
      { x: .5, y: .5, k: '花開幾分', v: '這個月留下 ' + (d.m.income > 0 ? U.pct(clamp((d.m.income - d.m.expense) / d.m.income)) : '—'), side: 'l' }, { x: .72, y: .7, k: '三角形三點', v: '收入・支出・儲蓄', side: 'r' }] };
  });

  // =====================================================================
  //  01 星序金庫
  // =====================================================================
  var NODES = [{ id: 'tickets', zh: '帳簿', en: 'LEDGER' }, { id: 'flow', zh: '統計', en: 'STATS' }, { id: 'budget', zh: '預算', en: 'BUDGET' }, { id: 'savings', zh: '儲蓄', en: 'SAVINGS' }];
  function readout(k, d) {
    var n = NODES[k], l1 = '', l2 = '', p = D.ymParts(app.ym);
    if (n.id === 'tickets') { l1 = p.m + ' 月 <b>' + d.m.count + '</b> 張票根'; l2 = d.last ? '最近：' + esc((D.CATBY[d.last.cat] || { zh: D.TYPE_ZH[d.last.type] }).zh) + ' ' + D.fmt(d.last.amount) + '　' + U.dayLabel(d.last.at) : '還沒有紀錄'; }
    else if (n.id === 'flow') { var t = d.m.expCats[0]; l1 = '支出 <b>' + D.num(d.m.expense) + '</b>　收入 <b>' + D.num(d.m.income) + '</b>'; l2 = t ? '最大的分類：' + D.CATBY[t.id].zh + ' ' + U.pct(t.sum / d.m.expense) : p.m + ' 月還沒有支出'; }
    else if (n.id === 'budget') { l1 = d.b.set ? '已用 <b>' + Math.round(d.b.pct * 100) + '%</b>　' + (d.b.over ? '超出 ' : '還剩 ') + D.fmt(Math.abs(d.b.left)) : '還沒設定預算'; l2 = d.b.set ? (d.b.perDay ? '到月底每天還能花 ' + D.fmt(d.b.perDay) : '外圈亮起的刻度就是用掉的比例') : '設定之後，外圈的刻度會跟著亮起'; }
    else { l1 = '<b>' + d.goals.length + '</b> 個願望　已存 ' + D.fmt(D.savedTotal()); l2 = d.best ? '最接近完成：' + esc(d.best.g.name) + ' ' + Math.round(d.best.p * 100) + '%' : '還沒有願望'; }
    return '<span class="hr-en">' + n.en + ' · NODE ' + A.roman(k + 1) + '</span><h2>' + n.zh + '</h2><p>' + l1 + '</p><p class="hr-2">' + l2 + '</p><button class="btn" data-a="ha-open">展開' + n.zh + '</button>';
  }
  function astral() {
    var d = data(), p = D.ymParts(app.ym), k = app.haFocus || 0, h = '', id = 'ha' + Math.random().toString(36).slice(2, 6);
    h += '<div class="ha">' + A.dust(34, 9);
    h += '<header class="ha-top"><button class="lg-back" data-a="exit" aria-label="返回主畫面">' + IC.back + '</button><svg class="ha-arc" viewBox="0 0 270 60" aria-hidden="true"><path id="' + id + '" d="M10 54Q135 4 260 54" fill="none"/><path class="ln3" d="M2 58Q135 8 268 58"/><text class="ha-arct" data-in><textPath href="#' + id + '" startOffset="50%" text-anchor="middle">ASTRAL VAULT</textPath></text></svg><button class="ha-set" data-a="settings" aria-label="設定：主題、幣別、匯出匯入">' + IC.gear + '</button></header>';
    h += '<div class="pg-body ha-body"><div class="ha-sheet">';
    h += '<div class="ha-inst" id="haInst" data-totem data-no-press data-sc="0,-30,-40">' + A.instrument({ budget: d.b, cats: d.b.cats.slice(0, 3), nodes: NODES }) + '<div class="ha-core" data-lp="loupe:instrument"><span>淨資產 NET WORTH</span><b id="haNet">' + money(d.net) + '</b><i>' + p.y + ' · ' + A.MONTH_EN[p.m - 1] + '</i></div><span class="ha-ptr" aria-hidden="true"></span></div>';
    h += '<div class="ha-read" id="haRead" aria-live="polite" data-sc="0,30,0" data-in>' + readout(k, d) + '</div>';
    h += app.monthBar('ha-mo');
    if (!d.has) h += emptyNote('ha-emp');
    h += '<nav class="ha-rail" aria-label="其他功能" data-sc="0,40,0"><svg class="ha-const" viewBox="0 0 350 70" preserveAspectRatio="none" aria-hidden="true"><path class="ln3" d="M30 22L128 48L222 20L320 46"/></svg>' + [['calendar', '時間刻度', 'CALENDAR'], ['report', '月末來信', 'LETTER'], ['vault', '資產晶體', 'VAULT'], ['collection', '標本室', 'COLLECTION']].map(function (e, i) { return '<button class="ha-star s' + i + '" data-a="go:' + e[0] + '" data-in style="--k:' + i + '"><i></i><b>' + e[1] + '</b><span>' + e[2] + '</span></button>'; }).join('') + '</nav>';
    h += app.demoTag() + '</div></div>';
    h += '<div class="ha-dock"><button class="ha-add" data-a="add" aria-label="記一筆"><svg viewBox="0 0 44 50" aria-hidden="true"><path class="mt-silver" d="M6 8H38V21a4 4 0 0 0 0 8V42H6V29a4 4 0 0 0 0-8Z"/><path class="ln3" d="M16 8V42" style="stroke-dasharray:2 2.4"/><path class="ln2" d="M23 18H33M23 25H31M23 32H33"/></svg><b>記一筆</b><span>NEW ENTRY</span></button></div></div>';
    return h;
  }
  function astralMount(el) {
    var inst = $('#haInst', el), rotor = $('.in-rotor', el), R = -(app.haFocus || 0) * 90, busy = false, dragging = false, start = 0;
    if (!inst || !rotor) return;
    function set(v, anim) { R = v; rotor.style.transition = anim ? 'transform .5s cubic-bezier(.3,.9,.3,1)' : 'none'; rotor.style.setProperty('--rot', f(R) + 'deg'); $$('.in-node-up', el).forEach(function (n) { n.style.transition = rotor.style.transition; }); }
    function focusOf(v) { return ((Math.round(-v / 90) % 4) + 4) % 4; }
    function mark(k) { $$('.in-node', el).forEach(function (n, i) { n.classList.toggle('on', i === k); }); if (k !== app.haFocus) { app.haFocus = k; var rd = $('#haRead', el); if (rd) { rd.innerHTML = readout(k, data()); rd.classList.remove('swap'); void rd.offsetWidth; rd.classList.add('swap'); } LG.S.play('crystal', k); } }
    set(R, false); mark(focusOf(R)); app.haFocus = focusOf(R); $$('.in-node', el)[app.haFocus].classList.add('on');
    function turnTo(k, then) {
      var target = -k * 90, d = target - R; d = ((d + 180) % 360 + 360) % 360 - 180;
      set(R + d, !app.REDUCE); mark(k);
      if (then) setTimeout(then, app.REDUCE || Math.abs(d) < 1 ? 0 : 500);
    }
    function open(k) {
      if (busy) return; busy = true;
      turnTo(k, function () {
        inst.classList.add('zoom'); el.classList.add('zooming'); LG.S.play('page');
        setTimeout(function () { busy = false; var c = U.centerOf(inst); app.go(NODES[k].id, {}, { from: { x: c.x, y: c.t + c.h * .15 } }); }, app.REDUCE ? 0 : 380);
      });
    }
    app.haOpen = function () { open(app.haFocus || 0); };
    app.dial(inst, {
      start: function () { dragging = true; start = R; },
      move: function (d, acc) { if (busy) return; set(R + d, false); var k = focusOf(R); if (k !== app.haFocus) mark(k); },
      end: function (acc, moved, e) {
        dragging = false;
        if (moved > 6) { turnTo(focusOf(R)); return; }
        // 沒有拖動＝點擊：指標被儀器抓住了，所以自己找點到的是哪個節點
        var hit = e && document.elementFromPoint(e.clientX, e.clientY), nd = hit && hit.closest ? hit.closest('.in-node') : null;
        if (nd) open($$('.in-node', el).indexOf(nd));
      }
    });
    $$('.in-node', el).forEach(function (n, i) {
      n.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); } });
    });
    inst.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') turnTo(((app.haFocus || 0) + 1) % 4); else if (e.key === 'ArrowLeft') turnTo(((app.haFocus || 0) + 3) % 4); });
  }
  LG.act('ha-open', function () { if (app.haOpen) app.haOpen(); });
  LG.loupe('instrument', function () {
    var d = data(), b = d.b;
    return { svg: A.instrument({ budget: b, cats: b.cats.slice(0, 3), nodes: NODES }), ar: 1, w: 280, title: '環形儀器', en: 'ASTRAL VAULT · INSTRUMENT', notes: [
      { x: .5, y: .04, k: '外圈 120 道刻度', v: b.set ? '亮起＝預算已用 ' + U.pct(b.pct) : '設定預算後會亮起', side: 'l' }, { x: .86, y: .5, k: '水晶節點', v: '帳簿・統計・預算・儲蓄', side: 'r' },
      { x: .3, y: .6, k: '內弧', v: '分類預算的使用比例', side: 'l' }, { x: .6, y: .9, k: '三角標記', v: b.set ? '今天該走到 ' + U.pct(b.pace) : '—', side: 'r' }] };
  });

  // =====================================================================
  //  02 雪青物語
  // =====================================================================
  function porcelain() {
    var d = data(), p = D.ymParts(app.ym), now = D.ymOf(Date.now()), h = '', goal = d.best ? d.best.g : null, gp = d.best ? d.best.p : 0;
    var accts = D.liveAccounts().slice(0, 3), recent = D.month(app.ym).list.slice(0, 3);
    var read = (D.S.settings.read || {})[app.ym];
    h += '<div class="hp"><div class="hp-lace" aria-hidden="true">' + A.laceBand(390, 30) + '</div>';
    h += '<header class="hp-top"><button class="lg-back" data-a="exit" aria-label="返回主畫面">' + IC.back + '</button><div class="hp-title" data-in><em>Porcelain Diary</em><b>雪青物語 · 歲序簿</b></div><button class="hp-set" data-a="settings" aria-label="設定：主題、幣別、匯出匯入">' + IC.gear + '</button></header>';
    h += '<div class="pg-body hp-body">' + (d.has ? '' : emptyNote('hp-emp')) + '<div class="hp-cab">';
    // 浮雕框：淨資產
    h += '<div class="hp-cameo" data-totem data-sc="-60,-20,-6">' + A.cameo() + '<div class="hp-net"><span>淨資產 Net Worth</span><b id="hpNet">' + money(d.net) + '</b><i id="hpIo">' + (d.m.count ? p.m + ' 月　+' + D.num(d.m.income) + ' ／ −' + D.num(d.m.expense) : p.m + ' 月還沒有紀錄') + '</i></div></div>';
    h += '<svg class="hp-pearls" viewBox="0 0 150 120" aria-hidden="true" data-sc="40,-30,0">' + A.pearls(8, 8, 142, 14, 34, 16, 2.6) + A.pearls(40, 6, 146, 40, 52, 18, 2.2) + '</svg>';
    h += '<div class="hp-tag" data-sc="50,-10,6"><svg viewBox="0 0 74 150" aria-hidden="true"><path class="ln3" d="M37 0V22"/><path class="mt-ribbon" d="M10 22H64V132L37 118L10 132Z"/><path class="tx-silk" d="M10 22H64V132L37 118L10 132Z"/><path class="ln3" d="M14 26H60V124L37 112L14 124Z" style="stroke:rgba(255,255,255,.75)"/><circle class="mt-pearl" cx="37" cy="22" r="3.4"/></svg><b>' + A.roman(p.m) + '</b><span>' + A.MONTH_ZH[p.m - 1] + '</span><i>' + p.y + '</i><div class="hp-mo"><button data-a="month" data-v="-1" aria-label="上個月">' + IC.prev + '</button><button data-a="month" data-v="1" aria-label="下個月"' + (app.ym >= now ? ' disabled' : '') + '>' + IC.next + '</button></div></div>';
    // 音樂盒：發條可以直接轉
    h += '<div class="hp-ob hp-music" data-lp="loupe:musicbox" data-sc="0,30,0"><div class="hp-musicbox" data-a="go:flow" role="button" tabindex="0" aria-label="收支音樂盒：點盒身看統計，轉發條換月份">' + A.musicBox({ ym: app.ym, income: d.m.income, expense: d.m.expense, pins: LG.calc.pinsOf(app.ym) }) + '</div><span class="hp-cap c-music" data-in><em>Cash Flow</em><b>收支音樂盒</b><i>轉右邊的發條換月份</i></span></div>';
    h += '<svg class="hp-shelf" viewBox="0 0 390 14" aria-hidden="true"><rect class="mt-silver-h" x="14" y="3" width="362" height="5" rx="2.5"/><path class="ln3" d="M14 11H376"/></svg>';
    // 懷錶、信封
    h += '<button class="hp-ob hp-watch" data-a="go:calendar" data-lp="loupe:watch" data-sc="-70,10,-12" aria-label="時間刻度：月曆與每日明細"><svg class="hp-chain" viewBox="0 0 60 70" aria-hidden="true"><path class="ln2" d="M30 70C30 40 14 30 6 0" style="stroke-dasharray:3 2.4;stroke-width:1.6"/></svg>' + A.inert(A.pocketWatch({ ym: app.ym, day: app.day, days: d.days, today: d.today > 0 ? d.today : 0 })) + '</button><span class="hp-cap c-watch" data-in><em>Calendar</em><b>時間刻度</b><i>' + p.m + ' 月 ' + app.day + ' 日</i></span>';
    h += '<button class="hp-ob hp-env" data-a="go:report" data-lp="loupe:envelope" data-sc="70,10,10" aria-label="月末來信">' + A.envelope({ ym: app.ym, draft: app.ym >= now }) + '</button><span class="hp-cap c-env" data-in><em>Monthly Report</em><b>月末來信</b><i>' + (d.m.count ? (app.ym >= now ? '還在寫' : read ? '已讀' : '未拆封') : '還沒有信') + '</i></span>';
    // 票根、玻璃花房
    h += '<button class="hp-ob hp-tix" data-a="go:tickets" data-sc="-70,20,-8" aria-label="生活票根：' + d.m.count + ' 張">' + (recent.length ? recent.slice().reverse().map(function (t, i) { return '<span class="hp-tk t' + (recent.length - 1 - i) + '">' + A.ticket(t, { rough: false }) + '</span>'; }).join('') : '<span class="hp-tk t0">' + A.ticketBlank() + '</span>') + '</button><span class="hp-cap c-tix" data-in><em>Transactions</em><b>生活票根</b><i>' + d.m.count + ' 張</i></span>';
    h += '<button class="hp-ob hp-house" data-a="go:savings" data-sc="70,20,8" aria-label="願望標本' + (goal ? '：' + esc(goal.name) + ' ' + Math.round(gp * 100) + '%' : '') + '">' + A.glasshouse(goal, gp) + '</button><span class="hp-cap c-house" data-in><em>Savings</em><b>願望標本</b><i>' + (goal ? esc(goal.name) + ' ' + Math.round(gp * 100) + '%' : '還沒有願望') + '</i></span>';
    // 晶體、標本、帳簿
    h += '<button class="hp-ob hp-dish" data-a="go:vault" data-sc="-60,30,-6" aria-label="資產晶體：' + D.S.accounts.length + ' 個帳戶"><svg viewBox="0 0 190 130" aria-hidden="true"><ellipse class="sh" cx="95" cy="118" rx="80" ry="6"/><ellipse class="mt-porc" cx="95" cy="100" rx="88" ry="20"/><ellipse class="ln3" cx="95" cy="98" rx="76" ry="14"/><ellipse class="mt-porc-deep" cx="95" cy="97" rx="62" ry="10"/>' + (accts.length ? accts : [{ type: 'cash' }]).map(function (a, i, arr) { var x = arr.length === 1 ? 95 : arr.length === 2 ? 70 + i * 50 : 52 + i * 43, s = i === 1 || arr.length === 1 ? .62 : .5; return '<g transform="translate(' + x + ' ' + (i === 1 || arr.length === 1 ? 54 : 62) + ') scale(' + s + ')">' + A.crystalG(D.ACCTBY[a.type].cut, 24 + i * 40, 14, a.type) + '</g>'; }).join('') + '</svg></button><span class="hp-cap c-dish" data-in><em>Asset Vault</em><b>資產晶體</b><i>' + D.S.accounts.length + ' 顆</i></span>';
    h += '<button class="hp-ob hp-spec" data-a="go:collection" data-sc="20,40,6" aria-label="消費標本室：' + D.S.specimens.length + ' 件">' + A.specimenFile({ cat: d.m.expCats[0] ? d.m.expCats[0].id : 'shopping', n: D.S.specimens.length }) + '</button><span class="hp-cap c-spec" data-in><em>Collection</em><b>消費標本室</b><i>' + D.S.specimens.length + ' 件</i></span>';
    h += '<button class="hp-ob hp-book" data-a="go:budget" data-lp="loupe:budget" data-sc="70,30,10" aria-label="預算' + (d.b.set ? '：已用 ' + Math.round(d.b.pct * 100) + '%' : '：還沒設定') + '">' + A.ledgerBook({ pct: d.b.pct, set: d.b.set }) + '</button><span class="hp-cap c-book" data-in><em>Budget</em><b>預算帳簿</b><i>' + (d.b.set ? (d.b.over ? '超出 ' : '還剩 ') + D.fmt(Math.abs(d.b.left)) : '還沒設定') + '</i></span>';
    h += '<div class="hp-foot">' + app.demoTag() + '<span>LEDGER OF DAYS · The Art of Everyday Life.</span></div></div></div>';
    h += '<div class="hp-dock"><button class="hp-add" data-a="add" aria-label="記一筆"><svg viewBox="0 0 250 60" preserveAspectRatio="none" aria-hidden="true"><path class="mt-ribbon-v" d="M0 8H232L250 30L232 52H0L14 30Z"/><path class="tx-silk" d="M0 8H232L250 30L232 52H0L14 30Z"/><path class="ln3" d="M8 13H229M8 47H229" style="stroke:rgba(255,255,255,.8)"/></svg><span class="pen">' + IC.plus + '</span><b>記一筆</b><i>New Entry</i></button></div></div>';
    return h;
  }
  LG.loupe('cameo', function () { return null; });

  LG.page('home', {
    render: function () { var t = D.S.settings.theme; return t === 'astral' ? astral() : t === 'porcelain' ? porcelain() : fragments(); },
    mount: function (el, p, o) {
      var t = D.S.settings.theme; el.classList.add('hm', 'hm-' + t);
      if (t === 'astral') astralMount(el);
      if (t === 'porcelain') LG.mbBind(el, this);
      if (o && o.refresh) { el.classList.add('in', 'still'); return; }
      enter(el, o);
    },
    /** 換月份（音樂盒的發條、月份列）時原地更新，不重播進場動畫 */
    update: function (el, p, why) {
      if (why === 'wind' && D.S.settings.theme === 'porcelain') {
        LG.mbPatch(el); var d = data(), pp = D.ymParts(app.ym), net = $('#hpNet', el), io = $('#hpIo', el), tag = $('.hp-tag', el);
        if (net) net.innerHTML = money(d.net); if (io) io.textContent = d.m.count ? pp.m + ' 月　+' + D.num(d.m.income) + ' ／ −' + D.num(d.m.expense) : pp.m + ' 月還沒有紀錄';
        if (tag) { $('b', tag).textContent = A.roman(pp.m); $('span', tag).textContent = A.MONTH_ZH[pp.m - 1]; $('i', tag).textContent = pp.y; var nx = $$('.hp-mo button', tag)[1]; if (nx) nx.disabled = app.ym >= D.ymOf(Date.now()); }
        // 其餘物件：用新月份重畫一份，只換內容，保留位置與進場狀態
        var tmp = document.createElement('div'); tmp.innerHTML = porcelain();
        ['.hp-watch', '.hp-env', '.hp-tix', '.hp-house', '.hp-book'].forEach(function (sel) { var a = $(sel, el), b = $(sel, tmp); if (a && b) { a.innerHTML = b.innerHTML; var al = b.getAttribute('aria-label'); if (al) a.setAttribute('aria-label', al); } });
        $$('.hp-cap', el).forEach(function (a, i) { var b = $$('.hp-cap', tmp)[i]; if (b) a.innerHTML = b.innerHTML; });
        return true;
      }
      return false;
    }
  });

  // 所有頁面都註冊完了：啟動
  LG.boot();
})();
