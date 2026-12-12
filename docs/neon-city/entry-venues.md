# 新霓市（NeonEntry.html）・可以走進去的場所

`os/NeonEntry.html` 入城後的生活遊戲：在家以外，六個行政區的每個場所都做成**可以走進去的像素室內**。
場所、物件、動作全部是資料（`os/neon/e/p-<區>.js`），由場所引擎（`os/neon/e/venue.js`）畫出來、執行、存檔。

| 檔案 | 內容 |
|---|---|
| `os/neon/e/venue.js` | 場所引擎：室內畫面、走路、物件卡、動作結算、物件狀態、存檔、背包物品 |
| `os/neon/e/sprites.js` | 像素物件素材（程式繪製，原創） |
| `os/neon/e/mini.js` | 共用小遊戲（10 種） |
| `os/neon/e/venue.css` | 介面樣式 |
| `os/neon/e/p-center.js` … `p-seawall.js` | 六個行政區的資料包 |

## 資料包格式

```js
(window.NEON_PACKS = window.NEON_PACKS || []).push({
  did: 'harbor',                         // 區代號：center alley academy harbor green seawall
  items: {                               // 這個資料包會給玩家的背包物品
    'hb.lightstick': { n: '應援棒' },
    'hb.latte': { n: '拿鐵', eat: { hunger: 6, mood: 6 } }   // 有 eat 才能在背包「使用」，每項 -40～40
  },
  venues: [ /* 場所 */ ]
});
```

物品代號：`<區縮寫>.<英文>`（`ce.` `al.` `ac.` `hb.` `gr.` `sw.`），小寫英數與底線。
已經存在、可以直接用的物品：`snack` 零食、`ingredient` 食材、`ticket` 咖啡館招待券、`drink` 飲料。

### 場所

| 欄位 | 說明 |
|---|---|
| `id` | 區內唯一，`[a-z0-9_]` |
| `n` | 名稱（繁中） |
| `en` | 英文大寫標籤，例：`STARPORT AGENCY` |
| `sub` | 一行說明（列表上顯示，30 字內） |
| `desc` | 進門時的描述（1～2 句） |
| `open` | `[開, 關]` 小時；關門超過午夜寫 26（=凌晨 2 點）；全天 `[0, 24]` |
| `fee` | 入場費 N¥（可省略） |
| `w` | 室內寬度 480～1000（預設 640）。高度固定 270，地板從 y=214 開始 |
| `theme` | 見下 |
| `sign` | 牆上的霓虹字（英文大寫，12 字內，可省略） |
| `npc` | 店員、路人：`[{ n: '名字・職稱', x, lines: ['…', '…'], hours: [開, 關] }]`（最多 3 位；都是朋友向，不寫戀愛） |
| `objs` | 物件（5～9 個） |

`theme`：

| 欄位 | 值 |
|---|---|
| `wall` `wall2` | 牆色、牆下半部／腰牆色（#RRGGBB） |
| `floor` | `wood` `tile` `carpet` `concrete` `stone` `grass` `sand` `metal` `water` |
| `fc` | 地板主色 |
| `trim` | 踢腳板、邊框色 |
| `light` | `warm` `cool` `neon` `dim` |
| `outdoor` | `true`：沒有牆，畫天空與遠景（公園、廣場、海邊） |
| `deco` | 牆面花紋：`plain` `stripe` `brick` `panel` `tile` `wood` `glass` |

### 物件

| 欄位 | 說明 |
|---|---|
| `id` | 場所內唯一 |
| `n` | 名稱 |
| `k` | 素材種類（見下表） |
| `x` | 左邊座標（0 ～ 場所寬 − 物件寬）；物件之間盡量不要重疊太多 |
| `y` | 只有牆面物件需要（上緣座標）；不寫就用預設 |
| `w` `h` | 可省略（用預設大小）；可以在預設的 0.5～2 倍之間調整 |
| `c` `c2` | 主色、輔色（#RRGGBB） |
| `txt` | 只有 `neon`、`screen`、`menu` 用：上面顯示的英文大寫字（10 字內） |
| `code` | 物件編號，例：`AG-001` |
| `desc` | 一句介紹 |
| `states` | 物件狀態名稱，例：`['關閉', '運轉中']`（第一個是初始狀態）；動作用 `set` 改 |
| `dirt` | `true`：會越用越髒（卡片顯示清潔度，每用一次 −8%），要有一個 `clean: true` 的動作 |
| `acts` | 2～4 個動作 |

### 動作

```js
{ t: '製作拿鐵', m: 15, cost: 60, earn: 0,
  fx: { mood: 6, hunger: 4 },                 // energy hunger mood hygiene，每項 -40～40；寫 100 是「回滿」
  need: { st: { energy: 20 }, item: { 'hb.ticket': 1 }, flag: 'hb_contract', noflag: 'x', hour: [9, 18], skill: { music: 3 }, state: 1 },
  take: { 'hb.ticket': 1 }, give: { 'hb.latte': 1 },
  skill: { music: 1 },                        // 技能經驗：見下方技能代號
  flag: { hb_contract: 1 },                   // 進度旗標：[a-z0-9_]，數字或 1
  set: 1,                                     // 把物件狀態改成第 1 個；'toggle' 在兩個狀態間切換
  clean: true,                                // 清潔度回滿
  daily: 1,                                   // 每天最多做幾次（賺錢、拿東西的動作一定要寫）
  msg: ['結果文字一', '結果文字二'],           // 隨機挑一句
  game: { id: 'timing', label: '拉花', rounds: 3 },  // 小遊戲（見下）
  go: 'wear',                                 // 'wear' 衣櫃、'photo' 攝影棚、'starlight' 星途、'estate' 房產、'transit' 交通
  ex: 'happy' }                               // 角色表情：smile happy laugh think serious sleepy x22a（吃東西）
```

- `m`：花的遊戲時間（0～240 分鐘）。`cost`：花的錢；`earn`：賺的錢（打工、比賽獎金；一次最多 3000，而且一定要 `daily`）。
- `need` 不合就按不下去，卡片上會寫原因。`need.state` 是「物件要在第幾個狀態」。
- 有 `game` 時：先玩小遊戲，分數 0～100。`earn`、正的 `fx`、`skill` 照分數打折（最少 40%）；`give` 只有過關（分數 ≥ `pass`，預設 60）才給。中途離開什麼都不扣。
- 不能有「按了只出現一句話、什麼都沒變」的動作：至少要花時間、改狀態、改數值、給／拿物品、或開小遊戲／畫面其中一項。

技能代號：`music` 音樂、`dance` 舞蹈、`act` 演技、`cook` 料理、`art` 美術、`photo` 攝影、`code` 程式、`biz` 商業、`read` 學識、`garden` 園藝、`craft` 手作、`work` 工作、`style` 時尚、`sport` 運動。

### 小遊戲（`game.id`）

| id | 玩法 | 設定 |
|---|---|---|
| `rhythm` | 3～4 軌節奏點擊 | `bpm` 80～150、`len` 秒數 15～40、`lanes` 3 或 4、`title` |
| `timing` | 游標來回跑，停在亮區 | `rounds` 3～5、`zone` 亮區寬 0.08～0.25、`speed` 0.6～1.6、`label` 名稱、`verb` 按鈕字 |
| `claw` | 夾娃娃：移動爪子再放下 | `prizes`：獎品名稱 3～6 個、`tries` 2～4 |
| `cashier` | 收銀找零 | `goods`：`[['飯糰', 35], …]` 4～8 項、`customers` 2～4 |
| `quiz` | 選擇題 | `qs`：`[['題目', ['甲', '乙', '丙'], 正確序號], …]` 至少 5 題、`pick` 3～5 |
| `simon` | 記住順序再照按 | `pads`：4 個按鈕名稱、`rounds` 3～7 |
| `memory` | 翻牌配對 | `pairs` 4～8 |
| `sort` | 把東西放進對的分類 | `bins`：2～4 個分類、`items`：`[['寶特瓶', 0], …]` 至少 8 項、`n` 6～12 |
| `craft` | 一步步選配方，照客人的單做 | `steps`：`[['杯型', ['小杯', '中杯', '大杯']], …]` 2～5 步、`order` true／false、`name` 成品名稱 |
| `puzzle` | 3×3 滑塊拼圖 | `title` |

### 素材種類（`k`）

地上的物件（底部貼地，預設寬×高）：

`counter` 櫃檯 90×52、`register` 收銀台 70×56、`shelf` 商品貨架 70×110、`bookcase` 書櫃 70×120、`case` 玻璃展示櫃 70×100、`fridge` 冰箱／冷藏櫃 46×110、
`vending` 販賣機 44×104、`atm` ATM 40×92、`kiosk` 觸控終端 34×84、`arcade` 街機 46×100、`claw` 娃娃機 52×110、`booth` 拍貼機／電話亭 60×120、`gate` 閘門 60×56、
`table` 桌子 70×34、`desk` 書桌／辦公桌（含螢幕）80×46、`chair` 椅子 22×40、`stool` 高腳椅 18×30、`sofa` 沙發 96×44、`bench` 長椅 80×28、`bed` 床 110×40、
`piano` 鋼琴 80×56、`drum` 爵士鼓 60×50、`guitar` 吉他（立架）20×56、`mic` 麥克風架 16×70、`speaker` 音箱 30×60、`stage` 舞台 160×20、`lightrig` 燈架 30×110、`camera` 腳架相機 30×80、
`rack` 衣架 70×80、`mannequin` 人台 30×100、`mirror` 立鏡 34×100、`easel` 畫架 40×80、`plant` 盆栽 28×56、`tree` 樹 60×150、`flowers` 花圃 70×26、`tank` 水族箱 100×80、
`stove` 爐台 60×50、`oven` 烤箱 46×60、`sink` 水槽 54×50、`washer` 洗衣機 46×56、`locker` 置物櫃 60×110、`crate` 木箱 40×36、`cart` 推車 50×44、
`robot` 機器人 36×70、`server` 伺服器機櫃 46×120、`telescope` 望遠鏡 36×70、`lamp` 路燈 16×150、`fountain` 噴水池 110×60、`statue` 雕像 40×110、`board` 公告板 60×90、
`umbrella` 遮陽傘 70×100、`swing` 鞦韆 70×100、`slide` 溜滑梯 90×80、`boat` 小船 140×50

牆上的物件（要給 `y`，預設 y 寫在括號）：

`screen` 大螢幕 120×60（y40）、`poster` 海報 34×46（y50）、`window` 窗 90×70（y40）、`wshelf` 牆架 70×30（y60）、`clock` 時鐘 24×24（y30）、
`neon` 霓虹字 100×24（y24）、`painting` 畫框 60×44（y50）、`map` 地圖 80×54（y46）、`menu` 菜單板 70×44（y40）

## 存檔

放在人生存檔（`nnc.citizen.v1` 的 `life.vs`）：每個物件的狀態、清潔度、使用次數，每個動作今天做了幾次，小遊戲最佳分數，進度旗標。
開新人生就重來。背包物品放在 `life.inv`，名稱由資料包的 `items` 登記。

## 檢查

`node tools/neon-test/entry-packlint.mjs os/neon/e/p-harbor.js`：檢查格式、範圍、重複代號、素材種類、小遊戲設定、物件位置。

## 引擎規則（venue.js 實作）

- 進場：要在營業時間內；有 `fee` 的一天只收一次。走進去算 5 分鐘。
- 物件卡：編號、狀態、清潔度、使用次數、最佳分數；每個動作寫出花的時間、錢、會得到什麼、今天用了幾次；不能做的寫原因。
- 結算順序：檢查條件 → （小遊戲）→ 扣錢 → 賺錢（照分數）→ 時間流逝 → 數值 → 用掉物品 → 給物品（過關才給）→ 技能 → 旗標（過關才設）→ 狀態 → 清潔度 → 使用次數、每日次數。
- 有 `states` 的物件，如果動作同時有 `need.state`、`set`、`daily`（例如植物生長），**同一個物件一天只能前進一階**。
- 清潔度低於 20%（髒污 ≥ 80）時，心情加成打五折。
- NPC：每天可以聊一次（10 分鐘、心情 +3、熟悉度 +10）；只有朋友向台詞。
- 背包：資料包 `items` 裡有 `eat` 的物品在手機「背包」可以「使用」。

## 測試

- `node tools/neon-test/entry-packlint.mjs os/neon/e/p-*.js`：資料包格式檢查。
- `node tools/neon-test/venue.e2e.mjs`：瀏覽器實測（每個場所都打開、每個不用小遊戲的動作都按一次並確認有改到東西、條件不合按不下去、十種小遊戲、存檔、背包、直式畫面）。
