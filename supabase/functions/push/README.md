# 推播（Supabase Edge Function「push」）

讓「餘溫關著也收得到 TA 的訊息」：

- 餘溫開著的時候，頁面把接下來 TA 會找妳的時間排上來（只有時間、角色名字，例如「沈硯傳了一則訊息」）。
- 到點由這支函式送通知；妳點開餘溫，TA 才在頁面裡把那則訊息說出來（照原本的主動訊息規則：勿擾、說過晚安、每天上限都照算）。
- **沒有模型金鑰、不叫模型、不存對話內容。** 通知只寫「沈硯傳了一則訊息」；妳自己設的提醒，開了「通知顯示預覽」才會帶上提醒的字。
- iPhone／iPad 要先把餘溫「加入主畫面」、從主畫面打開，才收得到（iOS 16.4 以後）。Android 的 Chrome 直接可以。

## 部署（在 Supabase 後台貼上，不用裝任何東西）

1. 打開 [Supabase 後台](https://supabase.com/dashboard) → 餘溫的專案（`lsgxrixqabdtlabjqyuz`）→ 左邊 **Edge Functions**。
2. **Deploy a new function** → **Via Editor**，名稱填 `push`，把 [`index.ts`](./index.ts) 整個貼上，按 **Deploy function**。
3. 打開這個函式的設定，把 **Enforce JWT Verification** 關掉（登入在函式裡自己檢查；每分鐘的排程也不用帶登入）。
4. 正式站可在 GitHub Actions 的「餘溫推送通知」選 main，執行 `install`，等待推送與排程驗證。若要手動安裝，請到左邊 **SQL Editor** → New query，把 [`supabase/sql/push.sql`](../../sql/push.sql) 整份貼上、按 **Run**。會建三張資料表、每分鐘一次的排程、一組只存在資料庫裡的內部密語。
   - 如果說找不到 `pg_cron` 或 `pg_net`：到 **Database → Extensions** 把這兩個打開，再 Run 一次。
5. 檢查：瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/push>，看到 `"ready":true` 就好了。
6. 回到餘溫 → 設定 → 這台手機 → 打開「關著也收得到 TA 的訊息」→ 按「送一則試試」。

指令版（電腦有 Node.js）：

```bash
npx supabase login
npx supabase functions deploy push --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

## 金鑰

**不用設定任何金鑰。** 函式第一次啟動時自己產生一組 VAPID 金鑰（推播服務用來認出「這是餘溫送的」），私鑰只存在妳的 Supabase 資料庫（`warmth_kv`，網頁讀不到）。

想自己指定才到 Edge Functions → Secrets 加：

| 名稱 | 說明 |
| --- | --- |
| `VAPID_PUBLIC_KEY`、`VAPID_PRIVATE_KEY` | base64url，和 `npx web-push generate-vapid-keys` 產生的格式一樣。換了金鑰，每台裝置要重新開一次通知 |
| `VAPID_SUBJECT` | 預設 `https://watermelon0307.github.io` |
| `PUSH_ORIGINS` | 允許呼叫的網站，逗號分隔（預設 `https://watermelon0307.github.io`；`localhost` 一律允許，方便測試） |
| `PUSH_HOSTS` | 額外允許的推播服務主機（預設只送 Google、Apple、Mozilla、Microsoft 的推播服務，不替人打任意網址） |
| `WARMTH_USERS`（或 `PUSH_USERS`） | 只讓這些帳號用（Supabase 使用者 id，逗號分隔）。沒填＝任何登入的帳號都能用。inbox 函式看同一個設定 |

防灌爆（任何人都能註冊帳號）：每個帳號最多 10 台裝置的訂閱（多的刪最舊的）、每台最多排 30 則；`tick` 一輪最多送 100 則，其餘下一分鐘再送；推播服務回 401／403、或連續失敗 5 次的訂閱會刪掉。推播的 `Topic` 標頭不加密，所以只送雜湊。

## 資料

| 資料表 | 存什麼 | 存多久 |
| --- | --- | --- |
| `warmth_push_subs` | 哪台裝置收通知：推播服務給的網址與公開金鑰、帳號、裝置代號 | 到她關掉通知；推播服務說失效（404／410）就自動刪 |
| `warmth_push_queue` | 什麼時候跳哪一則：標題、「沈硯傳了一則訊息」、要打開哪段聊天 | 送出後 7 天清掉；到點 30 分鐘還沒送出去就取消 |
| `warmth_kv` | VAPID 金鑰及最近一筆排程請求編號 | 金鑰保留，請求編號每分鐘覆蓋 |

全部開 RLS 而且不給任何 policy：網頁讀寫不到，只有這支函式用服務金鑰能碰。帳號刪掉時一起刪（`on delete cascade`）。

## 路由

| 方法 | 路徑 | 誰 | 做什麼 |
| --- | --- | --- | --- |
| GET | `/push` | 任何人 | `{ ok, ready, vapidPublicKey }` |
| POST | `/push/subscribe` | 登入 | `{ deviceId, subscription }` 存訂閱 |
| POST | `/push/unsubscribe` | 登入 | `{ deviceId }` 刪訂閱與這台還沒送的 |
| PUT | `/push/schedule` | 登入 | `{ deviceId, items }` 整批取代這台還沒送的（最多 30 則、48 小時內、內文 120 字內） |
| POST | `/push/test` | 登入 | 現在送一則測試 |
| POST | `/push/tick` | pg_cron | 標頭 `x-warmth-cron` 要等於資料庫裡的密語 |

## 測試

```bash
node supabase/functions/push/push_test.ts
```

不連網、不用真的 Supabase：RFC 8291 附錄 A 的加密範例逐位元組比對、自己當瀏覽器解密、VAPID 簽章驗證，
再用假的資料庫與假的推播服務把每個路由跑一遍（登入、來源、排程取代、到點送、404／410 刪訂閱、密語）。

## 已知限制

- 真的推播服務（Apple、Google）有沒有收下、手機有沒有跳，只能在真機上確認。
- 華為瀏覽器、純鴻蒙的推播服務主機沒驗證過，預設不送；確認之後把主機加進 `PUSH_HOSTS`。
- 有些 Android 品牌會把瀏覽器的背景關掉，通知可能晚到；這是手機那邊的設定。
