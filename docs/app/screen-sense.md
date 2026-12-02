# 螢幕感知：讓 TA 看得到你在做什麼

入口：聊天室 → 左下 **＋** → **給 TA 看畫面**。第一次會先講清楚 TA 看得到什麼、送去哪裡（每個平台講的不一樣，照實講），你按「我了解，開始」才會繼續。

## 各平台能做到什麼（照實）

| | Android App | iPhone／iPad App | 手機／平板的網頁版 | 電腦瀏覽器網頁版 |
|---|---|---|---|---|
| 怎麼開始 | 按開始 → 系統視窗問「整個螢幕／單一 App」→ 同意（要先允許餘溫的通知） | 按開始 → 系統廣播選單（已選好「餘溫」）→ 開始廣播；沒跳出來就按面板上的圓鈕，或從控制中心開 | 自己截圖，再選那張截圖 | 選一個視窗或分頁分享 |
| TA 看到的 | 你離開餘溫去用的畫面（每 1.5 秒留一張，只留最近 3 張） | 廣播中的整個螢幕（每 2 秒留一張，只留 3 張） | 你選的那張圖 | 你分享的那個視窗 |
| 畫面上的字 | 開「讀文字」（無障礙）時直接讀 App 的文字；沒開就在手機上辨識圖片（Tesseract，打包在 App 裡） | 在裝置上用 Vision 辨識（繁中、簡中、英文） | 在瀏覽器裡辨識（Tesseract，從 jsDelivr 下載，主程式有 SRI 檢查） | 同左 |
| 認得出你在用哪個 App | 系統設定裡打開餘溫的無障礙服務就認得出（排除名單靠它）；要不要把 App 名稱交給 TA，看「讀文字」開關 | **認不出來**（iOS 不提供） | 認不出來 | 認不出來 |
| 讀別的 App 的介面文字 | 可以（無障礙服務，要你親自開，再打開「讀文字」） | **做不到**（iOS 沒有這種 API） | 做不到 | 做不到 |
| 陪我做事（TA 隔一段時間看一眼） | 可以；你在別的 App 時才看 | **不能定時看**（餘溫在背景時 iOS 會暫停它）。改成：你回到餘溫時，如果離上一眼已經超過你設定的時間，看一眼你回來之前的畫面 | 不行（沒有持續的畫面） | 可以 |
| 系統的「正在錄」提示 | 通知列＋狀態列（Android 15 起很醒目，點了就停） | 狀態列的錄影標示、控制中心 | — | 瀏覽器的分享提示列 |
| 什麼時候自動停 | 鎖螢幕、你按停止、另一個 App 開始錄、**把餘溫從「最近使用」滑掉** | 你停止廣播、在餘溫按停止 | — | 你按瀏覽器的「停止分享」 |

另外要知道：
- 同一個面板也收別的 App 進來的圖（分享選單、捷徑「把畫面給 TA 看」、背面輕點送進收件匣）：一樣辨識、塗黑、預覽，她按傳送才送（`YWScreen.openShare({ shot })`，見 [device.md](device.md)）。
- 「這台手機」的「全部暫停」開著時，螢幕感知不能開始（面板只說怎麼恢復）；按下暫停那一刻正在看的也會停。
- Android 15 起，分享畫面時系統會自動遮住通知內容、驗證碼與密碼欄位；銀行、影音等受保護的 App 會是黑畫面（餘溫會提示「拿到的畫面是黑的」，不會傳出去）。
- iOS 的廣播擴充記憶體很少（開發者論壇回報約 50 MB，Apple 沒有寫明），所以畫面先縮小到長邊 1280 再存。
- Android 的圖片文字辨識沒有用 Google ML Kit（這次沒辦法查證它的版本與授權），用打包在 App 裡的 Tesseract（約 12 MB）；開「讀文字」會更準、更快。

## 用起來的樣子

**給 TA 看一張（App 版）**
1. ＋ → 給 TA 看畫面 → **開始讓 TA 看**（系統會問你）。畫面右側出現眼睛圖示的「TA 正在看｜停止」，可以拖到不擋路的地方（平板上預設貼在 WARMTH OS 那支手機的右上）。
2. 切到你想給 TA 看的 App（購物車、文章、遊戲…），停一兩秒。
3. 回到餘溫：面板會自動拿「你回來之前的那一幕」，在這台裝置上辨識畫面上的字，**把像卡號、驗證碼的數字塗黑**——預覽就是要傳出去的樣子；下面是辨識出來的字，可以改、可以刪。
4. 要不要「TA 回完就從聊天拿掉這一則」（預設拿掉），按**傳給 TA**。
5. 不想看了：按「停止」（餘溫裡、通知列、狀態列都可以）。

**網頁版**：先截圖（iPad：頂端按鈕＋任一音量鍵；有 Home 鍵的 iPad：頂端按鈕＋Home 鍵），再 ＋ → 給 TA 看畫面 → 選一張截圖。

**陪我做事**：面板下方「設定與陪我做事」→ 選每 2／5／10／15／30 分鐘（預設**關**）。只在「正在讓 TA 看」的時候有效；你在餘溫裡時 TA 不看；一小時最多 12 次；每一眼連畫面和辨識出的字一起傳。有卡號或驗證碼卻認不出位置、或沒辦法辨識的那一眼，**直接跳過不傳**。iPhone／iPad 的行為見上表。

## 隱私設計

| 你要求的 | 怎麼做到 |
|---|---|
| 明確同意 | 第一次有說明頁（依平台講實話；說明改了會再問一次）；Android 每次開始系統都會問；iOS 要你自己按「開始廣播」 |
| 看得到「TA 正在看」 | 餘溫外殼最上層一直有指示＋停止鍵（任何畫面都看得到，拖得走、藏不掉）；系統層的通知與狀態列標示 |
| 一鍵停止 | 餘溫裡的停止（可以按到的範圍至少 44×44）、Android 通知上的停止、狀態列的標示都走同一個停止流程；停了就清掉所有暫存畫面。Android 要先允許通知才會開始——離開餘溫之後，通知列的「停止」是一定找得到的那顆鍵 |
| 畫面上的字不是你說的話 | 傳出去一律是「圖片訊息」，畫面上的字放在圖片的辨識文字欄（模型看得到，但後端不會拿去跑危機偵測、提醒、情緒）；說明文字只有固定的一句＋你自己打的話。App 名稱也放在辨識文字欄 |
| 預設不保存 | Android 與網頁：沒按傳送的畫面只在記憶體。iOS：廣播擴充是另一個程式，畫面暫存在 App 與擴充共用的 App Group（最多 3 張、循環覆蓋、不備份），停止時刪光；廣播被系統強制結束時，餘溫偵測到或下次打開時刪。不進相簿、不上雲。Android App 關掉了雲端備份與換機轉移（WebView 資料不會被帶走） |
| 只送她自己設定的模型 | 傳出去走餘溫原本的「傳照片」流程：到你在「AI 與語音」設定的模型。文字辨識只在裝置上做，**不用**餘溫的雲端辨識（那會把畫面送到 Google）。App 版的辨識程式打包在 App 裡，不從網路載任何會碰到畫面的程式碼 |
| 敏感 App 排除 | 預設排除：bank／銀行／pay／支付／錢包／wallet／password／密碼／各家密碼管理／authenticator／驗證器／otp／證券／broker／crypto，加上台灣常見的郵局、國泰、富邦、台新 Richart、永豐 DAWHO、玉山、中信、兆豐、華南、合庫、彰銀、元大、凱基、街口、悠遊付、健保，可以自己加減。**Android**：打開餘溫的無障礙服務才認得出；看的是畫面上所有的應用程式視窗，鍵盤彈出、分割畫面、子母畫面騙不過，而且看到一次就一直擋，確認換成別的 App 才解除；App 名稱查不到時用視窗標題比對。**iOS、網頁**：認不出來，照實寫在說明頁，看敏感畫面前請先停止 |
| 遮掉敏感數字 | 看起來像卡號（13～19 位）、或畫面上有「驗證碼／碼／OTP…」字樣時的 4～8 位數字：辨識出的字換成＊；**畫面上認得出位置的先塗黑**（Tesseract 的字詞位置、iOS Vision 的行位置）。Android 讀到的文字有卡號、驗證碼時，會再辨識一次圖片找位置。認不出位置、或根本沒辦法辨識時，要你勾「我看過預覽，還是要傳」才能傳；陪我做事直接跳過 |
| 18+ 與記憶規則 | 沒有放寬：畫面傳給 TA 之後，回覆與記憶都照餘溫原本的規則（親密內容 18+ 門檻不變；記憶照記憶館的設定）。圖片訊息本身不會進記憶整理（後端的記憶整理只讀文字訊息），但 TA 的回覆會照原本規則被記住，可以在記憶館刪 |
| 不替你操作 | 無障礙服務只讀，不點、不滑、不輸入；設定檔沒有要操作手勢的權限 |

### 目前還做不到「完全不留痕跡」的地方（照實說）

- 「TA 回完就從聊天拿掉」是用餘溫原本的「刪除訊息」：訊息標成已刪除、之後的對話不會再帶著它，但**餘溫在這台裝置的資料庫裡還有那一筆的紀錄，上傳的那張圖也還在餘溫的本機資料裡**，直到你清除資料。要做到「只給模型看一眼、什麼都不寫」，需要在 `index.html` 裡的後端加一個專用動作（像「一起看」的 `watch_tick` 那樣看完就刪檔），這次因為另一個帳號正在改 `index.html` 沒有動，列為下一步。
- 待刪的那幾則記在這台裝置（`localStorage` 的 `yw.screen.pending`）：傳完就重新整理、App 被系統收掉，下次打開會補刪。TA 一小時都沒回（例如 TA 在忙、晚點才回）也會拿掉。重新整理會打斷當下正在生成的回覆（後端跑在頁面裡），那一則就等下一次 TA 回話、或一小時後拿掉。
- 「只傳文字、不傳畫面」這次拿掉了：沒有後端的掛點，文字只能放進訊息正文，而正文會被當成你親口說的話（別的 App 上的新聞、鬧鐘字樣會觸發危機模式、自動排電話叫醒——評審實測過）。要恢復，需要在 `index.html` 的後端加一個「這則是畫面」的旗標，讓危機、提醒、情緒判斷跳過它。

## 技術資料

JS（外殼 top 視窗）：`window.YWScreen`（`yw-screen.js`），由 `window.YWNative.screen()`（`yw-native-runtime.js`）按需載入——網站沒用到時完全不載入（唯一例外：有待刪的畫面訊息時才載入去補刪）。
- `status`、`can()`、`start()`、`stop()`、`snapshot({ when: 'beforeApp'|'latest' })`、`pickImage()`、`recognize(blob)`（回傳 `{ text, engine, lines }`）、`release(畫面)`、`send({ conversationId, shot, caption, text, removeAfter, glance, confirmRisk })`、`on('state'|'glance'|'error'|'stopped', fn)`、`openShare(ctx)`、`openSettings(ctx)`、`glance.get()／set()`；也會發 `window` 事件 `yw:screen`。
- 本機設定：`localStorage['yw.screen.v1']`（同意版本、排除名單、開關）、`yw.screen.pill`（指示的位置）、`yw.screen.pending`（待刪訊息的 id）。沒有任何畫面。

原生外掛（名稱 `WarmthScreen`，JS 用 `Capacitor.registerPlugin('WarmthScreen')`）：

| 方法 | Android（`native/android/.../screen/*.kt`） | iOS（`native/ios/App/App/ScreenSensePlugin.swift`） |
|---|---|---|
| `status()` | 擷取狀態、無障礙是否開啟 | 廣播擴充的心跳 |
| `start()` | 先確認通知可用 → `createScreenCaptureIntent` → 前景服務（`mediaProjection`）→ `getMediaProjection` → 註冊 `onStop` → 只建一次 `VirtualDisplay` | 叫出 `RPSystemBroadcastPickerView`（`preferredExtension` 指到 `.broadcast`） |
| `showPicker()／hidePicker()` | — | 在面板那一格放一顆看得見的系統廣播鈕（程式按鈕的做法失效時的退路） |
| `stop()` | 交給擷取執行緒停止 MediaProjection、清暫存、收掉通知 | 寫停止要求，擴充自己 `finishBroadcastWithError` |
| `snapshot()` | 回來之前的最近一張（＋同時間讀到的文字；App 名稱只在開了「讀文字」時給） | 回來之前的最近一張＋Vision 辨識（含每一行的位置） |
| `recognize()` | 不支援（用 App 裡的 Tesseract） | Vision 辨識任一張圖（含每一行的位置） |
| `setOptions()` | 讀文字開關、排除名單 | 無作用 |
| 事件 `state` | 開始／停止（含系統停止、滑掉 App） | 每 1.5 秒比對心跳；心跳停了順便刪暫存 |

Android 權限：`FOREGROUND_SERVICE`、`FOREGROUND_SERVICE_MEDIA_PROJECTION`、`POST_NOTIFICATIONS`；`<queries>` 只要「有桌面圖示的 App」（查 App 名稱用）；無障礙服務 `ScreenTextService`（`canRetrieveWindowContent`、`flagRetrieveInteractiveWindows`、`isAccessibilityTool=false`）；`allowBackup=false`＋`data_extraction_rules.xml`。
iOS：廣播上傳擴充 `WarmthBroadcast`（`RPBroadcastProcessModeSampleBuffer`）、App Group `group.io.github.watermelon0307.warmth`（名字由 `Shared/WarmthCore.swift` 的 `WarmthGroup` 決定，SideStore／AltStore 重簽改名後讀 `ALTAppGroups`）；主 App 與三個擴充（廣播、分享、小工具）各一份 `PrivacyInfo.xcprivacy`。

## 還沒驗證的

- Android、iOS 原生部分都還沒在真機上跑過，第一次編譯也還沒跑（見 [build.md](build.md)）。開發機上：Kotlin 用官方編譯器對 Android API 37 的類別編過（0 錯誤、0 警告）；Swift 只做了語法檢查；JS 這一層用「假的原生外掛」驗證（開始、通知被拒、指示、取畫面、塗黑、傳送、iOS 退路圓鈕、iOS 回來時看一眼、停止都測過）。
- Android：鍵盤／子母畫面時的視窗清單、`<queries>` 之後查得到 App 名稱、通知被拒的流程、從「最近使用」滑掉會不會停，都要真機確認。
- Android WebView 在背景時 JS 計時器會不會被拉長（影響「陪我做事」的準時程度）。
- iOS：面板上的系統廣播鈕疊得準不準、iPad 大螢幕下廣播擴充的記憶體是否夠用、Vision 的中文辨識與塗黑位置。
- 網頁版 tesseract.js 的 SRI 雜湊是用 npm 套件裡的同一個檔案算的（jsDelivr 照原檔提供），開發機連不到 jsDelivr 實測；worker、wasm 核心、辨識資料仍從 jsDelivr 載（瀏覽器的 worker 沒辦法加 SRI），跟網站原本的「讀圖片文字」一樣。
