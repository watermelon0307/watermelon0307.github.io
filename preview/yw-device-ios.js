/* YWDevice 轉接檔：iPhone 原生 App（Capacitor iOS＋擴充，原生外掛 WarmthDevice）——擁有者：ios
   ──────────────────────────────────────────────────────────────
   架構師留的骨架：已經把方法接到原生外掛（名稱對照見 APP-ARCH.md §4.4）。ios 要做的是 native/ios 裡的
   WarmthDevicePlugin（Swift）、分享擴充、App Intents、本機通知、廣播上傳擴充、小工具，以及在這裡補 caps 的真實偵測。
   iPhone 做不到的（讀別的 App 的通知、使用時間、懸浮）不要接，留給核心回 unsupported。
   收件匣（inbox.*）不在這裡：落到 yw-device-iphone.js。
   事件：share（分享擴充／App Intent 送進來的東西）、watch（廣播開始／停止／TA 說了什麼）、deeplink（warmth:// 連結）。 */
(function () {
  "use strict";
  var PLUGIN = "WarmthDevice";
  var MAP = {
    "permission.status": "permissionStatus", "permission.request": "permissionRequest", "permission.openSettings": "openSettings",
    "apps.list": "appsList", "apps.open": "appsOpen", "share.pending": "sharePending",
    "notify.enable": "notifyEnable", "notify.status": "notifyStatus", "notify.show": "notifyShow", "notify.sync": "notifySync", "notify.cancel": "notifyCancel",
    "screen.watch.start": "watchStart", "screen.watch.stop": "watchStop", "screen.watch.status": "watchStatus",
    "nudge.set": "nudgeSet", "nudge.clear": "nudgeClear", "nudge.status": "nudgeStatus",
  };
  var methods = {};
  Object.keys(MAP).forEach(function (m) {
    methods[m] = function (args, ctx) {
      if (m === "apps.open") { var app = ctx.core.apps.find(args.id); if (!app || !app.ios || !app.ios.scheme) return { ok: false, code: "unsupported", text: "iPhone 上開不了這個 App" }; args = { id: args.id, name: app.name, url: app.ios.scheme, fallback: app.web || "", by: args.by }; }
      if (m === "apps.list") args = { apps: ctx.core.apps.catalog.filter(function (a) { return a.ios && a.ios.scheme; }).map(function (a) { return { id: a.id, name: a.name, url: a.ios.scheme }; }) };
      return ctx.core.native.call(PLUGIN, MAP[m], args);
    };
  });
  var adapter = {
    id: "ios",
    owner: "ios",
    priority: 50,
    match: function (info) { return info.platform === "ios-native"; },
    apps: {},
    init: function (ctx) { ctx.core.native.listen(PLUGIN, ["share", "watch", "deeplink"], ctx); },
    caps: function (info, ctx) {
      return ctx.core.native.call(PLUGIN, "capabilities", {}).then(function (r) { return r && r.ok && r.caps ? r.caps : {}; });
    },
    methods: methods,
  };
  if (window.YWDevice) window.YWDevice.register(adapter);
  else (window.__ywDeviceQ = window.__ywDeviceQ || []).push(adapter);
})();
