/* YWDevice 轉接檔：捷徑收件匣、iPhone／iPad 網頁版開 App、「放下手機」——擁有者：iphone
   ──────────────────────────────────────────────────────────────
   1. 收件匣（每個平台都登記；iPhone 原生 App 沒實作的 inbox.* 也落到這裡）
      inbox.status/devices/createDevice/revokeDevice/pull/ack/clear → Supabase Edge Function「inbox」（登入 JWT）
      權杖只在產生那一次回給頁面（「捷徑與收件匣」頁顯示、讓她拷貝），這裡不存。
   2. iPhone／iPad 網頁版（其他平台回 pass）
      apps.list   App 對照表（網頁不知道有沒有裝：installed:null）
      apps.open   用 URL scheme 打開，**一定要在她點的那一下裡呼叫**；之後 2.6 秒內頁面沒有被切到背景，就照實回「沒有打開」，
                  附上 App Store 與網頁版連結（store、web）。apps.try 一樣，但不經過「幫妳打開別的 App」開關（她自己在對照表按的）。
      nudge.*     「放下手機」的規則存到收件匣（PUT /inbox/nudge）：捷徑「打開抖音時」送 app.open，伺服器排推播；原生 App 由 ios 轉接檔自己排本機通知。
   3. 交給 TA（只在有畫面的瀏覽器裡跑；window.YWInbox）——收件匣、也包括從別的 App 進來的東西（分享選單、捷徑「問 TA」、
      Android 小泡泡「給 TA 看這個畫面」、iPhone 螢幕廣播看到的畫面、網頁的分享目標）：每個平台同一個出口
      開機、回到前景、一起看頁開著時每 15 秒拉一次收件匣；拉到的東西：
        圖片（分享進來的、捷徑截圖、背面輕點）→ 不直接交給 TA：打開「給 TA 看畫面」的面板（yw-screen.js，YWDevice.screenSense.review），
          先在這台裝置上辨識、塗黑卡號和驗證碼、給她看預覽，她按傳送才傳。全部暫停時先收著，恢復後再給她看。
        其他：一起看頁開著 → 先交給一起看（YWInbox.claim）；再其他 → 用聊天交給 TA。
        iMessage → 請 TA 幫忙想怎麼回（她自己複製去回，不代發）；打開／關閉 App 的事件 → 只記在這台裝置（「捷徑與收件匣」頁看得到）。
      交給 TA 之後叫伺服器刪掉（ack）。交給誰：捷徑帶 to＝角色名字 → 她在「捷徑與收件匣」選的 → 最近聊過的那位。
   規格：scratchpad/app/arch/APP-ARCH.md §1.2、§5.2、§7.2。 */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : globalThis;
  var LS_HANDED = "yw.inbox.h", LS_DONE = "yw.inbox.d", LS_TO = "yw.inbox.to", LS_EVENTS = "yw.inbox.events", LS_BUILT = "yw.shortcuts.built", LS_APPOK = "yw.apps.ok";

  /* ---------- 小工具 ---------- */
  function fail(code, text, extra) { var r = { ok: false, code: code, text: text }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }
  function lsGet(k, d) { try { var v = JSON.parse(W.localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就只在這次有效 */ } }
  function now() { return Date.now(); }
  function later(fn, ms) { try { return W.setTimeout(fn, ms); } catch (e) { return 0; } }
  function clearLater(id) { if (id) W.clearTimeout(id); }
  function hasDoc() { return typeof W.document !== "undefined" && W.document && typeof W.document.addEventListener === "function"; }

  /* ---------- 收件匣函式（Supabase Edge Function「inbox」）與登入 ---------- */
  function authCfg() { return W.YOWEN_AUTH_CONFIG || null; }
  function fnURL(path) {
    var c = authCfg(), base = c && c.supabaseUrl ? String(c.supabaseUrl).replace(/\/+$/, "") : "";
    return base ? base + "/functions/v1/inbox" + (path || "") : "";
  }
  function apikey() { var c = authCfg(); return c ? String(c.supabasePublishableKey || c.supabaseAnonKey || "") : ""; }
  function storedToken() {
    try { var s = JSON.parse(W.localStorage.getItem("yowen_supabase_auth_v1") || "null"); var t = s && (s.access_token || (s.currentSession && s.currentSession.access_token)); return t ? String(t) : ""; } catch (e) { return ""; }
  }
  function token() {
    try {
      var Y = W.YowenID;
      if (Y && typeof Y.accessToken === "function") return Promise.resolve(Y.accessToken()).then(function (t) { return t || storedToken(); }, storedToken);
    } catch (e) { /* 略過 */ }
    return Promise.resolve(storedToken());
  }
  function loggedIn() { return !!storedToken(); }
  function req(method, path, body, ctx) {
    var url = fnURL(path);
    if (!url) return Promise.resolve(fail("need-setup", "收件匣還沒設定（找不到 Supabase 網址）", { needs: ["login"] }));
    return token().then(function (t) {
      if (ctx && ctx.current && !ctx.current()) return fail("off","收件匣權限已變更");
      if (!t) return fail("need-setup", "要先登入餘溫帳號，收件匣才知道是妳的", { needs: ["login"] });
      var h = { "Content-Type": "application/json", Authorization: "Bearer " + t };
      if (apikey()) h.apikey = apikey();
      return W.fetch(url, { method: method, headers: h, signal:ctx && ctx.signal, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" }).then(function (r) {
        return r.text().then(function (txt) {
          var j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
          if (r.ok) { if (j && typeof j === "object" && j.ok === undefined) j.ok = true; return j || { ok: true }; }
          var code = r.status === 401 ? "need-setup" : r.status === 404 && !j ? "need-setup" : r.status === 429 ? "busy" : r.status === 503 ? "need-setup" : "error";
          var text = (j && (j.message || j.error)) || (r.status === 404 ? "收件匣還沒部署（Supabase 找不到 inbox 函式）" : "收件匣回了 " + r.status);
          return fail(code, text, { status: r.status, serverCode: j && j.code });
        });
      }, function () { return fail("error", "連不到收件匣，等一下再試"); });
    });
  }
  var srvCache = null, srvWait = null;
  function server(fresh) {
    if (!fresh && srvCache && now() - srvCache.at < (srvCache.offline ? 60000 : 5 * 60000)) return Promise.resolve(srvCache);
    if (srvWait) return srvWait;
    if (!fnURL()) return Promise.resolve({ ready: false, why: "沒有設定 Supabase", at: now() });
    // A stalled metadata endpoint must not pin every subsequent read.
    var ctrl=W.AbortController ? new W.AbortController() : null;
    var timer, request=Promise.resolve().then(function () {
      return W.fetch(fnURL(""), { cache: "no-store", signal:ctrl && ctrl.signal,
        headers: apikey() ? { apikey: apikey() } : {} });
    }).then(function (r) {
      if (r.status === 404) return { ready: false, why: "收件匣還沒部署：到 Supabase 新增 inbox 函式" };
      return r.json().then(function (j) { return { ready: !!(j && j.ready), why: (j && j.why) || "" }; });
    });
    srvWait=Promise.race([request,new Promise(function (_,reject) {
      timer=later(function () { if (ctrl) ctrl.abort(); reject(Error("timeout")); },8000);
    })]).catch(function () { return { ready: false, why: "連不到收件匣", offline: true }; }).then(function (x) {
      clearLater(timer);
      srvWait = null; x.at = now();
      srvCache = x;                                  // 連不到的也記一分鐘，不要每次讀能力表都再打一次
      return x;
    });
    return srvWait;
  }

  /* ---------- 交出去過的、交給 TA 了的（避免同一件交兩次） ---------- */
  function prune(m, maxAge) { var t = now(), o = {}, keys = Object.keys(m || {}).filter(function (k) { return t - m[k] < maxAge; }).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 300); keys.forEach(function (k) { o[k] = m[k]; }); return o; }
  function handed() { return prune(lsGet(LS_HANDED, {}), 864e5); }
  function done() { return prune(lsGet(LS_DONE, {}), 4 * 864e5); }
  function markHanded(ids) { var m = handed(); ids.forEach(function (id) { m[id] = now(); }); lsSet(LS_HANDED, m); }
  function markDone(ids) { var m = done(), h = handed(); ids.forEach(function (id) { m[id] = now(); delete h[id]; }); lsSet(LS_DONE, m); lsSet(LS_HANDED, h); }

  /* ---------- App 對照表（iOS）：scheme 都沒在真機驗證過；App Store 連結的 id 也沒辦法在這台機器查證 ---------- */
  var STORE = { douyin: 1142110895, xhs: 741292507, tiktok: 835599320, bilibili: 736536022, youtube: 544007664, kuaishou: 440948110, netflix: 363590051, instagram: 389801252,
    threads: 6446901002, weibo: 350962117, x: 333903271, facebook: 284882215, zhihu: 432274380, line: 443904275, wechat: 414478124, qq: 444934666, telegram: 686449807,
    messenger: 454638411, discord: 985746746, spotify: 324684580, netease: 590338362, qqmusic: 414603431, taobao: 387682726, shortcuts: 915249334 };
  var CN_ONLY = { douyin: 1, kuaishou: 1 };   // 只在中國區 App Store 上架（台灣的 Apple ID 搜不到）
  var APPS = {};
  Object.keys(STORE).forEach(function (id) {
    APPS[id] = { ios: { verified: false, store: "https://apps.apple.com/app/id" + STORE[id] } };
    if (CN_ONLY[id]) APPS[id].ios.region = "cn";
  });
  function iosWeb(info) { return info.os === "ios" && !info.native; }
  function appOk() { return lsGet(LS_APPOK, {}); }

  /* 用 URL scheme 打開：之後看頁面有沒有真的被切到背景（有＝打開了；沒有＝沒裝或按了取消） */
  function openScheme(app) {
    var ios = app.ios || {}, name = app.name;
    var extra = { app: app.id, store: ios.store || "", web: app.web || "", region: ios.region || "" };
    if (!ios.scheme) return Promise.resolve(fail("unsupported", "iPhone 上開不了「" + name + "」", extra));
    var doc = W.document, gone = false, blurred = false, t0 = now();
    var onVis = function () { if (doc.visibilityState === "hidden") gone = true; };
    var onHide = function () { gone = true; };
    var onBlur = function () { blurred = true; };
    var off = function () { try { doc.removeEventListener("visibilitychange", onVis); W.removeEventListener("pagehide", onHide); W.removeEventListener("blur", onBlur); } catch (e) { /* 略過 */ } };
    try { doc.addEventListener("visibilitychange", onVis); W.addEventListener("pagehide", onHide); W.addEventListener("blur", onBlur); } catch (e) { /* 略過 */ }
    try { W.location.href = ios.scheme; } catch (e) { off(); return Promise.resolve(fail("error", "打不開「" + name + "」", extra)); }
    return new Promise(function (resolve) {
      (function check() {
        if (gone) {
          off();
          var m = appOk(); m[app.id] = now(); lsSet(LS_APPOK, m);
          resolve({ ok: true, text: "已打開「" + name + "」", via: "scheme", unverified: !ios.verified, app: app.id });
          return;
        }
        // 系統問「要打開嗎？」的時候頁面會失焦：多等她一下
        if (now() - t0 > (blurred ? 12000 : 2600)) {
          off();
          resolve(fail("not-opened", "沒有打開「" + name + "」：這支手機可能沒裝，或剛剛按了取消", extra));
          return;
        }
        later(check, 250);
      })();
    });
  }

  /* ---------- 方法 ---------- */
  var M = {};
  M["inbox.status"] = function (args) {
    return server(args && args.fresh).then(function (s) {
      return { ok: true, ready: !!s.ready, why: s.why || "", loggedIn: loggedIn(), url: fnURL("") };
    });
  };
  M["inbox.devices"] = function () { return req("GET", "/devices"); };
  M["inbox.createDevice"] = function (args,ctx) {
    return req("POST", "/devices", { label: String((args && args.label) || "iPhone").slice(0, 40) },ctx).then(function (r) {
      if (r && r.ok) r.url = fnURL("");
      return r;
    });
  };
  M["inbox.revokeDevice"] = function (args) {
    var id = String((args && args.id) || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("error", "通行碼代號不對");
    return req("DELETE", "/devices/" + id);
  };
  M["inbox.pull"] = function (args, ctx) {
    return req("GET", "/items", undefined,ctx).then(function (r) {
      if (ctx.current && !ctx.current()) return fail("off","收件匣權限已變更");
      if (!r || r.ok === false) return r;
      var h = handed(), d = done(), t = now(), again = [], seen = new Set();
      var items = (Array.isArray(r.items) ? r.items : []).filter(function (x) {
        if (!x || !x.id || seen.has(x.id)) return false;
        seen.add(x.id);
        if (d[x.id]) { again.push(x.id); return false; }            // 交給 TA 了、只是伺服器還沒刪
        return !(h[x.id] && t - h[x.id] < 10 * 60000);               // 剛交出去還沒交完的，十分鐘內不再交一次
      });
      if (again.length) req("POST", "/items/ack", { ids: again },ctx);
      if (items.length) markHanded(items.map(function (x) { return x.id; }));
      if (items.length) ctx.emit("inbox", { items: items, more: !!r.more });
      return { ok: true, items: items, more: !!r.more, logWhat: "收下了收件匣的 " + items.length + " 件東西", logPreview: summary(items) };
    });
  };
  M["inbox.ack"] = function (args) {
    var ids = (args && Array.isArray(args.ids) ? args.ids : []).map(String).filter(function (x) { return /^[0-9a-f-]{36}$/i.test(x); });
    if (!ids.length) return { ok: true, deleted: 0 };
    markDone(ids);
    return req("POST", "/items/ack", { ids: ids });
  };
  M["inbox.clear"] = function () { return req("DELETE", "/items"); };

  // iPhone／iPad 網頁版才處理；其他平台交給下一個（核心的通用做法或原生轉接檔）
  function iosOnly(fn) { return function (args, ctx) { return iosWeb(ctx.info) ? fn(args, ctx) : fail("pass", ""); }; }
  M["apps.list"] = iosOnly(function (args, ctx) {
    var ok = appOk();
    return { ok: true, apps: ctx.catalog().filter(function (a) { return a.ios && a.ios.scheme; }).map(function (a) {
      return { id: a.id, name: a.name, kind: a.kind, installed: null, openedHere: !!ok[a.id], verified: !!a.ios.verified, store: a.ios.store || "", web: a.web || "", region: a.ios.region || "" };
    }) };
  });
  function openById(args, ctx) {
    var app = null, list = ctx.catalog();
    for (var i = 0; i < list.length; i++) if (list[i].id === (args && args.id)) app = list[i];
    if (!app) return fail("unsupported", "不認得這個 App");
    if (!hasDoc()) return fail("pass", "");                       // 沒有畫面（看不到頁面有沒有切走）：交給核心的通用連結
    return openScheme(app);
  }
  M["apps.open"] = iosOnly(openById);
  M["apps.try"] = iosOnly(openById);   // 「捷徑與收件匣」的對照表：她自己按的，不經過「幫妳打開別的 App」開關
  M["nudge.set"] = iosOnly(function (args) {
    var rules = args && Array.isArray(args.rules) ? args.rules : [];
    return req("PUT", "/nudge", { rules: rules, preview: !!(args && args.preview) });
  });
  M["nudge.clear"] = iosOnly(function () { return req("PUT", "/nudge", { rules: [], preview: false }); });
  M["nudge.status"] = iosOnly(function () { return req("GET", "/nudge").then(function (r) { if (r && r.ok) r.rule = (r.rules || [])[0] || null; return r; }); });

  function summary(items) {
    var c = { image: 0, url: 0, text: 0, message: 0, event: 0 };
    items.forEach(function (x) { c[x.kind] = (c[x.kind] || 0) + 1; });
    var s = [];
    if (c.image) s.push(c.image + " 張圖");
    if (c.url) s.push(c.url + " 個連結");
    if (c.message) s.push(c.message + " 則訊息");
    if (c.text) s.push(c.text + " 段文字");
    if (c.event) s.push(c.event + " 筆使用紀錄");
    var first = items.filter(function (x) { return x.text; })[0];
    return s.join("、") + (first ? "：" + String(first.text).slice(0, 120) : "");
  }

  /* ---------- 能力表 ---------- */
  function caps(info, ctx) {
    var t = {};
    if (fnURL() && !loggedIn()) return { inbox: { level: "setup", how: "登入餘溫，替這台裝置產生一組捷徑通行碼", needs: ["login"], note: "" } };
    return server(false).then(function (s) {
      var on = ctx.enabled("inbox");
      if (!fnURL()) t.inbox = { level: "no", how: "", needs: [], note: "這個版本沒有設定 Supabase" };
      else if (!loggedIn()) t.inbox = { level: "setup", how: "登入餘溫，替這台裝置產生一組捷徑通行碼", needs: ["login"], note: "" };
      else if (!s.ready) t.inbox = { level: "setup", how: "收件匣後端還沒架好", needs: [], note: s.why || "到 Supabase 部署 inbox 函式、執行 inbox.sql" };
      else t.inbox = on ? { level: "yes", how: "捷徑送來的東西，打開餘溫時交給 TA", needs: [], note: "" } : { level: "setup", how: "到「捷徑與收件匣」打開，產生一組捷徑通行碼", needs: ["inbox"], note: "" };
      if (iosWeb(info)) {
        var built = lsGet(LS_BUILT, {}), names = { share: "給 TA 看", backtap: "把畫面給 TA 看", nudge: "放下手機", message: "收到訊息時" };
        var have = Object.keys(names).filter(function (k) { return built[k]; });
        if (have.length && t.inbox.level === "yes") t.shortcuts = { level: "yes", how: "已建好：" + have.map(function (k) { return "「" + names[k] + "」"; }).join("、"), needs: [], note: "" };
      }
      return t;
    });
  }

  var adapter = {
    id: "iphone",
    owner: "iphone",
    priority: 20,
    match: function () { return true; },
    apps: APPS,
    caps: caps,
    methods: M,
  };
  if (W.YWDevice) W.YWDevice.register(adapter);
  else (W.__ywDeviceQ = W.__ywDeviceQ || []).push(adapter);

  /* ============================================================
     交給 TA：window.YWInbox（只在有畫面的瀏覽器裡跑）
     ============================================================ */
  if (!hasDoc()) return;
  var doc = W.document;
  var S = { claim:null, watching:0, pulling:null, read:null, lastPull:0, timer:0, more:false,
    chars:null, charsAt:0, recipient:0, pendingTimer:0, delivery:null, away:false, left:false };
  function dev() { return W.YWDevice || null; }
  function api(path, body) {
    return W.fetch(path, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { if (!r.ok) throw new Error((j && j.error) || "HTTP " + r.status); return j; }); });
  }
  function chars() {
    if (S.chars && now() - S.charsAt < 60000) return Promise.resolve(S.chars);
    return api("/api/characters").then(function (r) {
      var l = (r && (r.characters || r)) || [];
      S.chars = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id && c.kind !== "npc"; });
      S.charsAt = now();
      return S.chars;
    }).catch(function () { return S.chars || []; });
  }
  function convs() { return api("/api/conversations").then(function (r) { var l = (r && (r.conversations || r)) || []; return Array.isArray(l) ? l : []; }).catch(function () { return []; }); }
  function direct(list, cid) { return list.filter(function (c) { return c.type === "direct" && (c.members || [])[0] === cid; })[0] || null; }
  /** 指定時只交給那一位。沒有指定才從最近對話或角色清單選擇。 */
  function target(item,current) {
    return Promise.all([chars(), convs()]).then(function (r) {
      var cs = r[0], list = r[1], want = String((item && item.to) || "").trim(), c = null;
      if (current && !current()) return null;
      if (want) {
        c=cs.find(function (x) { return x.id===want; });
        if (!c) {
          var matches=cs.filter(function (x) { return x.name===want; });
          if (matches.length!==1) return null;
          c=matches[0];
        }
      } else {
        var pick=lsGet(LS_TO,"");
        if (pick) {
          c=cs.find(function (x) { return x.id===pick; });
          if (!c) return null;
        }
      }
      if (!c) {
        var recent = list.filter(function (x) { return x.type === "direct" && Number(x.last_message_at || x.lastMessageAt) > 0; })
          .sort(function (a, b) { return Number(b.last_message_at || b.lastMessageAt) - Number(a.last_message_at || a.lastMessageAt); })[0];
        if (recent) c = cs.filter(function (x) { return x.id === (recent.members || [])[0]; })[0] || null;
      }
      if (!c) c = cs[0] || null;
      if (!c) return null;
      var conv = direct(list, c.id);
      if (conv) return { ch: c, conv: conv };
      // 還沒有聊天室：讀一次記憶會順便建立（跟一起看一樣）
      return api("/api/characters/" + encodeURIComponent(c.id) + "/memories").catch(function () { return null; }).then(convs).then(function (l2) { var cv = direct(l2, c.id); return cv ? { ch: c, conv: cv } : null; });
    });
  }
  function dataToBlob(d) {
    var m = /^data:([\w/+.-]+);base64,(.*)$/.exec(String(d || ""));
    if (!m) return null;
    var bin = W.atob(m[2]), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new W.Blob([a], { type: m[1] });
  }
  function upload(dataUrl) {
    var b = dataToBlob(dataUrl);
    if (!b) return Promise.reject(new Error("圖片讀不出來"));
    var fd = new W.FormData(); fd.append("file", b, "inbox.jpg");
    return W.fetch("/api/upload", { method: "POST", body: fd }).then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.url) throw new Error((j && j.error) || "圖片沒有上傳成功"); return j.url; });
  }
  var APPNAME = { douyin: "抖音", xhs: "小紅書", tiktok: "TikTok", bilibili: "B 站", youtube: "YouTube", instagram: "Instagram", threads: "Threads", weibo: "微博", imessage: "iMessage" };
  /** 一件東西 → 聊天裡她說的一句話（＋圖） */
  function asMessage(it) {
    var where = it.app && APPNAME[it.app] ? APPNAME[it.app] : "";
    if (it.kind === "image" && it.source === "broadcast") return { text: "（一起看的時候截到的畫面）" };
    if (it.kind === "image") return { text: (it.source === "backtap" || it.source === "overlay" ? (where ? "（我在" + where + "，把現在的畫面截給你看）" : "（我把現在的畫面截給你看）") : "（給你看這張）") + (it.text ? "\n" + it.text : "") };
    if (it.kind === "url") return { text: it.text && it.url && it.text.indexOf(it.url) >= 0 ? it.text.trim() : (it.text ? it.text.trim() + "\n" : "給你看這個：\n") + it.url };
    if (it.kind === "message") return { text: "「" + (it.from || "有人") + "」傳了一則訊息給我：\n「" + it.text + "」\n幫我想想怎麼回比較好？給我兩三種說法，我自己去回。" };
    return { text: String(it.text || "") };
  }
  function tell(t) { try { if (W.WarmthIsland && W.WarmthIsland.note) { W.WarmthIsland.note(t); return; } } catch (e) { /* 略過 */ } try { W.WarmthOS && W.WarmthOS.toast(t); } catch (e) { /* 略過 */ } }
  function logEvents(evs) {
    if (!evs.length) return;
    var l = lsGet(LS_EVENTS, []);
    l = evs.map(function (x) { return { at: x.at || now(), app: x.app || "", text: String(x.text || "").slice(0, 80) }; }).concat(Array.isArray(l) ? l : []).slice(0, 30);
    lsSet(LS_EVENTS, l);
  }
  /** 用聊天交給 TA；回傳交成功的 id（交成功的那件會記下 conv、ch：之後打開那段聊天、等 TA 回話用） */
  function handoff(items, opts) {
    var current=opts && opts.current || function () { return !paused() && (!W.YWIdn || !W.YWIdn.isCurrent || W.YWIdn.isCurrent()); };
    if (!current()) return Promise.resolve([]);
    var label = opts && opts.share ? "" : "收件匣：";
    var ok = [], evs = items.filter(function (x) { return x.kind === "event"; }), rest = items.filter(function (x) { return x.kind !== "event"; });
    logEvents(evs);
    evs.forEach(function (x) { ok.push(x.id); });
    var who = "";
    var chain = Promise.resolve();
    rest.forEach(function (it) {
      chain = chain.then(function () {
        if (!current()) return;
        return target(it,current).then(function (tg) {
          if (!current()) return;
          if (!tg) throw new Error("還沒有角色");
          who = tg.ch.name;
          var m = asMessage(it);
          return (it.kind === "image" && it.image ? upload(it.image) : Promise.resolve("")).then(function (url) {
            if (!current()) return;
            var body = { text: m.text, fast: true };
            if (opts && opts.inbox && typeof it.id==="string" && /^[a-f0-9-]{36}$/i.test(it.id)) body.operationId="inbox_"+it.id;
            if (url) body.image = url;
            return api("/api/conversations/" + encodeURIComponent(tg.conv.id) + "/messages", body).then(function () {
              ok.push(it.id); it.conv=tg.conv.id; it.ch={id:tg.ch.id,name:tg.ch.name};
            });
          });
        }).catch(function (e) { try { console.warn("[inbox] 沒有交給 TA：", e && e.message); } catch (e2) { /* 略過 */ } });
      });
    });
    return chain.then(function () {
      var n = rest.filter(function (x) { return ok.indexOf(x.id) >= 0; }).length;
      if (n && current() && !(opts && opts.quiet)) tell(label + "交給 " + who + " 了（" + summary(rest.filter(function (x) { return ok.indexOf(x.id) >= 0; })).replace(/：.*$/, "") + "）");
      return ok;
    });
  }
  // Only an unclaimed read is disposable. Once a message is handed
  // to chat, finish its receipt, even if the page goes into the background.
  function awake() {
    return !S.left && !S.away && !doc.hidden && doc.visibilityState!=="hidden" &&
      (!W.YWIdn || !W.YWIdn.isCurrent || W.YWIdn.isCurrent()) &&
      (!W.ywLock || !W.ywLock.writable || W.ywLock.writable());
  }
  function mayRead() {
    var D=dev();
    return awake() && (!W.navigator || W.navigator.onLine!==false) &&
      D && D.privacy.enabled("inbox") && loggedIn() && !!fnURL();
  }
  function stopRead() {
    var read=S.read;
    if (!read) return;
    S.read=null;
    S.pulling=null;
    S.lastPull=0;
    clearLater(read.timer);
    if (read.ctrl) read.ctrl.abort();
  }
  function schedule(ms) {
    clearLater(S.timer);
    S.timer=0;
    if (!mayRead() || S.pulling) return;
    var watchOnly=ms==null && !S.more;
    if (ms==null) {
      if (S.more) ms=1500;
      else if (S.watching) ms=15000;
      else return;
    }
    S.timer=later(function () { S.timer=0; pullNow(watchOnly); },ms);
  }
  function pullNow(watchOnly) {
    if (!mayRead()) return Promise.resolve(null);
    if (S.pulling) {
      if (S.read && !watchOnly) S.read.watchOnly=false;
      return S.pulling;
    }
    clearLater(S.timer);
    S.timer=0;
    var D=dev(), allowed=D.privacy.guard("inbox"), recipient=S.recipient, destination=lsGet(LS_TO,"");
    var read=S.read={watchOnly:watchOnly, ctrl:W.AbortController ? new W.AbortController() : null};
    function current() { return !S.left && recipient===S.recipient && allowed() && destination===lsGet(LS_TO,""); }
    S.lastPull=now();
    S.more=false;
    read.timer=later(function () {
      if (S.read!==read) return;
      stopRead();
      schedule();
    },20000);
    var task=S.pulling=server(false).then(function (s) {
      if (!s.ready || S.read!==read || !mayRead() || !current()) return null;
      return D.call("inbox.pull", {silent:true}, {signal:read.ctrl && read.ctrl.signal}).then(function (r) {
        if (S.read!==read || !current()) return null;
        S.read=null;
        clearLater(read.timer);
        if (!r || !r.ok || !r.items.length) return r;
        D.privacy.log({ feature: "inbox", what: "收下了收件匣的 " + r.items.length + " 件東西", preview: summary(r.items) });
        var imgs = r.items.filter(isImg), items = r.items.filter(function (x) { return !isImg(x); }), claimed = [];
        // 圖片：給她看過預覽才傳；面板打開了就從伺服器收件匣刪掉（之後由她決定傳不傳）
        imgs.forEach(function (it) { if (current()) review(it, function (shown) { if (shown && current()) D.call("inbox.ack", { ids: [it.id] }); }, current); });
        var fn = S.claim;   // 一起看頁接手；那一頁已經不在了（丟錯）就不再交給它
        var first = fn ? Promise.resolve().then(function () { return current() ? fn(items.slice()) : []; }).catch(function () { if (S.claim === fn) S.claim = null; return []; }) : Promise.resolve([]);
        return first.then(function (ids) {
          claimed = Array.isArray(ids) ? ids : [];
          return handoff(items.filter(function (x) { return claimed.indexOf(x.id) < 0; }),{current:current,inbox:true});
        }).then(function (ok) {
          if (!current()) return null;
          var all = claimed.concat(ok);
          return (all.length ? D.call("inbox.ack", { ids: all }) : Promise.resolve(null)).then(function () {
            if (r.more && current()) S.more=true;
            return r;
          });
        });
      });
    }).catch(function () { return null; }).finally(function () {
      clearLater(read.timer);
      if (S.read===read) S.read=null;
      if (S.pulling===task) {
        S.pulling=null;
        schedule();
      }
    });
    return task;
  }

  W.YWInbox = Object.freeze({
    /** 現在拉一次（開機、回到前景、一起看頁每 15 秒） */
    pull: function () { return pullNow(false); },
    /** 一起看頁開著時接手：fn(items) → 回傳它處理掉的 id（剩下的照常用聊天交給 TA） */
    claim: function (fn) { S.claim = typeof fn === "function" ? fn : null; return function () { if (S.claim === fn) S.claim = null; }; },
    /** 多個觀察者共用一個排程。 */
    watching: function (on) {
      S.watching = Math.max(0, S.watching + (on ? 1 : -1));
      if (on && S.watching===1) pullNow(true);
      else if (!S.watching) {
        if (S.read && S.read.watchOnly) stopRead();
        schedule();
      }
    },
    /** 用聊天交給 TA（一起看頁不處理的東西也可以丟回來） */
    handoff: handoff,
    target: target,
    /** 交給誰（角色 id；空字串＝最近聊過的那位） */
    get to() { return lsGet(LS_TO, ""); },
    setTo: function (id) {
      var before=lsGet(LS_TO,"");
      lsSet(LS_TO,String(id || ""));
      if (before!==lsGet(LS_TO,"")) changedRecipient();
    },
    /** 捷徑送來的使用紀錄（打開／關閉 App），只在這台裝置 */
    events: function () { return lsGet(LS_EVENTS, []); },
    clearEvents: function () { lsSet(LS_EVENTS, []); },
    /** 她按過「我建好了」的捷徑 */
    built: function () { return lsGet(LS_BUILT, {}); },
    setBuilt: function (k, on) { var b = lsGet(LS_BUILT, {}); if (on) b[k] = now(); else delete b[k]; lsSet(LS_BUILT, b); try { dev() && dev().capabilities({ fresh: true }); } catch (e) { /* 略過 */ } },
    /** 這台手機用 scheme 打開成功過的 App */
    opened: appOk,
    get busy() { return !!S.pulling; },
  });

  /* ============================================================
     從別的 App 進來的東西 → 交給 TA（原本只有一起看頁開著才收；外殼停在別頁時分享、問 TA、泡泡截圖都會掉）
     一起看頁開著 → 先給它（同一個 YWInbox.claim）；其他 → 用聊天交給 TA，交完才記「TA 讀過什麼」、打開那段聊天。
     ============================================================ */
  var SH = { q: [], seen: {}, timer: 0, busy: false, ovw: null, ovSub: null };
  function shKey(it) { return "sh:" + (it.id ? it.id : (it.kind || "") + "|" + (it.url || "") + "|" + String(it.text || "").slice(0, 40) + "|" + (it.at || "")); }
  function shapeIn(it) {
    var src = it.from === "overlay" ? "overlay" : it.from === "broadcast" ? "broadcast" : it.intent === "ask" ? "ask" : String(it.from || "share");
    return { id: shKey(it), kind: it.intent === "ask" ? "text" : it.kind, text: String(it.text || ""), url: String(it.url || ""), image: String(it.image || ""), app: String(it.app || ""), source: src, to: String(it.characterId || it.to || ""), at: Number(it.at) || now(), tries: 0,
      waitClaim: it.from === "share-target" ? now() + 12000 : 0 };   // 網頁的分享目標會先打開一起看頁：等它接手
  }
  function shareIn(raw) {
    if (S.left || !raw || !/^(image|url|text|ask)$/.test(String(raw.kind || "")) || (raw.kind === "image" && !raw.image)) return;
    var it = shapeIn(raw);
    if (SH.seen[it.id] || done()[it.id]) return;
    SH.seen[it.id] = 1;
    if (isImg(it)) { review(it, function (shown) { if (shown) markDone([it.id]); }); return; }
    SH.q.push(it);
    kick(it.waitClaim ? 2500 : 1200);
  }
  function kick(ms) { if (SH.timer) { try { W.clearTimeout(SH.timer); } catch (e) { /* 略過 */ } } SH.timer = later(drainShares, ms); }
  function drainShares() {
    SH.timer = 0;
    if (SH.busy || !SH.q.length) return;
    if (!W.WarmthOS) { kick(2000); return; }
    if (paused()) { heldNote(); return; }   // 全部暫停：先收著，恢復時（privacy 事件）再交
    if (!S.claim && SH.q.some(function (x) { return x.waitClaim && now() < x.waitClaim; })) { kick(1000); return; }
    SH.busy = true;
    var items = SH.q.splice(0);
    chars().then(function (cs) {
      if (!cs.length) throw new Error("還沒準備好");   // 頁內後端還沒起來：等一下再交
      var fn = S.claim;
      var first = fn ? Promise.resolve().then(function () { return fn(items.slice()); }).catch(function () { if (S.claim === fn) S.claim = null; return []; }) : Promise.resolve([]);
      return first.then(function (ids) {
        var claimed = Array.isArray(ids) ? ids : [];
        var rest = items.filter(function (x) { return claimed.indexOf(x.id) < 0; });
        return handoff(rest, { share: true }).then(function (ok) {
          markDone(claimed.concat(ok));
          var good = rest.filter(function (x) { return ok.indexOf(x.id) >= 0; });
          retry(rest.filter(function (x) { return ok.indexOf(x.id) < 0; }));
          afterShare(good);
        });
      });
    }).catch(function () { retry(items); }).then(function () { SH.busy = false; if (SH.q.length && !SH.timer) kick(800); });
  }
  function retry(list) {
    var back = list.filter(function (x) { return ++x.tries <= 4; });
    if (!back.length) return;
    SH.q = SH.q.concat(back);
    kick(3000 * back[0].tries);
  }
  var LOGWHAT = { overlay: "從小泡泡給 TA 看了一張畫面", broadcast: "一起看結束後，把畫面交給 TA", ask: "從「捷徑」問 TA 一句話" };
  function afterShare(good) {
    var D = dev();
    if (!good.length || !D) return;
    good.forEach(function (x) {
      // Android 的分享與泡泡截圖交完才記（iPhone App 收到時已經記了「分享進來」）
      if (D.info.platform === "android-native" || x.source === "share-target") D.privacy.log({ feature: x.source === "overlay" ? "screen.capture" : "share.in", by: x.ch ? x.ch.id : "", byName: x.ch ? x.ch.name : "", what: LOGWHAT[x.source] || ("從分享選單給 TA 看了" + (x.kind === "image" ? "一張圖" : x.kind === "url" ? "一個連結" : "一段文字")), preview: x.kind === "image" ? "（圖片）" : String(x.text || x.url).slice(0, 300) });
    });
    var last = good[good.length - 1];
    if (last.source === "overlay") { replyToBubble(last); return; }   // 她人在別的 App：不把餘溫拉到前面，TA 的回話浮在泡泡上
    if (doc.visibilityState === "visible" && last.conv) openChat(last.conv);
  }
  function openChat(conv) {
    try { if (W.YWPushSched && typeof W.YWPushSched.open === "function") { W.YWPushSched.open("/chat/" + conv); return; } } catch (e) { /* 略過 */ }
  }
  /** 泡泡截圖交給 TA 之後：兩分鐘內 TA 在那段聊天回的話，浮在泡泡旁邊（Android；「小泡泡」開關要開著） */
  function replyToBubble(it) {
    SH.ovw = { conv: it.conv, name: it.ch ? it.ch.name : "TA", until: now() + 120000 };
    if (SH.ovSub || !W.WarmthOS || typeof W.WarmthOS.subscribe !== "function") return;
    try {
      SH.ovSub = W.WarmthOS.subscribe(function (ev) {
        var w = SH.ovw, m = ev && ev.type === "message" ? ev.message : null, D = dev();
        if (!w || !m || now() > w.until || String(m.conversationId || m.conversation_id || "") !== String(w.conv)) return;
        if (m.sender === "user" || m.sender === "system" || m.kind !== "text" || !D || !D.privacy.enabled("overlay")) return;
        var t = String(m.content || "").replace(/\[\[[^\]]*\]\]/g, "").replace(/\s+/g, " ").trim();
        if (t) D.overlay.show({ text: t.slice(0, 140), name: w.name, ttlSec: 14 });
      });
    } catch (e) { SH.ovSub = null; }
  }
  /** 開機、回到前景：App 被分享叫起來時先收著的（螢幕廣播的畫面由螢幕感知的面板處理，不走這裡） */
  function drainPending() {
    var D=dev();
    if (!D || S.delivery || !awake() || paused()) return;
    S.delivery=Promise.resolve().then(function () {
      return awake() && !paused() ? D.share.pending() : null;
    }).then(function (r) {
      if (!S.left && r && r.ok && Array.isArray(r.items)) r.items.forEach(shareIn);
    }).catch(function () { /* native sharing is optional */ }).finally(function () { S.delivery=null; });
  }
  /* ---------- 圖片：打開「給 TA 看畫面」的面板（一次一張） ---------- */
  var RV = { q: [], busy: false, timer: 0, told: 0 };
  function isImg(it) { return !!(it && it.kind === "image" && it.image); }
  function paused() { var D = dev(); return !!(D && D.privacy && D.privacy.paused); }
  function heldNote() { if (now() - RV.told > 60000) { RV.told = now(); tell("全部暫停中：分享進來的東西先收著，到「這台手機」恢復後再交給 TA"); } }
  function trimReviews() {
    RV.q=RV.q.filter(function (x) { return !S.left && (!x.current || x.current()); });
    if (!RV.q.length) { clearLater(RV.timer); RV.timer=0; }
  }
  function review(it, after, current) {
    if (S.left) return;
    RV.q.push({it:it,after:after,tries:0,current:current});
    if (awake() && !RV.timer && !RV.busy) rvKick(600);
  }
  function rvKick(ms) { if (RV.timer) { try { W.clearTimeout(RV.timer); } catch (e) { /* 略過 */ } } RV.timer = later(rvDrain, ms); }
  function headOf(it) { var t = asMessage(Object.assign({}, it, { text: "" })).text; return String(t || "").split("\n")[0]; }
  function rvDrain() {
    RV.timer = 0;
    trimReviews();
    if (RV.busy || !RV.q.length || !awake()) return;
    var D = dev();
    if (!D || !D.screenSense || !W.WarmthOS) { rvKick(2000); return; }
    if (paused()) { heldNote(); return; }
    if (hasDoc() && doc.visibilityState === "hidden") return;   // 她人在別的 App：回來（visibilitychange）再給她看
    RV.busy = true;
    var x = RV.q.shift(), it = x.it;
    Promise.resolve(D.screenSense.review({ image: it.image, characterId: it.to || lsGet(LS_TO, ""), caption: it.text || "", head: headOf(it), at: it.at })).then(function (r) {
      if (S.left || x.current && !x.current()) return;
      if (!r || !r.ok) {
        if (r && r.code === "off") { RV.q.unshift(x); return; }   // 剛好按了全部暫停：收回去等恢復
        if (r && r.code === "error" && ++x.tries <= 3) { RV.q.push(x); return; }
        try { x.after && x.after(false); } catch (e) { /* 略過 */ }
        tell("這張圖沒有交給 TA：" + ((r && r.text) || "預覽打不開"));
        return;
      }
      try { x.after && x.after(true); } catch (e) { /* 略過 */ }
      return r.closed.then(function (c) {
        if (!c || !c.sent || S.left || x.current && !x.current()) return;
        D.privacy.log({ feature: it.source === "backtap" ? "screen.capture" : "share.in", by: r.characterId, byName: r.name, what: it.source === "backtap" ? "用捷徑截了一張畫面給 TA 看" : "從分享選單給 TA 看了一張圖", preview: "（圖片，傳之前給妳看過預覽）" });
      });
    }).catch(function () { /* 略過 */ }).then(function () { RV.busy = false; if (RV.q.length && awake() && !paused()) rvKick(700); });
  }
  W.YWShareIn = Object.freeze({ take: shareIn, get queued() { return SH.q.length + RV.q.length; } });

  // 開機後拉一次；回到前景（離上次超過 20 秒）再拉
  function changedRecipient() {
    S.recipient++;
    stopRead();
    S.more=false;
    trimReviews();
    schedule();
  }
  function refresh(booting) {
    trimReviews();
    if (!mayRead()) {
      clearLater(S.timer);
      S.timer=0;
      stopRead();
    } else if (!S.timer && !S.pulling) {
      schedule(booting ? 6000 : S.more || now()-S.lastPull>20000 ? 800 : null);
    }
    if (!awake() || paused()) {
      clearLater(S.pendingTimer);
      S.pendingTimer=0;
      clearLater(RV.timer);
      RV.timer=0;
    } else {
      if (!S.pendingTimer && !S.delivery) S.pendingTimer=later(function () {
        S.pendingTimer=0;
        drainPending();
      },booting ? 4000 : 1200);
      if (RV.q.length && !RV.timer) rvKick(900);
    }
  }
  function boot() {
    var D=dev();
    if (D && D.on) {
      D.on("share",shareIn);
      D.on("privacy",function (e) {
        if (!e || e.feature==="inbox" || e.paused!==undefined) refresh(false);
        if (e && e.paused===false && SH.q.length) kick(800);
      });
    }
    function changed() { refresh(false); }
    doc.addEventListener("visibilitychange",changed);
    doc.addEventListener("yw:writer-ready",changed);
    doc.addEventListener("yowen:authenticated",changed);
    doc.addEventListener("yw:writer-paused",changed);
    doc.addEventListener("yw:owner-leaving",function () {
      S.left=true;
      S.claim=null;
      S.more=false;
      S.chars=null;
      refresh(false);
    });
    if (W.addEventListener) {
      W.addEventListener("pagehide",function () { S.away=true; refresh(false); });
      W.addEventListener("pageshow",function (e) {
        if (S.away || e.persisted) { S.away=false; refresh(false); }
      });
      W.addEventListener("storage",function (e) {
        if (!e.key || e.key===LS_TO) changedRecipient();
      });
      W.addEventListener("offline",changed);
      W.addEventListener("online",function () {
        if (srvCache && srvCache.offline) srvCache=null;
        refresh(false);
      });
    }
    refresh(true);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
