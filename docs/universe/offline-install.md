# 首次離線安裝的下載量

首頁載入後，桌面會在閒置時請服務工作者保存離線檔案。第一次開啟桌面時，瀏覽器通常已下載主程式、SQLite 引擎和樣式。這次變更讓能可靠地只讀 HTTP 快取的 Chromium 在背景重用本版公開檔案。它不變更帳號、角色、聊天、個人存檔及模型計費。

## 處理條件

- 限同一網站的桌面啟動批次和本版列出的腳本、樣式、WebAssembly。已有離線副本、發生換版或安裝另一版時保留原來的驗證方式。省流量、離線、低儲存空間和離開頁面仍沿用原本的控制。
- 本機 HTTP 回應須網址相符、未轉址、可供公開快取，且在有效時間內。快取限制、來源、格式、解壓後位元組數和完整 SHA-256 需全部通過。查無檔案或不符時照原本方式取檔。
- 主程式只有本版明列的版本網址可沿用。保存時沿用原始回應並以正式檔名為索引。更新時重新比對內容，不能將版本網址的 ETag 或最後修改時間用在另一個網址上。手動重新整理仍連線檢查。
- 本機 WebKit 接受 `only-if-cached`，實際測試卻在快取缺漏時向伺服器送出 GET。這項捷徑只用在已驗證的 Chromium，缺少瀏覽器識別資訊時也走既有流程。

## 本機對照

用 1.11.56 和修改版相同內容的桌面，各六次，交替先後順序。一次開啟用一個獨立的測試帳號環境。等真實桌面可見後提早觸發平常在閒置時才開始的下載，等本版全部 560 個檔案出現在離線快取，再開新分頁。兩邊都核對實際保存的主程式內容。以下為第 50 百分位數，下載量只計這段安裝期間伺服器回傳的壓縮內容。304 計一次請求、零內容位元組。沒有使用正式帳號。

| 測試環境 | GET 次數 | 下載位元組 | 背景安裝耗時 |
| --- | ---: | ---: | ---: |
| Chromium，有 ETag | 553 → 466 | 7,514,075 → 6,362,698 | 1,205 → 1,248 ms |
| Chromium，無 ETag | 549 → 466 | 9,529,161 → 6,752,474 | 1,221 → 1,214 ms |
| WebKit，有 ETag | 559 → 559 | 9,665,741 → 9,665,741 | 1,020 → 1,028 ms |

WebKit 這組沒有省下首次背景流量，重開時主程式不用再下載，但其他請求仍有約 0.11 MB 回應。

Chromium 在兩種測試都避免了再次下載 1,151,377 位元組的主程式，重開到桌面完全可見的過程沒有額外 GET。小樣本的時間受機器負載和排程影響。有 ETag 時，重開桌面可操作的第 75 百分位數為 756 → 719 ms，遮罩移除為 977 → 1,039 ms。無 ETag 時分別為 782 → 861 ms 和 1,005 → 1,088 ms。這些數字未達 500 ms，不能據此推論啟動變快或代表實機網路表現。

## 重測

用有 Playwright 的開發環境，從網站根目錄執行。比較基準可指定信任的本機舊版工作樹，工具會在本機讀取其公開資源清單。只測當前版本時可省略 `RECORE_BASE`。

```sh
RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
RECORE_BASE=../previous RECORE_INSTALL=plain RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
CHECK_WEBKIT=1 RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
node tools/check/offline-warm.test.mjs
INCREMENT_STAMP=1 node tools/check/offline-incremental.e2e.mjs
INCREMENT_STAMP=1 INCREMENT_CASE=mixed node tools/check/offline-incremental.e2e.mjs
INCREMENT_STAMP=1 INCREMENT_CASE=damaged node tools/check/offline-incremental.e2e.mjs
```

可用 `RECORE_OUT` 指定 JSON 報表位置。報表只含彙總和每輪的計數、大小、時間與狀態。服務工作者不受單一分頁的限速設定控制，請把安裝測試與限速的前景開啟測試分開執行。換版測試也可加 `CHECK_WEBKIT=1`，驗證更新失敗後仍保存原有版本、相同檔案不用重抓、損壞檔案不能沿用，以及更新後第一次開啟和手動重整。
