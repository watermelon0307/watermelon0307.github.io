/* 餘溫 WARMTH · 多重身分（小號）的資料隔離層與用戶端（window.YWIdn）
 *
 * 三層：帳號（Supabase 登入、會員、虹幣、每日額度、付款與未成年消費保護，都在伺服器上以帳號計算）
 *       → 身分（伺服器的 warmth_identities，每個身分一個 identity_id）
 *       → 身分資料（各 App 存在這台裝置的 localStorage／IndexedDB）。
 *
 * 這支檔案必須是每一頁「第一個」執行的腳本。它做兩件事：
 * 1. 隔離：主身分沿用原本沒有前綴的鍵（舊資料原地不動）；其他身分的 localStorage 鍵自動變成 `idn:<id>:<原鍵>`，
 *    IndexedDB 的資料庫名稱變成 `<原名>~<id>`。「原本的資料」屬於帳號的第一個身分（伺服器的 is_origin，轉移主身分也不會變），所以轉移主身分不會讓資料對調。聊天、AI 記憶、角色、桌面、日記、寵物、存檔……全部各自一份。
 *    帳號層級的鍵（登入、語言、虹幣快取、裝置設定、身分清單本身）所有身分共用，見 SHARED。
 * 2. 用戶端：`YWIdn.rpc()` 呼叫伺服器的 warmth_idn_* 函式（伺服器驗證帳號與 identity_id，前端只是顯示）。
 *
 * 切換身分＝伺服器確認 → 換快取裡的目前身分 → 清掉暫存（sessionStorage）→ 液態玻璃轉場 → 整個 App 重新載入。
 * 重新載入會中止上一個身分還在跑的請求與計時器，所以 AI 回覆不會寫進別的身分。
 */
(function () {
  'use strict';
  if (window.YWIdn) return;
  var W = window, LS = null;
  try { LS = W.localStorage; } catch (e) { LS = null; }
  var P = W.Storage && Storage.prototype;
  if (!LS || !P) { W.YWIdn = { scope: '', state: function () { return null; }, active: function () { return null; }, online: function () { return false; } }; return; }

  var oGet = P.getItem, oSet = P.setItem, oRem = P.removeItem, oKey = P.key, oClear = P.clear;
  var lenD = Object.getOwnPropertyDescriptor(P, 'length');
  var rawLen = function () { return lenD.get.call(LS); };
  var rGet = function (k) { return oGet.call(LS, k); };
  var rSet = function (k, v) { return oSet.call(LS, k, v); };
  var rRem = function (k) { return oRem.call(LS, k); };
  var rKeys = function () { var a = [], n = rawLen(); for (var i = 0; i < n; i++) { var k = oKey.call(LS, i); if (k != null) a.push(k); } return a; };

  // 帳號層級：所有身分共用（登入、語言、介面密度與特效、虹幣與已購買的快取、裝置設定、開機引導、身分清單本身）
  var SHARED = /^(yowen_|yw\.idn|yw_ui$|yw_fx$|yw_asr_lang$|yw_call_|yw-home-hint$|warmth\.lang$|warmth\.coins$|warmth\.coinlog$|warmth\.owned$|warmth\.ui\.tone$|warmth\.lowpower$|warmth\.3d\.quality$|warmth\.install\.hint$|warmth\.intro\.|warmth\.acct\.|warmth\.cloud\.(on|asked|dev)$|yuwen\.onboarding|wos_mode$|sb-)/;
  var SKEY = 'yw.idn';

  function readState() { try { return JSON.parse(rGet(SKEY) || 'null'); } catch (e) { return null; } }
  function sessUser() { try { var j = JSON.parse(rGet('yowen_supabase_auth_v1') || 'null'); return (j && j.user && j.user.id) || ''; } catch (e) { return ''; } }
  function token() { try { var j = JSON.parse(rGet('yowen_supabase_auth_v1') || 'null'); return (j && j.access_token) || ''; } catch (e) { return ''; } }
  var LIVE = { active: 1, suspended: 1 };
  function findIn(st, id) { var L = (st && st.list) || []; for (var i = 0; i < L.length; i++) if (L[i].identity_id === id) return L[i]; return null; }

  // 上鎖的身分：伺服器只把「這台裝置用 PIN 解鎖過的目前身分」完整送來，其他的是遮蔽過的形狀（redacted:true）。
  // 快取也照做：不是這台裝置目前身分的上鎖身分，存進 localStorage 前一律遮蔽（切走之後不留在本機）。
  var SAFE = ['identity_id', 'is_primary', 'is_origin', 'status', 'has_pin', 'privacy', 'sort', 'pinned', 'created_at', 'deleted_at', 'purge_at'];
  function isLocked(d) { return !!(d && (d.has_pin || (d.privacy && d.privacy.lock))); }
  function pick(d) { var o = {}; SAFE.forEach(function (k) { if (d && k in d) o[k] = d[k]; }); return o; }
  function redact(d) {
    var o = pick(d);
    o.privacy = { lock: true, mode: (d && d.privacy && d.privacy.mode) || 'private' };
    o.nickname = null; o.handle = null; o.redacted = true;
    return o;
  }
  function scrub(st) {
    if (!st || !Array.isArray(st.list)) return st;
    var ch = false, L = st.list.map(function (d) { if (isLocked(d) && !d.redacted && d.identity_id !== st.active) { ch = true; return redact(d); } return d; });
    if (ch) st.list = L;
    return st;
  }
  // 這台裝置的解鎖憑證（只留目前身分的那一張；帳號層級的鍵，不分身分）
  var UKEY = 'yw.idn.unlock';
  function getTok() { try { var j = JSON.parse(rGet(UKEY) || 'null'); return j && j.t && j.id && j.acct === sessUser() ? j : null; } catch (e) { return null; } }
  function setTok(id, t) { try { if (id && t) rSet(UKEY, JSON.stringify({ acct: sessUser(), id: id, t: t })); } catch (e) { /* 略過 */ } }
  function dropTok() { try { rRem(UKEY); } catch (e) { /* 略過 */ } }

  // 這一頁用哪個身分的資料：只有快取屬於目前登入的帳號、而且目前身分還有效時才換；主身分＝沒有前綴
  var ST = readState();
  // 舊版留下的快取可能還有別的上鎖身分的完整資料：一載入就遮蔽、寫回去
  (function () { if (!ST || !Array.isArray(ST.list)) return; var b = JSON.stringify(ST.list); scrub(ST); if (JSON.stringify(ST.list) !== b) { try { rSet(SKEY, JSON.stringify(ST)); } catch (e) { /* 略過 */ } } })();
  var SCOPE = '';
  (function () {
    if (!ST || !ST.active || !ST.origin) return;
    var u = sessUser();
    if (!u || ST.acct !== u) return;
    var a = findIn(ST, ST.active);
    if (!a || !LIVE[a.status]) return;
    if (ST.active !== ST.origin) SCOPE = ST.active;
  })();
  var PFX = SCOPE ? 'idn:' + SCOPE + ':' : '';

  function shared(k) { return SHARED.test(k); }
  function map(k) { k = String(k); return (!SCOPE || shared(k)) ? k : PFX + k; }
  function visible(raw) {
    if (!SCOPE) return raw.indexOf('idn:') === 0 ? null : raw;
    if (raw.indexOf(PFX) === 0) return raw.slice(PFX.length);
    return shared(raw) ? raw : null;
  }
  function vKeys() { var a = [], L = rKeys(); for (var i = 0; i < L.length; i++) { var v = visible(L[i]); if (v != null) a.push(v); } return a; }

  // 小號：各 App 讀登入資料時，看到的暱稱是目前身分的暱稱（AI 才會用這個身分稱呼你）
  function sessionView(v) {
    if (!SCOPE || v == null) return v;
    var a = findIn(ST, SCOPE); if (!a || !a.nickname) return v;
    try { var s = JSON.parse(v); if (s && typeof s === 'object') { s.nick = a.nickname; s.identity = SCOPE; return JSON.stringify(s); } } catch (e) { /* 原樣 */ }
    return v;
  }

  P.getItem = function (k) {
    if (this !== LS) return oGet.call(this, k);
    if (String(k) === 'yowen_session') return sessionView(oGet.call(this, 'yowen_session'));
    return oGet.call(this, map(k));
  };
  P.setItem = function (k, v) { return oSet.call(this, this === LS ? map(k) : k, v); };
  P.removeItem = function (k) { return oRem.call(this, this === LS ? map(k) : k); };
  P.key = function (i) { if (this !== LS) return oKey.call(this, i); var a = vKeys(); return i >= 0 && i < a.length ? a[i] : null; };
  P.clear = function () {
    if (this !== LS) return oClear.call(this);
    // 只清這個身分自己的資料，不碰登入、其他身分與帳號層級的設定
    vKeys().forEach(function (k) { if (!shared(k)) rRem(map(k)); });
  };
  try { Object.defineProperty(P, 'length', { configurable: true, enumerable: true, get: function () { return this === LS ? vKeys().length : lenD.get.call(this); } }); } catch (e) { /* 舊瀏覽器 */ }

  // storage 事件（別的分頁或 iframe 改了資料）：只轉給看得到這個鍵的身分，鍵名去掉前綴
  var wrapped = new WeakMap();
  var oAdd = W.addEventListener, oRm = W.removeEventListener;
  function wrapFn(fn) {
    if (typeof fn !== 'function' && !(fn && typeof fn.handleEvent === 'function')) return fn;
    var w = wrapped.get(fn);
    if (w) return w;
    w = function (ev) {
      var call = function (e) { return typeof fn === 'function' ? fn.call(W, e) : fn.handleEvent(e); };
      var ss = null; try { ss = W.sessionStorage; } catch (x) { ss = null; }
      if (!ev || ev.key == null || (ev.storageArea && ev.storageArea === ss)) return call(ev);
      var v = visible(ev.key); if (v == null) return;
      if (v === ev.key) return call(ev);
      var e2; try { e2 = new StorageEvent('storage', { key: v, oldValue: ev.oldValue, newValue: ev.newValue, url: ev.url, storageArea: LS }); } catch (x) { e2 = ev; }
      return call(e2);
    };
    wrapped.set(fn, w); return w;
  }
  // 直接呼叫 addEventListener(…)（沒有 window. 前綴）時 this 是 undefined，當成 window
  W.addEventListener = function (t, fn, o) { var me = this || W; return oAdd.call(me, t, t === 'storage' && me === W ? wrapFn(fn) : fn, o); };
  W.removeEventListener = function (t, fn, o) { var me = this || W; return oRm.call(me, t, t === 'storage' && me === W && fn && wrapped.get(fn) || fn, o); };

  // IndexedDB：每個身分自己的資料庫（主身分沿用原名）
  var F = W.IDBFactory && IDBFactory.prototype;
  if (F) {
    var oOpen = F.open, oDel = F.deleteDatabase, oDbs = F.databases;
    var dbn = function (n) { return SCOPE ? String(n) + '~' + SCOPE : n; };
    F.open = function (n, v) { return arguments.length > 1 ? oOpen.call(this, dbn(n), v) : oOpen.call(this, dbn(n)); };
    F.deleteDatabase = function (n) { return oDel.call(this, dbn(n)); };
    if (oDbs) F.databases = function () {
      return oDbs.call(this).then(function (L) {
        return (L || []).filter(function (d) { var i = d.name.indexOf('~'); return SCOPE ? d.name.slice(-(SCOPE.length + 1)) === '~' + SCOPE : !/~[0-9a-f-]{36}$/.test(d.name); })
          .map(function (d) { return SCOPE ? { name: d.name.slice(0, -(SCOPE.length + 1)), version: d.version } : d; });
      });
    };
    W.__ywIdbRaw = { open: oOpen, del: oDel, dbs: oDbs };
  }

  // ---------------------------------------------------------------- 用戶端
  var subs = [];
  function emit() { subs.slice().forEach(function (f) { try { f(ST); } catch (e) { /* 略過 */ } }); }
  function save(st) { ST = scrub(st); try { rSet(SKEY, JSON.stringify(st)); } catch (e) { /* 空間不足時至少這次開著還能用 */ } emit(); }
  function conf() {
    var a = null;
    try { a = W.top !== W && W.top.YOWEN_AUTH_CONFIG ? W.top.YOWEN_AUTH_CONFIG : null; } catch (e) { a = null; }
    a = a || W.YOWEN_AUTH_CONFIG;
    if (!a || !a.supabaseUrl) return null;
    return { url: String(a.supabaseUrl).replace(/\/+$/, ''), key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') };
  }
  function online() { return !!(token() && sessUser() && conf()); }

  function rpc(name, args) {
    var c = conf(), t = token();
    if (!c || !t) { var e0 = new Error('IDN_AUTH: 登入雲端帳號後才能使用身分功能'); e0.code = 'IDN_AUTH'; return Promise.reject(e0); }
    return fetch(c.url + '/rest/v1/rpc/warmth_idn_' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + t },
      body: JSON.stringify(args || {})
    }).then(function (r) {
      return r.text().then(function (s) {
        var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
        if (r.ok) return j;
        var msg = (j && (j.message || j.msg || j.error_description || j.error)) || ('HTTP ' + r.status);
        var m = /^(IDN_[A-Z_]+)\s*:?\s*(.*)$/.exec(msg || '');
        var e = new Error(m ? (m[2] || m[1]) : msg);
        e.code = m ? m[1] : (r.status === 401 ? 'IDN_AUTH' : r.status === 404 ? 'IDN_MISSING' : 'IDN_NET');
        throw e;
      });
    }, function (e) { var e2 = new Error('連不上伺服器，請檢查網路後再試'); e2.code = 'IDN_NET'; e2.cause = e; throw e2; });
  }

  function nickNow() { try { var s = JSON.parse(rGet('yowen_session') || 'null'); return (s && s.nick) || null; } catch (e) { return null; } }
  function refresh() {
    var tk = getTok(), args = { p_nick: nickNow() };
    if (tk) args.p_unlock = tk.t;   // 有憑證才帶（伺服器還沒更新時也不會因為多一個參數失敗）
    return rpc('list', args).then(function (r) {
      var L = (r && r.identities) || [], prim = null, orig = null;
      if (tk && (!r || r.unlocked !== tk.id)) dropTok();   // 憑證失效（PIN 變更、過期）
      L.forEach(function (d) { if (d.is_primary) prim = d.identity_id; if (d.is_origin) orig = d.identity_id; });
      orig = orig || prim;
      var prev = ST && ST.acct === sessUser() ? ST : null;
      var act = prev && prev.active;
      var a = act && L.filter(function (d) { return d.identity_id === act; })[0];
      // 目前身分在別的裝置被封存或刪除了 → 回到預設身分（沒有就主身分），重新載入
      var fallback = (r && r.default_identity && L.some(function (d) { return d.identity_id === r.default_identity && LIVE[d.status]; })) ? r.default_identity : prim;
      if (!a || !LIVE[a.status]) act = fallback;
      // 目前身分有上鎖、伺服器卻送來遮蔽的形狀（這台裝置沒有有效的憑證）：沿用快取裡原本的完整資料，標記 relock，
      // 身分中心會請使用者輸入 PIN 重新解鎖（I.unlock）。快取裡也沒有就只能顯示「上鎖的身分」。
      var aSrv = findIn({ list: L }, act), relock = !!(aSrv && aSrv.redacted);
      if (relock) { var old = prev && findIn(prev, act); if (old && !old.redacted) L = L.map(function (d) { return d.identity_id === act ? Object.assign({}, old, pick(d)) : d; }); }
      var st = { acct: sessUser(), active: act, primary: prim, origin: orig, list: L, purged: (r && r.purged) || [], prefs: (r && r.prefs) || {}, default_identity: r && r.default_identity || null, previous_identity: r && r.previous_identity || null, max: (r && r.max) || 20, restore_days: (r && r.restore_days) || 30, active_identity: r && r.active_identity || null, relock: relock, at: Date.now() };
      save(st);
      // 已永久刪除的身分：清掉這台裝置上它的資料
      (st.purged || []).forEach(function (id) { purgeLocal(id); });
      var want = act === orig ? '' : act;
      if (want !== SCOPE && W.top === W) {
        // 防止來回重新載入：10 秒內只自動重載一次
        var last = 0; try { last = +sessionStorage.getItem('yw.idn.rl') || 0; } catch (e) { last = 0; }
        if (Date.now() - last > 10000) { try { sessionStorage.clear(); sessionStorage.setItem('yw.idn.rl', String(Date.now())); } catch (e) { /* 略過 */ } location.reload(); }
      }
      return st;
    });
  }

  // ---------------------------------------------------------------- 這台裝置上的身分資料
  function scopeKeys(id) {
    var isPrim = ST && id === ST.origin, p = 'idn:' + id + ':';
    return rKeys().filter(function (k) { return isPrim ? (k.indexOf('idn:') !== 0 && !shared(k)) : k.indexOf(p) === 0; });
  }
  function bare(id, k) { var p = 'idn:' + id + ':'; return k.indexOf(p) === 0 ? k.slice(p.length) : k; }
  function rawKey(id, k) { return ST && id === ST.origin ? k : 'idn:' + id + ':' + k; }
  function localSize(id) { var n = 0; scopeKeys(id).forEach(function (k) { n += (k.length + (rGet(k) || '').length) * 2; }); return n; }
  function exportLocal(id) { var o = {}; scopeKeys(id).forEach(function (k) { o[bare(id, k)] = rGet(k); }); return o; }
  function idbNames(id) {
    var raw = W.__ywIdbRaw; if (!raw || !raw.dbs) return Promise.resolve([]);
    var isPrim = ST && id === ST.origin;
    return raw.dbs.call(indexedDB).then(function (L) { return (L || []).map(function (d) { return d.name; }).filter(function (n) { return isPrim ? !/~[0-9a-f-]{36}$/.test(n) : n.slice(-(id.length + 1)) === '~' + id; }); }, function () { return []; });
  }
  function purgeLocal(id) {
    if (!id || (ST && id === ST.origin)) return Promise.resolve(0);
    var ks = scopeKeys(id); ks.forEach(rRem);
    return idbNames(id).then(function (L) { L.forEach(function (n) { try { W.__ywIdbRaw.del.call(indexedDB, n); } catch (e) { /* 略過 */ } }); return ks.length + L.length; });
  }
  // 建立時「複製桌面／聊天外觀」：只複製外觀類的鍵，不碰聊天紀錄與記憶
  var GROUPS = {
    desktop: /^warmth\.(wallpaper|home\.|widgets|icons|os\.skin|settings$|fontfav|fx|stk|roomwall)/,
    chatlook: /^warmth\.(chat\.look|chat\.wallimg\.|wx\.tone|dream\.)/
  };
  function copyLocal(from, to, groups) {
    var n = 0;
    scopeKeys(from).forEach(function (k) {
      var b = bare(from, k);
      if ((groups || []).some(function (g) { return GROUPS[g] && GROUPS[g].test(b); })) { try { rSet(rawKey(to, b), rGet(k)); n++; } catch (e) { /* 空間不足 */ } }
    });
    return n;
  }

  // ---------------------------------------------------------------- 切換
  function chime() {
    try {
      var C = W.AudioContext || W.webkitAudioContext; if (!C) return;
      var c = new C(), t0 = c.currentTime;
      [659.3, 987.8].forEach(function (f, i) {
        var o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(0, t0 + i * .09); g.gain.linearRampToValueAtTime(.09, t0 + i * .09 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + i * .09 + .5);
        o.start(t0 + i * .09); o.stop(t0 + i * .09 + .55);
      });
    } catch (e) { /* 沒有聲音也照樣切換 */ }
  }
  function avatarHTML(d, size) {
    var s = size || 84, name = (d && d.nickname) || '?';
    var bg = d && d.avatar ? "url('" + String(d.avatar).replace(/['"\\()<>\s]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'); }) + "') center/cover" : 'var(--wos-av-bg,#D5E0EC)';
    return '<span style="width:' + s + 'px;height:' + s + 'px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:' + bg + ';color:var(--wos-av-ink,#3E5A7A);font:700 ' + Math.round(s * .4) + 'px/1 var(--wk-serif,serif);box-shadow:0 0 0 3px var(--wk-bg1,#F4F7FA),0 14px 36px -18px rgba(50,72,100,.4)">' + (d && d.avatar ? '' : String(name).slice(0, 1).replace(/[&<>"]/g, '')) + '</span>';
  }
  function transition(from, to) {
    var doc; try { doc = W.top.document; } catch (e) { doc = document; }
    var esc = function (s) { return String(s || '').replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var el = doc.createElement('div');
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;color:var(--wk-ink,#27313D);font:500 15px/1.4 system-ui,-apple-system,sans-serif;' +
      'background:color-mix(in srgb,var(--wk-bg1,#F4F7FA) 78%,transparent);-webkit-backdrop-filter:blur(0px) saturate(1);backdrop-filter:blur(0px) saturate(1);opacity:0;transition:opacity .28s ease,backdrop-filter .5s ease,-webkit-backdrop-filter .5s ease';
    el.innerHTML = '<div data-av style="position:relative;width:96px;height:96px;display:flex;align-items:center;justify-content:center">' +
      '<span data-a style="position:absolute;transition:transform .55s cubic-bezier(.2,.9,.2,1),opacity .45s ease">' + avatarHTML(from, 84) + '</span>' +
      '<span data-b style="position:absolute;transform:scale(.6);opacity:0;transition:transform .55s cubic-bezier(.2,1.3,.3,1) .12s,opacity .45s ease .12s">' + avatarHTML(to, 84) + '</span></div>' +
      '<div style="font:500 10.5px/1 var(--wk-serif,serif);letter-spacing:.28em;color:var(--wk-ink-3,#9AA6B3)">WARMTH ID</div><div style="font:700 20px/1.3 var(--wk-serif,serif);letter-spacing:.04em">' + esc(to && to.nickname) + '</div>' +
      '<div style="font-size:13px;color:var(--wk-ink-2,#5F6E7E)">@' + esc(to && to.handle) + '</div>';
    doc.body.appendChild(el);
    requestAnimationFrame(function () {
      el.style.opacity = '1'; el.style.backdropFilter = el.style.webkitBackdropFilter = 'blur(28px) saturate(1.6)';
      setTimeout(function () {
        var a = el.querySelector('[data-a]'), b = el.querySelector('[data-b]');
        a.style.transform = 'scale(1.35)'; a.style.opacity = '0'; b.style.transform = 'scale(1)'; b.style.opacity = '1';
      }, 180);
    });
  }
  var switching = false;
  function switchTo(id, opt) {
    opt = opt || {};
    if (switching) return Promise.reject(Object.assign(new Error('正在切換'), { code: 'IDN_BUSY' }));
    switching = true;
    var from = active();
    return rpc('switch', { p_id: id, p_pin: opt.pin || null }).then(function (d) {
      if (d && d.unlock_token) { setTok(id, d.unlock_token); delete d.unlock_token; } else dropTok();
      var st = Object.assign({}, ST || {});
      st.list = (st.list || []).map(function (x) { return x.identity_id === id ? Object.assign({}, x, d || {}) : x; });
      st.previous_identity = st.active; st.active = id; st.relock = false; st.at = Date.now();
      save(st);
      try { sessionStorage.clear(); } catch (e) { /* 略過 */ }
      var pf = st.prefs || {};
      if (pf.sound !== false) chime();
      if (pf.anim !== false) transition(from, findIn(st, id));
      setTimeout(function () { try { W.top.location.reload(); } catch (e) { location.reload(); } }, pf.anim !== false ? 900 : 60);
      return d;
    }).catch(function (e) { switching = false; throw e; });
  }
  function active() { return ST ? findIn(ST, SCOPE || ST.origin || ST.primary) : null; }
  // 用 PIN 解鎖（不切換）：回傳完整資料。只有「這台裝置的目前身分」會保存憑證、寫進快取；
  // 別的身分（例如匯出前驗 PIN）只把資料交給呼叫的人，不留在本機。
  function unlock(id, pin) {
    return rpc('unlock', { p_id: id, p_pin: pin }).then(function (d) {
      var t = d && d.unlock_token; if (d) delete d.unlock_token;
      if (d && !d.redacted && ST && ST.list && id === ST.active) {
        if (t) setTok(id, t);
        ST.list = ST.list.map(function (x) { return x.identity_id === id ? Object.assign({}, x, d) : x; }); ST.relock = false; save(ST);
      }
      return d;
    });
  }

  W.YWIdn = {
    scope: SCOPE,
    state: function () { return ST; },
    active: active,
    find: function (id) { return findIn(ST, id); },
    online: online,
    rpc: function (name, args) {
      return rpc(name, args).then(function (r) {
        // 設定／變更 PIN 會發一張解鎖憑證：是這台裝置的目前身分才留著
        if (r && r.unlock_token) { if (ST && r.identity_id === ST.active) setTok(r.identity_id, r.unlock_token); delete r.unlock_token; }
        // 改了身分的資料就更新快取（切換另外處理）。遮蔽過的結果只更新狀態類欄位，不蓋掉快取裡的資料
        var upd = r && r.redacted ? pick(r) : r;
        if (r && r.identity_id && ST && ST.list) { var hit = false; ST.list = ST.list.map(function (x) { if (x.identity_id === r.identity_id) { hit = true; return Object.assign({}, x, upd); } return x; }); if (!hit) ST.list.push(r); save(ST); }
        // 這台裝置目前的身分有上鎖：其他函式不收憑證、回的是遮蔽的形狀，改用 list（帶憑證）拿最新的完整資料
        if (r && r.redacted && ST && r.identity_id === ST.active) return refresh().then(function () { return r; }, function () { return r; });
        return r;
      });
    },
    refresh: refresh,
    switchTo: switchTo,
    unlock: unlock,
    purgeLocal: purgeLocal,
    localSize: localSize,
    exportLocal: exportLocal,
    shared: shared,
    copyLocal: copyLocal,
    on: function (fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; },
    avatarHTML: avatarHTML,
    raw: { get: rGet, set: rSet, remove: rRem, key: rawKey }
  };
})();
