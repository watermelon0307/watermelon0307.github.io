# 上線前檢查

把網站每一頁真的打開一次：簡體／繁體、六種色調（霧、夜、深夜、灰、粉、薄荷）、三種尺寸（手機 390、平板 820、電腦 1280）。
有下面這些問題就算失敗，不該上線。

| 問題 | 怎麼判斷 | 舊問題可以先記著嗎 |
|---|---|---|
| 卡死 | 頁面打開後 30 多秒都叫不動（只是很忙、最後有回應的算「很慢」，只提醒不擋） | 不行，一律擋 |
| 開不了 | 載入失敗、白畫面 | 不行 |
| 入口 | 開場「輕觸，進入夢境」40 秒內沒好、變成「重新載入」、按了沒反應、或按了之後卡死（真的會按一下；簡體、繁體都測） | 不行 |
| 主畫面 | 打開網站（index.html）60 秒內沒有進到開場（沒登入的人會被帶去開場）、開場按鈕沒好、或卡死 | 不行 |
| 錯誤 | 沒接住的程式錯誤 | 可以（記在 baseline.json） |
| 缺檔 | 頁面要的本站檔案不存在 | 可以 |
| 跑版 | 畫面比螢幕寬、可以左右滑 | 可以 |
| 搶字 | 有程式一直把簡體轉換改回去（簡體卡死的前兆） | 可以 |

「可以」的那幾種：本來就有的舊問題記在 `baseline.json`，只擋**新出現**的。

## RE:CORE 桌面搜尋與中斷復原

以下測試使用本機網頁和獨立的瀏覽器資料。在指令前加 `CHECK_WEBKIT=1` 可切換到 WebKit。

```sh
node tools/check/desktop-language.e2e.mjs
node tools/check/desktop-catalog.e2e.mjs
node tools/check/desktop-retry.e2e.mjs
node tools/check/optional-services.e2e.mjs
node tools/check/desk.e2e.mjs
```

桌面測試涵蓋五種語言、320px 畫面、輸入法組字、自訂圖示與改名。中斷面板程式和樣式下載後，重試應只開一個面板，離開後不得自動重新開啟。舊的復原按鈕不可覆寫較新的排列。劇場和擴充服務應等到使用時才載入，取消、換帳號及重試時只處理當前要求。

新增或修改桌面文案時，請修改 `os/i18n.js` 裡的 `desk.*`，執行 `node tools/check/offline-carry.mjs --write` 產生桌面文字表及離線版本指紋，再用同一指令去掉 `--write` 確認一致。

## RE:CORE 記憶館與桌面提示

```sh
node tools/check/memory-projection.e2e.mjs
node tools/check/memory-sleep.e2e.mjs
node tools/vec-test/shore.e2e.mjs # 記憶來源、同名角色、面板拖曳與背景休眠
SHORE_CANVAS=none node tools/vec-test/shore.e2e.mjs
SHORE_CANVAS=throw node tools/vec-test/shore.e2e.mjs
SHORE_CANVAS=back node tools/vec-test/shore.e2e.mjs
node tools/perf-test/memory-fade.e2e.mjs # 支援 WebGL2 的瀏覽器，含輕量場景
node tools/check/memory-card.e2e.mjs # 實際 PNG 匯出、失敗、切換角色、鎖定與文字節錄
node tools/check/memory-timeline.e2e.mjs # 時光切片分頁、失效及重建
node tools/check/memory-assets.e2e.mjs
node tools/check/memory-query.e2e.mjs
node tools/vec-test/recall-history.e2e.mjs
RECALL_HISTORY_ROWS=100000 node tools/vec-test/recall-history.e2e.mjs
node tools/vec-test/recall-mark.e2e.mjs
node tools/vec-test/preference-safety.test.mjs # 容量、設定格式及身分變更
node tools/vec-test/preference-safety.e2e.mjs # 320px 關閉、同分頁重開、重試、重新授權
EVIDENCE_ROWS=50000 node tools/vec-test/evidence-upgrade.e2e.mjs # 舊索引、異常資料、重開和撤銷
node tools/perf-test/memory-lifecycle.e2e.mjs
node tools/vec-test/memory-layout.test.mjs
node tools/perf-test/memory-layout.e2e.mjs
node tools/perf-test/memory-idle.e2e.mjs
node tools/tutorial-test/home-busy.e2e.mjs
node tools/tutorial-test/install-guide.e2e.mjs # 五語安裝提示、剪貼簿不可用、延遲授權和離線圖示
```

以上測試也可在指令前加 `CHECK_WEBKIT=1`。記憶館的完整檔案供本人查看，常駐摘要則依角色、來源、授權和撤回情形篩選。測試以本機資料核對兩者，同時檢查切換角色、輸入法組字、查詢取消、背景合併與前景復原。向量程式下載失敗時仍可閱讀記憶，手動重試要接回主畫面的同一個索引。修改記憶更正文案後，以 `node tools/check/offline-carry.mjs --write` 同步語言表和離線指紋，再跑 `offline-install.test.mjs`、`offline-warm.test.mjs`，確定舊檔與不完整下載不會蓋掉可用版本。

星圖以 96 筆為一頁。比對兩種繪圖模式的座標、文字關聯和時間線後，再測試背景運算取消、返回時重用、無法啟動 Worker 時的分段運算及末頁。輕量版的 WebGL 測試另驗證減少動態效果時，靜置、縮放和恢復繪圖的次數。

首次使用者停在小組件移除確認、拖曳編輯、應用搜尋或長按選單時，教學與安裝邀請都應暫停，回到空閒桌面才依序出現。另以 `node tools/tutorial-test/home-prompts.e2e.mjs` 驗證切換應用、背景執行及系統遮罩。

記憶引用測試使用獨立的本機資料庫。分支各自取最近一頁，再依時間及訊息順序合併。核對大圖、音訊原檔、隱藏版本和隔離頻道均不進入摘要。標記測試涵蓋重送、較新的決定、寫入失敗、儲存空間不足及重開後的結果。記憶館被其他應用蓋住時應卸下星圖，返回後才讀取累積的變更。

## RE:CORE 聊天載入、小說模式與返回

```sh
node tools/check/chat-locale.test.mjs
node tools/check/chat-order.e2e.mjs
node tools/perf-test/chat-multiselect.e2e.mjs
node tools/perf-test/static-template.mjs
TEMPLATE_BROWSER=webkit node tools/perf-test/static-template.mjs
node tools/perf-test/runtime-recovery.e2e.mjs
node tools/perf-test/page-modules.e2e.mjs
node tools/cloud-save-test/history-probe.e2e.mjs
node tools/relay-test/official-auth.e2e.mjs
node tools/relay-test/quota-lifecycle.test.mjs
node tools/check/vn-entry.e2e.mjs
node tools/check/vn-draft.e2e.mjs
HOME_HOLD_REACT=1 node tools/perf-test/home-parse.e2e.mjs
node tools/perf-test/history-return.e2e.mjs
node tools/perf-test/notify-center.e2e.mjs
```

桌面和單聊把隱藏範本保留為文字，掛載時才建立控制項。修改範本或 `os/lib/dc-runtime.js` 後，執行 `node tools/check/offline-carry.mjs --write`，再核對上面的範本與復原測試。測試應顯示編譯結果與舊版一致，缺檔時只重試一次或提供返回，並保留原本桌面。如果重新生成顯示程式，需一併保留檔內的餘溫修訂。

存檔查詢測試會刻意在取得憑證前和下載中途離頁，確認舊請求不重送、不覆蓋下一個身分，也不會阻止離頁。另以獨立測試帳號執行 `tools/cloud-save-test/quiet-sync.e2e.mjs`，確認斷線編輯在重開後只提交一次。

語言檔由 `os/i18n.js` 產生。只把聊天用的字串與格式規則寫進兩份聊天文件，避免同時載入所有設定與其他應用的字典。更動原始翻譯後執行 `node tools/check/offline-carry.mjs --write`。測試會比對五種語言的文字、跨日時間與搜尋計數。

用獨立測試帳號打開單聊與群聊，核對輸入框在擴充工具仍下載時可用，延遲完成、切換對話、登出與連按都不應蓋掉草稿或誤開小說。再讓瀏覽器延後、忽略或拒絕返回，確認通知中心和下一次返回仍能正確運作。

將 `OFFLINE_BASE` 設為升級前的網站根目錄。在各自的新測試環境依序執行下列指令，驗證 Service Worker 換版後立即斷網的結果。曾開啟小說模式的裝置應能用新版程式重開，僅看過普通聊天的裝置保留輕量入口。首次下載小說資源仍需連線。

```sh
OFFLINE_STORY=visited node tools/check/offline-upgrade.e2e.mjs
OFFLINE_STORY=cold node tools/check/offline-upgrade.e2e.mjs
```

若要測 WebKit，請在指令前加上 `CHECK_WEBKIT=1`，離線換版另加 `OFFLINE_DROP_TEST=1`。修改小說程式與樣式後，請用 `node tools/check/offline-carry.mjs --write` 更新快取指紋。

## 怎麼跑

```sh
node tools/check/check.mjs                      # 每頁 6 種組合（語言、色調、尺寸都會輪到），幾分鐘
node tools/check/check.mjs --full               # 每頁 36 種組合全跑（慢）
node tools/check/check.mjs --pages Music.dc,Store   # 只跑幾頁
node tools/check/check.mjs --pages Mystery,RoundTable,Wander --jobs 3 --timings
node tools/perf-test/w3d-light.mjs            # 本機 SwiftShader 核對暖光資料與六種材質，指定 --write 重新產生
node tools/perf-test/w3d-light.mjs --persona  # 調香室的環境光與材質，指定 --write 重新產生
ROOM_CASE=delivery node tools/perf-test/chat-recovery.e2e.mjs # 已讀保護、語音轉換、延遲快照與重開存檔
ROOM_CASE=display node tools/perf-test/chat-recovery.e2e.mjs  # 萬則歷史、私聊按鍵與點擊、回執順序、重開存檔。可加 DISPLAY_COUNT=50 PERF_CPU=4
ROOM_CASE=display DISPLAY_PHASES=1 DISPLAY_COUNT=5 PERF_CPU=4 ROOM_OUT=/tmp/warmth-phases.json node tools/perf-test/chat-recovery.e2e.mjs # 逐幀查捲動，會額外讀取排版，與速度基準分開
node tools/perf-test/window-roots.e2e.mjs # 主畫面、聊天、筆記和設定的視窗縮放，確認主容器不依賴讀取尺寸來定位
node tools/perf-test/window-cache.e2e.mjs # 兩格快取、立即重開、背景播放與省電上限
node tools/perf-test/window-cost.e2e.mjs # 三格和四格快取、單次使用、重建成本、四分鐘回收
node tools/perf-test/library-input.e2e.mjs # 鍵盤、觸控、重複點擊與關閉後還原焦點
node tools/perf-test/tab-swap.e2e.mjs # 分頁訊號、取消、框架重用、世界書重試和載入逾時
node tools/perf-test/motion.e2e.mjs # 轉場模式、按壓、滑動取消及減少動態
node tools/check/angel-inbox.e2e.mjs # 聊天內的角色動態、發文與留言草稿、桌面側欄、50 項興趣
node tools/check/angel-speed.e2e.mjs # 大型對話列表、延後載入、斷線重試、背景暫停與基本介面後備
node tools/check/angel-viewport.e2e.mjs # 聊天的載入優先順序、全寬手機與寬視窗切換、保留搜尋和背景
node tools/check/angel-readability.e2e.mjs # 六種色調下的搜尋提示、未讀數、對話預覽、貼文來源和桌面角色帳號對比
node tools/perf-test/chat-launch.e2e.mjs # 延遲與缺件時的聊天介面、好友模組順序、角色與好友篩選、首批資料和重試按鈕
ROOM_CASE=panels node tools/perf-test/chat-recovery.e2e.mjs # 八個對話框、捲動位置和雙方頭像裝飾
node tools/perf-test/notes-pages.e2e.mjs # 搜尋、分頁、卡片與清單、末頁刪除、儲存與直接開啟
node tools/check/benchmarks-v151.test.mjs # 核對前後版順序、合併百分位、耗時計算及異常輸入
node tools/check/notes-merge.test.mjs # 三方合併，檢查衝突、副本、刪除與格式
node tools/perf-test/notes-chat.e2e.mjs # /note 新增後重開已在背景的備忘錄，從舊版捷徑開啟
node tools/perf-test/notes-concurrent.e2e.mjs # 同帳號兩份編輯器、儲存失敗、權限改變及分頁捷徑
node tools/perf-test/notes-photos.e2e.mjs # 核對只讀取當前的圖片、切換筆記與上鎖後取消待處理的讀取
node tools/perf-test/notes-purge.e2e.mjs # 取消與確認永久刪除、版本和共用圖片、寫入失敗及圖片清理重試
node tools/perf-test/notes-derived.e2e.mjs # 私密摘要、版型與衍生筆記保留畫面鎖，切換筆記時取消整理結果
node tools/perf-test/notes-privacy.e2e.mjs # 介面上鎖、取消輸入、私密內容預覽及切到背景
node tools/perf-test/window-ready.e2e.mjs # 相簿在四種尺寸的就緒訊號、資料庫受阻、原地重試。可指定 WINDOW_OUT 和 WINDOW_SHOTS
node tools/perf-test/album-index.e2e.mjs # IndexedDB 查找、批次修改、清除、拒絕寫入和過時的瀏覽紀錄
ALBUM_LINK=1 node tools/perf-test/album-privacy.e2e.mjs # 封面、最近刪除、重新上鎖與同身分視窗間的隱私變更
node tools/perf-test/album-menu.e2e.mjs # 相簿素材選單、移動與復原
node tools/check/roadmap.e2e.mjs # 以原始 HTML 和離線瀏覽器檢查年度清單、分頁合併、還原與停用儲存
ROADMAP_EXHAUSTIVE=1 node tools/check/roadmap.e2e.mjs # 另測全部 4,096 種勾選組合，在記憶體核對每次匯出
node tools/check/review-2027.e2e.mjs # 以斷網設定檔核對兩代 HTML 副本、JSON、舊版 Markdown、跨分頁衝突與列印
node tools/check/offline-install.test.mjs # 換版核對必要檔、前次未完成的快取、低容量、省流量與寫入失敗
node tools/check/offline-delay.test.mjs # 預載逾時與排程釋放
node tools/check/offline-warm.test.mjs # 預載核對的有效期限、版本、斷網和異常回應
node tools/check/offline-delay.e2e.mjs # 連線仍在但沒有回應時的前景讀取
node tools/check/asset-recovery.test.mjs # 同版快取、重試條件、退避、取消及跨視窗共用上限
node tools/check/asset-recovery.e2e.mjs # 502／503／504 後套用 CSS、僅執行一次程式、離線比對檔案
node tools/check/boot-copy.e2e.mjs # 啟動下載與解壓中斷、同版快取復原、拒絕舊版與損壞的副本
OFFLINE_BOOT_REOPEN=1 node tools/check/offline-upgrade.e2e.mjs # 真實離線換版，角色庫與資料庫引擎同時中斷
SEARCH_RECORDS=symbols SEARCH_GAPS=1 ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs # 每 128 則略過一則，仍可找到鄰近文字、圖說、字幕和表情符號
ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs # 十萬則長文、分批查詢、取消及可見範圍
node tools/check/document-recovery.e2e.mjs # 首次打開生活頁、無憑證重試、既有快取與不重送 API
node tools/check/offline-resume.test.mjs # 換版暫存、當前版本隔離、空間限制、網路錯誤與無效回應
node tools/check/offline-resume.e2e.mjs # 最後一個檔案連續兩次中斷，重新核對主程式
REPLACE_STAGED=1 node tools/check/offline-resume.e2e.mjs # 伺服器替換了同版本的主程式
node tools/check/offline-reconnect.test.mjs # 驗證離線暫停、重連去重、冷卻時間及服務程式延遲就緒
node tools/check/offline-upgrade.e2e.mjs # 真實瀏覽器安裝、載入舊版、模擬更新 503、重啟與離線讀取草稿。可設 OFFLINE_BASE 指向本機的舊版資料夾
OFFLINE_GUESTS=1 OFFLINE_APPS=1 OFFLINE_NOTES=1 OFFLINE_SEND=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs # 兩個群聊腳本分別中斷，保留已快取的備忘錄、相簿與世界書。權限程式 503 時保留舊版。換版後離線從設定停用主動聯絡、感知與裝置權限，重開核對。斷網送出、重開、重連核對手動等待數。離線 16 秒後由瀏覽器通知恢復連線，程式自動預載，再斷網比對八個聊天擴充檔的 SHA-256
node tools/relay-test/response-body.test.mjs # 內容與標頭分離、SSE 空心跳、有效字數、失敗及退回
node tools/relay-test/quota-concurrency.test.mjs # 用獨立的本機 PostgreSQL 測試同收據競爭、跨日共用月額度及延遲退回
node tools/relay-test/stream-reader.test.mjs # 首字等待、保活訊號、語意完整的工具指令、取消與結算尾段
node tools/relay-test/chat-burst.test.mjs # 重送「說完了」、不同資料庫、重疊批次、計時器與失敗復原
node tools/check/burst-recovery.test.mjs # 用虛擬時鐘檢查分批等待、輸入暫緩、撤回及過期的「現在回」
node tools/check/ime-lookup.e2e.mjs # 離線聲母簡拼、繁簡體、注音與學習隔離
OFFLINE_IME=1 OFFLINE_BASE=../warmth-before node tools/check/offline-upgrade.e2e.mjs # 升級後立即斷線，以原詞庫輸入
node tools/check/auto-burst.e2e.mjs # 中文輸入法、快速連發、立即回覆、換批防重與重新載入
node tools/check/live-activity.e2e.mjs # 不同時區、鎖定、單日與每週作息、人工重排並行、靜默與隔離
node tools/perf-test/room-context.e2e.mjs # 4,105 筆庫存，核對房間佈置、禮物來源、角色加成及實際讀出的列數
node tools/cloud-save-test/fixed-reads.e2e.mjs # 實際 SQL.js 雙存檔、交替綁定、回滾、直接更新、觸發器、匯出、結構變更
node tools/perf-test/reply-grouping.e2e.mjs # 本機私聊六輪，核對人格、心境、連發計時和請求準備統計。模擬供應端，localMs 不含模型推理
ROOM_CASE=burst node tools/perf-test/chat-recovery.e2e.mjs # 手動連發、舊回執、封檔、刪除及兩次重開，核對等待數和操作按鈕
PERF_ONLY=stream PERF_CPU=1 node tools/perf-test/perf.mjs # 在聊天室驗證斷線、逾時保留部分回覆、手動接續與過時寫入
node tools/check/group-index.e2e.mjs # 群名單權限、暫停到期、連發合併、群組異動、輸入法、失敗恢復、撤回及切換帳號
node tools/perf-test/group-index.e2e.mjs # 500 個本機角色及私聊、10 個群聊。交錯讀取 16 輪並列出回傳大小與 P50、P75、P95 毫秒數
node tools/perf-test/chat-jump.e2e.mjs # 中斷回到最新訊息、快速換房與舊捲動事件
ROOM_CASE=sendRecovery PERF_FIXTURE=sqlite node tools/perf-test/chat-recovery.e2e.mjs # 私聊同文重送、早到回執、翻頁、引用與列表預覽
node tools/check/group-delivery.e2e.mjs # 群聊回執順序、時差、舊頁、已修改草稿與引用重送
node tools/check/group-history.e2e.mjs # 1,141 則和 343 則。另以 GROUP_OBSERVER=delayed、GROUP_OBSERVER=missing 測試延遲通知與無通知環境
OFFLINE_GROUP=1 node tools/check/offline-upgrade.e2e.mjs # 群聊離線升級、舊草稿及檔案缺漏時回退
node tools/check/offline-link.test.mjs # 快取文件斷線、連線狀態有效期限與限記憶館使用的提示
OFFLINE_GROUP=1 OFFLINE_DROP_TEST=1 CHECK_WEBKIT=1 node tools/check/offline-upgrade.e2e.mjs # 保持聯網訊號，回退時關閉本機伺服器，驗證星圖、群組與舊草稿
node tools/check/vn-draft.e2e.mjs # 切換私聊與群聊、取消聽寫、換行與提及、寫入失敗、雙模式草稿復原
node tools/check/angel-events.test.mjs # 社團日期、時長、參與、關係、權限與讀取次數
node tools/check/angel-events-guard.e2e.mjs # 交易中斷、撤回、恢復與背景邀約判斷
node tools/check/agenda.test.mjs # 行事曆更新的時限、帳號與可見範圍
node tools/check/life-budget.e2e.mjs # 今日摘要、生日與紀念日只讀取需要的角色欄位
node tools/check/calendar-batch.e2e.mjs # 129 個角色、47,085 筆歷史資料、權限撤回及查詢計畫
node tools/check/agenda.e2e.mjs # 工作空間、社團、本週、群聊與重新進入
ANGEL_DESKTOP=1 node tools/check/agenda.e2e.mjs # 桌面視窗重跑
node tools/check/angel-world.test.mjs # 章節、分支、授權、千人上限與回滾
node tools/check/angel-world.e2e.mjs # 世界事件、出席、行事曆、玩家選擇與下個篇章
ANGEL_DESKTOP=1 node tools/check/angel-world.e2e.mjs # 桌面視窗重跑
node tools/check/angel-events.e2e.mjs # 手機社團表態、臨時改期、報到、重開存檔
ANGEL_DESKTOP=1 node tools/check/angel-events.e2e.mjs # 桌面重跑同一流程
node tools/check/angel-sharing.test.mjs # ANGEL.NET 生活分享、輪替、安靜時段與遲到的模型回覆
node tools/check/angel-sharing.e2e.mjs # 開啟與撤回授權、活動類別與心情隱藏
node tools/check/angel-revoke.e2e.mjs # 生成期間停用再恢復，原請求不得發布
node tools/check/phone-permission.e2e.mjs # 手機、日記授權、延遲回覆、到期及共用重試
node tools/check/phone-pair.e2e.mjs # 兩部角色手機並行讀取、角色封鎖和共同對話
node tools/check/phone-lease.e2e.mjs # 行動版到期、手動上鎖、跨視窗撤回及切換角色
PHONE_DESKTOP=1 node tools/check/phone-lease.e2e.mjs # 桌面版重跑
node tools/check/phone-directory.e2e.mjs # 角色聯絡人、最近七天、鎖定、撤回後遲到的資料
PHONE_DESKTOP=1 node tools/check/phone-directory.e2e.mjs # 桌面版重跑
node tools/check/angel-contacts.e2e.mjs # 生活排程實際出席、暫存的主頁與手機授權
PHONE_DESKTOP=1 node tools/check/angel-contacts.e2e.mjs # 桌面側欄
PERF_ONLY=angel node tools/perf-test/perf.mjs # 額度測試使用完整角色，讀書會涵蓋 07:29 休息和 07:30 醒來
node tools/check/angel-music-privacy.e2e.mjs # 電台歌單、手機隱私鎖、深夜故事與中斷
node tools/check/living-soul.test.mjs # 活動選擇、心情與時間邊界
node tools/check/living-soul.e2e.mjs # 不開聊天室補算 72 小時，取最近 24 小時，暫停後不補發
SOUL_DESKTOP=1 node tools/check/living-soul.e2e.mjs # 桌面端經由生命檔案開啟角色手機
node tools/check/living-soul-guard.e2e.mjs # 五種延遲生成、撤權後再開、SQLite 交易回滾
node tools/check/memory-correction.e2e.mjs # 更正讀書會時間、重建索引與重啟，核對模型收到的情境及撤權後的延遲結果
node tools/vec-test/memo-scope.e2e.mjs    # 多選記憶的 24 種來源限制、延遲回覆、撤權和過期草稿
node tools/vec-test/memo-boundary.e2e.mjs # 名稱和多媒體內容、原始模型回傳、個資模組故障與 60 則上限
node tools/vec-test/memo-commit.e2e.mjs   # 同時確認、SQLite 回滾、IndexedDB 中斷、再次存檔與出處繼承
node tools/vec-test/memo-rollback.test.mjs # 使用 Node 22 以上的 node:sqlite，檢查回溯 2,400 則、整批清空與取消排程
node tools/cloud-save-test/memo.e2e.mjs   # 三個隔離設定檔同步出處，驗證離線排除、跨裝置禁止重送草稿和永久刪除
node tools/cloud-save-test/memory.e2e.mjs # 雙裝置 SQLite 實測，涵蓋離線修改、遺失回執與舊版本延遲送達
STUDY_LEDGER=1 PG_BIN="$(pg_config --bindir)" node tools/cloud-save-test/memory.e2e.mjs # 衝突解決後送出訊息、主線 503、備援回覆、PostgreSQL 結算與重開驗證
node tools/cloud-save-test/manual-transfer.e2e.mjs # 完整 App 分頁交接兩次、關閉寫入頁後接手、重送與撤回、只回覆一次
node tools/cloud-save-test/manual-transfer.e2e.mjs --interrupted # 儲存失敗時保留寫入權，重試包含交接期間的編輯
node tools/cloud-save-test/writer-claim.e2e.mjs # 寫入協調元件重試、拒絕、延遲取得鎖，核對舊檔
node tools/cloud-save-test/quiet-open.e2e.mjs # 重開未修改的存檔，核對新訊息、遺失索引與中斷工作是否確實儲存
node tools/cloud-save-test/portable.e2e.mjs # 下載、解壓雲端檔、舊版升級中斷與重試，確認連線設定留在裝置上
node tools/cloud-save-test/backup-lifetime.e2e.mjs # 每日備份跳過重掃、主檔與附件、容量不足與切換身分、還原時插入新編輯
node --test tools/cloud-save-test/acknowledged.test.mjs tools/cloud-save-test/cloud-save.test.mjs # 更換存檔後的舊回執不得蓋過新進度
# 下列四項使用拋棄式本機 PostgreSQL、GoTrue、PostgREST、Storage 和靜態站。只接受 127.0.0.1 的 LOCAL_SUPABASE_URL、LOCAL_WEB_URL，並需提供測試站的 LOCAL_ANON_KEY。
node tools/cloud-save-test/flush-receipt.e2e.mjs # 開站查版本時開啟同步，共用查詢，有新變更才新增版本
node tools/cloud-save-test/flush-receipt.e2e.mjs --webkit
node tools/cloud-save-test/quiet-sync.e2e.mjs # 離線寫入關頁，下次開啟時沒有任何點擊也應只同步一次
node tools/cloud-save-test/quiet-sync.e2e.mjs --webkit
node tools/cloud-save-test/media-write.e2e.mjs # 上傳、頭像競爭、圖片檔案提交、還原與重開後核對
MEDIA_QUOTA=1 node tools/cloud-save-test/media-write.e2e.mjs # 暫存來源的 4 MiB 配額，解除後重試
node tools/cloud-save-test/device-writes.e2e.mjs # 首次金鑰、連線交易中斷、舊金鑰衝突和同機雙帳號
node tools/cloud-save-test/device-fast.e2e.mjs # 獨立資料庫一萬筆，區分裝置寫入和完整 SQLite 快照
node tools/cloud-save-test/connection-destinations.e2e.mjs # 主機、協定、路徑與遮罩金鑰
node tools/cloud-save-test/connection-stop.e2e.mjs # 服務變更後停止舊測試、看圖、工具列舉與圖片下載
ROOM_CASE=voice node tools/perf-test/chat-recovery.e2e.mjs # 角色語音條總開關、單一私聊與生成途中變更
ROOM_CASE=wallet node tools/perf-test/chat-recovery.e2e.mjs # 餘額貼邊、聊天帳單和充值返回
ROOM_CASE=receipt node tools/perf-test/chat-recovery.e2e.mjs # 320 像素、五種語言的交易待確認通知、用量查詢與聊天帳單重試
ROOM_CASE=affection node tools/perf-test/chat-recovery.e2e.mjs # 好感度歷史補計、首次送達、跨日、重試和小組件
node tools/perf-test/w3d-rooms.e2e.mjs         # 主題地圖、宅邸與調香室可見繪製、切換、環境光資源故障
node tools/perf-test/w3d-start.e2e.mjs        # 等到三頁的 3D 畫面可見，再切換頁面檢查卸載
node tools/check/check.mjs --out 截圖資料夾        # 有問題的畫面存成截圖
node tools/check/check.mjs --update-baseline    # 修好舊問題、或確認新的不是問題之後，更新基準
```

用 `--pages` 複查時沿用全站排序，語言、色調、尺寸與完整巡檢一致。`--timings` 逐行記錄每個組合的 `peak`，單位為毫秒。這是兩次探測時已觀察到的單次最長主執行緒任務，0 表示尚未收到長任務紀錄。另用 `w3d-start.e2e.mjs` 追蹤到畫布可見，確認有送出繪製指令與三角形。兩種測試的觀察時間不同，請分開比較。

需要 Playwright（Chromium）。本機沒有的話：`npm i --no-save playwright && npx playwright install chromium`。

外部網址一律擋掉，結果不受網路影響；所以登入、雲端存檔、付款這些要連後端的功能不在這裡檢查。
用的是 Chromium，不是 iPhone／iPad 的 Safari：Safari 特有的問題（捲動、輸入框放大、安全區域）這裡測不到。

## V1.5.16 啟動檔與角色資料卡

**更新清單**　修改網站版本或清單中任何檔案時，先確認 `index.html` 的 `yw-build` 與 `sw.js` 的 `VERSION` 一致。完成程式修改後，在倉庫根目錄執行以下指令並檢閱差異。

```sh
node tools/check/offline-carry.mjs --write
git diff -- sw.js
node tools/check/offline-carry.mjs
node tools/check/offline-carry.test.mjs
node tools/check/offline-install.test.mjs
```

`--write` 只更新 `sw.js` 裡的公開檔案清單與啟動檔清單版本。一般檢查不寫入。若啟動檔清單版本落後，瀏覽器會停用這批檔案的沿用，繼續一般線上預載。安裝測試會驗證這條回退路徑並提醒維護者。獨立的清單檢查仍會指出過期。三份角色資料卡程式也受啟動檔清單版本限制。

**實際升級測試**　使用 Node 22 以上和 Playwright Chromium。可指定 `OFFLINE_BASE` 為前一版的絕對路徑，讓本機伺服器切換兩個真實版本。下列指令從各自獨立的瀏覽器設定檔開始。設 `OFFLINE_OUT` 可匯出 JSON。

```sh
OFFLINE_STARTUP=1 OFFLINE_AUDIT=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
OFFLINE_STARTUP=visited OFFLINE_AUDIT=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
OFFLINE_STARTUP=stale OFFLINE_AUDIT=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
OFFLINE_STARTUP=voice OFFLINE_CHAT=1 node tools/check/offline-upgrade.e2e.mjs
```

- `1` 驗證舊版已有的一般預載檔和舊版可能未下載的角色資料卡程式。對照組需使用支援本次清單中一般預載檔的版本，例如 V1.5.15。
- `visited` 在舊版仍連線時先開啟聊天室，等待角色資料卡三個模組掛載。升級不得重新下載相同的三份程式。
- `voice` 模擬上一版 `yw-voice-out.js` 內容不同。配合 `OFFLINE_CHAT=1` 或 `OFFLINE_ROLES=1`，檢查中斷後仍用舊版、重試只下載一次，以及離線可載入 `YWVoiceOut.speakLong`。這些檢查不發送真實語音請求。
- `RECORE_LANGUAGE=zh-Hans RECORE_RUNS=1 node tools/perf-test/recore.mjs` 以本機帳號開啟簡體桌面，取樣後分別確認主頁與桌面視窗的狀態。可換成 `zh-Hant`。以 `node tools/hans-test/dom.e2e.mjs` 驗證切換時略過範本與編輯區、既有內容的還原，以及動態加入的標籤。兩個命令均支援 `CHECK_WEBKIT=1`。
- `node tools/hans-test/switches.e2e.mjs` 來回切換 320 列標籤。每列有 7 個元素，檢查次數以每列 8 次為上限，耗時僅供觀察。單獨開啟 `CHECK_WEBKIT=1` 可在 WebKit 重測。
- `stale` 還會讓簡體轉換檔的內容改變，要求換版時只補抓一次，離線後核對檔案摘要。
- `stale` 讓舊版的 `os/fx.css` 和 `os/mcp-chat.js` 內容不同，後者補抓時回傳 503。驗證離線時跳過兩份檔案，重連後內容全部相符。
- 可與 `OFFLINE_CHAT=topics`、`OFFLINE_AUDIO=1`、`OFFLINE_DEVICE=bottle`、`OFFLINE_WORKSPACE=1` 等選項併用。曾開啟題庫時，`yw-hans.js` 仍由題庫的必要更新流程核對，選用檔案不得覆寫。

## V1.5.15 配樂開關與離線更新

在倉庫根目錄使用 Node 22 或更新版本。前兩項只讀本機檔案，後兩項使用隔離的 Chromium 設定檔和本機測試伺服器。

```sh
node tools/check/offline-carry.mjs
node tools/check/offline-install.test.mjs
node tools/check/ost-activation.e2e.mjs
OFFLINE_AUDIO=1 OFFLINE_DEVICE=bottle OFFLINE_AUDIT=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
```

- 修改清單中 27 個公開資源的內容後，執行 `node tools/check/offline-carry.mjs --write` 更新 `sw.js` 中的長度與 SHA-256，檢閱變更並照常更新網站版本號。一般檢查不會改寫檔案。單檔上限 1 MiB，整份清單小於 2 MiB。
- 驗證換版只取用固定的公開檔案。私密回應、來源或格式不符、截斷、同長異內容、相依檔不全、寫入失敗及雜湊逾時，都不得使必要檔案的安裝失效。
- 配樂測試涵蓋滑鼠、鍵盤、觸控、主動試聽、重新啟用、重設、切回分頁及另一分頁更改設定。麥克風避讓與舊版 iOS 播放路徑採模擬，不要求裝置權限。
- 設定 `OFFLINE_BASE` 為上一版原始碼的絕對路徑，可從實際舊版升級。設定 `OFFLINE_OUT` 可保留 JSON。先用合成靜音檔測試本機匯入並指定給聊天，再各中斷一次配樂引擎及設定頁程式的下載。成功換版後立即斷網，核對曲目指派與內容，實際開啟設定並更改播放模式。另比對 5 個配樂檔與 8 份已下載的公開檔，後者在升級過程不得再次請求。測試不讀取個人音檔或真實帳戶。

## V1.5.14 裝置設定、捷徑與天氣的離線更新

在倉庫根目錄執行。安裝策略與連線判定的單元測試不需瀏覽器。手機測試以暫存目錄產生 APK、AAB、IPA 的合成封裝。詳見[手機包檢查](../../docs/app/build.md)。

```sh
node tools/check/offline-install.test.mjs
node --test tools/check/offline-device.test.mjs
python3 -B native/scripts/test_verify_assets.py
node --test native/scripts/*.test.mjs
```

瀏覽器測試使用 Playwright 和 Chromium，僅連到本機測試站。可將 `OFFLINE_BASE` 指向先前版本的完整原始碼目錄，建議使用 V1.5.13。省略時會從目前的檔案建立前一版測試資料。`OFFLINE_OUT` 可指定輸出 JSON 紀錄的路徑。

```sh
OFFLINE_DEVICE=1 node tools/check/offline-upgrade.e2e.mjs
OFFLINE_DEVICE=bottle OFFLINE_APPS=1 OFFLINE_WORKSPACE=1 OFFLINE_CLOUD=1 node tools/check/offline-upgrade.e2e.mjs
```

1. 僅執行閒時預載時，不應先下載捷徑頁及天氣瓶的額外繪圖程式。開啟裝置設定後，實際點入捷徑。測試帳號不配置收件匣連線。
2. 使用虛構的城市和 21 度的歷史紀錄，檢查首頁能讀到本機資料並識別離線狀態。`bottle` 模式另載入天氣瓶 2D 相依檔，不要求裝置定位或對外查天氣。
3. 分別中斷捷徑程式和天氣模組的更新。核對新版本未啟用、舊快取保留。成功換版後立即斷網，從設定進入捷徑，逐檔核對 SHA-256。
4. 在隔離的測試環境移除一個捷徑程式並保留另一個快取的副本。核對目前版本依序回報可用、缺檔、復原。測試會放回原本的程式。

## V1.5.13 工作空間存檔與隱私

請在專案根目錄執行。瀏覽器驗收使用 Playwright 和 Chromium，僅開啟本機測試站。`profiles.e2e.mjs` 另需本機 PostgreSQL 工具和 `pg`，可用 `PG_BIN` 和 `PG_MODULE` 指定位置，使用測試程式建立的臨時資料庫。

```sh
node tools/cloud-save-test/cloud-save.test.mjs
node tools/check/workspace-save.e2e.mjs
node tools/perf-test/workspace.e2e.mjs
PROFILE_CONTENT=1 node tools/cloud-save-test/profiles.e2e.mjs
OFFLINE_WORKSPACE=1 OFFLINE_APPS=1 OFFLINE_CLOUD=1 node tools/check/offline-upgrade.e2e.mjs
```

- 兩個分頁使用同一個儲存區，模擬寫入失敗、未支援的存檔格式、隨手記衝突，以及從上一頁快取回來時已切換帳號。
- 兩個隔離的使用者環境各有不同的隨手記、排版和故障備份。逐份解壓縮送往本機模擬儲存服務的檔案，核對兩邊的釘選和實際資料，涵蓋還原、競爭寫入和撤銷。

## V1.5.12 工作空間換版與背景預載

使用 Node.js 22.13 以上、Playwright 和 Chromium。從專案根目錄執行，全部請求使用本機測試伺服器。

```sh
node tools/check/offline-warm.test.mjs
node tools/check/offline-warm.e2e.mjs
OFFLINE_WORKSPACE=1 node tools/check/offline-upgrade.e2e.mjs
OFFLINE_AUDIT=1 OFFLINE_WARM=1 OFFLINE_WORKSPACE=1 OFFLINE_SEND=1 OFFLINE_CHAT=topics \
OFFLINE_ROLES=1 OFFLINE_GUESTS=1 OFFLINE_APPS=1 OFFLINE_NOTES=1 OFFLINE_CLOUD=1 \
OFFLINE_OUT=offline-report.json node tools/check/offline-upgrade.e2e.mjs
node tools/perf-test/workspace.e2e.mjs
node tools/check/offline-delay.test.mjs
node tools/check/offline-delay.e2e.mjs
```

- `OFFLINE_AUDIT=1` 搭配 `OFFLINE_WARM=1`，會在剛換版且斷網時，以及重連預載後再次斷網時，核對這一版兩個快取中的公開靜態檔。瀏覽器可能回報網路請求失敗，但畫面仍能從快取開啟。`audit.before.hashes`、`audit.after.hashes` 逐檔比對原始碼，`recovered` 列出兩次間補齊的檔案。`absent` 表示未找到不帶查詢參數的快取鍵，帶版本參數的別名要另查。`skipped` 包含由瀏覽器管理的 `sw.js`。報告不保存網址參數或檔案內容。
- `OFFLINE_WORKSPACE=1` 用真實的本機 SQLite 檢查工作空間。確認沒有使用時不預載、開過的工作空間能離線換版、下載失敗仍可開啟原版本，並核對釘選、待辦、隨手記與分享狀態。可以加上 `OFFLINE_BASE` 指向含工作空間的前版目錄，同時設 `OFFLINE_OUT` 保存結果。
- 第一組用可控制的時鐘測試一小時邊界。每次預載都建立新的執行環境，兩次之間保留快取。須涵蓋版本變動、私有與無效回應、時鐘倒退、空間不足和紀錄損壞。
- 瀏覽器測試使用完整預載清單及合成資源。先確認每個過期檔案都真正收到 304，再停止服務、重啟、替換檔案、移除快取、安裝下一版以及斷線驗證。比較的是背景請求數，檔案內容傳輸量另外記錄。
- 可設 `WARM_OUT` 指定 JSON 報告路徑。可用 `WARM_REFERENCE=/本機/V1.5.11/sw.js` 重跑前版對照。請使用可信任的本機檔案，測試瀏覽器會執行該程式。

[測試結果與範圍](../../docs/warmth-v1.5.12-release.md)

## V1.5.11 離線聊天工具、話題資料和夢境世界線

使用 Node.js 22.13 以上、Playwright 和 Chromium，從專案根目錄執行。工具只使用本機測試伺服器與隔離的瀏覽器資料。若要驗證兩次真實提交間的升級，可將 `OFFLINE_BASE` 設為上一版的獨立完整目錄。兩版均需包含這八個聊天工具。

```sh
node tools/check/offline-install.test.mjs
node tools/check/offline-resume.test.mjs
node tools/check/offline-delay.test.mjs
node tools/check/offline-reconnect.test.mjs
node tools/check/dream-store.test.mjs
OFFLINE_CHAT=1 OFFLINE_SEND=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
OFFLINE_CHAT=topics OFFLINE_SEND=1 OFFLINE_WARM=1 OFFLINE_CLOUD=1 OFFLINE_GUESTS=1 OFFLINE_ROLES=1 OFFLINE_APPS=1 OFFLINE_NOTES=1 node tools/check/offline-upgrade.e2e.mjs
```

- `dream-store` 使用可控制的時鐘重現同一毫秒切換、另存分支與裝置時間倒退。確認重開讀到最後選擇，原線對話內容和更新時間不變，寫入失敗不會覆蓋原存檔。
- `OFFLINE_CHAT=1` 檢查已預載聊天工具、未使用過話題資料的裝置。換版前後都不會自動下載 `os/topics-data.js`。`OFFLINE_CHAT=topics` 會先透過舊版下載題庫，換版成功後立即離線開啟並檢查題目。
- 舊版測試腳本會在封檔工具內加上識別記號。要確認換版後這個記號消失、八組工具實際掛載、所有相依檔的 SHA-256 皆與新版一致。離線送出、重開和重連後只保留一筆等待使用者手動確認的訊息。
- 模擬封檔程式、語音樣式及已下載的題庫分別中斷。每回均需維持舊版、清除半成品。另測首次安裝、只使用單一工具、舊版一般頁面快取、私有回應、錯誤網址和互相矛盾的 HTTP 304。
- 可設定 `OFFLINE_OUT` 存放 JSON 結果。`chatRequests` 按檔案記錄成功換版的回應與內容位元組。`chatInterrupted` 記錄中斷時的舊版快取。`missingFiles` 是瀏覽器在斷網期間觀測到的請求失敗路徑，含其他選用功能，不等同於必要檔缺漏。

[限制與測試結果](../../docs/warmth-v1.5.11-release.md)

## V1.5.10 雲端附件、確認與離線復原

使用 Node.js 22.13 以上、Playwright 和 Chromium，在專案根目錄執行。跨裝置案例需安裝 `pg` 及 PostgreSQL，以一般使用者啟動。`PG_BIN` 指向含 `initdb` 和 `postgres` 的目錄，測試會建立臨時資料庫並只監聽本機 Unix socket。

```sh
node --test tools/cloud-save-test/content.test.mjs
node tools/cloud-save-test/transfer.test.mjs
node tools/cloud-save-test/content.e2e.mjs
node tools/cloud-save-test/snapshot.e2e.mjs # 雲端核對中改動主題與聊天，前後兩個版本保留正確配對
node tools/cloud-save-test/files.e2e.mjs # 同一筆唯讀交易讀取七個範圍，覆蓋並行寫入、關鍵檔案確認失敗
node tools/check/gift-session.e2e.mjs # 登出、交接、逾期與重按保護，僅接受本帳號的有效領取回執
node tools/tutorial-test/home-prompts.e2e.mjs # 手機教學邀請、背景暫停與安裝提示
OFFER_VIEW=320 OFFER_LANG=ja node tools/tutorial-test/home-prompts.e2e.mjs
FIRST_OFFER=1 FIRST_FOCUS=1 node tools/tutorial-test/first-chat.e2e.mjs
node tools/check/idle-shell.e2e.mjs # 背景休眠、快速切頁、內嵌頁面輸入與公告延後顯示
node tools/cloud-save-test/session.e2e.mjs
PROFILE_CONTENT=1 PG_BIN="$(pg_config --bindir)" node tools/cloud-save-test/profiles.e2e.mjs
CALL_SYNC=1 node tools/call-test/call.e2e.mjs
OFFLINE_CLOUD=1 OFFLINE_SEND=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
node tools/perf-test/notes-pages.e2e.mjs
```

- `content.e2e` 使用虛構檔案和本機服務核對 37 個路徑、重複上傳與新舊裝置還原次數。長度不一致的清單不發出任何檔案請求，內容損毀或中途登出不套用資料。
- `PROFILE_CONTENT=1` 讓兩個瀏覽器使用同一個測試帳號。預期每次確認取回時，同一附件只讀一次。改角色記憶不用重抓附件，兩份相同檔案只改一份時，另一份在重新載入、同步衝突和復原後仍維持原內容。
- `OFFLINE_CLOUD=1` 讓 `yw-cloud-save.js` 下載失敗，確認舊版仍能離線打開。更新前後都會比對 SHA-256。可用 `OFFLINE_BASE` 指向上一版的獨立目錄。
- `notes-pages` 遇到保留中的手帳視窗時，等指定的書實際開啟再匯入曲目，並驗證新增頁面的內容。

[存檔格式與測量範圍](../../docs/warmth-v1.5.10-release.md)

## V1.5.9 聯機角色輪流發言與帳號切換

前七支只需要 Node.js。它們以模擬時鐘重現登入變更、延遲回執、撤回、訂閱釋放、限速重送及多角色順序。後兩支需要 Playwright 及 Chromium，服務商由本機模擬。

```sh
node tools/link-test/inbox-session.test.mjs
node tools/link-test/guest-session.test.mjs
node tools/link-test/guest-watch.test.mjs
node tools/link-test/guest-revoke.test.mjs
node tools/link-test/guest-turn.test.mjs
node tools/link-test/guest-rounds.test.mjs
node tools/link-test/guest-post.test.mjs
node tools/link-test/guest-reply.e2e.mjs
node tools/link-test/link.e2e.mjs
```

以下測試另需本機 PostgreSQL 和 psql。將 `PGHOST` 指向隔離測試執行個體的 Unix socket 目錄，測試帳號需能建立臨時資料庫及測試角色。各支測試只使用自己的臨時資料庫，結束後清除。不要連到正式服務。

```sh
node tools/link-test/turn.sql.test.mjs
node tools/link-test/guests.e2e.mjs
WARMTH_LINK_LEGACY=1 node tools/link-test/guests.e2e.mjs
node tools/link-test/away.sql.test.mjs
node tools/link-test/away.e2e.mjs
```

- `turn.sql` 重複套用 20270114，驗證 16 個平行提交只寫一筆，8 次重取只回同一個編號。撤回、清除、跨房間與授權過期的回覆均不得寫入。
- `guests.e2e` 分別走新增的 `send_turn` 和舊資料庫相容路徑，限速後須沿用原編號。只有新函式能在同一個資料庫鎖裡同時確認回合與寫入。
- `link.e2e` 維持 45 秒內接完四句及之後 14 秒不得多回的斷言。群聊計時為模擬環境下每句的耗時，包含輪詢、請求與模擬打字。請將它與實際服務商延遲分開解讀。

[版本說明](../../docs/warmth-v1.5.9-release.md) 列出伺服器相容模式及資料庫升級限制。

## V1.5.7 記憶來源與舊檔換版

使用 Node.js 22.13 以上、Playwright 與 Chromium，在專案根目錄執行。測試會建立獨立的本機網站，使用測試角色，無須設定模型金鑰。

```sh
node tools/device-test/run.js memory-fiction
node tools/check/recall-scope.test.mjs
node tools/vec-test/source-plan.test.mjs
node tools/vec-test/revoke.e2e.mjs
node tools/vec-test/forget.e2e.mjs
node tools/vec-test/sources.e2e.mjs
node tools/check/offline-install.test.mjs
OFFLINE_ROLES=1 OFFLINE_GUESTS=1 OFFLINE_APPS=1 OFFLINE_NOTES=1 OFFLINE_SEND=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
```

- `source-plan` 從一份舊表重複執行升級，使用兩萬筆記憶和兩萬條待辦核對索引、讀取上限和角色隔離。
- `revoke` 檢查模型輸入、撤權時的取消訊號、晚到回覆、題目版本與整理建議套用。`forget` 驗證大型更正歷史、交易回滾、原始對話、摘要、足跡與向量索引。`sources` 會故意中斷寫入，再獨立開啟保存檔，確認回報、重試和重新載入。
- `OFFLINE_ROLES=1` 搭配 `OFFLINE_APPS=1` 測試已使用的生命檔案、角色手機、夢境和時鐘。可以另設 `OFFLINE_BASE` 指向已含這四項功能的舊專案目錄，例如 `fd6f2236`。測試使用一筆關閉中的鬧鐘。若舊版沒有這些應用，省略 `OFFLINE_ROLES` 即可執行原本的相容性檢查。
- `PLAYWRIGHT_MODULE` 可指定 Playwright 的模組檔案，`CHROMIUM_PATH` 可指定本機 Chromium。離線測試可用 `OFFLINE_OUT` 指定 JSON 記錄檔。

## V1.5.3 模型清單與轉送收據

使用支援直接執行 TypeScript 的 Node 22.18 以上版本。瀏覽器測試沿用本目錄的 Playwright 設定。資料庫測試需要 `pg`、`initdb` 和 `postgres`，請以非 root 的本機帳號執行。若 PostgreSQL 沒有放在 PATH，請設定 `PG_BIN` 指向含有這兩支程式的目錄。測試自行建立暫存叢集並使用本機 Unix socket，不讀取正式資料庫連線字串。

```sh
node tools/relay-test/yw-relay.test.mjs
node tools/relay-test/dispatch.test.mjs
node supabase/functions/relay/relay_test.ts
node tools/relay-test/relay-receipts.test.mjs
node tools/relay-test/dispatch.e2e.mjs
node tools/relay-test/discovery.e2e.mjs
node tools/device-test/run.js ime-hw -v
node tools/device-test/run.js ime-worker -v
node tools/check/handwriting.e2e.mjs
node tools/link-test/link.e2e.mjs
```

- `discovery` 分開檢查兩種協定的角色清單、指定模型的手動測試、取消、拒絕重試和閘道錯頁。角色清單的付費生成請求數必須為 0。
- `dispatch` 在本機收到完整本文後主動斷線，核對瀏覽器呼叫次數、實際 HTTP 副本、重開後的訊息與錯誤狀態。另以內建 SDK 檢查轉送標頭及串流。瀏覽器可能在連線池重送，傳輸次數沒有固定值，每個副本必須使用相同的隨機識別碼。
- `relay-receipts` 用 16 條連線測試重複請求和最後三個轉送名額。另測交易回滾、失去資料庫回覆、跨帳號、過期清理及權限。瀏覽器端的資料庫替身和這個實際 PostgreSQL 測試分開執行。

- `handwriting` 使用真實 Worker 和本機 Service Worker，測試連續輸入、取消、立即定字、離線重開以及背景辨識不可用時的復原。單元測試涵蓋計時器、無效回覆、閒置釋放和範本快取上限。
- `link` 模擬三人聯機的訊息送達與授權。伺服器收件後中斷回程不應造成第二筆訊息，連續未送達後手動重試仍沿用原編號。另依[聯機測試說明](../../docs/warmth-friends.md)在隔離的 PostgreSQL 執行 `guests.e2e.mjs`。

[版本說明](../../docs/warmth-v1.5.3-release.md) 包含轉送服務啟用順序及第三方直連限制。

## V1.5.2 角色主動聯絡與中斷復原

[升級說明](../../docs/warmth-v1.5.2-release.md)列出恢復聊天、主動聯絡、感知和裝置存檔的行為。以下命令從專案根目錄執行，使用 Node.js 22.18 以上及上述 Playwright 環境。測試使用本機產生的帳號、假裝置與本機模型回覆。

```sh
node tools/check/burst-recovery.test.mjs
node tools/check/auto-burst.e2e.mjs
node tools/relay-test/chat-burst.test.mjs
node tools/proactive-test/rhythm.test.mjs
node tools/proactive-test/life-recovery.e2e.mjs # 未開啟角色不載入頭像，僅更新允許的生活狀態
node tools/proactive-test/batch.e2e.mjs # 與 321 位角色的完整排程比對，檢查分批中途撤權、安靜時段及提前上限
node tools/proactive-test/interrupt.e2e.mjs
node tools/proactive-test/settings.e2e.mjs
node tools/proactive-test/proactive.e2e.mjs
node tools/percept-test/collect.test.mjs
node tools/percept-test/percept.test.mjs
node tools/percept-test/percept-wake.test.mjs
node tools/percept-test/consent.e2e.mjs
node tools/device-test/run.js privacy-late
node tools/cloud-save-test/cloud-save.test.mjs
node tools/cloud-save-test/portable.e2e.mjs
node tools/moments-test/background.e2e.mjs
```

- 在模型回覆前關掉分頁，重開後應保留待回覆數、沒有計時器。連按三次「說完了」應只有一次請求，操作編號和之前相同，工具不重播。
- 大量角色測試的 `reads`、`writes` 是呼叫資料庫讀寫方法的次數。`ms` 是當次瀏覽器的觀測值，請以排程內容、重複數與查詢次數作回歸判斷。
- 將 `OFFLINE_BASE` 設為待升級的舊版網站根目錄，分別以兩種時序檢查快取切換。未指定舊版時使用模擬的舊快取。中斷下載、重啟及再度離線都要通過。

```sh
for state in installing activated
do
  OFFLINE_RACE="$state" OFFLINE_APPS=1 OFFLINE_NOTES=1 OFFLINE_SEND=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs || exit 1
done
```

## V1.5.1 主線驗收

[升級說明](../../docs/warmth-v1.5.1-release.md)列出網站、後端、跨分頁保存與舊稿核對方式。從好友版驗證更新時，將 `OFFLINE_BASE` 指向該版本的乾淨專案副本，使用相同的本機瀏覽器和虛構資料。

```sh
OFFLINE_BASE="/path/to/friends1" OFFLINE_APPS=1 OFFLINE_NOTES=1 OFFLINE_SEND=1 OFFLINE_WARM=1 node tools/check/offline-upgrade.e2e.mjs
node tools/check/draft-storage.e2e.mjs
node tools/perf-test/chat-launch.e2e.mjs
```

草稿測試涵蓋兩端同時編輯、手動核對衝突、關閉跨分頁保留、舊版殘留鍵名與清理中斷。使用本機獨立的測試瀏覽器。測試會注入額度不足、儲存失敗與資料變動。

## V1.5 效能數據

執行 `node tools/perf-test/verify-v15.mjs` 可在離線狀態核對歷史紀錄，並輸出主要 P95 數字。這個指令可使用 Node.js 22 或 24，不需安裝套件。CI 會另外執行目前版本的功能測試。歷史數據核對成功不代表已達效能目標。

直接執行 `node tools/perf-test/compare-v15.mjs --table` 可從[本機觀測資料](../../docs/verification/warmth-v1.5/)重算數字。不加 `--table` 輸出完整 JSON。相同 CPU 條件下合併原始樣本，再取第 ⌈0.95 × n⌉ 筆。結果保留首次操作及較慢樣本。

自行量測時，兩個版本使用同一個瀏覽器版本和同一套測試檔。對照版為 `1481c19b`，把候選版的 `tools/check/browser-fixture.mjs`、`tools/perf-test/chat-recovery.e2e.mjs` 及 `tools/perf-test/chat-display.mjs` 複製到對照版的測試目錄。在每個版本的根目錄各執行以下指令，設定 `variant=before` 或 `variant=after`，並讓 `out` 指向同一個新建的絕對路徑。控制組需使用 `ROOM_BASELINE=1`。若要交替量測，可按輪次、CPU 條件依序切換兩個版本。

```sh
mkdir -p "$out/$variant"
baseline=0
if [ "$variant" = before ]
then
  baseline=1
fi
for round in 1 2 3
do
  for cpu in 1 4
  do
    ROOM_CASE=display ROOM_BASELINE="$baseline" DISPLAY_COUNT=50 PERF_CPU="$cpu" \
      ROOM_OUT="$out/$variant/chat-$cpu-$round.json" node tools/perf-test/chat-recovery.e2e.mjs
  done
done
SOAK_SECONDS=7200 SOAK_OPENS=600 SOAK_NESTED=1 SOAK_SETTLE=1 SOAK_DETAIL=1 \
  SOAK_OUT="$out/$variant/os.json" node tools/perf-test/soak.e2e.mjs
```

兩輪都結束後，在候選版根目錄執行以下指令。統計檔只保留識別瀏覽器版本、測試條件、耗時、計數及判定所需的資料。

```sh
for variant in before after
do
  node tools/perf-test/compare-v15.mjs --capture "$out/$variant/os.json" \
    "$out/$variant"/chat-*.json > "$out/$variant.json"
done
node tools/perf-test/compare-v15.mjs --table "$out"
```

`timings` 每筆依序為頁面、是否重用文件、可操作毫秒、轉場完成毫秒。`clicks` 每筆為氣泡出現毫秒、進入可見範圍毫秒、檢查幀數、本機查詢毫秒。視窗測試只要發現錯誤或時間不足兩小時，就無法產生完整對照。無頭瀏覽器的可見範圍檢查無法代替實機的像素呈現或長期服務監控。

### 模擬手機點按

兩版都使用相同的 `browser-fixture.mjs` 和聊天室測試。照上一節的雙層迴圈，每輪各執行兩種速度。以下指令用模擬手機、390 × 844 及兩倍裝置像素比，從 `touchend` 開始量到動畫幀檢查看見完整氣泡。每輪保留 50 筆，重開後逐則核對。這個模式和 `DISPLAY_PHASES=1` 分開執行。

```sh
ROOM_CASE=display ROOM_BASELINE="$baseline" DISPLAY_COUNT=50 PERF_CPU="$cpu" DISPLAY_TOUCH=1 \
  ROOM_OUT="$out/$variant/touch-$cpu-$round.json" node tools/perf-test/chat-recovery.e2e.mjs
```

取得兩版各六個檔案後，在候選版目錄執行以下指令。直接使用最後一條也能重算隨附樣本。

```sh
node tools/perf-test/compare-touch.mjs --capture "$out"/before/touch-*.json -- "$out"/after/touch-*.json > "$out/touch.json"
node tools/perf-test/compare-touch.mjs --table "$out/touch.json"
node tools/perf-test/compare-touch.mjs --table
```

### 實際操作與長清單

下列指令使用隔離帳號與合成內容，不會送出模型請求。前兩條保留原有的外層視窗指標，另記錄內頁主要按鈕或搜尋欄在兩層視窗都可以點到、合成透明度超過一半的時間。`usable` 從受信任的 click 事件算起，觸控組的 `fromRelease` 另從 touchend 算起。`home` 從呼叫返回指令算到桌面應用入口可操作。兩種視窗尺寸都在同一台電腦模擬。

```sh
SOAK_LIBRARY=1 SOAK_CONTROLS=1 SOAK_OPENS=20 SOAK_OUT=/tmp/warmth-controls.json node tools/perf-test/soak.e2e.mjs
SOAK_LIBRARY=1 SOAK_CONTROLS=1 SOAK_TOUCH=1 SOAK_OPENS=20 SOAK_OUT=/tmp/warmth-taps.json node tools/perf-test/soak.e2e.mjs
# WebKit 只計算能讀取的文件與其節點。無法取得的堆積用量、監聽器等欄位為 null。
# 長時間測試改用 SOAK_SECONDS=7200 和 SOAK_OPENS=600。這是瀏覽器測試，不代表 iPhone 實測。
SOAK_WEBKIT=1 SOAK_LIBRARY=1 SOAK_CONTROLS=1 SOAK_TOUCH=1 SOAK_SETTLE=1 SOAK_OPENS=10 SOAK_OUT=/tmp/warmth-webkit.json node tools/perf-test/soak.e2e.mjs
TAB_PROBE=10 TAB_OUT=/tmp/warmth-tabs.json node tools/perf-test/tab-swap.e2e.mjs
NOTE_PROBE=1 NOTE_COUNT=1000 NOTE_OUT=/tmp/warmth-notes.json node tools/perf-test/notes-pages.e2e.mjs
```

筆記的 `initial.ms` 是呼叫開啟至搜尋鍵可點的時間。`searchDom` 從輸入事件算到結果文字出現在畫面結構，`editDom` 從點結果算到編輯欄有正確標題。後兩項均在轉場畫完前取樣。比較前後版本時，需將同一份 `notes-fixture.mjs` 及 `notes-pages.e2e.mjs` 複製到兩邊的 `tools/perf-test/`。`NOTE_PROBE=1` 只比較共有操作。完整回歸另跑上方沒有該變數的指令。

### App 資料庫點擊與首次捲動

`SOAK_LIBRARY=1` 用 Playwright 在桌面的 App 資料庫點擊圖示。每個應用各連開兩次，回到桌面再選下一個。這組改從點擊事件時間戳起算，包含選單關閉的等待時間。與兩小時直接呼叫開窗的結果分開。每版各兩輪、每輪 500 次，五個應用各取得 100 組。依原版、候選版、候選版、原版的順序，在相應版本的根目錄執行，兩版使用相同的 `tools/perf-test/soak.e2e.mjs`。`out` 用同一個絕對路徑，`variant` 設為 `before` 或 `after`，`round` 設為 1 或 2。

```sh
SOAK_LIBRARY=1 SOAK_SECONDS=0 SOAK_OPENS=500 SOAK_NESTED=1 SOAK_SETTLE=1 SOAK_DETAIL=1 \
  SOAK_OUT="$out/$variant-$round.json" node tools/perf-test/soak.e2e.mjs
```

四輪都完成後，在候選版的根目錄執行以下兩條，或直接用第三條重算同專案保存的資料。

```sh
node tools/perf-test/compare-library.mjs --capture "$out" > "$out/library.json"
node tools/perf-test/compare-library.mjs --table "$out/library.json"
node tools/perf-test/compare-library.mjs --table
```

`DISPLAY_PHASES=1` 會在送出訊息時額外讀取捲動距離和排版。`bottomOffset` 為氣泡下緣減去可用區域下緣，正數表示還有內容在下方。`layout` 在 `ResizeObserver` 初次通知時量測，`rAF` 在動畫幀回呼量測。這些值無法證明畫素已顯示在實機上。擷取兩小時測試的指令會拒絕混入這組診斷資料。

### 串流、輸入與觸控

本機壓力測試讓五條模擬串流在輸入與捲動期間持續回覆。每輪先放入一萬筆歷史訊息，輸入 62 次，完成 55 次觸控手勢。請區分輸入事件至下一幀的延遲、動畫幀間隔，以及前述按送出後看見自己氣泡的時間。

在兩個版本各跑三輪，使用相同的 Chromium、`tools/perf-test/perf.mjs` 與測試模組。先準備 `out` 和 `variant`，沿用上方的路徑設定。下列測試僅存取本機站台及模擬模型。

```sh
for round in 1 2 3
do
  PERF_ONLY=stream-load PERF_CPU=4 FLOW_STORAGE=1 FLOW_TOUCH=1 FLOW_TRACE=1 \
    PERF_OUT="$out/$variant/flow-$round.json" node tools/perf-test/perf.mjs
done
node tools/perf-test/stream-compare.mjs "$out"/before/flow-*.json -- "$out"/after/flow-*.json
```

也可以不啟動瀏覽器，直接重算這次保存的六輪數據。測量檔僅保留時間、數量、測試條件、腳本位置與驗證結果。沒有保存輸入文字、帳號或連線資料。

```sh
dir=docs/verification/warmth-v1.5/stream
node tools/perf-test/stream-compare.mjs "$dir"/before-*.json -- "$dir"/after-*.json
```

## 自動檢查與擋住上線

### 公開圖鑑

執行 `node tools/roles/catalog.mjs --check` 核對圖鑑與按作品整理的年齡表。日常用 `node tools/check/catalog.e2e.mjs` 驗證動漫與遊戲分類、版別、搜尋、關係、劇透和返回。批次更新後另跑 `node tools/check/catalog.e2e.mjs --all`，以 390 與 1280 像素各點開每部作品的每一張角色卡，核對清單和詳情的年齡、圖片解碼、內文、同作連結和關閉試讀後的位置。

瀏覽器測試讀取本機檔案。正式站另用 `node tools/check/public-library.mjs` 比對每部作品的公開設定集、網頁版本、主程式、索引與圖鑑檔案。依公開入口的腳本與樣式網址驗證快取，按 App 的讀取路徑核對最新動漫與各遊戲版的故事背景入口。逐一比對作品封面、最新作品和遊戲角色已配的頭像。這項驗收確認伺服器回傳的檔案內容，版別篩選和人物資料呈現另由瀏覽器測試。

Pages 部署與公開圖鑑驗收同時啟動。先比對首頁、快取腳本與角色清單。清單帶版本參數及不帶參數的兩個網址均與提交一致才讀設定集。每隔 25 秒重試，整體最多等 8 分 30 秒。結束前再核對這四個網址，中途讀到其他版本會重驗整批。超時、缺檔或內容不同仍會讓驗收失敗。可離線執行 `node --test tools/check/library-release.test.mjs` 模擬延遲與版本切換。

### GitHub Actions

`.github/workflows/check.yml`：每次推送（任何分支）和每個要合併到 main 的 PR 都會跑，有問題就是紅色 ✗，
有問題的畫面截圖在那次執行的 Artifacts（check-shots）。

要真的「檢查沒過就不上線」：到 GitHub 的 **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
之後 main 的網站由這個工作流程發佈，而且要檢查通過才發佈；沒通過，線上維持上一版。
來源還是「Deploy from a branch」時，網站照舊由 GitHub 直接發佈（不經過檢查）。
