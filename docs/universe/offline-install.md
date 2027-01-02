# 首次離線安裝的下載量

首頁載入後，桌面會在閒置時請服務工作者保存離線檔案。第一次開啟桌面時，瀏覽器通常已下載主程式、SQLite 引擎和樣式。這次變更讓能可靠地只讀 HTTP 快取的 Chromium 在背景重用本版公開檔案。它不變更帳號、角色、聊天、個人存檔及模型計費。

## 1.11.57 的處理條件

- 限同一網站的桌面啟動批次和本版列出的腳本、樣式、WebAssembly。已有離線副本、發生換版或安裝另一版時保留原來的驗證方式。省流量、離線、低儲存空間和離開頁面仍沿用原本的控制。
- 本機 HTTP 回應須網址相符、未轉址、可供公開快取，且在有效時間內。快取限制、來源、格式、解壓後位元組數和完整 SHA-256 需全部通過。查無檔案或不符時照原本方式取檔。
- 主程式只有本版明列的版本網址可沿用。保存時沿用原始回應並以正式檔名為索引。更新時重新比對內容，不能將版本網址的 ETag 或最後修改時間用在另一個網址上。手動重新整理仍連線檢查。
- 本機 WebKit 接受 `only-if-cached`，實際測試卻在快取缺漏時向伺服器送出 GET。這項捷徑只用在已驗證的 Chromium，缺少瀏覽器識別資訊時也走既有流程。

## 1.11.57 的本機對照

用 1.11.56 和修改版相同內容的桌面，各六次，交替先後順序。一次開啟用一個獨立的測試帳號環境。等真實桌面可見後提早觸發平常在閒置時才開始的下載，等本版全部 560 個檔案出現在離線快取，再開新分頁。兩邊都核對實際保存的主程式內容。以下為第 50 百分位數，下載量只計這段安裝期間伺服器回傳的壓縮內容。304 計一次請求、零內容位元組。沒有使用正式帳號。

| 測試環境 | GET 次數 | 下載位元組 | 背景安裝耗時 |
| --- | ---: | ---: | ---: |
| Chromium，有 ETag | 553 → 466 | 7,514,075 → 6,362,698 | 1,205 → 1,248 ms |
| Chromium，無 ETag | 549 → 466 | 9,529,161 → 6,752,474 | 1,221 → 1,214 ms |
| WebKit，有 ETag | 559 → 559 | 9,665,741 → 9,665,741 | 1,020 → 1,028 ms |

WebKit 這組沒有省下首次背景流量，重開時主程式不用再下載，但其他請求仍有約 0.11 MB 回應。

Chromium 在兩種測試都避免了再次下載 1,151,377 位元組的主程式，重開到桌面完全可見的過程沒有額外 GET。小樣本的時間受機器負載和排程影響。有 ETag 時，重開桌面可操作的第 75 百分位數為 756 → 719 ms，遮罩移除為 977 → 1,039 ms。無 ETag 時分別為 782 → 861 ms 和 1,005 → 1,088 ms。這些數字未達 500 ms，不能據此推論啟動變快或代表實機網路表現。

## 1.11.58 RE:CORE 測試版的桌面安裝

本節記錄整合前的測量。這批桌面調整與後續修正一起納入 1.11.62，線上同號的語音更新另有變更。

在開啟已登入的桌面後，其他瀏覽器會沿用一次正常的同源 HTTP 讀取。瀏覽器按自己的有效期決定是否連網。服務工作者核對本版固定的網址、格式、長度和完整 SHA-256，才保存腳本、樣式或 WebAssembly。只對通過來源與公開快取政策、但內容驗證不符的回應補抓一次正式網址。中斷、切版、私人回應或不明的 Vary 均不能使用這條補抓途徑。無須變更資料庫、登入資訊或使用者的私人資料。

桌面首次保存 `index.html` 時，對不支援純快取查詢的環境直接取這份文件。從 `/` 查詢快取可能意外連網，再把網址不符的回應存在 `index.html` 名下。無 ETag 的 WebKit 在初版測試中，六次重開都因此多下載 1,151,377 位元組的主程式。修正後六次均未重抓。保留原來的手動重整及更新檢查，不以狀態碼 200 猜測兩份文件相同。

### 六輪本機對照

1.11.57 和本版候選程式逐輪交換先後。每次開啟使用獨立空白資料，完整核對 560 個檔案的鍵值與主程式內容。磁碟組的暫存目錄由 Playwright 建立與移除，不讀取實際使用者資料。沒有持久儲存的 WebKit 仍可能在安裝時重抓主程式。表格列出背景安裝的中位數與同一環境下新分頁重開至遮罩移除的網路回應中位數。單位為位元組。

| 環境 | 安裝 GET | 安裝回應 | 重開回應 |
| --- | ---: | ---: | ---: |
| WebKit 磁碟，有 ETag | 558 → 471 | 7,400,644 → 6,249,267 | 0 → 0 |
| WebKit 磁碟，無 ETag | 558 → 471 | 9,604,150 → 6,806,387 | 144,256 → 83,109 |
| WebKit 暫存，有 ETag | 559 → 559 | 9,665,741 → 9,665,741 | 106,890 → 107,226 |
| Chromium 磁碟，有 ETag | 466 → 466 | 6,361,953 → 6,361,953 | 0 → 0 |

背景安裝時間的中位數依表格順序是 2,005 → 1,747 ms、1,685 → 1,637 ms、847 → 857 ms 和 1,380 → 1,516 ms。Chromium 的下載量持平，這組安裝耗時增加。

重開所需的時間以第 75 百分位數列出。可操作與遮罩完全移除在同一輪量測，分別統計。重開測試採本機連線，沒有模擬行動網路，WebKit 也沒有搭配實體 iPhone。

| 環境 | 可操作（ms） | 遮罩移除（ms） |
| --- | ---: | ---: |
| WebKit 磁碟，有 ETag | 959 → 926 | 1,670 → 1,683 |
| WebKit 磁碟，無 ETag | 1,038 → 900 | 1,703 → 1,754 |
| WebKit 暫存，有 ETag | 803 → 752 | 1,547 → 1,472 |
| Chromium 磁碟，有 ETag | 653 → 627 | 877 → 851 |

在 WebKit 暫存環境，較早的候選程式有一次等待桌面超時，當時沒有足夠資訊確認原因。現在發生逾時會在本機測試記下失敗時的啟動階段和遮罩狀態。上表只使用修正後完整執行的六對測試。下載量有改善，開啟時間未穩定達到 500 ms 的目標。

另用兩個發佈候選版本做了 18 輪交替的 Chromium 磁碟測試。兩版背景安裝均為 466 次 GET 和 6,361,953 位元組，中位數為 1,370 → 1,371 ms。逐對相減的中位數增加 10 ms，18 對中有 7 對較快。桌面可操作的第 75 百分位為 671 → 670 ms，遮罩移除為 894 → 907 ms。這組沒有重現六輪測試的明顯安裝時間差，仍有時間波動。

## 1.11.62 換頁後重開桌面

桌面會指定主程式的版本。另一頁剛更新，或瀏覽器第一次沒讀到已安裝的檔案時，先在目前版本的離線快取找一次。只有請求精確對應本版、回應可公開快取且仍在有效期內，長度和整份檔案的 SHA-256 都吻合，才會用這份副本。手動強制重新整理和不帶版本的請求仍走原流程。

這次額外查找最多等 1.2 秒。超過時間就放棄查找，走一般網路請求。已確認內容不符時不沿用該副本的驗證標記，斷線也不回傳那份損壞的檔案。這個上限只適用於這次額外查找。

可以在已完成本機安裝後，將測試瀏覽器內的離線提示頁換成過期版本。測試要求伺服器收到帶舊 ETag 的條件請求且回傳目前的頁面。重開桌面時再檢查主程式的 GET 次數與回應本文大小。這個流程使用隔離的測試帳號資料和本機伺服器。實際下載量仍會受其他資源、瀏覽器和快取狀態影響。

```sh
RECORE_INSTALL=etag RECORE_REFRESH_DOCUMENT=1 RECORE_VERIFY_CORE=1 RECORE_RUNS=4 node tools/perf-test/recore.mjs
CHECK_WEBKIT=1 RECORE_INSTALL=etag RECORE_REFRESH_DOCUMENT=top RECORE_VERIFY_CORE=1 RECORE_RUNS=4 node tools/perf-test/recore.mjs
```

`1` 透過內嵌頁面導覽，`top` 則開啟整頁。可加上 `RECORE_BASE=../previous` 同時量舊版，或加上 `RECORE_OUT=./refresh.json` 儲存每輪資料。查看 `repeat` 內的 `entryDownloads` 和 `entryBodyBytes`。新版主程式在這兩個情境都應為零。其他資源另外看 `downloads` 和 `bytes`。

## 1.11.63 首頁沒有改動時，避免重問整批檔案

伺服器的 ETag 可能因重新部署而改變。當桌面收到完整的 HTTP 200，先確認回應能公開快取，網址和版本一致。舊頁與新頁都要通過這個版本的長度及 SHA-256 檢查，才保留桌面檔案原有的有效期限。這不會延長快取期限。額外比對最多等 350 毫秒。手動重載、內容改變、驗證超時或正在換版，都會照常重新確認相關檔案。離線提示頁沒有外部依賴，更新它時只需驗證這次收到的版本。

在同一台測試機上，各用 Chromium、WebKit 的暫存瀏覽器環境，對照 1.11.62 和新的快取規則。每輪從乾淨的環境啟動，完成離線安裝。將本機伺服器回傳的一小時前版本放進首頁快取，僅更換 ETag 並保留相同的解壓後內容。用新分頁再開一次，要求測試伺服器實際收到舊 ETag。每個引擎各交替 4 輪，表內是重開階段的中位數。

| 瀏覽器 | GET 次數 | HTTP 304 次數 | 回應本文位元組 |
| --- | ---: | ---: | ---: |
| Chromium | 147 → 1 | 146 → 0 | 37,369 → 37,369 |
| WebKit | 150 → 5 | 145 → 0 | 229,710 → 230,498 |

這組數據只量本機 HTTP 請求及壓縮後的本文，沒有計入標頭。WebKit 本文增加 788 位元組。首次下載、整體載入速度和實機耗電需要分開評估。

將 `desktop` 換成 `changed`，測試會把先前頁面的標籤改成大寫，長度不變。兩個引擎都必須重新驗證主樣式。新舊頁面即使出現差異，也不應重抓已驗過且版本完全吻合的主程式。可加上 `CHECK_WEBKIT=1` 切換引擎。

```sh
RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_REFRESH_DOCUMENT=desktop RECORE_VERIFY_CORE=1 RECORE_VERIFY_REOPEN=1 RECORE_RUNS=4 node tools/perf-test/recore.mjs
RECORE_INSTALL=etag RECORE_REFRESH_DOCUMENT=changed RECORE_VERIFY_CORE=1 RECORE_VERIFY_REOPEN=1 RECORE_RUNS=1 node tools/perf-test/recore.mjs
```

## 1.11.66 簡體中文與離線換版

切換語言時，頁面會略過程式、樣式、可編輯文字和明確排除轉換的區域。切回繁體時，只還原仍顯示先前轉換結果的節點。原有對話、草稿與記憶不會被這個步驟改寫。

如果舊版快取過公開的 `yw-hans.js`，更新會比對新版大小與摘要。相同的檔案直接沿用。需要更新時，會在連線可用、未開啟省流量，且題庫未接手此檔案的情況下，試著補抓一次。只接受同來源、內容符合新版且可公開快取的回應。未下載過的使用者不會因此多下載整份題庫。

安裝時若無法驗證選用檔案，會略過該檔，等恢復連線後再載入。這種情況下，部分文字可能暫時保留繁體。無須清除本機對話或重新登入。

## 1.11.67 切換語言時的文字保護

同一次畫面掃描只檢查一次相同的可編輯區父層，並暫存最多 192 個短標籤的轉換結果。離開這次掃描就釋放，換頁或切換帳號都不會從這份暫存讀取文字。應用若標記了 `data-no-hans`，區內的提示文字、圖片替代文字、輔助標籤與標題也會保留原樣。

## 重測

用有 Playwright 的開發環境，從網站根目錄執行。比較基準可指定信任的本機舊版工作樹，工具會在本機讀取其公開資源清單。只測當前版本時可省略 `RECORE_BASE`。

```sh
RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
RECORE_BASE=../previous RECORE_INSTALL=plain RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
CHECK_WEBKIT=1 RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
CHECK_WEBKIT=1 RECORE_DISK=1 RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
CHECK_WEBKIT=1 RECORE_DISK=1 RECORE_BASE=../previous RECORE_INSTALL=plain RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
RECORE_DISK=1 RECORE_BASE=../previous RECORE_INSTALL=etag RECORE_RUNS=6 RECORE_VERIFY_CORE=1 node tools/perf-test/recore.mjs
node tools/check/offline-warm.test.mjs
INCREMENT_STAMP=1 node tools/check/offline-incremental.e2e.mjs
INCREMENT_STAMP=1 INCREMENT_CASE=mixed node tools/check/offline-incremental.e2e.mjs
INCREMENT_STAMP=1 INCREMENT_CASE=damaged node tools/check/offline-incremental.e2e.mjs
```

可用 `RECORE_OUT` 指定 JSON 報表位置。報表只含彙總和每輪的計數、大小、時間與狀態。服務工作者不受單一分頁的限速設定控制，請把安裝測試與限速的前景開啟測試分開執行。換版測試也可加 `CHECK_WEBKIT=1`，驗證更新失敗後仍保存原有版本、相同檔案不用重抓、損壞檔案不能沿用，以及更新後第一次開啟和手動重整。
