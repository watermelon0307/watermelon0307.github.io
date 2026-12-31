/* 餘溫・桌遊工坊 — 開機、企劃分頁、共用小元件（os/bgw-app.js）
 * 一般 <script>（碰 DOM）。要先載入 bg.css、bg-ui.js、bg-store.js、bg-validate.js、bgw-core.js。
 *
 *   BGWorkshop.boot(rootEl)          開機：分頁、返回、停放、讀上次的企劃、自動存、復原重做、離開前沒存的提醒
 *   BGWorkshop.tabs[id] = { mount(el, app), show(), hide(), update(reason, info), park(), unpark() }   每個分頁自己登錄
 *   app（給分頁用）：project()、edit(label, fn)、marks、validation、go(tab, at)、toast(text, kind)、names()、rec、on(evt, fn)、ui
 *   BGWorkshop.ui：ring(project, opts)（2D 環形圖）、chips、field、num、select、esc、icon
 *
 * 存：每次編輯後 700ms 自動存進 IndexedDB（BGStore.projects）；離開頁面、停放、切到背景時立刻存。存不進去就一直顯示「沒存」，返回時問要不要真的離開。
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var W = root.BGWorkshop, U = root.BGUI, S = function () { return root.BGStore || null; };
  var esc = U.esc, icon = U.icon, col = U.color;
  var TPL = function () { return root.BGTemplates || {}; };

  // ═════════════════════════════ 共用小元件 ═════════════════════════════
  var GLYPH = { START: '起', LAND: '地', SHOP: '商', EVENT: '事', CHEST: '寶', STATION: '站', REST: '休', PORTAL: '門', BANK: '銀', AUCTION: '拍', QUEST: '任', MINIGAME: '玩', HIDDEN: '隱', FINISH: '終', CUSTOM: '自' };
  /** 2D 環形圖（HTML 格子，每一格是一顆按鈕）。opts＝{ selected, state:{ tileId:{ owner, level, built } }, owners:{ seat:color }, pieces:{ tileId:[color…] }, center:html, label, mods } */
  function ring(p, o) {
    o = o || {};
    var b = W.model.board(p); if (!b) return '';
    var tiles = b.tiles || [], minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9;
    tiles.forEach(function (t) { minX = Math.min(minX, t.position.x); maxX = Math.max(maxX, t.position.x); minZ = Math.min(minZ, t.position.z); maxZ = Math.max(maxZ, t.position.z); });
    var cols = maxX - minX + 1, rows = maxZ - minZ + 1;
    var dist = {}; (b.districts || []).forEach(function (d) { dist[d.id] = d; });
    var st = o.state || {}, own = o.owners || {}, pcs = o.pieces || {};
    var cells = tiles.map(function (t) {
      var s = st[t.tileId] || {}, d = dist[t.districtId], sel = o.selected === t.tileId;
      var lv = s.level != null ? s.level : 0, oc = s.owner ? own[s.owner] || '#C9AE7C' : '';
      var label = t.name + '・' + ((root.BGNodes.TILE_TYPES.filter(function (x) { return x.id === t.type; })[0] || {}).zh || t.type) + (d ? '・' + d.name : '') + (s.owner ? '・' + (o.ownerName ? o.ownerName(s.owner) : s.owner) + '擁有' : '') + (lv ? '・' + lv + ' 級' : '');
      return '<button type="button" class="bgw-cell' + (sel ? ' is-sel' : '') + (o.marks && o.marks[t.tileId] ? ' has-mark' : '') + (s.owner ? ' is-owned' : '') + '" data-tile="' + esc(t.tileId) + '" data-type="' + esc(t.type) + '"' +
        ' style="grid-column:' + (t.position.x - minX + 1) + ';grid-row:' + (t.position.z - minZ + 1) + ';--d:' + col(d && d.color, '#6E7366') + (oc ? ';--o:' + col(oc, '#C9AE7C') : '') + '"' +
        ' aria-label="' + esc(label) + '"' + (sel ? ' aria-current="true"' : '') + '><i class="bgw-cell-band" aria-hidden="true"></i><b aria-hidden="true">' + (GLYPH[t.type] || '?') + '</b>' +
        (lv ? '<em aria-hidden="true">' + lv + '</em>' : '') + (s.built && !lv ? '<em aria-hidden="true">◆</em>' : '') +
        ((pcs[t.tileId] || []).length ? '<span class="bgw-cell-pcs" aria-hidden="true">' + pcs[t.tileId].map(function (c) { return '<i style="background:' + col(c, '#C9AE7C') + '"></i>'; }).join('') + '</span>' : '') + '</button>';
    }).join('');
    return '<div class="bgw-ring" role="group" aria-label="' + esc(o.label || '2D 環形圖：點一格') + '" style="--cols:' + cols + ';--rows:' + rows + '">' + cells +
      '<div class="bgw-ring-center" style="grid-column:2 / ' + cols + ';grid-row:2 / ' + rows + '">' + (o.center || '') + '</div></div>';
  }
  function chips(name, list, cur, o) {
    o = o || {};
    return '<div class="bgw-chips" role="radiogroup" aria-label="' + esc(o.label || name) + '">' + list.map(function (x) {
      var on = x.id === cur, off = !!x.off;
      return '<button type="button" class="bgw-chip' + (on ? ' is-on' : '') + '" role="radio" aria-checked="' + on + '" data-chip="' + esc(name) + '" data-v="' + esc(x.id) + '"' + (off ? ' aria-disabled="true"' : '') + '>' + (x.html || esc(x.zh)) + (x.tag ? U.tag(x.tag, x.tagText) : '') + '</button>';
    }).join('') + '</div>';
  }
  function field(label, inner, o) { o = o || {}; return '<label class="bg-field bgw-field' + (o.cls ? ' ' + o.cls : '') + '"><span>' + esc(label) + (o.hint ? '<small>' + esc(o.hint) + '</small>' : '') + '</span>' + inner + (o.err ? '<em class="bgw-err" role="alert">' + esc(o.err) + '</em>' : '') + '</label>'; }
  function input(name, val, o) { o = o || {}; return '<input class="bg-input" ' + (o.type === 'number' ? 'type="number" inputmode="numeric" step="1"' : 'type="text"') + ' data-f="' + esc(name) + '" value="' + esc(val == null ? '' : val) + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.min != null ? ' min="' + o.min + '"' : '') + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : '') + ' autocomplete="off">'; }
  function select(name, list, cur, o) { o = o || {}; return '<select class="bg-input bgw-select" data-f="' + esc(name) + '"' + (o.aria ? ' aria-label="' + esc(o.aria) + '"' : '') + '>' + list.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === cur ? ' selected' : '') + (x.off ? ' disabled' : '') + '>' + esc(x.zh) + '</option>'; }).join('') + '</select>'; }
  function when(ts) { if (!ts) return ''; try { var d = new Date(ts), n = new Date(), same = d.toDateString() === n.toDateString(); return same ? '今天 ' + d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false }) : d.toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' }); } catch (e) { return ''; } }
  /** 企劃的小線稿：棋盤環的平面圖（紙上的墨線） */
  function sketch(p) {
    var b = W.model.board(p); if (!b || !(b.tiles || []).length) return '';
    var xs = b.tiles.map(function (t) { return t.position.x; }), zs = b.tiles.map(function (t) { return t.position.z; });
    var x0 = Math.min.apply(null, xs), z0 = Math.min.apply(null, zs), w = Math.max.apply(null, xs) - x0 + 1, h = Math.max.apply(null, zs) - z0 + 1, c = 100 / Math.max(w, h);
    var dist = {}; (b.districts || []).forEach(function (d) { dist[d.id] = d.color; });
    var cells = b.tiles.map(function (t) { var x = (t.position.x - x0) * c, y = (t.position.z - z0) * c; return '<rect x="' + (x + 1).toFixed(1) + '" y="' + (y + 1).toFixed(1) + '" width="' + (c - 2).toFixed(1) + '" height="' + (c - 2).toFixed(1) + '" rx="1" fill="' + (dist[t.districtId] ? col(dist[t.districtId], 'none') : 'none') + '" fill-opacity=".22"/>' + (t.type === 'START' ? '<circle cx="' + (x + c / 2).toFixed(1) + '" cy="' + (y + c / 2).toFixed(1) + '" r="' + (c / 5).toFixed(1) + '"/>' : ''); }).join('');
    return '<svg class="bgw-sketch" viewBox="-2 -2 ' + (w * c + 4) + ' ' + (h * c + 4) + '" aria-hidden="true">' + cells + '<path d="M' + (c * 1.5) + ' ' + (c * 1.5) + 'H' + (w * c - c * 1.5) + 'V' + (h * c - c * 1.5) + 'H' + (c * 1.5) + 'Z" fill="none" stroke-dasharray="2 3"/></svg>';
  }
  W.ui = { ring: ring, chips: chips, field: field, input: input, select: select, esc: esc, icon: icon, when: when, sketch: sketch, GLYPH: GLYPH };
  W.tabs = W.tabs || {};

  // ═════════════════════════════ 開機 ═════════════════════════════
  W.boot = function (R) {
    Array.prototype.forEach.call(R.querySelectorAll('[data-icon]'), function (el) { el.insertAdjacentHTML('afterbegin', icon(el.getAttribute('data-icon'))); });
    var $ = function (s) { return R.querySelector(s); };
    var mounts = {}; ['project', 'board', 'cards', 'rules', 'test'].forEach(function (id) { mounts[id] = $('#bgw-' + id); });
    var listeners = {};
    var app = {
      root: R, rec: null, H: null, validation: null, marks: { rules: {}, nodes: {}, cards: {}, tiles: {}, project: [] }, tab: null,
      project: function () { return app.H ? app.H.project : null; },
      names: function () { return app.H ? W.text.names(app.H.project) : null; },
      on: function (t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      emit: function (t, d) { (listeners[t] || []).forEach(function (fn) { try { fn(d); } catch (e) { console.error(e); } }); },
      toast: function (t, k) { U.toast(R, t, { kind: k }); },
      ui: W.ui
    };
    W.app = app;

    // —— 編輯、復原、重做 —— //
    app.edit = function (label, fn, o) {
      if (!app.H) return undefined;
      var r;
      try { r = app.H.apply(label, fn); }
      catch (e) { app.toast(e && e.msg ? e.msg : '這樣改不行：' + String(e && e.message || e).slice(0, 80), 'error'); return undefined; }
      changed('edit', o);
      return r === undefined ? true : r;
    };
    function changed(reason, o) {
      updateUndo(); setSave(app.H.dirty() ? 'dirty' : 'saved'); scheduleSave(); revalidate();
      app.emit('change', { reason: reason, quiet: o && o.quiet });
      var t = W.tabs[app.tab]; if (t && t.mounted && t.update && !(o && o.quiet)) t.update(reason);
      if (app.tab !== 'project' && W.tabs.project) W.tabs.project.stale = true;
    }
    function undo() { if (!app.H || !app.H.canUndo()) return; var l = app.H.undo(); app.toast('已復原：' + l); changed('undo'); }
    function redo() { if (!app.H || !app.H.canRedo()) return; var l = app.H.redo(); app.toast('已重做：' + l); changed('redo'); }
    function updateUndo() {
      var u = $('#bgw-undo'), r = $('#bgw-redo'), H = app.H;
      u.disabled = !(H && H.canUndo()); r.disabled = !(H && H.canRedo());
      u.setAttribute('aria-label', H && H.canUndo() ? '復原：' + H.undoLabel() : '復原（沒有可以復原的）');
      r.setAttribute('aria-label', H && H.canRedo() ? '重做：' + H.redoLabel() : '重做（沒有可以重做的）');
    }
    R.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b || !R.contains(b)) return;
      var a = b.getAttribute('data-a');
      if (a === 'undo') undo(); else if (a === 'redo') redo();
    });
    doc.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (e.key === 'y') { e.preventDefault(); redo(); }
    });

    // —— 驗證（每次改完 200ms 後） —— //
    var vT = 0;
    function revalidate(now) {
      clearTimeout(vT);
      var run = function () {
        if (!app.H) return;
        var res; try { res = root.BGValidate.project(app.H.project); } catch (e) { res = { ok: false, errors: [{ code: 'VALIDATOR', msg: '檢查時出錯：' + e.message, path: '$' }], warnings: [] }; }
        app.validation = res; app.marks = W.marks(res);
        app.emit('validate', res);
        var t = W.tabs[app.tab]; if (t && t.mounted && t.update) t.update('validate');
      };
      if (now) run(); else vT = setTimeout(run, 200);
    }
    app.revalidate = revalidate;

    // —— 存 —— //
    var sT = 0, saving = null, failed = false;
    function setSave(s) {
      var el = $('#bgw-save'); if (!el) return;
      var mode = S() && S().mode();
      var txt = { idle: '', saved: mode === 'memory' ? '只在這次打開期間' : '已存', dirty: '還沒存', saving: '儲存中…', failed: '存不進去' }[s] || '';
      el.setAttribute('data-s', s); el.textContent = txt;
    }
    function scheduleSave() { clearTimeout(sT); if (!app.H || !app.H.dirty()) return; sT = setTimeout(save, 700); }
    function save() {
      clearTimeout(sT);
      if (!app.H || !app.rec || !S()) return Promise.resolve(true);
      if (!app.H.dirty()) return saving || Promise.resolve(true);
      var v = app.H.version, rec = Object.assign({}, app.rec, { data: app.H.peek(), name: app.H.project.manifest.name });
      setSave('saving');
      saving = S().projects.save(rec).then(function (out) {
        saving = null;
        if (!out) { failed = true; setSave('failed'); app.toast('企劃存不進這台裝置（空間不夠或被瀏覽器擋了）。改的東西還在畫面上，等一下會再試。', 'error'); return false; }
        failed = false; app.rec = Object.assign(app.rec, { updatedAt: out.updatedAt, createdAt: out.createdAt, name: out.name });
        app.H.markSaved(v); setSave(app.H.dirty() ? 'dirty' : 'saved'); if (app.H.dirty()) scheduleSave();
        try { S().prefs.set('workshop.current', app.rec.id); } catch (e) { /* 略過 */ }
        return true;
      });
      return saving;
    }
    app.save = save;
    function flush() { if (app.H && app.H.dirty()) save(); }
    doc.addEventListener('visibilitychange', function () { if (doc.hidden) flush(); });
    doc.addEventListener('wos:before-update', function (e) {
      // The debounced project write is asynchronous. A requested page
      // update must wait for a real commit, including prior failed saves.
      try {
        if (saving || (app.H && (app.H.dirty() || S().mode() === 'memory'))) e.preventDefault();
      } catch (_) { e.preventDefault(); }
    });
    root.addEventListener('pagehide', flush);
    root.addEventListener('beforeunload', function (e) { if (app.H && app.H.dirty()) { flush(); e.preventDefault(); e.returnValue = ''; } });

    // —— 打開一份企劃 —— //
    app.open = function (rec) {
      if (!rec || !rec.data) return;
      var go = function () {
        app.rec = { id: rec.id, name: rec.name, origin: rec.origin, published: rec.published || 0, createdAt: rec.createdAt, updatedAt: rec.updatedAt, templateId: rec.templateId };
        app.H = W.history(rec.data, { limit: 60 });
        $('#bgw-pname').textContent = rec.name;
        try { S().prefs.set('workshop.current', rec.id); } catch (e) { /* 略過 */ }
        updateUndo(); setSave('saved'); revalidate(true);
        app.emit('open', app.rec);
        Object.keys(W.tabs).forEach(function (k) { var t = W.tabs[k]; t.stale = true; if (t.reset) t.reset(); });
        var t = W.tabs[app.tab]; if (t && t.mounted && t.show) { t.stale = false; t.show(); }
      };
      if (app.H && app.H.dirty()) save().then(go); else go();
    };
    app.close = function () { app.rec = null; app.H = null; $('#bgw-pname').textContent = '還沒打開企劃'; setSave('idle'); updateUndo(); Object.keys(W.tabs).forEach(function (k) { W.tabs[k].stale = true; if (W.tabs[k].reset) W.tabs[k].reset(); }); };
    app.on('change', function () { if (app.H) $('#bgw-pname').textContent = app.H.project.manifest.name; });

    // —— 跳到某個位置（驗證錯誤、測試報告） —— //
    app.go = function (tab, at) {
      app.pendingFocus = { tab: tab, at: at || {} };
      if (app.tab === tab) { var t = W.tabs[tab]; if (t && t.focus) t.focus(at || {}); app.pendingFocus = null; }
      else pg.tab(tab);
    };

    // —— 分頁 —— //
    function showTab(id) {
      Object.keys(W.tabs).forEach(function (k) { if (k !== id && W.tabs[k].hide && W.tabs[k].shown) { W.tabs[k].shown = false; W.tabs[k].hide(); } });
      app.tab = id;
      var t = W.tabs[id]; if (!t) return;
      if (!t.mounted) { t.mounted = true; t.mount(mounts[id], app); }
      t.shown = true; t.stale = false;
      if (t.show) t.show();
      if (app.pendingFocus && app.pendingFocus.tab === id && t.focus) { var f = app.pendingFocus.at; app.pendingFocus = null; setTimeout(function () { t.focus(f); }, 30); }
      var sc = $('#bgw-scroll'); if (sc && !(t.keepScroll)) sc.scrollTop = 0;
      R.setAttribute('data-tab', id);
    }
    var hash = (location.hash || '').replace('#', '');
    var pg = U.page(R, {
      storeKey: 'warmth.boardgame.workshop.tab', initial: ['project', 'board', 'cards', 'rules', 'test'].indexOf(hash) >= 0 ? hash : undefined,
      onTab: function (id) { if (booted) showTab(id); else app.tab = id; },
      onBack: function () {
        var t = W.tabs[app.tab]; if (t && t.back && t.back() === true) return true;
        if (app.H && app.H.dirty()) {
          save().then(function (ok) {
            if (ok) leave();
            else U.confirm(R, { title: '還有沒存的修改', text: '企劃存不進這台裝置。現在離開，最後的修改會不見。', ok: '還是離開', cancel: '留下來', danger: true }).then(function (y) { if (y) leave(true); });
          });
          return true;
        }
        if (R.hasAttribute('data-embed')) { leave(); return true; }   // 在俱樂部裡打開的：回到俱樂部的「工坊」分頁
        return false;
      },
      onPark: function () { flush(); var t = W.tabs[app.tab]; if (t && t.park) t.park(); },
      onUnpark: function () { var t = W.tabs[app.tab]; if (t && t.unpark) t.unpark(); }
    });
    function leave(force) { if (force && app.H) app.H.markSaved(); if (R.hasAttribute('data-embed')) { R.dispatchEvent(new CustomEvent('bgw:exit')); return; } if (root.WOS && typeof root.WOS.back === 'function') root.WOS.back(); else if (root.history.length > 1) root.history.back(); }
    app.page = pg;

    // —— 讀資料 —— //
    var booted = false;
    mounts.project.innerHTML = U.state({ kind: 'loading', title: '正在打開工坊', text: '讀這台裝置上的企劃…' });
    var store = S();
    if (!store || !root.BGValidate || !root.BGNodes || !root.BGRules) {
      mounts.project.innerHTML = U.state({ kind: 'error', title: '工坊打不開', text: '規則引擎或儲存模組沒有載入。重新整理一次看看。', action: '重新整理', actionId: 'reload' });
      R.addEventListener('click', function (e) { if (e.target.closest('[data-a="reload"]')) location.reload(); });
      return app;
    }
    store.open().then(function () { return store.prefs.get('workshop.current', null); }).then(function (cur) {
      return cur ? store.projects.get(cur) : null;
    }).then(function (rec) {
      booted = true;
      if (rec && rec.data) app.open(rec);
      showTab(pg.current() || 'project');
    });
    return app;
  };

  // ═════════════════════════════ 企劃分頁 ═════════════════════════════
  var P = W.tabs.project = { keepScroll: false };
  var app0 = null, el0 = null;
  P.mount = function (el, app) {
    app0 = app; el0 = el;
    el.addEventListener('click', onClick);
    el.addEventListener('change', function (e) { if (e.target.matches('input[type=file]')) importFile(e.target); });
    app.on('validate', function () { if (app.tab === 'project') paintCheck(); });
    app.on('open', function () { if (app.tab === 'project') render(); });
  };
  P.show = function () { render(); };
  P.update = function (reason) { if (reason === 'validate') paintCheck(); else render(); };
  P.reset = function () {};

  function render() {
    var app = app0, S0 = S(), p = app.project();
    var mode = S0.mode();
    var head = p ? folio(app, p) : '';
    var none = !p;
    el0.innerHTML = '<div class="bgw-proj">' + (none ? intro() : head) +
      '<div class="bg-sect"><h2 class="bg-h2">我的企劃</h2><span class="bg-small" id="bgw-plist-n"></span></div><ul class="bg-list bgw-plist" id="bgw-plist">' + '<li class="bgw-skel">讀取中…</li>' + '</ul>' +
      '<div class="bg-sect"><h2 class="bg-h2">開始一份新的</h2></div>' + starters() +
      notices(mode) + '</div>';
    if (p) paintCheck();
    S0.projects.list().then(function (list) { paintList(list || []); });
    if (p && app.rec) S0.versions.list(app.rec.id).then(function (vs) { paintVersions(vs || []); });
  }
  function intro() {
    return '<section class="bgw-intro bg-enter"><div class="bgw-intro-art" aria-hidden="true">' + emptyArt() + '</div><h1 class="bg-h1">製圖桌是空的</h1>' +
      '<p class="bg-body">從模板複製一份能玩的遊戲來改，是最快的開始：換一格的租金、改一張卡的效果，再到測試室看棋盤照著跑。</p></section>';
  }
  function emptyArt() {
    return '<svg viewBox="0 0 220 120"><g class="bgw-ea-ruler"><path d="M18 96 196 54l6 18L24 114z"/><path d="M40 103l-2-7M58 99l-3-9M76 95l-2-7M94 91l-3-9M112 87l-2-7M130 82l-3-9M148 78l-2-7M166 74l-3-9M184 70l-2-7"/></g><g class="bgw-ea-paper"><path d="M60 14h86l16 16v58H60z"/><path d="M146 14v16h16"/><path d="M76 40h56M76 52h42M76 64h50" opacity=".55"/></g><circle class="bgw-ea-pin" cx="66" cy="20" r="3.2"/></svg>';
  }
  function folio(app, p) {
    var sm = W.model.summary(p), rec = app.rec || {}, tplName = rec.origin && rec.origin.indexOf('template:') === 0 ? (TPL()[rec.origin.slice(9)] || {}).manifest : null;
    var from = rec.origin === 'import' ? '從檔案匯入' : tplName ? '從模板「' + tplName.name + '」複製' : rec.origin && rec.origin.indexOf('copy:') === 0 ? '從另一份企劃複製' : '空白開始';
    return '<article class="bgw-folio bg-paper bg-enter" aria-label="目前的企劃">' +
      '<header class="bgw-folio-head"><span class="bgw-eyebrow-ink">目前的企劃・' + esc(from) + '</span>' +
      '<h1 class="bgw-folio-name">' + esc(p.manifest.name) + '</h1>' +
      (p.manifest.blurb ? '<p class="bgw-folio-blurb">' + esc(p.manifest.blurb) + '</p>' : '') + '</header>' +
      '<div class="bgw-folio-body">' + sketch(p) + '<dl class="bgw-folio-stats">' +
        '<div><dt>地塊</dt><dd>' + sm.tiles + '<small>環形道路</small></dd></div><div><dt>卡牌</dt><dd>' + sm.cardKinds + '<small>種・共 ' + sm.cards + ' 張</small></dd></div>' +
        '<div><dt>規則</dt><dd>' + sm.rules + '<small>條・' + sm.nodes + ' 個節點</small></dd></div><div><dt>人數</dt><dd>' + esc(sm.seats) + '<small>人・最多 ' + sm.maxRounds + ' 輪</small></dd></div></dl>' +
      (rec.published ? '<span class="bgw-stamp" aria-label="已凍結到第 ' + rec.published + ' 版">凍結 v' + rec.published + '</span>' : '<span class="bgw-stamp is-draft">草稿</span>') + '</div>' +
      '<button type="button" class="bgw-check" id="bgw-check" data-a="checks" aria-live="polite"></button>' +
      '<footer class="bgw-folio-foot"><button type="button" class="bg-btn is-small bgw-ink-btn" data-a="rename">' + icon('settings') + '改名</button>' +
      '<button type="button" class="bg-btn is-small bgw-ink-btn" data-a="export">' + icon('export') + '匯出檔案</button>' +
      '<button type="button" class="bg-btn is-small is-primary" data-a="publish">' + icon('lock') + '凍結這一版</button></footer></article>' +
      '<div class="bg-sect"><h2 class="bg-h2">凍結的版本</h2><span class="bg-small">之後再改企劃，也不會動到它們</span></div><ul class="bg-list bgw-vlist" id="bgw-vlist"><li class="bgw-skel">讀取中…</li></ul>';
  }
  function paintCheck() {
    var b = el0 && el0.querySelector('#bgw-check'), v = app0.validation; if (!b || !v) return;
    var ne = v.errors.length, nw = v.warnings.length;
    b.setAttribute('data-s', ne ? 'error' : nw ? 'warn' : 'ok');
    b.innerHTML = (ne ? icon('warn') + '<span><b>' + ne + ' 個錯誤要先修好</b>才能試玩與凍結' + (nw ? '・另有 ' + nw + ' 個提醒' : '') + '</span>' :
      icon('check') + '<span><b>規則檢查通過</b>' + (nw ? '・' + nw + ' 個提醒（不影響試玩）' : '・可以試玩、可以凍結') + '</span>') + icon('chevron');
  }
  function paintVersions(vs) {
    var ul = el0.querySelector('#bgw-vlist'); if (!ul) return;
    if (!vs.length) { ul.innerHTML = '<li class="bgw-empty-row"><span>還沒有凍結過。凍結＝把現在這份存成一個不會再變的版本，之後開的對局都照它跑。</span></li>'; return; }
    ul.innerHTML = vs.map(function (v) {
      var latest = v.n === vs[0].n;
      return '<li><span class="bgw-vbadge">v' + v.n + '</span><div class="bg-row-main"><b>' + esc(v.note || v.name) + '</b><span>' + esc(when(v.createdAt)) + '・' + (latest ? '俱樂部可以用這一版開新桌' : '留給用這一版開的對局：續玩、重播') + '</span></div>' + (latest ? U.tag('playable', '可以開桌') : '') +
        '<button type="button" class="bg-ic" data-a="export-v" data-v="' + esc(v.id) + '" aria-label="匯出 v' + v.n + ' 的檔案">' + icon('export') + '</button></li>';
    }).join('');
  }
  function paintList(list) {
    var ul = el0.querySelector('#bgw-plist'), n = el0.querySelector('#bgw-plist-n'); if (!ul) return;
    var cur = app0.rec && app0.rec.id;
    if (n) n.textContent = list.length ? list.length + ' 份' : '';
    if (!list.length) { ul.innerHTML = '<li class="bgw-empty-row"><span>這台裝置上還沒有企劃。</span></li>'; return; }
    ul.innerHTML = list.map(function (r) {
      var on = r.id === cur;
      return '<li class="bgw-prow' + (on ? ' is-cur' : '') + '"><button type="button" class="bgw-prow-main" data-a="open" data-id="' + esc(r.id) + '"' + (on ? ' aria-current="true"' : '') + '>' +
        '<span class="bgw-prow-ic" aria-hidden="true">' + icon('project') + '</span><span class="bg-row-main"><b>' + esc(r.name) + '</b><span>' + (on ? '正在編輯・' : '') + esc(when(r.updatedAt)) + (r.published ? '・已凍結 v' + r.published : '') + '・' + Math.max(1, Math.round((r.size || 0) / 1024)) + ' KB</span></span></button>' +
        '<button type="button" class="bg-ic" data-a="pmenu" data-id="' + esc(r.id) + '" aria-label="「' + esc(r.name) + '」的更多動作">' + icon('more') + '</button></li>';
    }).join('');
  }
  function starters() {
    var t = TPL()['rose-nocturne'];
    return '<div class="bgw-starters">' + (t ? '<button type="button" class="bgw-tpl" data-a="from-tpl" data-t="rose-nocturne"><span class="bgw-tpl-art" aria-hidden="true">' + sketch(t) + '</span><span class="bgw-tpl-main"><small>模板・地產經營</small><b>' + esc(t.manifest.name) + '</b><span>' + esc(t.manifest.blurb || '') + '</span><em>從模板複製一份</em></span></button>' : '<p class="bg-small">模板沒有載入。</p>') +
      '<div class="bgw-starters-row"><button type="button" class="bg-btn is-ghost" data-a="new">' + icon('plus') + '空白企劃</button>' +
      '<button type="button" class="bg-btn is-ghost" data-a="import">' + icon('import') + '匯入檔案</button><input type="file" accept=".json,application/json" hidden id="bgw-file" aria-hidden="true" tabindex="-1"></div></div>';
  }
  function notices(mode) {
    var out = '<div class="bgw-notes">';
    if (mode === 'memory') out += '<div class="bg-notice" role="note">' + icon('warn') + '<div class="bg-notice-main"><b>這次的資料關掉就沒了</b><span>這個瀏覽器不讓工坊存資料（可能是無痕模式）。做好的企劃記得先匯出成檔案。</span></div></div>';
    if (!(root.WOS && root.WOS.live)) out += '<div class="bg-notice" role="note">' + icon('info') + '<div class="bg-notice-main"><b>示範模式</b><span>現在不是在餘溫裡打開的。企劃一樣存在這個瀏覽器裡；測試室的 AI 席位照規則下棋，不需要模型。</span></div></div>';
    out += '<div class="bg-notice" role="note">' + icon('lock') + '<div class="bg-notice-main"><b>雲端儲存與分享：尚未接入</b><span>企劃存在這台裝置。要備份或換裝置，請匯出檔案。</span></div></div>';
    return out + '</div>';
  }

  function onClick(e) {
    var b = e.target.closest('[data-a]'); if (!b || !el0.contains(b)) return;
    var a = b.getAttribute('data-a'), app = app0, S0 = S(), id = b.getAttribute('data-id');
    if (a === 'open') { if (app.rec && app.rec.id === id) { app.page.tab('board'); return; } S0.projects.get(id).then(function (r) { if (r) { app.open(r); app.toast('打開「' + r.name + '」'); render(); } else app.toast('這份企劃讀不出來', 'error'); }); }
    else if (a === 'from-tpl') fromTemplate(b.getAttribute('data-t'));
    else if (a === 'new') create(W.model.blank('我的桌遊'), 'new', '空白企劃');
    else if (a === 'import') { var f = el0.querySelector('#bgw-file'); if (f) { f.value = ''; f.click(); } }
    else if (a === 'rename') rename();
    else if (a === 'export') exportRec(app.rec && app.rec.id, null);
    else if (a === 'export-v') exportRec(null, b.getAttribute('data-v'));
    else if (a === 'publish') publish();
    else if (a === 'checks') checks();
    else if (a === 'pmenu') menu(id, b);
  }
  function create(data, origin, what) {
    var app = app0;
    S().projects.save({ name: data.manifest.name, data: data, origin: origin }).then(function (rec) {
      if (!rec) { app.toast('存不進這台裝置，沒辦法建立企劃。', 'error'); return; }
      app.open(rec); app.toast('建立了' + what + '「' + rec.name + '」'); render();
    });
  }
  function fromTemplate(id) {
    var t = TPL()[id]; if (!t) return;
    var data = W.model.fromTemplate(t);
    data.manifest.name = (t.manifest.name + '・我的版本').slice(0, 40);
    create(data, 'template:' + id, '模板的複本');
  }
  function rename() {
    var app = app0, p = app.project(); if (!p) return;
    var d = U.drawer(app.root, { title: '企劃的名字', body: '<label class="bg-field"><span>名字（40 字內）</span><input class="bg-input" id="bgw-rn" maxlength="40" value="' + esc(p.manifest.name) + '" autofocus></label><label class="bg-field" style="margin-top:14px"><span>一句話介紹（會出現在俱樂部）</span><textarea class="bg-input bgw-ta" id="bgw-rb" maxlength="300" rows="3">' + esc(p.manifest.blurb || '') + '</textarea></label>',
      foot: '<button type="button" class="bg-btn is-ghost" data-close>取消</button><button type="button" class="bg-btn is-primary" id="bgw-rn-ok">改好了</button>' });
    d.foot.querySelector('#bgw-rn-ok').addEventListener('click', function () {
      var v = d.body.querySelector('#bgw-rn').value, bl = d.body.querySelector('#bgw-rb').value;
      if (app.edit('改名字', function (q) { W.ops.rename(q, v); W.ops.manifest(q, 'blurb', bl.slice(0, 300)); })) { d.close(); render(); }
    });
  }
  function download(text, name) {
    try {
      var blob = new Blob([text], { type: 'application/json' }), url = URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = url; a.download = name; a.rel = 'noopener'; doc.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function fileName(n) { return String(n || '企劃').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) + '.warmth-boardgame.json'; }
  function exportRec(id, vid) {
    var app = app0;
    (app.H && app.H.dirty() ? app.save() : Promise.resolve(true)).then(function () { return S().exportProject(id, vid ? { version: vid } : null); }).then(function (text) {
      if (!text) { app.toast('匯出失敗：讀不到這份企劃。', 'error'); return; }
      var nm = JSON.parse(text).name || 'project';
      if (download(text, fileName(nm + (vid ? '-v' + vid.split('@')[1] : '')))) app.toast('已匯出「' + nm + '」（' + Math.max(1, Math.round(text.length / 1024)) + ' KB）');
      else app.toast('這個環境不讓下載檔案。', 'error');
    });
  }
  function importFile(input) {
    var app = app0, f = input.files && input.files[0]; if (!f) return;
    if (f.size > (S().IMPORT_MAX || 2097152)) { showErrors('匯入不了', [{ code: 'TOO_LARGE', msg: '檔案太大（上限 2 MB）。' }]); return; }
    var rd = new FileReader();
    rd.onload = function () {
      S().importProject(String(rd.result || ''), root.BGValidate.project).then(function (r) {
        if (!r.ok) { showErrors('這個檔案不能匯入', r.errors, r.warnings); return; }
        app.open(r.project); render();
        app.toast('匯入了「' + r.project.name + '」' + (r.warnings.length ? '（' + r.warnings.length + ' 個提醒）' : ''));
      });
    };
    rd.onerror = function () { showErrors('匯入不了', [{ code: 'READ', msg: '檔案讀不出來。' }]); };
    rd.readAsText(f);
  }
  function showErrors(title, errs, warns) {
    var list = (errs || []).slice(0, 12).map(function (x) { return '<li><b>' + esc(x.msg) + '</b>' + (x.path ? '<code>' + esc(String(x.path).slice(0, 90)) + '</code>' : '') + '</li>'; }).join('');
    U.drawer(app0.root, { title: title, body: '<p class="bg-body">為了安全，工坊只接受通過檢查的企劃檔；這個檔案沒有被存進來，也沒有顯示裡面的內容。</p><ul class="bgw-errlist">' + list + '</ul>' + ((errs || []).length > 12 ? '<p class="bg-small">還有 ' + (errs.length - 12) + ' 個。</p>' : ''),
      foot: '<button type="button" class="bg-btn is-primary" data-close>知道了</button>' });
  }
  function publish() {
    var app = app0, p = app.project(); if (!p) return;
    app.revalidate(true);
    var v = app.validation;
    if (v && v.errors.length) { app.toast('還有 ' + v.errors.length + ' 個錯誤，修好才能凍結。', 'error'); checks(); return; }
    var d = U.drawer(app.root, { title: '凍結這一版', body: '<p class="bg-body">凍結＝把現在的企劃存成第 ' + ((app.rec.published || 0) + 1) + ' 版，之後不會再變。用它開的對局與存檔，不會因為你繼續改企劃而跑掉。</p>' +
      '<label class="bg-field" style="margin-top:14px"><span>這一版改了什麼（可以不寫）</span><input class="bg-input" id="bgw-vnote" maxlength="200" placeholder="例如：初雪改成直接蓋一棟劇院" autofocus></label>',
      foot: '<button type="button" class="bg-btn is-ghost" data-close>取消</button><button type="button" class="bg-btn is-primary" id="bgw-pub-ok">' + icon('lock') + '凍結</button>' });
    d.foot.querySelector('#bgw-pub-ok').addEventListener('click', function () {
      var note = d.body.querySelector('#bgw-vnote').value;
      var btn = d.foot.querySelector('#bgw-pub-ok'); if (btn.disabled) return; btn.disabled = true;
      // 先存；存不進去就不凍結（版本是從裝置上存好的企劃複製的，雜湊也要照存好的那一份算）
      app.save().then(function (ok) {
        if (!ok) return { fail: '企劃存不進這台裝置，所以沒有凍結。等「已存」出現再試一次。' };
        if (app.H.dirty()) return { fail: '還有剛改的東西在存，等「已存」出現再凍結。' };
        return S().versions.publish(app.rec.id, root.BGEngine.hashOf(app.H.peek()), note);
      }).then(function (ver) {
        d.close();
        if (ver && ver.fail) { app.toast(ver.fail, 'error'); return; }
        if (!ver) { app.toast('凍結失敗：存不進這台裝置。', 'error'); return; }
        app.rec.published = ver.n; app.toast('已凍結第 ' + ver.n + ' 版。俱樂部的遊戲庫可以用這一版開桌'); render();
        // 通知同一台裝置上開著的俱樂部頁：有新的凍結版本（俱樂部收到就登錄成遊戲）
        try { if (root.BroadcastChannel) { var bc = new root.BroadcastChannel('warmth-boardgame'); bc.postMessage({ type: 'version:published', projectId: app.rec.id, n: ver.n }); bc.close(); } } catch (e) { /* 舊瀏覽器：俱樂部回到前景時也會再查一次 */ }
      });
    });
  }
  function checks() {
    var app = app0, v = app.validation; if (!v) return;
    var row = function (x, kind) {
      var at = W.locate(x.path), where = at.ruleId ? '規則 ' + ((W.model.rule(app.project(), at.ruleId) || {}).name || at.ruleId) + (at.nodeId ? '・節點 ' + at.nodeId : '') : at.cardId ? '卡牌 ' + at.cardId : at.tileId ? '地塊 ' + ((W.model.tile(app.project(), at.tileId) || {}).name || at.tileId) : '企劃設定';
      return '<li data-k="' + kind + '"><button type="button" class="bgw-errjump" data-path="' + esc(x.path) + '">' + icon(kind === 'error' ? 'warn' : 'info') + '<span><b>' + esc(x.msg) + '</b><small>' + esc(where) + '</small></span>' + icon('chevron') + '</button></li>';
    };
    var body = (v.errors.length ? '<h3 class="bgw-h3">要修好的錯誤（' + v.errors.length + '）</h3><ul class="bgw-errlist is-jump">' + v.errors.map(function (x) { return row(x, 'error'); }).join('') + '</ul>' : '<p class="bg-body">沒有錯誤：可以試玩、可以凍結。</p>') +
      (v.warnings.length ? '<h3 class="bgw-h3">提醒（' + v.warnings.length + '）</h3><ul class="bgw-errlist is-jump">' + v.warnings.slice(0, 40).map(function (x) { return row(x, 'warn'); }).join('') + '</ul>' : '');
    var d = U.drawer(app.root, { title: '規則檢查', body: body });
    d.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-path]'); if (!b) return;
      var at = W.locate(b.getAttribute('data-path')); d.close();
      app.go(at.tab === 'project' ? 'project' : at.tab, at);
    });
  }
  function menu(id, btn) {
    var app = app0;
    S().projects.get(id).then(function (r) {
      if (!r) return;
      var d = U.drawer(app.root, { title: r.name, body: '<div class="bgw-menu">' +
        '<button type="button" class="bgw-menu-row" data-m="open">' + icon('project') + '<span><b>打開</b><small>在製圖桌上編輯這份</small></span></button>' +
        '<button type="button" class="bgw-menu-row" data-m="dup">' + icon('cards') + '<span><b>複製一份</b><small>新的 id，凍結次數歸零</small></span></button>' +
        '<button type="button" class="bgw-menu-row" data-m="export">' + icon('export') + '<span><b>匯出檔案</b><small>備份或帶到別的裝置</small></span></button>' +
        '<button type="button" class="bgw-menu-row is-danger" data-m="del">' + icon('trash') + '<span><b>刪除</b><small>連同凍結的版本一起刪掉，不能復原</small></span></button></div>' });
      d.body.addEventListener('click', function (e) {
        var m = e.target.closest('[data-m]'); if (!m) return; m = m.getAttribute('data-m'); d.close();
        if (m === 'open') { if (!(app.rec && app.rec.id === id)) { app.open(r); render(); } }
        else if (m === 'dup') S().projects.duplicate(id).then(function (c) { if (c) { app.toast('複製了「' + c.name + '」'); render(); } });
        else if (m === 'export') exportRec(id, null);
        else if (m === 'del') setTimeout(function () {
          U.confirm(app.root, { title: '刪除「' + r.name + '」？', text: '企劃與它所有凍結的版本都會從這台裝置刪掉，沒辦法復原。要保留的話，先匯出檔案。', ok: '刪除', cancel: '先不要', danger: true }).then(function (y) {
            if (!y) return;
            S().projects.remove(id).then(function () {
              if (app.rec && app.rec.id === id) { app.close(); try { S().prefs.del('workshop.current'); } catch (e2) { /* 略過 */ } }
              app.toast('已刪除「' + r.name + '」'); render();
            });
          });
        }, 340);
      });
    });
  }
})(window);
