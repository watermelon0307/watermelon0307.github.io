# 編譯餘溫 App

## 一、在 GitHub 上自動編（建議，不用裝任何東西）

工作流程：`.github/workflows/app-build.yml`（名稱「餘溫 App 編譯」）。

**什麼時候會跑**
- 任何分支推到 GitHub 的提交，改到 `native/`、這個工作流程本身、或 App 專屬的網站檔案（`yw-native-runtime.js`、`yw-screen.js`、`yw-screen.css`、`os/screen-chat.js`、所有 `yw-device*.js`（核心與 android／ios／iphone／web 轉接檔，App 裡都會用到）、`os/Device.html`、`os/device-page.js`、`tools/device-test/`）。
- **網站其他檔案（`index.html`、`os/` 等）改了不會自動跑**：另一個帳號在 `main` 上常改網站，不要每次都觸發 App 編譯、也不要在原生端還沒編綠之前讓 `main` 一直收到失敗通知。要用最新的網站重新包一次 App，就手動跑。
- 手動：GitHub 倉庫 → **Actions** → 左邊選「餘溫 App 編譯」→ 右邊 **Run workflow**（工作流程檔要先進預設分支 `main` 才會出現這顆鈕）。
- 推 tag 不會跑。同一個分支連續推好幾次，只會留最後一次在跑（前面的自動取消）。

**會做什麼**
| 工作 | 機器 | 結果 |
|---|---|---|
| Android（release APK） | `ubuntu-24.04` | 先跑「這台手機」轉接檔的測試（Node）與原生的 JUnit，檢查倉庫裡的 `gradle-wrapper.jar` 是官方原檔，編出 `warmth-<編號>.apk`（release、不可偵錯、R8 縮減），確認 targetSdk 是 37、不是可偵錯版、沒有要「看全部套件」「精確鬧鐘」權限，放在這次執行的 **Artifacts**，保留 30 天 |
| iOS（不簽章） | `xcode-27`（macOS＋Xcode 27） | 先跑 WarmthCore 的 Swift 單元測試；檢查編得過、三個擴充（螢幕廣播、分享、小工具）、捷徑動作與四份隱私清單有包進去；再封存一份不簽章的 `warmth-ios-unsigned.ipa`（擴充各自 ad-hoc 簽上 App Group 權限），給 SideStore／AltStore 用她的 Apple ID 重簽安裝（見 [ios.md](ios.md)） |
| 發布 Android／iPhone 新版 | `ubuntu-24.04` | **只有 `main`**：上面編成功的 APK、.ipa 各發一個新的「預先發行版」`android-b<編號>`、`ios-b<編號>`（倉庫開了「不可變發行版」，發出去的版本不能換檔，所以不能再覆蓋 `android-latest`／`ios-latest`；只留最近 5 版）。網站的 `/android/`、`/ios/` 安裝頁用 GitHub API 找最新那一版連過去，手機瀏覽器點了就下載，不用登入 GitHub。Android 的版本說明會寫這一版是「固定簽章」還是「臨時簽章」，`/android/` 頁照它說更新要不要先備份、移除舊版。只有這兩個工作有寫入權限（`contents: write`） |

> 原本 `wt-app` 那條線另外有 `android.yml`、`ios.yml`：測試、權限檢查、.ipa、預先發行版這些步驟都併進 `app-build.yml`，那兩個檔拿掉了，不會兩套同時跑。
> 沒有併進來的：用 Actions 快取保存 debug 金鑰（快取任何能跑 workflow 的人都拿得到，固定簽章請用下面的 Secrets）、TestFlight 上傳工作（等她有付費帳號再照檔尾的註解接）。

公開倉庫用 GitHub 提供的標準機器不收費。

**看結果**：Actions → 點那一次執行 → 綠色勾＝成功。APK 與 .ipa 在頁面最下面 Artifacts 區（要登入 GitHub 才能下載）；`main` 上的版本也會出現在倉庫的 Releases（`android-b<編號>`、`ios-b<編號>`）。裝法見 [android.md](android.md)、[ios.md](ios.md)。

> 注意：倉庫是公開的，Artifacts 任何登入 GitHub 的人都下載得到。APK 裡沒有任何金鑰（網站本來就公開），這點跟網站一致。

### 手機安裝包的離線資源

Android Gradle Plugin 在合併 assets 時會移除最後一個 `.gz` 副檔名並解壓一次。這會改變 Live2D 模型和本機文字辨識語言檔的路徑。`capacitor:copy:after` 在 Android 建置副本多包一層 gzip，合併後就保有原本的檔名與位元組。網站、`native/www` 與 iOS 副本都沿用原內容。更新 Android 工具鏈後請用實際產物重新確認。

手機副本建立前，先檢查身分、鎖定、雲端存檔和離線程式是否在複製清單內。檢查成品時，`verify_assets.py` 讀取 `index.html` 的本機腳本和連結，比對首頁與 `sw.js` 的版本，確認帳號初始化、憑證庫和同步腳本的順序。接著對照本次提交的網站來源，防止手機副本與安裝包一起漏掉同一個檔案，或一起使用舊版。這項檢查只讀取本機檔案，不會請求外部網址。

首頁之外，`native/scripts/offline-assets.json` 列出工作空間、裝置、捷徑與天氣瓶需要的本機檔案。複製前和成品驗收都會檢查這份清單。打包時還會將網站副本內的 HTML、JavaScript、CSS 與 WebAssembly 逐一與原始檔比對。即使舊檔長度剛好相同，或副本和安裝包一起缺了清單內的某一檔，也會停止發布。商店版的啟動旗標沿用原有例外。文字辨識的四份程式由 `native/node_modules` 產生，與安裝包逐位元組核對，不要求出現在網站來源。

預先發行版在上傳 APK 和 IPA 之前，逐一比對 `native/www` 內的檔名、大小和 SHA-256，並讀取完整壓縮檔檢查校驗碼。缺檔、重名、外層未移除或混入桌面專用的執行檔時會停止。手機包仍保留桌面部署說明、下載用 ZIP 和授權聲明，桌面端需要的個別程式由部署包從網站取得。

在儲存庫根目錄執行 `node --test native/scripts/android-assets.test.mjs` 與 `python3 native/scripts/test_verify_assets.py` 可重跑模擬測試。使用同一次編譯的網站原始碼與 `native/www`，執行 `python3 native/scripts/verify_assets.py <安裝包路徑>` 可檢查 APK、AAB 或 IPA。這項檢查只比對內含的網頁資源，裝置相容性、系統簽章與啟動仍須分別驗證。

### 發布中斷時

兩個平台都在 `main` 的發布工作執行 `native/scripts/publish-preview.mjs`。建立草稿、上傳、公開後會重新讀取 GitHub 狀態。如果 GitHub 已寫入卻回傳 500 或斷線，確認結果後就能接續。讀取失敗只做有限次重試，同一次發布遇到不確定的寫入結果，會停下並保留草稿。

- 重新執行失敗的發布工作時，沿用該次的建置編號與原始 Artifacts。只有同一提交、名稱、說明和發布帳號都相符的唯一草稿才能接續。空草稿補上傳，已有附件時核對檔名、上傳狀態、大小和 SHA-256。若該版已公開，僅核對結果及標籤。
- 若出現 403、同名不同提交、額外附件、未完成的上傳或無法確認雜湊，請先檢查該次 Actions 紀錄與 Releases。程式不會覆蓋原檔。重新編譯可能改變簽章及檔案內容，此時應使用新的建置編號。
- 保留最近五個自動公開的預先發行版。清理時不計入草稿，也會保留本次與較新的建置。

可在儲存庫根目錄執行 `node --test native/scripts/publish-preview.test.mjs`。測試用本機的臨時檔案及回送位址，不需要 GitHub 憑證。

### Android 固定簽章（建議設定一次）

不設定也編得出來，但每次 GitHub 都用那台雲端機器一次性的金鑰簽章，**新版 APK 不能直接覆蓋舊版**，要先移除舊版（會清掉 App 裡的資料）。設定一把固定金鑰之後，新版就能直接覆蓋。
給你裝的一律是 release 版（不可偵錯）：可偵錯的 App，拿到 USB 偵錯權限的人就能讀出 App 資料（包括你在本機存的 AI 金鑰），所以固定金鑰只拿來簽 release。

1. 在你自己的電腦產生一把金鑰（有裝 Java 就有 `keytool`；Android Studio 也附）：
   ```
   keytool -genkeypair -v -keystore warmth.keystore -alias warmth -keyalg RSA -keysize 4096 -validity 10000
   ```
   照提示設定密碼、填名字（隨意）。**這個檔案和密碼要自己備份好，弄丟就再也不能更新同一個 App。**
2. 把檔案轉成一行文字：
   - macOS／Linux：`base64 -i warmth.keystore | tr -d '\n'`（Linux 用 `base64 -w0 warmth.keystore`）
   - Windows PowerShell：`[Convert]::ToBase64String([IO.File]::ReadAllBytes("warmth.keystore"))`
3. GitHub 倉庫 → **Settings → Secrets and variables → Actions → New repository secret**，新增四個：
   | 名稱 | 內容 |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | 第 2 步那一長串 |
   | `ANDROID_KEYSTORE_PASSWORD` | keystore 的密碼 |
   | `ANDROID_KEY_ALIAS` | `warmth`（第 1 步 `-alias` 後面那個） |
   | `ANDROID_KEY_PASSWORD` | 金鑰的密碼（沒另外設就跟 keystore 密碼一樣） |
4. 之後的編譯會自動用這把金鑰（執行紀錄會寫「使用 Secrets 裡的固定簽章」，並印出憑證的 SHA-256 指紋——那是公開資訊，每次都一樣就代表用的是同一把）。第一次換成固定簽章時，手機上的舊版還是要先移除一次。

金鑰只放在 GitHub Secrets 和你自己的電腦；**不要**放進倉庫，也不要貼到聊天裡（`native/.gitignore` 已經擋掉 `*.keystore`、`*.jks`、`*.p12`、`*.p8`）。

## 二、在自己的電腦上編

需要：
- Node.js 24 以上（Capacitor 9 的要求）
- Android：Android Studio 2026.1.4 以上（內含 JDK 21 與 Android SDK 37）
- iOS：Mac＋Xcode 27 以上

```bash
cd native
npm ci                 # 安裝 Capacitor（第一次或升級後）
npm run sync           # 把網站複製到 native/www，再同步到 android/ 與 ios/
npx cap open android   # 用 Android Studio 打開，按 Run 裝到手機
npx cap open ios       # 用 Xcode 打開（只有 Mac）
```

只想在終端機編 Android：
```bash
cd native/android && ./gradlew assembleRelease
# APK 在 native/android/app/build/outputs/apk/release/app-release.apk
# 沒帶固定金鑰（-PwarmthKeystore=… 等）時，用這台電腦的 debug 金鑰簽；開發時要偵錯才用 assembleDebug
```

網站改了之後，重新 `npm run sync` 再編一次，App 裡才會是新版。

### 網站複製進 App 的規則（`native/scripts/copy-web.mjs`）

用「排除清單」而不是「白名單」：網站很多畫面是執行時才去載的檔案，白名單漏一個就壞一個畫面。只排除確定不是網站執行時會用到的東西：
- `preview/`（網站的逐位元組鏡像）、`native/`（App 自己）、`docs/`、`tools/`（建模與測試腳本）、`supabase/`（雲端函式原始碼）、`music-server/`（伺服器）
- `.github/`、`.git/`、`.claude/`、`node_modules/`
- 根目錄的 `HANDOVER.md`、`ROADMAP.md`、`README.md`、`render.yaml`
- 任何位置的 `*.py`、`*.sh`、`Dockerfile`、`Caddyfile`、`README.md`、`report.json`（Blender 建模報告）
- 保留 `THIRD_PARTY_NOTICES.md` 與字型授權——第三方授權要跟著 App 走

只複製 git 有在追蹤的檔案（本機測試留下的暫存檔不會被包進去）。少了網站必要的檔案會直接失敗，不會做出打不開的 App。目前約 850 個檔、111 MB（大部分是 `os/` 的 3D 模型與配樂）。

另外放進 App、**不在倉庫也不在網站上**的：`vendor/tesseract/`（約 12 MB）——螢幕感知在裝置上辨識文字用的 tesseract.js 主程式、worker、只要 LSTM 的 wasm 核心、繁中與英文的辨識資料，從 `native/node_modules` 複製（版本鎖在 `package-lock.json`，所以要先 `npm ci`）。網站版從 jsDelivr 載；App 版一律用這份，App 的 WebView 不從網路載任何會碰到螢幕畫面的程式碼。

### 圖示與啟動畫面

`python3 native/scripts/make-assets.py`（需要 Pillow）會用 `icons/icon-512.png`（愛心星球）產生：
- Android 啟動器圖示（含 Android 8 起的自適應圖示）、啟動畫面（深夜藍底＋圖示）
- iOS 1024×1024 圖示（去掉透明，App Store 規定）、啟動畫面

已經產生好並提交了；換品牌圖示時再跑一次。

### 重新產生 iOS 專案時

平常不用。只有刪掉 `native/ios` 重新 `npx cap add ios` 之後，要跑：
```bash
gem install xcodeproj
ruby native/scripts/ios-add-screen-sense.rb
```
它會把螢幕感知的檔案、廣播擴充 target、App Group、兩份隱私清單（`PrivacyInfo.xcprivacy`）、共用 scheme 接回 Xcode 專案（可以重複跑）。Linux 也能跑。
接著跑 `ruby native/scripts/ios-add-device.rb`：把「這台手機」的外掛、捷徑動作、分享擴充（`.share`）、小工具（`.widget`）與它們的隱私清單接回去（一樣可以重複跑）。

## 測試（不用手機）

```bash
node tools/device-test/run.js                     # 「這台手機」的核心與四個轉接檔（假的 Capacitor、假的螢幕感知）
cd native/android && ./gradlew testDebugUnitTest   # Android 原生的純邏輯（device/core）：通知暫存、使用時間、提醒
swiftc -o /tmp/core native/ios/App/Shared/WarmthCore.swift native/ios/Tests/CoreTests/main.swift && /tmp/core   # 要 Swift（Mac）
```
GitHub Actions 每次都會跑這三個。

## 三、開發機上編 Android（2026-12-06 起可以）

以前開發機的網路代理擋 `dl.google.com`，沒辦法裝 Android SDK。12/06 再試已經通了：用 cmdline-tools 裝 `platforms;android-37.0`、`build-tools;37.0.0`、`platform-tools` 到 `/opt/android-sdk`，`./gradlew bundleRelease assembleRelease` 成功（AAB 與 APK 各約 127 MB）。Maven Central 偶爾回 429（太多請求），重跑一次就好。

上架商店用的打包（AAB、TestFlight、不帶金鑰時產出未簽章版、商店版開關）見 [../store/README.md](../store/README.md)。
