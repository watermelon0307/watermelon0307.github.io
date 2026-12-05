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

資料庫遷移（`supabase/migrations/`）：12/04 之後的幾份提交裡寫著「還沒套用到正式庫」，用第 4 步的 dry-run 可以看到還差哪些。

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

所有遷移都寫成可以重複執行（`if not exists`、`create or replace`、`drop policy if exists`），
所以就算以前在 SQL Editor 手動貼過其中幾份，再套用一次也不會壞資料。

推播、捷徑收件匣、錄音室各自還有一份設定用 SQL（`supabase/sql/push.sql`、`supabase/sql/inbox.sql`、`supabase/functions/studio/setup.sql`），
要用那些功能時在 SQL Editor 貼上執行一次（可以重複執行）。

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

見 [`docs/beta/README.md`](../beta/README.md)：網頁連結、Android APK（GitHub Releases 最新一版）、iPhone（TestFlight 還沒接上，先用網頁版加到主畫面）。

### iPhone 要上 TestFlight 的話

需要 Apple Developer Program（每年 US$99）的帳號、App Store Connect 建 App、簽章憑證與描述檔，
再把 `.github/workflows/app-build.yml` 的 iOS 工作改成簽章並上傳。這一步要用你自己的 Apple 帳號，做之前再一起設定。
