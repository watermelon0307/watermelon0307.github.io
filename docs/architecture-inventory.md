# 餘溫頁面與設定入口盤點

在專案根目錄執行 `node tools/check/architecture.mjs --check` 檢查這份表格。新增頁面後執行 `node tools/check/architecture.mjs --write-routes` 會同步外殼、獨立開頁的檔名清單與本表。加上 `--json` 可取得每個檔案的完整靜態索引。

## 範圍

掃描根目錄、os、oc-studio、theme-studio、cyber-life-neon-city、design-system、intro、legal、ncm_web、ops、preview、roles、native、supabase、deploy/server、music-server、phone_mcp 的 2027 個 HTML、JavaScript、TypeScript 與 SQL 檔案，包含 169 份 HTML、148 個 OS 頁面。排除工具、第三方函式庫及建置產物。按檔案統計字面引用。註解與範本可能重複出現，動態路徑、執行中產生的介面及遠端資料表需要另行驗證。多處引用只代表共用或重複的候選，刪除前仍須逐個確認依賴。

| 檢查項目 | 不同名稱 | 跨檔案出現 |
|---|---:|---:|
| warmth.* 鍵名或前綴 | 695 | 241 |
| API 路徑或前綴 | 404 | 277 |
| 建表語句中的表名 | 399 | 8 |
| 常見介面函式名稱 | 11 | 11 |

## 路由、資料結構與狀態

找到 60 種前端路徑、519 種 HTTP 方法與路徑組合、400 種引擎與表名組合。JSON 索引另含直接讀寫、彈窗、手勢及設定入口的檔案與行號。路由參數名稱會正規化。重複建表須核對遷移版本與資料庫範圍。

| 重複候選 | 名稱 | 宣告或寫入位置 |
|---|---|---|
| 建表 | `PostgreSQL warmth_config` | [supabase/migrations/20261202_warmth_billing.sql#L195](../supabase/migrations/20261202_warmth_billing.sql#L195)、[supabase/migrations/20261204_warmth_identities.sql#L41](../supabase/migrations/20261204_warmth_identities.sql#L41)、[supabase/migrations/20261206_warmth_cloud_save.sql#L29](../supabase/migrations/20261206_warmth_cloud_save.sql#L29)、[supabase/migrations/20261226_warmth_ops_monitor_gifts.sql#L24](../supabase/migrations/20261226_warmth_ops_monitor_gifts.sql#L24)、[supabase/migrations/20261229_warmth_forum.sql#L31](../supabase/migrations/20261229_warmth_forum.sql#L31)、[supabase/migrations/20261230_warmth_market.sql#L29](../supabase/migrations/20261230_warmth_market.sql#L29) |
| 建表 | `PostgreSQL actions` | [supabase/migrations/20270120_warmth_air.sql#L57](../supabase/migrations/20270120_warmth_air.sql#L57)、[supabase/migrations/20270122_warmth_play.sql#L32](../supabase/migrations/20270122_warmth_play.sql#L32)、[supabase/migrations/20270127_warmth_casebook.sql#L53](../supabase/migrations/20270127_warmth_casebook.sql#L53) |
| 建表 | `PostgreSQL receipts` | [supabase/migrations/20270118_warmth_table.sql#L70](../supabase/migrations/20270118_warmth_table.sql#L70)、[supabase/migrations/20270123_warmth_festival.sql#L59](../supabase/migrations/20270123_warmth_festival.sql#L59)、[supabase/migrations/20270124_warmth_studio.sql#L84](../supabase/migrations/20270124_warmth_studio.sql#L84) |
| 建表 | `PostgreSQL editions` | [supabase/migrations/20270121_warmth_table_market.sql#L8](../supabase/migrations/20270121_warmth_table_market.sql#L8)、[supabase/migrations/20270130_warmth_sdk_editions.sql#L15](../supabase/migrations/20270130_warmth_sdk_editions.sql#L15) |
| 建表 | `PostgreSQL games` | [supabase/migrations/20270118_warmth_table.sql#L8](../supabase/migrations/20270118_warmth_table.sql#L8)、[supabase/migrations/20270122_warmth_play.sql#L9](../supabase/migrations/20270122_warmth_play.sql#L9) |
| 建表 | `PostgreSQL passes` | [supabase/migrations/20270201_warmth_studio_takes.sql#L7](../supabase/migrations/20270201_warmth_studio_takes.sql#L7)、[supabase/migrations/20270202_warmth_coast.sql#L122](../supabase/migrations/20270202_warmth_coast.sql#L122) |
| 建表 | `PostgreSQL seats` | [supabase/migrations/20270126_warmth_isles.sql#L67](../supabase/migrations/20270126_warmth_isles.sql#L67)、[supabase/migrations/20270127_warmth_casebook.sql#L38](../supabase/migrations/20270127_warmth_casebook.sql#L38) |
| 儲存寫入 | `sessionStorage setItem warmth.charset.open` | [os/Mood.dc.html#L356](../os/Mood.dc.html#L356)、[os/char-plus.js#L75](../os/char-plus.js#L75)、[os/chat-menu.js#L213](../os/chat-menu.js#L213)、[os/hub-ui.js#L784](../os/hub-ui.js#L784)、[os/lifefile.js#L747](../os/lifefile.js#L747)、[os/proactive.js#L506](../os/proactive.js#L506)、[os/recovery.js#L96](../os/recovery.js#L96)、[os/ta-phone.js#L1626](../os/ta-phone.js#L1626) |
| 儲存寫入 | `sessionStorage setItem wos.openConv` | [os/adapters.js#L1991](../os/adapters.js#L1991)、[os/island.js#L732](../os/island.js#L732)、[os/notify-center.js#L306](../os/notify-center.js#L306)、[yw-device-android.js#L110](../yw-device-android.js#L110)、[yw-device-ios.js#L81](../yw-device-ios.js#L81)、[yw-device-web.js#L484](../yw-device-web.js#L484)、[yw-tutorial.js#L211](../yw-tutorial.js#L211) |
| 儲存寫入 | `localStorage setItem warmth.wallpaper` | [os/Home.dc.html#L2004](../os/Home.dc.html#L2004)、[os/IconStudio.html#L248](../os/IconStudio.html#L248)、[os/Photos.dc.html#L335](../os/Photos.dc.html#L335)、[os/album.js#L1711](../os/album.js#L1711)、[os/gallery-archive.js#L465](../os/gallery-archive.js#L465)、[warmth-os.js#L1030](../warmth-os.js#L1030) |
| 儲存寫入 | `sessionStorage setItem an:open` | [index.app.js#L64802](../index.app.js#L64802)、[os/Me.dc.html#L243](../os/Me.dc.html#L243)、[os/lifefile.js#L1150](../os/lifefile.js#L1150)、[os/ta-phone.js#L1216](../os/ta-phone.js#L1216)、[os/todo-core.js#L414](../os/todo-core.js#L414)、[os/universe.js#L84](../os/universe.js#L84) |
| 儲存寫入 | `sessionStorage setItem warmth.intro.session` | [intro/index.html#L1052](../intro/index.html#L1052)、[os/amethyst.js#L267](../os/amethyst.js#L267)、[warmth-os.js#L285](../warmth-os.js#L285)、[warmth-os.js#L828](../warmth-os.js#L828)、[warmth-os.js#L975](../warmth-os.js#L975)、[warmth-os.js#L3438](../warmth-os.js#L3438) |
| 儲存寫入 | `sessionStorage setItem warmth.life.char` | [os/char-plus.js#L118](../os/char-plus.js#L118)、[os/chat-real.js#L138](../os/chat-real.js#L138)、[os/create.js#L2068](../os/create.js#L2068)、[os/hub-views.js#L703](../os/hub-views.js#L703)、[os/memory-eyes.js#L385](../os/memory-eyes.js#L385)、[os/universe.js#L233](../os/universe.js#L233) |
| 儲存寫入 | `sessionStorage setItem warmth.memory.char` | [os/char-plus.js#L91](../os/char-plus.js#L91)、[os/chat-menu.js#L1360](../os/chat-menu.js#L1360)、[os/create-edit.js#L1081](../os/create-edit.js#L1081)、[os/lifefile.js#L1427](../os/lifefile.js#L1427)、[os/memory.js#L436](../os/memory.js#L436) |
| 儲存寫入 | `localStorage setItem warmth.kb` | [os/Diary.dc.html#L789](../os/Diary.dc.html#L789)、[os/Keyboard.dc.html#L779](../os/Keyboard.dc.html#L779)、[os/Messages.dc.html#L629](../os/Messages.dc.html#L629)、[os/Moments.dc.html#L1266](../os/Moments.dc.html#L1266) |
| 儲存寫入 | `localStorage setItem warmth.notes` | [index.app.js#L53507](../index.app.js#L53507)、[index.app.js#L53538](../index.app.js#L53538)、[os/phone-agent.js#L469](../os/phone-agent.js#L469)、[yw-composer.js#L154](../yw-composer.js#L154) |
| 儲存寫入 | `sessionStorage setItem warmth.moments.compose` | [os/album.js#L1652](../os/album.js#L1652)、[os/camera.js#L467](../os/camera.js#L467)、[os/dp-app.js#L316](../os/dp-app.js#L316)、[os/hop.js#L950](../os/hop.js#L950) |
| 儲存寫入 | `sessionStorage setItem warmth.notes.open` | [os/angel/an-works.js#L167](../os/angel/an-works.js#L167)、[os/phone-agent.js#L366](../os/phone-agent.js#L366)、[os/workspace.js#L351](../os/workspace.js#L351)、[yw-cloud-save.js#L1512](../yw-cloud-save.js#L1512) |
| 儲存寫入 | `sessionStorage setItem warmth.store.center` | [os/adapters.js#L2853](../os/adapters.js#L2853)、[os/chat-err.js#L97](../os/chat-err.js#L97)、[os/chat-plus.js#L890](../os/chat-plus.js#L890)、[os/wx.js#L922](../os/wx.js#L922) |
| 儲存寫入 | `localStorage setItem warmth.chat.look` | [os/IconStudio.html#L254](../os/IconStudio.html#L254)、[os/IconStudio.html#L320](../os/IconStudio.html#L320)、[os/Main.dc.html#L1953](../os/Main.dc.html#L1953) |
| 儲存寫入 | `localStorage setItem warmth.chat.wallimg.` | [os/Main.dc.html#L2106](../os/Main.dc.html#L2106)、[os/Main.dc.html#L2121](../os/Main.dc.html#L2121)、[os/create.js#L1462](../os/create.js#L1462) |
| 儲存寫入 | `localStorage setItem warmth.fontfav` | [os/Music.dc.html#L1417](../os/Music.dc.html#L1417)、[os/Studio.dc.html#L696](../os/Studio.dc.html#L696)、[os/StudioPro.dc.html#L739](../os/StudioPro.dc.html#L739) |
| 儲存寫入 | `localStorage setItem warmth.home.widgets` | [os/Home.dc.html#L1845](../os/Home.dc.html#L1845)、[os/IconStudio.html#L326](../os/IconStudio.html#L326)、[os/album-studio.js#L723](../os/album-studio.js#L723) |
| 儲存寫入 | `sessionStorage setItem warmth.create.session` | [os/create.js#L2032](../os/create.js#L2032)、[os/create.js#L2193](../os/create.js#L2193)、[warmth-os.js#L313](../warmth-os.js#L313) |
| 儲存寫入 | `sessionStorage setItem warmth.dream.char` | [os/char-plus.js#L107](../os/char-plus.js#L107)、[os/lifefile.js#L642](../os/lifefile.js#L642)、[os/theater.js#L695](../os/theater.js#L695) |
| 儲存寫入 | `sessionStorage setItem warmth.gallery.char` | [os/gallery.js#L671](../os/gallery.js#L671)、[os/memory-eyes.js#L384](../os/memory-eyes.js#L384)、[os/memory.js#L499](../os/memory.js#L499) |
| 儲存寫入 | `sessionStorage setItem warmth.group.open` | [os/adapters.js#L3749](../os/adapters.js#L3749)、[os/social/groups.mjs#L49](../os/social/groups.mjs#L49)、[os/wx.js#L891](../os/wx.js#L891) |
| 儲存寫入 | `sessionStorage setItem warmth.persona.char` | [os/char-plus.js#L101](../os/char-plus.js#L101)、[os/dream.js#L1671](../os/dream.js#L1671)、[os/persona.js#L98](../os/persona.js#L98) |
| 儲存寫入 | `sessionStorage setItem yw.call.video` | [index.app.js#L63024](../index.app.js#L63024)、[os/adapters.js#L526](../os/adapters.js#L526)、[os/adapters.js#L3601](../os/adapters.js#L3601) |
| 儲存寫入 | `localStorage setItem warmth.ai.rev` | [os/ai.js#L169](../os/ai.js#L169)、[yw-official.js#L593](../yw-official.js#L593) |
| 儲存寫入 | `localStorage setItem warmth.boardgame.` | [os/bg-play.js#L35](../os/bg-play.js#L35)、[os/bg-table.js#L256](../os/bg-table.js#L256) |
| 儲存寫入 | `localStorage setItem warmth.coinlog` | [os/Main.dc.html#L1649](../os/Main.dc.html#L1649)、[os/Wallet.dc.html#L342](../os/Wallet.dc.html#L342) |
| 儲存寫入 | `localStorage setItem warmth.coins` | [os/Main.dc.html#L1649](../os/Main.dc.html#L1649)、[os/Wallet.dc.html#L342](../os/Wallet.dc.html#L342) |
| 儲存寫入 | `localStorage setItem warmth.gallery` | [os/gallery-atelier.js#L1896](../os/gallery-atelier.js#L1896)、[os/gallery.js#L84](../os/gallery.js#L84) |
| 儲存寫入 | `localStorage setItem warmth.gallery.halls` | [os/gallery-archive.js#L77](../os/gallery-archive.js#L77)、[os/gallery.js#L55](../os/gallery.js#L55) |
| 儲存寫入 | `localStorage setItem warmth.icons` | [os/icons.js#L572](../os/icons.js#L572)、[warmth-os.js#L1036](../warmth-os.js#L1036) |
| 儲存寫入 | `localStorage setItem warmth.studio.open` | [os/Me.dc.html#L354](../os/Me.dc.html#L354)、[os/settings-hub.js#L87](../os/settings-hub.js#L87) |
| 儲存寫入 | `sessionStorage setItem an:compose` | [os/files.mjs#L489](../os/files.mjs#L489)、[os/hop.js#L967](../os/hop.js#L967) |
| 儲存寫入 | `sessionStorage setItem warmth.air.open` | [os/link.js#L3243](../os/link.js#L3243)、[os/mini/music.mjs#L87](../os/mini/music.mjs#L87) |
| 儲存寫入 | `sessionStorage setItem warmth.alts.open` | [os/alts-moments.js#L176](../os/alts-moments.js#L176)、[os/alts-world.js#L21](../os/alts-world.js#L21) |
| 儲存寫入 | `sessionStorage setItem warmth.applab.open` | [os/chat-docs.js#L53](../os/chat-docs.js#L53)、[os/files.mjs#L423](../os/files.mjs#L423) |
| 儲存寫入 | `sessionStorage setItem warmth.avatar.char` | [os/char-plus.js#L98](../os/char-plus.js#L98)、[os/stage/app.mjs#L509](../os/stage/app.mjs#L509) |
| 儲存寫入 | `sessionStorage setItem warmth.files.open` | [os/chat-docs.js#L51](../os/chat-docs.js#L51)、[os/github.mjs#L408](../os/github.mjs#L408) |
| 儲存寫入 | `sessionStorage setItem warmth.life.tab` | [os/chat-real.js#L138](../os/chat-real.js#L138)、[os/memory-eyes.js#L385](../os/memory-eyes.js#L385) |
| 儲存寫入 | `sessionStorage setItem warmth.schedule.char` | [os/Home.dc.html#L2309](../os/Home.dc.html#L2309)、[os/char-plus.js#L115](../os/char-plus.js#L115) |
| 儲存寫入 | `sessionStorage setItem warmth.shadow.char` | [os/char-plus.js#L103](../os/char-plus.js#L103)、[os/shadow.js#L34](../os/shadow.js#L34) |
| 儲存寫入 | `sessionStorage setItem warmth.taphone.char` | [os/snoop-chat.js#L28](../os/snoop-chat.js#L28)、[os/ta-phone.js#L184](../os/ta-phone.js#L184) |
| 儲存寫入 | `sessionStorage setItem warmth.watch.char` | [os/chat-plus.js#L318](../os/chat-plus.js#L318)、[os/watch.js#L1718](../os/watch.js#L1718) |

## 選單與手勢

共用動作註冊及程式呼叫涉及 19 份檔案。原生事件也可能僅用於阻止系統選單或處理繪圖手勢。

- `contextmenu` [index.app.js#L11049](../index.app.js#L11049)、[index.app.js#L11137](../index.app.js#L11137)、[index.app.js#L4702](../index.app.js#L4702)、[index.app.js#L4916](../index.app.js#L4916)、[index.app.js#L85512](../index.app.js#L85512)、[index.app.js#L85515](../index.app.js#L85515)、[index.app.js#L9137](../index.app.js#L9137)、[index.app.js#L9259](../index.app.js#L9259)、[index.app.js#L9354](../index.app.js#L9354)、[os/Gashapon.html#L4107](../os/Gashapon.html#L4107)、[os/adapters.js#L2820](../os/adapters.js#L2820)、[os/chat-channels.js#L110](../os/chat-channels.js#L110)、[os/chat-menu.js#L246](../os/chat-menu.js#L246)、[os/chat-plus.js#L1315](../os/chat-plus.js#L1315)、[os/chat-taisho.js#L367](../os/chat-taisho.js#L367)、[os/context-menu.js#L213](../os/context-menu.js#L213)、[os/context-menu.js#L225](../os/context-menu.js#L225)、[os/debate.js#L602](../os/debate.js#L602)、[os/dp-canvas.js#L1005](../os/dp-canvas.js#L1005)、[os/hop.js#L1253](../os/hop.js#L1253)、[os/island.js#L505](../os/island.js#L505)、[os/l2d.js#L1726](../os/l2d.js#L1726)、[os/link/chat-later.mjs#L20](../os/link/chat-later.mjs#L20)、[os/link/chat-menu.mjs#L80](../os/link/chat-menu.mjs#L80)、[os/lumina/lumina.js#L11251](../os/lumina/lumina.js#L11251)、[os/lumina/lumina.js#L11449](../os/lumina/lumina.js#L11449)、[os/lumina/lumina.js#L1906](../os/lumina/lumina.js#L1906)、[os/lumina/lumina.js#L2757](../os/lumina/lumina.js#L2757)、[os/lumina/lumina.js#L3527](../os/lumina/lumina.js#L3527)、[os/lumina/lumina.js#L3704](../os/lumina/lumina.js#L3704)、[os/lumina/lumina.js#L6150](../os/lumina/lumina.js#L6150)、[os/lumina/lumina.js#L6553](../os/lumina/lumina.js#L6553)、[os/lumina/lumina.js#L7575](../os/lumina/lumina.js#L7575)、[os/lumina/lumina.js#L938](../os/lumina/lumina.js#L938)、[os/mini/board-wall.mjs#L21](../os/mini/board-wall.mjs#L21)、[os/mini/draw-desk.mjs#L127](../os/mini/draw-desk.mjs#L127)、[os/mini/lanes.mjs#L34](../os/mini/lanes.mjs#L34)、[os/neon/mini-toast.js#L175](../os/neon/mini-toast.js#L175)、[os/phone-agent.js#L1093](../os/phone-agent.js#L1093)、[os/profile/homeedit.mjs#L84](../os/profile/homeedit.mjs#L84)、[os/social/tags.mjs#L148](../os/social/tags.mjs#L148)、[os/tycoon-app.js#L100](../os/tycoon-app.js#L100)、[os/w3d.js#L1529](../os/w3d.js#L1529)、[os/w3d.js#L1535](../os/w3d.js#L1535)、[os/weather-bottle/wb.js#L464](../os/weather-bottle/wb.js#L464)
- `oncontextmenu` [index.app.js#L61433](../index.app.js#L61433)、[os/den/bits.mjs#L19](../os/den/bits.mjs#L19)、[os/den/library.mjs#L47](../os/den/library.mjs#L47)、[os/den/oshi-altar.mjs#L48](../os/den/oshi-altar.mjs#L48)、[os/mini/album.mjs#L47](../os/mini/album.mjs#L47)、[os/mini/collage.mjs#L68](../os/mini/collage.mjs#L68)、[os/mini/lanes.mjs#L21](../os/mini/lanes.mjs#L21)、[os/mini/notes.mjs#L30](../os/mini/notes.mjs#L30)、[os/mini/notes.mjs#L92](../os/mini/notes.mjs#L92)、[os/mini/notes.mjs#L98](../os/mini/notes.mjs#L98)、[os/mini/table-grid.mjs#L13](../os/mini/table-grid.mjs#L13)、[os/mini/travel-trip.mjs#L24](../os/mini/travel-trip.mjs#L24)、[os/mini/yearbook-edit.mjs#L69](../os/mini/yearbook-edit.mjs#L69)、[os/moments/compose.mjs#L71](../os/moments/compose.mjs#L71)、[os/moments/post.mjs#L39](../os/moments/post.mjs#L39)、[os/profile/packs.mjs#L61](../os/profile/packs.mjs#L61)、[os/social/kit.mjs#L56](../os/social/kit.mjs#L56)
- `registerMenu` [os/Forum.dc.html#L725](../os/Forum.dc.html#L725)、[os/Moments.dc.html#L1652](../os/Moments.dc.html#L1652)、[os/NeonEntry.html#L20951](../os/NeonEntry.html#L20951)、[os/album.js#L2264](../os/album.js#L2264)、[os/angel/an-feed.js#L240](../os/angel/an-feed.js#L240)、[os/chat-fav-lite.js#L28](../os/chat-fav-lite.js#L28)、[os/chat-menu.js#L168](../os/chat-menu.js#L168)、[os/chat-menu.js#L176](../os/chat-menu.js#L176)、[os/context-menu.js#L32](../os/context-menu.js#L32)、[os/emoji.js#L265](../os/emoji.js#L265)、[os/group.js#L1009](../os/group.js#L1009)、[os/home-library.js#L112](../os/home-library.js#L112)、[os/home-library.js#L72](../os/home-library.js#L72)、[os/hub-ui.js#L892](../os/hub-ui.js#L892)、[os/ledger.js#L261](../os/ledger.js#L261)、[os/link.js#L3386](../os/link.js#L3386)、[os/lumina/lumina.js#L9805](../os/lumina/lumina.js#L9805)、[os/lumina/lumina.js#L9806](../os/lumina/lumina.js#L9806)、[os/memory.js#L714](../os/memory.js#L714)、[os/vn.js#L2603](../os/vn.js#L2603)、[os/world-studio.js#L452](../os/world-studio.js#L452)、[os/wx-manage.js#L218](../os/wx-manage.js#L218)、[os/wx-manage.js#L224](../os/wx-manage.js#L224)
- `openMenuFor` [os/context-menu.js#L43](../os/context-menu.js#L43)、[os/link.js#L3390](../os/link.js#L3390)、[os/lumina/lumina.js#L9813](../os/lumina/lumina.js#L9813)、[os/wx-manage.js#L228](../os/wx-manage.js#L228)

## 外殼轉址

| 舊名稱 | 目前入口 |
|---|---|
| MCP | [os/Connect.html](../os/Connect.html) |
| Eats | [os/Connect.html#food](../os/Connect.html#food) |
| Photos | [os/Album.html](../os/Album.html) |
| NeonCity | [os/NeonEntry.html](../os/NeonEntry.html) |
| Anima | [os/Moments.dc.html#nest](../os/Moments.dc.html#nest) |

## 檔名與腳本相依

外殼組合的頁面檔名、合併入口的目標與 HTML 直接引用的本機腳本均有對應檔案。

## 共用設定

偵測到 35 個含設定鍵、設定頁引用、共用服務或 data-wos 入口標記的檔案。

- 設定頁、短信、網頁通知、來電與主動聯繫共用 [preferences.js](../os/preferences.js)。本機以 warmth.settings 的欄位為準，流暢優先仍由 warmth.lowpower 提供。私下聊天以後端 aiChats 的回應為準。
- 舊短信偏好只補入缺少的欄位。來電及短信沿用同一套跨午夜時間判斷。網頁推播另保留裝置的預覽同意設定。

## 已整合的共用元件

下列腳本使用 [bridge.js](../os/bridge.js) 的共用介面。檢查頁面中的腳本排列順序，動態載入與實際執行順序另以 [瀏覽器測試](../tools/check/shared-ui.e2e.mjs) 驗證。

- WOS.ui.notice（12） [os/academy.js](../os/academy.js)、[os/alts.js](../os/alts.js)、[os/connect.js](../os/connect.js)、[os/creator.js](../os/creator.js)、[os/feedback.js](../os/feedback.js)、[os/guide.js](../os/guide.js)、[os/memory.js](../os/memory.js)、[os/persona.js](../os/persona.js)、[os/proactive.js](../os/proactive.js)、[os/shadow.js](../os/shadow.js)、[os/watch.js](../os/watch.js)、[os/world-ch.js](../os/world-ch.js)
- WOS.ui.sheet（4） [os/academy.js](../os/academy.js)、[os/bubble-lab.js](../os/bubble-lab.js)、[os/hub-ui.js](../os/hub-ui.js)、[os/look-slots.js](../os/look-slots.js)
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
| 設定 | `warmth.lang` | 36 | index.html、os/Abyss.html、os/Account.dc.html |
| 設定 | `warmth.lowpower` | 36 | os/Forum.dc.html、os/Moments.dc.html、os/Settings.dc.html |
| 設定 | `warmth.ui.tone` | 18 | os/Home.dc.html、os/IconStudio.html、os/Studio.dc.html |
| 設定 | `warmth.wallpaper` | 18 | os/Home.dc.html、os/IconStudio.html、os/Photos.dc.html |
| 設定 | `warmth.intro.settings` | 16 | index.html、intro/index.html、os/Abyss.html |
| 設定 | `warmth.chat.look` | 13 | os/IconStudio.html、os/Main.dc.html、os/Studio.dc.html |
| 設定 | `warmth.ai.rev` | 11 | os/abyss-bridge.js、os/adapters.js、os/ai.js |
| 設定 | `warmth.coins` | 11 | os/Closet.dc.html、os/Components.dc.html、os/Home.dc.html |
| 設定 | `warmth.moments` | 11 | index.app.js、os/Components.dc.html、os/Diary.dc.html |
| 設定 | `warmth.notes` | 11 | index.app.js、os/Notes.dc.html、os/angel/an-works.js |
| API | `/api/characters` | 105 | index.app.js、os/Forum.dc.html、os/Mood.dc.html |
| API | `/api/characters/` | 67 | index.app.js、os/Mood.dc.html、os/Read.html |
| API | `/api/conversations/` | 60 | index.app.js、os/Read.html、os/adapters.js |
| API | `/api/ai/design` | 50 | index.app.js、os/Forum.dc.html、os/academy.js |
| API | `/api/conversations` | 42 | index.app.js、os/Read.html、os/adapters.js |
| API | `/api/providers` | 39 | index.app.js、os/Forum.dc.html、os/Read.html |
| API | `/api/upload` | 22 | index.app.js、os/album.js、os/angel/an-space.js |
| API | `/api/tts` | 18 | index.app.js、os/Favorites.html、os/angel/an-fm.js |
| API | `/api/messages/` | 16 | index.app.js、os/adapters.js、os/chat-channels.js |
| API | `/api/core/files` | 14 | index.app.js、os/air/app.mjs、os/air/program-file.mjs |
| 資料表 | `warmth_config` | 6 | supabase/migrations/20261202_warmth_billing.sql、supabase/migrations/20261204_warmth_identities.sql、supabase/migrations/20261206_warmth_cloud_save.sql |
| 資料表 | `actions` | 3 | supabase/migrations/20270120_warmth_air.sql、supabase/migrations/20270122_warmth_play.sql、supabase/migrations/20270127_warmth_casebook.sql |
| 資料表 | `receipts` | 3 | supabase/migrations/20270118_warmth_table.sql、supabase/migrations/20270123_warmth_festival.sql、supabase/migrations/20270124_warmth_studio.sql |
| 資料表 | `editions` | 2 | supabase/migrations/20270121_warmth_table_market.sql、supabase/migrations/20270130_warmth_sdk_editions.sql |
| 資料表 | `games` | 2 | supabase/migrations/20270118_warmth_table.sql、supabase/migrations/20270122_warmth_play.sql |
| 資料表 | `jobs` | 2 | index.app.js、supabase/functions/oc-studio/persistence.ts |
| 資料表 | `passes` | 2 | supabase/migrations/20270201_warmth_studio_takes.sql、supabase/migrations/20270202_warmth_coast.sql |
| 資料表 | `seats` | 2 | supabase/migrations/20270126_warmth_isles.sql、supabase/migrations/20270127_warmth_casebook.sql |
| 同名介面函式 | `toast` | 103 | ncm_web/index.html、oc-studio/common.js、ops/ops.js |
| 同名介面函式 | `sheet` | 46 | os/Read.html、os/album.js、os/alts.js |
| 同名介面函式 | `toggle` | 20 | ncm_web/index.html、oc-studio/pro/dock.js、os/Percept.html |
| 同名介面函式 | `menu` | 17 | os/bg-play.js、os/bgw-app.js、os/connect.js |
| 同名介面函式 | `button` | 16 | os/agenda-browser.mjs、os/agenda-import-panel.mjs、os/agenda-sheet.mjs |
| 同名介面函式 | `dialog` | 9 | os/air/app.mjs、os/developer/app.mjs、os/festival/app.mjs |
| 同名介面函式 | `input` | 8 | os/agenda-browser.mjs、os/bgw-app.js、os/link-book-panel.mjs |
| 同名介面函式 | `btn` | 7 | os/bg-play.js、os/chat-chapters.js、os/farm-ui.js |
| 同名介面函式 | `modal` | 4 | oc-studio/common.js、os/GameCreator.html、os/hub-ui.js |
| 同名介面函式 | `charCard` | 3 | os/create.js、os/debate.js、os/trpg.js |

## 頁面與組件線索

引用數為有此檔名字串的檔案數，包含預載清單。組件數為頁面及直接載入的本機腳本中符合語法的次數。同一腳本會出現在多個頁面，不能將各行相加當成實例數。

| 頁面 | 引用 | 腳本 | 按鈕 | 輸入 | 選單與彈窗 | 列表 | 載入 | 語音 | 角色卡 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| [AI](../os/AI.html) | 31 | 4 | 46 | 13 | 7 | 0 | 1 | 1 | 0 |
| [Abyss](../os/Abyss.html) | 5 | 4 | 56 | 9 | 2 | 2 | 3 | 0 | 0 |
| [Academy](../os/Academy.html) | 4 | 6 | 85 | 12 | 1 | 3 | 0 | 1 | 0 |
| [Account](../os/Account.dc.html) | 1 | 3 | 17 | 7 | 6 | 1 | 5 | 1 | 0 |
| [Air](../os/Air.html) | 7 | 5 | 2 | 4 | 3 | 0 | 0 | 1 | 0 |
| [Album](../os/Album.html) | 5 | 9 | 220 | 30 | 11 | 1 | 1 | 1 | 0 |
| [Alts](../os/Alts.html) | 3 | 4 | 37 | 5 | 3 | 0 | 1 | 1 | 0 |
| [Amethyst](../os/Amethyst.html) | 1 | 3 | 13 | 0 | 4 | 1 | 0 | 0 | 0 |
| [Angel](../os/Angel.html) | 12 | 13 | 269 | 38 | 11 | 10 | 6 | 4 | 0 |
| [Anima](../os/Anima.html) | 3 | 9 | 153 | 67 | 3 | 0 | 0 | 1 | 0 |
| [AppLab](../os/AppLab.html) | 8 | 8 | 58 | 14 | 3 | 2 | 1 | 1 | 0 |
| [Arrival](../os/Arrival.dc.html) | 4 | 6 | 179 | 10 | 8 | 82 | 1 | 7 | 0 |
| [Atlas](../os/Atlas.html) | 4 | 3 | 22 | 1 | 3 | 0 | 0 | 1 | 0 |
| [Avatar](../os/Avatar.html) | 4 | 6 | 51 | 21 | 8 | 3 | 1 | 1 | 0 |
| [Beta](../os/Beta.html) | 2 | 4 | 13 | 2 | 1 | 3 | 0 | 1 | 0 |
| [Blocklist](../os/Blocklist.html) | 2 | 5 | 20 | 3 | 4 | 1 | 1 | 1 | 0 |
| [BoardClub](../os/BoardClub.html) | 4 | 24 | 74 | 4 | 11 | 22 | 1 | 1 | 0 |
| [BoardWorkshop](../os/BoardWorkshop.html) | 2 | 22 | 152 | 59 | 13 | 32 | 1 | 1 | 0 |
| [Buddy](../os/Buddy.html) | 2 | 3 | 39 | 4 | 3 | 0 | 0 | 1 | 0 |
| [Camera](../os/Camera.html) | 3 | 3 | 21 | 3 | 5 | 0 | 1 | 1 | 0 |
| [CardClub](../os/CardClub.html) | 2 | 9 | 63 | 8 | 5 | 2 | 0 | 1 | 0 |
| [Casebook](../os/Casebook.html) | 5 | 5 | 2 | 1 | 3 | 0 | 0 | 1 | 0 |
| [CatPanic](../os/CatPanic.html) | 2 | 9 | 78 | 10 | 3 | 5 | 0 | 1 | 0 |
| [ChessClub](../os/ChessClub.html) | 2 | 10 | 69 | 3 | 1 | 2 | 1 | 1 | 0 |
| [Clock](../os/Clock.dc.html) | 9 | 10 | 70 | 6 | 8 | 15 | 1 | 7 | 0 |
| [Closet](../os/Closet.dc.html) | 8 | 7 | 208 | 23 | 9 | 97 | 3 | 7 | 0 |
| [Components](../os/Components.dc.html) | 1 | 7 | 241 | 35 | 8 | 204 | 1 | 7 | 0 |
| [Connect](../os/Connect.html) | 18 | 10 | 158 | 58 | 3 | 9 | 1 | 1 | 0 |
| [Couple](../os/Couple.html) | 4 | 5 | 86 | 20 | 3 | 9 | 2 | 1 | 0 |
| [Create](../os/Create.html) | 17 | 16 | 196 | 51 | 18 | 4 | 20 | 1 | 0 |
| [Creator](../os/Creator.html) | 2 | 6 | 10 | 6 | 1 | 0 | 1 | 1 | 0 |
| [Cycle](../os/Cycle.dc.html) | 9 | 5 | 106 | 21 | 6 | 6 | 0 | 1 | 0 |
| [Debate](../os/Debate.html) | 2 | 9 | 151 | 22 | 3 | 26 | 0 | 1 | 0 |
| [Developer](../os/Developer.html) | 6 | 8 | 6 | 8 | 3 | 0 | 0 | 1 | 0 |
| [Device](../os/Device.html) | 8 | 3 | 38 | 8 | 3 | 9 | 1 | 1 | 0 |
| [Diary](../os/Diary.dc.html) | 7 | 8 | 197 | 21 | 27 | 66 | 2 | 7 | 0 |
| [DrawParty](../os/DrawParty.html) | 4 | 24 | 193 | 30 | 14 | 9 | 0 | 1 | 0 |
| [Dream](../os/Dream.html) | 6 | 5 | 120 | 11 | 5 | 0 | 2 | 1 | 0 |
| [Eats](../os/Eats.html) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [EternalNight](../os/EternalNight.html) | 1 | 9 | 67 | 6 | 6 | 10 | 0 | 1 | 0 |
| [Farm](../os/Farm.html) | 1 | 11 | 2 | 1 | 5 | 0 | 0 | 1 | 0 |
| [Favorites](../os/Favorites.html) | 4 | 14 | 40 | 24 | 16 | 0 | 0 | 1 | 0 |
| [Feedback](../os/Feedback.html) | 6 | 3 | 13 | 5 | 2 | 0 | 0 | 1 | 0 |
| [Festival](../os/Festival.html) | 5 | 6 | 2 | 2 | 5 | 0 | 0 | 1 | 0 |
| [Files](../os/Files.html) | 13 | 4 | 9 | 10 | 6 | 0 | 0 | 1 | 0 |
| [Flow](../os/Flow.html) | 8 | 7 | 8 | 4 | 4 | 0 | 1 | 1 | 0 |
| [Forum](../os/Forum.dc.html) | 6 | 10 | 99 | 10 | 11 | 22 | 1 | 7 | 0 |
| [Frames](../os/Frames.html) | 2 | 8 | 91 | 23 | 4 | 0 | 0 | 1 | 0 |
| [Gallery](../os/Gallery.html) | 3 | 13 | 176 | 22 | 9 | 11 | 0 | 1 | 0 |
| [GameCreator](../os/GameCreator.html) | 4 | 3 | 197 | 110 | 3 | 1 | 0 | 1 | 0 |
| [Gashapon](../os/Gashapon.html) | 5 | 1 | 81 | 24 | 5 | 1 | 0 | 0 | 0 |
| [Gifts](../os/Gifts.html) | 5 | 3 | 20 | 6 | 3 | 1 | 0 | 1 | 0 |
| [GitHub](../os/GitHub.html) | 4 | 5 | 12 | 15 | 3 | 2 | 0 | 1 | 0 |
| [Group](../os/Group.html) | 6 | 21 | 290 | 62 | 18 | 6 | 3 | 2 | 0 |
| [GroupCall](../os/GroupCall.html) | 2 | 5 | 35 | 3 | 3 | 2 | 0 | 1 | 0 |
| [Guide](../os/Guide.html) | 1 | 3 | 12 | 1 | 1 | 0 | 0 | 1 | 0 |
| [HeartPanic](../os/HeartPanic.html) | 1 | 7 | 42 | 5 | 2 | 4 | 0 | 1 | 0 |
| [Help](../os/Help.html) | 2 | 4 | 25 | 3 | 4 | 6 | 0 | 1 | 0 |
| [Home](../os/Home.dc.html) | 30 | 19 | 186 | 22 | 23 | 74 | 2 | 7 | 0 |
| [Hop](../os/Hop.html) | 3 | 7 | 74 | 10 | 4 | 9 | 0 | 2 | 0 |
| [IconStudio](../os/IconStudio.html) | 4 | 3 | 36 | 6 | 3 | 0 | 0 | 1 | 0 |
| [Identity](../os/Identity.html) | 6 | 3 | 47 | 13 | 3 | 2 | 7 | 1 | 0 |
| [Isles](../os/Isles.html) | 4 | 5 | 2 | 1 | 8 | 0 | 0 | 1 | 0 |
| [Keyboard](../os/Keyboard.dc.html) | 1 | 7 | 171 | 23 | 15 | 50 | 2 | 7 | 0 |
| [Knowledge](../os/Knowledge.html) | 5 | 4 | 2 | 1 | 6 | 0 | 0 | 1 | 0 |
| [Ledger](../os/Ledger.html) | 5 | 11 | 135 | 22 | 3 | 1 | 0 | 1 | 0 |
| [Letters](../os/Letters.dc.html) | 9 | 6 | 70 | 7 | 6 | 8 | 1 | 7 | 0 |
| [LiarManor](../os/LiarManor.html) | 1 | 7 | 65 | 3 | 2 | 6 | 1 | 1 | 0 |
| [Library](../os/Library.html) | 8 | 12 | 190 | 38 | 10 | 7 | 1 | 1 | 1 |
| [LifeFile](../os/LifeFile.html) | 9 | 5 | 57 | 4 | 5 | 22 | 0 | 1 | 0 |
| [Link](../os/Link.html) | 7 | 12 | 22 | 3 | 8 | 0 | 1 | 1 | 0 |
| [LockScreen](../os/LockScreen.html) | 3 | 5 | 39 | 7 | 4 | 4 | 0 | 1 | 0 |
| [MCP](../os/MCP.html) | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [Main](../os/Main.dc.html) | 29 | 21 | 301 | 21 | 34 | 57 | 4 | 7 | 0 |
| [Manor](../os/Manor.html) | 3 | 3 | 9 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Market](../os/Market.html) | 8 | 15 | 81 | 22 | 3 | 2 | 0 | 1 | 0 |
| [Me](../os/Me.dc.html) | 4 | 9 | 49 | 5 | 5 | 4 | 3 | 7 | 0 |
| [MemFile](../os/MemFile.html) | 4 | 5 | 48 | 7 | 3 | 7 | 0 | 1 | 0 |
| [Memory](../os/Memory.html) | 13 | 12 | 130 | 35 | 15 | 10 | 1 | 1 | 0 |
| [Messages](../os/Messages.dc.html) | 3 | 13 | 162 | 12 | 12 | 45 | 2 | 7 | 0 |
| [Mini](../os/Mini.html) | 7 | 4 | 2 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Modules](../os/Modules.html) | 4 | 6 | 2 | 1 | 3 | 0 | 0 | 1 | 0 |
| [Moments](../os/Moments.dc.html) | 10 | 17 | 380 | 27 | 42 | 109 | 2 | 7 | 0 |
| [Mood](../os/Mood.dc.html) | 8 | 9 | 55 | 6 | 5 | 3 | 1 | 7 | 0 |
| [Music](../os/Music.dc.html) | 15 | 16 | 245 | 37 | 8 | 67 | 1 | 12 | 0 |
| [MyApp](../os/MyApp.html) | 6 | 7 | 10 | 1 | 2 | 0 | 0 | 1 | 0 |
| [Mystery](../os/Mystery.html) | 2 | 16 | 181 | 36 | 8 | 21 | 0 | 1 | 0 |
| [NeonCity](../os/NeonCity.dc.html) | 8 | 17 | 213 | 13 | 11 | 128 | 1 | 7 | 0 |
| [NeonEntry](../os/NeonEntry.html) | 1 | 39 | 162 | 21 | 22 | 9 | 0 | 0 | 0 |
| [Nocturne](../os/Nocturne.html) | 3 | 5 | 28 | 4 | 3 | 0 | 0 | 2 | 0 |
| [Notes](../os/Notes.dc.html) | 8 | 8 | 238 | 29 | 12 | 76 | 1 | 7 | 0 |
| [OST](../os/OST.html) | 3 | 3 | 16 | 4 | 3 | 0 | 1 | 1 | 0 |
| [Paint](../os/Paint.html) | 8 | 6 | 214 | 161 | 35 | 2 | 0 | 1 | 0 |
| [Pay](../os/Pay.html) | 5 | 4 | 102 | 29 | 12 | 1 | 0 | 1 | 0 |
| [Percept](../os/Percept.html) | 5 | 4 | 37 | 6 | 6 | 0 | 3 | 1 | 0 |
| [Persona](../os/Persona.html) | 3 | 5 | 93 | 25 | 11 | 2 | 0 | 1 | 0 |
| [Pet](../os/Pet.html) | 9 | 8 | 73 | 13 | 3 | 4 | 0 | 1 | 0 |
| [PetMaker](../os/PetMaker.html) | 1 | 8 | 41 | 9 | 4 | 0 | 0 | 1 | 0 |
| [PhoneAgent](../os/PhoneAgent.html) | 7 | 4 | 28 | 14 | 3 | 7 | 2 | 1 | 0 |
| [Photos](../os/Photos.dc.html) | 4 | 7 | 60 | 5 | 7 | 8 | 1 | 7 | 0 |
| [Play](../os/Play.html) | 4 | 5 | 2 | 1 | 3 | 0 | 1 | 1 | 0 |
| [Proactive](../os/Proactive.html) | 9 | 4 | 18 | 6 | 1 | 1 | 2 | 1 | 0 |
| [Profile](../os/Profile.html) | 3 | 4 | 2 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Quill](../os/Quill.html) | 6 | 6 | 2 | 1 | 8 | 0 | 0 | 1 | 0 |
| [Read](../os/Read.html) | 6 | 4 | 37 | 6 | 1 | 0 | 0 | 1 | 0 |
| [RoundTable](../os/RoundTable.html) | 2 | 8 | 85 | 7 | 3 | 12 | 1 | 1 | 0 |
| [Schedule](../os/Schedule.html) | 4 | 3 | 23 | 3 | 4 | 1 | 0 | 1 | 0 |
| [Scripts](../os/Scripts.html) | 2 | 7 | 70 | 34 | 3 | 2 | 0 | 1 | 0 |
| [Settings](../os/Settings.dc.html) | 15 | 15 | 151 | 18 | 23 | 23 | 5 | 7 | 0 |
| [Shadow](../os/Shadow.html) | 2 | 5 | 31 | 7 | 8 | 2 | 1 | 1 | 0 |
| [Shortcuts](../os/Shortcuts.html) | 3 | 3 | 21 | 5 | 1 | 8 | 1 | 1 | 0 |
| [Sing](../os/Sing.html) | 3 | 4 | 17 | 8 | 4 | 3 | 2 | 1 | 0 |
| [SingLab](../os/SingLab.html) | 3 | 3 | 29 | 6 | 3 | 4 | 0 | 3 | 0 |
| [Social](../os/Social.html) | 15 | 4 | 2 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Space](../os/Space.html) | 3 | 4 | 16 | 1 | 1 | 0 | 0 | 1 | 0 |
| [Stage](../os/Stage.html) | 9 | 7 | 3 | 2 | 16 | 0 | 1 | 1 | 0 |
| [Store](../os/Store.html) | 17 | 12 | 89 | 5 | 3 | 8 | 2 | 1 | 0 |
| [Studio](../os/Studio.dc.html) | 12 | 9 | 162 | 19 | 6 | 74 | 1 | 7 | 0 |
| [StudioPro](../os/StudioPro.dc.html) | 0 | 9 | 231 | 34 | 6 | 100 | 1 | 7 | 0 |
| [TaPhone](../os/TaPhone.html) | 4 | 3 | 75 | 5 | 1 | 20 | 2 | 1 | 0 |
| [Table](../os/Table.html) | 4 | 7 | 2 | 1 | 3 | 0 | 0 | 1 | 0 |
| [Theater](../os/Theater.html) | 4 | 5 | 33 | 6 | 3 | 0 | 2 | 1 | 0 |
| [TimeLab](../os/TimeLab.html) | 6 | 12 | 263 | 49 | 20 | 1 | 1 | 1 | 0 |
| [Travel](../os/Travel.html) | 2 | 4 | 22 | 2 | 2 | 1 | 0 | 1 | 0 |
| [TrpgClub](../os/TrpgClub.html) | 4 | 7 | 124 | 22 | 7 | 5 | 0 | 1 | 0 |
| [Tycoon](../os/Tycoon.html) | 3 | 8 | 56 | 12 | 2 | 10 | 0 | 0 | 0 |
| [Undercover](../os/Undercover.html) | 2 | 10 | 55 | 16 | 3 | 5 | 0 | 1 | 0 |
| [Universe](../os/Universe.html) | 5 | 5 | 6 | 2 | 6 | 0 | 1 | 1 | 0 |
| [Voice](../os/Voice.html) | 10 | 7 | 91 | 24 | 6 | 1 | 3 | 1 | 0 |
| [Voyage](../os/Voyage.html) | 6 | 4 | 3 | 2 | 10 | 0 | 0 | 1 | 0 |
| [Wallet](../os/Wallet.dc.html) | 10 | 6 | 59 | 7 | 7 | 18 | 2 | 7 | 0 |
| [Wander](../os/Wander.html) | 3 | 7 | 63 | 3 | 1 | 0 | 0 | 1 | 0 |
| [Watch](../os/Watch.html) | 7 | 3 | 45 | 7 | 3 | 0 | 0 | 1 | 0 |
| [Weather](../os/Weather.html) | 3 | 8 | 42 | 2 | 5 | 2 | 3 | 1 | 0 |
| [Werewolf](../os/Werewolf.html) | 3 | 7 | 57 | 8 | 3 | 3 | 0 | 1 | 0 |
| [Widgets](../os/Widgets.html) | 4 | 5 | 5 | 3 | 3 | 0 | 0 | 1 | 0 |
| [Workspace](../os/Workspace.html) | 4 | 6 | 42 | 4 | 8 | 15 | 1 | 1 | 0 |
| [World](../os/World.html) | 3 | 5 | 61 | 4 | 5 | 10 | 0 | 1 | 0 |
| [WorldBook](../os/WorldBook.html) | 5 | 5 | 6 | 14 | 10 | 0 | 0 | 1 | 0 |
| [XiangqiClub](../os/XiangqiClub.html) | 1 | 10 | 84 | 4 | 1 | 2 | 1 | 1 | 0 |
| [avatar-stage](../os/avatar-stage.html) | 6 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| [bg-cards-demo](../os/bg-cards-demo.html) | 0 | 5 | 17 | 1 | 5 | 1 | 0 | 1 | 0 |
| [bg-mini-demo](../os/bg-mini-demo.html) | 0 | 4 | 39 | 1 | 5 | 1 | 0 | 1 | 0 |
| [bg-play-demo](../os/bg-play-demo.html) | 0 | 19 | 39 | 3 | 9 | 10 | 1 | 1 | 0 |
| [bg-style](../os/bg-style.html) | 0 | 5 | 23 | 2 | 7 | 2 | 0 | 1 | 0 |
| [mystery-3d-demo](../os/mystery-3d-demo.html) | 0 | 3 | 6 | 1 | 1 | 0 | 0 | 1 | 0 |
| [w3d-demo](../os/w3d-demo.html) | 0 | 2 | 7 | 1 | 1 | 0 | 0 | 1 | 0 |
| [w3d-tabletop-demo](../os/w3d-tabletop-demo.html) | 0 | 3 | 6 | 1 | 1 | 0 | 0 | 1 | 0 |
