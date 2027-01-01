/* 餘溫 WARMTH · Live2D 引擎（window.YWLive2D）
   讓角色的 Live2D 模型在任何畫面動起來：說話嘴巴會動、表情跟著情緒換、點她有反應與氣泡、按住來回摸她會瞇眼搖尾巴。
   通用：任何角色只要有 data.stage = { type:'live2d', model, profile, poster } 就能用；角色專屬的東西（哪些參數能動、情緒怎麼對應、
   哪裡可以摸、說什麼）全部寫在模型資料夾的 profile.json，這個檔不認得任何特定角色。

   ── 用法（在 os/*.html 的畫面裡；這個檔載在要顯示她的那個畫面，不是最上層）──
     <link rel="stylesheet" href="l2d.css"><script src="l2d.js"></script>
     var h = YWLive2D.mount(el, { characterId, stage, framing:'full', onState: fn });   // 立刻回傳把手；h.ready 是 Promise
     h.setEmotion('happy');  h.react('（呆毛突然豎起來）欸？！');  h.speak({ text, blob });  h.on('touch', fn);  h.destroy();
   完整的對外介面在檔尾的 api 與 Handle；說明在 os/README.md「Live2D」一節。

   ── 幾個一定要知道的事 ──
   1. Live2D Cubism Core 不在倉庫裡：Live2D 公司的專有程式，使用者同意後才從官方網址載入（CORE_URL）。沒同意、離線、
      官方連不上時，畫面留著 poster.webp 並老實說明。
   2. 寫參數有兩個時機（函式庫的兩個事件），缺一不可：
        物理之前 afterMotionUpdate：頭與身體的控制器、眉、嘴形、開關鍵…（物理要讀的）。這裡寫的值會被存起來，所以每一幀都寫，
          不驅動時寫 0。
        物理之後 beforeModelUpdate：眼睛開闔、嘴的開合、尾巴／耳朵／呆毛的加值（物理的輸出，要在物理算完再加）。
      函式庫內建的眨眼、呼吸、視線跟隨都關掉（它們寫的是標準參數名，很多模型那幾個是物理的輸出，寫了也被蓋掉）。
   3. 只寫 profile.json 白名單（pre、rig）裡的參數；fixed 裡的（服裝、體型）每一幀都寫回固定值，blocked 裡的任何介面都不收。
      這把鎖放在外面碰不到的地方：設定檔讀進來就凍結（YWLive2D.profile() 給的是拷貝）、fixed／blocked 拷進模組內部的 WeakMap、
      設定檔一律用模型同一個資料夾的 profile.json（stage.profile 不採用），而且模型本身帶著那組服裝參數時，引擎內建的保守值
      （GUARD）一定蓋在最上面——就算有人把模型配上一份沒有 fixed 的設定檔也一樣。主控台（console）能做的事瀏覽器擋不完，
      真正的根治是用工程檔輸出一個不含那些部件的 moc（見 os/README.md）。
   4. 效能：每幀的成本大多在 Cubism Core 的更新，換不掉。所以：待機 30 fps、互動與說話時 60 fps、太慢自動降；
      畫面不可見就完全停；離開太久釋放顯示記憶體；貼圖分級自動挑；遮罩緩衝 1024。

   函式庫（PixiJS 6＋pixi-live2d-display 0.4.0 修補版）包在 Lib 這一層後面，日後要換只動那裡。 */
(function (root) {
  'use strict';
  if (root.YWLive2D) return;

  var VERSION = '0.1.0';
  var CORE_URL = 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js';
  var TERMS = {
    zh: 'https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_cn.html',
    en: 'https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html'
  };
  var SELF = (document.currentScript && document.currentScript.src) || new URL('os/l2d.js', document.baseURI).href;
  var OS = SELF.replace(/[^/]*$/, '');
  var SITE = new URL('../', OS).href;
  var CONSENT_KEY = 'warmth.l2d.core', TOUCH_KEY = 'warmth.l2d.touch', LOOK_KEY = 'warmth.l2d.look', INDEX_KEY = 'warmth.l2d.cache', CACHE_NAME = 'warmth-l2d-v1';
  var MAX_PIXELS = 2400000;     // 畫布總像素上限（約 1050×2280）
  var instances = [];
  var REDUCED = false;      // 系統設了「減少動態效果」：不跳、待機晃動減半以下（說話、表情、眨眼照常）
  try { var mq = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)'); if (mq) { REDUCED = mq.matches; if (mq.addEventListener) mq.addEventListener('change', function (e) { REDUCED = e.matches; }); } } catch (e) { /* 略過 */ }

  // ───────── 服裝／體型鎖（模組內部，外面拿不到）─────────
  // 模型自己帶著這組參數（大肥魚這一系列的模型）時，不管設定檔寫什麼，這些值一定蓋在最上面、這些參數一定不收。
  var GUARD = {
    sign: ['Clothes3', 'Movement2', 'LeanInput'],
    fixed: { Clothes1: 0, Clothes2: 0, Clothes3: 1, Clothes4: 0, Clothes5: 1, LeanInput: 0, Movement2: 0, key4: 0 },
    blocked: ['Clothes1', 'Clothes2', 'Clothes3', 'Clothes4', 'Clothes5', 'Param34', 'Param', 'LeanInput', 'Param50', 'Param53', 'Param54', 'Movement2', 'Param62', 'Param59', 'Param60', 'Param61', 'ChestX1', 'ChestX2', 'ChestX3', 'ChestXBS', 'ChestY1', 'ChestY2', 'ChestY3', 'ChestY4', 'key4']
  };
  var SEC = typeof WeakMap === 'function' ? new WeakMap() : null;
  function sec(h) { return SEC ? SEC.get(h) : h.__sec; }
  function setSec(h, v) { if (SEC) SEC.set(h, v); else Object.defineProperty(h, '__sec', { value: v, writable: true }); }
  function deepFreeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) deepFreeze(o[k]); } return o; }
  function clone(o) { try { if (typeof structuredClone === 'function') return structuredClone(o); } catch (e) { /* 退回 JSON */ } return JSON.parse(JSON.stringify(o)); }
  function own(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }
  // WebGL 只探測一次（每次 getContext 都是一個新的 context，WebKit 一個程序最多 16 個，多了會把別的畫面的收掉）
  var GL = null;
  function probeGL() {
    if (GL) return GL;
    GL = { webgl: false, maxTex: 0 };
    try {
      if (root.WebGLRenderingContext) {
        var c = document.createElement('canvas'), gl = c.getContext('webgl') || c.getContext('experimental-webgl');
        if (gl) {
          GL.webgl = true; GL.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
          try { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { /* 略過 */ }
        }
        c.width = c.height = 1;
      }
    } catch (e) { /* 略過 */ }
    return GL;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function now() { return performance.now(); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 私密模式 */ } return null; }
  function lsJSON(k) { try { return JSON.parse(ls(k) || 'null'); } catch (e) { return null; } }
  function abs(path) { try { return new URL(path, SITE).href; } catch (e) { return path; } }
  function dirOf(url) { return url.replace(/[^/]*$/, ''); }
  function mb(n) { return (n / 1048576).toFixed(1); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function L2DError(reason, message) { var e = new Error(message || reason); e.reason = reason; return e; }

  // ───────── 載入腳本 ─────────
  var scripts = {};
  function loadScript(url, timeoutMs) {
    if (scripts[url]) return scripts[url];
    scripts[url] = new Promise(function (resolve, reject) {
      var s = document.createElement('script'), t = setTimeout(function () { fail(new Error('timeout')); }, timeoutMs || 30000);
      function fail(e) { clearTimeout(t); try { s.remove(); } catch (x) { /* 略過 */ } delete scripts[url]; reject(e instanceof Error ? e : new Error('script ' + url)); }
      s.src = url; s.async = true;
      s.onload = function () { clearTimeout(t); resolve(); };
      s.onerror = function () { fail(new Error('script ' + url)); };
      document.head.appendChild(s);
    });
    return scripts[url];
  }
  function loadDeps() {
    // PixiJS、驅動、情緒函式：我們自己倉庫裡的檔案，先載；Core 與顯示函式庫要等同意
    var jobs = [];
    if (!root.PIXI) jobs.push(loadScript(SITE + 'vendor/pixi/pixi.min.js'));
    if (!root.YWStageDrivers) jobs.push(loadScript(OS + 'yw-stage-drivers.js'));
    if (!root.YWL2DEmotion) jobs.push(loadScript(OS + 'l2d-emotion.js'));
    return Promise.all(jobs);
  }
  function loadCore() {
    if (root.Live2DCubismCore) return Promise.resolve();
    return loadScript(CORE_URL, 25000).then(function () {
      if (!root.Live2DCubismCore) throw L2DError('core', 'Live2D 官方的檔案載入了，但裡面沒有 Cubism Core');
    }, function () { throw L2DError('core', '連不上 Live2D 官方網站'); });
  }
  function loadLib() {
    if (root.PIXI && root.PIXI.live2d && root.PIXI.live2d.Live2DModel) return Promise.resolve();
    return loadScript(SITE + 'vendor/pixi-live2d-display/cubism4.patched.min.js').then(function () {
      if (!(root.PIXI.live2d && root.PIXI.live2d.Live2DModel)) throw L2DError('load', 'Live2D 顯示函式庫沒有載入成功');
    });
  }

  // ───────── 同意載入 Cubism Core ─────────
  var consent = {
    given: function () { return /^1:/.test(ls(CONSENT_KEY) || ''); },
    grant: function () { ls(CONSENT_KEY, '1:' + Date.now()); },
    revoke: function () { ls(CONSENT_KEY, null); },
    terms: TERMS, coreUrl: CORE_URL,
    /** 在 hostEl 裡顯示同意畫面；回傳 Promise<boolean>。已經同意過就直接回 true。 */
    ask: function (hostEl, info) {
      info = info || {};
      var signal = info.signal;
      if (signal && signal.aborted) return Promise.resolve(false);
      if (consent.given()) return Promise.resolve(true);
      return new Promise(function (resolve) {
        var who = esc(info.name || 'TA');
        var box = el('div', 'l2d-sheet l2d-consent',
          '<div class="l2d-card" role="dialog" aria-modal="true" aria-labelledby="l2d-ct">' +
          '<h2 id="l2d-ct">讓' + who + '動起來之前</h2>' +
          '<p>' + who + '的模型要靠 <b>Live2D 公司</b>的「Cubism Core」才能動。它不是餘溫的程式，也不放在餘溫的網站上；同意之後，每次會從 Live2D 官方網站載到這台裝置執行。</p>' +
          '<p>使用它代表你同意 Live2D 的授權條款。</p>' +
          '<p class="l2d-links"><a href="' + TERMS.zh + '" target="_blank" rel="noopener noreferrer">閱讀條款（中文）</a><a href="' + TERMS.en + '" target="_blank" rel="noopener noreferrer">English</a></p>' +
          (info.bytes ? '<p class="l2d-dim">模型第一次會下載約 ' + Math.round(info.bytes / 1048576) + ' MB，之後存在這台裝置。</p>' : '') +
          '<div class="l2d-acts"><button type="button" class="l2d-btn ghost" data-a="no">先不要</button><button type="button" class="l2d-btn" data-a="yes">同意並載入</button></div>' +
          '</div>');
        hostEl.appendChild(box);
        var settled = false;
        var frame = requestAnimationFrame(function () { if (!settled) box.classList.add('on'); });
        function finish(yes, immediate) {
          if (settled) return;
          settled = true;
          cancelAnimationFrame(frame);
          box.removeEventListener('click', choose);
          if (signal) signal.removeEventListener('abort', cancel);
          if (yes) consent.grant();
          box.classList.remove('on');
          if (immediate) box.remove();
          else setTimeout(function () { box.remove(); }, 260);
          resolve(yes);
        }
        function cancel() { finish(false, true); }
        function choose(e) {
          if (!box.isConnected || box.parentNode !== hostEl || (signal && signal.aborted)) return cancel();
          var b = e.target.closest ? e.target.closest('[data-a]') : null;
          if (!b || !box.contains(b)) return;
          finish(b.getAttribute('data-a') === 'yes', false);
        }
        box.addEventListener('click', choose);
        if (signal) signal.addEventListener('abort', cancel, { once: true });
      });
    }
  };

  // ───────── 存放層：Cache Storage → IndexedDB → 不存（三條路同一個介面）─────────
  var verifiedAssets = new WeakMap();
  function withReceipt(blob, hash) {
    if (typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash)) verifiedAssets.set(blob, hash);
    return blob;
  }
  var Store = (function () {
    var backend = null, cacheP = null, dbP = null;
    // Only downloaded copies are subject to admission control. A full
    // cache must not evict an imported asset or block the current render.
    var MAX_BYTES = 128 * 1024 * 1024, MAX_FILES = 1024;
    var lastIndex = {}, localOnly = false, writes = Promise.resolve(), indexed = false;
    function index() {
      var ix = localOnly ? lastIndex : lsJSON(INDEX_KEY);
      return ix && typeof ix === 'object' && !Array.isArray(ix) ? ix : lastIndex;
    }
    function saveIndex(ix) {
      var text = JSON.stringify(ix);
      lastIndex = ix;
      ls(INDEX_KEY, text);
      localOnly = ls(INDEX_KEY) !== text;
    }
    function write(fn) {
      var next = writes.then(function () {
        var locks = root.navigator && root.navigator.locks;
        return locks && locks.request ? locks.request(CACHE_NAME, function () { return fn(); }) : fn();
      });
      writes = next.catch(function () { /* a quota error must not poison the queue */ });
      return next;
    }
    // Both backends have a real key list. The small localStorage index
    // supplies lengths and owners, but cannot prove a file still exists.
    // Derive missing owners from the nearest cached profile directory
    // (a character may live in a subfolder of a different character).
    function assigned(url, folders, item) {
      var dir = dirOf(url.split(/[?#]/, 1)[0]), here = dir;
      while (here) {
        if (folders.has(here)) return here;
        if (item && item.g === here) return here;
        var parent = dirOf(here.slice(0, -1));
        if (parent.length >= here.length) break;
        here = parent;
      }
      return dir;
    }
    // Limit simultaneous reads when rebuilding after a lost index. Never
    // materialize all model bodies in memory with getAll()/matchAll().
    async function eachFile(files, fn) {
      var first;
      for (var i = 0; i < files.length; i += 4) {
        await Promise.all(files.slice(i, i + 4).map(async function (f) {
          try { await fn(f); } catch (e) { if (!first) first = e; }
        }));
        if (first) throw first;
      }
    }
    async function scan(group, keysOnly) {
      var b = await detect(), ix = index(), cache, urls;
      if (b === 'cache') {
        cache = await cacheP;
        urls = (await cache.keys()).map(function (r) { return r.url; });
      } else if (b === 'idb') {
        urls = await idb('readonly', function (st) { return st.getAllKeys(); });
      } else return [];
      var folders = new Set(), list = [], unknown = [];
      urls.forEach(function (url) {
        if (typeof url === 'string' && url.endsWith('/profile.json')) folders.add(dirOf(url));
      });
      urls.forEach(function (url) {
        if (typeof url !== 'string' || (group && url.indexOf(group) !== 0)) return;
        var item = ix[url], owner = assigned(url, folders, item);
        if (group && owner !== group) return;
        var file = { url: url, group: owner, bytes: 0 };
        list.push(file);
        if (keysOnly) return;
        if (item && Number.isSafeInteger(item.b) && item.b >= 0) file.bytes = item.b;
        else unknown.push(file);
      });
      await eachFile(unknown, async function (f) {
        if (cache) {
          var r = await cache.match(f.url);
          if (r) f.bytes = +(r.headers.get('Content-Length') || 0);
        } else {
          var blob = await Store.get(f.url);
          if (blob) f.bytes = blob.size;
        }
      });
      return list;
    }
    async function removeFiles(urls) {
      if (!urls.length) return;
      var b = await detect(), ix = index();
      if (b === 'cache') {
        var cache = await cacheP;
        try {
          await eachFile(urls, async function (url) {
            await cache.delete(url);
            delete ix[url];
          });
        } finally { saveIndex(ix); }
      } else if (b === 'idb') {
        await idb('readwrite', function (st) { urls.forEach(function (url) { st.delete(url); }); });
        urls.forEach(function (url) { delete ix[url]; });
        saveIndex(ix);
      }
    }
    function canStore(ix, url, bytes) {
      var count = 1;
      for (var name in ix) if (name !== url && ix[name]) {
        bytes += Number(ix[name].b) || 0;
        count++;
      }
      return bytes <= MAX_BYTES && count <= MAX_FILES;
    }
    function openDB() {
      if (dbP) return dbP;
      dbP = new Promise(function (resolve, reject) {
        var rq = indexedDB.open('warmth-l2d', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('files'); };
        rq.onsuccess = function () {
          var db = rq.result;
          db.onclose = db.onversionchange = function () { db.close(); dbP = null; };
          resolve(db);
        };
        rq.onerror = function () { dbP = null; reject(rq.error); };
      });
      return dbP;
    }
    function idb(mode, fn) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction('files', mode), st = tx.objectStore('files'), rq = fn(st);
          tx.oncomplete = function () { resolve(rq && rq.result); };
          tx.onabort = function () { reject(tx.error || (rq && rq.error)); };
        });
      });
    }
    // A few WebKit sessions allow IndexedDB but reject Blobs asynchronously.
    // Keep existing Blob records readable. Never duplicate a large texture in
    // memory or retry a full database as though this were a format problem.
    var BYTES_LIMIT = 16 * 1024 * 1024, asBytes = false;
    function cachedBlob(v) {
      if (v instanceof Blob) return v;
      if (!v || v.format !== 'buffer-v1' || !(v.bytes instanceof ArrayBuffer) ||
          v.bytes.byteLength !== v.size || v.size > BYTES_LIMIT || typeof v.type !== 'string') return null;
      return withReceipt(new Blob([v.bytes], { type: v.type }), v.verified);
    }
    async function putLocal(url, data, profile, type, size, receipt) {
      function put(value) { return idb('readwrite', function (st) { return st.put(value, url); }); }
      if (receipt && size <= BYTES_LIMIT) {
        await put({ format: 'buffer-v1', bytes: receipt.bytes, type: type, size: size, verified: receipt.hash });
        return true;
      }
      if (!profile && !asBytes) {
        try { await put(data); return true; }
        catch (err) {
          if (!err || (err.name !== 'DataCloneError' &&
              !(err.name === 'UnknownError' && /blob|file data/i.test(err.message)))) throw err;
          asBytes = true;
        }
      }
      if (size > BYTES_LIMIT) return false;
      var bytes = profile ? data.buffer : await data.arrayBuffer();
      if (bytes.byteLength !== size) return false;
      await put({ format: 'buffer-v1', bytes: bytes, type: type, size: size });
      return true;
    }
    function detect() {
      if (backend) return Promise.resolve(backend);
      // Reading the property itself can throw in a storage-restricted webview.
      var tryCache = Promise.resolve().then(function () {
        return root.caches.open(CACHE_NAME);
      }).then(function (c) {
        // Only once per store. The service worker need not know which
        // profile or model was opened to notice the local CacheStorage.
        if (!cacheP) try { root.navigator.serviceWorker?.controller?.postMessage({type:'yw-local-pack'}); } catch (_) {}
        cacheP = Promise.resolve(c);
        return 'cache';
      });
      return tryCache.catch(function () {
        if (!root.indexedDB) throw 0;
        return openDB().then(function () { return 'idb'; });
      }).catch(function () { return 'none'; }).then(function (b) { backend = b; return b; });
    }
    return {
      backend: function () { return detect(); },
      get: function (url) {
        return detect().then(function (b) {
          if (b === 'cache') return cacheP.then(function (c) { return c.match(url); }).then(async function (r) {
            if (!r || r.status !== 200) return null;
            return withReceipt(await r.blob(), r.headers.get('X-Warmth-SHA256'));
          });
          if (b === 'idb') return idb('readonly', function (st) { return st.get(url); }).then(cachedBlob);
          return null;
        }).catch(function () { return null; });
      },
      put: function (url, body, group, change, receipt) {
        return write(async function () {
          var b = await detect();
          if (b === 'none') return false;
          // Feed profile bytes directly into Cache Storage. WebKit otherwise
          // creates an extra blob: request for new Response(profileBlob).
          // Binary model files stay untouched. IndexedDB has its own fallback.
          var profile = typeof body === 'string';
          var data = profile ? new TextEncoder().encode(body) : body;
          var size = profile ? data.byteLength : data.size;
          var type = profile ? 'application/json' : data.type;
          if (size > MAX_BYTES) return false;
          var ix = index();
          if (!indexed) {
            // Recover previously unindexed downloads once, including when
            // localStorage was not available in the previous session.
            var files = await Store.scan();
            files.forEach(function (f) {
              if (!ix[f.url] || !Number.isSafeInteger(ix[f.url].b) || ix[f.url].b < 0) ix[f.url] = { b: f.bytes, g: f.group };
            });
            indexed = true;
            if (files.length) saveIndex(ix);
          }
          // Check and publish under the same lock as clear(). A slower
          // tab cannot replace a newly installed pack or undo a clear.
          var stale;
          if (change && change.adopt) {
            // A legacy entry was verified on read. Recheck under the
            // writer lock so a concurrent clear cannot recreate a file.
            var prior = await Store.get(url);
            if (!prior || prior.size !== size) return false;
            if (verifiedAssets.has(prior)) return verifiedAssets.get(prior) === receipt.hash;
            ensureActive(change.signal);
          } else if (change) {
            var current = await profileText(url);
            if (current !== change.before && current !== body) return false;
            if (change.files) {
              var keys = new Set((await scan(group, true)).map(function (f) { return f.url; }));
              if (!change.files.every(function (file) { return keys.has(file); })) return false;
              stale = Array.from(keys).filter(change.obsolete);
            }
            ensureActive(change.signal);
            if (current === body) return true;
          }
          if (!canStore(ix, url, size)) return false;
          if (b === 'cache') {
            var cache = await cacheP;
            var headers = { 'Content-Type': type || 'application/octet-stream', 'Content-Length': String(size) };
            if (receipt) headers['X-Warmth-SHA256'] = receipt.hash;
            await cache.put(url, new Response(data, { headers: headers }));
          } else if (!await putLocal(url, data, profile, type, size, receipt)) return false;
          ix[url] = { b: size, g: group || '' };
          saveIndex(ix);
          // Cleanup is best effort. A failure here cannot undo the commit.
          if (stale && stale.length) try { await removeFiles(stale); } catch (_) {}
          return true;
        }).catch(function () { return false; });
      },
      del: function (urls) {
        if (!urls.length) return Promise.resolve();
        return write(function () { return removeFiles(urls); })
          .catch(function () { /* optional eviction, never block rendering */ });
      },
      list: function (group) { var ix = index(), out = []; for (var u in ix) if (ix[u] && (!group || ix[u].g === group)) out.push({ url: u, bytes: ix[u].b, group: ix[u].g }); return out; },
      scan: scan,
      usage: async function (group) {
        await writes;
        var files = await scan(group), total = files.reduce(function (n, f) { return n + f.bytes; }, 0);
        return { bytes: total, files: files.length, backend: await detect(), maxBytes: MAX_BYTES, maxFiles: MAX_FILES };
      },
      present: async function (url, size) {
        await writes;
        if (await detect() === 'cache') {
          var r = await (await cacheP).match(url);
          return !!(r && r.status === 200 && (!size || Number(r.headers.get('Content-Length')) === size));
        }
        var blob = await Store.get(url);
        return !!(blob && (!size || blob.size === size));
      },
      clear: function (group) {
        // Keep the selection and removal under the same write lock.
        // Unlike a background eviction, report a failed explicit clear.
        return write(async function () {
          var files = await scan(group, true);
          await removeFiles(files.map(function (f) { return f.url; }));
          var ix = index();
          for (var url in ix) if (!group || ix[url] && ix[url].g === group) delete ix[url];
          saveIndex(ix);
        });
      }
    };
  })();

  // ───────── 讀設定檔與模型檔案（有進度、進快取）─────────
  function normStage(stage) {
    if (!stage || stage.type !== 'live2d' || typeof stage.model !== 'string' || !stage.model.trim()) return null;
    var model, base;
    try {
      model = new URL(stage.model, SITE).href;
      base = new URL('.', model).href;
    } catch (_) { return null; }
    // 設定檔一律用模型同一個資料夾的 profile.json：stage.profile 不採用（不然一張角色卡就能把內建模型配上一份不鎖服裝的設定）
    return { model: model, base: base, profile: base + 'profile.json', poster: stage.poster ? abs(stage.poster) : base + 'poster.webp' };
  }
  var profiles = new Map(), profileLoads = new Map();
  var PROFILE_LIMIT = 16, PROFILE_TTL = 15 * 60 * 1000;
  function cancelled() { return new DOMException('已停止載入模型', 'AbortError'); }
  function ensureActive(signal) { if (signal && signal.aborted) throw cancelled(); }
  // The bounded stage store owns these responses. Do not leave another
  // copy in the app shell after clearing a stage. Some browser/worker
  // combinations report only the header, even for a no-store request.
  function stageFetch(url, signal) {
    var init = { cache: 'no-store', signal: signal };
    if (new URL(url, SITE).origin === root.location.origin) init.headers = { 'Cache-Control': 'no-store' };
    return fetch(url, init);
  }
  // A fetched profile is a candidate. Keep the offline pointer until all
  // required files of the selected tier have been saved. Metadata-only
  // profiles (including the legacy viewer) have no such second phase.
  var candidates = new WeakMap();
  async function profileText(url) {
    var blob = await Store.get(url);
    return blob ? blob.text() : null;
  }
  function parseProfile(text) {
    var p = JSON.parse(text);
    function path(s) { return typeof s === 'string' && s.length > 0 && !/(^\/|[\\?#]|(^|\/)\.\.?(\/|$))/.test(s); }
    function invalid() { throw L2DError('load', '模型設定檔格式不完整'); }
    if (!p || typeof p !== 'object' || Array.isArray(p)) invalid();
    if (!p.model && !p.moc && !p.textures) {
      if (typeof p.name !== 'string' || !p.name.trim()) invalid();
    } else {
      var tiers = p.textures && p.textures.tiers;
      if (!path(p.model) || !p.moc || !path(p.moc.path) || (p.moc.gz && !path(p.moc.gz)) ||
          !tiers || !tiers[p.textures.default || 'std'] ||
          !Object.values(tiers).every(function (t) { return t && Array.isArray(t.files) && t.files.every(path); }) ||
          (p.files && (!Array.isArray(p.files) || !p.files.every(function (f) {
            return f && path(f.path) &&
              (f.sha256 == null || f.sha256 === '' || (typeof f.sha256 === 'string' && /^(?:[0-9a-f]{16}|[0-9a-f]{64})$/i.test(f.sha256))) &&
              (f.bytes == null || (Number.isSafeInteger(f.bytes) && f.bytes >= 0));
          })))) invalid();
    }
    return deepFreeze(p);
  }
  async function readProfile(st, signal) {
    var before = profileText(st.profile).catch(function () { return null; });
    var text, next, old, previous, error;
    try {
      var r = await stageFetch(st.profile, signal);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      text = await r.text();
      next = parseProfile(text);
    } catch (e) { error = e; }
    old = await before;
    ensureActive(signal);
    if (old === text && next) return next;
    if (old) try { previous = parseProfile(old); } catch (_) { /* allow a valid download to repair it */ }
    if (!next || (previous && previous.moc && !next.moc)) {
      if (previous) return previous;
      if (error && error.reason) throw error;
      throw /^HTTP \d/.test(error && error.message) ? L2DError('missing', '網站上找不到模型的設定檔（' + error.message + '）') : L2DError('offline', '讀不到模型的設定檔');
    }
    if (next.moc && previous && previous.moc) {
      candidates.set(next, { text: text, before: old, previous: previous });
    } else if (!await Store.put(st.profile, text, st.base, { before: old, signal: signal }) && next.moc) {
      // Retry a transient storage failure after the files are available.
      candidates.set(next, { text: text, before: old });
    }
    return next;
  }
  async function commitProfile(st, profile, list, signal) {
    var update = candidates.get(profile);
    if (!update) return true;
    var old = update.previous, oldPoster = old && posterKey(st, old);
    var suffix = old && '?v=' + encodeURIComponent(old.version || '0');
    var keepPoster = posterKey(st, profile);
    var saved = await Store.put(st.profile, update.text, st.base, {
      before: update.before, signal: signal,
      files: list.map(function (f) { return verURL(st, profile, f.path); }),
      obsolete: function (url) {
        return (oldPoster && oldPoster !== keepPoster && url === oldPoster) ||
          (suffix && suffix !== '?v=' + encodeURIComponent(profile.version || '0') && url.endsWith(suffix));
      }
    });
    if (saved) candidates.delete(profile);
    return saved;
  }
  function invalidateCandidate(st, profile) {
    var entry = profiles.get(st.profile);
    if (entry && entry.value === profile && candidates.has(profile)) profiles.delete(st.profile);
  }
  function forgetProfiles(key) {
    if (key) profiles.delete(key);
    else profiles.clear();
    profileLoads.forEach(function (entry, id) {
      if (key && key !== id) return;
      profileLoads.delete(id);
      entry.controller.abort();
    });
  }
  document.addEventListener('yw:owner-leaving', function () { abortFiles(); forgetProfiles(); });
  function loadProfile(st, signal) {
    if (signal && signal.aborted) return Promise.reject(cancelled());
    var key = st.profile, cached = profiles.get(key);
    if (cached) {
      profiles.delete(key);
      if (Date.now() - cached.at < PROFILE_TTL) {
        profiles.set(key, cached);
        return Promise.resolve(cached.value);
      }
    }
    var entry = profileLoads.get(key);
    if (!entry) {
      entry = { consumers: 0, controller: new AbortController() };
      profileLoads.set(key, entry);
      entry.promise = readProfile(st, entry.controller.signal).then(function (value) {
        ensureActive(entry.controller.signal);
        profiles.set(key, { at: Date.now(), value: value });
        while (profiles.size > PROFILE_LIMIT) profiles.delete(profiles.keys().next().value);
        return value;
      }).finally(function () {
        if (profileLoads.get(key) === entry) profileLoads.delete(key);
      });
    }
    // Each window owns one subscription. Cancelling an offscreen window
    // leaves a shared fetch alive until its last consumer leaves.
    entry.consumers++;
    return new Promise(function (resolve, reject) {
      var done = false;
      function finish(callback, value) {
        if (done) return;
        done = true;
        if (signal) signal.removeEventListener('abort', stop);
        entry.consumers--;
        if (!entry.consumers && profileLoads.get(key) === entry) {
          profileLoads.delete(key);
          entry.controller.abort();
        }
        callback(value);
      }
      function stop() { finish(reject, cancelled()); }
      if (signal) signal.addEventListener('abort', stop, { once: true });
      entry.promise.then(function (value) { finish(resolve, value); }, function (error) { finish(reject, error); });
    });
  }
  function fileEntry(profile, path) { var fs = profile.files || []; for (var i = 0; i < fs.length; i++) if (fs[i].path === path) return fs[i]; return null; }
  function planFiles(profile, tier) {
    var t = profile.textures.tiers[tier], list = [], seen = {};
    function add(path, role) { if (seen[path]) return; seen[path] = 1; var f = fileEntry(profile, path) || {}; list.push({ path: path, role: role, bytes: f.bytes || 0, sha: f.sha256 || '' }); }
    add(profile.model, 'json');
    add(profile.moc.gz || profile.moc.path, 'moc');
    t.files.forEach(function (p) { add(p, 'texture'); });
    (profile.files || []).forEach(function (f) { if (/\.physics3\.json$|^motions\//.test(f.path)) add(f.path, 'json'); });
    return list;
  }
  function verURL(st, profile, path) { return st.base + path + '?v=' + encodeURIComponent(profile.version || '0'); }
  /** 抓一個檔：先看快取，沒有才下載（一塊一塊讀，回報進度）。expect＝清單上的位元組數：對不上就不存、當成載入失敗
      （Wi-Fi 登入頁、錯誤頁也會回 200；快取裡大小不對的舊檔丟掉重抓）。 */
  var fileLoads = new Map(), preloads = new Set();
  function abortFiles(group) {
    preloads.forEach(function (p) { if (!group || group === p.group) p.controller.abort(); });
    fileLoads.forEach(function (entry) {
      if (group && group !== entry.group) return;
      entry.users.forEach(function (u) { u.cancel(); });
    });
  }
  // A shared request belongs to its subscribers, not to the first
  // window. Each gets current progress, and may cancel independently.
  function fetchFile(url, group, onChunk, signal, expect, sha) {
    if (signal && signal.aborted) return Promise.reject(cancelled());
    sha = (sha || '').toLowerCase();
    var key = JSON.stringify([url, group, expect, sha]), slot = fileLoads.get(key);
    if (!slot) {
      slot = { group: group, users: new Set(), loaded: 0, controller: new AbortController() };
      fileLoads.set(key, slot);
      var progress = function (bytes) {
        slot.loaded += bytes;
        slot.users.forEach(function (u) { u.report(bytes); });
      };
      var finish = function (method, value) {
        if (fileLoads.get(key) === slot) fileLoads.delete(key);
        slot.users.forEach(function (u) { u[method](value); });
      };
      readFile(url, group, progress, slot.controller.signal, expect, sha).then(
        function (value) { finish('accept', value); },
        function (error) { finish('fail', error); }
      );
    }
    return new Promise(function (resolve, reject) {
      function leave(fn, value) {
        if (!slot.users.delete(user)) return;
        if (signal) signal.removeEventListener('abort', user.cancel);
        if (!slot.users.size && fileLoads.get(key) === slot) {
          fileLoads.delete(key);
          slot.controller.abort();
        }
        fn(value);
      }
      var user = {
        report: function (n) { try { onChunk(n); } catch (e) { leave(reject, e); } },
        cancel: function () { leave(reject, cancelled()); },
        accept: function (value) { leave(resolve, value); },
        fail: function (e) { leave(reject, e); }
      };
      slot.users.add(user);
      if (signal) signal.addEventListener('abort', user.cancel, { once: true });
      if (slot.loaded) user.report(slot.loaded);
    });
  }
  // Different app frames do not share the JavaScript map. Lock only a
  // missing versioned file, then recheck its cache. Keep model paths out
  // of the origin's lock list. Never replay a failed network operation.
  async function exclusiveFile(url, signal, fn) {
    var started = false;
    try {
      var locks = root.navigator.locks;
      if (locks && locks.request && root.crypto && root.crypto.subtle) {
        var code = await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(url));
        ensureActive(signal);
        var name = CACHE_NAME + ':part:' + Array.from(new Uint8Array(code)).join('.');
        return await locks.request(name, { signal: signal }, function () {
          started = true;
          return fn(true);
        });
      }
    } catch (e) {
      if (started || signal.aborted) throw e;
    }
    return fn(false);
  }
  // pack.py records the leading 16 hex digits. Also accept full SHA-256.
  // The receipt travels with the exact bytes, not in the size index.
  // Never keep the verification buffer alive for the life of the actor.
  async function checkedFile(blob, size, sha, signal) {
    ensureActive(signal);
    if (!blob || !blob.size || (size && blob.size !== size)) return false;
    if (!sha) return true;
    var known = verifiedAssets.get(blob);
    if (known) return known.startsWith(sha);
    if (!root.crypto || !root.crypto.subtle) return true;  // legacy webviews: length check only
    var bytes = await blob.arrayBuffer();
    ensureActive(signal);
    var sum = await root.crypto.subtle.digest('SHA-256', bytes);
    ensureActive(signal);
    var hash = Array.from(new Uint8Array(sum), function (n) { return n.toString(16).padStart(2, '0'); }).join('');
    return hash.startsWith(sha) && { hash: hash, bytes: bytes };
  }
  async function readFile(url, group, onChunk, signal, expect, sha) {
    async function cached() {
      var hit = await Store.get(url);
      var valid = await checkedFile(hit, expect, sha, signal);
      if (!valid) return null;
      if (valid !== true && valid.bytes.byteLength <= 16 * 1024 * 1024) {
        // Best effort. A valid legacy copy still works when the device
        // lacks the temporary space needed to persist the receipt.
        await Store.put(url, hit, group, { adopt: true, signal: signal }, valid);
        ensureActive(signal);
      }
      return { blob: hit, cached: true, saved: true };
    }
    var hit = await cached();
    if (hit) return hit;
    return exclusiveFile(url, signal, async function (check) {
      if (check) {
        var shared = await cached();
        if (shared) return shared;
      }
      // Only replace a mismatched entry after verifying the new response.
      ensureActive(signal);
      var res = await stageFetch(url, signal), blob, file = url.split('?')[0].split('/').pop();
      if (!res.ok) throw L2DError('missing', 'HTTP ' + res.status + ' ' + file);
      if (!res.body || !res.body.getReader) {
        blob = await res.blob();
        ensureActive(signal);
        onChunk(blob.size);
      } else {
        var reader = res.body.getReader(), chunks = [], received = 0;
        function stop() { reader.cancel().catch(function () {}); }
        signal.addEventListener('abort', stop, { once: true });
        try {
          for (;;) {
            if (signal.aborted) { stop(); throw cancelled(); }
            var part = await reader.read();
            ensureActive(signal);
            if (part.done) break;
            received += part.value.byteLength;
            if (expect && received > expect) {
              stop();
              throw L2DError('load', '下載超過預期大小：' + file);
            }
            chunks.push(part.value);
            onChunk(part.value.byteLength);
          }
          blob = new Blob(chunks, { type: res.headers.get('content-type') || '' });
        } finally {
          signal.removeEventListener('abort', stop);
          reader.releaseLock();
        }
      }
      ensureActive(signal);
      if (expect && blob.size !== expect) throw L2DError('load', '下載到的檔案不對（' + file + '：' + blob.size + '／' + expect + ' 位元組）。可能是這個網路要先登入，或網站正在更新。');
      var receipt = await checkedFile(blob, expect, sha, signal);
      if (!receipt) throw L2DError('load', '下載內容與模型清單不符（' + file + '），請稍後重試。');
      ensureActive(signal);
      var saved = await Store.put(url, blob, group, null, receipt === true ? null : receipt);
      ensureActive(signal);
      return { blob: blob, cached: false, saved: saved };
    });
  }
  /** 靜態圖也存起來（離線重新整理時 <img> 讀不到網路）：存在 poster 網址＋?p=<sha>，換圖時鍵就換了 */
  function posterKey(st, profile) { var f = fileEntry(profile, profile.poster || 'poster.webp'); return f ? st.poster + '?p=' + (f.sha256 || f.bytes) : null; }
  function cachePoster(st, profile, signal) {
    var key = posterKey(st, profile), f = fileEntry(profile, profile.poster || 'poster.webp');
    if (!key || st.poster.indexOf(st.base) !== 0) return Promise.resolve(null);
    return fetchFile(key, st.base, function () {}, signal, f.bytes, f.sha256).catch(function () { return null; });
  }
  function gunzip(blob) {
    return blob.slice(0, 4).arrayBuffer().then(function (head) {
      var h = new Uint8Array(head);
      if (h[0] === 0x4D && h[1] === 0x4F && h[2] === 0x43 && h[3] === 0x33) return blob;      // 已經是 MOC3（伺服器幫忙解過了）
      if (!(h[0] === 0x1F && h[1] === 0x8B)) throw L2DError('load', '模型檔不是預期的格式');
      if (typeof root.DecompressionStream === 'function' && blob.stream) {
        return new Response(blob.stream().pipeThrough(new root.DecompressionStream('gzip'))).blob().catch(function () { return viaFflate(blob); });
      }
      return viaFflate(blob);
    });
    function viaFflate(b) {
      return loadScript(SITE + 'vendor/fflate/fflate.umd.js').then(function () { return b.arrayBuffer(); }).then(function (buf) {
        return new Blob([root.fflate.gunzipSync(new Uint8Array(buf))]);
      });
    }
  }
  /** 把一個等級需要的檔案全部備好。回傳 { map: 路徑→Blob, total, fromCache }。 */
  function fetchAll(st, profile, tier, onProgress, signal) {
    var list = planFiles(profile, tier), total = 0, loaded = 0, net = 0, fromCache = 0, map = {}, saved = true;
    list.forEach(function (f) { total += f.bytes; });
    function report(file) { if (onProgress) onProgress({ loaded: Math.min(loaded, total || loaded), total: total, net: net, file: file, fromCache: fromCache, files: list.length }); }
    var chain = Promise.resolve();
    // 大檔一個一個來（進度才平順），小的 JSON 一起
    list.forEach(function (f) {
      chain = chain.then(function () {
        var got = 0;
        return fetchFile(verURL(st, profile, f.path), st.base, function (n) { got += n; loaded += n; net += n; report(f.path); }, signal, f.bytes, f.sha).then(function (r) {
          ensureActive(signal);
          if (!r.saved) saved = false;
          if (r.cached) { fromCache++; loaded += f.bytes; }
          else if (f.bytes && got !== f.bytes) loaded += f.bytes - got;      // 伺服器壓過或沒有長度：對齊到清單的大小
          map[f.path] = r.blob; report(f.path);
        });
      });
    });
    chain = chain.then(function () { ensureActive(signal); return cachePoster(st, profile, signal); });     // 小檔，跟在模型後面
    return chain.then(async function () {
      ensureActive(signal);
      if (saved) saved = await commitProfile(st, profile, list, signal);
      ensureActive(signal);
      if (!saved) invalidateCandidate(st, profile);
      return { map: map, total: total, net: net, fromCache: fromCache, files: list.length, saved: saved };
    }).catch(function (e) {
      invalidateCandidate(st, profile);
      throw e;
    });
  }

  // ───────── 函式庫這一層（要換函式庫只動這裡）─────────
  var Lib = {
    /** 建模型。files：路徑→Blob；回傳 { model, urls } */
    create: function (profile, tier, files) {
      var P = root.PIXI, L = P.live2d;
      return files[profile.model].text().then(function (txt) {
        var json = JSON.parse(txt), urls = {}, mocPath = profile.moc.path;
        return gunzip(files[profile.moc.gz || profile.moc.path]).then(function (moc) {
          var tex = profile.textures.tiers[tier].files;
          json.FileReferences.Moc = mocPath;
          json.FileReferences.Textures = tex.slice();
          delete json.FileReferences.Expressions;     // 表情由 profile 的情緒表做（有淡入、會互斥），不用函式庫的表情管理器
          delete json.FileReferences.DisplayInfo;
          urls[mocPath] = URL.createObjectURL(moc);
          for (var k in files) if (k !== profile.model && k !== (profile.moc.gz || '')) urls[k] = URL.createObjectURL(files[k]);
          json.url = 'l2d://model/' + profile.id + '.model3.json';
          var settings = new L.Cubism4ModelSettings(json);
          settings.resolveURL = function (p) { return urls[p] || p; };
          try { P.settings.MIPMAP_TEXTURES = P.MIPMAP_MODES.OFF; } catch (e) { /* 略過 */ }   // 貼圖已經照顯示大小分級，不要 mipmap（省三分之一顯示記憶體）
          return L.Live2DModel.from(settings, { autoInteract: false, autoUpdate: false, motionPreload: 'ALL', idleMotionGroup: (profile.idle && profile.idle.motion) || 'Idle' }).then(function (model) {
            var im = model.internalModel;
            im.eyeBlink = undefined; im.breath = undefined;                 // 內建的眨眼、呼吸關掉；視線跟隨不呼叫 focus() 就是 0
            try { im.renderer.setClippingMaskBufferSize(Math.min(4096, Math.max(1024, +profile.maskBuffer || 1024))); } catch (e) { /* 略過 */ }   // 遮罩很多的模型（齋田綠 98 組）在設定檔要大一點的遮罩貼圖，切成小格才不會糊
            return { model: model, urls: urls };
          }, function (e) {
            Lib.revoke(urls);
            var err = L2DError('decode', '模型檔解不開（' + ((e && e.message) || e) + '）'); err.cause = e; throw err;
          });
        });
      });
    },
    revoke: function (urls) { for (var k in urls || {}) { try { URL.revokeObjectURL(urls[k]); } catch (e) { /* 略過 */ } } },
    hooks: function (model, pre, post) { var im = model.internalModel; im.on('afterMotionUpdate', pre); im.on('beforeModelUpdate', post); },
    core: function (model) { return model.internalModel.coreModel; },
    raw: function (model) { var c = model.internalModel.coreModel; return c.getModel ? c.getModel() : c._model; },
    size: function (model) { return { w: model.internalModel.originalWidth, h: model.internalModel.originalHeight }; },
    motion: function (model, group) { return model.motion(group, 0, 3); },
    onMotionFinish: function (model, fn) { model.internalModel.motionManager.on('motionFinish', fn); },
    swapTextures: async function (model, blobs, valid) {
      var P = root.PIXI, urls = [], next = [], applied = false;
      try {
        // Wait for all decoders. A late success after another file failed
        // still owns a texture and must be released.
        var results = await Promise.allSettled(blobs.map(async function (blob, i) {
          var url = URL.createObjectURL(blob);
          urls.push(url);
          next[i] = await P.Texture.fromURL(url);
        }));
        var error = results.find(function (r) { return r.status === 'rejected'; });
        if (error) throw error.reason;
        if (valid && !valid()) return false;
        var old = model.textures;
        model.textures = next;
        applied = true;
        old.forEach(function (t) { try { t.destroy(true); } catch (e) { /* already disposed */ } });
        return true;
      } finally {
        if (!applied) next.forEach(function (t) { try { t.destroy(true); } catch (e) { /* already disposed */ } });
        urls.forEach(function (url) { URL.revokeObjectURL(url); });
      }
    },
    coreVersion: function () { try { var v = root.Live2DCubismCore.Version.csmGetVersion(); return ((v >>> 24) & 255) + '.' + ((v >>> 16) & 255) + '.' + (v & 65535); } catch (e) { return ''; } }
  };

  // ───────── 聲音：把音檔解碼成每 40 ms 一格的音量與過零率 ─────────
  var FRAME_SEC = 0.04;
  function decodeEnvelope(blob) {
    var AC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!AC) return Promise.reject(new Error('no OfflineAudioContext'));
    return blob.arrayBuffer().then(function (buf) {
      var ctx = new AC(1, 2, 22050);
      return new Promise(function (resolve, reject) {
        var p = ctx.decodeAudioData(buf, resolve, reject);
        if (p && p.then) p.then(resolve, reject);
      });
    }).then(function (audio) {
      var ch = audio.getChannelData(0), sr = audio.sampleRate, hop = Math.max(1, Math.round(sr * FRAME_SEC)), n = Math.ceil(ch.length / hop);
      var env = new Float32Array(n), zcr = new Float32Array(n), peak = [];
      for (var i = 0; i < n; i++) {
        var s = 0, z = 0, a = i * hop, b = Math.min(ch.length, a + hop), prev = ch[a] || 0;
        for (var j = a; j < b; j++) { var v = ch[j]; s += v * v; if ((v >= 0) !== (prev >= 0)) z++; prev = v; }
        env[i] = Math.sqrt(s / Math.max(1, b - a)); zcr[i] = z / Math.max(1, b - a);
        peak.push(env[i]);
      }
      // 正規化：用第 95 百分位當 0.9（每個聲音的音量差很多；不正規化的話小聲的角色嘴張不開）
      peak.sort(function (x, y) { return x - y; });
      var ref = peak[Math.floor(peak.length * 0.95)] || 0, g = ref > 1e-4 ? 0.9 / ref : 0;
      for (var k = 0; k < n; k++) env[k] = clamp(env[k] * g, 0, 1);
      return { env: env, zcr: zcr, duration: audio.duration, frameSec: FRAME_SEC };
    });
  }
  function cleanSpeech(text) {
    var t = String(text == null ? '' : text);
    try { var VO = root.top && root.top.YWVoiceOut; if (VO && VO.clean) return VO.clean(t); } catch (e) { /* 跨來源 */ }
    return root.YWL2DEmotion ? root.YWL2DEmotion.spoken(t) : t;
  }

  // ───────── 觸碰情境（給聊天／視覺小說接：「（使用者剛剛摸了摸你的頭）」）─────────
  function pushTouchContext(characterId, text) {
    if (!characterId || !text) return;
    var all = lsJSON(TOUCH_KEY) || {}, cur = all[characterId], t = Date.now();
    if (cur && cur.text === text && t - cur.at < 20000) return;        // 節流：同一句 20 秒內不重複記
    all[characterId] = { text: text, at: t };
    ls(TOUCH_KEY, JSON.stringify(all));
  }
  function takeTouchContext(characterId, opts) {
    var all = lsJSON(TOUCH_KEY) || {}, cur = all[characterId];
    if (!cur) return null;
    var fresh = Date.now() - cur.at < ((opts && opts.maxAgeMs) || 180000);   // 三分鐘內的才算「剛剛」
    if (!(opts && opts.peek)) { delete all[characterId]; ls(TOUCH_KEY, JSON.stringify(all)); }
    return fresh ? cur.text : null;
  }

  // ───────── 貼圖的透明度遮罩（命中測試用：網格的範圍比畫出來的東西大，點到透明的地方不算）─────────
  function alphaMask(blob, maxSide) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () {
        try {
          var k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), hh = Math.max(1, Math.round(img.naturalHeight * k));
          var c = document.createElement('canvas'); c.width = w; c.height = hh;
          var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, hh);
          var d = g.getImageData(0, 0, w, hh).data, a = new Uint8Array(w * hh);
          for (var i = 0, j = 3; i < a.length; i++, j += 4) a[i] = d[j];
          c.width = c.height = 1;
          resolve({ w: w, h: hh, a: a });
        } catch (e) { resolve(null); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  // ───────── 一袋台詞：抽完才重來，不會連續抽到同一句 ─────────
  function Bag(lines) { this.all = (lines || []).slice(); this.left = []; this.last = null; }
  Bag.prototype.next = function () {
    if (!this.all.length) return '';
    if (!this.left.length) { this.left = this.all.slice().sort(function () { return Math.random() - 0.5; }); if (this.left.length > 1 && this.left[this.left.length - 1] === this.last) this.left.unshift(this.left.pop()); }
    this.last = this.left.pop(); return this.last;
  };

  // ───────── 配件與傾身的偏好（這台裝置，每位角色一份）─────────
  var PROP_MODES = { auto: 1, on: 1, off: 1 };
  function saveLook(characterId, patch) {
    if (!characterId) return;
    var all = lsJSON(LOOK_KEY) || {}, cur = all[characterId] || {};
    if (patch.props) cur.props = Object.assign({}, cur.props || {}, patch.props);
    if (patch.lean != null) cur.lean = !!patch.lean;
    all[characterId] = cur; ls(LOOK_KEY, JSON.stringify(all));
  }
  function inHours(list) {
    if (!list || !list.length) return null;
    var H = new Date().getHours();
    for (var i = 0; i < list.length; i++) { var r = list[i], a = +r.from, b = +r.to; if (a <= b ? (H >= a && H < b) : (H >= a || H < b)) return r.state; }
    return null;
  }

  // ════════════════════════ 把手 ════════════════════════
  function Handle(hostEl, opts) {
    var h = this;
    h.el = hostEl; h.opts = opts; h.characterId = opts.characterId || null;
    h.state = 'idle'; h.reason = ''; h.message = '';
    h.quality = null; h.stage = normStage(opts.stage);
    setSec(h, { profile: null, fixed: {}, blocked: {}, pre: {} });
    // 設定檔是凍結的、只能讀（要改情緒表就自己 YWLive2D.profile() 拿一份拷貝，不會影響引擎）
    Object.defineProperty(h, 'profile', { enumerable: true, get: function () { return sec(h).profile; }, set: function () { /* 唯讀 */ } });
    h._ev = {}; h._alive = true; h._gen = 0;
    h._view = { framing: opts.framing || 'full', x: 0, y: 0, zoom: 1 };
    if (opts.view) { h._view.x = +opts.view.x || 0; h._view.y = +opts.view.y || 0; h._view.zoom = clamp(+opts.view.zoom || 1, 0.5, 3); }
    h._interactive = opts.interactive !== false; h._bubbles = opts.bubbles !== false; h._idle = opts.idle !== false;
    // 配件（眼鏡）與傾身：這台裝置上次選的（每位角色一份）；opts.props／opts.lean 優先
    var look = (h.characterId && (lsJSON(LOOK_KEY) || {})[h.characterId]) || {};
    h._propMode = {}; var pm = Object.assign({}, look.props || {}, opts.props || {});
    for (var pk in pm) if (own(pm, pk) && PROP_MODES[pm[pk]]) h._propMode[pk] = pm[pk];
    h._leanOn = opts.lean != null ? opts.lean !== false : look.lean !== false;
    h._maxFps = opts.maxFps || 60; h._idleFps = opts.idleFps || 30;
    h._visible = true; h._paused = false; h._active = true;
    h._buildDOM();
    instances.push(h);
    h._bindLifecycle();
    h._boot();
  }
  var HP = Handle.prototype;

  HP.on = function (type, fn) { (this._ev[type] = this._ev[type] || []).push(fn); return this; };
  HP.off = function (type, fn) { var a = this._ev[type]; if (a) { var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } return this; };
  HP._emit = function (type, detail) {
    var a = (this._ev[type] || []).slice();
    for (var i = 0; i < a.length; i++) { try { a[i](detail); } catch (e) { console.warn('[YWLive2D] listener', type, e); } }
  };
  HP._setState = function (state, reason, message) {
    var h = this;
    h.state = state; h.reason = reason || ''; h.message = message || '';
    h.el.setAttribute('data-l2d-state', state);
    if (reason) h.el.setAttribute('data-l2d-reason', reason); else h.el.removeAttribute('data-l2d-reason');
    var d = { state: state, reason: h.reason, message: h.message };
    if (typeof h.opts.onState === 'function') { try { h.opts.onState(d, h); } catch (e) { console.warn(e); } }
    h._emit('state', d);
  };

  HP._buildDOM = function () {
    var h = this, host = h.el;
    host.classList.add('l2d-host');
    h._poster = el('img', 'l2d-poster'); h._poster.alt = ''; h._poster.decoding = 'async'; h._poster.draggable = false;
    h._posterOk = false;
    h._poster.onload = function () { if (!h._alive) return; h._posterOk = true; h._poster.style.visibility = ''; };
    h._poster.onerror = function () {
      h._poster.style.visibility = 'hidden';
      // 離線重新整理：網路讀不到就用第一次下載時存下來的那一張
      if (!h._alive || h._posterTried || !h.stage) return;
      h._posterTried = true;
      Store.scan(h.stage.base).then(function (fs) {
        var hit = fs.filter(function (f) { return f.url.indexOf(h.stage.poster + '?p=') === 0; })[0];
        return hit ? Store.get(hit.url) : null;
      }).then(function (b) { if (b && h._alive) { if (h._posterURL) URL.revokeObjectURL(h._posterURL); h._posterURL = URL.createObjectURL(b); h._poster.src = h._posterURL; } });
    };

    h._wrap = el('div', 'l2d-stagewrap');
    h._ui = el('div', 'l2d-ui');
    h._bubble = el('div', 'l2d-bubble'); h._bubble.setAttribute('role', 'status'); h._bubble.setAttribute('aria-live', 'polite');
    h._mark = el('div', 'l2d-mark'); h._mark.setAttribute('aria-hidden', 'true');
    h._veil = el('div', 'l2d-veil');
    host.appendChild(h._poster); host.appendChild(h._wrap); h._ui.appendChild(h._mark); h._ui.appendChild(h._bubble); host.appendChild(h._ui); host.appendChild(h._veil);
  };

  // ───────── 開機：設定檔 → 同意 → 腳本 → 檔案 → 模型 ─────────
  /** h.ready：就緒、失敗、被拒絕、destroy 都會 resolve（值是把手本身，看 h.state／h.reason）；retry 之後會換一個新的。 */
  HP._newReady = function () { var h = this; if (h._resolveReady) return; h.ready = new Promise(function (resolve) { h._resolveReady = resolve; }); };
  HP._settle = function () { var h = this; if (h._resolveReady) { var r = h._resolveReady; h._resolveReady = null; r(h); } };
  HP._boot = function () {
    var h = this, gen = ++h._gen, opts = h.opts;
    h._newReady();
    if (!h._visible || h._paused) {
      h._released = true;
      h._setState('paused', 'released');
      return;
    }
    h._released = false;
    if (h.stage && !h._poster.getAttribute('src')) h._poster.src = h.stage.poster;
    function stale() { return !h._alive || gen !== h._gen; }
    if (!h.stage) { h._fail('load', '這位角色沒有 Live2D 模型'); return; }
    if (!supported()) { h._fail('unsupported', '這台裝置的瀏覽器不支援 WebGL'); return; }
    h._setState('loading');
    if (stale()) return;
    h._showProgress(null);
    var t0 = now(), t = { start: t0 };
    h._abort = new AbortController();
    loadProfile(h.stage, h._abort.signal).then(function (profile) {
      if (stale()) return;
      sec(h).profile = profile; t.profile = now();
      h._measure(); h._placePoster();
      if (!consent.given()) {
        if (opts.ui === false) {
          return new Promise(function (resolve) {
            h._consentResolve = resolve;
            h._setState('consent');
          });
        }
        h._setState('consent');
        if (stale()) return;
        h._veil.innerHTML = '';
        h._consentController = new AbortController();
        var est = 0; planFiles(profile, profile.textures.default || 'std').forEach(function (f) { est += f.bytes; });
        return consent.ask(h.el, { name: opts.name || profile.name, bytes: est, signal: h._consentController.signal });
      }
      return true;
    }).then(function (ok) {
      if (stale() || ok === undefined) return;
      h._consentController = null;
      if (!ok) throw L2DError('declined', '還沒同意載入 Live2D 核心');
      h._setState('loading');
      if (stale()) return;
      h._showProgress(null);
      return loadDeps().then(function () {
        if (!stale() && consent.given()) return loadCore();
      }).then(function () {
        if (stale()) return;
        if (!consent.given()) throw L2DError('declined', '載入前已取消同意');
        return loadLib();
      });
    }).then(function () {
      if (stale() || h.state !== 'loading') return;
      t.scripts = now();
      h._measure();
      h.quality = h._pickTier(opts.quality || 'auto');
      return fetchAll(h.stage, h.profile, h.quality, function (p) { if (stale()) return; h._showProgress(p); if (typeof opts.onProgress === 'function') opts.onProgress(p); h._emit('progress', p); }, h._abort && h._abort.signal);
    }).then(function (got) {
      if (stale() || !got) return;
      if (!consent.given()) throw L2DError('declined', '載入中已取消同意');
      t.files = now(); h._dl = { total: got.total, net: got.net, fromCache: got.fromCache, files: got.files };
      h._showProgress({ loaded: got.total, total: got.total, building: true });
      h._texBlobs = h.profile.textures.tiers[h.quality].files.map(function (f) { return got.map[f]; });
      return Lib.create(h.profile, h.quality, got.map);
    }).then(function (made) {
      if (!made) return;
      if (stale()) { try { made.model.destroy({ children: true, texture: true, baseTexture: true }); } catch (e) { /* 略過 */ } Lib.revoke(made.urls); return; }
      t.model = now();
      h._attach(made.model, made.urls);
      t.ready = now();
      h._timing = { profileMs: Math.round(t.profile - t0), scriptsMs: Math.round(t.scripts - t.profile), filesMs: Math.round(t.files - t.scripts), modelMs: Math.round(t.model - t.files), totalMs: Math.round(t.ready - t0) };
    }).catch(function (e) {
      if (stale()) return;
      if (e && e.name === 'AbortError') return;
      var reason = e && e.reason;
      if (!reason) reason = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'offline' : (e && /fetch|network|load failed/i.test(String(e.message)) ? 'offline' : 'load');
      if (reason === 'decode') {
        // 模型檔或貼圖解不開：快取裡的那一份可能是壞的，丟掉，下次重抓
        reason = 'load';
        if (h.profile && h.quality) Store.del(planFiles(h.profile, h.quality).map(function (f) { return verURL(h.stage, h.profile, f.path); }));
      }
      if (reason === 'load') console.warn('[YWLive2D]', reason, e);
      h._fail(reason, e && e.message);
    });
  };
  HP._fail = function (reason, message) {
    var h = this, name = esc((h.opts.name || (h.profile && h.profile.name) || 'TA')), still = h._posterOk;
    var copy = {
      declined: [still ? '現在是靜態的樣子' : '還沒讓' + name + '動起來', '要讓' + name + '動起來，需要先同意從 Live2D 官方載入它的核心程式。', '讓' + name + '動起來'],
      core: ['連不上 Live2D 官方', 'Live2D 的核心程式每次都要從 cubism.live2d.com 載入，現在連不上（可能是離線，或這個網路擋住了它）。' + (still ? name + '先用靜態的樣子陪你。' : ''), '再試一次'],
      offline: ['模型還沒下載完', '網路斷了，' + name + '的模型沒有載完。連上網路後再試一次；載過一次之後就存在這台裝置了。', '再試一次'],
      missing: ['網站上找不到模型', '餘溫的網站暫時拿不到' + name + '的模型檔案，不是你的網路的問題。過一會兒再試一次。', '再試一次'],
      unsupported: ['這台裝置畫不出 Live2D', '瀏覽器沒有開啟 WebGL' + (still ? '，只能顯示靜態的樣子。' : '。'), ''],
      lost: ['畫面被系統收回去了', '裝置的顯示記憶體不夠，系統把 Live2D 的畫面收走了。', '重新載入'],
      load: ['載入失敗', /要先登入/.test(message || '') ? '下載到的不是模型檔案：這個網路可能要先登入（例如飯店、咖啡店的 Wi-Fi）。登入後再試一次。' : '模型沒有載入成功。', '再試一次']
    }[reason] || ['載入失敗', '', '再試一次'];
    if (reason === 'load' || reason === 'missing') message = copy[1];
    h._teardown();
    h.el.classList.remove('l2d-live');
    var gen = h._gen;
    h._settle();
    h._setState(reason === 'lost' ? 'lost' : 'error', reason, message || copy[1]);
    if (h.opts.ui === false || gen !== h._gen || !h._alive) return;
    h._veil.innerHTML = '<div class="l2d-note" role="alert"><b>' + copy[0] + '</b><p>' + copy[1] + '</p>' + (copy[2] ? '<button type="button" class="l2d-btn" data-a="retry">' + copy[2] + '</button>' : '') + '</div>';
    var btn = h._veil.querySelector('[data-a="retry"]');
    if (btn) btn.addEventListener('click', function () { h.retry(); });
  };
  /** 重新試一次（載入失敗、還沒同意、畫面被收走之後）。 */
  HP.retry = function () {
    var h = this;
    if (!h._alive) return;
    h._gen++;
    h._cancelConsent();
    h._teardown();
    h._veil.innerHTML = '';
    if (h.reason === 'lost' && h.quality && h.quality !== 'lite') h.opts.quality = h.quality === 'hi' ? 'std' : 'lite';   // 降一級再來
    h._boot();
  };
  /** opts.ui === false 時由呼叫端自己畫同意畫面，使用者回答後呼叫這個。 */
  HP.answerConsent = function (yes) {
    var resolve = this._consentResolve;
    if (!resolve || !this._alive || this.state !== 'consent') return;
    this._consentResolve = null;
    var accepted = !!yes && this.el.isConnected && !(root.YWIdn && root.YWIdn.isCurrent && !root.YWIdn.isCurrent());
    if (accepted && !consent.given()) consent.grant();
    resolve(accepted);
  };
  HP._cancelConsent = function () {
    if (this._consentController) this._consentController.abort();
    this._consentController = null;
    var resolve = this._consentResolve;
    this._consentResolve = null;
    if (resolve) resolve(false);
  };

  HP._showProgress = function (p) {
    var h = this;
    if (h.opts.ui === false) return;
    var name = esc(h.opts.name || (h.profile && h.profile.name) || 'TA');
    if (!h._prog || !h._prog.isConnected) {
      h._veil.innerHTML = '<div class="l2d-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="l2d-bar"><i></i></div><span class="l2d-ptext"></span></div>';
      h._prog = h._veil.firstChild;
    }
    var bar = h._prog.querySelector('i'), txt = h._prog.querySelector('.l2d-ptext');
    if (!p) { h._prog.classList.add('wait'); txt.textContent = '正在找' + name + '…'; return; }
    var k = p.total ? clamp(p.loaded / p.total, 0, 1) : 0;
    h._prog.classList.toggle('wait', !!p.building || !p.total);
    bar.style.transform = 'scaleX(' + (p.building ? 1 : k).toFixed(4) + ')';
    h._prog.setAttribute('aria-valuenow', String(Math.round(k * 100)));
    if (p.building) txt.textContent = name + '正在整理頭髮…';
    else if (p.net > 0 && p.loaded < p.total) txt.textContent = '正在把' + name + '接過來　' + mb(p.loaded) + '／' + mb(p.total) + ' MB';
    else txt.textContent = '正在叫醒' + name + '…';
  };

  // ───────── 量畫布、挑貼圖等級 ─────────
  HP._measure = function () {
    var h = this, r = h.el.getBoundingClientRect(), lw = h.el.clientWidth || r.width || 1, lh = h.el.clientHeight || r.height || 1;
    var dpr = Math.min(root.devicePixelRatio || 1, h.opts.maxDpr || 2);
    var pw = Math.max(1, r.width * dpr), ph = Math.max(1, r.height * dpr), k = Math.sqrt(Math.min(1, MAX_PIXELS / (pw * ph)));
    h._size = { cssW: lw, cssH: lh, rectW: r.width || lw, rectH: r.height || lh, w: Math.max(2, Math.round(pw * k)), h: Math.max(2, Math.round(ph * k)) };
    return h._size;
  };
  HP._frameBox = function () {
    var f = this._view.framing, p = this.profile, c = p.canvas || { w: 1, h: 1 };
    if (Array.isArray(f) && f.length === 4) return f;
    return (p.framing && p.framing[f]) || (p.framing && p.framing.full) || [0, 0, c.w, c.h];
  };
  HP._layout = function () {
    // 回傳把模型畫布擺進畫面的縮放與位移（畫布像素 → 繪圖緩衝像素）
    var h = this, s = h._size, box = h._frameBox(), ins = h.opts.inset || {}, v = h._view;
    var l = (ins.left || 0) * s.w, t = (ins.top || 0) * s.h, w = s.w * (1 - (ins.left || 0) - (ins.right || 0)), hh = s.h * (1 - (ins.top || 0) - (ins.bottom || 0));
    var bw = box[2] - box[0], bh = box[3] - box[1];
    var sc = Math.min(w / bw, hh / bh) * v.zoom;
    var cx = l + w / 2 + v.x * s.w, cy = t + hh / 2 + v.y * s.h;
    return { scale: sc, x: cx - (box[0] + bw / 2) * sc, y: cy - (box[1] + bh / 2) * sc };
  };
  HP._placePoster = function () {
    // 靜態圖是「全身取景框」那一塊畫出來的：照同一套算法擺，模型淡進來時位置才會一模一樣
    var h = this, p = h.profile;
    if (!p || !h._poster) return;
    var s = h._size || h._measure(), lay = h._layout(), box = p.posterBox || (p.framing && p.framing.full);
    if (!box) return;
    var k = s.cssW / s.w, st = h._poster.style;
    st.left = ((box[0] * lay.scale + lay.x) * k).toFixed(2) + 'px'; st.top = ((box[1] * lay.scale + lay.y) * (s.cssH / s.h)).toFixed(2) + 'px';
    st.width = ((box[2] - box[0]) * lay.scale * k).toFixed(2) + 'px'; st.height = ((box[3] - box[1]) * lay.scale * (s.cssH / s.h)).toFixed(2) + 'px';
    h._poster.classList.add('placed');
  };
  HP._pickTier = function (q) {
    var h = this, tiers = h.profile.textures.tiers, names = Object.keys(tiers).sort(function (a, b) { return tiers[a].minScale - tiers[b].minScale; });
    if (q && q !== 'auto' && tiers[q]) return q;
    var need = h._layout().scale;                       // 一個畫布像素在螢幕上佔幾個像素＝需要的貼圖比例
    var small = Math.min(root.screen ? screen.width : 9999, root.screen ? screen.height : 9999) < 600;
    var pick = names[names.length - 1];
    for (var i = 0; i < names.length; i++) if (tiers[names[i]].minScale >= need * 0.9) { pick = names[i]; break; }
    var cap = small ? 1 : names.length - 1;             // 手機最多到第二級（標準）
    // 平板（iPad 的螢幕大、DPR 2、記憶體夠）往上一級：輕量在原生解析度下臉比旁邊的字糊
    if (!small && names.indexOf(pick) < cap) pick = names[names.indexOf(pick) + 1];
    var maxTex = 0;
    try { maxTex = h._renderer && h._renderer.gl ? h._renderer.gl.getParameter(h._renderer.gl.MAX_TEXTURE_SIZE) : probeGL().maxTex; } catch (e) { maxTex = probeGL().maxTex; }
    if (maxTex && maxTex < 4096) cap = 0;
    if (names.indexOf(pick) > cap) pick = names[cap];
    return pick;
  };

  // ───────── 模型上場 ─────────
  HP._attach = function (model, urls) {
    var h = this, P = root.PIXI, D = root.YWStageDrivers, prof = h.profile, rig = prof.rig || {};
    var canvas = el('canvas', 'l2d-canvas'); canvas.setAttribute('aria-label', (h.opts.name || prof.name || '') + ' 的 Live2D 形象');
    h._wrap.appendChild(canvas);
    h._canvas = canvas; h._model = model; h._urls = urls;
    var s = h._measure();
    try { P.utils.skipHello(); } catch (e) { /* 略過 */ }
    h._renderer = new P.Renderer({ view: canvas, width: s.w, height: s.h, backgroundAlpha: 0, antialias: false, resolution: 1, autoDensity: false, powerPreference: 'default', preserveDrawingBuffer: !!h.opts.preserveDrawingBuffer });
    h._root = new P.Container(); h._root.addChild(model);
    h._core = Lib.core(model); h._raw = Lib.raw(model);
    h._idx = {};
    h._rig = rig;
    // 參數白名單與服裝鎖：拷進模組內部（sec），不掛在把手上
    var S = sec(h), blocked = {}, fixed = {}, k0;
    (prof.blocked || []).forEach(function (k) { blocked[k] = 1; });
    for (k0 in (prof.fixed || {})) if (own(prof.fixed, k0)) fixed[k0] = +prof.fixed[k0] || 0;
    var ids = {}; try { Array.prototype.forEach.call(h._raw.parameters.ids, function (id) { ids[id] = 1; }); } catch (e) { /* 略過 */ }
    if (GUARD.sign.every(function (id) { return ids[id]; })) {     // 這一系列的模型：內建的保守值一定蓋在最上面
      for (k0 in GUARD.fixed) fixed[k0] = GUARD.fixed[k0];
      GUARD.blocked.forEach(function (k) { blocked[k] = 1; });
    }
    for (k0 in fixed) blocked[k0] = 1;
    S.fixed = fixed; S.blocked = blocked; S.fixedIds = Object.keys(fixed);
    h._pre = (prof.pre || []).filter(function (k) { return !blocked[k]; });
    h._preSet = {}; h._pre.forEach(function (k) { h._preSet[k] = 1; });
    S.pre = {}; h._pre.forEach(function (k) { S.pre[k] = 1; });
    h._switch = {}; h._pre.forEach(function (k) { if (/^key\d+$/.test(k) && k !== 'key7' && k !== 'key1') h._switch[k] = 1; });
    // 驅動
    h._cur = {}; h._pre.forEach(function (k) { h._cur[k] = 0; });
    h._over = {};                                      // setParam 的覆寫
    h._blink = D.createBlink(); h._breath = D.breath(); h._gaze = D.createGaze(); h._sway = D.createSway({ seed: 23 });
    h._mouth = D.createMouth({ gain: 1 }); h._speaking = D.createSpeaking({ onChange: function (st) { h._sway.speaking(st === 'speaking', h._t); } });
    h._t = 0; h._eye = 1; h._mouthBase = 0; h._mouthOut = 0; h._tail = { amp: 2.5, hz: 0.22, off: 0, phase: 0 };
    h._ears = 0; h._earsW = 0; h._ahoge = [0, 0]; h._vow = { f: 0, w: 0 };
    h._kicks = { tail: null, ear: null, ahoge: null, hop: null };
    h._emo = h._emo || { base: h.opts.emotion || 'neutral', name: null, k: 1, until: 0, source: '' };
    h._emo.base = resolveEmotion(h, h._emo.base); if (h._emo.name) h._emo.name = resolveEmotion(h, h._emo.name);
    h._emoAt = -1e9; h._lastAct = now();
    h._pet = { on: false, ms: 0, comfort: 0, stage: '', lastSay: 0, lean: 0, cfg: null, said: {} };
    // 配件（眼鏡）：profile.props；台詞裡的動作（摘下眼鏡、推了推眼鏡）先編好
    h._propCue = {}; h._nudge = {}; h._propId = {}; h._cueRe = {};
    var PRS = prof.props || {};
    Object.keys(PRS).forEach(function (pn) {
      var P = PRS[pn] || {};
      Object.keys(P.states || {}).forEach(function (st) { for (var pid in P.states[st]) if (own(P.states[st], pid)) h._propId[pid] = 1; });
      h._cueRe[pn] = (P.cues || []).map(function (c) { try { return { re: new RegExp(c.re), c: c }; } catch (e) { return null; } }).filter(Boolean);
    });
    h._lean = { x: 0, v: 0, touchUntil: 0, hold: 0, holdUntil: 0 }; h._leanS = 1;
    h._ptr = null; h._look = null;
    h._speech = h._speech || null;
    h._hand = { cur: null, want: null, busy: false, t: 0, hold: null, holdUntil: 0 };
    h._bags = {};
    h._buildHitMap();
    Lib.hooks(model, function () { h._writePre(); }, function () { h._writePost(); });
    Lib.onMotionFinish(model, function () { h._hand.busy = false; });
    // 效能量測
    var im = model.internalModel, um = im.update;
    h._perf = { upd: 0, frame: 0, n: 0, fps: 0, fpsT: now(), fpsN: 0, cap: 0, slow: 0, fast: 0 };
    im.update = function (dt, t) { var a = now(); um.call(im, dt, t); h._perf.updLast = now() - a; };
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (h._alive && h._canvas === canvas) h._fail('lost'); });   // 自己釋放的（_teardown 先把 h._canvas 清掉）不算
    h._bindPointer();
    h.resize();
    // 先畫一幀再把靜態圖淡掉
    h._last = now(); h._acc = 0;
    try { h._step(16); h._step(16); } catch (e) { console.warn('[YWLive2D] first frame', e); }
    h._veil.innerHTML = ''; h._prog = null;
    h.el.classList.add('l2d-live');
    var readyGen = h._gen;
    h._setState(h._paused ? 'paused' : 'ready');
    if (!h._alive || readyGen !== h._gen) return;
    h._loop();
    // 載入途中就被收到背景（回主畫面）：模型建好了，但看不見就照樣排定釋放，不要在背景佔著顯示記憶體
    if (!h._visible) h._armRelease();
    // 大的 blob 網址用完就放掉（動作檔的留著，函式庫可能晚一點才讀）
    h._revokeTimer = setTimeout(function () {
      for (var k in urls) if (!/^motions\//.test(k)) {
        try { URL.revokeObjectURL(urls[k]); } catch (e) { /* already invalid */ }
        delete urls[k];
      }
    }, 4000);
    // 透明度遮罩：畫面出來之後再慢慢算（算好之前的命中測試只看網格範圍）
    var blobs = h._texBlobs || [], gen = h._gen; h._texBlobs = null; h._alpha = [];
    (function next(i) {
      if (i >= blobs.length || gen !== h._gen || !h._model) return;
      h._alphaTimer = setTimeout(function () {
        if (gen !== h._gen || !h._model) return;
        alphaMask(blobs[i], 640).then(function (m) {
          if (gen === h._gen && h._alpha) { h._alpha[i] = m; next(i + 1); }
        });
      }, 120);
    })(0);
    h._settle();
    h._emit('ready', h);
  };

  function resolveEmotion(h, name) {
    var p = h.profile || {}, emos = p.emotions || {}, al = p.aliases || {}, raw = String(name == null ? '' : name).trim(), n = raw.toLowerCase();
    if (own(emos, raw)) return raw; if (own(emos, n)) return n;            // 只認自己的鍵（__proto__、constructor 不是情緒）
    var a = own(al, raw) ? al[raw] : own(al, n) ? al[n] : null;
    if (a && own(emos, a)) return a;
    var g = root.YWL2DEmotion ? root.YWL2DEmotion.resolve(raw) : 'neutral';
    return own(emos, g) ? g : (own(emos, 'neutral') ? 'neutral' : Object.keys(emos)[0] || 'neutral');
  }

  // ───────── 參數讀寫（用索引，不用每次查名字）─────────
  HP._pi = function (id) { var i = this._idx[id]; if (i === undefined) { i = this._core.getParameterIndex(id); if (i >= this._core.getParameterCount()) i = -1; this._idx[id] = i; } return i; };
  HP._set = function (id, v) { var i = this._pi(id); if (i >= 0) this._core.setParameterValueByIndex(i, v); };
  HP._add = function (id, v) { var i = this._pi(id); if (i >= 0 && v) this._core.addParameterValueByIndex(i, v); };
  HP._get = function (id) { var i = this._pi(id); return i >= 0 ? this._core.getParameterValueByIndex(i) : 0; };
  HP._mix = function (id, target, w) { var i = this._pi(id); if (i >= 0 && w > 0) { var c = this._core.getParameterValueByIndex(i); this._core.setParameterValueByIndex(i, c + (target - c) * w); } };

  // ───────── 每一幀：先算驅動，再由函式庫的兩個事件寫進模型 ─────────
  HP._loop = function () {
    var h = this;
    if (h._raf || !h._alive || !h._model || !h._visible || h._paused || !h._active) return;
    function tick(t) {
      h._raf = 0;
      if (!h._alive || !h._model || h._paused || !h._visible || !h._active) return;
      h._raf = requestAnimationFrame(tick);
      // 累積時鐘：60 Hz 螢幕上待機真的是每兩格畫一格（30 fps），不會變成 40
      var fps = h._targetFps(), gap = 1000 / fps, since = t - h._last;
      h._last = t; h._acc = (h._acc || 0) + Math.max(0, since);
      if (h._acc < gap - 1) return;
      var dt = Math.min(h._acc, 100);
      h._acc = h._acc > gap * 2 ? 0 : Math.max(0, h._acc - gap);
      try { h._step(dt); } catch (e) { console.warn('[YWLive2D] frame', e); h._errN = (h._errN || 0) + 1; if (h._errN > 5) h._fail('load', '畫面更新出錯'); }
    }
    h._raf = requestAnimationFrame(tick);
  };
  HP._busy = function () {
    var h = this, t = now();
    return !!(h._speech || h._ptr || h._pet.comfort > 0.02 || t - h._lastAct < 2500 || h._hand.busy);
  };
  HP._targetFps = function () {
    var h = this, busy = h._busy(), want = busy ? h._maxFps : h._idleFps, cap = h._perf.cap;
    var policy = root.WarmthFluid && root.WarmthFluid.policy;
    if (policy && policy.lowQuality) want = Math.min(want, busy ? 30 : 15);
    else if (policy && !policy.motion && !busy) want = Math.min(want, 15);
    return cap ? Math.min(want, cap) : want;
  };
  HP._step = function (dt) {
    var h = this, a = now();
    h._t += dt / 1000;
    h._drive(dt);
    var lsc = h.profile.lean && h.profile.lean.scale ? 1 + h.profile.lean.scale * (h._lean ? h._lean.x : 0) : 1;
    if (Math.abs(lsc - (h._leanS || 1)) > 2e-5) { h._leanS = lsc; h._place(); }
    h._model.update(dt);
    h._renderer.render(h._root);
    var work = now() - a, p = h._perf;
    p.frame = p.frame ? p.frame * 0.9 + work * 0.1 : work; p.upd = p.upd ? p.upd * 0.9 + (p.updLast || 0) * 0.1 : (p.updLast || 0);
    p.fpsN++; if (a - p.fpsT >= 1000) { p.fps = Math.round(p.fpsN * 1000 / (a - p.fpsT)); p.fpsN = 0; p.fpsT = a; }
    // 自動降頻：連續太慢就鎖 30／20；夠快一陣子再放開
    if (p.frame > 28) { p.slow++; p.fast = 0; if (p.slow > 20) p.cap = 20; }
    else if (p.frame > 14) { p.slow++; p.fast = 0; if (p.slow > 30 && !p.cap) p.cap = 30; }
    else { p.fast++; p.slow = 0; if (p.fast > 240 && p.cap) { p.cap = p.cap === 20 ? 30 : 0; p.fast = 0; } }
    h._placeUI();
  };

  /** 這一幀的目標值（不碰模型）。 */
  HP._drive = function (dt) {
    var h = this, prof = h.profile, emos = prof.emotions || {}, t = h._t, tm = now(), D = root.YWStageDrivers, rig = h._rig;
    // 情緒：暫時的到期就回底色
    var emo = h._emo;
    if (emo.name && emo.until && tm > emo.until) { emo.name = null; emo.until = 0; h._emoAt = tm; h._emit('emotion', { emotion: emo.base, intensity: 1, source: 'base' }); h._onEmotionEnter(emos[emo.base] || {}, false); }
    var name = emo.name || emo.base, E = emos[name] || {}, k = emo.name ? emo.k : 1;
    var blendSec = E.blend != null ? E.blend : 0.4, aB = 1 - Math.exp(-dt / 1000 / Math.max(0.03, blendSec / 3)), aFast = 1 - Math.exp(-dt / 70);
    // 摸頭的舒服程度
    // 只有手真的在頭上、而且在動，才舒服；手停住慢慢退，滑走（或這次摸頭被取消）很快退
    var pet = h._pet, pc = pet.cfg, pp = h._ptr, stroking = !!(pet.on && pp && pp.over && tm - pp.moveAt < 320);
    var comfortT = !stroking ? 0 : pet.stage && pet.stage !== 'start' ? 1 : pet.stage === 'start' ? 0.35 : 0;
    pet.comfort += (comfortT - pet.comfort) * (1 - Math.exp(-dt / (comfortT > pet.comfort ? 700 : (pet.on && pp && pp.over ? 1600 : 260))));
    if (pet.comfort < 0.004 && !pet.on) pet.comfort = 0;
    var c = pet.comfort;
    // —— 物理之前的參數目標 ——
    var T = h._T || (h._T = {}), i, id;
    for (i = 0; i < h._pre.length; i++) T[h._pre[i]] = 0;
    var src = E.pre || {};
    var kf = 0.7 + 0.3 * k;                               // 臉部參數不照強度等比例縮（半吊子的表情很怪）：強度主要影響尾巴與動作的幅度
    for (id in src) if (h._preSet[id]) T[id] = h._switch[id] ? (k >= 0.35 ? src[id] : 0) : src[id] * kf;
    if (E.strong && k >= 0.8) for (id in E.strong) if (h._preSet[id]) T[id] = E.strong[id];
    if (c > 0 && pc && pc.pre) {
      // 摸頭蓋過目前的表情：開關鍵（＞＜、圈圈眼…）先收掉，不然瞇眼看不到
      for (id in h._switch) if (T[id] && id !== 'key10') T[id] *= (1 - c);
      for (id in pc.pre) if (h._preSet[id]) T[id] = lerp(T[id] || 0, pc.pre[id], c);
    }
    // 配件（眼鏡）：跟表情分開算，換表情不會把眼鏡洗掉；使用者的選擇＞台詞裡的動作＞表情＞時段＞預設
    var PRS = prof.props;
    if (PRS) for (var pn in PRS) if (own(PRS, pn)) {
      var pst = h._propState(pn, E, tm), pvals = ((PRS[pn].states || {})[pst]) || {};
      for (id in pvals) if (own(pvals, id) && h._preSet[id]) T[id] = pvals[id];
      var nd = h._nudge[pn];
      if (nd) { var nt = (tm - nd.t0) / nd.ms; if (nt >= 1 || nt < 0) h._nudge[pn] = null; else if (pst !== 'off') for (id in nd.add) if (own(nd.add, id) && h._preSet[id]) T[id] = (T[id] || 0) + nd.add[id] * Math.sin(Math.PI * nt); }
    }
    var S0 = sec(h);
    for (id in h._over) if (S0.pre[id] && !S0.blocked[id]) T[id] = h._over[id];
    // 待機微動、呼吸、視線
    var sw = h._idle ? h._sway.sample(t) : { x: 0, y: 0, rot: 0 }, calm = (E.circle ? 0.3 : 1) * (REDUCED ? 0.4 : 1);
    var head = rig.head || [], body = rig.body || [];
    var gz = { x: 0, y: 0 };
    if (h._idle) {
      if (h._look) h._gaze.look(h._look); else if (h._speech) h._gaze.look({ x: 0, y: 0 }); else h._gaze.look(null);
      gz = h._gaze.step(dt);
    }
    var eb = rig.eyeBall || [], sg = rig.eyeBallSign || [1, 1], useGaze = E.gaze !== false || !!h._look || c > 0.5;
    if (eb[0] && h._preSet[eb[0]] && useGaze) { T[eb[0]] = lerp(T[eb[0]] || 0, gz.x * sg[0], h._look ? 1 : 0.9); T[eb[1]] = lerp(T[eb[1]] || 0, gz.y * sg[1], h._look ? 1 : 0.9); }
    if (head[0] && h._preSet[head[0]]) {
      var hs = rig.headSign || [1, 1];
      var gk = h._look ? 1 : (REDUCED ? 0.4 : 1);       // 減少動態效果：自己游移帶動的頭也收小（跟著手指看照常）
      T[head[0]] = (T[head[0]] || 0) + sw.x * 3.2 * calm + gz.x * hs[0] * (h._look ? 14 : 5) * gk;
      T[head[1]] = (T[head[1]] || 0) + sw.y * 2.2 * calm + gz.y * hs[1] * (h._look ? 10 : 4) * gk;
      T[head[2]] = (T[head[2]] || 0) + sw.rot * 3.6 * calm;
      if (E.circle) { T[head[0]] += Math.sin(t * 6.283 * E.circle.hz) * E.circle.x * k; T[head[2]] += Math.cos(t * 6.283 * E.circle.hz) * E.circle.z * k; }
      if (E.nod) T[head[1]] += (Math.sin(t * 6.283 * E.nod.hz) - 0.6) * E.nod.amp * k;
      if (c > 0 && pc) { pet.lean += ((h._look ? h._look.x : 0) - pet.lean) * aFast * 0.35; T[head[2]] += pet.lean * (pc.lean || 0) * c; T[head[1]] += -3 * c; }
    }
    if (body[0] && h._preSet[body[0]]) {
      T[body[0]] = (T[body[0]] || 0) + sw.x * 2.4 * calm;
      T[body[2]] = (T[body[2]] || 0) + sw.rot * 1.6 * calm;
      var hop = h._kicks.hop;
      if (hop) { var ht = (tm - hop.t0) / 1000, hd = 0.36, n = Math.floor(ht / hd); if (n >= hop.n) h._kicks.hop = null; else { var hp = (ht - n * hd) / hd; T[body[1]] = (T[body[1]] || 0) + (hp < 0.22 ? -7 * Math.sin(Math.PI * hp / 0.22) : 15 * Math.sin(Math.PI * (hp - 0.22) / 0.78)) * (hop.k || 1); } }
    }
    // —— 傾身（profile.lean）：表情、被碰到、特寫／站近時往前靠；彈簧帶著走，進出都是緩的，不會一下子跳過去 ——
    var LN = prof.lean, lv = LN ? h._leanStep(dt, E, name, k, c, tm) : 0;
    if (lv > 0.0005) {
      var lh = LN.head || {}, lb = LN.body || {};
      if (head[0] && h._preSet[head[0]]) { T[head[0]] = (T[head[0]] || 0) + (lh.x || 0) * lv; if (head[1]) T[head[1]] = (T[head[1]] || 0) + (lh.y || 0) * lv; if (head[2]) T[head[2]] = (T[head[2]] || 0) + (lh.z || 0) * lv; }
      if (body[0] && h._preSet[body[0]]) { T[body[0]] = (T[body[0]] || 0) + (lb.x || 0) * lv; if (body[1]) T[body[1]] = (T[body[1]] || 0) + (lb.y || 0) * lv; if (body[2]) T[body[2]] = (T[body[2]] || 0) + (lb.z || 0) * lv; }
    }
    if (rig.breath && h._preSet[rig.breath]) T[rig.breath] = h._idle ? h._breath(t).value * 2 : 0;
    // —— 說話：嘴的開合＋母音帶一點嘴形 ——
    var sp = h._speech, level = 0, vz = -1;
    if (sp) {
      var st = sp.time();
      if (sp.env) { level = D.envelopeAt(sp.env, st, sp.frameSec); if (sp.zcr) vz = sp.zcr[Math.min(sp.zcr.length - 1, Math.max(0, Math.floor(st / sp.frameSec)))] || 0; }
      else if (sp.fake) { level = sp.fake.level(st); vz = 0.05 + 0.2 * (0.5 + 0.5 * Math.sin(st * 9.1) * Math.sin(st * 3.7)); }
      else if (sp.analyser) level = sp.readAnalyser();
      else { level = sp.level || 0; if (tm - (sp.levelAt || 0) > 300) level = 0; }
      if (sp.segs && sp.segs.length) h._speechEmotion(sp, st);
      if (sp.done && sp.done(st)) { h._endSpeech('played'); sp = null; level = 0; }
    }
    h._speaking.update(level, tm);
    var open = sp ? h._mouth.step(level, tm) : 0;
    if (!sp && h._mouthOut > 0.001) open = h._mouthOut * Math.exp(-dt / 45);      // 收嘴
    // 沒在說話時：情緒自己的嘴（張嘴、嚼）
    var mb0 = E.mouthOpen != null ? E.mouthOpen * k : 0;
    if (E.chew) mb0 = Math.max(mb0, E.chew.amp * k * Math.max(0, Math.sin(t * 6.283 * E.chew.hz)));
    if (c > 0) mb0 *= (1 - c);
    h._mouthBase += (mb0 - h._mouthBase) * aB;
    h._mouthOut = sp ? open : Math.max(open, 0);
    h._mouthFinal = sp ? Math.max(open, h._mouthBase * 0.25) : Math.max(h._mouthBase, open);
    // 母音：過零率高＝齒音、「一」→ 嘴寬一點；低而中等音量＝「ㄛ、ㄨ」→ 圓一點
    var wantW = 0, wantF = 0;
    if (sp && open > 0.12 && vz >= 0) { if (vz > 0.16) wantW = 0.3; else if (vz < 0.07 && level < 0.6) wantF = 0.32; }
    h._vow.w += (wantW - h._vow.w) * (1 - Math.exp(-dt / 70)); h._vow.f += (wantF - h._vow.f) * (1 - Math.exp(-dt / 70));
    if (rig.mouthWiden && h._preSet[rig.mouthWiden]) T[rig.mouthWiden] = (T[rig.mouthWiden] || 0) + h._vow.w;
    if (rig.mouthFunnel && h._preSet[rig.mouthFunnel]) T[rig.mouthFunnel] = clamp((T[rig.mouthFunnel] || 0) + h._vow.f, 0, 1);
    // —— 平滑到目前值 ——
    var aP = 1 - Math.exp(-dt / 1000 / 0.09);            // 眼鏡戴上、推上去：約 0.3 秒，跟表情的淡入分開
    for (i = 0; i < h._pre.length; i++) { id = h._pre[i]; h._cur[id] += (T[id] - h._cur[id]) * (h._switch[id] ? aFast : h._propId[id] ? aP : (id === rig.breath ? 1 : aB)); }
    // —— 物理之後的通道 ——
    var eyeT = E.eyeOpen != null ? (E.eyeOpen < 0.15 ? E.eyeOpen : lerp(1, E.eyeOpen, kf)) : 1;   // 笑到閉眼的不留一條縫
    if (c > 0 && pc && pc.eyeOpen != null) eyeT = lerp(eyeT, pc.eyeOpen, c);
    h._eyeBase = (h._eyeBase == null ? 1 : h._eyeBase) + (eyeT - (h._eyeBase == null ? 1 : h._eyeBase)) * aB;
    var bl = h._idle ? h._blink.step(dt) : 1;
    h._eye = h._eyeBase > 0.25 ? h._eyeBase * bl : h._eyeBase;
    var tl = E.tail || {}, tailAmp = (tl.amp || 0) * (emo.name ? lerp(0.6, 1, k) : 1), tailHz = tl.hz || 0.2, tailOff = tl.offset || 0;
    if (c > 0 && pc && pc.tail) { tailAmp = lerp(tailAmp, pc.tail.amp, c); tailHz = lerp(tailHz, pc.tail.hz, c); tailOff = lerp(tailOff, 0, c); }
    h._tail.amp += (tailAmp - h._tail.amp) * aB; h._tail.hz += (tailHz - h._tail.hz) * aB; h._tail.off += (tailOff - h._tail.off) * aB;
    h._tail.phase += dt / 1000 * 6.283 * h._tail.hz; h._tail.slap = !!tl.slap;
    var earT = E.ears != null ? E.ears * k : 0, earW = E.ears != null ? 1 : 0;
    if (c > 0 && pc && pc.ears != null) { earT = lerp(earT, pc.ears, c); earW = Math.max(earW, c); }
    if (h._earHold && tm < h._earHold.until) { earT = h._earHold.v; earW = 1; }
    h._ears += (earT - h._ears) * aB; h._earsW += (earW - h._earsW) * aB;
    var ah = E.ahoge || [0, 0], ax = ah[0] * k, ay = ah[1] * k;
    if (E.ahogeSpin) { ax += Math.sin(t * 6.283 * E.ahogeSpin.hz) * E.ahogeSpin.amp * k; ay += Math.cos(t * 6.283 * E.ahogeSpin.hz) * E.ahogeSpin.amp * 0.6 * k; }
    h._ahoge[0] += (ax - h._ahoge[0]) * (E.ahogeSpin ? 1 : aB); h._ahoge[1] += (ay - h._ahoge[1]) * (E.ahogeSpin ? 1 : aB);
    // —— 手勢 ——
    h._driveHand(E, tm);
    // —— 摸頭的階段與台詞 ——
    if (pet.on) h._petTick(dt, tm);
    if (h._idle) h._blinkSync = bl;
  };

  HP._writeFixed = function () {
    var S = sec(this), ids = S.fixedIds || [], i;
    for (i = 0; i < ids.length; i++) this._set(ids[i], S.fixed[ids[i]]);
  };
  HP._writePre = function () {
    var h = this, S = sec(h), i, id;
    for (i = 0; i < h._pre.length; i++) { id = h._pre[i]; if (S.pre[id] && !S.blocked[id]) h._set(id, h._cur[id]); }
    h._writeFixed();                                           // 服裝、體型：每一幀寫回固定值（最後寫，誰都蓋不掉）
  };
  HP._writePost = function () {
    var h = this, rig = h._rig, tm = now(), i;
    var eo = rig.eyeOpen || [];
    for (i = 0; i < eo.length; i++) h._set(eo[i], h._eye);
    if (rig.mouthOpen) { var mo = clamp(h._mouthFinal || 0, 0, 1); h._set(rig.mouthOpen, mo); if (rig.jaw) h._set(rig.jaw, mo * (rig.jawGain != null ? rig.jawGain : 0.5)); }
    // 尾巴：六節各加一個有相位差的擺動
    var tail = rig.tail || [], tl = h._tail, lag = rig.tailLag || 0.55, kick = 0, kk = h._kicks.tail;
    if (kk) { var kt = (tm - kk.t0) / 1000; if (kt > 1.6) h._kicks.tail = null; else kick = kk.v * Math.exp(-kt / 0.38) * Math.cos(6.283 * 1.5 * kt); }
    for (i = 0; i < tail.length; i++) {
      var sn = Math.sin(tl.phase - i * lag);
      if (tl.slap) sn = sn > 0 ? Math.pow(sn, 0.5) : -Math.pow(-sn, 2.2) * 0.5;     // 生氣：一下一下往下拍
      h._add(tail[i], tl.off + tl.amp * sn + kick * (0.35 + 0.65 * i / Math.max(1, tail.length - 1)));
    }
    // 鯨鰭耳
    var ears = rig.ears || [], ek = h._kicks.ear, ev = 0;
    if (ek) { var et = (tm - ek.t0) / 1000; if (et > 0.9) h._kicks.ear = null; else ev = ek.v * Math.exp(-et / 0.22) * Math.sin(6.283 * 6.5 * et); }
    if (h._earsW > 0.01) for (i = 0; i < ears.length; i++) h._mix(ears[i], h._ears, h._earsW);
    if (ev) { var tw = rig.earTwitch || []; for (i = 0; i < tw.length; i++) h._add(tw[i], ev * (i % 2 ? -1 : 1)); for (i = 0; i < ears.length; i++) h._add(ears[i], ev * 0.5); }
    // 呆毛（連瀏海）
    var ah = rig.ahoge || [], ak = h._kicks.ahoge, av = 0;
    if (ak) { var at = (tm - ak.t0) / 1000; if (at > 1.4) h._kicks.ahoge = null; else av = ak.v * Math.exp(-at / 0.4) * Math.sin(6.283 * 4 * at); }
    if (ah[0]) h._add(ah[0], h._ahoge[0] + av);
    if (ah[1]) h._add(ah[1], h._ahoge[1]);
    h._writeFixed();                                           // 物理之後再寫一次
  };

  // ───────── 手勢動作（狗尾草、豎食指）：一次只做一個過場，做完再看要不要換 ─────────
  HP._driveHand = function (E, tm) {
    var h = this, hd = h._hand, hands = h.profile.hands || {};
    var want = (hd.hold && tm < hd.holdUntil) ? hd.hold : (E.hand || null);
    if (want && !hands[want]) want = null;
    if (hd.busy) { if (tm - hd.t > 2200) hd.busy = false; else return; }
    if (hd.cur === want) return;
    var grp = hd.cur ? hands[hd.cur].off : hands[want].on, next = hd.cur ? null : want;
    hd.busy = true; hd.t = tm; hd.cur = next;
    try { var p = Lib.motion(h._model, grp); if (p && p.then) p.then(function (ok) { if (!ok) hd.busy = false; }, function () { hd.busy = false; }); } catch (e) { hd.busy = false; }
  };

  // ───────── 情緒 ─────────
  HP._onEmotionEnter = function (E, fresh) {
    var h = this, tm = now();
    if (h._blink) h._blink.suppress(450);
    if (!fresh) return;
    if (E.hop && !REDUCED) h._kicks.hop = { t0: tm, n: E.hop, k: 1 };
    if (E.tailKick) h._kicks.tail = { t0: tm, v: E.tailKick };
    if (E.mark) h._showMark(E.mark);
    (E.nudge || []).forEach(function (pn) { h.nudgeProp(pn); });
  };
  /** 換表情。name 吃 profile 的情緒名、別名、中文；hold＝毫秒，到了回底色（0＝一直維持到下一次）。 */
  HP.setEmotion = function (name, o) {
    var h = this; o = o || {};
    var n = h.profile ? resolveEmotion(h, name) : String(name || 'neutral');
    var k = clamp(o.intensity == null ? 1 : +o.intensity, 0.2, 1);
    if (!h._emo) h._emo = { base: 'neutral', name: null, k: 1, until: 0, source: '' };
    var emo = h._emo, same = (emo.name || emo.base) === n;
    emo.name = n; emo.k = k; emo.until = o.hold > 0 ? now() + o.hold : 0;
    emo.source = o.source || '';
    h._lastAct = now();
    if (h._model && !same) h._onEmotionEnter((h.profile.emotions || {})[n] || {}, true);
    else if (h._model && same && o.replay) h._onEmotionEnter((h.profile.emotions || {})[n] || {}, true);
    h._emit('emotion', { emotion: n, intensity: k, source: emo.source });
    return n;
  };
  /** 沒有線索時的底色（情緒引擎的狀態）。 */
  HP.setBaseEmotion = function (name) { var h = this; if (!h._emo) h._emo = { base: 'neutral', name: null, k: 1, until: 0, source: '' }; h._emo.base = h.profile ? resolveEmotion(h, name) : String(name || 'neutral'); h._lastAct = now(); return h._emo.base; };
  /** 讀一句話決定表情（＝ setEmotion(emotionFromText(text))）。回傳用了哪個情緒，沒有線索回 null。 */
  HP.react = function (text, o) {
    var h = this, EM = root.YWL2DEmotion; o = o || {};
    h._scanCues(text);
    // 角色自己的動作線索（profile.textCues，只看括號裡的動作）：認真起來、眼神一冷、湊近……通用的情緒判斷認不得的表情
    var tc = h._textCue(text);
    if (tc) { h.setEmotion(tc.emotion, { intensity: 1, hold: o.hold == null ? (tc.hold || 6000) : o.hold, source: 'text' }); return { emotion: tc.emotion, intensity: 1, cue: true }; }
    if (!EM) return null;
    var r = EM.emotionFromText(text, { available: h.profile ? Object.keys(h.profile.emotions || {}) : null });
    if (!r.emotion) return null;
    h.setEmotion(r.emotion, { intensity: r.intensity, hold: o.hold == null ? 6000 : o.hold, source: 'text' });
    return r;
  };
  HP.emotion = function () { var e = this._emo || { base: 'neutral' }; return e.name || e.base; };
  /** 直接設一個白名單裡的參數（例如眼鏡 key11）；value 傳 null 取消。blocked／不在白名單的回 false。 */
  HP.setParam = function (id, value) {
    var h = this, S = sec(h);
    if (!S || !own(S.pre, id) || own(S.blocked, id)) return false;
    if (value == null) delete h._over[id]; else h._over[id] = +value;
    h._lastAct = now();
    return true;
  };

  // ───────── 說話 ─────────
  HP._startSpeech = function (sp) {
    var h = this;
    h._cancelPendingSpeech();
    if (h._speech) h._endSpeech('stopped');
    clearTimeout(h._mouthTimer);
    sp.t0 = now(); h._speech = sp; h._lastAct = now();
    if (h._mouth) h._mouth.reset();
    if (sp.text) h._scanCues(sp.text);
    if (sp.text && root.YWL2DEmotion) {
      var segs = root.YWL2DEmotion.emotionSegments(sp.text, { available: h.profile ? Object.keys(h.profile.emotions || {}) : null });
      if (segs.some(function (s) { return s.emotion; })) { sp.segs = segs; sp.chars = segs[segs.length - 1].end || 1; sp.segI = -1; }
    }
    h.el.classList.add('l2d-speaking');
    h._emit('speak', { stage: 'start', text: sp.text || '', mode: sp.mode });
    h._loop();
  };
  HP._speechEmotion = function (sp, st) {
    var h = this, dur = sp.duration || (sp.fake && sp.fake.duration) || 0;
    if (!dur) return;
    var pos = clamp(st / dur, 0, 1) * sp.chars, i = sp.segI < 0 ? 0 : sp.segI;
    while (i < sp.segs.length - 1 && pos >= sp.segs[i].end) i++;
    if (i === sp.segI) return;
    sp.segI = i;
    var s = sp.segs[i];
    if (s.emotion) h.setEmotion(s.emotion, { intensity: s.intensity, hold: Math.max(1500, (dur - st) * 1000 + 1400), source: 'speech' });
  };
  HP._cancelPendingSpeech = function () {
    var sp = this._pendingSpeech;
    if (!sp) return;
    this._pendingSpeech = null;
    sp.resolve('stopped');
  };
  HP._endSpeech = function (result) {
    var h = this, sp = h._speech;
    if (!sp) return;
    h._speech = null;
    h.el.classList.remove('l2d-speaking');
    if (sp.cleanup) { try { sp.cleanup(); } catch (e) { /* 略過 */ } }
    h._lastAct = now();
    // 保險：300 ms 後嘴一定是閉的
    clearTimeout(h._mouthTimer);
    if (h._alive) h._mouthTimer = setTimeout(function () {
      if (h._alive && !h._speech) { h._mouthOut = 0; if (h._mouth) h._mouth.reset(); }
    }, 300);
    if (sp.resolve) sp.resolve(result);
    h._emit('speak', { stage: 'end', result: result, mode: sp.mode });
  };
  /**
   * 說一句話（只動嘴與表情；聲音怎麼來有三種餵法）：
   *   { text, blob }        引擎自己解碼算音量、自己播（play() 被 iPad 擋住時，最上層的 YWVoiceOut 會接手代播）
   *   { text, el, env }     別人在播（el＝那個 <audio>），引擎只照 el.currentTime 對時間；env 可以用 YWLive2D.decodeEnvelope(blob) 算
   *   { text }              沒有聲音：照字數造一條假的說話節奏（系統朗讀、靜音時用）
   * 回傳 { done: Promise<'played'|'stopped'>, stop(), mode }
   */
  HP.speak = function (o) {
    var h = this, D = root.YWStageDrivers; o = o || {};
    var text = o.text || '', sp = { text: text, mode: 'fake', frameSec: o.frameSec || FRAME_SEC };
    var done = new Promise(function (resolve) { sp.resolve = resolve; });
    var ctl = { done: done, mode: 'fake', stop: function () {
      if (h._pendingSpeech === sp) h._cancelPendingSpeech();
      if (h._speech === sp) h._endSpeech('stopped');
    } };
    function byElement(a, env) {
      sp.mode = ctl.mode = 'audio'; sp.env = env.env || env; sp.zcr = env.zcr || null; sp.frameSec = env.frameSec || sp.frameSec; sp.duration = env.duration || (sp.env.length * sp.frameSec);
      var lastCT = -1, lastAt = 0;
      sp.time = function () {      // currentTime 有的瀏覽器一格一格跳：兩次變化之間用時鐘補（收到 playing 之後才補，嘴不會比聲音早）
        var ct = a.currentTime || 0, t = now();
        if (ct !== lastCT) { lastCT = ct; lastAt = t; if (ct > 0) sp.started = true; return ct; }
        return a.paused || a.ended || !sp.started ? ct : ct + Math.min(0.25, (t - lastAt) / 1000) * (a.playbackRate || 1);
      };
      sp.done = function () { return a.ended || (sp.started && a.paused && (a.currentTime || 0) > 0.05 && a.currentTime >= (a.duration || 1e9) - 0.05); };
      var onEnd = function () { if (h._speech === sp) h._endSpeech('played'); }, onErr = function () { if (h._speech === sp) h._endSpeech('stopped'); };
      a.addEventListener('ended', onEnd); a.addEventListener('error', onErr);
      var onPlay = function () { sp.started = true; lastCT = -1; };
      a.addEventListener('playing', onPlay);
      if (!a.paused && a.currentTime > 0) sp.started = true;     // 別人已經在播的 <audio>
      sp.cleanup = function () {
        a.removeEventListener('ended', onEnd);
        a.removeEventListener('error', onErr);
        a.removeEventListener('playing', onPlay);
        if (sp.ownAudio) {
          try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) { /* detached audio */ }
          if (sp.url) URL.revokeObjectURL(sp.url);
          sp.url = null;
        }
      };
    }
    function fake() {
      var say = cleanSpeech(text) || text;
      sp.fake = D.fakeSpeech(say, { rate: o.rate || 1 }); sp.duration = sp.fake.duration;
      sp.time = function () { return (now() - sp.t0) / 1000; };
      sp.done = function (st) { return st > sp.duration + 0.15; };
    }
    h._cancelPendingSpeech();
    if (!h._alive || !h._model || !D || !h._visible || h._paused) { sp.resolve('stopped'); return ctl; }
    if (o.blob) {
      // Decode may finish after another line, a model swap or a hangup.
      var gen = h._gen;
      if (h._speech) h._endSpeech('stopped');
      h._pendingSpeech = sp;
      function play(env) {
        if (h._pendingSpeech !== sp) return;
        h._pendingSpeech = null;
        if (!h._alive || !h._model || !h._visible || h._paused || gen !== h._gen) {
          sp.resolve('stopped'); return;
        }
        if (!env) { fake(); h._startSpeech(sp); return; }
        function muted() {
          if (h._speech !== sp) return;
          if (sp.cleanup) sp.cleanup();
          sp.cleanup = null; sp.env = null; sp.zcr = null;
          sp.mode = ctl.mode = 'fake'; fake(); sp.t0 = now();
          h._emit('speak', { stage: 'muted', mode: 'fake' });
        }
        try {
          var a = document.createElement('audio');
          a.preload = 'auto';
          if (o.volume != null) a.volume = clamp(+o.volume, 0, 1);
          sp.ownAudio = true;
          byElement(a, env);
          sp.url = URL.createObjectURL(o.blob); a.src = sp.url;
          h._startSpeech(sp);
          if (h._speech !== sp) return;
          var pr = a.play();
          if (pr && pr.catch) pr.catch(muted);
        } catch (e) {
          if (h._speech === sp) muted();
          else {
            if (sp.cleanup) sp.cleanup();
            sp.resolve('stopped');
          }
        }
      }
      decodeEnvelope(o.blob).then(play, function () { play(null); });
      return ctl;
    }
    if (o.el && o.env) { byElement(o.el, o.env); h._startSpeech(sp); return ctl; }
    fake(); h._startSpeech(sp);
    return ctl;
  };
  /** 逐幀餵音量（通話用）：speakStart() → 每幀 speakLevel(0～1) → speakEnd()。 */
  HP.speakStart = function (o) {
    var h = this, sp = { text: (o && o.text) || '', mode: 'level', level: 0, levelAt: 0, time: function () { return (now() - sp.t0) / 1000; } };
    if (!h._model) return;
    h._startSpeech(sp);
  };
  HP.speakLevel = function (v) { var sp = this._speech; if (!sp || sp.mode !== 'level') { this.speakStart(); sp = this._speech; if (!sp) return; } sp.level = clamp(+v || 0, 0, 1); sp.levelAt = now(); };
  HP.speakEnd = function () { this._cancelPendingSpeech(); this._endSpeech('played'); };
  /** 桌機可用：直接吃一個 AnalyserNode（iPad 不建議把播放器接進 Web Audio，見 README）。傳 null 拆掉。 */
  HP.attachAnalyser = function (node) {
    var h = this;
    if (!node) { if (h._speech && h._speech.mode === 'analyser') h._endSpeech('played'); return; }
    var buf = new Uint8Array(node.fftSize || 256);
    var sp = { mode: 'analyser', analyser: node, time: function () { return (now() - sp.t0) / 1000; }, readAnalyser: function () { node.getByteTimeDomainData(buf); var s = 0; for (var i = 0; i < buf.length; i++) { var v = (buf[i] - 128) / 128; s += v * v; } return clamp(Math.sqrt(s / buf.length) * 3.2, 0, 1); } };
    if (h._model) h._startSpeech(sp);
  };
  HP.isSpeaking = function () { return !!this._speech; };

  // ───────── 配件（眼鏡）：profile.props ─────────
  // 每個配件有幾種狀態（states：on／off／push／low…，各是一組參數值）。使用者三選一：auto＝跟著情境（預設戴著，
  // 表情、台詞裡的動作、時段可以換）、on＝一直戴著（只會推一推、滑低，不會拿掉）、off＝不戴。
  HP._propState = function (pn, E, tm) {
    var h = this, P = (h.profile.props || {})[pn] || {}, mode = h._propMode[pn] || 'auto', def = P.default || 'on', st;
    if (mode === 'off') return P.offState || 'off';
    var cue = h._propCue[pn]; if (cue && tm > cue.until) cue = h._propCue[pn] = null;
    var em = E.props && own(E.props, pn) ? E.props[pn] : null;
    st = cue ? cue.state : em || (mode === 'auto' ? inHours(P.hours) : null) || def;
    if (!own(P.states || {}, st)) st = def;
    if (mode === 'on' && P.worn && P.worn.indexOf(st) < 0) st = def;
    return st;
  };
  // 一句話裡的動作描寫（（）、()、**）；整句都沒有括號就看整句（視覺小說的旁白行）
  function actionText(text) {
    var t = String(text || ''), m = t.match(/（[^（）\n]{1,120}）|\([^()\n]{1,120}\)|\*[^*\n]{1,120}\*|【[^【】\n]{1,60}】/g);
    return m ? m.join(' ') : t;
  }
  HP._textCue = function (text) {
    var h = this, list = h._tcRe, emos = (h.profile && h.profile.emotions) || {};
    if (!h.profile) return null;
    if (!list) {
      list = h._tcRe = ((h.profile && h.profile.textCues) || []).map(function (c) { try { return own(emos, c.emotion) ? { re: new RegExp(c.re), c: c } : null; } catch (e) { return null; } }).filter(Boolean);
    }
    if (!list.length) return null;
    var t = actionText(text);
    for (var i = 0; i < list.length; i++) if (list[i].re.test(t)) return list[i].c;
    return null;
  };
  HP._scanCues = function (text) {
    var h = this, t = actionText(text), tm = now();
    if (!t || !h._cueRe) return;
    for (var pn in h._cueRe) {
      var list = h._cueRe[pn];
      for (var i = 0; i < list.length; i++) {
        if (!list[i].re.test(t)) continue;
        var c = list[i].c;
        if (c.nudge) h.nudgeProp(pn);
        if (c.state) h._propCue[pn] = { state: c.state, until: tm + (c.ms || 180000) };
        break;
      }
    }
  };
  /** 配件的偏好：setProp('glasses', 'auto'|'on'|'off')；記在這台裝置（o.save === false 不記）。回傳實際用的值。 */
  HP.setProp = function (name, mode, o) {
    var h = this;
    if (!PROP_MODES[mode]) mode = 'auto';
    h._propMode[name] = mode;
    if (mode !== 'auto' && h._propCue) h._propCue[name] = null;
    if (!o || o.save !== false) { var pp = {}; pp[name] = mode; saveLook(h.characterId, { props: pp }); }
    h._lastAct = now(); h._loop();
    return mode;
  };
  /** 這個模型有哪些配件：[{ name, label, mode, state }]（還沒載好時 state 是空字串）。 */
  HP.props = function () {
    var h = this, P = (h.profile && h.profile.props) || {}, emos = (h.profile && h.profile.emotions) || {}, e = h._emo || {}, E = emos[e.name || e.base] || {};
    return Object.keys(P).map(function (pn) { return { name: pn, label: P[pn].label || pn, mode: h._propMode[pn] || 'auto', state: h._model ? h._propState(pn, E, now()) : '' }; });
  };
  /** 推一下眼鏡（profile.props[name].nudge 的參數加一個來回）。 */
  HP.nudgeProp = function (name) {
    var h = this, P = h.profile && h.profile.props && h.profile.props[name];
    if (!P || !P.nudge || !h._nudge) return false;
    h._nudge[name] = { t0: now(), ms: P.nudge.ms || 520, add: P.nudge.add || {} };
    h._lastAct = now(); h._loop();
    return true;
  };

  // ───────── 傾身：profile.lean ─────────
  // lean.head／lean.body＝傾到底時加在頭、身體控制器上的角度；scale＝順便放大一點（靠近鏡頭）；
  // emotions＝哪些表情會靠過來、靠多少（0～1）；touch＝被碰到時；near＝特寫或站近時。inMs／outMs＝靠過去、退回來大約多久。
  HP._leanNear = function () {
    var v = this._view, fr = (this.profile && this.profile.framing) || {}, f = v.framing;
    var face = f === 'face' || (Array.isArray(f) && fr.face && f.join(',') === fr.face.join(','));
    return Math.max(face ? 1 : 0, clamp((v.zoom - 1.15) / 0.45, 0, 1));
  };
  HP._leanStep = function (dt, E, name, k, c, tm) {
    var h = this, LN = h.profile.lean, L = h._lean;
    if (!LN || !L) return 0;
    var tgt = 0, touch = LN.touch != null ? +LN.touch : 0.7;
    if (h._leanOn) {
      var em = E.lean != null ? +E.lean : (LN.emotions && own(LN.emotions, name) ? +LN.emotions[name] : 0);
      tgt = em * (h._emo && h._emo.name ? lerp(0.7, 1, k) : 1);
      if (tm < L.touchUntil) tgt = Math.max(tgt, touch);
      if (c > 0) tgt = Math.max(tgt, touch * c);
      tgt = Math.max(tgt, h._leanNear() * (+LN.near || 0));
      if (L.holdUntil && tm < L.holdUntil) tgt = Math.max(tgt, L.hold);
    }
    if (REDUCED) tgt *= 0.5;
    tgt = clamp(tgt, 0, 1.2);
    var ms = tgt > L.x ? (LN.inMs || 700) : (LN.outMs || 950), w = 6 / Math.max(0.15, ms / 1000), left = Math.min(dt, 120) / 1000;
    while (left > 1e-6) { var s = Math.min(0.016, left); left -= s; L.v += (w * w * (tgt - L.x) - 2 * w * L.v) * s; L.x += L.v * s; }   // 臨界阻尼彈簧
    if (L.x < 0) { L.x = 0; if (L.v < 0) L.v = 0; }
    if (Math.abs(tgt - L.x) > 0.003 || Math.abs(L.v) > 0.003) h._lastAct = Math.max(h._lastAct, tm - 2000);    // 傾身途中維持流暢的幀率（停住之後照常降到待機幀率）
    return L.x;
  };
  /** 傾身開關（記在這台裝置；o.save === false 不記）。 */
  HP.setLean = function (on, o) { var h = this; h._leanOn = !!on; if (!o || o.save !== false) saveLook(h.characterId, { lean: !!on }); h._lastAct = now(); h._loop(); return h._leanOn; };
  HP.leanOn = function () { return !!this._leanOn; };
  /** 手動靠過來：amount 0～1，ms 毫秒後放開（0＝一直到 lean(0)）。傾身關著時不動。 */
  HP.lean = function (amount, ms) { var h = this, L = h._lean; if (!L) return; L.hold = clamp(+amount || 0, 0, 1.2); L.holdUntil = L.hold > 0 ? (ms > 0 ? now() + ms : 1e15) : 0; h._lastAct = now(); h._loop(); };
  HP.leanAmount = function () { return this._lean ? this._lean.x : 0; };
  /** 把模型擺到 _layout 算好的位置；傾身時以下巴為支點放大一點點（靠近鏡頭），臉不會跑出取景框。 */
  HP._place = function () {
    var h = this, m = h._model, lay = h._lay || (h._lay = h._layout()), S = h._leanS || 1;
    if (!m) return;
    var fb = (h.profile.framing && h.profile.framing.face) || null, px = fb ? (fb[0] + fb[2]) / 2 : 0, py = fb ? fb[3] : 0;
    m.scale.set(lay.scale * S); m.position.set(lay.x + px * lay.scale * (1 - S), lay.y + py * lay.scale * (1 - S));
  };

  // ───────── 氣泡與小符號 ─────────
  HP.say = function (text, o) {
    var h = this; o = o || {};
    text = String(text || '').trim();
    if (!text) return;
    h._emit('bubble', { text: text, kind: o.kind || 'say' });
    if (!h._bubbles) return;
    var b = h._bubble;
    b.textContent = text; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    h._bubbleOn = true; h._placeUI(true);
    clearTimeout(h._bubbleT);
    h._bubbleT = setTimeout(function () { b.classList.remove('on'); h._bubbleOn = false; }, o.ms || clamp(1500 + text.length * 170, 1900, 5200));
  };
  HP._showMark = function (ch) {
    var h = this, m = h._mark;
    if (!h._bubbles) return;
    // anger＝生氣的💢：用向量畫（表情符號在每台裝置長得不一樣，有的沒有）
    if (ch === 'anger') m.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.6C7.1 9.6 9.6 7.1 9.6 4M14.4 4c0 3.1 2.5 5.6 5.6 5.6M20 14.4c-3.1 0-5.6 2.5-5.6 5.6M9.6 20c0-3.1-2.5-5.6-5.6-5.6"/></svg>';
    else m.textContent = ch;
    m.classList.toggle('anger', ch === 'anger');
    m.classList.remove('on'); void m.offsetWidth; m.classList.add('on');
    h._markOn = true; h._placeUI(true);
    clearTimeout(h._markT); h._markT = setTimeout(function () { m.classList.remove('on'); h._markOn = false; }, 1500);
  };
  HP._toCss = function (cx, cy) {         // 畫布座標 → 容器裡的 CSS 座標
    var h = this, s = h._size, m = h._model;
    return { x: (cx * m.scale.x + m.x) / s.w * s.cssW, y: (cy * m.scale.y + m.y) / s.h * s.cssH };
  };
  /** 模型畫布上的一點（畫布像素）在容器裡的位置（CSS 像素，沒被外殼縮放前的座標）；模型還沒上場回 null。 */
  HP.pointOf = function (cx, cy) {
    var h = this;
    if (h._model) return h._toCss(cx, cy);
    if (!h.profile || !h._size) return null;
    var s = h._size, lay = h._layout();
    return { x: (cx * lay.scale + lay.x) / s.w * s.cssW, y: (cy * lay.scale + lay.y) / s.h * s.cssH };
  };
  HP._placeUI = function (force) {
    var h = this;
    if (!h._model || !(h._bubbleOn || h._markOn)) return;
    if (!force && (h._uiN = (h._uiN || 0) + 1) % 6) return;
    var box = (h.profile.framing && h.profile.framing.face) || [0, 0, h.profile.canvas.w, h.profile.canvas.h * 0.3], s = h._size;
    var top = h._toCss((box[0] + box[2]) / 2, box[1]), right = h._toCss(box[2], box[1] + (box[3] - box[1]) * 0.42), left = h._toCss(box[0], box[1]);
    if (h._bubbleOn) {
      // 優先放在臉的右上方；放不下換左邊；都放不下就靠右貼齊（寧可蓋到一點頭髮，不要蓋到臉）
      var b = h._bubble, bw = b.offsetWidth || 160, bh = b.offsetHeight || 44, pad = 10, topMin = (h.opts.inset && h.opts.inset.top ? h.opts.inset.top * s.cssH : 0) + 6;
      var x = right.x - 14, y = right.y - bh - 6, side = 'r', tail = 22;
      if (x + bw > s.cssW - pad) {
        var lx = left.x - bw + 14;
        if (lx >= pad) { x = lx; side = 'l'; }
        else { x = s.cssW - pad - bw; y = Math.min(y, top.y - bh * 0.35); tail = clamp(right.x - 20 - x, 18, bw - 34); }
      }
      y = clamp(y, topMin, Math.max(topMin, s.cssH - bh - 8));
      b.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)'; b.setAttribute('data-side', side); b.style.setProperty('--l2d-tail', tail.toFixed(0) + 'px');
    }
    if (h._markOn) { var mk = h._mark; mk.style.transform = 'translate3d(' + (top.x + (right.x - top.x) * 0.55).toFixed(1) + 'px,' + (top.y - 6).toFixed(1) + 'px,0)'; }
  };

  // ───────── 觸碰：命中測試（沒有 HitAreas：看得到的網格由前到後做三角形測試，再對到觸碰區）─────────
  HP._buildHitMap = function () {
    var h = this, raw = h._raw, hit = h.profile.hit || {}, regs = hit.regions || {};
    h._reg = null;
    if (!raw || !raw.drawables || !raw.parts) return;
    var D = raw.drawables, P = raw.parts, ids = Array.prototype.slice.call(P.ids), byPart = {}, byDraw = {}, order = hit.order || Object.keys(regs);
    // 有的模型很多網格沒有放進部件（父部件是 -1）：區域也可以直接列網格 id（drawables）
    order.forEach(function (name) { ((regs[name] || {}).drawables || []).forEach(function (did) { if (!byDraw[did]) byDraw[did] = name; }); });
    order.forEach(function (name) { ((regs[name] || {}).parts || []).forEach(function (pid) { if (!byPart[pid]) byPart[pid] = name; }); });
    var reg = new Array(D.count);
    for (var i = 0; i < D.count; i++) {
      var p = byDraw[D.ids[i]] ? -1 : D.parentPartIndices[i], name = byDraw[D.ids[i]] || 'body', guard = 0;
      while (p >= 0 && guard++ < 64) { var n = byPart[ids[p]]; if (n) { name = n; break; } p = P.parentIndices[p]; }
      reg[i] = name;
    }
    h._reg = reg;
  };
  /** 這個畫面座標點到她的哪裡。回傳觸碰區名稱；空白處回 null。 */
  HP.hitTest = function (clientX, clientY) {
    var h = this, raw = h._raw;
    if (!h._model || !raw) return null;
    var r = h._canvas.getBoundingClientRect(), s = h._size, m = h._model;
    var px = (clientX - r.left) / (r.width || 1) * s.w, py = (clientY - r.top) / (r.height || 1) * s.h;
    var mx = (px - m.x) / m.scale.x, my = (py - m.y) / m.scale.y;
    var ci = raw.canvasinfo, x = (mx - ci.CanvasOriginX) / ci.PixelsPerUnit, y = -(my - ci.CanvasOriginY) / ci.PixelsPerUnit;
    var D = raw.drawables, n = D.count, ord = h._ord || (h._ord = new Int32Array(n)), ro = D.renderOrders, i;
    for (i = 0; i < n; i++) ord[i] = i;
    Array.prototype.sort.call(ord, function (a, b) { return ro[b] - ro[a]; });
    var regs = (h.profile.hit || {}).regions || {};
    for (var q = 0; q < n; q++) {
      i = ord[q];
      if (!(D.dynamicFlags[i] & 1) || D.opacities[i] < 0.3 || (D.constantFlags[i] & 3)) continue;     // 看不到的、太淡的、加色／乘色的疊層不算
      var v = D.vertexPositions[i], idx = D.indices[i];
      if (!v || !idx) continue;
      for (var kx = 0; kx < idx.length; kx += 3) {
        var a = idx[kx] * 2, b = idx[kx + 1] * 2, c = idx[kx + 2] * 2, x1 = v[a], y1 = v[a + 1], x2 = v[b], y2 = v[b + 1], x3 = v[c], y3 = v[c + 1];
        var d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
        if (!d) continue;
        var l1 = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / d, l2 = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / d;
        if (l1 >= 0 && l2 >= 0 && l1 + l2 <= 1) {
          var am = h._alpha && h._alpha[D.textureIndices[i]], uv = D.vertexUvs && D.vertexUvs[i];
          if (am && uv) {      // 這一點在貼圖上是透明的：不算，繼續看後面的網格
            var l3 = 1 - l1 - l2, tu = uv[a] * l1 + uv[b] * l2 + uv[c] * l3, tv = uv[a + 1] * l1 + uv[b + 1] * l2 + uv[c + 1] * l3;
            var ax = Math.min(am.w - 1, Math.max(0, Math.floor(tu * am.w))), ay = Math.min(am.h - 1, Math.max(0, Math.floor((1 - tv) * am.h)));
            if (am.a[ay * am.w + ax] < 48) break;
          }
          var name = h._reg ? h._reg[i] : 'body', cfg = regs[name];
          if (cfg && cfg.when && !(h._cur[cfg.when.param] >= (cfg.when.min || 0.5))) name = 'head';     // 例：飯盆沒戴著就不算
          // 很細的區域（呆毛）放寬：點在它的外框裡、而且命中的是指定的鄰近區域，就算它
          for (var bn in regs) {
            var bx = regs[bn].box;
            if (!bx || bn === name || (bx.from || []).indexOf(name) < 0) continue;
            if (regs[bn].when && !(h._cur[regs[bn].when.param] >= (regs[bn].when.min || 0.5))) continue;     // 沒戴著的眼鏡不放寬
            var x0 = 1e9, y0 = 1e9, x1b = -1e9, y1b = -1e9, mg = (bx.margin || 0) / ci.PixelsPerUnit;
            for (var di = 0; di < n; di++) { if (h._reg[di] !== bn || !(D.dynamicFlags[di] & 1)) continue; var vv = D.vertexPositions[di]; for (var vi = 0; vi < vv.length; vi += 2) { if (vv[vi] < x0) x0 = vv[vi]; if (vv[vi] > x1b) x1b = vv[vi]; if (vv[vi + 1] < y0) y0 = vv[vi + 1]; if (vv[vi + 1] > y1b) y1b = vv[vi + 1]; } }
            if (bx.top) y0 = y1b - (y1b - y0) * bx.top;      // 只取外框上面那一段（呆毛有一撮垂到瀏海）
            if (x >= x0 - mg && x <= x1b + mg && y >= y0 - mg && y <= y1b + mg) { name = bn; break; }
          }
          return name;
        }
      }
    }
    return null;
  };
  HP._lookAtClient = function (cx, cy) {
    var h = this;
    if (!h._model) return;
    var box = (h.profile.framing && h.profile.framing.face) || [0, 0, 1, 1], r = h._canvas.getBoundingClientRect(), s = h._size;
    var f = h._toCss((box[0] + box[2]) / 2, (box[1] + box[3]) / 2), k = r.width / (s.cssW || 1);
    var dx = (cx - r.left) / k - f.x, dy = (cy - r.top) / k - f.y, span = Math.max(60, s.cssW * 0.42);
    h._look = { x: clamp(dx / span, -1, 1), y: clamp(-dy / span, -1, 1) };
  };
  /** 讓她看著畫面上的某一點（視線與頭跟過去）；傳 null 恢復自己游移。 */
  HP.lookAt = function (clientX, clientY) { if (clientX == null) this._look = null; else this._lookAtClient(clientX, clientY); this._lastAct = now(); };

  HP._bindPointer = function () {
    var h = this, cv = h._canvas;
    function down(e) {
      if (!h._interactive || h.state !== 'ready' || (e.button > 0)) return;
      if (h._ptr) return;                                     // 只認第一根手指
      var region = h.hitTest(e.clientX, e.clientY), st = h._sticky, tn = now();
      // 擊掌、碰尾巴之後手和尾巴會移開：兩秒半內在同一個地方再點，還是算那裡
      if (st && tn - st.at < 2500 && (!region || !((h.profile.touch || {})[region] || {}).tap) && Math.abs(e.clientX - st.x) < 48 && Math.abs(e.clientY - st.y) < 48) region = st.region;
      if (!region) return;
      var tc = (h.profile.touch || {})[region];
      h._ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: now(), path: 0, region: region, cur: region, over: !!(tc && tc.pet), overAt: now(), lastHit: now(), moveAt: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      h._lookAtClient(e.clientX, e.clientY);
      h._lastAct = now(); h._loop();
    }
    function move(e) {
      var p = h._ptr;
      if (!p || e.pointerId !== p.id) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y, d = Math.sqrt(dx * dx + dy * dy), tm = now();
      p.path += d; p.x = e.clientX; p.y = e.clientY; if (d > 0.5) p.moveAt = tm;
      h._lookAtClient(e.clientX, e.clientY);
      h._lastAct = tm;
      var touch = h.profile.touch || {};
      if (tm - p.lastHit > 90) { p.lastHit = tm; p.cur = h.hitTest(e.clientX, e.clientY); var rc = touch[p.cur]; p.over = !!(rc && rc.pet); if (p.over) p.overAt = tm; }
      var cfg = touch[p.cur];
      if (!h._pet.on && p.path > 16 && p.over && cfg && cfg.pet && (touch.pet || {})[cfg.pet]) h._petStart(p.cur, (touch.pet || {})[cfg.pet]);
    }
    function up(e) {
      var p = h._ptr;
      if (!p || e.pointerId !== p.id) return;
      h._ptr = null; h._look = null;
      try { cv.releasePointerCapture(e.pointerId); } catch (x) { /* 略過 */ }
      if (h._pet.on) { h._petEnd(p.over); return; }
      if (e.type === 'pointercancel') return;
      if (p.path < 14 && now() - p.t0 < 600) h._tap(p.region, e.clientX, e.clientY);
    }
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };
  HP._bag = function (key, lines) { return this._bags[key] || (this._bags[key] = new Bag(lines)); };
  HP._tap = function (region, cx, cy) {
    var h = this, touch = h.profile.touch || {}, cfg = touch[region], tm = now();
    var generic = !cfg || !cfg.tap, tap = generic ? (touch.generic || {}) : cfg.tap;
    if (generic) { if (tm - (h._genAt || 0) < (tap.cooldown || 2500)) { h._emit('touch', { region: region, kind: 'tap', generic: true, quiet: true, x: cx, y: cy }); return; } h._genAt = tm; }
    var quick = tm - (h._tapAt || 0) < 700 && h._tapRegion === region;
    h._tapAt = tm; h._tapRegion = region;
    if (tap.emotion) h.setEmotion(tap.emotion, { hold: tap.hold || 2000, source: 'touch', replay: true });
    if (tap.tailKick) h._kicks.tail = { t0: tm, v: tap.tailKick };
    if (tap.earKick) h._kicks.ear = { t0: tm, v: tap.earKick };
    if (tap.ahogeKick) h._kicks.ahoge = { t0: tm, v: tap.ahogeKick };
    if (tap.ears != null) h._earHold = { v: tap.ears, until: tm + (tap.hold || 1500) };
    if (tap.hand) { h._hand.hold = tap.hand; h._hand.holdUntil = tm + (tap.hold || 1700) + 400; }
    (tap.nudge || []).forEach(function (pn) { h.nudgeProp(pn); });
    if (!generic && h.profile.lean && tap.lean !== false && h._lean) h._lean.touchUntil = tm + (h.profile.lean.touchMs || 2400);
    var line = '';
    if (!quick && tap.lines && tap.lines.length) { line = h._bag('tap:' + (generic ? 'generic' : region), tap.lines).next(); h.say(line); }
    if (!generic && cfg.context && cfg.context.tap) pushTouchContext(h.characterId, cfg.context.tap);
    if (!generic && (tap.hand || tap.tailKick)) h._sticky = { region: region, at: tm, x: cx, y: cy }; else h._sticky = null;
    h._emit('touch', { region: region, kind: 'tap', generic: generic, label: generic ? '' : (cfg.label || region), line: line, x: cx, y: cy });
  };
  HP._petStart = function (region, cfg) {
    var h = this, pet = h._pet;
    pet.on = true; pet.ms = 0; pet.stage = ''; pet.cfg = cfg; pet.region = region; pet.lastSay = 0; pet.said = {}; pet.t0 = now(); pet.tick = 0;
    h._ptr.over = true;
    h._emit('touch', { region: region, kind: 'pet', stage: 'begin' });
  };
  HP._petTick = function (dt, tm) {
    var h = this, pet = h._pet, cfg = pet.cfg, p = h._ptr;
    if (!p) return;
    // 手滑離頭（到身體、衣服上）超過 0.4 秒：這次摸頭安靜結束——不說收尾、不給開心，表情回到底色
    if (!p.over && tm - p.overAt > 400) { h._petCancel(); return; }
    var stroking = p.over && tm - p.moveAt < 320;      // 手在頭上、而且真的在動才算在摸
    var real = Math.min(250, tm - (pet.tick || tm)); pet.tick = tm;   // 用真正經過的時間（幀率低的裝置也一樣快進入狀態）
    if (stroking) pet.ms += real;
    var stage = pet.ms >= (cfg.longMs || 9000) ? 'long' : pet.ms >= (cfg.enjoyMs || 1300) ? 'enjoy' : pet.ms >= (cfg.startMs || 350) ? 'start' : '';
    if (stage !== pet.stage) {
      pet.stage = stage;
      if (stage) {
        h._emit('touch', { region: pet.region, kind: 'pet', stage: stage, ms: pet.ms });
        var lines = cfg[stage];
        if (lines && lines.length && !pet.said[stage]) { pet.said[stage] = 1; pet.lastSay = tm; h.say(h._bag('pet:' + stage, lines).next()); }
        if (stage === 'enjoy') { var tc = (h.profile.touch || {})[pet.region]; if (tc && tc.context && tc.context.pet) pushTouchContext(h.characterId, tc.context.pet); }
      }
    } else if ((stage === 'enjoy' || stage === 'long') && stroking && tm - pet.lastSay > (cfg.sayEveryMs || 3600) * (stage === 'long' ? 1.6 : 1)) {
      pet.lastSay = tm; h.say(h._bag('pet:enjoy', cfg.enjoy || []).next());
    }
  };
  HP._petCancel = function () {
    var h = this, pet = h._pet;
    if (!pet.on) return;
    pet.on = false; pet.stage = '';
    h._emit('touch', { region: pet.region, kind: 'pet', stage: 'cancel', ms: pet.ms });
  };
  /** onHead：放手的那一刻手還在頭上，才有收尾的話與開心的餘韻。 */
  HP._petEnd = function (onHead) {
    var h = this, pet = h._pet, cfg = pet.cfg, was = pet.stage, tm = now();
    pet.on = false;
    h._emit('touch', { region: pet.region, kind: 'pet', stage: 'end', ms: pet.ms, reached: was, onHead: onHead !== false });
    if (onHead !== false && (was === 'enjoy' || was === 'long')) {
      // 餘韻：舒服的樣子慢慢退（comfort 自己會降），接一句收尾
      h.setEmotion('happy', { hold: 2600, intensity: 0.8, source: 'touch' });
      if (cfg.end && cfg.end.length && tm - pet.lastSay > 900) setTimeout(function () { if (h._alive && !h._pet.on) h.say(h._bag('pet:end', cfg.end).next()); }, 520);
    }
    pet.stage = '';
  };

  // ───────── 外觀、畫質、生命週期 ─────────
  HP.resize = function () {
    var h = this;
    if (h.profile) { h._measure(); h._placePoster(); }
    if (!h._model || !h._renderer) return;
    var s = h._size;
    if (h._renderer.width !== s.w || h._renderer.height !== s.h) h._renderer.resize(s.w, s.h);
    h._lay = h._layout(); h._place();
    h._lastAct = now(); h._loop();
  };
  /** 取景：'full'｜'half'｜'face'，或 [左,上,右,下]（畫布像素）；第二個參數可以帶位移與縮放 { x, y, zoom }（x、y 是畫面寬高的比例）。 */
  HP.setFraming = function (f, view) {
    var h = this;
    if (f) h._view.framing = f;
    if (view) { if (view.x != null) h._view.x = clamp(+view.x || 0, -1, 1); if (view.y != null) h._view.y = clamp(+view.y || 0, -1, 1); if (view.zoom != null) h._view.zoom = clamp(+view.zoom || 1, 0.5, 3); }
    h.resize();
    if (h._model && (h.opts.quality || 'auto') === 'auto') { var want = h._pickTier('auto'); if (want !== h.quality) h.setQuality('auto'); }
    h._emit('view', h.view());
  };
  HP.view = function () { var v = this._view; return { framing: v.framing, x: v.x, y: v.y, zoom: v.zoom }; };
  /** 換貼圖等級：'auto'｜'lite'｜'std'｜'hi'。只換貼圖，不重建模型。 */
  HP.setQuality = function (q) {
    var h = this;
    h.opts.quality = q;
    if (!h._model) return Promise.resolve(h.quality);
    var tier = h._pickTier(q);
    if (h._swap && h._swap.tier === tier && h._swap.model === h._model) return h._swapping;
    h._cancelSwap();
    if (tier === h.quality) { h._emit('quality', { quality: tier, setting: q }); return Promise.resolve(tier); }
    var swap = h._swap = { model: h._model, gen: h._gen, tier: tier, controller: new AbortController() };
    function current() { return h._alive && h._swap === swap && h._gen === swap.gen && h._model === swap.model; }
    var paths = h.profile.textures.tiers[tier].files;
    h._swapping = Promise.all(paths.map(function (p) {
      var file = fileEntry(h.profile, p) || {};
      return fetchFile(verURL(h.stage, h.profile, p), h.stage.base, function () {},
        swap.controller.signal, file.bytes, file.sha256);
    })).then(function (rs) {
      if (!current()) return h.quality;
      return Lib.swapTextures(swap.model, rs.map(function (r) { return r.blob; }), current).then(function (applied) {
        if (!applied || !current()) return h.quality;
        h.quality = tier;
        h._emit('quality', { quality: tier, setting: h.opts.quality });
        h._loop();
        return tier;
      });
    }).catch(function (e) {
      if (!current()) return h.quality;
      swap.controller.abort();
      // 換不成（多半是離線、那一級還沒下載過）：留在原本的等級，告訴呼叫端為什麼
      console.warn('[YWLive2D] setQuality', e);
      var why = (e && e.reason) || ((typeof navigator !== 'undefined' && navigator.onLine === false) || /fetch|network|load failed/i.test(String(e && e.message)) ? 'offline' : 'load');
      h._emit('quality', { quality: h.quality, setting: q, failed: tier, reason: why });
      return h.quality;
    }).finally(function () {
      if (h._swap === swap) h._swap = h._swapping = null;
    });
    return h._swapping;
  };
  HP._cancelSwap = function () {
    var swap = this._swap;
    this._swap = this._swapping = null;
    if (swap) swap.controller.abort();
  };
  HP.setInteractive = function (on) { this._interactive = !!on; this.el.classList.toggle('l2d-inert', !on); };
  HP.setBubbles = function (on) { this._bubbles = !!on; if (!on) { this._bubble.classList.remove('on'); this._mark.classList.remove('on'); } };
  /** false＝停止更新、畫面留在最後一格（群聊裡退到後面的角色）；true 恢復。 */
  HP.setActive = function (on) { this._active = !!on; if (on) { this._last = now(); this._loop(); } };
  HP._suspend = function () {
    var h = this;
    if (!h._alive || h._released) return;
    h._gen++;
    h._released = true;
    h._cancelConsent();
    h._teardown();
    h._veil.innerHTML = '';
    h._prog = null;
    h.el.classList.remove('l2d-live');
    h._setState('paused', 'released');
  };
  HP.pause = function () {
    var h = this;
    if (!h._alive || h._paused) return;
    h._paused = true;
    h._cancelPendingSpeech();
    if (h._speech && h._speech.mode === 'level') h._endSpeech('stopped');
    if (h._raf) { cancelAnimationFrame(h._raf); h._raf = 0; }
    if (h.state === 'loading') h._suspend();
    else if (h.state === 'ready') h._setState('paused');
  };
  HP.resume = function () {
    var h = this;
    if (!h._alive) return;
    h._paused = false;
    if (h._released) {
      if (h._visible) h._boot();
      return;
    }
    if (h.state === 'paused' && h._model) h._setState('ready');
    h._last = now(); h._loop();
  };
  HP._bindLifecycle = function () {
    var h = this, doc = document;
    h._parked = doc.documentElement.classList.contains('wos-parked');
    h._covered = doc.documentElement.classList.contains('wos-covered');
    h._onVis = function () {
      if (!h._alive) return;
      var away = doc.hidden || h._parked || h._pageCached;
      h._visible = !(away || h._covered);
      clearTimeout(h._releaseT);
      if (!h._visible) {
        clearTimeout(h._rsT);
        if (h._raf) { cancelAnimationFrame(h._raf); h._raf = 0; }
        h._cancelPendingSpeech();
        if (h._speech) h._endSpeech('stopped');
        // A covered model can be displayed again without rebuilding it.
        // Pending loads and cached pages have no reason to allocate a GPU.
        if (h.state === 'loading' || (h._pageCached && (h._model || h.state === 'consent'))) h._suspend();
        else if (away) h._armRelease();
      } else if (h._released && !h._paused) h._boot();
      else if (h._model) {
        h._last = now(); h._acc = 0;
        h.resize(); h._loop();
      }
    };
    h._onPark = function () { h._parked = true; h._onVis(); };
    h._onUnpark = function () { h._parked = false; h._onVis(); };
    h._onCover = function () { h._covered = true; h._onVis(); };
    h._onUncover = function () { h._covered = false; h._onVis(); };
    h._onResize = function () {
      if (!h._alive || !h._visible) return;
      clearTimeout(h._rsT);
      h._rsT = setTimeout(function () { if (h._alive && h._visible) h.resize(); }, 80);
    };
    h._onDiscard = function () { h.destroy(); };
    h._onHide = function (ev) {
      if (!ev.persisted) { h.destroy(); return; }
      h._pageCached = true;
      h._onVis();
    };
    h._onShow = function (ev) {
      if (!ev.persisted || !h._pageCached) return;
      h._pageCached = false;
      h._onVis();
    };
    doc.addEventListener('visibilitychange', h._onVis);
    doc.addEventListener('wos:hidden', h._onPark); doc.addEventListener('wos:shown', h._onUnpark);
    doc.addEventListener('wos:covered', h._onCover); doc.addEventListener('wos:uncovered', h._onUncover);
    doc.addEventListener('yw:owner-leaving', h._onDiscard);
    root.addEventListener('wos:discard', h._onDiscard);
    root.addEventListener('resize', h._onResize);
    root.addEventListener('pagehide', h._onHide);
    root.addEventListener('pageshow', h._onShow);
    h._onVis();
    if (root.ResizeObserver) { h._ro = new ResizeObserver(h._onResize); h._ro.observe(h.el); }
  };
  /** 離開太久：把顯示記憶體還給系統，回來時再從快取叫回來 */
  HP._armRelease = function () {
    var h = this, ms = h.opts.releaseAfterMs == null ? 45000 : h.opts.releaseAfterMs;
    clearTimeout(h._releaseT);
    if (!(ms > 0) || !h._model) return;
    h._releaseT = setTimeout(function () {
      if (!h._visible && h._alive && h._model && (document.hidden || h._parked)) h._suspend();
    }, ms);
  };
  HP._teardown = function () {
    var h = this;
    clearTimeout(h._alphaTimer); clearTimeout(h._revokeTimer);
    clearTimeout(h._bubbleT); clearTimeout(h._markT);
    h._texBlobs = null;
    h._root = null;
    clearTimeout(h._releaseT);
    if (h._raf) { cancelAnimationFrame(h._raf); h._raf = 0; }
    if (h._abort) { try { h._abort.abort(); } catch (e) { /* 略過 */ } h._abort = null; }
    h._cancelPendingSpeech();
    if (h._speech) h._endSpeech('stopped');
    clearTimeout(h._mouthTimer);
    h._cancelSwap();
    h._ptr = null; if (h._pet) h._pet.on = false;
    var model = h._model, r = h._renderer, cv = h._canvas;
    h._model = null; h._renderer = null; h._canvas = null; h._core = null; h._raw = null; h._reg = null; h._ord = null; h._alpha = null;
    if (model) { try { model.destroy({ children: true, texture: true, baseTexture: true }); } catch (e) { /* 略過 */ } }
    if (r) {
      var gl = r.gl;
      // 已經被系統收走的 context：PixiJS 的 destroy 會再 loseContext 一次（主控台跳 INVALID_OPERATION），先拿掉
      try { if (gl && gl.isContextLost() && r.context && r.context.extensions) r.context.extensions.loseContext = null; } catch (e) { /* 略過 */ }
      try { r.destroy(false); } catch (e) { /* 略過 */ }
      try { var x = gl && !gl.isContextLost() && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { /* 略過 */ }
    }
    if (cv) { try { cv.width = cv.height = 1; cv.remove(); } catch (e) { /* 略過 */ } }
    if (h._urls) { for (var k in h._urls) { try { URL.revokeObjectURL(h._urls[k]); } catch (e) { /* 略過 */ } } h._urls = null; }
    if (h._bubble) { h._bubble.classList.remove('on'); h._mark.classList.remove('on'); }
  };
  HP.stats = function () {
    var h = this, p = h._perf || {}, tiers = h.profile && h.profile.textures.tiers, s = h._size || {};
    return {
      state: h.state, quality: h.quality, fps: p.fps || 0, frameMs: +(p.frame || 0).toFixed(2), updateMs: +(p.upd || 0).toFixed(2), fpsCap: p.cap || 0, targetFps: h._model ? h._targetFps() : 0,
      canvas: [s.w || 0, s.h || 0], textureBytes: tiers && h.quality ? tiers[h.quality].gpuBytes : 0, drawables: h._raw ? h._raw.drawables.count : 0,
      coreVersion: Lib.coreVersion(), download: h._dl || null, timing: h._timing || null, emotion: h.emotion(), speaking: !!h._speech
    };
  };
  /** 釋放模型、貼圖、WebGL、事件；容器清乾淨。 */
  HP.destroy = function () {
    var h = this;
    if (!h._alive) return;
    h._alive = false; h._gen++;
    h._cancelConsent();
    clearTimeout(h._releaseT); clearTimeout(h._bubbleT); clearTimeout(h._markT); clearTimeout(h._rsT);
    h._teardown();
    document.removeEventListener('visibilitychange', h._onVis);
    document.removeEventListener('wos:hidden', h._onPark); document.removeEventListener('wos:shown', h._onUnpark);
    document.removeEventListener('wos:covered', h._onCover); document.removeEventListener('wos:uncovered', h._onUncover);
    document.removeEventListener('yw:owner-leaving', h._onDiscard);
    root.removeEventListener('wos:discard', h._onDiscard);
    root.removeEventListener('resize', h._onResize); root.removeEventListener('pagehide', h._onHide);
    root.removeEventListener('pageshow', h._onShow);
    h._poster.onload = h._poster.onerror = null;
    if (h._posterURL) { try { URL.revokeObjectURL(h._posterURL); } catch (e) { /* 略過 */ } }
    if (h._ro) { try { h._ro.disconnect(); } catch (e) { /* 略過 */ } }
    [h._poster, h._wrap, h._ui, h._veil].forEach(function (n) { try { n.remove(); } catch (e) { /* 略過 */ } });
    Array.prototype.forEach.call(h.el.querySelectorAll('.l2d-sheet'), function (n) { n.remove(); });
    h.el.classList.remove('l2d-host', 'l2d-live', 'l2d-speaking', 'l2d-inert');
    h.el.removeAttribute('data-l2d-state'); h.el.removeAttribute('data-l2d-reason');
    var i = instances.indexOf(h); if (i >= 0) instances.splice(i, 1);
    h.state = 'destroyed'; h._emit('state', { state: 'destroyed' });
    h._settle();
    h._ev = {};
  };

  // ════════════════════════ 對外 ════════════════════════
  function supported() { return probeGL().webgl; }      // 只探測一次（見 probeGL）
  var api = {
    version: VERSION,
    /** 有 WebGL（不保證裝置撐得住） */
    supported: supported,
    /** Live2D 核心的同意：given()、ask(hostEl, { name, bytes })、grant()、revoke()、terms、coreUrl */
    consent: consent,
    /** stage 是 Live2D、裝置支援、使用者同意過 */
    canUse: function (stage) { return !!normStage(stage) && supported() && consent.given(); },
    isLive2D: function (stage) { return !!normStage(stage); },
    poster: function (stage) { var s = normStage(stage); return s ? s.poster : ''; },
    /** 模型的設定檔（拷貝：改了不影響引擎；引擎用的那一份是凍結的） */
    profile: function (stage) { var s = normStage(stage); return s ? loadProfile(s).then(clone) : Promise.reject(new Error('not live2d')); },
    /** 只把模型檔案下載進快取（不建模型、不需要 Core）。onProgress({ loaded, total, file }) */
    preload: async function (stage, o) {
      var s = normStage(stage); o = o || {};
      if (!s) throw new Error('not live2d');
      ensureActive(o.signal);
      var job = { group: s.base, controller: new AbortController() };
      function stop() { job.controller.abort(); }
      var signal = job.controller.signal;
      preloads.add(job);
      if (o.signal) o.signal.addEventListener('abort', stop, { once: true });
      try {
        var p = await loadProfile(s, signal);
        ensureActive(signal);
        var q = o.quality && p.textures.tiers[o.quality] ? o.quality : (p.textures.default || 'std');
        var result = await fetchAll(s, p, q, o.onProgress, signal);
        var ready = result.saved && await Store.present(s.profile);
        ensureActive(signal);
        if (!ready) throw L2DError('cache', '模型未能完整儲存，請檢查可用空間再試。');
      } finally {
        preloads.delete(job);
        if (o.signal) o.signal.removeEventListener('abort', stop);
      }
    },
    cache: {
      /** 省略 stage 時查全部。錯誤的選取範圍不可降級成全部。 */
      usage: async function (stage) {
        var s = normStage(stage);
        if (stage !== undefined && !s) throw new TypeError('無法辨識角色模型');
        return Store.usage(s ? s.base : undefined);
      },
      // A status query is read-only. One complete texture tier suffices.
      // Scan real keys, including when the size index needs rebuilding.
      has: async function (stage) {
        var s = normStage(stage);
        if (!s) return false;
        try {
          var text = await profileText(s.profile);
          if (!text) return false;
          var profile = parseProfile(text);
          if (!profile.moc) return false;
          var files = new Map();
          (await Store.scan(s.base)).forEach(function (f) { files.set(f.url, f.bytes); });
          return files.has(s.profile) && Object.keys(profile.textures.tiers).some(function (tier) {
            return planFiles(profile, tier).every(function (file) {
              var url = verURL(s, profile, file.path);
              var size = files.get(url);
              if (size == null) size = files.get(new URL(url).href);
              return size > 0 && (!file.bytes || size === file.bytes);
            });
          });
        } catch (_) { return false; }
      },
      clear: async function (stage) {
        var s = normStage(stage);
        if (stage !== undefined && !s) throw new TypeError('無法辨識角色模型');
        abortFiles(s && s.base);
        forgetProfiles(s && s.profile);
        return Store.clear(s ? s.base : undefined);
      }
    },
    /** 把她掛進 el。立刻回傳把手（h.ready 是 Promise；狀態看 onState 或 h.on('state')）。 */
    mount: function (hostEl, opts) {
      if (!hostEl) throw new Error('YWLive2D.mount：需要一個容器元素');
      return new Handle(hostEl, opts || {});
    },
    emotionFromText: function (text, opts) { return root.YWL2DEmotion ? root.YWL2DEmotion.emotionFromText(text, opts) : { emotion: null, intensity: 0, cues: [], scores: {} }; },
    emotions: ['neutral', 'happy', 'smug', 'confused', 'think', 'slack', 'shy', 'angry', 'sleepy', 'eat', 'overload', 'bug', 'done', 'sad', 'surprised'],
    /** 音檔 → { env, zcr, duration, frameSec }（給 handle.speak({ el, env }) 用） */
    decodeEnvelope: decodeEnvelope,
    /** 取走「使用者剛剛摸了她哪裡」的那一句（給聊天／視覺小說送訊息前接上）；{ peek:true } 只看不取 */
    takeTouchContext: takeTouchContext,
    /** 這台裝置記的「怎麼呈現這位角色」：look(characterId) 讀；look(characterId, { props:{ glasses:'off' }, lean:false }) 寫（下次掛上去就照這個） */
    look: function (characterId, patch) { if (patch) saveLook(characterId, patch); return clone((lsJSON(LOOK_KEY) || {})[characterId] || {}); },
    instances: function () { return instances.slice(); },
    /** 先把不需要同意的腳本載好（PixiJS、驅動、情緒函式），第一次掛上去會快一點 */
    warm: loadDeps,
    _store: Store
  };
  root.YWLive2D = api;
  // 情緒函式很小，先載進來（handle.react、api.emotionFromText 一開始就能用）
  if (!root.YWL2DEmotion) loadScript(OS + 'l2d-emotion.js').catch(function () { /* 略過 */ });
})(typeof window !== 'undefined' ? window : this);
