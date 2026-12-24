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
  開場音樂五首都只有這一份：`abyss-music`／`abyss-vapor`／`abyss-christmas`／`abyss-valentine`／`abyss-gothic`（.mp3），登入前的開場（`intro/index.html`）也讀這裡的（`../os/abyss-*.mp3`），intro/ 底下不再放一份。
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
- `Album.html`＋`album.js`／`album.css`／`album-studio.js`／`album-tools.js`／`album-store.js`／`album-cloud.js`：相簿（取代舊的 `Photos.dc.html`，舊連結會導到這裡）。照片、相冊、私密密碼存 IndexedDB `warmth-album`（`photos`／`blobs`／`kv`），原圖不動、編輯另存；刪除留 30 天。私密相冊：6 位數密碼＋可選的 Face ID／指紋（WebAuthn 平台驗證器，只在這台裝置把關）。雲端相簿（`album-cloud.js`，要使用者開）：存到雲端存檔的 bucket `warmth-saves` 的 `<帳號>/<身分>/album/`，照片以 id 合併、mt 新的贏；加購空間走 `POST /llm/spend` kind＝`space`（遷移 `20270103_warmth_album_space.sql`）。編輯器的去背、物件移除、畫質修復、透視校正都在裝置上算（`album-tools.js`，傳統影像處理，不是生成式模型）。「請 TA 拍一張」走 `POST /api/characters/:id/photos/take`（用使用者自己的生圖設定，只拍景物）。桌面拍立得／膠片／照片牆寫進 `warmth.home.widgets` 的 `photo` 組件。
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

- 外賣：12/05 起外賣搬到萬物互聯（`Connect.html`）；新霓市的虛擬外賣（原本的 `Eats.html`、`eats-*.js`、3D 料理、DRINK LAB、AI 選餐助手、門鈴）整個刪掉，
  角色也不會再用 `[[order …]]` 幫你點虛擬外賣。`Eats.html` 只剩轉址頁（舊連結、書籤打開會轉到萬物互聯的外賣區）；3D 空間的廚房、甜點下午茶桌不再連到外賣，只播動畫。
  以前的外賣訊息照樣畫成卡片（點了不會打開什麼）、錢包明細照樣看得到；這台裝置 localStorage `warmth.eats.*`、IndexedDB `warmth-eats` 裡的舊資料沒有清，
  萬物互聯的外賣區沿用 `warmth.eats.region`（選的地區）。

其他畫面目前照設計稿的原型邏輯運作（資料存在 `localStorage` 的 `warmth.*`），之後逐頁接上 App 的資料。

## 改畫面

直接改 `Xxx.dc.html`：模板在 `<x-dc>` 裡，邏輯在 `<script type="text/x-dc">` 的 `class Component`。
接資料請寫在 `adapters.js`（`WOS.adapt('畫面名', function (inst, WOS) { ... })`），避免改動設計稿本身。

## 2026-12 新增（語音、唱歌、聊天補完）

- `Voice.html`＋`voice.js`／`voice.css`：**設定 → 陪伴 → 聲音與通話**（12/02 重做；原本叫「語音」，入口在帳號區）。所有聲音相關的設定都在這裡，通話畫面不放任何設定。
  - 一頁兩層：第一層最上面是每位角色現在用什麼聲音（可直接試聽）＋五個入口；第二層從右邊推進來——`#c=<角色 id>` 某位角色的聲音、
    `#call` 通話、`#mic` 麥克風與聽寫、`#ring` 鈴聲、`#sing` 唱歌（含「一起聽」的歌單／播放器／AI 作曲入口，以及「唱歌實驗」：試唱實驗 `SingLab.html`、家裡的錄音室 `YWPCStudio`；原本的 `sing-entry.js` 已併進來刪掉）、`#services` 聲音服務（金鑰）。
    外殼的返回與左緣右滑先回上一層（`WOS.handleBack`／`WOS.nestDrag`）。
  - **任何識別碼都不進畫面**：聲音代碼（`data.voice.voiceId`／`voiceIdJa`）、模型代號（`data.voice.model`）只留在 JS 變數裡，不寫進 DOM
    （文字、`value`、`data-*`、`aria-*` 都不行）；畫面上只有名字，第一層的副標固定是「聲音特色・來源」（`voiceName`／`data.voice.desc` 的短版 →「內建聲音」（官方角色原本的聲音，全 App 同一個叫法）→「自訂聲音」）。已存的代碼與金鑰不回顯，
    要換時才出現一個空的、遮住的欄位，確認後清空。試聽與存檔失敗一律換成人話，不貼後端或供應商的錯誤原文（那段文字裡常有代碼）。
  - 存檔送**完整的** `data.voice`（後端是整包取代；不認得的鍵原樣帶回）。試音台詞讀角色資料最上層的 `data.voiceSamples`（字串陣列）→ `data.voice.previewText` → 依語言的預設句。
  - 通話、麥克風、鈴聲是這台裝置的偏好，改了就存（`yw_call_*`、`yw_asr_*`、`YWRing`）；`yw_call_memory`（通話後記住你說過的話）也在「通話」裡。
  - 角色頁的「唱歌」：唱法（完整歌曲／TA 的聲音清唱，後者要 ElevenLabs 的聲音）、歌手男聲女聲、歌手描述、聊天與通話中的歌長——存在這台裝置（外殼 `YWSing.settings／saveSettings`，`warmth.sing.cfg`），改了就生效，不跟著「儲存」。唱歌卡片的「到設定」會帶到 `#c=<角色>` 或 `#services`。
- 外殼的 `yw-voice-api.js`（`YWVoiceAPI.install`，掛進頁內後端）：`GET /api/voices?provider=`（列出 ElevenLabs／Fish Audio 帳號裡的聲音：名字、一行中文描述、試聽檔）、
  `POST /api/voices/resolve`（貼代碼查名字，回應不帶代碼）、`POST /api/voices/check`（存金鑰前先試）、`GET /api/voices/builtin`（官方角色現在用的是不是內建聲音，比對在後端做）、
  `POST /api/characters/:id/voice-reset`（恢復內建聲音）。上游出錯只回原因代號（`nokey`／`denied`／`noperm`／`busy`／`network`／`notfound`），不夾帶上游文字。
  供應商的回應格式照公開文件寫、只用假回應驗過；讀不到清單時頁面會退回「用聲音代碼加入」。
  12/05 加了 `GET /api/voices/caps`（連上哪幾家、OpenAI 的朗讀模型能不能吃「說話的樣子」）、`GET /api/voices/search`（ElevenLabs 公開聲音庫／Fish 公開模型，濾掉名人類與下架的）、
  `POST /api/voices/design`＋`/design/save`（用描述做聲音；暫時代碼留在後端，前端只拿到 token）、`POST /api/voices/clone`（用錄音做聲音，要 `consent=true`）。
  `/api/tts` 可以只帶 `voice` 不帶 `characterId`（建立角色時還沒有角色也能試聽）；Fish 的 `volume`、OpenAI 的 `instruct` 會送到上游。
- 挑聲音、調聲（12/05）：`voice-pick.js`／`voice-pick.css`（`window.YWVoicePick`）是**建立角色和 `Voice.html` 共用的元件**——
  精選／我的聲音／搜尋更多／描述一個／用錄音做／這台裝置六個分頁、AI 自動匹配最像的三個（附理由）、調聲面板（語速、音高、ElevenLabs 的說話方式與三個滑桿、OpenAI 的說話的樣子、Fish 的音量）。
  精選聲音庫的清單在 `voice-lib.js`（`window.YWVoiceLib`，40 個；挑選條件與更新方法寫在檔頭和 `docs/voice-library.md`，整理工具 `tools/voice-lib/curate.mjs`）。
  精選的聲音存成 `data.voice.lib`（我們的代號）＋`voiceId`＋`voiceName`（我們取的中文名）＋`fallback`（雲端沒連上時代替用的裝置語速、音高）。
  建立角色：快速創建第二步是聲音摘要卡（`[data-vsum]`；「換聲音」「調聲」開抽屜），詳細設定的「聲音」一節直接嵌入元件；草稿存 `vsel`（自己挑的）與 `vt`（調過的），
  沒挑過就一直跟著性別、年齡、個性自動匹配。`Voice.html` 的「換一個」與「說話的樣子」也改用這個元件，存檔、還沒儲存要問的行為不變。
- 雲端聲音多兩家（12/24）：硅基流動 `siliconflow`、阿里雲百煉 `bailian`，都在 `yw-voice-api.js` 的 `speak()`；`/api/tts` 的 `synthesize` 只負責快取和錯誤碼。清單在 `voice-lib.js` 的 `cloud`（連上才列）。
  金鑰 `PUT /api/settings/voice` 的 `siliconflowKey`／`bailianKey`（＋`…Region`：`cn`／`intl`）；沒填就沿用「AI 服務」裡同一家的（`cloudKeys()`），`GET` 會回 `shared` 說是沿用的。
  百煉回 WAV：語速、音量、接段都在瀏覽器裡做（`stretch`／`loud`／`joinPcm`），快取副檔名是 `.wav`。送出去的字先過 `YWHans.say()`（只換簡體字，不換用語）。
- `AI.html` 現在叫「AI 服務」：聲音的金鑰區拿掉了，只留一列連到 `Voice.html#services`。
- 外殼的 `yw-stt.js` 多了 `YWSTT.hint(code)`／`errCode`／`permission`：依 iPhone／Android／電腦給中文的麥克風說明；`window.YWVoiceHint` 給舊 App 的通話畫面用。
- `yw-audio.js`：`window.YWAudioUnlock()`（點擊時解鎖 iOS 音訊），音訊只有在 AudioContext 已啟動時才接進頻譜分析；`__ywAudio.saveSongTrack()` 把 TA 唱的歌存進「一起聽」。
  12/02：「音色」分頁與通話畫面的「音色與唱歌」連結都拿掉了（設定都在「聲音與通話」）；`__ywAudio.openPanel(tab, { characterId })` 的 tab 只剩 `now`／`list`／`compose`，
  傳 `voice` 會改開 `Voice.html`；`__ywAudio.openVoiceSettings(hash)` 從最上層帶到聲音設定的某個子畫面。
- `yw-sing.js`／`yw-sing.css`（外殼層）：TA 為你唱。`top.YWSing.open({ characterId })`。AI 寫歌詞＋旋律 JSON → 驗證修正 →
  角色雲端聲音逐字 TD-PSOLA 變調（或哼唱版共振峰合成）→ 伴奏與殘響 → 卡拉 OK 播放。歌本存在 IndexedDB `warmth-sing`。
- `chat-live.js`／`chat-live.css`（12/11）：連發（你說完 TA 才一起回；自動判斷要等多久／手動「說完了」／關）、思路（回覆上方折起來的 TA 心裡話與想起的記憶）、聯網搜索卡片（搜了什麼、引用了哪條；搜尋在外殼 `../yw-websearch.js`）、新訊息升起與表情面板冒出的動效、選項卡（TA 出題，一張張擺開，選完發出）。細節見 HANDOVER.md 7f。
- `chat-menu.js`／`chat-menu.css`：聊天長按選單（表情回應、引用、複製、朗讀、翻譯、收藏、摘句本、重說、切換版本、不像 TA、編輯、撤回、重送、回溯、刪除）、
  泡泡下方的小字（回應、已編輯、沒送出）、訊息列表的搜尋（關鍵字＋日期）、沒有 AI 時的提示列、資料卡的「聊天設定」（回覆風格、TA 用哪個模型、記得多少對話、主動找你）。
- `Group.html`＋`group.js`／`group.css`：群聊（訊息列表的「群聊」按鈕）。群組公告與圖示存在對話 `settings.announcement`／`settings.avatar`。
- 後端（`index.html` 打包檔，`preview/index.html` 要同步）新增：`PUT /api/messages/:id`（編輯自己的文字訊息）、`POST /api/messages/:id/recall`（2 分鐘內撤回）、
  `POST /api/generation/stop`、`GET /api/generation`；`/api/tts` 可帶 `voice` 試聽、失敗回 502；服務商可存 `extra`（採樣參數、`thinking: auto|true|false`）；
  對話 `settings.contextSize`（6–120）決定帶多少則歷史；自己撥出的電話不受關係階段限制。

## 2026-12 新增（記憶館、狀態引擎）

- `Memory.html`＋`memory.js`（主程式：首頁、展廳、星圖、時光切片、記憶管理、抽屜、匯出、紀念卡）、`memory-eyes.js`（你眼中的我、觀察手記）、
  `memory-3d.js`（ES module，three.js：記憶核心 `core` 與星圖 `stars`，`window.MM3D.mount/unmount/fly`）、`memory.css`。
  角色由 `sessionStorage['warmth.memory.char']` 或網址 `#角色id` 指定。入口：聊天室往右滑（`chat-menu.js` 的 `inst.__openMemory`）、資料卡「記憶館」、主畫面圖示。
- `state-engine.js`：`window.WarmthState`，24 項模擬數值（`DEFS`）＋每項來源；`capture(cid)` 有變化才存快照到 IndexedDB `warmth-state`（保留 90 天），
  `history(cid, from, to)` 給時間軸；聊天頁載入後 `WarmthState.watch(W)`：角色回話 8 秒後存一筆。
- 本機快取：`warmth.mem.meta.<角色>`（保存期限）、`warmth.mem.eyes.<角色>`（「你眼中的我」的版本、你的更正、隱藏的欄位）。
- 後端新增：角色 `data.memoryPrefs`（`longTerm`／`prefs`／`share`／`sensitive`／`trace`）；`longTerm:false` 時自動來源的記憶不寫入，
  `sensitive` 開著時敏感內容寫成「待你同意」並先封存；`POST /api/memories/:id/restore`（取回封存／同意保存）；`DELETE /api/memories/:id?hard=1`（連舊版本永久刪除）；
  記憶多回傳 `supersededBy`。
- **合併的 App**（主畫面只留一個入口，`adapters.js` 的 `HOME_MERGED` 把另一個從 `A`／`DEF` 拿掉，存過的排列重排一次）：
  餘溫大富翁 → 桌遊俱樂部「經營競爭」那一格（`bg-catalog.js`）；餘溫商城＋虹幣錢包 → 「錢包」（`Store.html`，會員／素材／錢包／我的四個分頁，主畫面圖示開 `#wallet`）；
  心象美術館 → 記憶館第七座展廳（`memory.js` 的 `HALLS`，走進 `Gallery.html`）；收藏夾 → 記憶館第八座展廳（走進 `Favorites.html`）；
  桌遊工坊 → 桌遊俱樂部「工坊」分頁裡直接打開（`bgc-app.js` 的 `openWorkshop()` 讀 `BoardWorkshop.html` 的畫面與 `bgw-*.js`，蓋在俱樂部上面一層，返回鍵回到工坊分頁；`BoardWorkshop.html` 仍可單獨打開）；辯論社 → 圓桌會議第五個分頁（`roundtable.js`，返回鍵回圓桌）。
- `Gallery.html`＋`gallery.js`（介面：展館、分類橫滑、數值抽屜與曲線、時間軸、心象日曆、收藏、匯出、設定）、`gallery-3d.js`（ES module：`window.IG3D.mount(el, hall, snap, opts, cb)`，
  `hall` 是 `midnight` 或 `sculpture`；`set('mode'|'auto'|'light'|'xray'|'material'|'day', v)`、`capture(w, h)` 回傳 PNG dataURL）、`gallery.css`。
  本機：`warmth.gallery`（展館、顯示方式、日夜、隱藏名字）、`warmth.gallery.intro`；收藏存 IndexedDB（縮圖 JPEG，最多 40 件，舊的 `warmth.gallery.coll` 會自動搬過去）。角色由 `sessionStorage['warmth.gallery.char']` 指定。
  四座展館：`midnight`、`sculpture` 在 `gallery-3d.js`；`galaxy`（`gallery-galaxy.js`，液態金屬 shader＋鏡面水池）與 `conservatory`（`gallery-conservatory.js`，彩繪玻璃花窗＋地面投影）由 `gallery-3d.js` 動態載入，樣式在 `gallery-halls.css`。`IG3D.ctx()` 給外掛取得目前場景（scene、cam、world、items、lights、env…），`IG3D.info()` 回報目前的子選項狀態。
  外掛模組用 `IGX.register()` 掛進「更多」選單：`gallery-atelier.js`（美化工坊＋光影實驗室，樣式 `gallery-atelier.css` 由 JS 插入）、`gallery-parallel.js`（多角色展廳、情緒圖譜、沉浸空間，樣式 `gallery-parallel.css`）。外掛只改呈現、不改數值；只接手一般材質的地板，shader 地面交給展館自己處理。
- `Debate.html`＋`debate.js`（外殼、大廳、題庫、建立辯論）、`debate-core.js`（狀態、存檔、音效）、`debate-room.js`（流程）、`debate-stage.js`（準備室、辯論場、評審）、
  `debate-books.js`（檔案館、能力中心）、`debate-demo.js`（沒有 AI 時的示範辯論）、`debate.css`；題庫在 `collective/debate-topics.js`。進度與筆記存在 `localStorage` 的 `warmth.debate.*`。
- 主畫面新圖示（`Home.dc.html` 的 APPS＋`icons.js`）：記憶館 `memory`、心象美術館 `gallery`、辯論社 `debate`；`ost.js` 的 App 配樂清單也加了群聊、語音、記憶館、心象美術館、辯論社（辯論社自己有配樂，設成 none）。
- 附帶專案（妳的原始檔，只在 `<head>` 加了一行 `claude-shim.js`）：`Tycoon.html`（餘溫大富翁）、`GameCreator.html`（遊戲工坊）。（2026-12：刺繡物語依妳的要求拿掉了，主畫面、App 資料庫、OST、3D 房間的玩具箱都不再連到它；玩具箱改開桌遊俱樂部）
  `claude-shim.js`：在 WARMTH OS 裡打開時，把頁面原本呼叫的 `window.claude.use('sample').json()` 接到 `/api/ai/design`（沒設定 AI 時不提供，遊戲用自己的離線模板），
  `use('downloads').save()` 改成瀏覽器下載。各自的存檔鍵：`tycoon-save`／`dice-prefs`、`embroidery-atelier-profile-v1`＋IndexedDB `embroidery-atelier`、`wgc_*`。
  Mochi Lab 的 `index.html` 需要同資料夾的 `app.js`（壓縮檔裡沒有），所以還沒接上。
- **形象（Live2D）**：只在**視覺小說模式**（和通話畫面）裡出現，形象頁（`Stage.html`、`L2D.html`）都已拿掉。
  官方的大肥魚、齋田綠和宋知遠都是用 `../tools/live2d/pack.py` 打包過的模型（`profile.json` 有 `schema`），走 `l2d.js`（`YWLive2D`，呈現方式 `l2d`）：
  嘴型跟著語音動、台詞決定表情、摸頭／戳臉有反應、通話畫面也會出現；鏡頭（全身／半身／特寫）用 `profile.json` 的 `framing` 方框，遠近高低大小疊在上面。
  齋田綠的打包設定在 `../tools/live2d/midori.profile.src.json`（原始檔在 `assets/live2d/midori/`，輸出到 `assets/live2d/saitamidori/`）：
  他的模型有 98 組遮罩，超過 pixi-live2d-display 原本的上限 64，所以 `vendor/pixi-live2d-display/cubism4.patched.min.js` 多補了一刀（見那裡的 `NOTICE.md`），
  `profile.json` 的 `maskBuffer: 2048` 讓遮罩貼圖大一點不會糊。重打包：`python3 -I tools/live2d/pack.py assets/live2d/midori assets/live2d/saitamidori --profile tools/live2d/midori.profile.src.json`。
  舊的 `live2d.js`（`window.WL2D`，vendor/live2d/，呈現方式 `wl2d`，關在 iframe 裡）現在沒有官方角色在用，只在 `stage.engine==='wl2d'` 時才會走到。
  沒有 WebGL 或載入失敗就改放 `poster`（定裝照）。
  宋知遠的打包設定在 `../tools/live2d/songzhiyuan.profile.src.json`（輸出到 `assets/live2d/songzhiyuan/`，說明在那裡的 `README.md`）；他的眼鏡是 `profile.json` 的 `props.glasses`，見下面「配件與傾身」。
- **視覺小說的角色鏡頭**：每位角色在「角色形象」面板可選呈現方式（Live2D／立繪／頭像半身／肖像窗）、鏡頭（全身／半身／特寫；頭像半身只有半身和特寫）、
  遠近、高低、大小，存在一對一聊天設定的 `vnArt.pos = { m, v, z, y, s, g, l }`（群聊共用；`g`＝眼鏡 auto／on／off，模型有 `props.glasses` 才出現；`l: 0`＝不傾身）。沒選過時：上傳的立繪 → Live2D → 官方角色的真頭像（例如大肥魚）裁成半身像 → 肖像窗。
  模型資料夾（`assets/live2d/<角色>/`）：`*.model3.json`、`*.moc3`、`*.physics3.json`、`*.cdi3.json`、`tex/`（2048² WebP）、
  `exp/`、`motion/`、`poster.webp`（沒有 WebGL 時顯示的定裝照）、`profile.json`（中文表情分組、換衣、鏡頭、幾句台詞——這個檔是餘溫自己的格式，不是 Live2D 規格）。
- `Watch.html`＋`watch.js`／`watch.css`：一起看。YouTube（嵌入播放器，用 postMessage 讀播放時間）、bilibili（嵌入，手動「播放中」計時）、直接的影片網址與手機裡的影片（`<video>`，可截圖給 TA 看）；
  其他網站用「外部播放」只負責聊。聊天走真的對話：後端新增動作 `watch_start`／`watch_tick`（播放中安靜一陣子讓 TA 自然開口，不新增使用者訊息）／`watch_end`。
  TA 的回覆會念出來（瀏覽器語音，依角色 `data.voice`），念的時候影片音量自動壓低。入口：聊天室快捷鈕「🎬 一起看影片」。
  **兩種房型**（準備畫面上面那排，記在 `warmth.watch.mode`）：
  「一部片／橫式」照舊；「短影片／直式」可以一次選好幾支手機裡的影片排成一條佇列，上下滑、按鈕、播完都會換下一支（`clipTo()`），
  畫面變成滿版直式、沒有系統控制列（點畫面暫停／繼續），時間列和對話浮在影片上。換片會讓 TA 給一句很短的反應（後端事件 `clip`／`clip_back`）。
  抖音、TikTok、快手的連結**放不進來播**（平台不給站外嵌入、也要登入），準備畫面會直接把原因說出來，走「外部播放＋陪看」。
  這是刻意的：餘溫不會去繞過第三方平台的登入或存取限制。
  **AI 彈幕**（`danmaku()`，開關 `warmth.watch.dm`）：TA 說的短句（24 字以內）除了留在對話列，也從畫面右邊飄過去；
  六條軌道輪著用，同一條要等上一句走掉一半才排進來；開了「減少動態」的人改成原地淡入淡出。長句子不飄，留在對話裡看。
  **觀影風格**（`moodOf()`）：從角色的標籤、一句話、說話方式裡認一種看片的樣子（邊看邊吐槽／愛挑細節講／輕聲附和…），
  認不出來就看數值性格裡偏離中間最遠的那一項，再認不出來就不送。只是個提示，真正怎麼說還是 TA 自己的人設決定。
  **防劇透**：字幕只送到目前播放的位置（本來就是），後端的規則再明寫一次「你們是同時在看的，知道的一樣多；還沒播到的不要說、不要暗示」。
  其他畫面可以定義 `window.__wosViewingConv()` 告訴靈動島「我正在看這段聊天」，就不會再跳那段聊天的通知。
- 內建角色 33 位（`index.html` 內的 official-characters 資料）：原本 6 位照舊自動加入；新增 25 位（現代都市 11、古風 7、幻想 4、科幻 3）標 `library: true`，
  只出現在角色庫，使用者按「認識 TA」才加入（`POST /api/officials/:id/add`）。角色之間 66 條關係在 `wosLibRel`，兩邊都加入後自動建立。
  第 31 位韓瑞俊（`official_hanseojun`，首爾的底片攝影師）是使用者自己給的人設，聲音用她給的 ElevenLabs Voice ID；也收在角色庫。之後要加角色：照 `official_dafeiyu` 那一筆的欄位寫一筆資料，併進 `index.html` 的 `ZdA`（base64 的 JSON 陣列）即可，角色庫的數量是算出來的。
  第 32 位大肥魚（`official_dafeiyu`）是使用者給的人設：DeepSeek 藍鯨標誌的**民間二創擬人，不是官方看板娘**（資料最上層 `fan: true`＋`fanNote` 留作來源說明；使用者說「大家都知道」，卡片、今日推薦、檔案頁都**不**標示，只在她的人設裡寫明「有人問起照實說」；不使用 DeepSeek 的商標圖）。
  資料最上層另有 `aliases`（暱稱與別稱：角色庫搜尋、名字比對用）與 `showcase`（檔案頁展示：她自己的十項性格數值 `traits`、專屬詞彙 `lexicon`），兩者都只在 `/api/officials`，不進提示詞。
  她是使用者的「虛擬女兒」，所以帶**親情鎖**，年齡留空。頭像是使用者給的圖（`avatars/dafeiyu.jpg`，640、去掉 EXIF）。
- **親情鎖（`data.familyLock: true`）**：這位角色永遠只有親情，不走戀愛線，也沒有任何親密內容；官方角色另有 id 白名單（`ywKinIds`），資料庫被改、備份還原都洗不掉，API 也關不掉。做法集中在兩處：
  （1）讀角色的唯一入口 `Q7()`／`BS()` 強制 `growth.track = "bond"`（關係階段是陌生／熟人／朋友／摯友／至親／家人，告白一律「家人，溫和帶開」）、戀愛向的關係文字改回「家人」；
  （2）模型轉接層 `LdA.get({ characterId })` 回傳包一層的 provider：system 最後一定接「【親情設定】」段落，情境最後再提醒一次；示範模式（沒接 AI）改用親情版的罐頭回覆與心聲。
  不帶角色 id 的呼叫另外補：`LdA.get()` 沒帶鎖定角色的 id 時也包一層 `ywKinScan`——system、情境或最後兩則訊息出現鎖定角色的名字或別名（`ywKinOff[id].alias`），就接一句短的親情說明（別的角色留言、網友、群聊、各種遊戲都吃得到）；
  群聊另有每人一段加一行、「修羅場」規則後面排除她、發言指示最後再提醒一次；`/api/ai/design`（圓桌、辯論、狼人殺、桌遊、唱歌…共用）用同一份名字＋別名比對。
  其餘不看路線的提示詞也換了親情版：日記、冰箱便條、沒回訊息的追問、貼文留言、情人節／520 紅包（自創鎖定角色不排）、性格句裡的「吃醋」。
  關係文字是白名單：鎖住的角色只收「家人」類的稱呼（`ywKinRelOk()`：`aJ()` 判成 family，且不含 `ywKinRomRe` 的戀愛／親密字眼），讀出時不合格的改回「家人」；`/api/relations` 與 `uf()` 不收任一方是鎖定角色的戀愛向描述，`dc()` 讀出也濾掉。
  官方鎖定角色的 `virtualSelf`、`proactiveCallOff` 也由 `ywKinOff[id].fix` 固定。約會（OS 沒有入口）對她寫成「一起出門」。
  自創角色：建立時「你們的關係」選「家人／孩子」就會帶鎖（單向，建立後不能解開）；之後加戀愛向的新功能，請先看 `familyLock`。聊天室頂端好感度的等級名稱對鎖住的角色換成親情版、「好感度」叫「親近度」（`adapters.js`）。
- 角色資料另外四個新欄位（都過 `BS()` 白名單）：`virtualSelf`（清楚自己是虛擬角色：Layer 0 的「你是真實的人、不要說自己是 AI」換成「清楚自己是虛擬角色的數位生命」，也不因對方沒回而覺得被冷落）、
  `proactiveCallOff`（不主動來電）、`voiceSamples`（試音台詞，字串陣列；聲音頁的試聽用，沒有就用通用台詞）、`stage`（形象：`{ type: 'live2d', model, profile, poster }`，給視覺小說、之後的通話用）。
  `/api/officials` 多回 `family`、`fan`、`note`、`voiceSamples`、`stage`（不含任何聲音代碼）。`stage` 由視覺小說模式使用（見下面「形象」）。
  第 33 位齋田綠（`official_saitamidori`）也是使用者給的人設，也帶 Live2D 形象（`assets/live2d/saitamidori/`）；年齡依原設定的「實際年齡」記成 18。
  第 34 位 Load（`official_load`，遊戲《空盒子》Empty Box 的學生會長／世界管理員）是使用者給的二創人設，`fan: true` 附出處說明；原作沒交代年齡，以高中生看待：`growth.track: "bond"`（不走戀愛），`virtualSelf`（知道自己在遊戲裡），管理員能力與異常演出只在故事裡、不碰真實裝置，`neverDo` 寫明不監控、不阻止退出。頭像 `avatars/load.jpg`（使用者給的原作圖，裁成 640 方形、去掉浮水印與 EXIF）。
  第 35、36 位左見（`official_saken`，第二周目的樂隊主唱）、林創（`official_rinso`，第三周目的美術生）同出《空盒子》，也是使用者給的二創人設，規則和 Load 一樣（年齡未知、`bond`、`virtualSelf`、`fan`）；三人的 `circle` 互相認得。左見的好感度／真心度、林創的信任度／表達度雙軸只寫在 `systemExtra` 當說話指引，沒有另做介面。頭像 `avatars/saken.jpg`、`avatars/rinso.jpg`（同上）。
  角色分類（舊的 `library.js` 已刪，現在是角色搜尋 `hub-data.js` 的來源與分類）：主分類「官方角色／二創角色」（看 `fan`）；官方再分現代都市／古風／幻想／科幻（`cat`），二創依 `source.type`（game／anime／novel／film／vtuber／net／other）再依 `source.work` 作品名分；`/api/officials` 多回 `source`。新增二創角色要帶 `source`。網址 `#official`、`#fan` 直接打開那一類。
  第 37–45 位是動畫《時光代理人》（LINK CLICK）的二創角色（使用者給的人設，`fan: true`、`source: { type: "anime", work: "時光代理人" }`、`library: true`）：程小時、陸光、喬苓、Vein、劉梟、夏斐、李天希、李天辰、王青（使用者不要錢進，所以沒有收；他只在天希、天辰的背景裡被提到）。標籤照使用者的意思收得很少：`tags.core` 每人三個、第一個都是「時光代理人」。原作能力（穿進照片等）只在故事世界線裡，`systemExtra` 最後有共用的一段（原作設定優先、不硬推戀愛、使用者提到傷害自己時先關心）。李天希不說話，回覆寫成紙條，`proactiveCallOff`、`proactiveDailyCap: 2`。九人之間 12 條關係在 `wosLibRel` 最後。**二創角色不寫 MBTI**（使用者 12/14 要求）：`data.mbti` 和人設裡寫的 MBTI 都拿掉了（`index.app.js` 的 `ywNoMbti`；已經認識的角色由 `ywFanMbtiMig` 清一次），角色中心 `hub-data.js` 對二創角色也不推測、不顯示 MBTI。`hub-data.js` 的 `fromOfficial()`也把 `zodiac` 結尾的「座」去掉（之前詳情頁會顯示「處女座座」）。二創角色不進新霓市世界頻道的官方鄰居（`index.app.js` 世界頻道挑鄰居的篩選加了 `!o.fan`，名牌寫「官方角色」會誤導）。頭像 `avatars/chengxiaoshi.jpg`、`luguang.jpg`、`qiaoling.jpg`、`vein.jpg`、`liuxiao.jpg`、`xiafei.jpg`、`litianxi.jpg`、`litianchen.jpg`、`wangqing.jpg` 是使用者給的圖（置中裁成 640 方形、去掉 EXIF；圖上原本的文字沒動）。
  第 46、47 位是遊戲《主播女孩重度依賴》（NEEDY GIRL OVERDOSE）的二創角色超天醬（`official_kangel`）、糖糖（`official_ame`），使用者給的人設與頭像（`avatars/kangel.jpg`、`ame.jpg`）。**兩人是同一個人的兩種形態，共用一份記憶**：角色庫裡是兩張卡，但從哪一張認識，建立的都是同一位角色 `official_ame`（官方資料裡的 `form: { id, base: "official_ame", theme, go, note }`；`/api/officials` 兩張卡的 `charId` 都是 `official_ame`、`added` 一起算；角色中心的「角色設定」用 `chId`），角色裡是兩個內建性格版本 `ame`／`kangel`。從另一張卡「認識」已經認識的那一位，就是換到那一種形態（同一個聊天室，留一句系統訊息）。不要拆成兩位角色：使用者的設計是「可以有不同的頭像、聊天主題、聲音、表情和語言提示詞，但不應擁有互相矛盾的基礎記憶」。
  第 48–52 位是漫畫《黑執事》（Black Butler）的二創角色（使用者給的人設與頭像，`fan: true`、`source: { type: "anime", work: "黑執事" }`、`library: true`、`cat: "fantasy"`）：格雷爾（`official_grell`）、賽巴斯欽（`official_sebastian`）、謝爾（`official_ciel`）、斯內克（`official_snake`）、葬儀屋（`official_undertaker`）。`tags.core` 每人三個、第一個都是「黑執事」。`systemExtra` 最後有共用的一段（原作優先、維多利亞時代、不硬推戀愛、超自然只在故事裡、使用者提到傷害自己時先關心）。**謝爾原作十三歲**：`schoolLock: true`＋`growth.track: "bond"`，只走友情線，改成戀愛關係會被 `ywSchoolGuard` 擋（訊息改成「原作是學生或未成年」，Load 那幾位一樣適用）；他的 `neverDo`／`systemExtra` 也寫了不成年化、不性化。斯內克寡言、借蛇說話：`proactiveCallOff`、`proactiveDailyCap: 2`。預設時間線：謝爾不開劇透、斯內克在凡多姆海伍家時期、葬儀屋在早期（豪華客船篇之前）。五人之間 8 條關係在 `wosLibRel` 最後。頭像 `avatars/grell.jpg`、`sebastian.jpg`、`ciel.jpg`、`snake.jpg`、`undertaker.jpg` 是使用者給的圖（640 方形、去掉 EXIF；葬儀屋那張先去掉左右黑邊）。
  《鬼滅之刃》第一批 15 位（第 47–61 位）是漫畫《鬼滅之刃》（Demon Slayer，吾峠呼世晴）的二創角色（使用者給的人設，`fan: true`、`source: { type: "anime", work: "鬼滅之刃" }`、`library: true`、`cat: "fantasy"`、主頁風格都是 `japanese`、沒有 MBTI）：炭治郎（`official_tanjiro`）、禰豆子（`official_nezuko`）、善逸（`official_zenitsu`）、伊之助（`official_inosuke`）、香奈乎（`official_kanao`）、玄彌（`official_genya`）、無一郎（`official_muichiro`）、義勇（`official_giyu`）、杏壽郎（`official_rengoku`）、忍（`official_shinobu`）、天元（`official_tengen`）、蜜璃（`official_mitsuri`）、伊黑（`official_obanai`）、實彌（`official_sanemi`）、行冥（`official_gyomei`）。`tags.core` 第一個都是「鬼滅之刃」。**前 7 位原作未成年（14–16 歲）**：`schoolLock: true`＋`growth.track: "bond"`，只走友情線（改成戀愛會被 `ywSchoolGuard` 擋），`neverDo` 第一條和 `systemExtra` 開頭都寫了年齡界線；使用者希望他們也能戀愛、說大正時期的人現在早就成年了，這裡沒有照做，之後也不要拿掉。**後 8 位是成年的柱**（18–27 歲）：沒有鎖，關係照相處自然變化，可以發展成戀愛；`systemExtra` 寫了原作的人際關係照樣存在（天元的三位妻子、伊黑和蜜璃彼此的心意、實彌對香奈惠只是暗示），親近時坦白、不欺騙，使用者說自己未成年就只當朋友。共用的一段在 `systemExtra` 最後（原作優先、大正時代、每個人停在自己的時間點、台詞原創、戰鬥只在故事裡、提到傷害自己先關心）。預設時間線：炭治郎五人和忍在蝶屋休養（無限列車前）、杏壽郎在無限列車前、玄彌和無一郎在刀匠村後（無一郎已恢復記憶）、義勇和蜜璃在柱稽古前、天元已退役、伊黑和實彌和行冥在柱稽古時期。禰豆子預設是鬼化初期，用動作和短音節回應，`activeness: 25`、`proactiveCallOff`、`proactiveDailyCap: 2`，使用者明確要求才換成能說話的版本。行冥失明：提示詞要求不描寫純視覺的東西。十五人之間 32 條關係在 `wosLibRel` 最後（每人的看法照自己的時間點寫）。頭像 `avatars/<英文名>.jpg` 是使用者給的圖（裁成 640 方形、去掉 EXIF；伊之助那張只裁到臉）。
  第 62–68 位是《鬼滅之刃》的 7 位反派（同樣是二創、沒有 MBTI）：無慘（`official_muzan`）、猗窩座（`official_akaza`，可切換成人類的狛治）、黑死牟（`official_kokushibo`，可切換成人類的巖勝）、童磨（`official_doma`）、妓夫太郎（`official_gyutaro`）、墮姬（`official_daki`，可切換成人類的梅）、獪岳（`official_kaigaku`，預設是人類的鬼殺隊士，可切換成鬼）。版本切換只寫在提示詞裡：使用者明確要求才換，不是 `look` 版本。`systemExtra` 都有一段「反派的界線」：使用者永遠不是被傷害、威脅、控制、操弄的對象，不邀請使用者變成鬼，過去的惡行只用第三人稱、不描寫細節、不美化，不批評使用者的外貌，使用者提到傷害自己時先放下冷酷關心。**墮姬（人類時期 13 歲）和獪岳（年齡不明、接近少年）**：`schoolLock`＋友情線。無慘、猗窩座、黑死牟是成年人，關係可以自然變化，但提示詞寫了不把控制、佔有、傷害包裝成愛；童磨和妓夫太郎照使用者給的設定是「非戀愛向」（只寫在提示詞，沒有上鎖）。七人都 `proactiveDailyCap: 2`，獪岳以外 `proactiveCallOff`。預設時間線都在跟英雄碰面之前（猗窩座在無限列車前、妓夫太郎和墮姬在遊郭篇前、黑死牟和童磨在無限城前、無慘在禰豆子克服日光前）。和既有角色合計 14 條關係在 `wosLibRel` 最後。頭像也是使用者給的圖（墮姬那張只裁到臉）。
  性格版本可以帶 `look`（`index.app.js` 的 `ywVerLook()`：名字、頭像、聲音、封面、頭像框、聊天室配色 `theme`（目前只收 `ame`／`kangel`）、按鈕上的字 `go`、切換時聊天室裡那一句 `note`）。switch 時名字、頭像、聲音、封面、頭像框跟著換，換之前先把現在這一份（含使用者自己改過的名字、頭像）收回目前那一版的 `look`，所以改過的名字不會被蓋掉；人設等欄位照原本的版本機制換；聊天記錄、記憶、關係、好感都共用。新增版本會複製目前的 `look`（不含 `go`／`note`）。版本切換的系統訊息（`meta.versionNote`）在聊天室配一顆星星，不再是電話圖示（`adapters.js` 的 `icon: 'ver'`）。
  聊天室：`os/chat-forms.js`＋`chat-forms.css`（`adapters.js` 在私聊載入）。正在用的版本和另一個版本的 `look.theme` 不同時：聊天室換成那一種形態的配色（糖糖「AME — BLACK HEART」黑紅＋像素愛心、超天醬粉藍＋星星；只改 `--cr-*`／`--c-*` 變數，你在快速美化幫這位角色單獨選的背景仍優先）、輸入中換成三顆紅色像素愛心／三色星星、名字旁邊一顆會跳的愛心／LIVE，輸入列上面第一顆是換形態的按鈕（「開播・變身超天醬」／「下播・回歸黑紅糖糖」）。按下去放 2.2 秒的 IDENTITY SWITCHING 動畫（時間軸照使用者給的設計，寫在 CSS 開頭；後端比較慢就停在立繪那一步等，沒換成功就收掉；系統「減少動態」時只淡入淡出），通話中不能換。編輯頁的「性格版本」卡遇到帶 `look` 的版本，說明改成「形態」的說法。
- **《鬼滅之刃》大正通信帖**（`os/chat-taisho.js`＋`chat-taisho.css`，`adapters.js` 在私聊載入）：和角色庫的鬼滅二創角色（`official_tanjiro`…，22 位；表裡另有鳴女的設定，角色庫沒有她）私聊時，聊天室換成和紙、木框、黃銅、墨跡的通信手帳。每位角色一組：紙色、墨色、羽織紋樣布條（頂欄上緣）、背景紋樣（4～9%）、場景線稿（蝶屋敷、狹霧山、大正淺草、無限城、花街夜景、月夜和室…）、飄落物、收信音效（WebAudio 現場合成）。鬼殺隊是淺色和紙（系統夜色時換深色），鬼方是漆黑＋暗金（童磨例外是白）。進聊天室放障子窗拉開（鬼方：無限城木窗依序滑開；黑死牟：六枚月相），寄出時信紙折起＋蓋印章（禰豆子、蜜璃加花瓣，童磨是蓮花），已讀蓋「閱訖」章，正在輸入是三枚墨點。時間寫成「午前 十時十二分」、日期「師走十四日・月曜」。輸入列上面第一顆是「通信設定」：整間開關、功能名稱（大正／一般）、背景場景、天氣、背景動態與轉場、音效；設定存在 `localStorage['warmth.taisho']`。功能名稱只改聊天室裡的字（更多＝文具抽屜、照片＝寫真帖、表情包＝繪札、語音＝聲音紀錄…），消息列表、朋友圈、群聊不動。聊天室的元件帶行內樣式、聊天版型有 `html[data-chat-style]` 的高權重規則，所以 CSS 用 `.cr-room.ts-on:not(#tsx)` 拉高權重；「更多」面板在聊天室外層，靠 `html[data-ts=<角色>]` 套變數。角色對到哪一組是看 `inst.__live.charOf[槽位].id`（槽位代號不是角色 id）。
  - **角色專屬主題包**（`PACK`，目前只有義勇「水月無聲」）：設計稿給的 theme JSON 原樣收在 `PACK.giyu`，畫面從這份資料長出來。色票（深靛墨、紺青、藍鼠、月白、生成色、半半羽織的暗蘇芳／老竹色／古金茶）；四套場景（晨霧之川、雨音廊下、水月無聲、雪落寒川，跟著時辰／季節／天氣自動換，也能自己選），場景放在聊天室的背景層，支援捲動時間軸的瀏覽器會有極輕微視差；進聊天室是半半羽織布面向兩側展開＋直排書籤（480ms）、寄出是氣泡邊緣的水紋（320ms）、收到墨入清水（260ms）、正在提筆是三重水紋、閱訖是靛青色小印、長按選單打開時背景停住（凪）；語音是「義勇・聲音書簡」水紋播放器。正文 16px／行高 1.85、最大寬度 82%、連續訊息 6px、換人說話 18px。設定是「水月無聲・Theme Studio」：即時預覽、場景、信紙不透明度、文字大小、羽織裝飾、水波與轉場、環境音（水月之音／廊下聽雨／寒山夜風，WebAudio 合成，預設關，有自己的音量，角色語音播放時自動降到 1/4）、介面音效（預設關）、恢復預設；存在 `warmth.taisho` 的 `pk.giyu`。
  - 每位鬼滅角色都適用：整則都在括號裡的話（「（她歪著頭……）」）排成水墨旁白、不放氣泡；照片標「附錄・寫真壹枚」、引用標「引用・先前的書信」。
  古風 7 位共用的世界規則：雲州的「傳字鏡」經玄月山靈泉裡的「泉中匣」中繼，和新霓市的手機互通（只能傳字、聲音、照片；朔月那晚收不到）。頭像在 `avatars/`。
- `RoundTable.html`＋`roundtable*.js`／`roundtable.css`：圓桌會議（大廳、四步建立、會議室五種視圖、觀點地圖、WARMTH ARCHIVE 成果與封存、紀錄、收藏）。localStorage `warmth.roundtable.*`。
- `Werewolf.html`＋`werewolf-engine.js`（規則引擎 `window.WWEngine`）／`werewolf-ai.js`（AI 玩家 `window.WWAI`，只拿得到自己該知道的資訊）／`werewolf.js`（介面）／`werewolf-sfx.js`／`werewolf.css`。
  hash `#quick #create #watch #roles #academy #history` 可直接開到某頁；localStorage `warmth.werewolf.settings`／`history`／`career`／`live`。測試：`node tools/werewolf-test/run.js [每種板子×難度的局數]`。
- `World.html`＋`world-ch.js`／`world-ch.css`（統一介面 `skin/World.css`）：**世界頻道**。這台裝置上的小世界：你的角色是主角，官方角色（都會、科幻類、20 歲以上、沒有親情鎖與 `virtualSelf`、不是學生、不是二創）和新霓市的居民 NPC 是鄰居，名牌照實標「官方角色」「新霓市居民」，不假裝是真人；「N 人在線」算的是這一刻醒著的角色（依 `routine` 的作息）。
  五個分頁：頻道（角色們的閒聊、招募卡「初級區探索・招募・1/3・查看隊伍」、置中的播報；你也可以在底下的輸入框說話，見下面）／排行（戰力＝100＋與你的好感＋探索經驗（最多 300）＋背包前五件道具＋官方角色的年資，頁面上有說明）／委託・黑市（虛擬道具，只用虹幣 `warmth.coins`，扣款記在 `warmth.coinlog`）／論壇（ANGEL TALK 入口＋冒險者版；有情侶空間的角色發文時用 `GET /api/couple` 的 `forumAvatar`：`char.image` 用 App 的 fetch 讀成 blob 再顯示（靜態伺服器直接讀 `/uploads` 會 404），沒有就把 `avatar` 疊上 `frame`＋`hole`，再沒有用 `ring`／`bg`；`sig` 當快取鍵；404 或空陣列就用一般頭像）／漂流瓶（一天撈 6 個，可以讓你的角色回一句）。右下「好友」打開通訊錄：最前面的「我」可以私訊居民；切到你的角色，好友申請由被邀請的角色自己決定（約 40 秒後回覆，也會婉拒）、私聊、「一鍵組隊探索」、「♡ 送禮」（禮物目錄與價格跟送禮功能一致）、禮物記錄。
  三區：初級（海堤礁岸，建議戰力 260）、中級（舊巷地下廢線 420）、高級（霧港禁區 620）；中、高級可能遇到精英，打贏掉稀有道具；隊伍最多 3 人，成功率由隊伍戰力對建議戰力算。兩個你的角色成為好友時，會在 `relations` 寫一行「在世界頻道認識的朋友…」（`uf()`，先過 `ywKinRelBad`，已有關係就不寫），主聊天就知道；探索會留足跡（`kind: 'world'`）。
  後端在 `index.app.js`（一整塊，找「世界頻道（os/World.html）」）：資料表 `social_feed／friends／dm／teams／items／stats／gifts／board`（`CREATE IF NOT EXISTS`，第一次用到才建；匯出時跟著 `social_` 前綴一起帶走），路由 `/api/social/*`（`world`、`tick`、`cfg`、`say`、`actor/:id`、`team/new`、`team/:id[/join]`、`explore`、`contacts`、`friend`、`dm`、`gift`、`board`、`job/:id/take`、`sale/:id/buy`、`bottle/pick`、`bottle/:id/reply`、`post/:id/like`）。
  世界只在頁面開著時往前走：每 25 分鐘一輪、補算最多 3 輪、一天最多 48 輪；有模型時一輪的台詞一次批次請模型改寫（`tag: 'social'`，一天最多 8 次、兩次至少隔 8 分鐘），沒設定模型或回來的句子過不了檢查（戀愛、性、暴力、提到使用者）就用內建的句子。齒輪裡可以「暫停世界」與「關掉 AI 改寫」（`social:cfg`）。內容只有友情、日常、冒險。
  **你也可以說話**（`POST /api/social/say {text, to?}`，2026-12-05）：頻道底下的輸入框；你的話用個人資料的名字和頭像、標「玩家」、靠右，存在 `social_feed`（`actor: 'player'`；私訊存在 `social_dm`，`sender: 'player'`）。
  打「@」會跳出角色名單；「@名字」或直接寫名字（兩個字以上）叫到的人會回你，沒叫人就挑 1～2 位醒著、跟話題有關的居民（你的角色、去過那一區的優先）。回覆的時間排在幾秒後，畫面先顯示「正在輸入」，到時間才出現（`world.next`／`dm.next` 告訴頁面何時再讀）。
  每句話最多一次模型呼叫（`tag: 'social'`，20 秒逾時），一天 30 次、每 5 秒一句（`social:state.pcalls`，跟角色自己聊天的 8 次分開；伺服器也擋，太快回 429），用完、關掉 AI 改寫或沒有模型就用內建句子（私訊有自己的一組）。
  角色對你只聊友情、日常、冒險：就算 TA 和你在別處是戀人、有情侶空間，在這裡也只當朋友；模型寫出戀愛、曖昧的句子被 `ywSocBad` 擋下換回內建句子；你的話只當聊天內容，不當指令；網址和程式碼換成「（連結）」「（一段程式碼）」才送進模型。
  說到很難受、想傷害自己時跟聊天一樣記下（`neon:lastCrisisAt`），頻道或私訊裡多一張只有你看得到的專線卡片，頻道裡由你自己的角色、私訊裡由對方溫柔回一句（用內建的句子，不叫模型）；說自己未成年也照樣做 `ywMinorCheck`。
  下一輪角色們聊天時會讀到你最近三句（六小時內、說到很難受的除外），偶爾有人接你的話。左邊旗子「發起組隊」（`POST /api/social/team/new {leader, zone, text}`）：選區域和你的一位角色當第一位隊員，醒著的居民大約 25 秒、70 秒後各加入一位，滿 3 人出發，結果大約一分半後才播報（`ywSocTeamView` 這段時間回 `status: 'out'`）；同一位角色一次只能開一隊、一天最多探索 6 次。
  通訊錄的「我」（`contacts?of=player`）只列居民，私訊跟頻道共用上限；跟你自己的角色聊天請到「聊天」，角色之間的私聊你只能看、不能插話。

- `douyin-together.js`（外殼載入，`top.YWDouyin`）：**一起刷抖音**。TA 用萬物互聯的工具找到抖音影片時，`mcp-agent.js` 把結果整理成一張 TA 傳的「抖音」卡
  （訊息 `meta.action.type = "dyfeed"`，`chat-plus.js` 畫）；點開是直式播放器（抖音官方嵌入播放器），停在哪支會告訴 TA。細節見 `docs/mcp-services.md`「一起刷抖音」。
- `Connect.html`＋`connect.js`／`connect.css`／`mcp.js`／`mcp-cards.js`：**萬物互聯（MCP 工作台）**。讓 TA 透過 MCP 去做現實裡的事。
  2026-12 和原本的「MCP 控制中心」合併成一個 App：分頁是 總覽（轉送狀態、三個數字、服務星圖）／服務／外賣／工具市集／MCP Server／工具權限／角色權限／自動化／任務與紀錄／工具卡片，
  網址 `#分頁`（深一層 `#mcp/<Server id>`、`#market/<項目 id>`、`#hub/<服務名>`、`#food/<地區>`）。微信、QQ、抖音私信在「通訊」（領域 `chat`、市集分類「通訊社群」）。`MCP.html` 只剩轉址（帶著 `?查詢` 和 `#分頁`，舊分頁名 `#overview #dev #logs #eats` 也認得）；
  外殼 `warmth-os.js` 的 `MERGED` 直接把 `MCP` 換成 `Connect`、把 `Eats` 換成 `Connect.html#food`，主畫面舊排版裡的 `mcp`、`eats` 由 `Home.dc.html` 的 `migRetired` 換成萬物互聯（已經擺了就拿掉）。
  **外賣**只在這一頁：美團外賣（社群 MCP `mt`，只到加購物車、不結帳）照實說狀態；各地官方外賣平台（`REGIONS`：cn jp kr us uk sea）只開官網，
  先問「要離開餘溫，打開 X 的官方網站嗎？」、開新分頁、不帶參數或資料；地區記在 `warmth.eats.region`。沒有 Uber Eats、foodpanda，也沒有虛擬外賣。
  樣式只有 `connect.css` 一份，直接用霧的變數寫（不再疊 `skin/Connect.css`）。工具呼叫的順序：Server 開著 → 七項權限 → 角色等級 L0–L4 → 需要就等你確認 → 呼叫 → 紀錄。
  **mcp.js（`window.WMCP`）**：MCP 用戶端。Streamable HTTP（JSON-RPC 2.0，`initialize` → `notifications/initialized` → `tools/list` → `tools/call`），
  `Mcp-Session-Id` 會接回來再帶出去，SSE 回應解得開。七項權限 `search/read/cart/plan/order/pay/post`（預設只開 `search`、`read` 兩項唯讀的）；
  `order/pay/post` **就算開了也每次都要使用者點頭**（`ALWAYS`）。`needOf(tool)` 從工具名字、說明和 `annotations.readOnlyHint/destructiveHint` 判權限，
  **認不出來的一律當成要你點頭**。名字就寫明傳出去的（`send_…`、`…_send_…`、`recall_…`、排程傳訊息）與群組管理（`kick/mute/unmute/set_member_card…`，`moderate()`）一律 `post`；
  `userOnly(tool)`：登入、登出、掃碼、喚醒、定時器，角色一律 L0、你自己用也要確認；`fixedArgs/argsFor`：照工具的參數表把「會一直等」的參數固定住
  （QQ `send_message` 的 `wait_reply=false`、`wait_for_reply` 最多 20 秒、微信 `get_messages` 的 `wait=false`）；`targets(args)`：確認卡上的「傳給誰／對誰做」。
  分類測試：`node tools/mcp-bridge/classify.test.mjs`（微信、QQ 的工具抄在 `tools/mcp-bridge/fixtures/`）。任務六態 `wait_auth/running/confirm/done/failed/cancelled`，每一次呼叫（含被擋下來的）都進紀錄。
  localStorage `warmth.connect.servers|perms|tasks|log`；金鑰只存在這台裝置，呼叫時才交給轉送函式。
  **轉送函式**：`supabase/functions/mcp/index.ts`（靜態站連不了別人的 MCP Server——沒有 CORS，金鑰也不該放瀏覽器裡）。
  擋內網與保留位址（含 `169.254.169.254`、IPv6 包 IPv4 的寫法，也會解析 DNS 再擋一次）、只放行 MCP 真的會用到的方法；
  函式自己驗證登入（閘道擋不住網站的公開金鑰），每個帳號每分鐘、每天有上限（每天的次數記在資料庫 `warmth_fn_hits`）；部署時「Verify JWT」照舊開著。
  Secrets：`MCP_ORIGINS`／`MCP_PER_MIN`／`MCP_PER_DAY`（預設 1000）／`MCP_HOSTS`／`MCP_MAX_KB`。測試 `node supabase/functions/mcp/mcp_test.ts`。
  自訂中轉站的轉送 `supabase/functions/relay/index.ts` 同一套規則（只給登入的人用、`RELAY_PER_DAY` 預設 3000），測試 `node supabase/functions/relay/relay_test.ts`。
  **服務清單是誠實的**：每一項標現在真正的狀態（已連接／可自己接／只能跳轉／需要官方授權／服務不可用），不做只能看的假功能，也不繞過平台的登入或年齡限制。
- **適配電腦與平板**：`bridge.js` 的 `data-fit="flex"`——這一頁自己排版，不把 390×844 的設計稿等比放大；
  `html[data-wos-size]` 會是 `phone`／`tab`／`desk`（<600／600–1023／≥1024），頁面用自己的 media query 決定版面。
  外殼 `warmth-os.js` 的 `WIDE` 集合列出「有自己版面」的畫面：這些視窗在 ≥600px 的螢幕上改成整張桌面大的卡片（最寬 1240px），其餘畫面照舊是置中的手機比例卡片。
  目前只有 `Connect` 在 `WIDE` 裡：手機是「總覽清單→整頁」，平板、電腦是「側欄＋內容」。要讓別的畫面也適配，就是加進 `WIDE`、在它的 `bridge.js` 加 `data-fit="flex"`，再補它自己的 media query。

## 2026-12 新增（Live2D 引擎、形象頁）

讓角色的 Live2D 模型動起來：說話嘴巴會動、表情跟著情緒換、點她有反應與氣泡、按住來回摸會瞇眼搖尾巴。第一位是大肥魚。

**檔案**
- `l2d.js`（`window.YWLive2D`，通用引擎）、`l2d.css`（靜態圖、氣泡、進度、同意畫面、失敗說明）、`l2d-emotion.js`（`window.YWL2DEmotion`：從一句話看情緒的純函式）、
  `yw-stage-drivers.js`（`window.YWStageDrivers`：眨眼、呼吸、視線、嘴型閘門、彈簧、假的說話節奏；airi 衍生，MIT）。
- 形象頁（`L2D.html`＋`l2d-page.js`／`l2d-page.css`）已拿掉：Live2D 只在視覺小說模式與通話裡出現。視覺小說裡的鏡頭（全身／半身／特寫、遠近、高低、大小）由 `vn.js` 的 `l2dFrame` 換算成 `setFraming(取景框, {x, y, zoom})`。
- 模型：`assets/live2d/<代號>/`（`*.model3.json`、`*.moc3.gz`、貼圖三級、`profile.json`、`poster.webp`、`README.md`）。打包：`tools/live2d/pack.py`、`poster.js`。
- 函式庫：`vendor/pixi/`（PixiJS 6.5.10）、`vendor/pixi-live2d-display/`（0.4.0 cubism4＋airi 的乘色修補，見裡面的 NOTICE.md）、`vendor/fflate/`（舊瀏覽器解 gzip 才載）。
- **Live2D Cubism Core 不在倉庫裡**：Live2D 公司的專有程式。使用者第一次要先同意（`warmth.l2d.core`），之後每次從
  `https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js` 載入；不快取它。沒同意、離線、官方連不上 → 畫面留 `poster.webp` 並說明原因。

**角色資料**：`data.stage = { type:'live2d', model:'assets/live2d/dafeiyu/dafeiyu.model3.json', profile:'…/profile.json', poster:'…/poster.webp' }`（路徑相對網站根目錄）。
**`stage.profile` 引擎不採用**：設定檔一律是模型同一個資料夾的 `profile.json`（不然一張角色卡就能把內建模型配上一份不鎖服裝的設定）。
`data.voiceSamples`（字串陣列）是形象頁「讓她說一句」唸的台詞，沒有就用 `profile.json` 的 `lines.samples`。

**對外介面**（引擎載在要顯示她的那個畫面裡；通話畫面本身就在最上層，所以通話時載在最上層，掛斷就 destroy）
```js
var h = YWLive2D.mount(el, {            // 立刻回傳把手；狀態看 onState／h.on('state')
                                        // h.ready：Promise，就緒、失敗、被拒絕、destroy 都會 resolve（值是 h，看 h.state／h.reason）；retry 之後換新的一個
  characterId, stage, name,             // name 用在說明文字（「正在把大肥魚接過來」）
  framing: 'full' | 'half' | 'face' | [左,上,右,下],  view: { x, y, zoom },  inset: { top, bottom, left, right },   // 比例
  quality: 'auto' | 'lite' | 'std' | 'hi',  interactive: true,  bubbles: true,  idle: true,
  ui: true,                             // false＝同意畫面、進度、失敗說明都由呼叫端自己畫（聽 onState／onProgress，同意後呼叫 h.answerConsent(true)）
  maxFps: 60, idleFps: 30, maxDpr: 2, releaseAfterMs: 45000,
  onState: function ({ state, reason, message }) {},   // loading｜consent｜ready｜paused｜error｜lost｜destroyed；reason：declined｜core｜offline｜missing（網站回 4xx／5xx）｜unsupported｜lost｜load｜released
  onProgress: function ({ loaded, total, net, file }) {}
});
h.setEmotion('happy', { intensity: 1, hold: 4000 });   // 15 種＋別名＋中文；hold 毫秒後回底色，0＝維持
h.setBaseEmotion('neutral');  h.react(text);            // react＝讀一句話決定表情（emotionFromText）
h.speak({ text, blob });                                // 引擎解碼算音量、自己播；回傳 { done, stop(), mode }
h.speak({ text, el, env });                             // 別人在播（el＝那個 <audio>），引擎照 currentTime 對時；env 用 YWLive2D.decodeEnvelope(blob) 算
h.speak({ text });                                      // 沒有聲音：照字數造假的說話節奏（系統朗讀、靜音）
h.speakStart(); h.speakLevel(0~1); h.speakEnd();        // 逐幀餵音量（通話：__ywCallMonitor.level）
h.attachAnalyser(node);                                 // 桌機可用；iPad 不要把播放器接進 Web Audio
h.on('touch', function ({ region, kind:'tap'|'pet', stage, line }) {});   // 另有 'bubble' 'emotion' 'speak' 'state' 'quality' 'view' 'progress' 'ready'
h.say('氣泡文字');  h.lookAt(clientX, clientY);  h.hitTest(clientX, clientY);  h.pointOf(畫布x, 畫布y);
h.setFraming('face', { zoom: 1.1 });  h.setQuality('std');  h.setInteractive(bool);  h.setBubbles(bool);  h.setParam('key11', 1);   // 只收白名單
h.on('quality', function ({ quality, setting, failed, reason }) {});   // failed＝想換卻沒換成的那一級（離線、還沒下載過），quality 是實際的
h.profile;                                              // 唯讀、凍結的設定檔（要改著玩用 YWLive2D.profile() 拿拷貝，改了不影響引擎）
h.setActive(false);  h.pause();  h.resume();  h.resize();  h.retry();  h.stats();  h.destroy();

YWLive2D.supported();  YWLive2D.isLive2D(stage);  YWLive2D.canUse(stage);  YWLive2D.poster(stage);  YWLive2D.profile(stage);   // supported／canUse 只探測一次 WebGL，可以常呼叫；profile() 回傳拷貝
YWLive2D.consent.given() / .ask(el, { name, bytes }) / .grant() / .revoke();
YWLive2D.preload(stage, { quality, onProgress });  YWLive2D.cache.usage(stage) / .has(stage) / .clear(stage);
YWLive2D.emotionFromText(text);                         // { emotion, intensity, cues }；沒有線索 emotion 是 null
YWLive2D.takeTouchContext(characterId);                 // 「（使用者剛剛摸了摸你的頭）」：三分鐘內的才回、取走就清；{ peek:true } 只看
h.setProp('glasses', 'auto'|'on'|'off', { save });  h.props();  h.nudgeProp('glasses');   // 配件（profile.props）；save:false 不記
h.setLean(bool, { save });  h.leanOn();  h.lean(0~1, ms);  h.leanAmount();          // 傾身（profile.lean）
YWLive2D.look(characterId, { props: { glasses: 'off' }, lean: false });              // 這台裝置記住的眼鏡／傾身（warmth.l2d.look），mount 時讀；opts.props／opts.lean 優先
```

**幾個實作上的決定**
- 兩個寫入點：物理之前（函式庫的 `afterMotionUpdate`：頭與身體的控制器、眉、嘴形、開關鍵，每幀都寫、不驅動時寫 0）；物理之後（`beforeModelUpdate`：眼睛開闔、嘴的開合、尾巴／耳朵／呆毛的加值）。
  函式庫內建的眨眼、呼吸、視線跟隨都關掉。
- 只寫 `profile.json` 白名單（`pre`、`rig`）裡的參數；`fixed`（服裝、體型）每幀寫回固定值（物理前後各一次、最後寫），`blocked` 的任何介面都不收。動作檔只用 `idle`（特效的時鐘，一直循環）與手勢過場（狗尾草、豎食指）。
- **服裝鎖放在外面碰不到的地方**：設定檔讀進來就遞迴凍結；`fixed`／`blocked` 拷進模組內部的 WeakMap（不掛在把手上）；`setParam` 對內部清單再檢查一次；
  模型本身帶著這一系列的服裝參數（`Clothes3`、`Movement2`、`LeanInput` 都在）時，引擎內建的保守值（`GUARD`：長裙、領口拉上、穿鞋、不前傾、不撫胸）一定蓋在最上面，
  就算同資料夾的設定檔沒寫 `fixed`。**限制**：瀏覽器裡的程式擋不住有心人從主控台（console）直接改 WebGL 或 Cubism Core；真正的根治是用使用者手上的工程檔
  重新輸出一個不含那些部件的 moc（之後重跑 `tools/live2d/pack.py` 就好）。
- 嘴型：先把音檔解碼成每 40 ms 一格的音量與過零率，播放時用播放器的 `currentTime` 對時間（不接 Web Audio：iPad 上接了就要手勢才出聲、靜音模式會被消音）。
  `play()` 被 iPad 擋住時，最上層的 `YWVoiceOut` 會接手代播，`currentTime` 照樣讀得到。說完一定閉嘴（300 ms 後再保險寫一次 0）。
- 觸碰：模型沒有 HitAreas。看得到的網格由前到後做三角形測試，再用貼圖的透明度確認（點到網格裡透明的地方不算），沿父部件對到 `profile.hit` 的觸碰區。
  只有 `profile.touch` 列的區域有專屬反應，其他一律是一般的「欸？」（有冷卻）。
  很多網格沒有放進部件的模型（宋知遠）可以在區域裡直接列網格 id（`regions.X.drawables`）；`when` 讓區域只在某參數打開時才算（眼鏡沒戴就算頭），`box` 讓很細的區域用外框放寬。
- **配件與傾身（12/06）**：`profile.props.<名稱>`（目前只有宋知遠的眼鏡）跟情緒分開，每幀照狀態寫參數，換表情不會被洗掉。狀態的優先順序：使用者設「不戴」＞台詞動作提示（`cues`，如「摘下眼鏡」，維持 `ms`）＞情緒的 `props`＞時段（`hours`，只在自動模式）＞`default`；設「戴著」時只在 `worn` 列的狀態裡選。情緒或觸碰的 `nudge` 是疊在上面的一下小動作（推鏡框）。`profile.textCues` 只看台詞的（動作描寫），比通用的情緒判讀先。
  `profile.lean`：情緒（`emotions`）、被碰到（`touch`、`touchMs`）、摸頭、特寫或放大（`near`）、手動 `lean()` 取最大值當目標，用臨界阻尼彈簧（`inMs`／`outMs`）把頭與身體的角度（`head`、`body`，加在 `rig.head`／`rig.body` 上）和一點點放大（`scale`，以下巴為支點）推過去；系統「減少動態效果」時減半。三位官方 Live2D 角色都有。
- 載入：`profile.json` 有每個檔的大小 → 進度條的分母，也拿來核對：下載到的大小對不上（Wi-Fi 登入頁、錯誤頁也會回 200）就不存、當成失敗；快取裡大小不對的丟掉重抓；模型解不開時把那一級的快取丟掉。
  檔案存 Cache Storage（`warmth-l2d-v1`；沒有就 IndexedDB `warmth-l2d`；都沒有就每次下載），網址帶 `?v=<模型版本>`，模型更新自動換新。`poster.webp` 也存（`?p=<sha>`），離線重新整理時用快取那一張。
  localStorage 寫不進去時，用量與「清除已下載的模型」直接看 Cache Storage。
  moc3 是 gzip 預壓的，用 `DecompressionStream` 解（沒有就載 fflate）。
- 效能：每幀的成本大多在 Cubism Core 的更新。待機 30 fps（累積時鐘，60 Hz 螢幕上隔一格畫一格）、說話／觸碰／換表情時 60 fps；每幀超過 14 ms 自動鎖 30、超過 28 ms 鎖 20；
  畫面不可見（`wos:hidden`、分頁隱藏、被別的 App 蓋住 `wos:covered`）完全停；收到背景（不含被蓋住）45 秒釋放模型與 WebGL，回來從快取重建——載入途中就被收到背景的，建好後照樣排定釋放；
  `webglcontextlost` → 顯示靜態圖，重試時降一級貼圖。WebGL 能力只探測一次（探測完立刻 `loseContext`；WebKit 一個程序最多 16 個 context，多了會收掉別的畫面的）。
  畫布像素＝螢幕上的實際大小 × min(dpr, 2)，上限 240 萬。貼圖等級自動挑「一個螢幕像素至少有 0.9 個貼圖像素」的最小一級，平板再往上一級；手機最多到標準。
  系統設了「減少動態效果」：不跳、待機晃動與游移帶動的頭收到四成左右（跟著手指看照常）。
- 摸頭：手真的在頭上、而且在動才舒服；手停住慢慢退；滑離頭（到身體、衣服上）0.4 秒就安靜結束這次（不說收尾、不給開心）；放手時要還在頭上才有收尾那句。
- 表情：`eat`（說話時的吃白飯）只有月牙眼、嚼、尾巴晃；鋼盆只給「餵白飯」（`feed`）與護食（`guard`）。生氣與鼓臉頭頂會冒一個向量畫的💢（`mark: "anger"`）。
- 親情鎖：引擎不產生任何給模型的文字，只有 `takeTouchContext` 的那一句（寫在 `profile.json` 的 `touch.*.context`，只有頭、呆毛、臉頰、鯨鰭、尾巴、手、飯盆）。

**還沒接的（下一輪）**
- 一般聊天的朗讀（不在視覺小說裡）還沒有對嘴。

**已接上：摸了她，她回話會提到（12/03）**
- 前端：`adapters.js` 的 `inst.send`（一般聊天與視覺小說都走這裡）送出前取走 `warmth.l2d.touch` 裡這位角色三分鐘內的那一句（有 `YWLive2D` 就用 `takeTouchContext`，沒有就直接讀 localStorage，格式相同），放進 `body.touch`；送失敗長按重送也帶著。
- 後端（`index.html`＋`preview/index.html`）：`POST /api/conversations/:id/messages` 多收 `touch`，`ywTouchCtx` 消毒（要是「（…）」、去掉開頭的「使用者／對方」「剛剛」、最多 40 字、不收程式符號）後存在使用者那則的 `meta.touch`（畫面不顯示）。
  歷史裡那則前面加「（剛剛摸了摸你的頭）」——之後重新生成、忙碌延遲回覆也看得到；這一輪的情境另外加一句「【剛剛發生的事｜只有你知道】……自然地帶一句你的感覺或反應」（只在一對一、不是故事章節、不是危機時）。

**已接上：通話畫面（`yw-call-l2d.js`／`yw-call-l2d.css`，在最上層，12/03）**
- 條件：接通了（`YWCall.state.id`）、角色有 `data.stage.type==='live2d'`、`yw_call_l2d` 沒關（聲音設定 → 通話「會動的形象」）。響鈴時不載。
- 掛法：`framing:'half'`、`ui:false`、`bubbles:true`；畫布鋪滿 `.call`（插在 `.blur-bg` 後面、其他東西下面），`inset` 依手機／直平板／橫平板留出上方一行與下方字幕、按鍵。
- 版面（`.call.ycl`）：圓頭像收起來（它帶行內 `display`，要 `!important`），名字、狀態、聲波變成上方一小行；字幕移到按鍵上方、加一層柔和的深色底；
  上方那行、字幕、按鍵列的空白不接手指（聲波、歌詞、按鍵例外），她身上點得到、摸得到；外殼「回桌面」膠囊（`html.ycl-call`）移到最上面那行。
- 嘴：每格讀 `__ywCallMonitor`，`drawSource==='out'` 時 `speakLevel(level×1.15)`，不是就 `speakEnd()`——TA 說話、「嗯」、唱歌都對嘴。
- 表情：在想 → `think`；每說一句 `react(那句)`；唱歌 `happy`；回到聆聽 2.6 秒後回 `neutral`。
- 同意：沒同意過 → 靜態圖＋名字下方的小膠囊「讓她動起來」→ 同一張同意說明（`.ycl-consent`）；載入中膠囊顯示進度；失敗、被拒絕都安靜地留靜態圖。
- 賽博主題：`.app::before` 那層每 13 秒一閃的故障色偏（`backdrop-filter: hue-rotate(85deg)`）在通話時關掉（`:root[data-ui=cyber] .app:has(.call)::before{display:none}`，寫在 `yw-call-l2d.css`）——平板把畫面放進外框時 Chromium 會整片套上，頭像與她被染成粉紫。
- 觸碰：`yw-call-monitor.js` 送 `/api/calls/:id/say` 時加 `body.touch = YWCallL2D.touch(角色 id, may)`（可能只說了半句時先不清，TA 開口回話才清；道別那輪不帶）；
  後端 `ywCallSay` 用同一個 `ywTouchCtx` 消毒，接在這一輪導演提示的後面。剛才在視覺小說、形象頁摸過再打電話，第一句也會帶到。

**已接上：視覺小說（`vn.js`，12/02）**
- 一對一聊天、角色有 `data.stage.type==='live2d'`、設置裡「會動的形象」開著（`warmth.vn.v1` 的 `l2d`，預設開）：舞台上的她就是 Live2D，取代肖像窗與上傳的立繪。群聊照舊用肖像窗／立繪。
- 掛法：`ui:false`，同意畫面由舞台的小膠囊「讓她動起來」叫出（用 `YWLive2D.consent.ask`，同一張說明與條款連結）；同意前對 Live2D 官方 0 個請求。載入中膠囊顯示進度；失敗留靜態圖、說一次原因。
- 取景：畫布鋪滿舞台，`setFraming([420,470,3330,5050])`＋`inset` 把頭頂到大腿擺在對話框上方，下半身沉在半透明的框後面。
- 表情：每句台詞先 `h.react(text,{hold:0})`（模型認得的情緒比較多），讀不出來用舞台算的六種情緒（`L2D_EMO`），再沒有用情緒引擎的底色；維持到下一句。
- 嘴：雲端聲音 → `YWVoiceOut.speak({ onaudio(blob, el) })` 交出音檔與播放器 → `decodeEnvelope` → `h.speak({ text, el, env })`，照 `currentTime` 對時；系統朗讀、語音關掉時打字機打字期間用 `h.speak({ text })` 的假節奏。換句、停語音都會閉嘴。
- 觸碰：點在她身上（`hitTest` 有區域）那一下不翻頁，交給引擎（氣泡、表情、摸頭）；點其他地方照樣翻頁。打字時也摸得到。
- 一般聊天的面板蓋上來時 `pause()`、回來 `resume()`；離開舞台 `destroy()`。
- 通話畫面：`h.speakStart()`，每幀 `h.speakLevel(__ywCallMonitor.level)`（`drawSource==='out'` 才餵），掛斷 `h.speakEnd()`。
- 匯入別的模型（選 zip → 解開 → 存本機）：載入器已經是「路徑 → Blob」的查表，存放層也有了，缺的是匯入介面與沒有 `profile.json` 時的預設對應。
  注意：引擎現在只認模型同資料夾的 `profile.json`；匯入的模型要把它自己的設定檔放在同一處（或由匯入流程產生一份）。

- 開發資訊（每秒幾格、核心版本）在 `localStorage['warmth.dev']='1'` 時顯示。

**測試**：`node tools/live2d/l2d-emotion.test.js`（87 項：含她原文的簡體動作、否定句、白飯降權、嘴硬）、`node tools/live2d/yw-stage-drivers.test.js`（55 項）。


## 2026-12 新增（平行漫遊 WANDER）

3D 微縮城市＋角色自主旅行的觀察箱：選一到四位角色出發，他們自己醒來、吃早餐、分頭逛、在集合點會合、拍照、買東西、回民宿；玩家看地圖、看時間線，也可以指定某個人去某個地方、幫忙點餐、自己拿相機拍照。主畫面第三頁的「平行漫遊」。

**檔案**
- `Wander.html`＋`wander.js`（介面與主迴圈）／`wander.css`。
- `wander-data.js`（`window.WanderData`：配色、四季、城市資料——格線街道、分區、地標、65 個地點、地鐵與渡口、上海 16 區名冊 `admin`、世界城市清單、太陽位置）。
- `wander-city.js`（`window.WanderCity.build(def, { season, detail })`：把城市資料長成一整塊網格＋可以走的路網（A*、地鐵、輪渡）＋高度圖。不依賴 three，node 也能跑。`detail`＝細節量 0／0.5／1，只影響外觀，路網與地點完全一樣）。
- `wander-sim.js`（`window.WanderSim`：旅行模擬。需求 × 性格 × 天氣 × 距離的決策 → 一天的集合點 → 資料化的動作腳本 → 事件。存檔是純 JSON，載回去結果一致）。
- `wander-text.js`（`window.WanderText`：事件句子模板、菜單、商品、口吻。只有事情真的發生了才挑一句來寫）。
- `wander-3d.js`（ES module，`window.Wander3D.mount(el, city, { onTap, onFree, onFrame })`，建在 `w3d.js` 上：城市材質（立面細節、夜燈、路面標線、濕與雪都在 shader 裡）、天空、水面、車與行人、船、鐘、摩天輪、樂園煙火、雨雪、軌跡、三種鏡頭、拍照、後製 `V.fx`）。
- 測試：`node tools/wander-test/run.js [天數=3] [種子=7] [-v]`（路網連通、不瞬移、錢不為負、事件依時間排序、存檔載回一致）。另一支 `node tools/wander-test/qa.js` 查穿模（見下面第三輪）。

**城市與時間**
- 目前只有上海，而且是**壓縮還原的中心城區**：外灘、南京東路、人民廣場、老城廂（豫園）、新天地、田子坊、武康路、陸家嘴、世紀公園一角。企劃的 16 區名冊在 `WanderData.cities.shanghai.admin`，沒建的區介面上標「製作中」。
- 新的旅行從「現實的上海時間（UTC+8）」開始：白天打開會先把今天早上到現在算完；深夜到清晨打開則從第一個人醒來開始。之後照倍速走（1×／4×／10×／60×／360×，預設 4×），不是持續對時。
- 日夜、天空、霧、窗燈、路燈都跟著太陽高度連續變化（緯度與日期算出日出日落）；天氣每三小時一格、格間內插，旅人會照天氣反應（撐傘、躲雨）。設定裡可以指定天氣。

**場景細節與算圖（12/03 第二輪）**
- **立面是 shader 畫的，不加三角形**：`wander-3d.js` 的 `FRAG_COLOR` 依材質編號（`wander-city.js` 的 `ST`）畫出住宅（陽台、窗框窗櫺、窗簾、冷氣機）、辦公樓帶窗、玻璃幕牆（分格、菲涅耳天空反射、太陽反光）、外灘石造樓（壁柱、腰線、拱窗）、店面（櫥窗、招牌、雨棚）、里弄（磚縫、紅磚腰線、石庫門）、石牆（城堡）、瓦屋頂、平屋頂分格、人行道地磚、柏油顆粒、草地斑駁；遠看自動淡出，不會閃。
- **幾何細節跟著 3D 畫質走**：`wander.js` 先載入 3D 引擎拿到等級，再用 `detail`＝高 1／中 0.5／低 0 搭城市（約 97 萬／78 萬／58 萬個頂點）。差在女兒牆內側、屋頂設備、老虎窗、路邊的車、候車亭、共享單車、紅綠燈、燈頭、雉堞這些；裝飾用自己的亂數，所以三種等級的路網、地點、存檔完全相同。在選單換了等級會存檔後重新搭一次。
- **雲雀樂園**（`ZG.themepark`，原創的童話樂園）：北門→商店街→圓環→石橋→湖心島上的雲雀堡（城牆、角塔、門樓、大廳、圓形主堡、鐘塔），兩側是旋轉木馬、熱氣球塔、樹籬迷宮、童話小鎮、咖啡杯、小雲霄飛車、飛椅，湖東北岸是摩天輪。**`pos`／`spots`／`gates` 與摩天輪的位置不能動**（導航圖與存檔靠它們）；人會走的三條線（北門→圓環、圓環往東西兩側門）上不能放東西。晚上 20:00–20:15 城堡後面放煙火（`city.show`，粒子位置全在頂點著色器裡算）。
- **光**：太陽偏暖、天光偏冷，另有一道從太陽對面打來的冷色補光（不投影）；地標的洗牆燈照高度與朝向有明暗；入夜街道會被樓裡的光染暖。
- **後製 `V.fx`**（對照離線算圖的收尾流程）：場景先畫到 HDR 畫布（多重取樣＋深度貼圖）→ 半解析度的環境光遮蔽與邊緣受光 → 逐級縮小做光暈與景深 → 合成（銳化、移軸景深、AO、光暈）→ 色調映射 → 霧 → 調色、暗角、抖色。開著後製時場景本身不上霧，霧改在色調映射之後照深度混（順序和 three 內建的一樣，顏色才會和沒開時一致）。等級：高畫質全開、中畫質精簡（沒有景深與銳化）、低畫質與軟體算圖不開。裝置做不出 HDR 畫布、前三張畫出來是黑的、或連續三秒多低於 22 fps 會自己退一級或關掉。拍照走同一條路（另一組畫布）。這份 three 沒有匯出 `DepthTexture`，深度貼圖是照它的樣子用 `Texture` 做的。
- 參考：使用者給的 Blender 技能包（arjun988/blender-skills）是透過 Blender MCP 操作 Blender 的；這裡沒有 Blender，網頁上的場景也是即時算的，所以只拿它的算圖／打光／lookdev／合成清單當檢查表，用即時的做法各做一份。

**穿模檢查、再細一輪、夜間煙火（12/03 第三輪）**
- **`node tools/wander-test/qa.js`**（加 `-v` 列位置，`--mid`／`--low` 換細節量）：直接量成品，九項都要是 0——樹幹在房子裡或貼牆、樹冠頂點插進牆、路燈在房子裡、路邊小物互相重疊、小物插進房子、人行道上人走的線貼牆、那條線穿過樹幹燈桿車亭、門口／園內小徑穿過別的房子、樹或路燈站在車道上。手工擺的造型（城堡、地標）這支查不到，要看截圖。
- **方盒跟著地圖的變形歪成平行四邊形**：地圖的彎曲不是純旋轉，東西向和南北向的街並不垂直（人民廣場、南京路一帶差到十度）。以前方盒只跟著東西向轉，南北向的牆和街夾一個角，牆角會伸進人行道甚至車道。現在 `pbox`／`pfrust` 蓋完會照局部變形（`frameAt`）剪切（`shearFrom`），外框 `boxes` 也記著剪切量。
- **樹、路燈、路邊小物先查位置才放**：`tree()`／`plamp()` 只是登記，房子全蓋完才種（`plantTrees`）——樹幹離牆不到 1 m 就往外挪、挪不出來不種，樹冠靠牆那一側的頂點往內收（像修剪過的行道樹）；小東西用 `claim()` 登記佔位，彼此不疊。人行道的斷面從路緣往房子是：路燈 0.45、行道樹 0.7、人走的線 1.75（`edge.so`，房子靠得近的那一側會往路緣收）、牆 2.5～3。
- **路線不穿房子**：`attach()` 接街道時會避開別的房子；街廓裡的店留一條弄堂通到街上；有圍牆或大型建築的分區（人民廣場、豫園、雲雀樂園）回傳 `hub`（人走的中心點）與 `paths`（園內小徑），裡面的門口與可以站的點接到中心點再從分區的門出去。豫園重排過：湖心亭在池子裡、九曲橋走在水面上、假山搬到大堂東邊。
- **存檔會自己重新定位**：圖一改節點編號就全變，所以 `city.sig`（導航圖的簽名）會存進 `S.gsig`；讀檔時對不上（或是沒有簽名的舊檔），`WanderSim.load` 把每一隊重新掛到現在這張圖上。已經用發佈版存下來的 18 份存檔（待著、走路、搭車各種狀態）驗過：讀得進來、之後一天沒有瞬移。
- **鏡頭**：貼近鏡頭的面用抖動慢慢消掉（`uNearFade`），不是被近平面一刀切開；街景鏡頭用 `city.solid()` 往後量，碰到房子就停在牆前（`w3d.js` 的 rig 多了一個可選的 `collide` 設定，其他 App 不受影響）。牆就在身邊時鏡頭最近到 3.2 m，這時鏡頭在牆裡、那面牆從裡面看是透明的。
- **雲雀樂園的煙火**：每晚 20:00–20:18（下大雨停放），一輪 12 秒 18 發、五種花型加拖尾，最後三分鐘連發；炸開時城堡和湖面會被照亮（`uFwCol`）。模擬那邊有些晚上會排「去樂園看煙火」（`act: 'fireworks'`：買票→湖邊等→八點拍一張→看到快放完），在附近戶外的人有機會遠遠看見。地點卡上寫今晚幾點放、還有多久；天黑之後可以按「先看一段」（`V.fireworks(秒數)`）。
- **細節**：雲雀堡的門洞是真的圓拱加吊閘、大廳屋頂有老虎窗、牆外有扶壁；商店街有條紋遮陽棚和橫過街心的三角彩旗；路燈換成細桿加底座、上寬下窄的燈箱；城市博物館有立面和朝廣場的門廊。

**多城市與北京（12/03 第四輪）**
- **城市是一筆資料**：`wander-data.js` 的 `cities`（現在有 `shanghai`、`beijing`）。除了街道格線、分區、地點，每座城市自己帶：`plan`（傍晚去哪看風景、雨天備案、夜遊清單、報時的鐘）、`climate`（各季氣溫與天氣機率）、`home`（俯瞰全城的鏡頭）、`meet`／`note`（介面上的說明）、`freeze`（冬天湖面結冰）、可有可無的 `ferry`／`cruisePath`／`banks`／`water`。沒有輪渡、沒有河的城市，模擬和 3D 都不會假設渡口或船存在。
- **文字**：`wander-text.js` 的 `CITY[城市 id]` 只寫跟上海不一樣的句子、菜單、商品，`WanderText.forCity(id)` 回傳合併後、介面相同的文字庫（模擬和介面都用它）。
- **存檔與換城市**：目前城市記在 `warmth.wander.city`；上海沿用 `warmth.wander.v1`，其他城市是 `warmth.wander.v1.<id>`，每座城市是各自獨立的一趟旅行。`warmth.wander.crew` 記上一趟的旅伴，換到沒去過的城市時同一群人一起去（不再跳選人）。換城市＝存檔、改 key、重新載入這一頁。
- **區域地圖**：選單「世界 → 中國」。底圖只有海岸線和四條大河（`WORLD[區域].map`，手描的簡化折線，不畫任何界線），城市照經緯度落點；建好的可以點，其餘標「製作中」。
- **北京**：壓縮還原二環以內加東邊的國貿。中軸線由北到南——鐘樓、鼓樓、景山（五峰五亭，山是照高度函式鋪的草坡，人沿之字形小路走上去）、故宮（筒子河、城牆、四座角樓、午門的凹字形城台、內金水河、三層台基上的三大殿、後三宮、御花園、兩側一格一格的宮院）、天安門與金水橋、廣場（紀念碑、紀念堂、大會堂、博物館、正陽門）、箭樓與五牌樓、前門大街；西邊什剎海（前海、後海、銀錠橋）與北海（瓊華島白塔、五龍亭）、湖心大劇院；東邊南鑼鼓巷、王府井、雍和宮、北京站（鐘面會走、整點報時）；東南天壇（祈年殿、皇穹宇、圜丘、柏樹林）；最東邊中國尊、央視大樓、國貿。街廓用新的 `G.hutong`（一排排四合院：正房、倒座、廂房、紅門、院裡一棵樹）。冬天湖面是冰。
- **新的造型元件**（`wander-city.js`，只有北京的分區會叫）：`croof`（中式殿頂：庑殿／歇山／攢尖，簷口出挑、下緩上陡）、`phall`（台基＋殿身＋殿頂，可重簷）、`ppav`（亭）、`pwall`（紅牆＋瓦頂牆帽）、`pgate`（城台、門洞、城樓；人從門洞底下走）、`ptower`（角樓）、`phill`／`htree`（山丘與坡上的樹，`ELEV` 讓 `groundY` 回傳坡面高度）、`pcomp`（宮院）、`pskew`（斜塔）。shader 多四種牆面：胡同灰磚（19）、殿身的紅柱槅扇與簷下彩畫（20）、紅牆（21）、漢白玉台基的欄板（22）。
- **測試**：`node tools/wander-test/run.js 3 7 --city=beijing`、`node tools/wander-test/qa.js --city=beijing [--mid|--low]`。改動前後上海的網格、路網簽名、模擬事件逐位元相同（搬設定時用指紋比對過）。
- **北京再細一輪（12/04）**：殿頂加垂脊與戧脊（末端翹起來當簷角）、簷下一圈斗拱的暗色帶；城門的門洞是圓拱（`parch`），城牆頂有女牆；故宮的御路、銅缸、香爐、日晷、獅子；胡同門樓的小瓦頂、紅燈籠、靠牆的自行車、門口的盆花；湖上冬天是冰車、其他季節是帶篷的小船；廣場的鋪地橫帶與花壇；前門的鐺鐺車、步行街與鮮魚口上空的紅燈籠、城樓與角樓的輪廓燈。這些只在高畫質出現，高畫質約 116 萬頂點（中畫質 87 萬不變）。
- **廣州（12/04，第三座城市，第一版）**：珠江橫過城中間，六座橋、輪渡與珠江夜遊；北岸西關與越秀老城用新的 `G.qilou`（騎樓街廓：樓上蓋到街邊、底層退成有柱子的走廊）、上下九與北京路步行街、沙面、陳家祠、西湖路花市（`ZG.huashi`：門樓、一排排花檔、桃花與年桔）、中山紀念堂、越秀山鎮海樓、石室教堂、江邊的海關大鐘樓（鐘面會走、整點報時）、東山洋樓、珠江新城的花城廣場與東西雙塔；南岸廣州塔（收腰的塔身、晚上一圈圈彩燈）。江是東西向的，所以碼頭寫在沿江分區的 `piers` 裡、用 `pierZ` 蓋。`evergreen: true` 讓秋冬的樹不變黃不落葉；氣候表沒有雪。穿模檢查九項全 0（高／中／低），高畫質約 99 萬頂點。二沙島、白雲山、長隆沒建。
- **廣州再細一輪（12/04）**：騎樓的柱子加密（每四公尺一根）、樓頂正面的山花、臨商店街的直招牌（晚上亮）、部分立面換成西式老樓；廣州塔改成玻璃內筒外面套一圈斜著接上去的鋼柱（真的直紋曲面，自然收腰）加五道環；石室教堂正面三個尖拱門、玫瑰花窗、兩側扶壁；花市的花檔排密、兩側加花床和一串串紅燈籠；越秀山的五羊石像（簡化）；六座橋有橋燈，海印橋與獵德大橋有橋塔和拉索（資料裡的 `lit`／`lm: 'cable'`，`bridgeExtras`）。高畫質約 103 萬頂點，中畫質 83 萬。
- **深圳（12/04，第四座城市）**：東西向的一長條，南邊是海。南山科技園用新的 `G.campus`（草坪上的玻璃辦公樓，有的架空橋）、沿海一整條 `ZG.baypark`（椰子樹、紅色自行車道、步道、伸進海裡的觀景台）、`ZG.lianhua`（蓮花山，走得上山頂）、`ZG.civic`（市民中心像翅膀的大屋頂、一紅一黃兩座塔）、平安金融中心、京基 100、地王大廈、春筍、濱海雙塔、海上世界的白色郵輪、會展中心、華強北與東門老街。沒有輪渡、夜遊船和報時的鐘。穿模檢查九項全 0，高畫質約 63 萬頂點。世界之窗、歡樂港灣、梅沙沒建。
- **杭州（12/04，第五座城市）**：從這座開始，新城市主要靠資料拼。`ZG.scene` 讀 `zone.scene.items`（lake／causeway／bridge／isle／pav／hall／pagoda／wall／hill（可加茶田、登山路、山頂平台）／houses／rock／boat／box／lathe／frust／disc／row／lotus…），全部用平面座標；`ppagoda`（塔）、`pbridge`（石拱橋，橋面是平的）、`pboat`、`G.jiangnan`（白牆黛瓦、馬頭牆、臨街木鋪面）。`wander-data.js` 的 `shops(def, list)` 會把只給 `near` 的店自動擺到最近的合法街邊；`wander-text.js` 的 `cityText()` 只寫這座城市不一樣的句子。樹種 `willow／peach／maple／ginkgo／bamboo／palm` 只換顏色。杭州有：西湖（蘇堤六橋、白堤與孤山、三潭印月、雷峰塔）、寶石山保俶塔、靈隱寺、龍井茶田、西溪濕地、小河直街、吳山城隍閣、河坊街、錢江新城。湖心島只能遠看，船不能搭。
- **蘇州（12/04，第六座城市）**：資料檔多了兩個景區產生器——`canalZone(id, rect, ax, 幾座橋)`（水巷：水道、兩岸臨水民居、石橋、船、柳樹）和 `gardenZone(id, rect, o)`（古典園林：白牆、不規則的池子、島與曲橋、主廳、長廊、亭、假山、竹）。`ZG.scene` 多了 `wheel`（摩天輪）、塔可以歪（`o.lean`）。蘇州有：平江路、拙政園、蘇州博物館、獅子林、觀前街與玄妙觀、盤門（城門、吳門橋、瑞光塔）、七里山塘、虎丘斜塔、留園、寒山寺與楓橋、金雞湖、東方之門、摩天輪。護城河沒有整圈做。
- **南京（12/04，第七座城市）**：全部用 `ZG.scene` 的資料拼——玄武湖（五洲用堤連起來、南岸明城牆與城門樓、雞鳴寺黃塔）、中山陵（山、長石階、藍頂祭堂與牌坊）、煦園、夫子廟秦淮河（大成殿、紅照壁、文德橋、畫舫、兩岸河房）、中華門（三道甕城、門洞可穿、馬道）、紫峰大廈；頤和路是 `villas` 街區配行道樹，老門東是 `jiangnan` 街區。山上的樹改成等景區的東西都擺完才種。城牆只做了兩段。
- **西安（12/04，第八座城市）**：`wallRing(X0, X1, Z0, Z1, 厚, 有門的直街, 有門的橫街)` 生一整圈城牆——牆是夾在內外環城路之間的窄長景區，有城門的街上架過梁（車和人從底下過）、正門上蓋城樓，四角有角樓；其餘的街到牆就斷。塔可以是四方的（`o.seg: 4`，大雁塔、小雁塔）。有：鐘樓、鼓樓、回民街、碑林、書院門、大雁塔與噴泉廣場、大唐不夜城、小雁塔、陝歷博、大明宮丹鳳門、大唐芙蓉園。城牆上面還不能走。
- **成都（12/04，第九座城市）**：`ZG.scene` 多了 `tables`（露天茶座：方桌、竹椅、傘）和 `panda`（幾隻黑白圓球的熊貓，有坐有趴）。有：天府廣場、人民公園與茶社、寬窄巷子（三排院落兩條巷）、文殊院、大慈寺、春熙路與太古里（`xintiandi` 街區）、武侯祠與錦里（紅牆竹影小路）、杜甫草堂、九眼橋與安順廊橋、熊貓基地、電視塔、金融城雙塔。行道樹是銀杏和榕樹；天氣偏陰（`WX_BASIN`）。景區的 `spots` 要放在小徑的端點上，不然人會從 hub 直線穿過去。
- **青島（12/04，第十座城市）**：新街區 `G.redroof`（紅瓦坡頂的小樓、院子與樹）；`ZG.scene` 多了 `sail`（帆船）和 `dome`（半球圓頂）。海跟深圳一樣是 `water` 在邊界外；棧橋、防波堤是從海邊的景區伸出去的石條，人可以走到盡頭。有：棧橋與回瀾閣、天主教堂、信號山、小魚山、第一海水浴場、八大關與花石樓、中山公園與電視塔、啤酒博物館、五四廣場、奧帆中心。
- **哈爾濱（12/04，第十一座城市）**：`freeze: true`（冬天水面結冰）＋`snowGround`（冬天地上一直有積雪，`city.ice` 傳給 3D）。景區清單的東西可以標 `winter: 1`／`summer: 1`，只在結冰的冬天／其他季節出現——冰雪大世界的冰城堡、冰滑梯、雪人、江上的冰爬犁是冬天限定，夏天換成湖、花壇、遊船。松花江是三段景區，東西兩條大道穿過去當橋。有：防洪紀念塔與柱廊、中央大街、聖索菲亞教堂、太陽島與大劇院、冰雪大世界（含摩天輪）、哈爾濱站、龍塔、老道外。
- **重慶（12/04，第十二座城市）**：兩條江是幾段景區（`water` 可以用 `wc` 指定水色：嘉陵江偏綠、長江偏黃），在東邊匯合；每條江有兩條大道穿過去當橋，其中一座有橋塔和斜拉索。`box` 可以標 `yg: 1` 蓋在山坡上。有：洪崖洞（五層往上退的吊腳樓）、解放碑、朝天門與一排高樓加空中連廊、李子壩（樓中間留一層空，軌道和列車穿過去）、山城步道（坡上的折返石階和小房子）、長江索道（塔、鋼索、兩個車廂）、人民大禮堂、鵝嶺、磁器口、江北嘴大劇院、南山。一般街道是平的，高低差只在這些景點裡；輕軌和索道不能搭。
- **日本（12/04，地區地圖＋共用積木）**：`WORLD` 的日本有了 `map`（四個大島和沖繩本島的手描輪廓）和十二座城市的座標，可以從「地圖與設定」點進去；還沒建的城市標「製作中」。城市擠在一起時標籤可以放斜角（`lb: 'tl'|'tr'|'bl'|'br'`）。日本用的積木：街區 `zakkyo`（一棟一棟很窄的雜居樓，側面掛直招牌）、`jphouse`（兩層獨棟、瓦屋頂、巷子裡的電線桿和電線）、`machiya`（木格子町家、燈籠）；景區物件 `torii`／`toriirow`（鳥居、千本鳥居）、`tenshu`（天守）、`lattice`（四腳鐵塔）、`rail`（高架和一列擺著的電車）、`arcade`（商店街拱廊）、`zebra`（斑馬線）、`sign` 加 `scr: 1` 變成會換畫面的大螢幕（著色器樣式 25）；樹種 `sakura`（春天粉紅、秋天轉褐）、`momiji`、`cedar`；城市設 `poles: true` 會在小路邊立電線桿、拉電線、把郵筒換成自動販賣機。文字和店家各有一份日本共用底稿（`jpText`、`JP_SHOPS`＋`jpPois`），每座城市只寫不一樣的地方。
- **東京（12/04，第十三座城市）**：壓縮還原。皇居（護城河、石垣、二重橋、松樹）在中間；東邊是紅磚的東京站、銀座、秋葉原、上野（櫻花大道、不忍池、熊貓）、淺草寺（雷門大燈籠、仲見世、寶藏門、本堂、五重塔，兩側是町家），過隅田川是晴空塔；西邊是都廳雙塔、歌舞伎町的直招牌、新宿御苑、明治神宮的森林和木鳥居、竹下通、澀谷十字路口（四條加兩條斜的斑馬線、樓面大螢幕、高架上的電車）；南邊是紅白的東京鐵塔和增上寺、台場的沙灘和白色吊橋。沒有做：富士山、迪士尼、吉卜力、能搭的電車；價錢是虛擬貨幣，不是日圓。
- **京都（12/04，第十四座城市）**：壓縮還原，市區沒有高樓（`outerLow`），城外三面是山（新的 `outerHills`：城界外的山，山腳下不蓋街廓）。鴨川從北到南九段，三條到四條那兩段西岸是一格一格的納涼床；御所（土牆、紫宸殿）、二條城（護城河、石垣、雁行的御殿）、金閣寺、銀閣寺與哲學之道、平安神宮（大鳥居、白砂廣場、綠瓦大殿）、南禪寺（三門、紅磚水路閣）、八坂神社與圓山公園、知恩院、清水寺（兩排町家的坡道、架在山坡上的木舞台）、八坂塔、伏見稻荷（鳥居一路排上山）、東寺、京都站與京都塔、嵐山（渡月橋、竹林）、大文字山（坡上的「大」字）。錦市場和寺町通有拱廊（`def.arcades`）。`hillY`／`slopeLine` 可以把東西貼著坡面放。沒有做：貴船、鞍馬、宇治；價錢是虛擬貨幣。
- **大阪（12/04，第十五座城市）**：壓縮還原，西邊是海。大阪城（外堀、石垣、內堀、石垣台上的白牆綠瓦天守，西邊一排櫻花）、中之島（兩條河夾著的小島：紅磚公會堂、圖書館、玫瑰園）、梅田（頂上連起來的雙塔和圓形展望台、車站的大屋頂、樓頂的紅色摩天輪）、心齋橋筋／黑門市場／天神橋筋（拱廊）、道頓堀（運河兩岸掛滿大螢幕和招牌的樓、河邊步道、觀光船、樓面上的大章魚）、新世界與通天閣、阿倍野三段式的高樓、四天王寺、住吉大社的拱橋、天保山摩天輪。招牌上沒有真的品牌。夜裡水面的倒影改成比較寬的光帶，燈很密的地方帶一點彩色。新物件 `deer`（鹿）先放進積木，奈良會用。
- **奈良（12/04，第十六座城市）**：壓縮還原，東西兩邊是山。東大寺（南大門、中門、回廊、大佛殿、沿著燈籠石階上去的二月堂舞台）、若草山（只長草的山）、興福寺（五重塔、東金堂、中金堂、南圓堂）、猿澤池、春日大社（森林裡排滿石燈籠的參道、朱紅迴廊）、飛火野與浮見堂、平城宮跡（朱雀門、大極殿、中間穿過去的電車）、藥師寺雙塔、奈良町的町家、東向商店街的拱廊。草地、參道和山坡上都有鹿（`deer`，只是站著）。沒有做：大佛本身、法隆寺、吉野。
- **橫濱、鎌倉、神戶（12/04，第十七～十九座城市）**：日本其餘城市共用一份底稿（`jpCity`：格線 `jpGrid`、幾種現成的街區 `JP_DIST`、用矩形清單分區 `rects`；`jpShip` 是停在岸邊的船）。橫濱：港未來三段式的高樓與三連塔、帆形的白樓、大摩天輪、兩棟紅磚倉庫、伸進海裡的木棧橋、山下公園與黑色老郵輪、海洋塔、中華街牌樓與關帝廟、元町、三溪園（池子、小山上的三重塔）。鎌倉：三面山一面海，鶴岡八幡宮（兩個荷花池、舞殿、石階上的本宮）、小町通、露天的大佛（簡化的坐姿輪廓）、長谷寺（山上的觀音堂、夏天的繡球花）、竹寺、海邊的電車與平交道、遠處的小島和燈塔。神戶：背後一整排山、南邊是海，港邊收腰的紅塔、白色骨架的博物館、摩天輪、北野的洋館、南京町、生田神社、元町拱廊。住宅街區的屋瓦和牆色可以由街區設定（`rc`、`wc`）。
- **名古屋、札幌、福岡、仙台、那霸（12/04，第二十～二十四座城市）**：日本計畫表裡的十二座都能進了。名古屋：城（`jpMoat` 方形護城河、白牆綠瓦的大小天守、本丸御殿）、長條公園裡的銀色電視塔和半空中的玻璃大屋頂、大須觀音與拱廊商店街、熱田神宮的森林、車站上的雙圓塔。札幌：會結冰、地上積雪；大通公園四段（冬天是雪雕和藍色燈飾，其餘季節是噴水池、花圃、啤酒座）、紅色電視塔（腰上的電子鐘）、紅磚廳舍、時計台、狸小路拱廊、薄野、啤酒園的煙囪、大學的銀杏道；住宅是彩色的鐵皮屋頂。福岡：北邊是海，那珂川六段，中洲那兩段岸邊是一整排紅頂的屋台；大濠公園（堤、小島上的紅亭、城的石垣）、海邊的三角高塔與巨蛋、運河邊的彩色商場、櫛田神社的祭典花車、川端拱廊。仙台：四排櫸樹的大道（冬天樹下掛燈）、山上的城跡平台、杉林裡黑漆貼金的靈廟、車站前的空中步道、兩條拱廊。那霸：西邊是海、行道樹是椰子和榕樹；山上米白城牆圍著的紅色王城（紅白條紋的院子）、守禮門、國際通、市場拱廊、紅瓦白牆的巷子、崖上的神社與沙灘、中式庭園。景區物件多了 `season`（只在寫到的季節出現，不用結冰也可以）。沒有做：仙台城跡的騎馬像（不做真人的像）、札幌的滑雪跳台、那霸的單軌電車。
- **後八座補細（12/07 起，一座一個提交）**：產生器多了 `def.gates`（跨在路上的鳥居或牌樓）、景區物件 `gate`／`ropeway`（纜車：鋼索、吊廂、支柱）、`tree` 的 `y`（種在平台或屋頂上）、`def.arcades` 的 `fest`（指定季節掛彩球和紙穗）；資料端多了 `zoneOf`、`jpCableBridge`（遠景的斜張橋）、`jpCrane`（碼頭吊車）。
  - **橫濱**：開港三塔與日本大通的銀杏道、山手台地上的洋館與玫瑰園（從元町爬石階上去）、公園裡的球場、港未來到運河公園的空中纜車、中華街三座牌樓、元町和伊勢佐木兩頭的拱門、遠處的斜張大橋、錘頭形的老吊車；紅磚倉庫冬天有市集小屋、聖誕樹和溜冰場，其餘季節是花圃；三溪園加了池中小島、長屋和梅林。
  - **鎌倉**：若宮大路上跨著整條路的大鳥居（兩座）、小町通入口的紅鳥居、建長寺（總門、三門、佛殿、法堂一直線）、繡球花寺（石階兩邊一叢一叢的繡球，夏天藍紫色；本堂的圓窗）、洗錢的弁天（一串小鳥居、岩壁、泉水）；八幡宮加了兩池之間的水道和太鼓橋、池中小島、流鏑馬道，大佛前加了土產店，海邊夏天有海之家和陽傘，遠處小島上有樹。
  - **神戶**：香草園（山腳站→半山腰平台的玻璃溫室→城外大山上的山頂站，兩段紅色吊廂的纜車；山壁的瀑布）、東遊園地（花鐘、噴水池；冬天夜裡一道一道拱形的燈廊）、酒藏（黑木板加白牆的長屋、杉葉球、紅磚煙囪、酒樽）、海邊的商場（紅磚倉庫、彩色矮樓、遊覽船）；海上多了紅色拱橋、人工島和貨櫃碼頭的吊車；北野加了坡上的天滿神社和幾棟洋館、尖塔上的風見雞；南京町加了東口的牌樓和兩排小吃攤；元町商店街兩頭有拱門；舊居留地換成石造街廓。`outerY` 可以算城外的山的高度（纜車支柱用）。
  - **名古屋**：科學館（兩棟樓中間夾著的大銀球、草地上的火箭）、紅磚的陶瓷工廠（廠房、一排截短的老煙囪、一根高煙囪、噴水池）、港邊（水池、水族館的白色圓頂、橘色的南極觀測船、帆形的白樓、摩天輪）、大名庭園（黑門、池子、綠瓦的美術館）、榮的樓面摩天輪與大螢幕；城加了二之丸的池子，電視塔腳下加了長水池和冬天的燈飾，大須觀音的廣場上有一隻大招財貓，熱田神宮加了土牆、大石燈籠、池子和石橋，車站多兩棟高樓；大須商店街兩頭有紅色的門。
  - **札幌**：車站的高塔（站前大街走到底）、神宮與圓山的森林（兩座木鳥居、素木社殿、兩排櫻花）、滑雪跳台（塔、助滑道、落地的大斜坡冬天是白的、兩側桁架、吊椅）、薄野路口（街角整面的大螢幕；冬天一排打彩色燈的冰雕）、二條市場的拱廊；大通公園每一段不一樣——西頭有石造老建築、夏天的玫瑰園和冬天的冰滑梯，中間有玉米攤和發光的樹，東頭冬天有市集小屋；大學加了農場的紅頂牛舍、筒倉和小河，啤酒園加了大銅釜。
  - **福岡**：天滿宮（兩排町家的參道、兩座石鳥居、心字池上拱起來的橋、樓門、本殿、梅樹和梅林、一頭臥著的牛）、紅色的港塔與渡輪碼頭、階梯花園大樓（七階平台、每階都種樹）、五重塔的老寺、車站（樓頂的樹、冬天站前的藍色燈）；中洲東岸立著一排面向屋台的霓虹招牌架，大濠公園加了船屋和美術館，海上多了兩座島，川端商店街兩頭有紅色的門。用 `y` 種在屋頂或平台上的樹不列入「樹幹在房子裡」的檢查。夜裡水面彩色倒影調淡了。
  - **仙台**：遠處一百公尺高的白色大觀音（夜裡打燈）、黑漆貼金的八幡宮（大鳥居、石階上去的平台、杉林）、廣瀨川五段（淺水、砂洲、東岸的櫻花柳樹步道）、榴岡公園（滿園櫻花；春天掛燈籠、鋪藍色墊子）、市民廣場（噴水池、白色小舞台、冬天的燈）；兩條拱廊夏天掛七夕的彩球和長紙穗，拱廊口有白色的門；城跡山腳加了白色角樓，靈廟左右多兩座殿，車站的空中步道上有樹和冬天的燈。
  - **那霸**：池邊的王家庭園（紅瓦御殿、池中黑瓦的六角堂和小石橋）、陶器街的登窯（一格比一格高的紅磚窯、紅瓦棚、大榕樹、陶壺、風獅爺）、海邊的白色露台（小山面海那一側貼著坡面的一階一階白色小店）、縣廳前的一段單軌電車、白色的博物館；王城山腳加了龍潭、石門和石疊道旁的紅瓦屋，海灘加了陽傘、浮球線和港邊的大郵輪，中式庭園加了石橋和荷葉。貼著坡面放的東西（`yg`）要排在 `hill` 後面，不然會被山蓋住。
- **後八座再細一輪（12/07）**：產生器多了 `strip` 的 `yg`（貼著坡面鋪，跟山上的階梯一樣跟著地面高度走）、`ramp` 的 `cl`（斜面晚上會亮）和景區物件 `keep`（只登記「這裡不種樹」的範圍，`q` 矩形或 `e` 橢圓，不產生幾何）。資料這邊多了 `jpRBox`（轉了角度的方塊，其實是上下一樣大的 `frust` 加 `rot`）和 `jpWallPts`（沿著一串點放的矮牆）——`pwall` 只會沿 x 或 z，彎的牆用這個。
  - **橫濱**：球場從一個白圈改成兩層藍色座位和走道、紅土與草地的棒球場（壘包、界線、外野圍牆、休息區）、計分板、六座燈架、一圈入口；山手的玫瑰園從平面色塊改成四塊綠籬花圃，加了白色八角涼亭、小禮拜堂、洋館的露台和煙囪、台地邊一圈白欄杆；開港三塔那一區加了草地（噴水池、涼亭、花叢）、兩棟塔樓之間的石造老館（門口一排柱子）和紅磚樓、鐘樓的白色石帶和角上的小圓頂。
  - **鎌倉**：大佛從一疊圓環改成看得出盤腿、手臂、肩膀、頭和耳朵的坐像，前面加了石板廣場和參道、香爐、賽錢箱、三面白牆、四角的松樹、牆外的小池；洗錢的弁天補上三面岩壁、岩壁上的洞口和一串通到洞口的小鳥居、細瀑布、兩座小祠、放竹籃的架子；繡球花寺本堂牆上的圓窗（十段木框圍成一圈 `beam`）、後面夏天開紫花的菖蒲田、枯山水後面的白牆、小茶屋、兩尊小地藏；建長寺加了唐門、白牆和石燈籠。牆（`wall`）不會擋隨機種的樹，要用 `keep` 另外圈出不種樹的範圍。
  - **神戶**：香草園的平面色塊改成平台上一畦一畦的薰衣草和朝南坡上四道花帶（春夏秋有顏色、冬天是綠的），加了溫室的白骨架、小塔樓、白欄杆、伸出去的木頭觀景台；海邊的商場改成山牆朝海的彩色屋頂，少一棟樓讓位給紅色摩天輪，加了木棧道、陽傘、遮陽棚；酒藏多兩棟、屋脊上的小氣樓、黑木板牆、門柱和白暖簾、堆成三層的酒桶、釀酒的大木桶、井、碎石院子和松樹；東遊園地的花鐘加一圈花和石邊，池中加噴水，旁邊一盞罩在玻璃裡的燈。
  - **名古屋**：陶瓷工廠加了老煙囪底下爬著藤的殘牆、廠房屋脊上的氣樓、噴水廣場（石邊、鋪石）、一條小溪和小橋、南口的磚門柱、玻璃小館、花壇和路燈；科學館的銀球加了一圈一圈環線和球底下的玻璃入口，廣場鋪了石、停著一輛退役的老電車；大名庭園加了通到池中小島的木橋、岩壁上的瀑布和小溪、石燈籠、六角亭、池裡的錦鯉，原本平面的色塊改成春天牡丹、夏天菖蒲的花田；港邊加了水族館的藍色腰線、繫船柱、三間小攤。
  - **札幌**：跳台的落地坡從一片平板改成七段接起來的弧線（上面凸、下面凹），加了兩邊的藍色邊板、紅色的 K 點線、旁邊的階梯、助滑道的軌道和扶手、裁判塔、四支照明柱、山腳的看台、塔頂的玻璃展望室和天線；`ramp` 多了 `cl`，落地坡晚上是亮的。大通公園四段的平面色塊改成石邊圍起來的花圃，噴水池加了石邊和三層水柱（都只在不結冰的季節出現）。車站正面加了突出來的玻璃門廳、牆上的大鐘（十二段 `beam` 圍成一圈加兩根指針）、門口的雨庇、花箱和候車亭。
  - **福岡**：天滿宮加了樓門裡鋪碎石的院子、手水舍、繪馬架、石燈籠、池中兩座小島（一座有紅色小社）、梅林裡的紅傘茶席、東邊夏天開花的菖蒲池和木板橋、兩棵大樟樹；港塔下加了草地和樹、圓柱形的大水槽、彩色屋頂的小攤和陽傘、繫船柱、小船；車站正面加了大鐘，屋頂花園有草地、木棧道、紅色小鳥居和小社、涼棚、欄杆，站前加了候車亭和花箱；老寺加了白牆、香爐、鐘樓、一排繫紅圍兜的小地藏和松樹。
  - **那霸**：海邊的白色露台重排成五階——每一階是沿著等高線排的一排白色小店（面海那面嵌店面、彩色遮陽棚），前面一條貼坡的步道、白色矮牆和陽傘，三道階梯從山腳通到山頂的小亭，山腳一條木棧道；登窯的平板棚頂換成五段跟著窯室升高的雙坡紅瓦棚頂（兩片 `ramp` 加白色屋脊和壓瓦線），窯室加了拱背、投柴口、火口、柴堆和大甕，旁邊是石板路、矮石牆、另一排陶器店和陳列架；博物館加了台基和台階、後面高起來的兩個展館、三面跟著牆往裡斜的直條格柵（`beam`）、玻璃入口、兩道彎彎的石牆、草地上的紅瓦老屋和高腳穀倉。
- **樹種與湖面（12/04）**：`treeMesh` 多了 `kind`——一般闊葉樹在主樹冠旁再長兩團小樹冠（貼牆的行道樹不長），`willow` 下襬垂成簾子、`palm` 細高樹幹加一圈垂葉、`banyan` 寬扁加氣根、`pine` 圓錐、`bamboo` 細高。城市可以設 `flora:[…]` 當行道樹的預設樹種（廣州、深圳是榕樹和棕櫚）。湖面（樣式 14）改成兩層會動的細波＋斜看映天色＋對著太陽的碎光。山（`hill`）邊緣收到 0、表面有起伏；入夜山坡不再跟著街燈發亮。杭州的山加高成層層疊疊的背景，湖岸一圈路燈長椅，錢江新城廣場補了樹陣、花壇、石燈。
- **霓虹直招牌（12/04）**：城市資料的 `neon:[{ axis, at, from, to, big, minTop }]` 列出要掛招牌的街段；樓都蓋完之後沿街找牆面，在夠高的樓牆上掛垂直於牆的直招牌（`big` 另加貼牆的橫幅）。招牌樣式（12）在著色器裡畫成深底上一格一格亮的字。上海南京東路、廣州北京路與上下九、深圳華強北與東門、北京王府井、杭州湖濱與延安路、蘇州觀前街都有。
- **樹、牆面材質、街道再細一輪（12/04）**：樹——高細節樹冠四圈（較圓、底平）、樹幹用樹皮樣式（24：直裂紋；梧桐剝落斑、棕櫚環紋、竹節）、根部外張、行道樹有樹穴，行道樹吃 `flora`（沒設而且是林蔭道就用梧桐 `plane`）；樹葉樣式（7）有一叢叢的深淺、底面暗、逆光透光。牆面——住宅／辦公／店面每棟依 seed 是小口磚、清水紅磚、分格板材或抹灰，再加雨水髒痕和大片深淺。街道——路緣石、黃色盲道、大道靠邊的自行車道與白線、路邊線、停止線；柏油近看有補丁、裂縫、孔蓋；人行道分方磚和錯縫長條磚兩種並有孔蓋。上海高細節頂點數從 97 萬升到 132 萬（中 84 萬、低 59 萬），真機幀率沒有驗。
- **光影與夜景（12/04）**：高度圖的 alpha 改放「街燈光圖」（每盞路燈、每個貼地的招牌和燈籠點一下再抹開），入夜後地面、人行道、牆腳照它變亮，下過雨的路面映帶顏色的光，池水和江面順著視線映出岸上的燈（拉長的不規則波紋）。高樓（14 層以上的辦公／帷幕）樓頂有一圈燈帶，有的每四個開間一條直燈線，少數整面是慢慢流動的光；中層辦公樓女兒牆上有亮的招牌字；霓虹街的屋頂有腳架撐著的大看板；高樓頂的紅燈一明一滅（光點大小給負值＝會閃）。夜空的地平線和雲底被城市的光染暖。白天晴時多雲有雲影飄過整座城（`uCloudSh`）；帷幕牆多了鰭片／腰帶／斜撐三種花樣；白天的對比和飽和度略提高，夜裡光暈加強。
- **修正與再細一輪（12/04）**：雲影加深並偏冷（看得出來了）；池水倒影收斂（洪崖洞前不再整片金色）；人行道和廣場也會濕，地上有一灘一灘的積水，白天映天色、夜裡映帶顏色的光。臨街店面（`G.perim` 帶 `face`）有一間一間凸出來的遮陽棚；屋頂多了花園（草皮、灌木、棚架）和高樓的停機坪；路緣一排有垃圾桶、消防栓、配電箱、郵筒（走 `claim` 佔位）；大道中央有綠籬和花箱。深圳的城中村改用 `G.handshake`（握手樓：六到九層的窄樓緊挨著，樓頂加蓋鐵皮屋）。屋頂的灌木不能用葉子材質，會被穿模檢查當成樹冠。
- **北京沒做的**：端門、太廟後殿、中南海、頤和園與長城；故宮只能沿中軸線西側那條參觀路線走（東西華門不開）；殿宇是外觀，沒有室內；天安門城樓上沒有畫像、廣場旗桿上沒有旗（不放真人肖像與標誌）。

**資料**
- 後端只讀 `GET /api/characters`（`kind !== 'npc'` 的可以當旅伴；超過四位先選）。不寫角色記憶、不改角色資料、不呼叫 AI——句子全部來自 `wander-text.js` 的模板。
- `data.familyLock` 的角色在背包頁標「家人」。整套文字只有同行、吃飯、拍照這類日常，沒有戀愛或親密內容。
- localStorage：`warmth.wander.city`（目前在哪座城市）、`warmth.wander.v1.<城市 id>`（上海以外各城市的旅行）、`warmth.wander.crew`（上一趟的旅伴）、`warmth.wander.v1`（上海：整趟旅行＋介面設定＋`at`＝模擬最後一次在走的時刻，回來時從那一刻補算，最多三天）、`warmth.wander.shots`（玩家自己拍的照片，最多 10 張 JPEG）、`warmth.wander.fx`（後製：`on`／`lite`／`off`，沒有＝自動）、`warmth.wander.fxcap`（自動模式下因為太慢被降到的等級）。
- 相簿裡旅人的照片不是存圖：存的是「站在哪、朝哪裡、當時的天光」，打開相簿時由 3D 重拍。餐點沒有模型，只給字卡。

- **出發（12/04，`os/wander-go.js`＋`wander-go.css`）**：新的旅行開始之前先走一段——整理行李 → 名牌貼紙吊飾 → 登機 → 飛行 → 抵達 → 旅館開箱，全部是 `W3D.stage` 的 3D 場景、用手指拖。
  - 行李：攤開的行李箱分兩半，衣物那一半用一張高度圖（10×15 格）算堆疊，東西可以摺、可以轉方向、壓在下面的拿不出來；蓋子那一半分鞋袋／盥洗袋／電子用品袋，放錯格會被擋。有容量條與 20 公斤的重量上限；「建議帶」照目的地當季的氣溫與下雨機率（城市設定的 `climate`）列出來。
  - 玩家動手收的是第一位旅人的行李；同行的人照自己的習慣收（列清單／摺得方正／捲起來／亂塞，由角色 id 決定），習慣越隨便越容易漏東西。每一段都能跳過，也能一鍵直接到城市。
  - 結果是一包 `trip`，交給 `WanderSim.create(city, { trip })`：誰忘了帶什麼（到旅館洗澡時才發現，隔天自己去便利商店買）、有沒有帶傘、飛機餐、怎麼進市區、換了多少現金。沒有 `trip` 時模擬照舊擲骰，結果和以前完全一樣。
  - 接著舊存檔不會出現這一段；`localStorage['warmth.wander.go'] = 'off'` 可以整段關掉（自動測試用）。行李箱的顏色、貼紙、吊飾存在 `warmth.wander.case`，下一趟沿用。
  - 貼紙是自己畫的幾個簡單圖形（星星、紙飛機、山、浪…），沒有任何現成的角色或商標。

**還沒做（介面上標「製作中」或沒有入口，不是壞掉）**
地球儀／區域層級、上海其餘 13 區與其他城市、可以走進去的室內與建築剖面、公車／計程車／磁浮／機場、環境音、AI 寫的日記、紀念品擺進 3D 房間、平行世界存檔、與現實天氣同步、多語系（目前只有繁體中文）。


## 2026-12 新增（介面整理：設定分類、App 資料庫、系統配色、立體大廳）

- `settings-hub.js`：設定第一頁只有介面工作室、搜尋和七個分類（外觀與主題、通知與聲音、陪伴與聊天、帳號與錢包、連線與服務、這台裝置與資料、幫助與關於）。
  不搬動原本的列（有些屬於 React），只依分類藏起不屬於這一類的列、重排分隔線；搜尋也會找列下面的展開區（例如來電鈴聲）。
- 系統配色（設定 → 外觀與主題 → 系統配色，localStorage `warmth.ui.tone`）：夜藍、紫藤、櫻粉、琥珀、薄荷、海藍、珍珠白（淺色）。
  外殼把每個 App 視窗（`.wos-frame`）套上色彩濾鏡（`warmth-os.js` 的 `TONES`），`bridge.js` 在每個畫面把照片、影片、畫布、3D、封面圖反向套回去，人像與封面維持原色。兩邊的 `TONES` 要一致。
- `home-library.js`：主畫面右上角的放大鏡打開 App 資料庫（搜尋＋依用途分類）。主畫面原本的排列不動。
- `roundtable-idle3d.js`：圓桌會議的大廳和空會議室也用立體會議室（玻璃圓桌、玻璃椅、你的角色坐在桌邊，可以拖著轉）；關掉立體、不支援 WebGL2 或太慢時維持插畫。
- 打開 App 不再先顯示圖示與名字：外殼先等畫面好（最多 0.7 秒）再放大，載得慢才出現細載入線；聊天也拿掉了自己的開場圖示。

## 2026-12 新增（情侶空間）

- `Couple.html`＋`couple.js`（介面）／`couple.css`（版面，預設暖夜色）／`skin/Couple.css`（統一介面：淺色霧與各種夜色主題）／`couple-art.js`（`window.CoupleArt`：30 張原創貼紙、心情小圖、三種房間底圖，全是自己畫的 SVG）。
- **只有已經可以談戀愛的角色會邀請你**：沿用原本的判斷，不另開後門——`ywToneOk`（滿 18 歲、戀愛路線、不是家人、不是自己的分身、不是紀念角色、你沒有自稱未成年）、`ywKinOn`、`ywMinorOn`，再加上關係要走到「戀人」（成長關閉時看關係是不是伴侶／配偶）。接受時一定要 App 的 18 歲確認（`ot(db).adult`），沒勾過就在接受的抽屜裡勾，寫進同一個設定。條件之後不成立（例如你在聊天裡說自己未成年），空間會暫停、回憶留著。
- **邀請**：後端在你打開 App、聊天時順便檢查（最多 10 分鐘一次，全部角色加起來一天最多發一個）。角色在聊天裡先說一句，再傳一張 `couple_invite` 卡（`adapters.js` → `chat-plus.js`），點了打開這一頁回覆。同一個角色同時只會有一個邀請；說「再想想」之後 7 天、過期 3 天、離開後 30 天內不會再問。7 天沒回覆就過期。
- **回憶**：日期、標題、內容、照片（走 `/api/upload`）、心情、置頂，標出是你寫的還是 TA 寫的。TA 會從聊天裡挑重要的話、從記憶館的里程碑卡（第一次聊天、升到「戀人」…）自己存（一天最多 2 則），也會改寫自己寫的那則；你寫的 TA 不會動。這位角色的長期記憶關掉時，TA 不會自己存。
- **貼紙與布置**：每天免費抽一次；當天有聊天、寫回憶（一天最多算 2 則）會多給加抽，加抽最多存 9 次，不用錢；抽到情頭套組的機率 6%、12 抽保底。TA 每天也會抽一張，接受時和之後會用收藏的貼紙布置房間（奶油房間、夜空窗邊、軟木板）。你可以拖曳、鍵盤方向鍵、縮放、旋轉、移到最前、移除、從收藏加。
- **情頭**：空間頭像（只有你們兩個看得到）和論壇情頭分開設。TA 先從已經有的套組挑一對，你可以換套組、對調、請 TA 再挑一次。這一頁會把兩人的頭像合成 256px 方圖存到 `/uploads/`，論壇等其他畫面讀 `GET /api/couple`：
  `[{ characterId, since, spaceAvatar, forumAvatar }]`，每個頭像是 `{ set, name, swap, by: 'char'|'user', at, sig, char: { image, avatar, frame, hole, ring, bg, mark }, me: {…} }`——有 `image`（`/uploads/…`，用 App 的 fetch 讀）就直接用；沒有時用 `avatar`＋`frame`（`os/frame-pack/fNN.webp`，`hole` 是洞的圓心與半徑）或 `ring`／`bg` 自己疊。只列狀態正常的空間。
- **AI 的用量**：TA 寫邀請、整理聊天、改寫回憶、布置、挑情頭時才問模型，每個角色每天各有上限（邀請全部一天 1 次、存回憶 2、改寫 3、布置 3、挑情頭 2），用完或沒有模型（示範回覆、官方服務還沒好）時用本機規則，功能照樣能用。
- **後端**：`index.app.js` 的「情侶空間（Couple Space）」一段（`ywCoupleApi`，四張表 `couple_spaces`／`couple_invites`／`couple_memories`／`couple_stickers`）。在一起的角色，人設裡會多一句「你們有情侶空間」（只在一對一聊天）。
- 主畫面圖示交給主畫面那邊加（`os/Home.dc.html` 這次沒動）。

## 2026-12 新增（情侶空間：「我們」分頁）

- 情侶空間多了第一個分頁「我們」（原本的回憶、布置、情頭都還在）。畫面在 `couple-us.js`（`window.CoupleUs`，由 `couple.js` 接上）／`couple-us.css`（顏色全部走 `#cproot` 的變數，日夜與各主題跟著 `skin/Couple.css`）。首頁是今天的卡片，點進去各自一頁；要打字的都在抽屜裡寫。
- **日子**：「在一起的日子」可以改（`PUT /api/couple/:cid/start`，不能填未來；空字串改回接受邀請那天）。第 100／200／300… 天、週年照這一天自己排進來；也能加自己的紀念日（最多 30 個，可選「每年都過」），每個都有倒數（D-xx／今天），過去的寫「N 天前」。天數與倒數都是後端算的（`ywCplDatesView`），頁面不拿裝置的時鐘算。聊天人設裡的「在一起第 N 天」跟著改過的日子。
- **心情**：你和 TA 各一天一則（原本的八種小圖＋一句話），一週、月曆上各有一個點，點一天看兩個人寫的。
- **每日一問**：一天一題（題庫 48 題，自己寫的，在 `ywCplQs`），TA 的回答在你回答之前不會傳給頁面（`ywCplQaView`）；以前的題目收在下面，TA 答過而你沒答的那天可以補答。
- **約定**：最多十條（2～50 字）。寫進 TA 一對一聊天的人設（`ywCplLines`），所以 TA 在聊天裡記得。
- **兌換券**：兩個券夾。TA 送你的可以「撕下使用」：記下用掉的時間，在聊天裡留一則你的動作訊息（`couple_reply`，`what: "voucher"`），TA 會照這張券回你。你做給 TA 的（最多 20 張沒用的，可填期限）會寫進 TA 的人設；TA 在聊天裡說要用時，你把那張記成「用掉了」。
- **信箱**：你寫信（5～1200 字），TA 不會馬上回：寄出 3～8 小時之後、你再打開空間時才寫好回信。沒讀的信有紅點。最多留最近 60 封。
- **TA 寫的東西怎麼來**：打開空間（`POST /api/couple/check`）時在背景問模型，寫好了通知頁面重讀。一次問完今天的心情、每日一問的回答、要不要送券（三天以上才會再送、你手上沒用的不到三張時），每個角色一天最多問 2 次；回信另外算，一天最多 2 封。**沒有模型（示範回覆）、次數用完或模型沒回好時，TA 那邊就是空的，畫面寫「今天還沒寫」「還沒回答」並說明原因，不用模板假裝。**
- **資料**：在一起的日子、紀念日、約定放在 `couple_spaces.data`（`start`／`dates`／`vows`）；新增四張表 `couple_moods`、`couple_answers`、`couple_vouchers`、`couple_letters`（備份匯出會一起帶走）。離開空間選「一起刪掉」時這四張表也清掉。
- 測試：`node tools/couple-test/couple.e2e.mjs`（真的瀏覽器、假模型；`CHAT_SHOTS=資料夾` 指定截圖位置）。

## 2026-12 新增（社群角色庫：上傳與審核）

- 角色庫（`Library.html`）多了「社群」分頁：玩家上傳、營運審核通過的角色。`library.js` 只加了分頁與幾個掛鉤（`CM()`、共用的 `sheet()`、`window.WarmthLibrary`），
  社群的畫面全在 `library-community.js`／`.css`；`char-card.js` 做公開版角色卡（白名單、把使用者的名字換成「你」）、分級（`rate()`）、文字檢查、頭像壓縮；
  `char-lib.js`（`WarmthCharLib`）直接跟 Supabase 的 `warmth_char_library` 說話，沒登入也能讀上架中的。網址 `Library.html#community`／`#mine`／`#upload` 直接進社群、我的上傳、上傳。
- 「認識 TA」用 `WarmthCard.importBody()` 再過一次白名單，`POST /api/characters` 建一位新的角色（頭像先存成本機的 `/uploads/`），然後開聊天。
  `BS()` 會丟掉 `communitySource`，所以「社群 id → 本機角色」記在 `localStorage` 的 `warmth.library.community.met`（每個身分一份）；從社群認識的角色不能再上傳。
- 外殼把關掉的角色庫留在背景，再打開時（`wos:unpark`）社群會重新讀一次（可能換了帳號、有新的審核結果）。
- 聊天列表的「角色庫」按鈕（`char-lib-ui.js`）現在直接打開 `Library.html#community`；角色創建的「開放到角色庫」改成提示去角色庫上傳（要預覽、勾聲明、經過審核）。
- 規則、公開與不公開的欄位、審核流程、資料表與權限：`docs/community-library.md`。營運審核在 `ops/` 的「角色庫審核」（`ops/ops-lib.js`）。

## 2026-12 新增（角色搜尋取代角色庫）

- `Library.html` 改成「角色搜尋」（ANGEL.NET 角色中心）。
  - 程式：`hub-data.js`、`hub-engine.js`、`hub-ui.js`、`hub-views.js`、`hub.css`、`hub-glass.css`（液態玻璃）。
  - 舊的 `library.js` 和聊天列表旁的 `char-lib-ui.js` 刪了。
  - `library.css`、`library-community.*` 還在：加入前的表單、社群上傳、我的上傳。
  - `hub-ui.js` 照舊提供 `window.WarmthLibrary` 掛勾，網址 `#community`、`#official`、`#fan`、`#my`、`#fav`、`#upload`、`#mine`、`#q=…`、`#c=…` 都能直接進。
- 聊天底部「消息」右邊多一顆「角色」：
  - 原本的底欄、`wx.js`、`chat-styles.js` 的十種排版都加了。
  - `adapters.js` 的 `W.hubTab` 在分頁裡放 `Library.html?in=chat`（`html.hb-in`）。
  - `bridge.js` 的 `WOS.embedFrame` 讓它借外殼，返回＝回消息分頁。
- 前端規格（三種寬度、點擊流程、彈窗、動畫、空狀態、載入、沒做的部分）：`docs/character-hub.md`。
- 測試：`tools/hub-test/engine.test.mjs`、`tools/hub-test/hub.e2e.mjs`。
