# 餘溫 WARMTH 驗收狀態

這份清單對應原始的 16 項品質驗收和 20 項壓力測試。依要求跳過新霓市與跑團。狀態以實際跑過的情境為限，跨階段的結果來自不同提交，測試條件、回滾順序及原始紀錄見[工程紀錄](warmth-turbo-2026-12-15.md)。測試使用獨立資料庫及測試帳號，未連接正式會員、金流及付費模型。

| 範圍 | 已驗證 | 部分驗證 | 待驗證 | 略過 | 納入驗收 |
|---|---:|---:|---:|---:|---:|
| 品質 | 7 | 7 | 2 | 0 | 16 |
| 壓力 | 9 | 8 | 0 | 3 | 17 |
| 合計 | 16 | 15 | 2 | 3 | 33 |

優先處理[正式服務與實機驗收](#仍需優先處理)。各項可能同時受同一項服務或硬體限制，表內數量不代表開發進度百分比。

* **已驗證** 表示列明的測試在指定平台上通過。
* **部分驗證** 表示目標只有部分情境有證據，或仍有已知超標。
* **待驗證** 表示缺少能判斷該項的完整實測。
* **略過** 表示依需求排除，不計入完成數。

## 品質驗收

| 項目 | 狀態 | 證據與邊界 |
|---|---|---|
| 01　10,000 則訊息 | 已驗證 | [逐筆寫入與重開](verification/238-turbo/chat-insert.json)後共 10,001 則，含原本一則。另測[聊天室載入](verification/238-turbo/paired/chat1-after.json)。未發出一萬次模型請求。 |
| 02　切換頁面 100 次 | 已驗證 | [反覆開關](verification/238-turbo/reopens/parked-chat.json)及[兩小時追蹤](verification/238-turbo/reopens/soak-41e2756c.json)包含文件數、節點、監聽器及回收後的 JavaScript 堆積。 |
| 03　快速點擊及滑動 | 部分驗證 | [動效和視窗測試](../tools/perf-test/motion.e2e.mjs)、[切換配色](verification/238-turbo/themes/interaction-tests.json)涵蓋反向操作。[展館角色連續切換](verification/238-turbo/state/switch.json)重現並修正舊回應覆蓋及過期確認。[同分頁背景快照](verification/238-turbo/state/watch.json)可在清除後取消。仍需實機多指與系統返回手勢。 |
| 04　生成途中斷線 | 已驗證 | [受控 TCP 斷線與本機存檔](verification/238-turbo/network/reconnect.json)確認已讀文字保留。另測[群聊](../tools/perf-test/group.mjs)和[串流中止](../tools/perf-test/stream.mjs)。真實供應商與費用結算另驗。 |
| 05　失敗或取消不重複扣費 | 部分驗證 | [請求結算](../tools/relay-test/settlement.test.mjs)和[語音交易重放](verification/238-turbo/wallet/replay-after.json)在隔離環境通過。正式部署與對帳尚未執行。 |
| 06　群聊角色隔離 | 已驗證 | [群聊結果](verification/238-turbo/group-after.json)與[角色記憶測試](../tools/check/group-memory.test.mjs)核對發言、讀取權限和回寫對象。另測[角色綁定及模型選擇](verification/238-turbo/routing/comparison.json)。模型長期扮演品質仍需人工評估。 |
| 07　世界書防劇透 | 已驗證 | [章節及觸發規則](../tools/check/world.test.mjs)及[瀏覽器情境](../tools/perf-test/world.e2e.mjs)。驗證注入的內容，無法保證模型不會自行推測劇情。 |
| 08　記憶修改與刪除同步 | 已驗證 | [兩個獨立 Chromium 設定檔](verification/238-turbo/sync/profiles.json)雙向取回編輯、歷史和永久刪除，保留另一位角色的同文記憶。另測[版本與角色邊界](verification/238-turbo/memory-after.json)及[向量索引](../tools/vec-test/vecmem.e2e.mjs)。本機 PostgreSQL 配合測試物件儲存，正式服務及實機另驗。 |
| 09　帳號切換無殘留 | 部分驗證 | [本機隔離](../tools/check/account-storage.e2e.mjs)、[分頁寫入權移交](../tools/check/writer-handover.e2e.mjs)、[登出競態](../tools/cloud-save-test/session.e2e.mjs)、[論壇清理中斷](../tools/moments-test/cleanup.test.mjs)及[同角色編號與舊視窗](verification/238-turbo/state/account.json)已測。帳號分區本身不提供磁碟加密，實機與正式權杖仍待核對。 |
| 10　切換主題 | 部分驗證 | [九套主題](verification/238-turbo/themes/checks.json)及[圖示與色調](verification/238-turbo/svg/regression.json)已走實際入口。尚未逐一比對所有角色專屬版面與全部主題組合。 |
| 11　通話掛斷及資源回收 | 部分驗證 | [音訊與視訊](verification/238-turbo/calls/comparison.json)、[Live2D](verification/238-turbo/calls/live2d.json)涵蓋請求和資源釋放。實體麥克風、藍牙耳機及斷線重連待驗。 |
| 12　遊戲異常中止後恢復 | 部分驗證 | [兩款棋社](verification/238-turbo/board-saves.json)包含落子、計時、結算和雙分頁。其他遊戲獨立規則及存檔仍須逐一覆核。 |
| 13　備份及還原 | 已驗證 | [還原交易](../tools/cloud-save-test/restore.e2e.mjs)包含毀損、取消和失敗回退。[儲存中斷及匯出](verification/238-turbo/storage/rescue.json)確認四種寬度均能看到提示，配額不足時可下載含最新變更的備份。[分批讀取](verification/238-turbo/storage/reader.json)涵蓋五種故障，寫回均為零。另見[同步衝突](verification/238-turbo/sync/session-versions.json)。 |
| 14　手機、平板、桌面 | 部分驗證 | 已在 Chromium 的多種視窗寬度驗證操作。手機實體鍵盤、背景切換、Safari 及高刷新率螢幕待驗。 |
| 15　所有按鈕有用 | 待驗證 | 現有測試會點擊指定動作並核對狀態。逐頁開啟及截圖不能證明所有操作都已覆蓋。 |
| 16　無重大阻斷 | 待驗證 | 發布前仍需完成下列外部服務及實機驗收，再核對最新主線的測試結果。 |


## 壓力測試

| 項目 | 狀態 | 已驗證內容或仍需補測的負載 |
|---|---|---|
| 01　載入萬則聊天 | 已驗證 | [同一資料集的聊天測量](verification/238-turbo/paired/chat1-after.json)與[讀取更舊訊息](../tools/perf-test/older.e2e.mjs)。 |
| 02　五位角色生成中持續輸入 | 已驗證 | [五間獨立對話同時串流](verification/238-turbo/five-streams/comparison.json)時每輪透過鍵盤插入文字 62 次，切回其他角色確認全文和草稿。另測[群聊發言限制及依賴](verification/238-turbo/group-after.json)。使用本機模型服務，未發出付費請求。 |
| 03　長文生成中快速捲動 | 部分驗證 | [前景 5,990 字和四條背景串流](verification/238-turbo/five-streams/comparison.json)曾量到 833.3 毫秒停頓。前一輪[觸控](verification/238-turbo/routing/touch.json)與[滾輪](verification/238-turbo/routing/wheel.json)幀間隔 P95 為 33.4／83.4 毫秒。本輪[單指手勢](verification/238-turbo/state/touch.json)及[滾輪](verification/238-turbo/state/wheel.json)各 55 次，確認閱讀位置不變。輸入 P95 為 15.7／12.9 毫秒，但最長幀間隔為 200／116.7 毫秒。仍需改善長幀並用實機驗證。 |
| 04　快速切換 20 次聊天室 | 已驗證 | [同一批 20 間對話各測兩輪](verification/238-turbo/drafts/rooms.json)，切換時不等捲動停止，回訪 40 次全數取回草稿和閱讀位置。另測[快取上限及回應隔離](../tools/perf-test/inbox.mjs)。 |
| 05　斷線後恢復聊天 | 已驗證 | [離線、重新連線及手動續傳](verification/238-turbo/network/reconnect.json)同一訊息及版本接續，保留草稿、檢查重複請求及編輯分支。使用隔離 HTTP 端點。另測[待送佇列](../tools/cloud-save-test/chat-queue.test.mjs)。 |
| 06　連續切換九套主題 | 已驗證 | [實際點擊與三個寬度](verification/238-turbo/themes/interaction-timings.json)涵蓋 108 次操作。 |
| 07　同時五個視窗 | 已驗證 | [五個可見文件](verification/238-turbo/windows/comparison.json)可同時顯示和還原，操作一個視窗不重寫其他四窗的布局或重建文件。另測縮至手機尺寸。 |
| 08　拖曳及縮放 | 部分驗證 | [連續拖曳、縮放和取消](../tools/perf-test/window-load.e2e.mjs)驗證 1,800 次移動、放開後 100 次位置提交。五窗長測幀間隔 P95 為 99.9 ms，仍需改善。 |
| 09　大量 GIF 列表 | 部分驗證 | [480 張動圖](verification/238-turbo/stickers/comparison.json)及[按範圍建立按鈕](verification/238-turbo/stickers/ranged.json)驗證重開、長按及鍵盤。首屏按鈕 482 降到 35，捲動 P95 為 16.8 ms，P99 尚有 66.6 ms。未量測 GPU 和離屏解碼器。 |
| 10　反覆進出主題工坊 | 已驗證 | [編輯器生命週期](../tools/perf-test/studio-lifecycle.e2e.mjs)與[工坊回歸](verification/238-turbo/studio-after.json)。 |
| 11　城市高密度場景 | 略過 | 新霓市不在本次範圍。 |
| 12　城市地圖分區穿越 | 略過 | 同上。 |
| 13　城市 NPC 模擬與社交任務 | 略過 | 同上。 |
| 14　通話和背景同步並行 | 部分驗證 | [通話中同步 2 MiB 附件](verification/238-turbo/calls/sync.json)測過文字通話、浮窗、檔案去重與掛斷後復原。[本輪重測](verification/238-turbo/state/call-sync.json)確認只上傳一次大檔，幀間隔 P95 仍有 83.4 毫秒。實機雙向語音和正式雲端仍需驗證。 |
| 15　持續兩小時回收 | 已驗證 | [第一輪](verification/238-turbo/reopens/soak-41e2756c.json)、[第二輪](verification/238-turbo/reopens/soak-729fe61a.json)及[第三輪](verification/238-turbo/reopens/soak-907ef64d.json)各完成 360 次開關視窗，均無頁面錯誤。第三輪在 `907ef64d` 測得 JS 堆回收後由 40.96 到 42.03 MiB，文件與節點數不變。命中停放視窗的可操作／完整顯示 P95 為 380／571 毫秒，仍超標。 |
| 16　低儲存空間 | 部分驗證 | [4 MiB 網站配額](verification/238-turbo/storage/rescue.json)觸發 IndexedDB 的 QuotaExceededError。匯出的 SQLite 通過完整性檢查，解除限額後重試成功。另測[分頁配額、草稿恢復和帳號切換](verification/238-turbo/drafts/faults.json)與[朋友圈儲存失敗](verification/238-turbo/social/background.json)。尚未測系統磁碟整體空間不足。 |
| 17　弱網與高延遲 | 部分驗證 | [本機伺服器限速及中斷](verification/238-turbo/network/reconnect.json)涵蓋固定延遲、上下載速率、離線、回連、續寫及存檔。瀏覽器節流下另有事件不一致，尚待實體行動網路和丟包率測量。 |
| 18　閃退後恢復草稿 | 已驗證 | [Chromium 渲染程序崩潰](verification/238-turbo/drafts/faults.json)後同一分頁恢復私聊和群聊的最後一筆輸入。私聊走實際介面，群聊測共用儲存層。關閉分頁、作業系統強制終止和斷電不在這次驗證內。 |
| 19　跨裝置同時修改 | 部分驗證 | [兩個隔離瀏覽器用戶端](verification/238-turbo/sync/profiles.json)同時以第 3 版提交，僅一筆進到第 4 版。另一端保留本機變更，確認取回後可撤銷，雲端版本不被覆寫。另測[資料庫併發](verification/238-turbo/sync/session-versions.json)。限本機通訊與新版協定，正式服務、實機及舊版相容性待驗。 |
| 20　模型失敗與扣款重試 | 部分驗證 | [官方請求處理](../supabase/functions/llm/handler_test.ts)、[退款重放](verification/238-turbo/wallet/replay-after.json)及本機資料庫已測。未產生真實交易。 |

## 仍需優先處理

| 優先順序 | 驗收依據 | 還需要的證據 |
|---|---|---|
| P0　聊天、啟動與互動延遲 | [重開聊天](verification/238-turbo/reopens/parked-chat.json)可操作及完整過渡 P95 為 220／314 ms，[後續另測](verification/238-turbo/reopens/chat-recheck.json)為 181／339 ms，完整過渡仍超過 300 ms。[40 輪心象讀取](verification/238-turbo/state/first-read.json)中，新版首次 P95 為 2,039.3 ms，後續 P95 仍為 1,052.5 ms。[500 名角色](verification/238-turbo/home/startup.json)本機重新導覽 P95 為 3,088 ms。[4,157 個測試檔](verification/238-turbo/storage/reader.json)的另一個情境中，本機 API 可用時間 P95 為 2,438 ms，單看檔案讀取的 P95 未下降。 | 量測按下至繪製、歷史閱讀穩定性、中文輸入和續傳。實機首次啟動、熱快取及背景還原分開驗證。 |
| P0　交易、同步、故障恢復 | 本機測試涵蓋併發寫入、重播、退款及版本衝突。GitHub 提交不會自動套用正式資料庫的變更。 | 先備份，在可還原環境核對[送審](../supabase/migrations/20270106_warmth_market_submissions.sql)、[語音預留](../supabase/migrations/20270107_warmth_voice_reservations.sql)、[存檔版本](../supabase/migrations/20270108_warmth_save_versions.sql)，依序驗證資料庫、服務函式與用戶端。正式切換前需確認舊用戶端處理方式、個別交易收據及回滾。保留會員定價及現有分成。 |
| P1　跨裝置體驗 | 有本機瀏覽器、受控服務和建置結果。 | 實體 Windows、Android、iOS 需測網路切換、藍牙、權限、低電量、背景收回、90／120 Hz 和輔助功能。驗證角色設定與記憶編輯後的多端一致性。 |
| P1–P2　完整流程 | [社交分頁](verification/238-turbo/social/feed-pages.json)和[維護工作](verification/238-turbo/schedule/maintenance.json)有可重跑的本機結果。 | 逐一驗證角色、社交、生活、素材、主題、創作審核、工具授權與其餘遊戲的失敗復原及取消。真實模型人格品質、商用音色和創作者收益仍需正式服務或經授權的測試環境。 |

公開服務可用性 99.9% 需要指定觀測期間和服務端監控資料。瀏覽器測試沒有量到的 CPU、GPU、電量及溫度不填入推估值。P95 採最近秩法，樣本少於 20 次時即為最大值。任何單項通過均限該次工作負載。
