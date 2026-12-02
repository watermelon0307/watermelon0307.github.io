/* YWDevice 轉接檔：Android 原生 App（Capacitor，原生外掛 WarmthDevice）——擁有者：android
   ──────────────────────────────────────────────────────────────
   架構師留的骨架：已經把每個方法接到原生外掛（名稱對照見 APP-ARCH.md §4.4），android 要做的是原生那一邊
   （native/android 裡的 WarmthDevicePlugin），以及在這裡補 caps 的真實偵測（權限狀態）與 apps 的套件名修正。
   原生外掛的每個方法：resolve({ ok:true, … })，或 reject(錯誤碼, 台灣繁體中文的說明)；錯誤碼用
   UNSUPPORTED／DENIED／NEED_SETUP／NEED_GESTURE／NEED_CONFIRM／CANCEL／BUSY。事件用 notifyListeners 送：
   notification、share、watch、deeplink（payload 格式見 APP-ARCH.md §4.5）。 */
(function () {
  "use strict";
  var PLUGIN = "WarmthDevice";
  // YWDevice 方法 → 原生外掛方法
  var MAP = {
    "permission.status": "permissionStatus", "permission.request": "permissionRequest", "permission.openSettings": "openSettings",
    "apps.list": "appsList", "apps.open": "appsOpen", "share.pending": "sharePending",
    "notify.enable": "notifyEnable", "notify.status": "notifyStatus", "notify.show": "notifyShow", "notify.sync": "notifySync", "notify.cancel": "notifyCancel",
    "notifications.status": "notificationsStatus", "notifications.recent": "notificationsRecent", "notifications.reply": "notificationsReply", "notifications.allow": "notificationsAllow",
    "screen.capture": "screenCapture", "screen.watch.start": "watchStart", "screen.watch.stop": "watchStop", "screen.watch.status": "watchStatus",
    "overlay.show": "overlayShow", "overlay.hide": "overlayHide", "overlay.status": "overlayStatus",
    "usage.today": "usageToday", "usage.range": "usageRange",
    "nudge.set": "nudgeSet", "nudge.clear": "nudgeClear", "nudge.status": "nudgeStatus",
  };
  var methods = {};
  Object.keys(MAP).forEach(function (m) {
    methods[m] = function (args, ctx) {
      // apps.open 要把種子資料的套件名一起交給原生，原生不必自己維護清單
      if (m === "apps.open") { var app = ctx.core.apps.find(args.id); if (!app || !app.android) return { ok: false, code: "unsupported", text: "Android 上開不了這個 App" }; args = { id: args.id, name: app.name, pkg: app.android.pkg, alt: app.android.alt || [], by: args.by }; }
      if (m === "apps.list") args = { apps: ctx.core.apps.catalog.filter(function (a) { return a.android; }).map(function (a) { return { id: a.id, name: a.name, pkg: a.android.pkg, alt: a.android.alt || [] }; }) };
      return ctx.core.native.call(PLUGIN, MAP[m], args);
    };
  });
  var adapter = {
    id: "android",
    owner: "android",
    priority: 50,
    match: function (info) { return info.platform === "android-native"; },
    apps: {},
    init: function (ctx) { ctx.core.native.listen(PLUGIN, ["notification", "share", "watch", "deeplink"], ctx); },
    caps: function (info, ctx) {
      // 原生外掛回 { caps: { 功能 id: { level, how?, needs?, note? } } }；外掛還沒做好就沿用核心的底稿
      return ctx.core.native.call(PLUGIN, "capabilities", {}).then(function (r) { return r && r.ok && r.caps ? r.caps : {}; });
    },
    methods: methods,
  };
  if (window.YWDevice) window.YWDevice.register(adapter);
  else (window.__ywDeviceQ = window.__ywDeviceQ || []).push(adapter);
})();
