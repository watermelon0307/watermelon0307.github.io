/* WARMTH QUICK｜餘溫快捷中心 · 外殼（window.YWQuickHub）
   全域搜尋、快捷鍵、工作流、工具箱編輯、浮動記事本、剪貼簿、最近操作，以及 Rainbow Float（虹幣浮球）。
   聊天室裡的面板在 os/quick-chat.js；資料與規則在 yw-quick-core.js。全部免費；會花虹幣的動作只負責帶過去，價錢與確認照原本的功能。
   餘額只讀餘溫帳號的錢包（YWOfficial.wallet），沒登入就說沒登入，不拿本機的遊戲幣充數。說明：docs/quick.md */
(function () {
  'use strict';
  var Q = window.YWQuick;
  if (!Q || window !== window.top || window.YWQuickHub) return;
  var esc = Q.esc, svg = Q.svg, arr = Q.arr, obj = Q.obj, H = document.documentElement;
  function OS() { return window.WarmthOS || {}; }
  function toast(t) { try { if (OS().toast) { OS().toast(t); return; } } catch (e) { /* 略過 */ } }
  function go(p) { if (OS().nav) OS().nav(p, {}); }
  function chatWin() { var f = Array.prototype.filter.call(document.querySelectorAll('iframe'), function (x) { return /\/os\/Main(\.dc)?\.html/.test(x.src || ''); }), i; for (i = f.length - 1; i >= 0; i--) try { if (f[i].contentWindow.YWQuickChat) return f[i].contentWindow; } catch (e) { /* 別的來源 */ } return null; }
  function onChat() { return OS().current === 'Main'; }
  /** 到聊天頁做一件事：已經開著就直接做；沒有就先打開，等它好 */
  function withChat(fn) {
    var w = chatWin();
    if (w && onChat()) { fn(w.YWQuickChat); return; }
    go('Main.dc.html');
    var n = 0, t = setInterval(function () { var c = chatWin(); if (c && onChat()) { clearInterval(t); setTimeout(function () { fn(c.YWQuickChat); }, 260); } else if (++n > 80) { clearInterval(t); toast('聊天還在載入，等一下再試'); } }, 150);
  }
  function here() { var w = chatWin(); try { return w && onChat() ? w.YWQuickChat.who() : null; } catch (e) { return null; } }
  function chips(k, l, cur) { return '<div class="yq-chips" role="group">' + l.map(function (x) { return '<button type="button" class="yq-chip" data-q="' + k + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (x[0] === cur) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>'; }
  function tg(k, t, sub, on) { return '<button type="button" class="yq-tg" role="switch" aria-checked="' + !!on + '" data-q="' + k + '" data-fk="tg-' + k + '"><span>' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span><i aria-hidden="true"></i></button>'; }
  function head(t, s) { return '<div class="yq-h"><b>' + esc(t) + '</b>' + (s ? '<p>' + esc(s) + '</p>' : '') + '</div>'; }
  function li(k, ic, t, sub, v, r) { return '<button type="button" class="yq-li" data-q="' + k + '"' + (v != null ? ' data-v="' + esc(v) + '"' : '') + '><span class="ic">' + svg(Q.P[ic] || ic) + '</span><span>' + esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + (r ? '<span class="r">' + esc(r) + '</span>' : '') + svg('M9 6l6 6-6 6', 'chev') + '</button>'; }
  var HANDLE = '<button type="button" class="yq-hd2" aria-label="拖曳排序，也可以按方向鍵">' + svg('M5 9h14M5 15h14') + '</button>', X = 'M6 6l12 12M18 6L6 18';
  /** 一張可以整張重畫的面板：act(動作, 按鈕, 重畫, 面板)；c.re() 從外面重畫 */
  function page(label, html, act, more) { var c; function re() { c.set(html()); if (c.wire) c.wire(); } c = Q.sheet(Object.assign({ label: label, html: html(), act: function (k, b, e) { act(k, b, re, c, e); } }, more || {})); c.re = re; return c; }

  // ================= 執行 =================
  var GO = { newnote: 1, fav: 'Favorites.html', closet: 'Closet.dc.html', album: 'Album.html', lang: 'Academy.html', game: 'Play.html', short: 'Shortcuts.html', backup: 'Settings.dc.html#data', usage: 'Store.html#usage', limit: 'Store.html#usage' };
  function run(k, a) {
    var T = Q.TOOLS[k];
    if (PANEL[k]) { PANEL[k](a); return true; }
    if (k === 'plan' || k === 'newnote') { withChat(function (c) { c.run(k, a); }); return true; }
    if (typeof GO[k] === 'string') { go(GO[k]); if (k === 'limit') setTimeout(function () { toast('在這一頁的「每日虹幣花費上限」設定'); }, 900); return true; }
    if (k === 'alt') { if (OS().identitySheet) OS().identitySheet(); return true; }
    if (k === 'split') { split(); return true; }
    if (T) { withChat(function (c) { c.run(k, a); }); return true; }
    return false;
  }
  function split() {
    if (innerWidth < 640) { if (!OS().switcher || !OS().switcher()) toast('再開一個 App，就能在這裡切換'); return; }
    var b = Array.prototype.filter.call(document.querySelectorAll('.wos-tile-button'), function (x) { return x.getClientRects().length; }).pop();
    if (b) b.click(); else toast('先打開一個 App，再分割');
  }

  // ================= 快捷中心 =================
  function hub() {
    var h = here(), all = false;
    function tools(l) { return '<div class="yq-grid">' + l.map(function (k) { var t = Q.TOOLS[k]; return '<button type="button" class="yq-tool" data-q="t" data-v="' + k + '"><span>' + svg(t.p) + '</span>' + esc(t.sh || t.n) + '</button>'; }).join('') + '</div>'; }
    var c = page('餘溫快捷中心', function () {
      var f = Q.flows(), on = obj(Q.local().flow).id;
      return '<div class="yq-h"><span class="yq-hand">warmth quick</span><b>餘溫快捷中心</b></div><button type="button" class="yq-seek" data-q="spot">' + svg(Q.P.search) + '<span>找功能、角色、聊天記錄</span><kbd>' + esc(Q.showKey(Q.cfg().keys.spot)) + '</kbd></button>' +
        '<div class="yq-sec">' + (h ? esc(h.name) + ' 的工具箱' : '工具箱') + '<button type="button" data-q="p" data-v="box">編輯</button></div>' + tools(Q.box(h && h.id)) +
        '<div class="yq-sec">一鍵換成<button type="button" data-q="p" data-v="flow">編輯</button></div><div class="yq-flows">' + f.map(function (x) { return '<button type="button" data-q="f" data-v="' + esc(x.id) + '" aria-pressed="' + (on === x.id) + '" style="--c:' + (Q.hex(x.c) || '#A9B8F0') + '"><i>' + esc(x.e || '✦') + '</i>' + esc(x.n) + '</button>'; }).join('') + '</div>' + (on ? '<div class="yq-row2"><button type="button" class="yq-btn" data-q="back">還原成之前的設定</button></div>' : '') +
        '<div class="yq-sec">設定</div>' + li('p', 'panel', '快捷面板', '聊天室魔法棒裡的功能：釘選、排序、隱藏', 'bar') + li('p', 'M8 13V5.500a1.500 1.500 0 0 1 3 0V11m0-1.500a1.500 1.500 0 0 1 3 0V12m0-1a1.500 1.500 0 0 1 3 0v4a6 6 0 0 1-6 6c-2.500 0-3.700-1-5-3.200L4 14.500a1.600 1.600 0 0 1 2.600-1.800L8 14', '手勢', '左滑、右滑、雙擊、長按做什麼', 'ges') + li('p', 'keys', '快捷鍵', '外接鍵盤和電腦', 'keys') + li('p', 'balance', 'Rainbow Float', '浮在畫面上的虹幣小球', 'float', Q.cfg().float.on ? '開' : '') +
        '<div class="yq-sec">隨手</div>' + li('p', 'ops', '最近操作', '改過什麼，可以撤銷', 'ops', Q.ops().length || '') + li('p', 'clip', '剪貼簿', '', 'clip') + li('p', 'pad', '浮動記事本', '', 'pad') + li('p', 'lang', '單字卡', '', 'words', arr(Q.cfg().words).length || '') + li('p', 'search', '斜線指令', '在輸入框打 / 就會出現', 'slash') +
        '<button type="button" class="yq-li" data-q="all" aria-expanded="' + all + '"><span>所有功能</span>' + svg(all ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6', 'chev') + '</button>' + (all ? tools(Object.keys(Q.TOOLS).filter(function (k) { return k !== 'more'; })) : '') +
        '<p class="yq-note">這裡的操作都免費。續寫、重新生成、翻譯這類要 AI 的，照聊天原本的價錢，會先問你。</p>';
    }, function (k, b, re) {
      var v = b.getAttribute('data-v');
      if (k === 'all') { all = !all; re(); }
      else if (k === 'back') { flowBack(); re(); }
      else { c.close(); if (k === 'spot') spot(); else if (k === 'f') flowRun(v); else run(v); }
    });
  }

  // ---------- 工具箱、快捷面板 ----------
  function boxEdit(id) {
    var h = here(), char = typeof id === 'string' && id ? id : h && h.id, scope = char && arr(Q.char(char).box).length ? 'char' : arr(Q.local().box).length ? 'dev' : 'all', l = Q.box(char).slice(), c;
    function name() { return h && h.id === char ? h.name : Q.char(char).rk || '這位角色'; }
    function html() {
      return head('工具箱', '拖曳排列，最多 8 個') + (char ? chips('sc', [['all', '所有角色'], ['char', '只給 ' + Q.cut(name(), 6)], ['dev', '只在這台裝置']], scope) : chips('sc', [['all', '所有角色'], ['dev', '只在這台裝置']], scope)) +
        '<div class="yq-sec">在列<em>' + l.length + ' / 8</em></div><div class="yq-grid yq-edit" data-s="b">' + l.map(function (k) { var t = Q.TOOLS[k]; return '<div class="yq-tool" data-i="' + k + '"><button type="button" class="yq-hd2" aria-label="拖曳排列 ' + esc(t.n) + '"><span>' + svg(t.p) + '</span></button>' + esc(t.sh || t.n) + '<button type="button" class="m" data-q="rm" data-v="' + k + '" aria-label="拿掉 ' + esc(t.n) + '">' + svg('M6 12h12') + '</button></div>'; }).join('') + '</div>' +
        '<div class="yq-sec">可以新增</div><div class="yq-chips">' + Object.keys(Q.TOOLS).filter(function (k) { return l.indexOf(k) < 0 && k !== 'more'; }).map(function (k) { return '<button type="button" class="yq-chip" data-q="add" data-v="' + k + '"' + (l.length >= 8 ? ' disabled' : '') + '>' + esc(Q.TOOLS[k].n) + '</button>'; }).join('') + '</div>' + (scope !== 'all' ? '<div class="yq-row2"><button type="button" class="yq-btn" data-q="clr">改回共用的</button></div>' : '');
    }
    function save() { if (scope === 'char') Q.setChar(char, { box: l.slice() }); else if (scope === 'dev') Q.setLocal({ box: l.slice() }); else Q.setCfg({ box: l.slice() }, '改了工具箱'); }
    c = page('編輯工具箱', html, function (k, b, re) {
      var v = b.getAttribute('data-v');
      if (k === 'sc') { scope = v; if (scope === 'all') { if (char) Q.setChar(char, { box: undefined }); Q.setLocal({ box: undefined }); } save(); }
      else if (k === 'rm') { if (l.length < 2) { toast('至少留一個'); return; } l = l.filter(function (x) { return x !== v; }); save(); }
      else if (k === 'add') { if (l.length >= 8) { toast('最多 8 個，先拿掉一個'); return; } l.push(v); save(); }
      else if (k === 'clr') { if (char) Q.setChar(char, { box: undefined }); Q.setLocal({ box: undefined }); scope = 'all'; l = Q.box().slice(); }
      re();
    });
    c.wire = function () { Q.sortable(c.body.querySelector('[data-s="b"]'), function (o) { l = o; save(); }); }; c.wire();
  }
  /** 編輯快捷面板：釘選、排序、隱藏、加入。done 有給的話，按「完成」會回到面板 */
  function barEdit(done) {
    function items(b) { return b.items.filter(function (k) { return Q.TOOLS[k] && k !== 'more'; }); }
    var c = page('編輯快捷面板', function () {
      var b = Q.cfg().bar, l = items(b), pins = arr(b.pins);
      return head('編輯快捷面板', '拖曳排序；按星星釘到最上面') + '<div data-s="b">' + l.map(function (k) {
        var t = Q.TOOLS[k], off = b.hide.indexOf(k) >= 0, pin = !off && pins.indexOf(k) >= 0;
        return '<div class="yq-li" data-i="' + k + '"><span class="ic"' + (off ? ' style="opacity:.45"' : '') + '>' + svg(t.p) + '</span><span' + (off ? ' style="opacity:.5"' : '') + '>' + esc(t.sh || t.n) + '</span>' +
          (off ? '' : '<button type="button" class="yq-mini yq-pinb" data-q="pin" data-v="' + k + '" data-fk="p-' + k + '" aria-pressed="' + pin + '" aria-label="' + (pin ? '取消釘選 ' : '釘選 ') + esc(t.n) + '">' + svg(Q.P.fav) + '</button>') +
          '<button type="button" class="yq-btn s" data-q="hide" data-v="' + k + '" data-fk="h-' + k + '">' + (off ? '顯示' : '隱藏') + '</button>' + HANDLE + '</div>';
      }).join('') + '</div><div class="yq-sec">加進來</div><div class="yq-chips">' + Object.keys(Q.TOOLS).filter(function (k) { return l.indexOf(k) < 0 && k !== 'more'; }).map(function (k) { return '<button type="button" class="yq-chip" data-q="add" data-v="' + k + '">' + esc(Q.TOOLS[k].n) + '</button>'; }).join('') + '</div>' +
        '<div class="yq-sec">聊天室</div>' + tg('long', '收合很長的訊息', '超過 900 字先收起來，點一下展開', Q.cfg().long !== false) +
        '<div class="yq-row2"><button type="button" class="yq-btn" data-q="def">恢復預設</button><button type="button" class="yq-btn p" data-q="ok">完成</button></div>';
    }, function (k, b, re) {
      var o = Object.assign({}, Q.cfg().bar), v = b.getAttribute('data-v'), pins = arr(o.pins);
      if (k === 'ok') { c.close(); if (typeof done === 'function') done(); return; }
      if (k === 'long') { Q.setCfg({ long: Q.cfg().long === false }); re(); return; }
      o.items = items(o);
      if (k === 'pin') o.pins = pins.indexOf(v) >= 0 ? pins.filter(function (x) { return x !== v; }) : pins.concat(v);
      else if (k === 'hide') { o.hide = o.hide.indexOf(v) >= 0 ? o.hide.filter(function (x) { return x !== v; }) : o.hide.concat(v); }
      else if (k === 'add') { o.items = o.items.concat(v); o.hide = o.hide.filter(function (x) { return x !== v; }); }
      Q.setCfg({ bar: k === 'def' ? undefined : o }, '改了快捷面板'); re();
    });
    c.wire = function () { Q.sortable(c.body.querySelector('[data-s="b"]'), function (l) { Q.setCfg({ bar: Object.assign({}, Q.cfg().bar, { items: l }) }, '排了快捷面板'); }); }; c.wire();
  }

  // ---------- 手勢 ----------
  function gestures() {
    var S = [['pin', '置頂'], ['mute', '免打擾'], ['archive', '封存'], ['read', '已讀／未讀'], ['del', '刪除']];
    page('手勢', function () {
      var g = Q.cfg().ges, one = function (k, t, l) { return '<div class="yq-sec">' + t + '</div>' + chips('g-' + k, l, g[k]); };
      return head('手勢', '在消息列表和聊天室頂端') + '<div class="yq-sec">往左滑<em>最多三個</em></div><div class="yq-chips">' + S.map(function (x) { return '<button type="button" class="yq-chip" data-q="sl" data-v="' + x[0] + '" aria-pressed="' + (g.swipeL.indexOf(x[0]) >= 0) + '">' + x[1] + '</button>'; }).join('') + '</div>' +
        one('swipeR', '往右滑', [['read', '已讀／未讀'], ['pin', '置頂'], ['off', '不用']]) + one('dbl', '雙擊頭像', [['card', '角色名片'], ['panel', '角色快捷'], ['off', '不用']]) + one('name', '長按名字', [['remark', '改備註'], ['off', '原本的選單']]) + one('sig', '點簽名', [['sig', '改簽名'], ['off', '不用']]) + one('blank', '長按空白處', [['batch', '批量管理'], ['off', '不用']]) + one('pull', '往下拉', [['search', '搜尋'], ['off', '不用']]) +
        '<p class="yq-note">右滑從畫面最左邊開始的那一段留給手機的返回手勢。長按整列一直是完整選單，刪除也在裡面。</p><div class="yq-row2"><button type="button" class="yq-btn" data-q="def">恢復預設</button></div>';
    }, function (k, b, re) {
      var g = Object.assign({}, Q.cfg().ges), v = b.getAttribute('data-v');
      if (k === 'sl') { if (g.swipeL.indexOf(v) >= 0) { if (g.swipeL.length < 2) { toast('至少留一個'); return; } g.swipeL = g.swipeL.filter(function (x) { return x !== v; }); } else { if (g.swipeL.length >= 3) { toast('最多三個，先取消一個'); return; } g.swipeL = S.map(function (x) { return x[0]; }).filter(function (x) { return x === v || g.swipeL.indexOf(x) >= 0; }); } }
      else if (k.indexOf('g-') === 0) g[k.slice(2)] = v;
      Q.setCfg({ ges: k === 'def' ? undefined : g }, '改了手勢'); re();
    });
  }

  // ---------- 快捷鍵 ----------
  var catching = '';
  function keys() {
    var err = '', c = page('快捷鍵', function () {
      var ks = Q.cfg().keys;
      return head('快捷鍵', '點一個，再按新的組合') + Object.keys(Q.KEYN).map(function (k) { return '<button type="button" class="yq-li" data-q="k" data-v="' + k + '" data-fk="k-' + k + '"><span>' + esc(Q.KEYN[k]) + (Q.HELD.indexOf(ks[k]) >= 0 ? '<small>瀏覽器分頁裡會被瀏覽器拿走，加到主畫面後才有用</small>' : '') + '</span><kbd class="yq-kbd' + (catching === k ? ' on' : '') + '">' + (catching === k ? '按下組合鍵' : esc(Q.showKey(ks[k]))) + '</kbd></button>'; }).join('') + '<p class="yq-note' + (err ? ' yq-err' : '') + '" role="status">' + esc(err || 'Esc 關閉面板、Shift + Enter 換行，固定不變。') + '</p><div class="yq-row2"><button type="button" class="yq-btn" data-q="def">恢復預設</button></div>';
    }, function (k, b, re) { err = ''; if (k === 'def') { catching = ''; Q.setCfg({ keys: undefined }, '快捷鍵恢復預設'); } else catching = catching === b.getAttribute('data-v') ? '' : b.getAttribute('data-v'); re(); }, { onClose: function () { catching = ''; } });
    c.el.addEventListener('keydown', function (e) {
      if (!catching) return; e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { catching = ''; err = ''; c.re(); return; }
      var m = Q.combo(e); if (!m) return;
      err = Q.conflict(catching, m); if (!err) { var ks = Object.assign({}, Q.cfg().keys); ks[catching] = m; Q.setCfg({ keys: ks }, '「' + Q.KEYN[catching] + '」改成 ' + Q.showKey(m)); catching = ''; }
      c.re();
    }, true);
  }
  function onKey(e) {
    if (e.isComposing || e.keyCode === 229 || e.repeat || e.defaultPrevented || catching) return;
    var c = Q.combo(e), a = c && Q.keyAction(c); if (!a) return;
    // 聊天以外的頁面，只接管全域搜尋和記事本，免得搶走那一頁自己的快捷鍵
    if (!onChat() && a.id !== 'spot' && a.id !== 'note') return;
    e.preventDefault(); e.stopPropagation();
    if (a.id === 'spot') spot(); else if (a.id === 'note') pad(); else if (a.id === 'tab') withChat(function (q) { q.tab(a.n); });
    else if (a.id === 'panel') withChat(function (c) { c.quick(); });
    else run({ theme: 'theme', memory: 'memory', save: 'save', find: 'search' }[a.id]);
  }

  // ================= 全域搜尋 =================
  var spotCtl = null, people = null;
  function loadPeople() {
    var w = chatWin(); if (w) { try { return Promise.resolve(w.YWQuickChat.people()); } catch (e) { /* 略過 */ } }
    if (people && Date.now() - people.at < 60000) return Promise.resolve(people.l);
    return Promise.resolve().then(function () { return (OS().fetch || fetch)('/api/characters'); }).then(function (r) { return r.json(); }).then(function (l) { l = arr(l && l.characters ? l.characters : l).map(function (c) { return { id: c.id, name: Q.nameOf(c.id, c.name), orig: c.name, sig: '' }; }); people = { at: Date.now(), l: l }; return l; }).catch(function () { return []; });
  }
  function openPerson(id, then) { withChat(function (c) { var p = c.people().filter(function (x) { return x.id === id; })[0]; if (!p) { toast('這位角色還沒有聊天'); return; } c.open(p.k); if (then) setTimeout(function () { then(c, p.k); }, 320); }); }
  var ABOUT = [['修改備註', 'note'], ['修改簽名', 'sig'], ['新筆記', 'newnote'], ['建立存檔', 'save'], ['切換帳號', 'alt']];
  function spot() {
    if (spotCtl && spotCtl.open) { spotCtl.close(); return; }
    var q = '', who = [], sel = 0, rows = [];
    function find() {
      var s = q.trim().toLowerCase(), h = here(); rows = [];
      function add(g, ic, t, sub, fn) { rows.push({ g: g, ic: ic, t: t, s: sub, fn: fn }); }
      var ks = Object.keys(Q.TOOLS).filter(function (k) { return k !== 'more'; });
      if (!s) {
        arr(Q.local().spot).map(function (k) { return Q.TOOLS[k] && k; }).concat(['theme', 'note', 'search', 'model', 'memory', 'balance', 'newnote', 'plan']).filter(function (k, i, a) { return k && a.indexOf(k) === i; }).slice(0, 8).forEach(function (k) { tool('常用', k); });
        Q.flows().slice(0, 3).forEach(function (f) { add('一鍵換成', f.e, f.n, '', function () { flowRun(f.id); }); });
        return;
      }
      function tool(g, k) { var T = Q.TOOLS[k]; add(g, svg(T.p), T.n, T.s, function () { Q.setLocal({ spot: [k].concat(arr(Q.local().spot).filter(function (x) { return x !== k; })).slice(0, 6) }); run(k); }); }
      who.filter(function (p) { return Q.match(p.id, p.orig, s) || p.name.toLowerCase().indexOf(s) >= 0 || String(p.sig).toLowerCase().indexOf(s) >= 0; }).slice(0, 5).forEach(function (p) { add('角色', '<span class="yq-av">' + esc(Array.from(p.orig).slice(-1)[0]) + '</span>', p.name, p.name !== p.orig ? p.orig : p.sig, function () { openPerson(p.id); }); });
      ks.map(function (k) { var T = Q.TOOLS[k], n = T.n.toLowerCase(), a = (T.a || '').toLowerCase(); return [n.indexOf(s) === 0 ? 3 : n.indexOf(s) >= 0 ? 2 : a.indexOf(s) >= 0 ? 1.500 : T.s.toLowerCase().indexOf(s) >= 0 ? 1 : 0, k]; }).filter(function (x) { return x[0]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 8).forEach(function (x) { tool('功能', x[1]); });
      Q.flows().filter(function (f) { return f.n.toLowerCase().indexOf(s) >= 0; }).forEach(function (f) { add('一鍵換成', f.e, f.n, '', function () { flowRun(f.id); }); });
      if (h) add('聊天記錄', svg(Q.P.search), '在和 ' + h.name + ' 的聊天裡找「' + q.trim() + '」', '', function () { withChat(function (c) { c.run('search', q.trim()); }); });
      add('聊天記錄', svg(Q.P.search), '在所有聊天裡找「' + q.trim() + '」', '', function () { withChat(function (c) { c.find(q.trim()); }); });
      add('筆記', svg(Q.P.newnote), '把「' + Q.cut(q.trim(), 18) + '」存成筆記', '', function () { if (window.ywLocalDraftNote) window.ywLocalDraftNote('/note ' + q.trim(), toast); });
    }
    function list() { find(); sel = Math.min(sel, Math.max(0, rows.length - 1)); var g = ''; return rows.map(function (r, i) { var h = r.g !== g ? '<div class="yq-sec">' + esc(r.g) + '</div>' : ''; g = r.g; return h + '<button type="button" class="yq-li" role="option" id="yq-o' + i + '" data-q="go" data-v="' + i + '" aria-selected="' + (i === sel) + '" tabindex="-1"><span class="ic">' + (/^</.test(r.ic) ? r.ic : esc(r.ic)) + '</span><span>' + esc(r.t) + (r.s ? '<small class="t1">' + esc(r.s) + '</small>' : '') + '</span></button>'; }).join(''); }
    function draw(k) { var l = c.body.querySelector('.yq-sl'); l.innerHTML = list(); inp.setAttribute('aria-activedescendant', 'yq-o' + sel); if (k) { var n = l.querySelector('[aria-selected="true"]'); if (n) n.scrollIntoView({ block: 'nearest' }); } }
    function fire(i) { var r = rows[i]; if (!r) return; c.close(); r.fn(); }
    var c = spotCtl = Q.sheet({ label: '全域搜尋', cls: 'yq-spot', html: '<label class="yq-sq">' + svg(Q.P.search) + '<input type="search" data-first role="combobox" aria-expanded="true" aria-controls="yq-sl" aria-label="搜尋功能、角色、聊天記錄" placeholder="找功能、角色、聊天記錄" autocomplete="off" enterkeyhint="go"></label><div class="yq-sl" id="yq-sl" role="listbox" aria-label="搜尋結果"></div>', act: function (k, b) { if (k === 'go') fire(+b.getAttribute('data-v')); }, input: function (t) { q = t.value; sel = 0; draw(); }, onClose: function () { spotCtl = null; } });
    var inp = c.body.querySelector('input');
    inp.addEventListener('keydown', function (e) { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(1, rows.length); draw(true); } else if (e.key === 'Enter') { e.preventDefault(); fire(sel); } else if (Q.combo(e) === Q.cfg().keys.spot) { e.preventDefault(); c.close(); } });
    inp.focus({ preventScroll: true }); draw(); loadPeople().then(function (l) { who = l; if (c.open) draw(); });
  }

  // ================= 工作流 =================
  function lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lput(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return; } try { window.dispatchEvent(new StorageEvent('storage', { key: k })); } catch (e) { /* 舊瀏覽器 */ } }
  function Pf() { return window.YWPreferences; }
  function lookFs(v) { var w = chatWin(); try { if (w) return w.YWQuickChat.fs(v); var L = JSON.parse(lget('warmth.chat.look') || '{}'), was = L.fs || 'm'; if (v) { L.fs = v; lput('warmth.chat.look', JSON.stringify(L)); } return was; } catch (e) { return 'm'; } }
  // 會動到設定的步驟：[讀現在的值, 換上, 放回去]
  var DO = {
    dark: [function () { return lget('warmth.ui.tone'); }, function () { lput('warmth.ui.tone', 'night'); }, function (v) { lput('warmth.ui.tone', v); }],
    quiet: [function () { return Pf() ? Pf().read().dnd : null; }, function () { if (Pf()) Pf().save({ dnd: true }); }, function (v) { if (Pf()) Pf().save({ dnd: v === undefined || v === null ? true : v }); }],
    nonotify: [function () { return Pf() ? Pf().read().notify !== false : null; }, function () { if (Pf()) Pf().save({ notify: false }); }, function (v) { if (Pf()) Pf().save({ notify: v !== false }); }],
    volume: [function () { return window.__ywAudio && window.__ywAudio.level; }, function () { if (window.__ywAudio && window.__ywAudio.setVolume) window.__ywAudio.setVolume(Math.min(0.3, window.__ywAudio.level)); }, function (v) { if (window.__ywAudio && typeof v === 'number') window.__ywAudio.setVolume(v); }],
    big: [function () { return lookFs(); }, function () { lookFs('l'); }, function (v) { lookFs(v || 'm'); }],
    short: [function () { return window.YWLen && window.YWLen.get(); }, function () { if (window.YWLen) window.YWLen.set('minimal'); }, function (v) { if (window.YWLen && v) window.YWLen.set(v); }],
    long: [function () { return window.YWLen && window.YWLen.get(); }, function () { if (window.YWLen) window.YWLen.set('novel'); }, function (v) { if (window.YWLen && v) window.YWLen.set(v); }]
  };
  // 會帶你去別的地方的步驟：列出來讓你自己按
  var OPEN = { limit: function () { run('limit'); }, model: function () { run('model'); }, save: function () { run('save'); }, trans: function () { run('lang'); }, notes: function () { go('Notes.dc.html'); }, card: function () { withChat(function (c) { c.card(); }); }, voice: function () { run('voice'); }, trpg: function () { go('TrpgClub.html'); }, focus: function () { if (window.WarmthToolbox) window.WarmthToolbox.open('focus'); } };
  function flowRun(id) {
    var f = Q.flows().filter(function (x) { return x.id === id; })[0]; if (!f) return;
    if (obj(Q.local().flow).id) flowBack(true);
    var was = {}, did = [], todo = [];
    arr(f.s).forEach(function (s) { if (DO[s]) { var v = DO[s][0](); was[s] = v === undefined ? null : v; DO[s][1](); did.push(Q.STEPS[s]); } else if (OPEN[s]) todo.push(s); });
    var end = f.end === '1h' ? Date.now() + 3600000 : f.end === '3h' ? Date.now() + 10800000 : f.end === 'am' ? (function () { var d = new Date(); d.setHours(7, 0, 0, 0); if (d <= new Date()) d.setDate(d.getDate() + 1); return +d; })() : 0;
    if (did.length) Q.setLocal({ flow: { id: id, was: was, at: Date.now(), end: end } });
    var c = Q.sheet({ label: f.n, html: '<div class="yq-h"><b>' + esc((f.e || '') + ' ' + f.n) + (did.length ? '開著' : '') + '</b><p>' + (end ? new Date(end).toTimeString().slice(0, 5) + ' 自動還原' : did.length ? '在快捷中心按「還原」就回到之前' : '') + '</p></div>' + did.map(function (t) { return '<div class="yq-li" style="min-height:44px"><span class="ic">' + svg('M5 12.500l4.500 4.500L19 7.500') + '</span><span>' + esc(t) + '</span></div>'; }).join('') + (todo.length ? '<div class="yq-sec">接著<em>要的再按</em></div>' + todo.map(function (s) { return li('o', { limit: 'limit', model: 'model', save: 'save', trans: 'lang', notes: 'newnote', card: 'note', voice: 'voice', trpg: 'game', focus: 'draft' }[s], Q.STEPS[s], '', s); }).join('') : '') + (did.length ? '<div class="yq-row2"><button type="button" class="yq-btn" data-q="back">還原</button><button type="button" class="yq-btn p" data-q="close" data-first>好</button></div>' : ''), act: function (k, b) { c.close(); if (k === 'back') flowBack(); else OPEN[b.getAttribute('data-v')](); } });
  }
  function flowBack(quiet) { var f = obj(Q.local().flow); if (!f.id) return; Object.keys(obj(f.was)).reverse().forEach(function (s) { if (DO[s]) DO[s][2](f.was[s]); }); Q.setLocal({ flow: undefined }); if (!quiet) toast('設定還原了'); }
  function flowEdit() {
    var cur = null, d = null, c;
    function own() { return arr(Q.cfg().flows).slice(); }
    function html() {
      if (cur) return head(cur === 'new' ? '新的工作流' : '編輯工作流') + '<div class="yq-two" style="grid-template-columns:64px 1fr 52px"><input class="yq-in" data-f="e" maxlength="4" value="' + esc(d.e || '✦') + '" aria-label="圖示"><input class="yq-in" data-f="n" maxlength="12" value="' + esc(d.n) + '" placeholder="名字" aria-label="名字"><input type="color" data-f="c" value="' + (Q.hex(d.c) || '#a9b8f0') + '" aria-label="顏色" class="yq-col" style="width:100%;height:46px"></div><div class="yq-sec">要做的事</div>' + Object.keys(Q.STEPS).map(function (s) { return tg('s-' + s, Q.STEPS[s], '', d.s.indexOf(s) >= 0); }).join('') + '<div class="yq-sec">什麼時候還原</div>' + chips('end', [['', '我按還原'], ['1h', '1 小時後'], ['3h', '3 小時後'], ['am', '早上 7 點']], d.end || '') + '<div class="yq-row2">' + (cur !== 'new' ? '<button type="button" class="yq-btn bad" data-q="del">' + (Q.FLOWS.some(function (f) { return f.id === cur; }) ? '隱藏' : '刪除') + '</button>' : '') + '<button type="button" class="yq-btn" data-q="cancel">取消</button><button type="button" class="yq-btn p" data-q="save">儲存</button></div>';
      return head('工作流', '一鍵改好幾個設定，隨時還原') + '<div data-s="f">' + Q.flows().map(function (f) { return '<div class="yq-li" data-i="' + esc(f.id) + '"><button type="button" data-q="ed" data-v="' + esc(f.id) + '" style="flex:1;min-width:0;display:flex;align-items:center;gap:12px;min-height:44px"><span class="ic" style="background:' + (Q.hex(f.c) || '#A9B8F0') + '33">' + esc(f.e || '✦') + '</span><span style="min-width:0">' + esc(f.n) + '<small class="t1">' + esc(arr(f.s).map(function (s) { return Q.STEPS[s]; }).filter(Boolean).join('、')) + '</small></span></button>' + HANDLE + '</div>'; }).join('') + '</div><div class="yq-row2">' + (arr(Q.cfg().flowHide).length ? '<button type="button" class="yq-btn" data-q="show">顯示隱藏的</button>' : '') + '<button type="button" class="yq-btn p" data-q="new">新增</button></div>';
    }
    c = page('工作流', html, function (k, b, re) {
      if (k === 'new') { cur = 'new'; d = { id: 'fx_' + Date.now().toString(36), n: '', e: '✦', c: '#A9B8F0', s: [] }; }
      else if (k === 'ed') { cur = b.getAttribute('data-v'); d = Q.clone(Q.flows().filter(function (f) { return f.id === cur; })[0]); }
      else if (k.indexOf('s-') === 0) { var s = k.slice(2); d.s = d.s.indexOf(s) >= 0 ? d.s.filter(function (x) { return x !== s; }) : d.s.concat(s); }
      else if (k === 'end') d.end = b.getAttribute('data-v'); else if (k === 'cancel') cur = null; else if (k === 'show') Q.setCfg({ flowHide: undefined });
      else if (k === 'del') { if (Q.FLOWS.some(function (f) { return f.id === cur; })) Q.setCfg({ flowHide: arr(Q.cfg().flowHide).concat(cur) }, '隱藏「' + d.n + '」'); else Q.setCfg({ flows: own().filter(function (f) { return f.id !== cur; }) }, '刪除「' + d.n + '」'); cur = null; }
      else if (k === 'save') { if (!d.n.trim() || !d.s.length) { toast('取個名字，再選至少一件事'); return; } d.n = Q.cut(d.n.trim(), 12); Q.setCfg({ flows: own().filter(function (f) { return f.id !== d.id; }).concat(d) }, '改了「' + d.n + '」'); cur = null; }
      re();
    }, { input: function (t) { var k = t.getAttribute('data-f'); if (d && k) d[k] = k === 'c' ? Q.hex(t.value) || d.c : t.value; } });
    c.wire = function () { Q.sortable(c.body.querySelector('[data-s="f"]'), function (o) { Q.setCfg({ flowOrd: o }); }); }; c.wire();
  }

  // ================= 最近操作、剪貼簿、單字卡、指令 =================
  function ago(t) { var d = Date.now() - t; return d < 60000 ? '剛剛' : d < 3600000 ? Math.floor(d / 60000) + ' 分鐘前' : d < 86400000 ? Math.floor(d / 3600000) + ' 小時前' : Math.floor(d / 86400000) + ' 天前'; }
  function opsList() { page('最近操作', function () { var l = Q.ops(); return head('最近操作', '撤銷會連同後面對同一樣東西的修改一起退回') + (l.map(function (o) { return '<div class="yq-li"><span>' + esc(o.t) + '<small>' + ago(o.at) + '</small></span><button type="button" class="yq-btn s" data-q="u" data-v="' + esc(o.i) + '">撤銷</button></div>'; }).join('') || '<p class="yq-none">還沒有改過東西</p>'); }, function (k, b, re) { toast(Q.undo(b.getAttribute('data-v')) ? '撤銷了' : '這一項已經撤銷不了'); re(); }); }
  function clips() {
    var c = page('剪貼簿', function () { var l = arr(Q.local().clip); return head('剪貼簿', '只存在這台裝置，最多 20 段') + (l.map(function (x, i) { return '<div class="yq-li"><button type="button" data-q="c" data-v="' + i + '" style="flex:1;min-width:0;min-height:44px"><span class="yq-2l">' + esc(x[0]) + '</span><small>' + ago(x[1]) + '</small></button><button type="button" class="yq-mini" data-q="d" data-v="' + i + '" aria-label="刪除">' + svg(X) + '</button></div>'; }).join('') || '<p class="yq-none">在聊天裡複製過的文字會留在這裡</p>') + (l.length ? '<div class="yq-row2"><button type="button" class="yq-btn bad" data-q="all">全部清掉</button></div>' : ''); }, function (k, b, re) {
      var l = arr(Q.local().clip), i = +b.getAttribute('data-v');
      if (k === 'c') { navigator.clipboard.writeText(l[i][0]).then(function () { toast('已複製'); c.close(); }, function () { toast('瀏覽器沒有允許複製'); }); return; }
      Q.setLocal({ clip: k === 'all' ? undefined : l.filter(function (x, j) { return j !== i; }) }); re();
    });
  }
  function words() {
    var i = 0, flip = false;
    page('單字卡', function () {
      var l = arr(Q.cfg().words); if (!l.length) return head('單字卡') + '<p class="yq-none">長按聊天裡的一句話，選「變成… → 單字卡」</p>';
      i = (i + l.length) % l.length; var w = l[i];
      return head('單字卡', (i + 1) + ' / ' + l.length) + '<button type="button" class="yq-word" data-q="f" aria-label="翻面"><span>' + esc(flip ? w[1] || '背面還沒寫' : w[0]) + '</span><small>' + (flip ? '背面' : '點一下翻面') + '</small></button><div class="yq-row2"><button type="button" class="yq-btn" data-q="p">上一張</button><button type="button" class="yq-btn bad" data-q="d">刪除</button><button type="button" class="yq-btn p" data-q="n">下一張</button></div>';
    }, function (k, b, re) { if (k === 'f') flip = !flip; else { flip = false; if (k === 'd') Q.setCfg({ words: arr(Q.cfg().words).filter(function (x, j) { return j !== i; }) }, '刪除單字卡'); else i += k === 'n' ? 1 : -1; } re(); });
  }
  function slash() { var L = [['theme', '主題', '更換聊天主題'], ['name', '備註', '修改角色備註，後面可以直接寫'], ['sign', '簽名', '修改個人簽名'], ['avatar', '頭像', '更換頭像'], ['status', '狀態', '設定角色狀態'], ['model', '模型', '切換模型'], ['voice', '音色', '調整音色'], ['memory', '記憶', '打開記憶'], ['note', '筆記', '存成筆記'], ['save', '存檔', '建立聊天存檔'], ['branch', '分支', '從最新一則開分支'], ['translate', '翻譯', '翻譯後面的文字'], ['search', '搜尋', '搜尋這段聊天'], ['scene', '場景', '切換虛構場景'], ['game', '遊戲', '開啟遊戲選單'], ['export', '匯出', '到檔案頁匯出聊天'], ['tools', '工具', '打開快捷中心'], ['balance', '餘額', '查看虹幣'], ['mute', '免打擾', '/mute 8 就是 8 小時'], ['help', '說明', '這一頁']]; Q.sheet({ label: '斜線指令', html: head('斜線指令', '在聊天輸入框打 / 開頭，中文英文都可以') + L.map(function (x) { return '<div class="yq-li" style="min-height:44px"><span>' + x[2] + '</span><span class="r">/' + x[0] + '　/' + x[1] + '</span></div>'; }).join('') + '<p class="yq-note">自己取別名：在輸入框打 /，選最下面的「自訂快捷指令」。</p>' }); }

  // ================= 浮動記事本 =================
  var padEl = null;
  function pad() {
    if (padEl) { padEl.remove(); padEl = null; return; }
    var p = obj(Q.local().padAt), t = 0;
    padEl = document.createElement('section'); padEl.className = 'yq yq-pad'; padEl.setAttribute('role', 'dialog'); padEl.setAttribute('aria-label', '浮動記事本');
    padEl.innerHTML = '<header><b>記事本</b><button type="button" data-p="save">存成筆記</button><button type="button" data-p="x" aria-label="收起">' + svg(X) + '</button></header><textarea maxlength="8000" aria-label="記事本內容" placeholder="邊聊邊寫，會自動留著">' + esc(Q.local().pad || '') + '</textarea>';
    document.body.appendChild(padEl); place(p.x, p.y);
    function place(x, y) { var w = padEl.offsetWidth, h = padEl.offsetHeight; x = Math.max(8, Math.min(innerWidth - w - 8, x == null ? innerWidth - w - 14 : x)); y = Math.max(8, Math.min(innerHeight - h - 8, y == null ? innerHeight * 0.16 : y)); padEl.style.left = x + 'px'; padEl.style.top = y + 'px'; return { x: x, y: y }; }
    var ta = padEl.querySelector('textarea'), g = null, hd = padEl.querySelector('header');
    ta.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { Q.setLocal({ pad: ta.value }); }, 300); });
    padEl.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); fin(); } });
    function fin() { clearTimeout(t); Q.setLocal({ pad: ta.value }); if (padEl) padEl.remove(); padEl = null; }
    padEl.addEventListener('click', function (e) { var b = e.target.closest('[data-p]'); if (!b) return; if (b.getAttribute('data-p') === 'x') fin(); else if (!ta.value.trim()) toast('還沒有寫東西'); else if (window.ywLocalDraftNote && window.ywLocalDraftNote('/note ' + ta.value.trim(), toast) === true) { ta.value = ''; fin(); } });
    hd.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; var r = padEl.getBoundingClientRect(); g = { x: e.clientX - r.left, y: e.clientY - r.top }; hd.setPointerCapture(e.pointerId); });
    hd.addEventListener('pointermove', function (e) { if (g) place(e.clientX - g.x, e.clientY - g.y); });
    hd.addEventListener('pointerup', function (e) { if (g) { Q.setLocal({ padAt: place(e.clientX - g.x, e.clientY - g.y) }); g = null; } });
    ta.focus({ preventScroll: true });
  }

  // ================= 錢包 =================
  var W = { coins: null, daily: null, tx: null, at: 0, err: '', today: null, busy: null }, turn = {};
  function OF() { return window.YWOfficial; }
  function signed() { try { return !!(OF() && OF().base && OF().signedIn); } catch (e) { return false; } }
  function dayRc() { if (W.today != null) return W.today; var a = 0, d = new Date(); d.setHours(0, 0, 0, 0); try { arr(JSON.parse(lget('warmth.rc.log') || '[]')).forEach(function (x) { if (x[0] >= +d) a += +x[1] || 0; }); } catch (e) { /* 略過 */ } return a; }
  function setCoins(n, pop) { if (!(n >= 0)) return; var was = W.coins; W.coins = n; W.at = Date.now(); if (pop && was != null && was !== n) bump(n - was); var f = Q.cfg().float; if (f.low && n <= f.lowAt && (was == null || was > f.lowAt) && f.on) setTimeout(function () { toast('虹幣剩 ' + Q.num(n) + '，低於你設的 ' + Q.num(f.lowAt)); }, 1600); draw(); }
  function sync(force) {
    if (!signed()) { W.coins = null; W.err = ''; draw(); return Promise.resolve(W); }
    if (W.busy) return W.busy; if (!force && Date.now() - W.at < 60000) return Promise.resolve(W);
    W.busy = Promise.all([OF().wallet(40).then(function (w) { W.err = ''; W.tx = arr(w.tx); setCoins(w.coins, true); }), OF().usageInfo().then(function (u) { W.today = u && u.rcToday != null ? +u.rcToday : null; W.cap = u && u.dayRcCap; }, function () { W.today = null; })]).catch(function (e) { W.err = (e && e.message) || '暫時讀不到'; }).then(function () { W.busy = null; draw(); return W; });
    return W.busy;
  }
  window.addEventListener('yw-len-paid', function (e) { var d = (e && e.detail) || {}, rc = +d.rc || 0, h = here(); if (rc > 0) { if (h) turn[h.conv] = (turn[h.conv] || 0) + rc; if (W.today != null) W.today += rc; } if (d.coins != null && d.coins !== '') setCoins(+d.coins, true); else if (rc && W.coins != null) sync(true); draw(); });
  ['yw-official-account', 'yw-official-auth'].forEach(function (n) { window.addEventListener(n, function () { if (n === 'yw-official-account') { W.coins = W.today = W.tx = null; W.at = 0; } setTimeout(function () { if (Q.cfg().float.on) sync(true); }, 800); }); });
  var KIND = { topup: '充值', chat: '聊天', voice: '語音', refund: '退回', welcome: '見面禮', task: '每日任務', code: '兌換碼', image: '圖片', qpack: '對話包', adv: '進階模型', shop: '商店' };
  function wallet() {
    var tab = 'w', h = here();
    var c = page('虹幣小錢包', function () {
      if (!signed()) return head('虹幣') + '<p class="yq-none">登入餘溫帳號後，這裡會顯示餘額。<br>用自己的 AI 服務聊天不需要虹幣。</p><div class="yq-row2"><button type="button" class="yq-btn p" data-q="store">打開錢包</button></div>';
      var hd = '<div class="yq-h"><b>虹幣</b></div>' + chips('t', [['w', '錢包'], ['l', '明細'], ['s', '統計'], ['f', '設定']], tab), hide = Q.cfg().float.priv, n = function (x) { return hide ? '•••••' : x == null ? '—' : Q.num(x); };
      if (tab === 'l') return hd + (W.tx ? W.tx.slice(0, 20).map(function (x) { var a = +x.amount || 0; return '<div class="yq-li"><span>' + esc(KIND[x.kind] || x.note || x.kind || '異動') + '<small>' + esc(ago(Date.parse(x.created_at) || Date.now())) + '</small></span><b class="yq-amt' + (a > 0 ? ' in' : '') + '">' + (hide ? '•••' : (a > 0 ? '+' : a < 0 ? '−' : '') + Q.num(Math.abs(a))) + '</b></div>'; }).join('') || '<p class="yq-none">還沒有紀錄</p>' : '<p class="yq-none">' + esc(W.err || '讀取中…') + '</p>') + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="usage">完整明細</button></div>';
      if (tab === 's') return hd + stats(hide);
      var e = window.YWLen && window.YWLen.estimate ? window.YWLen.estimate() : null;
      return hd + '<div class="yq-bal"><small>可用虹幣</small><strong>' + n(W.coins) + '</strong>' + (W.err ? '<p class="yq-err">' + esc(W.err) + '</p>' : '') + '</div><div class="yq-two"><div class="yq-num"><small>今日消耗</small><b>' + n(dayRc()) + '</b></div><div class="yq-num"><small>' + (h ? '和 ' + esc(Q.cut(h.name, 6)) + ' 這次' : '本次對話') + '</small><b>' + n(h ? turn[h.conv] || 0 : 0) + '</b></div></div>' + (e ? '<p class="yq-note">現在是' + esc(e.name) + '，免費次數用完後，下一句最多約 ' + Q.num(e.rc) + ' 虹幣。</p>' : '') + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="limit">消耗上限</button><button type="button" class="yq-btn p" data-q="store">充值與會員</button></div>';
    }, function (k, b, re) { if (k === 't') { tab = b.getAttribute('data-v'); if (tab === 'f') { c.close(); floatSet(); return; } re(); return; } c.close(); if (k === 'store') go('Store.html'); else run(k); });
    if (signed()) sync(true).then(function () { if (c.open) c.re(); });
  }
  function stats(hide) {
    var d = {}, l = [], i, m = 1; arr(W.tx).forEach(function (x) { var a = +x.amount || 0; if (a < 0) { var k = new Date(Date.parse(x.created_at)).toDateString(); d[k] = (d[k] || 0) - a; } });
    for (i = 6; i >= 0; i--) { var t = new Date(Date.now() - i * 86400000), v = d[t.toDateString()] || 0; m = Math.max(m, v); l.push([(t.getMonth() + 1) + '/' + t.getDate(), v]); }
    return '<div class="yq-sec">最近七天的支出</div><div class="yq-bars" role="img" aria-label="' + l.map(function (x) { return x[0] + ' ' + x[1]; }).join('，') + '">' + l.map(function (x) { return '<div><b>' + (hide ? '•' : x[1] ? Q.short(x[1]) : '') + '</b><i style="height:' + Math.max(3, Math.round(x[1] / m * 92)) + 'px"></i><small>' + x[0] + '</small></div>'; }).join('') + '</div><p class="yq-note">從最近 40 筆明細算的，更早的在「完整用量」。</p><div class="yq-row2"><button type="button" class="yq-btn" data-q="usage">完整用量</button></div>';
  }

  // ================= Rainbow Float =================
  var F = null, st = 'full', dodge = false, tick = 0;
  function fc() { return Q.cfg().float; }
  function pk() { var h = fc().rooms && here(); return h ? 'c:' + h.conv : 'all'; }
  function getPos() { var a = obj(Q.local().fpos), p = a[pk()] || a.all; return p && p.y >= 0 && p.y <= 1 && (p.s === 'l' || p.s === 'r' || p.s === 'f') ? p : { s: 'r', y: 0.3, x: 1, m: 'full' }; }
  function savePos(p) { if (!fc().keep) return; var a = Object.assign({}, obj(Q.local().fpos)); a[pk()] = p; var k = Object.keys(a); if (k.length > 40) delete a[k[1]]; Q.setLocal({ fpos: a }); }
  var pos = null, posK = '';
  function label() {
    var f = fc();
    if (f.disp === 'icon') return ''; if (f.priv || f.disp === 'priv') return '•••••'; if (!signed()) return '未登入'; if (W.coins == null) return W.err ? '—' : '…';
    return st === 'full' && f.disp === 'full' ? Q.num(W.coins) : Q.short(W.coins);
  }
  var COIN = '<svg class="coin" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="yqfg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B9D8F6"/><stop offset=".45" stop-color="#CDBDF5"/><stop offset=".75" stop-color="#F6BFD3"/><stop offset="1" stop-color="#F7DFB5"/></linearGradient></defs><circle cx="16" cy="16" r="13" fill="url(#yqfg)"/><path d="M8.500 18.500a7.500 7.500 0 0 1 15 0M12 18.500a4 4 0 0 1 8 0" fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/></svg>';
  function draw() {
    var f = fc(); if (!F) return;
    var lab = label(), h = here(), sub = [];
    if (st === 'full' && !f.priv && f.disp !== 'priv' && signed()) { if (f.day) sub.push('今日 ' + Q.short(dayRc())); if (f.turn && h && turn[h.conv]) sub.push('這次 ' + Q.short(turn[h.conv])); else if (f.est && h && window.YWLen && window.YWLen.estimate) sub.push('下一句最多 ' + Q.short(window.YWLen.estimate().rc)); }
    F.className = 'yq yq-float ' + st + ' ' + f.size + ' s-' + pos.s + (f.low && W.coins != null && W.coins <= f.lowAt ? ' low' : '');
    F.style.setProperty('--a', String(1 - Math.max(0, Math.min(80, +f.alpha || 0)) / 100));
    F.setAttribute('aria-label', 'Rainbow Float，' + (st === 'dock' ? '收在邊緣，按一下展開' : (lab || '虹幣') + '，按兩下打開小錢包'));
    var html = st === 'dock' ? '<i></i>' : COIN + (lab ? '<span><b>' + esc(lab) + '</b>' + (sub.length ? '<small>' + esc(sub.join(' · ')) + '</small>' : '') + '</span>' : '');
    if (F.__h !== html) { F.__h = html; F.innerHTML = html; }
    place();
  }
  function place() {
    if (!F) return; var w = F.offsetWidth, h = F.offsetHeight, top = 62, bot = innerHeight - h - 132, y = Math.max(top, Math.min(bot, pos.y * innerHeight)), x = pos.s === 'l' ? (st === 'dock' ? 0 : 8) : pos.s === 'r' ? innerWidth - w - (st === 'dock' ? 0 : 8) : Math.max(8, Math.min(innerWidth - w - 8, (pos.x || 0) * innerWidth));
    if (dodge && y > innerHeight * 0.3) y = Math.max(top, innerHeight * 0.14);
    F.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }
  function bump(n) { if (!F || F.hidden || fc().priv || fc().disp === 'priv') return; var b = document.createElement('em'), r = F.getBoundingClientRect(); b.className = 'yq yq-bump' + (n > 0 ? ' in' : ''); b.textContent = (n > 0 ? '+' : '−') + Q.num(Math.abs(n)); b.style.left = Math.min(innerWidth - 90, Math.max(8, r.left + r.width / 2 - 30)) + 'px'; b.style.top = r.top - 6 + 'px'; document.body.appendChild(b); setTimeout(function () { b.remove(); }, 1900); }
  function visible() { var f = fc(), c = H.classList; return f.on && !(f.full && (document.fullscreenElement || c.contains('wos-dreaming') || /^(Stage|Abyss|Vapor|Dream|Isles)$/.test(OS().current || ''))) && (f.pages || onChat()) && !document.querySelector('.call, #wos-lock'); }
  /** 頁面裡有面板或確認視窗開著：浮球先退開，不壓在上面 */
  function covered() {
    return Array.prototype.some.call(document.querySelectorAll('iframe'), function (f) {
      try { return f.getClientRects().length && Array.prototype.some.call(f.contentDocument.querySelectorAll('.yq-s.in, .xm-sheet.in, [aria-modal="true"]'), function (n) { return n.getClientRects().length && f.contentWindow.getComputedStyle(n).visibility !== 'hidden' && !n.closest('[aria-hidden="true"]'); }); } catch (e) { return false; }
    });
  }
  function soon() { if (F) { setTimeout(check, 60); setTimeout(check, 420); } }
  function check() {
    if (!fc().on) { if (F) { F.remove(); F = null; } clearInterval(tick); tick = 0; return; }
    if (!F) make();
    if (posK !== pk()) { posK = pk(); pos = getPos(); st = pos.m || 'full'; draw(); }
    var v = visible(); if (F.hidden === v) { F.hidden = !v; if (v) draw(); }
    F.toggleAttribute('data-tuck', covered());
  }
  function make() {
    pos = getPos(); posK = pk(); st = pos.m || 'full';
    F = document.createElement('button'); F.type = 'button'; document.body.appendChild(F); draw(); sync(); if (!tick) tick = setInterval(function () { if (!document.hidden) check(); }, 1200);
    var g = null, last = 0, tt = 0, ht = 0, zone = null;
    F.addEventListener('pointerdown', function (e) { if (e.button > 0) return; var r = F.getBoundingClientRect(); g = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, m: false }; try { F.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } clearTimeout(ht); ht = setTimeout(function () { if (g && !g.m) { g = null; try { navigator.vibrate && navigator.vibrate(10); } catch (er) { /* 略過 */ } floatSet(); } }, 520); });
    F.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return;
      if (!g.m) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 7) return; clearTimeout(ht); if (!fc().drag) { g = null; return; } g.m = true; if (st === 'dock') { st = 'mini'; draw(); g.dx = F.offsetWidth / 2; g.dy = F.offsetHeight / 2; } F.classList.add('mv'); zone = document.createElement('div'); zone.className = 'yq yq-zone'; zone.textContent = '拖到這裡先收起來'; document.body.appendChild(zone); }
      g.cx = e.clientX; g.cy = e.clientY; F.style.transform = 'translate3d(' + (e.clientX - g.dx) + 'px,' + (e.clientY - g.dy) + 'px,0)'; zone.classList.toggle('on', e.clientY > innerHeight - 84);
    });
    function up(e) {
      clearTimeout(ht); if (!g || e.pointerId !== g.id) return; var c = g; g = null; if (zone) { zone.remove(); zone = null; } F.classList.remove('mv');
      if (e.type === 'pointercancel') { draw(); return; }
      if (!c.m) {
        if (st === 'dock') { st = 'full'; keep(); draw(); return; }
        if (Date.now() - last < 320) { last = 0; clearTimeout(tt); wallet(); return; }
        last = Date.now(); tt = setTimeout(function () { st = st === 'full' ? 'mini' : 'full'; keep(); draw(); }, 330); return;
      }
      if (c.cy > innerHeight - 84) { Q.setCfg({ float: Object.assign({}, fc(), { on: false }) }); toast('先收起來了。在快捷中心的「Rainbow Float」再打開'); check(); return; }
      var w = F.offsetWidth, l = c.cx - c.dx, f = fc(), edge = f.dock && (c.cx < 22 || c.cx > innerWidth - 22 || l < -14 || l + w > innerWidth + 14);
      pos = { y: Math.max(0, Math.min(1, (c.cy - c.dy) / innerHeight)), x: Math.max(0, Math.min(1, l / innerWidth)), s: edge || f.snap ? (l + w / 2 < innerWidth / 2 ? 'l' : 'r') : 'f' };
      st = edge ? 'dock' : st; keep(); draw();
    }
    function keep() { pos.m = st; savePos(Object.assign({}, pos)); }
    F.addEventListener('pointerup', up); F.addEventListener('pointercancel', up);
    F.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    F.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (st === 'dock') { st = 'full'; draw(); } else wallet(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); pos.y = Math.max(0, Math.min(1, pos.y + (e.key === 'ArrowUp' ? -0.05 : 0.05))); keep(); draw(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); pos.s = e.key === 'ArrowLeft' ? 'l' : 'r'; keep(); draw(); } });
  }
  addEventListener('resize', place);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (F && fc().dodge) { dodge = window.visualViewport.height < innerHeight * 0.76 || typing; place(); } });
  var typing = false;
  function focusCheck(e) { typing = e.type === 'focusin' && !!(e.target.matches && e.target.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=range]),[contenteditable="true"]')); if (F && fc().dodge) { dodge = typing; place(); } }
  function floatSet() {
    var c = page('Rainbow Float', function () {
      var f = fc();
      return '<div class="yq-h"><span class="yq-hand">rainbow float</span><b>虹幣浮球</b></div><div class="yq-fpv" style="--a:' + (1 - f.alpha / 100) + '"><span class="yq-float full ' + f.size + '">' + COIN + '<span><b>' + (f.priv || f.disp === 'priv' ? '•••••' : f.disp === 'icon' ? '' : signed() && W.coins != null ? f.disp === 'full' ? Q.num(W.coins) : Q.short(W.coins) : '28,650') + '</b></span></span>' + (signed() && W.coins != null ? '' : '<small>示意數字</small>') + '</div>' +
        tg('on', '顯示浮球', '點一下縮小，點兩下打開小錢包，按住是這一頁', f.on) + '<div class="yq-sec">數字</div>' + chips('disp', [['full', '完整'], ['short', '縮寫'], ['priv', '隱私'], ['icon', '只有圖示']], f.disp) + '<div class="yq-sec">大小</div>' + chips('size', [['s', '極小'], ['m', '標準'], ['l', '大型']], f.size) +
        '<label class="yq-sec" for="yq-al">透明度<em>' + f.alpha + '%</em></label><input class="yq-rg" id="yq-al" type="range" min="0" max="80" step="5" data-f="alpha" value="' + f.alpha + '">' +
        '<div class="yq-sec">移動</div>' + tg('drag', '可以拖曳', '', f.drag) + tg('snap', '放手貼到左右邊', '', f.snap) + tg('dock', '拖到邊緣收成一條', '點那一條就回來', f.dock) + tg('keep', '記住位置', '', f.keep) + tg('rooms', '每個聊天室各自的位置', '', f.rooms) +
        '<div class="yq-sec">什麼時候出現</div>' + tg('pages', '離開聊天也留著', '', f.pages) + tg('dodge', '打字時讓開', '', f.dodge) + tg('full', '全螢幕、開場時隱藏', '', f.full) + '<div class="yq-sec">顯示什麼</div>' + tg('turn', '這次對話用了多少', '', f.turn) + tg('day', '今天用了多少', '', f.day) + tg('est', '下一句最多多少', '照現在的回覆長度估', f.est) + tg('low', '快用完時提醒', '', f.low) + (f.low ? '<div class="yq-two"><label class="yq-l">低於多少提醒</label><input class="yq-in" type="number" inputmode="numeric" min="1" max="99999" data-f="lowAt" value="' + f.lowAt + '"></div>' : '') + tg('priv', '隱私模式', '金額都變成 •••••', f.priv) +
        '<p class="yq-note">浮球本身免費。拖到畫面最下面可以先收起來。</p><div class="yq-row2"><button type="button" class="yq-btn" data-q="def">恢復預設</button><button type="button" class="yq-btn p" data-q="w">小錢包</button></div>';
    }, function (k, b, re) {
      if (k === 'w') { c.close(); wallet(); return; }
      var f = Object.assign({}, fc()), v = b.getAttribute('data-v'); if (k === 'disp' || k === 'size') f[k] = v; else if (k === 'def') f = { on: f.on }; else f[k] = !f[k];
      Q.setCfg({ float: f }); check(); draw(); re();
    }, { change: function (t) { var k = t.getAttribute('data-f'); if (k === 'alpha' || k === 'lowAt') { var f = Object.assign({}, fc()); f[k] = Math.max(k === 'alpha' ? 0 : 1, Math.min(k === 'alpha' ? 80 : 99999, Math.round(+t.value || 0))); Q.setCfg({ float: f }); draw(); } }, input: function (t) { if (t.getAttribute('data-f') === 'alpha') { c.body.querySelector('.yq-fpv').style.setProperty('--a', String(1 - t.value / 100)); c.body.querySelector('label[for="yq-al"] em').textContent = t.value + '%'; if (F) F.style.setProperty('--a', String(1 - t.value / 100)); } } });
  }

  // ================= 接到每一頁 =================
  function hook(fr) {
    try {
      var d = fr.contentDocument; if (!d || d.__yqk) return; d.__yqk = 1;
      d.addEventListener('keydown', onKey, true); d.addEventListener('pointerup', soon); d.addEventListener('click', soon); d.addEventListener('keyup', soon); d.addEventListener('focusin', focusCheck); d.addEventListener('focusout', focusCheck);
    } catch (e) { /* 別的來源的頁面 */ }
  }
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IFRAME') { hook(e.target); if (F) check(); } }, true);
  Array.prototype.forEach.call(document.querySelectorAll('iframe'), hook);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && fc().on) sync(); });
  Q.on(function (k, why) { if (k === Q.KEYS.cfg || why === 'cfg' || why === 'undo') { check(); draw(); } });
  // 每分鐘看一次：工作流到點還原、免打擾到期（聊天頁開著時由它自己處理）
  function minute() {
    var f = obj(Q.local().flow); if (f.id && f.end && Date.now() > f.end) { flowBack(); }
    if (chatWin()) return; var all = Q.chars();
    Object.keys(all).forEach(function (id) { var m = all[id] && all[id].mu; if (!m || m > Date.now()) return; Q.setChar(id, { mu: undefined }); (OS().fetch || fetch)('/api/characters/' + encodeURIComponent(id) + '/rel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"mute":false}' }).catch(function () { /* 下次打開聊天還會再看 */ }); });
  }
  setInterval(minute, 60000); setTimeout(minute, 9000);
  setTimeout(check, 1500);

  var PANEL = { hub: hub, box: boxEdit, bar: barEdit, more: hub, ges: gestures, keys: keys, flow: flowEdit, ops: opsList, clip: clips, words: words, slash: slash, pad: pad, balance: wallet, float: floatSet, spot: spot };
  window.YWQuickHub = { open: function (k, a) { if (PANEL[k]) PANEL[k](a); else run(k, a); }, run: run, spot: spot, flow: flowRun, back: flowBack, __w: W, __sync: sync };
})();
