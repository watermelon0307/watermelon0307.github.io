/* 聊天室：回覆版本、轉發的聊天記錄、這次回覆的用量（WARMTH OS · 一對一聊天，2026-12-12）
   - 回覆版本：TA 的回覆重新生成過，舊的那版不會刪掉；TA 那一輪最後一個泡泡下方有「‹ 2/3 ›」，左右翻看每一版。
     停在哪一版，之後繼續聊天、送給 AI 的對話紀錄就用哪一版（後端 turns.active_variant；GET /api/conversations/:id/variants、POST /api/turns/:id/variant）。
     版本存在 App 的資料庫裡，重新整理、雲端存檔都帶得走。模板欄位在 Main.dc.html 的 m.xvrOn 區塊。
   - 轉發的聊天記錄：多選幾則（或長按「選到這裡」）→「合併轉發」→ 選一位角色。對方聊天室收到一張「A 與 B 的聊天記錄」卡片，
     點一下看全部（訊息的 meta.fwd；adapters.js 的 mapMsg 變成 m.fwd）。TA 收到的是整段文字，回覆時看得到每一句。
   - 用量：長按 TA 的回覆，選單上方多一條「上下文 已用 12%（15.2K / 128K）」；服務商有回報快取時多一行「快取命中率 94%」
     （訊息的 meta.usage，後端 index.app.js 的 ywUseSave；chat-menu.js 開選單時呼叫 inst.__xmUsage）。
   玩家的文字一律用 textContent／esc 放進畫面。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xmoChat) return;
  window.__xmoChat = true;
  var IC_FWD = 'M5 5.5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6l-4 3v-3H5a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM7 9h7M7 12h4M20 9.5v7a2 2 0 0 1-2 2h-1';

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xmo) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xmo = true;

    function live() { return inst.__live || null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function cut(t, n) { var a = Array.from(String(t || '').replace(/\s+/g, ' ').trim()); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); }
    function hm(ts) { var d = new Date(ts || Date.now()); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

    // ================= 回覆版本 =================
    var vars = {}, varCid = null, varBusy = false, varT = 0;
    function loadVars(who) {
      var c = convOf(who);
      if (!c) return;
      var cid = c.id;
      W.api('/api/conversations/' + encodeURIComponent(cid) + '/variants').then(function (r) {
        if ((convOf(inst.state.who) || {}).id !== cid) return;
        var o = {};
        (Array.isArray(r) ? r : []).forEach(function (x) { if (x && x.turnId && x.count > 1) o[x.turnId] = { active: +x.active || 0, count: +x.count }; });
        var before = JSON.stringify(vars);
        vars = o; varCid = cid;
        if (JSON.stringify(o) !== before) refresh();
      }, function () { /* 舊版後端沒有這個路由 */ });
    }
    function soon() { clearTimeout(varT); varT = setTimeout(function () { if (inst.state.view === 'chat') loadVars(inst.state.who); }, 350); }
    W.on(function (ev) {
      if (!ev) return;
      var c = convOf(inst.state.who);
      if (!c) return;
      if (ev.type === 'refresh' && (!ev.scope || ev.scope === 'conversation:' + c.id)) {
        // 重新生成較早的那一輪：後端把新版本挪回原本的位置（reorder），畫面照新的順序重新載入
        if (ev.reorder && inst.__loadThread) { var who = inst.state.who; setTimeout(function () { if (inst.state.who === who) inst.__loadThread(who); }, 120); }
        soon();
      }
      else if (ev.type === 'messages_removed' && ev.conversationId === c.id) soon();
      else if ((ev.type === 'message' || ev.type === 'message_update') && ev.message && ev.message.conversationId === c.id && ev.message.turnId) soon();
      else if (ev.type === 'typing' && ev.conversationId === c.id && ev.on === false) soon();
    });
    function switchTo(turn, v) {
      var x = vars[turn];
      if (!x || varBusy || v < 0 || v >= x.count || v === x.active) return;
      varBusy = true;
      var who = inst.state.who;
      W.api('/api/turns/' + encodeURIComponent(turn) + '/variant', { body: { variant: v } }).then(function () {
        x.active = v;
        return inst.__loadThread ? inst.__loadThread(who) : null;
      }).then(function () { varBusy = false; refresh(); }, function (e) { varBusy = false; flash('換不了版本：' + (e && e.message ? e.message : '連線失敗')); });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xvr]');
      if (!b || !root.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      if (b.getAttribute('aria-disabled') === 'true') return;
      var t = b.getAttribute('data-turn'), x = vars[t];
      if (x) switchTo(t, x.active + (b.getAttribute('data-xvr') === 'next' ? 1 : -1));
    }, true);

    // ================= 轉發的聊天記錄 =================
    // 超過一張裝得下的（60 則或太長）會分成好幾張，標題後面寫第幾張
    function partOf(f) { return Array.isArray(f.part) && f.part[1] > 1 ? '（' + f.part[0] + '/' + f.part[1] + '）' : ''; }
    function dayOf(ts) { var d = new Date(ts); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
    function clock(ts) { var d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    function fwdVM(vm, m) {
      var f = m.fwd, it = f.items || [], pv = it.slice(0, 2).map(function (x) { return (x.n || (x.s === 'me' ? f.a : f.b)) + '：' + cut(x.t, 18); }).join('\n');
      Object.assign(vm, { xCard: true, bub: false, isImg: false, xPic: false, xVoice: false, hasQuote: false, xCardCls: 'xmo-fwd', xCardIc: IC_FWD, xCardArt: '',
        xCardT: f.a + ' 與 ' + f.b + ' 的聊天記錄', xCardS: pv, xCardF: f.part && f.part[1] > 1 ? '第 ' + f.part[0] + '／' + f.part[1] + ' 張 · 共 ' + (f.n || it.length) + ' 則' : '共 ' + (f.n || it.length) + ' 則 · 點開看全部',   // 卡片底下只放得下一行
        xCardAria: f.a + ' 與 ' + f.b + ' 的聊天記錄' + partOf(f) + '，共 ' + (f.n || it.length) + ' 則，點一下看全部' });
    }
    function openFwd(m) {
      var X = inst.__xmApi, f = m.fwd;
      if (!X || !f) return;
      var last = '';
      var rows = (f.items || []).map(function (x) {
        var nm = x.n || (x.s === 'me' ? f.a : f.b), d = x.at ? dayOf(x.at) : '', head = d && d !== last ? '<li class="xmo-fd">' + d + '</li>' : '';
        if (d) last = d;
        return head + '<li class="xmo-fi ' + (x.s === 'me' ? 'xmo-me' : 'xmo-npc') + '"><span class="xmo-fh"><b>' + esc(nm) + '</b>' + (x.at ? '<time>' + esc(clock(x.at)) + '</time>' : '') + '</span><p>' + esc(x.t) + '</p></li>';
      }).join('');
      X.openSheet('<div class="xm-peek"><b>聊天記錄</b><p>' + esc(f.a + ' 與 ' + f.b + ' 的聊天記錄' + partOf(f) + '・共 ' + (f.n || (f.items || []).length) + ' 則') + '</p></div><ol class="xmo-flist">' + rows + '</ol>' +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close" data-first>關閉</button><button type="button" class="xm-btn" data-xm="cp">複製全部</button></div>', '聊天記錄', function (k) {
          if (k !== 'cp') return;
          var day = '';
          X.copyText((f.items || []).map(function (x) {
            var d = x.at ? dayOf(x.at) : '', h = d && d !== day ? d + '\n' : '';
            if (d) day = d;
            return h + (x.at ? clock(x.at) + ' ' : '') + (x.n || (x.s === 'me' ? f.a : f.b)) + '：' + x.t;
          }).join('\n'));
        });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.xp-card[data-xmid]');
      if (!b || !root.contains(b)) return;
      if (inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn()) return;
      var id = b.getAttribute('data-xmid'), m = thread(inst.state.who).filter(function (x) { return String(x.id) === id; })[0];
      if (!m || !m.fwd) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      openFwd(m);
    }, true);

    // ================= 畫面欄位 =================
    var lastWho = null;
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var who = inst.state.who, list = thread(who), c = convOf(who);
        if (inst.state.view === 'chat' && who !== lastWho) { lastWho = who; vars = {}; loadVars(who); }
        else if (c && varCid && c.id !== varCid) { vars = {}; loadVars(who); }
        if (v && Array.isArray(v.msgs)) {
          var lastOf = {};
          v.msgs.forEach(function (vm, i) { var m = list[i]; if (vm && m && m.from === 'npc' && m.turn && vm.theirs && vars[m.turn]) lastOf[m.turn] = i; });
          v.msgs.forEach(function (vm, i) {
            var m = list[i];
            if (!vm || !m) return;
            if (m.fwd) fwdVM(vm, m);
            var x = m.turn && vars[m.turn];
            if (x && lastOf[m.turn] === i) {
              var a = x.active + 1;
              Object.assign(vm, { xvrOn: true, xvrTurn: String(m.turn), xvrT: a + '/' + x.count, xvrPrevDis: String(x.active <= 0), xvrNextDis: String(x.active >= x.count - 1),
                xvrCls: varBusy ? 'xvr-busy' : '', xvrAria: '這則回覆有 ' + x.count + ' 個版本，現在看第 ' + a + ' 個；繼續聊天會用這一版' });
            } else if (vm.xvrOn) vm.xvrOn = false;
          });
        }
      } catch (e) { console.warn('[chat-more]', e); }
      return v;
    };

    // ================= 這次回覆的用量（長按選單） =================
    function fmtK(n) {
      n = +n || 0;
      if (n >= 1048576 && n % 1048576 === 0) return (n / 1048576) + 'M';
      if (n >= 1e6) return (Math.round(n / 1e5) / 10) + 'M';
      if (n >= 1024 && n % 1024 === 0) return (n / 1024) + 'K';
      if (n >= 1000) return (Math.round(n / 100) / 10) + 'K';
      return String(Math.round(n));
    }
    inst.__xmUsage = function (sh, m) {
      var u = m && m.usage;
      if (!sh || !u || !(+u.in > 0)) return;
      var win = +u.win || 131072, pct = u.in / win * 100, pt = pct < 1 ? '不到 1%' : Math.round(pct) + '%';
      var box = document.createElement('div');
      box.className = 'xmo-use'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '這次回覆的用量');
      var l1 = document.createElement('div'); l1.className = 'xmo-ul';
      var k1 = document.createElement('span'); k1.textContent = '上下文';
      var v1 = document.createElement('b'); v1.textContent = '已用 ' + pt + '（' + fmtK(u.in) + ' / ' + fmtK(win) + '）';
      l1.appendChild(k1); l1.appendChild(v1); box.appendChild(l1);
      var bar = document.createElement('i'); bar.className = 'xmo-ubar'; bar.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('i'); fill.style.width = Math.max(2, Math.min(100, pct)).toFixed(1) + '%'; bar.appendChild(fill); box.appendChild(bar);
      if (u.ck) {
        var hit = u.in ? Math.round((+u.cr || 0) / u.in * 100) : 0;
        var l2 = document.createElement('div'); l2.className = 'xmo-ul xmo-uc';
        var k2 = document.createElement('span'); k2.textContent = '快取命中率';
        var v2 = document.createElement('b'); v2.textContent = hit + '%';
        l2.appendChild(k2); l2.appendChild(v2); box.appendChild(l2);
      }
      var note = document.createElement('small');
      note.textContent = '這次寫了 ' + fmtK(u.out) + ' tokens' + (u.m ? '・' + u.m : '') + '・上限是這個模型大約的上下文長度';
      box.appendChild(note);
      var peek = sh.querySelector('.xm-peek');
      if (peek && peek.parentNode) peek.parentNode.insertBefore(box, peek.nextSibling); else (sh.querySelector('.xm-card') || sh).appendChild(box);
    };
  });
})();
