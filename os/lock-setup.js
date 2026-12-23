/* 鎖屏的設定（os/LockScreen.html；設定 › 這台裝置與資料 › 鎖屏）
   - 打開之前先講清楚：這只是蓋住餘溫的畫面、不是加密；忘記了有哪三條路，都不會刪資料
   - 圖案或數字要輸入兩次一樣才算；全部設好、鎖屏檔案也載進外殼之後才真的打開
   - 要改解鎖方式、密保或關掉，先用現在的方式確認一次（這一頁開著時五分鐘內不重問）
   存檔、對答案、圖案板都在 os/lock-screen.js（window.WarmthLock），這裡只有畫面。 */
(function () {
  'use strict';
  var W = window.WOS, K = window.WarmthLock, main = document.getElementById('lsmain'), flow = document.getElementById('lsflow'), toastT = 0, okUntil = 0, bioOK = false, flowBack = null, clockT = 0, busy = false;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function shell() { try { return window.top.WarmthOS && window.top.WarmthOS.screenLock || null; } catch (e) { return null; } }
  function toast(s) { var t = document.getElementById('lstoast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 3200); }
  var svg = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var IC = {
    lock: 'M6.5 10.5h11v9.5h-11zM8.7 10.5V8a3.3 3.3 0 0 1 6.6 0v2.5M12 14.2v2', pat: 'M7.500 5.500h9M17 7l-10 10M7.500 18.500h9M5.500 7.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18.500 7.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.500 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18.500 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    pin: 'M10 4 8 20M16.500 4l-2 16M4.500 9h15.500M4 15h15.500', bio: 'M7.5 18.5c1.4-2 2-4.2 2-6.5a2.5 2.5 0 0 1 5 0c0 3-.6 5.600-1.8 8M5 14.5c.4-.8.6-1.600.6-2.500a6.400 6.400 0 0 1 12.800 0c0 2-.2 3.900-.7 5.700M7 5.700a9 9 0 0 1 10 0',
    hide: 'M4 4l16 16M9.500 5.800A9 9 0 0 1 12 5.500c5 0 8.500 4.500 9 6.500a11 11 0 0 1-2.600 3.700M6.300 7.300A12 12 0 0 0 3 12c.5 2 4 6.500 9 6.500a9 9 0 0 0 3.700-.8M10 10a2.800 2.800 0 0 0 4 4', qa: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM9.600 9.400a2.500 2.500 0 0 1 4.800 1c0 1.700-2.400 2.100-2.400 3.600M12 17h.01',
    acct: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20a7.500 7.500 0 0 1 15 0', wait: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 7.500V12l3 2', veil: 'M4 6.500h16v11H4zM8 21h8M4 13l16-3', call: 'M6 4.500h3l1.500 4-2 1.600a11 11 0 0 0 5.400 5.400l1.600-2 4 1.500v3A1.800 1.800 0 0 1 17.600 20 14 14 0 0 1 4 6.400 1.800 1.800 0 0 1 6 4.500z', key: 'M14.500 14.500a5 5 0 1 0-4.700-3.300L4 17v3h3v-2h2v-2h2l.800-.8a5 5 0 0 0 2.700.3zM16 8h.01'
  };
  var CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>', SW = '<span class="ls-sw" aria-hidden="true"><i></i></span>';
  var AWAY = { 0: '馬上', 1: '1 分鐘', 5: '5 分鐘', 15: '15 分鐘', 60: '1 小時', '-1': '不用鎖' };
  var ASKS = ['小時候最好的朋友叫什麼', '第一次一個人去的地方', '最常點的那碗麵', '家裡第一隻寵物的名字'];
  function row(ic, k, b, small, tail, extra) { return '<button type="button" class="ls-row" data-k="' + k + '"' + (extra || '') + '>' + svg(IC[ic]) + '<span class="t"><b>' + esc(b) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</span>' + (tail == null ? CHEV : tail) + '</button>'; }
  function still(ic, b, small) { return '<div class="ls-row">' + svg(IC[ic]) + '<span class="t"><b>' + esc(b) + '</b><small>' + esc(small) + '</small></span></div>'; }
  function wallBox(cls, inner) { return '<div class="' + cls + ' lk-skin"><div class="lk-wall" aria-hidden="true"></div><div class="lk-veil" aria-hidden="true"></div>' + inner + '</div>'; }
  function dressIn(box) { if (box) K.dress(box, box.querySelector('.lk-wall')); }

  // ---------- 主頁 ----------
  function draw() {
    var r = K.read(), y = main.scrollTop, h = '<div class="ls-in">' + wallBox('ls-hero', '<span class="ls-state">' + (r ? '開著' : '關著') + '</span><div class="lk-face">' + K.clockHtml() + '</div>');
    if (!r) h += '<p class="ls-lead">打開之後，進餘溫要先畫圖案或輸入數字。時鐘的顏色照你的桌布調，左邊那支管子是今天過了多少。</p>' +
      '<h3 class="ls-sec">先知道這幾件事</h3><div class="ls-card"><ul class="ls-know">' +
      '<li>' + svg(IC.veil) + '<b>只鎖餘溫的畫面</b>它不是資料加密，也不是手機的系統鎖。能直接讀這台裝置檔案的人，還是讀得到裡面的資料。</li>' +
      '<li>' + svg(IC.key) + '<b>忘記了也進得來</b>可以回答密保問題、重新驗證餘溫帳號，都不行就申請後等 24 小時。三種都只拿掉鎖屏，聊天、相簿和記憶不會刪。</li>' +
      '<li>' + svg(IC.call) + '<b>重要的不會被擋</b>TA 打來的電話、你設的鬧鐘、求助專線，鎖著也看得到。</li>' +
      '<li>' + svg(IC.lock) + '<b>只留在這台裝置</b>圖案、數字和答案都不存原文，不同步也不放進備份。換一台要重新設定。</li></ul></div>' +
      (K.canHash() ? '<button type="button" class="ls-btn" data-k="start">設定鎖屏</button>' : '<p class="ls-note" role="alert">這個瀏覽器現在沒辦法安全地存密碼（要用 https 開啟），所以還不能打開鎖屏。</p>');
    else {
      var a = K.account(), who = a ? a.mask : r.acct && r.acct.m, n = (r.pat ? 1 : 0) + (r.pin ? 1 : 0);
      h += '<button type="button" class="ls-btn" data-k="now">現在鎖上</button>' +
        '<h3 class="ls-sec">解鎖方式</h3><div class="ls-card">' +
        row('pat', 'pat', '圖案', r.pat ? '設好了，點一下可以更改' + (n > 1 ? '或拿掉' : '') : '用手指連幾個點', r.pat ? null : '<span class="v">設定</span>') +
        row('pin', 'pin', '數字密碼', r.pin ? '設好了，點一下可以更改' + (n > 1 ? '或拿掉' : '') : '4 到 8 位；用鍵盤或螢幕閱讀器時比較方便', r.pin ? null : '<span class="v">設定</span>') +
        (r.bio || bioOK ? row('bio', 'bio', 'Face ID／指紋', r.bio ? '用這台裝置的系統驗證打開，圖案或數字照樣能用' : '用這台裝置的系統驗證打開', SW, ' role="switch" aria-checked="' + !!r.bio + '"') : '') +
        (r.pat ? row('hide', 'hide', '畫圖案時不顯示線', '旁邊有人時比較不容易被看到', SW, ' role="switch" aria-checked="' + (r.hide === true) + '"') : '') + '</div>' +
        '<h3 class="ls-sec" id="ls-away">離開餘溫多久要鎖</h3><div class="ls-card"><div class="ls-times" role="radiogroup" aria-labelledby="ls-away">' +
        K.AWAY.map(function (m) { return '<button type="button" role="radio" data-away="' + m + '" aria-checked="' + (+r.away === m) + '">' + AWAY[m] + '</button>'; }).join('') + '</div></div>' +
        '<p class="ls-note">' + (+r.away < 0 ? '切出去再回來不會鎖；關掉餘溫重新打開時還是要解鎖。' : '不管選哪一個，關掉餘溫重新打開時都要解鎖。') + '通話中不會鎖，掛斷後才鎖。</p>' +
        '<h3 class="ls-sec">忘記的時候</h3><div class="ls-card">' +
        row('qa', 'qa', '密保問題', r.qa ? r.qa.q : '還沒設。設了可以馬上重設鎖屏', r.qa ? null : '<span class="v">設定</span>') +
        (who ? still('acct', '重新驗證餘溫帳號', '需要網路，用 ' + who) : '') +
        still('wait', '申請後等 24 小時', '永遠可以用，在鎖屏的「忘記了」裡') + '</div><p class="ls-note">這些方式都只拿掉鎖屏，資料不會刪。</p>' +
        '<h3 class="ls-sec">說明</h3><div class="ls-card"><ul class="ls-know"><li>' + svg(IC.veil) + '<b>只鎖餘溫的畫面</b>它不是資料加密，也不是手機的系統鎖。</li><li>' + svg(IC.wait) + '<b>連續錯 5 次要等</b>第一次等 30 秒，之後越等越久，最多 30 分鐘。密保問題另外算。</li></ul></div>' +
        '<button type="button" class="ls-btn bad" data-k="off">關掉鎖屏</button>';
    }
    main.innerHTML = h + '</div>'; main.scrollTop = y; tick(); dressIn(main.querySelector('.ls-hero'));
  }
  function tick() { var f = main.querySelector('.lk-face'); if (f) K.paintClock(f); }

  // ---------- 一步一步 ----------
  function step(o) {
    flow.hidden = false; main.inert = true; document.querySelector('.ls-bar').inert = true; flowBack = o.back || shut;
    flow.innerHTML = '<button type="button" class="back" data-k="flowback" aria-label="返回">' + svg('M15 6l-6 6 6 6') + '</button><section class="ls-step" tabindex="-1" aria-label="' + esc(o.title) + '"><h2>' + esc(o.title) + '</h2>' + (o.sub ? '<p class="sub">' + esc(o.sub) + '</p>' : '') + o.body + '</section>';
    flow.scrollTop = 0; flow.style.animation = 'none'; void flow.offsetWidth; flow.style.animation = ''; flow.querySelector('.ls-step').focus({ preventScroll: true });
    return flow.querySelector('.ls-step');
  }
  function shut() { flow.hidden = true; flow.innerHTML = ''; flowBack = null; busy = false; main.inert = false; document.querySelector('.ls-bar').inert = false; draw(); }
  /** 一塊和真的鎖屏同款的輸入板 */
  function board(o) {
    var s = step({ title: o.title, sub: o.sub, back: o.back, body: wallBox('ls-board', '<div class="lk-panel"><p class="lk-msg" role="status" aria-live="polite"></p><div class="lk-pad"></div></div>') + (o.link ? '<button type="button" class="ls-link" data-k="flowlink">' + esc(o.link) + '</button>' : '') + (o.extra || '') });
    dressIn(s.querySelector('.ls-board'));
    var m = s.querySelector('.lk-msg'), host = s.querySelector('.lk-pad'), say = function (t, bad) { m.textContent = t; m.className = 'lk-msg' + (bad ? ' bad' : ''); }, tip = o.kind === 'pat' ? '連起至少 4 個點' : '4 到 8 位數字';
    say(o.tip || tip);
    var P = (o.kind === 'pat' ? K.mountPattern : K.mountPin)(host, { onDone: function (v, n) {
      if (o.kind === 'pat' && n < 4) { say('至少連 4 個點', true); P.bad(); return; }
      if (o.kind === 'pin' && o.fresh) { var w = K.weakPin(v); if (w) { say(w === 'len' ? '要 4 到 8 位數字' : '這組太好猜，換一組', true); P.bad(); return; } }
      o.onDone(v, P, say);
    } });
    if (o.kind === 'pin') flow.onkeydown = function (e) { if (e.target.closest && e.target.closest('input')) return; P.key(e); };
    var L = s.querySelector('[data-k="flowlink"]'); if (L) L.onclick = o.onLink;
    return P;
  }
  /** 設一組新的：輸入兩次一樣才算 */
  function choose(kind, done, back, other) {
    var pat = kind === 'pat';
    board({ kind: kind, fresh: true, back: back, title: pat ? '畫一個圖案' : '選一組數字', sub: pat ? '選一個你手指記得住、別人不容易猜的。' : '別用生日或連號。', link: other ? (pat ? '改用數字密碼' : '改用圖案') : '', onLink: function () { choose(pat ? 'pin' : 'pat', done, back, other); },
      onDone: function (v) {
        var miss = 0;
        board({ kind: kind, back: function () { choose(kind, done, back, other); }, title: '再' + (pat ? '畫' : '輸入') + '一次', sub: '確認你記得，也確認沒有按錯。',
          onDone: function (v2, P, say) {
            if (v2 !== v) { P.bad(); if (++miss >= 3) { toast('兩次一直不一樣，重新選一個'); choose(kind, done, back, other); } else say('和剛才不一樣，再試一次', true); return; }
            if (busy) return; busy = true; P.off(true); say('存起來…');
            K.make(kind, v).then(function (x) { busy = false; done(kind, x); }, function () { busy = false; P.off(false); P.clear(); say('沒有存成功，再試一次', true); });
          } });
      } });
  }
  /** 要改設定先確認是本人。五分鐘內確認過就不再問 */
  function verify(why, then) {
    var r = K.read(); if (!r) { shut(); return; }
    if (Date.now() < okUntil) { then(); return; }
    var kind = r[r.main] ? r.main : r.pat ? 'pat' : 'pin';
    (function ask(k) {
      var other = k === 'pat' ? r.pin && 'pin' : r.pat && 'pat', w = K.waitLeft(k);
      var P = board({ kind: k, title: '先確認是你', sub: why, tip: w ? '錯太多次，' + K.dur(w) + '後再試' : (k === 'pat' ? '畫現在的圖案' : '輸入現在的數字'), link: other ? (other === 'pat' ? '改用圖案' : '改用數字') : '', onLink: function () { ask(other); },
        extra: '<p class="ls-note">忘記了？按「現在鎖上」，再點鎖屏右下角的「忘記了」。</p>',
        onDone: function (v, P, say) {
          if (busy) return; busy = true; P.off(true); say('對一下…');
          K.check(k, v).then(function (x) {
            busy = false; if (flow.hidden) return;
            if (x.ok) { okUntil = Date.now() + 300000; then(); return; }
            P.off(false); P.bad(); say(x.nohash ? '這個瀏覽器現在沒辦法核對' : x.wait ? '錯太多次，' + K.dur(x.wait) + '後再試' : x.left > 0 && x.left <= 2 ? '不對，再錯 ' + x.left + ' 次要等一下' : '不對，再試一次', true);
          }, function () { busy = false; P.off(false); P.clear(); say('這個瀏覽器現在沒辦法核對', true); });
        } });
      if (w) { P.off(true); setTimeout(function () { if (!flow.hidden && flow.querySelector('.lk-pad')) ask(k); }, Math.min(w, 60000) + 200); }
    })(kind);
  }
  function question(done, back, first, now) {
    var s = step({ title: '忘記時問你一題', sub: '答對就能馬上重設鎖屏。選一個只有你知道、過很久也不會變的答案。', back: back,
      body: '<form novalidate><label><span>問題</span><input name="q" type="text" maxlength="40" autocomplete="off" value="' + esc(now || '') + '"></label><div class="ls-qs">' + ASKS.map(function (q) { return '<button type="button" data-q>' + esc(q) + '</button>'; }).join('') + '</div>' +
        '<label><span>答案</span><input name="a" type="text" maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="ls-err" role="alert"></p><button class="ls-btn">' + (first ? '下一步' : '存起來') + '</button></form>' +
        (first ? '<button type="button" class="ls-btn ghost" data-k="flowskip">先不設</button><p class="ls-note">先不設也可以：忘記時能重新驗證帳號（有登入的話），或申請後等 24 小時。</p>' : '<p class="ls-note">問題會顯示在鎖屏上，別把答案寫進問題裡。大小寫、全形半形和空白都不算錯。</p>') });
    var f = s.querySelector('form'), er = s.querySelector('.ls-err');
    s.querySelector('.ls-qs').onclick = function (e) { var b = e.target.closest('[data-q]'); if (b) { f.elements.q.value = b.textContent; f.elements.a.focus(); } };
    var sk = s.querySelector('[data-k="flowskip"]'); if (sk) sk.onclick = function () { done(null); };
    f.onsubmit = function (e) {
      e.preventDefault(); var q = f.elements.q.value.trim(), a = K.answerOf(f.elements.a.value), b = f.querySelector('.ls-btn');
      if (!q) { er.textContent = '先寫一個問題'; f.elements.q.focus(); return; }
      if (a.length < 2) { er.textContent = '答案至少 2 個字'; f.elements.a.focus(); return; }
      if (K.answerOf(q).indexOf(a) >= 0) { er.textContent = '答案寫在問題裡了，換一個'; return; }
      if (b.disabled) return; b.disabled = true; er.textContent = '';
      K.make('qa', a).then(function (x) { x.q = q; done(x); }, function () { b.disabled = false; er.textContent = '沒有存成功，再試一次'; });
    };
  }

  // ---------- 第一次打開 ----------
  function start() {
    choose('pat', function (kind, x) {
      question(function (qa) {
        var S = shell(), s = step({ title: '打開鎖屏', sub: qa ? '最後確認一次，沒問題就打開。' : '你沒有設密保問題，先記得忘記時怎麼進來。', back: function () { start(); },
          body: '<div class="ls-card" style="margin-top:20px"><ul class="ls-know"><li>' + svg(IC[kind]) + '<b>' + (kind === 'pat' ? '用圖案打開' : '用數字打開') + '</b>打開餘溫、離開超過 1 分鐘，或你按「現在鎖上」時會鎖。時間之後可以改。</li><li>' + svg(IC.key) + '<b>忘記的時候</b>' + (qa ? '回答密保問題，或' : '') + (K.account() ? '重新驗證餘溫帳號，或' : '') + '申請後等 24 小時。資料都不會刪。</li></ul></div><p class="ls-err" role="alert"></p><button type="button" class="ls-btn" data-k="go">打開鎖屏</button>' });
        s.querySelector('[data-k="go"]').onclick = function () {
          var b = this, er = s.querySelector('.ls-err'); if (b.disabled) return; b.disabled = true; er.textContent = '';
          if (!S) { b.disabled = false; er.textContent = '要在餘溫的主畫面裡打開，單獨開這一頁沒有東西可以鎖'; return; }
          // 先確定鎖屏的檔案真的載進外殼、存得下來，才算打開
          S.load().then(function () {
            var r = { v: 1, on: true, main: kind, away: 1 }; r[kind] = x; if (qa) r.qa = qa;
            K.patch({ n: null, u: null, qn: null, qu: null, ask: null, seen: Date.now() });
            if (!K.save(r) || !K.read()) throw new Error('store');
            try { sessionStorage.setItem('warmth.lock.open', '1'); } catch (e) { /* 略過 */ }
            okUntil = Date.now() + 300000; K.syncAccount(); shut(); main.scrollTop = 0; toast('鎖屏打開了。按「現在鎖上」試一次');
          }).catch(function (e) { b.disabled = false; er.textContent = e && e.message === 'store' ? '這台裝置的空間不夠，沒有存起來，鎖屏還是關著' : '鎖屏的檔案沒有載到，等有網路再試一次'; });
        };
      }, function () { start(); }, true);
    }, shut, true);
  }

  // ---------- 改設定 ----------
  function change(p, say) { var r = K.read(); if (!r) { shut(); return false; } Object.keys(p).forEach(function (k) { if (p[k] == null) delete r[k]; else r[k] = p[k]; }); if (!r[r.main]) r.main = r.pat ? 'pat' : 'pin'; if (!K.save(r)) { toast('這台裝置的空間不夠，沒有改成'); return false; } if (say) toast(say); return true; }
  function edit(kind) {
    var r = K.read(), nm = kind === 'pat' ? '圖案' : '數字密碼', other = kind === 'pat' ? r.pin : r.pat;
    verify('要改解鎖方式，先用現在的方式打開一次。', function () {
      var make = function () { choose(kind, function (k, x) { var p = { main: k }; p[k] = x; change(p, nm + '換好了'); shut(); }, shut); };
      if (!r[kind] || !other) { make(); return; }
      var s = step({ title: nm, body: '<button type="button" class="ls-btn" data-x="new">換一個</button><button type="button" class="ls-btn bad" data-x="rm" style="margin-top:8px">拿掉' + nm + '</button><p class="ls-note">拿掉之後用' + (kind === 'pat' ? '數字密碼' : '圖案') + '打開。</p>' });
      s.onclick = function (e) { var x = e.target.closest('[data-x]'); if (!x) return; if (x.getAttribute('data-x') === 'new') make(); else { var p = {}; p[kind] = null; change(p, nm + '拿掉了'); shut(); } };
    });
  }
  function bio() {
    var r = K.read(); if (!r) return;
    verify('要改解鎖方式，先用現在的方式打開一次。', function () {
      if (r.bio) { change({ bio: null }, 'Face ID／指紋關掉了'); shut(); return; }
      // 系統驗證要由手指點下去的那一刻叫出來，所以這裡再按一次
      var s = step({ title: 'Face ID／指紋', sub: '由這台裝置的系統確認是你，餘溫拿不到你的臉或指紋。圖案或數字照樣能用。', body: '<p class="ls-err" role="alert"></p><button type="button" class="ls-btn">用這台裝置驗證</button>' });
      s.querySelector('.ls-btn').onclick = function () { var b = this, er = s.querySelector('.ls-err'); if (b.disabled) return; b.disabled = true; er.textContent = ''; K.bioEnroll().then(function (x) { if (change({ bio: x }, 'Face ID／指紋打開了')) shut(); else b.disabled = false; }, function () { b.disabled = false; er.textContent = '沒有設定成功。可能是取消了，或這個瀏覽器不讓網頁使用'; }); };
    });
  }
  main.addEventListener('click', function (e) {
    var a = e.target.closest('[data-away]'); if (a) { change({ away: +a.getAttribute('data-away') }); draw(); var f = main.querySelector('[data-away="' + a.getAttribute('data-away') + '"]'); if (f) f.focus({ preventScroll: true }); return; }
    var b = e.target.closest('[data-k]'); if (!b) return; var k = b.getAttribute('data-k'), r = K.read();
    if (k === 'start') start();
    else if (!r) draw();
    else if (k === 'now') { var S = shell(); if (S) S.now().catch(function () { toast('鎖屏的檔案沒有載到，等有網路再試'); }); }
    else if (k === 'pat' || k === 'pin') edit(k);
    else if (k === 'bio') bio();
    else if (k === 'hide') { change({ hide: r.hide === true ? null : true }); draw(); var h = main.querySelector('[data-k="hide"]'); if (h) h.focus({ preventScroll: true }); }
    else if (k === 'qa') verify('要改密保問題，先用現在的方式打開一次。', function () { question(function (x) { if (change({ qa: x }, '密保問題存好了')) shut(); }, shut, false, r.qa && r.qa.q); });
    else if (k === 'off') verify('要關掉鎖屏，先用現在的方式打開一次。', function () { K.clear(); shut(); main.scrollTop = 0; toast('鎖屏關掉了'); });
  });
  flow.addEventListener('click', function (e) { if (e.target.closest('[data-k="flowback"]') && flowBack) { flow.onkeydown = null; flowBack(); } });
  document.querySelector('.ls-bar .back').addEventListener('click', function () { if (W && W.back) W.back(); else history.back(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !flow.hidden && flowBack) { e.preventDefault(); flowBack(); } });
  window.addEventListener('storage', function (e) { if (e.key === K.KEY || e.key === null) { if (flow.hidden) draw(); } });
  document.addEventListener('wos:shown', function () { if (flow.hidden) draw(); });
  document.addEventListener('wos:night', function () { dressIn(main.querySelector('.ls-hero')); dressIn(flow.querySelector('.ls-board')); });
  document.addEventListener('visibilitychange', function () { clearInterval(clockT); if (!document.hidden) { tick(); clockT = setInterval(tick, 5000); } else okUntil = 0; });
  clockT = setInterval(tick, 5000);
  K.bioAvailable().then(function (v) { if (v !== bioOK) { bioOK = v; if (flow.hidden) draw(); } });
  if (K.read()) K.syncAccount();
  draw();
})();
