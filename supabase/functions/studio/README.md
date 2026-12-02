# 家裡電腦錄音室的雲端信箱（Supabase Edge Function「studio」）

電腦很少開、iPhone 也不用裝 Tailscale：iPhone 上的餘溫和家裡電腦上的「餘溫錄音室」不直接連線，而是透過你自己 Supabase 專案裡的一個私人信箱交換工作。

- **iPhone**：把要翻唱的歌、TA 的參考音、設定放進信箱。之後打開餘溫就看得到「電腦上次開機是什麼時候」「做好了沒」，做好了就聽、存在 iPhone 上。
- **電腦**：開機、錄音室啟動之後，自己來信箱拿工作，做完把結果放回去。你在電腦上直接做的翻唱，也會放回信箱，iPhone 拿得到。
- **只有你讀得到**：每個請求都向 Supabase 確認登入，而且只收 `STUDIO_USERS` 裡的帳號（網站開放註冊，「有登入」不等於「是你」），只碰你自己帳號的資料；兩張表開了 RLS 而且沒有任何政策，網頁的公開金鑰一筆都讀不到；檔案在私人的 Storage，只能用函式發的簽名網址存取（上傳 2 小時內有效、下載 1 小時）。
- **自動清掉**：歌檔和參考音在電腦做完（或失敗、取消）就刪；做好的歌在 iPhone 存好之後刪；不管怎樣，7 天後全部刪掉。

## 第一次架設（大約 5–10 分鐘，只要做一次）

> 建議用電腦做。複製整個檔案：在 GitHub 的檔案頁按程式碼框右上角的〔**Copy raw file**〕（兩個方框的圖示），不用自己選取。

### 1. 建表和檔案夾

1. 打開 [Supabase 後台](https://supabase.com/dashboard) → 餘溫的專案（`lsgxrixqabdtlabjqyuz`）→ 左邊的 **SQL Editor**。
2. 按 **New query**，打開 [`setup.sql`](./setup.sql) 按〔Copy raw file〕，貼上，按右下角 **Run**。
3. 看到 `Success. No rows returned` 就好了（跑兩次也沒關係）。

### 2. 部署函式（二選一）

**A. 在 Supabase 後台貼上（不用安裝任何東西）**

1. 左邊的 **Edge Functions** → **Deploy a new function** → **Via Editor**。
2. 名稱填 `studio`，先刪掉編輯器裡的範例，打開 [`index.ts`](./index.ts) 按〔Copy raw file〕，貼上，按 **Deploy function**。
3. 部署好後打開這個函式的設定，把 **Enforce JWT Verification**（驗證 JWT）**關掉**：登入在函式裡自己檢查，關掉才不會擋到新版的登入憑證。

**B. 用指令（電腦有 Node.js）**

```bash
npx supabase login
npx supabase functions deploy studio --project-ref lsgxrixqabdtlabjqyuz --no-verify-jwt
```

### 3. 設定誰能用（必做）

**Edge Functions → Secrets → 新增**：名字 `STUDIO_USERS`、值填**你登入餘溫的 email**（多個用逗號分開；也可以填使用者 ID），存檔。不用重新部署。
沒設的話信箱什麼都不收（`"code":"no_users"`）；不在名單裡的帳號會收到 403 `not_allowed`。
函式用的 service role 是 Supabase 自動給的，不用另外設。

### 4. 檢查

用瀏覽器打開 <https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/studio>：

- `{"ok":true,"v":1,"ready":true}`：好了。
- `"ready":false,"code":"no_table"`：第 1 步還沒做（或 SQL 沒有跑成功）。
- `"ready":false,"code":"no_users"`：第 3 步的 `STUDIO_USERS` 還沒設。
- 找不到（404）：第 2 步還沒做，或名稱不是 `studio`。

## Secrets

| 名稱 | 說明 |
| --- | --- |
| `STUDIO_USERS` | **必填**：誰能用這個信箱（email 或使用者 ID，逗號分隔） |
| `STUDIO_ORIGINS` | 允許呼叫的網站，逗號分隔（預設 `https://watermelon0307.github.io`；本機 `localhost` 一律允許） |
| `STUDIO_PER_MIN` | 每個帳號每分鐘最多幾個請求（預設 300） |

## 用量

- 電腦開著時每 15 秒來信箱看一次（做工作時每 3 秒回報一次進度）；電腦一天開 3 小時大約 720 次。Supabase 免費方案每月 50 萬次函式呼叫。
- 檔案：一首 4 分鐘的歌（mp3 約 8 MB）＋做好的三個檔（約 12 MB），做完、存好就刪。一個帳號同時最多放 300 MB、12 首沒做完的。免費方案 Storage 1 GB、單檔 50 MB（記憶中的數字，以 Supabase 後台為準）。

## 介面（給維護的人）

標頭：`Authorization: Bearer <餘溫的登入 token>`、`apikey: <publishable key>`。

| 方法 | 路徑 | 誰用 | 說明 |
| --- | --- | --- | --- |
| GET | `/studio` | 都可以 | `{ ok, v, ready, code? }`，不用登入 |
| GET | `/studio/status` | iPhone | 電腦最後上線（`pcs[].lastSeen`、`online`＝90 秒內來過）、信箱裡的工作 |
| POST | `/studio/jobs` | iPhone | `{ private: true, title, charId, charName, mode, semitones, previewStart, engine, rvcModel, song: {name,size,type}, ref: {name,size,type} }` → `{ job, upload: { song, ref } }`；用 `PUT` 把檔案傳到簽名網址（標頭 `apikey`、`content-type`、`x-upsert: true`） |
| POST | `/studio/jobs/:id/queue` | iPhone | 檔案傳好了，開始排隊 |
| GET | `/studio/jobs/:id` | iPhone | 進度；做好了附 `downloads: { mix, vocals, inst }` |
| DELETE | `/studio/jobs/:id` | iPhone | 取消或刪掉（連同檔案） |
| POST | `/studio/pc/poll` | 電腦 | `{ pc: {id,name,version,gpu,ready,rvc}, want, active: [...] }` → `{ job, inputs: { song, ref } }` |
| POST | `/studio/pc/jobs` | 電腦 | 電腦上直接做的翻唱：先建工作 |
| POST | `/studio/pc/jobs/:id/progress` | 電腦 | → `{ canceled }` |
| POST | `/studio/pc/jobs/:id/upload` | 電腦 | `{ parts: { mix: {size}, vocals, inst } }` → 簽名上傳網址 |
| POST | `/studio/pc/jobs/:id/done` | 電腦 | 結果傳好了（同時刪掉歌檔和參考音） |
| POST | `/studio/pc/jobs/:id/fail` | 電腦 | 做不出來（同時刪掉歌檔和參考音） |

工作狀態：`uploading`（iPhone 還在傳）→ `queued`（等電腦開機）→ `running`（電腦在做）→ `done`／`failed`；在 iPhone 上取消時是 `canceled`（電腦下一次回報就停）。電腦拿走後 20 分鐘沒有消息（關機、睡著），或電腦重開時說自己沒在做，就放回排隊；同一首三次都沒做完算失敗（不會一直卡在隊伍最前面）。排隊前會用 Storage 的實際大小再檢查一次。電腦放回結果時如果她剛好在 iPhone 取消，結果不會「復活」，函式回 409 `canceled`。

測試：`node --experimental-strip-types --test tools/pc-studio/cloud-test/studio.test.mjs`（用假的 Supabase 跑這份程式）。
