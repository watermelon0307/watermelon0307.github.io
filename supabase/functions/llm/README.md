# 餘溫官方對話服務（Supabase Edge Function「llm」）

讓使用者不用自己準備 API 金鑰就能聊天：**你的模型金鑰只放在 Supabase 的 Secrets**，瀏覽器、GitHub 上都看不到。
每個登入的帳號每天有額度，用完就要等隔天，或開會員、買日卡。

- 免費（初見）：每天 **30 點**對話。一句 1 點；這句超過 150 字，每多 250 字再 +1（最多 +3）；附圖 +1。
- 六級會員與 24 小時日卡的額度在 [`index.ts`](./index.ts) 的 `PLANS`（商城頁面讀的也是這份）。
- 記憶整理、多角色（群聊、圓桌、辯論、狼人殺）、社交生成（朋友圈、論壇、日記）各有自己的次數，不扣聊天點數。
- 模型出錯、一個字都沒回的那次會退點；App 自己重試同一句不會重複扣。
- 用戶自己接的 API 金鑰不經過這裡，不扣點。

## 一、建資料表（只做一次）

Supabase 後台 → **SQL Editor** → 把 [`../../migrations/20261202_warmth_billing.sql`](../../migrations/20261202_warmth_billing.sql) 整份貼上 → **Run**。
（可以重複執行，不會清掉資料。）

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
| `WARMTH_MAX_TOKENS` |  | 每次回覆上限，預設 1200 |
| `WARMTH_PER_MIN` |  | 每個帳號每分鐘最多幾次請求，預設 20 |
| `WARMTH_ADMIN_TOKEN` |  | 管理員代碼（24 字以上，自己亂打一串）。設了才能手動開通會員、完成訂單 |
| `WARMTH_PAY_NOTE` |  | 付款說明，下單後顯示給使用者，例如「加客服微信 xxx，備註訂單代碼」 |
| `WARMTH_ORIGINS` |  | 允許呼叫的網站，預設 `https://watermelon0307.github.io` |
| `STRIPE_SECRET_KEY` |  | 有設定就開放線上付款（見第四節） |
| `STRIPE_WEBHOOK_SECRET` |  | Stripe Webhook 的簽章密鑰 |
| `STRIPE_METHODS`、`STRIPE_CURRENCY`、`STRIPE_RATE` |  | 付款方式、收款幣別、匯率 |
| `WARMTH_SITE_URL` |  | 付款完回到哪裡，預設 `https://watermelon0307.github.io/` |

設好不用重新部署。用瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/llm>：看到 `"ready":true` 就好了。

之後**新帳號第一次登入、還沒接任何模型時，會自動用「餘溫官方」**；已經接了自己模型的人不會被換掉（他們可以在「設定 → AI 與語音」或「餘溫商城 → 我的」改用官方）。

## 四、充值與線上付款（Stripe）

商城的「充值」分頁：¥1、6、30、68、128、328、648 七個方案，1 元＝500 虹幣（沒有加贈）。虹幣存在後端（`warmth_wallets`），可以拿來開通會員、日卡、買素材，素材一樣永久解鎖。

**要真的收錢，接 Stripe**（個人也能開戶；支援卡、支付寶、微信支付）：

1. 到 <https://dashboard.stripe.com> 開帳號、完成驗證，在 Settings → Payment methods 打開 **Alipay**、**WeChat Pay**（看你的國家能開哪些）。
2. Developers → API keys：複製 **Secret key**（`sk_live_…`，測試時用 `sk_test_…`）→ Supabase Secrets 加 `STRIPE_SECRET_KEY`。
3. Developers → Webhooks → Add endpoint：
   - 網址：`https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/llm/stripe-webhook`
   - 事件：`checkout.session.completed`、`checkout.session.async_payment_succeeded`
   - 建好後複製 **Signing secret**（`whsec_…`）→ Secrets 加 `STRIPE_WEBHOOK_SECRET`。
4. 你的 Stripe 帳號不能收人民幣的話：`STRIPE_CURRENCY` 設成你的幣別（例如 `cad`），`STRIPE_RATE` 設 1 元人民幣換多少（例如 `0.19`）。沒開的付款方式要從 `STRIPE_METHODS` 拿掉（預設 `card,alipay,wechat_pay`）。

設好之後：使用者按「充值」→ 跳到 Stripe 的付款頁 → 付完回到餘溫，商城自動顯示「到帳了」。後端只在**簽章正確、金額和幣別都對得上**時才入帳；Stripe 重送同一個通知不會重複入帳。

先用 `sk_test_…` 測試：Stripe 的測試卡號 `4242 4242 4242 4242`，到期日任意未來日期。

## 五、收款與開通（沒有接 Stripe 時）

線上付款（微信支付、支付寶、App 內購）需要商戶帳號，這一版**還沒有接**。現在的流程：

1. 使用者在「餘溫商城」下單 → 拿到訂單代碼（例如 `W26J5MFY`），看到 `WARMTH_PAY_NOTE` 的付款說明。
2. 你收到款之後，完成訂單（會自動開通會員、日卡或素材）：

```bash
curl -X POST https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/llm/admin/fulfill \
  -H "x-admin-token: 你的管理員代碼" -H "content-type: application/json" \
  -d '{"code":"W26J5MFY"}'
```

直接送會員或虹幣（不經過訂單）：

```bash
# 星語月費 30 天
-d '{"email":"someone@example.com","tier":"premium","term":"month"}'   # 網址換成 /admin/grant
# 無垠日卡 24 小時
-d '{"email":"someone@example.com","pass":"infinity"}'
# 指定天數
-d '{"email":"someone@example.com","tier":"pro","days":7}'
# 送 5,000 虹幣（例如補償）
-d '{"email":"someone@example.com","coins":5000,"note":"補償"}'
```

訂單與會員也可以在 Supabase 後台的 Table Editor 看（`warmth_orders`、`warmth_members`、`warmth_usage`）。

## 正式販售前要做的

- **算成本**：用你選的模型，實際聊滿一天（尤其無垠日卡的 500 點）看花多少錢。點數規則和額度在 `index.ts` 頂端，改完重新部署即可。
- 退款：在 Stripe 後台退款後，記得到 Table Editor 把對應的會員、虹幣改回來（目前不會自動扣回）。
- 「虹幣錢包」App 裡的虹幣是本機的遊戲幣（送角色禮物用），和帳號虹幣分開；要不要合併還沒決定。
- 「主動訊息」目前算在基礎聊天裡；「語音分鐘」「AI 生圖」走另外的服務，還沒計量。
