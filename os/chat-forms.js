/* 聊天室：同一個人的兩種形態（os/chat-forms.js、樣式 os/chat-forms.css；adapters.js 在私聊載入）
 * 角色的性格版本可以帶 look（名字、頭像、聲音、封面、頭像框、聊天室配色 theme、按鈕的字 go、切換時聊天室裡那句 note），見 index.app.js 的 ywVerLook。
 * 現在只有《主播女孩重度依賴》的糖糖／超天醬用到：角色庫裡兩張卡，加進來是同一位角色（official_ame），兩個內建版本 ame／kangel。
 * 這一位角色有兩種以上「配色不同」的形態時：
 *   - 輸入列上面第一顆是換形態的按鈕（「開播・變身超天醬」／「下播・回歸黑紅糖糖」），按下去走 POST /api/characters/:id/versions（switch）。
 *     名字、頭像、聲音、人設、聊天室配色一起換；聊天記錄、長期記憶、關係都共用，後端在聊天室裡留一句「開播了／下播了」。
 *   - 換的時候放 2.2 秒的「IDENTITY SWITCHING」動畫（時間軸見 chat-forms.css 開頭）。後端比較慢時停在立繪那一步等，換好才收掉；
 *     沒換成功就收掉動畫、聊天室維持原樣。系統設定「減少動態」時只淡入淡出。
 *   - 聊天室配色：.cr-room.fm-ame（黑紅）／.cr-room.fm-kangel（粉藍），顏色都是 --cr-*／--c-* 變數；
 *     你在「快速美化」幫這位角色單獨選的聊天背景照樣優先，全部角色共用的背景、氣泡顏色在這兩種形態裡先讓給形態的配色（氣泡形狀照你選的）。
 * 簡體由 yw-hans.js 自動轉，這裡只寫繁體。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__ywForms) return;
  window.__ywForms = true;

  var REDUCE = false;
  try { REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { REDUCE = false; }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function topHref() { try { return window.top.location.href; } catch (e) { return location.href; } }
  function picURL(a) {
    a = String(a || '').trim();
    if (!a || /^\/uploads\//.test(a) || /\.svg(?:[?#]|$)/i.test(a)) return '';   // 自己上傳的頭像要經過外殼拿，動畫裡就畫字
    try { return new URL(a, topHref()).href; } catch (e) { return ''; }
  }

  // 每種形態在動畫裡的樣子（沒列到的配色用 ame／kangel 的預設）
  var STYLE = {
    ame: { exe: 'AME_CHAN.exe', end: 'PRIVATE ACCOUNT ・ RECONNECTED' },
    kangel: { exe: 'KANGEL.exe', end: 'INTERNET ANGEL ・ ONLINE' }
  };
  var HEART = '<svg class="fmx-heart" viewBox="0 0 7 6" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 0h2v1H1zM4 0h2v1H4zM0 1h7v2H0zM1 3h5v1H1zM2 4h3v1H2zM3 5h1v1H3z"/></svg>';
  var STAR = '<svg class="fmx-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C12.7 8.6 15.4 11.3 21.5 12 15.4 12.7 12.7 15.4 12 21.5 11.3 15.4 8.6 12.7 2.5 12 8.6 11.3 11.3 8.6 12 2.5z"/></svg>';
  var WING = 'M100 64C88 42 62 22 20 18c12 7 18 13 20 19-13-2-25 0-34 6 13 1 23 5 29 11-12 2-22 8-28 16 15-2 29-2 40 1-6 6-10 12-10 20 17-7 33-16 63-27z';
  var WINGS = '<svg class="fmx-wings" viewBox="0 0 200 120" aria-hidden="true"><defs>' +
    '<linearGradient id="fmxWg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="#F3ECFF"/><stop offset="1" stop-color="#D6ECFF"/></linearGradient>' +
    '<linearGradient id="fmxHg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFE7A8"/><stop offset=".5" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFC2E2"/></linearGradient></defs>' +
    '<g class="fmx-wl"><path d="' + WING + '" fill="url(#fmxWg)"/></g><g class="fmx-wr"><path transform="translate(200 0) scale(-1 1)" d="' + WING + '" fill="url(#fmxWg)"/></g>' +
    '<ellipse class="fmx-halo" cx="100" cy="13" rx="27" ry="7.5" fill="none" stroke="url(#fmxHg)" stroke-width="3.6"/></svg>';

  // 碎片：每次都一樣的「亂數」，位置用 px 寫在每一片上
  function rnd(n, k) { var x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }
  function bit(x, y, w, h, dx, dy, r, d, c, g) {
    return '<i style="left:' + Math.round(x - w / 2) + 'px;top:' + Math.round(y - h / 2) + 'px;width:' + w + 'px;height:' + h + 'px;--dx:' + Math.round(dx) + 'px;--dy:' + Math.round(dy) +
      'px;--r:' + Math.round(r) + 'deg;--d:' + d.toFixed(3) + 's;--c:' + c + ';--g:' + g + '"></i>';
  }
  // 糖糖→超天醬：縮成 0.86 倍的黑紅視窗整片碎成暗紅像素，從中間往外散、往下掉（rc＝聊天室原本的位置）
  function shardsUp(rc) {
    var cx = rc.x + rc.w / 2, cy = rc.y + rc.h / 2, w = rc.w * 0.86, h = rc.h * 0.86, cols = 6, rows = Math.max(8, Math.round(cols * h / w)), far = Math.sqrt(w * w + h * h) / 2, out = '';
    var C = ['#271017', '#A51839', '#4E1425', '#FF4265', '#271017', '#7A1A33', '#A51839', '#4E1425', '#FF4265', '#271017', '#A51839', '#FFD5DF'];
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < cols; i++) {
        var n = j * cols + i, x = cx - w / 2 + (i + 0.15 + rnd(n, 1) * 0.7) * w / cols, y = cy - h / 2 + (j + 0.15 + rnd(n, 2) * 0.7) * h / rows;
        var vx = x - cx, vy = y - cy, len = Math.sqrt(vx * vx + vy * vy) || 1, k = 30 + rnd(n, 3) * 110, s = 9 + Math.round(rnd(n, 4) * 13), c = C[(n * 5 + j) % C.length];
        out += bit(x, y, s, s, vx / len * k, vy / len * k + 40 + rnd(n, 5) * 90, (rnd(n, 6) - 0.5) * 360, len / far * 0.09, c, c === '#271017' || c === '#4E1425' ? 'rgba(255,66,101,.4)' : c);
      }
    }
    return out;
  }
  // 超天醬→糖糖：翅膀、光環、頭像化成電子碎片，邊閃邊往上、往外飄（mc＝舞台中間那一塊）
  function bitsDown(mc) {
    var cx = mc.x + mc.w / 2, cy = mc.y + mc.h / 2, out = '', n = 0, i, a;
    var C = ['#FF6FB5', '#7CC8FF', '#A98BFF', '#FFFFFF', '#FF9FCF', '#9FD8FF'];
    function put(x, y) {
      var s = 5 + Math.round(rnd(n, 4) * 8), bar = n % 4 === 3, c = C[n % C.length];
      out += bit(x, y, bar ? s * 2 + 4 : s, bar ? 3 : s, (x - cx) * (0.35 + rnd(n, 3) * 0.5) + (rnd(n, 7) - 0.5) * 40, -(30 + rnd(n, 5) * 110), 0, rnd(n, 6) * 0.1, c, c === '#FFFFFF' ? 'rgba(169,139,255,.95)' : c);
      n++;
    }
    for (i = 0; i < 36; i++) { var t = rnd(i, 8), side = i % 2 ? 1 : -1; put(cx + side * (14 + t * 128), cy - 36 - t * 62 + (rnd(i, 9) - 0.3) * 46); }   // 翅膀
    for (i = 0; i < 10; i++) { a = i / 10 * Math.PI * 2; put(cx + Math.cos(a) * 40, cy - 112 + Math.sin(a) * 11); }   // 光環
    for (i = 0; i < 14; i++) { a = i / 14 * Math.PI * 2 + 0.2; put(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); }   // 頭像
    return out;
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__fm || !W.live) return;
    inst.__fm = true;
    var busy = false;
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function charOf(k) { var L = inst.__live; return L && L.charOf ? L.charOf[k] || null : null; }
    // 這位角色現在的形態、按鈕要換去哪一種；沒有兩種以上配色不同的形態就是 null
    function info(k) {
      var ch = charOf(k), d = ch && ch.data;
      if (!d || !Array.isArray(d.versions)) return null;
      var cur = null, to = null;
      d.versions.forEach(function (v) { if (v && v.id === d.activeVersion) cur = v; });
      if (!cur || !cur.look || !cur.look.theme) return null;
      d.versions.forEach(function (v) { if (!to && v && v.id !== cur.id && v.look && v.look.theme && v.look.theme !== cur.look.theme) to = v; });
      return to ? { ch: ch, cur: cur, to: to, theme: cur.look.theme } : null;
    }
    inst.__formOf = info;

    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var s = inst.state, who = s.who, f = v && info(who);
        if (f) {
          // 配色：照「霧」主題的變數重算一次（氣泡形狀照你選的，氣泡顏色讓給形態），變數的值在 chat-forms.css 的 .fm-<theme>
          var lk = Object.assign({}, s.look, { mine: 'theme', theirs: 'theme' });
          if (inst.THEMES && inst.THEMES.mist && typeof inst.lookTheme === 'function') v.t = inst.lookTheme(inst.THEMES.mist, who, undefined, { look: lk, theme: 'mist' });
          v.cs = Object.assign({}, v.cs, { form: 'fm-' + f.theme, dark: '' });
          var wl = typeof inst.wallOf === 'function' ? inst.wallOf(who) : null;
          if (v.wp && (!wl || wl.scope === 'all')) v.wp = Object.assign({}, v.wp, { op: 0, dim: 0 });
          var label = f.to.look.go || ('換成' + f.to.name);
          v.fm = { on: true, to: f.to.look.theme, label: label, aria: label + '：名字、頭像、聲音和聊天室配色一起換，聊天記錄和記憶都還在', go: function () { swap(who); } };
          if (f.theme === 'kangel') v.ph = '傳送電子訊息…';
        }
      } catch (e) { /* 維持原本的樣子 */ }
      return v;
    };
    try { inst.setState({}); } catch (e) { /* 下一次重畫就會套上 */ }

    // ---------- 換形態 ----------
    function swap(who) {
      var f = info(who);
      if (!f || busy) return;
      if (inst.state.call) { flash('通話中不能換形態，掛掉之後再換'); return; }
      busy = true;
      var fx = play(f);
      W.api('/api/characters/' + encodeURIComponent(f.ch.id) + '/versions', { body: { op: 'switch', id: f.to.id } }).then(function (r) {
        if (!r || !r.id) throw new Error('沒有成功');
        var L = inst.__live;
        return L && typeof L.reload === 'function' ? L.reload() : null;
      }).then(function () {
        busy = false; fx.done();
      }, function (e) {
        busy = false; fx.fail();
        flash(e && e.message && !/^HTTP|offline|Failed/.test(e.message) ? e.message : '沒有換成功，等一下再試');
      });
    }

    // ---------- IDENTITY SWITCHING 動畫（時間軸在 chat-forms.css） ----------
    function play(f) {
      var from = STYLE[f.theme] || STYLE.ame, toK = f.to.look.theme, to = STYLE[toK] || STYLE.kangel;
      var up = toK === 'kangel', root = document.documentElement, t0 = Date.now(), MIN = REDUCE ? 320 : 1800, ended = false;
      function face(cls, url, name) {
        var u = picURL(url), m = Array.from(String(name || '')).pop() || '';
        return '<span class="' + cls + '"' + (u ? ' style="background-image:url(&quot;' + esc(u) + '&quot;)"' : '') + '>' + (u ? '' : esc(m)) + '</span>';
      }
      var el = document.createElement('div');
      el.className = 'fmx ' + (up ? 'fmx-up' : 'fmx-down') + (REDUCE ? ' fmx-calm' : '');
      el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<div class="fmx-a"></div><div class="fmx-k"></div><div class="fmx-ring" aria-hidden="true"></div><div class="fmx-edge"></div><div class="fmx-win" aria-hidden="true"></div><div class="fmx-px" aria-hidden="true"></div>' +
        '<div class="fmx-mid" aria-hidden="true">' + WINGS + (up ? '' : face('fmx-from', f.ch.avatar || f.cur.look.avatar, f.ch.name)) + face('fmx-pic', f.to.look.avatar, f.to.look.name || f.to.name) +
        HEART + '<span class="fmx-live"><i></i>LIVE</span></div>' +
        '<div class="fmx-lbl">' + STAR + '<b>IDENTITY SWITCHING...</b><span class="fmx-bar" aria-hidden="true"><i></i></span>' +
        '<small class="fmx-sub">' + esc(from.exe) + ' → ' + esc(to.exe) + '</small><small class="fmx-end">' + esc(to.end) + '</small></div>';
      document.body.appendChild(el);
      // 粉藍從舞台中間（高度 46% 的地方）擴散出去要蓋滿整個畫面：半徑＝那一點到最遠的角（下面兩個角）
      var vw = el.clientWidth || 390, vh = el.clientHeight || 844;
      el.style.setProperty('--fmx-r', Math.ceil(Math.sqrt(vw * vw / 4 + 0.54 * 0.54 * vh * vh)) + 24 + 'px');
      if (!REDUCE) {
        try {
          var ob = el.getBoundingClientRect();
          var box = function (n) { var r = n && n.getBoundingClientRect(); return r && r.width ? { x: r.left - ob.left, y: r.top - ob.top, w: r.width, h: r.height } : { x: 0, y: 0, w: ob.width, h: ob.height }; };
          if (up) {
            // 聊天室本身縮成一扇視窗（chat-forms.css 的 html.fmx-run-up），外框跟著一起縮，0.3 秒碎掉
            var rc = box(document.querySelector('.cr-room')), win = el.querySelector('.fmx-win');
            win.style.cssText = 'left:' + rc.x + 'px;top:' + rc.y + 'px;width:' + rc.w + 'px;height:' + rc.h + 'px';
            el.querySelector('.fmx-px').innerHTML = shardsUp(rc);
          } else {
            el.querySelector('.fmx-px').innerHTML = bitsDown(box(el.querySelector('.fmx-mid')));
          }
        } catch (e) { /* 沒有碎片也照樣換 */ }
      }
      root.classList.add('fmx-run');
      if (up) root.classList.add('fmx-run-up');
      function finish(ok) {
        if (ended) return; ended = true;
        var wait = Math.max(0, MIN - (Date.now() - t0));
        setTimeout(function () {
          el.classList.add(ok ? 'fmx-out' : 'fmx-err');
          root.classList.remove('fmx-run', 'fmx-run-up'); root.classList.add('fmx-back');
          setTimeout(function () { el.remove(); root.classList.remove('fmx-back'); }, REDUCE ? 280 : 560);
        }, ok ? wait : 0);
      }
      // 保險：後端一直沒回，15 秒後也收掉（聊天室維持原樣）
      setTimeout(function () { if (!ended) finish(false); }, 15000);
      return { done: function () { finish(true); }, fail: function () { finish(false); } };
    }
  });
})();
