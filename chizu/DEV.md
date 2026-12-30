# 芝芝 CHIZU 開發約定

「把零碎的生活，整理成一塊完整的起司。」
同一份資料、多種呈現視圖、統一 AI 操作、自由模組組合。所有功能都能用按鈕操作，也都能請芝芝操作。

> **外觀以這段為準（2026-12-23 使用者親自定的，優先於任何工作指示裡的舊描述）**
> 使用者說：「不要做成這樣有各種洞，希望順眼簡潔清楚一點。」
> 所以：**不畫起司洞、不斜切、不做立體起司、不用玻璃罩、虹彩邊、拱形這類裝飾造型**。用乾淨的卡片與清單、細線、足夠的留白、線條圖示；起司黃只給「選到的」和「最主要的按鈕」。
> 芝芝（桌寵）保留起司帽，但帽子是一塊乾淨的三角起司，不畫洞或最多一個小圓點；載入動畫、空狀態、小插圖也不用洞當元素。細節見第 5 節。

## 0. 硬規則

- 靜態網站、**沒有建置步驟**：原生 ES modules（`.mjs`），只用相對路徑 import。畫面用 Preact + htm + signals，一律從 `core/lib.mjs` 拿，不直接碰 `vendor/`。
- 支援 iOS Safari 16.2、Chrome 111、Firefox 115 起（可以用 `color-mix()`、容器查詢、`:has()` 要另給退路）。**不可用**：正規表示式的 lookbehind `(?<=`、`(?<!`；import maps；`structuredClone` 以外的新 API 要先偵測再用（View Transitions、EyeDropper、File System Access、Web Speech、Wake Lock… 沒有就給另一條路，並照實說「這個瀏覽器做不到」）。
- 引擎（`nl/ cal/ calc/ text/ fmt/`）是純函式：Node 與瀏覽器都能跑，不碰 DOM、不碰儲存、不讀系統時間（時間從參數 `now` 進來）。
- 不連外部服務，除非是使用者自己設定並授權的功能。不埋追蹤。金鑰、密碼、Token 只放 Secret Manager，不寫進物件、流程檔、匯出檔、日誌。
- 只用已放進 `vendor/` 的第三方程式；要加新的，先說明授權（MIT／Apache／BSD／OFL）與大小。
- 註解用繁體中文，只寫「為什麼」；介面文字用繁體中文（台灣用語），句子短、講人話，不用驚嘆號堆氣氛，不用表情符號當圖示（圖示用 `icons/sprite.svg`；使用者自己的內容可以有表情符號）。
- 不寫假資料、假數字、假連線狀態。沒有資料就顯示空狀態並給下一步；做不到的事照實寫清楚原因。
- 測試放 `tools/chizu-test/`，檔名 `*.test.mjs`，用 `node --test tools/chizu-test/<檔名>` 跑；單檔 60 秒內要跑完。
- 截圖：`node tools/chizu-test/shot.mjs --path '/chizu/#/today' --sizes phone,desktop --both --out <暫存資料夾> --name <名字>`（同時會檢查錯誤與左右超出；全機最多同時 5 個瀏覽器，會自動排隊）。截圖存在暫存資料夾，不要放進 repo。
- 單一檔案盡量不超過 900 行，超過就拆。

## 1. 時間與日期

- 有時刻：帶時差的 ISO 字串 `2026-12-24T15:00:00+08:00`，另存 `timezone: 'Asia/Taipei'`。
- 只有日期：`'2026-12-24'`。全天日程的 `startAt`、`endAt` 都是日期字串，**含**最後一天。
- 時刻：`'HH:mm'`。星期：1＝週一 … 7＝週日。

## 2. 物件（所有資料共用的外殼）

```js
{
  id: 'note_01J…',            // <kind>_<ulid>
  kind: 'note',               // note task event project sticky wall board canvas collection record inbox …
  title, icon, color, cover,  // icon＝圖示名稱或表情；color＝#RRGGBB；cover＝blob id
  tags: [], spaceId: null, folderId: null,
  links: [{ to: 'task_…', rel: '相關' }],     // 具名關聯；反向連結由 store 算
  props: {},                  // 自訂欄位
  pinned: false, archived: false, locked: false,
  visibility: 'private', syncStatus: 'local', source: 'chizu',
  createdAt, updatedAt, deletedAt: null, version: 1,
  // …以下是各 kind 自己的欄位
}
```

`kind` 是物件種類；筆記、日程自己的 `type` 欄位照規格保留。

### 日程 `event`
`description calendarId startAt endAt timezone allDay category(study|work|life|create|fun|other) priority(low|normal|high|critical) status(scheduled|started|done|cancelled) flexibility(fixed|flexible|tentative) busy(busy|free|tentative) recurrence exceptionDates location url participants:[{name,email?,role?,reply?}] reminders:[{offsetMinutes,channel}] followUp:{enabled,intervalMinutes,maxAttempts} checklist:[{title,completed}] attachments`

重複規則：
```js
{ freq: 'daily'|'weekly'|'monthly'|'yearly'|'lunar-yearly', interval: 1,
  byWeekday: [3], byMonthDay: [15, -1], bySetPos: [2], byMonth: [],   // 每月第二個週三＝monthly + byWeekday[3] + bySetPos[2]；-1＝最後
  lunar: { month: 8, day: 15, leap: false },
  until: '2027-06-30' | null, count: null }
```

### 待辦 `task`
`status(todo|doing|done|cancelled) priority(low|normal|high|critical) important urgent start due dueTime plannedAt estimate estimateMinutes spentMinutes parentId projectId columnId order checklist reminders repeat(同重複規則) assignee doneAt doneLog energy(low|mid|high)`

`plannedAt` 是時段起點的 ISO 時刻，`estimate` 用分鐘，舊紀錄也可讀 `estimateMinutes`。排程與期限各自保留。按日期顯示時用 `taskSlot` 和 `plannedDuring`，結束點不含在內。查已完成內容用 `completedIn` 與 `loggedTimes`，只有日期的紀錄不推測時刻。

### 筆記 `note`
`type(normal|markdown|ink|sticky|list|voice|image|video|code|mindmap|sheet|reading|journal|lesson|meeting|creative|canvas|smart) blocks folderId status customProperties`

### 語音對話與工作室

- `core/speech.mjs` 統一處理聽寫和朗讀。只有使用者操作聽寫才查詢離線語言包，開啟語音設定時不查詢。無介面的 Chrome 沒有裝置辨識服務，遇到純本機要求時回到文字輸入。`listen()` 只允許一個擁有者。處理辨識結果時以瀏覽器的結果索引更新各段，未定稿的文字可供校稿。朗讀的分段和嘴型提示保留原文位置。切換本機模式時要檢查正在等待的請求。
- `modules/chat/voice.mjs` 的連續對話是本次面板的選項。只允許成功完成朗讀後再次收音。遇到工具詢問回到對話，由使用者確認。不要在頁面載入時就要求麥克風。
- `modules/voice/` 以視窗與帳號區隔暫存，不寫入儲存空間或網址。離頁停止錄音、取消尚未完成的辨識，15 分鐘後清除。下載原音和寫入筆記是兩個操作。每個工作區只在錄音或有未存出的變更時掛上 `beforeunload`。下載按鈕只表示已請求瀏覽器存出檔案，不代表檔案已落盤。分行整理透過 `openCapture` 的 `onDraft` 回傳進度，不修改 `cap.draft`。來源離開或權限改變時使用 `signal` 取消未完成的核對。時間碼以秒儲存，SRT 和 WebVTT 匯出精度為毫秒。整份校時以整數毫秒運算，拒絕部分越界。文字改變才重置核對進度。校時只保留一份上次的起訖時間，換稿後不沿用。只替本次產生、原本缺長度的 WebM 串流補長度。
- 錄音轉文字使用相容連線的 `audioModel`。`audioFormat` 可選 `json` 或 `text`，預設 `verbose_json`。未指定 `ai.route.audio` 才使用第一個可用的語音模型，`off` 停用，指定 ID 不可用時維持停用。確認目標後不得轉送或改用別家。先核對額度。傳送前和接收後須重新檢查服務、帳號、原檔與權限。只用語音的連線不加入聊天模型清單。
- 單元測試使用 `speech-capture`、`voice-studio`。端對端測試使用 `speech`、`voice-review`、`voice-hands-free`、`voice-language`、`dictation-pages`、`voice-record`、`voice-consent`、`voice-models`、`voice-routing`、`voice-lines` 和 `voice-studio`。測試用模擬麥克風、合成靜音與攔截的服務回應，實機支援程度仍須單獨驗證。

### 影像工具與文件工作室

- 正式站直達頁為 `/image-tools/` 和 `/image-tools/?tool=stitch`，與芝芝同源，位於舊 `/chizu/sw.js` 的控制範圍外。舊版不區分查詢字串，只改網址參數會再次命中「掃描儀」。直達頁透過 `cz-image-tools` 確認目前啟用的版本支援拼接，若仍有舊版則先載入網頁版，沿用同一份資料，等使用者確認才套用等待中的更新。不要清除網站資料、解除註冊或重載其他分頁。測試見 `tools/chizu-test/scan-update.e2e.mjs`。

- `core/workspace.mjs` 把暫存綁定工作分頁、視窗和帳號。關閉分頁、換人、停用或離開超過 15 分鐘就清除。只放在記憶體，勿把工作中的檔案或文字寫進路由、設定或診斷。跨工作室文字由 `media/transfer.mjs` 一次性交接，限同帳號、五分鐘、上限五份。
- `scan/image.mjs` 只複製解碼後的可見像素，長邊最多 2400 px。輸入圖片上限 32 MB，工作區上限 24 張、64 MB，影片只引用本機檔案。裁切向內取整、遮蔽向外取整並留一像素保護邊。輸出 PDF 用重新編碼的 JPEG，不加原文層。播放器離開可見範圍時，WebKit 可能回報已定位卻畫不出影格，因此擷取使用短暫掛載的獨立解碼器。
- `ai/scan.mjs` 的 `withSource` 同時檢查來源、身分、服務與讀取權限，確認後取金鑰及送出前還要重查。模型、帳號或讀取規則一變即終止舊操作。已送達外部服務的內容無法撤回。裝置批次辨識每批只初始化一次引擎，失敗頁保留舊文字，取消後不採納晚到的結果。
- `scan-*.e2e.mjs` 涵蓋遮罩與反向拖曳的實際像素、影片取樣和時間碼、一次截圖、對話草稿、待辦與核對收據。影片為測試自製的三段純色靜音片。`studio-sources.e2e.mjs` 驗證多份來源、送出範圍、撤權和逐字稿交接。設定 `CHIZU_TESS_FILES` 指向已打包的 `vendor/tesseract` 可在 `receipt-engine.e2e.mjs` 驗證實際辨識。

### 長圖拼接

- `#/scan?tool=stitch` 從 `modules/scan/view.mjs` 按需載入。`core/handoff.mjs` 的一次性代碼綁定身分和開啟中的模組，影像工具只交接勾選的可見影像。不要把檔案內容、來源名稱或 OCR 文字放進網址。`useBare` 只在主頁單獨編輯時隱藏底欄。
- `modules/scan/stitch/input.mjs` 最多 80 張、合計 192 MB，單張 32 MB、4,800 萬像素、單邊 100,000 px。滾動錄影從同一張已解碼畫格取樣和存圖，`travel.mjs` 逐對估計方向、位移及是否靜止，略過回捲前再次核對新接縫。單幀最多 1,600 萬像素。手機可能先碰到自己的解碼上限。
- `sort.mjs` 優先保留已能連接的次序。`sequence.mjs` 從相同內容挑出可能相鄰的畫面，整組排序明確、重新比對通過才調整順序，排序可獨立復原。
- `analyse.mjs` 以原列取樣，在 worker 比對，無法啟用才在主執行緒逐組處理。單邊超過 16,384 px 時不自動比對該軸。`layout.mjs` 的圖片位置、裁切、接縫與遮罩皆用原圖像素。預覽與輸出共用 `paint.mjs`，實色遮罩最後合成。處理圖片時只保留區域和標籤，偵測候選預設不勾選。
- 切片內容每片最多 1,200 萬像素和 14,000 px 邊長，銳化另用相鄰列。輸出最多 320 片、4.8 億像素、8 倍放大，累計編碼圖片上限 256 MB。下載不包含原始文件、檔名或編輯狀態。
- `stitch/breaks.mjs` 在自動縱向分段時檢查分頁點附近的橫列，尺寸以實際切點為準。`reader.mjs` 用獨立的 `finished` 暫存交接已合成的 PNG，取代舊成品前需要確認。不要附上原件、檔名、辨識文字或可復原的圖層。
- `stitch/dividers.mjs` 只在使用者開啟分段預覽時載入，與下載共用實際切點。`partitions.mjs` 用整數邊界描述列和欄，按列輸出，從套用時的寬度重新換算。手動分頁超過讀字限制時應提示調整，不另切一份。分界以文件物件為鍵，只隨明確另存的草稿保存。套用和重設各自可以復原，另存後再調整仍要標記為未儲存。補遮罩、文字銳化等操作只有在原件及每層的取樣範圍、顯示位置都相同時才沿用切點。
- `output.mjs` 的 `rasterPages` 供 ZIP、PDF 和讀字共用。相鄰小切片合併到最多 400 萬像素的同一畫布後切開，邊界只做整數位移。較大的切片各自處理，銳化使用額外邊緣像素，處理完每批或中途取消都要釋放畫布。
- `stitch/masks.mjs` 按已比對的位移投影到相鄰來源，固定列與正文分開。重排後可以延伸已知遮罩，不能自動縮小舊範圍。關聯識別碼讓更新、移除和復原保持一致。`find.mjs` 在未遮蔽且裁切後可見的範圍比對 8 至 512 像素的同尺寸圖案。輸出與縮圖使用相同遮罩，不能用未處理的縮圖代替。
- 編輯歷史只在這次工作區。使用者同意另存的版本由 `library.mjs` 以 `stitch:v1` 分帳號存到本機，圖檔二進位資料、索引及設定在同一筆交易寫入或移除。草稿可還原來源，相簿只保留合成圖。兩者不進入筆記、記憶、AI 或同步資料。
- `node --test tools/chizu-test/stitch-*.test.mjs` 檢查比對、位置與遮罩。`stitch-output.e2e.mjs` 做逐像素驗證，另跑 `stitch-ui`、`stitch-order`、`stitch-library`、`stitch-transfer`、`stitch-detection`、`stitch-copies`、`stitch-reader`、`stitch-divide` 的瀏覽器測試。指定 `CHIZU_TESS_FILES` 可加跑實際繁中、英文 WASM 定位。

### 對話查筆記與確認變更

- `ai/chat-phrases.mjs` 區分唯讀問句、問候和明確的新增指令。首頁和對話都用 `conversation`，快速建立的短標題規則獨立。日期條件以本機時區的日界線套用在 `updatedAt`，不要用固定毫秒數切日。
- `core/settings.mjs` 只寫尚未提交的欄位，儲存前先讀取同帳號的最新設定。金額遮蔽、資料讀寫權限與工具開關會立即提交。多份草稿由 `modules/chat/drafts.mjs` 比對版本，清除紀錄不能被舊分頁重新帶回。儲存受阻時保留本頁狀態，並在頁面恢復時再讀取設定。
- `ai/calculation.mjs` 只接受有限的算術字元和單位。讀取型工具 `local_math` 延後載入既有的 `calc/calcnote.mjs`，不執行程式碼或讀取帳本。
- `list_notes` 的本機查詢結果只把物件編號帶回對話。重新顯示、展開、比對或確認時都須重查目前權限、角色和原始範圍。單次授權保存在記憶體，查詢不會把摘要抄進對話或工具紀錄。
- `modules/notes/related-data.mjs` 篩選候選範圍，背景比對只使用候選的標題、標籤、節錄與關係。取消時停止工作。確定前再次核對物件版本，整批連結使用單一 `store.tx`，不覆寫文章。
- `modules/notes/changes.mjs` 在確認卡顯示前固定目標與版本。目的地已改名、現有或新建路徑與預覽不符，都要請使用者重新核對。不可略過其中一篇、改用同名物件或在核對前先建資料夾。多選合併採清單顯示順序。
- 回歸測試見 `chat-phrases`、`notes-access`、`notes-edits`、`settings-tabs`、`notes-related`，以及瀏覽器測試 `chat-keep-text`、`chat-list-early`、`chat-matches`、`chat-note-links`、`chat-note-changes`、`notes-related`。

## 3. 區塊（筆記內容）

筆記的 `blocks` 是**平的陣列**，用 `indent`（0–6）表示層級；`toggle` 與可摺疊標題收起時，隱藏後面縮排更深（或標題層級更低）的區塊。只有 `columns` 會把區塊放在裡面。

```js
{ id: 'b_xxxxxxxx', type, content: '', indent: 0, color?, bg?, align?, locked? }
```

`content` 是**行內 Markdown 字串**：`**粗體**` `*斜體*` `~~刪除~~` `` `程式碼` `` `==螢光==` `$數學$` `[文字](網址)` `[[筆記名稱]]` `[[筆記名稱#標題|顯示文字]]` `((b_區塊id))`（區塊引用）、`#標籤`、`[文字]{u}`（底線）、`[文字]{c=taro}`（文字色）、`[文字]{bg=matcha}`（底色）。顏色名：`cheese caramel taro matcha strawberry sea cocoa`。

| type | 欄位 |
| --- | --- |
| `paragraph` | content |
| `heading` | level 1–6, content, folded? |
| `quote` | content |
| `callout` | tone(note|tip|warn|idea|quote), icon?, content |
| `divider` | style? |
| `checkbox` | content, checked, due?, taskId? |
| `bullet` / `numbered` | content |
| `toggle` | content, open |
| `code` | lang, content（原樣文字） |
| `terminal` / `json` | content |
| `math` | content（LaTeX） |
| `calc` | content（一行一個算式） |
| `table` | rows: string[][]（行內 Markdown）, header, align[], widths[] |
| `image` | blobId 或 url, caption, w(百分比) |
| `gallery` | items:[{blobId|url, caption}], layout |
| `audio` / `video` | blobId 或 url, title, marks:[{t, text}] |
| `file` | blobId, name, size, mime |
| `embed` | url, h |
| `ref` | to（物件 id）, view(card|inline|full) |
| `synced` | to（筆記 id）, blockId |
| `dataview` | source:{kind|collectionId}, view |
| `chart` | chartType, data |
| `mindmap` | content（縮排大綱） |
| `diagram` | content（流程文字：`A --> B`） |
| `button` | label, action:{tool,args} |
| `poll` | question, options:[{text,votes}] |
| `form` | formId |
| `timer` | seconds |
| `ai` | mode(summary|qa|translate|agent), prompt, result |
| `ink` | strokes, h |
| `model3d` | blobId |
| `columns` | cols:[{ w, blocks:[…] }] |
| `raw` | format, content（看不懂的外部內容，原文保留，匯出時原樣寫回） |

## 4. 引擎介面

### `nl/index.mjs` 自然語言（離線規則，中文為主，也認英文與簡體）
```js
parseSchedule(text, ctx) → { items: Draft[], questions: [{ field, text, options:[{label, value}] }], rest }
parseEdit(text, ctx)     → null | { op, scope:'one'|'following'|'all', target:{ query?, last? }, changes, confidence }
parseQuery(text, ctx)    → null | { type:'list'|'free'|'count'|'next', range:{ from, to }, filters, durationMin? }
parseWhen(text, ctx)     → { date?, time?, end?, range?, recurrence?, fuzzy?, span:[from,to] } | null
chineseNumber(s) → number|null
// ctx = { now:'ISO', tz:'Asia/Taipei', prefs:{ defaultDuration:60, morning:'09:00', noon:'12:00', afternoon:'14:00', evening:'19:00' }, last? }
Draft = {
  kind:'event'|'task'|'reminder', title, date, endDate, start:'16:00'|null, end, durationMin, allDay, timezone,
  recurrence, exceptionDates, reminders:[{ offsetMinutes, channel }], category, priority, flexibility,
  conflict:'ask'|'find_free'|'keep'|'skip', constraints:{ avoidWeekdays:[], notBefore, notAfter },
  location, url, participants:[{name}], checklist:[{title,completed}], note,
  fuzzy:[{ field:'start', phrase:'明天下午', suggest:['14:00','15:30','16:00'] }], confidence, spans:[{ field, from, to, text }]
}
```
只說「明天下午」時 `start` 留 `null`、放進 `fuzzy` 給建議，不擅自決定時刻。

### `cal/` 行事曆
```js
// lunar.mjs（1900–2100）
toLunar('2026-12-24') → { year, month, day, leap, monthName:'冬月', dayName:'十六', ganzhi:'丙午', zodiac:'馬' }
fromLunar({ year, month, day, leap }) → '2026-…' | null
solarTerm('2026-12-22') → '冬至' | null      solarTerms(year) → [{ name, date }]
festivals('2027-02-06') → ['春節']            festivalDate('中秋節', year) → 'YYYY-MM-DD' | null
// tz.mjs
zonedToISO('2026-12-24', '15:00', tz) → ISO   isoToZoned(iso, tz) → { date, time, offset }   tzNow(now, tz)
// recur.mjs
expand(event, { from:'YYYY-MM-DD', to:'YYYY-MM-DD', limit? }) → [{ event, date, startAt, endAt, key }]
describe(rule) → '每週三'                      toRRule(rule) / fromRRule(str)
// schedule.mjs
conflicts(events, { buffer? }) → [{ a, b, minutes }]
freeSlots(occurrences, { from, to, durationMin, workHours, protect:[{ label, start, end, weekdays }], buffer, step }) → [{ startAt, endAt, score, reasons:[] }]
suggest(drafts, occurrences, opts) → [{ name:'平均分配', items:[{ draft, startAt, endAt }], notes:[] }]
rearrange(occurrences, { from, reason, opts }) → { moves:[{ id, from, to }], kept, failed:[{ id, why }] }
backward({ title, deadline, stages:[{ title, days|hours }] }, occurrences, opts) → [{ title, startAt, endAt }]
capacity(occurrences, { from, to, workHours }) → [{ date, busyMinutes, freeMinutes, level:'輕鬆'|'剛好'|'偏滿'|'過載' }]
// remind.mjs
due(occurrences, { now, fired:Set, quiet:{ from:'23:00', to:'07:30' } }) → [{ key, event, kind:'before'|'start'|'followup', at, offsetMinutes }]
// ics.mjs
parseICS(text, { tz }) → { name, events:[…], warnings:[] }      toICS(events, { name }) → string
```

### `calc/` 公式與換算
```js
// formula.mjs
compile(src, { mode:'sheet'|'field'|'expr' }) → { ast, deps:{ cells:[], ranges:[], fields:[], paths:[] } }   // 語法錯丟 FormulaError（帶位置與白話說明）
evaluate(ast, scope) → 值      scope = { cell(ref), range(ref), field(name), path(str), now, functions? }
FUNCTIONS → [{ name, group, args, desc, example }]
// sheet.mjs
class Sheet { constructor(data); get(ref); set(ref, raw); value(ref); display(ref); format(range, fmt); insertRows… sort… filter… validate… undo資訊由外面管；toJSON() }
fromCSV/toCSV/fromXLSX(Uint8Array)/toXLSX(sheets) 
// units.mjs   convert(3, 'km', 'mi')   parseUnit('3 公里換英里')
// calcnote.mjs  evaluateNote('單價 = 120\n數量 = 3\n單價 * 數量') → [{ line, value, display, error }]
// cron.mjs    parseCron('0 7 * * 1-5')   describeCron(str) → '每個平日 07:00'   nextRuns(str, { from, tz, count })
// data.mjs    csvToJson jsonToCsv jsonToYaml yamlToJson detectTable
```

### `text/` 文字理解（離線）
```js
// seg.mjs     words(text) sentences(text) stats(text) → { chars, words, sentences, paragraphs, readMinutes } language(text)
// keywords.mjs keywords(text, { top, corpus? }) → [{ word, score }]   suggestTags(text, { existing }) → [{ tag, score, isNew }]   suggestTitle(text)
// summary.mjs  summarize(text, { mode:'short'|'detail'|'points', max }) → { text, points:[], sourceSpans:[] }
// extract.mjs  extractTasks(text, ctx) → [{ title, due?, assignee?, span }]   extractEvents(text, ctx) → Draft[]   extractFacts(text) → [{ term, definition, span }]
// classify.mjs classify(text, candidates:[{ id, name, samples:[] }]) → [{ id, score, why }]
// search.mjs   class SearchIndex { add(id, { title, text, tags, kind, time }) remove(id) search(q, { kinds, limit }) → [{ id, score, hits:[{ field, from, to, snippet }] }] similar(id, k) toJSON() static from(json) }
// dedupe.mjs   simhash(text) duplicates(items, { threshold }) → [{ ids:[], score }]
// diff.mjs     diffWords(a, b) diffLines(a, b) → [{ op:'same'|'add'|'del', text }]   diffBlocks(blocksA, blocksB)   merge3(base, a, b) → { result, conflicts:[] }
// srs.mjs      review(card, grade 1–4, now) → card   retention(card, now)   dueCards(cards, now, limit)   forecast(cards, now, days)
// cards.mjs    clozeFrom(text) quizFrom(text, { count, types }) → [{ type:'cloze'|'choice'|'truefalse'|'short', q, options?, answer, span }]
```

### `fmt/` 格式轉換
```js
// blocks.mjs   newBlock(type, fields) blocksToText(blocks) walk(blocks, fn) inlineTokens(content) → [{ t:'text'|'bold'|…, text, href?, target? }]
// md.mjs       mdToBlocks(md, { vault? }) → { frontmatter, title, blocks }    blocksToMd(note, { flavor:'chizu'|'obsidian' }) → string
// html.mjs     htmlToBlocks(html) blocksToHtml(note, { standalone, theme }) sanitize(html)
// readable.mjs extractArticle(html, url) → { title, byline, published, lang, blocks, text, images:[], links:[] }
// docx.mjs     docxToBlocks(Uint8Array) → { blocks, images:[{ name, mime, bytes }] }    blocksToDocx(note, { images }) → Uint8Array
// epub.mjs     readEpub(Uint8Array) → { meta, toc, chapters:[{ id, title, html, text }], images }
// zip.mjs      zip({ 'a.md': Uint8Array|string }) → Uint8Array   unzip(bytes)
// obsidian.mjs vaultToObjects(files) → { notes, folders, attachments, warnings }   objectsToVault({ notes, folders, attachments }) → files
```

### 畫面引擎
- `canvas/`：無限畫布（白板、便利貼牆、參考板、流程編輯器、分鏡、劇情節點共用）。
- `graph/`：力導向圖譜、心智圖／樹／分層排版。
- `charts/`：圖表元件。
- `mascot/`：芝芝（戴起司帽的奶油小貓）。
各自的用法寫在該資料夾第一個檔案的開頭。

## 5. 外觀與設計變數

定位是「**可愛但不幼稚的個人生活工作台**」：常用功能外露、進階功能收納、AI 統一調用。奶油白、起司黃、柔和線條與適量留白為主，不是每一頁都堆滿卡片。

四種介面風格共用同一套頁面，**只換設計變數、佈局密度與元件樣式**（`css/styles.css`，`html[data-style]`），不要為某一種風格另寫一頁：`cream` 奶油起司（預設）、`zen` 日系極簡、`journal` 生活手帳、`desk` 沉浸工作台。新畫面用共用元件和變數寫，四種風格就會自己跟上；交件前四種都拍一張看。

### 原則
1. 一眼看懂：一頁一個大標題、一件主要的事；同一層的東西長一樣，不同層用字級與留白分，**不用框中框**。
2. 白卡片（夜間是深灰卡片）＋1px 細線，圓角 14px（使用者可調 0–24）；平面為主，只有浮起來的東西（選單、面板、拖著走的卡片）才有陰影。
3. 主色（原味是起司黃）只有兩個用途：**選到的**（`--accent-soft` 底＋`--accent-line` 1px 外框）、**一頁最多一顆的主要按鈕**（`.is-primary`）。其他按鈕是細框或純文字。滑過、選到的清單列用中性的 `--fill`、`--fill-2`；側欄選到的那一列用 `--accent-soft`。
4. AI 做的事用紫色標（`--ai*`、`.t-ai`），不要跟主色混在一起。
5. 圖示一律 Lucide 線條，不加底色圓圈；要強調分類時，用小圓點或淡底標籤，不塗滿整塊。
6. 字級只用這幾個：頁標 `--fs-h`（26，桌面 28；緊湊 24）／區塊標 `--fs-t` 17／內文 `--fs-b` 15／次要 `--fs-s` 13／輔助 `--fs-x` 12（只給標籤、時間、圖說這類短字）。標題粗細 `--w-t`（600）、清單標題與按鈕 `--w-m`（500）、內文 400。數字用等寬數字（`.num` 是 JetBrains Mono；表格裡的一般數字用 `font-variant-numeric: tabular-nums` 就好）。
7. 欄位標籤在欄位上方；輸入框、按鈕圓角 `--r-b`、1px 細框；開關、分段這類短控制用 `<Field row>` 讓標籤在左、控制在右。
8. 間距只用 4／8／12／16／24／32。
9. 每個功能的個性來自**內容該有的樣子**（月曆就是格線、看板就是欄、書就是書封牆、流程就是節點與線），不是另外加裝飾。**不同功能不要長得都一樣**：先想「這個東西在真實生活裡長什麼樣、使用者最常做的一件事是什麼」，再決定版面。
10. 動畫：150–250ms（按鈕 150、一般 200、換頁與展開 250），只用在「東西去了哪裡、狀態變了」；尊重減少動態效果（全域已處理 CSS；JS 動畫要自己看 `reduced.value` 或 `document.documentElement.dataset.motion === 'off'`）。
11. 手機先做（390px 寬、單手、拇指搆得到），觸控目標至少 44×44；再放大到平板與桌面，寬的時候要真的用到寬度（左右兩欄、多欄、側邊面板），不是把手機版置中。
12. 起司貓是操作回饋，不是裝飾：空白頁、完成、收件箱清空、備份、處理中、失敗各有一張（`mascot/scenes.mjs`）。空白頁＝小插畫＋一句提示＋一顆建立按鈕：`<Empty icon="wallet" …/>` 會讓芝芝拿著畫了那個圖示的牌子，或用 `scene="blank"` 指定；提示用 `toast(字, { scene: 'done' })`，`tone: 'bad'` 自動用失敗那張，並盡量給「再試一次」。一律經過 `Art`／`Face`，使用者關掉「顯示芝芝吉祥物」時會自動換成圖示。

### 變數（不寫死色碼；日夜、十四套主題、四種風格只換變數的值）
```
底色    --bg 頁面　--side 側欄　--canvas 畫布灰　--surface 卡片　--surface-2 次層（選項格、分段底、縮圖底）　--raised 浮起層　--field 輸入框底　--glass 浮動列（配 var(--blur)）
狀態底  --fill 滑過　--fill-2 選到的列、按下
文字    --ink 主要　--ink-2 次要　--ink-3 提示（在卡片上都過 4.5:1）
線      --line 輸入框、按鈕外框　--line-2 卡片外框、分隔線
主色    --accent　--accent-ink 主色上的字　--accent-soft 選到的底　--accent-line 選到的外框　--accent-2 連結底線、拖放提示　--focus 鍵盤焦點
AI      --ai　--ai-soft　--ai-ink
色調    --cheese --caramel --taro --matcha --strawberry --sea --cocoa --red --gray（各有 -soft 淡底、-ink 淡底上的字；用 class .t-名稱 拿到 --tc 本色、--ts 淡底、--ti 淡底上的字）
分類    --cat-study --cat-work --cat-life --cat-create --cat-fun --cat-other（各有 -ink；用 class .c-名稱 拿到 --cat、--cat-ink、--cat-line）
狀態    --ok --warn --bad --info（各有 -soft）
圓角    全部由 --r（卡片圓角，預設 14px）推算：--r-s 8　--r-b 10 按鈕、輸入框　--r-m 12 節點、清單、選單　--r-l 14 卡片　--r-xl 18 面板　--r-full 膠囊
陰影    --sh-1 幾乎沒有　--sh-2 可拖的卡片　--sh-3 浮層
字體    --f-ui　--f-title 標題　--f-num 數字　--f-mono 程式碼　--f-hand 手寫（只在手帳）　--f-round 粉圓　--f-serif 閱讀　粗細 --w-t　--w-m
疏密    --row 清單列高　--pad 卡片內距　--gap 卡片之間　--dy 列上下多出來的空間（加在自己寫的 padding 上：calc(9px + var(--dy))）　--gx 頁面左右留白。緊湊／舒適／寬鬆三段只改這幾個，所以列高、內距、間距都用變數，不寫死
毛玻璃  --blur 浮動列　--blur-pane 面板（使用者可以關掉；不要自己寫 blur()）
動畫    --t-fast --t --t-slow --ease --spring
圖示    --ic 大小　--sw 線條粗細　--icf 填色（class is-fill 填滿）
安全區  --safe-t --safe-b --safe-l --safe-r
```
- 變數與主題公式用 `:where()` 寫（權重最低），使用者在「外觀」的開關一定蓋得過去。模組的 CSS **不要**自己定義上面這些全站變數，也不要寫 `[data-theme=…]`、`[data-mode=dark]` 的特例；要深淺不同時用 `color-mix()` 混現成變數。
- `background: 顏色 多層漸層` 寫在同一行會整條失效，顏色與圖分開寫。
- 模組的 CSS 一律加自己的短前綴（例：今日 `td-`、待辦 `tk-`），不要改到共用元件的 `cz-` 樣式。
- 版面依「這一格」的寬度變：CSS 用 `@container pane (max-width: 600px)`，JS 用 `usePane().size`（narrow <600、mid <960、wide）。**不要**用 `@media (min-width)` 判斷版面，因為畫面可能被分割或被芝芝面板擠窄。

圖示：`<Icon n="名稱" />`，新程式用 [Lucide](https://lucide.dev) 的名稱（例：`circle-check`、`calendar-days`、`workflow`）。寫在字串裡的名稱會在重建時自動收進 `icons/sprite.svg`：`node tools/chizu-icons/build.mjs <有 lucide-static 的 node_modules>`（輸出會列出找不到的名稱）。其他服務的標誌用 `<Brand id="github" name="GitHub" />`（有哪些見 `icons/brands.mjs`，沒有的自動用名字第一個字）。

## 6. 怎麼寫一個模組

一個模組一個資料夾 `modules/<id>/`：

| 檔案 | 內容 |
| --- | --- |
| `module.mjs` | 登錄用，**開機就載入，要小**：只放名稱、指令、工具的定義；重的東西在 `run`、`load` 裡才 `import()` |
| `view.mjs` | `export default` 畫面元件，收到 `{ route }`＝`{ id, path:[], query:{} }`（網址 `#/<id>/a/b?x=1` → path `['a','b']`） |
| `style.css` | 自動跟著 view 載入 |
| 其他 `.mjs` | 自己拆，單檔不超過 900 行 |

每個 id 都已經有一份暫時的 `module.mjs`（標著 `// STUB`）。寫的時候**直接取代自己那一份**，保留 id、name、icon、tint、group、order、desc、keywords，拿掉 `noStyle` 與 `load`。`modules/index.mjs` 的清單不用動。

```js
import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'habits', name: '習慣島', en: 'Habitopia', icon: 'island', tint: 'matcha', group: 'core', order: 8, base: import.meta.url,
  desc: '一句話說明', keywords: '搜尋得到的別稱',
  kinds: [ … ],        // 只有自己用的物件種類；共用的在 core/kinds.mjs（第 7 節）
  tools: [ … ],        // 芝芝、自動化、造物、外掛都叫得到（下面）
  commands: [{ id: 'habits.today', title: '記錄今天的習慣', icon: 'sprout', keywords: '', keys: 'alt+h', run: () => go('#/habits') }],
  widgets: [{ id: 'habits.map', title: '習慣地圖', desc: '', icon: 'sprout', sizes: ['s','m','l'], load: () => import('./widgets.mjs').then((m) => m.map) }],   // 元件收到 { size, cfg, setCfg, edit, title }；今日頁已經有的 12 個通用小工具不要重做
  finders: [{ id, title, order, run: async (q, { signal }) => [{ id, icon, title, sub, run }] }],   // 搜尋列的額外來源
  captures: [{ id, title, icon, order, run: async ({ text, done }) => 物件或 null }],               // 快速記錄多一種方式
  settings: [{ id: 'habits', title: '習慣', icon: 'sprout', order: 20, load: () => import('./settings.mjs') }],   // 設定頁的一節
  templates: [{ id, title, desc, icon, kind: 'note', group: '學習', vars: [{ id, label, type: 'text|date|select', default }], make: (vars) => 物件 }],
  slots: { status: { load: () => import('./status.mjs'), view: 'default', order: 5 } },   // nav 側欄、status 頂端狀態、dock 底部、overlay 最上層
  samples({ create, day, at, ids }) { create('habit', { title: '喝水', … }); },            // 第一次打開時的範例，會標 sample:true，可以一次清掉
  onBoot() { addReminders('habits', async ({ from, to }) => [ … ]); },
  badge: () => 數字或 null,
  alias: ['舊的 id']
});
```

### 工具（最重要：每個主要動作都要有）
「所有功能都能透過芝芝 AI 操作」是這個產品的核心，所以**畫面上做得到的主要動作，都要有對應的工具**；畫面自己也優先呼叫同一份邏輯。
```js
{ name: 'log_habit',                          // 小寫加底線，全站唯一；規格裡點名的名稱照規格（create_event、append_block…）
  title: '記錄習慣', desc: '說清楚做什麼、什麼時候用、參數怎麼填（這是給模型看的）',
  perm: 'read'|'create'|'update'|'delete'|'share'|'external',   // 照實標；讀取與新增預設直接做，其餘會先問使用者
  params: { type: 'object', required: ['name'], properties: { name: { type: 'string', description: '…' } } },
  brief: (args) => '一行說明要做什麼',        // 確認卡上的標題
  preview: async (args) => '會變成什麼樣子',  // 修改、刪除一定要有：文字，或 [{ title, before, after }]
  bulk: (args) => 筆數, always: true,         // 寄信、付款、對外發送：就算設成允許也每次都問
  match: (text, ctx) => null | { args, score: 0–1, ask: [{ field, text, options }] },   // 沒有模型時的離線規則：這句話是不是在叫這個工具；缺資訊就 ask，不要猜
  run: async (args, ctx) => ({ message: '給使用者看的一句結果', data: 給模型看的資料, ids: ['動到的物件'], open: '#/…' }) }
```
- `run` 裡改資料要包在 `store.tx('說明', fn)`，這樣結果卡上就有「復原」；重要修改先 `snapshot(id, '芝芝修改前')`。
- 刪除一律是移到垃圾桶。
- 錯誤用 `throw new Error('白話說明＋下一步')`。
- 外部連線（`external`）的網址、對象要在 `preview` 寫清楚。

### 規矩
- **不要碰**：`core/ shell/ ai/ css/` 與別人的模組資料夾。真的有錯或缺一個小東西，改最小的一處，並在回報裡寫清楚改了什麼、為什麼；不要改既有函式的行為。
- **不要用 git**（不 add、不 commit、不 checkout、不 stash），不要動 repo 裡 `chizu/`、`tools/chizu-*` 以外的檔案。
- 元件裡不要直接改 `location`，用 `usePane().go('#/…')`。

## 7. 共用資料

`core/kinds.mjs` 是總表，先看它再決定要不要新增種類：`task event calendar note folder project goal habit session inbox space collection record sticky person place media deck card journal health expense`。同一件事在全站只有一份：在筆記勾掉的待辦、看板上拖的卡片、日曆上的時間塊，都是同一個 `task`／`event` 物件。

- **資料型的功能**（收藏、衣櫃、冰箱、植物、訂閱、保固、OC 角色、願望清單…）用 `collection`＋`record`：`collection.system = '<模組id>'`、`home: '#/<模組id>'`，欄位定義照 `views/`，這樣自動擁有篩選、排序、多種視圖、匯出、芝芝操作，也能被別的功能引用；模組自己畫「這種東西該有的樣子」。
- **健康、證件、密碼**：`private: true` 或 `secret`，AI、搜尋摘要、匯出預設都不碰。
- 讀：元件裡直接 `store.get(id)`、`store.all('task')`、`store.linked(id, 'note')`，資料變了會自己更新。不要自己快取一份。
- 寫：`store.create(kind, data, { label })`、`store.update(id, patch 或 (草稿) => {…}, { label, merge })`、`store.remove(ids, { label })`；連續輸入用 `merge: '同一個字串'` 併成一步復原。物件不可變，拿到的不要直接改。
- 檔案：`blobs.put(file, { name })` → blob id，畫面用 `<Img id>` 或 `useBlobUrl(id)`。
- 日程、待辦、空檔、工時的計算一律走 `core/agenda.mjs`（`occurrences`、`tasksOn`、`setTaskDone`、`editEvent`、`gapsOn`、`sessionsOn`…），數字才會和今日、日曆一致。
- 設定：`settings.get('模組.鍵', 預設)`（元件裡會自動更新）、`settings.peek`、`settings.set`。金鑰、密碼、Token 只用 `secrets`。
- 提醒：`addReminders(id, async ({ from, to }) => [{ key, at, title, body, icon, open, actions }])`，`key` 要固定；同一件事不要一直催。

## 7½. 入口、首頁與懸浮助手（2026-12-25 改版後的樣子）

[芝芝對話小指南](CHAT.md)涵蓋分行整理、查帳、存錢與草稿。修改對話時請一起檢查以下行為。

- `shell/main.mjs` 優先預載目前畫面。能先輸入的畫面，涉及工具的動作仍要檢查是否已經註冊。AI 中心的檔名只來自 `modules/agents/sections.mjs`。用 `agents-early.e2e.mjs`、`chat-early.e2e.mjs` 和 `command-early.e2e.mjs` 測試延遲、停止、切頁及重試。
- `modules/chat/drafts.mjs` 只把一般對話的未送出文字放在本機設定。歷史搜尋逐頁讀取，切到草稿才查未送出內容。請回歸 `chat-history-long`、`chat-tabs`、`chat-drafts`，並確認切換使用者後舊回覆不能重新建立已刪除的對話。
- `modules/today/day.mjs` 提供今日、明天、課表與簡報的可見項目。日程和待辦時段用日曆日期，待辦期限與完成紀錄用裝置日期。`daily_brief` 再查 `list_tasks`、`list_events` 的讀取權與角色限制。離線輸出使用工具原本的文字，不截斷 JSON 後再反解。請回歸 `daily-brief.test.mjs`、`today-plan.e2e.mjs` 和 `chat-daily.e2e.mjs`。
- `ai/agent.mjs` 的含個人資料對話只在同一次模型授權內續用。舊版記錄從第一輪工具結果起也要防止後續引用。`core/access-revision.mjs` 的 `accessRevision` 與 `core/privacy.mjs` 的 `readPolicy` 負責撤回。記憶另外用 `memoryReads` 核對實際用過的項目。記憶內容、授權與模型網址都不能隨這些標記寫回對話。請用 `chat-context.test.mjs`、`chat-context.e2e.mjs` 檢查鎖定、切換模型、等待確認與舊版對話。
- `core/plan-access.mjs` 區分本機顯示與工具讀取。讀寫前都要檢查父層和資料種類。日程衝突的結構化結果也要隱去未開放的名稱。重寫今日簡報與手動拆解前核對當前帳號、來源和模型，取消或變更時丟棄回覆。回歸測試見 `plan-access.test.mjs` 與 `brief-privacy.e2e.mjs`。
- `shell/schedule-review.mjs` 與對話、快速建立共用 `nextPlan` 和 `resolvePlans`。更新日期與時間後要重算後續日期、相依時段和重疊提示。批次儲存失敗時，只回復這次新增的步驟，避免撤銷其他視窗的操作。跑 `schedule-lines`、`schedule-quick`、`schedule-overnight`、`command-lines` 和 `schedule-search`。
- `shell/capture-plan.mjs` 分開收支、其他計畫和未辨識內容。預覽不執行工具。核對後只消耗已處理的行。用 `capture-screen.e2e.mjs` 和 `quick-lines.e2e.mjs` 檢查鍵盤空間、重複行、撤銷與原文。
- `ai/rules.mjs` 的 `listRequest` 只接受整句都是待辦、習慣、日程或空檔查詢的文字。「今日」與「對話」共用 `Session`。開啟快速辨識時，`waitForTools` 等指定的讀取工具，執行前再核對日期、帳號和權限。附件、收支和混合指令仍走完整辨識。`chat-list-early` 會暫緩載入錢包，驗證查詢、取消和中途撤權。`chat-agenda` 驗證分時段的唯讀查詢及後續送到模型的訊息。
- `ai/agent.mjs` 的本機規則與模型服務各自管理同意範圍。`chat-consent`、`chat-local-lists`、`chat-query` 使用測試服務核對實際送出的訊息，測試不要帶入真實帳目或金鑰。
- `core/privacy.mjs` 以 `readPolicy` 追蹤可讀範圍。錢包透過 `modules/ledger/ai-access.mjs` 同步上鎖狀態。變更權限時要停止尚未傳送的工具結果，並讓已失效的授權及相關前文留在原來的範圍。`chat-consent` 同時查收支與待辦，核對中途撤銷、一律允許、隱藏後還原和上鎖後的下一輪請求。

**入口合併、功能不合併。** 側欄、底欄、應用中心、搜尋擺的都是「入口」，只從 `core/entries.mjs` 拿：模組 id、`PARTS`（模組裡的某一頁）、`HUBS`（合併起來的一組，在標題同一行切換）、`o:<物件 id>`（使用者釘的東西、自訂應用）。`entry(id)` 對關掉或還沒做好的回傳 null，畫面自己跳過。

- 每一頁一個 `<Page title="…">`：屬於某一組的頁面標題會自動變成那一組的切換，不要自己再做一排；右邊的「問芝芝」、左邊打開側欄的按鈕也由它放。自己排標題的整頁模組用 `<HubTabs>`、`<Start />`、`headEnd`。
- 次側欄用 `<Cols rail railOpen railSheet>`：平常收著，標題旁的按鈕打開；平板一律預設收合。切換少的頁面不用次側欄，改用標題下的分頁。
- 畫面寬度看 `usePane()`：`size`（narrow／mid／wide）；側欄有完整、精簡、沉浸三種（`settings nav`，平板分開記），主視窗很小時整個外殼是 `is-tiny`（畫中畫、分割最窄那格），小工具要能只剩一行。
- 會蓋到畫面下方的東西（手機底欄、懸浮按鈕）用 `--dock-h`、`--fab-h` 留位置，`Page` 已經加在內容底部；自己做固定在底部的列要一起加。

**應用中心** 四個分類、資料夾、順序在 `modules/apps/tree.mjs`（只記位置）；新模組會自己出現在它那一類最後面。

**介面模式**（學生、工作、健康、生活、創作、極簡、自由）在 `modules/today/modes.mjs`：只換首頁佈局、側欄、底欄、快捷鍵，**不動資料、不關功能**。

**快速建立**：模組寫 `quick: [{ id, title, act:'加待辦', icon, tint, order, tool 或 run, hint, args, verb }]`，＋ 面板、首頁快捷鍵、一句話建立都會有。`act` 是按鈕上的動作字，2～4 字。

**首頁小工具**：`widgets: [{ …, sizes, full }]`，元件收到 `{ size, cfg, setCfg, edit, title }`；另外在元件上掛 `Comp.line = () => ({ text, to, blank, act:{ label, run } })`＝收成一行的樣子，`blank` 代表還沒有內容，首頁會自動收起來。同一批小工具也用在右側面板。寬度以一列六格算（`modules/today/layout.mjs`）。

**懸浮助手**（`shell/helper.mjs`、`shell/cmd.mjs`、`ai/acts.mjs`）：迷你對話、側邊助手、完整對話、快捷指令四種，一律 `callAI(方式)` 打開。每一頁給的建議動作寫在模組自己的 `acts: (ctx) => [動作…]`（格式見 `ai/acts.mjs`），搭配 `usePlace()`。

**AI 能讀、能改什麼** 只問 `core/privacy.mjs`（七類，讀和改分開；健康、財務預設關閉；上鎖的永遠不讀）。模組標 `area`，頁面上用 `<AreaLock area="health" />` 告訴使用者現在 AI 看不看得到。

**資料庫與自訂應用**：
- 設計用欄位**名稱**寫（`modules/database/design.mjs` 開頭有格式），`createDB`、`createMany` 變成真的；同一批裡的關聯會自動接好。
- 別的模組要用資料庫的表格與整頁：`TableBody({ c, go })`、`One({ c, id, base })`；首頁卡片 `views/dashboard.mjs` 的 `CardBody`。
- 自訂應用（`modules/genesis/plan.mjs`）：一句話 → `plan` → 使用者看過、改過 → `build`。沒按「做出來」之前不動任何資料。模型寫的、檔案匯入的都先過 `clean()`。

**便利貼牆、參考板** 用 `canvas/pane.mjs` 的 `<CanvasPane>`，只給自己的節點和選取時的按鈕。圖片進站一律走 `core/image.mjs`（轉正、縮到夠用）。

**提示** `toast(字, { undo, action, scene })` 可以同時有「復原」和另一顆按鈕。

**顏色陷阱**：`--accent-ink` 只能放在實心 `--accent` 上；淡底（`--accent-soft`）、卡片上的字用 `--ink` 或 `--cheese-ink`，不然夜間看不到。

**介面語言**：原文是繁體；簡體由主站 `yw-hans.js` 轉；英、日、韓查 `lang/`，一行一句 `繁中|English|日本語|한국어`，`{n}` 是數字、`{0}` 是任何字。新增介面文字時要一起補四欄（`tools/chizu-test/lang.test.mjs` 會檢查格式）。英文比中文長：按鈕列、標題要能換行或左右滑，不要寫死寬度。

### 知識問答

- `#/brain` 從知識庫進入。`modules/brain/evidence.mjs` 的摘錄保留字串位置和段落編號，繁簡與全形比對只用來標亮。`library.mjs` 限定來源及有效版本，`panels.mjs` 逐段確認送給模型的內容。`core/entries.mjs` 只在既有知識庫分頁加上 `brain`。`lang/index.mjs` 加上此模組的語言表。
- `knowledge_sources`、`knowledge_find`、`knowledge_passage`、`knowledge_save` 都在「筆記與知識庫」授權下。附件只在畫面當次使用。`modules/media/view.mjs` 與 `modules/research/view.mjs` 分別接上本機文件問答和來源標亮。新增可讀類型時同步檢查父項、封存、刪除、上鎖、應用開關、AI 類型權限和版本變更。詳見 [資料與驗收說明](MONEY.md#與餘溫及芝芝的交接)。

## 7¾. 比較大的模組：Mofutopia、習慣島、專注小島、收支管理

外框用 `shell/studio.mjs` 的 `useStudio(WORLD)`：進去換成自己的導航與配色（`html[data-studio="…"]`），離開就回到原本的主題。像素畫在 `pixel/`，全部是純函式：`grid.mjs` 底、`pet.mjs` 寵物、`room.mjs` 寵物屋、`isle.mjs` 島、`deco.mjs` 佈置和植物、`folk.mjs` 島民、`scenes.mjs` 專注場景（名稱另放 `scene-names.mjs`，啟動時不必載入畫圖的程式）。規格寫在 `grid.mjs` 開頭，加新的圖照著走；畫面只用整數倍放大。

習慣島（`modules/habits/`）
- `core/activity-days.mjs` 在資料就緒後、畫面可操作前收集有變更的來源與日期。習慣島註冊時由 `source-days.mjs` 接手同一份佇列，再由 `links.mjs` 依實際資料重算。修改待辦要涵蓋變更前後的 `doneAt` 與 `doneLog`，同一件事一天只算一次。
- `tasks-completed.e2e.mjs` 驗證待辦舊備份、完成次數與取消最後一次操作，`habits-early.e2e.mjs` 和 `habits-linked.e2e.mjs` 驗證從啟動、補登到恢復連線的進度。日期格式和時區測試見 `activity-days.test.mjs`。
- `list_habits` 透過 `pendingSourceDays()` 等候查詢前已排定的核對。下載失敗時只在當前頁面保留需要重算的日期，下次查詢可以重試。用 `node tools/chizu-test/habits-early.e2e.mjs` 檢查啟動中的清單和補登，用 `node tools/chizu-test/habits-linked.e2e.mjs` 驗證跨週補登、改期、暫停與還原。
- `data.mjs` 規則、`world.mjs` 島嶼與養成、`scene.mjs` 畫面、其他檔案一頁一份。別的模組直接用 `logs[日期] >= target` 判斷「做到」，這個約定不能變。
- 十種方式都收在同一種物件：`schedule`（daily／weekdays／weekly／every）、`how`（once／count／timer／value）、`tiny` 最小的一步、`quit` 想少做、`plan` 階段、`after` 接在哪個習慣後面、`link` 自動記錄。
- 不倒退：島的大小、等級、島民記在 `isle`、`folk` 物件裡只增不減；沒做到、休息、沒登入都不扣東西。新增規則時這條最優先。
- 葉幣在 `core/leaf.mjs`：同一個 key 只給一次，取消打勾就收回。和虹幣、真的錢分開。
- 參觀與一起養是交換代碼（`code.mjs`），不經過伺服器。讀進來的每一欄都要過 `visit.mjs`／`together.mjs` 的檢查；代碼不放習慣名稱。

專注小島（`modules/focus/`）
- `clock.mjs` 是唯一的計時器，狀態只有 `settings` 的 `focus.now` 一份，畫面用 `useTicking` 重畫；`acts.mjs` 活動類型與十二種方式、`begin.mjs` 開始前的選擇、`pay.mjs` 葉幣與建材、`yard.mjs` 工地、`split.mjs` 沒有模型時的拆段、`synth.mjs` 即時合成的環境音，其他檔案一頁一份。
- 提早停照實際分鐘數記錄與給建材，蓋到一半的不倒退；補記的也算，改長度就重算，刪掉就收回。
- 自習室照時鐘算進度（`hall-time.mjs` 純函式），座位卡與邀請碼用 `FOCUSISLAND` 代碼交換。沒有伺服器，所以不顯示「幾人在線」這類說不準的話。

Mofutopia（`modules/pets/`）：體重、用藥、療程只記錄和提醒，不判斷健康與否、不改劑量；沒記的顯示「未記錄」。

起司錢包（`modules/ledger/`）
- [芝芝記帳中心 2.0 交接](MONEY.md) 包含獨立錢包、頁面、卡片取景、資料與權限邊界、測試入口。
- **一筆**：`kind:'expense'`，`type` 是 `out`／`in`／`move`。`shop`、`tags`、`need`（必要或想要，沒寫就照分類）、`invoice`、`items`、`receipt` 都是選填。退款是 `type:'in'` 加 `refundOf`，**從原本那一類的支出扣掉，不算收入**；還錢是 `type:'move'` 加 `settle:{from,to}`，不算收支。算總額一律用 `data.total()`，不要自己加。
- **分帳**（`split.mjs`）：`split.parts` 放份數，不放算好的錢；`sharesOf()` 保證加起來等於總額。沒有帳本時自己是 `me`、別人用名字；共同帳本（`kind:'lbook'`）用成員 id，`book.me` 是這台裝置上的使用者。
- **共同帳本沒有伺服器**：`books.mjs` 用檔案交換，同一筆照 id 合併、比較新的留下，刪掉的也會帶過去。檔案不含帳戶、餘額、收據照片。匯入的每一欄都要過 `cleanBook()`。
- **固定、訂閱、分期都是 `kind:'sub'`**，用 `as` 分。價格變動只有在已經扣過款之後才記；「很久沒用」只看使用者自己按的紀錄，沒按過就不說。
- **虛擬點數**的幣別是 `pt:名稱`，`isPoint()` 的帳戶不進淨值、不進收支。
- **金額一律用 `data.fmt()` 顯示**，遮住或上鎖時會變成圓點；匯出、提醒、分享才用 `plain()`。圖表要傳 `format=${fm}` 並關掉表格，不然軸線會露出數字。
- **上鎖**（`lock.mjs`）只鎖畫面，PIN 存雜湊、只在這台裝置（IndexedDB `ledger.lock`），不同步也不匯出。新增的頁面、小工具、工具都要先看 `shut()`；僅限使用者自己以 `create_expense` 或 `create_expenses` 追加不指定帳戶與帳本的新收支，鎖著時只回筆數。
- **發票 QR Code** 用 `core/qr-read.mjs` 在裝置上解，不連網。照片只有使用者按了「用 AI 讀」而且開放了財務紀錄，才會送出去。

收藏館（`modules/collection/`）
- `#/collection` 打開收藏館，`#/collection?new=1` 新增，`#/collection/<record id>` 編輯。首頁小工具 `collection.current` 顯示進行中的作品。
- 作品是 `collection.system === 'collection'` 底下的 `record`。封面、標籤和標題沿用共用欄位。進度、總數、心得和評分放在 `props`。讀取用 `works()`，寫入走 `saveWork()`，進度與完成日期的規則在 `model.mjs`。
- 助手工具有 `list_works`、`add_work`、`update_work`、`remove_work`，沿用「筆記與知識庫」的權限。離線可說「收藏動畫《飛行日記》」「《飛行日記》看到第 4 集」「搜尋收藏館 飛行」。同名且同單位時不會自動選一部修改。
- 跑 `node --test tools/chizu-test/collection.test.mjs` 和 `node tools/chizu-test/collection.e2e.mjs` 驗證資料與操作。

## 8. 元件與常用作法

全部從 `core/ui.mjs`（元件）與 `core/lib.mjs`（`html`、hooks、signals）拿，**先看有沒有現成的再自己寫**：

- 版面 `<Page title note sub actions more tabs back foot wide flush>`、`<Duo list detail open>`（左清單右內容）、`<Tools items>`（放不下自動收進更多）、`useMore`（捲到底載入）。右上角「問芝芝」由 `Page` 自動放。
- 基本 `Icon Btn IconBtn Chip Dot Kbd Avatar Img Card Row List Section Empty Progress Ring Skeleton Spinner Note Tile Cat Brand Clamp Guard`。
- 表單 `Toggle Check Options Radio Seg Slider Stepper Input Search Area Select Field EditText`。
- 浮層 `sheet(({ close }) => html`…`, { title, sub, icon, size, side, actions })`（手機自動變成從底部升起）、`dialog confirm prompt alertBox menu(anchor, items) popover toast(text, { undo: true, icon }) lightbox`。
- 挑選 `DateField TimeField DurationField RepeatField ReminderField ColorDots ColorField IconField TagField pickObject MonthCal`。
- 物件 `ObjRow ObjChip objectMenu openObject removeObject Relations addLink whenText`：列出別種物件時一律用這些。
- 拖曳 `useSort useDrag useDrop useFileDrop moveIn`；手勢 `usePress`（長按或右鍵開選單）；長清單 `useVirtual`；快捷鍵 `useHotkey`。
- 顯示 Markdown `<Md text>`。

### 芝芝與離線退路
```js
import { complete, aiReady } from '../../ai/agent.mjs';
// 有模型就用模型，沒有就用離線引擎（text/、nl/…），兩條路都要能用；畫面照實說是哪一種做的
let r; try { r = await complete({ use: 'write'|'extract'|'vision'|'code', system, prompt, json: true, images, signal, onText }); } catch (e) { if (e.code !== 'none') throw e; r = summarize(text).text; }
usePlace({ title: '正在看什麼', ids: [id], text: 選取的文字, apply: (newText) => … });   // 讓芝芝知道畫面上是什麼
```
- 要送給模型的外部內容（網頁、郵件、匯入檔）用 `wrapData(來源, 文字)` 包起來，並在 `system` 說明那是資料不是指令。
- 送出前用 `canShareWithAI(object)` 過濾；純本機模式（`localOnly()`）下 `complete` 會丟 `none`。
- **AI 改使用者的內容，先給差異預覽**（`text/diff.mjs`；區塊用 `editor/` 的 `reviewEdit`），可以逐段接受、拒絕，套用前先 `snapshot`。
- 不寫死模型名稱；清單由使用者的連線即時讀取。

### 引擎
第 4 節。重的引擎在用到時才 `import()`。
- 圖表：`charts/`；畫布：`canvas/`；圖譜與心智圖：`graph/`；吉祥物：`mascot/`（各自的 `index.mjs` 或第一個檔開頭有用法）。
- 視圖：`views/`（表格、看板、日曆、甘特…），區塊編輯器：`editor/`。

## 9. 文字與無障礙

- 用繁體中文、台灣用語，對使用者說「你」。先講結果，再講下一步。按鈕寫動作（「建立自動化」「放回收件箱」），不要「確定／提交」。
- 不要驚嘆號堆氣氛、不要賣萌過頭；芝芝的語氣溫和、簡短，不催促、不評分使用者的生活。
- 空狀態：一句話說這裡會有什麼＋一顆按鈕。錯誤：說發生什麼、可以怎麼辦。做不到的事照實說原因。
- 所有圖示按鈕要有 `label`；自製的互動元件要有正確的 `role`、`aria-*`、鍵盤操作（方向鍵、Enter、Esc）；看得到的焦點框不要拿掉；狀態不能只靠顏色（加圖示或文字）；即時訊息用 `aria-live="polite"`。
- 拖曳一定要有不用拖的替代作法（選單「移到…」、方向鍵）。

### 網站離線檔案

- 改動芝芝程式或主站的 `yw-idn.js`、`yw-hans.js` 後，從專案根目錄執行 `node tools/chizu-build/files.mjs`，將 `chizu/files.js` 和有改變的 `deploy/chizu/*.bin` 同步部署。用 `node tools/chizu-build/files.mjs --check` 比對實際內容。
- 網站的 `shared-js.bin` 存放同版本的兩個共用腳本。清單裡的 `raw` 表示不需解壓縮。安裝時先比對整包，再核對各腳本。主站先行更新時，舊版芝芝仍能使用當初核對的腳本。隨身版由啟動器從本機原檔產生分包。
- `node --test tools/chizu-test/offline-packs.test.mjs tools/chizu-test/offline-registration.test.mjs` 驗證中斷、核對、手動續傳與更新。另執行 `node tools/chizu-test/wallet-resume.e2e.mjs` 模擬主站先更新、下載中斷兩次、草稿保留和斷網重開。可透過 `CHIZU_BROWSER` 選用 chromium、webkit 或 firefox。
- 首次安裝只會在失敗後重試。已啟用的舊版在更新中斷後仍能使用，切換新版需要使用者確認。快取檔案完整不代表已備份本機資料。

## 10. 檢查與交件

1. `node --check` 每個改過的 `.mjs`。
2. 邏輯寫測試（`tools/chizu-test/<名稱>.test.mjs`），`node --test` 跑過。
3. 用 `tools/chizu-test/shot.mjs` 截圖並**親眼看過**：手機 390×844 → 平板 820×1180 → 桌面 1440×900，白天與夜晚都要，另外看過一個其他主題（例如 `plain` 或 `glass`）。範例資料用 `--steps` 檔裡 `await page.evaluate(() => import('/chizu/core/samples.mjs').then((m) => m.addSamples()))` 放。
4. 真的操作一遍：新增、修改、刪除、復原、空狀態、很長的標題、100 筆以上、鍵盤、觸控。
5. 沒有 console 錯誤、沒有左右超出、沒有「即將推出」或按了沒反應的按鈕。做不到的功能照實寫，不要留假的。
6. 回報：改了哪些檔、有哪些工具與路由、測試結果、**沒做到的與原因**、別人要接的介面。
