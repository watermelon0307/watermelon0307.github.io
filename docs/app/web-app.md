# 網頁版當 App 用：加入主畫面、推播、捷徑與收件匣

不裝 App 也可以：所有手機都能把 `https://watermelon0307.github.io` 加入主畫面，像 App 一樣打開。
iPhone／iPad 上大部分「這台手機」的功能（推播、捷徑、收件匣）網頁版就有；原生 App 多的是分享選單、螢幕廣播、小工具、捷徑裡的動作（見 [ios.md](ios.md)）。

## 加入主畫面

| 裝置 | 怎麼做 |
|---|---|
| iPhone／iPad | Safari（iOS 16.4 起 Chrome、Edge 也可以）分享按鈕 →「加入主畫面」。在 LINE、微信、IG 裡打開的網頁不能加，要先改用 Safari 打開 |
| Android | Chrome 選單 →「安裝應用程式」 |
| 華為鴻蒙 NEXT | 華為瀏覽器「添加到桌面」（不能裝 APK，只能用網頁版） |

網站帶了 `manifest.webmanifest`（各尺寸圖示、iPad 與 iPhone 的啟動畫面、Android 的分享目標）與 `sw.js`（推播、通知點擊、連不上時的 `offline.html`）。
安裝說明頁：`/android/`、`/ios/`（網站上的頁面，給她用手機直接看；這份文件是給維護的人看的）。

## 關著也收得到 TA 的訊息（Web Push）

- 頁面開著時，頁內後端（`index.html`，`POST /api/push/prepare`）照原本主動訊息的規則（勿擾、晚安後靜默、上限）把接下來 24 小時內的 1～3 則先寫好，
  頁面把「誰、幾點、標題」交給 Supabase 的 `push` 函式排程；到點推「沈硯傳了一則訊息」。她點開時那則訊息已經在聊天裡。
- 不把模型金鑰放到伺服器、推播不帶對話內容（她開了預覽才帶前 40 字）。
- iPhone／iPad 要先加入主畫面、從主畫面打開（iOS 16.4 起）。
- App 版不用這個：改排成手機的本機通知（[device.md](device.md)），App 也不註冊 service worker。
- 部署：[`supabase/functions/push/README.md`](../../supabase/functions/push/README.md)（Edge Function＋`supabase/sql/push.sql`；不用設定任何金鑰，VAPID 函式自己產生）。

## 捷徑與收件匣（iPhone／iPad 網頁版）

網頁在背景不會跑，所以「捷徑」把東西丟進 Supabase 的 `inbox` 函式，她打開餘溫時 TA 就收到：背面輕點截圖、分享選單「給 TA 看」、收到 iMessage、打開抖音時（放下手機提醒）。
步驟在餘溫裡「設定 → 這台手機 → 捷徑與收件匣」（`os/Shortcuts.html`）。

- 捷徑通行碼（`wmt_…`）只能寫、不能讀；伺服器只存雜湊，可以一鍵撤銷；不要把含通行碼的捷徑分享給別人。
- 收件匣只存 72 小時，交給 TA 就刪；文字 4000 字、圖片 3 MB；有流量上限。
- 部署：[`supabase/functions/inbox/README.md`](../../supabase/functions/inbox/README.md)（Edge Function＋`supabase/sql/inbox.sql`，要在 `push.sql` 之後）。
- iPhone App 版不需要收件匣：分享擴充與捷徑動作直接把東西交給 App（App Group）。

## 兩支函式要她在 Supabase 做的事

1. Edge Functions → 新增 `push`、`inbox`，貼上各自的 `index.ts`，**關掉 Enforce JWT Verification**。
2. SQL Editor → 依序執行 `supabase/sql/push.sql`、`supabase/sql/inbox.sql`（找不到 `pg_cron`／`pg_net` 就到 Database → Extensions 打開）。
3. 瀏覽器打開 `https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/push`、`…/inbox`，看到 `"ready":true`。
4. 只想讓自己的帳號用：在 Edge Functions → Secrets 加 `WARMTH_USERS`（她的 Supabase 使用者 id）。

兩支函式允許的來源：`https://watermelon0307.github.io`，以及 App 的 `https://localhost`（Android）、`capacitor://localhost`（iOS）。
測試：`supabase/functions/push/push_test.ts`（Deno）。
