# 芝芝造物：應用的格式與執行環境

「你不需要學會寫程式，才能創造屬於自己的軟體。」

一個應用就是一份 JSON（下面叫 spec），由 `<AppRunner>` 讀出來畫、照著執行。**spec 是資料，不是程式**：不會 eval；唯一可以放程式碼的是「程式」步驟與「自訂元件」，它們跑在隔離的沙盒裡（`core/sandbox.mjs`），碰不到頁面、儲存空間與網路。

- 執行環境與元件：`chizu/genesis/`（只從 `genesis/index.mjs` import）
- 視覺編輯器：`chizu/modules/genesis/builder/`
- 應用自己的流程：`chizu/genesis/flow-mode.mjs` 決定打開後是直接做還是先問（只會看、算、通知自己、記自己的資料才直接做）；現成的幾條在 `builder/recipes.mjs`，畫面在 `builder/flows.mjs`
- 事件紀錄：`runtime.mjs` 的 `log`（event、step、data、error），設計頁「試一下」和預覽頁都用 `builder/console.mjs` 看
- 跟芝芝說到某個應用：`chizu/modules/genesis/apps/` 的 `say.mjs`（在說哪個應用、要做什麼）、`ask.mjs`（問句變成條件）、`act.mjs`（真的去做）
- 首頁、產生器、我的應用、發布：`chizu/modules/genesis/` 其他資料夾

## 1. 介面

```js
import { AppRunner, AppScreen, runApp, validateApp, normalizeApp, installApp, saveSpec, specOf, appTables, exportApp, importApp, dropApp, needsOf, guide, blankApp } from '../../genesis/index.mjs';

validateApp(json) → [{ level:'error'|'warn', path:'pages.0.children.2', node:'n_x'|null, text:'白話說明', fix?:'建議' }]   // 沒有 error 就能跑
normalizeApp(json) → { spec, warnings }          // 補齊省略的部分、修好常見的小錯（元件別名、屬性放錯層、選項寫成字串…）；模型產生的 JSON 一律先過這個
installApp(json, { rows:true, by:'ai'|'template'|'import'|'user', from }) → app 物件     // 建立 kind:'app' 與它的資料庫；格式有 error 就丟錯，不會裝一半
specOf(app 或 id) → spec                          // 目前的規格；欄位以資料庫現在的樣子為準（使用者在資料頁改過也對）
await saveSpec(id, spec, { label, note, dropTables:[] }) → app     // 換成新的規格：先留一份版本，再調整欄位；使用者的資料保留。畫面上可以一步復原
appTables(app 或 id) → [{ id, name, icon, collectionId, fields, count, source }]     // source 就是 views/ 的 collectionSource，可以直接 query／create／set
await exportApp(app 或 id, { data:false, as:'json'|'object' }) → 規格（data:true 連資料一起；檔案類的內容轉成 data 網址）     importApp(文字或物件) → { spec, warnings, errors, needs }
dropApp(id, { data:true })                        // 移到垃圾桶（資料一起移，復原時一起回來）
needsOf(spec) → [{ id:'net:api.example.com', name:'連到 api.example.com', why }]     // 這個應用會用到什麼權限；匯入前給人看
guide({ part:'components'|'steps'|'all', brief }) → 文字    // 給模型看的元件與步驟說明，從元件庫自動產生，不會過時

const rt = runApp(app, { memory:true, rows })    // 不用畫面也能跑（工具、助手、測試）。memory：資料只放在記憶體
await rt.run('動作 id', { 參數 })　await rt.fire('節點 id', 'click', { item })　rt.vars.get('q')　rt.vars.set('q', '貓')　rt.table('movies').create({ title:'…' })　rt.log.value　rt.stop()
html`<${AppRunner} app=${app 或 id 或 spec} page="home" params=${{}} onNavigate=${(page, params) => …} />`       // 外層要有高度；only='page' 只要那一頁（不要選單），only=元件編號 只要那一塊（筆記裡的小應用就是這樣放的）
html`<${AppScreen} id=${appId} path=${path} query=${query} />`       // 整頁執行，網址 #/genesis/app/<id>/<頁>，返回鍵會一頁一頁退
```

網址（`modules/genesis/view.mjs` 照這樣分）：
| 網址 | 內容 |
| --- | --- |
| `#/genesis/app/<app id>/<頁 id>?參數` | `<AppScreen id path query />`（`path` 是 id 後面的部分；是資料的 id 時會打開那一筆） |
| `#/genesis/build/<app id>/<模式>` | `import('./builder/index.mjs')` 的 `default`，收 `{ id, path, query }`；模式 `design data logic flow code preview test deploy` |

`module.mjs` 的 `kinds` 放 `APP_KIND`（從 `../../genesis/kinds.mjs` 拿，那個檔很小，開機可以載入）。編輯器的「發布」模式會打開 `#/genesis/publish/<app id>`。

## 2. 物件 `kind: 'app'`

```js
{ id:'app_…', kind:'app', title, desc, icon, color,      // 名稱與圖示以這裡為準，specOf() 會寫回 spec
  spec: { … },                                            // 第 3 節
  tables: { movies:'collection_…' },                      // spec 的資料表 → 真正的資料庫（collection.appId＝這個應用）
  flows: { weekly:'flow_…' },                             // spec 的自動化 → 真正的流程
  granted: ['net:api.example.com'],                       // 使用者按過允許的
  by:'user'|'ai'|'template'|'import', from:null, openedAt,
  onlyHere:true,                                         // 只留在這台：它的資料表、紀錄、流程都不同步（sync/parts.mjs 的 staysHere；任何物件寫 onlyHere:true 都一樣）
  helper:{ mode:'auto'|'site'|'pick', provider, model, modelSpec, heat, tone, length, refs:[], skills:[], mcp:[], about:false, voice, rate, say } }   // 使用者自己調的助手設定，不寫進 spec，也不匯出
```
`helper.about` 沒打開時，全站的稱呼、自我介紹、記憶、語氣都不會帶進這個助手。`heat` 是 0～1，null 照服務自己的；不收的服務不會送。外部工具每次使用前都會問。選模型的規則在 `brain.mjs`：指定的服務不能用就說不能用，不會偷偷換別家。

資料一律是 `collection`＋`record`，所以全站搜尋、備份、匯出、芝芝都看得到，也有篩選、公式、關聯、匯入匯出。

## 3. 規格

```js
{ format:'chizu-app/1', name, desc, icon, color, version:'1.0.0', author:'',
  splash:{ on:true, text:'歡迎回來' },                                  // 選填：打開時先出現圖示和一句話
  device:'phone'|'tablet'|'desktop',                                    // 選填：先照哪一種螢幕排。只影響預覽和編輯器一開始的大小，三種都能開
  theme, nav, tables:[], vars:[], pages:[], dialogs:[], actions:[], automations:[], assistant:null, on:{ open:[步驟] } }
```
代號（資料表、欄位、頁、變數、動作）用英文小寫 `[a-z][a-z0-9_]*`；畫面上看到的字放 `name`、`title`、`label`。代號不能用：`vars item index form record page params args app user now today event error result true false null`。節點的 `id` 可以省略，會自動補。

### theme、nav
```js
theme: { id:'auto'|'origin'|'berry'|'matcha'|'taro'|'sea'|'sugar'|'caramel'|'mint'|'star'|'glass'|'plain'|'cyber',   // auto＝跟使用者的芝芝一樣
         mode:'auto'|'light'|'dark', accent:null|'#8FA876', round:'normal'|'sharp'|'soft', font:null, dense:false, size:'s'|'l'|'xl' }                          // size 選填：字小一點、大一點、特別大
nav:   { type:'bottom'|'side'|'top'|'none', items:[{ page:'home', label:'收藏', icon:'library' }] }     // 省略 items 就列出 nav 不是 false 的頁。bottom 在寬畫面會自動變成側欄
```

### tables 資料表
```js
{ id:'movies', name:'作品', icon:'clapperboard', titleName:'片名',             // 每一張表都有標題欄，代號固定是 title
  fields:[ { id:'status', name:'狀態', type:'select', options:['想看', '觀看中', '已看完'], def:'想看' },
           { id:'score', name:'評分', type:'rating', max:5 }, { id:'cover', name:'封面', type:'image' },
           { id:'world', name:'世界觀', type:'relation', relation:{ table:'worlds', many:false } },
           { id:'hours', name:'總時數', type:'formula', formula:'{集數} * 24 / 60' } ],     // 公式用「欄位名稱」
  rows:[ { title:'星空故事', status:'想看' } ],                                // 一開始就放進去的資料，可省略
  on:{ created:[步驟], updated:[步驟], deleted:[步驟] } }                      // 應用開著時，資料一變就做；用得到 {{item.…}}，updated 還有 {{event.was.…}}（改之前的樣子）
{ id:'todo', kind:'task' }                                                     // 直接用芝芝本來就有的資料：task event note project habit person media expense …
```
欄位型別與設定見 `views/VIEWS.md`（text longtext number currency percent rating progress check select multi status date daterange time duration tags person relation rollup formula file image url email phone color location autonumber created updated …）。選項可以寫字串，也可以寫 `{ id, name, color, done }`（`done:true` 表示這算完成）。

欄位的規則：`required:true` 一定要填、`unique:true` 不能重複（文字、數字、網址、信箱、電話、日期、地點；空白不算，大小寫與前後空白視為一樣）、`min`／`max` 數字的範圍。標題欄不能重複寫在表上：`titleUnique:true`。表格、表單、匯入、助手、流程都走 `views/rules.mjs` 同一套，擋下來時說得出跟哪一筆重複。改規格時如果現在的資料就有重複，`saveSpec` 會丟錯並說是哪幾筆，不會存一半。
一萬筆（Node 量的，毫秒，第一次／之後）：篩選狀態 6～17／1，兩個條件 20／1，排序價格 24～30／4～7，排序日期 40／10～14，排序中文名稱 86／8，篩選＋排序取前 50 筆 4／4，全文搜尋 95／1，改一筆不能重複的欄位 6～13／4～7。

`file` 欄位可以寫 `accept:'audio/*'`、`'video/*'`、`'.glb,.stl,.obj'`，選檔案時只收那一種，畫面用 `audio`、`video`、`model3d` 元件放出來。

表裡有「狀態（或打勾）＋完成日」時，`stamp.mjs` 的 `stampAll(spec)` 會加上「剛變成完成、日期又空著，就填今天」的步驟；自己填的不蓋，只改別的欄位也不補。骨架和產生器都會經過它，工具寫入時用同一份規則的 `finishPatch`。

關聯寫 `relation:{ table }` 或 `{ kind:'note' }`。

### vars 變數
`{ id:'q', name:'搜尋字', type:'text'|'number'|'bool'|'list'|'date'|'json', value:'', keep:false }`　`keep:true` 會記在這台裝置，下次打開還在。

### pages 頁、dialogs 對話框
```js
{ id:'home', title:'收藏', icon:'library', nav:true, header:'title'|'none', width:'normal'|'narrow'|'wide'|'full', children:[節點], on:{ open:[步驟], close:[步驟] }, every:{ seconds:30, do:[步驟] } }
{ id:'movie', title:'{{record.title}}', of:'movies', nav:false, children:[…] }      // of：這一頁講的是某張表的一筆。換頁時帶 params:{ id }，頁裡用 {{record.欄位}} 拿、bind:'record.欄位' 改
{ id:'add', title:'新增作品', type:'dialog'|'drawer', size:'s'|'m'|'l', children:[節點] }      // 手機一律從底部升起。用步驟 open 打開
```

### 節點
```js
{ id, type:'button', name:'圖層名稱',
  props:{ text:'新增作品', icon:'plus' },                // 每一種元件有自己的，用 guide({ part:'components' }) 看；文字都可以放 {{…}}
  data:{ table:'movies', filter:{ status:'{{vars.tab}}' }, search:'{{vars.q}}', sort:[{ field:'score', dir:'desc' }], limit:50 },
  bind:'vars.q',                                        // 輸入類：值放在哪。vars.x｜form.x（在表單、對話框裡）｜item.欄位（清單的這一筆）｜record.欄位（這一頁講的那一筆）
  show:'{{movies.count > 0}}',                          // 顯示條件；也可以用 { op:'and', rules:[{ left:'{{vars.tab}}', op:'eq', right:'全部' }] }
  on:{ click:[步驟] }, 
  style:{ … }, at:{ mid:{ style, props, hidden }, wide:{ … } },     // 不同尺寸的排法：先寫窄的，中（≥600）、寬（≥960）只寫不一樣的
  motion:{ in:'fade'|'up'|'scale'|'slide', delay:0, hover:'lift'|'grow', loop:'pulse'|'float'|'spin' },
  aria:'給螢幕閱讀器的名稱', children:[節點] }
```
`style`（全部選填）：`w` 寬 `full|auto|1/2|1/3|2/3|1/4|3/4|像素`、`h` 像素、`grow` 填滿剩下的、`align` 在容器裡靠 `start|center|end|stretch`、`text` 文字靠 `left|center|right`、`pad` `mt` `mb`（4 8 12 16 24 32）、`bg` `color`（色名或 #RRGGBB）、`radius` `none|s|m|l|full`、`border`、`shadow`、`sticky`。
色名：`ink muted hint card soft accent cheese caramel taro matcha strawberry sea cocoa red gray`。`bg`、`color` 也可以寫 `{{item.hex}}`，顏色就跟著資料走。清單類的元件寫 `empty:false`，沒有資料時什麼都不畫。

元件共 210 種（`catalog.mjs`，畫面在 `kit/`）。第二批補的 38 種：
- 基本／版面：contact 名片、highlight 螢光筆、announce 公告、accordion 手風琴
- 輸入：datetime month weekdays combobox（可以打字的選單）rangeslider（兩頭都能拉）tel address otp（驗證碼格）mood likert（量表題組）slots（預約時段）seats（選座位）。slots、seats 給一張資料表和 `field`，已經有人的就不能選
- 資料：comments versus（比較表）pricing（價目卡）tagcloud pivot（交叉表）trend（跟上期比）cart（明細）timetable（週課表）；gantt tree quadrant wall 直接用 `views/` 的同一套檢視，拖一拖會改到資料
- 圖表、影音：stackbar（堆疊、比例、並排）、barcode（Code 128）
- 互動：scoreboard coin random teams bingo scratch breath metronome

第三批 49 種放在 `kit/late/`，**用到才下載**（`kit/later.mjs` 登記哪個檔畫哪幾種，還沒載到之前先留一塊差不多高的位置）：
- login 登入、dashboard 儀表板、puzzle 拼圖、shader 自訂繪圖
- 頁面（`pages`）：wizard 步驟精靈、printsheet 列印版型、toc 本頁目錄、finder 全部一起找、avatars 一排頭像、spoiler 防雷文字、math 數學式、daycard 日曆牌
- 填寫（`fields`）：cascade 連動選單、timerange 時間區間、rankorder 排名、rubric 評分表、allocate 分配比例、xypad 兩軸選點、rowsinput 一次填很多筆
- 日期（`days`）、錢（`money`）：habitgrid 習慣格子、roster 點名表、dayplan 一天的時間表、weekstrip 一週日期列；budget 預算條、splitbill 分帳表
- 清單（`lists`）、表格（`sheets`）：filterbar 篩選列、picklist 批次動作、orgchart 樹狀圖、tier 等級榜、decision 加權比較、badges 成就徽章；importer 匯入表格、textdiff 文字比對
- 圖表（`graphs`）：sankey 流向圖、bullet 目標比較圖、waterfall 瀑布圖、histogram 分布圖
- 時間（`clock`）：pomodoro 番茄鐘、flipclock 倒數牌、worldclock 世界時鐘
- 練習（`learn`）：cloze 填空題、typing 打字練習、matching 連線題、review 間隔複習、daily 每日一則
- 玩的（`play`）：duel 二選一對戰、bracket 淘汰賽、stampcard 集點卡、piano 小鋼琴

加元件：`catalog.mjs` 加一筆、`kit/` 加畫面、`tools/chizu-test/genesis-more-app.mjs` 放一個用法；用 `views/` 檢視的要寫 `view:'gantt'`，單檔匯出才會把那個檢視帶走。
加在 `kit/late/` 的：檔案 `export default { 類型: 畫面 }`，再到 `kit/later.mjs` 登記一行（檔名、`import()`、每一種先留多高），用法放 `tools/chizu-test/genesis-late-app.mjs`。這三處少一處 `genesis-late.test.mjs` 會說是哪一種。匯出成網頁時只帶應用用到的那幾個檔（`publish/solo.mjs` 照 `later.mjs` 的登記挑）。

### data 資料從哪來
- `filter`：`{ 欄位: 值 }`（全部要符合；值可以是 `{ gte:4 }`、`['想看','觀看中']`），或 views/ 的 `{ op:'and'|'or', rules:[{ field, op, value }] }`。**值算出來是空的，那一條就不算數**，所以「全部」就把變數設成空字串。
- `sort`（欄位代號；`createdAt`、`updatedAt` 是加入、修改的時間）、`limit`、`search`（全欄位搜尋）。`list:'{{…}}'` 直接給一份清單。
- 統計：`calc:'count'|'sum'|'avg'|'min'|'max'|'median'|'unique'|'percent'`＋`field`；圖表再加 `group:'欄位'`（日期欄加 `bucket:'day'|'week'|'month'|'year'`）。

### {{…}} 變數與算式
跟 Flow 同一套（`flow/expr.mjs`）：`{{路徑}}`、`{{路徑 | 處理:"參數"}}`、`{{ 算式 }}`。整個值只有一個 `{{…}}` 時保留原本型別。
| 寫法 | 是什麼 |
| --- | --- |
| `{{movies.count}}` `{{movies.rows}}` `{{movies.first.title}}` | 這張表（全部） |
| `{{movies.by.status.已看完}}` | 狀態是「已看完」的有幾筆 |
| `{{movies.sum.score}}` `avg` `min` `max` | 數字欄位的統計 |
| `{{item.title}}` `{{item.status}}` `{{index}}` | 清單裡的這一筆（選項是名稱；關聯可以再往下 `{{item.world.title}}`） |
| `{{vars.q}}` `{{form.title}}` `{{params.id}}` `{{record.title}}` | 變數、表單裡填的、換頁帶來的、這一頁講的那一筆 |
| `{{event.value}}` `{{event.item}}` | 這次事件帶的值 |
| `{{app.name}}` `{{app.size}}` `{{page.title}}` `{{today}}` `{{now}}` `{{user.name}}` | `app.size` 是 `narrow`、`mid`、`wide` |
| `{{made.id}}` | 前面步驟用 `as:'made'` 存下來的結果 |
處理：`count first last join limit sort unique sum where date time text number default json upper lower trim reverse list`。日期 `{{item.day | date:"M月D日"}}`；`{{movies.rows | where:"status","看完","棄追" | where:"day","" | count}}` 是「看完或棄追、又沒填日期的有幾筆」（空字串＝那一欄空著）。算式的函式見 `calc/formula.mjs`（`if`、`round`、`days`…）。

### 步驟（事件與動作的內容）
一個一個照順序做；`if` 可以加在任何一步上（不成立就跳過），`as` 把結果存成名字給後面用。每一種步驟的欄位用 `guide({ part:'steps' })` 看。
```js
[ { do:'check', rules:[{ left:'{{form.title}}', op:'filled', message:'先寫片名' }] },
  { do:'create', table:'movies', values:{ title:'{{form.title}}', status:'{{form.status}}' }, as:'made' },
  { do:'close' }, { do:'notify', text:'已加入「{{made.title}}」' } ]
```
`actions:[{ id:'add_movie', name:'新增作品', args:['title'], steps:[…] }]` 是可以重複用的一段；用 `{ do:'run', action:'add_movie', args:{ title:'…' } }` 叫，裡面用 `{{args.title}}`。加 `key:'n'` 或 `key:'ctrl+k'` 就有快捷鍵。助手與自動化也叫得到。連網（`http`）與 AI（`ai`）的步驟可以寫 `mock`：測試與預覽時當作收到的內容，不會真的連出去。

### automations 自動化
`{ id:'weekly', name:'每週整理', desc, flow:{ Flow 的 JSON：trigger、nodes… } }`。裝起來後變成真的 Flow 流程，**預設關著**，使用者在「流程」按過允許才會動。流程裡要指到這個應用的資料表，值寫 `"table:movies"`，安裝時換成真的代號。只要應用開著時做的小事，用 `tables[].on` 或頁的 `every` 就好。

```js
{ id:'weekly', name:'每週整理', flow:{
  trigger:{ type:'repeat', every:'week', days:[7], time:'20:30' },       // 每天：{ type:'repeat', every:'day', time:'09:00' }　資料變動：{ type:'record.changed', collectionId:'table:movies', on:'create'|'update'|'delete'|'any' }
  nodes:[                                                                // dependsOn 寫前一步的 id；條件的分支寫 'id:true'、'id:false'
    { id:'look', type:'data.query', name:'看收藏', params:{ collectionId:'table:movies', limit:200 }, dependsOn:[] },
    { id:'tell', type:'notification.send', name:'告訴我', params:{ title:'這一週', body:'目前 {{look.count}} 部。', channel:'app' }, dependsOn:['look'] }
  ] } }
```
節點型別看 `flow/FLOW.md`；寫進資料庫是 `record.save`（`values` 的鍵是欄位名稱），資料變動觸發時用 `{{trigger.title}}`、`{{trigger.recordId}}`。

### assistant 助手
`{ name:'館員', greeting:'想找什麼？', prompt:'你是這個收藏館的館員…', can:{ read:true, create:true, update:true, delete:false, external:false } }`。沒有寫的一律不行；刪除就算允許也每次都問。用哪個模型、聲音、參考內容是使用者的設定，放在 `app.helper`（第 2 節）。

## 4. 完整的小例子

```json
{
  "format": "chizu-app/1",
  "name": "讀書清單",
  "desc": "想讀的、讀過的，都在這裡",
  "icon": "book-open",
  "color": "matcha",
  "theme": { "id": "matcha" },
  "nav": { "type": "bottom" },
  "tables": [
    { "id": "books", "name": "書", "icon": "book", "titleName": "書名",
      "fields": [
        { "id": "author", "name": "作者", "type": "text" },
        { "id": "status", "name": "狀態", "type": "select", "options": ["想讀", "在讀", { "id": "done", "name": "讀完", "color": "matcha", "done": true }], "def": "想讀" },
        { "id": "score", "name": "評分", "type": "rating", "max": 5 }
      ],
      "rows": [ { "title": "小王子", "author": "聖修伯里", "status": "讀完", "score": 5 }, { "title": "獨角獸", "author": "村田沙耶香" } ] }
  ],
  "vars": [ { "id": "q", "type": "text", "value": "" }, { "id": "tab", "type": "text", "value": "" } ],
  "pages": [
    { "id": "home", "title": "我的書", "icon": "library", "children": [
      { "type": "stats", "props": { "items": [ { "label": "全部", "value": "{{books.count}}" }, { "label": "讀完", "value": "{{books.by.status.讀完}}" }, { "label": "平均評分", "value": "{{round(books.avg.score, 1)}}" } ] } },
      { "type": "search", "bind": "vars.q", "props": { "placeholder": "找書名或作者" } },
      { "type": "filter", "bind": "vars.tab", "props": { "table": "books", "field": "status", "all": "全部" } },
      { "type": "list", "data": { "table": "books", "filter": { "status": "{{vars.tab}}" }, "search": "{{vars.q}}" },
        "props": { "title": "{{item.title}}", "sub": "{{item.author}}", "badge": "{{item.status}}", "empty": "還沒有書" },
        "on": { "click": [ { "do": "go", "page": "book", "params": { "id": "{{item.id}}" } } ] } },
      { "type": "float", "props": { "icon": "plus", "text": "加一本" }, "on": { "click": [ { "do": "open", "dialog": "add" } ] } }
    ] },
    { "id": "stats", "title": "統計", "icon": "chart-pie", "children": [
      { "type": "donut", "props": { "title": "閱讀狀態" }, "data": { "table": "books", "group": "status", "calc": "count" } }
    ] },
    { "id": "book", "title": "{{record.title}}", "of": "books", "nav": false, "children": [
      { "type": "detail", "props": { "table": "books", "record": "{{params.id}}", "edit": true } },
      { "type": "button", "props": { "text": "刪除這本書", "icon": "trash-2", "kind": "danger" },
        "on": { "click": [ { "do": "delete", "table": "books", "id": "{{params.id}}", "confirm": "要刪除這本書嗎？" }, { "do": "back" } ] } }
    ] }
  ],
  "dialogs": [
    { "id": "add", "title": "加一本書", "children": [
      { "type": "form", "props": { "table": "books", "fields": ["title", "author", "status"], "submit": "加入" }, "on": { "done": [ { "do": "close" }, { "do": "notify", "text": "已加入「{{event.item.title}}」" } ] } }
    ] }
  ]
}
```
