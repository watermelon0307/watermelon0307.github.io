# WARMTH OS（/preview/ 新介面）

設計稿《餘溫 WARMTH — 可互動手機 UI》的 23 個畫面，原樣變成 App 裡的真畫面，底下接回原本的程式。

## 怎麼運作

- `../index.html`：原本的 App（React＋瀏覽器內的後端），只多載入 `../warmth-os.js`／`../warmth-os.css`。
- `../warmth-os.js`：外殼＝視窗管理。App 開好、登入完、走完開場後，把畫面一張張疊在 App 上面（每張是同源 iframe）：
  - 主畫面常駐；從圖示打開會從圖示放大、回主畫面縮回圖示；其他畫面之間滑入／滑出，新畫面載好才出現
  - 每張非主畫面都有底部 Home 條（點或上推）、左緣滑回；自己沒有返回鍵的畫面左上補「‹ 上一頁」
  - 頂層 history 跟著堆疊走（Safari 左滑、Android 返回鍵）；`index.html` 開頭的小腳本先蓋開機遮罩
  - 舊介面（`#root`）一律藏起來，只在來電、AI 與語音、外部服務、連線診斷這幾個系統畫面借用（`LEGACY_OK`）；
    舊 App 自己用 pushState／replaceState 換到別的路由（例如掛斷後跳去聊天室）時，外殼會把它帶回首頁並回到桌面
  - 也負責網易雲雲端播放器面板（換畫面不會停；雲端播放器支援時可遙控 `music.control('toggle'|'next'|'prev')`）
  畫面要換頁時用一般 `<a href="Xxx.dc.html">` 或 `WOS.go('Xxx')`，bridge 會交給外殼；返回用 `WOS.back()`、回桌面 `WOS.home()`。
- `*.dc.html`：設計稿匯出的畫面（Claude Design 格式：`<x-dc>` 模板＋`text/x-dc` 邏輯），共用 `lib/` 的 React 18 與執行環境。
- `bridge.js`：每個畫面最先載入。把 390×844 的畫面等比縮放到任何手機；提供 `window.WOS`（呼叫 App 的 `/api`、即時事件、打開舊 App 的系統畫面）。
- `island.js`／`island.css`：靈動島（外殼層）。只顯示真資料：來電（接聽／拒絕用舊 App 自己的通話畫面）、通話中、新訊息、網易雲、時鐘的計時器（關掉時鐘也會在背景倒數、時間到會響）、網站正在用的麥克風／相機、充電（瀏覽器有 Battery API 才有）。
  點一下＝打開對應的 App；點旁邊的小圓＝切換；長按＝展開細節與控制；往上滑＝收合；最多 3 個活動。開關在 設定 → 動效與靈動島（localStorage `warmth.fx` 的 `island`、`warmth.island.src`）。
- `adapters.js`：把畫面接上真資料。目前接好的：
  - 主畫面：聊天未讀、信箱未讀、信箱小組件、電話（打給角色＝真通話）、Icon 工坊的圖示
  - 聊天：真角色、真對話紀錄、送出給 AI、即時回覆／正在輸入、已讀、表情包、通話
  - 信箱：真的慢信（讀、寫、燒）
  - 音樂：網易雲雲端播放器
  - 時鐘：計時器交給靈動島在背景倒數，回到時鐘時接上剩下的時間
  - 設定：介面工作室、網易雲、動效與靈動島；備份到檔案／從備份還原／清除全部資料（按住兩秒）是真的；AI 與語音 開新的 `AI.html`；外部服務／連線診斷 轉到舊 App 的對應頁
- `AI.html`＋`ai.js`／`ai.css`：AI 與語音（取代舊 App 的 #/me/ai）。服務商清單、先測試連線再存（`/api/providers`）、預設／修改／刪除、
  TA 傳的照片（`/api/settings/image`）、聲音克隆金鑰（`/api/settings/voice`）。DeepSeek 官方只剩 `deepseek-v4-pro`、`deepseek-flash`；
  `deepseek-chat`／`deepseek-reasoner`（2026/7/24 停用）不再出現，存著的設定會提示一鍵換掉。R1、V3、VL2 是開源權重：選了會自動切到
  Ollama 本機或自架端點，模型名稱換成 Ollama 標籤或 Hugging Face 名稱（VL2 只有自架）。
  豆包：BytePlus 國際站（ark.ap-southeast.bytepluses.com）或火山方舟（ark.cn-beijing.volces.com），Seed 2.1 Turbo／Pro、Seed 2.0，也能填接入點 ID（ep-…）。
  服務商圖示是原創的玻璃磚圖形（不是官方 logo），每一家都能換成自己的圖片（localStorage `warmth.ai.icons`）。
- `Abyss.html`＋`abyss-bridge.js`／`abyss-music.mp3`／`abyss-vapor.mp3`：夢境主畫面（使用者提供的開場與動態桌面，有兩種主題：深藍夢境＝月光湖面、
  蒸汽夢境＝薰衣草蒸汽波、復古視窗與自己的開場音樂；主題存在 `abyss.settings.theme`，用 `/home/claude/tools/build_dream.py` 從原檔產生，從原檔改了這幾處：
  儲存鍵改成 `abyss.*`、跳過它的示範登入與「連結 AI」步驟、Dock 的設定改開 WARMTH 設定、光暈與光粒亮度壓低）。
  `abyss-bridge.js` 把它接上 WARMTH：暱稱、真的預設模型與角色、圖示／Dock 打開真的畫面（電話＝主畫面的電話）、被蓋住時暫停繪製與聲音。
  可以在 設定 → 動效、靈動島與主畫面 設成主畫面（localStorage `warmth.os.home` = `abyss`，再加上主題）；第一次播完整開場，之後只播短版。
  以前選過深藍夢境、沒有主題設定的人維持深藍夢境（新版原檔預設是蒸汽夢境）。
- `wx.js`／`wx.css`：聊天的微信風格（單色玻璃，參考 LiquidUI）。另外疊一層消息／通訊錄／發現／我與自己的底欄，原本 React 的底欄只是藏起來；
  資料全是真的（對話、角色、未讀、網易雲播放狀態），跟著聊天室主題切深淺。開關：`warmth.fx` 的 `wxui`，切換時聊天會自己重新載入。
- `fx.js`／`fx.css`：動效庫（漸進模糊景深、邊緣模糊帶、卡片傾斜、點擊光效、液態玻璃分頁、Cover Flow、取色背景、共享元素飛行），由 `adapters.js` 按需載入：
  - 朋友圈（`moments`）：滑動時卡片依遠近模糊與縮放、上下緣漸進模糊（壓在 Dock 下面）、按住卡片傾斜、換好友分組時新內容由糊到清晰一層層浮上來
  - 音樂（`musicfx`）：搜尋框下的封面牆（點中間那張播放並飛進播放器）、專輯取色背景、迷你播放器第二行顯示正在唱的那句、一起聽房間的分頁泡泡可以拖
  - 細項旗標 `depth`／`edge`／`tilt`／`light`／`liquid`／`coverflow`／`tint`／`lyric` 預設都開；系統「減少動態」或 `warmth.lowpower` 時，會動的效果自動停
- `icons.js`＋`IconStudio.html`：Icon 工坊（17 種畫法＋導入圖片）。設定存 `localStorage` 的 `warmth.icons`，圖片存 IndexedDB（`warmth-os`／`icons`）。
- `Anima.html`＋`anima.js`／`anima.css`／`anima-cards.js`：ANIMA 次元小窩（個人小窩主頁、自介卡工坊 8 種模板＋「跟隨主題」可存成 PNG、谷子展示櫃、同好手帳、OC 圖鑑、JSON 備份）。
  資料存 IndexedDB `anima`（`kv`／`img`），只在這台裝置；同好的私人筆記不會出現在任何分享圖片；從 WARMTH 匯入的角色標成 NPC。
- ANIMA 主題（右上角調色盤＝主題工作室）：
  - `anima-themes.js`：39 個系列 × 20 款＝780 款。每款由名字裡的關鍵字決定配色、圖案、紋樣、卡片材質、頭像框、動態特效，再疊上系列的字體、導覽列、按鈕、播放器與分享卡模板；所有主題的文字對比都 ≥ 4.5。
  - `anima-look.js`：把主題套到畫面（CSS 變數、材質／頭像框／導覽列／按鈕的產生式 CSS、canvas 背景特效、按鍵音效）以及預覽縮圖。
  - `anima-studio.js`／`anima-studio.css`：瀏覽、搜尋、整頁試穿、收藏、混搭（配色、紋樣、裝飾、材質、不透明度、圓角、頭像框、特效、字體、版式，可復原／重做、草稿自動保存）、我的主題（存成 base＋覆寫，不改官方主題；可匯出／匯入 JSON）、日夜／四季／節日／每日隨機／自訂時段自動切換、畫質／省電／減少動態。
  - 設定存在 `kv` 的 `look`；上一次套用的變數另外快取在 localStorage `anima.lookc`，開啟時不會閃預設色。
- `Frames.html`＋`frames.js`／`frames.css`：頭像框工坊（設定、聊天的「我 → 更多」都能打開）。畫框引擎分四個檔：
  - `frame-core.js`（`window.FrameKit`）：形狀輪廓（解析式或描邊圖片）、18 種材質的 CPU 打光（從模糊的 alpha 算法線）、分層合成、36 種動態特效（12 類，全部在循環長度內首尾相接）、
    裝飾點選與變形、關鍵影格、稀有度（照內容算，不是隨機）、IndexedDB `warmth-frames`（`kv` 存設計與版本、`assets` 存上傳的裝飾圖）。
  - `frame-art.js`：約 75 個原創向量裝飾、23 種邊飾、13 種紋樣。`frame-lib.js`：10 個系列的配方，組出 500 款內建頭像框。
  - `frame-pack.js`＋`frame-pack/`：使用者提供的 16 個圓形頭像框與 12 張對話泡泡貼紙（WebP，量好每個框中間洞的圓心與半徑，頭像會自動對齊），
    以及照使用者參考圖風格原創的「粉色少女心」18 款。素材包的圖用 `pk:f01` 這種 id 引用，`FrameKit.assetImage` 會到 `frame-pack/` 載入。
  - `frame-export.js`：PNG（設定寫在 iTXt，可以再匯入）、WebP、SVG 向量、APNG／GIF／動態 WebP（全部在瀏覽器裡編碼）、JSON（連上傳的圖一起）。
  - 工坊：素材庫、形狀、材質、配色、裝飾（拖曳、縮放旋轉、手繪遮罩、取色）、特效、文字、圖層、動畫時間軸、AI 生成（`/api/ai/design` 用目前的預設模型；
    模型失敗時改用關鍵字在素材庫裡找最接近的）、場景預覽；復原／重做、存成多個版本（每個設計最多 30 版）、收藏與最近使用。
  - `frame-wear.js`：把裝備的頭像框戴到頭像上（localStorage `warmth.frames.equip`，`{ me, chars: { 角色 id: 設定 } }`）。聊天的微信風格與朋友圈有人戴框時才載入；
    清單裡是靜態圖，個人頁與朋友圈封面的大頭像會動。
- 桌寵（設定 →「桌寵小屋」、靈動島設定的「桌面桌寵」開關）：三種精靈 MIMI 棉花兔、NOIR 夜影貓、LUMI 水晶龍，全部用向量即時畫，32～512 px 都清楚。
  - `pet-rig.js`（`window.PetRig`）：角色引擎。種族 × 48 種形態（每族 16 種，含部件、配色、材質）× 玩家配色覆寫 × 姿勢；20 種材質；蛋的畫法（顏色、花紋、光澤、裂痕、發光、搖晃）。
  - `pet-props.js`：道具、場景（書桌、山、單槓、浴缸、床…）、粒子與頭上的符號。`pet-anims.js`：300 種動畫（12 類共享 240 種＋每族專屬 20 種），每種是身體動作、表情、手、道具、場景、粒子的組合；`pick()` 依性格挑自主動作。
  - `pet-store.js`（`window.PetStore`）：資料與規則，localStorage `warmth.pet2`（精靈、收藏品）與 `warmth.pet2.cfg`（桌面顯示設定）。陪伴值只增不減、每個來源每天有上限；Lv＝1＋陪伴值÷60；
    8 個階段（0／0／200／1000／3000／8000／20000／50000），成熟期開始依成長方向（探索、創造、智慧與餵食、玩耍、作息、清潔的次數）分支，都沒達成時走最接近的路線，解鎖過的形態都能換回來。
  - `pet.js`：外殼層的桌面桌寵（最多三隻，各自的動作狀態）。跟著 App：聊天對象在輸入、收到訊息、計時器（爬山，紅點是進度，時間到登頂並給陪伴值）、碼錶、網易雲播放、所在的頁面；
    閒著時依性格與狀態自己找事做、走動（避開按鈕與其他精靈；按鈕偵測會往 shadow root 裡找，每 3 秒檢查一次，站在按鈕或名牌蓋住按鈕就走開）、太久沒碰會睡著。標準大小 64 px（舊存檔自己調過的大小一次縮成三分之二）。陪伴值：每日首次、摸頭、一起聽歌 3 分鐘、計時完成；`adapters.js` 在備忘錄完成待辦、手帳有編輯時呼叫 `WarmthPet.earn()`。
  - `Pet.html`＋`pet-club.js`／`pet-club.css`：WARMTH PET CLUB。領養（選蛋、蛋的顏色花紋光澤、點蛋孵化、取名與生日、初始配色、性格、出生證明可存成圖片）、首頁舞台與四項狀態、
    照顧（餵食與做料理、洗澡、接星星小遊戲、出門探險帶回收藏品、換裝、換色與 20 種材質、名牌樣式）、分支進化與 15 秒進化動畫（可略過、重播、存收藏卡）、形態圖鑑、收藏品、動畫庫（可搜尋預覽）、桌面顯示設定。
    12 間小屋、自由擺放家具、商城、探索地圖與桌寵故事還在製作中，介面上都標了「製作中」，沒有假按鈕。

- 新霓市入境（`NeonEntry.html`，新霓市標題畫面的「新的人生 · 入境登記」）：獨立的單檔 App（入境閘口、捏臉、眼睛／髮型／配件工作室、拍照、市民證、選區、公寓生活），
  存檔在 localStorage `nnc.citizen.v1`、`nnc.cfg.v1`、`nnc.cno.v1`，不碰新霓市 2049 的 `warmth.neon.*`。外殼只加兩段小腳本：靈動島的相機／麥克風亮燈，
  以及第一個畫面畫好時呼叫 `WarmthOS.screenReady`；它自己有上方列，所以 `WOS.hasBack()` 回 true、外殼不補返回鍵，用左緣滑動或 Home 條離開。
  舊的入境登記（`Arrival.dc.html`，會建立 2049 的市民資料）留在標題畫面下方的「2049 入境登記（舊版）」。

- 扭蛋機（`Gashapon.html`，使用者提供的 Random Gashapon）：主畫面小組件「扭蛋機」有兩種大小。大的直接嵌入扭蛋機的小卡模式
  （`Gashapon.html?embed=home#widget`），可以在主畫面上轉；右上角「放大」用 `WOS.go` 從小組件放大成完整版。小的是輕量卡片，
  讀扭蛋機自己的 IndexedDB（`warmth-gashapon` → `prefs` → `daily`，資料庫不存在時不會建立），還沒打開的扭蛋不會先顯示數字。
  主畫面被別的 App 蓋住時，嵌入的扭蛋機設 `__gachaPause` 停止 3D；完整版離開時寫 `warmth.gacha.sync`，回到主畫面時小組件重新載入。

其他畫面目前照設計稿的原型邏輯運作（資料存在 `localStorage` 的 `warmth.*`），之後逐頁接上 App 的資料。

## 改畫面

直接改 `Xxx.dc.html`：模板在 `<x-dc>` 裡，邏輯在 `<script type="text/x-dc">` 的 `class Component`。
接資料請寫在 `adapters.js`（`WOS.adapt('畫面名', function (inst, WOS) { ... })`），避免改動設計稿本身。
