# 視圖引擎：共用約定

「同一份資料、多種呈現視圖」。資料庫、專案、筆記、收藏、衣櫃、創作資料……都用這一套；一個來源可以存很多個視圖，切換時選取與篩選照舊。
檔案：`chizu/views/`。樣式 `views.css`（由 `index.mjs` 自己載入一次）。前綴 `vw-`。

```js
import { DataView, ViewHost, collectionSource, kindSource, defaultView } from '../../views/index.mjs';

// ── 來源 ──
Source = { id, name, items:[…], fields:[Field], get(item, fieldId), set?(ids, fieldId, value), create?(values)→item, remove?(ids), move?(id, { before, after }), open(item, how), menu?(item)→選單項目, render?:{ card, row }, readonly? }
collectionSource(collectionId)              // kind:'collection'＋它的 record
kindSource('task'|'event'|'note'|…, { filter, create, fields })   // 把共用物件當成資料表：內建欄位（標題、狀態、期限、標籤…）已經對應好
Field = { id, name, type, icon?, options?:[{ id, name, color }], readonly?, width?, desc?, required?, unique?, formula?, relation?:{ collectionId|kind, many }, rollup?:{ relation, field, fn }, currency?, max?, format? }
type：text longtext number currency percent rating progress check select multi status date daterange time duration tags person relation rollup formula file image url email phone color location vote autonumber json created updated

// ── 視圖 ──
View = { id, type, name, icon, group?, sort:[{ field, dir }], filter:{ op:'and'|'or', rules:[{ field, op, value } 或巢狀的 filter] }, show:[fieldId], cover?, date?, end?, x?, y?, size?, wrap?, color?, limit?, opts:{} }
type：table list board gallery masonry calendar timeline gantt matrix canvas mindmap graph dashboard tree tags map
<DataView source view onView={(patch)=>…} toolbar={true|false|'compact'} selection onSelection height />       // 一個視圖
<ViewHost source views activeId onViews={(views)=>…} onActive={(id)=>…} types={[可以新增的種類]} title actions />   // 視圖分頁列＋工具列（搜尋、篩選、排序、分組、欄位、更多）＋內容
defineView({ type, name, icon, desc, needs:['date'…], load:()=>import('./table.mjs') })      // registry.mjs；其他檔案加新視圖只要登錄
applyView(source, view, { query })→{ items, groups:[{ id, name, color, items }] }            // 篩選、排序、分組的純函式（filter.mjs，可在 Node 測）
<Cell field value onChange item source />（顯示與就地編輯） <FieldForm source item />（一筆資料的完整表單） <FieldEditor field onChange />（改欄位設定）
```
- 篩選條件：eq ne has lacks gt gte lt lte before after between empty filled in today thisWeek past next(n 天) …；日期、數字、選項各自給合適的選項。
- 多選後的批次編輯、複製、刪除、匯出（CSV／JSON／Markdown）在 `ViewHost`；所有寫入走 `source.set`（一步可復原）。
- 拖曳：看板換欄、甘特改日期、矩陣改重要緊急、日曆改日期、清單排序；每一種都要有鍵盤或選單的替代作法。
- 大量資料（1 萬筆）用虛擬捲動；篩選在 50ms 內。
- 窄的時候：表格第一欄固定、其餘左右捲；看板一次看一欄可左右滑；工具列收進「更多」。
