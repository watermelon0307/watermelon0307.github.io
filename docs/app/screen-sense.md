# 螢幕感知：讓 TA 看得到你在做什麼

入口：聊天室 → 左下 **＋** → **給 TA 看畫面**。第一次會先講清楚 TA 看得到什麼、送去哪裡，你按「我了解，開始」才會繼續。

## 各平台能做到什麼（照實）

| | Android App | iPhone／iPad App | 手機／平板的網頁版 | 電腦瀏覽器網頁版 |
|---|---|---|---|---|
| 怎麼開始 | 按開始 → 系統視窗問「整個螢幕／單一 App」→ 同意 | 按開始 → 系統廣播選單（已選好「餘溫」）→ 開始廣播 | 自己截圖，再選那張截圖 | 選一個視窗或分頁分享 |
| TA 看到的 | 你離開餘溫去用的畫面（每 1.5 秒留一張，只留最近 3 張） | 廣播中的整個螢幕（每 2 秒留一張，只留 3 張） | 你選的那張圖 | 你分享的那個視窗 |
| 畫面上的字 | 開「讀文字」（無障礙）時直接讀 App 的文字；沒開就在手機上辨識圖片 | iPad 在裝置上用 Vision 辨識（繁中、簡中、英文） | 在瀏覽器裡辨識（Tesseract，第一次要下載辨識資料） | 同左 |
| 知道你在用哪個 App | 開「讀文字」時知道 | **不知道**（iOS 不提供） | 不知道 | 不知道 |
| 讀別的 App 的介面文字 | 可以（無障礙服務，要你親自開） | **做不到**（iOS 沒有這種 API） | 做不到 | 做不到 |
| 陪我做事（TA 隔一段時間看一眼） | 可以；你在別的 App 時才看 | 只有你回到餘溫時才會看（iOS 會暫停背景的餘溫） | 不行（沒有持續的畫面） | 可以 |
| 系統的「正在錄」提示 | 通知列＋狀態列（Android 15 起很醒目，點了就停） | 狀態列的錄影標示、控制中心 | — | 瀏覽器的分享提示列 |
| 什麼時候自動停 | 鎖螢幕、你按停止、另一個 App 開始錄 | 你停止廣播、在餘溫按停止 | — | 你按瀏覽器的「停止分享」 |

另外要知道：
- Android 15 起，分享畫面時系統會自動遮住通知內容、驗證碼與密碼欄位；銀行、影音等受保護的 App 會是黑畫面（餘溫會提示「拿到的畫面是黑的」，不會傳出去）。
- iOS 的廣播擴充記憶體很少（開發者論壇回報約 50 MB，Apple 沒有寫明），所以畫面先縮小到長邊 1280 再存。
- Android 的圖片文字辨識沒有用 Google ML Kit（這次沒辦法查證它的版本與授權），先用 App 裡的網頁辨識；開「讀文字」會更準、更快。

## 用起來的樣子

**給 TA 看一張（App 版）**
1. ＋ → 給 TA 看畫面 → **開始讓 TA 看**（系統會問你）。畫面右側出現一個眼睛圖示的「TA 正在看｜停止」，可以拖到不擋路的地方。
2. 切到你想給 TA 看的 App（購物車、文章、遊戲…），停一兩秒。
3. 回到餘溫：面板會自動拿「你回來之前的那一幕」，下面是辨識出來的字——字可以改、可以刪。
4. 選要不要「連畫面一起傳」（關掉就只傳字）、要不要「TA 回完就從聊天拿掉這一則」（預設拿掉），按**傳給 TA**。
5. 不想看了：按「停止」（餘溫裡、通知列、狀態列都可以）。

**網頁版**：先截圖（iPad：頂端鍵＋音量鍵；或從右上角往下滑…依機型），再 ＋ → 給 TA 看畫面 → 選一張截圖。

**陪我做事**：面板下方「設定與陪我做事」→ 選每 2／5／10／15／30 分鐘（預設**關**）。只在「正在讓 TA 看」的時候有效；你在餘溫裡時 TA 不看；一小時最多 12 次；預設只傳辨識出來的字，要連畫面要另外打開。

## 隱私設計

| 你要求的 | 怎麼做到 |
|---|---|
| 明確同意 | 第一次有說明頁；Android 每次開始系統都會問；iOS 要你自己按「開始廣播」 |
| 看得到「TA 正在看」 | 餘溫外殼最上層一直有指示＋停止鍵（任何畫面都看得到，拖得走、藏不掉）；系統層的通知與狀態列標示 |
| 一鍵停止 | 餘溫裡的停止、Android 通知上的停止、狀態列的標示都走同一個停止流程；停了就清掉所有暫存畫面 |
| 預設不保存 | 畫面只在記憶體（Android）或 App 與廣播擴充共用的暫存區（iOS，最多 3 張、循環覆蓋、不備份），停止時刪光；不進相簿、不上雲 |
| 只送她自己設定的模型 | 傳出去走餘溫原本的「傳照片」流程：到你在「AI 與語音」設定的模型。文字辨識只在裝置上做，**不用**餘溫的雲端辨識（那會把畫面送到 Google） |
| 敏感 App 排除 | 預設排除：bank／銀行／pay／支付／錢包／wallet／password／密碼／1Password／Bitwarden／LastPass／KeePass／Dashlane／authenticator／驗證器／otp／證券／broker／crypto／Binance，可以自己加減。Android 開「讀文字」才認得出 App；iOS 認不出來，看敏感畫面前請先停止 |
| 遮掉敏感數字 | 看起來像卡號（13～19 位）、或畫面上有「驗證碼／密碼／OTP」字樣時的 4～8 位數字，會換成＊ |
| 18+ 與記憶規則 | 沒有放寬：畫面傳給 TA 之後，回覆與記憶都照餘溫原本的規則（親密內容 18+ 門檻不變；記憶照記憶館的設定，例如打開「敏感內容」時要你同意才保存） |
| 不替你操作 | 無障礙服務只讀，不點、不滑、不輸入；設定檔沒有要操作手勢的權限 |

### 目前還做不到「完全不留痕跡」的地方（照實說）

- 「TA 回完就從聊天拿掉」是用餘溫原本的「刪除訊息」：訊息標成已刪除、之後的對話不會再帶著它，但**餘溫在這台裝置的資料庫裡還有那一筆的紀錄，上傳的那張圖也還在餘溫的本機資料裡**，直到你清除資料。要做到「只給模型看一眼、什麼都不寫」，需要在 `index.html` 裡的後端加一個專用動作（像「一起看」的 `watch_tick` 那樣看完就刪檔），這次因為另一個帳號正在改 `index.html` 沒有動，列為下一步。
- 如果 TA 的記憶功能從對話裡記下了什麼（例如「她今天在看白色洋裝」），那是照記憶的規則處理，可以在記憶館刪掉。

## 技術資料

JS（外殼 top 視窗）：`window.YWScreen`（`yw-screen.js`），由 `window.YWNative.screen()`（`yw-native-runtime.js`）按需載入——網站沒用到時完全不載入。
- `status`、`can()`、`start()`、`stop()`、`snapshot({ when: 'beforeApp'|'latest' })`、`pickImage()`、`recognize(blob)`、`release(畫面)`、`on('state'|'glance'|'error'|'stopped', fn)`、`openShare(ctx)`、`openSettings(ctx)`、`glance.get()／set()`；也會發 `window` 事件 `yw:screen`。
- 本機設定：`localStorage['yw.screen.v1']`（同意版本、排除名單、開關）、`yw.screen.pill`（指示的位置）。沒有任何畫面。

原生外掛（名稱 `WarmthScreen`，JS 用 `Capacitor.registerPlugin('WarmthScreen')`）：

| 方法 | Android（`native/android/.../screen/*.kt`） | iOS（`native/ios/App/App/ScreenSensePlugin.swift`） |
|---|---|---|
| `status()` | 擷取狀態、無障礙是否開啟 | 廣播擴充的心跳 |
| `start()` | `createScreenCaptureIntent` → 前景服務（`mediaProjection`）→ `getMediaProjection` → 註冊 `onStop` → 只建一次 `VirtualDisplay` | 叫出 `RPSystemBroadcastPickerView`（`preferredExtension` 指到 `.broadcast`） |
| `stop()` | 停止 MediaProjection、清暫存、收掉通知 | 寫停止要求，擴充自己 `finishBroadcastWithError` |
| `snapshot()` | 回來之前的最近一張（＋同時間讀到的文字、App 名稱） | 回來之前的最近一張＋Vision 辨識 |
| `recognize()` | 不支援（用網頁辨識） | Vision 辨識任一張圖 |
| `setOptions()` | 讀文字開關、排除名單 | 無作用 |
| 事件 `state` | 開始／停止（含系統停止） | 每 1.5 秒比對心跳 |

Android 權限：`FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_MEDIA_PROJECTION`、`POST_NOTIFICATIONS`；無障礙服務 `ScreenTextService`（`canRetrieveWindowContent`、`isAccessibilityTool=false`）。
iOS：廣播上傳擴充 `WarmthBroadcast`（`RPBroadcastProcessModeSampleBuffer`）、App Group `group.io.github.watermelon0307.warmth`。

## 還沒驗證的

- Android、iOS 原生部分都還沒在真機上跑過，第一次編譯也還沒跑（見 [build.md](build.md)）。開發機只能用「假的原生外掛」驗證 JS 這一層（開始、指示、取畫面、遮驗證碼、傳送、停止都測過）。
- Android WebView 在背景時 JS 計時器會不會被拉長（影響「陪我做事」的準時程度）。
- iPad 大螢幕下廣播擴充的記憶體是否夠用。
