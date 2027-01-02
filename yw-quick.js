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
  function chatWin() {
    var active=document.querySelector('.wos-win.top[data-page="Main"] iframe');
    if (active) { try { return active.contentWindow.YWQuickChat ? active.contentWindow : null; } catch (e) { return null; } }
    var f = Array.prototype.filter.call(document.querySelectorAll('iframe'), function (x) { return /\/os\/Main(\.dc)?\.html/.test(x.src || ''); }), i; for (i = f.length - 1; i >= 0; i--) try { if (f[i].contentWindow.YWQuickChat) return f[i].contentWindow; } catch (e) { /* 別的來源 */ } return null; }
  function onChat() { return OS().current === 'Main'; }
  /** 到聊天頁做一件事：已經開著就直接做；沒有就先打開，等它好 */
  function access() {
    return window.YWIdn?.isCurrent?.()!==false && window.ywLock?.writable?.()!==false;
  }
  var chatTicket=0;
  function withChat(fn) {
    if (!access()) return;
    var ticket=++chatTicket, scope=window.YWIdn, db=window.YWVecMemApp?.db;
    function current(){return ticket===chatTicket && access() && scope===window.YWIdn && db===window.YWVecMemApp?.db;}
    var w = chatWin();
    if (w && onChat()) { fn(w.YWQuickChat,current); return; }
    go('Main.dc.html');
    var n = 0, seen=false, startPage=OS().current;
    function check(){
      if(!current()) return;
      if(onChat()){
        seen=true;
        var frame=chatWin(), api=frame && frame.YWQuickChat;
        if(api){
          setTimeout(function(){
            if(current() && onChat() && chatWin()===frame && frame.YWQuickChat===api) fn(api,current);
          }, 120);
          return;
        }
      } else if(seen || OS().current!==startPage) return;
      if(++n>80) toast('聊天還在載入，等一下再試');
      else setTimeout(check,150);
    }
    check();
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
  var GO = { newnote: 1, fav: 'Favorites.html', closet: 'Closet.dc.html', album: 'Album.html', lang: 'Academy.html', game: 'Games.html', short: 'Shortcuts.html', backup: 'Settings.dc.html#data', usage: 'Store.html#usage', limit: 'Store.html#usage' };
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
  var spotCtl = null, spotCode = null, spotAttempt = 0;
  function loadSpotCode(){
    // WebKit remembers a failed module URL. Reuse only the code promise,
    // never the sheet, input or a profile's search index.
    if(!spotCode){
      var path='./os/finder/shortcuts.mjs';
      spotCode=import(spotAttempt ? path+'#retry-'+spotAttempt : path).catch(function(error){
        spotCode=null; ++spotAttempt; throw error;
      });
    }
    return spotCode;
  }
  function spot() {
    if (spotCtl && spotCtl.open) { spotCtl.close(); return; }
    if (!access()) return;
    ++chatTicket;
    var scope=window.YWIdn, db=window.YWVecMemApp?.db;
    // Only after an explicit open. No profile query or dictionary fetch
    // until the user types. Skip speculative work in reduced-resource mode.
    if(db && window.__yuwenLocal?.ok && !document.hidden && navigator.onLine!==false &&
       window.WarmthFluid?.policy?.preload!==false && !navigator.connection?.saveData)
      window.WarmthSearch?.catalog?.().catch(()=>{});
    var pane=null, loading=false, composing=false;
    var c=spotCtl=Q.sheet({
      label:'全域搜尋', cls:'yq-spot', focus:false,
      html:'<label class="yq-sq">'+svg(Q.P.search)+'<input type="search" data-first role="combobox" aria-expanded="true" aria-controls="yq-sl" aria-label="搜尋應用、功能、角色、聊天記錄" placeholder="找應用、功能、角色、聊天記錄" autocomplete="off" enterkeyhint="go"></label>'+
        '<div class="yq-state" role="status"></div><div class="yq-sl" id="yq-sl" role="listbox" aria-label="搜尋結果"></div>',
      act:function(k,b){ if(!live())return; if(k==='load') mount(); else if(pane) pane.act(k,b); },
      input:function(t,e){ if(pane && !e.isComposing && !composing) pane.edit(); },
      onClose:function(){
        window.removeEventListener('pagehide',leave);
        document.removeEventListener('yw:owner-leaving',leave);
        document.removeEventListener('yw:writer-paused',leave);
        if(pane) pane.stop();
        if(spotCtl===c) spotCtl=null;
      }
    });
    function live(){ return c.open && access() && scope===window.YWIdn && db===window.YWVecMemApp?.db; }
    function leave(){ c.close(); c.body.textContent=''; }
    var input=c.body.querySelector('input'), status=c.body.querySelector('.yq-state');
    window.addEventListener('pagehide',leave);
    document.addEventListener('yw:owner-leaving',leave);
    document.addEventListener('yw:writer-paused',leave);
    input.addEventListener('compositionstart',function(){composing=true;});
    input.addEventListener('compositionend',function(){composing=false; if(pane) pane.edit();});
    input.addEventListener('keydown',function(e){
      if(composing || e.isComposing || e.keyCode===229) { e.stopPropagation(); return; }
      if(!live())return leave();
      if(pane) pane.key(e);
    });
    // Focus must happen in the user gesture, including the first cold open.
    input.focus({preventScroll:true});
    function mount(){
      if(loading || pane || !live())return;
      loading=true;
      status.textContent='正在載入搜尋…';
      loadSpotCode().then(function(api){
        if(!live())return leave();
        pane=api.mount({Q,os:OS(),input,status,c,live,composing:function(){return composing;},
          chatWin:chatWin,onChat:onChat,withChat:withChat,run:run,toast:toast,flowRun:flowRun});
      }).catch(function(){
        if(!live())return leave();
        loading=false;
        status.hidden=false;
        status.innerHTML='搜尋載入失敗 <button type="button" data-q="load">重試</button>';
      });
    }
    mount();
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
  var closePad = null;
  function pad() {
    if (!access() || H.classList.contains('wos-locked') || window.WarmthLock?.shell?.locked) return;
    if (closePad) return closePad();
    var initial=Q.local(true);
    if (!initial) return toast('暫時讀不到記事本，請稍後再試。');
    var p=obj(initial.padAt), t=0, saved=String(initial.pad || ''), owner=window.YWIdn;
    var padEl = document.createElement('section');
    padEl.className='yq yq-pad';
    padEl.setAttribute('role','dialog');
    padEl.setAttribute('aria-label','浮動記事本');
    padEl.innerHTML='<header><b>記事本</b><button type="button" data-p="save" title="存入未上鎖的備忘錄">存成筆記</button><button type="button" data-p="x" aria-label="收起">'+svg(X)+'</button></header>'+
      '<textarea maxlength="8000" aria-label="記事本內容" placeholder="邊聊邊寫，會自動留著"></textarea>'+
      '<footer hidden><span role="status"></span><button type="button" data-p="discard">放棄修改</button></footer>';
    closePad=fin;
    document.body.appendChild(padEl);
    var ta=padEl.querySelector('textarea'), hd=padEl.querySelector('header');
    var warning=padEl.querySelector('footer'), message=warning.querySelector('[role=status]');
    ta.value=saved;
    function current(){return closePad===fin && window.YWIdn===owner && access();}
    function problem(text){
      message.textContent=text;
      warning.hidden=!text;
      return false;
    }
    function flush(){
      clearTimeout(t);
      if(!current())return false;
      if(ta.value!==saved){
        var state=Q.local(true);
        if(!state)return problem('無法讀取舊稿，請稍後再試。');
        var remote=String(state.pad || '');
        if(remote!==saved && remote!==ta.value)return problem('另一頁已修改。可把這一份存成筆記。');
        if(remote!==ta.value && !Q.setLocal({pad:ta.value}))return problem('尚未儲存。請保留此頁，騰出空間後再收起。');
        saved=ta.value;
      }
      if(!warning.hidden)problem('');
      return true;
    }
    function dispose(){
      if(closePad!==fin)return;
      track(false);
      closePad=null;
      clearTimeout(t);
      document.removeEventListener('visibilitychange',hide);
      document.removeEventListener('yw:writer-paused',dispose);
      document.removeEventListener('yw:owner-leaving',dispose);
      window.removeEventListener('wos:lock',lock);
      window.removeEventListener('pagehide',flush,true);
      ta.value='';
      padEl.remove();
    }
    function fin(){if(flush())dispose();}
    function hide(){if(document.hidden){cancelGrip();flush();}}
    function lock(e){
      if(!current())return dispose();
      padEl.hidden=!!e.detail?.locked;
      if(padEl.hidden){cancelGrip();flush();}else refit();
    }
    document.addEventListener('visibilitychange',hide);
    document.addEventListener('yw:writer-paused',dispose);
    document.addEventListener('yw:owner-leaving',dispose);
    window.addEventListener('wos:lock',lock);
    window.addEventListener('pagehide',flush,true);
    ta.addEventListener('input', function () {
      if(!current())return;
      clearTimeout(t);
      t=setTimeout(flush,300);
    });
    padEl.addEventListener('keydown', function(e){
      if(e.key==='Escape' && !e.isComposing){e.stopPropagation();fin();}
    });
    padEl.addEventListener('click', function(e){
      var b=e.target.closest('[data-p]');
      if(!b || !current() || padEl.hidden)return;
      if(b.dataset.p==='x')return fin();
      if(b.dataset.p==='discard'){
        if(!warning.hidden && confirm('放棄本頁未儲存的修改？原來的內容會保留。'))dispose();
        return;
      }
      if(!ta.value.trim())return toast('還沒有寫東西');
      if(!window.ywLocalDraftNote)return toast('備忘錄還沒準備好，請稍後再試。');
      if(window.ywLocalDraftNote('/note '+ta.value.trim(),toast)!==true)return;
      // Never clear another tab's text after saving our own copy as a note.
      var state=Q.local(true);
      if(!state || (saved && saved===state.pad && !Q.setLocal({pad:''})))toast('筆記已儲存。舊草稿仍可能留在記事本。');
      dispose();
    });
    // Preserve the manually chosen point across keyboard and orientation
    // changes. While dragging, geometry is fixed and only the transform moves.
    var grip, moving=0, fitting=0, vv=window.visualViewport;
    function limits(r){
      var style=getComputedStyle(padEl);
      function inset(k){return Math.max(8,parseFloat(style.getPropertyValue('--pad-'+k))||0);}
      var left=vv?.offsetLeft||0, top=vv?.offsetTop||0;
      return {x:left+inset('left'),y:top+inset('top'),
        right:left+(vv?.width||innerWidth)-r.width-inset('right'),
        bottom:top+(vv?.height||innerHeight)-r.height-inset('bottom')};
    }
    function clamp(box,x,y){
      return {x:Math.max(box.x,Math.min(box.right,x)), y:Math.max(box.y,Math.min(box.bottom,y))};
    }
    function place(point){
      padEl.style.left=point.x+'px';
      padEl.style.top=point.y+'px';
    }
    function fit(){
      fitting=0;
      if(grip || padEl.hidden || closePad!==fin)return;
      var box=limits(padEl.getBoundingClientRect());
      place(clamp(box,Number.isFinite(p.x)?p.x:box.right-6,Number.isFinite(p.y)?p.y:box.y+innerHeight*.16));
    }
    function cancelGrip(e){
      if(!grip || (e?.pointerId!=null && e.pointerId!==grip.id))return;
      // Pointerup/cancel and DOM removal release capture implicitly. An early
      // release while reverting the transform can lose the next WebKit press.
      grip=null;
      cancelAnimationFrame(moving);moving=0;
      padEl.style.transform='';
    }
    function refit(){
      cancelGrip();
      if(!fitting)fitting=requestAnimationFrame(fit);
    }
    function next(e){
      return clamp(grip.box,grip.left+e.clientX-grip.x,grip.top+e.clientY-grip.y);
    }
    function paint(){
      moving=0;
      if(grip)padEl.style.transform='translate3d('+(grip.to.x-grip.left)+'px,'+(grip.to.y-grip.top)+'px,0)';
    }
    hd.addEventListener('pointerdown', function(e){
      if(grip || e.button!==0 || e.isPrimary===false || e.target.closest('button') || !current())return;
      try{hd.setPointerCapture(e.pointerId);}catch{return;}
      e.preventDefault();
      var r=padEl.getBoundingClientRect();
      grip={id:e.pointerId,left:r.left,top:r.top,x:e.clientX,y:e.clientY,box:limits(r)};
    });
    hd.addEventListener('pointermove',function(e){
      if(grip?.id!==e.pointerId)return;
      if(!grip.to && Math.hypot(e.clientX-grip.x,e.clientY-grip.y)<4)return;
      grip.to=next(e);
      if(!moving)moving=requestAnimationFrame(paint);
    });
    hd.addEventListener('pointerup',function(e){
      if(grip?.id!==e.pointerId)return;
      var to=grip.to && next(e);
      cancelGrip(e);
      if(to && current()){
        place(to);
        p=to;
        if(!Q.setLocal({padAt:p}))toast('暫時無法記住記事本位置。');
      }
    });
    hd.addEventListener('lostpointercapture',cancelGrip);
    hd.addEventListener('pointercancel',cancelGrip);
    var observe=window.ResizeObserver && new ResizeObserver(refit);
    function track(on){
      var method=on?'addEventListener':'removeEventListener';
      window[method]('blur',cancelGrip);
      window[method]('resize',refit);
      vv?.[method]('resize',refit);
      vv?.[method]('scroll',refit);
      if(on){fit();observe?.observe(padEl);}
      else{cancelGrip();cancelAnimationFrame(fitting);observe?.disconnect();}
    }
    track(true);
    ta.focus({ preventScroll: true });
  }

  // ================= 錢包 =================
  var W = { coins: null, daily: null, tx: null, at: 0, err: '', today: null, busy: null }, turn = Object.create(null);
  function OF() { return window.YWOfficial; }
  function signed() { try { return !!(OF() && OF().base && OF().signedIn); } catch (e) { return false; } }
  // A payment receipt is newer than any balance query started before it.
  // Never apply another profile's response or infer a balance by subtraction.
  var walletOwner=null, walletEpoch=0, receipt=0, usageAbort=null;
  var walletView=null, retryWallet=false, lowTimer=0, loginTimer=0, midnight=0, walletDay='';
  function stamp(){
    return Math.floor((Date.now()+8*3600000)/86400000);
  }
  function dayRc(){return stamp()===walletDay ? W.today : null;}
  function privateFloat(f){return !!f.priv || f.disp==='priv';}
  var movement=null, amountNote=null, noteTimer=0;
  function removeBump(){
    clearTimeout(noteTimer);
    amountNote?.remove();
    amountNote=null;
  }
  function clearAmounts(){
    clearTimeout(lowTimer);
    if (movement) cancelAnimationFrame(movement.frame);
    movement=null;
    removeBump();
  }
  function presentWallet(){
    draw();
    if(walletView?.open)walletView.re();
  }
  function dropWallet(){
    ++walletEpoch;
    clearTimeout(midnight);
    clearTimeout(loginTimer);
    usageAbort?.abort();usageAbort=null;
    cancelFloat();
    walletOwner=null;retryWallet=false;
    W.coins=W.today=W.daily=W.tx=W.cap=W.busy=null;
    W.err='';W.at=0;
    turn=Object.create(null);
    clearAmounts();
    if(walletView){
      var view=walletView;walletView=null;
      view.body.textContent='';view.close();
    }
    draw();
  }
  function sameWallet(client,owner){
    return client===OF() && signed() && access() && owner===client.accountId;
  }
  function alignWallet(){
    if(!signed() || !access()){
      if(walletOwner || walletView)dropWallet();
      return false;
    }
    if(walletOwner && !sameWallet(walletOwner.client,walletOwner.id))dropWallet();
    if(!walletOwner)walletOwner={client:OF(),id:OF().accountId};
    return true;
  }
  function setCoins(n,pop){
    if(!Number.isSafeInteger(n) || n<0)return;
    var was=W.coins;W.coins=n;W.at=Date.now();
    var f=fc();
    if(pop && was!=null && was!==n)bump(was,n,f);
    if(f.low && f.on && !privateFloat(f) && n<=f.lowAt && (was==null || was>f.lowAt)){
      clearTimeout(lowTimer);
      var epoch=walletEpoch;
      lowTimer=setTimeout(function(){
        var f=fc();
        if(epoch!==walletEpoch || !alignWallet() || epoch!==walletEpoch || !f.on || !f.low ||
           privateFloat(f) || document.hidden || W.coins>f.lowAt || !visible() ||
           !F || F.hidden || F.hasAttribute('data-tuck'))return;
        toast('虹幣剩 '+Q.num(W.coins)+'，低於你設的 '+Q.num(f.lowAt));
      },1600);
    }
  }
  function clockWallet(){
    clearTimeout(midnight);
    if(document.hidden || !signed() || (!walletView?.open && !fc().on))return;
    midnight=setTimeout(function(){
      if(stamp()!==walletDay){W.today=null;presentWallet();}
      if(!document.hidden && (walletView?.open || fc().on))sync(true);
    },86400020-(Date.now()+8*3600000)%86400000);
  }
  var readingSummary=false, readingDay=false;
  function floatNeeds(f){
    return !privateFloat(f) && (f.disp!=='icon' || f.day || f.low);
  }
  function sync(force){
    if(!alignWallet())return Promise.resolve(W);
    var account=walletOwner, client=account.client, f=fc();
    var sheet=!!walletView?.open, detail=sheet && walletView.showRows;
    var compact=client.wallet?.supportsSummary===true;
    if(compact && !sheet && (document.hidden || !f.on || !floatNeeds(f)))return Promise.resolve(W);
    var summary=compact && !detail, today=sheet || !compact || !!f.day;
    if(W.busy){
      var needsRows=readingSummary && detail, needsDay=!readingDay && today;
      if(!needsRows && !needsDay)return W.busy;
      // Do not queue a visible statement behind an old badge read. A
      // smaller result may arrive last, but no longer owns the view.
      ++receipt;
      retryWallet=false;
      usageAbort?.abort();
    }
    var age=Date.now()-W.at;
    if(!force && stamp()===walletDay && age>=0 && age<60000 && (!today || dayRc()!=null))return Promise.resolve(W);
    readingSummary=summary;readingDay=today;
    var epoch=walletEpoch, rev=receipt, day=stamp();
    function current(){
      return epoch===walletEpoch && rev===receipt && sameWallet(client,account.id);
    }
    var control=usageAbort=new AbortController();
    var timer=setTimeout(function(){control.abort();},20000);
    var read=Promise.resolve().then(function(){
      if(current())return client.wallet(40,{summary:summary,today:today});
    });
    var balance=read.then(function(w){
      if(!current())return;
      if(!Number.isSafeInteger(w?.coins) || w.coins<0 || (!summary && !Array.isArray(w.tx)))throw Error('錢包資料不完整，請稍後重試。');
      W.err='';W.tx=summary || (compact && !walletView?.open)?null:w.tx;
      if(!today && day===stamp()){walletDay=day;W.today=null;}
      setCoins(w.coins,true);
      presentWallet();
    }).catch(function(e){
      if(current())W.err=e?.message||'暫時讀不到';
    });
    // Old shells and a statement already in flight may lack the daily
    // field. Only its absence permits a second request. Null means the
    // rollup is unavailable and must never be presented as zero.
    var usage=(compact?read:Promise.resolve()).then(function(w){
      if(!today || !current())return;
      if(w && 'rcToday' in w)return w;
      return client.usageInfo({signal:control.signal});
    }).then(function(u){
      if(!today || !current() || day!==stamp())return;
      walletDay=day;
      W.today=Number.isSafeInteger(u?.rcToday) && u.rcToday>=0 ? u.rcToday : null;
      W.cap=u?.dayRcCap;
    }).catch(function(){if(current()){W.today=null;W.cap=null;}});
    var task=Promise.all([balance,usage]).then(function(){
      clearTimeout(timer);
      if(W.busy!==task)return W;
      W.busy=usageAbort=null;
      if(!sameWallet(client,account.id)){dropWallet();return W;}
      presentWallet();
      clockWallet();
      if(retryWallet || day!==stamp()){
        retryWallet=false;
        return sync(true);
      }
      return W;
    });
    W.busy=task;
    return task;
  }
  function onBalanceReceipt(e){
    if(!alignWallet())return;
    var d=e.detail||{}, chat=e.type==='yw-len-paid', rc=chat?Number(d.rc):0, coins=Number(d.coins);
    var settled=(typeof d.coins==='number' || (typeof d.coins==='string' && /^\d+$/.test(d.coins))) &&
      Number.isSafeInteger(coins) && coins>=0;
    if(chat && !settled && !(Number.isSafeInteger(rc) && rc>0))return;
    ++receipt;
    if(Number.isSafeInteger(rc) && rc>0){
      if(dayRc()!=null)W.today+=rc;
    }
    W.tx=null;
    if(settled){W.err='';setCoins(coins,true);}
    else {
      W.at=0;
      if(!chat){W.coins=null;clearAmounts();}
    }
    if(!movement || !settled || walletView?.open)presentWallet();
    if(walletView?.open || (!settled && !document.hidden && (W.coins!=null || fc().on))){
      if(W.busy)retryWallet=true;
      else sync(true);
    }
  }
  // Never attribute voice or unscoped charges to the foreground room.
  window.addEventListener('yw-len-receipt',function(e){
    var d=e.detail||{};
    if (typeof d.conversation==='string' && d.conversation && Number.isSafeInteger(d.rc) && d.rc>0 && alignWallet())
      turn[d.conversation]=(turn[d.conversation]||0)+d.rc;
  });
  window.addEventListener('yw-len-paid',onBalanceReceipt);
  window.addEventListener('yw-official-wallet-updated',onBalanceReceipt);
  window.addEventListener('yw-official-settlement-pending',function(){
    if(!walletOwner)return;
    ++receipt;retryWallet=false;
    W.at=0;W.coins=W.today=W.tx=null;
    W.err='結算結果待確認，請稍後重新核對餘額。';
    clearAmounts();presentWallet();
  });
  function newWallet(){
    dropWallet();
    // dropWallet invalidated the previous account. The user can open the
    // new account's balance during this delay. Reuse a fresh read, while
    // still fetching missing amounts or a new day's counters.
    if(fc().on && !document.hidden && access())loginTimer=setTimeout(function(){
      if(fc().on && !document.hidden && signed())sync();
    },800);
  }
  window.addEventListener('yw-official-account',newWallet);
  window.addEventListener('yw-official-auth',dropWallet);
  document.addEventListener('yowen:logout',dropWallet);
  document.addEventListener('yowen:authenticated',function(){
    if(!walletOwner || !sameWallet(walletOwner.client,walletOwner.id))newWallet();
  });
  document.addEventListener('yw:owner-leaving',dropWallet);
  document.addEventListener('yw:writer-paused',dropWallet);
  var KIND = { topup: '充值', chat: '聊天', voice: '語音', refund: '退回', welcome: '見面禮', task: '每日任務', code: '兌換碼', image: '圖片', qpack: '對話包', adv: '進階模型', shop: '商店' };
  function wallet() {
    if(walletView?.open)return;
    if(signed())alignWallet();
    var tab = 'w', h = here();
    var c = page('虹幣小錢包', function () {
      if (!signed()) return head('虹幣') + '<p class="yq-none">登入餘溫帳號後，這裡會顯示餘額。<br>用自己的 AI 服務聊天不需要虹幣。</p><div class="yq-row2"><button type="button" class="yq-btn p" data-q="store">打開錢包</button></div>';
      var hd = '<div class="yq-h"><b>虹幣</b></div>' + chips('t', [['w', '錢包'], ['l', '明細'], ['s', '統計'], ['f', '設定']], tab), hide = privateFloat(fc()), n = function (x) { return hide ? '•••••' : x == null ? '—' : Q.num(x); };
      if (tab === 'l') return hd + (W.tx ? W.tx.slice(0, 20).map(function (x) { var a = +x.amount || 0; return '<div class="yq-li"><span>' + esc(KIND[x.kind] || x.note || x.kind || '異動') + '<small>' + esc(ago(Date.parse(x.created_at) || Date.now())) + '</small></span><b class="yq-amt' + (a > 0 ? ' in' : '') + '">' + (hide ? '•••' : (a > 0 ? '+' : a < 0 ? '−' : '') + Q.num(Math.abs(a))) + '</b></div>'; }).join('') || '<p class="yq-none">還沒有紀錄</p>' : '<p class="yq-none">' + esc(W.err || '讀取中…') + '</p>') + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="usage">完整明細</button></div>';
      if (tab === 's') return hd + stats(hide);
      var e = window.YWLen && window.YWLen.estimate ? window.YWLen.estimate() : null;
      return hd + '<div class="yq-bal"><small>可用虹幣</small><strong>' + n(W.coins) + '</strong>' + (W.err ? '<p class="yq-err">' + esc(W.err) + '</p>' : '') + '</div><div class="yq-two"><div class="yq-num"><small>今日消耗</small><b>' + n(dayRc()) + '</b></div><div class="yq-num"><small>' + (h ? '和 ' + esc(Q.cut(h.name, 6)) + ' 這次' : '本次對話') + '</small><b>' + n(h ? turn[h.conv] || 0 : 0) + '</b></div></div>' + (e ? '<p class="yq-note">現在是' + esc(e.name) + '，免費次數用完後，下一句最多約 ' + Q.num(e.rc) + ' 虹幣。</p>' : '') + '<div class="yq-row2"><button type="button" class="yq-btn" data-q="limit">消耗上限</button><button type="button" class="yq-btn p" data-q="store">充值與會員</button></div>';
    }, function (k, b, re) { if (k === 't') { tab = b.getAttribute('data-v'); if (tab === 'f') { c.close(); floatSet(); return; }
      c.showRows=tab==='l' || tab==='s';
      re();
      if(c.showRows && !W.tx && signed())sync(true);
      return; } c.close(); if (k === 'store') go('Store.html'); else run(k); },{onClose:function(){if(walletView===c){
        walletView=null;
        if(OF()?.wallet?.supportsSummary)W.tx=null;
      }
      clockWallet();}});
    walletView=c;
    if(signed())sync(true);
  }
  function stats(hide) {
    if(hide)return '<p class="yq-none">已隱藏金額。關閉隱私模式後可查看支出統計。</p>';
    if(!W.tx)return '<p class="yq-none">'+esc(W.err || '讀取中…')+'</p>';
    var d = {}, l = [], i, m = 1; arr(W.tx).forEach(function (x) { var a = +x.amount || 0; if (a < 0) { var k = new Date(Date.parse(x.created_at)).toDateString(); d[k] = (d[k] || 0) - a; } });
    for (i = 6; i >= 0; i--) { var t = new Date(Date.now() - i * 86400000), v = d[t.toDateString()] || 0; m = Math.max(m, v); l.push([(t.getMonth() + 1) + '/' + t.getDate(), v]); }
    return '<div class="yq-sec">最近七天的支出</div><div class="yq-bars" role="img" aria-label="' + l.map(function (x) { return x[0] + ' ' + x[1]; }).join('，') + '">' + l.map(function (x) { return '<div><b>' + (hide ? '•' : x[1] ? Q.short(x[1]) : '') + '</b><i style="height:' + Math.max(3, Math.round(x[1] / m * 92)) + 'px"></i><small>' + x[0] + '</small></div>'; }).join('') + '</div><p class="yq-note">從最近 40 筆明細算的，更早的在「完整用量」。</p><div class="yq-row2"><button type="button" class="yq-btn" data-q="usage">完整用量</button></div>';
  }

  // ================= Rainbow Float =================
  var F=null, st='full', dodge=false;
  function fc() { return Q.cfg().float; }
  function pk() { var h = fc().rooms && here(); return h ? 'c:' + h.conv : 'all'; }
  function getPos() { var a = obj(Q.local().fpos), p = a[pk()] || a.all; return p && p.y >= 0 && p.y <= 1 && (p.s === 'l' || p.s === 'r' || p.s === 'f') ? Object.assign({},p) : { s: 'r', y: 0.3, x: 1, m: 'full' }; }
  function savePos(p){
    if(!fc().keep)return;
    var a=Object.assign({},obj(Q.local().fpos)), key=pk();
    delete a[key];a[key]=p;
    var removable=Object.keys(a).filter(k=>k!=='all' && k!==key);
    var extra=Object.keys(a).length-40;
    for(var i=0;i<extra;i++)delete a[removable[i]];
    if(!Q.setLocal({fpos:a}))toast('這次的位置只在本頁保留，請確認裝置儲存空間。');
  }
  var pos = null, posK = '';
  function label() {
    var f = fc();
    if (f.disp === 'icon') return ''; if (f.priv || f.disp === 'priv') return '•••••'; if (!signed()) return '未登入'; if (W.coins == null) return W.err ? '—' : '…';
    return st === 'full' && f.disp === 'full' ? Q.num(W.coins) : Q.short(W.coins);
  }
  var COIN = '<svg class="coin" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="yqfg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B9D8F6"/><stop offset=".45" stop-color="#CDBDF5"/><stop offset=".75" stop-color="#F6BFD3"/><stop offset="1" stop-color="#F7DFB5"/></linearGradient></defs><circle cx="16" cy="16" r="13" fill="url(#yqfg)"/><path d="M8.500 18.500a7.500 7.500 0 0 1 15 0M12 18.500a4 4 0 0 1 8 0" fill="none" stroke="#fff" stroke-width="1.700" stroke-linecap="round"/></svg>';
  function draw(force){
    if(!F || (grip && force!==true))return;
    var f=fc();
    var lab = label(), h = here(), sub = [];
    if (st === 'full' && !f.priv && f.disp !== 'priv' && signed()) { if (f.day && dayRc()!=null) sub.push('今日 ' + Q.short(dayRc())); if (f.turn && h && turn[h.conv]) sub.push('這次 ' + Q.short(turn[h.conv])); else if (f.est && h && window.YWLen && window.YWLen.estimate) sub.push('下一句最多 ' + Q.short(window.YWLen.estimate().rc)); }
    F.className = 'yq yq-float ' + st + ' ' + f.size + ' s-' + pos.s + (!privateFloat(f) && f.low && W.coins != null && W.coins <= f.lowAt ? ' low' : '');
    if(grip)F.classList.add('mv');
    F.style.setProperty('--a', String(1 - Math.max(0, Math.min(80, +f.alpha || 0)) / 100));
    F.setAttribute('aria-label', 'Rainbow Float，' + (st === 'dock' ? '收在邊緣，按一下展開' : (lab || '虹幣') + '，按兩下打開小錢包'));
    var html = st === 'dock' ? '<i></i>' : COIN + (lab ? '<span><b>' + esc(lab) + '</b>' + (sub.length ? '<small>' + esc(sub.join(' · ')) + '</small>' : '') + '</span>' : '');
    if (F.__h !== html) { F.__h = html; F.innerHTML = html; }
    place();
  }
  function place() {
    if(!F || grip)return; var w = F.offsetWidth, h = F.offsetHeight, top = 62, bot = innerHeight - h - 132, y = Math.max(top, Math.min(bot, pos.y * innerHeight)), x = pos.s === 'l' ? (st === 'dock' ? 0 : 8) : pos.s === 'r' ? innerWidth - w - (st === 'dock' ? 0 : 8) : Math.max(8, Math.min(innerWidth - w - 8, (pos.x || 0) * innerWidth));
    if (dodge && y > innerHeight * 0.3) y = Math.max(top, innerHeight * 0.14);
    F.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }
  // Paint at most one net balance movement in a frame. The authoritative
  // balance and daily total are updated synchronously for every receipt.
  function bump(from,to,f) {
    if (!F || F.hidden || document.hidden || F.hasAttribute('data-tuck') || privateFloat(f)) return;
    if (movement && movement.to===from) { movement.to=to; return; }
    if (movement) cancelAnimationFrame(movement.frame);
    var owner=walletOwner, job=movement={from:from,to:to};
    job.frame=requestAnimationFrame(function(){
      if (movement!==job) return;
      movement=null;
      if (!owner || owner!==walletOwner || !sameWallet(owner.client,owner.id)) return;
      draw();
      removeBump();
      var n=job.to-job.from;
      if (!n || W.coins!==job.to || !F || F.hidden || document.hidden || F.hasAttribute('data-tuck') ||
          privateFloat(fc()) || !visible() || covered()) return;
      var b=amountNote=document.createElement('em'), r=F.getBoundingClientRect();
      b.className='yq yq-bump'+(n>0?' in':'');
      b.setAttribute('aria-hidden','true');
      b.textContent=(n>0?'+':'−')+Q.num(Math.abs(n));
      b.style.left=Math.min(innerWidth-90,Math.max(8,r.left+r.width/2-30))+'px';
      b.style.top=Math.max(38,r.top-6)+'px';
      document.body.appendChild(b);
      noteTimer=setTimeout(removeBump,1900);
    });
  }
  function visible() { var f = fc(), c = H.classList; return f.on && !(f.full && (document.fullscreenElement || c.contains('wos-dreaming') || /^(Stage|Abyss|Vapor|Dream)$/.test(OS().current || ''))) && (f.pages || onChat()) && !document.querySelector('.call, #wos-lock'); }
  // Watch only visible windows and only while this optional control is on.
  var floatObserver=null, watched=[], floatFrame=0, focusTimer=0, typing=false;
  var overlays='.yq-s,.xm-sheet,[aria-modal],dialog,.call,#wos-lock';
  var coverPath=new WeakSet();
  function inspectFloat(){
    if(floatFrame || !F || document.hidden)return;
    floatFrame=requestAnimationFrame(function(){floatFrame=0;check();});
  }
  function overlayChange(records){
    for(var r of records){
      if(r.type==='attributes'){
        if(r.target===H || coverPath.has(r.target) || r.attributeName==='aria-modal' ||
           r.target.matches?.(overlays))return inspectFloat();
      }else{
        for(var nodes of [r.addedNodes,r.removedNodes]){
          for(var node of nodes){
            if(node.nodeType===1 && (node.matches(overlays) || (node.firstElementChild && node.querySelector(overlays))))return inspectFloat();
          }
        }
      }
    }
  }
  function unwatch(){
    floatObserver?.disconnect();floatObserver=null;watched=[];
    coverPath=new WeakSet();
    cancelAnimationFrame(floatFrame);floatFrame=0;
    clearTimeout(focusTimer);
  }
  function watchFloat(){
    unwatch();
    if(!F || document.hidden || OS().visible===false)return;
    floatObserver=new MutationObserver(overlayChange);
    var filter={attributes:true,attributeFilter:['aria-hidden','aria-modal','hidden','inert','open','class'],childList:true,subtree:true};
    watched.push(document);
    floatObserver.observe(document.documentElement,filter);
    for(var fr of document.querySelectorAll('.wos-win:not(.hid):not(.warm) iframe')){
      try{
        var doc=fr.contentDocument;
        if(!doc?.documentElement || !fr.getClientRects().length)continue;
        watched.push(doc);
        floatObserver.observe(doc.documentElement,filter);
      }catch{}
    }
    keyboard();
    inspectFloat();
  }
  function covered(){
    // A shell sheet owns the pointer just as a sheet inside an app does.
    // Track ancestors so hiding a wrapper restores the control, without
    // rechecking the entire window on unrelated chat or clock mutations.
    coverPath=new WeakSet();
    return watched.some(function(doc){
      try{
        for(var node of doc.querySelectorAll('.yq-s.in, .xm-sheet.in, [aria-modal="true"], dialog[open]')){
          for(var el=node;el && !coverPath.has(el);el=el.parentElement)coverPath.add(el);
          if(!node.closest('[aria-hidden="true"],[hidden],[inert],dialog:not([open])') &&
             node.getClientRects().length && doc.defaultView?.getComputedStyle(node).visibility==='visible')return true;
        }
      }catch{/* A retiring app's document can already be detached. */}
      return false;
    });
  }
  function check(){
    if(!fc().on || !access()){
      unwatch();cancelFloat();clearAmounts();
      if(F){F.remove();F=null;}
      return;
    }
    if(!F)make();
    var key=pk(), v=visible() && OS().visible!==false && !document.hidden;
    var tuck=v && covered();
    if(!v || tuck || posK!==key)cancelFloat();
    if((!v && !F.hidden) || (tuck && !F.hasAttribute('data-tuck')))clearAmounts();
    if(posK!==key){posK=key;pos=getPos();st=pos.m||'full';draw();}
    if(F.hidden===v){F.hidden=!v;if(v)draw();}
    F.toggleAttribute('data-tuck',tuck);
  }
  // Freeze a moving button at the position actually touched. Only the
  // pointer that started the gesture can finish it. Keep geometry work
  // out of pointermove and apply the final release position synchronously.
  var grip=null, zone=null, dragFrame=0, tapAt=0, tapTimer=0, holdTimer=0;
  function discardGrip(reset){
    var g=grip;
    grip=null;
    clearTimeout(holdTimer);
    cancelAnimationFrame(dragFrame);dragFrame=0;
    if(zone){zone.remove();zone=null;}
    if(g){
      if(reset)st=g.mode;
      try{if(g.el.hasPointerCapture(g.id))g.el.releasePointerCapture(g.id);}catch{}
      g.el.classList.remove('mv');
    }
  }
  function cancelFloat(){
    clearTimeout(tapTimer);tapAt=0;
    var active=!!grip;
    discardGrip(true);
    if(active && F)draw();
  }
  function motion(){
    dragFrame=0;
    var g=grip;
    if(!g || !g.m || F!==g.el)return;
    F.style.transform='translate3d('+(g.cx-g.dx)+'px,'+(g.cy-g.dy)+'px,0)';
    zone.classList.toggle('on',g.cy>innerHeight-84);
  }
  function keep(){
    pos=Object.assign({},pos,{m:st});
    savePos(pos);
  }
  function down(e){
    if(!F || F.hidden || F.hasAttribute('data-tuck') || e.button!==0 || grip ||
       e.isPrimary===false || e.currentTarget!==F)return;
    var r=F.getBoundingClientRect(), now=performance.now();
    if(tapAt && now-tapAt<320)clearTimeout(tapTimer);
    var g=grip={el:F,id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,
      mode:st,m:false,drag:fc().drag};
    F.classList.add('mv');
    F.style.transform='translate3d('+r.left+'px,'+r.top+'px,0)';
    try{F.setPointerCapture(g.id);}catch{cancelFloat();return;}
    holdTimer=setTimeout(function(){
      if(grip!==g || g.m)return;
      cancelFloat();
      try{navigator.vibrate?.(10);}catch{}
      floatSet();
    },420);
  }
  function move(e){
    var g=grip;
    if(!g || e.pointerId!==g.id)return;
    if(!g.m){
      if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<7)return;
      if(!g.drag){cancelFloat();return;}
      clearTimeout(holdTimer);clearTimeout(tapTimer);tapAt=0;
      if(st==='dock'){
        st='mini';draw(true);
        g.dx=F.offsetWidth/2;g.dy=F.offsetHeight/2;
      }
      g.m=true;
      zone=document.createElement('div');zone.className='yq yq-zone';
      zone.textContent='拖到這裡先收起來';document.body.appendChild(zone);
    }
    g.cx=e.clientX;g.cy=e.clientY;
    if(!dragFrame)dragFrame=requestAnimationFrame(motion);
  }
  function up(e){
    if(!grip || grip.id!==e.pointerId)return;
    if(e.type!=='pointerup'){cancelFloat();return;}
    move(e);
    if(!grip)return;
    var g=grip;
    discardGrip(false);
    if(!g.m){
      if(st==='dock'){st='full';keep();draw();return;}
      if(tapAt && performance.now()-tapAt<320){
        tapAt=0;clearTimeout(tapTimer);draw();wallet();return;
      }
      tapAt=performance.now();
      clearTimeout(tapTimer);
      tapTimer=setTimeout(function(){
        tapAt=0;
        if(F!==g.el || grip)return;
        st=st==='full'?'mini':'full';keep();draw();
      },330);
      draw();return;
    }
    if(g.cy>innerHeight-84){
      if(Q.setCfg({float:Object.assign({},fc(),{on:false})})){
        toast('先收起來了。在快捷中心的「Rainbow Float」再打開');check();
      }else{draw();toast('無法儲存浮球設定，請確認裝置儲存空間。');}
      return;
    }
    var w=F.offsetWidth, l=g.cx-g.dx, f=fc();
    var edge=f.dock && (g.cx<22 || g.cx>innerWidth-22 || l< -14 || l+w>innerWidth+14);
    pos={y:Math.max(0,Math.min(1,(g.cy-g.dy)/innerHeight)),x:Math.max(0,Math.min(1,l/innerWidth)),
      s:edge||f.snap ? (l+w/2<innerWidth/2?'l':'r') : 'f'};
    if(edge)st='dock';
    keep();draw();
  }

  function make() {
    pos = getPos(); posK = pk(); st = pos.m || 'full';
    F=document.createElement('button');F.type='button';
    document.body.appendChild(F);
    draw();watchFloat();sync();
    F.addEventListener('pointerdown',down);
    F.addEventListener('pointermove',move);
    F.addEventListener('pointerup',up);
    F.addEventListener('pointercancel',up);
    F.addEventListener('lostpointercapture',up);
    F.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    F.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (st === 'dock') { st = 'full'; draw(); } else wallet(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); pos.y = Math.max(0, Math.min(1, pos.y + (e.key === 'ArrowUp' ? -0.05 : 0.05))); keep(); draw(); } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); pos.s = e.key === 'ArrowLeft' ? 'l' : 'r'; keep(); draw(); } });
  }
  function editor(node){
    return !!node?.matches?.('textarea,input:not([type=checkbox]):not([type=radio]):not([type=color]):not([type=range]),[contenteditable="true"]');
  }
  function keyboard(){
    if(!F)return;
    var active=document.activeElement;
    try{if(active?.tagName==='IFRAME')active=active.contentDocument?.activeElement;}catch{}
    typing=editor(active);
    dodge=!!fc().dodge && (typing || window.visualViewport?.height<innerHeight*0.76);
    place();
  }
  function focusCheck(e){
    if(!F)return;
    clearTimeout(focusTimer);
    // Avoid throwing the target out from under a pointer as focus moves
    // from an input to the button or a neighbouring input.
    if(e.type==='focusin' && editor(e.target)){
      typing=true;dodge=!!fc().dodge;
      place();
    }else focusTimer=setTimeout(keyboard,160);
  }
  function leaveFloat(){unwatch();cancelFloat();clearTimeout(midnight);clearAmounts();if(F)F.hidden=true;}
  function resumeFloat(){
    if(!F || !access())return;
    watchFloat();check();
  }
  window.addEventListener('resize',keyboard);
  window.visualViewport?.addEventListener('resize',keyboard);
  window.addEventListener('wos:front',resumeFloat);
  window.addEventListener('wos:shell-visible',resumeFloat);
  window.addEventListener('wos:lock',inspectFloat);
  window.addEventListener('blur',cancelFloat);
  window.addEventListener('pagehide',leaveFloat);
  window.addEventListener('pageshow',function(e){
    if(!e.persisted)return;
    resumeFloat();
    if((F || walletView?.open) && access()){sync(true);clockWallet();}
  });
  document.addEventListener('visibilitychange',function(){if(document.hidden)leaveFloat();else resumeFloat();});
  document.addEventListener('yw:owner-leaving',leaveFloat);
  document.addEventListener('yw:writer-paused',leaveFloat);
  document.addEventListener('fullscreenchange',inspectFloat);
  document.addEventListener('keydown',function(e){if(grip && e.key==='Escape')cancelFloat();});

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
      d.addEventListener('keydown',onKey,true);
      d.addEventListener('yq:room',inspectFloat);
      d.addEventListener('focusin',focusCheck);
      d.addEventListener('focusout',focusCheck);
    } catch (e) { /* 別的來源的頁面 */ }
  }
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IFRAME') { hook(e.target); if(F)resumeFloat(); } }, true);
  Array.prototype.forEach.call(document.querySelectorAll('iframe'), hook);
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange',function(){
    if(document.hidden){clearTimeout(midnight);clearAmounts();}
    else if(walletView?.open || fc().on){sync();clockWallet();}
  });
  Q.on(function(k,why){
    if(!k || k===Q.KEYS.cfg || why==='cfg' || why==='undo'){
      if(privateFloat(fc()) || !fc().on){cancelFloat();clearAmounts();}
      if(F)keyboard();
      check();presentWallet();clockWallet();
      if(F && !walletView?.open && OF()?.wallet?.supportsSummary)sync();
    }
  });
  // Wake only for an actual deadline. Storage events cover edits in a
  // different frame. Q.on covers changes made by this document.
  var wake=0, dueJob=null, paused=false, scheduled=false, attempts=0, retryAt=0, flowEnd;
  var deferred=new Map();
  function queueDeadlines(){
    if(paused || scheduled)return;
    scheduled=true;
    queueMicrotask(function(){scheduled=false;planDeadlines();});
  }
  function planDeadlines(){
    clearTimeout(wake);wake=0;
    if(paused || !access() || !window.__yuwenLocal?.ok)return;
    var now=Date.now(), next=Infinity, flow=obj(Q.local().flow), due=[];
    flowEnd=flow.end;
    if(flow.id && Number.isFinite(flow.end) && flow.end>0){
      if(flow.end<=now)flowBack(); else next=flow.end;
    }
    if(!dueJob){
      var all=Q.chars();
      for(var id of Object.keys(all)){
        var end=all[id]?.mu;
        if(!Number.isSafeInteger(end) || end<=0 || deferred.get(id)===end)continue;
        if(end<=now && now>=retryAt){
          due.push([id,end]);
          if(due.length===16)break;
        }else next=Math.min(next,Math.max(end,retryAt));
      }
      if(due.length)expire(due);
    }
    if(Number.isFinite(next))wake=setTimeout(planDeadlines,Math.min(2147483647,Math.max(5,next-now)));
  }
  async function expire(due){
    var job=dueJob=new AbortController();
    var timeout;
    var limit=new Promise(function(_,reject){
      timeout=setTimeout(function(){job.abort();reject(Error('timeout'));},12000);
    });
    try{
      var response=await Promise.race([limit,OS().fetch('/api/core/mutes/expire',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:job.signal,body:JSON.stringify({due:due})
      })]);
      if(!response.ok || job.signal.aborted || !Number.isInteger((await Promise.race([limit,response.json()])).cleared))throw Error('retry');
      if(dueJob===job){
        var after=Q.chars();
        if(due.some(function(pair){return after[pair[0]]?.mu===pair[1] && pair[1]<=Date.now();}))throw Error('pending');
        attempts=0;retryAt=0;
      }
    }catch{
      if(dueJob===job){
        if(attempts<3)retryAt=Date.now()+[1000,5000,30000][attempts++];
        else{
          // Keep these deadlines on disk. Retry on recovery, without
          // delaying unrelated timers forever if one record cannot save.
          for(var pair of due)deferred.set(pair[0],pair[1]);
          attempts=0;retryAt=0;
        }
      }
    }finally{
      clearTimeout(timeout);
      if(dueJob===job){dueJob=null;queueDeadlines();}
    }
  }
  function resumeDeadlines(){
    if(!access())return;
    deferred.clear();attempts=0;retryAt=0;paused=false;queueDeadlines();
  }
  function suspendDeadlines(){
    paused=true;clearTimeout(wake);wake=0;
    if(dueJob){dueJob.abort();dueJob=null;}
  }
  function changed(k){
    if(!k || k===Q.KEYS.chars || (k===Q.KEYS.local && obj(Q.local().flow).end!==flowEnd))queueDeadlines();
  }
  Q.on(changed);
  document.addEventListener('wos:home-ready',resumeDeadlines);
  document.addEventListener('yw:owner-leaving',suspendDeadlines);
  document.addEventListener('yw:writer-paused',suspendDeadlines);
  document.addEventListener('visibilitychange',function(){if(!document.hidden && !paused)resumeDeadlines();});
  window.addEventListener('pagehide',suspendDeadlines);
  window.addEventListener('pageshow',resumeDeadlines);
  window.addEventListener('online',function(){if(!paused)resumeDeadlines();});
  if(OS().homeReady)resumeDeadlines();
  if(OS().homeReady)check();
  else document.addEventListener('wos:home-ready',check,{once:true});

  var PANEL = { hub: hub, box: boxEdit, bar: barEdit, more: hub, ges: gestures, keys: keys, flow: flowEdit, ops: opsList, clip: clips, words: words, slash: slash, pad: pad, balance: wallet, float: floatSet, spot: spot };
  function reflectMute(ids,on){
    if(!access())return;
    var selected=new Set(ids);
    for(var f of document.querySelectorAll('.wos-win[data-page="Main"] iframe')){
      try{f.contentWindow?.YWQuickChat?.reflectMute?.(selected,on);}catch{}
    }
  }
  window.YWQuickHub = { reflectMute:reflectMute, open: function (k, a) { if (PANEL[k]) PANEL[k](a); else run(k, a); }, run: run, spot: spot, flow: flowRun, back: flowBack, __w: W, __sync: sync };
})();
