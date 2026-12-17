# V1.5 本機驗證資料

[驗收報告](../../warmth-v1.5-2026-12-17.md) · [2027 規劃與離線清單](../../warmth-2027.html) · [重跑說明](../../../tools/check/README.md)

資料來自兩個版本。`before` 是 `1481c19ba77de5e8c49d85c8186211b81965ddad`，`after` 是本機候選版 `2026-12-17-v15-qa2`。所有帳號、訊息及模型供應商均為測試資料。數據不代表正式服務狀態。清單中的勾選進度不會影響這些檔案。

## 離線重算

在專案根目錄使用 Node.js 22 或 24。以下只讀取本目錄裡的 JSON，不啟動瀏覽器、網路服務或資料庫，也不需要安裝相依套件。

先用一條指令核對兩批串流、點擊與觸控耗時、視窗切換、測試清單與離線送出紀錄。指令成功只代表已檢查的資料一致。請另外比較輸出數字和效能目標。

```sh
node tools/perf-test/verify-v15.mjs
```

如需查看分項數據，可再執行以下指令。

```sh
dir=docs/verification/warmth-v1.5
node tools/perf-test/compare-v15.mjs --table
node tools/perf-test/compare-library.mjs --table
node tools/perf-test/compare-touch.mjs --table
node tools/perf-test/stream-compare.mjs "$dir"/stream/before-*.json -- "$dir"/stream/after-*.json
node tools/perf-test/stream-compare.mjs "$dir"/recheck/before-*.json -- "$dir"/recheck/after-*.json
```

前三條移除 `--table` 可輸出完整統計。以每筆原始耗時排序後取第 ⌈0.95 × n⌉ 筆作為 P95，保留第一次、逾時和最慢觀測。CPU 1 代表原速，4 代表 Chromium 的四倍 CPU 降速。時間單位為毫秒，帶有 `sec` 或 `seconds` 的欄位使用秒。

| 檔案 | 重現的問題 | 欄位與限制 |
| --- | --- | --- |
| [checks.json](checks.json) | 哪些指令通過，是否重跑 | `groups[].items` 包含識別碼、指令、結束碼和整秒耗時。`firstRun` 是 UTC。97 組只計初次完整回歸。 |
| [study.json](study.json) | 讀書會改期後，另一端是否收到正確記憶 | `scenarios` 分未編輯與離線另改兩輪。`stale: "error"` 是如預期拒收舊回執。`gateway` 紀錄第二輪的回覆請求、預扣、退回與重開。 |
| [before.json](before.json) 和 [after.json](after.json) | 氣泡顯示、視窗重用與長時間資源 | `display[].clicks` 依序為首次看到氣泡、首次完整在畫面內、動畫幀檢查次數、重送查詢耗時。`windows.timings` 依序為頁面、是否重用同一份文件、可操作時間、轉場結束時間。 |
| [touch.json](touch.json) | 觸控放開到看到氣泡要多久 | 模擬手機、裝置像素比 2，`clicks` 依序為放開到點擊監聽、放開到完整可見、檢查幀數、重送查詢耗時、放開與點擊的時間戳差、點擊到完整可見。前兩欄都從放開起算。 |
| [library.json](library.json) | 從桌面 App 資料庫按下圖示後多久能操作 | `before` 和 `after` 各有兩輪。每筆順序同 `windows.timings`。每輪 500 次，同一應用連續點開兩次後換下一個，按組的位置和實際文件重用情況分別統計。 |
| [stream](stream/) 和 [recheck](recheck/) | 串流期間捲動是否停頓、輸入是否拖延 | 各目錄均有兩版各三輪。`frames` 是動畫幀間隔，`inputs` 是輸入到下一幀，`timeline` 是逐階段追蹤。兩批分開統計。 |
| [supplement.json](supplement.json) | 是否混入診斷讀取、離線缺檔或畫面錯誤 | `split` 分首則與其餘訊息。`phases` 是額外讀取版面的獨立測試。`offline` 為重連前後的快取核對。`offlineSend` 比較斷網時按送出、重開及重新連線後的訊息筆數。`recovery` 和 `quota` 分別是草稿復原、並行收據案例。`additional` 是主回歸後另做的九組檢查。`matrix` 是畫面巡檢，`peak` 為探測時觀察到的最長主執行緒任務。零代表未收到紀錄。 |

### 時間起點有何不同

- 直接開窗從 `WarmthOS.nav` 起算，由腳本交替開啟五個視窗和重複開啟聊天。每十次會做兩次垃圾回收。`windows.samples` 包含最初、每十次、最後關閉穩定後的取樣。配置不同的雲端執行個體可能有不同負載。
- 圖示點擊從應用選單的受信任 `click` 事件時間戳起算，換算到頂層頁面的時間原點，包含選單轉場。達到可操作的條件與直接開窗一致，兩組不可合併。
- 本機私聊從送出按鈕的點擊事件時間戳起算。外部腳本在捕捉階段排入第一次動畫幀檢查，應用內指標則在請求捲動後排入。首次顯示時兩者可能在同一幀捲動前後讀值。`phases` 另用 `ResizeObserver` 觀察排版，未把診斷數據加入效能基準。
- 追蹤幀間隔與長動畫幀使用不同 API。最長間隔未必與最長腳本一一對應。這些測量不能當作手機面板更新率或正式服務可用性。

## 重新執行

[完整說明](../../../tools/check/README.md)包含各測試所需環境、對照版本與指令。示範時可另外建立兩個目錄，保留原始碼現況。`BASE_TREE` 只放原版，更新測試會從這裡讀取所需檔案。

```sh
export LOGDIR="$(mktemp -d)"
export BASE_TREE="$(mktemp -d)"
git archive 1481c19ba77de5e8c49d85c8186211b81965ddad | tar -x -C "$BASE_TREE"
mkdir -p "$LOGDIR/screens"
```

重跑瀏覽器測試需 Playwright 和 Chromium。若使用已安裝的瀏覽器，設定 `CHROMIUM_PATH` 指向其執行檔。可設定 `PLAYWRIGHT_MODULE`、`PGLITE_MODULE` 與 `PG_MODULE` 指向各套件的模組。並行收據測試由一般使用者執行，`PG_BIN` 指向 PostgreSQL 工具目錄。測試建立暫存叢集、只開 Unix socket，用完即移除。請勿傳入正式服務憑證或正式資料庫。

```sh
ROADMAP_EXHAUSTIVE=1 node tools/check/roadmap.e2e.mjs
OFFLINE_BASE="$BASE_TREE" OFFLINE_SEND=1 OFFLINE_WARM=1 OFFLINE_OUT="$LOGDIR/reconnect.json" \
  node tools/check/offline-upgrade.e2e.mjs
ROOM_CASE=display DISPLAY_TOUCH=1 DISPLAY_COUNT=50 PERF_CPU=4 \
  ROOM_OUT="$LOGDIR/touch.json" node tools/perf-test/chat-recovery.e2e.mjs
ROOM_CASE=display DISPLAY_PHASES=1 DISPLAY_COUNT=5 PERF_CPU=4 \
  ROOM_OUT="$LOGDIR/phases.json" node tools/perf-test/chat-recovery.e2e.mjs
PG_BIN="$(pg_config --bindir)" node tools/relay-test/quota-concurrency.test.mjs
STUDY_LEDGER=1 PG_BIN="$(pg_config --bindir)" node tools/cloud-save-test/memory.e2e.mjs
node tools/check/check.mjs --pages Home.dc,Main.dc,Settings.dc,Notes.dc,Album,Account.dc,Memory,Wallet.dc,Store,WorldBook,shell,gate \
  --full --jobs 1 --timings --out "$LOGDIR/screens"
```

同一條指令的新一輪結果可能有不同耗時。先比對瀏覽器、樣本數、開啟順序及輸入條件，再查看分布和失敗紀錄。檔案只保留本機測試必要的計數、耗時、狀態、測試指令與腳本位置，未附聊天正文、登入憑證或資料庫檔案。
