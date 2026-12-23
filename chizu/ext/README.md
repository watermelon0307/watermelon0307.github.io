# 芝芝外掛

一個外掛是一個檔案：可以是一支 `.js`、一份 `.json`，或裝著 `manifest.json` 和 `main.js` 的 `.zip`。程式跑在隔離的地方，碰不到畫面、儲存和網路；需要什麼就跟芝芝要，每一次都照權限檢查。

## 三分鐘做一個

到「開發者中心 › 寫外掛」貼上這一段，右邊馬上看得到樣子，按「裝起來」就能放到今日頁。

```js
/* chizu
{
  "id": "my-water", "name": "喝水", "version": "1.0.0", "author": "我", "icon": "glass-water", "chizu": ">=1.0.0",
  "desc": "今天喝了幾杯。",
  "widgets": [{ "id": "cups", "name": "喝水", "sizes": ["s", "m"] }]
}
*/
chizu.widget('cups', {
  async start(me) { me.state.n = await chizu.store.get(chizu.today(), 0); },
  view: (me) => ui.col([
    ui.num(me.state.n, { unit: '杯', label: '今天' }),
    ui.button('喝一杯', 'add')
  ]),
  on: {
    async add(me) { me.state.n++; await chizu.store.set(chizu.today(), me.state.n); }
  }
});
```

`view` 回傳「要顯示什麼」，不是 HTML。按鈕的第二個字是事件名稱，按下去就會執行 `on` 裡同名的函式，跑完自動重畫。

## 檔案

| 寫法 | 什麼時候用 |
| --- | --- |
| `.js` | 有程式。說明書寫在最前面的 `/* chizu { … } */` |
| `.json` | 只有資料：主題、技能、流程、模板、造型、語言包 |
| `.zip` | 檔案比較多。根目錄要有 `manifest.json`，程式預設是 `main.js`，其他 JSON 可以用 `"file": "themes/a.json"` 引用 |

整包最多 5 MB，解開最多 20 MB、300 個檔案，程式最多 2 MB。檔名想跳出資料夾（`..`、絕對路徑）的壓縮檔會整包拒絕。

## 說明書

| 欄位 | 說明 |
| --- | --- |
| `id` | 必填。小寫英文、數字、`-`，2～40 個字，第一個字是英文。發布後不要改 |
| `name` `version` `author` `desc` | 名稱、版本（像 `1.2.0`）、作者、一句話說明。名稱和版本必填 |
| `icon` | Lucide 圖示名稱，例如 `timer` |
| `chizu` | 需要的外掛介面版本，例如 `>=1.0.0`。現在是 1.0.0 |
| `permissions` | 需要的權限，見下一節。沒寫的一律不能做 |
| `config` | 給使用者填的設定：`{ id, type, label, hint, default, options, required }`。`type` 是 `text number toggle select url date secret` |
| `changelog` | `[{ "version": "1.1.0", "text": "多了大尺寸" }]` |
| `home` | 你的網站，要 https |
| `main` | zip 裡程式的檔名，預設 `main.js` |

零件寫在各自的清單裡，每一個都要有 `id` 和 `name`：`widgets blocks importers exporters sources calendars canvas nodes tools commands`（要有程式）、`themes skills flows templates hats mcp languages`（只有資料）。

## 權限

寫在 `permissions`，可以是 `"read:task"` 或 `{ "id": "read:task", "why": "列出今天的待辦" }`。`why` 會直接顯示在安裝前那一頁。

| 權限 | 可以做的事 | 一開始 |
| --- | --- | --- |
| `read:種類` | 看這一種內容 | 可以 |
| `create:種類` | 新增 | 可以 |
| `update:種類` | 修改，會自動留一份舊的 | 每次問 |
| `delete:種類` | 放進垃圾桶 | 每次問，不能改成一律可以 |
| `net:api.example.com` | 連到這個網站（只能 https） | 可以 |
| `net:@site` | 連到使用者在設定 `site` 填的網址 | 可以 |
| `tool:工具名稱` | 用芝芝的工具，名稱在「開發者中心 › 工具」 | 每次問 |
| `ai` | 請使用者設定的模型回答 | 每次問 |
| `notify` `clipboard` `save` `open` | 通知、剪貼簿、存檔、打開頁面 | 可以 |

常用的種類：`task` `note` `event` `habit` `session`（專注）`expense` `bookmark` `person` `project` `record`（資料庫的一列）。健康、密碼、證件、對話、助手設定不給任何外掛用。更新時多要的權限會再問一次使用者。

## 零件

每一種都用 `chizu.零件('說明書裡的 id', …)` 登記。

```js
// 小工具：放在今日頁。me.size 是 s、m、l；me.cfg 是這一格自己的設定，用 me.setCfg({…}) 改
chizu.widget('id', { state, start(me), view(me), on, every: 60, tick(me), watch: ['task'], fresh(me), stop(me) });

// 區塊：放在筆記裡。me.block 是存在筆記裡的資料；me.update({…}, { text: '搜尋和匯出看到的文字' })
chizu.block('id', { view(me), on });

// 匯入：先回傳會放進什麼，使用者看過才真的新增。items 用種類的欄位，筆記可以給 markdown
chizu.importer('id', async ({ name, text, bytes, options }) => ({ kind: 'task', items: [{ title: '買牛奶', due: '2026-12-30' }], note: '2 筆沒有標題，跳過了' }));

// 匯出：object 是一則內容，筆記會附 markdown
chizu.exporter('id', async ({ object }) => ({ name: '檔名.txt', data: '文字或 Uint8Array', type: 'text/plain' }));

// 資料來源：讀進來變成資料庫，之後可以更新
chizu.source('id', async ({ config }) => ({ columns: [{ id: 'name', name: '名稱' }, { id: 'n', name: '數量', type: 'number' }], rows: [{ name: '蘋果', n: 3 }] }));

// 日曆：給一段日期，回傳那幾天有什麼
chizu.calendar('id', async ({ from, to }) => [{ date: '2026-12-25', title: '聖誕節' }]);

// 畫布：回傳起始內容
chizu.canvas('id', () => { const b = chizu.board(), a = b.box('開始', 0, 0, 160, 80, 'cheese'), c = b.box('結束', 260, 0, 160, 80); b.line(a, c); return b.doc(); });

chizu.node('id', async (params) => ({ result: 1 }));                       // 自動化的步驟，參數寫在說明書的 params
chizu.tool('id', async (args) => ({ message: '做好了', data: {} }));       // 給芝芝用的工具，參數寫在說明書的 params（JSON Schema）
chizu.command('id', async () => chizu.toast('好了'));                      // 指令面板裡的一行
```

小工具和區塊的 `on` 會收到 `(me, value)`，輸入框、開關、選單的新值在 `value`。`watch` 裡的種類有變動時會重跑 `fresh`（沒寫就跑 `start`）。`every` 是幾秒跑一次 `tick`。

## 畫面

容器收一個清單：`ui.col([…]) ui.row([…]) ui.grid([…], { min: 120 }) ui.list([…])`。其他的：

| 函式 | 用途 |
| --- | --- |
| `ui.title(字)` `ui.text(字, { size, dim, bold, tone, lines })` `ui.md(字)` | 文字 |
| `ui.num(值, { unit, label, size })` | 大數字 |
| `ui.button(字, 事件, { icon, value, block, small })` `ui.link(字, '#/tasks')` | 按鈕、連結 |
| `ui.input(事件, { value, label, placeholder })` `ui.area(…)` | 輸入 |
| `ui.select(事件, 選項, { value })` `ui.seg(事件, 選項, { value })` `ui.slider(事件, { value, min, max })` | 選擇。選項是 `['a']` 或 `[{ v, label }]` |
| `ui.toggle(字, 事件, { checked })` `ui.check(字, 事件, { checked })` | 開關、打勾 |
| `ui.item(標題, { sub, icon, meta, on, value, to })` | 清單的一列。`on` 是按下的事件，`to` 是要去的頁面 |
| `ui.progress(0～1)` `ui.ring(0～1, { label })` `ui.chart([{ label, value }], { type, unit })` `ui.table(欄, 列)` | 圖和表 |
| `ui.draw(寬, 高, 形狀)` | 自己畫：`ui.circle(x, y, r, { fill, stroke, on })` `ui.rect(x, y, w, h, { r })` `ui.line(x1, y1, x2, y2)` `ui.path(d)` `ui.label(x, y, 字, { size, anchor })` |
| `ui.icon(名稱)` `ui.chip(字)` `ui.image(網址, { alt })` `ui.code(字)` `ui.empty(標題, 說明)` `ui.divider()` `ui.space()` | 其他 |

顏色用名字，才會跟著使用者的主題走：`cheese caramel taro matcha strawberry sea cocoa red gray`，加 `-soft` 是淡色；`ink ink-2 ink-3 line surface` 是文字、線和底色。

## 能請芝芝做的事

```js
await chizu.data.list('task', { where: { status: 'todo' }, since: '2026-12-01', until: '2026-12-31', by: 'due', sort: '-updatedAt', limit: 50 });
await chizu.data.get(id);  await chizu.data.create('note', { title: '標題', markdown: '內容' });
await chizu.data.update(id, { title: '新標題' });  await chizu.data.remove(id);

await chizu.store.get('key', 預設值);  await chizu.store.set('key', 值);          // 外掛自己的空間，最多 256 KB
await chizu.net.json('https://api.example.com/x', { query: { q: '1' }, headers: { 'X-Key': '{{secret:apiKey}}' } });
await chizu.run('create_task', { title: '買牛奶' });                                   // 用芝芝的工具
await chizu.ai('幫我寫一句話', { system: '用繁體中文', max: 200 });
await chizu.lunar('2026-12-24');  await chizu.terms(2026);  await chizu.markdown(note);
chizu.toast('字');  chizu.notify('標題', '內容');  chizu.copy('字');  chizu.save('檔名.csv', 文字);  chizu.open('#/calendar');
chizu.today();  chizu.sleep(500);  chizu.config.設定的id;  chizu.app.preview;      // 預覽時是 true
```

金鑰要用 `type: 'secret'` 的設定。程式永遠拿不到真正的值，只能在 `headers` 或 `query` 寫 `{{secret:設定的id}}`，送出去之前才換上，而且只送到你宣告的網站。

## 只有資料的零件

- 主題：`{ "id", "name", "data": { "k": { … }, "vars": { … } } }`，最簡單的作法是在「主題工坊」調好再匯出。對比不夠的文字顏色安裝時會自動修正。
- 技能：`{ "id", "name", "desc", "text": "技能的說明（Markdown）" }`
- 流程：`{ "id", "name", "desc", "data": 從自動化匯出的 JSON }`。裝了是關著的。
- 模板：`{ "id", "name", "desc", "type": "page", "vars": […], "body": { … } }`，在「模板工廠」匯出就是這個格式。
- 造型：`{ "id", "name", "shapes": […] }`，形狀和 `ui.draw` 一樣，原點在頭頂正中間，帽子大約 78 寬，往上是負的 y。只能用 `ui.circle` 和 `ui.path` 那兩種形狀。
- MCP：`{ "id", "name", "url": "https://…" }`，由使用者自己按「連接」。
- 語言包：`{ "id": "en", "name": "English", "words": { "今日": "Today", "{n} 分鐘前": "{n} min ago" } }`

## 給別人用

芝芝沒有自己的伺服器，也沒有審核和上架。把檔案放到任何 https 的地方就好：

- 一個外掛：把檔案的網址給對方，在商店選「從網址安裝」。
- 好幾個：放一份目錄檔，對方訂閱以後，新的外掛和更新會自己出現。

```json
{ "chizu": "catalog", "name": "我的外掛", "desc": "平常用的小工具",
  "items": [{ "id": "my-water", "name": "喝水", "version": "1.0.0", "desc": "今天喝了幾杯。", "kinds": ["widget"], "url": "my-water.js", "sha256": "…" }] }
```

`url` 可以是相對路徑。寫了 `sha256`，下載的內容不一樣就不會安裝；開發者中心的「公布用的資料」會幫你算好。網站要允許跨來源讀取（GitHub Pages、Gist 的 raw 網址都可以）。

## 出錯的時候

- 說明書錯了，開發者中心會列出哪一格、怎麼改；程式錯了會標出那一行。
- `console.log` 印的東西在「寫外掛」下面和「紀錄」裡。
- 卡住超過 5 秒會被關掉再重開。連續當掉三次會先停用，芝芝的其他部分不受影響。
- 網路 20 秒沒回應算失敗，一次最多收 8 MB。一分鐘最多連 120 次、改 300 筆、問 AI 20 次。

## 從別的頁面使用芝芝

先到「開發者中心 › 連接」打開「讓別的頁面使用」。同一個網站的分頁、打開芝芝或嵌著芝芝的頁面可以這樣接：

```js
import { connectChizu } from 'https://你的芝芝網址/chizu/ext/client.mjs';
const chizu = await connectChizu({ name: '我的小工具', want: ['read', 'create'] });   // 第一次會在芝芝那邊問，要核對數字
await chizu.call('data.list', { kind: 'task', where: { status: 'todo' } });
await chizu.call('data.create', { kind: 'note', data: { title: '從外面寫的', markdown: '內容' } });
await chizu.call('tools.list', { q: '待辦' });  await chizu.call('tools.call', { name: 'create_task', args: { title: '買牛奶' } });
const stop = chizu.on((e) => console.log(e.type, e.kind, e.ids));                       // 內容有變動就會通知
```

電腦上的程式（支援 MCP 的 AI 用戶端、終端機、腳本）用 `tools/chizu-mcp`，說明在那個資料夾的 README。
