/* 聊天裡的三個裡層：TA 的一天、人格調配、病嬌模式（WARMTH OS · 私聊）
   2026-12-23 起這三個不再是主畫面上的 App，跟著每一位角色住在聊天裡：
   - 入口兩處、同一組三張：＋ 面板最上面，和角色資料卡的好感度下面（Main.dc.html 的 .ci-slot，內容由這裡畫）
   - 點了就在聊天上面疊一層（bridge.js 的 openNested，網址帶 #c=<角色 id>）；返回、或從左邊緣往右滑，就回到原本的聊天
   - 從別處進來（主畫面「TA 的近況」、舊的連結）：外殼 nav() 記在 sessionStorage「warmth.chat.inner」，這裡接手開那位的聊天再疊上去
   三張各畫自己的現況，只讀，不叫模型、不寫資料：
   - TA 的一天：24 小時錶面，GET /api/characters/:id/schedule?peek=1（今天還沒排就說還沒排，不替 TA 排）
   - 人格調配：TA 現在用的那一瓶（外殼的 YWPersona＋persona-bottles.js）；沒調過＝空瓶
   - 病嬌模式：黑信封與封蠟（外殼的 YWShadow）；沒開始過＝封著，開始之後封蠟上是第幾階段 */
(function () {
  'use strict';
  var W = window.WOS;
  var H = document.documentElement;
  if (!W || !W.adapt) return;
  var KEY = 'warmth.chat.inner', TTL = 60000, PAGES = { Schedule: 'TA 的一天', Persona: '人格調配', Shadow: '病嬌模式' };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var f1 = function (n) { return Math.round(n * 10) / 10; };
  function mins(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; }
  function shared(name) { try { return (window.top && window.top[name]) || window[name] || null; } catch (e) { return window[name] || null; } }

  // ---------- 錶面：午夜在上、正午在下，一段一段照今天的行程 ----------
  function at(min, r) { var a = (min / 1440) * Math.PI * 2 - Math.PI / 2; return f1(60 + r * Math.cos(a)) + ' ' + f1(60 + r * Math.sin(a)); }
  function arc(from, to, r) { var len = (to - from + 1440) % 1440 || 1440, pad = len > 30 ? 8 : 0; return 'M' + at(from + pad, r) + 'A' + r + ' ' + r + ' 0 ' + (len - pad * 2 > 720 ? 1 : 0) + ' 1 ' + at(from + len - pad, r); }
  function dial(rows, now) {
    var L = rows || [], h = '<circle class="tr" cx="60" cy="60" r="46"/>', cur = slotAt(L, now);
    L.forEach(function (r, i) {
      if (L.length < 2) return;
      h += '<path class="' + (/睡/.test(r.activity) ? 'sl' : r.busy ? 'bz' : 'fr') + (r === cur ? ' on' : '') + '" d="' + arc(r.m, L[(i + 1) % L.length].m, 46) + '"/>';
    });
    // 午夜一彎月、正午一輪日：不用寫字也看得出是 24 小時
    h += '<path class="mk" d="M62.6 26.2a4.6 4.6 0 1 0 0 8.8 5.3 5.3 0 0 1 0-8.8z"/><circle class="mk" cx="60" cy="89.5" r="3.1"/>';
    if (now != null) { var p = at(now, 46).split(' '); h += '<circle class="nw" cx="' + p[0] + '" cy="' + p[1] + '" r="6"/>'; }
    return '<svg class="ci-dial" viewBox="0 0 120 120" aria-hidden="true">' + h + '</svg><i class="ci-clk">' + (now == null ? '--:--' : p2(Math.floor(now / 60)) + ':' + p2(now % 60)) + '</i>';
  }
  function slotAt(rows, now) {
    if (now == null || !rows || !rows.length) return null;
    var cur = null; rows.forEach(function (r) { if (r.m <= now) cur = r; });
    return cur || rows[rows.length - 1];   // 還沒到第一段：接著昨晚的最後一段
  }

  // ---------- 封蠟：手壓出來的不規則圓 ----------
  var WAX = (function () {
    var pts = [], n = 40, d = '';
    for (var i = 0; i < n; i++) { var a = (i / n) * Math.PI * 2, r = 21 + 1.5 * Math.sin(3 * a + 0.6) + 1.1 * Math.sin(5 * a + 2) + 0.6 * Math.sin(9 * a); pts.push([26 + r * Math.cos(a), 26 + r * Math.sin(a)]); }
    pts.forEach(function (p, j) { var q = pts[(j + 1) % n], mx = f1((p[0] + q[0]) / 2), my = f1((p[1] + q[1]) / 2); d += j ? 'Q' + f1(p[0]) + ' ' + f1(p[1]) + ' ' + mx + ' ' + my : 'M' + mx + ' ' + my; });
    return d + 'Q' + f1(pts[0][0]) + ' ' + f1(pts[0][1]) + ' ' + d.slice(1).split('Q')[0] + 'Z';
  })();
  function seal(id, roman) {
    return '<svg class="ci-seal" viewBox="0 0 52 52" aria-hidden="true"><defs><radialGradient id="' + id + '" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#E14A7B"/><stop offset=".55" stop-color="#B31F52"/><stop offset="1" stop-color="#7A1238"/></radialGradient></defs>' +
      '<path d="' + WAX + '" fill="url(#' + id + ')"/><circle cx="26" cy="26" r="14.5" fill="none" stroke="#6E0F31" stroke-opacity=".55" stroke-width="1.6"/><path d="M12.6 21.5A14.5 14.5 0 0 1 24 11.7" fill="none" stroke="#FFD3E1" stroke-opacity=".55" stroke-width="1.4" stroke-linecap="round"/>' +
      (roman ? '<text x="26" y="31.3" text-anchor="middle">' + roman + '</text>'
        : '<path d="M26 34.6c-6-4.2-8.4-7-8.4-10.2a4.3 4.3 0 0 1 8.4-1.5 4.3 4.3 0 0 1 8.4 1.5c0 3.2-2.4 6-8.4 10.2z" fill="#5E0C29" fill-opacity=".62"/><path d="M18.9 23.4a3 3 0 0 1 2.7-2.4" fill="none" stroke="#FFC4D6" stroke-opacity=".7" stroke-width="1.1" stroke-linecap="round"/>') + '</svg>';
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__inner) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__inner = true;
    var days = {}, queued = 0, tickT = 0, uid = 0, bottles = null, seq = 0;
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(), c = L && L.charOf ? L.charOf[who] : null; return c && c.id && c.kind !== 'npc' ? c : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function shown() { return inst.state.view === 'chat' && (inst.state.sheet === 'more' || inst.state.prof); }

    // ---------- 今天的行程（只看，不排） ----------
    function readDay(ch) {
      var c = days[ch.id];
      if (c && (c.busy || Date.now() - c.at < TTL)) return;
      days[ch.id] = Object.assign({ st: 'loading' }, c, { busy: true, at: Date.now() });
      W.api('/api/characters/' + encodeURIComponent(ch.id) + '/schedule?peek=1').then(function (v) {
        var rows = (Array.isArray(v && v.today) ? v.today : []).map(function (r) { return { m: mins(r && r.time), activity: String((r && r.activity) || '').slice(0, 40), busy: !!(r && r.busy) }; })
          .filter(function (r) { return r.m != null && r.activity; }).sort(function (a, b) { return a.m - b.m; });
        days[ch.id] = { busy: false, at: Date.now(), clock: mins(v && v.clock), rows: rows, st: v && v.locked ? 'locked' : rows.length ? 'ok' : v && v.unreadable && v.unreadable.today ? 'bad' : 'none', msg: v && typeof v.locked === 'string' ? v.locked : '' };
      }, function () {
        days[ch.id] = { busy: false, at: Date.now() - TTL + 8000, clock: c ? c.clock : null, rows: c ? c.rows : [], st: c && c.rows && c.rows.length ? c.st : 'error' };
      }).then(queue);
    }
    function dayVM(ch) {
      var c = days[ch.id] || { st: 'loading' }, now = null;
      if (c.clock != null) now = (c.clock + Math.max(0, Math.floor((Date.now() - c.at) / 60000))) % 1440;
      var cur = c.st === 'ok' ? slotAt(c.rows, now) : null;
      return { art: dial(c.st === 'ok' ? c.rows : null, now),
        sub: cur ? cur.activity : { loading: '看看 TA 在做什麼', none: '今天還沒排', locked: (/到「[^」]+」/.exec(c.msg) || ['關係再近一點'])[0] + '就看得到', bad: '今天的行程讀不到', error: '現在讀不到' }[c.st] || '' };
    }

    // ---------- 現在用的那一瓶 ----------
    function mixVM(ch) {
      var P = shared('YWPersona'), B = window.PSBottles, slot = null;
      try { slot = P && P.store.active(ch.id); } catch (e) { slot = null; }
      if (!B && P && !bottles) bottles = W.loadScript('persona-bottles.js?v=20261209d').then(function () { queue(); });
      var art = '';
      try { if (B && P) art = B.svg(P, slot ? slot.recipe : P.blank(), 'sm'); } catch (e) { art = ''; }
      return { key: (slot ? slot.id + ':' + slot.at : '-') + (art ? 1 : 0), art: art, sub: slot ? slot.name : '原本的樣子' };
    }

    // ---------- 封蠟上是第幾階段 ----------
    function darkVM(ch) {
      var Y = shared('YWShadow'), sv = null, st = null;
      try { sv = Y && Y.store.get(ch.id); st = sv && sv.started ? Y.stageOf(sv.prog) : null; } catch (e) { sv = st = null; }
      if (ch.data && ch.data.blocked) return { key: 'blk' + (st ? st.i : ''), off: true, roman: st ? st.roman : '', sub: '拉黑中，劇情暫停' };
      if (!st) return { key: '0', off: false, roman: '', sub: '封著，還沒拆開' };
      return { key: st.i + (sv.on ? 'on' : 'off'), off: !sv.on, roman: st.roman, sub: sv.on ? st.n : '停在「' + st.n + '」' };
    }

    // ---------- 畫進兩個位置。按鈕只建一次，之後只換裡面的圖和字（按到一半資料回來也不會按空） ----------
    function build(slot) {
      var id = 'ciw' + (++uid);
      slot.innerHTML = '<div class="ci" role="group" aria-label="TA 的一天、人格調配、病嬌模式">' +
        '<button type="button" class="ci-b ci-day" data-ci-go="Schedule"><span class="ci-art"></span><span class="ci-t"><b>TA 的一天</b><small></small></span></button>' +
        '<button type="button" class="ci-b ci-mix" data-ci-go="Persona"><span class="ci-t"><b>人格調配</b><small></small></span><span class="ci-art"></span></button>' +
        '<button type="button" class="ci-b ci-dark" data-ci-go="Shadow"><svg class="ci-env" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="fl" d="M0 0H100L80 50z"/><path d="M0 0L80 50L100 0M0 100L62 38.8M100 100L85 62.5"/></svg><span class="ci-t"><b>病嬌模式</b><small></small></span><span class="ci-art"></span></button></div>';
      slot.__ci = { id: id, art: {}, sub: {} };
    }
    function put(slot, cls, key, art, sub, name) {
      var b = slot.querySelector('.' + cls), m = slot.__ci;
      if (m.art[cls] !== key) { m.art[cls] = key; b.querySelector('.ci-art').innerHTML = art; }
      if (m.sub[cls] !== sub) { m.sub[cls] = sub; b.querySelector('small').textContent = sub; b.setAttribute('aria-label', name + '：' + sub); }
    }
    function paint() {
      queued = 0;
      var ch = shown() ? chOf(inst.state.who) : null;
      clearTimeout(tickT);
      if (!ch) return;
      readDay(ch);
      var d = dayVM(ch), x = mixVM(ch), k = darkVM(ch);
      Array.prototype.forEach.call(root.querySelectorAll('.ci-slot'), function (slot) {
        if (!slot.__ci || !slot.firstChild) build(slot);
        put(slot, 'ci-day', d.art, d.art, d.sub, 'TA 的一天');
        put(slot, 'ci-mix', x.key, x.art, x.sub, '人格調配');
        put(slot, 'ci-dark', k.key, seal(slot.__ci.id, k.roman), k.sub, '病嬌模式');
        slot.querySelector('.ci-dark').classList.toggle('off', k.off);
      });
      tickT = setTimeout(queue, 60200 - (Date.now() % 60000));   // 面板開著時，錶面每分鐘走一格
    }
    function queue() { if (!queued) queued = requestAnimationFrame(paint); }

    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try { v.inner = { has: !!chOf(inst.state.who) }; if (shown()) queue(); } catch (e) { v.inner = { has: false }; }
      // 面板打開時，聊天室上方的提示條（.xm-banner、.xm-pinbar）先讓開，不壓在面板標題上
      var drawer = inst.state.view === 'chat' && !!inst.state.sheet;
      if (drawer !== H.classList.contains('ci-open')) H.classList.toggle('ci-open', drawer);
      return v;
    };

    // ---------- 打開 ----------
    function open(page, ch) {
      if (!ch || !PAGES[page]) return;
      try { inst.setState({ sheet: '', prof: false, side: false }); } catch (e) { /* 略過 */ }
      W.openNested(page, '#c=' + encodeURIComponent(ch.id));
    }
    inst.__openInner = function (page) { open(page, chOf(inst.state.who)); };
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ci-go]');
      if (b && root.contains(b)) open(b.getAttribute('data-ci-go'), chOf(inst.state.who));
    });
    // 收起來之後，剛剛可能重新排過行程：下次打開面板時重新讀
    document.addEventListener('wos:nest-closed', function (e) { if (PAGES[e.detail]) { days = {}; queue(); } });

    // ---------- 從別處進來：外殼記下要看誰的哪一頁 ----------
    function take() {
      try {
        var raw = sessionStorage.getItem(KEY); if (!raw) return null;
        sessionStorage.removeItem(KEY);
        var o = JSON.parse(raw), age = Date.now() - o.t;
        return PAGES[o.page] && age >= 0 && age < 120000 ? o : null;
      } catch (e) { return null; }
    }
    function keyOf(id) { var L = live(), m = L && L.charOf; return (m && Object.keys(m).find(function (k) { return m[k] && m[k].id === id; })) || ''; }
    function pending() {
      var o = take(); if (!o) return;
      var me = ++seq, owner = W.draftOwner(), id = o.id, tries = 0;
      // 沒說是誰：聊天正開著就看眼前這一位；TA 的一天再退一步，看上次看的那一位
      if (!id && inst.state.view === 'chat' && chOf(inst.state.who)) id = chOf(inst.state.who).id;
      if (!id && o.page === 'Schedule') try { id = localStorage.getItem('warmth.schedule.last') || ''; } catch (e) { id = ''; }
      function still() { return me === seq && W.draftOwner() === owner; }
      function lost() { flash(PAGES[o.page] + '在每位角色的聊天裡：點進一位，按輸入框旁的 ＋'); }
      function enter(k) {
        var n = 0;
        if (!(inst.state.view === 'chat' && inst.state.who === k)) inst.openChat(k);
        (function wait() {
          if (!still()) return;
          if (inst.state.view === 'chat' && inst.state.who === k) { open(o.page, chOf(k)); return; }
          if (++n < 20) setTimeout(wait, 120);
        })();
      }
      function step() {
        if (!still()) return;
        var L = live(), k = L && id ? keyOf(id) : '';
        if (k) { if (chOf(k)) enter(k); else lost(); return; }
        if (!id || ++tries > 6) { lost(); return; }
        // 聊天列表還沒拿到這段對話（剛開機，或還沒跟 TA 聊過）：請後端開好這段對話，再讀一次列表
        setTimeout(function () {
          if (!still()) return;
          var ready = tries === 1 ? W.api('/api/characters/' + encodeURIComponent(id) + '/home?view=conversation').catch(function () { return null; }) : Promise.resolve();
          ready.then(function () { var now = live(); return now && now.reload ? now.reload() : null; }).then(step, step);
        }, tries === 1 ? 0 : 700);
      }
      step();
    }
    window.addEventListener('storage', function (e) { if (e.key === KEY && e.newValue) setTimeout(pending, 40); });
    ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(pending, 40); }); });
    setTimeout(pending, 60);
    try { inst.setState({}); } catch (e) { /* 略過 */ }
  });
})();
