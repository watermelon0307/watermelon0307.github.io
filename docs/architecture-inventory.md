# 餘溫頁面與設定入口盤點

在專案根目錄執行 `node tools/check/architecture.mjs --check` 檢查這份表格。新增頁面後執行 `node tools/check/architecture.mjs --write-routes` 會同步外殼、獨立開頁的檔名清單與本表。加上 `--json` 可取得每個檔案的完整靜態索引。

## 範圍

掃描根目錄、os（排除 lib）及 theme-studio 的 768 個 HTML 與 JavaScript 檔案，包含 117 個 OS 頁面。按檔案統計字面引用。註解與範本可能重複出現，動態路徑、執行中產生的介面及遠端資料表需要另行驗證。多處引用只代表共用或重複的候選，刪除前仍須逐個確認依賴。

| 檢查項目 | 不同名稱 | 跨檔案出現 |
|---|---:|---:|
| warmth.* 鍵名或前綴 | 515 | 148 |
| API 路徑或前綴 | 279 | 165 |
| 建表語句中的表名 | 87 | 0 |
| 常見介面函式名稱 | 10 | 9 |

## 外殼轉址

| 舊名稱 | 目前入口 |
|---|---|
| MCP | [os/Connect.html](../os/Connect.html) |
| Eats | [os/Connect.html#food](../os/Connect.html#food) |
| Photos | [os/Album.html](../os/Album.html) |
| NeonCity | [os/NeonEntry.html](../os/NeonEntry.html) |

## 檔名與腳本相依

外殼組合的頁面檔名、合併入口的目標與 HTML 直接引用的本機腳本均有對應檔案。

## 共用設定

偵測到 14 個含設定鍵、設定頁引用、共用服務或 data-wos 入口標記的檔案。

- 設定頁、短信、網頁通知、來電與主動聯繫共用 [preferences.js](../os/preferences.js)。本機以 warmth.settings 的欄位為準，流暢優先仍由 warmth.lowpower 提供。私下聊天以後端 aiChats 的回應為準。
- 舊短信偏好只補入缺少的欄位。來電及短信沿用同一套跨午夜時間判斷。網頁推播另保留裝置的預覽同意設定。

## 已整合的共用元件

下列腳本使用 [bridge.js](../os/bridge.js) 的共用介面。檢查頁面中的腳本排列順序，動態載入與實際執行順序另以 [瀏覽器測試](../tools/check/shared-ui.e2e.mjs) 驗證。

- WOS.ui.notice（12） [os/academy.js](../os/academy.js)、[os/alts.js](../os/alts.js)、[os/connect.js](../os/connect.js)、[os/creator.js](../os/creator.js)、[os/feedback.js](../os/feedback.js)、[os/guide.js](../os/guide.js)、[os/memory.js](../os/memory.js)、[os/persona.js](../os/persona.js)、[os/proactive.js](../os/proactive.js)、[os/shadow.js](../os/shadow.js)、[os/watch.js](../os/watch.js)、[os/world-ch.js](../os/world-ch.js)
- WOS.ui.sheet（2） [os/academy.js](../os/academy.js)、[os/hub-ui.js](../os/hub-ui.js)

## 共用與重複候選

下表依引用檔案數列出常見候選。JSON 索引包含完整位置清單。

| 種類 | 名稱 | 檔案數 | 前三處引用 |
|---|---|---:|---|
| 設定 | `warmth.lang` | 24 | index.html、os/Abyss.html、os/Account.dc.html |
| 設定 | `warmth.lowpower` | 24 | os/Forum.dc.html、os/Moments.dc.html、os/Settings.dc.html |
| 設定 | `warmth.intro.settings` | 15 | index.html、os/Abyss.html、os/abyss-bridge.js |
| 設定 | `warmth.ui.tone` | 14 | os/Home.dc.html、os/IconStudio.html、os/Studio.dc.html |
| 設定 | `warmth.openConv` | 12 | os/album.js、os/alts.js、os/buddy.js |
| 設定 | `warmth.wallpaper` | 12 | os/Home.dc.html、os/IconStudio.html、os/Photos.dc.html |
| 設定 | `warmth.ai.rev` | 11 | os/abyss-bridge.js、os/adapters.js、os/ai.js |
| 設定 | `warmth.coins` | 11 | os/Closet.dc.html、os/Components.dc.html、os/Home.dc.html |
| 設定 | `warmth.neon.save` | 10 | os/Arrival.dc.html、os/Components.dc.html、os/Diary.dc.html |
| 設定 | `warmth.coinlog` | 9 | os/Closet.dc.html、os/Components.dc.html、os/Diary.dc.html |
| API | `/api/characters` | 82 | index.app.js、os/Forum.dc.html、os/abyss-bridge.js |
| API | `/api/characters/` | 50 | index.app.js、os/adapters.js、os/album.js |
| API | `/api/conversations/` | 42 | index.app.js、os/adapters.js、os/album.js |
| API | `/api/ai/design` | 39 | index.app.js、os/Forum.dc.html、os/academy.js |
| API | `/api/providers` | 35 | index.app.js、os/Forum.dc.html、os/abyss-bridge.js |
| API | `/api/conversations` | 30 | index.app.js、os/adapters.js、os/album.js |
| API | `/api/upload` | 17 | index.app.js、os/album.js、os/buddy.js |
| API | `/api/tts` | 15 | index.app.js、os/Favorites.html、os/buddy.js |
| API | `/api/bootstrap` | 14 | index.app.js、os/adapters.js、os/bond.js |
| API | `/api/messages/` | 12 | index.app.js、os/adapters.js、os/chat-live.js |
| 同名介面函式 | `toast` | 85 | os/GameCreator.html、os/Gashapon.html、os/IconStudio.html |
| 同名介面函式 | `sheet` | 31 | os/Read.html、os/album.js、os/alts.js |
| 同名介面函式 | `toggle` | 12 | os/Percept.html、os/angel/an-feed.js、os/chat-ops.js |
| 同名介面函式 | `menu` | 9 | os/bg-play.js、os/bgw-app.js、os/connect.js |
| 同名介面函式 | `btn` | 4 | os/bg-play.js、os/neon/mini/daw.js、os/neon/sys/mall.js |
| 同名介面函式 | `button` | 4 | os/neon/e/atlas.js、os/neon/e/streets.js、os/recovery.js |
| 同名介面函式 | `charCard` | 3 | os/create.js、os/debate.js、os/trpg.js |
| 同名介面函式 | `input` | 3 | os/bgw-app.js、os/neon/e/journey.js、os/stk-plus.js |
| 同名介面函式 | `modal` | 3 | os/GameCreator.html、os/hub-ui.js、os/starlight.js |

## 頁面與組件線索

引用數為有此檔名字串的檔案數，包含預載清單。組件數為頁面及直接載入的本機腳本中符合語法的次數。同一腳本會出現在多個頁面，不能將各行相加當成實例數。

| 頁面 | 引用 | 腳本 | 按鈕 | 輸入 | 選單與彈窗 | 列表 | 載入 | 語音 | 角色卡 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [AI](../os/AI.html) | 19 | 5 | 44 | 9 | 6 | 0 | 1 | 1 | 0 |
| [Abyss](../os/Abyss.html) | 5 | 3 | 53 | 9 | 2 | 2 | 3 | 0 | 0 |
| [Academy](../os/Academy.html) | 3 | 5 | 67 | 11 | 0 | 3 | 0 | 1 | 0 |
| [Account](../os/Account.dc.html) | 1 | 3 | 20 | 8 | 5 | 4 | 6 | 1 | 0 |
| [Album](../os/Album.html) | 2 | 8 | 195 | 24 | 9 | 0 | 0 | 1 | 0 |
| [Alts](../os/Alts.html) | 3 | 4 | 35 | 4 | 2 | 0 | 1 | 1 | 0 |
| [Amethyst](../os/Amethyst.html) | 1 | 3 | 10 | 0 | 4 | 1 | 0 | 0 | 0 |
| [Angel](../os/Angel.html) | 1 | 7 | 61 | 6 | 4 | 3 | 0 | 1 | 0 |
| [Anima](../os/Anima.html) | 4 | 7 | 150 | 66 | 2 | 0 | 0 | 1 | 0 |
| [AppLab](../os/AppLab.html) | 3 | 6 | 37 | 9 | 0 | 1 | 1 | 1 | 0 |
| [Arrival](../os/Arrival.dc.html) | 4 | 6 | 173 | 7 | 5 | 82 | 1 | 7 | 0 |
| [Atlas](../os/Atlas.html) | 4 | 3 | 20 | 0 | 1 | 0 | 0 | 1 | 0 |
| [Avatar](../os/Avatar.html) | 2 | 4 | 46 | 16 | 2 | 2 | 1 | 1 | 0 |
| [Beta](../os/Beta.html) | 2 | 4 | 11 | 1 | 0 | 3 | 0 | 1 | 0 |
| [Blocklist](../os/Blocklist.html) | 1 | 5 | 18 | 2 | 3 | 1 | 1 | 1 | 0 |
| [BoardClub](../os/BoardClub.html) | 4 | 24 | 71 | 3 | 10 | 22 | 1 | 1 | 0 |
| [BoardWorkshop](../os/BoardWorkshop.html) | 2 | 22 | 149 | 44 | 12 | 32 | 1 | 1 | 0 |
| [Buddy](../os/Buddy.html) | 2 | 3 | 37 | 3 | 2 | 0 | 0 | 1 | 0 |
| [Camera](../os/Camera.html) | 3 | 3 | 19 | 2 | 4 | 0 | 1 | 1 | 0 |
| [CardClub](../os/CardClub.html) | 2 | 9 | 61 | 7 | 4 | 2 | 0 | 1 | 0 |
| [CatPanic](../os/CatPanic.html) | 2 | 9 | 76 | 9 | 2 | 5 | 0 | 1 | 0 |
| [ChessClub](../os/ChessClub.html) | 2 | 9 | 62 | 1 | 0 | 2 | 1 | 1 | 0 |
| [Clock](../os/Clock.dc.html) | 4 | 10 | 63 | 3 | 5 | 15 | 1 | 7 | 0 |
| [Closet](../os/Closet.dc.html) | 8 | 7 | 202 | 20 | 6 | 97 | 3 | 7 | 0 |
| [Components](../os/Components.dc.html) | 1 | 7 | 235 | 32 | 5 | 204 | 1 | 7 | 0 |
| [Connect](../os/Connect.html) | 11 | 5 | 88 | 23 | 2 | 6 | 0 | 1 | 0 |
| [Couple](../os/Couple.html) | 3 | 5 | 84 | 19 | 2 | 9 | 2 | 1 | 0 |
| [Create](../os/Create.html) | 13 | 16 | 191 | 47 | 16 | 4 | 20 | 1 | 0 |
| [Creator](../os/Creator.html) | 2 | 6 | 6 | 5 | 0 | 0 | 1 | 1 | 0 |
| [Cycle](../os/Cycle.dc.html) | 8 | 5 | 101 | 17 | 5 | 6 | 0 | 1 | 0 |
| [Debate](../os/Debate.html) | 2 | 9 | 149 | 19 | 2 | 26 | 0 | 1 | 0 |
| [Device](../os/Device.html) | 6 | 3 | 36 | 7 | 2 | 9 | 1 | 1 | 0 |
| [Diary](../os/Diary.dc.html) | 6 | 7 | 186 | 17 | 24 | 65 | 2 | 7 | 0 |
| [Dream](../os/Dream.html) | 4 | 5 | 45 | 6 | 2 | 0 | 2 | 1 | 0 |
| [Eats](../os/Eats.html) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [EternalNight](../os/EternalNight.html) | 1 | 9 | 65 | 5 | 5 | 10 | 0 | 1 | 0 |
| [Favorites](../os/Favorites.html) | 4 | 14 | 36 | 23 | 10 | 0 | 0 | 1 | 0 |
| [Feedback](../os/Feedback.html) | 6 | 3 | 11 | 4 | 1 | 0 | 0 | 1 | 0 |
| [Forum](../os/Forum.dc.html) | 6 | 10 | 93 | 7 | 8 | 22 | 1 | 7 | 0 |
| [Frames](../os/Frames.html) | 3 | 8 | 89 | 18 | 3 | 0 | 0 | 1 | 0 |
| [Gallery](../os/Gallery.html) | 3 | 13 | 172 | 21 | 8 | 11 | 0 | 1 | 0 |
| [GameCreator](../os/GameCreator.html) | 4 | 3 | 195 | 109 | 2 | 1 | 0 | 1 | 0 |
| [Gashapon](../os/Gashapon.html) | 5 | 1 | 80 | 23 | 5 | 1 | 0 | 0 | 0 |
| [Group](../os/Group.html) | 2 | 14 | 213 | 44 | 4 | 3 | 2 | 2 | 0 |
| [Guide](../os/Guide.html) | 1 | 3 | 10 | 0 | 0 | 0 | 0 | 1 | 0 |
| [HeartPanic](../os/HeartPanic.html) | 1 | 7 | 40 | 3 | 1 | 4 | 0 | 1 | 0 |
| [Help](../os/Help.html) | 2 | 3 | 18 | 1 | 2 | 6 | 0 | 1 | 0 |
| [Home](../os/Home.dc.html) | 29 | 15 | 159 | 18 | 14 | 71 | 1 | 7 | 0 |
| [IconStudio](../os/IconStudio.html) | 4 | 3 | 34 | 5 | 2 | 0 | 0 | 1 | 0 |
| [Identity](../os/Identity.html) | 5 | 3 | 45 | 12 | 2 | 2 | 7 | 1 | 0 |
| [Keyboard](../os/Keyboard.dc.html) | 1 | 7 | 165 | 20 | 12 | 50 | 2 | 7 | 0 |
| [Ledger](../os/Ledger.html) | 5 | 11 | 133 | 20 | 2 | 1 | 0 | 1 | 0 |
| [Letters](../os/Letters.dc.html) | 9 | 6 | 64 | 4 | 3 | 8 | 1 | 7 | 0 |
| [LiarManor](../os/LiarManor.html) | 1 | 7 | 63 | 1 | 1 | 6 | 1 | 1 | 0 |
| [Library](../os/Library.html) | 5 | 12 | 189 | 37 | 9 | 7 | 1 | 1 | 1 |
| [Link](../os/Link.html) | 2 | 4 | 0 | 1 | 4 | 0 | 1 | 1 | 0 |
| [MCP](../os/MCP.html) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Main](../os/Main.dc.html) | 20 | 16 | 264 | 18 | 19 | 49 | 4 | 7 | 0 |
| [Manor](../os/Manor.html) | 3 | 3 | 6 | 0 | 0 | 0 | 0 | 1 | 0 |
| [Market](../os/Market.html) | 6 | 13 | 70 | 20 | 2 | 2 | 0 | 1 | 0 |
| [Me](../os/Me.dc.html) | 3 | 8 | 42 | 2 | 2 | 3 | 1 | 7 | 0 |
| [Memory](../os/Memory.html) | 9 | 9 | 86 | 26 | 12 | 9 | 0 | 1 | 0 |
| [Messages](../os/Messages.dc.html) | 3 | 13 | 156 | 9 | 9 | 45 | 2 | 7 | 0 |
| [Moments](../os/Moments.dc.html) | 8 | 13 | 366 | 24 | 39 | 109 | 2 | 7 | 0 |
| [Mood](../os/Mood.dc.html) | 7 | 7 | 46 | 3 | 2 | 3 | 1 | 7 | 0 |
| [Music](../os/Music.dc.html) | 13 | 11 | 208 | 29 | 3 | 67 | 1 | 10 | 0 |
| [MyApp](../os/MyApp.html) | 3 | 4 | 8 | 0 | 1 | 0 | 0 | 1 | 0 |
| [Mystery](../os/Mystery.html) | 1 | 16 | 178 | 32 | 7 | 21 | 0 | 1 | 0 |
| [NeonCity](../os/NeonCity.dc.html) | 8 | 17 | 207 | 10 | 8 | 128 | 1 | 7 | 0 |
| [NeonEntry](../os/NeonEntry.html) | 1 | 39 | 161 | 21 | 21 | 9 | 0 | 0 | 0 |
| [Notes](../os/Notes.dc.html) | 3 | 7 | 213 | 26 | 5 | 76 | 1 | 7 | 0 |
| [OST](../os/OST.html) | 2 | 3 | 14 | 3 | 2 | 0 | 1 | 1 | 0 |
| [Paint](../os/Paint.html) | 6 | 6 | 211 | 46 | 34 | 2 | 0 | 1 | 0 |
| [Pay](../os/Pay.html) | 4 | 3 | 77 | 27 | 9 | 0 | 0 | 1 | 0 |
| [Percept](../os/Percept.html) | 2 | 3 | 12 | 2 | 2 | 0 | 0 | 1 | 0 |
| [Persona](../os/Persona.html) | 2 | 5 | 91 | 23 | 10 | 2 | 0 | 1 | 0 |
| [Pet](../os/Pet.html) | 9 | 8 | 71 | 12 | 2 | 4 | 0 | 1 | 0 |
| [PetMaker](../os/PetMaker.html) | 1 | 8 | 39 | 8 | 3 | 0 | 0 | 1 | 0 |
| [PhoneAgent](../os/PhoneAgent.html) | 5 | 4 | 22 | 11 | 2 | 7 | 2 | 1 | 0 |
| [Photos](../os/Photos.dc.html) | 4 | 7 | 54 | 2 | 4 | 8 | 1 | 7 | 0 |
| [Proactive](../os/Proactive.html) | 2 | 4 | 7 | 2 | 0 | 0 | 0 | 1 | 0 |
| [Read](../os/Read.html) | 4 | 3 | 7 | 2 | 0 | 0 | 0 | 1 | 0 |
| [RoundTable](../os/RoundTable.html) | 2 | 8 | 82 | 5 | 2 | 12 | 1 | 1 | 0 |
| [Schedule](../os/Schedule.html) | 2 | 3 | 14 | 1 | 2 | 1 | 0 | 1 | 0 |
| [Scripts](../os/Scripts.html) | 2 | 7 | 68 | 32 | 2 | 2 | 0 | 1 | 0 |
| [Settings](../os/Settings.dc.html) | 6 | 13 | 109 | 13 | 8 | 22 | 5 | 7 | 0 |
| [Shadow](../os/Shadow.html) | 2 | 5 | 29 | 6 | 7 | 2 | 1 | 1 | 0 |
| [Shortcuts](../os/Shortcuts.html) | 2 | 3 | 19 | 3 | 0 | 8 | 1 | 1 | 0 |
| [Sing](../os/Sing.html) | 3 | 4 | 15 | 7 | 3 | 3 | 2 | 1 | 0 |
| [SingLab](../os/SingLab.html) | 3 | 3 | 27 | 5 | 2 | 4 | 0 | 3 | 0 |
| [Space](../os/Space.html) | 3 | 4 | 49 | 0 | 0 | 0 | 0 | 1 | 0 |
| [Store](../os/Store.html) | 12 | 12 | 83 | 4 | 2 | 8 | 2 | 1 | 0 |
| [Studio](../os/Studio.dc.html) | 12 | 8 | 124 | 14 | 3 | 74 | 1 | 7 | 0 |
| [StudioPro](../os/StudioPro.dc.html) | 1 | 8 | 226 | 31 | 3 | 101 | 1 | 7 | 0 |
| [TaPhone](../os/TaPhone.html) | 1 | 3 | 16 | 1 | 0 | 11 | 2 | 1 | 0 |
| [Theater](../os/Theater.html) | 3 | 4 | 29 | 4 | 2 | 0 | 2 | 1 | 0 |
| [TimeLab](../os/TimeLab.html) | 5 | 12 | 261 | 46 | 19 | 1 | 1 | 1 | 0 |
| [TrpgClub](../os/TrpgClub.html) | 1 | 7 | 123 | 20 | 6 | 5 | 0 | 1 | 0 |
| [Tycoon](../os/Tycoon.html) | 3 | 8 | 56 | 12 | 2 | 10 | 0 | 0 | 0 |
| [Undercover](../os/Undercover.html) | 2 | 10 | 53 | 15 | 2 | 5 | 0 | 1 | 0 |
| [Voice](../os/Voice.html) | 9 | 7 | 89 | 23 | 5 | 1 | 3 | 1 | 0 |
| [Wallet](../os/Wallet.dc.html) | 11 | 6 | 53 | 4 | 4 | 18 | 2 | 7 | 0 |
| [Wander](../os/Wander.html) | 3 | 7 | 60 | 2 | 0 | 0 | 0 | 1 | 0 |
| [Watch](../os/Watch.html) | 7 | 3 | 43 | 6 | 2 | 0 | 0 | 1 | 0 |
| [Weather](../os/Weather.html) | 3 | 8 | 28 | 1 | 2 | 2 | 0 | 1 | 0 |
| [Werewolf](../os/Werewolf.html) | 3 | 7 | 54 | 6 | 2 | 3 | 0 | 1 | 0 |
| [World](../os/World.html) | 3 | 5 | 59 | 3 | 4 | 10 | 0 | 1 | 0 |
| [WorldBook](../os/WorldBook.html) | 4 | 5 | 4 | 10 | 7 | 0 | 0 | 1 | 0 |
| [XiangqiClub](../os/XiangqiClub.html) | 1 | 9 | 77 | 2 | 0 | 2 | 1 | 1 | 0 |
| [avatar-stage](../os/avatar-stage.html) | 2 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [bg-cards-demo](../os/bg-cards-demo.html) | 0 | 5 | 14 | 0 | 4 | 1 | 0 | 1 | 0 |
| [bg-mini-demo](../os/bg-mini-demo.html) | 0 | 4 | 37 | 0 | 4 | 1 | 0 | 1 | 0 |
| [bg-play-demo](../os/bg-play-demo.html) | 0 | 19 | 36 | 2 | 8 | 10 | 1 | 1 | 0 |
| [bg-style](../os/bg-style.html) | 0 | 5 | 21 | 1 | 6 | 2 | 0 | 1 | 0 |
| [mystery-3d-demo](../os/mystery-3d-demo.html) | 0 | 3 | 2 | 0 | 0 | 0 | 0 | 1 | 0 |
| [w3d-demo](../os/w3d-demo.html) | 0 | 2 | 3 | 0 | 0 | 0 | 0 | 1 | 0 |
| [w3d-tabletop-demo](../os/w3d-tabletop-demo.html) | 0 | 3 | 2 | 0 | 0 | 0 | 0 | 1 | 0 |
