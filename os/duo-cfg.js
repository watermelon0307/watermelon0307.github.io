/* 主畫面「你和 TA」主卡的設定（window.WarmthDuo）：展示哪一位角色、兩邊的頭像
   - 存在這台裝置的 localStorage「warmth.home.duo.cfg」＝{ v: 1, who: 'recent' 或角色 id, me: 圖, ch: { 角色 id: 圖 } }；
     雲端存檔（yw-cloud-save.js）會備份整份 localStorage（只排除 warmth.cloud.*、warmth.local.* 這類），所以跟著存檔走。
   - who：'recent'＝跟著最近一對一聊天的角色（原本的做法，預設）；角色 id＝固定那一位（角色被刪掉就回到 'recent'）。
   - me／ch：只給桌面這張卡用的頭像（data URL，裁成正方形 320px）；沒有就用你的個人頭像／角色自己的頭像。
     你還沒設個人頭像時，在這裡選的圖直接存成個人頭像（聊天室也會用，os/me-avatar.js 的 setProfile）。
   - 誰在讀：adapters.js 的主畫面（Home）把結果放進 wosDuo；Home.dc.html 點兩個頭像、或編輯小組件時打開這個面板。
   WarmthDuo.load() → 設定；save(cfg)；open({ chars: [{ id, name, avatar }], recentId, me: { name, raw }, changed() }) */
(function () {
  'use strict';
  if (window.WarmthDuo) return;
  var KEY = 'warmth.home.duo.cfg', MAX_CH = 24;
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function okImg(v) { return typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(v) && v.length < 400000; }
  function load() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    o = o && typeof o === 'object' ? o : {};
    var ch = {};
    if (o.ch && typeof o.ch === 'object') Object.keys(o.ch).forEach(function (k) { if (okImg(o.ch[k])) ch[k] = o.ch[k]; });
    return { v: 1, who: typeof o.who === 'string' && o.who ? o.who : 'recent', me: okImg(o.me) ? o.me : '', ch: ch };
  }
  function save(c) {
    var ks = Object.keys(c.ch || {});
    if (ks.length > MAX_CH) ks.slice(0, ks.length - MAX_CH).forEach(function (k) { delete c.ch[k]; });
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, who: c.who || 'recent', me: c.me || '', ch: c.ch || {} })); return true; } catch (e) { return false; }
  }
  function toast(m) { try { if (window.WOS && window.WOS.toast) window.WOS.toast(m); } catch (e) { /* 略過 */ } }
  function A() { return window.WarmthAvatar; }

  var css = '' +
    '#wdu{position:fixed;inset:0;z-index:2147482700;display:flex;align-items:flex-end;justify-content:center;font:400 15px/1.5 var(--wk-sans,-apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif);color:var(--wk-ink,#27313D);-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}' +
    '#wdu .q-dim{position:absolute;inset:0;background:var(--wk-scrim,rgba(10,14,20,.42));animation:wduF .25s both}' +
    '#wdu .q-sh{position:relative;box-sizing:border-box;width:min(430px,100%);max-height:88%;overflow-y:auto;overscroll-behavior:contain;padding:10px 20px calc(18px + env(safe-area-inset-bottom,0px));border-radius:30px 30px 0 0;' +
      'background:var(--wk-surface-solid,#F6F7F9);box-shadow:inset 0 0 0 1px var(--wk-line-2,rgba(60,84,110,.14)),0 -18px 40px -24px rgba(0,0,0,.5);animation:wduU .3s cubic-bezier(.2,.9,.2,1) both}' +
    '#wdu .q-grab{width:38px;height:5px;border-radius:3px;margin:0 auto 12px;background:var(--wk-line-2,rgba(60,84,110,.2))}' +
    '#wdu .q-hd{text-align:center}#wdu .q-hd b{display:block;font:600 19px/1.4 var(--wk-serif,"Noto Serif TC",serif);letter-spacing:.04em}#wdu .q-hd b:focus{outline:none}#wdu .q-hd span{display:block;margin-top:2px;font-size:13px;color:var(--wk-ink-2,#5D6B7B)}' +
    '#wdu .q-lab{margin:18px 2px 8px;font-size:13px;font-weight:600;color:var(--wk-ink-2,#5D6B7B)}' +
    '#wdu .q-who{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:0 -20px;padding:2px 20px 4px;scroll-padding:0 20px}#wdu .q-who::-webkit-scrollbar{display:none}' +
    '#wdu .q-who button{flex:none;width:80px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 2px 7px;border:0;border-radius:18px;background:none;color:var(--wk-ink,#27313D);font:500 12px/1.3 var(--wk-sans,sans-serif);cursor:pointer}' +
    '#wdu .q-who button[aria-pressed="true"]{background:var(--wk-acc-soft,rgba(85,125,166,.12));box-shadow:inset 0 0 0 1.5px var(--wk-acc,#557DA6)}' +
    '#wdu .q-who button span{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#wdu .q-who button small{display:block;margin-top:-4px;font-size:10.5px;color:var(--wk-ink-3,#798797);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#wdu .q-av{flex:none;width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--wk-surface-2,rgba(60,84,110,.08)) center/cover no-repeat;color:var(--wk-ink-2,#5D6B7B);font:600 18px/1 var(--wk-serif,serif);box-shadow:inset 0 0 0 1px var(--wk-line,rgba(60,84,110,.1))}' +
    '#wdu .q-av svg{width:22px;height:22px}' +
    '#wdu .q-it{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:18px;background:var(--wk-surface-2,rgba(60,84,110,.06))}#wdu .q-it+.q-it{margin-top:8px}' +
    '#wdu .q-it .q-av{width:52px;height:52px}#wdu .q-it .q-tx{flex:1;min-width:0}#wdu .q-it .q-tx b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#wdu .q-it .q-tx small{display:block;font-size:12px;line-height:1.45;color:var(--wk-ink-2,#5D6B7B)}' +
    '#wdu .q-it .q-bs{display:flex;flex-direction:column;gap:6px;align-items:stretch}' +
    '#wdu .q-it .q-bs button{height:32px;padding:0 14px;border:0;border-radius:16px;font:600 13px/1 var(--wk-sans,sans-serif);cursor:pointer;white-space:nowrap;background:var(--wk-btn,#27313D);color:var(--wk-btn-ink,#fff)}' +
    '#wdu .q-it .q-bs button.q-ghost{background:none;color:var(--wk-ink-2,#5D6B7B);box-shadow:inset 0 0 0 1px var(--wk-line-2,rgba(60,84,110,.16))}#wdu .q-it .q-bs button[disabled]{opacity:.55}' +
    '#wdu .q-ft{margin-top:10px;font-size:12px;line-height:1.5;color:var(--wk-ink-3,#798797);text-align:center}' +
    '#wdu .q-ok{display:block;width:100%;height:48px;margin-top:16px;border:0;border-radius:24px;font:600 16px/1 var(--wk-sans,sans-serif);cursor:pointer;background:var(--wk-btn,#27313D);color:var(--wk-btn-ink,#fff);box-shadow:var(--wk-btn-shadow,none)}' +
    '@keyframes wduF{from{opacity:0}}@keyframes wduU{from{transform:translateY(100%)}}' +
    '@media (prefers-reduced-motion:reduce){#wdu .q-dim,#wdu .q-sh{animation:none}}';
  var RECENT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4.5v3.2h3.2M12 8v4.2l2.8 1.8"/></svg>';

  var cur = null;
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.key, true);
    if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
    try { if (c.back && c.back.focus) c.back.focus(); } catch (e) { /* 略過 */ }
  }
  function mark(n) { var a = Array.from(String(n || '')); return a.length ? a[a.length - 1] : '？'; }
  function avHTML(u, txt) { return '<span class="q-av" aria-hidden="true"' + (u ? ' style="background-image:url(&quot;' + esc(u) + '&quot;)"' : '') + '>' + (u ? '' : txt) + '</span>'; }

  function open(o) {
    o = o || {};
    if (!A()) return;
    close();
    if (!document.getElementById('wdu-css')) { var st = document.createElement('style'); st.id = 'wdu-css'; st.textContent = css; document.head.appendChild(st); }
    var chars = (o.chars || []).filter(function (c) { return c && c.id; }), byId = {}, srcs = {}, prof = { raw: (o.me && o.me.raw) || '', src: '' }, busy = '';
    chars.forEach(function (c) { byId[c.id] = c; });
    var el = document.createElement('div');
    el.id = 'wdu'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wdu-t');
    el.innerHTML = '<div class="q-dim" data-a="x"></div><div class="q-sh"><div class="q-grab" aria-hidden="true"></div>' +
      '<div class="q-hd"><b id="wdu-t" tabindex="-1">你和 TA</b><span>選要展示的角色，換兩邊的頭像</span></div><div class="q-bd"></div>' +
      '<button type="button" class="q-ok" data-a="x">完成</button></div>';
    document.body.appendChild(el);
    var bd = el.querySelector('.q-bd');
    function shown(c) { var id = c.who !== 'recent' && byId[c.who] ? c.who : (o.recentId && byId[o.recentId] ? o.recentId : (chars[0] && chars[0].id)); return id ? byId[id] : null; }
    function paint() {
      var c = load(), ch = shown(c), meName = (o.me && o.me.name) || '你';
      var who = '<button type="button" data-a="who" data-id="recent" aria-pressed="' + (c.who === 'recent' || !byId[c.who]) + '"><span class="q-av">' + RECENT_SVG + '</span><span>跟著最近聊天</span>' +
        (o.recentId && byId[o.recentId] ? '<small>現在是' + esc(byId[o.recentId].name) + '</small>' : '') + '</button>';
      chars.forEach(function (x) {
        who += '<button type="button" data-a="who" data-id="' + esc(x.id) + '" aria-pressed="' + (c.who === x.id) + '" aria-label="固定展示' + esc(x.name) + '">' + avHTML(srcs[x.id], esc(mark(x.name))) + '<span>' + esc(x.name) + '</span></button>';
      });
      var meSrc = c.me || prof.src, meWhat = c.me ? '只給桌面這張卡用的圖' : prof.raw ? '你的個人頭像（聊天室也用這張）' : '還沒設頭像：選的這張會變成你的個人頭像，聊天室也會用';
      var meBtns = '<button type="button" data-a="me"' + (busy === 'me' ? ' disabled' : '') + '>' + (busy === 'me' ? '換…' : (meSrc ? '換一張' : '設定頭像')) + '</button>' +
        (c.me ? '<button type="button" class="q-ghost" data-a="me0">用個人頭像</button>' : '');
      var rows = '<div class="q-it">' + avHTML(meSrc, '你') + '<span class="q-tx"><b>' + esc(meName) + '</b><small>' + meWhat + '</small></span><span class="q-bs">' + meBtns + '</span></div>';
      if (ch) {
        var own = c.ch[ch.id], chSrc = own || srcs[ch.id];
        rows += '<div class="q-it">' + avHTML(chSrc, esc(mark(ch.name))) + '<span class="q-tx"><b>' + esc(ch.name) + '</b><small>' + (own ? '只給桌面這張卡用的圖' : srcs[ch.id] ? '角色自己的頭像' : '角色還沒有頭像') + '</small></span><span class="q-bs">' +
          '<button type="button" data-a="ch" data-id="' + esc(ch.id) + '">換一張</button>' + (own ? '<button type="button" class="q-ghost" data-a="ch0" data-id="' + esc(ch.id) + '">用角色頭像</button>' : '') + '</span></div>';
      }
      bd.innerHTML = (chars.length ? '<div class="q-lab">展示哪一位</div><div class="q-who" role="group" aria-label="展示哪一位">' + who + '</div>' : '') +
        '<div class="q-lab">頭像</div>' + rows + '<p class="q-ft">「只給桌面用」的圖存在這台裝置，會跟著雲端存檔走；不會改到角色資料。</p>';
    }
    function sl(x) { return x ? x.scrollLeft : 0; }
    function repaint() { var w = bd.querySelector('.q-who'), s = sl(w); paint(); w = bd.querySelector('.q-who'); if (w) w.scrollLeft = s; }
    function changed() { if (typeof o.changed === 'function') { try { o.changed(); } catch (e) { /* 略過 */ } } }
    paint();
    // 頭像慢慢讀回來（/uploads 的要跟外殼拿），讀到就重畫
    chars.forEach(function (x) { A().src(x.avatar).then(function (u) { if (!u || !cur || cur.el !== el) return; srcs[x.id] = u; repaint(); }); });
    A().profile().then(function (p) { if (!cur || cur.el !== el) return; prof = p; if (p.name && o.me && !o.me.name) o.me.name = p.name; repaint(); });

    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a]') : null;
      if (!b || b.disabled) return;
      var a = b.getAttribute('data-a'), id = b.getAttribute('data-id'), c = load();
      if (a === 'x') { close(); return; }
      if (a === 'who') { c.who = id && byId[id] ? id : 'recent'; save(c); repaint(); changed(); return; }
      if (a === 'me0') { c.me = ''; save(c); repaint(); changed(); return; }
      if (a === 'ch0') { delete c.ch[id]; save(c); repaint(); changed(); return; }
      if (a === 'ch') {
        A().pick(320).then(function (d) {
          if (!d) return;
          var c2 = load(); delete c2.ch[id]; c2.ch[id] = d;
          if (!save(c2)) { toast('裝置空間不足，這張圖沒有存到'); return; }
          repaint(); changed();
        });
        return;
      }
      if (a === 'me') {
        A().pick(320).then(function (d) {
          if (!d) return;
          if (prof.raw) {   // 已經有個人頭像：只換桌面這張
            var c2 = load(); c2.me = d;
            if (!save(c2)) { toast('裝置空間不足，這張圖沒有存到'); return; }
            repaint(); changed(); return;
          }
          busy = 'me'; repaint();
          A().setProfile(d).then(function (url) {
            busy = ''; prof = { raw: url, src: d }; toast('頭像換好了，聊天室也會用這張');
            repaint(); changed();
          }, function (er) { busy = ''; repaint(); toast((er && er.message) || '沒有換成功'); });
        });
      }
    });
    var key = function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', key, true);
    cur = { el: el, key: key, back: document.activeElement };
    try { el.querySelector('#wdu-t').focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }

  window.WarmthDuo = { KEY: KEY, load: load, save: save, open: open, close: close };
})();
