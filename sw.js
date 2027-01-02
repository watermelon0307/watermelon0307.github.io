/* 餘溫的 service worker
   1. 網站本身（外殼、主畫面、聊天……）：「先問網路」——每次打開頁面（index.html、os/ 的畫面）都跟伺服器確認有沒有新版
      （沒變只回一個很小的 304，用這台存的那份，不用整包重下載）；js／css 跟 GitHub Pages 一樣 10 分鐘內不重問，
      但只要發現頁面有新版，接下來的 js／css 也一律重問。連不上網路時才拿這台上次存下的那一份，所以沒網路也打得開主畫面、
      看得到聊天（聊天本身存在 IndexedDB）。存的那份不會一直卡在舊版。
      快取的名字帶著 VERSION：換了這個檔案的規則就換 VERSION，舊的在 activate 時刪掉。
      已有副本時，等候回應標頭至多 1.5 秒。如果同一份檔案正由背景更新，直接取用已經存好的副本。
      換版失敗時另存有檔案版本標記（ETag）的公開主程式。下次安裝會先向伺服器確認內容沒有變動。
   2. 推播：每一則都跳通知（iPhone 規定不能靜默；內容只有「沈硯傳了一則訊息」這類固定的話）
   3. 點通知：已經開著的餘溫就帶到前面、打開那段聊天；沒開就開一個新的
   4. 推播服務換了訂閱：在這裡先重新訂閱，開著的頁面再把新的存到伺服器
   5. 打開頁面時連不上網路、這台也沒存過那一頁：給一頁「現在連不上餘溫」（有重試鈕），不是瀏覽器的錯誤頁
   6. 歌曲封面（網易雲的圖片）：看過的存在這台（最多 120 張，空間不夠就不存），見下面 cover()
   只管同一個網站的 GET（封面圖片例外）；外部的 API（官方聊天、錢包、雲端存檔、登入）完全不經過這裡，離線時照原本的方式馬上失敗、顯示原本的訊息。 */
const VERSION = "2027-01-02-v11201-natural-interface";            // 改了下面的規則或 SHELL 清單就換一個字
const SHELL = "yw-shell-" + VERSION;      // 外殼、開場、主畫面、聊天要的檔案（頁面閒下來時整批存一次：yw-warm）
const PAGES = "yw-pages-" + VERSION;      // 其他用過的畫面與檔案（最多 MAX_PAGES 個，舊的先丟）
const OFFLINE_CACHE = "yw-offline-v1";
const MAX_PAGES = 160;
const FRESH_MS = 10 * 60 * 1000;          // 和 GitHub Pages 的 max-age=600 一樣：10 分鐘內存過的檔案（不是頁面本身）直接用，不再問
const SCOPE = self.registration.scope;
const OFFLINE_URL = new URL("offline.html", SCOPE).href;
// 只存這些種類（音樂、影片、3D 模型太大，不存；存了也會擠到 IndexedDB 的空間）
const KEEP = /\.(?:html|js|mjs|css|json|webmanifest|svg|png|webp|jpg|jpeg|gif|woff2?|wasm)$/i;
// 開場／登入頁不存：沒網路時它什麼都做不了（登入要網路），給「現在連不上餘溫」比較誠實，也省 2 MB 空間
const NO_KEEP = new URL("intro/", SCOPE).href;
const NOTE_REVIEW = ["os/notes/panel.mjs","os/notes/assistant.mjs","os/notes/dialog.mjs","os/notes/task-panel.mjs","os/notes/tasks.mjs","os/notes/diary.mjs","os/notes/diary-panel.mjs"];
const NOTES_BUNDLE = ["os/Notes.dc.html", "os/notes-merge.js", "os/skin/Notes.css", "os/demo-chars.js"];
// 升級時依過去已快取的入口選取完整相依檔。只搬程式，使用者的相片與筆記仍在原本的儲存區。
const ALBUM_BUNDLE = [
  "os/Album.html", "os/album.css", "os/album-store.js", "os/album-cloud.js", "os/album-sync.mjs",
  "os/album.js", "os/album-tools.js", "os/album-studio.js", "os/album-auto.js"
];
const WORLD_BUNDLE = ["os/WorldBook.html", "os/vecmem.js", "os/world-engine.js", "os/world-studio.js", "os/context-menu.js", "os/world-studio.css"];
const SETTINGS_BUNDLE = [
  "os/Motion.html", "os/motion-center.css", "os/motion-center.js",
  "os/Settings.dc.html", "os/adapt/settings.js", "os/preferences.js", "os/todo-core.js", "os/todo-editor.css", "os/agenda-availability.mjs", "os/agenda-holds.mjs", "os/agenda-browser.mjs", "os/agenda-ics.mjs", "os/agenda-import.mjs", "os/agenda-import-panel.mjs", "os/agenda-sheet.mjs", "os/agenda-export.mjs", "os/settings-hub.js", "os/demo-chars.js", "os/badge.js", "os/me-avatar.js", "os/me/me.css", "os/me/text.js", "os/me/hub.js", "os/me/profile.mjs", "os/me/friends.mjs", "os/me/desk.mjs", "os/me/wallet.mjs", "os/tasks.js", "os/fluid.js", "os/motion-engine.js", "os/daybook.js", "os/daybook.css", "os/duo-cfg.js",
  "os/fluid-panel.js", "os/fluid-panel.css", "os/recovery.js", "os/recovery.css",
  "os/skin/Settings.css", "os/sing-settings.js"
];
// 更新完成後即使馬上斷線，也必須能從設定撤回權限，不依賴曾經開過這些頁面。
// Also used by the Device notification preview before Social has ever opened.
const DEVICE_ICON = "icons/icon-96.png";
const PRIVACY_BUNDLE = [
  "os/Universe.html", "os/universe.js", "os/universe.css", "os/soul-day.js", "os/soul-day.css",
  "os/Proactive.html", "os/proactive.css?v=20261217b", "os/proactive.js?v=20261217b",
  "os/Percept.html", "os/liquid-glass.css", "os/liquid-glass.js",
  "os/Device.html", "os/ai.css", "os/device.css", "os/device-page.js", "os/skin/Device.css"
];
// 配樂引擎每次換版保留。設定頁只在用過時下載，不預載音檔。
const OST_BUNDLE = ["os/OST.html", "os/ost-page.js", "os/ost-page.css", "os/skin/OST.css"];
// 裝置頁只探測捷徑是否存在。只在實際開過時保留捷徑頁的相依檔，不快取收件匣的 API。
const SHORTCUTS_BUNDLE = ["os/Shortcuts.html", "os/shortcuts-page.js", "os/shortcuts.css", "os/skin/Shortcuts.css"];
const SHORTCUTS_FILES = [...SHORTCUTS_BUNDLE, "yw-idn.js", "os/bridge.js", "os/bridge.css", "os/ai.css", "os/phone-theme.css"];
// 主畫面文字天氣只需要 core。用過天氣瓶時另保留其資料層與瓶身輪廓，3D 資源仍按需載入。
const WEATHER_CORE = "os/weather-bottle/wb-core.js";
const WEATHER_CODE = ["os/weather-bottle/wb.js", WEATHER_CORE, "os/weather-bottle/wb-shapes.js", "os/weather-bottle/wb-tile-worker.js"];
// 這兩頁使用帶版本參數的實際網址。只在舊版已快取該入口時保留完整相依檔。
const CONNECT_BUNDLE = [
  "os/Connect.html", "os/connect.css?v=20261216-mobile1", "os/mcp.js?v=20261216-mobile1",
  "os/mcp-cards.js?v=20261215-flow3", "os/didi.js?v=20261216-mobile1",
  "os/connect-mobile.js?v=20261216-mobile1", "os/connect-rest.js", "os/rest-tools.mjs", "os/connect.js?v=20261216-mobile1"
];
const IDENTITY_BUNDLE = ["os/Identity.html", "os/identity.css?v=20261207b", "os/identity.js?v=20261208a"];
// 工作空間的專用檔只保留給用過的人。待辦由設定共用，心情、相簿統計各有自己的相依檔。
const WIDGET_BUNDLE = ["os/Widgets.html", "os/widgets/view.mjs", "os/widgets/cards.mjs", "os/widgets/panel.css", "os/widgets/strings.mjs"];
// 鎖屏預設關閉：只替打開過設定頁的人保留。開著鎖屏的人沒網路時也要能照常解鎖。
const LOCK_BUNDLE = ["os/LockScreen.html", "os/lock-screen.js", "os/lock-screen.css", "os/lock-setup.js", "os/lock-setup.css"];
const WORKSPACE_BUNDLE = ["os/Workspace.html", "os/workspace.js", "os/workspace.css", "os/skin/Workspace.css"];
// 跑團、電台與遊戲共用的模組只在 SHELL_LIST 列一次，仍按個別入口保留。
const SHARED_LIVE = "os/shared/live.mjs";
const SHARED_REVIEW = "os/shared/private-model.mjs";
// Reopen public artwork and case rules only. No evidence, AI output,
// invitations or user-specific RPC responses enter this list.
// Shared drafts and receipts remain outside Cache Storage. Reopen only
// the static shell and the private, on-device source picker.
const SDK_BUNDLE=["os/Developer.html","yw-release.js","os/market-api.js","os/developer/editions.mjs","os/developer/keys.mjs","os/developer/handoff.mjs",
  "os/developer/app.mjs","os/developer/player.mjs","os/developer/example.mjs",
  "os/developer/strings.mjs","os/developer/styles.css","os/myapps.js","os/MyApp.html","os/myapp.js","os/applab.css","os/skin/MyApp.css"];
// 應用中心（os/Market.html）：探索、已安裝、建立、我的、分享；打開過才整組留著
const MARKET_BUNDLE=["os/Market.html","os/market.css","os/skin/Market.css","os/market.js","os/market-api.js","os/market-builtin.js","os/market-kit.js","os/market-picks.js",
  "os/applab.js","os/applab.css","os/lab-run.js","os/lab-run.css","os/applab-tpl.js","os/ai-maker.js","os/myapps.js"];
const MARKET_SHARED=["os/wx-themes.js","os/look-kit.js","os/statusbar.js","os/wall-lib.js","os/preferences.js","os/icons.js"];
const SDK_PLAYER_COPIES = [
  ["os/MyApp.html",2465,"5cd81202e9f7ee9802e1a57d382eec92cf1c1731fabee15a9367736b777c602f"],
  ["os/myapp.js",3940,"59799bb29d9d835626f3f9e52a7e193caca7c46eb4d5e2a4efa01104e947dc4d"],
  ["os/myapps.js",21872,"69c9b9aa7363a094ab9b8c812202dd1c7eccabf3eb2e1b0c26367bb32a37be5e"],
  ["os/applab.css",9006,"ef9143fb02744e0d078fdc228262f61f204c05163d64277e70dd59a684d2aac1"],
  ["os/skin/MyApp.css",293,"0127a76e56713f4a6a6d6e560bd09615666946572b5a0e6502cc8a3e24eb1a2f"],
  ["os/Developer.html",1293,"fb8dfd321fa85b183f19d5ecb55650e256aabdfd62af051e42f30c19f1fa4aad"],
  ["os/market-api.js",11213,"bc2788665029ea0fe7660d4d8f8a3c9105298975994bd6c70f2f07b17fbeb91a"],
  ["os/shared/markup.mjs",727,"b19344e398056c3bdce68069b416c74f77d5d1a3c1d0db8d76eeeec81d38ddf9"],
  ["os/bridge.js",181178,"11e013149f77baaa51e8ef78cd1b61f60c8538df6e9a9e4392de24aeeb82229a"],
  ["os/bridge.css",28909,"16ff31539ff6593d1063894ca40ed07a1c49f1c091eeb5d3880968a0aecff7f4"],
  ["os/skin/kit.css",22618,"13156138e651de55b61c764ddea7ef28fe78c2c1f79f34107dae0b70530d706e"],
  ["os/skin/aero.css",2365,"97fe8ce10afef3c6d9b7c9809d8b2ce2bccc7716fcdefa188ddb887ec58d2713"],
  ["os/skin/motion.js",12836,"439cbe531859f895d08de7074b134eacff0d506e72e7b0be0be217b1978359a6"],
  ["os/i18n.js",259745,"7582c421d3d67cac356e32edbcabe1434965b43fc5658ee793248626e08a4c36"],
  ["yw-idn.js",34256,"7bba178d2025a34e5743907800234d39789ec2b913cdfb3b15c75d5a3f9f0a39"],
  ["yw-sdk.js",5891,"59e6e93a0732933d782662ce34acd311c2a4a44a0b74e801acad14219a758233"],
  ["yw-release.js",8144,"0c33758e16c038e76f75faff9d4d59890b6e68e1e9cf1c9d882f5463f6eb7687"],
  ["os/developer/app.mjs",23666,"fc83c23929ab88f6ea7f8076532197124a2e0410af1312308d23977a988387a3"],
  ["os/developer/example.mjs",2832,"519c1365693666ce2297f92c187975f4e79ba811b0246e79b3fc246192ad1983"],
  ["os/developer/editions.mjs",10718,"16740e474e07bace6f1a647400b8c9a4a85506c50ea5919cc957916a195afd1e"],
  ["os/developer/handoff.mjs",8519,"cfbf325138a62f62299ee9d7dfff3abd0ed2d1c77a7ef63ced5ad9df6bfac0c1"],
  ["os/developer/keys.mjs",3594,"bd10b04d94fa3cd2cc222e43191ba8af464858ee517ee7db340ff33de9b7f4e8"],
  ["os/developer/strings.mjs",43824,"ae39ee7c89860eb9d594b24dcf67d9d824d574c3ea1d1c246214dbf87139fc67"],
  ["os/developer/styles.css",8552,"99b443c4c38d3e610b08baf8ef4bdbfca353eef6cc2da51d268f7a7f972d5403"],
  ["os/developer/player.mjs",9459,"cd9b1ef485da059d479cdfc6a30f8c4ca998e0d1cb845325a60d61aa11ef0647"]
]; // sdk player copies
const STAGE_CUES=["os/stage/cues.mjs","os/stage/showcase.mjs","os/stage/cues.css","os/stage/ambience.mjs",
  "os/stage/strings.mjs","os/stage/figures.mjs","os/stage/backdrop.mjs"];
// PLAY keeps its small lobby and instructions locally only after use.
// No credentials, private game projections or actions go into Cache Storage.
// 芝芝 AI（os/Chizu.html）：打開過才留；芝芝本人（chizu/）有自己的離線清單
const HUB_BUNDLE=["os/Chizu.html","os/chizu/app.mjs","os/chizu/hub.css","os/chizu/peek.webp"];
// 遊戲（os/Games.html）：打開過才留；封面看到才載
const GAMES_BUNDLE=["os/Games.html","os/games/app.mjs","os/games/catalog.mjs","os/games/saves.mjs","os/games/games.css"];
// 旅行（os/Travel.html）：打開過才留；地圖資料用到才載，不進啟動清單
const TRAVEL_BUNDLE=["os/Travel.html","os/travel-steps.js","os/travel/app.mjs","os/travel/cx.mjs","os/travel/store.mjs","os/travel/engine.mjs","os/travel/ai.mjs",
  "os/travel/trips.mjs","os/travel/worlds.mjs","os/travel/steps.mjs","os/travel/from-wander.mjs","os/travel/card.mjs","os/travel/geo.mjs","os/travel/styles.mjs","os/travel/globe.mjs","os/travel/map.mjs",
  "os/travel/land-110.mjs","os/travel/land-50.mjs","os/travel/places.mjs","os/travel/travel.css"];
// 自動定位（yw-locate.js）認城市用的表：打開過才整組留著，換版後離線也認得
const CITY_TABLE=["os/travel/places-cn.mjs","os/travel/geo.mjs","os/travel/places.mjs"];
const SHARED_AUDIO = "os/shared/voice.mjs";
// Entering a group broadcast only retains static assets. Never cache
// rosters, transcripts, signalling, authentication or permission decisions.
const AIR_BUNDLE = ["os/Air.html", "os/air/app.mjs", "os/air/styles.css", "os/air/dusk.svg",
  "os/air/music.mjs", "os/air/program.mjs", "os/air/script.mjs", "os/air/poll.mjs","os/air/audition.mjs", "os/air/replay.mjs", "os/air/bookmarks.mjs", "os/air/questions.mjs", "os/air/session.mjs", "os/air/strings.mjs", "os/air/views.mjs"];
const SHARED_UI = ["os/shared/markup.mjs", "os/shared/uuid.mjs"];
// A previously used knowledge base needs both the on-device document
// service and its editor. No query or model response enters this cache.
const FILES_BUNDLE = ["os/Files.html", "os/files.mjs", "os/files.css", "os/work-files.js", "os/work-files.css", "os/work-editor.mjs", ...SHARED_UI];
// 用過 GitHub 頁的人離線也打得開（看得到帶進來的倉庫與改動數）；GitHub 的回應從不進快取。
const GITHUB_BUNDLE = ["os/GitHub.html", "os/github.mjs", "os/github-api.js", "os/github-files.mjs", "os/github.css"];
// Retain the editor and file paths for a previously visited dressing room.
// Only a prior renderer download opts into its heavy runtime.
const STAGE_BUNDLE=["os/Stage.html","os/stage/app.mjs","os/stage/cast.mjs","os/stage/media.mjs",
  "os/stage/views.mjs","os/stage/backdrop.mjs","os/stage/strings.mjs","os/stage/stage.css",
  "os/stage/cues.mjs","os/stage/cues.css","os/stage/story.mjs","os/stage/story.css","os/stage/ambience.mjs","os/stage/picture.mjs",
  "os/stage/direction.mjs","os/stage/routes.mjs","os/stage/sample.mjs","os/stage/figures.mjs"];
const OUTFIT_BUNDLE=["os/Avatar.html","os/avatar.css?v=20261221looks","os/avatar.js?v=20261221looks",
  "os/skin/Avatar.css","os/wardrobe.js?v=20261221looks"];
const VIEWER_BUNDLE=["os/avatar-stage.html","os/avatar-store.js?v=20261221looks","os/avatar-stage.js?v=20261221role","os/l2d-emotion.js"];
const STUDIO_PATH=[...STAGE_BUNDLE,...OUTFIT_BUNDLE,...VIEWER_BUNDLE];
const STAGE_PATH=[...FILES_BUNDLE,...WORKSPACE_BUNDLE,"os/mood-store.js","os/album-store.js","os/rating.js"];
const RENDER_2D=["vendor/live2d/live2dcubismcore.min.js","vendor/live2d/pixi.min.js","vendor/live2d/cubism4.min.js"];
const RENDER_3D=["vendor/three-vrm/three-vrm.bundle.min.js"];
const TABLE_BUNDLE = [
  "os/Table.html", "os/table/styles.css", "os/table/observatory.svg", "os/table/app.mjs", "os/table/ui.mjs",
  "os/table/postcard.mjs", "os/table/atlas.mjs", "os/table/atlas-editor.mjs", "os/table/views.mjs", "os/table/session.mjs", "os/table/strings.mjs", "os/table/story.mjs",
  "os/table/workshop.mjs", "os/table/portable.mjs", "os/table/performer.mjs", "os/table/voice.mjs", SHARED_AUDIO,
  "os/Modules.html", "os/modules/app.mjs", "os/modules/catalog.mjs", "os/modules/library.mjs",
  "os/modules/strings.mjs", "os/modules/views.mjs", "os/modules/styles.css", "os/modules/library.svg", SHARED_LIVE
];
const TRPG_BUNDLE = ["os/TrpgClub.html", "os/trpg.css", "os/trpg.js", "os/trpg-modules.js",
  "os/trpg-rules.js", "os/trpg-gm.js", "os/trpg-scenes.js"];
// 禮物商城：打開那一頁、或在聊天與通話裡按「送禮物」才載，不進安裝清單
const GIFTS_BUNDLE = ["os/Gifts.html", "os/gifts.css", "os/gifts.js", "yw-gifts-live.js"];
// Only migrate the weekly editor for people who opened TA's schedule.
// 琴譜（TA 寫的鋼琴小品）：打開過才留著，不放進第一次安裝的清單
const NOCTURNE_BUNDLE = ["os/Nocturne.html", "os/nocturne.css", "os/nocturne.js", "os/nocturne-staff.js", "os/nocturne-page.js"];
// 一起看書：同樣打開過才留著
const READ_BUNDLE = ["os/Read.html", "os/read-side.js", "os/read-side.css", "os/skin/Read.css"];
const SCHEDULE_BUNDLE = ["os/Schedule.html", "os/schedule.css?v=20261221impact", "os/schedule.js?v=20261221impact", "os/schedule-week.mjs", "os/skin/Schedule.css"];
const MEMFILE_BUNDLE = ["os/MemFile.html", "os/memfile.css", "os/memfile.js"];   // 記憶檔案（聊天室的確認卡、記憶館、聊天設定進來）
const LIFE_BUNDLE = ["os/LifeFile.html", "os/lifefile.css?v=20261221topic", "os/lifefile.js?v=20261221find", "os/skin/LifeFile.css"];
const TA_PHONE_BUNDLE = ["os/TaPhone.html", "os/ta-phone.css", "os/ta-phone.js", "os/skin/TaPhone.css"];
const DREAM_BUNDLE = ["os/Dream.html", "os/dream.css?v=20261217b", "os/dream-store.js?v=20261221grant", "os/dream.js?v=20261221grant", "os/dream-sharing.mjs", "os/skin/Dream.css"];
// Shared adapter helpers stay in the shell. Page modules follow their
// document across upgrades, including visits saved by pre-split versions.
const LETTERS_PAGE = ["os/Letters.dc.html", "os/adapt/letters.js", "os/skin/Letters.css"];
const PLAYER_PAGE = [
  "os/Music.dc.html", "os/adapt/music.js", "os/skin/Music.css",
  "os/music-lyrics.js", "os/music-3d.js", "os/music-styles.js", "os/music-gramo3d.js"
];
const MOMENTS_PAGE = [
  "os/Moments.dc.html", "os/adapt/moments.js", "os/skin/Moments.css",
  "os/skin/moments-wechat.css", "os/skin/moments-social.css", "os/alts-moments.js",
  "os/moments-social.js", "os/moments-wechat.js", "os/moments-live.js"
];
const CLOCK_BUNDLE = ["os/Clock.dc.html", "os/adapt/clock.js", "os/clock3d.js", "os/slash.js", "os/skin/Clock.css"];
// 用過 ANGEL.NET 才保留整套程式，斷網可管理分享權限。無影音串流、使用者貼文或 API 快取。
// Feed / profile pages and the original portrait picker share these
// static assets. Never prewarm an unopened app or scan private uploads.
const PORTRAIT_FILES = [
  ["avatars/angel-a01.webp",11024,"a1717cce624c34e8856136ddb60559d00efe35346ab8a0b4149249a0d0ecd928"],
  ["avatars/angel-a02.webp",16734,"86c120924da334d0ab29eae09ec3fc2ff2e4671cbb8dc41190704548491a7654"],
  ["avatars/angel-a03.webp",9530,"fec5be674b19c9f1bdc9de1ace9a10191d11e3d6c1432c1171a861e1c19c6b6b"],
  ["avatars/angel-a04.webp",10136,"e236c158a50a5ad548c3c26b26abc70265d5d086455da98ae76f6046c6edd9c0"],
  ["avatars/angel-a05.webp",9954,"4862035afd0266d1a35f330b83c2be1dffdf2fa6b9f11f20ec8cee34fb2057fa"],
  ["avatars/angel-a06.webp",10122,"b8e7604002a49058fc7d33803d70ea26a3811bd5017f2c38e90b536783ce358c"],
  ["avatars/angel-a07.webp",3896,"c53ce35e23b32560d21de32674fb497256eea9cc2543d9193d10fbcfe10535fc"],
  ["avatars/angel-a08.webp",6540,"d4c628c64436ff33061f7d1cdc69e56636adc2dd5713426190472ef0fea1ad08"],
  ["avatars/angel-a09.webp",10992,"82d870a677129011f5e2c5e72c97e66d4b934acfd15b11d658116dd9e62f1806"],
  ["avatars/angel-a10.webp",8856,"a1244e4f323276747d0c52d94a43e8e16f70aaabd96b215b7d97d1acc243a810"],
  ["avatars/angel-a11.webp",9592,"9fabb1b5e5fa4df5a9cd4f8901f966dcc4862945bd6dc7a96b698a9873c187a3"],
  ["avatars/angel-a12.webp",4214,"a99d27c40d18762ba4fea4c86bd15ece0016b573328da6c6378ef2e6c88db9b7"],
  ["avatars/angel-a13.webp",4980,"4fcb556c69bfa5d43fa325991a1780fc1d1642758c38fe4da86dff10da00279c"],
  ["avatars/angel-a14.webp",8164,"19a18560011a2fb41a45741ef43fcce2d488e32cedca63a674ff07908c0d547b"],
  ["avatars/angel-a15.webp",5276,"c13505fcdd4f415f6554dfdac92a1e5ad2b34ca7ec2f6396f1aedda08fd3da77"],
  ["avatars/angel-a16.webp",7718,"942c4dd5efa04e0275dec63e592a1036a1967aadd13e42fc273f4b5d9fce3067"]
];
const ANGEL_PORTRAITS = PORTRAIT_FILES.map(row=>row[0]);
const PORTRAIT_PINS = new Map(PORTRAIT_FILES.map(row=>[new URL(row[0], SCOPE).href,row]));
// Stamp the document and its matching reader together on offline upgrade.
const ANGEL_THREAD_FILES = [["os/Angel.html",5543,"13ef41c3932cf7c34632f0629a2cf7bf021b0e9169444f6aa38a023f16bf3b0d"],["os/angel/an-core.js?v=20270101cards",27927,"026178bbc0b70021cb284581ee5c103b725b3aafdcfbeb97a43d6a22da77fa0b"],["os/angel/an-feed.js?v=20270101thread",52864,"2e050e322aa8419c226b20f262e07c1ae6eda93d2b019110c56a4f0cc6aac33b"],["os/angel/an-people.js?v=20270101cards",35763,"39faf4ee54501897df3a1e1ef32a5c9e1390b69a8b58dafbb3577efbc5651e74"],["os/angel/an-space.js?v=20270101cards",52939,"0ad4ad124f3a9cd93f52d3ab0b0d1b6acd70e4b1eefb1d2083efe58a6af5a2c5"]];
const ANGEL_BUNDLE = [
  "os/Angel.html", ...ANGEL_PORTRAITS, "os/ncm-client.js", "os/angel/angel.css?v=20261230sora2",
  "os/air/dial.css", "os/air/dial.mjs", "os/air/dial-plan.mjs", "os/air/dial-engine.mjs", "os/air/dial-point.mjs", "os/air/dial-carry.mjs",
  "os/air/carry.mjs", "os/air/album.css", "os/air/album.mjs","os/air/album-list.mjs","os/air/mixdown.mjs", "os/air/story.css", "os/air/letters.mjs", "os/air/cue-index.mjs", "os/air/repeat.mjs", "os/air/story.mjs","os/air/offline-story.mjs","os/air/original.mjs",
  "os/angel/an-core.js?v=20270101cards", "os/angel/an-feed.js?v=20270101thread", "os/angel/an-people.js?v=20270101cards",
  "os/angel/an-club.js?v=20261222myday", "os/angel/an-room.js?v=20261217af", "os/angel/an-library.js?v=20261220lineup", "os/angel/studio.mjs", "os/angel/special.mjs", "os/angel/ensemble.mjs","os/angel/partners.mjs", "os/angel/relay.mjs", "os/angel/relay-engine.mjs", "os/angel/playlist.mjs", "os/angel/lineup.mjs", "os/angel/shelf.mjs", "os/angel/recording.mjs", "os/air/voiceover.mjs", "os/air/compressed.mjs", "os/air/wav.mjs", "os/air/program-file.mjs", "os/angel/an-fm.js?v=20261221dial",
  "os/angel/an-space.js?v=20270101cards", "os/angel/an-works.js", "os/angel/an-works.css", "os/angel/an-settings.js?v=20261221slots", "os/angel/an-main.js?v=20261230sora"
];
// 聊天朗讀和 ANGEL FM 共用外殼的播放程式。用過其中一個入口時，
// 換版前就要備好程式，不能等到下次連網。音檔及角色資料不在此清單。
const VOICE_OUTPUT = "yw-voice-out.js";
// A returning browser may open its previously used voice settings as
// soon as the worker activates. The shared scripts have startup
// digests. Never re-download identical copies or carry old code forward.
const VOICE_CORE = ["yw-voice-api.js","yw-moss-live.js","yw-stt.js","yw-audio.js"];
const VOICE_SETTINGS = ["os/Voice.html","os/voice.js","os/voice.css","os/call-language.js","os/call-panel.js","os/call-singing.js","os/call-score.js","os/call-study.mjs","os/call-study.css","os/call-panel.css","os/call-rhythm.js","os/call-sense.js",
  "os/voice-pick.js","os/voice-pick.css","os/voice-lib.js"];
// A shared skin only needs the reader. Wallpaper playback does not start
// the project database or the editor. A previously used editor can reopen
// immediately after an offline update and publish a new composition.
const WALLPAPER_FILES = ["theme-studio/desktop.mjs","theme-studio/scene.mjs",
  "theme-studio/boards.mjs","theme-studio/home-scenes.mjs"];
const THEME_READER = ["theme-studio/runtime-bridge.mjs","theme-studio/core.mjs",
  "theme-studio/boards.mjs","theme-studio/persistence.mjs","design-system/theme-index.json",
  "theme-studio/bootstrap.mjs"];
const THEME_FILES = ["theme-studio/studio.mjs","theme-studio/studio.css","theme-studio/art-editor.mjs",
  "theme-studio/art-panels.mjs","theme-studio/art-strings.mjs","theme-studio/art.css","os/shared/markup.mjs",
  "theme-studio/token-preview.mjs","theme-studio/glass-runtime.mjs","theme-studio/history.mjs",
  "theme-studio/package.mjs","theme-studio/materials/scene-provider.mjs","theme-studio/materials/quality.mjs",
  "theme-studio/materials/scheduler.mjs","theme-studio/materials/shaders.mjs",
  "theme-studio/materials/svg-adapter.mjs","theme-studio/materials/webgl-renderer.mjs"];
// Keep an active device runner separate from the optional editor. Only
// static files are eligible. Run histories, reviews and API requests never
// enter Cache Storage. The versioned MCP import is the one in Flow.html.
const FLOW_COMMON = [
  "os/flow/legacy-sse.mjs", "os/flow/registry.mjs", "os/flow/calendar-file.mjs", "os/flow/graph.mjs",
  "os/flow/schema.mjs", "os/flow/structured.mjs", "os/flow/transforms.mjs"
];
const FLOW_RUNNER = [
  "os/flow/browser.mjs", "os/flow/calendar-access.mjs", ...FLOW_COMMON, "os/flow/runtime.mjs", "os/flow/applications.mjs",
  "os/flow/changes.mjs", "os/flow/costs.mjs", "os/flow/cron.mjs", "os/flow/events.mjs",
  "os/flow/memory.mjs", "os/flow/personal.mjs", "os/flow/planner.mjs", "os/flow/resources.mjs",
  "os/flow/schedule.mjs", "os/flow/skills.mjs", "os/flow/store.mjs", "os/flow/ui.mjs", "os/flow/table-brief.mjs"
];
const FLOW_BUNDLE = [
  "os/Flow.html", ...FLOW_RUNNER, "os/flow/bootstrap.mjs",
  "os/flow/studio.css", "os/flow/studio.mjs", "os/flow/calendar-panel.mjs", "os/flow/tasks.mjs", "os/flow/team-panel.mjs",
  "os/flow/team.mjs", "os/flow/brief-panel.mjs", "os/flow/agent.mjs", "os/flow/agent-panel.mjs",
  "os/flow/canvas.mjs", "os/flow/cloud.mjs", "os/flow/cloud-panel.mjs", "os/flow/cloud-handoff.mjs", "os/flow/cloud-metrics.mjs", "os/flow/cloud-compare.mjs", "os/flow/cost-panel.mjs",
  "os/flow/diagnostics.mjs", "os/flow/fields.mjs", "os/flow/library.mjs", "os/flow/link.mjs",
  "os/flow/remote.mjs", "os/flow/validate-worker.mjs"
];
// The public course files are independent. Warm neither the school nor
// unread languages during chat startup. Only carry a complete known course.
const ACADEMY_BUNDLE = [
  "os/Academy.html","os/academy-index.js","os/academy-data.js","os/academy.js","os/academy.css",
  "os/academy/questions.js","os/academy/exam.css","os/academy/exam.mjs",
  "os/academy/attempts.mjs","os/academy/core.mjs"
];
const ACADEMY_COPIES = [
  ["os/academy/ja.json",248220,"ebecd1b5a7734e15abd7ca4c1e162006801dca7c58d52292f8d36676d43da64a"],
  ["os/academy/ko.json",377088,"8aa7d08462f88a5fb2dee526929e3783dd4ea59145d82d63cd76513266228b9c"],
  ["os/academy/en.json",91655,"6aa968b7ff1976c013e08bd90c06ca7ad06731118740222117cb27be5ecca7c2"],
  ["os/academy/zh.json",128489,"5d76084e7d28b48f73963a7fa658fc5cf6ce14518e5484632cf183711d689687"],
  ["os/academy/fr.json",185633,"30a4dda80a9b6cd7d3c6e9b705f7bc964af277a9ba67caca5edc0c307e0b79ff"],
  ["os/academy/de.json",108258,"07cd17d3b9f13ad9971a09834168f96b876264db3220ed6507c2dabf79baff40"],
  ["os/academy/es.json",189018,"71bf86a3d476abc2b440157541a317a58b8833643146b303005c787c38592a78"],
  ["os/academy/it.json",138378,"e0b7fa1133c2df702cd61ab3413d9d6332889835502e5766116224728b9a20a9"],
  ["os/academy/pt.json",99973,"677bf214e96f167b8e0a80714ce469efe53be85f142ebeff651a71b55d2e414b"],
  ["os/academy/ru.json",173262,"8cd0765f5c4ac6c21f749477c97639a6deb262c5ffc0d4e6d47a5e10809683b5"],
  ["os/academy/th.json",24400,"40e1a2607f4397b97e8a9869a979cf31cc250e50efae02f4017ef8065b195104"],
  ["os/academy/vi.json",151199,"d946dfa1ee09ae8fb49229a7bb61192ae506601b906c62ed713e9c38c4584a4d"],
  ["os/academy/id.json",105807,"e966ab86b6edd072936f3b0ef4b11ed684cc0e4752125eeb73b85025fe664371"]
]; // academy copies
const ACADEMY_PINS = new Map(ACADEMY_COPIES.map(row=>[new URL(row[0],SCOPE).href,row]));
const ACADEMY_LESSONS = new Set(ACADEMY_COPIES.map(row=>row[0]));
// Preserve the whole group client after the first visit. Shared chat
// components already in REOPEN don't need to be requested a second time.
// The notebook is usable offline with text and navigation alone. Do not
// require the optional 3D runtime for reviewing or deleting a correction.
const MEMORY_BUNDLE = ["os/Memory.html","os/memory.css","os/memory-tidy.css","os/skin/Memory.css","os/memory.js","os/memory-shore.js","os/image-memory.js","os/memory-eyes.js","os/memory-vec.js","os/memory-tidy.js","os/memory-3d.js","os/memory-3d-lite.js","os/memory-layout.mjs"];
const GROUP_BUNDLE = ["os/Group.html","os/group.css","os/group.js","os/group-info.js","os/group-call-card.js","os/group-look.css","os/group-look.js","os/finder/group.mjs","os/skin/Group.css"];
// 群通話：第一次從群聊右上角打開才下載，不放進啟動清單
const GROUPCALL_BUNDLE = ["os/GroupCall.html","os/call-language.js","os/call-rhythm.js","os/call-sense.js","os/group-call.css","os/group-call.js","os/group-call.mjs","os/group-choir.mjs","os/call-singing.js","os/call-score.js"];
// Only the public friend client travels with a downloaded entry point.
// The server still authenticates the room, consent and every text post.
const LINK_BUNDLE = ["os/Link.html","os/link.css","os/link-directory.js","os/link.js","os/link-call.js","os/link-media.js","os/link-together.js","os/link-questions.mjs","os/link-practice-panel.mjs","os/link-practice.mjs","os/link-plans-panel.mjs","os/link-plans.mjs","os/link-agenda-panel.mjs","os/link-agenda.mjs","os/link-correction.mjs","os/link-correction-panel.mjs","os/link-book.mjs","os/link-book-panel.mjs","os/link-profile-review.mjs","os/finder/link.mjs","os/finder/link-panel.mjs","vendor/qrcode-generator/qrcode.js"];
// Only re-open the public Social client after a visit. Never cache account RPC responses.
const SOCIAL_BUNDLE = ["os/Social.html","os/social/style.css","os/social/app.mjs","os/social/ui.mjs","os/social/icons.mjs","os/social/model.mjs","os/social/feed.mjs","os/social/safety.mjs","os/social/echo.mjs","os/social/echo-keys.mjs","os/social/echo-voice.mjs","os/social/echo-worklet.js","os/social/stars/app.mjs","os/social/stars/boards.mjs","os/social/stars/planets.mjs","os/social/stars/catalog.mjs","os/social/stars/cottage.mjs","os/social/stars/directory.mjs","os/social/stars/duet.mjs","os/social/stars/interests-data.mjs","os/social/stars/interests.mjs","os/social/stars/library.mjs","os/social/stars/outfit.mjs","os/social/stars/people.mjs","os/social/stars/picker.mjs","os/social/stars/portrait.mjs","os/social/stars/reconcile.mjs","os/social/stars/rooms.mjs","os/social/stars/service.mjs","os/social/stars/stage-voice.mjs","os/social/stars/stage.mjs","os/social/stars/stage-ktv.mjs","os/social/stars/tag-language.mjs","os/social/stars/tag-words.mjs","os/social/stars/topics.mjs","os/social/stars/ui.mjs","os/social/stars/universe.css","os/social/stars/work-picker.mjs","os/social/stars/workshop.mjs","os/social/stars/art/atlas.webp","os/social/stars/art/covers.webp","os/social/stars/art/extra.webp","os/social/stars/art/moments.svg","os/social/stars/art/nocturne.webp","os/social/stars/art/voyage.webp","os/social/radio.svg","os/social/cat.svg","os/call-practice.mjs","os/call-score.js","icons/icon-96.png"];
// Public, locally scripted onboarding includes its offline art and audio.
const GUIDE_BUNDLE = ["os/Onboarding.dc.html", ...[
  "app.mjs","icons.mjs","engine.mjs","motion.mjs","spring.mjs","mini.mjs","mini.css","sandbox.mjs","sample.mjs","shell.mjs","style.css","scripts.json",
  "zh-Hant.json","zh-Hans.json","en.json","ja.json","ko.json","sky.webp","world.webp"
].map(file=>"os/onboarding/"+file)];
// The original script is embedded in the first-chat room.
// Generated hashes are for public assets only. The lesson cursor never enters Cache Storage.
const FIRST_CHAT_FILES = [["os/FirstChat.dc.html",31317,"c0d22644e28602abc51afb03e9772f3d185a543e70b55bd1e3953b6bd192dbe1"],["os/first-chat.js",24055,"94f4e293278b9aa9bd746b47cf8c67822a8aa1f33e7631480c1d4cdac1b47582"],["os/first-chat.css",7148,"1aab37b39ee93ad150e63fc6c20785ad1230c47d4b630830d57a0f342e265ecc"]];
// Public wallet UI only. A balance, confirmation or ledger response never
// enters these caches. First time visitors download it when they open Pay.
const WALLET_FILES = [["os/Pay.html",2217,"0abc774d67ce179c95ccd19b40cc9f4561ff7be6a504e684d167a17d6678a736"],["os/pay.css",22089,"203e4c17e40054ee29a39a10468d64399a0e88ade209c972c4b5ed6d75dcdd91"],["os/pay-ask.js",27161,"34f826b7b8396befeccb442542e11f56927cab0c91ab3001ac492f29f0f8c674"],["os/pay.js",72435,"2f53b9653dfa45514eb693c6a19ff3b2514261470b8a36462167f7ff27749181"]];
const WALLET_BUNDLE = WALLET_FILES.map(row=>row[0]);
const FIRST_CHAT_BUNDLE = FIRST_CHAT_FILES.map(row=>row[0]);
const FIRST_CHAT_DOC = new URL(FIRST_CHAT_BUNDLE[0],SCOPE).href;
// Optional local diagnostics. No first-launch preloading or external CDN.
const VITALS_BUNDLE = ["os/page-vitals.mjs", "vendor/web-vitals/web-vitals.js"];
const FRAME_PROBE = ["os/frame-run.mjs"];
// Every 3D surface can return offline once visited. No cold preload.
const SCENE_SHARED = ["os/scenes/runtime.mjs", "vendor/three/warmth-r186.mjs"];
const COIN_SCENE = ["os/scenes/coin.mjs", ...SCENE_SHARED];
const MAP_SCENE = ["os/scenes/views.mjs", ...SCENE_SHARED];
// 經典版新霓市從「會先載入」改為「進入才載入」。舊版有入口時，
// 換版前要保留整組程式與樣式。首次安裝仍沿用輕量流程。
const CITY_VIEW = ["neon-rpg.js","neon-rpg.css","neon-iso25d.css","neon-galgame.css","yw-closet.css","neon-upgrade.js","neon-iso25d.js","neon-galgame.js","yw-closet.js","neon-upgrade.css","yw-city3d-guard.js"];
const APP_REOPEN = [
  CITY_VIEW,
  ["os/pet.js"],
  [...VOICE_SETTINGS, ...VOICE_CORE],
  [...LETTERS_PAGE, "os/letter-box.js"],
  [...PLAYER_PAGE, "os/ncm-client.js", "os/music-shelf.js", "os/music-feel.js", "os/music-local.js", "os/music-net.js", "os/music-src.js"],
  [...MOMENTS_PAGE, "os/char-alts.js", "os/favorites.js"],
  COIN_SCENE, MAP_SCENE,
  FIRST_CHAT_BUNDLE, WALLET_BUNDLE, GUIDE_BUNDLE, VITALS_BUNDLE, FRAME_PROBE, SOCIAL_BUNDLE,
  [...LINK_BUNDLE, SHARED_REVIEW, "os/group-look.css","os/group-look.js"],
  [...MEMORY_BUNDLE, "os/state-engine.js","os/context-menu.js","os/favorites.js","vendor/three/three.min.js"],
  [...GROUP_BUNDLE, "os/favorites.js","os/ja-reading.js","os/chat-files.js","os/chat-files.css","os/chat-docs.js"],
  [...ACADEMY_BUNDLE,...SHARED_UI], ...ACADEMY_COPIES.map(([path])=>[path]),
  [...FLOW_BUNDLE, "os/mcp.js?v=20261216-mobile1"], FLOW_RUNNER,
  THEME_READER,WALLPAPER_FILES,[...new Set([...THEME_FILES,...THEME_READER,...WALLPAPER_FILES])],
  OST_BUNDLE, SHORTCUTS_BUNDLE, [...NOTES_BUNDLE, ...NOTE_REVIEW, SHARED_REVIEW, "os/notes/book.mjs"], [...WORLD_BUNDLE, "os/favorites.js"], [...ALBUM_BUNDLE, "os/favorites.js", "os/image-memory.js"], CONNECT_BUNDLE, IDENTITY_BUNDLE,
  [...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js", ...FILES_BUNDLE],
  [...FILES_BUNDLE, ...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js"],
  [...GITHUB_BUNDLE, ...FILES_BUNDLE, "os/mcp-vault.js"],
  [...WIDGET_BUNDLE, "os/shared/markup.mjs"], LOCK_BUNDLE,
  ...["os/Developer.html","os/MyApp.html"].map(entry=>[entry,...SDK_BUNDLE.filter(p=>p!==entry),"os/shared/markup.mjs"]), [...MARKET_BUNDLE,...MARKET_SHARED],
  [...TRAVEL_BUNDLE, "os/shared/markup.mjs", "os/album-store.js"], [...GAMES_BUNDLE, "os/shared/markup.mjs"], [...HUB_BUNDLE, "os/shared/markup.mjs", "os/mcp-vault.js"],
  [...AIR_BUNDLE, "os/air/program-file.mjs", ...SHARED_UI, SHARED_LIVE, SHARED_AUDIO, "os/stage/cast.mjs"],
  [...TRPG_BUNDLE, ...TABLE_BUNDLE, ...FILES_BUNDLE, ...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js"],
  [...TABLE_BUNDLE, ...TRPG_BUNDLE, ...FILES_BUNDLE, ...WORKSPACE_BUNDLE, "os/mood-store.js", "os/album-store.js"],
  ...[STAGE_BUNDLE,OUTFIT_BUNDLE].map(([entry])=>[entry,...STUDIO_PATH.filter(p=>p!==entry),...STAGE_PATH]),
  VIEWER_BUNDLE,
  // Upgrading a previously opened ANGEL also keeps its receipt entry in
  // Workspace usable immediately offline, without preloading either app on first install.
  [...ANGEL_BUNDLE,"os/myapps.js",VOICE_OUTPUT,"os/air/music.mjs","os/shared/uuid.mjs",...WORKSPACE_BUNDLE,"os/mood-store.js","os/album-store.js"],
  NOCTURNE_BUNDLE, READ_BUNDLE, SCHEDULE_BUNDLE, GIFTS_BUNDLE, LIFE_BUNDLE, MEMFILE_BUNDLE, [...GROUPCALL_BUNDLE,"os/chat-err.js","os/chat-err.css","os/group-turns.mjs","os/voice-stream.js"], TA_PHONE_BUNDLE, [...CLOCK_BUNDLE,"os/demo-chars.js"], [...DREAM_BUNDLE,"os/rating.js"]
];
// 聊天擴充由 adapt/chat.js 動態載入。換版若只保留 Main，斷網時會少了封檔、
// 回覆版本等功能。第一個檔案是各組的入口，舊版已存過才保留這組。
// 題庫另算，避免只打開聊天室就下載整份資料。
// The four cooperating parts of an already cached inbox must advance
// together. Reuse matching, pinned files without fetching them again.
const INBOX_REOPEN = ["os/wx.js","os/wx.css","os/wx-manage.js","os/friends.js"];
// A previously opened photo viewer must work on the first offline launch
// after an upgrade. Do not pull the viewer on devices that never cached it.
// Main chat can cache the story reader without ever opening Group.
// The sticker library and the chat roster handshake must also work
// immediately after an update, before the optional warm-up can run.
// A cached viewer or stylesheet from an older build was downloaded by
// every ordinary chat. Only the art library proves a scene was requested.
const VN_SCENE = ["os/vn-art.js","os/vn.js","os/vn.css"];
const VN_ADDONS = ["os/vn-pack.js","os/vn-skin.js"];
const VN_FILES = [["os/vn-entry.js",15169,"52c5af401f45952adb16138ba779804fa0dcf9663d2ba16067844f597ced87da"],["os/vn-art.js",46967,"042cba35ac05cda4ab6272c355490e00a6626802a47dcdd70812a56f8cd7854b"],["os/vn.js",230253,"0f4db8b141c86c2eee3920bb2f70f7628bcf95a75559750d99f3f6e73aedfbdd"],["os/vn.css",64411,"402a9753449c410d2363ba41144ab1a2a85ad174019ada5d745aa6153bdfe14f"],["os/vn-pack.js",22851,"958a5470a769b738a2a5dd49215452741011e1eda0a033c351ec0ca59ab504c5"],["os/vn-skin.js",12004,"4ee027e5f23391d7301380f7ec960b56bef0674bf0e83436f418b7115b63a497"]];
// Keep both halves of the emoji palette available after an upgrade, but
// don't fetch either of them for an installation that never cached it.
const CHAT_EXTRAS = ["os/stk-plus.js", "os/pinch-view.js", "os/douyin-together.js", "os/emoji.js", "os/emoji-art.js"];
// Opening an audio or video call loads these together. History photos can
// use the album helper independently without enabling a whole call bundle.
const CALL_VIEW = ["yw-call-monitor.js","os/call-panel.js","os/call-singing.js","os/call-score.js","os/call-study.mjs","os/call-study.css","os/call-panel.css","os/call-rhythm.js","os/call-language.js","os/call-sense.js","os/call-stream.js","os/call-capture.js","os/call-screen.mjs","os/call-notes.mjs","os/call-scribe.js","os/call-webrtc.js","yw-call-monitor.css","yw-call-extras.js","yw-call-extras.css","yw-call-l2d.js","yw-call-l2d.css","yw-call-avatar.js"];
// Only restore optional call modules and readings that were actually loaded.
const CALL_MODELS=["os/call-vad-worker.js","os/call-vad.wasm","os/call-yue.wasm","os/call-lid.wasm","os/call-end.wasm","os/call-text.wasm","os/call-encoder.wasm","os/call-pack.mjs","os/call-pack-worker.mjs","os/call-turn.mjs","os/call-turn-worker.mjs","os/call-diction.mjs","os/finder/jyutping.json","os/finder/cmu-en.bin","os/call-practice.mjs","os/call-take.mjs","vendor/ort/ort.wasm.min.mjs","vendor/ort/ort-wasm-simd-threaded.mjs"];
const OPTIONAL_PANELS = ["yw-cohab.js","yw-cohab.css","os/pc-studio.mjs",...CALL_VIEW,...CALL_MODELS];
// Older installations cached the entire studio under the launcher URL.
// Verify and refresh that URL independently of the optional editor.
const SHELL_EXTRAS = ["yw-discover.js","os/w3d-gpu.js","yw-pcstudio.js",...OPTIONAL_PANELS];
const CHAT_REOPEN = [
  INBOX_REOPEN, VN_SCENE, ...VN_ADDONS.map(path=>[path]), ...CHAT_EXTRAS.map(path => [path]),
  ["os/chat-tidy.js", "os/chat-tidy.css"],
  ["os/chat-chapters.js", "os/chat-chapters.css"],
  ["os/chat-channels.js", "os/chat-channels.css"],
  ["os/chat-travel.js", "os/travel-steps.js"],
  ["os/chat-more.js", "os/chat-more.css"],
  ["os/chat-files.js", "os/chat-files.css", "os/chat-docs.js"],
  ["os/chat-forms.js", "os/chat-forms.css"],
  ["os/chat-real.js", "os/mood-store.js", "os/state-engine.js"],
  ["os/quick-chat.js", "os/quick-chat.css", "os/quick-list.js", "yw-quick-core.js", "yw-quick.css", "os/ta-world.js", "os/ta-world.css"],
  ["os/chat-call.js", "os/chat-call.css"],
  ["os/call-review.mjs","os/call-study.mjs","os/call-study.css","os/call-language.js","os/todo-core.js"],
  ["os/chat-gift.js", "os/chat-gift.css"],
  ["os/chat-voice.js", "os/chat-voice.css", "os/voice-skin.js", "os/voice-skin.css", VOICE_OUTPUT],
  ["os/audio-chat.mjs"],
  ["os/chat-whisper.js"],
  ["os/chat-topics.js"],
  ["os/topics-data.js", "os/chat-topics.js", "yw-hans.js"]
];
// 開場主題的手機材質：一次只用一個，用過的那個換版時一起更新，其餘不下載。
const DREAM_SKINS = ["abyss","vapor","christmas","valentine","gothic","amethyst"].map(id => "os/skin/dream-" + id + ".css");
// 靈動島造型：一款一個小檔，用到才下載（不在 yw-warm 裡），這台裝置存過的那幾款換版時保留。
const ISLAND_SKINS = ["warmth","glass","letter","lace","pixel","rain","mono","sprout","doodle","tears","dialup","skywin","candywin","capsule","scrapdot","scrapbow","crystal","bluefly","jadedesk","liquid","riso","ribbon","tide","syrup","syrupmint","onyx","curtain","snow","street","grove","chapel","custard","pocket","soda","green","sky","ink","butter","plane","lime","dusk","night","mint","abyss","vapor","christmas","valentine","gothic","amethyst"].map(id => "os/island-skins/" + id + ".css");
// Preserve shared geometry only for a saved scene. A launch on reduced
// motion does not need to warm the renderer or unrelated themes.
const LAKE_PATH = "os/abyss-scene.js";
const OPENING_VIEW = ["os/Abyss.html", "os/abyss-bridge.js", "os/abyss-render.js?v=20270101panel", "os/crystal-boot.js?v=20270101frames"];
const OPENING_FILES = [["os/opening/season.mjs",72886,"5e2dd33db695eca08296b3d5a55edbdc64faf164b4e404fec47f683fcc0ba60c"],["os/opening/christmas.mjs",35337,"f8e1d489dece673bb2eb5717e7913e987309b5a7f378f6446c722617f0c5fde6"],["os/opening/gothic.mjs",175531,"69bfde74bc79314ececbf01f9d46020a9406d28b6d433d8408a140897a9c8760"],["os/opening/valentine.mjs",199053,"60215d2452d1e0aeb07bed9d9cf4e7e59abf8b018c01c90209ee92a628745702"],["os/opening/vapor.mjs",108345,"0e70912e1ccf4a1a597ae65b22b925fb5bc9ce3de394a96e63e088011abc0331"],["os/abyss-scene.js",738726,"79abde17295e8a58311a362d5b654ff7bce205b36546c5fa8b6a151942a187b4"]];
const OPENING_PATHS = OPENING_FILES.map(row=>row[0]);
const OPENING_BUNDLES = OPENING_PATHS.filter(path=>!path.endsWith("/season.mjs"))
  .map(path=>path===LAKE_PATH?[path,...OPENING_VIEW]:
    [path,LAKE_PATH,...(path.endsWith("/vapor.mjs")?[]:["os/opening/season.mjs"]),...OPENING_VIEW]);
// Carry forward only previously cached input engines. The handwriting
// worker also imports its engine and must match the same build.
const IME_FILES = [["os/ime/zh.js",53338,"0e28819dc65d776a332c0966c5ac2240b9db828a675ca71c91fc3d35dd1cecd6"],["os/ime/ja.js",15004,"9c1fe7af99c4fdb22ce63a9beccd0f7c5dc8a9d7e84181d0219d78e553a5dfe2"],["os/ime/ko.js",5147,"fdf2ad1bb9d0d96376599c87260803e19b416981e4769678db27485d5f35f2e7"],["os/ime/hw.js",31807,"0e54318de55099ec158e3c1c79208eebe6b17a3a548988839e326663ce5cb5aa"],["os/ime/hw-worker.js",515,"ee4e328542844068e0671da4e2271bf7ca06e143ced95f1366be7a96657e4914"]];
const IME_PATHS = IME_FILES.map(row=>row[0]);
const IME_REOPEN = IME_PATHS.map(path=>path==="os/ime/hw.js" || path==="os/ime/hw-worker.js"
  ? [path, path==="os/ime/hw.js" ? "os/ime/hw-worker.js" : "os/ime/hw.js"] : [path]);
const LAZY_REOPEN = [...IME_REOPEN, ...OPENING_BUNDLES, ...SHELL_EXTRAS.map(path=>path===CALL_VIEW[0]?CALL_VIEW:[path]), ...VOICE_CORE.map(path=>[path]), ...CHAT_REOPEN, ...ANGEL_PORTRAITS.map(path=>[path]), ...DREAM_SKINS.map(path => [path]), RENDER_2D, RENDER_3D, [WEATHER_CORE], WEATHER_CODE, CITY_TABLE, ...ISLAND_SKINS.map(path => [path])];
// Public files for optional chat layouts. Never enumerate the previous
// cache or request the other layouts just because one was opened.
// Generated by tools/check/offline-carry.mjs.
const CHAT_STYLE_COPIES = [
  ["os/character-themes/base.css",30230,"417b999d795624715ce168af492f9dfd842c932728cf90a594994caf281bbc21"],
  ["os/character-themes/campus.css",9807,"fd6e392ac749d22ad6b6e44a024256548d4098f9aa75af3e151283a7d00b755f"],
  ["os/character-themes/film.css",7343,"ba2374819e13229e47bc54310b134db7a691b1704cf3028ab2867b48c89426e3"],
  ["os/character-themes/img/campus-d-pv.webp",2320,"d2d5ec6dfa64d2a9a1783519e12cf85f92227c20a2a8810a93f689455df13343"],
  ["os/character-themes/img/campus-dp.webp",26336,"3f9d3c13f161422cd4aafbf5e962c3e4dca8143e3ad9a376fe5773eeb7d95a48"],
  ["os/character-themes/img/campus-dw.webp",32068,"09843669e27762bfedc9ad9e073ee88b07f6480c9b5d6c3da186ffa5aead2e20"],
  ["os/character-themes/img/campus-n-pv.webp",1284,"d934026ffe271b27e217e144eb406c9bf3025d11ee4be7d8de822a087f8e6667"],
  ["os/character-themes/img/campus-np.webp",46304,"f1a887ce5383b61e91ab52363bd5ee3867d7264821edd572c896407814052612"],
  ["os/character-themes/img/campus-nw.webp",60902,"f2bdf86370368c5fdc131212919572db8e7ee0ee2fdf0db2e9f0cf5524488d91"],
  ["os/character-themes/img/film-d-pv.webp",2880,"1dafee9101fe97c3334ebe86aec10a85daea71120b283415a03bbadc58e05925"],
  ["os/character-themes/img/film-dp.webp",59930,"aabeb4a28d83b363b2fd30f9ef59dc191bd6fc1324864d969f54d007c2adbc70"],
  ["os/character-themes/img/film-dw.webp",36876,"7a2761e2d56d34f670143a46234ce9b320bff1f5bdf2596bfb72cb2be8e956c4"],
  ["os/character-themes/img/film-n-pv.webp",2508,"98497d291d3a4d23920b390d26cef5e52ef253a3d2ba804f1e846500bd925493"],
  ["os/character-themes/img/film-np.webp",57448,"cf1a1fc63e40b884eef4628eb867119bca9a4b668147d729b4ff7c2d503cb720"],
  ["os/character-themes/img/film-nw.webp",37928,"298901d07667584ccc2caa3d4b6fc69d60e3c319208250f49cc1b60c821cf9a3"],
  ["os/character-themes/img/letter-d-pv.webp",1606,"c8ded796525bcb13757c1652396fbb7ee04aa05ccf57ef82f632775d6c88ddfd"],
  ["os/character-themes/img/letter-dp.webp",21500,"4022dea31a936ca97e4400d23658042363786d35c2ac172fd94fb42141946875"],
  ["os/character-themes/img/letter-dw.webp",24898,"cbc95732f0ebf55f7dc49deae26d9ad1879dc9a8747cfc21a1ae94ab756849c5"],
  ["os/character-themes/img/letter-n-pv.webp",1124,"4cf6e24aa32968f2a041517ff3ca7c12d64d982f3b0818340647853b5fe050ca"],
  ["os/character-themes/img/letter-np.webp",23448,"ed28b59bc03c8de1b88069e4481cc59ad074c83174d5e8652d8b1c5148a6476f"],
  ["os/character-themes/img/letter-nw.webp",25182,"8ebcf295fba47df343ffa73be2f28b15c825e769732a9c0452fc22408a13fc47"],
  ["os/character-themes/img/metro-d-pv.webp",1768,"cf5db4b72fce1329f57f3d62c4376d895f3164283069973731ca76ba35475b2b"],
  ["os/character-themes/img/metro-dp.webp",27022,"ac88f2e47741a12c15ebea6b960d61f5575718c900e811c550c8ea8cdd16288d"],
  ["os/character-themes/img/metro-dw.webp",39406,"78ea9b9627efe167c561e00060d5e72af7888fe6d5f1727f6678343edd24d8a9"],
  ["os/character-themes/img/metro-n-pv.webp",3034,"8c2255067de3d5e20924da062e13b525519495dd2f29bf25055c7757447b5288"],
  ["os/character-themes/img/metro-np.webp",43144,"11adb34581e33093a49f9647533c394a806e1561660e50a31900dd72991b1d8d"],
  ["os/character-themes/img/metro-nw.webp",60794,"54ec4c8db93359f5d0ef29b7a64abbf0b285e6e5eaed279b28a16548beb80cb0"],
  ["os/character-themes/img/trial-d-pv.webp",1892,"0bb0d68b6cef5749c01fb65de49fb1e623a4d5d775bc5f0d67f2fe34f6e828ac"],
  ["os/character-themes/img/trial-dp.webp",45428,"33a2144c4587669aeb1a7db787520dba45f5d5fb7d62689238d95c3a69c08500"],
  ["os/character-themes/img/trial-dw.webp",57560,"c3401881a125b76a27595f5e9d5ab1cace621d9912976b8cfc2d088b65b98846"],
  ["os/character-themes/img/trial-n-pv.webp",2826,"ad771c9909d11e936c824273e417f6c0d9469b9e87f98560ee9c5a7e81ab2de8"],
  ["os/character-themes/img/trial-np.webp",53160,"34743acb581f0bbbafcd759abde5d5d1328dbd1d8bab968faae0cf035dd7ead6"],
  ["os/character-themes/img/trial-nw.webp",58584,"07efcb249b15aedcc9576cd3906c09028aa8e4e12aa33d34bf877f4e6ca086f7"],
  ["os/character-themes/img/velvet-d-pv.webp",5200,"04d3768ce8e41e51503321a92f028bcec57baa490fcfcae0a3707fdb51691439"],
  ["os/character-themes/img/velvet-dp.webp",49062,"27253fe7a0c25a81b86b0a6755094f07df9bbacac6a005fc89ccb6beb0665494"],
  ["os/character-themes/img/velvet-dw.webp",59310,"d0a2123625c287a200851625c935a797625102b1461268d71282b77ce7378701"],
  ["os/character-themes/img/velvet-n-pv.webp",4054,"d0fb012f95525d502aedacc094c8c94a601261d54683b1a8930c9d9bd0eed232"],
  ["os/character-themes/img/velvet-np.webp",42558,"823010ce076862ce73a9d74d92e6f41f491f6bdf666195363a3574e30b781805"],
  ["os/character-themes/img/velvet-nw.webp",50346,"2f0c57b8ea50b99d6697208b9b85685590d78d7e1618e65ece4ba3f10c17e06b"],
  ["os/character-themes/img/y2k-d-pv.webp",1944,"875ac42b1753231b6bf4f578688c61512095dafdfac29dfd8e0ed2ff8ad50362"],
  ["os/character-themes/img/y2k-dp.webp",27044,"b33caeec7f3958571733d789d2024427a9c69945bdbcf6ddf9cd56902309d2eb"],
  ["os/character-themes/img/y2k-dw.webp",33774,"8f5a7b3c4c49377d884796e20d3354489ece71f7213cbae9af383153cdcbbc93"],
  ["os/character-themes/img/y2k-n-pv.webp",3202,"502d63089e4da4f4f5e1931796593d9920375f8fdcc05044b1ccf26d456cf9ec"],
  ["os/character-themes/img/y2k-np.webp",29204,"73814efc3f75f352915785258356bcf23657a571524d66368f15f7c56db1a777"],
  ["os/character-themes/img/y2k-nw.webp",37082,"ff3b9e63ed1e7b026944620c539f9d10fb087d96b4843eef45a906b3bf701b16"],
  ["os/character-themes/letter.css",8586,"e3c0249d6c17ee99266dafa39f7cb894bb4570ddb2e382308da9dcc2b746a9da"],
  ["os/character-themes/metro.css",6708,"0e29d95a86e4024d8fb89d552858372ff829153fa0e4b5dba6f961daef1b5693"],
  ["os/character-themes/trial.css",6164,"829f175f34ce7eea79309fdcfec4da22396752a8d96ec9e115c0f4fe2d27f892"],
  ["os/character-themes/velvet.css",9173,"aa70010ca7de89729b3190e1c2726cde79c127f63817204e0d2e3914a8e406ef"],
  ["os/character-themes/y2k.css",6715,"3eaff1bdc7c95529f0f9c83c3dd414c289c8eb4e07037ab9906a96e200466934"],
  ["os/chat-styles/chapel.css",48027,"9b06aae9411f90bf4810c2ff32fce7a51d2ca4bfdc0002bd19472305744b8161"],
  ["os/chat-styles/curtain.css",11537,"ca40e4ef87c47d0fc3a239799c5494c0b8156705e1d4d1294049548174021381"],
  ["os/chat-styles/custard.css",42157,"de41165dce6b292540d1ece343dfa92417e428b517f5ef5d290b88db324b4840"],
  ["os/chat-styles/grove.css",9933,"1d51e9858addf5d9494fd2b7f3fc63d217c06be1125ad8ee2a347c2ac13a33dd"],
  ["os/chat-styles/img/chapel-day-p.webp",68218,"cc68add43f42dae730a78688cf794629e16ec07f70eeac760007d279a83cafdd"],
  ["os/chat-styles/img/chapel-day-w.webp",69372,"245bd849a28cd560c379da91ea8c78551437715848af31ca84f24422f584bed8"],
  ["os/chat-styles/img/chapel-night-p.webp",66706,"2d3a91588b1a0240e8b0433fc0344371f9acecd49ddef7e0a269cb65860d641b"],
  ["os/chat-styles/img/chapel-night-w.webp",67626,"ed0b76b6190a0f4914ef6880d7cab9705be88adbaab03120fa9f17706be8e27f"],
  ["os/chat-styles/img/curtain-day-b.webp",2442,"7b434b479acbf489c1a42748834536ae3edb13c8fa426333676e6768cf1bb5d8"],
  ["os/chat-styles/img/curtain-day-p.webp",61726,"4ee8b74742ff1b4fca2dbeb2dce911c609ad9bbe51af2308498669a30326a044"],
  ["os/chat-styles/img/curtain-day-w.webp",58318,"b2a50d6ce7e4af050f14f5df4f1ba75638459749de30d61882240f9af1ebf0af"],
  ["os/chat-styles/img/curtain-night-b.webp",1708,"191d95b003f293ac34bcc9985a8cf37603640f9491d5a2630b998b9c799fc0f3"],
  ["os/chat-styles/img/curtain-night-p.webp",50370,"a54c474139bfad1a47b6dff2e09144de0d3d9895b0c4ad6f8d68bba7136244a5"],
  ["os/chat-styles/img/curtain-night-w.webp",68258,"ccd6da99624cb7c81020873e562e2de6fdda25950e12b66cfa2ea45b36f14268"],
  ["os/chat-styles/img/curtain-pv-night.webp",866,"dfb881191bf50d57b0d5638ad04f868a72ac9c40ed8f0d7811421b44e092d113"],
  ["os/chat-styles/img/curtain-pv.webp",1136,"ca7d068ddf5fb7d356a078d6ea28408b37dacb51309068d82c544c002a31e856"],
  ["os/chat-styles/img/curtain-weave.webp",4616,"2a11af1356c0c8df5a9b8b3ee16f74c2da67e80e8bdaba0cf8ad272284be816e"],
  ["os/chat-styles/img/custard-dessert-day.webp",29734,"7506486d25d4964bfe34185c83c38bd90d09e9d498a2014a5c69108fa5dbe07d"],
  ["os/chat-styles/img/custard-dessert-night.webp",30866,"43b35b6d6b98e6b8fe60a28ce9937915cc389ac6fd6c138e1b92c12eca36f905"],
  ["os/chat-styles/img/grove-day-b.webp",4388,"14585496e196dba1493ad13f3c58eea71fc0056b84571d6426b7563b2baa517d"],
  ["os/chat-styles/img/grove-day-p.webp",69666,"5962a165f394a7ac420afd69e2687d79b5d41360ce105d2691a5f480fc21bffb"],
  ["os/chat-styles/img/grove-day-w.webp",70644,"1068c9f5ea601e39a47b6ff826a0898ec0e0176bb35397693d7c060f8e31ef1d"],
  ["os/chat-styles/img/grove-night-b.webp",2160,"fd6af554d7e6e122ca86c723dc6d5c663ae10b95cdda60c266becc7a1bd56bb6"],
  ["os/chat-styles/img/grove-night-p.webp",67890,"234d5d8fe800dca1d65cde3a8d81dbd5ca20a4058508fc636a395257c09452ff"],
  ["os/chat-styles/img/grove-night-w.webp",73310,"92ff119104efe814b1bfd17b7f87434fc3fa5874f30afee49425076b4a2b7aab"],
  ["os/chat-styles/img/grove-pv-night.webp",1612,"b607892b250008b463154c8cf6d803a6b36a5884cea6a5ec42651e998eac2122"],
  ["os/chat-styles/img/grove-pv.webp",2922,"ffcc23198e0381cf94f60ec2ec26994162bb6d9247323aa0566ccf04a828ebf4"],
  ["os/chat-styles/img/snow-day-b.webp",1824,"e8d3b00a7cce9747cb677dac66f3159b67d7e159eecec71bcb0ec75be20fe756"],
  ["os/chat-styles/img/snow-day-p.webp",63284,"b3aaa2f977da91b53e8e5382badeb43cb1c738877de9e51fac921d53ff57e292"],
  ["os/chat-styles/img/snow-day-w.webp",66070,"2d82d5141bcfa6e9c4f3c4c6d06f704ce8530c7baf0348adce3731edfa0ad2ae"],
  ["os/chat-styles/img/snow-night-b.webp",2116,"56184e8ed4179bfbf9ff9e3de020f51183283d89013c3be1b7d4cde7c82eb8a5"],
  ["os/chat-styles/img/snow-night-p.webp",72118,"7c241db57cb7823b7624d463f9e3ec1b2b1ea324726f1424039e53757cfdce36"],
  ["os/chat-styles/img/snow-night-w.webp",63086,"8584ce033210fd9aec38357dff7535a1f491056d53f4985f8a7090ac0e5d8503"],
  ["os/chat-styles/img/snow-pv-night.webp",1264,"1ce28e6b12cb7fd481d872aafbb4ecd158672ba798643e608ebb47ba82b9fc04"],
  ["os/chat-styles/img/snow-pv.webp",1380,"6c29dadf8f42349d8da00de0e1b413a8edcca5fad06f4d090157e66a09a6cc7e"],
  ["os/chat-styles/img/street-day-b.webp",3022,"78d5fd39f88afa75820641582234929a826d71de402956c805c157491ffc0aef"],
  ["os/chat-styles/img/street-day-p.webp",61754,"dfae2dba8275f2b3d396f792aa996888fedc3cd0e952061fcbb98515c0514e9b"],
  ["os/chat-styles/img/street-day-w.webp",67562,"6166c62e1910db933cffdfd790f92c7a88a8915cb9de6641de244ba3b7076f2b"],
  ["os/chat-styles/img/street-night-b.webp",2370,"31b7afc1a5c92f176971fb3eda4e002db1e7625d8786e23e48fef7fb4f4c6e8e"],
  ["os/chat-styles/img/street-night-p.webp",60228,"429e537f771e2ccd3b067c65bcc61b48a569e39668d2f7b9710f8b9ebedc2ada"],
  ["os/chat-styles/img/street-night-w.webp",64578,"6dc332a014e0d4fb9ee29a3fc155180c43ef56adf2af1cbbbaab0c547720160f"],
  ["os/chat-styles/img/street-pv-night.webp",1526,"564a3076f83f05ecc3f1f68506ed32a3e41ffc35c7c3bd259d6ae85d733ed36c"],
  ["os/chat-styles/img/street-pv.webp",2366,"b98ee7ed96636ab6c846f58d92fa1cb1cee42626364125f4f2611ef9d938fc57"],
  ["os/chat-styles/pocket.css",46324,"8fafa6d7c91c71902bd8f3b4e852e472a3b09faebd7c8fb00d9049276a6003ae"],
  ["os/chat-styles/scene.css",34841,"f50d05b73c7441b70bc7a47869e872b3b1f97a5c2d82321078c21be28eda8fa3"],
  ["os/chat-styles/snow.css",12903,"76c31d880b97accd8ecd6a2d70f535398856dfdb58a526b87a0c15867d81597d"],
  ["os/chat-styles/soda.css",48072,"2cb9009466c05f9f63ba11386e13771398d7665903b8fd0b31143c18a5aefc4a"],
  ["os/chat-styles/street.css",11478,"a8ad257158e5bfde7fe11bb24df7f30aaa14ac54155772ab87391739967d671a"]
]; // chat style copies
const PROFILE_SCRIPTS = ["os/mcp-chat.js", "os/shop-chat.js", "os/snoop-chat.js"];
// The public roster is immutable. Activate a replacement only with
// the exact compressed bytes pinned by this release.
const ROLE_PACK = ["roles/packs/86cc028d3d90b4cfafd3153aba158019b44e1795be09c8cbccea3d0d15da6e92.bin",1312661,"86cc028d3d90b4cfafd3153aba158019b44e1795be09c8cbccea3d0d15da6e92"];
const ROLE_URL = new URL(ROLE_PACK[0], SCOPE).href;
// This style used to ship inside the base CSS, including two copies of its
// wall. Keep all three originals available on upgrade and idle warm-up.
const APPLE_FILES = [["os/skin/green-apple/wall-a64aaa16eb54.webp",21702,"a64aaa16eb543583d4fb54ed1ee5c5628140914b7d5a3afc984dfda8f02a1a77"],["os/skin/green-apple/apple-1db719bc80bd.webp",6120,"1db719bc80bd6482412c8e4620092ea76208ac866e6b5f01b5599eafddc34bdd"],["os/skin/green-apple/header-d2c5fde301a6.webp",41072,"d2c5fde301a64596a058b4bc69e88f34ec1bc17d4672864d2b20f49542751413"]];
const APPLE_ART = APPLE_FILES.map(row=>row[0]);
// Generated by tools/check/offline-carry.mjs. These used to be in index.app.js.
const ENTRY_MODULE_FILES = [["os/classic/characters.mjs",129326,"c2058437c46435d162946805104b0b0afb502091e9a0b3de01b57db5063f4775"],["os/classic/daily.mjs",34728,"d03c1879a4ccb5c9db32c8cc2a801d9d6e8856bb5449e3473ecd14d498c73f5c"],["os/classic/personal.mjs",99426,"b3867501077cf19c118159569ad089b43bedfb33790c75b157dd85e55df7c311"],["os/classic/city.mjs",42363,"a3f403f7d0ecde688a25a0cbde4f30c765f03f0b5f06b443bf4959a1c07b4199"],["os/classic/social.mjs",78311,"5764f33178e5dae9bc26b8261319529bde7f8ee283152a4b0027869b404ba278"],["os/classic/chat.mjs",126658,"14363b442f79d58e1116fb295e7020a6271189044b3580210717ad1ab0f98242"],["os/classic/profile.mjs",36107,"50b24bf35e677c88f23a6a8e7a6923b5a0f706af58d07e05527995e8eac197fe"],["os/classic/residence.mjs",53031,"5a9705c480178d503c300239d38983a36f7673d374978830d7992f5ef8b0afb8"],["os/classic/pet.mjs",12276,"16e611457c2e41d2f9053570a92ec055c56bd73e45eafe0a391e64e37c5fa3bb"],["os/classic/market.mjs",17023,"9cfc78db31dc525127adbb4cd8db58f6f55cf9d7f16c130ab76f2f9624c0141c"],["os/classic/services.mjs",20862,"7cbd2d4bfec5d9ecb4a4f253bda517cb8ef3b7721a9fd72815962988a3af5d63"],["yw-angel.js",171438,"66b240264f99ff2e209b8c6b9c4dbc115dad817c8368a3fb65a18a4a605dde30"],["yw-angel-room.js",230358,"0be3b050fb5a86d981dde3abb1c6f5617cf7cf3047ec336ea2be657951d24be6"],["yw-angel-social.mjs",76945,"9a4bcd7808a7f68036c7eda25560441052e2332fd3a2ce00699932bb6de60435"],["yw-angel-activity.mjs",49715,"b63eaf6fe48816cc01bab99bb8c7d696f5a13e8ed8534d706057851bdabbea9f"],["os/douyin-player.mjs",54944,"3c569e0927c738f0ed28c3d04fe11d43260e03439aa595bb589f4e60daf6d6a3"],["os/models/anthropic.mjs",492539,"719238950493e515df5c2b3752597fedc0e3547adb15fc473ff507f30efbdaa9"],["os/link-dialogue.mjs",89134,"13d5db7c2b7ec15e83a28491d78fef0017daf24e70b5f49fd5d42ca7993b9526"],["yw-phone-routes.mjs",61594,"6ffcf30b9927edd49c0410cfd2192e2d913effb9f647b288bf601dd5274f9a48"],["yw-classic-routes.mjs",83904,"ba9f851654d6fbb0f80ba0c9929d9960d0f4adc7f26598ff95a1770bd04a4dd5"],["yw-role-routes.mjs",69403,"f8e3ec9f117bf4b8463c62c7c249eaba3128e78fbfb444a0b82d250d33ea1b13"],["yw-editor-routes.mjs",60149,"89aedc75137e9b259ddbfcddd7cedab587a5bd7b95beca0d725bfb03cbaac1c2"],["yw-memory-routes.mjs",67514,"bc26009766aaac29776212cb61c7676e46c86315d2bb5f3040625580eb3b9527"],["yw-life-routes.mjs",47523,"75b2209dccb0dbb2017f1fcb3e66e72262529c08b64576e3026caffbc687b7d2"],["yw-history-routes.mjs",68533,"0ca211e37d213d3cb4e50752b62c7744c010656f1d16c1177545f0bd2bba5029"],["yw-action-routes.mjs",44972,"8e89003e04abf8b1b50cd1539e5aebc1f998431bf1cdf6144c1ff8890cf43719"],["yw-sticker-routes.mjs",21900,"97db5a8d8bb954d630bf361a398c2ee2102ee338f470062f04624a4851278437"],["yw-social-routes.mjs",17491,"337d94d5400e82c4bb0fd4bfb76429836746bfc4b9055a3de74e6012b261fbc0"],["yw-room-routes.mjs",17557,"6c02aa16919500a0f5a1f7b3b0cf37595d678a777a9ed1ce2f6fcdfb8343491c"],["os/classic/renderer.mjs",307291,"bd77a4ef90c8ef53e74642f18af612870668b203120ba7258cbd6daef8c05ce7"],["os/classic/shell.mjs",204620,"d23371c80e1b4db4ede1a24fe0ec246320cca2496c0ccfebff82d327d8afa2e4"]];
const ENTRY_MODULES = ENTRY_MODULE_FILES.map(row=>row[0]);
const EXACT_PUBLIC = new Map([
  ...IME_FILES.map(row=>[new URL(row[0],SCOPE).href,row]),
  ...OPENING_FILES.map(row=>[new URL(row[0], SCOPE).href,row]),
  ...ENTRY_MODULE_FILES.map(row=>[new URL(row[0], SCOPE).href,row]), [ROLE_URL, ROLE_PACK], ...PORTRAIT_PINS,
  ...APPLE_FILES.map(row=>[new URL(row[0], SCOPE).href,row])]);
const SHELL_LIST = [
  // Keep the first four warm-up slots for the entry document and its
  // dependencies. A stalled optional download must not block revalidation.
  "index.html", "index.app.js", "index.app.css", "yw-sqlite.wasm",
  "index.classic.css", "yw-save-worker.js", "offline.html", "manifest.webmanifest",
  ROLE_PACK[0], ...APPLE_ART,
  "os/topics-data.js", ...ENTRY_MODULES,
  ...NOTES_BUNDLE.filter(path => !SETTINGS_BUNDLE.includes(path)), ...NOTE_REVIEW, ...ALBUM_BUNDLE, ...GROUP_BUNDLE, ...MEMORY_BUNDLE,
  "os/chat-err.js", "os/home-chat.js", "yw-chat-sync.js", "yw-gift.js", "yw-call-avatar.js", "os/char-alts.js", "os/char-gone.js",
  "os/dream-store.js", "os/music-shelf.js", "os/music-ta.js", "os/meituan-agent.js", "os/shop-agent.js", "os/snoop.js", "os/ws-tools.js",
  "os/chat-err.css", "os/chat-call.css", "os/chat-call.js", "os/call-review.mjs", "os/chat-gift.css", "os/chat-gift.js", "os/chat-more.css", "os/chat-more.js", "os/chat-files.css", "os/chat-files.js", "os/chat-docs.js",
  "os/chat-channels.css", "os/chat-channels.js", "os/chat-sing.css", "os/chat-sing.js", "os/chat-tidy.css", "os/chat-tidy.js", "os/chat-chapters.css", "os/chat-chapters.js", "os/chat-travel.js", "os/chat-visit.css", "os/chat-visit.js",
  "os/audio-chat.mjs", "os/chat-whisper.js", "os/lumina/lumina-icon-256.webp", "os/sing-client.js",
  "os/voice-skin.css", "os/voice-skin.js", "os/wx-manage.js",
  "yw-quick-core.js", "yw-quick.css", "yw-quick.js", "os/quick-chat.js", "os/quick-chat.css", "os/quick-list.js", "os/ta-world.js", "os/ta-world.css",
  "yw-idn.js", "yw-composer.js", "os/moments-stories.js", "os/moments-feed.js", "yw-cohab-core.js", "yw-cohab-api.js", "yw-music-api.js", "os/i18n.js", "os/chat-locale.css", "os/chat-search.js", "os/language-prefs.js", "yw-nl.js", "yw-tone.js", "yw-mind.js", "yw-memfile.js", "yw-chapters.js", "yw-clip.js", "yw-pay-ask.js", "yw-persona.js", "yw-shadow.js", "yw-timelab.js", "yw-lock.js", "yw-voice-api.js", "yw-singlab-api.js", "yw-cover-api.js", "yw-relay.js", "yw-websearch.js",
  "yw-taphone.js", "yw-agency.js", "yw-human-sense.js", "yw-living-soul.js", "yw-events.js", "yw-todo.js", "yw-files.js", "yw-stage.js", "yw-widgets.js", "yw-sdk.js", "yw-extensions.js", "os/group-turns.mjs", "os/chat-search-index.mjs", "os/chat-search-worker.js",
  "neon-upgrade.css", "neon-rpg.css", "neon-iso25d.css", "neon-galgame.css", "yw-closet.css", "yw-discover.css", "yowen-id.css", "yw-audio.css", "yw-sing.css",
  "yw-music-companion.css", "yw-call-monitor.css", "yw-call-l2d.css", "yw-theme-tokens.css", "yw-visual.css", "yw-cohab.css", "yw-native.css",
  "neon-upgrade.js", "neon-rpg.js", "neon-iso25d.js", "neon-galgame.js", "yw-closet.js", "yowen-auth-config.js", "yowen-supabase.js", "yowen-id.js", "yw-cloud-save.js", "yw-cloud-choice.mjs", "yw-cloud-merge.mjs", "yw-cloud-text.mjs", "yw-cloud-memory.mjs", "yw-cloud-library.mjs", "yw-cloud-boards.mjs", "yw-cloud-board-view.mjs", "os/shared/widget-labels.mjs", "yw-cloud-notes.mjs", "os/notes/book.mjs",
  "os/Agent.html", "os/agent.css", "os/agent-page.js", "os/agent-settings.mjs", "os/chat-agent.mjs", "os/warmth-agent.js",
  "yw-diag.js", "yw-official.js", "yw-cores.js", "yw-ads-config.js", "yw-ads.js", "yw-notice.js", "yw-visit.js", "yw-profile-sync.js", "yw-phone-tools.js", "yw-len.js", "yw-hans.js", "yw-music-account.js", "yw-ncm.js", "yw-audio.js", "yw-sing.js",
  "yw-say.js", "yw-call-turn.js", "yw-vfx.js", ...CALL_MODELS, ...CALL_VIEW.filter(path=>path.startsWith("os/")), "yw-call-monitor.js", "yw-call-extras.css", "yw-call-extras.js", "yw-moss-live.js", "yw-call-l2d.js", "yw-stt.js", "yw-voice-out.js", "yw-ring.js", "yw-pcstudio.js", "yw-discover.js",
  "yw-city3d-guard.js", "os/pc-studio.mjs", "yw-cohab.js", "yw-music-core.js", "yw-music-companion.js", "yw-listen-log.js", "yw-native-runtime.js", "yw-screen.js", "yw-screen.css", "yw-device.js", "yw-percept.js", "yw-locate.js", "os/locate-panel.js", CITY_TABLE[0], "yw-percept-collect.js", "os/bluetooth.js", "yw-device-web.js", "yw-device-iphone.js",
  "yw-device-android.js", "yw-device-ios.js", "warmth-os.css", "warmth-os.js", "yw-tutorial.js", "yw-tutorial.css", "yw-share.js", "os/tutorial.json", "vendor/supabase-js.2.119.2.js",
  "design-system/theme-index.json", "design-system/desktop.css",
  "theme-studio/bootstrap.mjs", "theme-studio/studio.mjs", "theme-studio/token-preview.mjs", "theme-studio/core.mjs", "theme-studio/glass-runtime.mjs", "theme-studio/persistence.mjs",
  "theme-studio/package.mjs", "theme-studio/runtime-bridge.mjs", "theme-studio/history.mjs", "theme-studio/materials/scene-provider.mjs",
  "theme-studio/materials/webgl-renderer.mjs", "theme-studio/materials/scheduler.mjs", "theme-studio/materials/quality.mjs", "theme-studio/materials/svg-adapter.mjs",
  "theme-studio/materials/shaders.mjs", ...WALLPAPER_FILES, "theme-studio/studio.css",
  "theme-studio/art-editor.mjs", "theme-studio/art-panels.mjs", "theme-studio/art-strings.mjs", "theme-studio/art.css",
  "os/island.css", "os/island.js", "os/island-skins.js", ...ISLAND_SKINS, "os/call-pill.js", "os/app-switcher.js", "os/app-switcher.css", "os/notify-center.js", "os/music-mini.js", "os/chat-hud.js", "os/chat-hud-ui.js", "os/chat-hud.css", "os/chat-tools.js", "os/chat-tools-ui.js", "os/chat-tools.css", "os/remote-link.js", "os/phone-agent.js", "os/PhoneAgent.html", "os/phone-agent-page.js", "os/remote-page.js", "os/phone-theme.css", "os/pet.js", "os/ost.js",
  // 開場（App 裡的那一份）
  ...OPENING_VIEW, ...OPENING_PATHS,
  // 主畫面
  ...WORLD_BUNDLE,
  "os/Atlas.html", "os/manor/atlas.css", "os/manor/atlas.js", "os/manor/sky.js", "os/manor/portraits.js", "os/manor/shortcuts.js", "os/manor/rooms-models.js", "os/manor/rooms-3d.js", "os/manor/prepare.js", "os/manor/cutaway.js", "os/space-store.js",
  ...["ocean","vapor","christmas","chocolate","rose"].flatMap(theme =>
    ["os/manor/houses/" + theme + ".webp", ...["attic","main","garden","cellar"].flatMap(level =>
      [".webp","-night.webp",".bin"].map(ext => "os/manor/houses/" + theme + "-" + level + ext))]),
  "os/w3d-gpu.js", "os/Manor.html", "os/manor/map.css", "os/manor/map.js", "os/manor/explore.js", "os/manor/furniture.js", "os/manor/surfaces.js", "vendor/three/three.min.js", "os/manor/study.webp", "os/manor/garden.webp", "os/manor/hall.webp",
  "os/manor/atmosphere.js", "os/manor/interior.js", "os/manor/suites.js", "os/manor/reef.js", "os/manor/frost.webp", "os/manor/tide.webp",
  "os/Beta.html", "os/experiments.js", "os/beta.js?v=20261215b", "os/beta.css?v=20261215b", "os/skin/Beta.css",
  ...VOICE_SETTINGS.filter(path=>!CALL_VIEW.includes(path)), ...SETTINGS_BUNDLE, ...PRIVACY_BUNDLE, ...OST_BUNDLE, ...SHORTCUTS_BUNDLE, ...WEATHER_CODE,
  "os/Home.dc.html", "os/bridge.css", "os/bridge.js", "os/lib/react.production.min.js", "os/lib/react-dom.production.min.js", "os/lib/dc-runtime.js",
  "os/icons.js", "os/studio-draft.js", "os/adapters.js", "os/art/bluu-192.webp", "bluu/img/launcher-192.png", "os/letter-box.js", "os/home-boards.js", "os/home-boards.css", "os/home-library.js", "os/desk.js", "os/desk/panel.mjs", "os/desk/pages.mjs", "os/desk/folders.mjs", "os/desk/picker.mjs", "os/desk/desk.css", "os/finder/panel.mjs", "os/finder/catalog.mjs", "os/finder/shortcuts.mjs", "os/finder/pinyin.mjs", "os/finder/readings.json", "os/home-sticky.js", "os/nocturne-widget.js", "os/agenda-widget.js", "os/tone-text.js", "os/weather-bottle/home-widget.js", "os/wall-lib.js", "os/skin/kit.css", "os/skin/aero.css", ...DREAM_SKINS, "os/skin/aero-sky.svg", "os/skin/Home.css", "os/skin/motion.js", "os/statusbar.js",
  // The two opening pages no longer embed duplicate font files.
  "os/fonts/warmth-gate-300.woff2", "os/fonts/warmth-gate-400.woff2",
  "os/fonts/warmth-serif-300.woff2", "os/fonts/warmth-serif-400.woff2", "os/fonts/cormorant-garamond-500.woff2",
  "os/fonts/cormorant-garamond-400-italic.woff2", "os/fonts/cormorant-garamond-500-italic.woff2", "os/fonts/playfair-display-400.woff2",
  "os/fonts/playfair-display-600.woff2", "os/fonts/playfair-display-400-italic.woff2", "os/fonts/pinyon-script-400.woff2",
  "os/fonts/jost-300.woff2", "os/fonts/jost-400.woff2", "os/fonts/jost-500.woff2", "os/fonts/cormorant-garamond-300.woff2", "os/fonts/cormorant-garamond-400.woff2", "os/fonts/playfair-display-900.woff2",
  "avatars/jiangyu.webp", "avatars/gen.webp", "avatars/zero.webp", "avatars/shenyan.webp", "avatars/guwenzhou.webp", "avatars/jiangyubai.webp",
  // 聊天
  "os/Main.dc.html", "os/adapt/chat.js", "os/look-kit.js", "os/chat-look.js", "os/chat-cover.js", "os/chat-glass.js", "os/chat-look.css", "os/bubble-shapes.js", "os/bubble-shapes.css", "os/character-theme.js", "os/character-theme.css", ...["base","letter","velvet","trial","film","campus","y2k","metro"].map(id => "os/character-themes/" + id + ".css"), "os/skin/Main.css", "os/chat-styles.css", "os/chat-styles-art.css", "os/chat-styles.js", ...["app","glass","letter","lace","pixel","rain","mono","scene","curtain","snow","street","grove","chapel","custard","pocket","soda","riso","ribbon","tide","syrup","onyx","plane","dusk","night","mint","sprout","doodle","tears","dialup","skywin","dream","scrap","crystal","bluefly","jadedesk","liquid","green","sky","ink","butter","lime"].map(id => "os/chat-styles/" + id + ".css"), "os/chat-prose.js", "os/wx.css", "os/wx-liquid.css", "os/wx-themes.js", "os/chat-plus.css",
  "os/chat-menu.css", "os/pay-ask.js", "os/screen-chat.js", "os/wx-liquid.js", "os/bond.js", "os/together.js", "os/wx.js", ...LINK_BUNDLE, ...SOCIAL_BUNDLE.filter(path=>!CALL_VIEW.includes(path)&&!CALL_MODELS.includes(path)), "os/link-api.js", "os/link-guests.js", "os/friends.js", "os/emoji-art.js", "os/fx.css", "os/fx.js", "os/emoji.js",
  "os/chat-scroll.js", "os/chat-reveal.js", "os/chat-topics.js", "os/chat-plus.js", "os/chat-pics.js", "os/chat-pics.css", "os/chat-video-store.mjs", "os/chat-vfx.js", "os/stk-plus.js", "os/sticker-names.mjs", "os/char-plus.js", ...PROFILE_SCRIPTS, "os/favorites.js", "os/archive-card.js", "os/archive-lock.js", "os/event-gifts.js", "os/event-card.js", "os/event-reply.js", "os/archive-events.js", "os/chat-menu.js", "os/chat-ops.js", "os/chat-ops.css", "os/chat-live.js", "os/chat-live.css", "os/chat-memfile.js", "os/chat-clip.js", "os/chat-memfile.css", ...FIRST_CHAT_BUNDLE, ...GUIDE_BUNDLE, ...VITALS_BUNDLE, ...FRAME_PROBE,
  ...COIN_SCENE, MAP_SCENE[0], "os/Help.html", "os/help.js", "os/help-review.js", "os/help.css", "os/write-style.js", "os/write-style.css", "os/chat-fav-lite.js", "os/char-lib.js",
  "os/pinch-view.js",
  // 生命檔案（聊天室資料卡、角色搜尋的角色頁、記憶館「看完整成長」進來）：角色的人生故事、成長、經歷、興趣與目標、夢
  ...ACADEMY_BUNDLE, ...ACADEMY_LESSONS,
  SHARED_REVIEW,
  ...SDK_BUNDLE, ...MARKET_BUNDLE.filter(p=>!SDK_BUNDLE.includes(p)), ...STAGE_CUES.filter(p=>!STUDIO_PATH.includes(p)), ...TRAVEL_BUNDLE, ...GAMES_BUNDLE, ...HUB_BUNDLE,
  ...WIDGET_BUNDLE, ...LOCK_BUNDLE, ...AIR_BUNDLE, ...FILES_BUNDLE, ...GITHUB_BUNDLE, ...TABLE_BUNDLE, ...TRPG_BUNDLE, ...STUDIO_PATH, ...RENDER_2D, ...RENDER_3D,
  ...WALLET_BUNDLE.filter(path=>path!=='os/pay-ask.js'), ...ANGEL_BUNDLE, ...WORKSPACE_BUNDLE, ...NOCTURNE_BUNDLE, ...READ_BUNDLE, ...SCHEDULE_BUNDLE, ...GIFTS_BUNDLE, ...LIFE_BUNDLE, ...MEMFILE_BUNDLE, ...GROUPCALL_BUNDLE.filter(path=>!CALL_VIEW.includes(path)), ...TA_PHONE_BUNDLE, ...CLOCK_BUNDLE, ...DREAM_BUNDLE,
  // 角色搜尋（聊天的「角色」分頁、主畫面的「角色搜尋」；取代舊的角色庫 library.js／char-lib-ui.js）
  "os/Library.html", "os/library.css", "os/library-community.css", "os/library-community.js", "os/rating.js", "os/char-card.js", "os/skin/Library.css",
  "os/hub.css", "os/hub-glass.css", "os/hub-blind.css", "os/hub-data.js", "os/hub-engine.js", "os/hub-ui.js", "os/hub-views.js", "os/hub-blind.js", "os/voice-stream.js", "os/chat-voice.js", "os/chat-voice.css", "os/chat-forms.js", "os/chat-forms.css", "os/chat-taisho.js", "os/chat-taisho.css", "os/chat-real.js", "os/vn-entry.js", ...VN_SCENE, ...VN_ADDONS, "os/state-engine.js", "os/mood-store.js",
  ...MOMENTS_PAGE, ...LETTERS_PAGE, ...PLAYER_PAGE,
  // 內建輸入法的程式（很小）；詞庫與筆畫資料不在這裡——第一次選到那個輸入法才下載，由 os/ime/ime.js 自己存在 yw-ime-data
  "os/diary-vault.js", "os/ja-reading.js", "os/ime/ime.js", ...IME_PATHS,
  ...FLOW_BUNDLE, "vendor/fflate/fflate.umd.js", "os/mcp-vault.js",
  ...IDENTITY_BUNDLE, ...CONNECT_BUNDLE, "os/didi.js", "os/connect-mobile.js", "os/connect.css", "os/connect.js", "os/mcp.js", "os/mcp-cards.js", "os/mcp-agent.js", "os/cline.example.json", "os/music-src.js", "os/music-feel.js", "os/music-local.js", "os/music-net.js", "os/music-spotify.js", "os/douyin-together.js", "os/MCP.html",   // 萬物互聯（MCP 工作台；MCP.html 只剩轉址）
  "os/Creator.html", "os/creator.css", "os/creator.js", "os/market-settle.js",   // 創作者收益（創作者商城分潤）
  // 個人頁的徽章（新人見面禮送的紀念徽章）
  
].map((p) => new URL(p, SCOPE).href);
const IN_SHELL = new Set(SHELL_LIST);
// 莊園的佈景、樓層與 3D 引擎在實際使用時才下載，保留離線快取資格（包括 .bin）。
// Keep the original typefaces available for names and text outside the
// opening subsets. Do not download both versions during idle warm-up.
const FALLBACK_FONTS = ["os/fonts/warmth-serif-300.woff2", "os/fonts/warmth-serif-400.woff2"];
const WARM_LIST = SHELL_LIST.filter(url => {
  const path = url.slice(SCOPE.length);
  if (FALLBACK_FONTS.includes(path) || IME_PATHS.includes(path)) return false;
  if (WALLET_BUNDLE.includes(path) && path!=='os/pay-ask.js') return false;
  // The guide requests its own offline bundle after first use. Returning
  // users who never open it need no extra downloads on the Home screen.
  if (VN_SCENE.includes(path) || VN_ADDONS.includes(path)) return false;
  if (GUIDE_BUNDLE.includes(path) || path==="os/call-review.mjs" || path==="os/audio-chat.mjs" || path==="yw-moss-live.js") return false;
  // The cloud save picker imports this helper before any optional app opens.
  if (path === "os/shared/markup.mjs") return true;
  if (OPENING_PATHS.includes(path) || OPTIONAL_PANELS.includes(path)) return false;
  if (COIN_SCENE.includes(path) || MAP_SCENE.includes(path)) return false;
  if (LETTERS_PAGE.includes(path) || PLAYER_PAGE.includes(path)) return false;
  // Keep the previously available offline feed, but don't warm extra themes.
  if (MOMENTS_PAGE.includes(path)) return path === MOMENTS_PAGE[0] || path === "os/adapt/moments.js" || path === "os/skin/Moments.css";
  if (VOICE_SETTINGS.includes(path) || VITALS_BUNDLE.includes(path) || FRAME_PROBE.includes(path) || FIRST_CHAT_BUNDLE.includes(path) || OST_BUNDLE.includes(path) || SHORTCUTS_BUNDLE.includes(path) || WEATHER_CODE.includes(path)) return false;
  if (STUDIO_PATH.includes(path) || RENDER_2D.includes(path) || RENDER_3D.includes(path)) return false;
  if (FLOW_BUNDLE.includes(path) || DREAM_SKINS.includes(path)) return false;
  if (NOTE_REVIEW.includes(path) || path===SHARED_REVIEW) return false;
  if (ACADEMY_BUNDLE.includes(path) || ACADEMY_LESSONS.has(path)) return false;
  if (SDK_BUNDLE.includes(path) || MARKET_BUNDLE.includes(path) || STAGE_CUES.includes(path) || (TRAVEL_BUNDLE.includes(path) && path !== "os/travel-steps.js") || GAMES_BUNDLE.includes(path) || HUB_BUNDLE.includes(path) || CITY_TABLE.includes(path)) return false;
  if (path===DEVICE_ICON) return true;
  if (SOCIAL_BUNDLE.includes(path) || LINK_BUNDLE.includes(path) || GROUPCALL_BUNDLE.includes(path) || GROUP_BUNDLE.includes(path) || MEMORY_BUNDLE.includes(path)) return false;
  if (WIDGET_BUNDLE.includes(path) || LOCK_BUNDLE.includes(path) || AIR_BUNDLE.includes(path) || TABLE_BUNDLE.includes(path) || TRPG_BUNDLE.includes(path) || FILES_BUNDLE.includes(path) || GITHUB_BUNDLE.includes(path)) return false;
  if (ISLAND_SKINS.includes(path)) return false;
  if (path === "os/topics-data.js" || WORKSPACE_BUNDLE.includes(path) || ANGEL_BUNDLE.includes(path)) return false;
  if (ALBUM_BUNDLE.includes(path) || IDENTITY_BUNDLE.includes(path) || CONNECT_BUNDLE.includes(path) ||
      NOCTURNE_BUNDLE.includes(path) || READ_BUNDLE.includes(path) || SCHEDULE_BUNDLE.includes(path) || GIFTS_BUNDLE.includes(path) || TA_PHONE_BUNDLE.includes(path) || CLOCK_BUNDLE.includes(path) || DREAM_BUNDLE.includes(path)) return false;
  if (path.startsWith("theme-studio/")) return path === "theme-studio/bootstrap.mjs";
  return !path.startsWith("os/manor/") && !path.startsWith("vendor/three/") &&
    path !== "os/w3d-gpu.js" && path !== "os/Manor.html" && path !== "os/Atlas.html";
});
// 預先計算的環境光只在軟體繪圖用到時下載，沿用一般頁面快取的容量限制。
const LIGHTS = new Set(["os/w3d-warm-room.bin", "os/w3d-perfume.bin"].map(path => new URL(path, SCOPE).href));
// 換版時可從舊版沿用的固定公開檔。只有本機已有且逐位元組核對相符的檔案才可沿用。
// 路徑、解碼後位元組數、SHA-256、相依群組。用 node tools/check/offline-carry.mjs --write 更新。
const PUBLIC_COPIES = [
  ["icons/apple-touch-icon.png",24392,"5262f31f17fbbbe5ab134d6cb762ba7b38188d55f8c0f352d11d58719ff2f3d5"],
  ["icons/icon-96.png",9477,"4777efe1c068a16b69b0f48afd3e5df15c4acfaeee23b9bed370af603ce36778"],
  ["os/dream-wall/abyss.webp",47474,"ab11ac832f129c30bfea13be6b3670e7e6e03dd3869a0ef8bd8d800f6ef30e7c"],
  ["os/dream-wall/abyss-tab.webp",32132,"38a7e13051b22cdff1fb075962a392be9a13094bbd0af8f6cf0dc53336854946"],
  ["os/dream-wall/abyss-tab-l.webp",33784,"538e4d127635537eeb4273aa945a766e14da356380357e419ecb89b9606e6412"],
  ["os/dream-wall/amethyst.webp",32022,"c90483a6396ec9230dcd8ee4b4274cc28e9de147a77988514396567cf144193f"],
  ["os/dream-wall/amethyst-tab.webp",49786,"b88a67e316f6f17d423a923ecc3ee1f567cbe631483ce91993252b682a1c93e7"],
  ["os/dream-wall/amethyst-tab-l.webp",49172,"c05ce551f0af8124768534c101de4434c76e79cd13457f16f1f5503cdc14b553"],
  ["os/dream-wall/christmas.webp",123916,"1125877e74545251106a94f6008f24310ae8d7e5a20954772776e2fff3edd3bd"],
  ["os/dream-wall/christmas-tab.webp",92542,"1c0d32e7259110ad5e4d3fd080a1c78d3951f9e4f27f690ae6b74f11481b9a09"],
  ["os/dream-wall/christmas-tab-l.webp",77468,"f6474460e865ad7cce941dcf551e5bf8a59c5bc971cc937b1f820b026eb001f5"],
  ["os/dream-wall/gothic.webp",21936,"0b8bf403895c7dc15850719e2a4ef09359b99cca9bb64c480e56d367598ce51a"],
  ["os/dream-wall/gothic-tab.webp",22816,"c3e265bf7d258b72f22a2a07773215e88f5ff894b2d04df6631a702a1a49bd90"],
  ["os/dream-wall/gothic-tab-l.webp",22406,"fda56081a41cbd07646311117afa871a1dd3da2e30b0bd8159e12784a1b12383"],
  ["os/dream-wall/valentine.webp",13594,"a8dfd975cc223212c39a62e0db273e7968fe131f29211101d05cfc0451fb791d"],
  ["os/dream-wall/valentine-tab.webp",14442,"d78a6fd9d795ee3020a06cf442000cbf9999eb7d9f90427c77693d89f89e8504"],
  ["os/dream-wall/valentine-tab-l.webp",10966,"350d520660ca576e647919470b8156528d00add05489a745f57cf070e3866f9d"],
  ["os/dream-wall/vapor.webp",38596,"a014b5a4a11239470fbccb183307fe3b221630e1e100a780578248c6124f7869"],
  ["os/dream-wall/vapor-tab.webp",39500,"adde4b7aaa5365ad8825e124e6ed6f4caf7b94d8c0aa78fbe3034e4d94bc9a67"],
  ["os/dream-wall/vapor-tab-l.webp",45540,"d854d9478e68973f3632accb5c5d71dcbc4fa57dc35142c69019bd5cd50f92db"],
  ["os/dream-wall/christmas-live.webp",84508,"2a91312d248da030fb971e7c863865f24c2384af3290f8cd097d6dddf351edb2"],
  ["os/dream-wall/gothic-live.webp",23064,"a7ac82c0d6deaac5c9933fccb1215cf61ce45e9ad32def60af9257b64029e8b2"],
  ["os/dream-wall/valentine-live.webp",8650,"3e5a348a96ccdc3d43fe791af981c4497890d03540058ea59e5d194a5097ff91"],
  ["os/art/themes/aether-day-p.webp",61804,"025832bf48a7774d32c6a899da14fc8d0b4e7732d2917db51b2df5877b310265"],
  ["os/art/themes/aether-day-w.webp",58724,"cc4cbf77f31a4a26aeb03bd2b7336c3f9bb4c1580bd6c881a0864ad4df0bbc7c"],
  ["os/art/themes/aether-night-p.webp",74214,"442f4ca05e01b0e8a7ec6c398d279c090337eb8ddfe5e4fab2e97b883a730bee"],
  ["os/art/themes/aether-night-w.webp",69992,"df09b64ea1877816611696dcfd185daabba35406c79ba900971c8a7faccef061"],
  ["os/art/themes/apricot-day-p.webp",54812,"c5e49846aa7c8c8f7e5ee5e040dd1ed9b260a84c298c4994d8ea6ea2e5a59a5f"],
  ["os/art/themes/apricot-day-w.webp",66986,"f7f359713d4a13d531895d2bc037d816fc7c625de82cba64137604533ef78ad2"],
  ["os/art/themes/apricot-night-p.webp",38264,"de892bd350ab9c759943d4c9babc6c064001248b8885ae22a84bea0d6b0557ba"],
  ["os/art/themes/apricot-night-w.webp",38580,"ec3c8062ab2a4b5c591d42b54a240bdd1d2f64876f11a69de993bf8c9cc091ed"],
  ["os/art/themes/aurora-day-p.webp",28070,"fd5bde7d006f6dffa0d36f3511ec3e583508eb3cb2993e362d9fddcc08ad9c6c"],
  ["os/art/themes/aurora-day-w.webp",30856,"bbbaea7b35c5d1471f824d178dc8e6519f2a1e456765dd01415f30449dd3abde"],
  ["os/art/themes/aurora-night-p.webp",58416,"d845b1358c95b2636d280def0fa5a2e40480938e7d15c1ad98b62e0297788a82"],
  ["os/art/themes/aurora-night-w.webp",66036,"f9a663d994809f826c6832e8d4f7f3baf0202c62eaaf79483655d27906f31446"],
  ["os/art/themes/berrynote-day-p.webp",65234,"b6249bb27ae0f9ebabdb70da57a134d40e7ad081fff4855169b21b616eb23fc4"],
  ["os/art/themes/berrynote-day-w.webp",65198,"c071461b94c8bbeaa5f556dd4774861a9627e7061400fea61ba2ab4d50dd4bd3"],
  ["os/art/themes/berrynote-night-p.webp",58842,"09442c0fb890d7817865b784d96b63485478a52d29ee462f925286a61230a388"],
  ["os/art/themes/berrynote-night-w.webp",62798,"526bcd56bfdcf623ed9567c3a1e682229dc0ee90b0d08746b54de8a76fb1e17c"],
  ["os/art/themes/celadon-day-p.webp",69240,"00f1ef4cf52c7bdc350f9673b136c27045266ae92ace2ba1d1c93e3cec2908dd"],
  ["os/art/themes/celadon-day-w.webp",69104,"f7bb094bc6dbbdfe93b014cb8516bdc8d17065bc347c95ed356cd3d8cee05e1e"],
  ["os/art/themes/celadon-night-p.webp",72910,"02e91476c0a8fe73f28a5d4b61456481f0d4bbf6db5f05cc6642ffe44f116655"],
  ["os/art/themes/celadon-night-w.webp",72414,"94742786e071f6f2ff59ee359da0f3c7933e0d1075436656be5285242ae19cf0"],
  ["os/art/themes/clearsky-day-p.webp",15942,"e1c6b00c030c980e2b0fbc899a4b67380d8c783c1992161a1c773bc624d0afcb"],
  ["os/art/themes/clearsky-day-w.webp",21024,"b6f07ddeb78ab141c91efff2bad44d0d1e97d15d48f8fb81eec6c6ab12bacb10"],
  ["os/art/themes/clearsky-night-p.webp",22376,"79a352a69ac683a4e8b15c9dc8bcfe4f951af6a064af3e629615f01489b66a97"],
  ["os/art/themes/clearsky-night-w.webp",37296,"fc894951016aca2dd7eb442f7f49086dadead751abc566a3093bf420817aa1c9"],
  ["os/art/themes/dream-day-p.webp",21086,"c019d33e72049b402cf7d9bdb594d796ece8f229f0dbb6cc8c7fc72281a16741"],
  ["os/art/themes/dream-day-w.webp",26384,"b24aeb218950b08586b050ca3be30f219c9fd4a6f93978031182ab12c08aac29"],
  ["os/art/themes/dream-night-p.webp",31562,"8ab1c96297ec55863d68874c3708da448a7839f3b96426ea8d79fb231517711b"],
  ["os/art/themes/dream-night-w.webp",46414,"d1c9d308972142c51c57a3fc57bc742e47a211d782708534692c49625c4a40b1"],
  ["os/art/themes/ember-day-p.webp",74406,"a220b30ffe4c2d839623dfb83a400615190fbd09313387b109b765bbc8e23e26"],
  ["os/art/themes/ember-day-w.webp",77054,"bb0de06e51693306ca29017fed395b30502f420fe64d541fdee9328ebe5ef9ae"],
  ["os/art/themes/ember-night-p.webp",71190,"587359309b73aae9558f5d062c878f8c82571d2558cb54adb8d808a29ebeee66"],
  ["os/art/themes/ember-night-w.webp",71828,"b4b4e11248f2132c905d75bbee115bf6b2ad9145ac0dbf520d012044d79d38a4"],
  ["os/art/themes/milktea-day-p.webp",40930,"a828e69dcdba7f181ea965035779d1fe21a88eca912347ee25267c86e6f41824"],
  ["os/art/themes/milktea-day-w.webp",50072,"96338cb5a1c969c4f8df221e92e802148528ba26236862b1c4cddb3f5eb4347a"],
  ["os/art/themes/milktea-night-p.webp",34248,"e6af0fd5bb1401c7732a6567476d9679703d1a90c30b0b06f70c10816da98ceb"],
  ["os/art/themes/milktea-night-w.webp",41752,"98b5271ae0efe2e71224ce3293645a1664d9fea754cb26c41c64ec9540b211b5"],
  ["os/art/themes/mintdiary-day-p.webp",56612,"28c7e1f3b6e234f60f9422bedc72318f2c67548ad9f950f8fdb8a0bb15689e29"],
  ["os/art/themes/mintdiary-day-w.webp",57082,"18a57f10021d76749ddc5d1f98b9eefbeebde6171c783430d0f9333744da9d00"],
  ["os/art/themes/mintdiary-night-p.webp",63914,"0e137471a96034ba281820613d387949575f6d4a4f2798dc99bec43e5919973e"],
  ["os/art/themes/mintdiary-night-w.webp",66788,"456171cd85803da3f4e42ffbb44622ef380928ed8d1e40f1811635463f618eec"],
  ["os/art/themes/moon-day-p.webp",24972,"0fac2ece783160b84cb619154e3731a095931121d262e582bbd1232ba8de10ec"],
  ["os/art/themes/moon-day-w.webp",24256,"ce43720d048db2aaaf821ba80715ff4fde38c87d4d23aee1957ab675d4ca5db2"],
  ["os/art/themes/moon-night-p.webp",29386,"2ba2c99ef9ec9a7b4b008adcc408f9de2904a885b427fd8326d25e622465ff9d"],
  ["os/art/themes/moon-night-w.webp",32276,"dc3d39119cf3b687e39160742fb4da4ad982e3a2ae24c4dbec2ca5812f3e9500"],
  ["os/art/themes/neon-day-p.webp",47764,"2eda73c4076a58db0ccf1cd585399bfa60ad718e0d4bd5368805798d9c183326"],
  ["os/art/themes/neon-day-w.webp",59086,"9754945ee34791bb6f558e9353214b78b56814d35d1fa22aca625ba3044a3eb2"],
  ["os/art/themes/neon-night-p.webp",53594,"29c40d736f5be4764f791b1a92eb02fca2b76f41e5e7ded42402d3119634265f"],
  ["os/art/themes/neon-night-w.webp",61910,"b39d80bea00d51bd8f07c59fbcf9e8a18973db6d5d6ba2cf54898098708feccd"],
  ["os/art/themes/pinkfog-day-p.webp",24530,"70c4d210adbd96eb7ca97078e159eef4be4b4d70d27f6eda1adcdf2965dc3c84"],
  ["os/art/themes/pinkfog-day-w.webp",33320,"cc15eabcc484d17b8fbfbe7b003d76c3846994ef2d9ec5c23aafc31c338009ac"],
  ["os/art/themes/pinkfog-night-p.webp",23984,"2c9e8fbdc36fdbbc32a67ffaa39015f4a2a14ba0d081120ef93f51fbf7168580"],
  ["os/art/themes/pinkfog-night-w.webp",34650,"745d4250c9a56df2faf385249c782d5a51817391627be77f65772efa3290de35"],
  ["os/art/themes/ribbon-day-p.webp",40564,"b2b85a4c4c577119443a7aef1a80807ebaf0669bda7cefa10fa2e46e676455ed"],
  ["os/art/themes/ribbon-day-w.webp",50776,"ef3306c0384886e9576458d8652ef0097f4517098b054757900b462120ea1248"],
  ["os/art/themes/ribbon-night-p.webp",32974,"666121744e92261406e3d0f68854b908c9cfb49dcebb1f2d48aa92eba88f9c50"],
  ["os/art/themes/ribbon-night-w.webp",38558,"234035566255c6001b1655693ae3e5521304755cb59927c429649e7baa71a2e1"],
  ["os/art/themes/starglass-day-p.webp",32352,"01564b6e2f1aafeea01eb4affc9ab83dca794fca2d75c12d401c7c5db5582345"],
  ["os/art/themes/starglass-day-w.webp",43868,"4feaedfad2efd485e88436ce4e29e08e5831a29de1bb35462f1b48d35ffb354c"],
  ["os/art/themes/starglass-night-p.webp",64186,"1320d5b84c65ec74ccb4ce72cc2c66b4623ec2abc35b9d6a11bb3cef6c8bf9a8"],
  ["os/art/themes/starglass-night-w.webp",73856,"f9b6425a8c90b71e50759553815444c1bd025ab30e4e36d8b7fd3ba4a186a7c3"],
  ["os/art/themes/wisteria-day-p.webp",70510,"3fc87cd413569313c0a59c7aa1a0822a5178f8004a2e95ea1fa80f1f7722381b"],
  ["os/art/themes/wisteria-day-w.webp",73918,"c43addf1914dc083af8969389dc3fdddbc33ee6280ef707905082b4cef7a2df3"],
  ["os/art/themes/wisteria-night-p.webp",74300,"07424111412ac017d5f1380eb8e3871410a9fce8432e20db2f65ad378fea3a8b"],
  ["os/art/themes/wisteria-night-w.webp",71784,"75dc19eb3b049445a8083f103c3988ad408047954206427328515755f74e516b"],
  ["avatars/asakuraminato.webp",29920,"2b583a25956ca913367528a4a889233bfd5ccc30da3441c8b760b5e57e5f6c77","social"],
  ["avatars/duheng.webp",27884,"66501cc77e82ac9ccf4a9a467e6bc5ff00c249fc3a06748c8236280307d6fbaa","social"],
  ["avatars/zero.webp",16782,"08e20942809f4b29dc80c7972bbb2163653d524562df8798f6992a9c285bed41","social"],
  ["avatars/xiatang.webp",28788,"801fb3d4c27a693f719c024dd42b15c8eefa7a7e482f4202d17619273634b44c","social"],
  ["avatars/lingyao.webp",32532,"4c2457fe3e707871a3bcabc20b69657f9c15e50ff80c4221e81c38cae5703760","social"],
  ["avatars/jiangyubai.webp",31810,"bc01721db2d982a7b7f27f973fff20818aeb69b884b6a835d171ea391deeedbf","social"],
  ["avatars/wuyan.webp",28942,"74bb785a4558be88698b30ee85d51ece83a1a08f044efff5c13ae92dc3937e4b","social"],
  ["avatars/jiangyu.webp",29522,"b68937894d71cb048cd5e25866b5f8257803b4af70f23aafb902cd69a24c5e34","social"],
  ["avatars/herl.webp",25136,"57903a1217cdc6a1e9bfbefebb1d2f54092a0e7ec6018d12d97d2cd87579f074","social"],
  ["avatars/guwenzhou.webp",22466,"d375dbe7b289191d9710bd5c0be48f9c1e3d21b4c9f9fd4384567f4bb84d77d1","social"],
  ["avatars/liwei.webp",14658,"736eaa758b7df8bd4b7fe54a0c6fe25d0f017b897a693f6838f0dbbd3c865267","social"],
  ["avatars/izawaseiya.webp",28148,"f252944c842f92e0151245a77302eb668e0138c71f7d6bab976a9d4573ec5cfe","social"],
  ["avatars/aetheran.webp",38738,"cf17db9d2e4d1e4a3df5b5dea547ade3a317233fb1a57086a215b9f08d7b605f","social"],
  ["avatars/gen.webp",22550,"cee485580cc0a4307acc74903bc3b287badf16c81b0a00a5ce22f08a7ba81498","social"],
  ["avatars/peijin.webp",31866,"2525329f5170e31cba13b36ec708286e6ae17b9333a44ceae16badaf920a41ec","social"],
  ["vendor/three/three.min.js",760677,"ae1b0ea208fcc43cfd26264765b8f723c33064fcda3ad8bd51c2720af3d8450e","weather"],
  ["os/weather-bottle/wb-3d-glsl.js",25513,"928b55f6114792424b94b8791411191771c340934efa950370f8bd0c2cdf8398","weather"],
  ["os/weather-bottle/wb-3d-parts.js",30165,"5ce90868cb74300465a7af1c3005956be98b035a36b00dad8741100afa1e464d","weather"],
  ["os/weather-bottle/wb-3d.js",36038,"15112b755eab8ccbf44baabd7af5532464315cae53d6f34e95ea98f348d3878f","weather"],
  ["os/pet-desktop.mjs",50565,"c362c7092d824df88ba0ad72801da0e08b9868155802e74ef8b0eb29c918fe92","pet"],
  ["os/pet-rig.js",70581,"af1ee8a29a587c88c19e949d0a4616a46b4f61a796269abc7da5234257338730","pet"],
  ["os/pet-look.js",70675,"8b82cee971b931dc15ef69811cce1b8eec50278ce88d3215693c8b114b26e2e5","pet"],
  ["os/pet-props.js",46929,"65b1677f799565f0e6c54eb20e1c14e9226d7b1c775e0dfc3217310be09f7117","pet"],
  ["os/pet-anims.js",43157,"2438b1914ac0269943e1b27cb7728c4c5602aedbb69c06fa86f039b97747a71c","pet"],
  ["os/pet-store.js",20644,"2ccf2c502d492864b2502ba594ab8b5a26325788073cb1356956cd1c6828b629","pet"]
]; // public copies
// From tools/check/offline-carry.mjs. If a later release skips regeneration,
// skip these optional copies as well. Never substitute stale program code.
const CALL_COPIES = [
  ["os/finder/jyutping.json",119612,"7091e830f993388c950164f5ea8296c88129de78034aff3ddfbedf255fa246d5"],
  ["os/finder/cmu-en.bin",801566,"71c99d0fbf51f15aea06b6680a50afac301f11728aefb3e5b391a62f0d566ded"],
  ["os/call-take.mjs",22453,"b0ad5ff30e0f4307eb16bb7074a7399d27cf72f5a618d9854c2b823b78ea84e0"],
  ["os/call-practice.mjs",6603,"d74320b33b202b5d39103c1668b2d701bcc3a70168466d3a28353817b14f6cd2"],
  ["os/call-diction.mjs",16429,"d37de0dad229810388b2a6dd1dcf2f56b38eb901f64e45d39eb3ad59ef2dedfd"],
  ["os/call-turn.mjs",7517,"5f7768335d83661ed6f27b88060a2cf3526c044b8ba5f88ab0a52614cc5490dd"],
  ["os/call-turn-worker.mjs",4221,"6b3d6320ad5380afa6771d61ea47358e761f6ffb9de61ce1f91fbdf1a9f87a5e"],
  ["os/call-panel.js",85419,"07cae4a487f39bae061d73309554ba037a680e2c7f0318b2f9dfc9ae019a2f92"],
  ["os/call-singing.js",28600,"653c15e8f8d6b17027fcd6b3a6fce10ca5b2e134d52fa8e73cf936e25f0a21b8"],
  ["os/call-score.js",21372,"b4db290a369e4db248bf97a44f217273355d86679876a218efdaa57a565ec85c"],
  ["os/call-study.mjs",16858,"c60e42a01ec6a99e32407aeba0bf283b973974f834c64c9418aa52bf4ef5589a"],
  ["os/call-review.mjs",11269,"7f3225e7db9e1e907e253a05fb934d7108e33e4a49f10c1b20b651dd422ff16b"],
  ["os/call-study.css",4714,"359ccd200f6497cbcf6a0b425681e1fe13f6d299727a5e2b06d16269ad558bc8"],
  ["os/call-panel.css",25623,"18f0b7be17a1b4a93eb558ecaea5acd93b3f07788e0c04581ce8a821bdaf8de9"],
  ["os/call-rhythm.js",25622,"b090fc0e20f58419c9039b87a1b93ff72d5a8788d6d36bb3fd7885647aaf150d"],
  ["os/call-sense.js",62719,"d53f8ab10d7451d3313868077dc59aad4db65ae142ef405ef17b3713825b1539"],
  ["os/call-language.js",49774,"b1913a59f5f35f1f5d85efc086b15a138f12d11bafaf42773e207f0fdfc50bc0"],
  ["os/call-stream.js",17334,"a2ecc65c6ff2ba8486a2327043c289197cfb8bc72a44727dc54a0bdb8b27e93d"],
  ["os/call-capture.js",6207,"af610160fd745eb584fe122c50a1adabf5d2e1b8bb35169767b489a66525aad5"],
  ["os/call-vad-worker.js",10492,"32a270f875883e67f0166623fd1276b4f83caabc551efc6e320c1d5d9449224e"],
  ["os/call-vad.wasm",454240,"f24a2791ade4a6f19b26b99bc2e23358384dfb71afbbd436d6b536e4dac67e7e"],
  ["os/call-yue.wasm",129010,"d70ed8ccd770c0ae4016264d10da64023d0efaa4f1f26f835ff42ae9adf4a557"],
  ["os/call-lid.wasm",129626,"30ac4d74d24775f8fe14c916bce2282f903a6d39e7616205a5269b7178b59007"],
  ["os/call-end.wasm",21042,"332fd53b05f03ca622c3aec66d4ffee1db73e0b2bc175802707cd2f286e22281"],
  ["os/call-text.wasm",138791,"1df66bf59f92f3a4952b0808b18e917af7251b17cf94efa59bbf6f74fe4f8b35"],
  ["os/call-encoder.wasm",54650,"065ccdc458ec2f1f3c9d0fa1b99225331c985faddbb3c6375bfc1bca08cb3d33"],
  ["os/call-pack.mjs",16701,"98ad1b593b3b8b564664ad83431cf9b211512d33829b9a181a55b28cc4ff3686"],
  ["os/call-pack-worker.mjs",19857,"ce14ea4d9fa19461563d1c16ad97349cd06833849d40460c1d2187b071b07e7c"],
  ["vendor/ort/ort.wasm.min.mjs",53725,"c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234"],
  ["vendor/ort/ort-wasm-simd-threaded.mjs",24738,"30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3"],
  ["os/call-screen.mjs",7584,"c78c895c94a42a98cef286278dc09459ce7f2faeaf992f9092783d1199acdbfc"],
  ["os/call-notes.mjs",7848,"3ea3f64563d69b693f7076405ddb93cd01fc0b4b55c5c6b1aee0ba13d717d637"],
  ["os/call-scribe.js",12220,"c4adf18422093416844d5630810a741aeea2fbb13748a98e6b0be8a30351cf09"],
  ["os/call-webrtc.js",68988,"337ccfe9c04ae3d5b06fe08d86784e90d5ff67d0e829101c2ddc84e4d45934b9"]
]; // call copies
const STARTUP_VERSION = "2027-01-02-v11201-natural-interface";
const STARTUP_COPIES = [
  ["os/char-plus.js",18581,"41196ef5edd00e8b9fb16265abb31c03bfaf6bd68573cd20f3c76572a3057fe0"],
  ["os/mcp-chat.js",3258,"9befc51fea77ed7b9c5f1079228ff53c5037b31cad57f3658dd6185a0089670b"],
  ["os/shop-chat.js",3577,"bb4eb85c7307f0614b91b8e6417490b111d8f647911debe7908ef1f44fd425dd"],
  ["os/snoop-chat.js",3772,"3e610349a4d94bd1f5ba8c202e4bc7ca70b245d2f021ca18b0a6cd149e964ced"],
  ["os/fx.css",4018,"d6114bb96e80d82d7f4d9b045dfcac610251f50165820ebc34088cf9443a43dd"],
  ["os/fx.js",23183,"167a23ae4d95d58135895785131bcbaf033c2a8a7b6d9d1deaa2edee313a804c"],
  ["os/tutorial.json",26163,"06f8c5fae4d679c6e00a7b2e061090b25ddb16bc8684fb016dadd300df4821f1"],
  ["yw-hans.js",41040,"0caf9dbd7331dc0214cac2d4a05310e2b930a37bfaabb57bb4ee4e7fef534ef4"],
  ["os/chat-sing.css",11638,"60ec1638311ee3b8701c01d310c765a4b991c9df91f38746ae40ec9cfddadf4e"],
  ["os/chat-sing.js",31069,"206239a7f9f7ef997d2285d98a99dda6a91ab503599f4b3facf4688aea07b73e"],
  ["os/sing-client.js",11604,"d7d6db7458b5b03519525fb4e4e964e745b414d4cb967240ad117235ce866a76"],
  ["yw-audio.css",15902,"36d8d707c7b58d90be8332fda065246b4e41fdbe19e7abcfb80768e39cd0aead"],
  ["yw-audio.js",48096,"96c3494b0ecba6381f3950a47bd21777fdc59e290478b892905bebb20fcfe3d2"],
  ["yw-call-avatar.js",17166,"8f0f7d30a6789d851fe36c15e50039736ecb635c001d84fed5481dc2b10f5307"],
  ["yw-call-l2d.css",4774,"40216575c68e7dc21cb0761c41b30d9ade0d6535329e506052e7866897b76218"],
  ["yw-call-l2d.js",15672,"e1c7166f71d3d9d2dc4ac9469739445e8affd1ac3fa8a9c2a98089a141d0484c"],
  ["yw-call-monitor.css",35665,"cc331617c0aca9c318427ed35685b843d9cf984bc5f31e9e1d986ecb918d53e7"],
  ["yw-call-monitor.js",165369,"67752f743ca08b7684b8efdc3fb331b2660db0374dcaa97a45ef45dfd8064c10"],
  ["yw-call-turn.js",37677,"015aef9faae899b525d6f8609bfc5648444da209554155656f1fd1492f36c422"],
  ["yw-say.js",33676,"c045b838bee8ed2e59354658e1f8b52bf516799c298199f2aaac1b82c5db568c"],
  ["yw-call-extras.css",8486,"f1cf77c1b56a25727edfffa095d3fd854ad20d84dc662992b07728100499a25d"],
  ["yw-call-extras.js",31949,"18328216b57a2407fbb31914bdf3fb4d4b9c46584c9478fd12b03ad6e5bd52cf"],
  ["yw-sing.css",19445,"e457d682d9ede1d617cf2d3bfd3707b39b5bbf5d919f2a2560ab7293fed502c9"],
  ["yw-sing.js",102992,"8ef616d6712f424400252b085c4f3545e94f11c72c83f3592743256f9d7bcd82"],
  ["yw-singlab-api.js",9118,"b5970ddc205706320940fcd4ed4d7101b920fdd637bfceef3ace9247ef5f3247"],
  ["yw-stt.js",100000,"5fbb304a9acb399689fd5c4d9064327f49267eb8540b2846c13e19634f695cc5"],
  ["yw-voice-api.js",32897,"053972c1a1f249c13eb7d08e5c0156e3e7621575fae3a0f20365ede6aa75710c"],
  ["yw-voice-out.js",61710,"5b8172d566070321f37e9b447cd2579e1992f54fe201e045784f7828001e85d6"],
  ["os/fonts/cormorant-garamond-300.woff2",21908,"8973d65ce70fb03cee5788acbcc36bc9e74bda2227bbef99f26c826514cc79f7"],
  ["os/fonts/cormorant-garamond-400.woff2",22876,"8048ac209bec741e1c29cd0cfac5aac1c0c2ba8c3ddbd4a58fa9bd92ef5c63c2"],
  ["os/fonts/jost-300.woff2",9876,"4755701d1a52180592b7619acd5f7f7852beb54adb7ee282ea8ad1d1bcfb2ae6"],
  ["os/fonts/jost-400.woff2",9404,"f94cffda16515fbb1667a2662d6b46f5610a942fd02fe88d67ff98f776288962"],
  ["os/fonts/jost-500.woff2",10476,"98dce4f076fe71a123a7cd44470e6f05e969cb6d7c9b2717766ad103e3597297"],
  ["os/fonts/warmth-gate-300.woff2",29724,"566616d83b59ecbb0eb946f350b685ef78f8f68af2d6692e042ca39820566ba6"],
  ["os/fonts/warmth-gate-400.woff2",22400,"df7a15d1e26a4e837eb2c23b77f9bc0d0d20b8ef12ea6e5d7d8b30cd84bbc3e6"],
  ["os/fonts/warmth-serif-300.woff2",131820,"83c78dcc021bc192bbb33c0ff00c47af8c072a65e4348885932a8a75cb151804"],
  ["os/fonts/warmth-serif-400.woff2",133112,"5a76572381a2e8285c7e239a39caf670983c96337bb6b356c89556dcc16287c5"],
  ["os/fonts/cormorant-garamond-500.woff2",23312,"8197bf53615ddc8c423f444c7f0eec63b7fa0ba093fcfbec60dfdd28429b0fc8"],
  ["os/fonts/cormorant-garamond-400-italic.woff2",23660,"e48e58027030df56869b795ca6f19b7012158275f7ad7cde1900b4a0b68d02e2"],
  ["os/fonts/cormorant-garamond-500-italic.woff2",23924,"4fb55a7a6d564d428061fe12c82c896264bcc8b7f0b52840bf88e0db5b91256f"],
  ["os/fonts/playfair-display-400.woff2",21856,"1fe9ad5d8b2ebd8ecb8fbd05bed1e3fdfa52dae3f1a04e1c219918442fe9394d"],
  ["os/fonts/playfair-display-600.woff2",23228,"5d2286941a6b02a29387efa94809a064f8917598eafa67b938261cf13bb887cd"],
  ["os/fonts/playfair-display-400-italic.woff2",21884,"eabce94d4a69e439cd050755c31f9894ac8a78f93e58b063c6c01f370474e1de"],
  ["os/fonts/pinyon-script-400.woff2",39044,"3e1f69a201572cad4aabea7ccf720f093a7dbc005380b2a1b89e0b94476d3e42"],
  ["os/bond.js",40621,"07b83986837452717ff45e8ddb9bcc875d4a6715086b974f010198740f282bda"],
  ["os/char-alts.js",31701,"9be10e471bc446d1afdbb2814fc818061bf3d80a456f6f4ba7bd7c651c03dceb"],
  ["os/char-gone.js",11982,"46afc088f71fd6bdc9a55c63f6fd7cb5bacdea7cc23b22f2935273c0d087bc2d"],
  ["os/chat-vfx.js",12783,"4e128c32bd155d3420c49974c961bccdfe99292156558acb97d0034c7fd9b9f0"],
  ["os/chat-visit.css",10857,"ad9fa8ab7f3d0b19b7a03a4419adcadb8f51e5c9887ec80ab1d732e6e18669c0"],
  ["os/chat-visit.js",10588,"45ee16580d182ab94cfdbfb08df94cf1fbf04a0fb54b9ffc04aa659ff9818bd9"],
  ["os/douyin-together.js",15367,"41cc1875d915ef2fa60e0d41dfcbc536126a9b298f094daa8a2fb894374fe1c5"],
  ["os/emoji-art.js",22499,"fb649d44e447f38262eb1a83f5bbe320363d8831bd597fb612156db5d76ffae3"],
  ["os/emoji.js",32140,"fb84ab49eb6c808c13e3fc46362473781efe4e619232b333adbcfb65148b1e48"],
  ["os/friends.js",10145,"a5b4d2eb9f59a8a2fb174768f7354a18780ebc0cac8e4deee3c39d4e2fbf3f25"],
  ["os/ja-reading.js",4768,"23c53bc68fd61d7508f8b4c304d23b0e75666dd46960844c711786f11a240870"],
  ["os/lumina/lumina-icon-256.webp",5460,"f23783f5fa8c5e4da560f205279333c6a21c95a085f1c9ceda223cdb3cf9a005"],
  ["os/meituan-agent.js",27837,"a1fd2fb3478d24db8423aecba97c4e03d6e964deb5dfedf7d92552314134dd4c"],
  ["os/pet.js",3754,"2c740b35c08b409896b3b14389d434ed5f8f9f5144734d14c39b32dcaaf40ba6"],
  ["os/pinch-view.js",14863,"eff8a975fbf311cb512d5d087b83ec5aeacd35b722256d0067394d1dc16f411e"],
  ["os/screen-chat.js",3039,"a76d947a0fde45a0de17639ff2c364659306ed15f167f24fbc737c973683e560"],
  ["os/shop-agent.js",45823,"40cd9e159768ead861eef4a83e815bc58139c12b6ba1a947889a88d2305a7cf6"],
  ["os/snoop.js",29464,"aa2bcf058c929b2603035193d6d5e4c68c652e1ef64f2cbca8991510b2220e3e"],
  ["os/stk-plus.js",98081,"85612ae65fcf4788cf49331f7de0386c090bbb523e460ddfcfcdd82bf6509400"],
  ["os/together.js",12701,"5464155e7a876a55a8ce581274008837a9b6c8428deabf395675068d7d85e90f"],
  ["os/w3d-gpu.js",2266,"813baea6f9f42bbde74c34320af805622428f20e6f25d0c14951c398d00a4192"],
  ["os/write-style.css",6704,"de31b313f4910afcfb2801291c6edc3f6a70204b997449248ebfa0c9a6ebf918"],
  ["os/write-style.js",33503,"26dc3130125ffdbf10a0da9f32604292d82f4dd9a1b8860d4c6808bcf70f38f9"],
  ["os/wx-liquid.css",16063,"410fef60cc4c1e17e2cd3e4c2905583cb4d119839ffcc62e4adc77fb14343e04"],
  ["os/wx-liquid.js",39430,"c859edb7649e2c2bbc4858155acbdff9699c1a54471609c3d6914b807093f1f2"],
  ["os/wx-manage.js",33801,"8687f08fdf3a61c1eeb1bcab1370de52a7de94c744f53ba177a96c4ec4c5197c"],
  ["os/wx-themes.js",64544,"8bd5d2caa466680dbd72c462911bce293aabfdd3956224da10828498edcd7f39"],
  ["os/wx.css",50413,"9d1e105f3f90d40672125079428ef1a54eae1162fdd45506987af9c7689df22a"],
  ["os/wx.js",109931,"bf9733b3a3ba2611ecda9e275704c92f8c0a92bfb2c069cb38cf9ab6ad0e222e"],
  ["neon-galgame.css",7762,"da2c81878d676dfcdfafbdb99fd6339a4d2968a9b478d1ae606d4b7f123f2523"],
  ["neon-galgame.js",13218,"1e4854f7877dbac9aebdcf031b1ffa6c1477fcfdd4416708a6d2ec3f4586d8e6"],
  ["neon-iso25d.css",2888,"b547a98c89b1c8668c7947e5c83a1c84289fc8b6c95e295ff2ef8891fda82e91"],
  ["neon-iso25d.js",18617,"47f07d00577f911aa46c42219504a475b42324130ac6afb70da8927bf4678f29"],
  ["neon-rpg.css",13234,"b7b5bc8664970f49c0aaa9a588e0b30e3caee06b8866c9957cb3982b4c3b171e"],
  ["neon-rpg.js",39972,"ed41ec1547038e1ae763a03ed6cdc281e55b3a07bf28958a092d1e90599fb727"],
  ["neon-upgrade.css",20280,"5cdca4a921385dd1865eddfe700d2161dc860aab55d28071dff1e5e39170993b"],
  ["neon-upgrade.js",4720,"e9b0a23d8a3a6ee2a8be2007b8e1ad506cb3949e665d6632c31e0cdeb653ec77"],
  ["theme-studio/bootstrap.mjs",4619,"cffd775caec67ffe608888c6182addf981c3b0514811a83b031373783c563775"],
  ["yowen-id.css",13654,"4e32a8997663b7da4df8dd3b430bbd99e04a098f26ef5cf5bb547849032c638d"],
  ["yw-ads-config.js",1345,"74ba7dae917ce270da98865343df57954b9068c8b8907ffef6d39fd127a1347e"],
  ["yw-ads.js",11948,"c70ffddcb96fbee2bac66bc634ec809f9622b46b015bf8c08aac25a4fd8209a3"],
  ["yw-city3d-guard.js",8748,"f388e01f9d48cf0da50a50905f5216e538b833e4ebbfd681bcb0549f7abb8326"],
  ["yw-closet.css",9342,"18bc273d08e60e588949c8563a13ee856892d4a50ad90d28fc9ce2c617b9db99"],
  ["yw-closet.js",20553,"923c2576c5d1a2aae1ed1c45da6b04bdcf4da139ee57d14523e0ae170415cb58"],
  ["yw-cohab.css",42749,"85ded5ede75b908215ff0d045f3d8984d5409d370b7ecc97618262f37847f4f1"],
  ["yw-cohab.js",50077,"e015415adb9e045fe47edf2d62f73d3f95f5f42c7ab2b22d1d052f6f02d1e259"],
  ["yw-cover-api.js",3344,"fb875dff272a1dc80a9d645974f1173aea6ecdccd16da2ed804a9ef23355e800"],
  ["yw-diag.js",10509,"bf606e83347be9a09abd8e1b826097e7e8ca25ec97462c69a3abad8c41f909ce"],
  ["yw-discover.css",1202,"9513b1a83dd0f56e84b9fc2c09373752830f7ae0a22df372a678c323d38bdcbf"],
  ["yw-discover.js",2041,"2a9672fdb313ad8669d7815ca0cd124ac7739736f22a614e64980d1835203d97"],
  ["yw-gift.js",15223,"9cdcf4cceebbff848112346ffea620e7a31d5630aa5cbcd5c7936d14fe00d40c"],
  ["yw-listen-log.js",7978,"5f85277a4b0b7c8596e17be7053444d362a2843da19e7e3e711a7e17fa10bd4f"],
  ["yw-moss-live.js",28304,"b2f3e088f387e6640cf5e408e9db2be43718c911cbf22895471cdc4938ada026"],
  ["yw-music-account.js",14090,"26577eb5398f6a82b1e4888576e9d1f1b51f9924ca06d353dd9ee751aa48050c"],
  ["yw-music-companion.css",3882,"e2c9e388fd957db039efdc4115a839eebff28256c3ef62c4e18b462ba78000ea"],
  ["yw-music-companion.js",18485,"587a2d73101733367289f07c23aaffa091d68c629d06a24585287015f46c9e10"],
  ["yw-music-core.js",5067,"6c09bc5bcc57c7524137c88d2d70bbcce7705f131df42e843c747eaf22dbfccf"],
  ["yw-native.css",482,"2c6c5ae7419fbbf668ea8281de73ba2431703312925ea2da7caa47aab66c7e53"],
  ["yw-ncm.js",7261,"a869b8a6afeadca07fade9aab665a0213b9a7ccd4390c6c00692586ad2709b01"],
  ["yw-notice.js",27217,"1c516dfacaf5185ae43e56c769283c792db8346803fdeb7affbcddca240952f5"],
  ["yw-pcstudio.js",17995,"75c495537243f0862f21c9f0a554f34adc3ecd2002834e568eafdf719b6c0b6c"],
  ["os/pc-studio.mjs",86451,"8af074eb7828c86a30e61ae831a59096a98a0b653e7ae86ae912d55728e378f6"],
  ["yowen-id.js",48290,"5cc6bd2b6a314e43c7ff127d58f6b6c4a4fd21b2b6415ceb7a84a5994a2dee99"],
  ["yowen-supabase.js",36452,"45c45352661f2af144cad024bb23393ae21a4bc615429d4b2f7005c5438fd943"],
  ["yw-profile-sync.js",8194,"a91d8a3ebdb94a10de0914f027e06d525ddf9f562a36b82c69153f411ea4abe7"],
  ["yw-theme-tokens.css",32550,"212dac55da91e0d2647d1fa804fef30cfad17f8482356532a09974f1a0916892"],
  ["yw-timelab.js",69220,"4f5e8cd26e6884e5486464544c42ec6802fbd1bf0f43f0ee67a7e4acf40883b4"],
  ["yw-vfx.js",23378,"17072d24bc5d0b8800e94be660fea3206714acb5788bfe3484c837ab9100b1ed"],
  ["yw-visit.js",5246,"6d5a1f443403adf0e1134d3985600707b960ea7d277afd0e3cece24bd39c1d4e"],
  ["yw-visual.css",9338,"c1b7dcecb34cc90586de8677b69c683731f33a9565d6a29be07e27a58007843f"],
  ["yw-websearch.js",6177,"c5f14418adecf232aa90f572a9385e0a9723ed71c843ff6388a15abb1c3360dc"]
]; // startup copies
const cacheableAsset = (url) => KEEP.test(url.pathname) || IN_SHELL.has(url.href) || LIGHTS.has(url.href);
const ROOT_DOC = new URL("index.html", SCOPE).href;
// Only the launch documents for this exact release get a short fast path.
// Validate decoded bytes, not just the CDN tag or file length. Never turn a
// reload, an old cached copy or a response variant into a cache-only visit.
const ENTRY_DOCUMENT = ["index.html",104964,"7c48007085019ad6484c8eedf8979cc9f50542f64af5e545deff3e01ba96997b"];
const OFFLINE_DOCUMENT = ["offline.html",4520,"f8bb315ddc6a5553adbee77596cad8ae28ada3cb5cfb38918391ab16019ff83f"];
const ENTRY_TTL = 30000;
async function useRecentDocument(event, key, hit, req) {
  if (inflight.has(key)) return true;
  if (req.cache !== "default" || req.headers?.has("if-none-match") || req.headers?.has("if-modified-since") ||
      /no-cache|no-store|max-age\s*=\s*0\b/i.test(req.headers?.get("cache-control") || "") ||
      /no-cache/i.test(req.headers?.get("pragma") || "")) return false;
  if (!useLocal(key,req) && !await recentPatch(key,hit,req) && !await recentEntry(key,hit)) return false;
  // WebKit reports default cache mode and an empty clientId even for reload.
  // Revalidate if a live window already shows this exact destination.
  if (!event.clientId && self.clients?.matchAll) {
    try {
      const windows = await self.clients.matchAll({type: "window", includeUncontrolled: true});
      return !windows.some(c => c.url.split("#",1)[0] === req.url.split("#",1)[0]);
    } catch { return false; }
  }
  return true;
}
async function recentEntry(key, hit) {
  if (VERSION !== STARTUP_VERSION || updating() || self.registration.waiting) return false;
  const path = key.slice(SCOPE.length);
  const pin = key === ROOT_DOC ? ENTRY_DOCUMENT :
    (path === "os/Home.dc.html" || path === "os/Main.dc.html") && PATCH_PINS.get(key);
  if (!pin || !patchPolicy(hit) || !variesByEncoding(hit)) return false;
  const date = Date.parse(hit.headers.get("Date") || ""), age = hit.headers.get("Age") ?? "0";
  const elapsed = Date.now() - date;
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed >= ENTRY_TTL ||
      !/^\d+$/.test(age) || Number(age) * 1000 >= ENTRY_TTL) return false;
  const same = await pinnedFile(pin, () => hit, new AbortController().signal).catch(() => null);
  return !!same && !updating() && !self.registration.waiting;
}
const CORE_APP = new URL("index.app.js", SCOPE).href;
// 已經能離線讀取對話的使用者，換版前先確認啟動、身分與聊天的必要資源。
// 其餘頁面仍交給 yw-warm。首次安裝只取小型離線頁，不和開機競爭。
const REOPEN = [
  // Keep reply folding and interrupted stream recovery on the same release.
  "os/quick-chat.js", "os/vn-entry.js",
  // Older WebViews need the gzip fallback before a saved chat can open.
  "vendor/fflate/fflate.umd.js",
  // The first desktop gesture can precede background warm-up, even offline.
  "yw-tutorial.js", "os/tutorial.json",
  // These small public files are referenced directly by index.html.
  "manifest.webmanifest", "yw-share.js", "yw-tutorial.css",
  "os/music-shelf.js", "os/music-ta.js", "os/ws-tools.js",
  ...SETTINGS_BUNDLE, ...PRIVACY_BUNDLE, DEVICE_ICON, "os/phone-theme.css", "os/nocturne-widget.js", "os/agenda-widget.js", "os/weather-bottle/home-widget.js", "os/ost.js",
  "yw-locate.js", "os/locate-panel.js", "yw-percept-collect.js", "yw-device-android.js", "yw-device-ios.js", "yw-device-iphone.js",
  "os/island.css", "os/island.js", "os/island-skins.js", "os/call-pill.js", "os/app-switcher.js", "os/app-switcher.css", "os/notify-center.js", "os/music-mini.js",
  "os/chat-hud.js", "os/chat-hud-ui.js", "os/chat-hud.css", "os/chat-tools.js", "os/chat-tools-ui.js", "os/chat-tools.css",
  "index.html", "index.app.js", "index.app.css", "yw-sqlite.wasm", "index.classic.css", "yw-save-worker.js", "offline.html",
  // 已儲存的鬧鐘由主程式檢查，即使這台裝置從沒開過時鐘也要能執行。
  "os/Agent.html", "os/agent.css", "os/agent-page.js", "os/agent-settings.mjs", "os/chat-agent.mjs", "os/warmth-agent.js",
  "yw-ring.js", "yw-phone-tools.js", "os/remote-link.js", "os/phone-agent.js", "os/phone-agent-page.js", "os/dream-store.js",
  "os/mcp-agent.js", ...FLOW_COMMON,
  "os/mcp-vault.js", "os/mcp.js", "os/link-api.js", "os/link-guests.js",
  "yw-quick-core.js", "yw-quick.css", "yw-quick.js",
  "yw-diag.js", "yw-notice.js", "yw-gift.js",
  "yw-idn.js", "yw-lock.js", "yw-composer.js", "yw-cloud-save.js", "yw-cloud-choice.mjs", "yw-cloud-merge.mjs", "yw-cloud-text.mjs", "yw-cloud-memory.mjs", "yw-cloud-library.mjs", "yw-cloud-boards.mjs", "yw-cloud-board-view.mjs", "os/shared/widget-labels.mjs", "yw-cloud-notes.mjs", "os/notes/book.mjs", "os/shared/markup.mjs", "yw-chat-sync.js", "yw-relay.js",
  "yw-cohab-core.js", "yw-cohab-api.js", "yw-music-api.js", "yw-taphone.js", "yw-agency.js", "yw-human-sense.js", "yw-living-soul.js", "yw-events.js", "yw-todo.js", "yw-files.js", "yw-stage.js", "yw-widgets.js", "yw-sdk.js", "yw-extensions.js", "yw-shadow.js", "yw-nl.js", "yw-tone.js",
  "yw-device.js", "yw-device-web.js", "yw-native-runtime.js", "os/moments-stories.js", "os/moments-feed.js",
  "os/group-turns.mjs", "os/sticker-names.mjs", "os/world-engine.js", "os/chat-search-index.mjs", "os/chat-search-worker.js",
  "os/chat-plus.js", "os/chat-plus.css", "os/chat-pics.js", "os/chat-pics.css", "os/chat-video-store.mjs", "os/voice-stream.js", "os/statusbar.js", "os/ime/ime.js",
  "yw-mind.js", "yw-memfile.js", "yw-chapters.js", "yw-clip.js", "yw-pay-ask.js", "yw-persona.js", "yw-percept.js", "yw-official.js", "yw-cores.js", "yw-len.js",
  // The desktop waits for this stylesheet before opening the local database.
  // Verify it before switching workers, even when the previous cache lacks it.
  "yowen-id.css", "yowen-id.js", "yowen-auth-config.js", "yowen-supabase.js", "yw-profile-sync.js", "vendor/supabase-js.2.119.2.js",
  "warmth-os.js", "warmth-os.css", "os/Home.dc.html", "os/Main.dc.html", "os/adapt/chat.js", "os/bridge.js", "os/bridge.css",
  "os/lib/react.production.min.js", "os/lib/react-dom.production.min.js", "os/lib/dc-runtime.js",
  "os/skin/kit.css", "os/skin/Home.css", "os/skin/Main.css", "os/icons.js", "os/studio-draft.js", "os/adapters.js", "os/art/bluu-192.webp", "os/i18n.js",
  "os/vecmem.js", "os/home-chat.js", "os/home-boards.js", "os/home-boards.css", "os/home-library.js", "os/desk.js", "os/desk/panel.mjs", "os/desk/pages.mjs", "os/desk/folders.mjs", "os/desk/picker.mjs", "os/desk/desk.css", "os/finder/panel.mjs", "os/finder/catalog.mjs", "os/finder/shortcuts.mjs", "os/finder/pinyin.mjs", "os/finder/readings.json", "os/home-sticky.js", "os/tone-text.js", "os/chat-search.js", "os/chat-scroll.js", "os/chat-reveal.js", "os/chat-err.js",
  "os/language-prefs.js", "os/chat-styles.js", "os/chat-styles.css", "os/chat-locale.css",
  "os/chat-look.js", "os/chat-cover.js", "os/chat-glass.js", "os/chat-prose.js", "os/chat-look.css", "os/character-theme.js", "os/character-theme.css", "os/wall-lib.js", "os/chat-err.css",
  "os/chat-live.css", "os/chat-live.js", "os/chat-memfile.css", "os/chat-memfile.js", "os/chat-clip.js", "os/chat-ops.js", "os/chat-ops.css", "os/chat-menu.js", "os/chat-menu.css",
  "os/chat-styles-art.css", "os/chat-taisho.css", "os/chat-taisho.js", "os/skin/aero.css", "os/skin/motion.js",
  // A failed core update should not download a new catalog unnecessarily.
  ROLE_PACK[0], ...APPLE_ART, ...ENTRY_MODULES
].map(p => new URL(p, SCOPE).href);
// Mutable URLs are pinned only for the duration of this release. Reuse a
// prior public shell file only when its decoded bytes match this install.
// Keep these separate from immutable artwork: a later online version of
// index.html must still be able to request newer scripts.
const PATCH_FILES = [
  ["index.app.js",3191545,"edd67e67e052becd417566f1d50a6b6957c11159f9ffaee55792e07c169db135"],
  ["yw-sqlite.wasm",659806,"0734155c83e493983d1f2ff5b09a4fab6e35a32e9449c7e4e545756439f62d73"],
  ["os/Home.dc.html",446209,"264548a24dda8c057cc0b8148b508e853d1414ea951914ad628fb1c7f371fbe0"],
  ["os/Main.dc.html",484163,"cde24bfa83ca0b6714084d9cb65ac18e622089be76aca282e84c4fe6182e6392"],
  ["index.app.css",122475,"a88cb8e80de2e120589641058a14421fa91993b062f26e84e67fb90d79722a9d"],
  ["index.classic.css",261497,"1e6d78f0482be7751249c4320ce11487901d2297b00960a692b6c271d392c048"],
  ["warmth-os.js",401964,"67e846522c5e89ea701d8322197dbe9d2bfa7bf4878e69450981fedbb12bb52d"],
  ["os/i18n.js",259745,"7582c421d3d67cac356e32edbcabe1434965b43fc5658ee793248626e08a4c36"],
  ["vendor/supabase-js.2.119.2.js",221417,"8816af04d9915dbba1882d6f84f0b402dc40268063a63d9c66d24f52f371c263"],
  ["os/Settings.dc.html",185821,"9e9fb22686ee409fc06eb8c1a1b96a9e278462198637ef6b1fee923ff8c37a47"],
  ["os/bridge.js",181178,"11e013149f77baaa51e8ef78cd1b61f60c8538df6e9a9e4392de24aeeb82229a"],
  ["yw-cloud-save.js",140984,"cd3e3d33448f321162efaa171d3a1b28fcdb1b6c5a939f590cc78797582a4879"],
  ["os/chat-menu.js",155966,"41ac10546c6c1728c2dc6c819a121197cf52265c5302f33be0b2a65ce8ad44b4"],
  ["os/adapt/chat.js",174878,"088263e81d98c80d0107587ef16f79b7a1f95f8c030143c988379929ec9cbf44"],
  ["os/lib/react-dom.production.min.js",131835,"35f4f974f4b2bcd44da73963347f8952e341f83909e4498227d4e26b98f66f0d"],
  ["os/phone-agent.js",130346,"2c6fe94391ea0c9a3949e381c62dc8a6ea6748cce325f436c5110ec7fcd7b31c"],
  ["os/chat-plus.js",133496,"db94818c473bcaa45ea084c83f83a7337ac670c03ae4e3ff54e6a777adf3d81a"],
  ["os/chat-styles.js",120285,"63c5d5b4e66086bbab2b8f1d6b1a5d07440a83d02792faafe85bc3921668ad39"],
  ["os/mcp.js",105637,"4a6df08840d970137bf01c5332121a584c8585667ed2b5cef44dfc5bb680e9c6"],
  ["warmth-os.css",83102,"2400f57e784b22f35c8ba29a1b407bcc7e8e9561f0eead1f20a53cddf8987f93"],
  ["os/vecmem.js",104377,"c7d142884cffc9aab3b53476c2ebb5fd0ddcbc18d2681e80801e1b74755c7085"],
  ["os/home-boards.js",132920,"770d3bd9adc2d42365a0639a4a00555210dc659218a31104dc1f6729ca55d8b8"],
  ["os/home-boards.css",56128,"5e88eba258f91dedeb98fc0b6ccd8a62bea110c2742a3e8676c1e5222a984ebb"],
  ["os/chat-styles.css",94268,"b4e8ba909f9990da1f06ad4bb1820a13e7bf4bf2718a80fc28b4778846db9e24"],
  ["os/chat-taisho.js",93444,"fc8a7a96cd21c370b3c0c62ecfe35c3b0b223645562138f32223717adb1f0bdb"],
  ["os/adapt/settings.js",30465,"bbfbe2b4d1cf3befb3e87044fce601eb879961adce9e29eb1fef9ef1e6c03f8e"],
  ["os/adapters.js",61970,"1e035b5746539946969a8cce0728a7c45bad4ad1b9a711675e4868c65f4d81ba"],
  ["os/agenda-availability.mjs",6254,"58970162a86516bd09cb38cd4f33eb389de7f512e9f1b980303953d8a7b85eb1"],
  ["os/agenda-browser.mjs",9706,"c91f726ad6487e957817e14dfbfa218622aba3ba0819d84b8e02d63ca655e601"],
  ["os/agenda-export.mjs",6183,"5000a3a8d278ee2745f343f7a07d5e8dd959719cdf07bb49f3868f1a2730722f"],
  ["os/agenda-holds.mjs",4307,"77b917ddb77729912081ffcce49e8f0627bb79231a1c84e4633b405dbf548eff"],
  ["os/agenda-ics.mjs",18344,"609d8300bd9999437a719dd362549b94ba95159773f5ed8b2b8b6470e8f83d4a"],
  ["os/agenda-import-panel.mjs",18372,"65bbc075184077453486dd27a93f1913f00db87ab3f2bcf2b2cff46f9d49e176"],
  ["os/agenda-import.mjs",6781,"60bd0b6dadb248612e462af1f15f1de15469a0c0430a34911f8c8d7eba833eac"],
  ["os/agenda-sheet.mjs",15359,"3549344b342efa924bc029393bcab13046a51faf10cd2609a8ab22803b4c9625"],
  ["os/agenda-widget.js",19292,"086f7275669f1f11b239f6bc7e3d49e25044b5bb17b054e9526d4e42ed380a57"],
  ["os/agent-page.js",49803,"68f6efdcb9c354032f8c11addaefcd2ede020d5fa1a19e4a139a11dc86de67bd"],
  ["os/agent-settings.mjs",14929,"1951c982d762c599949cf35f1e833672fa90128fbdcfd8c2e15686e6c378af1e"],
  ["os/agent.css",9227,"6916a72a6b70ccedb62f4433f7df35e11d9ef6b3d050d6d7b2f2492ad5777d70"],
  ["os/ai.css",18223,"caf22c4024a3fc4f4761d99b51af519a25dddf23fcf1dd9b046ad556aadfbc1f"],
  ["os/app-switcher.css",12943,"eab07ff7e98b14992ff3277f5f31ae424cedc81d924bd00de860ad3121814a71"],
  ["os/app-switcher.js",33328,"0d9bb1d3815bab141ff2b4b0621d8cf0d676a2e9fcd31bcff7feb03fd2d9288c"],
  ["os/badge.js",5875,"2b99b16b69cd5765b00e6ae64f5ed4758da9fcaa9193b49d9cca4a85cfa2c04a"],
  ["os/bridge.css",28909,"16ff31539ff6593d1063894ca40ed07a1c49f1c091eeb5d3880968a0aecff7f4"],
  ["os/call-pill.js",15781,"bb9ca1958bf6ac1352335ee2e8478de94efaeb32fd154504cb7c9c490365e233"],
  ["os/character-theme.css",6767,"f15275c6b36dd7442b5f1c42461199fc06e625fcac30dee2d1db5215757683f6"],
  ["os/character-theme.js",9562,"fb10440ea8cd3add99c4f1cdf359f5a1706eb0d447bb4be055b6a0aa33409648"],
  ["os/chat-agent.mjs",20616,"cfb65f99a50d9148fcc00f815054e2dd7c14b4a57e1a89e05da4cfa3829f7aeb"],
  ["os/chat-clip.js",5536,"453b44e79841d9acc4dd2e69d3dc5033f72e4043f7e515469f9e96bf735fd89b"],
  ["os/chat-cover.js",7381,"c02d1dfedfc51a5b235fc7b1e5cfd675efe95926ce5cca9a478556b24beeafa6"],
  ["os/chat-err.css",4718,"78304ddcfb82d940a51cf493cb01321329e3874efa1472cd4d9a9094ae4c94dd"],
  ["os/chat-err.js",15331,"1dd788f21a779fc8de6d20f03ea6611ca40b8ef416154798f49b40e59565ea43"],
  ["os/chat-glass.js",15576,"7ead6df0d40a08d55d8c047dca922401b2ae3948e163f6b8293069f2ca858588"],
  ["os/chat-hud-ui.js",19543,"010eeb5e16f92f404ef04c2cb6208abd5324eac195fa4e746cb44f1a3683b050"],
  ["os/chat-hud.css",8185,"9469c0879f59c389c8d2f36345f0d8704df8313187873acd69d8601dc46f5624"],
  ["os/chat-hud.js",17184,"67f7b247b5703ba14b74aadc58781a220b603ba1b3eb5b012cb1e4f6b4ce7aca"],
  ["os/chat-live.css",17882,"7e5e7f5123c6e97f8fef4dc1b1b1996800bccaf8ecdf52b1c881b852fa68ff14"],
  ["os/chat-live.js",28902,"d72012be5661dec841f0b5b636702d7b551f9652a033c3e09c49f4f99bc97f3a"],
  ["os/chat-locale.css",625,"9981e1ec720daa23124bb492393dca46e7c77276418d09ad2d54f8b7a8e6e15a"],
  ["os/chat-look.css",10047,"ccd63a77a8430755aba746c48375246a7382f55a91a32ffc9bbfdab48247358e"],
  ["os/chat-look.js",14185,"2f3a0c9204ecffbc8e7311d20a09d7926a6030544def7336960319e2f5f1380d"],
  ["os/chat-memfile.css",3174,"8be4b0e8476cdfe9628d8bfa77fab97ccb35086652011166b7c94fc2ff9b1d54"],
  ["os/chat-memfile.js",9998,"0f7aa7d87703e289cdbef92edfd9f615b6dbda927ccbd47f850db27ac0981430"],
  ["os/chat-menu.css",33039,"cfdb078f20c4a67840b49a596b097515eb30c02ed118407222de3a5283b1a7b4"],
  ["os/chat-ops.css",18880,"334d97594bc88d159182e7b620a2d2060e79ceda1919f85700724fa9b224166d"],
  ["os/chat-ops.js",63904,"42bea66c0f3f8b8dcd95b97a5a0bd6fc7a5dce47455dc917ebb492fe5ab458ab"],
  ["os/chat-pics.css",13099,"9482653e0b0b3322d666579a80985b77aeb19d38c2a00febc22d3877bd1f39a0"],
  ["os/chat-pics.js",53557,"66e558060f358918665aedd57463dbca442520a6083da303f1dd66fa5b02e0cc"],
  ["os/chat-video-store.mjs",5148,"f3928fbcb9f8fb4046d4267e60ee286ca99b55b7f733dc123dca0205b02f5d16"],
  ["os/chat-plus.css",40951,"39885a1d7295730b7944b0eaea7edd0ddbe8ec2444d9a1b6eb85aefb8c8fb9b7"],
  ["os/chat-prose.js",19069,"799ce14f96e630df557941be5197a9beb7a6caab091d631ac13bf85b4a1c8bc2"],
  ["os/chat-reveal.js",3919,"3e5bacd9209aac216edbb4d2bd9553280b87bb377ada41965d1d41c88da5f2e0"],
  ["os/chat-scroll.js",52361,"815b59c09feb92d820e1814ec25615dede59c9580af5d4831793ccabd4848009"],
  ["os/chat-search-index.mjs",46203,"86df57b66aad3e6ea0f69c126441097c7be0842b8621f11a622334d41d59a1f0"],
  ["os/chat-search-worker.js",20650,"f09ea97bc94c9789c0480e91458950b1fd33208482f05138fc683f0eb924bc10"],
  ["os/quick-chat.js",106023,"526df892b93422f9685665ba88147f20aefb9f3ae74a761fe383d135ab5e01e5"],
  ["os/chat-search.js",15277,"d64410151e0dd54a6709f4c4a4990c802210ee48aa10c92f7d907aa695ce42f4"],
  ["os/chat-styles-art.css",32258,"a76d68c13e64104ba5ce42939ede40a7dc8f062b5bbbf62e06cf5c11fde9b12e"],
  ["os/chat-taisho.css",44540,"af1a7dd4dacd31e8c9fd6f4a9520b07fc05008325c185b9e24b22f54b0557ed7"],
  ["os/chat-tools-ui.js",30729,"bfd76741cf3c3e4b1eb0c9617139d440f4f019d44289d0e033eb7751ebfb0a02"],
  ["os/chat-tools.css",4019,"bccc0b0c8936af809b74eaa1c24946e2d13f94dae58d6e2bd550d379f594db9f"],
  ["os/chat-tools.js",15486,"255ae74a013859a80a05d178cb843d5332de4a7d9980ab43df6d069066154ee8"],
  ["os/daybook.css",10706,"7cbc408ba80d3d63d25a2ccc84b9100f7b1fac8e6e5d099ee9043c9e7231cad3"],
  ["os/daybook.js",40814,"e4879c5e878470edbe086fe91ec3cbed2ea3156ed4f2e72514ba93ee64fc2c2c"],
  ["os/desk.js",25981,"e390e98485a20cd376c5750ece62c383c2dda6823e518362371fcc29785d65cb"],
  ["os/desk/desk.css",10713,"7ef7f893922ac874bd84f141be675037ffe01553c8de6c9d321fb9a639ae866b"],
  ["os/desk/folders.mjs",9751,"bb3dffd86e88fb56eb14ae402f372a233cd442675cb7042f11792dffc948110e"],
  ["os/desk/pages.mjs",25276,"a709bc7b4ad9b256a0d9bbb5e508b11bbef11a62489546ba5f5bc877a959007d"],
  ["os/desk/panel.mjs",7190,"7b5bff3f670e273049bbbf3a96e6b402b6fb96f3a9251b341cc43addafad35f6"],
  ["os/desk/picker.mjs",18394,"d3d8ff9098262a2b675adc98a395c7f43fc12bb4d53832a1a38bf90a0c93ba0f"],
  ["os/device-page.js",58611,"d364e8bcee5a120469944462c68e1b63ada3925443f64c165ff4683e0f568a62"],
  ["os/device.css",18462,"75b77e33bf45d436686e974f6f2de44a8cce2fe45b456b10757cdec6b2613653"],
  ["os/dream-store.js",38665,"55c03d15fb9ac0f8dfd6b4100f08acb845df9167a63e216f79554d44dfef9982"],
  ["os/finder/catalog.mjs",48767,"5b9b39f6c7c4c6bdc5c4df6029be276944278a301f9d894f16e90a5f85f2d3cd"],
  ["os/finder/panel.mjs",13422,"971213a3cc3d5eb3b05e6f77bd6c8bb7b32101ef4e31ef2ee59bb186d48cd746"],
  ["os/finder/pinyin.mjs",3206,"18dd90ea87887c4720c219ce40179036f840a8f5759ba0f064b79e67b53b4bc5"],
  ["os/finder/shortcuts.mjs",12445,"53cbec01962b222af78cc0cfc544a2bbd72c37abc1ece26a0a49cf35250a5599"],
  ["os/fluid-panel.css",6424,"df4c2dbf7e22d189348d96f4e243128cb3e9119b6a4abfc7efdae915c4016905"],
  ["os/fluid-panel.js",57831,"f75608a1a00245e35a3b6a9abfccfde002777e42038c1a60531d75d03ed597f4"],
  ["os/fluid.js",25871,"13c72f4839e692023dc55e708a545e606b3564b29b69d6942341e061e04df163"],
  ["os/group-turns.mjs",15880,"e840f7117c449d7e8520ad498f2c7c81640aba3239018a20e9adf6eb0d8357aa"],
  ["os/home-chat.js",16576,"eee912560d48ee11c013e6374cb1d9f2d260bae7d86729c8d1c9268d30af185e"],
  ["os/home-library.js",65166,"5f33d07392654a4cb3e7fcb75759e9f867534b6bca7be7eff8d78cbf7482ec40"],
  ["os/home-sticky.js",30424,"d8287279e6b9fab8432bd200a1dba9ab4f17a870d23909110ff682b5dd31fb34"],
  ["os/icons.js",81297,"ccf0c03d5eb14a9e9fd53966557ddedb959f679cc49952448cfce4daec200782"],
  ["os/ime/ime.js",63034,"7978727aeafe8eff466b07c88083ff55be7a19d3fb940550c0756f702fc979b8"],
  ["os/island-skins.js",19826,"e0e31ba9936737b86146ff520214a66097c3a89df8a638d913175719d0b764dd"],
  ["os/island.css",28836,"ba0ced076d3d2dc3923144d649702c46b9e2b10ffd97edb3ad3498c0f0734aff"],
  ["os/island.js",77740,"5e0ff8ac2f5cd4aa750d3c58614aa9a87ec14d8fcc0077f9251f798eb5c71fe9"],
  ["os/language-prefs.js",1264,"a049fe3342572fe7018d59af71fb9fd002a4d0765fc4fc9c664b8c34073d4653"],
  ["os/lib/dc-runtime.js",73607,"0f8982c068f40568f21309d9d97d63ca9a8c025d30587b9684f4e12208e7c939"],
  ["os/lib/react.production.min.js",10751,"d949f1c3687aedadcedac85261865f29b17cd273997e7f6b2bfc53b2f9d4c4dd"],
  ["os/link-api.js",35558,"55cbccb251adc8714829084fb3374dc7f0b3418a45985d94e092f54ab762c9cf"],
  ["os/link-guests.js",74667,"6088b65ddb5b521d748733b6302f498b853444d556d90f27e2e51143738881e3"],
  ["os/liquid-glass.css",8906,"12ea8f27631bce55288af046371f4c398423bebef09f581f6411fbc8ca20dddf"],
  ["os/liquid-glass.js",10616,"9eba5a3362f55eaff460ccf38075c9a7f544c2679b1e80d70092aaf385bad7d1"],
  ["os/locate-panel.js",19043,"ef266972dddc3b3296071a3264043031f583ee768b56b1abac7bcc8a8ee0fe5e"],
  ["os/mcp-agent.js",52722,"a7c3dcbf94596e4ee58f902add1aa04ee040a52d7914aff5d4928eb27aa9ecd0"],
  ["os/me-avatar.js",13795,"66a7fe66d6536609b86b2f5e79cbc89de5c34695f280e410cb93f80063844ef7"],
  ["os/me/desk.mjs",3871,"cd9e8d60cd9196a9bea64c07b50458615de2068c66ac45fc2dc1bae98073acb9"],
  ["os/me/friends.mjs",30680,"1ceb1b612b2b94720ff17ac153d746944d5b5df1b18ea5bb2f027445e9c6be4b"],
  ["os/me/hub.js",26604,"ed96f4399ec7c4e9e94e32ee11a3e1eb427f0c711a4d3c8cee6a2a9d6c963ba4"],
  ["os/me/me.css",21819,"6dd9ff3df8b5dfd67efe109d7d6759a33bb94226bba5bbe38483f1531f31e802"],
  ["os/me/profile.mjs",17337,"c3b36b83da3a64dc7c8e98f05e9dba1cdc773535d3d8c86f27beeff5776fd96b"],
  ["os/me/text.js",32055,"2d036f3dac2a76f8ba12541a8d5a2a0a5360a67f31600049366217c5e5ec1fc2"],
  ["os/moments-feed.js",10800,"fa50b2621c6cb6c5bbd5dad8985dbdb207c504b1a5959ae206d848997a1f6f70"],
  ["os/moments-stories.js",6217,"175caed0a015e10f54d9f083a73a569b4acf84e3be4b4969025f0eec4ee88b60"],
  ["os/music-mini.js",19460,"48c5e9d3669df5e7debc6c3055a2b474c39fa96f4ca9b5124f8719f1d1bee121"],
  ["os/nocturne-widget.js",6183,"79fd4a2b0fec2acf5c39a52d8c46c9c09e7d4f117fe22b51c985e6589e2da5e7"],
  ["os/notes/book.mjs",3548,"9945fb7f03ff66729d0f71955699e908c3d727150214912d837fca2bde88566d"],
  ["os/notify-center.js",76918,"82e30b34af31b696d85dea7cf9e9d4b4de0a5fcec6d2c8cfab6f24eed5459f21"],
  ["os/ost.js",52025,"dfcd5381333c4b185763d43c62f83d65ffc9b8412433f3d6ea5d5f8e616dcd6b"],
  ["os/phone-agent-page.js",22701,"b69c08363f818c78a009f2a1a0e5bad40c5c4abf20a77cf5cb4792ba9273b57f"],
  ["os/phone-theme.css",3883,"90945d03eb273858c967ed185b0e256191b0d50113c582ce8802b97ae6b5d94e"],
  ["os/recovery.css",2102,"140ee59b02fa93db2ec22d309629840cc4ab8c5f97396400030f3c9519ba9fb4"],
  ["os/recovery.js",11360,"c952239a2efdc83d3ac9e307aac9d7f34cfc60b810e16602d33d257979fde59c"],
  ["os/remote-link.js",20949,"33f4039a25a55a226ce6970a82e266808a53588524e0a1660849b624a1084016"],
  ["os/settings-hub.js",44272,"03f176e52f46421cff7a084cd3812a627a36fc08fc2bbb392a905b0316139d56"],
  ["os/shared/markup.mjs",727,"b19344e398056c3bdce68069b416c74f77d5d1a3c1d0db8d76eeeec81d38ddf9"],
  ["os/shared/widget-labels.mjs",1683,"867d8543c7e24c3d3965b8e4c25fd7c0ee02f5005d233b2ad215849d543d1300"],
  ["os/skin/Device.css",18085,"46fab0dc1eaeb2796a7fcae8f03b2a504eb95a2c398b1066e5153e3b348c14ec"],
  ["os/skin/Home.css",17496,"4894971adfc31925b0dd3f9d88ecdbff8dda4176cdb6f45c30125da19321b409"],
  ["os/skin/Main.css",8596,"d7fa15d2932e15a304ca44459a79dab07d9de986c959565e9559321a2514dfe0"],
  ["os/skin/Settings.css",3329,"2ce2029362b9e1d3f0a372a4678282361556edabb512e1c1cea81747b79cb0f0"],
  ["os/skin/aero.css",2365,"97fe8ce10afef3c6d9b7c9809d8b2ce2bccc7716fcdefa188ddb887ec58d2713"],
  ["os/skin/kit.css",22618,"13156138e651de55b61c764ddea7ef28fe78c2c1f79f34107dae0b70530d706e"],
  ["os/skin/motion.js",12836,"439cbe531859f895d08de7074b134eacff0d506e72e7b0be0be217b1978359a6"],
  ["os/soul-day.css",8162,"61b54525ca056b85e8aa0a0a7954bb4310bd2f01dbbbe8d0f59b9a5480e09fb8"],
  ["os/soul-day.js",11854,"99730282e4c04d86b70ae278a87f5bc9437ca0bda0d59878b1a9c95d54bc13b2"],
  ["os/statusbar.js",28201,"bd82444f900315cff870d0159707f57e0d74353569387e85049d46c8c6d03ad2"],
  ["os/studio-draft.js",2921,"e0e1e90e83ffbc672e5812e746b192069f2132d88db916880790caf14a35b3ce"],
  ["os/sticker-names.mjs",10123,"f4b8e3709a578b5cef529a604eb57ac1e2c47b5aa75e451a1deefbc3978b5b99"],
  ["os/tasks.js",6022,"f8defa9958da5eb0121b14a58b408c76a716504298a1777d9ca23e8e5ab79adb"],
  ["os/todo-core.js",20859,"f99970b4a830ac7f91906d8df25d584fa8fd71c53f50fb0d2265957612bbf9ab"],
  ["os/todo-editor.css",10183,"7dfa260829204cbb9eb47eeac6fff54e71ce105b47a9cd0489f5a64e3d562bca"],
  ["os/tone-text.js",6128,"0d6d07ae5ff9380820e1bd500820eab2db08c93d5d23b73dbd74fe7a96c82253"],
  ["os/universe.css",4661,"b01f4a71ca812ef2920ea59efab3d2b11b2c6967c15b66c65170f2831fbd83b9"],
  ["os/universe.js",16986,"6a29d43e56627297ea33a2465b672820005324bb98746f908b8563271d9a2b36"],
  ["os/voice-stream.js",11438,"10d44e43b5eadfcff5b7c481e92b7c2a247094dea2000d827f026159107c7506"],
  ["os/wall-lib.js",4054,"9115beb826a11eb0d79f16944fba2ceb98cc5c2994891d994aedef8d429569ba"],
  ["os/warmth-agent.js",58015,"f994d5260570392d31c11e7fd87d186041e54d2d6658fb7d15746a7d9432ee54"],
  ["os/weather-bottle/home-widget.js",14651,"76a6ad15f5938abd8d5ba414c601c477703064cf9bfb713675c99eaa76a46121"],
  ["os/world-engine.js",17701,"b7535dc040b736008b073f54701a3029cc705abc6d4a42dc2699aaa9ccb6d193"],
  ["vendor/fflate/fflate.umd.js",32665,"c3b34f2e9f5e74d4d7d64e01cac7a0c01954c6c406414d42185c7b53d6875ddf"],
  ["yw-chapters.js",30886,"45f8d5acbae65cbb45933b620092d086195ddc7e6cc25c775281bcaa41c73593"],
  ["yw-clip.js",17482,"8ac83073e19205c23f3c8554ad7e57a1201336a6d12c78ad6c5a6359be2a111a"],
  ["yw-cloud-board-view.mjs",9311,"2446cdb839d4bb0e46d4eb1e791391d02c7993a877e69f0a049a98863e58c722"],
  ["yw-cloud-boards.mjs",4956,"a8537376cd94e759309bb7c47504afc9dbd862859f55d55b50d2b283de7caaa2"],
  ["yw-cloud-choice.mjs",50496,"11a27065f406dd64be0636a767f35bfd4cdf6ef85359db39b60e84dffe454334"],
  ["yw-cloud-library.mjs",4680,"1fd863d058fd92327cb23d10b10cf4a06a3f4fa681cb9219572e6ae15b847d84"],
  ["yw-cloud-memory.mjs",8002,"71d682534ed31dac1cf86f4f05e5d0aba7d9cba5fd99f274070a0e87223a6223"],
  ["yw-cloud-merge.mjs",19097,"6cbefea2055ba0d8cebf4adaa23254766c97ce5bad88761908a92c30a59e7a0b"],
  ["yw-cloud-notes.mjs",10294,"9d7b3552bece3cc8ff9d0e2aa6d6e93980e3fe02c21004e67e438f80b6fa91a8"],
  ["yw-cloud-text.mjs",7337,"5f1994c25c88a0b349c25aee4979c957db86a4ce47a9037355466ac06b9c811c"],
  ["yw-cohab-api.js",36475,"3138adedac41bd579ef187f40989fe6df45a32697439dc251735471bd82ff3b3"],
  ["yw-cohab-core.js",20048,"36e5c9fffdd2d77fbaf7ad4519f2cf778b2b7bcfe146e2cebe3cf7547db2ab32"],
  ["yw-composer.js",27230,"8d9a2a5a162117f470c55cdea78f7e8831edb9268d444ddcc9ad31a5cf9e3187"],
  ["yw-cores.js",33105,"ea6d00e35c0364d08970bba16b9e7b27366db880834c9cd7eb9dc989fa771f31"],
  ["yw-device-android.js",32029,"967d695dd69c9e5783ff24abe3069e3d3921eb8b229f09420e1d64263bf24d11"],
  ["yw-device-ios.js",29922,"afbb6bb543a7f5aa387635c1748836b6ce9b8f9b349c045c9b3ac4dfe42bf091"],
  ["yw-device-iphone.js",42586,"c9767c8386040b208a792d0097d32e631efac7f650cc1c2ff0d187e6f66bcb82"],
  ["yw-device-web.js",38741,"41c1753906d60cda1963ea0a466abd77df57cc02c126b46dea0c4347c6b5425b"],
  ["yw-device.js",65905,"c8bd8c6ad909cc341a2bb8fb41a9ba8321858f56115cf1b4ee8aa60f461da88c"],
  ["yw-events.js",16145,"db4c68f8560687fb9f2b276fc0078a3637ddcc13446e1d4c137121ba45754dfa"],
  ["yw-extensions.js",8177,"07b3e7c1151469366ce36142cfe9b5b57ec77c989840b08e749e4bc61d7f0da5"],
  ["yw-agency.js",69346,"e7c9294fccecca82be44b74f80e3ff8ad3b29b05b42a8d35894859cadd779c09"],
  ["yw-human-sense.js",33097,"0dd81d6b57a89d2a0f513f3d30d1d374dbfcc391b8f802fe582b8f6e53aaef16"],
  ["yw-files.js",35399,"97688e95fec66f1664cd50910c2aeb959f2da0fbf3d2e36bfaddfaa65b9abaa4"],
  ["yw-idn.js",34256,"7bba178d2025a34e5743907800234d39789ec2b913cdfb3b15c75d5a3f9f0a39"],
  ["yw-len.js",23181,"e3aef817b234c12ea80a392722feaac34bf6d0c3e0f239e47989af1331f9984c"],
  ["yw-living-soul.js",25844,"4cc1ea09668ddb4d718582a0fe68c679d80e7653d232d734da86cd641fdd54b4"],
  ["yw-locate.js",16398,"535bb18e29c446404d0eb2119dc7f1f25be6bb5b0941bfce1a2cc9ac78f86673"],
  ["yw-lock.js",17171,"98832619a3ca7c01be928be37b927736540a23376c7d15a63af0d055e880e0b4"],
  ["yw-memfile.js",42764,"f684b2c0183443e1d7fcb1825cc7c1bbdeff1a8aa5fb7ae24a4cabfa9e7f9e96"],
  ["yw-mind.js",79063,"1ceecb83ffd6ceb26b7f7d53e4013459b52c77569ac1b33dcf85bda0f19be87c"],
  ["yw-music-api.js",22248,"cc21ec6143a5de47e9922cf5016f3a3936cb816cc94d4620655dd98f46428036"],
  ["yw-native-runtime.js",12078,"dd386723fa37da868b68eb2d411f3a141a07f88bc2794e25e06e09ece40d45df"],
  ["yw-nl.js",65901,"0847a1cccbcadd135bd8db8b3fe947717e92ef6d348ca00ee635ba6821febe7e"],
  ["yw-official.js",62082,"43e1339a771f9de97f2f32fefc0f88d65be49a005681f6b0ce48918cb4393abb"],
  ["yw-percept-collect.js",25089,"b2a11f4c5a5dec62402b0de80c49ebeea34f2c0a9fbc55b19c3eb9236e940a0c"],
  ["yw-percept.js",54023,"52db6b3b578bdec43a005861555214d3f4c52468cc34e401607517333d66b4ae"],
  ["yw-persona.js",63770,"3504d0ee0b52ed8c794a2178d2255b9813068ba4bf5d20fe92bb63e6d027d560"],
  ["yw-phone-tools.js",83818,"b4a860168c8fe8f2623d868e8ebfc2cc9eea895d82a711bf93da370ff41bcf2e"],
  ["yw-quick-core.js",49768,"9d901b1200751b5e56e129dd5a14be01b52c231d48e6041ba05bd75d1d0b1bbc"],
  ["yw-quick.css",35094,"4750edd865e7169ba815db74fa19ea5d2be2063fd3003edabb5988e543302840"],
  ["yw-quick.js",78350,"133a3cda4b1a17b078b0ddd76e7d31775ce79a80234e73c5bca0cf086ae1543f"],
  ["yw-ring.js",32674,"f45c71011f7830a8ea0b123fc084a723e80e63a87f16140eefe23edb3e26b0dd"],
  ["yw-save-worker.js",1917,"8f2d457e1b4f976ee3b5dcc343396546e364d577780ddd0e9e19ce39fd5d1fe0"],
  ["yw-sdk.js",5891,"59e6e93a0732933d782662ce34acd311c2a4a44a0b74e801acad14219a758233"],
  ["yw-shadow.js",34658,"1f031aaffe758233d46b1e002b478a8a030dc173f4c70efe6cd6f15b823f6178"],
  ["yw-stage.js",21696,"2acab8ac2c57c9d2a5117ebfbd78a7d2583474202cd5c29b9564e047589367b4"],
  ["yw-taphone.js",52003,"3a6e630586eaa778943c32809fc9f22c8396f5d2ff6f70728c47fde6662f2da1"],
  ["yw-todo.js",17342,"4dc89d6808c37b0a2afcef64fdac096bb6f2720501d2a694d6d830c03eb14bf4"],
  ["yw-tone.js",17318,"5464907c1a8f26070df5deed9c990d78fe170362453af2938ef858cbdccc89eb"],
  ["yw-tutorial.js",48499,"3445b2a1f130200bff3792d27dd962e8463c65d28e0a54997f1d22ab703a6934"],
  ["yw-widgets.js",11502,"fe9a6d56a4a4ff923e148221a4f7556b337a91be62cef72f2409007796b3afdb"],
  ["yw-share.js",8317,"92d37662371043192c210fa7139a22d9a519f9f0dc4b148b413c6354299dc0f1"],
  ["yw-tutorial.css",16366,"ebb6d7b58d89adcb8840151c6e3513cd8ab6b38a8feb67fec4acbf0454583244"],
  ["os/music-shelf.js",5453,"d9e03d5760a32547138d12e52f2652de701d78ed2cba15348445eb64a4e87a27"],
  ["os/music-ta.js",29955,"f487f0f22d59520501321fb5e47a38e50c94b59c6e5604f75d5691b04d52c5cd"],
  ["os/ws-tools.js",23041,"8438af16d4ad1a360c1e7f00eb03f9575aa0b796147b27189ab72c32af9083f5"]
]; // release patches
// Content-versioned tags must not bypass this worker's offline cache.
// Only the exact public URLs of this release can reuse canonical entries.
// 入口直接載入的身分、診斷、公告與禮物程式必須和 HTML 同一版。
// 僅驗證公開程式碼，不快取使用者資料、憑證或 API 回覆。
const PROFILE_ENTRY = ["yowen-id.js","yowen-supabase.js","yw-profile-sync.js","yw-diag.js","yw-notice.js","yw-gift.js"];
const ENTRY_ALIASES = new Map();
// Generated by tools/check/offline-carry.mjs. Memory can open without
// Settings or another copy of the vector engine in its window.
const MEMORY_VIEW_FILES = [["os/memory.js",170186,"009fab7602269e9751e981a20e51722ebd1557507e43724e3ac2aad2a73c1655"],["os/memory-vec.js",16883,"979366bbd775f0c1e6dffeaa0aada82ce6012082108ebf6f792a585081ab2a11"],["os/memory-tidy.js",9551,"9868d21109723b811390f5e7963b3741d76e5140afde339f9883328a7fe9500f"],["os/memory-shore.js",22526,"f7315a9744562b4fe5e5166e91a986986166fc3af5d4e1a5ffc99cfb8d35923b"],["os/memory-3d.js",54323,"4cd9983f4604eb7fb29f567b96bb67c8ff478c23938a55039b1004d7d72d982f"],["os/memory-3d-lite.js",20625,"a6cc5dce9a1a2ad87b1ca0f800eaccd0f847bea17a9bcb22a4bcde72a2331279"],["os/memory.css",50999,"f47b14bcb1cb58a9c857fb1b28964b71be5dc276934202164169113c0fd22d00"]];
// Only the marked parser version may read the new, inert template source.
const DC_RUNTIME_PINS = PATCH_FILES.filter(row=>row[0]==="os/lib/dc-runtime.js");
EXACT_PUBLIC.set(FIRST_CHAT_DOC,FIRST_CHAT_FILES[0]);
EXACT_PUBLIC.set(new URL(WALLET_BUNDLE[0],SCOPE).href,WALLET_FILES[0]);
for (const row of [...FIRST_CHAT_FILES.slice(1),...WALLET_FILES.slice(1),...MEMORY_VIEW_FILES,...VN_FILES,...DC_RUNTIME_PINS]) {
  const name=new URL(row[0],SCOPE).href;
  EXACT_PUBLIC.set(name,row);
  ENTRY_ALIASES.set(name+"?v="+row[2].slice(0,20),name);
}
for (const path of ["index.app.js","yw-device.js","yw-mind.js","yw-share.js","yw-agency.js","yw-human-sense.js","yw-nl.js","os/vecmem.js","os/badge.js","yw-tutorial.css","yowen-id.js","yowen-supabase.js","yw-profile-sync.js","yw-diag.js","yw-notice.js","yw-gift.js"]) {
  const name=new URL(path,SCOPE).href;
  const identity=PROFILE_ENTRY.includes(path);
  const row=(identity ? STARTUP_COPIES : PATCH_FILES).find(row=>row[0]===path);
  if (identity) EXACT_PUBLIC.set(name,row);
  const digest=row[2];
  ENTRY_ALIASES.set(name+"?v="+digest.slice(0,20),name);
}
const PATCH_PINS=new Map((VERSION===STARTUP_VERSION?PATCH_FILES:[]).map(row=>[new URL(row[0],SCOPE).href,row]));
function patchPolicy(file) {
  const policy=file?.headers.get("Cache-Control")||"";
  if (/\b(?:no-cache|no-store|private|must-revalidate|proxy-revalidate)\b/i.test(policy)) return false;
  if (/\bno-cache\b/i.test(file?.headers.get("Pragma")||"")) return false;
  const ages=policy.match(/(?:^|,)\s*max-age\s*=\s*\d+\s*(?=,|$)/gi);
  return ages?.length===1 && Number(ages[0].split("=")[1])*1000>=FRESH_MS;
}
// A failed upgrade may already have downloaded the large public bundle.
// A separate URL keeps it out of normal lookups, including older workers'
// cross-cache fallbacks. This is a validator candidate, never a direct hit.
const RETRY_CACHE="yw-update-core-v1:"+new URL(SCOPE).pathname;
const RETRY_URL=new URL(".update/"+encodeURIComponent(VERSION)+"/index.app.js",SCOPE).href;
// A proxy can return an error document with status 200. Reject it on
// both the installer and the ordinary refresh path before any cache write.
function validBody(url,file) {
  if (url===ROLE_URL) {
    const mime=(file.headers.get("Content-Type")||"").split(";",1)[0].trim().toLowerCase();
    return !!file.body && !file.headers.has("Content-Range") &&
      ["application/octet-stream","application/gzip","application/x-gzip","binary/octet-stream"].includes(mime) &&
      (file.headers.has("Content-Encoding") || !file.headers.has("Content-Length") ||
       Number(file.headers.get("Content-Length"))===ROLE_PACK[1]);
  }
  const path=new URL(url).pathname;
  if (!/\.(?:m?js|css|wasm|html)$/i.test(path)) return true;
  const type=(file.headers.get("Content-Type")||"").split(";",1)[0].trim().toLowerCase();
  if (file.body===null || file.headers.has("Content-Range") ||
      file.headers.has("Content-Length") && !(Number(file.headers.get("Content-Length"))>0)) return false;
  if (/\.m?js$/i.test(path)) return /^(?:text|application)\/(?:x-)?(?:java|ecma)script$/.test(type);
  if (/\.html$/i.test(path)) return type==="text/html";
  if (/\.css$/i.test(path)) return type==="text/css";
  return type==="application/wasm";
}
function reusableCore(file) {
  if (!file || file.url!==CORE_APP || file.status!==200 || file.type!=="basic" || file.redirected ||
      !mayStore(file) || !validBody(CORE_APP,file)) return false;
  const vary=file.headers.get("Vary")||"", tag=file.headers.get("ETag")||"";
  return (!vary || vary.trim().toLowerCase()==="accept-encoding") &&
    /^(?:W\/)?"[!#-~]{1,250}"$/.test(tag) && +(file.headers.get("Content-Length")||0)<=24*1024*1024;
}
async function clearRetry() {
  try { await caches.delete(RETRY_CACHE); } catch { /* optional */ }
}
async function retryCore(names,cache) {
  // Power loss may have left a complete response, but no index.html.
  if (names.includes(SHELL)) {
    try {
      const file=await cache.match(CORE_APP,{ignoreVary:true});
      if (reusableCore(file)) {
        if (names.includes(RETRY_CACHE)) await clearRetry();
        return {file,fromSlot:false};
      }
    } catch {}
  }
  if (names.includes(RETRY_CACHE)) {
    try {
      const retry=await caches.open(RETRY_CACHE);
      const file=await retry.match(RETRY_URL,{ignoreVary:true});
      if (reusableCore(file)) return {file,fromSlot:true};
    } catch {}
    await clearRetry();
  }
  return null;
}
async function rememberCore(cache) {
  try {
    const file=await cache.match(CORE_APP,{ignoreVary:true});
    if (!reusableCore(file)) return;
    checkedAt=0;
    if (await lowSpace()) { await clearRetry(); return; }
    const retry=await caches.open(RETRY_CACHE);
    await retry.put(RETRY_URL,file);
  } catch { /* a failed optional copy cannot block rollback */ }
}
async function installShell() {
  // 異常中斷的下載可能比仍在使用的版本更新。不能讓空的暫存區
  // 掩蓋已安裝的完整版本，也不能把快取查詢錯誤當作首次安裝。
  const names = await caches.keys();
  let previous = null, prior = null;
  for (const name of names.slice().reverse()) {
    if (!name.startsWith("yw-shell-") || name === SHELL) continue;
    const candidate = await caches.open(name);
    if (!await candidate.match(CORE_APP, {ignoreVary:true}) || !await candidate.match(ROOT_DOC, {ignoreVary:true})) continue;
    previous = name; prior = candidate;
    break;
  }
  if (!prior) {
    // A redirected or private response must not become the fallback.
    // A stalled optional page must not hold up the first installation.
    const control=new AbortController();
    const timeout=setTimeout(()=>control.abort(),6000);
    try {
      const fallback=await fetch(OFFLINE_URL,{cache:"no-cache",credentials:"same-origin",signal:control.signal});
      if (fallback.type==="basic" && sharedFile(OFFLINE_URL,fallback)) {
        await (await caches.open(SHELL)).put(OFFLINE_URL,fallback);
      }
    } catch { /* fetch it again during a later warm-up */ }
    finally { clearTimeout(timeout); }
    return;
  }
  // 先前的網路優先版本仍可使用，下一次更新檢查再試。不能為了安裝新程式
  // 擠掉本機資料，也不在省流量模式下主動下載主程式。
  // The mandatory role catalog needs Web Crypto on every upgrade.
  // Leave the previous worker active without downloading a doomed update.
  if (!self.crypto?.subtle) throw Error("Incomplete public catalog");
  if (self.navigator?.connection?.saveData) throw Error("Offline update deferred");
  if (await lowSpace()) {
    if (names.includes(RETRY_CACHE)) await clearRetry();
    throw Error("Offline update deferred");
  }
  // 舊版的入口可能仍放在一般頁面快取。沒有快取的應用不增加換版流量。
  const pages = previous.replace(/^yw-shell-/, "yw-pages-");
  const priorPages = names.includes(pages) ? await caches.open(pages) : null;
  const selected = new Set(REOPEN);
  for (const bundle of APP_REOPEN) {
    const entry = new URL(bundle[0], SCOPE).href;
    if (await previousFile(entry,true)) {
      for (const path of bundle) selected.add(new URL(path, SCOPE).href);
      // Existing ANGEL.NET profiles can have receipts without the chat pack
      // in the current profile. The bridge opens the app center first. Carry
      // its real acquisition screen only when upgrading this visited app.
      if (bundle[0]===ANGEL_BUNDLE[0]) {
        for (const path of [...MARKET_BUNDLE,...MARKET_SHARED]) selected.add(new URL(path,SCOPE).href);
      }
    }
  }
  // 僅核對這一版明列的公開檔案。一般頁面快取可能留有先前按需
  // 下載的題庫。不可列舉或搬移私人、帶憑證或已失效的頁面。
  // page() 將含角色參數的導覽存到不含參數的鍵。只用這種回應判斷
  // 是否開過應用，不得沿用它的正文、網址或驗證標記來更新公開檔案。
  async function previousFile(url, entryOnly = false) {
    const checked = file => file?.type === "basic" &&
      (file.url === url || stampedCore(url,file) && patchPolicy(file) ||
       entryOnly && file.url?.startsWith(url+"?")) && sharedFile(url, file);
    return checked(await prior.match(url, {ignoreVary:true})) ||
      checked(await priorPages?.match(url, {ignoreVary:true})) || null;
  }
  const threadPins=new Map(ANGEL_THREAD_FILES.map(row=>[new URL(row[0],SCOPE).href,row]));
  const layoutPins = new Map(CHAT_STYLE_COPIES.map(row=>[new URL(row[0], SCOPE).href,row]));
  const entries = new Map(await Promise.all([...LAZY_REOPEN,...CHAT_STYLE_COPIES].map(async ([path]) => {
    const url = new URL(path, SCOPE).href;
    return [url, await previousFile(url)];
  })));
  // Keep only the files already present on this device. A shared
  // stylesheet does not mean all of its day/night images were cached.
  for (const url of layoutPins.keys()) if (entries.get(url)) selected.add(url);
  for (const bundle of LAZY_REOPEN) {
    if (!entries.get(new URL(bundle[0], SCOPE).href)) continue;
    for (const path of bundle) selected.add(new URL(path, SCOPE).href);
  }
  // 最後才寫入經過驗證的入口。程序突然中止時，下一次安裝仍可
  // 辨認完整的舊版，不會把下載到一半的這一版當作換版來源。
  const required = [...selected].filter(url => url !== ROOT_DOC);
  const cache = await caches.open(SHELL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  const retry=await retryCore(names,cache);
  const checked=[];
  let index = 0, saveCore = false;
  // Previously optional startup resources become mandatory when one of
  // their consumers is restored. Reuse only the exact public bytes.
  const startupPins=new Map();
  if (VERSION===STARTUP_VERSION && self.crypto?.subtle) {
    const icon=PUBLIC_COPIES.find(([path])=>path===DEVICE_ICON);
    startupPins.set(new URL(DEVICE_ICON,SCOPE).href,icon);
    for (const row of CALL_COPIES) startupPins.set(new URL(row[0],SCOPE).href,row);
    for (const row of STARTUP_COPIES) {
      if (row[0]==="yowen-id.css" || row[0]==="os/tutorial.json" || row[0]==="os/ja-reading.js" || row[0]==="os/wx-themes.js" || row[0]===VOICE_OUTPUT || VOICE_CORE.includes(row[0]) || row[0]==="os/char-alts.js" || row[0]==="os/pet.js" || CHAT_EXTRAS.includes(row[0]) || SHELL_EXTRAS.includes(row[0]) || CITY_VIEW.includes(row[0]) || INBOX_REOPEN.includes(row[0]))
        startupPins.set(new URL(row[0],SCOPE).href,row);
    }
  }
  async function download(url) {
    const style=layoutPins.get(url);
    if (style && VERSION===STARTUP_VERSION && self.crypto?.subtle) {
      const pair=await resolvePinnedFile(style,key=>entries.get(key),controller.signal);
      if (!pair || controller.signal.aborted) throw Error("Offline chat layout incomplete");
      await cache.put(...pair);
      return;
    }
    const pin=EXACT_PUBLIC.get(url) || ACADEMY_PINS.get(url) || threadPins.get(url);
    if (pin) {
      const pair=await resolvePinnedFile(pin,previousFile,controller.signal);
      if (!pair || controller.signal.aborted) {
        if (IME_FILES.includes(pin)) throw Error("Incomplete keyboard engine");
        if (threadPins.has(url)) throw Error("Incomplete comment reader");
        if (url===ROLE_URL) throw Error("Incomplete public catalog");
        if (ENTRY_MODULES.includes(pin[0]) || PROFILE_ENTRY.includes(pin[0])) throw Error("Incomplete entry module");
        if (DC_RUNTIME_PINS.includes(pin)) throw Error("Incomplete display runtime");
        if (VN_FILES.includes(pin)) throw Error("Incomplete story reader");
        if (MEMORY_VIEW_FILES.includes(pin)) throw Error("Incomplete memory module");
        if (FIRST_CHAT_FILES.includes(pin)) throw Error("Incomplete first chat lesson");
        if (WALLET_FILES.includes(pin)) throw Error("Incomplete virtual wallet");
        throw Error(EXACT_PUBLIC.has(url) ? "Incomplete public artwork" : "Incomplete academy course");
      }
      await cache.put(...pair);
      return;
    }
    const sharedPin=startupPins.get(url);
    if (sharedPin) {
      // 若舊版程式完全相同，連驗證請求也不必送。內容有變時，
      // 只有本版雜湊相符的公開副本才可加入即將啟用的快取。
      const pair=await resolvePinnedFile(sharedPin,previousFile,controller.signal);
      if (!pair || controller.signal.aborted) throw Error("Shared startup update incomplete");
      await cache.put(...pair);
      return;
    }
    const resume=url===CORE_APP && retry;
    let hit=resume?.file || (entries.has(url) ? entries.get(url) : await previousFile(url));
    const patch=PATCH_PINS.get(url);
    let discarded=false;
    const checking=patch && hit && patchPolicy(hit);
    if (checking) {
      const pair=await verifiedPatch(patch,hit,controller.signal).catch(()=>null);
      if (controller.signal.aborted) throw Error("Offline update timed out");
      if (pair && !resume) {
        await cache.put(...pair);
        // A reused response keeps its original Date and other headers.
        // Record the local validation separately, only for this build.
        await noteChecked(checked,WARM_LIST.indexOf(url),url,hit,hit,true);
        return;
      }
      if (!pair) {
        // A stale ETag can otherwise validate corrupt bytes with a 304.
        if (resume) await clearRetry();
        hit=null;
        discarded=true;
      }
    }
    const headers = hit ? cond(hit) : {};
    const res = await fetch(url, {headers, cache:discarded?"reload":"no-cache", credentials:"same-origin", signal:controller.signal});
    if (res.status===304) {
      if (!mayStore(res)) throw Error("Non-public revalidation");
      // 伺服器回覆「未修改」時，只能沿用本次實際核對的公開檔案。
      if (!revalidated(headers, res, !!resume)) {
        if (resume) await clearRetry();
        throw Error("Unexpected offline validator");
      }
    }
    const file = res.status === 304 ? hit : res;
    if (file.status !== 200 || file.type !== "basic" || file.redirected || !mayStore(file)) throw Error("Offline update incomplete");
    if (!validBody(url,file)) throw Error("Unexpected offline resource type");
    if (patch && (checking || patchPolicy(file)) && res.status!==304 &&
        !await pinnedFile(patch,()=>file,controller.signal)) throw Error("Offline shell file mismatch");
    if (url === ROOT_DOC) {
      const html=await file.clone().text();
      if (!html.includes('name="yw-build" content="' + VERSION + '"') ||
          !html.includes('data-yw-roster="./' + ROLE_PACK[0] + '"')) throw Error("Offline build mismatch");
    }
    await cache.put(url, file);
    if (res.status===304 && !fresh(file,WARM_AGE)) await noteChecked(checked,WARM_LIST.indexOf(url),url,hit,res);
    if (url===CORE_APP) saveCore=res.status===200 || (resume && !resume.fromSlot);
  }
  async function stage() {
    while (!controller.signal.aborted && index < required.length) {
      await download(required[index++]);
    }
  }
  const jobs=[stage(),stage(),stage(),stage()];
  try {
    await Promise.all(jobs);
    if (!controller.signal.aborted) await download(ROOT_DOC);
    if (controller.signal.aborted) throw Error("Offline update timed out");
  } catch (e) {
    controller.abort();
    // Close all writers before checking for a fully committed response.
    await Promise.allSettled(jobs);
    if (saveCore) await rememberCore(cache);
    await caches.delete(SHELL).catch(() => {});
    throw e;
  } finally { clearTimeout(timer); }
  if (checked.length) await storeChecks(checked);
  // 入口與必要程式都已提交。選用資源缺漏或讀寫失敗不會讓離線聊天回退。
  await carryPublic(previousFile,selected).catch(()=>{});
}

// Only exact, public resources listed by this release can be copied. Read
// decoded bytes (compressed Content-Length may differ) with a per-file cap.
async function pinnedFile([path,size,digest], read, signal) {
  if (!self.crypto?.subtle) return;
  const url=new URL(path,SCOPE).href;
  const file=await read(url);
  if (signal.aborted || file?.type!=="basic" || file.url!==url || !sharedFile(url,file) ||
      !variesByEncoding(file) || file.headers.has("Content-Range")) return;
  const mime=(file.headers.get("Content-Type")||"").split(";",1)[0].trim().toLowerCase();
  if (((path===LAKE_PATH || path.endsWith(".mjs")) && !/^(?:text|application)\/(?:x-)?(?:java|ecma)script$/.test(mime)) ||
      (path.endsWith(".webp") && mime!=="image/webp") || (path.endsWith(".png") && mime!=="image/png") ||
      (path.endsWith(".json") && ((path!=="os/tutorial.json" && path!=="os/finder/jyutping.json" && !ACADEMY_LESSONS.has(path)) || mime!=="application/json")) ||
      (path.endsWith(".woff2") && mime!=="font/woff2" && mime!=="application/font-woff2")) return;
  if (!file.headers.has("Content-Encoding") && file.headers.has("Content-Length") &&
      Number(file.headers.get("Content-Length"))!==size) return;
  const body=file.clone().body;
  if (!body) return;
  const stream=body.getReader(), data=new Uint8Array(size);
  const cancel=()=>stream.cancel().catch(()=>{});
  signal.addEventListener("abort",cancel,{once:true});
  let offset=0;
  try {
    for (;;) {
      const {value,done}=await stream.read();
      if (done) break;
      if (offset+value.byteLength>size) { cancel();return; }
      data.set(value,offset);
      offset+=value.byteLength;
    }
  } finally { signal.removeEventListener("abort",cancel); }
  if (signal.aborted || offset!==size) return;
  const hash=await self.crypto.subtle.digest("SHA-256",data);
  if (!signal.aborted && Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")===digest) return [url,file];
}
// Only for named dependencies of a previously cached entry. Reuse the same
// body, URL, privacy and digest checks for the stored and fetched response.
async function resolvePinnedFile(row,read,signal,onlyCached=false) {
  // The previous shell can briefly lose a Cache handle or a body stream
  // while resuming. Retry only thrown local reads, never an invalid digest
  // or a failed download. A persistent miss gets the same verified fetch
  // as a clean install. The active shell remains untouched on failure.
  let seen=false;
  const lookup=onlyCached ? async url=>{
    const file=await read(url);
    if (file?.type==="basic" && file.url===url && sharedFile(url,file) &&
        variesByEncoding(file) && !file.headers.has("Content-Range")) seen=true;
    return file;
  } : read;
  for (let attempt=0;attempt<2;attempt++) {
    if (signal.aborted) return;
    try {
      const pair=await pinnedFile(row,lookup,signal);
      if (signal.aborted) return;
      if (pair) return pair;
      break;
    } catch { /* bounded local read retry */ }
  }
  if (signal.aborted || (onlyCached && !seen) || self.navigator?.onLine===false || self.navigator?.connection?.saveData) return;
  return pinnedFile(row,key=>fetch(key,{cache:"no-cache",credentials:"omit",redirect:"error",signal}),signal);
}
// 舊版可能只有入口，新版將繪製模組分開。五個相依程式都驗證通過才補
// 繪製模組。沿用已經更新過的入口，不讀取領養、角色或圖片資料。
async function copyPetFiles(read,signal,selected) {
  if (VERSION!==STARTUP_VERSION || signal.aborted) return;
  const parts=PUBLIC_COPIES.filter(row=>row[3]==="pet");
  const launcher=STARTUP_COPIES.find(([name])=>name==="os/pet.js");
  if (parts.length!==6 || !launcher) return;
  const [entry,rig,...rest]=parts;
  const first=await pinnedFile(rig,read,signal);
  if (!first || signal.aborted) return;
  const deps=await Promise.all(rest.map(row=>pinnedFile(row,read,signal)));
  if (!deps.every(Boolean) || signal.aborted) return;
  const staged=selected.has(new URL(launcher[0],SCOPE).href);
  const [module,loader]=await Promise.all([
    resolvePinnedFile(entry,read,signal),
    staged ? null : resolvePinnedFile(launcher,read,signal)
  ]);
  if (!module || (!staged && !loader) || signal.aborted) return;
  const cache=await pagesCache();
  for (const pair of [first,...deps,module]) {
    if (signal.aborted) return;
    await cache.put(...pair);
  }
  if (loader && !signal.aborted) await (await shellCache()).put(...loader);
}
async function copyIfPresent(read,signal,selected) {
  // Reuse verified public demo portraits only if this device opened Social.
  // Missing pictures are optional and never cause a download during install.
  const social=selected.has(new URL(SOCIAL_BUNDLE[0],SCOPE).href);
  const images=PUBLIC_COPIES.filter(([path,,,group])=>
    path!==DEVICE_ICON && (!group || (social && group==="social")));
  const group=PUBLIC_COPIES.filter(row=>row[3]==="weather");
  const pick=row=>pinnedFile(row,read,signal).catch(()=>null);
  // Check the weather entry before loading the shared 3D library. Publish
  // the entry last so a missing dependency is fetched again on demand.
  const row=group.pop();
  let entry=await pick(row);
  // The last document-only renderer is incompatible with the worker. Only
  // replace that exact public copy, and only if its whole 3D set was cached.
  const prior=["os/weather-bottle/wb-3d.js",35667,"dee77b730499b9d9fbeefb4f93ffea56c023d84c8179d6c27a227976b0973db7"];
  const upgrade=!entry && !signal.aborted && row[0]===prior[0] && row[2]!==prior[2] && await pick(prior);
  if ((entry || upgrade) && !signal.aborted) {
    const deps=await Promise.all(group.map(pick));
    if (!signal.aborted && deps.every(Boolean)) {
      if (upgrade) entry=await resolvePinnedFile(row,async()=>null,signal).catch(()=>null);
      if (entry && !signal.aborted) try {
        const cache=await pagesCache();
        for (const pair of [...deps,entry]) {
          if (signal.aborted) return;
          await cache.put(...pair);
        }
      } catch { /* 下次打開天氣瓶時再載入 */ }
    }
  }
  let i=0;
  async function copy() {
    while (!signal.aborted && i<images.length) {
      const pair=await pick(images[i++]);
      if (pair && !signal.aborted) {
        try {
          const cache=await pagesCache();
          if (!signal.aborted) await cache.put(...pair);
        } catch { /* 下次有需要時再載入 */ }
      }
    }
  }
  await Promise.all([copy(),copy()]);
}
// These files are part of the normal public warm-up. Keep them in the
// shell so warm() and versioned offline lookups see the verified bodies.
// Nothing optional may replace a required file that was just installed.
async function copyStartup(read,selected,signal,progress) {
  if (VERSION!==STARTUP_VERSION) return;
  const allowed=new Set(WARM_LIST);
  // Reuse a previously downloaded font only if its bytes still match.
  // An absent or corrupt fallback must never gate an offline upgrade.
  for (const path of FALLBACK_FONTS) {
    const url=new URL(path,SCOPE).href;
    if (IN_SHELL.has(url)) allowed.add(url);
  }
  const cache=await shellCache();
  // Older workers did not preload three small scripts loaded by the
  // character card. Only request a missing one if the card itself matched.
  // Do not fetch profile data, or let a slow connection gate the update.
  const profiles=new Map(STARTUP_COPIES.filter(([path])=>PROFILE_SCRIPTS.includes(path)).map(row=>[row[0],row]));
  async function profile(path) {
    const row=profiles.get(path);
    if (!row || signal.aborted) return;
    const url=new URL(path,SCOPE).href;
    if (selected.has(url) || !allowed.has(url)) return;
    const pair=await resolvePinnedFile(row,read,signal);
    if (pair && !signal.aborted) await cache.put(...pair);
  }
  // Keep the three readers bounded. Each can verify its next public file
  // while the cache commits the last one. A slow profile dependency must
  // not stall unrelated local scripts behind a network fetch.
  let index=0,card;
  const refreshes=[];
  async function store(row,pair) {
    try {
      await cache.put(...pair);
      progress?.(true);
      if (row[0]==="os/char-plus.js" && !signal.aborted)
        card=Promise.allSettled(PROFILE_SCRIPTS.map(profile));
    } catch { /* Leave it for the regular online warm-up. */ }
  }
  async function one() {
    let writing;
    while (!signal.aborted && index<STARTUP_COPIES.length) {
      const row=STARTUP_COPIES[index++];
      const url=new URL(row[0],SCOPE).href;
      if (selected.has(url) || !allowed.has(url) || profiles.has(row[0])) continue;
      // Keep existing approval and language support when their bytes
      // change. Only refresh previously cached public scripts. A file
      // already required by a topic bundle is skipped by selected above.
      if (row[0]==="os/shop-agent.js" || row[0]==="yw-hans.js") {
        refreshes.push(resolvePinnedFile(row,read,signal,true)
          .then(pair=>pair && !signal.aborted && cache.put(...pair)).catch(()=>{}));
        continue;
      }
      const pair=await pinnedFile(row,read,signal).catch(()=>null);
      if (!pair || signal.aborted) continue;
      if (writing) await writing;
      if (signal.aborted) break;
      writing=store(row,pair);
    }
    if (writing) await writing;
  }
  try { await Promise.all([one(),one(),one()]); }
  finally { progress?.(false); }
  await Promise.allSettled([card,...refreshes]);
}
async function carryPublic(read,selected) {
  if (!self.crypto?.subtle) return;
  // Normal upgrades finish immediately. A slow local cache still making
  // verified writes gets up to two extra windows. A stalled profile fetch,
  // failed writes or an idle reader must not keep the old worker alive.
  const control=new AbortController();
  let timer, advanced=false, extra=2;
  const expire=new Promise(resolve=>{
    function check() {
      if (advanced && extra>0) {
        --extra;
        advanced=false;
        timer=setTimeout(check,1500);
        return;
      }
      control.abort();
      resolve();
    }
    timer=setTimeout(check,1500);
  });
  async function carry() {
    const signal=control.signal;
    if (await lowSpace() || signal.aborted) return;
    await Promise.allSettled([copyIfPresent(read,signal,selected),copyStartup(read,selected,signal,wrote=>{advanced=wrote;}),copyPetFiles(read,signal,selected)]);
  }
  try { await Promise.race([carry(),expire]); }
  finally { clearTimeout(timer); }
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => /^yw-(offline|shell|pages)-/.test(k) && k !== SHELL && k !== PAGES).map((k) => caches.delete(k)));
  } catch { /* 略過 */ }
  await clearRetry();
  // 以前開過 navigation preload；現在頁面都由下面自己跟伺服器確認，留著會讓同一頁多下載一次
  try { if (self.registration.navigationPreload) await self.registration.navigationPreload.disable(); } catch { /* 略過 */ }
  await self.clients.claim();
})()));

// 頁面閒下來時（外殼載好一陣子之後、開場頁的音樂下載完之後）叫一次：把外殼整批存起來，下次沒網路也打得開
let warming = null, tight = false, checkedAt = 0, checking;
// One shared queue, one vote per requesting tab. A settings change in a
// different account must not cancel another client's offline preparation.
const warmClients = new Set();
// 同時下載多個檔案時共用一次估算；即使沒跑過預載，也要保留聊天資料的空間。
async function lowSpace() {
  if (checking) return checking;
  if (checkedAt && Date.now() - checkedAt < 30000) return tight;
  checking = (async () => {
    try {
      const est = await self.navigator?.storage?.estimate?.();
      tight = !!(est && est.quota && est.usage >= est.quota * 0.8);
    } catch { /* 無法讀取時沿用上次結果 */ }
    checkedAt = Date.now();
    return tight;
  })().finally(() => { checking = null; });
  return checking;
}
// Cache Storage is shared by all profiles on this origin. A Vary rule
// for account data must survive our ignoreVary lookups for static files.
function mayStore(res) {
  return !/\b(?:no-store|private)\b/i.test(res.headers.get("Cache-Control")||"") &&
    !/(?:^|,)\s*(?:\*|cookie|authorization|proxy-authorization|x-api-key|x-goog-api-key)\s*(?:,|$)/i.test(res.headers.get("Vary")||"");
}
function sharedFile(url,file) {
  if (file?.url?.includes("?") && credentialed({},new URL(file.url))) return null;
  return file?.status===200 && !file.redirected && mayStore(file) && validBody(url,file) ? file : null;
}
function credentialed(req,url) {
  if (req.headers?.has("authorization") || req.headers?.has("x-api-key") || req.headers?.has("x-goog-api-key")) return true;
  if (url.search) for (const key of url.searchParams.keys()) {
    if (/^(?:(?:access|refresh|id)[_-]?token|token|(?:api[_-]?)?key|authorization|sig(?:nature)?|x-amz-signature|x-goog-signature)$/i.test(key)) return true;
  }
  return false;
}
const inflight = new Map();   // yw-warm 正在下載的：頁面剛好也要同一個檔案時，等它，不重複下載
// Ask the active worker, never an older worker or a partially installed one.
// Return a boolean for this fixed list only, without probing user-provided URLs.
async function shortcutsReady() {
  const ready=await Promise.all(SHORTCUTS_FILES.map(async path=>{
    const url=new URL(path,SCOPE).href;
    const file=await lookup(url);
    return file?.type==="basic" && (file.url===url ||
      (path===SHORTCUTS_BUNDLE[0] && file.url.startsWith(url+"?")));
  }));
  return ready.every(Boolean);
}
// Prepare the SDK frames for first launch, including when the player
// has never opened. A client cannot choose URLs, headers or cache keys.
// Keep verified progress on interruption. Ordinary warmup excludes SDK.
let playerJob;
async function preparePlayer() {
  if (VERSION!==STARTUP_VERSION || !SDK_PLAYER_COPIES.length) return false;
  const stop=new AbortController(), {signal}=stop;
  const guard=setTimeout(()=>stop.abort(),12000);
  try {
    const cache=await shellCache();
    const read=url=>cache.match(url,{ignoreVary:true});
    const mayFetch=self.navigator?.onLine!==false&&!self.navigator?.connection?.saveData&&!await lowSpace();
    let cursor=0,ready=0;
    async function copy(){
      while(!signal.aborted && cursor<SDK_PLAYER_COPIES.length) {
        const row=SDK_PLAYER_COPIES[cursor++];
        try {
          const hit=await pinnedFile(row,read,signal);
          if (hit) { ready++;continue; }
          if (!mayFetch || signal.aborted)continue;
          const pair=await resolvePinnedFile(row,async()=>null,signal);
          if (!pair||signal.aborted)continue;
          await cache.put(...pair);
          ready++;
        }catch{ /* A later attempt will fetch only the missing files. */ }
      }
    }
    await Promise.all([copy(),copy(),copy()]);
    return !signal.aborted && ready===SDK_PLAYER_COPIES.length;
  }finally{clearTimeout(guard);}
}
// First-time guests have no app shell to prepare the offline copy. Limit
// parallel downloads and reuse only the public files from this release.
let guideJob,socialJob;
async function prepareGuestFiles(files) {
  const cache=await shellCache();
  let cursor=0;
  async function copy() {
    while(cursor<files.length && self.navigator?.onLine!==false) {
      const url=new URL(files[cursor++],SCOPE).href;
      try {
        if(sharedFile(url,await cache.match(url,{ignoreVary:true})))continue;
        const res=await fetch(url,{credentials:"omit",redirect:"error",mode:"same-origin"});
        if(res.type==="basic" && sharedFile(url,res))await keep(url,res);
      } catch { /* A reconnect or the next visit retries just the missing files. */ }
    }
  }
  await Promise.all([copy(),copy(),copy()]);
}
self.addEventListener("message", (event) => {
  const d = event.data;
  // A window or dedicated worker opened a new local-only cache. Keep
  // the service worker's list of cache names current while it is alive.
  // Otherwise ephemeral WebKit may drop those caches with the last tab.
  // Never read, copy or create the entries, or request persistent storage.
  if (d?.type === "yw-local-pack" && event.source?.type === "window" && event.source.url?.startsWith(SCOPE)) {
    event.waitUntil(caches.keys().catch(() => {}));
    return;
  }
  if (d?.type === "yw-online" && event.source?.type === "window" && event.source.url?.startsWith(SCOPE)) {
    onlineAgain();
    return;
  }
  // A device can still report Wi-Fi after the origin stops responding.
  // Expose a short-lived hint to the notebook and source reader, never the URL that
  // failed. No network probe or long-lived per-client state is needed.
  if (d?.type === "yw-memory-link") {
    const port=event.ports?.[0];
    if (!port) return;
    try {
      const from=event.source;
      const page=from?.url?.split(/[?#]/,1)[0];
      if (from?.type!=="window" || (page!==new URL("os/Memory.html",SCOPE).href &&
          page!==new URL("os/Universe.html",SCOPE).href)) return;
      const age=linkDownAt===null ? Infinity : Date.now()-linkDownAt;
      port.postMessage(self.navigator?.onLine===false || age>=0 && age<30000);
    } finally { port.close(); }
    return;
  }
  if (d?.type==="yw-warm-social") {
    // Only the public standalone visitor UI. Neither URLs nor data from
    // the page are cached. Search dictionaries remain opt-in and separate.
    if (event.source?.url?.split(/[?#]/,1)[0]!==new URL(SOCIAL_BUNDLE[0],SCOPE).href ||
        self.navigator?.connection?.saveData) return;
    if (!socialJob) socialJob=(async()=>{
      if (await lowSpace()) return;
      await prepareGuestFiles(["yw-idn.js","os/bridge.css","os/bridge.js","os/chat-styles.css",
        "os/link-api.js","os/finder/pinyin.mjs","os/skin/kit.css","os/skin/aero.css",
        "os/skin/motion.js","os/skin/dream-abyss.css","os/fonts/cormorant-garamond-400.woff2",
        ...SOCIAL_BUNDLE.slice(1),SOCIAL_BUNDLE[0]]);
    })().catch(()=>{}).finally(()=>{socialJob=null;});
    event.waitUntil(socialJob);
    return;
  }
  if (d?.type==="yw-warm-guide") {
    // Never accept paths from callers, cache sign-in or request an API.
    if (event.source?.url?.split(/[?#]/,1)[0]!==new URL(GUIDE_BUNDLE[0],SCOPE).href) return;
    if (!guideJob) guideJob=prepareGuestFiles(["yw-idn.js","index.html",...GUIDE_BUNDLE]).catch(()=>{}).finally(()=>{guideJob=null;});
    event.waitUntil(guideJob);
    return;
  }
  if (d?.type==="yw-sdk-offline") {
    const port=event.ports?.[0];
    if (!port)return;
    const client=event.source;
    const ok=client?.type==="window" && client.url?.split(/[?#]/,1)[0]===new URL("os/Developer.html",SCOPE).href &&
      d.build===VERSION && Object.keys(d).length===2;
    if (!ok){port.postMessage(false);port.close();return;}
    if (!playerJob) playerJob=preparePlayer().catch(()=>false).finally(()=>{playerJob=null;});
    event.waitUntil(playerJob.then(ready=>{
      try{port.postMessage(ready);}finally{port.close();}
    }));
    return;
  }
  if (d?.type==="yw-shortcuts-ready") {
    const port=event.ports?.[0];
    if (port) event.waitUntil(shortcutsReady().catch(()=>false).then(ok=>{
      try { port.postMessage(ok); } finally { port.close(); }
    }));
    return;
  }
  if (d?.type === "yw-warm-pause") {
    warmClients.delete(event.source?.id);
    return;
  }
  if (d?.type !== "yw-warm") return;
  warmClients.add(event.source?.id);
  if (!warming) warming = warm(event.source?.url?.split(/[?#]/,1)[0]).finally(() => { warming = null; warmClients.clear(); });
  event.waitUntil(warming);
});
// A 304 keeps the body, URL and server Date of the original Response.
// Keep successful checks separately so a worker restart doesn't queue the
// same background requests. Never consult this hint on a foreground fetch,
// on a missing file, or instead of checking a new release during install.
const WARM_AGE=60*60*1000;
const WARM_META="yw-checked-v1:"+new URL(SCOPE).pathname;
const WARM_KEY=new URL(".update/checked-v1",SCOPE).href;
function validCheck(entry) {
  // Only an exact local comparison may defer a foreground request. An
  // ordinary 304 still suppresses only repeated background checks.
  return Array.isArray(entry) && (entry.length===2 || entry.length===3 && entry[2]===1) &&
    Number.isSafeInteger(entry[0]) &&
    typeof entry[1]==="string" && /^[0-9a-f]{64}$/.test(entry[1]);
}
async function readChecks() {
  try {
    const stored=await caches.match(WARM_KEY,{cacheName:WARM_META});
    if (stored) {
      const data=await stored.json();
      if (data?.version===VERSION && Array.isArray(data.items) && data.items.length<=WARM_LIST.length) {
        return data.items.map(entry=>validCheck(entry) ? entry : null);
      }
    }
  } catch { /* No readable metadata: just validate normally. */ }
  return [];
}
async function storeChecks(items) {
  try {
    const cache=await caches.open(WARM_META);
    await cache.put(WARM_KEY,new Response(JSON.stringify({version:VERSION,items}),{
      headers:{"Content-Type":"application/json"}
    }));
  } catch { /* Optional state cannot block a successful update. */ }
}
const variesByEncoding = res => !res.headers.get("Vary") || res.headers.get("Vary").trim().toLowerCase()==="accept-encoding";
async function warmKey(url,file) {
  // Use the exact stamped URL in the local verification receipt too.
  if (stampedCore(url,file)) url=file.url;
  if (!file || file.url!==url || file.type!=="basic" || !variesByEncoding(file)) return "";
  const headers=validators(file);
  const validator=headers["If-None-Match"] || headers["If-Modified-Since"];
  if (!validator || validator.length>256) return "";
  try {
    // No user identifiers, raw entity tags, URLs or response bodies are
    // written to the hint. Its array position is in this build's public list.
    const key=JSON.stringify([url,validator,file.headers.get("Last-Modified"),
      file.headers.get("Date"),file.headers.get("Content-Length")]);
    const bytes=await self.crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));
    return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
  } catch { return ""; }
}
async function noteChecked(items,index,url,hit,res,verified=false) {
  if (verified && hit===res && stampedCore(url,res)) url=res.url;
  if (index<0 || !hit || res.type!=="basic" || res.url!==url || !mayStore(res) || !variesByEncoding(res) ||
      !revalidated(validators(hit),res,false)) return false;
  const key=await warmKey(url,hit);
  if (!key) return false;
  items[index]=verified?[Date.now(),key,1]:[Date.now(),key];
  return true;
}
async function checkedRecently(entry,url,hit) {
  const age=Date.now()-entry[0];
  return age>=0 && age<WARM_AGE && entry[1]===await warmKey(url,hit);
}
// Carry a successful public-file check across worker restarts. Scope the
// short foreground grace period to the precise file, validator and build.
// Explicit reloads, changed pages and other requests keep using the network.
let installedChecks;
async function recentPatch(url,hit,req) {
  if (req.cache!=="default" || updating() || !PATCH_PINS.has(url) || !patchPolicy(hit)) return false;
  const items=await (installedChecks || (installedChecks=readChecks()));
  const entry=items[WARM_LIST.indexOf(url)];
  return entry?.[2]===1 && Date.now()-entry[0]<FRESH_MS && await checkedRecently(entry,url,hit) && !updating();
}
async function exactMatch(url,file,signal=new AbortController().signal) {
  const row=EXACT_PUBLIC.get(url);
  return !!file && !!row && !!(await pinnedFile(row,async()=>file,signal).catch(()=>null));
}

// The modulepreload and module tag request this single release-stamped
// URL. Cache.put(canonical, response) keeps the original response URL.
// Never accept a different query, infer an alias from user input, or
// pass this response's validators to the unversioned endpoint.
function coreSource(key) {
  const pin=key===CORE_APP && PATCH_PINS.get(key);
  if (!pin) return key;
  const alias=key+"?v="+pin[2].slice(0,20);
  return ENTRY_ALIASES.get(alias)===key ? alias : key;
}
function stampedCore(key,file) {
  return key===CORE_APP && file?.url!==key && file?.url===coreSource(key);
}
async function verifiedPatch(pin,file,signal) {
  if (pin[0]!=="index.app.js" || !stampedCore(CORE_APP,file))
    return pinnedFile(pin,()=>file,signal);
  // Validate against the exact original URL, preserving pinnedFile's
  // status, type, length, origin, Vary and full decoded digest checks.
  const expected=[coreSource(CORE_APP).slice(SCOPE.length),pin[1],pin[2]];
  const pair=await pinnedFile(expected,()=>file,signal);
  return pair && [CORE_APP,pair[1]];
}
// The signed-in desktop can have the public modules in the HTTP cache
// before the first worker takes control. Read only this release's bytes.
// A miss or unsupported cache-only request takes the normal network path.
function desktopPin(url) {
  if (!self.crypto?.subtle || updating() || self.registration.waiting || self.registration.installing ||
      !/\.(?:m?js|css|wasm)$/.test(url)) return;
  return PATCH_PINS.get(url);
}
// A page update can invalidate unrelated assets. Only an exact request
// for the desktop's current stamp may reuse the same verified bytes.
// The public-cache policy, age and digest are all part of that check.
function recentDesktopResponse(url,file) {
  if (!publicCheck(url,file)) return false;
  const elapsed=Date.now()-Date.parse(file.headers.get("Date")||"");
  const age=file.headers.get("Age")??"0";
  return elapsed>=0 && elapsed<FRESH_MS && /^\d+$/.test(age) && Number(age)*1000<FRESH_MS;
}
async function boundedCacheRead(parent,ms,read) {
  // A hung cache read or decoder must not postpone the normal network
  // path indefinitely. CacheStorage.match itself has no signal option.
  if (parent?.aborted) return;
  const control=new AbortController(), signal=control.signal;
  let done;
  const expired=new Promise(resolve=>{done=resolve;});
  const cancel=()=>{control.abort();done();};
  const timer=setTimeout(cancel,ms);
  parent?.addEventListener("abort",cancel,{once:true});
  try { return await Promise.race([read(signal),expired]); } catch {}
  finally {
    clearTimeout(timer);
    parent?.removeEventListener("abort",cancel);
  }
}
async function recoverDesktop(hit,parent) {
  let unreadable=false;
  const restored=await boundedCacheRead(parent,1200,async signal=>{
    const pin=PATCH_PINS.get(CORE_APP);
    if (!pin) return;
    // Cache handles and streams can become unreadable across a resume.
    // Retry a thrown read once in this same shell and the same time budget.
    // A miss, private response or digest mismatch is never a retry signal.
    for (let attempt=0;attempt<2 && !signal.aborted;attempt++) {
      const reopen=attempt!==0 || !hit;
      try {
        const file=reopen ? await caches.match(CORE_APP,{cacheName:SHELL,ignoreVary:true}) : hit;
        if (signal.aborted || !file || !recentDesktopResponse(
            stampedCore(CORE_APP,file)?file.url:CORE_APP,file)) return;
        const checked=await verifiedPatch(pin,file,signal);
        if (signal.aborted) return;
        // Never forward the validator of a confirmed bad body, or serve
        // those bytes to an offline client if the network also fails.
        if (!checked) return null;
        if (reopen) shellC=null;
        return checked[1];
      } catch { unreadable=true; }
    }
  });
  // A failed stream is different from a healthy response whose digest
  // check simply ran out of time. Do not send its ETag or serve it offline.
  return unreadable && !restored ? null : restored;
}
async function initialDesktopFile(url, pin, signal) {
  try {
    const source=coreSource(url);
    const read=new Request(source,{mode:"same-origin",cache:"only-if-cached",redirect:"error",signal});
    if (read.cache!=="only-if-cached" || signal.aborted) return;
    const file=await fetch(read);
    if (signal.aborted || !recentDesktopResponse(source,file)) return;
    const checked=await verifiedPatch(pin,file,signal);
    if (checked && !signal.aborted && !updating() && !self.registration.waiting && !self.registration.installing) return checked[1];
  } catch {}
}
async function warm(desktop) {
  // Some WebKit workers accept cache:"only-if-cached" but still send
  // a real GET on a miss. Use a single ordinary fetch there, with the
  // browser doing HTTP freshness checks and the worker verifying the
  // decoded file. No extra probe or second GET for a cache miss.
  const fromDesktop=desktop===ROOT_DOC || desktop===SCOPE;
  const cacheOnly=fromDesktop && self.navigator?.userAgentData?.brands?.some(item=>item.brand==="Chromium");
  const paused = () => {
    const nav = self.navigator, c = nav?.connection;
    return !warmClients.size || nav?.onLine === false || c?.saveData || /(^|-)2g$/.test(c?.effectiveType || "");
  };
  try {
    if (paused()) return;   // 開了省流量：不預先下載，用過的照樣會存
    if (await lowSpace()) return;   // 空間快滿了：不預先存（聊天資料在 IndexedDB，共用同一份空間，優先留給它）
  } catch { /* 略過 */ }
  const cache = await shellCache();
  const checked=await readChecks();
  let i = 0, stopped = false, changed = false;
  const one = async () => {
    while (!stopped && i < WARM_LIST.length) {
      if (paused()) return;
      const index=i++, url=WARM_LIST[index];
      try {
        let hit = sharedFile(url,await cache.match(url,{ignoreVary:true}));
        if (EXACT_PUBLIC.has(url) && hit) {
          if (await exactMatch(url,hit)) continue;
          hit=null;   // Do not send validators for damaged bytes.
        }
        if (hit && (fresh(hit,WARM_AGE) || (checked[index] && await checkedRecently(checked[index],url,hit)))) continue;
        if (checked[index]) { checked[index]=null;changed=true; }
        if (stopped || paused()) return;
        // Some engines issue a real request on a cache-only miss. Let the
        // normal path fetch index.html once there, so its response URL and
        // validators belong to the document that will use them.
        if (cacheOnly && !hit && url === ROOT_DOC) {
          const r = await fetch(SCOPE, { cache: "only-if-cached", mode: "same-origin" }).catch(() => null);
          if (r?.type==="basic" && sharedFile(url,r) && fresh(r,FRESH_MS)) { await cache.put(url, r); continue; }
        }
        if (stopped || paused()) return;
        // Finish issued requests which may now also serve a foreground page.
        // One silent connection must not keep all future warm-ups bound
        // to this batch. Stop queuing work on timeout and retain good files.
        const control=new AbortController();
        const expire=()=>{ stopped=true;control.abort(); };
        let timer=setTimeout(expire,15000);
        const pin=fromDesktop && !hit && !EXACT_PUBLIC.has(url) && desktopPin(url);
        const ordinary=pin && !cacheOnly;
        const target=ordinary ? coreSource(url) : url;
        const options=EXACT_PUBLIC.has(url) ? {credentials:"omit",mode:"same-origin",redirect:"error",referrerPolicy:"no-referrer"} :
          hit ? {headers:cond(hit)} :
          ordinary ? {cache:"default",mode:"same-origin",redirect:"error",referrerPolicy:"no-referrer"} :
          {cache:"no-cache"};
        const entry={retire:expire};
        const job=(async()=>{
          if (pin && cacheOnly) {
            const local=await initialDesktopFile(url,pin,control.signal);
            if (control.signal.aborted) return;
            if (local) {
              entry.body=true;
              entry.large=url===CORE_APP || url.endsWith(".wasm");
              await cache.put(url,local);
              return;
            }
            if (paused() || stopped) return;
          }
          let res=await fetch(target,{...options,signal:control.signal});
          clearTimeout(timer);
          if (control.signal.aborted) return;
          if (res.status===304) {
            if (await noteChecked(checked,index,url,hit,res)) changed=true;
            return;
          }
          if (res.status!==200 || res.type!=="basic" || res.redirected || !mayStore(res) ||
              (ordinary ? res.url!==target || !variesByEncoding(res) || res.headers.has("Content-Range") : !validBody(url,res))) return;
          entry.body=true;
          entry.large=url===CORE_APP || url.endsWith(".wasm") || Number(res.headers.get("Content-Length"))>524288;
          timer=setTimeout(expire,120000);
          if (EXACT_PUBLIC.has(url) && !await exactMatch(url,res,control.signal)) return;
          if (ordinary) {
            // The browser may have an older 200 at a mutable public path.
            // Retry only a mismatched body, once, without its validators.
            // Never retry a private, credential-dependent or failed response.
            const valid=()=>verifiedPatch(pin,res,control.signal).catch(()=>null);
            if (!await valid()) {
              if (stopped || paused() || control.signal.aborted || !desktopPin(url)) return;
              entry.body=false;
              clearTimeout(timer);
              timer=setTimeout(expire,15000);
              res=await fetch(url,{...options,cache:"reload",signal:control.signal});
              if (control.signal.aborted || res.url!==url) return;
              entry.body=true;
              clearTimeout(timer);
              timer=setTimeout(expire,120000);
              if (!await valid()) return;
            }
            if (paused() || stopped || !desktopPin(url)) return;
          }
          if (!control.signal.aborted) await cache.put(url,res);
        })();
        entry.done=job;
        inflight.set(url, entry);
        try { await job; } finally { clearTimeout(timer);inflight.delete(url); }
      } catch { /* 這一個沒存到：下次再試 */ }
    }
  };
  await Promise.all([one(), one(), one(), one()]);   // 同時最多 4 個，不把網路塞滿
  if (changed) await storeChecks(checked);
}

// ---- 取資料 ----
// 剛發現網站有新版（某一頁問伺服器拿到的是新的那份）：接下來兩分鐘，js／css 也都問過伺服器才用，不會新頁配舊程式
let newAt = 0;
const updating = () => Date.now() - newAt < 120000;
// 存下來的時間（伺服器的 Date）在 ms 之內。裝置時鐘比伺服器慢兩分鐘以上時一律當作不新，照樣去問（不會因為時鐘錯了一直用舊的）
const fresh = (res, ms) => { const d = Date.parse(res.headers.get("Date") || ""), age = Date.now() - d; return d > 0 && age > -120000 && age < ms; };
function cond(hit) {
  return stampedCore(CORE_APP,hit) ? {} : validators(hit);
}
function validators(hit) {
  const h = {}, et = hit.headers.get("ETag"), lm = hit.headers.get("Last-Modified");
  // Only one actual entity tag can identify this copy. A wildcard or a
  // list would allow a 304 for content we have never received.
  if (et && /^(?:W\/)?"[!#-~\x80-\xff]*"$/.test(et)) h["If-None-Match"] = et;
  else if (lm && Number.isFinite(Date.parse(lm))) h["If-Modified-Since"] = lm;
  return h;
}
function revalidated(sent, res, retry) {
  if (res.redirected) return false;
  const tag = sent["If-None-Match"];
  if (tag) {
    const returned = res.headers.get("ETag");
    return returned === null || returned === tag ||
      (!retry && returned.replace(/^W\//, "") === tag.replace(/^W\//, ""));
  }
  const date = sent["If-Modified-Since"], modified = res.headers.get("Last-Modified");
  return !!date && (modified === null || Date.parse(date) === Date.parse(modified));
}
let shellC = null, pagesC = null;
const shellCache = () => shellC || (shellC = caches.open(SHELL).catch((e) => { shellC = null; throw e; }));
const pagesCache = () => pagesC || (pagesC = caches.open(PAGES).catch((e) => { pagesC = null; throw e; }));
// CacheStorage can briefly return a stale Cache object across a named
// cache replacement. Only retry the exact resource in this active shell.
// Never consult a previous release, a partially downloaded body, arbitrary
// caches on this origin, or content that varies by account.
const restartAssets = new Set(REOPEN);
async function reopenFromShell(key) {
  // A visited app can depend on an optional script that's already in this
  // shell. Retrying that exact read doesn't add any install-time requests.
  const startup=restartAssets.has(key);
  if (!startup && (!IN_SHELL.has(key) || key.includes("?") || !/\.(?:m?js|css|wasm)$/i.test(key))) return null;
  try {
    const entry = await caches.match(key, {cacheName:SHELL, ignoreVary:true});
    if (entry?.type!=="basic" || !sharedFile(key,entry)) return null;
    if (entry.url!==key && (!stampedCore(key,entry) ||
        !await verifiedPatch(PATCH_PINS.get(key),entry,new AbortController().signal))) return null;
    if (EXACT_PUBLIC.has(key) && !await exactMatch(key,entry)) return null;
    if (!startup && !variesByEncoding(entry)) return null;
    shellC = null;
    return entry;
  } catch { return null; }
}
// A background transfer can wait for slow headers and a large body.
// Bound only the *extra* wait it imposes on an uncached application.
// A foreground download on its own retains the browser's normal lifetime.
async function joinWarm(entry,req,url) {
  if (!req || !/\.(?:m?js|css|html|wasm)$/i.test(new URL(url).pathname))
    return entry.done.catch(()=>{});
  const signal=req.signal;
  if (signal?.aborted || self.navigator?.onLine===false) return;
  await new Promise(resolve=>{
    function finish() {
      clearTimeout(timer);
      signal?.removeEventListener('abort',finish);
      resolve();
    }
    function release() {
      // Abandon only this speculative transfer. Other tabs can continue
      // using a well-behaved download if the caller navigates away.
      if (!signal?.aborted) entry.retire();
      finish();
    }
    let timer=setTimeout(()=>{
      // The response started. Allow time for byte checks and a cache
      // commit, especially for large bundles over a slow connection.
      if (entry.body) timer=setTimeout(release,entry.large?13500:4500);
      else release();
    },1500);
    signal?.addEventListener('abort',finish,{once:true});
    entry.done.then(finish,finish);
  });
}
async function lookup(url,req) {
  try {
    const opt = { ignoreVary: true };
    const shell=await shellCache();
    const read=async()=>sharedFile(url,await shell.match(url,opt)) ||
      sharedFile(url,await (await pagesCache()).match(url,opt));
    const hit=await read(), job=inflight.get(url);
    // Never queue a foreground read behind a background refresh. A real
    // cache miss can still share a download already in progress.
    if (hit || !job) return hit;
    await joinWarm(job,req,url);
    return await read();
  } catch { return null; }
}
// Wi-Fi may stay connected after the origin goes offline. One failed
// document check is enough for a short burst of navigation. Keep this
// state in the worker only, and never skip a cache miss or manual reload.
const LINK_GRACE_MS = 5000;
let linkDownAt = null, linkEpoch = 0;
function onlineAgain() {
  linkEpoch++;
  linkDownAt = null;
}
self.addEventListener("online", onlineAgain);
function useLocal(url, req) {
  if (self.navigator?.onLine === false || inflight.has(url)) return true;
  if (linkDownAt === null || req.cache !== "default" || !IN_SHELL.has(url)) return false;
  const age = Date.now() - linkDownAt;
  return age >= 0 && age < LINK_GRACE_MS;
}
async function checkDocument(key, req, hit) {
  const epoch = linkEpoch;
  try {
    const res = await checkNetwork(key, { headers: cond(hit), credentials: "same-origin" }, hit, req.signal);
    // Even an HTTP error proves that this connection reached the server.
    onlineAgain();
    return res;
  } catch (error) {
    if (epoch === linkEpoch && IN_SHELL.has(key) && !req.signal?.aborted &&
        (error?.name === "TypeError" || error?.name === "AbortError")) linkDownAt = Date.now();
    throw error;
  }
}
// Only the wait for response headers on a cache hit is bounded. A larger
// download that has started, or a first visit, keeps its normal lifetime.
// A conditional GET uses a normalized URL, so fetch cannot inherit the
// viewer's signal from the original Request. Keep cancellation local to
// this one read. An independent warm-up may still have other consumers.
async function checkNetwork(input,options,hit,parent=input.signal) {
  if (parent?.aborted) throw parent.reason || Error("Cancelled");
  if (!hit) return fetch(input,parent && typeof input==="string" ? {...options,signal:parent} : options);
  const control=new AbortController();
  const abort=()=>control.abort();
  parent?.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(abort,1500);
  try {
    const res=await fetch(input,{...options,signal:control.signal});
    if (!control.signal.aborted) return res;
    // An already-dispatched response may race abort. Do not let it
    // change the connection hint or replace a known usable cache entry.
    res.body?.cancel().catch(()=>{});
    throw control.signal.reason || Error("Cancelled");
  } finally { clearTimeout(timer);parent?.removeEventListener("abort",abort); }
}
async function keep(url, res, checkedScene=false) {
  try {
    if (url.startsWith(NO_KEEP) || !mayStore(res) || !validBody(url,res)) return;
    const len = +(res.headers.get("Content-Length") || 0);
    // 未壓縮的主程式已超過 12 MiB。只允許精確的主程式網址例外。
    if (len > (url === CORE_APP ? 24 : 12) * 1024 * 1024) return;
    if (!checkedScene && EXACT_PUBLIC.has(url) && !await exactMatch(url,res)) return;
    const shell = IN_SHELL.has(url);
    if (!shell && await lowSpace()) return;
    const cache = await (shell ? shellCache() : pagesCache());
    await cache.put(url, res);
    if (!shell) { const ks = await cache.keys(); for (let k = 0; k < ks.length - MAX_PAGES; k++) await cache.delete(ks[k]); }
  } catch { /* 空間不夠之類：不存，頁面照常 */ }
}
// 有些程式同時使用原始網址及帶版本的網址。只承認「這一版清單」中
// 唯一的一對網址。不可用 ignoreSearch 猜測，否則可能拿到其他版本或
// 帶有帳號參數的回應。所有回退都精確查詢本版 shell。
const assetPairs = new Map();
for (const version of IN_SHELL) {
  if (!/\.(?:m?js|css|wasm)\?v=[a-z0-9._-]{1,96}$/i.test(version)) continue;
  const plain=version.split("?")[0];
  if (!IN_SHELL.has(plain)) continue;
  if (assetPairs.has(plain)) {
    assetPairs.delete(assetPairs.get(plain));
    assetPairs.set(plain,null);
    continue;
  }
  assetPairs.set(plain,version);
  assetPairs.set(version,plain);
}
async function pairedAsset(key) {
  const other=assetPairs.get(key);
  if (!other) return null;
  try {
    const found=await caches.match(other,{cacheName:SHELL,ignoreVary:true});
    return found?.url===other && found.type==="basic" && variesByEncoding(found) && sharedFile(other,found);
  } catch { return null; }
}
// 只有使用者前景載入、沒命中快取的公開程式或指定靜態頁能重試一次。
// 不重送表單、API、帶個人參數的頁面，也不延伸到安裝或預載流程。
const retryDocuments=new Set([VOICE_SETTINGS,FIRST_CHAT_BUNDLE,WALLET_BUNDLE,GUIDE_BUNDLE,ANGEL_BUNDLE,WORKSPACE_BUNDLE,NOCTURNE_BUNDLE,READ_BUNDLE,SCHEDULE_BUNDLE,GIFTS_BUNDLE,LIFE_BUNDLE,MEMFILE_BUNDLE,GROUPCALL_BUNDLE,TA_PHONE_BUNDLE,SETTINGS_BUNDLE,
  ACADEMY_BUNDLE,SDK_BUNDLE,MARKET_BUNDLE,TRAVEL_BUNDLE,GAMES_BUNDLE,HUB_BUNDLE,FLOW_BUNDLE,WIDGET_BUNDLE,LOCK_BUNDLE,AIR_BUNDLE,TABLE_BUNDLE,TRPG_BUNDLE,FILES_BUNDLE,GITHUB_BUNDLE,STAGE_BUNDLE,OUTFIT_BUNDLE,VIEWER_BUNDLE]
  .map(bundle=>new URL(bundle[0],SCOPE).href));
const retriedAssets=new Map();
async function retryAsset(req,url,first) {
  if (![502,503,504].includes(first.status) || !IN_SHELL.has(url) ||
      first.type!=="basic" || first.url!==url || first.redirected ||
      !mayStore(first) || !variesByEncoding(first) || first.headers.has("Content-Range")) return first;
  const parsed=new URL(url);
  const document=req.mode==="navigate" && (req.destination==="document" || req.destination==="iframe") &&
    retryDocuments.has(url);
  if (!document && (!/\.(?:m?js|css|wasm)$/i.test(parsed.pathname) ||
      parsed.search && !/^\?v=[a-z0-9._-]{1,96}$/i.test(parsed.search))) return first;
  if (req.method!=="GET" || req.url!==url || credentialed(req,parsed) ||
      req.headers?.has("range") || /\bno-store\b/i.test(req.headers?.get("Cache-Control")||"")) return first;
  // An application-specific header can identify an account even on a
  // public path. Browser navigation and element headers use standard names.
  for (const name of req.headers?.keys?.() || []) {
    if (/^(?:x-|cookie$|proxy-authorization$)/i.test(name)) return first;
  }
  const local=await pairedAsset(url);
  if (local) return local;
  const allowed=()=>self.navigator?.onLine!==false && !self.navigator?.connection?.saveData && !req.signal?.aborted;
  // Browsers use credentials "include" for ordinary same-origin script
  // and link elements. Never copy those credentials to the recovery GET.
  const element=document || req.destination==="script" || req.destination==="style";
  if (!allowed() || first.headers.has("Retry-After") || (req.credentials==="include" && !element) ||
      !["default","no-cache","reload"].includes(req.cache)) return first;
  const now=self.performance?.now?.() ?? Date.now();
  const path=parsed.pathname;   // A paired URL shares a single retry slot.
  for (const [key,at] of retriedAssets) if (now-at>=30000 || now<at) retriedAssets.delete(key);
  if (retriedAssets.has(path) || retriedAssets.size>=3) return first;
  retriedAssets.set(path,now);
  const ctrl=new AbortController();
  let timer,wake;
  const cancel=()=>{ ctrl.abort();wake?.(); };
  req.signal?.addEventListener("abort",cancel,{once:true});
  try {
    await new Promise(resolve=>{
      wake=resolve;
      timer=setTimeout(resolve,180+Math.floor(Math.random()*121));
    });
    wake=null;
    if (!allowed() || ctrl.signal.aborted) return first;
    // Bound the wait for headers, then stream the successful body normally.
    timer=setTimeout(cancel,1500);
    const res=await fetch(url,{method:"GET",cache:"no-cache",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:ctrl.signal});
    if (!allowed() || ctrl.signal.aborted || res.type!=="basic" || res.url!==url || !variesByEncoding(res) ||
        !sharedFile(url,res)) return first;
    return res;
  } catch { return first; }
  finally { clearTimeout(timer);req.signal?.removeEventListener("abort",cancel); }
}
// 有存過先向伺服器核對，沒變或暫時連不上就用存的那份。
// Cache Storage does not merge a 304's new Date/Age into the old 200.
// Remember only successful foreground checks for this release's public
// scripts, styles and database engine. No extra body copy or disk write.
// The known paths bound the map. A worker restart discards the hints.
const checkedAssets=new Map();
const ordinaryAsset=req=>req.cache==="default" &&
  !req.headers?.has("if-none-match") && !req.headers?.has("if-modified-since") &&
  !req.headers?.has("cache-control") && !req.headers?.has("pragma");
function publicCheck(url,res) {
  return res?.type==="basic" && !res.redirected && res.url===url &&
    !res.headers.has("Content-Range") && variesByEncoding(res) && patchPolicy(res);
}
function cacheIdentity(hit) {
  return JSON.stringify(["ETag","Last-Modified","Date","Content-Length","Content-Type","Content-Encoding"]
    .map(name=>hit.headers.get(name)));
}
function rememberCheck(url,hit,res,when) {
  if (res.status!==304 || !hit || when!==newAt || updating() ||
      VERSION!==STARTUP_VERSION || self.registration.waiting || self.registration.installing ||
      !IN_SHELL.has(url) || !/\.(?:m?js|css|wasm)$/i.test(url) ||
      !(PATCH_PINS.has(url) || STARTUP_COPIES.some(([path])=>url===SCOPE+path)) ||
      !publicCheck(url,hit) || !publicCheck(url,res)) return;
  const tag=cond(hit)["If-None-Match"];
  if (!tag || tag.length>256 || tag.startsWith("W/") || tag!==res.headers.get("ETag")) return;
  const age=res.headers.get("Age")??"0";
  const now=Date.now(), elapsed=now-Date.parse(res.headers.get("Date")||"");
  if (!/^\d+$/.test(age) || !(elapsed>=0 && elapsed<FRESH_MS)) return;
  const left=FRESH_MS-Math.max(elapsed,Number(age)*1000);
  if (left>0) checkedAssets.set(url,{at:now,until:now+left,identity:cacheIdentity(hit)});
}
function checkedAsset(url,hit) {
  const info=checkedAssets.get(url);
  if (!info) return false;
  const now=Date.now();
  if (now>=info.at && now<info.until && !self.registration.waiting && !self.registration.installing &&
      publicCheck(url,hit) && cacheIdentity(hit)===info.identity) return true;
  checkedAssets.delete(url);
  return false;
}
async function viaNet(event, url, req, hit) {
  // A successful foreground fetch can prove that the origin is back
  // before the browser emits 'online' (e.g. the Wi-Fi stayed connected).
  // A still-fresh HTTP cache hit, a redirect or a late response started
  // before the failure must not end a newer outage's short grace period.
  const down=linkDownAt, epoch=linkEpoch, when=newAt;
  const conditional=hit && (req.cache==="default" || req.cache==="no-cache");
  const pin=EXACT_PUBLIC.get(url);
  const guarded=!!pin && (pin[0]===LAKE_PATH || PROFILE_ENTRY.includes(pin[0]) || MEMORY_VIEW_FILES.includes(pin) || VN_FILES.includes(pin) || DC_RUNTIME_PINS.includes(pin) || IME_FILES.includes(pin));
  let res = guarded ? await checkNetwork(req,{
      credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",
      headers:conditional ? cond(hit) : {},cache:updating() ? "no-cache" : req.cache
    },hit)
    : conditional ? await checkNetwork(url, { headers: cond(hit), credentials: "same-origin" },hit,req.signal)
    : !updating() ? await checkNetwork(req,{},hit) : await checkNetwork(url, { cache: "no-cache", credentials: "same-origin" },hit,req.signal);
  if (down!==null && epoch===linkEpoch && down===linkDownAt &&
      res.type==="basic" && !res.redirected && res.ok &&
      (req.cache==="reload" || req.cache==="no-cache" ||
        /(?:^|,)\s*(?:no-cache|no-store|max-age\s*=\s*0)\s*(?:,|$)/i.test(res.headers.get("Cache-Control")||""))) {
    onlineAgain();
  }
  if (conditional && res.status===304 && ordinaryAsset(req)) rememberCheck(url,hit,res,when);
  if (hit && (res.status === 304 || res.status >= 500 || res.status===200 && !validBody(url,res))) return hit;
  if (!hit && (res.status===502 || res.status===503 || res.status===504)) {
    const recovered=await retryAsset(req,url,res);
    if (recovered.url!==url) return recovered;   // pairedAsset already belongs to the shell
    res=recovered;
  }
  // Dynamic imports are executable as soon as we return the Response.
  // Check the selected opening module here, not just while storing it.
  // The caller already validated any hit. A cold mismatch takes the
  // normal offline fallback and keeps the user's saved theme unchanged.
  const scene = EXACT_PUBLIC.has(url) && url.startsWith(SCOPE+"os/opening/");
  if ((scene || guarded) && res.ok) {
    const controller=new AbortController();
    const stop=()=>controller.abort();
    const timeout=setTimeout(stop,3500);
    req.signal?.addEventListener("abort",stop,{once:true});
    try {
      if (req.signal?.aborted || !await exactMatch(url,res,controller.signal)) {
        res.body?.cancel().catch(()=>{});
        const kind=scene?"Opening":IME_FILES.includes(pin)?"Keyboard":DC_RUNTIME_PINS.includes(pin)?"Display":VN_FILES.includes(pin)?"Story":MEMORY_VIEW_FILES.includes(pin)?"Memory":"Account";
        throw Error(kind+" module does not match this version");
      }
    } finally {
      clearTimeout(timeout);
      req.signal?.removeEventListener("abort",stop);
    }
  }
  if (res.status === 200 && res.type === "basic" && !res.redirected && cacheableAsset(new URL(url))) {
    const lesson=ACADEMY_PINS.get(url);
    if (lesson) {
      // Do not replace an intact offline bank with a bad response (e.g.
      // HTML fallback, truncated JSON, or a different release during rollout).
      const pair=await pinnedFile(lesson,async()=>res,new AbortController().signal).catch(()=>null);
      if (!pair) return hit || res;
    }
    event.waitUntil(keep(url, res.clone(), scene || guarded));
  }
  return res;
}
// 頁面重新包一次：網址列保持原本的（?from=intro 開機時要看）；內容已經解壓過，不帶原本的壓縮與長度標頭
function asDoc(res, status, same) {
  if (same && !status) return res;   // 網址本來就一樣：直接交回，不用重新包
  const h = new Headers(res.headers);
  h.delete("Content-Encoding");
  h.delete("Content-Length");
  return new Response(res.body, { status: status || res.status, statusText: status ? "OK" : res.statusText, headers: h });
}
// 頁面（index.html、開場、os/ 的每個畫面）：每次都先問網路，連不上才用存的
// A CDN can return a full 200 for a page we already have (e.g. after
// validator rotation). Only preserve freshness when the actual public
// document belongs to this build. The standalone offline message has no
// external dependencies. Other pages must also match the previous copy.
async function sameReleasePage(key,req,hit,res) {
  if (VERSION!==STARTUP_VERSION || !ordinaryAsset(req) || self.registration.waiting ||
      self.registration.installing || !publicCheck(key,res)) return false;
  const row=key===ROOT_DOC ? ENTRY_DOCUMENT :
    key===OFFLINE_URL ? OFFLINE_DOCUMENT : PATCH_PINS.get(key);
  if (!row || !row[0].endsWith(".html")) return false;
  return await boundedCacheRead(req.signal,350,async signal=>{
    const check=file=>pinnedFile(row,()=>file,signal);
    const [served,previous]=await Promise.all([check(res),key===OFFLINE_URL || check(hit)]);
    return !!served && !!previous && !signal.aborted &&
      !self.registration.waiting && !self.registration.installing;
  });
}
async function page(event, req, url) {
  const key = url.origin + (url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname);   // ?from=intro、#… 都是同一份檔案
  let hit = key.startsWith(NO_KEEP) ? null : await lookup(key,req);
  if (hit && key===FIRST_CHAT_DOC && !await exactMatch(key,hit)) hit=null;
  if (req.signal?.aborted) return Response.error();
  const same = req.url.split("#")[0] === key;
  if (hit && self.navigator?.onLine===false) return asDoc(hit,200);
  if (hit && key===FIRST_CHAT_DOC && req.cache==="default") return asDoc(hit,0,same);
  try {
    let res;
    if (hit) {   // 存過：帶著 ETag 問（沒變＝304，用存的這份）
      if (await useRecentDocument(event,key,hit,req)) return asDoc(hit,0,same);
      res = await checkDocument(key,req,hit);
      if (res.status === 304 || res.status >= 500) return asDoc(hit, 0, same);   // 沒變；或伺服器暫時出錯：用上次那份
      if (res.redirected || res.type !== "basic") return fetch(req);
      if (res.status===200 && !validBody(key,res)) return asDoc(hit,0,same);
      if (key===FIRST_CHAT_DOC && res.status===200 && !await exactMatch(key,res)) return asDoc(hit,0,same);
      if (res.status===200 && !await sameReleasePage(key,req,hit,res)) {
        newAt=Date.now();
        checkedAssets.clear();
      }
    } else {     // 沒存過：照一般的方式拿（用得到瀏覽器自己的快取）
      res = await fetch(req);
      if (res.type !== "basic") return res;   // 轉址之類：原樣交回
      if (same && !res.redirected && res.status>=500) res=await retryAsset(req,key,res);
    }
    if (res.status === 200 && !key.startsWith(NO_KEEP)) event.waitUntil(keep(key, res.clone()));
    return asDoc(res, 0, same);
  } catch {
    if (req.signal?.aborted) return Response.error();
    const fallback=async name=>sharedFile(OFFLINE_URL,await caches.match(OFFLINE_URL,{cacheName:name}).catch(()=>null));
    const back=hit || (!key.startsWith(NO_KEEP) && await reopenFromShell(key)) ||
      await fallback(SHELL) || await fallback(OFFLINE_CACHE);
    if (back) return asDoc(back, 200);
    return new Response("現在連不上餘溫，請確認網路之後再打開一次。", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
// 其他檔案（js、css、圖）：10 分鐘內存過的直接用（和 Pages 的快取時間一樣），之後先問網路，連不上才用存的
async function asset(event, req, url) {
  // A retry must escape an unfinished module download, but the next
  // launch needs the verified module at its ordinary offline address.
  // Never generalize this alias to other assets, query strings or callers.
  const resume = req.destination==="script" && /^\?resume=[1-9]\d{0,8}$/.test(url.search) &&
    url.href===SCOPE+"os/chat-search-index.mjs"+url.search;
  const key = resume ? SCOPE+"os/chat-search-index.mjs" : ENTRY_ALIASES.get(url.href) || url.href;
  if (key!==url.href) req=new Request(key,req);
  let hit = await lookup(key,req);
  if (req.signal?.aborted) return Response.error();
  if (EXACT_PUBLIC.has(key) && hit) {
    if (!await exactMatch(key,hit)) hit=null;
    else if (req.cache==="default") return hit;
  }
  const offline=self.navigator?.onLine===false;
  // Being connected to Wi-Fi doesn't guarantee a working origin. A stale
  // handle or an interrupted read of an installed, pinned script must not
  // stall startup or disable the selected theme until the network fails.
  const retryLocal=!hit && !offline && req.cache==="default" &&
    EXACT_PUBLIC.has(key) && IN_SHELL.has(key) && /\.m?js$/i.test(key);
  if (retryLocal) {
    const local=await reopenFromShell(key);
    if (req.signal?.aborted) return Response.error();
    if (local) return local;
  }
  if (!hit && offline) {
    const other=await reopenFromShell(key) || await pairedAsset(key);
    if (other) return other;
  }
  const ordinary=ordinaryAsset(req);
  let rejectedCore=false;
  if (!offline && ordinary && key===CORE_APP && url.href!==key &&
      url.href===coreSource(key) && (!hit || updating())) {
    const restored=await recoverDesktop(hit,req.signal);
    if (req.signal?.aborted) return Response.error();
    if (restored) return restored;
    if (restored===null) { rejectedCore=true;hit=null; }
  }
  if (!hit || !ordinary) checkedAssets.delete(key);
  if (hit && (offline || useLocal(key,req) || ordinary && (
      !updating() && (fresh(hit,FRESH_MS) || checkedAsset(key,hit)) || await recentPatch(key,hit,req)))) return hit;
  try {
    if (resume && !hit) req=new Request(req,{cache:"no-store"});
    return await viaNet(event,key,req,hit);
  } catch (err) {
    if (req.signal?.aborted) return Response.error();
    // Versioned script aliases exist in this build's allowlisted shell.
    // Never consult another worker, a partially installed release or a
    // different application's caches for a missing file.
    if (hit) return hit;
    const back=!offline && !rejectedCore && (!retryLocal && await reopenFromShell(key) || await pairedAsset(key));
    if (back) return back;
    // A missing script, stylesheet or image must still fire its element's
    // error handler. Rejecting respondWith also surfaces a page-level
    // exception in WebKit. Never synthesize content or a cache hit.
    if (req.destination==="script" || req.destination==="style" || req.destination==="image" ||
        key===SCOPE+"icons/apple-touch-icon.png" || OPENING_PATHS.includes(key.slice(SCOPE.length))) {
      return new Response(null,{status:503,headers:{"Cache-Control":"no-store"}});
    }
    throw err;
  }
}

// 6. 歌曲封面（網易雲的圖片網址）：存在這台裝置，看過的封面下次直接用、沒網路也看得到。
//    網易雲的圖片不給跨網站讀（沒有 CORS），頁面自己存不了，只能在這裡原樣存（瀏覽器看不到內容的「不透明」回應）。
//    這種回應每一張在空間配額裡都算得很大，會擠到聊天存的 IndexedDB：所以最多存 COVER_MAX 張，而且這個網站已用掉的空間
//    超過可用的三成就不再存（舊的照用）。快取的名字不帶 VERSION，換版不會整批丟掉重下載。
const COVERS = "yw-covers-v1";
const COVER_MAX = 120;
const COVER_HOST = /(^|\.)music\.126\.net$/;
let coverC = null, coverN = -1;
const coverCache = () => coverC || (coverC = caches.open(COVERS).catch((e) => { coverC = null; throw e; }));
async function roomForCover() {
  try {
    const est = self.navigator && navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    return !est || !est.quota || (est.usage || 0) < est.quota * 0.3;
  } catch { return false; }
}
async function cover(event, req) {
  const c = await coverCache().catch(() => null);
  const hit = c && (await c.match(req.url, { ignoreVary: true }).catch(() => null));
  if (hit) return hit;
  const res = await fetch(req);
  if (c && mayStore(res) && (res.ok || res.type === "opaque")) {
    const copy = res.clone();
    event.waitUntil((async () => {
      if (!(await roomForCover())) return;
      await c.put(req.url, copy);
      if (coverN < 0 || ++coverN > COVER_MAX) {
        const keys = await c.keys();
        coverN = keys.length;
        for (let i = 0; coverN > COVER_MAX && i < keys.length; i++, coverN--) await c.delete(keys[i]);   // 先存的先丟
      }
    })().catch(() => {}));
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.cache === "no-store" || req.headers?.has("range") ||
      /(?:^|,)\s*no-store\s*(?:,|$)/i.test(req.headers?.get?.("Cache-Control") || "")) return;   // 音樂、影片的分段下載不經過這裡
  let url;
  try { url = new URL(req.url); } catch { return; }
  if (credentialed(req,url)) return;
  if (url.protocol === "https:" && COVER_HOST.test(url.hostname) && (req.destination === "image" || /\.(jpe?g|png|webp)$/i.test(url.pathname))) { event.respondWith(cover(event, req)); return; }
  if (url.origin !== self.location.origin || !req.url.startsWith(SCOPE)) return;   // 外部的 API、字型、登入：不碰
  // 舊捷徑或離線快取不能重新啟動已下架的展演頁。私人分鏡和歷史檔案仍保留。
  if (/^os\/(?:Festival\.html(?:[?#]|$)|festival\/)/.test(url.href.slice(SCOPE.length))) {
    event.respondWith(Promise.resolve(new Response('此應用已移除', {status:410,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));
    return;
  }
  // IME opens its own cache before fetching a missing public dictionary.
  // Refresh the worker's list of cache names. Otherwise ephemeral WebKit
  // can discard a page-created cache when the last client reloads.
  // No dictionary bytes pass through this handler or enter the shell.
  if (url.href.startsWith(SCOPE + "os/ime/data/") && url.pathname.endsWith(".bin")) {
    event.waitUntil(caches.keys().catch(() => {}));
    return;
  }
  // Bluu. manages its own cache, including large dictionaries and optional 3D media.
  if (url.href.startsWith(SCOPE + "bluu/") && !IN_SHELL.has(url.href)) return;
  if (url.pathname.endsWith("/sw.js") || /^api(?:\/|\?|$)/i.test(url.href.slice(SCOPE.length))) return;
  if (req.mode === "navigate") {
    if (!/(\/|\.html)$/.test(url.pathname)) return;   // 不是頁面檔（例：/intro 會被轉到 /intro/）：交給瀏覽器
    event.respondWith(page(event, req, url));
    return;
  }
  if (!cacheableAsset(url) || req.cache === "only-if-cached") return;
  event.respondWith(asset(event, req, url));
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : "" }; }
  const title = String(d.title || "餘溫").slice(0, 60);
  const opt = {
    body: String(d.body || "TA 傳了一則訊息").slice(0, 120),
    icon: "./icons/icon-192.png",
    badge: "./icons/badge-96.png",
    lang: "zh-Hant",
    timestamp: Number(d.at) || Date.now(),
    data: { url: typeof d.url === "string" ? d.url : "/", id: String(d.id || ""), kind: String(d.kind || "") },
  };
  if (d.tag) { opt.tag = String(d.tag).slice(0, 64); opt.renotify = true; }
  event.waitUntil(self.registration.showNotification(title, opt));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === "string" && /^\/(?!\/)/.test(data.url) ? data.url : "/";
  event.waitUntil((async () => {
    const scope = self.registration.scope;
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // 外殼的視窗（不是 os/ 裡的畫面、不是開場頁）
    const shell = all.find((c) => {
      if (c.frameType === "nested") return false;
      try { const p = new URL(c.url); return c.url.startsWith(scope) && !/\/(os|intro|preview\/os)\//.test(p.pathname); } catch { return false; }
    });
    if (shell) {
      try { await shell.focus(); } catch { /* 略過 */ }
      shell.postMessage({ type: "yw-open", url });
      return;
    }
    await self.clients.openWindow(new URL("index.html?yw_open=" + encodeURIComponent(url), scope).href);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      if (key && !event.newSubscription) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch { /* 頁面下次打開時會重新訂閱 */ }
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    all.forEach((c) => c.postMessage({ type: "yw-push-resubscribe" }));
  })());
});
