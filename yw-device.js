/* 餘溫「這台手機」共用介面 window.YWDevice（核心）
   ──────────────────────────────────────────────────────────────
   一組 API，四個平台各自實作（轉接檔）：
     yw-device-web.js      所有手機的網頁版／主畫面 App（建置：pwa）
     yw-device-iphone.js   iPhone／iPad 網頁版的捷徑、收件匣、開 App（建置：iphone）
     yw-device-android.js  Android 原生 App（Capacitor）（建置：android）
     yw-device-ios.js      iPhone 原生 App（Capacitor＋擴充）（建置：ios）
   這個檔（核心，架構師維護）只做：偵測平台、能力表的底稿、轉接檔登記與分派、隱私開關與「TA 讀過什麼」紀錄、
   假實作（測試用）、從相簿選圖這類每個平台都一樣的事。規格見 scratchpad/app/arch/APP-ARCH.md。

   規則（每個轉接檔都要守）：
   - 每個方法都回 Promise，永遠不丟錯：成功 { ok:true, … }；失敗 { ok:false, code, text }，text 是給她看的台灣繁體中文。
     code：unsupported（這台做不到）｜off（她把這項關了或全部暫停）｜denied（系統權限被拒）｜need-gesture（要她點一下才行）｜
           need-setup（還沒設定／授權）｜busy｜error｜pass（這個轉接檔不處理，交給下一個）
   - 讀東西（通知、畫面、使用時間、收件匣）一律經過核心：她關掉就不做，做了就記進「TA 讀過什麼」。
   - 不把通知內容、截圖送到她沒同意的地方；推播只寫「某某傳了一則訊息」。
   - 網頁控制不了真手機：做不到就照實回 unsupported，不要假裝成功。 */
(function (root, factory) {
  "use strict";
  var lib = factory();
  if (typeof module === "object" && module && module.exports) { module.exports = lib; return; }
  if (!root.YWDevice) root.YWDevice = lib.create(root);
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var VERSION = 1;
  var LS_KEY = "yw.device.v1";

  /* ---------- 功能清單（能力表的列） ---------- */
  var FEATURES = [
    { id: "install", name: "安裝成 App" },
    { id: "push", name: "關著也收得到 TA 的訊息" },
    { id: "apps.open", name: "幫妳打開別的 App" },
    { id: "notifications.read", name: "看別的 App 的通知" },
    { id: "notifications.reply", name: "幫妳回覆通知" },
    { id: "screen.capture", name: "截圖給 TA 看" },
    { id: "screen.watch", name: "一起看（TA 隔一陣子看一眼畫面）" },
    { id: "share.in", name: "從別的 App 分享給 TA" },
    { id: "nudge", name: "提醒妳放下手機" },
    { id: "usage", name: "知道妳今天用了多久" },
    { id: "overlay", name: "TA 的小泡泡浮在別的 App 上" },
    { id: "inbox", name: "捷徑收件匣" },
    { id: "shortcuts", name: "「捷徑」裡的餘溫動作" },
    { id: "widget", name: "桌面小工具" },
  ];
  var FEATURE_IDS = FEATURES.map(function (f) { return f.id; });
  var LEVELS = ["yes", "setup", "partial", "planned", "unknown", "no"];
  // yes＝現在就能用｜setup＝做得到，要她先設定或授權（needs）｜partial＝只做得到一部分（note）｜
  // planned＝做得到但這一版還沒做｜unknown＝沒驗證過，偵測到才算｜no＝這台手機做不到（note 寫原因與替代做法）

  /* 需要她自己開的隱私開關（預設全關）；方法 → 開關 */
  var PRIVACY = ["push", "apps.open", "notifications.read", "notifications.reply", "screen.capture", "screen.watch", "nudge", "usage", "overlay", "inbox"];
  var GATE = {
    "notify.sync": "push",
    "apps.open": "apps.open",
    "notifications.recent": "notifications.read",
    "notifications.reply": "notifications.reply",
    "screen.capture": "screen.capture",
    "screen.watch.start": "screen.watch",
    "nudge.set": "nudge",
    "usage.today": "usage",
    "usage.range": "usage",
    "overlay.show": "overlay", "overlay.hud": "overlay",
    "inbox.pull": "inbox",
    "inbox.createDevice": "inbox",
  };
  /* 成功時要記進「TA 讀過什麼」的方法 */
  var LOGGED = { "notifications.recent": 1, "notifications.reply": 1, "screen.capture": 1, "screen.pick": 1, "usage.today": 1, "usage.range": 1, "inbox.pull": 1 };

  /* ---------- App 清單：id、名稱、各平台怎麼開（種子資料，未在真機驗證；轉接檔用 adapter.apps 覆寫） ---------- */
  var APPS = [
    { id: "douyin", name: "抖音", kind: "video", ios: { scheme: "snssdk1128://" }, android: { pkg: "com.ss.android.ugc.aweme", scheme: "snssdk1128" }, web: "https://www.douyin.com/" },
    { id: "xhs", name: "小紅書", kind: "video", ios: { scheme: "xhsdiscover://" }, android: { pkg: "com.xingin.xhs", scheme: "xhsdiscover" }, web: "https://www.xiaohongshu.com/" },
    { id: "tiktok", name: "TikTok", kind: "video", ios: { scheme: "snssdk1233://" }, android: { pkg: "com.zhiliaoapp.musically", alt: ["com.ss.android.ugc.trill"] }, web: "https://www.tiktok.com/" },
    { id: "bilibili", name: "嗶哩嗶哩", kind: "video", ios: { scheme: "bilibili://" }, android: { pkg: "tv.danmaku.bili", alt: ["com.bilibili.app.in"], scheme: "bilibili" }, web: "https://m.bilibili.com/" },
    { id: "youtube", name: "YouTube", kind: "video", ios: { scheme: "youtube://" }, android: { pkg: "com.google.android.youtube" }, web: "https://m.youtube.com/" },
    { id: "kuaishou", name: "快手", kind: "video", ios: { scheme: "kwai://" }, android: { pkg: "com.smile.gifmaker" }, web: "" },
    { id: "netflix", name: "Netflix", kind: "video", ios: { scheme: "nflx://" }, android: { pkg: "com.netflix.mediaclient" }, web: "https://www.netflix.com/" },
    { id: "instagram", name: "Instagram", kind: "social", ios: { scheme: "instagram://" }, android: { pkg: "com.instagram.android" }, web: "https://www.instagram.com/" },
    { id: "threads", name: "Threads", kind: "social", ios: { scheme: "barcelona://" }, android: { pkg: "com.instagram.barcelona" }, web: "https://www.threads.net/" },
    { id: "weibo", name: "微博", kind: "social", ios: { scheme: "sinaweibo://" }, android: { pkg: "com.sina.weibo" }, web: "https://m.weibo.cn/" },
    { id: "x", name: "X", kind: "social", ios: { scheme: "twitter://" }, android: { pkg: "com.twitter.android" }, web: "https://x.com/" },
    { id: "facebook", name: "Facebook", kind: "social", ios: { scheme: "fb://" }, android: { pkg: "com.facebook.katana" }, web: "https://m.facebook.com/" },
    { id: "zhihu", name: "知乎", kind: "social", ios: { scheme: "zhihu://" }, android: { pkg: "com.zhihu.android" }, web: "https://www.zhihu.com/" },
    { id: "line", name: "LINE", kind: "chat", ios: { scheme: "line://" }, android: { pkg: "jp.naver.line.android" }, web: "" },
    { id: "wechat", name: "微信", kind: "chat", ios: { scheme: "weixin://" }, android: { pkg: "com.tencent.mm" }, web: "" },
    { id: "qq", name: "QQ", kind: "chat", ios: { scheme: "mqq://" }, android: { pkg: "com.tencent.mobileqq" }, web: "" },
    { id: "telegram", name: "Telegram", kind: "chat", ios: { scheme: "tg://" }, android: { pkg: "org.telegram.messenger" }, web: "https://web.telegram.org/" },
    { id: "messenger", name: "Messenger", kind: "chat", ios: { scheme: "fb-messenger://" }, android: { pkg: "com.facebook.orca" }, web: "" },
    { id: "discord", name: "Discord", kind: "chat", ios: { scheme: "discord://" }, android: { pkg: "com.discord" }, web: "https://discord.com/app" },
    { id: "spotify", name: "Spotify", kind: "music", ios: { scheme: "spotify://" }, android: { pkg: "com.spotify.music" }, web: "https://open.spotify.com/" },
    { id: "netease", name: "網易雲音樂", kind: "music", ios: { scheme: "orpheus://" }, android: { pkg: "com.netease.cloudmusic" }, web: "https://music.163.com/" },
    { id: "qqmusic", name: "QQ 音樂", kind: "music", ios: { scheme: "qqmusic://" }, android: { pkg: "com.tencent.qqmusic" }, web: "https://y.qq.com/" },
    { id: "taobao", name: "淘寶", kind: "shop", ios: { scheme: "taobao://" }, android: { pkg: "com.taobao.taobao" }, web: "https://m.taobao.com/" },
    { id: "shortcuts", name: "捷徑", kind: "tool", ios: { scheme: "shortcuts://" }, android: null, web: "" },
  ];

  /* ---------- 平台偵測（只看瀏覽器給的資訊；不準的地方寫 guess） ---------- */
  function detect(env) {
    var nav = env.navigator || {};
    var ua = String(nav.userAgent || "");
    var cap = env.Capacitor;
    var native = false, nativePlatform = "";
    try { native = !!(cap && cap.isNativePlatform && cap.isNativePlatform()); nativePlatform = native ? String(cap.getPlatform()) : ""; } catch (e) { native = false; }
    var mm = function (q) { try { return !!(env.matchMedia && env.matchMedia(q).matches); } catch (e) { return false; } };
    var isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && Number(nav.maxTouchPoints) > 1);
    var isIOS = isIPad || /iPhone|iPod/.test(ua);
    var harmonyNext = /OpenHarmony|ArkWeb/.test(ua) && !/Android/.test(ua);
    var isAndroid = !harmonyNext && /Android/.test(ua);
    var os = native ? (nativePlatform === "ios" ? "ios" : "android") : isIOS ? "ios" : isAndroid ? "android" : harmonyNext ? "harmony" : "desktop";
    var device = isIPad ? "tablet" : isIOS ? "phone" : (isAndroid || harmonyNext) ? (/Mobile/.test(ua) ? "phone" : "tablet") : (native ? "phone" : "desktop");
    var osVersion = 0, m;
    if (os === "ios" && /Macintosh/.test(ua) && (m = /Version\/(\d+)\.(\d+)/.exec(ua))) osVersion = Number(m[1] + "." + m[2]);   // iPadOS 的桌面版字串
    else if (os === "ios" && !/Macintosh/.test(ua) && (m = /OS (\d+)[_.](\d+)/.exec(ua))) osVersion = Number(m[1] + "." + m[2]);
    else if (os === "android" && (m = /Android (\d+)(?:\.(\d+))?/.exec(ua))) osVersion = Number(m[1] + "." + (m[2] || "0"));
    var browser = /CriOS/.test(ua) ? "chrome" : /FxiOS/.test(ua) ? "firefox" : /EdgiOS|EdgA/.test(ua) ? "edge" :
      /HuaweiBrowser|HBPC/.test(ua) ? "huawei" : /SamsungBrowser/.test(ua) ? "samsung" : /MiuiBrowser|XiaoMi/.test(ua) ? "xiaomi" :
      /Chrome\//.test(ua) ? "chrome" : /Safari\//.test(ua) ? "safari" : "other";
    var inApp = /MicroMessenger|\bLine\/|Instagram|FBAN|FBAV|aweme|BytedanceWebview|XiaoHongShu|xhsdiscover|Weibo|\bQQ\//.test(ua);
    var standalone = native || mm("(display-mode: standalone)") || mm("(display-mode: fullscreen)") || nav.standalone === true;
    var brand = /HUAWEI|HONOR|HarmonyOS/i.test(ua) ? "huawei" : /Xiaomi|Redmi|MIUI|HyperOS|POCO/i.test(ua) ? "xiaomi" : /OPPO|realme|OnePlus/i.test(ua) ? "oppo" :
      /vivo|iQOO/i.test(ua) ? "vivo" : /SM-|Samsung/i.test(ua) ? "samsung" : /Pixel/.test(ua) ? "google" : "";
    var platform = native ? os + "-native" : os + "-web";
    return { platform: platform, os: os, osVersion: osVersion, device: device, native: native, standalone: standalone, browser: browser, inApp: inApp, brand: brand, harmonyNext: harmonyNext, ua: ua };
  }

  /* ---------- 能力表底稿（轉接檔會用真的偵測結果覆寫） ---------- */
  function C(level, how, extra) { var c = { level: level, how: how || "", needs: [], note: "" }; if (extra) for (var k in extra) c[k] = extra[k]; return c; }
  function baseCaps(info) {
    var os = info.os, nat = info.native, sa = info.standalone, iosOld = os === "ios" && info.osVersion && info.osVersion < 16.4;
    var t = {};
    // 安裝
    if (nat) t.install = C("yes", "已經是 App 版");
    else if (sa) t.install = C("yes", "已經加入主畫面，像 App 一樣打開");
    else if (os === "ios") t.install = C("setup", "用 Safari 的分享按鈕 →「加入主畫面」（iOS 16.4 以後 Chrome、Edge 也可以）", { needs: ["install"], note: info.inApp ? "現在是在別的 App 裡面開的網頁，要先改用 Safari 打開" : "" });
    else if (os === "android") t.install = C("setup", "用 Chrome 選單 →「安裝應用程式」；或安裝 APK 版", { needs: ["install"] });
    else if (os === "harmony") t.install = C("partial", "華為瀏覽器 →「添加到桌面」", { note: "純鴻蒙（HarmonyOS NEXT）不能裝 APK，只能用網頁版；添加到桌面是不是獨立視窗要看瀏覽器版本" });
    else t.install = C("setup", "瀏覽器網址列的「安裝」按鈕", { needs: ["install"] });
    // 關著也收得到
    if (nat) t.push = C("setup", "開著的時候先把之後的訊息排成這支手機的通知，到點就跳", { needs: ["notifications"], note: os === "ios" ? "最多先排 64 則；很久沒打開餘溫，就不會有新的" : "有些品牌會關掉背景提醒，要把餘溫設成「不限制」" });
    else if (os === "ios" && iosOld) t.push = C("no", "", { note: "iOS 16.4 以前的網頁收不到通知；更新系統或改用 App 版" });
    else if (os === "ios" && !sa) t.push = C("setup", "先加入主畫面、從主畫面打開，再開通知", { needs: ["install", "notifications"] });
    else if (os === "harmony") t.push = C("unknown", "看瀏覽器支不支援網頁推播", { needs: ["notifications"] });
    else t.push = C("setup", "開通知；餘溫關著時，TA 先寫好的訊息會準時跳通知", { needs: ["notifications", "login"], note: os === "android" ? "有些品牌會關掉瀏覽器的背景，通知可能晚到" : "" });
    // 開 App
    if (os === "android" && nat) t["apps.open"] = C("yes", "直接打開這支手機裝好的 App");
    else if (os === "ios" && nat) t["apps.open"] = C("partial", "妳點一下就打開", { note: "iPhone 不讓 App 在妳沒點的時候自己打開別的 App" });
    else if (os === "ios") t["apps.open"] = C("partial", "妳點一下，系統會問要不要打開", { note: "TA 不能自己打開；沒裝那個 App 時打不開，可以改開網頁版" });
    else if (os === "android") t["apps.open"] = C("partial", "妳點一下就打開（Chrome）", { note: "其他瀏覽器不一定支援" });
    else if (os === "harmony") t["apps.open"] = C("unknown", "妳點一下試試看");
    else t["apps.open"] = C("no", "", { note: "電腦上沒有手機 App 可以開" });
    // 看通知、回通知
    if (os === "android" && nat) {
      t["notifications.read"] = C("setup", "妳挑哪些 App 的通知可以給 TA 看", { needs: ["restrictedSettings", "notificationAccess"] });
      t["notifications.reply"] = C("partial", "通知上有「回覆」的才能回；每次都會先給妳看過再送", { needs: ["notificationAccess"], note: "微信等沒有回覆按鈕的通知回不了" });
    } else {
      var why = os === "ios" ? "iPhone 不讓任何 App 讀別的 App 的通知。iMessage 可以用捷徑的「收到訊息時」自動化把文字轉給 TA" : "網頁讀不到別的 App 的通知；Android 要裝 App 版";
      t["notifications.read"] = C("no", "", { note: why });
      t["notifications.reply"] = C("no", "", { note: "TA 可以幫妳想好回覆，妳複製之後自己傳" });
    }
    // 截圖、一起看
    // App 版的截圖、一起看都是螢幕感知（yw-screen.js）：轉接檔再依它回報的狀態覆寫
    if (os === "android" && nat) {
      t["screen.capture"] = C("setup", "聊天的加號 →「給 TA 看畫面」：每次都會跳系統視窗，妳同意才看；傳之前先給妳看過", { needs: ["screenCapture", "notifications"] });
      t["screen.watch"] = C("setup", "開始讓 TA 看之後，一起看時 TA 開口前會看一眼畫面，用小泡泡跟妳說；通知列一直有「停止」", { needs: ["screenCapture", "notifications"] });
    } else if (os === "ios" && nat) {
      t["screen.capture"] = C("partial", "聊天的加號 →「給 TA 看畫面」開始螢幕廣播；或在相簿、任何 App 按分享 → 餘溫", { needs: ["broadcast"] });
      t["screen.watch"] = C("setup", "開始螢幕廣播後去看；回到餘溫時 TA 看一眼妳回來之前的畫面", { needs: ["broadcast"], note: "餘溫在背景時 iPhone 會暫停它，所以不能定時看" });
    } else if (os === "ios") {
      t["screen.capture"] = C("partial", (info.device === "tablet" ? "聊天的加號 →「給 TA 看畫面」選一張截圖；或用輔助觸控跑捷徑截圖送進收件匣" : "聊天的加號 →「給 TA 看畫面」選一張截圖；或背面輕點跑捷徑截圖送進收件匣") + "。傳之前都先給妳看預覽、塗黑卡號和驗證碼", { needs: ["shortcuts", "inbox"] });
      t["screen.watch"] = C("partial", info.device === "tablet" ? "分割畫面：一邊看、一邊開餘溫，截圖送進來 TA 就回" : "看的時候截圖送進收件匣，回到餘溫 TA 就會說", { note: "網頁看不到別的 App 正在播什麼" });
    } else if (os === "desktop") {
      t["screen.capture"] = C("partial", "選一個視窗分享給 TA");
      t["screen.watch"] = C("partial", "分享視窗，TA 隔一陣子看一眼");
    } else {
      t["screen.capture"] = C("partial", "自己截圖後從相簿選，或從別的 App 分享給餘溫");
      t["screen.watch"] = C("partial", "分享連結或截圖給 TA", { note: "網頁看不到別的 App 正在播什麼；Android 要即時一起看請裝 App 版" });
    }
    // 分享進來
    if (nat) t["share.in"] = os === "android" ? C("yes", "在別的 App 按分享 → 餘溫") : C("setup", "分享選單裡的「給 TA 看」", { needs: ["shortcuts"] });
    else if (os === "android") t["share.in"] = sa ? C("yes", "在別的 App 按分享 → 餘溫") : C("setup", "先安裝成 App，分享選單才會出現餘溫", { needs: ["install"] });
    else if (os === "ios") t["share.in"] = C("setup", "建一個「給 TA 看」捷徑，打開「在分享表單中顯示」", { needs: ["shortcuts", "inbox"] });
    else if (os === "harmony") t["share.in"] = C("unknown", "");
    else t["share.in"] = C("no", "", { note: "電腦上直接拖進聊天就好" });
    // 提醒放下手機
    if (os === "android" && nat) t.nudge = C("setup", "妳選的 App 用過頭時，TA 傳通知提醒（最多晚 15 分鐘）", { needs: ["usageAccess", "notifications"] });
    else if (os === "ios" && nat) t.nudge = C("setup", "「捷徑」自動化：打開抖音時開始計時，到點 TA 傳通知", { needs: ["shortcuts", "notifications"] });
    else if (os === "ios") t.nudge = C("setup", "「捷徑」自動化＋收件匣＋通知", { needs: sa ? ["shortcuts", "inbox", "notifications"] : ["install", "shortcuts", "inbox", "notifications"] });
    else t.nudge = C("partial", "只在餘溫裡提醒；真手機的時間請用系統的「數位健康」", { note: "網頁看不到妳在別的 App 待多久" });
    // 使用時間
    if (os === "android" && nat) t.usage = C("setup", "到系統設定開「使用情況存取權」", { needs: ["usageAccess"] });
    else t.usage = C("no", "", { note: os === "ios" ? "螢幕使用時間的數字只有系統看得到；可以把「螢幕使用時間」截圖丟給 TA" : "網頁看不到別的 App 的使用時間" });
    // 懸浮
    if (os === "android" && nat) t.overlay = C("setup", "到系統設定開「顯示在其他應用程式上層」", { needs: ["overlay"] });
    else t.overlay = C("no", "", { note: os === "ios" ? "iPhone 不讓 App 浮在別的 App 上；一起看時改用通知橫幅" : "網頁不能蓋在別的 App 上" });
    // 收件匣、捷徑、小工具
    t.inbox = C("setup", "登入餘溫，替這台裝置產生一把權杖", { needs: ["login"] });
    if (os === "ios") t.shortcuts = nat ? C("setup", "「捷徑」裡會有「問 TA」「把畫面給 TA 看」", { needs: ["shortcuts"] }) : C("setup", "照步驟建幾個捷徑，就能從別的 App 把東西丟給 TA", { needs: ["shortcuts", "inbox"] });
    else t.shortcuts = C("no", "", { note: "「捷徑」是 iPhone／iPad 才有的" });
    if (os === "ios" && nat) t.widget = C("setup", "長按主畫面 → 加入「餘溫」小工具");
    else if (os === "android" && nat) t.widget = C("planned", "", { note: "這一版還沒做" });
    else t.widget = C("no", "", { note: "網頁版沒有桌面小工具" });
    return t;
  }

  /* ---------- 小工具 ---------- */
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function fail(code, text, extra) { var r = { ok: false, code: code, text: text }; if (extra) for (var k in extra) r[k] = extra[k]; return r; }
  function featureOf(method) {
    if (GATE[method]) return GATE[method];
    if (method === "screen.pick") return "screen.capture";
    var p = String(method).split("."), two = p[0] + "." + (p[1] || "");
    if (FEATURE_IDS.indexOf(two) >= 0) return two;
    if (FEATURE_IDS.indexOf(p[0]) >= 0) return p[0];
    return { notify: "push", apps: "apps.open", notifications: "notifications.read", screen: "screen.capture" }[p[0]] || p[0];
  }
  var NATIVE_CODES = { unsupported: "unsupported", denied: "denied", "need-setup": "need-setup", "need-gesture": "need-gesture", "need-confirm": "need-confirm", cancel: "cancel", canceled: "cancel", cancelled: "cancel", busy: "busy", off: "off" };

  /* ============================================================
     create(env)：瀏覽器裡 env＝window；Node 測試給假的 env
     ============================================================ */
  function create(env) {
    env = env || {};
    var adapters = [];          // 登記過的轉接檔（全部）
    var active = [];            // 這台裝置用得到的，依 priority 由大到小
    var listeners = {};
    var capsCache = null, capsAt = 0, capsWaiting = null;
    var forced = null;          // 測試：強制平台
    var info = null;

    /* --- 本機設定與紀錄 --- */
    var mem = null;
    function store() {
      if (mem) return mem;
      var o = null;
      try { o = JSON.parse((env.localStorage && env.localStorage.getItem(LS_KEY)) || "null"); } catch (e) { o = null; }
      mem = { enabled: {}, paused: false, log: [], fake: false };
      if (o && typeof o === "object") {
        if (o.enabled && typeof o.enabled === "object") for (var k in o.enabled) if (PRIVACY.indexOf(k) >= 0) mem.enabled[k] = o.enabled[k] === true;
        mem.paused = !!o.paused;
        mem.fake = !!o.fake;
        if (Array.isArray(o.log)) mem.log = o.log.slice(-200);
      }
      return mem;
    }
    function save() { try { env.localStorage && env.localStorage.setItem(LS_KEY, JSON.stringify(store())); } catch (e) { /* 存不了就只在這次有效 */ } }
    function now() { return typeof env.__now === "function" ? env.__now() : Date.now(); }

    function getInfo() {
      if (!info) info = detect(env);
      if (forced) { var f = {}; for (var k in info) f[k] = info[k]; for (var j in forced) f[j] = forced[j]; return f; }
      return info;
    }
    function fakeOn() {
      if (store().fake) return true;
      try { return /[?&]ywdevice=fake\b/.test(String((env.location && env.location.search) || "")); } catch (e) { return false; }
    }

    /* --- 事件 --- */
    function on(type, fn) {
      if (typeof fn !== "function") return function () {};
      (listeners[type] = listeners[type] || []).push(fn);
      return function () { var a = listeners[type] || []; var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); };
    }
    function emit(type, payload) {
      var a = (listeners[type] || []).slice();
      for (var i = 0; i < a.length; i++) { try { a[i](payload); } catch (e) { /* 一個聽眾壞掉不影響別的 */ } }
      if (type !== "*") { var all = (listeners["*"] || []).slice(); for (var j = 0; j < all.length; j++) { try { all[j]({ type: type, payload: payload }); } catch (e) { /* 略過 */ } } }
    }

    /* --- 隱私：開關、全部暫停、TA 讀過什麼 --- */
    // 每個權限分開計次。關閉再開啟，只授權新的工作，不能讓前一次結果復活。
    var versions=Object.create(null), reads=new Set();
    function invalidate(f) {
      versions[f]=(versions[f] || 0)+1;
      reads.forEach(function (read) { if (read.feature===f) read.stop(); });
    }
    function guard(f) {
      var before=versions[f], id=env.YWIdn, scope=id && id.scope;
      var granted=privacy.enabled(f);
      return function () {
        return granted && before===versions[f] && privacy.enabled(f) &&
          (!id || (id===env.YWIdn && scope===id.scope && (!id.isCurrent || id.isCurrent()!==false)));
      };
    }
    var privacy = {
      features: PRIVACY.slice(),
      guard: guard,
      enabled: function (f) {
        if (store().paused) return false;
        // 截圖、一起看交給螢幕感知（聊天的「給 TA 看畫面」）：它每次開始自己問同意（App 版系統也會問），不再多一道開關，只聽「全部暫停」
        if ((f === "screen.capture" || f === "screen.watch") && screenSense.own) return true;
        return !!store().enabled[f];
      },
      chosen: function (f) { return !!store().enabled[f]; },   // 她選的開關（不管有沒有全部暫停）
      set: function (f, on2) {
        if (PRIVACY.indexOf(f) < 0) return false;
        store().enabled[f] = !!on2; save(); emit("privacy", { feature: f, on: !!on2 });
        if (!on2) stopFeature(f);
        return true;
      },
      get paused() { return store().paused; },
      pauseAll: function (on2) {
        store().paused = !!on2; save(); emit("privacy", { paused: !!on2 });
        if (on2) { PRIVACY.forEach(stopFeature); screenSense.stop("paused"); }   // 螢幕感知（App 的廣播／錄製、電腦分享的視窗）也停；暫停中它不能重新開始
        return true;
      },
      /** 記一筆：{ feature, by（角色 id）, byName, what（做了什麼）, preview（TA 看到的內容摘要，最多 300 字） } */
      log: function (e) {
        if (!e || typeof e !== "object") return;
        var s = store();
        s.log.push({ at: now(), feature: String(e.feature || ""), by: e.by ? String(e.by) : "", byName: e.byName ? String(e.byName).slice(0, 40) : "", what: String(e.what || "").slice(0, 80), preview: e.preview ? String(e.preview).slice(0, 300) : "" });
        var cut = now() - 7 * 864e5;
        s.log = s.log.filter(function (x) { return x.at >= cut; }).slice(-200);
        save(); emit("log", s.log[s.log.length - 1]);
      },
      entries: function () { return clone(store().log).reverse(); },
      clear: function () { store().log = []; save(); emit("log", null); },
    };
    // 同身分的另一個分頁變更權限時也要停用中的功能。只讀取新值，不回寫。
    if (env.addEventListener) env.addEventListener("storage", function (event) {
      if (event.key != null && event.key !== LS_KEY || !mem) return;
      if (event.storageArea && event.storageArea !== env.localStorage) return;
      var before = mem;
      mem = null;
      var after = store();
      // 多個 storage 事件可能晚於最後一次開啟。中間的撤銷也必須取消讀取。
      if ("newValue" in event && !before.paused && !after.paused) {
        var change;
        try { change=JSON.parse(event.newValue || "null"); } catch (e) {}
        PRIVACY.forEach(function (f) {
          if (!change || change.paused || (before.enabled[f] && after.enabled[f] && (!change.enabled || change.enabled[f]!==true))) invalidate(f);
        });
      }
      if (after.paused !== before.paused) {
        emit("privacy", { paused: after.paused });
        if (after.paused) { PRIVACY.forEach(stopFeature); screenSense.stop("paused"); }
      }
      PRIVACY.forEach(function (feature) {
        if (!!after.enabled[feature] === !!before.enabled[feature]) return;
        emit("privacy", { feature: feature, on: !!after.enabled[feature] });
        if (!after.enabled[feature] && !after.paused) stopFeature(feature);
      });
    });

    function stopFeature(f) {   // 關掉某項時，正在做的也要停
      invalidate(f);
      if (f === "screen.watch") call("screen.watch.stop", {}, { internal: true });
      if (f === "overlay") call("overlay.hide", {}, { internal: true });
      if (f === "nudge") call("nudge.clear", {}, { internal: true });
      if (f === "push") call("notify.sync", { items: [] }, { internal: true });
    }

    // Only the entry document opts in. Cached pages with the two static
    // tags and hosts that register adapters themselves keep their order.
    var nativePending = null;
    function loadNativeAdapter() {
      var doc = env.document, entry = doc && doc.currentScript;
      if (!entry || !entry.hasAttribute || !entry.hasAttribute("data-native-adapter") || !entry.src) return;
      var platform = getInfo().platform;
      var file = platform === "android-native" ? "yw-device-android.js" :
                 platform === "ios-native" ? "yw-device-ios.js" : "";
      if (!file || adapters.some(function (a) { return a.id === getInfo().os; })) return;
      var source;
      try {
        if (env.Capacitor.getPlatform() !== getInfo().os) return;
        source = new URL(file, entry.src).href;
      } catch (e) { return; }
      var finish;
      nativePending = new Promise(function (resolve) { finish = resolve; });
      var timer = setTimeout(complete, 8000);
      function complete() {
        if (!nativePending) return;
        clearTimeout(timer);
        nativePending = null;
        finish();
      }
      function request(retry) {
        try {
          var script = doc.createElement("script");
          script.src = source;
          script.onload = complete;
          script.onerror = function () {
            script.remove();
            if (retry && nativePending && (!env.navigator || env.navigator.onLine !== false)) request(false);
            else complete();
          };
          doc.head.appendChild(script);
        } catch (e) { complete(); }
      }
      request(true);
    }

    /* --- 轉接檔登記 --- */
    function register(a) {
      if (!a || typeof a !== "object" || !a.id) return false;
      for (var i = 0; i < adapters.length; i++) if (adapters[i].id === a.id) adapters.splice(i, 1);
      adapters.push(a);
      refresh();
      return true;
    }
    function ctxFor(a) {
      return { info: getInfo(), emit: emit, log: privacy.log, enabled: privacy.enabled, catalog: catalog, env: env, adapter: a.id, core: api };
    }
    function refresh() {
      var inf = getInfo(), fake = fakeOn();
      var list = adapters.filter(function (a) {
        if (a.id === "fake") return fake;
        if (fake && a.inFake !== true) return false;   // 假模式只用假實作（和標了 inFake 的），避免測試碰到真的系統
        try { return typeof a.match === "function" ? !!a.match(inf) : true; } catch (e) { return false; }
      });
      list.sort(function (x, y) { return (Number(y.priority) || 0) - (Number(x.priority) || 0); });
      var newly = list.filter(function (a) { return active.indexOf(a) < 0; });
      active = list;
      capsCache = null;
      newly.forEach(function (a) { if (typeof a.init === "function" && !a.__inited) { a.__inited = true; try { a.init(ctxFor(a)); } catch (e) { /* 初始化失敗就當沒有這個功能 */ } } });
      emit("caps", null);
    }

    /* --- 能力表 --- */
    function capabilities(opts) {
      if (nativePending && !fakeOn()) return nativePending.then(function () { return capabilities(opts); });
      if (capsCache && !(opts && opts.fresh) && now() - capsAt < 30000) return Promise.resolve(clone(capsCache));
      if (capsWaiting) return capsWaiting;
      var inf = getInfo();
      var t = baseCaps(inf);
      FEATURE_IDS.forEach(function (id) { t[id].by = "core"; });
      var chain = Promise.resolve();
      active.slice().reverse().forEach(function (a) {   // 優先序低的先套，高的最後蓋上去
        if (typeof a.caps !== "function") return;
        chain = chain.then(function () {
          return Promise.resolve().then(function () { return a.caps(inf, ctxFor(a)); }).then(function (patch) {
            if (!patch || typeof patch !== "object") return;
            for (var id in patch) {
              if (!t[id] || !patch[id]) continue;
              for (var k in patch[id]) t[id][k] = patch[id][k];
              t[id].by = a.id;
            }
          }, function () { /* 這個轉接檔的偵測壞了：保留底稿 */ });
        });
      });
      capsWaiting = chain.then(function () {
        FEATURES.forEach(function (f) {
          var c = t[f.id];
          c.id = f.id; c.name = f.name;
          if (LEVELS.indexOf(c.level) < 0) c.level = "unknown";
          if (!Array.isArray(c.needs)) c.needs = [];
          c.privacy = PRIVACY.indexOf(f.id) >= 0 ? (privacy.enabled(f.id) ? "on" : "off") : "";
        });
        capsCache = t; capsAt = now(); capsWaiting = null;
        return clone(t);
      });
      return capsWaiting;
    }
    function can(id) { return !!(capsCache && capsCache[id] && capsCache[id].level === "yes"); }

    /* --- 分派：所有功能呼叫都走這裡 --- */
    function call(method, args, opts) {
      args = args || {};
      var internal = !!(opts && opts.internal);
      var gate = GATE[method];
      var gated = gate && !internal && !(method === "notify.sync" && Array.isArray(args.items) && !args.items.length);
      var current = gated ? guard(gate) : function () { return true; };
      function revoked() { return fail("off","權限已變更，已捨棄這次結果"); }
      if (!current()) {
        return Promise.resolve(fail("off", store().paused ? "已經全部暫停了，到「這台手機」打開才會做" : "「" + nameOf(gate) + "」還沒打開，到「這台手機」打開才會做", { feature: gate }));
      }
      // Never queue a tap that can open a permission prompt, send
      // content or change settings. Internal stops and read-only queries
      // may wait for registration, then re-check the owner and consent.
      if (nativePending && !fakeOn()) {
        var status = /^(?:permission|notify|notifications|nudge|overlay|inbox)\.status$/.test(method);
        if (!internal && !status && method !== "usage.today" && method !== "usage.range" && method !== "notifications.recent")
          return Promise.resolve(fail("starting", "裝置功能正在啟動，請稍後再試一次"));
        var owner = env.YWIdn, scope = owner && owner.scope;
        return nativePending.then(function () {
          if (!internal && (!current() || owner !== env.YWIdn ||
              (owner && (scope !== owner.scope || (owner.isCurrent && !owner.isCurrent()))))) return revoked();
          return call(method, args, opts);
        });
      }
      var list = active.filter(function (a) { return a.methods && typeof a.methods[method] === "function"; });
      var i = 0, read, cancel, ctrl, stopListening;
      if (gated && ["notifications.recent","screen.capture","usage.today","usage.range","inbox.pull"].indexOf(method)!==-1) {
        ctrl=env.AbortController ? new env.AbortController() : null;
        cancel=new Promise(function (resolve) {
          read={feature:gate,stop:function () {
            resolve(revoked());
            if (ctrl) ctrl.abort();
          }};
          reads.add(read);
        });
        // A view can release a pending read without changing the user's
        // permission, cancelling another consumer, or aborting writes.
        var signal=opts && opts.signal;
        if (signal && typeof signal.addEventListener==="function" && typeof signal.removeEventListener==="function") {
          var entitled=current;
          current=function () { return !signal.aborted && entitled(); };
          if (signal.aborted) read.stop();
          else {
            signal.addEventListener("abort",read.stop,{once:true});
            stopListening=function () { signal.removeEventListener("abort",read.stop); };
          }
        }
      }
      function next() {
        if (!current()) return Promise.resolve(revoked());
        if (i >= list.length) return Promise.resolve(generic(method, args));
        var a = list[i++];
        return Promise.resolve().then(function () {
          if (!current()) return revoked();
          var ctx=ctxFor(a);
          if (gated) {
            ctx.current=current;
            if (ctrl) ctx.signal=ctrl.signal;
            ctx.emit=function (type,data) { if (current()) emit(type,data); };
            ctx.log=function (data) { if (current()) privacy.log(data); };
          }
          return a.methods[method](args,ctx);
        }).then(function (r) {
          if (!current()) return revoked();
          if (!r || typeof r !== "object") r = { ok: !!r };
          if (r.ok === false && r.code === "pass") return next();
          if (r.ok === false && !r.text) r.text = "沒有成功";
          if (!r.by) r.by = a.id;
          return r;
        }, function (e) {
          return fail("error", "出了點問題：" + String((e && e.message) || e).slice(0, 120), { by: a.id });
        });
      }
      var result=next();
      if (read) result=Promise.race([result,cancel]).finally(function () {
        if (stopListening) stopListening();
        reads.delete(read);
      });
      return result.then(function (r) {
        if (!current()) return revoked();
        if (r && r.ok && !r.panel && LOGGED[method] && !internal && !(args && args.silent)) {
          privacy.log({ feature: gate || featureOf(method), by: args.by, byName: args.byName, what: r.logWhat || whatOf(method, args), preview: r.logPreview || "" });
        }
        return r;
      });
    }
    function nameOf(f) { for (var i = 0; i < FEATURES.length; i++) if (FEATURES[i].id === f) return FEATURES[i].name; return f; }
    function whatOf(method, args) {
      switch (method) {
        case "notifications.recent": return "看了通知" + (args.app ? "（" + args.app + "）" : "");
        case "notifications.reply": return "回覆了一則通知";
        case "screen.capture": return "看了一張螢幕截圖";
        case "screen.pick": return "看了妳選的圖";
        case "usage.today": case "usage.range": return "看了使用時間";
        case "inbox.pull": return "收下了收件匣的東西";
        default: return method;
      }
    }

    /* --- 每個平台都一樣、核心自己做的事（沒有轉接檔接手時） --- */
    function generic(method, args) {
      var inf = getInfo();
      switch (method) {
        case "screen.pick": return pickImage(args);
        case "share.out": return shareOut(args);
        case "apps.open": return openByLink(args);
        case "notify.show": return showLocal(args);
        case "permission.status": return Promise.resolve({ ok: true, state: "unsupported" });
        default: {
          var f = featureOf(method);
          var c = capsCache && capsCache[f];
          return Promise.resolve(fail("unsupported", (c && c.note) || "這台" + (inf.device === "tablet" ? "平板" : "手機") + "做不到這件事", { feature: f }));
        }
      }
    }
    // 從相簿選一張圖（要在她點的那一下裡呼叫）
    function pickImage(args) {
      var doc = env.document;
      if (!doc || !doc.createElement) return Promise.resolve(fail("unsupported", "這裡不能選圖"));
      return new Promise(function (resolve) {
        var input = doc.createElement("input");
        input.type = "file"; input.accept = "image/*";
        input.style.cssText = "position:fixed;left:-9999px;opacity:0";
        var done = false;
        var finish = function (r) { if (done) return; done = true; try { input.remove(); } catch (e) { /* 略過 */ } resolve(r); };
        input.addEventListener("change", function () {
          var f = input.files && input.files[0];
          if (!f) return finish(fail("cancel", "沒有選圖"));
          shrink(f, (args && args.maxSide) || 1280).then(function (img) { finish({ ok: true, image: img.data, w: img.w, h: img.h, source: "pick" }); }, function () { finish(fail("error", "這張圖讀不出來")); });
        });
        input.addEventListener("cancel", function () { finish(fail("cancel", "沒有選圖")); });
        doc.body.appendChild(input);
        try { input.click(); } catch (e) { finish(fail("need-gesture", "要點一下才能選圖")); }
      });
    }
    function shrink(file, maxSide) {
      return new Promise(function (resolve, reject) {
        var url = env.URL.createObjectURL(file), img = new env.Image();
        img.onload = function () {
          var s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
          var w = Math.max(1, Math.round(img.naturalWidth * s)), h = Math.max(1, Math.round(img.naturalHeight * s));
          var cv = env.document.createElement("canvas"); cv.width = w; cv.height = h;
          cv.getContext("2d").drawImage(img, 0, 0, w, h);
          env.URL.revokeObjectURL(url);
          resolve({ data: cv.toDataURL("image/jpeg", 0.82), w: w, h: h });
        };
        img.onerror = function () { env.URL.revokeObjectURL(url); reject(new Error("decode")); };
        img.src = url;
      });
    }
    function shareOut(args) {
      var nav = env.navigator || {};
      if (!nav.share) return Promise.resolve(fail("unsupported", "這台裝置不能直接分享，請長按複製"));
      return nav.share({ title: args.title, text: args.text, url: args.url }).then(function () { return { ok: true }; }, function (e) { return fail(e && e.name === "AbortError" ? "cancel" : "error", "沒有分享出去"); });
    }
    // 用連結開 App：iPhone 走 URL scheme，Android Chrome 走 intent 連結；沒有就開網頁版。一定要在她點的那一下裡呼叫。
    // 網頁版一律開新分頁（不能把整個餘溫換成那個網站）；intent 連結不帶 browser_fallback_url（沒裝時 Chrome 會去 Play 商店，不會把這一頁換掉）
    function openByLink(args) {
      var app = appById(args && args.id);
      if (!app) return Promise.resolve(fail("unsupported", "不認得這個 App"));
      var inf = getInfo(), href = "", web = "";
      if (inf.os === "ios" && app.ios && app.ios.scheme) href = app.ios.scheme;
      else if (inf.os === "android" && app.android && app.android.pkg && app.android.scheme) href = "intent://#Intent;scheme=" + app.android.scheme + ";package=" + app.android.pkg + ";end";
      else web = app.web || "";
      if (web) {
        var w = null;
        try { w = env.open ? env.open(web, "_blank", "noopener") : null; } catch (e) { w = null; }
        return Promise.resolve({ ok: true, text: "在新的分頁打開了「" + app.name + "」的網頁版", via: "web", web: web });
      }
      if (!href) return Promise.resolve(fail("unsupported", "這台裝置開不了「" + app.name + "」"));
      try { env.location.href = href; } catch (e) { return Promise.resolve(fail("error", "打不開「" + app.name + "」")); }
      return Promise.resolve({ ok: true, text: "已請系統打開「" + app.name + "」", via: "link", unverified: true });
    }
    function showLocal(args) {
      var N = env.Notification;
      if (!N || N.permission !== "granted") return Promise.resolve(fail("need-setup", "還沒允許通知"));
      var opt = { body: args.body || "", tag: args.tag || undefined, data: { url: args.url || "/" } };
      var nav = env.navigator || {};
      var viaSW = nav.serviceWorker && nav.serviceWorker.getRegistration ? nav.serviceWorker.getRegistration() : Promise.resolve(null);
      return Promise.resolve(viaSW).then(function (reg) {
        if (reg && reg.showNotification) return reg.showNotification(args.title || "餘溫", opt).then(function () { return { ok: true }; });
        try { new N(args.title || "餘溫", opt); return { ok: true }; } catch (e) { return fail("unsupported", "這台裝置不能直接跳通知"); }
      }).catch(function () { return fail("error", "通知沒有跳出來"); });
    }

    /* --- App 清單（轉接檔可用 adapter.apps 覆寫各平台欄位） --- */
    function catalog() {
      var out = clone(APPS);
      active.slice().reverse().forEach(function (a) {
        if (!a.apps || typeof a.apps !== "object") return;
        out.forEach(function (app) {
          var p = a.apps[app.id];
          if (!p) return;
          for (var k in p) app[k] = (p[k] && typeof p[k] === "object" && !Array.isArray(p[k])) ? Object.assign({}, app[k] || {}, p[k]) : p[k];
        });
      });
      return out;
    }
    function appById(id) { var c = catalog(); for (var i = 0; i < c.length; i++) if (c[i].id === id) return c[i]; return null; }

    /* --- 假實作（?ywdevice=fake 或 __test.fake(true)）：畫面開發與無頭測試用，資料都標明是測試 --- */
    var fakeState = { watch: null, overlay: null, sched: [], tokens: [], nudge: null };
    var fakeAdapter = {
      id: "fake", priority: 1000, inFake: true,
      caps: function () { var t = {}; FEATURE_IDS.forEach(function (id) { t[id] = { level: "yes", how: "（測試模式）", needs: [], note: "" }; }); return t; },
      methods: {
        "permission.status": function () { return { ok: true, state: "granted" }; },
        "permission.request": function () { return { ok: true, state: "granted" }; },
        "permission.openSettings": function () { return { ok: true }; },
        "apps.list": function () { return { ok: true, apps: catalog().map(function (a) { return { id: a.id, name: a.name, kind: a.kind, installed: a.kind !== "shop" }; }) }; },
        "apps.open": function (a) { var app = appById(a.id); return app ? { ok: true, text: "（測試）已打開「" + app.name + "」" } : fail("unsupported", "不認得這個 App"); },
        "notify.enable": function () { return { ok: true, channel: "fake" }; },
        "notify.status": function () { return { ok: true, permission: "granted", channel: "fake", scheduled: fakeState.sched.length }; },
        "notify.show": function () { return { ok: true }; },
        "notify.sync": function (a) { fakeState.sched = (a.items || []).slice(0, 64); return { ok: true, scheduled: fakeState.sched.length }; },
        "notify.cancel": function (a) { fakeState.sched = fakeState.sched.filter(function (x) { return x.id !== a.id && x.tag !== a.tag; }); return { ok: true }; },
        "notifications.status": function () { return { ok: true, access: "granted", apps: ["line"] }; },
        "notifications.recent": function () { return { ok: true, items: [{ key: "fake-1", app: "line", appName: "LINE", title: "（測試）小安", text: "（測試資料）晚上要不要一起吃飯？", at: now() - 60000, canReply: true }], logPreview: "（測試）LINE 小安：晚上要不要一起吃飯？" }; },
        "notifications.reply": function (a) { return a.confirmed ? { ok: true, text: "（測試）已回覆" } : fail("need-confirm", "送出前要先給妳看過"); },
        "screen.capture": function () { return { ok: true, image: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", w: 1, h: 1, source: "fake", logPreview: "（測試圖）" }; },
        "screen.watch.start": function (a) { fakeState.watch = { since: now(), intervalSec: a.intervalSec || 20, frames: 0 }; emit("watch", { type: "state", running: true }); return { ok: true }; },
        "screen.watch.stop": function () { fakeState.watch = null; emit("watch", { type: "state", running: false }); return { ok: true }; },
        "screen.watch.status": function () { return { ok: true, running: !!fakeState.watch, since: fakeState.watch ? fakeState.watch.since : 0 }; },
        "overlay.show": function (a) { fakeState.overlay = { text: a.text }; return { ok: true }; },
        "overlay.hide": function () { fakeState.overlay = null; return { ok: true }; },
        "usage.today": function () { return { ok: true, items: [{ app: "douyin", name: "抖音", minutes: 42 }], logPreview: "（測試）抖音 42 分鐘" }; },
        "nudge.set": function (a) { fakeState.nudge = clone(a); return { ok: true }; },
        "nudge.clear": function () { fakeState.nudge = null; return { ok: true }; },
        "nudge.status": function () { return { ok: true, rule: clone(fakeState.nudge) }; },
        "inbox.status": function () { return { ok: true, ready: true, loggedIn: true, devices: fakeState.tokens.length }; },
        "inbox.devices": function () { return { ok: true, devices: fakeState.tokens.map(function (t) { return { id: t.id, label: t.label, createdAt: t.at, lastUsedAt: 0 }; }) }; },
        "inbox.createDevice": function (a) { var t = { id: "dev" + (fakeState.tokens.length + 1), label: a.label || "測試裝置", at: now() }; fakeState.tokens.push(t); return { ok: true, id: t.id, token: "wmt_TEST_ONLY_" + t.id }; },
        "inbox.revokeDevice": function (a) { fakeState.tokens = fakeState.tokens.filter(function (t) { return t.id !== a.id; }); return { ok: true }; },
        "share.pending": function () { return { ok: true, items: [] }; },
        "inbox.pull": function () { return { ok: true, items: [{ id: "in1", kind: "text", text: "（測試資料）從捷徑送來的一句話", at: now() - 5000, source: "shortcut" }], logPreview: "（測試）從捷徑送來的一句話" }; },
      },
    };

    /* --- 原生外掛（Capacitor）呼叫：兩個原生轉接檔共用 --- */
    function nativePlugin(name) {
      // App 版的外掛一律從 yw-native-runtime.js 的 window.YWNative 拿（同一個外掛只登記一次，跟螢幕感知共用）
      try { var N = env.YWNative; if (N && typeof N.plugin === "function" && N.native) { var p0 = N.plugin(name); if (p0) return p0; } } catch (e) { /* 改用下面的做法 */ }
      var cap = env.Capacitor;
      if (!cap) return null;
      try {
        if (cap.Plugins && cap.Plugins[name]) return cap.Plugins[name];
        if (typeof cap.registerPlugin === "function") return cap.registerPlugin(name);
      } catch (e) { /* 沒有這個外掛 */ }
      return null;
    }
    function nativeCall(name, fn, args) {
      var p = nativePlugin(name);
      if (!p || typeof p[fn] !== "function") return Promise.resolve(fail("unsupported", "這一版 App 還沒有這個功能，請更新 App（「我的 → 帳號與安全 → 這台手機」有怎麼更新）"));
      return Promise.resolve().then(function () { return p[fn](args || {}); }).then(function (r) {
        r = r && typeof r === "object" ? r : {};
        if (r.ok === undefined) r.ok = true;
        if (r.ok === false && !r.code) r.code = "error";
        return r;
      }, function (e) {
        var code = String((e && e.code) || "").toLowerCase().replace(/_/g, "-");
        return fail(NATIVE_CODES[code] || "error", String((e && e.message) || "沒有成功").slice(0, 200));
      });
    }
    function nativeListen(name, types, ctx) {
      var p = nativePlugin(name);
      if (!p || typeof p.addListener !== "function") return false;
      types.forEach(function (t) { try { p.addListener(t, function (d) { ctx.emit(t, d); }); } catch (e) { /* 略過 */ } });
      return true;
    }

    /* --- 截圖、一起看（App 版）：一律交給螢幕感知 YWScreen（main 上的 yw-screen.js，由 YWNative.screen() 載入）---
       同一時間只有一套螢幕擷取、一個「給 TA 看畫面」的面板（聊天加號裡的那一格，os/screen-chat.js）；
       這裡只是讓「這台手機」頁、一起看、懸浮泡泡也能叫出同一個面板、同一個開始／停止。
       傳給 TA 一律走面板（預覽、在裝置上辨識文字、塗黑卡號驗證碼、圖片訊息），這裡不另外把畫面塞進聊天。 */
    function screenRuntime() {
      try { var N = env.YWNative; return N && N.native && typeof N.screen === "function" && N.hasPlugin && N.hasPlugin("WarmthScreen") ? N : null; } catch (e) { return null; }
    }
    /** 「給 TA 看畫面」的面板（yw-screen.js）：App 版要有 WarmthScreen 外掛；網頁版也有（選一張截圖、電腦分享視窗） */
    function panelRuntime() {
      try { var N = env.YWNative; if (!N || typeof N.screen !== "function") return null; return N.native ? screenRuntime() : N; } catch (e) { return null; }
    }
    function jget(path) {
      if (typeof env.fetch !== "function") return Promise.reject(new Error("no fetch"));
      return env.fetch(path).then(function (r) { return r.json(); });
    }
    function listOf(r, key) { var l = (r && (r[key] || r)) || []; return Array.isArray(l) ? l : []; }
    /** 要給哪一位 TA 看：指定的 → 最近聊過的 → 第一位；沒有聊天室就讀一次記憶（會順便建立，跟一起看一樣） */
    function screenTarget(characterId) {
      var mem = function (c) { var m = c.members; if (typeof m === "string") { try { m = JSON.parse(m); } catch (e) { m = []; } } return Array.isArray(m) ? m : []; };
      var direct = function (list, cid) { return list.filter(function (c) { return c.type === "direct" && mem(c)[0] === cid; })[0] || null; };
      return Promise.all([jget("/api/characters"), jget("/api/conversations")]).then(function (r) {
        var cs = listOf(r[0], "characters").filter(function (c) { return c && c.id && c.kind !== "npc"; }), list = listOf(r[1], "conversations"), c = null;
        if (characterId) c = cs.filter(function (x) { return x.id === characterId; })[0] || null;
        if (!c) {
          var recent = list.filter(function (x) { return x.type === "direct" && Number(x.last_message_at || x.lastMessageAt) > 0; })
            .sort(function (a, b) { return Number(b.last_message_at || b.lastMessageAt) - Number(a.last_message_at || a.lastMessageAt); })[0];
          if (recent) c = cs.filter(function (x) { return x.id === mem(recent)[0]; })[0] || null;
        }
        if (!c) c = cs[0] || null;
        if (!c) return null;
        var conv = direct(list, c.id);
        if (conv) return { ch: c, conv: conv };
        return jget("/api/characters/" + encodeURIComponent(c.id) + "/memories").catch(function () { return null; })
          .then(function () { return jget("/api/conversations"); })
          .then(function (r2) { var cv = direct(listOf(r2, "conversations"), c.id); return cv ? { ch: c, conv: cv } : null; });
      });
    }
    var stopping = null;
    var NO_SCREEN = "這一版 App 沒有螢幕感知，請更新 App（「我的 → 帳號與安全 → 這台手機」有怎麼更新）";
    var screenSense = {
      get available() { return !!screenRuntime(); },
      /** 有沒有面板可以開（網頁版也有） */
      get panel() { return !!panelRuntime(); },
      /** 截圖、一起看由螢幕感知自己問同意（不用「這台手機」的開關，只聽全部暫停） */
      get own() { return !!panelRuntime(); },
      load: function () { var N = panelRuntime(); return N ? N.screen() : Promise.reject(new Error(NO_SCREEN)); },
      /** 打開「給 TA 看畫面」的面板（同聊天加號裡那一格）：正在看就拿她回來之前那一幕，還沒開始就有「開始讓 TA 看」 */
      openPanel: function (args) {
        args = args || {};
        if (!panelRuntime()) return Promise.resolve(fail("unsupported", NO_SCREEN));
        return screenTarget(args.characterId).then(function (t) {
          if (!t) return fail("need-setup", "還沒有角色，先去角色庫認識一位吧");
          return screenSense.load().then(function (S) {
            S.openShare({ characterId: t.ch.id, conversationId: t.conv.id, name: t.ch.name || "TA", mode: args.mode || "", lang: args.lang || "" });
            return { ok: true, panel: true, characterId: t.ch.id, conversationId: t.conv.id, text: "打開了「給 TA 看畫面」" };
          });
        }).catch(function (e) { return fail("error", String((e && e.message) || e).slice(0, 160)); });
      },
      /** 別的 App 分享進來、捷徑截圖送進來的圖：不直接交給 TA，打開同一個面板，先在裝置上辨識、塗黑卡號驗證碼、給她看預覽，她按傳送才送。
          args：{ image（dataURL）, characterId, caption（她分享時帶的字）, head（訊息開頭，例如「（給你看這張）」） }
          面板打開就回 { ok, panel:true, characterId, conversationId, closed }；closed 是 Promise<{ sent }>（她關掉面板時） */
      review: function (args) {
        args = args || {};
        if (store().paused) return Promise.resolve(fail("off", "已經全部暫停了，到「這台手機」打開才會做", { feature: "share.in" }));
        if (!panelRuntime()) return Promise.resolve(fail("unsupported", NO_SCREEN));
        if (!/^data:image\//.test(String(args.image || ""))) return Promise.resolve(fail("bad-args", "沒有圖片"));
        return screenTarget(args.characterId).then(function (t) {
          if (!t) return fail("need-setup", "還沒有角色，先去角色庫認識一位吧");
          return screenSense.load().then(function (S) {
            var closed = new Promise(function (resolve) {
              Promise.resolve(S.openShare({ characterId: t.ch.id, conversationId: t.conv.id, name: t.ch.name || "TA", shot: { image: String(args.image), at: args.at }, caption: args.caption || "", head: args.head || "", onClose: resolve }))
                .then(function (el) { if (el === null) resolve({ sent: false }); }, function () { resolve({ sent: false }); });
            });
            return { ok: true, panel: true, characterId: t.ch.id, name: t.ch.name || "TA", conversationId: t.conv.id, closed: closed };
          });
        }).catch(function (e) { return fail("error", String((e && e.message) || e).slice(0, 160)); });
      },
      start: function () {
        if (!screenRuntime()) return Promise.resolve(fail("unsupported", NO_SCREEN));
        return screenSense.load().then(function (S) { return S.start(); }).then(function (st) {
          return { ok: true, running: !!(st && st.mode === "live"), starting: !!(st && st.mode === "starting"), since: (st && st.since) || 0 };
        }, function (e) { return fail(e && (e.code === "declined" || e.code === "consent") ? "cancel" : e && e.code === "notifications" ? "need-setup" : "error", String((e && e.message) || e).slice(0, 200)); });
      },
      stop: function (reason) {
        if (!panelRuntime() || !env.YWScreen) return Promise.resolve({ ok: true, running: false });
        if (stopping) return stopping;   // 全部暫停會從兩條路同時停（關掉一起看＋停螢幕感知）：只停一次
        var done = function () { stopping = null; return { ok: true, running: false }; };
        stopping = Promise.resolve().then(function () { return env.YWScreen.stop(reason || "user"); }).then(done, done);
        return stopping;
      },
      status: function () {
        if (!screenRuntime()) return Promise.resolve(fail("unsupported", NO_SCREEN));
        var st = env.YWScreen ? env.YWScreen.status : null;
        return Promise.resolve({ ok: true, running: !!(st && st.mode === "live"), since: (st && st.since) || 0, available: !!screenRuntime() });
      },
      /** 一起看的 TA 開口前要一張畫面：她回來之前（或最新）那一張，塗黑過；排除名單、黑畫面、認不出卡號位置的那一張都不給 */
      frame: function () {
        var S = env.YWScreen;
        if (!S || !S.status || S.status.mode !== "live") return Promise.resolve(fail("need-setup", "還沒有開始讓 TA 看"));
        return Promise.resolve(S.snapshot({ when: "beforeApp", maxSide: 1024 })).then(function (shot) {
          if (!shot || shot.excluded || shot.blank || shot.risk || !shot.blob) { try { if (shot) S.release(shot); } catch (e) { /* 略過 */ } return fail("cancel", "這一眼略過"); }
          return new Promise(function (resolve) {
            var fr = new env.FileReader();
            fr.onload = function () { try { S.release(shot); } catch (e) { /* 略過 */ } resolve({ ok: true, image: String(fr.result || ""), at: shot.at || now(), w: shot.width || 0, h: shot.height || 0 }); };
            fr.onerror = function () { try { S.release(shot); } catch (e) { /* 略過 */ } resolve(fail("error", "畫面讀不出來")); };
            fr.readAsDataURL(shot.blob);
          });
        }, function (e) { return fail("cancel", String((e && e.message) || e).slice(0, 120)); });
      },
      /** 能力表：依螢幕感知回報（沒有 WarmthScreen 外掛的舊版 App 照實說） */
      caps: function (info) {
        if (!screenRuntime()) return Promise.resolve({ "screen.capture": { level: "no", how: "", needs: [], note: NO_SCREEN }, "screen.watch": { level: "no", how: "", needs: [], note: NO_SCREEN } });
        var ios = info.os === "ios";
        var live = !!(env.YWScreen && env.YWScreen.status && env.YWScreen.status.mode === "live");
        return Promise.resolve({
          "screen.capture": { level: live ? "yes" : "setup", how: ios ? "聊天的加號 →「給 TA 看畫面」：開始螢幕廣播，回到餘溫時預覽妳回來之前那一幕、塗黑卡號驗證碼再傳；也可以在相簿或任何 App 按分享 → 餘溫" : "聊天的加號 →「給 TA 看畫面」：開始讓 TA 看（系統每次都會問），回到餘溫時預覽那一幕、塗黑卡號驗證碼再傳；在別的 App 裡也可以點 TA 的小泡泡", needs: ios ? ["broadcast"] : ["screenCapture", "notifications"], note: "" },
          "screen.watch": { level: live ? "yes" : "setup", how: ios ? "開始螢幕廣播後去看；回到餘溫時 TA 看一眼妳回來之前的畫面" : "開始讓 TA 看之後，一起看時 TA 開口前會看一眼畫面，用小泡泡跟妳說；「陪我做事」可以設定隔幾分鐘看一眼", needs: ios ? ["broadcast"] : ["screenCapture", "notifications"], note: ios ? "餘溫在背景時 iPhone 會暫停它，所以不能定時看" : "排除名單裡的 App（銀行、支付、密碼…）一出現就整個不看" },
        });
      },
      /** 開始／停止（包括從通知、狀態列停止）→ fn({ running }) */
      onState: function (fn) {
        var off = null, dead = false;
        screenSense.load().then(function (S) { if (!dead) off = S.on("state", function (st) { fn({ running: !!(st && st.mode === "live"), starting: !!(st && st.mode === "starting") }); }); }, function () { /* 沒有螢幕感知 */ });
        return function () { dead = true; if (off) off(); };
      },
    };

    /* --- 公開介面 --- */
    var M = function (name) { return function (args) { return call(name, args); }; };
    var api = {
      version: VERSION,
      get info() { return clone(getInfo()); },
      get platform() { return getInfo().platform; },
      features: clone(FEATURES),
      capabilities: capabilities,
      capability: function (id) { return capabilities().then(function (t) { return t[id] || null; }); },
      can: can,
      on: on,
      register: register,
      get adapters() { return active.map(function (a) { return a.id; }); },
      call: function (method, args, options) {
        // Deliberately expose cancellation only, never internal stop options.
        return call(String(method), args, {signal:options && options.signal});
      },
      permission: { status: function (id) { return call("permission.status", { id: id }); }, request: function (id) { return call("permission.request", { id: id }); }, openSettings: function (id) { return call("permission.openSettings", { id: id }); } },
      apps: { get catalog() { return catalog(); }, find: appById, list: M("apps.list"), open: function (id, extra) { var a = { id: id }; if (extra) for (var k in extra) a[k] = extra[k]; return call("apps.open", a); } },
      notify: { enable: M("notify.enable"), status: M("notify.status"), show: M("notify.show"), sync: function (items) { return call("notify.sync", { items: Array.isArray(items) ? items : [] }); }, cancel: M("notify.cancel") },
      notifications: { status: M("notifications.status"), recent: M("notifications.recent"), reply: M("notifications.reply"), allow: M("notifications.allow") },
      screen: { capture: M("screen.capture"), pick: M("screen.pick"), watch: { start: M("screen.watch.start"), stop: M("screen.watch.stop"), status: M("screen.watch.status") } },
      overlay: { show: M("overlay.show"), hide: M("overlay.hide"), status: M("overlay.status") },
      usage: { today: M("usage.today"), range: M("usage.range") },
      nudge: { set: M("nudge.set"), clear: M("nudge.clear"), status: M("nudge.status") },
      inbox: { status: M("inbox.status"), devices: M("inbox.devices"), createDevice: M("inbox.createDevice"), revokeDevice: M("inbox.revokeDevice"), pull: M("inbox.pull") },
      share: { out: M("share.out"), pending: M("share.pending") },   // pending：App 剛被分享叫起來、頁面還沒載好時先收著的東西
      privacy: privacy,
      native: { plugin: nativePlugin, call: nativeCall, listen: nativeListen },
      screenSense: screenSense,
      __test: {
        fake: function (on2) { store().fake = !!on2; save(); refresh(); return true; },
        force: function (patch) { forced = patch && typeof patch === "object" ? patch : null; refresh(); return api.info; },
        reset: function () { mem = null; forced = null; info = null; fakeState = { watch: null, overlay: null, sched: [], tokens: [], nudge: null }; try { env.localStorage && env.localStorage.removeItem(LS_KEY); } catch (e) { /* 略過 */ } refresh(); },
        baseCaps: function (patch) { var i2 = clone(getInfo()); if (patch) for (var k in patch) i2[k] = patch[k]; return baseCaps(i2); },
        get fakeState() { return clone(fakeState); },
      },
    };
    register(fakeAdapter);
    // 轉接檔比核心早載入時，會先排在 window.__ywDeviceQ
    try { var q = env.__ywDeviceQ; if (Array.isArray(q)) { env.__ywDeviceQ = null; q.forEach(register); } } catch (e) { /* 略過 */ }
    loadNativeAdapter();
    return api;
  }

  return { create: create, detect: detect, baseCaps: baseCaps, FEATURES: FEATURES, PRIVACY: PRIVACY, APPS: APPS, LEVELS: LEVELS, VERSION: VERSION };
});
