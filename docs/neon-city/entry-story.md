# 新霓市（NeonEntry）・劇情系統

檔案：`os/neon/e/story.js`（引擎）、`os/neon/e/story.css`（對話框、章節卡、手帳）、`os/neon/e/s-*.js`（故事資料包）。
場所引擎 `os/neon/e/venue.js` 提供舞台（`NEON_VENUES.stage`）；場所本身的格式見 `entry-venues.md`。
（`docs/neon-city/story.md` 是舊版 NeonCity 的事件模組，跟這一份無關。）

## 1. 設計原則

- **故事不鎖人生路線**：每一段都可以錯過、晚點再遇到；沒有「現在不做就永遠失敗」的段落。手帳只給提示，不強迫順序。
- **選擇要有後果**：選項會改變旗標、結局、之後人物說的話、城市紀事。不同選擇至少要讓後面有一句話不一樣。
- **不替玩家編故事**：回憶、紀事、回顧只記真的發生過的事（由劇本的 `mem`／`hist` 寫入）。
- **人物只有友情與鄰里情**：不寫戀愛、告白、曖昧（檢查工具會擋）。
- **全部原創**：不引用現成作品的角色、地名、台詞。
- 文字用繁體中文；人物一律寫**全名**（`林姐・失物招領`），因為短名會重複。

## 2. 季節曆

一季 14 天、一年 56 天；第 1 天＝春 1 日週一。春「櫻花都市」、夏「盛夏光譜」、秋「南瓜夜城」、冬「雪夜霓虹」。
季節會換行道樹的顏色與飄落物（花瓣、螢火、落葉、雪）；節慶故事用 `fest` 指定哪一季哪一天。

## 3. 資料包格式

```js
(window.NEON_STORIES = window.NEON_STORIES || []).push({
  id: 'alley',
  items:  { 'st.xxx': { n: '物品名' } },                       // 故事專用物品，代號一律 st. 開頭
  cast:   { '海音': { n: '海音・海洋館飼育實習生', voice: 'soft', look: { male: false, wear: { top: 'hoodie' } } } },  // 城裡原本沒有的人
  birthdays: { '全名': [季 0～3, 日 1～14] },
  texts:  { '全名': { any: ['…'], rain: ['…'], fest: ['…'] } },  // 熟悉度 3 以上，對方偶爾主動傳訊（一天最多一則）
  asks:   { '全名': [{ item: 'al.xxx', t: '拜託的話', thx: '道謝的話', rw: 200, when: {…} }] }, // 每日委託：帶一份吃喝
  hang:   { '全名': { what: '一起做什麼', ask: '邀約訊息（{t}＝時間）', mem: '寫進回憶的一句', scene: [ …劇本… ] } }, // 熟悉度 6 以上會約你
  says:   [{ npc: '全名', when: {…}, t: ['故事之後改說的話', '…'] }],
  stories: [ … ]
});
```

### 故事

```js
{ id: 'tag', n: '行李牌上的名字', kind: 'side',          // main 主線｜side 支線｜bond 人物｜festival 節慶｜request 委託｜city 城市
  who: '春枝阿嬤・候車旅客',                               // 手帳上顯示的關係人（可省略）
  desc: '手帳上的一句介紹', tease: '還沒遇到時，手帳「城裡的傳聞」顯示的一句',
  when: { day: 2 },                                        // 整條故事的開啟條件（可省略）
  len: 4,                                                  // 手帳顯示的總段數（有分支時填玩家實際會走的段數）
  fest: { season: 1, dn: 7, hour: [18, 26], did: 'seawall', vid: 'beach', tip: '…', short: '煙火', fireworks: true }, // 只有節慶要寫
  beats: [ … ] }
```

### 段落（beat）

| 欄位 | 說明 |
| --- | --- |
| `id` | 小寫英數與底線 |
| `after` | 要先發生的段落 id；不寫＝上一段；陣列＝其中任一段；第一段不用寫 |
| `at` | 觸發方式，擇一：`{ npc: '全名' }` 找人說話（要有 `label`）｜`{ did, vid, room, obj }` 碰物件（要有 `label`；`room` 省略＝`main`）｜`{ did, vid, room }` 走進房間就發生｜`{ home: 1 }` 回到家 |
| `msg` | 手機訊息型的段落：`[{ f: '寄件人', t: '…' }]`；條件到了對方就傳來，結果寫在 `do`，**不能有 `scene`** |
| `when` | 條件（見下表） |
| `label` | 按鈕上的字（22 字以內） |
| `hint` | 手帳「下一步」的提示——要讓玩家知道去哪一區、哪間店、找誰 |
| `scene` | 劇本（見第 4 節） |
| `rep` | 可以重來：`1`＝隔天可以再觸發（例如玩家這次選了「先不管」） |
| `epi` | `true`＝故事結局之後才發生的後日談 |
| `end` | 這一段演完就算結局（字串＝結局代號）；要顯示結局卡請改用劇本裡的 `{ ending, name, sub }` |
| `do` | 演完之後的結果（同劇本的結果欄位）；主要給 `msg` 段落用 |

故事演過結局之後，沒有標 `epi` 的段落就不會再出現。

### 條件

`when`、選項的 `if`／`need`、`says[].when` 都用同一套：

| 寫法 | 意思 |
| --- | --- |
| `day: 3`、`day: [3, 10]` | 第 3 天之後｜第 3～10 天 |
| `since: ['tag/post', 1]` | 那一段演完至少 1 天 |
| `flag: 'a'`、`nflag: ['a', 'b']` | 故事旗標有／沒有（由劇本的 `flag` 設定） |
| `done: 'tag'`、`done: 'tag/find'`、`ndone` | 故事有結局了｜那一段演過了 |
| `end: { tag: ['reunion', 'letter'] }` | 那個故事是這些結局之一 |
| `season: 'spring'`、`dn: 7`、`wd: [5, 6]` | 季節（spring／summer／autumn／winter）｜這一季的第幾天｜星期（0＝週一） |
| `hour: [18, 26]` | 18:00～隔天 02:00 |
| `wx: 'rain'`、`nwx: 'rain'` | 天氣（clear／rain／fog） |
| `fr: { '全名': 6 }` | 熟悉度（1 點頭之交、3 認識、6 熟人、10 朋友） |
| `item: { 'al.xxx': 1 }`、`money: 300`、`skill: { cook: 2 }`、`st: { energy: 30 }` | 帶著東西｜錢｜技能｜狀態 |
| `vflag: 'ce_citizen'`、`nvflag`、`visits: { 'center/cafe': 3 }`、`met: 5` | 場所旗標｜去過幾次｜認識幾個人 |
| `hint: '…'` | 條件沒過時顯示給玩家看的話（只對 `vflag` 有用） |

玩家可以自己處理的條件（時間、天氣、熟悉度、物品、錢）沒過時，按鈕會變灰並顯示原因；
「前面的事還沒發生」這一類則整個不顯示。**只對一個選項有意義的條件用 `need`（看得到但按不了），不該看到的用 `if`。**

## 4. 劇本

一個陣列，一格一個指令；同一格可以同時有台詞、走位、結果。

```js
{ t: '旁白。' }
{ who: 'me', t: '（主角的話或心裡話）', ex: 'think' }
{ who: '黃站務員', t: '台詞。', ex: 'smile', emote: '!' }          // who＝全名或 cast 代號；as: '陌生人' 可以先蓋掉名字
{ ch: [ { t: '選項', note: '小字說明', if: {…}, need: {…}, then: [ …劇本… ], go: 'label', flag: 'x', fr: { '全名': 1 } }, … ] }
{ label: 'x' }   { go: 'x' }   { if: {…}, then: [ … ], else: [ … ], go: 'x', elsego: 'y' }   { end: true }
{ enter: '全名', from: 'R', to: 400 }   { place: { '全名': 300 } }   { move: 'me', to: 350 }   { move: '全名', near: 'me' }   { exit: '全名', to: 'R' }
{ emote: '?', on: 'me' }   { wait: 600 }   { fade: 'out' } … { fade: 'in' }   { title: '第一章', sub: '舊地圖' }   { sfx: 'confirm' }
{ game: { id: 'puzzle', title: '…', pass: 40 }, win: [ … ], lose: [ … ] }
{ ending: 'reunion', name: '第三月台，下午四點', sub: '鯨魚記得回來的路' }
```

- 台詞 92 字以內、選項 30 字以內（超過會有提醒）；可用 `{me}`（主角名）、`{home}`（住的區）、`{season}`。
- 表情 `ex`：calm happy shy angry sad sleepy surprise smile laugh snicker smug tender excited moved starry flushed panic nervous speechless stunned confused think serious cold disdain puffed tongue wink furious cry wail gloom scared shocked dizzy yawn sigh。
- 情緒符號 `emote`：`!` `?` `...` note star sweat zzz idea glad sad anger。
- `label` 只能放在劇本最外層；選項裡的 `go` 會跳回最外層的 label。`{ end: true }` 直接結束這一段。
- 每個選擇至少要有一個沒有條件的選項。
- 走位的座標是房間裡的 x（0～房間寬）；不在場的人用 `enter`／`move` 會自己從門口走進來，演完自動離場。
- 小遊戲 id：rhythm timing claw cashier quiz simon memory sort craft puzzle（參數見 `minigames.md`）；輸了也要能繼續（`lose` 一定要寫）。

### 結果欄位（可以寫在指令或選項上）

`fx: { money, energy, hunger, mood, hygiene }`、`give`／`take: { 物品: 數量 }`、`skill: { read: 1 }`、`flag`／`unflag`（故事旗標）、
`vflag`（場所旗標）、`fr: { '全名': 1～5 }`、`mem: { w: '全名', t: '共同回憶' }`、`hist: '城市紀事'`、`log: '生活紀錄'`、
`know: ['故事 id']`（讓另一條故事出現在手帳）、`later: [{ f: '寄件人', t: '訊息', d: 幾天後 }]`、`pass: 分鐘`。

`mem` 寫「一起經歷了什麼」，`hist` 只給真的改變了城市的事（`{me}` 會換成主角名）。

## 5. 玩家看得到的地方

- 場所裡：有故事可以推進的人和物件頭上有黃色「！」；物件卡／人物卡最上面多一顆金色的故事按鈕；街上的招牌與場所列表有「有故事」標記。
- 手機「故事」：進行中的故事與下一步提示、城裡的傳聞、委託與今天的心願、共同回憶、城市紀事與回顧。
- 手機「行事曆」：這一季的月曆、節慶、認識的人的生日、委託到期日。
- 對話：點一下／Enter／空白鍵／E 下一句；數字鍵選選項；右上角「略過」跳到下一個選擇。

## 6. 日常系統（引擎內建，不用寫劇本）

- **每日委託**：認識的人會傳訊拜託你帶一份吃喝（`asks` 可以自訂）、去幫忙一班、或幫忙轉交東西；最多同時 2 件，過期不扣分。
- **邀約**：熟悉度到「熟人」的人會主動約你（`hang` 可以自訂內容）；對方可能臨時取消，沒去也不扣分。
- **今天的心願**：每天 3 個小願望，做到心情 +6。
- **生日**：當天送吃喝，熟悉度加倍。

## 7. 檢查與測試

```
node tools/neon-test/entry-storylint.mjs            # 靜態檢查：人名、場所、物件、物品、旗標、label、表情、字數、戀愛向字眼
node tools/neon-test/entry-story.e2e.mjs            # 瀏覽器：新遊戲開場、每一段都試演一次（各種選擇）、手帳
```

## 8. 目前的故事

共 33 個故事、162 段、72 種結局。主線和開場在 `s-main.js`，六區各一包（一個地區故事、兩個人物故事、一個委託），節慶在 `s-fest.js`。
「段數」是劇本裡寫的段落總數（含分支與後日談），玩家一輪實際走到的比較少。

| 檔案 | id | 名稱 | 類型 | 主要人物 | 段數 | 結局 |
|---|---|---|---|---|---|---|
| s-main.js | `arrival` | 《抵達》 | 主線 |  | 2 | 新市民 |
| s-main.js | `citizen` | 《新市民報到》 | 地區 | 劉阿姨 | 2 |  |
| s-main.js | `tag` | 《行李牌上的名字》 | 支線 | 春枝阿嬤 | 10 | 物歸原主／第三月台，下午四點／一封沒有署名的信／失物招領 |
| s-main.js | `seventh` | 《不存在的第七區》 | 主線 | 墨婆婆 | 16 | 補上的那一行／四十年後的作客／年輕人的鐘樓／最後一個鄰居 |
| s-main.js | `camera` | 《遺失的相機》 | 委託 | 阿澄 | 6 | 第 25 個等待的人／先問一下 |
| s-center.js | `ce_two` | 《凌晨兩點的三秒鐘》 | 地區 | 阿傑 | 8 | 用講的／兩點，加湯／今晚換誰說 |
| s-center.js | `ce_guard` | 《門口的人》 | 人物 | 保全大叔 | 3 | 四百一十三／請問貴姓 |
| s-center.js | `ce_busk` | 《樹後面的人》 | 人物 | 小樹 | 3 | 十四個人／空著的那一頁 |
| s-center.js | `ce_till` | 《少了五百塊》 | 委託 | 美玲姊 | 4 | 帳平了／頭朝右的那一張 |
| s-alley.js | `al_agong` | 《阿公漏水了》 | 支線 | 老林 | 11 | 七根銅釘／好的給你／阿公住在整條巷子 |
| s-alley.js | `al_achou` | 《一公分七針》 | 人物 | 阿綢姨 | 3 | 一公分七針／一公分七針 |
| s-alley.js | `al_abao` | 《大夜班交接簿》 | 人物 | 阿寶 | 3 | 白天的阿寶／三點的燈 |
| s-alley.js | `al_iou` | 《欠三碗滷肉飯》 | 委託 | 書蟲姐 | 4 | 第三百頁／這次不用三十年／帳平了，人還沒來／利息是坐下來吃完一碗 |
| s-academy.js | `ac_congee` | 《熬夜的人，先吃飽》 | 支線 |  | 8 | 書的最後一頁／雨水桶後面的板凳／第二十一頁 |
| s-academy.js | `ac_shulan` | 《隔著一層樓板》 | 人物 | 溫書嵐 | 3 | 下冊，第一頁 |
| s-academy.js | `ac_bojun` | 《第八十九小節》 | 人物 | 黃柏鈞 | 3 | 叩／升 Do |
| s-academy.js | `ac_bones` | 《骨太郎的右手》 | 委託 | 賴博文 | 4 | 螢光橘的右手／原廠規格 |
| s-harbor.js | `hb_lastsong` | 《散場曲沒有名字》 | 支線 | 麥叔 | 8 | 落選的人寫散場的歌／名牌朝外／問就說：我們的 |
| s-harbor.js | `hb_fridge` | 《冰箱上的名字》 | 人物 | 夏沐 | 3 | 第十二次／自己敲的門／數拍子的人 |
| s-harbor.js | `hb_third` | 《第三本》 | 人物 | 白鷺 | 3 | 給下一個只賣三本的人／第四個讀者／歪了兩公釐 |
| s-harbor.js | `hb_tape` | 《黃色膠帶》 | 委託 | 溫舞台監督 | 5 | 地板會記得／還溫／同人街出品 |
| s-green.js | `gr_night` | 《夜班鄰居》 | 地區 | 里長伯 | 9 | 輪值表／第五個夜班鄰居 |
| s-green.js | `gr_ai` | 《期待簿》 | 人物 | 艾婆婆 | 3 | 跨過那條線／門的這一邊 |
| s-green.js | `gr_leaf` | 《第四百零一棵樹》 | 人物 | 葉子 | 3 | 用走的／全車的人／第一個人 |
| s-green.js | `gr_key` | 《卡住的那個音》 | 委託 | 阿聲 | 5 | 最安靜的一個音／遲到二十年的請假單／準的音 |
| s-seawall.js | `sw_green` | 《三下是晚安》 | 支線 |  | 10 | 堤尾的第二個位子／隔著一片海的鄰居 |
| s-seawall.js | `sw_keeper` | 《燈的正面》 | 人物 | 阿潮伯 | 3 | 一顆很穩的星星 |
| s-seawall.js | `sw_deep` | 《海拔負零公尺》 | 人物 | 阿淵 | 3 | 記得呼吸／岸上站 |
| s-seawall.js | `sw_cap` | 《瓶蓋房客》 | 委託 | 小礁 | 6 | 喬遷／出借中 |
| s-fest.js | `fest_spring` | 《櫻花野餐日》 | 節慶 |  | 2 | 樹下的一張長桌 |
| s-fest.js | `fest_summer` | 《盛夏煙火夜》 | 節慶 |  | 2 | 最後一發是金色的 |
| s-fest.js | `fest_autumn` | 《南瓜夜城》 | 節慶 |  | 2 | 比較勇敢的那一個 |
| s-fest.js | `fest_winter` | 《雪夜霓虹・跨年》 | 節慶 |  | 2 | 十二下 |

寫新故事時要守的幾條：

- 只寫友情，不寫戀愛（lint 會擋字眼）；人物、店名、歌名都要原創。
- 主線人物（墨婆婆、灰先生、海音、春枝阿嬤、劉阿姨、黃站務員、林姐、阿澄…）不另外寫人物故事。
- 「第七區／星灣」的真相只在主線裡講，其他包不提。
- 有時間條件的段落，先確認那個時間場所有開、人也在（NPC 沒寫 `hours` 的話預設 6:00～22:00 才在）。
- id、旗標、物品都加區碼前綴（`ce_`、`al_`、`ac_`、`hb_`、`gr_`、`sw_`；物品是 `st.<區碼>_…`）。

