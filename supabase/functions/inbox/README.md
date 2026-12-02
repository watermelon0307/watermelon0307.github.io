# 捷徑收件匣（Supabase Edge Function「inbox」）

iPhone 的「捷徑」App 叫不醒網頁版餘溫（網頁在背景不會跑），所以捷徑把東西先丟到這裡，妳打開餘溫時 TA 就收到：

- **背面輕點兩下 → 截圖給 TA 看**：截圖送進來，打開餘溫時 TA 用妳原本的模型看圖、說一句。
- **分享選單「給 TA 看」**：抖音、小紅書的分享連結、照片、文字送進來。
- **收到 iMessage 時**：那則訊息送進來，TA 幫妳想幾種回法，妳自己複製去回（不會替妳傳）。
- **打開抖音／小紅書時**：記下時間；用超過妳設定的分鐘數，TA 傳通知提醒妳放下手機（要先開「關著也收得到 TA 的訊息」，也就是 `push` 函式）。關掉 App 時那則提醒自動取消。

**這裡沒有模型金鑰、不叫模型、不看內容。** 東西只存到妳打開餘溫為止（交給 TA 就刪），沒打開的 72 小時後自動刪。

## 部署（在 Supabase 後台貼上，不用裝任何東西）

1. 打開 [Supabase 後台](https://supabase.com/dashboard) → 餘溫的專案（`lsgxrixqabdtlabjqyuz`）→ 左邊 **Edge Functions**。
2. **Deploy a new function** → **Via Editor**，名稱填 `inbox`，把 [`index.ts`](./index.ts) 整個貼上，按 **Deploy function**。
3. 打開這個函式的設定，把 **Enforce JWT Verification** 關掉（捷徑帶的是我們自己的權杖，不是登入憑證；登入在函式裡自己檢查）。
4. 左邊 **SQL Editor** → New query，把 [`supabase/sql/inbox.sql`](../../sql/inbox.sql) 整份貼上、按 **Run**。會建三張資料表和一個每小時清掉過期東西的排程。
   - 說找不到 `pg_cron`：到 **Database → Extensions** 把它打開，再 Run 一次。
   - 要「放下手機」的通知，[`push.sql`](../../sql/push.sql) 也要執行過（見 [push 函式的說明](../push/README.md)）。
5. 檢查：瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/inbox>，看到 `"ready":true` 就好了。
6. 回到餘溫 → 設定 → 這台手機 → 捷徑與收件匣 → 打開收件匣 →「替這台 iPhone 產生權杖」，照頁面上的步驟建捷徑。

指令版（電腦有 Node.js）：

```bash
npx supabase login
npx supabase functions deploy inbox --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

## 權杖

- 在餘溫「捷徑與收件匣」產生，`wmt_` 開頭，**只顯示這一次**，拷貝貼進捷徑的「取得 URL 內容」標頭 `Authorization: Bearer wmt_…`。
- **只能寫**：拿到權杖的人只能往收件匣塞東西（有流量上限），看不到妳任何東西。
- 資料庫只存它的 SHA-256；一鍵撤銷，撤銷後立刻失效。每個帳號最多 10 把（iPhone、iPad 各一把就好）。
- **不要把裝了權杖的捷徑分享給別人**（分享捷徑會連權杖一起分享出去）。真的分享了就撤銷那一把。

## 上限

| 項目 | 上限 |
| --- | --- |
| 一張圖 | 1.5 MB（捷徑先「調整影像大小」寬 1080、「轉換影像」JPEG，通常只有幾百 KB）；要是完整的圖（檔頭、檔尾都對）；HEIC 不收（模型多半看不了），請先轉 JPEG |
| 文字 | 4000 字；網址 2000 字 |
| 每把權杖 | 每分鐘 30 次、每天 300 次（`INBOX_PER_MIN`、`INBOX_PER_DAY` 可改） |
| 還沒拉的 | 最多 60 件，其中圖最多 20 張、合計 16 MB；滿了會回「先打開餘溫讓 TA 收一收」 |
| 全部帳號加起來 | 還沒拉的圖合計 96 MB（`INBOX_TOTAL_MB` 可改）；任何人都能註冊帳號，這個上限讓資料庫（免費方案 500 MB）不會被塞滿 |
| 只給自己用 | Secrets 加 `WARMTH_USERS`＝妳的 Supabase 使用者 id（Authentication → Users 那一列的 UID，多個用逗號分隔），其他帳號就產生不了權杖、也送不進來。push 函式看同一個設定 |
| 一次拉下去 | 最多 8 件、圖合計約 12 MB，剩下的頁面會接著拉 |

## 資料

| 資料表 | 存什麼 | 存多久 |
| --- | --- | --- |
| `warmth_inbox_devices` | 權杖的 SHA-256、名字（例如「我的 iPhone」）、最後一次用的時間 | 到妳撤銷；帳號刪掉時一起刪 |
| `warmth_inbox_items` | 捷徑送來還沒交給 TA 的東西（圖用 base64 存） | 交給 TA 就刪；沒拉的 72 小時後刪 |
| `warmth_inbox_nudge` | 「放下手機」的規則（哪個 App、幾分鐘、誰提醒、提醒的話）、哪個 App 什麼時候打開的 | 到妳清空 |

「放下手機」的通知排在 `warmth_push_queue`（push.sql 建的），`device_id` 留空＝妳每台開了通知的裝置都會收到；預設只寫「沈硯想跟妳說句話」，妳開了「通知顯示提醒的話」才帶那句話。

全部開 RLS 而且不給任何 policy：網頁讀寫不到，只有這支函式用服務金鑰能碰。

## 路由

| 方法 | 路徑 | 誰 | 做什麼 |
| --- | --- | --- | --- |
| GET | `/inbox` | 任何人 | `{ ok, ready }` |
| POST | `/inbox` | 權杖 | 表單或 JSON：`kind`（image／url／text／message／event）、`file`、`text`、`url`、`app`、`from`、`event`（app.open／app.close）、`src`、`to` → `{ ok, message }` |
| GET | `/inbox/items` | 登入 | 還沒拉的東西（圖是 data:URL），`more` 表示還有 |
| POST | `/inbox/items/ack` | 登入 | `{ ids }` 交給 TA 了，刪掉 |
| DELETE | `/inbox/items` | 登入 | 全部刪掉 |
| POST | `/inbox/devices` | 登入 | `{ label }` → `{ id, token }`（權杖只回這一次） |
| GET | `/inbox/devices` | 登入 | 權杖清單（沒有權杖也沒有雜湊） |
| DELETE | `/inbox/devices/:id` | 登入 | 撤銷 |
| GET／PUT | `/inbox/nudge` | 登入 | 「放下手機」的規則 |

不管成功失敗，`POST /inbox` 都回一句中文 `message`（例如「已交給 TA」「權杖不對或已經撤銷：…」），捷徑的「顯示通知」直接顯示它，不會假裝成功。

## 用 curl 模擬捷徑

```bash
TOKEN=wmt_…   # 在餘溫產生的那一把（不要貼到任何地方）
URL=https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/inbox
curl -s -H "Authorization: Bearer $TOKEN" -F kind=image -F src=backtap -F file=@screenshot.jpg "$URL"
curl -s -H "Authorization: Bearer $TOKEN" --form-string kind=url --form-string text="【標題】 https://v.douyin.com/xxxx/ 複製此鏈接" "$URL"
curl -s -H "Authorization: Bearer $TOKEN" --form-string kind=event --form-string event=app.open --form-string app=douyin "$URL"
```

## 測試

`node tools/device-test/run.js iphone`（Node 22.6 以上直接跑 TypeScript；假的 PostgREST 與 Supabase Auth 在記憶體裡，不連網）。
