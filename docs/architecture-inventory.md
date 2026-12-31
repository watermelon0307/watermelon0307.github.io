# 餘溫頁面與設定入口盤點

在專案根目錄執行 `node tools/check/architecture.mjs --check` 檢查這份表格。新增頁面後執行 `node tools/check/architecture.mjs --write-routes` 會同步外殼、獨立開頁的檔名清單與本表。加上 `--json` 可取得每個檔案的完整靜態索引。

## 範圍

掃描根目錄、os、oc-studio、theme-studio、cyber-life-neon-city、design-system、intro、legal、ncm_web、ops、preview、roles、native、supabase、deploy/server、music-server、phone_mcp 的 1548 個 HTML、JavaScript、TypeScript 與 SQL 檔案，包含 163 份 HTML、142 個 OS 頁面。排除工具、第三方函式庫及建置產物。按檔案統計字面引用。註解與範本可能重複出現，動態路徑、執行中產生的介面及遠端資料表需要另行驗證。多處引用只代表共用或重複的候選，刪除前仍須逐個確認依賴。

| 檢查項目 | 不同名稱 | 跨檔案出現 |
|---|---:|---:|
| warmth.* 鍵名或前綴 | 681 | 259 |
| API 路徑或前綴 | 377 | 325 |
| 建表語句中的表名 | 304 | 12 |
| 常見介面函式名稱 | 11 | 11 |

## 路由、資料結構與狀態

找到 74 種前端路徑、528 種 HTTP 方法與路徑組合、306 種引擎與表名組合。JSON 索引另含直接讀寫、彈窗、手勢及設定入口的檔案與行號。路由參數名稱會正規化。重複建表須核對遷移版本與資料庫範圍。

| 重複候選 | 名稱 | 宣告或寫入位置 |
|---|---|---|
| 建表 | `PostgreSQL warmth_config` | [supabase/migrations/20261202_warmth_billing.sql#L195](../supabase/migrations/20261202_warmth_billing.sql#L195)、[supabase/migrations/20261204_warmth_identities.sql#L41](../supabase/migrations/20261204_warmth_identities.sql#L41)、[supabase/migrations/20261206_warmth_cloud_save.sql#L29](../supabase/migrations/20261206_warmth_cloud_save.sql#L29)、[supabase/migrations/20261226_warmth_ops_monitor_gifts.sql#L24](../supabase/migrations/20261226_warmth_ops_monitor_gifts.sql#L24)、[supabase/migrations/20261229_warmth_forum.sql#L31](../supabase/migrations/20261229_warmth_forum.sql#L31)、[supabase/migrations/20261230_warmth_market.sql#L29](../supabase/migrations/20261230_warmth_market.sql#L29) |
| 建表 | `PostgreSQL receipts` | [supabase/migrations/20270118_warmth_table.sql#L70](../supabase/migrations/20270118_warmth_table.sql#L70)、[supabase/migrations/20270123_warmth_festival.sql#L59](../supabase/migrations/20270123_warmth_festival.sql#L59)、[supabase/migrations/20270124_warmth_studio.sql#L84](../supabase/migrations/20270124_warmth_studio.sql#L84)、[supabase/migrations/20270316_warmth_echo.sql#L74](../supabase/migrations/20270316_warmth_echo.sql#L74) |
| 建表 | `PostgreSQL actions` | [supabase/migrations/20270120_warmth_air.sql#L57](../supabase/migrations/20270120_warmth_air.sql#L57)、[supabase/migrations/20270122_warmth_play.sql#L32](../supabase/migrations/20270122_warmth_play.sql#L32)、[supabase/migrations/20270127_warmth_casebook.sql#L53](../supabase/migrations/20270127_warmth_casebook.sql#L53) |
| 建表 | `PostgreSQL seats` | [supabase/migrations/20270126_warmth_isles.sql#L67](../supabase/migrations/20270126_warmth_isles.sql#L67)、[supabase/migrations/20270127_warmth_casebook.sql#L38](../supabase/migrations/20270127_warmth_casebook.sql#L38)、[supabase/migrations/20270316_warmth_echo.sql#L48](../supabase/migrations/20270316_warmth_echo.sql#L48) |
| 建表 | `PostgreSQL audience` | [supabase/migrations/20270120_warmth_air.sql#L29](../supabase/migrations/20270120_warmth_air.sql#L29)、[supabase/migrations/20270320_warmth_stages.sql#L22](../supabase/migrations/20270320_warmth_stages.sql#L22) |
| 建表 | `PostgreSQL editions` | [supabase/migrations/20270121_warmth_table_market.sql#L8](../supabase/migrations/20270121_warmth_table_market.sql#L8)、[supabase/migrations/20270130_warmth_sdk_editions.sql#L15](../supabase/migrations/20270130_warmth_sdk_editions.sql#L15) |
| 建表 | `PostgreSQL games` | [supabase/migrations/20270118_warmth_table.sql#L8](../supabase/migrations/20270118_warmth_table.sql#L8)、[supabase/migrations/20270122_warmth_play.sql#L9](../supabase/migrations/20270122_warmth_play.sql#L9) |
| 建表 | `PostgreSQL marks` | [supabase/migrations/20270201_warmth_studio_takes.sql#L32](../supabase/migrations/20270201_warmth_studio_takes.sql#L32)、[supabase/migrations/20270318_warmth_planets.sql#L29](../supabase/migrations/20270318_warmth_planets.sql#L29) |
| 建表 | `PostgreSQL passes` | [supabase/migrations/20270201_warmth_studio_takes.sql#L7](../supabase/migrations/20270201_warmth_studio_takes.sql#L7)、[supabase/migrations/20270202_warmth_coast.sql#L122](../supabase/migrations/20270202_warmth_coast.sql#L122) |
| 建表 | `PostgreSQL responses` | [supabase/migrations/20270123_warmth_festival.sql#L52](../supabase/migrations/20270123_warmth_festival.sql#L52)、[supabase/migrations/20270318_warmth_planets.sql#L22](../supabase/migrations/20270318_warmth_planets.sql#L22) |
| 儲存寫入 | `sessionStorage setItem warmth.charset.open` | [os/Mood.dc.html#L355](../os/Mood.dc.html#L355)、[os/char-plus.js#L121](../os/char-plus.js#L121)、[os/chat-menu.js#L218](../os/chat-menu.js#L218)、[os/hub-ui.js#L928](../os/hub-ui.js#L928)、[os/lifefile.js#L788](../os/lifefile.js#L788)、[os/me/friends.mjs#L437](../os/me/friends.mjs#L437)、[os/proactive.js#L503](../os/proactive.js#L503)、[os/recovery.js#L96](../os/recovery.js#L96)、[os/ta-phone.js#L1631](../os/ta-phone.js#L1631) |
| 儲存寫入 | `sessionStorage setItem wos.openConv` | [os/adapt/music.js#L1089](../os/adapt/music.js#L1089)、[os/island.js#L803](../os/island.js#L803)、[os/me/friends.mjs#L431](../os/me/friends.mjs#L431)、[os/notify-center.js#L624](../os/notify-center.js#L624)、[yw-device-android.js#L118](../yw-device-android.js#L118)、[yw-device-ios.js#L81](../yw-device-ios.js#L81)、[yw-device-web.js#L479](../yw-device-web.js#L479)、[yw-tutorial.js#L293](../yw-tutorial.js#L293) |
| 儲存寫入 | `sessionStorage setItem warmth.life.char` | [os/char-plus.js#L168](../os/char-plus.js#L168)、[os/chat-real.js#L147](../os/chat-real.js#L147)、[os/create.js#L2068](../os/create.js#L2068)、[os/hub-views.js#L703](../os/hub-views.js#L703)、[os/me/friends.mjs#L436](../os/me/friends.mjs#L436)、[os/memory-eyes.js#L385](../os/memory-eyes.js#L385)、[os/universe.js#L249](../os/universe.js#L249) |
| 儲存寫入 | `localStorage setItem warmth.wallpaper` | [os/Home.dc.html#L1516](../os/Home.dc.html#L1516)、[os/IconStudio.html#L250](../os/IconStudio.html#L250)、[os/Photos.dc.html#L335](../os/Photos.dc.html#L335)、[os/album.js#L1873](../os/album.js#L1873)、[os/gallery-archive.js#L968](../os/gallery-archive.js#L968)、[warmth-os.js#L1359](../warmth-os.js#L1359) |
| 儲存寫入 | `sessionStorage setItem an:open` | [os/classic/social.mjs#L363](../os/classic/social.mjs#L363)、[os/lifefile.js#L1191](../os/lifefile.js#L1191)、[os/me/profile.mjs#L260](../os/me/profile.mjs#L260)、[os/ta-phone.js#L1221](../os/ta-phone.js#L1221)、[os/todo-core.js#L414](../os/todo-core.js#L414)、[os/universe.js#L100](../os/universe.js#L100) |
| 儲存寫入 | `sessionStorage setItem warmth.intro.session` | [intro/index.html#L1234](../intro/index.html#L1234)、[os/amethyst.js#L270](../os/amethyst.js#L270)、[warmth-os.js#L377](../warmth-os.js#L377)、[warmth-os.js#L1151](../warmth-os.js#L1151)、[warmth-os.js#L1304](../warmth-os.js#L1304)、[warmth-os.js#L4742](../warmth-os.js#L4742) |
| 儲存寫入 | `sessionStorage setItem warmth.memory.char` | [os/char-plus.js#L145](../os/char-plus.js#L145)、[os/chat-menu.js#L1696](../os/chat-menu.js#L1696)、[os/create-edit.js#L1220](../os/create-edit.js#L1220)、[os/lifefile.js#L1468](../os/lifefile.js#L1468)、[os/memory.js#L489](../os/memory.js#L489) |
| 儲存寫入 | `localStorage setItem warmth.kb` | [os/Diary.dc.html#L789](../os/Diary.dc.html#L789)、[os/Keyboard.dc.html#L779](../os/Keyboard.dc.html#L779)、[os/Messages.dc.html#L638](../os/Messages.dc.html#L638)、[os/Moments.dc.html#L1282](../os/Moments.dc.html#L1282) |
| 儲存寫入 | `localStorage setItem warmth.notes` | [index.app.js#L40993](../index.app.js#L40993)、[index.app.js#L41028](../index.app.js#L41028)、[os/phone-agent.js#L469](../os/phone-agent.js#L469)、[yw-composer.js#L170](../yw-composer.js#L170) |
| 儲存寫入 | `sessionStorage setItem warmth.moments.compose` | [os/album.js#L1814](../os/album.js#L1814)、[os/camera.js#L467](../os/camera.js#L467)、[os/dp-app.js#L316](../os/dp-app.js#L316)、[os/hop.js#L972](../os/hop.js#L972) |
| 儲存寫入 | `sessionStorage setItem warmth.notes.open` | [os/angel/an-works.js#L167](../os/angel/an-works.js#L167)、[os/phone-agent.js#L366](../os/phone-agent.js#L366)、[os/workspace.js#L352](../os/workspace.js#L352)、[yw-cloud-save.js#L1571](../yw-cloud-save.js#L1571) |
| 儲存寫入 | `localStorage setItem warmth.chat.look` | [os/IconStudio.html#L256](../os/IconStudio.html#L256)、[os/IconStudio.html#L322](../os/IconStudio.html#L322)、[os/Main.dc.html#L2203](../os/Main.dc.html#L2203) |
| 儲存寫入 | `localStorage setItem warmth.chat.wallimg.` | [os/Main.dc.html#L2357](../os/Main.dc.html#L2357)、[os/Main.dc.html#L2372](../os/Main.dc.html#L2372)、[os/create.js#L1462](../os/create.js#L1462) |
| 儲存寫入 | `localStorage setItem warmth.fontfav` | [os/Music.dc.html#L1418](../os/Music.dc.html#L1418)、[os/Studio.dc.html#L699](../os/Studio.dc.html#L699)、[os/StudioPro.dc.html#L739](../os/StudioPro.dc.html#L739) |
| 儲存寫入 | `localStorage setItem warmth.home.widgets` | [os/Home.dc.html#L1309](../os/Home.dc.html#L1309)、[os/IconStudio.html#L328](../os/IconStudio.html#L328)、[os/album-studio.js#L723](../os/album-studio.js#L723) |
| 儲存寫入 | `sessionStorage setItem warmth.create.session` | [os/create.js#L2032](../os/create.js#L2032)、[os/create.js#L2193](../os/create.js#L2193)、[warmth-os.js#L533](../warmth-os.js#L533) |
| 儲存寫入 | `sessionStorage setItem warmth.gallery.char` | [os/gallery.js#L709](../os/gallery.js#L709)、[os/memory-eyes.js#L384](../os/memory-eyes.js#L384)、[os/memory.js#L554](../os/memory.js#L554) |
| 儲存寫入 | `sessionStorage setItem warmth.persona.char` | [os/char-plus.js#L153](../os/char-plus.js#L153)、[os/dream.js#L1717](../os/dream.js#L1717)、[os/persona.js#L98](../os/persona.js#L98) |
| 儲存寫入 | `sessionStorage setItem warmth.store.center` | [os/adapt/chat.js#L679](../os/adapt/chat.js#L679)、[os/chat-err.js#L97](../os/chat-err.js#L97)、[os/wx.js#L1376](../os/wx.js#L1376) |
| 儲存寫入 | `sessionStorage setItem yw.call.video` | [os/adapt/chat.js#L1620](../os/adapt/chat.js#L1620)、[os/adapters.js#L349](../os/adapters.js#L349)、[os/classic/shell.mjs#L1046](../os/classic/shell.mjs#L1046) |
| 儲存寫入 | `localStorage setItem warmth.ai.rev` | [os/ai.js#L169](../os/ai.js#L169)、[yw-official.js#L849](../yw-official.js#L849) |
| 儲存寫入 | `localStorage setItem warmth.boardgame.` | [os/bg-play.js#L35](../os/bg-play.js#L35)、[os/bg-table.js#L256](../os/bg-table.js#L256) |
| 儲存寫入 | `localStorage setItem warmth.coinlog` | [os/Main.dc.html#L1899](../os/Main.dc.html#L1899)、[os/Wallet.dc.html#L342](../os/Wallet.dc.html#L342) |
| 儲存寫入 | `localStorage setItem warmth.coins` | [os/Main.dc.html#L1899](../os/Main.dc.html#L1899)、[os/Wallet.dc.html#L342](../os/Wallet.dc.html#L342) |
| 儲存寫入 | `localStorage setItem warmth.gallery` | [os/gallery-atelier.js#L1896](../os/gallery-atelier.js#L1896)、[os/gallery.js#L84](../os/gallery.js#L84) |
| 儲存寫入 | `localStorage setItem warmth.gallery.halls` | [os/gallery-archive.js#L138](../os/gallery-archive.js#L138)、[os/gallery.js#L55](../os/gallery.js#L55) |
| 儲存寫入 | `localStorage setItem warmth.icons` | [os/icons.js#L563](../os/icons.js#L563)、[warmth-os.js#L1365](../warmth-os.js#L1365) |
| 儲存寫入 | `localStorage setItem warmth.profile` | [os/account.js#L298](../os/account.js#L298)、[os/me/profile.mjs#L185](../os/me/profile.mjs#L185) |
| 儲存寫入 | `sessionStorage setItem an:compose` | [os/files.mjs#L514](../os/files.mjs#L514)、[os/hop.js#L989](../os/hop.js#L989) |
| 儲存寫入 | `sessionStorage setItem warmth.applab.open` | [os/chat-docs.js#L53](../os/chat-docs.js#L53)、[os/files.mjs#L462](../os/files.mjs#L462) |
| 儲存寫入 | `sessionStorage setItem warmth.avatar.char` | [os/char-plus.js#L150](../os/char-plus.js#L150)、[os/stage/app.mjs#L507](../os/stage/app.mjs#L507) |
| 儲存寫入 | `sessionStorage setItem warmth.dream.char` | [os/char-plus.js#L159](../os/char-plus.js#L159)、[os/lifefile.js#L683](../os/lifefile.js#L683) |
| 儲存寫入 | `sessionStorage setItem warmth.files.open` | [os/chat-docs.js#L51](../os/chat-docs.js#L51)、[os/github.mjs#L408](../os/github.mjs#L408) |
| 儲存寫入 | `sessionStorage setItem warmth.life.tab` | [os/chat-real.js#L147](../os/chat-real.js#L147)、[os/memory-eyes.js#L385](../os/memory-eyes.js#L385) |
| 儲存寫入 | `sessionStorage setItem warmth.schedule.char` | [os/Home.dc.html#L1843](../os/Home.dc.html#L1843)、[os/char-plus.js#L166](../os/char-plus.js#L166) |
| 儲存寫入 | `sessionStorage setItem warmth.shadow.char` | [os/char-plus.js#L155](../os/char-plus.js#L155)、[os/shadow.js#L34](../os/shadow.js#L34) |
| 儲存寫入 | `sessionStorage setItem warmth.taphone.char` | [os/snoop-chat.js#L28](../os/snoop-chat.js#L28)、[os/ta-phone.js#L184](../os/ta-phone.js#L184) |
| 儲存寫入 | `sessionStorage setItem warmth.watch.char` | [os/chat-plus.js#L422](../os/chat-plus.js#L422)、[os/watch.js#L1718](../os/watch.js#L1718) |
| 儲存寫入 | `sessionStorage setItem yw.idn.rl` | [index.html#L396](../index.html#L396)、[yw-idn.js#L386](../yw-idn.js#L386) |

## 選單與手勢

共用動作註冊及程式呼叫涉及 19 份檔案。原生事件也可能僅用於阻止系統選單或處理繪圖手勢。

- `registerMenu` [os/Forum.dc.html#L725](../os/Forum.dc.html#L725)、[os/Moments.dc.html#L1665](../os/Moments.dc.html#L1665)、[os/NeonEntry.html#L20951](../os/NeonEntry.html#L20951)、[os/album.js#L2443](../os/album.js#L2443)、[os/angel/an-feed.js#L293](../os/angel/an-feed.js#L293)、[os/chat-fav-lite.js#L28](../os/chat-fav-lite.js#L28)、[os/chat-menu.js#L173](../os/chat-menu.js#L173)、[os/chat-menu.js#L181](../os/chat-menu.js#L181)、[os/context-menu.js#L4](../os/context-menu.js#L4)、[os/emoji.js#L265](../os/emoji.js#L265)、[os/group.js#L1451](../os/group.js#L1451)、[os/home-library.js#L514](../os/home-library.js#L514)、[os/home-library.js#L515](../os/home-library.js#L515)、[os/hub-ui.js#L1053](../os/hub-ui.js#L1053)、[os/link.js#L3364](../os/link.js#L3364)、[os/lumina/lumina.js#L9805](../os/lumina/lumina.js#L9805)、[os/lumina/lumina.js#L9806](../os/lumina/lumina.js#L9806)、[os/memory.js#L769](../os/memory.js#L769)、[os/quick-list.js#L126](../os/quick-list.js#L126)、[os/quick-list.js#L127](../os/quick-list.js#L127)、[os/quick-list.js#L128](../os/quick-list.js#L128)、[os/vn.js#L2701](../os/vn.js#L2701)、[os/world-studio.js#L470](../os/world-studio.js#L470)、[os/wx-manage.js#L226](../os/wx-manage.js#L226)
- `contextmenu` [os/Gashapon.html#L4107](../os/Gashapon.html#L4107)、[os/adapt/chat.js#L648](../os/adapt/chat.js#L648)、[os/chat-channels.js#L110](../os/chat-channels.js#L110)、[os/chat-menu.js#L251](../os/chat-menu.js#L251)、[os/chat-plus.js#L1661](../os/chat-plus.js#L1661)、[os/chat-taisho.js#L367](../os/chat-taisho.js#L367)、[os/classic/renderer.mjs#L1030](../os/classic/renderer.mjs#L1030)、[os/classic/renderer.mjs#L1244](../os/classic/renderer.mjs#L1244)、[os/classic/renderer.mjs#L5465](../os/classic/renderer.mjs#L5465)、[os/classic/renderer.mjs#L5587](../os/classic/renderer.mjs#L5587)、[os/classic/renderer.mjs#L5682](../os/classic/renderer.mjs#L5682)、[os/classic/renderer.mjs#L7377](../os/classic/renderer.mjs#L7377)、[os/classic/renderer.mjs#L7465](../os/classic/renderer.mjs#L7465)、[os/context-menu.js#L176](../os/context-menu.js#L176)、[os/context-menu.js#L188](../os/context-menu.js#L188)、[os/debate.js#L602](../os/debate.js#L602)、[os/dp-canvas.js#L1005](../os/dp-canvas.js#L1005)、[os/hop.js#L1277](../os/hop.js#L1277)、[os/island.js#L553](../os/island.js#L553)、[os/l2d.js#L1764](../os/l2d.js#L1764)、[os/lumina/lumina.js#L11251](../os/lumina/lumina.js#L11251)、[os/lumina/lumina.js#L11449](../os/lumina/lumina.js#L11449)、[os/lumina/lumina.js#L1906](../os/lumina/lumina.js#L1906)、[os/lumina/lumina.js#L2757](../os/lumina/lumina.js#L2757)、[os/lumina/lumina.js#L3527](../os/lumina/lumina.js#L3527)、[os/lumina/lumina.js#L3704](../os/lumina/lumina.js#L3704)、[os/lumina/lumina.js#L6150](../os/lumina/lumina.js#L6150)、[os/lumina/lumina.js#L6553](../os/lumina/lumina.js#L6553)、[os/lumina/lumina.js#L7575](../os/lumina/lumina.js#L7575)、[os/lumina/lumina.js#L938](../os/lumina/lumina.js#L938)、[os/me/hub.js#L325](../os/me/hub.js#L325)、[os/neon/mini-toast.js#L175](../os/neon/mini-toast.js#L175)、[os/onboarding/mini.mjs#L651](../os/onboarding/mini.mjs#L651)、[os/onboarding/sandbox.mjs#L296](../os/onboarding/sandbox.mjs#L296)、[os/phone-agent.js#L1093](../os/phone-agent.js#L1093)、[os/scenes/views.mjs#L19](../os/scenes/views.mjs#L19)、[os/scenes/views.mjs#L22](../os/scenes/views.mjs#L22)、[os/tycoon-app.js#L100](../os/tycoon-app.js#L100)、[os/w3d.js#L1529](../os/w3d.js#L1529)、[os/w3d.js#L1535](../os/w3d.js#L1535)、[os/weather-bottle/wb.js#L697](../os/weather-bottle/wb.js#L697)、[warmth-os.js#L444](../warmth-os.js#L444)、[yw-quick-core.js#L657](../yw-quick-core.js#L657)、[yw-quick.js#L898](../yw-quick.js#L898)
- `oncontextmenu` [os/classic/chat.mjs#L220](../os/classic/chat.mjs#L220)、[os/motion-center.js#L431](../os/motion-center.js#L431)、[os/motion-center.js#L649](../os/motion-center.js#L649)、[os/onboarding/app.mjs#L1335](../os/onboarding/app.mjs#L1335)
- `openMenuFor` [os/context-menu.js#L15](../os/context-menu.js#L15)、[os/home-library.js#L518](../os/home-library.js#L518)、[os/link.js#L3368](../os/link.js#L3368)、[os/lumina/lumina.js#L9813](../os/lumina/lumina.js#L9813)、[os/wx-manage.js#L234](../os/wx-manage.js#L234)

## 外殼轉址

| 舊名稱 | 目前入口 |
|---|---|
| MCP | [os/Connect.html](../os/Connect.html) |
| Eats | [os/Connect.html#food](../os/Connect.html#food) |
| Photos | [os/Album.html](../os/Album.html) |
| NeonCity | [os/NeonEntry.html](../os/NeonEntry.html) |
| AppLab | [os/Market.html](../os/Market.html) |
| Me | [os/Settings.dc.html](../os/Settings.dc.html) |

## 檔名與腳本相依

外殼組合的頁面檔名、合併入口的目標與 HTML 直接引用的本機腳本均有對應檔案。

## 共用設定

偵測到 54 個含設定鍵、設定頁引用、共用服務或 data-wos 入口標記的檔案。

- 設定頁、短信、網頁通知、來電與主動聯繫共用 [preferences.js](../os/preferences.js)。本機以 warmth.settings 的欄位為準，流暢優先仍由 warmth.lowpower 提供。私下聊天以後端 aiChats 的回應為準。
- 舊短信偏好只補入缺少的欄位。來電及短信沿用同一套跨午夜時間判斷。網頁推播另保留裝置的預覽同意設定。

## 已整合的共用元件

下列腳本使用 [bridge.js](../os/bridge.js) 的共用介面。檢查頁面中的腳本排列順序，動態載入與實際執行順序另以 [瀏覽器測試](../tools/check/shared-ui.e2e.mjs) 驗證。

- WOS.ui.notice（11） [os/academy.js](../os/academy.js)、[os/alts.js](../os/alts.js)、[os/connect.js](../os/connect.js)、[os/creator.js](../os/creator.js)、[os/feedback.js](../os/feedback.js)、[os/guide.js](../os/guide.js)、[os/memory.js](../os/memory.js)、[os/persona.js](../os/persona.js)、[os/proactive.js](../os/proactive.js)、[os/shadow.js](../os/shadow.js)、[os/watch.js](../os/watch.js)
- WOS.ui.sheet（5） [os/academy.js](../os/academy.js)、[os/bubble-lab.js](../os/bubble-lab.js)、[os/hub-ui.js](../os/hub-ui.js)、[os/look-slots.js](../os/look-slots.js)、[os/me/friends.mjs](../os/me/friends.mjs)
- WOS.ui.dialog（7） [os/agenda-widget.js](../os/agenda-widget.js)、[os/character-theme.js](../os/character-theme.js)、[os/notes/dialog.mjs](../os/notes/dialog.mjs)、[os/recovery.js](../os/recovery.js)、[os/soul-day.js](../os/soul-day.js)、[os/universe.js](../os/universe.js)、[os/world-studio.js](../os/world-studio.js)
- WOS.ui.button（3） [os/character-theme.js](../os/character-theme.js)、[os/space-start.js](../os/space-start.js)、[os/world-studio.js](../os/world-studio.js)
- WOS.ui.field（1） [os/chat-menu.js](../os/chat-menu.js)
- WOS.ui.loading（3） [os/group.js](../os/group.js)、[os/hub-ui.js](../os/hub-ui.js)、[os/world-studio.js](../os/world-studio.js)
- WOS.ui.roleCard（1） [os/hub-ui.js](../os/hub-ui.js)
- WOS.ui.list（2） [os/recovery.js](../os/recovery.js)、[os/world-studio.js](../os/world-studio.js)
- WOS.ui.voiceBar（1） [os/voice-skin.js](../os/voice-skin.js)

## 共用與重複候選

下表依引用檔案數列出常見候選。JSON 索引包含完整位置清單。

| 種類 | 名稱 | 檔案數 | 前三處引用 |
|---|---|---:|---|
| 設定 | `warmth.lang` | 42 | index.app.js、index.html、os/Abyss.html |
| 設定 | `warmth.lowpower` | 38 | index.html、os/Forum.dc.html、os/Moments.dc.html |
| 設定 | `warmth.ui.tone` | 24 | index.html、os/Home.dc.html、os/IconStudio.html |
| 設定 | `warmth.wallpaper` | 18 | os/Home.dc.html、os/IconStudio.html、os/Photos.dc.html |
| 設定 | `warmth.chat.look` | 16 | os/IconStudio.html、os/Main.dc.html、os/Studio.dc.html |
| 設定 | `warmth.intro.settings` | 16 | index.html、intro/index.html、os/Abyss.html |
| 設定 | `warmth.ai.rev` | 12 | os/abyss-bridge.js、os/adapt/chat.js、os/adapt/settings.js |
| 設定 | `warmth.moments` | 12 | os/Components.dc.html、os/Diary.dc.html、os/Favorites.html |
| 設定 | `warmth.coins` | 11 | os/Closet.dc.html、os/Components.dc.html、os/Home.dc.html |
| 設定 | `warmth.neon.save` | 11 | os/Arrival.dc.html、os/Components.dc.html、os/Diary.dc.html |
| API | `/api/characters` | 103 | index.app.js、os/Forum.dc.html、os/Mood.dc.html |
| API | `/api/characters/` | 73 | index.app.js、os/Mood.dc.html、os/Read.html |
| API | `/api/conversations/` | 63 | index.app.js、os/Read.html、os/adapt/chat.js |
| API | `/api/ai/design` | 47 | index.app.js、os/Forum.dc.html、os/academy.js |
| API | `/api/providers` | 41 | index.app.js、os/Forum.dc.html、os/Read.html |
| API | `/api/conversations` | 38 | index.app.js、os/Read.html、os/adapt/chat.js |
| API | `/api/upload` | 29 | index.app.js、os/album.js、os/angel/an-space.js |
| API | `/api/messages/` | 17 | index.app.js、os/adapters.js、os/chat-channels.js |
| API | `/api/tts` | 17 | index.app.js、os/Favorites.html、os/angel/an-fm.js |
| API | `/api/home/summary` | 16 | index.app.js、os/adapt/chat.js、os/amethyst.js |
| 資料表 | `warmth_config` | 6 | supabase/migrations/20261202_warmth_billing.sql、supabase/migrations/20261204_warmth_identities.sql、supabase/migrations/20261206_warmth_cloud_save.sql |
| 資料表 | `receipts` | 4 | supabase/migrations/20270118_warmth_table.sql、supabase/migrations/20270123_warmth_festival.sql、supabase/migrations/20270124_warmth_studio.sql |
| 資料表 | `actions` | 3 | supabase/migrations/20270120_warmth_air.sql、supabase/migrations/20270122_warmth_play.sql、supabase/migrations/20270127_warmth_casebook.sql |
| 資料表 | `seats` | 3 | supabase/migrations/20270126_warmth_isles.sql、supabase/migrations/20270127_warmth_casebook.sql、supabase/migrations/20270316_warmth_echo.sql |
| 資料表 | `audience` | 2 | supabase/migrations/20270120_warmth_air.sql、supabase/migrations/20270320_warmth_stages.sql |
| 資料表 | `editions` | 2 | supabase/migrations/20270121_warmth_table_market.sql、supabase/migrations/20270130_warmth_sdk_editions.sql |
| 資料表 | `games` | 2 | supabase/migrations/20270118_warmth_table.sql、supabase/migrations/20270122_warmth_play.sql |
| 資料表 | `jobs` | 2 | index.app.js、supabase/functions/oc-studio/persistence.ts |
| 資料表 | `marks` | 2 | supabase/migrations/20270201_warmth_studio_takes.sql、supabase/migrations/20270318_warmth_planets.sql |
| 資料表 | `passes` | 2 | supabase/migrations/20270201_warmth_studio_takes.sql、supabase/migrations/20270202_warmth_coast.sql |
| 同名介面函式 | `toast` | 98 | ncm_web/index.html、oc-studio/common.js、ops/ops.js |
| 同名介面函式 | `sheet` | 45 | os/Read.html、os/album.js、os/alts.js |
| 同名介面函式 | `toggle` | 22 | ncm_web/index.html、oc-studio/pro/dock.js、os/Percept.html |
| 同名介面函式 | `button` | 17 | os/agenda-browser.mjs、os/agenda-import-panel.mjs、os/agenda-sheet.mjs |
| 同名介面函式 | `menu` | 11 | os/bg-play.js、os/bgw-app.js、os/connect.js |
| 同名介面函式 | `input` | 9 | os/agenda-browser.mjs、os/bgw-app.js、os/link-book-panel.mjs |
| 同名介面函式 | `btn` | 7 | os/bg-play.js、os/chat-chapters.js、os/farm-ui.js |
| 同名介面函式 | `dialog` | 5 | os/air/app.mjs、os/developer/app.mjs、os/modules/app.mjs |
| 同名介面函式 | `modal` | 4 | oc-studio/common.js、os/GameCreator.html、os/hub-ui.js |
| 同名介面函式 | `charCard` | 3 | os/create.js、os/debate.js、os/trpg.js |

## 頁面與組件線索

引用數為有此檔名字串的檔案數，包含預載清單。組件數為頁面及直接載入的本機腳本中符合語法的次數。同一腳本會出現在多個頁面，不能將各行相加當成實例數。

| 頁面 | 引用 | 腳本 | 按鈕 | 輸入 | 選單與彈窗 | 列表 | 載入 | 語音 | 角色卡 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [AI](../os/AI.html) | 30 | 4 | 47 | 13 | 7 | 0 | 1 | 1 | 0 |
| [Abyss](../os/Abyss.html) | 6 | 4 | 56 | 9 | 2 | 2 | 3 | 0 | 0 |
| [Academy](../os/Academy.html) | 8 | 6 | 86 | 12 | 1 | 3 | 0 | 1 | 0 |
| [Account](../os/Account.dc.html) | 1 | 3 | 23 | 9 | 6 | 4 | 6 | 1 | 0 |
| [Agent](../os/Agent.html) | 5 | 3 | 14 | 8 | 3 | 0 | 0 | 1 | 0 |
| [Air](../os/Air.html) | 6 | 5 | 3 | 4 | 3 | 0 | 0 | 1 | 0 |
| [Album](../os/Album.html) | 9 | 9 | 221 | 30 | 11 | 1 | 1 | 1 | 0 |
| [Alts](../os/Alts.html) | 2 | 4 | 37 | 5 | 3 | 0 | 1 | 1 | 0 |
| [Amethyst](../os/Amethyst.html) | 1 | 3 | 13 | 0 | 4 | 1 | 0 | 0 | 0 |
| [Angel](../os/Angel.html) | 14 | 13 | 270 | 38 | 11 | 9 | 6 | 4 | 0 |
| [Anima](../os/Anima.html) | 4 | 7 | 154 | 67 | 3 | 0 | 0 | 1 | 0 |
| [AppLab](../os/AppLab.html) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Arrival](../os/Arrival.dc.html) | 5 | 6 | 140 | 6 | 4 | 82 | 0 | 1 | 0 |
| [Atlas](../os/Atlas.html) | 4 | 3 | 23 | 1 | 3 | 0 | 0 | 1 | 0 |
| [Avatar](../os/Avatar.html) | 5 | 6 | 52 | 21 | 8 | 3 | 1 | 1 | 0 |
| [Beta](../os/Beta.html) | 2 | 4 | 14 | 2 | 1 | 3 | 0 | 1 | 0 |
| [Blocklist](../os/Blocklist.html) | 2 | 5 | 21 | 3 | 4 | 1 | 1 | 1 | 0 |
| [Bluu](../os/Bluu.html) | 4 | 3 | 7 | 1 | 1 | 0 | 0 | 1 | 0 |
| [BoardClub](../os/BoardClub.html) | 1 | 24 | 75 | 4 | 11 | 22 | 1 | 1 | 0 |
| [BoardWorkshop](../os/BoardWorkshop.html) | 3 | 22 | 153 | 59 | 13 | 32 | 1 | 1 | 0 |
| [Buddy](../os/Buddy.html) | 2 | 3 | 40 | 4 | 3 | 0 | 0 | 1 | 0 |
| [Camera](../os/Camera.html) | 3 | 3 | 22 | 3 | 5 | 0 | 1 | 1 | 0 |
| [CardClub](../os/CardClub.html) | 2 | 9 | 64 | 8 | 5 | 2 | 0 | 1 | 0 |
| [CatPanic](../os/CatPanic.html) | 2 | 9 | 79 | 10 | 3 | 5 | 0 | 1 | 0 |
| [ChessClub](../os/ChessClub.html) | 2 | 10 | 70 | 3 | 1 | 2 | 1 | 1 | 0 |
| [Chizu](../os/Chizu.html) | 9 | 4 | 7 | 2 | 1 | 1 | 0 | 1 | 0 |
| [Clock](../os/Clock.dc.html) | 9 | 11 | 38 | 3 | 4 | 15 | 1 | 1 | 0 |
| [Closet](../os/Closet.dc.html) | 10 | 7 | 169 | 19 | 5 | 97 | 2 | 1 | 0 |
| [Components](../os/Components.dc.html) | 1 | 7 | 202 | 31 | 4 | 204 | 0 | 1 | 0 |
| [Connect](../os/Connect.html) | 18 | 10 | 159 | 58 | 3 | 9 | 1 | 1 | 0 |
| [Couple](../os/Couple.html) | 5 | 5 | 87 | 20 | 3 | 9 | 2 | 1 | 0 |
| [Create](../os/Create.html) | 19 | 17 | 198 | 51 | 19 | 4 | 20 | 1 | 0 |
| [Creator](../os/Creator.html) | 2 | 6 | 11 | 6 | 1 | 0 | 1 | 1 | 0 |
| [Cycle](../os/Cycle.dc.html) | 9 | 5 | 107 | 21 | 6 | 6 | 0 | 1 | 0 |
| [Debate](../os/Debate.html) | 3 | 9 | 152 | 22 | 3 | 26 | 0 | 1 | 0 |
| [Developer](../os/Developer.html) | 5 | 8 | 7 | 8 | 3 | 0 | 0 | 1 | 0 |
| [Device](../os/Device.html) | 9 | 3 | 39 | 8 | 3 | 9 | 1 | 1 | 0 |
| [Diary](../os/Diary.dc.html) | 8 | 8 | 158 | 17 | 23 | 66 | 1 | 1 | 0 |
| [DrawParty](../os/DrawParty.html) | 4 | 24 | 194 | 30 | 14 | 9 | 0 | 1 | 0 |
| [Dream](../os/Dream.html) | 5 | 5 | 116 | 11 | 5 | 0 | 2 | 1 | 0 |
| [Eats](../os/Eats.html) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [EternalNight](../os/EternalNight.html) | 1 | 9 | 68 | 6 | 6 | 10 | 0 | 1 | 0 |
| [Farm](../os/Farm.html) | 1 | 11 | 3 | 1 | 5 | 0 | 0 | 1 | 0 |
| [Favorites](../os/Favorites.html) | 9 | 14 | 41 | 24 | 16 | 0 | 0 | 1 | 0 |
| [Feedback](../os/Feedback.html) | 5 | 3 | 14 | 5 | 2 | 0 | 0 | 1 | 0 |
| [Files](../os/Files.html) | 12 | 4 | 10 | 11 | 6 | 0 | 0 | 1 | 0 |
| [FirstChat](../os/FirstChat.dc.html) | 4 | 7 | 10 | 2 | 1 | 1 | 0 | 1 | 0 |
| [Flow](../os/Flow.html) | 10 | 7 | 9 | 4 | 4 | 0 | 1 | 1 | 0 |
| [Forum](../os/Forum.dc.html) | 5 | 10 | 60 | 6 | 7 | 22 | 0 | 1 | 0 |
| [Frames](../os/Frames.html) | 3 | 8 | 92 | 23 | 4 | 0 | 0 | 1 | 0 |
| [Gallery](../os/Gallery.html) | 4 | 13 | 175 | 23 | 9 | 11 | 0 | 1 | 0 |
| [GameCreator](../os/GameCreator.html) | 3 | 3 | 198 | 110 | 3 | 1 | 0 | 1 | 0 |
| [Games](../os/Games.html) | 7 | 3 | 14 | 1 | 1 | 1 | 0 | 1 | 0 |
| [Gashapon](../os/Gashapon.html) | 5 | 1 | 81 | 24 | 5 | 1 | 0 | 0 | 0 |
| [Gifts](../os/Gifts.html) | 5 | 3 | 21 | 6 | 3 | 1 | 0 | 1 | 0 |
| [GitHub](../os/GitHub.html) | 5 | 5 | 13 | 15 | 3 | 2 | 0 | 1 | 0 |
| [Group](../os/Group.html) | 4 | 20 | 261 | 57 | 17 | 5 | 2 | 1 | 0 |
| [GroupCall](../os/GroupCall.html) | 2 | 6 | 36 | 3 | 3 | 2 | 0 | 1 | 0 |
| [Guide](../os/Guide.html) | 1 | 3 | 13 | 1 | 1 | 0 | 0 | 1 | 0 |
| [HeartPanic](../os/HeartPanic.html) | 1 | 7 | 43 | 5 | 2 | 4 | 0 | 1 | 0 |
| [Help](../os/Help.html) | 2 | 4 | 29 | 3 | 4 | 6 | 0 | 1 | 0 |
| [Home](../os/Home.dc.html) | 30 | 15 | 131 | 19 | 11 | 69 | 1 | 1 | 0 |
| [Hop](../os/Hop.html) | 2 | 7 | 75 | 10 | 4 | 9 | 0 | 2 | 0 |
| [IconStudio](../os/IconStudio.html) | 5 | 5 | 37 | 6 | 5 | 0 | 0 | 1 | 0 |
| [Identity](../os/Identity.html) | 4 | 3 | 48 | 13 | 3 | 2 | 7 | 1 | 0 |
| [Keyboard](../os/Keyboard.dc.html) | 1 | 7 | 132 | 19 | 11 | 50 | 1 | 1 | 0 |
| [Letters](../os/Letters.dc.html) | 11 | 7 | 32 | 3 | 2 | 8 | 0 | 1 | 0 |
| [LiarManor](../os/LiarManor.html) | 1 | 7 | 66 | 3 | 2 | 6 | 1 | 1 | 0 |
| [Library](../os/Library.html) | 7 | 12 | 193 | 38 | 10 | 7 | 1 | 1 | 1 |
| [LifeFile](../os/LifeFile.html) | 10 | 5 | 58 | 4 | 5 | 22 | 0 | 1 | 0 |
| [Link](../os/Link.html) | 5 | 12 | 57 | 3 | 7 | 0 | 1 | 1 | 0 |
| [LockScreen](../os/LockScreen.html) | 3 | 4 | 40 | 7 | 4 | 4 | 0 | 1 | 0 |
| [MCP](../os/MCP.html) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Main](../os/Main.dc.html) | 37 | 15 | 276 | 17 | 29 | 59 | 2 | 1 | 0 |
| [Manor](../os/Manor.html) | 3 | 3 | 10 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Market](../os/Market.html) | 17 | 19 | 127 | 31 | 5 | 4 | 1 | 1 | 0 |
| [Me](../os/Me.dc.html) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [MemFile](../os/MemFile.html) | 6 | 5 | 49 | 7 | 3 | 7 | 0 | 1 | 0 |
| [Memory](../os/Memory.html) | 16 | 10 | 132 | 35 | 15 | 10 | 1 | 1 | 0 |
| [Messages](../os/Messages.dc.html) | 5 | 13 | 123 | 8 | 8 | 45 | 1 | 1 | 0 |
| [Modules](../os/Modules.html) | 4 | 6 | 3 | 1 | 3 | 0 | 0 | 1 | 0 |
| [Moments](../os/Moments.dc.html) | 12 | 18 | 410 | 23 | 41 | 115 | 1 | 1 | 0 |
| [Mood](../os/Mood.dc.html) | 8 | 9 | 16 | 2 | 1 | 3 | 0 | 1 | 0 |
| [Motion](../os/Motion.html) | 2 | 6 | 31 | 4 | 3 | 0 | 0 | 1 | 0 |
| [Music](../os/Music.dc.html) | 18 | 17 | 232 | 35 | 4 | 67 | 0 | 12 | 0 |
| [MyApp](../os/MyApp.html) | 6 | 7 | 11 | 1 | 2 | 0 | 0 | 1 | 0 |
| [Mystery](../os/Mystery.html) | 2 | 16 | 181 | 36 | 8 | 21 | 0 | 1 | 0 |
| [NeonCity](../os/NeonCity.dc.html) | 9 | 17 | 174 | 9 | 7 | 128 | 0 | 1 | 0 |
| [NeonEntry](../os/NeonEntry.html) | 3 | 39 | 162 | 21 | 22 | 9 | 0 | 0 | 0 |
| [Nocturne](../os/Nocturne.html) | 4 | 5 | 30 | 4 | 3 | 0 | 0 | 2 | 0 |
| [Notes](../os/Notes.dc.html) | 10 | 8 | 199 | 25 | 8 | 76 | 0 | 1 | 0 |
| [OST](../os/OST.html) | 4 | 3 | 17 | 4 | 3 | 0 | 1 | 1 | 0 |
| [Onboarding](../os/Onboarding.dc.html) | 4 | 3 | 6 | 3 | 3 | 0 | 0 | 1 | 0 |
| [Paint](../os/Paint.html) | 8 | 6 | 215 | 161 | 35 | 2 | 0 | 1 | 0 |
| [Pay](../os/Pay.html) | 8 | 4 | 103 | 29 | 12 | 1 | 0 | 1 | 0 |
| [Percept](../os/Percept.html) | 5 | 4 | 38 | 6 | 6 | 0 | 3 | 1 | 0 |
| [Persona](../os/Persona.html) | 3 | 5 | 94 | 25 | 11 | 2 | 0 | 1 | 0 |
| [Pet](../os/Pet.html) | 9 | 8 | 74 | 13 | 3 | 4 | 0 | 1 | 0 |
| [PetMaker](../os/PetMaker.html) | 1 | 8 | 42 | 9 | 4 | 0 | 0 | 1 | 0 |
| [PhoneAgent](../os/PhoneAgent.html) | 8 | 4 | 29 | 14 | 3 | 7 | 2 | 1 | 0 |
| [Photos](../os/Photos.dc.html) | 5 | 7 | 21 | 1 | 3 | 8 | 0 | 1 | 0 |
| [Proactive](../os/Proactive.html) | 9 | 4 | 18 | 6 | 1 | 1 | 2 | 1 | 0 |
| [Read](../os/Read.html) | 6 | 4 | 38 | 6 | 1 | 0 | 0 | 1 | 0 |
| [RoundTable](../os/RoundTable.html) | 2 | 8 | 86 | 7 | 3 | 12 | 1 | 1 | 0 |
| [Schedule](../os/Schedule.html) | 4 | 3 | 24 | 3 | 4 | 1 | 0 | 1 | 0 |
| [Settings](../os/Settings.dc.html) | 22 | 22 | 118 | 16 | 21 | 24 | 4 | 1 | 0 |
| [Shadow](../os/Shadow.html) | 2 | 5 | 32 | 7 | 8 | 2 | 1 | 1 | 0 |
| [Shortcuts](../os/Shortcuts.html) | 4 | 3 | 22 | 5 | 1 | 8 | 1 | 1 | 0 |
| [Sing](../os/Sing.html) | 3 | 4 | 18 | 8 | 4 | 3 | 2 | 1 | 0 |
| [SingLab](../os/SingLab.html) | 3 | 3 | 30 | 6 | 3 | 4 | 0 | 3 | 0 |
| [Social](../os/Social.html) | 7 | 4 | 4 | 1 | 3 | 0 | 1 | 1 | 0 |
| [Space](../os/Space.html) | 3 | 4 | 17 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Stage](../os/Stage.html) | 8 | 7 | 4 | 2 | 16 | 0 | 1 | 1 | 0 |
| [Store](../os/Store.html) | 19 | 12 | 89 | 5 | 3 | 8 | 2 | 1 | 0 |
| [Studio](../os/Studio.dc.html) | 12 | 10 | 123 | 15 | 4 | 74 | 0 | 1 | 0 |
| [StudioPro](../os/StudioPro.dc.html) | 0 | 9 | 192 | 30 | 2 | 100 | 0 | 1 | 0 |
| [TaPhone](../os/TaPhone.html) | 4 | 3 | 76 | 5 | 1 | 20 | 2 | 1 | 0 |
| [Table](../os/Table.html) | 7 | 7 | 3 | 1 | 3 | 0 | 0 | 1 | 0 |
| [TimeLab](../os/TimeLab.html) | 7 | 12 | 264 | 49 | 20 | 1 | 1 | 1 | 0 |
| [Travel](../os/Travel.html) | 3 | 4 | 25 | 2 | 2 | 1 | 0 | 1 | 0 |
| [TrpgClub](../os/TrpgClub.html) | 6 | 7 | 125 | 22 | 7 | 5 | 0 | 1 | 0 |
| [Tycoon](../os/Tycoon.html) | 5 | 8 | 56 | 12 | 2 | 10 | 0 | 0 | 0 |
| [Undercover](../os/Undercover.html) | 2 | 10 | 56 | 16 | 3 | 5 | 0 | 1 | 0 |
| [Universe](../os/Universe.html) | 4 | 5 | 7 | 2 | 6 | 0 | 1 | 1 | 0 |
| [Voice](../os/Voice.html) | 14 | 8 | 95 | 24 | 6 | 1 | 3 | 1 | 0 |
| [Wallet](../os/Wallet.dc.html) | 12 | 6 | 20 | 3 | 3 | 18 | 1 | 1 | 0 |
| [Wander](../os/Wander.html) | 2 | 7 | 64 | 3 | 1 | 0 | 0 | 1 | 0 |
| [Watch](../os/Watch.html) | 9 | 3 | 46 | 7 | 3 | 0 | 0 | 1 | 0 |
| [Weather](../os/Weather.html) | 4 | 8 | 43 | 2 | 5 | 2 | 3 | 1 | 0 |
| [Werewolf](../os/Werewolf.html) | 5 | 7 | 58 | 8 | 3 | 3 | 0 | 1 | 0 |
| [Widgets](../os/Widgets.html) | 5 | 5 | 6 | 3 | 3 | 0 | 0 | 1 | 0 |
| [Workspace](../os/Workspace.html) | 4 | 6 | 42 | 4 | 8 | 15 | 1 | 1 | 0 |
| [WorldBook](../os/WorldBook.html) | 5 | 5 | 7 | 14 | 10 | 0 | 0 | 1 | 0 |
| [XiangqiClub](../os/XiangqiClub.html) | 1 | 10 | 85 | 4 | 1 | 2 | 1 | 1 | 0 |
| [avatar-stage](../os/avatar-stage.html) | 6 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [bg-cards-demo](../os/bg-cards-demo.html) | 0 | 5 | 18 | 1 | 5 | 1 | 0 | 1 | 0 |
| [bg-mini-demo](../os/bg-mini-demo.html) | 0 | 4 | 40 | 1 | 5 | 1 | 0 | 1 | 0 |
| [bg-play-demo](../os/bg-play-demo.html) | 0 | 19 | 40 | 3 | 9 | 10 | 1 | 1 | 0 |
| [bg-style](../os/bg-style.html) | 0 | 5 | 24 | 2 | 7 | 2 | 0 | 1 | 0 |
| [mystery-3d-demo](../os/mystery-3d-demo.html) | 0 | 3 | 7 | 1 | 1 | 0 | 0 | 1 | 0 |
| [w3d-demo](../os/w3d-demo.html) | 0 | 2 | 8 | 1 | 1 | 0 | 0 | 1 | 0 |
| [w3d-tabletop-demo](../os/w3d-tabletop-demo.html) | 0 | 3 | 7 | 1 | 1 | 0 | 0 | 1 | 0 |
