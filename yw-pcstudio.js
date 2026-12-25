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
  var LS = 'warmth.pcstudio';
  var DBN = 'warmth-pcstudio';
  var REF_VER = 1;
  var REF_TEXT = '嗯，我在。今天過得怎麼樣？不管發生什麼事，你都可以慢慢跟我說，我會一直在這裡，聽你把每一句話說完。累了就停下來休息一下，沒關係的。晚一點，我們一起聽首歌，好不好？';
  var REDUCED = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  var STEPS = [['upload', '放進信箱'], ['wait', '等電腦'], ['separate', '分離'], ['convert', '換聲'], ['mix', '混音']];
  var INSTALL = 'https://github.com/watermelon0307/watermelon0307.github.io/blob/main/tools/pc-studio/README.md';

  // ---------------------------------------------------------------- 小工具
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mmss(s) { s = Math.max(0, Math.round(+s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function mb(n) { return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'; }
  function took(s) { s = Math.max(0, Math.round(+s || 0)); return s < 60 ? s + ' 秒' : Math.floor(s / 60) + ' 分' + (s % 60 ? ' ' + (s % 60) + ' 秒' : ''); }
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
  function lsGet() { try { var o = JSON.parse(localStorage.getItem(LS) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function lsSet(patch) { var o = lsGet(); Object.keys(patch).forEach(function (k) { if (patch[k] === undefined) delete o[k]; else o[k] = patch[k]; }); try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* 私密瀏覽：這次用完就算了 */ } return o; }
  function genderOf(c) {
    var g = String((c && c.data && c.data.gender) || '');
    return /男|male|^m$/i.test(g) ? 'm' : /女|female|^f$/i.test(g) ? 'f' : '?';
  }
  function suggest(charG, origG) {
    if (origG === 'auto' || !origG) return { v: 'auto', why: '電腦會比較原唱和 TA 的音高，自己決定要不要移八度。' };
    if (charG === '?') return { v: 'auto', why: '不知道 TA 是男生還是女生，讓電腦聽聽看。' };
    if (charG === 'm' && origG === 'f') return { v: -12, why: 'TA 是男生、原唱是女生：低一個八度唱，伴奏不動。' };
    if (charG === 'f' && origG === 'm') return { v: 12, why: 'TA 是女生、原唱是男生：高一個八度唱，伴奏不動。' };
    return { v: 0, why: '跟原唱同一個音域，照原調唱。' };
  }
  function extType(blob, name) {
    var t = blob && blob.type || '';
    if (t) return t;
    return /\.mp3$/i.test(name || '') ? 'audio/mpeg' : /\.(m4a|mp4|aac)$/i.test(name || '') ? 'audio/mp4' : /\.wav$/i.test(name || '') ? 'audio/wav' : 'application/octet-stream';
  }

  // ---------------------------------------------------------------- IndexedDB（參考音、做好的歌）
  var dbp = null;
  function db() {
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
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), s = t.objectStore(store), out;
        try { out = fn(s); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && 'result' in out ? out.result : out); };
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
    opt = opt || {};
    var c = boxCfg();
    if (!c) return Promise.reject(apiErr('missing'));
    return token().then(function (t) {
      if (!t) throw apiErr('nologin');
      var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, opt.timeout || 15000);
      var h = { Authorization: 'Bearer ' + t, apikey: c.key };
      if (opt.json !== undefined) h['Content-Type'] = 'application/json';
      return window.fetch(c.url + path, { method: opt.method || 'GET', headers: h, body: opt.json !== undefined ? JSON.stringify(opt.json) : undefined, mode: 'cors', credentials: 'omit', cache: 'no-store', signal: ctl.signal })
        .then(function (r) {
          clearTimeout(timer);
          return r.json().catch(function () { return null; }).then(function (j) {
            if (r.ok) return { status: r.status, j: j || {} };
            var code = j && j.code || '', msg = j && j.error || '';
            if (r.status === 401) throw apiErr('nologin', { msg: msg });
            if (r.status === 404 && !code) throw apiErr('missing');
            if (r.status === 503 && /^no_/.test(code)) throw apiErr('setup', { code: code, msg: msg });
            if (r.status === 403 && code === 'not_allowed') throw apiErr('setup', { code: code, msg: msg });
            if (r.status === 429) throw apiErr('rate', { code: code, msg: msg });
            throw apiErr(r.status === 404 ? 'gone' : 'server', { status: r.status, code: code, msg: msg });
          });
        }, function (e) { clearTimeout(timer); throw apiErr('offline', { cause: String(e && e.message || e) }); });
    });
  }
  /** 把檔案 PUT 到信箱發的簽名網址（XMLHttpRequest：拿得到上傳進度） */
  function putFile(url, blob, name, onprog) {
    var c = boxCfg() || {};
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      if (S) S.xhr = x;
      x.open('PUT', url);
      x.setRequestHeader('Content-Type', extType(blob, name));
      x.setRequestHeader('x-upsert', 'true');
      if (c.key) x.setRequestHeader('apikey', c.key);
      x.timeout = 20 * 60 * 1000;
      x.upload.onprogress = function (e) { if (e.lengthComputable && onprog) onprog(e.loaded); };
      x.onload = function () { if (S && S.xhr === x) S.xhr = null; if (x.status >= 200 && x.status < 300) res(); else rej(apiErr(x.status === 413 ? 'toobig' : 'upload', { status: x.status })); };
      x.onerror = x.ontimeout = function () { if (S && S.xhr === x) S.xhr = null; rej(apiErr('offline')); };
      x.onabort = function () { rej(apiErr('aborted')); };
      x.send(blob);
    });
  }
  function pcOf(st) {
    var p = st && st.pcs && st.pcs[0];
    return p ? { seen: true, online: !!p.online, lastSeen: p.lastSeen, name: p.name || '', info: p.info || {} } : { seen: false, online: false };
  }

  // ---------------------------------------------------------------- 樣式
  var CSS = [
    '.ypc-root{--ink:#E8EDF6;--sub:#A3B1C9;--dim:#8391AB;--glow:#AEC8F5;--gold:#D3BC8F;--ok:#A6E3C4;--warn:#EBC48B;--line:rgba(174,200,245,.13);--line2:rgba(174,200,245,.24);--ease:cubic-bezier(.22,1,.36,1);',
    'position:fixed;inset:0;z-index:10064;display:flex;align-items:flex-end;justify-content:center;background:rgba(4,7,14,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);',
    'font:400 14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased;animation:ypcFade .3s ease both}',
    '.ypc-root.out{animation:ypcFadeOut .26s ease both}',
    ':where(.ypc-root) *{box-sizing:border-box}',
    ':where(.ypc-root) button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.ypc-root :is(button,input,label,[tabindex]):focus-visible{outline:1.5px solid var(--glow);outline-offset:2px}',
    '.ypc-card{position:relative;width:min(100%,460px);max-height:94%;display:flex;flex-direction:column;border-radius:28px 28px 0 0;overflow:hidden;',
    'background:radial-gradient(90% 40% at 85% 0%,rgba(174,200,245,.10),transparent 70%),linear-gradient(180deg,#111A33 0%,#0C1229 55%,#090E1F 100%);',
    'box-shadow:inset 0 0 0 1px var(--line),inset 0 1px 0 rgba(255,255,255,.08),0 -24px 60px -20px rgba(0,0,0,.85);animation:ypcUp .46s var(--ease) both}',
    '.ypc-root.out .ypc-card{animation:ypcDown .3s ease-in both}',
    '.ypc-card::before{content:"";position:absolute;left:50%;top:8px;width:38px;height:4px;margin-left:-19px;border-radius:2px;background:rgba(190,215,255,.22)}',
    '.ypc-top{display:flex;align-items:center;gap:12px;padding:22px 20px 6px}',
    '.ypc-ttl{flex:1;min-width:0}',
    '.ypc-ttl h2{margin:0;font:600 21px/1.25 "Noto Serif TC","Songti TC","Source Han Serif TC",Georgia,serif;letter-spacing:.14em;text-wrap:balance}',
    '.ypc-ttl p{margin:2px 0 0;font-size:12.5px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ypc-x{position:relative;flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:rgba(28,38,58,.6);box-shadow:inset 0 0 0 1px var(--line2)}',
    '.ypc-x::after{content:"";position:absolute;inset:-4px;border-radius:inherit}',
    '.ypc-x svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round}',
    '.ypc-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:12px 20px calc(26px + env(safe-area-inset-bottom,0px));',
    '-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 14px);mask-image:linear-gradient(180deg,transparent 0,#000 14px)}',
    '.ypc-scroll::-webkit-scrollbar{display:none}',
    /* 訊號路徑：手機 ─── 電腦 */
    '.ypc-path{position:relative;margin:4px 0 4px;height:60px}',
    '.ypc-path svg{display:block;width:100%;height:100%;overflow:visible}',
    '.ypc-path .g{fill:none;stroke:rgba(214,226,248,.78);stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}',
    '.ypc-path .wire{fill:none;stroke:var(--line2);stroke-width:1.2;stroke-dasharray:2 6;stroke-linecap:round}',
    '.ypc-path .flow{fill:none;stroke:var(--glow);stroke-width:1.4;stroke-linecap:round;stroke-dasharray:14 120;opacity:0}',
    '.ypc-path[data-s=check] .f1{opacity:.9;animation:ypcFlow 1.4s linear infinite}',
    '.ypc-path[data-s=ok] .wire,.ypc-path[data-s=away] .w1{stroke:rgba(166,227,196,.55);stroke-dasharray:none}',
    '.ypc-path[data-s=away] .w2{stroke:rgba(174,200,245,.16)}',
    '.ypc-path[data-s=busy] .wire{stroke:rgba(174,200,245,.5);stroke-dasharray:none}',
    '.ypc-path[data-s=busy] .f2{opacity:.95;animation:ypcFlow 2.2s linear infinite}',
    '.ypc-path[data-s=bad] .wire{stroke:rgba(235,196,139,.45)}',
    '.ypc-path[data-s=away] .led{fill:#4A5672}',
    '.ypc-path .led{fill:#6F7E98}',
    '.ypc-path[data-s=ok] .led,.ypc-path[data-s=busy] .led{fill:var(--ok);filter:drop-shadow(0 0 4px rgba(166,227,196,.9))}',
    '.ypc-path[data-s=check] .box{stroke:var(--glow);animation:ypcBlink 1s ease-in-out infinite}',
    '.ypc-path[data-s=bad] .led{fill:var(--warn)}',
    '.ypc-caps{display:flex;justify-content:space-between;margin:-8px 0 12px;font-size:11.5px;line-height:1.3;color:var(--dim);letter-spacing:.08em}',
    '.ypc-caps span{width:33.3%;text-align:center}',
    '.ypc-state{margin:0 0 14px;text-align:center;font-size:13px;color:var(--sub);min-height:21px}',
    '.ypc-state b{color:var(--ink);font-weight:600}',
    '.ypc-state .ok{color:var(--ok)}.ypc-state .bad{color:var(--warn)}',
    '.ypc-eng{display:flex;justify-content:center;flex-wrap:wrap;gap:6px 14px;margin:-6px 0 14px;font-size:12px;color:var(--dim)}',
    '.ypc-eng i{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:6px;vertical-align:1px;background:#5E6C86}',
    '.ypc-eng i.on{background:var(--ok)}',
    /* 區塊 */
    '.ypc-sec{padding:16px 0 4px;border-top:1px solid var(--line)}',
    '.ypc-sec:first-of-type{border-top:0}',
    '.ypc-h{display:flex;align-items:baseline;gap:10px;margin:0 0 10px;font:600 14.5px/1.4 "Noto Serif TC","Songti TC",Georgia,serif;letter-spacing:.16em}',
    '.ypc-h small{font:400 12px/1.4 -apple-system,"PingFang TC",sans-serif;letter-spacing:0;color:var(--dim)}',
    '.ypc-p{margin:0 0 10px;font-size:13px;color:var(--sub);line-height:1.65}',
    '.ypc-p b{color:var(--ink);font-weight:600}',
    '.ypc-fld{display:block;margin:0 0 12px}',
    '.ypc-fld span{display:block;margin:0 2px 6px;font-size:12.5px;color:var(--sub)}',
    '.ypc-fld input{width:100%;height:48px;padding:0 14px;border:0;border-radius:14px;background:rgba(3,6,16,.45);box-shadow:inset 0 0 0 1px var(--line2);color:var(--ink);font:400 16px/1 -apple-system,"PingFang TC",sans-serif;outline:none;-webkit-appearance:none;appearance:none}',
    '.ypc-fld input.tok{font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;letter-spacing:.12em;text-transform:uppercase}',
    '.ypc-fld input:focus{box-shadow:inset 0 0 0 1.5px rgba(174,200,245,.75)}',
    '.ypc-go{display:block;width:100%;min-height:52px;margin-top:6px;border-radius:26px;font:600 15px/1 -apple-system,"PingFang TC",sans-serif;letter-spacing:.08em;color:#0A1024 !important;',
    'background:linear-gradient(180deg,#D9E5FB,#AEC8F5) !important;box-shadow:inset 0 1px 0 rgba(255,255,255,.7),0 14px 30px -16px rgba(174,200,245,.95);transition:opacity .2s,transform .16s var(--ease)}',
    '.ypc-go[disabled]{opacity:.42;cursor:default;box-shadow:none}',
    '.ypc-ghost{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:22px;font-size:13.5px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line2);transition:background .2s}',
    '.ypc-ghost[disabled]{opacity:.45;cursor:default}',
    '.ypc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
    '.ypc-row.end{justify-content:flex-end}',
    '.ypc-row .grow{flex:1;min-width:0}',
    '.ypc-link{min-height:44px;padding:0 4px;font-size:13px;color:var(--glow);text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(174,200,245,.4)}',
    '.ypc-note{margin:10px 0;padding:11px 13px;border-radius:14px;font-size:12.5px;line-height:1.65;color:var(--sub);background:rgba(174,200,245,.06);box-shadow:inset 0 0 0 1px var(--line)}',
    '.ypc-note.warn{color:#F1DDBD;background:rgba(235,196,139,.08);box-shadow:inset 0 0 0 1px rgba(235,196,139,.28)}',
    '.ypc-note b{color:var(--ink);font-weight:600}',
    '.ypc-note ol{margin:6px 0 0;padding-left:20px}.ypc-note li{margin:2px 0}',
    /* 選歌 */
    '.ypc-file{position:relative;display:flex;align-items:center;gap:12px;min-height:64px;padding:12px 14px;border-radius:18px;background:rgba(3,6,16,.35);box-shadow:inset 0 0 0 1px var(--line2);cursor:pointer}',
    '.ypc-file input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;font-size:16px}',
    '.ypc-file .ic{flex:none;width:38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(174,200,245,.08);box-shadow:inset 0 0 0 1px var(--line)}',
    '.ypc-file .ic svg{width:18px;height:18px;fill:none;stroke:var(--glow);stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}',
    '.ypc-file b{display:block;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ypc-file small{display:block;font-size:12px;color:var(--dim);font-variant-numeric:tabular-nums}',
    '.ypc-file .t{flex:1;min-width:0}',
    /* 角色 */
    '.ypc-cast{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;padding:2px 2px 6px;margin:0 -2px}',
    '.ypc-cast::-webkit-scrollbar{display:none}',
    '.ypc-who{flex:none;width:76px;display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 0 6px;border-radius:16px;font-size:12.5px;color:var(--sub);transition:background .2s,box-shadow .2s}',
    '.ypc-who[aria-pressed=true]{color:var(--ink);background:rgba(174,200,245,.08);box-shadow:inset 0 0 0 1px rgba(174,200,245,.42)}',
    '.ypc-av{width:46px;height:46px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font:600 17px/1 "Noto Serif TC",serif;background:linear-gradient(150deg,#55648F,#273258);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}',
    '.ypc-av img{width:100%;height:100%;object-fit:cover;display:block}',
    '.ypc-who span{max-width:70px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ypc-ref{margin-top:10px;font-size:12.5px;color:var(--sub);line-height:1.6}',
    '.ypc-ref p{margin:0 0 8px}',
    '.ypc-ref p b{color:var(--ink);font-weight:600}',
    '.ypc-ref .ypc-row{gap:8px}',
    '.ypc-mini{position:relative;flex:none;min-height:44px;min-width:44px;padding:0 12px;border-radius:20px;font-size:12.5px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line2)}',
    '.ypc-mini input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;font-size:16px}',
    /* 分段選擇、移調 */
    '.ypc-seg{display:flex;padding:3px;border-radius:16px;background:rgba(3,6,16,.4);box-shadow:inset 0 0 0 1px var(--line)}',
    '.ypc-seg button{flex:1;min-height:44px;border-radius:13px;font-size:13px;color:var(--sub);transition:background .22s var(--ease),color .2s}',
    '.ypc-seg button[aria-pressed=true]{color:var(--ink);background:rgba(174,200,245,.14);box-shadow:inset 0 0 0 1px rgba(174,200,245,.35)}',
    '.ypc-step{display:flex;align-items:center;gap:12px;margin-top:10px}',
    '.ypc-step .val{flex:1;text-align:center;font:500 15px/1.3 -apple-system,"PingFang TC",sans-serif;font-variant-numeric:tabular-nums}',
    '.ypc-step .val small{display:block;font-size:11.5px;color:var(--dim);font-weight:400}',
    '.ypc-reset{display:block;margin:2px auto 0;min-height:44px;padding:0 14px;font-size:12.5px;color:var(--glow);text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(174,200,245,.4)}',
    '.ypc-rd{position:relative;flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:20px;line-height:1;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px var(--line2)}',
    '.ypc-why{margin:8px 2px 0;font-size:12px;color:var(--dim)}',
    '.ypc-range{width:100%;margin:2px 0 0;accent-color:#AEC8F5;height:44px}',
    '.ypc-rl{display:flex;justify-content:space-between;font-size:12px;color:var(--dim);font-variant-numeric:tabular-nums}',
    /* 只供個人聆聽 */
    '.ypc-chk{display:flex;gap:12px;align-items:flex-start;margin:16px 0 6px;padding:13px 14px;border-radius:16px;cursor:pointer;background:rgba(211,188,143,.05);box-shadow:inset 0 0 0 1px rgba(211,188,143,.26)}',
    '.ypc-chk input{flex:none;width:22px;height:22px;margin:1px 0 0;accent-color:#D3BC8F}',
    '.ypc-chk b{display:block;font-weight:600;color:#EFE2C6;font-size:14px}',
    '.ypc-chk small{display:block;font-size:12px;color:var(--sub);line-height:1.6}',
    '.ypc-acts{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;margin-top:12px}',
    '.ypc-acts .ypc-go{margin:0}',
    /* 製作中：訊號鏈 */
    '.ypc-chain{position:relative;display:flex;justify-content:space-between;margin:8px 4px 18px}',
    '.ypc-chain::before{content:"";position:absolute;left:14px;right:14px;top:14px;height:1px;background:var(--line2)}',
    '.ypc-chain .n{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;width:52px;font-size:12px;color:var(--dim)}',
    '.ypc-chain .n i{position:relative;width:29px;height:29px;border-radius:50%;display:grid;place-items:center;background:#0E1530;box-shadow:inset 0 0 0 1px var(--line2)}',
    '.ypc-chain .n i::after{content:"";width:7px;height:7px;border-radius:50%;background:#4A5672}',
    '.ypc-chain .n.done{color:var(--sub)}.ypc-chain .n.done i::after{background:var(--glow)}',
    '.ypc-chain .n.skip i::after{background:rgba(174,200,245,.5)}',
    '.ypc-chain .n.run{color:var(--ink)}',
    '.ypc-chain .n.run i{box-shadow:inset 0 0 0 1.5px rgba(174,200,245,.85),0 0 18px -2px rgba(174,200,245,.6)}',
    '.ypc-chain .n.run i::after{background:#fff;animation:ypcBlink 1.2s ease-in-out infinite}',
    '.ypc-chain .n.fail{color:var(--warn)}.ypc-chain .n.fail i{box-shadow:inset 0 0 0 1.5px rgba(235,196,139,.8)}.ypc-chain .n.fail i::after{background:var(--warn)}',
    '.ypc-now{margin:0 0 4px;text-align:center;font:500 18px/1.4 "Noto Serif TC","Songti TC",Georgia,serif;letter-spacing:.1em}',
    '.ypc-sub{margin:0 0 14px;text-align:center;font-size:12.5px;color:var(--sub);font-variant-numeric:tabular-nums}',
    '.ypc-bar{height:3px;margin:0 10px 16px;border-radius:2px;background:var(--line);overflow:hidden}',
    '.ypc-bar i{display:block;height:100%;width:0;border-radius:inherit;background:linear-gradient(90deg,#8FB0EA,#D9E5FB);transition:width .5s var(--ease)}',
    /* 播放器 */
    '.ypc-play{display:flex;align-items:center;gap:16px;margin:6px 0 10px}',
    '.ypc-pp{position:relative;flex:none;width:62px;height:62px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#E8EFFC,#AEC8F5 70%);color:#0A1024;box-shadow:0 14px 30px -14px rgba(174,200,245,.95),inset 0 1px 0 rgba(255,255,255,.8)}',
    '.ypc-pp svg{width:22px;height:22px;fill:currentColor}',
    '.ypc-meta{flex:1;min-width:0}',
    '.ypc-meta b{display:block;font:600 16px/1.35 "Noto Serif TC","Songti TC",Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ypc-meta small{display:block;font-size:12px;color:var(--sub)}',
    '.ypc-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}',
    '.ypc-tag{font-size:11.5px;padding:2px 9px;border-radius:10px;color:var(--sub);box-shadow:inset 0 0 0 1px var(--line2)}',
    '.ypc-tag.gold{color:#EFE2C6;box-shadow:inset 0 0 0 1px rgba(211,188,143,.4)}',
    '.ypc-seek{width:100%;accent-color:#AEC8F5;height:44px;margin:0}',
    '.ypc-time{display:flex;justify-content:space-between;font-size:12px;color:var(--dim);font-variant-numeric:tabular-nums;margin-bottom:10px}',
    /* 收藏 */
    '.ypc-lib{list-style:none;margin:0;padding:0}',
    '.ypc-lib li{display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid var(--line)}',
    '.ypc-lib li:first-child{border-top:0}',
    '.ypc-lib .pp{position:relative;flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(174,200,245,.08);box-shadow:inset 0 0 0 1px var(--line2)}',
    '.ypc-lib .pp svg{width:15px;height:15px;fill:var(--glow)}',
    '.ypc-lib .t{flex:1;min-width:0}',
    '.ypc-lib .t b{display:block;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ypc-lib .t small{display:block;font-size:12px;color:var(--dim);font-variant-numeric:tabular-nums}',
    '.ypc-lib .del{position:relative;flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:var(--dim)}',
    '.ypc-lib .del svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
    '.ypc-empty{margin:4px 0 0;font-size:12.5px;color:var(--dim)}',
    '.ypc-box .pp.on{background:radial-gradient(circle at 35% 30%,#E8EFFC,#AEC8F5 70%)}.ypc-box .pp.on svg{fill:#0A1024}',
    '.ypc-box .dot{width:8px;height:8px;border-radius:50%;background:#5E6C86}',
    '.ypc-box .dot.running{background:var(--glow);box-shadow:0 0 10px rgba(174,200,245,.8);animation:ypcBlink 1.6s ease-in-out infinite}',
    '.ypc-box .dot.failed{background:var(--warn)}',
    '.ypc-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:18px;padding-top:12px;border-top:1px solid var(--line);font-size:12px;color:var(--dim)}',
    '.ypc-foot .ypc-link{flex:none;white-space:nowrap}',
    '.ypc-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}',
    /* 確認（跟試唱實驗一樣：底部抽屜，安全的選項在左邊、先拿到焦點） */
    '.ypc-askw{position:absolute;inset:0;z-index:3;display:flex;align-items:flex-end;background:rgba(4,7,14,.5);animation:ypcFade .2s ease both}',
    '.ypc-ask{width:100%;padding:20px 20px calc(18px + env(safe-area-inset-bottom,0px));border-radius:24px 24px 0 0;background:linear-gradient(180deg,#141D38,#0D1329);box-shadow:inset 0 0 0 1px var(--line2),inset 0 1px 0 rgba(255,255,255,.08),0 -20px 50px -20px rgba(0,0,0,.8);animation:ypcUp .32s var(--ease) both}',
    '.ypc-ask h3{margin:0 0 6px;font:600 16px/1.45 "Noto Serif TC","Songti TC",Georgia,serif;letter-spacing:.06em;text-wrap:balance}',
    '.ypc-ask p{margin:0 0 16px;font-size:13px;line-height:1.65;color:var(--sub);text-wrap:pretty}',
    '.ypc-ask .ypc-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.ypc-ask .ypc-ghost{min-height:48px;border-radius:24px}',
    '.ypc-ask .danger{min-height:48px;border-radius:24px;font-size:14px;font-weight:600;color:#2A0E16;background:linear-gradient(180deg,#F6C9D3,#E79AAE);box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}',
    '@keyframes ypcFade{from{opacity:0}to{opacity:1}}@keyframes ypcFadeOut{to{opacity:0}}',
    '@keyframes ypcUp{from{transform:translateY(24px) scale(.985);opacity:0}to{transform:none;opacity:1}}',
    '@keyframes ypcDown{to{transform:translateY(28px);opacity:0}}',
    '@keyframes ypcFlow{from{stroke-dashoffset:134}to{stroke-dashoffset:0}}',
    '@keyframes ypcBlink{0%,100%{opacity:1}50%{opacity:.35}}',
    '@media (prefers-reduced-motion:reduce){.ypc-root,.ypc-card,.ypc-root.out,.ypc-root.out .ypc-card{animation:ypcFade .16s ease both !important}',
    '.ypc-path .flow,.ypc-path .box,.ypc-chain .n.run i::after,.ypc-path .led,.ypc-box .dot{animation:none !important}.ypc-bar i{transition:none}',
    '.ypc-askw,.ypc-ask{animation:ypcFade .16s ease both !important}}'
  ].join('');

  function injectCss() {
    if (document.getElementById('ypc-css')) return;
    var s = document.createElement('style'); s.id = 'ypc-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  var IC = {
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>'
  };
  function pathSvg(s) {
    // 左：手機；中：信箱（雲）；右：家裡的電腦。s＝check｜ok（電腦開著）｜away（電腦沒開）｜busy｜bad｜idle
    return '<div class="ypc-path" data-s="' + s + '" aria-hidden="true"><svg viewBox="0 0 420 60" preserveAspectRatio="xMidYMid meet">' +
      '<rect class="g" x="70" y="16" width="22" height="38" rx="5"/><path class="g" d="M78 20h6"/>' +
      '<path class="wire w1" d="M104 35 H 180"/><path class="flow f1" d="M104 35 H 180"/>' +
      '<path class="g box" d="M188 40c-6 0-9-4-9-8 0-5 4-8 8-8 1-6 6-9 11-9 6 0 10 4 11 9 5 0 9 3 9 8s-4 8-9 8z"/><path class="g" d="M192 31h20M192 31l10 6 10-6"/>' +
      '<path class="wire w2" d="M228 35 H 302"/><path class="flow f2" d="M228 35 H 302"/>' +
      '<rect class="g" x="312" y="14" width="40" height="27" rx="3"/><path class="g" d="M326 41v6M318 50h28"/><circle class="led" cx="346" cy="36.5" r="2"/>' +
      '</svg></div><div class="ypc-caps" aria-hidden="true"><span>iPhone</span><span>雲端信箱</span><span>家裡的電腦</span></div>';
  }

  // ---------------------------------------------------------------- 狀態
  var S = null;        // 打開中的畫面
  var P = { el: null, url: '', id: '', raf: 0 };   // 播放器（整個外殼共用一個 <audio>）
  var cloudFn = null;
  var KEEP = null;     // 關掉時留著她剛剛選的（例如去試唱實驗再回來）：只在這次開著的頁面裡
  var WL = null;       // 上傳時的螢幕常亮

  // ---------------------------------------------------------------- 播放（<audio>；一定由點擊開始）
  function audioEl() {
    if (P.el) return P.el;
    var a = new Audio(); a.preload = 'auto';
    try { a.setAttribute('playsinline', ''); a.setAttribute('controlsList', 'nodownload noplaybackrate'); a.disableRemotePlayback = true; } catch (e) { /* 略過 */ }
    a.addEventListener('playing', function () { duck(true); loop(); paintPlayer(); });
    a.addEventListener('pause', function () { duck(false); cancelAnimationFrame(P.raf); paintPlayer(); });
    a.addEventListener('ended', function () { duck(false); cancelAnimationFrame(P.raf); paintPlayer(); });
    a.addEventListener('loadedmetadata', paintPlayer);
    a.addEventListener('error', function () { duck(false); paintPlayer(); say('這個檔案播不出來。'); });
    P.el = a;
    return a;
  }
  function duck(on) { try { var o = window.WarmthOST; if (o && o.duck) o.duck('pcstudio', !!on, 0); } catch (e) { /* 略過 */ } }
  function loop() { cancelAnimationFrame(P.raf); var f = function () { paintTime(); if (P.el && !P.el.paused) P.raf = requestAnimationFrame(f); }; P.raf = requestAnimationFrame(f); }
  /** 在點擊裡呼叫：換來源（如果要）並播放 */
  function playBlob(key, blob, at) {
    var a = audioEl();
    if (P.id !== key) {
      try { a.pause(); } catch (e) { /* 略過 */ }
      if (P.url) URL.revokeObjectURL(P.url);
      P.url = URL.createObjectURL(blob); P.id = key;
      a.src = P.url;
      if (at > 0) a.addEventListener('loadedmetadata', function () { try { a.currentTime = Math.min(at, (a.duration || at) - 0.2); } catch (e) { /* 略過 */ } }, { once: true });
    }
    if (!a.paused) { a.pause(); return; }
    var p = a.play();
    if (p && p.catch) p.catch(function () { paintPlayer(); say('沒有播成功：再按一次播放。'); });
  }
  function stopAudio() { if (P.el) { try { P.el.pause(); } catch (e) { /* 略過 */ } } }
  function playing(key) { return !!(P.el && P.id === key && !P.el.paused); }

  // ---------------------------------------------------------------- 畫面骨架
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function open(opt) {
    opt = opt || {};
    injectCss();
    if (S) { if (opt.characterId) S.charId = opt.characterId; render(); return; }
    var root = el('div', 'ypc-root'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'ypc-title');
    var card = el('div', 'ypc-card');
    card.innerHTML = '<header class="ypc-top"><div class="ypc-ttl"><h2 id="ypc-title">家裡的錄音室</h2><p id="ypc-sub">在你的電腦上，把歌換成 TA 的聲音</p></div>' +
      '<button type="button" class="ypc-x" data-a="close" aria-label="關閉">' + IC.x + '</button></header><div class="ypc-scroll" id="ypc-body"></div><div class="ypc-live" role="status" aria-live="polite" id="ypc-live"></div>';
    root.appendChild(card);
    document.body.appendChild(root);
    var saved = lsGet(), kept = KEEP; KEEP = null;
    S = {
      root: root, card: card, body: card.querySelector('#ypc-body'), view: 'check',
      st: null, err: null, chars: null, charId: opt.characterId || saved.charId || '',
      song: null, orig: saved.orig || '', semi: null, engine: 'seedvc', rvcModel: '', pstart: null, personal: false,
      ref: null, refBusy: false, job: null, meta: null, dl: null, upload: null, result: null, part: 'mix', saved: false, covers: [], poll: 0, spoll: 0, gen: 0,
      prev: document.activeElement
    };
    if (kept) ['song', 'orig', 'semi', 'engine', 'rvcModel', 'pstart', 'personal'].forEach(function (k) { if (kept[k] !== undefined) S[k] = kept[k]; });
    if (kept && kept.charId && !opt.characterId) S.charId = kept.charId;
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVis);
    loadCovers();
    render();
    setTimeout(function () { var x = card.querySelector('.ypc-x'); if (x) try { x.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
    refresh(true);
  }
  function close() {
    if (!S) return;
    var me = S; S = null;
    KEEP = { song: me.song, orig: me.orig, semi: me.semi, engine: me.engine, rvcModel: me.rvcModel, pstart: me.pstart, personal: me.personal, charId: me.charId };
    if (me.upload) me.upload.cancelled = true;
    wakeOff();
    clearTimeout(me.poll); clearTimeout(me.spoll);
    if (me.xhr) { try { me.xhr.abort(); } catch (e) { /* 略過 */ } }
    stopAudio();
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('visibilitychange', onVis);
    var done = function () { if (me.root.parentNode) me.root.parentNode.removeChild(me.root); try { if (me.prev && me.prev.focus) me.prev.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } };
    if (REDUCED) { done(); return; }
    me.root.classList.add('out');
    setTimeout(done, 300);
  }
  function say(t) { if (!S) return; var l = S.card.querySelector('#ypc-live'); if (l) { l.textContent = ''; setTimeout(function () { if (S) l.textContent = t; }, 30); } }
  function onKey(e) {
    if (!S) return;
    if (e.key === 'Escape') { e.preventDefault(); if (S.askEl) askClose(); else close(); return; }
    if (e.key === 'Tab') {   // 焦點留在卡片裡（確認抽屜開著時留在抽屜裡）
      var f = [].slice.call((S.askEl || S.card).querySelectorAll('button:not([disabled]),input:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')).filter(function (x) { return x.offsetParent !== null || x.type === 'file'; });
      if (!f.length) return;
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }
  function onVis() {
    if (S && S.upload && document.hidden) S.upload.hidden = true;
    if (!S || document.hidden) return;
    if (S.view === 'job' && S.job && S.job.id) { clearTimeout(S.poll); poll(); }
    else if (S.view === 'home') refresh(false);
  }

  // ---------------------------------------------------------------- 信箱狀態
  function refresh(first) {
    if (!S) return;
    var g = ++S.gen;
    clearTimeout(S.spoll);
    if (first) { S.view = 'check'; render(); }
    box('/status', { timeout: 12000 }).then(function (r) {
      if (!S || g !== S.gen) return;
      S.st = r.j; S.err = null;
      if (r.j.now) skew = r.j.now - Date.now();
      if (S.view === 'check' || S.view === 'setup' || S.view === 'offline') { S.view = 'home'; loadChars(); resume(); }
      render();
      // 主畫面開著就慢慢更新（電腦可能剛開機）；做好了的會出現在「信箱」
      S.spoll = setTimeout(function () { if (S && S.view === 'home' && !document.hidden) refresh(false); }, 20000);
    }, function (e) {
      if (!S || g !== S.gen) return;
      S.err = e;
      if (S.view === 'home' && !first && e.kind === 'offline') { S.spoll = setTimeout(function () { refresh(false); }, 30000); return; }   // 主畫面上暫時斷線：先不打斷她
      S.view = /^(nologin|missing|setup)$/.test(e.kind) ? 'setup' : 'offline';
      render();
    });
  }
  function loadChars() {
    if (!S || S.chars) return;
    window.fetch('/api/characters').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
      if (!S) return;
      var list = (Array.isArray(l) ? l : []).filter(function (c) { var v = c && c.data && c.data.voice; return v && v.provider && v.provider !== 'browser'; });
      list.sort(function (a, b) { return (b.data.voice.provider === 'elevenlabs') - (a.data.voice.provider === 'elevenlabs'); });
      S.chars = list;
      if (!list.some(function (c) { return c.id === S.charId; })) S.charId = list.length ? list[0].id : '';
      render();
      loadRef();
    }, function () { if (S) { S.chars = []; render(); } });
  }
  function curChar() { return S && S.chars ? S.chars.filter(function (c) { return c.id === S.charId; })[0] || null : null; }
  function voiceKey(c) { var v = (c && c.data && c.data.voice) || {}; return [v.provider || '', v.voiceId || v.voice || '', REF_VER].join(':'); }

  // ---------------------------------------------------------------- 參考音
  function loadRef() {
    var c = curChar();
    if (!S || !c) return;
    var id = c.id;
    dbGet('refs', id).then(function (r) {
      if (!S || S.charId !== id) return;
      S.ref = r && (r.voiceKey === voiceKey(c) || r.voiceKey === 'custom') ? r : null;
      render();
    }, function () { if (S) { S.ref = null; render(); } });
  }
  function blobSeconds(blob) {
    return new Promise(function (res) {
      var a = new Audio(), u = URL.createObjectURL(blob), t = setTimeout(fin, 6000);
      function fin() { clearTimeout(t); var d = a.duration; URL.revokeObjectURL(u); a.removeAttribute('src'); res(isFinite(d) && d > 0 ? d : null); }
      a.preload = 'metadata'; a.onloadedmetadata = fin; a.onerror = fin; a.src = u;
    });
  }
  function makeRef() {
    var c = curChar();
    if (!S || !c || S.refBusy) return;
    S.refBusy = true; S.refErr = ''; render();
    var id = c.id;
    window.fetch('/api/tts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: REF_TEXT, characterId: id }) }).then(function (r) {
      if (r.status === 204 || r.status === 404) throw new Error('TA 現在沒有雲端聲音（或這台裝置還沒填 ElevenLabs 金鑰）。到「我的 → 通知與聲音 → 聲音與通話」補上再試。');
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error('ElevenLabs 這次沒有念成功' + (j && j.error ? '：' + String(j.error).slice(0, 80) : '。')); });
      var ct = r.headers.get('content-type') || '';
      if (/json/.test(ct)) throw new Error('語音服務回的不是音檔。');
      return r.blob().then(function (b) { return b.type ? b : new Blob([b], { type: ct || 'audio/mpeg' }); });
    }).then(function (blob) {
      return blobSeconds(blob).then(function (sec) {
        var rec = { charId: id, voiceKey: voiceKey(c), blob: blob, seconds: sec, createdAt: Date.now(), source: 'tts' };
        return dbPut('refs', rec).then(function () { return rec; }, function () { return rec; });
      });
    }).then(function (rec) {
      if (!S) return;
      S.refBusy = false;
      if (S.charId === id) S.ref = rec;
      render(); say('參考音準備好了');
    }, function (e) {
      if (!S) return;
      S.refBusy = false; S.refErr = e && e.message || '參考音沒有做成。'; render();
    });
  }
  function useOwnRef(file) {
    var c = curChar();
    if (!S || !c || !file) return;
    if (file.size > 10 * 1048576) { S.refErr = '參考音太大了（超過 10 MB）。選一段 10–30 秒的清楚人聲。'; render(); return; }
    blobSeconds(file).then(function (sec) {
      var rec = { charId: c.id, voiceKey: 'custom', blob: file, seconds: sec, createdAt: Date.now(), source: 'file', name: file.name };
      return dbPut('refs', rec).then(function () { return rec; }, function () { return rec; });
    }).then(function (rec) { if (S && S.charId === rec.charId) { S.ref = rec; S.refErr = ''; render(); } });
  }

  // ---------------------------------------------------------------- 選歌
  function songLimit() { return ((S && S.st && S.st.limits && S.st.limits.songMB) || 50) * 1048576; }
  function pickSong(file) {
    if (!S || !file) return;
    var lim = songLimit();
    if (file.size > lim) { S.songErr = '這個檔案太大了（' + mb(file.size) + '）：雲端信箱一個檔案最多 ' + mb(lim) + '。換 mp3 或 m4a 的版本試試。'; render(); return; }
    S.songErr = '';
    S.song = { file: file, name: file.name.replace(/\.[^.]+$/, ''), size: file.size, seconds: null };
    S.pstart = null;
    render();
    blobSeconds(file).then(function (sec) {
      if (!S || !S.song || S.song.file !== file) return;
      S.song.seconds = sec;
      if (sec && sec > 35) S.pstart = Math.round(Math.min(sec - 30, sec * 0.4));
      render();
    });
  }

  // ---------------------------------------------------------------- 放進信箱
  function semiValue() {
    var c = curChar();
    if (S.semi != null) return S.semi;
    return suggest(genderOf(c), S.orig || 'auto').v;
  }
  function rvcModels() { var p = pcOf(S && S.st); return (p.info && p.info.rvc) || []; }
  function canSubmit() {
    if (!S || !S.song || !S.personal || !S.st) return false;
    if (S.engine === 'rvc') return !!S.rvcModel;
    return !!(curChar() && S.ref);
  }
  function submit(mode) {
    if (!canSubmit() || S.upload) return;
    var c = curChar(), song = S.song, ref = S.engine === 'seedvc' ? S.ref : null;
    var refName = ref ? 'reference.' + (/wav/.test(ref.blob.type) ? 'wav' : /mp4|m4a|aac/.test(ref.blob.type) ? 'm4a' : 'mp3') : '';
    S.result = null; S.saved = false; S.part = 'mix'; S.dl = null; stopAudio();
    S.meta = { title: song.name, charId: c ? c.id : '', charName: S.engine === 'rvc' ? S.rvcModel : c ? c.name : '', mode: mode, semi: semiValue(), engine: S.engine, rvcModel: S.rvcModel, songSeconds: song.seconds };
    var mine = { loaded: 0, total: song.size + (ref ? ref.blob.size : 0), t0: Date.now(), cancelled: false, hidden: false };
    S.job = null; S.upload = mine; S.view = 'job'; S.err = null;
    wakeOn();
    // 每一步之前都確認她沒按停止（建立工作那幾秒還沒有 XHR 可以中斷）
    var still = function () { if (mine.cancelled || !S || S.upload !== mine) throw apiErr('aborted'); };
    lsSet({ charId: S.charId, orig: S.orig || undefined });
    render();
    var made = null;
    box('/jobs', { method: 'POST', json: {
      private: true, title: song.name.slice(0, 80), charId: S.meta.charId, charName: S.meta.charName, mode: mode, semitones: semiValue(),
      previewStart: mode === 'preview' ? S.pstart : null, engine: S.engine, rvcModel: S.rvcModel, songSeconds: song.seconds,
      song: { name: song.file.name || 'song', size: song.size, type: extType(song.file, song.file.name) },
      ref: ref ? { name: refName, size: ref.blob.size, type: extType(ref.blob, refName) } : null
    } }).then(function (r) {
      made = r.j.job;
      still();
      var up = r.j.upload || {};
      return putFile(up.song, song.file, song.file.name, function (n) { if (S && S.upload === mine) { mine.loaded = n; paintJob(); } }).then(function () {
        still();
        if (!ref) return null;
        var base = song.size;
        return putFile(up.ref, ref.blob, refName, function (n) { if (S && S.upload === mine) { mine.loaded = base + n; paintJob(); } });
      });
    }).then(function () {
      still();
      return box('/jobs/' + made.id + '/queue', { method: 'POST', json: {} });
    }).then(function (r) {
      if (mine.cancelled) {   // 排隊的那一下剛好按了停止：照她說的，從信箱拿掉
        box('/jobs/' + r.j.job.id, { method: 'DELETE' }).catch(function () { /* 7 天後也會清 */ });
        throw apiErr('aborted');
      }
      wakeOff();
      if (!S || S.upload !== mine) return;
      S.upload = null; S.job = r.j.job;
      lsSet({ job: { id: S.job.id, meta: S.meta, at: Date.now() } });
      render(); say(pcOf(S.st).online ? '放進信箱了，電腦開著，馬上就會開始做' : '放進信箱了，電腦開機後才會開始做');
      poll();
    }).catch(function (e) {
      wakeOff();
      if (made && made.id) box('/jobs/' + made.id, { method: 'DELETE' }).catch(function () { /* 信箱幾小時後也會清掉傳到一半的 */ });
      if (!S || S.upload !== mine && !(S.upload === null && !mine.cancelled)) return;
      S.upload = null; S.job = null;
      if (e.kind === 'aborted') { if (!mine.cancelled) { S.view = 'home'; render(); } return; }
      var off = mine.hidden ? '傳到一半畫面被收起來（鎖螢幕或切到別的 App），iPhone 把上傳停掉了，沒有放進信箱。再送一次，傳完之前先別鎖螢幕。' : '網路斷了，沒有放進信箱。再送一次。';
      S.err = e.kind === 'nologin' || e.kind === 'missing' || e.kind === 'setup' ? e : apiErr('refused', { msg: e.kind === 'offline' ? off : e.kind === 'toobig' ? '檔案太大，信箱收不下（最多 50 MB）。' : e.msg || '信箱沒有收下這首（' + (e.status || e.kind) + '）。' });
      S.view = S.err.kind === 'refused' ? 'home' : 'setup'; render();
    });
  }
  function resume() {
    var o = lsGet().job;
    if (!S || !o || !o.id || S.job || S.upload) return;
    box('/jobs/' + o.id, { timeout: 10000 }).then(function (r) {
      if (!S || S.job || S.upload) return;
      S.job = r.j.job; S.dl = r.j.downloads || null; S.meta = o.meta || {}; S.view = 'job';
      render();
      if (S.job.status === 'done') fetchResult(); else poll();
    }, function (e) { if (e.kind === 'gone') lsSet({ job: undefined }); });
  }
  function openJob(j) {
    if (!S || !j) return;
    clearTimeout(S.poll);
    stopAudio();
    S.job = j; S.dl = null; S.result = null; S.saved = false; S.part = 'mix'; S.err = null;
    S.meta = { title: j.title, charId: j.opts.charId, charName: j.opts.charName, mode: j.opts.mode, semi: j.opts.semitones, engine: j.opts.engine, rvcModel: j.opts.rvcModel, origin: j.origin };
    if (j.origin === 'phone') lsSet({ job: { id: j.id, meta: S.meta, at: Date.now() } });
    S.view = 'job'; render(); poll();
  }
  var misses = 0;
  function pollDelay(j) {
    if (j.status === 'running' || j.status === 'uploading') return 3000;
    return pcOf(S.st).online ? 5000 : 15000;   // 電腦沒開：慢慢看就好（回到畫面時會馬上再看一次）
  }
  function poll() {
    if (!S || !S.job || !S.job.id) return;
    clearTimeout(S.poll);
    var id = S.job.id;
    box('/jobs/' + id, { timeout: 12000 }).then(function (r) {
      if (!S || !S.job || S.job.id !== id) return;
      misses = 0;
      S.job = r.j.job; S.dl = r.j.downloads || null;
      if (S.job.status === 'done') { paintJob(); fetchResult(); return; }
      if (S.job.status === 'failed') { lsSet({ job: undefined }); render(); return; }
      paintJob();
      // 電腦狀態可能跟著變了（剛開機、剛拿走）：順便更新上面那行
      if (!pcOf(S.st).online && (S.job.status === 'queued' || S.job.status === 'running')) box('/status', { timeout: 10000 }).then(function (x) { if (S && S.view === 'job') { S.st = x.j; paintJob(); } }, function () {});
      S.poll = setTimeout(poll, pollDelay(S.job));
    }, function (e) {
      if (!S) return;
      if (e.kind === 'gone') { S.err = apiErr('gone'); S.job = null; lsSet({ job: undefined }); S.view = 'home'; refresh(false); render(); return; }
      if (e.kind === 'nologin') { S.err = e; S.view = 'setup'; render(); return; }
      misses++;
      if (misses >= 4) { S.err = apiErr('lost'); paintJob(); }
      S.poll = setTimeout(poll, Math.min(30000, 3000 * misses));
    });
  }
  function getBlob(url) {
    return window.fetch(url, { cache: 'no-store', credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw apiErr('result', { status: r.status });
      return r.blob();
    }).then(function (b) { return b.type && /audio|mp4/.test(b.type) ? b : new Blob([b], { type: 'audio/mp4' }); }, function (e) { throw e.kind ? e : apiErr('result'); });
  }
  function fetchPart(part) {
    var j = S.job;
    var go = function () { if (!S.dl || !S.dl[part]) throw apiErr('result'); return getBlob(S.dl[part]); };
    try {
      return go().catch(function () {   // 簽名網址過期了：再拿一次新的
        return box('/jobs/' + j.id).then(function (r) { if (S) S.dl = r.j.downloads || null; return go(); });
      });
    } catch (e) {
      return box('/jobs/' + j.id).then(function (r) { if (S) S.dl = r.j.downloads || null; return go(); });
    }
  }
  function fetchResult() {
    if (!S || !S.job) return;
    var j = S.job;
    S.result = { loading: true }; paintJob();
    fetchPart('mix').then(function (blob) {
      if (!S || !S.job || S.job.id !== j.id) return;
      S.result = { mix: blob, vocals: null, seconds: j.result && j.result.seconds, jobId: j.id };
      S.view = 'result'; render(); say('做好了，按播放聽聽看');
    }, function (e) {
      if (!S) return;
      S.result = null; S.err = e.kind === 'offline' ? apiErr('lost') : apiErr('result'); S.view = 'job'; render();
    });
  }
  function cancelJob() {
    if (!S) return;
    if (S.upload) {
      S.upload.cancelled = true;   // 還在建立工作、或兩個檔案之間：後面的步驟看到這個就不做了，已經建立的工作會從信箱拿掉
      if (S.xhr) { try { S.xhr.abort(); } catch (e) { /* 略過 */ } S.xhr = null; }
      S.upload = null; wakeOff(); S.view = 'home'; S.note = '停了：沒有放進信箱，傳到一半的檔案也會刪掉。'; render(); say('已經停了'); return;
    }
    var j = S.job;
    clearTimeout(S.poll);
    S.job = null; lsSet({ job: undefined });
    S.view = 'home'; S.note = j && j.status === 'running' ? '已經取消了：電腦下一次回報進度時就會停，信箱裡的檔案也刪了。' : '已經從信箱拿掉了，檔案也刪了。'; render();
    if (j && j.id) box('/jobs/' + j.id, { method: 'DELETE' }).then(function () { refresh(false); }, function () { if (S) { S.note = '現在連不到雲端信箱：沒有取消成功，等一下再按一次。'; render(); } });
  }
  function deleteBoxJob(id, after) {
    return box('/jobs/' + id, { method: 'DELETE' }).then(function () { if (after) after(); refresh(false); }, function () { if (S) { S.note = '現在連不到雲端信箱，等一下再試。'; render(); } });
  }
  function save() {
    if (!S || !S.result || !S.result.mix || S.saved || S.saving) return;
    S.saving = true; paintResult();
    var m = S.meta || {}, j = S.job || {}, res = j.result || {};
    var rec = { id: 'cover_' + Date.now().toString(36), title: m.title || j.title || '翻唱', characterId: m.charId || '', characterName: m.charName || '',
      mode: (j.opts && j.opts.mode) || m.mode, semitones: res.semitonesUsed != null ? res.semitonesUsed : m.semi, engine: (j.opts && j.opts.engine) || m.engine, rvcModel: (j.opts && j.opts.rvcModel) || '',
      seconds: res.seconds || S.result.seconds || null, size: S.result.mix.size, createdAt: Date.now(), private: true, source: 'pc-studio', origin: j.origin || 'phone', blob: S.result.mix };
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) { /* 略過 */ }
    dbPut('covers', rec).then(function () {
      if (!S) return;
      S.saving = false; S.saved = rec.id;
      loadCovers();
      lsSet({ job: undefined });
      paintResult(); say('已存在這台裝置');
      // 存好了：請信箱把這個工作和檔案刪掉
      if (j.id) box('/jobs/' + j.id, { method: 'DELETE' }).then(function () { if (S) { S.boxGone = true; paintResult(); } }, function () { /* 信箱 7 天後也會自己清 */ });
    }, function (e) {
      if (!S) return;
      S.saving = false;
      S.saveErr = e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message))) ? '這台裝置的空間不夠，這首沒存起來。刪幾首舊的再試。' : '沒有存成功，再按一次試試。';
      paintResult();
    });
  }
  function loadCovers() {
    return dbAll('covers').then(function (l) {
      var list = (l || []).sort(function (a, b) { return b.createdAt - a.createdAt; });
      if (S) { S.covers = list; if (S.view === 'home') paintLib(); }
      return list;
    }, function () { return []; });
  }
  // 上傳時讓螢幕保持亮著：iPhone 鎖螢幕或切走，網頁的上傳就會被停掉
  function wakeOn() {
    try {
      var n = window.top.navigator || navigator;
      if (WL || !n.wakeLock || !n.wakeLock.request) return;
      n.wakeLock.request('screen').then(function (l) { if (S && S.upload) WL = l; else { try { l.release(); } catch (e) { /* 略過 */ } } }, function () { /* 拿不到就算了：畫面上有寫先別鎖螢幕 */ });
    } catch (e) { /* 略過 */ }
  }
  function wakeOff() { if (WL) { try { WL.release(); } catch (e) { /* 略過 */ } WL = null; } }
  function cloudNote(where) {
    if (cloudFn) return where === 'home' ? '急著聽？雲端（ElevenLabs）現在就能做一小段（會花 credits）。' : '急著聽？可以改用雲端（ElevenLabs，會花 credits）。';
    return '在 iPhone 上直接用 ElevenLabs 翻唱的功能還在做。現在可以先到「試唱實驗」聽聽 TA 換聲唱起來怎麼樣（用的是試唱實驗自己的歌，不是這首）。';
  }
  function cloudBtn() { return '<button type="button" class="ypc-ghost" data-a="cloud">' + (cloudFn ? '改用雲端' : '去試唱實驗') + '</button>'; }
  function cloud() {
    var reason = S && S.err ? S.err.kind : S && S.st && !pcOf(S.st).online ? 'pc_off' : '';
    var ev; try { ev = new CustomEvent('yw-pcstudio-cloud', { cancelable: true, detail: { reason: reason } }); } catch (e) { ev = null; }
    if (cloudFn) { close(); try { cloudFn({ reason: reason }); } catch (e) { /* 略過 */ } return; }
    if (ev && !document.dispatchEvent(ev)) { close(); return; }
    close();
    try {
      var OS = window.WarmthOS;
      if (OS && OS.nav) OS.nav(new URL('os/SingLab.html', document.baseURI).href, {});
    } catch (e) { /* 外殼還沒好 */ }
  }

  // ---------------------------------------------------------------- 事件
  function onClick(e) {
    if (!S) return;
    if (e.target === S.root) { close(); return; }
    if (S.askEl && e.target === S.askEl) { askClose(); return; }
    var b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    var a = b.getAttribute('data-a'), v = b.getAttribute('data-v');
    switch (a) {
      case 'close': close(); break;
      case 'ask-no': askClose(); break;
      case 'ask-yes': { var fn = S.askFn; askClose(); if (fn) fn(); break; }
      case 'retry': refresh(true); break;
      case 'cloud': cloud(); break;
      case 'char': S.charId = v; S.semi = null; S.ref = null; S.refErr = ''; render(); loadRef(); break;
      case 'orig': S.orig = v; S.semi = null; render(); break;
      case 'semi': {
        var cur = semiValue(); cur = cur === 'auto' ? 0 : +cur;
        S.semi = Math.max(-12, Math.min(12, cur + (+v))); render(); break;
      }
      case 'semi-reset': S.semi = null; render(); break;
      case 'engine': S.engine = v === 'seedvc' ? 'seedvc' : 'rvc'; S.rvcModel = v === 'seedvc' ? '' : v; render(); break;
      case 'mkref': makeRef(); break;
      case 'playref': if (S.ref) { playBlob('ref:' + S.ref.charId, S.ref.blob); paintSoon(); } break;
      case 'go': submit(v === 'full' ? 'full' : 'preview'); break;
      case 'stop': cancelJob(); break;
      case 'back': S.view = 'home'; S.err = null; S.job = null; refresh(false); render(); break;
      case 'again': S.view = 'home'; S.job = null; S.result = null; S.err = null; refresh(false); render(); break;
      case 'full': if (S.song) submit('full'); else { S.view = 'home'; render(); } break;
      case 'play': if (S.result) { var blob = S.part === 'vocals' ? S.result.vocals : S.result.mix; if (blob) { playBlob('res:' + S.result.jobId + ':' + S.part, blob); paintSoon(); } } break;
      case 'part': switchPart(v); break;
      case 'save': save(); break;
      case 'retryres': S.err = null; fetchResult(); break;
      case 'bopen': { var jb = ((S.st && S.st.jobs) || []).filter(function (x) { return x.id === v; })[0]; if (jb) openJob(jb); break; }
      case 'bdel': {
        var jd = ((S.st && S.st.jobs) || []).filter(function (x) { return x.id === v; })[0];
        if (!jd) break;
        var live = jd.status === 'queued' || jd.status === 'running' || jd.status === 'uploading';
        ask(live ? '取消「' + jd.title + '」？' : '從信箱刪掉「' + jd.title + '」？',
          live ? (jd.status === 'running' ? '電腦下一次回報進度時就會停，信箱裡的檔案也會刪掉。' : '還沒開始做，拿掉之後信箱裡的檔案也會刪掉。') : jd.status === 'done' ? '還沒存的話，刪了就聽不到了。' : '信箱裡的紀錄和檔案都會刪掉。',
          live ? '取消這首' : '刪掉', function () { deleteBoxJob(v, function () { if (lsGet().job && lsGet().job.id === v) lsSet({ job: undefined }); say('刪掉了'); }); }, b);
        break;
      }
      case 'libplay': {
        var it = S.covers.filter(function (x) { return x.id === v; })[0];
        if (it) { playBlob('lib:' + it.id, it.blob); paintSoon(); }
        break;
      }
      case 'libdel': {
        var it2 = S.covers.filter(function (x) { return x.id === v; })[0];
        if (!it2) break;
        ask('刪掉「' + it2.title + '」？', '只存在這台裝置，刪了就找不回來。', '刪掉', function () {
          if (P.id === 'lib:' + v) stopAudio();
          dbDel('covers', v).then(loadCovers).then(function () { say('刪掉了'); });
        }, b);
        break;
      }
    }
  }
  function ask(title, text, yes, fn, from) {
    if (!S) return;
    askClose(true);
    var w = el('div', 'ypc-askw');
    w.innerHTML = '<div class="ypc-ask" role="alertdialog" aria-modal="true" aria-labelledby="ypc-ask-t" aria-describedby="ypc-ask-p"><h3 id="ypc-ask-t">' + esc(title) + '</h3><p id="ypc-ask-p">' + esc(text) + '</p>' +
      '<div class="ypc-row"><button type="button" class="ypc-ghost" data-a="ask-no">先不要</button><button type="button" class="danger" data-a="ask-yes">' + esc(yes) + '</button></div></div>';
    S.card.appendChild(w);
    S.askFn = fn; S.askFrom = from || null; S.askEl = w;
    setTimeout(function () { var n = w.querySelector('[data-a=ask-no]'); if (n) try { n.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 30);
  }
  function askClose(quiet) {
    if (!S || !S.askEl) return;
    var w = S.askEl, from = S.askFrom;
    S.askEl = null; S.askFn = null; S.askFrom = null;
    if (w.parentNode) w.parentNode.removeChild(w);
    if (!quiet && from && from.isConnected) try { from.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  function paintSoon() { setTimeout(function () { paintPlayer(); paintLib(); }, 0); }
  function switchPart(p) {
    if (!S || !S.result || (p !== 'mix' && p !== 'vocals') || p === S.part) return;
    var wasPlaying = !!(P.el && !P.el.paused), t = P.el ? P.el.currentTime : 0;
    S.part = p;
    // 換軌：同一個播放器（已經在點擊裡播過）接著從同一個秒數播
    var go = function (blob) {
      if (!S || !S.result || S.part !== p) return;
      paintResult();
      if (wasPlaying && blob) playBlob('res:' + S.result.jobId + ':' + p, blob, t);
    };
    if (p === 'vocals' && !S.result.vocals) {
      if (!S.job || S.boxGone) { S.part = 'mix'; say('信箱裡的檔案已經刪了，只剩混好的版本。'); paintResult(); return; }
      stopAudio();
      S.result.vocalsLoading = true; paintResult();
      fetchPart('vocals').then(function (b) { if (!S || !S.result) return; S.result.vocals = b; S.result.vocalsLoading = false; go(b); },
        function () { if (!S || !S.result) return; S.result.vocalsLoading = false; S.part = 'mix'; say('只聽人聲的版本拿不到。'); paintResult(); });
      return;
    }
    stopAudio();
    go(p === 'vocals' ? S.result.vocals : S.result.mix);
  }
  function onChange(e) {
    if (!S) return;
    var t = e.target;
    if (t.matches('[data-f=song]')) { pickSong(t.files && t.files[0]); t.value = ''; }
    else if (t.matches('[data-f=ownref]')) { useOwnRef(t.files && t.files[0]); t.value = ''; }
    else if (t.matches('[data-f=personal]')) { S.personal = !!t.checked; paintActs(); }
    else if (t.matches('[data-f=pstart]')) { S.pstart = +t.value; }
    else if (t.matches('[data-f=seek]')) { if (P.el && isFinite(P.el.duration)) P.el.currentTime = +t.value * P.el.duration / 1000; }
  }
  function onInput(e) {
    if (!S) return;
    var t = e.target;
    if (t.matches('[data-f=pstart]')) { S.pstart = +t.value; var l = S.card.querySelector('#ypc-pst'); if (l) l.textContent = mmss(S.pstart) + ' – ' + mmss(S.pstart + 30); }
    else if (t.matches('[data-f=seek]')) { if (P.el && isFinite(P.el.duration)) { P.el.currentTime = +t.value * P.el.duration / 1000; paintTime(); } }
  }

  // ---------------------------------------------------------------- 畫面
  function setSub(t) { var s = S && S.card.querySelector('#ypc-sub'); if (s) s.textContent = t; }
  function render() {
    if (!S) return;
    var h = '';
    if (S.view === 'setup') h = viewSetup();
    else if (S.view === 'check') h = pathSvg('check') + '<p class="ypc-state">正在看雲端信箱…</p>';
    else if (S.view === 'offline') h = viewOffline();
    else if (S.view === 'home') h = viewHome();
    else if (S.view === 'job') h = viewJob();
    else if (S.view === 'result') h = viewResult();
    var keep = S.body.scrollTop;
    S.body.innerHTML = h;
    S.body.scrollTop = S.view === S.lastView ? keep : 0;
    S.lastView = S.view;
    setSub('在你的電腦上，把歌換成 TA 的聲音');
    if (S.view === 'job') paintJob();
    if (S.view === 'result') paintResult();
    if (S.view === 'home') paintLib();
  }
  function viewSetup() {
    var e = S.err || {}, out = pathSvg('bad');
    if (e.kind === 'nologin') {
      out += '<p class="ypc-state"><span class="bad">要先登入餘溫帳號</span></p>' +
        '<div class="ypc-note">雲端信箱放在你自己的 Supabase 專案裡，只有你的帳號讀得到，所以要先登入（不是示範帳號）。電腦上的錄音室也要用<b>同一個帳號</b>登入一次。' + (e.msg ? '<br>信箱說這台裝置的登入不能用了（可能過期）：登出再登入一次。' : '') + '</div>';
    } else if (e.code === 'not_allowed') {
      out += '<p class="ypc-state"><span class="bad">這個帳號不能用這個信箱</span></p>' +
        '<div class="ypc-note">雲端信箱只收架信箱時填在 <b>STUDIO_USERS</b> 的那個餘溫帳號。這台裝置現在登入的是別的帳號：換回你自己的帳號登入，或到 Supabase → Edge Functions → Secrets 把這個帳號的 email 加進 STUDIO_USERS。</div>';
    } else if (e.code === 'no_users') {
      out += '<p class="ypc-state"><span class="bad">雲端信箱還差一步</span></p>' +
        '<div class="ypc-note">還沒設定誰能用這個信箱（不設的話，任何人在餘溫註冊一個帳號都能把檔案塞進你的 Supabase）。<ol><li>Supabase → <b>Edge Functions</b> → <b>Secrets</b>。</li><li>新增一個名字 <b>STUDIO_USERS</b>、值填你登入餘溫的 email，存檔。</li></ol>不用重新部署，存好回來按「再試一次」。</div>' +
        '<div class="ypc-row end"><a class="ypc-link" href="' + INSTALL + '" target="_blank" rel="noopener">打開安裝說明</a></div>';
    } else {
      out += '<p class="ypc-state"><span class="bad">雲端信箱還沒架好</span></p>' +
        '<div class="ypc-note">' + (e.msg ? esc(e.msg) + '<br>' : '') + '要在你的 Supabase 做三件事（大約 5 分鐘，只要做一次）：<ol><li>SQL Editor 貼上 <b>setup.sql</b>、按 Run。</li><li>Edge Functions 部署 <b>studio</b> 函式（關掉 JWT 驗證）。</li><li>Edge Functions → Secrets 加 <b>STUDIO_USERS</b>＝你的 email。</li></ol>步驟寫在安裝說明裡。</div>' +
        '<div class="ypc-row end"><a class="ypc-link" href="' + INSTALL + '" target="_blank" rel="noopener">打開安裝說明</a></div>';
    }
    return out + '<button type="button" class="ypc-go" data-a="retry">再試一次</button>' +
      '<div class="ypc-note">' + cloudNote('setup') + '</div>' +
      '<div class="ypc-row">' + cloudBtn() + '</div>';
  }
  function viewOffline() {
    var e = S.err || {};
    return pathSvg('bad') + '<p class="ypc-state"><span class="bad">' + (e.kind === 'offline' ? '連不上雲端信箱' : '雲端信箱暫時有問題') + '</span></p>' +
      '<div class="ypc-note">' + (e.kind === 'offline' ? '這台 iPhone 現在好像沒有網路，或 Supabase 暫時連不上。等網路好了再試一次。'
        : esc(e.msg || '信箱回了錯誤（' + (e.status || e.kind) + '）。') + '等一下再試；一直這樣的話，到 Supabase 後台看「studio」函式的紀錄（Logs）。') + '</div>' +
      '<button type="button" class="ypc-go" data-a="retry">再試一次</button>' +
      '<div class="ypc-note">' + cloudNote('offline') + '</div><div class="ypc-row">' + cloudBtn() + '</div>';
  }
  function pcBlock(st) {
    var p = pcOf(st), i = p.info || {}, g = i.gpu;
    var gpu = g && g.name ? '　' + esc(g.name) + (g.vramMB ? '（' + Math.round(g.vramMB / 1024) + ' GB）' : '') : '';
    if (!p.seen) {
      return pathSvg('away') + '<p class="ypc-state">還沒有電腦來過信箱</p>' +
        '<div class="ypc-note">在家裡的電腦裝好「餘溫錄音室」，用<b>同一個餘溫帳號</b>登入一次，之後電腦一開機就會自己來拿。現在也可以先放進信箱，電腦第一次開機就會開始做。<div class="ypc-row end" style="margin-top:4px"><a class="ypc-link" href="' + INSTALL + '" target="_blank" rel="noopener">電腦的安裝說明</a></div></div>';
    }
    if (p.online) {
      return pathSvg(i.busy ? 'busy' : 'ok') + '<p class="ypc-state"><b>家裡的電腦開著</b>' + gpu + (i.busy ? '　正在做一首' : '') + '</p>' +
        (i.ready === false ? '<div class="ypc-note warn" role="alert">電腦的錄音室還沒準備好（模型沒裝好）：在電腦上重新執行安裝。</div>' : '');
    }
    return pathSvg('away') + '<p class="ypc-state">電腦上次開機：<b>' + esc(ago(p.lastSeen)) + '</b>' + gpu + '</p>' +
      '<div class="ypc-note">家裡的電腦現在沒開。放進信箱的歌，<b>電腦開機、錄音室啟動後才會開始做</b>；做好就放回信箱，下次打開這裡就聽得到。</div>';
  }
  var BOXSTATE = { uploading: '還沒傳完', queued: '等電腦開機', running: '電腦正在做', done: '做好了', failed: '沒做成' };
  function boxList(st) {
    var l = ((st && st.jobs) || []).filter(function (x) { return x.status !== 'uploading'; });
    if (!l.length) return '';
    var online = pcOf(st).online;
    return '<section class="ypc-sec"><h3 class="ypc-h">信箱裡<small>7 天後自動刪掉</small></h3><ul class="ypc-lib ypc-box">' + l.map(function (x) {
      var stx = x.status === 'queued' && online ? '排隊中，馬上開始' : BOXSTATE[x.status] || x.status;
      if (x.status === 'running' && x.progress && STAGE_NOW[x.progress.stage]) stx = '電腦正在' + STAGE_NOW[x.progress.stage].replace(/^換成/, '換成');
      return '<li><button type="button" class="pp' + (x.status === 'done' ? ' on' : '') + '" data-a="bopen" data-v="' + esc(x.id) + '" aria-label="' + (x.status === 'done' ? '聽' : '看') + ' ' + esc(x.title) + '">' + (x.status === 'done' ? IC.play : '<i class="dot ' + x.status + '"></i>') + '</button>' +
        '<span class="t"><b>' + esc(x.title) + '</b><small>' + esc(stx) + '　' + (x.origin === 'pc' ? '電腦上做的　' : '') + (x.opts.mode === 'preview' ? '試聽' : '整首') + (x.opts.charName ? '・' + esc(x.opts.charName) : '') +
        (x.status === 'failed' && x.error ? '<br>' + esc(x.error.msg) : '') + '</small></span>' +
        '<button type="button" class="del" data-a="bdel" data-v="' + esc(x.id) + '" aria-label="' + (x.status === 'done' || x.status === 'failed' ? '刪掉 ' : '取消 ') + esc(x.title) + '">' + IC.del + '</button></li>';
    }).join('') + '</ul></section>';
  }
  function viewHome() {
    var st = S.st || {}, c = curChar(), p = pcOf(st);
    var out = pcBlock(st);
    if (S.note) { out += '<div class="ypc-note">' + esc(S.note) + '</div>'; S.note = ''; }
    if (S.err && S.err.kind === 'refused') out += '<div class="ypc-note warn" role="alert">' + esc(S.err.msg) + '</div>';
    if (S.err && S.err.kind === 'gone') out += '<div class="ypc-note warn" role="alert">信箱裡找不到剛剛那個工作了（可能刪掉或過期了）。再送一次就好。</div>';
    out += boxList(st);

    // 1 歌
    out += '<section class="ypc-sec"><h3 class="ypc-h">歌<small>從「檔案」選，mp3、m4a、wav、flac 都可以</small></h3>' +
      '<label class="ypc-file"><span class="ic">' + IC.file + '</span><span class="t">' +
      (S.song ? '<b>' + esc(S.song.name) + '</b><small>' + (S.song.seconds ? mmss(S.song.seconds) + '　' : '') + mb(S.song.size) + '　換一首</small>' : '<b>選一首歌</b><small>Apple Music、Spotify 的歌拿不到檔案</small>') +
      '</span><input data-f="song" type="file" accept="audio/*,.mp3,.m4a,.wav,.aac,.aif,.aiff,.caf,.flac,.ogg,.opus" aria-label="選一首歌"></label>' +
      (S.songErr ? '<div class="ypc-note warn">' + esc(S.songErr) + '</div>' : '') + '</section>';

    // 2 誰來唱
    var rvc = rvcModels();
    out += '<section class="ypc-sec"><h3 class="ypc-h">誰來唱</h3>';
    if (rvc.length) {
      out += '<div class="ypc-seg" role="group" aria-label="換聲方式" style="margin-bottom:10px"><button type="button" data-a="engine" data-v="seedvc" aria-pressed="' + (S.engine === 'seedvc') + '">角色的聲音</button>' +
        rvc.map(function (m) { return '<button type="button" data-a="engine" data-v="' + esc(m) + '" aria-pressed="' + (S.engine === 'rvc' && S.rvcModel === m) + '">RVC：' + esc(m) + '</button>'; }).join('') + '</div>';
    }
    if (S.engine === 'rvc') {
      out += '<p class="ypc-p">用你放在電腦上的 RVC 模型「<b>' + esc(S.rvcModel) + '</b>」換聲，不需要參考音。</p>';
    } else if (S.chars === null) {
      out += '<p class="ypc-p">讀取角色…</p>';
    } else if (!S.chars.length) {
      out += '<div class="ypc-note">還沒有角色設定雲端聲音。到「我的 → 通知與聲音 → 聲音與通話」幫 TA 選一個 ElevenLabs 聲音，就能用 TA 的聲音唱。</div>';
    } else {
      out += '<div class="ypc-cast" role="group" aria-label="選角色">' + S.chars.map(function (x) {
        var n = esc(String(x.name || '?').slice(0, 1));
        return '<button type="button" class="ypc-who" data-a="char" data-v="' + esc(x.id) + '" aria-pressed="' + (x.id === S.charId) + '"><span class="ypc-av">' + (x.avatar ? '<img src="' + esc(x.avatar) + '" alt="">' : n) + '</span><span>' + esc(x.name) + '</span></button>';
      }).join('') + '</div>';
      if (c) {
        var r = S.ref;
        var rtext = S.refBusy ? '正在用 TA 的聲音念一段參考音…'
          : r ? '參考音：<b>' + (r.source === 'file' ? '你選的檔案' : 'TA 念的一段') + '</b>' + (r.seconds ? '・' + Math.round(r.seconds) + ' 秒' : '')
          : '換聲要一段 TA 的參考音：第一次會用 TA 的 ElevenLabs 聲音念大約 20 秒（約 100 credits，之後重用）。';
        out += '<div class="ypc-ref"><p>' + rtext + '</p><div class="ypc-row">' +
          (r ? '<button type="button" class="ypc-mini" data-a="playref" aria-label="聽參考音">' + (playing('ref:' + r.charId) ? '停' : '聽') + '</button>' : '') +
          (!S.refBusy ? '<button type="button" class="ypc-mini" data-a="mkref">' + (r ? '重念一次' : '念一段') + '</button>' : '') +
          '<label class="ypc-mini" style="display:grid;place-items:center">用自己的檔案<input data-f="ownref" type="file" accept="audio/*,.mp3,.m4a,.wav" aria-label="用自己的參考音檔"></label></div></div>' +
          (S.refErr ? '<div class="ypc-note warn">' + esc(S.refErr) + '</div>' : '');
      }
    }
    out += '</section>';

    // 3 音域
    var sg = suggest(genderOf(c), S.orig || 'auto'), sv = semiValue();
    out += '<section class="ypc-sec"><h3 class="ypc-h">音域<small>原唱是…</small></h3>' +
      '<div class="ypc-seg" role="group" aria-label="原唱是男生還是女生">' +
      [['f', '女生'], ['m', '男生'], ['auto', '讓電腦聽']].map(function (o) { return '<button type="button" data-a="orig" data-v="' + o[0] + '" aria-pressed="' + ((S.orig || 'auto') === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ypc-step"><button type="button" class="ypc-rd" data-a="semi" data-v="-1" aria-label="降一個半音"' + (sv !== 'auto' && sv <= -12 ? ' disabled' : '') + '>−</button>' +
      '<div class="val" aria-live="polite">' + esc(semiLabel(sv)) + '<small>' + (S.semi == null ? '建議' : '你調過') + '</small></div>' +
      '<button type="button" class="ypc-rd" data-a="semi" data-v="1" aria-label="升一個半音"' + (sv !== 'auto' && sv >= 12 ? ' disabled' : '') + '>＋</button></div>' +
      (S.semi == null ? '' : '<button type="button" class="ypc-reset" data-a="semi-reset">回到建議</button>') +
      '<p class="ypc-why">' + esc(S.semi == null ? sg.why : (sv % 12 ? '不是 12 的倍數：伴奏也會一起移調（移太多鼓聲會有點糊）。' : '只移人聲，伴奏不動。')) + '</p></section>';

    // 4 試聽哪一段
    if (S.song && S.song.seconds && S.song.seconds > 35) {
      var max = Math.floor(S.song.seconds - 30), ps = S.pstart == null ? Math.round(S.song.seconds * 0.4) : S.pstart;
      out += '<section class="ypc-sec"><h3 class="ypc-h">試聽哪 30 秒</h3><input class="ypc-range" data-f="pstart" type="range" min="0" max="' + max + '" step="1" value="' + ps + '" aria-label="試聽片段從哪裡開始">' +
        '<div class="ypc-rl"><span>0:00</span><span id="ypc-pst">' + mmss(ps) + ' – ' + mmss(ps + 30) + '</span><span>' + mmss(S.song.seconds) + '</span></div></section>';
    }

    // 5 只供個人聆聽＋送出
    out += '<label class="ypc-chk"><input data-f="personal" type="checkbox"' + (S.personal ? ' checked' : '') + '><span><b>只供個人聆聽</b><small>做好的歌只存在這台裝置、只給我自己聽：不分享、不下載。市售歌的詞曲和錄音都是別人的。</small></span></label>' +
      '<div class="ypc-acts" id="ypc-acts"></div>';
    if (p.seen && !p.online) out += '<div class="ypc-row"><span class="ypc-why grow" style="margin:0">' + cloudNote('home') + '</span>' + cloudBtn() + '</div>';

    // 6 收藏
    out += '<section class="ypc-sec" style="margin-top:22px"><h3 class="ypc-h">TA 的聲音版<small>只在這台裝置</small></h3><ul class="ypc-lib" id="ypc-lib"></ul></section>' +
      '<div class="ypc-foot"><span>歌和參考音只放進你自己的 Supabase 私人信箱（只有你的帳號讀得到），電腦做完就刪，7 天後全部刪。</span></div>';
    setTimeout(paintActs, 0);
    return out;
  }
  function paintActs() {
    if (!S || S.view !== 'home') return;
    var bx = S.card.querySelector('#ypc-acts');
    if (!bx) return;
    var ok = canSubmit(), long = S.song && S.song.seconds && S.song.seconds > 600 + 1, online = pcOf(S.st).online;
    var why = !S.song ? '先選一首歌' : S.engine === 'seedvc' && !curChar() ? '先選角色' : S.engine === 'seedvc' && !S.ref ? '先準備 TA 的參考音' : !S.personal ? '勾選「只供個人聆聽」才能送出' : '';
    bx.innerHTML = '<button type="button" class="ypc-go" data-a="go" data-v="preview"' + (ok ? '' : ' disabled') + '>' + (online ? '先試聽 30 秒' : '放進信箱：試聽 30 秒') + '</button>' +
      '<button type="button" class="ypc-ghost" data-a="go" data-v="full"' + (ok && !long ? '' : ' disabled') + '>整首</button>' +
      (why ? '<p class="ypc-why" style="grid-column:1/-1;margin:0">' + why + '</p>' : long ? '<p class="ypc-why" style="grid-column:1/-1;margin:0">這首超過 10 分鐘，只能先試聽 30 秒。</p>' : '');
  }
  function paintLib() {
    if (!S) return;
    var ul = S.card.querySelector('#ypc-lib');
    if (!ul) return;
    if (!S.covers.length) { ul.innerHTML = '<li class="ypc-empty" style="border:0">還沒有存過。做好一首、按「存起來」，就會在這裡。</li>'; return; }
    ul.innerHTML = S.covers.map(function (x) {
      var on = playing('lib:' + x.id);
      return '<li><button type="button" class="pp" data-a="libplay" data-v="' + esc(x.id) + '" aria-label="' + (on ? '暫停' : '播放') + ' ' + esc(x.title) + '">' + (on ? IC.pause : IC.play) + '</button>' +
        '<span class="t"><b>' + esc(x.title) + '</b><small>' + esc(x.characterName || 'TA') + ' 的聲音版　' + (x.mode === 'preview' ? '試聽　' : '') + (x.seconds ? mmss(x.seconds) + '　' : '') + mb(x.size || 0) + '</small></span>' +
        '<button type="button" class="del" data-a="libdel" data-v="' + esc(x.id) + '" aria-label="刪掉 ' + esc(x.title) + '">' + IC.del + '</button></li>';
    }).join('');
  }
  function viewJob() {
    var m = S.meta || {};
    return pathSvg('busy') + '<div class="ypc-chain" id="ypc-chain"></div><p class="ypc-now" id="ypc-now"></p><p class="ypc-sub" id="ypc-subl"></p>' +
      '<div class="ypc-bar" id="ypc-bar" hidden><i></i></div>' +
      '<div class="ypc-note" id="ypc-jnote"></div>' +
      '<div class="ypc-row" id="ypc-jacts"></div>' +
      '<p class="ypc-why" style="text-align:center">' + esc(m.title || '') + (m.charName ? '　·　' + esc(m.charName) : '') + (m.mode === 'preview' ? '　·　試聽 30 秒' : m.mode === 'full' ? '　·　整首' : '') + '</p>';
  }
  var STAGE_NOW = { upload: '放進雲端信箱', wait: '等電腦開機', download: '把歌拿到電腦上', queue: '排隊', prepare: '準備', separate: '分離人聲和伴奏', convert: '換成 TA 的聲音', mix: '混音' };
  function paintJob() {
    if (!S || S.view !== 'job') return;
    var chain = S.card.querySelector('#ypc-chain'), now = S.card.querySelector('#ypc-now'), sub = S.card.querySelector('#ypc-subl'),
      bar = S.card.querySelector('#ypc-bar'), note = S.card.querySelector('#ypc-jnote'), acts = S.card.querySelector('#ypc-jacts');
    if (!chain) return;
    var j = S.job, up = S.upload, st = {}, cur = '', pg = (j && j.progress) || {}, online = pcOf(S.st).online;
    var path = S.card.querySelector('.ypc-path');
    if (up) { st.upload = 'run'; cur = 'upload'; }
    else if (j) {
      st.upload = 'done';
      if (j.status === 'queued') { st.wait = 'run'; cur = 'wait'; }
      else {
        st.wait = 'done';
        (pg.stages || []).forEach(function (s) { if (s.key !== 'prepare') st[s.key] = s.state === 'run' ? 'run' : s.state === 'done' ? 'done' : s.state === 'skip' ? 'skip' : s.state === 'fail' ? 'fail' : ''; });
        var prep = (pg.stages || [])[0];
        if (prep && prep.state === 'run') st.separate = 'run';
        if (j.status === 'running' && (!pg.stages || !pg.stages.length)) st.separate = 'run';
        if (j.status === 'running') cur = pg.stage && pg.stage !== 'queue' ? pg.stage : 'separate';
        if (j.status === 'running' && !STEPS.some(function (s) { return st[s[0]] === 'run'; })) {   // 電腦拿到了，還在準備：下一步亮起來
          var nx = ['separate', 'convert', 'mix'].filter(function (k) { return st[k] !== 'done' && st[k] !== 'skip'; })[0];
          if (nx) st[nx] = 'run';
        }
        if (j.status === 'failed') STEPS.forEach(function (s) { if (st[s[0]] === 'run') st[s[0]] = 'fail'; });
        if (j.status === 'done') { cur = ''; STEPS.forEach(function (s) { if (!st[s[0]] || st[s[0]] === 'run') st[s[0]] = 'done'; }); }
      }
    }
    if (path) path.setAttribute('data-s', j && j.status === 'failed' ? 'bad' : j && j.status === 'queued' && !online ? 'away' : 'busy');
    chain.innerHTML = STEPS.map(function (s) { return '<span class="n ' + (st[s[0]] || '') + '"><i></i>' + s[1] + '</span>'; }).join('');
    var showBar = false, frac = 0, text = '', subText = '';
    if (up) {
      frac = up.total ? up.loaded / up.total : 0; showBar = up.total > 0 && up.loaded > 0;
      text = STAGE_NOW.upload + '…';
      subText = (up.total ? mb(up.loaded) + ' / ' + mb(up.total) : '') + '　已經 ' + took((Date.now() - up.t0) / 1000);
    } else if (j) {
      if (j.status === 'failed') { text = '這次沒有做成'; }
      else if (j.status === 'done') { text = S.result && S.result.loading ? '做好了，正在從信箱拿回來…' : '做好了'; }
      else if (j.status === 'queued') { text = online ? '在信箱裡，電腦馬上會來拿' : '在信箱裡，等電腦開機'; subText = online ? '' : pcOf(S.st).seen ? '電腦上次開機：' + ago(pcOf(S.st).lastSeen) : '還沒有電腦來過信箱'; }
      else {
        text = (STAGE_NOW[cur] || '處理中') + '…';
        subText = (j.startedAt ? '電腦已經做了 ' + took((nowS() - j.startedAt) / 1000) : '') + (pg.eta ? '　大約還要 ' + took(pg.eta) : '');
        if (pg.frac != null) { showBar = true; frac = pg.frac; }
      }
    }
    now.textContent = text; sub.textContent = subText;
    bar.hidden = !showBar; if (showBar) bar.firstChild.style.width = Math.round(frac * 100) + '%';
    var n = '';
    if (j && j.status === 'failed' && j.error) n = '<b>' + esc(j.error.msg) + '</b>' + failHint(j.error.code) + (cloudFn ? '' : '<br>「去試唱實驗」只能先聽 TA 換聲的效果，不是這首歌。');
    else if (S.err && S.err.kind === 'lost') n = '<b>暫時連不上雲端信箱。</b>電腦那邊不受影響，網路好了就會接著顯示；也可以先關掉，下次打開會自己接上。';
    else if (S.err && S.err.kind === 'result') n = '<b>做好了，但結果沒拿回來。</b>按「再拿一次」。';
    else if (up) n = '<b>傳完之前先別鎖螢幕、別切到別的 App</b>（iPhone 會把網頁的上傳停掉）。歌和 TA 的參考音放進你自己的 Supabase 私人信箱（只有你的帳號讀得到），電腦做完就刪。';
    else if (j && j.status === 'queued' && !online) n = '家裡的電腦現在沒開：<b>電腦開機、錄音室啟動後才會開始做</b>。可以先關掉這個畫面，做好了下次打開就聽得到（信箱最多放 7 天）。' + (cloudFn ? '' : '<br>「去試唱實驗」只能先聽 TA 換聲唱起來怎麼樣（用的是實驗自己的歌，不是這首）；在 iPhone 上直接翻唱還在做。');
    else if (pg.note) n = esc(pg.note);
    else n = '可以先鎖螢幕或關掉這個畫面，電腦會繼續做；回來就會看到結果。';
    note.innerHTML = n; note.className = 'ypc-note' + (j && j.status === 'failed' ? ' warn' : '');
    var a = '';
    if (j && j.status === 'failed') a = '<button type="button" class="ypc-go" data-a="back" style="flex:1">回去改一下</button>' + cloudBtn();
    else if (S.err && S.err.kind === 'result') a = '<button type="button" class="ypc-go" data-a="retryres" style="flex:1">再拿一次</button>';
    else if (!(j && j.status === 'done')) a = (j && j.status === 'queued' && !online ? cloudBtn() : '') + '<span class="grow"></span><button type="button" class="ypc-ghost" data-a="stop">' + (up ? '停止' : '取消') + '</button>';
    if (acts.getAttribute('data-k') !== a) { acts.innerHTML = a; acts.setAttribute('data-k', a); }
  }
  function failHint(code) {
    var m = {
      vram: '<br>電腦的顯示卡記憶體不夠：關掉電腦上的遊戲或其他用顯示卡的程式，再試一次；先做 30 秒試聽比較省。',
      decode: '<br>換一個檔案試試（mp3、m4a 最穩）。',
      too_long: '<br>先試聽 30 秒，或選短一點的歌。',
      ref_short: '<br>按「重念一次」重新產生 TA 的參考音。',
      ref_bad: '<br>按「重念一次」重新產生 TA 的參考音。',
      disk: '<br>電腦的硬碟空間不夠：清一些空間再試。',
      engine_missing: '<br>在電腦上重新執行安裝。',
      not_ready: '<br>在電腦上重新執行安裝。',
      engine_failed: '<br>再試一次；一直這樣的話，把電腦上 WarmthStudio 資料夾裡的 last-error.txt 傳給 Claude。',
      timeout: '<br>歌太長或電腦太忙，先試聽 30 秒看看。',
      stale: '<br>電腦做到一半關機或睡著了。再送一次，電腦開著時別讓它睡著。',
      canceled_pc: ''
    };
    return m[code] || '';
  }
  function viewResult() {
    var m = S.meta || {}, j = S.job || {}, res = j.result || {};
    var semi = res.semitonesUsed != null ? res.semitonesUsed : m.semi;
    var mode = (j.opts && j.opts.mode) || m.mode;
    return '<div class="ypc-play"><button type="button" class="ypc-pp" data-a="play" id="ypc-pp" aria-label="播放">' + IC.play + '</button>' +
      '<div class="ypc-meta"><b>' + esc(m.title || j.title || '翻唱') + '</b><small>' + esc(m.charName || 'TA') + ' 的聲音版（你的歌換聲）</small>' +
      '<div class="ypc-tags"><span class="ypc-tag gold">只供個人聆聽</span>' + (j.origin === 'pc' ? '<span class="ypc-tag">電腦上做的</span>' : '') + (mode === 'preview' ? '<span class="ypc-tag">試聽 30 秒' + (res.previewStart != null ? '，從 ' + mmss(res.previewStart) : '') + '</span>' : '') +
      (semi && semi !== 'auto' ? '<span class="ypc-tag">' + esc(semiLabel(semi)) + '</span>' : '') + '</div></div></div>' +
      '<input class="ypc-seek" data-f="seek" type="range" min="0" max="1000" step="1" value="0" aria-label="播放位置">' +
      '<div class="ypc-time"><span id="ypc-t0">0:00</span><span id="ypc-t1">' + mmss(res.seconds || 0) + '</span></div>' +
      '<div class="ypc-seg" role="group" aria-label="聽哪一軌"><button type="button" data-a="part" data-v="mix" aria-pressed="' + (S.part === 'mix') + '">混音</button><button type="button" data-a="part" data-v="vocals" aria-pressed="' + (S.part === 'vocals') + '"' + (S.dl && !S.dl.vocals && !(S.result && S.result.vocals) ? ' disabled' : '') + '>只聽 TA 的人聲</button></div>' +
      '<div id="ypc-rnote"></div>' +
      '<div class="ypc-acts" id="ypc-racts" style="grid-template-columns:1fr 1fr"></div>' +
      '<div class="ypc-row end" style="margin-top:6px"><button type="button" class="ypc-link" data-a="again">再做一首</button></div>';
  }
  function paintResult() {
    if (!S || S.view !== 'result') return;
    var acts = S.card.querySelector('#ypc-racts'), note = S.card.querySelector('#ypc-rnote'), j = S.job || {};
    if (!acts) return;
    var mode = (j.opts && j.opts.mode) || (S.meta && S.meta.mode);
    var a = '';
    if (!S.saved) a += '<button type="button" class="ypc-go" data-a="save"' + (S.saving ? ' disabled' : '') + '>' + (S.saving ? '存起來中…' : '存起來') + '</button>';
    if (mode === 'preview') a += '<button type="button" class="' + (S.saved ? 'ypc-go' : 'ypc-ghost') + '" data-a="full"' + (S.song ? '' : ' disabled') + (S.saved ? ' style="grid-column:1/-1"' : '') + '>做整首</button>';
    else if (!S.saved) a += '<span></span>';
    acts.innerHTML = a;
    var n = '';
    if (S.saveErr) { n = '<div class="ypc-note warn" role="alert">' + esc(S.saveErr) + '</div>'; S.saveErr = ''; }
    else if (S.saved) n = '<div class="ypc-note"><b>已存在這台裝置（' + mb(S.result.mix.size) + '）。</b>在「TA 的聲音版」裡聽得到；' + (S.boxGone ? '信箱裡的檔案已經刪了。' : '') + '清除網站資料就會不見，這首不能分享或下載。</div>';
    else if (S.result && S.result.vocalsLoading) n = '<div class="ypc-note">正在從信箱拿只有人聲的版本…</div>';
    else if (mode === 'preview' && !S.song) n = '<div class="ypc-note">要做整首，回去重新選這首歌（剛剛關過畫面，選的檔案沒留著）。</div>';
    else n = '<div class="ypc-note">還在雲端信箱裡：按「存起來」放進這台裝置，信箱裡的就會刪掉（沒存的 7 天後也會刪）。</div>';
    note.innerHTML = n;
    S.card.querySelectorAll('[data-a=part]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === S.part)); });
    paintPlayer();
  }
  function paintPlayer() {
    if (!S) return;
    var pp = S.card.querySelector('#ypc-pp');
    if (pp && S.result) {
      var on = playing('res:' + S.result.jobId + ':' + S.part);
      pp.innerHTML = on ? IC.pause : IC.play; pp.setAttribute('aria-label', on ? '暫停' : '播放');
    }
    S.card.querySelectorAll('[data-a=playref]').forEach(function (b) { if (S.ref) b.textContent = playing('ref:' + S.ref.charId) ? '停' : '聽'; });
    paintLib(); paintTime();
  }
  function paintTime() {
    if (!S || S.view !== 'result' || !P.el || !S.result || P.id !== 'res:' + S.result.jobId + ':' + S.part) return;
    var d = P.el.duration, t = P.el.currentTime;
    var seek = S.card.querySelector('[data-f=seek]'), t0 = S.card.querySelector('#ypc-t0'), t1 = S.card.querySelector('#ypc-t1');
    if (seek && isFinite(d) && d > 0 && document.activeElement !== seek) seek.value = String(Math.round(1000 * t / d));
    if (t0) t0.textContent = mmss(t);
    if (t1 && isFinite(d)) t1.textContent = mmss(d);
  }

  // ---------------------------------------------------------------- 入口：?pcstudio 或 #pcstudio
  (function capture() {
    try {
      if (window.top !== window) return;
      var hit = /^#pcstudio\b/.test(location.hash || '') || /(^\?|&)pcstudio(=|&|$)/.test(location.search || '');
      if (!hit) return;
      var clean = function () {
        if (!/(^\?|&)pcstudio(=|&|$)/.test(location.search || '')) return;
        var q = (location.search || '').replace(/(^\?|&)pcstudio(=[^&]*)?/, '$1').replace(/^\?&/, '?').replace(/[?&]$/, '');
        try { history.replaceState(history.state, '', location.pathname + q + (location.hash || '')); } catch (e) { /* 略過 */ }
      };
      // 等外殼準備好：最多 5 分鐘（機器忙時外殼開機會慢）；停在登入畫面的時間不算。打開之後才清網址
      var spent = 0, STEP = 300;
      (function wait() {
        var OS = window.WarmthOS;
        if (document.querySelector('.yid-gate')) { setTimeout(wait, STEP); return; }
        if (OS && OS.visible) { open({}); clean(); return; }
        spent += STEP;
        if (spent < 5 * 60 * 1000) setTimeout(wait, STEP);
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
    setCloudFallback: function (fn) { cloudFn = typeof fn === 'function' ? fn : null; },
    covers: function () { return dbAll('covers').then(function (l) { return (l || []).map(function (x) { return { id: x.id, title: x.title, characterId: x.characterId, characterName: x.characterName, seconds: x.seconds, size: x.size, createdAt: x.createdAt, mode: x.mode, private: true }; }); }, function () { return []; }); },
    get state() { return S ? { view: S.view, job: S.job ? { id: S.job.id, status: S.job.status, stage: S.job.progress && S.job.progress.stage } : null, saved: !!S.saved, err: S.err ? S.err.kind : '' } : null; },
    _suggest: suggest, _semiLabel: semiLabel, _ago: ago
  };
})();
