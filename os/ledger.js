/* 歲序簿 MONEY JOURNAL — App 核心：換頁與轉場、主題切換、彈層、長按放大鏡、開場動畫
 *
 * 三套主題共用同一份資料（ledger-data.js）與同一批物件（ledger-art.js／ledger-objects.js），
 * 但入口（ledger-home.js）、頁面的框（frame）、轉場、音效（ledger-sfx.js）各自不同。
 *   LG.app.go(page, params, {from})   換頁（生活標本：幾何遮罩切割；星序金庫：光圈；雪青物語：扇貝簾）
 *   LG.app.back()                     回上一頁；回到首頁時散落的元素重新聚合
 *   LG.app.sheet(html, opts)／closeSheet()、toast(msg, {action})、loupe(el, key)
 *   LG.app.setTheme(id, originEl, stay)  墨水暈染（→ 紙質主題）或水晶折射（→ 星序金庫）；stay＝留在目前這一頁
 *   LG.page(name, {render, mount, unmount})、LG.act(name, fn)   各頁註冊自己
 */
(function () {
  'use strict';
  var LG = window.LG, D = LG.D, A = LG.A, W = window.WOS || null;
  var root = document.getElementById('lgroot'), stage = document.getElementById('lgstage'), sheetWrap = document.getElementById('lgsheet'), fx = document.getElementById('lgfx'), toastEl = document.getElementById('lgtoast'), defsEl = document.getElementById('lgdefs');
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var PAGES = {}, ACT = {}, THEMES = {
    fragments: { no: '03', zh: '生活標本', en: 'FRAGMENTS OF LIFE', note: '暖白藝術紙、鈷藍線稿、朱紅印泥' },
    astral: { no: '01', zh: '星序金庫', en: 'ASTRAL VAULT', note: '深藍黑、銀紫、水晶與環形儀器' },
    porcelain: { no: '02', zh: '雪青物語', en: 'PORCELAIN DIARY', note: '冰川藍、珍珠白、銀器與緞帶' }
  };
  var app = LG.app = { ym: D.ymOf(Date.now()), day: new Date().getDate(), stack: [], cur: null, REDUCE: REDUCE, THEMES: THEMES, busy: false };
  LG.page = function (name, def) { PAGES[name] = def; };
  LG.act = function (name, fn) { ACT[name] = fn; };
  LG.S = LG.S || { play: function () {}, setTheme: function () {}, mute: function () {} };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function theme() { return D.S.settings.theme; }
  function scale() { var r = root.getBoundingClientRect(); return r.width / 390 || 1; }
  /** 元素中心在設計稿座標（390 寬）裡的位置 */
  function centerOf(el) { var s = scale(), r = root.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x: (b.left + b.width / 2 - r.left) / s, y: (b.top + b.height / 2 - r.top) / s, w: b.width / s, h: b.height / s, l: (b.left - r.left) / s, t: (b.top - r.top) / s }; }
  /** 金額的 HTML：幣別小一號、數字用 Bodoni */
  function money(n, o) {
    o = o || {}; var v = +n || 0, sign = o.sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '');
    return '<span class="lg-amt' + (v < 0 ? ' is-neg' : '') + (o.cls ? ' ' + o.cls : '') + '">' + (o.bare ? '' : '<i>' + esc(D.cur().sym) + '</i>') + (sign ? '<u class="sg">' + sign + '</u>' : '') + D.num(v) + '</span>';
  }
  function pct(x) { return Math.round((+x || 0) * 100) + '%'; }
  function ymLabel(ym, withYear) { var p = D.ymParts(ym); return (withYear === false ? '' : p.y + ' 年 ') + p.m + ' 月'; }
  function dayLabel(ts) { var d = new Date(ts), now = new Date(), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), k = Math.round((b - a) / 864e5); return k === 0 ? '今天' : k === 1 ? '昨天' : k === 2 ? '前天' : (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  var IC = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"/><path d="M8 12h11" class="h"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6l6 6-6 6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5v15M4.5 12h15"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M19.5 19.5l-4-4"/></svg>',
    filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/></svg>',
    del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v6M13.5 10.5v6"/></svg>',
    bksp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6H20v12H8.5L3.5 12zM12 9.5l5 5M17 9.5l-5 5"/></svg>',
    photo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h3.4L9 5.5h6l1.6 2H20V19H4z"/><circle cx="12" cy="13" r="3.4"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/></svg>'
  };
  LG.ui = { esc: esc, money: money, pct: pct, ymLabel: ymLabel, dayLabel: dayLabel, IC: IC, centerOf: centerOf, scale: scale, theme: theme };

  // =====================================================================
  //  主題：換 data-theme、換整組 <defs>、換音色
  // =====================================================================
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    defsEl.innerHTML = A.defs(t);
    var tile = A.paperTile(t === 'astral');
    root.style.setProperty('--paper', tile ? 'url(' + tile + ')' : 'none');
    try { document.documentElement.style.setProperty('--wos-bg', getComputedStyle(root).backgroundColor); } catch (e) { /* 略過 */ }
    LG.S.setTheme(t);
  }
  /** 切換主題：到紙質主題用墨水暈染，到星序金庫用水晶折射 */
  app.setTheme = function (t, origin, stay) {
    if (!THEMES[t] || t === theme() || app.busy) return;
    var c = origin ? centerOf(origin) : { x: 195, y: 422 }, H = root.clientHeight, R = Math.hypot(Math.max(c.x, 390 - c.x), Math.max(c.y, H - c.y)) + 60;
    function swap() {
      D.setSetting('theme', t); applyTheme(t);
      if (stay && app.cur && app.cur.name !== 'home') { var sc = app.cur.el.querySelector('.pg-body'), top = sc ? sc.scrollTop : 0, el = mount(app.cur.name, app.cur.params, { silent: true, refresh: true }), sc2 = el && el.querySelector('.pg-body'); if (sc2) sc2.scrollTop = top; return; }
      app.stack = [{ name: 'home', params: {} }]; mount('home', {}, { silent: true });
    }
    LG.S.play('theme');
    if (REDUCE) { swap(); return; }
    app.busy = true;
    var pal = { fragments: ['#F3EFE5', '#1F3FBF'], porcelain: ['#EEF2F6', '#7FA6C8'], astral: ['#070A19', '#C3BEF0'] }[t];
    if (t === 'astral') {
      // 水晶折射：幾片稜鏡碎片從點擊處翻開
      var n = 9, h = '<defs>', i;
      for (i = 0; i < n; i++) h += '<linearGradient id="fxg' + i + '" gradientUnits="objectBoundingBox" x1="' + (i % 2) + '" y1="0" x2="' + ((i + 1) % 2) + '" y2="1"><stop offset="0" stop-color="hsl(' + (222 + (i % 3) * 8) + ',50%,' + (22 + (i % 4) * 7) + '%)"/><stop offset=".55" stop-color="hsl(' + (236 + (i % 3) * 6) + ',40%,' + (12 + (i % 2) * 5) + '%)"/><stop offset="1" stop-color="hsl(' + (250 + (i % 4) * 5) + ',34%,' + (34 + (i % 3) * 9) + '%)"/></linearGradient>';
      h += '<linearGradient id="fxsweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9CCBFF" stop-opacity="0"/><stop offset=".45" stop-color="#9CCBFF" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset=".55" stop-color="#FFB3E0" stop-opacity=".55"/><stop offset="1" stop-color="#FFB3E0" stop-opacity="0"/></linearGradient></defs>';
      for (i = 0; i < n; i++) { var a0 = i * 360 / n - 12, a1 = (i + 1) * 360 / n + 12, p1 = A.util.pol(c.x, c.y, R * 1.2, a0), p2 = A.util.pol(c.x, c.y, R * 1.2, a1); h += '<polygon class="fx-shard" style="--i:' + i + ';transform-origin:' + c.x + 'px ' + c.y + 'px" points="' + c.x + ',' + c.y + ' ' + p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1) + '" fill="url(#fxg' + i + ')"/><polygon class="fx-shard-l" style="--i:' + i + ';transform-origin:' + c.x + 'px ' + c.y + 'px" points="' + c.x + ',' + c.y + ' ' + p1[0].toFixed(1) + ',' + p1[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1) + '"/>'; }
      h += '<rect class="fx-sweep" x="-80" y="-20" width="70" height="' + (H + 40) + '" fill="url(#fxsweep)" transform="skewX(-14)"/>';
      fx.innerHTML = '<svg class="fx-refract" viewBox="0 0 390 ' + H + '" preserveAspectRatio="none">' + h + '</svg>';
      setTimeout(swap, 520);
      setTimeout(function () { fx.firstChild && fx.firstChild.classList.add('out'); }, 620);
      setTimeout(function () { fx.innerHTML = ''; app.busy = false; }, 1150);
    } else {
      // 墨水暈染：一滴墨從點擊處暈開，邊緣被雜訊推得不規則
      fx.innerHTML = '<svg class="fx-ink" viewBox="0 0 390 ' + H + '" preserveAspectRatio="none"><g filter="url(#lg-f-ink)"><circle class="fx-ink-b" cx="' + c.x + '" cy="' + c.y + '" r="' + R + '" fill="' + pal[1] + '"/><circle class="fx-ink-a" cx="' + c.x + '" cy="' + c.y + '" r="' + R + '" fill="' + pal[0] + '"/></g></svg>';
      setTimeout(swap, 640);
      setTimeout(function () { fx.firstChild && fx.firstChild.classList.add('out'); }, 760);
      setTimeout(function () { fx.innerHTML = ''; app.busy = false; }, 1240);
    }
  };

  // =====================================================================
  //  頁面框：三套主題各有自己的頁首構成
  // =====================================================================
  /** o：{ no, en, zh, tools（右上角的按鈕 HTML）, sub } */
  app.frame = function (o) {
    var t = theme(), tools = o.tools || '', back = '<button class="lg-back" data-a="back" aria-label="返回上一頁">' + IC.back + '</button>';
    if (t === 'astral') {
      var id = 'fa' + Math.random().toString(36).slice(2, 7);
      return '<header class="pg-head ph-astral">' + back + '<div class="ph-arc"><svg viewBox="0 0 250 58" aria-hidden="true"><path id="' + id + '" d="M8 50Q125 2 242 50" fill="none"/><path class="ln3" d="M2 56Q125 6 248 56"/><text class="ph-en"><textPath href="#' + id + '" startOffset="50%" text-anchor="middle">' + esc(o.en) + '</textPath></text><circle class="ph-star" cx="125" cy="8" r="1.3"/></svg><h1>' + esc(o.zh) + '</h1></div><div class="pg-tools">' + tools + '</div></header>';
    }
    if (t === 'porcelain') {
      return '<header class="pg-head ph-porc">' + back + '<div class="ph-tag' + (String(o.en).length + String(o.zh).length * 2 > 24 ? ' long' : '') + '"><svg class="ph-tagbg" viewBox="0 0 220 46" preserveAspectRatio="none" aria-hidden="true"><path class="mt-ribbon-v" d="M0 6H206L220 23L206 40H0L10 23Z"/><path class="tx-silk" d="M0 6H206L220 23L206 40H0L10 23Z"/><path class="ln3" d="M6 10H204M6 36H204" style="stroke:rgba(255,255,255,.7)"/></svg><em>' + esc(titleCase(o.en)) + '</em><h1>' + esc(o.zh) + '</h1></div><div class="pg-tools">' + tools + '</div></header>';
    }
    return '<header class="pg-head ph-frag">' + back + '<div class="ph-idx"><span class="ph-no">' + esc(o.no) + ' <i>/</i> ' + esc(o.en) + '</span><h1>' + esc(o.zh) + '</h1></div><div class="pg-tools">' + tools + '</div><span class="ph-vert" aria-hidden="true">' + (function () { var q = D.ymParts(app.ym); return q.y + ' · ' + D.pad(q.m) + ' · N° ' + esc(o.no); })() + '</span></header>';
  };
  function titleCase(s) { return String(s).toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }
  /** 月份切換列 */
  app.monthBar = function (cls) {
    var p = D.ymParts(app.ym), now = D.ymOf(Date.now());
    return '<div class="lg-month ' + (cls || '') + '"><button data-a="month" data-v="-1" aria-label="上個月">' + IC.prev + '</button><div class="mo-lab" data-a="month-now" role="button" tabindex="0" aria-label="' + p.y + ' 年 ' + p.m + ' 月，點一下回到這個月"><b>' + A.MONTH_ZH[p.m - 1] + '</b><span>' + A.MONTH_EN[p.m - 1] + ' ' + p.y + '</span></div><button data-a="month" data-v="1" aria-label="下個月"' + (app.ym >= now ? ' disabled' : '') + '>' + IC.next + '</button></div>';
  };
  /** 示範資料的標示（有示範資料時每一頁都看得到） */
  app.demoTag = function () { return D.hasDemo() ? '<button class="lg-demo" data-a="settings" data-v="data" aria-label="目前顯示的是示範資料，點一下去清除">示範資料<i>SAMPLE</i></button>' : ''; };

  // =====================================================================
  //  換頁
  // =====================================================================
  function mount(name, params, opts) {
    opts = opts || {}; var def = PAGES[name]; if (!def) return null;
    var el = document.createElement('section');
    el.className = 'lg-page pg-' + name; el.setAttribute('data-page', name);
    app.cur = { name: name, params: params || {}, el: el, def: def };
    el.innerHTML = def.render(params || {});
    var old = stage.querySelector('.lg-page:not(.leaving)'), oldDef = old && PAGES[old.getAttribute('data-page')];
    stage.appendChild(el);
    if (def.mount) try { def.mount(el, params || {}, opts); } catch (e) { console.error('[ledger] mount ' + name, e); }
    if (!old) return el;
    if (oldDef && oldDef.unmount) try { oldDef.unmount(old); } catch (e) { /* 略過 */ }
    old.classList.add('leaving');
    var t = theme(), kind = opts.kind || (t === 'astral' ? 'iris' : t === 'porcelain' ? 'veil' : 'cut'), dur = REDUCE || opts.silent ? 0 : (kind === 'iris' ? 620 : kind === 'veil' ? 560 : 600);
    if (!dur) { old.remove(); return el; }
    var c = opts.from ? (opts.from.x != null ? opts.from : centerOf(opts.from)) : { x: opts.back ? 40 : 300, y: opts.back ? 60 : 500 };
    el.style.setProperty('--ox', c.x + 'px'); el.style.setProperty('--oy', c.y + 'px');
    el.classList.add('enter', 'tr-' + kind); if (opts.back) el.classList.add('is-back');
    old.classList.add('tr-out-' + kind);
    // 生活標本：切割線跟著遮罩掃過去
    if (kind === 'cut') { fx.innerHTML = '<svg class="fx-cut' + (opts.back ? ' back' : '') + '" viewBox="0 0 390 ' + root.clientHeight + '" preserveAspectRatio="none"><path class="ln" d="M-40 ' + root.clientHeight + 'L210 -10"/><path class="ln3" d="M-70 ' + root.clientHeight + 'L180 -10"/></svg>'; setTimeout(function () { if (fx.firstChild && /fx-cut/.test(fx.firstChild.getAttribute('class'))) fx.innerHTML = ''; }, dur + 40); }
    app.busy = true;
    setTimeout(function () { old.remove(); el.classList.remove('enter', 'tr-' + kind, 'is-back'); app.busy = false; }, dur + 30);
    return el;
  }
  app.go = function (name, params, opts) {
    if (app.busy || !PAGES[name]) return;
    closeSheet(true);
    app.stack.push({ name: name, params: params || {} });
    LG.S.play('page');
    mount(name, params, opts);
  };
  app.back = function () {
    if (app.busy) return;
    if (sheetOpen()) { closeSheet(); return; }
    if (app.cur && app.cur.def.back && app.cur.def.back(app.cur.el)) return;
    if (app.stack.length <= 1) { if (W && W.back) W.back(); return; }
    app.stack.pop();
    var top = app.stack[app.stack.length - 1];
    LG.S.play('back');
    mount(top.name, top.params, { back: true, gather: top.name === 'home' });
  };
  /** 原地重畫目前這一頁（資料變了的時候），保留捲動位置 */
  app.refresh = function (why) {
    var c = app.cur; if (!c) return;
    if (c.def.update && c.def.update(c.el, c.params, why) !== false) return;
    var sc = c.el.querySelector('.pg-body'), top = sc ? sc.scrollTop : 0;
    if (c.def.unmount) try { c.def.unmount(c.el); } catch (e) { /* 略過 */ }
    c.el.innerHTML = c.def.render(c.params);
    if (c.def.mount) try { c.def.mount(c.el, c.params, { refresh: true, why: why }); } catch (e) { console.error(e); }
    var sc2 = c.el.querySelector('.pg-body'); if (sc2) sc2.scrollTop = top;
  };
  app.setMonth = function (ym, why) {
    var now = D.ymOf(Date.now()); if (ym > now) ym = now;
    if (ym === app.ym) return;
    var dir = ym > app.ym ? 1 : -1; app.ym = ym;
    var n = D.daysIn(ym); app.day = ym === now ? new Date().getDate() : Math.min(app.day, n);
    LG.S.play('month', dir);
    app.refresh(why || 'month');
  };

  // =====================================================================
  //  彈層（一次只開一層）、提示、兩段式確認
  // =====================================================================
  var sheetState = null;
  function sheetOpen() { return !!sheetState; }
  /** kind：'bottom'（由下往上的紙）｜'side'（從右邊滑出的票根）｜'full' */
  app.sheet = function (html, o) {
    o = o || {}; if (sheetState) closeSheet(true);
    toastEl.classList.remove('on'); toastFn = null;
    sheetWrap.hidden = false;
    sheetWrap.innerHTML = '<div class="sh-dim" data-a="sheet-close"></div><div class="sh-box sh-' + (o.kind || 'bottom') + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.label || '') + '">' + html + '</div>';
    var box = sheetWrap.querySelector('.sh-box');
    sheetState = { box: box, opts: o, prev: document.activeElement };
    try { stage.setAttribute('inert', ''); } catch (e) { /* 略過 */ }
    void box.offsetWidth; sheetWrap.classList.add('on');
    LG.S.play(o.sound || 'sheet');
    if (o.mount) try { o.mount(box); } catch (e) { console.error('[ledger] sheet', e); }
    var f1 = box.querySelector('[autofocus]') || box.querySelector('.sh-x'); if (f1 && !o.noFocus) try { f1.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    return box;
  };
  function closeSheet(now) {
    var st = sheetState; if (!st) return;
    sheetState = null;
    try { stage.removeAttribute('inert'); } catch (e) { /* 略過 */ }
    if (st.opts.unmount) try { st.opts.unmount(st.box); } catch (e) { /* 略過 */ }
    sheetWrap.classList.remove('on');
    var done = function () { if (!sheetState) { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; } };
    if (now || REDUCE) done(); else setTimeout(done, 360);
    try { if (st.prev && st.prev.focus && document.contains(st.prev)) st.prev.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  app.closeSheet = closeSheet; app.sheetOpen = sheetOpen;
  app.sheetHead = function (title, en) { return '<div class="sh-head"><div class="sh-ttl"><span>' + esc(en || '') + '</span><h2>' + esc(title) + '</h2></div><button class="sh-x" data-a="sheet-close" aria-label="關閉">' + IC.close + '</button></div>'; };
  var toastT = 0, toastFn = null;
  app.toast = function (msg, o) {
    o = o || {}; toastFn = o.onAction || null;
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (o.action ? '<button data-a="toast-act">' + esc(o.action) + '</button>' : '');
    toastEl.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); toastFn = null; }, o.action ? 5200 : 2600);
  };
  ACT['toast-act'] = function () { var fn = toastFn; toastFn = null; toastEl.classList.remove('on'); if (fn) fn(); };
  /** 兩段式確認：第一次按把按鈕換成「再按一次…」，三秒內再按才真的執行（不用再疊一個對話框） */
  app.confirm2 = function (btn, text, fn) {
    if (btn.getAttribute('data-armed') === '1') { btn.removeAttribute('data-armed'); fn(); return; }
    var old = btn.innerHTML; btn.setAttribute('data-armed', '1'); btn.classList.add('armed'); btn.textContent = text; LG.S.play('warn');
    setTimeout(function () { if (document.contains(btn) && btn.getAttribute('data-armed') === '1') { btn.removeAttribute('data-armed'); btn.classList.remove('armed'); btn.innerHTML = old; } }, 3200);
  };

  // =====================================================================
  //  長按物件：放大，浮現精密標註（每個物件自己提供標註點）
  // =====================================================================
  var LOUPES = {};
  /** LG.loupe(key, fn)：fn(el) → { svg（放大顯示的 SVG 字串）, title, notes:[{ x, y（0–1，物件上的位置）, k（標籤）, v（數值）}] } */
  LG.loupe = function (key, fn) { LOUPES[key] = fn; };
  app.loupe = function (el, key) {
    var fn = LOUPES[key]; if (!fn) return;
    var d = fn(el); if (!d) return;
    var c = centerOf(el), H = root.clientHeight, w = Math.min(300, d.w || 280), ar = d.ar || 1, hh = w / ar, x0 = (390 - w) / 2, y0 = Math.max(96, (H - hh) / 2 - 30), s0 = Math.max(.2, c.w / w);
    var lead = '', labs = '', notes = d.notes || [], cnt = { tl: 0, tr: 0, bl: 0, br: 0 };
    notes.forEach(function (n, k) {
      // 標註排在物件上方或下方的左右兩欄；引線從物件上的點折一次接到標籤
      var px = x0 + n.x * w, py = y0 + n.y * hh, left = n.side ? n.side === 'l' : n.x < .5, top = n.y < .5, idx = cnt[(top ? 't' : 'b') + (left ? 'l' : 'r')]++;
      var ty = top ? y0 - 28 - idx * 40 : y0 + hh + 30 + idx * 40, ey = top ? ty + 4 : ty - 4, ex = left ? Math.max(24, px - 16) : Math.min(366, px + 16), tx = left ? 20 : 370;
      lead += '<path class="lp-lead" style="--i:' + k + '" pathLength="1" d="M' + px.toFixed(1) + ' ' + py.toFixed(1) + 'L' + ex.toFixed(1) + ' ' + ey.toFixed(1) + 'L' + tx + ' ' + ey.toFixed(1) + '"/><circle class="lp-dot" style="--i:' + k + '" cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="2.2"/><circle class="lp-ring" style="--i:' + k + '" cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="5"/>';
      labs += '<div class="lp-lab ' + (left ? 'l' : 'r') + (top ? ' t' : ' b') + '" style="--i:' + k + ';' + (top ? 'bottom:' + (H - ty + 2) : 'top:' + (ty + 2)) + 'px"><span>' + esc(n.k) + '</span><b>' + n.v + '</b></div>';
    });
    fx.innerHTML = '<div class="lp" data-a="loupe-close"><div class="lp-obj" style="left:' + x0 + 'px;top:' + y0 + 'px;width:' + w + 'px;height:' + hh + 'px;--fx:' + (c.x - x0 - w / 2).toFixed(1) + 'px;--fy:' + (c.y - y0 - hh / 2).toFixed(1) + 'px;--fs:' + s0.toFixed(3) + '">' + A.inert(d.svg) + '</div><svg class="lp-svg" viewBox="0 0 390 ' + H + '">' + lead + '<path class="ln3" d="M20 ' + (y0 - 2) + 'h14M356 ' + (y0 - 2) + 'h14M20 ' + (y0 + hh + 2) + 'h14M356 ' + (y0 + hh + 2) + 'h14"/></svg>' + labs + '<div class="lp-cap"><span>' + esc(d.en || 'OBJECT STUDY') + '</span><b>' + esc(d.title || '') + '</b><i>點一下收起</i></div></div>';
    fx.classList.add('live'); LG.S.play('loupe');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* 略過 */ }
  };
  ACT['loupe-close'] = function () { var l = fx.querySelector('.lp'); if (!l) return; l.classList.add('out'); setTimeout(function () { fx.innerHTML = ''; fx.classList.remove('live'); }, REDUCE ? 0 : 240); };

  // =====================================================================
  //  事件：點擊、長按、鍵盤
  // =====================================================================
  var lpT = 0, lpFired = false, lpEl = null, lpXY = null;
  root.addEventListener('pointerdown', function (e) {
    lpFired = false; clearTimeout(lpT);
    var el = e.target.closest ? e.target.closest('[data-lp]') : null; if (!el || e.button > 0) return;
    lpEl = el; lpXY = [e.clientX, e.clientY];
    lpT = setTimeout(function () {
      lpFired = true; var a = (el.getAttribute('data-lp') || '').split(':');
      if (a[0] === 'loupe') app.loupe(el, a[1]); else if (ACT[a[0]]) ACT[a[0]](el, e, a[1]);
    }, 480);
  }, true);
  root.addEventListener('pointermove', function (e) { if (lpXY && Math.abs(e.clientX - lpXY[0]) + Math.abs(e.clientY - lpXY[1]) > 9) { clearTimeout(lpT); lpXY = null; } }, true);
  ['pointerup', 'pointercancel'].forEach(function (t) { root.addEventListener(t, function () { clearTimeout(lpT); lpXY = null; }, true); });
  root.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-lp]')) e.preventDefault(); });
  root.addEventListener('click', function (e) {
    if (lpFired) { lpFired = false; e.preventDefault(); e.stopPropagation(); return; }
    var el = e.target.closest ? e.target.closest('[data-a]') : null; if (!el || el.disabled) return;
    var a = (el.getAttribute('data-a') || '').split(':'), fn = ACT[a[0]];
    if (fn) { e.preventDefault(); fn(el, e, a[1]); }
  });
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (fx.querySelector('.lp')) ACT['loupe-close'](); else if (sheetOpen()) closeSheet(); else if (app.stack.length > 1) app.back(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute && e.target.getAttribute('data-a') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); e.target.click(); }
  });
  ACT.back = function () { app.back(); };
  ACT.exit = function () { if (app.busy) return; if (W && W.back) W.back(); };
  ACT.go = function (el, e, v) { if (v === 'tickets') app.filter = {}; app.go(v, {}, { from: el }); };
  ACT['sheet-close'] = function () { closeSheet(); };
  ACT.month = function (el) { if (app.busy) return; app.setMonth(D.ymShift(app.ym, +el.getAttribute('data-v'))); };
  ACT['month-now'] = function () { app.setMonth(D.ymOf(Date.now())); };

  /** 拖曳旋轉（懷錶旋鈕、發條、晶體、環形儀器共用）：回報累積角度（度），不受畫面縮放影響 */
  app.dial = function (el, o) {
    var on = false, last = 0, acc = 0, pid = null, moved = 0;
    function ang(e) { var c = (o.center ? o.center() : el).getBoundingClientRect(); return Math.atan2(e.clientY - (c.top + c.height / 2), e.clientX - (c.left + c.width / 2)) * 180 / Math.PI; }
    el.addEventListener('pointerdown', function (e) { if (e.button > 0) return; on = true; pid = e.pointerId; last = ang(e); moved = 0; try { el.setPointerCapture(pid); } catch (er) { /* 略過 */ } if (o.start) o.start(e); });
    el.addEventListener('pointermove', function (e) {
      if (!on || e.pointerId !== pid) return;
      var a = ang(e), d = a - last; if (d > 180) d -= 360; if (d < -180) d += 360; last = a; acc += d; moved += Math.abs(d);
      if (o.move) o.move(d, acc, e);
    });
    function end(e) { if (!on || (e && e.pointerId !== pid)) return; on = false; if (o.end) o.end(acc, moved, e); acc = 0; }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', function (e) { if (moved > 6) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.style.touchAction = 'none';
    return { moved: function () { return moved; } };
  };
  /** 數字跳動 */
  app.countUp = function (el, to, o) {
    o = o || {}; if (!el) return; if (REDUCE) { el.innerHTML = money(to, o); return; }
    var from = +el.getAttribute('data-v') || 0, t0 = performance.now(), dur = o.dur || 700;
    el.setAttribute('data-v', to);
    (function step(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.innerHTML = money(from + (to - from) * e, o); if (k < 1 && document.contains(el)) requestAnimationFrame(step); else el.innerHTML = money(to, o); })(t0);
  };

  // =====================================================================
  //  開場動畫「花與數字的序章」：構成 → 生長 → 歲序 → 收藏（共 4 秒，可跳過、可關）
  // =====================================================================
  function playIntro(done) {
    var H = root.clientHeight, cx = 195, cy = Math.round(H * .42), p = D.ymParts(app.ym), d = new Date(), i, h = '';
    var ticks = ''; for (i = 0; i < 60; i++) { var a = A.util.pol(0, 0, 92, i * 6), b = A.util.pol(0, 0, i % 5 ? 96 : 101, i * 6); ticks += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1); }
    var c = A.BLOOM_C.anemone;
    h += '<div class="it" role="img" aria-label="開場動畫：花與數字的序章">';
    h += '<svg class="it-svg" viewBox="0 0 390 ' + H + '"><g class="it-mark" transform="translate(' + cx + ' ' + cy + ')"><g class="it-zoom">';
    // 00:00–00:00.8 構成：不規則三角形與定位點
    h += '<g class="it-p1"><path class="ln it-d" pathLength="1" style="--d:0s;--t:.55s" d="M-8 -86L78 52L-84 38Z"/><path class="ln3 it-d" pathLength="1" style="--d:.15s;--t:.5s" d="M-150 38H150M-8 -150V150"/><path class="ln3 it-d" pathLength="1" style="--d:.25s;--t:.5s" d="M-8 -86L0 0L78 52M0 0L-84 38"/>';
    [[-8, -86], [78, 52], [-84, 38], [0, 0]].forEach(function (q, k) { h += '<g class="it-pt" style="--d:' + (.3 + k * .1) + 's"><circle class="ln2" cx="' + q[0] + '" cy="' + q[1] + '" r="3"/><path class="ln2" d="M' + (q[0] - 7) + ' ' + q[1] + 'h14M' + q[0] + ' ' + (q[1] - 7) + 'v14"/></g>'; });
    h += '<text class="t-mono it-co" style="--d:.5s" x="-2" y="-94" font-size="6.5">A  ' + D.pad(p.m) + '.' + D.pad(d.getDate()) + '</text><text class="t-mono it-co" style="--d:.58s" x="84" y="58" font-size="6.5">B  +</text><text class="t-mono it-co" style="--d:.66s" x="-112" y="48" font-size="6.5">C  −</text></g>';
    // 00:00.8–00:02.0 生長：花從幾何裡綻放
    h += '<g class="it-p2 draw" style="--draw-0:.82s;--draw-d:.5s;--draw-step:4.6ms" transform="translate(' + (-c[0] * 1.5) + ' ' + (-c[1] * 1.5 - 4) + ') scale(1.5)">' + A.flowerG('anemone', { g: 1 }) + '</g>';
    // 00:02.0–00:03.0 歲序：環、刻度、數字與日期
    h += '<g class="it-p3"><circle class="ln it-d" pathLength="1" style="--d:2s;--t:.7s" r="92"/><circle class="ln3 it-d" pathLength="1" style="--d:2.1s;--t:.7s" r="112"/><path class="ln2 it-tk" d="' + ticks + '"/>';
    for (i = 0; i < 12; i++) { var np = A.util.pol(0, 0, 122, i * 30); h += '<text class="t-brand it-num" style="--d:' + (2.2 + i * .045) + 's" x="' + np[0].toFixed(1) + '" y="' + (np[1] + 3).toFixed(1) + '" text-anchor="middle" font-size="9">' + A.roman(i + 1) + '</text>'; }
    h += A.arcText(0, 0, 140, -40, 40, p.y + ' · ' + D.pad(p.m) + ' · ' + D.pad(d.getDate()), 't-mono it-date', { size: 7.5, ls: '3' });
    h += '</g></g></g></svg>';
    // 00:03.0–00:04.0 收藏：字樣浮現，圖騰縮放移到首頁的資產區
    h += '<div class="it-words" style="top:' + (cy + 168) + 'px"><b>LEDGER OF DAYS</b><span>歲 序 簿</span><i>The Art of Everyday Life.</i></div>';
    h += '<div class="it-ctl"><button data-a="intro-skip">跳過</button><button data-a="intro-off">以後不播</button></div></div>';
    fx.innerHTML = h; fx.classList.add('live');
    var it = fx.firstChild, finished = false, timers = [];
    function finish(fast) {
      if (finished) return; finished = true; timers.forEach(clearTimeout);
      // 圖騰移到首頁資產區（各主題的 [data-totem]）
      var target = stage.querySelector('[data-totem]'), zoom = it.querySelector('.it-mark');
      if (target && zoom && !fast) {
        var tc = centerOf(target), s = Math.min(tc.w, tc.h) / 250;
        zoom.style.transition = 'transform .62s cubic-bezier(.6,0,.2,1), opacity .5s ease .25s';
        zoom.style.transform = 'translate(' + tc.x + 'px,' + tc.y + 'px) scale(' + s.toFixed(3) + ')'; zoom.style.opacity = '0';
      }
      it.classList.add('out');
      document.dispatchEvent(new CustomEvent('lg:intro-end'));
      setTimeout(function () { fx.innerHTML = ''; fx.classList.remove('live'); if (done) done(); }, fast ? 260 : 700);
    }
    app.endIntro = finish;
    timers.push(setTimeout(function () { LG.S.play('intro1'); }, 60), setTimeout(function () { LG.S.play('intro2'); }, 850), setTimeout(function () { LG.S.play('intro3'); }, 2000), setTimeout(function () { it.classList.add('p4'); LG.S.play('intro4'); }, 3000), setTimeout(function () { finish(false); }, 3380));
  }
  ACT['intro-skip'] = function () { if (app.endIntro) app.endIntro(true); };
  ACT['intro-off'] = function () { D.setSetting('intro', false); if (app.endIntro) app.endIntro(true); app.toast('以後不再播放開場。想看的時候到「設定」重新打開。'); };
  app.replayIntro = function () { closeSheet(true); playIntro(); };

  // =====================================================================
  //  啟動
  // =====================================================================
  function initialYm() {
    // 只有示範資料、而且這個月才剛開始的時候：先帶到資料比較完整的上個月
    var now = D.ymOf(Date.now());
    if (D.hasDemo() && !D.S.tx.some(function (t) { return !t.demo; }) && D.month(now).count < 12 && D.month(D.ymShift(now, -1)).count >= 12) return D.ymShift(now, -1);
    return now;
  }
  app.initialYm = initialYm;
  /** 所有頁面都註冊完才啟動（由最後載入的 ledger-home.js 呼叫） */
  LG.boot = function () { D.ready.then(function () {
    applyTheme(theme());
    app.ym = initialYm(); if (app.ym !== D.ymOf(Date.now())) app.day = D.daysIn(app.ym);
    app.stack = [{ name: 'home', params: {} }];
    var intro = D.S.settings.intro !== false && !REDUCE && !/[?&]nointro/.test(location.search);
    mount('home', {}, { silent: true, first: true, intro: intro });
    root.classList.add('ready');
    if (intro) playIntro();
    D.on(function (why) { if (why === 'settings' || why === 'ready') return; if (app.holdRefresh) return; app.refresh(why); });
  }); };
  document.addEventListener('wos:hidden', function () { LG.S.mute(true); });
  document.addEventListener('wos:shown', function () { LG.S.mute(false); });
})();
