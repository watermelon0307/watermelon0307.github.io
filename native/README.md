# 餘溫 App 版（Android／iPhone）

App 版是一個很薄的外殼：打開就載入線上的 <https://watermelon0307.github.io/>，所以網站每天的更新 App 不用重裝；
只有手機原生的功能（讀通知、截圖、一起看、分享選單、捷徑動作、本機通知…）是 App 自己帶的，透過 `WarmthDevice` 外掛交給網頁裡的 `window.YWDevice`。
連不上網路時顯示 `www/offline.html`。

## 怎麼拿到 App

- **Android**：手機瀏覽器打開 [android-latest](https://github.com/watermelon0307/watermelon0307.github.io/releases/tag/android-latest)，下載 `warmth-android.apk` 安裝（要允許瀏覽器「安裝未知應用程式」）。純鴻蒙（HarmonyOS NEXT）裝不了 APK，請用網頁版。
- **iPhone**：[ios-latest](https://github.com/watermelon0307/watermelon0307.github.io/releases/tag/ios-latest) 是未簽名的 `.ipa`，要用 SideStore、AltStore 或 Sideloadly 以自己的 Apple ID 簽名後安裝（免費帳號 7 天要重簽）；付費開發者帳號可以改用 TestFlight。
- App 版和網頁版的聊天、設定是分開存的；要搬過去，用「設定 → 備份到檔案」再到 App 裡「從備份還原」。

兩個下載點都由 GitHub Actions 建（`.github/workflows/android.yml`、`ios.yml`），只有 `native/` 有變動時才會重建。

## 給開發者

```bash
cd native
npm ci
npx cap add android   # 只有第一次；之後提交 native/android
npx cap add ios       # 只有第一次；之後提交 native/ios
npx cap sync          # 改了外掛或設定之後
```

- Capacitor 8.3.7（Android：minSdk 24、target 36、JDK 21；iOS：SPM，部署目標改 16.0）。
- `capacitor.config.json` 的 `server.url` 指向線上網站；`CapacitorHttp` 關著，網頁裡的 `fetch('/api/…')` 才會照舊被頁內後端接走。
- 共用介面、各平台要做的事與檔案分工：見 App 線的架構文件（APP-ARCH）與 `yw-device.js` 檔頭。
- 金鑰、密碼、簽章檔一律不進倉庫（`.gitignore` 已排除 `*.keystore`、`*.jks`、`*.p12`、`*.mobileprovision`）；Android 正式簽章放 GitHub Secrets。
