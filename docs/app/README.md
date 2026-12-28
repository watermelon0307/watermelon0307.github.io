# 餘溫 App（Android／iPhone／iPad）

這個資料夾說明「把餘溫做成 App」的專案：怎麼編、怎麼裝、螢幕感知能做到什麼、上架要注意什麼。
網站（GitHub Pages）照舊用倉庫根目錄，App 專案在 `native/`，兩邊互不影響。

> 2026-12-02 的狀態
> - App 專案骨架完成：Capacitor 9，`native/android`、`native/ios` 都產生好、提交了原始碼。
> - Android：在 GitHub Actions 編 release APK（不可偵錯），給你下載安裝。**這台開發用的機器編不了 Android**（下載 Android SDK 的網域被擋），所以第一次能不能編過，要看 GitHub Actions 的結果。
> - iOS：GitHub Actions 確認編得過，並封存一份不簽章的 .ipa（給 SideStore／AltStore 用你的 Apple ID 重簽）。要裝到 iPad／iPhone 需要你的 Apple 帳號，見 [ios.md](ios.md)。
> - Android 的 APK、iOS 的 .ipa：`main` 上編好的每次發一個新的 Releases 版本（`android-b<編號>`／`ios-b<編號>`；倉庫開了不可變發行版，舊版不能換檔），網站的 `/android/`、`/ios/` 安裝頁自動找最新那個連過去。
> - 螢幕感知：網頁版（選截圖／電腦分享視窗）實際測過；Android、iOS 的原生部分寫好了，**還沒在真機上跑過**。
> - 評審後修正（同日）：畫面上的字不再被當成你說的話、卡號／驗證碼在畫面上塗黑、Android 排除名單不會被鍵盤或子母畫面騙過、iOS 說明與「陪我做事」照實、iOS 隱私清單、App 改給 release 版。細節見 [screen-sense.md](screen-sense.md)。
> - 整合（同日）：另一條線（`wt-app`）做的「這台手機」併進來——原生外掛 `WarmthDevice`（Android：開 App、看通知與回覆、使用時間與放下手機提醒、懸浮泡泡、分享進來；iOS：分享擴充、「捷徑」動作、小工具、本機通知）、
>   網頁版的推播、捷徑與收件匣、加入主畫面的圖示與啟動畫面、`/android/` 與 `/ios/` 安裝頁。截圖、一起看一律用螢幕感知。見 [device.md](device.md)、[web-app.md](web-app.md)。
>   這些原生部分一樣**還沒在真機上跑過**，Java 用 javac、Swift 只做了語法檢查。

## 文件

| 文件 | 內容 |
|---|---|
| [warmth-agent.md](warmth-agent.md) | 在聊天設定管理智能代理與餘溫 Link 的授權、私聊指令、任務、巡檢及智能輸入 |
| [remote.md](remote.md) | WARMTH Remote：TA 真的操作這台裝置（工具清單、每個平台做得到什麼、iPhone 用捷徑做） |
| [gui-agent-phase2.md](gui-agent-phase2.md) | 還沒做的第二階段（只有 Android 才有意義）：替她在別的 App 裡點按 |
| [build.md](build.md) | 在電腦上編譯、GitHub Actions 怎麼跑、固定簽章 |
| [android.md](android.md) | 從 GitHub Actions 下載 APK、裝到 Android 手機、更新 |
| [ios.md](ios.md) | iPad／iPhone 怎麼裝：要什麼帳號、多少錢、有沒有 Mac 的做法 |
| [screen-sense.md](screen-sense.md) | 螢幕感知：Android 與 iPad 各自能做到什麼、隱私設計、限制 |
| [device.md](device.md) | 「這台手機」：開 App、通知、使用時間、放下手機、懸浮泡泡、分享進來、捷徑動作、小工具、本機通知（原生外掛 WarmthDevice） |
| [web-app.md](web-app.md) | 網頁版當 App 用：加入主畫面、推播（Supabase push）、捷徑與收件匣（Supabase inbox） |
| [native-exits.md](native-exits.md) | 之後要接的原生功能：本機通知、鎖機與使用時間、鈴聲、微信／QQ 登入、App 內 Google 登入 |
| [store-policy.md](store-policy.md) | 上架 Google Play／App Store 要注意的政策 |

## 基本資料（已決定）

| 項目 | 值 | 為什麼 |
|---|---|---|
| App 名稱 | 餘溫 | 跟網站的 `short_name` 一樣 |
| Bundle ID／Application ID | `io.github.watermelon0307.warmth` | 用你擁有的網域 `watermelon0307.github.io` 反過來寫，保證不會跟別人撞；上架後就不能改 |
| 廣播擴充（iOS） | `io.github.watermelon0307.warmth.broadcast` | iOS 規定擴充的 ID 要以主 App 開頭 |
| 分享擴充、小工具（iOS） | `….warmth.share`、`….warmth.widget` | 同上 |
| App Group（iOS） | `group.io.github.watermelon0307.warmth` | 主 App 跟三個擴充交換畫面、分享進來的東西、小工具資料 |
| 自訂網址 | `io.github.watermelon0307.warmth://` | 點通知、泡泡、小工具、捷徑回到餘溫；之後 App 內 Google 登入的回跳（Android、iOS 都已註冊） |
| Capacitor | 9.0.0（2026-11-30 發佈） | 目前的正式版；需要 Node 24 以上 |
| Android | minSdk 26（Android 8）、target／compile 37 | Capacitor 9 的預設 |
| iOS | 16.0 以上、Xcode 27 以上 | Capacitor 9 的要求 |
| 方向 | 手機直向；iPad、Android 平板直橫都可以 | WARMTH OS 是直式手機的設計 |

## 專案結構

```
native/                         App 專案（Capacitor）
  package.json, package-lock.json   Capacitor 與官方外掛（app、filesystem、share、local-notifications）、App 裡用的 tesseract.js 的版本
  capacitor.config.json         App ID、名稱、狀態列與安全區域設定
  scripts/
    copy-web.mjs                把網站複製到 native/www（排除清單與理由寫在檔頭），再放進 App 專用的 vendor/tesseract/
    make-assets.py              用 icons/icon-512.png 產生 App 圖示與啟動畫面
    ios-add-screen-sense.rb     把螢幕感知接進 Xcode 專案（重新產生 iOS 專案後才要跑）
    ios-add-device.rb           把「這台手機」（外掛、捷徑動作、分享擴充、小工具）接進 Xcode 專案（跑完上一支再跑）
  android/                      Android Studio 專案
    app/src/main/java/io/github/watermelon0307/warmth/
      MainActivity.java         註冊本地外掛、手機鎖直向
      screen/                   螢幕感知（Kotlin）：外掛、擷取服務、無障礙讀字、共用狀態
      device/                   這台手機（Java）：WarmthDevice 外掛、通知監聽、使用時間與提醒、懸浮泡泡；core/ 是純邏輯（JUnit 在 app/src/test）
    app/src/main/res/           圖示、啟動畫面、中文字串、無障礙設定檔、備份排除規則（xml/data_extraction_rules.xml）
  ios/App/                      Xcode 專案
    App/                        主 App：WarmthBridgeViewController.swift（註冊外掛）、ScreenSensePlugin.swift、WarmthDevicePlugin.swift、WarmthIntents.swift（捷徑動作）、PrivacyInfo.xcprivacy
    WarmthBroadcast/            螢幕廣播上傳擴充（ReplayKit）、PrivacyInfo.xcprivacy
    WarmthShare/                分享擴充「給 TA 看」、PrivacyInfo.xcprivacy
    WarmthWidget/               小工具「TA 的最後一句」、PrivacyInfo.xcprivacy
    Shared/ScreenShare.swift    主 App 與螢幕廣播擴充共用的暫存區
    Shared/WarmthCore.swift、WarmthKit.swift   這台手機的共用規則（收件匣、提醒、連結）與縮圖、本機通知
  ios/Tests/CoreTests/          WarmthCore 的單元測試（swiftc 直接編）
  www/                          （不提交）每次編譯前由 copy-web.mjs 產生
yw-native-runtime.js            網站裡的原生橋接入口 window.YWNative（瀏覽器裡什麼都不做）
yw-screen.js / yw-screen.css    螢幕感知的 JS 與介面 window.YWScreen（要用時才載入）
os/screen-chat.js               聊天加號面板的「給 TA 看畫面」（截圖、一起看唯一的入口）
yw-device*.js                   「這台手機」window.YWDevice：核心＋網頁／iPhone 捷徑／Android／iOS 轉接檔
os/Device.html、os/Shortcuts.html   「這台手機」「捷徑與收件匣」
sw.js、manifest.webmanifest、offline.html、icons/   網頁版當 App 用（推播、圖示、啟動畫面）
android/、ios/                  網站上的安裝說明頁（給她用手機看）
supabase/functions/push、inbox、supabase/sql/      推播與收件匣的雲端函式
tools/device-test/              YWDevice 的測試（node tools/device-test/run.js）
.github/workflows/app-build.yml GitHub Actions：測試＋Android APK＋iOS 編譯檢查與 .ipa、main 上發布 android-b<編號>／ios-b<編號>
docs/app/                       這些說明
```

## App 跟網站的關係

- **網站檔案是打包進 App 的**（不是連到 GitHub Pages）。Capacitor 官方說 `server.url` 不適合正式版，App Store 也不收「只是包網站」的 App。所以網站更新後，要重新編 App 才會帶到新版：只改網站的話 GitHub Actions **不會自動編**（另一個帳號常改網站），要到 Actions 手動按「Run workflow」，見 [build.md](build.md)。
- App 裡的網址是 `https://localhost`（Android）、`capacitor://localhost`（iOS），跟 `watermelon0307.github.io` 是不同的網站：**App 裡的聊天、設定、登入跟網站是分開的兩份**。要搬資料，用「設定 → 備份到檔案／從備份還原」。
- 網站本身原本就打包了 `@capacitor/core`，在 App 裡備份與分享圖片會走原生的 Filesystem、Share，所以 App 專案裝了這兩個官方外掛。
