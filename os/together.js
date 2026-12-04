/* 在一起的第一天：每位角色一個日期，是使用者自己選的紀念日（不是 App 量到的，也不會寫進後端）。
   - 存在這台裝置：localStorage「warmth.together.<角色 id>」＝'YYYY-MM-DD'。雲端存檔（yw-cloud-save.js）備份整份 localStorage（只排除 warmth.cloud.* 這類），所以會一起帶走。
   - 誰在讀：主畫面「你和 TA」主卡（在一起第 N 天＋日期）、聊天「心情與好感」裡「我們」那一列、bond.js 的紀念日與天數。
   - 日期不能在未來，最早 1950 年；「清除」回到原本的「認識第 N 天」（從角色加進來那天算）。
   - 選日期的面板：年／月／日三個滾輪（scroll-snap，每格 44px 高，點一格也會轉過去），底部彈出，玻璃材質只在面板停好之後才開模糊。
   WarmthTogether.get(id) → 'YYYY-MM-DD' 或 ''；days(id) → 第幾天（那天是第 1 天），沒設定是 0；
   text(ymd) → '2025 年 10 月 23 日'；dot(ymd) → '2025.10.23'；open({ id, name, done(ymd) }) */
(function () {
  'use strict';
  if (window.WarmthTogether) return;
  var KEY = 'warmth.together.', MIN_Y = 1950, ROW = 44, DAY = 86400000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parse(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], t = new Date(y, mo - 1, d);
    if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d || y < MIN_Y || t > today()) return null;
    return t;
  }
  function get(id) { if (!id) return ''; var v = ''; try { v = localStorage.getItem(KEY + id) || ''; } catch (e) { v = ''; } return parse(v) ? v : ''; }
  function set(id, v) {
    if (!id) return false;
    try { if (v && parse(v)) localStorage.setItem(KEY + id, v); else localStorage.removeItem(KEY + id); return true; } catch (e) { return false; }
  }
  function daysFrom(v) { var t = parse(v); return t ? Math.round((today() - t) / DAY) + 1 : 0; }
  function days(id) { return daysFrom(get(id)); }
  function text(v) { var t = parse(v); return t ? t.getFullYear() + ' 年 ' + (t.getMonth() + 1) + ' 月 ' + t.getDate() + ' 日' : ''; }
  function dot(v) { var t = parse(v); return t ? t.getFullYear() + '.' + pad(t.getMonth() + 1) + '.' + pad(t.getDate()) : ''; }
  function dim(y, m) { return new Date(y, m, 0).getDate(); }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // 顏色全走 kit.css 的變數（四種色調都對），沒有套 kit 時用括號裡的值
  var css = '' +
    '#wtg{position:fixed;inset:0;z-index:2147482700;display:flex;align-items:flex-end;justify-content:center;font:400 15px/1.5 var(--wk-sans,-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif);color:var(--wk-ink,#27313D);-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}' +
    '#wtg .dim{position:absolute;inset:0;background:var(--wk-scrim,rgba(10,14,20,.42));animation:wtgF .25s both}' +
    '#wtg .sh{position:relative;box-sizing:border-box;width:min(430px,100%);padding:10px 20px calc(18px + env(safe-area-inset-bottom,0px));border-radius:30px 30px 0 0;' +
      'background:var(--wk-surface-solid,#F6F7F9);box-shadow:inset 0 0 0 1px var(--wk-line-2,rgba(60,84,110,.14)),inset 0 1px 0 rgba(255,255,255,.4),0 -18px 40px -24px rgba(0,0,0,.5);animation:wtgU .3s cubic-bezier(.2,.9,.2,1) both}' +
    // 玻璃：面板停好之後（.on）才開模糊；淡色的霧白底透一點後面的畫面
    '#wtg .sh.on{background:color-mix(in srgb,var(--wk-surface-solid,#F6F7F9) 76%,transparent);-webkit-backdrop-filter:blur(22px) saturate(1.3);backdrop-filter:blur(22px) saturate(1.3)}' +
    '@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){#wtg .sh.on{background:var(--wk-surface-solid,#F6F7F9)}}' +
    'html.wk-lite #wtg .sh.on{background:var(--wk-surface-solid,#F6F7F9);-webkit-backdrop-filter:none;backdrop-filter:none}' +
    '@media (prefers-reduced-transparency:reduce){#wtg .sh.on{background:var(--wk-surface-solid,#F6F7F9);-webkit-backdrop-filter:none;backdrop-filter:none}}' +
    '#wtg .grab{width:38px;height:5px;border-radius:3px;margin:0 auto 12px;background:var(--wk-line-2,rgba(60,84,110,.2))}' +
    '#wtg .hd{text-align:center;margin-bottom:12px}#wtg .hd b{display:block;font:600 19px/1.4 var(--wk-serif,"Noto Serif TC",serif);letter-spacing:.04em}#wtg .hd span{display:block;margin-top:2px;font-size:13px;color:var(--wk-ink-2,#5F6E7E)}#wtg .hd b:focus{outline:none}' +
    '#wtg .wh{position:relative;display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:4px;height:' + (ROW * 5) + 'px;-webkit-mask-image:linear-gradient(180deg,transparent,#000 30%,#000 70%,transparent);mask-image:linear-gradient(180deg,transparent,#000 30%,#000 70%,transparent)}' +
    '#wtg .band{position:absolute;left:0;right:0;top:' + (ROW * 2) + 'px;height:' + ROW + 'px;border-radius:14px;background:var(--wk-surface-2,rgba(60,84,110,.07));box-shadow:inset 0 0 0 1px var(--wk-line,rgba(60,84,110,.1));pointer-events:none}' +
    '#wtg .col{position:relative;height:100%;overflow-y:auto;overscroll-behavior:contain;scroll-snap-type:y mandatory;scrollbar-width:none;touch-action:pan-y;outline:none;border-radius:14px}' +
    '#wtg .col::-webkit-scrollbar{display:none}#wtg .col:focus-visible{box-shadow:inset 0 0 0 2px var(--wk-acc,#557DA6)}' +
    '#wtg .col i{display:block;height:' + (ROW * 2) + 'px}' +
    '#wtg .col button{display:block;width:100%;height:' + ROW + 'px;margin:0;padding:0;border:0;background:none;scroll-snap-align:center;font:500 18px/' + ROW + 'px var(--wk-sans,-apple-system,sans-serif);color:var(--wk-ink-2,#5F6E7E);font-variant-numeric:tabular-nums;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#wtg .col button.sel{color:var(--wk-ink,#27313D);font-weight:600}#wtg .col button.off{opacity:.3}' +
    '#wtg .pv{margin:12px 0 0;text-align:center;font-size:13px;color:var(--wk-ink-2,#5F6E7E);min-height:20px}' +
    '#wtg .bt{display:flex;gap:10px;margin-top:14px}#wtg .bt button{height:48px;border:0;border-radius:24px;font:600 16px/1 var(--wk-sans,-apple-system,sans-serif);cursor:pointer}' +
    '#wtg .bt .clr{flex:0 0 96px;background:var(--wk-surface-2,rgba(60,84,110,.08));color:var(--wk-ink-2,#5F6E7E)}#wtg .bt .clr[hidden]{display:none}' +
    '#wtg .bt .ok{flex:1;background:var(--wk-btn,#27313D);color:var(--wk-btn-ink,#FFFFFF);box-shadow:var(--wk-btn-shadow,none)}' +
    '@keyframes wtgF{from{opacity:0}}@keyframes wtgU{from{transform:translateY(100%)}}' +
    '@media (prefers-reduced-motion:reduce){#wtg .dim,#wtg .sh{animation:none}}';

  var cur = null;
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.key, true);
    if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
    try { if (c.back && c.back.focus) c.back.focus(); } catch (e) { /* 略過 */ }
  }

  function open(o) {
    o = o || {};
    if (!o.id) return;
    close();
    if (!document.getElementById('wtg-css')) { var st = document.createElement('style'); st.id = 'wtg-css'; st.textContent = css; document.head.appendChild(st); }
    var T = today(), Y1 = T.getFullYear(), had = get(o.id), start = parse(had) || T;
    var el = document.createElement('div');
    el.id = 'wtg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wtg-t');
    function col(k, label, from, to, unit) {
      var h = '<div class="col" data-k="' + k + '" role="listbox" tabindex="0" aria-label="' + label + '"><i></i>';
      for (var v = from; v <= to; v++) h += '<button type="button" role="option" data-v="' + v + '" aria-label="' + v + ' ' + unit + '">' + v + '</button>';
      return h + '<i></i></div>';
    }
    el.innerHTML = '<div class="dim" data-a="x"></div><div class="sh">' +
      '<div class="grab" aria-hidden="true"></div>' +
      '<div class="hd"><b id="wtg-t" tabindex="-1">在一起的第一天</b><span>主頁的 Day 幾就從這天算起' + (o.name ? '（和 ' + esc(o.name) + '）' : '') + '</span></div>' +
      '<div class="wh"><div class="band" aria-hidden="true"></div>' + col('y', '年', MIN_Y, Y1, '年') + col('m', '月', 1, 12, '月') + col('d', '日', 1, 31, '日') + '</div>' +
      '<p class="pv" aria-live="polite"></p>' +
      '<div class="bt"><button type="button" class="clr" data-a="clr"' + (had ? '' : ' hidden') + '>清除</button><button type="button" class="ok" data-a="ok">確定</button></div>' +
      '</div>';
    document.body.appendChild(el);
    var sh = el.querySelector('.sh'), pv = el.querySelector('.pv'), cols = {};
    ['y', 'm', 'd'].forEach(function (k) { cols[k] = el.querySelector('.col[data-k="' + k + '"]'); });
    var val = { y: start.getFullYear(), m: start.getMonth() + 1, d: start.getDate() };
    var base = { y: MIN_Y, m: 1, d: 1 };

    function idx(k) { return Math.max(0, Math.round(cols[k].scrollTop / ROW)); }
    function goTo(k, v, smooth) {
      var top = (v - base[k]) * ROW;
      if (smooth && cols[k].scrollTo) cols[k].scrollTo({ top: top, behavior: 'smooth' }); else cols[k].scrollTop = top;
    }
    function paint() {
      var n = dim(val.y, val.m);
      ['y', 'm', 'd'].forEach(function (k) {
        Array.prototype.forEach.call(cols[k].querySelectorAll('button'), function (b) {
          var v = +b.getAttribute('data-v'), on = v === val[k];
          b.classList.toggle('sel', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
          var off = k === 'd' ? (v > n || new Date(val.y, val.m - 1, v) > T) : k === 'm' ? new Date(val.y, v - 1, 1) > T : false;
          b.classList.toggle('off', off);
        });
      });
      var ymd = val.y + '-' + pad(val.m) + '-' + pad(val.d);
      pv.textContent = '那天是第 1 天，今天是在一起第 ' + daysFrom(ymd) + ' 天';
    }
    // 轉到一半不算數：停下來之後才讀；超過那個月的天數、或在今天之後，就轉回最近的一天
    function settle() {
      var y = base.y + idx('y'), m = base.m + idx('m'), d = base.d + idx('d');
      y = Math.min(Y1, Math.max(MIN_Y, y)); m = Math.min(12, Math.max(1, m)); d = Math.min(31, Math.max(1, d));
      var fix = false;
      if (y === Y1 && m > T.getMonth() + 1) { m = T.getMonth() + 1; fix = true; }
      var n = dim(y, m); if (d > n) { d = n; fix = true; }
      if (new Date(y, m - 1, d) > T) { d = T.getDate(); fix = true; }
      val = { y: y, m: m, d: d };
      if (fix) { goTo('m', m, true); goTo('d', d, true); }
      paint();
    }
    var tmr = 0;
    function onScroll() { clearTimeout(tmr); tmr = setTimeout(settle, 140); }
    ['y', 'm', 'd'].forEach(function (k) {
      cols[k].addEventListener('scroll', onScroll, { passive: true });
      cols[k].addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault(); goTo(k, val[k] + (e.key === 'ArrowUp' ? -1 : 1), true);
      });
    });
    function finish(v) { var cb = o.done; set(o.id, v); close(); if (typeof cb === 'function') { try { cb(get(o.id)); } catch (e) { /* 略過 */ } } }
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a],.col button') : null;
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'x') close();
      else if (a === 'clr') finish('');
      else if (a === 'ok') { clearTimeout(tmr); settle(); finish(val.y + '-' + pad(val.m) + '-' + pad(val.d)); }
      else { var k = b.parentNode.getAttribute('data-k'); goTo(k, +b.getAttribute('data-v'), true); }
    });
    var key = function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', key, true);
    cur = { el: el, key: key, back: document.activeElement };
    // 面板滑上來的動畫結束後才開玻璃模糊（動畫中的層不做 backdrop-filter）
    var glass = function () { if (cur && cur.el === el) sh.classList.add('on'); };
    sh.addEventListener('animationend', glass, { once: true });
    setTimeout(glass, 450);
    goTo('y', val.y); goTo('m', val.m); goTo('d', val.d); paint();
    try { el.querySelector('#wtg-t').focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  window.WarmthTogether = { get: get, set: set, days: days, daysFrom: daysFrom, text: text, dot: dot, parse: function (v) { return !!parse(v); }, open: open, close: close };
})();
