# 餘溫官方對話服務（Supabase Edge Function「llm」）

讓使用者不用自己準備 API 金鑰就能聊天：**你的模型金鑰只放在 Supabase 的 Secrets**，瀏覽器、GitHub 上都看不到。
每個登入的帳號每天有額度，用完就要等隔天，或開會員、買日卡。

- 每日基礎對話：初見 50／晨曦 100／微光 250／暮光 350／星語 500／星環 1,000／無垠 2,000 次，台北時間 0 點恢復；每月最多＝每天 × 30。
- 照回覆字數扣次：1–300 字 1 次、301–600 2、601–1,000 3、1,001–2,000 5、2,001–4,000 10、4,001–8,000 20；附圖 +1。發送前先預扣這個回覆長度的上限，寫完照實際字數結算、多扣的退回。
- 所有表（額度、收費、字數換算、額外對話包、通話公告價、新人禮內容）集中在 [`quota.ts`](./quota.ts)；`index.ts` 的 `PLANS` 從那裡組出來（商城頁面讀的也是這份）。
- 扣費順序：每日額度 → 額外對話額度（對話包只能用充值虹幣買、可累積、不過期，不能用在通話）→ 虹幣逐則兌換（使用者確認才扣；可以用贈送虹幣，先扣贈送再扣充值；價格在 `quota.ts` 的 `COIN_PER_REPLY`，超長篇 1,200 是暫定）。
- 記憶整理、多角色（群聊、圓桌、辯論、狼人殺）、社交生成（朋友圈、論壇、日記）各有自己的次數，不扣聊天點數。
- 模型出錯、一個字都沒回的那次會退點；App 自己重試同一句不會重複扣。
- 用戶自己接的 API 金鑰不經過這裡，不扣點。

## 一、建資料表（只做一次）

Supabase 後台 → **SQL Editor** → 把 [`../../migrations/20261202_warmth_billing.sql`](../../migrations/20261202_warmth_billing.sql) 整份貼上 → **Run**。
（可以重複執行，不會清掉資料。）

要開「每日任務」（見第九節）再執行一份 [`../../migrations/20261207_warmth_tasks.sql`](../../migrations/20261207_warmth_tasks.sql)（要在上面那份之後，一樣可以重複執行）。
沒執行這一份，其他功能照常，商城錢包的任務卡只會顯示「任務還沒開放。」。

新版對話額度（每月上限、照字數結算、額外對話包、用量查詢、新人見面禮「HELLO WARMTH · 新人見面禮」）要再執行 [`../../migrations/20261213_warmth_chat_quota.sql`](../../migrations/20261213_warmth_chat_quota.sql)（在 20261202、20261210 之後；可以重複執行）。
沒執行時：聊天退回舊的扣點函式（沒有每月上限、不結算、沒有對話包），`/usage` 看不到本月與對話包，`/qpack/buy` 回 503，新人禮 `/welcome` 回 503（不會只送一半）。

測試（不連網）：`node supabase/functions/llm/quota_test.ts`、`node supabase/functions/llm/handler_test.ts`。

### 模型回應、停滯與結算

- 尚未取得成功標頭時，HTTP 408 和 504 會依現有備援順序切換上游，沿用同一筆預扣。401、403、429 不會自動換路。收到成功標頭後不再重送模型請求。
- `WARMTH_UP_FIRST_MS` 控制仍有備援路由時的標頭等待時間，預設 20 秒。`WARMTH_UP_TIMEOUT_MS` 控制最後一條路由的標頭等待時間，並限制收到成功標頭後等待有效輸出的時間，預設 60 秒，可設為 10 至 180 秒。只計等待上游的時間，使用者暫停讀取不列入。SSE 註解、空片段與連續空白都不會延長期限。JSON 以非空白資料塊為進度。
- HTTP 200 仍須驗證內文。錯誤頁、破損或無內容的回覆不列入成功次數。JSON 未交付有效回覆時依零字處理。SSE 讀完 `data: [DONE]` 立即結束，不等對方斷線。串流中斷時按交給客戶端的有效文字結算，不含推理、空白和心跳。
- 回應中的 `warmth.err.billing` 區分 `refunded`（已核對退回）、`reused`（沿用舊收據）與 `pending`（待核對）。`ledger` 指向 `quota` 或 `coins`。收據不明或重送資格未確認時，前端只提供讀取明細的操作，後端送出 `x-should-retry: false`。`/usage` 無法取得最近扣次時回 503，查詢成功且沒有紀錄才回空清單。

### V1.5 額度交易的資料庫更新

同一收據的請求會先等前一筆交易結束。設有月上限時，同一帳號、類別與月份共用一把交易鎖，再鎖定每日用量。這讓午夜前尚未提交的預扣也會列入隔天的月額度檢查。延遲到帳的退回使用原收據日期，其他月份與帳號可獨立處理。

先確認 [對話額度](../../migrations/20261213_warmth_chat_quota.sql) 與 [重送次數](../../migrations/20261233_warmth_charge_reuse.sql) 已套用。在測試環境保存現行 `public.warmth_consume2` 的定義及權限，再執行 [收據修正](../../migrations/20270110_warmth_quota_receipts.sql)，核對後才更新服務及前端。修正保留同一函式簽章，對同一交易編號加交易層級鎖，等候前一筆提交後再讀收據。不同帳號不能沿用該收據。未套用時，並行請求仍可能被判定為額度用完或發生唯一鍵錯誤。

若新版服務需要回退，先回退服務或前端，保留收據與餘額。若必須回退 SQL，暫停相關寫入，使用前面保存的函式定義與權限，核對未結算交易後再恢復流量。回退函式會重新引入舊版的並行風險。

在專案根目錄執行下列本機驗證。測試使用模擬的模型、身分和帳務資料，不讀取正式金鑰。

- `node tools/relay-test/response-body.test.mjs` 測試 JSON、逐位元組 SSE、逾時、取消、退款失敗及健康統計。
- `node tools/relay-test/chat-ledger.test.mjs` 以 PGlite 0.3.14 核對實際 SQL 的扣款和退回。
- `node tools/relay-test/quota-concurrency.test.mjs` 使用 PostgreSQL 17 與 `pg` 8.16.3，在暫存目錄開獨立叢集。透過 `PG_BIN` 指向 PostgreSQL 執行檔目錄，`PG_MODULE` 可指定 pg 模組路徑。測試重複執行遷移、12 條連線共用收據、不同編號競爭、結算與權限。
- `ROOM_CASE=receipt node tools/perf-test/chat-recovery.e2e.mjs` 以 320 像素寬度驗證聊天室開啟用量及聊天帳單、失敗重試、舊回應晚到和返回原對話。

## 二、部署函式

**A. 在後台貼上**：Edge Functions → Deploy a new function → Via Editor → 名稱填 `llm` → 貼上 `index.ts` → Deploy。
部署好後到這個函式的設定把 **Enforce JWT Verification** 關掉（登入在函式裡自己檢查）。

**B. 用指令**：

```bash
npx supabase functions deploy llm --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

## 三、設定 Secrets（Edge Functions → Secrets）

| 名稱 | 必填 | 說明 |
| --- | --- | --- |
| `WARMTH_LLM_BASE` | ✓ | 上游 OpenAI 相容網址，例如 `https://api.deepseek.com/v1` |
| `WARMTH_LLM_KEY` | ✓ | 上游的 API Key（只放這裡，不要貼在聊天或程式碼裡） |
| `WARMTH_MODEL_BASIC` | ✓ | 一般對話的模型，例如 `deepseek-flash` |
| `WARMTH_MODEL_ADV` |  | 「進階聊天」的模型；不設就不提供進階 |
| `WARMTH_VISION` / `WARMTH_VISION_ADV` |  | `1`＝這個模型看得懂圖（不設的話，圖會換成「對方傳了一張圖片」） |
| `WARMTH_MODEL_AFTERGLOW`／`WARMTH_MODEL_BINARY`／`WARMTH_MODEL_CHAOS` |  | 三種智能核心「餘溫・拾光」（GPT）「餘溫・雙星」（Gemini）「餘溫・失序」（Grok）各用哪個上游模型；使用者在 AI 設定自己選，都扣基礎聊天額度；沒設的核心改用一般模型 |
| `WARMTH_VISION_AFTERGLOW`／`_BINARY`／`_CHAOS` |  | `1`＝這個核心看得懂圖 |
| `WARMTH_MAX_TOKENS` |  | 每次回覆上限，預設 1200 |
| `WARMTH_PER_MIN` |  | 每個帳號每分鐘最多幾次請求，預設 20 |
| `WARMTH_ACTIONS` |  | `off`＝暫停付費 AI 功能（整理聊天、整理共同記憶、AI 主持人、共同空間主題、回憶冊），畫面顯示「尚未開通」；不影響一般聊天 |
| `WARMTH_ACTION_RC` |  | 改付費 AI 功能的虹幣定價，JSON，例如 `{"memoir":1800}`；沒寫的照 `quota.ts` 的 `ACTIONS`。目前是建議定價，尚未根據實際 API、儲存及平台抽成成本核算，開放前請先核算 |
| `WARMTH_ACTION_TIMEOUT_MS` |  | 付費 AI 功能等模型的時間上限；超過就退回虹幣 |
| `WARMTH_ADMIN_TOKEN` |  | 管理員代碼（24 字以上，自己亂打一串）。設了才能手動開通會員、完成訂單 |
| `WARMTH_PAY_NOTE` |  | 付款說明，下單後顯示給使用者，例如「加客服微信 xxx，備註訂單代碼」 |
| `WARMTH_ORIGINS` |  | 允許呼叫的網站，預設 `https://watermelon0307.github.io` |
| `STRIPE_SECRET_KEY` |  | 有設定就開放線上付款（見第四節） |
| `STRIPE_WEBHOOK_SECRET` |  | Stripe Webhook 的簽章密鑰 |
| `STRIPE_METHODS`、`STRIPE_CURRENCY`、`STRIPE_RATE` |  | 付款方式、收款幣別、匯率 |
| `WARMTH_SITE_URL` |  | 付款完回到哪裡，預設 `https://watermelon0307.github.io/` |
| `ALIPAY_APP_ID`、`ALIPAY_PRIVATE_KEY`、`ALIPAY_PUBLIC_KEY`、`ALIPAY_SANDBOX`、`ALIPAY_MODE` |  | 支付寶官方（見第四節 A） |
| `WECHAT_MCH_ID`、`WECHAT_APP_ID`、`WECHAT_API_V3_KEY`、`WECHAT_PRIVATE_KEY`、`WECHAT_CERT_SERIAL`、`WECHAT_PAY_PUBLIC_KEY`、`WECHAT_PAY_PUBLIC_KEY_ID`、`WECHAT_H5` |  | 微信支付官方（見第四節 B） |
| `WARMTH_NOTIFY_URL` |  | 有人付款等確認、有新回報時通知你 |
| `WARMTH_WELCOME` |  | 新人見面禮「HELLO WARMTH · 新人見面禮」的贈送虹幣（預設 3500＝等值 ¥7；語音／視訊各 60 秒、新人紀念徽章，見 `quota.ts` 的 `WELCOME`；0＝整份不送） |
| `WARMTH_FIRST_DOUBLE` |  | 首充雙倍：`tier`（預設，每個檔位第一次）／`once`／`off` |
| `WARMTH_TIP_CODES` |  | `off`＝不用程式裡的微信個人收款碼 |
| `WARMTH_TIP_WECHAT_CODE` |  | 換微信收款碼內容（掃碼得到的網址）；營運後台上傳的圖片優先 |

設好不用重新部署。用瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/llm>：看到 `"ready":true` 就好了。

之後**新帳號第一次登入、還沒接任何模型時，會自動用「餘溫官方」**；已經接了自己模型的人不會被換掉（他們可以在「設定 → AI 與語音」或「餘溫商城 → 我的」改用官方）。

## 四、收錢：四種方式，挑你能用的

商城的「充值」：¥1、6、30、68、128、328、648 七個方案，1 元＝500 虹幣（沒有加贈）。會員、日卡、素材也可以直接付款，或用虹幣買。
付款方式照你在 Secrets 設好了哪些自動出現；**設好幾種就出現幾種**，使用者自己選。

| 方式 | 你需要什麼 | 開通 |
| --- | --- | --- |
| **支付寶官方** | 支付寶開放平台的應用：簽「**當面付**」就能在商城裡掃碼付款；想跳到支付寶網站付款再簽「電腦網站支付」「手機網站支付」（通常要營業執照；先用沙箱測） | 付完自動開通 |
| **微信支付官方** | 微信支付商戶號（要營業執照）＋APIv3，開通「**Native 支付**」就能在商城裡掃碼付款 | 付完自動開通 |
| **打賞**（沒有商戶號時） | 你自己的支付寶／微信**個人收款碼** | 你在營運後台核對後開通 |
| Stripe | Stripe 帳號（卡、支付寶、微信支付） | 付完自動開通 |

### A. 支付寶官方（掃碼付款）

1. [支付寶開放平台](https://open.alipay.com) 建一個「網頁／移動應用」，加上「**當面付**」產品並簽約：商城會直接顯示支付寶的 QR Code，使用者用支付寶「掃一掃」付款。
   想讓使用者改成跳到支付寶網站付款，再加「電腦網站支付」「手機網站支付」（沒有當面付時會自動用這兩個）。
2. 介面加簽方式選「**公鑰**」（不是證書）、演算法 RSA2：用支付寶的密鑰工具產生**應用私鑰／應用公鑰**，把應用公鑰貼回開放平台，平台會給你**支付寶公鑰**。
3. Supabase Secrets：
   - `ALIPAY_APP_ID`：應用的 APPID
   - `ALIPAY_PRIVATE_KEY`：應用**私鑰**（PKCS#1 或 PKCS#8 都可以，貼 base64 或整段都行）
   - `ALIPAY_PUBLIC_KEY`：**支付寶公鑰**（不是你的應用公鑰）
   - `ALIPAY_MODE`（選填）：`auto`（預設：先用當面付顯示 QR Code，當面付沒開通或失敗就改跳網站支付）｜`qr`（只用掃碼，失敗就報錯）｜`page`（只用網站支付）
4. 先測試：開放平台的**沙箱**應用（個人也能用），另外加 `ALIPAY_SANDBOX` = `1`，用沙箱版支付寶 App 的買家帳號掃碼付款。測好再換正式的 APPID 與金鑰、拿掉 `ALIPAY_SANDBOX`。

使用者看到的：QR Code（中間有支付寶標誌）、金額、訂單代碼、30 分鐘倒數。掃了碼還沒付會變成「已掃碼，請在手機上按確認付款」；付完自動開通（支付寶的非同步通知 `…/functions/v1/llm/pay/alipay/notify`，加上面板開著時每 5 秒向支付寶查一次）。過期了按「重新產生」。
在手機上多一個「打開支付寶付款」按鈕（用同一個 QR Code 網址交給支付寶 App），也可以長按 QR Code 存圖、在支付寶掃一掃裡選相簿。

### B. 微信支付官方

1. [微信支付商戶平台](https://pay.weixin.qq.com) 開通 **Native 支付**（電腦掃碼）；手機瀏覽器想直接跳微信付款，另外申請 **H5 支付**。商戶號要綁一個 AppID（公眾號或開放平台的）。
2. 帳戶中心 → API 安全：設定 **APIv3 金鑰**（32 字）、申請**商戶 API 證書**（得到 `apiclient_key.pem` 與證書序號）、申請**微信支付公鑰**（得到公鑰與它的 ID，`PUB_KEY_ID_…`）。
3. Supabase Secrets：`WECHAT_MCH_ID`、`WECHAT_APP_ID`、`WECHAT_API_V3_KEY`、`WECHAT_PRIVATE_KEY`（apiclient_key.pem 整段）、`WECHAT_CERT_SERIAL`、`WECHAT_PAY_PUBLIC_KEY`、`WECHAT_PAY_PUBLIC_KEY_ID`；開了 H5 再加 `WECHAT_H5` = `1`。

商城裡會顯示微信的 QR Code（中間有微信標誌、30 分鐘倒數）讓使用者用微信「掃一掃」付款；手機上沒開 H5 時也是 QR Code，長按存圖後在掃一掃裡選相簿，或用另一支手機掃。付款通知 `…/functions/v1/llm/pay/wechat/notify` 會驗簽章、解密、核對金額才開通；面板開著時也會每 5 秒向微信查一次。微信的 Native 支付查不到「已掃碼」這一步，所以只會從「等待付款」直接變成開通。只支援「微信支付公鑰」的驗簽方式（舊的平台證書模式請到商戶平台改申請公鑰）。

### C. 打賞（還沒有商戶號時就用這個）

1. 打開營運後台 **`https://watermelon0307.github.io/ops/`**，用管理員代碼登入（Secrets 的 `WARMTH_ADMIN_TOKEN`，自己設一串 24 字以上的亂碼）。
2. 「收款碼」分頁上傳你的**支付寶收款碼**、**微信收款碼**截圖，填收款人名稱，儲存。商城幾分鐘內就會出現「支付寶打賞」「微信打賞」。
3. 使用者選打賞 → 看到你的收款碼、要付的金額、**付款備註要填的訂單代碼** → 付完按「我付好了」。
4. 營運後台「待確認」會出現這筆。到支付寶／微信的收款紀錄核對**金額和備註**，對得上就按「確認收款」，馬上開通；沒收到就「退回」。
5. 想在有人付款時收到通知：Secrets 加 `WARMTH_NOTIFY_URL`（Discord／Slack 的 Webhook 網址，或含 `{text}` 的網址，例如 iPhone 的 Bark：`https://api.day.app/你的key/{text}`）。

個人收款碼本來是給個人轉帳用的：收款太多、太頻繁可能被風控限額。量大了請申請商戶號，改用 A、B。

### D. Stripe（卡、支付寶、微信支付）

1. [Stripe](https://dashboard.stripe.com) 開帳號、完成驗證，在 Settings → Payment methods 打開 **Alipay**、**WeChat Pay**（看你的國家能開哪些）。
2. Secrets 加 `STRIPE_SECRET_KEY`（`sk_live_…`，測試時用 `sk_test_…`）。
3. Developers → Webhooks → Add endpoint：網址 `…/functions/v1/llm/stripe-webhook`，事件 `checkout.session.completed`、`checkout.session.async_payment_succeeded`；把 Signing secret 加到 `STRIPE_WEBHOOK_SECRET`。
4. 不能收人民幣的話設 `STRIPE_CURRENCY`（例如 `cad`）和 `STRIPE_RATE`（1 元人民幣換多少，例如 `0.19`）。

### 安全

- 付款平台的通知都會**驗簽章**、**核對金額與幣別**，對不上不開通；同一個通知重送不會重複開通。
- 使用者取消了訂單、之後才付錢：付款平台確認收到錢，照樣開通（不會收了錢不給東西）。
- 「我付好了，檢查一下」會直接去問支付寶／微信這筆付了沒（通知沒送到也不會卡住）。
- QR Code 過期按「重新產生」、或按「換一種付款方式」時，會先問一次付款平台：已經付了就直接開通，沒付才取消舊訂單。

### E. 微信個人收款碼（目前用的）

微信**個人收款碼不能照商品各自設定價格**，所以全部商品共用一個收款碼（`index.ts` 的 `TIP_WECHAT_CODE`）：使用者掃碼後**自己輸入金額**，**備註填訂單代碼**。
- 個人收款碼付完，**微信不會通知系統**：使用者按「我付好了」→ 營運後台「待確認」出現這筆 → 你在微信收款紀錄對到**金額和備註裡的訂單代碼**就按「確認收款」，才會開通。建議設 `WARMTH_NOTIFY_URL`，有人付款手機馬上收到通知。
- 金額不對（少付）或沒有備註對不上的，不要按確認；請使用者到「設定 → 意見回饋」說明。
- 因為不用固定金額，所有商品（含 ¥328、季費、年費、素材）都能選微信。
- 換收款碼：在營運後台「收款碼」分頁上傳微信收款碼圖片（優先用這張），或設 Secret `WARMTH_TIP_WECHAT_CODE`＝收款碼內容（掃碼得到的網址）；不想用了設 `WARMTH_TIP_CODES` = `off`。有了微信支付商戶號（B）之後，商城會優先顯示官方掃碼（付完自動到帳）。

## 五、營運後台 /ops/

`https://watermelon0307.github.io/ops/`（不在 App 裡，也不會被搜尋引擎收錄；代碼只存在那個分頁）：

- **待確認**：打賞的訂單，核對後確認收款或退回。
- **訂單**：所有訂單，可以篩選狀態。
- **回報**：使用者的意見回饋（看截圖、診斷資訊），寫回覆、改狀態；回覆會出現在使用者的「我的回報」。
- **收款碼**：上傳打賞用的收款碼。
- **送禮**：送會員（天數）、日卡、虹幣、素材給某個帳號（用郵箱）。
- **角色庫審核**：玩家上傳到社群角色庫的角色，通過、不通過（寫原因）、下架；被檢舉的另有一個分頁（`/admin/lib`、`/admin/lib/counts`、`/admin/lib/review`，見 `docs/community-library.md`）。
- 上面的數字：待確認、新的回報、今天收入、近 30 天收入、帳號數、各等級會員、有效日卡、使用者手上的虹幣。

一樣可以用指令（`curl … /admin/fulfill`、`/admin/grant`），格式見下面。

```bash
curl -X POST https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/llm/admin/grant \
  -H "x-admin-token: 你的管理員代碼" -H "content-type: application/json" \
  -d '{"email":"someone@example.com","tier":"premium","days":30}'
# 日卡：{"email":"…","pass":"infinity"}　虹幣：{"email":"…","coins":5000,"note":"補償"}　素材：{"email":"…","item":"brush-butter"}
```

## 六、意見回饋

設定 → 帳號 →「意見回饋」（商城「我的」也有入口，會預先選好「付款問題」）。使用者可以附截圖；同意的話會附上診斷資訊：版本、裝置、最近開過的畫面、最近 20 個程式錯誤、用哪一家模型（只有名稱、模型、網址主機）。**不會附上任何金鑰、聊天內容、角色資料。**
沒登入或連不到後端時先存在使用者的裝置，之後自動補送。每人每天最多 20 則。

## 七、廣告（畫室的筆刷試用）

廣告只在一個地方：畫畫時想用**還沒解鎖的筆刷**，使用者自己按「看一支廣告，免費試用 24 小時」。**聊天、通話、一起看、遊戲搭子都不會有廣告。**

- 會員（晨曦以上，「去除廣告」）不用看廣告，直接試用。
- 還沒確認成年的帳號**不放廣告**，改成每天一次免廣告試用（企劃書的未成年替代方案）。
- 沒有廣告可看（沒填到、被擋）時，一天送一次試用，不讓人卡住。
- 免費筆刷：圓頭筆、鉛筆素描、馬克筆、蠟筆、噴槍（加上橡皮擦）；商城筆刷：粉彩 ¥6、奶油水彩 ¥8、星塵光筆 ¥10、厚塗油彩 ¥12。

現在是**示範廣告**（流程可以走，不會賺錢）。要開始賺廣告費：

1. 申請 [Google AdSense](https://adsense.google.com)，網站填 `watermelon0307.github.io`，審核通過後到「廣告 → H5 遊戲廣告」申請（這是 AdSense 唯一支援網頁「獎勵廣告」的方式）。
2. 在倉庫根目錄建 `ads.txt`，內容是 AdSense 給你的那一行（例如 `google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0`）。
3. 打開倉庫根目錄的 `yw-ads-config.js`：`provider` 填 `'adsense'`、`adsenseClient` 填 `ca-pub-…`。先保持 `test: true` 看到測試廣告，確定沒問題再改成 `false`。
4. 有 Google Ad Manager 的話也可以用它的網頁獎勵廣告：`provider: 'gam'`、`gamAdUnit` 填廣告單元路徑（主要支援手機瀏覽器）。
5. 使用者在歐洲經濟區、英國的話，Google 要求同意管理平台（CMP）；還沒有的話先把 `nonPersonalized` 設成 `true`。

## 八、官方公告

營運後台「公告」分頁發布公告、活動、維護通知（可以置頂、下架）。使用者登入後會跳出沒看過的；版本更新的內容寫在 `yw-notice.js` 的 `BUILT`，每次改版跟著程式上線。設定 →「公告與更新」可以再打開。

## 九、每日任務（商城「錢包」分頁）

錢包分頁的「每日任務」卡讀的是這兩條路由（都要登入）。**清單、進度、能不能領全部由後端從資料庫算**，前端回報的數字一律不收；後端或 SQL 還沒上線時，前端只顯示「任務還沒開放。」，不會畫出假的任務。

| 路由 | 回傳 |
| --- | --- |
| `GET /llm/tasks` | `{ day, left, tasks: [{ id, title, reward, progress, goal, state }] }`。`day`＝台北時間的今天；`left`＝今天還領得到的虹幣；`state`＝`todo`（還沒完成）／`ready`（可以領）／`claimed`（今天領過了） |
| `POST /llm/tasks/claim`　body `{ "id": "checkin" }` | `{ ok: true, reward, coins, paid, bonus, day, left, tasks }`（領完的餘額與新的任務清單）。還沒完成 → 409「這個任務還沒完成」；今天領過 → 409「這個任務今天已經領過了」；沒有這個任務 → 404 |

還沒執行 `20261207_warmth_tasks.sql` 時，兩條都回 503 `{ "code": "no_tasks" }`。

三個任務（都是後端自己查得到的事）：

| id | 任務 | 怎麼算完成 | 預設獎勵 |
| --- | --- | --- | --- |
| `checkin` | 每日簽到 | 今天打開錢包就能領，一天一次 | 100 |
| `chat` | 用餘溫官方聊 10 句 | 今天（台北時間）用官方對話送出的句數：`warmth_charges` 裡 `chat`、`adv` 的筆數，加上用虹幣付的那幾句（`warmth_coin_tx` 的 `chat:` 紀錄，整筆退回的不算）。自己接的 API 不經過後端，不算 | 150 |
| `streak` | 連續簽到 7 天 | 連續 7 天都領了每日簽到，第 7 天可以領；領完從頭再數，中間斷一天也從頭數 | 500 |

- 獎勵是**贈送虹幣**，明細的類別是 `task`（商城顯示「每日任務」），`ref` 是 `task:<那一天>:<id>`。
- **不會重複領**：`warmth_task_claims` 的主鍵是（帳號、那一天、任務）；`warmth_task_claim()` 在同一個交易裡先寫「領過了」（`on conflict do nothing`），寫得進去才進帳，其中一步失敗就都不算。同時送兩次只有一次成功。另外 `warmth_coin_tx` 對 `kind = 'task'` 有（帳號、ref）唯一索引當第二道保險。
- 每天台北時間 0 點重新開始，和每日額度同一條線。
- **調獎勵不用改程式**：`warmth_config` 加一列 `key = 'tasks'`（函式每分鐘讀一次；沒有這一列就用上表的預設）：

```sql
insert into public.warmth_config(key, value)
values ('tasks', '{"checkin":{"reward":100},"chat":{"reward":150,"goal":10},"streak":{"reward":500,"days":7}}'::jsonb)
on conflict (key) do update set value = excluded.value, updated_at = now();
-- 某一項加 "off": true（或 reward 設 0）就不出現；整個設成 '{"off":true}' 全部關掉。
-- 範圍：reward 0～100000、goal 1～200、days 2～30，超過會被拉回範圍內。
```

同一份 SQL 也加了 `warmth_coin_month()`：`GET /llm/wallet` 多回一個 `month: { in, out }`（這個月的收入與支出，整個月加總，不受明細筆數限制；退回的虹幣算在支出裡扣掉，不算收入）。沒執行那份 SQL 時 `month` 是 `null`，商城改用明細自己加。

## 正式販售前要做的

- **SQL**：這一版加了第五批（贈送虹幣、退回、新人禮、消費上限），在 SQL Editor 重新執行整個 `20261202_warmth_billing.sql` 即可（可以重複執行）。
- **每日任務**：要重新部署 `index.ts`，並執行 `20261207_warmth_tasks.sql`。這一段只在本機的 PostgreSQL 與模擬的 PostgREST 上驗過（重複領、同時領、權限、連續天數），**還沒在正式的 Supabase 專案上跑過**；上線後先用自己的帳號領一次、連點兩次，確認明細只多一筆。簽到每天送 100 虹幣（加上聊天 150、每七天 500），一個人開很多帳號就能一直領，和新人禮同一個問題；覺得太多就用上面的 `tasks` 設定調低或關掉。
- 新人見面禮（3,500 贈送虹幣＋通話各 60 秒＋紀念徽章）：有同裝置、同網路的限制（20261210），但一個人換裝置、換網路開很多帳號還是能領；量大了要加手機驗證之類的限制。
- **算成本**：用你選的模型，實際聊滿一天（尤其無垠日卡的 500 點）看花多少錢。點數規則和額度在 `index.ts` 頂端，改完重新部署即可。
- 退款：在支付寶／微信／Stripe 退款後，記得到 Table Editor 把對應的會員、虹幣改回來（目前不會自動扣回）。
- 商城裡的支付寶、微信支付標誌是照營運方提供的商標圖描成向量（在 `os/store.js` 的 `PAYMARK`）；正式上線前可以換成兩家官方品牌資源的標誌檔，並照它們的品牌規範使用。
- 支付寶、微信官方付款在這裡只用自己產生的測試金鑰和模擬的付款平台驗過簽章與流程，**還沒在真的商戶帳號上跑過**：先用支付寶沙箱、微信的小額真實訂單各試一次（包括電腦掃碼、手機上的「打開支付寶付款」、存圖後從相簿掃）。
- 「虹幣錢包」App 裡的虹幣是本機的遊戲幣（送角色禮物用），和帳號虹幣分開；要不要合併還沒決定。
- 「主動訊息」目前算在基礎聊天裡；「語音分鐘」「AI 生圖」走另外的服務，還沒計量。

## 官方語音預留與錢包快照

1. 在隔離環境先核對 `20261202_warmth_billing`、`20261207_warmth_tasks`、`20261213_warmth_chat_quota`、`20261228_warmth_daily_coins` 及既有後續遷移。備份現行函式定義與帳務資料。先套用 [20270107_warmth_voice_reservations.sql](../../migrations/20270107_warmth_voice_reservations.sql)，再部署本版 `llm`，最後更新網頁和快取。SQL 可重跑。請勿清表或重算既有餘額。
2. 大表可獨立評估[帳號流水索引](../../sql/wallet-recent-index.sql)。`CREATE INDEX CONCURRENTLY` 要在交易區塊外單獨執行。先確認可用磁碟、長交易及同名索引的 `pg_index.indisvalid`。建立後重查有效性與實際計畫，若中斷留下無效索引，先由資料庫管理者處理，不能只依賴 `IF NOT EXISTS`。
3. `WARMTH_ELEVEN_KEY` 僅存在於服務端。沿用 `WARMTH_VOICE_RC` 預設每句 250 虹幣及 `WARMTH_VOICE_DAILY` 預設每帳號台北日 20,000 字。配置須為正整數，無法核對時暫停官方語音。`WARMTH_VOICE_TIMEOUT_MS` 預設 90,000，範圍 100 到 120,000 毫秒。這是文字轉語音的路徑，通話費率另計。
4. 狀態回傳 `voiceReceipts: true` 時，每次有意發起的語音請求使用一個 UUID v4，設為 `x-warmth-voice-id`。換證和同一操作的重送沿用此編號。重複請求回 409，已處理的音訊不會重新傳送。沒有編號的舊客戶端由服務端逐次建立，無法辨識兩次獨立傳送是否為同一操作。上游成功而付款狀態未確認時先查錢包，避免重送。
5. `GET /llm/wallet?limit=200` 在一筆交易內處理過期、語音回收、餘額和最近明細。`voiceRecovery.released` 是這一次讀取釋放的筆數，`pending` 是仍在處理的筆數。回收暫時無法確認時，舊版相容回傳 `null`，暫時性資料庫失敗則回 503。`/limits` 無法核對的個別用量為 `null`，不能當成零。
6. 語音預留超過五分鐘會在後續讀取錢包或新語音請求時回收，每次最多 24 筆。無流量帳號需要由受信任的服務端在期限後對該帳號呼叫 `warmth_voice_recover`，確認無逾時預留。這版沒有安裝定時工作。新語音請求每次清理最多 64 筆超過七天且已結案的臨時資料，永久扣款和退款流水仍保留。嚴禁把服務角色金鑰交給客戶端。

**回滾**　停止新增語音請求，讓執行中的請求結束，再核對到期預留、退款筆數和餘額。回復先前的應用與網關、更新快取版號。保留帳本、收據、限制與額度資料，舊版未提供相同的語音防重能力，驗收前維持官方語音停用。必要時在備份副本驗證先前版本的函式定義並逐一還原，避免整庫回退遺失後續交易。
