# 視圖引擎：共用約定

「同一份資料、多種呈現視圖」。資料庫、專案、筆記、收藏、衣櫃、創作資料……都用這一套；一個來源可以存很多個視圖，切換時選取與篩選照舊。
檔案：`chizu/views/`。樣式 `views.css`（由 `index.mjs` 自己載入一次）。前綴 `vw-`。從 `index.mjs` 引用；地圖（`atlas.mjs`）與小頁本體（`peek.mjs`）比較大，直接從那兩個檔拿。

```js
import { DataView, ViewHost, collectionSource, kindSource, defaultView } from '../../views/index.mjs';

// ── 來源 ──
Source = { id, name, icon, kind, items:[…], fields:[Field], field(id), get(item, fieldId), title(item), icon_(item),
  set?(ids, fieldId, value|fn(item), { label, merge }), update(ids, values), create?(values)→item, remove?(ids), move?(id, { before|after }),
  open(item, 'split'|'tab'), menu?(item, { extra, hide })→選單項目, saveFields?(fields, { label }), addOption?(fieldId, 名稱)→選項, readonly? }
collectionSource(collectionId, { archived })                     // kind:'collection'＋它的 record
kindSource('task'|'event'|'note'|…|['note','task']|'*', { id, name, filter, create, defaults（新增時先帶的欄位）, fields(原本的)→欄位, key, archived, readonly })   // 內建欄位在 kind-fields.mjs
listSource({ id, name, items, fields, onChange })                // 不進資料庫的一批東西（匯入預覽、查詢結果）
  // 前兩個是讀 signal 的：在 render 裡直接呼叫，每次都要叫到，不要包進 useMemo
Field = { id, name, type, icon?, options?:[{ id, name, color, done? }], readonly?, width?, desc?, required?, unique?, formula?, result?, relation?:{ collectionId|kind, many, back }, rollup?:{ relation, field, fn }, currency?, max?, format?:{ unit, digits } }
type：text longtext number currency percent rating progress check select multi status date daterange time duration tags person relation rollup formula file image url email phone color location vote autonumber json created updated
值：date 'YYYY-MM-DD' 或 'YYYY-MM-DDTHH:mm'；daterange { start, end }；image／file [{ id:blob|網址, name, mime, size }]；location { address, lat, lng }；關聯是 id 或 id 陣列，同時記在物件的 links

// ── 視圖 ──
View = { id, type, name, icon, group?, sort:[{ field, dir }], filter:{ op:'and'|'or', rules:[{ field, op, value } 或巢狀的 filter] }, show:[fieldId], cover?, date?, x?, y?, at?, color?, limit?, opts:{} }
type：table list board gallery masonry calendar timeline gantt matrix canvas mindmap graph dashboard tree tags map
  // opts：table{ widths, calc:{ 欄:統計 }, row:'s|m|l', grid }、list{ sub }、gallery{ size }、calendar{ week }、timeline／gantt{ zoom:'day|week|month|quarter|year' }、canvas{ pos }、tree／gantt／mindmap{ parent:欄位 }、mindmap{ structure, look, links }、tags{ tag }；收起來的組都在 closed:[組 id]
  // dashboard 的卡片：opts.cards:[{ id, type:'stat'|'chart'|'list', title, field, fn, group, unit, chart, w:'s|m|l', n }]，沒給就照欄位自動排
defaultView(source, type, more)→View（照欄位猜好分組、日期、封面、要顯示哪些）
<DataView source view onView={(patch)=>…} toolbar={true|false|'compact'} selection onSelection height query onOpen actions empty bare />       // 一個視圖
<ViewHost source views activeId onViews={(views, 說明)=>…} onActive={(id)=>…} types={[可以新增的種類]} title actions height onOpen empty />   // 分頁列＋工具列＋內容；extra={[{ id, name, icon, end, render(size) }]} 是不算視圖的分頁（專案的總覽、資料）。source.marks=[{ id, date, name, done }] 會在時間軸和甘特圖上畫成旗子
defineView({ type, name, icon, desc, needs:['date'…], load:()=>import('./table.mjs') })      // registry.mjs；其他檔案加新視圖只要登錄
  // 視圖元件收到 { source, view, onView, data, q, sel, setSel, pick(id,{range,only}), open, add(組|null, 值, { quiet })→item, itemMenu(item, 位置, 額外), size, height }
applyView(source, view, { query, today })→{ items, total, groups:[{ id, name, color, items, put(item) }] }   // 純函式（filter.mjs，Node 測得到）
<Cell field value onChange item source />（顯示與就地編輯） <FieldForm source item addField />（一筆資料的完整表單） <FieldEditor />（改欄位設定）
peek(id)（從旁邊滑出的小頁）　<Record id page />（同一個小頁，嵌在自己的畫面裡；peek.mjs）
<Atlas points={[{ id, lat, lng, title, color, icon }]} lines fill={{ 縣市或國家: 深淺 }} onOpen onPick onRegion selected handle embed />（離線地圖；atlas.mjs） regionAt(lat, lng)→{ id, name, tw }
```

- 篩選條件：eq ne has lacks gt gte lt lte before after between empty filled in today thisWeek past next(n 天) …；日期、數字、選項各自給合適的選項。
- 多選後的批次編輯、複製、刪除、匯出（CSV／JSON／Markdown）在 `host.mjs`；所有寫入走 `source.set`（一步可復原）。
- 拖曳：看板換欄、甘特改日期、矩陣改重要緊急、日曆改日期、清單與樹排序；每一種都有鍵盤（Alt＋方向鍵）或選單的替代作法。
- 打字：表格選到一格就能直接打。輸入法從第一個注音就接得住；數字看得懂「1.5萬」「3千5」；日期看得懂「下週三」「12/24到12/30」，打的時候先顯示會變成哪一天。
- 大量資料（1 萬筆）只畫看得到的；換條件會回到最上面。
- 窄的時候：表格第一欄固定、其餘左右捲；看板一次看一欄可左右滑；工具列收進「更多」。

## 檔案
`fields`（欄位種類、文字與數字怎麼讀寫）`filter`（篩選排序分組統計）`compute`（公式、彙總）`source`（來源）`kind-fields`（內建物件有哪些欄位）
`cell`（一格怎麼顯示、怎麼改）`form`（表單、欄位設定）`card`（卡片、摘要、完成勾選）`tools`（工具列與面板）`host`（分頁、批次、新增、匯出選單）`export` `peek` `registry`
每一種看法各一個檔：`table list board gallery calendar timeline matrix board-canvas maps dashboard tree tags map`；`atlas` 是地圖本體，圖資 `vendor/atlas.json` 由 `tools/chizu-build/atlas.mjs` 產生。

## 測試
`views-filter`、`views-source`（Node）、`views.test`（真的瀏覽器：打字、輸入法、貼上、一萬筆、每種拖拉、手機）。`ONLY=日曆 node --test tools/chizu-test/views.test.mjs` 只跑一項；`views-page.mjs` 是共用的測試頁。
