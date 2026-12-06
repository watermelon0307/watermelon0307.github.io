# 上架商店要注意的政策

> 實際上架的資料包（商店文字、表單答案、審核備註、待辦清單）在 [../store/](../store/README.md)。

自己裝（Android 側載 APK、iOS 用 Xcode 或 TestFlight 內部測試）不用經過商店審核。真的要上架 Google Play 或 App Store 之前，請先讀這頁，再上官方網站讀一次最新全文——**政策常改**，下面標了每一條的來源可信度。

## 共同的

- **隱私權政策網頁**：兩個商店都要求。要寫清楚收集什麼（聊天、語音、螢幕畫面…）、送去哪裡（她設定的 AI 服務商、Supabase 登入）、保存多久、怎麼刪除、怎麼撤回同意。
- **送給第三方 AI 要先揭露並取得同意**：餘溫的聊天、語音、螢幕畫面都會送到她自己設定的 AI 服務商。App Store 審核指南 5.1.2(i) 明寫：分享個人資料給第三方（包括第三方 AI）前要清楚揭露並取得明確同意。【官方】
- **年齡分級與親密內容**：餘溫的戀愛／親密內容維持 18+ 門檻，這點上架也不能降低。Apple 審核指南 1.1.4 禁止露骨的性內容、4.7 要求聊天機器人有依年齡限制的機制【官方】；上 App Store 的版本可能需要把親密內容再收斂，或完全關閉。Google Play 也要填內容分級問卷。
- **照實填「App 會碰到哪些資料」**：App Store Connect 的「App 隱私」、Google Play 的「資料安全」表單都要填——螢幕畫面與畫面上的文字、麥克風錄音、聊天內容、照片，會送到她自己設定的 AI 服務商；登入用 Supabase。餘溫自己沒有伺服器收這些資料，但商店的定義看的是「有沒有送出裝置」，上架前要逐項對照官方說明再填。

## Google Play

- **開發者帳號**：她本人的 Google Play Console 帳號（一次性註冊費，金額以官網為準），新的個人帳號上架前還有封閉測試的人數與天數要求【未查證：play.google.com 這次連不上】。
- **無障礙 API（讀別的 App 文字）**：【官方摘錄】
  - 不是協助身心障礙的工具就不能宣告 `isAccessibilityTool=true`（餘溫照實是 false）。
  - 要在商店頁說明用途、在 App 內做「顯著揭露」並取得同意（不能只寫在隱私權政策）、在 Play Console 填無障礙聲明並附上示範影片。
  - **2025-10 起，用無障礙 API 讓 App 自己發起、規劃、執行動作是禁止的**——「讓 TA 操作手機」這類功能不能靠它做。
  - 違規可能下架、甚至停用開發者帳號。審核風險高，建議 Play 版先**拿掉** `ScreenTextService`，只留 MediaProjection 螢幕分享。
- **前景服務類型**：用了 `mediaProjection` 類型的前景服務，Play Console 要填前景服務聲明（用途說明＋影片）【推論：依 Android 14 起的前景服務規定】。
- **「這台手機」的權限**（[device.md](device.md)）：通知監聽（`NotificationListenerService`，Play 要求是 App 的核心功能並在 App 內顯著揭露）、
  使用情況存取權（`PACKAGE_USAGE_STATS`，Play 有「所有檔案／使用情況存取」類的權限聲明）、懸浮泡泡（`SYSTEM_ALERT_WINDOW`）、
  要求忽略電池最佳化（`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`，Play 只允許特定用途）。自己裝的 APK 不受影響；要上 Play 前逐項對照官方政策，
  不符合的那幾項 Play 版先拿掉【推論：這次沒有讀到 Play 政策全文】。
- **WARMTH Remote（[remote.md](remote.md)）新增的權限**：`VIBRATE`、`com.android.alarm.permission.SET_ALARM`（都是一般權限，安裝時就有）。
  手電筒（`CameraManager.setTorchMode`）、媒體音量、媒體按鍵、行事曆新增畫面、地圖、訊息草稿都走公開 API 或 Intent，不用額外權限、沒有用無障礙服務，
  也沒有 `QUERY_ALL_PACKAGES`。媒體按鍵會送到正在播音樂的那個 App（包括別的 App），商店頁要照實說明【推論：沒有讀到針對媒體按鍵的 Play 條文】。
  **替她在別的 App 裡點按的第二階段（[gui-agent-phase2.md](gui-agent-phase2.md)）沒有做**；做了就不能上 Play。
- **資料安全表單**：螢幕畫面、語音、聊天內容都要照實填。
- **自己裝的 APK 不受 Play 政策管**，但 Google 2027 年起的「開發者驗證」會影響側載（見 [android.md](android.md)）。

## App Store

- **錄製螢幕要明確同意、要有清楚的提示**：審核指南 2.5.14【官方】。餘溫：第一次說明頁＋她自己按「開始廣播」＋iOS 的錄影標示＋餘溫畫面上一直有的「TA 正在看」。
- **只能用公開 API、不能讀寫自己範圍以外的資料**：2.5.1、2.5.2【官方】。所以 iOS 版不做（也做不到）讀別的 App 的文字。
- **不能只是包裝網站**：4.2 最低功能【官方】。餘溫有原生的螢幕廣播擴充、Vision 文字辨識，比單純包網站多；但審核看的是整體體驗，不保證通過。
- **不能下載會改變功能的程式**：2.5.2【官方】。網站檔案是打包在 App 裡的（沒有用 `server.url` 連到 GitHub Pages），所以網站更新要重新送審。
- **TestFlight**：內部測試（最多 100 人）不用審核；外部測試（最多 10,000 人）第一個版本要先過審核【官方】。
- **SideStore／AltStore 不是商店**：用她自己的 Apple ID 重簽、只裝在她自己的裝置，不經過審核；Apple 的免費開發帳號規則（7 天、App 數量）照樣適用，見 [ios.md](ios.md)。
- **WARMTH Remote 在 iOS 用到的**：行事曆只寫入（`NSCalendarsWriteOnlyAccessUsageDescription`，iOS 16 用 `NSCalendarsUsageDescription`）、閃光燈（`AVCaptureDevice`）、
  本機通知、`UIApplication.open`（https、地圖、簡訊／郵件草稿、`shortcuts://`）。都是公開 API；上架時「App 隱私」要把行事曆列進去【推論】。
  系統音量、「時鐘」的鬧鐘、別的 App 的音樂、在別的 App 裡點按：iOS 不開放，餘溫沒有做，改成教她用「捷徑」。
- 匯出合規：`Info.plist` 已經設定 `ITSAppUsesNonExemptEncryption = false`（只用系統的 HTTPS），上傳時不用每次回答加密問題。
- **隱私清單（PrivacyInfo.xcprivacy）**：用到「要說明原因的 API」就必須附，否則上傳會被拒（ITMS-91053）。主 App 與三個擴充（廣播、分享、小工具）各附一份：主 App 與廣播擴充用 `UserDefaults(suiteName:)` 跟 App Group 交換資料（原因 `1C8F.1`）；共用的 `Shared/WarmthCore.swift` 清理收件匣時看 App Group 裡檔案的修改時間（檔案時間，原因 `C617.1`），編進它的主 App 與三個擴充都申報；Capacitor 框架自己的部分由它附的清單說明。清單裡「收集的資料類型」目前留空（餘溫不把資料送到開發者的伺服器），上架前要依 Apple 的定義重新確認。【官方規定；清單內容是推論，還沒實際上傳過】

## 來源

- Apple App Store 審核指南（2026-10-16 版）：https://developer.apple.com/app-store/review/guidelines/
- Google Play 無障礙 API 政策：https://support.google.com/googleplay/android-developer/answer/10964491 （這次只讀到搜尋摘錄）
- Android 開發者驗證：https://developer.android.com/developer-verification
- 完整查證紀錄：協作時的研究報告（不在倉庫裡）
