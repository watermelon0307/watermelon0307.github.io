# 可選的網頁精簡版

在獨立測試站比較同一個提交的兩種靜態輸出。主站可繼續直接使用原始檔。建置不更改原始檔、工作樹、發布設定或目前的網站，也不對外發布。

在原始碼根目錄執行。需要 Node.js 22 以上、Git、GNU tar 和約 1.2 GB 空間。第一次安裝依賴需要網路。

```sh
npm ci --prefix tools/app-bundle/compact --ignore-scripts --no-audit --no-fund
node tools/app-bundle/compact/build.mjs . /tmp
```

第一個參數是可信任的餘溫 Git 工作樹，第二個是專案外既有的父目錄。第三個參數可指定完整的 40 位提交編號，預設讀取 HEAD。只處理已提交的檔案，會執行該版本的離線驗證工具。建置成功時，最後一行 JSON 的 `out` 是全新建立的測試目錄，`build` 是獨立版本。失敗時只清除此輪的暫存目錄。

- 使用 `shell.json` 列出的入口程式。保留名稱、授權標示、路徑和執行順序，關閉變數改名與邏輯改寫。
- 既有檔案、驗證標記或呼叫入口不符時會停止。新增或拆分入口時，請檢查清單和原始碼版的檢查結果。
- 會重新產生入口雜湊、離線版本與更新驗證資料。請使用整個輸出目錄。不要將個別檔案混放至舊站。
- `jsGzipBytes` 只統計清單內各程式逐一 gzip 的位元組總和。首頁還有圖片、樣式、資料庫引擎和其他資源。

## 驗證

先在原始碼工作樹跑完整上線檢查。部分原始碼檢查會比對註解和語法格式，只適用於原始檔。精簡版保留相同的離線雜湊驗證及瀏覽器測試入口。比較時使用獨立的測試帳號和測試資料，在新的測試來源執行，避免影響正式站的本機資料或快取。

在測試環境依下列順序確認。

1. 在輸出目錄跑 `node tools/check/offline-carry.mjs` 及 `node tools/app-bundle/split.mjs --check`。
2. 在已配置 Playwright 的環境跑 `tools/perf-test/router-startup.e2e.mjs`、`read-lifetime.e2e.mjs`、`desktop-data.e2e.mjs` 及 `tools/tutorial-test/first-chat.e2e.mjs`。
3. 使用 `tools/check/offline-upgrade.e2e.mjs` 的 `OFFLINE_BASE` 交換來源與目標，驗證升級、安裝中斷及離線復原。再確認聊天、草稿、角色、相簿、語音及帳號切換。
4. 在輸出目錄設定 `RECORE_BASE` 為同一版本未壓縮的工作樹，執行 `node tools/perf-test/recore.mjs`。用 `RECORE_RUNS` 設定交替比較的輪數。Chromium 可設定 `RECORE_NETWORK_MBPS=15 RECORE_RTT_MS=32`。區分初次、再次開啟和已確認零下載的結果。時間受網路、裝置與瀏覽器影響。
