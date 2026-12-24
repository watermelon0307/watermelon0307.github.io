/* TA 的世界 · WORLD SPACE（聊天室點 TA 的頭像 →「TA 的世界」）
   角色的所有功能收在這一張分類面板裡，資料卡上只留一顆按鈕。用到才載（char-plus.js 的 v.world.go）。
   入口本身的動作、副標、開關都還是原本那幾支給的（char-plus.js 的 v.grow、snoop-chat.js 的 v.snoop、shop-chat.js 的 v.shop、
   mcp-chat.js 的 v.mcpc），這裡只負責分類和畫面，不存任何東西。
   以後有新的角色功能：在 ITEMS 加一列，或從別的檔案 WOS.taWorld.add({ id, cat, n, sub, icon, go })，不要再加到資料卡上。
     cat：me 角色管理／story 劇情與探索／life 生活與社交／perm 功能管理與隱私權限
     n、sub、icon 是字串（sub 可以是函式），go(ctx) 按下去做什麼；開關另外給 on(ctx) → true／false，go 就是切換。
     has(ctx) 回 false 就不顯示。ctx＝{ inst, who, ch, v, go(page), take(key) }。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || W.taWorld) return;
  var CATS = [['me', '角色管理'], ['story', '劇情與探索'], ['life', '生活與社交'], ['perm', '功能管理與隱私權限', '功能與權限']];
  var IC = {
    more: 'M3.500 8h9M17.500 8h3M15 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM3.500 16h3M11.500 16h9M9 18.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    unf: 'M10 11.500a3.750 3.750 0 1 0 0-7.500 3.750 3.750 0 0 0 0 7.500zM3.500 20c.6-3.600 3.200-5.800 6.500-5.800 1.500 0 2.800.4 3.900 1.200M16 17.500h6',
    blk: 'M12 3.500a8.500 8.500 0 1 1 0 17 8.500 8.500 0 0 1 0-17zM6 6l12 12',
    del: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',
    look: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6',
    mix: 'M9.500 3.500h5M10.500 3.500v5.200L5.700 17a2.300 2.300 0 0 0 2 3.500h8.600a2.300 2.300 0 0 0 2-3.500l-4.800-8.300V3.500M7.700 14.500h8.600',
    wear: 'M9 4 4 7l1.800 4L8 10v10h8V10l2.200 1L20 7l-5-3a3 3 0 0 1-6 0z',
    voice: 'M4 10.500v3M8 7.500v9M12 4.500v15M16 7.500v9M20 10.500v3',
    file: 'M6 3.500h8l4.500 4.500v12.500H6zM13.500 3.500V8.500h5M9 13h6.500M9 16.500h4.500',
    sea: 'M3.500 9c2-1.800 4-1.800 6 0s4 1.800 6 0 3.500-1.500 5-.5M3.500 14c2-1.800 4-1.800 6 0s4 1.800 6 0 3.500-1.500 5-.5M3.500 19c2-1.800 4-1.800 6 0s4 1.800 6 0 3.500-1.500 5-.5',
    moon: 'M19.500 14.500A7.800 7.800 0 0 1 9.500 4.500a7.800 7.800 0 1 0 10 10z',
    crack: 'M12 20s-7.500-4.600-7.500-10.200A4.200 4.200 0 0 1 12 7.200a4.200 4.200 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20zM12 7.200l-1.800 3.300 3.300 2-1.800 3',
    split: 'M6 20.500V15c0-4 6-4 6-8V3.500M18 20.500V15c0-4-6-4-6-8M9 6l3-3 3 3',
    diary: 'M6.500 3.500H18v17H6.500A1.500 1.500 0 0 1 5 19V5a1.500 1.500 0 0 1 1.500-1.500zM8.500 3.500v17M11.500 8h3.500M11.500 11.500h3.500',
    stage: 'M4 5h16v9.500a8 5 0 0 1-16 0zM8.500 10h.01M15.500 10h.01M9 14c1.800 1.500 4.200 1.500 6 0',
    phone: 'M8 3.500h8a1.800 1.800 0 0 1 1.800 1.800v13.400a1.800 1.800 0 0 1-1.800 1.800H8a1.800 1.800 0 0 1-1.800-1.800V5.300A1.800 1.800 0 0 1 8 3.500zM10.500 17.500h3',
    give: 'M7 20.500h7a1.800 1.800 0 0 0 1.800-1.800V13M15.800 6.500V5.300A1.800 1.800 0 0 0 14 3.500H7a1.800 1.800 0 0 0-1.800 1.800v13.400A1.800 1.800 0 0 0 7 20.500M10 9.800h10.500M17.500 6.800l3 3-3 3',
    mask: 'M3.500 8c3-1.500 5.500-1 8.500.5C15 7 17.500 6.500 20.500 8c.3 5-1.700 8.500-5 8.500-1.800 0-2.500-1.500-3.500-1.500s-1.700 1.500-3.500 1.500c-3.300 0-5.300-3.500-5-8.500zM7.500 11.500h2M14.500 11.500h2',
    day: 'M5 5.500h14v15H5zM5 9.800h14M8.500 3.500v4M15.500 3.500v4M9 14l2 2 4-3.500',
    album: 'M4 5.500h16v13H4zM4 15.500l4.500-4 4 3.500 3-2.500 4.500 4M15.500 9.500h.01',
    wallet: 'M4.500 7h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2zM4.500 7a2 2 0 0 1 2-2.500h9.500V7M19.500 11.500H16a2 2 0 0 0 0 4h3.500',
    group: 'M9 11a3.300 3.300 0 1 0 0-6.600A3.300 3.300 0 0 0 9 11zM3 19.500c.5-3.500 2.800-5.200 6-5.200s5.500 1.700 6 5.200M15.500 4.900a3.200 3.200 0 0 1 0 5.900M17.500 14.800c2 .7 3.200 2.300 3.500 4.700',
    tool: 'M9 8V3.500M15 8V3.500M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v3.500'
  };
  var s = function (k, f) { return function (c) { var o = c.v[k] || {}; return o[f]; }; };
  var call = function (k, f) { return function (c) { var o = c.v[k]; if (o && o[f]) o[f](); }; };
  var has = function (k) { return function (c) { return !!(c.v[k] && c.v[k].has); }; };
  var isOn = function (k, f) { return function (c) { return !!c.v[k] && c.v[k][f] === 'true'; }; };
  /* 名字照「TA 的世界」的分類；副標寫清楚實際打開哪一個，原本的名字（生命檔案、記憶館、病嬌模式…）也留著，找得到 */
  var ITEMS = [
    { id: 'avatar', cat: 'me', n: '角色形象', sub: 'Live2D、VRM', icon: IC.look, go: call('grow', 'avatar') },
    { id: 'persona', cat: 'me', n: '人格調配', sub: function (c) { var t = String(c.v.grow.personaSub || ''); return /^使用中/.test(t) ? t : '混合多種性格'; }, icon: IC.mix, go: call('grow', 'persona') },
    { id: 'wear', cat: 'me', n: '角色裝扮', sub: '衣櫃：幫 TA 換裝', icon: IC.wear, go: function (c) { c.take('warmth.closet.char'); c.go('Closet.dc.html'); } },
    { id: 'voice', cat: 'me', n: '聲音設定', sub: '挑 TA 的聲音、調聲', icon: IC.voice, go: function (c) { c.go('Voice.html#c=' + encodeURIComponent(c.ch.id)); } },
    { id: 'life', cat: 'me', n: '角色檔案', sub: '生命檔案', icon: IC.file, go: call('grow', 'life') },
    { id: 'memory', cat: 'me', n: '記憶海圖', sub: '記憶館', icon: IC.sea, go: call('grow', 'memory') },

    { id: 'dream', cat: 'story', n: '進入夢境', sub: function (c) { var t = String(c.v.grow.dreamSub || ''); return /條世界線/.test(t) ? t.replace(/・點一下.*$/, '') : '演一場 IF 線'; }, icon: IC.moon, go: call('grow', 'dream') },
    { id: 'shadow', cat: 'story', n: '特殊劇情', sub: function (c) { var t = String(c.v.grow.shadowSub || ''); return /^(劇情進行中|已退出)/.test(t) ? '病嬌模式・' + t : '病嬌模式'; }, icon: IC.crack, go: call('grow', 'shadow') },
    { id: 'lines', cat: 'story', n: '平行世界', sub: '聊天頻道與分支', icon: IC.split, has: function (c) { return !!c.inst.__xch; }, go: function (c) { c.inst.setState({ prof: false }); c.inst.__xch.list(c.who); } },
    { id: 'diary', cat: 'story', n: '角色日記', sub: '日記：TA 寫下的', icon: IC.diary, has: has('snoop'), go: function (c) { try { sessionStorage.setItem('warmth.taphone.app', 'diary'); } catch (e) { /* 略過 */ } c.v.snoop.peek(); } },
    { id: 'theater', cat: 'story', n: '小劇場', sub: '寫一篇 TA 的番外', icon: IC.stage, go: call('grow', 'theater') },

    { id: 'peek', cat: 'life', n: 'TA 的手機', sub: '照你們的關係解鎖', icon: IC.phone, has: has('snoop'), go: function (c) { try { sessionStorage.removeItem('warmth.taphone.app'); } catch (e) { /* 略過 */ } c.v.snoop.peek(); } },
    { id: 'give', cat: 'life', n: '共享手機', sub: '把手機給 TA 看', icon: IC.give, has: has('snoop'), go: call('snoop', 'give') },
    { id: 'alts', cat: 'life', n: 'TA 的小號', sub: function (c) { var t = String(c.v.grow.altSub || ''); return t.charAt(0) === '「' ? t : 'TA 的分身帳號'; }, icon: IC.mask, go: call('grow', 'alts') },
    { id: 'day', cat: 'life', n: '生活日程', sub: 'TA 的一天', icon: IC.day, go: call('grow', 'dayGo') },
    { id: 'album', cat: 'life', n: '回憶相冊', sub: '相簿：你們的照片', icon: IC.album, go: function (c) { c.take('warmth.album.char'); c.go('Album.html'); } },
    { id: 'pay', cat: 'life', n: '虛擬錢包', sub: 'WARMTH PAY', icon: IC.wallet, go: function (c) { c.inst.setState({ prof: false }); if (W.openNested) W.openNested('Pay'); else W.go('Pay.html'); } },
    { id: 'group', cat: 'life', n: '拉 TA 進群聊', sub: '和其他角色一起聊', icon: IC.group, go: call('grow', 'toGroup') },

    { id: 'grow', cat: 'perm', n: '養成模式', sub: s('grow', 'sub'), on: isOn('grow', 'on'), go: call('grow', 'toggle') },
    { id: 'ledger', cat: 'perm', n: '讓 TA 幫我記帳', sub: s('grow', 'ledSub'), on: isOn('grow', 'ledOn'), go: call('grow', 'ledToggle') },
    { id: 'snoop', cat: 'perm', n: '允許 TA 主動要求查崗', sub: s('snoop', 'sub'), has: has('snoop'), on: isOn('snoop', 'on'), go: call('snoop', 'toggle') },
    { id: 'shop', cat: 'perm', n: '讓 TA 幫我代購', sub: s('shop', 'sub'), has: has('shop'), on: isOn('shop', 'on'), go: call('shop', 'toggle') },
    { id: 'gift', cat: 'perm', n: 'TA 的驚喜代購', sub: s('shop', 'ssub'), has: has('shop'), on: isOn('shop', 'son'), go: call('shop', 'stoggle') },
    { id: 'mcp', cat: 'perm', n: '讓 TA 用萬物互聯的工具', sub: s('mcpc', 'sub'), has: has('mcpc'), on: isOn('mcpc', 'on'), go: call('mcpc', 'toggle') },
    { id: 'tools', cat: 'perm', n: 'TA 能用的工具', sub: s('mcpc', 'toolSub'), icon: IC.tool, has: has('mcpc'), go: call('mcpc', 'go') }
  ];

  var css = null;
  function style() {
    if (!css) css = new Promise(function (done) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'ta-world.css';
      l.onload = done; l.onerror = function () { l.remove(); css = null; done(); };
      document.head.appendChild(l);
    });
    return css;
  }
  var cur = null;

  function ctxOf(inst) {
    var who = inst.state.who, L = inst.__live, ch = L && L.charOf ? L.charOf[who] || null : null;
    return { inst: inst, who: who, ch: ch, v: inst.renderVals(),
      take: function (k) { try { sessionStorage.setItem(k, String(ch.id)); } catch (e) { /* 略過 */ } },
      go: function (page) { inst.setState({ prof: false }); W.go(page); } };
  }
  function row(Q, c, x) {
    var sub = typeof x.sub === 'function' ? x.sub(c) : x.sub, on = x.on ? x.on(c) : null, id = ' data-q="it" data-v="' + Q.esc(x.id) + '" data-fk="tw-' + Q.esc(x.id) + '"';
    sub = sub ? '<small>' + Q.esc(sub) + '</small>' : '';
    if (x.on) return '<button type="button" class="yq-tg" role="switch" aria-checked="' + on + '"' + id + '><span>' + Q.esc(x.n) + sub + '</span><i aria-hidden="true"></i></button>';
    if (x.cat === 'perm') return '<button type="button" class="yq-tg"' + id + '><span>' + Q.esc(x.n) + sub + '</span>' + Q.svg('M9 6l6 6-6 6', 'chev') + '</button>';
    return '<button type="button" class="tw-it"' + id + '>' + Q.svg(x.icon || IC.file) + '<span><b>' + Q.esc(x.n) + '</b>' + sub + '</span></button>';
  }
  function html(Q, c) {
    return CATS.map(function (k) {
      var l = ITEMS.filter(function (x) { return x.cat === k[0] && (!x.has || x.has(c)); });
      return l.length ? '<section class="tw-sec" data-cat="' + k[0] + '" aria-label="' + k[1] + '"><h3>' + k[1] + '</h3><div class="' + (k[0] === 'perm' ? 'tw-perm' : 'tw-grid') + '">' + l.map(function (x) { return row(Q, c, x); }).join('') + '</div></section>' : '';
    }).join('');
  }

  function open(inst, cat) {   // cat：開好直接跳到那一類
    var Q = window.YWQuick;
    if (!Q || !Q.sheet) return Promise.reject(new Error('面板還在載入，再按一次'));
    if (cur) return Promise.resolve();
    var c = ctxOf(inst), id = c.ch && c.ch.id;
    if (!c.ch) return Promise.reject(new Error('找不到這位角色'));
    cur = { wait: true };
    return style().then(function () {
      var last = html(Q, c), timer = 0, jump = 0;
      var ctl = Q.sheet({ cls: 'tw', label: 'TA 的世界', html: last, act: function (k, b) {
        if (k === 'cat') { to(b.getAttribute('data-v')); return; }
        if (k !== 'it') return;
        var x = ITEMS.filter(function (y) { return y.id === b.getAttribute('data-v'); })[0]; if (!x) return;
        var now = ctxOf(inst);
        if (!now.ch || now.ch.id !== id) { ctl.close(); return; }   // 這段時間換了角色：不要動到另一位
        if (x.on) { x.go(now); paint(); return; }
        ctl.close(); x.go(now);
      }, onClose: function () { clearInterval(timer); cur = null; } });
      cur = ctl;
      // 標題和分類固定在上面，只有下面捲動
      var top = document.createElement('div'); top.className = 'tw-top';
      top.innerHTML = '<div class="tw-h"><b>' + Q.esc(c.ch.name || 'TA') + '</b><span>TA 的世界 <i lang="en">WORLD SPACE</i></span></div><div class="tw-tabs" role="group" aria-label="跳到分類">' +
        CATS.map(function (k) { return ctl.body.querySelector('[data-cat="' + k[0] + '"]') ? '<button type="button" class="yq-chip" data-q="cat" data-v="' + k[0] + '" aria-pressed="false">' + (k[2] || k[1]) + '</button>' : ''; }).join('') + '</div>';
      ctl.card.insertBefore(top, ctl.body);
      function mark(k) {
        Array.prototype.forEach.call(top.querySelectorAll('[data-q="cat"]'), function (b) {
          var on = b.getAttribute('data-v') === k; if (String(on) === b.getAttribute('aria-pressed')) return;
          b.setAttribute('aria-pressed', String(on));
          if (on) { var t = b.parentNode; t.scrollTo({ left: b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' }); }
        });
      }
      function secs() { return Array.prototype.slice.call(ctl.body.querySelectorAll('.tw-sec')); }
      function calm() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
      function to(k) {
        var n = ctl.body.querySelector('[data-cat="' + k + '"]'); if (!n) return;
        jump = Date.now() + (calm() ? 60 : 700); mark(k);
        ctl.body.scrollTo({ top: n.offsetTop - ctl.body.offsetTop, behavior: calm() ? 'auto' : 'smooth' });
      }
      function spy() {
        if (Date.now() < jump) return;
        var b = ctl.body, y = b.scrollTop + b.offsetTop + 40, l = secs(), k = l[0];
        l.forEach(function (n) { if (n.offsetTop <= y) k = n; });
        if (b.scrollTop > 4 && b.scrollTop + b.clientHeight >= b.scrollHeight - 2) k = l[l.length - 1];
        if (k) mark(k.getAttribute('data-cat'));
      }
      function paint() {
        if (!ctl.open) return;
        var n = ctxOf(inst); if (!n.ch || n.ch.id !== id) { ctl.close(); return; }
        var h = html(Q, n); if (h !== last) { last = h; ctl.set(h); }
      }
      ctl.body.addEventListener('scroll', spy, { passive: true });
      spy(); if (cat) to(cat);
      // 開關是存好才確定的（養成模式存不進去會彈回來）：開著的時候每秒對一次真的狀態
      timer = setInterval(function () { if (!document.hidden) paint(); }, 1000);
    }).catch(function (e) { cur = null; throw e; });
  }

  // 更多管理：不常按、按了比較難回頭的都收在這（動作是 os/chat-menu.js 的 v.rel，刪除和拉黑照舊會再問一次）
  function more(inst) {
    var Q = window.YWQuick;
    if (!Q || !Q.sheet) return Promise.reject(new Error('面板還在載入，再按一次'));
    if (cur) return Promise.resolve();
    var c = ctxOf(inst), id = c.ch && c.ch.id, r = c.v.rel;
    if (!c.ch || !r || !r.has) return Promise.reject(new Error('找不到這位角色'));
    cur = { wait: true };
    function li(k, n, sub, icon, cls) { return '<button type="button" class="tw-row' + (cls || '') + '" data-q="' + k + '" data-fk="tm-' + k + '">' + Q.svg(icon) + '<span><b>' + Q.esc(n) + '</b><small>' + Q.esc(sub) + '</small></span></button>'; }
    return style().then(function () {
      var ctl = Q.sheet({ cls: 'tw-more', label: '更多管理', html: '<div class="tw-h"><b>更多管理</b><span>' + Q.esc(c.ch.name || 'TA') + '</span></div><div class="tw-list">' +
        li('perm', '功能與隱私權限', '養成、記帳、查崗、代購、工具', IC.more) + '</div><div class="tw-list">' +
        li('unf', r.unfN, r.unfN === '加回好友' ? '回到消息列表，TA 會再來找你' : 'TA 不會再來找你，紀錄都留著', IC.unf) +
        li('blk', r.blkN, r.blkN === '解除拉黑' ? '恢復和 TA 聊天' : '互相收不到訊息，隨時能解除', IC.blk) +
        li('del', '刪除角色', '會先再問你一次', IC.del, ' bad') + '</div>', act: function (k) {
        var now = ctxOf(inst); ctl.close();
        if (!now.ch || now.ch.id !== id) return;
        if (k === 'perm') open(inst, 'perm'); else if (/^(unf|blk|del)$/.test(k)) now.v.rel[k]();
      }, onClose: function () { cur = null; } });
      cur = ctl;
    }).catch(function (e) { cur = null; throw e; });
  }

  W.taWorld = { open: open, more: more, close: function () { if (cur && cur.close) cur.close(); },
    add: function (x) { if (!x || !x.id || !x.n || typeof x.go !== 'function') return false; ITEMS = ITEMS.filter(function (y) { return y.id !== x.id; }).concat([Object.assign({ cat: 'life' }, x)]); return true; } };
})();
