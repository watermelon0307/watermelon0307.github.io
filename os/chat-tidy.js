/* 聊天室：整理對話（WARMTH OS · 一對一聊天，2026-12-13）
   - 封檔線：長按一則 →「封檔到這裡」。這一則和它以上的對話照樣看得到、搜得到，只是不再送給 TA（省用量，也適合換個話題重新開始）。
     可以封成一章（留一段提要，TA 每一輪帶著）或只封檔；那段聊天記下的長期記憶 TA 還想不想得起來，用開關決定（對話的 settings.sealMem）。
     章節的線會一條一條留著，最新的那條才是封檔線。選擇、寫提要、章節清單在 chat-chapters.js（第一次用到才載入）。
     後端：POST /api/messages/:id/seal、POST /api/conversations/:id/unseal（index.app.js 的 ywSeal／ywSealCut）、/api/conversations/:id/chapters（yw-chapters.js）；線是一則 meta.seal／meta.chap 的系統訊息。
   - 內心獨白：TA 沒說出口的那一句（後端 meta.os，本來就在寫，以前畫面沒有顯示）。泡泡下方一條折起來的「心裡的話」，點一下才展開。
     聊天設定可以關掉（對話的 settings.os＝false）。
   - 補記一則：長按 →「在這後面補一則」，或 ＋ 面板的「補記一則」。選是誰說的（TA／你）、寫內容、要放在哪個時間。
     不會觸發 TA 回覆；泡泡下方標「補記」。後端：POST /api/conversations/:id/insert。
   - 聊天日曆：＋ 面板的「聊天日曆」。一個月一格一天，聊得越多顏色越深，點一天跳到那天的第一則。後端：GET /api/conversations/:id/days。
   - 生成記憶：多選幾則 →「生成記憶」。AI 整理成 1～3 條草稿，你改過再存；沒有 AI 時先放原話。後端：POST /api/conversations/:id/memorize。
   - 靜默模式（聊天設定裡開）：開著的時候新的訊息都不納入記憶（對話的 settings.quiet；後端在 Et 裡標 noMem）。
   模板欄位在 Main.dc.html 的 m.xSeal、m.osOn 區塊；樣式在 chat-tidy.css。抽屜用 chat-menu.js 的那一套（inst.__xmApi）。
   玩家的文字一律用 textContent／esc 放進畫面。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xzChat) return;
  window.__xzChat = true;

  var IC = {
    seal: 'M5 8.5h14v11H5zM8.5 8.5V5h7v3.5M10 13h4',
    chap: 'M7 4.5h10v15l-5-3.6-5 3.6z',
    add: 'M5 5h14v10H9l-4 4zM12 7.5v5M9.5 10h5',
    cal: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17h.01M12 17h.01',
    pic: 'M4.5 6h15v12h-15zM4.5 15.5l4-4 3.5 3.5 2.5-2.5 5 4.5M15.5 9.2h.01'
  };
  var WD = ['日', '一', '二', '三', '四', '五', '六'];
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xz) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xz = true;

    function X() { return inst.__xmApi || null; }
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function nameOf(who) { var c = chOf(who); return (c && c.name) || 'TA'; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function esc(s) { var x = X(); return x ? x.esc(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
    function realSid(m) { return m && m.sid && /^m_/.test(String(m.sid)) ? String(m.sid) : ''; }
    // 線、補記的訊息是插在中間的：先把這段聊天重新載入一次，再跳過去（太早跳會找不到那一則）
    function jump(who, sid, reload) {
      var go = function () { if (inst.state.who === who && inst.__xops && inst.__xops.jump) inst.__xops.jump(sid, { who: who }); };
      if (reload && inst.__loadThread) inst.__loadThread(who).then(function () { setTimeout(go, 120); }, function () { /* 載不到就不跳 */ });
      else setTimeout(go, 320);
    }
    function closeTools() { try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ } }

    var MK = { stale: '過時了', miss: '跟這句無關' };
    // ---------- 畫面欄位：封檔線、內心獨白、「補記」的小字、＋ 面板的三格 ----------
    var osOpen = {};
    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who, list = thread(who), conv = convOf(who), nm = nameOf(who);
        var showOs = !(conv && conv.settings && conv.settings.os === false);
        if (v && Array.isArray(v.tools) && conv && !v.tools.some(function (o) { return o && o.__xz; })) {
          v.tools = v.tools.concat([
            { __xz: true, n: '聊天日曆', icon: IC.cal, bg: 'rgba(143,184,255,.18)', ic: '#8FB8FF', run: function () { closeTools(); openCalendar(who); }, btn: true, link: false, href: '' },
            { __xz: true, n: '封一章', icon: IC.chap, bg: 'rgba(127,205,227,.18)', ic: '#7FCDE3', run: function () { closeTools(); chapters('list', who); }, btn: true, link: false, href: '' },
            { __xz: true, n: '補記一則', icon: IC.add, bg: 'rgba(205,181,138,.2)', ic: '#CDB58A', run: function () { closeTools(); openInsert(who, null); }, btn: true, link: false, href: '' }
          ]);
        }
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (!vm) return;
          vm.xSeal = false; vm.osOn = false;
          if (!m) return;
          // 回看想起：記憶館裡有的那幾段可以點開，標成「過時了」或「跟這句無關」
          if (vm.xThink && Array.isArray(vm.xtMems) && m.think && m.think.memIds && realSid(m)) {
            var ids = m.think.memIds, marks = m.think.memMark || {};
            vm.xtMems = vm.xtMems.map(function (mm, j) {
              if (typeof ids[mm.t] !== 'string' || !ids[mm.t]) return mm;
              // The displayed list skips empty entries in older imports.
              var raw = m.think.mems || [], index = raw[j] === mm.t ? j : raw.indexOf(mm.t);
              if (index < 0) return mm;
              var mk = MK[marks[mm.t]] ? marks[mm.t] : '';
              return { t: mm.t, plain: false, tap: true, i: index, cls: mk ? 'xz-marked' : '', tagOn: !!mk, tag: MK[mk] || '',
                aria: '想起的記憶：' + mm.t + (mk ? '（已標成' + MK[mk] + '）' : '') + '，點一下標記' };
            });
          }
          if (m.xk === 'seal') {
            var n = (m.seal && m.seal.n) || 0, c = m.seal && m.seal.chap, t = c ? '第 ' + c.no + ' 章' + (c.title ? ' · ' + c.title : '') : '以上已封檔';
            Object.assign(vm, { isSys: false, xSeal: true, xid: String(m.id), xzCls: c ? 'xz-chap' : '', xzIc: c ? IC.chap : IC.seal, xzLabel: t,
              xzSub: (n ? n + ' 則 · ' : '') + (c ? (c.on ? nm + ' 帶著提要' : '提要沒帶') : nm + ' 不再讀取'),
              xzAria: c ? t + '，到這裡' + (n ? '一共 ' + n + ' 則' : '') + '。點一下看提要' : '封檔線：以上' + (n ? ' ' + n + ' 則' : '') + '對話不再送給' + nm + '。點一下可以解除' });
            return;
          }
          if (m.from === 'npc' && m.os && showOs && !m.recalled) {
            var k = String(m.sid || m.id), op = !!osOpen[k];
            Object.assign(vm, { osOn: true, osOpen: op, osOpenA: op ? 'true' : 'false', osText: m.os, osLabel: op ? '心裡的話' : '心裡還有一句',
              osCls: op ? 'xz-open' : '', osAria: op ? '收起' + nm + '心裡的話' : nm + '心裡還有一句沒說出口的話，點一下看' });
            if (!vm.xid) vm.xid = String(m.id);
          }
          if (m.manual && (m.from === 'me' || m.from === 'npc')) {
            vm.xMeta = (vm.xMetaOn && vm.xMeta ? vm.xMeta + ' · ' : '') + '補記';
            vm.xMetaOn = true;
            if (!vm.xMetaCls) vm.xMetaCls = m.from === 'me' ? 'xm-me' : 'xm-npc';
            if (!vm.xid) vm.xid = String(m.id);
          }
        });
      } catch (e) { console.warn('[chat-tidy]', e); }
      return v;
    };

    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xz]');
      if (!b || !root.contains(b) || b.closest('.xm-sheet')) return;
      if (inst.__xops && inst.__xops.multiOn && inst.__xops.multiOn()) return;   // 多選中：點什麼都只是勾選
      var k = b.getAttribute('data-xz'), who = inst.state.who;
      if (k === 'os') {
        e.preventDefault(); e.stopPropagation();
        var id = b.getAttribute('data-xid'), m = null;
        thread(who).forEach(function (x) { if (String(x.id) === String(id)) m = x; });
        if (!m) return;
        var key = String(m.sid || m.id);
        osOpen[key] = !osOpen[key];
        refresh();
      } else if (k === 'seal') {
        e.preventDefault(); e.stopPropagation();
        var lid = b.closest('[data-xmid]').getAttribute('data-xmid'), lm = null;
        thread(who).forEach(function (x) { if (String(x.id) === lid) lm = x; });
        if (lm && lm.seal && lm.seal.chap) chapters('card', who, lm.seal.chap.id); else chapters('plain', who, lm);
      } else if (k === 'mem') {
        e.preventDefault(); e.stopPropagation();
        var tid = b.getAttribute('data-xid'), tm = null;
        thread(who).forEach(function (x) { if (String(x.id) === String(tid)) tm = x; });
        var txt = tm && tm.think && (tm.think.mems || [])[+b.getAttribute('data-i')];
        if (tm && txt) recallSheet(who, tm, txt);
      }
    });

    // ---------- 封檔線、章節（畫面在 chat-chapters.js） ----------
    function sealedAt(who) { var c = convOf(who); return Number(c && c.settings && c.settings.sealAt) || 0; }
    function doSeal(who, m) {
      var sid = realSid(m);
      if (!sid) { flash('這則還在送出中，等一下再試'); return; }
      chapters('choose', who, sid);
    }
    function unseal(who) {
      var conv = convOf(who); if (!conv) return;
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/unseal', { body: {} }).then(function (r) {
        if (r && r.settings) conv.settings = r.settings; else if (conv.settings) delete conv.settings.sealAt;
        flash(sealedAt(who) ? '解開了，退回上一章的線' : '已解除封檔：' + nameOf(who) + ' 又讀得到之前的對話了');
        refresh();
      }, function (er) { flash('沒有解除成功：' + er.message); });
    }
    var chap = null, chapterIntent = 0;
    function chapters(what, who, arg) {
      if (!X() || !convOf(who)) { flash('這段聊天還沒有接上'); return; }
      if (chap) { chap[what](who, arg); return; }
      // A delayed first import must not open an outdated sheet after the
      // user leaves this chat and comes back, even to the same character.
      var intent = ++chapterIntent, menu = X(), turn = menu.roomTurn?.(), id = convOf(who).id;
      function active() {
        return intent === chapterIntent && X() === menu && menu.roomTurn?.() === turn &&
          inst.state.who === who && convOf(who)?.id === id;
      }
      var css = document.querySelector('link[data-xzc]'), style = css ? Promise.resolve() : new Promise(function (done) {
        css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'chat-chapters.css'; css.setAttribute('data-xzc', '');
        css.onload = done; css.onerror = function () { css.remove(); done(); }; setTimeout(done, 2500); document.head.appendChild(css);
      });
      Promise.all([W.loadScript('chat-chapters.js'), style]).then(function () {
        if (!active()) return;
        if (!window.WarmthChapters) { var t = document.querySelector('script[data-wos-src="chat-chapters.js"]'); if (t) t.remove(); throw new Error('沒有載入成功，再試一次'); }
        chap = chap || window.WarmthChapters.mount(inst, { X: X, convOf: convOf, nameOf: nameOf, flash: flash, refresh: refresh, esc: esc, jump: jump, unseal: unseal });
        chap[what](who, arg);
      }).catch(function (er) { if (active()) flash('沒有打開：' + (er && er.message || '再試一次')); });
    }
    inst.__chapters = function (who) { chapters('list', who); };

    // ---------- 補記一則 ----------
    function localInput(ts) { var d = new Date(ts); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    function openInsert(who, after) {
      var x = X(), conv = convOf(who), ch = chOf(who);
      if (!x || !conv || !ch) { flash('這段聊天還沒有接上'); return; }
      var afterSid = realSid(after);
      if (after && !afterSid) { flash('這則還在送出中，等一下再試'); return; }
      var draft = { as: 'npc', mode: after ? 'after' : 'now' }, nm = ch.name || 'TA';
      var peek = after ? String(x.textOf(after) || '［訊息］').replace(/\s+/g, ' ').slice(0, 36) : '';
      var html = '<div class="xm-peek"><b>補記一則</b><p>把沒留在這裡的話補上：在別處說的、不小心刪掉的、想讓故事接得上的。補上去不會讓 ' + esc(nm) + ' 馬上回覆。</p></div>' +
        '<div class="xm-sec">誰說的</div><div class="xm-chips" role="group" aria-label="誰說的">' +
          '<button type="button" class="xm-chip" data-xm="as" data-v="npc" aria-pressed="true">' + esc(nm) + '</button>' +
          '<button type="button" class="xm-chip" data-xm="as" data-v="me" aria-pressed="false">我</button></div>' +
        '<textarea class="xm-ta xz-ta" data-in="t" rows="3" maxlength="4000" placeholder="那時候說了什麼"></textarea>' +
        '<div class="xm-sec">放在哪裡' + (after ? '<em>接在「' + esc(peek) + '」後面</em>' : '') + '</div>' +
        (after ? '' : '<div class="xm-chips" role="group" aria-label="放在哪裡"><button type="button" class="xm-chip" data-xm="when" data-v="now" aria-pressed="true">最後面</button><button type="button" class="xm-chip" data-xm="when" data-v="at" aria-pressed="false">選一個時間</button></div>' +
          '<label class="xm-fld xz-when" hidden><span>那是什麼時候說的</span><input type="datetime-local" data-in="at" max="' + localInput(Date.now()) + '" value="' + localInput(Date.now() - 3600000) + '"></label>') +
        '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="ok">補上</button></div>';
      var busy = false;
      var el = x.openSheet(html, '補記一則', function (k, b) {
        if (k === 'as' || k === 'when') {
          el.querySelectorAll('[data-xm="' + k + '"]').forEach(function (c) { c.setAttribute('aria-pressed', String(c === b)); });
          if (k === 'as') draft.as = b.getAttribute('data-v');
          else { draft.mode = b.getAttribute('data-v'); var f = el.querySelector('.xz-when'); if (f) f.hidden = draft.mode !== 'at'; }
          return;
        }
        if (k !== 'ok' || busy) return;
        var text = String(el.querySelector('[data-in="t"]').value || '').trim();
        if (!text) { flash('寫點什麼再補上'); el.querySelector('[data-in="t"]').focus(); return; }
        var body = { as: draft.as === 'me' ? 'user' : ch.id, text: text };
        if (after) body.afterId = afterSid;
        else if (draft.mode === 'at') {
          var at = new Date(el.querySelector('[data-in="at"]').value).getTime();
          if (!at || isNaN(at)) { flash('選一個時間'); return; }
          if (at > Date.now()) { flash('不能補到還沒發生的時間'); return; }
          body.at = at;
        }
        busy = true;
        W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/insert', { body: body }).then(function (r) {
          x.closeSheet();
          flash('補上了');
          if (r && r.message) jump(who, r.message.id, true);
        }, function (er) { busy = false; flash('沒有補上：' + er.message); });
      });
      setTimeout(function () { var ta = el.querySelector('[data-in="t"]'); if (ta) try { ta.focus(); } catch (e) { /* 略過 */ } }, 140);
    }

    // ---------- 聊天日曆 ----------
    function openCalendar(who) {
      var x = X(), conv = convOf(who);
      if (!x || !conv) { flash('這段聊天還沒有接上'); return; }
      var el = x.openSheet('<div class="xm-peek"><b>聊天日曆</b><p>和 ' + esc(nameOf(who)) + ' 聊過的每一天。顏色越深聊得越多，點一天回到那天。</p></div><div class="xz-cal"><p class="xm-wait">讀取中…</p></div>', '聊天日曆', function (k, b) {
        if (k === 'mon') { cur = shift(cur, +b.getAttribute('data-d')); paint(); return; }
        if (k === 'day') {
          var sid = b.getAttribute('data-sid'); if (!sid) return;
          x.closeSheet(); jump(who, sid);
        }
      });
      var days = {}, list = [], cur = null, max = 1, first = null, today = new Date();
      function shift(c, d) { var n = new Date(c.y, c.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; }
      function level(n) { if (!n) return 0; var r = n / max; return r > .66 ? 4 : r > .36 ? 3 : r > .14 ? 2 : 1; }
      function streak() {   // 最長連續聊了幾天
        var best = 0, run = 0, prev = 0;
        list.forEach(function (d) { var t = Date.UTC(+d.day.slice(0, 4), +d.day.slice(5, 7) - 1, +d.day.slice(8, 10)); run = prev && t - prev === 864e5 ? run + 1 : 1; prev = t; if (run > best) best = run; });
        return best;
      }
      function paint() {
        var box = el.querySelector('.xz-cal'); if (!box) return;
        if (!list.length) { box.innerHTML = '<p class="xm-wait">還沒有聊天紀錄。聊過之後，這裡會一天一天亮起來。</p>'; return; }
        var y = cur.y, m = cur.m, lead = new Date(y, m, 1).getDay(), n = new Date(y, m + 1, 0).getDate(), cells = '', monN = 0, monDays = 0;
        for (var i = 0; i < lead; i++) cells += '<i class="xz-c xz-pad" aria-hidden="true"></i>';
        for (var d = 1; d <= n; d++) {
          var key = y + '-' + pad(m + 1) + '-' + pad(d), it = days[key], lv = level(it && it.n), isToday = key === ymd(today);
          if (it) { monN += it.n; monDays++; }
          cells += it
            ? '<button type="button" class="xz-c xz-l' + lv + (isToday ? ' xz-today' : '') + '" data-xm="day" data-sid="' + esc(it.id) + '" aria-label="' + (m + 1) + ' 月 ' + d + ' 日，聊了 ' + it.n + ' 則，點一下回到那天"><b>' + d + '</b><small>' + (it.n > 999 ? '999+' : it.n) + '</small></button>'
            : '<span class="xz-c' + (isToday ? ' xz-today' : '') + '" aria-label="' + (m + 1) + ' 月 ' + d + ' 日，沒有聊天"><b>' + d + '</b></span>';
        }
        var canPrev = first && (y > first.y || (y === first.y && m > first.m)), canNext = y < today.getFullYear() || (y === today.getFullYear() && m < today.getMonth());
        var total = list.reduce(function (a, c) { return a + c.n; }, 0);
        box.innerHTML =
          '<div class="xz-hd"><button type="button" class="xz-nav" data-xm="mon" data-d="-1" aria-label="上個月"' + (canPrev ? '' : ' disabled') + '>‹</button>' +
            '<div class="xz-mon" aria-live="polite"><b>' + y + ' 年 ' + (m + 1) + ' 月</b><small>' + (monDays ? '聊了 ' + monDays + ' 天 · ' + monN + ' 則' : '這個月沒有聊天') + '</small></div>' +
            '<button type="button" class="xz-nav" data-xm="mon" data-d="1" aria-label="下個月"' + (canNext ? '' : ' disabled') + '>›</button></div>' +
          '<div class="xz-wd" aria-hidden="true">' + WD.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div>' +
          '<div class="xz-grid">' + cells + '</div>' +
          '<div class="xz-ft"><span>一共 ' + list.length + ' 天 · ' + total + ' 則 · 最長連續 ' + streak() + ' 天</span><span class="xz-lg" aria-hidden="true">少<i class="xz-l1"></i><i class="xz-l2"></i><i class="xz-l3"></i><i class="xz-l4"></i>多</span></div>';
      }
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/days?tz=' + new Date().getTimezoneOffset()).then(function (r) {
        list = (r && Array.isArray(r.days) ? r.days : []).filter(function (d) { return d && d.day && d.n > 0; });
        list.forEach(function (d) { days[d.day] = d; });
        // 顏色的深淺照「聊得多的那幾天」定，一兩天爆量不會讓其他天全部變成最淺
        var ns = list.map(function (d) { return d.n; }).sort(function (a, b) { return a - b; });
        max = Math.max(1, ns[Math.ceil((ns.length - 1) * .9)] || 1);
        if (list.length) { var f = list[0].day, l = list[list.length - 1].day; first = { y: +f.slice(0, 4), m: +f.slice(5, 7) - 1 }; cur = { y: +l.slice(0, 4), m: +l.slice(5, 7) - 1 }; }
        paint();
      }, function (er) { var box = el.querySelector('.xz-cal'); if (box) box.innerHTML = '<p class="xm-wait">日曆讀不出來：' + esc(er.message) + '</p>'; });
    }
    // ---------- 多選 → 生成記憶（多選列的「生成記憶」；chat-ops.js 呼叫） ----------
    var KN = [['event', '發生的事'], ['fact', '關於你'], ['preference', '喜好'], ['promise', '約定']];
    // 一次最多整理 60 則（後端的上限）；選得更多就照順序分成好幾批，每批各請 AI 整理一次，草稿放在同一張面板一起看、一起存
    function memorize(who, ms) {
      var x = X(), conv = convOf(who);
      if (!x || !conv) { flash('這段聊天還沒有接上'); return; }
      var ids = (ms || []).map(realSid).filter(Boolean);
      if (!ids.length) { flash('先選幾則已經送出的訊息'); return; }
      var nm = nameOf(who), draft = null, busy = false, url = '/api/conversations/' + encodeURIComponent(conv.id) + '/memorize', packs = [];
      for (var p0 = 0; p0 < ids.length; p0 += 60) packs.push({ ids: ids.slice(p0, p0 + 60), from: p0 + 1, to: Math.min(ids.length, p0 + 60), id: null, ai: false, err: '', done: 0 });
      var many = packs.length > 1, saved = 0, refused = 0;
      var el = x.openSheet('<div class="xm-peek"><b>生成記憶</b><p>把選的 ' + ids.length + ' 則整理成 ' + esc(nm) + ' 的長期記憶。' + (many ? '一次最多整理 60 則，所以分成 ' + packs.length + ' 批，會請 AI 整理 ' + packs.length + ' 次。' : '') + '先給你看草稿，改好再存。</p></div><div class="xz-memo"><p class="xm-wait">整理中…</p></div>', '生成記憶', function (k, b) {
        if (k === 'again') { var pk = packs[+b.getAttribute('data-p')]; if (pk && pk.err && !busy) { sync(); pk.err = ''; paint(true); load(pk).then(function () { if (el.isConnected) { sync(); paint(); } }); } return; }
        if (!draft || busy) return;
        var i = +b.getAttribute('data-i');
        if (k === 'kind') { draft[i].kind = b.getAttribute('data-v'); b.parentNode.querySelectorAll('[data-xm="kind"]').forEach(function (c) { c.setAttribute('aria-pressed', String(c === b)); }); return; }
        if (k === 'drop') { sync(); draft.splice(i, 1); paint(); return; }
        if (k !== 'ok') return;
        sync();
        if (!draft.some(function (d) { return String(d.content || '').trim(); })) { flash('寫點什麼再存'); return; }
        busy = true; b.disabled = true;
        // 一批一批存：存好的就從草稿拿掉，中途失敗時剩下的還在面板上，可以直接再按一次
        packs.reduce(function (job, pk) {
          return job.then(function () {
            var items = draft.filter(function (d) { return d.pack === pk && String(d.content || '').trim(); }).map(function (d) {
              // 內容改過，AI 取的標題可能就不對了，不帶
              return { content: d.content, kind: d.kind, importance: d.importance, title: d.content === d.from ? d.title || '' : '', keys: d.keys || [] };
            });
            if (!items.length) return;
            return W.api(url, { body: { save: true, ids: pk.ids, items: items, draftId: pk.id } }).then(function (r) {
              saved += r && r.saved ? r.saved.length : 0; refused += r && r.refused ? r.refused.length : 0;
              draft = draft.filter(function (d) { return d.pack !== pk; }); pk.done = 1;
            });
          });
        }, Promise.resolve()).then(function () {
          x.closeSheet();
          flash(saved ? '記下了 ' + saved + ' 條，記憶館裡看得到' + (refused ? '（' + refused + ' 條沒記：' + nm + ' 的長期記憶關著，或內容不適合記）' : '') : '沒有記下來：' + nm + ' 的長期記憶關著，或內容不適合記');
        }, function (er) { busy = false; b.disabled = false; if (el.isConnected && many) paint(); flash((saved ? '前面 ' + saved + ' 條記下了，剩下的沒有存成功：' : '沒有存成功：') + er.message); });
      });
      function sync() { el.querySelectorAll('.xz-memo textarea').forEach(function (t) { var d = draft && draft[+t.getAttribute('data-i')]; if (d) d.content = t.value; }); }
      function row(d) {
        var i = draft.indexOf(d);
        return '<div class="xz-mi"><textarea class="xm-ta" data-i="' + i + '" rows="3" maxlength="300" aria-label="第 ' + (i + 1) + ' 條記憶">' + esc(d.content) + '</textarea>' +
          '<div class="xz-mk"><div class="xm-chips" role="group" aria-label="這是哪一種記憶">' + KN.map(function (kn) { return '<button type="button" class="xm-chip" data-xm="kind" data-i="' + i + '" data-v="' + kn[0] + '" aria-pressed="' + (d.kind === kn[0]) + '">' + kn[1] + '</button>'; }).join('') + '</div>' +
          '<button type="button" class="xz-mx" data-xm="drop" data-i="' + i + '" aria-label="不要這一條">' + x.ico('M6 6l12 12M18 6 6 18') + '</button></div></div>';
      }
      function paint(wait) {
        var box = el.querySelector('.xz-memo'); if (!box || !draft) return;
        var left = packs.filter(function (p) { return !p.done; }), noAi = left.filter(function (p) { return !p.err && !p.ai; }).length;
        box.innerHTML = (many ? left.map(function (p) {
          var mine = draft.filter(function (d) { return d.pack === p; });
          return '<p class="xz-mp">第 ' + p.from + '–' + p.to + ' 則' + (p.err ? '' : mine.length ? '' : '：' + (p.id ? '草稿都拿掉了' : '整理中…')) + '</p>' + (p.err ? '<div class="xz-me"><span>這一批整理不出來：' + esc(p.err) + '</span><button type="button" class="xm-btn" data-xm="again" data-p="' + packs.indexOf(p) + '">再試一次</button></div>' : mine.map(row).join(''));
        }).join('') : draft.length ? draft.map(row).join('') : '<p class="xm-wait">草稿都拿掉了。</p>') +
          '<p class="xm-note">' + (noAi ? (many && noAi < left.length ? '有 ' + noAi + ' 批' : '這次') + '沒有用到 AI（沒接上或沒回應），先放原話，你可以自己改短。' : 'AI 整理的草稿，可能有出入，存之前看一下。') + '</p>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">不存</button><button type="button" class="xm-btn p" data-xm="ok"' + (draft.length && !wait ? '' : ' disabled') + '>記下來' + (draft.length > 1 ? '（' + draft.length + ' 條）' : '') + '</button></div>';
      }
      function load(pk) {
        return W.api(url, { body: { ids: pk.ids } }).then(function (r) {
          pk.id = r && r.draftId; pk.ai = !!(r && r.ai);
          var add = (r && Array.isArray(r.draft) ? r.draft : []).map(function (d) { return { pack: pk, content: String(d.content || ''), kind: d.kind || 'event', importance: d.importance || 3, title: d.title || '', keys: Array.isArray(d.keys) ? d.keys : [], from: String(d.content || '') }; });
          draft = (draft || []).concat(add);
        }, function (er) { pk.err = er.message || '連線失敗'; });
      }
      packs.reduce(function (job, pk, i) {
        return job.then(function () {
          if (!el.isConnected) return;   // 面板關掉了：後面的批次不再送
          if (many) { var w = el.querySelector('.xz-memo .xm-wait'); if (w) w.textContent = '整理中…第 ' + (i + 1) + ' 批，一共 ' + packs.length + ' 批'; }
          return load(pk);
        });
      }, Promise.resolve()).then(function () {
        if (!el.isConnected) return;
        var bad = packs.filter(function (p) { return p.err; });
        if (bad.length === packs.length && !many) { var box = el.querySelector('.xz-memo'); if (box) box.innerHTML = '<p class="xm-wait">整理不出來：' + esc(bad[0].err) + '</p><div class="xm-row"><button type="button" class="xm-btn" data-xm="close">關閉</button></div>'; return; }
        draft = draft || []; paint();
      });
    }
    inst.__xzMemorize = memorize;

    // ---------- 回看想起：這段記憶過時了／跟這句無關 ----------
    function recallSheet(who, m, text) {
      var x = X(), sid = realSid(m);
      if (!x || !sid) return;
      var nm = nameOf(who), mk = (m.think.memMark || {})[text] || '', why = String((m.think.memWhy || {})[text] || ''), busy = false;
      var turn = x.roomTurn?.(), memoryId = m.think.memIds?.[text];
      function here() {
        return sheet?.isConnected && sheet.classList.contains('in') && turn === x.roomTurn?.() &&
          inst.state.who === who && W.isCurrentProfile?.() !== false;
      }
      function saving(on) {
        busy = on;
        sheet.setAttribute('aria-busy', String(on));
        sheet.querySelectorAll('[data-xm="stale"],[data-xm="miss"],[data-xm="undo"]').forEach(b => { b.disabled = on; });
      }
      var send = function (verdict, done) {
        if (busy || !here()) return;
        saving(true);
        W.api('/api/messages/' + encodeURIComponent(sid) + '/mem-mark', {
          body: { text, verdict, previous: mk, memoryId }
        }).then(function (r) {
          // The receipt may arrive after closing this sheet or opening a
          // different conversation. Its message_update already owns the data.
          if (!here()) return;
          const current = thread(who).find(item => realSid(item) === sid);
          if (current?.think?.memIds?.[text] === memoryId && r?.memoryId === memoryId) {
            var mm = Object.assign(Object.create(null), current.think.memMark);
            if (r.mark) mm[text] = r.mark; else delete mm[text];
            current.think.memMark = mm;
          }
          x.closeSheet(); refresh(); flash(done);
        }, function (er) { if (here()) { saving(false); flash('沒有標成功：' + er.message); } });
      };
      var row = function (k, t, sub, bad) {
        return '<button type="button" class="xz-rc' + (bad ? ' bad' : '') + '" data-xm="' + k + '"><b>' + t + '</b><span>' + sub + '</span></button>';
      };
      var sheet = x.openSheet('<div class="xm-peek"><b>' + esc(nm) + ' 想起的這一段</b><p class="xz-rq">' + esc(text) + '</p>' + (why ? '<p class="xz-rw">為什麼想起：' + esc(why) + '</p>' : '') + '</div>' +
        (mk ? '<p class="xm-note xz-rn">已經標成「' + MK[mk] + '」：' + (mk === 'stale' ? '這條記憶收回了，' + esc(nm) + ' 不會再提。' : '這條記憶留著，七天內 ' + esc(nm) + ' 先不主動想起。') + '</p>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">關閉</button><button type="button" class="xm-btn p" data-xm="undo">復原</button></div>'
          : '<div class="xz-rcs">' +
            row('stale', '過時了', '事情已經變了。收回這條記憶，' + esc(nm) + ' 不會再提；記憶館裡拿得回來', true) +
            row('miss', '跟這句無關', '記憶沒錯，只是這次不該想起。留著，七天內先不主動想起', false) +
            '</div><div class="xm-row"><button type="button" class="xm-btn" data-xm="hall">打開記憶館</button><button type="button" class="xm-btn" data-xm="close" data-first>沒事</button></div>'),
        '回看想起', function (k) {
          if (k === 'stale') send('stale', '標成過時了：' + nm + ' 不會再提這件事');
          else if (k === 'miss') send('miss', '知道了：這條記憶留著，七天內先不主動想起');
          else if (k === 'undo') send('undo', '復原了');
          else if (k === 'hall') { x.closeSheet(); if (inst.__openMemory) inst.__openMemory(who); else flash('在聊天室往右滑，可以走進記憶館'); }
        });
    }
    inst.__chatCalendar = openCalendar;
    inst.__chatInsert = openInsert;

    // ---------- 圖片記進記憶（image-memory.js；相簿、記憶館用同一張小卡） ----------
    function picOf(m) { var u = m && !m.vid ? String(m.picSrv || m.pic || '') : ''; return /^\/uploads\/[\w.-]+$/.test(u) ? u : ''; }
    function rememberPic(who, m) {
      var x = X(), L = live(), ch = L && L.charOf && L.charOf[who], alb = m.alb || {}; if (x) x.closeSheet();
      (window.WarmthImageMemory ? Promise.resolve() : W.loadScript('image-memory.js')).then(function () {
        if (!window.WarmthImageMemory) { var t = document.querySelector('script[data-wos-src="image-memory.js"]'); if (t) t.remove(); throw new Error('沒有載入成功，再試一次'); }
        return window.WarmthImageMemory.open({ image: picOf(m), characterId: ch ? ch.id : '', name: alb.name || '', content: m.text || m.picCap || '' });
      }).then(function (r) { if (r) flash(r.characterName + ' 記住這張了'); }, function (er) { flash('沒有記成功：' + (er && er.message || '再試一次')); });
    }

    // ---------- 長按選單多出來的幾格（chat-menu.js 的 inst.__xmExt） ----------
    inst.__xmExt = (inst.__xmExt || []).concat([
      { key: 'seal', icon: IC.seal, label: function (c) { return c.sid && convOf(c.who) ? (sealedAt(c.who) ? '封檔線移到這' : '封檔到這裡') : ''; }, run: function (c) { doSeal(c.who, c.m); } },
      { key: 'ins', icon: IC.add, label: function (c) { return c.sid && convOf(c.who) ? '後面補一則' : ''; }, run: function (c) { var x = X(); if (x) x.closeSheet(); openInsert(c.who, c.m); } },
      { key: 'imgmem', icon: IC.pic, label: function (c) { return picOf(c.m) && convOf(c.who) ? '圖片記進記憶' : ''; }, run: function (c) { rememberPic(c.who, c.m); } }
    ]);
  });
})();
