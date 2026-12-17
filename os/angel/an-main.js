/* ANGEL.NET 2 · 啟動與分頁（an-main.js）：分頁（動態／追蹤／社群／事件／帳號）、載入首頁、背景更新（POST /api/an/tick，
 * 看得到這一頁時每 5 分鐘一次；一次最多一個模型呼叫，由後端照頻率和安靜時段把關）、頂部狀態、橫幅（離線、暫停、安靜時段、
 * 沒有模型、角色為什麼沒寫成：哪一類額度用完、金鑰、網路…，原因由後端 yw-angel.js 整理成 S.model.notice）、未讀數、返回。
 * 失敗不會自動連續重試：橫幅上的「再試一次」要你自己按。
 * 別的 App 指定要打開的個人頁（sessionStorage「an:open」，TA 的手機「動態」用）。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC, S = AN.S;
  var TABS = [['feed', '動態', IC.feed], ['follow', '追蹤', IC.follow], ['comm', '社群', IC.comm], ['events', '事件', IC.event], ['people', '帳號', IC.people]];
  var nav = document.getElementById('annav'), banner = document.getElementById('anbanner'), stat = document.getElementById('anstat'), dot = document.getElementById('andot');
  var fab = AN.root.querySelector('.an-fab'), bell = AN.root.querySelector('[data-a="notes"]');
  var noop = function () {};
  try { var t0 = sessionStorage.getItem('an:tab'); if (TABS.some(function (t) { return t[0] === t0; })) S.tab = t0; } catch (e) { /* 略過 */ }

  // ---------- 分頁 ----------
  function paintNav() {
    nav.innerHTML = TABS.map(function (t) {
      var on = S.tab === t[0];
      return '<button type="button" role="tab" id="an-tab-' + t[0] + '" aria-controls="anmain" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-a="tab" data-tab="' + t[0] + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>';
    }).join('');
    AN.main.setAttribute('aria-labelledby', 'an-tab-' + S.tab);
  }
  // Keep one fragment per timeline while the user visits another tab. No
  // subscriptions or animation run on a detached fragment.
  const saved=new Map();
  AN.invalidateTabs=()=>saved.clear();
  function timeline(tab){return tab==='feed' || tab==='follow';}
  function setTab(t) {
    if (!TABS.some(function (x) { return x[0] === t; })) return;
    if(t===S.tab) { AN.main.scrollTo({top:0,behavior:AN.reduce()?'auto':'smooth'}); return; }
    ++seq;
    AN.stopFeed();
    if(timeline(S.tab) && AN.main.querySelector(':scope > .an-list')) {
      const top=AN.main.scrollTop, fragment=document.createDocumentFragment();
      fragment.append(...AN.main.childNodes);
      saved.set(S.tab,{fragment,top,stamp:Date.now()});
    }
    S.tab = t;
    try { sessionStorage.setItem('an:tab', t); } catch (e) { /* 略過 */ }
    nav.querySelectorAll('[role="tab"]').forEach(function (b) { var on = b.getAttribute('data-tab') === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    AN.main.setAttribute('aria-labelledby', 'an-tab-' + t);
    const prior=saved.get(t);
    saved.delete(t);
    if(prior && Date.now()-prior.stamp<300000){
      AN.main.replaceChildren(prior.fragment);
      AN.main.scrollTop=prior.top;
      AN.watchFeed(true);
      return;
    }
    AN.main.scrollTop = 0;
    render(t);
  }
  AN.on('tab', function (el) { setTab(el.getAttribute('data-tab')); });
  nav.addEventListener('keydown', function (e) {
    var k = e.key, i = TABS.findIndex(function (t) { return t[0] === S.tab; }), n = TABS.length;
    var j = k === 'ArrowRight' || k === 'ArrowDown' ? (i + 1) % n : k === 'ArrowLeft' || k === 'ArrowUp' ? (i + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); setTab(TABS[j][0]);
    var b = nav.querySelector('[data-tab="' + TABS[j][0] + '"]'); if (b) b.focus();
  });

  // ---------- 畫內容：先畫在畫面外，畫好才換上（不閃、切太快時只留最後一次） ----------
  var seq = 0, homeSeq=0;
  function refreshHome() {
    const id=++homeSeq;
    return AN.api('/api/an/home').then(function (h) {
      if(id!==homeSeq) return h;
      S.home = h; S.cfg = h.cfg; S.me = h.me; S.unread = h.unread; S.model = h.model; S.quiet = h.quiet; S.accounts = h.accounts;
      chrome();
      return h;
    });
  }
  function render(tab, quiet, initialHome) {
    var my = ++seq, el = AN.main, tmp = document.createElement('div'), top = el.scrollTop;
    if (!quiet || !el.firstChild) el.innerHTML = AN.skel(3);
    var p = tab === 'feed' ? (initialHome?Promise.resolve(initialHome):refreshHome()).then(function (h) { if(my===seq) AN.renderFeed(tmp, h, 'feed'); })
      : tab === 'follow' ? AN.api('/api/an/feed?tab=follow').then(function (r) { if(my===seq) AN.renderFeed(tmp, { feed: r.posts, more: r.more, moreId:r.moreId, accounts: S.accounts }, 'follow'); })
      : tab === 'comm' ? AN.renderComms(tmp)
      : tab === 'events' ? AN.renderEvents(tmp)
      : AN.renderPeople(tmp);
    return p.then(function () {
      if (my !== seq) return;
      el.replaceChildren.apply(el, Array.prototype.slice.call(tmp.childNodes));
      if (quiet) el.scrollTop = top;
      AN.watchFeed(true);
      AN.pruneFeed(Array.from(saved.values(),value=>value.fragment));
      return true;
    }).catch(function (e) {
      if (my !== seq) return;
      if (quiet && el.firstChild && !el.querySelector('.an-skel, .an-state')) { AN.toast('沒有更新成功：' + AN.why(e)); return; }
      el.innerHTML = AN.fail(e, 'reload');
    });
  }
  AN.reload = function (quiet) {
    saved.clear();
    const tab=S.tab, current=seq;
    var p = S.tab === 'feed' ? Promise.resolve() : refreshHome().catch(noop);
    return p.then(function () { if(current===seq && tab===S.tab) return render(tab, quiet); });
  };
  AN.on('reload', function () { render(S.tab); });
  AN.on('fresh', function () { render(S.tab, true).then(function (ok) { if(ok) AN.main.scrollTo({ top: 0, behavior: AN.reduce() ? 'auto' : 'smooth' }); }); });

  // ---------- 狀態、橫幅、未讀 ----------
  // 後端給的 notice：{ kind, title, text, acts, at }；acts 是按鈕（都真的能用；沒有外殼可以換頁時不放換頁的按鈕）
  var FIX = { quota: '查看額度', ledger: '核對明細', topup: '去充值', ai: '去設定 AI', login: '重新登入', retry: '再試一次' };
  function noticeHTML(n) {
    var acts = (n.acts || []).filter(function (a) { return FIX[a] && (a === 'retry' || a === 'login' || W.go); }).map(function (a) {
      if (a !== 'retry') return '<button type="button" data-a="fix-' + a + '">' + FIX[a] + '</button>';
      return S.ticking ? '<button type="button" data-a="tick" disabled aria-busy="true">正在更新…</button>' : '<button type="button" data-a="tick">' + FIX.retry + '</button>';
    });
    return svg(IC.info) + '<span class="an-bt"><b>' + esc(n.title) + '</b>' + (n.at ? '<small> · ' + esc(AN.when(n.at)) + '</small>' : '') + '<br>' + esc(n.text) +
      (acts.length ? '<span class="an-bacts">' + acts.join('') + '</span>' : '') + '</span>';
  }
  function chrome() {
    var c = S.cfg || {}, m = S.model || {}, h = '', btn = '';
    // 頂部小字
    if (!AN.LIVE) stat.textContent = '沒有接上餘溫';
    else if (S.syncing) stat.textContent = '正在整理角色帳號…';
    else if (S.ticking && S.firstTick) stat.textContent = '正在看看大家在做什麼…';
    else if (S.home) stat.textContent = (S.accounts || 0) + ' 個 AI 角色帳號' + (c.freq === 'off' ? ' · 生成暫停' : m.ready && m.cap ? ' · 今天生成 ' + m.used + '/' + m.cap + ' 次' : '');
    // 橫幅（一次只放最要緊的一個）
    if (navigator.onLine === false) { h = svg(IC.wifi) + '<span>目前離線：可以瀏覽和發文，角色要等連上網才會寫新內容。</span>'; }
    else if (AN.LIVE && S.home) {
      if (c.freq === 'off') { h = svg(IC.info) + '<span>生成已暫停：角色不會寫新內容，城市新聞和限時動態也不更新。</span>'; btn = '<button type="button" data-a="settings">設定</button>'; }
      else if (S.quiet) { h = svg(IC.moon) + '<span>安靜時段（' + esc(c.quiet.from) + '–' + esc(c.quiet.to) + '）：角色先不發新內容，也不通知你。</span>'; btn = '<button type="button" data-a="settings">設定</button>'; }
      else if (c.ai === false) { h = svg(IC.info) + '<span>模型生成已關閉：只會依資料整理城市新聞和限時動態。</span>'; btn = '<button type="button" data-a="settings">設定</button>'; }
      else if (!m.ready) { h = noticeHTML(m.notice || { title: '還沒有可用的模型', text: '城市新聞和限時動態照常整理，角色要等設定好模型才會寫貼文和留言。', acts: ['ai'] }); }
      else if (S.tickErr) { h = svg(IC.info) + '<span>剛剛沒有更新成功：' + esc(AN.why(S.tickErr)) + '</span>'; btn = '<button type="button" data-a="tick"' + (S.ticking ? ' disabled aria-busy="true">正在更新…' : '>再試一次') + '</button>'; }
      else if (m.notice) { h = noticeHTML(m.notice); }   // 角色上次為什麼沒寫成（額度、金鑰、網路…）
    }
    banner.innerHTML = h + btn; banner.hidden = !h;
    // 未讀
    var n = S.unread || 0;
    dot.hidden = !n; dot.textContent = n > 99 ? '99+' : n ? String(n) : '';
    bell.setAttribute('aria-label', n ? '通知（' + n + ' 則未讀）' : '通知');
    fab.hidden = !AN.LIVE;
  }
  AN.onUnread = chrome;
  AN.onCfg = function () { chrome(); planTick(); if(S.tab==='feed') render('feed',true); else refreshHome().catch(noop); };
  // 橫幅上的按鈕：跟聊天室錯誤卡去同樣的地方（os/chat-err.js）
  function go(page, fallback) { try { if (W.go) { W.go(page); return; } } catch (e) { /* 改用提示 */ } AN.toast(fallback); }
  function store(page, fallback) {
    if (W.isCurrentProfile && W.isCurrentProfile() === false) { AN.toast('帳號已經切換，請重新打開 ANGEL.NET'); return; }
    go(page, fallback);
  }
  AN.on('fix-ai', function () { go('AI.html', '到餘溫的「AI 設定」選一個模型'); });
  AN.on('model', function () { go('AI.html', '到餘溫的「AI 設定」選一個模型'); });
  AN.on('fix-quota', function () { store('Store.html#usage', '到「餘溫商城 → 用量」查看額度'); });
  AN.on('fix-ledger', function () { store('Store.html#wallet-chat-bill', '到「餘溫商城 → 錢包」核對明細'); });
  AN.on('fix-topup', function () { store('Store.html#topup', '到「餘溫商城 → 充值」'); });
  AN.on('fix-login', function () {
    // 登入在開場畫面（index.html 設定的 YOWEN_GATE_URL）；登入完會回到餘溫
    try { var T = window.top || window; T.location.assign(T.YOWEN_GATE_URL || new URL('intro/', T.location.href).href); } catch (e) { AN.toast('重新整理之後登入，再回來按「再試一次」'); }
  });
  window.addEventListener('online', function () { chrome(); tick(); });
  window.addEventListener('offline', chrome);

  // ---------- 背景更新 ----------
  var lastTick = 0, tickTimer;
  function active(){return !document.hidden && !document.documentElement.matches('.wos-parked,.wos-covered');}
  function tick(o) {
    if (!AN.LIVE || S.ticking || !active()) return Promise.resolve(null);
    S.ticking = true; lastTick = Date.now(); chrome();
    const tasks=window.WarmthFluid?.tasks;
    const execute=signal=>active() && (o?.force || S.cfg?.freq!=='off')
      ? AN.api('/api/an/tick',o || {},'POST',signal) : null;
    const promise=tasks ? tasks.run(execute,{owner:document,key:'angel-tick',tag:'angel',priority:o?.force ? 2 : 4,
      timeout:120000,disposable:!o?.force}) : Promise.resolve().then(()=>execute());
    return promise.then(function (r) {
      if (!r || !active()) return null;
      S.tickErr = null; S.lastTick = r;
      if (r.model) S.model = r.model;   // 今天用了幾次、這次為什麼沒寫成（沒有變動也要更新橫幅）
      var changed = r && (r.made || r.stories || r.likes || r.ai || r.news);
      if (!changed) return r;
      // 正在往下看時不要把內容換掉：顯示「有新動態」讓使用者自己點
      if (S.tab === 'feed' && AN.main.scrollTop > 160 && !AN.sheetOpen()) {
        if (!AN.main.querySelector('.an-new')) AN.main.insertAdjacentHTML('afterbegin', '<button type="button" class="an-new" data-a="fresh">有新動態</button>');
        return refreshHome().catch(noop).then(function () { return r; });
      }
      return AN.reload(true).then(function () { return r; });
    }).catch(function (e) { if(e.name!=='AbortError') S.tickErr = e; return null; }).then(function (r) { S.ticking = false; S.firstTick = false; chrome(); return r; });
  }
  AN.on('tick', function () { S.tickErr = null; tick({ force: true }); });   // 「再試一次」：你按了才試，不受間隔限制（每天的次數上限照算）
  AN.tick = tick;
  // 從 AI 設定、商城回來：重新看一次模型的狀態；剛設定好模型就馬上更新一次
  function recheck() {
    var m = S.model;
    if (!AN.LIVE || !S.home || !active() || !m || !m.notice || S.ticking) return;
    refreshHome().then(function (h) { if (h && h.model && h.model.ready && !m.ready) tick(); }).catch(noop);
  }
  function planTick() {
    clearTimeout(tickTimer);
    if(!active() || !AN.LIVE || !S.home || S.cfg?.freq==='off') return;
    const delay=lastTick ? Math.max(250,300000-(Date.now()-lastTick)) : 600;
    tickTimer=setTimeout(()=>{ if(active()) tick().finally(planTick); },delay);
  }
  for(const type of ['visibilitychange','wos:shown','wos:uncovered','wos:hidden','wos:covered']) {
    document.addEventListener(type,planTick);
  }
  for(const type of ['visibilitychange','wos:shown','wos:uncovered']) document.addEventListener(type,recheck);
  window.addEventListener('pagehide',()=>{ clearTimeout(tickTimer); AN.stopFeed(); });
  window.addEventListener('pageshow',e=>{if(e.persisted){ AN.watchFeed(true); planTick(); }});

  // ---------- 返回：先收起最上面的抽屜、側欄，再離開 ----------
  AN.on('back', function () { if (AN.closeSheet()) return; if (AN.closeAside()) return; if (W.back) W.back(); else history.back(); });
  if (W && typeof W.handleBack === 'function') {
    var hb = W.handleBack;
    W.handleBack = function () { if (AN.closeSheet()) return true; if (AN.closeAside()) return true; return hb.apply(this, arguments); };
  }

  // ---------- 從別的 App 直接打開某個帳號的個人頁 ----------
  // TA 的手機「動態」→「在 ANGEL.NET 打開」：sessionStorage「an:open」＝{ account: 角色 id }。只用一次（讀到就清掉）；
  // 第一次打開等帳號整理好、首頁畫出來之後才開；這一頁已經開著（外殼留著）就在回到前景時開。帳號不存在時個人頁自己會說找不到。
  var booted = false;
  function takeOpen() {
    var raw = null, o = null;
    try { raw = sessionStorage.getItem('an:open'); if (raw != null) sessionStorage.removeItem('an:open'); } catch (e) { raw = null; }
    if (!raw) return '';
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    var id = o && typeof o.account === 'string' ? o.account.trim() : '';
    return id && id.length <= 120 ? id : '';
  }
  function openPending() {
    if (!booted) return;
    var id = takeOpen();
    if (id && typeof AN.openProfile === 'function') AN.openProfile(id);
  }
  document.addEventListener('wos:shown', openPending);
  document.addEventListener('wos:uncovered', openPending);   // ANGEL.NET 本來就開在下面一層，蓋在上面的畫面關掉時

  // ---------- 啟動 ----------
  paintNav();
  chrome();
  if (!AN.LIVE) {
    AN.main.innerHTML = '<div class="an-state"><h3>請從餘溫打開</h3><p>ANGEL.NET 要在餘溫裡打開，才連得到你的角色和資料。現在是單獨打開這一頁，所以沒有內容可以顯示。</p><button type="button" class="an-btn ghost sm" data-a="home">回主畫面</button></div>';
    nav.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    AN.root.querySelectorAll('[data-a="notes"], [data-a="settings"]').forEach(function (b) { b.disabled = true; });
    return;
  }
  AN.main.innerHTML = AN.skel(3);
  S.firstTick = true;
  refreshHome().then(function (h) {
    if (h.seeded) { render(S.tab, true,h); planTick(); booted = true; openPending(); return; }
    // 第一次打開：先把角色整理成帳號（不呼叫模型，很快），畫出來，再在背景寫第一批內容
    S.syncing = true; chrome();
    AN.main.innerHTML = '<div class="an-state"><h3>正在建立角色帳號</h3><p>第一次打開：把你的角色、他們之間的關係和興趣整理成帳號，幾秒就好。</p></div>' + AN.skel(2);
    return AN.api('/api/an/tick', { sync: true, syncOnly: true }).catch(noop).then(function () { S.syncing = false; return render(S.tab, true); }).then(function () { planTick(); booted = true; openPending(); });
  }).catch(function (e) {
    AN.main.innerHTML = AN.fail(e, 'reload');
    stat.textContent = '沒有載入成功';
  });
})();
