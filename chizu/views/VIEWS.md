# 視圖引擎：共用約定

「同一份資料、多種呈現視圖」。資料庫、專案、筆記、收藏、衣櫃、創作資料……都用這一套；一個來源可以存很多個視圖，切換時搜尋與選取照舊。
檔案：`chizu/views/`。樣式 `views.css` 由 `index.mjs` 自己載入一次，前綴 `vw-`。日曆、時間軸等視圖的樣式放各自的檔案。

```js
import { DataView, ViewHost, FieldForm, collectionSource, kindSource, defaultView } from '../../views/index.mjs';
const source = collectionSource(id);                                  // 在元件裡直接呼叫，資料變了會自己更新；資料庫不見了回 null
html`<${ViewHost} source=${source} views=${source.views} activeId=${v} onActive=${pick} onViews=${(list, o) => source.setViews(list, o)} />`;
```

## 來源
```js
collectionSource(資料庫id)                                              // kind:'collection'＋它的 record。值在 record.props[欄位id]，標題在 record.title
kindSource('task'|'event'|'note'|'project'|'habit'|'person'|'media'|…, { filter, create, fields, key })   // 把共用物件當成資料表，內建欄位已經對應好（kinds.mjs）
source.items　source.fields　source.field(id)　source.item(id)            // fields 第一欄 main:true 就是標題，id 是 'title'
source.get(item, 欄位id)　source.text(item, 欄位id)                       // 值；給人看的字
source.set(ids, 欄位id, 值)　source.setMany([{ id, field, value }])       // 一步可復原。出錯丟 Error('白話')，例如不能重複
source.create({ title, [欄位id]: 值 }, { before, after })　source.createMany([…])　source.remove(ids)　source.duplicate(ids)
source.create(值, { strict:true })　source.createMany(列, { strict:true })   // 照「一定要填、不能重複、範圍」檢查，不合就丟 Error；平常在表格裡新增空白列不檢查
problemsOf(source, 值, { id, whole }) → [{ field, text, hit? }]　dupesOf(source, 欄位)　outside(source, 欄位)   // views/rules.mjs；標題不能重複是 collection.titleUnique
importProblems(source, body, plan, { match })　applyImport(…, { skip:[第幾列] })   // 匯入前先列出放不進去的
source.move(ids, { before, after, values })　source.open(item, 'page'|'split'|'tab')　source.menu(item)
source.stateField　source.done(item)　source.nameOf(id)　source.idOf(名字, 欄位)　source.again()     // again：拿最新的一份（選單、面板裡用）
source.editable(欄位)　addField　updateField　previewType　changeType　dropField　copyField　moveField   // 只有資料庫有（schema.mjs）
Field = { id, name, type, icon?, options?:[{ id, name, color, done? }], readonly?, width?, desc?, required?, unique?, min?, def?, formula?, as?, relation?:{ collectionId|kind, many, back? }, rollup?:{ relation, field, fn }, currency?, unit?, decimals?, max?, format?, due? }
type：text longtext number currency percent rating progress check select multi status date daterange time duration tags person relation rollup formula file image url email phone color location vote autonumber json created updated
```
值的樣子：percent／progress 是 0–100（公式算出來的百分比是 0–1）；select／status 存選項 id，multi 是 [id]；tags 是 [字]；person／relation 是 [物件 id]；daterange `{ start, end }`；duration 是分鐘；file／image 是 `[{ blobId 或 url, name, size, mime }]`；location `{ name, lat?, lng? }`；日期 'YYYY-MM-DD' 或帶時差的 ISO。

## 視圖
```js
View = { id, type, name, icon?, group?, sort:[{ field, dir }], filter:{ op:'and'|'or', rules:[{ field, op, value } 或巢狀的 filter] }, show:[欄位id], cover?, date?, end?, place?, locked?, opts:{} }
type：table list board gallery masonry calendar timeline gantt matrix canvas mindmap graph dashboard tree tags map form
<DataView source view onView={(patch, opts)=>…} query selection onSelection onOpen readonly empty bar height={數字|'auto'} />   // 一個視圖。不給 onView 就只能看；height 'auto' 跟著內容長高，不給就填滿外層；bar={false} 不要批次列
<ViewHost source views activeId onActive onViews={(views, opts)=>…} types={[可以新增的種類]} title actions more={[多加的選單項目]} readonly height />   // 分頁＋工具列＋內容＋批次列
defaultView(source, type, { …要蓋掉的 })                                   // 分組、日期、封面、要顯示的欄位都先挑好
applyView(source, view, { query, today })→{ items, groups, total }          // 篩選、排序、分組的純函式（filter.mjs，可在 Node 測）
<Cell field value source item onChange />（就地編輯） <Value field value source item />（只顯示） <FieldForm source item full />（一筆的完整頁） openRecord(source, item)（從旁邊打開）
editField(source, 欄位id 或 null＝新增一欄, { after, view, patch })
exportView(source, view, 'csv'|'json'|'md'|'xlsx', { query })　importInto(source)      // io.mjs
```
- 條件 op：has lacks eq ne starts ends gt gte lt lte between empty filled in nin all，日期另有 today tomorrow yesterday thisWeek nextWeek lastWeek thisMonth nextMonth lastMonth thisYear next(n 天) last(n 天) past future before after。沒填完的條件不算數（`ruleReady`）。
- 依日期分組：`view.opts.by` 是 near（過了、今天、這週…）、day、week、month、year。
- 改視圖設定時第二個參數給 `viewState`（欄寬、摺疊、篩選都是），就不會佔掉使用者的「復原」。改資料才佔一步。
- 看板拖曳、清單排序、欄位順序都有選單或鍵盤的替代作法；新視圖也要有。
- 1 萬筆：篩選、排序、分組合計在 50ms 內（views-core.test.mjs 會量），清單與表格用虛擬捲動（virtual.mjs）。

## 加一種視圖
在 `registry.mjs` 登錄一行：`defineView({ type, name, icon, desc, needs:['date'…], load:()=>import('./calendar.mjs') })`，檔案 `export default` 一個元件。找不到檔案時畫面會說明並可以改用表格看。元件收到：
```js
{ source, view, items, groups, patch, selection:Set, select, open, create, query, readonly, narrow, size:'narrow'|'mid'|'wide', width, height, auto, empty, today }
```
- `items` 已經篩選、排序、搜尋過；`groups` 是 `[{ id, name, color, value, items, none?, fixed? }]`，沒分組是 `[]`。fixed 的組不能拖進去。
- `patch({ date:欄位id })` 改視圖設定；`select(ids, 'set'|'toggle'|'add'|'range')`；`open(item)`；`create({ [欄位id]: 值 })` 會補上篩選條件的值並回傳新的一筆；`empty` 是沒有資料時的節點，直接放。
- 外層是直排的 flex、撐滿高度，捲動自己做，底部留 `calc(var(--dock-h, 0px) + var(--safe-b))`，左右留白用 `var(--vx)`；`auto` 為真時跟著內容長高（放在頁面中間時）。
- 共用小元件：`Value`、`Meta`（卡片上的小資訊）、`Opt`（選項標籤）、`GroupHead`、`coverOf`（代表圖）。

## 各視圖自己的設定（view.opts）
都可以省略；使用者在「顯示」面板或畫面上改過才會寫進來。日期看 `view.date`（開始）和 `view.end`（結束），缺的時候會請使用者選欄位。
- calendar：`mode:'month'|'week'`、`noWeekend`、`side:false`（收起沒排日期的）、`color`（依哪個欄位上色）
- timeline：`zoom:'day'|'week'|'month'`、`side`、`color`；有 `view.group` 時一組一列，拖到別列會改那一欄
- gantt：`zoom`、`parent`（母項欄位）、`wait`（要先等的欄位）、`mark`（里程碑的勾選欄位，'none' 不標）、`critical`（標出最長的一串）、`folded`、`color`
- matrix：`y`、`x` 各是 `{ field, yes:[選項], days, min }`；待辦預設重要 × 緊急，和待辦頁同一套規則
- tree：`parent`、`folded`　mindmap：`branch`（第一層依哪個欄位，'none' 直接放每一筆）　tags：`tags`（哪個欄位）　map：`view.place`、`color`
- canvas：`canvas:{ at:{ 編號:{ x, y } }, nodes, edges }`，便利貼、文字、外框、連線只存在這個視圖
- graph：`off`（不畫的關聯）、`alone`（要不要顯示沒連到的）、`spots`（固定的位置）、`color`
- dashboard：`cards:[{ id, w:1|2, kind:'stat'|'chart'|'auto'|'list', … }]`
- form：`title`、`desc`（表單的標題與說明）、`ask:{ 欄位id 或 'title':{ desc, need } }`；要填哪些、順序看 `view.show`。算法在 `ask.mjs`（純函式，Node 也能載：`asksOf`、`startOf`、`readAnswers`），畫面在 `entry.mjs`。登錄時帶 `solo:true`：一次只有一筆，工具列不放搜尋、篩選、排序。「給別人填」會開成可以分享的表單（`modules/forms/into.mjs`），回覆直接進同一個資料庫
共用的拖曳、日期、樹狀、相依計算在 `more-*.mjs`；樣式在 `more.css`（前綴 `mv-`）。
