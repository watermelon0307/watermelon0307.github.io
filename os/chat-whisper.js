/* 聊天室：悄悄話（WARMTH OS · 一對一聊天，2026-12-12）
   ＋ 面板裡的「悄悄話」：寫一句只有 TA 看得到的話（心裡話、提示、這次的小要求），跟你下一則訊息（文字或語音）一起送出。
   - 預設只影響 TA 回這一則的那一次：之後的對話紀錄、整理記憶、想起記憶都不會用到（後端 index.app.js 的 ywWhisperNote：
     那一次的請求在最後面多接一則「（只有你看得到的悄悄話：…）」，前面的內容一個字都不變，提示快取照樣命中）。
   - 你那則泡泡下方有一條折起來的「悄悄話」，點一下展開看寫了什麼；只有你看得到。
   - 開頭的小眼鏡＝「留住」：打開後這句悄悄話會留在之後的對話裡、也會參與想起記憶；再點一次關掉（POST /api/messages/:id/flag { whKeep }）。
   - 編輯有悄悄話的訊息時，可以一起改悄悄話（chat-menu.js 的編輯視窗）。
   送出時 adapters.js（文字）、chat-plus.js（語音）呼叫 inst.__whTake(who) 拿走寫好的那句。模板欄位在 Main.dc.html 的 m.whOn 區塊。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xwhChat) return;
  window.__xwhChat = true;
  var ICON = 'M2.8 14.2a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M14 14.2a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M10 13.6c1.2-.9 2.8-.9 4 0M3.3 12.6 5.2 7.4M20.7 12.6 18.8 7.4';
  var MAX = 300;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xwh) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xwh = true;

    var pend = {}, open = {}, busy = {}, barOpen = false;
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function nameOf(who) { var c = chOf(who); return (c && c.name) || 'TA'; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function keyOf(m) { return String(m.sid || m.id); }
    function tidy(t) { return String(t || '').replace(/\s+/g, ' ').trim().slice(0, MAX); }
    function svg(d, w) { return '<svg aria-hidden="true" width="' + (w || 16) + '" height="' + (w || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg>'; }

    // 送出的時候拿走（文字：adapters.js；語音：chat-plus.js）
    inst.__whTake = function (who) {
      var t = tidy(pend[who]);
      delete pend[who];
      if (who === inst.state.who) { barOpen = false; paintBar(); }
      return t;
    };

    // ---------- 寫悄悄話的那一條（輸入框上方） ----------
    var bar = null, inp = null;
    function ensureBar() {
      if (bar) return bar;
      bar = document.createElement('div');
      bar.className = 'xwh-bar';
      bar.innerHTML = '<span class="xwh-bic" aria-hidden="true">' + svg(ICON, 18) + '</span>' +
        '<label class="xwh-bl"><span class="xwh-bt">悄悄話 · 只有 TA 看得到，跟下一則一起送出</span>' +
        '<input type="text" class="xwh-in" maxlength="' + MAX + '" autocomplete="off" enterkeyhint="done" placeholder="例如：其實我今天有點難過，別問太多"></label>' +
        '<button type="button" class="xwh-x" aria-label="不送悄悄話了">' + svg('M6 6l12 12M18 6 6 18', 16) + '</button>';
      inp = bar.querySelector('.xwh-in');
      inp.addEventListener('input', function () { pend[inst.state.who] = inp.value.slice(0, MAX); });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault();
          var d = document.getElementById('draft'); if (d) try { d.focus(); } catch (x) { /* 略過 */ }
          if (e.key === 'Escape' && !tidy(inp.value)) { delete pend[inst.state.who]; barOpen = false; paintBar(); }
        }
      });
      bar.querySelector('.xwh-x').addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        delete pend[inst.state.who]; barOpen = false; inp.value = ''; paintBar();
        flash('悄悄話拿掉了');
      });
      return bar;
    }
    function paintBar() {
      var who = inst.state.who, foot = root.querySelector('.cr-foot');
      var show = !!(foot && inst.state.view === 'chat' && convOf(who) && (barOpen || tidy(pend[who])));
      root.classList.toggle('xwh-on', show);
      if (!show) { if (bar) bar.classList.remove('on'); return; }
      ensureBar();
      if (bar.parentNode !== foot) foot.appendChild(bar);
      if (document.activeElement !== inp) inp.value = pend[who] || '';
      inp.setAttribute('aria-label', '寫給 ' + nameOf(who) + ' 的悄悄話（只有 TA 看得到，跟下一則訊息一起送出）');
      requestAnimationFrame(function () { bar.classList.add('on'); });
    }
    function openBar(who) {
      try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ }
      if (!convOf(who)) { flash('這段聊天還沒有接上'); return; }
      barOpen = true; paintBar();
      setTimeout(function () { if (inp) try { inp.focus(); } catch (e) { /* 略過 */ } }, 80);
    }

    // ---------- ＋ 面板的一格、泡泡下方的那一條 ----------
    var orig = inst.renderVals, lastWho = null;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who;
        if (v && Array.isArray(v.tools) && convOf(who) && !v.tools.some(function (o) { return o && o.__wh; })) {
          var item = { __wh: true, n: '悄悄話', icon: ICON, bg: 'rgba(196,170,255,.18)', ic: '#B9A4FF', run: function () { openBar(who); }, btn: true, link: false, href: '' };
          v.tools = v.tools.slice();
          v.tools.push(item);
        }
        var list = thread(who);
        if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
          var m = list[i];
          if (!vm) return;
          if (!m || m.from !== 'me' || !m.wh || !m.wh.t || m.recalled) { vm.whOn = false; return; }
          var k = keyOf(m), op = !!open[k], keep = !!m.wh.keep;
          Object.assign(vm, {
            whOn: true, whOpen: op, whOpenA: op ? 'true' : 'false', whText: m.wh.t,
            whLabel: op ? '悄悄話：' : '悄悄話' + (keep ? ' · 留住了' : ''),
            whCls: (keep ? 'xwh-keepon' : '') + (op ? ' xwh-open' : '') + (busy[k] ? ' xwh-busy' : ''),
            whKeepA: keep ? 'true' : 'false',
            whKeepAria: keep ? '留住中：這句悄悄話會參與之後的對話和想起記憶。點一下取消留住' : '留住這句悄悄話：之後的對話和想起記憶也會用到',
            whAria: (op ? '收起悄悄話' : '展開悄悄話（只有你看得到）') + (keep ? '，已留住' : '')
          });
        });
        if (who !== lastWho) { lastWho = who; barOpen = false; }
      } catch (e) { console.warn('[chat-whisper]', e); }
      requestAnimationFrame(paintBar);
      return v;
    };

    function patch(who, m, wh) {
      var th = Object.assign({}, inst.state.threads);
      th[who] = (th[who] || []).map(function (x) { return x === m || (m.sid && x.sid === m.sid) ? Object.assign({}, x, { wh: wh }) : x; });
      inst.setState({ threads: th });
    }
    function toggleKeep(who, m) {
      var k = keyOf(m);
      if (busy[k]) return;
      if (!m.sid || !/^m_/.test(String(m.sid))) { flash('這則還在送出中，等一下再試'); return; }
      var on = !m.wh.keep;
      busy[k] = 1; patch(who, m, { t: m.wh.t, keep: on });
      W.api('/api/messages/' + encodeURIComponent(m.sid) + '/flag', { body: { whKeep: on } }).then(function () {
        delete busy[k]; refresh();
        flash(on ? '會參與想起記憶' : '不留了：這句只影響了 TA 當時那一次的回覆');
      }, function (e) {
        delete busy[k];
        var cur = null; thread(who).forEach(function (x) { if (x.sid === m.sid) cur = x; });
        if (cur) patch(who, cur, { t: m.wh.t, keep: !on });
        flash('沒有改成功：' + (e && e.message ? e.message : '連線失敗'));
      });
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xwh]');
      if (!b || !root.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      var who = inst.state.who, id = b.getAttribute('data-xid'), m = null;
      thread(who).forEach(function (x) { if (String(x.id) === String(id)) m = x; });
      if (!m || !m.wh) return;
      if (b.getAttribute('data-xwh') === 'fold') { open[keyOf(m)] = !open[keyOf(m)]; refresh(); return; }
      if (b.getAttribute('data-xwh') === 'keep') toggleKeep(who, m);
    }, true);
    try { inst.setState({}); } catch (e) { /* 略過 */ }
  });
})();
