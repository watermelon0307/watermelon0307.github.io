/* YWDevice 轉接檔：網頁版／主畫面 App（所有手機共同的底）——擁有者：pwa
   ──────────────────────────────────────────────────────────────
   架構師留的骨架。pwa 要在這個檔裡實作（規格見 scratchpad/app/arch/APP-ARCH.md §5.1）：
     caps(info)                 用真的偵測覆寫能力表：Notification／PushManager／serviceWorker、standalone、share_target 有沒有生效
     permission.status/request  "notifications"（Notification.requestPermission，必須在她點的那一下裡）、"install"（回 standalone 與否）
     notify.enable              要通知權限 → 註冊 sw.js → PushManager.subscribe（VAPID 公鑰向 push 函式拿）→ 存到 push 函式
     notify.status              { permission, channel:"webpush"|"local"|"none", scheduled }
     notify.sync({items})       把之後要發的通知整批交給 push 函式（PUT /schedule；整批取代，不是累加）。items 的格式見 APP-ARCH §4.3
     notify.cancel({id|tag})
   不在這裡做的：開 App（核心的 openByLink 已處理 URL scheme 與 intent 連結；iphone 轉接檔可以覆寫）、從相簿選圖（核心）。
   原生 App 裡不啟用（match 排除 native）。 */
(function () {
  "use strict";
  var adapter = {
    id: "web",
    owner: "pwa",
    priority: 10,
    match: function (info) { return !info.native; },
    caps: function (info) {
      var t = {};
      // 骨架：只做最基本的偵測，pwa 會換成完整版
      if (info.os === "harmony" && typeof window.PushManager === "undefined") t.push = { level: "no", how: "", note: "這個瀏覽器不支援網頁推播；TA 的訊息要等妳打開餘溫才會補上" };
      return t;
    },
    methods: {},
  };
  if (window.YWDevice) window.YWDevice.register(adapter);
  else (window.__ywDeviceQ = window.__ywDeviceQ || []).push(adapter);
})();
