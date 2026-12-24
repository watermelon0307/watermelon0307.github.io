# WARMTH QUICK｜餘溫快捷中心

在聊天裡、列表上、任何一頁，不離開現在的畫面就把常用設定改好。手機是底部面板，700px 以上改在右側浮動。

## 檔案

| 檔案 | 做什麼 |
|---|---|
| `yw-quick-core.js`／`yw-quick.css` | 共用的資料、規則、面板元件（`window.YWQuick`）。外殼和聊天頁各載一份，讀同一份 localStorage |
| `yw-quick.js` | 外殼（`window.YWQuickHub`）：快捷中心、全域搜尋、快捷鍵、工作流、記事本、剪貼簿、最近操作、小錢包、Rainbow Float |
| `os/quick-chat.js`／`.css` | 聊天頁（`window.YWQuickChat`）：頂端簽名、工具列、八項快捷面板、名片、主題長條、切換角色、「變成…」 |
| `os/ta-world.js`／`.css` | 聊天室點頭像 →「TA 的世界」：角色功能的分類面板，按了才載（見下面） |
| `os/quick-list.js` | 消息列表的手勢、批量管理、分組（`window.YWQL`） |

## 存在哪裡

| 鍵 | 內容 |
|---|---|
| `warmth.quick.chars` | 每位角色的備註、別名、標籤、分組、簽名、狀態、名片。**和人設分開**，這裡不寫 `character.data` 的人設欄位 |
| `warmth.quick.cfg` | 工具列、工具箱、手勢、快捷鍵、工作流、浮球設定、主題組合、單字卡 |
| `warmth.local.quick` | 只留在這台裝置：最近開過、讀到哪、剪貼簿、記事本、浮球位置、最近操作（給撤銷用） |

聊天主題照舊存在 `warmth.chat.look`，角色專屬那一份多了 `yq` 開頭的欄位（字體、導覽列、輸入框…）；舊版不認得就略過。
回滾：移掉 `index.html` 的三行、`adapters.js` 裡載入的五個檔即可，留下的鍵不影響舊版。

## 規則

- **LINE、微信、Discord 那九款排版**（`data-chat-kit="app"`）照原本的 App 排，工具列與簽名那兩排預設收起來，簽名接在名字下面；要顯示就開「聊天工具列」的「通訊軟體排版也顯示」（`cfg.bar.app`）。
- **簽名先後**：這條世界線的 → 有期限的 → 節日 → 時段 → 平常那一句 → 角色資料原本的簽名。鎖定時 AI 不能改。
- **AI 更新簽名**預設關。要同時符合：模式是「自動」、沒有鎖、過了設定的間隔、今天花的沒到上限。上限 0 就是不更新。AI 寫的都標「AI 生成 · 虛構內容」。
- **主題預覽**只改畫面，按「套用」才存；關掉就回原樣，套用後可以在「最近操作」撤銷。
- **虹幣**只讀餘溫帳號的錢包 `YWOfficial.wallet()`。沒登入就寫「未登入」，不拿本機遊戲幣 `warmth.coins` 充數。
- **工作流**會動設定的步驟直接換上並記住原值；會打開別的頁面、會花錢的只列出來，由使用者自己按。
- **快捷鍵**在聊天以外的頁面只接管「全域搜尋」和「記事本」。Ctrl+T／N／W 在瀏覽器分頁裡會被瀏覽器拿走，加到主畫面後才有用。

## TA 的世界（WORLD SPACE）

資料卡（點聊天室上面的頭像）原本一長排的功能，收成一顆「TA 的世界」。資料卡只留它、角色設定、聊天設定和最下面的快捷鈕；**新功能不要再加回資料卡**，在 `os/ta-world.js` 的 `ITEMS` 加一列，或從別的檔案呼叫：

`WOS.taWorld.add({ id, cat, n, sub, icon, go })`，`cat` 是 `me` 角色管理、`story` 劇情與探索、`life` 生活與社交、`perm` 功能管理與隱私權限。要開關就再給 `on(ctx)`。

- 這支不存資料。動作、副標、開關照舊由 `char-plus.js`（`v.grow`）、`snoop-chat.js`、`shop-chat.js`、`mcp-chat.js` 給。
- 名字照使用者定的分類，副標留原本的名字：角色檔案＝生命檔案、記憶海圖＝記憶館、特殊劇情＝病嬌模式、平行世界＝聊天頻道與分支、共享手機＝把手機給 TA 看。
- 直接帶到這位角色的一次性鍵（sessionStorage，用過就拿掉）：`warmth.closet.char`（衣櫃）、`warmth.album.char`（相簿）、`warmth.taphone.app`＝`diary`（TA 的手機直接翻到日記；手機鎖著照舊要先問 TA）。

## 測試

`node tools/quick-test/quick.test.mjs`（邏輯）、`node tools/quick-test/quick.e2e.mjs`（真的點按拖曳）、`node tools/quick-test/ta-world.e2e.mjs`（TA 的世界，`VIEW=pad` 是平板；CI 都會跑）。

## 還沒做、驗不到

- 列表直接拖曳分組：手勢會和左右滑、長按打架，先用「批量管理 → 分組」。
- 主頁音樂、影片封面、自由 CSS 名片；ANGEL.NET 空間還沒有顯示簽名。
- 分享碼只含主題選項，不接受 CSS 文字（別人給的 CSS 可以偷看畫面內容）。
- iPhone 的網頁不能調音量，「降低音量」在 iPhone 沒有作用。
- 真實帳號的餘額同步、真手機上的手感沒有在沙盒裡驗過。
