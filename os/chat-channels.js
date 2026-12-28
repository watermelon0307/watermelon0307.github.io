/* 聊天室：話題頻道（WARMTH OS · 一對一聊天，2026-12-22）
   同一位 TA 可以開好幾條互相隔開的對話：主線一條，另外再開「旅行」「工作」……每條有自己的訊息、草稿、未讀、封檔線。
   - 頂部分頁：只有一條對話時不佔位置；有第二條才出現（以前用「建立分支」分出來的對話也在這裡）。
     點別的分頁＝切過去；點目前這一頁（或長按任何一頁）＝改名、記憶方式、刪除。
   - 新增入口：＋ 面板的「話題頻道」、分頁列最右邊的 ＋、多選訊息後的「移到頻道」。
   - 記憶三段：會記住／只看不記／完全隔離（不讀也不寫）。存在對話的 settings.quiet、settings.noRecall。
   - 移到頻道：選好的訊息整批搬過去，原地留一行「N 則移到「名稱」」，點那一行可以過去看或移回來。
   主動訊息、通話、其他 App 一律用主線。後端在 index.app.js 的 ywNewChannel／ywMoveMessages／ywUndoMove／ywDropChannel；
   模板在 Main.dc.html 的 xch、m.xMoved 區塊；樣式在 chat-channels.css；抽屜用 chat-menu.js 的那一套（inst.__xmApi）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xchChat) return;
  window.__xchChat = true;

  var ICON = 'M4.5 6h11v8h-6l-3 3v-3h-2zM18 9.5h1.5v7.5h-2v2.5l-2.5-2.5h-4';
  // 分頁上的小圖示：只看不記＝眼睛，完全隔離＝鎖
  var MARK = { read: 'M3.5 12s3-5.5 8.5-5.5 8.5 5.5 8.5 5.5-3 5.5-8.5 5.5S3.5 12 3.5 12zM12 9.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z', off: 'M6 11h12v8.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3' };
  var MEM = [['on', '會記住', 'TA 記得你們的事，這裡聊的也會記住'], ['read', '只看不記', 'TA 記得以前的事，這裡聊的不會留下來'], ['off', '完全隔離', 'TA 想不起別處的事，這裡聊的也不會帶出去']];
  function memText(k) { return MEM.filter(function (x) { return x[0] === k; })[0]; }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xch) return;
    var root = W.root();
    if (!root || !W.live) return;

    function X() { return inst.__xmApi || null; }
    function live() { return inst.__live || null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function nameOf(who) { var L = live(), c = L && L.charOf && L.charOf[who]; return (c && c.name) || 'TA'; }
    function esc(s) { return X().esc(s); }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function api(id, path, opt) { return W.api('/api/conversations/' + encodeURIComponent(id) + (path || ''), opt); }
    function memOf(c) { var s = (c && c.settings) || {}; return s.noRecall === true ? 'off' : s.quiet === true ? 'read' : 'on'; }
    // 分支可以再分出分支：一路找到最上面那一條，同一個源頭的排在一起，主線在最前面
    function rooms(who) {
      var cur = convOf(who), L = live();
      if (!cur || cur.type !== 'direct' || !L) return [];
      var all = {}, same = [];
      Object.keys(L.convOf).forEach(function (k) { var c = L.convOf[k]; if (c.type === 'direct' && c.members[0] === cur.members[0]) { all[c.id] = c; same.push({ key: k, c: c }); } });
      function top(c) { var seen = {}; while (c.settings && all[c.settings.branchOf] && !seen[c.id]) { seen[c.id] = 1; c = all[c.settings.branchOf]; } return c.id; }
      var rootId = top(cur);
      return same.filter(function (x) { return top(x.c) === rootId; }).map(function (x) {
        var main = x.c.id === rootId;
        return { key: x.key, id: x.c.id, c: x.c, main: main, title: main ? '主線' : (x.c.title || '未命名'), mem: memOf(x.c) };
      }).sort(function (a, b) { return b.main - a.main || (a.id < b.id ? -1 : 1); });   // 編號裡有建立時間：先開的排前面
    }
    function room(who, id) { return rooms(who).filter(function (r) { return r.id === id; })[0] || null; }

    // ---------- 畫面欄位：分頁列、＋ 面板的一格、「N 則移到…」那一行 ----------
    var shown = '', orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      if (!v) return v;
      v.xch = { on: false, tabs: [] };
      try {
        var s = inst.state, who = s.who, list = s.view === 'chat' || shown ? rooms(who) : [];
        if (list.length > 1) {
          var id = convOf(who).id;
          v.xch = { on: true, tabs: list.map(function (r) {
            var cur = r.id === id, n = cur ? 0 : (s.unread && s.unread[r.key]) || 0, mk = r.mem === 'on' ? '' : memText(r.mem)[1];
            return { id: r.id, title: r.title, cur: cur, sel: cur ? 'true' : 'false', tab: cur ? '0' : '-1', cls: cur ? 'on' : '', mark: !!mk, icon: MARK[r.mem] || '', dot: n > 0, n: n > 99 ? '99+' : String(n),
              aria: r.title + (mk ? '，' + mk : '') + (n ? '，' + n + ' 則未讀' : '') + (cur ? '，點一下管理這條頻道' : '') };
          }) };
        }
        var on = list.length > 1 ? 'on' : '';
        if (document.documentElement.getAttribute('data-xch') !== (on || null)) { if (on) document.documentElement.setAttribute('data-xch', on); else document.documentElement.removeAttribute('data-xch'); }
        if (Array.isArray(v.tools) && list.length && !v.tools.some(function (o) { return o && o.__xch; }))
          v.tools = v.tools.concat([{ __xch: true, n: '話題頻道', icon: ICON, bg: 'rgba(143,184,255,.18)', ic: '#8FB8FF', run: function () { inst.setState({ sheet: '' }); openList(who); }, btn: true, link: false, href: '' }]);
        var msgs = (s.threads && s.threads[who]) || [];
        if (Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = msgs[i];
          if (!vm) return;
          vm.xMoved = false;
          if (!m || m.xk !== 'moved') return;
          var to = m.moved && room(who, m.moved.to), nm = to ? '「' + to.title + '」' : '';
          Object.assign(vm, { isSys: false, xMoved: true, xid: String(m.id), xvLabel: to ? (m.moved.n || 0) + ' 則移到' + nm : m.text, xvSub: to ? '' : '那條頻道已刪除',
            xvAria: to ? (m.moved.n || 0) + ' 則訊息移到' + nm + '，點一下過去看或移回來' : m.text + '，那條頻道已刪除' });
        });
      } catch (e) { console.warn('[chat-channels]', e); }
      return v;
    };
    // 切換之後把目前那一頁捲進畫面
    function reveal() {
      var on = root.querySelector('.xch-tab.on'), row = on && on.parentNode;
      if (!on || !row || !row.scrollTo) return;
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      row.scrollTo({ left: Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2), behavior: calm ? 'auto' : 'smooth' });
    }
    var update = inst.setState;
    inst.setState = function (patch) {
      var r = update.apply(this, arguments), key = inst.state.view === 'chat' ? inst.state.who : '';
      if (key !== shown) { shown = key; if (key) setTimeout(reveal, 60); }
      return r;
    };

    // ---------- 分頁：點、長按、鍵盤左右 ----------
    var hold = 0, held = false;
    function busy() { return inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn(); }
    function go(id) { if (!inst.__openConv(id)) flash('找不到這條頻道，請重新整理'); }
    root.addEventListener('pointerdown', function (e) {
      var t = e.target.closest && e.target.closest('.xch-tab');
      clearTimeout(hold); held = false;
      if (!t || busy()) return;
      hold = setTimeout(function () { held = true; openManage(inst.state.who, t.getAttribute('data-xch')); }, 480);
    });
    ['pointerup', 'pointercancel', 'pointermove'].forEach(function (n) {
      root.addEventListener(n, function (e) { if (n !== 'pointermove' || Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 3) clearTimeout(hold); }, { passive: true });
    });
    root.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.xch-bar')) e.preventDefault(); });
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xch]');
      if (!b || !root.contains(b)) return;
      if (held) { held = false; return; }
      if (busy()) { flash('先結束多選，再切換頻道'); return; }
      var id = b.getAttribute('data-xch'), who = inst.state.who, cur = convOf(who);
      if (!cur || !X()) return;
      if (id === '+') { openNew(who); return; }
      if (id === 'moved') { openMoved(who, b.closest('[data-xmid]').getAttribute('data-xmid')); return; }
      if (id === cur.id) openManage(who, id); else go(id);
    });
    root.addEventListener('keydown', function (e) {
      var t = e.target.closest && e.target.closest('.xch-tab');
      if (!t || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      var tabs = Array.prototype.slice.call(root.querySelectorAll('.xch-tab')), n = tabs[tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1)];
      if (n) { e.preventDefault(); n.focus(); }
    });

    // ---------- 抽屜 ----------
    function head(title, text) { return '<div class="xm-peek"><b>' + esc(title) + '</b>' + (text ? '<p>' + esc(text) + '</p>' : '') + '</div>'; }
    function nameField(v) { return '<label class="xm-fld"><span>名稱</span><input data-in="name" type="text" maxlength="48" autocomplete="off" enterkeyhint="done" placeholder="例如：旅行、工作、陪我讀書" value="' + esc(v || '') + '"></label>'; }
    function memField(k) {
      return '<div class="xm-sec">記憶</div><div class="xch-mem" role="radiogroup" aria-label="這條對話的記憶方式">' + MEM.map(function (m) {
        return '<button type="button" role="radio" class="xch-opt" data-xm="mem" data-v="' + m[0] + '" aria-checked="' + (m[0] === k) + '"><i aria-hidden="true"></i><span><b>' + m[1] + '</b><small>' + m[2] + '</small></span></button>';
      }).join('') + '</div>';
    }
    function pickMem(panel, b) { panel.querySelectorAll('.xch-opt').forEach(function (o) { o.setAttribute('aria-checked', String(o === b)); }); }
    function memPicked(panel) { return panel.querySelector('.xch-opt[aria-checked="true"]').getAttribute('data-v'); }
    function nameIn(panel) { return panel.querySelector('[data-in="name"]').value.trim(); }
    // 一次只送一個請求；失敗就把按鈕還回來，照後端說的原因告訴使用者
    function send(panel, b, job, bad) {
      if (panel.getAttribute('aria-busy') === 'true') return;
      panel.setAttribute('aria-busy', 'true'); b.disabled = true;
      Promise.resolve().then(job).catch(function (e) { flash(bad + '：' + ((e && e.message) || '連線失敗')); }).then(function () { panel.removeAttribute('aria-busy'); b.disabled = false; });
    }
    function reload() { return live().reload(); }

    function openNew(who, move) {
      var cur = convOf(who);
      if (!cur) return;
      var panel = X().openSheet(head(move ? '移到新頻道' : '新增頻道', move ? '選好的 ' + move.length + ' 則會搬過去，在這裡留一行去向，之後可以移回來。' : '和' + nameOf(who) + '另開一段空白的對話，彼此不會混在一起。') + nameField('') + memField('on') +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="ok">' + (move ? '建立並搬過去' : '建立') + '</button></div>', '新增頻道', function (k, b) {
        if (k === 'mem') { pickMem(panel, b); return; }
        if (k !== 'ok') return;
        var name = nameIn(panel), mem = memPicked(panel);
        if (!name) { flash('先幫頻道取個名字'); panel.querySelector('[data-in="name"]').focus(); return; }
        send(panel, b, function () {
          if (move) return moveNow(who, cur.id, { ids: move, title: name, memory: mem });
          return api(cur.id, '/channels', { body: { title: name, memory: mem } }).then(function (r) { return reload().then(function () { X().closeSheet(); go(r.id); }); });
        }, move ? '沒有搬成' : '沒有建立成功');
      });
    }
    function row(r, cur, act) {
      var n = (inst.state.unread && inst.state.unread[r.key]) || 0;
      return '<button type="button" class="xm-hit xch-hit" data-xm="' + act + '" data-id="' + esc(r.id) + '"><span><b>' + esc(r.title) + '</b><em>' + (r.id === cur ? '目前 · ' : n ? n + ' 則未讀 · ' : '') + memText(r.mem)[1] + '</em></span></button>';
    }
    function openList(who) {
      var list = rooms(who), cur = convOf(who).id;
      if (list.length < 2) { openNew(who); return; }
      X().openSheet(head('話題頻道', '點一條切過去；主動訊息、通話和其他 App 都放在主線。') + '<div class="xm-results">' + list.map(function (r) { return row(r, cur, 'go'); }).join('') + '</div>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="edit">管理目前這條</button><button type="button" class="xm-btn p" data-xm="new">新增頻道</button></div>', '話題頻道', function (k, b) {
        if (k === 'new') openNew(who);
        if (k === 'edit') openManage(who, cur);
        if (k === 'go') { X().closeSheet(); go(b.getAttribute('data-id')); }
      });
    }
    function openManage(who, id) {
      var r = room(who, id);
      if (!r || !X()) return;
      var panel = X().openSheet(head(r.main ? '主線' : r.title, r.main ? '主動訊息、通話和其他 App 都放在這裡，不能刪除。' : '') + (r.main ? '' : nameField(r.title)) + memField(r.mem) +
        (r.main ? '<p class="xm-note">主線選「只看不記」或「完全隔離」時，' + esc(nameOf(who)) + '主動找你、通話裡說的也一起照這個方式。</p>' : '') +
        '<div class="xm-row">' + (r.main ? '<button type="button" class="xm-btn" data-xm="close">取消</button>' : '<button type="button" class="xm-btn bad" data-xm="del">刪除頻道</button>') + '<button type="button" class="xm-btn p" data-xm="save">儲存</button></div>', r.title, function (k, b) {
        if (k === 'mem') { pickMem(panel, b); return; }
        if (k === 'del') { openDelete(who, r, panel, b); return; }
        if (k !== 'save') return;
        var body = {}, mem = memPicked(panel);
        if (!r.main) { var name = nameIn(panel); if (!name) { flash('頻道名稱不能空白'); return; } if (name !== r.title) body.title = name; }
        if (mem !== r.mem) body.settings = { quiet: mem !== 'on', noRecall: mem === 'off' };
        if (!body.title && !body.settings) { X().closeSheet(); return; }
        send(panel, b, function () { return api(id, '', { method: 'PUT', body: body }).then(reload).then(function () { X().closeSheet(); flash('已儲存'); }); }, '沒有存成功');
      });
    }
    function opsNote() {
      var CS = null, on = false;
      try { CS = window.top.YWChatSync; on = !!(CS && (CS.active ? CS.active() : true)); } catch (e) { on = false; }
      return on ? '<p class="xm-note">已經送到餘溫伺服器、給安全審核與客服用的聊天備份不會跟著刪除，會依「聊天內容與安全」的說明保留；還沒送出的部分會一起刪掉。</p>' : '';
    }
    function openDelete(who, r, parent, button) {
      if (button.disabled) return;
      button.disabled = true;
      var same = function () { return parent.isConnected && !parent.classList.contains('out') && inst.state.who === who; };
      api(r.id, '/removal?drop=1&counts=1').then(function (n) {
        if (!same()) return;
        if (!n || !n.check || !n.branch || n.id !== r.id || n.actor !== r.c.members[0] || n.title !== r.c.title)
          throw Error('頻道已變動，請重新開啟。');
        var panel = X().openSheet(head('刪除「' + r.title + '」？', (n.messages ? '這裡的 ' + n.messages + ' 則訊息會真的刪掉，找不回來。' : '這條頻道還沒有訊息。') + '主線和其他頻道不受影響。') +
          (n.memories ? '<label class="xch-fg"><input type="checkbox" data-in="forget"><span>' + esc(nameOf(who)) + '從這裡記住的 ' + n.memories + ' 件事也一起忘掉</span></label>' : '') + (n.messages ? opsNote() : '') +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>取消</button><button type="button" class="xm-btn bad" data-xm="ok">刪除</button></div>', '刪除頻道', function (k, b) {
          if (k !== 'ok') return;
          var fg = panel.querySelector('[data-in="forget"]');
          send(panel, b, function () { return api(r.id, '/channel/delete', { body: { forget: !!(fg && fg.checked), check: n.check } }).then(function (x) {
            try { var CS = window.top.YWChatSync; if (CS && CS.drop) CS.drop(r.id); } catch (e) { /* 沒有這個功能就略過 */ }
            var here = convOf(inst.state.who), leave = here && here.id === r.id;
            if (leave) go(x.root);
            return reload().then(function () { X().closeSheet(); flash('已刪除「' + r.title + '」' + (x.forgot ? '，也忘掉了 ' + x.forgot + ' 則記憶' : '')); });
          }); }, '沒有刪掉');
        });
      }).catch(function (e) { if (same()) flash('讀不到這條頻道：' + e.message); }).finally(function () { button.disabled = false; });
    }

    // ---------- 移到頻道 ----------
    function moveNow(who, from, body) {
      return api(from, '/move', { body: body }).then(function (r) {
        return reload().then(function () {
          if (inst.__loadThread) inst.__loadThread(who).catch(function () {});
          X().closeSheet(); flash(r.count + ' 則已移到「' + r.name + '」');
        });
      }, function (e) {
        var n = e && e.data && e.data.sealed;
        if (!n || body.sealed) throw e;
        X().confirmSheet('有 ' + n + ' 則會落在封檔線以上', '那條頻道的封檔線以上，' + nameOf(who) + '不會再讀到。照樣搬過去嗎？', '照樣搬', false, function () {
          moveNow(who, from, Object.assign({ sealed: true }, body)).catch(function (er) { flash('沒有搬成：' + er.message); });
        });
      });
    }
    function openMove(who, ids) {
      var cur = convOf(who), others = cur ? rooms(who).filter(function (r) { return r.id !== cur.id; }) : [];
      if (!cur || !ids.length) return;
      if (ids.length > 200) { flash('一次最多搬 200 則'); return; }
      if (!others.length) { openNew(who, ids); return; }
      var panel = X().openSheet(head('把 ' + ids.length + ' 則移到…', '在這裡留一行去向，之後可以移回來。') + '<div class="xm-results">' + others.map(function (r) { return row(r, cur.id, 'to'); }).join('') + '</div>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="new">新頻道…</button></div>', '移到頻道', function (k, b) {
        if (k === 'new') openNew(who, ids);
        if (k === 'to') send(panel, b, function () { return moveNow(who, cur.id, { ids: ids, to: b.getAttribute('data-id') }); }, '沒有搬成');
      });
    }
    function openMoved(who, mid) {
      var m = ((inst.state.threads && inst.state.threads[who]) || []).filter(function (x) { return String(x.id) === mid; })[0], to = m && m.moved && room(who, m.moved.to);
      if (!m || !m.moved) return;
      if (!to) { X().openSheet(head('那條頻道已經刪除', '搬過去的訊息也跟著刪掉了，沒辦法移回來。') + '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">知道了</button></div>', '頻道已刪除', function () {}); return; }
      var panel = X().openSheet(head(m.moved.n + ' 則在「' + to.title + '」', '移回來會放回原本的位置；在那邊之後聊的留在那邊。') +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="back">移回來</button><button type="button" class="xm-btn p" data-xm="go">過去看</button></div>', '已移到頻道', function (k, b) {
        if (k === 'go') { X().closeSheet(); go(to.id); }
        if (k === 'back') send(panel, b, function () {
          return W.api('/api/messages/' + encodeURIComponent(m.sid) + '/unmove', { body: {} }).then(function (r) {
            return reload().then(function () { if (inst.__loadThread) inst.__loadThread(who).catch(function () {}); X().closeSheet(); flash(r.count + ' 則移回來了' + (r.removed ? '，空的頻道已收掉' : '')); });
          });
        }, '沒有移回來');
      });
    }

    // ---------- 即時事件 ----------
    var toldAt = 0;
    W.on(function (ev) {
      if (!ev) return;
      var L = live(), cur = inst.state.view === 'chat' ? convOf(inst.state.who) : null;
      if (ev.type === 'messages_moved') { var k = L && L.keyOfConv[ev.to]; if (k && inst.__loadThread) inst.__loadThread(k).catch(function () {}); return; }
      // 在頻道裡送禮、打電話、從其他 App 傳東西：內容會進主線，說一聲，不然會以為不見了
      if (ev.type !== 'message' || !ev.message || !cur || !(cur.settings && cur.settings.branchOf) || ev.message.conversationId === cur.id) return;
      var m = ev.message, c = L && L.convOf[L.keyOfConv[m.conversationId]];
      if (c && !(c.settings && c.settings.branchOf) && c.members[0] === cur.members[0] && (m.sender === 'user' || m.kind === 'call') && Date.now() - toldAt > 4000) { toldAt = Date.now(); flash('這則放在主線'); }
    });

    inst.__xch = { rooms: rooms, list: openList, create: openNew, manage: openManage, move: openMove };
  });
})();
