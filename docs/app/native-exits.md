# 之後要接的原生功能（介面先留著）

這些功能網站版已經有「網頁做得到的部分」，App 版要多做的事情寫在這裡。`yw-native-runtime.js` 已經留好掛點：
**只要 App 專案裡出現同名的原生外掛，網站就會自動接上**；外掛還沒寫之前一律「不支援」，網站行為不變。
目前狀態可以在 App 裡用 `YWNative.exits()` 查（每一項的 `available`）。

| 出口 | 原生外掛名稱 | 網站這邊的接點 | 狀態 |
|---|---|---|---|
| 螢幕感知 | `WarmthScreen` | `yw-screen.js` | 已實作（見 [screen-sense.md](screen-sense.md)） |
| 打開別的 App、使用時間、放下手機提醒、看通知與回覆、懸浮泡泡、分享進來、捷徑動作、小工具 | `WarmthDevice` | `window.YWDevice`（`yw-device*.js`）；TA 的「打開手機上的 App」動作在 `os/phone-agent.js`（`openRealApp`） | 已實作（見 [device.md](device.md)） |
| 本機通知 | `LocalNotifications`（官方 `@capacitor/local-notifications` 9.0.0） | `YWDevice.notify.sync`（`yw-device-android.js`／`yw-device-ios.js` 排成本機通知） | 已實作 |
| 鎖機時也鎖住真的手機螢幕 | `WarmthPhone`（只有 Android） | `os/phone-agent.js` 直接呼叫（`YWPhoneAgent.realLock`；設定在「TA 與手機」） | Android 已實作 |
| 原生來電鈴聲 | `WarmthRing` | `YWRing.useAdapter()`（`yw-ring.js`） | 介面 |
| 微信／QQ 登入 | `WarmthSocial` | 之後在 `yowen-id.js` 的登入選項接 | 介面 |
| App 內 Google 登入 | 官方 `@capacitor/browser`＋`@capacitor/app` | `yowen-supabase.js` 的 `loginGoogle` | 網址 scheme 已註冊 |

## 本機通知

目標：「餘溫關著也收得到 TA 的訊息」。**已接上**（2026-12-02 整合）：頁面開著時頁內後端先把接下來的 1～3 則寫好，`YWDevice.notify.sync` 排成本機通知，她點開時那則訊息已經在聊天裡；細節見 [device.md](device.md)。下面是當初的分析，限制仍然成立。

- 官方外掛 `@capacitor/local-notifications`（已裝）。Android 13 起要 `POST_NOTIFICATIONS` 權限（螢幕感知已經宣告），iOS 第一次會問；Android 拿掉了外掛合併進來的精確鬧鐘權限（晚幾分鐘可以接受）。
- **要先知道的限制**：本機通知只能「排好時間跳出已經寫好的內容」。TA 的訊息是 AI 當下生成的，而餘溫的後端跑在 App 的網頁裡——App 被關掉時沒有東西能生成新訊息。所以：
  - 做得到：App 開著或剛在背景時，TA 的新訊息變成系統通知；排程好的提醒（鬧鐘、計時、紀念日）。
  - 要真的「關著也收得到 TA 主動傳的訊息」：需要一台雲端伺服器在背景替 TA 生成訊息，再用推播（Android 的 FCM、iOS 的 APNs）送到手機。這需要：伺服器（例如 Supabase Edge Functions＋排程）、Firebase 專案（`google-services.json`，不能進倉庫）、Apple 的推播金鑰（付費開發者帳號），以及「她的 AI 金鑰要放到伺服器上」這個隱私決定——要先問過她。
- Android 也可以用 WorkManager 定時喚醒 App 生成訊息，但系統會限制頻率、很耗電，不建議。

## 鎖機與使用時間

打開別的 App、讀使用時間、用過頭提醒已經在 `WarmthDevice` 做好（[device.md](device.md)）；**鎖機**的 Android 部分也做好了：

- 原生外掛 `WarmthPhone`（`native/android/.../device/WarmthPhonePlugin.java`）：`status() → { supported, adminActive }`、`requestAdmin({ explanation })`（系統的「啟用裝置管理員」畫面）、`lockNow()`（還沒授權就 reject `NEED_SETUP`）、`removeAdmin()`。裝置管理員 `WarmthAdminReceiver` 只要求 `force-lock` 一項（`res/xml/device_admin.xml`）。
- 網頁：`os/phone-agent.js` 照舊鎖住虛擬手機（誰鎖的、條件、解鎖時間、緊急解鎖），**鎖屏真的出現在畫面上之後**才呼叫 `lockNow()`；只在 Android App 版、她在「TA 與手機 › 真的手機螢幕」打開開關（預設關、只存在這台裝置 `warmth.local.reallock`、不進雲端存檔）、而且授權了裝置管理員時。TA 鎖機、夜間門禁、60 秒測試鎖機都算；結果記進同一份本機紀錄。網站、iPhone 一律不呼叫。
- 照實說的限制：系統鎖只是關螢幕、鎖上，她用自己的密碼就回得來（這一次指紋、臉部解鎖可能不能用），擋不住她。要解除安裝餘溫之前要先「解除授權」（系統規定）。
- `YWPhoneActions.useNative({ supports(id), run(id, params) })` 還留著，給之後真的要整個換成原生的動作用；`WarmthPhone` 不走這條。

**Android 可以做的**
- 鎖螢幕：`DevicePolicyManager.lockNow()`——要先讓餘溫成為「裝置管理員」（`DeviceAdminReceiver`），她在系統設定裡親自授權。
- 讀 App 使用時間：`UsageStatsManager`——要她到「使用情況存取權」手動打開（`PACKAGE_USAGE_STATS`）。
- 打開別的 App：`getLaunchIntentForPackage`＋`startActivity`；Android 11 起要在 manifest 宣告 `<queries>`。
- 隱藏、限制別的 App：只有 Device Owner 或 Shizuku 這類權限做得到，一般 App 不行。
- 鬧鐘、計時：`AlarmClock.ACTION_SET_ALARM`／`ACTION_SET_TIMER`，交給系統時鐘 App。
- **Google Play 政策**：用無障礙服務讓 App「自己發起、規劃、執行動作」在 Play 上是禁止的（2025-10 起）；要上架的話這類功能不能靠無障礙服務做。

**iOS 做不到的**
- 一般 App 不能鎖手機，也不能打開或操作其他 App（只能用 URL scheme 跳轉，而且系統會問）。
- 限制 App 只能用螢幕使用時間 API（FamilyControls／ManagedSettings／DeviceActivity），要向 Apple 申請特別權限，而且只能「擋」不能「操作」。
- 鬧鐘：iOS 26 的 AlarmKit，或引導她用「捷徑」；計時與提醒可以用本機通知。

## 鈴聲

接點：`YWRing.useAdapter({ play(kind, characterId, toneId, opts) → { stop() } | null })`。原生外掛 `WarmthRing` 要提供 `play({ kind, characterId, toneId, bypassDnd })` 與 `stop()`；`yw-native-runtime.js` 只把「來電」交給它，撥出的回鈴音照舊用網頁的 WebAudio。

- Android：來電用 `ConnectionService`（自管理的通話）＋通知頻道的鈴聲，App 在背景也會響。
- iOS：來電用 CallKit（`CXProvider.reportNewIncomingCall`，鈴聲檔放在 App 裡）；App 在背景時只能靠 PushKit 的 VoIP 推播喚醒——跟上面「本機通知」一樣需要伺服器與推播金鑰。

## 微信與 QQ 登入

接點：原生外掛 `WarmthSocial` 的 `login({ provider: 'wechat' | 'qq' }) → { code }`。

- **微信**：要在「微信開放平台」註冊開發者、建立行動應用、通過審核，拿到 AppID；Android 要填 App 的簽章 MD5（所以要先有固定簽章，見 [build.md](build.md)）與套件名稱；iOS 要 Universal Link（需要付費開發者帳號與在網域放驗證檔）。SDK：WeChat OpenSDK。
- **QQ**：在「QQ 互聯」建立行動應用拿 AppID，使用 QQ 的 SDK（Tencent Open SDK）。
- **兩者都要後端**：App 拿到的是一次性的 `code`，要用 AppSecret 換成使用者資料——**AppSecret 絕不能放在 App 裡**。Supabase 沒有內建微信／QQ 的登入方式，要寫一個 Supabase Edge Function 換 code、建立或對應使用者，再發 Supabase 的登入憑證。
- 中國大陸的帳號註冊、審核需要她本人（或公司）的身分資料，這部分只有她能做。

## App 內的 Google 登入

網站的 Google 登入目前是關著的（`yowen-auth-config.js` 的 `googleOAuthEnabled: false`）。要在 App 裡打開，因為 Google 不允許在 App 內嵌的瀏覽器（WebView）登入（會出現 `403 disallowed_useragent`），要改成：
1. `npm i @capacitor/browser` → `npx cap sync`。
2. 她到 **Supabase 後台 → Authentication → URL Configuration → Redirect URLs**，加上 `io.github.watermelon0307.warmth://auth/callback`。（`capacitor://localhost`、`https://localhost` 已經在白名單裡，那是給 App 內 email 登入用的。）
3. App 版的 `loginGoogle`：`signInWithOAuth({ provider: 'google', options: { redirectTo: 'io.github.watermelon0307.warmth://auth/callback', skipBrowserRedirect: true } })` → 用 `Browser.open({ url })` 開系統瀏覽器 → `App.addListener('appUrlOpen')` 接住回跳網址裡的 `code` → `exchangeCodeForSession(code)` → `Browser.close()`。網站版維持原樣，用 `YWNative.native` 判斷。
4. 自訂網址 `io.github.watermelon0307.warmth://` 已經在 Android（`AndroidManifest.xml` 的 intent-filter）與 iOS（`Info.plist` 的 `CFBundleURLTypes`）註冊好了。

## 區網裡的模型（例如家裡的 Ollama）

先講結論：**App 版連 `http://192.168.x.x` 這種區網模型，目前多半連不上**，跟網站版（GitHub Pages 是 https）原本的限制一樣。原因有三層：
1. **混合內容**：App 的頁面在 `https://localhost`（Android）／`capacitor://localhost`（iOS），從 https 頁面連 `http://` 會被 WebView 擋下（`capacitor.config.json` 的 `allowMixedContent` 是 `false`，刻意不打開）。
2. **明文流量**：Android 9 起預設不允許 App 用 `http://` 連線；iOS 的 ATS 也一樣。
3. **區網權限**：Android target 37 起要 `ACCESS_LOCAL_NETWORK` 執行期權限（manifest 已經宣告，**還沒做執行期詢問**）；iOS 第一次連區網時系統會自己問（`Info.plist` 已加上說明文字 `NSLocalNetworkUsageDescription`）。

要用區網模型，比較乾淨的做法是讓區網那台機器提供 **https**（例如反向代理加憑證），再補第 3 點的權限詢問；或之後另做一個原生的網路代理外掛（由原生端發請求，不經過 WebView 的混合內容限制），兩者都還沒做。
