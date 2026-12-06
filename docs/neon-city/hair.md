# 男生髮型（入境登記髮型工作室＋新霓市捏臉）

「男生髮型」是一個**分類**，不是性別限制：男、女、任何身體模板都能選。全部是原創造型，名稱、編號、零件代號都是本專案自訂。

## 一、入境登記（`os/NeonEntry.html`）

程式在 `hair-men.js` 區塊，緊接在 `hair-more.js` 之後、`hair-pack.js` 之前（這樣美化包的髮絲、像素美化也會套用到新零件）。

### 完整預設（MEN-001～MEN-020）

髮型工作室 →「預設」頁有獨立的「男生髮型（20 款）」分類；角色建立流程裡的髮型預設也能用分類按鈕篩出來。

| 編號 | 名稱 | 日文 | 英文 | 前髮 | 後髮 | 側髮 | 馬尾 |
|---|---|---|---|---|---|---|---|
| MEN-001 | 韓系兩塊式 | 韓国風ツーブロック | Seoul Two-Block | frMenTwoBlock | bkMenTwoBlock | — | — |
| MEN-002 | 逗號瀏海 | カンマバング | Comma Fringe | frMenComma | bkMenShort | sdMenBurn | — |
| MEN-003 | 中分 | センターパート | Center Part | frMenCenter | bkMenShort | sdMenBurn | — |
| MEN-004 | 七三側分 | 七三分け | 7:3 Side Part | frMenSide73 | bkMenShort | sdMenBurn | — |
| MEN-005 | 日系碎蓋 | 和風マッシュ | Choppy Mushroom | frMenJpChop | bkMenMushroom | — | — |
| MEN-006 | 紋理燙 | テクスチャーパーマ | Texture Perm | frMenPerm | bkMenPerm | sdMenBurn | — |
| MEN-007 | 寸頭 | バズカット | Buzz Cut | frMenBuzz | bkMenBuzz | — | — |
| MEN-008 | 刺蝟短髮 | ツンツンショート | Spiky Crop | frMenSpiky | spiky（既有） | sdMenBurn | — |
| MEN-009 | 油頭背頭 | オールバック | Slick Back | frMenPomp | bkMenShort | sdMenBurn | — |
| MEN-010 | 男生狼尾 | メンズウルフ | Wolf Cut | frWolfChop（既有） | bkMenWolf | sdMenBurn | — |
| MEN-011 | 鯔魚頭 | マレット | Mullet | frMenJpChop | bkMenMullet | sdMenBurn | — |
| MEN-012 | 自然捲 | ナチュラルカール | Natural Curls | frMenCurl | bkMenCurl | — | — |
| MEN-013 | 半扎小揪揪 | ハーフアップおだんご | Half-Up Knot | frMenSweepBack | bkMenHalfUp | sdMenLock | tlMenKnot |
| MEN-014 | idol 挑染 | アイドルメッシュ | Idol Highlights | frMenIdol | bkMenTwoBlock | sdMenBurn | — |
| MEN-015 | 王子中長髮 | プリンスミディアム | Prince Medium | frMenPrince | bkMenPrince | sdMenLock | — |
| MEN-016 | 視覺系長髮 | ヴィジュアル系ロング | Visual Kei Long | frMenVkSharp | bkMenVkLong | sdMenVkLock | — |
| MEN-017 | 短馬尾 | ショートポニー | Short Ponytail | frMenSweepBack | bkMenSleek | sdMenBurn | tlMenPonyShort |
| MEN-018 | 低馬尾長髮 | ローポニーロング | Low Ponytail | frMenCenter | bkMenSleek | sdMenLock | low（既有） |
| MEN-019 | 運動短髮 | スポーツショート | Sporty Crop | frMenSporty | bkMenBuzz | — | — |
| MEN-020 | 慵懶捲 | ゆるウェーブ | Lazy Waves | frMenLazy | bkMenLazy | sdMenBurn | — |

每一款都有 `desc`（一句原創說明）、`front`／`back`／`side` 文字、`colors`，以及配好的髮色、`hp` 參數、光澤（`shine`）。MEN-014 用 `hd.thick` 畫兩道冰藍與淡紫挑染；MEN-016 用一道酒紅粗挑染。

### 新零件

- 前髮（`D.HAIR_FRONT`）：frMenTwoBlock、frMenComma、frMenCenter、frMenSide73、frMenJpChop、frMenPerm、frMenBuzz、frMenSpiky、frMenPomp、frMenCurl、frMenIdol、frMenPrince、frMenVkSharp、frMenSweepBack、frMenSporty、frMenLazy
- 後髮（`D.HAIR_BACK`）：bkMenShort、bkMenTwoBlock、bkMenBuzz、bkMenMushroom、bkMenMullet、bkMenWolf、bkMenPerm、bkMenCurl、bkMenPrince、bkMenHalfUp、bkMenVkLong、bkMenSleek、bkMenLazy
- 側髮（`D.HAIR_SIDE`）：sdMenBurn（短鬢角）、sdMenLock（耳前細髮束）、sdMenVkLock（視覺系長髮束）
- 馬尾（`D.HAIR_TAIL`）：tlMenKnot（頭頂小揪揪）、tlMenPonyShort（後腦短馬尾）

零件與預設都登記在圖鑑（`ATLAS.REG`）的「男生髮型」一節，狀態 done。

### 引擎的兩個小擴充（doll-hair.js 的 drawFront）

- `cap`：前髮可以自訂「髮帽」輪廓（由畫面左側太陽穴繞過頭頂到右側），貼頭的寸頭、油頭、短髮不會被標準髮帽撐大。沒寫 `cap` 時照舊用標準 capArc。
- `tex(R, L, mirror)`：前髮自己的紋理，例如寸頭的髮渣、紋理燙的捲度。

這兩個欄位都是選用的，舊零件完全不受影響。

### 分類

`hairGroup()` 與髮型工作室的 `HLIB.preset()` 會先看預設的 `cat` 欄位，有寫就用它當分類。沒有 `cat` 的預設照舊（有日文名的歸「驗收樣本」，其他依 `style`）。

### 和 PLANNED_HAIR 的關係

原本 `PLANNED_HAIR` 裡跟男生髮型接近的項目（例如 SCH-014 逆向播放、SCH-017 離線少年、狼尾與王子系的幾款），在這次之前已經由 `hair-presets.js` 全部做成 done，執行時 `PLANNED_HAIR` 是空的，所以這次沒有需要改狀態的 planned 項目。男生髮型另外以 MEN 編號登記。

### 新增一款男生髮型

1. 在 `hair-men.js` 區塊用 `Object.assign(FR, {...})`／`BK`／`SD`／`TL` 加零件。座標系是 128 寬的頭部：中心 x=64，髮帽頂約 y=11.6，額頭上緣約 y=15.4，眉毛約 y=33，眼睛 y=40（上緣約 36），耳朵 x=64±16.6、y=37.5～45.3，下巴約 56.6。
   - 前髮 `f` 是瀏海下緣，從畫面右側太陽穴（約 84.6, 43）走到左側太陽穴；點的第三個值寫 1 代表尖角。瀏海中段最低不要低過 y≈35，才不會蓋住眼睛。
   - 後髮寫 `R`（右半邊，接在標準髮帽後面）或 `top`（從頭頂中央開始的完整右半輪廓）；`by` 是最低點。
   - 如果前髮有自訂 `cap`、後髮又用 `top`，後髮在 y≈36 以上那一段要跟 `cap` 一模一樣（用 `capRight(同一個 cap)` 接下半段，紋理燙、自然捲就是這樣寫），不然兩層外框會錯開，邊緣看起來像多一圈重影。
2. 用 `M(id, 名稱, 日文, 英文, 部件, 說明)` 加預設，`cat` 會自動設成「男生髮型」。
3. 跑 `node tools/neon-test/hair.e2e.mjs`，打開截圖逐張看男、女模特兒的效果。

## 二、新霓市（`os/NeonCity.dc.html`）

### HAIR 陣列

格式 `[id, 名稱, 後髮路徑, 前髮路徑]`，viewBox 200×240。玩家存檔記的是索引（`av.hb`、`av.hf`），所以**只能往後加，不能改前面的順序或內容**。原本 0～5（短髮、長直髮、鮑伯頭、馬尾、狼尾、捲髮）不變，男生髮型接在後面：

| 索引 | id | 名稱 |
|---|---|---|
| 6 | twoblk | 韓系兩塊式 |
| 7 | comma | 逗號瀏海 |
| 8 | center | 中分 |
| 9 | side73 | 七三側分 |
| 10 | buzz | 寸頭 |
| 11 | spiky | 刺蝟短髮 |
| 12 | pomp | 油頭背頭 |
| 13 | mullet | 鯔魚頭 |
| 14 | mwolf | 男生狼尾 |
| 15 | perm | 紋理燙 |
| 16 | halfup | 半扎小揪揪 |
| 17 | jpchop | 日系碎蓋 |
| 18 | prince | 王子中長髮 |
| 19 | vk | 視覺系長髮 |
| 20 | lowpony | 低馬尾長髮 |
| 21 | sporty | 運動短髮 |

畫法的參考座標（鵝蛋臉）：臉頂 y=44，臉寬 x=50～150，眉毛約 y=89～95（畫在頭髮上面），眼睛中心 y=112，耳朵 x=50／150、y=105～127，脖子 x=87～113。前髮的下緣中段不要低過 y≈92；後髮畫在臉與身體後面，長髮可以延伸到 y≈214。新霓市的頭髮只有單一髮色（漸層＋光澤），挑染畫不出來，所以「idol 挑染」沒有放進新霓市，選白色髮色＋韓系兩塊式最接近。

捏臉的「髮型」分頁會自動列出所有 HAIR（後髮縮圖用 viewBox `28 20 144 200`，前髮用 `40 30 120 96`），不用另外改介面。

各處看得到的範圍：大頭像與左上角頭像是 `0 0 200 240`，後髮縮圖 `28 20 144 200`，人物清單的小頭像 `40 26 120 120`，臉型／膚色縮圖 `40 32 120 152`。頭頂上的裝飾（例如半扎小揪揪的小揪揪，y≈25.8～40）要放在 y≥26 以內，人物清單的小頭像才看得到。

### 路人與助教

- 隨機產生的路人（`npcList`）：性別是「他」的路人，有六成機會換成男生髮型（前後髮用同一款）。用另一條亂數（種子 `4243 + i × 104729`），原本的亂數序列不受影響，其他外觀（臉型、膚色、髮色…）都不變。
- 捏臉的「骰子」改成從全部 HAIR 裡抽。
- 固定造型的角色（沈硯、江逾白、顧聞舟）沒有改。

## 三、入境登記／入境流程的選擇有沒有帶進新霓市？

**有（2026-12-06j 起）。** 新霓市的 `czLife()` 開新人生時會呼叫 `entryHair()`，讀入境登記的 `nnc.citizen.v1`（`a.hairFront`／`a.hairBack`／`a.hair`），照下表換成新霓市的 `hb`／`hf`，髮色取 HAIRC 裡最接近的一組；讀不到或認不出來就不動。以下是原本的分析：

- `Arrival.dc.html` 的 `citizen()` 會寫 `warmth.neon.citizen`，裡面有 `look: s.lk`（入境流程自己的外觀選擇）。
- 新霓市讀 `warmth.neon.citizen`，但 `czLife()` 只用名字、編號、區域等欄位，**不讀 `look`**。
- 入境登記（NeonEntry）的整套角色只存在自己的 `nnc.citizen.v1`，新霓市完全不讀。

所以入境時選的髮型不會出現在新霓市的頭像上。要接起來需要新霓市本體改 `czLife()`（不在這次可以改的範圍），建議做法：

1. 入境登記匯出時，在 `warmth.neon.citizen` 加一個 `hair: { front, back, color }`（零件代號＋髮色）。
2. `czLife()` 讀到後，用下表換成最接近的新霓市 HAIR 索引（`hb`／`hf`），髮色取 HAIRC 裡最接近的一組。

| 入境登記預設 | 新霓市 hb | 新霓市 hf |
|---|---|---|
| MEN-001 韓系兩塊式 | 6 | 6 |
| MEN-002 逗號瀏海 | 7 | 7 |
| MEN-003 中分 | 8 | 8 |
| MEN-004 七三側分 | 9 | 9 |
| MEN-005 日系碎蓋 | 17 | 17 |
| MEN-006 紋理燙 | 15 | 15 |
| MEN-007 寸頭 | 10 | 10 |
| MEN-008 刺蝟短髮 | 11 | 11 |
| MEN-009 油頭背頭 | 12 | 12 |
| MEN-010 男生狼尾 | 14 | 14 |
| MEN-011 鯔魚頭 | 13 | 13 |
| MEN-012 自然捲 | 5（捲髮） | 5 |
| MEN-013 半扎小揪揪 | 16 | 16 |
| MEN-014 idol 挑染 | 6 | 6（髮色選白） |
| MEN-015 王子中長髮 | 18 | 18 |
| MEN-016 視覺系長髮 | 19 | 19 |
| MEN-017 短馬尾 | 20 | 8 |
| MEN-018 低馬尾長髮 | 20 | 20 |
| MEN-019 運動短髮 | 21 | 21 |
| MEN-020 慵懶捲 | 15 | 7 |

其他非男生髮型的前髮／後髮，可依零件的 `n`（名稱）粗分：短髮 → 0、長直髮 → 1、鮑伯 → 2、馬尾 → 3、狼尾 → 4、捲髮 → 5。

## 四、測試

```
node tools/neon-test/hair.e2e.mjs [截圖資料夾]
```

- 自己開 http 伺服器（port 0，根目錄是 repo），擋掉所有非 127.0.0.1 的請求，手機尺寸 390×844。
- 入境登記：檢查 20 款的資料、零件、分類、圖鑑；男、女模特兒各畫一張全部款式的拼貼（`entry-male.png`、`entry-female.png`）；在髮型工作室點一款，重新整理後還在。
- 新霓市：進捏臉的髮型分頁，後髮、前髮縮圖各拼一張（`city-tiles-back.png`、`city-tiles-front.png`），16 款各配成一套截大頭像（`city-portraits.png`）。
- 新霓市捏臉流程：選「半扎小揪揪」→ 下一步 ×2 →「開始新的人生」，檢查存檔 `av.hb／av.hf` 是那一款的索引、畫面上的頭像用的是 HAIR 裡同一條 path；重新整理後再檢查一次（`city-game.png`、`city-game-reload.png`）。HAIR 陣列由測試直接從原始檔讀出來比對。
- 另開一個瀏覽器環境，用任務指定的入境市民資料（`go:1`）讓新霓市自動開新人生，檢查髮型索引在範圍內、重新整理後沒有頁面錯誤。
- 截圖要人工看：有沒有被切掉、斷線、顏色錯、瀏海蓋住眼睛、髮際線不自然。
