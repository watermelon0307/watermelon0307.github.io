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
- **註解寫在自己的一行（程式的上一行）**。這裡一行很長，在一行中間插 `//`，同一行後面的程式就全部變成註解：語法沒錯、頁面也打得開，只是那一段不會跑了。`no-swallowed-code.test.mjs` 會抓（也抓 `/*` 沒關、`return` 之後還寫著不會跑的程式）。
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
`description calendarId startAt endAt timezone allDay category(study|work|life|create|fun|other) priority(low|normal|high|critical) status(scheduled|started|done|cancelled) flexibility(fixed|flexible|tentative) busy(busy|free|tentative) recurrence exceptionDates location url participants:[{name,email?,role?,reply?}] reminders:[{offsetMinutes,channel}] followUp:{enabled,intervalMinutes,maxAttempts} checklist:[{title,completed}] attachments constraints:{from,to,notBefore,notAfter,avoidWeekdays:[1–7]}（可以挪動的範圍） travelMinutes（從前一件過去要幾分，0 不算，沒寫照設定 cal.road） flows:[{when:start|end|done,id}]（這件自己要跑的自動化） planned:{startAt,endAt}（延後之前原本排的時間）`

重複規則：
```js
{ freq: 'daily'|'weekly'|'monthly'|'yearly'|'lunar-yearly', interval: 1,
  byWeekday: [3], byMonthDay: [15, -1], bySetPos: [2], byMonth: [],   // 每月第二個週三＝monthly + byWeekday[3] + bySetPos[2]；-1＝最後
  lunar: { month: 8, day: 15, leap: false },
  until: '2027-06-30' | null, count: null }
```

### 待辦 `task`
`status(todo|doing|waiting|done|cancelled) priority(low|normal|high|critical) matrix:{urgent,important}（沒設就從期限與重要度推） start（打算哪天做） plannedAt（排進日曆的時間點） due dueTime estimate（分鐘） spentMinutes parentId projectId columnId order checklist:[{title,completed}] reminders repeat(同重複規則) doneLog:[{due,at}] doneAt assignee blockedBy:[id] energy(low|mid|high) firstStep`

### 筆記 `note`
`type(block_document＝普通|markdown|ink|sticky|list|voice|image|video|code|mindmap|sheet|reading|journal|lesson|meeting|creative|canvas|smart) blocks folderId status customProperties excerpt comments:[{ id, b（哪一塊）, quote, text, at, done }]`

- `comments` 是批註（寫作室叫留言，同一種寫法）：寫在段落旁邊的話，**不會**跟著複製、匯出、分享、網站出去；回到舊版本時也不會被蓋掉。合併、拆開、再做一份時跟著自己那一段走（`notes/ops.mjs`）。
- 給別人看的文字用 `blocksToMd(note, { flavor: 'plain' })`（沒有程式記號、沒有內部編號）；要能完整讀回來的檔案才用預設的 `'chizu'`，給 Obsidian 的用 `'obsidian'`。

> 欄位名稱以 `core/kinds.mjs` 為準（那裡有每一種資料的完整欄位與預設值）；引擎讀到舊名稱也認得。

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

> 寫功能頁請直接看 [ENGINES.md](ENGINES.md)：實際的簽名、回傳形狀與最短範例。這一節是當初的約定，有出入時以 ENGINES.md 為準。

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
// diff.mjs     diffWords(a, b) diffLines(a, b) → [{ op:'same'|'add'|'del', text }]   diffBlocks(blocksA, blocksB)
// merge.mjs    merge3(base, a, b) → { result, conflicts:[] }（diff.mjs 不再轉出 merge3：兩個檔互相引用，造物就做不成單一 HTML 檔）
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

採用使用者定的「奶油起司色系 × 輕量毛玻璃 × 專業節點編輯器」。最終方向：**可愛但不幼稚，專業但不複雜**。

### 原則
1. 一眼看懂：一頁一個大標題、一件主要的事；同一層的東西長一樣，不同層用字級與留白分，**不用框中框**。
2. 白卡片（夜間是深灰卡片）＋1px 細線，圓角 16px；平面為主，只有浮起來的東西（選單、面板、拖著走的卡片）才有陰影。
3. 主色（原味是起司黃）只有兩個用途：**選到的**（`--accent-soft` 底＋`--accent-line` 1px 外框）、**一頁最多一顆的主要按鈕**（`.is-primary`）。其他按鈕是細框或純文字。滑過、選到的清單列用中性的 `--fill`、`--fill-2`；側欄選到的那一列用 `--accent-soft`。
4. AI 做的事用紫色標（`--ai*`、`.t-ai`），不要跟主色混在一起。
5. 圖示一律 Lucide 線條，不加底色圓圈；要強調分類時，用小圓點或淡底標籤，不塗滿整塊。
6. 字級只用這幾個：頁標 `--fs-h`（28，桌面 32）／區塊標 `--fs-t` 17／內文 `--fs-b` 15／次要 `--fs-s` 13／輔助 `--fs-x` 12（只給標籤、時間、圖說這類短字）。標題粗細 `--w-t`（600）、清單標題與按鈕 `--w-m`（500）、內文 400。數字用等寬數字（`.num` 是 JetBrains Mono；表格裡的一般數字用 `font-variant-numeric: tabular-nums` 就好）。
7. 欄位標籤在欄位上方；輸入框、按鈕圓角 10px、1px 細框；開關、分段這類短控制用 `<Field row>` 讓標籤在左、控制在右。
8. 間距只用 4／8／12／16／24／32。
9. 每個功能的個性來自**內容該有的樣子**（月曆就是格線、看板就是欄、書就是書封牆、流程就是節點與線），不是另外加裝飾。**不同功能不要長得都一樣**：先想「這個東西在真實生活裡長什麼樣、使用者最常做的一件事是什麼」，再決定版面。
10. 動畫：按鈕 120ms、一般 200ms、換頁與展開 240ms，只用在「東西去了哪裡、狀態變了」；尊重減少動態效果（全域已處理 CSS；JS 動畫要自己看 `reduced.value` 或 `document.documentElement.dataset.motion === 'off'`）。
11. 手機先做（390px 寬、單手、拇指搆得到），觸控目標至少 44×44；再放大到平板與桌面，寬的時候要真的用到寬度（左右兩欄、多欄、側邊面板），不是把手機版置中。

### 變數（不寫死色碼；日夜與十二套主題只換變數的值）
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
圓角    --r-s 8　--r-b 10 按鈕、輸入框　--r-m 12 節點、清單、選單　--r-l 16 卡片　--r-xl 20 面板　--r-full 膠囊
陰影    --sh-1 幾乎沒有　--sh-2 可拖的卡片　--sh-3 浮層
字體    --f-ui　--f-title 標題　--f-num 數字　--f-mono 程式碼　--f-hand 手寫（只在手帳）　--f-round 粉圓　--f-serif 閱讀　粗細 --w-t　--w-m
疏密    --row 清單列高　--pad 卡片內距　--gx 頁面左右留白（緊湊模式會變小，所以列高、內距用這些變數，不寫死）
毛玻璃  --blur 浮動列　--blur-pane 面板（使用者可以關掉；不要自己寫 blur()）
動畫    --t-fast --t --t-slow --ease --spring
圖示    --ic 大小　--sw 線條粗細　--icf 填色（class is-fill 填滿）
安全區  --safe-t --safe-b --safe-l --safe-r
```
- 當字色時：`--accent-ink` 只放在整塊主色上；淡黃底（`--accent-soft`）上用 `--ink`；**`--accent-2`、`--accent` 白天不能當字色**（對比不到 2），夜間要黃字才用 `--accent`；錯誤的字用 `--bad`。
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
| `style.css` | 自己的頁面會自動載入；**會被別的頁面打開的畫面檔要自己帶**（下面「樣式跟著畫面走」） |
| 其他 `.mjs` | 自己拆，單檔不超過 900 行 |

新增一個模組：開資料夾、寫 `module.mjs`，再把 id 加進 `modules/index.mjs` 的清單（清單的順序也是工具同分時誰先的順序）。沒有自己的樣式就寫 `noStyle: true`；畫面不叫 `view.mjs` 才需要寫 `load`。

**樣式跟著畫面走**：`style.css` 只有打開那個模組自己的頁面時才會自動載入。小視窗、面板、選單、小工具、別人拿去用的元件，都可能在樣式還沒載入的頁面上出現，所以每個用到自己樣式的畫面檔，import 之後加一行：
```js
loadCSS(new URL('./style.css', import.meta.url).href);   // 從 core/ui/hooks.mjs 來；同一份只會載一次
```
`sheet()`、`dialog()`、`menu()` 會等樣式到了才顯示（最多 0.9 秒）；自己畫浮層的可以先 `await stylesReady()`。漏掉的話 `tools/chizu-test/css-loaded.test.mjs` 會列出是哪個檔、少哪一份。

`module.mjs` 長這樣：

```js
import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'habits', name: '習慣島', en: 'Habits', icon: 'sprout', tint: 'matcha', group: 'core', order: 8, base: import.meta.url,
  desc: '一句話說明', keywords: '搜尋得到的別稱',
  kinds: [ … ],        // 只有自己用的物件種類；共用的在 core/kinds.mjs（第 7 節）
  tools: [ … ],        // 芝芝、自動化、造物、外掛都叫得到（下面）
  commands: [{ id: 'habits.today', title: '記錄今天的習慣', icon: 'sprout', keywords: '', keys: 'alt+h', run: () => go('#/habits') }],
  widgets: [{ id: 'habits.map', title: '習慣地圖', desc: '', icon: 'sprout', sizes: ['s','m','l'], load: () => import('./widgets.mjs').then((m) => m.map) }],   // 元件收到 { size, cfg, setCfg, edit, title }；今日頁已經有的 12 個通用小工具不要重做
  finders: [{ id, title, order, run: async (q, { signal }) => [{ id, icon, title, sub, run }] }],   // 搜尋列的額外來源
  captures: [{ id, title, icon, order, run: async ({ text, done }) => 物件或 null }],               // 快速記錄多一種方式
  settings: [{ id: 'habits', title: '習慣', icon: 'sprout', order: 20, load: () => import('./settings.mjs') }],   // 設定頁的一節
  templates: [{ id, title, desc, icon, kind: 'note', group: '學習', vars: [{ id, label, type: 'text|date|select', default }], make: (vars) => 物件 }],   // 很多份就寫成 () => import('./templates.mjs').then((m) => m.list)，用到才載；全部的模板用 registry 的 templateList() 拿
  slots: { status: { load: () => import('./status.mjs'), view: 'default', order: 5 } },   // nav 側欄、status 頂端狀態、dock 底部、overlay 最上層；'object.menu': { item: (o) => ({ label, icon, run }) } 在每個東西的「更多」裡加一項
  samples({ create, day, at, ids }) { create('habit', { title: '喝水', … }); },            // 第一次打開時的範例，會標 sample:true，可以一次清掉
  onBoot() { addReminders('habits', async ({ from, to }) => [ … ]); },
  badge: () => 數字或 null,
  alias: ['舊的 id']
});
```

### 開機要輕
每個模組的 `module.mjs` 開機都會載入，所以裡面只留開機就要用的：種類（`kinds`）、名稱、圖示、路由、小工具與設定的登記、提醒。其他的用到才載：
- `tools`、`finders`、`commands` 內容多時搬到同資料夾的 `late.mjs`，`module.mjs` 寫 `tools: () => import('./late.mjs').then((m) => m.tools)`：第一個畫面出來之後才一起載入（`captures` 不行，開機就要）。要找工具的地方先 `await moreReady()`（`runTool`、`plan()`、搜尋列、芝芝都已經會等；`html[data-ready]` 也是等它到齊才出現）。測試直接 import `module.mjs` 時也要先 `await moreReady()`，再從 `tools.get('名稱')` 拿，不要讀 `module.tools`。
- **`onBoot` 裡不要呼叫 `moreReady()`**，它會提早把所有清單拉進來。開機後做就好的事掛在 `settled` 後面：`settled.then(() => import('./sync.mjs'))`。要聽資料變動的，用 `store.on('change', listenLater(() => import('./sync.mjs').then((m) => m.onChange)))`：程式還沒載入時先記著，載好再補給它。
- `slots` 可以等時機到了才載入：`load: () => 某個 promise.then(() => import('./pill.mjs'))`（例如第一次選取文字、鎖定畫面真的要出現）。
- 提供編輯器區塊的模組寫 `blocks: () => import('./block.mjs')`：打開編輯器或看到這種區塊時才載入。
- `samples` 寫 `{ load: () => import('./samples.mjs').then((m) => m.samples) }`，`templates` 寫 `() => import(…)`。所有開著的模組的模板用 `await templateList()` 拿。
- `module.mjs` 和它直接 import 的檔案不能帶到句子引擎、公式、圖表、編輯器、流程模型；`boot-light.test.mjs` 會列出是誰帶進來的。

### 工具（最重要：每個主要動作都要有）
「所有功能都能透過芝芝 AI 操作」是這個產品的核心，所以**畫面上做得到的主要動作，都要有對應的工具**；畫面自己也優先呼叫同一份邏輯。
```js
{ name: 'log_habit',                          // 小寫加底線，全站唯一；規格裡點名的名稱照規格（create_event、append_block…）
  title: '記錄習慣', desc: '說清楚做什麼、什麼時候用、參數怎麼填（這是給模型看的）',
  perm: 'read'|'create'|'update'|'delete'|'share'|'external',   // 照實標；讀取與新增預設直接做，其餘會先問使用者
  params: { type: 'object', required: ['name'], properties: { name: { type: 'string', description: '…' } } },
  brief: (args) => '一行說明要做什麼',        // 確認卡上的標題
  preview: async (args) => '會變成什麼樣子',  // 修改、刪除一定要有：文字、[{ title, field?, before, after, note? }]，或 { text, changes: [同前], items: [物件 id] }
  bulk: (args) => 筆數, always: true,         // 寄信、付款、對外發送：就算設成允許也每次都問
  dry: (args) => !args.apply,                 // 可以不寫：這一次只是看看、不會改東西時回 true，照「讀取」的權限走
  match: (text, ctx) => null | { args, score: 0–1, ask: [{ field, text, options }] },   // 沒有模型時的離線規則：這句話是不是在叫這個工具；缺資訊就 ask，不要猜
  run: async (args, ctx) => ({ message: '給使用者看的一句結果', data: 給模型看的資料, ids: ['動到的物件'], open: '#/…' }) }
```
- `run` 裡改資料要包在 `store.tx('說明', fn)`，這樣結果卡上就有「復原」；重要修改先 `snapshot(id, '芝芝修改前')`。改的不是物件（設定、檔案…），或分成好幾步做時，回傳多帶一個 `undo: () => …`，一樣會有「復原」；有帶 `undo` 就只跑它，所以要把整件事都還原（物件的部分用 `store.undoStep(id)`）。
- 想讓收件箱建議「變成我這裡的東西」（收據、名片、食譜、網頁…），在工具上加 `inbox: { label: '收據', icon: 'receipt', verb: '記一筆', match(item, text) }`。`match` 回 `{ score, args, why?, brief? }` 或 `null`：`score` 0–1，超過 0.6 才會被建議，`args` 直接交給 `run`，`why` 是一句「為什麼這樣猜」，`brief` 是套用前給人看的一行字。`item` 是收件（`content url files[] type from`），`text` 是全部文字。猜錯比猜不到更惹人厭，分數不要灌水。
- 一句話要變成待辦或日程，用 `parseSchedule(text, nlContext())` 讀，再用 `core/agenda.mjs` 的 `fromDraft(draft)` 變成 `{ kind, data }`，直接 `store.create(kind, data)`。
- 刪除一律是移到垃圾桶。
- 日期、時間的參數在 `description` 寫 `YYYY-MM-DD`、`HH:mm`（或 `format: 'date'`）：`runTool` 會先擋掉 2027-02-30 這種不存在的日期。自己讀模型或檔案給的日期時，用 `core/time.mjs` 的 `isDate`、`isTime` 檢查，不要只看格式。
- 錯誤用 `throw new Error('白話說明＋下一步')`。
- `match` 只能問 `params.properties` 裡有的欄位（或自己帶 `apply`）。問了不存在的欄位，那一題會被拿掉，並在主控台寫「…的 match 問了不存在的欄位」。兩個工具同名時 `defineTool` 也會在主控台說。
- 已經有物件編號、要寫出它的名稱：`nameOfId(id)`（上鎖、刪掉的會給安全的說法）。要從使用者說的名稱找回東西：`ai/recall.mjs`。
- 外部連線（`external`）的網址、對象要在 `preview` 寫清楚。
- 自己要顯示預覽時用 `<${ToolPreview} value=${preview} />`（沒有預覽就 `<${ToolArgs} tool args />`）；只能放文字的地方用 `core/preview.mjs` 的 `previewWords`。不要自己拆 `before`、`after`。
- `ask` 的每一題可以帶 `type: 'date'|'time'|'number'|'text'|'pick'`（不寫會照參數猜）與 `apply(args, value)`；`field` 可以指到裡面去，例如 `'items.0.amount'`。使用者自己打的回答用 `ai/rules.mjs` 的 `readAnswer(q, 文字)` 讀成工具要的值。
- 參數裡有不該留在操作紀錄的內容（封起來的信、密語）：工具上寫 `hush: ['欄位名']`。
- 使用者自己說「做完了」的小事（打勾、買到了、澆過水了）：工具加 `tick: true`（或 `(args) => boolean`），說得清楚就直接做、附「復原」，不先問。其他修改和刪除一律先給看。`run` 的 `ctx.said` 是 `true` 時，代表這一次是使用者說的那句話直接叫的。
- `rich: ['repeat']`：這幾個參數可以是自己的程式讀出來的物件，不照給模型看的格式檢查。`offline: true`：只給離線規則用，不會列給模型。
- 要接手別的模組已經有的同名工具，寫 `over: '那個模組的 id'`，不然主控台會說撞名。
- 同一句話好幾個工具都搶時，分數高的贏；同分照 `modules/index.mjs` 的順序，收件箱永遠讓給別人。`ai/aim.mjs` 的 `aimOf` 先判斷這句話是要改、要找、要問、要記下來，還是已經做過的事；`create_task`、`create_event` 這種什麼都收的，只在它沒有意見時才會出場。

### 一句話怎麼走到工具（沒有模型時）
1. `ai/aim.mjs` 的 `aimOf(句子)` 先看用意：`change` 改、`drop` 刪、`do` 要芝芝對手上的東西動手（「把這兩份 PDF 合併」「做一份畢業專題的簡報」「這兩天先不要提醒我」）、`find` 找、`ask` 問、`write` 要寫字（要有模型）、`note` 只是記下來、`keep` 要芝芝記住、`auto` 定時自動做、`did` 已經做過的事、`feel` 在說心情、身體或天氣（不會變成待辦，問要不要記下來）。看不出來是 `null`。
2. 有用意時，`create_task`、`create_event` 這種什麼都收的工具不出場，其他工具低於 0.6 分的猜測也不算。所以**別的工具不接，畫面就會照實說做不到，不會多出一件怪待辦**。
3. 每個工具的 `match(text, ctx)` 打分數，最高的贏；同分照模組順序，收件箱讓給別人。`text` 已經換成繁體，`args` 會自動換回使用者打的字。`ctx.last` 是剛剛做出來的東西的編號（新的在前），「改成十點」「地點改在圖書館」說的就是它。
4. 都沒有人接時，`ai/feature.mjs` 看這句話是不是某個功能的名字（工具的 `title`、指令的 `title` 與 `keywords`）：「合併 PDF」「打開聚光燈」會直接打開；整句就只是一個功能的名字（「記帳」「AI 中心」）也是打開它，別名寫在 `modules/index.mjs` 的 `ALSO`。還是不像，就列出最像的三個讓人點。問題要有模型才答得出來時，照實說並給「接上 AI 模型」，不會變成待辦。**所以指令和工具的標題要取成人會說的話。**

分數怎麼給：0.92 以上會直接執行（接了模型也不再問它），只給一看就確定的句子；0.75～0.9 很像；0.6～0.75 可能是；更低不要回。句型寫緊一點，寧可不接：
- 句子**開頭和結尾都要對**，不要只看有沒有出現某個字（「專注」「喝水」「應用」都誤傷過別人）。先想三句「有這個字、但不是要做這件事」的話，寫進測試。
- 問句（多少、什麼、嗎）不是要改東西；「還沒」「要繳」「到期」不是已經發生。
- 名稱要乾淨：把句子裡的動詞、日期、數量、「放進冰箱」這種話拿掉再當名稱。
- 數字中文、阿拉伯都要認：`nl/number.mjs` 的 `N`、`num`、`QTY`。日期用 `parseWhen`，不要自己拆年月日。

每一組句子寫在 `tools/chizu-test/say/<名稱>.mjs`（一行一句：句子、該選到的工具、參數裡至少要有什麼），`node --test tools/chizu-test/say.test.mjs` 會全部問一遍，連參數格式一起檢查。想先看結果：`node tools/chizu-test/say-kit.mjs '句子一' '句子二'`（會開瀏覽器，要排隊）。不開瀏覽器先試：`node tools/chizu-test/say-kit.mjs --node '句子'`（約 2 秒；專注計時、試算表這些工具的規則和外殼的指令在 Node 不準，問完會列出來，以 `say.test.mjs` 為準）。

### 規矩
- **不要碰**：`core/ shell/ ai/ css/` 與別人的模組資料夾。真的有錯或缺一個小東西，改最小的一處，並在回報裡寫清楚改了什麼、為什麼；不要改既有函式的行為。
- **不要用 git**（不 add、不 commit、不 checkout、不 stash），不要動 repo 裡 `chizu/`、`tools/chizu-*` 以外的檔案。
- 換頁一律用 `usePane().go('#/…')`，元件外用 `core/router.mjs` 的 `go`，退一頁用 `goBack`；連結直接寫 `<a href="#/…">` 就好。**不要自己寫 `location.hash = …`、`history.pushState`**：芝芝也會在《餘溫》的視窗裡打開，那裡的瀏覽紀錄歸外殼管，直接改會讓返回鍵跑到錯的地方。要開在旁邊用 `openSplit(網址, 'right'｜'bottom'…)`（手機會直接打開）；想知道某一頁是不是正在畫面上、不管在哪一格，用 `onScreen('#/focus')`，不要只看 `route`、`split`。怎麼排的計算在 `core/tiles.mjs`。
- 浮層用 `sheet`／`dialog`／`menu`，返回鍵才會先關浮層；自己畫的全畫面層，用 `slots.overlay` 或頁面內的狀態，並用 `<Page back>` 給出口。
- 頁面最底下固定的東西要留 `var(--safe-b)`（手機的橫條、餘溫的 Home 條）。
- 起司日曆、起司健康會單獨變成 App（`chizu/app/*.html`，`html[data-solo]`，沒有側欄與底部列），這兩個模組的首頁要能獨立成立。改了 `chizu/index.html` 之後跑 `node tools/chizu-build/solo.mjs`。

## 7. 共用資料

`core/kinds.mjs` 是總表，先看它再決定要不要新增種類：`task event calendar note folder project goal habit session inbox space collection record sticky person place media deck card journal health expense`。同一件事在全站只有一份：在筆記勾掉的待辦、看板上拖的卡片、日曆上的時間塊，都是同一個 `task`／`event` 物件。

- **資料型的功能**（收藏、衣櫃、冰箱、植物、訂閱、保固、OC 角色、願望清單…）用 `collection`＋`record`：`collection.system = '<模組id>'`、`home: '#/<模組id>'`，欄位定義照 `views/`，這樣自動擁有篩選、排序、多種視圖、匯出、芝芝操作，也能被別的功能引用；模組自己畫「這種東西該有的樣子」。
- **健康、證件、密碼**：`private: true` 或 `secret`，AI、搜尋摘要、匯出預設都不碰。
- 讀：元件裡直接 `store.get(id)`、`store.all('task')`、`store.linked(id, 'note')`，資料變了會自己更新。不要自己快取一份。上鎖空間裡的東西 `all()` 不會給；不顯示內容、但一定要算進去的（忙不忙、改連結）用 `store.all('event', { veiled: true })`。
- 寫：`store.create(kind, data, { label })`、`store.update(id, patch 或 (草稿) => {…}, { label, merge })`、`store.remove(ids, { label })`；連續輸入用 `merge: '同一個字串'` 併成一步復原。物件不可變，拿到的不要直接改。
- 檔案：`blobs.put(file, { name })` → blob id，畫面用 `<Img id>` 或 `useBlobUrl(id)`。
- 日程、待辦、空檔、工時的計算一律走 `core/agenda.mjs`（`occurrences`、`taskBlocks`、`tasksOn`、`setTaskDone`、`editEvent`、`gapsOn`、`sessionsOn`…），數字才會和今日、日曆一致。
- 顏色的計算（取色、混色、配色、對比、從圖片抓色、顏色叫什麼名字）在 `core/color.mjs`。
- 設定：`settings.get('模組.鍵', 預設)`（元件裡會自動更新）、`settings.peek`、`settings.set`。金鑰、密碼、Token 只用 `secrets`。
- 提醒：`addReminders(id, async ({ from, to }) => [{ key, at, title, body, icon, open, actions }])`，`key` 要固定；同一件事不要一直催。

## 8. 元件與常用作法

全部從 `core/ui.mjs`（元件）與 `core/lib.mjs`（`html`、hooks、signals）拿，**先看有沒有現成的再自己寫**：

- 版面 `<Page title note sub actions more tabs back foot wide flush>`、`<Duo list detail open solo>`（左清單右內容；窄的時候清單最少 268px，標題四個字以內；`solo`＝寬的時候也先把清單收起來，右邊的內容與狀態都留著）、`<Tools items>`（放不下自動收進更多）、`useMore`（捲到底載入）。右上角「問芝芝」由 `Page` 自動放。分割畫面（左右、上下、最多三格）時，每一格右上角都有把手和關閉：`Page` 會自己讓開，自己畫的頂列右邊要寫成 `calc(原本的留白 + var(--pane-end, 0px))`。一格可能只有 300px 高：要跟畫面一樣高的東西寫 `var(--pane-h, 100dvh)`（沒分割時就是整個視窗），程式裡用 `usePane().height || innerHeight`，不要直接用 `100vh`、`innerHeight`。
- 基本 `Icon Btn IconBtn Chip Dot Kbd Avatar Img Card Row List Section Empty Progress Ring Skeleton Spinner Note Tile Cat Brand Clamp Guard`。
- 表單 `Toggle Check Options Radio Seg Slider Stepper Input Search Area Select Field EditText`。
- 浮層 `sheet(({ close }) => html`…`, { title, sub, icon, size, side, actions })`（手機自動變成從底部升起）、`dialog confirm prompt alertBox（標題, 說明 或一個物件） menu(anchor, items) popover toast(text, { undo: true, icon }) lightbox`。
- 挑選 `DateField TimeField DurationField RepeatField ReminderField ColorDots ColorField IconField TagField pickObject MonthCal`。
- 物件 `ObjRow ObjChip objectMenu openObject removeObject Relations addLink whenText`：列出別種物件時一律用這些。
- 照片 `modules/countdown/photo.mjs` 的 `pickPhotos({ at: 按的那顆按鈕, multiple, max })` → 檔案編號：相冊裡有照片時會先問要從相冊還是裝置拿。
- 拖曳 `useSort useDrag useDrop useFileDrop moveIn`；手勢 `usePress`（長按或右鍵開選單）；長清單 `useVirtual`；快捷鍵 `useHotkey`。
- 顯示 Markdown `<Md text>`。
- 換頁會收起打開的浮層；使用者在裡面打過字的不收，免得白打。要一直留著的加 `sticky: true`。
- 輸入框要能用說的：`const talk = useTalk({ value, set, who: '模組 id' })`，按鈕用 `talk.can`、`talk.on`、`talk.toggle`；**送出前 `const text = await talk.done()`**，最後一句才不會漏掉、也不會在清空後又跑回輸入框。離開畫面會自己關麥克風。
- 右上角的狀態（錄音中、計時中、朗讀中）放 `slots.status`：有分頁列時收進分頁列，沒有就自己佔一列，不會蓋到內容。
- 容易踩到的：htm 裡 `draggable="false"` 是有值的字串，會變成可以拖，要寫 `draggable=${false}`；`style` 裡的數字不會自動補 px，寫 `n + 'px'`；`Btn` 會把文字包進 `<span>`，樣式寫 `> span`；模組的 `style.css` 離開頁面後還留著，類別名稱一定要有自己的前綴（`tools/chizu-test/css-names.test.mjs` 會抓撞名；@keyframes 的名稱也一樣）。
- `Options`（一格一格選）每一項可以給 `icon`，也可以給 `node` 放自己畫的預覽。
- 換外觀 `await setLook({...})`、`pickTheme(id)`，現在這一套是 `themeNow.value`（`core/theme.mjs`）；提示音 `play('done')`（`core/sound.mjs`，使用者沒開就不會響）。
- 有自己一整套頁面的大功能（像 Flow）用 `useStudio(def)`（`shell/studio.mjs`）把側欄與底部列換成自己的，並保留「回到芝芝」。

### 搜尋與名稱
- 找使用者的東西用 `core/search.mjs`：`find(一句話, { kinds, limit, filter, forAI })` 看得懂時間、種類、顏色、人（回傳 `{ best, near, sense }`）；`search()` 只比字；`quickFind()` 馬上有、只看標題。背景才算得出來的內容（逐字稿、圖片裡的字）存好後呼叫 `touchSearch([id])`。要讓人看到搜尋結果就 `openPalette(文字)`，要問筆記就連到 `#/brain/ask?q=…`。
- 比對文字一律用 `core/find.mjs`：`has(文字或 [文字…], 要找的字)`；比兩個名字是不是同一個用 `same(a, b)`，不要自己 `toLowerCase()`。全形、大小寫、簡體都對得上（打簡體找得到繁體）；清單用 `useMemo` 時把 `foldReady.value` 放進依賴。
- 要把句子交給規則引擎前先 `const u = await understood(原句)`（`ai/hant.mjs`），用 `u.text` 判斷，存起來的字用 `u.back(結果)` 換回使用者原本打的。
- 刪檔案之前先問 `modules/trash/used.mjs` 的 `filesInUse(除了誰)`，還有人在用的不能刪；`localStorage` 的鍵用 `myKeys()`，不要自己列（會列到別的帳號）。
- 壞掉的資料（標題不是文字、少了欄位）由 `core/mend.mjs` 在記憶體裡補成說得通的值，不改存著的那一份；一筆壞資料不能讓整頁打不開（`broken-data.test.mjs`）。

### 芝芝與離線退路
```js
import { complete, aiReady } from '../../ai/agent.mjs';
// 有模型就用模型，沒有就用離線引擎（text/、nl/…），兩條路都要能用；畫面照實說是哪一種做的
let r; try { r = await complete({ use: 'write'|'extract'|'vision'|'code', system, prompt, json: true, images, signal, onText }); } catch (e) { if (e.code !== 'none') throw e; r = summarize(text).text; }
usePlace({ title: '正在看什麼', ids: [id], text: 字串或 () => 字串, kinds: ['habit'], apply: (newText) => … });   // 讓芝芝知道畫面上是什麼
```
- `usePlace` 的 `kinds` 寫這一頁的文字是從哪幾種資料來的。別的地方要用畫面上的文字一律走 `placeText()`；要交給模型就 `placeText(undefined, { forAI: true })`：只要有一樣不能給芝芝看，就整段不給。不要直接讀 `at.text`。
- 要送給模型的外部內容（網頁、郵件、匯入檔）用 `wrapData(來源, 文字)` 包起來，並在 `system` 說明那是資料不是指令。
- 送出前用 `canShareWithAI(object)` 過濾；純本機模式（`localOnly()`）下 `complete` 會丟 `none`。
- **AI 改使用者的內容，先給差異預覽**（`text/diff.mjs`；區塊用 `editor/` 的 `reviewEdit`），可以逐段接受、拒絕，套用前先 `snapshot`。
- 不寫死模型名稱；清單由使用者的連線即時讀取。

### 把一樣東西做成另一樣
筆記變簡報、分鏡、時光膠囊；參考板、日程變筆記；都照同一套規矩，新的也一樣：
- 原本的留著，兩邊用 `store.link(新的, 原本的, '來自')` 連起來；附件用同一個檔案編號，不另外存一份。
- 有自己的一個小檔負責轉換（`story/note-in.mjs`、`board/to-note.mjs`、`calendar/to-note.mjs`、`notes/files.mjs` 的 `pdfBlocks`），畫面和工具都呼叫它。
- 同一份來源已經做過，就打開做過的那一份，不要再多一份。
- 入口放在「更多」的「拿去做成」子選單。唯一會動到原本的是把筆記封進時光膠囊：原本的進垃圾桶，看得到、可以復原。

### 讀圖片和手寫
- 圖片：`import { readText } from '../../ocr/index.mjs'`，`await readText(圖, { mode: 'auto' })` 在這台裝置上讀，回 `{ text, lines, by }`；一格一格的字用 `ocr/boxes.mjs` 的 `boxesOf(lines)`，條碼用 `ocr/codes.mjs`。讀不了會丟 `e.code`：`offline`（語言檔還沒下載）、`unsupported`、`none`。
- 手寫：`modules/ink/read.mjs` 的 `readText(筆畫)`。裝置會認就在裝置上認；要靠模型時丟 `e.code === 'ask'`。
- **圖不可以自己送出去**：畫面要有一顆寫明白的按鈕（「請芝芝看圖」），按了才用 `mode: 'ai'`／`send: true`。使用者在設定打開「讀不清楚時請模型看」（`ocr.ai`）就算答應過。

### 連到外面之前
- 第一次用到外部服務之前先問，並在按鈕旁邊寫清楚「會把什麼送到哪裡」。照天氣的作法：設定值 `undefined`＝還沒問過，`<WeatherAsk/>` 問，隱私頁有開關可以收回。
- 使用者沒有按、沒有打開過的東西，打開頁面時不可以自己連出去。

### 引擎
第 4 節。重的引擎在用到時才 `import()`。
- 圖表：`charts/`；畫布：`canvas/`；圖譜與心智圖：`graph/`；吉祥物：`mascot/`（各自的 `index.mjs` 或第一個檔開頭有用法）。
- 視圖：`views/`（表格、看板、日曆、甘特…，約定見 `views/VIEWS.md`），區塊編輯器：`editor/`（約定見 `editor/EDITOR.md`），自動化：`flow/`（約定見 `flow/FLOW.md`）。

## 9. 文字與無障礙

- **繁體／簡體**：程式裡只寫繁體。使用者在「外觀 → 文字」選簡體時，畫面上的字由 `core/lang.mjs` 即時轉換，存起來的內容、輸入框、`contenteditable` 都不動。所以不要從畫面讀字回來存（`el.textContent` 可能已經是簡體），要讀就讀資料；真的不能換的字（原文對照、語言名稱、驗證碼）加 `data-no-hans`。
- 用繁體中文、台灣用語，對使用者說「你」。先講結果，再講下一步。按鈕寫動作（「建立自動化」「放回收件箱」），不要「確定／提交」。
- 不要驚嘆號堆氣氛、不要賣萌過頭；芝芝的語氣溫和、簡短，不催促、不評分使用者的生活。
- 空狀態：一句話說這裡會有什麼＋一顆按鈕。錯誤：說發生什麼、可以怎麼辦。做不到的事照實說原因。
- 所有圖示按鈕要有 `label`；自製的互動元件要有正確的 `role`、`aria-*`、鍵盤操作（方向鍵、Enter、Esc）；看得到的焦點框不要拿掉；狀態不能只靠顏色（加圖示或文字）；即時訊息用 `aria-live="polite"`。
- 拖曳一定要有不用拖的替代作法（選單「移到…」、方向鍵）。

## 10. 檢查與交件

1. `node --check` 每個改過的 `.mjs`。
2. 邏輯寫測試（`tools/chizu-test/<名稱>.test.mjs`），`node --test` 跑過。一次跑很多個用 `node tools/chizu-test/run.mjs 名稱的一部分 [--jobs 3] [--shard 1/4]`：量速度的會留到最後單獨跑，沒過的會再試一次並標出來。別人正在改的模組會讓主控台冒出錯誤：開發時可以設 `CHIZU_BUSY='正規式'` 忽略符合的那幾條，正式檢查不能用。
3. 用 `tools/chizu-test/shot.mjs` 截圖並**親眼看過**：手機 390×844 → 平板 820×1180 → 桌面 1440×900，白天與夜晚都要，另外看過一個其他主題（例如 `plain` 或 `glass`）。範例資料用 `--steps` 檔裡 `await page.evaluate(() => import('/chizu/core/samples.mjs').then((m) => m.addSamples()))` 放。
4. 真的操作一遍：新增、修改、刪除、復原、空狀態、很長的標題、100 筆以上、鍵盤、觸控。
5. 沒有 console 錯誤、沒有左右超出、沒有「即將推出」或按了沒反應的按鈕。做不到的功能照實寫，不要留假的。
6. 發布前依序跑：`node tools/chizu-icons/build.mjs <node_modules>`（用了新圖示才要）→ `node tools/chizu-build/preload.mjs`（開機要用的檔案一次先下載，手機網路快一半）→ `solo.mjs` → `files.mjs`（離線清單）。每一支都能加 `--check` 只檢查有沒有過期。
7. 回報：改了哪些檔、有哪些工具與路由、測試結果、**沒做到的與原因**、別人要接的介面。
