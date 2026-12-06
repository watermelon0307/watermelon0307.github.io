# 新霓市・劇情模組接口

新霓市（`os/NeonCity.dc.html`）把「劇情」做成外掛模組：每個模組是 `os/neon/` 底下的一個 JS 檔，
自己畫自己的畫面（直接操作 DOM、放在 `document.body` 上的浮層），但**改遊戲數值一律透過 `H.apply()`**，
由新霓市的規則程式檢查，不合規則就整筆拒絕。這是企劃書「AI 不得直接修改狀態，由規則引擎驗證後才生效」的實作。

目前的模組：

| 檔案 | 內容 |
|---|---|
| `os/neon/story.js` | 日常事件、訪客門鈴、LUCID 宿舍、藝人安全事件、地區事件、節慶、地區聲望、隱藏地點 |
| `os/neon/mist.js` | 地下灰線・迷霧事件簿（GL-001～GL-004） |
| `os/neon/place.js` | 交互引擎、我的家、公寓大堂、舊巷便利商店（購物、打工）、背包 |
| `os/neon/mini-toast.js`、`mini-drink.js` | 烤吐司、飲品調製小遊戲 |
| `os/neon/shops.js` | 舊巷商店街：家庭餐廳、烤吐司店、奶茶店（第二階段） |
| `os/neon/transit.js` | 地鐵與城市導航中心（第二階段） |
| `os/neon/growth.js` | 技能樹、城內衣櫃、食物保存期限（第二階段） |
| `os/neon/guide.js` | 新手任務 15 步、城市百科（第二階段） |

共用的（先載入）：

| 檔案 | 內容 |
|---|---|
| `os/neon/catalog.js` | `NeonCatalog`：物品目錄（食材、麵包、醬料、茶飲材料、便利商店商品、日用品、禮物），`price(代號, 地區)` 照各區物價倍率算價錢；模組要加自己的東西用 `NeonCatalog.add('模組名.xxx', {...})` |
| `os/neon/ui.js` | `NeonUI`：共用介面（底部面板、互動物件卡、事件對話框、按鈕、膠囊、清單列）；所有模組都用它，樣子才一致 |

規格見 `docs/neon-city/story-spec.md`。

## 註冊

```js
(function () {
  var M = {
    id: 'story',                       // 唯一、英文小寫
    init: function (H) { M.H = H; },   // 新霓市準備好時呼叫一次
    on: function (type, snap, data) {  // 見下方「時機」；回傳 true 表示「這一刻我接手了」
      return false;
    },
    menu: function (snap) {            // 隨時都能開的面板（技能、導航…）：收進行動列最後的「城市選單」，每個模組最多 4 個
      return [{ icon: '🧭', n: '城市導航', sub: '搜尋地點、看營業時間', run: function () { /* 開自己的畫面 */ } }];
    },
    acts: function (snap) {            // 在目前地點加行動（每個模組最多 2 個、全部最多 5 個，排在原本行動前面）；只放「跟這個地點有關」的，其他放 menu
      return [{ k: 'open', n: '迷霧事件簿', sub: '3 件調查中', run: function () { /* 開自己的畫面 */ } }];
    }
  };
  (window.NeonMods = window.NeonMods || []).push(M);
  if (window.NeonHost) window.NeonHost.register(M);
})();
```

腳本在 `NeonCity.dc.html` 的 `<head>` 用 `defer` 載入；不論先載到模組還是先掛好新霓市，都會註冊到。
模組要拆資料檔就自己用 `document.createElement('script')` 載，不要再改 `<head>`。

## 時機（`on(type, snap, data)`）

| type | 什麼時候 | 回傳 true 的效果 |
|---|---|---|
| `tick` | 世界時鐘，每 8.5 秒（城市畫面、沒在移動、沒在睡覺、沒有對話框、沒開地圖時） | 這一拍不出原本的城市動態 |
| `arrive` | 抵達一個地點之後 | 不出原本的隨機遭遇（TA／路人） |
| `day` | 睡醒、新的一天開始 | （全部模組都會收到） |
| `act` | 做完一件原本的行動（`data.k`、`data.n`），而且這次沒有觸發 TA／路人 | 其他模組這次不收到 |
| `life` | 開始新人生 | （全部模組都會收到） |
| `load` | 讀取存檔之後 | （全部模組都會收到） |

一次只跳一個事件：`NeonUI.isOpen()` 為真時（任何模組的畫面開著），新霓市不會送 `tick`／`arrive`／`act` 給模組。`H.busy()` 是新霓市本體忙不忙（對話框、移動、睡覺、地圖）。

## `snap`（唯讀的狀態快照）

`scr, day, min, hhmm, night, ap, dist, distName, loc, locName, locType, atHome, virt, wx, wxName,
date{y,m,d}, season('spring'|'summer'|'autumn'|'winter'，依裝置的真實月份), coin, en, food, mood, fans, clues, attr{cha,int,phy,eq,cre,fin,hp},
me{name, pron, origin, talent, age(數字或 null), gk, bday[月,日] 或 null}, home, homeName, homeDist, ent, job, biz,
rep{地區: 0–100}, flags{}, items[], inv{}, skill{技能: 經驗值}, av{face,skin,eyes,iris,brow,mouth,hb,hf,hc,outfit,acc}, visited{}, opt{}, tas[{k,n,aff,met}]`

`me.age` 不是數字時當作未知，**一律當作可能未成年**處理（不出任何戀愛向內容）。

## `H`（新霓市給模組的工具）

| 方法 | 說明 |
|---|---|
| `H.snap()` | 現在的快照 |
| `H.dists()` | 六區與各區地點：`[{k,n,en,s,a,locs:[{n,type}]}]` |
| `H.check(fx)` | 只檢查不套用：`{ok, err}`（用來把選項變灰，例如霓幣不夠） |
| `H.apply(fx, 來源)` | 檢查後套用：`{ok}` 或 `{ok:false, err}`。成功會浮出數值變化、自動存檔 |
| `H.log(文字, 'sys'|'act'|'npc'|'ta'|'ai')` | 寫進故事面板 |
| `H.feed(分類, 文字, 地區)` | 推到城市動態 |
| `H.toast(文字)` | 底部提示 |
| `H.ext(id)` / `H.setExt(id, 物件)` | 模組自己的進度，跟著存檔（開新人生會清空）；上限約 60KB |
| `H.opt(k)` / `H.setOpt(k, v)` | 裝置層級的設定（開新人生也保留），例如「藝人安全事件：關」 |
| `H.busy()` | 新霓市現在忙不忙 |
| `H.travel(地區, 地點序號, { mins })` | 走過去（跟點地圖一樣：花 1 點行動力、時間）。`mins`（5–240）可以指定路程分鐘，例如搭地鐵比較快；車資請先用 `H.apply({ coin })` 收。回傳有沒有出發 |
| `H.skills()` | 12 種技能：`[{k, n, xp, lv, next}]`（`cook` 料理、`paint` 繪畫、`music` 音樂、`dance` 舞蹈、`act` 演技、`code` 程式、`biz` 商業、`photo` 攝影、`lang` 語言、`garden` 園藝、`design` 設計、`craft` 手作）；等級 1–100，`lv = 1 + floor(sqrt(xp / 12))` |
| `H.avOpts()` | 外觀可以選的名稱清單：`{hair[], hairColor[], outfit[], acc[]}`，序號就是 `snap.av` 裡的數字 |
| `H.setAvatar({ outfit, acc, hb, hf, hc })` | 城內換裝（只能改這五項，值要在範圍內）：`{ok}` 或 `{ok:false, err}` |
| `H.sleep()` | 去睡覺（跟底下選單的「睡覺」一樣）；正在忙就不會睡。回傳有沒有睡 |
| `H.refresh()` | 模組的行動清單變了，請新霓市重畫 |

### `fx`：可以改的東西與每次上限

| 鍵 | 型別 | 範圍（單次） |
|---|---|---|
| `coin` | 整數 | ±20000；扣到負數會被拒絕（「霓幣不夠」） |
| `en` `food` `mood` | 數字 | ±40；結果夾在 0–100 |
| `fans` | 整數 | −5000 ～ +50000 |
| `clues` | 整數 | 0–3 |
| `ap` | 整數（消耗） | 0–3；不夠會被拒絕 |
| `min` | 整數（經過的分鐘） | 0–240；過了午夜會被拒絕；會照常消耗精力和飽食 |
| `attr` | `{能力: 整數}` | 每項 ±3；只能是既有的 7 種能力 |
| `ta` | `{TA代號: 整數}` | 每項 ±10 |
| `rep` | `{地區: 整數}` | 每項 ±10；結果 0–100；只能是六區代號 |
| `flags` | `{名稱: 值}` | 名稱 `^[a-z][a-z0-9_.:-]{0,47}$`；值是布林、數字、40 字以內的字串，`null` 代表刪除 |
| `items` | `[{id,n,cat,from,note,rare,back}]` | 一次最多 5 件；`id` 已存在就不重複加；收藏上限 300 |
| `itemsDel` | `[id]` | 移除物品（例如歸還品牌借用的衣服） |
| `skill` | `{技能代號: 整數}` | 每項 0–60 經驗（只能加）；只能是 12 種技能 |
| `inv` | `{物品代號: 整數}` | 背包（可以疊的東西）每項 ±30、一次最多 12 項；扣到負數會被拒絕（「缺少材料：○○」）；上限 999 |

`items` 是「收藏」（每件獨一無二：門票、紀念品、線索檔案、作品），`inv` 是「背包」（有數量：食材、飲料、日用品）。

## 防止重複結算

`NeonUI.btn()`、`NeonUI.row({once:true})`、`NeonUI.choice()` 的選項預設按一次就鎖住。結帳、領獎、扣材料一定要用這些，或自己做同樣的鎖，
不能讓連點造成扣兩次錢或領兩次獎。

有任何一項不合規則，整筆都不會生效。

## 小遊戲接口（`window.NeonMini`）

小遊戲是獨立檔案（`os/neon/mini-*.js`），由場所模組（家裡的料理台、烤吐司店、奶茶店…）呼叫：

```js
NeonMini.toast.open({ H: NeonHost, where: 'home', order: null, onDone: function (res) { … } });
NeonMini.drink.open({ H: NeonHost, where: 'teashop', order: { want: '少冰、加珍珠的奶茶' }, onDone: function (res) { … } });
```

- `where`：`home`（用自己背包裡的材料，沒有就「缺少材料」）／店裡（照當區物價付材料錢）。
- `order`：有客人點單時傳入（打工、經營），小遊戲依做得像不像給分。
- **扣材料、付錢、拿成品都在小遊戲最後「完成」那一步用一次 `H.apply()` 做**（全部成功或全部不生效）。中途離開什麼都不扣。
- 成品是背包裡的東西（可以之後吃掉）：代號 `toast.xxx`／`drink.xxx`，用 `NeonCatalog.add()` 註冊。
  玩家自訂的食譜存在 `H.ext('mini')`，模組啟動（`init`）時要重新 `NeonCatalog.add()` 一次，重新整理後名字才不會不見。
  「收藏食譜」另外放進收藏 `items`（`id: 'recipe.xxx'`）。
- `onDone(res)`：`{ ok: true, id, name, score(0–100), match(對單是否符合，沒有單就 null) }` 或 `{ ok: false }`（取消）。
- `NeonMini.toast` 不存在時（還沒載入或沒做），呼叫端要顯示「尚未開放」，不能放一顆按了沒反應的按鈕。
