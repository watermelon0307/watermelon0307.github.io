# 公開角色庫的啟動與復原

角色內容以 `roles/packs/` 內的完整發行檔為準。請用 `library.mjs` 的 `readLibrary`、`storeLibrary` 與現有角色發行流程更新內容。重新封裝時，工具會從同一份資料按原順序取出啟動必需的卡，保留每個欄位並重新綁定完整檔的指紋。請勿手動改寫內嵌資料或只更新其中一份檔案。

## 角色關係與版本

角色卡與兩個方向的關係說明共用一個發行檔、一次下載及同一個完整性檢查。解壓及解碼後，檔案最後一個換行符號之前保留原角色 JSON，之後為關係陣列。每列依序為兩個角色 ID 和雙方各自的說明。舊格式仍可用發行工具讀回。用 `readLibrary` 傳回的 `cards`、`links` 編輯，交給 `storeLibrary` 更新。只改關係也會產生新版本。先發佈完整檔，再切換 HTML、主程式及離線清單的版本指紋。

啟動包只包含兩端都在啟動名單的關係，順序不變。瀏覽器按角色清單取用該版本的關係，完整包經過身分、存檔和取消狀態檢查後才會取代舊清單。載入時不覆蓋玩家寫的介紹。角色、社交名單或 ANGEL.NET 帳號有啟動包以外的官方角色時，要先驗證完整檔。

## 開啟與載入

- 安全來源且瀏覽器支援原生解壓時，新的存檔先使用啟動資料。語言、預設角色、既有出場規則及社交名單均沿用原設定。缺少必要 API 或啟動資料檢查失敗時，直接讀完整檔。
- 舊存檔先用尚未接上寫入機制的同一份 SQLite 連線核對官方角色及社交居民。遇到啟動資料以外的角色，或無法完成核對，就先驗證完整檔，才能執行遷移。此時缺檔會停在可重試的開機提示。原始紀錄維持原狀。
- 每個身分只有一個可選的本機預載提示 `warmth.roles.preload`。提示遺失時仍會核對存檔。切換身分、變更存檔或取消請求後，不會沿用舊請求來新增角色。
- 首次進入圖鑑或直接加入角色時，同時到達的請求共用一次公開檔下載。失敗時可重試，已載入的自建角色仍能使用。已安裝的離線版繼續校驗並保留完整檔。
- 回到圖鑑時，本機 `GET /api/officials?view=joined` 只查已加入的角色 ID 及卡片總數。多種造型共用同一個角色。舊版 API 回傳完整清單時仍可正常使用。含身分資料的結果禁止放入共享快取。

## 回歸與測量

從網站根目錄執行以下命令。使用本機測試資料、瀏覽器及回環伺服器，不需要真實帳號或模型金鑰。

```sh
node tools/roles/build.mjs --check
node tools/roles/library.test.mjs
node tools/roles/library-on-demand.e2e.mjs
node tools/roles/library-refresh.e2e.mjs
node tools/roles/portrayals.test.mjs
node tools/perf-test/catalog-startup.e2e.mjs
```

另外用 `CHECK_WEBKIT=1 FIRST_BROWSER=webkit` 重跑瀏覽器案例。將 `OFFLINE_BASE` 指向上一版網站根目錄，以 `OFFLINE_CATALOG=1`、`OFFLINE_ROLES=1` 及 `OFFLINE_ROLES_LEGACY=1` 分別執行 `node tools/check/offline-upgrade.e2e.mjs`，檢查換版、斷網與舊瀏覽器解壓。

若要比較兩版的首頁載入，將 `RECORE_BASE` 指向上一版網站根目錄，執行以下命令。

```sh
RECORE_RUNS=7 RECORE_NETWORK_MBPS=15 RECORE_RTT_MS=32 node tools/perf-test/recore.mjs
```

在上面的指令前加上 `RECORE_GUEST=1`，可測量回訪者從根目錄進入登入頁的完整時間。測試使用本機檔案、靜音場景及獨立的瀏覽器資料，不登入或送出帳號資料。

- `before` 是根目錄和登入頁兩次導覽起點的間隔，`gate` 及 `usable` 已包含這段時間。
- `rootRequests` 與 `rootBody` 只統計登入頁文件請求前，本機伺服器收到的 GET 請求及準備回應的位元組。瀏覽器取消時可能只傳輸一部分。登入頁命中 HTTP 快取時省略這兩項。
- `desktopRequests` 計算整段量測收到的桌面主程式與 SQLite 引擎請求。候選版必須為 0，對照版只記錄數量。
- 單測登入頁可改用 `RECORE_INTRO=1`。用 `node tools/perf-test/guest-entry.e2e.mjs` 檢查慢速轉址的登入連結、深層連結與帳號交接。

- `RECORE_WELCOME=1` 從首次開啟的根目錄量到手勢教學。重開樣本保留瀏覽器 HTTP 快取，測試資料只重置教學進度與首次到訪標記。這些操作都在一次性測試環境進行。`mounted` 是第一個發送按鈕排好版的時間，`gate` 需要按鈕可用、顯示至少九成且中央能接受點按。這些數字已包含入口轉址。
- `node tools/perf-test/desktop-entry-tags.e2e.mjs` 會檢查登入狀態下各組靜態桌面資源的名稱、順序和數量。入口只在解析文件期間載入相鄰的靜態範本，讓瀏覽器在訪客轉址前不會預抓桌面。新增入口腳本或樣式時放在對應的 `template[data-wos-launch]` 內，保留原本的執行順序與屬性。

`home` 從導覽起算，到收到 `wos:home-ready` 為止。`uncovered` 另外包含開機遮罩移除。`bytes` 和 `downloads` 是測試伺服器在測量區間發出的 GET 回應本文位元組數與次數，不含 HTTP 標頭、本機 API、首次離線安裝或真實用戶的雲端資料。量測結果只代表當次條件。請同時查看首開、重開、出錯重試和既有存檔，避免把單一環境的時間當成真機保證。
