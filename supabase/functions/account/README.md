# 帳號（Supabase Edge Function「account」）

讓使用者在 App 裡自己刪除帳號（App Store、Google Play 都要求要有）。入口：設定 → 帳號與錢包 → 帳號與安全 → 刪除帳號。

## 刪除時會發生什麼

| | 內容 |
| --- | --- |
| 刪掉 | 登入帳號本身、會員與額度、虹幣錢包與進出紀錄、已解鎖素材、消費上限、每日任務、身分（小號）、雲端存檔清單與檔案（`warmth-saves`）、錄音室的檔案（`studio`）、角色庫裡自己發布的角色、推播與捷徑收件匣的裝置、錯誤回報、手機簡訊的發送紀錄 |
| 匿名保留 | 已付款（或付款等確認中）的訂單、創作者商城的成交與帳本：帳號 id、付款人備註清空，只留金額、品項、時間、付款管道與編號（會計與法律需要） |
| 先不能刪 | 創作者還有可提現的收入、或提現處理中：先處理完款項 |
| 這台裝置 | 由 App 決定：使用者可以勾「也清掉這台裝置上的資料」；沒勾的話，這台的聊天紀錄留在這台，但帳號層級的東西（登入、錢包快取）一定清掉 |

只有本人能刪：要帶登入憑證，而且是「剛剛用驗證碼驗證過」的憑證（JWT 的 `amr` 裡有 10 分鐘內的 `otp`／`magiclink`／`recovery`／`email_change`；用密碼登入或自動續期的不算）。App 會先寄一封驗證碼（或傳簡訊）給本人，輸入後才送出刪除。

可以重複呼叫：做到一半失敗（例如 Storage 暫時出錯），再按一次會接著做完；帳號已經刪掉了再呼叫，回 `{ ok: true, already: true }`。

## 部署

1. SQL Editor 執行 [`supabase/migrations/20261222_warmth_account_delete.sql`](../../migrations/20261222_warmth_account_delete.sql)（可以重複執行）。
2. 部署函式，**不要**讓閘道檢查 JWT（登入在函式裡自己檢查）：

   ```bash
   npx supabase functions deploy account --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
   ```

   或用 GitHub Actions「後端部署（Supabase）」，functions 填 `account`（`all` 也包含它）。
3. 檢查：打開 `https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/account`，看到 `{"ok":true,"v":1}`。

不用另外設金鑰（`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY` 由 Supabase 自動提供，只在函式裡用）。選填：

| 名稱 | 說明 |
| --- | --- |
| `WARMTH_ORIGINS` | 允許呼叫的網站，逗號分隔（預設 `https://watermelon0307.github.io`；localhost 與 App 內的 `capacitor://localhost`、`https://localhost` 一律允許） |
| `WARMTH_REAUTH_SEC` | 驗證碼驗證後多久內可以刪除（秒，預設 600） |

## 測試

```bash
node supabase/functions/account/account_test.ts
```
