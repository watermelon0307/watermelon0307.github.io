# 餘溫新手指南

初次從首頁開啟的訪客，會直接看到光球和可以送出的「你好」。完成或跳過後，會沿用原本的登入流程。登入回呼、已有帳號的啟動流程和帶參數的捷徑保留原來的路徑。已登入的使用者可從「我的 → 幫助與關於 → 新手指南 → 手勢入門」重看，完成後回到自己的桌面。

## 四步手勢入門

| 步驟 | 直接操作 | 替代操作 |
| --- | --- | --- |
| 01 | 送出固定訊息「你好」 | 在送出鍵按 Enter |
| 02 | 拖動任一圖示，放到另一個圖示上 | 依序點選兩個不同圖示，或用 Tab 和 Enter 選取 |
| 03 | 上滑收起資料夾 | 點底部橫條或按 ↑ |
| 04 | 下拉呼出快捷工具箱 | 點「搜尋功能」、按 ↓ 或 Ctrl／⌘ + K |

可在工具箱搜尋並進入本機練習。完成練習會回到工具箱。「繼續」會完成入門。在空白處向右滑、按 ← 或「返回上一步」可以回看。離開前可按暫停，之後從指南的「繼續手勢入門」接續。重新觀看會從第一步開始，保留其他章節的完成紀錄。

拖動到一半取消、滑回原處、停在目標上，或看完手勢示範，都不會算作完成。資料夾只暫存兩個內建圖示的 ID，完成或跳過即清除。搜尋字串、示範訊息和桌面配置都留在練習畫面中，沒有接入模型、虹幣或正式對話。

## 新手聊天教學

登入後，在「我的」開啟「幫助與關於」，選「新手聊天教學」。也可以從新手指南首頁進入或搜尋。四步手勢入門與訪客練習維持獨立。

聊天教學沿用正式聊天室的氣泡和發送鍵。依序送出九句預填訊息，點回覆可直接顯示全文。劇本來自 `os/first-chat.json`，不呼叫模型，不扣虹幣，進度只存於本機目前身分。返回指南可接著上次進度繼續。「跳過」與「開始使用餘溫」都會回到桌面。需要從頭開始時，在「幫助與關於」選「重新體驗教學」。

## 預覽與測試入口

從專案根目錄啟動靜態伺服器，再用瀏覽器開啟下列相對路徑。離線快取需要 HTTPS 或 localhost。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

| 路徑 | 用途 |
| --- | --- |
| `os/Onboarding.dc.html` | 初次使用開啟手勢入門，之後視進度續看或返回教學中心 |
| `os/Onboarding.dc.html#mini` | 直接開啟或接續四步操作 |
| `os/Onboarding.dc.html#welcome` | 品牌歡迎頁及選用的初始設定 |
| `os/Onboarding.dc.html#center` | 搜尋 12 類、119 項教學及查看進度 |
| `os/Onboarding.dc.html#settings` | 動效設定、循環啟動預覽、六頁手勢預覽、重播和重置 |
| `os/Onboarding.dc.html#assistant` | 固定問答、立即顯示回覆、聊天動畫開關 |
| `os/Onboarding.dc.html#tour` | 可跳過的 12 頁快速入門 |
| `os/Onboarding.dc.html#desk.folder` | 直接開啟資料夾章節，再選「動手試試」 |
| `os/Onboarding.dc.html#update` | 本版功能更新 |

動效預覽不寫入閱讀進度。完整指南支援方向鍵、滑動、圓點和返回。119 項教學中，32 項需要收到對應的操作事件才會計入完成進度。其餘項目可以透過閱讀、固定問答或相關操作完成。所有項目都可以跳過。

建立資料夾時可長按空白處或按「編輯」，再拖疊圖示。無法拖曳時可在教學模式依次選取兩個圖示。訪客完成教學時，圖示會落在本機練習用的 Dock。已登入的桌面聚光會帶到真實角色建立頁，實際儲存由使用者自行決定。

## 新增教學

1. 在 [scripts.json](../os/onboarding/scripts.json) 的 `categories` 中加入穩定名稱及專案現有的應用路徑。章節的完整 ID 由類別與名稱組合，例如 `desk.folder`。
2. 在同目錄的 `zh-Hant.json`、`zh-Hans.json`、`en.json`、`ja.json` 和 `ko.json` 補上該 ID 的標題及 `.info` 說明。共用的字串也要提供五種語言。
3. 首次提示放在 `scenes`。連續操作可沿用 `spotlights`，每一步宣告 `lesson`、`target`、`completeOn` 及選用的 `hint`。讓介面提供對應的 `data-target`，只在操作成功後發出該事件。其他需要實作才可完成的項目列入 `practiceRequired`。
4. 新的互動控制項在 [sandbox.mjs](../os/onboarding/sandbox.mjs) 內讀寫臨時示範資料。接到真實介面的提示在 [shell.mjs](../os/onboarding/shell.mjs) 處理。導引事件只需要步驟或項目 ID。
5. 需提示的版本更新在 [engine.mjs](../os/onboarding/engine.mjs) 的 `releases` 追加有變動的項目。純修復不用增加更新介紹。修改腳本格式時要處理游標版本相容性。
6. 增加本機檔案時同步更新 [sw.js](../sw.js) 的 `GUIDE_BUNDLE`。依專案流程同步更新快取版本、離線雜湊及架構盤點。

## 資料與動效邊界

| 項目 | 行為 |
| --- | --- |
| 助手 | 只選擇已載入的固定腳本。三點提示為可中斷的顯示動畫，回答不需等待網路。 |
| 示範操作 | 使用本機圖像、語音、角色、訊息、記憶、額度及測試資料。離開就清除臨時狀態。重新進入還原步驟，表單使用範例值。 |
| 正式應用 | 進入已安裝的應用後，遵循該應用原有的登入、授權及費率規則。指南不會替使用者發送訊息、付款、刪除正式資料或建立排程。 |
| 裝置上的進度 | `warmth.local.guide.progress` 保存步驟、狀態、時間和已選問題編號。`warmth.local.guide.preferences` 與 `warmth.local.guide.seen` 保存偏好及已提示項目。 |
| 進度同步 | 預設關閉。啟用後僅把完成項目 ID 及版本寫入 `warmth.guide.completions.v1`，由原有帳號雲端存檔機制處理。其他裝置也要開啟指南同步。 |
| 訪客銜接 | 同一分頁以短效工作階段紀錄帶入完成項目與選定的指南目標，限用內建路徑。 |
| 離線閱讀 | 首次開啟指南並完成快取後可離線使用。開啟期間若斷線，恢復連線後會補齊缺少的本機檔案。首頁平時不會預載整套指南。 |
| 動效 | [spring.mjs](../os/onboarding/spring.mjs) 依經過時間計算阻尼彈簧位移。[mini.mjs](../os/onboarding/mini.mjs) 每幀更新一次手勢位置與進度，放手後才儲存結果。[motion.mjs](../os/onboarding/motion.mjs) 使用瀏覽器動畫時間軸，依照系統與使用者的減少動態效果設定切換。 |

首次啟動使用 800 毫秒的品牌動畫。標題浮現與圖示吸附各 280 毫秒，按壓回彈 150 毫秒，聚光 300 毫秒，頁面切換 320 毫秒，共享元素變形 400 毫秒。完成手勢入門時，光球從當前位置展開，與桌面圖示及 Dock 共用 650 毫秒的轉場。中斷或切換視窗時會清除過渡圖層。

## 檢查

瀏覽器測試使用專案的 Playwright 本機測試環境。測試帳號為隔離的本機資料，禁止外部請求。動效測試在 Chromium 另以觸控事件驗證拖曳和取消。WebKit 可設定 `CHECK_WEBKIT=1` 執行離線、動效及桌面測試。動效測試會比較 60 Hz 和 120 Hz 模擬時間軸的進度。四步操作測試涵蓋五種語言及九組視窗尺寸。完整指南另檢查 119 項教學的五種語言與五組視窗尺寸。

```sh
node --test tools/tutorial-test/onboarding.test.mjs
node tools/tutorial-test/onboarding-mini.e2e.mjs
node tools/tutorial-test/onboarding.e2e.mjs
node tools/tutorial-test/onboarding-motion.e2e.mjs
node tools/tutorial-test/onboarding-shell.e2e.mjs
node tools/tutorial-test/guide-first-chat.e2e.mjs
node tools/tutorial-test/first-chat.e2e.mjs
node tools/tutorial-test/onboarding-layout.e2e.mjs
node tools/cloud-save-test/cloud-save.test.mjs
node tools/boot-test/boot.e2e.mjs
node tools/check/offline-carry.mjs
node tools/check/architecture.mjs --check
```

仍需以實體裝置確認不同螢幕刷新率、觸覺回饋、行動系統的音訊播放限制及真實帳號的跨裝置同步。
