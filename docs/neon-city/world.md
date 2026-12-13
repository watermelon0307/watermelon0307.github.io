# 新霓市・世界引擎接口（world）

這份是「把新霓市剩下的內容做完」這一輪的共用合約：場所資料包、小遊戲、各個系統都照這裡的接口寫，彼此才接得起來。
模組基本接口（`H.apply` 的規則、`snap` 欄位）仍然看 `modules.md`；交互引擎的規則（9 種狀態、17 步檢查）看 `place.md`。

## 0. 原則（每個檔案都要守）

1. **改遊戲數值只走 `NeonWorld.apply / pay / earn`（底下就是 `H.apply`）**，一次結算一次呼叫，失敗就整筆不生效、把原因顯示給玩家。結帳、領獎、扣材料的按鈕按一次就鎖住。
2. **沒有假按鈕**：每個動作都要有實際效果（數值、背包、收藏、物件狀態、作品、進度）。還沒做的功能寫「開發中」並且不能點（`NeonWorld.SOON`），不可以放一顆按了只跳提示的按鈕。
3. **存檔**：模組自己的進度只放 `NeonWorld.store(id)`（底下是 `H.ext`，每個 id JSON 上限 60,000 字元；自己控制在 40,000 以內，舊資料要修剪）。重新整理後狀態要還在。
4. **霓幣 NC** 是遊戲內虛擬貨幣，不碰餘溫的虹幣或任何真實金錢；娃娃機、扭蛋、股票、福袋都只用 NC，沒有兌現，福袋內容固定。企業收入一定由訂單、成本、庫存、薪資、租金算出來，離線不會憑空生錢。
5. **年齡**：`snap.me.age` 不是 ≥ 18 的數字就當作可能未成年。新寫的內容**不放任何戀愛、曖昧、親密向內容**（NPC 關係只做朋友、同事、同學、鄰居、室友、家人、合作夥伴）；學生 NPC 一律未成年、只出現校園與日常話題。
6. 偶像系統不使用體重、節食、過度訓練；所有訓練可以休息或請假。工作評價不鼓勵連續不休息。寵物不因為沒登入而生病或死亡。灰線的解謎都發生在允許探索的虛構場所，不模擬闖入或破壞。鬼屋不血腥。
7. 文字用台灣繁體中文，口吻平實溫暖，像既有的 `place.js`（「你把棉被摺好、枕頭拍鬆，房間一下子清爽很多。」）。不寫「AI 生成」，對話是規則式的。
8. 程式風格跟既有模組一致：ES5 風格的 IIFE、`'use strict'`、`var`、不用箭頭函式和模板字串以外的新語法也可以（目標瀏覽器是近年的 iOS Safari／Chrome，但 Node `vm` 測試要能載入：**檔案頂層不可以用到 `document`**，要用的地方包在函式裡）。不引入任何外部函式庫、圖片或音檔；圖像用 emoji、inline SVG 或 canvas 程式繪製，聲音用 WebAudio 合成。原始碼不能有整行只有 `=======` 的行。可點的東西高度至少 44px。
9. 不改 `os/NeonCity.dc.html`、`place.js`、`catalog.js`、`ui.js` 和別人的檔案；只寫自己被指派的檔案。需要別人的東西就照這份合約呼叫，對方不存在時顯示「開發中」。
10. 每個檔案都要有測試：純規則測試放 `tools/neon-test/rules/<名稱>.test.js`（`node tools/neon-test/rules.js <名稱>`），瀏覽器測試放 `tools/neon-test/<名稱>.e2e.mjs`（用 `tools/neon-test/lib.mjs` 開頁面）。測試要真的跑過。

## 1. 檔案

| 檔案 | 全域 | 內容 |
|---|---|---|
| `os/neon/world.js` | `NeonWorld`（下面簡稱 `W`） | 核心：場所登記、載入器、事件、存檔、日曆、帳本、角色身分、UI 掛點、註冊成本體模組（id `world`） |
| `os/neon/venue.js` | `NeonVenue` | 場所畫面：這一帶的場所清單、場所內（2.5D 場景＋清單）、物件卡、共用行為（開關、換款式、貨架、收納、閱讀、拍照…） |
| `os/neon/scene.js` | `NeonScene` | 2.5D 等距場景：程式繪製、八方向行走、尋路、遮擋、NPC、晝夜天氣、裝修模式 |
| `os/neon/lib.js` | `NeonLib` | 圖鑑、作品、人生紀錄、相簿、計數器 |
| `os/neon/mini/kit.js` | `NeonMini.kit`、`NeonMini.load` | 小遊戲共用工具與載入器 |
| `os/neon/mini/<名>.js` | `NeonMini.<名>` | 小遊戲 |
| `os/neon/sys/<名>.js` | 各自的全域（見 §6） | 系統（NPC、手機、金融、職業…），用 `W.sys()` 掛進來 |
| `os/neon/w/<包>.js` | — | 場所資料包，用 `W.pack()` 登記 |
| `tools/neon-test/rules.js`、`fakehost.js`、`lib.mjs` | — | 測試共用（§8）：規則測試執行器、假本體、瀏覽器測試工具 |

載入順序：`<head>` 只載 `world.js`（在 `ui.js` 之後、其他模組之前，所以 `world` 是第一個登記的本體模組）。本體一出現（`init(H)`，**標題畫面就開始**——標題的「存檔與設定」要用到 `start.saves`），`world.js` 就自己依序載入 `lib.js`、`venue.js`、`mini/kit.js`、全部 `sys/*.js`（清單是 `W.BOOT`＝前三個＋`W.SYS`；`<script async=false>`：同時下載、照順序執行）。**檔案不存在就略過**（不是錯誤，記在 `W.bootInfo.missing`），全部有結果之後才算就緒、才跑 `W.ready` 的函式。`scene.js`、資料包、小遊戲用到才載。

- 還沒就緒時本體送來的 `life`／`load`／`day` 會先排隊，就緒後補送一次（`ready` 的函式先跑、再補送；中途又開新人生或讀檔，之前排的作廢）。`tick`／`arrive`／`act`／`apply` 不補。所以系統一定是「全部載完之後」才收到進城的事件。
- 系統的 `init(W, H)` 在自己那個檔案執行時就跑，**排在後面的系統那時還沒載入**；要用到別的系統（或 `NeonLib`、`NeonVenue`）的初始化請包在 `W.ready(function (W) { … })` 裡。
- 檔案頂層不能碰 `document`：`world.js` 在 Node `vm` 裡也載得起來（那時 `W.load` 走測試接縫 `window.NeonWorldCfg = { load: function (path) → true／false／Promise, boot: false 或 自訂清單 }`，正式頁面沒有這個物件）。

## 2. `NeonWorld`（world.js）

以下就是 `os/neon/world.js` 實際匯出的東西（`tools/neon-test/rules/world.test.js` 逐項測過）。

```js
W.v = 1; W.SOON = '開發中'; W.H            // 本體工具（本體出現、init 之後才有；之前是 null）
W.ready(fn) → Promise<W>                     // lib／venue／kit／sys 都載完（或確定沒有）後呼叫 fn(W)；已經好了就立刻呼叫。fn 可以不給，直接 await
W.isReady() → 布林 ; W.bootInfo → { ok: [檔名], missing: [檔名] } ; W.BOOT ; W.SYS（19 個 sys/*.js）
W.load(path) → Promise                       // 載 os/neon/ 底下的腳本，例如 W.load('w/core-a.js')。同一個路徑只載一次（失敗也只試一次）；
                                             // 檔案不存在或檔名不對（要是 a-z0-9_-/. 組成的 .js、不能有 ..）就 reject，不會變成全域錯誤
W.snap()                                     // = H.snap()（本體還沒出現時是 null）；W.inCity() → 是不是在城裡

// —— 存檔 ——
W.store(id, blankFn) → { id, get(), save() → 布林, reset(), size(), drop(), blank() }
   // get() 回傳可以直接改的物件（記憶體快取；第一次從 H.ext(id) 讀，沒有或不是物件就 blankFn()）；改完呼叫 save()。
   //   舊存檔缺的最上層欄位、型別不對的欄位（陣列／物件／數字／字串…）會用 blankFn() 的值補上。
   // save()：JSON 超過 58,000 字元（W.MAXLEN）就**拒絕**——印 console.warn、回傳 false，存檔裡留著上一次成功的內容，記憶體裡的資料不動。
   //   本體還沒出現、資料不能序列化也是 false。呼叫端要自己修剪舊資料（建議控制在 40,000 以內）。
   // reset() 回到空白並存檔；size() 目前的 JSON 長度；drop() 丟掉還沒存的修改（下次 get() 重新讀）。
   // 同一個 id 永遠拿到同一個 store 物件。id：^[a-z][a-z0-9.]{1,23}$（不合就丟錯），用自己系統的名字開頭。
   // 開新人生／讀檔：全部 store 的快取在事件轉送「之前」就清掉，所以 on('life') 裡 get() 到的已經是新的資料。
   // world 自己用的 id：'world'（帳本）、'w.core' 'w.alley' 'w.port' 'w.academy' 'w.green' 'w.sea' 'w.any'（物件狀態）；lib.js 用 'lib.' 開頭的。

// —— 事件 ——
W.on(evt, fn) → W ; W.off(evt, fn) → W ; W.emit(evt, data) → 叫到幾個聽眾     // 同步；fn(data, evt)；fn 出錯不影響別人（只印警告）
   // W.on('*', fn) 收到全部事件。
   // 本體事件原樣轉送：'tick' 'arrive' 'act' 'day' 'life' 'load' 'apply'，data = { snap, data }
   //   'apply'＝本體每一筆成功的結算（不管是誰做的），data.data = { src, fx }。W 自己結算時，這個通知會等帳本記好才轉送；
   //   聽眾在處理 'apply' 時又結算的那幾筆不再通知（不會繞圈）。world 模組自己永遠不搶事件（on 回傳 false）。
   // 引擎事件：'enter' {venue} · 'leave' {venue} · 'use' {venue, obj, act, fx} · 'buy' {venue, lines:[{id,n,price}], total}
   //           'spend' {amount, memo, src, bal} · 'earn' {amount, memo, src, bal} · 'mini' {name, mode, score, ok, work}
   //           'pack' {id, venues:[場所 id]}（一包登記完）· 'packs' {dist, files:[檔名]}（一區的資料包載完）
   //           'make' {kind, id, n} · 'coll' {id, n, cat, rare} · 'memo' {kind, text, day} · 'stat' {key, v, d} · 'lib.photo' {id, n, where} · 'lib.del' {what, kind, id}
   //           'meet' {npc} · 'life' 已被本體事件用掉，人生紀錄用 'memo'
   //           系統自己的事件用「系統名.」開頭，例如 'job.hired' {venue, job}、'quest.done' {id}

// —— 系統 ——
W.sys({ id, init: function (W, H) {}, on: function (type, snap, data) {}, ui: { 'bank.atm': function (ctx) {} } }) → 布林
   // id 重複的忽略（回傳 false、記在 W.problems）。init：登記當下本體已經在就立刻跑，否則等本體出現時跑（只跑一次；出錯只印警告）。
   // on 會收到全部本體事件（不會被別的模組吃掉；回傳值不看）；ui 裡的函式在登記當下就成為掛點。
W.sysList() → [id]

// —— UI 掛點（物件動作 → 系統畫面）——
W.ui.reg(name, fn) → 布林 ; W.ui.unreg(name) ; W.ui.has(name) ; W.ui.list() → [name]
   // 同一個名字先登記的算數（後來的回傳 false、記在 W.problems）。W.HOOKS＝§6 表上全部的名字（外加 'start.saves'）。
W.ui.open(name, ctx) → 有沒有開成功          // 掛點不存在或丟錯都是 false（呼叫端要顯示「開發中」）
   // ctx = { venue, obj, act, arg, snap, done: function (changed) {} }；沒給 snap／done 會自動補上（done 補成空函式）。
   // fn 自己用 NeonUI 畫畫面，結束時呼叫 ctx.done(true) 讓場所畫面重畫
W.ui.call(name, ctx) → 回傳值               // 掛點當函式用（例如問資料）；不存在或丟錯是 undefined

// —— 錢與數值 ——
W.apply(fx, memo, src) → { ok, err }         // H.apply 包一層（src 沒給是 'world'）：fx.coin 有變動就記帳本、發 'spend'/'earn'。失敗時 err 是本體的原因
W.pay(amount, memo, extraFx, src) ; W.earn(amount, memo, extraFx, src) → { ok, err }
   // amount：非負整數（0 可以，只套用 extraFx）；不是就 '金額不對'；單筆超過 5,000,000 是 '金額太大了'。
   // 一筆結算一次 H.apply。超過 20000 才拆：先確定總額付得起（'霓幣不夠'）、最後一筆（帶著 extraFx）H.check 通過，才開始動；
   //   前面幾筆只有霓幣（±20000）、最後一筆帶 extraFx；中途失敗會把已經動的幾筆退回去（src 加 ':undo'），整筆不生效。
   //   不管拆幾次，帳本只記一筆、'spend'/'earn' 只發一次。
W.can(fx) → { ok, err }                      // = H.check；fx.coin 超過單次上限時照總額判斷
W.ledger() → [{ day, hm, amt, memo, src, bal }]   // 最近 200 筆，新的在前（memo 最多 40 字，沒給就是「支出」「收入」；src 最多 24 字；bal＝這筆之後的餘額）
   // 不是經過 W 的霓幣變動（別的模組直接 H.apply、本體原本的行動）也會補記一筆 memo '其他收支'、只記一次：
   //   收到本體的 'apply' 時 src 是對方的 src，其他情況（下一次本體事件對帳時發現）是 'host'。
W.nc(n) → '1,280 NC'                         // 負數用「−」（U+2212）

// —— 日曆（遊戲內日期，新內容一律用這個，不用裝置日期）——
W.cal(snapOrDay) → { day, y, m, d, wd, wdName, season, doy, text }
   // 第 1 天＝市民元年 4 月 7 日星期一；每月天數照一般曆法（2 月固定 28 天、沒有閏年、一年 365 天）；y 從 1 開始、元旦換年（第 270 天＝市民2年 1月1日）
   // season：3–5 spring、6–8 summer、9–11 autumn、12–2 winter；wd 0=星期日；doy 一年裡的第幾天
   // text 例：'市民元年 4月7日 星期一'。本體的 snap.date／snap.season 也是照這個算的（市民元年記成 2049 年）。
W.cal.of(y, m, d) → 第幾天 ; W.cal.MLEN ; W.cal.WD      // 節慶在哪一天由 sys/news.js 管，不在這裡

// —— 場所 ——
W.pack(packId, def) → 布林                   // 資料包登記（見 §3）：items 進 NeonCatalog、txt、handlers、venues 與物件（照代號建索引）
   // 寫錯的地方會 console.warn（'[新霓市世界] …'）並記在 W.problems（字串陣列）：資料包／場所 id／物件代號／物品代號重複（都保留先登記的）、
   // dist 或 only 不認得、near 不是本體地點（或不在那一區）、代號格式或區碼不對、type／sprite／room 不認得、物件沒有動作、動作缺 id 或 label、
   // ui 掛點或 mini／模式不在表上、工作的 tasks 寫錯。對照表：W.DIST W.LOCS W.CODES W.TYPES W.SPRITES W.HOOKS W.MINIS。
W.venue(id) → 場所或 null ; W.obj(code) → 物件或 null（物件上有 .v＝所屬場所 id，場所上有 .pack）
W.venues(filter) → 陣列（filter：{ dist, near, cat }，都可以省略；只含已載入的包；dist '*' 的場所每一區都算，除非它的 only 不含那一區；near '*' 的每個地點都算）
W.here(snap) → 玩家現在站的地點看得到的場所（在靈網裡是空陣列） ; W.txt(key) → 字串（沒有是 ''） ; W.handler(kind, name) → 函式或 null
W.packs() → [packId] ; W.census() → { packs, venues, objs, acts, variants }   // 回報數量用：物件數與外觀變體數
W.loadDist(dist) → Promise<[實際載到的檔名]> ; W.loadAll() → Promise<[檔名]>
W.PACKS = { core: ['w/core-a.js', 'w/core-b.js', 'w/core-c.js'], alley: ['w/alley-a.js', 'w/alley-b.js', 'w/alley-c.js'],
            port: ['w/port-a.js', 'w/port-b.js', 'w/port-c.js', 'w/port-d.js'], academy: ['w/academy-a.js', 'w/academy-b.js', 'w/academy-c.js'],
            green: ['w/green-a.js', 'w/green-b.js', 'w/green-c.js'], sea: ['w/sea-a.js', 'w/sea-b.js', 'w/sea-c.js'],
            '*': ['w/home.js', 'w/street.js', 'w/transit.js', 'w/pets.js', 'w/festival.js', 'w/mochi.js', 'w/carry.js'] }
   // 檔案還不存在（載入失敗）就略過，不算錯誤。'*' 的包在進城後載；各區的包在玩家進城／抵達／讀檔時載那一區的（同一區只載一次），
   // 背包裡有目錄還不認得、代號是「區名.」開頭（例如 `core.xxx`）的物品時也會順便載那一區；W.openArea() 會等這一區載完才開畫面。
W.open(venueId, opt) → Promise ; W.openArea() → Promise    // 開場所畫面／這一帶的場所清單（交給 NeonVenue.open／NeonVenue.area；還沒有就開一張「開發中」說明）
W.soon(title, text)                          // 開一張寫明「開發中」、沒有任何按鈕的說明（給還沒接上的入口用）
W.roles.push(fn)   // fn(venueId, snap) → 'owner' | 'staff' | null；W.role(venueId, snap?) 取最高的，沒有就是 'visitor'
W.gates.push(fn)   // fn(venue, roomKey, snap) → '' 或 不能進的原因；W.gate(venue 或 id, roomKey, snap?) → 第一個原因或 ''

// —— 物件狀態（每區一個 store）——
W.st(code) → 這個物件的持久狀態（可直接改，改完 W.stSave(code) → 布林）
   // 第一次會用物件的 st 初始值＋每個 vars 的第一個選項補齊；舊存檔缺的鍵也會補
W.wst(distOrCodeOrVenueId) → 那一區的 store（{ get(), save(), … }，跟 W.store 一樣）
   // 分法：物件代號的區碼 NC→'w.core'、OL→'w.alley'、SP→'w.port'、BC→'w.academy'、GL→'w.green'、SS→'w.sea'，其餘（HM ST TR PT FS MO CR）→'w.any'；
   //       也可以給區的鍵（'core'…、'any'、'*'）或場所 id（照場所的 dist）。
   // 形狀：{ v: 1, st: { 物件代號: { 自訂狀態 } }, cd: { '代號:動作': 可以再做的絕對分鐘（W.T） }, cap: { '代號:動作': [第幾天, 今天做了幾次] },
   //         seen: { 場所 id: 1 }, tk: { 場所 id 或自訂鍵: 第幾天（例如當天買過票）或其他小資料 } }
   // W.st(code) 給的就是 get().st[code] 那個物件，所以 W.stSave(code) 和 W.wst(code).save() 是同一件事。
   // 存檔時自動修剪（記憶體裡的不動）：已經到期的 cd、不是今天的 cap、跟初始值一樣的 st 不寫進存檔。

// —— 小工具 ——
W.hash(str) → 32 位元整數 ; W.rng(seed) → 0–1 的函式（同一個種子每次一樣；seed 可以是字串或數字）
W.T(snap) 絕對分鐘（day*1440+min） ; W.hm(分鐘) → '08:05'（1440 是 '24:00'） ; W.pick(arr, rnd) ; W.nc(n)
```

本體模組身分：`world`（`W.M`）。

- 行動（在城裡、不在靈網時，最多 2 個）：「探索這一帶」開 `W.openArea()`，副標是這個地點的場所數（`3 個地方`／`附近還沒有場所`）；「手機」開 `NeonPhone.open()`（沒有 `NeonPhone` 就試 `phone.open` 掛點）。對方還不存在時副標是「開發中」，按了只開一張說明；還沒就緒時副標是「準備中…」。`acts()` 只讀現成的資料，沒有副作用。
- 城市選單：「城市百科」（掛點 `wiki.open`）、「存檔與世界設定」（掛點 `start.saves`）、「收藏與紀錄」（`NeonLib.open()`，這一列是後來加的）。掛點不存在時副標是「開發中」，按了只開一張說明，不改任何東西。

## 3. 場所資料包（`os/neon/w/*.js`）

```js
(function () {
  'use strict';
  var W = window.NeonWorld; if (!W) return;
  W.pack('core-a', {
    items: { 'core.perfume.rose': { n: '玫瑰香調', cat: '香氛', p: 120, keep: 0, use: null, desc: '…' } },   // 進 NeonCatalog；代號用「區碼.」開頭
    txt: { 'core.plaza.sculpture': '可以很長的閱讀內容…' },
    handlers: { CAN: {}, DYN: {}, POST: {}, OST: {}, VIS: {}, LAB: {} },   // 真的需要程式時才寫；名稱用「區碼.」開頭；語意同 place.js
    venues: [{
      id: 'core.mall', dist: 'core', near: ['霓虹國際百貨'],      // near：本體地點名稱（§3.4），玩家在那裡才看得到
      name: '虹光百貨', en: 'NEON MALL', cat: '購物', blurb: '七層樓的大型百貨。', hours: [10, 22], power: true,
      ticket: null,                                                // 或 { price: 180, n: '海洋館門票' }：當天第一次進去要買票
      rooms: [['1f', '1F 大堂'], ['2f', '2F 服飾']],              // 樓層／房間；沒有就一間
      objs: [ /* 物件，見下 */ ],
      jobs: [{ id: 'core.mall.clerk', n: '服裝店員', field: '生活服務', pay: 95, shifts: [[10, 14], [14, 18], [18, 22]],
               need: { skill: { design: 2 } }, tasks: [['work', 'shelf'], ['work', 'serve'], ['work', 'cashier']] }],   // pay＝時薪 NC；tasks＝[小遊戲, 模式]
      biz: null,                                                   // 或 { kind: 'tea', n: '可以經營' }：能租下來經營（§6 biz）
      npcs: [{ role: '店員', n: 2 }, { role: '顧客', n: 4 }]       // 常駐與來客，由 NeonNPC 產生
    }]
  });
})();
```

每個場所至少 6 個物件；每個物件至少 1 個有實際效果的動作，主要物件 2–5 個。規格書上列出的物件與功能要一一對得上（名稱照規格書）。

### 3.1 物件

```js
{ code: 'NC-ML-001', k: 'guide', room: '1f', name: '電子導覽屏', art: '🗺️', type: 'device', sprite: 'screen', size: [1, 1],
  desc: '顯示各樓層店鋪和今天的活動。', seats: 0, power: true, hours: null,
  st: { on: false },                                   // 自訂狀態的初始值（會存檔）
  vars: { color: [['w', '奶油白'], ['b', '霧藍']] },   // 可以換的款式／顏色／材質；目前選的存在狀態裡同名的鍵
  goods: ['cvs.water', 'core.x'],                       // 貨架上賣的東西（shop 動作用）
  actions: [ /* 動作 */ ] }
```

- `code`：`區碼-場所碼-三位數`，全城唯一。區碼：`NC` 霓虹中心、`OL` 舊巷、`SP` 星港、`BC` 瀾核、`GL` 灰線、`SS` 海堤、`HM` 住宅（從 `HM-101` 起）、`ST` 街道、`TR` 交通、`PT` 寵物、`FS` 節慶、`MO` 糯糯研究所、`CR` 隨身物品。場所碼 2–3 個大寫字母。
- `type`：`move scene furn device goods npc collect env create event biz puzzle`（同 place.js）。
- `sprite`（場景裡畫成什麼）：`bed sofa chair bench table desk counter shelf rack cabinet fridge stove sink machine vending screen tv pc terminal piano drum instrument easel plant tree flowerbed lamp streetlamp sign board door gate elevator stairs window bath toilet washer tank ride stall stage booth car train boat statue fountain mailbox bin crate rug mirror wardrobe toy pet book misc`。`size`：佔地格數 `[寬, 深]`，預設 `[1,1]`。
- `seats`：可以坐／躺幾個人（NPC 會占用；滿了就是「已被占用」）。
- 其他物件欄位（venue.js 實作）：`stText: { 鍵: [否, 是] 或 { 值: 文字 } }`（卡片上「現在：…」的寫法）、`ost`（OST 處理函式名，決定物件狀態）、`lock`／`lockWhy`（旗標沒解開＝未解鎖）、`aka: [規格書上的其他叫法]`（對照用，引擎不讀）。
- 場所額外欄位：`icon`（清單圖示）、`floor`／`wall`／`outdoor`（場景用）、`decor: true`（可以開裝修模式）、`whenWhy`（when 不符合時門口的說明）。`dist: '*'` 場所的物件狀態全城共用一份，冷卻／每日次數／拍照則每個地點各算各的。

### 3.2 動作

place.js 的欄位全部可用：`id label sub min ap needs{coin,inv,flag} fx cool cap hours always aux vis can dyn post lab soon log lockWhy`。世界引擎加的：

| 欄位 | 作用 |
|---|---|
| `role: 'staff' \| 'owner' \| 'visitor'` | 只有這個身分看得到（店員才有「補貨」、老闆才有「調整價格」） |
| `needs.skill: { cook: 5 }` | 技能等級不夠就變灰並寫原因 |
| `needs.st: { on: true }` | 物件狀態要符合（例如電視要先開） |
| `needs.item: '收藏代號'` | 要有這件收藏（門票、房卡） |
| `needs.adult: true` | 成年才可以（酒類等；不確定年齡就當未成年） |
| `set: { on: true }` / `toggle: 'on'` | 成功後改物件狀態 |
| `pick: 'color'` | 打開款式選擇（`vars.color`），選了就存起來；可以配 `needs`、`fx`（例如換床單花 10 分鐘） |
| `shop: true` 或 `shop: { title, goods: [...] }` | 開貨架：看商品 → 放進購物袋 → 結帳（一次 `W.pay`、電子收據、記帳本、發 `buy`） |
| `box: { cap: 20, cats: ['食材'] }` | 收納／取出：把背包的東西放進這個物件、之後再拿出來 |
| `read: 'txt 的鍵'` | 開閱讀畫面；`fx` 在讀完時結算（配 `cool: 'day'` 就是每天第一次有效果） |
| `mini: '小遊戲名', arg: { mode: '…' }, tiers: [[80, fx], [50, fx], [0, fx]]` | 開小遊戲；分數達到門檻拿對應的 `fx`（併進小遊戲最後那一次結算）。小遊戲不存在就是「開發中」 |
| `ui: '掛點名', arg: {…}` | 開系統畫面（§6 的掛點表）；掛點不存在就是「開發中」 |
| `talk: '店員'` | 跟這個場所的那個角色的 NPC 說話（`NeonNPC`） |
| `photo: { n: '中央廣場噴泉' }` | 拍一張照片進相簿（`NeonLib.album`），每天每個景點一張 |
| `coll: { id, n, cat, rare, story }` | 成功後解鎖圖鑑 |
| `memo: ['first.job', '第一次…']` | 成功後寫一筆人生紀錄（同一個鍵只記一次） |
| `go: '場所 id'` / `room: '房間鍵'` | 走到別的場所／樓層（不花時間；電梯、門、手扶梯用） |
| `sit: true` | 這個動作會讓角色坐下／躺下（場景動畫用；也讓 NPC 知道這是座位） |
| `emit: '事件名'` | 成功後 `W.emit(事件名, { venue, obj, act })` |
| `when: { season, m, d, fest, wx, hrs }` | 出現條件，可以寫在場所、物件或動作上：`season: ['winter']`、`m: [12, 1]`（月）、`d: [20, 31]`（日的範圍）、`fest: 'xmas'`（問 `NeonNews.fest(snap)`，沒有 `NeonNews` 時不成立）、`wx: ['rain']`、`hrs: [18, 24]`；列出的條件全部符合才出現。日期用遊戲內日曆 `W.cal` |

其他動作欄位：`aux: true`（輔助動作，不擋 busy／占用，不算進狀態原因）、`busy: 分鐘`（做完之後物件「使用中」這麼久）。處理函式簽名：`CAN(c,o,a)→''或原因`、`DYN(c,o,a,P)` 改 `P.fx`／`P.log`、`POST(c,o,a,P)`、`VIS(c,o,a)→布林`、`LAB(c,o,a)→文字`、`OST(c,o)→{k,why}或null`（`c`＝`NeonVenue.R.ctx`）。檢查順序：開發中→出現條件→停電→營業時間（`always` 略過）→門票→故障→旗標→成年→技能→收藏→物件狀態→使用中→座位→OST→動作時段→CAN→門禁→交談對象→冷卻→每日次數→已收進圖鑑→相簿滿→時間太晚→霓幣→材料→行動力→本體檢查。結帳一次最多 12 種、每種 30 個（本體單次上限），一次 `W.pay`。

`fx` 的單次上限見 `modules.md`（`min` ≤ 240、`en/food/mood` ±40、`skill` 每項 ≤ 60、`coin` ±20000…）。動作的 `min` 要合理：看一眼 1–5 分、用一次設備 5–30 分、一堂課或一班工作用系統自己的流程。

### 3.3 物價與數值參考

各區物價倍率照 `NeonCatalog.MULT`（霓虹中心 1.8、舊巷 0.85、星港 1.5、瀾核 1.35、灰線 0.65、海堤 1.25）；資料包裡寫的價錢是基準價，引擎顯示與扣款時自動乘上當區倍率。飲料約 12–40、簡餐 40–90、餐廳 120–400、門票 80–300、衣服 200–900、家具 300–6000。打工時薪 70–140，正職日薪 600–1400。

### 3.4 本體地點（`near` 只能用這些名字）

| 區（代號） | 地點 |
|---|---|
| 霓虹中心 `core` | 霓虹企業集團、霓虹國際百貨、雲端餐廳、Sky Garden、霓光設計館、空橋咖啡、頂樓天台 |
| 舊巷 `alley` | 舊巷夜市、二手服裝店、薄荷咖啡館、轉角冰室、毛茸茸寵物屋、外送站、生活診所 |
| 瀾核 `academy` | 新霓科技大學、記憶檔案館、瀾核科技總部、ZERO 仿生實驗室、全息設計中心、虛擬現實體驗館、天穹觀測站 |
| 星港 `port` | 星港劇院、霓虹之星選秀館、星港演唱會場、Aurora 錄音室、時尚秀場、STARLIGHT 經紀公司、藝人休息室 |
| 灰線 `green` | 灰線舊車站、午夜古董店、無名書庫、舊時光遊戲廳、灰線電台、謎語咖啡館、鏡像迷宮 |
| 海堤 `sea` | 海月沙灘、新霓水族館、星海天文台、浪花文創市集、海堤度假酒店、月光摩天輪、海堤植物園 |
| 任何區 | 我的家（`near: ['我的家']`，`dist: '*'`） |

`dist: '*'` 且 `near: ['*']` 的場所（街道、車站設施）在每個地點都出現；可以再用 `only: ['core', 'sea']` 限定哪幾區。

## 4. `NeonVenue`（venue.js）與 `NeonScene`（scene.js）

```js
NeonVenue.area()                 // 這一帶：列出目前地點的場所（營業狀態、身分、有沒有去過）
NeonVenue.open(venueId, opt)     // 進場所：預設 2.5D 場景（NeonScene），可切換清單；點物件 → 角色走過去 → 物件卡
NeonVenue.card(code)             // 直接開某個物件的卡
NeonVenue.R                      // 純規則：R.ctx(snap, venue) · R.check(c, o, a) · R.state(c, o) · R.plan(c, o, a) · R.run(c, o, a) → { ok, err }
NeonVenue.shop(ctx)              // 共用貨架／購物袋／結帳（系統也可以叫）
// 場所畫面還要做到（細節見 world-systems.md §1）：
//  - 價格一律是 基準價 × 當區倍率 × W.mod('price', { dist, venue, item, cat })，四捨五入到整數、最少 1
//  - 把 W.decorOf(venueId, roomKey, snap) 回傳的東西（買來的家具、寵物…）併進場景和清單：點了叫它的 card()，裝修模式移動叫它的 move(x, y, rot)
//  - 資料包物件在裝修模式被移動後的位置存在該區的 store（tk['pos:' + venueId + ':' + roomKey] = { code: [x, y, rot] }），下次進來照這個位置
//  - 只有玩家是 owner 的場所，或場所資料寫了 decor: true（住宅）才能開裝修模式
```

規則和 `place.js` 是同一套語意（9 種狀態、同樣的檢查順序），由 `venue.js` 自己實作、不去改 `place.js`，再加上 §3.2 的欄位。物件狀態、冷卻、每日次數存在每區各自的 store（`w.core`、`w.alley`…、`w.any`）。

```js
NeonScene.mount(el, model, cb) → { update(model), walkTo(code) → Promise, setMode('play' | 'decor'), destroy() }
   // model = { w, h, floor: 'wood|tile|grass|sand|stone|metal|carpet', wall: true, light: { night, wx, season },
   //           objs: [{ code, name, art, sprite, x, y, w, h, rot, tone, tint, seats }], npcs: [{ id, n, look, x, y, doing }],
   //           me: { x, y, av, gear: [] }, exits: [{ x, y, n, to }] }
   // cb = { onObj(code), onNpc(id), onExit(to), onMove(code, x, y, rot) /* 裝修模式 */ }
NeonScene.layout(venue, roomKey, saved) → model 的 w/h/objs/exits     // 沒有指定座標的物件自動排位，結果固定
NeonScene.path(grid, from, to) → [[x, y], …]                           // A*，八方向
```

## 5. `NeonLib`（lib.js）與小遊戲

```js
NeonLib.open()                               // 入口：四本冊子（圖鑑、作品、人生紀錄、相簿）與目前的數量
NeonLib.coll.add(id, { n, cat, rare, from, story }) → 是不是新的 ; .has(id) ; .get(id) ; .list(cat) ; .count(cat) ; .open(cat) ; .err
   // rare：普通 精緻 稀有 特殊 季節限定 活動限定（NeonLib.RARES）；cat：料理 古董 玩偶 飾品 家具 服裝 票券 海洋 植物 寵物 郵票 印章 唱片 節慶 感官 其他（NeonLib.CATS）
   // 不認得的 cat／rare 當成「其他」「普通」。id：^[a-z0-9][a-z0-9_.:-]{0,47}$（大小寫都可以），一定要有 n；n 24 字、from 16 字、story 100 字以內。
   // 已經有了回傳 false（不算錯誤、資料不會被蓋掉）；資料不對或放滿了也是 false，原因在 coll.err。list 給 [{ id, n, cat, rare, day, from, story }]，照取得先後。
NeonLib.works.add(kind, { n, data, score, where }) → id 或 null ; .get(id) ; .list(kind) ; .count(kind) ; .full(kind) ; .del(id) ; .rename(id, n) ; .open(kind) ; .err
   // kind：song garment painting pixel nail bracelet bouquet photo recipe design game product magazine sticker itabag plush perfume jewelry sand bonsai script stage（NeonLib.KINDS：鍵→中文名）
   // data 要小（JSON ≤ 1,500 字元，用參數或筆畫點列，不存點陣圖）；每種最多 30 件，滿了要玩家自己刪舊的。存不了回傳 null、works.err 寫原因。
   // id＝'種類.流水號'（例如 'song.3'），刪掉之後號碼不重用。get／list 給 { id, kind, n, data, score（0–100 整數或 null）, where, day }（副本；list 新的在前）。
NeonLib.life.add(kind, text, onceKey) → 有沒有記下來 ; .list() ; .count() ; .open()
   // 人生紀錄；kind：住所 工作 學業 創作 旅行 朋友 城市 節慶 成就（NeonLib.LIFE；不認得的歸「城市」）。text 60 字以內。
   // onceKey 相同的只記第一次。最多 300 則，舊的會被擠掉。list 給 [{ day, min, hm, kind, text }]，舊的在前。
NeonLib.album.add({ n, where, who, tone }) → id 或 null ; .get(id) ; .list() ; .count() ; .full() ; .del(id) ; .svg(photo) ; .open() ; .err
   // 最多 200 張；滿了回傳 null（err 寫原因），不會偷偷丟掉舊照片，玩家要自己在相簿裡刪。n 一定要有（20 字以內）。
   // tone 決定縮圖的色調與構圖：dawn day dusk night neon sea green snow rain warm indoor（沒給就照拍的時候是白天或晚上）。
   // 縮圖是程式畫的 inline SVG（.svg(photo) → 字串；同一張每次畫出來一樣），不存圖片。list 給 [{ id, day, min, hm, n, where, who, tone }]，新的在前。
NeonLib.stat.inc(key, n) → 加完的數字 ; .max(key, v) → 留比較大的 ; .get(key) ; .all()
   // 計數器（任務、成就用）；key：^[a-z0-9][a-z0-9_.:-]{0,39}$，最多 600 個鍵（超過的不記、印警告）；數字留到小數兩位。key 不對回傳 0。
```

- 存檔拆成很多個 `W.store`，每個都不會超過 40,000 字元：`lib.coll`、`lib.coll1`…`lib.coll5`（圖鑑分片，每片 30,000 字元，全部最大尺寸也放得下 700 件以上）、`lib.w.<種類>`＋`lib.w.<種類>.b`（每類作品兩個、各 15 件）、`lib.life`、`lib.album`、`lib.stat`。
- 事件：`'coll' {id, n, cat, rare}`、`'make' {kind, id, n}`、`'memo' {kind, text, day}`、`'stat' {key, v, d}`、`'lib.photo' {id, n, where}`、`'lib.del' {what, kind, id}`。
- `lib.js` 用 `W.sys({ id: 'lib' })` 登記，**不登記 §6 表上的掛點**（`life.archive`、`album.open`、`works.open`… 由各系統自己登記，裡面呼叫 `NeonLib.*.open()`）。它只記東西，不改任何遊戲數值，也不會自己幫你記（要記人生紀錄、計數的系統自己呼叫）。還沒進城（標題畫面）時 `coll`／`works`／`life`／`album` 的 `add` 都不會記。

小遊戲：`os/neon/mini/<名>.js`，登記 `NeonMini.<名> = { v, modes: { 鍵: { n, sub } }, open, R }`。

```js
NeonMini.load(name) → Promise                  // kit.js 提供；沒有這個檔案就 reject
NeonMini.<名>.open({ H, mode, where, order, arg, reward: function (score) { return fx; }, onDone: function (res) {} }) → { close, state }
   // res = { ok: true, score: 0–100, mode, work: 作品 id 或 null, id: 產物的物品代號或 null, n } 或 { ok: false }
   // 最後「完成」那一步用一次 W.apply(合併 材料＋成品＋reward(score)) 結算；中途離開什麼都不扣
NeonMini.kit   // sheet(o) 開畫面 · stage(el, w, h) 可縮放的舞台 · drag(el, cb) 指標拖曳 · beep(kind) 合成音效 · finish(o) 結算畫面 · score 工具 · orderMatch 工具
```

舊有的 `toast`（烤吐司）和 `drink`（飲品）已經在頁面上，`mini: 'toast'`／`'drink'` 可以直接用（它們的 `open` 參數照 `minigames.md`）。

每個模式都要有鍵盤／點按也能完成的操作方式、「快速完成」（照技能和精力算一個中等分數，拿得比認真玩少），以及給測試用的 `data-k` 屬性。小遊戲與模式：

| 檔案 | 模式 |
|---|---|
| `nail` | `free` 自由設計、`order` 接客人的單 |
| `bracelet` | `bracelet` 手鏈、`necklace` 項鍊、`keyring` 鑰匙圈、`charm` 手機吊飾 |
| `bouquet` | `bouquet` 花束、`vase` 插花、`wreath` 花環 |
| `paint` | `free` 自由繪畫、`pixel` 像素畫、`number` 數字填色、`graffiti` 塗鴉 |
| `fashion` | `design` 服裝設計、`outfit` 穿搭、`show` 時裝秀 |
| `daw` | `song` 作曲編曲、`mix` 混音、`cover` 專輯封面 |
| `rhythm` | `tap` 音遊、`dance` 舞蹈、`drum` 電子鼓、`vocal` 音準、`piano` 琴鍵、`metro` 節拍 |
| `cook` | `bento` 便當、`cake` 蛋糕、`cookie` 餅乾、`pancake` 鬆餅、`crepe` 可麗餅、`takoyaki` 章魚燒、`sandwich` 三明治、`choco` 巧克力、`ginger` 薑餅屋、`rice` 家常菜 |
| `cafe` | `latte` 拉花、`icecream` 冰淇淋、`shaved` 雪花冰、`cotton` 棉花糖、`popcorn` 爆米花、`juice` 果汁氣泡飲、`cocoa` 熱可可 |
| `work` | `cashier` 收銀、`shelf` 補貨陳列、`serve` 接待、`files` 文件整理、`data` 數據整理、`plan` 需求排序、`slides` 簡報、`mail` 分揀包裹、`clean` 清潔、`pack` 包裝 |
| `puzzle` | `sudoku` 數獨、`blocks` 方塊、`match` 消消樂、`merge` 合成 |
| `mystery` | `jigsaw` 拼圖、`cipher` 圖形密碼盤、`gears` 齒輪、`mapdiff` 地圖比對、`restore` 修復拼合、`melody` 音樂謎題、`maze` 迷宮 |
| `arcade` | `claw` 娃娃機、`ring` 套圈圈、`fishtoy` 釣玩具、`toss` 投擲、`kart` 碰碰車、`retro` 復古街機、`capsule` 扭蛋（固定清單、不重複） |
| `photo` | `shoot` 攝影、`booth` 拍貼機、`itabag` 痛包、`journal` 手帳、`cover` 雜誌封面 |
| `sensory` | `slime` 史萊姆、`squish` 慢回彈、`water` 水聲、`tap` 敲擊、`brush` 刷掃、`fidget` 指尖玩具 |
| `garden` | `pot` 種植照護、`bonsai` 盆景生態瓶、`sand` 沙雕、`kite` 放風箏 |
| `stage` | `lines` 台詞、`audition` 試鏡、`light` 舞台燈光、`runway` 走秀 |
| `tech` | `code` 程式謎題、`debug` 除錯、`pc` 電腦配置、`robot` 機器人編輯、`map` 地圖編輯 |
| `board` | `dice` 擲骰桌遊、`gomoku` 棋盤、`cards` 紙牌、`soup` 海龜湯 |
| `pet` | `play` 玩耍、`groom` 梳毛、`bath` 洗澡、`hatch` 孵化 |

## 6. 系統與 UI 掛點

資料包的 `ui:` 只能用這張表裡的名字；系統要把自己那一列的掛點全部做出來。

| 系統檔 | 全域 | 做什麼 | 掛點 |
|---|---|---|---|
| `sys/npc.js` | `NeonNPC` | 市民名冊、日程與位置、座位占用、關係（熟悉、信任、默契、親近、共同經歷）、聊天話題、送禮、邀約、共同回憶 | `npc.card` `npc.list` `npc.invite` |
| `sys/phone.js` | `NeonPhone` | 手機外殼（桌面、通知、主題）、設定、時鐘（等一下） | `phone.open` |
| `sys/money.js` | `NeonMoney` | 錢包帳本、銀行（存提款、貸款、帳單）、證券交易所（虛構股票）、郵局寄件 | `bank.atm` `bank.counter` `bank.loan` `bank.bill` `bank.biz` `stock.board` `stock.trade` `stock.report` `wallet.open` `post.send` `post.stamp` |
| `sys/housing.js` | `NeonHousing` | 七種住宅、看房、簽約、搬家、家具訂購配送、裝修模式、智慧家居、水電 | `home.listings` `home.model` `home.contract` `home.move` `home.smart` `home.decor` `furn.order` `home.util` |
| `sys/career.js` | `NeonCareer` | 求職（履歷、投遞、面試、錄取、試用、正式）、班表與上班流程、發薪、升職、請假、離職 | `job.board` `job.apply` `job.clock` `job.desk` `job.meeting` `job.hr` |
| `sys/biz.js` | `NeonBiz` | 開店創業、每日營運（訂單、成本、庫存、薪資、租金）、員工、企業階段 | `biz.register` `biz.manage` `biz.stock` `biz.price` `biz.hire` `biz.counter` |
| `sys/school.js` | `NeonSchool` | 入學、課表、上課、作業、考試、社團、校園祭、升學畢業、語言學院 | `school.enroll` `school.board` `school.class` `school.homework` `school.exam` `school.club` `school.fest` `school.library` `school.vote` |
| `sys/idol.js` | `NeonIdol` | 試鏡、簽約、練習生、月末評估、出道、回歸、巡演；辦演唱會與當觀眾 | `idol.audition` `idol.contract` `idol.schedule` `idol.train` `idol.eval` `idol.debut` `idol.comeback` `concert.plan` `concert.ticket` `concert.enter` `concert.merch` |
| `sys/studio.js` | `NeonStudio` | 作品發行：歌曲專輯與榜單、服裝品牌與時裝秀、同人周邊與攤位、畫展、雜誌 | `works.open` `music.release` `music.chart` `brand.manage` `brand.show` `doujin.print` `doujin.booth` `art.submit` `art.exhibit` `mag.edit` |
| `sys/tech.js` | `NeonTech` | AI 研究模擬、遊戲開發與發行、科技公司、機器人、電腦配置、VR 入口 | `tech.research` `tech.gamedev` `tech.release` `tech.robot` `tech.pc` `tech.vr` `tech.patent` `tech.health` |
| `sys/cases.js` | `NeonCases` | 支線：行李牌上的名字、遺失的行李箱、不存在的第七區、幫忙尋找遺失的相機；NPC 委託；線索板 | `case.board` `case.clue` `case.talk` `quest.npc` `lost.found` |
| `sys/guide.js` | `NeonGuide` | 市民服務中心七步、新手任務十五步、任務日誌（日常、每週、探索、收藏…）、成就、城市百科 | `guide.open` `guide.center` `wiki.open` `quest.log` |
| `sys/start.js` | `NeonStart` | 新人生設定（世界模式、人生起點、家庭背景、天賦抽卡、初始技能）、市民身分證、入城演出 | `id.card` `start.modes` `start.gov` |
| `sys/news.js` | `NeonNews` | 新霓日報（每天 8–12 則，部分真的改變世界）、十二個節慶（照遊戲日曆）、行事曆與日程、天氣 | `news.open` `cal.open` `fest.info` `fest.stall` `wx.open` |
| `sys/social.js` | `NeonSocial` | ANGEL.NET 動態（NPC 貼文對應真的發生的事、自己發文）、NEON MESSAGE、通話（腳本式）、城市論壇 | `social.feed` `social.post` `msg.open` `call.open` `forum.open` |
| `sys/life.js` | `NeonLife` | 人生檔案、年度回顧、人生階段、傳承、相機與相簿、手帳、離線模式 | `life.archive` `album.open` `diary.open` `camera.shoot` `life.review` |
| `sys/pets.js` | `NeonPets` | 寵物與幻想寵物：孵化、照顧、玩具、服裝、散步、相簿、圖鑑 | `pet.home` `pet.shop` `pet.park` `pet.dex` |
| `sys/travel.js` | `NeonTravel` | 酒店住宿、遊樂園（門票、手環、印章）、水族館圖鑑、渡輪／機場／高鐵旅行、旅遊相簿 | `hotel.desk` `hotel.room` `park.gate` `park.ride` `park.stamp` `aqua.dex` `trip.plan` `trip.go` `trip.desk` |
| `sys/mall.js` | `NeonMall` | 線上商城與配送、二手出售、禮物包裝、試衣間、衣櫃裝備（隨身物品顯示在角色上） | `mall.open` `mall.sell` `gift.wrap` `fit.room` `gear.open` |

手機 App：系統在 `init` 裡用 `NeonPhone.app({ id, n, icon, sub, open: fn, badge: fn, order })` 登記；`NeonPhone.open(appId)`、`NeonPhone.notify({ app, text })`。

`NeonNPC`（別的系統會用到的）：
```js
NeonNPC.get(id) → { id, n, age, adult, job, home, work, traits, likes, look, tier }   // tier：core job res
NeonNPC.at(venueId, snap) → [npc]（同一個人同一時間只會在一個地方）; NeonNPC.where(id, snap) → { dist, venue, doing }
NeonNPC.staff(venueId, role, snap) → npc 或 null ; NeonNPC.seatTaken(code, snap, seats) → npc 或 null
NeonNPC.rel(id) → { met, fam, trust, sync, close, mem } ; NeonNPC.bump(id, { fam, trust, sync, close }, 原因) ; NeonNPC.remember(id, 文字)
NeonNPC.card(id) ; NeonNPC.talk(id, { venue }) ; NeonNPC.known() → [id]
```

## 7. 這一輪不做、要老實寫出來的

這一輪實際做完與沒做完的清單見 `status.md`。

- **遊戲內外賣（NEON FOOD）**：12/05 使用者把新霓市的虛擬外賣刪掉過，要重做之前先問，這一輪不做。
- 手繪角色立繪與八方向點陣圖集、每個場所專屬的美術、錄製的音樂與人聲、雲端存檔、真正的語音視訊通話：沒有素材與伺服器，改用程式繪製、合成音效、本機多存檔與匯出、腳本式通話。
- 「現實一秒＝遊戲一分鐘」的即時時鐘：本體的時間是照行動推進的，這一輪維持這樣，另外提供「等一下」讓時間過去。
- NPC 對話是規則式的（照個性、心情、關係、地點、記得的事），不呼叫語言模型。

數量一律報兩個數字：真的做了行為並測過的「物件數」，以及由顏色、材質、款式參數產生的「外觀變體數」。

## 8. 測試

```
node tools/neon-test/rules.js [檔名關鍵字…] [-v]     # 規則測試：跑 tools/neon-test/rules/*.test.js（Node vm，不用瀏覽器）；有失敗就以非 0 結束
node tools/neon-test/<名稱>.e2e.mjs                   # 瀏覽器測試（Playwright＋Chromium 已經裝好；自己開 127.0.0.1 隨機埠的靜態伺服器，390×844）
```

**規則測試**：`tools/neon-test/rules/<名稱>.test.js` 寫成 `module.exports = async function (t) { … }`。

- `t.section(名稱)`、`t.ok(條件, 說明)`、`t.eq(實際, 應該, 說明)`（比 JSON 字串）、`t.throws(fn, 說明)`
- `t.world(opts)`：做一個假的新霓市並載好 `os/neon/world.js`（`opts.files` 可以再列要載的檔案，例如 `['os/neon/lib.js', 'os/neon/sys/money.js']`）；`t.fake`＝`require('./fakehost.js')`
- `t.read(相對路徑)`、`t.simp(文字)`（找出常見的簡體字）、`t.lint(相對路徑)`（`'use strict'`、沒有整行 `=======`、沒有簡體字）、`t.root`

**假本體** `tools/neon-test/fakehost.js`：`makeWorld(opts)` 給一個假的 `window`（真的 `NeonCatalog`、真的 `NeonUI` 接在假 DOM 上、照 `os/NeonCity.dc.html` 抄的 `NeonHost`；**全域沒有 `document`**）。

- `opts`：`coin day min ap en food mood fans clues`、`dist`（`'core'`…）、`loc`（序號或地點名稱）、`home`、`age`（預設 24；`null`＝沒有年齡）、`skills: { cook: 5 }`（等級）或 `skill`（經驗值）、`attr inv flags items rep ext opt`、`scr: 'title'`、`host: 'late'`（先不裝本體，之後 `w.mount()`）、`boot`（預設 `false`＝不自動載 lib／venue／sys；`true`＝照 `W.BOOT` 從硬碟載；也可以給清單）、`files`、`verbose`
- 回傳 `w`：`w.window`、`w.H`、`w.W`（NeonWorld）、`w.L`（NeonLib）、`w.state`（本體狀態，可以直接改）、`w.load(相對路徑)`、`w.fire(type, data)`、`w.nextDay(n)`、`w.newLife(over)`、`w.travel(dist, loc)`、`w.setMin(m)`、`w.reload()`（同一份存檔、全新的 window，照樣載同樣的檔案再送 `load`）、`w.mount()`、`w.flush()`（等微任務：`W.load`、`H.travel`、`H.sleep` 之後用）、`w.acts()`／`w.menu()`（跟本體一樣的行動列與選單）、`w.saveData()`
- 紀錄：`w.applied`（每一次 `H.apply` 的 `{ fx, src }`）、`w.warns`／`w.errors`（console）、`w.logs`、`w.toasts`、`w.feeds`、`w.refreshed`
- 畫面：`w.ui.count()`、`w.ui.title()`、`w.ui.text()`、`w.ui.rows()` → `[{ title, sub, right, dis, el }]`、`w.ui.click(文字)`、`w.ui.close()`、`w.ui.closeAll()`、`w.ui.top()`（最上層的假 DOM 元素，可以 `querySelectorAll`）
- 其他匯出：`fxErr(fx)`（只看格式與單次上限，合格回傳 `''`）、`hostCheck`、`DIST`、`SKILLS`、`FX_KEYS`、`skillLv`、`travelMin`…

**瀏覽器測試** `tools/neon-test/lib.mjs`：

- `openCity({ age = 24, coin, seed, quiet, name, gk, dist, init })` → `{ browser, ctx, page, base, errors, warns, missing, close(), finish(T) }`：寫入市民資料（`go: 1`）、進城、等 `NeonWorld.isReady()`。`coin`／`seed`（`day min dist loc inv flags ext…`）會改存檔後重新讀檔。
- `env.errors`：沒接住的錯誤、`console.error`、本站 4xx／5xx。還沒寫好的檔案（`os/neon/sys/`、`w/`、`mini/`、`venue.js`、`lib.js`）回 404 不算錯誤，記在 `env.missing`。
- `checks(名稱)` → `T.section／T.ok／T.eq／T.summary()`；`await env.finish(T)` 關瀏覽器、印結果、以結束碼離開。
- `act(page, 名稱)`（點故事面板上的行動）、`acts(page)`、`clickRow／clickBtn／clickChip(page, 文字)`（最上層 NeonUI 畫面）、`rows(page)`、`sheetText／sheetTitle／sheetCount(page)`、`closeAll(page)`
- `snap(page)`、`apply(page, fx, src)`（照單次上限拆成很多次 `NeonHost.apply`，只用來準備情境）、`reload(page, { quiet })`（重新整理後按「繼續」）、`quiet(page)`（其他模組不再收到 tick／arrive／act；重新整理後要再呼叫）、`dismissEncounters(page)`、`shot(page, 名稱, 資料夾)`、`startServer(root)`、`waitCity(page)`、`wait(ms)`

**資料包**（範例：`os/neon/w/street.js`，五個場所、每一種行為都用過）：

```
node tools/neon-test/packlint.js [os/neon/w/<包>.js …]   # 不用瀏覽器：欄位、代號、near、type/sprite、掛點、小遊戲、fx 上限、商品、txt、文字長度、禁用字眼；印場所／物件／動作／外觀變體數；有錯誤以 1 結束
node tools/neon-test/packwalk.mjs os/neon/w/<包>.js        # 真的瀏覽器：每個場所每個房間每張物件卡，能按的簡單動作按一次；NEON_SHOTS=截圖資料夾
node tools/neon-test/rules.js venue                         # 場所引擎的規則測試
```

截圖和紀錄不要放進 repo（`shot` 預設放在 `NEON_SHOTS` 或系統暫存資料夾）。
