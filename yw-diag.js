/* 錯誤回報用的診斷資訊（外殼這一層）
 * 記下最近 20 個程式錯誤（外殼和各 App 的都算；各 App 的由 os/bridge.js 轉過來）、最近開過的畫面。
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
  var knownPages = new Set('AI Abyss Academy Account Album Alts Amethyst Anima AppLab Arrival Atlas Avatar Beta Blocklist Bluu BoardClub BoardWorkshop Buddy Camera CardClub CatPanic Farm ChessClub Chizu Clock Closet Components Connect Couple Create Creator Cycle Debate Device Diary DrawParty Dream Eats EternalNight Favorites Feedback Forum Frames Gallery GameCreator Games Gashapon Group Guide HeartPanic Help Home Hop IconStudio Identity Keyboard Letters LiarManor Library Link MCP Main Manor Market Me Memory Messages Moments Mood Music MyApp Mystery NeonCity NeonEntry Notes OST Paint Pay Percept Persona Pet PetMaker PhoneAgent Photos Proactive Read RoundTable Schedule Settings Shadow Shortcuts Sing SingLab Space Store Studio StudioPro TaPhone Travel TimeLab TrpgClub Tycoon Undercover Voice Wallet Wander Watch Weather Werewolf WorldBook XiangqiClub'.split(' '));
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
    var last = list[list.length - 1];
    if (last && last.m === item.m && last.s === item.s && last.l === item.l && last.p === item.p && item.t - last.t < 3000) {
      last.n++;
    } else {
      list.push(item);
      if (list.length > 20) list.shift();
    }
    save();
  }
  function errors() { return list.map(function (item) { return Object.assign({}, item); }); }
  window.addEventListener('error', function (e) { push({ m: e.message || (e.error && e.error.message) || '資源載入失敗', s: e.filename || (e.target && (e.target.src || e.target.href)) || '', l: e.lineno, p: cur() }); }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; push({ m: 'Promise：' + (r && (r.message || r)) , s: r && r.stack ? String(r.stack).split('\n')[1] : '', p: cur() }); });
  function cur() { try { return pageName(window.WarmthOS && window.WarmthOS.current); } catch (e) { return ''; } }
  // 記錄前景切換，短暫開啟的應用也不必等下一次輪詢。
  function remember() {
    var c = cur();
    if (c && pages[pages.length - 1] !== c) {
      pages.push(c);
      if (pages.length > 8) pages.shift();
    }
  }
  for (var event of ['wos:front','wos:shell-visible','pageshow']) window.addEventListener(event, remember);
  remember();
  // 版本：網頁＋（App 裡才有的）App 建置編號
  function web() { var m = document.querySelector('meta[name="yw-build"]'); return m ? m.getAttribute('content') || '' : ''; }
  var appP = null;
  function app() {
    if (appP) return appP;
    appP = new Promise(function (ok) {
      var C = window.Capacitor, pf = '', A = null, done = false;
      try { if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) { ok(null); return; } pf = C.getPlatform(); A = C.Plugins && C.Plugins.App; } catch (e) { ok(null); return; }
      var timer, end = function (i) { if (done) return; done = true; clearTimeout(timer); ok({ platform: pf, build: i && i.build != null ? String(i.build) : '', version: i && i.version != null ? String(i.version) : '' }); };
      if (!A || typeof A.getInfo !== 'function') { end(null); return; }
      timer = setTimeout(function () { end(null); }, 1500);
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
  async function limited(result) {
    var timer;
    try {
      return await Promise.race([result, new Promise(resolve => {
        timer = setTimeout(() => resolve(null), 1500);
      })]);
    } finally { clearTimeout(timer); }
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
        var names = await limited(window.caches.keys());
        report.cache = names === null ? 'timeout' : names.includes('yw-shell-' + web()) ? 'present' : 'missing';
      }
    } catch { report.cache = 'unavailable'; }
    return report;
  }
  function snapshot() {
    remember();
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
    return Promise.all([limited(prov), app(), services()]).then(function (r) {
      s.services = r[2];
      if (r[0]) s.ai = r[0];
      if (r[1]) s.app = r[1];   // App 版：{ platform: 'android'|'ios', build: 建置編號, version }
      return s;
    });
  }
  window.YWDiag = { performance: () => import('./yw-perf.mjs').then(m=>m.open()), services: services, pageName: pageName, push: push, snapshot: snapshot, build: build, label: label, lastPage: lastPage, channel: CHANNEL, get errors() { return errors(); }, get pages() { return pages.slice(); } };
})();
