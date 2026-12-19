/* 錯誤回報用的診斷資訊（外殼這一層）
 * 記下最近 20 種程式錯誤（外殼和各 App 的都算；各 App 的由 os/bridge.js 轉過來；同一個錯誤重複發生只佔一筆、累加次數）、最近開過的畫面。
 * 使用者送出錯誤回報時，經他同意才附上 YWDiag.snapshot()：版本、裝置、畫面、最近的錯誤、模型連線類型。
 * 不會附上：任何金鑰、聊天內容、角色資料、帳號密碼。
 * 版本：網頁版本＝index.html 的 <meta name="yw-build">（跟 sw.js 的 VERSION 一樣，node tools/app-bundle/split.mjs --check 會擋）；
 *       App 版另外有 App 的建置編號（GitHub Actions 的第幾次建置＝發行版 android-bNN／ios-bNN 的 NN），向 Capacitor 的 App.getInfo() 問。
 *       YWDiag.build() → { web, app: { platform, build, version } | null, channel }；YWDiag.label(b) → { web: '網頁版本 …', app: 'App 第 NN 版（Android）' }。
 * CHANNEL：內測期間是 'beta'——設定的「內測版」標籤與最上面的回報列、第一次登入的內測歡迎卡（warmth-os.js）都看這個；正式上線改成 ''。
 */
(function () {
  'use strict';
  if (window.YWDiag) return;
  var CHANNEL = 'beta';
  var KEY = 'warmth.diag.errors', list = [], pages = [];
  // 只保存內建頁面與固定分類。例外文字、網址及堆疊可能包含私人內容。
  var knownPages = new Set('AI Abyss Academy Account Album Alts Amethyst Anima AppLab Arrival Atlas Avatar Beta Blocklist BoardClub BoardWorkshop Buddy Camera CardClub CatPanic Farm ChessClub Clock Closet Components Connect Couple Create Creator Cycle Debate Device Diary DrawParty Dream Eats EternalNight Favorites Feedback Forum Frames Gallery GameCreator Gashapon Group Guide HeartPanic Help Home Hop IconStudio Identity Keyboard Ledger Letters LiarManor Library Link MCP Main Manor Market Me Memory Messages Moments Monitor Mood Music MyApp Mystery NeonCity NeonEntry Notes OST Paint Pay Percept Persona Pet PetMaker PhoneAgent Photos Proactive Read RoundTable Schedule Scripts Settings Shadow Shortcuts Sing SingLab Space Store Studio StudioPro TaPhone Theater TimeLab TrpgClub Tycoon Undercover Voice Wallet Wander Watch Weather Werewolf World WorldBook XiangqiClub'.split(' '));
  function pageName(page) { return knownPages.has(page) ? page : ''; }
  function category(message) {
    if (typeof message !== 'string') return 'RuntimeError';
    var match = /^(?:Uncaught )?(TypeError|SyntaxError|RangeError|ReferenceError|QuotaExceededError|SecurityError|AbortError|TimeoutError|NetworkError|Promise|資源載入失敗)(?:[:： ]|$)/.exec(message);
    return match ? match[1] : 'RuntimeError';
  }
  function record(e) {
    var source = typeof e.s === 'string' ? e.s.split(/[?#]/)[0].split('/').pop() : '';
    if (!/^(?:index\.app|warmth-os|yw-diag|yw-official|yw-cloud-save|yowen-id|yowen-supabase|bridge|store|feedback)\.js$/.test(source)) source = '';
    return { t: Number.isSafeInteger(e.t) ? e.t : Date.now(), m: category(e.m), s: source,
      l: Number.isSafeInteger(e.l) ? e.l : 0, p: pageName(e.p), n: Number.isSafeInteger(e.n) && e.n > 0 ? e.n : 1 };
  }
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* 仍可使用記憶體內的紀錄 */ }
  }
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || '[]');
    if (Array.isArray(saved)) list = saved.filter(function (e) { return e && e.m; }).slice(-20).map(record);
  } catch { /* 忽略損壞的舊紀錄 */ }
  save();
  function push(e) {
    if (!e || !e.m) return;
    var item = record({ t: Date.now(), m: e.m, s: e.s, l: e.l, p: e.p });
    try { if (window.WarmthMonitor) window.WarmthMonitor.error(item.m); } catch (err) { /* 監控中心只收固定分類（os/monitor-core.js） */ }
    // 同一個錯誤不管隔多久、中間有沒有夾著別的錯誤，都併成一筆：次數加一、時間改成最近這一次、移到最後面。
    // 只跟前一筆比的話，一直重複的錯誤會佔滿 20 筆，把最早那個真正的原因擠掉。
    var same = -1;
    for (var i = list.length - 1; i >= 0; i--) {
      var x = list[i];
      if (x.m === item.m && x.s === item.s && x.l === item.l && x.p === item.p) { same = i; break; }
    }
    if (same >= 0) {
      var hit = list.splice(same, 1)[0];
      hit.n++;
      hit.t = item.t;
      list.push(hit);
    } else {
      list.push(item);
      if (list.length > 20) list.shift();
    }
    save();
  }
  function errors() { return list.map(function (item) { return Object.assign({}, item); }); }
  window.addEventListener('error', function (e) { push({ m: e.message || (e.error && e.error.message) || '資源載入失敗', s: e.filename || (e.target && (e.target.src || e.target.href)) || '', l: e.lineno, p: cur() }); }, true);
  // 堆疊只用來找最上面那一格（出錯的地方）的檔案與行號，網址交給 record() 只留允許的檔名。
  // 只認堆疊格的寫法——Chrome「at 函式 (網址:行:欄)」、Firefox／Safari「函式@網址:行:欄」——訊息那一行可能有私人內容，不拿來猜。
  function where(stack) {
    // 兩個前綴都不能跨行。^ 和 $ 把 \r、U+2028、U+2029 也當成行尾，只擋 \n 的話，一大段用 \r 換行的訊息會讓比對一路掃到底、卡住畫面
    var m = /^(?:[ \t]*at (?:[^\n\r\u2028\u2029]*?\()?|[^@\n\r\u2028\u2029]*@)?([a-z][a-z0-9+.-]*:\/\/[^\s()]+?):(\d+):\d+\)?$/im.exec(typeof stack === 'string' ? stack : '');
    return m ? { s: m[1], l: Number(m[2]) } : { s: '', l: 0 };
  }
  // 分類固定寫 'Promise'：原因可能是 Symbol 或讀了會丟錯的物件，拿來接字串會讓這個處理函式自己出錯。
  window.addEventListener('unhandledrejection', function (e) { var w = { s: '', l: 0 }; try { w = where(e.reason && e.reason.stack); } catch (err) { /* 拿不到堆疊就只記分類 */ } push({ m: 'Promise', s: w.s, l: w.l, p: cur() }); });
  function cur() { try { return pageName(window.WarmthOS && window.WarmthOS.current); } catch (e) { return ''; } }
  // 最近開過的畫面（每 2 秒看一次）
  setInterval(function () { var c = cur(); if (c && pages[pages.length - 1] !== c) { pages.push(c); if (pages.length > 8) pages.shift(); } }, 2000);
  // 版本：網頁＋（App 裡才有的）App 建置編號
  function web() { var m = document.querySelector('meta[name="yw-build"]'); return m ? m.getAttribute('content') || '' : ''; }
  var appP = null;
  function app() {
    if (appP) return appP;
    appP = new Promise(function (ok) {
      var C = window.Capacitor, pf = '', A = null, done = false;
      try { if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) { ok(null); return; } pf = C.getPlatform(); A = C.Plugins && C.Plugins.App; } catch (e) { ok(null); return; }
      var end = function (i) { if (done) return; done = true; ok({ platform: pf, build: i && i.build != null ? String(i.build) : '', version: i && i.version != null ? String(i.version) : '' }); };
      if (!A || typeof A.getInfo !== 'function') { end(null); return; }
      setTimeout(function () { end(null); }, 1500);
      try { A.getInfo().then(end, function () { end(null); }); } catch (e) { end(null); }
    });
    return appP;
  }
  function build() { return app().then(function (a) { return { web: web(), app: a, channel: CHANNEL }; }); }
  function label(b) {
    var a = b && b.app, pn = a ? ({ android: 'Android', ios: 'iPhone' }[a.platform] || a.platform || '') : '';
    return { web: b && b.web ? '網頁版本 ' + b.web : '', app: a ? (a.build ? 'App 第 ' + a.build + ' 版（' + pn + '）' : pn + ' App') : '' };
  }
  // 回報「剛剛在哪個畫面」：最近開過的畫面（含現在這個），跳過 skip 裡的（例如設定、內測說明、錯誤回報本身）
  function lastPage(skip) {
    var l = pages.slice(), c = cur();
    if (c && l[l.length - 1] !== c) l.push(c);
    for (var i = l.length - 1; i >= 0; i--) if (!skip || skip.indexOf(l[i]) < 0) return l[i];
    return '';
  }
  async function services() {
    var report = { gateway: 'unchecked', sync: 'unknown', cache: 'unavailable', voice: 'unknown' };
    try {
      var official = window.YWOfficial, health = official?.health;
      if (!official?.base) report.gateway = 'config';
      else if (health && Number.isFinite(health.at)) {
        report.checkedAt = health.at;
        var problems = ['missing', 'access', 'rate', 'timeout', 'unavailable', 'invalid', 'network'];
        report.gateway = health.ready ? 'ready' : problems.includes(health.problem) ? health.problem : 'not_ready';
        if (Number.isInteger(health.status)) report.http = health.status;
        if (typeof health.voice === 'boolean') report.voice = health.voice ? 'configured' : 'unconfigured';
      }
    } catch { report.gateway = 'unavailable'; }
    try {
      var cloud = window.YWCloud?.status?.();
      if (cloud && ['idle', 'off', 'signedout', 'unavailable', 'syncing', 'error', 'wait'].includes(cloud.state)) {
        report.sync = cloud.state;
        report.syncEnabled = cloud.on === true;
      }
    } catch { report.sync = 'unavailable'; }
    try {
      if (window.caches && web()) {
        var names = await Promise.race([
          window.caches.keys(),
          new Promise(resolve => setTimeout(() => resolve(null), 1500))
        ]);
        report.cache = names === null ? 'timeout' : names.includes('yw-shell-' + web()) ? 'present' : 'missing';
      }
    } catch { report.cache = 'unavailable'; }
    return report;
  }
  function snapshot() {
    var sc = window.screen || {};
    var s = {
      build: web(), channel: CHANNEL, at: new Date().toISOString(), ua: navigator.userAgent, lang: navigator.language,
      screen: (sc.width || 0) + '×' + (sc.height || 0) + ' @' + (window.devicePixelRatio || 1), viewport: innerWidth + '×' + innerHeight,
      tz: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })(),
      standalone: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
      online: navigator.onLine, page: cur(), pages: pages.slice(), errors: errors()
    };
    try { var O = window.YWOfficial; if (O) s.official = { base: !!O.base, signedIn: !!O.signedIn, usage: O.usage ? { used: Number(O.usage.used), limit: Number(O.usage.limit) } : null }; } catch (e) { /* 略過 */ }
    // 模型連線類型（自訂名稱、模型與主機均不寫入報告）
    var prov = (window.WarmthOS && window.WarmthOS.fetch ? window.WarmthOS.fetch('/api/providers').then(function (r) { return r.json(); }) : Promise.resolve(null)).then(function (j) {
      if (!j || !j.providers) return null;
      var d = j.providers.filter(function (p) { return p.id === j.defaultId; })[0];
      if (!d) return { name: '還沒有設定' };
      var official = window.YWOfficial?.is?.(d.baseUrl);
      return { name: official ? '餘溫官方' : '自訂服務', kind: ['openai', 'anthropic', 'gemini'].includes(d.kind) ? d.kind : 'other' };
    }).catch(function () { return null; });
    return Promise.all([Promise.race([prov, new Promise(function (r) { setTimeout(function () { r(null); }, 1500); })]), app(), services()]).then(function (r) {
      s.services = r[2];
      if (r[0]) s.ai = r[0];
      if (r[1]) s.app = r[1];   // App 版：{ platform: 'android'|'ios', build: 建置編號, version }
      return s;
    });
  }
  window.YWDiag = { performance: () => import('./yw-perf.mjs').then(m=>m.open()), services: services, pageName: pageName, push: push, snapshot: snapshot, build: build, label: label, lastPage: lastPage, channel: CHANNEL, get errors() { return errors(); }, get pages() { return pages.slice(); } };
})();
