# WARMTH Motion Engine

在「我的 → 外觀與主題 → 動態效果」調整全局偏好。也可以在同一個網站開啟 [動態效果](../os/Motion.html)。透過網頁進入正式設定會變更目前身分的偏好。

## 餘溫藍色風格

初次開啟採用餘溫的霧藍底色、宋體標題與玻璃卡片。動效中心從 `skin/kit.css` 讀取系統色彩、按鈕與陰影，預設「深海月光」材質沿用 `skin/dream-abyss.css` 的藍色、水線和漣漪。已選用其他主題的裝置會保留原本偏好。網站更新時，已開啟的舊桌面仍可使用新版設定和聊天頁面。重新開啟桌面後就會採用新版雙軸引擎。單檔展示使用相同的日夜色票，並跟隨裝置的深色設定。

## 試用

| 預覽 | 可以試的動作 |
| --- | --- |
| 彈簧 | 拖曳球體後放開，在它回彈時再次按住。調整剛度、阻尼或質量，觀察回彈距離與停穩時間。 |
| 桌面 | 點圖示展開，再向右滑動。途中往回拖可取消。長按後拖到另一個圖示，放開預覽合併。收起後可重新練習。 |
| 系統 | 下拉時鐘，越過門檻才放開。切換日夜主題，顯示通知，開啟彈窗後往下拖。所有變更只作用於這張預覽卡。 |
| 聊天 | 長按第一個氣泡或向左滑動，預覽引用回覆。向左滑動後再往回拖可取消。點按送出即可看到輸入中與本機逐字回覆。 |
| 教學 | 依照聚光提示走完四步，或隨時跳過。 |

切換情境時，舊畫面只保留一層不接受輸入的短暫預覽。新畫面立即可以操作。趁球還在回彈時切到桌面，再立刻切回彈簧，可以看到球從剛才的位置繼續移動。

拖曳滑桿時，數字和彈簧預覽會跟著更新。放開或離開設定頁時，才會儲存最後的值並通知其他應用。鍵盤調整會立即生效。

「重播」會重播目前情境。「恢復預設參數」只重設三個物理數值，速度可另外點選「1.00×」。複製配置只包含動效偏好。剪貼簿不可用時會顯示可選取的 JSON。

### 單檔展示

從專案根目錄執行下列指令，將 HTML、樣式、腳本、字型及授權打包在同一份檔案中。用一般瀏覽器開啟產物即可離線操作。

```sh
node tools/motion-demo.mjs /tmp/WARMTH-Motion.html
```

單檔使用獨立的 `warmth.demo.v1.` 儲存前綴。瀏覽器禁止本機儲存時，偏好只會保留至關閉頁面。預覽不會讀取真正的聊天室或桌面。聊天和教學示範使用固定文字，沒有模型請求、錢包讀寫或通知授權。正式新手聊天室沿用 FirstChat 的本機九輪腳本，和這個四步預覽分開。

## 基準時間

| 項目 | 1.00× | 動效 |
| --- | ---: | --- |
| 按下按鈕 | 120 ms | 從當前比例微縮，放開後回彈 |
| 切換頁面 | 320 ms | 位移與淡入，下層頁面保留視差 |
| 開啟應用 | 450 ms | 從實際圖示展開 |
| 關閉應用 | 400 ms | 收回原圖示，支援從第二層回到桌面 |
| 展開資料夾 | 350 ms | 彈簧縮放和可選的背景模糊 |
| 底部彈窗 | 380 ms | 滑入，支援拖曳的面板會依釋放速度停穩 |
| 下拉刷新 | 300 ms | 邊界阻力和回彈 |
| 切換主題 | 450 ms | 文字、純色背景、邊線及陰影 |
| 通知浮窗 | 280 ms | 淡入與位移 |
| 側滑返回 | 手勢控制 | 接手當下畫面，依位移、速度及方向決定完成或取消 |

預設採用自動轉場。已明確選擇光幕、經典或關閉的使用者保留原風格。沒有來源圖示的程式導覽、裝置負載較高或需要輕量轉場時可採用短淡入。旋轉螢幕或改變視窗大小後會嘗試重找圖示。縮圖已被替換或離開可視區時，看圖層可直接淡出。

## 偏好與降級

- **極致動效** 啟用完整動效。**均衡模式** 會參照裝置能力和實際幀間隔調整。**省電模式** 使用輕量轉場，暫停彈簧和背景模糊。**極簡模式** 直接顯示操作結果。
- `warmth.motion.v1` 保存剛度 340、阻尼 26、質量 1.0、速度 1.00× 和彈簧、手勢開關。範圍分別是 80–700、5–55、0.5–3.0、0.50–2.00×。
- `warmth.fluid.v1` 與既有「性能與流暢度」共用模式、模糊、預載和更新率偏好。此處不另設一套效能開關。舊版快速模式仍可使用。
- `warmth.settings` 的 `vibe` 欄位控制觸覺回饋。裝置、權限或瀏覽器不支援 Vibration API 時，視覺操作仍然可用。
- 系統「減少動態效果」或全局省電偏好優先。引擎會結束進行中的追蹤與轉場。若系統支援「減少透明度」，模糊也會停用。高刷新率適配由瀏覽器排程，無法強制螢幕以 120 Hz 更新。

## 新畫面如何接入

`index.html` 按順序載入 `os/fluid.js`、`os/motion-engine.js` 和 `warmth-os.js`。同源應用由 `os/bridge.js` 共用外殼的 `window.WarmthMotion`。外殼發出 `warmth:motion`，子視窗收到 `wos:motion`，隱藏或卸載時應釋放指標、計時器和追蹤器。

- 直接點選圖示或連結時將來源元素傳入 `WOS.go(url, element)`。外殼保存來源和視窗大小。不要複製整個 iframe 或截圖。
- 一般轉場優先用 `transform` 和 `opacity`。CSS 可使用 `--wm-page`、`--wm-sheet`、`--wm-ease` 和 `--wm-bound`。覆蓋整個視窗的動作採用受限曲線，避免反彈越界。
- `M.animate(node, frames, 'sheet')` 會取代同一節點的前一段引擎動畫。減少動態時回傳空值。先設定最終 DOM 狀態，再加動畫，並在完成或取消時清理暫存元素。
- `M.flip(node, before, 'page')` 以變更前後的 DOMRect 計算位置與比例。`expandImage`、`takeImage` 與 `collapseImage` 用同一組來源連接縮圖、全圖和手勢。
- `M.pointer(event)` 追蹤單一指標，位移使用 CSS 像素，速度使用像素／毫秒。將每個移動事件傳給 `move`，放手時先讀 `speed(event)` 再取 `dx` 與 `dy`，以納入最後的座標。位置直接跟手。速度根據實際時間和瀏覽器合併的事件計算，停住再放手時會衰減至零。`M.release` 把速度、剩餘距離和時間轉為彈簧的初速。`pointercancel` 和失去捕捉時要回復原位，不能提交刪除、引用或刷新。
- `M.backIntent(dx, velocity, width)` 共用外殼、嵌入頁與設定分類的返回判斷。當畫面有自己的子層時，可透過 `WOS.nestDrag` 優先接手。手機版的「外觀與主題」會先回到「我的」並恢復原分類按鈕的焦點，平板左右分欄時保留原本的返回行為。
- `WOS.ui.sheet` 沿用各頁面的面板樣式與桌面置中版型，進場時間跟隨全局的 380 ms。提前關閉會讀取當前位置。重開同一個面板時，舊的結束事件不能清空新內容。
- `M.dragSheet(handle, panel, dim, dismiss)` 讓指定區域跟手移動，同時調整遮罩透明度。放手時立即交出操作權。成功關閉時，`dismiss` 收到動畫完成的 Promise，回呼只可移除這一次操作的面板。關閉或切換畫面時呼叫傳回的清理函式。訊息選單及手機版角色篩選共用這個機制。
- `M.gestures(event.target)` 用在外層手勢的起點，讓播放中的聲波、滑桿與標記 `data-wm-swipe` 的子元件保有拖曳權。滑動引用與記憶館互斥，取消時不會改變播放位置。
- `M.solve` 依時間解析計算欠阻尼、臨界阻尼及過阻尼。`M.track` 的速度單位是每秒位移，改變目標時保留當前速度，停穩後停止請求幀。持續拖曳的元件直接套用位移，放開時才使用彈簧。
- `M.track2D(x,y,paint)` 讓兩軸共用同一個繪圖回呼。`set(x,y)` 立即接手，`to(x,y,vx,vy)` 會延續未指定的速度。將手勢速度乘以 1000 再傳入。限制更新率時保留幀與幀之間的小數時間。
- `M.samples(velocity,true)` 和 `M.easing(velocity,true)` 共用取樣時刻。圖示開合直接使用每一點的 `offset` 與 `progress`，在加速最快的起始段增加取樣密度。
- `M.grow(row,from,to)` 以訊息底部為軸，接續上一段尚未完成的高度和速度。限用於目前跟隨的最新回覆。圖片在每次縮放起點取得視窗比例和影像尺寸，載入或視窗尺寸改變時重新量測。
- 聊天沿用既有訊息視窗與閱讀錨點。鍵盤出入直接跟隨 `visualViewport`，同一尺寸的事件只排版一次。輸入框文字飛入訊息時只暫存純文字圖層，捲動、換人或退到背景會清掉。
- 有音檔和音量資料時，預設語音按鈕依播放位置取樣三格音量。進度和語音樣式共用原播放器。串流長度未知或只有裝置朗讀時，使用估算進度，不額外取得麥克風權限。
- 角色搜尋每批增加 40 筆。超過首批後，卡片、列表和詳細版面會在捲動區附近保留完整卡片，遠處只保留同名、可聚焦的按鈕和原高度。展開前後會校正閱讀位置。瀑布流需要所有高度來分欄，缺少 `IntersectionObserver` 的瀏覽器也沿用分批載入。

## 驗證

第一項測試只需 Node.js，使用模擬時鐘比較 60–480 Hz 輸入的放手速度、折返、限幀排程和曲線內插誤差。其餘測試需有 Node.js、Playwright 和對應的瀏覽器執行檔。測試使用本機服務和隔離帳號，可用 `CHROMIUM_PATH` 指定 Chromium。以下命令涵蓋引擎、單檔、手勢、圖片和固定回覆。

```sh
node --test tools/perf-test/motion-continuity.test.mjs
node tools/perf-test/motion-engine.e2e.mjs
CHECK_WEBKIT=1 node tools/perf-test/motion-engine.e2e.mjs
MOTION_HTML=/tmp/WARMTH-Motion.html node tools/perf-test/motion-engine.e2e.mjs
ROOM_CASE=motion node tools/perf-test/chat-recovery.e2e.mjs
ROOM_CASE=windowed node tools/perf-test/chat-recovery.e2e.mjs
node tools/perf-test/home-folders.test.mjs
node tools/perf-test/home-drag.e2e.mjs
node tools/perf-test/windows.e2e.mjs
node tools/perf-test/notify-center.e2e.mjs
node tools/perf-test/settings-refresh.e2e.mjs
node tools/check/settings-summary.e2e.mjs
node tools/perf-test/role-window.e2e.mjs
CHECK_WEBKIT=1 node tools/perf-test/role-window.e2e.mjs
CHECK_WEBKIT=1 ROOM_CASE=motion node tools/perf-test/chat-recovery.e2e.mjs
node tools/voice-skin-test/voice-skin.e2e.mjs
node tools/chat-pics-test/chat-pics.e2e.mjs
node tools/chat-ops-test/chat-ops.e2e.mjs
node tools/tutorial-test/first-chat.e2e.mjs
```

修改 Main 模板、路由或離線檔案後，依序重新產生並檢查相依清單。

```sh
node tools/tutorial-test/build-first-chat.mjs --write
node tools/check/architecture.mjs --write-routes
node tools/check/offline-carry.mjs --write
node tools/tutorial-test/build-first-chat.mjs
node tools/check/offline-carry.mjs
node tools/app-bundle/split.mjs --check
git diff --check
```

### 真機驗收表

按預覽區「量測」後連續操作約兩秒。頁面顯示平均 FPS、第 95 百分位幀間隔、超過 50 ms 的幀數及按下至下次繪圖回呼的平均等待時間。這些數值只能描述瀏覽器的排程。螢幕顯示延遲和端到端觸控回饋需要另以真機追蹤或高速錄影確認。

| 測試 | 操作與判定 |
| --- | --- |
| 更新率 | 同一流程分別在 60 Hz 和 120 Hz 裝置執行。目標每幀 16.67 ms 和 8.33 ms。記錄裝置、系統、瀏覽器、模式、溫度與省電狀態。 |
| 快速反轉 | 連續開關同一應用，展開中上推，側滑中往回拖，再按系統返回。檢查視窗下緣是否跟手，正常上推時能否看見標題，以及是否留下空白、重複視窗或錯位的返回紀錄。 |
| 設定分類 | 在「外觀與主題」側滑一半後往回拖。放手回彈時再按住，滑回「我的」。檢查標題、原本的捲動位置和鍵盤焦點。 |
| 桌面與多工 | 拖入再拖出資料夾，滑過頁面邊界，卡片上推途中取消。檢查未儲存內容仍會要求確認。 |
| 聊天 | 快速送兩句、捲至舊訊息再接收、切換角色、展開圖片並捏合。分別以中文與英文鍵盤開合，檢查輸入列和閱讀位置。左滑氣泡引用，右滑維持原來的記憶館手勢。 |
| 語音 | 暫停後往前、往後拖曳聲波，分別放開和取消。確認播放時間符合預期，並且沒有開啟引用、側欄或記憶館。 |
| 角色列表 | 多載入幾批資料，從末端快速捲回開頭。切換成卡片、列表和詳細版面，用鍵盤逐一聚焦。檢查角色順序、焦點與可見範圍。 |
| 無障礙與回饋 | 動畫途中啟用系統減少動態，停用觸覺和模糊後重試。以第一個可見變化判斷操作回饋，目標不超過 50 ms。 |
