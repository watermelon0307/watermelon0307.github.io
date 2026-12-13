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

---

## 新的小遊戲工具 kit.js

`os/neon/mini/kit.js`（`NeonMini.kit`）把每個小遊戲都要有的東西做成一個外殼：選模式 → 說明卡（要花多少時間／行動力／材料、可能拿到什麼、開始前先檢查付不付得起）→ 玩（暫停、聲音、離開）→ 結算卡 → **唯一一次結算**。小遊戲檔只要寫「模式的說明」和「玩法控制器」。烤吐司、飲品（上面幾節）維持原樣，不受影響。

- 世界引擎 `world.js` 會自動載入 kit.js；每個小遊戲是 `os/neon/mini/<名>.js`，第一次用到才載：`NeonMini.load('work').then(function (g) { g.open({ … }); })`，或一步到位 `NeonMini.kit.open('work', { … })`。檔案不存在就 reject（訊息「沒有這個小遊戲：名字」）。`NeonMini.has(名, 模式)` 查已載入的小遊戲有沒有這個模式。
- 改數值只在最後做一次：花費＋成品＋技能經驗＋呼叫端的 `reward(分數)`＋門檻獎勵合成**一份** fx，先 `NeonWorld.can`、再 `NeonWorld.apply(fx, 備註, 'mini')`（沒有世界引擎就用 `H.check`／`H.apply`）。失敗時結算卡寫原因，什麼都不扣。中途離開也什麼都不扣，`onDone` 收到 `{ ok: false }`。
- 每個模式都有「快速完成」：不用操作，分數＝40＋4×技能等級（最高 75；精力低於 30 扣 10、低於 15 再扣 10），技能經驗減半。
- 自己的紀錄（最佳分數、次數、解鎖、自訂成品）存在 `'mini2'`（有世界引擎用 `NeonWorld.store('mini2')`，沒有就用 `H.ext('mini2')`）。`kit.best(名, 模式)`、`kit.plays(名, 模式)`、`kit.unlock(名, 鍵)`／`kit.unlocked(名, 鍵)`、`kit.mem(名).get()／.set(物件)`（小遊戲自己的小資料，最多 1,200 字元）。

### def 的格式

```js
NeonMini.kit.define('名字', {            // 名字＝檔名（小寫英數，最多 16 字）→ NeonMini.名字 = { v, title, modes, open(o), R, def }
  title: '給玩家看的名稱', kick: 'NEON MINI · …', sub: '選模式那一頁的副標', icon: '🎮',
  modes: {
    模式鍵: {                             // 小寫英數與底線
      n: '名稱', sub: '一句話', icon: '🧾',
      how: ['玩法第一句', '第二句', …],    // 說明卡「怎麼玩」；一定要有
      min: 30, ap: 0,                     // 會花的時間（0–240 分鐘）、行動力（0–3）
      cost: { coin: 20, inv: { 'bread.white': 1 } },   // 會花的霓幣、材料；也可以是 function (ctx) → 同樣的物件
      skill: 'biz',                       // 練到的技能：'biz'、['cook', 'craft'] 或 { cook: 0.7, craft: 0.3 }
      xp: 12,                             // 滿分時的技能經驗（不寫＝分鐘 × 0.4，4–40）；照分數打折、快速完成減半、難度每高一級 +15%
      tiers: [[80, { mood: 4 }], [40, { mood: 2 }]],   // 門檻獎勵：拿「分數達到的最高那一檔」
      gain: '說明卡「可能拿到」多寫的一句', work: 'painting',   // work＝這個模式會存哪一類作品（NeonLib.KINDS 的鍵；那一類滿了，說明卡會先提醒）
      levels: 3, levelNames: ['新手', '熟手', '老手'], lv: function (ctx) { return 1; },   // 難度；arg.level 有給就用它
      lock: function (ctx) { return ''; },   // 回傳文字＝現在不能玩的原因（清單和說明卡會顯示，按鈕變灰）
      make: function (ctx) { return 控制器; }
    }
  },
  R: { … }                                // 純規則（出題、算分），掛在 NeonMini.名字.R，Node 測試直接用
});
```

- `make(ctx)` 的 `ctx`：`{ name, mode, def, arg, level, where, order, H, snap, skill（技能等級）, en, best, plays, reduced, seed, rnd, kit }`。`ctx.rnd` 是有種子的亂數（`rnd()`、`rnd.int(a, b)`、`rnd.pick(陣列)`、`rnd.shuffle(陣列)`、`rnd.sample(陣列, n)`、`rnd.chance(p)`），同一個種子題目一樣。
- 控制器：`{ mount(stageEl, api), keys?, quick?(ctx, 預設分數) → 分數或結果, pause?(是否暫停), auto?(品質 0–1), destroy() }`。`keys` 可以是 `{ 鍵: 函式 }` 或 `function (鍵, 事件)`（回傳 `false`＝這個鍵不處理）。
- `api`：`done(結果)`（只有第一次有效）、`setHud(文字)`、`say(文字, 'ok' | 'bad')`、`progress(0–1, 快沒了)`、`beep('tap' | 'ok' | 'bad' | 'tick' | 'win')`／`beep('note', 頻率, 秒)`、`rnd`、`reduced`、`w`、`h`（遊戲區可以用的寬高）、`timer(毫秒, onTick, onEnd)`、`loop(fn(dt))`、`after(毫秒, fn)`、`on(目標, 事件, fn)`（這四個會跟著暫停、關閉自動停掉）、`clock()`（扣掉暫停的已玩毫秒）、`paused()`、`ctx`、`kit`。
- 結果：`{ score（0–100）, text?, parts?: [[名稱, 值]], item?: { id, n: 數量 }（進背包）或 { id, unique: true, name, cat }（進收藏）（成品，可以是陣列，最多 4 樣；帶 def: { n, cat, p, keep, use, desc } 會登記成自訂成品）, work?: { kind, n, data }（結算成功後存進 NeonLib.works；kind 要是 NeonLib.KINDS 的鍵，data 的 JSON 不超過 1,500 字元）, coll?: { id, n, cat }（圖鑑）, fx?（另外要加的變化）, out?（原樣帶回給 onDone） }`。
- `open(o)` 的 `o`：`{ mode, arg: { level, … }, where, order: { want, spec }, reward(分數, { quick, level, mode }) → fx, tiers, min, ap, cost（蓋掉模式的花費）, memo, seed, onDone(res) }`，回傳把手 `{ close(), state, ctl }`（開不了回傳 `null`；一次只能開一個）。`onDone` 的 `res`：`{ ok: true, score, mode, work, id, n, name, quick, level, grade, ms, out? }` 或 `{ ok: false }`。
- 共用元件（都已經處理好 44px、鍵盤、減少動態）：`kit.el`、`kit.btn`、`kit.ibtn`、`kit.chips`、`kit.opt`／`kit.opts`、`kit.palette`、`kit.grid`、`kit.meter`、`kit.bar`、`kit.keypad`、`kit.stage`＋`kit.canvas`（可縮放的舞台和畫布）、`kit.drag`（指標拖曳）、`kit.dnd`（拖到目標，或先點東西再點目標）、`kit.timer`、`kit.style(id, css)`。算分：`kit.score.accuracy／timing／speed／blend／order`；對單：`kit.orderMatch(order, made, opt)`。
- 樣式的 class 請用自己的前綴（kit 用 `nk-`、工作任務用 `nkw-`）；`wk-` 已經被網站另一套樣式用掉了，不要用。
- 每個能按的東西都要有 `data-k`（測試用它找元素）。目標區（`data-zone`）裡面如果還有自己的按鈕，在那顆按鈕加 `data-nodrop`。

### 完整範例（一個模式，41 行）

```js
// os/neon/mini/demo.js —— 範例：九宮格裡亮哪一格，就點哪一格
(function () {
  'use strict';
  var K = window.NeonMini.kit, N = 12, LIMIT = 20000;          // 一局 12 題、最多 20 秒
  // 純規則放在 R（不碰畫面，Node 測試也能跑）：同一個種子出同一串題目，而且不會連續兩次同一格
  var R = { gen: function (rnd) { var out = [], last = -1; while (out.length < N) { var c = rnd.int(0, 8); if (c !== last) { out.push(c); last = c; } } return out; } };
  function make(ctx) {
    var seq = R.gen(ctx.rnd), i = 0, hit = 0, over = false, api, grid;
    function draw() { grid.updAll(); api.setHud('第 ' + Math.min(i + 1, N) + '／' + N + ' 格　點對 ' + hit); }
    function end() {
      if (over) return; over = true;
      // 分數 0–100：正確率為主，夠快（9 秒內）再加分。done 只會被外殼接受一次，結算也只有那一次
      api.done({ score: K.score.blend(hit / N, K.score.speed(api.clock(), 9000, LIMIT)), parts: [['點對', hit, N]], text: hit === N ? '一格都沒漏！' : '' });
    }
    function tap(c) {
      if (over) return;
      if (c === seq[i]) { hit++; api.beep('ok'); api.say('對了！', 'ok'); } else { api.beep('bad'); api.say('不是這一格，換下一題。', 'bad'); }
      i++; if (i >= N) end(); else draw();
    }
    return {
      mount: function (root, a) {
        api = a;
        grid = K.grid({ cols: 3, rows: 3, k: 'c', size: 64, tap: function (j) { tap(j); }, cell: function (j) { return { text: j === seq[i] ? '⭐' : '', on: j === seq[i], label: '第 ' + (j + 1) + ' 格' }; } });
        root.appendChild(grid);
        api.timer(LIMIT, function (left) { api.progress(left / LIMIT, left < 5000); }, function () { api.say('時間到！', 'bad'); end(); });
        api.say('亮星星的那一格，點下去。'); draw();
      },
      keys: function (k) { var n = parseInt(k, 10); if (n >= 1 && n <= 9) tap(n - 1); else return false; },   // 鍵盤 1–9
      auto: function (q) { var good = K.R.nGood(q, N); for (var n = 0; n < N && !over; n++) tap(n < good ? seq[i] : (seq[i] + 1) % 9); },   // 測試用：照品質 0–1 玩完一局
      destroy: function () { over = true; }
    };
  }
  K.define('demo', {
    title: '眼明手快', kick: 'NEON MINI · 眼明手快', icon: '⭐',
    modes: {
      star: { n: '點星星', sub: '亮哪一格就點哪一格', icon: '⭐', min: 10, skill: 'craft', gain: '好心情',
        how: ['九宮格裡會有一格亮起星星，點它（鍵盤按 1–9 也可以）。', '點錯不會重來，直接換下一題。', '全部點對又夠快，分數最高。'],
        tiers: [[80, { mood: 4 }], [40, { mood: 2 }]], make: make }
    },
    R: R
  });
})();
```

呼叫端（例如某個場所的「打工」）：

```js
NeonMini.kit.open('demo', { mode: 'star', where: '舊巷雜貨店', reward: function (score) { return { coin: Math.round(score * 1.2) }; },
  onDone: function (res) { if (res.ok) { /* res.score、res.grade… 這時候時間、霓幣、技能都已經結算好了 */ } } });
```

### 測試

```sh
node tools/neon-test/rules.js minikit mini-work      # 規則測試（不用瀏覽器）：結算的 fx、門檻、快速完成、對單、十種工作的出題與算分
node tools/neon-test/minismoke.mjs <遊戲名> [模式 …] [--level N] [--file 草稿.js]   # 任何用 kit 寫的小遊戲都能跑的瀏覽器煙霧測試
node tools/neon-test/mini-work.e2e.mjs               # 工作任務十個模式：真的用滑鼠、鍵盤、觸控玩一輪
```

- 煙霧測試對每個模式檢查：說明卡、暫停、離開（什麼都沒變）、`ctl.auto(0.9)` 和 `ctl.auto(0.3)` 各結算剛好一次（時間照說明卡前進、結算卡列的每一行跟實際變化一樣、0.9 的分數比較高）、快速完成、390px 寬沒有橫向捲動、按鈕 ≥44px、每個能按的東西都有 `data-k`、沒有網頁錯誤。所以控制器一定要寫 `auto(品質)`。
- 測試用的把手：`open()` 回傳的 `{ close(), state, ctl }`。`state`＝`{ name, mode, phase（pick／intro／play／result／closed）, level, paused, quick, score, res, fx, err, settled, applies, seed, closed }`；`ctl` 是這一局的控制器。
- 外殼固定的 `data-k`：`mode.<鍵>`、`intro`、`how`、`lv.<n>`、`cost`、`gain`、`why`、`quick`、`start`、`back`、`pause`、`sound`、`hud`、`prog`、`say`、`play`、`root`、`veil`、`resume`、`leave.yes`、`leave.no`、`result`（另有 `data-ok`、`data-score`、`data-fx`）、`score`、`grade`、`err`、`done`。
- 截圖放在 `$NEON_SHOTS`（沒設就是系統暫存資料夾底下的 `neon-minismoke/`），不要放進 repo。
