# 新霓市小遊戲：烤吐司、飲品調製

檔案：

| 檔案 | 內容 |
| --- | --- |
| `os/neon/mini-toast.js` | 共用工具（`NeonMini._kit`）、`mini` 模組（存檔延伸區、重新註冊成品）、烤吐司小遊戲 `NeonMini.toast` |
| `os/neon/mini-drink.js` | 飲品調製小遊戲 `NeonMini.drink`（**要在 `mini-toast.js` 之後載入**，共用它的工具） |
| `tools/device-test/neon-mini.test.js` | 單元測試（純規則、上限、存檔延伸區、竄改過濾、重新整理後重新註冊） |
| `tools/neon-test/mini.e2e.mjs` | 瀏覽器整套流程測試（Playwright，390×844 截圖） |

載入順序：`ui.js`、`catalog.js`、`host.js` 之後，依序 `mini-toast.js` → `mini-drink.js`。
兩個檔案都不碰 `localStorage`、不碰 NeonCity 的 React 狀態；所有數值變化都經過 `H.apply(fx, '新霓市小遊戲')`。

---

## 呼叫方式（給場所模組）

```js
if (window.NeonMini && NeonMini.toast) {
  NeonMini.toast.open({
    H: NeonHost,               // 必填
    where: 'home',             // 'home' 或店名（例如 '巷口烤吐司'）
    order: null,               // 有客人點單時傳入，見下面
    supply: undefined,         // 可省略：'self' 用背包材料／'pay' 付材料錢／'shop' 店家出材料
    min: undefined,            // 可省略：做一份花的分鐘數（預設吐司 15、飲品 8；0–200）
    onDone: function (res) { … }
  });
} else {
  // 顯示「尚未開放」的停用按鈕，不要放一顆按了沒反應的按鈕
}
```

`NeonMini.drink.open(o)` 參數完全一樣。

`open()` 回傳 `{ close(), state }`；`close()` 會走「要離開嗎？」確認，不會扣任何東西。

### `supply` 預設

| 情況 | 預設 | 說明 |
| --- | --- | --- |
| `where: 'home'` | `self` | 扣背包裡的材料；材料不夠的選項會停用並寫「背包裡沒有」 |
| 店裡且有 `order` | `shop` | 打工／經營：店家出材料，不扣也不收錢 |
| 店裡沒有 `order` | `pay` | 自己買來做：依當區物價（`NeonCatalog.price`）付材料錢，霓幣不夠時按鈕停用 |

### `order`

```js
order: {
  want: '草莓果醬厚切吐司，烤到金黃',          // 顯示給玩家看的一句話（最多 60 字）
  spec: { … }                                 // 可省略；有 spec 才會逐項對單
}
```

吐司 `spec`（每一項都可省略，沒寫的不比對）：

| 鍵 | 例 | 說明 |
| --- | --- | --- |
| `bread` | `'thick'` 或 `'bread.thick'` | 麵包：`white` `wheat` `brioche` `thick` `croissant` |
| `done` | `'golden'` | 烘烤：`light` 淺烤／`golden` 金黃／`dark` 深烤（看實際烤出來的分級） |
| `spread` | `'strawberry'`、`''` | 醬料：`butter` `strawberry` `blueberry` `choco` `honey` `savory`；空字串＝不抹醬 |
| `tops` | `['strawberry','banana']` | 配料：`strawberry` `blueberry` `banana` `cheese` `egg` `tomato` `choco`（要每種都有放） |

飲品 `spec`：

| 鍵 | 例 | 說明 |
| --- | --- | --- |
| `base` | `'oolong'` 或 `'tea.oolong'` | 茶底：`jasmine` `oolong` `butterfly` `berry` `black` `coffee` |
| `milk` | `'oat'`、`''` | 奶：`fresh` `oat`；空字串＝不加奶 |
| `sugar` | `5`、`'半糖'` | 甜度：0／3／5／7／10 分或「無糖、微糖、半糖、少糖、全糖」 |
| `ice` | `'less'`、`'少冰'` | 冰塊：`none` 去冰／`light` 微冰／`less` 少冰／`normal` 正常冰 |
| `adds` | `['coconut']`、`[]` | 配料：`coconut` `pearl` `agar` `berry`（集合要完全一樣；空陣列＝不加料） |

### `onDone(res)`

視窗關掉時呼叫**剛好一次**：

```js
{ ok: true, id: 'toast.k3x9a0b', name: '草莓果醬厚切吐司', score: 87,
  match: true,            // 有 spec 才有 true/false，沒有單是 null
  action: 'deliver',      // 'deliver' 交給客人／'eat' 當場吃掉／'bag' 放進背包
  recipe: false }         // 這次有沒有同時收藏配方
{ ok: false }             // 中途離開或還沒完成
```

`action: 'deliver'` 只在有 `order` 時出現；報酬（工資、小費）由呼叫端依 `score`／`match` 自己用 `H.apply` 發，小遊戲不發錢。

---

## 流程

**烤吐司（6 步）**：麵包 → 烘烤 → 抹醬 → 配料 → 擺盤 → 完成

- 烘烤：按「開始烘烤」看麵包慢慢變色，在想要的熟度按「取出」；也可以按「自動烤到剛好」烤到選好的熟度（分數較低）。烤過頭會焦。
- 抹醬：在畫面上用手指（或滑鼠）抹，只算抹在麵包上的部分；有「均勻抹開」。
- 配料：從下面的碗拖到吐司上（最多 10 片）；點選後可旋轉、兩指旋轉、刪除。
- 擺盤：盤子與裝飾。
- 完成：交給客人（有單時）／當場吃掉（可搭配背包裡的飲品）／放進背包；可勾「同時收藏食譜」。

**飲品調製（7 步）**：杯子與茶底 → 奶 → 甜度與冰塊 → 配料 → 倒入 → 搖杯與封膜 → 完成

- 倒入：按住「倒」（或按住杯子）倒到刻度線（80%）；倒太滿會溢出扣分；有「自動倒好」。
- 搖杯：按住搖到量表滿格；再封膜、插吸管。
- 完成同上，收藏時分類是「配方」。

第一步會列出「背包裡的吐司／飲品」（可以直接吃掉）和「收藏的食譜／配方（n／30）」：先列最新 5 份，可以「顯示全部收藏」；每份有「照著做」（帶入全部選項）和「刪掉」（要再按一次「確定刪掉？」，用 `itemsDel` 從收藏拿掉）。做法已經找不到的舊收藏只能刪掉。

所有「完成」按鈕都先用 `H.check(fx)` 檢查，不能做的會停用並寫原因；按下後立刻鎖住，`H.apply` 失敗會把錯誤顯示給玩家並停在完成頁，不會前進、不會重複給東西。

---

## 分數與效果

吐司總分 100 = 烘烤 40 + 抹醬 25 + 配料 20 + 擺盤 15。
飲品總分 100 = 倒入 50 + 搖杯 30 + 收尾（封膜、吸管）20。
有單時：吐司 `手藝 × 0.5 + 符合比例 × 50`，飲品 `手藝 × 0.4 + 符合比例 × 60`。

分數 ≥ 88 是「招牌」，吐司名字前面加「招牌」，吃起來心情多一點。飲品的分數不影響吃下去的效果（只看配方）。

成品吃下去的效果（`food`／`mood`／`en`／`min`）都在 ±40 以內，價格與材料費都在 `H.check` 的上限內（單元測試列舉全部組合驗證）。

---

## 成品、代號與存檔

- 成品代號：`toast.` / `drink.` 後面接配方雜湊（7 碼），同一份配方永遠同一個代號；用 `NeonCatalog.add()` 註冊（不能覆蓋既有代號）。
- 收藏：`items` 加一筆 `{ id: 'recipe.<成品代號>', cat: '食譜' | '配方', from, note }`，同一份配方只收一次。
- 收藏上限：本體的共用收藏全部最多 300 筆（所有模組共用），所以吐司食譜（`recipe.toast.*`）、飲品配方（`recipe.drink.*`）各最多 **30 份**（`NeonMini._kit.FAVCAP`）。滿了時「同時收藏」和「收藏這份」會變灰並寫「收藏滿了（最多 30 份），先在第 1 步刪掉一份」，不會擋到其他模組的收藏獎勵。
- `H.ext('mini')` 格式（只存自訂成品，讓重新整理後能重新註冊）：

```js
{ v: 1,
  t: [ { i: 'toast.k3x9a0b', n: '草莓果醬厚切吐司', p: 58, u: { food: 20, mood: 6, min: 10 },
         c: { …做法… }, a: 3 /* 第幾天 */, f: 1 /* 已收藏 */ }, … ],   // 吐司
  d: [ … ] }                                                          // 飲品
```

- `t`、`d` 各最多 40 筆；超過時淘汰「背包裡也沒有」的最舊一份。收藏過的做法（共用收藏裡還有 `recipe.<代號>`）一律不淘汰；因為收藏最多 30 份，一定有沒收藏的可以淘汰（只有存檔被竄改時才會退而淘汰最舊的，維持 40 筆內）。
- 讀取時會重新驗證（代號格式、名字），效果 `u` 一律重新限制在 ±40、時間 ≤60 分鐘，竄改過的資料不會變成加錢。
- `mini` 模組在 `init`、`load`、`life` 事件時重新註冊所有成品，重新整理後名字、效果不會不見。
- 「減少動態」跟隨系統 `prefers-reduced-motion`：自動烘烤直接到位、杯子不搖晃、水流不抖動。本模組沒有另外的裝置設定（沒有用到 `H.opt`）。

---

## 測試

```sh
node tools/device-test/neon-mini.test.js           # 單元測試
node tools/device-test/run.js                      # 全部裝置測試（含上面這支）
node tools/neon-test/mini.e2e.mjs                  # 瀏覽器整套流程（需要 Playwright）
NEON_SHOT_DIR=/某個資料夾 node tools/neon-test/mini.e2e.mjs   # 截圖輸出位置
```

e2e 用自己的靜態伺服器（port 0），擋掉所有非 127.0.0.1 的請求；檢查沒有橫向溢出、按鈕至少 44px、底部按鈕在畫面內、沒有 pageerror。

---

## 還沒做（不放假按鈕）

- 成品拍照分享、兩指縮放畫面。
- 蛋糕、便當等其他料理小遊戲。
- 場所模組的入口（家裡料理台、烤吐司店、奶茶店）由場所模組自己接；`NeonMini` 不存在時呼叫端顯示「尚未開放」。
