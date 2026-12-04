# 把餘溫裝到 iPad／iPhone

先講結論：**iPad、iPhone 不能像 Android 那樣下載一個檔案就裝。** 每一條路都要 Apple 的帳號，而且要嘛有 Mac、要嘛付年費。

| 你有… | 能怎麼裝 | 費用 | 麻煩的地方 |
|---|---|---|---|
| Mac＋免費 Apple ID | Mac 上的 Xcode 直接裝到用傳輸線接著的 iPad | 免費 | **每 7 天過期**要重裝；最多 3 台裝置 |
| Mac＋Apple Developer Program | Xcode 裝，或上傳 TestFlight | 每年 99 美元（以台幣計價） | 要學一點 Xcode |
| 沒有 Mac＋Apple Developer Program | 我們用 GitHub Actions 簽章、上傳 TestFlight，你用 TestFlight App 安裝 | 每年 99 美元 | **自動上傳還沒接上**（要等帳號與憑證）；帳號、憑證要你本人建立；第一次要一起試 |
| 沒有 Mac、不付費 | SideStore 或 AltStore 用你自己的免費 Apple ID 重簽我們編好的 .ipa | 免費 | **不是 Apple 官方的安裝管道**（用的是 Apple 給免費帳號的開發簽章）；第一次要一台 Windows 或 Mac 電腦；7 天要重簽；擴充最多留 1 個 |

在 iPad 上「網頁版加到主畫面」一直都可以用（推播、捷徑與收件匣網頁版就有，見 [web-app.md](web-app.md)）；App 版才有螢幕廣播、分享選單、小工具、「捷徑」裡的餘溫動作。
給她看的逐步說明（含截圖式的步驟）在網站的 <https://watermelon0307.github.io/ios/>，跟這份文件是同一套做法。

## 方案 0：沒有 Mac、不付費——SideStore／AltStore

- 下載：`/ios/` 頁的「下載 .ipa 安裝檔」，連到倉庫 Releases 最新的 `ios-b<編號>`（`main` 上每次 App 編譯成功就多一版，見 [build.md](build.md)）。這個檔**不能直接點開安裝**，要用 SideStore 或 AltStore 以你的 Apple ID 簽名後安裝。
- SideStore 第一次要用電腦（Windows 或 Mac）設定；之後在 iPhone 上自己每 7 天重簽。AltStore 要電腦開著 AltServer、在同一個 Wi‑Fi。
- 免費 Apple ID 同時最多 3 個側載的 App，**每個擴充也算一個**、SideStore 自己佔一個，所以是「餘溫＋1 個擴充」：
  分享「給 TA 看」、螢幕廣播（給 TA 看畫面）、小工具三選一。「捷徑」動作在主程式裡，不佔名額。重簽時要保留 App Group（預設就會）。
- 重簽工具會把 App Group 改成「原名＋她的團隊編號」並寫進 Info.plist 的 `ALTAppGroups`：主程式、螢幕廣播、分享、小工具都用 `Shared/WarmthCore.swift` 的 `WarmthGroup` 讀這個新名字（螢幕廣播的 `ScreenShare.appGroup` 也是），所以留哪一個擴充都對得上。
- 這些數字來自 SideStore／AltStore 的說明，這台開發機連不到官方 FAQ 實際查證；**還沒有實際用免費帳號裝過**。

## 方案 A：有 Mac，先用免費帳號試

1. Mac 安裝 Xcode 27 以上（App Store 免費）、Node.js 24 以上。
2. 下載這個倉庫，在終端機：
   ```bash
   cd native && npm ci && npm run sync && npx cap open ios
   ```
3. Xcode 左邊點 **App** 專案 → TARGETS 選 **App** → **Signing & Capabilities** → Team 選你的 Apple ID（Personal Team）。
   **WarmthBroadcast**、**WarmthShare**、**WarmthWidget** 這三個 target 也要選同一個 Team。四個 target 都有 **App Groups**（`group.io.github.watermelon0307.warmth`）；依 Apple 官方的功能對照表，免費帳號也可以用 App Groups，**但還沒有實際用免費帳號試過**擴充能不能跑。
   免費帳號同時最多 3 個 App（擴充也算）：不要的擴充到 **TARGETS → App → Build Phases → Embed Foundation Extensions** 裡選它按「－」。
   如果 Xcode 說 Bundle ID 被用掉了，四個 target 的 Bundle Identifier 一起改成你自己的（例如 `tw.你的名字.warmth` 與 `tw.你的名字.warmth.broadcast`／`.share`／`.widget`），App Group 也要跟著改（四個 target 都要），並同步改 `native/ios/App/Shared/WarmthCore.swift` 的 `WarmthIDs.defaultGroup`（螢幕廣播的 `ScreenShare.appGroup`、分享、小工具都從這裡讀）。
4. iPad 用傳輸線接上 Mac，Xcode 上方選你的 iPad，按 ▶︎。
5. 第一次在 iPad 上：**設定 → 一般 → VPN 與裝置管理** → 信任你的開發者帳號；iPadOS 16 以上還要開 **設定 → 隱私權與安全性 → 開發者模式**（會重新開機）。

免費帳號的 App **7 天後就打不開**，要再用 Xcode 裝一次（資料會留著）。

## 方案 B／C：加入 Apple Developer Program（每年 99 美元）

**只有你本人能做**（要你的 Apple ID、身分驗證和付款）：
1. 到 developer.apple.com/programs/enroll 用你的 Apple ID 加入（個人身分即可）。
2. 加入後到 **Certificates, Identifiers & Profiles**：
   - Identifiers：新增四個 App ID：`io.github.watermelon0307.warmth`、`….warmth.broadcast`、`….warmth.share`、`….warmth.widget`，都勾 **App Groups**。
   - 新增 App Group：`group.io.github.watermelon0307.warmth`，並在四個 App ID 裡選它。
3. 到 **App Store Connect → 我的 App → ＋新增 App**：平台 iOS、名稱「餘溫」（名稱被用掉就換一個，例如「餘溫 WARMTH」）、Bundle ID 選上面那個、SKU 隨意。
4. **TestFlight**：上傳後在 App Store Connect 的 TestFlight 分頁，把自己加為「內部測試人員」（內部最多 100 位，不用審核）。iPad 安裝 TestFlight App，用邀請安裝餘溫。外部測試人員（最多 10,000 位）的第一個版本要先過 Apple 審核。

### 有 Mac（方案 B）
Xcode → Product → **Archive** → Distribute App → App Store Connect → Upload。Signing 選 Automatically manage signing、Team 選你的付費 Team。

### 沒有 Mac（方案 C）：交給 GitHub Actions

工作流程 `.github/workflows/app-build.yml` 最下面已經寫好要接的步驟（**目前是註解，還沒接上**；網站 `/ios/` 的 TestFlight 分頁也是這樣寫）。主 App 與三個擴充（廣播、分享、小工具）各附一份隱私清單（`PrivacyInfo.xcprivacy`，沒有的話 App Store Connect 會拒收上傳；CI 會檢查四份都在）。你要準備、放進 GitHub Secrets（倉庫 → Settings → Secrets and variables → Actions）：

| Secret | 怎麼來 |
|---|---|
| `IOS_DIST_CERT_P12_BASE64`、`IOS_DIST_CERT_PASSWORD` | Apple Distribution 憑證匯出的 `.p12`（沒有 Mac 也能用 `openssl` 產生 CSR，我們可以一步一步帶你做） |
| `IOS_PROFILE_APP_BASE64`、`IOS_PROFILE_EXT_BASE64`、`IOS_PROFILE_SHARE_BASE64`、`IOS_PROFILE_WIDGET_BASE64` | 主 App、廣播擴充、分享擴充、小工具各一份「App Store」類型的描述檔 |
| `IOS_KEYCHAIN_PASSWORD` | 隨便一串密碼（CI 暫時用的） |
| `ASC_KEY_ID`、`ASC_ISSUER_ID`、`ASC_KEY_P8_BASE64` | App Store Connect → 使用者與存取權限 → 整合 → **App Store Connect API → Team 金鑰**（要 Admin 權限；`.p8` **只能下載一次**，個人金鑰不能管理描述檔） |

這些都是你帳號的鑰匙：**只放 GitHub Secrets，不要貼在聊天裡、不要放進倉庫**。準備好之後，我們把註解改成真的步驟，第一次一起看它跑。

## iPad／iPhone 版能做跟不能做的

- 螢幕感知：你從餘溫按「開始」→ 選「開始廣播」，TA 才看得到；**不能讀別的 App 裡的文字或介面**（iOS 沒有這種功能），TA 拿到的是畫面，字由 iPad 在裝置上辨識。詳見 [screen-sense.md](screen-sense.md)。
  - 按了開始卻沒跳出系統選單：按面板上的圓鈕（那是系統自己的廣播鈕），或打開**控制中心 → 長按「螢幕錄製」→ 選「餘溫」→ 開始廣播**。
  - **排除名單在 iPad／iPhone 上擋不了**（iOS 不會告訴 App 你在用哪個 App）：要看銀行、密碼之前，先停止廣播。
  - 廣播是 iOS 另外跑的程式，畫面會暫存在這台裝置（最多 3 張、不備份），停止就刪；廣播被系統強制結束時，餘溫偵測到或下次打開時刪。
- 餘溫在背景時 iOS 會把它暫停，所以「陪我做事」**不能定時看**。改成：你回到餘溫時，如果離上一眼已經超過你設定的時間，TA 看一眼你回來之前的畫面。
- 分享選單「給 TA 看」、「捷徑」裡的問 TA／把畫面給 TA 看／打開聊天／放下手機計時、桌面小工具、本機通知：見 [device.md](device.md)。
  讀別的 App 的通知、使用時間、浮在別的 App 上，iPhone 不讓任何 App 做。
- 登入、資料分開、Google 登入的情況跟 Android 一樣，見 [android.md](android.md) 第三節。
- 上架 App Store 的規定比 TestFlight 嚴格（尤其親密內容），見 [store-policy.md](store-policy.md)。
