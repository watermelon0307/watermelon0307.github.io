/* 餘溫・桌遊俱樂部＋桌遊工坊 — 共用小元件（os/bg-ui.js）
 * 一般 <script>，載入後是 window.BGUI。要配 bg.css。只做「每一頁都要、各自寫會長得不一樣」的東西：
 *
 *   BGUI.icon(name, { size, label }) → '<svg class="bg-i">…</svg>'   原創線條圖示（stroke 1.5、圓角端點）；BGUI.ICONS 是名稱清單
 *   BGUI.esc(text)                                                    HTML 跳脫
 *   BGUI.toast(root, text, { kind:'info'|'error', ms })               提示（role=status）；錯誤會留久一點
 *   BGUI.drawer(root, { title, body:html|Node, foot:html|Node, felt, label, onClose, dismissible }) → { el, body, close() }
 *       抽屜：焦點移進去、Tab 不會跑出去、Esc 與點遮罩關閉、關閉後焦點回到原本的按鈕；可以用手指往下拉關閉
 *   BGUI.confirm(root, { title, text, ok, cancel, danger }) → Promise<boolean>
 *   BGUI.state({ kind:'empty'|'loading'|'error'|'building', title, text, action, actionId, art }) → HTML
 *       空狀態／載入／錯誤／製作中。action 有字就畫一顆按鈕（data-a＝actionId）；沒有就不畫——不放按了沒反應的鈕
 *   BGUI.tag(status, text?) → '<span class="bg-tag" data-s>…</span>'  status＝playable｜external｜prototype｜building｜research｜planned｜demo｜ai
 *   BGUI.tabs(listEl, { onChange(id), key }) → { select(id), current() }   ARIA 分頁（左右鍵、Home／End）；key＝localStorage 記住上次的分頁
 *   BGUI.page(root, { tabs, onTab, onBack, onPark, onUnpark, storeKey }) → { tab(id), current(), back() }
 *       頁面骨架的共同行為：左上返回（先關抽屜，再交給 onBack，最後 WOS.back()）、底部分頁、停放與回來的事件
 *   BGUI.reduced() → bool   使用者要求減少動態（系統設定、warmth.lowpower 或根元素 .a11y-reduce）
 */
(function (root) {
  'use strict';
  var doc = root.document;

  /** 放進 style／SVG 屬性的顏色只收 #hex：外來企劃的顏色字串不能帶 url()、分號或引號（CSS 注入、對外請求） */
  function color(c, fallback) { return typeof c === 'string' && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c) ? c : (fallback || '#6E7366'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function reduced() {
    try { if (root.FX && typeof root.FX.reduced === 'function' && root.FX.reduced()) return true; } catch (e) { /* 略過 */ }
    try { if (root.localStorage && localStorage.getItem('warmth.lowpower') === '1') return true; } catch (e) { /* 略過 */ }
    try { if (doc && doc.querySelector('.bg-root.a11y-reduce')) return true; } catch (e) { /* 略過 */ }
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // ───────── 圖示（全部原創，24×24 線條） ─────────
  var P = {
    back: 'M14.5 5.5 8 12l6.5 6.5',
    close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
    more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
    plus: 'M12 5.5v13M5.5 12h13',
    search: 'M10.8 4.8a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.2 15.2l4.3 4.3',
    check: 'M5.5 12.5l4.2 4.2 8.8-9.4',
    chevron: 'M9.5 6l6 6-6 6',
    // 底部分頁：俱樂部
    games: 'M5 8.5h14v10.5H5zM5 8.5l2-3.5h10l2 3.5M9.5 13h5M12 8.5V5',                                   // 一盒遊戲
    rooms: 'M4 19.5h16M6 19.5V11l6-5 6 5v8.5M10 19.5v-4.5h4v4.5M9 11h.01M15 11h.01',                         // 一間房
    workshop: 'M12 3.6l7.4 4.2v8.4L12 20.4l-7.4-4.2V7.8zM9.4 15.2l.8-2.6 4.4-4.4 1.8 1.8-4.4 4.4z',          // 六角板＋鉛筆
    trophy: 'M8 4.5h8v4.2a4 4 0 0 1-8 0zM8 6.5H5.2a2.6 2.6 0 0 0 2.9 3.6M16 6.5h2.8a2.6 2.6 0 0 1-2.9 3.6M12 12.7v3.3M8.5 19.5h7l-.8-3.5h-5.4z',
    // 底部分頁：工坊
    project: 'M6 3.5h8.5L18 7v13.5H6zM14.5 3.5V7H18M9 11.5h6M9 15h6M9 18h3.5',                                // 企劃書
    board: 'M3.8 9.4 12 5.2l8.2 4.2L12 13.6zM3.8 9.4v5.2l8.2 4.2 8.2-4.2V9.4M12 13.6v5.2',                    // 等距地塊
    cards: 'M8.2 5.5h8.3a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H8.2a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1zM7.2 7.6l-2.1.6a1 1 0 0 0-.7 1.2l2.8 9.8',
    rules: 'M5 6.5h4v4H5zM15 6.5h4v4h-4zM10 15.5h4v4h-4zM9 8.5h6M7 10.5v4.5a1 1 0 0 0 1 1h2M17 10.5v4.5a1 1 0 0 1-1 1h-2',  // 節點圖
    test: 'M9.5 4h5M10.5 4v5.2L6 17.6A1.6 1.6 0 0 0 7.4 20h9.2a1.6 1.6 0 0 0 1.4-2.4l-4.5-8.4V4M8 14.5h8',      // 燒瓶
    // 其他
    dice: 'M6.5 4.5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',
    pawn: 'M12 4.2a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM10 10.2h4M10.6 10.2 9.4 16.8h5.2l-1.2-6.6M7 19.8h10',
    seat: 'M7 11V6.5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 17 6.5V11M5.5 11h13v3.5h-13zM7 14.5v5M17 14.5v5',
    clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
    voice: 'M12 4.5a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1-5 0V7A2.5 2.5 0 0 1 12 4.5zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5v3',
    ai: 'M12 3.8l1.6 4.6 4.6 1.6-4.6 1.6L12 16.2l-1.6-4.6L5.8 10l4.6-1.6zM18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z',
    eye: 'M2.8 12S6 6 12 6s9.2 6 9.2 6-3.2 6-9.2 6-9.2-6-9.2-6zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
    lock: 'M7 10.5h10v9H7zM9 10.5V8a3 3 0 0 1 6 0v2.5M12 14v2',
    save: 'M5.5 4.5h10l3 3v12h-13zM8.5 4.5v4.5h6V4.5M8 19.5v-5.5h8v5.5',
    play: 'M8 5.8v12.4L18 12z',
    pause: 'M8.5 5.5v13M15.5 5.5v13',
    replay: 'M5 12a7 7 0 1 0 2.1-5M5 4.5V8h3.5',
    flag: 'M6.5 20.5v-16M6.5 5.2c2.6-1.4 5 .9 7.6-.2 1.6-.7 3-.8 4.4-.2v8.4c-1.4-.6-2.8-.5-4.4.2-2.6 1.1-5-1.2-7.6.2',   // 白旗（認輸）
    trash: 'M5 7h14M10 7V4.8h4V7M7 7l.8 12.5h8.4L17 7M10.5 10.5v6M13.5 10.5v6',
    warn: 'M12 4.5 20.5 19h-17zM12 10v4M12 16.8h.01',
    info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5.5M12 7.8h.01',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.2 13.4l1.5 1.1-1.8 3.2-1.8-.7a7 7 0 0 1-1.9 1.1L15 20h-3.8l-.3-1.9a7 7 0 0 1-1.9-1.1l-1.8.7-1.8-3.2 1.5-1.1a7 7 0 0 1 0-2.8L5.4 9.5l1.8-3.2 1.8.7a7 7 0 0 1 1.9-1.1L11.2 4H15l.3 1.9a7 7 0 0 1 1.9 1.1l1.8-.7 1.8 3.2-1.5 1.1a7 7 0 0 1 0 2.8z',
    export: 'M12 15V4.5M8 8.5l4-4 4 4M5 13v6.5h14V13',
    import: 'M12 4.5V15M8 11l4 4 4-4M5 13v6.5h14V13'
  };
  // 空狀態的小插畫（線條、不用 emoji）
  var ART = {
    empty: '<svg class="bg-i bg-state-art" viewBox="0 0 96 72" aria-hidden="true"><path d="M14 50 48 34l34 16-34 16z"/><path d="M14 50v4l34 16 34-16v-4"/><path d="M42 28a6 6 0 1 0 12 0 6 6 0 0 0-12 0zM44 34h8M45 34l-2 12h10l-2-12" opacity=".7"/><path d="M70 16l1.4 3.6L75 21l-3.6 1.4L70 26l-1.4-3.6L65 21l3.6-1.4z" opacity=".55"/></svg>',
    loading: '<svg class="bg-i bg-state-art" viewBox="0 0 96 72" aria-hidden="true"><path d="M30 18h22a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4H30a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4z"/><path d="M50 30l18-6a4 4 0 0 1 5 2.5l6 18a4 4 0 0 1-2.5 5l-18 6" opacity=".6"/><path d="M35 27h.01M47 27h.01M41 33h.01M35 39h.01M47 39h.01"/></svg>',
    error: '<svg class="bg-i bg-state-art" viewBox="0 0 96 72" aria-hidden="true"><path d="M26 20h44v34H26z"/><path d="M26 20l8-8h28l8 8" opacity=".6"/><path d="M48 28v12M48 46h.01"/></svg>',
    building: '<svg class="bg-i bg-state-art" viewBox="0 0 96 72" aria-hidden="true"><path d="M20 60h56M28 60V34l12-8 12 8v26M52 60V40h16v20" /><path d="M36 60v-9h8v9M34 38h4M42 38h4M56 46h8" opacity=".7"/><path d="M62 14v26M56 14h20M70 14v6" opacity=".55"/></svg>'
  };
  function icon(name, o) {
    o = o || {};
    var d = P[name] || P.info, sz = o.size || 24;
    return '<svg class="bg-i" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '"' + (o.label ? ' role="img" aria-label="' + esc(o.label) + '"' : ' aria-hidden="true"') + '><path d="' + d + '"/></svg>';
  }

  var STATUS_ZH = { playable: '可遊玩', external: '獨立頁面', prototype: '原型', building: '製作中', research: '研究中', planned: '尚未接入', demo: '示範回覆', ai: 'AI' };
  function tag(s, text) { return '<span class="bg-tag" data-s="' + esc(s) + '">' + esc(text || STATUS_ZH[s] || s) + '</span>'; }

  function state(o) {
    o = o || {};
    var kind = o.kind || 'empty';
    var art = kind === 'loading' ? '<span class="bg-dots" aria-hidden="true"><i></i><i></i><i></i></span>' : (o.art === false ? '' : (ART[o.art || kind] || ART.empty));
    return '<div class="bg-state" data-kind="' + esc(kind) + '"' + (kind === 'loading' ? ' role="status" aria-live="polite"' : '') + (kind === 'error' ? ' role="alert"' : '') + '>' + art +
      (o.title ? '<h3>' + esc(o.title) + '</h3>' : '') + (o.text ? '<p>' + esc(o.text) + '</p>' : '') +
      (o.action ? '<button type="button" class="bg-btn' + (kind === 'error' ? '' : ' is-ghost') + '" data-a="' + esc(o.actionId || 'retry') + '">' + esc(o.action) + '</button>' : '') + '</div>';
  }

  // ───────── 提示 ─────────
  function toast(rootEl, text, o) {
    o = o || {};
    var r = rootEl || doc.querySelector('.bg-root');
    if (!r) return;
    var t = r.querySelector(':scope > .bg-toast');
    if (!t) { t = doc.createElement('div'); t.className = 'bg-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); r.appendChild(t); }
    t.textContent = String(text || '');
    t.setAttribute('data-kind', o.kind || 'info');
    clearTimeout(t._h);
    // 先移掉再加上，連續提示也會重新出現
    t.classList.remove('is-on'); void t.offsetWidth; t.classList.add('is-on');
    t._h = setTimeout(function () { t.classList.remove('is-on'); }, o.ms || (o.kind === 'error' ? 4200 : 2400));
  }

  // ───────── 抽屜 ─────────
  var FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  var openStack = [];
  function put(slot, v) { if (v == null) return; if (typeof v === 'string') slot.innerHTML = v; else slot.appendChild(v); }
  function drawer(rootEl, o) {
    o = o || {};
    var r = rootEl || doc.querySelector('.bg-root');
    var prev = doc.activeElement;
    var layer = doc.createElement('div');
    layer.className = 'bg-layer';
    var id = 'bgdr' + (++drawer.n);
    layer.innerHTML = '<div class="bg-scrim" data-close></div>' +
      '<section class="bg-drawer' + (o.felt ? ' is-felt' : '') + (o.cls ? ' ' + esc(o.cls) : '') + '" role="dialog" aria-modal="true" tabindex="-1"' + (o.title ? ' aria-labelledby="' + id + '"' : ' aria-label="' + esc(o.label || '詳細資料') + '"') + '>' +
      '<div class="bg-drawer-grab" aria-hidden="true"></div>' +
      (o.title || o.dismissible !== false ? '<header class="bg-drawer-head">' + (o.title ? '<h2 class="bg-h2" id="' + id + '">' + esc(o.title) + '</h2>' : '<span style="flex:1"></span>') +
        (o.dismissible !== false ? '<button type="button" class="bg-ic" data-close aria-label="關閉">' + icon('close') + '</button>' : '') + '</header>' : '') +
      '<div class="bg-drawer-body"></div>' + (o.foot ? '<footer class="bg-drawer-foot"></footer>' : '') + '</section>';
    var sheet = layer.querySelector('.bg-drawer'), body = layer.querySelector('.bg-drawer-body'), foot = layer.querySelector('.bg-drawer-foot');
    put(body, o.body); if (foot) put(foot, o.foot);
    r.appendChild(layer);
    var closed = false;
    function close(reason) {
      if (closed) return; closed = true;
      var i = openStack.indexOf(api); if (i >= 0) openStack.splice(i, 1);
      layer.classList.remove('is-open'); layer.classList.add('is-closing');
      doc.removeEventListener('keydown', onKey, true);
      setTimeout(function () { layer.remove(); }, reduced() ? 170 : 320);
      try { if (prev && prev.focus && doc.contains(prev)) prev.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      if (typeof o.onClose === 'function') o.onClose(reason || 'close');
    }
    function onKey(e) {
      if (openStack[openStack.length - 1] !== api) return;
      if (e.key === 'Escape' && o.dismissible !== false) { e.preventDefault(); close('escape'); return; }
      if (e.key !== 'Tab') return;
      var list = Array.prototype.filter.call(sheet.querySelectorAll(FOCUSABLE), function (n) { return n.offsetParent !== null; });
      if (!list.length) { e.preventDefault(); sheet.focus(); return; }
      var a = list[0], b = list[list.length - 1];
      if (e.shiftKey && (doc.activeElement === a || doc.activeElement === sheet)) { e.preventDefault(); b.focus(); }
      else if (!e.shiftKey && doc.activeElement === b) { e.preventDefault(); a.focus(); }
    }
    // 觸控：抽屜常在 pointerup 裡打開，緊接著瀏覽器補發的 click 會落在剛蓋上來的遮罩或按鈕上（一開就關、或誤按確定）。
    // 打開後 350ms 內的 click 一律吃掉（抽屜自己的進場動畫也還沒走完，不會擋到真正的點擊）。
    var openedAt = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
    layer.addEventListener('click', function (e) {
      var t = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
      if (t - openedAt < 350) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    layer.addEventListener('click', function (e) { var c = e.target.closest('[data-close]'); if (c && layer.contains(c) && o.dismissible !== false) close('dismiss'); });
    doc.addEventListener('keydown', onKey, true);
    // 往下拉關閉（只在抓手與標頭上；內容區留給捲動）
    (function drag() {
      var grab = sheet.querySelector('.bg-drawer-grab'), head = sheet.querySelector('.bg-drawer-head'), y0 = 0, dy = 0, t0 = 0, on = false;
      function down(e) { if (o.dismissible === false || e.target.closest('button')) return; on = true; y0 = e.clientY; dy = 0; t0 = e.timeStamp; sheet.style.transition = 'none'; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ } }
      function move(e) { if (!on) return; var s = (r.getBoundingClientRect().width / r.offsetWidth) || 1; dy = Math.max(0, (e.clientY - y0) / s); sheet.style.transform = 'translateY(' + dy + 'px)'; }
      function up(e) {
        if (!on) return; on = false; sheet.style.transition = ''; sheet.style.transform = '';
        var v = dy / Math.max(1, e.timeStamp - t0) * 1000;
        if (dy > sheet.offsetHeight * 0.32 || (v > 700 && dy > 24)) close('swipe');
      }
      [grab, head].forEach(function (h) { if (!h) return; h.addEventListener('pointerdown', down); h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); });
    })();
    var api = { el: sheet, layer: layer, body: body, foot: foot, close: close };
    openStack.push(api);
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      layer.classList.add('is-open');
      var first = sheet.querySelector('[autofocus]') || sheet;
      try { first.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }); });
    return api;
  }
  drawer.n = 0;
  drawer.top = function () { return openStack[openStack.length - 1] || null; };
  drawer.closeTop = function () { var t = drawer.top(); if (t) { t.close('back'); return true; } return false; };

  function confirm(rootEl, o) {
    o = o || {};
    return new Promise(function (res) {
      var done = false;
      var d = drawer(rootEl, {
        title: o.title || '確定嗎？', cls: 'is-confirm',
        body: o.text ? '<p class="bg-body">' + esc(o.text) + '</p>' : '',
        foot: '<button type="button" class="bg-btn is-ghost" data-v="0">' + esc(o.cancel || '取消') + '</button><button type="button" class="bg-btn ' + (o.danger ? 'is-danger' : 'is-primary') + '" data-v="1" autofocus>' + esc(o.ok || '確定') + '</button>',
        onClose: function () { if (!done) { done = true; res(false); } }
      });
      d.foot.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (!b) return; done = true; res(b.getAttribute('data-v') === '1'); d.close('answer'); });
    });
  }

  // ───────── 分頁 ─────────
  function tabs(list, o) {
    o = o || {};
    var items = function () { return Array.prototype.slice.call(list.querySelectorAll('[role="tab"]')); };
    var cur = null;
    function select(id, quiet) {
      var found = null;
      items().forEach(function (t) {
        var on = t.getAttribute('data-tab') === id;
        if (on) found = t;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var pid = t.getAttribute('aria-controls'), p = pid && doc.getElementById(pid);
        if (p) { p.hidden = !on; }
      });
      if (!found) return false;
      cur = id;
      if (o.key) { try { localStorage.setItem(o.key, id); } catch (e) { /* 略過 */ } }
      if (!quiet && typeof o.onChange === 'function') o.onChange(id);
      return true;
    }
    list.addEventListener('click', function (e) { var t = e.target.closest('[role="tab"]'); if (!t || t.getAttribute('aria-disabled') === 'true') return; var id = t.getAttribute('data-tab'); if (id !== cur) select(id); });
    list.addEventListener('keydown', function (e) {
      var all = items().filter(function (t) { return t.getAttribute('aria-disabled') !== 'true'; }), i = all.indexOf(doc.activeElement), n = -1;
      if (i < 0) return;
      if (e.key === 'ArrowRight') n = (i + 1) % all.length; else if (e.key === 'ArrowLeft') n = (i - 1 + all.length) % all.length; else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = all.length - 1;
      if (n < 0) return;
      e.preventDefault(); all[n].focus(); select(all[n].getAttribute('data-tab'));
    });
    var start = o.initial;
    if (!start && o.key) { try { start = localStorage.getItem(o.key); } catch (e) { start = null; } }
    var first = items()[0];
    if (!(start && select(start, true)) && first) select(first.getAttribute('data-tab'), true);
    return { select: function (id) { return select(id); }, current: function () { return cur; } };
  }

  // ───────── 頁面骨架的共同行為 ─────────
  function page(rootEl, o) {
    o = o || {};
    var W = root.WOS || null;
    var bar = rootEl.querySelector('[role="tablist"].bg-tabbar');
    var T = bar ? tabs(bar, { key: o.storeKey, initial: o.initial, onChange: function (id) { if (typeof o.onTab === 'function') o.onTab(id); } }) : null;
    function back() {
      if (drawer.closeTop()) return;
      if (typeof o.onBack === 'function' && o.onBack() === true) return;   // 頁面自己處理了（例如退出子畫面）
      if (W && typeof W.back === 'function') W.back();
      else if (root.history && root.history.length > 1) root.history.back();
    }
    rootEl.addEventListener('click', function (e) { var b = e.target.closest('[data-a="exit"]'); if (b && rootEl.contains(b)) back(); });
    // 外殼的返回（WarmthOS.back：外殼返回鍵、回到上一頁）會先問 WOS.handleBack：跟頁內左上的返回鍵一樣一步一步退
    // （先關抽屜、再退出牌桌／精靈的子畫面），頁面沒有東西可退時才讓外殼把整頁收掉。
    if (W && typeof W.handleBack === 'function' && !W.__bgBack) {
      var orig = W.handleBack;
      try {
        W.handleBack = function () {
          if (orig.apply(this, arguments)) return true;
          if (drawer.closeTop()) return true;
          return typeof o.onBack === 'function' && o.onBack() === true;
        };
        W.__bgBack = true;
      } catch (e) { /* 唯讀就算了：頁內返回鍵照樣可以用 */ }
    }
    // 停放：外殼在 window 發 wos:park／wos:unpark，在 document 發 wos:hidden／wos:shown；兩種都接，回呼只叫一次
    var parked = false;
    function park() { if (parked) return; parked = true; if (typeof o.onPark === 'function') o.onPark(); }
    function unpark() { if (!parked) return; parked = false; if (typeof o.onUnpark === 'function') o.onUnpark(); }
    root.addEventListener('wos:park', park); root.addEventListener('wos:unpark', unpark);
    doc.addEventListener('wos:hidden', park); doc.addEventListener('wos:shown', unpark);
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) park(); else unpark(); });
    if (o.onTab && T) o.onTab(T.current());
    return { tab: function (id) { return T ? T.select(id) : false; }, current: function () { return T ? T.current() : null; }, back: back, parked: function () { return parked; } };
  }

  var API = { version: '1.0.0', esc: esc, color: color, icon: icon, ICONS: Object.keys(P), tag: tag, state: state, toast: toast, drawer: drawer, confirm: confirm, tabs: tabs, page: page, reduced: reduced, STATUS_ZH: STATUS_ZH };
  root.BGUI = API;
})(window);
