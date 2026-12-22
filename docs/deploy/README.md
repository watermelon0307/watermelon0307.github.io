# 內測前：把後端放上正式環境

餘溫的網頁（GitHub Pages）推上 `main` 就會自動更新；**後端（Supabase 的資料庫與函式）不會**，要另外部署。
這份是內測前一定要做的事，照順序做一次就好。之後只有改到 `supabase/` 才要再跑第 4 步。

## 現在正式環境的狀況（12/05 實測）

| 函式 | 狀態 | 影響 |
| --- | --- | --- |
| `llm`（官方對話、額度、回報） | 有部署，但是舊版（v5，程式是 v6），而且 **`ready: false`** | 官方對話服務沒開：**沒自己填 API 金鑰的內測者不能聊天** |
| `relay`（自訂中轉站轉送） | 有部署 | 正常 |
| `ocr`（圖片文字辨識） | 有部署 | 正常 |
| `mcp`、`bili`、`b23`、`moss-live`、`inbox`、`push`、`studio` | **沒部署** | 萬物互聯的 MCP 轉送、B 站、MOSS-Live 通話、捷徑收件匣、推播、家裡電腦錄音室都不能用 |
| `account`（刪除帳號、移除手機號） | **新的，還沒部署** | 設定 › 帳號與安全的「刪除帳號」會顯示「後端還沒設定好」 |
| `sms-hook`（手機簡訊驗證碼） | **新的，還沒部署** | 手機號登入預設關著（見 [`docs/phone-login.md`](../phone-login.md)） |

資料庫遷移（`supabase/migrations/`）：12/04 之後的幾份提交裡寫著「還沒套用到正式庫」，用第 4 步的 dry-run 可以看到還差哪些。

2026-12-15 更新　MCP 轉送已[單獨部署並驗證登入限制](https://github.com/watermelon0307/watermelon0307.github.io/actions/runs/49495318868)。公用 Flow Studio 使用[獨立的背景服務流程](../warmth-connect-flow.md#公用雲端任務)，不需要向使用者分發本機主機密鑰。

## 1. 給 GitHub 一把 Supabase 權杖（只做一次）

1. 打開 <https://supabase.com/dashboard/account/tokens> → **Generate new token**，名字寫「GitHub 部署」。
2. 到這個倉庫 → **Settings → Secrets and variables → Actions → New repository secret**：
   名稱 `SUPABASE_ACCESS_TOKEN`，值貼上剛剛那把權杖。

權杖只放在 GitHub Secrets；不要貼在聊天、Issue 或程式碼裡。

## 2. 資料庫密碼（只有要跑遷移才需要）

Supabase 後台 → **Project Settings → Database** → 資料庫密碼（忘了可以在那裡重設）。
一樣加成 GitHub secret：名稱 `SUPABASE_DB_PASSWORD`。

## 3. 打開官方對話服務（最重要）

Supabase 後台 → **Edge Functions → Secrets**，加這三個（說明見 `supabase/functions/llm/README.md` 第三節）：

| 名稱 | 填什麼 |
| --- | --- |
| `WARMTH_LLM_BASE` | 上游 OpenAI 相容網址，例如 `https://api.deepseek.com/v1` |
| `WARMTH_LLM_KEY` | 上游的 API 金鑰 |
| `WARMTH_MODEL_BASIC` | 一般對話用的模型名稱 |

這三個只放在 Supabase，網頁和 GitHub 都看不到。選用的（進階模型、MOSS-Live、推播、付款）照各函式的 README。

## 4. 跑「後端部署」

倉庫 → **Actions → 後端部署（Supabase）→ Run workflow**：

1. 第一次：`functions` 填 `all`，`migrations` 選 **dry-run**。
   跑完看摘要：會列出「後端設定」有沒有齊、遷移會套用哪些、每支函式部署後有沒有回應。dry-run 不會改資料庫。
2. 確認遷移清單沒問題，再跑一次，`migrations` 選 **apply**（`functions` 可以填 `none`）。

社群角色庫（`20261215_warmth_community_library.sql`）套用後，`llm` 也要重新部署一次（`functions` 填 `llm`），營運後台的「角色庫審核」才讀得到；說明見 [`docs/community-library.md`](../community-library.md)。

社群劇本庫（`20261232_warmth_script_library.sql`）也一樣：套用後重新部署 `llm`，營運後台的「劇本審核」才讀得到；說明見 [`docs/script-library.md`](../script-library.md)。沒套用之前，App 裡的劇本庫照樣能玩精選和自己寫的劇本，「社群」分頁會說還沒開通。

兌換碼（`20270101_warmth_redeem_codes.sql`）套用後，`llm` 也要重新部署一次（`functions` 填 `llm`）：營運後台「營銷中心 → 兌換碼」才能產生碼，App 錢包的「兌換碼」才兌換得到紅利。沒套用之前，錢包輸入兌換碼會說還沒開放。

刪角色時一起刪論壇內容（`20270102_warmth_forum_purge_char.sql`）也要套用並重新部署 `llm`：App 裡刪掉角色時，你用 TA 名字在玩家論壇發的貼文、留言會一起刪掉。沒套用之前會先記在裝置上，之後再補刪（最多留 30 天）。

聊天監控、贈送（`20261226_warmth_ops_monitor_gifts.sql`）套用後，`llm` 也要重新部署一次（`functions` 填 `llm`），營運後台的「聊天監控」「贈送」才會動；說明見 [`docs/ops-monitor.md`](../ops-monitor.md)。
**正式上線、送商店審核之前**：把 `yowen-auth-config.js` 的 `chatMonitorNotice` 改成 `true`（內測期間是 `false`）。打開後使用者第一次聊天會看到「營運人員可能查看對話」的告知，隱私說明也會多那一段；商店審核會檢查隱私政策有沒有說清楚資料怎麼用。

所有遷移都寫成可以重複執行（`if not exists`、`create or replace`、`drop policy if exists`），
所以就算以前在 SQL Editor 手動貼過其中幾份，再套用一次也不會壞資料。

### 訪客發言與新手禮包限購

1. 先依序套用既有的商城、虹幣、論壇遷移，再執行 [20270303_warmth_forum_guests.sql](../../supabase/migrations/20270303_warmth_forum_guests.sql) 和 [20270304_warmth_purchase_limits.sql](../../supabase/migrations/20270304_warmth_purchase_limits.sql)。保留原有的貼文、權益和交易紀錄。
2. 重新部署 `llm`，再發布網頁與 `sw.js`。查不到限購函式時，商城會暫停建立限購訂單和扣除虹幣。
3. 從未登入的瀏覽器打開「登入頁 → 訪客論壇」，發文、留言，返回登入後再次進入。到「我的 → 我的貼文」刪除測試內容，確認已登入帳號的收藏與封鎖名單未受影響。訪客管理權限綁定這個瀏覽器的隨機憑證。清除網站資料、換裝置或更換後端服務金鑰後，訪客會失去原有的管理權限。按讚、檢舉和收件匣仍須登入。
4. 在測試環境以同一帳號開兩個分頁，確認新手禮包和每件永久素材只能成功購買一次。待付款可取消再訂，確認中不能重訂。若新舊兩筆訂單都收到實付通知，第二筆會標為待核對，營運方需向支付平台核對並辦理退款。系統不會自動退款。

本機驗證可用 `node tools/check/forum-purchases.test.mjs`（需要 PostgreSQL、`pg` 和非 root 使用者），以及 `node tools/check/games-forum-store.e2e.mjs` 與 `node tools/check/deduction-games.e2e.mjs`（需要 Playwright 和 Chromium）。測試會建立臨時資料庫或使用模擬訂單，不會在正式站發文或扣款。

### 正式站 Web Push

部署 `push` 函式後，到 GitHub Actions 的[餘溫推送通知](../../.github/workflows/push-notifications.yml)，在 main 執行 `install`。這個流程使用原有的 Supabase 部署權杖，只執行 [push.sql](../../supabase/sql/push.sql)，未套用的其他遷移不會一起執行。重跑會保留 VAPID 金鑰與訂閱。專案代號必須和 SQL 裡的排程網址一致。

`status` 只查表權限及排程設定。`verify` 會檢查推送公鑰與每分鐘實際排程的 HTTP 回應，等候約兩分鐘。排程只留最近一次請求編號供核對。流程不會顯示推送金鑰或使用者資料，也不會主動送測試通知。裝置收件仍需從已登入的裝置開啟推送，按「送一則試試」確認。

捷徑收件匣與錄音室另在 SQL Editor 執行 `supabase/sql/inbox.sql` 及 `supabase/functions/studio/setup.sql`。

## 5. 確認

- 打開 `https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/llm`，要看到 `"ready":true`、`"v":6`。
- 用一個**沒填自己金鑰**的帳號登入餘溫，跟官方角色聊一句。
- 設定 → 錯誤回報與建議，送一則測試回報，到營運後台（`ops/`）看得到。
- 營運後台（`https://watermelon0307.github.io/ops/`，用 `WARMTH_ADMIN_TOKEN` 登入）→「訪問人數」：自己打開一次餘溫，幾秒後重新整理，「今天訪客」會變成 1 以上。

### 訪問人數怎麼算

- 一位訪客＝一台裝置（瀏覽器或 App 第一次打開時產生的隨機代號，`yw-visit.js`），跟帳號無關；換瀏覽器、清掉資料會算成新的一位。
- 日期用北京／台北時間。「打開次數」包含打開 App 和在 App 裡打開各頁（同一頁 30 秒內只算一次）。
- 只存：隨機代號、頁名、平台（網頁／Android／iPhone／加到主畫面）、第一次從哪個網站點進來（只有網域）、語言。不存 IP、帳號、網址參數、聊天內容；原始資料留 400 天。
- 瀏覽器開了「不要追蹤」或「全球隱私控制」、自動化測試、本機開發都不算。
- 需要第 4 步的遷移（`20261220_warmth_visits.sql`）和新版 `llm` 函式；部署之前後台「訪問人數」會顯示「還沒有資料」。

## 6. 邀請內測者

iPhone 和 iPad 請先完成 [TestFlight 內部測試](../store/testflight.md)。團隊用 Xcode 或 GitHub Actions 的「商店上架打包」發佈，從 App Store Connect 核對處理狀態後再加入測試群組。網頁與 Android 另見[內測說明](../beta/README.md)。

## 7. 登入與帳號（Supabase Auth 後台設定）

網頁與 App 的登入都走 Supabase Auth；下面這些只能在 Supabase 後台設定（不在程式裡），內測前請照著檢查一次。
只寫要去哪裡、填什麼；**所有 secret（SMTP 密碼、Google client secret、CAPTCHA secret）只填在 Supabase 後台，不要寫進倉庫。**

### 7.1 郵箱登入（Authentication → Sign In / Providers → Email）

| 設定 | 建議 | 為什麼 |
| --- | --- | --- |
| Enable Email provider | 開 | 主要的登入方式 |
| Confirm email | **開** | 註冊要先驗證郵箱；開場的「郵箱驗證碼」登入本身就完成驗證 |
| Secure email change | 開 | 換郵箱時新舊兩邊都要確認（帳號與安全會提醒「兩邊都要確認」） |
| Secure password change | 開 | 太久沒登入時，改密碼前要先收一組驗證碼（帳號與安全會自動改問驗證碼） |
| Email OTP Length | **6** | 畫面是 6 格 |
| Email OTP Expiration | 600～3600 秒 | 太短使用者來不及收信 |
| Minimum password length | 8 | 和畫面上的規則一致 |
| Password requirements | Letters and digits | 和畫面上的規則一致 |
| Prevent use of leaked passwords | 開（如果你的方案有） | 用 HaveIBeenPwned 擋掉外洩過的密碼；未確認：官方文件標示這是付費方案的功能 |

### 7.2 信件範本（Authentication → Emails → Templates）

開場與帳號與安全**都是輸入 6 位數驗證碼**，所以下面這些範本都要放 `{{ .Token }}`（信裡同時留連結也可以）：

| 範本 | 用在 | 範本裡要有 |
| --- | --- | --- |
| Confirm signup | 第一次用郵箱驗證碼登入（建立帳號） | `{{ .Token }}` |
| Magic Link | 之後每次用郵箱驗證碼登入、刪除帳號前的確認 | `{{ .Token }}` |
| Reset Password | 忘記密碼 | `{{ .Token }}` |
| Change Email Address | 換郵箱、只有手機號的帳號加上郵箱 | `{{ .Token }}` |
| Reauthentication | 改密碼前的確認（Secure password change） | `{{ .Token }}` |

範本內容建議（繁體，可以照抄再改）：主旨「餘溫 WARMTH 驗證碼」；內文「你的驗證碼是 **{{ .Token }}**，請在畫面上輸入。不是你本人操作的話，忽略這封信就好，帳號不會有任何變動。」

### 7.3 寄信服務（Authentication → Emails → SMTP Settings）

- **一定要設自訂 SMTP**（例如 Resend、Amazon SES、Postmark、SendGrid，或公司信箱的 SMTP）。Supabase 內建的寄信服務每小時只能寄很少的信，而且只寄給專案成員的信箱，內測者收不到。
- 寄件人建議用自己網域的地址（例如 `no-reply@你的網域`），並照寄信服務的說明設好 SPF／DKIM，比較不會進垃圾信。
- SMTP 帳號密碼只填在這裡。

### 7.4 上限（Authentication → Rate Limits）

設自訂 SMTP 之後，才能把「Emails sent per hour」調高（建議先 100 上下，看內測人數）。另外檢查：
「Token verifications」（輸入驗證碼的次數）、「Token refreshes」、「SMS messages sent per hour」（開手機號登入時）。
畫面上碰到上限會說「為了安全，請 N 秒後再試」或「寄信太頻繁了，請過一分鐘再試」。

### 7.5 網址（Authentication → URL Configuration）

- **Site URL**：`https://watermelon0307.github.io`
- **Redirect URLs**（點信裡的連結、Google 登入回來的地方）：
  - `https://watermelon0307.github.io/intro/**`
  - `https://watermelon0307.github.io/**`
  - 本機開發才要：`http://localhost:*/**`、`http://127.0.0.1:*/**`
- Android、iPhone 的 App：信裡的連結一律回到**網站**（`yowen-auth-config.js` 的 `siteUrl` + `/intro/`），因為 App 自己的 `https://localhost`、`capacitor://localhost` 從信裡打不開。
  信箱驗證碼直接在 App 輸入。使用系統瀏覽器登入 Google 或 Apple 時，另將完整的 `io.github.watermelon0307.warmth://auth/callback` 加入 Supabase 的 Redirect URLs。

### 7.6 Google 與 Apple 登入

1. Google Cloud Console → APIs & Services → Credentials → **Create OAuth client ID**（類型 Web application）。
   - Authorized JavaScript origins：`https://watermelon0307.github.io`
   - Authorized redirect URIs：`https://lsgxrixqabdtlabjqyuz.supabase.co/auth/v1/callback`
   - OAuth consent screen 填好 App 名稱、隱私權政策網址。
2. Supabase 的 Google provider 打開，貼上 Client ID 與 Client Secret（secret 只放這裡）。
3. 想讓已經有郵箱帳號的人在「帳號與安全」連結 Google：Authentication → Sign In / Providers 打開 **Allow manual linking**。
4. Apple 在 Developer 後台設定主要 App ID、Services ID 和登入網域，回應地址同上。於 Supabase 設定 Apple 供應商並管理密鑰期限。
5. `yowen-auth-config.js` 已開啟兩個公開前端開關。按鈕同時依據 Supabase 公開設定，iOS 只在 Apple 也已就緒時顯示 Google。完整驗收見 [TestFlight 服務設定](../store/testflight.md)。

### 7.7 刪除帳號（App Store、Google Play 都要求）

1. 跑第 4 步的遷移（含 `20261222_warmth_account_delete.sql`），部署 `account` 函式（`all` 已包含）。
2. 打開 `https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/account` 看到 `{"ok":true,"v":1}`。
3. 刪掉什麼、匿名保留什麼、怎麼確認本人：見 [`supabase/functions/account/README.md`](../../supabase/functions/account/README.md)。
4. 上架審核時，「帳號刪除的位置」填：設定 › 帳號與錢包 › 帳號與安全 › 刪除帳號。

### 7.8 手機號登入與真人確認（選用）

見 [`docs/phone-login.md`](../phone-login.md)：選簡訊服務、Send SMS Hook、要設的 Secrets、防盜刷、CAPTCHA、約略費用。

## 聊天計費方式（選用）
Supabase → Edge Functions → Secrets 的 `WARMTH_CHAT_BILLING`：
- 沒填（預設）：先用每日額度，用完才問要不要用虹幣。
- 填 `coins`：一對一聊天每句直接扣虹幣（先預扣這句的上限、寫完照實際字數退回多的）；虹幣不夠時退回用每日額度與額外對話包。
改回原樣：刪掉這一筆或清空。需要先部署 `llm`。

## 官方語音（選用，每句扣虹幣）
Supabase → Edge Functions → Secrets：
- `WARMTH_ELEVEN_KEY`：ElevenLabs 的金鑰（只放這裡）。有填，登入的人不用自己的金鑰就能聽角色說話。
- `WARMTH_VOICE_RC`：選填，一句語音扣多少虹幣（預設 250）；生成失敗會退回。
- `WARMTH_VOICE_DAILY`：選填，每人每天字數上限，防濫用用（預設 20000 字）。
- 使用者在聊天設定開「新訊息用 TA 的聲音念出來」才會用；沒開就不扣。虹幣不夠時該句沒有語音。
後端只代轉「文字轉語音」，不給複製聲音等其他功能；每次最多 800 字。自己填了 ElevenLabs 金鑰的人照舊直接用自己的。
需要先部署 `llm`。

## 每日簽到虹幣當天有效（20261228）
- 簽到領的每日虹幣（依會員等級：初見 1,800、晨曦 2,500、微光 5,000、暮光 6,500、星語 8,000、星環 13,000、無垠 25,000；已含簽到福利）只在簽到那天（台北時間）有用，午夜沒用完的作廢；新手註冊禮 3,500、充值、其他贈送都不會過期。
- 花的順序：今天簽到的 → 其他贈送 → 充值。退回時簽到虹幣只在同一天還得回去。
- 要執行 `supabase/migrations/20261228_warmth_daily_coins.sql`（先 dry-run 再 apply），並重新部署 `llm`。
- 沒執行這個 migration 時：簽到的虹幣不會過期（跟以前一樣），其他功能不受影響。
