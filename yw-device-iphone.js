/* YWDevice 轉接檔：iPhone／iPad 網頁版的捷徑整合、收件匣、開 App ——擁有者：iphone
   ──────────────────────────────────────────────────────────────
   架構師留的骨架。iphone 要在這個檔裡實作（規格見 scratchpad/app/arch/APP-ARCH.md §5.3）：
     inbox.status/devices/createDevice/revokeDevice/pull   呼叫 Supabase Edge Function「inbox」（登入 JWT），權杖只在產生那一次顯示
     apps.list                  回 catalog（網頁無法知道有沒有裝；installed:null）
     apps.open                  覆寫核心版本時才需要（例如先試 universal link）；一定要在她點的那一下裡呼叫
     caps(info)                 收件匣是否已設定（有沒有登入、有沒有裝置權杖）、捷徑是否已建（她按過「我建好了」）
   收件匣也給 Android／桌機用：match 不限 iPhone（收件匣與捷徑食譜在所有網頁版都登記；捷徑相關 caps 只在 iOS 給）。
   iPhone 原生 App 裡也會用到收件匣：原生轉接檔（ios）優先序比較高，它沒實作的 inbox.* 會落到這裡。
   注意：這個轉接檔在每個網頁版、甚至原生 App 裡都會登記，所以如果覆寫 apps.open 之類只屬於 iOS 網頁的方法，
   在不是 iOS 網頁時要回 { ok:false, code:"pass" } 交給下一個。
   apps 欄位：這裡放「iOS URL scheme」的修正（核心的種子資料沒有在真機驗證過），例如 { douyin: { ios: { scheme: "snssdk1128://", verified: true } } }。 */
(function () {
  "use strict";
  var adapter = {
    id: "iphone",
    owner: "iphone",
    priority: 20,
    match: function () { return true; },
    apps: {},
    caps: function () { return {}; },
    methods: {},
  };
  if (window.YWDevice) window.YWDevice.register(adapter);
  else (window.__ywDeviceQ = window.__ywDeviceQ || []).push(adapter);
})();
