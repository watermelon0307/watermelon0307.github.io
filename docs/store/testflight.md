# 餘溫 · 第一版 TestFlight 內部測試

目標是讓指定的 App Store Connect 團隊成員在 iPhone、iPad 安裝測試版。**只有在 App Store Connect 的 TestFlight 分頁看見相符版本、Apple 處理完成，並在真機完成安裝，才算這次內測發佈完成。** 本文件和 Xcode 專案不含簽章、上傳憑證或邀請連結。

## 有 Mac 時的最短路徑

1. 請有簽署與上傳權限的 Apple Developer 團隊成員，在 Mac 安裝正式版 Xcode 27 或更新相容版本，確認合約有效。免費的 Personal Team 無法發佈到 TestFlight。先在 Apple Developer 和 App Store Connect 完成下表設定。
2. 如果拿到 `Warmth-TestFlight.zip`，完整解壓縮並保留所有目錄，打開 `Warmth-TestFlight/ios/App/App.xcodeproj`。已內含商店版網頁、外掛和本機 Swift 套件。第一次開啟請連網，等 Xcode 解析 Swift Package Manager 依賴（包括鎖定在 2.0.1 的 ion-ios-filesystem）。只有從完整程式庫重建時才需要下面的 npm 步驟。
3. 選藍色的 App 專案，在 **四個 Targets** 的 Signing & Capabilities 各自選同一個 Team，開啟 Automatically manage signing，排除所有簽署錯誤。四個目標的 General → Version 和 Build 一致，例如首版 `1.0.0` 和 `1`。同一版再上傳時，Build 必須高於已用的編號。
4. Scheme 選 **App**，目的地選 **Any iOS Device (arm64)** 或等效的實體裝置選項，執行 **Product → Archive**。在 Organizer 選本次封存，按 **Distribute App → TestFlight Internal Only**。核對團隊、Bundle ID、版本及 Build，再確認上傳。若要嚴格限內部使用，找不到此選項時先檢查工具版本與帳號權限。
5. 到下方「確認安裝」查結果。**限內部測試的組建不能轉給外部測試者或提交正式 App Store 審核**。日後需要另建一般發佈用途的組建。

### 團隊的一次性設定

在 Certificates, Identifiers & Profiles 建立 App Group `group.io.github.watermelon0307.warmth`，並讓下列四個明確註冊的 App ID 都加入同一個群組。

| Xcode 目標 | Bundle ID | 能力 |
| --- | --- | --- |
| App | `io.github.watermelon0307.warmth` | App Groups、HealthKit 及 HealthKit Background Delivery |
| WarmthShare | `io.github.watermelon0307.warmth.share` | App Groups |
| WarmthWidget | `io.github.watermelon0307.warmth.widget` | App Groups |
| WarmthBroadcast | `io.github.watermelon0307.warmth.broadcast` | App Groups |

在 App Store Connect 的「我的 App」選既有 App 或新增 iOS App，使用**主程式**的 Bundle ID、可用的名稱（例如「餘溫」）、繁體中文與團隊內唯一的 SKU。若 Bundle ID 已由其他團隊註冊，先確認原團隊歸屬，請勿只改其中一個識別碼。其他擴充、群組、OAuth 回跳網址及驗證設定也使用同一識別碼。

## 透過 GitHub Actions 上傳

這是另一個選項。有 Mac 直接用 Xcode 時不需要為此設定 GitHub 金鑰。

- 工作流程是 `.github/workflows/store-release.yml`（**商店上架打包**）。請在已審查、含本次修改的可信任版本執行，並確認預設分支已有 workflow_dispatch。公開網站和後端須另行部署。請留意合併至網站分支可能同時更新公開網站。
- 請由有權限的團隊管理員準備下方四項設定。金鑰只能交給可信任的工作流程。先審查倉庫寫入權和工作流程，不要在不受信的分支上執行，也不要把密碼、驗證碼、金鑰或 Base64 放進聊天、程式碼、工單或建置紀錄。
- Actions → 商店上架打包 → Run workflow。平台選 `ios`，版本用三段數字。建議第一次保留「上傳 TestFlight」未勾選，確認未簽署的 Release 封存通過檢查。此模式不需要 Apple 金鑰，也不會產生可安裝版本。
- GitHub 若回報 Apple Silicon 主機容量不足，先確認前一次沒有送出組建，再手動勾選「改用 Intel Mac」（`ios_intel`）重試。這會在 Intel Mac 使用 Xcode 26，實機 App 仍編譯為 arm64。上傳前要確認 Apple 當時仍接受該 SDK。預設的實機封存使用 Xcode 27。
- 實際發佈時勾選「上傳 TestFlight」，**保留「限 TestFlight 內部測試」**。組建預設使用執行編號和重跑次數，如 `12.1`。先核對這個數字比 App Store Connect 同版本的既有編號大，曾用 Xcode 上傳時，可在「iOS 組建編號」手動填入更高的編號。
- 選 `ios` 並要求上傳時，若設定不全，工作流程會列出缺少的名稱並標記失敗。此時 macOS 仍會嘗試封存並驗證未簽署的商店版。設定齊全時，Mac 在簽署前核對兩個 ID、Issuer ID 與金鑰格式。補齊或修正設定後請重新執行整個工作流程。
- 成功送出只代表交給 Apple 處理。`app-build.yml` 的未簽署 IPA 不能代替這個流程。

### 從手機設定 GitHub Secrets

由已獲授權的管理員在 [GitHub Actions Secrets](https://github.com/watermelon0307/watermelon0307.github.io/settings/secrets/actions) 點 **New repository secret**，每次填一個 Name 和對應的 Secret。若已有同名設定，先確認用途和所屬團隊。倉庫的多個工作流程可能共用這些值。請勿貼到 Variables 或公開檔案。

| Name | Secret 來源 |
| --- | --- |
| `APPLE_TEAM_ID` | [Apple Developer 帳戶](https://developer.apple.com/account/) 的 Membership，10 碼 Team ID |
| `ASC_KEY_ID` | [App Store Connect 團隊 API 金鑰](https://appstoreconnect.apple.com/access/integrations/api) 的 10 碼 Key ID，須與 `AuthKey_XXXXXXXXXX.p8` 對應 |
| `ASC_ISSUER_ID` | 同一團隊的 Issuer ID，形如 8-4-4-4-12 碼的 UUID |
| `ASC_KEY_P8_BASE64` | 上述 .p8 檔的單行 Base64。這個內測分支也接受完整原文，包含 BEGIN PRIVATE KEY 與 END PRIVATE KEY 兩行 |

使用的是 **App Store Connect 團隊 API 金鑰**，需要能管理必要識別碼、描述檔、雲端簽署與上傳此 App 的權限。請勿使用個人 API 金鑰、推播或 Apple 登入金鑰。下載後妥善保存備份。若在手機上無法安全開啟 .p8，改用下方離線讀檔方式。不要使用線上轉碼器。原文格式只適用於已支援此格式的流程，須與舊流程共用時請用 Base64。

### 從管理員電腦首次匯入（選用）

在可信任的電腦上使用 Node.js 22 或更新版本，以及已登入正確帳號的 [官方 GitHub CLI](https://cli.github.com/)。在本分支的 `tools/store` 目錄，或設定工具包解壓縮後的目錄執行下列指令。無需安裝 npm 套件。

```sh
node setup-testflight.mjs --check
node setup-testflight.mjs --setup
```

第一行只讀取設定名稱，缺少設定或無權讀取時會回傳失敗。第二行會先核對倉庫身分和現有名稱，僅在四項皆未設定時才要求輸入 .p8 的本機路徑、Team ID 和 Issuer ID。檔名不含 Key ID 時會另行要求輸入。輸入會隱藏。核對授權後輸入 `SET`，工具才會逐一透過 GitHub CLI 的標準輸入寫入，私鑰最後才送出。請勿同時由其他人改設定。操作中斷時可能已有部分寫入，請重新用 `--check` 核對後到 GitHub 補齊。

### 只核對是否齊全

在「商店上架打包」選擇本分支和 `ios-settings`。若畫面沒有此選項，有權限的成員可使用以下指令。這個模式不建置、不簽署、不上傳，只接收四個「有或沒有」的結果。若缺少項目，執行結果會列出名稱並標記失敗。即使通過也不代表 Apple 已接受金鑰。

```sh
gh workflow run store-release.yml --repo watermelon0307/watermelon0307.github.io --ref codex/testflight-mobile-20261222 -f platform=ios-settings -f upload_testflight=false -f upload_play=false -f internal_only=true
```

### 模擬器檢查（選用）

在商店打包流程的平台選擇 `ios-simulator`。它只會在臨時建立的 iPhone、iPad 模擬器安裝商店版，首次啟動確認開場按鈕或登入欄位可以點按，重新啟動後選「跳過開場」進入登入頁並確認郵箱欄位可操作。模擬器驗收模式僅回報啟動階段與耗時，未通過點按檢查就會停止。測試不填寫帳號，不送出表單。結束後移除這兩台暫時裝置。此模式不讀取 Apple 簽署金鑰，不提交任何商店。請開啟該次執行的 Artifacts，下載 `warmth-simulator` 開頭的壓縮檔，核對四張未登入的畫面有無白屏或裁切。截圖保留七天。模擬器結果不能取代真機驗收。

## 確認安裝

1. 進入 [App Store Connect](https://appstoreconnect.apple.com/) → 我的 App → 餘溫 → TestFlight → iOS，核對版本、組建編號、上傳時間與內部測試標記。若顯示「處理中」，等 Apple 處理完成。若要求出口合規資料，依實際使用的技術如實回覆。如有處理失敗，按 Apple 提供的錯誤修正後提高 Build 再上傳。
2. 在「內部測試」新增或選擇群組，加入該組建及有此 App 存取權的團隊成員（最多 100 人）。內部測試不產生公開邀請連結。
3. 測試者透過邀請在 iPhone 或 iPad 的 TestFlight 安裝，確認顯示的版本與 Build 相符。每個組建最多可測試 90 天。先保存資料再移除舊版本。
4. 記下裝置、iOS 或 iPadOS 版本、組建、重現步驟和結果。回報截圖請遮掉個資、訊息與金鑰。

## 與這一版配套的服務

- **帳號**。Supabase Auth 啟用 Email，確認驗證碼信件範本、寄信服務和速率限制。輸入 Gmail 地址可走一般信箱驗證流程，不需要開啟 Google OAuth。
- **Google 與 Apple 一鍵登入**。在 Google Cloud 設定 Web OAuth 用戶端、同意畫面及測試者。在 Apple Developer 設定 Sign in with Apple 對應的主要 App ID、Services ID 和網域。兩家授權服務的回應地址為 `https://lsgxrixqabdtlabjqyuz.supabase.co/auth/v1/callback`。在 Supabase Auth 啟用 Google 與 Apple 並填入各自的設定。Apple 的網頁 OAuth 用戶端密鑰需在到期前輪替。密鑰只放後台。App 透過系統瀏覽器執行授權。
- **回到餘溫**。Supabase Auth → URL Configuration 的 Site URL 為 `https://watermelon0307.github.io`，Redirect URLs 要涵蓋網站入口、`https://watermelon0307.github.io/intro/**` 及完整的 `io.github.watermelon0307.warmth://auth/callback`。既有帳號需在後台開啟 Allow manual linking 才能主動連結 Google。先登入原帳號再連結，避免新建不同帳號。Apple 隱藏郵件地址也可能對應另一個帳號。
- **按鈕出現條件**。前端查詢 Supabase 公開登入設定。未啟用或讀取失敗時保留信箱登入。這一版 iOS 在 Google 與 Apple 都就緒後才顯示 Google。要實測網頁、冷啟動、取消、返回 App 和既有帳號連結。
- **後端部署**。正式資料庫先備份，核對遷移歷史，在測試環境先跑待套用遷移。論壇與限購依序需要 `20270303_warmth_forum_guests.sql`、`20270304_warmth_purchase_limits.sql`，再部署 `llm`，最後才發佈新版用戶端。另確認雲端存檔及刪除帳號的遷移和 `account` 函式已部署。完整程式庫請參照 `docs/deploy/README.md`。上傳 App 不會更新這些服務。

## 首輪真機驗收

- 檢查商店版錢包只顯示帳號餘額、訂單及既有權益。此版不提供現金加值、新購付費禮包、兌換碼或外部結帳。網頁版的禮包限購請在測試後端另行驗證。

- 在小螢幕 iPhone、帶瀏海或動態島的 iPhone、iPad 分割畫面測試開啟、返回、螢幕旋轉、軟鍵盤、安全邊界及離線啟動。檢查分享、小工具、停止螢幕廣播與拒絕系統權限後的行為。
- 用測試帳號在舊裝置手動存一局大富翁。到「帳號與安全 → 跨裝置接續」開啟雲端存檔並同步，確認雲端時間和版本。新裝置登入**同帳號、同身分**，按「從雲端取回」，核對版本後選「用雲端的存檔」。確認棋盤、現金及產權都正確後才清理舊機。也要測試兩端衝突、取消及歷史版本。雲端存檔沒有端對端加密，相簿另行同步，裝置權限、連線密鑰和本機備份留在裝置。
- 試玩色牌與炸彈貓的選牌、出牌及中途續局，檢查狼人殺與阿瓦隆投票、你畫我猜旋轉後的筆跡、跳一跳的左右手控制及省效能模式。
- 在測試環境從登入頁點「訪客論壇」。試發一篇貼文，旋轉手機後留言，再返回登入頁。重新開啟後到「我的 → 我的貼文」刪除測試內容。訪客發言會公開，管理權限僅保留在原裝置的本機資料中。
- 用測試資料檢查論壇一般帳號發言、檢舉與封鎖、同帳號兩端同時購買限購品只扣一次、刪除帳號。手機 MCP 使用獨立的唯讀憑證與 HTTPS，確認只取得摘要，未連線時其餘功能正常。

## 從完整程式庫重建

需要 Node.js 24、Python 3 及已鎖定的 npm 依賴。以下指令從完整程式庫根目錄執行。驗證和匯出專案不會簽署或上傳。

```bash
cd native
npm ci --no-audit --no-fund
WARMTH_STORE_BUILD=1 npm run sync:ios
python3 scripts/testflight_check.py
python3 scripts/testflight_package.py Warmth-TestFlight.zip
```

在相同工作目錄，以實際編號驗證現有 Xcode 封存。

```bash
python3 scripts/testflight_check.py --archive /path/to/Warmth.xcarchive --version 1.0.0 --build 1
```

參考 [Apple 內部測試](https://developer.apple.com/help/app-store-connect/test-a-beta-version/add-internal-testers/)、[App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)、[Supabase Google](https://supabase.com/docs/guides/auth/social-login/auth-google)、[Supabase Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple)。
