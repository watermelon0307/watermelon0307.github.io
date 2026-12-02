# 「這台手機」：App 與手機之間的原生功能

餘溫裡「設定 → 這台手機」那一頁，以及它背後的 `window.YWDevice`（`yw-device*.js`）。
螢幕感知（讓 TA 看畫面）是另一套，見 [screen-sense.md](screen-sense.md)；這裡的截圖、一起看都是叫它。

> 2026-12-02 整合：這一頁的功能原本在另一條線（`wt-app`）做成一個「載入線上網站」的 Capacitor 8 App。
> 合併進 main 時以 main 的 App 專案為準（Capacitor 9、網站打包進 App、Bundle ID 與 App Group 照舊），
> 那條線的原生功能改寫成這個專案裡的第二個本地外掛 `WarmthDevice`，跟螢幕感知的 `WarmthScreen` 並排。
> 重複的（截圖、螢幕廣播、讀畫面）一律用螢幕感知，不做第二套。

## 能做到什麼（照實）

每一項讀東西的功能預設都關著，要她在「這台手機」一項一項打開；有「全部暫停」，正在做的（一起看、小泡泡、提醒、排好的通知、螢幕感知）一起停。
- **截圖、一起看沒有「這台手機」的開關**：它們就是螢幕感知（聊天的「給 TA 看畫面」），每次開始它自己問同意（App 版系統也會再問），不再多一道開關。「這台手機」那兩列只有說明和「給 TA 看畫面」的按鈕。
- **全部暫停也管螢幕感知**：按下那一刻正在看的會停；暫停中從聊天、泡泡、`…://screen` 連結都不能重新開始，面板只說「到這台手機恢復」（`yw-screen.js` 讀 `YWDevice.privacy.paused`）。
- **別的 App 進來的圖不直接交給 TA**：分享選單、捷徑「把畫面給 TA 看」、背面輕點送進收件匣的圖，一律打開同一個面板（`YWDevice.screenSense.review` → `YWScreen.openShare({ shot })`）：在裝置上辨識、塗黑卡號和驗證碼、給她看預覽，她按「傳給 TA」才傳；認不出卡號位置的要勾「我看過預覽」。連結、文字照舊直接交給 TA。全部暫停時先收著，恢復後再給她看。
做過的讀取記在「TA 讀過什麼」（只在這台裝置、7 天）。

| 她要的事 | iPhone／iPad App | Android App | 網頁版／主畫面 App |
|---|---|---|---|
| 關著也收得到 TA 的訊息 | 本機通知：頁面開著時把 TA 接下來的 1～3 則先寫好、排成通知（最多 64 則；很久沒打開就不會有新的） | 同左（有些品牌要把餘溫設成電池「不限制」） | Web Push（iOS 16.4 起要先加入主畫面）；Supabase 的 `push` 函式到點推「某某傳了一則訊息」，見 [web-app.md](web-app.md) |
| 幫她打開別的 App | 她點一下就開（URL scheme） | 直接開（有桌面圖示的 App） | iPhone：點一下系統會問；Android Chrome：`intent://` |
| 看別的 App 的通知、幫她回 | **做不到**（iOS 不讓）；iMessage 可以用捷徑「收到訊息時」轉給 TA | 通知存取權＋她勾選哪些 App；只放記憶體、最多 50 則 24 小時；有「回覆」按鈕的才能回，每次先給她看過 | 做不到 |
| 截圖給 TA 看 | 螢幕感知的「給 TA 看畫面」（螢幕廣播）；或相簿／任何 App 按分享 → 餘溫 | 螢幕感知的「給 TA 看畫面」（MediaProjection）；或在別的 App 點 TA 的小泡泡 | 選一張截圖；iPhone 可以用捷徑（背面輕點）送進收件匣 |
| 一起看（TA 看著畫面） | 螢幕廣播：回到餘溫時 TA 看一眼她回來之前的畫面（背景時 iOS 會暫停餘溫） | 螢幕感知開著時，一起看的 TA 開口前看一眼，用小泡泡說 | 分享連結／截圖；iPad 分割畫面＋收件匣 |
| 從別的 App 分享給 TA | 分享擴充「給 TA 看」（WarmthShare） | 分享選單裡的「給 TA 看」 | Android Chrome 安裝後有分享目標；iPhone 用捷徑 |
| 提醒她放下手機 | 「捷徑」個人自動化：打開抖音時執行「開始放下手機計時」 | 使用情況存取權＋每 15 分鐘檢查她選的 App | 只在餘溫裡 |
| 知道她用了多久 | **做不到**（螢幕使用時間只有系統看得到） | 使用情況存取權；送給 TA 的只有 App 名字和分鐘數 | 做不到 |
| TA 的小泡泡浮在別的 App 上 | **做不到** | 「顯示在其他應用程式上層」 | 做不到 |
| 「捷徑」裡的餘溫動作 | 問 TA、把畫面給 TA 看、打開聊天、放下手機計時（App Intents，在主程式裡） | — | 照「捷徑與收件匣」頁建捷徑＋捷徑通行碼 |
| 桌面小工具 | 「TA 的最後一句」（WarmthWidget；預設只寫「某某傳了一則訊息」，鎖定畫面一律不帶內容） | 還沒做 | — |

## 隱私規則（寫在核心，轉接檔繞不過）

- 讀東西一律經過核心 `YWDevice.call()`：開關關著就回 `off`，做了才記「TA 讀過什麼」。
- 通知內容、使用時間、畫面只在 TA 回她的那一次請求裡出現，走她在「AI 與語音」設定的模型；不經過餘溫的伺服器。
- 推播與本機通知預設只寫「某某傳了一則訊息」；她打開預覽才帶前 40 字。
- 回覆通知、代發：沒有 `confirmed:true` 不送；TA 不自己回任何人。
- 畫面一律走螢幕感知的面板：在裝置上辨識文字、塗黑卡號驗證碼、圖片訊息（不是她說的話），她按送出才傳。
  一起看時給 TA 的那一眼也是螢幕感知塗黑過的；排除名單裡的 App、黑畫面、認不出卡號位置的那一眼直接略過。
- 18+ 與記憶規則照舊，這裡不放寬任何東西。

## 技術資料

### 網頁這一層

```
yw-native-runtime.js      window.YWNative：原生外掛的入口（main）。App 版不註冊 service worker、返回鍵、狀態列
yw-screen.js／css         window.YWScreen：螢幕感知（main）
yw-device.js              window.YWDevice 核心：偵測、能力表、隱私開關、紀錄、分派；screenSense＝轉給 YWScreen
yw-device-web.js          網頁版：推播（sw.js）、安裝、Web Share Target
yw-device-iphone.js       收件匣（Supabase inbox）、捷徑、iPhone 網頁開 App、分享進來交給 TA（YWShareIn）
yw-device-android.js      Android App → WarmthDevice（Java）＋LocalNotifications
yw-device-ios.js          iPhone App  → WarmthDevice（Swift）＋LocalNotifications
os/Device.html／device-page.js        「這台手機」
os/Shortcuts.html／shortcuts-page.js  「捷徑與收件匣」
os/screen-chat.js         聊天加號的「給 TA 看畫面」（main）——截圖、一起看唯一的入口；「這台手機」與泡泡叫出的是同一個面板
```

- 外掛一律從 `YWNative.plugin(name)` 拿（同一個外掛只登記一次）。
- `YWDevice.screenSense`：`openPanel({characterId})`（找那位 TA 的一對一聊天，叫 `YWScreen.openShare`）、`start()`／`stop()`／`status()`、
  `frame()`（一起看要的一張：`YWScreen.snapshot({when:'beforeApp'})`，塗黑過）、`caps(info)`、`onState(fn)`。
- 測試：`node tools/device-test/run.js`（假的 Capacitor、假的 YWNative＋YWScreen，不用手機）。

### 原生外掛 `WarmthDevice`

| 方法 | Android（`native/android/.../device/WarmthDevicePlugin.java`） | iOS（`native/ios/App/App/WarmthDevicePlugin.swift`） |
|---|---|---|
| `capabilities()` | 通知、通知存取權、使用時間、懸浮、電池、受限制的設定 | 通知權限、這次安裝帶了哪些擴充、App Group |
| `permissionStatus／permissionRequest／openSettings({id})` | 各權限的系統設定頁（含各品牌的自啟動頁） | 通知；設定 App |
| `appsList／appsOpen` | `getLaunchIntentForPackage`；名字找不到時在有桌面圖示的 App 裡比對 | `canOpenURL`／`open`（`LSApplicationQueriesSchemes` 列了 24 個） |
| `sharePending` | `ACTION_SEND`／`SEND_MULTIPLE`（冷啟動也收） | 分享擴充、捷徑動作存在 App Group 的收件匣 |
| `linksPending` | — | 捷徑動作排給主程式的連結 |
| `notificationsStatus／Recent／Reply／Allow` | `NotificationListenerService`、`RemoteInput` | — |
| `overlayShow／Hide／Status` | `TYPE_APPLICATION_OVERLAY` 小泡泡；小點跟著螢幕感知；「停止讓 TA 看」走通知上「停止」的同一個流程 | — |
| `usageToday／usageRange` | `UsageStatsManager` | — |
| `nudgeSet／Clear／Status／Check` | `JobService` 每 15 分鐘 | App Intents 排／取消本機通知 |
| `widgetUpdate／widgetClear／charactersSet` | — | 小工具、捷徑裡的角色名單 |

事件：`share`、`deeplink`、`notification`（Android）、`overlay`、`nudge`、`resume`。

連結：點通知、點泡泡、小工具、捷徑「打開聊天」都用 App 自己的 scheme `io.github.watermelon0307.warmth://`
（`chat?character=…`、`ask?text=…`、`screen`（打開「給 TA 看畫面」）、`watch`、`share`、`device`），跟 App 內 Google 登入回跳是同一個已註冊的 scheme。

Android：`device/` 子套件（Java），`MainActivity` 跟 `ScreenSensePlugin` 一起註冊；權限 `SYSTEM_ALERT_WINDOW`、`PACKAGE_USAGE_STATS`、
`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`、`RECEIVE_BOOT_COMPLETED`；通知監聽與提醒工作兩個服務；拿掉本機通知外掛合併進來的精確鬧鐘權限。
純邏輯（通知暫存、使用時間、提醒）在 `device/core/`，JUnit 在 `app/src/test/`。

iOS：主程式加 `WarmthDevicePlugin.swift`、`WarmthIntents.swift`（App Intents）、共用 `Shared/WarmthCore.swift`（純資料規則，有 `native/ios/Tests/CoreTests`）
與 `Shared/WarmthKit.swift`（縮圖、本機通知）；擴充 `WarmthShare`（`.share`）、`WarmthWidget`（`.widget`），App Group 跟螢幕廣播同一個。
重新產生 iOS 專案後依序跑 `ruby native/scripts/ios-add-screen-sense.rb`、`ruby native/scripts/ios-add-device.rb`（都可以重複跑）。

## 這次沒有接進來的（原因）

- **wt-app 自己的螢幕擷取**（Android `ScreenCaptureService`、iOS 自己的廣播擴充與「一起看」小視窗）：跟螢幕感知重複，用 main 的。
- **iPhone 一起看「B 版」**（把她的模型金鑰存進鑰匙圈、廣播擴充直接打模型、用通知說話）：要 wt-app 自己的廣播擴充，
  而且金鑰會離開頁內後端；main 的螢幕廣播擴充只負責交回畫面。頁內後端那條交出金鑰的路由（`/api/native/watch-pack`）也一起拿掉。
- **iPhone 螢幕廣播「看完回來一次交一批畫面」**：改成螢幕感知的做法（回來時拿她回來之前那一幕，預覽後才傳）。
- **Android 一起看暫停／繼續**：螢幕感知只有開始／停止。
- **App 載入線上網站（`server.url`）**：main 的決定是網站打包進 App（App Store 規定、Capacitor 官方建議），所以網站更新要重新編 App。
- **鎖手機、原生來電鈴聲、微信／QQ 登入**：還是 [native-exits.md](native-exits.md) 的「介面」。
- **Android 桌面小工具**：還沒做。
