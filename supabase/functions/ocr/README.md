# 餘溫圖片文字辨識後端

第 4 版把同一個帳號的請求去重、60 秒滾動上限及台北日期上限交給資料庫。收據表不保存圖片、圖片雜湊、辨識文字、登入憑證或 Google 金鑰。

## 啟用順序

1. 在測試環境確認 `20261237_warmth_fn_quota.sql` 已套用，再套用 `20270112_warmth_ocr_receipts.sql`。兩個檔案都在 `supabase/migrations/`。新版 RPC 只允許 `service_role` 執行，使用 PostgREST 預設的 `READ COMMITTED` 隔離層級。
2. 在部署環境設定金鑰。只在後端讀取 `SUPABASE_SERVICE_ROLE_KEY`，不可放入網站或 App。確認 `SUPABASE_URL` 和 `SUPABASE_PUBLISHABLE_KEYS` 或 `SUPABASE_ANON_KEY` 可用。
3. 由專案根目錄部署 `ocr`，包含同一版本的 `_shared/origins.ts` 與 `_shared/user.ts`。可用儲存庫的手動後端部署流程，或在已連結正確專案的 Supabase CLI 執行 `supabase functions deploy ocr --no-verify-jwt`。函式會自行向 Auth 驗證每次 POST 的登入狀態，拒絕未登入與匿名帳號。
4. 在隔離環境驗證正常讀取、重複編號與超額阻擋後再切換正式服務。合併到 `main` 只更新儲存庫內容，無法取代資料庫遷移和函式部署。

只還原前端不會移除後端的收據。回退函式時保留資料表，避免未完成的請求在換版時失去紀錄。舊版沒有跨執行個體的收據保護。

## 環境設定

| 設定 | 用途 |
| --- | --- |
| `GOOGLE_API_KEY` | 可供兩種引擎共用，或使用下面兩個獨立設定 |
| `GOOGLE_VISION_KEY` | 優先供 Cloud Vision 使用 |
| `GEMINI_API_KEY` | 優先供 Gemini 使用 |
| `OCR_ENGINE` | `auto` 預設先試 Vision，另可指定 `vision` 或 `gemini` |
| `OCR_ORIGINS` | 逗號分隔的網站來源，預設採用 `WARMTH_ORIGINS` 或專案網站，另支援本機與 App 來源 |
| `OCR_PER_MIN` | 每帳號最近 60 秒最多受理幾張，預設 30 |
| `OCR_PER_DAY` | 每帳號台北當日最多受理幾張，預設 800 |

兩個上限皆使用正整數。空值、0、負數及無效設定採用預設值。Google 金鑰使用 `X-Goog-Api-Key` 標頭，僅開啟實際需要的 API。部署前應確認所選服務方案的資料使用條款和費用。金鑰在伺服器端保管時，使用者送出的圖片仍會交給選定的辨識服務。

## 請求和回應

- `GET /functions/v1/ocr` 回傳版本、引擎和 `ready`。`ready` 僅表示已設定至少一把服務金鑰，不能證明金鑰、資料庫收據或供應商正常。
- `POST /functions/v1/ocr` 使用 `Authorization` Bearer 登入憑證。JSON 本文包含 `image`（Base64 或 data URL）、`mime`、`kind` 和 `dispatch`。一般照片、表情包、文件、手寫、菜單分別使用 `photo`、`sticker`、`doc`、`hand`、`menu`。
- 新客戶端每次操作隨機建立一個 UUIDv4。網路傳輸副本須保留相同的 `dispatch`。缺少欄位時後端替舊客戶端產生新編號，仍適用額度上限，但無法辨認它的網路副本。無效編號回傳 400。
- 確認受理後才向 Google 送圖。回傳 `text`、`engine`、`ms`、`v`。Vision 明確不能使用時，自動模式可切換至 Gemini。遇到連線中斷、禁止重試、伺服器故障或回應格式錯誤，不猜測是否計費。
- 重複請求回傳 409，上限已滿回傳 429，收據無法確認回傳 503。這些回應帶有 `x-should-retry: false`。辨識沒有保存結果可重播。若要求已受理，但之後斷線、取消或供應商失敗，該筆仍計入餘溫的請求上限，實際費用以服務商為準。
- 收據至少保留 24 小時。每次後續登記最多順帶移除 32 筆過期收據。刪除帳號時透過外鍵清除。沒有常駐排程。

## 本機驗證

使用 Node.js 22.22 或更新版本，安裝 `pg`、Playwright 和 Chromium，並把 PostgreSQL 的 `initdb`、`postgres` 放進 PATH 或提供 `PG_BIN`。在非 root 的帳號下執行。測試只使用新建的暫存 PostgreSQL 和合成圖片。

```sh
node tools/cloud-save-test/ocr-receipts.test.mjs
node tools/cloud-save-test/ocr-privacy.e2e.mjs
node tools/cloud-save-test/ocr-wire.e2e.mjs
```
