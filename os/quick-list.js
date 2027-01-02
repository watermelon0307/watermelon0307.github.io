/* WARMTH QUICK · 消息列表的手勢與批量管理（window.YWQL）
   左滑、右滑本身在 wx-manage.js；這裡是其餘的：雙擊頭像看名片、長按名字改備註、點簽名就地改、長按空白處批量管理、下拉搜尋、長按分組改名換色。
   每一項都能在快捷中心的「手勢」換掉或關掉。資料在 ../yw-quick-core.js，動作借 quick-chat.js。說明：docs/quick.md */
(function () {
  'use strict';
  var W = window.WOS, Q = window.YWQuick, QC = window.YWQuickChat;
  if (!W || !Q || !QC || window.YWQL) return;
  var esc = Q.esc, arr = Q.arr, svg = Q.svg, done = false;
  function kit() { return window.WXM && window.WXM.kit; }
  function ges() { return Q.cfg().ges; }
  function mine(c) { return c && !c.remote && !c.isGroup && c.chId; }

  // 標為未讀：只記在這台裝置；打開聊天或標成已讀就消掉
  function unread(id, on) { var o = Object.assign({}, Q.local().un); if (!!o[id] === !!on) return; if (on) o[id] = Date.now(); else delete o[id]; Q.setLocal({ un: o }); }
  function muted(c) { return mine(c) && !!QC.ids.relOf(c.key).mute; }
  function again() { var K = kit(); if (K) K.repaint(); }
  function mute(c) {
    if (!mine(c)) { W.toast('群聊和朋友的通知，在聊天室裡面設定'); return; }
    if (muted(c)) { QC.setMute(c.key, 0).then(again); return; }
    var ctl = Q.sheet({ label: '免打擾', html: '<div class="yq-h"><b>免打擾</b><p>' + esc(c.name) + ' 照常傳訊息，只是不跳通知</p></div>' + [['3600000', '1 小時'], ['28800000', '8 小時'], ['86400000', '24 小時'], ['-1', '直到我關掉']].map(function (x) { return '<button type="button" class="yq-li" data-q="m" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join(''), act: function (k, b) { ctl.close(); QC.setMute(c.key, +b.getAttribute('data-v')).then(again); } });
  }
  function actions(c) {
    var l = [];
    if (mine(c)) {
      l.push({ label: '角色快捷', icon: '✦', run: function () { QC.panel(c.key); } }, { label: '改備註', icon: '✎', run: function () { QC.panel(c.key, 'name'); } }, { label: '改簽名', icon: '❝', run: function () { QC.sig(c.key); } },
        { label: muted(c) ? '關閉免打擾' : '免打擾', icon: '◐', run: function () { mute(c); } });
    }
    if (!c.unread && !c.remote) l.push({ label: '標為未讀', icon: '●', run: function () { unread(c.id, true); again(); } });
    l.push({ label: '批量管理', icon: '☰', run: function () { batch(c.key); } });
    return l;
  }

  // ---------- 批量管理 ----------
  function batch(first) {
    var K = kit(); if (!K) return;
    var sel = first ? [first] : [], list = function () { return K.convs().filter(function (c) { return !c.remote; }); };
    function html() {
      var n = sel.length, d = n ? '' : ' disabled';
      var book = Q.chars(), marked = new Set(sel);
      return '<div class="yq-h"><b>批量管理</b><p>' + (n ? '選了 ' + n + ' 段聊天' : '點一下選起來') + '</p></div>' + list().map(function (c) {
        var on = marked.has(c.key), g = c.chId && book[c.chId]?.grp;
        return '<button type="button" class="yq-li" role="checkbox" aria-checked="' + on + '" data-q="s" data-v="' + esc(c.key) + '"><span class="yq-ck">' + svg('M5 12.500l4.500 4.500L19 7.500') + '</span>' + (c.chId ? QC.ids.av(c.key) : '<span class="yq-av">群</span>') + '<span class="t1">' + esc(c.name) + '</span><span class="r">' + esc([c.pinned ? '置頂' : '', g].filter(Boolean).join(' · ')) + '</span></button>';
      }).join('') + '<div class="yq-stick"><div class="yq-chips sc"><button type="button" class="yq-chip" data-q="all">' + (n === list().length ? '全不選' : '全選') + '</button><button type="button" class="yq-chip" data-q="pin"' + d + '>置頂</button><button type="button" class="yq-chip" data-q="unpin"' + d + '>取消置頂</button><button type="button" class="yq-chip" data-q="read"' + d + '>已讀</button><button type="button" class="yq-chip" data-q="mute"' + d + '>免打擾</button><button type="button" class="yq-chip" data-q="grp"' + d + '>移到分組</button><button type="button" class="yq-chip" data-q="arch"' + d + '>封存</button></div></div>';
    }
    var ctl = Q.sheet({ label: '批量管理', html: html(), act: function (k, b) {
      var selected = new Set(sel);
      var cs = list().filter(function (c) { return selected.has(c.key); });
      if (k === 's') { var v = b.getAttribute('data-v'); sel = sel.indexOf(v) >= 0 ? sel.filter(function (x) { return x !== v; }) : sel.concat(v); ctl.set(html()); }
      else if (k === 'all') { sel = sel.length === list().length ? [] : list().map(function (c) { return c.key; }); ctl.set(html()); }
      else if (k === 'grp') { ctl.close(); toGroup(cs.filter(mine)); }
      else {
        ctl.close();
        if (k === 'arch') cs.forEach(K.doHide); else if (k === 'read') { if (K.markRoomsRead) K.markRoomsRead(cs); else W.toast('請重新開啟聊天列表再試'); }
        else if (k === 'mute') cs.filter(mine).reduce(function (p, c) { return p.then(function () { return muted(c) ? 0 : QC.setMute(c.key, -1); }); }, Promise.resolve()).then(again);
        else cs.filter(function (c) { return !!c.pinned !== (k === 'pin'); }).reduce(function (p, c) { return p.then(function () { return K.setPin(c, k === 'pin'); }); }, Promise.resolve());
      }
    } });
  }
  function toGroup(cs) {
    if (!cs.length) { W.toast('只有角色可以分組'); return; }
    var ctl = Q.sheet({ label: '移到分組', html: '<div class="yq-h"><b>移到哪一組</b><p>' + esc(cs.map(function (c) { return c.name; }).slice(0, 4).join('、')) + (cs.length > 4 ? '…' : '') + '</p></div>' + Q.groups().map(function (g) { return '<button type="button" class="yq-li" data-q="g" data-v="' + esc(g[0]) + '"><i class="yq-dot" style="--c:' + Q.hex(g[1]) + '"></i>' + esc(g[0]) + '</button>'; }).join('') + '<button type="button" class="yq-li" data-q="g" data-v="">不分組</button><div class="yq-row2"><button type="button" class="yq-btn" data-q="ed">管理分組</button></div>', act: function (k, b) {
      if (k === 'ed') { ctl.close(); groups(); return; }
      var g = b.getAttribute('data-v');
      if (!Q.moveGroup(cs.map(c=>c.chId),g)) { W.toast('未能移動，請檢查可用空間和分組後重試'); return; }
      ctl.close(); W.toast(g ? '移到「' + g + '」了' : '移出分組了');
    } });
  }
  function groups() {
    var previous = Q.groups(true);
    if (!previous) { W.toast('暫時讀不到分組，請稍後再試'); return; }
    var g = Q.clone(previous);
    function html() {
      return '<div class="yq-h"><b>分組</b><p>名字、顏色、先後都可以改</p></div><div data-s="g">' + g.map(function (x, i) { return '<div class="yq-li" data-i="' + i + '"><input type="color" value="' + (Q.hex(x[1]) || '#a9b8f0') + '" data-f="c" data-v="' + i + '" aria-label="' + esc(x[0]) + ' 的顏色" class="yq-col"><input class="yq-in" maxlength="8" data-f="n" data-v="' + i + '" value="' + esc(x[0]) + '" aria-label="分組名稱"><button type="button" class="yq-mini" data-q="d" data-v="' + i + '" aria-label="刪除 ' + esc(x[0]) + '">' + svg('M6 6l12 12M18 6L6 18') + '</button><button type="button" class="yq-hd2" aria-label="拖曳排序，也可以按上下鍵">' + svg('M5 9h14M5 15h14') + '</button></div>'; }).join('') + '</div><div class="yq-row2"><button type="button" class="yq-btn" data-q="add">新增分組</button></div><p class="yq-note">刪掉分組不會刪角色，只是回到沒有分組。</p>';
    }
    function save() {
      if (Q.editGroups(previous,g)) { previous=Q.clone(g); return true; }
      W.toast('分組已變更或無法儲存，請確認後重試');
      previous=Q.groups(true);
      if (!previous) { ctl.close(); return false; }
      g=Q.clone(previous);
      return false;
    }
    function wire() { Q.sortable(ctl.body.querySelector('[data-s="g"]'), function (o) { g = o.map(function (i) { return g[+i]; }); save(); ctl.set(html()); wire(); }); }
    var ctl = Q.sheet({ label: '管理分組', html: html(), act: function (k, b) {
      if (k === 'add') { if (g.length >= 12) { W.toast('最多 12 組'); return; } var n = 1; while (g.some(function (x) { return x[0] === '分組 ' + n; })) n++; g.push(['分組 ' + n, '#A9B8F0']); }
      else { if (g.length < 2) { W.toast('至少留一組'); return; } g.splice(+b.getAttribute('data-v'), 1); }
      save(); ctl.set(html()); wire();
    }, change: function (t) {
      var i = +t.getAttribute('data-v'), x = g[i]; if (!x) return;
      if (t.getAttribute('data-f') === 'c') x[1] = Q.hex(t.value) || x[1];
      else { var v = Q.cut(t.value.trim(), 8), was = x[0]; if (!v || g.some(function (y, j) { return j !== i && y[0] === v; })) { W.toast('換一個沒有用過的名字'); t.value = was; return; } x[0] = v; }
      if (!save()) { ctl.set(html()); wire(); }
      else if (t.getAttribute('data-f') === 'n') {
        t.value=x[0];
        var row=t.closest('[data-i]');
        row.querySelector('[data-f="c"]').setAttribute('aria-label',x[0]+' 的顏色');
        row.querySelector('[data-q="d"]').setAttribute('aria-label','刪除 '+x[0]);
      }
    } });
    wire();
  }

  // ---------- 列表上的手勢 ----------
  function attach() {
    var K = kit(); if (!K || done) return; done = true;
    var box = K.inbox, layer = K.layer, tapT = 0, tapK = '', pass = false;
    function rowKey(t) { var r = t.closest && t.closest('[data-wx="open"][data-k]'); return r && layer.contains(r) ? r : null; }
    // 雙擊頭像 → 名片（單擊照常進聊天，只在頭像上多等一下）；點簽名 → 就地改
    document.addEventListener('click', function (e) {
      var t = e.target, r = t.closest && rowKey(t); if (!r || pass || !e.detail) return;
      var c = K.find(r.getAttribute('data-k')); if (!mine(c)) return;
      if (t.closest('[data-sig]') && ges().sig !== 'off') { e.preventDefault(); e.stopPropagation(); QC.sig(c.key); return; }
      if (!t.closest('.av, [class*="cs-av"]') || ges().dbl === 'off') return;
      e.preventDefault(); e.stopPropagation();
      if (tapT && tapK === c.key) { clearTimeout(tapT); tapT = 0; if (ges().dbl === 'panel') QC.panel(c.key); else QC.card(c.key); return; }
      clearTimeout(tapT); tapK = c.key;
      tapT = setTimeout(function () { tapT = 0; pass = true; try { (r.isConnected ? r : layer.querySelector('[data-wx="open"][data-k="' + CSS.escape(c.key) + '"]') || r).click(); } finally { pass = false; } }, 250);
    }, true);
    // 長按名字 → 備註；通訊錄長按整列 → 快捷面板。和原本的長按選單共用同一套觸發
    (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(function (m) {
      function name(node) {
        var r = rowKey(node), c = r && K.find(r.getAttribute('data-k')); if (!c) return [];
        if (!mine(c) || ges().name === 'off') return box.contains(r) ? K.actions(c, r) : [];
        return { present: function () { QC.panel(c.key, 'name'); } };
      }
      m.registerMenu('.wx-row .tx > b > span, .wxt-row .tx > b > span, .cs-row .cs-name', name);
      m.registerMenu('.wx-cgrp [data-wx="open"], .cs-crow', function (node) { var c = K.find(node.getAttribute('data-k')); return mine(c) ? { present: function () { QC.panel(c.key); } } : []; });
      m.registerMenu('.wf-tabs [data-g]', function () { return { present: groups }; });
    }).catch(function () { /* Old offline bridge. Swiping and ordinary taps still work. */ });
    // 長按空白處 → 批量管理
    var h = 0, hx = 0, hy = 0;
    function off() { clearTimeout(h); h = 0; }
    box.addEventListener('pointerdown', function (e) { off(); if (e.button > 0 || ges().blank === 'off' || e.target.closest('button,input,a,label,select,textarea,[role="button"]')) return; hx = e.clientX; hy = e.clientY; h = setTimeout(function () { h = 0; batch(); }, 560); });
    box.addEventListener('pointermove', function (e) { if (h && Math.hypot(e.clientX - hx, e.clientY - hy) > 10) off(); });
    ['pointerup', 'pointercancel', 'scroll'].forEach(function (n) { box.addEventListener(n, off, true); });
    // 已經在最上面還往下拉 → 游標進搜尋框
    var py = 0, on = false, tip = null;
    box.addEventListener('touchstart', function (e) { var sc = box.firstChild; on = ges().pull !== 'off' && e.touches.length === 1 && sc && sc.scrollTop <= 0; py = on ? e.touches[0].clientY : 0; }, { passive: true });
    box.addEventListener('touchmove', function (e) {
      if (!on) return; var d = e.touches[0].clientY - py;
      if (d > 40 && !tip) { tip = document.createElement('div'); tip.className = 'yq yq-pull'; document.body.appendChild(tip); }
      if (tip) { tip.textContent = d > 96 ? '放開就搜尋' : '下拉搜尋'; tip.style.opacity = String(Math.min(1, Math.max(0, (d - 40) / 50))); if (d < 20) { tip.remove(); tip = null; } }
    }, { passive: true });
    function endPull(e) { var go = tip && tip.textContent === '放開就搜尋' && e.type === 'touchend'; if (tip) tip.remove(); tip = null; on = false; if (go) { var q = box.querySelector('#wx-q'); if (q) q.focus(); } }
    box.addEventListener('touchend', endPull); box.addEventListener('touchcancel', endPull);
    var refresh=0;
    Q.on(function (key,why) {
      if (why==='ops' || refresh) return;
      refresh=setTimeout(function () { refresh=0; again(); },0);
    });
    again();
  }
  window.YWQL = { unread: unread, muted: muted, mute: mute, actions: actions, batch: batch, groups: groups, attach: attach };
  if (kit()) attach();
})();
