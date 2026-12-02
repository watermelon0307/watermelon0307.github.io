# 編譯餘溫 App

## 一、在 GitHub 上自動編（建議，不用裝任何東西）

工作流程：`.github/workflows/app-build.yml`（名稱「餘溫 App 編譯」）。

**什麼時候會跑**
- 推到 GitHub 的提交改到 `native/`、網站檔案（`index.html`、根目錄的 `*.js`／`*.css`、`os/`、`assets/`、`icons/` 等）或這個工作流程本身。
- 或手動：GitHub 倉庫 → **Actions** → 左邊選「餘溫 App 編譯」→ 右邊 **Run workflow**。
- 同一個分支連續推好幾次，只會留最後一次在跑（前面的自動取消）。

**會做什麼**
| 工作 | 機器 | 結果 |
|---|---|---|
| Android（debug APK） | `ubuntu-24.04` | 編出 `warmth-<編號>-debug.apk`，放在這次執行的 **Artifacts**，保留 30 天 |
| iOS（不簽章，確認編得過） | `xcode-27`（macOS＋Xcode 27） | 只檢查編得過、廣播擴充有包進去；**沒有可安裝的檔案** |

公開倉庫用 GitHub 提供的標準機器不收費。

**看結果**：Actions → 點那一次執行 → 綠色勾＝成功。Android 的 APK 在頁面最下面 Artifacts 區（要登入 GitHub 才能下載）。裝法見 [android.md](android.md)。

> 注意：倉庫是公開的，Artifacts 任何登入 GitHub 的人都下載得到。APK 裡沒有任何金鑰（網站本來就公開），這點跟網站一致。

### Android 固定簽章（建議設定一次）

不設定也編得出來，但每次 GitHub 都用一把新的、一次性的 debug 金鑰簽章，**新版 APK 不能直接覆蓋舊版**，要先移除舊版（會清掉 App 裡的資料）。設定一把固定金鑰之後，新版就能直接覆蓋。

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
4. 之後的編譯會自動用這把金鑰（執行紀錄會寫「使用 Secrets 裡的固定簽章」）。第一次換成固定簽章時，手機上的舊版還是要先移除一次。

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
cd native/android && ./gradlew assembleDebug
# APK 在 native/android/app/build/outputs/apk/debug/app-debug.apk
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
它會把螢幕感知的檔案、廣播擴充 target、App Group、共用 scheme 接回 Xcode 專案（可以重複跑）。Linux 也能跑。

## 三、為什麼這次沒有在開發機上編 Android

開發用的機器有 Java 21 與 Gradle，但 Android SDK 與 Google 的 Maven 倉庫都在 `dl.google.com`，這台機器的網路代理拒絕連線（`CONNECT tunnel failed, response 403`；`maven.google.com` 也會轉到同一個網域）。沒有 Android SDK 和 AGP 就不能編，所以第一次編譯交給 GitHub Actions。`npx cap add`、`npx cap sync`、`npx cap doctor` 在開發機上都跑過（doctor：「Android looking great」，Xcode 未安裝）。
