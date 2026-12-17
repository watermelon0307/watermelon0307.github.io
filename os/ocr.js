/* 圖片文字辨識（OCR）· WARMTH OS
   讀字的順序（engine）：
   - 原生 App 的離線讀字（YWNative.ocr：iPhone 的 Apple Vision、wt-mllm 的離線模型；caps().ocr 說有才用，免費、不出手機）
   - 後端：Supabase Edge Function「ocr」（supabase/functions/ocr），Google 金鑰放在後端，瀏覽器拿不到；要登入餘溫
   - 這台裝置的 Google API Key（設定 → AI 與語音 → 圖片文字辨識）：後端還沒架好時用；Vision 沒開就改用 Gemini
   - 都沒有：用瀏覽器裡的 Tesseract.js（只載繁中＋英文；第一次要從 jsDelivr 下載辨識資料，之後瀏覽器會留著）
   什麼時候自動讀（when，跟 engine 分開設定）：
   - 12/12 起一律 all（每張都讀）：她說「刪掉什麼時候讀，默認全部都要讀，每張都要」。tap、need 只留著讓舊資料讀得懂
   - need（需要時讀）：只在 TA 的模型看不懂圖（why='novision'）、上傳表情包（why='sticker'）時自動讀
   - all（每張都讀）：傳照片、加表情包都讀
   改預設只要改下面的 DEFAULT_WHEN。main 上的 auto()／setAuto()（localStorage「warmth.ocr.auto」）照樣能用：auto() 就是「when 不是 tap」
   kind：sticker（表情包）｜photo（照片）｜doc（截圖、文件）｜hand（手寫）｜menu（菜單）——後端與 Vision、Gemini 的問法、送去的圖大小都看它
   - 這台裝置的金鑰只存在這個瀏覽器（localStorage「warmth.ocr」），不會放進網站的程式碼
   用法：WarmthOCR.read(圖, { kind }) → Promise<{ text, engine }>；圖可以是 Blob、canvas、data:／blob:／http 網址、/uploads/ 網址
         WarmthOCR.ready(why) → 這次要不要自動讀（照 when，而且有馬上能用的辨識）；engineReady() → 有沒有不用下載的辨識
         WarmthOCR.config()／setConfig({ key, when, mode })；WarmthOCR.test() → 讀一張測試圖 */
(function () {
  'use strict';
  if (window.WarmthOCR) return;
  var KEY = 'warmth.ocr';
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  // Gemini 讀字用的型號：先用會自動跟新版走的別名，再退到明確的 3.x；2.0、2.5 已停用不再列
  var GEMINI = ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  var DEFAULT_WHEN = 'all';     // 她 12/12：「刪掉什麼時候讀，默認全部都要讀，每張都要」——設定頁不再有這個選項，when 一律是 all
  var WHENS = ['tap', 'need', 'all'], MODES = ['auto', 'server', 'key', 'local'];
  var DOC_KINDS = { doc: 1, hand: 1, menu: 1 };

  var pendingConfig = null;
  function config(strict) {
    var o = pendingConfig;
    if (!o) {
      try {
        var raw = localStorage.getItem(KEY);
        o = raw === null ? {} : JSON.parse(raw);
      } catch (e) { o = null; }
    }
    // 沒有設定可採用預設值。讀取失敗或資料毀損時無從確認使用者是否限定離線。
    if (!o || typeof o !== 'object' || Array.isArray(o)) {
      if (strict) return null;
      o = {mode:'local',w3:1};
    }
    // 舊版（沒有 when）：用哪一種辨識照舊（預設離線）；什麼時候讀看 main 的「warmth.ocr.auto」，沒有就用預設
    var mode = o.mode === 'need' ? 'auto' : MODES.indexOf(o.mode) >= 0 ? o.mode : 'auto';
    // 12/12 起每張都讀：舊設定是「只在按的時候讀」時留下的離線辨識（不會自動讀）換成「自動」，只換一次（w3）；之後她在進階自己選離線就照她的
    if (o.w3 !== 1 && mode === 'local') mode = 'auto';
    var when = DEFAULT_WHEN;
    // modeAuto：選「需要時」「每張都讀」時，從離線辨識自動換成「自動」；改回「只在我按的時候讀」會換回離線（她自己選過辨識方式就不動）
    return { v: 2, w3: 1, when: when, mode: mode, modeAuto: o.modeAuto === 1 && mode === 'auto' ? 1 : 0, key: String(o.key || '').trim(), engine: o.engine === 'gemini' || o.engine === 'vision' ? o.engine : '', model: String(o.model || ''), local: o.local !== false, server: String(o.server || '').trim() };
  }
  /** main 的介面：自動讀字開了沒（when 不是 tap）；setAuto(true) ＝每張都讀、false ＝只在按的時候 */
  function auto() { return config().when !== 'tap'; }
  function setAuto(on) { try { localStorage.setItem('warmth.ocr.auto', on ? '1' : '0'); } catch (e) { /* 略過 */ } return setConfig({ when: on ? 'all' : 'tap' }); }
  function setConfig(p) {
    var c = config();
    if (p && typeof p === 'object') {
      if ('key' in p) { var k = String(p.key || '').trim(); if (k !== c.key) { c.key = k; c.engine = ''; c.model = ''; } }
      if ('engine' in p) c.engine = p.engine || '';
      if ('model' in p) c.model = p.model || '';
      if ('local' in p) c.local = p.local !== false;
      if ('mode' in p && p.mode === 'need') { c.when = 'need'; if (c.mode === 'local') { c.mode = 'auto'; c.modeAuto = 1; } }   // 舊的寫法：mode 'need'＝需要時讀
      else if ('mode' in p && MODES.indexOf(p.mode) >= 0) { c.mode = p.mode; c.modeAuto = 0; }   // 她自己選的辨識方式：之後換「什麼時候讀」都不動它
      if ('when' in p && WHENS.indexOf(p.when) >= 0) {
        c.when = DEFAULT_WHEN;   // 一律每張都讀
        if (!('mode' in p)) {
          // 自動讀不用離線辨識（要下載、很慢），所以從離線換成「自動」；改回「只在我按的時候讀」就換回離線，按的時候照舊不出這台裝置
          if (c.when !== 'tap' && c.mode === 'local') { c.mode = 'auto'; c.modeAuto = 1; }
          else if (c.when === 'tap' && c.modeAuto && c.mode === 'auto') { c.mode = 'local'; c.modeAuto = 0; }
        }
        try { localStorage.setItem('warmth.ocr.auto', c.when === 'tap' ? '0' : '1'); } catch (e) { /* 略過 */ }   // 跟 main 的記號一致
      }
      if ('server' in p) c.server = String(p.server || '').trim();
    }
    c.v = 2;
    try { localStorage.setItem(KEY, JSON.stringify(c)); pendingConfig = null; }
    catch (e) { pendingConfig = Object.assign({},c); }
    refresh();
    return c;
  }
  // 原生 App 的離線讀字（YWNative.ocr）：caps().ocr 明說有才用；網頁版一律沒有。
  // caps() 每次都問（App 回到前景時能力可能變了）；回 Promise 的話用上一次的答案，最多 5 秒問一次
  var nativeAsync = { v: null, at: 0 };
  function nativeOcr() {
    var N = null;
    try { N = (window.top && window.top.YWNative) || window.YWNative || null; } catch (e) { N = window.YWNative || null; }
    if (!N || typeof N.ocr !== 'function' || typeof N.caps !== 'function') return null;
    var c = null;
    try {
      var r = N.caps();
      if (r && typeof r.then === 'function') {
        if (Date.now() - nativeAsync.at > 5000) { nativeAsync.at = Date.now(); r.then(function (x) { nativeAsync.v = x || {}; }, function () { nativeAsync.v = {}; }); }
        c = nativeAsync.v;
      } else c = r;
    } catch (e) { c = null; }
    return c && c.ocr === true ? N : null;
  }
  function kindOf(opt) { var k = opt && opt.kind; return opt && opt.sticker ? 'sticker' : /^(sticker|photo|doc|hand|menu)$/.test(k || '') ? k : 'photo'; }

  // ---------- 圖 → 畫布（大圖縮小；透明的表情包墊一個跟字對比的底色） ----------
  function hostFetch(u) {
    try { var W = window.WOS; if (W && W.host && W.host.fetch) return W.host.fetch(u); } catch (e) { /* 略過 */ }
    return fetch(u);
  }
  function toBlob(src) {
    if (!src) return Promise.reject(new Error('沒有圖片'));
    // Blob 可能是別的視窗做的（最上層的 os/see.js 轉好的圖）：instanceof 會失敗，所以看它長得像不像 Blob
    if ((typeof Blob !== 'undefined' && src instanceof Blob) || (typeof src === 'object' && typeof src.slice === 'function' && typeof src.size === 'number' && typeof src.type === 'string' && !src.getContext)) return Promise.resolve(src);
    if (src && src.getContext) return new Promise(function (res, rej) { src.toBlob(function (b) { if (b) res(b); else rej(new Error('讀不出這張圖')); }, 'image/png'); });
    var u = String(src);
    var go = /^\/uploads\//.test(u) ? hostFetch(u) : fetch(u);
    return Promise.resolve(go).then(function (r) { if (!r || !r.ok) throw new Error('讀不到圖片'); return r.blob(); });
  }
  function loadImg(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { res({ im: im, done: function () { URL.revokeObjectURL(url); } }); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('讀不出這張圖（HEIC 等格式請先轉成 JPG）')); };
      im.src = url;
    });
  }
  function canvasOf(blob, max, minSide) {
    return loadImg(blob).then(function (L) {
      try {
        var w = L.im.naturalWidth || 1, h = L.im.naturalHeight || 1;
        var k = Math.min(max / Math.max(w, h), 1);
        if (minSide && Math.min(w, h) * k < minSide) k = Math.min(max / Math.max(w, h), minSide / Math.min(w, h));   // 小張的表情包放大一點比較好讀
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        var g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(L.im, 0, 0, c.width, c.height);
        // 有透明的地方：看看不透明的部分偏亮還偏暗，墊相反的底色（白字配深底、黑字配白底）
        var px = null;
        try { px = g.getImageData(0, 0, c.width, c.height).data; } catch (e) { px = null; }
        if (px) {
          var clear = 0, lum = 0, n = 0, step = Math.max(4, Math.floor(px.length / 4 / 6000) * 4);
          for (var i = 0; i < px.length; i += step) {
            var a = px[i + 3];
            if (a < 200) clear++;
            if (a > 160) { lum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; n++; }
          }
          var total = px.length / step;
          if (clear / total > 0.04) {
            var bright = n ? lum / n > 150 : false;
            var c2 = document.createElement('canvas');
            c2.width = c.width; c2.height = c.height;
            var g2 = c2.getContext('2d');
            g2.fillStyle = bright ? '#2A2D36' : '#FFFFFF';
            g2.fillRect(0, 0, c2.width, c2.height);
            g2.drawImage(c, 0, 0);
            c = c2;
          }
        }
        L.done();
        return c;
      } catch (e) { L.done(); throw e; }
    });
  }
  function base64Of(canvas) {
    var d = canvas.toDataURL('image/jpeg', 0.92);
    return { mime: 'image/jpeg', data: d.slice(d.indexOf(',') + 1) };
  }

  // ---------- 後端（Supabase Edge Function「ocr」）----------
  var SRV = 'warmth.ocr.srv', srv = null;   // 後端最近一次的狀況：missing（還沒部署）｜nokey（沒設定金鑰）｜down（連不到）
  function authCfg() { var c = null; try { c = window.top.YOWEN_AUTH_CONFIG; } catch (e) { c = null; } return c || window.YOWEN_AUTH_CONFIG || null; }
  // 登入授權只交給部署端指定的 OCR 服務。不得從還原的偏好設定指定接收者。
  function trustedUrl(raw) {
    if (!raw) return '';
    try {
      var u = new URL(raw);
      if (u.protocol !== 'https:' && !(u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))) return '';
      if (u.username || u.password || u.search || u.hash) return '';
      return u.origin + u.pathname.replace(/\/+$/, '');
    } catch (e) { return ''; }
  }
  function serverURL() {
    var c = config(), a = authCfg() || {}, base = trustedUrl(a.supabaseUrl);
    var service = a.ocrUrl ? trustedUrl(a.ocrUrl) : base ? base + '/functions/v1/ocr' : '';
    return c.server && trustedUrl(c.server) !== service ? '' : service;
  }
  function apikey() { var a = authCfg(); return a ? String(a.supabasePublishableKey || a.supabaseAnonKey || '') : ''; }
  function storedToken() {
    try {
      var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null');
      var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token));
      return t ? String(t) : '';
    } catch (e) { return ''; }
  }
  function token() {
    // 外殼的登入元件會在快過期時換新的；拿不到就用存著的
    try {
      var Y = window.top.YowenID;
      if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (t) { return t || storedToken(); }, storedToken);
    } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }
  function mark(state) {
    srv = state ? { state: state, at: Date.now() } : null;
    try { if (srv) sessionStorage.setItem(SRV, JSON.stringify(srv)); else sessionStorage.removeItem(SRV); } catch (e) { /* 略過 */ }
  }
  function lastState() {
    if (srv) return srv;
    try { srv = JSON.parse(sessionStorage.getItem(SRV) || 'null'); } catch (e) { srv = null; }
    return srv;
  }
  function blocked() {   // 剛剛試過不能用：先別一直試（還沒部署十分鐘、連不到兩分鐘）
    var s = lastState();
    if (!s) return false;
    return Date.now() - s.at < (s.state === 'down' ? 120000 : 600000);
  }
  function mkErr(code, msg, final) { var e = new Error(msg); e.code = code; e.final = !!final; return e; }
  // 同一台裝置更換帳號或修改服務設定後，舊工作不能繼續送圖、寫入快取或改用別的服務。
  var session = null, leaving = false;
  function currentSelection() {
    var c = config(true), a = authCfg() || {};
    if (!c) return null;
    return [c.mode, c.local, c.key, c.server, a.supabaseUrl, a.ocrUrl];
  }
  function discard() {
    var old = session;
    session = null;
    if (old) {
      old.pending.clear();
      old.cache.clear();
      old.controllers.forEach(function (ctl) { ctl.abort(); });
    }
  }
  function refresh() {
    var selected = currentSelection();
    if (session && (!selected || selected.some(function (v, i) { return v !== session.selected[i]; }))) discard();
    return selected;
  }
  function leave() { leaving = true; pendingConfig = null; discard(); }
  function permitted() {
    if (leaving) return false;
    try {
      var owner = window.top.YWIdn || window.YWIdn;
      return !owner || !owner.isCurrent || owner.isCurrent() !== false;
    } catch (_) { return false; }
  }
  function current() {
    if (!permitted()) { leave(); return null; }
    var selected = refresh();
    if (!selected) return null;
    if (!session) session = {
      selected:selected, controllers:new Set(), pending:new Map(),
      cache:new Map(), chars:0, blobs:new WeakMap(), nextBlob:0
    };
    return session;
  }
  function expired() { return mkErr('cancelled', '讀字已取消，請確認目前的帳號和設定。', true); }
  function check(job) { if (session !== job || current() !== job) throw expired(); }
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key.endsWith(KEY)) {
      if (pendingConfig && pendingConfig.mode !== 'local') pendingConfig=null;
      // 先撤銷再恢復的跨分頁寫入也算新一輪授權。
      if (!e.key || !e.newValue || !e.oldValue) discard();
      else {
        try {
          var a = JSON.parse(e.oldValue), b = JSON.parse(e.newValue);
          if (['mode','server','key','local'].some(function (k) { return a[k] !== b[k]; })) discard();
        } catch (_) { discard(); }
      }
    }
  });
  document.addEventListener('yw:owner-leaving', leave, {once:true});
  try {
    if (window !== window.top) {
      window.top.document.addEventListener('yw:owner-leaving', leave, {once:true});
      window.addEventListener('pagehide', function (e) {
        if (!e.persisted) window.top.document.removeEventListener('yw:owner-leaving', leave);
      });
    }
  } catch (_) { /* 跨來源不使用外殼授權 */ }

  // 等到本文讀完才停止計時。拒絕重新導向，避免請求中的圖片或憑證換了接收者。
  async function request(job, url, init) {
    check(job);
    var ctl = window.AbortController ? new AbortController() : null, timer;
    if (ctl) {
      job.controllers.add(ctl);
      timer = setTimeout(function () { ctl.abort(); }, 30000);
    }
    try {
      var r = await fetch(url, Object.assign({},init,{redirect:'error',signal:ctl ? ctl.signal : undefined}));
      check(job);
      var j = await r.json().catch(function () { return null; });
      check(job);
      if (ctl && ctl.signal.aborted) throw mkErr('timeout', '讀字回覆逾時，請先確認用量。', true);
      return {r:r, j:j};
    } catch (e) {
      check(job);
      if (init.method === 'POST') throw mkErr('unconfirmed','讀字回應中斷，請先確認用量。',true);
      throw e;
    } finally {
      clearTimeout(timer);
      if (ctl) job.controllers.delete(ctl);
    }
  }
  function dispatchId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    if (!window.crypto || !crypto.getRandomValues) throw mkErr('off','無法建立讀字收據',true);
    var bytes=crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&15)|64;
    bytes[8]=(bytes[8]&63)|128;
    return Array.from(bytes,function (b,i) {
      return ([4,6,8,10].includes(i)?'-':'')+b.toString(16).padStart(2,'0');
    }).join('');
  }
  async function server(img, kind, job) {
    var url = serverURL();
    if (!url) throw mkErr('off', '沒有設定可信任的讀字服務', true);
    var t = await token();
    check(job);
    if (!t) throw mkErr('auth', '要先登入餘溫才能用後端讀字');
    var result;
    try {
      result = await request(job, url, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t, apikey: apikey() },
        body: JSON.stringify({ dispatch: dispatchId(), image: img.data, mime: img.mime, kind: kind || 'photo' })
      });
    } catch (e) {
      check(job);
      mark('down');
      throw mkErr('unconfirmed', '讀字回應中斷，請先確認用量。', true);
    }
    check(job);
    var r = result.r, j = result.j;
    if (r.ok && j && typeof j.text === 'string') { mark(null); return { text:j.text, via:j.engine || '' }; }
    var code = (j && j.code) || '';
    if (code === 'duplicate') throw mkErr('duplicate','已受理同一筆讀字請求，不會重複送出',true);
    if (r.status === 429) throw mkErr('rate', '讀太多張了，等一下再試', true);
    if (r.headers.get('x-should-retry') === 'false') throw mkErr('declined','讀字服務已停止這次請求',true);
    if (r.status === 404) { mark('missing'); throw mkErr('missing', '後端還沒部署讀字功能'); }
    if (code === 'no_key') { mark('nokey'); throw mkErr('nokey', '後端還沒設定 Google 金鑰'); }
    if (r.status === 401) throw mkErr('auth', '要先登入餘溫才能用後端讀字', true);
    // 只有明確的設定錯誤才能改用自己的金鑰，連線或結算不明時不可重複計費。
    var refused = code === 'bad_key' || code === 'key_restricted' || code === 'vision_off';
    throw mkErr('upstream', '後端回應錯誤（' + r.status + '）', !refused);
  }
  /** 後端現在能不能用（設定頁顯示）：ok｜nokey｜missing｜down｜auth｜off */
  async function serverStatus() {
    var job = current(), url = serverURL();
    if (!job || !url) return { state:'off' };
    try {
      var t = await token();
      check(job);
      var h = { apikey: apikey() };
      if (t) h.Authorization = 'Bearer ' + t;
      var result = await request(job, url, {headers:h});
      check(job);
      var r = result.r, j = result.j;
      if (r.status === 404) { mark('missing'); return { state:'missing' }; }
      if (r.ok && j && j.ok) {
        if (!j.ready) { mark('nokey'); return { state:'nokey' }; }
        mark(null);
        return { state:t ? 'ok' : 'auth', engine:j.engine || '' };
      }
      if (r.status === 401) return { state:'auth' };
      return { state:'down' };
    } catch (e) { return { state:e.code === 'cancelled' ? 'off' : 'down' }; }
  }

  // ---------- Google Cloud Vision ----------
  function errOf(r, j, who) {
    var e = (j && (j.error || (j.responses && j.responses[0] && j.responses[0].error))) || {};
    var msg = String(e.message || ('HTTP ' + r.status));
    if (r.headers.get('x-should-retry') === 'false') return mkErr('declined','讀字服務已停止這次請求',true);
    var x = mkErr('upstream', who + '（HTTP ' + r.status + '）', true);
    x.status = String(e.status || '');
    x.http = r.status;
    x.disabled = /has not been used|is disabled|SERVICE_DISABLED|API_KEY_SERVICE_BLOCKED|are blocked|not enabled/i.test(msg) || /SERVICE_DISABLED/.test(JSON.stringify(e.details || ''));
    x.badKey = /API key not valid|API_KEY_INVALID|invalid api key/i.test(msg);
    x.billing = /billing/i.test(msg) || /BILLING_DISABLED/.test(JSON.stringify(e.details || ''));
    return x;
  }
  // 表情包用 TEXT_DETECTION（短字、藝術字）；照片、文件、手寫、菜單用 DOCUMENT_TEXT_DETECTION（段落、密集的字），跟後端一樣
  function visionReq(img, kind) {
    var sticker = kind === 'sticker';
    return { requests: [{ image: { content: img.data }, features: [{ type: sticker ? 'TEXT_DETECTION' : 'DOCUMENT_TEXT_DETECTION' }], imageContext: { languageHints: sticker ? ['zh-Hant', 'zh', 'en', 'ja', 'ko'] : ['zh-Hant', 'en'] } }] };
  }
  function vision(key, img, kind, job) {
    return request(job, 'https://vision.googleapis.com/v1/images:annotate', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key':key },
      body: JSON.stringify(visionReq(img, kind))
    }).then(function (result) {
      check(job);
      var r = result.r, j = result.j;
      if (!r.ok && r.headers.get('x-should-retry') === 'false') throw mkErr('declined','讀字服務已停止這次請求',true);
      if (!r.ok || !j || j.error || !Array.isArray(j.responses) || !j.responses[0] || j.responses[0].error) throw errOf(r, j, 'Google Vision');
      var res = (j.responses && j.responses[0]) || {};
      return String((res.fullTextAnnotation && res.fullTextAnnotation.text) || (res.textAnnotations && res.textAnnotations[0] && res.textAnnotations[0].description) || '');
    });
  }
  // ---------- Gemini（同一把 Google 金鑰沒開 Vision 時） ----------
  // 問法依 kind 分開；共同要求：字形照抄、不做繁簡轉換、不改錯字（跟後端 supabase/functions/ocr 同一套）
  var RULE = '字形照抄：不要做繁簡轉換、不要改錯字或改寫，保留換行；直排的字由右往左、由上往下讀。不要翻譯、不要解釋、不要描述畫面。圖上沒有任何文字的話，只回：（沒有文字）';
  var ASK = {
    sticker: '這是一張聊天用的表情包或梗圖。把圖上看得到的文字照原樣抄下來。' + RULE,
    photo: '把這張照片裡看得到的文字照原樣抄下來（招牌、包裝、螢幕、紙條上的字都算）；看不清楚的字寫「？」。' + RULE,
    doc: '這是一張截圖、文件或書頁。把上面的文字完整照抄，保留段落；表格一列寫一行、欄位之間用「｜」隔開；看不清楚的字寫「？」。' + RULE,
    hand: '這是手寫的字（筆記、便條、卡片）。照原樣抄下來；看不清楚的字寫「？」，不要猜成別的字。' + RULE,
    menu: '這是一張菜單或價目表。照原樣抄下來：保留分組標題，一個品項一行，品項和價格寫在同一行；看不清楚的字寫「？」。' + RULE
  };
  // 參數：不設 temperature；思考壓到最低（不行就 LOW，再不行就不帶）；看圖用高解析度（讀字要準，多一點 token 值得）
  function geminiBody(img, kind, think, media) {
    var g = { maxOutputTokens: 2048 };
    if (think) g.thinkingConfig = { thinkingLevel: think };
    if (media) g.mediaResolution = 'MEDIA_RESOLUTION_HIGH';
    return { contents: [{ role: 'user', parts: [{ inline_data: { mime_type: img.mime, data: img.data } }, { text: ASK[kind] || ASK.photo }] }], generationConfig: g };
  }
  function gemini(key, img, prefer, kind, job) {
    var list = prefer && GEMINI.indexOf(prefer) >= 0 ? [prefer].concat(GEMINI.filter(function (m) { return m !== prefer; })) : GEMINI.slice();
    var lastErr = null;
    function next(i, think, media) {
      if (i >= list.length) return Promise.reject(lastErr || new Error('Gemini：找不到能用的模型'));
      var m = list[i];
      return request(job, 'https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key':key },
        body: JSON.stringify(geminiBody(img, kind, think, media))
      }).then(function (result) {
        check(job);
        var r = result.r, j = result.j;
        if (!r.ok && r.headers.get('x-should-retry') === 'false') throw mkErr('declined','讀字服務已停止這次請求',true);
        var raw = JSON.stringify(j || '');
        if (r.status === 400 && think && /think/i.test(raw)) return next(i, think === 'MINIMAL' ? 'LOW' : '', media);   // 這個型號不吃 MINIMAL
        if (r.status === 400 && media && /media_?resolution/i.test(raw)) return next(i, think, false);
        if (r.status === 404 || (r.status === 400 && /model|not found|is not supported|unknown name/i.test(raw))) { lastErr = errOf(r, j, 'Gemini'); return next(i + 1, 'MINIMAL', true); }
        if (!r.ok || !Array.isArray(j?.candidates?.[0]?.content?.parts)) throw errOf(r, j, 'Gemini');
        var c = j.candidates && j.candidates[0], parts = (c && c.content && c.content.parts) || [];
        var t = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('').trim();
        if (/^[（(]?沒有文字[）)]?$/.test(t)) t = '';
        if (m !== config().model) setConfig({ model: m });
        return t;
      });
    }
    return next(0, 'MINIMAL', true);
  }
  // ---------- 瀏覽器裡的 Tesseract（沒有金鑰時） ----------
  var tess = null, tessIdle = 0, tessLoading = null;
  function loadTess() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tessLoading) return tessLoading;
    tessLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = TESS; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () { if (window.Tesseract) res(window.Tesseract); else rej(new Error('文字辨識程式沒有載入')); };
      s.onerror = function () { tessLoading = null; rej(new Error('下載不到文字辨識程式（要連得上網路）')); };
      document.head.appendChild(s);
    });
    return tessLoading;
  }
  function local(canvas, onProgress) {
    return loadTess().then(function (T) {
      clearTimeout(tessIdle);
      if (!tess) tess = T.createWorker(['chi_tra', 'eng'], 1, { logger: function (m) { if (onProgress && m && m.status) try { onProgress(m); } catch (e) { /* 略過 */ } } });
      return Promise.resolve(tess).then(function (w) {
        return w.recognize(canvas).then(function (r) {
          tessIdle = setTimeout(function () { var x = tess; tess = null; Promise.resolve(x).then(function (y) { try { y.terminate(); } catch (e) { /* 略過 */ } }); }, 90000);
          var d = (r && r.data) || {};
          try { localStorage.setItem('warmth.ocr.tess', '1'); } catch (e) { /* 略過 */ }   // 辨識資料已經在瀏覽器裡（下次不用再提醒要下載）
          var conf = typeof d.confidence === 'number' ? d.confidence : 60;
          var t = String(d.text || '');
          return conf < 35 ? '' : t;   // 太沒把握的多半是雜訊
        });
      }, function (e) { tess = null; throw e; });
    });
  }

  // ---------- 整理讀到的字 ----------
  function tidy(t) {
    return String(t || '').replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/[ \t　]+/g, ' ').trim(); }).filter(function (l) {
      if (!l) return false;
      var real = l.replace(/[^㐀-鿿぀-ヿA-Za-z0-9가-힯]/g, '');
      return real.length >= 1;
    }).join('\n').slice(0, 4000);
  }

  // 同一份字串或 Blob 的並行讀取共用一次請求。限制快取筆數及字串大小，不持有大型圖檔。
  function imageKey(job,src,kind) {
    if (typeof src === 'string') return kind + ':' + src;
    if (!src || typeof src !== 'object' || typeof src.slice !== 'function' ||
        typeof src.size !== 'number' || typeof src.type !== 'string') return '';
    if (!job.blobs.has(src)) job.blobs.set(src,++job.nextBlob);
    return kind + '/blob/' + job.blobs.get(src);
  }
  function remember(job,key,result) {
    var size = key.length + (result ? result.text.length : 0);
    if (job.cache.has(key)) {
      job.chars -= job.cache.get(key).size;
      job.cache.delete(key);
    }
    if (size > 512 * 1024) return;
    job.cache.set(key,{result:result,size:size,until:result?0:Date.now()+120000});
    job.chars += size;
    while (job.cache.size > 64 || job.chars > 2 * 1024 * 1024) {
      var oldest = job.cache.keys().next().value;
      job.chars -= job.cache.get(oldest).size;
      job.cache.delete(oldest);
    }
  }
  function read(src, opt) {
    opt = opt || {};
    var kind = kindOf(opt);
    var job = current();
    if (!job) return Promise.reject(expired());
    var ck = imageKey(job,src,kind);
    if (ck && job.pending.has(ck)) return job.pending.get(ck);
    if (ck && !opt.fresh && job.cache.has(ck)) {
      var hit = job.cache.get(ck);
      job.cache.delete(ck);
      job.cache.set(ck,hit);
      if (hit.result) return Promise.resolve(hit.result);
      if (Date.now()<hit.until) return Promise.reject(mkErr('stopped','剛才的辨識未完成，請先確認用量。',true));
    }
    var c = config();
    var mode = c.mode, N = opt.noNative ? null : nativeOcr();
    var trySrv = (mode === 'auto' || mode === 'server') && !!serverURL() && (mode === 'server' || opt.fresh || !blocked());
    var serverOnly = mode === 'server' && !trySrv;
    if (serverOnly && !N) return Promise.reject(mkErr('off', '沒有設定可信任的讀字服務', true));
    var localOK = !opt.noLocal && c.local !== false;
    var wantLocal = mode === 'local' || (!trySrv && !c.key);   // 這次本來要用瀏覽器內建辨識
    var useLocal = wantLocal && localOK;                        // 但自動辨識（noLocal）不硬跑 Tesseract，交給上層軟性略過
    if (wantLocal && !useLocal && !N) return Promise.reject(new Error('還沒有設定文字辨識'));
    var blob0 = null;
    var p = toBlob(src).then(function (blob) {
      check(job);
      blob0 = blob;
      // 原生 App 的離線讀字排第一：免費、不出手機；失敗就照原本的順序
      if (N) return Promise.resolve(N.ocr(blob, { kind: kind })).then(function (r) {
        var t = r && typeof r === 'object' ? r.text : r;
        if (typeof t !== 'string') throw new Error('native');
        return { done: { text: tidy(t), engine: 'native' } };
      }).catch(function () {
        if (wantLocal && !useLocal) throw new Error('還沒有設定文字辨識');
        return {};
      });
      return {};
    }).then(function (x) {
      check(job);
      if (x.done) return x;
      if (serverOnly) throw mkErr('off', '沒有設定可信任的讀字服務', true);
      // 文件、手寫、菜單送大一點（長邊 2400：Vision 按張計價，圖大不變貴）；離線辨識 1800；其他 1600
      return canvasOf(blob0, useLocal ? 1800 : DOC_KINDS[kind] ? 2400 : 1600, kind === 'sticker' ? 360 : 0);
    }).then(function (cv) {
      check(job);
      if (cv && cv.done) return cv.done;
      var viaLocal = function () { return local(cv, opt.onProgress).then(function (t) { return { text: tidy(t), engine: 'local' }; }); };
      if (useLocal) return viaLocal();
      var img = base64Of(cv);
      if (trySrv) {
        return server(img, kind, job).then(function (r) { return { text: tidy(r.text), engine: 'server', via: r.via }; }, function (e) {
          // 後端不能用：照設定改用這台裝置的金鑰或瀏覽器內建辨識；「只用後端」就直接告訴你為什麼
          check(job);
          if (mode === 'server' || e.final) throw e;
          if (c.key) return viaKey();
          if (localOK) return viaLocal();
          throw e;
        });
      }
      return viaKey();
      function viaKey() {
        var viaGemini = function () { return gemini(c.key, img, c.model, kind, job).then(function (t) { check(job); if (c.engine !== 'gemini') setConfig({ engine: 'gemini' }); return { text: tidy(t), engine: 'gemini' }; }); };
        if (c.engine === 'gemini') return viaGemini();
        return vision(c.key, img, kind, job).then(function (t) {
          check(job);
          if (c.engine !== 'vision') setConfig({ engine: 'vision' });
          return { text: tidy(t), engine: 'vision' };
        }, function (e) {
          check(job);
          if (e.badKey) throw new Error('Google API Key 不對：請到「AI 服務 → 圖片文字辨識」重新貼一次');
          if ([200,400,403].includes(e.http) && (e.disabled || e.http === 403 || e.status === 'PERMISSION_DENIED')) {
            return viaGemini().catch(function (e2) {
              if (e2.final) throw e2;
              throw new Error(e.billing
                ? '這把 Google 金鑰的專案還沒綁定帳單，Cloud Vision 不能用（每月前 1000 張免費，但要先綁定帳單），也不能用 Gemini。到 Google Cloud 主控台為這個專案綁定帳單就可以了。（' + String(e2.message || '').slice(0, 120) + '）'
                : '這把 Google 金鑰還不能用 Cloud Vision，也不能用 Gemini。到 Google Cloud 主控台為這個專案啟用「Cloud Vision API」就可以了。（' + String(e2.message || '').slice(0, 120) + '）');
            });
          }
          throw e;
        });
      }
    }).then(function (r) {
      check(job);
      if (ck) remember(job,ck,r);
      return r;
    }, function (error) {
      check(job);
      // 同一張圖可能還有其他背景讀取。結果不明時短暫抑制重送，明確手動重讀不受影響。
      if (ck && error?.final) remember(job,ck,null);
      throw error;
    });
    if (ck) {
      job.pending.set(ck,p);
      var finish = function () { if (job.pending.get(ck) === p) job.pending.delete(ck); };
      p.then(finish,finish);
    }
    return p;
  }

  // 測試：畫一張有字的圖來讀
  function test() {
    var c = document.createElement('canvas');
    c.width = 420; c.height = 160;
    var g = c.getContext('2d');
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111111'; g.font = '700 46px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textBaseline = 'middle';
    g.fillText('餘溫 OCR 測試', 24, 58);
    g.font = '700 38px sans-serif'; g.fillText('Hello 123', 24, 116);
    var t0 = performance.now();
    return read(c, { fresh: true, kind: 'doc' }).then(function (r) { return { ok: !!r.text, text: r.text, engine: r.engine, via: r.via || '', ms: Math.round(performance.now() - t0) }; });
  }

  /** 有沒有不用下載、馬上能用的辨識（原生 App、後端、這台裝置的金鑰）；離線辨識不算（要下載資料、比較慢） */
  function engineReady() {
    if (!permitted()) return false;
    var c = config(true);
    if (!c) return false;
    if (nativeOcr()) return true;
    if (c.mode === 'local') return false;
    if (c.key && c.mode !== 'server') return true;
    return (c.mode === 'auto' || c.mode === 'server') && !!serverURL() && !!storedToken() && !blocked();
  }
  /** 這次要不要自動讀字。why：'photo'（傳照片）｜'novision'（TA 的模型看不懂圖）｜'sticker'（上傳表情包）
      tap：都不自動；need：只有 novision、sticker；all：都讀。都要有馬上能用的辨識 */
  function ready(why) {
    var w = config().when;
    if (w === 'tap') return false;
    if (w === 'need' && why !== 'novision' && why !== 'sticker') return false;
    return engineReady();
  }

  window.WarmthOCR = {
    read: read,
    test: test,
    config: config,
    setConfig: setConfig,
    ready: ready,
    engineReady: engineReady,
    auto: auto,
    setAuto: setAuto,
    nativeReady: function () { return !!nativeOcr(); },
    /** 離線辨識的資料下載過沒（下載過就不用再說「第一次要下載」） */
    localWarm: function () { try { return localStorage.getItem('warmth.ocr.tess') === '1'; } catch (e) { return false; } },
    DEFAULT_WHEN: DEFAULT_WHEN,
    /** 後端現在能不能用：Promise<{ state: ok｜nokey｜missing｜down｜auth｜off, engine }> */
    serverStatus: serverStatus,
    serverURL: serverURL,
    /** 引擎的名字（給畫面顯示）；後端會附上它用的是 Vision 還是 Gemini */
    engineName: function (e, via) {
      var n = function (x) { return x === 'vision' ? 'Google Vision' : x === 'gemini' ? 'Gemini' : x === 'local' ? '瀏覽器內建辨識' : x === 'native' ? '這台裝置內建的讀字' : ''; };
      if (e === 'server') return '後端' + (n(via) ? ' · ' + n(via) : '');
      return n(e);
    }
  };
})();
