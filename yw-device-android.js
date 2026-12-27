/* YWDevice 轉接檔：Android 原生 App（Capacitor，原生外掛 WarmthDevice）——擁有者：android
   ──────────────────────────────────────────────────────────────
   只在 Android App 版啟用（info.platform === "android-native"）。網頁版、iPhone 都不會走到這裡。
   原生那一邊：native/android/app/src/main/java/io/github/watermelon0307/warmth/WarmthDevicePlugin.java（方法名稱見 APP-ARCH.md §4.4）。
   原生外掛的每個方法：resolve({ … })，或 reject(台灣繁體中文說明, 錯誤碼 UNSUPPORTED／DENIED／NEED_SETUP／NEED_CONFIRM／CANCEL／BUSY)。

   這個檔多做的事：
   - App 清單：把核心的 App id（douyin…）換成套件名交給原生；原生回來的套件名再換回 id。
   - 隱私：原生事件進來先過核心的開關——「看別的 App 的通知」關著就不轉通知、而且叫原生把收著的丟掉；
     「一起看」被關掉時，還在送的畫面直接丟、並叫原生停。
   - 截圖、一起看：交給螢幕感知（main 的 WarmthScreen＋yw-screen.js，經核心的 screenSense）。「截一張給 TA 看」、
     泡泡上的「給 TA 看這個畫面」都打開同一個面板（聊天加號的「給 TA 看畫面」）；這裡不另外錄螢幕。
   - notify.*（關著也收得到 TA 的訊息）：用 Capacitor 的 LocalNotifications 排成這支手機的本機通知（不經過伺服器）。
   - 點通知、點泡泡回來（warmth:// 連結）：打開對的畫面。
   - YWDevice.call('android.guide', {id}) 回各權限在這個品牌上怎麼開（頁面顯示步驟用），也掛在 window.YWAndroidGuide。 */
(function () {
  "use strict";
  var W = typeof window !== "undefined" ? window : globalThis;
  var PLUGIN = "WarmthDevice";
  var LS_NOTIF = "yw.android.notifApps";     // 她選了哪些 App 的通知可以給 TA 看（只存 App id）
  var LS_SCHED = "yw.android.sched";         // 我們排的本機通知 id（數字）
  var CHANNEL = "warmth.messages";

  // YWDevice 方法 → 原生外掛方法（沒有特別處理的就直接轉）
  var MAP = {
    "permission.status": "permissionStatus", "permission.request": "permissionRequest", "permission.openSettings": "openSettings",
    "apps.list": "appsList", "apps.open": "appsOpen", "share.pending": "sharePending",
    "notifications.status": "notificationsStatus", "notifications.recent": "notificationsRecent", "notifications.reply": "notificationsReply", "notifications.allow": "notificationsAllow",
    "overlay.show": "overlayShow", "overlay.hide": "overlayHide", "overlay.status": "overlayStatus",
    "overlay.hud": "chatHudShow", "overlay.hudHide": "chatHudHide",
    "usage.today": "usageToday", "usage.range": "usageRange",
    "nudge.set": "nudgeSet", "nudge.clear": "nudgeClear", "nudge.status": "nudgeStatus", "nudge.check": "nudgeCheck",
  };
  // 這支手機的系統權限（其他 id 例如 login、inbox 交給下一個轉接檔）
  var PERMS = ["notifications", "notificationAccess", "restrictedSettings", "usageAccess", "overlay", "batteryOptimization", "screenCapture", "install", "autostart"];

  // 套件名補充：極速版、國際版（核心清單只放主程式）
  var APPS = {
    douyin: { android: { alt: ["com.ss.android.ugc.aweme.lite"] } },
    kuaishou: { android: { alt: ["com.kuaishou.nebula"] } },
  };

  /* ---------- 小工具 ---------- */
  function fail(code, text, extra) { var r = { ok: false, code: code, text: text }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }
  function lsGet(k, d) { try { var v = JSON.parse(W.localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就只在這次有效 */ } }
  function clip(s, n) { s = String(s == null ? "" : s); var a = Array.from(s); return a.length > n ? a.slice(0, n - 1).join("") + "…" : s; }
  function pkgsOf(app) { if (!app || !app.android || !app.android.pkg) return []; return [app.android.pkg].concat(app.android.alt || []); }
  function nat(ctx, fn, args) { return ctx.core.native.call(PLUGIN, fn, args || {}); }
  function localN(ctx) { try { var p = ctx.core.native.plugin("LocalNotifications"); return p && typeof p.schedule === "function" ? p : null; } catch (e) { return null; } }
  /** 套件名 → 核心清單裡的 App（換回 id 給頁面和模型看） */
  function byPkg(ctx) {
    var m = {};
    ctx.core.apps.catalog.forEach(function (a) { pkgsOf(a).forEach(function (p) { m[p] = a; }); });
    return m;
  }
  /** 字串 id 換成本機通知要的 32 位元整數（同一個 id 永遠同一個數字，重排時會蓋掉舊的） */
  function intId(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 1) || 1; }

  /* ---------- 各品牌、各權限怎麼開（頁面顯示步驟用；系統選單的字以台灣繁中介面為準，各家版本會有出入） ---------- */
  var GUIDE = {
    notifications: { title: "允許餘溫傳通知", steps: ["按「打開」，系統問「要允許餘溫傳送通知嗎？」選「允許」", "之前拒絕過：設定 → 應用程式 → 餘溫 → 通知 → 打開"] },
    restrictedSettings: { title: "允許受限制的設定（Android 13 起，從網頁下載裝的 App 要先做這步）", steps: ["按「打開」會到「應用程式資訊」（設定 → 應用程式 → 餘溫）", "點右上角「⋮」→「允許受限制的設定」，用指紋或密碼確認", "看不到「⋮」：先去下一步開一次通知存取權，系統說被限制後再回來，選單就會出現"] },
    notificationAccess: { title: "通知存取權", steps: ["按「打開」會到「通知存取權」（設定 → 通知 → 裝置和應用程式通知，各家位置不同）", "找到「餘溫：讓 TA 看妳選的通知」打開，按「允許」", "回到餘溫，在「這台手機」勾選哪些 App 的通知可以給 TA 看（預設一個都沒有）"] },
    usageAccess: { title: "使用情況存取權", steps: ["按「打開」會到「使用情況存取權」（設定 → 應用程式 → 特殊應用程式存取權）", "點「餘溫」，打開「允許存取使用情況」", "TA 只會拿到 App 名字和分鐘數"] },
    overlay: { title: "顯示在其他應用程式上層", steps: ["按「打開」會到「顯示在其他應用程式上層」", "打開「餘溫」", "小泡泡隨時可以拖到旁邊、點一下收起來"] },
    screenCapture: { title: "螢幕錄製（每次都會問）", steps: ["系統會跳「要開始用餘溫錄製或投放嗎？」，選「開始」", "Android 14 起可以選「單一應用程式」或「整個螢幕」；一起看抖音選整個螢幕最順", "狀態列會一直顯示正在分享；從通知、小泡泡或狀態列都能結束"] },
    batteryOptimization: { title: "電池：不限制", steps: ["按「打開」，系統問「要讓餘溫在背景執行嗎？」選「允許」", "沒有跳窗：設定 → 應用程式 → 餘溫 → 電池 → 選「不受限制」"] },
    autostart: {
      title: "自啟動與背景（各品牌不同）",
      brands: {
        xiaomi: ["設定 → 應用程式 → 應用程式管理 → 餘溫 → 打開「自啟動」", "同一頁「省電策略」選「無限制」", "最近使用的 App 畫面裡，把餘溫往下拉加鎖，清理時就不會被關"],
        huawei: ["設定 → 電池 → 應用程式啟動管理 → 找到餘溫，關掉「自動管理」", "跳出的視窗三個都打開：自動啟動、關聯啟動、在背景執行", "鴻蒙 4 以前是 Android 底，裝得了 APK；純鴻蒙（HarmonyOS NEXT）裝不了，請用網頁版"],
        oppo: ["設定 → 電池 → 更多設定（或「應用程式耗電管理」）→ 餘溫 → 允許「在背景執行」「自動啟動」", "realme、OnePlus（ColorOS）也在同一個地方"],
        vivo: ["設定 → 電池 → 背景耗電管理 → 餘溫 → 選「允許背景高耗電」", "i 管家 → 應用程式管理 → 自啟動管理 → 打開餘溫"],
        samsung: ["設定 → 電池 → 背景使用限制 → 確認餘溫不在「休眠中的應用程式」與「深度休眠的應用程式」", "設定 → 應用程式 → 餘溫 → 電池 → 選「不受限制」"],
        google: ["設定 → 應用程式 → 餘溫 → 應用程式電池用量 → 選「不受限制」"],
        "": ["設定 → 應用程式 → 餘溫 → 電池 → 選「不受限制」或「允許背景活動」", "有「自啟動」的系統也打開"],
      },
    },
  };
  function guide(id, brand) {
    var g = GUIDE[id];
    if (!g) return null;
    var steps = g.steps || (g.brands && (g.brands[brand] || g.brands[""])) || [];
    return { id: id, title: g.title, steps: steps.slice(), brand: brand || "" };
  }
  W.YWAndroidGuide = { get: guide, ids: Object.keys(GUIDE) };

  /* ---------- 打開對的畫面（點通知、點泡泡回來） ---------- */
  function openTarget(url) {
    var O = W.WarmthOS;
    if (!O || typeof O.nav !== "function") return false;
    var u = String(url || "");
    if (/^(io\.github\.watermelon0307\.)?warmth:/.test(u)) {
      var path = u.replace(/^(io\.github\.watermelon0307\.)?warmth:\/\//, "").split(/[?#]/)[0];
      if (path === "wallet") {
        // 捷徑只能選入口，不能在網址指定金額、帳戶或觸發寫入。
        var paths = { add:"?new=out", bills:"/list", budget:"/budget", subs:"/fixed?t=sub", funds:"/funds", widgets:"/widgets" };
        var view = new URL(u).searchParams.get("view");
        var target = Object.prototype.hasOwnProperty.call(paths,view) ? paths[view] : "";
        O.nav(new URL("os/Chizu.html#/ledger" + target,W.document.baseURI).href,{});
        return true;
      }
      if (path === "screen" || path === "capture") { W.YWDevice && W.YWDevice.screenSense.openPanel({}); return true; }   // 泡泡的「給 TA 看這個畫面」
      u = path === "watch" ? "watch" : path === "nudge" ? "chat" : path === "device" ? "device" : "";
    }
    var m = /^\/chat\/([\w-]+)/.exec(u);
    var page = m ? "Main" : u === "chat" ? "Main" : u === "watch" ? "Watch" : u === "device" ? "Device" : "";
    if (!page) return true;
    if (m) {
      try {
        if (O.current === "Main") {
          var f = W.document.querySelector(".wos-win.top iframe"), w = f && f.contentWindow, inst = w && w.WOS && w.WOS.instance && w.WOS.instance();
          if (inst && inst.__openConv && inst.__openConv(m[1])) return true;
        }
      } catch (e) { /* 改用下面的方式 */ }
      try { W.sessionStorage.setItem("wos.openConv", m[1]); } catch (e) { /* 略過 */ }
    }
    if (O.current === page) return true;
    try { O.nav(new URL(page === "Main" ? "os/Main.dc.html" : "os/" + page + ".html", W.document.baseURI).href, {}); } catch (e) { return false; }
    return true;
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
    if (!url || typeof setTimeout !== "function") return;
    // 頁面排的通知（/chat/<id> 這類）：pwa 若公開了開畫面的函式就用它（同一套規則）；App 自己的連結（…warmth://）它不認得，一律自己開
    var own = /^[a-z][\w.+-]*:/i.test(String(url));
    whenOS(function () { try { if (!own && W.YWPushSched && typeof W.YWPushSched.open === "function" && W.YWPushSched.open(url)) return; } catch (e) { /* 改用自己的 */ } openTarget(url); });
  }

  /* ---------- 「看別的 App 的通知」：把她的選擇和開關告訴原生 ---------- */
  function syncNotif(ctx) {
    var ids = lsGet(LS_NOTIF, []);
    var cat = ctx.core.apps.catalog;
    var apps = ids.map(function (id) {
      var a = null;
      for (var i = 0; i < cat.length; i++) if (cat[i].id === id) a = cat[i];
      if (a) return { id: a.id, pkgs: pkgsOf(a) };
      return /^[a-z][\w]*(\.[\w]+)+$/i.test(id) ? { id: id, pkgs: [id] } : null;   // 清單外的 App 直接用套件名
    }).filter(function (x) { return x && x.pkgs.length; });
    return nat(ctx, "notificationsAllow", { apps: apps, enabled: ctx.enabled("notifications.read") && apps.length > 0 });
  }

  /* ---------- 本機通知（關著也收得到 TA 的訊息） ---------- */
  var channelReady = null;
  function ensureChannel(LN) {
    if (!channelReady) channelReady = Promise.resolve(LN.createChannel ? LN.createChannel({ id: CHANNEL, name: "TA 的訊息", description: "TA 傳訊息、打電話、提醒妳的時候", importance: 4, visibility: 1, vibration: true }) : null).catch(function () { channelReady = null; });
    return channelReady;
  }
  function permState(p) { var d = p && (p.display || p.receive); return d === "granted" ? "granted" : d === "denied" ? "denied" : "prompt"; }
  function pendingOurs(LN) {
    return Promise.resolve(LN.getPending ? LN.getPending() : { notifications: [] }).then(function (r) {
      return ((r && r.notifications) || []).filter(function (n) { return n && n.extra && n.extra.src === "yw"; });
    }, function () { return []; });
  }
  var notify = {
    enable: function (args, ctx) {
      var LN = localN(ctx);
      if (!LN) return nat(ctx, "permissionRequest", { id: "notifications" }).then(function (r) { return r.ok ? { ok: r.state === "granted", channel: "local", code: r.state === "granted" ? undefined : "denied", text: r.state === "granted" ? undefined : "沒有允許通知" } : r; });
      return Promise.resolve(LN.requestPermissions()).then(function (p) {
        var st = permState(p);
        if (st !== "granted") return fail("denied", "沒有允許通知；可以到「設定 → 應用程式 → 餘溫 → 通知」打開");
        return ensureChannel(LN).then(function () { return { ok: true, channel: "local" }; });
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
      return ensureChannel(LN).then(function () {
        return LN.schedule({ notifications: [{ id: intId("show:" + (args.tag || Date.now())), title: clip(args.title || "餘溫", 60), body: clip(args.body || "", 120), channelId: CHANNEL, smallIcon: "ic_stat_warmth", iconColor: "#AEC8F5", autoCancel: true, isExactNotification: false, extra: { src: "yw-now", url: args.url || "", tag: args.tag || "" } }] });
      }).then(function () { return { ok: true }; }, function (e) { return fail("error", "通知沒有跳出來：" + ((e && e.message) || e)); });
    },
    /** 整批取代：先把我們排過、還沒跳的清掉，再排新的（只收 1 分鐘後～48 小時內，最多 30 則） */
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
        return ensureChannel(LN).then(function () {
          var list = items.map(function (x) {
            return {
              id: intId(x.id), title: clip(x.title || "餘溫", 60), body: clip(x.body || "", 120),
              schedule: { at: new Date(Number(x.at)), allowWhileIdle: true },
              channelId: CHANNEL, smallIcon: "ic_stat_warmth", iconColor: "#AEC8F5", autoCancel: true,
              // 不要精確鬧鐘：外掛預設會要，沒權限時每次排都會跳去系統的「鬧鐘與提醒」設定頁（App 也沒宣告這個權限）
              isExactNotification: false,
              group: "warmth", extra: { src: "yw", itemId: String(x.id), url: x.url || "", tag: x.tag || "", kind: x.kind || "message", characterId: x.characterId || "" },
            };
          });
          return Promise.resolve(LN.schedule({ notifications: list })).then(function () {
            lsSet(LS_SCHED, list.map(function (n) { return n.id; }));
            return { ok: true, scheduled: list.length };
          });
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
      return nat(ctx, MAP[m], { id: id || "app" }).then(function (r) {
        if (r.ok && r.state) r.guide = guide(id, (lastInfo && lastInfo.brand) || "");
        return r;
      });
    };
  });

  methods["apps.list"] = function (args, ctx) {
    var cat = ctx.core.apps.catalog;
    var list = cat.filter(function (a) { return a.android && a.android.pkg; }).map(function (a) { return { id: a.id, name: a.name, pkg: a.android.pkg, alt: a.android.alt || [] }; });
    return nat(ctx, "appsList", { apps: list, all: !!(args && args.all) }).then(function (r) {
      if (!r.ok) return r;
      var kinds = {};
      cat.forEach(function (a) { kinds[a.id] = a.kind; });
      var out = { ok: true, apps: (r.apps || []).map(function (a) { return { id: a.id, name: a.name, kind: kinds[a.id] || "", installed: !!a.installed }; }) };
      if (r.others) out.others = r.others.map(function (o) { return { name: o.name, pkg: o.pkg }; });
      return out;
    });
  };

  /** apps.open(id)：清單裡的 id，或清單外的 App 名字／套件名（{name}） */
  methods["apps.open"] = function (args, ctx) {
    var app = ctx.core.apps.find(args.id);
    var q;
    if (app && app.android && app.android.pkg) q = { id: app.id, name: app.name, pkg: app.android.pkg, alt: app.android.alt || [], by: args.by };
    else if (app && !app.android) return fail("unsupported", "「" + app.name + "」是 iPhone 才有的");
    else q = { name: String(args.name || args.id || ""), pkg: /^[a-z][\w]*(\.[\w]+)+$/i.test(String(args.id || "")) ? args.id : "", by: args.by };
    if (!q.name && !q.pkg) return fail("unsupported", "不知道要開哪個 App");
    return nat(ctx, "appsOpen", q).then(function (r) {
      if (!r.ok && r.code === "need-setup" && app && app.web) { r.web = app.web; r.text += "，可以改開網頁版"; }
      return r;
    });
  };

  /** 清單裡有 Android 套件名的 id，或清單外直接給的套件名；其他（iPhone 才有的）丟掉 */
  function notifIds(ctx, list) {
    return list.map(String).filter(function (id) {
      var a = ctx.core.apps.find(id);
      return a ? pkgsOf(a).length > 0 : /^[a-z][\w]*(\.[\w]+)+$/i.test(id);
    });
  }
  methods["notifications.allow"] = function (args, ctx) {
    var ids = notifIds(ctx, Array.isArray(args.apps) ? args.apps : []).slice(0, 30);
    lsSet(LS_NOTIF, ids);
    return syncNotif(ctx).then(function (r) { return r.ok ? { ok: true, apps: ids } : r; });
  };

  methods["notifications.status"] = function (args, ctx) {
    return nat(ctx, "notificationsStatus", {}).then(function (r) {
      if (r.ok) r.apps = lsGet(LS_NOTIF, []);   // 頁面要的是 App id
      return r;
    });
  };

  methods["notifications.recent"] = function (args, ctx) {
    var app = args.app ? ctx.core.apps.find(args.app) : null;
    return nat(ctx, "notificationsRecent", { app: app ? app.id : (args.app || ""), since: Number(args.since) || 0, limit: Number(args.limit) || 10 }).then(function (r) {
      if (!r.ok) return r;
      if (args.by === "chizu.ledger") {
        r.logWhat = "核對付款通知";
        r.logPreview = "";
        return r;
      }
      r.logPreview = clip((r.items || []).map(function (x) { return x.appName + "｜" + x.title + "：" + x.text; }).join("\n"), 300);
      if (!(r.items || []).length) r.logPreview = "（沒有新的通知）";
      return r;
    });
  };

  methods["notifications.reply"] = function (args, ctx) {
    if (!args || args.confirmed !== true) return fail("need-confirm", "送出前要先給妳看過");
    return nat(ctx, "notificationsReply", { key: args.key, text: String(args.text || ""), confirmed: true });
  };

  /* 截圖、一起看：螢幕感知（同一個擷取、同一個面板）。畫面真的傳給 TA 時由面板（YWScreen.send）處理 */
  methods["screen.capture"] = function (args, ctx) { return ctx.core.screenSense.openPanel({ characterId: args.characterId }); };
  methods["screen.watch.start"] = function (args, ctx) {
    return ctx.core.screenSense.start().then(function (r) {
      if (r.ok) ctx.log({ feature: "screen.watch", by: args.characterId, byName: args.name, what: "開始讓 TA 看螢幕（一起看）", preview: "TA 開口前看一眼畫面；排除名單裡的 App 不看" });
      // 順便幫她打開要看的 App
      var app = r.ok && args.app ? ctx.core.apps.find(args.app) : null;
      if (app && app.android && app.android.pkg) {
        var go = function () { nat(ctx, "appsOpen", { pkg: app.android.pkg, alt: app.android.alt || [], name: app.name }); };
        if (typeof setTimeout === "function") setTimeout(go, 600); else go();
      }
      return r;
    });
  };
  methods["screen.watch.stop"] = function (args, ctx) { return ctx.core.screenSense.stop("user"); };
  methods["screen.watch.status"] = function (args, ctx) { return ctx.core.screenSense.status(); };
  methods["screen.watch.frame"] = function (args, ctx) {
    if (!ctx.enabled("screen.watch")) return fail("off", "「一起看」還沒打開，到「這台手機」打開才會做", { feature: "screen.watch" });
    return ctx.core.screenSense.frame();
  };

  methods["overlay.show"] = function (args, ctx) {
    return nat(ctx, "overlayShow", { text: clip(args.text || "", 200), name: clip(args.name || "TA", 20), avatar: /^data:image\//.test(args.avatar || "") ? args.avatar : "", ttlSec: Number(args.ttlSec) || 0, capture: ctx.enabled("screen.capture") });
  };

  function usageMap(ctx, r) {
    if (!r.ok) return r;
    var m = byPkg(ctx), merged = {}, order = [];
    (r.items || []).forEach(function (x) {
      var a = m[x.pkg], key = a ? a.id : (x.app || x.pkg);
      if (!merged[key]) { merged[key] = { app: key, name: a ? a.name : x.name, minutes: 0, pkg: x.pkg }; order.push(key); }
      merged[key].minutes += Number(x.minutes) || 0;
    });
    var items = order.map(function (k) { return merged[k]; }).sort(function (a, b) { return b.minutes - a.minutes; });
    return { ok: true, items: items, from: r.from, to: r.to, logPreview: clip(items.slice(0, 8).map(function (x) { return x.name + " " + x.minutes + " 分"; }).join("、") || "（沒有記錄）", 300) };
  }
  methods["usage.today"] = function (args, ctx) { return nat(ctx, "usageToday", { limit: Number(args.limit) || 15 }).then(function (r) { return usageMap(ctx, r); }); };
  methods["usage.range"] = function (args, ctx) { return nat(ctx, "usageRange", { from: Number(args.from) || 0, to: Number(args.to) || Date.now(), limit: Number(args.limit) || 15 }).then(function (r) { return usageMap(ctx, r); }); };

  methods["nudge.set"] = function (args, ctx) {
    var rules = (Array.isArray(args.rules) ? args.rules : []).map(function (x) {
      var a = ctx.core.apps.find(x.app);
      return a ? { app: a.id, pkgs: pkgsOf(a), afterMin: Math.max(5, Math.min(600, Number(x.afterMin) || 45)), characterId: x.characterId || "", name: clip(x.name || "TA", 20), lines: (x.lines || []).slice(0, 8).map(function (l) { return clip(l, 120); }) } : null;
    }).filter(function (x) { return x && x.pkgs.length; });
    if (!rules.length) return fail("unsupported", "選的 App 這支手機上找不到套件名");
    return nat(ctx, "nudgeSet", { rules: rules, preview: !!args.preview, overlay: ctx.enabled("overlay") });
  };

  /** share.pending：原生排著的＋這裡收過、頁面可能還沒拿的（同一個 id 只給一次） */
  var shareBuf = [], shareSeen = {};
  methods["share.pending"] = function (args, ctx) {
    return nat(ctx, "sharePending", {}).then(function (r) {
      var all = shareBuf.concat(r.ok ? r.items || [] : []);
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
  methods["android.info"] = function (args, ctx) {
    if (lastInfo && !(args && args.fresh)) return { ok: true, info: lastInfo };
    return nat(ctx, "capabilities", {}).then(function (r) { if (r.ok && r.android) lastInfo = r.android; return r.ok ? { ok: true, info: lastInfo || {} } : r; });
  };
  methods["widget.wallet"] = function (args, ctx) {
    if (args.action === "pin" && args.approved === true)
      return nat(ctx, "walletCard", { action:"pin", approved:true });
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
  methods["android.guide"] = function (args) {
    var g = guide(args && args.id, (args && args.brand) || (lastInfo && lastInfo.brand) || "");
    return g ? { ok: true, guide: g } : fail("unsupported", "沒有這一項的說明");
  };

  /* ---------- 原生事件 → 核心（先過隱私開關） ---------- */
  function listen(ctx) {
    if (W.document && W.document.addEventListener) {
      W.document.addEventListener("yowen:logout",function () { methods["widget.wallet"]({action:"clear"},ctx); });
    }
    var p = ctx.core.native.plugin(PLUGIN);
    if (!p || typeof p.addListener !== "function") return;
    var on = function (type, fn) { try { p.addListener(type, function (d) { try { fn(d || {}); } catch (e) { /* 一個事件壞掉不影響其他 */ } }); } catch (e) { /* 略過 */ } };
    on("notification", function (d) {
      if (!ctx.enabled("notifications.read")) { syncNotif(ctx); return; }   // 她關掉了：不轉，並叫原生把收著的丟掉
      ctx.emit("notification", d);
    });
    on("share", function (d) {
      if (d.id && shareSeen["e" + d.id]) return;
      if (d.id) shareSeen["e" + d.id] = 1;
      shareBuf.push(d);
      if (shareBuf.length > 10) shareBuf.shift();
      // 「TA 讀過什麼」等外殼真的交給 TA 之後才記（yw-device-iphone.js 的 YWShareIn）
      ctx.emit("share", d);
    });
    // 螢幕感知開始／停止（包括通知列、狀態列、鎖螢幕停止）→ 一起看頁
    ctx.core.screenSense.onState(function (st) { ctx.emit("watch", { type: "state", running: st.running }); });
    on("deeplink", function (d) { ctx.emit("deeplink", d); route(d.url); });
    on("overlay", function (d) { ctx.emit("overlay", d); });
    on("nudge", function (d) { ctx.emit("nudge", d); });
    on("resume", function () { ctx.emit("caps", null); });   // 從系統設定回來：權限可能變了
    // 點本機通知（TA 的訊息、提醒）：打開對的聊天
    var LN = localN(ctx);
    if (LN && typeof LN.addListener === "function") {
      try {
        LN.addListener("localNotificationActionPerformed", function (a) {
          var ex = (a && a.notification && a.notification.extra) || {};
          if (ex.src !== "yw" && ex.src !== "yw-now") return;
          ctx.emit("deeplink", { url: ex.url || "", from: "notification", kind: ex.kind || "" });
          route(ex.url || "chat");
        });
      } catch (e) { /* 略過 */ }
    }
    // 開關變了（看通知、全部暫停）：馬上告訴原生
    ctx.core.on("privacy", function (e) {
      if (!e) return;
      if (e.feature === "notifications.read" || e.paused !== undefined) syncNotif(ctx);
    });
  }

  var adapter = {
    id: "android",
    owner: "android",
    priority: 50,
    match: function (info) { return info.platform === "android-native"; },
    apps: APPS,
    init: function (ctx) {
      listen(ctx);
      // 開機時對一次：App 關著的時候她可能在別台改了開關
      if (typeof setTimeout === "function") setTimeout(function () { syncNotif(ctx); }, 1500);
      else syncNotif(ctx);
    },
    caps: function (info, ctx) {
      // 原生外掛回 { caps: { 功能 id: { level, how, needs, note } }, android: {…} }；外掛還沒做好就沿用核心的底稿
      return Promise.all([nat(ctx, "capabilities", {}), ctx.core.screenSense.caps(info)]).then(function (a) {
        var r = a[0], out = {};
        if (r.ok && r.caps) { if (r.android) lastInfo = r.android; for (var k in r.caps) out[k] = r.caps[k]; }
        for (var j in a[1]) out[j] = a[1][j];
        return out;
      });
    },
    methods: methods,
  };
  if (W.YWDevice) W.YWDevice.register(adapter);
  else (W.__ywDeviceQ = W.__ywDeviceQ || []).push(adapter);
})();
