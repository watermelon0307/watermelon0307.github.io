/* YWDevice 轉接檔：iPhone／iPad 原生 App（Capacitor iOS＋擴充，原生外掛 WarmthDevice）——擁有者：ios
   ──────────────────────────────────────────────────────────────
   只在 iPhone App 版啟用（info.platform === "ios-native"）。網頁版、Android 都不會走到這裡。
   原生那一邊：native/ios/App/App/WarmthDevicePlugin.swift（方法名稱見 docs/app/device.md）、
   分享擴充 WarmthShare、小工具 WarmthWidget、「捷徑」動作 WarmthIntents.swift。
   截圖、一起看：螢幕感知（main 的 WarmthScreen＋WarmthBroadcast＋yw-screen.js，經核心的 screenSense），這裡不另外接廣播。
   iPhone 做不到的（讀別的 App 的通知、使用時間、懸浮、替她點螢幕）這裡不接，核心會照實回 unsupported。
   收件匣（inbox.*）不在這裡：交給 yw-device-iphone.js。

   這個檔多做的事：
   - 原生有就用原生；原生外掛不在（舊版 App）時，每個方法回「請更新 App」或交給下一個轉接檔（網頁做法）。
   - notify.*（關著也收得到 TA 的訊息）：用 Capacitor 的 LocalNotifications 排成這支手機的本機通知（不經過伺服器）。
   - 事件：share（分享擴充、捷徑動作）、watch（螢幕感知開始／停止：{type:'state', running}）、deeplink（io.github.watermelon0307.warmth:// 連結）。
     頁面還沒準備好時先收著：YWDevice.share.pending() 拿得到。
   - 點通知、點小工具、捷徑「打開聊天」：打開對的畫面。
   - 小工具「TA 的最後一句」：TA 傳訊息時更新。預設只寫「某某傳了一則訊息」（鎖定畫面看得到）；
     她在「這台手機」打開「小工具顯示 TA 說的話」（YWDevice.call('widget.prefs', {line:true})）才帶那句話，鎖定畫面那一格一律不帶。
   - 「捷徑」裡挑角色用的名單：開機與回到前景時同步（只有 id 與名字）。 */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : globalThis;
  var PLUGIN = "WarmthDevice";
  var LS_SCHED = "yw.ios.sched";          // 我們排的本機通知 id（數字）
  var LS_WIDGET_LINE = "yw.ios.widgetLine";

  // YWDevice 方法 → 原生外掛方法（沒有特別處理的就直接轉）
  var MAP = {
    "permission.status": "permissionStatus", "permission.request": "permissionRequest", "permission.openSettings": "openSettings",
    "apps.list": "appsList", "apps.open": "appsOpen", "share.pending": "sharePending",
    "nudge.set": "nudgeSet", "nudge.clear": "nudgeClear", "nudge.status": "nudgeStatus",
    "widget.update": "widgetUpdate", "widget.clear": "widgetClear",
    "ios.characters": "charactersSet", "ios.links": "linksPending",
  };
  // 這支 iPhone 的系統權限（其他 id，例如 login、inbox 交給下一個轉接檔）
  var PERMS = ["notifications", "broadcast", "shortcuts"];

  /* ---------- 小工具 ---------- */
  function fail(code, text, extra) { var r = { ok: false, code: code, text: text }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }
  function lsGet(k, d) { try { var v = JSON.parse(W.localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就只在這次有效 */ } }
  function clip(s, n) { s = String(s == null ? "" : s); var a = Array.from(s); return a.length > n ? a.slice(0, n - 1).join("") + "…" : s; }
  function nat(ctx, fn, args) { return ctx.core.native.call(PLUGIN, fn, args || {}); }
  function hasNative(ctx) { var p = ctx.core.native.plugin(PLUGIN); return !!(p && typeof p.capabilities === "function"); }
  function localN(ctx) { try { var p = ctx.core.native.plugin("LocalNotifications"); return p && typeof p.schedule === "function" ? p : null; } catch (e) { return null; } }
  /** 字串 id 換成本機通知要的 32 位元整數（同一個 id 永遠同一個數字，重排時會蓋掉舊的） */
  function intId(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 1) || 1; }
  function api(path, init) {
    if (typeof W.fetch !== "function") return Promise.reject(new Error("no fetch"));
    return W.fetch(path, init).then(function (r) { return r.json().then(function (j) { if (!r.ok && !(j && j.ok === false)) throw new Error((j && (j.error || j.text)) || ("HTTP " + r.status)); return j; }); });
  }

  /* ---------- 打開對的畫面（點通知、小工具、捷徑） ---------- */
  var charsCache = null;   // [{id, name, avatar}]
  function loadChars(fresh) {
    if (charsCache && !fresh) return Promise.resolve(charsCache);
    return api("/api/characters").then(function (j) {
      var list = Array.isArray(j) ? j : (j && (j.characters || j.items)) || [];
      charsCache = list.filter(function (c) { return c && c.id && c.kind !== "npc"; }).map(function (c) { return { id: String(c.id), name: String(c.name || c.id), avatar: c.avatar || "" }; });
      return charsCache;
    }, function () { return charsCache || []; });
  }
  /** 角色 id → 和 TA 的一對一聊天 id */
  function convOf(characterId) {
    return api("/api/conversations").then(function (j) {
      var list = Array.isArray(j) ? j : (j && (j.conversations || j.items)) || [];
      for (var i = 0; i < list.length; i++) {
        var c = list[i], m = c && (c.members || c.memberIds);
        if (typeof m === "string") { try { m = JSON.parse(m); } catch (e) { m = null; } }
        if (c && c.type === "direct" && Array.isArray(m) && m.length === 1 && String(m[0]) === String(characterId)) return c.id;
      }
      return null;
    }, function () { return null; });
  }
  function topInst() {
    try { var f = W.document.querySelector(".wos-win.top iframe"), w = f && f.contentWindow; return w && w.WOS && w.WOS.instance && w.WOS.instance(); } catch (e) { return null; }
  }
  function openConv(convId) {
    var O = W.WarmthOS;
    if (!O || typeof O.nav !== "function") return false;
    if (O.current === "Main") { var inst = topInst(); if (inst && inst.__openConv && inst.__openConv(convId)) return true; }
    try { W.sessionStorage.setItem("wos.openConv", convId); } catch (e) { /* 略過 */ }
    try { O.nav(new URL("os/Main.dc.html", W.document.baseURI).href, {}); } catch (e) { return false; }
    return true;
  }
  function openPage(page) {
    var O = W.WarmthOS;
    if (!O || typeof O.nav !== "function") return false;
    if (O.current === page) return true;
    try { O.nav(new URL(page === "Main" ? "os/Main.dc.html" : "os/" + page + ".html", W.document.baseURI).href, {}); } catch (e) { return false; }
    return true;
  }
  /** <scheme>://chat?character=…、ask?…、screen、watch、share、device（scheme＝io.github.watermelon0307.warmth；舊的 warmth:// 也認）；或頁面排通知時給的 /chat/<聊天 id> */
  function parseTarget(url) {
    var u = String(url || "");
    var m = /^\/chat\/([\w-]+)/.exec(u);
    if (m) return { page: "Main", conv: m[1] };
    m = /^(?:io\.github\.watermelon0307\.)?warmth:\/\/([a-z]+)\/?(?:\?(.*))?$/i.exec(u);
    if (!m) return u === "chat" ? { page: "Main" } : null;
    var q = {};
    (m[2] || "").split("&").forEach(function (kv) { if (!kv) return; var i = kv.indexOf("="); try { q[decodeURIComponent(kv.slice(0, i < 0 ? kv.length : i))] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " ")); } catch (e) { /* 壞掉的參數略過 */ } });
    var path = m[1].toLowerCase();
    if (path === "chat" || path === "ask" || path === "nudge") return { page: "Main", character: q.character || "" };
    if (path === "wallet") {
      // 鎖屏和捷徑只接受固定入口，網址帶入的其他內容不會成為交易。
      var targets = { add: "?new=out", bills: "/list", budget: "/budget", subs: "/fixed?t=sub", funds: "/funds", widgets: "/widgets" };
      return { wallet: "#/ledger" + (Object.prototype.hasOwnProperty.call(targets, q.view) ? targets[q.view] : "") };
    }
    if (path === "watch") return { page: "Watch" };
    if (path === "screen") return { screen: true, character: q.character || "" };   // 給 TA 看畫面（螢幕感知的面板）
    if (path === "share") return { page: "Main", share: true };   // 分享進來的東西由外殼交給 TA（yw-device-iphone.js），交完打開那段聊天
    if (path === "device") return { page: "Device" };
    return null;
  }
  function whenOS(fn) {
    var n = 0;
    (function wait() {
      var O = W.WarmthOS;
      if (O && typeof O.nav === "function" && W.document && W.document.querySelector(".wos-win")) { setTimeout(fn, 300); return; }
      if (++n < 120) setTimeout(wait, 500);
    })();
  }
  function route(url) {
    var t = parseTarget(url);
    if (!t || typeof setTimeout !== "function") return;
    whenOS(function () {
      // 多重身分：別的身分排的通知（網址帶 idn=）不在目前這個身分裡開聊天（yw-device-web.js 的 YWPushSched.foreign 會打開快速切換）
      try { if (t.conv && W.YWPushSched && typeof W.YWPushSched.foreign === "function" && W.YWPushSched.foreign(url)) return; } catch (e) { /* 照原本的開 */ }
      if (t.wallet) {
        W.WarmthOS.nav(new URL("os/Chizu.html" + t.wallet, W.document.baseURI).href, {});
        return;
      }
      if (t.screen) { if (W.YWDevice) W.YWDevice.screenSense.openPanel({ characterId: t.character }); return; }
      if (t.conv) { openConv(t.conv); return; }
      if (t.character) { convOf(t.character).then(function (cid) { if (cid) openConv(cid); else openPage("Main"); }); return; }
      openPage(t.page);
    });
  }

  /* ---------- 本機通知（關著也收得到 TA 的訊息） ---------- */
  function permState(p) { var d = p && (p.display || p.receive); return d === "granted" ? "granted" : d === "denied" ? "denied" : "prompt"; }
  function pendingOurs(LN) {
    return Promise.resolve(LN.getPending ? LN.getPending() : { notifications: [] }).then(function (r) {
      return ((r && r.notifications) || []).filter(function (n) { return n && n.extra && n.extra.src === "yw"; });
    }, function () { return []; });
  }
  var notify = {
    enable: function (args, ctx) {
      var LN = localN(ctx);
      if (!LN) {
        return nat(ctx, "permissionRequest", { id: "notifications" }).then(function (r) {
          if (!r.ok) return r;
          return r.state === "granted" ? { ok: true, channel: "local" } : fail("denied", "沒有允許通知；可以到「設定 → 通知 → 餘溫」打開");
        });
      }
      return Promise.resolve(LN.requestPermissions()).then(function (p) {
        return permState(p) === "granted" ? { ok: true, channel: "local" } : fail("denied", "沒有允許通知；可以到「設定 → 通知 → 餘溫」打開");
      }, function (e) { return fail("error", "通知權限沒有要到：" + ((e && e.message) || e)); });
    },
    status: function (args, ctx) {
      var LN = localN(ctx);
      if (!LN) return fail("unsupported", "這一版 App 還沒有本機通知，請更新 App");
      return Promise.all([Promise.resolve(LN.checkPermissions()).catch(function () { return {}; }), pendingOurs(LN)]).then(function (a) {
        return { ok: true, permission: permState(a[0]), channel: "local", scheduled: a[1].length };
      });
    },
    show: function (args, ctx) {
      var LN = localN(ctx);
      if (!LN) return { ok: false, code: "pass" };
      return Promise.resolve(LN.schedule({ notifications: [{ id: intId("show:" + (args.tag || Date.now())), title: clip(args.title || "餘溫", 60), body: clip(args.body || "", 120), threadIdentifier: "warmth", extra: { src: "yw-now", url: args.url || "", tag: args.tag || "" } }] }))
        .then(function () { return { ok: true }; }, function (e) { return fail("error", "通知沒有跳出來：" + ((e && e.message) || e)); });
    },
    /** 整批取代：先把我們排過、還沒跳的清掉，再排新的（只收 1 分鐘後～48 小時內，最多 30 則；iPhone 一個 App 最多 64 則待發） */
    sync: function (args, ctx) {
      var LN = localN(ctx);
      if (!LN) return fail("unsupported", "這一版 App 還沒有本機通知，請更新 App");
      var now = Date.now();
      var items = (args.items || []).filter(function (x) { return x && x.id && Number(x.at) >= now + 60000 && Number(x.at) <= now + 48 * 3600000; }).slice(0, 30);
      return pendingOurs(LN).then(function (old) {
        var ids = lsGet(LS_SCHED, []).map(function (id) { return { id: id }; });
        old.forEach(function (n) { if (!ids.some(function (x) { return x.id === n.id; })) ids.push({ id: n.id }); });
        return ids.length ? Promise.resolve(LN.cancel({ notifications: ids })).catch(function () { /* 已經跳過的取消不了，沒關係 */ }) : null;
      }).then(function () {
        if (!items.length) { lsSet(LS_SCHED, []); return { ok: true, scheduled: 0 }; }
        var list = items.map(function (x) {
          return {
            id: intId(x.id), title: clip(x.title || "餘溫", 60), body: clip(x.body || "", 120),
            schedule: { at: new Date(Number(x.at)), allowWhileIdle: true }, threadIdentifier: "warmth",
            extra: { src: "yw", itemId: String(x.id), url: x.url || "", tag: x.tag || "", kind: x.kind || "message", characterId: x.characterId || "" },
          };
        });
        return Promise.resolve(LN.schedule({ notifications: list })).then(function () {
          lsSet(LS_SCHED, list.map(function (n) { return n.id; }));
          return { ok: true, scheduled: list.length };
        });
      }).catch(function (e) { return fail("error", "排通知失敗：" + ((e && e.message) || e)); });
    },
    cancel: function (args, ctx) {
      var LN = localN(ctx);
      if (!LN) return { ok: false, code: "pass" };
      return pendingOurs(LN).then(function (list) {
        var hit = list.filter(function (n) { return (args.id && n.extra.itemId === String(args.id)) || (args.tag && n.extra.tag === String(args.tag)); });
        if (!hit.length) return { ok: true, cancelled: 0 };
        return Promise.resolve(LN.cancel({ notifications: hit.map(function (n) { return { id: n.id }; }) })).then(function () { return { ok: true, cancelled: hit.length }; });
      }).catch(function () { return { ok: true, cancelled: 0 }; });
    },
  };

  /* ---------- 方法 ---------- */
  var methods = {};
  Object.keys(MAP).forEach(function (m) { methods[m] = function (args, ctx) { return nat(ctx, MAP[m], args); }; });

  ["permission.status", "permission.request", "permission.openSettings"].forEach(function (m) {
    methods[m] = function (args, ctx) {
      var id = args && args.id;
      if (m !== "permission.openSettings" && PERMS.indexOf(id) < 0) return { ok: false, code: "pass" };
      if (!hasNative(ctx)) return { ok: false, code: "pass" };
      return nat(ctx, MAP[m], { id: id || "app" });
    };
  });

  /** 只列有 iPhone 網址的 App；原生用 canOpenURL 看裝了沒（Info.plist 已列出這些 scheme） */
  methods["apps.list"] = function (args, ctx) {
    if (!hasNative(ctx)) return { ok: false, code: "pass" };
    var cat = ctx.core.apps.catalog.filter(function (a) { return a.ios && a.ios.scheme; });
    return nat(ctx, "appsList", { apps: cat.map(function (a) { return { id: a.id, name: a.name, url: a.ios.scheme }; }) }).then(function (r) {
      if (!r.ok) return r;
      var kinds = {};
      cat.forEach(function (a) { kinds[a.id] = a.kind; });
      return { ok: true, apps: (r.apps || []).map(function (a) { return { id: a.id, name: a.name, kind: kinds[a.id] || "", installed: !!a.installed }; }) };
    });
  };

  /** 開 App 一定是她點的那一下（頁面在按鈕裡呼叫）；原生從 App 裡開不會跳「要打開嗎」；沒裝就開網頁版 */
  methods["apps.open"] = function (args, ctx) {
    var app = ctx.core.apps.find(args.id);
    if (!app) return fail("unsupported", "不認得這個 App");
    if (!app.ios || !app.ios.scheme) return app.web ? { ok: false, code: "pass" } : fail("unsupported", "「" + app.name + "」沒有 iPhone 版可以直接打開");
    if (!hasNative(ctx)) return { ok: false, code: "pass" };
    return nat(ctx, "appsOpen", { id: app.id, name: app.name, url: app.ios.scheme, fallback: app.web || "", by: args.by || "" }).then(function (r) {
      if (r.ok && app.ios.verified !== true) r.unverified = true;
      return r;
    });
  };

  /* 截圖、一起看：螢幕感知（WarmthBroadcast 螢幕廣播）。給 TA 看畫面一律走它的面板（預覽、塗黑後她按送出才傳） */
  methods["screen.capture"] = function (args, ctx) { return ctx.core.screenSense.openPanel({ characterId: args.characterId }); };
  methods["screen.watch.start"] = function (args, ctx) {
    return ctx.core.screenSense.start().then(function (r) {
      if (r.ok) ctx.log({ feature: "screen.watch", by: args.characterId, byName: args.name, what: "請妳開始螢幕廣播（一起看）", preview: "回到餘溫時 TA 看一眼妳回來之前的畫面" });
      return r;
    });
  };
  methods["screen.watch.stop"] = function (args, ctx) { return ctx.core.screenSense.stop("user"); };
  methods["screen.watch.status"] = function (args, ctx) { return ctx.core.screenSense.status(); };
  methods["screen.watch.frame"] = function (args, ctx) {
    if (!ctx.enabled("screen.watch")) return fail("off", "「一起看」還沒打開，到「這台手機」打開才會做", { feature: "screen.watch" });
    return ctx.core.screenSense.frame();
  };

  methods["nudge.set"] = function (args, ctx) {
    var rules = (Array.isArray(args.rules) ? args.rules : []).map(function (x) {
      var a = x.app === "any" || x.app === "*" ? { id: "any" } : ctx.core.apps.find(x.app);
      return a ? { app: a.id, afterMin: Math.max(1, Math.min(600, Number(x.afterMin) || 45)), characterId: x.characterId || "", name: clip(x.name || "TA", 20), lines: (x.lines || []).slice(0, 8).map(function (l) { return clip(l, 120); }) } : null;
    }).filter(Boolean);
    if (!rules.length) return fail("unsupported", "沒有可以提醒的 App");
    return nat(ctx, "nudgeSet", { rules: rules, preview: !!args.preview });
  };

  /** 頁面要更新小工具：頭像只收 data: 圖（原生沒辦法讀頁面裡的 /avatars/ 路徑） */
  methods["widget.update"] = function (args, ctx) {
    return nat(ctx, "widgetUpdate", {
      characterId: String(args.characterId || ""), name: clip(args.name || "TA", 20), line: clip(args.line || "", 80), mood: clip(args.mood || "", 20),
      at: Number(args.at) || Date.now(), avatar: /^data:image\//.test(args.avatar || "") ? args.avatar : undefined,
    });
  };

  // 每一次都會由原生系統詢問，讀取期間若暫停，捨棄回傳內容。
  methods["agenda.pick"] = function (args,ctx) {
    var date=/^\d{4}-\d{2}-\d{2}$/;
    if (ctx.core.privacy.paused || (args.kind!=="task" && args.kind!=="event") ||
        typeof args.timezone !== "string" || !/^[A-Za-z0-9_+./-]{1,64}$/.test(args.timezone) ||
        !date.test(args.from) || !date.test(args.to)) return fail("denied","請確認日期和裝置權限");
    var cancelled=false;
    var off=ctx.core.on("privacy",function (p) { if (p.paused) cancelled=true; });
    return nat(ctx,"agendaPick",{kind:args.kind,from:args.from,to:args.to,timezone:args.timezone}).then(function (r) {
      return cancelled || ctx.core.privacy.paused ? fail("denied","已暫停，這次選取的內容已捨棄") : r;
    }).finally(off);
  };
  var lastWidget = null;
  // 僅送出使用者確認的數字。鎖屏永遠只連到表單。
  methods["widget.wallet"] = function (args, ctx) {
    if (args.action === "clear" || args.action === "status") return nat(ctx, "walletCard", { action: args.action });
    if (args.action !== "save" || args.approved !== true || typeof args.currency !== "string" || !/^[A-Z]{3}$/.test(args.currency))
      return fail("denied", "請在起司錢包確認當日摘要");
    var card = { action:"save", approved:true, currency:args.currency };
    var fields = ["spending", "available", "progress", "renewal"];
    for (var i = 0; i < fields.length; i++) {
      var key = fields[i], amount = args[key];
      if (key !== "spending" && amount == null) continue;
      if (!Number.isFinite(amount) || Math.abs(amount) > 1e14 || key === "progress" && (amount < 0 || amount > 1) || key === "renewal" && amount < 0)
        return fail("error", "錢包摘要的數字不完整");
      card[key] = amount;
    }
    return nat(ctx, "walletCard", card);
  };
  function widgetLineOn() { return String(lsGet(LS_WIDGET_LINE, 0)) === "1"; }
  methods["widget.prefs"] = function (args, ctx) {
    if (args && typeof args.line === "boolean") {
      lsSet(LS_WIDGET_LINE, args.line ? 1 : 0);
      if (lastWidget) { var w = {}; for (var k in lastWidget) w[k] = lastWidget[k]; if (!args.line) w.line = ""; methods["widget.update"](w, ctx); }
    }
    return { ok: true, line: widgetLineOn() };
  };

  /** share.pending：原生排著的＋這裡收過、頁面可能還沒拿的（同一個 id 只給一次） */
  var shareBuf = [], shareSeen = {};
  methods["share.pending"] = function (args, ctx) {
    var take = hasNative(ctx) ? nat(ctx, "sharePending", {}) : Promise.resolve({ ok: true, items: [] });
    return take.then(function (r) {
      var all = shareBuf.concat(r.ok ? (r.items || []).map(shapeShare) : []);
      shareBuf = [];
      var out = [];
      all.forEach(function (x) { if (x && !shareSeen["p" + x.id]) { shareSeen["p" + x.id] = 1; out.push(x); } });
      return { ok: true, items: out };
    });
  };
  methods["notify.enable"] = function (a, c) { return notify.enable(a, c); };
  methods["notify.status"] = function (a, c) { return notify.status(a, c); };
  methods["notify.show"] = function (a, c) { return notify.show(a, c); };
  methods["notify.sync"] = function (a, c) { return notify.sync(a, c); };
  methods["notify.cancel"] = function (a, c) { return notify.cancel(a, c); };

  var lastInfo = null;
  methods["ios.info"] = function (args, ctx) {
    if (lastInfo && !(args && args.fresh)) return { ok: true, info: lastInfo };
    return nat(ctx, "capabilities", {}).then(function (r) { if (r.ok && r.ios) lastInfo = r.ios; return r.ok ? { ok: true, info: lastInfo || {} } : r; });
  };

  /* ---------- 分享進來的東西：原生格式 → 頁面格式 ---------- */
  function shapeShare(d) {
    d = d || {};
    var x = { id: String(d.id || ""), kind: d.kind === "ask" ? "text" : d.kind, from: d.from || "share-extension", at: Number(d.at) || Date.now() };
    if (d.kind === "ask") x.intent = "ask";
    if (d.text) x.text = String(d.text);
    if (d.url) x.url = String(d.url);
    if (d.image) { x.image = d.image; if (d.w) x.w = d.w; if (d.h) x.h = d.h; }
    if (d.characterId) x.characterId = String(d.characterId);
    if (d.app) x.app = String(d.app);
    return x;
  }

  /* ---------- 「捷徑」的角色名單、小工具 ---------- */
  function syncCharacters(ctx) {
    return loadChars(true).then(function (list) {
      if (!list.length) return null;
      return nat(ctx, "charactersSet", { characters: list.slice(0, 80).map(function (c) { return { id: c.id, name: clip(c.name, 20) }; }) });
    });
  }
  var avatarCache = {};
  /** 頁面裡的頭像（/avatars/…svg、/uploads/…、data:）畫成 160px 的 JPEG，交給小工具 */
  function avatarData(url) {
    if (!url) return Promise.resolve("");
    if (/^data:image\/(jpeg|png)/.test(url)) return Promise.resolve(url);
    if (avatarCache[url] !== undefined) return Promise.resolve(avatarCache[url]);
    return new Promise(function (resolve) {
      try {
        var img = new W.Image();
        img.onload = function () {
          try {
            var cv = W.document.createElement("canvas"); cv.width = 160; cv.height = 160;
            var g = cv.getContext("2d"), s = Math.max(160 / img.naturalWidth, 160 / img.naturalHeight);
            var w = img.naturalWidth * s, h = img.naturalHeight * s;
            g.fillStyle = "#131B2B"; g.fillRect(0, 0, 160, 160);
            g.drawImage(img, (160 - w) / 2, (160 - h) / 2, w, h);
            avatarCache[url] = cv.toDataURL("image/jpeg", 0.85);
          } catch (e) { avatarCache[url] = ""; }
          resolve(avatarCache[url]);
        };
        img.onerror = function () { avatarCache[url] = ""; resolve(""); };
        img.src = url;
      } catch (e) { resolve(""); }
    });
  }
  function messageText(m) {
    var meta = m.meta || {};
    if (m.kind === "voice") return "語音訊息" + (meta.transcript ? "：" + String(meta.transcript) : "");
    if (m.kind === "image") return "傳了一張圖片";
    if (m.kind === "sticker") return "傳了貼圖";
    return String(m.content || "").replace(/\[\[[^\]]*\]\]/g, "").replace(/\s+/g, " ").trim();
  }
  var widgetTimer = null, widgetNext = null;
  function onMessage(ctx, m) {
    if (!m || m.sender === "user" || m.sender === "system" || !/^(text|voice|image|sticker)$/.test(String(m.kind))) return;
    widgetNext = m;
    if (widgetTimer) return;
    widgetTimer = setTimeout(function () {
      widgetTimer = null;
      var msg = widgetNext; widgetNext = null;
      if (!msg) return;
      loadChars(false).then(function (list) {
        var c = null;
        for (var i = 0; i < list.length; i++) if (list[i].id === String(msg.sender)) c = list[i];
        if (!c) return null;
        var showLine = widgetLineOn();
        return avatarData(c.avatar).then(function (av) {
          lastWidget = { characterId: c.id, name: c.name, line: messageText(msg), at: Number(msg.createdAt || msg.at) || Date.now(), avatar: av };
          return methods["widget.update"]({ characterId: c.id, name: c.name, line: showLine ? lastWidget.line : "", at: lastWidget.at, avatar: av }, ctx);
        });
      }).catch(function () { /* 小工具更新失敗不影響聊天 */ });
    }, 1500);
  }
  function subscribeMessages(ctx) {
    var n = 0;
    (function wait() {
      var O = W.WarmthOS;
      if (O && typeof O.subscribe === "function") { try { O.subscribe(function (ev) { if (ev && ev.type === "message") onMessage(ctx, ev.message); }); } catch (e) { /* 略過 */ } return; }
      if (++n < 120 && typeof setTimeout === "function") setTimeout(wait, 1000);
    })();
  }

  /* ---------- 原生事件 → 核心（先過隱私開關） ---------- */
  function listen(ctx) {
    if (W.document && W.document.addEventListener) {
      W.document.addEventListener("yowen:logout", function () { methods["widget.wallet"]({action:"clear"},ctx); });
    }
    var p = ctx.core.native.plugin(PLUGIN);
    if (!p || typeof p.addListener !== "function") return;
    var on = function (type, fn) { try { p.addListener(type, function (d) { try { fn(d || {}); } catch (e) { /* 一個事件壞掉不影響其他 */ } }); } catch (e) { /* 略過 */ } };
    on("share", function (d) {
      var x = shapeShare(d);
      if (x.id && shareSeen["e" + x.id]) return;
      if (x.id) shareSeen["e" + x.id] = 1;
      shareBuf.push(x);
      if (shareBuf.length > 10) shareBuf.shift();
      // 圖片要她看過預覽、按了傳送才算給 TA 看（yw-device-iphone.js 的面板傳出去時才記）
      if (x.kind !== "image") ctx.log({ feature: "share.in", by: x.characterId || "", what: x.intent === "ask" ? "從「捷徑」問 TA 一句話" : "從分享選單給 TA 看了" + (x.kind === "url" ? "一個連結" : "一段文字"), preview: clip(x.text || x.url, 300) });
      ctx.emit("share", x);
    });
    // 螢幕感知開始／停止 → 一起看頁
    ctx.core.screenSense.onState(function (st) { ctx.emit("watch", { type: "state", running: st.running }); });
    on("deeplink", function (d) { ctx.emit("deeplink", d); route(d.url); });
    on("resume", function () { ctx.emit("caps", null); syncCharacters(ctx); });
    // 點本機通知（TA 的訊息、提醒、分享、一起看結束）：打開對的畫面
    var LN = localN(ctx);
    if (LN && typeof LN.addListener === "function") {
      try {
        LN.addListener("localNotificationActionPerformed", function (a) {
          var ex = (a && a.notification && a.notification.extra) || {};
          if (ex.src !== "yw" && ex.src !== "yw-now" && ex.src !== "yw-native") return;
          ctx.emit("deeplink", { url: ex.url || "", from: "notification", kind: ex.kind || "" });
          route(ex.url || "chat");
        });
      } catch (e) { /* 略過 */ }
    }
  }

  var adapter = {
    id: "ios",
    owner: "ios",
    priority: 50,
    match: function (info) { return info.platform === "ios-native"; },
    apps: {},
    init: function (ctx) {
      if (!hasNative(ctx)) return;   // 舊版 App（沒有我們的外掛）：每個方法交給核心回「請更新 App」或下一個轉接檔
      listen(ctx);
      var later = function (fn, ms) { if (typeof setTimeout === "function") setTimeout(fn, ms); else fn(); };
      later(function () { syncCharacters(ctx); subscribeMessages(ctx); }, 4000);
    },
    caps: function (info, ctx) {
      // 原生外掛回 { caps: { 功能 id: { level, how, needs, note } }, ios: {…} }；外掛不在就沿用核心的底稿
      var scr = ctx.core.screenSense.caps(info);
      if (!hasNative(ctx)) return scr;
      return Promise.all([nat(ctx, "capabilities", {}), scr]).then(function (a) {
        var r = a[0], out = {};
        if (r.ok && r.caps) { if (r.ios) lastInfo = r.ios; for (var k in r.caps) out[k] = r.caps[k]; }
        for (var j in a[1]) out[j] = a[1][j];
        return out;
      });
    },
    methods: methods,
  };
  if (W.YWDevice) W.YWDevice.register(adapter);
  else (W.__ywDeviceQ = W.__ywDeviceQ || []).push(adapter);
})();
