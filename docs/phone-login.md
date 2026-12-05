# 手機號登入（簡訊驗證碼）

開場登入頁的「手機號」分頁、設定 › 帳號與安全的「加上／更換手機號」，都是 Supabase Auth 的手機號登入：
使用者輸入號碼 → Supabase 產生 6 位數驗證碼 → **交給我們的 `sms-hook` 函式**照國碼選簡訊服務送出 → 使用者輸入驗證碼就登入（沒有帳號就建立）。

程式都寫好了，但**預設關著**（`yowen-auth-config.js` 的 `phoneEnabled: false`，畫面上寫「即將開放」）。
照下面做完、自己用手機收到一次驗證碼之後，再把它改成 `true`。

> 簡訊每一則都要錢，也是最常被拿來盜刷的功能（有人用程式對一堆號碼一直要驗證碼，叫「SMS pumping」）。
> 下面第 5 步的保護請全部打開，再開放給內測者。

## 0. 先決定用哪家送簡訊

| 地區 | 建議 | 為什麼 |
| --- | --- | --- |
| 台灣、香港、澳門、日本、韓國、美國／加拿大、新加坡、馬來西亞 | **Twilio** | 一個帳號就能送這些地區，註冊後用信用卡儲值即可 |
| 中國大陸（+86） | **阿里雲簡訊** 或 **騰訊雲簡訊** | 送大陸號碼一般要用大陸的服務商，而且要有審核通過的「簽名」與「驗證碼範本」 |

不打算開放大陸號碼的話，只設 Twilio 就好，並把 +86 從開放清單拿掉（前端 `phoneRegions`、函式 `WARMTH_SMS_REGIONS` 兩邊都拿掉）。

### 大陸號碼要準備的（阿里雲或騰訊雲擇一）

1. 註冊帳號並完成**實名認證**。
2. 開通「短信服務」，申請**簽名**（簡訊開頭的【餘溫】那段）與**驗證碼範本**（例如「您的验证码为：${code}，请勿泄露于他人。」；騰訊雲的變數寫法是 `{1}`）。
3. 等審核通過，記下簽名、範本代碼（阿里雲 `SMS_` 開頭；騰訊雲是數字 ID，另外還有 SDK AppID）。
4. 建一把**只有簡訊權限**的子帳號金鑰（阿里雲 RAM 使用者的 AccessKey；騰訊雲 CAM 子使用者的 SecretId／SecretKey），不要用主帳號金鑰。

> **未確認：個人能不能申請簽名。** 兩家近年的規則一直收緊：簽名通常要對應到企業名稱、已備案（ICP）的網站、已上架的 App 或註冊商標。
> 只有個人實名、又沒有備案網站或上架 App 的話，很可能審不過。請以兩家官網「短信簽名審核規範」的最新說明為準。
> 用 Twilio 送大陸號碼技術上可以，但送達率不穩、可能被當成垃圾簡訊，也可能要另外登記，不建議當正式方案。

## 1. 資料庫

SQL Editor 執行 [`supabase/migrations/20261223_warmth_sms.sql`](../supabase/migrations/20261223_warmth_sms.sql)（或用 GitHub Actions「後端部署」的 migrations：apply）。
它建一張 `warmth_sms_sends`：只存號碼的**雜湊**、地區、服務商、成功與否，48 小時後自動清掉，用來算每個號碼與全站的上限。

## 2. 部署 `sms-hook` 函式

GitHub Actions「後端部署（Supabase）」→ functions 填 `sms-hook`（`all` 也包含它）。手動的話：

```bash
npx supabase functions deploy sms-hook --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

要 `--no-verify-jwt`：Supabase Auth 呼叫它時帶的是**簽名**（Standard Webhooks），不是使用者的登入憑證；簽名在函式裡驗。
打開 `https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/sms-hook`，會看到哪些服務商設定好了（只有 true／false，不會顯示金鑰）。

## 3. 打開 Supabase 的手機號登入

Supabase 後台 → **Authentication**：

1. **Sign In / Providers → Phone**：打開 **Enable Phone provider**。
   - **SMS OTP Length**：`6`（畫面是 6 格）。
   - **SMS OTP Expiry**：建議 `600`（10 分鐘）。
   - 這頁要選一個 SMS provider：如果你**只用 Twilio、不用我們的函式**，在這裡填 Twilio 的資料就完成了（跳過第 4 步的 Hook，但第 5 步的保護一樣要做；這樣就沒有地區白名單與每個號碼的上限，只靠 Supabase 自己的上限）。
2. **Hooks → Send SMS hook**（要用我們的函式時）：
   - 類型選 **HTTPS**，網址填 `https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/sms-hook`。
   - 按 **Generate secret**，把產生的那串（`v1,whsec_…`）存到 **Edge Functions → Secrets** 的 `SEND_SMS_HOOK_SECRETS`。
   - 未確認：開了 Send SMS hook 之後，Phone provider 那頁是否還要求填一個 SMS provider。如果後台要求，隨便選一個不填金鑰的即可，實際發送走 Hook。
3. **Rate Limits**：「SMS messages sent per hour」設一個你付得起的數字（例如 30～100）；這是全專案每小時的上限。

## 4. 簡訊服務的 Secrets（Edge Functions → Secrets；這裡只列名稱）

| 名稱 | 說明 |
| --- | --- |
| `SEND_SMS_HOOK_SECRETS` | 第 3 步產生的 Hook 密鑰（換密鑰時可以先放新舊兩把，用空白隔開） |
| `WARMTH_SMS_REGIONS` | 選填：開放的國碼（預設 `+886,+852,+853,+86,+81,+82,+1,+65,+60`），要和前端 `phoneRegions` 一致 |
| `WARMTH_SMS_ROUTES` | 選填：國碼走哪家，例如 `+86=aliyun,*=twilio`（預設：+86 走阿里雲，沒設阿里雲就騰訊雲；其他走 Twilio） |
| `WARMTH_SMS_PER_NUMBER_HOUR`、`WARMTH_SMS_PER_NUMBER_DAY`、`WARMTH_SMS_PER_HOUR` | 選填：每個號碼每小時（預設 5）、每天（預設 10）、全站每小時（預設 300）最多幾則 |
| `WARMTH_SMS_TEXT` | 選填：Twilio 的簡訊內容，`{code}` 會換成驗證碼 |
| `TWILIO_ACCOUNT_SID`、`TWILIO_AUTH_TOKEN` | Twilio 帳號 |
| `TWILIO_MESSAGING_SERVICE_SID` 或 `TWILIO_FROM` | 二選一：Messaging Service（建議，Twilio 會幫你挑號碼）或一個發送號碼 |
| `ALIYUN_SMS_ACCESS_KEY_ID`、`ALIYUN_SMS_ACCESS_KEY_SECRET` | 阿里雲 RAM 子帳號的金鑰 |
| `ALIYUN_SMS_SIGN_NAME`、`ALIYUN_SMS_TEMPLATE_CODE` | 審核通過的簽名、驗證碼範本代碼 |
| `ALIYUN_SMS_TEMPLATE_PARAM` | 選填：範本裡驗證碼的變數名（預設 `code`） |
| `TENCENT_SMS_SECRET_ID`、`TENCENT_SMS_SECRET_KEY` | 騰訊雲 CAM 子使用者的金鑰 |
| `TENCENT_SMS_SDK_APP_ID`、`TENCENT_SMS_SIGN_NAME`、`TENCENT_SMS_TEMPLATE_ID` | 簡訊應用的 SDK AppID、簽名、範本 ID |
| `TENCENT_SMS_TEMPLATE_ID_INTL`、`TENCENT_SMS_REGION` | 選填：國際／港澳台範本 ID（用騰訊雲送 +86 以外時要）、地域（預設 `ap-guangzhou`） |

所有金鑰只放在 Supabase Secrets；網頁、App、GitHub 都看不到。函式不記錄驗證碼與金鑰，記錄裡的號碼一律遮住中間（`+886 9•• ••• 678`）。

## 5. 防盜刷（請全部打開）

1. **地區白名單**：前端 `yowen-auth-config.js` 的 `phoneRegions`、函式的 `WARMTH_SMS_REGIONS`，只留真的要開放的地區。函式另外會擋「不像手機號」的號碼（市話、特殊號碼常被拿來盜刷）。
2. **每個號碼與全站的上限**：函式的三個 `WARMTH_SMS_PER_*`；Supabase 的「SMS messages sent per hour」。
3. **真人確認（CAPTCHA）**：
   - 到 Cloudflare Turnstile（免費）或 hCaptcha 建一個站點，網域填 `watermelon0307.github.io`。
   - Supabase → **Authentication → Attack Protection → Enable CAPTCHA protection**，選同一家，貼上 **secret key**（只放這裡）。
   - `yowen-auth-config.js` 的 `captcha` 填 `{ provider: "turnstile", siteKey: "…" }`（site key 是公開的，可以放前端）。
   - 注意：Supabase 的 CAPTCHA 一打開，**所有**登入（郵箱驗證碼、密碼、忘記密碼、手機號）都要通過真人確認；程式都會自動帶上，不用另外改。
   - 未確認：App（Android／iOS）裡的網址是 `https://localhost`、`capacitor://localhost`。Turnstile、hCaptcha 都要在站點的網域清單加上 `localhost` 才可能通過，而 iOS 的 `capacitor://` 是否能通過要在真機上試。App 先不開 CAPTCHA 的話，Supabase 端也不能開（它是全專案一起生效）——這種情況請先只靠 1、2 兩項，或等真機確認後再開。
4. **前端冷卻**：送出後 60 秒才能重送（畫面上有倒數）。
5. 在服務商後台設**每日花費上限／低餘額通知**（Twilio 的 Usage Triggers、阿里雲與騰訊雲的「發送頻率／每日上限」設定）。

## 6. 打開前端，自己試一次

1. `yowen-auth-config.js` 改 `phoneEnabled: true`（`phoneRegions` 留要開放的地區）。
2. 推上 `main`，開場登入頁的分頁會變成「郵箱驗證碼｜密碼登入｜手機號」。
3. 用自己的號碼登入一次、到設定 › 帳號與安全加上／更換手機號一次，確認收得到。

## 大概要花多少錢（約略，請以官網價格為準）

| 服務商 | 約略單價 | 價格頁 |
| --- | --- | --- |
| 阿里雲簡訊（大陸） | 約 ¥0.04～0.05／則（買套餐更便宜） | <https://www.aliyun.com/product/sms> |
| 騰訊雲簡訊（大陸） | 約 ¥0.04～0.05／則（買套餐更便宜） | <https://cloud.tencent.com/product/sms> |
| Twilio | 依國家差很多：美國約 US$0.01 上下（另加電信附加費），台灣、日本、香港大約 US$0.05～0.10 | <https://www.twilio.com/en-us/sms/pricing> |

以上數字是撰寫時的大概範圍，**未逐一核對**，實際以各家價格頁為準。

## 使用者看到的

- 開場登入頁：「手機號」分頁，地區選單（台灣、香港、澳門、中國大陸、日本、韓國、美國／加拿大、新加坡、馬來西亞，照 `phoneRegions`），照當地習慣輸入（`0912 345 678`、`090-1234-5678` 都可以）。
- 號碼在畫面上一律遮住中間；只有手機號的帳號，設定裡會溫和地建議「加上郵箱」（換號碼或收不到簡訊時還能找回帳號）。
- 錯誤說法：發送太頻繁、號碼格式不對（說明當地格式）、這個地區還不能收、驗證碼不對或過期、簡訊沒發出去（請先用郵箱登入）。
- App 裡不用另外設定（驗證碼不需要跳回 App），驗證碼欄位有 `autocomplete="one-time-code"`，iPhone 會在鍵盤上方建議簡訊裡的驗證碼。

## 程式在哪裡

- 前端：`yowen-supabase.js`（號碼格式、`sendPhoneCode`／`verifyPhoneCode`／`changePhone`／`verifyPhoneChange`、錯誤說法）、`yowen-captcha.js`（真人確認，只在需要時載入）、`intro/index.html` 與 `intro/auth-more.js`（開場的手機號分頁）、`os/account.js`（帳號與安全）。
- 後端：`supabase/functions/sms-hook/`（測試：`node supabase/functions/sms-hook/sms_test.ts`，簽名演算法對照阿里雲、騰訊雲與 Standard Webhooks 文件裡的範例）、`supabase/migrations/20261223_warmth_sms.sql`。
- 移除手機號走 `account` 函式的 `POST /account/phone/remove`（帳號要還有驗證過的郵箱）。
