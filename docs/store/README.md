# 上架商店：資料包總覽

| 檔案 | 內容 |
|---|---|
| [testflight.md](testflight.md) | **第一步**。Apple 團隊簽署、內部測試上傳、真機驗收 |
| [使用者待辦.md](使用者待辦.md) | 其他商店管道及日後公開上架的準備工作 |
| [listing.md](listing.md) | 商店名稱、副標、簡短／完整說明（繁中、簡中、英文）、關鍵字、截圖文字 |
| [privacy-labels.md](privacy-labels.md) | Google Play「資料安全」、內容分級；Apple「App 隱私」、年齡分級——逐題建議答案 |
| [review-notes.md](review-notes.md) | 審核會卡的地方：已有的、這次補的、還缺的；給審核員的英文備註 |
| `legal/privacy.html`、`legal/terms.html` | 隱私權政策與使用條款（網站上：`https://watermelon0307.github.io/legal/…`） |

## 打包

- **商店版**（Google Play AAB、App Store TestFlight）：`.github/workflows/store-release.yml`（「商店上架打包」，手動 Run workflow）。
  商店版用 `WARMTH_STORE_BUILD=1` 複製網站：App 內不開放實體金錢付款、露骨描寫關閉。網站版與自己裝的 APK 不受影響。
- **自己裝的版本**：`.github/workflows/app-build.yml`（原本的，見 [../app/build.md](../app/build.md)）。
- 本機打包（Linux 也可以，2026-12-06 實測成功）：
  ```bash
  # 需要 JDK 21、Android SDK（platforms;android-37.0、build-tools;37.0.0）、Node 24
  cd native && npm ci
  WARMTH_STORE_BUILD=1 node scripts/copy-web.mjs && npx cap sync android
  cd android && ./gradlew bundleRelease assembleRelease -PwarmthUnsigned=true -PwarmthVersionCode=1 -PwarmthVersionName=1.0.0
  # 有上傳金鑰時改帶 -PwarmthKeystore=… -PwarmthKeystorePassword=… -PwarmthKeyAlias=… -PwarmthKeyPassword=…
  ```
  `-PwarmthUnsigned=true` 產出未簽章的檔（不會偷偷用 debug 金鑰簽；Play 不收 debug 簽章）。

## 目前的版本設定

- 套件名稱／Bundle ID：`io.github.watermelon0307.warmth`（上架後**永遠不能改**）
- Android：minSdk 26（Android 8）、targetSdk／compileSdk 37（符合 Google Play 2026 年「新 App 要 target 最新版前一年內」的要求）、versionCode 由工作流程帶（商店版＝執行編號×10000）
- iOS：最低 iOS 16、iPhone＋iPad、版本號由工作流程帶
- App 名稱：餘溫；圖示：愛心星球（`icons/icon-512.png`，iOS 1024 已去透明）

## 截圖與圖片怎麼重新產生

截圖是用 Playwright 開本機網站各畫面拍的（裡面只有內建的虛構角色與示範資料，沒有真實個資）。尺寸：Google Play 手機 1080×1920、iPhone 6.7 吋 1290×2796、6.5 吋 1242×2688、iPad 13 吋 2064×2752。主題圖 1024×500 是一頁 HTML 截圖。腳本放在協作的暫存資料夾，沒有進倉庫；要換畫面請工程重新拍。
