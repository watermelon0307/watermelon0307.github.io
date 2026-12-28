/* 餘溫 WARMTH · 家裡的錄音室（翻唱最佳品質）—— window.YWPCStudio

   她的 Windows＋NVIDIA 電腦上有「餘溫錄音室」（tools/pc-studio），但電腦很少開、iPhone 也不裝 Tailscale，
   所以 iPhone 不直接連電腦，而是用她自己 Supabase 專案裡的「雲端信箱」（supabase/functions/studio）：
     選一首歌 → 選角色（參考音：用 TA 的 ElevenLabs 聲音念一段，存在這台裝置重用）→ 移調（依 TA 的性別建議）
     → 勾「只供個人聆聽」→ 放進信箱（先試聽 30 秒，再整首）→ 電腦開機時自己拿去做、放回來
     → 下次打開就看得到 → 播放 → 存在這台裝置（IndexedDB，不能分享、不能下載）→ 信箱裡的檔案同時刪掉
   電腦很少開：畫面老實說「電腦上次開機是什麼時候」「電腦開機後才會開始做」。雲端翻唱（iPhone 上直接用 ElevenLabs）
   還沒做好：接上 setCloudFallback 之前，只老實給一個「去試唱實驗」（那裡聽得到 TA 換聲的效果，但不是她選的這首歌）。

   規矩
   ・信箱只有她的帳號讀得到：每個請求帶餘溫的登入憑證（YowenID.accessToken）；沒登入就老實說要先登入。
   ・檔案用信箱發的簽名網址直接傳到她的私人 Storage（XMLHttpRequest，拿得到真的上傳進度）；其他時候不畫假的進度條。
   ・聽結果用 <audio>（靜音鍵不會把它消音），不用 Web Audio；播放鍵一定是她按的（iPhone 的手勢規則）。
   ・做好的歌標 private：沒有下載連結、不呼叫 navigator.share、<audio> 不顯示原生控制列。
   ・存好以後立刻請信箱刪掉那個工作（連同檔案）；沒存的，信箱 7 天後也會自己刪。

   介面
     YWPCStudio.open({ characterId })   打開「家裡的錄音室」
     YWPCStudio.close()
     YWPCStudio.status()                → Promise<{ ok, reason?, pc: { seen, online, lastSeen, name }, waiting, running, done }>（不開畫面；給唱歌卡片判斷）
     YWPCStudio.setCloudFallback(fn)    雲端翻唱做好後接這裡：畫面才會出現「改用雲端」（沒設就只有「去試唱實驗」）
     YWPCStudio.covers()                → Promise<[{ id, title, characterName, seconds, size, createdAt, mode }]>（不含音檔）
   事件（document）：yw-pcstudio-cloud（cancelable；detail.reason）——按「改用雲端／去試唱實驗」時先發，有人 preventDefault 就不開試唱實驗。
   入口：我的 → 通知與聲音 → 聲音與通話 → 最下面「家裡的錄音室」；試唱實驗的頂列；或網址 ?pcstudio、#pcstudio（外殼準備好就打開）。
   關掉再打開（例如去試唱實驗再回來），剛剛選的歌和設定還在（只在這次開著的頁面裡，不存檔）。 */
(function () {
  'use strict';
  if (window.YWPCStudio) return;

  var VERSION = '2.0.0';
  var DBN = 'warmth-pcstudio';
  var skew = 0;   // 信箱的時鐘 − 這台裝置的時鐘（手機時間不準也不會說錯「上次開機」）
  function nowS() { return Date.now() + skew; }
  function ago(ms) {
    if (!ms) return '';
    var s = Math.max(0, (nowS() - ms) / 1000);
    if (s < 90) return '剛剛';
    if (s < 3600) return Math.round(s / 60) + ' 分鐘前';
    if (s < 86400) return Math.round(s / 3600) + ' 小時前';
    var d = Math.round(s / 86400);
    return d === 1 ? '昨天' : d < 30 ? d + ' 天前' : new Date(ms).toLocaleDateString('zh-TW', { month: 'long', day: 'numeric' });
  }
  function semiLabel(v) {
    if (v === 'auto') return '讓電腦決定';
    v = +v || 0;
    if (!v) return '原調';
    var a = Math.abs(v);
    return a === 12 ? (v < 0 ? '降一個八度' : '升一個八度') : (v < 0 ? '降 ' : '升 ') + a + ' 個半音';
  }
  function suggest(charG, origG) {
    if (origG === 'auto' || !origG) return { v: 'auto', why: '電腦會比較原唱和 TA 的音高，自己決定要不要移八度。' };
    if (charG === '?') return { v: 'auto', why: '不知道 TA 是男生還是女生，讓電腦聽聽看。' };
    if (charG === 'm' && origG === 'f') return { v: -12, why: 'TA 是男生、原唱是女生：低一個八度唱，伴奏不動。' };
    if (charG === 'f' && origG === 'm') return { v: 12, why: 'TA 是女生、原唱是男生：高一個八度唱，伴奏不動。' };
    return { v: 0, why: '跟原唱同一個音域，照原調唱。' };
  }

  // ---------------------------------------------------------------- IndexedDB（參考音、做好的歌）
  var dbp = null;
  function db() {
    if (!current()) return Promise.reject(new Error('owner_changed'));
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r;
      try { r = indexedDB.open(DBN, 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('refs')) d.createObjectStore('refs', { keyPath: 'charId' });
        if (!d.objectStoreNames.contains('covers')) d.createObjectStore('covers', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      if (!current()) throw new Error('owner_changed');
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), s = t.objectStore(store), out;
        try { out = fn(s); } catch (e) { rej(e); return; }
        t.oncomplete = function () {
          if (!current()) { rej(new Error('owner_changed')); return; }
          res(out && 'result' in out ? out.result : out);
        };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error || new Error('abort')); };
      });
    });
  }
  function dbGet(store, key) { return tx(store, 'readonly', function (s) { return s.get(key); }); }
  function dbPut(store, v) { return tx(store, 'readwrite', function (s) { return s.put(v); }); }
  function dbDel(store, key) { return tx(store, 'readwrite', function (s) { return s.delete(key); }); }
  function dbAll(store) { return tx(store, 'readonly', function (s) { return s.getAll(); }); }

  // ---------------------------------------------------------------- 雲端信箱（她自己的 Supabase：Edge Function「studio」）
  function authCfg() { var c = null; try { c = window.YOWEN_AUTH_CONFIG; } catch (e) { c = null; } return c || null; }
  function boxCfg() {
    var t = window.__wt || {};
    if (t.studioBase) return { url: String(t.studioBase).replace(/\/+$/, ''), key: t.studioKey || 'test-key' };   // 測試用
    var a = authCfg();
    return a && a.supabaseUrl ? { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/studio', key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') } : null;
  }
  function storedToken() {
    try {
      var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null');
      var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token));
      return t ? String(t) : '';
    } catch (e) { return ''; }
  }
  function token() {
    var t = window.__wt;
    if (t && 'studioToken' in t) return Promise.resolve(String(t.studioToken || ''));   // 測試用
    try {
      var Y = window.YowenID;   // 外殼的登入元件會在快過期時換新的
      if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (x) { return x || storedToken(); }, storedToken);
    } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }
  function apiErr(kind, extra) { var e = new Error(kind); e.kind = kind; if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; }); return e; }
  /** 打信箱：回 { status, j }；失敗丟 kind＝nologin｜missing｜setup｜offline｜rate｜server（帶 msg、code） */
  function box(path, opt) {
    if (!current()) return Promise.reject(apiErr('nologin'));
    if (path !== '/status' || (opt?.method && opt.method !== 'GET')) return request(path, opt);
    if (!statusRequest) {
      const pendingRead = request(path, opt).finally(() => {
        if (statusRequest === pendingRead) statusRequest = null;
      });
      statusRequest = pendingRead;
    }
    return statusRequest;
  }
  function request(path, opt) {
    opt = opt || {};
    var c = boxCfg();
    if (!c) return Promise.reject(apiErr('missing'));
    return token().then(function (t) {
      if (!current() || !t) throw apiErr('nologin');
      var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, opt.timeout || 15000);
      if (!opt.method || opt.method === 'GET') reads.add(ctl);
      var h = { Authorization: 'Bearer ' + t, apikey: c.key };
      if (opt.json !== undefined) h['Content-Type'] = 'application/json';
      return window.fetch(c.url + path, { method: opt.method || 'GET', headers: h, body: opt.json !== undefined ? JSON.stringify(opt.json) : undefined, mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl.signal })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (j) {
            if (!current()) throw apiErr('nologin');
            if (ctl.signal.aborted) throw apiErr('offline');
            if (r.ok) return { status: r.status, j: j || {} };
            var code = j && j.code || '', msg = j && j.error || '';
            if (r.status === 401) throw apiErr('nologin', { msg: msg });
            if (r.status === 404 && !code) throw apiErr('missing');
            if (r.status === 503 && /^no_/.test(code)) throw apiErr('setup', { code: code, msg: msg });
            if (r.status === 403 && code === 'not_allowed') throw apiErr('setup', { code: code, msg: msg });
            if (r.status === 429) throw apiErr('rate', { code: code, msg: msg });
            throw apiErr(r.status === 404 ? 'gone' : 'server', { status: r.status, code: code, msg: msg });
          });
        }, function (e) { throw apiErr('offline', { cause: String(e && e.message || e) }); })
        .finally(function () { clearTimeout(timer); reads.delete(ctl); });
    });
  }
  function pcOf(st) {
    var p = st && st.pcs && st.pcs[0];
    return p ? { seen: true, online: !!p.online, lastSeen: p.lastSeen, name: p.name || '', info: p.info || {} } : { seen: false, online: false };
  }
  // The settings pane needs only status and the list of local recordings.
  // Keep the editor, its styles, and its media lifecycle out of startup.
  const viewURL = new URL('./os/pc-studio.mjs', document.currentScript?.src || document.baseURI);
  let createView, view, kept, promise, pending, cloudFn, retired = false, attempt = 0;
  let captureTimer, statusRequest;
  const reads = new Set();
  function current() { return !retired && window.YWIdn?.isCurrent?.() !== false; }
  function load() {
    if (promise) return promise;
    const url = new URL(viewURL);
    if (++attempt > 1) url.hash = 'retry-' + attempt;
    let timer;
    const timeout = new Promise((_,reject) => {
      timer = setTimeout(() => reject(new Error('editor_timeout')),15000);
    });
    promise = Promise.race([import(url.href),timeout]).then(module => {
      if (!current()) throw new Error('owner_changed');
      createView = module.createView;
    }).catch(error => {
      promise = null;
      throw error;
    }).finally(() => clearTimeout(timer));
    return promise;
  }

  // Each open has its own state. A late callback from a closed session can
  // never find the next session's UI, even with the same character selected.
  function present(options) {
    if (!current()) return;
    if (!view) {
      const editor = createView({
        dbGet, dbPut, dbDel, dbAll, box, boxCfg, apiErr, pcOf, ago, nowS, suggest, semiLabel,
        kept, current,
        syncTime(time) { skew = time - Date.now(); },
        leave(snapshot) {
          if (view !== editor) return;
          if (current()) kept = snapshot;
          view = statusRequest = null;
        }
      });
      kept = null;
      view = editor;
      editor.setCloudFallback(cloudFn);
    }
    view.open(options);
  }
  function cancel() {
    const item = pending;
    if (!item) return;
    pending = null;
    clearTimeout(item.delay);
    item.stop?.();
    item.dialog.remove();
    if (item.previous?.isConnected) item.previous.focus({ preventScroll:true });
  }
  function close() {
    cancel();
    view?.close();
  }
  function open(options, source) {
    if (!current()) return;
    if (createView) { cancel(); present(options); return; }
    if (pending && pending.source === source && !pending.failed) {
      pending.options = options;
      return;
    }
    cancel();
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label','家裡的錄音室');
    dialog.style.cssText = 'max-width:min(84vw,340px);padding:20px;border:0;border-radius:20px;background:var(--wk-bg,#172330);color:var(--wk-ink,#fff);text-align:center;box-shadow:0 14px 54px #07172844';
    const status = document.createElement('p');
    status.setAttribute('role','status');
    status.style.cssText='margin:0 0 12px;line-height:1.55';
    status.textContent = '正在開啟家裡的錄音室…';
    const pendingView = pending = { dialog, source, options, previous:document.activeElement };
    const show = () => {
      if (pending !== pendingView || dialog.isConnected) return;
      document.body.append(dialog);
      if (dialog.showModal) dialog.showModal();
      else { dialog.setAttribute('open',''); dialog.style.cssText += ';position:fixed;inset:0;margin:auto;height:fit-content;z-index:2147483630'; }
    };
    function action(name,run) {
      const button = document.createElement('button');
      button.type='button';
      button.textContent=name;
      button.style.cssText='min-height:44px;padding:0 15px;border:0;border-radius:14px;font:inherit;color:inherit;background:#899ab834';
      button.onclick = run;
      return button;
    }
    const retry = action('重試', () => open(pendingView.options,source));
    retry.hidden = true;
    dialog.append(status,retry,action('取消',cancel));
    dialog.addEventListener('cancel',cancel);
    pendingView.delay = setTimeout(show,180);
    if (source?.WOS?.onVisibility) {
      const stop = source.WOS.onVisibility(visible => {
        if (!visible && pending === pendingView) cancel();
      });
      if (pending !== pendingView) { stop?.(); return; }
      pendingView.stop = stop;
    }
    load().then(() => {
      if (pending !== pendingView) return;
      cancel();
      present(pendingView.options);
    }, () => {
      if (pending !== pendingView) return;
      if (!current()) { cancel(); return; }
      pendingView.failed = true;
      status.textContent = '錄音室載入失敗，請檢查連線後重試。';
      retry.hidden = false;
      show();
      retry.focus({preventScroll:true});
    });
  }
  function retire() {
    if (retired) return;
    retired = true;
    clearTimeout(captureTimer);
    for (const controller of reads) controller.abort();
    reads.clear();
    close();
    if (dbp) dbp.then(db => db.close(),()=>{});
    dbp = view = kept = createView = promise = statusRequest = cloudFn = null;
  }
  for (const type of ['yw:owner-leaving','yw:writer-paused','yowen:logout']) {
    document.addEventListener(type,retire);
    window.addEventListener(type,retire);
  }
  window.addEventListener('pagehide',cancel);

  // ---------------------------------------------------------------- 入口：?pcstudio 或 #pcstudio
  (function capture() {
    try {
      if (window.top !== window) return;
      var hit = /^#pcstudio\b/.test(location.hash || '') || /(^\?|&)pcstudio(=|&|$)/.test(location.search || '');
      if (!hit) return;
      var clean = function () {
        try {
          const url = new URL(location.href);
          url.searchParams.delete('pcstudio');
          if (/^#pcstudio\b/.test(url.hash)) url.hash = '';
          history.replaceState(history.state, '', url.href);
        } catch (e) { /* 略過 */ }
      };
      // 等外殼準備好：最多 5 分鐘（機器忙時外殼開機會慢）；停在登入畫面的時間不算。打開之後才清網址
      var spent = 0, STEP = 300;
      (function wait() {
        if (retired) return;
        var OS = window.WarmthOS;
        if (document.querySelector('.yid-gate')) { captureTimer = setTimeout(wait, STEP); return; }
        if (OS && OS.visible) { open({}); clean(); return; }
        spent += STEP;
        if (spent < 5 * 60 * 1000) captureTimer = setTimeout(wait, STEP);
      })();
    } catch (e) { /* 略過 */ }
  })();

  window.YWPCStudio = {
    version: VERSION,
    open: open,
    close: close,
    status: function () {
      return box('/status', { timeout: 10000 }).then(function (r) {
        var l = r.j.jobs || [], n = function (s) { return l.filter(function (x) { return x.status === s; }).length; };
        return { ok: true, pc: pcOf(r.j), waiting: n('queued'), running: n('running'), done: n('done') };
      }, function (e) { return { ok: false, reason: e.kind, pc: { seen: false, online: false } }; });
    },
    setCloudFallback: function (fn) { cloudFn = typeof fn === 'function' ? fn : null; view?.setCloudFallback(cloudFn); },
    covers: function () { return dbAll('covers').then(function (l) { return (l || []).map(function (x) { return { id: x.id, title: x.title, characterId: x.characterId, characterName: x.characterName, seconds: x.seconds, size: x.size, createdAt: x.createdAt, mode: x.mode, private: true }; }); }, function () { return []; }); },
    get state() { return pending ? { view:pending.failed?'failed':'loading' } : view?.state || null; },
    _suggest: suggest, _semiLabel: semiLabel, _ago: ago
  };
})();
