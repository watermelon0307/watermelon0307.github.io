/* ANIMA 主題工作室：瀏覽 780 款主題、試穿、收藏、混搭成自己的主題、日夜／季節／節日自動切換、畫質與效能。
   官方主題唯讀；使用者的混搭另存成「我的主題」（base＋覆寫），所有設定存在 ANIMA 的 IndexedDB。 */
(function () {
  'use strict';
  var AT = window.AnimaThemes, AL = window.AnimaLook, A = window.AnimaApp;
  if (!AT || !AL || !A) return;
  var R = A.R, esc = A.esc;

  // ---------- 小工具 ----------
  function svg(d, extra) { return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '><path d="' + d + '"/></svg>'; }
  var P = {
    down: 'M6 9l6 6 6-6', back: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6',
    search: 'M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM20 20l-4.2-4.2',
    heart: 'M12 20.5C5.5 16 2.5 12.6 2.5 8.9 2.5 6 4.8 3.8 7.5 3.8c1.9 0 3.5 1 4.5 2.6 1-1.6 2.6-2.6 4.5-2.6 2.7 0 5 2.2 5 5.1 0 3.7-3 7.1-9.5 11.6z',
    mix: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    undo: 'M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2', redo: 'M15 7l4 4-4 4M19 11h-9a5 5 0 0 0 0 10h2',
    copy: 'M8 8h11v12H8zM5 16V4h11', check: 'M5 12.5l4.5 4.5L19 7.5', reset: 'M4 4v6h6M4.5 15a8 8 0 1 0 1.9-8.3L4 10',
    hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-6.5a1.5 1.5 0 0 1 3 0V11m0-4.5a1.5 1.5 0 0 1 3 0V13c0 4-2.5 7-6.5 7-3 0-4.5-1.5-6-4l-1.5-2.5a1.5 1.5 0 0 1 2.5-1.6L8 13',
    daynight: 'M12 3v2M5.6 5.6l1.4 1.4M3 12h2M12 8a4 4 0 0 0 0 8M20.5 14.5A6.5 6.5 0 0 1 12 8a6.5 6.5 0 1 0 8.5 6.5z',
    leaf: 'M4 20c0-9 5.5-15 16-16-1 10.5-7 16-16 16zM4 20l9-9',
    gift: 'M4 9h16v4H4zM5.5 13h13v8h-13zM12 9v12M12 9c-1.5-3.5-6-4-6-1.5S10 9 12 9zm0 0c1.5-3.5 6-4 6-1.5S14 9 12 9z',
    shuffle: 'M4 7h3c4 0 6 10 10 10h3M17 14l3 3-3 3M4 17h3c1.5 0 2.7-1.4 3.7-3.2M17 4l3 3-3 3M13.3 10.2C14.3 8.4 15.5 7 17 7h3',
    clock: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3 2',
    plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18'
  };
  var W2 = 172, W3 = 112;
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function look() { return A.look(); }
  function saveLook() { A.saveLook(); }
  function reduced() { return AL.reduced(look()); }
  function q() { var L = look(); return L.power ? 'low' : L.quality; }
  var SERIES_BY = {}; AT.SERIES.forEach(function (s) { SERIES_BY[s.id] = s; });
  var GROUP_N = {}; AT.GROUPS.forEach(function (g) { GROUP_N[g[0]] = g[1]; });
  var BTN_R = { pill: ['21px', '28px'], soft: ['12px', '18px'], square: ['6px', '10px'], pixel: ['0px', '0px'] };
  function setVars(el, t) {
    var v = AT.vars(t);
    Object.keys(v).forEach(function (k) { el.style.setProperty(k, v[k]); });
    var r = BTN_R[t.btn] || BTN_R.pill;
    el.style.setProperty('--rb', r[0]); el.style.setProperty('--rf', r[1]);
    el.setAttribute('data-dark', t.dark ? '1' : '0');
  }
  function fontOf(id) { return (AT.FONTS[id] || AT.FONTS.sans).f; }
  function metaOf(id) { var b = AL.byId(look(), id); return { b: b, m: AT.BYID[b.base], s: SERIES_BY[AT.BYID[b.base].series] }; }
  function seriesIds(sid) { return SERIES_BY[sid].names.map(function (n, i) { return sid + '-' + ('0' + (i + 1)).slice(-2); }); }
  function fmtDay(ts) { var d = new Date(ts); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function vibrate() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {} }

  // ---------- 外框與頁面堆疊 ----------
  var TS = null, stack = [], busy = false, seg = 'browse', group = 'all', ctxLists = {};
  function ensure() {
    if (TS) return;
    TS = document.createElement('section');
    TS.className = 'ts'; TS.setAttribute('role', 'dialog'); TS.setAttribute('aria-modal', 'true'); TS.setAttribute('aria-label', '主題工作室');
    R.appendChild(TS);
    // 動作按鈕也可能在 ANIMA 的面板（sheet）裡，所以掛在整個 ANIMA 上
    R.addEventListener('click', onClick);
    TS.addEventListener('input', onInput);
    TS.addEventListener('change', onChange);
  }
  function isOpen() { return !!(TS && TS.classList.contains('on')); }
  function open(opt) {
    ensure();
    stack.forEach(function (p) { dispose(p); p.el.remove(); });
    stack = [];
    seg = (opt && opt.seg) || 'browse';
    var root = makePage(rootHtml(), 'root');
    TS.appendChild(root);
    stack.push({ el: root, kind: 'root' });
    paintPane(false);
    TS.offsetWidth; // 讓進場動畫從畫面下方開始
    TS.classList.add('on');
    AL.pauseApp(true);
    var first = root.querySelector('[data-ts="close"]'); if (first) setTimeout(function () { try { first.focus({ preventScroll: true }); } catch (e) {} }, 420);
  }
  function close() {
    if (!TS) return;
    TS.classList.remove('on');
    AL.pauseApp(false);
    stack.forEach(function (p) { if (p.fx) p.fx.stop(); });
    A.refreshView();
    setTimeout(function () { if (!isOpen()) { stack.forEach(function (p) { dispose(p); p.el.remove(); }); stack = []; } }, 560);
  }
  function makePage(html, kind) {
    var el = document.createElement('div');
    el.className = 'tsp'; el.setAttribute('data-kind', kind || '');
    el.innerHTML = html + '<div class="shade"></div>';
    return el;
  }
  function dispose(p) { if (p.fx) p.fx.stop(); if (p.io) p.io.disconnect(); }
  var EASE = 'cubic-bezier(.2,.9,.15,1)';
  function push(el, entry) {
    if (busy) return;
    var prev = stack[stack.length - 1];
    entry = entry || {}; entry.el = el;
    stack.push(entry);
    TS.appendChild(el);
    if (entry.mount) entry.mount(el, entry);
    if (prev && prev.fx) prev.fx.pause(true);
    if (reduced() || !el.animate) return;
    busy = true;
    var d = 440;
    el.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: d, easing: EASE });
    el.animate([{ boxShadow: '-20px 0 40px rgba(0,0,0,0)' }, { boxShadow: '-20px 0 40px rgba(0,0,0,.18)' }], { duration: d, easing: EASE });
    if (prev) {
      prev.el.animate([{ transform: 'none' }, { transform: 'translateX(-26%)' }], { duration: d, easing: EASE, fill: 'forwards' });
      prev.el.querySelector('.shade').animate([{ opacity: 0 }, { opacity: 0.16 }], { duration: d, easing: EASE, fill: 'forwards' });
    }
    setTimeout(function () { busy = false; }, d - 40);
  }
  function pop() {
    if (busy || stack.length < 2) return;
    var top = stack.pop(), prev = stack[stack.length - 1];
    if (top.leave) top.leave(top);
    var done = function () {
      dispose(top); top.el.remove();
      if (prev.el.getAnimations) prev.el.getAnimations().forEach(function (a) { a.cancel(); });
      var sh = prev.el.querySelector('.shade'); if (sh && sh.getAnimations) sh.getAnimations().forEach(function (a) { a.cancel(); });
      if (prev.fx) prev.fx.pause(false);
      if (prev.refresh) prev.refresh(prev);
      busy = false;
    };
    if (reduced() || !top.el.animate) { done(); return; }
    busy = true;
    var d = 380;
    top.el.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: d, easing: EASE, fill: 'forwards' });
    prev.el.animate([{ transform: 'translateX(-26%)' }, { transform: 'none' }], { duration: d, easing: EASE, fill: 'forwards' });
    prev.el.querySelector('.shade').animate([{ opacity: 0.16 }, { opacity: 0 }], { duration: d, easing: EASE, fill: 'forwards' });
    setTimeout(done, d);
  }
  function back() { if (A.sheetOpen()) { A.closeSheet(); return; } if (stack.length > 1) pop(); else close(); }
  function topEntry() { return stack[stack.length - 1]; }
  function header(title, right, leftAct) {
    return '<header class="tsh"><button class="ib" data-ts="' + (leftAct || 'back') + '" aria-label="' + (leftAct === 'close' ? '關上主題工作室' : '返回') + '">' + svg(leftAct === 'close' ? P.down : P.back) + '</button>' +
      (title ? '<h2>' + esc(title) + '</h2>' : '<span class="sp"></span>') + (right || (title ? '<span class="ib" style="visibility:hidden" aria-hidden="true"></span>' : '')) + '</header>';
  }

  // ---------- 共用片段 ----------
  function thumb(id, w, ctx, i) {
    var L = look(), b = AL.byId(L, id), mm = AT.BYID[b.base], s = SERIES_BY[mm.series], cur = AL.activeId(L) === id, fav = L.favs.indexOf(id) >= 0;
    return '<button class="tsth tsin" data-ts="theme" data-id="' + esc(id) + '" data-ctx="' + esc(ctx || '') + '" style="--d:' + Math.min(i || 0, 12) + '" aria-label="' + esc(b.name + '，' + s.n) + '">' +
      AL.mock(b.t, { w: w, name: '' }) + (cur ? '<span class="use">使用中</span>' : '') + (fav ? '<span class="hrt" aria-label="已收藏">' + svg(P.heart) + '</span>' : '') +
      '<b style="font-family:' + esc(fontOf(b.t.display)) + '">' + esc(b.name) + '</b><small>' + esc(b.custom ? '我的主題・' + mm.name : s.n) + '</small></button>';
  }
  function badges(scope) {
    var L = look(), cur = AL.activeId(L);
    Array.prototype.forEach.call(scope.querySelectorAll('.tsth[data-id]'), function (el) {
      var id = el.getAttribute('data-id'), u = el.querySelector('.use'), h = el.querySelector('.hrt'), mk = el.querySelector('.mk');
      if (id === cur && !u) mk.insertAdjacentHTML('afterend', '<span class="use">使用中</span>');
      if (id !== cur && u) u.remove();
      var fav = L.favs.indexOf(id) >= 0;
      if (fav && !h) el.querySelector('b').insertAdjacentHTML('beforebegin', '<span class="hrt" aria-label="已收藏">' + svg(P.heart) + '</span>');
      if (!fav && h) h.remove();
    });
  }
  function label(t, sub, act, actLabel) { return '<div class="tslabel"><h3>' + esc(t) + '</h3>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + (act ? '<button data-ts="' + act + '">' + esc(actLabel) + '</button>' : '') + '</div>'; }
  function empty(t, sub) { return '<div class="tsempty"><b>' + esc(t) + '</b>' + esc(sub) + '</div>'; }
  function pal(t) { return '<div class="tspal" aria-hidden="true">' + [t.paper, t.sheet, t.ink, t.accent, t.petal].map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</div>'; }
  function burst(btn) {
    if (reduced() || !btn || !btn.getBoundingClientRect) return;
    var r = btn.getBoundingClientRect(), d = document.createElement('div');
    d.className = 'tsburst'; d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = (r.top + r.height / 2) + 'px';
    R.appendChild(d);
    var k = Math.max(window.innerWidth, window.innerHeight) / 14;
    var an = d.animate([{ transform: 'scale(.2)', opacity: 0.45 }, { transform: 'scale(' + k + ')', opacity: 0 }], { duration: 720, easing: 'cubic-bezier(.2,.8,.2,1)' });
    an.onfinish = function () { d.remove(); };
  }
  function listFor(ctx) {
    var L = look();
    if (!ctx) return [];
    if (ctx.indexOf('series:') === 0) return seriesIds(ctx.slice(7));
    if (ctx === 'recent') return L.recent.slice();
    if (ctx === 'favs') return L.favs.slice();
    if (ctx === 'mine') return L.mine.map(function (m) { return m.id; });
    return (ctxLists[ctx] || []).slice();
  }

  // ---------- 首頁：瀏覽／我的／切換／效果 ----------
  var SEGS = [['browse', '瀏覽'], ['mine', '我的'], ['auto', '切換'], ['fx', '效果']];
  function rootHtml() {
    return header('', '<button class="ib" data-ts="search" aria-label="搜尋主題">' + svg(P.search) + '</button>', 'close') +
      '<div class="tsb"><div class="tst-title"><h1>主題工作室</h1><p>39 個系列、780 款主題，配色、紋樣和卡片材質都能再混搭</p></div>' +
      '<div class="tsseg" data-wk-capsule="anima-tsseg" role="tablist" aria-label="主題工作室分頁" style="--si:' + Math.max(0, SEGS.map(function (x) { return x[0]; }).indexOf(seg)) + '"><i></i>' +
      SEGS.map(function (x) { return '<button role="tab" data-ts="seg" data-id="' + x[0] + '" aria-selected="' + (x[0] === seg) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="tspane" role="tabpanel"></div></div>';
  }
  function rootEntry() { return stack[0]; }
  function paintPane(animate, dir) {
    var root = rootEntry(); if (!root) return;
    var el = root.el.querySelector('.tspane');
    if (root.io) { root.io.disconnect(); root.io = null; }
    el.innerHTML = seg === 'mine' ? paneMine() : seg === 'auto' ? paneAuto() : seg === 'fx' ? paneFx() : paneBrowse();
    if (seg === 'browse') lazyFans(root);
    if (animate && !reduced() && el.animate) el.animate([{ opacity: 0, transform: 'translateX(' + (dir || 1) * 16 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
    root.refresh = function () { var sc = root.el.querySelector('.tsb'), y = sc.scrollTop; paintPane(false); sc.scrollTop = y; };
  }
  function setSeg(id) {
    if (id === seg) return;
    var ids = SEGS.map(function (x) { return x[0]; }), dir = ids.indexOf(id) > ids.indexOf(seg) ? 1 : -1;
    seg = id;
    var root = rootEntry(), sg = root.el.querySelector('.tsseg');
    sg.style.setProperty('--si', ids.indexOf(id));
    Array.prototype.forEach.call(sg.querySelectorAll('button'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-id') === id); });
    paintPane(true, dir);
  }

  function paneBrowse() {
    var L = look(), a = AL.active(L), t = a.t, mm = AT.BYID[a.base], s = SERIES_BY[mm.series], h = '';
    var fest = L.auto.mode === 'festival' ? AT.festivalInfo(new Date()) : null;
    var autoN = { daynight: '日夜自動切換中', season: '依季節自動切換中', festival: fest ? '今天是' + fest.name + '・節日自動切換中' : '節日自動切換中', random: '每日隨機中', schedule: '依時段自動切換中' }[L.auto.mode];
    h += '<div class="tshero">' + AL.mock(t, { w: 92 }) +
      '<div class="tx"><small>正在使用</small><b style="font-family:' + esc(fontOf(t.display)) + '">' + esc(a.name) + '</b><small>' + esc(a.custom ? '我的主題・以「' + mm.name + '」混搭' : s.n) + '</small>' +
      (autoN ? '<span class="tsauto">' + svg(P.clock, ' style="width:13px;height:13px"') + esc(autoN) + '</span>' : '') + pal(t) +
      '<div class="row"><button class="btn" data-ts="theme" data-id="' + esc(a.id) + '" data-ctx="cur">看細節</button><button class="btn p" data-ts="mix" data-id="' + esc(a.id) + '">' + svg(P.mix) + '混搭</button></div></div></div>';
    var rec = L.recent.filter(function (id) { return id !== a.id; }).slice(0, 12);
    if (rec.length) h += label('最近用過', '', '') + '<div class="tsrail">' + rec.map(function (id, i) { return thumb(id, 86, 'recent', i); }).join('') + '</div>';
    if (L.favs.length) h += label('收藏', L.favs.length + ' 款', 'seg-mine', '全部') + '<div class="tsrail">' + L.favs.slice(0, 14).map(function (id, i) { return thumb(id, 86, 'favs', i); }).join('') + '</div>';
    h += label('全部系列', '依風格分成 7 類') + '<div class="tsgroups">' + [['all', '全部']].concat(AT.GROUPS).map(function (g) { return '<button class="chip" data-ts="group" data-id="' + g[0] + '" aria-pressed="' + (group === g[0]) + '">' + esc(g[1]) + '</button>'; }).join('') + '</div>';
    h += '<div class="tsgrid" id="tsSeries">' + seriesCards() + '</div>';
    return h;
  }
  function seriesCards() {
    return AT.SERIES.filter(function (s) { return group === 'all' || s.g === group; }).map(function (s, i) {
      return '<button class="tsser tsin" data-ts="series" data-id="' + s.id + '" style="--d:' + Math.min(i, 10) + '"><div class="fan" data-fan="' + s.id + '"><div class="fan-ph"></div></div><b>' + esc(s.n) + '</b><small>' + esc(s.names.slice(0, 3).join('、')) + '…</small></button>';
    }).join('');
  }
  var FAN_PICK = [0, 7, 13];
  function fillFan(el) {
    var sid = el.getAttribute('data-fan'); if (!sid || el.getAttribute('data-done')) return;
    el.setAttribute('data-done', '1');
    var ids = seriesIds(sid);
    el.innerHTML = '<div class="fan-ph"></div>' + FAN_PICK.map(function (k) { var t = AT.compile(ids[k]); return AL.mock(t, { w: 64, name: '' }); }).join('');
  }
  function lazyFans(root) {
    var fans = root.el.querySelectorAll('[data-fan]');
    if (!('IntersectionObserver' in window)) { Array.prototype.forEach.call(fans, fillFan); return; }
    root.io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { fillFan(e.target); root.io.unobserve(e.target); } }); }, { root: root.el.querySelector('.tsb'), rootMargin: '240px 0px' });
    Array.prototype.forEach.call(fans, function (f) { root.io.observe(f); });
  }

  function paneMine() {
    var L = look(), cur = AL.activeId(L), h = '';
    if (L.draft) {
      var dt = AT.compile(L.draft.base, L.draft.ov);
      h += '<div class="tsdraft">' + AL.mock(dt, { w: 54 }) + '<div class="tx"><b>還沒存的混搭草稿</b><small>以「' + esc(AT.BYID[L.draft.base].name) + '」為底・' + esc(fmtDay(L.draft.at)) + '自動保存</small><div class="row"><button class="btn p" data-ts="draft-go">繼續編輯</button><button class="btn" data-ts="draft-drop">捨棄</button></div></div></div>';
    }
    h += label('我的主題', L.mine.length ? L.mine.length + ' 款' : '');
    h += L.mine.length ? '<div class="tsbox">' + L.mine.map(function (m) {
      var t = AT.compile(m.base, m.ov);
      return '<button class="tsmy" data-ts="my" data-id="' + esc(m.id) + '">' + AL.mock(t, { w: 46 }) + '<span class="tx"><b>' + esc(m.name) + '</b><small>以「' + esc(AT.BYID[m.base].name) + '」混搭・' + esc(fmtDay(m.at)) + '</small></span>' + (cur === m.id ? '<span class="use">使用中</span>' : '') + '</button>';
    }).join('') + '</div>' : empty('還沒有自己的主題', '在任何一款主題按「混搭」，改好的配色、紋樣、材質會存在這裡。官方主題不會被改動。');
    h += '<div class="tsrowbtn"><button class="btn" data-ts="imp-file">' + svg('M12 15V4M8 8l4-4 4 4M5 19h14') + '匯入主題檔</button><button class="btn" data-ts="imp-paste">貼上主題 JSON</button></div>';
    h += label('收藏', L.favs.length ? L.favs.length + ' 款' : '');
    h += L.favs.length ? '<div class="tsths s3">' + L.favs.map(function (id, i) { return thumb(id, W3, 'favs', i); }).join('') + '</div>' : empty('還沒有收藏', '打開一款主題，按右上角的愛心就會收進來。收藏的主題也能拿來每日隨機切換。');
    return h;
  }

  var MODES = [
    ['manual', '手動', '一直用你選的那一款', P.hand],
    ['daynight', '日夜', '白天、晚上各用一款，到時間自動換', P.daynight],
    ['season', '四季', '依月份從「四季物語」換上當季的一款', P.leaf],
    ['festival', '節日', '節日當天換上節日限定，其他日子用你選的主題', P.gift],
    ['random', '每日隨機', '每天換一款，可以只從收藏裡挑', P.shuffle],
    ['schedule', '自訂時段', '自己排時間，例如早上一款、深夜一款', P.clock]
  ];
  function slotPick(k, id, labelText, timeName, timeVal) {
    var L = look(), b = id && AL.validId(L, id) ? AL.byId(L, id) : null;
    return '<div class="tsslot"><span>' + esc(labelText) + '</span><button class="pick" data-ts="pick" data-k="' + esc(k) + '">' + (b ? AL.mock(b.t, { w: 30 }) + '<b>' + esc(b.name) + '</b>' : '<b class="muted">挑一款</b>') + '</button>' +
      (timeName ? '<input type="time" data-tsin="' + timeName + '" value="' + esc(timeVal) + '" aria-label="' + esc(labelText) + '開始時間">' : '') + '</div>';
  }
  function paneAuto() {
    var L = look(), m = L.auto.mode, h = '<div style="margin:18px 16px 0">';
    MODES.forEach(function (x) {
      h += '<button class="tsmode" role="radio" aria-checked="' + (m === x[0]) + '" data-ts="mode" data-id="' + x[0] + '"><span class="dot"></span><span style="flex:1"><b>' + x[1] + '</b><small>' + x[2] + '</small></span>' + svg(x[3], ' style="width:22px;height:22px;flex:none;opacity:.7"') + '</button>';
      if (m !== x[0]) return;
      if (m === 'manual') h += '<div class="tscfg">' + slotPick('theme', L.theme, '主題') + '</div>';
      if (m === 'daynight') h += '<div class="tscfg">' + slotPick('day', L.auto.day || L.theme, '白天', 'dayAt', L.auto.dayAt) + slotPick('night', L.auto.night || L.theme, '晚上', 'nightAt', L.auto.nightAt) + '</div>';
      if (m === 'season') h += '<div class="tscfg"><div class="tsfest"><span>春（3–5 月）</span>初春花園、櫻花春日…</div><div class="tsfest"><span>夏（6–8 月）</span>初夏汽水、海邊盛夏…</div><div class="tsfest"><span>秋（9–11 月）</span>秋日楓葉、金色銀杏…</div><div class="tsfest"><span>冬（12–2 月）</span>初雪日記、雪夜小屋…</div></div>';
      if (m === 'festival') {
        var now = new Date(), y = now.getFullYear(), list = AT.festivals(y).concat(AT.festivals(y + 1).map(function (f) { return Object.assign({}, f, { y: y + 1 }); }));
        var up = list.filter(function (f) { var d = new Date(f.y || y, f.m - 1, f.d + 1); return d >= now; }).slice(0, 6);
        h += '<div class="tscfg">' + up.map(function (f) { return '<div class="tsfest"><span>' + f.m + ' 月 ' + f.d + ' 日・' + esc(f.name) + '</span>' + esc(AT.BYID[f.theme].name) + '</div>'; }).join('') + '</div>' +
          '<div class="tscfg">' + slotPick('theme', L.theme, '平常') + '</div>';
      }
      if (m === 'random') h += '<div class="tscfg"><div class="toggle" style="padding:2px 0"><span><b style="font-weight:400">只從收藏裡挑</b><br><small class="muted">' + (L.favs.length ? '收藏了 ' + L.favs.length + ' 款' : '還沒有收藏，會從全部 780 款裡挑') + '</small></span><button class="sw" role="switch" aria-label="只從收藏裡挑" aria-checked="' + !!L.auto.fromFavs + '" data-ts="fromfavs"></button></div></div>';
      if (m === 'schedule') {
        h += '<div class="tscfg">' + (L.auto.slots.length ? L.auto.slots.map(function (s, i) {
          var b = AL.byId(L, s.theme);
          return '<div class="tsslot"><input type="time" data-tsin="slot-at" data-i="' + i + '" value="' + esc(s.at) + '" aria-label="第 ' + (i + 1) + ' 個時段的開始時間"><button class="pick" data-ts="pick" data-k="slot:' + i + '">' + AL.mock(b.t, { w: 30 }) + '<b>' + esc(b.name) + '</b></button><button class="ib" style="width:34px;height:34px" data-ts="slot-del" data-i="' + i + '" aria-label="刪掉這個時段">' + svg(P.x) + '</button></div>';
        }).join('') : '<p class="muted" style="margin:2px 0 6px;font-size:12.5px">還沒有時段。</p>') +
          '<button class="btn" style="margin-top:8px;height:36px;font-size:13px" data-ts="slot-add">' + svg(P.plus) + '新增時段</button></div>';
      }
    });
    h += '</div>';
    var now = AL.active(L);
    h += '<div class="tsnow">' + AL.mock(now.t, { w: 38 }) + '<span><small>現在會用</small><b>' + esc(now.name) + '</b></span></div>';
    return h;
  }

  function paneFx() {
    var L = look(), a = AL.active(L), snd = { pop: '啵', chime: '風鈴', tick: '滴答', blip: '電子嗶' }[a.t.sound] || '輕響';
    var h = label('畫質', '影響背景特效數量和毛玻璃') + '<div class="tsq" style="margin:0 16px">' + [['low', '低', '最省電'], ['mid', '中', '平衡'], ['high', '高', '特效最多']].map(function (x) {
      return '<button data-ts="quality" data-id="' + x[0] + '" aria-pressed="' + (L.quality === x[0]) + '">' + x[1] + '<small>' + x[2] + '</small></button>';
    }).join('') + '</div>';
    h += '<div class="tsbox" style="margin-top:14px">' +
      tog('power', '省電模式', '關掉背景特效、毛玻璃和裝飾的動畫', L.power) +
      tog('reduce', '減少動態', '不播放轉場、特效和裝飾動畫', L.reduce) +
      tog('sound', '按鍵音效', '換分頁、套用主題時發出主題的音效（現在是「' + snd + '」）', L.sound) + '</div>';
    h += label('主題資料') + '<p class="tsnote" style="margin-top:-2px">官方主題是唯讀的：你改的配色、紋樣、材質都另外存成「我的主題」。匯出的設定檔包含我的主題、收藏和自動切換。</p>' +
      '<div class="tsrowbtn"><button class="btn" data-ts="look-export">匯出主題設定</button><button class="btn" data-ts="look-import">匯入主題設定</button></div>';
    return h;
  }
  function tog(k, t, sub, on) {
    return '<div class="toggle"><span><b style="font-weight:400">' + esc(t) + '</b><br><small class="muted" style="font-size:12px">' + esc(sub) + '</small></span><button class="sw" role="switch" aria-label="' + esc(t) + '" aria-checked="' + !!on + '" data-ts="tog" data-k="' + k + '"></button></div>';
  }

  // ---------- 系列 ----------
  function openSeries(sid) {
    var s = SERIES_BY[sid]; if (!s) return;
    var ids = seriesIds(sid);
    var html = header(s.n) + '<div class="tsb"><p class="tsnote" style="margin-top:0">' + esc(GROUP_N[s.g]) + '・20 款，點一款可以試穿、收藏或混搭</p><div class="tsths">' +
      ids.map(function (id, i) { return thumb(id, W2, 'series:' + sid, i); }).join('') + '</div></div>';
    push(makePage(html, 'series'), { kind: 'series', refresh: function (p) { badges(p.el); } });
  }

  // ---------- 搜尋 ----------
  function openSearch() {
    var html = '<header class="tsh"><button class="ib" data-ts="back" aria-label="返回">' + svg(P.back) + '</button><label class="search" style="flex:1">' + svg(P.search, ' style="width:18px;height:18px"') + '<input data-tsin="q" placeholder="主題名稱、系列，例如：櫻花、像素" aria-label="搜尋主題" enterkeyhint="search"></label></header>' +
      '<div class="tsb"><div class="srs"></div></div>';
    push(makePage(html, 'search'), { kind: 'search', n: 60, mount: function (el, e) { paintSearch(e); setTimeout(function () { var i = el.querySelector('input'); if (i) i.focus(); }, 460); }, refresh: function (p) { badges(p.el); } });
  }
  function searchHits(qs) {
    qs = String(qs || '').trim().toLowerCase();
    if (!qs) return [];
    var terms = qs.split(/\s+/);
    return AT.ALL.filter(function (m) { var hay = (m.name + ' ' + m.sn + ' ' + (GROUP_N[m.g] || '')).toLowerCase(); return terms.every(function (x) { return hay.indexOf(x) >= 0; }); }).map(function (m) { return m.id; });
  }
  function paintSearch(e) {
    var el = e.el.querySelector('.srs'), qs = (e.el.querySelector('input') || {}).value || '', hits = searchHits(qs);
    ctxLists.search = hits;
    if (!qs.trim()) { el.innerHTML = '<p class="tsnote">可以搜尋主題名稱、系列或風格，例如「月亮」「Lolita」「玻璃」「節日」。</p>' + label('隨便看看') + '<div class="tsths s3">' + pickRandom(9).map(function (id, i) { return thumb(id, W3, 'search-r', i); }).join('') + '</div>'; return; }
    if (!hits.length) { el.innerHTML = '<p class="tsnote">找不到「' + esc(qs) + '」。換個字試試，例如顏色、季節或系列名稱。</p>'; return; }
    el.innerHTML = '<p class="tsnote">找到 ' + hits.length + ' 款</p><div class="tsths s3">' + hits.slice(0, e.n).map(function (id, i) { return thumb(id, W3, 'search', i); }).join('') + '</div>' +
      (hits.length > e.n ? '<div class="tsrowbtn" style="justify-content:center"><button class="btn" data-ts="more">再看 ' + Math.min(60, hits.length - e.n) + ' 款</button></div>' : '');
  }
  function pickRandom(n) { var out = [], seen = {}; while (out.length < n) { var m = AT.ALL[Math.floor(Math.random() * AT.ALL.length)]; if (!seen[m.id]) { seen[m.id] = 1; out.push(m.id); } } ctxLists['search-r'] = out; return out; }

  // ---------- 主題細節（整頁換成這款主題來試穿） ----------
  function openDetail(id, ctx) {
    var list = listFor(ctx); if (list.indexOf(id) < 0) list = [id];
    var e = { kind: 'detail', id: id, list: list };
    var html = '<canvas class="tsfx" aria-hidden="true"></canvas>' + header('', '<button class="ib tsfav" data-ts="fav" aria-label="收藏" aria-pressed="false">' + svg(P.heart) + '</button>') +
      '<div class="tsb"><div class="tsstage">' + (list.length > 1 ? '<button class="ib nv prev" data-ts="dstep" data-id="-1" aria-label="上一款">' + svg(P.back) + '</button><button class="ib nv next" data-ts="dstep" data-id="1" aria-label="下一款">' + svg(P.next) + '</button>' : '') + '<div class="sl"></div></div><div class="dinfo"></div></div>' +
      '<footer class="tsf"><button class="btn" data-ts="mix" data-id="">' + svg(P.mix) + '混搭</button><button class="btn p" data-ts="apply" data-id="">套用這款</button></footer>';
    push(makePage(html, 'detail'), Object.assign(e, {
      mount: function (el, en) { en.fx = AL.makeFx(el.querySelector('.tsfx')); paintDetail(en, 0); swipe(en); },
      refresh: function (en) { paintDetailState(en); }
    }));
  }
  function paintDetail(e, dir) {
    var L = look(), b = AL.byId(L, e.id), t = b.t, mm = AT.BYID[b.base], s = SERIES_BY[mm.series], el = e.el;
    AL.loadFonts(t);
    setVars(el, t);
    var sl = el.querySelector('.sl'), info = el.querySelector('.dinfo');
    var draw = function () {
      sl.innerHTML = AL.mock(t, { w: 198 });
      var i = e.list.indexOf(e.id);
      var spec = [
        ['字體', esc(AT.FONTS[t.font].n) + (t.display !== t.font ? '／標題 ' + esc(AT.FONTS[t.display].n) : '')],
        ['卡片材質', esc(AT.MATERIALS[t.mat]) + '・圓角 ' + t.radius + 'px' + (t.cardOpacity < 1 ? '・' + Math.round(t.cardOpacity * 100) + '% 不透明' : '')],
        ['背景紋樣', esc((AT.PATTERNS.filter(function (p) { return p.id === t.pattern; })[0] || {}).n || '')],
        ['裝飾圖案', t.motifs.length ? t.motifs.map(function (m) { return '<span class="mi" style="--m:' + esc(AT.motifMask(m)) + ';display:inline-block;width:18px;height:18px;background:var(--deco);-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat" title="' + esc((AT.MOTIFS.filter(function (x) { return x.id === m; })[0] || {}).n || '') + '"></span>'; }).join('') : '無'],
        ['頭像框', esc(AT.FRAMES[t.frame])], ['動態特效', esc(AT.FX[t.fx])], ['導覽列', esc(AT.NAVS[t.nav])], ['按鈕', esc(AT.BTNS[t.btn])], ['播放器', esc(AT.MUSIC[t.music])],
        ['分享卡', esc((window.AnimaCards.TEMPLATES.filter(function (x) { return x.id === t.cardTpl; })[0] || {}).n || '')]
      ];
      info.innerHTML = '<div class="tsname"><h1 style="font-family:' + esc(fontOf(t.display)) + '">' + esc(b.name) + '</h1><p>' + esc(b.custom ? '我的主題・以「' + mm.name + '」混搭' : s.n + '・' + GROUP_N[s.g]) + '</p>' +
        (e.list.length > 1 ? '<div class="cnt">' + (i + 1) + ' / ' + e.list.length + '</div>' : '') + '</div>' +
        '<div class="tsswatch">' + [['底色', t.paper], ['卡片', t.sheet], ['文字', t.ink], ['重點', t.accent], ['點綴', t.petal]].map(function (x) { return '<div><i style="background:' + x[1] + '"></i>' + x[0] + '<code>' + x[1] + '</code></div>'; }).join('') + '</div>' +
        '<dl class="tsspec">' + spec.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>' +
        '<p class="tslic">主題代號 ' + esc(b.custom ? b.id : 'ANM-' + mm.id) + '・第 ' + (t.v || 1) + ' 版・作者 ' + esc(b.custom ? '你' : t.author) + '<br>' + esc(b.custom ? '你的混搭會跟著帳號同步，也可以匯出成主題檔分享。' : t.license) + '</p>';
      paintDetailState(e);
      e.fx.set(t, { quality: q(), off: reduced() || look().power, scale: 0.8 });
    };
    if (!dir || reduced() || !sl.animate) { draw(); return; }
    var out = sl.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(' + (-dir * 46) + 'px) rotate(' + (-dir * 4) + 'deg)', opacity: 0 }], { duration: 150, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
    out.onfinish = function () {
      draw(); out.cancel();
      sl.animate([{ transform: 'translateX(' + (dir * 46) + 'px) rotate(' + (dir * 4) + 'deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,1.2,.4,1)' });
      info.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 260 });
    };
  }
  function paintDetailState(e) {
    var L = look(), el = e.el, fav = L.favs.indexOf(e.id) >= 0, cur = AL.activeId(L) === e.id;
    var fb = el.querySelector('[data-ts="fav"]'); fb.setAttribute('aria-pressed', fav); fb.setAttribute('aria-label', fav ? '取消收藏' : '收藏'); fb.setAttribute('data-id', e.id);
    el.querySelector('[data-ts="mix"]').setAttribute('data-id', e.id);
    var ap = el.querySelector('[data-ts="apply"]'); ap.setAttribute('data-id', e.id);
    ap.innerHTML = cur ? svg(P.check) + '使用中' : '套用這款';
    ap.disabled = cur;
  }
  function stepDetail(e, dir) {
    var i = e.list.indexOf(e.id); if (i < 0 || e.list.length < 2) return;
    e.id = e.list[(i + dir + e.list.length) % e.list.length];
    paintDetail(e, dir);
    if (look().sound) AL.sound('tick');
  }
  function swipe(e) {
    var st = e.el.querySelector('.tsstage'), x0 = 0, y0 = 0, dx = 0, on = false, lock = '';
    st.addEventListener('pointerdown', function (ev) { if (ev.target.closest('button')) return; on = true; lock = ''; x0 = ev.clientX; y0 = ev.clientY; dx = 0; });
    st.addEventListener('pointermove', function (ev) {
      if (!on) return;
      var mx = ev.clientX - x0, my = ev.clientY - y0;
      if (!lock && (Math.abs(mx) > 8 || Math.abs(my) > 8)) lock = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (lock !== 'x') return;
      dx = mx;
      var sl = e.el.querySelector('.sl'); sl.style.transform = 'translateX(' + dx * 0.55 + 'px) rotate(' + dx * 0.02 + 'deg)';
    });
    var end = function () {
      if (!on) return; on = false;
      var sl = e.el.querySelector('.sl');
      if (lock === 'x' && Math.abs(dx) > 54 && e.list.length > 1) { sl.style.transform = ''; stepDetail(e, dx < 0 ? 1 : -1); }
      else if (sl.style.transform) { var from = sl.style.transform; sl.style.transform = ''; if (sl.animate && !reduced()) sl.animate([{ transform: from }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)' }); }
    };
    st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end); st.addEventListener('pointerleave', end);
  }

  // ---------- 套用、收藏 ----------
  function applyTheme(id, btn) {
    var L = look(); if (!AL.validId(L, id)) return;
    var wasAuto = L.auto.mode !== 'manual';
    L.theme = id;
    L.recent = [id].concat(L.recent.filter(function (x) { return x !== id; })).slice(0, 16);
    if (wasAuto) L.auto.mode = 'manual';
    saveLook();
    A.applyLook();
    burst(btn); vibrate();
    if (L.sound) AL.sound(AL.byId(L, id).t.sound);
    A.toast('已套用「' + AL.byId(L, id).name + '」' + (wasAuto ? '，自動切換改成手動' : ''));
    refreshAll();
  }
  function toggleFav(id, btn) {
    var L = look(), i = L.favs.indexOf(id);
    if (i >= 0) L.favs.splice(i, 1); else L.favs.unshift(id);
    L.favs = L.favs.slice(0, 300);
    saveLook(); vibrate();
    if (L.sound && i < 0) AL.sound('pop');
    A.toast(i >= 0 ? '已取消收藏' : '已收藏');
    refreshAll();
  }
  function refreshAll() { stack.forEach(function (p) { if (p.refresh) p.refresh(p); }); }

  // ---------- 混搭 ----------
  var MX = null;
  function mixT() { return AT.compile(MX.base, MX.ov); }
  function dirty() { return JSON.stringify(AT.cleanOv(MX.ov)) !== MX.saved; }
  function openMix(id, draft) {
    var L = look();
    if (draft) MX = { base: draft.base, ov: JSON.parse(JSON.stringify(draft.ov || {})), edit: draft.edit || '', name: draft.name || '' };
    else {
      var b = AL.byId(L, id);
      if (b.custom) { var m = L.mine.filter(function (x) { return x.id === b.id; })[0]; MX = { base: m.base, ov: JSON.parse(JSON.stringify(m.ov)), edit: m.id, name: m.name }; }
      else MX = { base: b.id, ov: {}, edit: '', name: '' };
    }
    var saved = MX.edit ? (L.mine.filter(function (x) { return x.id === MX.edit; })[0] || {}).ov : null;
    MX.saved = JSON.stringify(AT.cleanOv(saved || {}));
    if (!MX.edit) MX.saved = '{}';
    MX.hist = []; MX.fut = [];
    Object.keys(AT.FONTS).forEach(function (f) { AL.loadFonts({ font: f, display: f }); });
    var html = '<canvas class="tsfx" aria-hidden="true"></canvas>' +
      header('混搭', '<button class="ib" data-ts="undo" aria-label="復原">' + svg(P.undo) + '</button><button class="ib" data-ts="redo" aria-label="重做">' + svg(P.redo) + '</button>') +
      '<div class="tsb"><div class="tsmixpv"><div class="pvm"></div><div class="meta"><b></b><small class="mxs"></small><div class="row"><button class="btn" data-ts="mreset">' + svg(P.reset) + '全部重設</button></div></div></div><div class="mxb"></div></div>' +
      '<footer class="tsf"><button class="btn ic" data-ts="mcopy" aria-label="複製主題 JSON">' + svg(P.copy) + '</button><button class="btn" data-ts="msave">' + (MX.edit ? '儲存修改' : '存成我的主題') + '</button><button class="btn p" data-ts="mapply">套用</button></footer>';
    push(makePage(html, 'mix'), {
      kind: 'mix',
      mount: function (el, e) { e.fx = AL.makeFx(el.querySelector('.tsfx')); el.querySelector('.mxb').innerHTML = mixBody(); updateMix(e, true); },
      leave: function () {
        var L2 = look();
        if (MX && dirty()) { L2.draft = { base: MX.base, ov: AT.cleanOv(MX.ov), edit: MX.edit, name: MX.name, at: Date.now() }; saveLook(); A.toast('草稿已自動保存，在「我的」可以繼續'); }
        else if (L2.draft) { L2.draft = null; saveLook(); }
        MX = null;
      }
    });
  }
  function mixEntry() { var e = topEntry(); return e && e.kind === 'mix' ? e : null; }
  function sug(k) {
    var B = AT.compile(MX.base), a = B.accent, p = B.petal, h = AT.hueOf(a), hp = AT.hueOf(p);
    var L = {
      paper: [B.paper, '#FFFFFF', AT.mix('#FFFFFF', a, 0.1), AT.mix('#FFFFFF', p, 0.18), '#F6F1E7', '#EEF2F7', AT.hsl2hex(h, 28, 12), '#121216'],
      sheet: [B.sheet, '#FFFFFF', AT.mix(B.paper, '#FFFFFF', 0.5), AT.mix('#FFFFFF', a, 0.07), AT.mix('#FFFFFF', p, 0.12), '#FFFDF7', AT.hsl2hex(h, 20, 17), '#1C1C22'],
      accent: [B.accent, B.petal, AT.hsl2hex((h + 30) % 360, 65, 52), AT.hsl2hex((h + 330) % 360, 65, 52), AT.hsl2hex((h + 180) % 360, 58, 48), '#E25E9A', '#3D6BFF', '#2FA36B', '#E8963A', '#8B5CF6'],
      petal: [B.petal, B.accent, AT.mix(p, '#FFFFFF', 0.4), AT.hsl2hex((hp + 180) % 360, 70, 70), '#FFD23F', '#FF9EC4', '#9AD0FF', '#B9F3C9', '#FFFFFF']
    }[k];
    var seen = {};
    return L.filter(function (c) { c = c.toUpperCase(); if (seen[c]) return false; seen[c] = 1; return true; }).map(function (c) { return c.toUpperCase(); });
  }
  var COMMON_MOTIFS = ['bow', 'heart', 'star', 'flower', 'moon', 'sakura', 'cloud', 'leaf', 'butterfly', 'crown', 'gem', 'note', 'snow', 'cat', 'rabbit', 'bear', 'strawberry', 'cherry', 'cup', 'planet', 'sparkle', 'cross', 'rose', 'pixheart'];
  function mixBody() {
    var t = mixT(), B = AT.compile(MX.base), h = '';
    h += '<div class="tsgrp"><h3>配色<small>文字顏色會自動配合背景，確保讀得清楚</small></h3>' + [['paper', '背景'], ['sheet', '卡片'], ['accent', '重點'], ['petal', '點綴']].map(function (x) {
      return '<div class="tscol"><span>' + x[1] + '</span><div class="sws">' + sug(x[0]).map(function (c) { return '<button class="tssw" data-ts="mset" data-k="' + x[0] + '" data-v="' + c + '" style="background:' + c + '" aria-label="' + x[1] + ' ' + c + '"></button>'; }).join('') +
        '<label class="tscust" title="自訂顏色"><input type="color" data-tsin="mcolor" data-k="' + x[0] + '" aria-label="自訂' + x[1] + '顏色"></label></div></div>';
    }).join('') + '</div>';
    h += '<div class="tsgrp"><h3>背景紋樣</h3><div class="tschips" data-row="pattern">' + patChips(t) + '</div>' + range('patAlpha', '紋樣濃淡', 0, 30, Math.round((t.patAlpha || 0) * 100), '%') + '</div>';
    var mine = B.motifs.slice(), more = MX.moreMotifs;
    var mlist = mine.concat(COMMON_MOTIFS.filter(function (m) { return mine.indexOf(m) < 0; }));
    if (more) mlist = mlist.concat(AT.MOTIFS.map(function (m) { return m.id; }).filter(function (m) { return mlist.indexOf(m) < 0; }));
    var MN = {}; AT.MOTIFS.forEach(function (m) { MN[m.id] = m.n; });
    h += '<div class="tsgrp"><h3>裝飾圖案<small>最多選兩個，第一個最大</small><button data-ts="mmore">' + (more ? '收起' : '更多圖案') + '</button></h3><div class="tschips"><button class="tsc" data-ts="mset" data-k="motifs" data-v="">無</button>' +
      mlist.map(function (m) { return '<button class="tsc" data-ts="mset" data-k="motifs" data-v="' + m + '"><span class="mi" style="--m:' + esc(AT.motifMask(m)) + '"></span>' + esc(MN[m] || m) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="tsgrp"><h3>卡片</h3><div class="tschips">' + Object.keys(AT.MATERIALS).map(function (k) { return '<button class="tsc big tsmat" data-ts="mset" data-k="mat" data-v="' + k + '" data-m="' + k + '"><i></i>' + esc(AT.MATERIALS[k]) + '</button>'; }).join('') + '</div>' +
      range('cardOpacity', '不透明度', 30, 100, Math.round((t.cardOpacity || 1) * 100), '%') + range('radius', '圓角', 0, 32, t.radius, 'px') + '</div>';
    h += '<div class="tsgrp"><h3>頭像框</h3><div class="tschips">' + Object.keys(AT.FRAMES).map(function (k) { return '<button class="tsc big tsfr" data-ts="mset" data-k="frame" data-v="' + k + '" data-f="' + k + '"><span class="mk-avf"><span class="mk-ava"></span></span>' + esc(AT.FRAMES[k]) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="tsgrp"><h3>動態特效<small>在這一頁的背景就能看到</small></h3><div class="tschips">' + Object.keys(AT.FX).map(function (k) { return '<button class="tsc" data-ts="mset" data-k="fx" data-v="' + k + '">' + esc(AT.FX[k]) + '</button>'; }).join('') + '</div></div>';
    h += '<div class="tsgrp"><h3>字體</h3><p class="muted" style="margin:0 2px 8px;font-size:12px">內文</p><div class="tschips">' + Object.keys(AT.FONTS).map(function (k) { return fontChip('font', k); }).join('') + '</div>' +
      '<p class="muted" style="margin:14px 2px 8px;font-size:12px">標題與藝術字</p><div class="tschips">' + Object.keys(AT.FONTS).map(function (k) { return fontChip('display', k); }).join('') + '</div></div>';
    h += '<div class="tsgrp"><h3>版式</h3>' + optRow('導覽列', 'nav', AT.NAVS) + optRow('按鈕', 'btn', AT.BTNS) + optRow('播放器', 'music', AT.MUSIC) + '</div>';
    return h;
  }
  function patChips(t) {
    return AT.PATTERNS.map(function (p) {
      var pp = AT.pattern(p.id, t.patColor, Math.max(0.2, (t.patAlpha || 0.1) * 2));
      var st = 'background-color:' + t.paper + ';background-image:' + pp.img + ';background-size:' + pp.size + (pp.pos ? ';background-position:' + pp.pos : '');
      return '<button class="tsc" data-ts="mset" data-k="pattern" data-v="' + p.id + '"><i class="pt" style="' + esc(st) + '"></i>' + esc(p.n) + '</button>';
    }).join('');
  }
  function fontChip(k, f) { return '<button class="tsc big tsfont" data-ts="mset" data-k="' + k + '" data-v="' + f + '"><b style="font-family:' + esc(AT.FONTS[f].f) + '">小窩 Aa</b>' + esc(AT.FONTS[f].n) + '</button>'; }
  function optRow(label, k, map) { return '<p class="muted" style="margin:6px 2px 8px;font-size:12px">' + label + '</p><div class="tschips" style="margin-bottom:8px">' + Object.keys(map).map(function (v) { return '<button class="tsc" data-ts="mset" data-k="' + k + '" data-v="' + v + '">' + esc(map[v]) + '</button>'; }).join('') + '</div>'; }
  function range(k, label, min, max, val, unit) { return '<div class="tsrange"><span>' + label + '</span><input type="range" min="' + min + '" max="' + max + '" step="1" value="' + val + '" data-tsin="mrange" data-k="' + k + '" aria-label="' + label + '"><output data-out="' + k + '">' + val + unit + '</output></div>'; }
  var lastPatKey = '';
  function updateMix(e, first) {
    e = e || mixEntry(); if (!e || !MX) return;
    var t = mixT(), el = e.el;
    setVars(el, t);
    el.querySelector('.pvm').innerHTML = AL.mock(t, { w: 104 });
    var n = Object.keys(AT.cleanOv(MX.ov)).length;
    el.querySelector('.tsmixpv b').textContent = MX.edit ? MX.name : '以「' + AT.BYID[MX.base].name + '」為底';
    el.querySelector('.mxs').textContent = (n ? '改了 ' + n + ' 項' : '還沒有改動') + (dirty() ? '・草稿會自動保存' : '');
    Array.prototype.forEach.call(el.querySelectorAll('[data-ts="mset"]'), function (b) {
      var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'), on;
      if (k === 'motifs') { on = v === '' ? !t.motifs.length : t.motifs.indexOf(v) >= 0; var em = b.querySelector('em'), ix = t.motifs.indexOf(v); if (ix >= 0 && t.motifs.length > 1) { if (!em) b.insertAdjacentHTML('beforeend', '<em></em>'); b.querySelector('em').textContent = ix + 1; } else if (em) em.remove(); }
      else if (/^(paper|sheet|accent|petal)$/.test(k)) on = String(t[k]).toUpperCase() === v;
      else on = String(t[k]) === v;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    Array.prototype.forEach.call(el.querySelectorAll('input[data-tsin="mcolor"]'), function (i) { if (document.activeElement !== i) i.value = String(t[i.getAttribute('data-k')]).toLowerCase(); });
    var vals = { patAlpha: [Math.round((t.patAlpha || 0) * 100), '%'], cardOpacity: [Math.round((t.cardOpacity || 1) * 100), '%'], radius: [t.radius, 'px'] };
    Object.keys(vals).forEach(function (k) { var o = el.querySelector('[data-out="' + k + '"]'), i = el.querySelector('input[data-k="' + k + '"]'); if (o) o.textContent = vals[k][0] + vals[k][1]; if (i && document.activeElement !== i) i.value = vals[k][0]; });
    var pk = t.paper + t.patColor + Math.round((t.patAlpha || 0) * 100);
    if (pk !== lastPatKey) { lastPatKey = pk; var row = el.querySelector('[data-row="pattern"]'); if (row && !first) { row.innerHTML = patChips(t); updateMixPressed(el, t, 'pattern'); } }
    el.querySelector('[data-ts="undo"]').disabled = !MX.hist.length;
    el.querySelector('[data-ts="redo"]').disabled = !MX.fut.length;
    AL.loadFonts(t);
    e.fx.set(t, { quality: q(), off: reduced() || look().power, scale: 0.8 });
    if (!first) draftSoon();
  }
  function updateMixPressed(el, t, k) { Array.prototype.forEach.call(el.querySelectorAll('[data-ts="mset"][data-k="' + k + '"]'), function (b) { b.setAttribute('aria-pressed', String(t[k]) === b.getAttribute('data-v') ? 'true' : 'false'); }); }
  var draftT = 0;
  function draftSoon() {
    clearTimeout(draftT);
    draftT = setTimeout(function () {
      if (!MX) return;
      var L = look();
      L.draft = dirty() ? { base: MX.base, ov: AT.cleanOv(MX.ov), edit: MX.edit, name: MX.name, at: Date.now() } : null;
      saveLook();
    }, 500);
  }
  function mixSet(patch, noHist) {
    if (!MX) return;
    if (!noHist) { MX.hist.push(JSON.stringify(MX.ov)); if (MX.hist.length > 80) MX.hist.shift(); MX.fut = []; }
    Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete MX.ov[k]; else MX.ov[k] = patch[k]; });
    MX.ov = AT.cleanOv(MX.ov);
    updateMix();
  }
  function mixPick(k, v) {
    var t = mixT();
    if (k === 'motifs') {
      var m = t.motifs.slice();
      if (!v) m = [];
      else if (m.indexOf(v) >= 0) m.splice(m.indexOf(v), 1);
      else { m.unshift(v); m = m.slice(0, 2); }
      mixSet({ motifs: m });
      return;
    }
    var p = {}; p[k] = v; mixSet(p);
  }
  function undo() { if (!MX || !MX.hist.length) return; MX.fut.push(JSON.stringify(MX.ov)); MX.ov = JSON.parse(MX.hist.pop()); updateMix(); }
  function redo() { if (!MX || !MX.fut.length) return; MX.hist.push(JSON.stringify(MX.ov)); MX.ov = JSON.parse(MX.fut.pop()); updateMix(); }
  function themeJson(name, base, ov) {
    var t = AT.compile(base, ov);
    return JSON.stringify({ app: 'ANIMA', kind: 'theme', v: 1, name: name, base: base, baseName: AT.BYID[base].name, ov: AT.cleanOv(ov),
      tokens: { paper: t.paper, sheet: t.sheet, ink: t.ink, soft: t.soft, accent: t.accent, petal: t.petal, pattern: t.pattern, motifs: t.motifs, mat: t.mat, cardOpacity: t.cardOpacity, radius: t.radius, frame: t.frame, fx: t.fx, font: t.font, display: t.display, nav: t.nav, btn: t.btn, music: t.music },
      exported: new Date().toISOString() }, null, 2);
  }
  function copyText(text, okMsg) {
    var fallback = function () { A.openSheet('複製主題 JSON', '<div class="fm"><textarea class="ta" style="min-height:220px;font:12px/1.5 ui-monospace,Menlo,monospace" readonly aria-label="主題 JSON">' + esc(text) + '</textarea><p class="muted" style="font-size:12px">長按全選後複製。</p></div>', '<button class="btn p" data-act="close">好了</button>'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { A.toast(okMsg); }, fallback);
    else fallback();
  }
  function saveMix(andApply, btn) {
    if (!MX) return;
    var L = look(), ov = AT.cleanOv(MX.ov);
    var finish = function (id, msg) {
      MX.saved = JSON.stringify(ov); L.draft = null; saveLook();
      var e = mixEntry(); if (e) { e.el.querySelector('[data-ts="msave"]').textContent = '儲存修改'; updateMix(e, true); }
      if (andApply) applyTheme(id, btn); else { A.toast(msg); refreshAll(); }
    };
    if (MX.edit) {
      var m = L.mine.filter(function (x) { return x.id === MX.edit; })[0];
      if (m) { m.ov = ov; m.at = Date.now(); finish(m.id, '已儲存修改'); return; }
      MX.edit = '';
    }
    var def = AT.BYID[MX.base].name + '・混搭';
    var make = function (name) {
      var item = { id: 'my-' + uid(), name: String(name || def).trim().slice(0, 30) || def, base: MX.base, ov: ov, at: Date.now() };
      L.mine.unshift(item); MX.edit = item.id; MX.name = item.name;
      finish(item.id, '已存成「' + item.name + '」');
    };
    if (andApply) { make(def); return; }
    A.openSheet('存成我的主題', '<div class="fm"><label><span class="fl">主題名稱</span><input class="in" id="tsName" maxlength="30" value="' + esc(def) + '"></label><p class="muted" style="font-size:12px;line-height:1.6">只存你改動的部分，官方的「' + esc(AT.BYID[MX.base].name) + '」不會被改到。</p></div>',
      '<button class="btn" data-act="close">取消</button><button class="btn p" data-ts="name-ok">儲存</button>');
    pendingName = function (name) { A.closeSheet(); make(name); };
    setTimeout(function () { var i = document.getElementById('tsName'); if (i) { i.focus(); i.select(); } }, 380);
  }
  var pendingName = null;

  // ---------- 我的主題：動作 ----------
  function myItem(id) { return look().mine.filter(function (x) { return x.id === id; })[0]; }
  function myMenu(id) {
    var m = myItem(id); if (!m) return;
    var b = function (act, label, cls) { return '<button class="btn' + (cls ? ' ' + cls : '') + '" style="width:100%;justify-content:flex-start" data-ts="' + act + '" data-id="' + esc(id) + '">' + label + '</button>'; };
    A.openSheet(m.name, '<div class="fm" style="display:grid;gap:10px;padding-top:6px">' + b('my-apply', '套用', 'p') + b('my-edit', '編輯混搭') + b('my-rename', '重新命名') + b('my-dup', '複製一份') + b('my-export', '匯出主題檔') + b('my-copy', '複製主題 JSON') + b('my-del', '刪除', 'warn') + '</div>', '');
  }
  function forget(id, fallback) {
    var L = look();
    L.favs = L.favs.filter(function (x) { return x !== id; });
    L.recent = L.recent.filter(function (x) { return x !== id; });
    if (L.theme === id) L.theme = fallback;
    if (L.auto.day === id) L.auto.day = '';
    if (L.auto.night === id) L.auto.night = '';
    L.auto.slots = L.auto.slots.filter(function (s) { return s.theme !== id; });
    if (L.draft && L.draft.edit === id) L.draft.edit = '';
  }
  function importTheme(obj) {
    if (!obj || obj.app !== 'ANIMA' || obj.kind !== 'theme') { A.toast('這不是 ANIMA 的主題檔'); return false; }
    if (!AT.BYID[obj.base]) { A.toast('主題檔裡的基礎主題找不到'); return false; }
    var L = look(), item = { id: 'my-' + uid(), name: String(obj.name || '匯入的主題').slice(0, 30), base: obj.base, ov: AT.cleanOv(obj.ov), at: Date.now() };
    L.mine.unshift(item); saveLook();
    A.toast('已匯入「' + item.name + '」'); refreshAll();
    return true;
  }

  // ---------- 挑主題（自動切換用） ----------
  function openPicker(title, cb) {
    var html = header(title) + '<div class="tsb"><div class="tssearch"><label class="search">' + svg(P.search, ' style="width:18px;height:18px"') + '<input data-tsin="pq" placeholder="搜尋全部 780 款" aria-label="搜尋主題"></label></div><div class="pkl"></div></div>';
    push(makePage(html, 'pick'), { kind: 'pick', cb: cb, mount: function (el, e) { paintPicker(e); } });
  }
  function pickRow(id) { var b = AL.byId(look(), id), mm = AT.BYID[b.base]; return '<button class="tspick" data-ts="pick-one" data-id="' + esc(id) + '">' + AL.mock(b.t, { w: 34 }) + '<span><b>' + esc(b.name) + '</b><small>' + esc(b.custom ? '我的主題' : SERIES_BY[mm.series].n) + '</small></span></button>'; }
  function paintPicker(e) {
    var L = look(), qs = (e.el.querySelector('input') || {}).value || '', el = e.el.querySelector('.pkl'), h = '';
    if (qs.trim()) {
      var hits = searchHits(qs).slice(0, 50), mine = L.mine.filter(function (m) { return m.name.toLowerCase().indexOf(qs.trim().toLowerCase()) >= 0; }).map(function (m) { return m.id; });
      var all = mine.concat(hits);
      h = all.length ? '<div class="tsbox" style="margin-top:12px">' + all.map(pickRow).join('') + '</div>' : '<p class="tsnote">找不到「' + esc(qs) + '」</p>';
    } else {
      var sec = function (t, ids) { ids = ids.filter(function (id, i, a) { return AL.validId(L, id) && a.indexOf(id) === i; }); return ids.length ? label(t) + '<div class="tsbox">' + ids.map(pickRow).join('') + '</div>' : ''; };
      h = sec('目前', [AL.activeId(L)]) + sec('收藏', L.favs.slice(0, 30)) + sec('我的主題', L.mine.map(function (m) { return m.id; })) + sec('最近用過', L.recent) +
        '<p class="tsnote">也可以在上面搜尋全部 780 款，例如「夜」「星空」「和風」。</p>';
    }
    el.innerHTML = h;
  }
  function pickFor(k) {
    var L = look();
    var title = k === 'day' ? '白天用哪一款' : k === 'night' ? '晚上用哪一款' : k === 'theme' ? '挑一款主題' : '這個時段用哪一款';
    openPicker(title, function (id) {
      if (k === 'day') L.auto.day = id;
      else if (k === 'night') L.auto.night = id;
      else if (k === 'theme') { L.theme = id; L.recent = [id].concat(L.recent.filter(function (x) { return x !== id; })).slice(0, 16); }
      else if (k.indexOf('slot:') === 0) { var s = L.auto.slots[+k.slice(5)]; if (s) s.theme = id; }
      saveLook(); A.applyLook();
    });
  }

  // ---------- 事件 ----------
  function onClick(ev) {
    var b = ev.target.closest && ev.target.closest('[data-ts]');
    if (!b || !R.contains(b) || b.disabled) return;
    var a = b.getAttribute('data-ts'), id = b.getAttribute('data-id') || '', L = look();
    switch (a) {
      case 'close': close(); break;
      case 'back': pop(); break;
      case 'seg': setSeg(id); if (L.sound) AL.sound('tick'); break;
      case 'seg-mine': setSeg('mine'); break;
      case 'group': {
        group = id;
        var root = rootEntry(), gs = root.el.querySelector('.tsgroups');
        Array.prototype.forEach.call(gs.querySelectorAll('[data-ts="group"]'), function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-id') === id); });
        var grid = root.el.querySelector('#tsSeries'); grid.innerHTML = seriesCards();
        if (root.io) root.io.disconnect(); lazyFans(root);
        break;
      }
      case 'search': openSearch(); break;
      case 'more': { var e = topEntry(); e.n += 60; paintSearch(e); badges(e.el); break; }
      case 'series': openSeries(id); break;
      case 'theme': openDetail(id, b.getAttribute('data-ctx')); break;
      case 'dstep': { var de = topEntry(); if (de && de.kind === 'detail') stepDetail(de, +id); break; }
      case 'fav': toggleFav(id, b); break;
      case 'apply': applyTheme(id, b); break;
      case 'mix': if (id) openMix(id); break;
      // 混搭
      case 'mset': mixPick(b.getAttribute('data-k'), b.getAttribute('data-v')); if (L.sound) AL.sound('tick'); break;
      case 'mmore': { MX.moreMotifs = !MX.moreMotifs; var me = mixEntry(); var sc = me.el.querySelector('.tsb'), y = sc.scrollTop; me.el.querySelector('.mxb').innerHTML = mixBody(); updateMix(me, true); sc.scrollTop = y; break; }
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'mreset': if (Object.keys(MX.ov).length) { mixSet({ paper: null, sheet: null, ink: null, soft: null, accent: null, petal: null, decoColor: null, patColor: null, pattern: null, mat: null, frame: null, fx: null, font: null, display: null, nav: null, btn: null, music: null, motifs: null, cardOpacity: null, radius: null, patAlpha: null }); A.toast('已重設，可以按復原'); } break;
      case 'mcopy': copyText(themeJson(MX.name || AT.BYID[MX.base].name + '・混搭', MX.base, MX.ov), '已複製主題 JSON'); break;
      case 'msave': saveMix(false, b); break;
      case 'mapply': saveMix(true, b); break;
      case 'name-ok': { var inp = document.getElementById('tsName'); if (pendingName) { var f = pendingName; pendingName = null; f(inp ? inp.value : ''); } break; }
      // 草稿
      case 'draft-go': if (L.draft) openMix(null, L.draft); break;
      case 'draft-drop': L.draft = null; saveLook(); paintPane(false); A.toast('草稿已捨棄'); break;
      // 我的主題
      case 'my': myMenu(id); break;
      case 'my-apply': A.closeSheet(); applyTheme(id, null); break;
      case 'my-edit': A.closeSheet(); setTimeout(function () { openMix(id); }, 200); break;
      case 'my-rename': {
        var m = myItem(id); if (!m) break;
        A.openSheet('重新命名', '<div class="fm"><label><span class="fl">主題名稱</span><input class="in" id="tsName" maxlength="30" value="' + esc(m.name) + '"></label></div>', '<button class="btn" data-act="close">取消</button><button class="btn p" data-ts="name-ok">儲存</button>');
        pendingName = function (name) { name = String(name || '').trim().slice(0, 30); if (name) { m.name = name; saveLook(); A.applyLook(); refreshAll(); A.toast('已改名'); } A.closeSheet(); };
        setTimeout(function () { var i = document.getElementById('tsName'); if (i) { i.focus(); i.select(); } }, 380);
        break;
      }
      case 'my-dup': { var m2 = myItem(id); if (!m2) break; L.mine.unshift({ id: 'my-' + uid(), name: (m2.name + '（副本）').slice(0, 30), base: m2.base, ov: JSON.parse(JSON.stringify(m2.ov)), at: Date.now() }); saveLook(); A.closeSheet(); refreshAll(); A.toast('已複製一份'); break; }
      case 'my-export': { var m3 = myItem(id); if (!m3) break; A.download('anima-主題-' + m3.name.replace(/[\\/:*?"<>|]/g, '') + '.json', themeJson(m3.name, m3.base, m3.ov)); A.closeSheet(); break; }
      case 'my-copy': { var m4 = myItem(id); if (!m4) break; A.closeSheet(); copyText(themeJson(m4.name, m4.base, m4.ov), '已複製主題 JSON'); break; }
      case 'my-del': {
        var m5 = myItem(id); if (!m5) break;
        A.confirmSheet('刪除我的主題', '確定刪除「' + m5.name + '」？用到它的自動切換也會一起拿掉。', '刪除', function () {
          var L2 = look(); L2.mine = L2.mine.filter(function (x) { return x.id !== id; }); forget(id, m5.base); saveLook(); A.closeSheet(); A.applyLook(); refreshAll(); A.toast('已刪除');
        });
        break;
      }
      case 'imp-file': A.pickJson(function (obj) { if (obj) importTheme(obj); }); break;
      case 'imp-paste':
        A.openSheet('貼上主題 JSON', '<div class="fm"><textarea class="ta" id="tsPaste" style="min-height:200px;font:12px/1.5 ui-monospace,Menlo,monospace" placeholder="{ &quot;app&quot;: &quot;ANIMA&quot;, &quot;kind&quot;: &quot;theme&quot;, … }" aria-label="主題 JSON"></textarea></div>', '<button class="btn" data-act="close">取消</button><button class="btn p" data-ts="imp-paste-ok">匯入</button>');
        break;
      case 'imp-paste-ok': { var ta = document.getElementById('tsPaste'), obj = null; try { obj = JSON.parse(ta ? ta.value : ''); } catch (e) { obj = null; } if (!obj) { A.toast('讀不懂這段文字，請貼上完整的主題 JSON'); break; } if (importTheme(obj)) A.closeSheet(); break; }
      // 自動切換
      case 'mode': L.auto.mode = id; saveLook(); A.applyLook(); paintPane(false); if (L.sound) AL.sound('tick'); break;
      case 'pick': pickFor(b.getAttribute('data-k')); break;
      case 'pick-one': { var pe = topEntry(); if (pe && pe.kind === 'pick') { var cb = pe.cb; pop(); setTimeout(function () { cb(id); refreshAll(); }, 30); } break; }
      case 'slot-add': L.auto.slots.push({ at: L.auto.slots.length ? '18:00' : '08:00', theme: AL.activeId(L) }); L.auto.slots = L.auto.slots.slice(0, 12); saveLook(); paintPane(false); break;
      case 'slot-del': L.auto.slots.splice(+b.getAttribute('data-i'), 1); saveLook(); A.applyLook(); paintPane(false); break;
      case 'fromfavs': L.auto.fromFavs = !L.auto.fromFavs; saveLook(); A.applyLook(); paintPane(false); break;
      // 效果
      case 'quality': L.quality = id; saveLook(); A.applyLook(); paintPane(false); break;
      case 'tog': { var k = b.getAttribute('data-k'); L[k] = !L[k]; saveLook(); A.applyLook(); paintPane(false); if (k === 'sound' && L.sound) AL.sound(AL.active(L).t.sound); break; }
      case 'look-export': {
        var data = JSON.parse(JSON.stringify(L)); delete data.draft;
        A.download('anima-主題設定-' + A.today() + '.json', JSON.stringify({ app: 'ANIMA', kind: 'look', v: 1, exported: new Date().toISOString(), look: data }, null, 2));
        break;
      }
      case 'look-import': A.pickJson(function (obj) {
        if (!obj || obj.app !== 'ANIMA' || (obj.kind !== 'look' && obj.kind !== 'theme')) { A.toast('這不是 ANIMA 的主題設定檔'); return; }
        if (obj.kind === 'theme') { importTheme(obj); return; }
        A.confirmSheet('匯入主題設定', '會用設定檔取代現在的我的主題（' + ((obj.look && obj.look.mine) || []).length + ' 款）、收藏和自動切換。', '取代', function () {
          A.setLook(AL.norm(obj.look)); A.closeSheet(); A.applyLook(); paintPane(false); refreshAll(); A.toast('已匯入主題設定');
        });
      }); break;
    }
  }
  var rangeHist = {};
  function onInput(ev) {
    var t = ev.target, k = t.getAttribute('data-tsin');
    if (!k) return;
    if (k === 'q') { var e = topEntry(); e.n = 60; clearTimeout(e.qt); e.qt = setTimeout(function () { paintSearch(e); }, 180); return; }
    if (k === 'pq') { var pe = topEntry(); clearTimeout(pe.qt); pe.qt = setTimeout(function () { paintPicker(pe); }, 180); return; }
    if (k === 'mcolor' || k === 'mrange') {
      var key = t.getAttribute('data-k');
      if (!rangeHist[key]) { rangeHist[key] = true; MX.hist.push(JSON.stringify(MX.ov)); MX.fut = []; }
      var p = {};
      if (k === 'mcolor') p[key] = String(t.value).toUpperCase();
      else p[key] = key === 'radius' ? +t.value : (+t.value) / 100;
      mixSet(p, true);
    }
  }
  function onChange(ev) {
    var t = ev.target, k = t.getAttribute('data-tsin'), L = look();
    if (k === 'mcolor' || k === 'mrange') { rangeHist[t.getAttribute('data-k')] = false; return; }
    if (k === 'dayAt' || k === 'nightAt') { if (/^\d{2}:\d{2}$/.test(t.value)) { L.auto[k] = t.value; saveLook(); A.applyLook(); paintPane(false); } return; }
    if (k === 'slot-at') { var s = L.auto.slots[+t.getAttribute('data-i')]; if (s && /^\d{2}:\d{2}$/.test(t.value)) { s.at = t.value; saveLook(); A.applyLook(); paintPane(false); } }
  }
  // 名稱輸入框按 Enter 就儲存
  R.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target && e.target.id === 'tsName' && pendingName) { e.preventDefault(); var f = pendingName; pendingName = null; f(e.target.value); }
  });

  window.AnimaStudio = { open: open, close: close, back: back, isOpen: isOpen, refresh: refreshAll };
})();
