# 手機號／微信／QQ 登入（Edge Function「auth」）

郵箱登入本來就有（Supabase Auth）。這支函式補上手機號（中國 +86、香港 +852、台灣 +886）、微信、QQ，
登入後拿到的是同一種 Supabase 登入狀態，其他功能不用改。

**現況：程式寫好、離線測試通過，但還沒部署，也沒有任何一家的正式金鑰。**
在你完成下面的步驟之前，登入頁的手機號／微信／QQ 會顯示「還沒開通，請先用郵箱登入」。

## 一、部署（大約十分鐘）

1. Supabase 後台 → SQL Editor → 貼上 `supabase/sql/auth.sql` 整份 → Run（可以重複執行）。
2. 部署函式：

   ```bash
   npx supabase functions deploy auth --project-ref <你的專案代號> --no-verify-jwt
   ```

3. 後台 → Edge Functions → auth → Secrets，照下面各節填。**沒填的登入方式就是沒開**，不會壞。
4. 打開 `https://<專案>.supabase.co/functions/v1/auth`，會看到目前開了哪些：

   ```json
   { "ok": true, "ready": true, "phone": { "regions": ["86"] }, "wechat": { "on": false }, "qq": { "on": false } }
   ```

金鑰只填在 Supabase 的 Secrets 裡，**不要寫進任何檔案、不要提交、不要貼到對話裡**。

## 二、手機簡訊

先用 `SMS_PROVIDER=log` 測流程：不會真的發簡訊，驗證碼寫在函式的 Logs 裡。

| 區域 | 建議 | 你要準備的 |
|---|---|---|
| 中國 +86 | 阿里雲或騰訊雲 | 企業或個體工商戶實名、**審核通過的簽名與範本**（個人帳號目前很難過審）|
| 香港 +852、台灣 +886 | Twilio，或阿里雲／騰訊雲的國際簡訊 | Twilio 帳號與號碼（或 Messaging Service）；國際簡訊每則比較貴 |

- 分開指定：`SMS_ROUTE=86:aliyun,852:twilio,886:twilio`
- 阿里雲：`ALIYUN_ACCESS_KEY_ID`、`ALIYUN_ACCESS_KEY_SECRET`、`ALIYUN_SMS_SIGN`、`ALIYUN_SMS_TEMPLATE`（範本變數名預設 `code`）
- 騰訊雲：`TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`、`TENCENT_SMS_APPID`、`TENCENT_SMS_SIGN`、`TENCENT_SMS_TEMPLATE`
- Twilio：`TWILIO_ACCOUNT_SID`、`TWILIO_AUTH_TOKEN`、`TWILIO_FROM`（或 `TWILIO_MESSAGING_SERVICE_SID`）
- 建議同時開 Cloudflare Turnstile（`TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET`），擋機器人刷簡訊。

內建的限制：同一個號碼 60 秒一則、一小時 5 則、一天 10 則；同一個 IP 一小時 10 則、一天 30 則；
全站一天 `SMS_DAILY_MAX`（預設 500）則。驗證碼 5 分鐘有效、錯 5 次作廢。

## 三、微信

| 接法 | 用在哪 | 要申請什麼 | Secrets |
|---|---|---|---|
| 開放平台「網站應用」 | 電腦上掃微信的 QR Code | 微信開放平台帳號＋**企業認證**（年費）＋網站應用審核 | `WECHAT_WEB_APPID`、`WECHAT_WEB_SECRET` |
| 服務號（公眾平台） | 在微信裡打開網站、或用微信掃我們自己的 QR Code | **已認證的服務號**（企業主體） | `WECHAT_MP_APPID`、`WECHAT_MP_SECRET` |

- 兩種都要在後台填「授權回調域」：函式的網域（`<專案>.supabase.co`，或你自己的網域）。
- 回調網址是 `<函式網址>/oauth/cb/wechat`。
- 兩種都有、而且綁在同一個開放平台帳號下，才拿得到 unionid（同一個人兩邊登入算同一個帳號）。
- 個人身份申請不到這兩種，這一步我沒辦法代辦。

## 四、QQ

- QQ 互聯（connect.qq.com）建立「網站應用」，拿到 APP ID 與 APP Key → `QQ_APPID`、`QQ_APPKEY`。
- 需要實名的開發者，而且**網站與回調網域要有 ICP 備案**。`github.io` 和 `supabase.co` 都沒有備案，
  實務上要先有一個備案過的網域：把它指到這支函式，然後設 `AUTH_PUBLIC_BASE=https://你的網域/…`。
- 回調網址是 `<函式網址>/oauth/cb/qq`。

## 五、其他設定

| Secret | 說明 |
|---|---|
| `AUTH_ORIGINS` | 允許呼叫、登入後可以回去的網站，逗號分隔。預設 `https://watermelon0307.github.io` |
| `AUTH_SITE` | 放 `auth-return.html`（確認登入／出錯說明那一頁）的網站，預設取 `AUTH_ORIGINS` 第一個 |
| `AUTH_PUBLIC_BASE` | 函式對外的網址（有自己的網域才填）|
| `AUTH_EMAIL_DOMAIN` | 沒有郵箱的帳號在 Supabase 裡用的內部信箱網域，預設 `id.warmth.invalid`。若 Supabase 拒絕這個網域，改成你自己、不收信的子網域，並在 `yowen-auth-config.js` 加 `internalEmailDomain` |

## 六、測試

```bash
node supabase/functions/auth/auth_test.ts     # 145 項：簽名對照官方文件範例、號碼格式、發碼限制、登入、綁定、掃碼確認、偷 ticket…
```

`supabase/sql/auth.sql` 在本機的 PostgreSQL 16 跑過 39 項檢查（頻率限制、錯誤次數、權限、可重複執行）。

**沒有測過的**：真的 Supabase 專案、真的簡訊商、真的微信／QQ。第一次接上真金鑰時，請先用自己的號碼走一遍。

## 七、安全設計（改之前先看）

- 瀏覽器拿不到任何金鑰；微信／QQ 的 access token 用完就丟，不存。
- 資料表全部開 RLS、沒有任何 policy：網頁讀寫不到，只有函式用服務金鑰能碰。
- 同一台裝置的跳轉：登入完成後，一次性憑證只回到**完成授權的那個瀏覽器**（網址 `#warmth_login=`），發起的人光有 ticket 換不到登入。
- 另一台裝置掃碼：掃碼的手機會看到「哪一台裝置想登入」，要自己按「確認登入」。
- 一個手機號／微信／QQ 只能綁一個餘溫帳號；解除綁定時至少要留一種登入方式。
