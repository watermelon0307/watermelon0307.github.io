/* ANGEL.NET 2 · 啟動與分頁（an-main.js）：分頁（動態／追蹤／社群／〔直播〕／事件／帳號）、我的空間入口（頂部頭像）、
 * 深連結（?u=／?c=／?r=，和開著時的 sessionStorage「an:open」）、載入首頁、背景更新（POST /api/an/tick，
 * 看得到這一頁時每 5 分鐘一次；一次最多一個模型呼叫，由後端照頻率和安靜時段把關）、頂部狀態、橫幅（離線、暫停、安靜時段、
 * 沒有模型、角色為什麼沒寫成：哪一類額度用完、金鑰、網路…，原因由後端 yw-angel.js 整理成 S.model.notice）、未讀數、返回。
 * 失敗不會自動連續重試：橫幅上的「再試一次」要你自己按。
 * 別的 App 指定要打開的個人頁、社群（深連結，見下面「深連結」一段）。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC, S = AN.S;
  // 分頁只由這裡決定（其他功能不自己加分頁）。「直播」分頁有三個子頁：直播・電台・深夜故事。
  // 聊天內的角色動態不先啟動電台、音訊和直播。分頁和房間連結共用同一次載入。
  var TABS = [['feed', '動態', IC.feed], ['follow', '追蹤', IC.follow], ['comm', '社群', IC.comm],
    ['live', '直播', IC.live, [['live', '直播'], ['fm', '電台'], ['night', '深夜故事']]],
    ['events', '事件', IC.event], ['people', '帳號', IC.people]];
  var SUBS = {}, sub = {};   // SUBS['live:fm'] = { render }；sub.live＝這個分頁現在看哪一個子頁
  var nav = document.getElementById('annav'), banner = document.getElementById('anbanner'), stat = document.getElementById('anstat'), dot = document.getElementById('andot');
  var fab = AN.root.querySelector('.an-fab'), bell = AN.root.querySelector('[data-a="notes"]'), meBtn = document.getElementById('anme');
  var noop = function () {};
  const liveAssets = document.getElementById('an-live-assets')?.content;
  const loaded = new Map();
  let mediaReady = !liveAssets, mediaPending;
  function loadAsset(source) {
    const script = source.localName === 'script';
    const url = script ? source.getAttribute('src') : source.getAttribute('href');
    if (!loaded.has(url)) loaded.set(url, new Promise((resolve, reject) => {
      const node = document.createElement(script ? 'script' : 'link');
      if (script) node.src = url;
      else { node.rel = 'stylesheet'; node.href = url; }
      node.onload = () => resolve();
      node.onerror = () => {
        node.remove();
        loaded.delete(url);
        reject(new Error('無法載入直播與電台，請檢查網路再試一次。'));
      };
      document.head.append(node);
    }));
    return loaded.get(url);
  }
  function ensureMedia() {
    if (mediaReady) return Promise.resolve();
    if (mediaPending) return mediaPending;
    // Download in parallel, execute in dependency order. Retrying a failed
    // asset must not install a second set of player or visibility handlers.
    const scripts = Array.from(liveAssets.querySelectorAll('script'));
    const hints = scripts.slice(1).map(source => {
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = source.getAttribute('src');
      document.head.append(link);
      return link;
    });
    const styles = Array.from(liveAssets.querySelectorAll('link'), loadAsset);
    const install = async () => { for (const source of scripts) await loadAsset(source); };
    mediaPending = Promise.all([...styles, install()]).then(() => {
      if (!AN.room || !AN.fm || !SUBS['live:live']) throw new Error('直播與電台尚未就緒。');
      mediaReady = true;
    }).finally(() => {
      hints.forEach(link => link.remove());
      mediaPending = null;
    });
    return mediaPending;
  }
  function subsOf(t) {
    if (!t[3]) return null;
    // The template declares the lazy route. Once loaded, honor actual
    // registrations (including a player withdrawing its last subpage).
    if (t[0] === 'live' && !mediaReady) return t[3].slice(0, 1);
    return t[3].filter(function (x) { return SUBS[t[0] + ':' + x[0]]; });
  }
  function shownTabs() { return TABS.filter(function (t) { var l = subsOf(t); return !l || l.length; }); }
  function tabOf(id) { return shownTabs().find(function (t) { return t[0] === id; }) || null; }

  // ---------- 分頁 ----------
  function paintNav() {
    if (!tabOf(S.tab)) S.tab = 'feed';
    nav.innerHTML = shownTabs().map(function (t) {
      var on = S.tab === t[0];
      return '<button type="button" role="tab" id="an-tab-' + t[0] + '" aria-controls="anmain" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-a="tab" data-tab="' + t[0] + '">' + svg(t[2]) + '<span>' + t[1] + '</span></button>';
    }).join('');
    AN.main.setAttribute('aria-labelledby', 'an-tab-' + S.tab);
    navPainted = true;
    navEdges(); reveal(true);
  }
  // 手機寬度：分頁列放不下時可以左右滑，兩端淡出提示還有；目前的分頁一定捲進看得到的地方（平板、電腦是左側欄，不捲）
  function navEdges() {
    var max = nav.scrollWidth - nav.clientWidth, x = nav.scrollLeft;
    nav.classList.toggle('an-nav-l', max > 1 && x > 1);
    nav.classList.toggle('an-nav-r', max > 1 && x < max - 1);
  }
  function reveal(now) {
    var b = nav.querySelector('[aria-selected="true"]');
    if (!b || nav.scrollWidth <= nav.clientWidth + 1) return;
    var pad = 28, l = b.offsetLeft - nav.offsetLeft, x = nav.scrollLeft, w = nav.clientWidth, to = x;
    if (l - pad < x) to = l - pad;
    else if (l + b.offsetWidth + pad > x + w) to = l + b.offsetWidth + pad - w;
    to = Math.max(0, Math.min(to, nav.scrollWidth - w));
    if (Math.abs(to - x) < 1) return;
    try { nav.scrollTo({ left: to, behavior: now || AN.reduce() ? 'auto' : 'smooth' }); } catch (e) { nav.scrollLeft = to; }
  }
  nav.addEventListener('scroll', navEdges, { passive: true });
  window.addEventListener('resize', function () { navEdges(); reveal(true); });
  // 子頁登記（直播、電台、深夜故事做好時才呼叫）
  var navPainted = false;
  AN.addSub = function (tab, id, o) {
    var t = TABS.find(function (x) { return x[0] === tab && x[3]; });
    if (!t || !t[3].some(function (x) { return x[0] === id; })) return false;
    if (o === null) delete SUBS[tab + ':' + id];   // 功能關掉時拿掉（最後一個拿掉，「直播」分頁就不見，正在看的回到動態）
    else if (!o || typeof o.render !== 'function') return false;
    else SUBS[tab + ':' + id] = o;
    if (navPainted && (tab !== 'live' || mediaReady)) { var was = S.tab; paintNav(); if (S.tab !== was) { saved.delete(was); render(S.tab); } else if (S.tab === tab) render(tab); }
    return true;
  };
  // 比這支早載入的子頁（an-core.js 先排隊）在這裡補登記；之後才記得上次看的分頁
  (AN.subQueue || []).splice(0).forEach(function (a) { AN.addSub(a[0], a[1], a[2]); });
  // Chat and its interest panel both link to the timeline. Standalone
  // links from the rest of the OS still remember the last tab.
  var startPost = W.nestParent === 'Main' && location.hash === '#compose';
  if (startPost) history.replaceState(history.state, '', location.pathname + location.search);
  if (W.nestParent !== 'Main' && W.nestParent !== 'Social') {
    try { var t0 = sessionStorage.getItem('an:tab'); if (tabOf(t0)) S.tab = t0; } catch (e) { /* 略過 */ }
  }
  async function renderSubs(tab, el) {
    const current = seq;
    if (tab === 'live') await ensureMedia();
    if (current !== seq || S.tab !== tab || !W.isCurrentProfile()) return;
    var t = tabOf(tab), list = t && subsOf(t) || [];
    if (!list.length) { el.innerHTML = AN.empty('這一頁還沒開放', '回到其他分頁看看。'); return Promise.resolve(); }
    var cur = list.some(function (x) { return x[0] === sub[tab]; }) ? sub[tab] : list[0][0];
    sub[tab] = cur;
    var head = list.length > 1 ? '<div class="an-subs" role="group" aria-label="' + esc(t[1]) + ' 的子頁">' + list.map(function (x) {
      return '<button type="button" data-a="sub" data-tab="' + tab + '" data-sub="' + x[0] + '" aria-pressed="' + (x[0] === cur) + '">' + esc(x[1]) + '</button>';
    }).join('') + '</div>' : '';
    if (tab==='live' && AN.LIVE && W.go)
      head+='<div class="an-sec"><button type="button" class="an-btn an-lv-b" data-a="group-fm">ANGEL FM · 群組電台 ↗</button></div>';
    var box = document.createElement('div');
    return Promise.resolve().then(function () { return SUBS[tab + ':' + cur].render(box); }).then(function () { el.innerHTML = head; el.appendChild(box); });
  }
  AN.on('group-fm', function (el) {
    if (!AN.LIVE || !W.go) return;
    AN.room?.stopAll('leave');
    W.go('Air.html',el);
  });
  AN.on('sub', function (el) {
    var tab = el.getAttribute('data-tab'), id = el.getAttribute('data-sub');
    if (!SUBS[tab + ':' + id] || sub[tab] === id) return;
    sub[tab] = id;
    if (S.tab === tab) render(tab);
  });
  // Keep one fragment per timeline while the user visits another tab. No
  // subscriptions or animation run on a detached fragment.
  const saved=new Map();
  AN.invalidateTabs=()=>saved.clear();
  function timeline(tab){return tab==='feed' || tab==='follow';}
  // At desktop widths, use only public AI authors already in the current
  // timeline. Never query the roster, inspect drafts or duplicate post text.
  const recent = document.getElementById('anrecent');
  const wide = window.matchMedia?.('(min-width: 1180px)');
  function paintRecent() {
    if (!recent) return;
    const authors = new Map();
    if (wide?.matches && timeline(S.tab) && W.isCurrentProfile()) {
      const list = AN.main.querySelector(':scope > .an-list');
      for (const row of list?.children || []) {
        const post = AN.POSTS.get(row.dataset.post), a = post?.author;
        if (post?.vis !== 'public' || !a?.ai || !a.id || a.id === 'me' || a.sys || a.gone || authors.has(a.id)) continue;
        authors.set(a.id, a);
        if (authors.size === 5) break;
      }
    }
    recent.hidden = !authors.size;
    if (!authors.size) {
      if (recent.firstChild) recent.replaceChildren();
      return;
    }
    recent.innerHTML = '<h2>' + svg(IC.comm) + '最近發文的角色</h2>' + Array.from(authors.values(), a =>
      '<button type="button" data-a="profile" data-id="' + esc(a.id) + '">' + AN.av(a, 40) +
      '<span class="an-recent-copy"><span class="an-who">' + AN.name(a) + '</span>' +
      (a.handle ? '<small>' + esc(a.handle) + '</small>' : '') + '</span>' + svg(IC.chev) + '</button>'
    ).join('');
  }
  wide?.addEventListener?.('change', paintRecent);
  function setTab(t) {
    if (!tabOf(t)) return;
    if(t===S.tab) { AN.main.scrollTo({top:0,behavior:AN.reduce()?'auto':'smooth'}); return; }
    ++seq;
    AN.stopFeed();
    if (AN.room) AN.room.stopAll('tab');   // 換分頁＝離開直播間（電腦的右側欄裡開著的也收起來）：生成馬上停
    if(timeline(S.tab) && AN.main.querySelector(':scope > .an-list')) {
      const top=AN.main.scrollTop, fragment=document.createDocumentFragment();
      fragment.append(...AN.main.childNodes);
      saved.set(S.tab,{fragment,top,stamp:Date.now()});
    }
    S.tab = t;
    if (recent) recent.hidden = true;
    try { sessionStorage.setItem('an:tab', t); } catch (e) { /* 略過 */ }
    nav.querySelectorAll('[role="tab"]').forEach(function (b) { var on = b.getAttribute('data-tab') === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    AN.main.setAttribute('aria-labelledby', 'an-tab-' + t);
    reveal();
    const prior=saved.get(t);
    saved.delete(t);
    if(prior && Date.now()-prior.stamp<300000){
      AN.main.replaceChildren(prior.fragment);
      AN.main.scrollTop=prior.top;
      paintRecent();
      AN.watchFeed(true);
      return;
    }
    AN.main.scrollTop = 0;
    render(t);
  }
  AN.on('tab', function (el) { setTab(el.getAttribute('data-tab')); });
  nav.addEventListener('keydown', function (e) {
    var list = shownTabs(), k = e.key, i = list.findIndex(function (t) { return t[0] === S.tab; }), n = list.length;
    var j = k === 'ArrowRight' || k === 'ArrowDown' ? (i + 1) % n : k === 'ArrowLeft' || k === 'ArrowUp' ? (i + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); setTab(list[j][0]);
    var b = nav.querySelector('[data-tab="' + list[j][0] + '"]'); if (b) try { b.focus({ preventScroll: true }); } catch (x) { b.focus(); }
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
      : tab === 'people' ? AN.renderPeople(tmp)
      : renderSubs(tab, tmp);
    return p.then(function () {
      if (my !== seq) return;
      el.replaceChildren.apply(el, Array.prototype.slice.call(tmp.childNodes));
      if (quiet) el.scrollTop = top;
      AN.worldRendered?.(el,tab);
      AN.watchFeed(true);
      AN.pruneFeed(Array.from(saved.values(),value=>value.fragment));
      paintRecent();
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
  let lastBanner = null;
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
      else if (c.ai === false) { h = svg(IC.info) + '<span>模型已關閉，依資料整理動態。</span>'; btn = '<button type="button" data-a="settings">設定</button>'; }
      else if (!m.ready) { h = noticeHTML(m.notice || { title: '還沒有可用的模型', text: '城市新聞和限時動態照常整理，角色要等設定好模型才會寫貼文和留言。', acts: ['ai'] }); }
      else if (S.tickErr) { h = svg(IC.info) + '<span>剛剛沒有更新成功：' + esc(AN.why(S.tickErr)) + '</span>'; btn = '<button type="button" data-a="tick"' + (S.ticking ? ' disabled aria-busy="true">正在更新…' : '>再試一次') + '</button>'; }
      else if (m.notice) { h = noticeHTML(m.notice); }   // 角色上次為什麼沒寫成（額度、金鑰、網路…）
    }
    // Keep the active control and screen reader focus during background ticks.
    if (lastBanner !== h + btn) {
      lastBanner = h + btn;
      banner.innerHTML = lastBanner;
      banner.hidden = !h;
    }
    // 未讀
    var n = S.unread || 0;
    dot.hidden = !n; dot.textContent = n > 99 ? '99+' : n ? String(n) : '';
    bell.setAttribute('aria-label', n ? '通知（' + n + ' 則未讀）' : '通知');
    fab.hidden = !AN.LIVE;
    if (AN.LIVE) AN.updateComposerLabel?.();
    paintMe();
  }
  // 頂部頭像＝我的空間的入口（名字和頭像來自首頁回的 me，跟餘溫的個人資料同一份）
  var meKey = '';
  function paintMe() {
    var m = S.me && S.me.id === 'me' ? S.me : null, k = m ? (m.name || '') + '|' + (m.avatar || '') : '';
    meBtn.disabled = !AN.LIVE;
    if (k === meKey) return;
    meKey = k;
    meBtn.setAttribute('aria-label', m && m.name ? '我的空間（' + m.name + '）' : '我的空間');
    if (m) meBtn.innerHTML = AN.av(m, 32);
  }
  AN.onUnread = chrome;
  AN.worldChanged = function () {
    saved.clear();
    if(S.tab==='feed' && active() && !AN.sheetOpen() && AN.main.scrollTop<160)render('feed',true);
  };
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
    W.handleBack = function () {
      if (hb.apply(this, arguments)) return true;
      return !!(AN.closeSheet() || AN.closeAside());
    };
  }

  // ---------- 深連結：從別的 App 直接打開某個帳號、社群（只做這一套，其他功能都走這裡） ----------
  // 1. 第一次打開：網址 Angel.html?u=帳號 id（u=me＝我的空間）、?c=社群 id、?r=直播間 id（an-room.js 的 AN.openRoom）。讀完就從網址拿掉，重新整理不會又開一次。
  // 2. ANGEL.NET 已經開著（外殼留著，網址不會換）：先寫 sessionStorage「an:open」＝{ account | community | room: id }，再打開 ANGEL.NET；
  //    回到前景（wos:shown）或蓋在上面的畫面關掉（wos:uncovered）時讀一次就清掉。TA 的手機「動態」→「在 ANGEL.NET 打開」就是這樣用的。
  //    某一則貼文：?p=貼文 id／{ post: id }（2026-12-17，TA 的手機「動態」→「看這則」）。可以同時帶 account：
  //    貼文優先；還不認得 post 的舊版 ANGEL.NET 會改開 account（TA 的個人頁），不會什麼都沒開。
  //    可以多帶 t（寫入時間，超過 10 分鐘不開）和 owner（WOS.draftOwner()，換了登入帳號就不開）；sessionStorage 本來就是每個身分各一份。
  // 代號先驗證（AN.cleanId）；格式不對、或後端說找不到，都開一個照實說的頁面，不會改開別的。
  // linkFrom(網址的 search, an:open 的原文, 現在的 owner, 現在時間) → null｜{ kind, id }｜{ kind, bad: true }（device-test angel-nav 直接測這一段）
  // <an-link>
  var LINK_Q = [['p', 'post'], ['u', 'account'], ['c', 'community'], ['r', 'room']];
  function linkFrom(search, raw, owner, now) {
    var clean = function (v) {
      if (typeof v !== 'string') return '';
      v = v.trim();
      return v && v.length <= 120 && !/[\s\u0000-\u001f\u007f<>"'`\\]/.test(v) ? v : '';
    };
    var hit = function (kind, v) { var id = clean(v); return id ? { kind: kind, id: id } : { kind: kind, bad: true }; };
    if (search) {
      var q = new URLSearchParams(search);
      for (var i = 0; i < LINK_Q.length; i++) if (q.has(LINK_Q[i][0])) return hit(LINK_Q[i][1], q.get(LINK_Q[i][0]));
    }
    if (!raw) return null;
    var o = null;
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return null;
    if (Object.prototype.hasOwnProperty.call(o, 'owner') && o.owner !== owner) return null;
    if (Object.prototype.hasOwnProperty.call(o, 't') && !(typeof o.t === 'number' && now - o.t >= -60000 && now - o.t <= 600000)) return null;
    // An event log link is never accepted from a URL. It carries no source
    // id and is consumed once by the owning local database.
    if (Object.hasOwn(o,'visit')) {
      if (!owner || o.owner!==owner || typeof o.t!=='number' || now<o.t || now-o.t>=60000 ||
          typeof o.visit!=='string' || !/^visit_[a-z0-9]{36,64}$/.test(o.visit))return {kind:'visit',bad:true};
      return {kind:'visit',id:o.visit};
    }
    if (o.owner === owner && typeof o.t === 'number' && clean(o.world) && /^ev_city_\d{4}-\d{1,2}-\d{1,2}$/.test(o.world))
      return {kind:'world',id:o.world};
    for (var j = 0; j < LINK_Q.length; j++) if (Object.prototype.hasOwnProperty.call(o, LINK_Q[j][1])) {
      var l = hit(LINK_Q[j][1], o[LINK_Q[j][1]]);
      // 只有同帳號、本次新寫入的行事曆捷徑可以指定社團內的位置。無副作用。
      if (!l.bad && l.kind === 'community' && o.owner === owner && typeof o.t === 'number') {
        if (clean(o.event)) l.event = clean(o.event);
        else if (clean(o.book) && Number.isSafeInteger(o.chapter) && o.chapter > 0) {
          l.book = clean(o.book); l.chapter = o.chapter;
        }
      }
      return l;
    }
    return null;
  }
  // </an-link>
  var booted = false, firstLink = null;
  // 網址上的深連結：開機時讀一次，拿掉 u／c／r（其他參數、#分頁 照留）
  (function () {
    var search = '';
    try { search = location.search; } catch (e) { search = ''; }
    firstLink = linkFrom(search, '', '', Date.now());
    if (!firstLink) return;
    try {
      var q = new URLSearchParams(search);
      LINK_Q.forEach(function (x) { q.delete(x[0]); });
      var rest = q.toString();
      history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (e) { /* 拿不掉也沒關係：只在這次開機讀 */ }
  })();
  function takeOpen() {
    var raw = null, owner = '';
    try { raw = sessionStorage.getItem('an:open'); if (raw != null) sessionStorage.removeItem('an:open'); } catch (e) { raw = null; }
    try { owner = typeof W.draftOwner === 'function' ? W.draftOwner() : ''; } catch (e) { owner = ''; }
    return raw ? linkFrom('', raw, owner, Date.now()) : null;
  }
  const visitGone='<div class="an-state an-gone" data-gone="visit"><h3>暫時無法開啟活動原文</h3>'+
    '<p>連結已失效、內容已撤下或權限已變更。請回事件簿重新選擇。</p></div>';
  let resolvingVisit=null;
  function skipVisit(){
    const current=resolvingVisit;
    resolvingVisit=null;
    if(current)current.innerHTML=visitGone;
  }
  for(const name of ['wos:hidden','wos:covered','pagehide'])window.addEventListener(name,skipVisit,true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)skipVisit();});
  W?.on?.(ev=>{
    if(resolvingVisit && ev?.type==='refresh' &&
        /^(?:core:privacy|an:contacts|an:events|an:world|character|relationship|proactive|life:outings|privacy|pause|all$)/.test(ev.scope||''))skipVisit();
  });
  async function openVisit(l){
    const box=AN.panel({title:'活動原文',aside:true,key:'visit',body:AN.skel(1)});
    resolvingVisit=box;
    try{
      if(l.bad || !W?.live)throw Error();
      const r=await W.api('/api/core/sources/visit',{body:{token:l.id}});
      if(resolvingVisit!==box)return;
      // A newer panel can park this one on the sheet stack. Finish its
      // loading state without replacing the new sheet or reviving a link.
      if(!box.isConnected){box.innerHTML=visitGone;return;}
      if(!active() || W.isCurrentProfile?.()===false || !r?.post?.id || !Array.isArray(r.post.thread))throw Error();
      if(AN.sheetEl.contains(box) ? !AN.sheetOpen() : AN.aside.hidden || AN.sheetOpen()){
        box.innerHTML=visitGone;
        return;
      }
      AN.closeSheet(true,true);
      AN.closeAside();
      AN.openPost(r.post.id,r.post);
    }catch{
      if(resolvingVisit===box)box.innerHTML=visitGone;
    }finally{if(resolvingVisit===box)resolvingVisit=null;}
  }
  async function enterRoom(id) {
    if (mediaReady) return AN.openRoom(id);
    const box = AN.panel({ title: '直播', aside: true, key: 'loading-room', body: AN.skel(1) });
    const here = () => box.isConnected && (AN.aside.contains(box) ? !AN.aside.hidden : AN.sheetOpen())
      && W.isCurrentProfile();
    try {
      await ensureMedia();
      if (!here()) return;
      if (AN.aside.contains(box)) AN.closeAside();
      else AN.closeSheet(true, true);
      if (active()) AN.openRoom(id);
    } catch (err) {
      if (!here()) return;
      box.innerHTML = AN.fail(err, 'retry-room');
      box.querySelector('[data-a="retry-room"]')?.addEventListener('click', () => openLink({kind:'room', id}), {once:true});
    }
  }
  function openLink(l) {
    if (!l) return;
    // 先收起疊著的抽屜、側欄：返回一次就回到分頁，不會退到之前看到一半的東西（發文草稿另外存著，不會丟）
    AN.closeSheet(true, true); AN.closeAside();
    if (l.kind === 'visit') { openVisit(l); return; }
    if (l.kind === 'world') {
      S.worldLink=l.id;
      if (S.tab==='events') render('events',true); else setTab('events');
      return;
    }
    if (l.kind === 'post') { if (l.bad) AN.panel({ title: '貼文', aside: true, key: 'post:bad', body: AN.gone('bad') }); else AN.openPost(l.id); }   // 看不到、刪掉的：貼文頁自己說「找不到」
    else if (l.kind === 'account') { if (l.bad) AN.panel({ title: '個人頁', aside: true, key: 'acc:bad', body: AN.gone('bad') }); else AN.openProfile(l.id); }
    else if (l.kind === 'community') { if (l.bad) AN.panel({ title: '社群', aside: true, key: 'comm:bad', body: AN.gone('bad') }); else AN.openComm(l.id, l); }
    else if (l.kind === 'room') {
      if (!l.bad && liveAssets) void enterRoom(l.id);
      else if (!l.bad && typeof AN.openRoom === 'function') AN.openRoom(l.id);
      else AN.panel({ title: '直播', aside: true, key: 'room', body: l.bad ? AN.gone('bad') : '<div class="an-state an-gone" data-gone="room">' + svg(IC.live) + '<h3>直播還沒開放</h3><p>這個連結指到 ANGEL.NET 的直播間。直播還在做，上線之後同一個連結就打得開。</p></div>' });
    }
  }
  AN.openLink = openLink;
  // 別的 App 帶一段文字來發文（2026-12-18 起，兔兔跳跳的「分享 → ANGEL.NET」）：sessionStorage「an:compose」＝{ text, t, owner? }。
  // 跟 an:open 一樣在開好、回到前景時讀一次就清掉；超過 10 分鐘、換了登入帳號都不開。只打開發文框、填好文字，要不要發、給誰看由使用者自己按。
  function takeCompose() {
    var raw = null, o = null, owner = '', now = Date.now();
    try { raw = sessionStorage.getItem('an:compose'); if (raw != null) sessionStorage.removeItem('an:compose'); } catch (e) { raw = null; }
    if (!raw) return '';
    try { o = JSON.parse(raw); } catch (e) { o = null; }
    try { owner = typeof W.draftOwner === 'function' ? W.draftOwner() : ''; } catch (e) { owner = ''; }
    if (!o || typeof o !== 'object' || typeof o.text !== 'string' || !o.text.trim()) return '';
    if (Object.prototype.hasOwnProperty.call(o, 'owner') && o.owner !== owner) return '';
    if (!(typeof o.t === 'number' && now - o.t >= -60000 && now - o.t <= 600000)) return '';
    return o.text;
  }
  function openPending() {
    // A reused frame can receive wos:shown while still covered. Consume
    // only on the first visible turn, after the shell uncovers this frame.
    if (!booted || !active()) return;
    // A shortcut is an explicit request to open the local composer only.
    // Do not read a shared payload, or replace a draft, for this action.
    if (startPost) {
      startPost = false;
      if (!AN.sheetOpen() && W.isCurrentProfile()) AN.compose({});
      return;
    }
    var stored = takeOpen(), l = firstLink || stored;
    // A draft can arrive after the journal handed off a visit. Keep it
    // available for the next opening instead of reading and discarding it.
    var text = l?.kind === 'visit' ? '' : takeCompose();
    firstLink = null;
    openLink(l);
    if (!l && text) { AN.closeSheet(true, true); AN.closeAside(); AN.compose({ text: text }); }   // 同時有連結的，連結優先，帶來的文字就不開
  }
  document.addEventListener('visibilitychange', openPending);
  document.addEventListener('wos:shown', openPending);
  document.addEventListener('wos:uncovered', openPending);   // ANGEL.NET 本來就開在下面一層，蓋在上面的畫面關掉時

  // ---------- 啟動 ----------
  paintNav();
  chrome();
  if (!AN.LIVE) {
    AN.main.innerHTML = '<div class="an-state"><h3>ANGEL.NET 已整合到聊天</h3><p>從餘溫的聊天頁開啟，就能看到原來的角色、動態與社團。</p><a class="an-btn ghost sm" href="../?social=roles">在聊天中開啟</a></div>';
    nav.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    AN.root.querySelectorAll('[data-a="notes"], [data-a="settings"]').forEach(function (b) { b.disabled = true; });
    return;
  }
  AN.main.innerHTML = AN.skel(3);
  // Standalone players also expose the room API to the OS before the
  // first tab selection. In-chat entries wait for an explicit request.
  if (!W.nested) ensureMedia().catch(noop);
  S.firstTick = true;
  refreshHome().then(function (h) {
    if (h.seeded) { render(S.tab, true,h); planTick(); booted = true; openPending(); return; }
    // 第一次打開：先把角色整理成帳號（不呼叫模型，很快），畫出來，再在背景寫第一批內容
    S.syncing = true; chrome();
    AN.main.innerHTML = '<div class="an-state"><h3>正在建立角色帳號</h3><p>第一次打開：把你的角色、角色之間的關係和興趣整理成帳號，幾秒就好。</p></div>' + AN.skel(2);
    return AN.api('/api/an/tick', { sync: true, syncOnly: true }).catch(noop).then(function () { S.syncing = false; return render(S.tab, true); }).then(function () { planTick(); booted = true; openPending(); });
  }).catch(function (e) {
    AN.main.innerHTML = AN.fail(e, 'reload');
    stat.textContent = '沒有載入成功';
  });
})();
