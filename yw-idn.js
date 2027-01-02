/* 餘溫 WARMTH · 多重身分（小號）的資料隔離層與用戶端（window.YWIdn）
 *
 * 三層：帳號（Supabase 登入、會員、虹幣、每日額度、付款與未成年消費保護，都在伺服器上以帳號計算）
 *       → 身分（伺服器的 warmth_identities，每個身分一個 identity_id）
 *       → 身分資料（各 App 存在這台裝置的 localStorage／IndexedDB）。
 *
 * 這支檔案必須是每一頁「第一個」執行的腳本。它做兩件事：
 * 1. 隔離：本機原帳號的主身分沿用沒有前綴的鍵，其他帳號的主身分各自分區。小號的 localStorage 鍵自動變成 `idn:<id>:<原鍵>`，
 *    IndexedDB 的資料庫名稱變成 `<原名>~<id>`。每個帳號的第一個身分（伺服器的 is_origin，轉移主身分也不會變），所以轉移主身分不會讓資料對調。聊天、AI 記憶、角色、桌面、日記、寵物、存檔……全部各自一份。
 *    裝置偏好與登入交接由裝置共用。餘額快取、身分清單與帳號設定只在同帳號的身分間共用。
 * 2. 用戶端：`YWIdn.rpc()` 呼叫伺服器的 warmth_idn_* 函式（伺服器驗證帳號與 identity_id，前端只是顯示）。
 *
 * 切換身分＝伺服器確認 → 換快取裡的目前身分 → 清掉暫存（sessionStorage）→ 液態玻璃轉場 → 整個 App 重新載入。
 * 重新載入會中止上一個身分還在跑的請求與計時器，所以 AI 回覆不會寫進別的身分。
 */
(function () {
  'use strict';
  if (window.YWIdn) return;
  var W = window, LS = null, SS = null;
  try { SS = W.sessionStorage; } catch (e) { /* 可單獨停用 */ }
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
  var SHARED = /^(yowen_|yw\.idn|yw_ui$|yw_fx$|yw_asr_lang$|yw_call_|yw-home-hint$|warmth\.lang$|warmth\.coins$|warmth\.coinlog$|warmth\.owned$|warmth\.ui\.tone$|warmth\.lowpower$|warmth\.3d\.quality$|warmth\.install\.hint$|warmth\.intro\.|warmth\.acct\.|warmth\.cloud\.(on|asked|dev)$|warmth\.local\.screenlock\.|yuwen\.onboarding|wos_mode$|sb-)/;
  // 鎖屏（warmth.local.screenlock.*）：鎖的是這個帳號在這台裝置的畫面，切到小號也是同一把鎖。
  // The original owner keeps the original keys and DB names. Bind once, never
  // copy private data between accounts, and keep the binding across sign-out.
  var OWNER = '__warmth_origin_owner_v1';
  // A non-account sentinel (slash is not a valid account id) keeps an existing
  // local-only profile intact after the first sign-in and subsequent sign-out.
  var LOCAL_OWNER = 'local/guest';
  var ACCOUNT_SHARED = /^(yw\.idn|warmth\.(local\.screenlock\.|coins$|coinlog$|owned$|acct\.|cloud\.(on|asked|optout)$)|yw_call_)/;
  function readObject(k) { try { var v=rGet(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function validId(id) { return typeof id === 'string' && /^[a-zA-Z0-9_.@+-]{1,180}$/.test(id) ? id : ''; }
  function auth() {
    var s=readObject('yowen_supabase_auth_v1');
    return s && (s.currentSession || s);
  }
  // A render can check the same owner hundreds of times. Always read
  // storage again: another frame can write before a storage event arrives.
  // Reuse only the ID for identical bytes until the next microtask.
  // Credentials, profiles and permission checks always use fresh data.
  var ownerReads;
  function releaseReads() { ownerReads = null; }
  function ownerId(kind, raw) {
    var hit = ownerReads && ownerReads[kind];
    if (hit && hit.raw === raw) return hit.id;
    if (hit) ownerReads[kind] = null;
    if (!raw) return '';
    var value = JSON.parse(raw);
    if (kind === 'auth' && value) value = (value.currentSession || value).user;
    var id = validId(value && value.id);
    if (raw.length <= 65536) {
      if (!ownerReads) {
        ownerReads = Object.create(null);
        Promise.resolve().then(releaseReads);
      }
      ownerReads[kind] = { raw: raw, id: id };
    }
    return id;
  }
  function sessUser() {
    try { return ownerId('auth', rGet('yowen_supabase_auth_v1')); } catch (e) { return ''; }
  }
  function mirrorUser() {
    try { return ownerId('mirror', rGet('yowen_session')); } catch (e) { return ''; }
  }
  function currentUser() { return sessUser() || mirrorUser(); }
  var account=currentUser();
  var leaving=false;
  function isCurrent() { return !leaving && account === currentUser(); }
  function token() { var s=auth(); return s && validId(s.user && s.user.id)===account && s.access_token || ''; }
  function originalOwner() {
    try {
      var original=rGet(OWNER);
      if (original===LOCAL_OWNER) return '';
      if (original!=null) return validId(original) || null;
      // A restored session may have changed before the app script runs.
      var sync=readObject('warmth.cloud.sync'), state=readObject('yw.idn');
      var prior=validId(sync && sync.uid) || validId(state && state.acct) ||
        validId(rGet('warmth.cloud.on')) || mirrorUser() || account;
      rSet(OWNER,prior || LOCAL_OWNER);
      var confirmed=rGet(OWNER);
      return confirmed===LOCAL_OWNER?'':(validId(confirmed) || null);
    } catch (e) { return null; } // Can't establish ownership. Leave old data untouched.
  }
  var original=originalOwner();
  function partitionOf(id) { return original===id?'':(id?'u-'+encodeURIComponent(id):'guest'); }
  function prefixOf(part) { return part?'acct:'+part+':':''; }
  var partition=partitionOf(account),accountPrefix=prefixOf(partition);
  function accountKey(k) { return ACCOUNT_SHARED.test(k) ? accountPrefix+k : k; }
  var SKEY=accountKey('yw.idn');
  function readState() {
    var st=readObject(SKEY);
    return st && validId(st.acct)===account && account ? st : null;
  }
  var LIVE = { active: 1, suspended: 1 };
  function findIn(st, id) { var L = st && Array.isArray(st.list) ? st.list : []; for (var i = 0; i < L.length; i++) if (L[i] && L[i].identity_id === id) return L[i]; return null; }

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
  var UKEY = accountKey('yw.idn.unlock');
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
    if (!a || !LIVE[a.status] || !validId(ST.active)) return;
    if (ST.active !== ST.origin) SCOPE = ST.active;
  })();
  var PFX = SCOPE ? 'idn:' + SCOPE + ':' : accountPrefix;

  function shared(k) { return SHARED.test(k) || ACCOUNT_SHARED.test(k); }
  function reserved(k) { return k===OWNER || k.indexOf('idn:')===0 || k.indexOf('acct:')===0; }
  function map(k, session) {
    if (session) return /^(?:yw_boot$|yowen_|yw\.idn\.rl$|warmth\.intro\.)/.test(k) ? k : PFX+k;
    return shared(k) ? accountKey(k) : PFX+k;
  }
  function visible(raw, session) {
    if (!raw && raw!=='') return null;
    var k=raw;
    if (PFX && raw.indexOf(PFX)===0) k=raw.slice(PFX.length);
    else if (accountPrefix && raw.indexOf(accountPrefix)===0) k=raw.slice(accountPrefix.length);
    if (reserved(k) || map(k,session)!==raw) return null;
    return k;
  }
  // Native Storage.key() walks a list. Keep a single visible list for a
  // synchronous pass over length/key, invalidating it on same-page edits.
  var lists=new Map();
  function invalidate() { lists.clear(); }
  function vKeys(store) {
    var n=lenD.get.call(store), entry=lists.get(store);
    if (entry && entry.length===n) return entry.keys;
    var result=[];
    for (var i=0;i<n;i++) {
      var v=visible(oKey.call(store,i),store===SS);
      if (v!=null) result.push(v);
    }
    lists.set(store,{length:n,keys:result});
    if (lists.size===1) Promise.resolve().then(invalidate);
    return result;
  }
  // 小號：各 App 讀登入資料時，看到的暱稱是目前身分的暱稱（AI 才會用這個身分稱呼你）
  function sessionView(v) {
    if (v && account) {
      try { if (ownerId('mirror', v)!==account) return null; }
      catch (e) { return null; }
    }
    if (!SCOPE || v == null) return v;
    var a = findIn(ST, SCOPE); if (!a || !a.nickname) return v;
    try { var s = JSON.parse(v); if (s && typeof s === 'object') { s.nick = a.nickname; s.identity = SCOPE; return JSON.stringify(s); } } catch (e) { /* 原樣 */ }
    return v;
  }

  P.getItem = function (k) {
    if (this !== LS && this !== SS) return oGet.call(this,k);
    k=String(k);
    if (reserved(k)) return null;
    if (this===LS && k==='yowen_session') return sessionView(oGet.call(this,k));
    return oGet.call(this,map(k,this===SS));
  };
  P.setItem = function (k, v) {
    if (this !== LS && this !== SS) return oSet.call(this,k,v);
    k=String(k);
    if (reserved(k)) return;
    invalidate();
    // The login page may receive the identity list before it navigates to
    // the signed-in page. Only the matching account can receive it.
    if (this===LS && k==='yw.idn' && !account) {
      var signed=sessUser();
      if (signed) {
        var st;
        try { st=JSON.parse(v); } catch { return; }
        if (st && st.acct===signed) return oSet.call(this,prefixOf(partitionOf(signed))+k,v);
        return;
      }
    }
    return oSet.call(this,map(k,this===SS),v);
  };
  P.removeItem = function (k) {
    if (this !== LS && this !== SS) return oRem.call(this,k);
    k=String(k);
    if (reserved(k)) return;
    invalidate();
    return oRem.call(this,map(k,this===SS));
  };
  P.key = function (i) {
    if (this!==LS && this!==SS) return oKey.call(this,i);
    var a=vKeys(this);
    return i>=0 && i<a.length ? a[i] : null;
  };
  P.clear = function () {
    if (this!==LS && this!==SS) return oClear.call(this);
    var s=this;
    vKeys(s).forEach(function (k) { if (s===SS || !shared(k)) oRem.call(s,map(k,s===SS)); });
    invalidate();
  };
  try { Object.defineProperty(P,'length',{configurable:true,enumerable:true,get:function(){
    return this===LS || this===SS ? vKeys(this).length : lenD.get.call(this);
  }}); } catch (e) { /* 舊瀏覽器 */ }

  // storage 事件（別的分頁或 iframe 改了資料）：只轉給看得到這個鍵的身分，鍵名去掉前綴
  var wrapped = new WeakMap();
  var oAdd = W.addEventListener, oRm = W.removeEventListener;
  oAdd.call(W,'storage',invalidate);
  function wrapFn(fn) {
    if (typeof fn !== 'function' && !(fn && typeof fn.handleEvent === 'function')) return fn;
    var w = wrapped.get(fn);
    if (w) return w;
    w = function (ev) {
      var call = function (e) { return typeof fn === 'function' ? fn.call(W, e) : fn.handleEvent(e); };
      if (!ev || ev.key == null) return call(ev);
      var tab=ev.storageArea===SS;
      var v=visible(ev.key,tab); if (v==null) return;
      if (v === ev.key) return call(ev);
      var e2; try { e2 = new StorageEvent('storage', { key: v, oldValue: ev.oldValue, newValue: ev.newValue, url: ev.url, storageArea: tab?SS:LS }); } catch (x) { return; }
      return call(e2);
    };
    wrapped.set(fn, w); return w;
  }
  // 直接呼叫 addEventListener(…)（沒有 window. 前綴）時 this 是 undefined，當成 window
  W.addEventListener = function (t, fn, o) { var me = this || W; return oAdd.call(me, t, t === 'storage' && me === W ? wrapFn(fn) : fn, o); };
  W.removeEventListener = function (t, fn, o) { var me = this || W; return oRm.call(me, t, t === 'storage' && me === W && fn && wrapped.get(fn) || fn, o); };

  // Keep the logical origin name for cloud sync, separate its physical database.
  var dbSuffix=partition?'~acct-'+partition:'';
  function dbLocal(n,suffix) {
    if (suffix) {
      if (n.slice(-suffix.length)!==suffix) return null;
      n=n.slice(0,-suffix.length);
    }
    return /~(?:[0-9a-f-]{36}|acct-[a-zA-Z0-9_.%+-]+)$/i.test(n) ? null : n;
  }
  var F = W.IDBFactory && IDBFactory.prototype;
  if (F) {
    var oOpen = F.open, oDel = F.deleteDatabase, oDbs = F.databases;
    var suffix=SCOPE?'~'+SCOPE:dbSuffix;
    var dbn = function (n) {
      var name=String(n);
      if (dbLocal(name,'')===null) throw new TypeError('請使用目前身分的資料庫名稱');
      return name+suffix;
    };
    F.open = function (n, v) { return arguments.length > 1 ? oOpen.call(this, dbn(n), v) : oOpen.call(this, dbn(n)); };
    F.deleteDatabase = function (n) { return oDel.call(this, dbn(n)); };
    if (oDbs) F.databases = function () {
      return oDbs.call(this).then(function (L) {
        return (L || []).map(function (d) { return {name:dbLocal(d.name,suffix),version:d.version}; })
          .filter(function (d) { return d.name!==null; });
      });
    };
    W.__ywIdbRaw = { open: oOpen, del: oDel, dbs: oDbs };
  }

  // Account or identity switches replace the entire shell. Keep old asynchronous
  // writes bound to their old databases. Never replace the DB name under a live page.
  if (W.top===W && document.currentScript && document.currentScript.hasAttribute('data-account-root')) {
    function checkOwner(e) {
      if (leaving) return;
      if (e.type==='storage' && e.key && e.key!=='yowen_supabase_auth_v1' && e.key!=='yowen_session' && e.key!=='yw.idn') return;
      var next=readState();
      var selected=next && next.origin && validId(next.active) && findIn(next,next.active);
      var identityChanged=selected && LIVE[selected.status] && !!sessUser() &&
        (next.active===next.origin?'':next.active)!==SCOPE;
      if (isCurrent() && !identityChanged) return;
      leaving=true;
      var curtain=document.createElement('div');
      curtain.setAttribute('role','status');
      curtain.setAttribute('lang','zh-Hant');
      curtain.style.cssText='position:fixed;z-index:2147483647;inset:0;display:grid;place-items:center;color:#33465a;background:#f4f7fb;font:16px system-ui';
      curtain.textContent='正在切換帳號…';
      document.documentElement.appendChild(curtain);
      if (document.body) { document.body.inert=true; document.body.style.visibility='hidden'; }
      document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
      // A slow storage backend must not keep the previous user's page exposed.
      var done=false;
      function reload(){if (!done) { done=true; clearTimeout(timeout); W.location.reload(); }}
      var timeout=setTimeout(reload,1800);
      Promise.resolve().then(function(){
        var local=W.__yuwenLocal;
        return local && local.flush ? local.flush() : null;
      }).then(reload,reload);
    }
    W.addEventListener('storage',checkOwner);
    W.addEventListener('pageshow',function(e){if(e.persisted)checkOwner(e);});
    document.addEventListener('yowen:authenticated',checkOwner,true);
    // Same-document writes do not produce a storage event.
    document.addEventListener('yowen:logout',checkOwner,true);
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
  function online() { return !!(isCurrent() && token() && sessUser() && conf()); }

  function rpc(name, args) {
    var c = conf(), t = token();
    if (!isCurrent() || !c || !t) { var e0 = new Error('IDN_AUTH: 登入雲端帳號後才能使用身分功能'); e0.code = 'IDN_AUTH'; return Promise.reject(e0); }
    return fetch(c.url + '/rest/v1/rpc/warmth_idn_' + name, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: c.key, Authorization: 'Bearer ' + t },
      body: JSON.stringify(args || {})
    }).then(function (r) {
      return r.text().then(function (s) {
        var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
        if (!isCurrent()) { var changed=new Error('登入帳號已變更'); changed.code='IDN_AUTH'; throw changed; }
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
  function prefixFor(id) { return ST && id===ST.origin ? accountPrefix : 'idn:'+id+':'; }
  function knownIdentity(id) {
    return isCurrent() && !!validId(id) && ST && ST.acct===account &&
      (id===ST.origin || !!findIn(ST,id) || (Array.isArray(ST.purged) && ST.purged.includes(id)));
  }
  function scopeKeys(id) {
    if (!knownIdentity(id)) return [];
    var prefix=prefixFor(id);
    return rKeys().filter(function(k){
      if (k.indexOf(prefix)!==0) return false;
      var key=k.slice(prefix.length);
      return !reserved(key) && !shared(key);
    });
  }
  function bare(id,k) { return k.slice(prefixFor(id).length); }
  function rawKey(id,k) { return prefixFor(id)+k; }
  function localSize(id) { var n = 0; scopeKeys(id).forEach(function (k) { n += (k.length + (rGet(k) || '').length) * 2; }); return n; }
  // 身分 JSON 是明文下載。不要把整份服務設定、裝置授權、驗證值或舊版快取帶走。
  // 這裡讀的是指定身分的原始鍵，可能不是使用中的身分，不能用目前頁面的帳號或憑證庫補值。
  // 天氣快取（warmth.bottle.wx）的鍵就是約略座標：打開自動定位後會透露她在哪，也不帶走，重開會自己再查。
  var OMIT_EXPORT = /^(?:warmth\.chatnotice\.v1$|yw\.(?:device|inbox|percept|screen|push|android|phonetools|localDraft)\.|yw\.visit\.lock$|yw_(?:mcp_agent|phone)_v1$|warmth\.(?:(?:local|cloud|push|diag|ops|connect|mcp|cycle)\.|(?:session|membership\.v1|ocr|ncm\.(?:auth|cloud)|sing\.server|gallery\.pin|archive\.lock\.v1|market\.handoff|bottle\.(?:wx|addhome))$)|__)|(_migration_|_legacy_)/;
  function exportCycle(id, text, out) {
    var log;
    try { log=JSON.parse(text); } catch (_) { return; }
    // 啟用月汐獨立鎖時，日誌與照片只能從月汐本身解鎖後備份。
    if (!log || (log.v!==1 && log.v!==2) || log.pin || (log.privacy && log.privacy.pin)) return;
    delete log.ai;
    delete log.pin;
    delete log.privacy;
    out['warmth.cycle']=JSON.stringify(log);
    // 僅帶目前日誌實際引用的照片，避免把已被取代的舊照片一起打包。
    Object.keys(log.days || {}).forEach(function(day) {
      var row=log.days[day];
      if (!row || !row.img || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
      var photo='warmth.cycle.img.'+day+(/^[a-f0-9]{24}$/.test(row.imgKey || '') ? '.'+row.imgKey : '');
      var image=rGet(rawKey(id,photo));
      if (image!=null) out[photo]=image;
    });
  }
  function exportLocal(id) {
    var out=Object.create(null);
    scopeKeys(id).forEach(function (raw) {
      var key=bare(id,raw);
      if (OMIT_EXPORT.test(key)) return;
      var text=rGet(raw);
      if (text===null) throw new Error('匯出時資料已變更');
      if (key==='warmth.cycle') exportCycle(id,text,out);
      else out[key]=text;
    });
    return out;
  }
  function idbNames(id) {
    var raw = W.__ywIdbRaw; if (!raw || !raw.dbs) return Promise.resolve([]);
    var suffix=ST && id===ST.origin?dbSuffix:'~'+id;
    return raw.dbs.call(indexedDB).then(function (L) {
      return (L||[]).map(function (d) {return d.name;}).filter(function (n) {return dbLocal(n,suffix)!==null;});
    });
  }
  function purgeLocal(id) {
    if (!knownIdentity(id) || id === ST.origin) return Promise.resolve(0);
    var ks = scopeKeys(id); ks.forEach(rRem); invalidate();
    return idbNames(id).then(function (L) { L.forEach(function (n) { try { W.__ywIdbRaw.del.call(indexedDB, n); } catch (e) { /* 略過 */ } }); return ks.length + L.length; });
  }
  // 建立時「複製桌面／聊天外觀」：只複製外觀類的鍵，不碰聊天紀錄與記憶
  var GROUPS = {
    desktop: /^warmth\.(wallpaper|home\.|widgets|icons|os\.skin|ui\.(surface|parts)$|settings$|fontfav|fx|stk|roomwall)/,
    chatlook: /^warmth\.(chat\.look|chat\.wallimg\.|wx\.tone|dream\.|island\.skin$)/
  };
  function copyLocal(from, to, groups) {
    if (!knownIdentity(from) || !validId(to)) return 0;
    var n = 0;
    scopeKeys(from).forEach(function (k) {
      var b = bare(from, k);
      if ((groups || []).some(function (g) { return GROUPS[g] && GROUPS[g].test(b); })) { try { rSet(rawKey(to, b), rGet(k)); n++; } catch (e) { /* 空間不足 */ } }
    });
    invalidate();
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
    isCurrent: isCurrent,
    account: account,
    keys: function () { return vKeys(LS).slice(); },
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
    raw: { get: function (k) {return rGet(accountKey(k));},
      set: function(k,v){invalidate();return rSet(accountKey(k),v);},
      remove: function(k){invalidate();return rRem(accountKey(k));}, key: rawKey }
  };
})();
