/* 營運方送的禮物（主畫面最上層）
   營運後台「贈送」送出的禮物（虹幣、會員 N 天、日卡）：登入後打開 App、或回到 App 時問一次後端（GET /llm/gifts），
   有還沒領的就跳一張禮物卡。按「收下」才入帳（POST /llm/gifts/claim；後端同一份只給領一次），按「等一下再說」下次打開會再出現。
   贈品都是 App 內的權益：虹幣是「贈送虹幣」，不能提現、不能換成現金。
   不會蓋在開機遮罩、開場、登入、官方公告、內測歡迎卡上面（跟 yw-notice.js 用一樣的判斷）。
   後端：supabase/migrations/20261226_warmth_ops_monitor_gifts.sql；還沒開通時什麼都不顯示。
   window.YWGift：check()（馬上問一次）、open(list)、tierName(id) */
(function () {
  'use strict';
  var W = window;
  if (W.YWGift) return;
  try { if (W.top !== W) return; } catch (e) { return; }

  var TIER = { lite: '晨曦', plus: '微光', twilight: '暮光', premium: '星語', pro: '星環', infinity: '無垠' };
  function cfg() { return W.YOWEN_AUTH_CONFIG || {}; }
  function base() { var u = String(cfg().supabaseUrl || '').replace(/\/+$/, ''); return u ? u + '/functions/v1/llm' : ''; }
  // A token left in storage after logout does not authorize this page.
  // Ask the authenticated provider for the same owner before every request.
  var epoch = 0, owner = '', route = '', operation = null;
  function signedIn() {
    try {
      var auth = W.YowenID, profile = W.YWIdn, lock = W.ywLock;
      if (!auth || typeof auth.session !== 'function' || typeof auth.accessToken !== 'function' ||
          (auth.mode && auth.mode !== 'supabase')) return '';
      var id = auth.session()?.id;
      if (!id || (profile?.account && profile.account !== id) || profile?.isCurrent?.() === false ||
          lock?.ready?.() === false || lock?.writable?.() === false) return '';
      return id;
    } catch (_) { return ''; }
  }
  function current(generation) {
    return generation === epoch && !!owner && owner === signedIn() && !!route && route === base();
  }
  async function call(path, body, generation) {
    if (!current(generation)) return null;
    var ctrl = new AbortController(), timer;
    operation = ctrl;
    // Bound both the credential wait and the body read. A late credential
    // must never start a second claim after the original attempt timed out.
    async function send() {
      var tk = await W.YowenID.accessToken({ profileOwner: owner });
      if (!tk || ctrl.signal.aborted || !current(generation)) return null;
      var r = await W.fetch(route + path, {
        method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk },
        body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ctrl.signal
      });
      var j = await r.json().catch(function () { return null; });
      return { ok: r.ok, status: r.status, j: j || {} };
    }
    try {
      var stopped = new Promise(function (_, reject) {
        ctrl.signal.addEventListener('abort', function () { reject(new Error('Gift request stopped')); }, { once: true });
        timer = setTimeout(function () { ctrl.abort(); }, 18000);
      });
      return await Promise.race([send(), stopped]);
    } finally {
      clearTimeout(timer);
      if (operation === ctrl) operation = null;
    }
  }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nf(n) { return Number(n || 0).toLocaleString('en-US'); }
  function what(g) {
    var l = [];
    if (g.coins > 0) l.push(nf(g.coins) + ' 贈送虹幣');
    if (g.member_tier) l.push((TIER[g.member_tier] || g.member_tier) + '會員 ' + g.member_days + ' 天');
    if (g.pass_tier) l.push((TIER[g.pass_tier] || g.pass_tier) + '日卡（24 小時）');
    return l.join('＋');
  }
  function until(t) { var d = new Date(t); return isNaN(d) ? '' : (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }

  // ---------- 畫面 ----------
  var CSS = '#ywgift{position:fixed;inset:0;z-index:2147483050;display:flex;align-items:center;justify-content:center;padding:18px;font:400 14px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#E8EDF6}' +
    '#ywgift .dim{position:absolute;inset:0;background:radial-gradient(60% 40% at 50% 35%,rgba(205,181,138,.18),transparent 70%),rgba(4,7,14,.82)}' +
    '#ywgift .cd{position:relative;box-sizing:border-box;width:min(360px,100%);max-height:calc(100dvh - 36px);overflow:auto;padding:26px 20px 18px;border-radius:28px;text-align:center;background:linear-gradient(180deg,#1B2236,#121827);box-shadow:inset 0 0 0 1px rgba(205,181,138,.32),0 30px 80px -20px rgba(0,0,0,.7)}' +
    '#ywgift .bx{width:64px;height:64px;margin:0 auto 10px;border-radius:20px;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#F6EBD0,#CDB58A);color:#3A2A10}' +
    '#ywgift small{display:block;font-size:11px;letter-spacing:.3em;color:#CDB58A}#ywgift h2{margin:4px 0 6px;font:600 20px/1.4 "Noto Serif TC",serif;letter-spacing:.08em;color:#F6EBD0}' +
    '#ywgift .what{margin:12px 0 6px;padding:12px;border-radius:16px;font-size:17px;font-weight:700;color:#F6EBD0;background:rgba(205,181,138,.1);box-shadow:inset 0 0 0 1px rgba(205,181,138,.25)}' +
    '#ywgift .msg{margin:10px 0 4px;font-size:14.5px;color:#DCE3F0;white-space:pre-wrap;word-break:break-word}#ywgift .fine{margin:8px 0 0;font-size:12px;color:#93A0B8}' +
    '#ywgift .err{margin:10px 0 0;font-size:13px;color:#F0A39A}#ywgift .done{margin:10px 0 0;font-size:14px;color:#9FE0C4;font-weight:700}' +
    '#ywgift button{display:block;width:100%;min-height:48px;margin-top:10px;border:0;border-radius:24px;font:700 15px inherit;font-family:inherit;letter-spacing:.12em;cursor:pointer}' +
    '#ywgift .pri{color:#14110A;background:linear-gradient(120deg,#F6EBD0,#CDB58A)}#ywgift .pri:disabled{opacity:.6;cursor:default}' +
    '#ywgift .ghost{color:#C9D3E6;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}' +
    '#ywgift button:focus-visible{outline:2px solid #F6EBD0;outline-offset:3px}';
  var list = [], idx = 0, el = null;
  function open(l) {
    if (!Array.isArray(l) || !l.length || document.getElementById('ywgift')) return;
    list = l.slice(); idx = 0;
    if (!document.getElementById('ywgift-css')) { var st = document.createElement('style'); st.id = 'ywgift-css'; st.textContent = CSS; document.head.appendChild(st); }
    el = document.createElement('div'); el.id = 'ywgift'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ywgift-t');
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    document.body.appendChild(el);
    draw();
  }
  function draw(state, msg) {
    var g = list[idx]; if (!g || !el) return;
    el.innerHTML = '<div class="dim"></div><div class="cd"><div class="bx" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5S10.5 3.5 8 3.8 6.6 7.5 12 7.5zM12 7.5s1.5-4 4-3.7 1.4 3.7-4 3.7z"/></svg></div>' +
      '<small>WARMTH · GIFT' + (list.length > 1 ? '　' + (idx + 1) + ' / ' + list.length : '') + '</small><h2 id="ywgift-t">餘溫送你一份禮物</h2>' +
      '<div class="what">' + esc(what(g)) + '</div>' + (g.message ? '<p class="msg">「' + esc(g.message) + '」</p>' : '') +
      '<p class="fine">' + (g.expires_at ? '請在 ' + until(g.expires_at) + ' 前收下。' : '') + '這是 App 裡的權益，不能換成現金。</p>' +
      (state === 'done' ? '<p class="done" role="status">收下了！' + (g.coins > 0 ? '虹幣已經放進錢包。' : '已經開通。') + '</p>' : '') +
      (state === 'err' ? '<p class="err" role="alert">' + esc(msg) + '</p>' : '') +
      (state === 'done' ? '<button type="button" class="pri" data-g="next">' + (idx + 1 < list.length ? '看下一份' : '好') + '</button>'
        : '<button type="button" class="pri" data-g="claim"' + (state === 'busy' ? ' disabled' : '') + '>' + (state === 'busy' ? '收下中…' : '收下') + '</button><button type="button" class="ghost" data-g="later">等一下再說</button>') + '</div>';
    var b = el.querySelector('.pri'); try { b.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  var claiming = null, dismiss = 0;
  function close() {
    clearTimeout(dismiss);
    if (el) { el.remove(); el = null; }
    list = [];
    idx = 0;
  }
  async function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-g]'); if (!b || b.disabled) return;
    if (!current(epoch)) { reset(); return; }
    var a = b.getAttribute('data-g'), g = list[idx];
    if (a === 'later') { close(); return; }
    if (a === 'next') { idx++; if (idx < list.length) draw(); else close(); return; }
    if (a !== 'claim' || !g || claiming) return;
    var card = el, generation = epoch;
    claiming = card;
    draw('busy');
    try {
      var r = await call('/gifts/claim', { id: g.id }, generation);
      if (!current(generation)) return;
      if (r && r.ok && r.j.ok === true && (!r.j.gift || String(r.j.gift.id) === String(g.id))) {
        if (card === el) draw('done');
        W.dispatchEvent(new CustomEvent('yw-gift-claimed', { detail: { gift: g, already: !!r.j.already } }));
      } else if (card === el) {
        if (!r) { draw('err', '要先登入才能收下'); return; }
        if (r.status === 410 || r.status === 400) {
          draw('err', r.j.error || '這份禮物已經不能領了');
          // Keep the failed item selected while its error is visible.
          // Otherwise tapping again could claim the next, unseen gift.
          el.querySelector('[data-g="claim"]').disabled = true;
          dismiss = setTimeout(function () {
            if (card !== el || !current(generation)) return;
            idx++;
            if (idx < list.length) draw(); else close();
          }, 2400);
        } else draw('err', '還沒確認是否入帳，等一下再試一次');
      }
    } catch (_) {
      if (card === el && current(generation)) draw('err', '連不上，請稍後確認是否入帳');
    } finally {
      if (claiming === card) claiming = null;
    }
  }

  // ---------- 什麼時候問 ----------
  function blocked() {
    var h = document.documentElement.classList;
    if (h.contains('wos-boot') || h.contains('wos-dreaming')) return true;
    if (document.getElementById('wos-splash') || document.getElementById('ywlock') || document.querySelector('.wos-opening.front, .yid-gate, .wos-inst-wrap, .wos-inst-card, #ywcl.on, #ywclo.on, .wos-moving, .wos-slash')) return true;
    if (document.getElementById('ywn') || document.getElementById('ywcn')) return true;    // 官方公告、聊天告知還開著：等它關掉
    var os = W.WarmthOS;
    if (os && h.contains('wos-on') && os.homeReady === false) return true;
    return false;
  }
  var askedAt = 0, checking = null, waiting = null, readyTimer = 0, showTimer = 0, retries = 0;
  function reset() {
    epoch++;
    if (operation) operation.abort();
    operation = null;
    clearTimeout(readyTimer);
    clearTimeout(showTimer);
    checking = waiting = claiming = null;
    owner = route = '';
    askedAt = retries = 0;
    close();
  }
  function bind() {
    var user = signedIn(), url = base();
    if (owner !== user || route !== url) {
      reset();
      owner = user;
      route = url;
    }
    return !!user && !!url;
  }
  function arm(ms) {
    clearTimeout(readyTimer);
    readyTimer = setTimeout(function () { check(false); }, ms);
  }
  function tutorial() {
    var view = W.WarmthOS?.current;
    return view === 'FirstChat' || view === 'Onboarding' || !!W.YWTutorial?.running;
  }
  // Keep automatic checks on the desktop. A response started there can
  // arrive in a chat, an incoming call or the lesson. Do not poll that page.
  function away() {
    var os = W.WarmthOS;
    return tutorial() || document.hidden || !!(os && (os.depth > 0 ||
      (os.visible && os.current && os.homePage && os.current !== os.homePage)));
  }
  function suspend() {
    clearTimeout(readyTimer);
    clearTimeout(showTimer);
    if (waiting) { waiting = null; askedAt = 0; }
    if (tutorial() && el) close();
  }
  function check(force) {
    if (!bind() || el || claiming || away() || navigator.onLine === false) return Promise.resolve([]);
    if (checking) return checking;
    if (waiting) return Promise.resolve(waiting);
    if (!force && Date.now() - askedAt < 10 * 60000) return Promise.resolve([]);
    clearTimeout(readyTimer);
    var generation = epoch;
    askedAt = Date.now();
    function retry() {
      // No timer loop while signed out, hidden, offline or without a writer.
      if (current(generation)) {
        askedAt = 0;
        if (++retries <= 2) arm(retries * 15000);
      }
      return [];
    }
    var pending = call('/gifts', null, generation).then(function (r) {
      if (!current(generation)) return [];
      if (!r || r.status >= 500) return retry();
      retries = 0;
      var l = r.ok && Array.isArray(r.j.list) ? r.j.list : [];
      if (l.length) show(l, generation, 0);
      return l;
    }, retry).finally(function () { if (checking === pending) checking = null; });
    checking = pending;
    return pending;
  }
  function show(l, generation, n) {
    if (!current(generation)) return;
    if (away() || n >= 120) { waiting = null; askedAt = 0; return; }
    if (blocked()) {
      waiting = l;
      showTimer = setTimeout(function () { show(l, generation, n+1); }, 1000);
      return;
    }
    waiting = null;
    open(l);
  }
  function resume() { if (!document.hidden) arm(4000); }
  arm(4000);
  for (var name of ['yowen:logout', 'yw:owner-leaving', 'yw:writer-paused'])
    document.addEventListener(name, reset);
  document.addEventListener('yowen:authenticated', function () { bind(); resume(); });
  document.addEventListener('yw:writer-ready', resume);
  document.addEventListener('visibilitychange', function () {
    if (owner && !current(epoch)) reset();
    if (away()) suspend();
    else check(false);
  });
  W.addEventListener('storage', function () { if (owner && !current(epoch)) reset(); });
  function onFront() {
    if (away()) { suspend(); return; }
    if (!askedAt && !checking && !waiting && !claiming && !el && signedIn()) resume();
  }
  W.addEventListener('wos:front', onFront);
  W.addEventListener('yw-tutorial', function (e) {
    if (['start','finish','pause','stop','skipAll'].includes(e.detail?.type)) onFront();
  });
  W.addEventListener('online', resume);
  W.addEventListener('pagehide', reset);
  W.addEventListener('pageshow', function (e) { if (e.persisted) resume(); });

  W.YWGift = { check: check, open: function (items) { if (bind() && !tutorial() && !checking && !waiting && !claiming) open(items); }, tierName: function (t) { return TIER[t] || t; } };
})();
