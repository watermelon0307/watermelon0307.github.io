# 引擎速查

簽名與回傳都實際呼叫過；更細的選項寫在各資料夾第一個檔案的開頭。路徑以 `modules/<id>/` 為準（`../../`）。
- 重的用到再 `await import()`：`fmt/docx`、`fmt/epub`、`calc/xlsx`、`canvas`、`graph`。
- `nl cal calc text fmt` 是純函式，不改傳進去的物件；`now` 用 `core/time.mjs` 的 `nowISO()`（帶時差），不要用 `toISOString()`。
- 錯誤的 `message` 都是白話中文，可以直接給使用者看。

## nl 自然語言
```js
import { parseSchedule, parseEdit, parseQuery, parseWhen, applyAnswer, applyEdit, questionsFor } from '../../nl/index.mjs';
const ctx = { now, tz:'Asia/Taipei', prefs:{ defaultDuration:60 } };        // now 必填
parseSchedule('明天下午開會', ctx) → { items:[Draft], questions:[{ item, field, text, options:[{ label, value }] }], rest }
applyAnswer(draft, 'start', '15:00', ctx) → 新草稿   questionsFor(draft, ctx) → 還沒回答的
parseEdit('把日文課改到後天三點', ctx) → { op, scope:'one'|'following'|'all', target:{ query }, changes:{ date, start }, confidence } | null
applyEdit(草稿、日程或待辦, edit, ctx) → 同形狀的新物件（結束、提醒一起重算）
parseQuery('這週哪天有空一小時', ctx) → { type:'free'|'list'|'count'|'next', range:{ from, to }, filters, durationMin? } | null
parseWhen('下週三晚上八點', ctx) → { date, time, end?, range?, recurrence?, fuzzy?, span:[0,7] } | null
```
- `Draft.kind` 是 `event|task|reminder`；待辦的期限在 `due`、`dueTime`，不是 `start`。
- 只說「明天下午」時 `start` 是 `null`，建議在 `fuzzy[0].suggest`：把 `questions` 拿去問，不要自己補時間。

## cal 行事曆
`import { expandAll, freeSlots, toLunar } from '../../cal/index.mjs'`

日程、待辦、空檔先用 `core/agenda.mjs`，下面是它沒包到的。Occurrence（某一次）＝`{ event, date, startAt, endAt, key, allDay, originalDate }`；list 可以混放日程、Occurrence、`taskBlock()`，重複日程要先展開。
```js
// 農曆與節日（1900–2100）
toLunar(date) → { year, month, day, leap, monthName:'冬月', dayName:'十六', ganzhi, zodiac } | null   fromLunar({ year, month, day, leap }) → date | null
lunarText(date) '冬月十六'   solarTerm(date) '冬至' | null   festivals(date) ['春節']   festivalDate(名稱, 年)   nextFestival(名稱, 從哪天)
// 時區
zonedToISO(date, '15:00', tz) → ISO   isoToZoned(iso, tz) → { date, time, offset, weekday }
// 重複
expandAll(events, { from, to, tz }) → Occurrence[]   expand(一筆, 同)   nextOccurrence(event, after)   taskBlock(task, tz)
editSeries(event, originalDate, changes, 'one'|'following'|'all', { tz }) → { update, create|null } | null
removeFromSeries(event, originalDate, scope) → { update|null }（null＝整筆刪掉）
describe(rule) '每週三'   rulePresets(date) → [{ label, rule }]   toRRule / fromRRule
// 排程。共用選項：from 或 now、to days tz workHours protect:[{ label, start, end }] buffer step exclude
conflicts(list, opts) → [{ a, b, minutes, kind:'overlap'|'tight', text }]   conflictsWith(item, list, opts)
freeSlots(list, { durationMin, limit, …共用 }) → [{ date, startAt, endAt, score, reasons:[…] }]
freeGaps(list, 共用) → [{ date, startAt, endAt, minutes }]
capacity(list, { from, to, tasks, now }) → [{ date, busyMinutes, freeMinutes, level:'輕鬆'|'剛好'|'偏滿'|'過載', ratio, text }]
suggest(drafts, list, opts) → 三種排法 [{ id, name, desc, items:[{ draft, startAt, endAt, reasons }], failed, notes }]
backward({ title, deadline, stages:[{ title, days }] }, list, opts) → [{ title, stage, startAt, endAt, warning }]
rearrange(occurrences, { from }) → { moves:[{ id, title, from, to, why }], kept, failed, summary }；套用 store.update(id, movePatch(event, move))
// 提醒、匯入匯出、分享
remindersFor(items, { from, to, tz, quiet }) → [{ key, event, at, offsetMinutes, text }]   due(occurrences, { now, fired, quiet })
parseICS(bytes（才認得 Big5）, { tz }) → { name, events, tasks, warnings }   toICS(items, { name, share }) → 文字
availability(occurrences, { now, tz }) → 可以貼給別人的空檔   shortDay(date) '12/24（四）'   minutesText(90) '1 小時 30 分鐘'
```
- 改重複日程的某一次用 `editSeries` 的結果寫回，不要直接改 `startAt`。安排類只回建議，按了套用才寫。
- 日程一定要存 `timezone`。`protect`（吃飯、睡覺）、`workHours` 從設定傳進來，引擎不會自己套。
- 找衝突、找空檔、每天多滿（`conflicts freeSlots freeGaps capacity`）寫在 `cal/gaps.mjs`，`schedule.mjs` 會再匯出一次。開機就要用的程式直接從 `gaps.mjs` 拿，才不會連自動排程一起載入。

## stock 會用完的東西
`import { stockLeft, runsOut, isLow, restock, openNew, stockText } from '../home/life/stock.mjs'`（寵物用品在用；純計算，Node 也能跑）
```js
// s：{ by:'pack', stock 還沒開幾包, opened 開封日, lasts 一包用幾天, lead 剩幾天提醒 } 或 { by:'count', stock, countedAt, perDay, lead }
stockLeft(s, day) → { have 手邊幾個, open 開著的還能用幾天, days 全部還能用幾天（不知道是 null）, share 0–1 }
runsOut(s) → 大約哪天用完 | null（還沒說開封日）   isLow(s, day)   stockText(s, day) → 給人看的一句
restock(s, n, day)  買了 n 個   openNew(s, day)  開了新的一包   // 都回傳要寫回去的欄位
```

## calc 公式、試算表、換算
```js
import { compile, evaluate, calculate, FUNCTIONS, pathFrom } from '../../calc/formula.mjs';
calculate('{單價} * {數量}', { field:(n) => row[n], now }, { mode:'field' }) → { ok, value, text, error:{ message, pos } | null }   // 不丟例外
calculate('days(event.startAt, now)', { path: pathFrom({ event }), now }, { mode:'expr' })       // 自動化的寫法；mode 還有 'sheet'
const f = compile(src, { mode }); evaluate(f, scope)      // 同一條算很多列時；寫錯丟 FormulaError，f.deps.fields＝用到的欄位
FUNCTIONS → [{ name, group, args, desc, example, result }]
import { evaluateNote, NOTE_HELP } from '../../calc/calcnote.mjs';      // 算式筆記，一行一個
evaluateNote('單價 = 120\n單價 * 3', { now, rates:{ USD:32.1 } }) → [{ line, kind:'value'|'text'|'heading'|'comment'|'blank'|'error', value, display:'360', error, name?, unit? }]
import { Book, fromCSV, toCSV, fromXLSX, toXLSX } from '../../calc/sheet.mjs';
const book = new Book(存檔或 null, { now }), s = book.sheets[0]; s.set('A1','1,200'); s.set('B1','=A1*1.05'); s.display('B1') → '1,260'；s.value、s.get（算式原文）
JSON.stringify(book) 就是存檔。s 還有 setMany format insertRows deleteRows sort setFilter fill merge copy paste replace addCondition setRule stats
await fromXLSX(bytes) / fromCSV(文字或 bytes) → { sheets, warnings }（直接給 new Book）   await toXLSX(book) → Uint8Array   toCSV(s)
import { convert, parseUnit, UNIT_KINDS } from '../../calc/units.mjs';
convert(3, 'km', 'mi') → 1.8641…（不認得丟 UnitError）   parseUnit('3 公里換英里') → { value, from, to, result, text, others } | null
import { describeCron, nextRuns, buildCron } from '../../calc/cron.mjs';
describeCron('0 7 * * 1-5') '每個平日 07:00'   nextRuns(cron, { from:now, tz, count }) → [ISO]   buildCron({ kind:'weekly', days:[1,3], time:'07:30' })
import { csvToJson, jsonToCsv, jsonToYaml, yamlToJson, detectTable, readJson } from '../../calc/data.mjs';
detectTable(貼上的文字) → { rows, header, columns, body } | null   readJson(文字) → { ok, value } | { ok:false, error, line, column }
import { runRegex } from '../../calc/regex.mjs';   await runRegex(樣式, 旗標, 文字) → { ok, matches, error }   // 有逾時保護
```
- 匯率由使用者填，沒有內建。

## text 文字理解（離線）
`import { … } from '../../text/index.mjs'`；只用一種時拿單檔較快（`text/srs.mjs`）。
```js
stats(t) → { chars, words, sentences, paragraphs, readMinutes }   words(t)   sentences(t)
keywords(t, { top }) → [{ word, score }]   suggestTags(t, { existing }) → [{ tag, score, isNew, why }]   suggestTitle(t) → 字串
summarize(t, { mode:'short'|'detail'|'points', max }) → { text, points, sourceSpans, needed, reason }
extractTasks(t, { now }) → [{ title, due?, dueTime?, assignee?, span }]   await extractEvents(t, { now, tz }) → [Draft＋span]   extractFacts(t) → [{ term, definition, span }]
classify(t, [{ id, name, samples }]) → [{ id, score, why }]（≥ 0.5 才建議）   moodWords(t) → [{ word, tone:'good'|'bad'|'mixed', clues }]
const ix = new SearchIndex(); ix.add(id, { title, text, tags, kind, time }); ix.search('tag:工作 after:上週 光合', { limit, now }) → [{ id, score, hits:[{ field, snippet, marks:[[0,2]] }] }]；ix.similar(id, 5)
duplicates([{ id, title, text }]) → [{ ids, score, type:'copy'|'same', why }]
diffWords / diffLines(a, b) → [{ op:'same'|'add'|'del', text }]   diffBlocks(A, B) → [{ op, id, a, b, words }]   summarizeDiff(d).text   merge3(base, a, b) → { result, conflicts }
newCard(now)   review(card, 1–4, now) → 新卡（FSRS）   preview(card, now) → 四個按鈕 [{ grade, name:'記得', label:'10 分鐘', due }]   dueCards(cards, now, limit)
clozeFrom(t, { max })   quizFrom(t, { count, types }) → [{ type:'cloze'|'choice'|'truefalse'|'short', q, options?, answer, explain, span }]
parseReceipt(t, { now }) → { store, date, total, currency, items:[{ name, qty, price }], balanced }   parseCard(t)（名片）   amounts(t)   urls(t)
```
- 全站搜尋的索引在 `core/search.mjs`，不要再建一份。`span`＝原文的 [起, 迄]。
- 內容太少會回空陣列或 `needed:false`：照實說「內容還不夠」。

## fmt 格式轉換
```js
'fmt/blocks.mjs'   newBlock('heading', { level:2, content:'重點' })   toBlocks(外來的 JSON) → 一定能用的區塊   walk   blocksToText(blocks)   outline(blocks) → [{ id, level, text }]   inlineTokens(content)
'fmt/md.mjs'       mdToBlocks(md, { tex:true（AI 的回答） }) → { title, blocks, frontmatter, warnings }   blocksToMd(note, { flavor:'chizu'|'obsidian' })
'fmt/html.mjs'     htmlToBlocks(html, { base }) → 區塊陣列   blocksToHtml(note, { standalone, theme, asset:(blobId) => 網址 })   inlineToHtml(content)   sanitize(html)
'fmt/readable.mjs' extractArticle(html, url) → { title, byline, published, blocks, text, images, links, image }
'fmt/docx.mjs'     docxToBlocks(bytes) → { title, blocks, images, warnings }   blocksToDocx(note, { images }) → Uint8Array   docxAssets(note) → 要先準備哪些圖
'fmt/epub.mjs'     readEpub(bytes) / txtToChapters(bytes, { name }) → { meta, toc:[{ title, depth, chapter }], chapters:[{ id, title, html, text }], images }
'fmt/zip.mjs'      zip({ 'a.md': 文字或 bytes }) → Uint8Array   unzip(bytes) → { 路徑: Uint8Array }
'fmt/obsidian.mjs' vaultToObjects(files) → { notes, folders, attachments, warnings }   objectsToVault(同形狀) → files
'fmt/print.mjs'    await printHTML(blocksToHtml(note, { standalone:true, theme:'light', print:true }), 標題, { paper:'A4' })   // 在按下按鈕的當下呼叫
```
- `note` 可以是 `{ title, blocks }`、筆記物件或區塊陣列；檔案一律 `new Uint8Array(await file.arrayBuffer())`。外來 HTML 先 `sanitize()` 才能放進畫面。

## canvas 無限畫布
```js
import { createSurface, applyPatches, SHAPES, SHORTCUTS } from '../../canvas/surface.mjs';     // style.css 第一行寫 @import '../../canvas/canvas.css';
const s = createSurface(host, { doc, history:true, onSelect:(ids) => …, onOpen:(node) => …,
  onChange:(patches, { label }) => store.update(id, { doc: applyPatches(store.peek(id).doc, patches) }, { label, undo:false }) });      // 復原由畫布自己管
const a = s.add({ type:'sticky', x:0, y:0, w:180, h:180, data:{ text:'買牛奶' } }), b = s.add({ type:'shape', data:{ shape:'round', text:'開始' } });
s.addEdge(a, b, { label:'下一步' }); s.fit(); s.minimap(); s.zoomBar(); s.destroy();            // 離開頁面一定要 destroy
```
- `host` 要有固定高度。`doc = { nodes:[{ id, type, x, y, w, h, rot, style, data, parentId?, groupId? }], edges:[{ id, from:{ node }, to:{ node }, kind:'curve'|'straight'|'elbow', arrow, label, color }], view }`。
- 內建種類 `text sticky shape image ink path frame`；顏色存名稱（`'taro-soft'`），不存色碼。圖片節點給 `loadImage:(node) => Blob 或網址`。
- 改：`s.update(id, { 'data.text':'新' })`；對選取的 `s.style({ fill:'sea-soft' }) remove() duplicate() group() align('left') distribute('x') tidy('grid') order('front') undo() redo()`。
- 工具：`s.setTool('select'|'hand'|'pen'|'eraser'|'lasso'|'connect'|'text'|'shape'|'path', { shape, brush })`；`s.on('tool'|'select'|'view'|'selbox', fn)` 回傳取消函式。
- 自己的節點：`nodeTypes:{ task:{ label, w, h, render(node, el, ctx), draw(node, painter, ctx)（匯出）, ports(node) } }`，`render` 會重複叫，更新 `el` 就好。執行進度 `s.mark({ 節點id:{ color:'matcha' } })`。
- 匯出：`await s.exportPNG({ scale:2, ids:'selection' }) → { blob, warnings }`、`exportSVG() → { text, blob }`。

## graph 圖譜與心智圖
```js
import { GraphView } from '../../graph/view.mjs';      // 兩個元件都填滿外層，外層要有高度；樣式自己載
html`<${GraphView} nodes=${[{ id, title, kind, tags, time }]} edges=${[{ from, to, rel }]} options=${{ colorBy:'auto', layout:'force', focus:id, depth:1 }} onOpen=${(n) => …} onSelect=${(n) => …} handle=${ref} />`
import { MindMap, mindToSvg, outlineToTree, treeToOutline } from '../../graph/mind.mjs';
html`<${MindMap} value=${大綱文字} onChange=${(文字) => 存} options=${{ structure:'both', look:'soft' }} handle=${ref} />`   // 離開前 ref.current.commit()
await mindToSvg(大綱文字, { structure, look }) → SVG 字串
'graph/layout.mjs'     layered([{ id, w, h }], edges, { dir:'LR'|'TB', route:'ortho' }) → { nodes:[{ id, x, y, cx, cy }], edges:[{ from, to, points }], bounds }   layoutTree   grid   circle
'graph/community.mjs'  communities(nodes, edges).of → Map(id → 群號)   centrality   orphans   bridges   shortestPath(nodes, edges, a, b)   await findGaps(nodes, edges)（該連沒連的）
```
- 圖譜 `layout`：`force tree radial layered circle concentric grid`；把手 `fit() focus(id) search(字) showPath(a, b) highlight(ids) toPNG() toSVG()`。嵌在長頁面加 `embed:true`，不要工具列 `tools:false`。
- 心智圖 `structure`：`both right left org up radial fishbone timeline`；`look`：`soft card line bubble hand box`。存的是縮排大綱，`{c=taro i=star fold}` 是樣式。

## charts 圖表
```js
import { LineChart, BarChart, StackedArea, DonutChart, Heatmap, RadarChart, ScatterChart, Treemap, Funnel, Sankey, Gauge, Sparkline, ProgressRing, StatTile, StatRow, WheelChart, MiniDay, Chart, AutoChart, autoChart, groupRows, downloadChart } from '../../charts/index.mjs';
html`<${LineChart} title="體重" unit="公斤" data=${[{ date:'2026-12-01', value:65.2 }]} target=${64} every="day" onPick=${(d) => …} />`
html`<${BarChart} ...${groupRows(rows, { x:'類別', y:'金額', agg:'sum' })} format="money" sort="desc" />`     // 一筆一筆的紀錄先彙總；日期加 bucket:'month'
html`<${DonutChart} data=${[{ name, value }]} />`   html`<${Heatmap} data=${[{ date, value }]} year=${2026} />`   html`<${StatTile} label="本週" value=${12} unit="小時" previous=${9} versus="上週" />`
html`<${Chart} type=${b.chartType} data=${b.data} />`（用名字畫）   autoChart(rows, fields) → [{ chart, name, why, props }]   await downloadChart(el, { name, type:'png'|'svg' })
```
- 圖本身沒有外框，放進卡片就好；寬度、主題、日夜自己處理。`loading error empty` 都有屬性，不用自己畫。
- 缺資料給 `null`（線會斷開），不要補 0；`format="percent"` 的資料是 0–1，`"duration"` 是分鐘。
- 顏色不給就照順序配；對應分類給 `color="var(--cat-work)"`。只用一兩種時拿單檔（`charts/stat.mjs`）。
