/* 開場層 × WARMTH OS
   Abyss.html 是使用者提供的 WARMTH 開場（three.js），和登入頁（/intro/）是同一套：
   深藍夢境、蒸汽夢境、冬日奇蹟之樹、巧克力情書、薔薇夜宴五個主題，設定存在 warmth.intro.settings（兩邊共用）。
   第六個主題「紫晶之心」是自己一頁（os/Amethyst.html），也載這支：同一套 data-state、#desktop、#welcomeChips 約定。
   在 WARMTH OS 裡它是手機主畫面上面的一層：播開場 → 歡迎卡 →「進入餘溫」→ 穿越，穿越結束告訴外殼（arrive），
   外殼把手機主畫面浮上來；它自己的桌面不顯示。平板上它留在手機後面當背景；
   手機上它留在主畫面後面當動態桌布（外殼加上 .wall：開場的視角、不出聲、點桌布空白處有反應）。
   這支在它的程式之前載入，把它接到真的 WARMTH：
   - 已經用 WARMTH 帳號登入：跳過它的登入與「連結 AI」步驟，名字沿用開場填的名字或 WARMTH 的暱稱
   - 同一個分頁第一次打開：播開場（第一次完整版、之後短版）；剛從登入頁銜接過來：直接接歡迎卡；之後重新整理：只留場景
   - 被蓋住時暫停繪製與聲音，回來再繼續（省電） */
(function () {
  'use strict';
  var host = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }
  window.__ABYSS_HOST__ = host;
  var LS = null, SS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }
  try { SS = window.sessionStorage; } catch (e) { SS = null; }
  var get = function (k) { try { return JSON.parse((LS && LS.getItem(k)) || 'null'); } catch (e) { return null; } };
  var set = function (k, v) { try { LS && LS.setItem(k, JSON.stringify(v)); } catch (e) {} };
  var raw = function (k) { try { return LS && LS.getItem(k); } catch (e) { return null; } };

  // ---------- 1. 舊版夢境（abyss.*）的資料搬過來一次；這一版第一次打開完整播一次藍色開場 ----------
  try { if (LS && !LS.getItem('warmth.intro.v2')) { LS.removeItem('warmth.intro.seen'); LS.setItem('warmth.intro.v2', '1'); } } catch (e) {}
  if (!raw('warmth.intro.settings')) {
    var old = get('abyss.settings');
    set('warmth.intro.settings', { intro: 'short', quality: (old && old.quality) || 'auto', reduce: null, sound: !old || old.sound !== false, theme: old && old.theme === 'vapor' ? 'vapor' : 'abyss', v: 2 });
  } else {
    var st0 = get('warmth.intro.settings');
    if (st0 && !st0.v) { if (st0.theme === 'auto') st0.theme = 'abyss'; st0.v = 2; set('warmth.intro.settings', st0); }
  }
  // 預設主題是深藍夢境：這一版第一次打開時換回深藍一次（外殼通常已經換過了），之後照使用者自己選的
  if (!raw('warmth.intro.v3')) { var st3 = get('warmth.intro.settings') || {}; st3.theme = 'abyss'; st3.v = 3; set('warmth.intro.settings', st3); try { LS && LS.setItem('warmth.intro.v3', '1'); } catch (e) {} }
  if (!raw('warmth.profile') && get('abyss.profile')) set('warmth.profile', get('abyss.profile'));
  if (!raw('warmth.water') && get('abyss.water')) set('warmth.water', get('abyss.water'));

  // ---------- 2. 名字與登入（在它的程式讀取之前先寫好） ----------
  var nick = '';
  try {
    var sb = JSON.parse(raw('yowen_supabase_auth_v1') || 'null');
    sb = sb && sb.currentSession ? sb.currentSession : sb;
    var md = (sb && sb.user && sb.user.user_metadata) || {};
    nick = md.nick || md.name || ((JSON.parse(raw('yowen_session') || 'null') || {}).nick) || '';
  } catch (e) { nick = ''; }
  var prof = get('warmth.profile') || {};
  if (!prof.name && nick) { prof.name = String(nick).slice(0, 24); if (!prof.preset && !prof.avatar) prof.preset = 'moon'; set('warmth.profile', prof); }
  if (!get('warmth.session')) set('warmth.session', { method: 'warmth', email: '', token: 'warmth', isNew: false, user: null, at: Date.now() });

  // ---------- 3. 這次要播什麼 ----------
  var settings = get('warmth.intro.settings') || {}, view = null;
  var handoff = SS && SS.getItem('warmth.intro.handoff');
  if (handoff) { try { SS.removeItem('warmth.intro.handoff'); } catch (e) {} view = handoff === 'welcome' ? 'welcome' : 'desktop'; }
  else if (!SS || SS.getItem('warmth.intro.session') || settings.intro === 'off') view = 'desktop';
  // 要播開場：播完（穿越結束）才記下「這個分頁播過了」；播到一半換主題重新載入時會用新主題重播
  window.__osView = view;

  // 主題音樂（它原本用 fetch 讀同資料夾的 music.mp3 等）
  var mus = function (f) { return new URL(f, location.href).href; };
  window.__WARMTH_MUSIC__ = mus('abyss-music.mp3');
  window.__WARMTH_MUSIC_VAPOR__ = mus('abyss-vapor.mp3');
  window.__WARMTH_MUSIC_CHRISTMAS__ = mus('abyss-christmas.mp3');
  window.__WARMTH_MUSIC_VALENTINE__ = mus('abyss-valentine.mp3');
  window.__WARMTH_MUSIC_GOTHIC__ = mus('abyss-gothic.mp3');

  // ---------- 4. 被蓋住時暫停（繪製、音樂、音效）；手機的動態桌布 ----------
  // 開場播完、退到手機後面當背景時（平板）每秒畫 30 格就好，省電；被 App 蓋住時整個停下來。
  // 手機的動態桌布：外殼在開場層加上 .wall，開場就留在手機主畫面後面繼續動——
  //   不轉到它原本的桌面視角（停在開場時那個可以點的湖面／場景）、不出聲（音樂在手機浮上來後停掉）、平常每秒 30 格，
  //   點桌布空白處時外殼把觸控轉給 #touch（__wosPoke），接下來幾秒畫滿格，漣漪比較順
  var WALL = { desk: 0, dim: 0 };
  var box = null;
  try { box = window.frameElement && window.frameElement.parentElement; } catch (e) { box = null; }
  var quiet = false, quietT = 0, boostT = 0;
  if (host && box && box.classList.contains('wall')) { window.__wosWall = WALL; quiet = true; }   // 重新整理後直接當桌布：一開始就是這個視角、不出聲
  var raf = window.requestAnimationFrame.bind(window), parked = [], covered = false, slow = false, lastT = 0, drawn = 0;
  window.requestAnimationFrame = function (cb) {
    if (covered) { parked.push(cb); return 0; }
    var run = function (t) { drawn++; cb(t); };
    if (!slow || performance.now() < boostT) return raf(run);
    return raf(function step(t) { if (t - lastT < 31) { raf(step); return; } lastT = t; run(t); });
  };
  var medias = new Set(), ctxs = new Set(), resumeMedia = [], muted = false;
  var origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { medias.add(this); if (muted) return Promise.resolve(); return origPlay.apply(this, arguments); };
  ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
    var AC = window[n];
    if (typeof AC !== 'function') return;
    var proto = AC.prototype;
    // 靜音時它自己的 resume（例如點一下解鎖音效）也不要把聲音打開
    if (proto && proto.resume && !proto.__wosResume) {
      proto.__wosResume = proto.resume;
      proto.resume = function () { if (muted) return Promise.resolve(); return proto.__wosResume.apply(this, arguments); };
    }
    var Wrapped = function () {
      var c = new (Function.prototype.bind.apply(AC, [null].concat([].slice.call(arguments))))();
      ctxs.add(c);
      if (muted) { try { c.suspend(); } catch (e) {} }
      return c;
    };
    Wrapped.prototype = AC.prototype;
    try { window[n] = Wrapped; } catch (e) {}
  });
  function setMuted(v) {
    if (v === muted) return;
    muted = v;
    if (v) {
      resumeMedia = [];
      medias.forEach(function (m) { if (!m.paused) { resumeMedia.push(m); try { m.pause(); } catch (e) {} } });
      ctxs.forEach(function (c) { try { c.state === 'running' && c.suspend(); } catch (e) {} });
    } else {
      ctxs.forEach(function (c) { try { if (c.state === 'suspended') (c.__wosResume || c.resume).call(c); } catch (e) {} });
      resumeMedia.forEach(function (m) { try { origPlay.call(m).catch(function () {}); } catch (e) {} });
      resumeMedia = [];
    }
  }
  function setCovered(v) {
    if (v === covered) return;
    covered = v;
    try { document.documentElement.classList.toggle('wos-covered', v); } catch (e) {}   // Abyss.html 的 CSS 動畫跟著停
    setMuted(covered || quiet);
    if (!v) {
      var q = parked; parked = [];
      q.forEach(function (cb) { window.requestAnimationFrame(cb); });
    }
  }
  // 開場剛變成桌布時，等手機浮上來（約 1 秒）再停掉音樂，跟以前開場層收掉的時間一樣
  function setQuiet(v) {
    if (!v) { clearTimeout(quietT); quietT = 0; if (quiet) { quiet = false; setMuted(covered); } return; }
    if (quiet || quietT) return;
    quietT = setTimeout(function () { quietT = 0; quiet = true; setMuted(true); }, 900);
  }
  function watchCover() {
    var win = box;
    if (!win) return;
    // 手機上被蓋住的主畫面會藏起來（hid）；平板上夢境桌面留在 App 視窗後面當背景（covered），一樣停止繪製
    var check = function () {
      var wall = !!host && win.classList.contains('wall');
      window.__wosWall = wall ? WALL : null;
      setQuiet(wall);
      slow = !!host && !win.classList.contains('front');
      setCovered(win.classList.contains('hid') || win.classList.contains('covered'));
    };
    new MutationObserver(check).observe(win, { attributes: true, attributeFilter: ['class'] });
    check();
  }
  if (quiet) setMuted(true);

  // 手機動態桌布：主畫面空白處的觸控（外殼換算好這個畫面的座標）交給開場自己的 #touch——
  // 點一下＝漣漪、拖曳＝一路細波、按住＝一圈圈擴散，跟開場時摸湖面一樣
  var POKE = { down: 'pointerdown', move: 'pointermove', up: 'pointerup', cancel: 'pointercancel' };
  window.__wosPoke = function (type, x, y, id) {
    var el = document.getElementById('touch'), t = POKE[type];
    if (!el || !t || covered || typeof PointerEvent !== 'function') return false;
    boostT = performance.now() + 2600;
    var on = t === 'pointerdown' || t === 'pointermove';
    try {
      el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: +x || 0, clientY: +y || 0, pointerId: 7000 + ((id | 0) % 1000), pointerType: 'touch', isPrimary: true, button: t === 'pointermove' ? -1 : 0, buttons: on ? 1 : 0 }));
    } catch (e) { return false; }
    return true;
  };

  // 真的畫出來了（WebGL 有起來、畫了幾格）才告訴外殼 live：手機主畫面這時才把靜態桌布淡掉，不會先露出一片黑；
  // iOS 偶爾會收回背景分頁的 WebGL，收回時告訴外殼 lost，外殼改回靜態桌布並重新載入
  var glOK = false, liveSent = false;
  var origGet = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type) {
    var c = origGet.apply(this, arguments);
    if (c && !glOK && this.id === 'gl' && /webgl/i.test(String(type))) {
      glOK = true;
      this.addEventListener('webglcontextlost', function () { glOK = false; try { host && host.dream && host.dream('lost', null, window); } catch (e) {} });
    }
    return c;
  };
  function watchLive() {
    if (!host || !host.dream) return;
    var d0 = -1;
    (function wait() {
      if (liveSent) return;
      if (!(window.__ready && glOK)) { setTimeout(wait, 120); return; }
      if (d0 < 0) d0 = drawn;
      if (drawn - d0 < 3) { setTimeout(wait, 60); return; }   // 它自己的繪製真的跑了幾格（被蓋住時不算）
      liveSent = true;
      try { host.dream('live', null, window); } catch (e) {}
    })();
  }

  // ---------- 5. 打開真的畫面 ----------
  var PAGES = { letters: 'Letters', moments: 'Moments', mood: 'Mood', memories: 'Photos', closet: 'Closet', city: 'NeonCity', clock: 'Clock', companion: 'Main', phone: 'Home', music: 'Music', settings: 'Settings' };
  var lastRect = null;
  function rectOf(el) {
    var r = el.getBoundingClientRect(), f = { left: 0, top: 0 };
    try { if (window.frameElement) f = window.frameElement.getBoundingClientRect(); } catch (e) {}
    return { x: f.left + r.left, y: f.top + r.top, w: r.width, h: r.height };
  }
  function urlFor(page, q) { return new URL(page + (page === 'AI' || page === 'Abyss' || page === 'Space' ? '.html' : '.dc.html') + (q || ''), location.href).href; }
  function open(page, q) {
    if (!host || !host.nav) { location.href = urlFor(page, q); return; }
    host.nav(urlFor(page, q), { from: lastRect });
  }
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('#apps button, #dock button, #wAiGo, #modelPill');
    if (b) lastRect = rectOf(b);
  }, true);
  window.addEventListener('warmth:open', function (e) {
    var id = e.detail && e.detail.app;
    if (PAGES[id]) open(PAGES[id]);
  });
  window.addEventListener('warmth:theme-studio', function () { open('Studio'); });
  document.addEventListener('click', function (e) {
    var pill = e.target.closest && e.target.closest('#modelPill');
    if (!pill) return;
    e.preventDefault(); e.stopImmediatePropagation();
    open('AI');
  }, true);

  // ---------- 6. 真的 AI 與角色 ----------
  var real = { pill: '', name: '', sub: '', avatar: '' };
  // 簡體中文時 yw-hans.js 會把畫面上的字轉成簡體。這裡如果還拿繁體原文去比，就會「我改回繁體 → 它又轉成簡體 → 我再改回去」
  // 永遠停不下來，而且都發生在同一輪微任務裡，整個分頁直接卡死（按不了「輕觸，進入夢境」）。
  // 所以：要寫的字先轉成畫面上該有的樣子，畫面上已經是那個樣子就不動。
  function shown(s) { try { var H = window.YWHans; return H && H.on && H.conv ? H.conv(s) : s; } catch (e) { return s; } }
  function put(el, want) {
    if (!el || !want) return;
    var now = el.textContent;
    if (now === want || now === shown(want)) return;
    el.textContent = shown(want);
  }
  function apply() {
    put(document.querySelector('#modelPill'), real.pill);
    put(document.querySelector('#wAiName'), real.name);
    put(document.querySelector('#wAiSub'), real.sub);
    var av = document.querySelector('#wAiAvatar');
    if (av && real.avatar && av.getAttribute('src') !== real.avatar) av.setAttribute('src', real.avatar);
    var chips = document.querySelector('#welcomeChips');
    if (chips && real.pill && chips.textContent !== real.pill && chips.textContent !== shown(real.pill)) { var sp = document.createElement('span'); sp.textContent = shown(real.pill); chips.replaceChildren(sp); }
    put(document.querySelector('#acctLine'), '已用 WARMTH 帳號登入' + (nick ? '：' + nick : ''));
    var lo = document.querySelector('#logoutBtn');
    if (lo && !lo.hidden) lo.hidden = true;
    // 「連結 AI」交給 WARMTH 的 AI 與語音，這兩顆按鈕只改名字與頭像
    ['#editProfile', '#welcomeEdit'].forEach(function (sel) { put(document.querySelector(sel), '修改名字與頭像'); });
  }
  function loadReal() {
    if (!host || !host.fetch) return;
    var j = function (r) { return r && r.ok ? r.json() : null; };
    Promise.all([host.fetch('/api/providers').then(j).catch(function () { return null; }), host.fetch('/api/characters').then(j).catch(function () { return null; })]).then(function (r) {
      var pv = r[0], list = (pv && pv.providers) || [], d = null;
      list.forEach(function (p) { if (p.id === (pv && pv.defaultId)) d = p; });
      var chars = Array.isArray(r[1]) ? r[1] : [], c = chars[0] || null;
      real.pill = d ? (d.name || 'AI') + ' · ' + (d.model || '') : '尚未連結 AI';
      real.name = c ? c.name : (d ? 'AI 陪伴' : '尚未連結 AI');
      real.sub = d ? 'TA 在月光下等你說話' : '在「我的 → 連線與服務 → AI 設定」連結你的 AI';
      real.avatar = c && typeof c.avatar === 'string' && /^(https?:|data:image\/|blob:|\/)/.test(c.avatar) ? c.avatar : '';
      apply();
    });
  }

  // ---------- 7. 告訴外殼：畫面好了、現在在開場還是桌面、這個主題的夜色 ----------
  var NIGHT = { abyss: '#010208', vapor: '#180E26', christmas: '#05070B', valentine: '#120908', gothic: '#060407', amethyst: '#09070F' };
  function report() {
    if (!host || !host.dream) return;
    var app = document.getElementById('app'), th = document.documentElement.dataset.theme || 'abyss';
    try { host.dream(app ? app.dataset.state : 'boot', NIGHT[th] || NIGHT.abyss); } catch (e) {}
  }
  function ready() {
    if (host && host.screenReady) { try { host.screenReady('Abyss', document.title, window); } catch (e) {} }
  }
  document.addEventListener('DOMContentLoaded', function () {
    watchCover();
    watchLive();
    loadReal();
    new MutationObserver(apply).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src', 'hidden'] });
    var app = document.getElementById('app');
    if (app) new MutationObserver(report).observe(app, { attributes: true, attributeFilter: ['data-state'] });
    // 穿越動畫到了原本要組出桌面的那一刻（桌面加上 .on）：告訴外殼露出手機主畫面
    var desk = document.getElementById('desktop'), arrived = false;
    if (desk) new MutationObserver(function () {
      if (arrived || !desk.classList.contains('on') || !host || !host.dream) return;
      arrived = true;
      try { SS && SS.setItem('warmth.intro.session', '1'); } catch (e) {}
      var th = document.documentElement.dataset.theme || 'abyss';
      try { host.dream('arrive', NIGHT[th] || NIGHT.abyss); } catch (e) {}
      // 3D 房間模式：使用者選了「開機後先進房間」時，穿越結束的這一刻接上房間（Space.html 的第一幀是這個主題的夜色，接著甦醒）
      try {
        var spaceCfg = get('warmth.space.v1');
        if (host && host.nav && spaceCfg && spaceCfg.start === 'room' && !(SS && SS.getItem('warmth.space.auto'))) {
          try { SS && SS.setItem('warmth.space.auto', '1'); } catch (e) {}
          var ROOM = { abyss: 'ocean', vapor: 'vapor', christmas: 'christmas', valentine: 'valentine', gothic: 'gothic', amethyst: 'vapor' };
          setTimeout(function () { try { host.nav(urlFor('Space', '?intro=full&room=' + (ROOM[th] || 'ocean')), { from: null }); } catch (e) {} }, 140);
        }
      } catch (e) {}
    }).observe(desk, { attributes: true, attributeFilter: ['class'] });
    report();
    setTimeout(ready, 60);
  });
  window.addEventListener('warmth:enter', function () { try { LS && LS.setItem('warmth.intro.seen', String(Date.now())); } catch (e) {} loadReal(); report(); });
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.ai.rev') loadReal(); });

  // ---------- 8. 開場自己的設定面板：主題多一個「紫晶之心」 ----------
  // 紫晶之心是另一頁（Amethyst.html），Abyss.html 的打包程式不認得這個主題：按鈕等它把原本六顆綁好之後才加（不會被它綁到），
  // 點擊在外層先攔下來自己處理——存設定（外殼的 setTheme）後換到那一頁
  function addAmethyst() {
    var seg = document.querySelector('.seg[data-setting="theme"]');
    if (!seg || seg.querySelector('[data-ame]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('data-ame', '1');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    b.style.gridColumn = '1 / -1';
    b.textContent = '紫晶之心';
    seg.appendChild(b);
    seg.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-ame]') : null;
      if (!t) return;
      e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      try {
        if (host && host.setTheme) host.setTheme('amethyst');
        else { var st = get('warmth.intro.settings') || {}; st.theme = 'amethyst'; st.v = Math.max(3, +st.v || 0); set('warmth.intro.settings', st); }
      } catch (er) {}
      setTimeout(function () { try { location.replace(new URL('Amethyst.html', location.href).href); } catch (er) {} }, 80);
    }, true);
  }
  if (document.documentElement.dataset.theme !== 'amethyst') {
    if (document.readyState === 'complete') setTimeout(addAmethyst, 400);
    else window.addEventListener('load', function () { setTimeout(addAmethyst, 400); });
  }
})();
