/* 自動定位的面板（window.YWLocatePanel）：天氣選城市的最上面、我的 → 帳號與安全 → 感知、主畫面的底部面板，三處是同一份。
   開關與資料都在外層的 yw-locate.js；「讓 TA 知道」用感知（yw-percept.js）的「換了城市」和同一份分享名單，不另存一套。
   顏色、開關、按鈕沿用 os/skin/kit.css。 */
(function () {
  'use strict';
  if (window.YWLocatePanel) return;
  var MAX = 6;   // 和感知的分享名單上限一樣
  var CSS = `
.yl { color: var(--wk-ink); font: 400 14px/1.5 var(--wk-sans); text-align: left; }
.yl [hidden] { display: none !important; }
.yl button { font-family: inherit; cursor: pointer; }
.yl-row { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 0; }
.yl-row + .yl-row, .yl-sec { border-top: 1px solid var(--wk-line); }
.yl-ic { flex: none; width: 36px; height: 36px; border-radius: 18px; display: grid; place-items: center; color: var(--wk-acc); background: var(--wk-acc-soft); }
.yl svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.yl-tx { flex: 1; min-width: 0; display: grid; gap: 2px; }
.yl-tx b { font: 600 15px/1.35 var(--wk-sans); }
.yl-tx span, .yl-fine { font: 400 12.5px/1.55 var(--wk-sans); color: var(--wk-ink-2); }
.yl-now { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 6px 0 10px; }
.yl-now b { font: 600 24px/1.25 var(--wk-serif, serif); letter-spacing: .04em; overflow-wrap: anywhere; }
.yl-now span.warn { color: var(--wk-warn); }
.yl .yl-re { position: relative; flex: none; width: 44px; height: 44px; border: 0; border-radius: 22px; display: grid; place-items: center; color: var(--wk-ink-2); background: var(--wk-surface-2); box-shadow: none; }
.yl-re::after { content: ""; position: absolute; inset: -4px; }
.yl-re[aria-busy="true"] svg { animation: yl-spin .9s linear infinite; }
@keyframes yl-spin { to { transform: rotate(1turn); } }
.yl .yl-text { min-height: 50px; margin: -4px 0 4px; padding: 0; border: 0; background: none; color: var(--wk-sel-ink, var(--wk-acc)); font: 600 13.5px/1.3 var(--wk-sans); text-align: left; }
.yl-help { margin: 0 0 12px; padding: 12px 14px; border-radius: var(--wk-r-sm, 14px); background: var(--wk-well); }
.yl-help b { display: block; font: 600 13px/1.4 var(--wk-sans); }
.yl-help b:not(:first-child) { margin-top: 8px; }
.yl-chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 2px 0 10px; }
.yl .yl-chip { position: relative; min-height: 42px; max-width: 100%; padding: 0 15px; border: 0; border-radius: 21px; color: var(--wk-ink-2); background: var(--wk-surface-2); font: 500 13.5px/1.2 var(--wk-sans); box-shadow: inset 0 0 0 1px var(--wk-line); }
.yl-chip::after { content: ""; position: absolute; inset: -4px; }   /* 320 寬整頁會縮小：摸得到的範圍留到 50 */
.yl-chip span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.yl .yl-chip[aria-pressed="true"] { color: var(--wk-sel-ink, var(--wk-ink)); background: var(--wk-acc-soft); box-shadow: inset 0 0 0 1.5px var(--wk-acc); }
.yl-ask { display: flex; gap: 8px; flex-wrap: wrap; padding: 0 0 12px; }
.yl .yl-ask button { height: 50px; padding: 0 18px; font-size: 14px; }
.yl-foot { padding: 10px 0 2px; border-top: 1px solid var(--wk-line); }
.yl-scrim { position: fixed; inset: 0; z-index: 9000; background: rgba(12, 18, 30, .34); opacity: 0; transition: opacity .24s; }
.yl-sheet { position: fixed; z-index: 9001; left: 0; right: 0; bottom: 0; max-width: 560px; max-height: 86%; margin: 0 auto; display: flex; flex-direction: column; border-radius: 28px 28px 0 0; background: var(--wk-surface-solid, #fff); box-shadow: 0 -18px 50px -24px rgba(20, 30, 50, .5); transform: translateY(102%); transition: transform var(--wk-t-sheet, .36s) var(--wk-ease, cubic-bezier(.2, .8, .2, 1)); }
.yl-sheet-h { flex: none; display: flex; align-items: center; justify-content: space-between; padding: 16px 16px 4px 24px; color: var(--wk-ink); }
.yl-sheet-h h2 { margin: 0; font: 600 18px/1.3 var(--wk-serif, serif); letter-spacing: .08em; }
.yl-sheet-b { overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; padding: 0 24px calc(30px + env(safe-area-inset-bottom, 0px)); }
.yl-on .yl-sheet { transform: none; } .yl-on .yl-scrim { opacity: 1; }
@media (min-width: 700px) { .yl-sheet { border-radius: 28px; bottom: 24px; } }
@media (prefers-reduced-motion: reduce) { .yl-sheet, .yl-scrim { transition-duration: .01s; } .yl-re[aria-busy="true"] svg { animation-duration: 2.4s; } }`;
  var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>';
  var TURN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v4.5h-4.5"/></svg>';
  var CHAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16h-4.5L8 20v-4H7a2.5 2.5 0 0 1-2.5-2.5z"/></svg>';

  function host(k) { try { if (window.top !== window && window.top[k]) return window.top[k]; } catch (e) { /* 跨來源 */ } return window[k] || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { if (window.WOS && window.WOS.toast) window.WOS.toast(t); }
  function script(src) {
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); no(new Error(src)); }; document.head.appendChild(s); });
  }
  /* 平常用外層那一份；單獨打開這一頁時才自己載 */
  function ready() {
    return (host('YWPercept') ? Promise.resolve() : script('../yw-percept.js')).then(function () { return host('YWLocate') || script('../yw-locate.js').then(function () { return window.YWLocate; }); });
  }
  function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function isAndroid() { return /Android/i.test(navigator.userAgent); }

  /** 使用者自己選的城市（不是時區帶的）；沒有就空字串 */
  function ownCity() {
    try { var c = (JSON.parse(localStorage.getItem('warmth.bottle.v1') || 'null') || {}).city; return c && !c.auto ? (c.here ? '原來的位置' : String(c.name || '')) : ''; } catch (e) { return ''; }
  }
  function chars() { try { var f = host('YWPerceptChars'); return f ? f() || [] : []; } catch (e) { return []; } }

  function helpHtml(app) {
    var ios = app ? '設定 → 隱私權與安全性 → 定位服務 → 餘溫 → 使用 App 期間' : '設定 → 隱私權與安全性 → 定位服務，打開後選「Safari 網站」→ 使用 App 期間。再到 設定 → App → Safari → 位置，選「詢問」或「允許」';
    var android = app ? '設定 → 應用程式 → 餘溫 → 權限 → 位置 → 使用時允許（大概位置就夠）' : '打開手機的定位，再點網址列左邊的圖示 → 權限 → 位置 → 允許';
    var h = '';
    if (!isAndroid()) h += '<b>iPhone／iPad</b><span class="yl-fine">' + ios + '</span>';
    if (!isIOS()) h += '<b>Android</b><span class="yl-fine">' + android + '</span>';
    return '<div class="yl-help">' + h + '</div>';
  }
  var WHY = { denied: '沒有定位權限', timeout: '等太久，沒拿到位置', offline: '現在離線', error: '這台裝置現在給不出位置', unsupported: '這台裝置不提供定位' };

  function mount(el, opt) {
    opt = opt || {};
    if (!document.getElementById('yl-css')) { var st = document.createElement('style'); st.id = 'yl-css'; st.textContent = CSS; document.head.appendChild(st); }
    var L = null, P = null, picking = false, resume = false, last = '', offs = [], dead = false;
    el.classList.add('yl');

    function sharing() {
      var s = P ? P.settings() : null;
      if (!s) return null;
      var others = Object.keys(s.src).filter(function (id) { return id !== 'city' && s.src[id] && s.src[id].on; });
      return { on: !!(s.on && s.src.city && s.src.city.on), master: s.on, who: s.who, others: others, paused: P.status().paused };
    }
    function names(who, list) {
      if (!Array.isArray(who)) return '所有角色';
      return who.map(function (id) { var c = list.filter(function (x) { return x.id === id; })[0]; return c ? c.name : '一位目前找不到的角色'; }).join('、');
    }
    function html() {
      var s = L.state(), own = ownCity(), app = L.app(), S = sharing(), list = chars(), h;
      var sub = s.on ? '開 App 和回到前景時更新' : own ? '打開後，天氣會從「' + own + '」換成目前城市，隨時能換回' : '打開後，天氣跟著你所在的城市走';
      h = '<div class="yl-row"><span class="yl-ic">' + PIN + '</span><div class="yl-tx"><b>自動定位</b><span>' + esc(sub) + '</span></div>' +
        '<button type="button" class="wk-switch" role="switch" data-yl="on" aria-label="自動定位" aria-checked="' + s.on + '"></button></div>';
      if (!s.on) {
        if (isIOS() && !app) h += '<p class="yl-fine" style="margin:0 0 10px">iPhone、iPad 的瀏覽器每次重新打開，可能都會再問一次能不能定位。</p>';
        return h;
      }
      var why = s.paused ? '「這台手機」全部暫停中' : s.err ? WHY[s.err] : '';
      var big = s.city ? s.city.name : s.busy ? '正在找你的城市…' : '還不知道你在哪';
      var line = s.busy ? (s.city ? '更新中…' : '系統問的話，選允許就好') : why ? why + '，' + (s.city ? '沿用 ' + s.ago + '的城市' : '天氣先用' + (own ? '「' + own + '」' : '時區猜的城市')) : s.ago === '剛剛' ? '剛剛更新' : s.ago + '更新';
      h += '<div class="yl-now yl-sec"><div class="yl-tx" role="status"><b>' + esc(big) + '</b><span' + (why && !s.busy ? ' class="warn"' : '') + '>' + esc(line) + '</span></div>' +
        '<button type="button" class="yl-re" data-yl="again" aria-label="' + (s.err ? '再試一次' : '現在更新') + '" aria-busy="' + s.busy + '"' + (s.paused ? ' disabled' : '') + '>' + TURN + '</button></div>';
      if (s.err === 'denied' && !s.busy) h += helpHtml(app);
      else if ((s.err === 'error' || s.err === 'timeout') && !s.busy && !s.city) h += '<p class="yl-fine" style="margin:0 0 12px">有些 Android 瀏覽器在大陸拿不到位置。可以先自己選城市。</p>';
      if (s.city && (own || !s.follow)) h += s.follow ? '<button type="button" class="yl-text" data-yl="mine">天氣換回「' + esc(own) + '」</button>'
        : '<p class="yl-fine" style="margin:0">天氣固定在' + (own ? '「' + esc(own) + '」' : '時區的城市') + '，自動定位對天氣暫停。</p><button type="button" class="yl-text" style="margin-top:0" data-yl="follow">天氣跟著目前城市</button>';
      if (S) {
        var know = S.on && !S.paused;
        h += '<div class="yl-row yl-sec"><span class="yl-ic">' + CHAT + '</span><div class="yl-tx"><b>讓 TA 知道我在哪個城市</b><span>' +
          esc(S.paused ? '「這台手機」全部暫停中，現在沒有人知道' : know ? names(S.who, list) + '知道' : picking ? '選好角色就開始' : '現在沒有人知道') + '</span></div>' +
          '<button type="button" class="wk-switch" role="switch" data-yl="ta" aria-label="讓 TA 知道我在哪個城市" aria-checked="' + S.on + '"' + (S.paused ? ' disabled' : '') + '></button></div>';
        if (resume) h += '<p class="yl-fine" style="margin:0 0 8px">感知現在是暫停的，打開會連同已選的「' + esc(S.others.map(function (id) { return P.SOURCES.filter(function (x) { return x.id === id; })[0].name; }).join('、')) + '」一起恢復。</p>' +
          '<div class="yl-ask"><button type="button" class="wk-btn" data-yl="resume">一起打開</button><button type="button" class="wk-btn-ghost" data-yl="nope">先不要</button></div>';
        else if (know || picking) {
          var who = Array.isArray(S.who) ? S.who : null;
          h += list.length ? '<div class="yl-chips" role="group" aria-label="讓哪些角色知道">' + (S.on ? '<button type="button" class="yl-chip" data-yl="all" aria-pressed="' + !who + '"><span>所有角色</span></button>' : '') +
            list.map(function (c) { return '<button type="button" class="yl-chip" data-yl="who" data-id="' + esc(c.id) + '" aria-pressed="' + !!(know && who && who.indexOf(c.id) >= 0) + '"><span>' + esc(c.name) + '</span></button>'; }).join('') + '</div>' +
            '<p class="yl-fine" style="margin:0 0 10px">名單和感知共用。到了新城市，TA 會知道；完全隔離的聊天室不會。</p>'
            : '<p class="yl-fine" style="margin:0 0 10px">還沒有角色。</p>';
        }
      }
      h += '<p class="yl-fine yl-foot" style="margin:0">只存城市名和約 10 公里的大概位置，留在這台裝置；關掉就清除。' + (isIOS() && !app ? 'iPhone、iPad 的瀏覽器每次重新打開，可能都會再問一次。' : '') + '</p>';
      return h;
    }
    function render() {
      if (dead || !L) return;
      var h = html(); if (h === last) return;
      var f = document.activeElement, k = f && el.contains(f) ? f.dataset.yl : '', id = k && f.dataset.id;
      var was = {}, sw = function () { return Array.prototype.slice.call(el.querySelectorAll('.wk-switch')); };
      sw().forEach(function (b) { was[b.dataset.yl] = b.getAttribute('aria-checked'); });
      last = h; el.innerHTML = h;
      sw().forEach(function (b) {   // 內容是整段重畫的：開關先回到原來那邊再滑過去，才看得到它動
        var to = b.getAttribute('aria-checked'), from = was[b.dataset.yl];
        if (from && from !== to) { b.setAttribute('aria-checked', from); void b.offsetWidth; b.setAttribute('aria-checked', to); }
      });
      if (k) { var b = Array.prototype.filter.call(el.querySelectorAll('[data-yl]'), function (x) { return x.dataset.yl === k && (!id || x.dataset.id === id); })[0]; if (b) b.focus({ preventScroll: true }); }
      if (opt.onChange) opt.onChange(L.state());
    }
    function share(patch) {
      P.configure(Object.assign({ on: true, src: { city: { on: true } } }, patch || {}));
      picking = resume = false; L.share(); render();
    }
    function stop() { picking = resume = false; P.configure({ src: { city: { on: false } } }); render(); }
    function act(b) {
      var k = b.dataset.yl, S = sharing(), s = L.state();
      if (k === 'on') { if (s.on) { L.disable(); picking = resume = false; toast('自動定位關了，存的城市已清掉'); } else L.enable().then(function () { if (!L.state().on && !dead) toast('這次沒存成功，稍後再試'); }); }
      else if (k === 'again') L.refresh({ user: true });
      else if (k === 'mine') { L.follow(false); toast('天氣換回「' + ownCity() + '」'); }
      else if (k === 'follow') L.follow(true);
      else if (k === 'ta') {
        if (S.on) stop();
        else if (picking || resume) picking = resume = false;
        else if (!S.master && S.others.length) resume = true;
        else if (!Array.isArray(S.who) && !S.others.length) picking = true;   // 沒指定過角色：先選，不要一打開就讓所有人知道
        else share();
      }
      else if (k === 'resume') { if (Array.isArray(S.who)) share(); else { resume = false; picking = true; } }
      else if (k === 'nope') resume = false;
      else if (k === 'all') share({ who: 'auto' });
      else if (k === 'who') {
        var who = S.on && Array.isArray(S.who) ? S.who.slice() : [], i = who.indexOf(b.dataset.id);
        if (i >= 0) who.splice(i, 1); else if (who.length >= MAX) { toast('最多選 ' + MAX + ' 位'); return; } else who.push(b.dataset.id);
        if (who.length) share({ who: who }); else stop();
      }
      render();
    }
    el.addEventListener('click', function (e) { var b = e.target.closest('[data-yl]'); if (b && el.contains(b) && L) act(b); });
    var tick = setInterval(render, 30e3), onStore = function (e) { if (e.key === null || e.key === 'warmth.bottle.v1') render(); };
    window.addEventListener('storage', onStore);
    function destroy() { dead = true; clearInterval(tick); window.removeEventListener('storage', onStore); offs.forEach(function (f) { f(); }); offs = []; }
    window.addEventListener('pagehide', destroy, { once: true });   // 引擎在外層視窗：這一頁關掉就不再聽
    var done = ready().then(function (engine) {
      if (dead) return;
      L = engine; P = host('YWPercept');
      offs.push(L.on(render)); if (P) offs.push(P.on(render));
      render();
    }, function () { el.innerHTML = '<p class="yl-fine">自動定位的程式載入失敗，稍後再打開一次。</p>'; });
    return { ready: done, render: render, destroy: destroy };
  }

  /** 主畫面用的底部面板 */
  var open = null;
  function sheet() {
    if (open) return open;
    var box = document.createElement('div'), back = document.activeElement;
    box.className = 'yl-box';
    box.innerHTML = '<div class="yl-scrim"></div><section class="yl-sheet" role="dialog" aria-modal="true" aria-label="自動定位"><div class="yl-sheet-h"><h2>你在哪座城市</h2><button type="button" class="wk-round" aria-label="關閉"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div><div class="yl-sheet-b"></div></section>';
    document.body.appendChild(box);
    document.dispatchEvent(new CustomEvent('wos:library'));   // 首頁的「想和 TA 說說話」先收起來，不蓋在面板上
    var m = mount(box.querySelector('.yl-sheet-b'));
    function close() {
      if (open !== api) return false;
      open = null; m.destroy(); if (OS && OS.handleBack === goBack) OS.handleBack = prev; box.classList.remove('yl-on'); document.removeEventListener('keydown', key);
      setTimeout(function () { box.remove(); }, 320);
      if (back && back.focus) try { back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      return true;
    }
    function key(e) { if (e.key === 'Escape') close(); }
    var api = open = { close: close, ready: m.ready }, OS = window.WOS, prev = OS && OS.handleBack;
    var goBack = function () { return close() || (prev ? prev.call(OS) : false); };
    if (OS) OS.handleBack = goBack;
    document.addEventListener('keydown', key);
    box.querySelector('.yl-scrim').addEventListener('click', close); box.querySelector('.wk-round').addEventListener('click', close);
    setTimeout(function () { box.classList.add('yl-on'); box.querySelector('.wk-round').focus({ preventScroll: true }); }, 20);
    return api;
  }
  window.YWLocatePanel = { mount: mount, sheet: sheet, ready: ready, get open() { return open; } };
})();
