# 新霓市・跨系統接口與補充

接在 `world.md` 後面讀。這裡寫的是各個系統（`os/neon/sys/*.js`）、資料包與世界引擎之間互相呼叫的名字。
呼叫別人的東西之前一律先檢查存不存在（`window.NeonMoney && NeonMoney.bill`），不存在就走自己的簡單作法或顯示「開發中」。

## 1. 世界引擎的補充（world.js／venue.js）

```js
// 修正值：世界模式、天賦、新聞事件、裝備…都用這一個機制影響數值
W.mods.push(function (key, ctx) { return 數字或 null; });
W.mod(key, ctx) → 所有提供者回傳值的乘積（沒有人回就是 1），結果限制在 0.25–4
   // key 與 ctx：'price' { dist, venue, item, cat } 買東西的價格 · 'sell' { cat } 賣出價 · 'wage' { venue, job } 薪水
   //            'rent' { dist } 房租 · 'xp' { skill } 技能經驗 · 'crowd' { venue } 人潮 · 'sector' { id } 股票類股 · 'fans' {} 粉絲成長
   // W.apply 會把 fx.skill 的每一項乘上 W.mod('xp', { skill })（四捨五入、不超過本體上限）；場所的貨架價格會乘上 W.mod('price', …)

// 場景裡由系統擁有的東西（買來的家具、寵物、來作客的人…）
W.decor.push(function (venueId, roomKey, snap) {
  return [{ code, name, art, sprite, size, tone, rot, x, y, card: function () {}, move: function (x, y, rot) {} }];
});   // 場所畫面把這些併進場景和清單：點了叫 card()；裝修模式移動時叫 move()（沒有 move 就不能移動）
W.decorOf(venueId, roomKey, snap) → 合併所有提供者的結果（同一個 code 只留第一個）

// 場所與物件的出現條件（節慶、季節限定）
when: { season: ['winter'], m: [12, 1], d: [20, 31], fest: 'xmas', wx: ['rain'], hrs: [18, 24] }
   // 寫在場所或物件上；列出的條件全部符合才出現。日期用遊戲內日曆 W.cal；fest 問 NeonNews.fest(snap)
```

固定的名字：

- 住宅的場所 id：`home.rooms`（家裡，房間鍵 `bed` 臥室、`living` 客廳、`kitchen` 廚房餐廳、`bath` 浴室、`studio` 工作室、`balcony` 陽台）、`home.share`（公寓公共設施）。既有的「我的家」（`place.js`）維持原樣。
- hook 新增：`start.saves`（存檔管理；標題畫面和城市選單都會開）。
- 行動的花費慣例：時間和精力是主要成本；一整段的班、一堂課、一段訓練用 `ap: 1`，小動作 `ap: 0`。一次結算的 `min` 不超過 240，不能跨過 24:00（超過就要拆成兩段或請玩家明天再來）。

## 2. 各系統提供給別人的函式

| 系統 | 函式 | 說明 |
|---|---|---|
| `NeonStart` | `mode()` → `{ id, n }`；`talent()` → `{ id, n }` 或 null | 世界模式與天賦；效果用 `W.mods` 提供 |
| `NeonNews` | `fest(snap 或 day)` → `['xmas']`；`today()` → 今天的新聞；`cal.add({ day, hm, n, src, key })`、`cal.del(key)`、`cal.list(day)` | 節慶、新聞、行事曆（班表、課表、預約都往這裡登記）；新聞事件的效果用 `W.mods` 提供 |
| `NeonMoney` | `bill.add({ key, n, amt, due, src, auto })`、`bill.list()`；`bank()` → `{ open, save, loan, credit }`；`stock.price(id, day)` | 帳單由這裡統一催繳與扣款（付了發 `bill.paid`，逾期發 `bill.late`）；沒有 `NeonMoney` 時各系統自己在 `day` 事件用 `W.pay` 扣 |
| `NeonCareer` | `jobs()` → `[{ venue, job, title, since }]`；`history()` | 目前的工作與經歷（履歷、貸款額度、人生檔案會讀） |
| `NeonSchool` | `status()` → `{ school, program, term, gpa, grad: [] }` | 學籍與學歷 |
| `NeonHousing` | `home()` → `{ type, n, dist, rooms: [鍵], rent }` | 目前的住宅 |
| `NeonBiz` | `list()` → `[{ id, n, venue, kind, stage }]` | 自己的店與公司 |
| `NeonIdol` | `status()` → `{ stage, n, fans }` | 演藝身分 |
| `NeonStudio` | `releases(kind)` → 已發行的作品 | 歌曲、服裝、同人、畫作的發行紀錄 |
| `NeonMall` | `gear()` → `[{ slot, id, n }]`；`deliver({ items: [[id, n]], day, memo })` | 身上裝備（場景會畫出來）；統一的包裹配送（家具、印刷品、網購都走這裡，隔天到） |
| `NeonPets` | `list()` → `[{ id, n, kind, look }]` | 寵物 |
| `NeonLife` | `stage()` → `{ id, n }` | 人生階段 |
| `NeonCases` | `active()` → 進行中的事件 | 支線 |
| `NeonSocial` | `post({ who, text, kind, ref })` | 別的系統把真的發生的事發到 ANGEL.NET（發行新歌、開店、節慶…） |
| `NeonNPC`、`NeonPhone`、`NeonLib`、`NeonVenue`、`NeonScene`、`NeonMini` | 見 `world.md` | |

## 3. 系統事件（`W.emit`）

`job.hired` `{ venue, job }` · `job.shift` `{ venue, job, hours, score, pay }` · `job.paid` `{ amt }` · `job.promo` `{ title }` · `school.enrolled` · `school.class` `{ course }` · `school.exam` `{ score }` · `school.grad` · `home.moved` `{ type }` · `biz.opened` `{ id }` · `biz.day` `{ id, profit }` · `idol.stage` `{ stage }` · `music.released` `{ id }` · `brand.released` `{ id }` · `bill.paid` `{ key }` · `bill.late` `{ key, days }` · `quest.done` `{ id }` · `case.step` `{ id, step }` · `case.done` `{ id, ending }` · `fest.start` `{ id }` · `news.day` · `pet.new` `{ id }` · `trip.done` `{ id }` · `npc.msg` `{ npc, text, kind }` · `npc.rel` `{ npc, level }`

新手任務、成就、人生紀錄、ANGEL.NET 都是聽這些事件和引擎事件（`enter` `use` `buy` `mini` `make` `coll` `spend` `earn`）來記錄的，所以事情真的發生時一定要發。

## 4. 手機 App 的歸屬

App 的 id 以 `phone.js` 保留的清單為準（見它的說明）；每個系統在 `W.ready` 裡用 `NeonPhone.app()` 登記自己的 App。沒有人登記的 App 在桌面上顯示「開發中」。NEON FOOD（外賣）這一輪固定是「開發中」。
