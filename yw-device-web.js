/* YWDevice 轉接檔：網頁版／主畫面 App（所有手機共同的底）——擁有者：pwa
   ──────────────────────────────────────────────────────────────
   1. 轉接檔（只在網頁版啟用，原生 App 不用）：
      caps         真的偵測：通知、推播、service worker、主畫面（standalone）、iOS 版本、在微信／LINE 裡開的網頁、推播後端有沒有架好
      permission   notifications（要在她點的那一下裡）、install（打開外殼的「加入主畫面」說明）、login
      notify.*     enable（通知權限 → service worker → PushManager 訂閱 → 存到 push 函式）、status、sync（整批取代伺服器上的排程）、cancel
      share.pending  從別的 App 分享進來（manifest 的 share_target）時先收著
   2. 每個平台都跑的小工作（原生 App 也跑：notify.sync 會分派到原生轉接檔）：
      YWPushSched  頁面開著時問頁內後端接下來 TA 會什麼時候找她（POST /api/push/prepare），排成通知「沈硯傳了一則訊息」。
                   開機、每 10 分鐘、聊天之後、切到背景／關掉時同步；看得到畫面時 10 分鐘內的不排（頁面自己會說），切到背景就整批排上去。
                   勿擾時段照「設定 › 主動訊息與來電通知」（叫醒電話照響）。通知不帶對話內容；她開了預覽，只有她自己設的提醒會帶上提醒的字。
      打開對的聊天  點通知（sw.js 傳 yw-open，或冷啟動帶 ?yw_open=）、主畫面捷徑（manifest shortcuts）
      新版提示      餘溫在背景很久、或主畫面版一直開著時，網站更新了就在下方輕輕提示「重新整理」（不自動重整）
   推播函式：supabase/functions/push（同一個 Supabase 專案）。規格：scratchpad/app/arch/APP-ARCH.md §3.2、§5.1。 */
(function () {
  "use strict";
  var W = window;
  var LS_DEV = "yw.device.id", LS_PUSH = "yw.push.v1", SS_SRV = "yw.push.srv", SS_SHARE = "yw.share.pending";

  /* ---------- 小工具 ---------- */
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就只在這次有效 */ } }
  function ssGet(k) { try { return JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
  function fail(code, text, extra) { var r = { ok: false, code: code, text: text }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }
  function rand(n) { var a = new Uint8Array(n), s = "", abc = "abcdefghijkmnopqrstuvwxyz23456789"; try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); } for (var j = 0; j < n; j++) s += abc[a[j] % abc.length]; return s; }
  function deviceId() {
    var d = null;
    try { d = localStorage.getItem(LS_DEV); } catch (e) { d = null; }
    if (!d || !/^[\w-]{6,64}$/.test(d)) { d = "w" + rand(15); try { localStorage.setItem(LS_DEV, d); } catch (e) { /* 略過 */ } }
    return d;
  }
  function state() { var s = lsGet(LS_PUSH); return s && typeof s === "object" ? s : {}; }
  function setState(patch) { var s = state(); for (var k in patch) s[k] = patch[k]; lsSet(LS_PUSH, s); return s; }
  function b64ToBytes(s) { var t = String(s || "").replace(/-/g, "+").replace(/_/g, "/"); t += "===".slice((t.length + 3) % 4); var bin = atob(t), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  function bytesToB64(buf) { var a = new Uint8Array(buf), s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function dev() { return W.YWDevice || null; }
  function isHidden() { return document.visibilityState === "hidden"; }

  /* ---------- 推播後端（Supabase Edge Function「push」）與登入 ---------- */
  function authCfg() { return W.YOWEN_AUTH_CONFIG || null; }
  function fnURL(path) {
    var c = authCfg(), base = c && c.supabaseUrl ? String(c.supabaseUrl).replace(/\/+$/, "") : "";
    return base ? base + "/functions/v1/push" + (path || "") : "";
  }
  function apikey() { var c = authCfg(); return c ? String(c.supabasePublishableKey || c.supabaseAnonKey || "") : ""; }
  function storedToken() {
    try { var s = JSON.parse(localStorage.getItem("yowen_supabase_auth_v1") || "null"); var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token)); return t ? String(t) : ""; } catch (e) { return ""; }
  }
  var lastToken = "";
  function token() {
    try {
      var Y = W.YowenID;
      if (Y && typeof Y.accessToken === "function") return Promise.resolve(Y.accessToken()).then(function (t) { if (t) lastToken = t; return t || storedToken(); }, storedToken);
    } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }
  function loggedIn() { return !!(storedToken() || lastToken); }
  function call(method, path, body, opt) {
    var url = fnURL(path);
    if (!url) return Promise.resolve(fail("need-setup", "推播後端還沒設定（找不到 Supabase 網址）"));
    var keep = !!(opt && opt.keepalive);
    var go = function (t) {
      var h = { "Content-Type": "application/json" };
      if (apikey()) h.apikey = apikey();
      if (t) h.Authorization = "Bearer " + t;
      return fetch(url, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), keepalive: keep, cache: "no-store" }).then(function (r) {
        return r.text().then(function (txt) {
          var j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
          if (r.ok) return j || { ok: true };
          var code = r.status === 401 ? "need-setup" : r.status === 404 && !j ? "need-setup" : r.status === 429 ? "busy" : "error";
          var text = (j && j.error) || (r.status === 404 ? "推播後端還沒部署（Supabase 找不到 push 函式）" : "推播後端回了 " + r.status);
          return fail(code, text, { status: r.status, serverCode: j && j.code });
        });
      }, function () { return fail("error", "連不到推播後端，等一下再試"); });
    };
    if (opt && opt.token) return go(opt.token);   // 登出那一刻：用登出前那一把（還沒過期）
    // 關掉頁面時（keepalive）不能等換新的登入憑證：用手上這一把
    if (keep) return go(lastToken || storedToken());
    return token().then(go);
  }
  // 暫時離線時也要短暫記住結果，避免 caps 事件引起反覆查詢。手動重試一律重新連線。
  var srvWait = null, srvLast = null;
  function cachedServer() {
    var c = srvLast || ssGet(SS_SRV);
    return c && Date.now() - c.at < (c.ready ? 600000 : 15000) ? c : null;
  }
  function unavailable(srv) {
    return srv.offline ? "暫時連不到通知服務，請檢查網路後重試" : "通知服務暫時無法使用，請稍後重試";
  }
  function server(fresh) {
    var c = cachedServer();
    if (!fresh && c) return Promise.resolve(c);
    if (srvWait) return srvWait;
    if (!fnURL()) {
      srvLast = { ready: false, key: "", at: Date.now() };
      return Promise.resolve(srvLast);
    }
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 10000);
    srvWait = fetch(fnURL(""), { cache: "no-store", headers: apikey() ? { apikey: apikey() } : {}, signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (!r.ok) return { ready: false, key: "" };
      // 健康檢查的 why 可能是部署指令，不傳給使用者、不保存在裝置。
      return r.json().then(function (j) {
        var ready = !!(j && j.ok && j.ready && j.vapidPublicKey);
        return { ready: ready, key: ready ? j.vapidPublicKey : "" };
      });
    }).catch(function () { return { ready: false, key: "", offline: true }; }).then(function (x) {
      clearTimeout(to); srvWait = null; x.at = Date.now();
      srvLast = x;
      ssSet(SS_SRV, x.ready ? x : null);
      return x;
    });
    return srvWait;
  }

  /* ---------- 偵測 ---------- */
  function hasPushAPI() { return !!(W.isSecureContext !== false && "serviceWorker" in navigator && "PushManager" in W && "Notification" in W); }
  function permission() { return "Notification" in W ? Notification.permission : "unsupported"; }
  /** 這台這個瀏覽器能不能收網頁推播：{ ok } 或 { ok:false, code, why } */
  function pushSupport(info) {
    if (info.inApp) return { ok: false, code: "need-setup", why: "在 App 裡面打開的網頁收不到通知：先改用 " + (info.os === "ios" ? "Safari" : "Chrome") + " 打開餘溫" };
    if (info.os === "ios" && info.osVersion && info.osVersion < 16.4) return { ok: false, code: "unsupported", why: "iOS 16.4 以前的網頁收不到通知；更新系統就可以" };
    if (info.os === "ios" && !info.standalone) return { ok: false, code: "need-setup", why: "iPhone、iPad 要先把餘溫加入主畫面、從主畫面打開，才收得到通知" };
    if (!hasPushAPI()) return { ok: false, code: "unsupported", why: info.os === "harmony" ? "這個瀏覽器不支援網頁推播；TA 的訊息會在妳打開餘溫時補上" : "這個瀏覽器不支援網頁通知；換 Chrome、Safari 或 Edge 試試" };
    return { ok: true };
  }
  function swReg() {
    if (!("serviceWorker" in navigator)) return Promise.resolve(null);
    return navigator.serviceWorker.getRegistration().then(function (r) {
      if (r) return r;
      return navigator.serviceWorker.register("sw.js").then(function () { return navigator.serviceWorker.ready; });
    }).then(function (r) { return r && r.active ? r : navigator.serviceWorker.ready; }).catch(function () { return null; });
  }

  /* ---------- 訂閱 ---------- */
  function subscribe(srv) {
    return swReg().then(function (reg) {
      if (!reg || !reg.pushManager) return fail("unsupported", "這個瀏覽器不能訂閱推播");
      return reg.pushManager.getSubscription().then(function (old) {
        if (old && old.options && old.options.applicationServerKey && bytesToB64(old.options.applicationServerKey) !== srv.key) return old.unsubscribe().then(function () { return null; }, function () { return null; });
        return old;
      }).then(function (sub) {
        return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(srv.key) });
      }).then(function (sub) {
        var j = sub.toJSON ? sub.toJSON() : sub;
        return call("POST", "/subscribe", { deviceId: deviceId(), subscription: { endpoint: j.endpoint, keys: j.keys } }).then(function (r) {
          if (!r || r.ok === false) {
            if (r && r.status === 401) return fail("need-setup", "要先登入餘溫帳號，才能在餘溫關著時收到通知", { needs: ["login"] });
            if (r && r.serverCode === "endpoint_host") return fail("unsupported", "這個瀏覽器的推播服務還沒驗證過，先不送；可以改用 Chrome 或 Safari");
            return r || fail("error", "訂閱沒有存起來");
          }
          setState({ sub: true, endpoint: j.endpoint, key: srv.key, at: Date.now() });
          return { ok: true, channel: "webpush" };
        });
      });
    }).catch(function (e) {
      var n = e && e.name;
      if (n === "NotAllowedError") return fail("denied", "通知被關掉了");
      return fail("error", "訂閱推播失敗：" + String((e && e.message) || e).slice(0, 80));
    });
  }
  /** 退訂：這台的瀏覽器訂閱取消、伺服器上的訂閱與還沒送的排程刪掉（關掉通知、全部暫停、登出時） */
  var unsubbing = null;
  function unsubscribe(why, tok) {
    if (unsubbing) return unsubbing;
    var st = state();
    if (!st.sub && !st.endpoint) return Promise.resolve({ ok: true, skipped: true });
    var local = swReg().then(function (reg) {
      if (!reg || !reg.pushManager) return null;
      return reg.pushManager.getSubscription().then(function (sub) { return sub ? sub.unsubscribe() : null; });
    }).catch(function () { return null; });
    // 登出之後沒有登入憑證：只取消瀏覽器的訂閱（推播網址失效，伺服器下次送就會收到 410 自己刪掉）
    var remote = tok || loggedIn() ? call("POST", "/unsubscribe", { deviceId: deviceId() }, { keepalive: isHidden(), token: tok || "" }) : Promise.resolve({ ok: true, local: true });
    unsubbing = Promise.all([local, remote]).then(function (a) {
      setState({ sub: false, endpoint: "", key: "", scheduled: 0, items: [], next: null, dirty: false, offAt: Date.now(), offWhy: why || "" });
      unsubbing = null;
      return a[1] && a[1].ok === false ? a[1] : { ok: true };
    }, function () { unsubbing = null; return fail("error", "退訂沒有完成"); });
    return unsubbing;
  }
  function deniedText(info) {
    if (info.os === "ios") return "通知被關掉了：到 iPhone「設定 → 通知 → 餘溫」打開「允許通知」";
    if (info.os === "android") return "通知被擋了：長按主畫面的餘溫圖示 →「應用程式資訊 → 通知」打開；或在 Chrome 網址列左邊的圖示 → 權限 → 通知";
    return "通知被瀏覽器擋了：點網址列左邊的圖示 → 通知 → 允許";
  }

  /* ---------- 轉接檔 ---------- */
  var emitShare = null, emitCore = null;   // 核心的 emit（init 時拿到）：分享進來時發 share、推播後端問完發 caps
  var adapter = {
    id: "web",
    owner: "pwa",
    priority: 10,
    match: function (info) { return !info.native; },
    init: function (ctx) { emitShare = ctx.emit; emitCore = ctx.emit; },
    caps: function (info, ctx) {
      var t = {};
      var s = pushSupport(info), perm = permission(), st = state();
      var D = ctx && ctx.core, paused = !!(D && D.privacy && D.privacy.paused), chosen = !!(D && D.privacy && D.privacy.chosen("push"));
      // 安裝
      if (info.inApp) t.install = { level: "setup", how: "先點右上角「⋯」→「在瀏覽器中打開」，再加入主畫面", needs: ["install"], note: "在 App 裡面打開的網頁不能加入主畫面" };
      else if (info.os === "android" && info.browser === "huawei") t.install = { level: info.standalone ? "yes" : "setup", how: info.standalone ? "已經加入主畫面" : "華為瀏覽器：右下角「≡」→「添加到」→「桌面」", needs: info.standalone ? [] : ["install"] };
      else if (info.os === "android" && info.browser === "samsung") t.install = { level: info.standalone ? "yes" : "setup", how: info.standalone ? "已經加入主畫面" : "三星網際網路：下方「≡」→「新增頁面至」→「主螢幕」", needs: info.standalone ? [] : ["install"] };
      // 關著也收得到
      if (!s.ok) {
        if (s.code === "unsupported") t.push = { level: "no", how: "", note: s.why };
        else t.push = { level: "setup", how: s.why, needs: info.inApp ? ["install"] : ["install", "notifications"] };
        return t;
      }
      // 不等待網路，完成後通知設定頁更新。
      var srvNow = cachedServer();
      if (!srvNow) server(false).then(function () { if (emitCore) emitCore("caps", null); });
      return Promise.resolve(srvNow || { ready: true, pending: true, key: "" }).then(function (srv) {
        if (perm === "denied") t.push = { level: "setup", how: "", needs: ["notifications"], note: deniedText(info) };
        else if (!loggedIn()) t.push = { level: "setup", how: "登入餘溫帳號，再打開通知", needs: ["login", "notifications"] };
        else if (!srv.ready) t.push = { level: "setup", how: "", needs: [], unavailable: true, note: unavailable(srv) };
        else if (perm === "granted" && st.sub && (srv.pending || st.key === srv.key) && paused) t.push = { level: "setup", how: "全部暫停中：恢復之後這台才會再跳通知", needs: [] };
        else if (perm === "granted" && st.sub && (srv.pending || st.key === srv.key) && !chosen) t.push = { level: "setup", how: "已經關掉：餘溫關著時這台不會跳通知", needs: ["notifications"] };
        else if (perm === "granted" && st.sub && (srv.pending || st.key === srv.key)) t.push = { level: "yes", how: "已經開通：TA 想找妳時，這台會跳通知", needs: [] };
        else if (perm === "granted" && paused) t.push = { level: "setup", how: "全部暫停中：恢復之後會自動重新開通", needs: [] };
        else if (perm === "granted") t.push = { level: "setup", how: "系統已允許通知，還需連接餘溫的推送服務", needs: [], reconnect: true };
        else t.push = { level: "setup", how: "打開通知；餘溫關著時，TA 想找妳就會跳通知", needs: ["notifications"] };
        if (info.os === "android") t.push.note = (t.push.note ? t.push.note + "。" : "") + "有些品牌會關掉瀏覽器的背景，通知可能晚一點到";
        if (info.os === "harmony" && t.push.level !== "yes") { t.push.level = "unknown"; t.push.note = (t.push.note ? t.push.note + "。" : "") + "華為瀏覽器的網頁推播沒在真機試過，打開了才知道收不收得到"; }
        return t;
      });
    },
    methods: {
      "permission.status": function (a, ctx) {
        var id = a && a.id;
        if (id === "notifications") { var p = permission(); return { ok: true, state: p === "default" ? "prompt" : p }; }
        if (id === "install") return { ok: true, state: ctx.info.standalone ? "granted" : "prompt" };
        if (id === "login") return { ok: true, state: loggedIn() ? "granted" : "prompt" };
        return fail("pass", "");
      },
      "permission.request": function (a, ctx) {
        var id = a && a.id;
        if (id === "notifications") {
          if (!("Notification" in W)) return fail("unsupported", pushSupport(ctx.info).why || "這個瀏覽器不支援通知");
          return Promise.resolve(Notification.requestPermission()).then(function (p) { return p === "denied" ? fail("denied", deniedText(ctx.info)) : { ok: true, state: p === "default" ? "prompt" : p }; });
        }
        if (id === "install") {
          if (ctx.info.standalone) return { ok: true, state: "granted" };
          try { if (W.WarmthOS && W.WarmthOS.installGuide) { W.WarmthOS.installGuide(); return { ok: true, state: "prompt", text: "已打開「加入主畫面」的步驟" }; } } catch (e) { /* 略過 */ }
          return fail("need-setup", "用瀏覽器的分享或選單 →「加入主畫面」");
        }
        return fail("pass", "");
      },
      "notify.enable": function (a, ctx) {
        var info = ctx.info, s = pushSupport(info);
        if (!s.ok) return fail(s.code, s.why);
        if (!loggedIn()) return fail("need-setup", "要先登入餘溫帳號，才能在餘溫關著時收到通知", { needs: ["login"] });
        // 一定要先跳系統的「允許通知」：前面不能先等網路（iPhone 只認她點的那一下）
        var ask = permission() === "granted" ? Promise.resolve("granted") : Promise.resolve(Notification.requestPermission());
        return ask.then(function (p) {
          if (p === "denied") return fail("denied", deniedText(info));
          if (p !== "granted") return fail("cancel", "沒有允許通知");
          return server(true).then(function (srv) {
            if (!srv.ready) return fail("need-setup", "系統已允許通知。" + unavailable(srv), { permission: "granted" });
            return subscribe(srv);
          });
        });
      },
      "notify.status": function () {
        var st = state(), p = permission();
        return { ok: true, permission: p === "default" ? "prompt" : p, channel: st.sub && p === "granted" ? "webpush" : p === "granted" ? "local" : "none", scheduled: Number(st.scheduled) || 0, next: st.next || null, syncedAt: st.syncedAt || 0, loggedIn: loggedIn() };
      },
      "notify.sync": function (a) {
        var items = Array.isArray(a && a.items) ? a.items : [];
        var st = state();
        if (!items.length && !st.scheduled && !st.dirty) return { ok: true, scheduled: 0, skipped: true };
        if (items.length && !(st.sub && permission() === "granted")) return fail("need-setup", "這台還沒打開通知", { needs: ["notifications"] });
        if (!loggedIn()) return fail("need-setup", "要先登入餘溫帳號", { needs: ["login"] });
        var clean = items.slice(0, 30).map(function (x) { return { id: String(x.id), at: Number(x.at), kind: x.kind || "message", title: String(x.title || "餘溫").slice(0, 60), body: String(x.body || "").slice(0, 120), url: String(x.url || "/"), tag: String(x.tag || "") }; });
        setState({ dirty: true });
        return call("PUT", "/schedule", { deviceId: deviceId(), items: clean }, { keepalive: isHidden() }).then(function (r) {
          if (!r || r.ok === false) return r || fail("error", "排程沒有更新");
          var next = clean.slice().sort(function (x, y) { return x.at - y.at; })[0] || null;
          setState({ scheduled: Number(r.scheduled) || 0, items: clean, next: next ? { at: next.at, body: next.body, kind: next.kind } : null, syncedAt: Date.now(), dirty: false });
          return { ok: true, scheduled: Number(r.scheduled) || 0, subscribed: r.subscribed !== false };
        });
      },
      "notify.cancel": function (a) {
        var st = state(), list = Array.isArray(st.items) ? st.items : [];
        var rest = list.filter(function (x) { return !(a && ((a.id && x.id === a.id) || (a.tag && x.tag === a.tag))); });
        if (rest.length === list.length) return { ok: true, scheduled: list.length };
        return adapter.methods["notify.sync"]({ items: rest });
      },
      "share.pending": function () {
        var p = ssGet(SS_SHARE);
        ssSet(SS_SHARE, null);
        return { ok: true, items: p ? [p] : [] };
      },
    },
  };
  if (W.YWDevice) W.YWDevice.register(adapter);
  else (W.__ywDeviceQ = W.__ywDeviceQ || []).push(adapter);

  /* ============================================================
     每個平台都跑：排推播、打開對的聊天、分享進來、新版提示
     ============================================================ */
  var NAMES = {};
  function pushSettings() { var s = window.YWPreferences ? window.YWPreferences.notifications() : lsGet("warmth.settings") || {}; return { notify: s.notify !== false, preview: !!(state().preview) }; }
  function inDnd(at) { try { return !!(W.YWRing && W.YWRing.inDnd && W.YWRing.inDnd(new Date(at))); } catch (e) { return false; } }
  /** 後端列出來的 → 通知的字（只有角色名字與固定的話；提醒開了預覽才帶她自己設的提醒文字） */
  function compose(x, preview) {
    var n = String(x.name || "TA").slice(0, 20), body;
    if (/[A-Za-z0-9]$/.test(n)) n += " ";   // 英文名字後面空一格：「Leo 傳了一則訊息」
    if (x.kind === "call") body = n + "打電話來叫妳";
    else if (x.kind === "reminder") body = preview && x.label ? (n + "提醒妳：" + x.label).slice(0, 120) : n + "有件事要提醒妳";
    else body = n + "傳了一則訊息";
    return { id: String(x.id), at: Number(x.at), kind: x.kind || "message", characterId: x.characterId || "", title: "餘溫", body: body, url: idnTag(String(x.url || "/")), tag: String(x.tag || "") };
  }
  /* --- 多重身分（yw-idn.js）：每個身分的聊天在自己的資料裡，通知要記得是哪個身分排的 ---
     · 通知的網址帶上 idn=<身分 id>；點開時目前不是那個身分，就不在這個身分裡開聊天，改打開快速切換（標出那個身分），
       網址先記在那個身分自己的空間，切過去之後再打開。
     · 每個身分有自己的裝置代號（yw.device.id 在各自的空間），伺服器上的排程以裝置代號分開；
       換到別的身分時，把其他身分在伺服器上還沒送的排程清掉，只留目前這個身分的（切回去時它會自己重排）。 */
  function idnApi() { return W.YWIdn && typeof W.YWIdn.active === "function" ? W.YWIdn : null; }
  function idnNow() { try { var Y = idnApi(), a = Y && Y.online && Y.online() ? Y.active() : null; return (a && a.identity_id) || ""; } catch (e) { return ""; } }
  function idnTag(url) {
    var id = idnNow();
    if (!id || !/^\/chat\//.test(url) || /[?&]idn=/.test(url)) return url;
    return url + (url.indexOf("?") >= 0 ? "&" : "?") + "idn=" + encodeURIComponent(id);
  }
  function idnOf(url) { var m = /[?&]idn=([0-9a-f-]{36})/i.exec(String(url || "")); return m ? m[1].toLowerCase() : ""; }
  function idnElsewhere(url) {
    var want = idnOf(url), Y = idnApi();
    if (!want || !Y) return false;
    var now = idnNow();
    if (!now || now === want) return false;
    var st = null; try { st = Y.state(); } catch (e) { st = null; }
    var d = st && (st.list || []).filter(function (x) { return x.identity_id === want; })[0];
    if (!d || (d.status !== "active" && d.status !== "suspended")) return true;   // 那個身分已經不在了：不在這個身分裡打開
    try { if (Y.raw && Y.raw.set && Y.raw.key) Y.raw.set(Y.raw.key(want, "warmth.push.open"), JSON.stringify({ url: String(url), at: Date.now() })); } catch (e) { /* 略過 */ }
    try { if (W.WarmthOS && W.WarmthOS.identitySheet) W.WarmthOS.identitySheet({ focus: want }); } catch (e) { /* 略過 */ }
    return true;
  }
  function idnPendingOpen() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem("warmth.push.open") || "null"); localStorage.removeItem("warmth.push.open"); } catch (e) { v = null; }
    if (v && v.url && Date.now() - (+v.at || 0) < 30 * 60000) whenOS(function () { openTarget(v.url); });
  }
  function idnClearOthers() {
    var Y = idnApi(), me = idnNow();
    if (!Y || !me || !Y.raw || !Y.raw.get || !Y.raw.key) return Promise.resolve(0);
    var st = null; try { st = Y.state(); } catch (e) { st = null; }
    var mine = deviceId(), jobs = [];
    ((st && st.list) || []).forEach(function (d) {
      var id = d && d.identity_id;
      if (!id || id === me) return;
      var dv = null, ps = null;
      try { dv = Y.raw.get(Y.raw.key(id, LS_DEV)); ps = JSON.parse(Y.raw.get(Y.raw.key(id, LS_PUSH)) || "null"); } catch (e) { dv = null; }
      if (!dv || dv === mine || !/^[\w-]{6,64}$/.test(dv) || !ps || !(Number(ps.scheduled) > 0 || ps.dirty)) return;
      jobs.push(call("PUT", "/schedule", { deviceId: dv, items: [] }, { keepalive: isHidden() }).then(function (r) {
        if (r && r.ok !== false) { ps.scheduled = 0; ps.items = []; ps.next = null; ps.dirty = false; try { Y.raw.set(Y.raw.key(id, LS_PUSH), JSON.stringify(ps)); } catch (e) { /* 略過 */ } }
        return r;
      }));
    });
    return Promise.all(jobs).then(function () { return jobs.length; }, function () { return 0; });
  }
  /** 告訴頁內後端哪些主動訊息真的排上推播了（空物件＝清掉） */
  function promise(P, keep) {
    try { return fetch("/api/push/promise", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ promise: P || {} }), keepalive: !!keep }).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); }
  }
  var Sched = {
    running: false, again: false, timer: 0, lastKey: "", lastAt: 0, last: null,
    /** why：boot｜tick｜chat｜hidden｜visible｜manual */
    run: function (why) {
      var D = dev();
      if (!D) return Promise.resolve(null);
      if (Sched.running) { Sched.again = true; return Promise.resolve(null); }
      var on = D.privacy && D.privacy.enabled("push"), set = pushSettings();
      if (!on || !set.notify) {
        // 關掉了：只在伺服器上還有排程時清空（核心允許空陣列不受開關限制）；「排過」的帳本也清掉（不然之後打開會跳過時間閘門補上）
        Sched.lastKey = "";
        promise({});
        return D.notify.sync([]).then(function (r) { Sched.last = r; return r; });
      }
      Sched.running = true;
      idnClearOthers();
      var hidden = isHidden() || why === "hidden";
      return fetch("/api/push/prepare", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hours: 24, max: 3, minLeadSec: hidden ? 60 : 600 }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var raw = j && Array.isArray(j.items) ? j.items : [];
          var items = raw.filter(function (x) { return x.kind !== "message" || !inDnd(x.at); }).map(function (x) { NAMES[x.characterId] = x.name; return compose(x, set.preview); });
          var key = JSON.stringify(items.map(function (x) { return [x.id, x.at, x.body]; }));
          // 真的排上去的主動訊息才記進「排過」的帳本（勿擾時段濾掉的、排程失敗的都不算）
          var P = {}, want = {}, P0 = (j && j.promise) || {};
          items.forEach(function (x) { if (x.kind === "message" && x.characterId) want[x.characterId] = 1; });
          Object.keys(P0).forEach(function (k) { if (want[k]) P[k] = P0[k]; });
          // 一樣的排程、半小時內同步過：不用再打一次網路（切到背景時一律送，確保關掉前是最新的）
          if (!hidden && why !== "manual" && key === Sched.lastKey && Date.now() - Sched.lastAt < 30 * 60000) return { ok: true, same: true, scheduled: items.length };
          return D.notify.sync(items).then(function (r) {
            if (r && r.ok) { Sched.lastKey = key; Sched.lastAt = Date.now(); }
            promise(r && r.ok ? P : {}, hidden);
            return r;
          });
        })
        .catch(function (e) { return fail("error", String((e && e.message) || e)); })
        .then(function (r) {
          Sched.running = false; Sched.last = r;
          if (Sched.again) { Sched.again = false; setTimeout(function () { Sched.run("again"); }, 500); }
          return r;
        });
    },
    soon: function (why, ms) { clearTimeout(Sched.timer); Sched.timer = setTimeout(function () { Sched.run(why); }, ms); },
    start: function () {
      if (Sched.started) return;
      Sched.started = true;
      // 剛換過身分（伺服器上可能還有上一個身分的排程）：早一點同步
      var idnLast = "", idnCur = idnNow();
      try { idnLast = (W.YWIdn && W.YWIdn.raw ? W.YWIdn.raw.get("yw.idn.pushfor") : "") || ""; } catch (e) { idnLast = ""; }
      setTimeout(function () { Sched.run("boot"); }, idnCur && idnLast && idnLast !== idnCur ? 2500 : 15000);
      try { if (idnCur && W.YWIdn && W.YWIdn.raw) W.YWIdn.raw.set("yw.idn.pushfor", idnCur); } catch (e) { /* 略過 */ }
      idnPendingOpen();
      setInterval(function () { if (!isHidden()) Sched.run("tick"); }, 10 * 60000);
      document.addEventListener("visibilitychange", function () { if (isHidden()) Sched.run("hidden"); else Sched.soon("visible", 2500); });
      W.addEventListener("pagehide", function () { Sched.run("hidden"); });
      // 聊天有新訊息（她說話、TA 回話）→ 主動訊息的時間會重排，等一下再同步
      var hook = function () {
        try {
          if (!W.WarmthOS || typeof W.WarmthOS.subscribe !== "function") return false;
          W.WarmthOS.subscribe(function (ev) { if (ev && (ev.type === "message" || ev.type === "messages_removed")) Sched.soon("chat", 20000); });
          return true;
        } catch (e) { return false; }
      };
      var tries = 0;
      (function wait() { if (!hook() && ++tries < 40) setTimeout(wait, 1500); })();
      var D = dev();
      if (D && D.on) D.on("privacy", function (e) {
        if (!e || !(e.feature === "push" || e.paused !== undefined)) return;
        Sched.soon("privacy", 300);
        if (D.info.native) return;
        // 網頁推播：關掉或全部暫停 → 退訂（不然 iPhone 捷徑排的「放下手機」還是會送到這台）；恢復 → 通知已允許就自己重新訂閱
        if (!D.privacy.enabled("push")) unsubscribe(e.paused ? "paused" : "off").then(function () { if (emitCore) emitCore("caps", null); });
        else Promise.resolve(unsubbing).then(function () {
          if (!D.privacy.enabled("push") || permission() !== "granted" || state().sub || !hasPushAPI() || !loggedIn()) return null;
          return server(false).then(function (srv) { return srv.ready ? subscribe(srv) : null; }).then(function () { if (emitCore) emitCore("caps", null); Sched.soon("resub", 600); });
        });
      });
    },
  };
  W.YWPushSched = { open: function (url) { whenOS(function () { openTarget(url); }); return true; }, foreign: function (url) { return idnElsewhere(url); }, unsubscribe: unsubscribe, run: function () { return Sched.run("manual"); }, get last() { return Sched.last; }, compose: compose, setPreview: function (on) { setState({ preview: !!on }); Sched.lastKey = ""; return Sched.run("manual"); }, get preview() { return !!state().preview; }, test: function () { return call("POST", "/test", { deviceId: deviceId() }); }, server: server, deviceId: deviceId };

  /* --- 開機時：訂閱還在不在（推播服務會換網址；sw.js 的 pushsubscriptionchange 只能在本機重新訂閱） --- */
  function recheck() {
    var D = dev(), st = state();
    if (!D || !st.sub || D.info.native || !hasPushAPI()) return;
    // 登出了、或開關關著／全部暫停（例如上次關掉時沒網路）：把訂閱收回
    if (!loggedIn() || !D.privacy.enabled("push") || permission() !== "granted") { unsubscribe(!loggedIn() ? "logout" : "off"); return; }
    swReg().then(function (reg) {
      if (!reg || !reg.pushManager) return;
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub && sub.endpoint === st.endpoint) return;
        return server(false).then(function (srv) { if (srv.ready) return subscribe(srv); });
      });
    }).catch(function () { /* 下次再試 */ });
  }

  /* --- 打開對的畫面（點通知、主畫面捷徑） --- */
  function openTarget(url) {
    var O = W.WarmthOS;
    if (!O || typeof O.nav !== "function") return false;
    var u = String(url || "");
    if (idnElsewhere(u)) return true;   // 別的身分排的通知：不在這個身分裡開聊天（見上面的多重身分）
    var L = /^\/link\/(room|social|moment|mini)\/([\w\/=-]+)$/.exec(u);   // 真人好友的通知：網址由伺服器的 warmth_link__push 給
    if (L) {
      var a = L[2].split("/"), hash = L[1] === "room" ? "Link.html#room=" + a[0] : L[1] === "social" ? "Social.html#" + a[0] : L[1] === "moment" ? "Moments.dc.html#m=" + a[0] : "Mini.html#room=" + a[0] + (a[1] ? "&app=" + a[1] : "") + (a[2] ? "&item=" + a[2] : "");
      try { O.nav(new URL("os/" + hash, document.baseURI).href, {}); } catch (e) { return false; }
      return true;
    }
    var m = /^\/chat\/([\w-]+)/.exec(u);
    var page = m ? "Main" : u === "chat" ? "Main" : u === "watch" ? "Watch" : u === "device" ? "Device" : "";
    if (!page) return true;
    if (m) {
      try {
        if (O.current === "Main") {
          var f = document.querySelector(".wos-win.top iframe"), w = f && f.contentWindow, inst = w && w.WOS && w.WOS.instance && w.WOS.instance();
          if (inst && inst.__openConv && inst.__openConv(m[1])) return true;
        }
      } catch (e) { /* 改用下面的方式 */ }
      try { sessionStorage.setItem("wos.openConv", m[1]); } catch (e) { /* 略過 */ }
    }
    var file = page === "Main" ? "os/Main.dc.html" : "os/" + page + ".html";
    try { O.nav(new URL(file, document.baseURI).href, {}); } catch (e) { return false; }
    return true;
  }
  function whenOS(fn) {
    var n = 0;
    (function wait() {
      var O = W.WarmthOS;
      if (O && typeof O.nav === "function" && document.querySelector(".wos-win")) { setTimeout(fn, 400); return; }
      if (++n < 120) setTimeout(wait, 500);
    })();
  }
  function readLaunch() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var open = q.get("yw_open");
    var st = q.get("yw_st"), sx = q.get("yw_sx"), su = q.get("yw_su");
    if (!open && st == null && sx == null && su == null) return;
    ["yw_open", "yw_st", "yw_sx", "yw_su"].forEach(function (k) { q.delete(k); });
    var rest = q.toString();
    try { history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash); } catch (e) { /* 略過 */ }
    if (st != null || sx != null || su != null) {
      // 從別的 App 分享進來（Android Chrome 安裝後的分享選單）：網址常常藏在 text 裡
      var text = String(sx || ""), url = String(su || "");
      // 網址停在全形標點前（小紅書的分享文案是「…https://xhslink.com/a/xxx，复制本条信息…」）
      if (!url) { var m = /https?:\/\/[^\s，。、；：！？「」『』【】（）<>"']+/.exec(text); if (m) url = m[0].replace(/[,.;!?)]+$/, ""); }
      var item = { kind: url ? "url" : "text", url: url || undefined, text: [st, text].filter(Boolean).join("\n").slice(0, 2000) || undefined, from: "share-target", at: Date.now() };
      ssSet(SS_SHARE, item);
      whenOS(function () { try { if (emitShare) emitShare("share", item); } catch (e) { /* 略過 */ } openTarget("watch"); });
      return;
    }
    whenOS(function () { openTarget(open); });
  }
  /* 好友邀請、名片、群邀請的連結（?add=、?card=、?group=、?ask= 匿名箱）：index.html 先記在 yowen_invite，因為登入門會把網址後面的字丟掉。
     等真的登入了才打開那張名片；只是打開，要不要加還是自己按。放超過七天就不算 */
  function readInvite() {
    var KEY = "yowen_invite", x = null;
    try { x = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { x = null; }
    if (!x || !/^[\w-]{6,40}$/.test(x.c || "") || !(Date.now() - x.t < 7 * 864e5)) { try { localStorage.removeItem(KEY); } catch (e) { /* 略過 */ } return; }
    var page = x.k === "card" ? "Profile.html#card=" : x.k === "group" ? "Social.html#joingroup=" : x.k === "ask" ? "Social.html#anon=" : "Social.html#add=";
    whenOS(function () {
      var ID = W.YowenID;
      Promise.resolve(ID && ID.ready && ID.ready()).then(function () {
        if (!ID || !ID.session()) return;   // 還沒登入：留著，登入後重新開啟時再讀
        try { W.WarmthOS.nav(new URL("os/" + page + x.c, document.baseURI).href, {}); localStorage.removeItem(KEY); } catch (e) { /* 下次再打開 */ }
      }, function () { /* 下次再打開 */ });
    });
  }
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      navigator.serviceWorker.addEventListener("message", function (e) {
        var d = e && e.data;
        if (!d || typeof d !== "object") return;
        if (d.type === "yw-open") whenOS(function () { openTarget(d.url); });
        else if (d.type === "yw-push-resubscribe") recheck();
      });
    } catch (e) { /* 略過 */ }
  }

  /* --- 新版提示：主畫面版一直開著（iPhone 主畫面沒有重新整理鈕）時，網站更新了輕輕說一聲 --- */
  var Upd = { base: "", shown: false, hiddenAt: 0 };
  function stamp() {
    return fetch("./index.html", { method: "HEAD", cache: "no-store" }).then(function (r) {
      if (!r.ok) return "";
      return (r.headers.get("etag") || "") + "|" + (r.headers.get("last-modified") || "");
    }).catch(function () { return ""; });
  }
  function busyNow() { return /^#\/call\//.test(location.hash) || document.documentElement.classList.contains("wos-oncall"); }
  function checkUpdate() {
    if (Upd.shown || isHidden()) return;
    stamp().then(function (s) {
      if (!s || s === "|") return;
      if (!Upd.base) { Upd.base = s; return; }
      if (s !== Upd.base && !busyNow()) showUpdate();
    });
  }
  function showUpdate() {
    if (Upd.shown || document.getElementById("yw-upd")) return;
    Upd.shown = true;
    var css = document.createElement("style");
    css.textContent = "#yw-upd{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 40px);z-index:10060;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100vw - 32px);white-space:nowrap;min-height:54px;padding:0 5px 0 18px;border-radius:27px;" +
      "font:600 14px/1.2 -apple-system,BlinkMacSystemFont,\"PingFang TC\",\"Noto Sans TC\",sans-serif;color:#EAF1FF;background:rgba(18,26,52,.82);-webkit-backdrop-filter:blur(22px) saturate(130%);backdrop-filter:blur(22px) saturate(130%);" +
      "box-shadow:inset 0 0 0 1px rgba(190,215,255,.18),inset 0 1px 0 rgba(255,255,255,.08),0 18px 40px -18px rgba(0,0,0,.8);transform:translate(-50%,8px);opacity:0;transition:transform .42s cubic-bezier(.22,1,.36,1),opacity .3s}" +
      "#yw-upd.on{transform:translate(-50%,0);opacity:1}#yw-upd button{min-height:44px;padding:0 16px;border:0;border-radius:22px;font:inherit;cursor:pointer}" +
      "#yw-upd .go{color:#07102B;background:#8FB8FF}#yw-upd .x{width:44px;padding:0;display:grid;place-items:center;background:transparent;color:#9AA9CF}#yw-upd .x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}" +
      "#yw-upd button:focus-visible{outline:2px solid #8FB8FF;outline-offset:2px}@media (prefers-reduced-motion:reduce){#yw-upd{transition:opacity .16s;transform:translate(-50%,0)}}";
    document.head.appendChild(css);
    var el = document.createElement("div");
    el.id = "yw-upd"; el.setAttribute("role", "status");
    el.innerHTML = "<span>餘溫更新了</span><button type=\"button\" class=\"go\">重新整理</button><button type=\"button\" class=\"x\" aria-label=\"先不要\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6.5 6.5l11 11M17.5 6.5l-11 11\"/></svg></button>";
    el.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button");
      if (!b) return;
      if (b.classList.contains("go")) { location.reload(); return; }
      el.classList.remove("on"); setTimeout(function () { el.remove(); }, 400);
    });
    document.body.appendChild(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add("on"); }); });
  }

  W.YWUpdate = { check: checkUpdate, get shown() { return Upd.shown; } };

  function boot() {
    readLaunch();
    readInvite();
    Sched.start();
    setTimeout(recheck, 8000);
    // 登出（登入憑證被清掉）：把這台的推播訂閱收回
    W.addEventListener("storage", function (e) { if (e && e.key === "yowen_supabase_auth_v1" && !storedToken()) { lastToken = ""; setTimeout(recheck, 500); } });
    document.addEventListener("yowen:logout", function () { var t = lastToken; lastToken = ""; if (state().sub) unsubscribe("logout", t); });
    document.addEventListener("visibilitychange", function () { if (!isHidden()) setTimeout(recheck, 1500); });
    // 新版提示：開機兩分鐘後記下現在的版本；之後每小時、或在背景超過 20 分鐘回來時比一次
    setTimeout(checkUpdate, 120000);
    setInterval(checkUpdate, 60 * 60000);
    document.addEventListener("visibilitychange", function () {
      if (isHidden()) { Upd.hiddenAt = Date.now(); return; }
      if (Upd.hiddenAt && Date.now() - Upd.hiddenAt > 20 * 60000) setTimeout(checkUpdate, 3000);
    });
  }
  if (typeof document === "undefined" || !document.addEventListener) return;   // 沒有畫面的環境（Node 測試）不跑
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
