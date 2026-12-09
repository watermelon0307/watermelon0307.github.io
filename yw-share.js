/*
 * yw-share.js — 新人見面禮的「轉發到 QQ／微信」條件（window.YWShare）
 *
 * 規則（使用者 12/09 決定）：轉發到 QQ 或微信就能領，對方不用註冊，偵測到有轉發就算一次。
 *   需要的次數由伺服器決定（/wallet、/plans 的 welcome.shares，環境變數 WARMTH_WELCOME_SHARES，預設 5；0＝不用轉發）。
 *
 * 怎麼「偵測」：瀏覽器拿不到 QQ／微信有沒有真的送出，所以用這幾個訊號：
 *   畫面上只有一顆「轉發」：有系統分享面板就用 system，沒有就用 link。
 *   system ─ navigator.share()（手機系統分享面板，可以挑微信、QQ）：成功回來就算；按取消（AbortError）不算
 *   link   ─ 複製「文字＋連結」，玩家自己切到 QQ／微信貼給朋友；切走 ≥3 秒再回來才算
 *   wechat ─ 先把連結複製起來，再打開微信（weixin://）；頁面切走 ≥3 秒再回來才算
 *   qq     ─ 打開 QQ 的分享頁（connect.qq.com/widget/shareqq）；同樣切走 ≥3 秒再回來才算
 *   每按一次最多算一次；5 秒內的重複紀錄只算一次。
 * 紀錄：localStorage「warmth.welcome.shares」= [{ at, via }]（最多留 30 筆）；領新人禮時 YWOfficial.welcome() 會一起送上去。
 *
 * API：
 *   YWShare.share(via)   → Promise<{ ok, via, count, need, copied? }>（via：'system' | 'link' | 'wechat' | 'qq'；沒給就挑最合適的）
 *   YWShare.count() / need() / setNeed(n) / list() / done()
 *   YWShare.link() / text()   分享出去的連結與文字
 *   YWShare.canSystem()       這台裝置有沒有系統分享面板
 *   YWShare.on(fn)            次數變了就通知（fn({ count, need, via })），回傳取消函式
 *   YWShare.reset()           清掉本機紀錄（測試用）
 */
(function () {
  'use strict';
  if (window.YWShare) return;
  var KEY = 'warmth.welcome.shares', NEEDK = 'warmth.welcome.shares.need', AWAY_MS = 3000, WAIT_MS = 10 * 60 * 1000, DEDUP_MS = 5000;
  var subs = [], pending = null;

  function read() { try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && typeof x.at === 'number'; }) : []; } catch (e) { return []; } }
  function write(a) { try { localStorage.setItem(KEY, JSON.stringify(a.slice(-30))); } catch (e) {} }
  function need() { try { var n = localStorage.getItem(NEEDK); if (n !== null && n !== '' && isFinite(+n)) return Math.max(0, Math.floor(+n)); } catch (e) {} return 5; }
  function setNeed(n) { n = Number(n); if (!isFinite(n)) return; try { localStorage.setItem(NEEDK, String(Math.max(0, Math.floor(n)))); } catch (e) {} fire(''); }
  function count() { return read().length; }
  function fire(via) { var o = { count: count(), need: need(), via: via }; subs.slice().forEach(function (f) { try { f(o); } catch (e) {} }); try { window.dispatchEvent(new CustomEvent('ywshare', { detail: o })); } catch (e) {} }
  function record(via) {
    var a = read(), now = Date.now(), last = a[a.length - 1];
    if (last && now - last.at < DEDUP_MS) return false;
    a.push({ at: now, via: via }); write(a); fire(via);
    try { if (window.YWTutorial) window.YWTutorial.emit('welcome_shared', { via: via, count: a.length }); } catch (e) {}
    return true;
  }

  function link() {
    var u; try { u = new URL('./', location.href); } catch (e) { return location.origin + '/'; }
    u.search = '?from=share'; u.hash = ''; return u.href;
  }
  function text() { return '我在玩《餘溫》，可以跟 AI 角色聊天、打電話的戀愛陪伴 App，一起來看看～'; }
  function canSystem() { return typeof navigator.share === 'function'; }
  function copy(s) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(s).then(function () { return true; }, function () { return legacy(s); }); } catch (e) {}
    return Promise.resolve(legacy(s));
  }
  function legacy(s) {
    try { var t = document.createElement('textarea'); t.value = s; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(t); t.select(); var ok = document.execCommand('copy'); t.remove(); return !!ok; } catch (e) { return false; }
  }
  function openUrl(u, blank) {
    try {
      if (blank) { var w = window.open(u, '_blank', 'noopener'); if (w) return true; }
      var a = document.createElement('a'); a.href = u; a.rel = 'noopener'; if (blank) a.target = '_blank'; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove(); return true;
    } catch (e) { return false; }
  }

  // 切走 ≥3 秒再回來＝偵測到轉發。等最多 10 分鐘；同時只等一個。
  function waitAway(via) {
    if (pending) pending.done({ ok: false, via: pending.via, count: count(), need: need(), why: 'replaced' });
    return new Promise(function (res) {
      var away = 0, timer = 0, p = { via: via };
      function off() { document.removeEventListener('visibilitychange', vis); window.removeEventListener('blur', blur); window.removeEventListener('focus', back); window.removeEventListener('pagehide', blur); window.removeEventListener('pageshow', back); clearTimeout(timer); if (pending === p) pending = null; }
      function done(r) { off(); res(r); }
      // 點進同頁的 iframe 也會觸發 blur：那時 document.hasFocus() 還是 true，不算切走
      function blur(e) { if (away) return; var t0 = Date.now(); if (e && e.type === 'blur') setTimeout(function () { if (!away && !document.hasFocus()) away = t0; }, 0); else away = t0; }
      function back() {
        if (!away || document.visibilityState === 'hidden') return;
        var gone = Date.now() - away; away = 0;
        if (gone >= AWAY_MS) { record(via); done({ ok: true, via: via, count: count(), need: need() }); }
      }
      function vis() { if (document.visibilityState === 'hidden') blur(); else back(); }
      p.via = via; p.done = done; pending = p;
      document.addEventListener('visibilitychange', vis); window.addEventListener('blur', blur); window.addEventListener('focus', back); window.addEventListener('pagehide', blur); window.addEventListener('pageshow', back);
      timer = setTimeout(function () { done({ ok: false, via: via, count: count(), need: need(), why: 'timeout' }); }, WAIT_MS);
    });
  }

  function share(via) {
    var u = link(), t = text();
    via = via || (canSystem() ? 'system' : 'link');
    if (via === 'system') {
      if (!canSystem()) return share('link');
      return navigator.share({ title: '餘溫', text: t, url: u }).then(function () {
        record('system'); return { ok: true, via: 'system', count: count(), need: need() };
      }, function (e) { return e && e.name === 'AbortError' ? { ok: false, via: 'system', count: count(), need: need(), why: 'cancel' } : share('link'); });
    }
    // 沒有系統分享面板（電腦、微信／QQ 內建瀏覽器）：複製「文字＋連結」，玩家自己切到 QQ／微信貼給朋友，回來就算
    if (via === 'link') {
      return copy(t + ' ' + u).then(function (ok) { return waitAway('link').then(function (r) { r.copied = ok; return r; }); });
    }
    if (via === 'qq') {
      var q = 'https://connect.qq.com/widget/shareqq/index.html?url=' + encodeURIComponent(u) + '&title=' + encodeURIComponent('餘溫') + '&desc=' + encodeURIComponent(t) + '&summary=' + encodeURIComponent(t) + '&site=' + encodeURIComponent('餘溫');
      var w = waitAway('qq'); openUrl(q, true); return w;
    }
    // 微信：網頁沒辦法直接帶內容進微信，先複製「文字＋連結」，打開微信後貼給朋友
    return copy(t + ' ' + u).then(function (ok) {
      var w = waitAway('wechat'); openUrl('weixin://', false);
      return w.then(function (r) { r.copied = ok; return r; });
    });
  }

  window.YWShare = {
    share: share, count: count, need: need, setNeed: setNeed, list: read, link: link, text: text, canSystem: canSystem, copy: copy,
    done: function () { return count() >= need(); },
    on: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} fire(''); },
    _record: record
  };
})();
